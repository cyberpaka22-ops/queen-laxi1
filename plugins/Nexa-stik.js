const config = require('../config')
const { cmd } = require('./NexaCard')

const API = 'https://api.nexray.web.id/downloader/pinterest'
const MAX_VIDEO_MB = 100
const PREFIX = config.PREFIX || config.prefix || '.'
const FOOTER = '*Ｐᴏᴡᴇʀᴅ ｂʏ Ｄɪɴᴜx*'
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'

const HEADER =
    '╭━━━━━━━━━━━━━━╮\n' +
    '┃  📌 *𝗣𝗜𝗡𝗧𝗘𝗥𝗘𝗦𝗧 𝗗𝗟*\n' +
    '╰━━━━━━━━━━━━━━╯\n\n'

// එකම message එක දෙපාරක් process වෙන එක වළක්වනවා
const processed = new Set()

// Pinterest pin link (pin.it short link ඇතුළුව) එකක් text එකෙන් ගන්නවා
function extractUrl(text) {
    let m = text.match(/https?:\/\/[^\s]*pinterest[^\s]*\/pin\/[^\s]+/i)
    if (!m) m = text.match(/https?:\/\/pin\.it\/[^\s]+/i)
    if (m) return m[0]
    m = text.match(/pin\.it\/[^\s]+/i)
    return m ? 'https://' + m[0] : null
}

cmd({
    pattern: "pinterest",
    alias: ["pin", "pindl", "pinterestdl"],
    desc: "Download images/videos from Pinterest",
    category: "download",
    react: "📌",
    filename: __filename
},
async (conn, mek, m, { from, q, reply }) => {
    let loading
    const msgId = mek?.key?.id

    try {
        if (msgId) {
            if (processed.has(msgId)) return
            processed.add(msgId)
            setTimeout(() => processed.delete(msgId), 5 * 60 * 1000)
        }

        // Command එක විතරක් ගැහුවොත් භාවිතා කරන විදිය පෙන්නනවා
        if (!q || !q.trim()) {
            return reply(
                HEADER +
                '📖 *භාවිතා කරන විදිය*\n\n' +
                '📌 *උදාහරණ:*\n' +
                `▫️ \`${PREFIX}pinterest <Pinterest URL>\`\n` +
                `▫️ \`${PREFIX}pin https://pin.it/xxxxxxx\`\n\n` +
                '💡 *Example:*\n' +
                `\`${PREFIX}pinterest https://in.pinterest.com/pin/1109363320773690068/\`\n\n` +
                '🖼️ Image සහ 🎬 Video දෙකම support කරනවා.\n\n' +
                FOOTER
            )
        }

        const pinUrl = extractUrl(q)
        if (!pinUrl) {
            return reply(
                HEADER +
                '❌ වලංගු Pinterest pin link එකක් නෙවෙයි.\n\n' +
                '📌 *උදාහරණ:*\n' +
                '▫️ https://in.pinterest.com/pin/1109363320773690068/\n' +
                '▫️ https://pin.it/xxxxxxx\n\n' +
                FOOTER
            )
        }

        loading = await conn.sendMessage(from, {
            text:
                HEADER +
                '⏳ *කරුණාකර මොහොතක් රැඳී සිටින්න...*\n' +
                '📥 Pin එක download කරමින් පවතී\n\n' +
                FOOTER
        }, { quoted: mek })

        // ===== API call =====
        const res = await fetch(`${API}?url=${encodeURIComponent(pinUrl)}`, {
            headers: { 'User-Agent': UA },
            signal: AbortSignal.timeout(30000)
        })

        if (!res.ok) {
            if (res.status === 400) throw new Error('Link එක වැරදියි. Pinterest URL එක පරීක්ෂා කරන්න.')
            if (res.status === 429) throw new Error('Request limit එක ඉක්මවා ගියා. පස්සේ උත්සාහ කරන්න.')
            if (res.status >= 500) throw new Error('Server error. පස්සේ උත්සාහ කරන්න.')
            throw new Error(`API error (${res.status})`)
        }

        const data = await res.json()
        if (!data?.status || !data?.result) {
            throw new Error('Pin එක නැහැ, නැත්නම් private වෙන්න පුළුවන්.')
        }

        const pin = data.result
        const isVideo = !!pin.video
        const mediaUrl = pin.video || pin.image || pin.url

        if (!mediaUrl) throw new Error('Media link එකක් හමු වුණේ නැහැ.')

        const title = pin.title || 'Pinterest Pin'
        const author = pin.author && pin.author !== 'Unknown' ? pin.author : null

        const caption =
            HEADER +
            `📌 *Title:* ${title}\n` +
            (author ? `👤 *Author:* ${author}\n` : '') +
            `🎞️ *Type:* ${isVideo ? 'Video' : 'Image'}\n\n` +
            '━━━━━━━━━━━━━━━━━━━━\n' +
            FOOTER

        // ===== Send =====
        if (isVideo) {
            // Pinterest link වලට token අවශ්‍ය නිසා buffer එකක් විදියට download කරනවා
            const vRes = await fetch(mediaUrl, {
                headers: { 'User-Agent': UA, 'Accept': 'video/mp4,video/*,*/*', 'Referer': 'https://www.pinterest.com/' },
                signal: AbortSignal.timeout(120000)
            })
            if (!vRes.ok) throw new Error(`Video download failed (${vRes.status}). Link එක expire වෙලා වෙන්න පුළුවන්.`)

            const len = parseInt(vRes.headers.get('content-length') || '0')
            if (len && len / 1024 / 1024 > MAX_VIDEO_MB) {
                throw new Error(`Video එක ${MAX_VIDEO_MB}MB ට වඩා විශාලයි.`)
            }

            const buffer = Buffer.from(await vRes.arrayBuffer())
            if (buffer.length < 100) throw new Error('Video file එක නිවැරදි නැහැ.')
            if (buffer.length / 1024 / 1024 > MAX_VIDEO_MB) throw new Error(`Video එක ${MAX_VIDEO_MB}MB ට වඩා විශාලයි.`)

            await conn.sendMessage(from, { video: buffer, caption }, { quoted: mek })
        } else {
            await conn.sendMessage(from, { image: { url: mediaUrl }, caption }, { quoted: mek })
        }

    } catch (error) {
        console.error('[PINTEREST ERROR]', error)

        const timedOut = error.name === 'TimeoutError' || /timeout|aborted/i.test(error.message || '')

        await reply(
            '╭━━━━━━━━━━━━━━╮\n' +
            '┃  ❌ *𝗘𝗥𝗥𝗢𝗥*\n' +
            '╰━━━━━━━━━━━━━━╯\n\n' +
            (timedOut
                ? '⏱️ Request එක time out වුණා. නැවත උත්සාහ කරන්න.\n\n'
                : '⚠️ Pin එක download කරන්න බැරි වුණා.\n🔄 කරුණාකර නැවත උත්සාහ කරන්න.\n\n' +
                  '🛠️ *Reason:* ' + (error.message || 'Unknown error') + '\n\n') +
            FOOTER
        )

    } finally {
        if (loading?.key) {
            try {
                await conn.sendMessage(from, { delete: loading.key })
            } catch (e) {
                console.log('[LOADING DELETE ERROR]', e.message)
            }
        }
    }
})
