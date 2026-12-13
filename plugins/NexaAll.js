const config = require('../config')
const { cmd } = require('./NexaCard')

// ===== nexa bot Downloader =====
// API: ShadowX multi-dl  (YouTube / TikTok / Instagram / Generic)

const API = 'https://shadowx-multi-dl-api.itzmekcey.workers.dev'
const API_TIMEOUT = 60000   // ms
const MAX_ALBUM = 8         // Instagram / slideshow එකකින් උපරිම යවන media ගණන

const PREFIX = config.PREFIX || config.prefix || ''
const FOOTER = '*Ｐᴏᴡᴇʀᴅ ｂʏ Ｄɪɴᴜx*'

const HEADER =
    '╭━━━━━━━━━━━━━━━━━╮\n' +
    '┃ 📥 *𝗡𝗘𝗫𝗔 𝗕𝗢𝗧 𝗗𝗟*\n' +
    '╰━━━━━━━━━━━━━━━━━╯\n\n'

const fetchFn = typeof fetch === 'function' ? fetch : require('node-fetch')

// ===================== Helpers =====================

const isUrl = (s) => /^https?:\/\/\S+$/i.test(String(s || '').trim())

function usage(title, lines) {
    return HEADER + `📖 *${title}*\n\n` + lines.join('\n') + '\n\n' + FOOTER
}

function errorCard(msg) {
    return (
        '╭━━━━━━━━━━━━━━━━╮\n' +
        '┃  ❌ *𝗘𝗥𝗥𝗢𝗥*\n' +
        '╰━━━━━━━━━━━━━━━━╯\n\n' +
        '⚠️ Download කරන්න බැරි වුණා.\n' +
        '🔄 Link එක පරීක්ෂා කරලා නැවත උත්සාහ කරන්න.\n\n' +
        '🛠️ *Reason:* ' + (msg || 'Unknown error') + '\n\n' +
        FOOTER
    )
}

async function react(conn, mek, emoji) {
    try { await conn.sendMessage(mek.key.remoteJid, { react: { text: emoji, key: mek.key } }) } catch { /* ignore */ }
}

// API call
async function api(path, params = {}) {
    const qs = Object.entries(params).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')
    const url = `${API}${path}${qs ? '?' + qs : ''}`

    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), API_TIMEOUT)
    try {
        const res = await fetchFn(url, { signal: ctrl.signal, headers: { 'User-Agent': 'Mozilla/5.0' } })
        const text = await res.text()
        let data = null
        try { data = JSON.parse(text) } catch { /* not json */ }

        if (!res.ok) throw new Error(`API error (${res.status})`)
        if (data === null) throw new Error('API response එක තේරුම් ගන්න බැරි වුණා')
        if (data && (data.status === false || data.success === false || data.error)) {
            throw new Error(String(data.message || data.error || 'API එක error එකක් දුන්නා'))
        }
        return data
    } catch (e) {
        if (e.name === 'AbortError') throw new Error('API එක respond කළේ නැහැ (timeout)')
        throw e
    } finally {
        clearTimeout(timer)
    }
}

// ===================== Response parsing =====================
// API එකේ response shape එක වෙනස් වුණත් වැඩ කරන්න flexible විදියට හදලා තියෙන්නේ

