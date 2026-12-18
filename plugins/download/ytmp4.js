// ytmp4.js — YouTube Downloader bawaan Ourin (multi-engine anti-gagal)
// ---------------------------------------------------------------------------
// Port dari rantai vanxone ke format bawaan Ourin, dgn engine native Ourin.
// Mendukung perintah .ytmp4, .ytv, .ytvideo, .ytdl, .youtube, .yt, .ytmp3, .ytaudio
// File diunduh STREAM ke tmp/ytmp4/<sesi>/ + divalidasi SEBELUM dikirim.
// Kirim via { url: path } -> nol salinan RAM.
// ---------------------------------------------------------------------------
import axios from 'axios'
import fs from 'fs'
import path from 'path'
import { exec, execFile } from 'child_process'
import { promisify } from 'util'
import yts from 'yt-search'
import ssyoutube from '../../src/scraper/yt.js'

const run = promisify(exec)

const MAX_VIDEO = 1024 * 1024 * 1024 // 1 GB
const MAX_AUDIO = 100 * 1024 * 1024  // 100 MB
const MIN_VIDEO = 100 * 1024         // 100 KB
const MIN_AUDIO = 30 * 1024          // 30 KB

const pluginConfig = {
    name: 'ytmp4',
    alias: ['ytv', 'ytvideo', 'ytdl', 'youtube', 'yt', 'ytmp3', 'ytaudio', 'youtubemp4', 'youtubemp3'],
    category: 'download',
    description: 'Download video/audio YouTube (link atau judul) — 6 engine otomatis (utama: api-cloud), file divalidasi sebelum dikirim',
    usage: '.ytmp4 <link/judul> [720|1080|hd] atau .ytmp3 <link/judul>',
    example: '.ytmp4 https://youtu.be/xxxxxx',
    isOwner: false,
    isPremium: false,
    isGroup: false,
    isPrivate: false,
    cooldown: 5,
    energi: 2,
    isEnabled: true,
}

// ---------- helper umum ----------

