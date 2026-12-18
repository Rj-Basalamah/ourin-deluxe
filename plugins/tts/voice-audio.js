import fs from 'fs'
import path from 'path'
import os from 'os'
import { execFile } from 'child_process'
import { promisify } from 'util'

const execFileAsync = promisify(execFile)
const FILTERS = {
  bass: ['-af', 'equalizer=f=94:width_type=o:width=2:g=10'],
  blown: ['-af', 'acrusher=bits=8:mix=0.5'],
  deep: ['-af', 'asetrate=32000,aresample=44100'],
  earrape: ['-af', 'volume=6'],
  fast: ['-af', 'atempo=1.63,asetrate=44100'],
  fat: ['-af', 'atempo=1.6,asetrate=22100'],
  nightcore: ['-af', 'atempo=1.06,asetrate=55125,aresample=44100'],
  reverse: ['-af', 'areverse'],
  robot: ['-af', 'afftfilt=real=0:imag=0'],
  slow: ['-af', 'atempo=0.7,asetrate=44100'],
  smooth: ['-af', 'lowpass=f=12000'],
  tupai: ['-af', 'asetrate=65100,aresample=44100'],
  squirrel: ['-af', 'asetrate=65100,aresample=44100'],
  chipmunk: ['-af', 'asetrate=65100,aresample=44100'],
  vibra: ['-af', 'vibrato=f=6']
}
const handler = async (m, { conn, args, usedPrefix, command }) => {
  const q = m.quoted || m
  const mime = q.mimetype || q.msg?.mimetype || ''
  if (!/audio/i.test(mime)) return m.reply(`Balas audio/VN dengan caption ${usedPrefix + command}`)
  const filter = FILTERS[String(command).toLowerCase()]
  if (!filter) return m.reply('Efek tidak dikenali.')
  const audio = await q.download().catch(() => null)
  if (!audio?.length) return m.reply('Gagal mengunduh audio.')
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'ourin-voice-'))
  const input = path.join(dir, 'input.audio')
  const output = path.join(dir, 'output.ogg')
  try {
    await fs.promises.writeFile(input, audio)
    await execFileAsync('ffmpeg', ['-y', '-i', input, ...filter, '-vn', '-c:a', 'libopus', '-b:a', '64k', output])
    const result = await fs.promises.readFile(output)
    await conn.sendMessage(m.chat, { audio: result, mimetype: 'audio/ogg; codecs=opus', ptt: /vn/i.test(args?.[0] || '') }, { quoted: m })
  } catch (e) {
    console.error('[OURIN VOICE EFFECT]', e?.message || e)
    return m.reply('Pemrosesan audio gagal. Pastikan FFmpeg dan encoder libopus tersedia.')
  } finally {
    await fs.promises.rm(dir, { recursive: true, force: true }).catch(() => {})
  }
}
handler.help = Object.keys(FILTERS).map(v => `${v} [vn]`)
handler.tags = ['voice', 'audio']
handler.command = /^(bass|blown|deep|earrape|fast|fas?t|fat|nightcore|reverse|robot|slow|smooth|tupai|squirrel|chipmunk|vibra)$/i
export default handler
