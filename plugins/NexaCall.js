'use strict'

const fs = require('fs')
const os = require('os')
const path = require('path')
const crypto = require('crypto')
const { spawn } = require('child_process')
const config = require('../config')
const { cmd } = require('./NexaCard')

// ==========================================
//   NEXA BOT ANTI-CALL
//   Audio / Video call එකක් ආවම auto reject කරලා
//   call කරපු කෙනාට (group call නම් group එකට) voice note එකක් යවනවා.
// ==========================================

// ===================== Settings =====================

const PREFIX = config.PREFIX || config.prefix || ''
const DATA_DIR = path.join(__dirname, '..', 'anticall-data')
const STATE_FILE = path.join(DATA_DIR, 'state.json')
const VOICE_FILE = path.join(DATA_DIR, 'voice.ogg')   // .anticall voice කරලා save කරපු voice note එක
const TTS_API = 'https://api-nomo.zone.id/api/tts'
function resolveFfmpeg() {
    if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH;
    try { const p = require('ffmpeg-static'); if (p) return p; } catch { /* not installed */ }
    return 'ffmpeg';
}
const FFMPEG = resolveFfmpeg();
const MAX_CHARS = 300
const REPLY_COOLDOWN = 60 * 1000 // එකම කෙනාට voice note එක මිනිත්තුවකට වතාවක් විතරයි
const FOOTER = '⚡ *Developer: dinux*'

const DEFAULT_TEXT = "Sorry, I can't take calls right now. Please send me a message and I will reply as soon as I can."

const HEADER = (title) =>
    '╭━━━━━━━━━━━━━━━━━━━╮\n' +
    `┃  📵 *𝗡𝗘𝗫𝗔 𝗕𝗢𝗧 ${title}*\n` +
    '╰━━━━━━━━━━━━━━━━━━━╯\n\n'

// ===================== State =====================

let state = { enabled: true, text: DEFAULT_TEXT }
try { state = { ...state, ...JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) } } catch { /* first run */ }

function saveState() {
    try {
        fs.mkdirSync(DATA_DIR, { recursive: true })
        fs.writeFileSync(STATE_FILE, JSON.stringify(state))
    } catch (e) { console.log('[ANTICALL] save failed:', e.message) }
}

const lastReply = new Map()   // caller -> time
const handledCalls = new Set() // call id
const ttsCache = new Map()    // text -> ogg buffer
let listening = false

const numOf = (jid) => String(jid || '').split('@')[0].split(':')[0].replace(/\D/g, '')

// Owner numbers: config එකේ OWNER_NUMBER (කොමා වලින් වෙන් කරපු list එකක් හෝ array එකක් වෙන්න පුළුවන්) + bot ගේම number එක
function ownerNumbers(conn) {
    const raw = config.OWNER_NUMBER || config.OWNER_NUM || config.OWNER || config.owner || config.ownerNumber || []
    const list = Array.isArray(raw) ? raw : String(raw).split(/[,\s]+/)
    const set = new Set(list.map(numOf).filter(Boolean))
    const bot = numOf(conn?.user?.id)
    if (bot) set.add(bot)
    return set
}

function isOwner(conn, mek, m, ctx) {
    if (ctx?.isOwner) return true
    if (mek?.key?.fromMe) return true
    const jid = m?.sender || mek?.key?.participant || mek?.key?.remoteJid || ''
    return ownerNumbers(conn).has(numOf(jid))
}

// ===================== Audio helpers =====================

function runFfmpeg(args) {
    return new Promise((resolve, reject) => {
        let err = ''
        const p = spawn(FFMPEG, args, { stdio: ['ignore', 'ignore', 'pipe'] })
        const timer = setTimeout(() => { p.kill('SIGKILL'); reject(new Error('ffmpeg timeout')) }, 30000)
        p.stderr.on('data', d => { err = (err + d.toString()).slice(-4000) })
        p.on('error', e => { clearTimeout(timer); reject(e.code === 'ENOENT' ? new Error('ffmpeg install කරලා නැහැ') : e) })
        p.on('close', code => {
            clearTimeout(timer)
            if (code === 0) return resolve()
            reject(new Error('ffmpeg error: ' + (err.split('\n').map(s => s.trim()).filter(Boolean).pop() || `exit ${code}`)))
        })
    })
}