function extractId(url) {
    return String(url || '').match(
        /(?:youtube\.com\/(?:shorts\/|(?:v|e(?:mbed)?)\/|live\/|.*[?&]v=)|youtu\.be\/)([^"&?/\s]{11})/
    )?.[1] || null
}

function fmtSize(bytes) {
    if (!bytes) return '?'
    const sizes = ['B', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(1024))
    return `${parseFloat((bytes / 1024 ** i).toFixed(2))} ${sizes[i]}`
}

async function unduhKeFile(urlDl, dest, { min = MIN_VIDEO, max = MAX_VIDEO, timeout = 120000, headers = {} } = {}) {
    const res = await axios.get(urlDl, {
        responseType: 'stream',
        timeout,
        maxContentLength: max,
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', ...headers },
        validateStatus: () => true,
    })
    if (res.status !== 200) throw new Error(`HTTP ${res.status}`)
    const ct = String(res.headers['content-type'] || '')
    if (/text\/html|application\/json/i.test(ct) && !/octet-stream|video|audio|mpeg/i.test(ct)) {
        res.data.destroy()
        throw new Error(`balasan bukan media (${ct})`)
    }
    await new Promise((resolve, reject) => {
        const w = fs.createWriteStream(dest)
        res.data.on('error', reject)
        w.on('error', reject)
        w.on('finish', resolve)
        res.data.pipe(w)
    })
    const st = fs.statSync(dest)
    if (st.size < min) throw new Error(`file terlalu kecil (${st.size} B)`)
    const head = Buffer.alloc(2)
    const fd = fs.openSync(dest, 'r')
    fs.readSync(fd, head, 0, 2, 0)
    fs.closeSync(fd)
    if (head[0] === 0x7b || head[0] === 0x3c) throw new Error('isi file JSON/HTML, bukan media')
    return st.size
}

async function ffmpegMerge(vFile, aFile, outFile) {
    await run(`ffmpeg -y -v error -i "${vFile}" -i "${aFile}" -c copy -movflags +faststart "${outFile}"`, { timeout: 300000 })
    if (!fs.existsSync(outFile) || fs.statSync(outFile).size < MIN_VIDEO) throw new Error('hasil merge tidak wajar')
}

// ---------- probe & perapian hasil ----------

let _ffprobeOk = null
async function ffprobeTersedia() {
    if (_ffprobeOk !== null) return _ffprobeOk
    try { await run('command -v ffprobe'); _ffprobeOk = true } catch { _ffprobeOk = false }
    return _ffprobeOk
}

async function probeVideo(file) {
    if (!(await ffprobeTersedia())) return null
    try {
        const { stdout } = await run(
            `ffprobe -v error -show_entries stream=codec_type,codec_name -of json "${file}"`
        )
        const j = JSON.parse(stdout)
        const streams = j.streams || []
        return {
            hasAudio: streams.some((s) => s.codec_type === 'audio'),
            vCodec: String(streams.find((s) => s.codec_type === 'video')?.codec_name || '').toLowerCase(),
        }
    } catch {
        return null
    }
}

async function rapikanVideo(file, sessionDir, ambilAudio) {
    const p = await probeVideo(file)
    if (!p) return file

    let hasil = file
    if (!p.hasAudio && ambilAudio) {
        const audioUrl = await ambilAudio()
        if (audioUrl) {
            try {
                const aFile = path.join(sessionDir, 'audio_tambahan.m4a')
                await unduhKeFile(audioUrl, aFile, { min: MIN_AUDIO, max: MAX_AUDIO })
                const merged = path.join(sessionDir, 'video_merged.mp4')
                await ffmpegMerge(hasil, aFile, merged)
                try { if (hasil !== file) fs.unlinkSync(hasil) } catch {}
                hasil = merged
            } catch {
                throw new Error('video tanpa audio dan merge gagal')
            }
        } else {
            throw new Error('video tanpa audio (audio stream tidak tersedia)')
        }
    }

    const p2 = hasil === file ? p : await probeVideo(hasil)
    if (p2 && /^(vp9|av1|hevc|h265)/.test(p2.vCodec)) {
        const fixed = path.join(sessionDir, 'video_h264.mp4')
        try {
            await run(
                `ffmpeg -y -v error -i "${hasil}" -c:v libx264 -preset fast -crf 20 -pix_fmt yuv420p -c:a copy -movflags +faststart "${fixed}"`,
                { timeout: 300000 }
            )
            if (fs.existsSync(fixed) && fs.statSync(fixed).size > MIN_VIDEO) {
                try { if (hasil !== file) fs.unlinkSync(hasil) } catch {}
                hasil = fixed
            }
        } catch {}
    }
    return hasil
}

// ---------- engine 0: api-cloud (utama) ----------
// Docs/tes 17 Des 2026:
//   /downloader/ytmp4?url=&quality=  -> result.downloadUrl "/downloader/ytmp4?url=ID&quality=720p&dl=1" (relatif)
//   /downloader/ytmp3?url=           -> result.mp3Url (relatif, dl=1) + result.downloadUrl (link luar)
// Domain api-cloud memblokir TLS Node lewat Cloudflare -> pakai binary curl, axios sebagai cadangan.

const API_CLOUD = 'https://api-cloud.my.id'
const API_CLOUD_KEY = 'cloud_72c4be65d96071917914ee4ce1bb045b' // apikey api-cloud (enterprise)
const UA_CURL = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const BATAS_KIRIM_VIDEO = 95 * 1024 * 1024 // di atas ini coba kualitas lebih rendah

function curlJalan(args, timeoutMs, maxMb = 20) {
    return new Promise((resolve, reject) => {
        try {
            execFile('curl', args, { timeout: timeoutMs, maxBuffer: maxMb * 1024 * 1024, encoding: 'buffer' }, (err, stdout, stderr) => {
                if (err && stdout && stdout.length && err.code !== 'ENOENT' && !err.killed) return resolve(Buffer.from(stdout))
                if (err) {
                    if (err.code === 'ENOENT') return reject(new Error('curl tidak terpasang'))
                    if (err.killed) return reject(new Error('curl timeout'))
                    return reject(new Error(String(stderr || '').trim().split('\n')[0] || `curl exit ${err.code}`))
                }
                resolve(Buffer.from(stdout))
            })
        } catch (e) { reject(e) }
    })
}

function urlApiCloud(u) {
    const full = /^https?:\/\//i.test(u) ? u : API_CLOUD + (u.startsWith('/') ? '' : '/') + u
    if (!full.startsWith(API_CLOUD) || /[?&]apikey=/.test(full) || !API_CLOUD_KEY) return full
    return full + (full.includes('?') ? '&' : '?') + 'apikey=' + encodeURIComponent(API_CLOUD_KEY)
}

async function apiCloudJson(pathApi, params, timeoutMs = 90000) {
    const qs = new URLSearchParams({ ...params }).toString()
    const url = urlApiCloud(`${pathApi}?${qs}`)
    const parse = (buf) => { try { return JSON.parse(buf.toString('utf8').trim()) } catch { return null } }
    let data = null
    let errCurl = ''
    try {
        data = parse(await curlJalan(['-sS', '-L', '-m', String(Math.ceil(timeoutMs / 1000)), '-A', UA_CURL, url], timeoutMs + 5000))
        if (!data) errCurl = 'respons bukan JSON'
    } catch (e) { errCurl = e.message }
    if (!data) {
        try {
            const res = await axios.get(url, { timeout: timeoutMs, responseType: 'text', transformResponse: (r) => r, headers: { 'User-Agent': UA_CURL }, validateStatus: () => true })
            data = parse(Buffer.from(String(res.data)))
        } catch {}
    }
    if (!data) throw new Error(`api-cloud tidak bisa dihubungi (${errCurl || 'respons tidak valid'})`)
    if (data.status !== true) throw new Error(String(data.error || data.message || data.msg || 'status gagal'))
    return data
}

/** Unduh ke file lewat curl (cek HTTP & isi), cadangan unduhKeFile (axios). */
async function unduhCurl(urlDl, dest, { min = MIN_VIDEO, max = MAX_VIDEO, timeout = 600000 } = {}) {
    let alasan = ''
    try {
        try { fs.unlinkSync(dest) } catch {}
        const out = await curlJalan(
            ['-sS', '-L', '-m', String(Math.ceil(timeout / 1000)), '-A', UA_CURL, '--max-filesize', String(max), '-o', dest, '-w', '%{http_code}', urlDl],
            timeout + 10000, 1
        )
        const code = parseInt(out.toString().trim().slice(-3), 10)
        if (code !== 200) throw new Error(`HTTP ${code}`)
        const st = fs.statSync(dest)
        if (st.size < min) throw new Error(`file terlalu kecil (${st.size} B)`)
        const head = Buffer.alloc(2)
        const fd = fs.openSync(dest, 'r')
        fs.readSync(fd, head, 0, 2, 0)
        fs.closeSync(fd)
        if (head[0] === 0x7b || head[0] === 0x3c) throw new Error('isi file JSON/HTML, bukan media')
        return st.size
    } catch (e) {
        alasan = e.message
        try { fs.unlinkSync(dest) } catch {}
    }
    try {
        return await unduhKeFile(urlDl, dest, { min, max, timeout: Math.min(timeout, 300000) })
    } catch (e) {
        throw new Error(`unduh gagal (curl: ${alasan} | axios: ${e.message})`)
    }
}

async function engineApiCloud(videoId, sessionDir, mode, flagQ) {
    const ytUrl = `https://youtu.be/${videoId}`
    if (mode === 'audio') {
        const { result: r = {} } = await apiCloudJson('/downloader/ytmp3', { url: ytUrl })
        const kandidat = [r.mp3Url, r.downloadUrl, r.download].filter(Boolean)
        if (!kandidat.length) throw new Error('tanpa link mp3')
        const outFile = path.join(sessionDir, 'audio.mp3')
        let lastErr = null
        for (const k of kandidat) {
            try {
                const size = await unduhCurl(urlApiCloud(k), outFile, { min: MIN_AUDIO, max: MAX_AUDIO, timeout: 300000 })
                return { file: outFile, title: r.title || '', quality: r.quality || 'mp3', sumber: 'api-cloud', size }
            } catch (e) { lastErr = e }
        }
        throw lastErr || new Error('unduh mp3 gagal')
    }

    const peta = { hd: '1080p', '1080': '1080p', '720': '720p', '480': '480p', '360': '360p' }
    const diminta = peta[flagQ] || ''
    // Kualitas diminta dulu; kalau tidak tersedia, turun bertahap.
    const urutan = [...new Set([diminta, '720p', '480p', '360p'].filter(Boolean))]
    let r = null
    let lastErr = null
    for (const q of urutan) {
        try {
            const data = await apiCloudJson('/downloader/ytmp4', { url: ytUrl, quality: q })
            r = data.result || {}
            // Tanpa permintaan kualitas: kalau terlalu besar, turunkan kualitas.
            if (!diminta && Number(r.size) > BATAS_KIRIM_VIDEO && q !== urutan[urutan.length - 1]) continue
            break
        } catch (e) { lastErr = e; r = null }
    }
    if (!r) throw lastErr || new Error('tanpa hasil')
    const link = r.downloadUrl || r.proxyUrl
    if (!link) throw new Error('tanpa link mp4')
    const outFile = path.join(sessionDir, 'video.mp4')
    const size = await unduhCurl(urlApiCloud(link), outFile, { min: MIN_VIDEO })
    return { file: outFile, title: r.title || '', quality: r.quality || 'mp4', sumber: 'api-cloud', size }
}

// ---------- engine 1: youtubei.js ----------

async function engineYoutubei(videoId, sessionDir, reqHd) {
    const { Innertube } = await import('youtubei.js')
    const yt = await Innertube.create()
    const info = await yt.getInfo(videoId)
    const title = info?.basic_info?.title || ''
    const sd = info?.streaming_data || {}
    const muxed = (sd.formats || []).filter((f) => f.has_video && f.has_audio)
        .sort((a, b) => (b.height || 0) - (a.height || 0))
    const vOnly = (sd.adaptive_formats || []).filter((f) => f.has_video && !f.has_audio)
        .sort((a, b) => (b.height || 0) - (a.height || 0))
    const aOnly = (sd.adaptive_formats || []).filter((f) => f.has_audio && !f.has_video)
        .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))

    const getSrc = async (f) => f.url || (typeof f.decipher === 'function' ? await f.decipher() : null)

    if (reqHd && vOnly.length && aOnly.length) {
        const v = vOnly.find((f) => (f.height || 0) <= 1080) || vOnly[0]
        const a = aOnly.find((f) => /mp4/.test(f.mime_type || '')) || aOnly[0]
        const vSrc = await getSrc(v)
        const aSrc = await getSrc(a)
        if (!vSrc || !aSrc) throw new Error('URL stream tidak tersedia')
        const vFile = path.join(sessionDir, 'hd_v.mp4')
        const aFile = path.join(sessionDir, 'hd_a.m4a')
        const outFile = path.join(sessionDir, 'video_hd.mp4')
        await unduhKeFile(vSrc, vFile, { min: MIN_VIDEO })
        await unduhKeFile(aSrc, aFile, { min: MIN_AUDIO, max: MAX_AUDIO })
        await ffmpegMerge(vFile, aFile, outFile)
        return { file: outFile, title, quality: `${v.quality_label || v.height + 'p'} (merge)`, sumber: 'youtubei.js' }
    }

    if (muxed.length) {
        const f = muxed[0]
        const src = await getSrc(f)
        if (!src) throw new Error('URL stream tidak tersedia')
        const outFile = path.join(sessionDir, 'video.mp4')
        const size = await unduhKeFile(src, outFile, { min: MIN_VIDEO })
        return { file: outFile, title, quality: f.quality_label || 'muxed', sumber: 'youtubei.js', size }
    }

    const reason = info?.playability_status?.reason || 'tidak ada format yang bisa diunduh'
    throw new Error(reason)
}

