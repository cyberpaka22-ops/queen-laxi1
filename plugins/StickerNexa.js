const config = require('../config')
const { cmd } = require('./NexaCard')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { exec } = require('child_process')
const crypto = require('crypto')
const webp = require('node-webpmux')

// ffmpeg-static නැත්නම් server එකේ ffmpeg පාවිච්චි කරනවා
let ffmpegPath
try { ffmpegPath = require('ffmpeg-static') } catch { ffmpegPath = 'ffmpeg' }

// Baileys package එක ඔයාගේ bot එකේ තියෙන නමට අනුව load වෙනවා
let downloadMediaMessage
try {
    ({ downloadMediaMessage } = require('@whiskeysockets/baileys'))
} catch {
    ({ downloadMediaMessage } = require('baileys'))
}

const MAX_FILE_SIZE = 50 * 1024 * 1024 // 50MB
const PREFIX = config.PREFIX || config.prefix || ''
const FOOTER = '*Developer: dinux*'

const HEADER =
    '╭━━━━━━━━━━━━━━━━━━━╮\n' +
    '┃  🎭 *𝗦𝗧𝗜𝗖𝗞𝗘𝗥 𝗠𝗔𝗞𝗘𝗥*\n' +
    '╰━━━━━━━━━━━━━━━━━━━╯\n\n'

const USAGE =
    HEADER +
    '📖 *භාවිතා කරන විදිය*\n\n' +
    '🖼️ *Image* / 🎬 *Video* / GIF එකකට reply කරලා:\n\n' +
    `▫️ \`${PREFIX}sticker\`\n` +
    `▫️ \`${PREFIX}s <packname>\`  → ඔයා දෙන pack නමින්\n` +
    `▫️ \`${PREFIX}s <packname> | <author>\`\n\n` +
    '📎 නැත්නම් media එක යවනකොට caption එකට `.sticker` ලියන්න.\n\n' +
    '⏱️ Video sticker කාලය තත්පර 10 ට අඩු වෙන්න ඕනේ.\n\n' +
    FOOTER

const run = (command) =>
    new Promise((resolve, reject) =>
        exec(command, { maxBuffer: 50 * 1024 * 1024 }, (err) => (err ? reject(err) : resolve()))
    )

const remove = (file) => {
    try { if (fs.existsSync(file)) fs.unlinkSync(file) } catch { /* ignore */ }
}

const SCALE_STATIC =
    'scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000'
const scaleAnimated = (fps) =>
    `scale=512:512:force_original_aspect_ratio=decrease,fps=${fps},pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000`

