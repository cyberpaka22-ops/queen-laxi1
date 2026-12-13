
'use strict';

const config = require('../config');
const { cmd } = require('./NexaCard');

const BOT_NAME = config.BOT_NAME || '♆ NEXA MINI ♆';

// ==========================================
//              CORE HELPERS
// ==========================================

function cleanJid(jid = '') {
    return String(jid || '').split(':')[0].trim();
}

function getNumber(jid = '') {
    return cleanJid(jid).split('@')[0].replace(/\D/g, '');
}

function getIdentities(value) {
    if (!value) return [];

    return [
        value.id,
        value.jid,
        value.phoneNumber
    ]
        .filter(Boolean)
        .map(getNumber)
        .filter(Boolean);
}

function sameUser(a, b) {
    const first = getIdentities(
        typeof a === 'object' ? a : { id: a }
    );

    const second = getIdentities(
        typeof b === 'object' ? b : { id: b }
    );

    return first.some(x => second.includes(x));
}

function isAdminParticipant(p) {
    return p?.admin === 'admin' ||
           p?.admin === 'superadmin';
}

function getBotIdentities(conn) {
    return getIdentities({
        id: conn.user?.id,
        jid: conn.user?.lid,
        phoneNumber: conn.user?.phoneNumber
    });
}

function isBotAdmin(conn, participants) {
    const botIds = getBotIdentities(conn);

    if (!botIds.length) return false;

    return participants.some(p =>
        isAdminParticipant(p) &&
        getIdentities(p).some(id => botIds.includes(id))
    );
}

function isSenderAdmin(sender, participants) {
    return participants.some(p =>
        isAdminParticipant(p) &&
        sameUser(p, sender)
    );
}

function getTarget(m, args, participants) {
    // Mentioned user
    const mentions = m.mentionUser || [];

    for (const mention of mentions) {
        const member = participants.find(p => sameUser(p, mention));
        if (member) return member;
    }

    // Replied user
    const quotedSender = m.quoted?.sender;

    if (quotedSender) {
        const member = participants.find(p =>
            sameUser(p, quotedSender)
        );

        if (member) return member;
    }

    // Phone number
    const n = String(args?.[0] || '').replace(/\D/g, '');

    if (n.length >= 8 && n.length <= 15) {
        const member = participants.find(p =>
            getIdentities(p).includes(n)
        );

        return member || {
            id: n + '@s.whatsapp.net'
        };
    }

    return null;
}

function memberJid(member) {
    return member?.id || member?.jid || member?.phoneNumber || '';
}

function getGroupAdmins(participants) {
    return participants.filter(isAdminParticipant);
}

// ==========================================
//             GROUP VALIDATION
// ==========================================

async function groupCheck(conn, ctx) {
    if (!ctx.isGroup) {
        await ctx.reply('❌ This command only works in groups.');
        return null;
    }

    let metadata;

    try {
        metadata = await conn.groupMetadata(ctx.from);
    } catch (error) {
        await ctx.reply(
            '❌ Cannot fetch group information. Please try again.'
        );
        return null;
    }

    const participants = metadata.participants || [];

    const senderAdmin = isSenderAdmin(
        ctx.sender,
        participants
    );

    const owner = Boolean(ctx.isOwner);

    if (!senderAdmin && !owner) {
        await ctx.reply(
            '❌ Only group admins can use this command.'
        );
        return null;
    }

    return {
        metadata,
        participants,
        senderAdmin,
        botAdmin: isBotAdmin(conn, participants)
    };
}

async function botAdminCheck(ctx, data) {
    if (!data.botAdmin) {
        await ctx.reply(
            '❌ NEXA BOT must be a group admin first.\n\n' +
            'Please make NEXA BOT an administrator and try again.'
        );

        return false;
    }

    return true;
}

async function adminCommand(conn, ctx, action) {
    const data = await groupCheck(conn, ctx);
    if (!data) return;

    if (!await botAdminCheck(ctx, data)) return;

    const target = getTarget(
        ctx.m,
        ctx.args,
        data.participants
    );

    if (!target) {
        return ctx.reply(
            '❌ Please mention a member, reply to their message, ' +
            'or provide their phone number.'
        );
    }

    const jid = memberJid(target);

    if (!jid) {
        return ctx.reply('❌ Could not identify this member.');
    }

    try {
        const result = await conn.groupParticipantsUpdate(
            ctx.from,
            [jid],
            action
        );

        const status = result?.[0]?.status;

        const messages = {
            promote: '🔼 Member promoted successfully.',
            demote: '🔽 Member demoted successfully.',
            remove: '🚫 Member removed successfully.'
        };

        if (status && !['200', '202'].includes(String(status))) {
            return ctx.reply(
                `⚠️ WhatsApp returned status: ${status}\n` +
                'The action may not have completed.'
            );
        }

        await conn.sendMessage(ctx.from, {
            text: `${messages[action]}\n\n@${getNumber(jid)}`,
            mentions: [jid]
        });

    } catch (error) {
        console.error('[NEXA BOT ADMIN ACTION]', error);

        await ctx.reply(
            `❌ ${action.toUpperCase()} failed.\n\n` +
            `${error.message || 'Unknown WhatsApp error'}`
        );
    }
}

