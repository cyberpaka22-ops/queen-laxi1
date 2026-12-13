const config = require('../config')
const { cmd, commands } = require('./NexaCard')

cmd({
    pattern: "ping",
    desc: "Check bot's response time.",
    category: "main",
    react: "⚡",
    filename: __filename
},
async (conn, mek, m, { from, reply }) => {
    try {
        const start = Date.now()
        const sent = await conn.sendMessage(from, { text: '*🧚‍♂️ ＮＥＸＡ ｐｉｎｇｉｎｇ...*' }, { quoted: mek })
        const ping = Date.now() - start

        // Speed status
        let status = '🟢 Ｆａｓｔ'
        if (ping > 300) status = '🟡 Ｎｏｒｍａｌ'
        if (ping > 800) status = '🔴 Ｓｌｏｗ'

        // Uptime
        const up = process.uptime()
        const h = Math.floor(up / 3600)
        const mn = Math.floor((up % 3600) / 60)
        const s = Math.floor(up % 60)

        const text = `╭━〔🧚‍♂️ *ＮＥＸＡ* 🧚‍♂️〕━╮
┃
┃ ⚡ *Ｐｉｎｇ*   : ${ping} ms
┃ 📶 *Ｓｔａｔｕｓ* : ${status}
┃ ⏱️ *Ｕｐｔｉｍｅ* : ${h}h ${mn}m ${s}s
┃
╰━━━━━━━━━━━━━━━━━━╯
> *ＮＥＸＡ ＢＯＴ • Ａｌｗａｙｓ Ａｃｔｉｖｅ*`

        await conn.sendMessage(from, { text }, { quoted: sent })
    } catch (e) {
        console.log(e)
        reply(`❌ Error: ${e.message || e}`)
    }
})