// ඕනෑම audio එකක් WhatsApp voice note (ogg/opus) එකක් කරනවා
async function toVoiceNote(buffer) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexa-anticall-'))
    const input = path.join(dir, 'in.bin')
    const output = path.join(dir, 'out.ogg')
    try {
        fs.writeFileSync(input, buffer)
        await runFfmpeg(['-y', '-loglevel', 'error', '-i', input, '-vn', '-ac', '1', '-ar', '48000',
            '-c:a', 'libopus', '-b:a', '32k', '-application', 'voip', output])
        const out = fs.readFileSync(output)
        if (!out.length) throw new Error('convert කරපු audio එක හිස්')
        return out
    } finally {
        try { fs.rmSync(dir, { recursive: true, force: true }) } catch { /* ignore */ }
    }
}

async function ttsVoice(text) {
    if (ttsCache.has(text)) return ttsCache.get(text)
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 45000)
    try {
        const res = await fetch(`${TTS_API}?text=${encodeURIComponent(text)}`, { signal: ctrl.signal, headers: { 'User-Agent': 'Mozilla/5.0' } })
        if (!res.ok) throw new Error(`TTS API error (${res.status})`)
        const raw = Buffer.from(await res.arrayBuffer())
        if (!raw.length) throw new Error('හිස් audio එකක් ලැබුණා')
        const ogg = await toVoiceNote(raw)
        ttsCache.set(text, ogg)
        if (ttsCache.size > 10) ttsCache.delete(ttsCache.keys().next().value)
        return ogg
    } finally {
        clearTimeout(timer)
    }
}

// යවන්න ඕන voice note එක: custom voice (තියෙනවා නම්), නැත්නම් text එකෙන් TTS
async function getVoice() {
    if (fs.existsSync(VOICE_FILE)) return fs.readFileSync(VOICE_FILE)
    return ttsVoice(state.text)
}

// ===================== Call handling =====================

async function onCall(conn, calls) {
    for (const call of calls || []) {
        try {
            if (!state.enabled || call.status !== 'offer') continue
            if (call.id && handledCalls.has(call.id)) continue
            if (call.id) {
                handledCalls.add(call.id)
                if (handledCalls.size > 200) handledCalls.delete(handledCalls.values().next().value)
            }

            const caller = numOf(call.callerPn || call.from)
            if (ownerNumbers(conn).has(caller)) continue // owner ට call කරන්න පුළුවන්

            // 1) Call එක reject කරනවා (audio + video දෙකම)
            await conn.rejectCall(call.id, call.from)

            // 2) Voice note එක: group call නම් group එකට, නැත්නම් call කරපු කෙනාට
            const target = call.isGroup && call.groupJid ? call.groupJid : (call.callerPn || call.from)
            const key = `${target}:${caller}`
            if (Date.now() - (lastReply.get(key) || 0) < REPLY_COOLDOWN) continue
            lastReply.set(key, Date.now())

            const kind = call.isVideo ? 'video' : 'audio'
            try {
                const voice = await getVoice()
                await conn.sendMessage(target, { audio: voice, mimetype: 'audio/ogg; codecs=opus', ptt: true })
            } catch (e) {
                console.log('[ANTICALL] voice note failed, sending text:', e.message)
                await conn.sendMessage(target, {
                    text: HEADER('ANTI CALL') + `📵 ${state.text}\n\n` + FOOTER
                })
            }
            console.log(`[ANTICALL] rejected ${kind} call from ${caller}`)
        } catch (e) {
            console.log('[ANTICALL] error:', e.message)
        }
    }
}

function attach(conn) {
    if (listening || !conn?.ev) return
    listening = true
    conn.ev.on('call', (calls) => onCall(conn, calls))
}

// Bot පණ ගැන්වුණාම පළමු message එකෙන්ම listener එක සක්‍රීය වෙන්න (host එක `on: 'body'` support කරනවා නම්)
cmd({ on: 'body', dontAddCommandList: true, filename: __filename }, async (conn) => { attach(conn) })

// ===================== .anticall =====================

