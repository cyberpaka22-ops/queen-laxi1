'use strict';

const config = require('../config');
const { cmd } = require('./NexaCard');

// ==========================================
//            NEXA BOT IMAGE SEARCH
//   API: https://api-nomo.zone.id/api/image
// ==========================================

const API = 'https://api-nomo.zone.id/api/image';
const PREFIX = config.PREFIX || '';

const MAX_IMAGES = 5;        // එක පාරකට යවන උපරිම images ගණන
const MAX_QUERY = 100;       // query එකේ උපරිම අකුරු
const TIMEOUT = 30000;       // ms
const IMAGE_DELAY = 800;     // images අතර delay (ms)

const fetchFn = typeof fetch === 'function' ? fetch : require('node-fetch');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// ==========================================
//               API REQUEST
// ==========================================

async function searchImages(query) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT);

    try {
        const res = await fetchFn(`${API}?query=${encodeURIComponent(query)}`, {
            signal: ctrl.signal,
            headers: { 'User-Agent': 'Mozilla/5.0' }
        });

        if (!res.ok) throw new Error(`API error (${res.status})`);

        const data = await res.json();

        if (data?.status === false) {
            throw new Error(String(data.message || data.error || 'API එක error එකක් දුන්නා'));
        }

        const raw = data?.result?.images || data?.images || data?.result || data?.data || [];

        return (Array.isArray(raw) ? raw : [])
            .map(i => typeof i === 'string' ? { url: i, description: '' } : { url: i?.url || i?.link, description: i?.description || i?.title || '' })
            .filter(i => /^https?:\/\//i.test(i.url || ''));

    } catch (e) {
        if (e.name === 'AbortError') throw new Error('API එක respond කළේ නැහැ (timeout)');
        throw e;
    } finally {
        clearTimeout(timer);
    }
}

// Hotlink block වලට බය නිසා image එක download කරලා buffer එකක් විදියට යවනවා
async function downloadImage(url) {
    try {
        const res = await fetchFn(url, {
            headers: { 'User-Agent': 'Mozilla/5.0', 'Referer': 'https://pixabay.com/' }
        });
        if (!res.ok) throw new Error('http ' + res.status);
        const buf = Buffer.from(await res.arrayBuffer());
        return buf.length ? buf : null;
    } catch {
        return null;
    }
}

// ==========================================
//                 CAPTION
// ==========================================

function tags(description) {
    return String(description || '')
        .split(',')
        .map(t => t.trim())
        .filter(Boolean)
        .slice(0, 6)
        .join(', ');
}

function buildCaption(query, index, total, description) {
    const info = tags(description);

    return (
        '╭━━━━━━━━━━━━━━━━━━━╮\n' +
        '┃  🖼️ *𝗡𝗘𝗫𝗔 𝗕𝗢𝗧 𝗜𝗠𝗔𝗚𝗘*\n' +
        '╰━━━━━━━━━━━━━━━━━━━╯\n\n' +
        `• 🔎 *Query* ➜ ${query}\n` +
        `• 📸 *Image* ➜ ${index}/${total}\n` +
        (info ? `• 🏷️ *Tags* ➜ ${info}\n` : '') +
        '\n_nexa bot • Private Bot Menu_'
    );
}

// ==========================================
//             IMAGE SEARCH COMMAND
// ==========================================

cmd({
    pattern: 'image',
    alias: ['imgsearch', 'pic', 'photo', 'pixabay'],
    desc: 'Search images and send them',
    category: 'search',
    react: '🖼️',
    filename: __filename

}, async (conn, mek, m, { from, q, reply }) => {

    let loading = null;

    const removeLoading = async () => {
        try {
            if (loading?.key) await conn.sendMessage(from, { delete: loading.key });
        } catch { /* ignore */ }
    };

    try {

        const query = (q || '').trim();

        if (!query) {
            return reply(
                '📖 *භාවිතා කරන විදිය*\n\n' +
                'Pixabay වලින් images සොයලා යවනවා.\n\n' +
                '📌 *උදාහරණ:*\n' +
                `▫️ \`${PREFIX}image Cat\`\n` +
                `▫️ \`${PREFIX}image Sri Lanka beach\`\n\n` +
                `🔤 Query එකේ උපරිම අකුරු *${MAX_QUERY}*`
            );
        }

        if (query.length > MAX_QUERY) {
            return reply(`⚠️ Query එක දිග වැඩියි (උපරිම *${MAX_QUERY}* අකුරු).`);
        }

        loading = await conn.sendMessage(from, {
            text: `⏳ *"${query}"* images සොයනවා...\nපොඩ්ඩක් ඉන්න.`
        }, { quoted: mek });

        const images = (await searchImages(query)).slice(0, MAX_IMAGES);

        if (!images.length) {
            await removeLoading();
            return reply(`📭 *"${query}"* සඳහා images හමු වුණේ නැහැ.`);
        }

        let sent = 0;

        for (let i = 0; i < images.length; i++) {
            const item = images[i];
            const caption = buildCaption(query, i + 1, images.length, item.description);

            const buffer = await downloadImage(item.url);
            const image = buffer || { url: item.url };

            try {
                await conn.sendMessage(from, { image, caption }, { quoted: mek });
                sent++;
            } catch (e) {
                console.log('[NEXA BOT IMAGE SEND FAILED]', e.message);
            }

            if (i < images.length - 1) await sleep(IMAGE_DELAY);
        }

        await removeLoading();

        if (!sent) throw new Error('Images යවන්න බැරි වුණා');

    } catch (error) {

        console.error('[NEXA BOT IMAGE SEARCH ERROR]', error);

        await removeLoading();

        return reply(
            '❌ *Image Search අසාර්ථකයි*\n\n' +
            '🔄 නැවත උත්සාහ කරන්න.\n\n' +
            '🛠️ *Reason:* ' + (error.message || 'Unknown error')
        );
    }
});
