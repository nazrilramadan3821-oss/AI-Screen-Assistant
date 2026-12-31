// Pengaturan game EPICREST. Ubah file ini untuk mengganti cerita, musuh, tema, dan misi. Jangan ubah niko-rpg.js.
window.GAME_CONFIG = {
  judul: 'Pahlawan Hutan Sejati',
  deskripsi: 'Jelajahi hutan mistis, kalahkan monster kegelapan, dan jadilah pahlawan sejati penyelamat negeri.',
  peta: 'hutan',
  tema: { langit: '#8ecae6', kabut: '#b7e0f2', tanah: '#40916c', tanah2: '#2d6a4f', pohon: '#1b4332', batang: '#52796f', batu: '#6c757d' },
  pemain: { nama: 'Ksatria Muda', warna: '#2563eb', kulit: '#f5d061', senjata: 'pedang' },
  musuh: [
    { nama: 'Slime Hutan', warna: '#52b788', hp: 45, serangan: 8, kecepatan: 3.0, ukuran: 0.9, bentuk: 'slime', serang: 'dekat', biom: ['hutan'] },
    { nama: 'Serigala Bayangan', warna: '#495057', hp: 60, serangan: 11, kecepatan: 4.2, ukuran: 1.0, bentuk: 'serigala', serang: 'dekat', biom: ['hutan'] },
    { nama: 'Pemanah Goblin', warna: '#70e000', hp: 50, serangan: 10, kecepatan: 3.5, ukuran: 0.9, bentuk: 'manusia', serang: 'jauh', biom: ['hutan'] },
    { nama: 'Laba-laba Hutan', warna: '#38b000', hp: 55, serangan: 12, kecepatan: 3.8, ukuran: 1.1, bentuk: 'laba', serang: 'dekat', biom: ['hutan'] },
    { nama: 'Jamur Beracun', warna: '#ff595e', hp: 40, serangan: 9, kecepatan: 2.8, ukuran: 0.8, bentuk: 'jamur', serang: 'dekat', biom: ['hutan'] },
    { nama: 'Hantu Kayu', warna: '#caf0f8', hp: 70, serangan: 14, kecepatan: 3.2, ukuran: 1.2, bentuk: 'hantu', serang: 'jauh', biom: ['hutan'] }
  ],
  skin: [
    { nama: 'Pedang Daun', untuk: 'pedang', warna: '#52b788', kilau: '#74c69d', harga: 100, langka: 'biasa', atribut: { dmg: 3, hp: 10 } },
    { nama: 'Pedang Kayu Kuno', untuk: 'pedang', warna: '#b5838d', kilau: '#ffb703', harga: 250, langka: 'langka', atribut: { dmg: 6, krit: 5 } },
    { nama: 'Pedang Naga Hijau', untuk: 'pedang', warna: '#2d6a4f', kilau: '#52b788', harga: 0, dropBos: true, langka: 'epik', atribut: { dmg: 10, hisap: 3 } }
  ],
  perlengkapan: [
    { nama: 'Jubah Daun', jenis: 'baju', model: 'jubah', warna: '#2d6a4f', harga: 150, langka: 'biasa', atribut: { hp: 40, kec: 5 } },
    { nama: 'Topi Ksatria', jenis: 'topi', model: 'helm', warna: '#6c757d', harga: 200, langka: 'langka', atribut: { hp: 60, dmg: 2 } }
  ],
  bos: { nama: 'Raja Pohon Purba', warna: '#1b4332', hp: 450, serangan: 22, kecepatan: 3.2, ukuran: 2.2, bentuk: 'golem', serang: 'dekat', pola: 'banting' },
  bosLain: [
    { nama: 'Ratu Laba-laba', warna: '#38b000', hp: 500, serangan: 25, kecepatan: 3.5, ukuran: 2.0, bentuk: 'laba', serang: 'dekat', pola: 'terjang' },
    { nama: 'Penyihir Hutan Hitam', warna: '#480ca8', hp: 550, serangan: 28, kecepatan: 3.0, ukuran: 1.8, bentuk: 'manusia', serang: 'jauh', pola: 'tembak' },
    { nama: 'Golem Kayu Raksasa', warna: '#7f5539', hp: 650, serangan: 32, kecepatan: 2.8, ukuran: 2.5, bentuk: 'golem', serang: 'dekat', pola: 'banting' },
    { nama: 'Naga Hutan', warna: '#2ec4b6', hp: 800, serangan: 35, kecepatan: 3.8, ukuran: 2.8, bentuk: 'naga', serang: 'jauh', pola: 'panggil' }
  ],
  tahap: 0,
  kota: { nama: 'Kerajaan Rimba' },
  npc: { nama: 'Penjaga Hutan', warna: '#52b788', dialog: ['Salam, pahlawan muda.', 'Hutan kita diserang oleh monster jahat.', 'Tolong basmi mereka semua untuk kedamaian desa.'], selesai: 'Luar biasa! Hutan ini kembali aman berkatmu.' },
  misi: { target: 10, teks: 'Kalahkan monster di hutan' },
  jumlahMusuh: 6
};
