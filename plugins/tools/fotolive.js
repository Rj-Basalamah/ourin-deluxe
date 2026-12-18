import fs from 'fs';
import os from 'os';
import flPath from 'path';
import ffFotoLive from 'fluent-ffmpeg';
import { downloadContentFromMessage, prepareWAMessageMedia, generateWAMessageFromContent } from 'ourin';

const pluginConfig = {
    name: 'fotolive',
    alias: ['livephoto', 'livepic'],
    category: 'tools',
    description: 'Mengubah video menjadi Live Photo WhatsApp',
    usage: 'Balas/reply video dengan command .fotolive',
    example: '.fotolive',
    isOwner: false,
    isPremium: false,
    isGroup: false,
    isPrivate: false,
    cooldown: 5,
    energi: 1,
    isEnabled: true
};

async function handler(m, { sock }) {
    const flTmpVideo = flPath.join(os.tmpdir(), `lv_video_${Date.now()}.mp4`);
    const flTmpThumb = flPath.join(os.tmpdir(), `lv_thumb_${Date.now()}.jpg`);

    try {
        const q = m.quoted ? m.quoted : m;
        const mime = (q.msg || q).mimetype || q.mimetype || '';

        if (!mime.includes('video')) {
            return await m.reply('Balas/reply video yang valid untuk dijadikan Live Photo ya kak~');
        }

        let flVideoBuffer;
        
        if (typeof q.download === 'function') {
            flVideoBuffer = await q.download();
        } else {
            const flVideoMsgObj = q.msg || q; 
            
            if (!flVideoMsgObj || (!flVideoMsgObj.mediaKey && !flVideoMsgObj.url)) {
                return await m.reply('Media key tidak ditemukan, pastikan reply video yang valid ya kak~');
            }

            const flStream = await downloadContentFromMessage(flVideoMsgObj, 'video');
            let chunks = [];
            for await (const chunk of flStream) {
                chunks.push(chunk);
            }
            flVideoBuffer = Buffer.concat(chunks);
        }

        if (!flVideoBuffer || flVideoBuffer.length === 0) {
            return await m.reply('Gagal mendownload video kak~');
        }

        fs.writeFileSync(flTmpVideo, flVideoBuffer);

        await new Promise((resolve, reject) => {
            ffFotoLive(flTmpVideo)
                .outputOptions(['-vframes 1', '-q:v 2'])
                .output(flTmpThumb)
                .on('end', resolve)
                .on('error', reject)
                .run();
        });

        const flThumbBuffer = fs.readFileSync(flTmpThumb);
        
        const flImageMedia = await prepareWAMessageMedia(
            { image: flThumbBuffer },
            { upload: sock.waUploadToServer }
        );
        const flVideoMedia = await prepareWAMessageMedia(
            { video: flVideoBuffer },
            { upload: sock.waUploadToServer }
        );

        const flPhotoMsg = generateWAMessageFromContent(
            m.chat,
            {
                imageMessage: {
                    ...flImageMedia.imageMessage,
                    contextInfo: { pairedMediaType: 5, statusSourceType: 0 }
                }
            },
            { quoted: m }
        );
        
        await sock.relayMessage(m.chat, flPhotoMsg.message, { messageId: flPhotoMsg.key.id });

        await sock.relayMessage(
            m.chat,
            {
                videoMessage: {
                    ...flVideoMedia.videoMessage,
                    contextInfo: { pairedMediaType: 6, statusSourceType: 0 }
                },
                messageContextInfo: {
                    messageAssociation: { associationType: 12, parentMessageKey: flPhotoMsg.key }
                }
            },
            {}
        );

        await sock.sendMessage(m.chat, { react: { text: '✅', key: m.key } });

    } catch (error) {
        console.error('Fotolive Plugin Error:', error);
        await sock.sendMessage(m.chat, { react: { text: '❌', key: m.key } });
        await m.reply('❌ *GAGAL*\n\n> ' + error.message);
    } finally {
        try { if (fs.existsSync(flTmpVideo)) fs.unlinkSync(flTmpVideo); } catch (_) {}
        try { if (fs.existsSync(flTmpThumb)) fs.unlinkSync(flTmpThumb); } catch (_) {}
    }
}

export { pluginConfig as config, handler };