// ==========================================
//                 PROMOTE
// ==========================================

cmd({
    pattern: 'promote',
    alias: ['admin'],
    desc: 'Promote a group member.',
    category: 'group',
    react: '🔼',
    filename: __filename
}, async (conn, mek, m, ctx) => {
    await adminCommand(conn, { ...ctx, m }, 'promote');
});

// ==========================================
//                 DEMOTE
// ==========================================

cmd({
    pattern: 'demote',
    alias: ['unadmin'],
    desc: 'Remove group admin status.',
    category: 'group',
    react: '🔽',
    filename: __filename
}, async (conn, mek, m, ctx) => {
    await adminCommand(conn, { ...ctx, m }, 'demote');
});

// ==========================================
//                  REMOVE
// ==========================================

cmd({
    pattern: 'remove',
    alias: ['kick'],
    desc: 'Remove a group member.',
    category: 'group',
    react: '🚫',
    filename: __filename
}, async (conn, mek, m, ctx) => {
    await adminCommand(conn, { ...ctx, m }, 'remove');
});

// ==========================================
//                   ADD
// ==========================================

cmd({
    pattern: 'add',
    desc: 'Add a member using phone number.',
    category: 'group',
    react: '➕',
    filename: __filename
}, async (conn, mek, m, ctx) => {
    const data = await groupCheck(conn, ctx);
    if (!data) return;

    if (!await botAdminCheck(ctx, data)) return;

    const n = String(ctx.args?.[0] || '').replace(/\D/g, '');

    if (n.length < 8 || n.length > 15) {
        return ctx.reply(
            '❌ Usage: .add 947XXXXXXXX'
        );
    }

    try {
        const result = await conn.groupParticipantsUpdate(
            ctx.from,
            [n + '@s.whatsapp.net'],
            'add'
        );

        await ctx.reply(
            '➕ Add request sent successfully.\n\n' +
            'WhatsApp may require the person to accept an invitation.'
        );

        console.log('[NEXA BOT ADD RESULT]', result);

    } catch (error) {
        console.error('[NEXA BOT ADD]', error);

        await ctx.reply(
            `❌ Add failed: ${error.message}`
        );
    }
});

// ==========================================
//                  MUTE
// ==========================================

cmd({
    pattern: 'mute',
    desc: 'Allow only admins to send messages.',
    category: 'group',
    react: '🔇',
    filename: __filename
}, async (conn, mek, m, ctx) => {
    const data = await groupCheck(conn, ctx);
    if (!data) return;

    if (!await botAdminCheck(ctx, data)) return;

    try {
        await conn.groupSettingUpdate(
            ctx.from,
            'announcement'
        );

        await ctx.reply(
            '🔇 Group muted successfully.\n\n' +
            'Only admins can send messages.'
        );

    } catch (error) {
        await ctx.reply(`❌ Mute failed: ${error.message}`);
    }
});

// ==========================================
//                 UNMUTE
// ==========================================

cmd({
    pattern: 'unmute',
    desc: 'Allow all members to send messages.',
    category: 'group',
    react: '🔊',
    filename: __filename
}, async (conn, mek, m, ctx) => {
    const data = await groupCheck(conn, ctx);
    if (!data) return;

    if (!await botAdminCheck(ctx, data)) return;

    try {
        await conn.groupSettingUpdate(
            ctx.from,
            'not_announcement'
        );

        await ctx.reply(
            '🔊 Group unmuted successfully.\n\n' +
            'All members can send messages.'
        );

    } catch (error) {
        await ctx.reply(`❌ Unmute failed: ${error.message}`);
    }
});

// ==========================================
//                 GROUP INFO
// ==========================================

