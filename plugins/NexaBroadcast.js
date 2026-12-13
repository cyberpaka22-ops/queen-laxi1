const config = require('../config')
const { cmd } = require('./NexaCard')

const DELAY_MIN = 3000   // Chats අතර delay (ms) - WhatsApp spam ban අවදානම අඩු කරන්න
const DELAY_MAX = 6000

const PREFIX = config.PREFIX || config.prefix || ''
const FOOTER = '*Developer: dinux*'

const HEADER =
    '╭━━━━━━━━━━━━━━━━━━━╮\n' +
    '┃  📡 *𝗕𝗥𝗢𝗔𝗗𝗖𝗔𝗦𝗧*\n' +
    '╰━━━━━━━━━━━━━━━━━━━╯\n\n'

const USAGE =
    HEADER +
    '📖 *භාවිතා කරන විදිය*\n\n' +
    'Message එකක් / media එකක් Groups, Channels, Status වලට එක පාර යවන්න.\n\n' +
    '🎯 *Targets:*\n' +
    '▫️ `groups`  → Bot ඉන්න හැම group chat එකකටම\n' +
    '▫️ `channels`  → ඔයා admin / owner ඉන්න Channels\n' +
    '▫️ `status`  → ඔයාගේ Status එක ලෙස (Groups වල members ට පෙනෙන)\n' +
    '▫️ `all`  → ඉහත තුනටම\n\n' +
    '📌 *උදාහරණ:*\n' +
    `▫️ \`${PREFIX}bcast groups | සුභ උදෑසනක්! ☀️\`\n` +
    `▫️ \`${PREFIX}bcast groups, channels | අලුත් update එකක්\`\n` +
    `▫️ \`${PREFIX}bcast all | Hello everyone\`\n` +
    `▫️ Image / Video / Audio එකකට reply කරලා \`${PREFIX}bcast status\`\n\n` +
    '🛠️ *වෙනත්:*\n' +
    `▫️ \`${PREFIX}bcast info\`  → Targets කීයක් තියෙනවද බලන්න\n` +
    `▫️ \`${PREFIX}bcast stop\`  → දිගටම යන broadcast එකක් නවත්වන්න\n\n` +
    '🔒 *Owner* ට විතරයි.\n\n' +
    FOOTER

const KEYWORDS = {
    groups: 'groups', group: 'groups', gc: 'groups', chats: 'groups',
    channels: 'channels', channel: 'channels', ch: 'channels',
    status: 'status', st: 'status', gstatus: 'status',
    all: 'all'
}

const STATUS_COLORS = ['#128C7E', '#075E54', '#34B7F1', '#9C27B0', '#E91E63', '#FF5722', '#3F51B5', '#009688']

const sleep = (ms) => new Promise(r => setTimeout(r, ms))
const randomDelay = () => DELAY_MIN + Math.floor(Math.random() * (DELAY_MAX - DELAY_MIN))

// එකවර broadcast එකක් විතරක් run වෙන්න ඉඩ දෙනවා
const state = { running: false, cancel: false }

// Owner කෙනෙක්ද කියලා බලනවා
function checkOwner({ isOwner, mek }) {
    if (isOwner || mek?.key?.fromMe) return true

    const raw = [].concat(config.OWNER_NUMBER || config.owner || config.ownerNumber || [])
    const owners = raw.join(',').split(/[,\s]+/).map(n => n.replace(/\D/g, '')).filter(Boolean)
    const sender = String(mek?.key?.participant || mek?.key?.remoteJid || '').split('@')[0].replace(/\D/g, '')
    return owners.includes(sender)
}

const NOT_OWNER = HEADER + '🔒 මේ command එක *Owner* ට විතරයි.\n\n' + FOOTER

async function fetchGroups(conn) {
    const all = await conn.groupFetchAllParticipating()
    return Object.values(all || {}).sort((a, b) => (a.subject || '').localeCompare(b.subject || ''))
}

// ඔයා admin / owner ඉන්න channels ලැයිස්තුව
async function fetchChannels(conn) {
    const list = []

    try {
        if (typeof conn.newsletterFetchAllSubscribed === 'function') {
            const res = await conn.newsletterFetchAllSubscribed()
            for (const n of [].concat(res || [])) {
                const role = String(n?.viewer_metadata?.role || n?.role || '').toUpperCase()
                // Role එක දැනගන්න පුළුවන් නම් OWNER / ADMIN ඒවා විතරක්
                if (role && !['OWNER', 'ADMIN'].includes(role)) continue
                if (n?.id) list.push({ id: n.id, name: n.name || n.thread_metadata?.name?.text || n.id })
            }
        }
    } catch (e) {
        console.log('[BCAST] channel fetch failed:', e.message)
    }

    // config එකේ channel JIDs දාලා තියෙනවා නම් ඒවත් එකතු කරනවා
    const extra = [].concat(config.CHANNELS || config.NEWSLETTERS || [])
    for (const id of extra) {
        if (id && !list.some(c => c.id === id)) list.push({ id, name: id })
    }

    return list
}

