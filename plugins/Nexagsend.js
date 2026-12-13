const config = require('../config')
const { cmd } = require('./NexaCard')

const MAX_GROUPS = 10          // එක පාර යවන්න පුළුවන් උපරිම groups ගණන
const DELAY_MIN = 2000         // Groups අතර delay (ms) - WhatsApp spam ban වළක්වන්න
const DELAY_MAX = 4000

const PREFIX = config.PREFIX || '';
const FOOTER = '*Ｐᴏᴡᴇʀᴅ ｂʏ Ｄɪɴᴜx*'

const HEADER =
    '╭━━━━━━━━━━━━━━━━━━╮\n' +
    '┃📢 *𝗚𝗥𝗢𝗨𝗣 𝗠𝗘𝗦𝗦𝗔𝗚𝗘*\n' +
    '╰━━━━━━━━━━━━━━━━━━╯\n\n'

const USAGE =
    HEADER +
    '📖 *භාවිතා කරන විදිය*\n\n' +
    `Bot ගෙන් groups *${MAX_GROUPS}* ක් දක්වා එක පාර message එකක් යවන්න පුළුවන්.\n\n` +
    `▫️ \`${PREFIX}gsend <group නම> | <message>\`\n` +
    `▫️ \`${PREFIX}gsend <නම 1>, <නම 2>, <නම 3> | <message>\`\n` +
    `▫️ \`${PREFIX}gsend 1, 4, 7 | <message>\`  → ${PREFIX}glist අංක වලින්\n` +
    `▫️ \`${PREFIX}glist\`  → Bot ඉන්න groups ලැයිස්තුව\n\n` +
    '💡 *Example:*\n' +
    `\`${PREFIX}gsend Family, Work Team | හැමෝටම සුභ රාත්‍රියක්! 🌙\`\n` +
    `\`${PREFIX}gsend 2, 5, 9 | අද meeting එක අවලංගුයි\`\n\n` +
    '📝 නමේ කොටසක් දැම්මත් ඇති. නම් සහ අංක මිශ්‍ර කරන්නත් පුළුවන්.\n' +
    '↩️ Message එකක් නොදී, වෙන message එකකට reply කළොත් ඒ text එක යවනවා.\n\n' +
    '🔒 *Owner* ට විතරයි.\n\n' +
    FOOTER

const sleep = (ms) => new Promise(r => setTimeout(r, ms))
const randomDelay = () => DELAY_MIN + Math.floor(Math.random() * (DELAY_MAX - DELAY_MIN))

// Owner කෙනෙක්ද කියලා බලනවා
function checkOwner({ isOwner, mek }) {
    if (isOwner || mek?.key?.fromMe) return true

    const raw = [].concat(config.OWNER_NUMBER || config.owner || config.ownerNumber || [])
    const owners = raw.join(',').split(/[,\s]+/).map(n => n.replace(/\D/g, '')).filter(Boolean)
    const sender = String(mek?.key?.participant || mek?.key?.remoteJid || '').split('@')[0].replace(/\D/g, '')
    return owners.includes(sender)
}

const NOT_OWNER =
    HEADER + '🔒 මේ command එක *Owner* ට විතරයි.\n\n' + FOOTER

// Group නමින් group සොයනවා (exact මුලින්, ඊට පස්සේ partial)
function findGroups(groups, name) {
    const needle = name.trim().toLowerCase()
    const exact = groups.filter(g => (g.subject || '').trim().toLowerCase() === needle)
    if (exact.length) return exact
    return groups.filter(g => (g.subject || '').toLowerCase().includes(needle))
}

// නම් හෝ අංක වලින් target groups තෝරනවා
function resolveTargets(groups, tokens) {
    const targets = []
    const problems = []
    const seen = new Set()

    for (const token of tokens) {
        let found

        if (/^\d+$/.test(token)) {
            const g = groups[parseInt(token, 10) - 1]
            if (!g) {
                problems.push(`❌ *${token}* — එවැනි අංකයක් නැහැ (1 - ${groups.length})`)
                continue
            }
            found = [g]
        } else {
            found = findGroups(groups, token)
            if (!found.length) {
                problems.push(`❌ *${token}* — හමු වුණේ නැහැ`)
                continue
            }
            if (found.length > 1) {
                const names = found.slice(0, 3).map(g => g.subject).join(', ')
                problems.push(`⚠️ *${token}* — groups ${found.length}ක් ගැලපෙනවා (${names}${found.length > 3 ? '…' : ''})`)
                continue
            }
        }

        const g = found[0]
        if (!seen.has(g.id)) {
            seen.add(g.id)
            targets.push(g)
        }
    }

    return { targets, problems }
}

async function fetchGroups(conn) {
    const all = await conn.groupFetchAllParticipating()
    return Object.values(all || {}).sort((a, b) => (a.subject || '').localeCompare(b.subject || ''))
}

function errorBox(error) {
    return (
        '╭━━━━━━━━━━━━━━━━━━━╮\n' +
        '┃  ❌ *𝗘𝗥𝗥𝗢𝗥*\n' +
        '╰━━━━━━━━━━━━━━━━━━━╯\n\n' +
        '⚠️ Message එක යවන්න බැරි වුණා.\n' +
        '🔄 කරුණාකර නැවත උත්සාහ කරන්න.\n\n' +
        '🛠️ *Reason:* ' + (error.message || 'Unknown error') + '\n\n' +
        FOOTER
    )
}

