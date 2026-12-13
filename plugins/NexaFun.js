'use strict';

const config = require('../config');
const { cmd } = require('./NexaCard');

// ==========================================
//            NEXA BOT BUSINESS FUN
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
        console.log('[FUN REACTION]', e.message);
    }
}

function box(icon, title, body) {
    return `╭━〔 ${icon} *NEXA  ${title}* 〕━╮\n\n${body}\n\n╰━━━━━━━━━━━━━━━━╯\n\n👨‍💻 ${DEVELOPER}\n\n${FOOTER}`;
}

// ==========================================
//          COMMAND TABLE
//  type: text  → fetch() text එකක් return කරන්න ඕන
//  type: image → { url, caption } return කරන්න ඕන
// ==========================================

const COMMANDS = [
    {
        pattern: 'joke',
        alias: ['jokes'],
        desc: 'Random joke',
        icon: '😂',
        type: 'text',
        run: async () => {
            const d = await getJSON('https://official-joke-api.appspot.com/random_joke');
            if (!d || !d.setup) throw new Error('Joke ලැබුණේ නැහැ');
            return `${d.setup}\n\n➜ *${d.punchline}*`;
        }
    },
    {
        pattern: 'advice',
        alias: ['upades'],
        desc: 'Random advice',
        icon: '💡',
        type: 'text',
        run: async () => {
            const d = await getJSON('https://api.adviceslip.com/advice');
            if (!d || !d.slip) throw new Error('Advice ලැබුණේ නැහැ');
            return d.slip.advice;
        }
    },
    {
        pattern: 'quote',
        alias: ['quotes', 'motivate'],
        desc: 'Random quote',
        icon: '💬',
        type: 'text',
        run: async () => {
            const d = await getJSON('https://zenquotes.io/api/random');
            if (!Array.isArray(d) || !d[0] || !d[0].q) throw new Error('Quote ලැබුණේ නැහැ');
            return `❝ ${d[0].q} ❞\n\n— *${d[0].a}*`;
        }
    },
    {
        pattern: 'catfact',
        alias: ['catfacts'],
        desc: 'Random cat fact',
        icon: '🐱',
        type: 'text',
        run: async () => {
            const d = await getJSON('https://catfact.ninja/fact');
            if (!d || !d.fact) throw new Error('Fact ලැබුණේ නැහැ');
            return d.fact;
        }
    },
    {
        pattern: 'fact',
        alias: ['randomfact', 'funfact'],
        desc: 'Random useless fact',
        icon: '🧠',
        type: 'text',
        run: async () => {
            const d = await getJSON('https://uselessfacts.jsph.pl/api/v2/facts/random?language=en');
            if (!d || !d.text) throw new Error('Fact ලැබුණේ නැහැ');
            return d.text;
        }
    },
    {
        pattern: 'dog',
        alias: ['dogpic', 'doggo'],
        desc: 'Random dog image',
        icon: '🐶',
        type: 'image',
        run: async () => {
            const d = await getJSON('https://dog.ceo/api/breeds/image/random');
            if (!d || !d.message) throw new Error('Image ලැබුණේ නැහැ');
            return { url: d.message, caption: 'Random Dog' };
        }
    },
    {
        pattern: 'cat',
        alias: ['catpic', 'kitty'],
        desc: 'Random cat image',
        icon: '🐈',
        type: 'image',
        run: async () => {
            const d = await getJSON('https://api.thecatapi.com/v1/images/search');
            if (!Array.isArray(d) || !d[0] || !d[0].url) throw new Error('Image ලැබුණේ නැහැ');
            return { url: d[0].url, caption: 'Random Cat' };
        }
    },
    {
        pattern: 'meme',
        alias: ['memes'],
        desc: 'Random meme',
        icon: '🤣',
        type: 'image',
        run: async () => {
            const d = await getJSON('https://meme-api.com/gimme');
            if (!d || !d.url || d.nsfw) throw new Error('Meme ලැබුණේ නැහැ');
            return { url: d.url, caption: d.title || 'Random Meme' };
        }
    },
    {
        pattern: 'neko',
        alias: ['nekogirl'],
        desc: 'Random neko image',
        icon: '🐾',
        type: 'image',
        run: async () => {
            const d = await getJSON('https://api.waifu.pics/sfw/neko');
            if (!d || !d.url) throw new Error('Image ලැබුණේ නැහැ');
            return { url: d.url, caption: 'Random Neko' };
        }
    }
];

// ==========================================
//          REGISTER COMMANDS
// ==========================================

for (const item of COMMANDS) {

    cmd({
        pattern: item.pattern,
        alias: item.alias,
        desc: 'NEXA BOT ' + item.desc,
        category: 'fun',
        react: item.icon,
        filename: __filename
    },

    async (conn, mek, m, { from, reply }) => {

        try {

            await react(conn, from, mek, '⏳');

            const result = await item.run();

            if (item.type === 'image') {
                await conn.sendMessage(from, {
                    image: { url: result.url },
                    caption: box(item.icon, item.pattern.toUpperCase(), result.caption)
                }, { quoted: mek });
            } else {
                await conn.sendMessage(from, {
                    text: box(item.icon, item.pattern.toUpperCase(), result)
                }, { quoted: mek });
            }

            await react(conn, from, mek, '✅');

        } catch (error) {

            console.error(`[NEXA BOT ${item.pattern.toUpperCase()} ERROR]`, error);
            await react(conn, from, mek, '❌');

            return reply(
                `❌ *NEXA BOT ${item.pattern.toUpperCase()} ERROR*\n\n` +
                'Error: ' + error.message
            );
        }
    });
}
