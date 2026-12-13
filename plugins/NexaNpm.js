const config = require('../config')
const { cmd } = require('./NexaCard')


const PREFIX = config.PREFIX || config.prefix || ''
const REGISTRY = 'https://registry.npmjs.org'
const SEARCH = 'https://registry.npmjs.org/-/v1/search'
const FOOTER = '⚡ *Developer: dinux*'

const HEADER = (title) =>
    '╭━━━━━━━━━━━━━━━━━━━╮\n' +
    `┃  📦 *𝗡𝗘𝗫𝗔 𝗕𝗢𝗧 ${title}*\n` +
    '╰━━━━━━━━━━━━━━━━━━━╯\n\n'


function validPkg(name) {
    return /^(@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/i.test(name) && name.length <= 214
}

async function getJson(url) {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 20000)
    try {
        const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } })
        if (res.status === 404) throw new Error('Package එක npm එකේ නැහැ.')
        if (!res.ok) throw new Error(`npm API error (${res.status})`)
        return await res.json()
    } finally {
        clearTimeout(timer)
    }
}

function pickRepo(repo) {
    if (!repo) return 'N/A'
    const url = typeof repo === 'string' ? repo : repo.url || ''
    return url.replace(/^git\+/, '').replace(/^ssh:\/\/git@/, 'https://').replace(/\.git$/, '') || 'N/A'
}

function personName(p) {
    if (!p) return 'N/A'
    return typeof p === 'string' ? p.split('<')[0].trim() : (p.name || 'N/A')
}



cmd({
    pattern: 'npm',
    alias: ['npmpkg', 'npminfo'],
    desc: 'Show npm package info',
    category: 'tool',
    react: '📦',
    filename: __filename
},
async (conn, mek, m, { from, q, reply }) => {
    let loading
    try {
        const input = (q || '').trim().split(/\s+/)[0] || ''

        if (!input) {
            return reply(
                HEADER('NPM') +
                '❌ Package නමක් දෙන්න.\n\n' +
                '📌 *උදාහරණ:*\n' +
                `▫️ \`${PREFIX}npm express\`\n` +
                `▫️ \`${PREFIX}npm @whiskeysockets/baileys\`\n\n` +
                FOOTER
            )
        }
        if (!validPkg(input)) throw new Error('වලංගු npm package නමක් නෙවෙයි.')

        loading = await conn.sendMessage(from, {
            text: HEADER('NPM') + `🔎 *${input}* සොයමින් පවතී...\n\n` + FOOTER
        }, { quoted: mek })

        const encoded = encodeURIComponent(input).replace('%40', '@')
        const pkg = await getJson(`${REGISTRY}/${encoded}/latest`)

        const deps = Object.keys(pkg.dependencies || {}).length
        const keywords = Array.isArray(pkg.keywords) && pkg.keywords.length
            ? pkg.keywords.slice(0, 8).join(', ')
            : 'N/A'

        await reply(
            HEADER('NPM INFO') +
            `📦 *Name:* ${pkg.name}\n` +
            `🏷️ *Version:* ${pkg.version}\n` +
            `📝 *Description:* ${pkg.description || 'N/A'}\n` +
            `👤 *Author:* ${personName(pkg.author)}\n` +
            `⚖️ *License:* ${pkg.license || 'N/A'}\n` +
            `🔗 *Repo:* ${pickRepo(pkg.repository)}\n` +
            `🏠 *Homepage:* ${pkg.homepage || 'N/A'}\n` +
            `📚 *Dependencies:* ${deps}\n` +
            `🔑 *Keywords:* ${keywords}\n\n` +
            `📥 Install: \`npm i ${pkg.name}\`\n\n` +
            '━━━━━━━━━━━━━━━━━━\n' + FOOTER
        )
    } catch (error) {
        console.error('[NEXA BOT NPM ERROR]', error)
        await reply(
            HEADER('NPM ERROR') +
            '⚠️ Package info ගන්න බැරි වුණා.\n\n' +
            '🛠️ *Reason:* ' + (error.message || 'Unknown error') + '\n\n' +
            FOOTER
        )
    } finally {
        if (loading?.key) {
            try { await conn.sendMessage(from, { delete: loading.key }) } catch { /* ignore */ }
        }
    }
})