// ---------- engine 2: btch-downloader ----------

async function engineBtch(videoId, sessionDir, mode, quality) {
    let mod = await import('btch-downloader')
    const btch = mod.youtube ? mod : mod.default
    let hasil = null
    let lastErr = null
    for (let i = 0; i < 2 && !hasil; i++) {
        try { hasil = await btch.youtube(`https://youtu.be/${videoId}`) } catch (e) { lastErr = e }
        if (!hasil || (!hasil.mp4 && !hasil.mp3)) { hasil = null; await new Promise((r) => setTimeout(r, 2000)) }
    }
    if (!hasil) throw new Error(lastErr?.message || 'tanpa hasil')
    if (mode === 'audio') {
        if (!hasil.mp3) throw new Error('tanpa tautan mp3')
        const outFile = path.join(sessionDir, 'audio.mp3')
        const size = await unduhKeFile(hasil.mp3, outFile, { min: MIN_AUDIO, max: MAX_AUDIO })
        return { file: outFile, title: hasil.title || '', quality: 'mp3', sumber: 'btch-downloader', size }
    }
    if (!hasil.mp4) throw new Error('tanpa tautan mp4 (konversi belum siap)')
    const outFile = path.join(sessionDir, 'video.mp4')
    const size = await unduhKeFile(hasil.mp4, outFile, { min: MIN_VIDEO })
    return { file: outFile, title: hasil.title || '', quality: quality || '480p', sumber: 'btch-downloader', size }
}

