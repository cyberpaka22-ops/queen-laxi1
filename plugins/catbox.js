'use strict';

const config = require('../config');
const { cmd } = require('./NexaCard');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');

// ==========================================
//          NEXA BOT BUSINESS CATBOX
// ==========================================

const PREFIX = config.PREFIX || '';
const BOT_NAME = config.BOT_NAME || '❨ ♆ ɴᴇxᴀ ʙᴏᴛ  ♆ ❩';
const DEVELOPER = config.DEVELOPER || 'DINUX';
const ALIVE_IMAGE = config.ALIVE_IMAGE || 'https://n.uguu.se/EjDDXctr.jpg';

const MAX_FILE_SIZE_MB = 100;
const UPLOAD_TIMEOUT = 60000;



// ==========================================
//              HELPERS
// ==========================================

function getSriLankaTime() {
    return new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Colombo',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true
    }).format(new Date());
}

function getGreeting() {
    const hour = Number(
        new Intl.DateTimeFormat('en-US', {
            timeZone: 'Asia/Colombo',
            hour: '2-digit',
            hourCycle: 'h23'
        }).format(new Date())
    );

    if (hour >= 5 && hour < 12) return 'සුභ උදෑසනක් 🌅';
    if (hour >= 12 && hour < 17) return 'සුභ දහවලක් ☀️';
    if (hour >= 17 && hour < 20) return 'සුභ සන්ධ්‍යාවක් 🌇';
    return 'සුභ රාත්‍රියක් 🌙';
}

function formatSize(bytes) {
    return bytes >= 1048576
        ? `${(bytes / 1048576).toFixed(2)} MB`
        : `${(bytes / 1024).toFixed(2)} KB`;
}

function unwrapMessage(message) {
    let current = message;

    while (current) {
        const next =
            current.ephemeralMessage?.message ||
            current.viewOnceMessage?.message ||
            current.viewOnceMessageV2?.message ||
            current.documentWithCaptionMessage?.message;

        if (!next) break;
        current = next;
    }

    return current;
}

function getMedia(message) {
    const data = unwrapMessage(message);
    if (!data) return null;

    const types = [
        ['imageMessage', 'image'],
        ['videoMessage', 'video'],
        ['audioMessage', 'audio'],
        ['documentMessage', 'document'],
        ['stickerMessage', 'sticker']
    ];

    for (const [key, type] of types) {
        if (data[key]) {
            return { media: data[key], type };
        }
    }

    return null;
}

