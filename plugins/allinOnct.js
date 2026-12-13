const config = require('../config')
const { cmd } = require('./NexaCard')

// ===================== Settings =====================

const PREFIX = config.PREFIX || config.prefix || ''
const API = 'https://api-nomo.zone.id/api/apk'
const TIMEOUT = 60000
const MAX_MB = 1900
const FOOTER = '⚡ *Developer: dinux*'

const HEADER = (title) =>
    '╭━━━━━━━━━━━━━━━╮\n' +
    `┃ 📦 *𝗡𝗘𝗫𝗔 𝗕𝗢𝗧 ${title}*\n` +
    '╰━━━━━━━━━━━━━━━╯\n\n'

// API response එක ඇතුලේ download link එක සහ නම සොයනවා (shape එක නිශ්චිත නැති නිසා)
function findApk(obj, depth = 0) {
    if (!obj || typeof obj !== 'object' || depth > 5) return null
    const url = obj.download || obj.downloadUrl || obj.download_url || obj.url || obj.link
    if (typeof url === 'string' && /^https?:\/\//.test(url)) {
        return {
            url,
            name: obj.name || obj.title || obj.appName || obj.app_name || '',
            size: obj.size || obj.fileSize || '',
            version: obj.version || ''
        }
    }
    for (const v of Object.values(obj)) {
        if (Array.isArray(v)) {
            for (const item of v) {
                const hit = findApk(item, depth + 1)
                if (hit) return hit
            }
        } else if (v && typeof v === 'object') {
            const hit = findApk(v, depth + 1)
            if (hit) return hit
        }
    }
    return null
}

async function fetchJson(url) {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT)
    try {
        const res = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': 'Mozilla/5.0' } })
        const text = await res.text()
        if (!res.ok) throw new Error(`API error (${res.status})`)
        try { return JSON.parse(text) } catch { throw new Error('API response එක තේරුම් ගන්න බැරි වුණා') }
    } finally {
        clearTimeout(timer)
    }
}

// ===================== .apk <app name> =====================

cmd({
    pattern: 'apk',
    alias: ['apkdl', 'apkdownload'],
    desc: 'Download an APK by app name',
    category: 'download',
    react: '📦',
    filename: __filename
},
async (conn, mek, m, { from, q, reply }) => {
    let loading

    try {
        if (!q || !q.trim()) {
            return reply(
                HEADER('APK DL') +
                '❌ App නමක් දෙන්න.\n\n' +
                '📌 *උදාහරණ:*\n' +
                `▫️ \`${PREFIX}apk Facebook\`\n` +
                `▫️ \`${PREFIX}apk WhatsApp\`\n\n` +
                FOOTER
            )
        }

        loading = await conn.sendMessage(from, {
            text: HEADER('APK DL') + `🔎 *${q.trim()}* සොයමින් පවතී...\n⏳ කරුණාකර රැඳී සිටින්න.\n\n` + FOOTER
        }, { quoted: mek })

        const data = await fetchJson(`${API}?query=${encodeURIComponent(q.trim())}`)
        const apk = findApk(data)
        if (!apk) throw new Error('APK එකක් හමු වුණේ නැහැ.')

        // Download file එක buffer එකක් විදියට ගන්නවා
        const r = await fetch(apk.url, { headers: { 'User-Agent': 'Mozilla/5.0' }, redirect: 'follow' })
        if (!r.ok) throw new Error(`APK download error (${r.status})`)
        const buf = Buffer.from(await r.arrayBuffer())
        const sizeMB = buf.length / 1048576
        if (sizeMB > MAX_MB) throw new Error(`APK එක ${MAX_MB}MB ට වඩා විශාලයි.`)

        const name = (apk.name || q.trim()).replace(/[\\/:*?"<>|]/g, '').slice(0, 60) || 'app'
        const fileName = `${name}${apk.version ? '_' + String(apk.version).replace(/[^\w.-]/g, '') : ''}.apk`

        await conn.sendMessage(from, {
            document: buf,
            mimetype: 'application/vnd.android.package-archive',
            fileName,
            caption:
                HEADER('APK') +
                `📱 *App:* ${apk.name || q.trim()}\n` +
                (apk.version ? `🏷️ *Version:* ${apk.version}\n` : '') +
                `📦 *Size:* ${sizeMB.toFixed(2)} MB\n\n` +
                '━━━━━━━━━━━━━━━━━━━━\n' + FOOTER
        }, { quoted: mek })
    } catch (error) {
        console.error('[NEXA BOT APK ERROR]', error)
        await reply(
            HEADER('APK ERROR') +
            '⚠️ APK එක download කරන්න බැරි වුණා.\n\n' +
            '🛠️ *Reason:* ' + (error.message || 'Unknown error') + '\n\n' +
            FOOTER
        )
    } finally {
        if (loading?.key) {
            try { await conn.sendMessage(from, { delete: loading.key }) } catch { /* ignore */ }
        }
    }
})
