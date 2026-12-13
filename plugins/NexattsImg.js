'use strict';

const config = require('../config');
const { cmd } = require('./NexaCard');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

// ==========================================
//            NEXA BOT TEXT TO SPEECH
//   API: https://api-nomo.zone.id/api/tts
// ==========================================

const API = 'https://api-nomo.zone.id/api/tts';

const MAX_CHARS = 300;      // උපරිම අකුරු ගණන
const TIMEOUT = 45000;      // ms
const PTT = true;           // true = voice note එකක් විදියට | false = audio file එකක් විදියට
const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';
const CONVERT_TIMEOUT = 30000; // ms

const fetchFn = typeof fetch === 'function' ? fetch : require('node-fetch');

// ==========================================
//          REPLY කරපු text එක ගන්නවා
// ==========================================

function getQuotedText(mek) {
    const ctx = mek?.message?.extendedTextMessage?.contextInfo;
    const quoted = ctx?.quotedMessage;
    if (!quoted) return '';

    return (
        quoted.conversation ||
        quoted.extendedTextMessage?.text ||
        quoted.imageMessage?.caption ||
        quoted.videoMessage?.caption ||
        ''
    ).trim();
}

// ==========================================
//             GENERATE VOICE
// ==========================================

async function generateVoice(text) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT);

    try {
        const res = await fetchFn(`${API}?text=${encodeURIComponent(text)}`, {
            signal: ctrl.signal,
            headers: { 'User-Agent': 'Mozilla/5.0' }
        });

        if (!res.ok) throw new Error(`API error (${res.status})`);

        const type = res.headers.get('content-type') || '';
        const buffer = Buffer.from(await res.arrayBuffer());

        if (!buffer.length) throw new Error('හිස් audio එකක් ලැබුණා');

        // Audio නෙවෙයි නම් (error JSON වගේ) message එක ගන්නවා
        if (!/audio|mpeg|octet-stream/i.test(type)) {
            let msg = '';
            try {
                const j = JSON.parse(buffer.toString());
                msg = j.message || j.error || '';
            } catch { /* not json */ }
            throw new Error(msg || 'API එක audio එකක් දුන්නේ නැහැ');
        }

        return buffer;

    } catch (e) {
        if (e.name === 'AbortError') throw new Error('API එක respond කළේ නැහැ (timeout)');
        throw e;
    } finally {
        clearTimeout(timer);
    }
}

// ==========================================
//        AUDIO FORMAT + VOICE NOTE CONVERT
// ==========================================

// Content-Type එක විශ්වාස නොකර, ෆයිල් එකේ ඇත්ත format එක හඳුනාගන්නවා
function detectAudio(buf) {
    const head = buf.subarray(0, 16);
    const ascii = (a, b) => head.subarray(a, b).toString('latin1');

    if (ascii(0, 4) === 'OggS') return { ext: 'ogg', mime: 'audio/ogg; codecs=opus', opus: buf.subarray(0, 128).includes('OpusHead') };
    if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WAVE') return { ext: 'wav', mime: 'audio/wav' };
    if (ascii(0, 3) === 'ID3' || (head[0] === 0xFF && (head[1] & 0xE0) === 0xE0)) return { ext: 'mp3', mime: 'audio/mpeg' };
    if (ascii(4, 8) === 'ftyp') return { ext: 'm4a', mime: 'audio/mp4' };
    if (ascii(0, 4) === 'fLaC') return { ext: 'flac', mime: 'audio/flac' };

    return { ext: 'bin', mime: 'audio/mpeg' };
}

function runFfmpeg(args) {
    return new Promise((resolve, reject) => {
        let err = '';
        const p = spawn(FFMPEG, args, { stdio: ['ignore', 'ignore', 'pipe'] });

        const timer = setTimeout(() => {
            p.kill('SIGKILL');
            reject(new Error('ffmpeg timeout'));
        }, CONVERT_TIMEOUT);

        p.stderr.on('data', d => {
            err += d.toString();
            if (err.length > 4000) err = err.slice(-4000);
        });

        p.on('error', e => {
            clearTimeout(timer);
            reject(e.code === 'ENOENT' ? new Error('ffmpeg install කරලා නැහැ') : e);
        });

        p.on('close', code => {
            clearTimeout(timer);
            if (code === 0) return resolve();
            const last = err.split('\n').map(s => s.trim()).filter(Boolean).pop() || `exit ${code}`;
            reject(new Error('ffmpeg error: ' + last));
        });
    });
}

