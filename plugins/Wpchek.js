'use strict';

const config = require('../config');
const { cmd } = require('./NexaCard');
const axios = require('axios');

// ==========================================
//          NEXA BOT BAN CHECKER V4
// ==========================================

const BOT_NAME = config.BOT_NAME || '♆ NEXA BOT ♆';
const DEVELOPER = '🧚‍♂️ dinux 🧚‍♂️';

const API_URL = 'https://wptest.udmodz-2ab.workers.dev/test';

const SYSTEM_IMAGE = 'https://litter.catbox.moe/x7m785.jpg';

// ==========================================
//              MESSAGE TEXT
// ==========================================

function getMessageText(mek) {
    const msg = mek.message || {};

    return (
        msg.conversation ||
        msg.extendedTextMessage?.text ||
        msg.imageMessage?.caption ||
        msg.videoMessage?.caption ||
        msg.documentMessage?.caption ||
        ''
    );
}

// ==========================================
//              NUMBER CLEANER
// ==========================================

function cleanNumber(number) {
    return String(number || '').replace(/[^0-9]/g, '');
}

// ==========================================
//              STATUS DETECTOR
// ==========================================

function getBanStatus(data) {
    const status = String(data.status || '').toUpperCase();

    if (status === 'ACTIVE') {
        return {
            title: '🟢 NOT BANNED',
            description: 'Active / Not Banned'
        };
    }

    if (
        status.includes('BAN') ||
        status === 'BLOCKED' ||
        status === 'SUSPENDED'
    ) {
        return {
            title: '🔴 BANNED',
            description: 'Number is reported as Banned'
        };
    }

    return {
        title: '⚠️ UNKNOWN STATUS',
        description: 'No confirmed status available'
    };
}

// ==========================================
//          DOWNLOAD IMAGE
// ==========================================

async function getSystemImage() {

    try {

        const response = await axios.get(SYSTEM_IMAGE, {
            responseType: 'arraybuffer',
            timeout: 20000,
            maxContentLength: 5 * 1024 * 1024,
            headers: {
                'User-Agent': 'Mozilla/5.0'
            }
        });

        const buffer = Buffer.from(response.data);

        if (!buffer.length) {
            throw new Error('Empty image');
        }

        return buffer;

    } catch (error) {

        console.log('[NEXA BOT IMAGE ERROR]', error.message);

        return null;
    }
}

// ==========================================
//          SEND IMAGE + CAPTION
// ==========================================

async function sendSystemImage(conn, from, caption) {

    // image අයින් කළා - caption එක PDF card එකක් විදියට යනවා (NexaCard.js)
    try {

        await conn.sendMessage(from, {
            text: caption
        });

        return true;

    } catch (error) {

        console.log('[NEXA BOT SEND CARD ERROR]', error.message);

        return false;
    }
}

// ==========================================
//              COMMAND
// ==========================================

cmd({
    pattern: 'wpcheck',
    alias: ['bancheck', 'numbercheck'],
    desc: 'WhatsApp Number Ban Checker',
    category: 'tools',
    react: '📱',
    filename: __filename

}, async (conn, mek, m, { from, reply }) => {

    try {

        // ==================================
        //              INPUT
        // ==================================

        const message = getMessageText(mek);
        const args = message.trim().split(/\s+/);

        const number = cleanNumber(args[1]);

        if (!number) {

            return reply(
`╭〔 NEXA BAN CHECKER 〕╮

❌ NUMBER REQUIRED

Usage:
.wpcheck 94740026280

━━━━━━━━━━━━━━━━━━

🤖 BOT: ${BOT_NAME}
👨‍💻 DEVELOPER: ${DEVELOPER}

╰━━━━━━━━━━━━━━━━━━╯`
            );
        }

        // ==================================
        //              VALIDATION
        // ==================================

        if (!/^[1-9][0-9]{7,14}$/.test(number)) {

            return reply(
`❌ INVALID NUMBER!

Country code සමඟ නිවැරදි number එකක් ලබා දෙන්න.

Example: 94740026280`
            );
        }

        // ==================================
        //          LOADING IMAGE
        // ==================================

        const loadingCaption =
`╭━〔 ${BOT_NAME} 〕━╮

📱 WHATSAPP BAN CHECKER

━━━━━━━━━━━━━━━━━━

📞 Number: ${number}

🔍 Status: Checking...
⚡ System: Online
⏳ Please wait...

━━━━━━━━━━━━━━━━━━

👨‍💻 DEVELOPER: ${DEVELOPER}

╰━━━━━━━━━━━━━━━━━╯`;

        await sendSystemImage(conn, from, loadingCaption);

        // ==================================
        //              API REQUEST
        // ==================================

        const response = await axios.get(API_URL, {

            params: {
                number: number
            },

            timeout: 20000,

            headers: {
                'Accept': 'application/json',
                'User-Agent': 'NEXA-BanChecker/4.0'
            }

        });

        const data = response.data || {};

        if (!data.status) {

            return reply(
`⚠️ API RESPONSE ERROR!

API එකෙන් නිවැරදි Status එකක් ලැබුණේ නැහැ.

කරුණාකර නැවත උත්සාහ කරන්න.

👨‍💻 ${DEVELOPER}`
            );
        }

        // ==================================
        //              RESULT
        // ==================================

        const result = getBanStatus(data);

        const report =
`╭〔 NEXA BAN CHECKER 〕╮

┃
┃ 📱 NUMBER INFORMATION
┃
┃ 📞 Number: ${data.number || number}
┃ 🌍 Country Code: ${data.cc || 'Unknown'}
┃ 📲 Phone: ${data.phone || 'Unknown'}
┃
┣━━━━━━━━━━━━━━━━
┃
┃ 🔍 CHECK RESULT
┃
┃ ${result.title}
┃
┃ 📌 API Status: ${data.status}
┃ 📝 Details: ${data.details || 'Not provided'}
┃ 👤 Account Type: ${data.accountType || 'Unknown'}
┃
┣━━━━━━━━━━━━━━━━
┃
┃ 🤖 BOT: ${BOT_NAME}
┃ 👨‍💻 DEVELOPER: ${DEVELOPER}
┃
╰━━━━━━━━━━━━━━━━╯

📌 RESULT: ${result.description}

⚠️ This result reflects the API response.
It does not independently confirm WhatsApp registration.`;

        // ==================================
        //          FINAL IMAGE + CAPTION
        // ==================================

        const sent = await sendSystemImage(
            conn,
            from,
            report
        );

        if (!sent) {
            await reply(report);
        }

    } catch (error) {

        console.error('[NEXA BOT BAN CHECKER]', error);

        // API ERROR

        if (error.response) {

            return reply(
`❌ API ERROR!

HTTP Status: ${error.response.status}

Please try again later.

👨‍💻 ${DEVELOPER}`
            );
        }

        // TIMEOUT

        if (
            error.code === 'ECONNABORTED' ||
            error.code === 'ETIMEDOUT'
        ) {

            return reply(
`⏳ API TIMEOUT!

API එකෙන් Response ලැබීමට වැඩි කාලයක් ගියා.

නැවත උත්සාහ කරන්න.

👨‍💻 ${DEVELOPER}`
            );
        }

        // GENERAL ERROR

        return reply(
`❌ SOMETHING WENT WRONG!

API Connection එක පරීක්ෂා කර නැවත උත්සාහ කරන්න.

🤖 BOT: ${BOT_NAME}
👨‍💻 DEVELOPER: ${DEVELOPER}`
        );

    }

});