// ---------- engine 3: ssyoutube ----------

async function engineSsyoutube(url, sessionDir, mode) {
    const result = await ssyoutube.download(url)
    if (result.error) throw new Error(result.error)
    const downloads = result.downloads || []
    if (!downloads.length) throw new Error('tanpa tautan download')
    if (mode === 'audio') {
        const pick = downloads.find((d) => d.audio === true || d.format === 'm4a' || d.format === 'opus')
        if (!pick) throw new Error('tanpa tautan audio')
        const ext = pick.format === 'opus' ? 'opus' : 'm4a'
        const outFile = path.join(sessionDir, `audio.${ext}`)
        const size = await unduhKeFile(pick.url, outFile, { min: MIN_AUDIO, max: MAX_AUDIO })
        return { file: outFile, title: result.meta?.title || '', quality: `${pick.quality} ${pick.format}`, sumber: 'ssyoutube', size }
    }
    const pick = downloads.find((d) => d.format === 'mp4' && d.audio !== false) || downloads.find((d) => d.format === 'mp4')
    if (!pick) throw new Error('tanpa tautan mp4')
    const outFile = path.join(sessionDir, 'video.mp4')
    const size = await unduhKeFile(pick.url, outFile, { min: MIN_VIDEO })
    return { file: outFile, title: result.meta?.title || '', quality: pick.quality || 'mp4', sumber: 'ssyoutube', size }
}