cmd({
    pattern: "sticker",
    alias: ["s", "stiker", "stc"],
    desc: "Convert image or video to sticker (auto compression)",
    category: "tools",
    react: "🎭",
    filename: __filename
},
async (conn, mek, m, { from, q, reply }) => {
    let loading
    const tempDir = os.tmpdir()
    const stamp = Date.now() + '_' + crypto.randomBytes(3).toString('hex')
    const tempInput = path.join(tempDir, `stk_in_${stamp}`)
    const tempOutput = path.join(tempDir, `stk_out_${stamp}.webp`)
    const tempFallback = path.join(tempDir, `stk_fb_${stamp}.webp`)

    try {
        // Reply කරපු media එක, නැත්නම් caption එකේ command එක තියෙන media එක
        let targetMessage = mek
        const ctxInfo = mek.message?.extendedTextMessage?.contextInfo
        if (ctxInfo?.quotedMessage) {
            targetMessage = {
                key: {
                    remoteJid: from,
                    id: ctxInfo.stanzaId,
                    participant: ctxInfo.participant
                },
                message: ctxInfo.quotedMessage
            }
        }

        const mediaMessage =
            targetMessage.message?.imageMessage ||
            targetMessage.message?.videoMessage ||
            targetMessage.message?.documentMessage

        // Media නැත්නම් භාවිතා කරන විදිය පෙන්නනවා
        if (!mediaMessage) return reply(USAGE)

        loading = await conn.sendMessage(from, {
            text:
                HEADER +
                '⏳ *කරුණාකර මොහොතක් රැඳී සිටින්න...*\n' +
                '🎨 Sticker එක හදමින් පවතී\n\n' +
                FOOTER
        }, { quoted: mek })

        const mediaBuffer = await downloadMediaMessage(
            targetMessage,
            'buffer',
            {},
            { logger: undefined, reuploadRequest: conn.updateMediaMessage }
        )

        if (!mediaBuffer) throw new Error('Media එක download කරන්න බැරි වුණා.')

        if (mediaBuffer.length > MAX_FILE_SIZE) {
            throw new Error(
                `File එක විශාල වැඩියි: ${(mediaBuffer.length / 1024 / 1024).toFixed(2)}MB (උපරිම ${MAX_FILE_SIZE / 1024 / 1024}MB)`
            )
        }

        fs.writeFileSync(tempInput, mediaBuffer)

        const isAnimated =
            mediaMessage.mimetype?.includes('gif') ||
            mediaMessage.mimetype?.includes('video') ||
            (mediaMessage.seconds || 0) > 0

        const baseCmd = isAnimated
            ? `"${ffmpegPath}" -y -i "${tempInput}" -vf "${scaleAnimated(15)}" -c:v libwebp -preset default -loop 0 -vsync 0 -pix_fmt yuva420p -quality 75 -compression_level 6 "${tempOutput}"`
            : `"${ffmpegPath}" -y -i "${tempInput}" -vf "${SCALE_STATIC}" -c:v libwebp -preset default -loop 0 -vsync 0 -pix_fmt yuva420p -quality 75 -compression_level 6 "${tempOutput}"`

        await run(baseCmd)

        let webpBuffer = fs.readFileSync(tempOutput)

        // Animated sticker එක 1MB ට වැඩි නම් compress කරලා නැවත හදනවා
        if (isAnimated && webpBuffer.length > 1000 * 1024) {
            const isLargeFile = mediaBuffer.length / 1024 > 5000

            const fallbackCmd = isLargeFile
                ? `"${ffmpegPath}" -y -i "${tempInput}" -t 2 -vf "${scaleAnimated(8)}" -c:v libwebp -preset default -loop 0 -vsync 0 -pix_fmt yuva420p -quality 30 -compression_level 6 -b:v 100k -max_muxing_queue_size 1024 "${tempFallback}"`
                : `"${ffmpegPath}" -y -i "${tempInput}" -t 3 -vf "${scaleAnimated(12)}" -c:v libwebp -preset default -loop 0 -vsync 0 -pix_fmt yuva420p -quality 45 -compression_level 6 -b:v 150k -max_muxing_queue_size 1024 "${tempFallback}"`

            await run(fallbackCmd)

            if (fs.existsSync(tempFallback)) webpBuffer = fs.readFileSync(tempFallback)
        }

        // Pack name / author
        const [packPart, authorPart] = (q || '').split('|').map(s => s.trim())
        const packname = packPart || config.packname || config.PACK_NAME || 'dinux'
        const author = authorPart || ''

        const img = new webp.Image()
        await img.load(webpBuffer)

        const json = {
            'sticker-pack-id': crypto.randomBytes(32).toString('hex'),
            'sticker-pack-name': packname,
            'sticker-pack-publisher': author,
            emojis: ['🤖']
        }

        const exifAttr = Buffer.from([
            0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00,
            0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00,
            0x00, 0x00, 0x16, 0x00, 0x00, 0x00
        ])

        const jsonBuffer = Buffer.from(JSON.stringify(json), 'utf8')
        const exif = Buffer.concat([exifAttr, jsonBuffer])
        exif.writeUIntLE(jsonBuffer.length, 14, 4)

        img.exif = exif
        const finalBuffer = await img.save(null)

        await conn.sendMessage(from, { sticker: finalBuffer }, { quoted: mek })

    } catch (error) {
        console.error('[STICKER ERROR]', error)

        await reply(
            '╭━━━━━━━━━━━━━━━━━━━╮\n' +
            '┃  ❌ *𝗘𝗥𝗥𝗢𝗥*\n' +
            '╰━━━━━━━━━━━━━━━━━━━╯\n\n' +
            '⚠️ Sticker එක හදන්න බැරි වුණා.\n' +
            '🔄 Media එක නිවැරදිද කියලා බලලා නැවත උත්සාහ කරන්න.\n\n' +
            '🛠️ *Reason:* ' + (error.message || 'Unknown error').split('\n')[0] + '\n\n' +
            FOOTER
        )

    } finally {
        remove(tempInput)
        remove(tempOutput)
        remove(tempFallback)

        if (loading?.key) {
            try {
                await conn.sendMessage(from, { delete: loading.key })
            } catch (e) {
                console.log('[LOADING DELETE ERROR]', e.message)
            }
        }
    }
})
