'use strict';

const config = require('../config');
const { cmd } = require('./NexaCard');

// ==========================================
//           NEXA BOT BUSINESS TOOLS
//   (free APIs • API key නැහැ • limit නැහැ)
// ==========================================

const PREFIX = config.PREFIX || '';
const DEVELOPER = 'Developer: dinux';
const FOOTER = '_nexa bot • Private Bot Menu_';
const TIMEOUT = 20000;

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
        console.log('[TOOLS REACTION]', e.message);
    }
}

function usage(icon, title, lines) {
    return `╭━〔 ${icon} NEXA ${title} 〕━╮\n\n⚠️ *Usage*\n\n` +
        lines.map(l => `✦ ${PREFIX}${l}`).join('\n') +
        `\n\n╰━━━━━━━━━━━━━━━━━━━━╯`;
}

function box(icon, title, rows) {
    return `╭━〔 ${icon} *NEXA ${title}* ❩━╮\n` +
        rows.map(r => `┃ ${r}`).join('\n') +
        `\n╰━━━━━━━━━━━━━━━━━━━╯\n\n👨‍💻 ${DEVELOPER}\n\n${FOOTER}`;
}

function short(text, max) {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    return t.length > max ? t.slice(0, max - 1) + '…' : t;
}

// ==========================================
//             WEATHER (wttr.in)
// ==========================================

cmd({
    pattern: 'weather',
    alias: ['wtr', 'climate'],
    desc: 'NEXA BOT Weather Report',
    category: 'search',
    react: '🌦️',
    filename: __filename
},

async (conn, mek, m, { from, q, reply }) => {

    try {

        const city = String(q || '').trim();
        if (!city) return reply(usage('🌦️', 'WEATHER', ['weather Colombo', 'weather Kandy']));

        await react(conn, from, mek, '⏳');

        const d = await getJSON(`https://wttr.in/${encodeURIComponent(city)}?format=j1`);
        const now = d && d.current_condition && d.current_condition[0];
        const area = d && d.nearest_area && d.nearest_area[0];

        if (!now) throw new Error('City එක හමු වුණේ නැහැ');

        const place = area
            ? `${area.areaName[0].value}, ${area.country[0].value}`
            : city;

        await conn.sendMessage(from, {
            text: box('🌦️', 'WEATHER', [
                `📍 *Place* ➜ ${place}`,
                `🌤️ *Sky* ➜ ${now.weatherDesc[0].value}`,
                `🌡️ *Temp* ➜ ${now.temp_C}°C (feels ${now.FeelsLikeC}°C)`,
                `💧 *Humidity* ➜ ${now.humidity}%`,
                `💨 *Wind* ➜ ${now.windspeedKmph} km/h`,
                `☁️ *Cloud* ➜ ${now.cloudcover}%`,
                `👁️ *Visibility* ➜ ${now.visibility} km`
            ])
        }, { quoted: mek });

        await react(conn, from, mek, '✅');

    } catch (error) {
        console.error('[NEXA BOT WEATHER ERROR]', error);
        await react(conn, from, mek, '❌');
        return reply('❌ *NEXA BOT WEATHER ERROR*\n\nError: ' + error.message);
    }
});

// ==========================================
//        DICTIONARY (dictionaryapi.dev)
// ==========================================

