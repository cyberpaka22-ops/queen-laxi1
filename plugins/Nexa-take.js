const config = require('../config')
const { cmd } = require('./NexaCard')
const webp = require('node-webpmux')
const crypto = require('crypto')

// Baileys package එක ඔයාගේ bot එකේ තියෙන නමට අනුව load වෙනවා
let downloadMediaMessage
try {
    ({ downloadMediaMessage } = require('@whiskeysockets/baileys'))
} catch {
    ({ downloadMediaMessage } = require('baileys'))
}

const PREFIX = config.PREFIX || config.prefix || ''
const FOOTER = '*Developer: dinux*'

const HEADER =
    '╭━━━━━━━━━━━━━━━━━━━╮\n' +
    '┃  🎭 *𝗦𝗧𝗜𝗖𝗞𝗘𝗥 𝗧𝗔𝗞𝗘*\n' +
    '╰━━━━━━━━━━━━━━━━━━━╯\n\n'

const USAGE =
    HEADER +
    '📖 *භාවිතා කරන විදිය*\n\n' +
    '🎭 *Sticker* එකකට reply කරලා:\n\n' +
    `▫️ \`${PREFIX}take\`  → ඔයාගේ නමින්\n` +
    `▫️ \`${PREFIX}take <packname>\`  → ඔයා දෙන pack නමින්\n` +
    `▫️ \`${PREFIX}take <packname> | <author>\`  → pack + author දෙකම\n\n` +
    '💡 *Example:*\n' +
    `\`${PREFIX}take dinux Pack | dinux\`\n\n` +
    FOOTER

cmd({
    pattern: "take",
    alias: ["steal"],
    desc: "Steal a sticker and change its packname",
    category: "utility",
    react: "🎭",
    filename: __filename
},
async (conn, mek, m, { from, q, reply, sender, pushname }) => {
    try {
        // Reply කරපු sticker එක සොයනවා
        const ctxInfo = mek.message?.extendedTextMessage?.contextInfo
        const quotedMsg = ctxInfo?.quotedMessage
        const stickerMsg = quotedMsg?.stickerMessage

        // Reply නැත්නම් / sticker එකක් නෙවෙයි නම් භාවිතා කරන විදිය පෙන්නනවා
        if (!stickerMsg) return reply(USAGE)

        const targetMessage = {
            key: {
                remoteJid: from,
                id: ctxInfo.stanzaId,
                participant: ctxInfo.participant
            },
            message: quotedMsg
        }

        const mediaBuffer = await downloadMediaMessage(
            targetMessage,
            'buffer',
            {},
            { logger: undefined, reuploadRequest: conn.updateMediaMessage }
        )

        if (!mediaBuffer) {
            return reply(HEADER + '❌ Sticker එක download කරන්න බැරි වුණා. නැවත උත්සාහ කරන්න.\n\n' + FOOTER)
        }

        // "packname | author" ලෙස වෙන් කරගන්නවා
        const userName = mek.pushName || pushname || String(sender || mek.key.participant || from).split('@')[0]
        const [packPart, authorPart] = (q || '').split('|').map(s => s.trim())
        const packname = packPart || userName
        const author = authorPart || ''

        const img = new webp.Image()
        await img.load(mediaBuffer)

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
        console.error('[TAKE ERROR]', error)

        await reply(
            '╭━━━━━━━━━━━━━━━━━━━╮\n' +
            '┃  ❌ *𝗘𝗥𝗥𝗢𝗥*\n' +
            '╰━━━━━━━━━━━━━━━━━━━╯\n\n' +
            '⚠️ Sticker එක take කරන්න බැරි වුණා.\n' +
            '🔄 කරුණාකර නැවත උත්සාහ කරන්න.\n\n' +
            '🛠️ *Reason:* ' + (error.message || 'Unknown error') + '\n\n' +
            FOOTER
        )
    }
})
