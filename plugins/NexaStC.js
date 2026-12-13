const config = require('../config')
const { cmd } = require('./NexaCard')

// ඔයාගේ converter file එක save කරපු තැනට මේ path එක වෙනස් කරන්න
const { webp2png, webp2gif, webp2mp4 } = require('../lib/webpConverter')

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
    '┃  🔄 *𝗦𝗧𝗜𝗖𝗞𝗘𝗥 𝗖𝗢𝗡𝗩𝗘𝗥𝗧*\n' +
    '╰━━━━━━━━━━━━━━━━━━━╯\n\n'

const USAGE =
    HEADER +
    '📖 *භාවිතා කරන විදිය*\n\n' +
    '🎭 *Sticker* එකකට reply කරලා:\n\n' +
    `▫️ \`${PREFIX}toimg\`  → Sticker ➜ 🖼️ Image (PNG)\n` +
    `▫️ \`${PREFIX}tomp4\`  → Animated sticker ➜ 🎬 Video\n` +
    `▫️ \`${PREFIX}togif\`  → Animated sticker ➜ GIF\n` +
    `▫️ \`${PREFIX}togif file\`  → GIF file එකක් ලෙස\n\n` +
    '💡 Video එකේ කළු බාර් (black bars) පෙනෙනවා නම්:\n' +
    `\`${PREFIX}tomp4 cover\`\n\n` +
    FOOTER

// Reply කරපු sticker එක ගන්නවා
function getQuotedSticker(mek, from) {
    const ctx = mek.message?.extendedTextMessage?.contextInfo
    const sticker = ctx?.quotedMessage?.stickerMessage
    if (!sticker) return null
    return {
        sticker,
        target: {
            key: { remoteJid: from, id: ctx.stanzaId, participant: ctx.participant },
            message: ctx.quotedMessage
        }
    }
}

// එකම ක්‍රමයෙන් command තුනම හදන factory එක
function register({ pattern, alias, desc, react, needsAnimated, run }) {
    cmd({
        pattern,
        alias,
        desc,
        category: "convert",
        react,
        filename: __filename
    },
    async (conn, mek, m, { from, q, reply }) => {
        let loading

        try {
            const found = getQuotedSticker(mek, from)
            if (!found) return reply(USAGE)

            if (needsAnimated && !found.sticker.isAnimated) {
                return reply(
                    HEADER +
                    '⚠️ මේක *animated* sticker එකක් නෙවෙයි.\n\n' +
                    `🖼️ Static sticker එකක් නම් \`${PREFIX}toimg\` පාවිච්චි කරන්න.\n\n` +
                    FOOTER
                )
            }

            loading = await conn.sendMessage(from, {
                text:
                    HEADER +
                    '⏳ *කරුණාකර මොහොතක් රැඳී සිටින්න...*\n' +
                    '🔄 Convert කරමින් පවතී\n\n' +
                    FOOTER
            }, { quoted: mek })

            const buffer = await downloadMediaMessage(
                found.target,
                'buffer',
                {},
                { logger: undefined, reuploadRequest: conn.updateMediaMessage }
            )
            if (!buffer) throw new Error('Sticker එක download කරන්න බැරි වුණා.')

            await run({ conn, mek, from, buffer, args: (q || '').trim().toLowerCase().split(/\s+/) })

        } catch (error) {
            console.error(`[${pattern.toUpperCase()} ERROR]`, error)

            await reply(
                '╭━━━━━━━━━━━━━━━━━━━╮\n' +
                '┃  ❌ *𝗘𝗥𝗥𝗢𝗥*\n' +
                '╰━━━━━━━━━━━━━━━━━━━╯\n\n' +
                '⚠️ Convert කරන්න බැරි වුණා.\n' +
                '🔄 කරුණාකර නැවත උත්සාහ කරන්න.\n\n' +
                '🛠️ *Reason:* ' + (error.message || 'Unknown error').split('\n')[0] + '\n\n' +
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
}

// ===== .toimg : sticker -> PNG =====
register({
    pattern: "toimg",
    alias: ["toimage", "s2img", "stickertoimg"],
    desc: "Convert sticker to image (PNG)",
    react: "🖼️",
    needsAnimated: false,
    async run({ conn, mek, from, buffer }) {
        const png = await webp2png(buffer)
        await conn.sendMessage(from, {
            image: png,
            caption: '🖼️ *Sticker ➜ Image*\n\n' + FOOTER
        }, { quoted: mek })
    }
})

// ===== .tomp4 : animated sticker -> MP4 =====
register({
    pattern: "tomp4",
    alias: ["tovideo", "tovid", "s2vid"],
    desc: "Convert animated sticker to video (MP4)",
    react: "🎬",
    needsAnimated: true,
    async run({ conn, mek, from, buffer, args }) {
        const fillMode = args.includes('cover') ? 'cover' : 'pad'
        const mp4 = await webp2mp4(buffer, { fillMode })
        await conn.sendMessage(from, {
            video: mp4,
            mimetype: 'video/mp4',
            caption: '🎬 *Sticker ➜ Video*\n\n' + FOOTER
        }, { quoted: mek })
    }
})

// ===== .togif : animated sticker -> GIF =====
register({
    pattern: "togif",
    alias: ["s2gif", "stickertogif"],
    desc: "Convert animated sticker to GIF",
    react: "🌀",
    needsAnimated: true,
    async run({ conn, mek, from, buffer, args }) {
        if (args.includes('file')) {
            // සැබෑ .gif file එකක් (document ලෙස)
            const gif = await webp2gif(buffer)
            await conn.sendMessage(from, {
                document: gif,
                mimetype: 'image/gif',
                fileName: 'sticker.gif',
                caption: '🌀 *Sticker ➜ GIF*\n\n' + FOOTER
            }, { quoted: mek })
        } else {
            // WhatsApp වල GIF = gifPlayback කරන mp4 එකක්
            const mp4 = await webp2mp4(buffer)
            await conn.sendMessage(from, {
                video: mp4,
                mimetype: 'video/mp4',
                gifPlayback: true,
                caption: '🌀 *Sticker ➜ GIF*\n\n' + FOOTER
            }, { quoted: mek })
        }
    }
})
