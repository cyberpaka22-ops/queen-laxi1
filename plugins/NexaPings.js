'use strict';

const config = require('../config');
const { cmd } = require('./NexaCard');

// ==========================================
//          NEXA BOT BUSINESS PINTEREST
// ==========================================

const PREFIX = config.PREFIX || '';
const BOT_NAME = config.BOT_NAME || '❨ ♆ ɴᴇxᴀ ʙᴏᴛ ♆ ❩';
const DEVELOPER = 'Developer: dinux';
const FOOTER = '_nexa bot • Private Bot Menu_';

const API = 'https://api-nomo.zone.id/api/pinterest';
const DEFAULT_COUNT = 5;
const MAX_COUNT = 10;
const TIMEOUT = 25000;

// ==========================================
//              HELPERS
// ==========================================

async function getJSON(url, tries = 2) {
    let lastError;

    for (let i = 0; i < tries; i++) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), TIMEOUT);

        try {
            const res = await fetch(url, {
                headers: { 'User-Agent': 'Mozilla/5.0' },
                signal: controller.signal
            });

            if (!res.ok) throw new Error('HTTP ' + res.status);
            return await res.json();

        } catch (e) {
            lastError = e;
        } finally {
            clearTimeout(timer);
        }
    }

    throw lastError;
}

function shuffle(list) {
    const arr = [...list];

    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }

    return arr;
}

async function react(conn, from, mek, text) {
    try {
        await conn.sendMessage(from, { react: { text, key: mek.key } });
    } catch (e) {
        console.log('[PINTEREST REACTION]', e.message);
    }
}

// ==========================================
//            PINTEREST COMMAND
// ==========================================

cmd({
    pattern: 'pinterest',
    alias: ['pin', 'pinsearch', 'pins'],
    desc: 'NEXA BOT Premium Pinterest Image Search',
    category: 'search',
    react: '📌',
    filename: __filename
},

async (conn, mek, m, { from, args, reply }) => {

    try {

        const list = Array.isArray(args) ? [...args] : [];
        let count = DEFAULT_COUNT;

        // අන්තිමට අංකයක් තිබ්බොත් = image ගණන (උදා: .pin anime 8)
        if (list.length > 1 && /^\d{1,2}$/.test(list[list.length - 1])) {
            count = Math.min(Math.max(parseInt(list.pop(), 10), 1), MAX_COUNT);
        }

        const query = list.join(' ').trim();

        if (!query) {
            return reply(
                `╭━━〔 📌 NEXA BOT PINTEREST 〕━━╮\n\n` +
                `⚠️ *සෙවීමට වචනයක් දෙන්න!*\n\n` +
                `✦ ${PREFIX}pin anime\n` +
                `✦ ${PREFIX}pin anime wallpaper 8\n\n` +
                `╰━━━━━━━━━━━━━━━━━━━━╯`
            );
        }

        await react(conn, from, mek, '⏳');

        const data = await getJSON(`${API}?q=${encodeURIComponent(query)}`);
        const results = (data && data.status && Array.isArray(data.result) ? data.result : [])
            .filter(item => item && /^https?:\/\//.test(item.image || ''));

        if (!results.length) {
            await react(conn, from, mek, '❌');
            return reply(`❌ *"${query}"* සඳහා images හමු වුණේ නැහැ.`);
        }

        const picks = shuffle(results).slice(0, count);
        let sent = 0;

        for (let i = 0; i < picks.length; i++) {
            const item = picks[i];

            const caption =
                `╭━━〔 📌 *NEXA BOT PINTEREST* 〕━━╮\n` +
                `┃ 🔎 *Query* ➜ ${query}\n` +
                `┃ 🖼️ *Image* ➜ ${i + 1}/${picks.length}\n` +
                `┃ 📝 *Title* ➜ ${item.title || 'No title'}\n` +
                `┃ 👤 *By* ➜ ${item.uploader || 'Unknown'}\n` +
                `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
                `👨‍💻 ${DEVELOPER}\n\n${FOOTER}`;

            try {
                await conn.sendMessage(from, {
                    image: { url: item.image },
                    caption
                }, { quoted: mek });

                sent++;
            } catch (e) {
                console.log('[PINTEREST SEND]', e.message);
            }
        }

        if (!sent) throw new Error('Images යවන්න බැරි වුණා');

        await react(conn, from, mek, '✅');

    } catch (error) {

        console.error('[NEXA BOT PINTEREST ERROR]', error);
        await react(conn, from, mek, '❌');

        return reply(
            '❌ *NEXA BOT PINTEREST ERROR*\n\n' +
            'Error: ' + error.message
        );
    }
});
