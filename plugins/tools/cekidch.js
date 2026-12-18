import config from '../../config.js'
import te from '../../src/lib/ourin-error.js'

const pluginConfig = {
    name: 'cekidch',
    alias: ['idch', 'channelid', 'infoch', 'channelinfo'],
    category: 'tools',
    description: 'Cek ID dan info lengkap channel dari link',
    usage: '.cekidch <link channel>',
    example: '.cekidch https://whatsapp.com/channel/xxxxx',
    isOwner: false,
    isPremium: false,
    isGroup: false,
    isPrivate: false,
    cooldown: 5,
    energi: 0,
    isEnabled: true
}

const DEFAULT_PIC = 'https://athars.space/uploads/de11c461.jpg'

function formatDate(timestamp) {
    if (!timestamp) return '—'
    const d = new Date(typeof timestamp === 'number' && timestamp < 1e12 ? timestamp * 1000 : timestamp)
    const pad = n => String(n).padStart(2, '0')
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function formatSubs(count) {
    if (!count || count === 0) return '0'
    if (count >= 1_000_000) return (count / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M'
    if (count >= 1_000) return (count / 1_000).toFixed(1).replace(/\.0$/, '') + 'K'
    return String(count)
}

// WhatsApp sekarang membalas info channel dalam format biner (bukan JSON), sehingga
// library gagal membacanya (JSON.parse error). Plugin ini menangkap teks mentah yang
// gagal diparse itu, lalu membacanya manual berdasarkan pola yang terlihat.
function salvageChannelFromRaw(raw, code) {
    const text = typeof raw === 'string' ? raw : Buffer.from(raw).toString('utf8')
    if (!code || !text.includes(code)) return null

    const id = text.match(/(\d{15,20}@newsletter)/)?.[1]
    if (!id) return null

    // setelah id ada waktu pembuatan (mikrodetik, 16 digit)
    const created = text.match(/@newsletter(\d{16})/)?.[1]
    const creation_time = created ? Math.floor(Number(created) / 1e6) : 0

    // foto: path "/m1/v/tNN/....&_nc_cat=NNN"
    const picPath = text.match(/(\/m1\/v\/t\d+\/[^\s]*?_nc_cat=\d+)/)?.[1] || ''
    const picIdx = picPath ? text.indexOf(picPath) : -1

    // nama: setelah status + 10 digit waktu, sampai id foto + /m1/
    let name = ''
    const nameMatch = text.match(/(?:ACTIVE|SUSPENDED|GEOSUSPENDED|NON_EXISTING)[^\d]{0,6}\d{10}([\s\S]*?)\d{10,16}\/m1\/v\//)
    if (nameMatch) name = nameMatch[1].trim()

    // deskripsi: setelah path foto sampai "<16 digit waktu><kode invite>"
    // (pakai kemunculan TERAKHIR kode, karena deskripsi bisa memuat link channelnya sendiri)
    let description = ''
    if (picIdx >= 0) {
        const after = text.slice(picIdx + picPath.length)
        const cut = after.lastIndexOf(code)
        if (cut > 0) description = after.slice(0, cut).replace(/\d{16}$/, '').trim()
    }

    // subscriber: angka tepat setelah kode invite
    const codeIdx = text.lastIndexOf(code)
    const subs = text.slice(codeIdx + code.length).match(/^(\d{1,9})/)?.[1]

    const verification = /UNVERIFIED/.test(text) ? 'UNVERIFIED' : (/VERIFIED/.test(text) ? 'VERIFIED' : 'UNVERIFIED')

    return {
        id,
        name,
        description,
        subscribers: subs ? Number(subs) : 0,
        verification,
        creation_time,
        preview: picPath ? 'https://pps.whatsapp.net' + picPath : ''
    }
}

// Antrian supaya JSON.parse hanya dibungkus oleh satu pengecekan dalam satu waktu
let lookupQueue = Promise.resolve()

async function getChannelMetadata(sock, link) {
    const code = link.match(/whatsapp\.com\/channel\/([A-Za-z0-9_-]+)/)?.[1]

    const task = lookupQueue.then(async () => {
        const origParse = JSON.parse
        let captured = null
        // Sementara bungkus JSON.parse: kalau library gagal parse respons channel,
        // simpan teks mentahnya. Selain itu perilakunya sama persis dengan aslinya.
        JSON.parse = function (text, ...rest) {
            try {
                return origParse.call(this, text, ...rest)
            } catch (err) {
                if (typeof text === 'string' && text.includes('@newsletter') && code && text.includes(code)) {
                    captured = text
                }
                throw err
            }
        }
        try {
            return { meta: await sock.cekIDSaluran(link) }
        } catch (e) {
            console.error('[CekIdCh] cekIDSaluran gagal:', e.message)
            const salvaged = captured ? salvageChannelFromRaw(captured, code) : null
            if (salvaged) {
                console.log('[CekIdCh] memakai pembaca cadangan (respons biner)')
                return { meta: salvaged }
            }
            throw e
        } finally {
            JSON.parse = origParse
        }
    })
    lookupQueue = task.catch(() => {})
    return (await task).meta
}

// Preview bisa berupa URL penuh, path, atau kosong → pastikan hasilnya URL valid
function resolvePicUrl(preview) {
    if (typeof preview !== 'string' || !preview) return DEFAULT_PIC
    if (preview === 'https://mmg.whatsapp.net') return DEFAULT_PIC
    if (/^https?:\/\//i.test(preview)) return preview
    return DEFAULT_PIC
}

async function handler(m, { sock }) {
    const text = m.text?.trim()

    if (!text) {
        return m.reply(
            `── .✦ 𝗖𝗘𝗞 𝗜𝗗 𝗖𝗛𝗔𝗡𝗡𝗘𝗟 ✦. ── 𝜗ৎ\n\n` +
            `> Masukkan link channel WhatsApp\n\n` +
            `> \`${m.prefix}cekidch https://whatsapp.com/channel/xxxxx\``
        )
    }

    if (!text.includes('https://whatsapp.com/channel/')) {
        return m.reply(`── .✦ ──\n\n> Link channel tidak valid .☘︎ ݁˖`)
    }

    m.react('🕕')

    try {
        const metadata = await getChannelMetadata(sock, text)

        if (!metadata?.id) {
            m.react('✘')
            return m.reply(`── .✦ ──\n\n> Channel tidak ditemukan .☘︎ ݁˖`)
        }

        const chName = metadata.name || 'Unknown'
        const chId = metadata.id
        const chSubs = metadata.subscribers ?? metadata.subscribers_count ?? 0
        const chDesc = metadata.description || '—'
        const chVerified = metadata.verification === 'VERIFIED' ? '✓ Verified' : 'Unverified'
        const chCreated = formatDate(metadata.creation_time)
        const chPicUrl = resolvePicUrl(metadata.preview)

        const descPreview = chDesc.length > 120 ? chDesc.slice(0, 120) + '...' : chDesc

        const infoText =
            `── .✦ 𝗖𝗛𝗔𝗡𝗡𝗘𝗟 𝗜𝗡𝗙𝗢 ✦. ──\n\n` +
            `╭─〔 *${chName}* 〕───⬣\n` +
            `│  ✦ ɴᴀᴍᴀ       : *${chName}*\n` +
            `│  ✦ ɪᴅ            : \`${chId}\`\n` +
            `│  ✦ sᴜʙsᴄʀɪʙᴇʀ : *${formatSubs(chSubs)}*\n` +
            `│  ✦ sᴛᴀᴛᴜs     : *${chVerified}*\n` +
            `│  ✦ ᴅɪʙᴜᴀᴛ      : *${chCreated}*\n` +
            `│  ✦ ᴅᴇsᴋʀɪᴘsɪ  : ${descPreview}\n` +
            `╰──────────────⬣`

        const buttons = [
            {
                name: 'cta_copy',
                buttonParamsJson: JSON.stringify({
                    display_text: '✦ Copy ID Channel',
                    copy_code: chId
                })
            },
            {
                name: 'cta_url',
                buttonParamsJson: JSON.stringify({
                    display_text: '✦ Buka Channel',
                    url: text
                })
            }
        ]

        await sock.sendButton(m.chat, chPicUrl, infoText, m, {
            buttons: buttons,
            footer: `© ${config.bot?.name || 'Ourin-AI'}`,
        })

        m.react('✅')

    } catch (error) {
        console.error('[CekIdCh] Error:', error.stack || error.message)
        m.react('☢')
        m.reply(te(m.prefix, m.command, m.pushName))
    }
}

export { pluginConfig as config, handler }