cmd({
    pattern: 'anticall',
    alias: ['nocall', 'callblock'],
    desc: 'Auto reject calls and send a voice note (owner only)',
    category: 'owner',
    react: '📵',
    filename: __filename
},
async (conn, mek, m, ctx) => {
    attach(conn)
    const { q, reply } = ctx
    let loading
    try {
        if (!isOwner(conn, mek, m, ctx)) return reply(HEADER('ANTI CALL') + '❌ මේක owner ට විතරයි.\n\n' + FOOTER)

        const arg = (q || '').trim()
        const [sub, ...rest] = arg.split(/\s+/)
        const word = (sub || '').toLowerCase()

        if (word === 'on' || word === 'off') {
            state.enabled = word === 'on'
            saveState()
            return reply(HEADER('ANTI CALL') + (state.enabled ? '✅ Anti-call *ON* කළා.\nකැඳවීම් auto reject වෙනවා.' : '⛔ Anti-call *OFF* කළා.') + '\n\n' + FOOTER)
        }

        if (word === 'text') {
            const text = rest.join(' ').trim()
            if (!text) return reply(HEADER('ANTI CALL') + `📌 \`${PREFIX}anticall text <message>\`\n\nවත්මන් text:\n_${state.text}_\n\n` + FOOTER)
            if (text.length > MAX_CHARS) return reply(HEADER('ANTI CALL') + `⚠️ Text එක උපරිම අකුරු ${MAX_CHARS}ට වඩා දිගයි.\n\n` + FOOTER)
            state.text = text
            saveState()
            ttsCache.clear()
            return reply(HEADER('ANTI CALL') + `✅ Text එක වෙනස් කළා:\n_${text}_\n\n` +
                (fs.existsSync(VOICE_FILE) ? `ℹ️ Custom voice note එකක් set කරලා තියෙන නිසා ඒක තමයි යන්නේ. TTS use කරන්න \`${PREFIX}anticall voice reset\`.\n\n` : '') + FOOTER)
        }

        if (word === 'voice') {
            if ((rest[0] || '').toLowerCase() === 'reset') {
                try { fs.unlinkSync(VOICE_FILE) } catch { /* none */ }
                return reply(HEADER('ANTI CALL') + '✅ Custom voice note අයින් කළා. දැන් text එක TTS වලින් යවනවා.\n\n' + FOOTER)
            }

            // Audio / voice note එකකට reply කරලා ගහන්න
            const c = mek?.message?.extendedTextMessage?.contextInfo
            const quoted = c?.quotedMessage
            if (!quoted?.audioMessage) {
                return reply(HEADER('ANTI CALL') + `📌 Voice note එකකට (හෝ audio එකකට) *reply* කරලා \`${PREFIX}anticall voice\` ගහන්න.\n\n🗑️ අයින් කරන්න: \`${PREFIX}anticall voice reset\`\n\n` + FOOTER)
            }
            if (Number(quoted.audioMessage.seconds || 0) > 60) throw new Error('Voice note එක තත්පර 60ට වඩා දිගයි.')

            loading = await conn.sendMessage(ctx.from, { text: '⏳ Voice note එක save කරනවා...' }, { quoted: mek })

            const { downloadMediaMessage } = require('@whiskeysockets/baileys')
            const buf = await downloadMediaMessage({
                key: { remoteJid: mek.key.remoteJid, id: c.stanzaId, participant: c.participant, fromMe: false },
                message: quoted
            }, 'buffer', {}, { reuploadRequest: conn.updateMediaMessage })
            if (!buf?.length) throw new Error('Audio එක download කරන්න බැරි වුණා.')

            const ogg = await toVoiceNote(buf)
            fs.mkdirSync(DATA_DIR, { recursive: true })
            fs.writeFileSync(VOICE_FILE, ogg)
            return reply(HEADER('ANTI CALL') + '✅ Custom voice note එක save කළා. අලුත් calls වලට ඒක යනවා.\n\n' + FOOTER)
        }

        if (word === 'test') {
            const voice = await getVoice()
            await conn.sendMessage(ctx.from, { audio: voice, mimetype: 'audio/ogg; codecs=opus', ptt: true }, { quoted: mek })
            return
        }

        // status
        return reply(
            HEADER('ANTI CALL') +
            `📊 *Status:* ${state.enabled ? '✅ ON' : '⛔ OFF'}\n` +
            `🎙️ *Voice:* ${fs.existsSync(VOICE_FILE) ? 'Custom voice note' : 'TTS (text එකෙන්)'}\n` +
            `📝 *Text:* ${state.text}\n\n` +
            '📌 *Commands:*\n' +
            `▫️ \`${PREFIX}anticall on\` / \`off\`\n` +
            `▫️ \`${PREFIX}anticall text <message>\`\n` +
            `▫️ \`${PREFIX}anticall voice\` (voice note එකකට reply කරලා)\n` +
            `▫️ \`${PREFIX}anticall voice reset\`\n` +
            `▫️ \`${PREFIX}anticall test\`\n\n` + FOOTER
        )
    } catch (error) {
        console.error('[NEXA BOT ANTICALL ERROR]', error)
        await reply(HEADER('ANTI CALL ERROR') + '⚠️ වැඩේ අසාර්ථකයි.\n\n🛠️ *Reason:* ' + (error.message || 'Unknown') + '\n\n' + FOOTER)
    } finally {
        if (loading?.key) { try { await conn.sendMessage(ctx.from, { delete: loading.key }) } catch { /* ignore */ } }
    }
})
