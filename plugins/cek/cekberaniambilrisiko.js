const pluginConfig = {
    name: 'cekberaniambilrisiko',
    alias: ['risk taker'],
    category: 'cek',
    description: 'Cek keberanian mengambil risiko yang diperhitungkan',
    usage: '.cekberaniambilrisiko <nama>',
    example: '.cekberaniambilrisiko Aji',
    isOwner: false,
    isPremium: false,
    isGroup: false,
    isPrivate: false,
    cooldown: 5,
    energi: 0,
    isEnabled: true
}

async function handler(m) {
    // Hasil acak untuk hiburan, bukan penilaian ilmiah.
    const percent = Math.floor(Math.random() * 101)
    const mentioned = m.mentionedJid?.[0] || m.sender
    const target = `@${mentioned.split('@')[0]}`
    const levels = percent >= 90
        ? 'Level dewa! Kamu benar-benar menonjol di bidang ini! 🚀'
        : percent >= 70
        ? 'Keren! Potensimu terlihat kuat. ✨'
        : percent >= 50
        ? 'Cukup bagus, masih bisa diasah. 👍'
        : percent >= 30
        ? 'Lumayan, terus latih kemampuanmu. 🛠️'
        : 'Masih tahap pemanasan, jangan menyerah! 🌱'
    const subject = mentioned === m.sender ? 'kamu' : target
    const txt = `🔎 *CEK BERANI AMBIL RISIKO*\n\nSkor keberanian mengambil risiko yang diperhitungkan milik ${subject}: *${percent}%*\n\n${levels}\n\n_Catatan: skor ini dibuat secara acak untuk hiburan._`
    await m.reply(txt, { mentions: [mentioned] })
}

export { pluginConfig as config, handler }