function getFileName(media, type, mime) {
    let name = String(media.fileName || 'NEXA_FILE')
        .replace(/[\\/:*?"<>|\r\n]/g, '_');

    if (/\.[a-zA-Z0-9]+$/.test(name)) return name;

    const extensions = {
        'image/jpeg': '.jpg',
        'image/png': '.png',
        'image/webp': '.webp',
        'video/mp4': '.mp4',
        'audio/mpeg': '.mp3',
        'audio/ogg': '.ogg',
        'application/pdf': '.pdf',
        'application/zip': '.zip'
    };

    return name + (
        extensions[mime] ||
        (type === 'sticker' ? '.webp' : '.bin')
    );
}

function validUrl(value) {
    try {
        const url = new URL(value);
        return ['https:', 'http:'].includes(url.protocol)
            ? url.toString()
            : null;
    } catch {
        return null;
    }
}

async function request(url, options) {
    return fetch(url, {
        ...options,
        signal: AbortSignal.timeout(UPLOAD_TIMEOUT)
    });
}

// ==========================================
//              UPLOAD SERVERS
// ==========================================

async function uploadCatbox(buffer, name, mime) {
    const form = new FormData();
    form.append('reqtype', 'fileupload');
    form.append(
        'fileToUpload',
        new Blob([buffer], { type: mime }),
        name
    );

    const res = await request(
        'https://catbox.moe/user/api.php',
        { method: 'POST', body: form }
    );

    if (!res.ok) throw new Error('Catbox HTTP error');

    const url = validUrl((await res.text()).trim());

    if (!url || !new URL(url).hostname.endsWith('catbox.moe')) {
        throw new Error('Invalid Catbox URL');
    }

    return url;
}

async function uploadLitterbox(buffer, name, mime) {
    const form = new FormData();
    form.append('reqtype', 'fileupload');
    form.append('time', '72h');
    form.append(
        'fileToUpload',
        new Blob([buffer], { type: mime }),
        name
    );

    const res = await request(
        'https://litterbox.catbox.moe/resources/internals/api.php',
        { method: 'POST', body: form }
    );

    if (!res.ok) throw new Error('Litterbox HTTP error');

    const url = validUrl((await res.text()).trim());

    if (!url || !new URL(url).hostname.endsWith('catbox.moe')) {
        throw new Error('Invalid Litterbox URL');
    }

    return url;
}

async function uploadTmpfiles(buffer, name, mime) {
    const form = new FormData();
    form.append(
        'file',
        new Blob([buffer], { type: mime }),
        name
    );

    const res = await request(
        'https://tmpfiles.org/api/v1/upload',
        { method: 'POST', body: form }
    );

    if (!res.ok) throw new Error('TmpFiles HTTP error');

    const json = await res.json();

    if (json?.status !== 'success' || !json.data?.url) {
        throw new Error('Invalid TmpFiles response');
    }

    const parsed = new URL(json.data.url);

    if (parsed.hostname !== 'tmpfiles.org') {
        throw new Error('Invalid TmpFiles host');
    }

    parsed.pathname = '/dl/' + parsed.pathname.replace(/^\/+/, '');

    return parsed.toString();
}

// ==========================================
//              CATBOX COMMAND
// ==========================================

cmd({
    pattern: 'catbox',
    alias: ['tourl', 'url', 'upload'],
    desc: 'NEXA BOT Premium Media Uploader',
    category: 'convert',
    react: '🐱',
    filename: __filename
},

async (conn, mek, m, { from, sender, reply }) => {

    try {
        const message = mek.message || {};

        const context = Object.values(message)
            .find(item => item?.contextInfo)?.contextInfo;

        const quotedMessage = context?.quotedMessage;

        const target =
            (quotedMessage && getMedia(quotedMessage)) ||
            getMedia(message);

        if (!target) {
            return reply(
                `╭━━〔 🐱 NEXA BOT UPLOADER 〕━━╮\n\n` +
                `⚠️ *MEDIA NOT FOUND!*\n\n` +
                `*Image / Video / Audio / Document / Sticker එකකට Reply කරලා පහත command එක යවන්න.*\n\n` +
                `✦ ${PREFIX}catbox\n\n` +
                `╰━━━━━━━━━━━━━━━━━━━━╯`
            );
        }

        const { media, type } = target;
        const mime = media.mimetype || 'application/octet-stream';
        const fileName = getFileName(media, type, mime);
        const maxBytes = MAX_FILE_SIZE_MB * 1024 * 1024;

        if (Number(media.fileLength || 0) > maxBytes) {
            return reply(
                `❌ *FILE SIZE EXCEEDED!*\n\nMaximum: ${MAX_FILE_SIZE_MB} MB`
            );
        }

        await conn.sendMessage(from, {
            react: { text: '⏳', key: mek.key }
        });

        const number = sender?.split('@')[0] || 'User';

        const progress = await conn.sendMessage(
            from,
            {
                text:
                    `╭━━〔 ♆ NEXA BOT  ♆ 〕━━╮\n\n` +
                    `👋 ${getGreeting()}\n\n` +
                    `👤 USER : @${number}\n` +
                    `🐱 SERVICE : CATBOX UPLOADER\n` +
                    `📁 FILE : ${fileName}\n` +
                    `🕒 TIME : ${getSriLankaTime()}\n\n` +
                    `⏳ *Downloading media...*\n\n` +
                    `> POWERED BY ${DEVELOPER}`
                ,
                contextInfo: {
                    mentionedJid: sender ? [sender] : []
                }
            },
            { quoted: mek }
        );

        // Download media
        const stream = await downloadContentFromMessage(
            media,
            type
        );

        const chunks = [];
        let total = 0;

        for await (const chunk of stream) {
            total += chunk.length;

            if (total > maxBytes) {
                throw new Error(`Maximum file size is ${MAX_FILE_SIZE_MB} MB`);
            }

            chunks.push(chunk);
        }

        const buffer = Buffer.concat(chunks);

        if (!buffer.length) {
            throw new Error('Empty media file');
        }

        // Upload fallback system
        const providers = [
            { name: 'Catbox.moe', fn: uploadCatbox },
            { name: 'Litterbox 72H', fn: uploadLitterbox },
            { name: 'TmpFiles.org', fn: uploadTmpfiles }
        ];

        let uploadedUrl = null;
        let providerName = '';

        await conn.sendMessage(from, {
            text:
                `📤 *UPLOADING FILE...*\n\n` +
                `📊 SIZE : ${formatSize(buffer.length)}\n` +
                `🔄 SERVERS : 3 AVAILABLE`
        }, { quoted: mek });

        for (const provider of providers) {
            try {
                uploadedUrl = await provider.fn(
                    buffer,
                    fileName,
                    mime
                );

                providerName = provider.name;
                break;

            } catch (error) {
                console.error(
                    `[NEXA BOT CATBOX] ${provider.name}:`,
                    error.message
                );
            }
        }

        if (!uploadedUrl) {
            throw new Error('All upload servers failed');
        }

        // Final result
        const caption =
            `╭━━〔 ♆ NEXA BOT ♆ 〕━━╮\n\n` +
            `✅ *UPLOAD SUCCESSFUL!*\n\n` +
            `👤 USER : @${number}\n` +
            `🐱 SERVICE : CATBOX SYSTEM\n\n` +
            `📁 FILE NAME : ${fileName}\n` +
            `📊 FILE SIZE : ${formatSize(buffer.length)}\n` +
            `🏷️ MIME TYPE : ${mime}\n` +
            `🌐 PROVIDER : ${providerName}\n\n` +
            `🔗 *DIRECT DOWNLOAD URL*\n` +
            `${uploadedUrl}\n\n` +
            `🕒 TIME : ${getSriLankaTime()}\n\n` +
            `╰━━━━━━━━━━━━━━━━━━━━╯\n\n` +
            `> ⚡ POWERED BY ${DEVELOPER}\n` +
            `> 💎 ${BOT_NAME}`;

        await conn.sendMessage(
    from,
    {
        text: caption,
        contextInfo: {
            mentionedJid: sender ? [sender] : []
        }
    },
    { quoted: mek }
);

        await conn.sendMessage(from, {
            react: { text: '✅', key: mek.key }
        });

    } catch (error) {
        console.error('[NEXA BOT CATBOX ERROR]', error);

        await reply(
            `╭━━〔 ❌ NEXA BOT UPLOADER 〕━━╮\n\n` +
            `*UPLOAD FAILED!*\n\n` +
            `⚠️ ${error.message}\n\n` +
            `🕒 ${getSriLankaTime()}\n\n` +
            `> POWERED BY ${DEVELOPER}`
        );

        await conn.sendMessage(from, {
            react: { text: '❌', key: mek.key }
        });
    }
});
