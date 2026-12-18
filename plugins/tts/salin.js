import fs from 'fs'
import path from 'path'
import { execFile } from 'child_process'
import { promisify } from 'util'

const execFileAsync = promisify(execFile)

let handler = async (m, { conn, isOwner }) => {
    if (!isOwner) return

    const q = m.quoted
    if (!q) return m.reply('Reply audio dulu.')

    const mime = q.mimetype || q.msg?.mimetype || ''
    if (!mime.includes('audio')) {
        return m.reply('Itu bukan audio.')
    }

    const dir = './tmp'
    const id = `${Date.now()}`
    const input = path.join(dir, `${id}_input`)
    const output = path.join(dir, `${id}.ogg`)

    try {
        fs.mkdirSync(dir, { recursive: true })

        const media = await q.download()
        if (!media?.length) return m.reply('Gagal mengunduh audio.')

        fs.writeFileSync(input, media)

        await execFileAsync('ffmpeg', [
            '-y',
            '-i', input,
            '-vn',
            '-c:a', 'libopus',
            '-b:a', '64k',
            '-vbr', 'on',
            '-application', 'voip',
            output
        ])

        const audio = fs.readFileSync(output)

        await conn.sendMessage(
            m.chat,
            {
                audio,
                mimetype: 'audio/ogg; codecs=opus',
                ptt: true
            },
            { quoted: m }
        )
    } catch (e) {
        console.error('SALIN ERROR:', e)
        await m.reply('Gagal mengubah audio. Pastikan FFmpeg sudah terpasang.')
    } finally {
        for (const file of [input, output]) {
            try {
                fs.unlinkSync(file)
            } catch {}
        }
    }
}

handler.help = ['salin <reply audio>']
handler.tags = ['main', 'audio']
handler.command = ['salin']

export default handler