'use strict';

const config = require('../config');
const { cmd } = require('./NexaCard');

// ==========================================
//           NEXA BOT BUSINESS LYRICS
// ==========================================

const PREFIX = config.PREFIX || '';
const DEVELOPER = '*Ｐᴏᴡᴇʀᴅ ｂʏ Ｄɪɴᴜx*';

const API_MAIN = 'https://api-nomo.zone.id/api/lyrics';
const API_BACKUP = 'https://lrclib.net/api/search';   // free • no key
const TIMEOUT = 25000;
const CHUNK_SIZE = 2600;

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

async function react(conn, from, mek, text) {
    try {
        await conn.sendMessage(from, { react: { text, key: mek.key } });
    } catch (e) {
        console.log('[LYRICS REACTION]', e.message);
    }
}

function formatDuration(value) {
    if (typeof value === 'string') return value;

    const total = Math.floor(Number(value) || 0);
    if (!total) return 'Unknown';

    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function splitText(text, size) {
    const chunks = [];
    let current = '';

    for (const line of String(text).split('\n')) {
        if ((current + '\n' + line).length > size && current) {
            chunks.push(current.trim());
            current = line;
        } else {
            current += (current ? '\n' : '') + line;
        }
    }

    if (current.trim()) chunks.push(current.trim());
    return chunks;
}

async function findLyrics(query) {

    // 1) MAIN API
    try {
        const data = await getJSON(`${API_MAIN}?q=${encodeURIComponent(query)}`);
        const r = data && data.status ? data.result : null;

        if (r && r.lyrics) {
            return {
                track: r.track || query,
                artist: r.artist || 'Unknown',
                album: r.album || 'Unknown',
                duration: formatDuration(r.duration),
                lyrics: r.lyrics
            };
        }
    } catch (e) {
        console.log('[LYRICS MAIN]', e.message);
    }

    // 2) BACKUP API (LRCLIB)
    try {
        const data = await getJSON(`${API_BACKUP}?q=${encodeURIComponent(query)}`);
        const r = Array.isArray(data) ? data.find(x => x && x.plainLyrics) : null;

        if (r) {
            return {
                track: r.trackName || query,
                artist: r.artistName || 'Unknown',
                album: r.albumName || 'Unknown',
                duration: formatDuration(r.duration),
                lyrics: r.plainLyrics
            };
        }
    } catch (e) {
        console.log('[LYRICS BACKUP]', e.message);
    }

    return null;
}

// ==========================================
//             LYRICS COMMAND
// ==========================================

cmd({
    pattern: 'lyrics',
    alias: ['lyric', 'lyr', 'gee'],
    desc: 'NEXA BOT Premium Lyrics Finder',
    category: 'search',
    react: '🎼',
    filename: __filename
},

async (conn, mek, m, { from, q, reply }) => {

    try {

        const query = String(q || '').trim();

        if (!query) {
            return reply(
                `╭━━〔 🎼 NEXA LYRICS 〕━╮\n\n` +
                `⚠️ *ගීතයේ නම දෙන්න!*\n\n` +
                `✦ ${PREFIX}lyrics Lelena\n` +
                `✦ ${PREFIX}lyrics Shape of You\n\n` +
                `╰━━━━━━━━━━━━━━━━━━━━╯`
            );
        }

        await react(conn, from, mek, '⏳');

        const song = await findLyrics(query);

        if (!song) {
            await react(conn, from, mek, '❌');
            return reply(`❌ *"${query}"* සඳහා lyrics හමු වුණේ නැහැ.`);
        }

        const header =
            `╭━〔 🎼 *NEXA LYRICS* 〕━╮\n` +
            `┃ 🎵 *Track* ➜ ${song.track}\n` +
            `┃ 🎤 *Artist* ➜ ${song.artist}\n` +
            `┃ 💿 *Album* ➜ ${song.album}\n` +
            `┃ ⏱️ *Duration* ➜ ${song.duration}\n` +
            `╰━━━━━━━━━━━━━━━━━━━╯\n\n`;

        const parts = splitText(song.lyrics, CHUNK_SIZE);

        for (let i = 0; i < parts.length; i++) {
            const isFirst = i === 0;
            const isLast = i === parts.length - 1;

            await conn.sendMessage(from, {
                text:
                    (isFirst ? header : `🎼 *${song.track}* (${i + 1}/${parts.length})\n\n`) +
                    parts[i] +
                    (isLast ? `\n\n👨‍💻 ${DEVELOPER}` : '')
            }, { quoted: mek });
        }

        await react(conn, from, mek, '✅');

    } catch (error) {

        console.error('[NEXA BOT LYRICS ERROR]', error);
        await react(conn, from, mek, '❌');

        return reply(
            '❌ *NEXA BOT LYRICS ERROR*\n\n' +
            'Error: ' + error.message
        );
    }
});
