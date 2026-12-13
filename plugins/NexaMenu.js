const config = require('../config')
const { cmd } = require('./NexaCard')

// ===== nexa bot Menu (v2) =====
// හැම menu එකක්ම: Fake vCard quote + PDF card + Image thumbnail  (buttons නැහැ)
// Main menu එකට number එකක් reply කරලා category menus බලන්න පුළුවන්

const IMAGE_URL = 'https://files.catbox.moe/h308kz.jpg'
const DOC_NAME = 'Ｎᴇxᴀ • Ｂᴏᴛ  .ᴘᴅғ'
const FOOTER_TEXT = 'ＮＥＸＡ• Private Bot Menu'
const TIMEZONE = 'Asia/Colombo'

const PREFIX = config.PREFIX || config.prefix || ''
const MENU_TTL = 60 * 60 * 1000      // number-reply වැඩ කරන කාලය (1 පැය)
const CARD_LIMIT = 2500              // එක card එකක උපරිම අකුරු ගණන

const fetchFn = typeof fetch === 'function' ? fetch : require('node-fetch')

let baileys
try { baileys = require('@whiskeysockets/baileys') } catch {
    try { baileys = require('baileys') } catch { baileys = require('@adiwajshing/baileys') }
}
const { generateWAMessageFromContent, prepareWAMessageMedia } = baileys

// ===================== Fake vCard (quoted card) =====================

const fakevCard = {
    key: {
        fromMe: false,
        participant: '0@s.whatsapp.net',
        remoteJid: 'status@broadcast'
    },
    message: {
        contactMessage: {
            displayName: '© ＮＥＸＡ',
            vcard:
                'BEGIN:VCARD\n' +
                'VERSION:3.0\n' +
                'FN:nexa bot\n' +
                'ORG:nexa bot;\n' +
                'TEL;type=CELL;type=VOICE;waid=13135550002:+13135550002\n' +
                'END:VCARD'
        }
    }
}

// ===================== Categories =====================

const CATS = [
    { key: 'main',     num: '1', icon: '📂', title: 'Main Menu',     words: ['main', 'general', 'info', 'bot', 'system', 'menu'] },
    { key: 'owner',    num: '2', icon: '🛡️', title: 'Owner Menu',    words: ['owner', 'settings', 'setting', 'config'] },
    { key: 'group',    num: '3', icon: '👥', title: 'Group Menu',    words: ['group', 'admin'] },
    
    { key: 'download', num: '4', icon: '📥', title: 'Downloads',     words: ['download', 'downloader', 'dl'] },
    { key: 'search',   num: '5', icon: '🔎', title: 'Search Tools',  words: ['search', 'stalk'] },
    { key: 'ai',       num: '6', icon: '🤖', title: 'AI Features',   words: ['ai', 'chatgpt', 'gpt', 'chat'] },
    { key: 'other',    num: '7', icon: '🧰', title: 'Other Tools',   words: [] }
]

const getCommands = () => {
    try { return require('../command').commands || [] } catch { return [] }
}

function catOf(c) {
    const k = String(c.category || '').toLowerCase().trim()
    for (const cat of CATS) {
        if (cat.key === 'other') continue
        if (cat.words.some(w => k === w || (w.length > 3 && k.includes(w)))) return cat.key
    }
    return 'other'
}

const visibleCommands = () => getCommands().filter(c => c && c.pattern && !c.dontAddCommandList)

// ===================== Helpers =====================

function greeting() {
    let h = 12
    try {
        h = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: TIMEZONE }).format(new Date()))
    } catch { h = new Date().getHours() }
    if (h < 5) return '*`☔̸̶͢:ࠫ͝||̶ɢ̶̄ᷚ͢ᴏ̄ᴏ̶̄ࠫ͝ᴅ̄͢ ɴ̶ᷟɪ̄ɢ̶ʜT̶̊  ࠫ͝ 🧸̶̄`*'
    if (h < 12) return '*`☔̸̶͢:ࠫ͝||̶ɢ̶̄ᷚ͢ᴏ̄ᴏ̶̄ࠫ͝ᴅ̄͢ ˇＭᴏ͞ ʀɴ͟ɪɴ͞ɢ° ࠫ͝ 🧸`*'
    if (h < 17) return '*`☔̸̶͢:ࠫ͝||̶ɢ̶̄ᷚ͢ᴏ̄ᴏ̶̄ࠫ͝ᴅ̄͢ Ａғ⃐⃕͟ᴛᴇ͜͠ʀɴ֑֛͢͡ᴏᴏͮ͞ɴ ࠫ͝ 🧸̶̄`*'
    if (h < 21) return '*` ☔̸̶͢:ࠫ͝||̶ɢ̶̄ᷚ͢ᴏ̄ᴏ̶̄ࠫ͝ᴅ̄͢ Ｅᴠ⃪̶⃕͟ᴇɴ֟ɪ֥֢ͨ͠ɴɢ ࠫ͝ 🧸̶̄`*'
    return '*`☔̸̶͢:ࠫ͝||̶ɢ̶̄ᷚ͢ᴏ̄ᴏ̶̄ࠫ͝ᴅ̄͢ ɴ̶ᷟɪ̄ɢ̶ʜT̶̊  ࠫ͝ 🧸̶̄`*'
}