// ---------- engine 4: izuka ----------

async function engineIzuka(url, sessionDir, mode, quality) {
    if (mode === 'audio') {
        const { data } = await axios.get(
            `https://my.izuka-api.xyz/api/downloader/ytmp3?url=${encodeURIComponent(url)}`,
            { timeout: 30000 }
        )
        const dl = data?.result?.download_url
        if (!dl) throw new Error('tanpa download_url')
        const outFile = path.join(sessionDir, 'audio.mp3')
        const size = await unduhKeFile(dl, outFile, { min: MIN_AUDIO, max: MAX_AUDIO })
        return { file: outFile, title: data?.result?.title || '', quality: 'mp3', sumber: 'izuka', size }
    }
    const { data } = await axios.get(
        `https://my.izuka-api.xyz/api/downloader/ytmp4?url=${encodeURIComponent(url)}`,
        { timeout: 30000 }
    )
    const medias = data?.result?.data?.medias || data?.result?.medias || data?.result || data?.medias || []
    const wantQ = parseInt(String(quality || '').replace(/\D/g, ''), 10) || 0
    const listMedias = Array.isArray(medias) ? medias : (medias.medias || Object.values(medias))
    const rawList = Array.isArray(listMedias) ? listMedias : []
    const videos = rawList
        .filter((m) => m && m.url && !m.locked && /\.mp4\]/i.test(m.format || ''))
        .sort((a, b) => (parseInt(b.quality || b.resolution || 0, 10) || 0) - (parseInt(a.quality || a.resolution || 0, 10) || 0))
    const finalVideos = videos.length ? videos : rawList.filter((m) => m && m.url && !m.locked)
    if (!finalVideos.length) throw new Error('tanpa mp4 terbuka (semua locked / kualitas terlalu tinggi)')
    const targetVideo = finalVideos[0]
    const outFile = path.join(sessionDir, 'video.mp4')
    const size = await unduhKeFile(targetVideo.url, outFile, { min: MIN_VIDEO })
    const file = await rapikanVideo(outFile, sessionDir, async () => {
        const m4a = rawList.find((m) => m && m.url && !m.locked && /\.m4a\]/i.test(m.format || ''))
        return m4a?.url || null
    })
    return {
        file,
        title: data?.result?.data?.title || data?.result?.title || '',
        quality: targetVideo.quality || 'mp4',
        sumber: 'izuka',
        size: fs.existsSync(file) ? fs.statSync(file).size : size,
    }
}

