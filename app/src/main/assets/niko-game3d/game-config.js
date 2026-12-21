// Pengaturan game. Ubah file ini untuk mengganti cerita, musuh, tema, dan misi. Jangan ubah niko-rpg.js.
window.GAME_CONFIG = {
  judul: 'Petualangan Kotak',
  deskripsi: 'Kalahkan monster yang mengacau desa, lalu tumbangkan rajanya!',
  tema: { langit: '#8ecae6', kabut: '#b7e0f2', tanah: '#6aa84f', tanah2: '#5b9444', pohon: '#2d6a4f', batang: '#7f5539', batu: '#8d99ae' },
  pemain: { nama: 'Pahlawan', warna: '#3b82f6', kulit: '#f1c27d', senjata: '#e5e7eb' },
  musuh: [
    { nama: 'Slime Hijau', warna: '#57cc99', hp: 40, serangan: 8, kecepatan: 3.2, ukuran: 1, bentuk: 'slime', serang: 'dekat' },
    { nama: 'Prajurit Goblin', warna: '#9c6644', hp: 60, serangan: 12, kecepatan: 3.8, ukuran: 1, bentuk: 'manusia', serang: 'dekat' },
    { nama: 'Penyihir Gelap', warna: '#7b2cbf', hp: 45, serangan: 14, kecepatan: 2.8, ukuran: 1, bentuk: 'manusia', serang: 'jauh' },
    // bentuk: slime, manusia, serigala, kelelawar, laba, golem, hantu, ular, jamur, naga. biom (opsional): monster ini hanya muncul di biom itu.
    { nama: 'Serigala Liar', warna: '#8d99ae', hp: 50, serangan: 11, kecepatan: 5, ukuran: 1, bentuk: 'serigala', serang: 'dekat', biom: ['hutan', 'salju', 'desa'] },
    { nama: 'Kelelawar Gua', warna: '#6d28d9', hp: 30, serangan: 9, kecepatan: 4.6, ukuran: 0.9, bentuk: 'kelelawar', serang: 'dekat', biom: ['gua', 'kastil', 'rawa'] },
    { nama: 'Laba-laba Raksasa', warna: '#3f3f46', hp: 55, serangan: 12, kecepatan: 4.2, ukuran: 1.1, bentuk: 'laba', serang: 'dekat', biom: ['gua', 'rawa', 'hutan'] },
    { nama: 'Golem Batu', warna: '#78716c', hp: 110, serangan: 16, kecepatan: 2.2, ukuran: 1.1, bentuk: 'golem', serang: 'dekat', biom: ['gurun', 'gua', 'kastil'] },
    { nama: 'Hantu Pucat', warna: '#c7d2fe', hp: 40, serangan: 13, kecepatan: 3, ukuran: 1, bentuk: 'hantu', serang: 'jauh', biom: ['kastil', 'rawa', 'gua'] },
    { nama: 'Ular Berbisa', warna: '#65a30d', hp: 45, serangan: 12, kecepatan: 4, ukuran: 1, bentuk: 'ular', serang: 'dekat', biom: ['gurun', 'rawa'] },
    { nama: 'Jamur Beracun', warna: '#dc2626', hp: 35, serangan: 9, kecepatan: 3, ukuran: 1, bentuk: 'jamur', serang: 'dekat', biom: ['hutan', 'desa', 'rawa'] }
  ],
  // Skin senjata buatan developer. untuk: pedang, tombak, palu, busur. harga: dijual di toko (0 = tidak dijual). dropBos: bisa jatuh dari bos.
  // langka: biasa, langka, epik, legenda. atribut (angka): dmg, hp, kec (%), krit (%), hisap (%), koin (%).
  skin: [
    { nama: 'Pedang Hutan', untuk: 'pedang', warna: '#86efac', kilau: '#22c55e', harga: 120, langka: 'langka', atribut: { dmg: 4, hp: 15 } },
    { nama: 'Cakar Raja Goblin', untuk: 'pedang', warna: '#fca5a5', kilau: '#ef4444', harga: 0, dropBos: true, langka: 'epik', atribut: { dmg: 9, krit: 6 } }
  ],
  // Perlengkapan buatan developer. jenis: baju, topi, sepatu, jimat. model baju: kulit, zirah, jubah. model topi: topi, helm, mahkota.
  perlengkapan: [
    { nama: 'Zirah Hutan', jenis: 'baju', model: 'zirah', warna: '#15803d', harga: 160, langka: 'langka', atribut: { hp: 50, dmg: 2 } }
  ],
  bos: { nama: 'Raja Goblin', warna: '#c1121f', hp: 420, serangan: 24, kecepatan: 3.6, ukuran: 2.2, bentuk: 'manusia', serang: 'dekat' },
  npc: { nama: 'Tetua Desa', warna: '#e9c46a', dialog: ['Selamat datang, pahlawan!', 'Monster mengacau desa kami.', 'Kalahkan mereka, lalu hadapi rajanya.'], selesai: 'Terima kasih, pahlawan! Desa kami selamat.' },
  misi: { target: 10, teks: 'Kalahkan monster' },
  jumlahMusuh: 6
};