// Status එක පෙනෙන්න ඕනේ අයගේ ලැයිස්තුව (Groups වල members + ඔයා)
function buildStatusAudience(conn, groups) {
    const me = String(conn.user?.id || '').split(':')[0].split('@')[0]
    const set = new Set()
    if (me) set.add(`${me}@s.whatsapp.net`)

    for (const g of groups) {
        for (const p of g.participants || []) {
            const jid = p.phoneNumber || p.jid || p.id
            if (typeof jid === 'string' && jid.endsWith('@s.whatsapp.net')) set.add(jid)
        }
    }

    // Bot එකේ store එකේ contacts තියෙනවා නම් ඒවත්
    try {
        for (const id of Object.keys(conn.store?.contacts || {})) {
            if (id.endsWith('@s.whatsapp.net')) set.add(id)
        }
    } catch { /* ignore */ }

    return [...set]
}

// Reply කරපු message එකෙන් / text එකෙන් යවන්න payload එක හදනවා (media එක එක පාරක් විතරක් download කරනවා)
async function buildPayload(mek, from, text) {
    const ctx = mek.message?.extendedTextMessage?.contextInfo
    const quoted = ctx?.quotedMessage

    if (!quoted) {
        if (!text) return null
        return { payload: { text }, kind: 'text' }
    }

    // ephemeral / view-once wrappers අයින් කරනවා
    let msg = quoted
    for (let i = 0; i < 5; i++) {
        const inner = msg?.ephemeralMessage?.message || msg?.viewOnceMessage?.message ||
                      msg?.viewOnceMessageV2?.message || msg?.documentWithCaptionMessage?.message
        if (!inner) break
        msg = inner
    }

    const quotedText = msg.conversation || msg.extendedTextMessage?.text
    if (quotedText) return { payload: { text: quotedText }, kind: 'text' }

    const type = ['imageMessage', 'videoMessage', 'audioMessage', 'stickerMessage', 'documentMessage'].find(t => msg[t])
    if (!type) throw new Error('මේ message වර්ගය broadcast කරන්න බැහැ.')

    let downloadMediaMessage
    try {
        ({ downloadMediaMessage } = require('@whiskeysockets/baileys'))
    } catch {
        ({ downloadMediaMessage } = require('baileys'))
    }

    const buffer = await downloadMediaMessage(
        { key: { remoteJid: from, id: ctx.stanzaId, participant: ctx.participant }, message: msg },
        'buffer', {}, { logger: undefined }
    )
    if (!buffer || !buffer.length) throw new Error('Media එක download කරන්න බැරි වුණා.')

    const m = msg[type]
    // Reply එක ඇතුළේම ඔයා දුන්න text එකක් තියෙනවා නම් caption එක ලෙස පාවිච්චි කරනවා
    const caption = text || m.caption || ''

    switch (type) {
        case 'imageMessage':
            return { payload: { image: buffer, caption }, kind: 'image' }
        case 'videoMessage':
            return { payload: { video: buffer, caption, mimetype: m.mimetype || 'video/mp4', gifPlayback: !!m.gifPlayback }, kind: 'video' }
        case 'audioMessage':
            return { payload: { audio: buffer, mimetype: m.mimetype || 'audio/mp4', ptt: !!m.ptt }, kind: 'audio' }
        case 'stickerMessage':
            return { payload: { sticker: buffer }, kind: 'sticker' }
        case 'documentMessage':
            return { payload: { document: buffer, mimetype: m.mimetype || 'application/octet-stream', fileName: m.fileName || 'file', caption }, kind: 'document' }
    }
}