// ---------- engine 5: ymcdn ----------

async function engineYmcdn(videoId, sessionDir, mode) {
    const client = axios.create({
        timeout: 60000,
        headers: {
            'User-Agent': 'Mozilla/5.0 (Linux; Android 16; NX729J) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.7271.123 Mobile Safari/537.36',
            Referer: 'https://id.ytmp3.mobi/',
        },
        validateStatus: () => true,
    })
    const { data: init } = await client.get('https://d.ymcdn.org/api/v1/init', { params: { p: 'y', 23: '1llum1n471', _: Math.random() } })
    if (!init?.convertURL) throw new Error('init gagal')
    const { data: convert } = await client.get(init.convertURL, { params: { v: videoId, f: mode === 'audio' ? 'mp3' : 'mp4', _: Math.random() } })
    if (!convert?.progressURL || !convert?.downloadURL) throw new Error('data konversi tidak lengkap')
    let progress = 0
    let title = convert.title || ''
    for (let i = 0; i < 20 && progress < 3; i++) {
        const { data: p } = await client.get(convert.progressURL)
        if ((p?.error || 0) > 0) throw new Error(`server error: ${p.error}`)
        progress = Number(p?.progress || 0)
        title = p?.title || title
        if (progress < 3) await new Promise((r) => setTimeout(r, 250))
    }
    if (progress < 3) throw new Error('konversi timeout')
    const isAudio = mode === 'audio'
    const outFile = path.join(sessionDir, isAudio ? 'audio.mp3' : 'video.mp4')
    const size = await unduhKeFile(convert.downloadURL, outFile, {
        min: isAudio ? MIN_AUDIO : MIN_VIDEO,
        max: isAudio ? MAX_AUDIO : MAX_VIDEO,
    })
    return { file: outFile, title, quality: isAudio ? 'mp3' : 'mp4', sumber: 'ymcdn', size }
}

// ---------- handler ----------

