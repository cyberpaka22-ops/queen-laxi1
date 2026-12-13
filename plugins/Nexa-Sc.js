const config = require('../config')
const { cmd } = require('./NexaCard')

const BOT_NAME = config.BOT_NAME || config.botName || 'NEXA BOT'
const FOOTER = '⚡ *Developer: dinux*'

// "owner/repo" හෝ github link එකකින් owner/repo එක ගන්නවා
function parseRepo(input) {
    if (!input) return null
    const m = input.trim().match(/(?:github\.com\/)?([\w.-]+\/[\w.-]+?)(?:\.git)?(?:[/?#].*)?$/i)
    return m ? m[1] : null
}

cmd({
    pattern: "github",
    alias: ["repo", "git", "source", "sc", "script"],
    desc: "Show bot GitHub repository and statistics",
    category: "utility",
    react: "🐙",
    filename: __filename
},
async (conn, mek, m, { from, q, reply }) => {
    let loading

    try {
        const repoPath = parseRepo(q)

        // Command එක විතරක් ගැහුවොත් / වැරදි link එකක් නම් භාවිතා කරන විදිය පෙන්නනවා
        if (!repoPath) {
            return reply(
                '╭━━━━━━━━━━━━━━━━━━━╮\n' +
                '┃  🐙 *𝗡𝗘𝗫𝗔 𝗕𝗢𝗧 𝗚𝗜𝗧𝗛𝗨𝗕*\n' +
                '╰━━━━━━━━━━━━━━━━━━━╯\n\n' +
                (q && q.trim() ? '❌ වලංගු GitHub repository එකක් නෙවෙයි.\n\n' : '📖 *භාවිතා කරන විදිය*\n\n') +
                '📌 *උදාහරණ:*\n' +
                '▫️ `.github owner/repo`\n' +
                '▫️ `.github https://github.com/owner/repo`\n\n' +
                '💡 *Example:*\n' +
                '`.github torvalds/linux`\n\n' +
                FOOTER
            )
        }

        loading = await conn.sendMessage(from, {
            text:
                '╭━━━━━━━━━━━━━━━━━━━╮\n' +
                '┃  🐙 *𝗡𝗘𝗫𝗔 𝗕𝗢𝗧 𝗚𝗜𝗧𝗛𝗨𝗕*\n' +
                '╰━━━━━━━━━━━━━━━━━━━╯\n\n' +
                '⏳ *Repository info ගන්නවා...*\n\n' +
                FOOTER
        }, { quoted: mek })

        let caption
        let avatar = null

        try {
            const res = await fetch(`https://api.github.com/repos/${repoPath}`, {
                headers: { 'User-Agent': 'NEXA-Bot', 'Accept': 'application/vnd.github+json' }
            })
            if (!res.ok) throw new Error(`GitHub API status ${res.status}`)

            const repo = await res.json()
            avatar = repo.owner?.avatar_url || null

            caption =
                '╭━━━━━━━━━━━━━━━━━━━╮\n' +
                '┃  🐙 *𝗡𝗘𝗫𝗔 𝗕𝗢𝗧 𝗚𝗜𝗧𝗛𝗨𝗕*\n' +
                '╰━━━━━━━━━━━━━━━━━━━╯\n\n' +
                `🤖 *Bot:* ${BOT_NAME}\n` +
                `📁 *Repository:* ${repo.name}\n` +
                `👨‍💻 *Owner:* ${repo.owner?.login || 'N/A'}\n` +
                `📄 *Description:* ${repo.description || 'No description provided'}\n` +
                `💻 *Language:* ${repo.language || 'N/A'}\n` +
                `🌐 *URL:* ${repo.html_url}\n\n` +
                '📊 *Statistics*\n' +
                `⭐ *Stars:* ${repo.stargazers_count.toLocaleString()}\n` +
                `🍴 *Forks:* ${repo.forks_count.toLocaleString()}\n` +
                `👁️ *Watchers:* ${repo.subscribers_count?.toLocaleString() ?? repo.watchers_count.toLocaleString()}\n` +
                `🐞 *Open Issues:* ${repo.open_issues_count.toLocaleString()}\n` +
                `📦 *Size:* ${(repo.size / 1024).toFixed(2)} MB\n` +
                `🕒 *Updated:* ${new Date(repo.pushed_at).toLocaleDateString('en-GB')}\n\n` +
                '🔗 *Quick Links*\n' +
                `⭐ Star: ${repo.html_url}/stargazers\n` +
                `🍴 Fork: ${repo.html_url}/fork\n` +
                `📥 Clone: git clone ${repo.clone_url}\n\n` +
                '━━━━━━━━━━━━━━━━━━━━\n' +
                FOOTER
        } catch (apiError) {
            console.error('[GITHUB API ERROR]', apiError.message)

            caption =
                '╭━━━━━━━━━━━━━━━━━━━╮\n' +
                '┃  🐙 *𝗡𝗘𝗫𝗔 𝗕𝗢𝗧 𝗚𝗜𝗧𝗛𝗨𝗕*\n' +
                '╰━━━━━━━━━━━━━━━━━━━╯\n\n' +
                `🤖 *Bot:* ${BOT_NAME}\n` +
                `📁 *Repository:* ${repoPath.split('/')[1]}\n` +
                `👨‍💻 *Owner:* ${repoPath.split('/')[0]}\n` +
                `🌐 *URL:* https://github.com/${repoPath}\n\n` +
                '⚠️ *Note:* Real-time statistics ගන්න බැරි වුණා.\n' +
                'Repository එකට කෙලින්ම ගිහින් බලන්න.\n\n' +
                '━━━━━━━━━━━━━━━━━━━━\n' +
                FOOTER
        }

        // Owner ගේ avatar එක සමග යවනවා, බැරි වුණොත් text විතරක්
        if (avatar) {
            try {
                await conn.sendMessage(from, { image: { url: avatar }, caption }, { quoted: mek })
            } catch (e) {
                console.log('[GITHUB IMAGE ERROR]', e.message)
                await conn.sendMessage(from, { text: caption }, { quoted: mek })
            }
        } else {
            await conn.sendMessage(from, { text: caption }, { quoted: mek })
        }

    } catch (error) {
        console.error('[GITHUB ERROR]', error)

        await reply(
            '╭━━━━━━━━━━━━━━━━━━━╮\n' +
            '┃  ❌ *𝗡𝗘𝗫𝗔 𝗕𝗢𝗧 𝗘𝗥𝗥𝗢𝗥*\n' +
            '╰━━━━━━━━━━━━━━━━━━━╯\n\n' +
            '⚠️ යම්කිසි දෝෂයක් ඇති වුණා.\n' +
            '🛠️ *Reason:* ' + (error.message || 'Unknown error') + '\n\n' +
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