// Broadcast එක පසුබිමේ run වෙනවා (වෙනත් commands වලට බාධාවක් නැහැ)
async function runBroadcast({ conn, from, mek, targets, built, groups, channels }) {
    state.running = true
    state.cancel = false

    const report = { groups: [0, 0], channels: [0, 0], status: null }
    const failures = []
    let stopped = false

    try {
        // ===== Groups =====
        if (targets.has('groups')) {
            for (let i = 0; i < groups.length; i++) {
                if (state.cancel) { stopped = true; break }
                const g = groups[i]
                try {
                    await conn.sendMessage(g.id, built.payload, { nexaRaw: true })
                    report.groups[0]++
                } catch (e) {
                    report.groups[1]++
                    failures.push(`👥 ${g.subject} — ${e.message || 'error'}`)
                }
                if (i < groups.length - 1 || targets.has('channels') || targets.has('status')) await sleep(randomDelay())
            }
        }

        // ===== Channels =====
        if (targets.has('channels') && !stopped) {
            for (let i = 0; i < channels.length; i++) {
                if (state.cancel) { stopped = true; break }
                const c = channels[i]
                try {
                    await conn.sendMessage(c.id, built.payload, { nexaRaw: true })
                    report.channels[0]++
                } catch (e) {
                    report.channels[1]++
                    failures.push(`📢 ${c.name} — ${e.message || 'error'}`)
                }
                if (i < channels.length - 1 || targets.has('status')) await sleep(randomDelay())
            }
        }

        // ===== Status =====
        if (targets.has('status') && !stopped) {
            if (!['text', 'image', 'video', 'audio'].includes(built.kind)) {
                report.status = `❌ ${built.kind} Status එකක් ලෙස දාන්න බැහැ (text / image / video / audio විතරයි)`
            } else {
                try {
                    const audience = buildStatusAudience(conn, groups)
                    const content = built.kind === 'audio' ? { ...built.payload, ptt: true } : built.payload
                    const opts = { statusJidList: audience, nexaRaw: true }
                    if (built.kind === 'text') {
                        opts.backgroundColor = STATUS_COLORS[Math.floor(Math.random() * STATUS_COLORS.length)]
                        opts.font = Math.floor(Math.random() * 6)
                    }
                    await conn.sendMessage('status@broadcast', content, opts)
                    report.status = `✅ Status එක දැම්මා (පෙනෙන්න පුළුවන් අය: ${audience.length})`
                } catch (e) {
                    report.status = `❌ Status අසාර්ථකයි — ${e.message || 'error'}`
                }
            }
        }

    } finally {
        state.running = false
        state.cancel = false
    }

    const lines = []
    if (targets.has('groups')) lines.push(`👥 *Groups:* ✅ ${report.groups[0]}  ❌ ${report.groups[1]}`)
    if (targets.has('channels')) lines.push(`📢 *Channels:* ✅ ${report.channels[0]}  ❌ ${report.channels[1]}`)
    if (targets.has('status') && report.status) lines.push(`📱 *Status:* ${report.status}`)

    const shownFailures = failures.slice(0, 15)

    await conn.sendMessage(from, {
        text:
            HEADER +
            (stopped ? '🛑 *Broadcast එක නවත්තුවා.*\n\n' : '✅ *Broadcast අවසන්!*\n\n') +
            lines.join('\n') + '\n' +
            (shownFailures.length
                ? '\n❌ *අසාර්ථක:*\n' + shownFailures.map(f => `▫️ ${f}`).join('\n') +
                  (failures.length > 15 ? `\n… සහ තවත් ${failures.length - 15}ක්` : '') + '\n'
                : '') +
            '\n' + FOOTER
    }, { quoted: mek })
}

