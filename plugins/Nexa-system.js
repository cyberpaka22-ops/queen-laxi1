
'use strict';

const config = require('../config');
const { cmd } = require('./NexaCard');
const os = require('os');

// ==========================================
//          NEXA BOT BUSINESS SYSTEM
// ==========================================

const PREFIX = config.PREFIX || '';

const BOT_NAME = config.BOT_NAME || '❨ ♆ ɴᴇxᴀ ʙᴏᴛ ♆ ❩';

const SYSTEM_IMAGE = 'https://litter.catbox.moe/x7m785.jpg';

const DEVELOPER = '🧚‍♂️ dinux 🧚‍♂️';

// ==========================================
//               FORMAT BYTES
// ==========================================

function formatBytes(bytes) {

    if (!Number.isFinite(bytes) || bytes < 0) {
        return 'Unknown';
    }

    if (bytes === 0) return '0 B';

    const units = ['B', 'KB', 'MB', 'GB', 'TB'];

    const index = Math.floor(Math.log(bytes) / Math.log(1024));

    const value = bytes / Math.pow(1024, index);

    return `${value.toFixed(2)} ${units[index]}`;
}

// ==========================================
//                RUNTIME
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
//             SRI LANKA TIME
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

    return { date, time };
}

// ==========================================
//                MENTION
// ==========================================

function getMention(jid) {

    if (!jid) return 'Owner';

    return '@' + jid.split('@')[0].split(':')[0];
}

// ==========================================
//               BOT NUMBER
// ==========================================

function getPhoneNumber(conn) {

    const id = conn.user?.id || '';

    return id.split(':')[0].split('@')[0] || 'Unknown';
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
//              SYSTEM COMMAND
// ==========================================

cmd({

    pattern: 'system',
    alias: ['sys', 'server', 'systeminfo'],
    desc: 'NEXA BOT Premium System Information',
    category: 'main',
    react: '⚙️',
    filename: __filename

}, async (conn, mek, m, {

    from,
    sender,
    reply

}) => {

    try {

        // ==================================
        //              REACTION
        // ==================================

        try {

            await conn.sendMessage(from, {
                react: {
                    text: '⚙️',
                    key: mek.key
                }
            });

        } catch (e) {
            console.log('[SYSTEM REACTION]', e.message);
        }

        // ==================================
        //             SYSTEM DATA
        // ==================================

        const sl = getSriLankaTime();

        const uptime = getRuntime(process.uptime());

        const botNumber = getPhoneNumber(conn);

        const activeSessions = getActiveSessions();

        const mention = getMention(sender);

        // RAM INFORMATION
        const totalRAM = os.totalmem();

        const freeRAM = os.freemem();

        const usedRAM = totalRAM - freeRAM;

        const ramPercentage = (
            (usedRAM / totalRAM) * 100
        ).toFixed(1);

        // PROCESS MEMORY
        const memory = process.memoryUsage();

        // CPU INFORMATION
        const cpus = os.cpus();

        const cpuName = cpus[0]?.model || 'Unknown';

        const cpuCores = cpus.length;

        // OPERATING SYSTEM
        const platform = os.platform();

        const architecture = os.arch();

        const osName = `${platform} ${os.release()}`;

        // NODE VERSION
        const nodeVersion = process.version;

        // ==================================
        //             SYSTEM MESSAGE
        // ==================================

        const message = `╭━━━━━━━━━━━━━━━━━━━╮
┃  🖥️ *𝗡𝗘𝗫𝗔 𝗕𝗢𝗧 𝗦𝗬𝗦𝗧𝗘𝗠*
╰━━━━━━━━━━━━━━━━━━━╯

🤍 Hello *${mention}*

📊 *System Overview*
• 🤖 *Bot* ➜ ${BOT_NAME}
• 📡 *Status* ➜ 🟢 ONLINE
• ⏰ *Time* ➜ ${sl.time}
• 📅 *Date* ➜ ${sl.date}
• ⚡ *Runtime* ➜ ${uptime}

🖥️ *Server*
• 💻 *Platform* ➜ ${platform}
• ⚙️ *Arch* ➜ ${architecture}
• 🌐 *OS* ➜ ${osName}
• 📦 *Node.js* ➜ ${nodeVersion}

🧠 *CPU*
• 🔧 *Model* ➜ ${cpuName}
• 🔢 *Cores* ➜ ${cpuCores}

💾 *RAM*
• 📦 *Total* ➜ ${formatBytes(totalRAM)}
• 🟢 *Free* ➜ ${formatBytes(freeRAM)}
• 🔴 *Used* ➜ ${formatBytes(usedRAM)}
• 📊 *Usage* ➜ ${ramPercentage}%

⚙️ *Bot Memory*
• 🧠 *RSS* ➜ ${formatBytes(memory.rss)}
• 📚 *Heap Total* ➜ ${formatBytes(memory.heapTotal)}
• 📖 *Heap Used* ➜ ${formatBytes(memory.heapUsed)}
• 💾 *External* ➜ ${formatBytes(memory.external)}

📱 *Connection*
• 📞 *WhatsApp No* ➜ ${botNumber}
• 👥 *Sessions* ➜ ${activeSessions}
• 📡 *Connection* ➜ 🟢 CONNECTED

🛠️ *Quick Commands*
• 🧚‍♂️ ${PREFIX}alive
• 🧚‍♂️ ${PREFIX}ping
• 🧚‍♂️ ${PREFIX}menu
• 🧚‍♂️ ${PREFIX}settings

⚡ Fast • Secure • Premium
👨‍💻 ${DEVELOPER}

_nexa bot • Private Bot Menu_`;

        // ==================================
        //     SEND (PDF card + fake vCard)
        // ==================================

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

        console.error('[NEXA BOT SYSTEM ERROR]', error);

        return reply(
            '❌ *NEXA BOT SYSTEM ERROR*\n\n' +
            'Unable to load system information.\n\n' +
            'Error: ' + error.message
        );

    }

});