async function handler(m, { sock, text, command, prefix }) {
    const reply = (t) => (typeof m.reply === 'function' ? m.reply(t) : sock.sendMessage(m.chat, { text: t }, { quoted: m }))
    const react = (e) => (typeof m.react === 'function' ? m.react(e).catch(() => {}) : Promise.resolve())
    const mode = /mp3|audio|musik/i.test(command || '') ? 'audio' : 'video'

    const quoted = m.quoted || {}
    const qtext = quoted.conversation || quoted.text || quoted.extendedTextMessage?.text || ''
    const input = String(text || qtext || '').trim()
    if (!input) {
        return reply(
            `*YOUTUBE ${mode === 'audio' ? 'MP3' : 'MP4'}*\n\n` +
            `Contoh:\n\`${prefix || '.'}${command} https://youtu.be/xxxx\`\n` +
            `\`${prefix || '.'}${command} honeystars\` (cari pakai judul)\n` +
            (mode === 'video' ? `Tambah kata \`720\`/\`1080\`/\`hd\` untuk kualitas tinggi.\n` : '') +
            `\n⚙️ 6 engine otomatis: api-cloud → ssyoutube → izuka → btch → ymcdn → youtubei`
        )
    }

    await react('⏳')

    const sessionDir = path.resolve('.', 'tmp', 'ytmp4', `${Date.now()}_${process.pid}_${Math.random().toString(36).slice(2, 8)}`)
    fs.mkdirSync(sessionDir, { recursive: true })

    try {
        const flagQ = String(input.match(/(1080|720|480|360|hd)\b/i)?.[1] || '').toLowerCase()
        const urlLangsung = input.match(/https?:\/\/[^\s]+/)?.[0]

        let url = urlLangsung || ''
        let catatanCari = ''
        if (!url || !extractId(url)) {
            const kunci = (urlLangsung ? input.replace(urlLangsung, ' ') : input)
                .replace(/\b(1080p?|720p?|480p?|360p?|hd|mp3|mp4|audio)\b/gi, ' ')
                .replace(/\s+/g, ' ').trim()
            if (url && extractId(url)) {
                // link valid
            } else {
                const kueri = kunci || input
                const r = await yts(kueri)
                const first = r.all?.[0]?.url || r.videos?.[0]?.url
                if (!first) throw new Error(`Video tidak ketemu untuk pencarian "${kueri}"`)
                url = first
                catatanCari = kueri
            }
        }
        const videoId = extractId(url)
        if (!videoId) throw new Error('Link YouTube tidak dikenali (pakai youtu.be / youtube.com/watch / shorts)')

        const wantHd = /hd|1080/i.test(`${flagQ} ${input}`)
        const gagal = []
        const engines = [
            ['api-cloud', () => engineApiCloud(videoId, sessionDir, mode, flagQ)],
            ['ssyoutube', () => engineSsyoutube(url, sessionDir, mode)],
            ['izuka', () => engineIzuka(url, sessionDir, mode, flagQ)],
            ['btch', () => engineBtch(videoId, sessionDir, mode, flagQ ? `${flagQ}p` : '')],
            ['ymcdn', () => engineYmcdn(videoId, sessionDir, mode)],
            ['youtubei', () => engineYoutubei(videoId, sessionDir, wantHd)],
        ]

        let hasil = null
        for (const [nama, fn] of engines) {
            try {
                hasil = await fn()
                if (hasil) break
            } catch (e) {
                gagal.push(`${nama}: ${String(e.message || e).slice(0, 90)}`)
            }
        }
        if (!hasil) {
            throw new Error(`semua engine gagal:\n> ${gagal.join('\n> ')}`)
        }

        if (hasil.sumber !== 'izuka') {
            hasil.file = await rapikanVideo(hasil.file, sessionDir, null)
        }

        if (!hasil.title) {
            try { hasil.title = (await yts({ videoId })).title || '' } catch {}
        }

        await react('📤')
        const judul = String(hasil.title || catatanCari || 'youtube').replace(/[\\/:*?"<>|#]/g, '').trim().slice(0, 80)
        const size = fmtSize(hasil.size)
        const cariInfo = catatanCari ? `🔍 cari: ${catatanCari}\n` : ''

        if (mode === 'audio') {
            const isMp3 = /\.mp3$/i.test(hasil.file)
            await sock.sendMessage(
                m.chat,
                {
                    audio: { url: hasil.file },
                    mimetype: isMp3 ? 'audio/mpeg' : 'audio/mp4',
                    ptt: false,
                    fileName: `${judul}.mp3`,
                },
                { quoted: m }
            )
            await react('✅')
        } else {
            const caption =
                `📹 *${judul}*\n` +
                `🎚️ ${hasil.quality} · ${size}\n` +
                `${cariInfo}` +
                `> sumber: ${hasil.sumber}`
            const besar = (hasil.size || 0) > 100 * 1024 * 1024
            await sock.sendMessage(
                m.chat,
                besar
                    ? { document: { url: hasil.file }, mimetype: 'video/mp4', fileName: `${judul || 'youtube'}.mp4`, caption: caption + '\n> dikirim sebagai dokumen (file > 100 MB)' }
                    : { video: { url: hasil.file }, mimetype: 'video/mp4', caption },
                { quoted: m }
            )
            await react('✅')
        }
    } catch (err) {
        await react('❌').catch(() => {})
        const pesan = String(err.message || err).slice(0, 600)
        await reply(`❌ *Gagal ${mode === 'audio' ? 'mp3' : 'mp4'} YouTube*\n\n${pesan}`)
    } finally {
        try { fs.rmSync(sessionDir, { recursive: true, force: true }) } catch {}
    }
}

export { pluginConfig as config, handler }