function uptime() {
    const s = Math.floor(process.uptime())
    const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60)
    return (d ? `${d}d ` : '') + `${h}h ${m}m`
}

function buildMainText(name) {
    return (
        '🧋 *Welcome To Menu*\n\n' +
        `🤍 Hello *${name}* \n` +
        `${greeting()}\n` +
        '🧩 *Command Panel*\n' +
        CATS.map(c => `• ${c.icon} *${c.num}* ➜ ${c.title}`).join('\n') + '\n\n' +
        `📊 Commands: *${visibleCommands().length}*  |  ⏱️ Uptime: *${uptime()}*\n\n` +
        '💡 *Reply With a Number To Open a Category.*\n\n' +
        `_${FOOTER_TEXT}_`
    )
}

// Category එකක commands, card එකකට ගැළපෙන කොටස් වලට කඩලා
function buildCategoryCards(cat) {
    const list = visibleCommands()
        .filter(c => catOf(c) === cat.key)
        .sort((a, b) => String(a.pattern).localeCompare(String(b.pattern)))

    const head =
        '╭━━━━━━━━━━━━━━━━━╮\n' +
        `┃  ${cat.icon} *${cat.title.toUpperCase()}*\n` +
        '╰━━━━━━━━━━━━━━━━━╯\n\n'

    const foot = `\n↩️ Back: \`${PREFIX}menu\`\n\n_${FOOTER_TEXT}_`

    if (!list.length) return [head + '📭 මේ category එකේ commands නැහැ.\n' + foot]

    const lines = list.map(c => {
        const desc = String(c.desc || '').replace(/\s+/g, ' ').trim().slice(0, 55)
        return `▫️ \`${PREFIX}${c.pattern}\`` + (desc ? ` → ${desc}` : '')
    })

    const bodies = []
    let cur = ''
    for (const line of lines) {
        if ((cur + line).length > CARD_LIMIT) { bodies.push(cur); cur = '' }
        cur += line + '\n'
    }
    if (cur) bodies.push(cur)

    return bodies.map((body, i) =>
        head +
        `📊 Commands: *${list.length}*` + (bodies.length > 1 ? `  |  📄 Page *${i + 1}/${bodies.length}*` : '') + '\n\n' +
        body + foot
    )
}

// ===================== PDF card (image thumbnail + fake size/pages) =====================

const MIN_PDF = Buffer.from(
    '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n' +
    '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n' +
    '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\n' +
    'trailer<</Root 1 0 R>>\n%%EOF'
)

let thumbCache = null
let docCache = null

async function resizeThumb(buf) {
    // sharp → jimp → original (යම් library එකක් තියෙනවා නම් thumbnail එක පොඩි කරනවා)
    try {
        const sharp = require('sharp')
        return await sharp(buf).resize({ width: 640 }).jpeg({ quality: 70 }).toBuffer()
    } catch { /* next */ }

    try {
        const Jimp = require('jimp')
        if (Jimp.read) {
            const img = await Jimp.read(buf)
            return await img.resize(640, Jimp.AUTO).quality(70).getBufferAsync(Jimp.MIME_JPEG)
        }
    } catch { /* next */ }

    return buf
}

async function getThumb() {
    if (thumbCache) return thumbCache
    try {
        const res = await fetchFn(IMAGE_URL, { headers: { 'User-Agent': 'Mozilla/5.0' } })
        if (!res.ok) throw new Error('image http ' + res.status)
        const raw = Buffer.from(await res.arrayBuffer())
        const buf = await resizeThumb(raw)
        console.log(`[NEXA BOT MENU] thumbnail ready: ${Math.round(buf.length / 1024)} KB` +
            (buf.length > 150 * 1024 ? ' (ලොකුයි - `npm i jimp@0.22.12` කරන්න)' : ''))
        thumbCache = buf
    } catch (e) {
        console.log('[NEXA BOT MENU] thumbnail fetch failed:', e.message)
    }
    return thumbCache
}

async function getDocMedia(conn) {
    if (docCache && Date.now() < docCache.until) return docCache.v

    const thumb = await getThumb()
    const media = await prepareWAMessageMedia(
        { document: MIN_PDF, mimetype: 'application/pdf', fileName: DOC_NAME },
        { upload: conn.waUploadToServer }
    )

    const d = media.documentMessage
    d.mimetype = 'application/pdf'
    d.fileName = DOC_NAME
    d.title = DOC_NAME
    d.pageCount = 2026
    d.fileLength = 109951162777600     // ~100 TB
    if (thumb) d.jpegThumbnail = thumb

    // Thumbnail එක ලැබුණේ නැත්නම් ටික වෙලාවයි cache කරන්නේ (ඊළඟ පාර නැවත උත්සාහ කරන්න)
    docCache = { until: Date.now() + (thumb ? 6 * 60 * 60 * 1000 : 60 * 1000), v: d }
    return d
}