// ===== .gsend <group 1>, <group 2> ... | <message> =====
cmd({
    pattern: "gsend",
    alias: ["gmsg", "sendgroup", "gtext"],
    desc: `Send a message to up to ${MAX_GROUPS} groups at once`,
    category: "owner",
    react: "📢",
    filename: __filename
},
async (conn, mek, m, { from, q, reply, isOwner }) => {
    let loading

    try {
        if (!checkOwner({ isOwner, mek })) return reply(NOT_OWNER)
        if (!q || !q.trim()) return reply(USAGE)

        // පළමු "|" එකෙන් විතරක් වෙන් කරනවා (message එකේ | තියෙන්න පුළුවන්)
        const sep = q.indexOf('|')
        const namesPart = (sep === -1 ? q : q.slice(0, sep)).trim()
        let message = sep === -1 ? '' : q.slice(sep + 1).trim()

        // Message එක නැත්නම්, reply කරපු message එකේ text එක ගන්නවා
        if (!message) {
            const quoted = mek.message?.extendedTextMessage?.contextInfo?.quotedMessage
            message = (
                quoted?.conversation ||
                quoted?.extendedTextMessage?.text ||
                quoted?.imageMessage?.caption ||
                quoted?.videoMessage?.caption ||
                ''
            ).trim()
        }

        // Group නම් / අංක කොමා (,) හෝ ; හෝ අලුත් පේළියකින් වෙන් කරනවා
        const tokens = namesPart.split(/[,;\n]+/).map(s => s.trim()).filter(Boolean)

        if (!tokens.length) return reply(USAGE)

        if (!message) {
            return reply(
                HEADER +
                '❌ යවන්න message එකක් නැහැ.\n\n' +
                `📌 \`${PREFIX}gsend ${namesPart} | <message>\`\n\n` +
                FOOTER
            )
        }

        if (tokens.length > MAX_GROUPS) {
            return reply(
                HEADER +
                `⚠️ එක පාර උපරිම groups *${MAX_GROUPS}* යි.\n` +
                `ඔයා දුන්නේ ${tokens.length}ක්. කීපයක් අඩු කරලා නැවත යවන්න.\n\n` +
                FOOTER
            )
        }

        const groups = await fetchGroups(conn)
        const { targets, problems } = resolveTargets(groups, tokens)

        // වැරදි නමක් / අංකයක් තියෙනවා නම් කිසිම තැනකට යවන්නේ නැහැ (අඩක් යැවීම වළක්වන්න)
        if (problems.length) {
            return reply(
                HEADER +
                '⚠️ *මේවා විසඳලා නැවත යවන්න. කිසිම message එකක් යැව්වේ නැහැ.*\n\n' +
                problems.join('\n') + '\n\n' +
                `📋 Groups බලන්න: \`${PREFIX}glist\`\n\n` +
                FOOTER
            )
        }

        if (!targets.length) return reply(USAGE)

        loading = await conn.sendMessage(from, {
            text:
                HEADER +
                `📤 *Groups ${targets.length}කට යවමින් පවතී...*\n` +
                `⏳ ආසන්න වශයෙන් තත්පර ${Math.ceil((targets.length - 1) * ((DELAY_MIN + DELAY_MAX) / 2000))}ක් යනවා.\n\n` +
                FOOTER
        }, { quoted: mek })

        const sent = []
        const failed = []

        for (let i = 0; i < targets.length; i++) {
            const g = targets[i]
            try {
                await conn.sendMessage(g.id, { text: message }, { nexaRaw: true })
                sent.push(g.subject)
            } catch (e) {
                console.error('[GSEND] failed for', g.subject, e.message)
                failed.push(`${g.subject} — ${e.message || 'error'}`)
            }
            // Groups අතර delay එකක් (අන්තිම එකට පස්සේ නැහැ)
            if (i < targets.length - 1) await sleep(randomDelay())
        }

        const preview = message.length > 100 ? message.slice(0, 100) + '…' : message

        await reply(
            HEADER +
            `${failed.length ? '⚠️' : '✅'} *යැවීම අවසන්!*  (${sent.length}/${targets.length})\n\n` +
            (sent.length ? '✅ *යැවූ groups:*\n' + sent.map((n, i) => `${i + 1}. ${n}`).join('\n') + '\n\n' : '') +
            (failed.length ? '❌ *අසාර්ථක:*\n' + failed.map(f => `▫️ ${f}`).join('\n') + '\n\n' : '') +
            `💬 *Message:* ${preview}\n\n` +
            FOOTER
        )

    } catch (error) {
        console.error('[GSEND ERROR]', error)
        await reply(errorBox(error))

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

// ===== .glist : Bot ඉන්න groups ලැයිස්තුව =====
cmd({
    pattern: "glist",
    alias: ["groups", "grouplist"],
    desc: "List the groups the bot is in",
    category: "owner",
    react: "📋",
    filename: __filename
},
async (conn, mek, m, { from, reply, isOwner }) => {
    try {
        if (!checkOwner({ isOwner, mek })) return reply(NOT_OWNER)

        const groups = await fetchGroups(conn)
        if (!groups.length) return reply(HEADER + '📭 Bot කිසිම group එකක නැහැ.\n\n' + FOOTER)

        const MAX_SHOW = 100
        const list = groups
            .slice(0, MAX_SHOW)
            .map((g, i) => `*${i + 1}.* ${g.subject}  _(${g.participants?.length ?? '?'})_`)
            .join('\n')

        await reply(
            HEADER +
            `📋 *Groups: ${groups.length}*\n\n` +
            list + (groups.length > MAX_SHOW ? `\n\n… සහ තවත් ${groups.length - MAX_SHOW}ක්` : '') + '\n\n' +
            `💡 \`${PREFIX}gsend 1, 3, 5 | <message>\`\n\n` +
            FOOTER
        )

    } catch (error) {
        console.error('[GLIST ERROR]', error)
        await reply(errorBox(error))
    }
})