cmd({
    pattern: 'groupinfo',
    alias: ['ginfo', 'infogroup'],
    desc: 'Show group information.',
    category: 'group',
    react: '📊',
    filename: __filename
}, async (conn, mek, m, ctx) => {
    if (!ctx.isGroup) {
        return ctx.reply('❌ Group only command.');
    }

    try {
        const metadata = await conn.groupMetadata(ctx.from);
        const participants = metadata.participants || [];
        const admins = getGroupAdmins(participants);

        const owner = metadata.owner || '';

        const text = `
╭━━❨ ♆ NEXA INFO ♆ ❩━╮

📌 *GROUP NAME*
${metadata.subject || 'Unknown'}

📝 *DESCRIPTION*
${metadata.desc || 'No description'}

🆔 *GROUP ID*
${ctx.from}

👥 *TOTAL MEMBERS*
${participants.length}

👑 *TOTAL ADMINS*
${admins.length}

🎖️ *GROUP OWNER*
${owner ? '@' + getNumber(owner) : 'Unknown'}

🔐 *GROUP SETTINGS*
${metadata.announce ? 'Admins Only' : 'All Members'}

╰━━━━━━━━━━━━━━━╯

⚡ Powered by ${BOT_NAME}
`.trim();

        await conn.sendMessage(ctx.from, {
            text,
            mentions: owner ? [owner] : []
        }, { quoted: mek });

    } catch (error) {
        await ctx.reply(
            `❌ Group info failed: ${error.message}`
        );
    }
});

// ==========================================
//                GROUP LINK
// ==========================================

cmd({
    pattern: 'grouplink',
    alias: ['linkgroup', 'invite'],
    desc: 'Get group invite link.',
    category: 'group',
    react: '🔗',
    filename: __filename
}, async (conn, mek, m, ctx) => {
    const data = await groupCheck(conn, ctx);
    if (!data) return;

    if (!await botAdminCheck(ctx, data)) return;

    try {
        const code = await conn.groupInviteCode(ctx.from);

        await ctx.reply(
            `🔗 *${data.metadata.subject}*\n\n` +
            `https://chat.whatsapp.com/${code}`
        );

    } catch (error) {
        await ctx.reply(
            `❌ Group link failed: ${error.message}`
        );
    }
});

// ==========================================
//                RESET LINK
// ==========================================

cmd({
    pattern: 'resetlink',
    desc: 'Reset group invite link.',
    category: 'group',
    react: '🔄',
    filename: __filename
}, async (conn, mek, m, ctx) => {
    const data = await groupCheck(conn, ctx);
    if (!data) return;

    if (!await botAdminCheck(ctx, data)) return;

    try {
        const code = await conn.groupRevokeInvite(ctx.from);

        await ctx.reply(
            '🔄 *GROUP LINK RESET SUCCESSFUL!*\n\n' +
            `https://chat.whatsapp.com/${code}`
        );

    } catch (error) {
        await ctx.reply(
            `❌ Reset link failed: ${error.message}`
        );
    }
});

// ==========================================
//                  TAG ALL
// ==========================================

cmd({
    pattern: 'tagall',
    alias: ['everyone', 'all'],
    desc: 'Mention all group members.',
    category: 'group',
    react: '📢',
    filename: __filename
}, async (conn, mek, m, ctx) => {
    const data = await groupCheck(conn, ctx);
    if (!data) return;

    const members = data.participants
        .map(memberJid)
        .filter(Boolean);

    if (!members.length) {
        return ctx.reply('❌ No members found.');
    }

    const message = ctx.q || 'Attention everyone!';

    let output =
        `╭━❨ ♆ NEXA TAG ALL ♆ ❩━╮\n\n`;

    output += `📢 *${message}*\n\n`;

    members.forEach((jid, i) => {
        output += `${i + 1}. @${getNumber(jid)}\n`;
    });

    output += '\n╰━━━━━━━━━━━━━━━━━╯';

    await conn.sendMessage(ctx.from, {
        text: output,
        mentions: members
    }, { quoted: mek });
});

// ==========================================
//                  HIDETAG
// ==========================================

cmd({
    pattern: 'hidetag',
    alias: ['htag'],
    desc: 'Hidden mention all members.',
    category: 'group',
    react: '📣',
    filename: __filename
}, async (conn, mek, m, ctx) => {
    const data = await groupCheck(conn, ctx);
    if (!data) return;

    const members = data.participants
        .map(memberJid)
        .filter(Boolean);

    if (!members.length) {
        return ctx.reply('❌ No members found.');
    }

    await conn.sendMessage(ctx.from, {
        text: ctx.q || '📢 Attention everyone!',
        mentions: members
    }, { quoted: mek });
});

// ==========================================
//                  ADMINS
// ==========================================