// ===================== Sending =====================

const menuIds = new Map()   // main menu message id → time

function rememberMenu(id) {
    if (!id) return
    const now = Date.now()
    for (const [k, t] of menuIds) if (now - t > MENU_TTL) menuIds.delete(k)
    menuIds.set(id, now)
}

// හැම menu එකක්ම යවන්නේ මේ card එකෙන්: vCard quote + PDF + image + caption
async function sendCard(conn, from, caption) {
    try {
        const d = await getDocMedia(conn)
        const msg = generateWAMessageFromContent(
            from,
            { documentMessage: { ...d, caption } },
            { quoted: fakevCard, userJid: conn.user.id }
        )
        await conn.relayMessage(from, msg.message, { messageId: msg.key.id })
        return msg.key.id
    } catch (e) {
        // Fallback: image + caption
        console.log('[NEXA BOT MENU] card failed, using fallback:', e.message)
        const sent = await conn.sendMessage(from, { image: { url: IMAGE_URL }, caption }, { quoted: fakevCard })
        return sent?.key?.id
    }
}

async function sendMainMenu(conn, from, name) {
    const id = await sendCard(conn, from, buildMainText(name))
    rememberMenu(id)
}

async function sendCategory(conn, from, key) {
    const cat = CATS.find(c => c.key === key || c.num === key)
    if (!cat) return false
    for (const card of buildCategoryCards(cat)) {
        await sendCard(conn, from, card)
    }
    return true
}

// ===================== Listener: number replies =====================

function unwrap(message) {
    let msg = message
    for (let i = 0; i < 5; i++) {
        const inner = msg?.ephemeralMessage?.message || msg?.viewOnceMessage?.message ||
                      msg?.viewOnceMessageV2?.message || msg?.documentWithCaptionMessage?.message
        if (!inner) break
        msg = inner
    }
    return msg
}

async function handleIncoming(conn, mk) {
    const msg = unwrap(mk.message)
    if (!msg) return
    const from = mk.key.remoteJid
    if (!from || from === 'status@broadcast') return

    const text = (msg.conversation || msg.extendedTextMessage?.text || '').trim()
    const stanzaId = msg.extendedTextMessage?.contextInfo?.stanzaId
    if (!/^[1-8]$/.test(text) || !stanzaId || !menuIds.has(stanzaId)) return

    await sendCategory(conn, from, text)
}

function bindListener(conn) {
    if (conn.__nexaMenuBound) return
    conn.__nexaMenuBound = true
    conn.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type !== 'notify') return
        for (const mk of messages || []) {
            try { await handleIncoming(conn, mk) } catch (e) { console.log('[NEXA BOT MENU] handler error:', e.message) }
        }
    })
}

// ===================== Commands =====================

// ===== .menu =====
cmd({
    pattern: "menu",
    alias: ["nexa", "nexamenu", "allmenu"],
    desc: "Show nexa bot main menu",
    category: "main",
    react: "🧋",
    filename: __filename
},
async (conn, mek, m, { from, pushname, reply }) => {
    try {
        bindListener(conn)
        const name = pushname || mek?.pushName || m?.pushName || 'User'
        await sendMainMenu(conn, from, name)
    } catch (error) {
        console.error('[NEXA BOT MENU ERROR]', error)
        await reply('❌ Menu එක පෙන්වන්න බැරි වුණා.\n🛠️ ' + (error.message || 'Unknown error') + '\n\n*Ｐᴏᴡᴇʀᴅ ｂʏ Ｎｅｘａ*')
    }
})

// ===== .menucat <category> =====
cmd({
    pattern: "menucat",
    alias: ["nexacat"],
    desc: "Show a menu category (main, owner, group, logo, download, search, ai, other)",
    category: "main",
    dontAddCommandList: true,
    filename: __filename
},
async (conn, mek, m, { from, q, reply }) => {
    try {
        bindListener(conn)
        const key = String(q || '').trim().toLowerCase()
        const ok = key && await sendCategory(conn, from, key)
        if (!ok) {
            await sendCard(
                conn, from,
                '📖 *භාවිතා කරන විදිය*\n\n' +
                `▫️ \`${PREFIX}menucat <main|owner|group|logo|download|search|ai|other>\`\n\n` +
                `_${FOOTER_TEXT}_`
            )
        }
    } catch (error) {
        console.error('[NEXA BOT MENUCAT ERROR]', error)
        await reply('❌ ' + (error.message || 'Unknown error'))
    }
})
