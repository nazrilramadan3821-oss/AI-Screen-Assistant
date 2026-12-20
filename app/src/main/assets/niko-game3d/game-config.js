// Pengaturan game. Ubah file ini untuk mengganti cerita, musuh, tema, dan misi. Jangan ubah niko-rpg.js.
window.GAME_CONFIG = {
  judul: 'Petualangan Kotak',
  deskripsi: 'Kalahkan monster yang mengacau desa, lalu tumbangkan rajanya!',
  tema: { langit: '#8ecae6', kabut: '#b7e0f2', tanah: '#6aa84f', tanah2: '#5b9444', pohon: '#2d6a4f', batang: '#7f5539', batu: '#8d99ae' },
  pemain: { nama: 'Pahlawan', warna: '#3b82f6', kulit: '#f1c27d', senjata: '#e5e7eb' },
  musuh: [
    { nama: 'Slime Hijau', warna: '#57cc99', hp: 40, serangan: 8, kecepatan: 3.2, ukuran: 1, bentuk: 'slime', serang: 'dekat' },
    { nama: 'Prajurit Goblin', warna: '#9c6644', hp: 60, serangan: 12, kecepatan: 3.8, ukuran: 1, bentuk: 'manusia', serang: 'dekat' },
    { nama: 'Penyihir Gelap', warna: '#7b2cbf', hp: 45, serangan: 14, kecepatan: 2.8, ukuran: 1, bentuk: 'manusia', serang: 'jauh' }
  ],
  bos: { nama: 'Raja Goblin', warna: '#c1121f', hp: 420, serangan: 24, kecepatan: 3.6, ukuran: 2.2, bentuk: 'manusia', serang: 'dekat' },
  npc: { nama: 'Tetua Desa', warna: '#e9c46a', dialog: ['Selamat datang, pahlawan!', 'Monster mengacau desa kami.', 'Kalahkan mereka, lalu hadapi rajanya.'], selesai: 'Terima kasih, pahlawan! Desa kami selamat.' },
  misi: { target: 10, teks: 'Kalahkan monster' },
  jumlahMusuh: 6
};
