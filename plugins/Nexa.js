
'use strict';

const config = require('../config');
const { cmd } = require('./NexaCard');

// ==========================================
//           NEXA BOT BUSINESS ALIVE
// ==========================================

const PREFIX = config.PREFIX || '';

const BOT_NAME = config.BOT_NAME || '❨ ♆ ɴᴇxᴀ ʙᴏᴛ ♆ ❩';

const ALIVE_IMAGE = 'https://litter.catbox.moe/x7m785.jpg';

const DEVELOPER = 'Developer: dinux';

// ==========================================
//           SRI LANKA TIME
// ==========================================

function getSriLankaTime() {
    const now = new Date();

    const date = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Colombo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).format(now);

    const time = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Colombo',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true
    }).format(now);

    const hour = Number(
        new Intl.DateTimeFormat('en-US', {
            timeZone: 'Asia/Colombo',
            hour: '2-digit',
            hourCycle: 'h23'
        }).format(now)
    );

    return { date, time, hour };
}

// ==========================================
//                GREETING
// ==========================================

function getGreeting(hour) {
    if (hour < 12) return '*~සුභ උදෑසනක් 🌄~*';
    if (hour < 17) return '*~සුභ දහවලක් 🏞️~*';
    if (hour < 20) return '*~සුභ හැන්දෑවක් 🌅~*';

    return '*~සුභ රාත්‍රියක් 🌌~*';
}

// ==========================================
//                 RUNTIME
// ==========================================

function getRuntime(seconds) {
    seconds = Math.floor(Number(seconds) || 0);

    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    return [
        days ? `${days}d` : null,
        hours ? `${hours}h` : null,
        minutes ? `${minutes}m` : null,
        `${secs}s`
    ].filter(Boolean).join(' ');
}

// ==========================================
//              BOT NUMBER
// ==========================================

function getPhoneNumber(conn) {
    const id = conn.user?.id || '';

    return id.split(':')[0].split('@')[0] || 'Unknown';
}

// ==========================================
//                MENTION
// ==========================================

function getMention(jid) {
    if (!jid) return 'Owner';

    return '@' + jid.split('@')[0].split(':')[0];
}

// ==========================================
//             ACTIVE SESSIONS
// ==========================================

function getActiveSessions() {
    const sockets = global.activeSockets;

    if (sockets instanceof Map || sockets instanceof Set) {
        return sockets.size;
    }

    if (sockets && typeof sockets.size === 'number') {
        return sockets.size;
    }

    return 1;
}

// ==========================================
//               ALIVE COMMAND
// ==========================================

cmd({
    pattern: 'alive',
    alias: ['status', 'online'],
    desc: 'NEXA BOT Premium Alive',
    category: 'main',
    react: '📍',
    filename: __filename

}, async (conn, mek, m, {
    from,
    sender,
    reply
}) => {

    try {

        // REACTION
        try {
            await conn.sendMessage(from, {
                react: {
                    text: '📍',
                    key: mek.key
                }
            });
        } catch (e) {
            console.log('[ALIVE REACTION]', e.message);
        }

        // DATA
        const sl = getSriLankaTime();
        const greeting = getGreeting(sl.hour);

        const uptime = getRuntime(process.uptime());

        const botNumber = getPhoneNumber(conn);
        const activeSessions = getActiveSessions();

        const mention = getMention(sender);

        const website =
            config.PAIR ||
            config.WEBSITE ||
            'Not Configured';

        // MESSAGE
        const message = `╭━━━━━━━━━━━━━━━━━━━╮
┃  🧚‍♂️ *𝗡𝗘𝗫𝗔 𝗕𝗢𝗧 𝗔𝗟𝗜𝗩𝗘*
╰━━━━━━━━━━━━━━━━━━━╯

🤍 Hello *${mention}*, ${greeting}

🧩 *Bot Information*
• 🤖 *Bot* ➜ ${BOT_NAME}
• 📡 *Status* ➜ 🟢 ONLINE
• 📞 *Number* ➜ ${botNumber}
• 👥 *Sessions* ➜ ${activeSessions}
• ⏰ *Time* ➜ ${sl.time}
• 📅 *Date* ➜ ${sl.date}
• ⚡ *Runtime* ➜ ${uptime}

🛠️ *Quick Commands*
• 1️⃣ ➜ ${PREFIX}ping
• 2️⃣ ➜ ${PREFIX}system
• 3️⃣ ➜ ${PREFIX}menu
• 4️⃣ ➜ ${PREFIX}settings

⚡ Fast • Secure • Premium
👨‍💻 ${DEVELOPER}

_nexa bot • Private Bot Menu_`;

        // SEND (PDF card + fake vCard - NexaCard.js වලින්)
        await conn.sendMessage(from, {
            text: message,
            contextInfo: {
                mentionedJid: sender ? [sender] : [],
                forwardingScore: 999,
                isForwarded: true
            }
        }, {
            quoted: mek
        });

    } catch (error) {

        console.error('[NEXA BOT ALIVE ERROR]', error);

        return reply(
            '❌ *NEXA BOT ALIVE ERROR*\n\n' +
            'Error: ' + error.message
        );
    }
});