cmd({
    pattern: 'admins',
    alias: ['gadmins'],
    desc: 'Show group administrators.',
    category: 'group',
    react: '👑',
    filename: __filename
}, async (conn, mek, m, ctx) => {
    if (!ctx.isGroup) {
        return ctx.reply('❌ Group only command.');
    }

    try {
        const metadata = await conn.groupMetadata(ctx.from);
        const admins = getGroupAdmins(
            metadata.participants || []
        );

        if (!admins.length) {
            return ctx.reply('❌ No admins found.');
        }

        let output =
            '╭━❨ GROUP ADMINS ❩━╮\n\n';

        admins.forEach((admin, i) => {
            const jid = memberJid(admin);
            output += `${i + 1}. @${getNumber(jid)}\n`;
        });

        output += '\n╰━━━━━━━━━━━━━━━━╯';

        await conn.sendMessage(ctx.from, {
            text: output,
            mentions: admins.map(memberJid).filter(Boolean)
        }, { quoted: mek });

    } catch (error) {
        await ctx.reply(
            `❌ Admin list failed: ${error.message}`
        );
    }
});

// ==========================================
//               SET GROUP NAME
// ==========================================

cmd({
    pattern: 'setgname',
    desc: 'Change group name.',
    category: 'group',
    react: '✏️',
    filename: __filename
}, async (conn, mek, m, ctx) => {
    const data = await groupCheck(conn, ctx);
    if (!data) return;

    if (!await botAdminCheck(ctx, data)) return;

    if (!ctx.q) {
        return ctx.reply(
            'Usage: .setgname New Group Name'
        );
    }

    try {
        await conn.groupUpdateSubject(
            ctx.from,
            ctx.q
        );

        await ctx.reply('✅ Group name updated successfully.');

    } catch (error) {
        await ctx.reply(
            `❌ Set name failed: ${error.message}`
        );
    }
});

// ==========================================
//             SET GROUP DESCRIPTION
// ==========================================

cmd({
    pattern: 'setgdesc',
    desc: 'Change group description.',
    category: 'group',
    react: '📝',
    filename: __filename
}, async (conn, mek, m, ctx) => {
    const data = await groupCheck(conn, ctx);
    if (!data) return;

    if (!await botAdminCheck(ctx, data)) return;

    if (!ctx.q) {
        return ctx.reply(
            'Usage: .setgdesc New Description'
        );
    }

    try {
        await conn.groupUpdateDescription(
            ctx.from,
            ctx.q
        );

        await ctx.reply(
            '✅ Group description updated successfully.'
        );

    } catch (error) {
        await ctx.reply(
            `❌ Set description failed: ${error.message}`
        );
    }
});

// ==========================================
//                GROUP PIC
// ==========================================

cmd({
    pattern: 'getpic',
    alias: ['grouppic'],
    desc: 'Get group profile picture.',
    category: 'group',
    react: '🖼️',
    filename: __filename
}, async (conn, mek, m, ctx) => {
    if (!ctx.isGroup) {
        return ctx.reply('❌ Group only command.');
    }

    try {
        const url = await conn.profilePictureUrl(
            ctx.from,
            'image'
        );

        await conn.sendMessage(ctx.from, {
            image: { url },
            caption:
                `🖼️ *${ctx.groupName || 'Group Picture'}*\n\n` +
                `⚡ ${BOT_NAME}`
        }, { quoted: mek });

    } catch (error) {
        console.error('[NEXA BOT GROUP PIC]', error);

        await ctx.reply(
            '❌ Group profile picture is unavailable.'
        );
    }
});

// ==========================================
//                GROUP MENU
// ==========================================

cmd({
    pattern: 'group',
    alias: ['groupsettings'],
    desc: 'Show group commands.',
    category: 'group',
    react: '⚙️',
    filename: __filename
}, async (conn, mek, m, ctx) => {
    if (!ctx.isGroup) {
        return ctx.reply('❌ Group only command.');
    }

    const text = `
╭━━❨ ♆ NEXA GROUP ♆ ❩━━╮

🔼 *ADMIN MANAGEMENT*
.promote
.demote
.add 947XXXXXXXX
.remove
.kick

🔇 *GROUP CONTROL*
.mute
.unmute
.setgname
.setgdesc

📊 *GROUP INFORMATION*
.groupinfo
.admins
.grouplink
.resetlink
.getpic

📢 *MEMBER MANAGEMENT*
.tagall
.hidetag

╰━━━━━━━━━━━━━━━━━━╯

⚡ Powered by ${BOT_NAME}
`;

    await ctx.reply(text.trim());
});

console.log('✅ NEXA BOT GROUP V2 Plugin Loaded Successfully');