const SKIP_KEY = /thumb|cover|avatar|poster|preview|profile|icon|logo|banner|share|webpage|permalink/i
const PAGE_HOST = /^https?:\/\/(www\.|m\.|vm\.|vt\.)?(tiktok\.com|instagram\.com|youtube\.com|youtu\.be)\//i
const IMG_EXT = /\.(jpe?g|png|webp|gif|heic)(\?|#|$)/i
const AUD_EXT = /\.(mp3|m4a|aac|opus|ogg|wav)(\?|#|$)/i
const VID_EXT = /\.(mp4|mov|webm|mkv|m4v)(\?|#|$)/i

function classify(url, key) {
    if (VID_EXT.test(url)) return 'video'
    if (IMG_EXT.test(url)) return 'image'
    if (AUD_EXT.test(url)) return 'audio'
    if (/music|audio|sound|mp3/i.test(key)) return 'audio'
    if (/image|img|photo|pic/i.test(key)) return 'image'
    return 'video'
}

function rank(c) {
    const k = c.key || ''
    if (/no.?water|nowm|without/i.test(k)) return 0
    if (/hd/i.test(k)) return 1
    if (/download|dl/i.test(k)) return 2
    if (/mp4|video|play/i.test(k)) return 3
    return 4
}

function collectMedia(data) {
    const out = []
    const seen = new Set()

    const walk = (v, key) => {
        if (typeof v === 'string') {
            if (!/^https?:\/\//i.test(v)) return
            if (SKIP_KEY.test(key) || PAGE_HOST.test(v)) return
            const id = v.split('?')[0]
            if (seen.has(id)) return
            seen.add(id)
            out.push({ url: v, key, kind: classify(v, key) })
        } else if (Array.isArray(v)) {
            for (const item of v) walk(item, key)
        } else if (v && typeof v === 'object') {
            for (const [k, val] of Object.entries(v)) walk(val, k)
        }
    }

    walk(data, '')
    return out
}

function textOf(v) {
    if (v == null) return ''
    if (typeof v === 'string') return v.trim()
    if (typeof v === 'number') return String(v)
    if (typeof v === 'object') return textOf(v.nickname || v.name || v.unique_id || v.username || v.title || '')
    return ''
}

// Response එකේ ඇතුළේ තියෙන text field එකක් (title, author...) හොයනවා
function findText(data, keys) {
    const queue = [data]
    let count = 0
    while (queue.length && count++ < 500) {
        const o = queue.shift()
        if (!o || typeof o !== 'object') continue
        if (!Array.isArray(o)) {
            for (const k of keys) {
                const t = textOf(o[k])
                if (t && !isUrl(t)) return t
            }
        }
        for (const v of Object.values(o)) if (v && typeof v === 'object') queue.push(v)
    }
    return ''
}

function findList(data) {
    if (Array.isArray(data)) return data
    const queue = [data]
    while (queue.length) {
        const o = queue.shift()
        if (!o || typeof o !== 'object') continue
        if (Array.isArray(o)) {
            if (o.length && typeof o[0] === 'object') return o
            continue
        }
        for (const v of Object.values(o)) queue.push(v)
    }
    return []
}

function fmtDuration(d) {
    if (d == null || d === '') return ''
    if (typeof d === 'number') {
        const m = Math.floor(d / 60), s = Math.floor(d % 60)
        return `${m}:${String(s).padStart(2, '0')}`
    }
    return String(d)
}

function mapList(arr, kind) {
    return arr.map((it) => {
        if (!it || typeof it !== 'object') return null
        let url = it.url || it.link || it.video_url || it.share_url || it.webpage_url || ''
        if (!isUrl(url)) url = ''

        if (!url && kind === 'yt') {
            const id = it.videoId || it.video_id || it.id
            if (typeof id === 'string' && /^[\w-]{11}$/.test(id)) url = `https://www.youtube.com/watch?v=${id}`
        }
        if (!url && kind === 'tt') {
            const id = it.id || it.video_id || it.aweme_id
            const a = textOf(it.author?.unique_id || it.author?.uniqueId || it.unique_id || it.username)
            if (id && a) url = `https://www.tiktok.com/@${a}/video/${id}`
        }

        return {
            title: textOf(it.title || it.name || it.desc || it.description || it.text) || 'Unknown',
            url,
            author: textOf(it.author || it.channel || it.uploader || it.nickname || it.username),
            duration: fmtDuration(it.duration || it.timestamp || it.length),
            views: textOf(it.views || it.view_count || it.play_count || it.stats?.playCount)
        }
    }).filter(Boolean)
}

function formatList(title, items, hint) {
    const body = items.map((x, i) =>
        `*${i + 1}.* ${x.title.slice(0, 100)}\n` +
        (x.author ? `   👤 ${x.author}\n` : '') +
        (x.duration ? `   ⏱️ ${x.duration}\n` : '') +
        (x.views ? `   👁️ ${x.views}\n` : '') +
        (x.url ? `   🔗 ${x.url}\n` : '')
    ).join('\n')

    return HEADER + `🔎 *${title}*\n\n` + body + (hint ? `\n💡 ${hint}\n` : '') + '\n' + FOOTER
}

// ===================== Sending media =====================

const DOC_MB = 100 // මේකට වඩා විශාල media document එකක් විදියට යවනවා

// Remote file එකේ size (MB). නොදන්නවා නම් null
async function remoteSizeMB(url) {
    try {
        const r = await fetchFn(url, { method: 'HEAD', redirect: 'follow' })
        const len = Number(r.headers.get('content-length'))
        return len ? len / 1048576 : null
    } catch {
        return null
    }
}

async function sendOne(conn, from, mek, c, caption) {
    if (c.kind === 'image') {
        return conn.sendMessage(from, { image: { url: c.url }, caption }, { quoted: mek })
    }

    const sizeMB = await remoteSizeMB(c.url)
    const big = sizeMB !== null && sizeMB > DOC_MB

    if (c.kind === 'audio') {
        if (big) {
            return conn.sendMessage(from, {
                document: { url: c.url },
                mimetype: 'audio/mpeg',
                fileName: 'nexa-audio.mp3'
            }, { quoted: mek })
        }
        return conn.sendMessage(from, { audio: { url: c.url }, mimetype: 'audio/mpeg' }, { quoted: mek })
    }

    // video - 100MB ට වැඩි නම් document, නැත්නම් video එකක් විදියට
    const docMsg = () => conn.sendMessage(from, {
        document: { url: c.url },
        mimetype: 'video/mp4',
        fileName: 'nexa-video.mp4',
        caption
    }, { quoted: mek })

    if (big) return docMsg()

    try {
        return await conn.sendMessage(from, { video: { url: c.url }, caption, mimetype: 'video/mp4' }, { quoted: mek })
    } catch (e) {
        console.log('[NEXA BOT DL] video send failed, trying as document:', e.message)
        return docMsg()
    }
}

// mode: 'single' → හොඳම එක විතරක් | 'album' → හම්බවෙන හැම media එකම (උපරිම MAX_ALBUM)
async function deliver(conn, mek, from, data, mode, fallbackTitle = '') {
    const media = collectMedia(data)
    const videos = media.filter(m => m.kind === 'video').sort((a, b) => rank(a) - rank(b))
    const images = media.filter(m => m.kind === 'image')
    const audios = media.filter(m => m.kind === 'audio')

    let list
    if (mode === 'album') {
        list = [...videos, ...images]
        if (!list.length) list = audios.slice(0, 1)
    } else if (videos.length) {
        list = [videos[0]]
    } else if (images.length) {
        list = images           // TikTok photo slideshow
    } else {
        list = audios.slice(0, 1)
    }

    list = list.slice(0, MAX_ALBUM)
    if (!list.length) throw new Error('Download link එකක් හමු වුණේ නැහැ')

    const title = findText(data, ['title', 'name', 'desc', 'description', 'caption']) || fallbackTitle
    const author = findText(data, ['author', 'nickname', 'uploader', 'channel', 'username'])
    const caption =
        (title ? `🎬 *${title.slice(0, 200)}*\n` : '') +
        (author ? `👤 ${author}\n` : '') +
        `\n${FOOTER}`

    for (let i = 0; i < list.length; i++) {
        await sendOne(conn, from, mek, list[i], i === 0 ? caption : '')
    }
}

// Command wrapper: reactions + error handling
function wrap(handler) {
    return async (conn, mek, m, ctx) => {
        try {
            const res = await handler(conn, mek, m, ctx)
            if (res !== false) await react(conn, mek, '✅')
        } catch (e) {
            console.error('[NEXA BOT DL ERROR]', e)
            await react(conn, mek, '❌')
            try { await ctx.reply(errorCard(e.message)) } catch { /* ignore */ }
        }
    }
}

const WAIT = HEADER + '⏳ *Download කරමින් ඉන්නවා...*\nපොඩ්ඩක් ඉන්න.\n\n' + FOOTER

// ===================== Commands =====================

// ===== .ytsearch <name> =====
cmd({
    pattern: "ytsearch",
    alias: ["yts", "ytfind"],
    desc: "Search YouTube videos (nexa bot)",
    category: "download",
    react: "🔎",
    filename: __filename
},
wrap(async (conn, mek, m, { q, reply }) => {
    if (!q || !q.trim()) {
        await reply(usage('YouTube Search', [
            '▫️ YouTube videos සොයන්න.',
            '',
            '📌 *උදාහරණ:*',
            `▫️ \`${PREFIX}ytsearch Sinhala songs\``
        ]))
        return false
    }

    const data = await api('/search', { q: q.trim() })
    const items = mapList(findList(data), 'yt').slice(0, 10)
    if (!items.length) {
        await reply(HEADER + '📭 ප්‍රතිඵල හමු වුණේ නැහැ.\n\n' + FOOTER)
        return false
    }

    await reply(formatList(`YouTube: ${q.trim()}`, items, `Download කරන්න: \`${PREFIX}ytmp4 <link>\``))
}))

// ===== .ytmp4 <link | name> =====
cmd({
    pattern: "video",
    alias: ["ytvideo", "ytv"],
    desc: "Download YouTube video as MP4 (nexa bot)",
    category: "download",
    react: "🎬",
    filename: __filename
},
wrap(async (conn, mek, m, { from, q, reply }) => {
    if (!q || !q.trim()) {
        await reply(usage('YouTube MP4', [
            '▫️ YouTube video එකක් MP4 විදියට download කරන්න.',
            '',
            '📌 *උදාහරණ:*',
            `▫️ \`${PREFIX}ytmp4 https://youtu.be/xxxxxxxxxxx\``,
            `▫️ \`${PREFIX}ytmp4 video name\`  → නමෙන් සොයලා පළවෙනි එක`
        ]))
        return false
    }

    await reply(WAIT)

    let target = q.trim()
    let fallbackTitle = ''

    if (!isUrl(target)) {
        const found = await api('/search', { q: target })
        const first = mapList(findList(found), 'yt').find(x => x.url)
        if (!first) throw new Error('Video එකක් හමු වුණේ නැහැ')
        target = first.url
        fallbackTitle = first.title
    }

    const data = await api('/youtube_mp4/', { url: target })
    await deliver(conn, mek, from, data, 'single', fallbackTitle)
}))

// ===== .ttsearch <name> =====
cmd({
    pattern: "ttsearch",
    alias: ["tiktoksearch", "ttfind"],
    desc: "Search TikTok videos (nexa bot)",
    category: "search",
    react: "🔎",
    filename: __filename
},
wrap(async (conn, mek, m, { q, reply }) => {
    if (!q || !q.trim()) {
        await reply(usage('TikTok Search', [
            '▫️ TikTok videos සොයන්න.',
            '',
            '📌 *උදාහරණ:*',
            `▫️ \`${PREFIX}ttsearch funny cats\``
        ]))
        return false
    }

    const data = await api('/search/tiktok', { q: q.trim() })
    const items = mapList(findList(data), 'tt').slice(0, 10)
    if (!items.length) {
        await reply(HEADER + '📭 ප්‍රතිඵල හමු වුණේ නැහැ.\n\n' + FOOTER)
        return false
    }

    await reply(formatList(`TikTok: ${q.trim()}`, items, `Download කරන්න: \`${PREFIX}tiktok <link>\``))
}))

// ===== .tiktok <link> =====
cmd({
    pattern: "tiktok",
    alias: ["tt", "ttdl", "tiktokdl"],
    desc: "Download TikTok video (nexa bot)",
    category: "download",
    react: "🎵",
    filename: __filename
},
wrap(async (conn, mek, m, { from, q, reply }) => {
    const link = (q || '').trim()
    if (!isUrl(link) || !/tiktok\.com/i.test(link)) {
        await reply(usage('TikTok Downloader', [
            '▫️ TikTok video එකක් (watermark නැතුව) download කරන්න.',
            '',
            '📌 *උදාහරණ:*',
            `▫️ \`${PREFIX}tiktok https://vm.tiktok.com/xxxxxx\``,
            `▫️ නමෙන් සොයන්න → \`${PREFIX}ttsearch <නම>\``
        ]))
        return false
    }

    await reply(WAIT)
    const data = await api('/tiktok', { url: link })
    await deliver(conn, mek, from, data, 'single')
}))

// ===== .instagram <link> =====
cmd({
    pattern: "instagram",
    alias: ["ig", "insta", "igdl"],
    desc: "Download Instagram reel / post (nexa bot)",
    category: "download",
    react: "📸",
    filename: __filename
},
wrap(async (conn, mek, m, { from, q, reply }) => {
    const link = (q || '').trim()
    if (!isUrl(link) || !/instagram\.com/i.test(link)) {
        await reply(usage('Instagram Downloader', [
            '▫️ Instagram Reel / Post / Video download කරන්න.',
            '',
            '📌 *උදාහරණ:*',
            `▫️ \`${PREFIX}ig https://www.instagram.com/reel/xxxxxx/\``
        ]))
        return false
    }

    await reply(WAIT)
    const data = await api('/instagram', { url: link })
    await deliver(conn, mek, from, data, 'album')
}))

// ===== .dl <link> =====  (generic)
cmd({
    pattern: "dl",
    alias: ["download", "alldl", "nexadl"],
    desc: "Download from any supported link (nexa bot)",
    category: "download",
    react: "📥",
    filename: __filename
},
wrap(async (conn, mek, m, { from, q, reply }) => {
    const link = (q || '').trim()
    if (!isUrl(link)) {
        await reply(usage('Universal Downloader', [
            '▫️ සහාය දක්වන ඕනෑම site එකක link එකකින් download කරන්න.',
            '',
            '📌 *උදාහරණ:*',
            `▫️ \`${PREFIX}dl <link>\``,
            '',
            '🛠️ *වෙනත්:*',
            `▫️ \`${PREFIX}ytmp4\` · \`${PREFIX}tiktok\` · \`${PREFIX}ig\``,
            `▫️ \`${PREFIX}ytsearch\` · \`${PREFIX}ttsearch\``
        ]))
        return false
    }

    await reply(WAIT)
    const data = await api('/', { url: link })
    await deliver(conn, mek, from, data, 'single')
}))


cmd({
    pattern: "fb",
    alias: ["Fbdl", "Facebook", "bk"],
    desc: "Fb video downlodar link (nexa bot)",
    category: "download",
    react: "📥",
    filename: __filename
},
wrap(async (conn, mek, m, { from, q, reply }) => {
    const link = (q || '').trim()
    if (!isUrl(link)) {
        await reply(usage('Universal Downloader', [
            '▫️ Facebook link එකකින් download කරන්න.',
            '',
            '📌 *උදාහරණ:*',
            `▫️ \`${PREFIX}Fb <link>\``,
            
        ]))
        return false
    }

    await reply(WAIT)
    const data = await api('/', { url: link })
    await deliver(conn, mek, from, data, 'single')
}))