cmd({
    pattern: 'define',
    alias: ['dict', 'meaning'],
    desc: 'NEXA BOT English Dictionary',
    category: 'search',
    react: '📖',
    filename: __filename
},

async (conn, mek, m, { from, q, reply }) => {

    try {

        const word = String(q || '').trim().split(/\s+/)[0];
        if (!word) return reply(usage('📖', 'DICTIONARY', ['define love', 'define serendipity']));

        await react(conn, from, mek, '⏳');

        const d = await getJSON(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`);
        const entry = Array.isArray(d) ? d[0] : null;
        if (!entry) throw new Error('වචනය හමු වුණේ නැහැ');

        const phonetic = entry.phonetic || (entry.phonetics.find(p => p.text) || {}).text || '-';
        const meanings = entry.meanings.slice(0, 3).map(mn => {
            const def = mn.definitions[0];
            return `• *${mn.partOfSpeech}* ➜ ${short(def.definition, 160)}` +
                (def.example ? `\n   _"${short(def.example, 100)}"_` : '');
        });

        await conn.sendMessage(from, {
            text: box('📖', 'DICTIONARY', [
                `🔤 *Word* ➜ ${entry.word}`,
                `🔊 *Phonetic* ➜ ${phonetic}`,
                '',
                ...meanings
            ])
        }, { quoted: mek });

        await react(conn, from, mek, '✅');

    } catch (error) {
        console.error('[NEXA BOT DEFINE ERROR]', error);
        await react(conn, from, mek, '❌');
        return reply('❌ *NEXA BOT DEFINE ERROR*\n\nError: ' + error.message);
    }
});

// ==========================================
//          WIKIPEDIA (REST API)
// ==========================================

cmd({
    pattern: 'wiki',
    alias: ['wikipedia', 'wikisearch'],
    desc: 'NEXA BOT Wikipedia Search',
    category: 'search',
    react: '📚',
    filename: __filename
},

async (conn, mek, m, { from, q, reply }) => {

    try {

        const query = String(q || '').trim();
        if (!query) return reply(usage('📚', 'WIKI', ['wiki Sri Lanka', 'wiki Albert Einstein']));

        await react(conn, from, mek, '⏳');

        // search → හොඳම title එක
        const found = await getJSON(
            `https://en.wikipedia.org/w/rest.php/v1/search/title?q=${encodeURIComponent(query)}&limit=1`
        );
        const title = found && found.pages && found.pages[0] && found.pages[0].key;
        if (!title) throw new Error('Article එකක් හමු වුණේ නැහැ');

        const d = await getJSON(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`);
        if (!d || !d.extract) throw new Error('Summary එකක් නැහැ');

        const caption = box('📚', 'WIKI', [
            `📌 *${d.title}*`,
            d.description ? `🏷️ ${d.description}` : '',
            '',
            short(d.extract, 900),
            '',
            `🔗 ${d.content_urls && d.content_urls.desktop ? d.content_urls.desktop.page : ''}`
        ].filter((r, i) => r !== '' || i > 1));

        const img = d.originalimage && d.originalimage.source;

        if (img) {
            try {
                await conn.sendMessage(from, { image: { url: img }, caption }, { quoted: mek });
            } catch (e) {
                await conn.sendMessage(from, { text: caption }, { quoted: mek });
            }
        } else {
            await conn.sendMessage(from, { text: caption }, { quoted: mek });
        }

        await react(conn, from, mek, '✅');

    } catch (error) {
        console.error('[NEXA BOT WIKI ERROR]', error);
        await react(conn, from, mek, '❌');
        return reply('❌ *NEXA BOT WIKI ERROR*\n\nError: ' + error.message);
    }
});

// ==========================================
//        CURRENCY (open.er-api.com)
// ==========================================

cmd({
    pattern: 'currency',
    alias: ['convert', 'rate', 'cur'],
    desc: 'NEXA BOT Currency Converter',
    category: 'search',
    react: '💱',
    filename: __filename
},

async (conn, mek, m, { from, args, reply }) => {

    try {

        // .currency 100 usd lkr
        const amount = parseFloat(args && args[0]);
        const base = String((args && args[1]) || '').toUpperCase();
        const target = String((args && args[2]) || 'LKR').toUpperCase();

        if (!amount || !/^[A-Z]{3}$/.test(base) || !/^[A-Z]{3}$/.test(target)) {
            return reply(usage('💱', 'CURRENCY', ['currency 100 usd lkr', 'currency 50 eur']));
        }

        await react(conn, from, mek, '⏳');

        const d = await getJSON(`https://open.er-api.com/v6/latest/${base}`);
        if (!d || d.result !== 'success' || !d.rates || !d.rates[target]) {
            throw new Error('Currency code එක වැරදියි');
        }

        const rate = d.rates[target];
        const total = amount * rate;

        await conn.sendMessage(from, {
            text: box('💱', 'CURRENCY', [
                `💵 *Amount* ➜ ${amount.toLocaleString('en-US')} ${base}`,
                `💰 *Result* ➜ ${total.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${target}`,
                `📊 *Rate* ➜ 1 ${base} = ${rate} ${target}`
            ])
        }, { quoted: mek });

        await react(conn, from, mek, '✅');

    } catch (error) {
        console.error('[NEXA BOT CURRENCY ERROR]', error);
        await react(conn, from, mek, '❌');
        return reply('❌ *NEXA BOT CURRENCY ERROR*\n\nError: ' + error.message);
    }
});

// ==========================================
//         CRYPTO (Binance public API)
// ==========================================

cmd({
    pattern: 'crypto',
    alias: ['coin', 'price'],
    desc: 'NEXA BOT Crypto Price',
    category: 'search',
    react: '🪙',
    filename: __filename
},

async (conn, mek, m, { from, args, reply }) => {

    try {

        const symbol = String((args && args[0]) || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (!symbol) return reply(usage('🪙', 'CRYPTO', ['crypto btc', 'crypto eth']));

        await react(conn, from, mek, '⏳');

        const pair = symbol.endsWith('USDT') ? symbol : symbol + 'USDT';
        const d = await getJSON(`https://api.binance.com/api/v3/ticker/24hr?symbol=${pair}`);
        if (!d || !d.lastPrice) throw new Error('Coin එක හමු වුණේ නැහැ');

        const change = parseFloat(d.priceChangePercent);

        await conn.sendMessage(from, {
            text: box('🪙', 'CRYPTO', [
                `🔖 *Pair* ➜ ${d.symbol}`,
                `💲 *Price* ➜ ${parseFloat(d.lastPrice).toLocaleString('en-US', { maximumFractionDigits: 6 })}`,
                `${change >= 0 ? '📈' : '📉'} *24h* ➜ ${change.toFixed(2)}%`,
                `⬆️ *High* ➜ ${parseFloat(d.highPrice).toLocaleString('en-US')}`,
                `⬇️ *Low* ➜ ${parseFloat(d.lowPrice).toLocaleString('en-US')}`
            ])
        }, { quoted: mek });

        await react(conn, from, mek, '✅');

    } catch (error) {
        console.error('[NEXA BOT CRYPTO ERROR]', error);
        await react(conn, from, mek, '❌');
        return reply('❌ *NEXA BOT CRYPTO ERROR*\n\nError: ' + error.message);
    }
});

// ==========================================
//          COUNTRY (restcountries)
// ==========================================

cmd({
    pattern: 'country',
    alias: ['countryinfo'],
    desc: 'NEXA BOT Country Info',
    category: 'search',
    react: '🌍',
    filename: __filename
},

async (conn, mek, m, { from, q, reply }) => {

    try {

        const name = String(q || '').trim();
        if (!name) return reply(usage('🌍', 'COUNTRY', ['country Sri Lanka', 'country Japan']));

        await react(conn, from, mek, '⏳');

        const d = await getJSON(
            `https://restcountries.com/v3.1/name/${encodeURIComponent(name)}?fields=name,capital,region,subregion,population,flags,languages,currencies,area`
        );
        const c = Array.isArray(d) ? d[0] : null;
        if (!c) throw new Error('රට හමු වුණේ නැහැ');

        const currencies = Object.values(c.currencies || {}).map(x => `${x.name} (${x.symbol || ''})`).join(', ') || '-';
        const languages = Object.values(c.languages || {}).join(', ') || '-';

        const caption = box('🌍', 'COUNTRY', [
            `🏳️ *Name* ➜ ${c.name.common}`,
            `🏛️ *Capital* ➜ ${(c.capital || ['-']).join(', ')}`,
            `🧭 *Region* ➜ ${c.region} • ${c.subregion || '-'}`,
            `👥 *Population* ➜ ${Number(c.population).toLocaleString('en-US')}`,
            `📐 *Area* ➜ ${Number(c.area).toLocaleString('en-US')} km²`,
            `🗣️ *Languages* ➜ ${languages}`,
            `💰 *Currency* ➜ ${currencies}`
        ]);

        if (c.flags && c.flags.png) {
            try {
                await conn.sendMessage(from, { image: { url: c.flags.png }, caption }, { quoted: mek });
            } catch (e) {
                await conn.sendMessage(from, { text: caption }, { quoted: mek });
            }
        } else {
            await conn.sendMessage(from, { text: caption }, { quoted: mek });
        }

        await react(conn, from, mek, '✅');

    } catch (error) {
        console.error('[NEXA BOT COUNTRY ERROR]', error);
        await react(conn, from, mek, '❌');
        return reply('❌ *NEXA BOT COUNTRY ERROR*\n\nError: ' + error.message);
    }
});

// ==========================================
//          QR CODE (qrserver.com)
// ==========================================

cmd({
    pattern: 'qr',
    alias: ['qrcode', 'makeqr'],
    desc: 'NEXA BOT QR Code Generator',
    category: 'convert',
    react: '🔳',
    filename: __filename
},

async (conn, mek, m, { from, q, reply }) => {

    try {

        const text = String(q || '').trim();
        if (!text) return reply(usage('🔳', 'QR', ['qr https://example.com', 'qr Hello nexa bot']));

        await react(conn, from, mek, '⏳');

        const url = `https://api.qrserver.com/v1/create-qr-code/?size=500x500&margin=10&data=${encodeURIComponent(text)}`;

        await conn.sendMessage(from, {
            image: { url },
            caption: box('🔳', 'QR CODE', [`📝 *Data* ➜ ${short(text, 100)}`])
        }, { quoted: mek });

        await react(conn, from, mek, '✅');

    } catch (error) {
        console.error('[NEXA BOT QR ERROR]', error);
        await react(conn, from, mek, '❌');
        return reply('❌ *NEXA BOT QR ERROR*\n\nError: ' + error.message);
    }
});