// WhatsApp voice note (ptt) වලට ඕනේ ogg/opus. ඒකට convert කරනවා.
async function toVoiceNote(buffer, info) {
    if (info.ext === 'ogg' && info.opus) return buffer; // දැනටමත් ogg/opus

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexa-tts-'));
    const input = path.join(dir, `in.${info.ext}`);
    const output = path.join(dir, 'out.ogg');

    try {
        fs.writeFileSync(input, buffer);

        await runFfmpeg([
            '-y', '-loglevel', 'error',
            '-i', input,
            '-vn', '-ac', '1', '-ar', '48000',
            '-c:a', 'libopus', '-b:a', '32k', '-application', 'voip',
            output
        ]);

        const out = fs.readFileSync(output);
        if (!out.length) throw new Error('convert කරපු audio එක හිස්');
        return out;

    } finally {
        try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* ignore */ }
    }
}

// ==========================================
//               TTS COMMAND
// ==========================================

cmd({
    pattern: 'tts',
    alias: ['say', 'speak', 'voice'],
    desc: 'Text to speech - text එක voice note එකක් කරනවා',
    category: 'convert',
    react: '🎙️',
    filename: __filename

}, async (conn, mek, m, { from, q, reply }) => {

    let loading = null;

    try {

        // TEXT: command එක ළඟ ලියපු එක, නැත්නම් reply කරපු message එක
        const text = ((q || '').trim() || getQuotedText(mek)).trim();

        if (!text) {
            return reply(
                '📖 *භාවිතා කරන විදිය*\n\n' +
                'Text එකක් voice note එකක් බවට හරවනවා.\n\n' +
                '📌 *උදාහරණ:*\n' +
                `▫️ \`${PREFIX}tts Hello everyone\`\n` +
                `▫️ Message එකකට reply කරලා \`${PREFIX}tts\`\n\n` +
                `🔤 උපරිම අකුරු *${MAX_CHARS}*`
            );
        }

        if (text.length > MAX_CHARS) {
            return reply(
                '⚠️ *Text එක දිග වැඩියි*\n\n' +
                `📏 ඔයාගේ text එක : *${text.length}* අකුරු\n` +
                `✅ උපරිම : *${MAX_CHARS}* අකුරු\n\n` +
                '✂️ පොඩ්ඩක් කෙටි කරලා නැවත උත්සාහ කරන්න.'
            );
        }

        loading = await conn.sendMessage(from, {
            text: '⏳ *Voice එක හදනවා...*\nපොඩ්ඩක් ඉන්න.'
        }, { quoted: mek });

        const audio = await generateVoice(text);
        const info = detectAudio(audio);

        let payload = null;

        // Voice note එකක් විදියට: ogg/opus වලට convert කරලා යවනවා
        if (PTT) {
            try {
                const voice = await toVoiceNote(audio, info);
                payload = { audio: voice, mimetype: 'audio/ogg; codecs=opus', ptt: true };
            } catch (e) {
                console.log('[NEXA BOT TTS] voice note convert අසාර්ථකයි, audio file එකක් විදියට යවනවා:', e.message);
            }
        }

        // Convert කරන්න බැරි වුණොත් (ffmpeg නැත්නම් වගේ) සාමාන්‍ය audio file එකක් විදියට
        if (!payload) {
            payload = { audio, mimetype: info.mime, ptt: false };
        }

        await conn.sendMessage(from, payload, { quoted: mek });

        // Loading message එක අයින් කරනවා
        try {
            if (loading?.key) await conn.sendMessage(from, { delete: loading.key });
        } catch { /* ignore */ }

    } catch (error) {

        console.error('[NEXA BOT TTS ERROR]', error);

        try {
            if (loading?.key) await conn.sendMessage(from, { delete: loading.key });
        } catch { /* ignore */ }

        return reply(
            '❌ *TTS අසාර්ථකයි*\n\n' +
            '🔄 නැවත උත්සාහ කරන්න.\n\n' +
            '🛠️ *Reason:* ' + (error.message || 'Unknown error')
        );
    }
});
