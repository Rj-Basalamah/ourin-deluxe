const pluginConfig = {
    name: 'cekkerjaasinkron',
    alias: ['asinkron'],
    category: 'cek',
    description: 'Cek kemampuan bekerja tanpa harus selalu online bersamaan',
    usage: '.cekkerjaasinkron <nama>',
    example: '.cekkerjaasinkron Aji',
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
    const txt = `🔎 *CEK KERJA ASINKRON*\n\nSkor kemampuan bekerja tanpa harus selalu online bersamaan milik ${subject}: *${percent}%*\n\n${levels}\n\n_Catatan: skor ini dibuat secara acak untuk hiburan._`
    await m.reply(txt, { mentions: [mentioned] })
}

export { pluginConfig as config, handler }
