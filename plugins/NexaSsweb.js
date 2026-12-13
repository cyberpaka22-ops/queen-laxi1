const config = require('../config')
const { cmd } = require('./NexaCard')

// ===================== Settings =====================

const PREFIX = config.PREFIX || config.prefix || ''
const API = 'https://api-nomo.zone.id/api/ssweb'
const TIMEOUT = 60000
const FOOTER = '⚡ *Ｐᴏᴡᴇʀᴅ ｂʏ Ｄɪɴᴜx*'

const HEADER = (title) =>
    '╭━━━━━━━━━━━━━━━╮\n' +
    `┃  📸 *𝗡𝗘𝗫𝗔 𝗕𝗢𝗧 ${title}*\n` +
    '╰━━━━━━━━━━━━━━━╯\n\n'

// API response එක JSON නම් ඇතුලේ image link එක සොයනවා
function findImageUrl(obj, depth = 0) {
    if (!obj || typeof obj !== 'object' || depth > 5) return null
    for (const v of Object.values(obj)) {
        if (typeof v === 'string' && /^https?:\/\//.test(v) && /\.(png|jpe?g|webp)(\?|$)|ssweb|screenshot|image/i.test(v)) return v
    }
    for (const v of Object.values(obj)) {
        if (v && typeof v === 'object') {
            const hit = findImageUrl(v, depth + 1)
            if (hit) return hit
        }
    }
    return null
}

function isHttpUrl(s) {
    try {
        const u = new URL(s)
        return u.protocol === 'http:' || u.protocol === 'https:'
    } catch {
        return false
    }
}

// ===================== .ssweb <url> =====================

cmd({
    pattern: 'ssweb',
    alias: ['ss', 'screenshot', 'webss'],
    desc: 'Take a screenshot of a website',
    category: 'tool',
    react: '📸',
    filename: __filename
},
async (conn, mek, m, { from, q, reply }) => {
    let loading

    try {
        const target = (q || '').trim().split(/\s+/)[0] || ''

        if (!target) {
            return reply(
                HEADER('SSWEB') +
                '❌ Website link එකක් දෙන්න.\n\n' +
                '📌 *උදාහරණ:*\n' +
                `▫️ \`${PREFIX}ssweb https://example.com\`\n\n` +
                FOOTER
            )
        }
        if (!isHttpUrl(target)) throw new Error('වලංගු http/https link එකක් දෙන්න.')

        loading = await conn.sendMessage(from, {
            text: HEADER('SSWEB') + '📸 Screenshot එක ගන්නවා...\n⏳ කරුණාකර රැඳී සිටින්න.\n\n' + FOOTER
        }, { quoted: mek })

        const ctrl = new AbortController()
        const timer = setTimeout(() => ctrl.abort(), TIMEOUT)
        let res
        try {
            res = await fetch(`${API}?url=${encodeURIComponent(target)}`, {
                signal: ctrl.signal,
                headers: { 'User-Agent': 'Mozilla/5.0' },
                redirect: 'follow'
            })
        } finally {
            clearTimeout(timer)
        }
        if (!res.ok) throw new Error(`API error (${res.status})`)

        const type = res.headers.get('content-type') || ''
        let buf = null

        if (type.startsWith('image/')) {
            // API එක කෙලින්ම image එක යවනවා
            buf = Buffer.from(await res.arrayBuffer())
        } else {
            // JSON නම් ඇතුලේ image link එක හොයනවා
            const text = await res.text()
            let data = null
            try { data = JSON.parse(text) } catch { /* not json */ }
            const imgUrl = data ? findImageUrl(data) : null
            if (!imgUrl) throw new Error('Screenshot එක ලැබුණේ නැහැ.')
            const ir = await fetch(imgUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } })
            if (!ir.ok) throw new Error(`Image download error (${ir.status})`)
            buf = Buffer.from(await ir.arrayBuffer())
        }

        if (!buf || buf.length < 100) throw new Error('Screenshot එක හිස් විය.')

        await conn.sendMessage(from, {
            image: buf,
            caption:
                HEADER('SSWEB') +
                `🌐 *URL:* ${target}\n\n` +
                '━━━━━━━━━━━━━━━━\n' + FOOTER
        }, { quoted: mek })
    } catch (error) {
        console.error('[NEXA BOT SSWEB ERROR]', error)
        await reply(
            HEADER('SSWEB ERROR') +
            '⚠️ Screenshot ගන්න බැරි වුණා.\n\n' +
            '🛠️ *Reason:* ' + (error.message || 'Unknown error') + '\n\n' +
            FOOTER
        )
    } finally {
        if (loading?.key) {
            try { await conn.sendMessage(from, { delete: loading.key }) } catch { /* ignore */ }
        }
    }
})