// ===== .bcast <targets> | <message> =====
cmd({
    pattern: "bcast",
    alias: ["broadcast", "bc"],
    desc: "Broadcast a message to all groups, channels and status (owner only)",
    category: "owner",
    react: "📡",
    filename: __filename
},
async (conn, mek, m, { from, q, reply, isOwner }) => {
    try {
        if (!checkOwner({ isOwner, mek })) return reply(NOT_OWNER)
        if (!q || !q.trim()) return reply(USAGE)

        const first = q.trim().toLowerCase()

        // ----- stop -----
        if (first === 'stop' || first === 'cancel') {
            if (!state.running) return reply(HEADER + 'ℹ️ දැන් run වෙන broadcast එකක් නැහැ.\n\n' + FOOTER)
            state.cancel = true
            return reply(HEADER + '🛑 *නවත්තනවා...* දැන් යවමින් ඉන්න එක ඉවර වුණාම නවතිනවා.\n\n' + FOOTER)
        }

        // ----- info -----
        if (first === 'info') {
            const [groups, channels] = await Promise.all([fetchGroups(conn), fetchChannels(conn)])
            const audience = buildStatusAudience(conn, groups)
            return reply(
                HEADER +
                '📊 *Broadcast Targets*\n\n' +
                `👥 *Groups:* ${groups.length}\n` +
                `📢 *Channels:* ${channels.length}\n` +
                `📱 *Status audience:* ${audience.length} දෙනෙක්\n\n` +
                `⏱️ Groups + Channels ආසන්න වශයෙන් *${Math.ceil(((groups.length + channels.length) * ((DELAY_MIN + DELAY_MAX) / 2000)) / 60)} මිනිත්තුවක්* යනවා.\n\n` +
                FOOTER
            )
        }

        if (state.running) {
            return reply(HEADER + '⏳ දැනටමත් broadcast එකක් run වෙනවා.\nඑක ඉවර වෙනකම් හෝ `' + PREFIX + 'bcast stop` ගහලා නවත්තලා නැවත උත්සාහ කරන්න.\n\n' + FOOTER)
        }

        // Targets සහ message වෙන් කරනවා
        const sep = q.indexOf('|')
        const targetPart = (sep === -1 ? q : q.slice(0, sep)).trim().toLowerCase()
        const text = sep === -1 ? '' : q.slice(sep + 1).trim()

        const tokens = targetPart.split(/[,;\s]+/).filter(Boolean)
        const targets = new Set()
        const unknown = []

        for (const t of tokens) {
            const k = KEYWORDS[t]
            if (!k) { unknown.push(t); continue }
            if (k === 'all') { targets.add('groups'); targets.add('channels'); targets.add('status') }
            else targets.add(k)
        }

        if (unknown.length || !targets.size) {
            return reply(
                HEADER +
                (unknown.length ? `❌ තේරෙන්නේ නැති target: *${unknown.join(', ')}*\n\n` : '') +
                '✅ භාවිතා කළ හැකි ඒවා: `groups`, `channels`, `status`, `all`\n\n' +
                `📌 \`${PREFIX}bcast groups | <message>\`\n\n` +
                FOOTER
            )
        }

        const built = await buildPayload(mek, from, text)
        if (!built) {
            return reply(
                HEADER +
                '❌ යවන්න message එකක් නැහැ.\n\n' +
                `📌 \`${PREFIX}bcast ${[...targets].join(', ')} | <message>\`\n` +
                '↩️ නැත්නම් message එකකට reply කරන්න.\n\n' +
                FOOTER
            )
        }

        const groups = (targets.has('groups') || targets.has('status')) ? await fetchGroups(conn) : []
        const channels = targets.has('channels') ? await fetchChannels(conn) : []

        if (targets.has('groups') && !groups.length) return reply(HEADER + '📭 Bot කිසිම group එකක නැහැ.\n\n' + FOOTER)
        if (targets.has('channels') && !channels.length && targets.size === 1) {
            return reply(
                HEADER +
                '📭 ඔයා admin / owner ඉන්න Channel එකක් හමු වුණේ නැහැ.\n\n' +
                '💡 Channel JID (`...@newsletter`) config එකේ `CHANNELS` ලෙස දාන්නත් පුළුවන්.\n\n' +
                FOOTER
            )
        }

        const chatCount = (targets.has('groups') ? groups.length : 0) + (targets.has('channels') ? channels.length : 0)
        const minutes = Math.max(1, Math.ceil((chatCount * ((DELAY_MIN + DELAY_MAX) / 2000)) / 60))

        await reply(
            HEADER +
            '🚀 *Broadcast ආරම්භ කළා!*\n\n' +
            (targets.has('groups') ? `👥 Groups: *${groups.length}*\n` : '') +
            (targets.has('channels') ? `📢 Channels: *${channels.length}*\n` : '') +
            (targets.has('status') ? '📱 Status: *1*\n' : '') +
            `\n⏱️ ආසන්න වශයෙන් *${minutes} මිනිත්තුවක්* යනවා.\n` +
            `🛑 නවත්තන්න: \`${PREFIX}bcast stop\`\n\n` +
            FOOTER
        )

        // Await කරන්නේ නැහැ - පසුබිමේ run වෙනවා
        runBroadcast({ conn, from, mek, targets, built, groups, channels }).catch(async (e) => {
            console.error('[BCAST RUN ERROR]', e)
            state.running = false
            state.cancel = false
            try { await reply(HEADER + '❌ Broadcast එක අතරමග නතර වුණා.\n🛠️ ' + (e.message || 'error') + '\n\n' + FOOTER) } catch { /* ignore */ }
        })

    } catch (error) {
        console.error('[BCAST ERROR]', error)

        await reply(
            '╭━━━━━━━━━━━━━━━━━━━╮\n' +
            '┃  ❌ *𝗘𝗥𝗥𝗢𝗥*\n' +
            '╰━━━━━━━━━━━━━━━━━━━╯\n\n' +
            '⚠️ Broadcast කරන්න බැරි වුණා.\n' +
            '🔄 කරුණාකර නැවත උත්සාහ කරන්න.\n\n' +
            '🛠️ *Reason:* ' + (error.message || 'Unknown error') + '\n\n' +
            FOOTER
        )
    }
})
