'use strict';

const config = require('../config');
const { cmd } = require('./NexaCard');

// ==========================================
//           NEXA BOT BUSINESS ANIME
// ==========================================

const PREFIX = config.PREFIX || '';
const DEVELOPER = 'Developer: dinux';
const FOOTER = '_nexa bot • Private Bot Menu_';

const API_MAIN = 'https://api-nomo.zone.id/api/animesearch';
const API_BACKUP = 'https://api.jikan.moe/v4/anime';   // free • no key
const TIMEOUT = 25000;
const MAX_LIST = 6;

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
        console.log('[ANIME REACTION]', e.message);
    }
}

// MAL thumbnail (50x70) → ලොකු image එකක්
function bigImage(url) {
    return String(url || '').replace(/\/r\/\d+x\d+\//, '/');
}

async function searchAnime(query) {

    // 1) MAIN API
    try {
        const data = await getJSON(`${API_MAIN}?q=${encodeURIComponent(query)}`);

        if (data && data.status && Array.isArray(data.result) && data.result.length) {
            return data.result.map(a => ({
                title: a.title,
                description: a.description,
                type: a.type,
                episodes: a.episodes,
                score: a.score,
                image: bigImage(a.imageUrl),
                link: a.link
            }));
        }
    } catch (e) {
        console.log('[ANIME MAIN]', e.message);
    }

    // 2) BACKUP API (JIKAN)
    try {
        const data = await getJSON(`${API_BACKUP}?q=${encodeURIComponent(query)}&limit=${MAX_LIST}`);

        if (data && Array.isArray(data.data) && data.data.length) {
            return data.data.map(a => ({
                title: a.title,
                description: a.synopsis,
                type: a.type,
                episodes: a.episodes,
                score: a.score,
                image: a.images && a.images.jpg && a.images.jpg.large_image_url,
                link: a.url
            }));
        }
    } catch (e) {
        console.log('[ANIME BACKUP]', e.message);
    }

    return [];
}

function short(text, max) {
    const t = String(text || 'No description').replace(/\s+/g, ' ').trim();
    return t.length > max ? t.slice(0, max - 1) + '…' : t;
}

// ==========================================
//            ANIME COMMAND
// ==========================================

cmd({
    pattern: 'animesearch',
    alias: ['anime', 'mal', 'animeinfo'],
    desc: 'NEXA BOT Premium Anime Search',
    category: 'search',
    react: '🎌',
    filename: __filename
},

async (conn, mek, m, { from, q, reply }) => {

    try {

        const query = String(q || '').trim();

        if (!query) {
            return reply(
                `╭━━〔 🎌 NEXA ANIME 〕━╮\n\n` +
                `⚠️ *Anime නමක් දෙන්න!*\n\n` +
                `✦ ${PREFIX}anime Naruto\n` +
                `✦ ${PREFIX}anime One Piece\n\n` +
                `╰━━━━━━━━━━━━━━━━━━━╯`
            );
        }

        await react(conn, from, mek, '⏳');

        const results = await searchAnime(query);

        if (!results.length) {
            await react(conn, from, mek, '❌');
            return reply(`❌ *"${query}"* සඳහා anime හමු වුණේ නැහැ.`);
        }

        const top = results[0];
        const others = results.slice(1, MAX_LIST);

        let caption =
            `╭━〔 🎌 *NEXA ANIME* ❩━╮\n` +
            `┃ 🎬 *Title* ➜ ${top.title}\n` +
            `┃ 📺 *Type* ➜ ${top.type || 'N/A'}\n` +
            `┃ 🎞️ *Episodes* ➜ ${top.episodes || 'N/A'}\n` +
            `┃ ⭐ *Score* ➜ ${top.score || 'N/A'}\n` +
            `╰━━━━━━━━━━━━━━━━━━╯\n\n` +
            `📝 ${short(top.description, 450)}\n\n` +
            `🔗 ${top.link}\n`;

        if (others.length) {
            caption += `\n🔎 *වෙනත් ප්‍රතිඵල*\n` +
                others.map((a, i) => `• ${i + 1}. ${short(a.title, 45)} ➜ ⭐ ${a.score || 'N/A'}`).join('\n') +
                '\n';
        }

        caption += `\n👨‍💻 ${DEVELOPER}\n\n${FOOTER}`;

        if (top.image && /^https?:\/\//.test(top.image)) {
            try {
                await conn.sendMessage(from, {
                    image: { url: top.image },
                    caption
                }, { quoted: mek });
            } catch (e) {
                await conn.sendMessage(from, { text: caption }, { quoted: mek });
            }
        } else {
            await conn.sendMessage(from, { text: caption }, { quoted: mek });
        }

        await react(conn, from, mek, '✅');

    } catch (error) {

        console.error('[NEXA BOT ANIME ERROR]', error);
        await react(conn, from, mek, '❌');

        return reply(
            '❌ *NEXA BOT ANIME ERROR*\n\n' +
            'Error: ' + error.message
        );
    }
});
