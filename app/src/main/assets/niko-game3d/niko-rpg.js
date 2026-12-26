/* niko-rpg.js: mesin game 3D RPG aksi (sudut pandang orang ketiga) untuk AI Screen Assistant.
 * Dibaca dari window.GAME_CONFIG (lihat game-config.js). Butuh THREE (r128). Semua teks bahasa Indonesia. */
(function () {
  'use strict';
  var D = {
    judul: 'Petualangan Kotak', deskripsi: 'Kalahkan musuh, bantu penduduk, dan tumbangkan bos!',
    tema: { langit: '#8ecae6', kabut: '#b7e0f2', tanah: '#6aa84f', tanah2: '#5b9444', pohon: '#2d6a4f', batang: '#7f5539', batu: '#8d99ae' },
    pemain: { nama: 'Pahlawan', warna: '#3b82f6', kulit: '#f1c27d', senjata: '#e5e7eb' },
    musuh: [{ nama: 'Slime Hijau', warna: '#57cc99', hp: 40, serangan: 8, kecepatan: 3.2, ukuran: 1, bentuk: 'slime', serang: 'dekat' },
            { nama: 'Prajurit Goblin', warna: '#9c6644', hp: 60, serangan: 12, kecepatan: 3.8, ukuran: 1, bentuk: 'manusia', serang: 'dekat' },
            { nama: 'Penyihir Gelap', warna: '#7b2cbf', hp: 45, serangan: 14, kecepatan: 2.8, ukuran: 1, bentuk: 'manusia', serang: 'jauh' },
            { nama: 'Serigala Liar', warna: '#8d99ae', hp: 50, serangan: 11, kecepatan: 5, ukuran: 1, bentuk: 'serigala', serang: 'dekat', biom: ['hutan', 'salju', 'desa'] },
            { nama: 'Kelelawar Gua', warna: '#6d28d9', hp: 30, serangan: 9, kecepatan: 4.6, ukuran: 0.9, bentuk: 'kelelawar', serang: 'dekat', biom: ['gua', 'kastil', 'rawa'] },
            { nama: 'Laba-laba Raksasa', warna: '#3f3f46', hp: 55, serangan: 12, kecepatan: 4.2, ukuran: 1.1, bentuk: 'laba', serang: 'dekat', biom: ['gua', 'rawa', 'hutan'] },
            { nama: 'Golem Batu', warna: '#78716c', hp: 110, serangan: 16, kecepatan: 2.2, ukuran: 1.1, bentuk: 'golem', serang: 'dekat', biom: ['gurun', 'gua', 'kastil'] },
            { nama: 'Hantu Pucat', warna: '#c7d2fe', hp: 40, serangan: 13, kecepatan: 3, ukuran: 1, bentuk: 'hantu', serang: 'jauh', biom: ['kastil', 'rawa', 'gua'] },
            { nama: 'Ular Berbisa', warna: '#65a30d', hp: 45, serangan: 12, kecepatan: 4, ukuran: 1, bentuk: 'ular', serang: 'dekat', biom: ['gurun', 'rawa'] },
            { nama: 'Jamur Beracun', warna: '#dc2626', hp: 35, serangan: 9, kecepatan: 3, ukuran: 1, bentuk: 'jamur', serang: 'dekat', biom: ['hutan', 'desa', 'rawa'] }],
    bos: { nama: 'Raja Goblin', warna: '#c1121f', hp: 420, serangan: 24, kecepatan: 3.6, ukuran: 2.2, bentuk: 'manusia', serang: 'dekat' },
    npc: { nama: 'Tetua Desa', warna: '#e9c46a', dialog: ['Selamat datang, pahlawan!', 'Monster mengacau desa kami.', 'Kalahkan mereka semua, lalu hadapi rajanya.'], selesai: 'Terima kasih, pahlawan! Desa kami selamat.' },
    misi: { target: 10, teks: 'Kalahkan monster' }, jumlahMusuh: 6
  };
  function gabung(a, b) { var o = {}, k; for (k in a) o[k] = a[k]; for (k in (b || {})) { o[k] = (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k])) ? gabung(a[k], b[k]) : b[k]; } return o; }
  var C = gabung(D, window.GAME_CONFIG || {});
  if (!Array.isArray(C.musuh) || !C.musuh.length) C.musuh = D.musuh;
  function angka(v, d, mn, mx) { v = +v; if (!isFinite(v)) v = d; return Math.max(mn, Math.min(mx, v)); }
  function warna(v, d) { return /^#[0-9a-f]{3,8}$/i.test(String(v || '')) ? v : d; }
  var BENTUK = ['manusia', 'slime', 'serigala', 'kelelawar', 'laba', 'golem', 'hantu', 'ular', 'jamur', 'naga'];
  function jenis(m, bos) {
    return { nama: String(m.nama || 'Monster').slice(0, 24), warna: warna(m.warna, '#888888'), hp: angka(m.hp, 50, 10, 3000), serangan: angka(m.serangan, 10, 1, 80),
      kecepatan: angka(m.kecepatan, 3.4, 1, 7), ukuran: angka(m.ukuran, bos ? 2.2 : 1, 0.6, 3.5), bentuk: BENTUK.indexOf(m.bentuk) >= 0 ? m.bentuk : 'manusia', biom: Array.isArray(m.biom) && m.biom.length ? m.biom.map(String) : null, serang: (m.serang === 'jauh' || m.pola === 'tembak') ? 'jauh' : 'dekat', bos: !!bos,
      pola: bos && ['banting', 'tembak', 'terjang', 'panggil'].indexOf(m.pola) >= 0 ? m.pola : 'biasa', hias: String(m.hias || '').slice(0, 12) };
  }
  // ---------- peringkat kekuatan monster: F (lemah) sampai S, lalu SPESIAL ----------
  var KERAS_HP = 2.2, KERAS_ATK = 1.75;   // pengali kekuatan semua musuh
  var URUT_R = ['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SPESIAL'];
  var KUAT_M = { F: [38, 7], E: [60, 10], D: [85, 13], C: [130, 16], B: [190, 20], A: [300, 26], S: [450, 32], SPESIAL: [600, 38] };
  var KUAT_B = { F: [320, 13], E: [420, 15], D: [540, 17], C: [760, 21], B: [1100, 26], A: [1600, 31], S: [2200, 37], SPESIAL: [2900, 44] };
  var RANK_BOS = {
    E: ['Raja Slime', 'Raja Goblin Agung'],
    D: ['Laba-laba Raksasa', 'Manusia Serigala', 'Ratu Laba-laba', 'Treant Kuno', 'Panglima Orc'],
    C: ['Troll', 'Ogre', 'Minotaur', 'Cyclops', 'Raksasa Golem', 'Raja Kerangka', 'Raja Tengkorak'],
    B: ['Naga Blok', 'Ratu Naga Ular', 'Basilisk', 'Manticore', 'Griffin', 'Kimera', 'Beholder', 'Cerberus', 'Wraith', 'Ksatria Maut', 'Kura-kura Naga', 'Raksasa Es', 'Elemental Api', 'Monster Lava', 'Titan Es'],
    A: ['Hydra', 'Wyvern', 'Lich', 'Raja Vampir', 'Phoenix', 'Dullahan'],
    S: ['Fenrir', 'Naga Es Agung', 'Naga Api Agung', 'Naga Bumi Agung', 'Leviathan', 'Raja Kraken', 'Golem Salju Abadi', 'Golem Magma Purba', 'Golem Tanah Kuno', 'Golem Badai', 'Hantu Raksasa', 'Golem Samudra'],
    SPESIAL: ['Raja Naga', 'Raja Iblis', 'Malaikat Maut', 'Penguasa Bayangan', 'Monster Raksasa']
  };
  function rankDari(nama, boss) {
    var r;
    if (boss) { for (r in RANK_BOS) if (RANK_BOS[r].indexOf(nama) >= 0) return r; return /Naga/.test(nama) ? 'B' : /Golem/.test(nama) ? 'C' : /Slime|Goblin|Bandit/.test(nama) ? 'D' : 'B'; }
    if (/Gargoyle/.test(nama)) return 'A';
    if (/Naga/.test(nama)) return 'C';
    if (/Penyihir|Dukun|Pemuja|Ksatria|Golem Baja/.test(nama)) return 'B';
    if (/Golem|Ent |Orc|Troll|Ogre|Zombi|Kerangka|Ghoul/.test(nama)) return 'C';
    if (/Slime|Goblin|Kobold|Tikus|Gagak|Nyamuk|Anak|Kelelawar|Bola/.test(nama)) return 'F';
    if (/Serigala|Rubah|Anjing|Ular|Kobra/.test(nama)) return 'E';
    if (/Laba|Jamur|Kumbang|Kalajengking|Bandit|Roh|Hantu|Imp|Pemburu/.test(nama)) return 'D';
    return 'C';   // yang belum terdaftar
  }
  // hp & serangan mengikuti peringkat (sedikit bervariasi per nama supaya tidak persis sama)
  function beriRank(t) {
    var r = rankDari(t.nama, t.bos), k = (t.bos ? KUAT_B : KUAT_M)[r], v = 0.94 + (String(t.nama).length % 5) * 0.03;
    t.rank = r; t.hp = Math.min(3000, Math.round(k[0] * v)); t.serangan = Math.min(80, Math.round(k[1] * v)); return t;
  }
  // peringkat monster biasa yang boleh muncul: makin jauh dari kota makin tinggi
  function rankWilayah(x, z) { var d = Math.hypot(x, z); return d < 170 ? ['F', 'E'] : d < 330 ? ['F', 'E', 'D'] : d < 520 ? ['E', 'D', 'C'] : d < 750 ? ['D', 'C', 'B'] : ['C', 'B', 'A']; }
  function saringRank(daftar, x, z) {
    var boleh = rankWilayah(x, z), l = daftar.filter(function (q) { return boleh.indexOf(q.rank) >= 0; });
    if (l.length) return l;
    var min = Math.min.apply(null, daftar.map(function (q) { return URUT_R.indexOf(q.rank); })); return daftar.filter(function (q) { return URUT_R.indexOf(q.rank) === min; });
  }
  function monSarang(si, bm) { var l = saringRank(roster(bm).m, si.x, si.z); return l[si.idx % l.length]; }
  var TIPE = C.musuh.slice(0, 10).map(function (m) { return beriRank(jenis(m, false)); });
  var BOS = jenis(C.bos || D.bos, true);
  var TARGET = angka(C.misi && C.misi.target, 10, 3, 60), JUMLAH = Math.round(angka(C.jumlahMusuh, 6, 2, 12) * 1.5);
  var TAHAP_MAKS = angka(C.tahap, 0, 0, 30);   // 0 = tanpa akhir: tiap bos tumbang, lanjut ke tahap berikutnya dengan bos baru
  // bos selain bos cerita: tiap tahap berikutnya memakai satu varian (angka hp dan serangan = pengali terhadap bos cerita)
  var VARIAN_BOS = [
    { nama: 'Raksasa Batu', warna: '#78716c', hp: 1.3, serangan: 1.1, kecepatan: 2.7, ukuran: 2.0, bentuk: 'golem', serang: 'dekat', pola: 'banting' },
    { nama: 'Penyihir Agung', warna: '#7c3aed', hp: 0.9, serangan: 0.9, kecepatan: 2.8, ukuran: 2.1, bentuk: 'manusia', serang: 'jauh', pola: 'tembak' },
    { nama: 'Ksatria Kilat', warna: '#0ea5e9', hp: 1.0, serangan: 1.0, kecepatan: 4.2, ukuran: 2.0, bentuk: 'manusia', serang: 'dekat', pola: 'terjang' },
    { nama: 'Ratu Pemanggil', warna: '#db2777', hp: 1.0, serangan: 0.9, kecepatan: 3.2, ukuran: 2.2, bentuk: 'hantu', serang: 'dekat', pola: 'panggil' },
    { nama: 'Raja Slime', warna: '#22c55e', hp: 1.4, serangan: 1.0, kecepatan: 2.6, ukuran: 3.2, bentuk: 'slime', serang: 'dekat', pola: 'banting' },
    { nama: 'Naga Api', warna: '#ea580c', hp: 1.2, serangan: 1.1, kecepatan: 3.4, ukuran: 1.9, bentuk: 'naga', serang: 'jauh', pola: 'tembak' },
    { nama: 'Raja Laba-laba', warna: '#1f2937', hp: 1.1, serangan: 1.0, kecepatan: 4.3, ukuran: 2.4, bentuk: 'laba', serang: 'dekat', pola: 'terjang' },
    { nama: 'Serigala Alfa', warna: '#64748b', hp: 1.0, serangan: 1.05, kecepatan: 4.6, ukuran: 2.3, bentuk: 'serigala', serang: 'dekat', pola: 'terjang' },
    { nama: 'Ratu Kelelawar', warna: '#5b21b6', hp: 0.9, serangan: 0.95, kecepatan: 4.0, ukuran: 2.6, bentuk: 'kelelawar', serang: 'jauh', pola: 'tembak' }
  ];
  // ---------- fauna tiap bioma: 10 monster + 10 bos, masing-masing punya tubuh, warna, dan hiasan sendiri ----------
  var URUT_M = ['slime', 'kelelawar', 'jamur', 'serigala', 'laba', 'ular', 'manusia', 'hantu', 'golem', 'naga'];
  var KEC_M = { slime: 2.6, kelelawar: 4.2, jamur: 2.4, serigala: 4.4, laba: 4.0, ular: 3.6, manusia: 3.4, hantu: 3.2, golem: 2.6, naga: 3.6 };
  var UKR_M = { slime: 1, kelelawar: 0.9, jamur: 1, serigala: 1.05, laba: 1, ular: 1, manusia: 1, hantu: 1, golem: 1.3, naga: 0.75 };
  var URUT_B = [['manusia', 'terjang', 2.2], ['golem', 'banting', 2.4], ['serigala', 'terjang', 2.3], ['hantu', 'panggil', 2.3], ['slime', 'banting', 3.0], ['naga', 'tembak', 1.9], ['laba', 'terjang', 2.4], ['kelelawar', 'tembak', 2.6], ['ular', 'tembak', 2.2], ['jamur', 'panggil', 2.6]];
  var KEC_B = { manusia: 3.8, golem: 2.7, serigala: 4.6, hantu: 3.2, slime: 2.6, naga: 3.4, laba: 4.3, kelelawar: 4.0, ular: 3.6, jamur: 2.5 };
  var FAUNA_DATA = {
    hutan: { m: [['Slime Lumut', '#6fbf4a', 'lumut'], ['Kelelawar Rimba', '#5a4a6a', ''], ['Jamur Beracun', '#b04a4a', 'racun'], ['Serigala Hutan', '#7a7a80', 'bulu'], ['Laba-laba Pohon', '#3d4a2a', 'duri'], ['Ular Belang', '#9ab83a', ''], ['Pemburu Goblin', '#5a9a3a', 'goblin'], ['Roh Pohon', '#a8e6a0', 'daun'], ['Ent Penjaga', '#6b8a3a', 'lumut'], ['Naga Zamrud', '#2fa86b', 'tanduk']],
      b: [['Raja Goblin', '#4a8a2a', 'goblinraja'], ['Ent Tua', '#5a6b2a', 'lumut'], ['Serigala Alfa Rimba', '#8a8a90', 'bulu'], ['Roh Dryad Ratu', '#7fd69a', 'daun'], ['Raja Slime Lumut', '#3fae4a', 'mahkota'], ['Naga Rimba', '#1f8f5f', 'tanduk'], ['Ratu Laba Hitam', '#1c2a1a', 'duri'], ['Kelelawar Malam Agung', '#3a2a5a', 'tanduk'], ['Hydra Hijau', '#6a9a2a', 'duri'], ['Raja Jamur Merah', '#c0392b', 'racun']] },
    desa: { m: [['Slime Kebun', '#e0c04a', ''], ['Gagak Liar', '#2a2a30', ''], ['Jamur Ladang', '#d89a4a', 'racun'], ['Anjing Liar', '#a08a5a', 'bulu'], ['Laba Gudang', '#5a4a3a', 'duri'], ['Ular Sawah', '#7a9a4a', ''], ['Bandit Panah', '#8a5a3a', 'bandit'], ['Hantu Petani', '#cfd8dc', 'jubah'], ['Golem Orang-orangan', '#b08a4a', 'topi'], ['Naga Ladang', '#c97a3a', 'tanduk']],
      b: [['Raja Bandit', '#7a4a2a', 'banditraja'], ['Golem Lumbung', '#8a6a3a', 'zirah'], ['Serigala Penjagal', '#5a4a3a', 'bulu'], ['Hantu Tuan Tanah', '#b0bec5', 'jubah'], ['Slime Madu Raksasa', '#e6b422', 'mahkota'], ['Naga Penjarah', '#b5651d', 'tanduk'], ['Ratu Laba Gudang', '#4a3a2a', 'duri'], ['Kelelawar Lonceng', '#3a3a4a', 'tanduk'], ['Ular Pemangsa Ternak', '#8a7a2a', 'duri'], ['Raja Jamur Panen', '#c98a3a', 'racun']] },
    gua: { m: [['Slime Kristal', '#6ee7f9', 'kristal'], ['Kelelawar Gua', '#4b3a6a', ''], ['Jamur Cahaya', '#9ff0d0', 'kristal'], ['Serigala Buta', '#5a5a70', 'tulang'], ['Laba Gelap', '#2a2236', 'duri'], ['Ular Batu', '#7a7a8a', 'zirah'], ['Penambang Zombi', '#6a6a5a', 'tulang'], ['Hantu Tambang', '#b8a8ff', 'jubah'], ['Golem Batu', '#76708a', 'kristal'], ['Naga Kristal', '#8a4aff', 'kristal']],
      b: [['Raja Kurcaci Gelap', '#5a4a7a', 'kurcaci'], ['Golem Kristal Agung', '#6a5acd', 'kristal'], ['Serigala Bayangan', '#2a2a3a', 'tulang'], ['Hantu Penambang', '#9a8aff', 'jubah'], ['Slime Magma', '#ff6a3a', 'lava'], ['Naga Stalaktit', '#4a3a6a', 'tanduk'], ['Ratu Laba Kristal', '#3a2a5a', 'kristal'], ['Kelelawar Vampir', '#5a1a3a', 'tanduk'], ['Ular Besi', '#4a5a6a', 'zirah'], ['Jamur Raksasa Bercahaya', '#5af0c0', 'kristal']] },
    kastil: { m: [['Slime Besi', '#9aa0a6', 'zirah'], ['Kelelawar Menara', '#3a3a44', ''], ['Jamur Makam', '#8a7a9a', 'racun'], ['Serigala Penjaga', '#6a6a74', 'zirah'], ['Laba Penjara', '#3a3a3a', 'duri'], ['Ular Rantai', '#7a7a80', 'zirah'], ['Pemanah Kerangka', '#d8d8c8', 'tulang'], ['Hantu Ksatria', '#aab4ff', 'zirah'], ['Golem Baja', '#8a94a6', 'zirah'], ['Naga Gargoyle', '#6a6a7a', 'tanduk']],
      b: [['Ksatria Hitam', '#2a2a36', 'ksatria'], ['Golem Gerbang', '#7a8494', 'zirah'], ['Serigala Neraka', '#3a2a2a', 'api'], ['Ratu Hantu', '#cbb4ff', 'mahkota'], ['Slime Baja Raksasa', '#b0b8c0', 'zirah'], ['Naga Menara', '#5a5a6a', 'tanduk'], ['Laba Penyiksa', '#2a2a2a', 'duri'], ['Kelelawar Kegelapan', '#2a1a3a', 'tanduk'], ['Ular Rantai Raksasa', '#6a6a74', 'zirah'], ['Raja Jamur Makam', '#7a5a8a', 'racun']] },
    gurun: { m: [['Slime Pasir', '#e6c46a', 'pasir'], ['Kelelawar Gurun', '#8a6a3a', ''], ['Jamur Kaktus', '#5a9a4a', 'duri'], ['Rubah Gurun', '#d9a05a', 'bulu'], ['Kalajengking', '#b5651d', 'duri'], ['Kobra', '#c9a227', ''], ['Penyihir Pasir', '#d4a373', 'topi'], ['Hantu Mumi', '#e8dcc0', 'jubah'], ['Golem Pasir', '#c9a46a', 'pasir'], ['Naga Gurun', '#d97706', 'tanduk']],
      b: [['Firaun Terkutuk', '#d4af37', 'firaun'], ['Golem Obelisk', '#b08a50', 'pasir'], ['Serigala Anubis', '#3a3a3a', 'tulang'], ['Ratu Pasir', '#f0e0b0', 'jubah'], ['Slime Emas', '#ffd700', 'mahkota'], ['Naga Matahari', '#ff8c00', 'api'], ['Kalajengking Raja', '#8a3a1a', 'duri'], ['Kelelawar Badai', '#6a4a2a', 'tanduk'], ['Ular Sahara', '#b8860b', 'duri'], ['Jamur Oasis', '#7ab060', 'racun']] },
    rawa: { m: [['Slime Lumpur', '#6a7a3a', 'lumut'], ['Nyamuk Raksasa', '#4a5a3a', ''], ['Jamur Rawa', '#7a8a5a', 'racun'], ['Anjing Rawa', '#4a6a4a', 'duri'], ['Laba Rawa', '#2a3a2a', 'racun'], ['Ular Air', '#3a7a5a', ''], ['Dukun Rawa', '#5a7a5a', 'dukun'], ['Hantu Lampu Rawa', '#b0f0c0', 'daun'], ['Golem Lumpur', '#5a4a2a', 'lumut'], ['Naga Rawa', '#2a6a4a', 'tanduk']],
      b: [['Raja Dukun', '#4a6a3a', 'dukun'], ['Golem Gambut', '#4a3a1a', 'lumut'], ['Alfa Anjing Rawa', '#3a5a3a', 'duri'], ['Hantu Penjemput', '#8ad0a0', 'jubah'], ['Slime Racun Raksasa', '#7ab02a', 'racun'], ['Naga Kabut', '#3a7a6a', 'tanduk'], ['Ratu Laba Beracun', '#1a2a1a', 'racun'], ['Kelelawar Lintah', '#4a2a3a', 'tanduk'], ['Hydra Rawa', '#2a5a3a', 'duri'], ['Raja Jamur Rawa', '#9a7ab0', 'racun']] },
    salju: { m: [['Slime Es', '#bfe9ff', 'es'], ['Kelelawar Salju', '#dfe9f5', ''], ['Jamur Beku', '#a8d8ea', 'es'], ['Serigala Salju', '#e8eef5', 'bulu'], ['Laba Es', '#8ac0d8', 'es'], ['Ular Beku', '#9ad0e8', ''], ['Pemburu Es', '#7a9ab8', 'bulu'], ['Hantu Badai', '#cfe8ff', 'jubah'], ['Golem Es', '#9ec5e6', 'es'], ['Naga Es', '#5ab0e0', 'es']],
      b: [['Raja Beku', '#8ad0f0', 'mahkota'], ['Golem Gletser', '#7fb6d8', 'es'], ['Serigala Fenrir', '#cfd8e8', 'bulu'], ['Ratu Salju', '#e0f0ff', 'jubah'], ['Slime Beku Raksasa', '#8fd8ff', 'es'], ['Naga Blizzard', '#4a90d9', 'es'], ['Ratu Laba Es', '#6aa0c0', 'es'], ['Kelelawar Badai Es', '#b0c8e0', 'tanduk'], ['Ular Es Raksasa', '#7ab8d8', 'duri'], ['Raja Jamur Beku', '#98c8e8', 'es']] },
    tercemar: { m: [['Slime Kegelapan', '#7a2aa8', 'kristal'], ['Kelelawar Iblis', '#3a1248', 'api'], ['Jamur Kutukan', '#9a3ac0', 'racun'], ['Anjing Neraka', '#4a1a2a', 'api'], ['Laba Terkutuk', '#2a0a3a', 'duri'], ['Ular Jurang', '#6a1a7a', 'tanduk'], ['Iblis Pemanah', '#5a2a4a', 'tanduk'], ['Arwah Tercemar', '#b070ff', 'jubah'], ['Golem Obsidian', '#2a2236', 'kristal'], ['Naga Cemar', '#3a1a5a', 'duri']],
      b: [['Jenderal Iblis', '#5a1a6a', 'mahkota'], ['Golem Jurang', '#3a2a4a', 'kristal'], ['Cerberus Bayangan', '#2a1030', 'api'], ['Ratu Arwah Cemar', '#c08aff', 'jubah'], ['Slime Raja Kutukan', '#8a2be2', 'mahkota'], ['Naga Kehancuran', '#4a0a5a', 'tanduk'], ['Ratu Laba Iblis', '#3a0a3a', 'duri'], ['Vampir Purba', '#4a0a1a', 'jubah'], ['Ular Dunia Hitam', '#2a0a4a', 'tanduk'], ['Induk Jamur Cemar', '#a03ab0', 'racun']] }
  };
  var ROSTER = {};
  function roster(bm) {
    if (ROSTER[bm]) return ROSTER[bm];
    var d = FAUNA_DATA[bm] || FAUNA_DATA.hutan, r = { m: [], b: [] };
    d.m.forEach(function (a, i) { var sh = URUT_M[i]; r.m.push(jenis({ nama: a[0], warna: a[1], hias: a[2], bentuk: sh, hp: 34 + i * 15, serangan: 6 + i * 1.5, kecepatan: KEC_M[sh], ukuran: UKR_M[sh], serang: sh === 'manusia' ? 'jauh' : 'dekat', biom: [bm] }, false)); beriRank(r.m[i]); });
    d.b.forEach(function (a, i) { var p = URUT_B[i]; r.b.push(jenis({ nama: a[0], warna: a[1], hias: a[2], bentuk: p[0], pola: p[1], hp: 520 + i * 95, serangan: 16 + i * 2.4, kecepatan: KEC_B[p[0]], ukuran: p[2] }, true)); beriRank(r.b[i]); buatJurus(r.b[i], bm); });
    return (ROSTER[bm] = r);
  }
  // rawa: sarang Kraken, Ratu Naga Ular, dan Hydra
  var BOS_RAWA = [30, 12];
  function bosTahap() {
    var k = tahap - 1, rawaKini = P && biomDi(P.x, P.z) === 'rawa', idx = rawaKini ? BOS_RAWA[k % BOS_RAWA.length] : k % BOS_BARU.length;
    if (!rawaKini && BOS_BARU[idx].voxel === 'hidra') idx = (idx + 1) % BOS_BARU.length;
    while (BOS_BARU[idx].bukanBos || BOS_BARU[idx].danau) idx = (idx + 1) % BOS_BARU.length;
    var v = tipeBos(idx, Math.min(3000, BOS.hp * (1 + 0.06 * (k % 10)) * (1 + 0.3 * k)), Math.min(80, BOS.serangan * (1 + 0.08 * k)));
    return v;
  }
  // ---------- 10 bos besar: model 3D rinci, dibuat ringan untuk HP ----------
  var BOS_BARU = [
    { nama: 'Raja Kraken', voxel: 'kraken', danau: true, bar: 5, dasar: ['banting', 'panggil', 'garis', 'ledakan'], khas: ['tentakel', 'orbAir', 'plasma'], elem: 'Laut', w: 0xc77dff, warna: '#6b21a8', bentuk: 'ular', pola: 'panggil', ukuran: 3.5, kecepatan: 3.0, anak: ['Tentakel Liar', '#7e22ce', 'ular', ''] },
    { nama: 'Raksasa Golem', warna: '#78716c', bentuk: 'golem', pola: 'banting', ukuran: 2.6, kecepatan: 2.7, anak: ['Golem Kerikil', '#8a827a', 'golem', ''] },
    { nama: 'Raja Iblis', warna: '#9f1239', bentuk: 'manusia', pola: 'terjang', ukuran: 2.6, kecepatan: 3.8, anak: ['Prajurit Iblis', '#be123c', 'manusia', 'tanduk'] },
    { nama: 'Malaikat Maut', warna: '#1f2937', bentuk: 'hantu', pola: 'terjang', ukuran: 2.6, kecepatan: 3.6, anak: ['Arwah Tengkorak', '#d6d3c4', 'manusia', 'tulang'] },
    { nama: 'Raja Slime', warna: '#22c55e', bentuk: 'slime', pola: 'banting', ukuran: 2.4, kecepatan: 2.7, anak: ['Slime Pengawal', '#4ade80', 'slime', ''] },
    { nama: 'Ratu Laba-laba', warna: '#4a0d2e', bentuk: 'laba', pola: 'panggil', ukuran: 2.3, kecepatan: 4.1, anak: ['Anak Laba-laba', '#581c3c', 'laba', ''] },
    { nama: 'Titan Es', warna: '#7dd3fc', bentuk: 'golem', pola: 'tembak', ukuran: 2.7, kecepatan: 2.9, anak: ['Serpihan Es', '#9ec5e6', 'golem', 'es'] },
    { nama: 'Monster Lava', warna: '#c2410c', bentuk: 'golem', pola: 'banting', ukuran: 2.7, kecepatan: 2.8, anak: ['Bara Hidup', '#ea580c', 'slime', 'api'] },
    { nama: 'Penguasa Bayangan', warna: '#7e22ce', bentuk: 'hantu', pola: 'tembak', ukuran: 2.7, kecepatan: 3.3, anak: ['Bayangan Kecil', '#4c1d95', 'hantu', ''] },
    { nama: 'Naga Blok', warna: '#aa2222', bentuk: 'naga', pola: 'tembak', ukuran: 2.7, kecepatan: 3.4, anak: ['Anak Naga', '#dc2626', 'naga', 'api'] },
    { nama: 'Kimera', warna: '#cc8822', bentuk: 'golem', pola: 'terjang', ukuran: 2.6, kecepatan: 3.9, anak: ['Anak Kimera', '#a16207', 'serigala', ''] },
    { nama: 'Griffin', voxel: 'griffin', warna: '#ddddcc', bentuk: 'golem', pola: 'terjang', ukuran: 3.4, kecepatan: 4.0, anak: ['Elang Muda', '#a8a29e', 'kelelawar', ''] },
    { nama: 'Hydra', voxel: 'hidra', warna: '#228844', bentuk: 'golem', pola: 'tembak', ukuran: 3.8, kecepatan: 3.0, anak: ['Ular Rawa', '#15803d', 'ular', ''] },
    { nama: 'Raja Tengkorak', warna: '#eeeedd', bentuk: 'manusia', pola: 'panggil', ukuran: 2.6, kecepatan: 3.2, anak: ['Prajurit Tulang', '#d6d3c4', 'manusia', 'tulang'] },
    { nama: 'Lich', warna: '#aa44ff', bentuk: 'hantu', pola: 'tembak', ukuran: 2.6, kecepatan: 3.2, anak: ['Hantu Pelayan', '#a78bfa', 'hantu', ''] },
    { nama: 'Cyclops', warna: '#88aa44', bentuk: 'golem', pola: 'banting', ukuran: 2.7, kecepatan: 2.9, anak: ['Goblin Pengawal', '#65a30d', 'manusia', 'goblin'] },
    { nama: 'Minotaur', warna: '#4a2a1a', bentuk: 'manusia', pola: 'terjang', ukuran: 2.6, kecepatan: 3.8, anak: ['Prajurit Banteng', '#7c2d12', 'manusia', 'tanduk'] },
    { nama: 'Manusia Serigala', warna: '#4a2a1a', bentuk: 'serigala', pola: 'terjang', ukuran: 2.6, kecepatan: 4.2, anak: ['Serigala Buas', '#44403c', 'serigala', ''] },
    { nama: 'Beholder', warna: '#8833aa', bentuk: 'hantu', pola: 'tembak', ukuran: 2.6, kecepatan: 3.0, anak: ['Mata Melayang', '#a855f7', 'hantu', ''], kombo: [{ n: 'Sinar Mata', a: ['tembak', 'beruntun', 'garis'] }, { n: 'Kutukan Antisihir', a: ['perisai', 'pusaran', 'ledakan'] }, { n: 'Tatapan Memikat', a: ['lambat', 'teleport', 'tembak'] }] },
    { nama: 'Basilisk', bukanBos: true, warna: '#338833', bentuk: 'ular', pola: 'terjang', ukuran: 2.5, kecepatan: 3.9, anak: ['Kadal Racun', '#4d7c0f', 'ular', ''], kombo: [{ n: 'Tatapan Batu', a: ['lambat', 'garis', 'terjang'] }, { n: 'Gigitan Racun', a: ['terjang', 'banting', 'hujan'] }, { n: 'Cambuk Ekor', a: ['banting', 'lompat', 'amuk'] }] },
    { nama: 'Manticore', warna: '#c2761f', bentuk: 'serigala', pola: 'terjang', ukuran: 2.6, kecepatan: 4.1, anak: ['Singa Muda', '#a16207', 'serigala', ''], kombo: [{ n: 'Hujan Duri', a: ['hujan', 'beruntun', 'tembak'] }, { n: 'Raungan Teror', a: ['lambat', 'pusaran', 'terjang'] }, { n: 'Sengat Maut', a: ['lompat', 'terjang', 'ledakan'] }] },
    { nama: 'Wyvern', warna: '#2f6f4f', bentuk: 'naga', pola: 'tembak', ukuran: 2.6, kecepatan: 3.8, anak: ['Anak Wyvern', '#3f8f5f', 'naga', ''], kombo: [{ n: 'Sambaran Udara', a: ['lompat', 'garis', 'hujan'] }, { n: 'Napas Api', a: ['garis', 'pancar', 'ledakan'] }, { n: 'Sengat Racun', a: ['tembak', 'terjang', 'banting'] }] },
    { nama: 'Troll', warna: '#4a7a3a', bentuk: 'golem', pola: 'banting', ukuran: 2.7, kecepatan: 3.0, anak: ['Troll Kecil', '#5a8a4a', 'golem', ''], kombo: [{ n: 'Pukulan Gada', a: ['banting', 'banting', 'ledakan'] }, { n: 'Regenerasi', a: ['perisai', 'amuk', 'banting'] }, { n: 'Raungan Ganas', a: ['lambat', 'terjang', 'banting'] }] },
    { nama: 'Ogre', warna: '#8a7a4a', bentuk: 'golem', pola: 'banting', ukuran: 2.8, kecepatan: 2.8, anak: ['Goblin Pelayan', '#65a30d', 'manusia', 'goblin'], kombo: [{ n: 'Lempar Batu', a: ['tembak', 'hujan', 'banting'] }, { n: 'Hantaman Tanah', a: ['banting', 'pusaran', 'ledakan'] }, { n: 'Remuk', a: ['terjang', 'amuk', 'banting'] }] },
    { nama: 'Raja Kerangka', warna: '#cfcfbf', bentuk: 'manusia', pola: 'panggil', ukuran: 2.6, kecepatan: 3.3, anak: ['Kerangka Prajurit', '#d6d3c4', 'manusia', 'tulang'], kombo: [{ n: 'Bangkit Mayat', a: ['panggil', 'perisai', 'panggil'] }, { n: 'Badai Tulang', a: ['hujan', 'beruntun', 'pancar'] }, { n: 'Cengkeraman Maut', a: ['pusaran', 'terjang', 'ledakan'] }] },
    { nama: 'Raja Goblin Agung', warna: '#5a9a3a', bentuk: 'manusia', pola: 'panggil', ukuran: 2.5, kecepatan: 3.9, anak: ['Goblin Pengawal', '#65a30d', 'manusia', 'goblin'], kombo: [{ n: 'Pasukan Goblin', a: ['panggil', 'terjang', 'panggil'] }, { n: 'Serangan Licik', a: ['teleport', 'terjang', 'lompat'] }, { n: 'Teriak Perang', a: ['amuk', 'lambat', 'banting'] }] },
    { nama: 'Panglima Orc', warna: '#4a6a2a', bentuk: 'manusia', pola: 'terjang', ukuran: 2.7, kecepatan: 3.8, anak: ['Orc Muda', '#556b2f', 'manusia', ''], kombo: [{ n: 'Tebasan Massal', a: ['terjang', 'banting', 'ledakan'] }, { n: 'Lempar Kapak', a: ['tembak', 'beruntun', 'terjang'] }, { n: 'Seruan Perang', a: ['amuk', 'panggil', 'terjang'] }] },
    { nama: 'Raja Vampir', warna: '#7a1a2a', bentuk: 'manusia', pola: 'terjang', ukuran: 2.6, kecepatan: 4.0, anak: ['Kelelawar Darah', '#7f1d1d', 'kelelawar', ''], kombo: [{ n: 'Hisap Darah', a: ['pusaran', 'terjang', 'amuk'] }, { n: 'Kawanan Kelelawar', a: ['panggil', 'beruntun', 'teleport'] }, { n: 'Kabut Malam', a: ['teleport', 'lambat', 'hujan'] }] },
    { nama: 'Wraith', warna: '#3a3a5a', bentuk: 'hantu', pola: 'terjang', ukuran: 2.6, kecepatan: 3.6, anak: ['Roh Gentayangan', '#94a3b8', 'hantu', ''], kombo: [{ n: 'Sedot Nyawa', a: ['pusaran', 'garis', 'amuk'] }, { n: 'Geser Dimensi', a: ['teleport', 'teleport', 'terjang'] }, { n: 'Ratapan', a: ['lambat', 'hujan', 'pancar'] }] },
    { nama: 'Treant Kuno', warna: '#4a3a1a', bentuk: 'golem', pola: 'banting', ukuran: 2.8, kecepatan: 2.7, anak: ['Tunas Hidup', '#4d7c0f', 'jamur', ''], kombo: [{ n: 'Akar Menjerat', a: ['lambat', 'pusaran', 'banting'] }, { n: 'Tumbuh Kembali', a: ['perisai', 'panggil', 'amuk'] }, { n: 'Biji Murka', a: ['hujan', 'tembak', 'ledakan'] }] },
    { nama: 'Ratu Naga Ular', warna: '#2a7a6a', bentuk: 'ular', pola: 'tembak', ukuran: 2.6, kecepatan: 3.6, anak: ['Ular Penjaga', '#15803d', 'ular', ''], kombo: [{ n: 'Semburan Bisa', a: ['tembak', 'garis', 'hujan'] }, { n: 'Tatapan Hipnotis', a: ['lambat', 'pusaran', 'terjang'] }, { n: 'Panggil Ular', a: ['panggil', 'banting', 'beruntun'] }] },
    { nama: 'Phoenix', voxel: 'phoenix', bar: 6, dasar: ['pancar', 'ledakan', 'garis', 'hujan'], khas: ['napasApi', 'lavaGaris', 'letusMagma'], elem: 'Api', w: 0xff7a1f, warna: '#ff6a1a', bentuk: 'naga', pola: 'tembak', ukuran: 2.5, kecepatan: 4.0, anak: ['Anak Api', '#f97316', 'hantu', 'api'], kombo: [{ n: 'Badai Api', a: ['hujan', 'pancar', 'ledakan'] }, { n: 'Bangkit dari Abu', a: ['perisai', 'amuk', 'garis'] }, { n: 'Terjun Bom', a: ['lompat', 'ledakan', 'beruntun'] }] },
    { nama: 'Cerberus', voxel: 'cerberus', warna: '#4a1a1a', bentuk: 'serigala', pola: 'terjang', ukuran: 3.4, kecepatan: 4.2, anak: ['Anjing Neraka', '#7f1d1d', 'serigala', 'api'], kombo: [{ n: 'Gigit Tiga', a: ['terjang', 'terjang', 'banting'] }, { n: 'Napas Neraka', a: ['garis', 'pancar', 'hujan'] }, { n: 'Lolong Jiwa', a: ['lambat', 'pusaran', 'amuk'] }] },
    { nama: 'Laba-laba Raksasa', warna: '#2a1a3a', bentuk: 'laba', pola: 'panggil', ukuran: 2.6, kecepatan: 4.2, anak: ['Anak Laba', '#4c1d95', 'laba', ''], kombo: [{ n: 'Jaring Lengket', a: ['lambat', 'pusaran', 'terjang'] }, { n: 'Gigitan Bisa', a: ['lompat', 'terjang', 'banting'] }, { n: 'Sarang Anak', a: ['panggil', 'hujan', 'beruntun'] }] },
    { nama: 'Elemental Api', warna: '#ff4a1a', bentuk: 'golem', pola: 'tembak', ukuran: 2.6, kecepatan: 3.2, anak: ['Percikan Api', '#fb923c', 'hantu', 'api'], kombo: [{ n: 'Bola Api', a: ['tembak', 'beruntun', 'ledakan'] }, { n: 'Tubuh Membara', a: ['amuk', 'pancar', 'perisai'] }, { n: 'Gelombang Magma', a: ['garis', 'hujan', 'pancar'] }] },
    { nama: 'Raksasa Es', warna: '#9ad0f0', bentuk: 'golem', pola: 'banting', ukuran: 2.8, kecepatan: 2.8, anak: ['Serpihan Es', '#bae6fd', 'golem', 'es'], kombo: [{ n: 'Banting Beku', a: ['banting', 'lambat', 'ledakan'] }, { n: 'Hujan Es', a: ['hujan', 'tembak', 'beruntun'] }, { n: 'Longsor Salju', a: ['pusaran', 'pancar', 'banting'] }] },
    { nama: 'Ksatria Maut', warna: '#222233', bentuk: 'manusia', pola: 'terjang', ukuran: 2.6, kecepatan: 3.7, anak: ['Prajurit Tulang', '#d6d3c4', 'manusia', 'tulang'], kombo: [{ n: 'Tebasan Maut', a: ['terjang', 'terjang', 'ledakan'] }, { n: 'Aura Terkutuk', a: ['perisai', 'pusaran', 'amuk'] }, { n: 'Tebas Nekro', a: ['garis', 'teleport', 'banting'] }] },
    { nama: 'Kura-kura Naga', warna: '#2a6a5a', bentuk: 'golem', pola: 'banting', ukuran: 2.8, kecepatan: 2.6, anak: ['Kepiting Laut', '#0e7490', 'laba', ''], kombo: [{ n: 'Napas Uap', a: ['garis', 'pancar', 'hujan'] }, { n: 'Cangkang Baja', a: ['perisai', 'banting', 'amuk'] }, { n: 'Pusaran Laut', a: ['pusaran', 'lambat', 'ledakan'] }] }
    ,
    { nama: 'Monster Raksasa', warna: '#7f1d1d', bentuk: 'manusia', pola: 'terjang', ukuran: 4.8, kecepatan: 2.5, anak: ['Imp Neraka', '#be123c', 'hantu', ''], dasar: ['terjang', 'banting'], khas: ['napasApi', 'raungan', 'retakan'], elem: 'Neraka', w: 0xff3b1a },
    { nama: 'Golem Salju Abadi', warna: '#9ad0f0', bentuk: 'golem', pola: 'banting', ukuran: 4.8, kecepatan: 2.4, anak: ['Serpihan Es', '#bae6fd', 'golem', 'es'], dasar: ['banting', 'lambat'], khas: ['esBeku', 'duriEs', 'salju'], elem: 'Es', w: 0x9fdcff },
    { nama: 'Golem Magma Purba', warna: '#ea580c', bentuk: 'golem', pola: 'banting', ukuran: 4.8, kecepatan: 2.4, anak: ['Percikan Lava', '#f97316', 'slime', ''], dasar: ['banting', 'garis'], khas: ['batuPanas', 'lavaGaris', 'letusMagma'], elem: 'Magma', w: 0xff6a00 },
    { nama: 'Golem Tanah Kuno', warna: '#8a6a42', bentuk: 'golem', pola: 'banting', ukuran: 4.8, kecepatan: 2.3, anak: ['Golem Kerikil', '#8a827a', 'golem', ''], dasar: ['banting', 'hujan'], khas: ['gempa', 'longsor', 'akarTanah'], elem: 'Tanah', w: 0xb08850 },
    { nama: 'Golem Badai', warna: '#6366f1', bentuk: 'hantu', pola: 'tembak', ukuran: 4.8, kecepatan: 2.6, anak: ['Percikan Petir', '#a5b4fc', 'hantu', ''], dasar: ['tembak', 'beruntun'], khas: ['badaiPetir', 'kilat', 'angin'], elem: 'Petir', w: 0xfff27a },
    { nama: 'Hantu Raksasa', warna: '#67e8f9', bentuk: 'hantu', pola: 'terjang', ukuran: 4.8, kecepatan: 2.8, anak: ['Arwah Kecil', '#cfe8ff', 'hantu', ''], dasar: ['teleport', 'pancar'], khas: ['jerit', 'sedot', 'arwah'], elem: 'Arwah', w: 0x88ffff },
    { nama: 'Golem Samudra', warna: '#2563eb', bentuk: 'golem', pola: 'tembak', ukuran: 4.8, kecepatan: 2.4, anak: ['Tetes Air', '#38bdf8', 'slime', ''], dasar: ['tembak', 'lambat'], khas: ['tsunami', 'gelembung', 'hujanAir'], elem: 'Air', w: 0x38bdf8 }
  ];
  var rakitBos = (function (T) {
    var gudang = {}, bahanIni = {}, X = {}, k;
    for (k in T) X[k] = T[k];
    function hemat(nama, ubah) { X[nama] = function () { var a = [].slice.call(arguments); ubah(a); return new (Function.prototype.bind.apply(T[nama], [null].concat(a)))(); }; }
    function sg(a, i, min) { if (a[i] !== undefined) a[i] = Math.max(min, Math.ceil(a[i] / 2)); }
    hemat('SphereGeometry', function (a) { sg(a, 1, 8); sg(a, 2, 6); });
    hemat('TorusGeometry', function (a) { sg(a, 2, 5); sg(a, 3, 8); });
    hemat('LatheGeometry', function (a) { sg(a, 1, 10); });
    hemat('DodecahedronGeometry', function (a) { a[1] = 0; });
    X.MeshStandardMaterial = function (o) {
      var p = { color: o.color, transparent: !!o.transparent, opacity: o.opacity === undefined ? 1 : o.opacity }; if (o.side !== undefined) p.side = o.side;
      var m = new T.MeshLambertMaterial(p); if (o.emissive !== undefined) m.emissive.setHex(o.emissive).multiplyScalar(Math.min(1.5, o.emissiveIntensity === undefined ? 1 : o.emissiveIntensity)); return m;
    };
    X.PointLight = function () { var o = new T.Object3D(); o.intensity = 0; return o; };
    var bangun = (function (THREE) {
    function sama(o) { var kk = JSON.stringify(o); return bahanIni[kk] || (bahanIni[kk] = o); }
    function mat(color, opts) { var o = { color: color, roughness: 0.6, metalness: 0.2 }, i; for (i in opts || {}) o[i] = opts[i]; var kk = 'm' + JSON.stringify(o); return bahanIni[kk] || (bahanIni[kk] = new THREE.MeshStandardMaterial(o)); }
    function glow(color) { var kk = 'g' + color; return bahanIni[kk] || (bahanIni[kk] = new THREE.MeshBasicMaterial({ color: color })); }
    function add(parent, geo, material, x, y, z) { var m = new THREE.Mesh(geo, material); m.position.set(x || 0, y || 0, z || 0); parent.add(m); return m; }
    function tube(pts, r, seg) { return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(function (p) { return new THREE.Vector3(p[0], p[1], p[2]); })), Math.ceil((seg || 16) / 2), r, 6, false); }
    function buildDragon() {
      const g = new THREE.Group();
      const scaleM = mat(0x8a1515, { roughness: 0.45, metalness: 0.55, emissive: 0x2a0505, emissiveIntensity: 0.45 });
      const darkM  = mat(0x2a0505, { roughness: 0.55, metalness: 0.45 });
      const bellyM = mat(0xffaa44, { roughness: 0.3, metalness: 0.4, emissive: 0xff6600, emissiveIntensity: 0.55 });
      const hornM  = mat(0x161616, { roughness: 0.28, metalness: 0.75 });
      const clawM  = mat(0x0a0a0a, { roughness: 0.2, metalness: 0.9 });
      const eyeM   = glow(0xffcc00, 3);
      const nostM  = glow(0xff5500, 2.5);
      const body = add(g, new THREE.SphereGeometry(1, 32, 24), scaleM, 0, 1.2, 0);
      body.scale.set(1.2, 1.0, 1.9);
      const belly = add(g, new THREE.SphereGeometry(0.9, 24, 16), bellyM, 0, 0.85, 0.15);
      belly.scale.set(0.85, 0.7, 1.6);
      add(g, tube([[0,2.0,0.8],[0,2.6,1.4],[0,3.0,2.1],[0,3.0,2.8]], 0.42, 24), scaleM);
      const head = new THREE.Group();
      head.position.set(0, 3.0, 2.8);
      const skull = add(head, new THREE.SphereGeometry(0.5, 20, 16), scaleM);
      skull.scale.set(1, 0.85, 1.2);
      add(head, new THREE.BoxGeometry(0.55, 0.3, 0.9), scaleM, 0, 0.05, 0.75);
      add(head, new THREE.BoxGeometry(0.4, 0.25, 0.3), scaleM, 0, 0.05, 1.25);
      const jaw = add(head, new THREE.BoxGeometry(0.5, 0.2, 0.85), darkM, 0, -0.3, 0.7);
      jaw.rotation.x = 0.15;
      for (let i = 0; i < 4; i++) {
        const t = add(head, new THREE.ConeGeometry(0.04, 0.15, 4), clawM, -0.15 + i * 0.1, -0.13, 0.85 + (i % 2 ? 0.15 : 0));
        t.rotation.x = Math.PI;
      }
      for (const s of [-1, 1]) {
        add(head, new THREE.SphereGeometry(0.09, 12, 10), eyeM, s * 0.28, 0.12, 0.4);
        const brow = add(head, new THREE.BoxGeometry(0.24, 0.07, 0.14), darkM, s * 0.28, 0.22, 0.4);
        brow.rotation.z = -s * 0.25;
        add(head, new THREE.SphereGeometry(0.05, 8, 8), nostM, s * 0.12, 0.08, 1.35);
        add(head, tube([[s*0.25,0.4,-0.1],[s*0.4,0.85,-0.3],[s*0.45,1.3,-0.6],[s*0.35,1.6,-1.0]], 0.09, 16), hornM);
        const tip = add(head, new THREE.ConeGeometry(0.09, 0.25, 6), hornM, s * 0.35, 1.7, -1.1);
        tip.rotation.x = -0.5;
        const cheek = add(head, new THREE.ConeGeometry(0.07, 0.25, 4), hornM, s * 0.42, -0.1, 0.2);
        cheek.rotation.z = -s * 1.3;
      }
      g.add(head);
      function makeWing(side) {
        const wg = new THREE.Group();
        wg.position.set(side * 0.9, 2.0, 0.3);
        const shape = new THREE.Shape();
        shape.moveTo(0, 0);
        shape.quadraticCurveTo(side * 1.2, -0.5, side * 2.8, -0.4);
        shape.quadraticCurveTo(side * 2.2, -0.1, side * 2.5, 0.2);
        shape.quadraticCurveTo(side * 1.9, 0.5, side * 2.0, 1.0);
        shape.quadraticCurveTo(side * 1.3, 0.9, side * 1.2, 1.5);
        shape.quadraticCurveTo(side * 0.6, 1.0, 0, 1.2);
        shape.lineTo(0, 0);
        const memMat = new THREE.MeshStandardMaterial({
          color: 0x2a0505, roughness: 0.75, metalness: 0.2,
          side: THREE.DoubleSide, emissive: 0x3a0808, emissiveIntensity: 0.5
        });
        const membrane = new THREE.Mesh(new THREE.ShapeGeometry(shape), memMat);
        membrane.rotation.x = -Math.PI / 2;
        wg.add(membrane);
        const tips = [[side*2.8,-0.4],[side*2.5,0.2],[side*2.0,1.0],[side*1.2,1.5]];
        tips.forEach(([tx, ty]) => {
          const len = Math.hypot(tx, ty);
          const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, len, 6), darkM);
          bone.position.set(tx / 2, 0, -ty / 2);
          bone.rotation.set(Math.PI / 2, Math.atan2(tx, -ty), 0);
          wg.add(bone);
        });
        return wg;
      }
      const wingR = makeWing(1);  wingR.rotation.z = 0.4;  g.add(wingR);
      const wingL = makeWing(-1); wingL.rotation.z = -0.4; g.add(wingL);
      add(g, tube([[0,1.0,-1.6],[0,0.7,-2.5],[0.3,0.3,-3.4],[0.8,-0.2,-4.2],[1.3,-0.6,-4.8]], 0.28, 36), scaleM);
      const spade = add(g, new THREE.ConeGeometry(0.35, 0.75, 4), darkM, 1.55, -0.75, -5.15);
      spade.rotation.x = Math.PI / 2;
      spade.rotation.z = 0.4;
      spade.scale.set(1, 1, 0.6);
      for (let i = 0; i < 7; i++) {
        const t = i / 6;
        const sp = add(g, new THREE.ConeGeometry(0.1, 0.32, 4), hornM, 0, 2.35 - t * 0.85, 0.55 - t * 1.6);
        sp.rotation.x = -0.3;
      }
      const legDefs = [
        [-0.75, 0.5, 0.7], [0.75, 0.5, 0.7],
        [-0.75, 0.3, -0.9], [0.75, 0.3, -0.9]
      ];
      legDefs.forEach(([x, y, z]) => {
        const upper = add(g, new THREE.CylinderGeometry(0.2, 0.16, 0.7, 8), scaleM, x, y, z);
        upper.rotation.x = 0.35;
        add(g, new THREE.SphereGeometry(0.16, 10, 8), darkM, x, y - 0.35, z + 0.18);
        const lower = add(g, new THREE.CylinderGeometry(0.15, 0.11, 0.55, 8), scaleM, x, y - 0.6, z + 0.22);
        lower.rotation.x = -0.15;
        const foot = add(g, new THREE.SphereGeometry(0.16, 10, 8), darkM, x, y - 0.88, z + 0.28);
        foot.scale.set(1, 0.6, 1.3);
        for (let c = -1; c <= 1; c++) {
          const claw = add(g, new THREE.ConeGeometry(0.04, 0.18, 4), clawM, x + c * 0.08, y - 0.95, z + 0.42);
          claw.rotation.x = Math.PI / 2;
        }
      });
      const fireBreath = new THREE.Mesh(
        new THREE.ConeGeometry(0.35, 1.5, 10, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xff4400, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false })
      );
      fireBreath.position.set(0, 3.05, 4.8);
      fireBreath.rotation.x = Math.PI / 2;
      g.add(fireBreath);
      const mouthGlow = new THREE.PointLight(0xff4400, 2.5, 8);
      mouthGlow.position.set(0, 3.0, 3.5);
      g.add(mouthGlow);
      g.userData.animate = (t) => {
        const flap = Math.sin(t * 1.5) * 0.15;
        wingR.rotation.z = 0.4 + flap;
        wingL.rotation.z = -(0.4 + flap);
        const pulse = 0.5 + Math.sin(t * 4) * 0.5;
        fireBreath.scale.set(0.8 + pulse * 0.5, 0.8 + pulse * 0.5, 1 + pulse * 0.4);
        fireBreath.material.opacity = 0.35 + pulse * 0.45;
        mouthGlow.intensity = 2 + pulse * 2.5;
      };
      return g;
    }
    function buildKraken() {
      const g = new THREE.Group();
      const purpleM = mat(0x4a1a66, { roughness: 0.4, metalness: 0.4, emissive: 0x110022, emissiveIntensity: 0.5 });
      const darkM   = mat(0x1a0522, { roughness: 0.5, metalness: 0.4 });
      const glowM   = glow(0x44ffaa, 2.5);
      const eyeW    = mat(0xffffff, { emissive: 0x888888, emissiveIntensity: 0.5 });
      const eyeB    = mat(0x000000);
      const mantlePts = [
        new THREE.Vector2(0, 0),
        new THREE.Vector2(0.5, 0.1),
        new THREE.Vector2(1.1, 0.5),
        new THREE.Vector2(1.5, 1.3),
        new THREE.Vector2(1.5, 2.3),
        new THREE.Vector2(1.1, 3.2),
        new THREE.Vector2(0.5, 3.7),
        new THREE.Vector2(0, 3.85)
      ];
      const mantle = add(g, new THREE.LatheGeometry(mantlePts, 32), purpleM, 0, 0.8, 0);
      for (const s of [-1, 1]) {
        add(g, new THREE.SphereGeometry(0.32, 16, 12), eyeW, s * 0.55, 2.4, 1.0);
        add(g, new THREE.SphereGeometry(0.16, 12, 10), eyeB, s * 0.55, 2.4, 1.25);
      }
      const beak = add(g, new THREE.ConeGeometry(0.3, 0.7, 6), darkM, 0, 1.0, 0);
      beak.rotation.x = Math.PI;
      beak.scale.set(1, 1, 0.7);
      const tentacles = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const bx = Math.cos(a) * 0.9;
        const bz = Math.sin(a) * 0.9;
        const curvePts = [
          [bx, 0.9, bz],
          [bx * 1.5, 0.3, bz * 1.5],
          [bx * 2.2, -0.7, bz * 2.2],
          [bx * 2.5, -1.7, bz * 2.5],
          [bx * 2.2, -2.4, bz * 2.2]
        ];
        const tent = add(g, tube(curvePts, 0.22, 30), purpleM);
        tentacles.push(tent);
        const curve = new THREE.CatmullRomCurve3(curvePts.map(p => new THREE.Vector3(...p)));
        for (let j = 1; j < 6; j++) {
          const p = curve.getPoint(j / 6);
          add(g, new THREE.SphereGeometry(0.11, 8, 8), glowM, p.x, p.y, p.z);
        }
      }
      g.userData.animate = (t) => {
        tentacles.forEach((tent, i) => {
          tent.rotation.y = Math.sin(t * 1.4 + i * 0.8) * 0.18;
          tent.rotation.x = Math.sin(t * 1.1 + i * 0.6) * 0.12;
        });
      };
      return g;
    }
    function buildGolem() {
      const g = new THREE.Group();
      const rockM  = mat(0x565666, { roughness: 0.95, metalness: 0.15 });
      const rockD  = mat(0x2a2a35, { roughness: 0.95, metalness: 0.1 });
      const lavaM  = glow(0xff7700, 3);
      const crysM  = mat(0xff5522, { roughness: 0.2, metalness: 0.6, emissive: 0xff2200, emissiveIntensity: 1.5 });
      const torso = add(g, new THREE.DodecahedronGeometry(1.7, 1), rockM, 0, 0.6, 0);
      torso.scale.set(1.3, 1.1, 1.0);
      for (let i = 0; i < 3; i++) {
        add(g, new THREE.BoxGeometry(0.08, 0.7, 0.05), lavaM, -0.5 + i * 0.5, 0.7, 1.1);
      }
      const head = add(g, new THREE.DodecahedronGeometry(0.85, 1), rockD, 0, 2.4, 0.2);
      head.scale.set(1.1, 0.95, 1);
      for (const s of [-1, 1]) {
        add(g, new THREE.BoxGeometry(0.24, 0.1, 0.08), lavaM, s * 0.28, 2.5, 0.95);
      }
      for (const s of [-1, 1]) {
        add(g, new THREE.DodecahedronGeometry(0.9, 1), rockD, s * 1.7, 1.3, 0);
        const c1 = add(g, new THREE.ConeGeometry(0.22, 0.9, 6), crysM, s * 1.7, 2.4, 0);
        c1.rotation.z = s * 0.3;
        const c2 = add(g, new THREE.ConeGeometry(0.16, 0.7, 6), crysM, s * 1.9, 2.1, 0.4);
        c2.rotation.z = s * 0.5;
      }
      for (const s of [-1, 1]) {
        const upper = add(g, new THREE.DodecahedronGeometry(0.7, 1), rockM, s * 2.0, 0.3, 0);
        upper.rotation.z = s * 0.2;
        const fore = add(g, new THREE.DodecahedronGeometry(0.85, 1), rockD, s * 2.5, -0.9, 0.3);
        fore.scale.set(1.0, 1.2, 0.9);
        for (let f = -1; f <= 1; f++) {
          add(g, new THREE.DodecahedronGeometry(0.18, 0), rockM, s * 2.6 + f * 0.25, -1.9, 0.55);
        }
      }
      for (const s of [-1, 1]) {
        add(g, new THREE.DodecahedronGeometry(0.65, 1), rockM, s * 0.6, -1.0, 0);
        add(g, new THREE.DodecahedronGeometry(0.75, 1), rockD, s * 0.7, -2.2, 0.2);
      }
      g.userData.animate = (t) => {
        torso.rotation.z = Math.sin(t * 1.5) * 0.02;
        head.position.y = 2.4 + Math.sin(t * 2) * 0.05;
      };
      return g;
    }
    function buildDemon() {
      const g = new THREE.Group();
      const skinM = mat(0xaa1818, { roughness: 0.45, metalness: 0.4, emissive: 0x220000, emissiveIntensity: 0.4 });
      const darkM = mat(0x2a0202, { roughness: 0.6, metalness: 0.3 });
      const hornM = mat(0x0a0a0a, { roughness: 0.25, metalness: 0.85 });
      const glowM = glow(0xffcc00, 3);
      const eyeM  = glow(0xff2200, 3.5);
      const capeM = new THREE.MeshStandardMaterial({ color: 0x1a0000, roughness: 0.8, metalness: 0.2, side: THREE.DoubleSide, emissive: 0x220000, emissiveIntensity: 0.5 });
      const torso = add(g, new THREE.SphereGeometry(1.0, 24, 18), skinM, 0, 0.7, 0);
      torso.scale.set(1.15, 1.4, 0.85);
      add(g, new THREE.SphereGeometry(0.25, 12, 10), glowM, 0, 1.0, 0.8);
      for (let i = 0; i < 3; i++) {
        add(g, new THREE.SphereGeometry(0.18, 10, 8), darkM, -0.2, 0.3 - i * 0.28, 0.85);
        add(g, new THREE.SphereGeometry(0.18, 10, 8), darkM, 0.2, 0.3 - i * 0.28, 0.85);
      }
      const head = add(g, new THREE.SphereGeometry(0.6, 20, 16), skinM, 0, 2.4, 0.05);
      head.scale.set(1, 1.1, 1);
      for (const s of [-1, 1]) {
        add(g, new THREE.SphereGeometry(0.1, 10, 8), eyeM, s * 0.22, 2.5, 0.55);
        const brow = add(g, new THREE.BoxGeometry(0.28, 0.09, 0.14), darkM, s * 0.22, 2.62, 0.55);
        brow.rotation.z = -s * 0.4;
      }
      const mouth = add(g, new THREE.TorusGeometry(0.22, 0.04, 8, 16, Math.PI), darkM, 0, 2.25, 0.55);
      mouth.rotation.x = Math.PI;
      mouth.rotation.z = Math.PI;
      for (const s of [-1, 1]) {
        add(g, tube([[s*0.3,2.9,0.1],[s*0.5,3.4,0],[s*0.55,3.9,-0.3],[s*0.4,4.3,-0.7]], 0.1, 16), hornM);
        const tip = add(g, new THREE.ConeGeometry(0.1, 0.3, 6), hornM, s * 0.4, 4.45, -0.8);
        tip.rotation.x = -0.5;
      }
      const capeShape = new THREE.Shape();
      capeShape.moveTo(-1.2, 0);
      capeShape.quadraticCurveTo(-1.6, -1.5, -1.0, -3);
      capeShape.lineTo(0, -3.3);
      capeShape.lineTo(1.0, -3);
      capeShape.quadraticCurveTo(1.6, -1.5, 1.2, 0);
      capeShape.lineTo(0, 0.3);
      capeShape.lineTo(-1.2, 0);
      const cape = add(g, new THREE.ExtrudeGeometry(capeShape, { depth: 0.1, bevelEnabled: false }), capeM, 0, 1.5, -1.1);
      cape.rotation.x = -0.1;
      for (const s of [-1, 1]) {
        add(g, tube([[s*1.1,1.4,0],[s*1.5,0.7,0.2],[s*1.7,0.0,0.3]], 0.24, 12), skinM);
        for (let c = -1; c <= 1; c++) {
          const claw = add(g, new THREE.ConeGeometry(0.07, 0.3, 4), hornM, s * 1.8 + c * 0.1, -0.4, 0.5);
          claw.rotation.x = 0.5;
        }
      }
      for (const s of [-1, 1]) {
        add(g, tube([[s*0.5,-0.3,0],[s*0.55,-1.5,0.1],[s*0.6,-2.4,0.2]], 0.3, 12), skinM);
        const hoof = add(g, new THREE.CylinderGeometry(0.35, 0.4, 0.4, 8), darkM, s * 0.6, -2.7, 0.2);
      }
      add(g, tube([[0,-0.3,-0.5],[0,-0.8,-1.3],[-0.3,-1.3,-2.0],[-0.7,-1.6,-2.4]], 0.18, 16), skinM);
      const tailTip = add(g, new THREE.ConeGeometry(0.25, 0.5, 4), darkM, -0.85, -1.75, -2.55);
      tailTip.rotation.x = 1.2;
      g.userData.animate = (t) => {
        torso.scale.y = 1.4 + Math.sin(t * 2) * 0.03;
        cape.rotation.x = -0.1 + Math.sin(t * 1.5) * 0.05;
      };
      return g;
    }
    function buildReaper() {
      const g = new THREE.Group();
      const cloakM = mat(0x0d0d1a, { roughness: 0.9, metalness: 0.15, emissive: 0x080820, emissiveIntensity: 0.3 });
      const cloakL = mat(0x1a1a2e, { roughness: 0.85, metalness: 0.2 });
      const boneM  = mat(0xddddcc, { roughness: 0.65, metalness: 0.15 });
      const glowM  = glow(0x66ff99, 3);
      const steelM = mat(0xcccccc, { roughness: 0.15, metalness: 0.95 });
      const woodM  = mat(0x3a2000, { roughness: 0.85, metalness: 0.1 });
      const robePts = [
        new THREE.Vector2(1.5, 0),
        new THREE.Vector2(1.4, 0.5),
        new THREE.Vector2(1.2, 1.5),
        new THREE.Vector2(1.0, 2.5),
        new THREE.Vector2(0.85, 3.2),
        new THREE.Vector2(0.6, 3.5)
      ];
      add(g, new THREE.LatheGeometry(robePts, 32), cloakM, 0, -0.5, 0);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        add(g, new THREE.ConeGeometry(0.15, 2.5, 4), cloakL, Math.cos(a) * 1.2, 0.7, Math.sin(a) * 1.2);
      }
      const hoodPts = [
        new THREE.Vector2(0.9, 0),
        new THREE.Vector2(0.85, 0.5),
        new THREE.Vector2(0.7, 1.0),
        new THREE.Vector2(0.4, 1.35),
        new THREE.Vector2(0, 1.5)
      ];
      add(g, new THREE.LatheGeometry(hoodPts, 24), cloakM, 0, 2.7, 0);
      add(g, new THREE.SphereGeometry(0.5, 20, 16), boneM, 0, 3.5, 0.25);
      add(g, new THREE.BoxGeometry(0.4, 0.15, 0.3), boneM, 0, 3.1, 0.35);
      for (const s of [-1, 1]) {
        add(g, new THREE.SphereGeometry(0.12, 12, 10), glowM, s * 0.18, 3.55, 0.6);
      }
      for (const s of [-1, 1]) {
        add(g, tube([[s*1.1,2.8,0],[s*1.4,2.0,0.2],[s*1.5,1.2,0.4]], 0.08, 12), boneM);
        for (let f = -1; f <= 1; f++) {
          add(g, new THREE.CylinderGeometry(0.03, 0.03, 0.35, 6), boneM, s * 1.5 + f * 0.1, 0.9, 0.5);
        }
      }
      const staff = add(g, new THREE.CylinderGeometry(0.07, 0.09, 5, 8), woodM, 1.7, 1.3, 0.4);
      staff.rotation.z = 0.25;
      const bladeShape = new THREE.Shape();
      bladeShape.moveTo(0, 0);
      bladeShape.quadraticCurveTo(1.0, 0.6, 1.8, 0.2);
      bladeShape.quadraticCurveTo(0.9, 0.15, 0.2, -0.25);
      bladeShape.lineTo(0, 0);
      const blade = add(g, new THREE.ExtrudeGeometry(bladeShape, { depth: 0.06, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02 }), steelM, 2.05, 3.4, 0.35);
      blade.rotation.z = -0.4;
      blade.rotation.y = -0.3;
      g.userData.animate = (t) => {
        g.children[0].rotation.y = Math.sin(t * 1.2) * 0.02;
      };
      return g;
    }
    function buildSlime() {
      const g = new THREE.Group();
      const slimeM = new THREE.MeshStandardMaterial({
        color: 0x33cc55, roughness: 0.1, metalness: 0.15,
        transparent: true, opacity: 0.82,
        emissive: 0x22aa22, emissiveIntensity: 0.5
      });
      const innerM = new THREE.MeshStandardMaterial({
        color: 0x66ff88, roughness: 0.05, metalness: 0.2,
        transparent: true, opacity: 0.6, emissive: 0x44dd66, emissiveIntensity: 1
      });
      const goldM  = mat(0xffcc00, { metalness: 1, roughness: 0.15, emissive: 0x553300, emissiveIntensity: 0.6 });
      const darkM  = mat(0x113311);
      const whiteM = mat(0xffffff);
      const body = add(g, new THREE.SphereGeometry(1.7, 32, 24), slimeM, 0, -0.3, 0);
      body.scale.set(1.25, 0.9, 1.25);
      body.castShadow = false;
      for (let i = 0; i < 6; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * 0.8;
        add(g, new THREE.SphereGeometry(0.15 + Math.random() * 0.15, 10, 8), innerM,
            Math.cos(a) * r, -0.3 + Math.random() * 0.8, Math.sin(a) * r);
      }
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const c = add(g, new THREE.ConeGeometry(0.2, 0.65, 6), goldM, Math.cos(a) * 0.7, 1.3, Math.sin(a) * 0.7);
        c.rotation.z = Math.cos(a) * 0.3;
        c.rotation.x = Math.sin(a) * 0.3;
        add(g, new THREE.SphereGeometry(0.08, 10, 8), mat(0xff1144, { metalness: 1, roughness: 0.1, emissive: 0xaa0022, emissiveIntensity: 1.5 }), Math.cos(a) * 0.7, 1.7, Math.sin(a) * 0.7);
      }
      for (const s of [-1, 1]) {
        add(g, new THREE.SphereGeometry(0.28, 16, 12), whiteM, s * 0.5, 0.4, 1.3);
        add(g, new THREE.SphereGeometry(0.14, 12, 10), darkM, s * 0.5, 0.4, 1.55);
      }
      const mouth = add(g, new THREE.TorusGeometry(0.28, 0.05, 8, 16, Math.PI), darkM, 0, -0.15, 1.35);
      mouth.rotation.x = Math.PI;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.5;
        const sm = add(g, new THREE.SphereGeometry(0.45, 16, 12), slimeM, Math.cos(a) * 2.5, -1.5, Math.sin(a) * 2.5);
        sm.scale.set(1.2, 0.75, 1.2);
        sm.castShadow = false;
        add(g, new THREE.SphereGeometry(0.08, 8, 8), darkM, Math.cos(a) * 2.5 - 0.15, -1.3, Math.sin(a) * 2.5 + 0.25);
        add(g, new THREE.SphereGeometry(0.08, 8, 8), darkM, Math.cos(a) * 2.5 + 0.15, -1.3, Math.sin(a) * 2.5 + 0.25);
      }
      g.userData.animate = (t) => {
        body.scale.y = 0.9 + Math.sin(t * 3) * 0.05;
        body.scale.x = 1.25 - Math.sin(t * 3) * 0.03;
        body.scale.z = 1.25 - Math.sin(t * 3) * 0.03;
      };
      return g;
    }
    function buildSpider() {
      const g = new THREE.Group();
      const darkM = mat(0x1a0a1a, { roughness: 0.55, metalness: 0.5, emissive: 0x110011, emissiveIntensity: 0.5 });
      const redM  = mat(0x660000, { roughness: 0.5, metalness: 0.4, emissive: 0x330000, emissiveIntensity: 0.6 });
      const eyeM  = glow(0xff2222, 3);
      const fangM = mat(0xeeeedd, { roughness: 0.3, metalness: 0.6 });
      const hairM = mat(0x2a001a);
      const abdomen = add(g, new THREE.SphereGeometry(1.5, 24, 18), darkM, 0, 0.7, -1.8);
      abdomen.scale.set(1.05, 0.95, 1.2);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const r = 1.5;
        const sp = add(g, new THREE.ConeGeometry(0.08, 0.4, 4), hairM,
            Math.cos(a) * r * 0.9, 0.7 + Math.sin(i) * 0.6, -1.8 + Math.sin(a) * r * 0.9);
        sp.rotation.x = Math.sin(a) * 0.6;
        sp.rotation.z = Math.cos(a) * 0.6;
      }
      for (let i = 0; i < 2; i++) {
        add(g, new THREE.SphereGeometry(0.25, 12, 10), redM, 0, 0.7 + (i === 0 ? 0.3 : -0.3), -1.8);
      }
      add(g, new THREE.SphereGeometry(0.9, 20, 14), darkM, 0, 0.4, 0.3);
      const head = add(g, new THREE.SphereGeometry(0.65, 20, 14), darkM, 0, 0.1, 1.3);
      head.scale.set(1.1, 0.9, 1);
      for (const s of [-1, 1]) {
        add(g, new THREE.SphereGeometry(0.12, 12, 10), eyeM, s * 0.25, 0.25, 1.85);
      }
      for (const [x, y] of [[-0.4,0.15],[0.4,0.15],[-0.15,0.15],[0.15,0.15],[-0.3,0.05],[0.3,0.05]]) {
        add(g, new THREE.SphereGeometry(0.06, 8, 8), eyeM, x, y, 1.85);
      }
      for (const s of [-1, 1]) {
        const f = add(g, new THREE.ConeGeometry(0.1, 0.45, 5), fangM, s * 0.15, -0.25, 1.85);
        f.rotation.x = Math.PI;
        f.rotation.z = -s * 0.1;
      }
      for (const s of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const zOffset = -0.7 + i * 0.65;
          const angleSpread = 0.3 + (i * 0.15);
          const up = add(g, new THREE.CylinderGeometry(0.1, 0.14, 1.3, 6), darkM,
              s * 1.2, 0.8, zOffset);
          up.rotation.z = s * 1.1;
          up.rotation.x = -angleSpread;
          add(g, new THREE.SphereGeometry(0.16, 10, 8), redM,
              s * 2.1, 1.35, zOffset + angleSpread * 0.4);
          const lo = add(g, new THREE.CylinderGeometry(0.07, 0.11, 1.6, 6), darkM,
              s * 2.7, 0.55, zOffset + angleSpread * 0.8);
          lo.rotation.z = s * 0.35;
          const tip = add(g, new THREE.ConeGeometry(0.09, 0.4, 5), darkM,
              s * 3.0, -0.45, zOffset + angleSpread * 1.1);
          tip.rotation.x = Math.PI;
        }
      }
      g.userData.animate = (t) => {
        abdomen.rotation.x = Math.sin(t * 1.5) * 0.03;
        head.position.y = 0.1 + Math.sin(t * 2) * 0.03;
      };
      return g;
    }
    function buildIce() {
      const g = new THREE.Group();
      const iceM  = new THREE.MeshStandardMaterial({
        color: 0x88ddff, roughness: 0.08, metalness: 0.35,
        transparent: true, opacity: 0.86,
        emissive: 0x2266aa, emissiveIntensity: 0.7
      });
      const iceD  = mat(0x336699, { roughness: 0.15, metalness: 0.55 });
      const glowM = glow(0xaaffff, 3);
      const coreM = glow(0x66eeff, 4);
      const core = add(g, new THREE.OctahedronGeometry(1.6), iceM, 0, 0.3, 0);
      core.scale.set(0.95, 1.5, 0.95);
      add(g, new THREE.OctahedronGeometry(0.45), coreM, 0, 0.5, 0);
      const head = add(g, new THREE.OctahedronGeometry(0.75), iceD, 0, 2.6, 0);
      head.scale.set(0.95, 1.3, 0.95);
      for (const s of [-1, 1]) {
        add(g, new THREE.SphereGeometry(0.12, 10, 8), glowM, s * 0.28, 2.7, 0.55);
      }
      for (const s of [-1, 1]) {
        add(g, new THREE.OctahedronGeometry(0.7), iceM, s * 1.7, 1.6, 0);
        for (let i = 0; i < 3; i++) {
          const sp = add(g, new THREE.ConeGeometry(0.12, 0.9, 5), glowM,
              s * (1.7 + i * 0.15), 2.4, -0.3 + i * 0.3);
          sp.rotation.z = s * (0.2 + i * 0.15);
        }
      }
      for (const s of [-1, 1]) {
        add(g, tube([[s*1.5,1.2,0],[s*2.2,0.4,0.2],[s*2.5,-0.5,0.3]], 0.28, 14), iceM);
        for (let f = -1; f <= 1; f++) {
          const ic = add(g, new THREE.ConeGeometry(0.09, 0.7, 4), glowM,
              s * 2.6 + f * 0.15, -1.0, 0.45);
          ic.rotation.x = Math.PI;
        }
      }
      for (const s of [-1, 1]) {
        add(g, new THREE.ConeGeometry(0.55, 1.8, 6), iceD, s * 0.55, -1.6, 0);
      }
      const floatingShards = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const shard = add(g, new THREE.OctahedronGeometry(0.25), glowM,
            Math.cos(a) * 2.5, 0.5 + Math.sin(i * 1.7) * 0.8, Math.sin(a) * 2.5);
        shard.scale.set(0.8, 1.6, 0.8);
        floatingShards.push({ mesh: shard, baseY: shard.position.y, offset: i });
      }
      g.userData.animate = (t) => {
        floatingShards.forEach(({ mesh, baseY, offset }) => {
          mesh.position.y = baseY + Math.sin(t * 1.5 + offset) * 0.25;
          mesh.rotation.y = t * 0.8 + offset;
        });
        core.rotation.y = Math.sin(t * 0.5) * 0.08;
      };
      return g;
    }
    function buildLava() {
      const g = new THREE.Group();
      const rockM = mat(0x1a0a00, { roughness: 0.95, metalness: 0.1 });
      const rockD = mat(0x0a0500, { roughness: 0.98, metalness: 0.05 });
      const lavaM = glow(0xff4400, 3.5);
      const lavaH = glow(0xffaa00, 2.5);
      const body = add(g, new THREE.DodecahedronGeometry(1.7, 1), rockM, 0, 0.6, 0);
      body.scale.set(1.2, 1.05, 1.1);
      const cracks = [
        [[0.9,0.9,0.6], [0.1,1.0,0.05], [0,0]],
        [[-0.9,0.9,0.6], [0.1,0.9,0.05], [0,-0.1]],
        [[0.5,0.3,1.2], [0.4,0.06,0.06], [0,0]],
        [[-0.6,0.5,1.15], [0.35,0.06,0.06], [0,0.2]],
        [[0,1.5,0.4], [0.06,0.6,0.06], [0,0]],
        [[0.3,-0.2,1.2], [0.05,0.4,0.06], [0.2,0]]
      ];
      cracks.forEach(([pos, size, rot]) => {
        const c = add(g, new THREE.BoxGeometry(...size), lavaM, ...pos);
        c.rotation.y = rot[0];
        c.rotation.z = rot[1];
      });
      const head = add(g, new THREE.DodecahedronGeometry(0.9, 1), rockD, 0, 2.3, 0.3);
      for (const s of [-1, 1]) {
        add(g, new THREE.SphereGeometry(0.13, 10, 8), lavaH, s * 0.3, 2.4, 1.05);
      }
      const mouth = add(g, new THREE.BoxGeometry(0.5, 0.08, 0.1), lavaM, 0, 2.05, 1.1);
      for (const s of [-1, 1]) {
        add(g, tube([[s*0.35,2.9,0.2],[s*0.5,3.4,0.1],[s*0.55,3.8,-0.2],[s*0.4,4.1,-0.6]], 0.09, 14), lavaM);
        const tip = add(g, new THREE.ConeGeometry(0.09, 0.3, 6), lavaM, s * 0.4, 4.25, -0.7);
        tip.rotation.x = -0.5;
      }
      for (const s of [-1, 1]) {
        add(g, new THREE.DodecahedronGeometry(0.8, 1), rockM, s * 2.0, 0.5, 0);
        add(g, new THREE.BoxGeometry(0.5, 0.06, 0.06), lavaM, s * 2.0, 0.6, 0.75);
        const fist = add(g, new THREE.DodecahedronGeometry(0.85, 1), rockD, s * 2.3, -0.7, 0.3);
        for (let f = -1; f <= 1; f++) {
          add(g, new THREE.SphereGeometry(0.1, 8, 8), lavaM, s * 2.3 + f * 0.25, -1.2, 0.7);
        }
      }
      for (const s of [-1, 1]) {
        add(g, new THREE.DodecahedronGeometry(0.7, 1), rockM, s * 0.6, -1.2, 0);
        add(g, new THREE.DodecahedronGeometry(0.8, 1), rockD, s * 0.7, -2.2, 0.3);
        add(g, new THREE.BoxGeometry(0.06, 0.6, 0.06), lavaM, s * 0.65, -1.5, 0.5);
      }
      const embers = [];
      for (let i = 0; i < 8; i++) {
        const e = add(g, new THREE.SphereGeometry(0.06, 6, 6), lavaH,
            (Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3);
        embers.push({ mesh: e, baseY: e.position.y, speed: 0.5 + Math.random() * 0.8, phase: Math.random() * 10 });
      }
      g.userData.animate = (t) => {
        embers.forEach(e => {
          e.mesh.position.y = e.baseY + ((t * e.speed + e.phase) % 3);
          if (e.mesh.position.y > 4) e.mesh.position.y = 0.5;
          e.mesh.rotation.x += 0.1;
        });
        mouth.scale.x = 1 + Math.sin(t * 5) * 0.15;
      };
      return g;
    }
    function buildShadow() {
      const g = new THREE.Group();
      const shadowM = mat(0x0a0a15, { roughness: 0.3, metalness: 0.6, emissive: 0x110022, emissiveIntensity: 0.6 });
      const cloakM  = mat(0x050510, { roughness: 0.8, metalness: 0.3, emissive: 0x0a0018, emissiveIntensity: 0.5 });
      const glowM   = glow(0xaa33ff, 3.5);
      const orbM    = glow(0xcc44ff, 4);
      const robePts = [
        new THREE.Vector2(1.6, 0),
        new THREE.Vector2(1.5, 0.6),
        new THREE.Vector2(1.2, 1.5),
        new THREE.Vector2(1.0, 2.4),
        new THREE.Vector2(0.8, 3.2),
        new THREE.Vector2(0.55, 3.6)
      ];
      add(g, new THREE.LatheGeometry(robePts, 32), cloakM, 0, -0.5, 0);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        add(g, new THREE.ConeGeometry(0.2, 0.8, 5), cloakM, Math.cos(a) * 1.4, -1.0, Math.sin(a) * 1.4);
      }
      const hoodPts = [
        new THREE.Vector2(1.0, 0),
        new THREE.Vector2(0.95, 0.5),
        new THREE.Vector2(0.75, 1.0),
        new THREE.Vector2(0.4, 1.35),
        new THREE.Vector2(0, 1.5)
      ];
      add(g, new THREE.LatheGeometry(hoodPts, 24), shadowM, 0, 2.8, 0);
      add(g, new THREE.SphereGeometry(0.55, 20, 16), mat(0x000000), 0, 3.5, 0.25);
      for (const s of [-1, 1]) {
        add(g, new THREE.SphereGeometry(0.12, 12, 10), glowM, s * 0.2, 3.55, 0.65);
      }
      const orbs = [];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const orb = add(g, new THREE.SphereGeometry(0.25, 16, 12), orbM,
            Math.cos(a) * 2.2, 1.0, Math.sin(a) * 2.2);
        orbs.push({ mesh: orb, baseAngle: a, baseY: 1.0, i });
      }
      const mainOrb = add(g, new THREE.SphereGeometry(0.45, 20, 14), orbM, 0, 2.0, 1.2);
      const mainOrbLight = new THREE.PointLight(0xaa33ff, 3, 6);
      mainOrbLight.position.set(0, 2.0, 1.2);
      g.add(mainOrbLight);
      for (const s of [-1, 1]) {
        add(g, tube([[s*1.0,2.6,0],[s*1.3,1.8,0.3],[s*1.5,1.0,0.7]], 0.18, 14), shadowM);
        add(g, new THREE.ConeGeometry(0.15, 0.5, 5), cloakM, s * 1.55, 0.6, 0.85);
      }
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const sp = add(g, new THREE.ConeGeometry(0.1, 0.7, 4), shadowM,
            Math.cos(a) * 0.5, 4.4, Math.sin(a) * 0.5);
        sp.rotation.z = Math.cos(a) * 0.4;
        sp.rotation.x = Math.sin(a) * 0.4;
      }
      g.userData.animate = (t) => {
        orbs.forEach(o => {
          const a = o.baseAngle + t * 0.5;
          o.mesh.position.x = Math.cos(a) * 2.2;
          o.mesh.position.z = Math.sin(a) * 2.2;
          o.mesh.position.y = o.baseY + Math.sin(t * 2 + o.i) * 0.3;
        });
        mainOrb.position.y = 2.0 + Math.sin(t * 1.5) * 0.15;
        mainOrbLight.intensity = 2.5 + Math.sin(t * 4) * 1;
        mainOrb.rotation.y = t * 0.8;
      };
      return g;
    }
    // ----- 10 model bos blok (dari demo pengguna): hanya kotak, ringan -----
    function box(p, w, h, d, m, x, y, z, rx, ry, rz) { var q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(x || 0, y || 0, z || 0); q.rotation.set(rx || 0, ry || 0, rz || 0); p.add(q); return q; }
    function blok(fn) { return function () { var g = fn(); if (!g.userData.animate) g.userData.animate = function () {}; return g; }; }
    function bBlokNaga() {
      var g = new THREE.Group();
      var scaleM = mat(0xaa2222, { roughness: 0.6 });
      var darkM = mat(0x440000);
      var bellyM = mat(0xffaa44);
      var glowM = glow(0xffdd00, 2.5);
      var fireM = glow(0xff5500, 3);
    
      box(g, 1.4, 1.2, 2, scaleM, 0, 1, 0);
      box(g, 1, 0.4, 1.8, bellyM, 0, 0.4, 0);
      box(g, 0.9, 0.8, 0.9, scaleM, 0, 2, 0.9);
      box(g, 0.9, 0.8, 0.7, scaleM, 0, 2.6, 1.5);
      box(g, 1, 0.8, 1, scaleM, 0, 3.1, 2.1);
      box(g, 0.7, 0.5, 0.7, scaleM, 0, 3, 2.8);
      box(g, 0.15, 0.15, 0.15, fireM, -0.2, 3.1, 3.15);
      box(g, 0.15, 0.15, 0.15, fireM, 0.2, 3.1, 3.15);
      box(g, 0.2, 0.15, 0.05, glowM, -0.3, 3.3, 2.65);
      box(g, 0.2, 0.15, 0.05, glowM, 0.3, 3.3, 2.65);
      box(g, 0.65, 0.2, 0.65, darkM, 0, 2.75, 2.75);
      for (var i = 0; i < 3; i++) {
        box(g, 0.08, 0.15, 0.08, mat(0xffffff), -0.2 + i * 0.2, 2.8, 3.05);
      }
      for (var s of [-1, 1]) {
        box(g, 0.15, 0.3, 0.15, darkM, s * 0.35, 3.6, 2.2, 0, 0, -s * 0.3);
        box(g, 0.12, 0.3, 0.12, darkM, s * 0.5, 3.85, 2.1, 0, 0, -s * 0.5);
        box(g, 0.1, 0.25, 0.1, darkM, s * 0.6, 4.1, 2.0, 0, 0, -s * 0.7);
      }
      for (var s of [-1, 1]) {
        box(g, 1.5, 0.15, 0.9, darkM, s * 1.1, 1.8, 0);
        box(g, 1.2, 0.15, 0.6, darkM, s * 1.9, 1.5, -0.3);
        box(g, 0.8, 0.15, 0.5, darkM, s * 2.5, 1.2, -0.5);
      }
      box(g, 0.9, 0.9, 0.8, scaleM, 0, 0.9, -1.4);
      box(g, 0.7, 0.7, 0.7, scaleM, 0, 0.7, -2.2);
      box(g, 0.55, 0.55, 0.6, scaleM, 0, 0.5, -2.9);
      box(g, 0.4, 0.4, 0.5, scaleM, 0, 0.3, -3.5);
      box(g, 0.3, 0.3, 0.6, darkM, 0, 0.2, -4.1, 0.5);
      for (var i = 0; i < 5; i++) {
        box(g, 0.15, 0.35, 0.15, darkM, 0, 1.65 + (i % 2) * 0.1, 0.6 - i * 0.5, 0, 0, 0.4);
      }
      var legPos = [[-0.7, 0.5, 0.5], [0.7, 0.5, 0.5], [-0.7, 0.5, -0.7], [0.7, 0.5, -0.7]];
      for (var [x, y, z] of legPos) {
        box(g, 0.5, 0.6, 0.5, scaleM, x, -0.1, z);
        box(g, 0.4, 0.5, 0.5, darkM, x, -0.6, z + 0.1);
        box(g, 0.5, 0.25, 0.7, darkM, x, -1, z + 0.2);
        for (var c = -1; c <= 1; c++) {
          box(g, 0.08, 0.15, 0.2, mat(0x0a0a0a), x + c * 0.15, -1.1, z + 0.55);
        }
      }
      return g;
    }
    function bBlokKimera() {
      var g = new THREE.Group();
      var lionM = mat(0xcc8822, { roughness: 0.85 });
      var lionD = mat(0x885511, { roughness: 0.9 });
      var goatM = mat(0xddddcc, { roughness: 0.8 });
      var snakeM = mat(0x22aa22, { roughness: 0.5, emissive: 0x002200, emissiveIntensity: 0.4 });
      var hornM = mat(0x1a1a1a);
      var maneM = mat(0x552200);
      var eyeM = glow(0xffdd00, 2.5);
      var glowM = glow(0xff8800, 3);
      var darkM = mat(0x0a0a0a);
      var whiteM = mat(0xffffff);
    
      box(g, 1.4, 1.2, 2.5, lionM, 0, 0, 0);
      box(g, 1.2, 0.9, 2, lionD, 0, -0.2, -0.2);
    
      for (var i = 0; i < 8; i++) {
        var a = (i / 8) * Math.PI * 2;
        box(g, 0.35, 0.35, 0.35, maneM, Math.cos(a) * 0.75, 0.4 + Math.sin(a) * 0.55, 1.35);
      }
    
      box(g, 1, 0.9, 0.9, lionM, 0, 0.3, 1.6);
      box(g, 0.6, 0.5, 0.5, lionM, 0, 0.2, 2.2);
      box(g, 0.3, 0.2, 0.15, darkM, 0, 0.4, 2.4);
      box(g, 0.15, 0.1, 0.1, eyeM, -0.25, 0.5, 2.05);
      box(g, 0.15, 0.1, 0.1, eyeM, 0.25, 0.5, 2.05);
      box(g, 0.1, 0.15, 0.1, whiteM, -0.15, 0.05, 2.4);
      box(g, 0.1, 0.15, 0.1, whiteM, 0.15, 0.05, 2.4);
      box(g, 0.3, 0.3, 0.2, lionM, -0.5, 0.8, 1.3);
      box(g, 0.3, 0.3, 0.2, lionM, 0.5, 0.8, 1.3);
    
      // Goat head on back
      box(g, 0.5, 0.6, 0.5, goatM, 0, 1.4, 0.3);
      box(g, 0.6, 0.5, 0.7, goatM, 0, 1.9, 0.3);
      box(g, 0.4, 0.3, 0.4, goatM, 0, 1.85, 0.75);
      box(g, 0.15, 0.15, 0.1, darkM, -0.1, 2.0, 0.6);
      box(g, 0.15, 0.15, 0.1, darkM, 0.1, 2.0, 0.6);
      box(g, 0.15, 0.4, 0.15, hornM, -0.25, 2.3, 0.3, 0, 0, 0.4);
      box(g, 0.12, 0.35, 0.12, hornM, -0.4, 2.55, 0.3, 0, 0, 0.7);
      box(g, 0.1, 0.3, 0.1, hornM, -0.5, 2.8, 0.3, 0, 0, 1.0);
      box(g, 0.15, 0.4, 0.15, hornM, 0.25, 2.3, 0.3, 0, 0, -0.4);
      box(g, 0.12, 0.35, 0.12, hornM, 0.4, 2.55, 0.3, 0, 0, -0.7);
      box(g, 0.1, 0.3, 0.1, hornM, 0.5, 2.8, 0.3, 0, 0, -1.0);
      box(g, 0.2, 0.3, 0.15, goatM, 0, 1.55, 0.9);
    
      // Snake tail
      box(g, 0.5, 0.5, 0.5, snakeM, 0, 0.2, -1.4);
      box(g, 0.45, 0.45, 0.45, snakeM, 0.2, 0.4, -1.9);
      box(g, 0.4, 0.4, 0.4, snakeM, 0.3, 0.7, -2.3);
      box(g, 0.35, 0.35, 0.35, snakeM, 0.2, 1.0, -2.7);
      box(g, 0.4, 0.4, 0.5, snakeM, 0, 1.3, -3.0);
      box(g, 0.15, 0.1, 0.1, glowM, -0.15, 1.4, -2.7);
      box(g, 0.15, 0.1, 0.1, glowM, 0.15, 1.4, -2.7);
      box(g, 0.08, 0.08, 0.25, darkM, 0, 1.15, -2.55);
      box(g, 0.08, 0.08, 0.25, darkM, -0.12, 1.1, -2.45);
      box(g, 0.08, 0.08, 0.25, darkM, 0.12, 1.1, -2.45);
    
      var legPos = [[-0.7, 0.5], [0.7, 0.5], [-0.7, -0.8], [0.7, -0.8]];
      for (var [x, z] of legPos) {
        box(g, 0.5, 0.9, 0.5, lionM, x, -1.0, z);
        box(g, 0.55, 0.25, 0.7, lionD, x, -1.5, z + 0.1);
        for (var c = -1; c <= 1; c++) {
          box(g, 0.1, 0.15, 0.2, whiteM, x + c * 0.15, -1.65, z + 0.4);
        }
      }
      return g;
    }
    function bBlokGriffin() {
      var g = new THREE.Group();
      var lionM = mat(0xcc9933, { roughness: 0.85 });
      var lionD = mat(0x885511, { roughness: 0.9 });
      var eagleM = mat(0xddddcc, { roughness: 0.6 });
      var eagleD = mat(0x886633);
      var beakM = mat(0xffaa00, { roughness: 0.4, metalness: 0.5 });
      var wingM = mat(0x442200, { roughness: 0.85 });
      var wingM2 = mat(0x663300, { roughness: 0.85 });
      var darkM = mat(0x0a0a0a);
      var eyeM = glow(0xffaa00, 2.5);
      var whiteM = mat(0xffffff);
    
      box(g, 1.3, 1.1, 2.4, lionM, 0, 0, 0);
      box(g, 1.1, 0.8, 1.9, lionD, 0, -0.2, -0.2);
    
      box(g, 0.7, 0.7, 0.7, eagleM, 0, 0.9, 1.3);
      box(g, 0.55, 0.55, 0.55, eagleM, 0, 1.5, 1.3);
      box(g, 0.45, 0.45, 0.45, eagleM, 0, 2.0, 1.3);
      box(g, 0.3, 0.25, 0.4, beakM, 0, 1.85, 1.65);
      box(g, 0.25, 0.2, 0.35, beakM, 0, 1.65, 1.75);
      box(g, 0.15, 0.15, 0.15, beakM, 0, 1.5, 1.85);
      box(g, 0.15, 0.15, 0.1, eyeM, -0.25, 2.05, 1.55);
      box(g, 0.15, 0.15, 0.1, eyeM, 0.25, 2.05, 1.55);
      box(g, 0.2, 0.1, 0.05, darkM, -0.25, 2.15, 1.55);
      box(g, 0.2, 0.1, 0.05, darkM, 0.25, 2.15, 1.55);
      box(g, 0.2, 0.4, 0.15, eagleD, -0.35, 2.35, 1.2, 0, 0, 0.3);
      box(g, 0.2, 0.4, 0.15, eagleD, 0.35, 2.35, 1.2, 0, 0, -0.3);
      box(g, 0.6, 0.25, 0.3, eagleD, 0, 2.35, 1.3);
    
      for (var s of [-1, 1]) {
        box(g, 0.3, 0.4, 2.5, wingM, s * 0.7, 1.2, 0.2);
        box(g, 0.3, 0.4, 2.5, wingM2, s * 0.7, 1.6, 0.2);
        box(g, 1.5, 0.15, 0.6, wingM, s * 1.4, 1.4, 0.6);
        box(g, 1.5, 0.15, 0.6, wingM, s * 1.4, 1.4, 0);
        box(g, 1.5, 0.15, 0.6, wingM, s * 1.4, 1.4, -0.6);
        box(g, 1.2, 0.15, 0.4, wingM2, s * 2.2, 1.3, 0.5);
        box(g, 1.2, 0.15, 0.4, wingM2, s * 2.2, 1.3, -0.1);
        box(g, 1.2, 0.15, 0.4, wingM2, s * 2.2, 1.3, -0.7);
      }
    
      for (var s of [-1, 1]) {
        box(g, 0.4, 0.9, 0.4, eagleM, s * 0.6, -1.0, 0.9);
        box(g, 0.45, 0.5, 0.45, eagleD, s * 0.6, -1.6, 0.9);
        box(g, 0.4, 0.2, 0.5, beakM, s * 0.6, -1.9, 1.0);
        for (var c = -1; c <= 1; c++) {
          box(g, 0.1, 0.25, 0.1, beakM, s * 0.6 + c * 0.15, -2.0, 1.3);
        }
      }
      for (var s of [-1, 1]) {
        box(g, 0.5, 1.0, 0.5, lionM, s * 0.7, -1.0, -0.9);
        box(g, 0.55, 0.3, 0.7, lionD, s * 0.7, -1.6, -0.8);
        for (var c = -1; c <= 1; c++) {
          box(g, 0.12, 0.18, 0.25, whiteM, s * 0.7 + c * 0.15, -1.75, -0.5);
        }
      }
    
      box(g, 0.4, 0.4, 0.5, lionM, 0, 0.2, -1.5);
      box(g, 0.35, 0.35, 0.4, lionM, 0, 0.4, -2.0);
      box(g, 0.3, 0.3, 0.4, lionD, 0, 0.7, -2.4);
      box(g, 0.4, 0.5, 0.4, lionD, 0, 1.1, -2.6);
      return g;
    }
    function bBlokHydra() {
      var g = new THREE.Group();
      var scaleM = mat(0x228844, { roughness: 0.5, metalness: 0.3 });
      var scaleD = mat(0x114422, { roughness: 0.6 });
      var bellyM = mat(0xccdd88, { roughness: 0.7 });
      var darkM = mat(0x0a1a0a);
      var eyeM = glow(0xffff00, 3);
      var teethM = mat(0xffffff);
    
      box(g, 2, 1.2, 2.5, scaleM, 0, -0.5, 0);
      box(g, 1.6, 0.5, 2, bellyM, 0, -1.1, 0);
    
      var legPos = [[-0.9, 0.8], [0.9, 0.8], [-0.9, -0.8], [0.9, -0.8]];
      for (var [x, z] of legPos) {
        box(g, 0.6, 1.0, 0.6, scaleM, x, -1.5, z);
        box(g, 0.7, 0.3, 0.8, scaleD, x, -2.0, z + 0.1);
        for (var c = -1; c <= 1; c++) {
          box(g, 0.1, 0.15, 0.15, darkM, x + c * 0.15, -2.15, z + 0.5);
        }
      }
    
      box(g, 0.7, 0.6, 0.6, scaleM, 0, -0.3, -1.5);
      box(g, 0.6, 0.5, 0.6, scaleM, 0.1, -0.1, -2.0);
      box(g, 0.5, 0.45, 0.5, scaleM, 0.2, 0.2, -2.4);
      box(g, 0.4, 0.4, 0.5, scaleD, 0.2, 0.5, -2.8);
      box(g, 0.3, 0.3, 0.6, scaleD, 0.1, 0.7, -3.2, 0.4);
    
      var neckPositions = [-0.7, 0, 0.7];
      neckPositions.forEach((nx, idx) => {
        var tiltDir = idx === 0 ? -1 : (idx === 2 ? 1 : 0);
        box(g, 0.55, 0.7, 0.55, scaleM, nx, 0.2, 0.6, 0, 0, tiltDir * 0.3);
        box(g, 0.5, 0.6, 0.5, scaleM, nx + tiltDir * 0.25, 0.8, 0.85, 0, 0, tiltDir * 0.2);
        box(g, 0.45, 0.6, 0.45, scaleM, nx + tiltDir * 0.45, 1.45, 1.15, 0, 0, tiltDir * 0.1);
        var hx = nx + tiltDir * 0.55;
        var hy = 1.85;
        var hz = 1.45;
        box(g, 0.55, 0.5, 0.7, scaleM, hx, hy, hz);
        box(g, 0.45, 0.35, 0.5, scaleM, hx, hy - 0.15, hz + 0.5);
        box(g, 0.4, 0.25, 0.6, darkM, hx, hy - 0.5, hz + 0.1);
        for (var i = 0; i < 3; i++) {
          box(g, 0.08, 0.15, 0.08, teethM, hx - 0.12 + i * 0.12, hy - 0.25, hz + 0.65);
          box(g, 0.08, 0.15, 0.08, teethM, hx - 0.12 + i * 0.12, hy - 0.45, hz + 0.65, 0, 0, 3.14);
        }
        box(g, 0.12, 0.12, 0.1, eyeM, hx - 0.2, hy + 0.1, hz + 0.35);
        box(g, 0.12, 0.12, 0.1, eyeM, hx + 0.2, hy + 0.1, hz + 0.35);
        box(g, 0.12, 0.4, 0.12, darkM, hx - 0.15, hy + 0.35, hz - 0.1, 0, 0, 0.3);
        box(g, 0.12, 0.4, 0.12, darkM, hx + 0.15, hy + 0.35, hz - 0.1, 0, 0, -0.3);
      });
    
      for (var i = 0; i < 4; i++) {
        box(g, 0.15, 0.4, 0.15, darkM, 0, 0.3 + (i % 2) * 0.1, 0.8 - i * 0.5, 0, 0, 0.3);
      }
      return g;
    }
    function bBlokGolem() {
      var g = new THREE.Group();
      var stoneM = mat(0x666666, { roughness: 0.95 });
      var stoneD = mat(0x333333, { roughness: 0.95 });
      var mossM = mat(0x2a5a2a, { roughness: 0.9 });
      var glowM = glow(0xffaa00, 3);
    
      box(g, 2.5, 2, 1.5, stoneM, 0, 0.5, 0);
      box(g, 1.2, 0.8, 0.05, stoneD, -0.6, 1.1, 0.75);
      box(g, 1.2, 0.8, 0.05, stoneD, 0.6, 1.1, 0.75);
      box(g, 1.2, 0.8, 0.05, stoneD, -0.6, 0.2, 0.75);
      box(g, 1.2, 0.8, 0.05, stoneD, 0.6, 0.2, 0.75);
      box(g, 1.8, 0.15, 0.05, mossM, 0, 1.6, 0.8);
      box(g, 0.6, 0.15, 1.7, mossM, -1, 1.6, 0);
      box(g, 1.5, 1.2, 1.3, stoneM, 0, 2.3, 0);
      box(g, 0.3, 0.15, 0.05, glowM, -0.4, 2.5, 0.68);
      box(g, 0.3, 0.15, 0.05, glowM, 0.4, 2.5, 0.68);
      box(g, 0.8, 0.1, 0.05, glowM, 0, 2.0, 0.68);
      for (var s of [-1, 1]) {
        box(g, 0.9, 1.2, 0.9, stoneM, s * 1.9, 1.3, 0);
        box(g, 0.8, 1, 0.8, stoneD, s * 2, 0.2, 0.2);
        box(g, 1.1, 0.9, 1.1, stoneM, s * 2.1, -0.9, 0.3);
        box(g, 0.06, 0.6, 0.06, glowM, s * 2.1, -0.8, 0.85);
      }
      box(g, 1, 1.3, 1, stoneM, -0.6, -1.3, 0);
      box(g, 1, 1.3, 1, stoneM, 0.6, -1.3, 0);
      box(g, 1.1, 0.4, 1.3, stoneD, -0.6, -2.3, 0.1);
      box(g, 1.1, 0.4, 1.3, stoneD, 0.6, -2.3, 0.1);
      return g;
    }
    function bBlokRajaTulang() {
      var g = new THREE.Group();
      var boneM = mat(0xeeeedd, { roughness: 0.7 });
      var boneD = mat(0xccbba0, { roughness: 0.8 });
      var darkM = mat(0x0a0a0a);
      var goldM = mat(0xffcc00, { metalness: 1, roughness: 0.2 });
      var jewelM = glow(0xff1144, 3);
      var capeM = mat(0x330000, { roughness: 0.9 });
      var glowM = glow(0xff2200, 3);
    
      box(g, 3, 4, 0.2, capeM, 0, 0.5, -0.9);
      box(g, 1.8, 2, 1, boneM, 0, 0.5, 0);
      for (var i = 0; i < 4; i++) {
        box(g, 1.8, 0.08, 1.05, boneD, 0, 1.2 - i * 0.4, 0);
      }
      box(g, 0.2, 2.2, 0.2, boneD, 0, 0.5, -0.55);
      for (var s of [-1, 1]) {
        box(g, 0.5, 1.5, 0.5, boneM, s * 0.5, -1.3, 0);
        box(g, 0.7, 0.3, 0.9, boneD, s * 0.5, -2.1, 0.15);
      }
      for (var s of [-1, 1]) {
        box(g, 0.4, 1.2, 0.4, boneM, s * 1.1, 0.8, 0);
        box(g, 0.35, 1, 0.35, boneM, s * 1.3, -0.3, 0.3, 0, 0, s * 0.3);
        box(g, 0.5, 0.4, 0.6, boneD, s * 1.5, -0.9, 0.6);
      }
      box(g, 1.6, 1.5, 1.3, boneM, 0, 2.9, 0);
      box(g, 1.4, 0.4, 1, boneM, 0, 2.05, 0.1);
      box(g, 0.4, 0.5, 0.1, darkM, -0.4, 3.1, 0.68);
      box(g, 0.4, 0.5, 0.1, darkM, 0.4, 3.1, 0.68);
      box(g, 0.2, 0.25, 0.05, glowM, -0.4, 3.1, 0.75);
      box(g, 0.2, 0.25, 0.05, glowM, 0.4, 3.1, 0.75);
      box(g, 0.15, 0.25, 0.1, darkM, 0, 2.8, 0.68);
      for (var i = 0; i < 5; i++) {
        box(g, 0.15, 0.25, 0.1, boneM, -0.4 + i * 0.2, 2.25, 0.65);
      }
      box(g, 1.6, 0.15, 1.4, goldM, 0, 3.55, 0);
      for (var i = 0; i < 5; i++) {
        var a = (i - 2) * 0.4;
        box(g, 0.2, 0.5, 0.2, goldM, Math.sin(a) * 0.6, 3.75, 0);
        box(g, 0.1, 0.15, 0.1, jewelM, Math.sin(a) * 0.6, 4.05, 0);
      }
      return g;
    }
    function bBlokLich() {
      var g = new THREE.Group();
      var robeM = mat(0x0a0a1a, { roughness: 0.9, emissive: 0x100020, emissiveIntensity: 0.4 });
      var robeD = mat(0x1a1a2a);
      var boneM = mat(0xeeeedd, { roughness: 0.7 });
      var darkM = mat(0x0a0a0a);
      var glowM = glow(0x44ff88, 3);
      var orbM = glow(0xaa44ff, 4);
      var goldM = mat(0xffcc00, { metalness: 1, roughness: 0.2 });
      var woodM = mat(0x2a1a0a, { roughness: 0.9 });
      var jewelM = glow(0x00ff88, 3);
      var ringM = mat(0xaa8844, { metalness: 0.9, roughness: 0.3 });
    
      // Robe base (tapered stack)
      box(g, 2, 0.4, 1.5, robeM, 0, -3.2, 0);
      box(g, 1.7, 0.6, 1.3, robeM, 0, -2.7, 0);
      box(g, 1.5, 0.8, 1.2, robeM, 0, -2.0, 0);
      box(g, 1.3, 0.8, 1.1, robeM, 0, -1.2, 0);
      box(g, 1.2, 0.8, 1.0, robeM, 0, -0.4, 0);
      box(g, 1.1, 0.7, 0.9, robeM, 0, 0.3, 0);
      box(g, 1.4, 0.15, 1.2, robeD, 0, -2.9, 0);
      box(g, 1.2, 0.15, 1.05, robeD, 0, -1.6, 0);
      for (var i = 0; i < 5; i++) {
        box(g, 0.3, 0.4, 0.3, robeM, -0.8 + i * 0.4, -3.5, 0.4);
      }
    
      // Skull head
      box(g, 1, 1.1, 0.9, boneM, 0, 1.2, 0);
      box(g, 0.9, 0.4, 0.85, boneM, 0, 0.55, 0.05);
      box(g, 0.25, 0.35, 0.15, darkM, -0.3, 1.3, 0.45);
      box(g, 0.25, 0.35, 0.15, darkM, 0.3, 1.3, 0.45);
      box(g, 0.15, 0.25, 0.1, glowM, -0.3, 1.3, 0.55);
      box(g, 0.15, 0.25, 0.1, glowM, 0.3, 1.3, 0.55);
      box(g, 0.15, 0.2, 0.15, darkM, 0, 1.15, 0.47);
      for (var i = 0; i < 5; i++) {
        box(g, 0.12, 0.2, 0.1, boneM, -0.35 + i * 0.17, 0.55, 0.5);
      }
    
      // Crown
      box(g, 1.1, 0.15, 1, goldM, 0, 1.85, 0);
      for (var i = 0; i < 5; i++) {
        var a = (i - 2) * 0.4;
        box(g, 0.15, 0.5, 0.15, goldM, Math.sin(a) * 0.5, 2.1, Math.cos(a) * 0.4);
        box(g, 0.1, 0.15, 0.1, jewelM, Math.sin(a) * 0.5, 2.4, Math.cos(a) * 0.4);
      }
    
      // Arms
      for (var s of [-1, 1]) {
        box(g, 0.5, 0.4, 0.6, robeM, s * 0.9, 0.2, 0);
        box(g, 0.45, 0.5, 0.5, robeM, s * 1.2, -0.3, 0.2);
        box(g, 0.35, 0.4, 0.4, robeM, s * 1.4, -0.9, 0.4);
        box(g, 0.4, 0.3, 0.35, boneM, s * 1.5, -1.3, 0.5);
        for (var f = -1; f <= 1; f++) {
          box(g, 0.08, 0.3, 0.08, boneM, s * 1.5 + f * 0.1, -1.55, 0.65);
        }
      }
    
      // Staff
      box(g, 0.15, 3.5, 0.15, woodM, -1.5, -0.5, 0.6);
      box(g, 0.5, 0.3, 0.5, ringM, -1.5, 1.4, 0.6);
      box(g, 0.35, 0.35, 0.35, orbM, -1.5, 1.75, 0.6);
      box(g, 0.6, 0.15, 0.15, ringM, -1.5, 1.4, 0.6, 0, 0, 0.7);
      box(g, 0.6, 0.15, 0.15, ringM, -1.5, 1.4, 0.6, 0, 0, -0.7);
    
      // Floating orbs
      var orb1 = box(g, 0.35, 0.35, 0.35, orbM, 1.5, 0.8, 0.5);
      var orb2 = box(g, 0.3, 0.3, 0.3, orbM, 1.8, 1.5, 0.3);
      var orb3 = box(g, 0.25, 0.25, 0.25, orbM, 1.3, 2.0, 0.7);
    
      g.userData.animate = (t) => {
        orb1.position.y = 0.8 + Math.sin(t * 2) * 0.2;
        orb2.position.y = 1.5 + Math.sin(t * 2.5 + 1) * 0.2;
        orb3.position.y = 2.0 + Math.sin(t * 3 + 2) * 0.2;
        orb1.rotation.y = t;
        orb2.rotation.y = t * 1.3;
        orb3.rotation.y = t * 1.6;
      };
      return g;
    }
    function bBlokCyclops() {
      var g = new THREE.Group();
      var skinM = mat(0x88aa44, { roughness: 0.7 });
      var skinD = mat(0x556622, { roughness: 0.8 });
      var brownM = mat(0x553311, { roughness: 0.85 });
      var whiteM = mat(0xffffff);
      var darkM = mat(0x0a0a0a);
      var woodM = mat(0x442200, { roughness: 0.9 });
      var leatherM = mat(0x662200);
      var steelM = mat(0xcccccc, { metalness: 0.9, roughness: 0.2 });
    
      for (var s of [-1, 1]) {
        box(g, 1, 1.5, 1, skinM, s * 0.7, -2, 0);
        box(g, 1.2, 0.5, 1.4, skinD, s * 0.7, -3, 0.2);
        for (var t = -1; t <= 1; t++) {
          box(g, 0.3, 0.2, 0.3, skinD, s * 0.7 + t * 0.35, -3.3, 0.9);
        }
      }
      box(g, 2.2, 0.8, 1.4, leatherM, 0, -0.7, 0);
      box(g, 2.4, 0.25, 1.5, brownM, 0, -0.3, 0);
      box(g, 0.4, 0.4, 0.1, steelM, 0, -0.3, 0.78);
      box(g, 2.4, 2, 1.6, skinM, 0, 0.9, 0);
      box(g, 1.6, 1, 0.1, skinD, 0, 1.2, 0.8);
      for (var i = 0; i < 3; i++) {
        box(g, 0.8, 0.3, 0.05, skinD, 0, 1.35 - i * 0.4, 0.81);
      }
      for (var s of [-1, 1]) {
        box(g, 0.9, 1.5, 0.9, skinM, s * 1.85, 1, 0);
        box(g, 0.8, 1.2, 0.8, skinM, s * 1.95, -0.3, 0.3);
        box(g, 1, 0.7, 1, skinD, s * 2, -1.2, 0.5);
      }
      box(g, 1.6, 1.4, 1.4, skinM, 0, 2.9, 0);
      box(g, 1.7, 0.3, 1.45, skinD, 0, 3.45, 0);
      box(g, 0.8, 0.7, 0.3, whiteM, 0, 3.05, 0.65);
      box(g, 0.35, 0.35, 0.15, darkM, 0, 3.05, 0.8);
      box(g, 0.9, 0.3, 0.15, darkM, 0, 2.4, 0.65);
      box(g, 0.15, 0.35, 0.15, whiteM, -0.4, 2.5, 0.7);
      box(g, 0.15, 0.35, 0.15, whiteM, 0.4, 2.5, 0.7);
      box(g, 0.15, 0.2, 0.1, whiteM, -0.2, 2.4, 0.7);
      box(g, 0.15, 0.2, 0.1, whiteM, 0.2, 2.4, 0.7);
      box(g, 0.3, 0.5, 0.15, skinM, -0.9, 3, 0);
      box(g, 0.3, 0.5, 0.15, skinM, 0.9, 3, 0);
      box(g, 0.3, 0.5, 0.3, woodM, 2.1, -1.3, 0.7);
      box(g, 0.4, 1.2, 0.4, woodM, 2.1, -0.7, 0.7);
      box(g, 0.6, 1.4, 0.6, brownM, 2.1, 0.6, 0.7);
      for (var i = 0; i < 4; i++) {
        var a = (i / 4) * Math.PI * 2;
        box(g, 0.2, 0.3, 0.2, darkM, 2.1 + Math.cos(a) * 0.35, 0.6, 0.7 + Math.sin(a) * 0.35);
      }
      return g;
    }
    function bBlokMinotaur() {
      var g = new THREE.Group();
      var furM = mat(0x4a2a1a, { roughness: 0.85 });
      var furD = mat(0x2a1a0a, { roughness: 0.9 });
      var hornM = mat(0xeeeedd, { roughness: 0.5 });
      var skinM = mat(0x8a5a3a, { roughness: 0.7 });
      var goldM = mat(0xffcc00, { metalness: 1, roughness: 0.2 });
      var woodM = mat(0x3a1a0a, { roughness: 0.9 });
      var steelM = mat(0xcccccc, { metalness: 0.9, roughness: 0.15 });
      var darkM = mat(0x0a0a0a);
      var glowM = glow(0xff2200, 3);
      var whiteM = mat(0xffffff, { metalness: 0.95, roughness: 0.1 });
    
      for (var s of [-1, 1]) {
        box(g, 1, 1.3, 1, furM, s * 0.8, -2, 0);
        box(g, 0.9, 1, 0.9, furM, s * 0.8, -3, 0);
        box(g, 1, 0.4, 1.2, darkM, s * 0.8, -3.6, 0.1);
      }
      box(g, 2.4, 0.6, 1.6, furD, 0, -1.2, 0);
      box(g, 2.5, 0.2, 1.7, goldM, 0, -0.9, 0);
      box(g, 0.4, 0.4, 0.1, glowM, 0, -0.9, 0.86);
      box(g, 2.4, 2, 1.6, furM, 0, 0.5, 0);
      box(g, 2, 1, 0.15, skinM, 0, 0.9, 0.75);
      for (var i = 0; i < 3; i++) {
        box(g, 0.8, 0.35, 0.1, skinM, 0, 0.5 - i * 0.4, 0.72);
      }
      for (var s of [-1, 1]) {
        box(g, 0.9, 1.5, 0.9, furM, s * 1.85, 0.8, 0);
        box(g, 0.8, 1.2, 0.8, furM, s * 1.95, -0.5, 0.3);
        box(g, 1, 0.7, 1, furD, s * 2, -1.4, 0.5);
      }
      box(g, 1.4, 1.4, 1.5, furM, 0, 2.5, 0.1);
      box(g, 1.1, 0.7, 0.7, skinM, 0, 2.2, 0.85);
      box(g, 0.2, 0.15, 0.15, darkM, -0.25, 2.15, 1.2);
      box(g, 0.2, 0.15, 0.15, darkM, 0.25, 2.15, 1.2);
      box(g, 0.6, 0.1, 0.15, darkM, 0, 2.02, 1.2);
      box(g, 0.25, 0.15, 0.1, glowM, -0.4, 2.8, 0.85);
      box(g, 0.25, 0.15, 0.1, glowM, 0.4, 2.8, 0.85);
      box(g, 0.4, 0.15, 0.15, furD, -0.4, 2.9, 0.85, 0, 0, -0.3);
      box(g, 0.4, 0.15, 0.15, furD, 0.4, 2.9, 0.85, 0, 0, 0.3);
      for (var s of [-1, 1]) {
        box(g, 0.3, 0.4, 0.3, hornM, s * 0.7, 3.3, 0.1, 0, 0, s * 0.5);
        box(g, 0.25, 0.35, 0.25, hornM, s * 1.0, 3.55, 0.1, 0, 0, s * 0.9);
        box(g, 0.2, 0.3, 0.2, hornM, s * 1.15, 3.85, 0.1, 0, 0, s * 1.3);
        box(g, 0.15, 0.25, 0.15, hornM, s * 1.1, 4.1, 0.1, 0, 0, s * 1.8);
      }
      box(g, 0.3, 0.08, 0.08, goldM, 0, 2.15, 1.25);
      box(g, 0.08, 0.3, 0.08, goldM, -0.15, 2.15, 1.25);
      box(g, 0.08, 0.3, 0.08, goldM, 0.15, 2.15, 1.25);
      box(g, 0.4, 0.25, 0.15, furM, -0.85, 2.7, 0.1);
      box(g, 0.4, 0.25, 0.15, furM, 0.85, 2.7, 0.1);
      box(g, 0.15, 2.5, 0.15, woodM, 2.2, -0.5, 0.7, 0, 0, 0.1);
      box(g, 1.2, 0.8, 0.15, steelM, 2.2, 0.9, 0.7);
      box(g, 0.3, 0.5, 0.3, goldM, 2.2, 0.9, 0.7);
      box(g, 0.2, 0.9, 0.1, whiteM, 1.6, 0.9, 0.7);
      box(g, 0.2, 0.9, 0.1, whiteM, 2.8, 0.9, 0.7);
      box(g, 0.3, 0.15, 0.15, goldM, 2.2, -1.8, 0.7);
      return g;
    }
    function bBlokSerigala() {
      var g = new THREE.Group();
      var furM = mat(0x4a2a1a, { roughness: 0.9 });
      var furD = mat(0x2a1a0a, { roughness: 0.95 });
      var furL = mat(0x6a4a2a, { roughness: 0.9 });
      var eyeM = glow(0xffaa00, 3);
      var fangM = mat(0xffffff);
      var clawM = mat(0x1a1a1a, { metalness: 0.4 });
      var darkM = mat(0x0a0a0a);
    
      for (var s of [-1, 1]) {
        box(g, 1, 1.2, 1, furM, s * 0.9, -1.8, 0.1);
        box(g, 0.7, 1.3, 0.7, furM, s * 0.9, -2.7, 0.4, 0.3, 0, 0);
        box(g, 0.8, 0.4, 1.4, furD, s * 0.9, -3.3, 0.7);
        for (var c = -1; c <= 1; c++) {
          box(g, 0.15, 0.15, 0.3, clawM, s * 0.9 + c * 0.25, -3.4, 1.5);
        }
      }
      box(g, 1.8, 0.8, 1.2, furM, 0, -1.0, 0);
      box(g, 2, 1.8, 1.4, furM, 0, 0.3, 0);
      box(g, 1.7, 1.2, 1.2, furL, 0, 0.5, 0.1);
      for (var i = 0; i < 3; i++) {
        box(g, 0.35, 0.3, 0.1, furD, -0.22, -0.1 - i * 0.35, 0.7);
        box(g, 0.35, 0.3, 0.1, furD, 0.22, -0.1 - i * 0.35, 0.7);
      }
      for (var s of [-1, 1]) {
        box(g, 1, 0.9, 1.1, furL, s * 1.2, 1.0, 0);
        box(g, 0.7, 1.2, 0.7, furM, s * 1.5, 0.2, 0.2);
        box(g, 0.65, 1.2, 0.65, furM, s * 1.7, -0.8, 0.5, -0.2, 0, 0);
        box(g, 0.7, 0.5, 0.6, furD, s * 1.8, -1.5, 0.8);
        for (var c = -1; c <= 1; c++) {
          box(g, 0.12, 0.4, 0.12, clawM, s * 1.8 + c * 0.18, -1.85, 1.0, 0.3, 0, 0);
        }
      }
      box(g, 0.9, 0.5, 0.9, furM, 0, 1.6, 0.1);
      box(g, 1, 0.9, 1, furM, 0, 2.2, 0.3);
      box(g, 0.8, 0.6, 0.9, furM, 0, 2.15, 0.9);
      box(g, 0.6, 0.4, 0.5, furD, 0, 2.05, 1.4);
      box(g, 0.25, 0.15, 0.15, darkM, 0, 2.25, 1.65);
      box(g, 0.2, 0.15, 0.1, eyeM, -0.28, 2.35, 0.85);
      box(g, 0.2, 0.15, 0.1, eyeM, 0.28, 2.35, 0.85);
      box(g, 0.3, 0.1, 0.15, furD, -0.3, 2.45, 0.85, 0, 0, -0.3);
      box(g, 0.3, 0.1, 0.15, furD, 0.3, 2.45, 0.85, 0, 0, 0.3);
      box(g, 0.65, 0.25, 0.7, furD, 0, 1.85, 1.1);
      for (var i = -1; i <= 1; i++) {
        box(g, 0.1, 0.25, 0.1, fangM, i * 0.2, 1.95, 1.3);
      }
      box(g, 0.12, 0.35, 0.12, fangM, -0.2, 1.9, 1.4);
      box(g, 0.12, 0.35, 0.12, fangM, 0.2, 1.9, 1.4);
      box(g, 0.3, 0.5, 0.25, furM, -0.35, 2.7, 0.1, 0, 0, 0.3);
      box(g, 0.25, 0.4, 0.2, furD, -0.4, 2.9, 0.1, 0, 0, 0.3);
      box(g, 0.3, 0.5, 0.25, furM, 0.35, 2.7, 0.1, 0, 0, -0.3);
      box(g, 0.25, 0.4, 0.2, furD, 0.4, 2.9, 0.1, 0, 0, -0.3);
      for (var i = 0; i < 6; i++) {
        var a = (i / 6) * Math.PI * 2;
        box(g, 0.2, 0.4, 0.2, furL, Math.cos(a) * 0.5, 1.7, 0.2 + Math.sin(a) * 0.3);
      }
      box(g, 0.8, 0.3, 0.3, furD, 0, 2.55, 0.4);
      box(g, 0.5, 0.6, 0.6, furM, 0, -0.6, -0.7);
      box(g, 0.45, 0.55, 0.55, furM, 0.1, -0.3, -1.2, -0.3, 0, 0);
      box(g, 0.4, 0.5, 0.5, furM, 0.2, 0.2, -1.6, -0.5, 0, 0);
      box(g, 0.35, 0.45, 0.45, furD, 0.25, 0.7, -1.8, -0.7, 0, 0);
      box(g, 0.3, 0.4, 0.4, furD, 0.25, 1.1, -1.9, -0.8, 0, 0);
      return g;
    }
    // ----- 20 bos + 20 monster biasa model blok (demo pengguna) -----
    var B40 = (function () {
      // Common colors
      var W = mat(0xffffff), K = mat(0x0a0a0a), RED = mat(0xcc2222), GREEN = mat(0x22aa22),
            BROWN = mat(0x4a2a1a), BONE = mat(0xeeeedd), GOLD = mat(0xffcc00, {metalness:1, roughness:0.2}),
            STEEL = mat(0xcccccc, {metalness:0.9, roughness:0.2}), SKIN = mat(0xffcc99);
      function buildBeholder() {
        var g = new THREE.Group();
        var bd = mat(0x8833aa, {roughness:0.4}), ey = W, pu = K, g1 = glow(0xaa44ff, 3);
        box(g, 2, 2, 2, bd, 0, 1.5, 0);
        box(g, 1.4, 0.4, 1.4, bd, 0, 0.4, 0);
        box(g, 1.4, 0.4, 1.4, bd, 0, 2.6, 0);
        box(g, 1, 1, 0.3, ey, 0, 1.5, 1.05);
        box(g, 0.45, 0.45, 0.15, pu, 0, 1.5, 1.2);
        box(g, 1.2, 0.3, 0.1, mat(0x1a0011), 0, 0.75, 1);
        for (var i=0;i<6;i++) box(g, 0.1, 0.2, 0.1, W, -0.5+i*0.2, 0.6, 1.05);
        for (var i=0;i<10;i++) {
          var a = (i/10)*Math.PI*2, x = Math.cos(a)*1, z = Math.sin(a)*1;
          var ly = 2.4 + (i%2)*0.3;
          box(g, 0.15, 0.7, 0.15, bd, x*0.8, ly, z*0.8, 0, 0, Math.cos(a)*0.5);
          box(g, 0.35, 0.35, 0.35, ey, x*1.3, ly+0.5, z*1.3);
          box(g, 0.15, 0.15, 0.15, g1, x*1.3, ly+0.5, z*1.3+0.2);
        }
        return g;
      }
      
      // 2. BASILISK — crowned lizard
      function buildBasilisk() {
        var g = new THREE.Group();
        var s = mat(0x338833), d = mat(0x1a4a1a), sc = mat(0x66aa44);
        var e = glow(0xffff00, 3), j = glow(0xff0000, 3);
        box(g, 1.5, 1, 2.5, s, 0, 0.5, 0);
        box(g, 1.2, 0.3, 2, sc, 0, 1, 0);
        for (var i=0;i<5;i++) box(g, 0.3, 0.2, 0.3, d, -0.4+i*0.2, 1.2, -1+i*0.5);
        box(g, 1, 0.8, 1, s, 0, 1.5, 1.3);
        box(g, 0.7, 0.5, 0.8, s, 0, 1.4, 1.9);
        box(g, 0.2, 0.2, 0.1, e, -0.3, 1.7, 1.75);
        box(g, 0.2, 0.2, 0.1, e, 0.3, 1.7, 1.75);
        box(g, 0.6, 0.15, 0.1, d, 0, 1.3, 2.25);
        for (var i=0;i<4;i++) box(g, 0.08, 0.2, 0.08, W, -0.3+i*0.2, 1.35, 2.3);
        box(g, 0.9, 0.15, 0.9, GOLD, 0, 2.1, 1.3);
        for (var i=0;i<5;i++) { var a = (i-2)*0.4;
          box(g, 0.15, 0.4, 0.15, GOLD, Math.sin(a)*0.4, 2.35, 1.3+Math.cos(a)*0.3);
          box(g, 0.1, 0.1, 0.1, j, Math.sin(a)*0.4, 2.6, 1.3+Math.cos(a)*0.3); }
        [[-0.7,0.5],[0.7,0.5],[-0.7,-0.3],[0.7,-0.3],[-0.7,-1],[0.7,-1],[-0.6,-1.7],[0.6,-1.7]].forEach(([x,z]) => {
          box(g, 0.3, 0.7, 0.3, s, x, -0.2, z);
          box(g, 0.4, 0.15, 0.5, d, x, -0.55, z+0.1);
        });
        box(g, 1, 0.8, 0.8, s, 0, 0.5, -1.7);
        box(g, 0.8, 0.6, 0.7, s, 0, 0.3, -2.4);
        box(g, 0.6, 0.5, 0.6, s, 0, 0.1, -3.0);
        box(g, 0.4, 0.4, 0.5, d, 0, 0, -3.6);
        return g;
      }
      
      // 3. MANTICORE — lion body + human face + scorpion tail
      function buildManticore() {
        var g = new THREE.Group();
        var lion = mat(0xcc8822), lionD = mat(0x885511), skin = SKIN, hair = mat(0x2a1a0a);
        var stinger = glow(0xff2244, 3), e = glow(0xffff00, 3);
        box(g, 1.4, 1.1, 2.4, lion, 0, 0.2, 0);
        box(g, 1.1, 0.5, 2, lionD, 0, 0.8, 0);
        for (var i=0;i<6;i++) { var a = (i/6)*Math.PI*2;
          box(g, 0.3, 0.3, 0.3, hair, Math.cos(a)*0.7, 0.5+Math.sin(a)*0.5, 1.2); }
        box(g, 0.8, 0.8, 0.8, skin, 0, 0.6, 1.6);
        box(g, 0.6, 0.4, 0.6, skin, 0, 0.5, 2.2);
        box(g, 0.15, 0.15, 0.1, e, -0.2, 0.75, 1.95);
        box(g, 0.15, 0.15, 0.1, e, 0.2, 0.75, 1.95);
        box(g, 0.4, 0.15, 0.1, K, 0, 0.35, 2.15);
        for (var i=0;i<4;i++) box(g, 0.06, 0.15, 0.08, W, -0.15+i*0.1, 0.3, 2.2);
        box(g, 0.9, 0.4, 0.9, hair, 0, 1.1, 1.6);
        // Scorpion tail
        box(g, 0.5, 0.5, 0.5, lionD, 0, 0.3, -1.4);
        box(g, 0.4, 0.4, 0.4, lionD, 0, 0.8, -1.7, -0.3, 0, 0);
        box(g, 0.35, 0.35, 0.35, lionD, 0, 1.3, -1.8, -0.5, 0, 0);
        box(g, 0.3, 0.3, 0.3, lionD, 0, 1.7, -1.7, -0.7, 0, 0);
        box(g, 0.25, 0.25, 0.25, stinger, 0, 2.0, -1.5);
        box(g, 0.15, 0.35, 0.15, stinger, 0, 2.2, -1.3, -0.5, 0, 0);
        // 4 legs
        [[-0.7,0.7],[0.7,0.7],[-0.7,-0.8],[0.7,-0.8]].forEach(([x,z]) => {
          box(g, 0.5, 1, 0.5, lion, x, -0.9, z);
          box(g, 0.55, 0.3, 0.7, lionD, x, -1.6, z+0.1);
          for (var c=-1;c<=1;c++) box(g, 0.1, 0.15, 0.2, W, x+c*0.15, -1.75, z+0.4);
        });
        return g;
      }
      
      // 4. WYVERN — 2-legged dragon
      function buildWyvern() {
        var g = new THREE.Group();
        var s = mat(0x552288, {roughness:0.4, emissive:0x110022, emissiveIntensity:0.4});
        var d = mat(0x221144), b = mat(0xaa88cc);
        var e = glow(0xff4400, 3), wing = mat(0x2a0a3a);
        box(g, 1.3, 1.1, 2, s, 0, 0.8, 0);
        box(g, 1, 0.4, 1.7, b, 0, 0.3, 0);
        box(g, 0.8, 0.7, 0.8, s, 0, 1.8, 0.9);
        box(g, 0.9, 0.7, 1, s, 0, 2.4, 1.4);
        box(g, 0.6, 0.4, 0.6, s, 0, 2.35, 2.1);
        box(g, 0.15, 0.15, 0.1, e, -0.22, 2.55, 1.85);
        box(g, 0.15, 0.15, 0.1, e, 0.22, 2.55, 1.85);
        box(g, 0.5, 0.15, 0.1, d, 0, 2.15, 2.15);
        for (var i=0;i<3;i++) box(g, 0.07, 0.15, 0.08, W, -0.15+i*0.15, 2.1, 2.2);
        for (var sg of [-1,1]) {
          box(g, 0.15, 0.35, 0.15, d, sg*0.35, 2.9, 1.4, 0, 0, -sg*0.4);
          box(g, 0.12, 0.35, 0.12, d, sg*0.5, 3.15, 1.35, 0, 0, -sg*0.7);
          box(g, 1.8, 0.15, 1, wing, sg*1.2, 1.6, 0.2);
          box(g, 1.5, 0.15, 0.7, wing, sg*2.1, 1.3, -0.1);
          box(g, 1, 0.15, 0.5, wing, sg*2.7, 1, -0.3);
        }
        // Only 2 legs (wyvern!)
        [[-0.65,0.4],[0.65,0.4]].forEach(([x,z]) => {
          box(g, 0.5, 0.9, 0.5, s, x, -0.2, z);
          box(g, 0.5, 0.4, 0.6, d, x, -0.8, z+0.1);
          for (var c=-1;c<=1;c++) box(g, 0.1, 0.15, 0.2, W, x+c*0.15, -1.05, z+0.4);
        });
        box(g, 0.9, 0.8, 0.7, s, 0, 0.7, -1.3);
        box(g, 0.6, 0.5, 0.6, s, 0, 0.5, -2);
        box(g, 0.4, 0.4, 0.6, d, 0, 0.3, -2.7, 0.5, 0, 0);
        return g;
      }
      
      // 5. TROLL — big green humanoid with regeneration
      function buildTroll() {
        var g = new THREE.Group();
        var s = mat(0x669944), d = mat(0x446622), cl = mat(0x442200);
        var wood = mat(0x5a3a1a), e = glow(0xff8800, 2.5);
        box(g, 2.2, 2.2, 1.5, s, 0, 0.3, 0);
        box(g, 1.8, 1.2, 0.15, d, 0, 0.5, 0.85);
        for (var i=0;i<3;i++) box(g, 1.5, 0.05, 0.1, d, 0, 0.9-i*0.4, 0.88);
        box(g, 1.4, 1.2, 1.3, s, 0, 2.2, 0.1);
        box(g, 0.9, 0.6, 0.7, s, 0, 2.0, 0.9);
        box(g, 0.2, 0.15, 0.15, e, -0.25, 2.4, 0.7);
        box(g, 0.2, 0.15, 0.15, e, 0.25, 2.4, 0.7);
        box(g, 0.6, 0.15, 0.1, K, 0, 1.8, 1);
        box(g, 0.15, 0.3, 0.1, W, -0.2, 1.75, 1.05, 0, 0, 3.14);
        box(g, 0.15, 0.3, 0.1, W, 0.2, 1.75, 1.05, 0, 0, 3.14);
        for (var sg of [-1,1]) {
          box(g, 1, 1.5, 1, s, sg*1.7, 0.8, 0);
          box(g, 0.9, 1.2, 0.9, s, sg*1.85, -0.5, 0.3);
          box(g, 1, 0.9, 1, d, sg*1.9, -1.5, 0.5);
          box(g, 1.1, 0.5, 1, cl, sg*0.55, -1.5, 0);
          box(g, 0.9, 1.2, 0.9, s, sg*0.55, -2.5, 0);
          box(g, 1, 0.4, 1.1, d, sg*0.55, -3.2, 0.15);
        }
        // Club
        box(g, 0.25, 1.5, 0.25, wood, 2, -1.8, 0.5);
        box(g, 0.5, 0.8, 0.5, wood, 2, -0.7, 0.5);
        for (var i=0;i<4;i++) { var a = (i/4)*Math.PI*2;
          box(g, 0.15, 0.25, 0.15, K, 2+Math.cos(a)*0.3, -0.7, 0.5+Math.sin(a)*0.3); }
        return g;
      }
      
      // 6. OGRE — fat ugly giant
      function buildOgre() {
        var g = new THREE.Group();
        var s = mat(0xaa8855), d = mat(0x886633), cl = mat(0x331a0a);
        var e = glow(0xff2200, 2.5);
        box(g, 2.5, 2, 1.8, s, 0, 0.5, 0);
        box(g, 2, 1.4, 0.15, d, 0, 0.6, 1.0);
        box(g, 1.6, 1.2, 1.5, s, 0, 2.4, 0.1);
        box(g, 1, 0.7, 0.8, s, 0, 2.1, 1.0);
        box(g, 0.25, 0.2, 0.1, e, -0.3, 2.6, 0.8);
        box(g, 0.25, 0.2, 0.1, e, 0.3, 2.6, 0.8);
        box(g, 0.7, 0.2, 0.1, K, 0, 1.85, 1.15);
        box(g, 0.2, 0.35, 0.15, W, -0.25, 1.8, 1.2);
        box(g, 0.2, 0.35, 0.15, W, 0.25, 1.8, 1.2);
        for (var sg of [-1,1]) {
          box(g, 1.1, 1.5, 1.1, s, sg*1.9, 0.9, 0);
          box(g, 1, 1.3, 1, s, sg*2, -0.4, 0.3);
          box(g, 1.1, 1, 1.1, d, sg*2.05, -1.5, 0.5);
          box(g, 1.3, 0.7, 1.3, cl, sg*0.6, -1.7, 0);
          box(g, 1.1, 1.3, 1.1, s, sg*0.6, -2.8, 0);
          box(g, 1.2, 0.5, 1.3, d, sg*0.6, -3.7, 0.15);
        }
        // Boulder
        box(g, 1.6, 1.6, 1.6, d, 2.3, -2.5, 0.5, 0.3, 0.3, 0.2);
        return g;
      }
      
      // 7. SKELETON LORD
      function buildSkeletonLord() {
        var g = new THREE.Group();
        var b = BONE, bD = mat(0xccbba0), cl = mat(0x1a001a);
        var e = glow(0xff2244, 3), cr = GOLD, j = glow(0xff00aa, 3);
        box(g, 2.8, 3.5, 0.2, cl, 0, 0.5, -0.9);
        // Spine
        for (var i=0;i<6;i++) box(g, 0.35, 0.35, 0.35, b, 0, 1.6-i*0.4, 0);
        // Ribs
        for (var i=0;i<4;i++) {
          box(g, 1.4, 0.15, 0.15, b, 0, 1.3-i*0.4, 0.15);
          box(g, 0.15, 0.5, 0.15, b, -0.7, 1.1-i*0.4, 0);
          box(g, 0.15, 0.5, 0.15, b, 0.7, 1.1-i*0.4, 0);
        }
        // Pelvis + legs
        box(g, 1.2, 0.3, 0.5, bD, 0, -0.4, 0);
        for (var sg of [-1,1]) {
          box(g, 0.3, 1.4, 0.3, b, sg*0.4, -1.2, 0);
          box(g, 0.35, 0.3, 0.6, bD, sg*0.4, -2, 0.15);
          box(g, 0.3, 1.2, 0.3, b, sg*0.4, -2.7, 0.1);
          box(g, 0.4, 0.3, 0.7, bD, sg*0.4, -3.4, 0.2);
        }
        // Skull
        box(g, 1, 1.1, 0.9, b, 0, 2.9, 0.1);
        box(g, 0.85, 0.5, 0.85, bD, 0, 2.3, 0.15);
        box(g, 0.3, 0.35, 0.1, K, -0.28, 2.9, 0.55);
        box(g, 0.3, 0.35, 0.1, K, 0.28, 2.9, 0.55);
        box(g, 0.15, 0.25, 0.1, e, -0.28, 2.9, 0.62);
        box(g, 0.15, 0.25, 0.1, e, 0.28, 2.9, 0.62);
        box(g, 0.15, 0.2, 0.1, K, 0, 2.7, 0.55);
        for (var i=0;i<5;i++) box(g, 0.13, 0.22, 0.1, b, -0.35+i*0.17, 2.3, 0.55);
        // Crown
        box(g, 1.3, 0.15, 1.2, cr, 0, 3.6, 0.1);
        for (var i=0;i<7;i++) { var a = (i-3)*0.32;
          box(g, 0.15, 0.5, 0.15, cr, Math.sin(a)*0.55, 3.85, 0.1+Math.cos(a)*0.4);
          box(g, 0.1, 0.15, 0.1, j, Math.sin(a)*0.55, 4.15, 0.1+Math.cos(a)*0.4); }
        // Arms
        for (var sg of [-1,1]) {
          box(g, 0.3, 1.2, 0.3, b, sg*1.1, 0.9, 0);
          box(g, 0.3, 1.2, 0.3, b, sg*1.3, -0.4, 0.2);
          box(g, 0.4, 0.3, 0.35, bD, sg*1.4, -1.1, 0.35);
          for (var f=-1;f<=1;f++) box(g, 0.08, 0.3, 0.08, b, sg*1.4+f*0.1, -1.45, 0.5);
        }
        // Cursed blade
        box(g, 0.12, 2, 0.2, STEEL, 1.6, -0.2, 0.7);
        box(g, 0.15, 0.2, 0.35, cr, 1.6, -1.2, 0.7);
        box(g, 0.12, 0.4, 0.2, cl, 1.6, -1.5, 0.7);
        return g;
      }
      
      // 8. GOBLIN KING
      function buildGoblinKing() {
        var g = new THREE.Group();
        var s = mat(0x66aa44), d = mat(0x446622), cl = mat(0x552200);
        var e = glow(0xffcc00, 2.5), cr = GOLD, j = glow(0xff0033, 3);
        box(g, 1.8, 1.5, 1.2, s, 0, 0.3, 0);
        box(g, 1.4, 0.9, 0.1, cl, 0, 0.5, 0.6);
        box(g, 1.2, 0.8, 1, s, 0, 1.7, 0);
        box(g, 0.9, 0.5, 0.6, s, 0, 1.6, 0.65);
        box(g, 0.15, 0.15, 0.1, e, -0.22, 1.85, 0.55);
        box(g, 0.15, 0.15, 0.1, e, 0.22, 1.85, 0.55);
        box(g, 0.4, 0.1, 0.1, K, 0, 1.4, 0.75);
        for (var i=0;i<3;i++) box(g, 0.07, 0.13, 0.06, W, -0.1+i*0.1, 1.35, 0.78);
        // Big pointed ears
        box(g, 0.4, 0.3, 0.15, s, -0.75, 2, 0, 0, 0, 0.4);
        box(g, 0.4, 0.3, 0.15, s, 0.75, 2, 0, 0, 0, -0.4);
        // Crown
        box(g, 1.1, 0.15, 0.9, cr, 0, 2.5, 0);
        for (var i=0;i<5;i++) { var a = (i-2)*0.4;
          box(g, 0.15, 0.4, 0.15, cr, Math.sin(a)*0.45, 2.7, Math.cos(a)*0.3);
          box(g, 0.1, 0.1, 0.1, j, Math.sin(a)*0.45, 2.95, Math.cos(a)*0.3); }
        for (var sg of [-1,1]) {
          box(g, 0.35, 1.1, 0.35, s, sg*1.05, 0.5, 0);
          box(g, 0.3, 1, 0.3, s, sg*1.15, -0.5, 0.15);
          box(g, 0.4, 0.3, 0.4, d, sg*1.2, -1.2, 0.25);
          box(g, 0.45, 1.3, 0.45, s, sg*0.4, -1.2, 0);
          box(g, 0.5, 0.35, 0.6, d, sg*0.4, -2, 0.1);
        }
        // Dagger
        box(g, 0.08, 0.7, 0.12, STEEL, 1.4, -1.4, 0.3);
        box(g, 0.15, 0.1, 0.2, cr, 1.4, -1.75, 0.3);
        box(g, 0.1, 0.25, 0.15, cl, 1.4, -1.95, 0.3);
        return g;
      }
      
      // 9. ORC WARCHIEF
      function buildOrcWarchief() {
        var g = new THREE.Group();
        var s = mat(0x447744), d = mat(0x2a4a2a), cl = mat(0x331a0a);
        var e = glow(0xffcc00, 2.5), tusk = W, cr = GOLD;
        box(g, 2, 1.8, 1.3, s, 0, 0.3, 0);
        box(g, 1.5, 1, 0.1, d, 0, 0.4, 0.7);
        box(g, 1.4, 1.1, 1.1, s, 0, 2.1, 0.1);
        box(g, 1, 0.6, 0.7, s, 0, 1.9, 0.85);
        box(g, 0.2, 0.15, 0.1, e, -0.28, 2.4, 0.7);
        box(g, 0.2, 0.15, 0.1, e, 0.28, 2.4, 0.7);
        box(g, 0.55, 0.15, 0.1, K, 0, 1.7, 1.05);
        // Tusks
        box(g, 0.15, 0.35, 0.1, tusk, -0.25, 1.9, 1.1, 0, 0, 0.3);
        box(g, 0.15, 0.35, 0.1, tusk, 0.25, 1.9, 1.1, 0, 0, -0.3);
        // Head spikes
        box(g, 0.15, 0.4, 0.15, d, -0.35, 2.85, 0.1, 0, 0, 0.4);
        box(g, 0.15, 0.4, 0.15, d, 0.35, 2.85, 0.1, 0, 0, -0.4);
        for (var sg of [-1,1]) {
          box(g, 1, 1.3, 1, s, sg*1.5, 0.7, 0);
          box(g, 0.9, 1.1, 0.9, s, sg*1.65, -0.4, 0.2);
          box(g, 1, 0.8, 1, d, sg*1.7, -1.3, 0.4);
          box(g, 1, 0.4, 0.9, cl, sg*0.55, -1.1, 0);
          box(g, 0.85, 1.2, 0.85, s, sg*0.55, -2.1, 0);
          box(g, 1, 0.4, 1.1, d, sg*0.55, -2.8, 0.1);
        }
        // Big axe
        box(g, 0.15, 2.5, 0.15, mat(0x2a1a0a), 2, -0.7, 0.6);
        box(g, 1.4, 1, 0.15, STEEL, 2, 0.5, 0.6);
        box(g, 0.25, 0.4, 0.25, cr, 2, 0.5, 0.6);
        box(g, 0.6, 0.9, 0.1, STEEL, 2, 0.5, 0.6);
        return g;
      }
      
      // 10. VAMPIRE LORD
      function buildVampireLord() {
        var g = new THREE.Group();
        var s = mat(0xddccdd), d = mat(0x0a0a1a), cape = mat(0x220000);
        var e = glow(0xff1144, 3), collar = mat(0xcc0000), cr = GOLD, hair = mat(0x0a0a0a);
        box(g, 2.8, 3.5, 0.2, cape, 0, 0.3, -0.85);
        box(g, 1.3, 1.6, 0.9, d, 0, 0.5, 0);
        box(g, 1, 1, 0.2, collar, 0, 0.4, 0.45);
        box(g, 0.7, 0.7, 0.7, s, 0, 2.1, 0);
        box(g, 0.75, 0.15, 0.4, hair, 0, 2.5, 0);
        box(g, 0.15, 0.4, 0.15, hair, -0.35, 2.2, 0);
        box(g, 0.15, 0.4, 0.15, hair, 0.35, 2.2, 0);
        box(g, 0.15, 0.1, 0.05, e, -0.2, 2.15, 0.35);
        box(g, 0.15, 0.1, 0.05, e, 0.2, 2.15, 0.35);
        box(g, 0.3, 0.08, 0.05, mat(0x440000), 0, 1.85, 0.35);
        box(g, 0.05, 0.15, 0.05, W, -0.1, 1.8, 0.36, 0, 0, 3.14);
        box(g, 0.05, 0.15, 0.05, W, 0.1, 1.8, 0.36, 0, 0, 3.14);
        for (var sg of [-1,1]) {
          box(g, 0.35, 1.2, 0.35, d, sg*1, 0.5, 0);
          box(g, 0.35, 1, 0.35, d, sg*1.1, -0.4, 0.15);
          box(g, 0.4, 0.35, 0.35, s, sg*1.2, -1.1, 0.25);
          for (var f=-1;f<=1;f++) box(g, 0.06, 0.25, 0.06, s, sg*1.2+f*0.1, -1.4, 0.35);
          box(g, 0.4, 1.4, 0.4, d, sg*0.4, -1.3, 0);
          box(g, 0.45, 0.4, 0.55, K, sg*0.4, -2.2, 0.15);
        }
        // High collar
        box(g, 0.4, 1, 0.2, collar, -0.55, 2.5, 0, 0, 0, 0.4);
        box(g, 0.4, 1, 0.2, collar, 0.55, 2.5, 0, 0, 0, -0.4);
        // Pendant
        box(g, 0.15, 0.15, 0.05, cr, 0, 1.4, 0.48);
        return g;
      }
      
      // 11. WRAITH — hooded shadow
      function buildWraith() {
        var g = new THREE.Group();
        var cl = mat(0x0a0a1a, {emissive:0x100020, emissiveIntensity:0.5});
        var clD = mat(0x1a1a2a), e = glow(0x88ff44, 3), wisp = glow(0x44ff88, 2);
        box(g, 1.6, 0.4, 1.2, cl, 0, -3.2, 0);
        box(g, 1.4, 0.6, 1.1, cl, 0, -2.6, 0);
        box(g, 1.2, 0.8, 1, cl, 0, -1.8, 0);
        box(g, 1, 0.8, 0.9, cl, 0, -1, 0);
        box(g, 0.9, 0.8, 0.8, cl, 0, -0.2, 0);
        box(g, 1, 0.8, 0.8, clD, 0, 0.6, 0);
        // Hood
        box(g, 1, 1, 0.9, clD, 0, 1.4, 0);
        box(g, 0.8, 0.6, 0.7, clD, 0, 2, 0);
        box(g, 0.5, 0.4, 0.5, K, 0, 1.9, 0.1);
        box(g, 0.12, 0.12, 0.08, e, -0.15, 1.95, 0.35);
        box(g, 0.12, 0.12, 0.08, e, 0.15, 1.95, 0.35);
        // Wispy arms
        for (var sg of [-1,1]) {
          box(g, 0.3, 1.2, 0.3, clD, sg*0.9, 0.6, 0, 0, 0, sg*0.3);
          box(g, 0.25, 1, 0.25, cl, sg*1.2, -0.3, 0.2);
          box(g, 0.35, 0.4, 0.4, cl, sg*1.4, -1, 0.3);
          for (var f=-1;f<=1;f++) box(g, 0.08, 0.35, 0.08, cl, sg*1.4+f*0.1, -1.4, 0.4);
        }
        // Bottom wisps
        for (var i=0;i<6;i++) { var a = (i/6)*Math.PI*2;
          box(g, 0.3, 0.6, 0.3, cl, Math.cos(a)*0.5, -3.5, Math.sin(a)*0.4, 0, 0, 0.2);
          box(g, 0.1, 0.3, 0.1, wisp, Math.cos(a)*0.5, -3.8, Math.sin(a)*0.4); }
        return g;
      }
      
      // 12. TREANT — tree person
      function buildTreant() {
        var g = new THREE.Group();
        var bark = mat(0x553311), barkD = mat(0x2a1a0a), moss = mat(0x2a5a2a);
        var leaf = mat(0x3a7a3a), e = glow(0xffaa00, 2.5);
        // Trunk
        box(g, 2, 3, 1.8, bark, 0, 0, 0);
        box(g, 1.6, 0.5, 1.5, barkD, 0, 1.5, 0);
        box(g, 2.2, 0.3, 2, barkD, 0, -1.5, 0);
        for (var i=0;i<4;i++) box(g, 1.8, 0.08, 0.05, barkD, 0, 1.2-i*0.6, 0.91);
        // Foliage crown
        box(g, 2.5, 1.2, 2.5, leaf, 0, 2.5, 0);
        box(g, 2, 1, 2, mat(0x4a8a4a), 0, 3.3, 0);
        box(g, 1.4, 0.8, 1.4, mat(0x5a9a5a), 0, 4, 0);
        box(g, 1.8, 0.6, 1.2, moss, 0, 2.1, 0);
        // Face
        box(g, 0.35, 0.2, 0.1, e, -0.4, 0.7, 0.95);
        box(g, 0.35, 0.2, 0.1, e, 0.4, 0.7, 0.95);
        box(g, 0.7, 0.15, 0.1, barkD, 0, 0.2, 0.95);
        box(g, 0.55, 0.25, 0.1, barkD, 0, 0.35, 0.95);
        // Arms (branches)
        for (var sg of [-1,1]) {
          box(g, 1.4, 0.6, 0.6, bark, sg*1.6, 0.5, 0);
          box(g, 1, 0.5, 0.5, bark, sg*2.4, 0.2, 0.2, 0, 0, -sg*0.3);
          box(g, 0.8, 0.4, 0.4, barkD, sg*2.9, -0.3, 0.4, 0, 0, -sg*0.5);
          for (var f=-1;f<=1;f++) box(g, 0.15, 0.5, 0.15, bark, sg*3.1+f*0.2, -0.8, 0.5);
        }
        // Root legs
        for (var sg of [-1,1]) {
          box(g, 0.9, 1.5, 0.9, bark, sg*0.6, -2, 0);
          box(g, 1.2, 0.4, 1.4, barkD, sg*0.6, -2.9, 0.2);
          box(g, 0.4, 0.3, 0.6, barkD, sg*0.8, -3.1, 0.7);
        }
        return g;
      }
      
      // 13. NAGA QUEEN
      function buildNagaQueen() {
        var g = new THREE.Group();
        var snake = mat(0x22aa44, {roughness:0.5, emissive:0x002200, emissiveIntensity:0.4});
        var snakeD = mat(0x116622), scale = mat(0x66cc44);
        var skin = mat(0xffddaa), e = glow(0xffcc00, 3), cr = GOLD, j = glow(0xff0066, 3);
        // Coiled serpentine body
        box(g, 2.5, 0.7, 2.5, snake, 0, -3, 0);
        box(g, 2, 0.7, 2, snakeD, 0, -2.3, 0.3);
        box(g, 1.8, 0.7, 1.8, snake, 0.2, -1.6, -0.2);
        box(g, 1.5, 0.7, 1.5, snakeD, 0.3, -1, -0.4);
        box(g, 1.2, 1, 1.2, snake, 0.3, -0.3, -0.3);
        // Torso (humanoid upper)
        box(g, 1.2, 1.2, 0.9, skin, 0, 0.8, 0);
        box(g, 1, 0.9, 0.8, snake, 0, 0.8, -0.4);
        // Scaled bikini
        box(g, 1.1, 0.3, 1, snakeD, 0, 1.2, 0);
        box(g, 0.8, 0.3, 0.7, snakeD, 0, 0.3, 0);
        // Head
        box(g, 0.9, 0.9, 0.85, skin, 0, 2.1, 0);
        box(g, 0.8, 0.3, 0.6, snake, 0, 2.5, -0.1);
        box(g, 0.15, 0.15, 0.1, e, -0.22, 2.15, 0.4);
        box(g, 0.15, 0.15, 0.1, e, 0.22, 2.15, 0.4);
        box(g, 0.3, 0.05, 0.05, mat(0xaa0033), 0, 1.85, 0.4);
        // Snake hood
        box(g, 0.5, 1.2, 0.2, snakeD, -0.65, 2.3, 0, 0, 0, 0.3);
        box(g, 0.5, 1.2, 0.2, snakeD, 0.65, 2.3, 0, 0, 0, -0.3);
        // Crown
        box(g, 1.1, 0.15, 0.9, cr, 0, 2.6, 0);
        for (var i=0;i<5;i++) { var a = (i-2)*0.4;
          box(g, 0.13, 0.4, 0.13, cr, Math.sin(a)*0.45, 2.8, Math.cos(a)*0.3);
          box(g, 0.09, 0.1, 0.09, j, Math.sin(a)*0.45, 3.05, Math.cos(a)*0.3); }
        // Arms
        for (var sg of [-1,1]) {
          box(g, 0.3, 1.2, 0.3, skin, sg*0.85, 1, 0);
          box(g, 0.25, 1, 0.25, skin, sg*1.05, 0, 0.15);
          box(g, 0.3, 0.3, 0.35, skin, sg*1.15, -0.7, 0.25);
        }
        // Snake tail tip
        box(g, 0.6, 0.6, 0.6, snakeD, -1.4, -2.7, 0.7);
        box(g, 0.5, 0.5, 0.5, snake, -1.8, -2.9, 1);
        box(g, 0.4, 0.4, 0.6, snakeD, -2.2, -3, 1.3);
        return g;
      }
      
      // 14. PHOENIX
      function buildPhoenix() {
        var g = new THREE.Group();
        var fire = glow(0xff4400, 3), fireY = glow(0xffaa00, 3), body = mat(0xdd2200, {emissive:0x550000, emissiveIntensity:0.5});
        var beak = mat(0xffcc00), e = glow(0xffffff, 3);
        box(g, 1.3, 1, 2, body, 0, 1, 0);
        box(g, 0.7, 0.6, 0.7, body, 0, 2.2, 0.9);
        box(g, 0.55, 0.4, 0.5, body, 0, 2.15, 1.4);
        box(g, 0.25, 0.2, 0.4, beak, 0, 2, 1.7);
        box(g, 0.15, 0.1, 0.1, e, -0.2, 2.3, 1.15);
        box(g, 0.15, 0.1, 0.1, e, 0.2, 2.3, 1.15);
        // Crest
        box(g, 0.15, 0.5, 0.15, fire, -0.2, 2.8, 0.8, 0, 0, 0.3);
        box(g, 0.15, 0.6, 0.15, fireY, 0, 2.9, 0.7);
        box(g, 0.15, 0.5, 0.15, fire, 0.2, 2.8, 0.8, 0, 0, -0.3);
        // Fire wings
        for (var sg of [-1,1]) {
          box(g, 1.6, 0.15, 1, fireY, sg*1.3, 1.5, 0);
          box(g, 1.8, 0.15, 0.8, fire, sg*1.7, 1.2, -0.2);
          box(g, 1.4, 0.15, 0.6, fireY, sg*2.3, 0.9, -0.4);
          box(g, 1, 0.15, 0.4, fire, sg*2.8, 0.6, -0.5);
          for (var i=0;i<3;i++) box(g, 0.3, 0.4, 0.3, fireY, sg*(1.4+i*0.5), 1.7+i*0.1, -0.3);
        }
        // Long tail feathers
        for (var i=0;i<4;i++) {
          box(g, 0.3, 0.3, 1.5+i*0.5, i%2 ? fireY : fire, (i-1.5)*0.2, 0.8-i*0.15, -1.3-i*0.3);
          box(g, 0.2, 0.2, 0.5, fire, (i-1.5)*0.3, 0.5-i*0.15, -2.5-i*0.3);
        }
        // Legs
        for (var sg of [-1,1]) {
          box(g, 0.25, 0.8, 0.25, fireY, sg*0.5, -0.3, 0.6);
          box(g, 0.35, 0.15, 0.5, beak, sg*0.5, -0.7, 0.8);
          for (var f=-1;f<=1;f++) box(g, 0.08, 0.3, 0.08, beak, sg*0.5+f*0.1, -0.9, 1);
        }
        return g;
      }
      
      // 15. CERBERUS — 3-headed dog
      function buildCerberus() {
        var g = new THREE.Group();
        var fur = mat(0x2a1a1a), furD = mat(0x0a0505), furL = mat(0x4a2a2a);
        var e = glow(0xff2200, 3), tusk = W, collar = mat(0xaa2222), spk = STEEL;
        box(g, 2, 1.5, 3, fur, 0, 0.5, 0);
        box(g, 1.6, 0.8, 2.5, furL, 0, 1, 0);
        box(g, 1.8, 0.3, 2.6, collar, 0, 1.5, 0);
        for (var i=0;i<5;i++) box(g, 0.15, 0.3, 0.15, spk, 0, 1.8, -1+i*0.5, 0, 0, 0.3);
        // 3 heads
        var heads = [-1, 0, 1];
        heads.forEach((hx) => {
          var x = hx * 0.7;
          box(g, 0.7, 0.7, 0.7, fur, x, 1.3, 1.6, 0, 0, hx*0.2);
          box(g, 0.55, 0.5, 0.7, furL, x + hx*0.15, 1.2, 2.2);
          box(g, 0.4, 0.35, 0.4, furD, x + hx*0.2, 1.15, 2.65);
          box(g, 0.15, 0.15, 0.1, e, x - 0.15 + hx*0.1, 1.45, 1.95);
          box(g, 0.15, 0.15, 0.1, e, x + 0.15 + hx*0.1, 1.45, 1.95);
          box(g, 0.4, 0.1, 0.1, K, x + hx*0.2, 1.05, 2.85);
          for (var f=-1;f<=1;f++) box(g, 0.06, 0.15, 0.06, tusk, x + hx*0.2 + f*0.1, 1.0, 2.85, 0, 0, 3.14);
          box(g, 0.15, 0.3, 0.15, fur, x - 0.25, 1.75, 1.6, 0, 0, 0.3);
          box(g, 0.15, 0.3, 0.15, fur, x + 0.25, 1.75, 1.6, 0, 0, -0.3);
        });
        // 4 legs
        [[-0.7,0.9],[0.7,0.9],[-0.7,-0.9],[0.7,-0.9]].forEach(([x,z]) => {
          box(g, 0.55, 1.3, 0.55, fur, x, -0.5, z);
          box(g, 0.6, 0.5, 0.7, furD, x, -1.1, z+0.1);
          for (var c=-1;c<=1;c++) box(g, 0.1, 0.2, 0.2, K, x+c*0.15, -1.4, z+0.4);
        });
        // Tail (snake-like)
        box(g, 0.3, 0.3, 1, furD, 0, 1.3, -1.7);
        box(g, 0.25, 0.25, 0.8, furD, 0, 1.6, -2.4, -0.5, 0, 0);
        box(g, 0.2, 0.2, 0.6, furD, 0, 2, -2.8, -0.8, 0, 0);
        box(g, 0.25, 0.35, 0.25, e, 0, 2.3, -2.9);
        return g;
      }
      
      // 16. GIANT SPIDER
      function buildGiantSpider() {
        var g = new THREE.Group();
        var dark = mat(0x1a0a1a), red = mat(0x550000), e = glow(0xff2244, 3), hair = mat(0x2a0a1a);
        // Abdomen
        box(g, 2, 1.6, 2, dark, 0, 1, -1.5);
        box(g, 1.6, 1.2, 1.6, red, 0, 1, -1.5);
        for (var i=0;i<8;i++) { var a = (i/8)*Math.PI*2;
          box(g, 0.15, 0.5, 0.15, hair, Math.cos(a)*1, 1+Math.sin(a)*0.6, -1.5+Math.sin(a)*0.8, Math.sin(a)*0.5, 0, Math.cos(a)*0.5); }
        // Thorax
        box(g, 1.4, 1, 1.4, dark, 0, 0.8, 0.3);
        // Head
        box(g, 1, 0.9, 1, dark, 0, 0.6, 1.3);
        for (var sg of [-1,1]) {
          box(g, 0.2, 0.2, 0.1, e, sg*0.3, 0.85, 1.75);
          box(g, 0.12, 0.12, 0.1, e, sg*0.55, 0.75, 1.7);
          // Fangs
          box(g, 0.15, 0.4, 0.15, W, sg*0.2, 0.3, 1.8, 0, 0, -sg*0.1);
        }
        // 8 legs
        for (var sg of [-1,1]) {
          for (var i=0;i<4;i++) {
            var z = -0.8 + i*0.6;
            var spread = 0.3 + i*0.15;
            box(g, 1.3, 0.3, 0.3, dark, sg*1.3, 1, z, 0, 0, sg*0.9);
            box(g, 0.3, 0.3, 0.3, red, sg*2.2, 1.4, z+0.2);
            box(g, 0.25, 1.8, 0.25, dark, sg*2.9, 0.5, z+0.4, 0, 0, -sg*0.4);
            box(g, 0.35, 0.25, 0.5, dark, sg*3.3, -0.5, z+0.6);
          }
        }
        return g;
      }
      
      // 17. FIRE ELEMENTAL
      function buildFireElemental() {
        var g = new THREE.Group();
        var fire = glow(0xff3300, 3), fireY = glow(0xffaa00, 3), fireW = glow(0xffffaa, 3);
        var dark = mat(0x1a0000), rock = mat(0x220a00);
        // Core body (burning rock)
        box(g, 1.8, 2.2, 1.2, rock, 0, 0.5, 0);
        box(g, 1.4, 0.6, 0.9, fire, 0, 1.3, 0.7);
        box(g, 1.2, 0.4, 0.7, fireY, 0, 0.6, 0.7);
        for (var i=0;i<4;i++) box(g, 1.5, 0.08, 0.05, fire, 0, 1.6-i*0.5, 0.61);
        // Head (flame)
        box(g, 0.9, 0.8, 0.9, fire, 0, 2.4, 0.1);
        box(g, 0.6, 0.5, 0.6, fireY, 0, 2.9, 0.1);
        box(g, 0.4, 0.4, 0.4, fireW, 0, 3.3, 0.1);
        for (var i=0;i<3;i++) box(g, 0.15, 0.6, 0.15, fire, -0.3+i*0.3, 3.5, 0.1, 0, 0, (i-1)*0.2);
        // Eyes
        box(g, 0.2, 0.15, 0.1, fireW, -0.22, 2.5, 0.55);
        box(g, 0.2, 0.15, 0.1, fireW, 0.22, 2.5, 0.55);
        // Arms of fire
        for (var sg of [-1,1]) {
          box(g, 0.5, 0.7, 0.5, rock, sg*1.3, 0.9, 0);
          box(g, 0.5, 0.5, 0.5, fire, sg*1.6, 0.4, 0.1);
          box(g, 0.6, 0.6, 0.6, fireY, sg*1.7, -0.2, 0.2);
          for (var i=0;i<3;i++) box(g, 0.15, 0.4, 0.15, fire, sg*(1.7+i*0.1), -0.7-i*0.1, 0.3);
        }
        // Legs
        for (var sg of [-1,1]) {
          box(g, 0.6, 1.2, 0.6, rock, sg*0.5, -1, 0);
          box(g, 0.7, 0.4, 0.8, fire, sg*0.5, -1.7, 0.1);
        }
        // Rising fire columns behind
        for (var i=0;i<4;i++) box(g, 0.4, 1.5, 0.4, i%2 ? fire : fireY, (i-1.5)*0.4, 1.5, -0.8);
        return g;
      }
      
      // 18. ICE GIANT
      function buildIceGiant() {
        var g = new THREE.Group();
        var ice = mat(0x88ddff, {roughness:0.1, metalness:0.4, transparent:true, opacity:0.85, emissive:0x2266aa, emissiveIntensity:0.5});
        var iceD = mat(0x336699), e = glow(0xaaffff, 3), white = W, glowB = glow(0x66eeff, 3);
        // Torso (frozen armor)
        box(g, 2.6, 2.2, 1.8, ice, 0, 0.5, 0);
        box(g, 2, 0.4, 1.5, iceD, 0, -0.5, 0);
        box(g, 1.5, 1.4, 0.15, glowB, 0, 0.6, 0.95);
        for (var i=0;i<3;i++) box(g, 1, 0.2, 0.1, iceD, 0, 1 - i * 0.5, 1);
        // Head
        box(g, 1.3, 1.2, 1.2, ice, 0, 2.3, 0);
        box(g, 0.9, 0.4, 0.9, iceD, 0, 2.9, 0);
        box(g, 0.2, 0.2, 0.15, e, -0.3, 2.4, 0.6);
        box(g, 0.2, 0.2, 0.15, e, 0.3, 2.4, 0.6);
        box(g, 0.7, 0.2, 0.1, K, 0, 1.9, 0.6);
        for (var i=0;i<4;i++) box(g, 0.12, 0.25, 0.1, white, -0.3+i*0.2, 1.9, 0.62, 0, 0, 3.14);
        // Ice crown
        for (var i=0;i<5;i++) { var a = (i-2)*0.4;
          box(g, 0.2, 0.7, 0.2, glowB, Math.sin(a)*0.5, 3.3, Math.cos(a)*0.4, 0, 0, Math.sin(a)*0.3); }
        // Shoulders (ice boulders)
        for (var sg of [-1,1]) {
          box(g, 1.2, 1.2, 1.2, ice, sg*1.9, 1.2, 0);
          box(g, 1, 1, 1, ice, sg*2, 0, 0.2);
          box(g, 1, 1, 1, ice, sg*2.1, -1.2, 0.3);
          box(g, 1.1, 0.8, 1.1, iceD, sg*2.2, -2.2, 0.5);
          for (var f=-1;f<=1;f++) box(g, 0.2, 0.5, 0.2, glowB, sg*2.2+f*0.3, -2.6, 0.9, 0.4, 0, 0);
          // Ice shards on shoulder
          box(g, 0.2, 0.8, 0.2, glowB, sg*2, 2.3, 0, 0, 0, sg*0.3);
          box(g, 0.15, 0.6, 0.15, glowB, sg*2.3, 2.1, 0.3, 0, 0, sg*0.6);
          // Legs
          box(g, 1.1, 1.5, 1.1, ice, sg*0.7, -2.2, 0);
          box(g, 1.2, 0.5, 1.5, iceD, sg*0.7, -3.1, 0.15);
        }
        // Ice shards around
        for (var i=0;i<6;i++) { var a = (i/6)*Math.PI*2;
          box(g, 0.3, 0.6, 0.3, glowB, Math.cos(a)*2.8, 2+Math.sin(i*1.7)*0.5, Math.sin(a)*2.8, 0, 0, Math.cos(a)*0.4); }
        return g;
      }
      
      // 19. DEATH KNIGHT
      function buildDeathKnight() {
        var g = new THREE.Group();
        var armor = mat(0x1a1a22, {metalness:0.7, roughness:0.35}), armD = mat(0x0a0a12);
        var cape = mat(0x220000), e = glow(0xaa00ff, 3), cr = mat(0x662288, {metalness:0.8});
        var bone = BONE, glowM = glow(0xaa00ff, 3);
        box(g, 2.8, 3.5, 0.2, cape, 0, 0.4, -0.9);
        box(g, 1.6, 1.8, 1.2, armor, 0, 0.5, 0);
        box(g, 1.4, 1, 0.15, armD, 0, 0.6, 0.65);
        box(g, 1.2, 0.4, 0.1, glowM, 0, 0.7, 0.7);
        for (var i=0;i<4;i++) box(g, 1.5, 0.1, 0.1, cr, 0, 1.4-i*0.4, 0.6);
        // Head (undead in helm)
        box(g, 0.9, 0.9, 0.9, armor, 0, 2.2, 0);
        box(g, 0.85, 0.4, 0.4, armD, 0, 1.9, 0.4);
        box(g, 0.15, 0.25, 0.1, e, -0.22, 2.25, 0.5);
        box(g, 0.15, 0.25, 0.1, e, 0.22, 2.25, 0.5);
        box(g, 0.7, 0.2, 0.2, armD, 0, 1.7, 0.5);
        // Crown/helmet crest
        box(g, 1, 0.15, 0.9, cr, 0, 2.85, 0);
        for (var i=0;i<5;i++) { var a = (i-2)*0.4;
          box(g, 0.15, 0.5, 0.15, cr, Math.sin(a)*0.45, 3.1, Math.cos(a)*0.3, 0, 0, Math.sin(a)*0.3); }
        // Shoulder pauldrons
        for (var sg of [-1,1]) {
          box(g, 1.2, 0.7, 1.1, armor, sg*1.1, 1.5, 0);
          box(g, 1, 0.5, 0.9, armD, sg*1.2, 1.1, 0);
          box(g, 0.9, 0.4, 0.8, cr, sg*1.3, 0.8, 0);
          // Spikes
          box(g, 0.15, 0.5, 0.15, cr, sg*1.1, 2.1, 0, 0, 0, sg*0.3);
          box(g, 0.15, 0.5, 0.15, cr, sg*1.3, 2.05, 0.4, 0, 0, sg*0.3);
          // Arms
          box(g, 0.5, 1.2, 0.5, armor, sg*1.4, 0.4, 0.15);
          box(g, 0.5, 1, 0.5, armor, sg*1.5, -0.6, 0.3);
          box(g, 0.6, 0.4, 0.6, armD, sg*1.55, -1.3, 0.4);
        }
        // Legs
        for (var sg of [-1,1]) {
          box(g, 0.7, 1.5, 0.7, armor, sg*0.45, -1.2, 0);
          box(g, 0.8, 0.5, 1, armD, sg*0.45, -2.1, 0.15);
        }
        // Greatsword
        box(g, 0.2, 3, 0.3, STEEL, 1.8, -0.1, 0.6);
        box(g, 0.5, 0.2, 0.5, cr, 1.8, -1.6, 0.6);
        box(g, 0.3, 0.5, 0.3, armD, 1.8, -1.95, 0.6);
        box(g, 0.15, 0.3, 0.15, glowM, 1.8, 1.4, 0.6);
        return g;
      }
      
      // 20. DRAGON TURTLE
      function buildDragonTurtle() {
        var g = new THREE.Group();
        var shell = mat(0x2a5a2a), shellD = mat(0x1a3a1a), shellL = mat(0x4a7a4a);
        var skin = mat(0x446644), skinD = mat(0x2a4a2a), e = glow(0xffcc00, 3), horn = BONE;
        // Shell (segmented dome)
        box(g, 3.2, 1, 3.2, shell, 0, 1.8, 0);
        box(g, 2.6, 0.7, 2.6, shellD, 0, 2.3, 0);
        box(g, 1.8, 0.5, 1.8, shellL, 0, 2.7, 0);
        box(g, 1, 0.3, 1, shellD, 0, 3, 0);
        for (var i=0;i<5;i++) box(g, 0.3, 0.15, 0.3, shellD, 0, 3.2, -1+i*0.5);
        // Shell pattern
        for (var i=0;i<4;i++) for (var j=0;j<4;j++) box(g, 0.4, 0.1, 0.4, shellD, -1.2+i*0.8, 1.3, -1.2+j*0.8);
        // Belly
        box(g, 2.8, 0.5, 2.8, mat(0xddcc88), 0, 1.3, 0);
        // Head (dragon)
        box(g, 1.2, 1, 1.2, skin, 0, 1.4, 1.9);
        box(g, 0.9, 0.6, 0.9, skinD, 0, 1.2, 2.6);
        box(g, 0.7, 0.4, 0.6, skin, 0, 1.1, 3.1);
        box(g, 0.15, 0.15, 0.1, e, -0.22, 1.55, 2.4);
        box(g, 0.15, 0.15, 0.1, e, 0.22, 1.55, 2.4);
        box(g, 0.5, 0.1, 0.1, K, 0, 1, 3.3);
        for (var i=0;i<3;i++) box(g, 0.07, 0.15, 0.08, W, -0.15+i*0.15, 0.95, 3.35);
        // Horns
        box(g, 0.15, 0.4, 0.15, horn, -0.35, 2, 1.9, 0, 0, 0.3);
        box(g, 0.15, 0.4, 0.15, horn, 0.35, 2, 1.9, 0, 0, -0.3);
        box(g, 0.12, 0.35, 0.12, horn, -0.5, 2.3, 1.9, 0, 0, 0.5);
        box(g, 0.12, 0.35, 0.12, horn, 0.5, 2.3, 1.9, 0, 0, -0.5);
        // Neck spikes
        for (var i=0;i<3;i++) box(g, 0.15, 0.3, 0.15, horn, 0, 1.9, 1.4-i*0.2);
        // Flippers
        for (var sg of [-1,1]) {
          box(g, 1.5, 0.4, 0.9, skin, sg*2, 1, 1);
          box(g, 1, 0.3, 0.7, skinD, sg*2.8, 0.8, 1.1);
          box(g, 1.5, 0.4, 1.2, skin, sg*2, 1, -1.2);
          box(g, 1, 0.3, 1, skinD, sg*2.8, 0.8, -1.3);
        }
        // Tail
        box(g, 1.2, 0.8, 1.2, skin, 0, 1.2, -2);
        box(g, 0.9, 0.6, 0.9, skinD, 0, 1, -2.8);
        box(g, 0.6, 0.5, 0.7, skin, 0, 0.9, -3.4);
        box(g, 0.4, 0.4, 0.5, horn, 0, 0.8, -3.9);
        return g;
      }
      
      // ============================================================================
      // ============================ 20 MINIONS ====================================
      // ============================================================================
      
      // 1. GOBLIN
      function buildGoblin() {
        var g = new THREE.Group();
        var s = mat(0x66aa44), d = mat(0x446622), e = glow(0xffcc00, 2.5), cl = mat(0x552200);
        box(g, 0.8, 0.9, 0.5, s, 0, 0.3, 0);
        box(g, 0.6, 0.5, 0.5, s, 0, 1.1, 0);
        box(g, 0.4, 0.3, 0.3, s, 0, 1.05, 0.35);
        box(g, 0.1, 0.1, 0.05, e, -0.12, 1.2, 0.3);
        box(g, 0.1, 0.1, 0.05, e, 0.12, 1.2, 0.3);
        box(g, 0.25, 0.2, 0.1, s, -0.45, 1.25, 0, 0, 0, 0.4);
        box(g, 0.25, 0.2, 0.1, s, 0.45, 1.25, 0, 0, 0, -0.4);
        for (var sg of [-1,1]) {
          box(g, 0.25, 0.7, 0.25, s, sg*0.55, 0.3, 0);
          box(g, 0.3, 0.25, 0.35, d, sg*0.6, -0.2, 0.1);
          box(g, 0.3, 0.6, 0.3, s, sg*0.25, -0.6, 0);
          box(g, 0.35, 0.25, 0.4, d, sg*0.25, -1, 0.05);
        }
        box(g, 0.06, 0.5, 0.1, STEEL, 0.8, -0.3, 0.3);
        box(g, 0.12, 0.08, 0.15, cl, 0.8, -0.65, 0.3);
        return g;
      }
      
      // 2. ORC
      function buildOrc() {
        var g = new THREE.Group();
        var s = mat(0x447744), d = mat(0x2a4a2a), e = glow(0xffcc00, 2.5), tusk = W, cl = mat(0x331a0a);
        box(g, 1, 1.1, 0.7, s, 0, 0.3, 0);
        box(g, 0.7, 0.6, 0.5, d, 0, 0.5, 0.4);
        box(g, 0.7, 0.7, 0.7, s, 0, 1.3, 0);
        box(g, 0.4, 0.3, 0.4, s, 0, 1.15, 0.5);
        box(g, 0.12, 0.1, 0.05, e, -0.18, 1.45, 0.35);
        box(g, 0.12, 0.1, 0.05, e, 0.18, 1.45, 0.35);
        box(g, 0.3, 0.08, 0.05, K, 0, 1.05, 0.55);
        box(g, 0.1, 0.25, 0.08, tusk, -0.15, 1.15, 0.6, 0, 0, 0.3);
        box(g, 0.1, 0.25, 0.08, tusk, 0.15, 1.15, 0.6, 0, 0, -0.3);
        for (var sg of [-1,1]) {
          box(g, 0.35, 0.8, 0.35, s, sg*0.75, 0.4, 0);
          box(g, 0.3, 0.7, 0.3, s, sg*0.85, -0.4, 0.15);
          box(g, 0.35, 0.3, 0.4, d, sg*0.9, -0.9, 0.25);
          box(g, 0.4, 0.9, 0.4, s, sg*0.3, -0.9, 0);
          box(g, 0.45, 0.3, 0.5, d, sg*0.3, -1.5, 0.05);
        }
        box(g, 0.1, 1.2, 0.1, mat(0x2a1a0a), 1.1, -0.3, 0.3);
        box(g, 0.6, 0.5, 0.1, STEEL, 1.1, 0.4, 0.3);
        return g;
      }
      
      // 3. SKELETON
      function buildSkeleton() {
        var g = new THREE.Group();
        var b = BONE, e = glow(0xff2200, 3);
        for (var i=0;i<4;i++) box(g, 0.2, 0.2, 0.2, b, 0, 1.1-i*0.3, 0);
        for (var i=0;i<3;i++) { box(g, 0.7, 0.1, 0.1, b, 0, 0.9-i*0.3, 0.05);
          box(g, 0.1, 0.3, 0.1, b, -0.35, 0.8-i*0.3, 0); box(g, 0.1, 0.3, 0.1, b, 0.35, 0.8-i*0.3, 0); }
        box(g, 0.6, 0.15, 0.3, b, 0, -0.4, 0);
        box(g, 0.6, 0.7, 0.6, b, 0, 1.7, 0.05);
        box(g, 0.5, 0.3, 0.55, b, 0, 1.25, 0.1);
        box(g, 0.15, 0.2, 0.08, K, -0.15, 1.75, 0.35);
        box(g, 0.15, 0.2, 0.08, K, 0.15, 1.75, 0.35);
        box(g, 0.08, 0.12, 0.05, e, -0.15, 1.75, 0.4);
        box(g, 0.08, 0.12, 0.05, e, 0.15, 1.75, 0.4);
        for (var sg of [-1,1]) {
          box(g, 0.15, 0.8, 0.15, b, sg*0.5, 0.6, 0);
          box(g, 0.15, 0.7, 0.15, b, sg*0.55, -0.2, 0.1);
          box(g, 0.2, 0.15, 0.25, b, sg*0.6, -0.7, 0.15);
          box(g, 0.2, 0.8, 0.2, b, sg*0.2, -0.9, 0);
          box(g, 0.25, 0.2, 0.35, b, sg*0.2, -1.4, 0.05);
        }
        box(g, 0.06, 0.8, 0.1, STEEL, 0.8, 0.2, 0.2);
        return g;
      }
      
      // 4. ZOMBIE
      function buildZombie() {
        var g = new THREE.Group();
        var s = mat(0x669944), d = mat(0x446622), cl = mat(0x442211), e = glow(0x88ff00, 2.5);
        box(g, 0.9, 1.1, 0.6, cl, 0, 0.3, 0);
        box(g, 0.5, 0.4, 0.1, d, 0, 0.5, 0.35);
        box(g, 0.8, 0.8, 0.8, s, 0, 1.4, 0.1);
        box(g, 0.15, 0.15, 0.1, e, -0.2, 1.55, 0.5);
        box(g, 0.15, 0.15, 0.1, e, 0.2, 1.55, 0.5);
        box(g, 0.4, 0.15, 0.1, K, 0, 1.15, 0.5);
        box(g, 0.2, 0.2, 0.05, mat(0x880000), 0.15, 1.3, 0.5);
        // Outstretched arms
        for (var sg of [-1,1]) {
          box(g, 0.3, 0.35, 0.9, s, sg*0.65, 1, 0.6);
          box(g, 0.35, 0.25, 0.35, s, sg*0.7, 0.9, 1.15);
          box(g, 0.3, 0.15, 0.15, d, sg*0.7, 0.85, 1.35);
        }
        for (var sg of [-1,1]) {
          box(g, 0.4, 1, 0.4, cl, sg*0.3, -0.7, 0);
          box(g, 0.45, 0.25, 0.6, d, sg*0.3, -1.4, 0.1);
        }
        return g;
      }
      
      // 5. SLIME
      function buildSlime() {
        var g = new THREE.Group();
        var sl = new THREE.MeshStandardMaterial({color:0x44cc44, roughness:0.1, metalness:0.15, transparent:true, opacity:0.82, emissive:0x22aa22, emissiveIntensity:0.5});
        var dark = mat(0x116611);
        box(g, 1.5, 0.5, 1.5, sl, 0, -0.5, 0);
        box(g, 1.3, 0.5, 1.3, sl, 0, 0, 0);
        box(g, 1, 0.5, 1, sl, 0, 0.5, 0);
        box(g, 0.7, 0.3, 0.7, sl, 0, 0.85, 0);
        box(g, 0.2, 0.25, 0.1, W, -0.3, 0.3, 0.55);
        box(g, 0.2, 0.25, 0.1, W, 0.3, 0.3, 0.55);
        box(g, 0.1, 0.15, 0.08, K, -0.3, 0.3, 0.65);
        box(g, 0.1, 0.15, 0.08, K, 0.3, 0.3, 0.65);
        box(g, 0.4, 0.1, 0.05, dark, 0, 0.1, 0.6);
        return g;
      }
      
      // 6. BAT
      function buildBat() {
        var g = new THREE.Group();
        var fur = mat(0x2a1a2a), d = mat(0x1a0a1a), e = glow(0xff2244, 3), wing = mat(0x4a2a4a);
        box(g, 0.6, 0.5, 0.7, fur, 0, 0.5, 0);
        box(g, 0.5, 0.4, 0.4, fur, 0, 0.5, 0.55);
        box(g, 0.15, 0.15, 0.1, e, -0.12, 0.6, 0.7);
        box(g, 0.15, 0.15, 0.1, e, 0.12, 0.6, 0.7);
        box(g, 0.15, 0.3, 0.1, fur, -0.2, 0.9, 0.3, 0, 0, 0.3);
        box(g, 0.15, 0.3, 0.1, fur, 0.2, 0.9, 0.3, 0, 0, -0.3);
        for (var sg of [-1,1]) {
          box(g, 1.2, 0.15, 0.7, wing, sg*0.9, 0.5, 0);
          box(g, 1, 0.15, 0.5, wing, sg*1.6, 0.3, -0.1);
          box(g, 0.8, 0.15, 0.4, wing, sg*2.1, 0.1, -0.2);
        }
        box(g, 0.15, 0.2, 0.15, fur, -0.15, 0.1, 0);
        box(g, 0.15, 0.2, 0.15, fur, 0.15, 0.1, 0);
        return g;
      }
      
      // 7. WOLF
      function buildWolf() {
        var g = new THREE.Group();
        var fur = mat(0x666666), d = mat(0x333333), l = mat(0x888888), e = glow(0xffcc00, 3);
        box(g, 1, 0.8, 1.8, fur, 0, 0.6, 0);
        box(g, 0.8, 0.5, 1.5, l, 0, 0.95, 0);
        box(g, 0.7, 0.6, 0.7, fur, 0, 0.9, 1);
        box(g, 0.5, 0.4, 0.7, d, 0, 0.8, 1.55);
        box(g, 0.3, 0.3, 0.35, d, 0, 0.75, 1.9);
        box(g, 0.1, 0.1, 0.08, e, -0.18, 1.05, 1.35);
        box(g, 0.1, 0.1, 0.08, e, 0.18, 1.05, 1.35);
        box(g, 0.3, 0.1, 0.1, K, 0, 0.65, 2);
        for (var i=0;i<3;i++) box(g, 0.05, 0.1, 0.06, W, -0.1+i*0.1, 0.62, 2.05);
        box(g, 0.15, 0.25, 0.15, fur, -0.25, 1.4, 1, 0, 0, 0.3);
        box(g, 0.15, 0.25, 0.15, fur, 0.25, 1.4, 1, 0, 0, -0.3);
        [[-0.4,0.6],[0.4,0.6],[-0.4,-0.6],[0.4,-0.6]].forEach(([x,z]) => {
          box(g, 0.3, 0.9, 0.3, fur, x, -0.1, z);
          box(g, 0.35, 0.3, 0.45, d, x, -0.6, z+0.05);
        });
        box(g, 0.3, 0.3, 0.8, fur, 0, 0.8, -1.3);
        box(g, 0.25, 0.25, 0.6, fur, 0, 1, -1.8, -0.5, 0, 0);
        box(g, 0.2, 0.2, 0.5, d, 0, 1.2, -2.1, -0.8, 0, 0);
        return g;
      }
      
      // 8. RAT
      function buildRat() {
        var g = new THREE.Group();
        var fur = mat(0x555555), d = mat(0x222222), pink = mat(0xffaaaa), e = glow(0xff0000, 3);
        box(g, 0.6, 0.5, 1, fur, 0, 0.3, 0);
        box(g, 0.5, 0.45, 0.5, fur, 0, 0.35, 0.65);
        box(g, 0.35, 0.3, 0.35, d, 0, 0.3, 1.05);
        box(g, 0.1, 0.1, 0.08, e, -0.12, 0.5, 0.85);
        box(g, 0.1, 0.1, 0.08, e, 0.12, 0.5, 0.85);
        box(g, 0.2, 0.15, 0.05, pink, 0, 0.3, 1.25);
        box(g, 0.15, 0.15, 0.05, pink, -0.3, 0.65, 0.6);
        box(g, 0.15, 0.15, 0.05, pink, 0.3, 0.65, 0.6);
        for (var sg of [-1,1]) {
          box(g, 0.15, 0.3, 0.15, fur, sg*0.35, -0.1, 0.3);
          box(g, 0.18, 0.15, 0.25, pink, sg*0.35, -0.3, 0.35);
          box(g, 0.15, 0.3, 0.15, fur, sg*0.35, -0.1, -0.3);
          box(g, 0.18, 0.15, 0.25, pink, sg*0.35, -0.3, -0.35);
        }
        box(g, 0.1, 0.1, 1.2, pink, 0, 0.3, -1);
        box(g, 0.08, 0.08, 0.6, pink, 0, 0.2, -1.8, 0.5, 0, 0);
        return g;
      }
      
      // 9. IMP
      function buildImp() {
        var g = new THREE.Group();
        var s = mat(0xaa2222), d = mat(0x551111), e = glow(0xffff00, 3), horn = K, wing = mat(0x2a0a0a);
        box(g, 0.7, 0.8, 0.5, s, 0, 0.3, 0);
        box(g, 0.6, 0.6, 0.6, s, 0, 1.1, 0);
        box(g, 0.4, 0.3, 0.3, s, 0, 1, 0.4);
        box(g, 0.12, 0.1, 0.08, e, -0.13, 1.15, 0.4);
        box(g, 0.12, 0.1, 0.08, e, 0.13, 1.15, 0.4);
        box(g, 0.25, 0.06, 0.05, K, 0, 0.95, 0.45);
        box(g, 0.08, 0.3, 0.08, horn, -0.15, 1.55, 0, 0, 0, 0.3);
        box(g, 0.08, 0.3, 0.08, horn, 0.15, 1.55, 0, 0, 0, -0.3);
        for (var sg of [-1,1]) {
          box(g, 0.2, 0.6, 0.2, s, sg*0.5, 0.4, 0);
          box(g, 0.2, 0.5, 0.2, s, sg*0.6, -0.2, 0.15);
          box(g, 0.25, 0.2, 0.25, d, sg*0.65, -0.6, 0.2);
          box(g, 0.25, 0.6, 0.25, s, sg*0.2, -0.6, 0);
          box(g, 0.3, 0.2, 0.35, d, sg*0.2, -1, 0.05);
          // Wings
          box(g, 0.7, 0.1, 0.4, wing, sg*0.7, 1.4, -0.2);
          box(g, 0.5, 0.1, 0.3, wing, sg*1.1, 1.3, -0.3);
        }
        box(g, 0.15, 0.15, 0.6, d, 0, 0.3, -0.7);
        box(g, 0.15, 0.15, 0.15, glow(0xffaa00, 3), 0, 0.3, -1.1);
        return g;
      }
      
      // 10. KOBOLD
      function buildKobold() {
        var g = new THREE.Group();
        var s = mat(0xaa6633), d = mat(0x552a11), e = glow(0xffcc00, 3), horn = BONE;
        box(g, 0.7, 0.8, 0.5, s, 0, 0.3, 0);
        box(g, 0.5, 0.5, 0.5, s, 0, 1.1, 0);
        box(g, 0.35, 0.25, 0.4, s, 0, 1.05, 0.35);
        box(g, 0.1, 0.08, 0.05, e, -0.12, 1.2, 0.3);
        box(g, 0.1, 0.08, 0.05, e, 0.12, 1.2, 0.3);
        box(g, 0.25, 0.08, 0.05, K, 0, 0.95, 0.4);
        box(g, 0.08, 0.2, 0.08, horn, -0.15, 1.5, 0, 0, 0, 0.3);
        box(g, 0.08, 0.2, 0.08, horn, 0.15, 1.5, 0, 0, 0, -0.3);
        for (var sg of [-1,1]) {
          box(g, 0.2, 0.6, 0.2, s, sg*0.5, 0.4, 0);
          box(g, 0.2, 0.5, 0.2, s, sg*0.6, -0.2, 0.15);
          box(g, 0.25, 0.6, 0.25, s, sg*0.2, -0.6, 0);
          box(g, 0.3, 0.2, 0.35, d, sg*0.2, -1, 0.05);
        }
        box(g, 0.1, 1.4, 0.1, mat(0x442200), 0.75, 0.2, 0.3);
        box(g, 0.06, 0.4, 0.06, STEEL, 0.75, 1, 0.3);
        // Tail
        box(g, 0.15, 0.15, 0.4, d, 0, 0.3, -0.55);
        box(g, 0.12, 0.12, 0.35, d, 0, 0.4, -0.9);
        box(g, 0.1, 0.1, 0.3, d, 0, 0.7, -1.1, -0.5, 0, 0);
        return g;
      }
      
      // 11. BANDIT
      function buildBandit() {
        var g = new THREE.Group();
        var cl = mat(0x332211), d = mat(0x1a0a0a), s = SKIN, e = glow(0xffcc00, 2);
        box(g, 0.8, 1, 0.5, cl, 0, 0.3, 0);
        box(g, 0.5, 0.4, 0.1, d, 0, 0.4, 0.3);
        box(g, 0.6, 0.6, 0.6, s, 0, 1.2, 0);
        box(g, 0.6, 0.25, 0.35, d, 0, 1.2, 0.3);
        box(g, 0.15, 0.1, 0.05, e, -0.15, 1.35, 0.3);
        box(g, 0.15, 0.1, 0.05, e, 0.15, 1.35, 0.3);
        // Hood
        box(g, 0.7, 0.7, 0.7, cl, 0, 1.3, -0.1);
        box(g, 0.6, 0.6, 0.5, cl, 0, 1.3, 0.1);
        for (var sg of [-1,1]) {
          box(g, 0.25, 0.9, 0.25, cl, sg*0.6, 0.3, 0);
          box(g, 0.25, 0.8, 0.25, cl, sg*0.65, -0.5, 0.1);
          box(g, 0.3, 0.25, 0.3, s, sg*0.7, -1, 0.15);
          box(g, 0.3, 0.9, 0.3, d, sg*0.25, -0.8, 0);
          box(g, 0.35, 0.25, 0.45, d, sg*0.25, -1.5, 0.05);
        }
        // Dagger
        box(g, 0.06, 0.5, 0.1, STEEL, 0.85, -0.9, 0.3);
        box(g, 0.1, 0.08, 0.15, mat(0x442200), 0.85, -1.2, 0.3);
        return g;
      }
      
      // 12. CULTIST
      function buildCultist() {
        var g = new THREE.Group();
        var robe = mat(0x2a0a3a), d = mat(0x1a0522), e = glow(0xaa44ff, 3);
        box(g, 1, 0.4, 0.8, robe, 0, -0.6, 0);
        box(g, 0.85, 0.5, 0.7, robe, 0, -0.2, 0);
        box(g, 0.75, 0.5, 0.6, robe, 0, 0.2, 0);
        box(g, 0.7, 0.6, 0.6, d, 0, 0.8, 0);
        box(g, 0.5, 0.4, 0.5, d, 0, 1.35, 0);
        box(g, 0.35, 0.3, 0.3, K, 0, 1.3, 0.1);
        box(g, 0.08, 0.08, 0.05, e, -0.1, 1.35, 0.3);
        box(g, 0.08, 0.08, 0.05, e, 0.1, 1.35, 0.3);
        for (var sg of [-1,1]) {
          box(g, 0.25, 0.8, 0.25, d, sg*0.55, 0.3, 0);
          box(g, 0.25, 0.7, 0.25, robe, sg*0.65, -0.4, 0.15);
          box(g, 0.3, 0.25, 0.35, robe, sg*0.7, -1, 0.25);
        }
        box(g, 0.08, 1.8, 0.08, mat(0x2a1a0a), 0.75, 0.2, 0.4);
        box(g, 0.3, 0.3, 0.3, glow(0xaa44ff, 4), 0.75, 1.2, 0.4);
        box(g, 0.15, 0.15, 0.15, glow(0xaa44ff, 3), 0.75, 1.4, 0.4);
        return g;
      }
      
      // 13. GHOUL
      function buildGhoul() {
        var g = new THREE.Group();
        var s = mat(0x8899aa), d = mat(0x556677), e = glow(0xff2200, 3);
        box(g, 0.85, 1, 0.55, s, 0, 0.3, 0);
        box(g, 0.5, 0.35, 0.1, d, 0, 0.4, 0.3);
        box(g, 0.65, 0.6, 0.55, s, 0, 1.15, 0.1);
        box(g, 0.5, 0.35, 0.4, s, 0, 1.05, 0.5);
        box(g, 0.15, 0.15, 0.08, e, -0.15, 1.25, 0.55);
        box(g, 0.15, 0.15, 0.08, e, 0.15, 1.25, 0.55);
        box(g, 0.35, 0.15, 0.08, K, 0, 0.85, 0.65);
        for (var i=0;i<3;i++) box(g, 0.05, 0.15, 0.05, W, -0.1+i*0.1, 0.8, 0.68, 0, 0, 3.14);
        for (var sg of [-1,1]) {
          box(g, 0.3, 0.9, 0.3, s, sg*0.65, 0.3, 0);
          box(g, 0.28, 0.8, 0.28, s, sg*0.75, -0.4, 0.15);
          box(g, 0.35, 0.3, 0.4, d, sg*0.8, -0.95, 0.3);
          for (var f=-1;f<=1;f++) box(g, 0.06, 0.25, 0.06, s, sg*0.8+f*0.1, -1.25, 0.45);
          box(g, 0.35, 0.9, 0.35, s, sg*0.25, -0.7, 0);
          box(g, 0.4, 0.25, 0.45, d, sg*0.25, -1.3, 0.05);
        }
        return g;
      }
      
      // 14. WISP
      function buildWisp() {
        var g = new THREE.Group();
        var glowM = glow(0x44ffaa, 4), inner = glow(0xffffff, 5), tail = glow(0x44ffaa, 2);
        box(g, 0.7, 0.7, 0.7, glowM, 0, 1.5, 0);
        box(g, 0.45, 0.45, 0.45, inner, 0, 1.5, 0.35);
        box(g, 0.5, 0.5, 0.5, glowM, 0, 1.5, 0.15);
        // Tail
        for (var i=0;i<5;i++) {
          var s = 0.5 - i*0.08;
          box(g, s, s, s, tail, 0, 1.3 - i*0.25, -i*0.1, 0.3, 0, 0);
        }
        // Small orbs
        box(g, 0.25, 0.25, 0.25, glowM, 0.8, 1.7, 0.2);
        box(g, 0.2, 0.2, 0.2, glowM, -0.7, 1.3, 0.4);
        box(g, 0.18, 0.18, 0.18, glowM, 0.3, 2, -0.3);
        return g;
      }
      
      // 15. MUSHROOM MAN
      function buildMushroomMan() {
        var g = new THREE.Group();
        var cap = mat(0xcc2222), capD = mat(0xaa0000), stem = mat(0xeeeedd), e = glow(0xffcc00, 3);
        var w = W;
        // Stem
        box(g, 0.6, 1.3, 0.6, stem, 0, 0, 0);
        box(g, 0.55, 0.3, 0.55, stem, 0, -0.75, 0);
        // Face
        box(g, 0.15, 0.15, 0.08, e, -0.15, 0.2, 0.32);
        box(g, 0.15, 0.15, 0.08, e, 0.15, 0.2, 0.32);
        box(g, 0.25, 0.08, 0.05, K, 0, -0.05, 0.32);
        // Cap (mushroom)
        box(g, 1.5, 0.5, 1.5, cap, 0, 0.9, 0);
        box(g, 1.2, 0.4, 1.2, capD, 0, 1.3, 0);
        box(g, 0.8, 0.3, 0.8, cap, 0, 1.6, 0);
        // White spots
        for (var i=0;i<8;i++) { var a = (i/8)*Math.PI*2;
          box(g, 0.2, 0.2, 0.2, w, Math.cos(a)*0.5, 1.4, Math.sin(a)*0.5); }
        box(g, 0.25, 0.25, 0.25, w, 0, 1.75, 0);
        // Arms
        for (var sg of [-1,1]) {
          box(g, 0.25, 0.7, 0.25, stem, sg*0.5, 0.1, 0);
          box(g, 0.3, 0.25, 0.3, stem, sg*0.55, -0.4, 0.1);
        }
        return g;
      }
      
      // 16. SCORPION
      function buildScorpion() {
        var g = new THREE.Group();
        var body = mat(0xaa6633), d = mat(0x552200), e = glow(0xff2200, 3), st = glow(0xff0044, 3);
        box(g, 1.2, 0.5, 1.5, body, 0, 0.3, 0);
        box(g, 1, 0.4, 1.2, d, 0, 0.65, 0);
        box(g, 0.8, 0.4, 0.8, body, 0, 0.4, 1);
        box(g, 0.6, 0.3, 0.5, d, 0, 0.35, 1.4);
        box(g, 0.15, 0.1, 0.08, e, -0.15, 0.5, 1.15);
        box(g, 0.15, 0.1, 0.08, e, 0.15, 0.5, 1.15);
        // Tail (segmented up)
        box(g, 0.4, 0.4, 0.4, body, 0, 0.5, -0.9);
        box(g, 0.35, 0.35, 0.35, d, 0, 0.9, -1, -0.3, 0, 0);
        box(g, 0.3, 0.3, 0.3, body, 0, 1.3, -1.1, -0.6, 0, 0);
        box(g, 0.28, 0.28, 0.28, d, 0, 1.6, -1, -0.9, 0, 0);
        box(g, 0.25, 0.25, 0.25, body, 0, 1.8, -0.8, -1.2, 0, 0);
        box(g, 0.3, 0.35, 0.3, st, 0, 1.9, -0.5);
        box(g, 0.15, 0.3, 0.15, st, 0, 2, -0.2);
        // Pincers (claws)
        for (var sg of [-1,1]) {
          box(g, 0.3, 0.3, 0.5, body, sg*0.9, 0.3, 1.1);
          box(g, 0.35, 0.25, 0.35, d, sg*1.1, 0.35, 1.5);
          box(g, 0.25, 0.2, 0.15, body, sg*1.15, 0.4, 1.75);
          box(g, 0.25, 0.2, 0.15, body, sg*1.15, 0.3, 1.75);
        }
        // Legs
        for (var sg of [-1,1]) for (var i=0;i<3;i++) {
          box(g, 0.15, 0.5, 0.15, body, sg*0.8, -0.1, 0.4-i*0.4, 0, 0, sg*0.4);
          box(g, 0.12, 0.15, 0.3, d, sg*1.1, -0.35, 0.4-i*0.4);
        }
        return g;
      }
      
      // 17. SNAKE
      function buildSnake() {
        var g = new THREE.Group();
        var s = mat(0x44aa44), d = mat(0x226622), e = glow(0xff0000, 3), tongue = mat(0xff2244);
        // Coiled body
        box(g, 1.5, 0.4, 1.5, s, 0, -0.3, 0);
        box(g, 1.2, 0.4, 1.2, d, 0, 0.1, 0);
        box(g, 1, 0.4, 1, s, 0.15, 0.4, -0.1);
        box(g, 0.7, 0.4, 0.7, d, 0.2, 0.6, 0);
        // Head rising
        box(g, 0.5, 0.5, 0.9, s, 0.2, 1.1, 0.2, -0.3, 0, 0);
        box(g, 0.6, 0.45, 0.7, s, 0.2, 1.35, 0.55, -0.3, 0, 0);
        box(g, 0.35, 0.3, 0.35, d, 0.2, 1.35, 0.9, -0.3, 0, 0);
        box(g, 0.12, 0.12, 0.06, e, 0.1, 1.55, 0.6);
        box(g, 0.12, 0.12, 0.06, e, 0.3, 1.55, 0.6);
        box(g, 0.05, 0.05, 0.4, tongue, 0.15, 1.3, 1.05);
        box(g, 0.05, 0.05, 0.35, tongue, 0.25, 1.3, 1.05);
        return g;
      }
      
      // 18. SPIDERLING
      function buildSpiderling() {
        var g = new THREE.Group();
        var dark = mat(0x1a0a1a), red = mat(0x880000), e = glow(0xff2244, 3);
        box(g, 0.8, 0.6, 0.9, dark, 0, 0.6, -0.3);
        box(g, 0.6, 0.4, 0.7, red, 0, 0.6, -0.3);
        box(g, 0.5, 0.4, 0.5, dark, 0, 0.5, 0.3);
        box(g, 0.4, 0.35, 0.4, dark, 0, 0.4, 0.7);
        box(g, 0.1, 0.1, 0.05, e, -0.1, 0.55, 0.88);
        box(g, 0.1, 0.1, 0.05, e, 0.1, 0.55, 0.88);
        box(g, 0.08, 0.15, 0.08, W, -0.08, 0.25, 0.9, 0, 0, 0.2);
        box(g, 0.08, 0.15, 0.08, W, 0.08, 0.25, 0.9, 0, 0, -0.2);
        for (var sg of [-1,1]) for (var i=0;i<3;i++) {
          var z = -0.3 + i*0.35;
          box(g, 0.6, 0.12, 0.12, dark, sg*0.55, 0.6, z, 0, 0, sg*0.5);
          box(g, 0.12, 0.9, 0.12, dark, sg*1, 0.2, z+0.1, 0, 0, -sg*0.2);
          box(g, 0.15, 0.1, 0.25, dark, sg*1.15, -0.25, z+0.15);
        }
        return g;
      }
      
      // 19. BEETLE
      function buildBeetle() {
        var g = new THREE.Group();
        var shell = mat(0x884422, {metalness:0.5, roughness:0.4}), d = mat(0x442211);
        var e = glow(0xffaa00, 3), horn = mat(0x0a0a0a);
        box(g, 1, 0.6, 1.3, shell, 0, 0.4, 0);
        box(g, 0.8, 0.4, 1, d, 0, 0.75, 0);
        box(g, 0.7, 0.35, 0.5, shell, 0, 0.5, 0.85);
        box(g, 0.5, 0.25, 0.35, d, 0, 0.45, 1.2);
        box(g, 0.1, 0.1, 0.08, e, -0.15, 0.6, 1);
        box(g, 0.1, 0.1, 0.08, e, 0.15, 0.6, 1);
        // Horn (rhinoceros beetle)
        box(g, 0.15, 0.15, 0.35, horn, 0, 0.65, 1.4, 0.3, 0, 0);
        box(g, 0.12, 0.12, 0.3, horn, 0, 0.9, 1.6, -0.3, 0, 0);
        box(g, 0.1, 0.1, 0.25, horn, 0, 1.15, 1.7, -0.5, 0, 0);
        // Wing line
        box(g, 0.05, 0.1, 1.2, d, 0, 0.9, 0);
        // Legs
        for (var sg of [-1,1]) for (var i=0;i<3;i++) {
          box(g, 0.15, 0.4, 0.15, d, sg*0.55, 0, 0.5-i*0.4, 0, 0, sg*0.5);
          box(g, 0.1, 0.15, 0.25, d, sg*0.85, -0.35, 0.55-i*0.4);
        }
        return g;
      }
      
      // 20. CROW
      function buildCrow() {
        var g = new THREE.Group();
        var feather = mat(0x1a1a1a), d = mat(0x0a0a0a), beak = mat(0xffaa00);
        var e = glow(0xff0000, 3), white = W;
        box(g, 0.6, 0.5, 0.9, feather, 0, 0.6, 0);
        box(g, 0.5, 0.4, 0.5, feather, 0, 0.9, 0.6);
        box(g, 0.35, 0.35, 0.35, feather, 0, 1.3, 0.8);
        box(g, 0.15, 0.1, 0.25, beak, 0, 1.25, 1.1);
        box(g, 0.1, 0.08, 0.15, beak, 0, 1.15, 1.15, 0.4, 0, 0);
        box(g, 0.1, 0.1, 0.05, e, -0.15, 1.35, 0.95);
        box(g, 0.1, 0.1, 0.05, e, 0.15, 1.35, 0.95);
        box(g, 0.08, 0.08, 0.06, white, -0.1, 1.35, 0.97);
        box(g, 0.08, 0.08, 0.06, white, 0.1, 1.35, 0.97);
        // Wings
        for (var sg of [-1,1]) {
          box(g, 0.9, 0.1, 0.6, feather, sg*0.65, 0.7, 0);
          box(g, 0.7, 0.1, 0.4, d, sg*1.1, 0.6, 0.1);
          box(g, 0.5, 0.1, 0.3, feather, sg*1.4, 0.5, 0.2);
        }
        // Tail feathers
        box(g, 0.5, 0.15, 0.8, feather, 0, 0.7, -0.8, -0.3, 0, 0);
        box(g, 0.4, 0.1, 0.6, d, 0, 0.6, -1.2, -0.5, 0, 0);
        // Legs
        for (var sg of [-1,1]) {
          box(g, 0.1, 0.5, 0.1, beak, sg*0.2, 0, 0.2);
          box(g, 0.25, 0.08, 0.35, beak, sg*0.2, -0.3, 0.3);
        }
        return g;
      }
      
      return { b: [buildBeholder, buildBasilisk, buildManticore, buildWyvern, buildTroll, buildOgre, buildSkeletonLord, buildGoblinKing, buildOrcWarchief, buildVampireLord, buildWraith, buildTreant, buildNagaQueen, buildPhoenix, buildCerberus, buildGiantSpider, buildFireElemental, buildIceGiant, buildDeathKnight, buildDragonTurtle], m: [buildGoblin, buildOrc, buildSkeleton, buildZombie, buildSlime, buildBat, buildWolf, buildRat, buildImp, buildKobold, buildBandit, buildCultist, buildGhoul, buildWisp, buildMushroomMan, buildScorpion, buildSnake, buildSpiderling, buildBeetle, buildCrow] };
    })();
    // tutup celah antar balok: bagian yang melayang digeser sampai menempel ke badan
    function rapikan(g) {
      g.updateMatrixWorld(true);
      var an = g.children, b = an.map(function (o) { return new THREE.Box3().setFromObject(o); }), n = b.length, induk = [], i, j;
      for (i = 0; i < n; i++) induk[i] = i;
      function akar(x) { while (induk[x] !== x) x = induk[x] = induk[induk[x]]; return x; }
      for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) if (b[i].clone().expandByScalar(0.02).intersectsBox(b[j])) induk[akar(i)] = akar(j);
      var kel = {}; for (i = 0; i < n; i++) (kel[akar(i)] = kel[akar(i)] || []).push(i);
      var l = Object.keys(kel).map(function (k) { return kel[k]; }).sort(function (p, q) { return q.length - p.length; }), utama = l.shift() || [];
      function geser(x, y) { var d = []; ['x', 'y', 'z'].forEach(function (s) { d.push(x.min[s] > y.max[s] ? x.min[s] - y.max[s] + 0.03 : y.min[s] > x.max[s] ? x.max[s] - y.min[s] - 0.03 : 0); }); return d; }
      while (l.length) {
        var pilih = -1, gs = null, jr = 1e9;
        l.forEach(function (c, ci) { c.forEach(function (q) { utama.forEach(function (u) { var d = geser(b[u], b[q]), r = Math.hypot(d[0], d[1], d[2]); if (r < jr) { jr = r; gs = d; pilih = ci; } }); }); });
        var c = l.splice(pilih, 1)[0];
        if (jr <= 0.7) { var v = new THREE.Vector3(gs[0], gs[1], gs[2]); c.forEach(function (q) { an[q].position.add(v); b[q].translate(v); }); utama = utama.concat(c); }
      }
      return g;
    }
    function rapi(fn) { return function () { var g = rapikan(fn()); g.userData.animate = function () {}; return g; }; }
    // ---------- 7 bos raksasa model blok: Raksasa Iblis, 5 golem unsur, hantu ----------
    function acak(s) { var a = s >>> 0; return function () { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; }; }
    function bx(g, w, h, d, m, x, y, z, r) { var o = add(g, new THREE.BoxGeometry(w, h, d), m, x, y, z); if (r) o.rotation.set((r() - 0.5) * 0.18, (r() - 0.5) * 0.18, (r() - 0.5) * 0.18); return o; }
    function kr(g, rad, h, m, x, y, z, rx, rz) { var o = add(g, new THREE.ConeGeometry(rad, h, 6), m, x, y, z); o.rotation.set(rx || 0, 0, rz || 0); return o; }
    function bl(g, rad, m, x, y, z, sx, sy, sz) { var o = add(g, new THREE.SphereGeometry(rad, 10, 8), m, x, y, z); o.scale.set(sx || 1, sy || 1, sz || 1); return o; }
    // lengan raksasa mengikuti gaya jurus; lengan punya userData.s = -1 (kiri) atau 1 (kanan)
    function lenganJurus(lengan, o) {
      if (!o || !o.gaya) return;
      var k = o.ancang, p = o.pukul, kuat = Math.max(k, p);
      lengan.forEach(function (a) {
        var s = a.userData.s;
        if (o.gaya === 'hantam' || o.gaya === 'lompat') a.rotation.x = -2.8 * k - 0.7 * p;
        else if (o.gaya === 'sembur' || o.gaya === 'tembak' || o.gaya === 'seruduk') a.rotation.x = -1.5 * kuat;
        else if (o.gaya === 'raung') { a.rotation.z = s * 2.2 * kuat; a.rotation.x = -0.4 * kuat; }
        else if (o.gaya === 'putar') a.rotation.z = s * 1.5 * kuat;
        else if (o.gaya === 'cakar') a.rotation.x = s > 0 ? -2.4 * k - 1.2 * p : -0.6 * p;
      });
    }
    function golemRaksasa(P, seed, hias) {
      var g = new THREE.Group(), r = acak(seed), lengan = [], kep = new THREE.Group();
      [-1, 1].forEach(function (s) { var x = s * 4; bx(g, 5.5, 2.2, 6.5, P.dark, x, 1.1, 1.2, r); bx(g, 3.8, 3, 3.8, P.main, x, 4, 0.3, r); bx(g, 4.2, 3.5, 4.2, P.main, x, 8, 0, r); bx(g, 4.8, 2.2, 4.8, P.dark, x, 11.2, 0, r); bx(g, 5.2, 4.5, 5.2, P.main, x, 14.5, 0, r); });
      bx(g, 9.5, 4, 6, P.dark, 0, 18, 0, r); bx(g, 11.5, 4.5, 6.5, P.main, 0, 22, 0, r); bx(g, 12.5, 4.5, 6.5, P.main, 0, 26.5, 0, r); bx(g, 10, 3, 7.5, P.dark, 0, 22, 0, r); bx(g, 8, 2.5, 3, P.dark, 0, 25.5, 3.6, r);
      [-1, 1].forEach(function (s) { bx(g, 5.5, 5, 5.5, P.main, s * 8.5, 27, 0, r); bx(g, 3.5, 2, 3.5, P.dark, s * 8.5, 30, 0, r); });
      bx(g, 3.5, 2.5, 3.5, P.dark, 0, 30.5, 0, r);
      kep.position.set(0, 34.5, 0); g.add(kep);
      bx(kep, 6, 5.5, 6, P.main, 0, 0, 0); bx(kep, 5, 2, 5, P.dark, 0, 3.5, 0); bx(kep, 5, 2.2, 2.5, P.dark, 0, -2.5, 3); bx(kep, 5.5, 1, 1.2, P.dark, 0, 1.8, 3.2);
      [-1, 1].forEach(function (s) { bx(kep, 1.3, 1.1, 0.7, P.eye, s * 1.7, 0.7, 3.1); });
      [-1, 1].forEach(function (s) {
        var a = new THREE.Group(), i; a.position.set(s * 10.5, 25, 0); g.add(a);
        bx(a, 5, 5, 5, P.main, 0, 0, 0, r); bx(a, 4, 5.5, 4, P.main, s * 0.5, -5.5, 0.3, r); bx(a, 4.5, 2.2, 4.5, P.dark, s * 0.5, -9.5, 0.3, r); bx(a, 4.5, 5.5, 4.5, P.main, s, -13.5, 0.3, r); bx(a, 5, 4.5, 5, P.dark, s * 1.5, -18.5, 0.3, r);
        for (i = 0; i < 3; i++) kr(a, 0.55, 2.2, P.claw, s * 1.5 + (i - 1) * 1.3, -21.5, 1.8, 1.3, 0);
        a.userData.s = s; lengan.push(a);
      });
      var ekstra = hias ? hias(g, P, r, kep, lengan) : null;
      g.userData.animate = function (t, o) {
        lengan.forEach(function (a, i) { a.rotation.x = Math.sin(t * 1.3 + i * 3.1) * 0.2; a.rotation.z = a.userData.s * (0.05 + Math.sin(t * 0.9 + i) * 0.05); });
        lenganJurus(lengan, o);
        kep.rotation.y = Math.sin(t * 0.5) * 0.15; kep.position.y = 34.5 + Math.sin(t * 1.5) * 0.3; if (ekstra) ekstra(t);
      };
      return g;
    }
    function gelembungan(g, n, bahan, r, lebar, tinggi) {
      var arr = [], i; for (i = 0; i < n; i++) { var o = bl(g, 0.3 + r() * 0.5, bahan, (r() - 0.5) * lebar, 2, (r() - 0.5) * 6); o.userData.f = r() * 30; o.userData.x = o.position.x; arr.push(o); }
      return function (t) { arr.forEach(function (o, i) { o.position.y = 2 + (o.userData.f + t * (2 + (i % 3))) % tinggi; }); };
    }
    function bGolemEs() {
      var P = { main: mat(0xaee6ff, { emissive: 0x2266aa, emissiveIntensity: 0.55, roughness: 0.15, metalness: 0.45 }), dark: mat(0x5fa8d8, { emissive: 0x113355, emissiveIntensity: 0.4, roughness: 0.3, metalness: 0.5 }), eye: glow(0x00ffff), claw: mat(0xe6f6ff, { emissive: 0x66bbff, emissiveIntensity: 1 }) }, kris = glow(0xdff6ff);
      return golemRaksasa(P, 101, function (g, P, r, kep) {
        var i; [-1, 1].forEach(function (s) { for (i = 0; i < 4; i++) kr(g, 0.5 + r() * 0.4, 2.5 + r() * 2, kris, s * (7 + r() * 2.5), 31 + r() * 2.5, (r() - 0.5) * 3.5, (r() - 0.5) * 0.3, s * (0.15 + r() * 0.35)); });
        for (i = 0; i < 6; i++) kr(kep, 0.4 + r() * 0.4, 2 + r() * 1.8, kris, (r() - 0.5) * 3.5, 4.5 + r() * 1.5, (r() - 0.5) * 3.5, 0, (r() - 0.5) * 0.6);
        for (i = 0; i < 10; i++) { var s2 = r() > 0.5 ? 1 : -1; kr(g, 0.35, 1.4, kris, s2 * (11 + r() * 1.2), 8 + r() * 12, (r() - 0.5) * 3, 0, s2 * (0.8 + r() * 0.6)); }
        return null;
      });
    }
    function bGolemMagma() {
      var P = { main: mat(0x4a1a12, { emissive: 0x3a0a00, emissiveIntensity: 0.5, roughness: 0.95 }), dark: mat(0x120504, { roughness: 1 }), eye: glow(0xff7a00), claw: mat(0x331100, { emissive: 0xff4400, emissiveIntensity: 1.5 }) }, lava = glow(0xff5a00);
      return golemRaksasa(P, 202, function (g, P, r, kep) {
        var i, s; for (i = 0; i < 40; i++) { var o = bx(g, 0.5 + r() * 0.5, 0.4 + r() * 0.8, 0.35, lava, (r() - 0.5) * 10.5, 17 + r() * 16, r() > 0.5 ? 3.5 : -3.5); o.rotation.z = (r() - 0.5) * 1.2; }
        for (i = 0; i < 8; i++) bx(kep, 0.4, 0.6 + r() * 0.5, 0.35, lava, (r() - 0.5) * 4.5, -1.5 + r() * 4, 3.1);
        for (i = 0; i < 12; i++) { s = r() > 0.5 ? 1 : -1; bx(g, 0.4, 0.7, 0.4, lava, s * (11 + r() * 1.2), 6 + r() * 18, (r() - 0.5) * 3.5); }
        return null;
      });
    }
    function bGolemTanah() {
      var P = { main: mat(0x8a6a42, { emissive: 0x1a1005, emissiveIntensity: 0.2, roughness: 1 }), dark: mat(0x5c4530, { roughness: 1 }), eye: glow(0xaaff33), claw: mat(0x4a3520, { roughness: 0.8 }) }, lumut = mat(0x5c8a34, { emissive: 0x1a2a08, emissiveIntensity: 0.4, roughness: 0.9 });
      return golemRaksasa(P, 303, function (g, P, r, kep) {
        var i; [-1, 1].forEach(function (s) { bx(g, 4.5, 0.6, 4.5, lumut, s * 8.5, 29.8, 0); bx(g, 4, 0.4, 4, lumut, s * 4, 11.5, 0); }); bx(kep, 5, 0.6, 5, lumut, 0, 4.7, 0);
        for (i = 0; i < 25; i++) { var o = bx(g, 0.6 + r() * 0.6, 0.5 + r() * 0.5, 0.6, P.dark, (r() - 0.5) * 11, 17 + r() * 16, r() > 0.5 ? 3.5 : -3.5); o.rotation.set(r(), r(), r()); }
        return null;
      });
    }
    function bGolemAir() {
      var air = mat(0x2288ff, { emissive: 0x1144aa, emissiveIntensity: 0.55, roughness: 0.15, metalness: 0.4, transparent: true, opacity: 0.85 }), dalam = mat(0x1144aa, { emissive: 0x0a2277, emissiveIntensity: 0.35, roughness: 0.2, metalness: 0.5, transparent: true, opacity: 0.88 }), busa = mat(0xaaddff, { emissive: 0x4488cc, emissiveIntensity: 1.5, roughness: 0.1 }), gel = mat(0xffffff, { emissive: 0x88ccff, emissiveIntensity: 1.6, transparent: true, opacity: 0.65 });
      return golemRaksasa({ main: air, dark: dalam, eye: glow(0x88ffff), claw: busa }, 404, function (g, P, r) {
        [-1, 1].forEach(function (s) { bx(g, 3, 2, 3, busa, s * 8.5, 29.5, 0); });
        var naik = gelembungan(g, 12, gel, r, 11, 32); return naik;
      });
    }
    function bGolemBadai() {
      var g = new THREE.Group(), r = acak(505), awan = mat(0x2a2a48, { emissive: 0x33335a, emissiveIntensity: 0.5, roughness: 1 }), gelap = mat(0x0a0a16, { roughness: 1, metalness: 0 }), mata = glow(0xeeeeff), kil = glow(0xfff6a0), baseY = 26, ag = new THREE.Group(), bolts = [], i;
      g.add(ag);
      [[7, awan, 0, 0, 0], [6, awan, 0, 5, 0], [4, gelap, 0, -5.5, 0], [4.5, awan, -6, 3, 0], [4.5, awan, 6, 3, 0], [4.2, awan, 0, 11, 0], [2.8, gelap, 0, 14.5, 0], [3.2, awan, -9.5, 1, 0], [2.6, awan, -11.5, -3, 0], [2, gelap, -12.5, -7, 0.5], [3.2, awan, 9.5, 1, 0], [2.6, awan, 11.5, -3, 0], [2, gelap, 12.5, -7, 0.5]].forEach(function (a) { bl(ag, a[0], a[1], a[2], baseY + a[3], a[4]); });
      for (i = 0; i < 10; i++) { var an = i / 10 * 6.283, rr = 3 + r() * 3.5; bl(ag, 1.5 + r() * 1.3, gelap, Math.cos(an) * rr, baseY - 8 - r() * 3, Math.sin(an) * rr); }
      bl(g, 0.8, mata, -1.5, baseY + 11, 3.5); bl(g, 0.8, mata, 1.5, baseY + 11, 3.5);
      for (i = 0; i < 16; i++) { var an2 = r() * 6.283, r2 = 2 + r() * 7, b = add(g, new THREE.CylinderGeometry(0.18, 0.18, 2 + r() * 2.5, 4), kil, Math.cos(an2) * r2, baseY - 4 + r() * 14, Math.sin(an2) * r2); b.rotation.set(r() * 3, r() * 3, r() * 3); bolts.push(b); }
      g.userData.animate = function (t) { ag.rotation.y = Math.sin(t * 0.3) * 0.12; ag.scale.y = 1 + Math.sin(t * 1.5) * 0.03; bolts.forEach(function (b, i) { b.scale.y = Math.sin(t * 11 + i * 2.3) > 0.5 ? 1 : 0.02; }); };
      return g;
    }
    function bHantuRaksasa() {
      var g = new THREE.Group(), r = acak(606), m1 = mat(0xdfffff, { emissive: 0x66ddff, emissiveIntensity: 0.9, roughness: 0.3, transparent: true, opacity: 0.62 }), m2 = mat(0x88ccee, { emissive: 0x2266aa, emissiveIntensity: 0.7, roughness: 0.4, transparent: true, opacity: 0.68 }), m3 = mat(0xffffff, { emissive: 0xaaeeff, emissiveIntensity: 1.6, transparent: true, opacity: 0.7 }), hitam = glow(0x000000), mata = glow(0x88ffff), baseY = 24, i, lengan = [], wisps = [], terbang = [];
      bx(g, 6, 3, 5, m1, 0, baseY + 11.5, 0, r); bx(g, 7.5, 3.5, 5.5, m1, 0, baseY + 9, 0, r); bx(g, 6.5, 2.5, 5, m2, 0, baseY + 6.5, 0, r); bx(g, 5, 2, 4, m2, 0, baseY + 4.5, 0, r);
      bx(g, 1.5, 1.5, 1.5, m3, -3.2, baseY + 11.5, 2.2); bx(g, 1.5, 1.5, 1.5, m3, 3.2, baseY + 11.5, 2.2);
      [-1, 1].forEach(function (s) { bx(g, 1.8, 2, 0.8, hitam, s * 1.8, baseY + 9, 2.85); bx(g, 0.8, 0.8, 0.5, mata, s * 1.8, baseY + 9, 3.25); });
      bx(g, 1.6, 2.2, 0.6, hitam, 0, baseY + 6.5, 2.6); bx(g, 2.5, 1.5, 2.5, m2, 0, baseY + 3.2, 0);
      bx(g, 8, 3, 5, m1, 0, baseY + 1, 0, r); bx(g, 9.5, 3.5, 5.5, m1, 0, baseY - 2, 0, r); bx(g, 8.5, 3.5, 5, m2, 0, baseY - 5, 0, r); bx(g, 7, 2.5, 4.5, m2, 0, baseY - 7.8, 0, r);
      bx(g, 2, 2, 1.2, m3, -3, baseY - 1.5, 2.6); bx(g, 2, 2, 1.2, m3, 3, baseY - 1.5, 2.6); bx(g, 2.5, 1.5, 1.2, m3, 0, baseY - 3.5, 2.8);
      [-1, 1].forEach(function (s) {
        var a = new THREE.Group(); a.position.set(s * 5.2, baseY, 0); a.rotation.z = s * 0.35; g.add(a);
        bx(a, 3.5, 3, 3.5, m1, 0, 0, 0); bx(a, 2.8, 3.5, 2.8, m1, s * 0.3, -2.5, 0); bx(a, 2.4, 1.8, 2.4, m2, s * 0.4, -4.7, 0); bx(a, 2.5, 3.5, 2.5, m1, s * 0.5, -7, 0); bx(a, 2.6, 2.5, 2.6, m2, s * 0.6, -9.5, 0);
        for (var k = 0; k < 3; k++) bx(a, 0.7, 2, 0.7, m3, s * (0.6 + (k - 1) * 0.7), -11.3, 1); a.userData.s = s; lengan.push(a);
      });
      for (i = 0; i < 8; i++) {
        var w = new THREE.Group(), an = i / 7 * 6.283, tk = [2.2, 1.8, 1.3, 0.8], hh = [-0.5, -3, -5.5, -7.8], j; w.position.set(i === 7 ? 0 : Math.cos(an) * 2.5, baseY - 10 - (i === 7 ? 1 : 0), i === 7 ? 0 : Math.sin(an) * 2.5); g.add(w);
        for (j = 0; j < 4; j++) bx(w, tk[j], tk[j], tk[j], j % 2 ? m2 : m1, 0, hh[j], 0); w.userData.f = i * 0.8; wisps.push(w);
      }
      for (i = 0; i < 18; i++) { var q = 0.4 + r() * 0.7, an3 = r() * 6.283, rr = 5 + r() * 6, o = bx(g, q, q, q, r() > 0.5 ? m3 : m1, Math.cos(an3) * rr, baseY - 8 + r() * 22, Math.sin(an3) * rr); o.userData.a = an3; o.userData.r = rr; o.userData.y = o.position.y; o.userData.v = 0.2 + r() * 0.4; terbang.push(o); }
      g.userData.animate = function (t) {
        lengan.forEach(function (a, i) { a.rotation.z = a.userData.s * (0.35 + Math.sin(t * 1.4 + i) * 0.22); a.rotation.x = Math.sin(t * 1.1 + i * 1.5) * 0.28; });
        lenganJurus(lengan, o);
        wisps.forEach(function (w) { w.rotation.x = Math.sin(t * 1.6 + w.userData.f) * 0.35; w.rotation.z = Math.cos(t * 1.3 + w.userData.f) * 0.35; });
        terbang.forEach(function (o) { var an = o.userData.a + t * o.userData.v * 0.5; o.position.set(Math.cos(an) * o.userData.r, o.userData.y + Math.sin(t * 1.5 + o.userData.a) * 1.5, Math.sin(an) * o.userData.r); });
      };
      return g;
    }
    function bRaksasaIblis() {
      var kulit = mat(0x1a0d1a, { roughness: 0.7, metalness: 0.3, emissive: 0x220008, emissiveIntensity: 0.5 }), gelap = mat(0x0a0008, { roughness: 0.9 }), mata = glow(0xff2200), gigi = mat(0xffeecc, { roughness: 0.3 }), tanduk = mat(0x331122, { roughness: 0.5, metalness: 0.6 }), g = new THREE.Group(), lengan = [], kep = new THREE.Group(), i;
      bl(g, 6, kulit, 0, 10, 0, 1.15, 1.25, 1); bl(g, 4.5, gelap, 0, 9, 2.5, 1, 1, 0.85);
      kep.position.set(0, 18, 0); g.add(kep); bl(kep, 4.2, kulit, 0, 0, 0, 1.1, 1, 1.05); bx(kep, 7.5, 0.8, 1.5, gelap, 0, 2.2, 3.2).rotation.x = -0.2;
      [-1, 1].forEach(function (s) { bl(kep, 0.95, mata, s * 1.8, 1.2, 3.6); bl(kep, 0.4, glow(0x000000), s * 1.8, 1.2, 4.4); var h = new THREE.Group(); h.position.set(s * 2.5, 3, 0); h.rotation.set(-0.3, 0, -s * 0.35); kep.add(h); kr(h, 1.1, 5, tanduk, 0, 2.5, 0); kr(h, 0.55, 3, tanduk, 0, 5.5, 0); kr(kep, 0.6, 3.2, gigi, s * 2.8, -2.5, 4.5, Math.PI, 0); });
      bl(kep, 2.2, gelap, 0, -2.2, 3.2, 1.3, 0.9, 0.6); for (i = -3; i <= 3; i++) { kr(kep, 0.4, 1.2 - Math.abs(i) * 0.15, gigi, i * 0.75, -1.8, 4.6, Math.PI, 0); kr(kep, 0.35, 1 - Math.abs(i) * 0.12, gigi, i * 0.75, -3.4, 4.6, 0, 0); }
      [-1, 1].forEach(function (s) {
        var a = new THREE.Group(), l; a.position.set(s * 6.8, 13, 0); g.add(a); bl(a, 2.2, kulit, 0, 0, 0); l = add(a, new THREE.CylinderGeometry(1.8, 1.6, 5, 8), kulit, s * 0.8, -3, 0.5); l.rotation.z = s * 0.3; l = add(a, new THREE.CylinderGeometry(1.6, 1.4, 5, 8), kulit, s * 2, -7.5, 1.5); l.rotation.z = s * 0.2; bl(a, 1.9, kulit, s * 2.5, -10.5, 2);
        for (i = 0; i < 4; i++) kr(a, 0.35, 1.8, gigi, s * 2.5 + Math.sin((i - 1.5) * 0.4) * 1.2, -11.8, 2.5, 0.6, 0); a.userData.s = s; lengan.push(a);
        add(g, new THREE.CylinderGeometry(2.2, 1.8, 5, 8), kulit, s * 3, 6.5, 0); add(g, new THREE.CylinderGeometry(1.8, 1.6, 4, 8), kulit, s * 3.2, 2.8, 0.3); bl(g, 2, kulit, s * 3.3, 0.8, 0.8, 1.2, 0.6, 1.5);
      });
      for (i = 0; i < 5; i++) kr(g, 0.8, 2.5, tanduk, 0, 14 + i * 1.5, -5.5, -0.3, 0);
      g.userData.animate = function (t, o) { lengan.forEach(function (a, i) { a.rotation.x = Math.sin(t * 1.2 + i * 3.1) * 0.25; a.rotation.z = a.userData.s * Math.sin(t * 0.9) * 0.08; }); lenganJurus(lengan, o); kep.rotation.y = Math.sin(t * 0.5) * 0.15; kep.position.y = 18 + Math.sin(t * 1.5) * 0.25; };
      return g;
    }
    return [buildKraken, buildGolem, buildDemon, buildReaper, buildSlime, buildSpider, buildIce, buildLava, buildShadow, blok(bBlokNaga), blok(bBlokKimera), blok(bBlokGriffin), blok(bBlokHydra), blok(bBlokRajaTulang), blok(bBlokLich), blok(bBlokCyclops), blok(bBlokMinotaur), blok(bBlokSerigala)].concat(B40.b.map(rapi), B40.m.map(function (fn, i) { return i === 13 ? blok(fn) : rapi(fn); })).concat([bRaksasaIblis, bGolemEs, bGolemMagma, bGolemTanah, bGolemBadai, bHantuRaksasa, bGolemAir]);   // 13 = Bola Cahaya, memang melayang
    })(X);
    // gabungkan semua bagian diam yang berbahan sama jadi satu mesh, supaya ringan digambar
    function cap(o) { return [o.position.x, o.position.y, o.position.z, o.rotation.x, o.rotation.y, o.rotation.z, o.scale.x, o.scale.y, o.scale.z].join(); }
    function gabung(g, id) {
      var semua = [], awal, gerak = [];
      g.userData.animate(0.3); g.traverse(function (o) { semua.push(o); }); awal = semua.map(cap);
      [1.1, 2.9].forEach(function (t) { g.userData.animate(t); semua.forEach(function (o, i) { if (cap(o) !== awal[i]) gerak[i] = true; }); });
      g.updateMatrixWorld(true);
      // tulang: setiap bagian diam digolongkan (kaki, tangan/sayap, kepala, ekor, badan) dari letaknya pada model
      var semuaKotak = new T.Box3().setFromObject(g), lebar = semuaKotak.max.x - semuaKotak.min.x || 1, tinggi = semuaKotak.max.y - semuaKotak.min.y || 1, dalam = semuaKotak.max.z - semuaKotak.min.z || 1;
      var tx = 0, tz = (semuaKotak.max.z + semuaKotak.min.z) / 2, diam = [];
      semua.forEach(function (o, i) {
        if (!o.isMesh) return;
        var jangkar = g;
        for (var p = o; p && p !== g; p = p.parent) if (gerak[semua.indexOf(p)]) {
          if (p === o) { var kd = id + ':d' + i; if (gudang[kd]) o.geometry = gudang[kd]; else gudang[kd] = o.geometry; return; }
          jangkar = p; break;
        }
        var bb = new T.Box3().setFromObject(o), c = bb.getCenter(new T.Vector3()), uk = bb.getSize(new T.Vector3());
        var rx = (c.x - tx) / lebar, ry = (c.y - semuaKotak.min.y) / tinggi, atas = (bb.max.y - semuaKotak.min.y) / tinggi, rz = (c.z - tz) / dalam, nama = 'badan';
        var utuh = true;
        if (jangkar !== g) { var kj = new T.Box3().setFromObject(jangkar); utuh = (kj.max.y - kj.min.y) > tinggi * 0.6; }
        if (utuh) {
          if (atas < 0.42 && Math.abs(rx) > 0.07 && uk.x < lebar * 0.55) nama = 'kaki' + (rx < 0 ? 'L' : 'R') + (dalam > tinggi * 0.75 && rz < 0 ? 'B' : 'F');
          else if (Math.abs(rx) > 0.19 && ry > 0.18 && uk.x < lebar * 0.65) nama = 'tangan' + (rx < 0 ? 'L' : 'R');
          else if (ry > 0.7 && Math.abs(rx) < 0.24 && uk.x < lebar * 0.65) nama = 'kepala';
          else if (rz < -0.27 && ry < 0.75 && dalam > lebar * 0.6) nama = 'ekor';
        }
        diam.push({ o: o, nama: nama, jangkar: jangkar, kotak: bb });
      });
      // kaki dan tangan harus berpasangan kiri-kanan; kalau tidak, ikut badan
      ['kaki', 'tangan'].forEach(function (awalan) {
        var sisi = {}; diam.forEach(function (d) { if (d.nama.indexOf(awalan) === 0) sisi[d.nama.charAt(awalan.length)] = 1; });
        if (!(sisi.L && sisi.R)) diam.forEach(function (d) { if (d.nama.indexOf(awalan) === 0) d.nama = 'badan'; });
      });
      var tulang = {}, daftar = [];
      diam.forEach(function (d) {
        var kt = d.jangkar.id + '|' + d.nama, t = tulang[kt];
        if (!t) { tulang[kt] = t = { nama: d.nama, jangkar: d.jangkar, kotak: new T.Box3(), isi: [] }; daftar.push(t); }
        t.kotak.union(d.kotak); t.isi.push(d.o);
      });
      var rangka = [], nomor = 0;
      daftar.forEach(function (t) {
        var k = t.kotak, pv = k.getCenter(new T.Vector3()), sisi = 0, induk = t.jangkar, simpul = null;
        if (t.nama.indexOf('kaki') === 0) { pv.y = k.max.y; sisi = t.nama.charAt(4) === 'L' ? -1 : 1; }
        else if (t.nama.indexOf('tangan') === 0) { sisi = t.nama.charAt(6) === 'L' ? -1 : 1; pv.x = sisi < 0 ? k.max.x : k.min.x; pv.y = k.max.y - (k.max.y - k.min.y) * 0.2; }
        else if (t.nama === 'kepala') pv.y = k.min.y;
        else if (t.nama === 'ekor') pv.z = k.max.z;
        if (t.nama !== 'badan') {
          simpul = new T.Group(); simpul.position.copy(induk.worldToLocal(pv.clone())); induk.add(simpul); simpul.updateMatrixWorld(true);
          rangka.push({ o: simpul, jenis: t.nama.indexOf('kaki') === 0 ? 'kaki' : t.nama.indexOf('tangan') === 0 ? 'tangan' : t.nama, sisi: sisi, belakang: t.nama.charAt(5) === 'B', sayap: sisi !== 0 && t.nama.charAt(0) === 't' && (k.max.x - k.min.x) > (k.max.y - k.min.y) * 1.3 });
        }
        var tempel = simpul || induk, balik = new T.Matrix4().copy(tempel.matrixWorld).invert(), bahan = [];
        t.isi.forEach(function (o) { var kl = bahan.filter(function (q) { return q.bahan === o.material; })[0]; if (!kl) bahan.push(kl = { bahan: o.material, isi: [] }); kl.isi.push(o); });
        bahan.forEach(function (kl) {
          var kg = id + ':' + (nomor++);
          if (!gudang[kg]) {
            var pos = [], nor = [];
            kl.isi.forEach(function (o) { var q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); q.applyMatrix4(new T.Matrix4().multiplyMatrices(balik, o.matrixWorld)); var a = q.attributes.position.array, b = q.attributes.normal.array, i; for (i = 0; i < a.length; i++) { pos.push(a[i]); nor.push(b[i]); } });
            var bg = new T.BufferGeometry(); bg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); bg.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); gudang[kg] = bg;
          }
          var m = new T.Mesh(gudang[kg], kl.bahan); m.userData.gabung = true; tempel.add(m);
        });
      });
      diam.forEach(function (d) { if (d.o.parent) d.o.parent.remove(d.o); });
      g.userData.tulang = rangka;
    }
    return function (i) { bahanIni = {}; var g = bangun[i](); gabung(g, i); return g; };
  })(THREE);
  function buatMiniBaru(i, uk) {
    var model = rakitBos(38 + i), isi = new THREE.Group(), g = new THREE.Group(), b = new THREE.Group(), kotakM = new THREE.Box3().setFromObject(model), s = 1.6 / Math.max(0.5, kotakM.max.y - kotakM.min.y);
    isi.add(model); isi.scale.setScalar(s); isi.position.y = -kotakM.min.y * s; b.add(isi); g.add(b);
    return bungkus(g, b, uk, { khusus: model.userData.animate, tulang: model.userData.tulang, tinggi: 1.6, topY: 1.6, bay: 1 });
  }
  // ---------- model voxel besar: Raja Naga & tiga varian, Hydra, Cerberus, Griffin ----------
  var geoVox = null, matVox = null;
  function acakVox(x, y, z) { var h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
  function buatVox(list) {
    if (!geoVox) { geoVox = new THREE.BoxGeometry(0.96, 0.96, 0.96); matVox = new THREE.MeshLambertMaterial({ color: 0xffffff }); }
    var ada = {}, i, v, luarL = [];   // kubus yang tertutup di semua sisi dibuang supaya HP tidak berat
    for (i = 0; i < list.length; i++) { v = list[i]; v.x = Math.round(v.x); v.y = Math.round(v.y); v.z = Math.round(v.z); ada[v.x + ',' + v.y + ',' + v.z] = 1; }
    for (i = 0; i < list.length; i++) { v = list[i]; if (!(ada[(v.x + 1) + ',' + v.y + ',' + v.z] && ada[(v.x - 1) + ',' + v.y + ',' + v.z] && ada[v.x + ',' + (v.y + 1) + ',' + v.z] && ada[v.x + ',' + (v.y - 1) + ',' + v.z] && ada[v.x + ',' + v.y + ',' + (v.z + 1)] && ada[v.x + ',' + v.y + ',' + (v.z - 1)])) luarL.push(v); }
    var mesh = new THREE.InstancedMesh(geoVox, matVox, luarL.length), d = new THREE.Object3D(), c = new THREE.Color();
    for (i = 0; i < luarL.length; i++) { v = luarL[i]; d.position.set(v.x, v.y, v.z); d.updateMatrix(); mesh.setMatrixAt(i, d.matrix); mesh.setColorAt(i, c.setHex(v.c)); }
    mesh.frustumCulled = false; return mesh;
  }
  function tabung(sumbu, len, r0, r1, warnaF) {
    var out = [], i, a, b, r, R, x, y, z;
    for (i = 0; i < len; i++) {
      r = r0 + (r1 - r0) * (len > 1 ? i / (len - 1) : 0.5); R = Math.ceil(r);
      for (a = -R; a <= R; a++) for (b = -R; b <= R; b++) {
        if (a * a + b * b > r * r + 0.7) continue;
        if (sumbu === 'x') { x = i; y = b; z = a; } else if (sumbu === 'y') { x = a; y = -i; z = b; } else { x = a; y = b; z = i; }
        out.push({ x: x, y: y, z: z, c: warnaF(x, y, z, r) });
      }
    }
    return out;
  }
  function cerminX(l, s) { return s < 0 ? l.map(function (v) { return { x: -v.x, y: v.y, z: v.z, c: v.c }; }) : l; }
  function balikZ(l) { return l.map(function (v) { return { x: v.x, y: v.y, z: -v.z, c: v.c }; }); }
  function geserV(l, dz) { return l.map(function (v) { return { x: v.x, y: v.y, z: v.z + dz, c: v.c }; }); }
  function sisik(p, batas) { return function (x, y, z, r) { var n = acakVox(x, y, z); if (y < -r * (batas || 0.45)) return n < 0.5 ? p.perut[0] : p.perut[1]; return p.s[Math.floor(n * 3.999)]; }; }
  function kelompok(induk, x, y, z) { var g = new THREE.Group(); g.position.set(x, y, z); induk.add(g); return g; }
  function rantai(induk, n, pj, awalY, awalZ, r0, turun, warnaF, mundur) {   // leher / ekor bersegmen
    var segs = [], p = induk, i, g, vox;
    for (i = 0; i < n; i++) {
      g = kelompok(p, 0, i ? 0 : awalY, i ? (mundur ? -pj : pj) : awalZ);
      vox = tabung('z', pj, Math.max(0.7, r0 - i * turun), Math.max(0.5, r0 - (i + 1) * turun), warnaF); g.add(buatVox(mundur ? balikZ(vox) : vox)); segs.push(g); p = g;
    }
    return segs;
  }
  function tengkorak(o) {
    var out = [], z, x, y, t, hw, hh, c, i, len = o.len, hl;
    for (z = 0; z <= len; z++) {
      t = z / len; hw = o.lebar * (1 - (1 - o.moncong) * t); hh = o.tinggi * (1 - (1 - o.moncong * 0.9) * t);
      for (x = -Math.ceil(hw); x <= Math.ceil(hw); x++) {
        if (Math.abs(x) > hw) continue;
        for (y = -1; y <= hh; y++) {
          c = o.warna(x, y, z, hw);
          if (z >= Math.floor(len * 0.42) && z <= Math.floor(len * 0.64) && y >= Math.floor(o.tinggi * 0.32) && y <= Math.floor(o.tinggi * 0.68) && Math.abs(x) >= Math.floor(hw * 0.45)) c = o.mata;
          if (z >= len - 4 && y <= -1 && acakVox(x, z, y) < 0.75) c = o.gigi;
          out.push({ x: x, y: y, z: z, c: c });
        }
      }
    }
    if (o.tanduk != null) { hl = Math.floor(o.tinggi * 1.6); for (i = 0; i < hl; i++) for (x = -1; x <= 1; x += 2) out.push({ x: x * (Math.ceil(o.lebar * 0.5) + Math.floor(i * 0.35)), y: Math.ceil(o.tinggi * 0.75) + i, z: Math.floor(len * 0.28) - i, c: o.tanduk }); }
    return out;
  }
  function selaput(L, lebar, warnaF, tepi) { var out = [], x, k, n; for (x = 0; x <= L; x++) { n = Math.floor(lebar * (0.3 + 0.7 * Math.sin(Math.PI * x / L))); for (k = 0; k <= n; k++) out.push({ x: x, y: 0, z: -k, c: k >= n - 1 ? tepi : warnaF(x, k, 3) }); } return out; }
  function sayapVox(induk, s, UL, FL, lu, lf, x, y, z, warnaF, tulang, cakar) {
    var bahu = kelompok(induk, s * x, y, z), siku;
    bahu.add(buatVox(cerminX(tabung('x', UL, 1.8, 1.35, function () { return tulang; }).concat(selaput(UL, lu, warnaF, tulang)), s)));
    siku = kelompok(bahu, s * UL, 0, 0);
    siku.add(buatVox(cerminX(tabung('x', FL, 1.35, 0.9, function () { return tulang; }).concat(selaput(FL, lf, warnaF, tulang), [{ x: FL + 1, y: 0, z: 0, c: cakar }, { x: FL + 2, y: 1, z: 1, c: cakar }]), s)));
    return { bahu: bahu, siku: siku, s: s };
  }
  function kakiVox(induk, s, x, y, z, r0, r1, panjang, warnaF, cakar) {
    var pinggul = kelompok(induk, s * x, y, z), telapak, fv = [], a, b, c;
    pinggul.add(buatVox(cerminX(tabung('y', panjang, r0, r1, warnaF), s))); telapak = kelompok(pinggul, 0, -panjang, 0);
    for (a = -2; a <= 2; a++) for (b = -2; b <= 3; b++) for (c = -1; c <= 0; c++) fv.push({ x: a, y: c, z: b, c: warnaF(a, c, b, 2) });
    for (a = -2; a <= 2; a += 2) fv.push({ x: a, y: -1, z: 4, c: cakar }, { x: a, y: -1, z: 5, c: cakar });
    telapak.add(buatVox(fv)); return { pinggul: pinggul, telapak: telapak };
  }
  var PAL_NAGA = {
    raja: { s: [0x8e1d1d, 0x6d1414, 0xab2626, 0x5a1010], perut: [0xd8a13c, 0xb9842b], sayap: [0x9c2222, 0x741818], tulang: 0x2b1f18, tanduk: 0xd8a13c, mata: 0xffd23f, gigi: 0xf0e6d0, cakar: 0x14100d },
    api: { s: [0xff5a14, 0xe8420a, 0xff7a1f, 0xc93205], perut: [0xffd23f, 0xffb020], sayap: [0xff8c1a, 0xf2600c], tulang: 0x5a1a06, tanduk: 0x2a0e06, mata: 0xfff27a, gigi: 0xfff3d0, cakar: 0x2a0e06 },
    es: { s: [0x6fc3ea, 0x4a9fd0, 0x9bdcf7, 0x3a86b8], perut: [0xeef9ff, 0xd5eefa], sayap: [0xbfe9ff, 0x9fd8f5], tulang: 0x2d6a92, tanduk: 0xe8fbff, mata: 0x1747ff, gigi: 0xffffff, cakar: 0xdff6ff },
    bumi: { s: [0x6b5530, 0x54421f, 0x80683a, 0x46591f], perut: [0xb9a46a, 0x9c884f], sayap: [0x5f7a2a, 0x4a621f], tulang: 0x33240f, tanduk: 0xcbbd8a, mata: 0x7dff5a, gigi: 0xe8dcb0, cakar: 0x2a1f10 },
    hampa: { s: [0x3a1a5a, 0x2a1048, 0x4a2478, 0x1c0a30], perut: [0x8a4aff, 0x6d32d8], sayap: [0x5a2a9a, 0x3f1a70], tulang: 0x12061f, tanduk: 0xc9a8ff, mata: 0xff3bd0, gigi: 0xeadcff, cakar: 0x0c0416 }
  };
  var DIAM_VOX = { fase: 0, jalan: 0, ancang: 0, pukul: 0 };
  // langkah 4 kaki diagonal; telapak menekuk saat kaki diangkat
  function langkahVox(kaki, t, st) {
    kaki.forEach(function (k, n) {
      var w = st.fase * 0.8 + (n === 0 || n === 3 ? 0 : Math.PI);
      k.pinggul.rotation.x = Math.sin(t * 1.4 + n * 1.7) * 0.06 * (1 - st.jalan) + Math.sin(w) * 0.55 * st.jalan - (n < 2 ? 0.7 * st.pukul : -0.25 * st.pukul);
      k.telapak.rotation.x = Math.max(0, Math.cos(w)) * 0.5 * st.jalan - k.pinggul.rotation.x * 0.35;
    });
  }
  function voxNaga(P_) {
    var akar = new THREE.Group(), warnaF = sisik(P_, 0.5), badan = [], x, y, z, r, i;
    for (z = -16; z <= 16; z++) { r = 6.6 * Math.sqrt(Math.max(0, 1 - Math.pow(z / 17.5, 2))); for (x = -Math.ceil(r); x <= Math.ceil(r); x++) for (y = -Math.ceil(r); y <= Math.ceil(r); y++) if (x * x + y * y <= r * r) badan.push({ x: x, y: y, z: z, c: warnaF(x, y, z, r) }); }
    for (z = -12; z <= 12; z += 4) badan.push({ x: 0, y: 7, z: z, c: P_.tanduk }, { x: 0, y: 8, z: z - 1, c: P_.tanduk });
    var tubuh = kelompok(akar, 0, 0, 0); tubuh.add(buatVox(badan));
    var leher = rantai(tubuh, 7, 5, 2, 15, 4.2, 0.2, warnaF), kepala = kelompok(leher[6], 0, 0, 5);
    kepala.add(buatVox(tengkorak({ len: 13, lebar: 4.4, tinggi: 3.8, moncong: 0.4, warna: warnaF, mata: P_.mata, gigi: P_.gigi, tanduk: P_.tanduk })));
    var rahangV = []; for (z = 0; z <= 11; z++) { r = 3 - 1.6 * z / 11; for (x = -Math.ceil(r); x <= Math.ceil(r); x++) if (Math.abs(x) <= r) for (y = -2; y <= 0; y++) rahangV.push({ x: x, y: y, z: z, c: y === 0 && z >= 6 && Math.abs(x) <= 1.6 ? P_.gigi : warnaF(x, y, z, r) }); }
    var rahang = kelompok(kepala, 0, -3, 1); rahang.add(buatVox(rahangV));
    var ekor = rantai(tubuh, 9, 5, 0, -15, 3.8, 0.32, warnaF, true);
    var sayap = [1, -1].map(function (s) { return sayapVox(akar, s, 13, 16, 14, 17, 5.5, 4.5, 5, function (a, b, c) { return acakVox(a, b, c) < 0.5 ? P_.sayap[0] : P_.sayap[1]; }, P_.tulang, P_.cakar); });
    var kaki = [[1, 5.2, 8], [-1, 5.2, 8], [1, 5.8, -8], [-1, 5.8, -8]].map(function (k) { return kakiVox(akar, k[0], k[1], -4, k[2], 2.4, 1.6, 12, warnaF, P_.cakar); });
    function gerak(t, st) {
      st = st || DIAM_VOX;
      leher.forEach(function (g, n) { g.rotation.x = -0.075 - 0.07 * st.ancang + 0.15 * st.pukul + Math.sin(t * 0.9 - n * 0.45) * 0.05; g.rotation.y = Math.sin(t * 1.25 - n * 0.5) * 0.1; });
      ekor.forEach(function (g, n) { g.rotation.x = 0.03 + Math.sin(t * 0.85 - n * 0.4) * 0.045; g.rotation.y = Math.sin(t * 1.1 - n * 0.42) * 0.17; });
      kepala.rotation.x = 0.3 + Math.sin(t * 0.9) * 0.09 - 0.35 * st.ancang; rahang.rotation.x = 0.22 + Math.abs(Math.sin(t * 1.7)) * 0.3 + 0.55 * Math.max(st.ancang, st.pukul);
      sayap.forEach(function (w) { w.bahu.rotation.z = w.s * (0.18 + Math.sin(t * 1.7) * 0.52 + 0.4 * st.ancang - 0.5 * st.pukul); w.siku.rotation.z = -w.s * (0.3 + Math.sin(t * 1.7 - 0.7) * 0.44); });
      langkahVox(kaki, t, st);
      akar.rotation.set(0, 0, 0); akar.position.set(0, 0, 0);
      if (st.jurus === 'injak' || st.jurus === 'duriBumi') injakNaga(st);
      else if (st.jurus === 'napasEs' || st.jurus === 'semburApi') semburPose(st);
      else if (st.jurus === 'ekor') sabetEkor(st);
    }
    // tarik leher sambil menghirup, lalu julurkan ke depan dengan rahang terbuka lebar
    function semburPose(st) {
      var p = st.maju, buka = p ? Math.max(0, Math.min(1, p / 0.12, (1 - p) / 0.2)) : 0, tarik = p ? 0 : st.ancang;
      leher.forEach(function (g) { g.rotation.x += -0.08 * tarik + 0.09 * buka; });
      kepala.rotation.x += -0.3 * tarik - 0.15 * buka; rahang.rotation.x = 0.22 + 0.3 * tarik + 0.85 * buka;
    }
    // berdiri di kaki belakang, lalu menghentakkan kaki depan ke tanah
    function injakNaga(st) {
      var naik = st.maju ? Math.max(0, 1 - st.maju * 3.5) : Math.min(1, st.ancang * 1.4), a = -0.5 * naik, y0 = -17, z0 = -8;
      akar.rotation.x = a; akar.position.set(0, y0 - (y0 * Math.cos(a) - z0 * Math.sin(a)), z0 - (y0 * Math.sin(a) + z0 * Math.cos(a)));
      kaki.forEach(function (k, n) { if (n < 2) { k.pinggul.rotation.x = -1.0 * naik; k.telapak.rotation.x = 1.1 * naik; } else { k.pinggul.rotation.x = -a; k.telapak.rotation.x = 0; } });
      leher.forEach(function (g) { g.rotation.x += 0.05 * naik; });
    }
    // memutar badan sambil menyapukan ekor rendah satu putaran penuh
    function sabetEkor(st) {
      var p = st.maju, halus = p * p * (3 - 2 * p), tekuk = p ? Math.sin(Math.PI * Math.min(1, p)) : st.ancang;
      akar.rotation.y = p ? -0.6 + (Math.PI * 2 + 0.6) * halus : -0.6 * st.ancang;
      ekor.forEach(function (g, n) {
        g.rotation.y = p ? -0.12 * tekuk : 0.16 * st.ancang;
        if (n < 5) g.rotation.x -= 0.1 * (p ? Math.min(1, tekuk * 3) : st.ancang);
      });
    }
    var mulut = kelompok(kepala, 0, -2, 13);
    return { akar: akar, gerak: gerak, mulut: mulut };
  }
  function voxHydra() {
    var P_ = { s: [0x2f6b3f, 0x245230, 0x3d8a52, 0x1c3f26], perut: [0xc9a84a, 0xb08e3a] }, warnaF = sisik(P_, 0.42), akar = new THREE.Group(), tubuh = kelompok(akar, 0, 0, 0);
    tubuh.add(buatVox(geserV(tabung('z', 30, 6, 5, warnaF), -15)));
    var ekor = rantai(tubuh, 8, 5, 0, -15, 5, 0.55, warnaF, true);
    var kaki = [[1, 5.2, 8], [-1, 5.2, 8], [1, 5.8, -8], [-1, 5.8, -8]].map(function (k) { return kakiVox(akar, k[0], k[1], -4, k[2], 2.3, 1.7, 6, warnaF, 0x15100c); });
    var leher = [], kepala = [];
    [0, 1, 2, 3, 4].forEach(function (i) {
      var pangkal = kelompok(tubuh, (i - 2) * 3.6, 4, 13); pangkal.rotation.y = (i - 2) * 0.42;
      var segs = rantai(pangkal, 4, 5, 0, 0, 2.8, 0.25, warnaF), h = kelompok(segs[3], 0, 0, 5);
      h.add(buatVox(tengkorak({ len: 11, lebar: 3.4, tinggi: 3.1, moncong: 0.62, warna: warnaF, mata: 0xff3b2f, gigi: 0xf2e6cc, tanduk: 0x2a2018 }))); leher.push(segs); kepala.push(h);
    });
    function gerak(t, st) {
      st = st || DIAM_VOX;
      leher.forEach(function (segs, i) { segs.forEach(function (g, s) { g.rotation.x = -0.34 - 0.09 * st.ancang + 0.24 * st.pukul + (i % 2 ? 0.07 : -0.03) + Math.sin(t * 1.15 + i * 0.55 + s * 0.42) * 0.065; g.rotation.y = Math.sin(t * 0.85 + i * 0.7 + s * 0.35) * 0.09; }); });
      kepala.forEach(function (h, i) { h.rotation.x = 0.75 - 0.4 * st.ancang + 0.2 * st.pukul + Math.sin(t * 0.95 + i * 0.6) * 0.12; h.rotation.y = Math.sin(t * 0.72 + i * 0.8) * 0.18; });
      ekor.forEach(function (g, i) { g.rotation.y = Math.sin(t * 1.05 - i * 0.42) * 0.18; });
      langkahVox(kaki, t, st);
    }
    return { akar: akar, gerak: gerak };
  }
  function voxCerberus() {
    var P_ = { s: [0x3a2e2a, 0x2a201c, 0x4a3830, 0x1c1512], perut: [0x6b4a32, 0x6b4a32] }, warnaF = sisik(P_), akar = new THREE.Group(), tubuh = kelompok(akar, 0, 0, 0);
    tubuh.add(buatVox(geserV(tabung('z', 18, 4, 3.8, warnaF), -9)));
    var ekor = rantai(tubuh, 5, 4, 0, -9, 3.2, 0.45, warnaF, true);
    var kaki = [[1, 3.2, 6], [-1, 3.2, 6], [1, 3.4, -6], [-1, 3.4, -6]].map(function (k) { return kakiVox(akar, k[0], k[1], -2.8, k[2], 1.9, 1.4, 7, warnaF, 0x100c0a); });
    var kepala = [0, 1, 2].map(function (i) {
      var pangkal = kelompok(tubuh, (i - 1) * 4, 3, 8); pangkal.rotation.y = (i - 1) * 0.35;
      var segs = rantai(pangkal, 3, 4, 0, 0, 2, 0.2, warnaF), h = kelompok(segs[2], 0, 0, 4), v, s, n;
      segs.forEach(function (g) { g.rotation.x = -0.22; });
      v = tengkorak({ len: 8, lebar: 2.8, tinggi: 2.4, moncong: 0.55, warna: warnaF, mata: 0xff7a1a, gigi: 0xf5ead6 });
      for (s = -1; s <= 1; s += 2) for (n = 0; n < 3; n++) v.push({ x: s * (2 + n * 0.35), y: 3 + n, z: 1 + n, c: 0x1c1512 });
      h.add(buatVox(v)); return h;
    });
    function gerak(t, st) {
      st = st || DIAM_VOX;
      kepala.forEach(function (h, i) { h.rotation.x = 0.55 - 0.6 * st.ancang + 0.5 * st.pukul + Math.sin(t + i * 0.7) * 0.12; h.rotation.y = Math.sin(t * 0.78 + i * 0.9) * 0.2; });
      ekor.forEach(function (g, i) { g.rotation.y = Math.sin(t * 1.1 - i * 0.5) * 0.2; });
      langkahVox(kaki, t, st);
    }
    return { akar: akar, gerak: gerak };
  }
  function voxGriffin() {
    var P_ = { s: [0xb98a45, 0x8f682f, 0xb08a3a, 0x8e6b2a], perut: [0xb98a45, 0x8f682f] }, warnaF = sisik(P_), akar = new THREE.Group(), tubuh = kelompok(akar, 0, 0, 0);
    tubuh.add(buatVox(geserV(tabung('z', 16, 4.2, 3.8, warnaF), -8)));
    var ekor = rantai(tubuh, 5, 4, 0, -8, 3.2, 0.5, warnaF, true);
    var kaki = [[1, 3, 5], [-1, 3, 5], [1, 3.2, -5], [-1, 3.2, -5]].map(function (k) { return kakiVox(akar, k[0], k[1], -2.5, k[2], 1.9, 1.4, 6, warnaF, 0x15100c); });
    var kepala = kelompok(akar, 0, 3, 8), putih = function (x, y, z) { return acakVox(x, y, z) < 0.5 ? 0xe8e0d0 : 0xcfc6b5; };
    var v = tengkorak({ len: 7, lebar: 2.8, tinggi: 2.8, moncong: 0.45, warna: putih, mata: 0xffd23f, gigi: 0xe0b020 }), x, y, z;
    for (z = 8; z <= 11; z++) for (x = -1; x <= 1; x++) for (y = -1; y <= 0; y++) if (z < 10 || x === 0) v.push({ x: x, y: y, z: z, c: 0xe0b020 });
    kepala.add(buatVox(geserV(v, 0)));
    var bulu = function (a, b, c) { return [0xb08a3a, 0x8e6b2a, 0xd0aa50, 0x6f5420][Math.floor(acakVox(a, b, c) * 3.999)]; };
    var sayap = [1, -1].map(function (s) { return sayapVox(akar, s, 10, 14, 12, 15, 4.5, 4, 0, bulu, 0x2a2018, 0x15100c); });
    function gerak(t, st) {
      st = st || DIAM_VOX;
      kepala.rotation.y = Math.sin(t * 0.82) * 0.15; kepala.rotation.x = -0.45 * st.ancang + 0.55 * st.pukul;
      sayap.forEach(function (w) { w.bahu.rotation.z = w.s * (0.15 + Math.sin(t * 1.6) * 0.45 + 0.45 * st.ancang - 0.5 * st.pukul); w.siku.rotation.z = -w.s * (0.25 + Math.sin(t * 1.6 - 0.6) * 0.35); });
      ekor.forEach(function (g, i) { g.rotation.y = Math.sin(t * 1.15 - i * 0.55) * 0.22; });
      langkahVox(kaki, t, st);
    }
    return { akar: akar, gerak: gerak };
  }
  // ---------- Fenrir: serigala raksasa biru-es dengan kaki merah darah (bos setara naga, peringkat S) ----------
  function voxFenrir() {
    var akar = new THREE.Group(), tubuh = kelompok(akar, 0, 10, 0);
    var F = { utama: 0xaabbf2, sedang: 0x8e9ee6, bayang: 0x6f7ed0, putih: 0xeef3ff, putih2: 0xd5e0ff, merah: 0x8f1c1c, merahG: 0x5c1010, cakar: 0x1a1a22, taring: 0xf6f8ff, telinga: 0x5b3478, hidung: 0x1e2230, mata: 0xff3b2f };
    function peta() { return { d: {}, kotak: function (cx, cy, cz, w, h, dd, c) {   // kotak voxel; yang digambar belakangan menimpa
      var x, y, z, x0 = Math.round(cx - w / 2), y0 = Math.round(cy - h / 2), z0 = Math.round(cz - dd / 2), w2 = Math.max(1, Math.round(w)), h2 = Math.max(1, Math.round(h)), d2 = Math.max(1, Math.round(dd));
      for (x = x0; x < x0 + w2; x++) for (y = y0; y < y0 + h2; y++) for (z = z0; z < z0 + d2; z++) this.d[x + ',' + y + ',' + z] = { x: x, y: y, z: z, c: typeof c === 'function' ? c(x, y, z) : c };
      return this; }, daftar: function () { var o = [], k; for (k in this.d) o.push(this.d[k]); return o; } }; }
    function bulu2(a, b) { return function (x, y, z) { return acakVox(x, y, z) < 0.55 ? a : b; }; }
    var bulu = function (x, y, z) { var n = acakVox(x, y, z); return n < 0.45 ? F.utama : n < 0.8 ? F.sedang : F.bayang; };
    // badan
    var m = peta().kotak(0, 0, 0, 6, 6, 12, bulu2(F.utama, F.sedang)).kotak(0, 1, 1, 7, 4, 8, bulu2(F.sedang, F.utama)).kotak(0, 3, 3, 7, 3, 6, bulu2(F.utama, F.sedang)).kotak(0, 3.5, -1, 6, 3, 5, bulu2(F.sedang, F.bayang))
      .kotak(0, -2.5, 0.5, 5, 2, 10, bulu2(F.putih2, F.putih)).kotak(0, -1, 6, 5, 4, 3, bulu2(F.putih, F.putih2)).kotak(0, -2.5, 7, 3, 3, 2, F.putih).kotak(0, 2, 6, 6, 2, 2, bulu2(F.utama, F.sedang));
    [-1, 1].forEach(function (s) { m.kotak(s * 3.6, 2, 3.5, 3, 4, 4, bulu2(F.utama, F.sedang)).kotak(s * 4.4, 1, 2.5, 2, 2, 3, bulu2(F.sedang, F.bayang)); });
    tubuh.add(buatVox(m.daftar()));
    // kepala + rahang
    var kepala = kelompok(tubuh, 0, 2, 7.5), h = peta().kotak(0, 0.5, 1.5, 5, 4, 5, bulu2(F.utama, F.sedang)).kotak(0, 2, 2, 4, 2, 3, F.utama)
      .kotak(0, -0.5, 4.5, 3, 2, 3, bulu2(F.utama, F.sedang)).kotak(0, -1, 5, 2, 1, 3, F.putih).kotak(0, 0.5, 6.5, 1, 1, 1, F.hidung).kotak(0, 1.5, 5, 3, 1, 2, F.bayang);
    [-1, 1].forEach(function (s) {
      h.kotak(s * 2.8, 0, 2, 2, 3, 3, bulu2(F.utama, F.sedang)).kotak(s * 3.2, -0.5, 2.8, 1, 2, 2, F.sedang)
        .kotak(s * 1.3, 1.2, 4, 1, 1, 1, F.mata).kotak(s * 1.3, 2.3, 3.8, 2, 1, 1, F.bayang).kotak(s * 1.5, 0, 3.8, 1, 1, 1, F.bayang)
        .kotak(s * 1.2, -1.5, 6, 1, 1, 1, F.taring).kotak(s * 0.4, -1.3, 6, 1, 1, 1, F.taring);
    });
    kepala.add(buatVox(h.daftar()));
    var rahang = kelompok(kepala, 0, -1.8, 3), rj = peta().kotak(0, -0.3, 1.8, 3, 1, 4, F.utama).kotak(0, -0.6, 2, 2, 1, 3, F.putih).kotak(-1, 0.6, 3.4, 1, 1, 1, F.taring).kotak(1, 0.6, 3.4, 1, 1, 1, F.taring);
    rahang.add(buatVox(rj.daftar()));
    var telinga = [-1, 1].map(function (s) {
      var g = kelompok(kepala, s * 1.9, 3, 1), t = peta().kotak(0, 1, 0, 1, 3, 2, F.utama).kotak(0, 1, 0.8, 1, 2, 1, F.telinga).kotak(0, 3, 0, 1, 1, 1, F.bayang);
      g.add(buatVox(t.daftar())); return g;
    });
    // surai kepala
    var suraiK = [-1, 1].map(function (s) { var g = kelompok(kepala, s * 2, 1.5, 0.5); g.rotation.y = s * 2.6; g.rotation.x = 0.3;
      return rantai(g, 3, 3, 0, 0, 1.7, 0.4, bulu, false); });
    // ekor besar + surai punggung (rantai bersegmen)
    var ekor = [[-0.5, 2, -6, -0.35], [1, 1, -6, 0.4], [0, 3, -5.5, 0]].map(function (c, i) {
      var g = kelompok(tubuh, c[0], c[1], c[2]); g.rotation.y = c[3]; g.rotation.x = i === 2 ? -0.9 : -0.2;
      return rantai(g, 5, 3, 0, 0, 2.7 - i * 0.2, 0.42, bulu, true); });
    // kaki: bulu biru di atas, merah darah di bawah, cakar hitam
    var kaki = [[-1, 3.3, 3.7], [1, 3.3, 3.7], [-1, 3.1, -4.2], [1, 3.1, -4.2]].map(function (k, i) {
      var depan = i < 2, ping = kelompok(tubuh, k[0] * k[1], -2, k[2]), l = peta();
      l.kotak(0, -1, 0, 3, 3, 3, bulu2(F.utama, F.sedang)).kotak(0, -3, 0, 2, 2, 2, F.utama).kotak(0, -5, 0, 2, 3, 2, bulu2(F.merah, F.merahG)).kotak(0, -7.5, depan ? 0.3 : -0.3, 2, 2, 2, F.merahG);
      var lutut = peta().kotak(0, 0, 0, 1, 1, 1, F.merah); void lutut;
      var telapak = kelompok(ping, 0, -8.5, depan ? 0.5 : -0.5), tp = peta().kotak(0, 0, 0.5, 3, 1, 4, F.merahG).kotak(-1, -0.5, 2.5, 1, 1, 1, F.cakar).kotak(0, -0.5, 2.5, 1, 1, 1, F.cakar).kotak(1, -0.5, 2.5, 1, 1, 1, F.cakar);
      ping.add(buatVox(l.daftar())); telapak.add(buatVox(tp.daftar())); return { pinggul: ping, telapak: telapak, depan: depan };
    });
    function gerak(t, st) {
      st = st || DIAM_VOX;
      var lg = Math.sin(t * 3.4);
      tubuh.position.y = 10 + Math.abs(lg) * 0.35 + Math.sin(t * 1.6) * 0.25;
      tubuh.rotation.x = Math.sin(t * 1.1) * 0.025; tubuh.rotation.z = lg * 0.025;
      kepala.rotation.x = 0.08 + Math.sin(t * 1.3) * 0.06; kepala.rotation.y = Math.sin(t * 0.7) * 0.12;
      rahang.rotation.x = 0.12 + (Math.sin(t * 0.9) + 1) * 0.05;
      telinga.forEach(function (g, i) { g.rotation.z = Math.sin(t * 2.8) * 0.12 * (i ? -1 : 1); });
      kaki.forEach(function (k, i) { var fase = (i === 0 || i === 3) ? lg : -lg; k.pinggul.rotation.x = fase * 0.5; k.telapak.rotation.x = Math.max(0, -fase) * 0.4; });
      ekor.concat(suraiK).forEach(function (rt, j) { rt.forEach(function (g, i) { g.rotation.y = Math.sin(t * 1.8 - i * 0.6 + j * 1.1) * 0.16; g.rotation.x = Math.sin(t * 1.4 - i * 0.5 + j) * 0.07; }); });
      var k = st.ancang, p = st.pukul, kuat = Math.max(k, p);
      if (st.gaya === 'raung') { kepala.rotation.x -= 0.85 * kuat; rahang.rotation.x += 0.55 * kuat; }   // melolong ke langit
      else { kepala.rotation.x += 0.35 * k - 0.25 * p; rahang.rotation.x += 0.5 * kuat; }
      if (kuat) kaki.forEach(function (kk, i) { if (!kk.depan) return; var angkat = st.gaya === 'cakar' ? (i % 2 ? p : k) : st.gaya === 'lompat' || st.gaya === 'seruduk' ? p : 0; kk.pinggul.rotation.x -= 1.1 * angkat; });
    }
    return { akar: akar, gerak: gerak };
  }
  // tinggi = tinggi model di game sebelum dikali ukuran bos
  var SKALA_NAGA = 0.4;   // ukuran naga besar; kecilkan bila terpotong layar, besarkan bila kurang megah
  // ---------- model blok besar: Lizardman, Dullahan, Phoenix, Leviathan (balok per sendi digabung agar ringan di HP) ----------
  function bahanVox(o) { var m = new THREE.MeshLambertMaterial({ color: o.color }); m.userData.sinar = (o.emissive !== undefined && (o.emissiveIntensity === undefined || o.emissiveIntensity >= 1)) || o.blending !== undefined; return m; }
  var geoVoxCache = {};
  function padatkan(akar, kunci) {
    var daftar = []; akar.updateMatrixWorld(true); akar.traverse(function (o) { if (!o.isMesh) daftar.push(o); });
    daftar.forEach(function (g, no) {
      var isi = g.children.filter(function (c) { return c.isMesh && !c.children.length; }); if (!isi.length) return;
      [false, true].forEach(function (sinar) {
        var bagi = isi.filter(function (c) { return !!c.material.userData.sinar === sinar; }); if (!bagi.length) return;
        var k = kunci + ':' + no + (sinar ? 's' : ''), geo = geoVoxCache[k];
        if (!geo) {
          var pos = [], nor = [], war = [];
          bagi.forEach(function (c) {
            c.updateMatrix(); var q = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone(); q.applyMatrix4(c.matrix);
            var p = q.attributes.position, n = q.attributes.normal, w = c.material.color, i;
            for (i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); war.push(w.r, w.g, w.b); }
          });
          geo = geoVoxCache[k] = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(war, 3));
          geo.computeBoundingBox(); geo.computeBoundingSphere();
        }
        var m = new THREE.Mesh(geo, sinar ? new THREE.MeshBasicMaterial({ vertexColors: true }) : new THREE.MeshLambertMaterial({ vertexColors: true })); m.userData.gabung = true;
        bagi.forEach(function (c) { g.remove(c); }); g.add(m);
      });
    });
  }
  function modelLizard() {
const scaleMain   = bahanVox({ color: 0x377a45, roughness: 0.72 }); // hijau kadal
const scaleMid    = bahanVox({ color: 0x4c9658, roughness: 0.68 });
const scaleDark   = bahanVox({ color: 0x1f4a29, roughness: 0.8 });
const bellyMat    = bahanVox({ color: 0xc2d678, roughness: 0.75 }); // perut kuning-hijau
const crestMat    = bahanVox({ color: 0x285e34, roughness: 0.7 });
const membraneMat = bahanVox({ color: 0x6bbd6e, roughness: 0.7, side: THREE.DoubleSide });

const boneMat     = bahanVox({ color: 0xe8e2cc, roughness: 0.55 });
const boneDark    = bahanVox({ color: 0x9e9580, roughness: 0.65 });
const clawMat     = bahanVox({ color: 0x1e241c, roughness: 0.35, metalness: 0.25 });
const leatherMat  = bahanVox({ color: 0x5e3a22, roughness: 0.88 });
const leatherDark = bahanVox({ color: 0x3a2213, roughness: 0.9 });
const clothMat    = bahanVox({ color: 0x7a2420, roughness: 0.88 }); // kain perang merah
const warPaint    = bahanVox({ color: 0xc82e22, roughness: 0.7 });
const woodMat     = bahanVox({ color: 0x4a3220, roughness: 0.85 });

const fangMat     = bahanVox({ color: 0xf2eed8, roughness: 0.3 });
const tongueMat   = bahanVox({ color: 0xb82c42, roughness: 0.55 });
const eyeMat      = bahanVox({ color: 0xffdd33, emissive: 0xff9900, emissiveIntensity: 2.8 });
const poisonMat   = bahanVox({ color: 0x9cff44, emissive: 0x44ff00, emissiveIntensity: 2.8, roughness: 0.25 });

function addBox(parent, w, h, d, mat, x=0, y=0, z=0, rx=0, ry=0, rz=0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

// ===== ROOT =====
const lizard = new THREE.Group();

// ===== PELVIS & TORSO =====
const pelvis = new THREE.Group();
pelvis.position.set(0, 8.6, 0);
lizard.add(pelvis);

// Pinggul
addBox(pelvis, 4.2, 2.2, 3.0, scaleMain, 0, 0, 0);
addBox(pelvis, 3.6, 1.6, 2.4, scaleDark, 0, -0.7, 0);

// Cawat / Kain pinggang suku & ikat pinggang kulit
addBox(pelvis, 4.5, 0.65, 3.3, leatherDark, 0, 0.95, 0);
addBox(pelvis, 1.2, 0.85, 0.5, boneMat, 0, 0.95, 1.75); // gesper tulang
// Kain depan & belakang compang-camping
const loinFront = new THREE.Group();
loinFront.position.set(0, 0.7, 1.5);
pelvis.add(loinFront);
addBox(loinFront, 2.4, 2.6, 0.35, clothMat, 0, -1.4, 0);
addBox(loinFront, 1.1, 1.8, 0.32, clothMat, -0.5, -3.0, 0, 0.1, 0, 0.12);
addBox(loinFront, 0.9, 1.5, 0.32, clothMat,  0.6, -2.9, 0, -0.1, 0, -0.15);

const loinBack = new THREE.Group();
loinBack.position.set(0, 0.7, -1.5);
pelvis.add(loinBack);
addBox(loinBack, 2.6, 3.0, 0.35, leatherMat, 0, -1.5, 0);
addBox(loinBack, 1.2, 2.0, 0.3, clothMat, -0.4, -3.2, 0, 0.1, 0, 0.1);
addBox(loinBack, 1.0, 1.7, 0.3, clothMat,  0.5, -3.1, 0, -0.1, 0, -0.12);

// ===== UPPER BODY / CHEST =====
const torso = new THREE.Group();
torso.position.set(0, 1.0, 0);
pelvis.add(torso);

// Perut berotot (belly)
addBox(torso, 4.2, 2.4, 3.4, scaleMain, 0, 0.8, 0);
addBox(torso, 3.4, 2.2, 0.7, bellyMat, 0, 0.8, 1.75);
// Pelat perut (abs)
for (let i = 0; i < 3; i++) {
  addBox(torso, 2.6, 0.45, 0.5, scaleDark, 0, 0.0 + i * 0.75, 1.95);
}

// Dada lebar V-shape
addBox(torso, 5.4, 3.2, 3.8, scaleMain, 0, 3.3, 0.1);
addBox(torso, 4.6, 2.2, 1.2, scaleMid, 0, 3.6, 1.75);
addBox(torso, 3.2, 1.8, 0.6, bellyMat, 0, 3.2, 2.15);
// Punggung & otot belakang
addBox(torso, 4.8, 3.4, 1.2, scaleDark, 0, 3.2, -1.75);
// Garis perang merah di dada/bahu
addBox(torso, 0.55, 2.4, 0.3, warPaint, -1.6, 3.5, 2.22, 0, 0, 0.22);
addBox(torso, 0.55, 2.4, 0.3, warPaint,  1.6, 3.5, 2.22, 0, 0, -0.22);

// Duri tulang belakang (back spines)
for (let i = 0; i < 4; i++) {
  const h = 1.7 - i * 0.15;
  addBox(torso, 0.65, h, 0.95, crestMat, 0, 4.8 + h * 0.3, -1.2 - i * 0.7, -0.3, 0, 0);
  addBox(torso, 0.38, h * 0.6, 0.65, boneMat, 0, 5.1 + h * 0.4, -1.3 - i * 0.7, -0.45, 0, 0);
}

// Sabuk/pita kulit menyilang dada
addBox(torso, 0.75, 5.2, 4.1, leatherDark, 0, 3.2, 0, 0, 0, 0.58);
addBox(torso, 0.65, 3.0, 2.2, leatherMat, -2.1, 3.3, 1.2, 0, 0, 0.52);

// ===== NECK & REPTILE HEAD =====
const neck = new THREE.Group();
neck.position.set(0, 5.0, 0.5);
torso.add(neck);

addBox(neck, 2.4, 2.2, 2.4, scaleMain, 0, 0.8, 0.3, 0.08, 0, 0);
addBox(neck, 1.8, 1.8, 0.7, bellyMat, 0, 0.7, 1.45);

const head = new THREE.Group();
head.position.set(0, 2.2, 0.5);
neck.add(head);

// Tengkorak kepala kadal
addBox(head, 3.0, 2.4, 3.2, scaleMain, 0, 0.3, 0.6);
addBox(head, 2.6, 1.3, 2.6, scaleDark, 0, 1.2, 0.8, -0.12, 0, 0);

// Jengger/Mahkota kepala (crest)
for (let i = 0; i < 4; i++) {
  const h = 1.8 - i * 0.22;
  addBox(head, 0.55, h, 1.1, crestMat, 0, 2.0 + h * 0.25, 1.2 - i * 0.85, -0.35 - i * 0.08, 0, 0);
  addBox(head, 0.32, h * 0.6, 0.75, boneMat, 0, 2.25 + h * 0.35, 1.05 - i * 0.85, -0.5, 0, 0);
}
// Tanduk samping belakang rahang
for (const s of [-1, 1]) {
  addBox(head, 0.65, 1.9, 0.75, boneDark, s * 1.55, 0.9, -0.7, -0.65, 0, -s * 0.35);
  addBox(head, 0.45, 1.1, 0.55, boneMat, s * 1.75, 1.75, -1.15, -0.95, 0, -s * 0.45);
}

// Moncong atas memanjang
const snout = new THREE.Group();
snout.position.set(0, 0.1, 2.0);
head.add(snout);
addBox(snout, 2.3, 1.45, 2.6, scaleMain, 0, 0, 0.9);
addBox(snout, 1.9, 0.7, 2.2, scaleDark, 0, 0.75, 0.8, 0.12, 0, 0);
addBox(snout, 1.7, 0.65, 2.1, bellyMat, 0, -0.35, 1.1);
// Lubang hidung
addBox(snout, 0.35, 0.3, 0.35, scaleDark, -0.55, 0.45, 2.1);
addBox(snout, 0.35, 0.3, 0.35, scaleDark,  0.55, 0.45, 2.1);

// Mata reptil menyala + kelopak/alis keras
for (const s of [-1, 1]) {
  addBox(head, 0.65, 0.6, 0.65, eyeMat, s * 1.45, 0.75, 1.85);
  // Pupil celah vertikal
  addBox(head, 0.2, 0.52, 0.68, scaleDark, s * 1.45, 0.75, 1.88);
  // Alis keras menonjol
  addBox(head, 1.25, 0.55, 1.7, scaleDark, s * 1.25, 1.3, 1.65, 0.08, 0, -s * 0.25);
  // Sisik pipi/tulang pipi
  addBox(head, 0.85, 1.2, 1.6, scaleMid, s * 1.65, 0.0, 0.7, 0, 0, s * 0.15);
}

// Taring atas
for (const s of [-1, 1]) {
  addBox(head, 0.32, 1.05, 0.32, fangMat, s * 0.85, -0.85, 3.45, 0.08, 0, 0);
  addBox(head, 0.24, 0.65, 0.24, fangMat, s * 0.35, -0.75, 3.65);
  addBox(head, 0.22, 0.5, 0.22, fangMat, s * 1.2, -0.6, 3.0);
}

// Rahang bawah terartikulasi
const jaw = new THREE.Group();
jaw.position.set(0, -0.75, 1.7);
head.add(jaw);

addBox(jaw, 2.0, 0.85, 3.1, scaleMain, 0, -0.35, 1.2);
addBox(jaw, 1.65, 0.55, 2.7, bellyMat, 0, -0.42, 1.35);
// Taring bawah
for (const s of [-1, 1]) {
  addBox(jaw, 0.28, 0.85, 0.28, fangMat, s * 0.72, 0.2, 2.6);
  addBox(jaw, 0.22, 0.55, 0.22, fangMat, s * 0.32, 0.16, 2.75);
}

// Lidah bercabang menjulur
const tongue = new THREE.Group();
tongue.position.set(0, -0.1, 2.2);
jaw.add(tongue);
addBox(tongue, 0.42, 0.2, 2.6, tongueMat, 0, 0, 1.2);
addBox(tongue, 0.22, 0.16, 1.0, tongueMat, -0.28, 0, 2.75, 0, -0.35, 0);
addBox(tongue, 0.22, 0.16, 1.0, tongueMat,  0.28, 0, 2.75, 0,  0.35, 0);

// ===== ARMS & CLAWS =====
function buildArm(side) {
  const shoulder = new THREE.Group();

  // Bahu berotot + pelindung tulang
  addBox(shoulder, 2.0, 2.0, 2.2, scaleMain, 0, 0, 0);
  addBox(shoulder, 2.3, 1.1, 2.5, leatherDark, side * 0.2, 0.8, 0, 0, 0, side * -0.25);
  addBox(shoulder, 1.2, 1.6, 1.6, boneMat, side * 0.7, 1.3, 0, 0, 0, side * -0.5);
  addBox(shoulder, 0.65, 1.4, 0.65, boneDark, side * 1.15, 2.1, 0, 0, 0, side * -0.85);

  // Lengan atas
  addBox(shoulder, 1.45, 2.8, 1.5, scaleMain, side * 0.35, -1.5, 0, 0, 0, side * -0.12);
  addBox(shoulder, 1.6, 0.7, 1.65, leatherMat, side * 0.5, -2.2, 0); // ikat lengan

  const elbow = new THREE.Group();
  elbow.position.set(side * 0.55, -2.9, 0);
  shoulder.add(elbow);

  // Lengan bawah bersisik + gelang tulang
  addBox(elbow, 1.35, 2.7, 1.4, scaleMid, 0, -1.3, 0.1);
  addBox(elbow, 1.65, 0.75, 1.7, boneDark, 0, -1.7, 0.1);
  addBox(elbow, 0.35, 0.5, 1.75, boneMat, -0.4, -2.2, 0.1);
  addBox(elbow, 0.35, 0.5, 1.75, boneMat,  0.4, -2.2, 0.1);

  const hand = new THREE.Group();
  hand.position.set(0, -2.7, 0.1);
  elbow.add(hand);

  // Telapak tangan & 3 jari bercakar
  addBox(hand, 1.5, 0.9, 1.3, scaleMain, 0, -0.3, 0.2);
  for (let i = -1; i <= 1; i++) {
    addBox(hand, 0.42, 0.85, 0.65, scaleMid, i * 0.48, -0.65, 0.85);
    addBox(hand, 0.32, 0.7, 0.55, clawMat, i * 0.48, -1.15, 1.15, 0.55, 0, 0);
  }
  // Jempol
  addBox(hand, 0.42, 0.65, 0.6, scaleMid, side * 0.85, -0.35, 0.65, 0, side * 0.5, 0);
  addBox(hand, 0.3, 0.55, 0.5, clawMat, side * 1.05, -0.65, 1.0, 0.45, side * 0.5, 0);

  return { shoulder, elbow, hand };
}

const armL = buildArm(-1); armL.shoulder.position.set(-3.3, 4.3, 0.1); torso.add(armL.shoulder);
const armR = buildArm( 1); armR.shoulder.position.set( 3.3, 4.3, 0.1); torso.add(armR.shoulder);

// ===== PRIMITIVE SPEAR (Tombak Tulang) =====
const spear = new THREE.Group();
spear.position.set(0, -0.4, 0.4);
armR.hand.add(spear);

// Gagang kayu panjang
addBox(spear, 0.55, 11.5, 0.55, woodMat, 0, 1.6, 0);
// Ikat tali & bulu
addBox(spear, 0.72, 0.65, 0.72, leatherMat, 0, 0.6, 0);
addBox(spear, 0.75, 0.55, 0.75, clothMat, 0, 0.0, 0);
addBox(spear, 0.6, 1.1, 0.75, boneMat, 0, -0.9, 0, 0, 0, 0.25);
// Bilah tombak batu/tulang bergerigi
addBox(spear, 0.95, 2.4, 0.55, boneMat, 0, 7.8, 0);
addBox(spear, 0.62, 1.6, 0.65, boneDark, 0, 8.6, 0);
addBox(spear, 0.5, 1.2, 0.4, boneMat, 0, 9.9, 0, 0, 0, Math.PI/4);
// Gerigi samping
addBox(spear, 0.75, 0.5, 0.45, boneDark, -0.6, 7.5, 0, 0, 0, 0.45);
addBox(spear, 0.75, 0.5, 0.45, boneDark,  0.6, 8.1, 0, 0, 0, -0.45);
addBox(spear, 0.5, 1.2, 0.55, warPaint, 0, 7.2, 0); // olesan merah perang

// ===== LEGS (Digitigrade / Kekar) =====
function buildLeg(side) {
  const hip = new THREE.Group();

  // Paha besar kadal
  addBox(hip, 2.1, 3.4, 2.5, scaleMain, side * 0.15, -1.4, 0.1);
  addBox(hip, 1.8, 2.2, 1.6, scaleDark, side * 0.1, -1.2, -1.0);
  // Pelat pinggul
  addBox(hip, 1.6, 1.4, 1.8, leatherDark, side * 0.55, -0.5, 0.2, 0, 0, side * -0.2);

  const knee = new THREE.Group();
  knee.position.set(side * 0.15, -3.3, 0.1);
  hip.add(knee);

  // Lutut & betis bersisik
  addBox(knee, 1.55, 1.0, 1.7, scaleDark, 0, 0, 0.1);
  addBox(knee, 1.6, 2.9, 1.75, scaleMain, 0, -1.55, -0.15, 0.22, 0, 0);
  addBox(knee, 1.35, 2.4, 0.65, bellyMat, 0, -1.5, 0.72, 0.18, 0, 0);

  const foot = new THREE.Group();
  foot.position.set(0, -3.1, 0.35);
  knee.add(foot);

  // Telapak kaki reptil lebar
  addBox(foot, 1.95, 0.85, 2.4, scaleMain, 0, -0.35, 0.45);
  addBox(foot, 1.65, 0.55, 1.5, bellyMat, 0, -0.45, 0.8);
  // 3 jari kaki depan bercakar
  for (let i = -1; i <= 1; i++) {
    addBox(foot, 0.55, 0.65, 1.35, scaleMid, i * 0.62, -0.45, 1.55, 0, i * 0.15, 0);
    addBox(foot, 0.4, 0.55, 1.05, clawMat, i * 0.68, -0.55, 2.35, 0.35, i * 0.15, 0);
  }
  // Cakar belakang (spur)
  addBox(foot, 0.5, 0.55, 0.95, clawMat, 0, -0.45, -0.85, -0.5, 0, 0);

  return { hip, knee, foot };
}

const legL = buildLeg(-1); legL.hip.position.set(-1.45, -0.9, 0); pelvis.add(legL.hip);
const legR = buildLeg( 1); legR.hip.position.set( 1.45, -0.9, 0); pelvis.add(legR.hip);

// ===== LONG MUSCULAR TAIL (7 Segmen) =====
const tailRoot = new THREE.Group();
tailRoot.position.set(0, 0.1, -1.5);
pelvis.add(tailRoot);

const tailParts = [];
let tailCur = tailRoot;
let tailSize = 2.3;

for (let i = 0; i < 7; i++) {
  const seg = new THREE.Group();
  if (i > 0) {
    seg.position.set(0, 0, -tailSize * 1.18);
    seg.rotation.x = -0.08;
  }
  tailCur.add(seg);

  addBox(seg, tailSize * 0.95, tailSize * 0.85, tailSize * 1.3, i % 2 === 0 ? scaleMain : scaleMid, 0, 0, -tailSize * 0.45);
  addBox(seg, tailSize * 0.68, tailSize * 0.35, tailSize * 1.2, bellyMat, 0, -tailSize * 0.48, -tailSize * 0.45);

  // Duri ekor
  const spH = tailSize * 0.85;
  addBox(seg, 0.55, spH, 0.85, crestMat, 0, tailSize * 0.58 + spH * 0.28, -tailSize * 0.45, -0.22, 0, 0);
  addBox(seg, 0.35, spH * 0.6, 0.55, boneMat, 0, tailSize * 0.78 + spH * 0.42, -tailSize * 0.48, -0.4, 0, 0);

  if (i === 6) {
    addBox(seg, 0.85, 0.75, 1.8, scaleDark, 0, 0, -tailSize * 1.05, 0.1, 0, 0);
    addBox(seg, 0.45, 0.45, 1.2, boneDark, 0, 0.15, -tailSize * 1.55, 0.35, 0, 0);
  }

  tailParts.push({ seg, baseX: seg.rotation.x });
  tailCur = seg;
  tailSize *= 0.8;
}
    function gerak(t, o) {
      o = o || {}; var j = o.jalan || 0, a = o.ancang || 0, p = o.pukul || 0, w = t * 2.8, L = Math.sin(w) * j;
      pelvis.position.y = 8.6 + Math.abs(Math.cos(w)) * 0.55 * j + Math.sin(t * 1.7) * 0.12;
      torso.rotation.x = 0.14 + 0.2 * j + 0.4 * p - 0.15 * a; torso.rotation.y = -0.5 * a + 0.35 * p;
      neck.rotation.x = -0.1 - 0.15 * j; head.rotation.x = 0.08 + Math.sin(t * 1.3) * 0.05; head.rotation.y = Math.sin(t * 0.7) * 0.15 * (1 - j);
      legL.hip.rotation.x = 0.12 - L * 0.65; legR.hip.rotation.x = 0.12 + L * 0.65;
      legL.knee.rotation.x = -0.24 + Math.max(0, Math.sin(w)) * 0.7 * j; legR.knee.rotation.x = -0.24 + Math.max(0, -Math.sin(w)) * 0.7 * j;
      legL.foot.rotation.x = legR.foot.rotation.x = 0.14;
      armL.shoulder.rotation.set(0.15 + L * 0.5 - 0.4 * a, 0, -0.18); armL.elbow.rotation.x = -0.45 - 0.3 * a;
      armR.shoulder.rotation.set(0.12 - L * 0.35 + 0.8 * a - 1.35 * p, 0, 0.22); armR.elbow.rotation.x = -0.55 - 0.8 * a + 0.45 * p;
      tailParts.forEach(function (q, i) { q.seg.rotation.y = Math.sin(t * 2 - i * 0.55) * (0.1 + 0.08 * j); });
    }
    padatkan(lizard, 'lizard');
    return { akar: lizard, gerak: gerak };
  }
  function modelDullahan() {
const horseDark   = bahanVox({ color: 0x1d222b, roughness: 0.85 });
const horseMid    = bahanVox({ color: 0x2b323f, roughness: 0.8 });
const armorMain   = bahanVox({ color: 0x6e819b, roughness: 0.45, metalness: 0.55 });
const armorLight  = bahanVox({ color: 0x93aac7, roughness: 0.38, metalness: 0.6 });
const armorDark   = bahanVox({ color: 0x2f3948, roughness: 0.55, metalness: 0.65 });
const armorTrim   = bahanVox({ color: 0x1c222d, roughness: 0.6, metalness: 0.5 });
const leatherMat  = bahanVox({ color: 0x6b3e26, roughness: 0.88 });
const leatherDark = bahanVox({ color: 0x452616, roughness: 0.9 });
const boneMat     = bahanVox({ color: 0xe8e3d3, roughness: 0.7 });
const capeMat     = bahanVox({ color: 0x141922, roughness: 0.95 });
const hiltMat     = bahanVox({ color: 0x2a2421, roughness: 0.7, metalness: 0.3 });

// Cyan / Blue Flame Materials
const flameCore   = bahanVox({ color: 0xb8f4ff, emissive: 0x38d6ff, emissiveIntensity: 3.2, roughness: 0.2 });
const flameMid    = bahanVox({ color: 0x35c9ff, emissive: 0x0d8cff, emissiveIntensity: 2.4, roughness: 0.3 });
const flameOuter  = bahanVox({ color: 0x1466cc, emissive: 0x073d99, emissiveIntensity: 1.5, roughness: 0.4 });
const eyeGlowMat  = bahanVox({ color: 0xc4f8ff, emissive: 0x2ad4ff, emissiveIntensity: 4.0 });

function addBox(parent, w, h, d, mat, x=0, y=0, z=0, rx=0, ry=0, rz=0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

// ===== ROOT =====
const unit = new THREE.Group();

// ===== HORSE BODY =====
const horse = new THREE.Group();
unit.add(horse);

const hTorso = new THREE.Group();
hTorso.position.set(0, 9.6, 0);
horse.add(hTorso);

// Inti badan kuda
addBox(hTorso, 5.0, 5.0, 11.5, horseDark, 0, 0, 0);
addBox(hTorso, 5.4, 4.2, 7.5, horseMid, 0, 0.5, 0.5);
// Pinggul & punggung
addBox(hTorso, 4.8, 4.4, 4.2, horseDark, 0, 0.2, -4.2);

// --- Zirah Dada Berlapis (V-Chevron Armor) ---
const chestArmor = new THREE.Group();
chestArmor.position.set(0, -0.5, 5.2);
hTorso.add(chestArmor);
addBox(chestArmor, 5.6, 2.2, 1.6, armorMain, 0, 1.2, 0.2, 0.1, 0, 0);
addBox(chestArmor, 5.0, 2.0, 1.5, armorLight, 0, -0.3, 0.5, 0.15, 0, 0);
addBox(chestArmor, 4.2, 1.8, 1.4, armorMain, 0, -1.7, 0.8, 0.15, 0, 0);
// Pelat tengah runcing ke bawah
addBox(chestArmor, 2.2, 2.4, 1.2, armorDark, 0, -2.5, 1.1, 0.2, 0, Math.PI/4);
// Trim gelap
addBox(chestArmor, 5.8, 0.45, 1.7, armorTrim, 0, 2.25, 0.1);
addBox(chestArmor, 5.2, 0.4, 1.6, armorTrim, 0, 0.5, 0.4);

// --- Pelana Kulit Cokelat & 3 Tengkorak ---
const saddle = new THREE.Group();
saddle.position.set(0, 2.6, -0.5);
hTorso.add(saddle);
addBox(saddle, 4.8, 1.0, 5.2, leatherMat, 0, 0, 0);
addBox(saddle, 2.0, 1.6, 4.6, leatherDark, 0, 0.6, 0);
// Tas pelana samping kanan & kiri
addBox(saddle, 1.4, 2.6, 3.4, leatherMat, 2.9, -0.4, -0.5);
addBox(saddle, 1.4, 2.2, 2.8, leatherDark, -2.8, -0.3, -0.5);

// 3 Tengkorak di sisi kanan pelana
function buildSkull(parent, x, y, z, s=0.65) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  addBox(g, 1.2*s, 1.1*s, 1.1*s, boneMat, 0, 0, 0);
  addBox(g, 0.9*s, 0.5*s, 0.9*s, boneMat, 0, -0.7*s, 0.1*s);
  // Rongga mata gelap
  addBox(g, 0.3*s, 0.32*s, 0.2*s, armorTrim, -0.28*s, 0.05*s, 0.52*s);
  addBox(g, 0.3*s, 0.32*s, 0.2*s, armorTrim,  0.28*s, 0.05*s, 0.52*s);
  return g;
}
buildSkull(saddle, 3.25, 0.9, -1.8, 0.7);
buildSkull(saddle, 3.1, -0.4, 0.2, 0.65);
buildSkull(saddle, 2.95, 0.5, 1.4, 0.6);

// ===== HORSE NECK & HEAD =====
const hNeck = new THREE.Group();
hNeck.position.set(0, 2.2, 4.6);
hTorso.add(hNeck);

addBox(hNeck, 3.2, 5.2, 3.4, horseDark, 0, 2.0, 1.0, -0.25, 0, 0);
// Zirah leher
addBox(hNeck, 3.6, 1.6, 3.8, armorMain, 0, 2.8, 1.2, -0.25, 0, 0);

const hHead = new THREE.Group();
hHead.position.set(0, 4.4, 2.2);
hNeck.add(hHead);

// Tengkorak kepala kuda
addBox(hHead, 2.6, 3.0, 3.2, horseDark, 0, 0, 0.6, 0.2, 0, 0);
addBox(hHead, 2.1, 2.6, 2.6, horseDark, 0, -0.7, 2.6, 0.42, 0, 0);
// Telinga kuda
addBox(hHead, 0.7, 1.8, 0.7, horseDark, -1.0, 2.0, -0.4, -0.2, 0, 0.15);
addBox(hHead, 0.7, 1.8, 0.7, horseDark,  1.0, 2.0, -0.4, -0.2, 0, -0.15);

// --- Chamfron (Topeng Zirah Kepala Kuda) ---
addBox(hHead, 2.5, 1.6, 2.4, armorMain, 0, 0.45, 1.6, 0.22, 0, 0);
addBox(hHead, 1.8, 1.5, 2.3, armorLight, 0, -0.45, 3.1, 0.42, 0, 0);
// Pelat hidung runcing
addBox(hHead, 1.4, 1.1, 1.5, armorMain, 0, -1.1, 4.1, 0.48, 0, 0);
addBox(hHead, 0.6, 2.8, 0.6, armorDark, 0, 0.6, 1.7, 0.22, 0, 0);
// Mata kuda menyala biru
addBox(hHead, 0.35, 0.6, 0.8, eyeGlowMat, -1.32, 0.3, 1.6, 0, 0, 0);
addBox(hHead, 0.35, 0.6, 0.8, eyeGlowMat,  1.32, 0.3, 1.6, 0, 0, 0);
// Tali kekang
addBox(hHead, 2.7, 0.3, 0.4, leatherDark, 0, -0.3, 2.2, 0.3, 0, 0);

// ===== HORSE LEGS =====
function buildHorseLeg(isFront) {
  const hip = new THREE.Group();

  // Paha atas gelap
  addBox(hip, 1.9, 3.8, 2.2, horseDark, 0, -1.7, 0);
  addBox(hip, 1.7, 2.4, 2.0, horseMid, 0, -2.6, 0);

  const knee = new THREE.Group();
  knee.position.set(0, -3.8, 0);
  hip.add(knee);

  // Pelat lutut berlian (kite shield)
  addBox(knee, 1.3, 1.3, 0.6, armorMain, 0, 0, isFront ? 0.9 : -0.9, 0, 0, Math.PI/4);
  addBox(knee, 0.8, 0.8, 0.7, armorLight, 0, 0, isFront ? 1.05 : -1.05, 0, 0, Math.PI/4);

  // Betis berzirah
  addBox(knee, 1.5, 2.8, 1.7, horseDark, 0, -1.4, 0);
  addBox(knee, 1.7, 2.2, 1.9, armorMain, 0, -1.5, 0);
  addBox(knee, 1.4, 1.2, 1.6, armorLight, 0, -2.1, isFront ? 0.2 : -0.2);

  const hoof = new THREE.Group();
  hoof.position.set(0, -3.2, 0);
  knee.add(hoof);

  // Kuku gelap
  addBox(hoof, 1.85, 1.0, 2.1, horseDark, 0, -0.35, 0.1);
  addBox(hoof, 1.65, 0.6, 1.8, armorTrim, 0, -0.75, 0.15);

  return { hip, knee, hoof };
}

const hLegFL = buildHorseLeg(true);  hLegFL.hip.position.set(-2.1, -1.6, 3.6);  hTorso.add(hLegFL.hip);
const hLegFR = buildHorseLeg(true);  hLegFR.hip.position.set( 2.1, -1.6, 3.6);  hTorso.add(hLegFR.hip);
const hLegBL = buildHorseLeg(false); hLegBL.hip.position.set(-2.0, -1.5, -3.8); hTorso.add(hLegBL.hip);
const hLegBR = buildHorseLeg(false); hLegBR.hip.position.set( 2.0, -1.5, -3.8); hTorso.add(hLegBR.hip);

// ===== RIDER (DEATH KNIGHT) =====
const rider = new THREE.Group();
rider.position.set(0, 3.0, -0.4);
hTorso.add(rider);

// Pinggul & Torso zirah
const rTorso = new THREE.Group();
rider.add(rTorso);

addBox(rTorso, 3.6, 2.2, 2.6, armorDark, 0, 0.8, 0);
addBox(rTorso, 4.0, 3.8, 3.0, armorMain, 0, 3.0, -0.2, -0.15, 0, 0);
addBox(rTorso, 3.4, 2.0, 2.6, armorLight, 0, 3.8, 0.2, -0.2, 0, 0);
addBox(rTorso, 4.4, 0.5, 3.2, armorTrim, 0, 1.7, -0.1);

// ===== HEAD / HORNED HELM (dengan api biru) =====
const rHead = new THREE.Group();
rHead.position.set(0.2, 5.6, 0.5);
rTorso.add(rHead);

// Helm baja gelap
addBox(rHead, 2.5, 2.4, 2.6, armorDark, 0, 0.2, 0);
addBox(rHead, 2.2, 2.2, 0.8, armorMain, 0, 0.1, 1.1);
// Celah visor & mata biru
addBox(rHead, 1.8, 0.45, 0.3, armorTrim, 0, 0.35, 1.45);
addBox(rHead, 0.45, 0.35, 0.2, eyeGlowMat, -0.55, 0.35, 1.52);
addBox(rHead, 0.45, 0.35, 0.2, eyeGlowMat,  0.55, 0.35, 1.52);
// Pelindung dagu runcing
addBox(rHead, 1.1, 1.2, 0.7, armorMain, 0, -0.9, 1.15, 0.25, 0, Math.PI/4);

// Tanduk melengkung kiri & kanan helm
for (const s of [-1, 1]) {
  const horn = new THREE.Group();
  horn.position.set(s * 1.1, 1.3, 0.1);
  rHead.add(horn);
  addBox(horn, 0.65, 1.5, 0.65, armorTrim, s * 0.3, 0.5, 0, 0, 0, -s * 0.4);
  addBox(horn, 0.55, 1.4, 0.55, armorTrim, s * 0.8, 1.5, 0, 0, 0, -s * 0.2);
  addBox(horn, 0.42, 1.3, 0.42, armorDark, s * 0.75, 2.5, 0, 0, 0, s * 0.45);
  addBox(horn, 0.3, 1.0, 0.3, armorTrim, s * 0.2, 3.1, 0, 0, 0, s * 0.85);
}

// ===== PAULDRON BESAR + API BIRU =====
const pauldronR = new THREE.Group();
pauldronR.position.set(2.4, 4.2, 0.2);
rTorso.add(pauldronR);
addBox(pauldronR, 2.2, 1.5, 2.8, armorMain, 0.4, 0.2, 0, 0, 0, -0.2);
addBox(pauldronR, 1.8, 1.1, 2.4, armorLight, 0.6, 0.9, 0, 0, 0, -0.35);
// Sirip pauldron
addBox(pauldronR, 0.5, 1.6, 1.2, armorLight, 1.3, 0.6, -0.5, 0.2, 0, -0.5);
addBox(pauldronR, 0.4, 1.2, 0.9, armorMain, 1.2, 0.4, 0.5, -0.2, 0, -0.4);

// ===== ARMS & GREATSWORD =====
const armR = new THREE.Group();
armR.position.set(2.5, 2.8, 0.4);
rTorso.add(armR);
addBox(armR, 1.3, 2.4, 1.3, armorDark, 0.2, -1.0, 0.2, -0.4, 0, 0);
addBox(armR, 1.2, 2.0, 1.2, armorMain, 0.4, -2.5, 1.1, -0.85, 0, 0);

// Tangan kiri memegang kekang
const armL = new THREE.Group();
armL.position.set(-2.2, 2.8, 0.4);
rTorso.add(armL);
addBox(armL, 1.3, 2.2, 1.3, armorDark, -0.1, -1.0, 0.3, -0.5, 0, 0.1);
addBox(armL, 1.1, 1.8, 1.1, armorMain, 0.1, -2.1, 1.3, -0.9, 0, 0.15);

// Pedang Besar (Greatsword) di tangan kanan
const sword = new THREE.Group();
sword.position.set(0.6, -3.1, 1.8);
armR.add(sword);

// Gagang & pangkal
addBox(sword, 0.65, 2.2, 0.65, hiltMat, 0, 0.3, 0);
addBox(sword, 2.6, 0.55, 0.85, armorDark, 0, -1.0, 0);
addBox(sword, 1.8, 0.35, 0.95, armorLight, 0, -1.0, 0);

// Bilah pedang panjang berlapis
const bladeGroup = new THREE.Group();
bladeGroup.position.set(0, -1.2, 0);
sword.add(bladeGroup);
addBox(bladeGroup, 1.9, 8.2, 0.55, armorMain, 0, -4.1, 0);
addBox(bladeGroup, 1.25, 8.0, 0.7, armorLight, 0, -4.1, 0);
addBox(bladeGroup, 0.45, 8.2, 0.82, armorDark, 0, -4.1, 0);
// Ujung runcing
addBox(bladeGroup, 1.4, 1.4, 0.55, armorMain, 0, -8.6, 0, 0, 0, Math.PI/4);
addBox(bladeGroup, 0.9, 1.0, 0.7, armorLight, 0, -8.8, 0, 0, 0, Math.PI/4);

// ===== CAPE COMPANG-CAMPING =====
const capeRoot = new THREE.Group();
capeRoot.position.set(-0.4, 3.2, -1.8);
rTorso.add(capeRoot);
const capeParts = [];
let capeCur = capeRoot;
for (let i = 0; i < 5; i++) {
  const seg = new THREE.Group();
  if (i > 0) {
    seg.position.set(0, -1.5, -0.5);
    seg.rotation.x = 0.18;
  }
  capeCur.add(seg);
  const w = 2.8 + i * 0.35;
  addBox(seg, w, 1.9, 0.35, capeMat, 0, -0.6, 0);
  // Robekan compang-camping
  addBox(seg, w * 0.45, 1.2, 0.32, capeMat, -w * 0.3, -1.6, 0, 0, 0, 0.15);
  addBox(seg, w * 0.35, 1.0, 0.32, capeMat, w * 0.3, -1.5, 0, 0, 0, -0.15);
  capeParts.push(seg);
  capeCur = seg;
}

// ===== BLUE FLAME PLUME CHAINS =====
const flames = [];

function createFlamePlume(parent, opts) {
  const {
    x=0, y=0, z=0,
    rx=0, ry=0, rz=0,
    segments=4,
    baseSize=1.1,
    taper=0.72,
    curveX=-0.15,
    curveZ=0,
    waveAmp=0.18,
    waveSpeed=4.5,
    phase=0
  } = opts;

  const root = new THREE.Group();
  root.position.set(x, y, z);
  root.rotation.set(rx, ry, rz);
  parent.add(root);

  let cur = root;
  const parts = [];
  let size = baseSize;

  for (let i = 0; i < segments; i++) {
    const seg = new THREE.Group();
    if (i > 0) {
      seg.position.set(0, size * 0.75, 0);
      seg.rotation.x = curveX;
      seg.rotation.z = curveZ * 0.4;
    }
    cur.add(seg);

    const mat = (i === 0) ? flameCore : (i === 1 ? flameMid : flameOuter);
    addBox(seg, size, size * 0.9, size, mat, 0, size * 0.45, 0);
    if (i === 0) {
      // Inti lebih terang
      addBox(seg, size * 0.5, size * 0.7, size * 0.5, flameCore, 0, size * 0.35, 0);
    }

    parts.push({ seg, baseX: seg.rotation.x, baseZ: seg.rotation.z });
    cur = seg;
    size *= taper;
  }

  // Percikan api lepas di ujung
  const tip = new THREE.Group();
  tip.position.set(0, size * 1.1, 0);
  cur.add(tip);
  addBox(tip, size * 0.45, size * 0.45, size * 0.45, flameCore, 0, 0, 0, 0, 0, Math.PI/4);

  flames.push({ root, parts, tip, waveAmp, waveSpeed, phase, baseRX: rx, baseRY: ry, baseRZ: rz });
  return root;
}

// Api pada 4 kuku kuda
createFlamePlume(hLegFL.hoof, { x:0, y:-0.5, z:0.6, rx:0.8, segments:3, baseSize:0.85, waveSpeed:5.0, phase:0.2 });
createFlamePlume(hLegFR.hoof, { x:0, y:-0.5, z:0.6, rx:0.8, segments:3, baseSize:0.85, waveSpeed:5.4, phase:1.4 });
createFlamePlume(hLegBL.hoof, { x:0, y:-0.5, z:0.6, rx:0.8, segments:3, baseSize:0.85, waveSpeed:4.8, phase:2.6 });
createFlamePlume(hLegBR.hoof, { x:0, y:-0.5, z:0.6, rx:0.8, segments:3, baseSize:0.85, waveSpeed:5.2, phase:3.8 });
// Api di betis belakang & depan
createFlamePlume(hLegBL.knee, { x:-0.9, y:-0.5, z:0.2, rx:0, rz:0.8, segments:3, baseSize:0.65, waveSpeed:4.0, phase:1.0 });
createFlamePlume(hLegBR.knee, { x:0.9, y:-0.5, z:0.2, rx:0, rz:-0.8, segments:3, baseSize:0.65, waveSpeed:4.2, phase:2.2 });

// Api besar di bahu kanan ksatria (sesuai gambar)
createFlamePlume(pauldronR, { x:0.5, y:1.3, z:0, rx:-0.15, rz:-0.2, segments:5, baseSize:1.45, taper:0.78, waveSpeed:4.8, phase:0.7 });

// Api di leher/helm ksatria
createFlamePlume(rHead, { x:0, y:1.1, z:-0.8, rx:-0.3, segments:4, baseSize:1.15, taper:0.72, waveSpeed:5.6, phase:1.9 });

// Api di sepanjang bilah pedang
createFlamePlume(bladeGroup, { x:-0.95, y:-0.5, z:0, rx:0, rz:0.35, segments:5, baseSize:0.8, taper:0.78, waveSpeed:6.2, phase:0.4 });
createFlamePlume(bladeGroup, { x:0.95, y:-4.2, z:0, rx:0, rz:-0.3, segments:4, baseSize:0.75, taper:0.75, waveSpeed:5.8, phase:2.5 });

// Api ekor kuda
createFlamePlume(hTorso, { x:0, y:1.5, z:-6.0, rx:-0.6, segments:4, baseSize:1.0, waveSpeed:4.5, phase:3.1 });

// ===== FLOATING SPECTRAL HELM & EMBERS (Ciri khas gambar) =====
const spectralHelm = new THREE.Group();
spectralHelm.position.set(-7.5, 20.5, 2.5);
unit.add(spectralHelm);

addBox(spectralHelm, 2.6, 2.4, 2.6, armorDark, 0, 0, 0);
addBox(spectralHelm, 2.2, 2.4, 2.2, armorMain, 0, -1.8, 0);
for (const s of [-1, 1]) {
  addBox(spectralHelm, 0.65, 1.6, 0.65, armorTrim, s * 1.3, 1.3, 0, 0, 0, -s * 0.35);
  addBox(spectralHelm, 0.5, 1.5, 0.5, armorDark, s * 1.65, 2.6, 0, 0, 0, s * 0.45);
}
createFlamePlume(spectralHelm, { x:0, y:-2.8, z:0, rx:Math.PI, segments:5, baseSize:1.15, waveSpeed:5.2, phase:0.9 });

    sword.rotation.set(0.25, -0.15, -1.15);
    function gerak(t, o) {
      o = o || {}; var j = o.jalan || 0, a = o.ancang || 0, p = o.pukul || 0, w = t * 2.6, L = Math.sin(w) * j;
      hTorso.position.y = 9.6 + Math.abs(Math.sin(w)) * 0.5 * j + Math.sin(t * 1.5) * 0.08; hTorso.rotation.x = Math.sin(w * 2) * 0.03 * j - 0.18 * a + 0.08 * p;
      hNeck.rotation.x = -0.25 + Math.sin(w * 2) * 0.1 * j + Math.sin(t * 1.2) * 0.04; hHead.rotation.x = 0.15;
      hLegFL.hip.rotation.x = 0.05 + L * 0.55 - 0.7 * a; hLegFR.hip.rotation.x = 0.05 - L * 0.55 - 0.9 * a;
      hLegBL.hip.rotation.x = -0.08 - L * 0.55; hLegBR.hip.rotation.x = -0.08 + L * 0.55;
      hLegFL.knee.rotation.x = Math.max(0, -L) * 0.6 + 0.9 * a; hLegFR.knee.rotation.x = Math.max(0, L) * 0.6 + 1.1 * a;
      hLegBL.knee.rotation.x = 0.12 + Math.max(0, L) * 0.5; hLegBR.knee.rotation.x = 0.12 + Math.max(0, -L) * 0.5;
      rTorso.rotation.y = -0.3 * a + 0.4 * p; rHead.rotation.y = Math.sin(t * 0.8) * 0.2;
      armR.rotation.x = -2.2 * a + 0.9 * p; sword.rotation.z = -1.15 + 0.9 * a + 0.5 * p;
      capeParts.forEach(function (g, i) { if (i) g.rotation.x = 0.18 + 0.12 * j + Math.sin(t * 2.4 - i * 0.8) * 0.1; });
      flames.forEach(function (f) { f.parts.forEach(function (q, i) { q.seg.rotation.x = q.baseX + Math.sin(t * f.waveSpeed - i * 0.7 + f.phase) * 0.16; q.seg.rotation.z = q.baseZ + Math.cos(t * f.waveSpeed * 0.8 - i * 0.6 + f.phase) * 0.14; }); });
      spectralHelm.position.y = 20.5 + Math.sin(t * 1.6) * 0.6; spectralHelm.rotation.y = Math.sin(t * 0.6) * 0.4;
    }
    padatkan(unit, 'dullahan');
    return { akar: unit, gerak: gerak };
  }
  function modelPhoenix() {
const featherCrimson = bahanVox({ color: 0x9e1c18, roughness: 0.72 });
const featherRed     = bahanVox({ color: 0xc92e16, roughness: 0.68 });
const featherOrange  = bahanVox({ color: 0xeb6414, roughness: 0.62 });
const featherGold    = bahanVox({ color: 0xffb528, roughness: 0.55 });
const featherCream   = bahanVox({ color: 0xffe58a, roughness: 0.5 });
const beakGold       = bahanVox({ color: 0xe6a628, roughness: 0.35, metalness: 0.45 });
const beakDark       = bahanVox({ color: 0x2a1c16, roughness: 0.45, metalness: 0.35 });
const talonMat       = bahanVox({ color: 0x2b201c, roughness: 0.4, metalness: 0.4 });
const clawGold       = bahanVox({ color: 0xd99722, roughness: 0.3, metalness: 0.5 });

const flameCore  = bahanVox({ color: 0xfff7c2, emissive: 0xffcc22, emissiveIntensity: 3.8, roughness: 0.2 });
const flameMid   = bahanVox({ color: 0xff9226, emissive: 0xff5500, emissiveIntensity: 2.8, roughness: 0.3 });
const flameOuter = bahanVox({ color: 0xd6280c, emissive: 0x991800, emissiveIntensity: 1.8, roughness: 0.4 });
const eyeMat     = bahanVox({ color: 0xfff7cc, emissive: 0xffaa00, emissiveIntensity: 4.5 });

const ashMat     = bahanVox({ color: 0x262220, roughness: 0.95 });
const emberMat   = bahanVox({ color: 0xffcc44, emissive: 0xff6600, emissiveIntensity: 3.5 });
const pillarMat  = bahanVox({ color: 0xffaa22, emissive: 0xff5500, emissiveIntensity: 3.2, transparent:true, opacity:0.72 });
const ringMat    = bahanVox({ color: 0xffe066, emissive: 0xff8800, emissiveIntensity: 3.5, transparent:true, opacity:0.85 });

function addBox(parent, w, h, d, mat, x=0, y=0, z=0, rx=0, ry=0, rz=0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

// ===== ROOTS =====
const phoenix = new THREE.Group();

// Rig contains all bird parts (so Rebirth can scale toward ground origin)
const rig = new THREE.Group();
phoenix.add(rig);

// ===== TORSO / BODY =====
const torso = new THREE.Group();
torso.position.set(0, 9.2, 0);
rig.add(torso);

// Inti badan burung
addBox(torso, 4.2, 4.2, 7.4, featherRed, 0, 0, 0);
addBox(torso, 4.6, 2.8, 5.2, featherCrimson, 0, 0.9, -0.4);
// Dada berlapis emas & krem
addBox(torso, 4.0, 3.6, 2.2, featherOrange, 0, 0.2, 3.1);
addBox(torso, 3.2, 2.8, 1.6, featherGold, 0, 0.1, 4.1);
addBox(torso, 2.2, 2.0, 1.2, featherCream, 0, -0.1, 4.8);
// Perut bawah
addBox(torso, 3.4, 1.4, 5.8, featherCrimson, 0, -2.0, 0.3);

// Bahu berlapis bulu api
for (const s of [-1, 1]) {
  addBox(torso, 1.8, 2.2, 3.6, featherOrange, s * 2.4, 1.2, 1.0, 0, 0, s * -0.2);
  addBox(torso, 1.4, 1.8, 2.8, featherGold, s * 2.8, 1.6, 0.6, 0, 0, s * -0.3);
}

// ===== NECK & HEAD =====
const neck = new THREE.Group();
neck.position.set(0, 2.0, 3.6);
torso.add(neck);

addBox(neck, 2.4, 4.2, 2.6, featherRed, 0, 1.2, 0.9, -0.45, 0, 0);
addBox(neck, 2.0, 3.2, 2.2, featherOrange, 0, 1.3, 1.5, -0.42, 0, 0);
addBox(neck, 1.5, 2.0, 1.5, featherGold, 0, 1.7, 2.1, -0.4, 0, 0);

const head = new THREE.Group();
head.position.set(0, 2.7, 2.4);
neck.add(head);

// Tengkorak kepala elang/firebird
addBox(head, 2.6, 2.4, 2.8, featherOrange, 0, 0.2, 0.8);
addBox(head, 2.2, 1.6, 2.2, featherGold, 0, 0.8, 1.1, -0.12, 0, 0);
addBox(head, 1.6, 1.4, 1.5, featherCream, 0, 0.1, 1.9);

// Paruh bengkok emas & ujung gelap
const beakUpper = new THREE.Group();
beakUpper.position.set(0, 0.1, 2.4);
head.add(beakUpper);
addBox(beakUpper, 1.2, 1.0, 1.8, beakGold, 0, 0.1, 0.6);
addBox(beakUpper, 0.85, 0.8, 1.0, beakGold, 0, -0.35, 1.45, 0.55, 0, 0);
addBox(beakUpper, 0.62, 0.65, 0.65, beakDark, 0, -0.85, 1.85, 0.85, 0, 0);

const beakLower = new THREE.Group();
beakLower.position.set(0, -0.55, 2.2);
head.add(beakLower);
addBox(beakLower, 0.95, 0.55, 1.5, beakGold, 0, -0.15, 0.6, 0.1, 0, 0);
addBox(beakLower, 0.65, 0.4, 0.8, beakDark, 0, -0.35, 1.3, 0.25, 0, 0);

// Mata menyala + garis alis tajam
for (const s of [-1, 1]) {
  addBox(head, 0.6, 0.55, 0.5, eyeMat, s * 1.05, 0.45, 1.95);
  addBox(head, 1.1, 0.35, 1.4, featherCrimson, s * 1.05, 0.95, 1.6, 0.15, 0, -s * 0.28);
  // Pipi runcing bulu
  addBox(head, 0.9, 1.2, 1.2, featherOrange, s * 1.5, -0.15, 0.8, 0, 0, -s * 0.35);
}

// ===== CREST (JAMBUL API) =====
const crestRoot = new THREE.Group();
crestRoot.position.set(0, 1.3, 0.2);
head.add(crestRoot);

const plumeGroups = [];
function createFlamePlume(parent, opts) {
  const {
    x=0, y=0, z=0,
    rx=0, ry=0, rz=0,
    segments=4,
    baseSize=1.2,
    taper=0.76,
    curveX=-0.2,
    curveZ=0,
    waveAmp=0.18,
    waveSpeed=4.5,
    phase=0
  } = opts;

  const root = new THREE.Group();
  root.position.set(x, y, z);
  root.rotation.set(rx, ry, rz);
  parent.add(root);

  let cur = root;
  const parts = [];
  let size = baseSize;

  for (let i = 0; i < segments; i++) {
    const seg = new THREE.Group();
    if (i > 0) {
      seg.position.set(0, size * 0.55, -size * 0.5);
      seg.rotation.x = curveX;
      seg.rotation.z = curveZ * 0.4;
    }
    cur.add(seg);

    const mat = (i === 0) ? flameCore : (i === 1 ? flameMid : flameOuter);
    addBox(seg, size * 0.85, size * 0.8, size * 1.3, mat, 0, 0, -size * 0.45);
    if (i === 0) {
      addBox(seg, size * 0.45, size * 0.45, size * 0.9, flameCore, 0, size * 0.35, -size * 0.3);
    }
    parts.push({ seg, baseX: seg.rotation.x, baseZ: seg.rotation.z });
    cur = seg;
    size *= taper;
  }
  const tip = new THREE.Group();
  tip.position.set(0, size * 0.2, -size * 0.85);
  cur.add(tip);
  addBox(tip, size * 0.55, size * 0.55, size * 0.55, flameCore, 0, 0, 0, 0, 0, Math.PI/4);

  plumeGroups.push({ root, parts, tip, waveAmp, waveSpeed, phase, baseRX: rx, baseRY: ry, baseRZ: rz });
  return root;
}

// 5 bulu jambul melengkung ke belakang
createFlamePlume(crestRoot, { x:0, y:0, z:0, rx:-0.45, rz:0, segments:4, baseSize:1.15, waveSpeed:5.2, phase:0.2 });
createFlamePlume(crestRoot, { x:-0.7, y:-0.1, z:0, rx:-0.55, ry:0.35, rz:0.35, segments:4, baseSize:1.0, waveSpeed:5.0, phase:1.1 });
createFlamePlume(crestRoot, { x: 0.7, y:-0.1, z:0, rx:-0.55, ry:-0.35, rz:-0.35, segments:4, baseSize:1.0, waveSpeed:5.4, phase:2.0 });
createFlamePlume(crestRoot, { x:-1.1, y:-0.4, z:0.3, rx:-0.35, ry:0.65, rz:0.55, segments:3, baseSize:0.85, waveSpeed:5.8, phase:2.8 });
createFlamePlume(crestRoot, { x: 1.1, y:-0.4, z:0.3, rx:-0.35, ry:-0.65, rz:-0.55, segments:3, baseSize:0.85, waveSpeed:5.6, phase:3.5 });

// ===== WINGS (SAYAP BESAR BERLAPIS BULU API) =====
function buildWing(side) {
  const wingRoot = new THREE.Group();
  wingRoot.position.set(side * 2.1, 1.6, 1.2);
  torso.add(wingRoot);

  // Bahu sayap
  addBox(wingRoot, 2.2, 1.8, 3.2, featherOrange, side * 0.8, 0, 0);
  addBox(wingRoot, 1.8, 1.4, 2.4, featherGold, side * 1.4, 0.4, -0.2);

  // Segmen dalam (Inner wing)
  const inner = new THREE.Group();
  inner.position.set(side * 2.4, 0, 0);
  wingRoot.add(inner);

  addBox(inner, 5.2, 1.1, 3.2, featherRed, side * 2.4, 0, 0);
  addBox(inner, 4.6, 0.9, 2.4, featherCrimson, side * 2.2, -0.4, -0.3);
  addBox(inner, 3.6, 0.8, 1.6, featherOrange, side * 2.0, 0.4, 0.2);
  // Bulu sekunder belakang (secondary feathers)
  for (let i = 0; i < 3; i++) {
    addBox(inner, 2.2, 0.5, 1.4, featherCrimson, side * (1.2 + i * 1.2), -0.2, -2.2 - i*0.25, 0.15, side * -0.2, 0);
  }

  // Segmen luar (Outer wing)
  const outer = new THREE.Group();
  outer.position.set(side * 5.0, 0, 0);
  inner.add(outer);

  addBox(outer, 5.8, 0.95, 2.8, featherRed, side * 2.8, 0, 0);
  addBox(outer, 5.0, 0.8, 2.2, featherOrange, side * 2.6, 0.3, 0.2);
  addBox(outer, 4.0, 0.65, 1.6, featherGold, side * 2.4, 0.55, 0.1);

  // Bulu primer panjang berujung api (Primary flight feathers)
  const primaries = [];
  for (let i = 0; i < 5; i++) {
    const pGroup = new THREE.Group();
    pGroup.position.set(side * (5.2 - i * 0.65), 0, 0.4 - i * 0.85);
    pGroup.rotation.y = side * (0.12 + i * 0.14);
    outer.add(pGroup);

    const len = 4.8 - i * 0.45;
    addBox(pGroup, len, 0.55, 1.15, i % 2 === 0 ? featherGold : featherOrange, side * len * 0.45, 0.1, 0);
    addBox(pGroup, len * 0.65, 0.42, 0.85, featherCrimson, side * len * 0.88, -0.05, -0.15, 0, side * 0.08, 0);

    // Ujung bulu menyala (flame tip)
    const fRoot = createFlamePlume(pGroup, {
      x: side * len * 1.15, y: 0.1, z: 0,
      rx: 0, ry: 0, rz: side * 0.15,
      segments: 3, baseSize: 0.72, taper: 0.72,
      curveX: 0, curveZ: 0, waveSpeed: 6.0 + i * 0.3, phase: i * 0.9 + (side > 0 ? 1.5 : 0)
    });
    fRoot.rotation.z = side * (Math.PI / 2 + 0.15);
    primaries.push(pGroup);
  }

  return { wingRoot, inner, outer, primaries };
}

const wingL = buildWing(-1);
const wingR = buildWing( 1);

// ===== TAIL (EKOR PANJANG MENJUNTAI) =====
const tailRoot = new THREE.Group();
tailRoot.position.set(0, 0.5, -3.6);
torso.add(tailRoot);

// Pangkal kipas ekor
addBox(tailRoot, 3.4, 1.4, 2.2, featherRed, 0, 0, -0.8);
addBox(tailRoot, 2.6, 1.0, 1.6, featherOrange, 0, 0.3, -1.2);
addBox(tailRoot, 1.8, 0.8, 1.2, featherGold, 0, 0.5, -1.5);

// 5 helai bulu ekor panjang berlapis api
const tailPlumes = [];
const tailOffsets = [
  { x: 0,     rz: 0,     ry: 0,     size: 1.65, segs: 6 },
  { x: -1.0,  rz: 0.28,  ry: 0.22,  size: 1.45, segs: 5 },
  { x:  1.0,  rz: -0.28, ry: -0.22, size: 1.45, segs: 5 },
  { x: -1.7,  rz: 0.52,  ry: 0.42,  size: 1.20, segs: 4 },
  { x:  1.7,  rz: -0.52, ry: -0.42, size: 1.20, segs: 4 }
];

tailOffsets.forEach((o, idx) => {
  // Batang bulu ekor padat (bukan api transparan) + ujung api
  const stem = new THREE.Group();
  stem.position.set(o.x, 0.2, -1.6);
  stem.rotation.set(-0.28, o.ry, o.rz);
  tailRoot.add(stem);

  let cur = stem;
  const parts = [];
  let sz = o.size;

  for (let i = 0; i < o.segs; i++) {
    const seg = new THREE.Group();
    if (i > 0) {
      seg.position.set(0, 0, -sz * 1.15);
      seg.rotation.x = -0.14;
    }
    cur.add(seg);

    const mat = (i === 0) ? featherGold : (i === 1 ? featherOrange : (i % 2 === 0 ? featherRed : flameMid));
    addBox(seg, sz * 0.8, sz * 0.55, sz * 1.35, mat, 0, 0, -sz * 0.45);
    addBox(seg, sz * 0.45, sz * 0.35, sz * 1.1, i < 2 ? featherCream : flameCore, 0, sz * 0.25, -sz * 0.45);

    parts.push({ seg, baseX: seg.rotation.x });
    cur = seg;
    sz *= 0.82;
  }

  // Ujung lidah api
  createFlamePlume(cur, {
    x: 0, y: 0, z: -sz * 0.8,
    rx: -0.25, segments: 3, baseSize: sz * 0.75, taper: 0.72,
    waveSpeed: 5.0 + idx * 0.4, phase: idx * 1.1
  });

  tailPlumes.push({ stem, parts, baseRX: -0.28, baseRY: o.ry, baseRZ: o.rz, phase: idx * 0.9 });
});

// ===== LEGS & TALONS =====
function buildLeg(side) {
  const hip = new THREE.Group();
  hip.position.set(side * 1.55, -1.7, 0.4);

  // Paha berbulu
  addBox(hip, 1.6, 2.4, 2.0, featherOrange, 0, -0.9, 0.1);
  addBox(hip, 1.4, 1.5, 1.7, featherGold, 0, -1.1, 0.2);

  const shin = new THREE.Group();
  shin.position.set(0, -2.1, 0);
  hip.add(shin);

  // Betis bersisik gelap
  addBox(shin, 1.05, 2.4, 1.1, talonMat, 0, -1.1, -0.1);
  addBox(shin, 1.25, 0.6, 1.3, beakGold, 0, -0.4, -0.1);

  const foot = new THREE.Group();
  foot.position.set(0, -2.4, 0);
  shin.add(foot);

  // Telapak & 3 jari depan mencengkeram
  addBox(foot, 1.4, 0.65, 1.4, talonMat, 0, -0.3, 0.2);
  for (let i = -1; i <= 1; i++) {
    addBox(foot, 0.5, 0.55, 1.6, talonMat, i * 0.55, -0.35, 1.3, 0.1, i * 0.18, 0);
    // Cakar emas melengkung
    addBox(foot, 0.36, 0.5, 0.9, clawGold, i * 0.62, -0.62, 2.25, 0.65, i * 0.18, 0);
  }
  // Jari belakang
  addBox(foot, 0.5, 0.5, 1.3, talonMat, 0, -0.35, -0.9, -0.15, 0, 0);
  addBox(foot, 0.36, 0.45, 0.75, clawGold, 0, -0.6, -1.7, -0.6, 0, 0);

  return { hip, shin, foot };
}

const legL = buildLeg(-1); torso.add(legL.hip);
const legR = buildLeg( 1); torso.add(legR.hip);

    function sayapPose(side, lift, sweep, dalam, luar) {
      var w = side < 0 ? wingL : wingR;
      w.wingRoot.rotation.z = side * lift; w.wingRoot.rotation.y = side * sweep; w.inner.rotation.z = side * dalam; w.inner.rotation.y = side * sweep * 0.35; w.outer.rotation.z = side * luar; w.outer.rotation.y = side * sweep * 0.25;
    }
    function gerak(t, o) {
      o = o || {}; var j = o.jalan || 0, a = o.ancang || 0, p = o.pukul || 0, terbang = !!o.terbang, w = t * 2.6, L = Math.sin(w) * j, f = Math.sin(t * 5);
      torso.position.y = 9.2 + (terbang ? f * 0.45 : Math.abs(L) * 0.35 + Math.sin(t * 1.5) * 0.12); torso.rotation.x = terbang ? 0.25 : -0.15 * a + 0.3 * p;
      neck.rotation.x = -0.35 - 0.35 * a + 0.75 * p + Math.sin(t * 1.3) * 0.05; head.rotation.x = 0.15 - 0.1 * a; head.rotation.y = Math.sin(t * 0.7) * 0.2 * (1 - a - p);
      beakLower.rotation.x = 0.35 * Math.max(a, p);
      [-1, 1].forEach(function (s) {
        if (terbang) sayapPose(s, 0.32 + f * 0.72, 0.08, 0.08 + f * 0.08, 0.06 + f * 0.12);
        else sayapPose(s, 0.22 + Math.sin(t * 1.8) * 0.12 + 0.8 * a - 0.6 * p, 0.42 - 0.35 * Math.max(a, p), 0.18, 0.25);
      });
      [legL, legR].forEach(function (k, i) { var g = i ? -L : L; k.hip.rotation.x = terbang ? 0.95 : 0.18 + g * 0.6; k.shin.rotation.x = terbang ? -1.25 : -0.32 + Math.max(0, g) * 0.5; k.foot.rotation.x = terbang ? 0.55 : 0; });
      tailPlumes.forEach(function (e) { e.parts.forEach(function (q, i) { q.seg.rotation.x = q.baseX + Math.sin(t * 3 - i * 0.6 + e.phase) * 0.12; }); });
      plumeGroups.forEach(function (e) { e.parts.forEach(function (q, i) { q.seg.rotation.z = q.baseZ + Math.sin(t * e.waveSpeed - i * 0.7 + e.phase) * 0.14; }); });
    }
    padatkan(phoenix, 'phoenix');
    return { akar: phoenix, gerak: gerak };
  }
  function modelLeviathan() {
    var V = 0.58, SEG = 1.65, akar = new THREE.Group(), badan = [], ekor = [], sirip = [], benih = 9;
    var gelap = bahanVox({ color: 0x062a4a }), tengah = bahanVox({ color: 0x0e5f8a }), cyan = bahanVox({ color: 0x19e3ff, emissive: 0x00b8d4 }), gigi = bahanVox({ color: 0xd8f6ff }), mata = bahanVox({ color: 0xffffff, emissive: 0x00e5ff });
    function acak() { benih = (benih * 16807) % 2147483647; return benih / 2147483647; }
    function kel(induk, x, y, z) { var g = new THREE.Group(); g.position.set(x, y, z); induk.add(g); return g; }
    function taruh(induk, geo, mat, x, y, z, rx, ry, rz) { var m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, rz || 0); induk.add(m); return m; }
    function ruas(induk, lebar, tinggi, utama, aksen) {
      var W = lebar * V, H = tinggi * V, n = Math.min(lebar, 5), sd, i, sp;
      taruh(induk, new THREE.BoxGeometry(W * 0.72, H * 0.72, SEG * 1.05), utama, 0, 0, SEG * 0.5);
      for (sd = -1; sd <= 1; sd += 2) for (i = 0; i < n; i++) { var u = V * (0.85 + acak() * 0.3); taruh(induk, new THREE.BoxGeometry(u, u, u), i % 3 === 0 ? aksen : utama, sd * (W * 0.3 + i * V * 0.16), (acak() - 0.5) * H * 0.55, SEG * 0.5 + (i - n / 2) * V * 0.6); }
      if (acak() > 0.35) { sp = 1.2 + acak() * 1.6; taruh(induk, new THREE.ConeGeometry(V * 0.55, sp, 4), cyan, 0, H * 0.45 + sp * 0.3, SEG * 0.5, 0, 0.785); }
    }
    var kepala = kel(akar, 0, 9.5, 4), sd, i, prev = kepala;
    ruas(kepala, 6, 4, gelap, tengah);
    taruh(kepala, new THREE.BoxGeometry(2.6, 1.2, 2.2), gelap, 0, 0, 2.6);
    var rahang = kel(kepala, 0, -1.1, 1.6);
    taruh(rahang, new THREE.BoxGeometry(2.8, 0.5, 3.0), tengah, 0, 0, 1.3);
    for (sd = -1; sd <= 1; sd += 2) {
      for (i = 0; i < 5; i++) { taruh(rahang, new THREE.ConeGeometry(0.14, 0.75, 4), gigi, sd * (0.9 + i * 0.1), 0.45, 0.4 + i * 0.55); taruh(kepala, new THREE.ConeGeometry(0.13, 0.6, 4), gigi, sd * (0.85 + i * 0.09), -0.75, 1.7 + i * 0.4, Math.PI); }
      taruh(kepala, new THREE.SphereGeometry(0.36, 8, 6), mata, sd * 1.6, 0.55, 2.0);
      taruh(kepala, new THREE.ConeGeometry(0.35, 2.4, 5), cyan, sd * 1.3, 1.7, -0.4, -0.35, 0, -sd * 0.45);
    }
    var tekukX = [-0.35, -0.35, -0.35, -0.35, 0.35, 0.35, 0.35, 0.35];
    for (i = 0; i < 14; i++) {
      var b = kel(prev, 0, -0.1, i ? -SEG : -1.0);
      ruas(b, i < 3 ? 5 : 6, i < 3 ? 3.5 : 4, i % 3 === 0 ? gelap : tengah, cyan);
      if (i % 2 === 0 && i < 12) taruh(b, new THREE.ConeGeometry(0.5, 1.8, 4), cyan, 0, 2.0, SEG * 0.5, -0.5);
      if (i === 2) for (sd = -1; sd <= 1; sd += 2) { var sg = kel(b, sd * 1.9, -0.2, 0.6); taruh(sg, new THREE.BoxGeometry(3.8, 0.35, 2.6), cyan, sd * 1.9, 0, 0); sirip.push(sg); }
      badan.push(b); prev = b;
    }
    for (i = 0; i < 9; i++) {
      var k = i / 8, e = kel(prev, 0, -0.05, -SEG * (i ? 0.9 : 1));
      ruas(e, Math.max(2, Math.round(5 - k * 3)), Math.max(1.5, Math.round(3.5 - k * 2.2)), gelap, cyan);
      ekor.push(e); prev = e;
    }
    taruh(prev, new THREE.ConeGeometry(0.8, 3.2, 4), cyan, 0, 0, -1.6, -Math.PI / 2);
    function gerak(t, o) {
      o = o || {}; var j = o.jalan || 0, a = o.ancang || 0, p = o.pukul || 0, s = t * (1.5 + j * 0.8), buka = Math.max(a, p);
      badan.forEach(function (b, i) { b.rotation.x = (tekukX[i] || 0) + Math.sin(s * 0.7 + i * 0.33) * 0.03; b.rotation.y = (i > 6 ? 0.3 : 0) + Math.sin(s + i * 0.55) * (0.04 + i * 0.008); });
      ekor.forEach(function (b, i) { b.rotation.y = 0.2 + Math.sin(s * 1.15 + i * 0.75 + 1.2) * (0.1 + i * 0.025) + p * 0.18; });
      kepala.position.y = 9.5 + Math.sin(s * 0.8) * 0.35; kepala.rotation.x = Math.sin(s * 0.5) * 0.06 - 0.3 * a + 0.3 * p; kepala.rotation.y = Math.sin(s * 0.8) * 0.12;
      rahang.rotation.x = 0.1 + 0.55 * buka;
      sirip.forEach(function (g, i) { g.rotation.z = Math.sin(s * 1.6 + i * Math.PI) * 0.35 + (i ? 0.15 : -0.15); });
    }
    padatkan(akar, 'leviathan');
    return { akar: akar, gerak: gerak };
  }
  // ---------- Kraken (model blok bertulang: satu mesh, 8 tentakel) ----------
  var geoKraken = null;
  function modelKraken() {
const PALETTE = {
  main:    0x5a3ba8,
  accent:  0x8a6bd8,
  dark:    0x3a2078,
  ice:     0x7de8ff,
  eye:     0xff2aff,
  eyeGlow: 0xff88ff,
  sucker:  0xcceeff,
  deep:    0x1f0a55,
  darkCyan:0x2a8ac0
};
const TENTACLE_COUNT = 8;
const SEG_PER_TENTACLE = 6;

function tentacleAngle(t) {
  // t=0 → +Z (depan), t=4 → -Z (belakang)
  return Math.PI / 2 + t * (Math.PI / 4);
}

function tentacleCurlFactor(t) {
  // Depan-belakang tinggi, sisi kiri-kanan lebih pendek
  // t=0 (depan): 1.0, t=2 (kiri): 0.6, t=4 (belakang): 1.0, t=6 (kanan): 0.6
  return 0.8 + 0.2 * Math.cos(t * Math.PI / 2);
}

function tentaclePath(t) {
  const a = tentacleAngle(t);
  const cosA = Math.cos(a), sinA = Math.sin(a);
  const cf = tentacleCurlFactor(t);

  // PERBAIKAN:
  // - Base diturunkan ke y=2.2 (keluar dari bawah mantle)
  // - Melebar dulu di dekat air (y=1.0-1.4)
  // - Baru melengkung naik, tip maksimal y = 1.4 + 6.5*cf (5.3 - 7.9)
  return [
    [cosA * 3.0, 2.2, sinA * 3.0],                    // 0: base (di dalam mantle, rendah)
    [cosA * 4.8, 1.5, sinA * 4.8],                    // 1: muncul dari bawah mantle
    [cosA * 6.5, 1.0, sinA * 6.5],                    // 2: dekat air
    [cosA * 8.0, 1.4, sinA * 8.0],                    // 3: melebar maksimum, dekat air
    [cosA * 8.8, 1.4 + 2.0 * cf, sinA * 8.8],         // 4: mulai melengkung naik
    [cosA * 8.5, 1.4 + 4.5 * cf, sinA * 8.5],         // 5: melengkung naik, sedikit ke dalam
    [cosA * 7.8, 1.4 + 6.5 * cf, sinA * 7.8]          // 6: tip naik, sedikit ke dalam
  ];
}

function buildKrakenVoxels() {
  const vox = new Map();
  const set = (x, y, z, color, bone) => {
    x = Math.round(x); y = Math.round(y); z = Math.round(z);
    vox.set(`${x},${y},${z}`, { x, y, z, color, bone });
  };
  const sphere = (cx, cy, cz, r, color, bone) => {
    const ri = Math.ceil(r);
    for (let x = -ri; x <= ri; x++)
      for (let y = -ri; y <= ri; y++)
        for (let z = -ri; z <= ri; z++)
          if (x*x + y*y + z*z <= r*r + 0.35)
            set(cx + x, cy + y, cz + z, color, bone);
  };

  // ═══ MANTLE ═══
  sphere(0, 5.0, 0, 4.3, PALETTE.main, 'mantle_low');
  sphere(0, 7.2, 0, 3.7, PALETTE.main, 'mantle_mid');
  sphere(0, 9.4, 0, 3.0, PALETTE.main, 'mantle_up');
  sphere(0, 11.0, 0, 1.9, PALETTE.accent, 'mantle_up');

  for (let y = 4; y <= 10; y++) {
    const r = (y < 6) ? 4.2 : (y < 9) ? 3.4 : 2.8;
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 5) {
      const px = Math.round(Math.cos(a) * r);
      const pz = Math.round(Math.sin(a) * r);
      if ((y + Math.floor(a * 4)) % 3 === 0) {
        set(px, y, pz, PALETTE.dark, y < 6 ? 'mantle_low' : y < 9 ? 'mantle_mid' : 'mantle_up');
      } else if ((y + Math.floor(a * 4)) % 5 === 0) {
        set(px, y, pz, PALETTE.darkCyan, y < 6 ? 'mantle_low' : y < 9 ? 'mantle_mid' : 'mantle_up');
      }
    }
  }

  // ═══ HORNS ═══
  for (let y = 11; y <= 15; y++) set(0, y, 0, PALETTE.ice, 'mantle_up');
  for (let y = 11; y <= 14; y++) {
    set(-1, y, 0, PALETTE.ice, 'mantle_up');
    set(1, y, 0, PALETTE.ice, 'mantle_up');
  }
  set(-2, 13, 0, PALETTE.ice, 'mantle_up');
  set(2, 13, 0, PALETTE.ice, 'mantle_up');
  set(0, 16, 0, PALETTE.accent, 'mantle_up');

  const sideHorns = [
    [-2, 10.5, 2], [2, 10.5, 2],
    [-2.5, 10.5, -1], [2.5, 10.5, -1],
    [-1, 11, -2.5], [1, 11, -2.5],
    [-1.5, 11, 1.5], [1.5, 11, 1.5]
  ];
  for (const [hx, hy, hz] of sideHorns) {
    set(hx, hy + 1, hz, PALETTE.ice, 'mantle_up');
    set(hx, hy + 2, hz, PALETTE.ice, 'mantle_up');
    set(hx, hy + 3, hz, PALETTE.ice, 'mantle_up');
    set(hx, hy + 4, hz, PALETTE.accent, 'mantle_up');
  }

  // ═══ EYES ═══
  for (const side of [-1, 1]) {
    const ex = side * 1.7, ey = 7.8, ez = 3.2;
    sphere(ex, ey, ez - 0.4, 1.0, PALETTE.deep, 'mantle_mid');
    sphere(ex, ey, ez, 0.85, PALETTE.eye, 'mantle_mid');
    sphere(ex, ey, ez + 0.3, 0.5, PALETTE.eyeGlow, 'mantle_mid');
    set(ex + side * 0.9, ey, ez - 0.3, PALETTE.eye, 'mantle_mid');
    set(ex - side * 0.9, ey, ez - 0.3, PALETTE.eye, 'mantle_mid');
  }

  // ═══ TENTACLES ═══
  const radii = [1.5, 1.35, 1.2, 1.05, 0.9, 0.75, 0.6];

  for (let t = 0; t < TENTACLE_COUNT; t++) {
    const pts = tentaclePath(t);

    for (let s = 0; s < SEG_PER_TENTACLE; s++) {
      const bone = `tentacle_${t}_${s + 1}`;
      const from = pts[s];
      const to = pts[s + 1];
      const r0 = radii[s];
      const r1 = radii[s + 1];

      const segLen = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
      const steps = Math.max(4, Math.ceil(segLen * 1.6));

      let baseColor = PALETTE.main;
      if (s >= 4) baseColor = PALETTE.accent;

      for (let i = 0; i <= steps; i++) {
        const f = i / steps;
        const cx = from[0] + (to[0] - from[0]) * f;
        const cy = from[1] + (to[1] - from[1]) * f;
        const cz = from[2] + (to[2] - from[2]) * f;
        const rad = r0 + (r1 - r0) * f;

        let color = baseColor;
        if (s === 5 && f > 0.55) color = PALETTE.ice;
        if (s === 4 && f > 0.8) color = PALETTE.ice;

        const n = Math.sin(cx * 1.7 + cy * 2.3 + cz * 1.1) * 0.5 + 0.5;
        if (n > 0.82 && s < 3) color = PALETTE.dark;

        sphere(cx, cy, cz, rad, color, bone);
      }

      // Suckers (underside of curl)
      const suckerCount = (s < 4) ? 3 : 2;
      for (let k = 0; k < suckerCount; k++) {
        const f = 0.25 + k * (0.55 / Math.max(1, suckerCount - 1));
        const px = from[0] + (to[0] - from[0]) * f;
        const py = from[1] + (to[1] - from[1]) * f;
        const pz = from[2] + (to[2] - from[2]) * f;

        const distAxis = Math.hypot(px, pz);
        const inX = distAxis > 0.1 ? -px / distAxis : 0;
        const inZ = distAxis > 0.1 ? -pz / distAxis : 0;
        const midR = (r0 + r1) * 0.42;

        const sx = px + inX * midR;
        const sz = pz + inZ * midR;
        const sy = py - (s >= 3 ? midR * 0.85 : midR * 0.3);

        set(sx, sy, sz, PALETTE.sucker, bone);
        set(sx + 0.3, sy + 0.2, sz, PALETTE.sucker, bone);
        set(sx - 0.3, sy + 0.2, sz, PALETTE.sucker, bone);
        set(sx, sy + 0.2, sz + 0.3, PALETTE.sucker, bone);
      }
    }
  }

  return vox;
}
function buildKrakenBones() {
  const bones = [];
  const byName = {};

  const add = (name, parent, localPos) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(localPos[0], localPos[1], localPos[2]);
    if (parent) byName[parent].add(b);
    byName[name] = b;
    bones.push(b);
    return b;
  };

  add('root', null, [0, 0, 0]);
  add('pelvis', 'root', [0, 2.5, 0]);
  add('mantle_low', 'pelvis', [0, 2.5, 0]);
  add('mantle_mid', 'mantle_low', [0, 2.5, 0]);
  add('mantle_up', 'mantle_mid', [0, 2.2, 0]);

  const pelvisWorld = [0, 2.5, 0];

  for (let t = 0; t < TENTACLE_COUNT; t++) {
    const pts = tentaclePath(t);
    let prevWorld = pelvisWorld;
    let prevName = 'pelvis';

    for (let s = 0; s < SEG_PER_TENTACLE; s++) {
      const name = `tentacle_${t}_${s + 1}`;
      const worldPos = pts[s];
      const localPos = [
        worldPos[0] - prevWorld[0],
        worldPos[1] - prevWorld[1],
        worldPos[2] - prevWorld[2]
      ];
      add(name, prevName, localPos);
      prevWorld = worldPos;
      prevName = name;
    }
  }

  return { bones, byName };
}
const FACE_DIRS = [
  { d:[ 1,0,0], n:[ 1,0,0], v:[[1,0,0],[1,1,0],[1,1,1],[1,0,1]] },
  { d:[-1,0,0], n:[-1,0,0], v:[[0,0,0],[0,0,1],[0,1,1],[0,1,0]] },
  { d:[0, 1,0], n:[0, 1,0], v:[[0,1,0],[0,1,1],[1,1,1],[1,1,0]] },
  { d:[0,-1,0], n:[0,-1,0], v:[[0,0,0],[1,0,0],[1,0,1],[0,0,1]] },
  { d:[0,0, 1], n:[0,0, 1], v:[[0,0,1],[1,0,1],[1,1,1],[0,1,1]] },
  { d:[0,0,-1], n:[0,0,-1], v:[[0,0,0],[0,1,0],[1,1,0],[1,0,0]] }
];

function buildSkinnedGeo(voxelMap, boneIndexMap) {
  const pos = [], nrm = [], col = [], si = [], sw = [], idx = [];
  const c = new THREE.Color();
  let vo = 0;

  for (const v of voxelMap.values()) {
    const bIdx = boneIndexMap.get(v.bone) || 0;
    c.setHex(v.color);

    for (const f of FACE_DIRS) {
      const nx = v.x + f.d[0], ny = v.y + f.d[1], nz = v.z + f.d[2];
      if (voxelMap.has(`${nx},${ny},${nz}`)) continue;

      for (const corner of f.v) {
        pos.push(v.x + corner[0], v.y + corner[1], v.z + corner[2]);
        nrm.push(...f.n);
        col.push(c.r, c.g, c.b);
        si.push(bIdx, 0, 0, 0);
        sw.push(1, 0, 0, 0);
      }
      idx.push(vo, vo+1, vo+2, vo, vo+2, vo+3);
      vo += 4;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal',   new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute('color',    new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight',new THREE.Float32BufferAttribute(sw, 4));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  return geo;
}
    var rk = buildKrakenBones(), peta = new Map(), i;
    rk.bones.forEach(function (b, k) { peta.set(b.name, k); });
    if (!geoKraken) geoKraken = buildSkinnedGeo(buildKrakenVoxels(), peta);
    var mesh = new THREE.SkinnedMesh(geoKraken, new THREE.MeshLambertMaterial({ vertexColors: true, skinning: true }));
    mesh.userData.gabung = true; mesh.frustumCulled = false; mesh.add(rk.byName.root); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(rk.bones));
    var akar = new THREE.Group(); akar.add(mesh);
    var tulang = rk.byName, sumbu = [];
    for (i = 0; i < TENTACLE_COUNT; i++) { var a = tentacleAngle(i); sumbu.push(new THREE.Vector3(-Math.sin(a), 0, Math.cos(a))); }
    function gerak(t, o) {
      o = o || {}; var j = o.jalan || 0, an = o.ancang || 0, p = o.pukul || 0, w = t * 1.9, k, f;
      for (k = 0; k < TENTACLE_COUNT; k++) {
        f = k * Math.PI / 4;
        var angkat = an * 0.85 - p * 1.15, gj = j * 0.25 * Math.sin(w * 2.4 + (k % 2) * Math.PI);
        tulang['tentacle_' + k + '_1'].quaternion.setFromAxisAngle(sumbu[k], 0.12 * Math.sin(w + f) + gj + angkat);
        tulang['tentacle_' + k + '_3'].quaternion.setFromAxisAngle(sumbu[k], 0.1 * Math.sin(w + f + 0.8) + gj * 0.7 + angkat * 0.6);
        tulang['tentacle_' + k + '_5'].quaternion.setFromAxisAngle(sumbu[k], 0.15 * Math.sin(w + f + 1.5) - gj * 0.6 + angkat * 0.42);
      }
      tulang.mantle_low.position.y = 2.5 + 0.18 * Math.sin(w * 0.9) - 0.35 * p;
      tulang.mantle_low.rotation.set(0.04 * Math.sin(w), 0, 0.02 * Math.sin(w * 0.75));
      tulang.mantle_mid.rotation.x = 0.03 * Math.sin(w + 0.5) + 0.18 * an - 0.3 * p;
    }
    return { akar: akar, gerak: gerak };
  }
  function buatBosVox(jenisV, uk) {
    var BLOK = { lizard: [modelLizard, 2.2], dullahan: [modelDullahan, 3.0], phoenix: [modelPhoenix, 2.6], leviathan: [modelLeviathan, 2.3], kraken: [modelKraken, 2.6] }[jenisV];
    var model = BLOK ? BLOK[0]() : jenisV === 'hidra' ? voxHydra() : jenisV === 'cerberus' ? voxCerberus() : jenisV === 'griffin' ? voxGriffin() : jenisV === 'fenrir' ? voxFenrir() : voxNaga(PAL_NAGA[jenisV]);
    var tinggi = BLOK ? BLOK[1] : PAL_NAGA[jenisV] ? 3 : 2.5, kotak = new THREE.Box3(), mt = new THREE.Matrix4(), v = new THREE.Vector3(), i;
    if (PAL_NAGA[jenisV]) uk *= SKALA_NAGA;
    model.gerak(0); model.akar.updateMatrixWorld(true);
    model.akar.traverse(function (o) { if (BLOK && o.isMesh) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); kotak.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); return; } if (!o.isInstancedMesh) return; for (i = 0; i < o.count; i++) { o.getMatrixAt(i, mt); v.setFromMatrixPosition(mt).applyMatrix4(o.matrixWorld); kotak.expandByPoint(v); } });
    var s = tinggi / Math.max(1, kotak.max.y - kotak.min.y), isi = new THREE.Group(), g = new THREE.Group(), b = new THREE.Group();
    isi.add(model.akar); isi.scale.setScalar(s); isi.position.y = -kotak.min.y * s; b.add(isi); g.add(b);
    return bungkus(g, b, uk, { khusus: model.gerak, mulut: model.mulut, tinggi: tinggi, topY: tinggi, bay: 1.8 });
  }

  function buatBosBaru(i, uk) {
    if (BOS_BARU[i].voxel) return buatBosVox(BOS_BARU[i].voxel, uk);
    var model = rakitBos(i < 38 ? i : 20 + i), isi = new THREE.Group(), g = new THREE.Group(), b = new THREE.Group(), kotakM = new THREE.Box3().setFromObject(model), s = 2.5 / Math.max(1, kotakM.max.y - kotakM.min.y);
    isi.add(model); isi.scale.setScalar(s); isi.position.y = -kotakM.min.y * s; b.add(isi); g.add(b);
    return bungkus(g, b, uk, { khusus: model.userData.animate, tulang: model.userData.tulang, tinggi: 2.5, topY: 2.5, bay: 1.5 });
  }
  // ---------- 20 monster biasa model blok: sebagian elit (acak tetap), muncul bercampur dengan monster bioma ----------
  var MINI_DATA = [
    ['Goblin', '#6a9a3a', 'manusia', 0],
    ['Orc', '#4a7a2a', 'manusia', 1],
    ['Kerangka', '#d6d3c4', 'manusia', 0],
    ['Zombi', '#5a7a5a', 'manusia', 1],
    ['Slime Hijau', '#44cc44', 'slime', 0],
    ['Kelelawar', '#4a3a5a', 'kelelawar', 1],
    ['Serigala', '#6a6a70', 'serigala', 0],
    ['Tikus Raksasa', '#6a5a4a', 'serigala', 0],
    ['Imp Api', '#cc3322', 'hantu', 0],
    ['Kobold', '#a0522d', 'manusia', 1],
    ['Bandit', '#4a4a5a', 'manusia', 0],
    ['Pemuja Gelap', '#3a2a5a', 'manusia', 0],
    ['Ghoul', '#7a8a6a', 'manusia', 0],
    ['Bola Cahaya', '#cfe8ff', 'hantu', 1],
    ['Manusia Jamur', '#b04a4a', 'jamur', 0],
    ['Kalajengking', '#b5651d', 'laba', 0],
    ['Ular Hijau', '#4a9a3a', 'ular', 1],
    ['Anak Laba', '#3a2a3a', 'laba', 0],
    ['Kumbang Baja', '#2a4a6a', 'laba', 1],
    ['Gagak', '#222228', 'kelelawar', 0]
  ];
  var MINI_T = MINI_DATA.map(function (a, i) { var sh = a[2], t = jenis({ nama: a[0], warna: a[1], bentuk: sh, hp: 34 + i * 6, serangan: 6 + i * 1.1, kecepatan: KEC_M[sh], ukuran: UKR_M[sh] || 1, serang: 'dekat' }, false); t.mini = i; t.elit = !!a[3]; return beriRank(t); });
  // tipe bos ke-i; hp & serangan boleh diambil dari bos lain (dungeon) supaya kesulitannya tetap
  BOS_BARU.push({ nama: 'Naga Es Agung', bar: 10, voxel: 'es', warna: '#6fc3ea', bentuk: 'naga', pola: 'tembak', ukuran: 4.6, kecepatan: 3.4, anak: ['Anak Naga', '#9bdcf7', 'naga', 'es'], dasar: ['pancar', 'ledakan', 'garis', 'napasEs'], khas: ['esBeku', 'duriEs', 'salju'], elem: 'Es', w: 0x9fdcff });
  BOS_BARU.push({ nama: 'Naga Api Agung', bar: 10, voxel: 'api', warna: '#ff5a14', bentuk: 'naga', pola: 'tembak', ukuran: 4.6, kecepatan: 3.4, anak: ['Anak Naga', '#ff7a1f', 'naga', 'api'], dasar: ['pancar', 'ledakan', 'garis', 'semburApi'], khas: ['napasApi', 'lavaGaris', 'letusMagma'], elem: 'Api', w: 0xff6a00 });
  BOS_BARU.push({ nama: 'Naga Bumi Agung', bar: 10, voxel: 'bumi', warna: '#6b5530', bentuk: 'naga', pola: 'tembak', ukuran: 4.6, kecepatan: 3.4, anak: ['Anak Naga', '#80683a', 'naga', 'lumut'], dasar: ['pancar', 'ledakan', 'garis', 'duriBumi'], khas: ['retakan', 'akarTanah', 'gempa'], elem: 'Bumi', w: 0x8a6a42 });
  BOS_BARU.push({ nama: 'Raja Naga', bar: 10, voxel: 'raja', warna: '#8e1d1d', bentuk: 'naga', pola: 'tembak', ukuran: 5.6, kecepatan: 3.4, anak: ['Anak Naga', '#ab2626', 'naga', 'api'], dasar: ['pancar', 'ledakan', 'garis', 'injak', 'ekor'], khas: ['napasApi', 'raungan', 'badaiPetir'], elem: 'Naga', w: 0xff3b1a });
  BOS_BARU.push({ nama: 'Fenrir', bar: 8, voxel: 'fenrir', warna: '#8e9ee6', bentuk: 'serigala', pola: 'terjang', ukuran: 4.2, kecepatan: 4.4, anak: ['Serigala Es', '#aabbf2', 'serigala', 'es'], dasar: ['terjang', 'lompat', 'banting'], khas: ['terkamFenrir', 'cakarFenrir', 'lolongFenrir'], elem: 'Es & Darah', w: 0x8fa4ff });
  BOS_BARU.push({ nama: 'Dullahan', bar: 4, voxel: 'dullahan', warna: '#1466cc', bentuk: 'manusia', pola: 'terjang', ukuran: 3.0, kecepatan: 4.4, anak: ['Prajurit Arwah', '#35507a', 'manusia', 'tulang'], dasar: ['terjang', 'garis', 'banting', 'lompat'], khas: ['angin', 'arwah', 'kilat'], elem: 'Arwah', w: 0x38d6ff });
  BOS_BARU.push({ nama: 'Leviathan', danau: true, bar: 5, voxel: 'leviathan', warna: '#19e3ff', bentuk: 'ular', pola: 'tembak', ukuran: 3.5, kecepatan: 3.2, anak: ['Anak Leviathan', '#0e8ab0', 'ular', 'es'], dasar: ['pancar', 'garis', 'ledakan', 'teleport'], khas: ['plasma', 'orbAir', 'ekorTitan'], elem: 'Samudra', w: 0x19e3ff });
  function tipeBos(i, hp, serangan) {
    var d = BOS_BARU[i % BOS_BARU.length], t = jenis({ nama: d.nama, warna: d.warna, bentuk: d.bentuk, pola: d.pola, ukuran: d.ukuran, kecepatan: d.kecepatan, hp: hp, serangan: serangan, serang: d.pola === 'tembak' ? 'jauh' : 'dekat' }, true);
    t.model = i % BOS_BARU.length; t.kombo = d.kombo || null;
    if (d.khas) { t.hp *= 2.2; t.lapis = d.bar || 3; if (d.bar) t.hp *= d.bar / 3; t.khas = d.khas; t.dasar = d.dasar; t.jurus = d.dasar.concat(d.khas); t.elem = { n: d.elem, w: d.w }; } t.rank = rankDari(d.nama, true); return t;
  }
  // anak buah: muncul mengelilingi bosnya
  function anakBuah(bos) {
    var d = BOS_BARU[bos.t.model].anak, a = rng() * 6.283, x = bos.x + Math.cos(a) * rnd(4, 7), z = bos.z + Math.sin(a) * rnd(4, 7), tmp = { x: x, z: z }; luarKota(tmp);
    var t = jenis({ nama: d[0], warna: d[1], bentuk: d[2], hias: d[3], hp: 45 + bos.t.model * 7, serangan: 7 + bos.t.model, kecepatan: KEC_M[d[2]], ukuran: UKR_M[d[2]] * 1.1, serang: 'dekat' }, false);
    var rk = KUAT_M[URUT_R[Math.max(0, URUT_R.indexOf(bos.t.rank) - 2)]]; t.rank = URUT_R[Math.max(0, URUT_R.indexOf(bos.t.rank) - 2)]; t.hp = rk[0]; t.serangan = rk[1];
    var e = lahirkan(t, tmp.x, tmp.z, false, false, bos.sarang ? { sarang: bos.sarang } : null); e.anakBos = bos.id; return e;
  }
  // ---------- jenis senjata & peta ----------
  var SENJATA = {
    pedang: { nama: 'Pedang', peran: 'Fighter', ikon: '🗡', dmg: 1.15, jangkau: 3.4, dot: 0.15, cd: 0.42, cd3: 0.68, dorong: 5, panjang: 1.3, tebal: 0.1 },
    tombak: { nama: 'Tombak', peran: 'Fighter', ikon: '🔱', dmg: 0.7, jangkau: 4.9, dot: 0.6, cd: 0.28, cd3: 0.42, dorong: 4, panjang: 2.3, tebal: 0.08 },
    palu: { nama: 'Palu', peran: 'Tank', lambat: true, ikon: '🔨', dmg: 1.5, jangkau: 3.4, dot: -0.4, cd: 1.05, cd3: 1.4, dorong: 12, panjang: 1.1, tebal: 0.16, kepala: true },
    busur: { nama: 'Busur', peran: 'Sniper', ikon: '🏹', dmg: 1.2, jangkau: 0, dot: 0, cd: 0.45, cd3: 0.45, dorong: 3, panjang: 1.4, tebal: 0.07, jauh: true },
    tongkat: { nama: 'Tongkat Sihir', peran: 'Mage', ikon: '🔮', dmg: 1.05, jangkau: 0, dot: 0, cd: 0.55, cd3: 0.55, dorong: 2, panjang: 1.8, tebal: 0.08, jauh: true, sihir: 0xc77dff },
    buku: { nama: 'Kitab Suci', peran: 'Healer', ikon: '📖', dmg: 0.9, jangkau: 0, dot: 0, cd: 0.6, cd3: 0.6, dorong: 2, panjang: 0.8, tebal: 0.1, jauh: true, sihir: 0xffe066 },
    belati: { nama: 'Belati Ganda', peran: 'Assassin', ikon: '🗡', dmg: 0.8, jangkau: 3.0, dot: 0.1, cd: 0.24, cd3: 0.4, dorong: 2, panjang: 0.9, tebal: 0.06 },
    staf: { nama: 'Staf Akar', peran: 'Beast Tamer', ikon: '🐺', dmg: 0.95, jangkau: 4.2, dot: 0.35, cd: 0.5, cd3: 0.7, dorong: 5, panjang: 2.2, tebal: 0.08 },
    tinju: { nama: 'Tinju Besi', peran: 'Monk', ikon: '👊', dmg: 0.72, jangkau: 3.0, dot: 0.1, cd: 0.2, cd3: 0.4, dorong: 6, panjang: 0.5, tebal: 0.1 }
  };
  // jurus unik tiap senjata: dibeli di toko, menggantikan jurus putar saat senjata itu dipakai
  var JURUS = {
    busur: { nama: 'Panah Api Tiga', ikon: '🔥', harga: 260, ket: 'Menembak 3 panah berapi sekaligus. Musuh yang kena terbakar beberapa detik.', cd: 3.5 },
    pedang: { nama: 'Tebasan Gelombang', ikon: '🌊', harga: 260, ket: 'Melepas gelombang tebasan yang menembus dan melukai semua musuh di jalurnya.', cd: 3.5 },
    tombak: { nama: 'Tusukan Petir', ikon: '⚡', harga: 280, ket: 'Menerjang ke depan sambil menusuk, lalu petir menyambar 3 musuh terdekat.', cd: 3.8 },
    palu: { nama: 'Hantaman Gempa', ikon: '🌋', harga: 300, ket: 'Menghantam tanah: gempa melukai dan membuat musuh di sekitar pingsan.', cd: 4.2 },
    tongkat: { nama: 'Badai Arkana', ikon: '🔮', harga: 280, ket: 'Pilar sihir ungu menghantam 5 musuh terdekat.', cd: 3.8 },
    buku: { nama: 'Cahaya Penyembuh', ikon: '✨', harga: 280, ket: 'Menyembuhkan 35% nyawa dan melukai musuh di sekitar dengan cahaya suci.', cd: 4 },
    belati: { nama: 'Seribu Bayangan', ikon: '🌑', harga: 280, ket: 'Bayangan menebas semua musuh di dekatmu dan memperlambatnya.', cd: 3.6 },
    staf: { nama: 'Amukan Alam', ikon: '🌿', harga: 280, ket: 'Akar menjerat musuh di sekitarmu beberapa detik.', cd: 4 },
    tinju: { nama: 'Tinju Chi', ikon: '💥', harga: 280, ket: 'Gelombang tenaga dalam mendorong dan melukai musuh di sekitar.', cd: 3.6 }
  };
  // stamina: tiap serangan dan hindaran memakainya, pulih sendiri kalau berhenti sebentar
  var PERAN = { pedang: { hp: 0.88, red: 1, info: 'Fighter: seimbang, kombo cepat, lincah.' }, tombak: { hp: 1, red: 1, info: 'Fighter: jangkauan menusuk panjang, lincah.' }, palu: { hp: 1.6, red: 0.7, info: 'Tank: nyawa tebal, tameng bisa ditahan (tombol 🛡) untuk menangkis serangan, ayunan lambat tapi menghantam keras.' }, busur: { hp: 0.8, red: 1.1, info: 'Sniper: jarak sangat jauh, kritis tinggi, nyawa tipis.' }, tongkat: { hp: 0.75, red: 1.15, info: 'Mage: sihir jarak jauh, bola arkana menembus musuh, pilar petir ungu. Nyawa tipis.' }, buku: { hp: 1.05, red: 0.9, info: 'Healer: menyembuhkan diri, menghapus debuff, lingkaran doa, kebangkitan. Serangan cahaya tetap melukai.' }, belati: { hp: 0.8, red: 1.1, info: 'Assassin: sangat lincah, menghilang ke belakang musuh, hindaran gratis, kritis tinggi.' }, staf: { hp: 1, red: 1, info: 'Beast Tamer: ditemani serigala yang ikut menggigit, akar penjerat, mode Raja Hutan.' }, tinju: { hp: 1.15, red: 0.9, info: 'Monk: tangan kosong, pukulan sangat cepat, tendangan pendorong, tinju naga api.' } };
  var STA = { pedang: 12, tombak: 14, palu: 24, busur: 6, tongkat: 8, buku: 8, belati: 8, staf: 12, tinju: 10 }, STA_HINDAR = 18, STA_LOMPAT = 10, DG_JEDA = 5 * 60000;
  var PETA = {
    hutan: { nama: 'Hutan', ikon: '🌲', tema: {} },
    desa: { nama: 'Desa', ikon: '🏘', tema: { langit: '#9bd1f0', kabut: '#cfe9f7', tanah: '#8ab867', tanah2: '#7aa85a', batu: '#a3a3a3' } },
    gua: { nama: 'Gua', ikon: '🕳', tema: { langit: '#0c0a1a', kabut: '#161228', tanah: '#3a3550', tanah2: '#2f2a44', batu: '#5b5675' } },
    kastil: { nama: 'Kastil', ikon: '🏰', tema: { langit: '#4a5a7a', kabut: '#6b7a99', tanah: '#7d8597', tanah2: '#6c7486', batu: '#9aa3b5' } },
    gurun: { nama: 'Gurun', ikon: '🏜', tema: { langit: '#f4d6a0', kabut: '#f3dcb0', tanah: '#e0c080', tanah2: '#d4b370', batu: '#b08a50' } },
    rawa: { nama: 'Rawa', ikon: '🐊', tema: { langit: '#6b7f5a', kabut: '#7d8f6a', tanah: '#4a5a3a', tanah2: '#3f4d31', pohon: '#2f4a2a', batang: '#4a3a2a', batu: '#6b705c' } },
    salju: { nama: 'Salju', ikon: '❄', tema: { langit: '#c9def0', kabut: '#e6f0f8', tanah: '#eef4f8', tanah2: '#dde8f0', pohon: '#2f5d50', batu: '#aab8c6' } },
    tercemar: { nama: 'Tanah Tercemar', ikon: '☠', tema: { langit: '#2a1438', kabut: '#46245a', tanah: '#43314f', tanah2: '#372843', pohon: '#4a1a6a', batang: '#2a1e30', batu: '#554866' } }
  };
  var DASAR_PETA = String(C.peta || 'hutan').toLowerCase(); if (!PETA[DASAR_PETA]) DASAR_PETA = 'hutan';
  // judul yang menyebut satu tempat (mis. "Menjelajahi Gurun") mengunci seluruh peta ke tempat itu
  var JUDUL_KECIL = String(C.judul || '').toLowerCase();
  var petaKunci = (function () {
    var kata = { gurun: /\b(gurun|padang pasir|sahara)\b/, salju: /\b(salju|es|kutub|beku)\b/, hutan: /\b(hutan|rimba)\b/, gua: /\b(gua|goa|tambang)\b/, kastil: /\b(kastil|istana|benteng)\b/, rawa: /\brawa\b/ }, pilih = null, awal = 1e9, k, m;
    for (k in kata) { m = kata[k].exec(JUDUL_KECIL); if (m && m.index < awal) { awal = m.index; pilih = k; } }
    return pilih;
  })();
  var temaDariConfig = !petaKunci || petaKunci === DASAR_PETA;
  if (petaKunci) DASAR_PETA = petaKunci;
  if (DASAR_PETA === 'desa') DASAR_PETA = 'hutan';   // desa ada di dalam setiap bioma, bukan bioma sendiri
  var BIOMA = Object.keys(PETA).filter(function (k) { return k !== 'desa' && k !== 'tercemar'; }), PETA_PILIH = {}; BIOMA.forEach(function (k) { PETA_PILIH[k] = PETA[k]; });
  var MODE_LARI = C.mode === 'lari' || (C.mode !== 'rpg' && /\b(lari|berlari|dikejar|kejaran|kabur)\b/.test(JUDUL_KECIL));
  var petaAktif = DASAR_PETA, senjataAktif = String((C.pemain && C.pemain.jenisSenjata) || 'pedang').toLowerCase(); if (!SENJATA[senjataAktif]) senjataAktif = 'pedang';
  var T = {}, cacheTema = {};
  function temaBiom(bm) {
    if (cacheTema[bm] && cacheTema[bm].dasar === DASAR_PETA) return cacheTema[bm].t;
    var ut = (window.GAME_CONFIG && window.GAME_CONFIG.tema) || {}, t = {}, k;
    for (k in D.tema) t[k] = D.tema[k]; for (k in PETA[bm].tema) t[k] = PETA[bm].tema[k]; if (bm === DASAR_PETA && temaDariConfig) for (k in ut) t[k] = ut[k];
    cacheTema[bm] = { dasar: DASAR_PETA, t: t }; return t;
  }
  function pasangTema() { T = temaBiom(petaAktif); }
  pasangTema();
  // pengacak: biasa, atau berbenih (tantangan harian)
  var rng = Math.random;
  function benih(n) { return function () { n |= 0; n = n + 0x6D2B79F5 | 0; var t = Math.imul(n ^ n >>> 15, 1 | n); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // ---------- elemen halaman ----------
  var $ = function (id) { return document.getElementById(id); };
  var kotak = $('game-container');
  var scene = new THREE.Scene();
  scene.background = new THREE.Color(warna(T.langit, '#8ecae6'));
  scene.fog = new THREE.Fog(warna(T.kabut, '#b7e0f2'), 28, 90);
  var dunia = new THREE.Group(); scene.add(dunia); var dg = null;
  var camera = new THREE.PerspectiveCamera(60, 1, 0.1, 150);
  // r = ketajaman, awan = jumlah gumpalan, jauh = jarak pandang; Bagus juga punya bayangan asli, rumput, dan bunga
  var GRAFIK = { hemat: { ikon: '🔋', nama: 'Hemat', r: 0.8, awan: 0, jauh: 0.75 }, normal: { ikon: '⚖', nama: 'Normal', r: 1.3, awan: 9, jauh: 1 }, bagus: { ikon: '✨', nama: 'Bagus', r: 2, awan: 22, jauh: 1.3, bayang: true, rumput: true } }, grafik = 'normal';
  try { var gs = localStorage.getItem('niko-rpg-grafik'); if (GRAFIK[gs]) grafik = gs; } catch (e) { }
  var renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: grafik === 'bagus', powerPreference: 'high-performance' }); }
  catch (e) { $('pesan-gagal').style.display = 'flex'; return; }
  // pengaturan dari menu jeda, disimpan di perangkat
  var PEKA = { pelan: { nama: 'Pelan', f: 0.6 }, normal: { nama: 'Normal', f: 1 }, cepat: { nama: 'Cepat', f: 1.6 } };
  var TOMBOL = { kecil: { nama: 'Kecil', f: 0.85 }, normal: { nama: 'Normal', f: 1 }, besar: { nama: 'Besar', f: 1.15 } };
  var PANDANG = { dekat: { nama: 'Dekat', f: 0.75 }, normal: { nama: 'Normal', f: 1 }, jauh: { nama: 'Jauh', f: 1.4 } };
  var JARAKK = { dekat: { nama: 'Dekat', f: 7 }, normal: { nama: 'Normal', f: 9 }, jauh: { nama: 'Jauh', f: 12 } };
  var YATIDAK = { tidak: { nama: 'Mati' }, ya: { nama: 'Nyala' } };
  var setel = { peka: 'normal', tombol: 'normal', pandang: 'normal', jarak: 'normal', balik: 'tidak' };
  try { var ss = JSON.parse(localStorage.getItem('niko-rpg-setel')) || {}; [['peka', PEKA], ['tombol', TOMBOL], ['pandang', PANDANG], ['jarak', JARAKK], ['balik', YATIDAK]].forEach(function (a) { if (Object.prototype.hasOwnProperty.call(a[1], ss[a[0]])) setel[a[0]] = ss[a[0]]; }); } catch (e) { }
  function pasangGrafik() { renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, GRAFIK[grafik].r)); if (typeof ukur === 'function') ukur(); }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, GRAFIK[grafik].r));
  kotak.insertBefore(renderer.domElement, kotak.firstChild);
  renderer.domElement.id = 'kanvas3d';
  function ukur() {
    var w = kotak.clientWidth || window.innerWidth, h = kotak.clientHeight || window.innerHeight;
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', ukur); ukur();
  var lampuLangit = new THREE.HemisphereLight(0xffffff, 0x556655, 0.85); scene.add(lampuLangit);
  var matahari = new THREE.DirectionalLight(0xfff3d6, 0.8); matahari.position.set(30, 50, 20); scene.add(matahari);

  // ---------- dunia tanpa batas: wilayah (chunk) dibuat sendiri saat pemain maju ----------
  var geoKotak = new THREE.BoxGeometry(1, 1, 1);
  var rnd = function (a, b) { return a + rng() * (b - a); };
  var UC = 56, GRID = 3, SPAN = 56, dunSeed = (Math.random() * 1e9) | 0;
  var chunks = {}, cx0 = null, cz0 = null, tcx = null, tcz = null, tanahMesh = null;
  var CG = {}, CM = {}, CW = {}, CL = {}, CK = {};
  function geo(k, buat) { return CG[k] || (CG[k] = buat()); }
  function bahan(wr, basic) { var k = wr + (basic ? 'b' : 'l'); return CM[k] || (CM[k] = basic ? new THREE.MeshBasicMaterial({ color: wr }) : new THREE.MeshLambertMaterial({ color: wr })); }
  function hash2(a, b) { var h = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + dunSeed) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; }
  function chunkDari(v) { return Math.floor((v + UC / 2) / UC); }
  // wilayah bioma: tiap wilayah selebar 28x28 chunk (1568 satuan) berisi 4 istana dan 6 desa, tepinya bergerigi
  function biomWilayah(rx, rz) { if (petaKunci) return petaKunci; if (rx === 0 && rz === 0) return petaAktif; return BIOMA[hash2(rx * 5 + 31, rz * 7 + 17) % BIOMA.length]; }
  function biomChunk(cx, cz) {
    var rx = Math.floor((cx + 14) / 28), rz = Math.floor((cz + 14) / 28);   // satu bioma = 28x28 chunk
    if (Math.max(Math.abs(cx), Math.abs(cz)) <= 1) return petaAktif;
    if (tercemarDi(cx, cz)) return 'tercemar';
    var h = hash2(cx * 3 + 9, cz * 5 + 1) % 100, sg = (h & 1) ? 1 : -1;
    if (h < 20) rx = Math.floor((cx + 14 + sg) / 28); else if (h < 40) rz = Math.floor((cz + 14 + sg) / 28);
    return biomWilayah(rx, rz);
  }
  // medan: bukit landai di mana-mana, gunung di sebagian wilayah; sekitar kota rata
  function nilai2(a, b) { return hash2(a, b) / 4294967296; }
  function bising(x, z) {
    var ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz; fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
    var a = nilai2(ix, iz), b = nilai2(ix + 1, iz), c = nilai2(ix, iz + 1), d = nilai2(ix + 1, iz + 1);
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  }
  function halus(a, b, x) { var t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
  function tinggiDasar(x, z) {
    var d = Math.hypot(x, z), f = halus(62, 125, d); if (f <= 0) return 0;
    var bukit = (bising(x / 60, z / 60) - 0.5) * 4.2 + (bising(x / 22 + 9, z / 22 + 9) - 0.5) * 0.9;
    var mask = halus(0.5, 0.7, bising(x / 170 + 40, z / 170 + 40)), r = halus(0, 1, 1 - Math.abs(bising(x / 80 + 7, z / 80 + 7) * 2 - 1));
    return (bukit + mask * (3 + 10 * r)) * f;
  }
  // ---------- danau: tempat tinggal Raja Kraken atau Leviathan (satu danau hanya satu penghuni) ----------
  var DANAU = {}, danauBenih = null, R_DANAU = 28;
  function danauPetak(u, v) {
    if (danauBenih !== dunSeed) { DANAU = {}; danauBenih = dunSeed; }
    var k = u + ',' + v; if (k in DANAU) return DANAU[k];
    var h = hash2(u * 53 + 7 + (dunSeed % 997), v * 71 + 13), pasti = u === 1 && v === 1 ? 'Raja Kraken' : u === -1 && v === -1 ? 'Leviathan' : null, r = null, n, x, z;
    if ((u || v) && (pasti || (h % 11 === 0 && Math.max(Math.abs(u), Math.abs(v)) > 1))) {
      for (n = 0; n < 60 && !r; n++) {
        x = Math.round(u * 360 + Math.cos(n * 2.4) * Math.min(100, n * 3)); z = Math.round(v * 360 + Math.sin(n * 2.4) * Math.min(100, n * 3));
        var bebas = !diJalan(x, z, R_DANAU + 2) && [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]].every(function (a) {
          var px = x + a[0] * (R_DANAU + 6), pz = z + a[1] * (R_DANAU + 6);
          return !pemukimanDi(chunkDari(px), chunkDari(pz)).some(function (p) { return Math.max(Math.abs(px - p.x), Math.abs(pz - p.z)) < p.r + 8; });
        });
        if (bebas || (pasti && n === 59)) r = { x: x, z: z, r: R_DANAU, h: tinggiDasar(x, z), bos: pasti || ((h >>> 9) & 1 ? 'Leviathan' : 'Raja Kraken') };
      }
    }
    return (DANAU[k] = r);
  }
  function danauDekat(x, z, lebih) {   // danau yang tepinya berjarak kurang dari "lebih" dari titik x,z
    if (dg) return null; var cu = Math.round(x / 360), cv = Math.round(z / 360), u, v, q;
    for (u = cu - 1; u <= cu + 1; u++) for (v = cv - 1; v <= cv + 1; v++) { q = danauPetak(u, v); if (q && Math.hypot(x - q.x, z - q.z) < q.r + lebih) return q; }
    return null;
  }
  var AIR_DANAU = null;
  function bangunDanau(g, d) {
    AIR_DANAU = AIR_DANAU || new THREE.MeshLambertMaterial({ color: 0x1f78b4, transparent: true, opacity: 0.82, emissive: 0x08304a });
    var air = new THREE.Mesh(new THREE.CircleGeometry(d.r, 48), AIR_DANAU); air.rotation.x = -Math.PI / 2; air.position.set(d.x, d.h + 0.16, d.z); g.add(air);
    var dalam = new THREE.Mesh(new THREE.CircleGeometry(d.r * 0.6, 40), new THREE.MeshBasicMaterial({ color: 0x0b3a63, transparent: true, opacity: 0.55, depthWrite: false })); dalam.rotation.x = -Math.PI / 2; dalam.position.set(d.x, d.h + 0.2, d.z); g.add(dalam);
    var batuG = new THREE.DodecahedronGeometry(1.1, 0), batuM = new THREE.MeshLambertMaterial({ color: 0x7d8590 }), tepi = new THREE.InstancedMesh(batuG, batuM, 70), m = new THREE.Matrix4(), i, a, sk;
    for (i = 0; i < 70; i++) { a = i / 70 * 6.283; sk = 0.6 + (hash2(i, 7) % 100) / 120; m.makeRotationY(i * 2.1); m.scale(new THREE.Vector3(sk, sk * 0.7, sk)); m.setPosition(d.x + Math.cos(a) * (d.r + 0.6), d.h + 0.2, d.z + Math.sin(a) * (d.r + 0.6)); tepi.setMatrixAt(i, m); }
    tepi.frustumCulled = false; g.add(tepi);
    var daunG = new THREE.CircleGeometry(1.1, 10, 0.4, 5.6), daunM = new THREE.MeshLambertMaterial({ color: 0x3f9a4a, side: THREE.DoubleSide });
    for (i = 0; i < 14; i++) { a = (hash2(i, 31) % 628) / 100; var jr = d.r * (0.62 + (hash2(i, 41) % 30) / 100), daun = new THREE.Mesh(daunG, daunM); daun.rotation.x = -Math.PI / 2; daun.rotation.z = a * 3; daun.position.set(d.x + Math.cos(a) * jr, d.h + 0.24, d.z + Math.sin(a) * jr); g.add(daun); }
  }
  // ---------- Pohon Dunia: pohon voxel raksasa ±100 m, landmark di dekat kota ----------
  var R_POHON = 50, pohonPos = null, pohonBenih = null, pohon = null;
  function tempatPohon() {
    if (pohonBenih === dunSeed && pohonPos) return pohonPos;
    var n, a, d, x, z, ok = null;
    for (n = 0; n < 80 && !ok; n++) {   // cari tempat kosong, diutamakan di depan arah pandang awal
      a = (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 0.16; d = 150 + Math.floor(n / 40) * 70;
      x = Math.round(Math.sin(a) * d); z = Math.round(Math.cos(a) * d);
      var kosong = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]].every(function (s) {
        var px = x + s[0] * R_POHON, pz = z + s[1] * R_POHON;
        return !diJalan(px, pz, 4) && !pemukimanDi(chunkDari(px), chunkDari(pz)).some(function (q) { return Math.max(Math.abs(px - q.x), Math.abs(pz - q.z)) < q.r + 14; });
      });
      if (kosong && !diJalan(x, z, 24)) ok = { x: x, z: z };
    }
    ok = ok || { x: 0, z: 190 }; ok.h = Math.min(3, tinggiDasar(ok.x, ok.z)); pohonBenih = dunSeed; return (pohonPos = ok);
  }
  function dekatPohon(x, z, lebih) { var q = tempatPohon(); return Math.hypot(x - q.x, z - q.z) < R_POHON + (lebih || 0); }
  function buatPohon() {
    var W = { kulit: ['#5c341f', '#6e4128', '#7d4c31', '#4a2917', '#8a573a'], lumut: ['#3b7d23', '#4c962c', '#2e661b'], daun: ['#2a7a20', '#3c9e2b', '#55c436', '#74df46', '#1f5c17'], sulur: ['#3f8f24', '#57ad32', '#2f721b'], batu: ['#79858f', '#96a3ad', '#5e6971', '#aebbc4'], rumput: ['#4ea832', '#68c73f', '#3b8824'] };
    function pilih(a) { return a[(Math.random() * a.length) | 0]; }
    var bahanP = new THREE.MeshLambertMaterial({ color: 0xffffff });   // kabut dibatasi supaya siluetnya tetap tampak dari jauh
    bahanP.onBeforeCompile = function (s) { s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', THREE.ShaderChunk.fog_fragment.replace('fogColor, fogFactor', 'fogColor, fogFactor * 0.6')); };
    var akar = new THREE.Group(), batang = new THREE.Group(), cabang = [], tajuk = [], sulur = [], penghalang = [];
    function voxel(induk, items) {
      if (!items.length) return;
      var im = new THREE.InstancedMesh(geoKotak, bahanP, items.length), o = new THREE.Object3D(), c = new THREE.Color();
      items.forEach(function (it, i) { o.position.set(it[0], it[1], it[2]); o.scale.set(it[3], it[4], it[5]); o.rotation.set(it[7] || 0, it[8] || 0, it[9] || 0); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.set(it[6])); });
      im.frustumCulled = false; induk.add(im);
    }
    function daun(out, cx, cy, cz, r) {
      var n = Math.round(18 + r * 3.2), i;
      for (i = 0; i < n; i++) {
        var th = Math.random() * 6.283, ph = Math.acos(2 * Math.random() - 1), rr = r * (0.35 + Math.random() * 0.65), y = cy + Math.cos(ph) * rr * 0.72, sc = 1.8 + Math.random() * 1.6;
        out.push([cx + Math.sin(ph) * Math.cos(th) * rr, y, cz + Math.sin(ph) * Math.sin(th) * rr, sc, sc * 0.88, sc, y > cy + r * 0.2 ? pilih(W.daun.slice(1, 4)) : pilih(W.daun)]);
      }
    }
    var kayu = [], detail = [], y, i, s, t;
    for (y = 3; y <= 52; y += 2.6) {
      t = (y - 3) / 49; var lebar = Math.max(0, 1 - t * 3.8), r = 7.2 * (1 - t * 0.45) + lebar * 7.2 + Math.sin(y * 0.35) * 0.45, sirip = lebar > 0.1 ? 13 : 9;
      kayu.push([0, y, 0, r * 1.45, 2.96, r * 1.45, pilih(W.kulit), 0, (Math.random() - 0.5) * 0.08]);
      for (i = 0; i < sirip; i++) { var a = i / sirip * 6.283 + y * 0.03, rf = r * (0.86 + Math.sin(i * 2.3 + y * 0.12) * 0.18); kayu.push([Math.cos(a) * rf, y + (Math.random() - 0.5) * 0.6, Math.sin(a) * rf, r * 0.62, 2.9 * (0.9 + Math.random() * 0.25), r * 0.55, pilih(W.kulit), 0, -a + Math.PI / 2]); }
    }
    for (i = 0; i < 12; i++) {   // akar besar menjalar
      var ang = i / 12 * 6.283 + (Math.random() - 0.5) * 0.16, pj = 20 + Math.random() * 18;
      for (s = 0; s < 9; s++) {
        t = s / 8; var jr = 7 + t * pj, ca = ang + Math.sin(t * 3.2 + i) * 0.18, x = Math.cos(ca) * jr, z = Math.sin(ca) * jr, yy = Math.max(0.6, 9.5 * Math.pow(1 - t, 1.8) + 0.6), tb = 3.1 * (1 - t * 0.68), sl = pj / 9 * 1.25;
        kayu.push([x, yy, z, tb, tb * 0.85, sl, pilih(W.kulit), 0, -ca + Math.PI / 2, 0.12 * (1 - t)]);
        if (s > 1 && Math.random() < 0.48) detail.push([x, yy + tb * 0.45, z, tb * 0.9, 0.75, sl * 0.8, pilih(W.lumut)]);
        if (jr > 15 && yy > 1.2 && s < 7) penghalang.push({ x: x, z: z, r: tb * 0.55 });
      }
    }
    voxel(batang, kayu);
    function cabangBesar(pivotY, az, pj, angkat, tebal, sk, nSulur) {
      var pv = new THREE.Group(), r0 = 4.2 * (1 - pivotY / 105), b = [], c = [], v = [], tx = 0, ty = 0, tz = 0;
      pv.position.set(Math.cos(az) * r0, pivotY, Math.sin(az) * r0); pv.rotation.y = -az; batang.add(pv);
      for (var s = 0; s <= 9; s++) {
        var t = s / 9, x = t * pj, yy = Math.sin(t * Math.PI * 0.85) * angkat + t * angkat * 0.25, z = Math.sin(t * 2.5 + az) * 1.6 * t, w = tebal * (1 - t * 0.58); tx = x; ty = yy; tz = z;
        b.push([x, yy, z, pj / 9 * 1.22, w, w * 0.95, pilih(W.kulit), 0, 0, Math.cos(t * Math.PI * 0.85) * 0.32]);
        if (s >= 3 && s <= 7 && s % 2 === 1) {
          var sisi = s % 4 === 1 ? 1 : -1, sp = 6 + Math.random() * 5, ex = x + sp * 0.55, ez = z + sisi * sp, ey = yy + 1.5 + Math.random() * 2.2;
          for (var k = 1; k <= 3; k++) { var kt = k / 3; b.push([x + (ex - x) * kt, yy + (ey - yy) * kt, z + (ez - z) * kt, w * (1 - kt * 0.45) * 1.1, w * (1 - kt * 0.45), sp * 0.42, pilih(W.kulit), 0, sisi * 0.75, 0.18]); }
          daun(c, ex, ey + 1.2, ez, 3.2 * sk);
        }
      }
      daun(c, tx + 1.5, ty + 2.4, tz, 6.2 * sk); daun(c, tx * 0.65, ty + 3.8, tz + 2.2, 4.6 * sk); daun(c, tx * 0.75, ty + 2.2, tz - 2.6, 4.4 * sk);
      for (var n = 0; n < nSulur; n++) {
        var vt = 0.35 + Math.random() * 0.6, vx = vt * pj, vy = Math.sin(vt * Math.PI * 0.85) * angkat - 0.8, vz = (Math.random() - 0.5) * 6, seg = Math.max(4, Math.round((7 + Math.random() * 12) / 1.15));
        for (var j = 0; j < seg; j++) v.push([vx + Math.sin(j * 0.55 + vx) * 0.35, vy - j * 1.15, vz + Math.cos(j * 0.4) * 0.18, 0.72 + (j % 2) * 0.14, 1.15, 0.72 + ((j + 1) % 2) * 0.14, pilih(W.sulur)]);
      }
      voxel(pv, b);
      var gc = new THREE.Group(), gv = new THREE.Group(); voxel(gc, c); voxel(gv, v); pv.add(gc); pv.add(gv);
      tajuk.push({ g: gc, f: Math.random() * 6.283 }); sulur.push({ g: gv, f: Math.random() * 6.283 }); cabang.push({ g: pv, f: Math.random() * 6.283, a: 0.025 + Math.random() * 0.02 });
    }
    [[42, 0.2, 34, 15, 4.2, 1.25, 8], [45, 1.634, 33, 14, 4.0, 1.2, 7], [48, 3.299, 35, 14, 4.1, 1.25, 8], [50, 4.838, 32, 15, 3.9, 1.15, 7], [56, 0.82, 28, 16, 3.5, 1.1, 6], [58, 2.25, 29, 16, 3.6, 1.15, 6], [60, 3.85, 27, 15, 3.4, 1.1, 6], [62, 5.45, 26, 15, 3.4, 1.05, 5]].forEach(function (c) { cabangBesar.apply(null, c); });
    var pucuk = [], mahkotaD = [];
    for (i = 0; i < 5; i++) {
      var an = i / 5 * 6.283 + 0.3;
      for (s = 0; s < 6; s++) { t = s / 5; var w = 3.2 * (1 - t * 0.5); pucuk.push([Math.cos(an) * (1.5 + t * 13), 66 + t * 24, Math.sin(an) * (1.5 + t * 13), w, 4.4, w, pilih(W.kulit), Math.sin(an) * 0.2, 0, -Math.cos(an) * 0.2]); }
      daun(mahkotaD, Math.cos(an) * 14, 90 + (i % 2) * 5, Math.sin(an) * 14, 9.2);
    }
    daun(mahkotaD, 0, 95, 0, 11.5); daun(mahkotaD, 6, 92, 5, 8.5); daun(mahkotaD, -6, 93, -5, 8.5);
    voxel(batang, pucuk); var gm = new THREE.Group(); voxel(gm, mahkotaD); batang.add(gm); tajuk.push({ g: gm, f: 1.7, pucuk: true });
    [[24, 26, 4.5], [-22, 30, 4], [34, -12, 5.2], [-32, -16, 4.8], [14, 42, 3.8], [-16, 45, 4.2], [44, 22, 5.5], [-42, 18, 5], [8, -38, 4.4], [-10, -36, 4.6]].forEach(function (q) {
      for (var k = 0; k < 4; k++) detail.push([q[0] + (Math.random() - 0.5) * q[2] * 0.9, 0.5 + Math.random() * q[2] * 0.25, q[1] + (Math.random() - 0.5) * q[2] * 0.9, q[2] * (0.55 + Math.random() * 0.5), q[2] * (0.4 + Math.random() * 0.45), q[2] * (0.55 + Math.random() * 0.5), pilih(W.batu), 0, Math.random() * 3.14]);
      penghalang.push({ x: q[0], z: q[1], r: q[2] * 0.6 });
    });
    for (i = 0; i < 110; i++) {
      var aa = Math.random() * 6.283, dd = 17 + Math.random() * 32, semak = Math.random() < 0.42, u = semak ? 1.2 + Math.random() * 1.6 : 0.7 + Math.random() * 0.9;
      detail.push([Math.cos(aa) * dd, u * 0.4, Math.sin(aa) * dd, semak ? u : 0.45, semak ? u * 0.8 : u, semak ? u : 0.45, pilih(W.rumput), 0, Math.random() * 3.14]);
    }
    voxel(akar, detail); akar.add(batang);
    var papan = labelSarang('🌳 Pohon Dunia', '#7dff8a'); papan.position.set(0, 20, -19); akar.add(papan);
    scene.add(akar);
    return { g: akar, batang: batang, cabang: cabang, tajuk: tajuk, sulur: sulur, penghalang: penghalang, t: 0, disapa: false };
  }
  function perbaruiPohon(dt) {
    var q = tempatPohon(), d = Math.hypot(P.x - q.x, P.z - q.z), tampak = !dg && d < 280;
    if (!pohon) { if (!tampak) return; pohon = buatPohon(); camera.far = 420; camera.updateProjectionMatrix(); }
    pohon.g.visible = tampak; if (!tampak) return;
    pohon.g.position.set(q.x, q.h, q.z); pohon.t += dt; var t = pohon.t;
    pohon.batang.rotation.z = Math.sin(t * 0.42) * 0.004; pohon.batang.rotation.x = Math.cos(t * 0.35) * 0.003;
    pohon.cabang.forEach(function (c) { c.g.rotation.z = Math.sin(t * 0.95 + c.f) * c.a; c.g.rotation.x = Math.cos(t * 0.72 + c.f) * c.a * 0.65; });
    pohon.tajuk.forEach(function (c) { var p = 1 + Math.sin(t * 1.35 + c.f) * 0.022; c.g.scale.set(p, 1 + Math.sin(t * 1.1 + c.f) * 0.016, p); });
    pohon.sulur.forEach(function (c) { c.g.rotation.z = Math.sin(t * 1.65 + c.f) * 0.09; c.g.rotation.x = Math.cos(t * 1.35 + c.f) * 0.06; });
    if (!pohon.disapa && d < R_POHON) { pohon.disapa = true; angkaDamage(P.x, 4, P.z, '🌳 Pohon Dunia', 'kritis'); sfx('naik'); }
  }
  // batang, akar, dan batu di sekitar pohon tidak bisa ditembus
  function dorongPohon(o, r) {
    if (dg) return; var q = tempatPohon(), dx = o.x - q.x, dz = o.z - q.z, d = Math.hypot(dx, dz);
    if (d > R_POHON + 6) return;
    if (d < 16 + r) { var a = d > 0.01 ? dx / d : 0, b = d > 0.01 ? dz / d : 1; o.x = q.x + a * (16 + r); o.z = q.z + b * (16 + r); return; }
    if (pohon) pohon.penghalang.forEach(function (p) { var ex = o.x - q.x - p.x, ez = o.z - q.z - p.z, e = Math.hypot(ex, ez), m = p.r + r; if (e < m && e > 0.01) { o.x += ex / e * (m - e); o.z += ez / e * (m - e); } });
  }
  function tinggiDi(x, z) {
    if (dg) return 0;
    var h = tinggiDasar(x, z), s = infoSarang(chunkDari(x), chunkDari(z)), pm = pemukimanDi(chunkDari(x), chunkDari(z)), i, q, jd;
    for (i = 0; i < pm.length; i++) { q = pm[i]; jd = Math.max(Math.abs(x - q.x), Math.abs(z - q.z)); if (jd < q.r + 12) h = q.h + (h - q.h) * halus(q.r + 1, q.r + 12, jd); }
    if (s) { var dd = Math.hypot(x - s.x, z - s.z); if (dd < s.r + 11) h = s.h + (h - s.h) * halus(s.r, s.r + 11, dd); }
    var dn = danauDekat(x, z, 16); if (dn) h = dn.h + (h - dn.h) * halus(dn.r + 2, dn.r + 16, Math.hypot(x - dn.x, z - dn.z));
    var pn = tempatPohon(), jp = Math.hypot(x - pn.x, z - pn.z); if (jp < R_POHON + 18) h = pn.h + (h - pn.h) * halus(R_POHON, R_POHON + 18, jp);
    for (i = 0; i < pm.length; i++) { q = pm[i]; jd = Math.max(Math.abs(x - q.x), Math.abs(z - q.z)); if (jd < q.r + 1 + GRID) h = q.h; }
    return h;
  }
  function biomDi(x, z) { return biomChunk(chunkDari(x), chunkDari(z)); }
  function hijau(c) { return c.g > c.r * 1.12 && c.g > c.b * 1.25; }
  function warnaPetak(bm, par) { var k = bm + par; if (!CW[k]) { var t = temaBiom(bm); CW[k] = new THREE.Color(warna(par ? t.tanah2 : t.tanah, '#6aa84f')); } return CW[k]; }
  function warnaLangit(bm) { return CL[bm] || (CL[bm] = new THREE.Color(warna(temaBiom(bm).langit, '#8ecae6'))); }
  function warnaKabut(bm) { return CK[bm] || (CK[bm] = new THREE.Color(warna(temaBiom(bm).kabut, '#b7e0f2'))); }
  // satu lapis hiasan: n benda tersebar acak dalam satu chunk; fn(s) memberi skala {x,y,z} dan tinggi dasar h
  var sarangKini = null;
  function lapis(grup, ox, oz, g, wr, n, fn, basic, geser) {
    var im = new THREE.InstancedMesh(g, bahan(wr, basic), n), m = new THREE.Matrix4(), i, x, z, o, dekat;
    im.frustumCulled = false;
    for (i = 0; i < n; i++) {
      x = rnd(-UC / 2, UC / 2); z = rnd(-UC / 2, UC / 2); o = fn(rnd(0.8, 1.6), i);
      dekat = ox === 0 && oz === 0;   // chunk awal berisi kota
      var wx = ox + x + (geser ? geser.x : 0), wz = oz + z + (geser ? geser.z : 0), gy = dekat ? 0 : tinggiDi(wx, wz);
      if (!dekat && sarangKini && Math.hypot(wx - sarangKini.x, wz - sarangKini.z) < sarangKini.r + 2) dekat = true;   // kosongkan area sarang
      if (!dekat && danauDekat(wx, wz, 3)) dekat = true;
      if (!dekat && pemukimanMuat(wx, wz, 3)) dekat = true;
      if (!dekat && dekatPohon(wx, wz, 2)) dekat = true;   // kosongkan lahan Pohon Dunia
      if (!dekat && diJalan(wx, wz, 1.5)) dekat = true;   // jalan bebas pohon dan batu
      if (!dekat && gy > 14 && g !== CG.batu) dekat = true;
      if (!dekat && o.maxH && gy > o.maxH) dekat = true;   // puncak gunung hanya berbatu
      if (dekat) m.makeScale(0, 0, 0); else m.makeScale(o.x, o.y, o.z);
      m.setPosition(wx, gy + o.h + (geser ? geser.y : 0), wz); im.setMatrixAt(i, m);
    }
    grup.add(im); return im;
  }
  // memutar ulang urutan acak yang sama, supaya lapisan kedua (atap, tajuk pohon) tepat di atas lapisan pertama
  function lapisPasang(buat) { var simpan = rng, nilai = [], idx = 0; rng = function () { var v = simpan(); nilai.push(v); return v; }; buat(); rng = function () { return nilai[idx++ % nilai.length]; }; return function (buat2, tetap) { idx = 0; buat2(); if (!tetap) rng = simpan; }; }
  // ---------- rawa: kolam dangkal berair, teratai, alang-alang, kayu tumbang, dermaga rusak, pohon mati, kunang-kunang ----------
  var AIR_RAWA = null, KOLAM_UJI = [];
  function kolamRawa(g, ox, oz) {
    if (ox === 0 && oz === 0) return;
    AIR_RAWA = AIR_RAWA || new THREE.MeshLambertMaterial({ color: 0x123a30, transparent: true, opacity: 0.88, emissive: 0x08201a });
    var dft = {}, q = new THREE.Quaternion(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), nk = 2 + Math.floor(rng() * 3), a, i, j;
    function taruh(k, buat, wr, basic, x, y, z, sx, sy, sz, ry) {
      var d = dft[k] || (dft[k] = { buat: buat, wr: wr, basic: basic, m: [] }); q.setFromAxisAngle(Y, ry || 0); P3.set(x, y, z); S3.set(sx, sy, sz); d.m.push(new THREE.Matrix4().compose(P3, q, S3));
    }
    var gSil = function () { return new THREE.CylinderGeometry(1, 1, 1, 8); }, gKt = function () { return new THREE.BoxGeometry(1, 1, 1); }, gBt = function () { return new THREE.DodecahedronGeometry(1, 0); };
    for (a = 0; a < nk; a++) {
      var cx = ox + rnd(-19, 19), cz = oz + rnd(-19, 19), r = rnd(6, 11), gy = Math.min(tinggiDi(cx, cz), tinggiDi(cx + r * 0.8, cz), tinggiDi(cx - r * 0.8, cz), tinggiDi(cx, cz + r * 0.8), tinggiDi(cx, cz - r * 0.8));
      if (gy > 2.2 || pemukimanMuat(cx, cz, r + 3) || diJalan(cx, cz, r + 1) || danauDekat(cx, cz, r + 3) || (sarangKini && Math.hypot(cx - sarangKini.x, cz - sarangKini.z) < sarangKini.r + r + 3)) continue;
      var wy = gy + 0.12, ang, rr, x, z, h;
      KOLAM_UJI.push([cx, cz, r]);
      taruh('air', null, 0, false, cx, wy, cz, r, 0.2, r, 0);   // air
      for (i = 0; i < 9; i++) {   // teratai
        ang = rnd(0, 6.283); rr = rnd(0.1, 0.8) * r; x = cx + Math.cos(ang) * rr; z = cz + Math.sin(ang) * rr; var sz = rnd(0.45, 0.8);
        taruh('pad', gSil, 0x2a7a3a, false, x, wy + 0.12, z, sz, 0.06, sz, rnd(0, 3));
        if (rng() < 0.28) taruh('bunga', gKt, 0xffaacc, true, x, wy + 0.26, z, 0.22, 0.2, 0.22, 0);
      }
      for (i = 0; i < 16; i++) {   // alang-alang di tepi
        ang = rnd(0, 6.283); rr = r * rnd(0.85, 1.12); x = cx + Math.cos(ang) * rr; z = cz + Math.sin(ang) * rr; h = rnd(1.3, 2.8);
        taruh('alangA', gKt, 0x3a5a2a, false, x, tinggiDi(x, z) + h / 2, z, 0.09, h, 0.09, 0);
        if (i % 2) taruh('alangUj', gKt, 0x5a3a1a, false, x, tinggiDi(x, z) + h + 0.1, z, 0.14, 0.38, 0.14, 0);
      }
      for (i = 0; i < 3; i++) {   // batu berlumut
        ang = rnd(0, 6.283); rr = r * rnd(0.6, 1.0); x = cx + Math.cos(ang) * rr; z = cz + Math.sin(ang) * rr; var br = rnd(0.5, 1.1);
        taruh('batuA', gBt, 0x4a5a4a, false, x, wy + br * 0.25, z, br * 1.2, br * 0.8, br, rnd(0, 3));
        taruh('lumutB', gKt, 0x2a5a1a, false, x, wy + br * 0.85, z, br * 0.7, 0.1, br * 0.7, 0);
      }
      ang = rnd(0, 6.283); rr = r * rnd(0.2, 0.6); x = cx + Math.cos(ang) * rr; z = cz + Math.sin(ang) * rr;   // kayu tumbang
      taruh('kayu', gKt, 0x2a1a0a, false, x, wy + 0.1, z, rnd(3, 4.5), 0.5, 0.5, rnd(0, 3)); taruh('lumutB', gKt, 0x2a4a1a, false, x, wy + 0.4, z, 2, 0.1, 0.4, 0);
      for (i = 0; i < 2; i++) {   // pohon mati di dalam air
        ang = rnd(0, 6.283); rr = r * rnd(0.3, 0.75); x = cx + Math.cos(ang) * rr; z = cz + Math.sin(ang) * rr; h = rnd(1.1, 1.6);
        taruh('batangAir', function () { return new THREE.CylinderGeometry(0.22, 0.42, 6, 6); }, 0x2a1a0a, false, x, wy + 3 * h - 0.2, z, h, h, h, 0);
        taruh('lumutAir', gKt, 0x2a4a1a, false, x, wy + 1.5 * h, z, 0.75 * h, 1.3 * h, 0.75 * h, 0);
        taruh('cabangAir', function () { return new THREE.CylinderGeometry(0.08, 0.2, 3.2, 5); }, 0x1a0a05, false, x, wy + 7.4 * h - 0.2, z, h, h, h, 0);
      }
      if (rng() < 0.4) {   // dermaga rusak
        ang = rnd(0, 6.283); var ux = Math.cos(ang), uz = Math.sin(ang), dx0 = cx + ux * r * 0.95, dz0 = cz + uz * r * 0.95;
        for (i = 0; i < 6; i++) taruh('papan', gKt, i % 2 ? 0x3a2a1a : 0x1a0f05, false, dx0 - ux * i * 0.45, wy + 0.4, dz0 - uz * i * 0.45, 1.2, 0.15, 0.35, -ang + 1.5708);
        for (i = 0; i < 3; i++) { taruh('tiang', gKt, 0x1a0f05, false, dx0 - ux * (i * 0.9 + 0.2) - uz * 0.5, wy - 0.2, dz0 - uz * (i * 0.9 + 0.2) + ux * 0.5, 0.18, 1.4, 0.18, 0); taruh('tiang', gKt, 0x1a0f05, false, dx0 - ux * (i * 0.9 + 0.2) + uz * 0.5, wy - 0.2, dz0 - uz * (i * 0.9 + 0.2) - ux * 0.5, 0.18, 1.4, 0.18, 0); }
      }
      for (i = 0; i < 6; i++) { ang = rnd(0, 6.283); rr = r * rnd(0, 1.1); taruh('kunang', gKt, 0xddaa44, true, cx + Math.cos(ang) * rr, wy + rnd(1, 3.5), cz + Math.sin(ang) * rr, 0.1, 0.1, 0.1, 0); }
    }
    for (var k in dft) {
      var d = dft[k], geom = k === 'air' ? geo('airRawa', function () { return new THREE.CylinderGeometry(1, 1, 1, 20); }) : geo('rw_' + k, d.buat), im = new THREE.InstancedMesh(geom, k === 'air' ? AIR_RAWA : bahan(d.wr, d.basic), d.m.length);
      im.frustumCulled = false; for (j = 0; j < d.m.length; j++) im.setMatrixAt(j, d.m[j]); g.add(im);
    }
  }
  // ---------- pohon voxel raksasa (bentuk dipanggang dari demo "7 Pohon Voxel Raksasa") ----------
  var POHON_DATA = {"sakura":{"p":[[3021328,0],[4860957,0],[6043684,0],[7029290,0],[3809814,0],[15292052,1],[16759001,1],[16214694,1],[16765160,1],[16751816,1],[16744118,1]],"d":"fwCAAH8AfwF/AIECgAB/A4AAgAGAAIEBgQB/AIEAgAKBAIEBfwGABH8BfwCAAX8EgAGABIABgQCBAYAEgQGBA38BgQCBAX8EfwKAA4ACfwCAAoAEgAKBBIECfwKBAoADgQKBBIICgAB/A4AAgAN/A4ADgAGAA4ECgQN/BIEDgACBA4EDggOABH8EgASABH8DgASAAIAEgQGBBH8AgQSAAoEEgQKCBIADgAWABIAFgQOABX8CgQV/AIEFgAKBBYEAgAaABIAGfwGABoECgQZ/AIEGgAKBBoEAfwaABH8HgAKAB38BgAeAAoAHgQKBB4ABfwiAAYAIfwCACIAEgAiBAIEIgAJ/CH8EfwiBAX8JgAJ/CX8AfwmBAoAJfwKACYAEgAmBAX8KgAJ/Cn8BfwqBBIAKfwGACoAEgAqBAIEKgAB/C4ABgAuAAoALfwKAC4EAgQuAAn8MgAGADIABgAx/BIAMgQSBDIABgA2ABIAOgACADoEDggGAAYIAgAODAIAAgQGCAYEAggGCAIIAggCDA4MAgwKAAYICgACCBIAAgwR/AYIBfwCCBH4AggR+AIMEfgGAAX4AgAN9AIADfgF/AX4AfwB9AH4EgAF+A38AfgOBAX4AgAB+BIEAfgGBAH0BggF/AoIAfwCDAH4AfgqAAH4KgQJ+C4AAfQuAA34LgQR9C4ECfAuBA3wLgAR8DIEDfAyAA30MgQN7DIEBfAyCAHsMggJ6DYEEew2BBHsNggB6DYIBfQyCBH0NggJ8DYIBfA2DAXwOgwF7DoMEgQp/AIIKfwGCCoAAgQt/A4ILfwOCC4ACgwuAAIMLfwSEC38Cgwx/AoQMfwOEDIAAhAx+AIUMfwGFDH4EhQ1/BIUNfgKGDX8Ahg1+BIUMgAOFDYAEhg2AA4cNgAKIDn8CgAyCAYEMgQOBDIIDgA2CAYANgQOBDYIDgA2DA4ENgwOBDYQAgA6DBIEOgwOBDoQBgA6EAoEOhQOBD4UEgg6EA4IPhQGDD4UEgxCGBH8LfwGAC34Cfwx/AIAMfgF/DH4Cfw1+AH8NfQKADX4AgA19AH4NfQN/DXwCfg18AX4OfAB/DnwEfw59AH4OewR+D3sBgA5+A4AOfQSAD30EgA98AIAQfAR/DYABfw1/AH4NgAB+DoABfg5/BH8OgAJ/Dn8Dfg9/BH4PgAR9D38Afg9+An0PfgF8EH4DexF+BH4QfwR+EX8EfhJ/A30SfwR9En4BgQ2ABIENgQCBDoACgQ6BAoIOgAKCDoEDgQ+BAYIPgASCD4ECgw+BA4MPgASDD4IBgxCBAIQQggSEEYIAhRGCA4MQggGFEYMAhhKDAocSgwB3DYEFdw2DBXcNggZ3DoEHdw6DB3gMgQh4DIIIeA2BB3gNgwd4DYIJeA2ACHgOgQV4DoIJeA6DB3gPgQh4D4IIeAyDBXgNhAd4DoAHeA6EBXgPgAZ4D4MGeQyCB3kMgwh5DIAFeQyBB3kNgAZ5DYMKeQ2EBXkOgAd5DoMJeQ6EBnkPgAZ5D4EJeQ+CCXkPgwd5DX8GeQ5/B3kPhAV6C4EGeguCBnoMgAV6DIEHegyCB3oMgwp6DIQIeg1/B3oNgAp6DYQKeg6EB3oOfwV6DoAHeg+AB3oPgwp6D4EHeg+CB3oNhQh7C4IFewyAB3sMgwl7DX8Hew2ACXsNhAd7Dn8Iew6ECHsOgAp7D4AHew+EBXsPgQl7D4IKew+DB3sNgwd8DIMKfA2ABXwNhAZ8DoAIfA6EBXwPgAV8D4EJfA+CCXwPgwd8DYEJfA6BB3wOggl9DYEGfQ2DBX0NgAd9DoEFfQ6CB30Ogwd9D4EIfQ+CBYMNfgWDDX8Igw5+B4MOfweEDX4FhA1/CIQNgAaEDX0HhA59CIQOfgeEDn8KhA6ABoQPfgaED38HhA18BoQPfQiFDH0HhQ19CYUNfAeFDYEIhQ58CIUOfQqFDoAJhQ6BBYUPfQiFD34KhQ9/CoUPgAaFDHwHhQ98CIULfgaFC38Ihgt+BoYLfwWGDH0Ihgx+CYYMfwmGDIAFhg18BYYNgQeGDnwGhg6BBYYOgAqGD30Hhg+ACoYPfgmGD38Hhgx8BoYOeweHC38Ihwx9BocMfgeHDH8KhwyACIcMfAeHDXwIhw2BCIcNewWHDnwHhw6BB4cOgAeHD30Jhw+AB4cPfgeHD38Hhwt+BocPfAeIDH0IiAx+BYgMfwmIDIAIiAx8B4gNfQeIDYAHiA2BBYgNfAeIDnwHiA6ACYgOgQWID3wFiA99B4gPgAqID34GiA9/B4gOfQqIDX8JiA5+CokMfgeJDH8GiQ1+BYkNgAiJDX0IiQ1/CokOfgmJDn8JiQ6ACIkPfgiJD38Ifg+FCH8PhAZ/D4YFfw+FBX8QhAZ/EIUGfxCGBn8OhAV/DoUFfw+HCH8RhAd/EYUGfxGGBYAOhQiADoYFgA+ECYAPhgeAD4MFgA+HB4AQgwiAEIQKgBCGCYAQhwmAEYQFgBGFCoARhgiADocGgBGDBoAPiAWBDoYFgQ6HB4EPgweBD4cIgQ+ICIEQiAeBEIMFgRCHBYERgweBEYQHgRGGCYERhwaBEYUKgQ2FBoIOhQmCDoYFgg6DCIIOhwiCD4MGgg+HBYIPiAeCEIMIghCIBYIQhwWCEYMHghGEB4IRhgmCEYcGghGFCYMOhAiDDoUFgw6DBoMOhgeDDocFgw+DCoMPhweDEIMIgxCHB4MRgweDEYQHgxGFCoMRhgeDEYcIgw+ECYMPhgmDEIQJgxCFCYQPhAWED4UFhA+GBoQQhQiEEIYGhBCEBnsPewV8D3sHfA96B3wPfAV8D30FfA57BnwOfAh8EHoGfBB7BXwQfAl8EH0FfQ56CH0Oewh9DnwHfQ59CX0PeQZ9D3oFfQ99CX0QegZ9EHsKfRB8CX0QfQd9DXsIfRB5Bn0Qfgd9EXsGfg17BX4OegZ+Dn0Jfg5+CH4PeQh+EHkHfhB6B34QfQp+EHsJfhB8B34Regh+EXsGfhF8B34Negh+DnkIfhB+B34RfQh/DXoIfw17B38OeQZ/DnoHfw5+B38PeQZ/D34JfxB5Bn8Qegp/EH0JfxB+B38RegV/EXsJfxF8BX8Oewl/EHsHfxB8CoANewWADXwHgA56BYAOewqADnwJgA96CoAPfgWAD3kGgBB6B4AQfQqAEHsKgBF7CIAPewqBD3oFgQ97BoEPfAeBD30FgRB7BoEQfAZ5EX0HeRF+BXkRfwd5En0FeRJ+BnkQfQh5En8FehB+CHoQfwh6EH0HehF8BXoRfQp6EX8KehGAB3oSfAZ6En0JehJ/CXoSgAZ6En4Heg9+CHoQfAh6EIAFehN+CHsPfQZ7D34Hew9/CHsQfAV7EH0FexB/CXsQgAZ7EXwIexGACnsSfAp7EoAKexJ9B3sSfwd7E34HexN/CHsTfQV8D34HfBB/B3wQgAd8EXwJfBGACXwSfAZ8EoAHfBJ9CnwSfwl8E34FfBN/BXwTfQZ9EH8FfRCABn0RfAp9EYAHfRJ8Bn0SgAd9En0KfRN+B30RfQl9EX8KfhF+CX4SfQh+En4HgxGBCIMRggWDEoEGgxKCBoMSgwaDEoQFgxOCCIMRgAeDEoAHhBCBCIQQgwqEEYAHhBGBCoQRgwqEEYQFhBKACoQShAeEEoEHhBKDCoQTgQiEE4IHhBODCoQQgAaFEIIFhRCDB4UQgAiFEIEHhRGABoURhAqFEoAHhRKECoUShQWFE4EHhRODCYUThAeFE4IFhRGFBoUQhAeFE4AFhhCBBoYQgwWGEYAIhhGEB4YSgAeGEoQIhhOAB4YTgQaGE4MJhhOCBYYQggWGEYEHhhGDCYYSgQeHEIEHhxCCBocQgweHEYEIhxGCB4cRgwmHEYQHhxGABYcSgAaHEoEKhxKEBYcSggqHE4IHiBGCBogRgweIEoEFiBKCBYgSgwh9E4AHfROBB34SgAV+EoEIfhN/CH4TgAZ+E4EHfhOCBX4UgQV+EoIFfhN+B34Tgwd+FH8IfhSACn4Uggd+EYAFfhKDB38RgAh/En8GfxKACX8SgQl/EoIGfxJ+Bn8SgwZ/E34GfxODB38Tfwd/FH4FfxR/B38Uggd/FIMFfxSACn8UgQl/EYEIgBF/BoARgAeAEYEFgBJ/BoASggeAEoMIgBJ+BoATfgWAE4MHgBR+BoAUgwWAFH8GgBSCB4AUgAWAFIEFgBGCB4ERfwaBEYAFgRGBCIERggiBEn8HgRKAB4ESgQeBEoIHgRJ+BoESgwiBE34HgRODCoEUfwqBFIIJgRSAB4EUgQeBE38JghGAB4ISgAeCEoEKghJ/CYISggmCEn4GghKDBoITfgiCE38KghOCCYITgweCFH8FghSAB4IUggqCFIEKghOACYITgQqDEn8IgxOABoMTgQmDFIAFgxSBCHsQggV7EIMHexGCB3sRgwV8EIIKfBCDB3wQhAh8EIEHfBGCCnwRgwp8EYQHfBKDB3wPhAd8EYEGfBKCB30Pgwp9D4QHfRCBBX0QhAZ9EYEIfRGECH0SgQV9EoIHfRKDCn0ShAZ9EIUGfg+DBn4Pggl+D4EGfg+EB34QgAd+EIEJfhCEB34QhQd+EYEKfhGFCH4RhAV+EoQFfw+CBn8PgwZ/EIEGfxGCB38Rgwd/EIIHfxCDB4AQggaBEH0FgRB+B4ERfQiBEX4GgQ9+BYEQfwaCD30Hgg9+BoIPfwaCEHwHghB/CoIRfAiCEX8KghF9B4IRfgqCEn0Hgg98CIISfAaDD34Fgw98BoMPfQqDD38HgxB8B4MQfwmDEHsIgxCACIMRfAqDEX8HgxJ8BYMSfQeDEn4HgxF7BYQPfAaEEHwFhBB/CIQQewWEEXwIhBF/BYQSfQaEEn4KhBJ/BYQRfQeEEX4HhRB8CIUQfQqFEH4HhRB/CIURfAiFEX0JhRF+CYURfwWFEn4Ggg2AB4IMgAmED4IHhA2CB4ULgweFCoMHhAmDCYUIgwmDDYQJhA2EB4QMhAmDDIQJgwuEB4MKhAeDCYQHgQyDB4ELgwmBCoMHgAqDCYAJgweBCYMJgAuCCYAKggmACYIJfw2CCX8Lggl/CoIJfw6DB38Ngwd+DIMHfguDCXsLgwl8C4IHfAqCB3wJggd8CIIHfgyAB3wOfwd8DX8JfA5+B3wNfgd8DH4JfQ1+CX4Mewl9DHsHgAx7B4ALewd/C3sJfwp7B4AKewmACXsHgQ17B4EMewmCDHsHgQt7B4EKeweBCXsJgQ19CYINfQeCDH0JgQx9B4ELfQmBCn0Jgw18B4MMfAmDC3wHggp8CYIJfAeDCXwJgwt9B4YKfgeFC4AJhQqACYQJgAmFCIAJ"},"ek":{"p":[[7688235,0],[4007185,0],[6504224,0],[3021322,0],[5124376,0],[9166938,1],[4034086,1],[8048968,1],[3110173,1],[6537020,1],[5154866,1],[4624170,1],[6273080,1]],"d":"fgCAAH4AfwF+AIECfwB+AH8AfwF/AIADfwCBA38AggKAAH4CgAB/AIAAgASAAIEEgACCAYEAfgCBAH8BgQCAAoEAgQSBAIIBggB/A4IAgACCAIEDfgGAAX4BfwR+AYEDfwF+AH8BfwN/AYABfwGBA38BggSAAX4AgAF/AYABgAGAAYEDgAGCBIEBfgOBAYABgQGBAIEBggSBAX8EggF/AIIBgAGCAYEBfgJ/AX4CgAN+AoEEfwJ/A38CgAN/AoEBfwJ+AX8CggKAAn4AgAJ/A4ACgAGAAoEBgAKCA4ECfwKBAoAAgQKBAYICfwKCAoADggKBBIECggR+A38AfgOAAn8DfwJ/A4ABfwOBAn8DfgB/A4ICgAN+AIADfwKAA4AEgAOBAoADggSBA34AgQN/AYEDgAOBA4EAgQOCAYIDfwCCA4ABggOBBH4DgQN+BH8AfgSAAn4EgQJ/BH8EfwSABH8EgQJ/BH4DfwSCAYAEfgGABH8CgASAA4AEgQSABIIAgQR+AIEEfwKBBIACgQSBAoEEggSCBH8CggSAAYIEgQR+BX8CfgWABH4FgQF/BX8BfwWAA38FgQJ/BX4DfwWCA4AFfgGABX8BgAWAAYAFgQCABYIAgQV+BIEFfwKBBYACgQWBA4EFggCCBYACggWBA38GgAF/Bn8BfwaBA4AGfwGABoABgAaBBIAGfgGABoIDgQZ+AYEGfwSBBoACgQaBA4IGfwOCBoACggaBA34GgAF+B4ADfwd/AH8HgAN/B4EEgAd+AoAHfwSAB4ACgAeBAoAHggSBB38BgQeABIEHgQOCB4ADfgiABH8IfwJ/CIACfwiBAIAIfgOACH8BgAiAAYAIgQOACIICgQh/AoEIgAKBCIEBggiAA38JfwN/CYACfwmBAoAJfwOACYABgAmBBIEJfwCBCYACgQmBAX8KfwF/CoACfwqBAoAKfwCACoABgAqBA4EKfwOBCoAEgQqBAH8LfwR/C4ABfwuBA4ALfwCAC4ACgAuBA4ELfwOBC4ABgQuBAH8MgAR/DH8CfwyBBIAMfwOADIAEgAyBBIEMfwOBDIAAgQyBAH8NgAF/DX8Dfw2BAYANfwCADYABgA2BBIENfwGBDYACgQ2BA38OgAR/Dn8Bfw6BAIAOgAGADoEAgA5/AoEOfwOBDoAEgQ6BAn8PfwB/D4AAfw+BAYAPfwCAD4AEgA+BBIEPfwOBD4AAgQ+BAn8QgAOAEH8CgBCAAoAQgQGBEIAEgwGAAYMBgQODAIADgwCBAIQAgQOCAYICggGDBIMBggKDAYMAggCDBIMAggGDAIMCgAGDBIEBgwKBAIMDgQCEAn8BgwN+AYMDfgCDAX8AgwF/AIQCfgCEA34AhQB+AYIEfgCCAH0AggF9AYADfQGBAnwBgAN9AIACfQCBAHwAgAR7AIABfgF+AH0BfwB9AH8EfQB+A34BfQB+AH0EfwB9A34AfAF+AHsAgAF9AoAAfQKAAHwCggF+BIIBfQCDAX4CggB9BIMAfQSDAHwAgwF/AoMAfwR+DYACfg2BAn0NgAF9DYEAfg2CA30OgAN9DoEDfg6AA34OgQB8DoAEfA6BAXsOgQB7DoIAfA6CAXsPgQR7D4IAfA+BBHwPggN6D4EDeg+CAXkPgQB5D4IEeRCCAHkQgQF4EIIAeRCDAHgQgwN4EYIAeBGDAHkRggF8D4MDfBCDBHwRgwB7EYMBexKDAHsShAJ6EoQEew6AAnsPgAJ6D4AEeQ+AAHkQgAJ4EIABeBGAA3cRgAR3EoABdhKABIINgAOCDX8Cgw2AAoMNfwGDDX4BhA1/AYQNgAKDDn8Agw6AAoQOfwKEDoADhQ5/A4UOgAOEDn4ChQ5+AYUPfwKFD34Ehg9+BIYPfwCHD34Dhw9/AIgPfgCID38BhxB+AIcQfwGIEH4BiBB/BIkQfgSIEX4DiRF+AYUPgASGD4AAhw+AA4cQgAGIEIADiBGABIkRgAGKEYADihKAA4sSgASFEH4AhRB9AoURfQKFEXwChhJ8AIcSfAGAD4ICgQ+CBIAPgwCBD4MDgBCDA4EQgwKAEIQBgRCEA4AQhQSBEIUCgBGEAYARhQOBEYQAgRGFBIEShQOBEoYCgBKGAYIShgGBEocBghKHAoEThwKBE4gDghOHAYIQhQOCEYUEghKFAoMShgSDEocEgxOHA4MTiASDFIgChBSIAoQUiQCAEYMDgBKEAH8ShAB/E4QBfxSFAX8OfgCADn4Cfw9+AYAPfgN/D30DgA99AX8PfACAD3wBfhB8AH4QfQF/EHwBfxB9An4QewN/EHsDfhF7A34RfAR/EXsBfhF6AH4SewN+EnoDfxJ7BH8SegR+EnkBgBB8BIARfAGAEX0BgBJ9A4ASfASAE3wAgBN7BIAUewF9EXoDfRJ6An0SeQF8E3kEfBN4AnwUeAN8FHcEfxB/AX4QfwR+EIACfhF/AX4RgAN/EX8CfxGAAX0RfwF9EYAAfRF+An4RfgN9En4BfRJ/A34SfgF+En8AfBJ+BHwSfwN7En4BexN+BHwTfgR7E30CexR9A3sUfgB6FH4DehR9AXkUfQF5FX0AeRV8AnoVfQF8E38AfRN/A30UfwJ9FX8BfBV/AnwWfwF8F34DexJ/AnoTfQR5FHwDeRV7AHgVewN4FnsBdxZ7AHcXewSBEIEBgBGAA4ARgQSBEYABgRGBA4IRgASCEYEEgxGAAoMRgQOCEoEEghKAAoMSgAKDEoEEghKCAIMSggCEEoEAhBKCBIMTgQSDE4IAhBOBA4QTggGFE4IDhROBAIUTgwKFFIIBhRSDA4YUggOGFIMEhxSDAYYVgwSHFYIAhxWDAYcVhASIFYQCiBaEAIkWhACJF4QBiReFBIQUgQKDFIEAhBWBA4QWgQSFFoEBgBKAAYATgAKAFIAAgBWAA4AVgQOAFoADgBaBAoAUgQGBFIAAgRSBA4EVgQSCFoEDghaCAYIXggSDF4IDfxSAAIAUfwJ/FX8BfhZ/AX4XfgJ0EYEFdBGCBnQRgwd0EoEGdBKCBXQSgwh1EIEJdRCCBXUQgwl1EYAKdRGBBXURggl1EYMHdRGEBnUSgQZ1EoIIdRKDB3UShAh1EoAFdROBBXUTggZ1E4MHdRCACnUQhAh1EoUIdROAB3YPggd2D4MJdhCBBXYQggp2EIMJdhCECnYQgAd2EYAHdhGDB3YRhAh2EYUJdhKEB3YShQd2EoEHdhKDB3YTgAV2E4EJdhOCBXYTgwd2E4QFdhSCBnYPgQh2EIUGdhF/CXYSfwh2FIMIdg+ACnYQfwl2E38FdhOFCHYUgAZ2FIEFdhSECXcPggV3D4MIdw+ACncPgQp3D4QFdxCACncQgQV3EIMFdxCEBXcQfwd3EIUHdxF/CXcRhQd3En8GdxKFB3cTgAd3E4QGdxODBXcThQV3FIAGdxSBCHcUggV3FIMIdxSECngPggd4D4MKeA+ACXgPgQl4D4QHeBCEB3gQhQh4EX8GeBGFBXgSfwV4EoUHeBN/CHgTgAd4E4UFeBOEBXgUgAV4FIEIeBSCB3gUgwh4FIQJeBJ+CXkPgwh5D4QFeRCEBXkQfwl5EIUHeRF/B3kRhQl5En8HeRKFCHkTgAV5E4UGeROEBXkUgAh5FIEFeRSCBnkUgwh5FIQIeRGABnkSgAZ5E38KeROBBnoPgwl6EIAHehCBCHoQggd6EIMHehCEB3oQfwZ6EIUFehGABXoRhAd6EYUFehF/B3oSfwl6EoAHehKFBnoTfwp6E4AFehOECHoThQp6E4EFehOCBXoTgwh6FIAKehSCCXoUgwd6FIQHehSBCnsQgQZ7EIIIexCDBnsQhAh7EIAKexGACXsRgQh7EYQHexGFB3sSgAd7EoUJexOABXsTgQZ7E4IFexODCHsThAp7FIMKexGCBnsSgQZ7EoIFfBGBB3wRggh8EoIIfBKDCHwSgQWEEn4GhRF+CYURfwaFEnwJhRJ9CIUSfgqFEn8FhRGACIUSgAmFE30JhRN+B4UTfwiFEH8JhRB8CIUQgAaFEXsIhRJ7BoUTfAmGEH0IhhB+CIYQfweGEIAKhhB8CYYRewiGEXwHhhF/B4YRgAeGEYEJhhJ7CoYSgAaGEoEHhhJ9BoYSfwaGE3wKhhN9BoYTfgeGE38IhhOACIYUfgeGD30KhhR/BYcPfAmHD30JhxB8B4cQfQaHEHsIhxF7CIcRgAiHEYEHhxJ7B4cSgAaHEoEIhxN7BocTfAWHE4AIhxOBCIcTfQiHE34FhxN/BocUfAaHFH0GhxR+CIcUfwqHFIAFiA99CogPfAaIEHsJiBB8BogQgQWIEXsIiBGBB4gSewiIEoEGiBKCCYgSgAeIE3sFiBOACIgTfAeIFHwKiBR+B4gUfwiIFIAIiBR9B4gPgAiIEYIFiBJ6BYgTgQmIEXoGiQ99BYkPfgeJD38IiQ98BYkPgAiJEHsHiRB8BokQgAWJEIEHiRF7CYkRgQeJEXoKiRJ6CYkSeweJEoEFiRKCCYkTewWJE4AIiROBCIkTfAiJFHwJiRR9B4kUfgiJFH8GiRSAB4kSgAWKD34Gig98CooPfQmKD38Fig+ABooQewiKEHwHihB9B4oQfwWKEIAGihCBCYoRewiKEYEIihJ7CIoSgQiKE3sKihN8B4oTgAWKE30FihR8BYoUfQqKFH4IihR/BYoUgAqKEH4FihOBBooTfgWKE38HihF8BooSfAiLEH0JixB+CosQfwmLEIAIixB8BYsRewmLEXwIixF9BosRfweLEYAGixGBBosSewiLEnwFixJ/CIsTfAmLE30FixN+BosTfwiLE4AHixR+B4sRfgWLEn0HixJ+CIwQfQmMEH4KjBB/CowRfAiMEX0KjBF+BYwRfwiMEYAJjBJ8B4wSfQiMEn4IjBJ/BowSgAmME30HjBN+CYwTfwiNEn4JfhOGCX4Thwp+FIYFfhSHCH4ThQl+E4gKfhSFCn4UiAV+EoUIfhKGCH4Shwd+EogFfhSJCX4VhgV/EoUIfxKHBn8SiAp/EoYJfxOFCX8Thgh/E4gHfxOJBn8UhAp/FIgHfxSJBX8Uhgh/FYUHfxWGBn8VhwZ/FYgKfxKJB38UigV/FocHgBKHCoASiAeAEoUIgBKJBoAThAeAE4kIgBOKBoAUiQaAFIQFgBSFB4AUigmAFYQJgBWFCIAViAaAFYkGgBWGBoAVhwiAFoYKgBaICoAUgwWAFoUKgBaHCYASigWBEogIgRKJCIEShAeBEooFgRODB4EThAeBE4kHgROKB4EUgweBFIQFgRSKB4EUiQiBFYQHgRWFCIEViQiBFYgIgRaFB4EWhgmBFocGgRaICoERhwaCEogKghKEBoISiQmCE4MKghOEB4ITigaCFIQIghSKB4IUiQWCFYQIghWJBYIVigWCFYUJghWIBoIWhQmCFoYHghaHCoIWiAaCEooHghOJB4MShQaDEogGgxKJB4MShAiDE4QFgxOJCoMTgweDFIMJgxSEBoMUiQaDFIoFgxWECoMVhQaDFYgFgxWJBoMVhgeDFYcGgxaFB4MWhgWDFocFgxOFBYMTigeDFIUHgxaIBoQShQWEEocKhBKICoQShgeEE4UKhBOGB4QTiAWEE4kIhBOEBYQUhQeEFIYHhBWFBoQVhgmEFYcHhBWICYQThwaEFIcHhROGCYUThwqFE4gIhRSFCIUUhgaFFIcJhRSICXsSeQp7EnoHexN5BnsTegl7E3sGexR5B3sUewZ7FHoIexJ7BXsSeAd7E3gIexN8CXsUeAV7E3cIexR3CXsUfAp7FXkKexV6CHsVewd8EnkKfBJ4B3wSegV8EnsHfBJ8BXwSdwd8E3sHfBN8BnwTdwh8FHsFfBR8CHwUeQV8FHoFfBV5CHwVegV8FXsFfBF5CXwRegZ8EXsFfRF5BX0Rewl9EngGfRJ7CH0SfAZ9EncJfRJ9B30TdwZ9E3wHfRN9B30Udwd9FHwGfRR9CX0UeAd9FHsIfRV4B30VeQd9FXoGfRV7CH0UdgZ9FXwJfhF4CX4ReQh+EngJfhJ8B34Sdwd+En0HfhN9CH4TdgV+E3cFfhR3B34UfAZ+FH0IfhR4BX4VeAh+FXkHfhV7BX4VfAp+FXoGfhR2BX4Vdwp/EXkGfxF6CX8SeAZ/EnkHfxJ8BX8Sdwl/E3YFfxN3BX8TfAZ/E30JfxR3CX8UfQd/FHwHfxR4BX8VeAZ/FXkHfxV7Bn8VfAl/FXoIfxR7BYAReQeAEXoGgBF7BYASeAWAEnkKgBJ6B4ASewqAE3cIgBN4CIATfQmAFHcHgBR4B4AUfAeAFXgIgBV5B4AVegWAFXsIgBR5BYAUegeAE3kFgRJ5B4ESewWBEngFgRJ6BoETeAiBE3kIgRN6CIETeweBFHgFgRR5CoEUegaBFHsHdhR9B3YVfQl2FX4FdhZ+B3YWfQh3FH4IdxR9CHcVewh3FXwGdxV9BncVfgh3FX8GdxZ8BncWfQZ3Fn4IdxZ/B3cXfQd3FHwFdxd8CHcXfgh4FHwJeBR7CXgUfQZ4FH4IeBR/BngVfwd4FYAJeBZ/BngWgAh4FnwIeBZ+B3gXfAd4F30HeBd+BXgXewl4F38FeRN8CHkTfQd5E34GeRR+BnkUfwp5FHsJeRWAB3kVegp5FnsIeRaACnkWfwh5F3sIeRd/BXkXfAZ5F30HeRd+CHkWegZ5F4AGeRR6BXoTfgp6FHsJehR8BnoUfwh6FHoKehV7BnoVgAV6FXoFehZ6BnoWewZ6FoAHehd7BXoXfwh6F4AHehd8CHoXfgh6F30FexR/CnsUgAV7FYAHexZ7BXsWgAl7Fn8Fexd7CXsXfwZ7F4AKexd8BXsXfQV7F34HexV/BXwUfQV8FH4IfBR/BnwVgAl8FnsFfBaAB3wWfAh8Fn4FfBd7CHwXfAl8F30FfBd/BnwVfAd8FX4IfBZ9B30Ufgp9FX0JfRV+Cn0Wewp9FnwHfRZ9CH0Wfgd9F30GfRd+CIMVgwiDFYIKgxaCB4MWgwaDFoQFgxeDCoQUggmEFIMJhBSEB4QVgwWEFYQGhBWCBoQWggqEFoMFhBaEBYQWhQiEF4EKhBeCCoQXgweEF4UIhBeEBYUUgQmFFIQFhRWACoUVgQWFFYQFhRWFB4UWgAqFFoUIhReBBYUXggiFF4QHhReFCIUXgweFF4AHhRWGBoUWhgqFF4YFhRiCBoUYgwWGFIQFhhSBBYYUhQqGFIAFhhWAB4YVhQqGFoAGhhaFBoYWhgeGF4AJhheFBoYXgQeGF4IFhheDBoYXhAaGGIMIhhWGCoYXhgaGGIIIhhiEB4cUhAeHFIEKhxSCBYcUhQaHFYAFhxWFB4cVhgaHFoAKhxaGCYcXgAiHF4UIhxeGBYcXgQiHF4IFhxeEBocYggmHGIMFhxaFBogUggiIFIMKiBSEBogUgQqIFIUIiBWABYgVhQiIFYYKiBaABogWhQWIFoYJiBeABYgXhQeIF4YKiBeBBYgXggWIF4MHiBeEBYgYggqIGIMKiBiEBogVgQiIFoEFiRSCB4kUgwaJFIQKiRSFBokVgQqJFYIGiRWFBYkVgAqJFoEFiRaFCIkWgAaJF4EGiReCBYkXgwaJFYMGiRWECIkWggiKFIMHihSECooVgQWKFYIJihWDCooVhAqKFYUHihaBB4oWggaKFoMHihaECIoWhQiKF4EFiheDCIoXhAaKF4UHiheCB3wXgAV8F4EJfBeCBn0WgAh9FoEIfRZ/CH0WggV9F38KfReABn0XgQh9F4IIfRh/CX0YgAh9GIIIfRiBCX0XgwZ9GH4KfhV/CH4VgQp+FYIKfhZ+Bn4WgAp+FoEIfhaCBn4Xfwh+F4MKfheCBX4Yfgl+GH8GfhiABX4YgQZ+GIIHfhiDBX4Zfwh+GYAHfhmBB34VgAd+FoMGfhmCBn4Vfgh/FYAHfxWBBX8VggV/FX4IfxZ+BX8WfwZ/FoIIfxaDB38XfgV/F4MIfxd9CX8Yfgp/GIMGfxh/Bn8YggZ/GX4Jfxl/BX8ZgAd/GYEFfxmCBX8VgwZ/FoQFfxeEB38YhAV/GYMHgBV/BoAVggmAFX4GgBWDBYAWfgqAFoMIgBZ9BoAWhAWAF4QKgBd9CYAXfgaAF4MGgBh9CIAYfgeAGIMGgBiECoAZfgeAGX8GgBmCCIAZgweAGYAFgBmBCoEVfwaBFYAJgRWCB4EVfgeBFYMJgRZ+CIEWgwiBFn0GgRd9BYEXfgqBF4MGgReECYEYfgeBGIMIgRiEBoEZfwiBGYAIgRmBB4EZggaBGYMIgRZ/BoEWggWBGH8HgRiCCIEZfgeCFYAJghWBCIIVfgeCFX8JghWCCYIWfgeCFn8HghaDCIIXfgaCF4MGghh+CYIYgwaCGH8HghiCCIIZfgiCGX8JghmACIIZgQeCGYMIghaAB4IYgAaCGIEFghmCCYMVfwaDFYAGgxZ+CYMWfwaDFoAGgxaBBYMXfgaDF38Fgxh+CYMYfwiDGIAGgxiBBoMYggWDGIMFgxl/CoMZgQmDGYIJgxeABYMXgQWEFoAIhBeACoQYgAl5FIUIeRWDCXkVhQh5FYQFehSFCHoVggd6FYMKehWEBXoVhQd6FoMJehaEBnoWhQV6FIYIehWGCHsThQd7FIIGexSFB3sUhgd7FIEGexWCCnsVhQZ7FYYHexWDCHsWgwV7FoQHexaFCHsThgp7FYEJexaCB3sWhgp7FIcIfBKECXwTgwd8E4QFfBOFBXwTggV8E4YHfBSCBXwUhgZ8FIEHfBSHBnwVgQl8FYYHfBWCCHwWggd8FoUHfBaDB3wWhAh8F4MIfBeEB3wTgQh8FoEGfBaGCn0ShAZ9E4MFfROEB30ThQh9E4IJfRSBCn0UggV9FIYGfRSHB30VgQh9FYYGfRWCBn0Whgp9FoMKfRaEBn0WhQV9FYcHfReECH4TgwZ+E4QKfhOCCX4UggV+FYUGfhaFBn4WhAp+FIMFfhSBCH4Vgwh+FIQHfhWEBn8Tgwd/FIMJfxSCCX8VhAV/FoUHgRR8CIEUfQaBFXsJgRV9BYITewiCE3wKghN9CoIUewiCFHwGghR9BYIUfgeCFXsFghV8BYIVfQaCFnsIghZ8BYIWfQiCE34HghR6BYMTfAWDE30KgxN7B4MTfgaDFHsGgxR+BYMUegmDFH8FgxV6B4MVewWDFX4HgxZ7CYMWfAaDFn0FgxN6CIMWegeDFXkFhBJ8CYQSfQWEE3sGhBN8B4QTfQWEE34FhBR6BYQUfgiEFH8GhBV6CIQVfwqEFX4IhBZ7CIQWfgeEFnwGhBZ9B4QXfAWEF30JhBN6BoQTfwiEFXkGhBZ6BoQWfweEF3sIhRN7BoUTegmFFHoIhRR+B4UUfwWFFHkFhRV6CoUVfwiFFX4HhRZ7B4UWfgWFFnwIhRZ9BYUXfAmFFnoHhRR7BoYTewqGFHsJhhR6B4YVegqGFXsIhhV+BoYVfwiGFnsJhhZ8BoYWfQWGFn4GhhR9CIYVfAaGFX0IhxR7BocVewmHFXwHhxV9CIcVfgmHFnsHhxZ8CYcWfQp+F4AKfhqACn4XgQp+GX4Ffhp/Bn4agQl/F38IfxeABn8XgQh/GIEFfxp/CH8agAh/GoEFfxeCCoAXfwqAF4AFgBeBBoAYggWAGn8GgBqBBYAaggeAGoAFgBeCCYAafgWBF38IgReBCIEafgqBGn8HgRqBBoEagAeBF4AFgRiBCIIXfwaCF4AKghqAB4MZgAiED4ELhA6BDIQNgQyEDIEKhhCCCoYPggqGDoIMhg2CC4YMggqGC4IKhgqCC4USgQqFEYEMhRCBCoUPgQqFDoELhQ2BC4UMgQqFC4EKhQqBDIUJgQyFEYIKhRCCC4UPggyFDoILghCBCoIPgQuCDoELgg2BCoIMgQqDEIMMgw+DC4MOgwuDDYMLgwyDCoMLgwyDCoMMhRCFCoUPhQqFDoULhQ2FCoUMhQuFC4UMhQqFDIUJhQqFB4ULhhGHCoYQhwuGD4cKhg6HDIYNhwuGC4cKhgqHCoYJhwyCEIIKgg+CDIIOgguCDYIKgxCECoMPhAqDDoQLgw2EDIMMhAqDC4QMgxCGDIMOhgyDDYYLgwyGDIMLhgqDCoYKgwmGDIMIhgyDEYgKgxCIC4MPiAqDDogMgw2IDIMMiAuDC4gKgwqICoMJiAyBEIcLgQ+HDIEOhwuAD4QLgA6ECoANhAuADIQKgAuEDIAKhAuACYQLgAiECoAHhAt+EIgKfg+IC34OiAt+DYgMfgyIC34LiAx+CogMfgmICn4IiAp+B4gLfgaIC38Rgwx/EIMLfw6DDH8Ngwt/DIMMfwuDDH8Kgwp/CYMKfwiDC34Rhgp+EIYMfg+GC34Ohgx+DYYLfhGFCn4QhQt+D4UMfg6FC34NhQt+EoIKfhGCDH4Qggp+D4IKfg6CC34Mggp+C4IKfgqCDH4Jggt+CIILfBGFCnwQhQt8D4ULfA6FCnwNhQt8DIUMfhGDDH4Qgwp+D4MKfg6DC34Ngwt+DIMMfguDCn4Kgwx9EIIMfQ+CC30Oggx9DYIMfQyCCn0Lggx9CoILfQiCCnsPgwp7DoMKew2DC3sMgwt6DoMMeg2DDHoLgwp6CoMKegmDC3wQgQp8DYEMeRGBCnkOgQp5DYELeQyBC3kLgQx5CoEKeQmBDHkIgQt4DoIMeA2CCngMggx3EYEKdw6BCncMgQt3C4EKdwqBCncJgQx3CIEMfRB/Cn0Pfwx9Dn8MfQ1/Cn0Mfwp9C38KfQp/C3kPfwt5Dn8MeQ1/DHkMfwp5C38KeQp/CnkJfwt5CH8MeQd/CnsRfgp7EH4Lew9+C3sOfgx7DX4Kewx+DHsLfgx7Cn4Lewl+CnsIfgt8EX4KfBB+C3wPfgt8Dn4KfA1+CnwMfgx8C34MeRF8CnkQfAt5D3wMeQ58C3kNfAp5DHwMfRB+Cn0Pfgp9Dn4KfQ1+DH0Mfgt9C34KfQp+C3wRfAp8EHwLfA98C3wNfAp8EHsMfA97C3wOewx8DXsMfw59DH8NfQx/DH0Kfwt9Cn8KfQt/CX0LfBB5CnwPeQp8DnkLfA15C3wMeQp8C3kKfAl5C34Pewt+DnsMfg17C4AQfQuADn0LgA19CoAMfQyAC30MgAp9C38QeQt/D3kMfw55DH8NeQqAEHsKgA97C4AOewyADXsMgRF7DIEQewuBD3sKgQ57CoENewyBDHsLgQt7CoEKewqCD3kLgg55C4INeQqCDHkKggl5C4EQfQqBD30KgQ59C4ENfQyBDH0KgQt9DIEKfQyBCX0LgQh9DIEHfQuCEHsMgg97CoIOewyCDXsLggx7C4ILewqCEX0KghB9C4IPfQuCDn0Mgg19C4IMfQyEEXsKhBB7C4QOewqEDXsKhAx7CoQLewyDEX0KgxB9DIMPfQqDDn0Mgw19C4MMfQuEEHwKhA98C4QOfAyDEX4KgxB+DIMPfguDDn4Kgwx+C4MLfgyDCn4Kgwl+DIMIfgyHEX0Khw59C4cNfQqHDH0Mhwt9C4gRfQqIEH0LiA59DIgSfwqIEX8MiA5/C4gNfwuIDH8MiAt/C4gKfwyEEIAKhA+AC4QMgAqEC4AMhAqACw=="},"pinus":{"p":[[4336408,0],[5519135,0],[3285008,0],[6504998,0],[4891468,1],[7029284,0],[3770938,1],[2911790,1],[2053410,1],[2383398,1]],"d":"fwB/AH8AgAF/AIEBgAB/AoAAgACAAIEAgQB/A4EAgACBAIEAfwF/A38BgAGAAX8DgAGAAYABgQOBAYABgQGBAn8BgQOBAX8BfwKAA38CgQGAAn8DgAKAAYACgQKBAn8DgQKAAn8DgAOAA38CgAOAAIADgQGBA4ADfwSAA4AEfwKABIADgASBAIEEgAB/BYACgAWAAYAFgQOABX8BgQWAAH8GgAKABn8DgAaAAoAGgQCBBoABfweAAYAHfwCAB4ABgAeBAYEHgAB/CIAAgAh/A4AIgAKACIEDgQiAAX8JgACACX8BgAmAAYAJgQCBCYABfwqAAoAKfwCACoACgAqBA4EKgAB/C4AAgAuAAYALfwCAC4EDgQuAAX8MgACADIAAgAx/AYAMgQKBDIAAfw2AAIANgAGADX8BgA2BAYENgAJ/DoAAgA6AAYAOfwKADoEDgQ6AAIAPgACAEIAAgBGAAoASgAGAE4ABgBSAAIAVgAGAFoABgBeAAoAYgAGAGYAAgBqAA4AbgACAHIABgB2AA4IAgAODAIABgQCCAIIAggGAAIIDfgCBA34AfwOAAH4BggB+A3sEfwR7BIAFewSBBnsEggR7BIMEfAR9BHwEfgZ8BH8EfASAB3wEgQh8BIIGfASDBnwEfAR9BHwFfQR9Bn0EfgV9BIAGfQSBBH0EggR9BIMIfQSEBn4EewR+BHwFfgR9BH4EfgZ+BIAJfgSBBn4EggZ+BIMEfgSFBn8EfAR/BH0IfwR+CH8EhAV/BIUGfwSDBoAEfAmABH0EgASDB4AEhAmABIUGgAR7BIEEewaBBHwGgQR9CYEEfgmBBIMFgQSEB4EEhQSCBHsGggR8BoIEfQeCBH4IggSFBIMEewSDBHwEgwR9BYMEfgaDBH8JgwSABIMEgQWDBIIEgwSDB4QEfQSEBIAEhASBCIQEggmEBIMGhAR+BIQEfwiFBIAFhQSBBYUEggaFBH4EhQR/BnsFgAR7BYEGewWCBnsFgwR8BX0GfAV+BnwFgAl8BYEJfAWCBnwFgwR8BX8HfQV8BH0FfQZ9BX4JfQV/CH0FgAR9BYEGfQWCB30FgwR9BYQGfQV7BH0FhQR+BXsEfgV8Bn4FfQR+BX4JfgV/CH4FgAR+BYEHfgWCB34FgwR+BYQEfgWFBH8FfAZ/BX0GfwV+BH8Ffwh/BYEGfwWCCX8FhAR/BYUGfwV7BH8FgwmABX4HgAWCBIAFgwaABYQEgAWFBIAFfAaABXsEgQV7BIEFfQmBBX4GgQV/BoEFgQmBBYIEgQWDCIEFhAaBBYUEgQV8BIIFewaCBXwEggV9B4IFfgiCBX8JggWABoIFgQmCBYUEggWDCYIFhAaDBXwGgwV9B4MFfgeDBYAIgwWBCYMFggSDBYMIgwV7BIMFfwaDBYQGhAV8BIQFfQSEBX4GhAV/BIQFgASEBYEEhAWCCYQFgwaFBYAGhQWBBIUFggaFBX4GhQV/BIAFfQSCBYIHfgaAB38GgQl/Bn8IgAaCCYEGfweBBoEJggaABnsGfwZ7BoAGewaBBHwGfgR8Bn8GfAaABXwGgQZ8BoIJfQZ9Bn0Gfwl9BoAIfQaBB30GgwR9BoQEfQZ8Bn0Gfgl9BoIJfgZ7Bn4GfAV+Bn0FfgZ+Bn4GgQl+BoMFfgaEBn4GhQR+BoIEfwZ7BH8GfAR/Bn0GfwZ+CX8Gggh/BoMFfwaEBn8GhQSABnsEgAZ9B4AGhASABoMEgAZ8BIAGhQaBBnwEgQZ9BYEGfgeBBoMHgQaECYEGewSBBoIIgQaFBoIGewaCBnwGggZ9B4IGfgeCBoIHggaDCIIGhAiCBoUEgwZ7BIMGfAaDBn0EgwZ+BoMGgAmDBoMFgwaEBIMGhQSDBn8HgwaCBoMGgQeEBn4GhAZ/CIQGgAWEBoEIhQZ+BoUGfwSFBoAEhQaBBnsGfgZ8Bn0EfgZ/CYAGfgiCBn8GggaBB4QGgwSEBoIEfAd/BnwHgAZ8B4EGfAd+BnwHggR9B34EfQd/B30HgAZ9B4EGfQeDBn0HfQR+B30Gfgd+BH4HfwZ+B4AJfgeDBH4HgQl+B4IIfgeEBH4HfAR/B3wEfwd9BH8HfgR/B38HfweBCH8Hggd/B4MGfweEBoAHfAaAB34EgAeCB4AHgweAB30JgAeEBIEHfAaBB30EgQd+BIEHfwSBB4EHgQeCB4EHgwiBB4QEggd9BoIHfgaCB4AJggeBBoIHggeCB4MHggeEBIIHfASDB30Ggwd+BoMHgAaDB4MGgwd/B4MHgQmDB4IGhAd/BoQHgASEB4EEhAeCBIIHfwZ+CIAGfgh+Bn4IggZ/CH4Gfwh/CH8IgQZ/CIIGgAiCCIAIfgaBCH4EgQh/BIEIgQSBCIIJggh+BoIIfwSCCIAGggiCBoMIgAR7CH4Eewh/BnsIgAZ8CH4GfAh/BnwIgAZ8CIMEfAiCBn0IfgV9CH8HfQiACH0IgQl9CIIIfQiDBH0IfQR+CHwGfgh9BX4Ifwd+CIEGfgiDCX4IewZ/CHwFfwh9Bn8Igwh/CIQGfwiFBoAIfQmACIMFgAiEBIAIhQaACHwEgQh7BIEIfAaBCH0FgQiDCIEIhASBCIUEggh8BIIIfQeCCIMEggiBCIMIfASDCH0Egwh+BIMIfweDCIEJgwiCBYMIgwSECH4EhAh/BIQIgAeECIIEhQh+BnwIgQZ9CIQEfgiEBH8IewSACHsGggh7BIIIhASECIMGhQh/BIUIgAZ+CX8HfgmACX4JgQh+CYIIfwl+B38JfwZ/CYEJfwmCB4AJfgmACYIJgQl+BIEJfwSBCYEGggl+BoIJfwaCCYAHggmBB4IJggZ9CYAEfQl/Bn0JggR+CX4GfgmDBH4JfQR/CX0EgAmDBIAJfQSBCX0GgQmDCYEJggiDCX8GgwmACYMJgQaDCYIEfAqABXwKgQZ8Cn4GfAp/BnwKggR9Cn8EfQqABX0KgQl9Cn0EfQp+BX0KgwZ+CnwEfgp9Bn4KgAR+CoEIfgqCB34KfgR+Cn8JfgqDBH4KhAR/CnwGfwp9Bn8KfgR/CoIGfwqDB38KhAaACnwEgAp9B4AKfgeACoIGgAqDB4AKhASBCnwGgQp9CYEKfgeBCoIHgQqDBoIKfQeCCn4Gggp/CIIKgQeCCoIGggqDCIMKfQaDCn4Egwp/BIMKgQaDCoIFgwqDCIMKgAiECn4GhAqBBIQKfwR8CoMEfQqCB38Kfwd/CoEIgQp/CYEKgQSCCoAGggqEBoMKfASECoAGhAqCBIQKgwR+C4AFfgt/BX4LgQd/C34FfwuCBH8LfwR/C4EEgAt+BIALggaAC4MGgQt/BoELgQaBC4IEgQt+BYILfgSCC38EgguABoILgQiCC4IEgwuABnwLgAR8C34GfAt/BnwLgQZ9C34EfQt/Bn0LgAZ9C4MEfQuCBn4Lggd+C4MFfgt9BH4LfgV/C3wGfwt9BH8Lgwd/C4QGgAt8BoALfQSAC4QEgQt9CIELgwiBC3wEggt8BIILfQWCC4MJgguEBoMLfQSDC34Fgwt/BYMLgQWDC4IEhAt+BIQLfwSEC4AEhAuCBnwMgAZ8DH4EfAx/Bn0MfgR9DH8GfQyABH0MgQZ9DIIGfQyDBH4MfQR+DH4Efgx/CH4MgAR+DIIHfgyDBH4MfAZ+DIEGfgyEBH8MfQR/DH4Hfwx/BH8MgQh/DIIGfwyDCIAMfASADH0GgAx+CYAMgweADIIGgAyEBIEMfgmBDH8JgQyBB4EMggaBDIMGggx8BIIMfQSCDH4Eggx/B4IMgASCDIEEggyDCIMMfQaDDH4Ggwx/B4MMgAeDDIEGgwyDBIMMggaEDIAGhAyBBoQMggSCDIIIfg1/Bn4NgAZ+DYIEfg1+BH4NgQV/DX4Efw1/CX8NgQl/DYIHfw2DBIANfgaADYIIgA2DBoENfgWBDX8EgQ2BB4ENggmBDYMGgg1+BIINfwaCDYAGgg2BCIINggaDDX8Ggw2ABoMNgQR9DX4GfQ2ABn0NgQZ9DYIGfQ1/Bn4NfQR+DYMEfw19BIANfAaADX0EgA2EBIENfQSCDX0Ggg2DBIMNggSDDYMEgw1+BIQNgAZ8DoAGfQ5+BH0OfwZ9DoAGfQ6BBn0OggZ+Dn4Efg5/CX4OgAl+DoEHfg6CBH4OgwZ+Dn0Efw59BH8Ofgh/Dn8Hfw6BB38OggZ/DoMJgA58BoAOfQSADn4HgA6CBIAOgwiADoQEgQ5+BoEOfwmBDoEJgQ6CBoEOfQSBDoMGgg59BIIOfgaCDn8Jgg6AB4IOgQiCDoIGgg6DBoMOfgSDDn8Ggw6ABoMOggSEDoAEfw+ABoAPfweAD4EGgQ+ACX4PfwR+D4EEfw9/Bn8PgQl/D34FgA9+BIAPggaBD34GgQ9/CIEPgQiBD4IEgg+ABIIPgQR9D38EfQ+ABH4PgAh+D34Efg+CBX4PgwZ/D4IEfw+DBH8PfQSAD30FgA+DBIEPgwSCD34Fgg9/CIIPggmCD4MGgw9+BoMPfwWDD4AHgw+BBIMPggZ9EIAGfhB/BH4QgAZ+EIEIfhCCBn8QfgZ/EIAEfxCBB38QggR/EIMEgBB+BIAQfwaAEIEHgBCCBIAQfQaAEIMGgRB+CIEQfweBEIAGgRCBCIEQggeBEIMGghB+BoIQfweCEIAIghCBB4IQggSDEH8GgxCABIMQgQR+EH4EfxB/CH8RfwR/EYAHfxGBBIARfweAEYEEgRF/CYERgAmBEYEHfRF/BH4RfgR+EX8EfhGABn4RggZ+EYEHfhGDBn8RggR/EX0GfxF+BYARfQSAEX4EgBGCBIARgwSBEYIEgRGDBoERfgSCEX4EghF/BoIRgAmCEYEHgxF/BoMRgASDEYEEfRGABoIRggeDEX4GgxGCBn4SfwR+EoAGfhKBCH4SggR/En8IfxKABn8SgQR/EoIEfxJ+BoASfgSAEn8GgBKBCYASggSAEoMGgRJ/CIESgAaBEn4GgRKBCIISfgaCEn8EghKABoISgQR+En4EfhN/B34TgAl+E4EGfxN/CH8TgAl/E4EIfxOCB38SgwSAE34JgBN/BoATgQiAE4IHgRN/CIETgQaBE4IEgRKCBoETgAmCE4AHghKCBIMSgAR+E34GfxODBIETfgaCE34EghN/BoITggaDE4AGgxOBBH4UfwR+FIAJfhSBBH8UfwR/FIAHfxSBB38TfgaAFH4GgBR/CIAUgQWAFIIFgRR/BoEUgAiBFIEFghSAB4EUggZ/FH4EfxSCBoEUfgaCFH8GfhV/Bn4VgAR+FYEGfxV/CH8VgAl/FYEIfxWCBoAVfgaAFYEEgBV/BIAVggiBFX4EgRWACIEVgQeBFYIGgRV/BoIVgASCFX8EgBZ/BoEWgAZ+Fn8GfhaABn4WgQR/Fn8EfxaAB38WgQSAFoEGgBZ+BIAWggSBFoEIgRZ/BoIWgAaCFoEEfhd/Bn4XgAZ/F38GfxeABn8XgQSAF34EgBd/BoAXgQSAF4IGgRd/BoEXgAaBF4EEgheABoIXgQZ/GIAEgBh/BIAYgQmBGH8EgRiACH8ZfwZ/GYAHfxmBBoAZfwiAGYEJgRl/BIEZgAmDBIQFgB6ABg=="},"kuning":{"p":[[4861720,0],[6175776,0],[3547664,0],[2890252,0],[7227430,0],[15902728,1],[16762910,1],[16752128,1],[14257664,1],[16771450,1],[16768842,1]],"d":"fwCAAH8AfwB/AIEBgAB/AoAAgACAAIEAgQB/A4EAgAGBAIEAfwF/A38BgAGAAX8DgAGAAoABgQOBAYACgQGBBH8BgQOBAX8CgAJ/A4ACgAKAAoECgQJ/A4ECgASBAoEAgAOAAIADfwKAA4EAgQN/AYEDgAOBA4EEgASAA4AEfwCABIECgQR/A4EEgAGBBIEBgAWABIAFgQSBBYABgQWBA4AFfwGBBX8DfwaAAoAGfwOABoACgAaBAIEGgAF/B4ABgAd/AIAHgAGAB4EBgQeAAH8IgAGACIACgAh/AIAIgQGBCIADfwmAAYAJfwGACYACgAmBAIAKgAKAC4ABgAyAAIANgAKADYECggCABIMAgASBAIIAggCCBIIAgwSAAIICgACDA34AgQB+AIIAfgCAAH8AfgN+AH4AgAB+AYIAfwCCAH4CgwB+AX8KgAF+CoABfgqBAH8KgQF9CoACfQqBA30LgQF9C4AEfguBAnwLgQR8C4ACfAuCAXsLgQB7DIEAfAyBBHwMggN7DIIBew2CA4EKgACACn8EgQp/AoIKgACCCn8BgwqAA4MKfwODC38CgwuAA4QLfwKEC4AChAt+A4ULfwOEDH8DhQx+AoUMfwCGDH4EgAqBA4ALgQOBC4EEgAuCAYAMggGADIEDgQyCAYAMgwGADYMEgQ2CA4ENgwCBDYQDgQ6EAIEOhQF/Cn8Dfwt/BIALfgKAC38Efwt+AH8MfgGADH4Cfwx9AH4NfQN/DX0Efw1+A38NfAB+DXwAfg57A38MgAB/DH8Afw2AAn8NfwN+DYACfg1/A34OfwR+DoAAfg5+AH0OfwN9D38DfQ9+A3wPfgJ8EH4CgQ2AAoENgQOCDYACgg2BAoEOgQOCDoABgg6BA4MOgQOCDoIBgw+BAYMPggCEEIICeA2CBXgMgQZ4DIMGeA2BB3gNgAd4DYMIeA6DCXkMgQh5DIAKeQyDB3kNgAd5DYEJeQ2DBXkOgAh5DoEIeQ6CCXkOgwp5C4IGeQyCB3kNhAZ5D4IHeQuBCHkNfwV5DoQGeQ+BB3oLgQl6C4IKeguDBXoMgAh6DIMFegyECXoNfwZ6DYAFeg2ECnoOgAV6DoMFeg6ECnoPgAV6D4EIeg+CCnoLgAh6DH8Keg5/CXoPgwl7C4IIewuACXsLgwh7DIAFewyDB3sMhAp7DYAIew2EB3sNfwZ7DoAIew6EBnsOgwV7D4AIew+BBXsPggV7D4MFewx/BnwMgAZ8DIMFfA2AB3wNhAZ8DX8HfA6DBXwOgAV8DoEIfA6CCXwPgQZ8D4IIfA2DCn0Mggp9DIMHfQyAB30NgAV9DYEJfQ2DCH0OgAp9DoEIfQ6CCX0OgwZ9DIEKfQ2CCn4NgQl+DYIGgw1+CYMNfwWDDH4Kgwx/B4MNfQaDDYAKgw5/B4QMfgaEDH0IhAyACIQNfQaEDX4FhA1/CYQNgAiEDXwGhA59CoQOfgeEDn8IhA6ACYQPfgeED38FhQt9CIULfgWFC4AJhQx9CoUMgAeFDXwKhQ2ABoUNgQqFDnwHhQ59B4UOgAeFDn4JhQ5/BYUPfgqFDHwFhQyBB4UOgQWFD30FhQ9/CYUPgAiGC34Ihgt9CYYLfweGDHwGhgx9BYYMgAeGDIEJhg18B4YNgAmGDYEKhg58CIYOgAWGDoEGhg59CIYPfQmGD34Ihg9/CIYPgAWGC4AIhwt9CocLfgeHC38KhwuACYcMfQmHDIAIhwx8BocMgQWHDXwHhw2ACIcNgQmHDnwHhw59CYcOgAmHDoEHhw99B4cPfgmHD38Ghwx+CYcMfwiHDn4Jhw5/CYgLfgmIC38KiAx9BogMfgaIDH8IiAyACYgNfAaIDX0FiA2ACIgOfQeIDoAHiA5+CYgOfwiID34GiA9/CIgNfgiIDX8FiQ1+CokNfwd/D4QGfw+FCX8OhAV/D4MKfw+GBn8Qgwp/EIQIfxCFBn8QhgmADoQJgA6FCYAOgwiADoYKgA+DBYAPhgeAEIMIgBCECIAQhQmAEIYFgA2EBoAPhwaAEYQGgA2FCoAOhwWAEYUFgQ2FBoEOgweBDoYFgQ6HCoEPggeBD4MFgQ+HCYEQgwWBEIYIgRCHCoEQhAiBEIUHgRGFCYERgwaBEYQIgg2ECoINhQqCDoMIgg6ECYIOhQWCDoYGgg6HB4IPggWCD4MFgg+HCIIQgwaCEIYJghCFBYIRhQmCEIQIghGECYMNhQiDDoMFgw6ECoMOhQmDDoYKgw+DCIMPhweDD4YHgxCDCYMQhgiDEIQHgxCFB4MRhQqDD4QKgw+FCYQPhAmED4UJhBCEBoQQhQZ8DnsHfA58CHwPewl8D3wIfA99B3wOfQZ8EHwGfQ17BX0NfAV9DX0HfQ57CX0OfAl9Dn0HfQ56CH0Pewl9D30JfQ96Bn0PfAh9EHsJfRB8Cn0OfgZ9EH0Ffg17BX4Negh+DX4Kfg56BX4Pegl+D34HfhB7B34QfQl+EHwJfg95CX4Qfgp/DXsKfw56B38Ofgl/D3kJfw96CX8Pfgl/EHoFfxB7BX8QfQd/EHwGgA18CoANewiADX0IgA56B4AOeweADn0FgA5+CIAPegWAD34HgA97CIAPfQiAEHsFgBB8CIAQfQWADnwHgA98BYEOewaBDn0FgQ97B4EPfAqBD30JeRB+CnkRfgl6EH0GehB+B3oQfwp6EX0KehF+CHoRfwh6En4Ieg9+CXoQfAp6EYAKehF8CnoSfQh6En8Few99B3sPfgV7D38HexB8B3sQfQl7EH8HexCACHsRfAh7EYAIexF9B3sRfwh7EnwHexJ9CXsSfwh7EoAHexJ+BXsPfAh8D38HfBCAB3wRfAp8EYAHfBJ8BXwSgAV8En0KfBJ/BXwSfgl8D4AIfRB/CX0QgAd9EXwKfRGABX0SfAd9En0FfRJ/CX0Sfgh9EX0HfRF/CX0SgAd+EH8FfhCAB34RfQZ+EX8IfhF8B34RgAl+En0HfhJ+BX4SfwZ+EX4JghCCCIIRgQmCEYIKghGDCoMQgQiDEIIIgxGBCYMRggeDEYMFgxKCBYMSgwmDEIAJgxGECoMRgAmDEoEIgxKABoMShAqED4MIhA+BCoQPggWEEIAHhBCBB4QQgwiEEYAHhBGEBYQSgAWEEoEJhBKDBYQShAWEEoIFhA+ABYUPgQaFD4IFhQ+DB4UQgAiFEIQJhRGACIURhAmFEYUGhRKABoUShAeFEoEHhRKDB4USggeFD4QKhRCBCYUQgweGD4EHhg+CBYYPgwiGEIAGhhCBB4YQgweGEIQJhhGACIYRhAmGEoEHhhKDBYYShAqGEoIFhhCCB4YRgQiGEYMFhxCCCocQgwWHEIEGhxGBCYcRggWHEYMFhxKCCYcSgwZ+EoAGfhKBCH4Sggh+E38HfhOABX4TgQZ+E4IKfhGBCn4Rggp+EoMKfxCACn8RfwV/EYAIfxGBB38Rggd/En4GfxJ/BX8Sgwp/EoIJfxN+Cn8Tfwd/E4IIfxODCH8TgAp/E4EFfxSABX8QgQd/EYMHfxSBBoAQfwiAEIAGgBCBB4ARfwaAEYIHgBF+B4ARgwiAEn4IgBKDCYATfwmAE4IFgBODCoAUfwaAFIAGgBSBBoAUggqAE34JgBCCBoEQgAWBEIEJgRF/CIERgAmBEYEIgRGCBoERfgiBEn4FgRKDCYETfweBE4IJgROACIETgQeBFIAKgRSBCoESfweBEoIHghGACIIRfwWCEn4FghJ/CoISggWCEoMFghN/CIITgAiCE4IFghOBCoISgAiCEoEFgxOACYMTgQd8D4MFfBCCCnwQgwV8D4QJfBCECn0Pggd9D4MIfQ+EBX0PgQp9EIEIfRCEB30QggV9EIMJfRGCCX0Rgwp+DoEKfg6CCX4Ogwd+DoQJfg+BCX4PhAV+EIEHfhCECH4RgwV+D4AKfg+FCX4RhAp/DoIIfw6DBn8PgQd/D4IHfxCCCoAPggaAD4EHgA+ECIAQfgaBD34FgQ9/B4EQfQiBEH4HgRB/BoEOfgiBEHwGgRF9B4IOfQiCDn4Jgg98BYIPfweCEHwKghB/BYIRfQiCEX4Fgg58B4IOfwiCEXwGgw5+CIMOfQmDD3wIgw9/B4MPeweDD4AHgxB8CoMQfweDEXwFgxF9BYMRfgmDEX8Ggw58B4QPfQmED3wHhBB8BoQQfwaEEH0IhBB+CIQRfQeEEX4HhRB+Bg=="},"birch":{"p":[[15262418,0],[1315344,0],[16052452,0],[16447210,0],[2499102,0],[2762274,0],[8766000,1],[11855962,1],[10410050,1],[13169270,1],[13955722,1]],"d":"fwCAAIAAfwCAAIABgACBAoEAgAJ/AYACgAF/A4ABgACAAYEDgQGAAH8CgAOAAn8EgAKAAYACgQSBAoABgQJ/AIECgQOAA4AEgAN/AIADgQKBA38CgQOAAYEDgQSABIADgAR/AoAEgQOBBH8DgQSAA4EEgQCABYABgAV/AYAFgQOBBYAEgAaAAoAGfwOABoEAgQaAAIAHgASAB38DgAeBAYEHgAKACIAEgQiAAIAJgAKBCYACgAqAAIEKgAGAC4ADgQuAAIAMgASBDIAEgA2AAYENgACADoAEgQ6AAoAPgAGAEIACgBGAAIASgAB/EoADgAh/BIEIfwSACX8AgAp/A4ALfwKBC38DgAx/A4EMfwOADX8DgQ1/AoEOfwOBD38Dgg9/A4IQfwSCAIAFgQCBAIEAggB/AIEAfwCCBX4AgAV/AH8AfwB+AIEAfwCBAH4Ffw+AAH4QgQB+EYEAfRGBAH0SgQR9EoIAfBKCAIEPgACBEIAAghCAAIIRfwSDEX8AgxJ/AIQSfwCFE34Aggx+BIIMfwCCDX4Egw1+AIMOfgCEDn4AhA99BIUPfQSFEH0Afw2AAIANgQSADoEEfw6BAH8PggB/D4MEfxCDBH8RgwR/EYQEexKBBnsSggd7EoMIexOBBnsTggl7E4MGexGCCnsSgAZ7FIIGexGBCHsRgwZ7E4AKexSBBnwRgAp8EYEJfBGCBnwRgwp8EoAKfBKDCnwTgAl8E4MJfBSACXwUgQl8FIIKfBSDCnwShAh9EYIJfRGDCH0SgAp9EoMKfRKECX0TgAl9E4MKfRSAB30UgQh9FIIIfRSDCH0RgAd+EYIKfhGDCn4SgAd+EoMKfhKECX4TgAp+E4MHfhSBBn4UggZ+FIMHfhKBB34SggZ+E4EHfhOCB38Sggp/EoEJfxKDCX8TggqCE34IghJ+CIISfwiCE30KghN/CoIUfgiCFH8GgxJ+BoMSgAmDE30KgxOACIMTfgiDE38HgxR+B4MUfwqDFIAHgxJ9BoMUfQqDEnwJhBF/CIQSfQaEEn4HhBKACoQTfAaEE4AHhBN9BoQUfQmEFIAHhBR+BoQUfwiEEX4HhBJ8CYURfgeFEX8IhRJ9BoUSfgeFEn8JhRKACIUTfAmFE30JhROACYUUfQeFFIAKhRR+B4UUfwqFEnwIhhJ+CYYSfwiGEn0KhhKABoYTfQiGE34JhhN/CIYTgAaGFH4IhhR/BoYUgAd9EYQJfhGECX4RhQZ+EoUJfhCDCX4QhAh+E4QGfhOFB38QhAl/EIUJfxGFCH8RggZ/EoUJfxODCH8ThAd/E4UHgBCECIARgwaAEYUGgBKCCYASgweAEoUIgBKECIATgwqAEYQHgRKECoMQfQaDD3wHgw99B4MQewmDEHwKgxF8CYMPfgiDEH4GgxF9CYQPfAqED34HhA97CoQQewiEEH4IhBF8CYQRfQmEEXsHhQ98CYUPfgeFD3sIhRB7CIUReweFEXwHhRF9CoUQfgaGD30Khg98CYYPeweGD34JhhB8B4YQfgmGEXwHhhF9BoYRfgmGEHsHhhB9BocPfQiHEH0HfhSAB34VgAd+FYEKfxSACH8UgQp/FIIHfxR/CH8VgAZ/FYEJfxWCCH8TgAZ/E4EGfxV/Bn8WgAeAE38GgBOACoATgQiAE4IHgBR/CoAUgAeAFIEGgBSCCoAVfweAFYAIgBWBB4AVggiAFn8JgBaABoAWgQqAFoIKgBR+CoAUgwmBE38JgROACIETgQmBFH8HgRSCCoEUfgqBFIMGgRV/CIEVggaBFoAGgRaBCoEWggmBE4IGgRSACoEUgQaBFYAIgRWBCYITgAaCE4EHghSACIIUgQmCFIIJghV/B4IVggeCFYAIghWBB4IWgAqCFoEJgxSBCIMVgAd8E34IfBN/B3wUfgp8FH8IfRN+Bn0TfwZ9FH4HfRR/Cn0SfgZ9En8KfRV+Cn0Vfwd+En4IfhJ/B34TfgZ+E30IfhR+CX4UfQp+FX4HfhV/CH8Sfwd/E34IfxN/CX8Ufgh/FX4GgBN+BoITggqCE4MKghSDCoIVgwaDE4EJgxOCCYMTgweDFIMGgxWDB4MVgQeDFYIJhBOBCoQTggaEFIIHhBSDCYQVgQqEFYIGhBSBCoUUgQmBEYAIghKCCIIRggeCEIIHghCDCIIPgwiCDoMHgg2DB4ESgwiBEYMHgRCDB4EPgweBDoMIgBGCCIAQggiAD4IIgA6CCIAQgQiAD4EHfxGBCH8QgQd/D4EHfhCACH4PgAd9EX8HfRB/CH0Pfwh+EX8IfhB/B34Pfwh+Dn8Ifg1/CH8Rfwh/EH8Hfw9/B38Ofwd/En0IfxF9CIASfQiAEX0HgBB9CIESfgiBEX4HgxF+CIMRgAiDEIAHgw+AB4MOgAg="},"ungu":{"p":[[1445404,0],[2760240,0],[3679808,0],[4533842,0],[1971236,0],[11027711,2],[13659391,2],[10431743,2],[13660415,2],[13930751,1],[7610056,1],[6821560,1],[10436863,1],[12084479,1],[9055202,1]],"d":"fwCAAH8AfwF/AIECgAB/A4AAgAGAAIEBgQB/AIEAgAKBAIEBgACCAH8BgAN/AYEAgAF/AIABgASAAYEAgAGCAYEBgASBAYEDfwKAAH8CgQWAAoAEgAKBBoACfwSBAoADgQKBBIADgAKAA4EHgQOAAIEDgQOCA4ABggOBAYEDfwKBA4IEgAN/BYIDfwKABH8DgASAAIEEfwiBBIACfwR/BH8EgAJ/BX8AfwWABIAFfwSABYAEgQV/AIEFgAh+BYABfwWBA4AFgQN/BoAEfwZ/An8GgQCABn8AgAaABIAGgQh/B4AFfweBA4AHgAKAB4ECgQeAA4EHgQCACIACgAiBA4EIgAKBCIEEggiAA4IIgQOACH8IgQh/AYAJgAOACX8EgAmBA4EJgAWBCX8DfwmABIAKfwGACoAEfwp/AX8KgAN+CoAAfwqBAH8LgASAC4ACfwuBAIALgQh/DIAFfwyBAYAMgAGADIEBgA2ACIENgAKADn8DgA6AA4EOfwCBDoABgA+AA4IBgAKCAYEEggCAA4IAgQODAIAAgQGCAYEAggKCAIIAggCDAYMAgwOAAIMEfwGCAX4BgQF/AIIEfgCCAX4AgQF+AIMEfQCDAn4BgAF+AIAEfQCAA38BfwN+AX8BfgB/A34AfgN9AH4AgAF+A38BfgR/AH4DgAB+A38AfQCBAX8EgQF+BIEAfgSBAH0EgQB8BIIAfAKCAX8CggB/AYMAfwSDAH4CfwOACH8IgAiBCoAIfgyAAH4MgQN+DYADfg2BAn8NgAJ9DYAEfQ2BAXwNgQR8DoEEfA6AAX0OgQB7DoEEfA6CAXsOggN7D4EAew+CAnwPgQN6D4IBgQuAA4EMgAOADH8AgQx/AIIMgAGCDH8Egg2AAIINfwSDDYACgw1/AoQNfwKEDYACgw5/AoQOfwKEDoAAhQ5/AYUOfgSFD38ChQ9+BIYPfwOHD34DgA2BBIAOgQCBDoECgA6CAYEOggKAD4IEgA+DBIEPggSBD4MAgQ+EAYAQgwOBEIMEgRCEAIAQhAOBEIUCgRGFA4ANfwR/DX8AgA1+AH8OfwOADn4Dfw5+BH8OfQR/D34Cfw99AIAPfgSAD30Bfg99An8PfAF+D3wCfhB8A38QfAR/EH0CfxB7AH4QewB+EXsAgBCABIARgAGAEoAEgBOAAngQgQl4EIIKeBCACXgQgwt4EYELeBGCCngPgQx4EYMNeBGADngSgg15D4ANeQ+BCnkPggt5D4MJeRCACnkQgwp5EIQOeRGADnkRgwp5EYQKeRGBCnkSgAp5EoELeRKCDXkSgwp5D4QNeg+AC3oPgQp6D4MLeg+EDnoQfwx6EIQNehCADXoRhA56EYAJehGDCnoSgAt6EoMJehKBCnoSggt7D4AMew+DDnsPhAl7EH8JexCAC3sQhAl7EX8JexGECXsRgA57EYMKexKACXsSgw17EoIMexKBDXsQgwp8D4IMfA+ADnwPgwt8EIAOfBCDDXwQhA18EYALfBGDCXwRhAt8EYENfBGCDXwSgQ18EoIKfBCBCnwQggt9EIEKfRCDCn0RgQ19EYILfRGDDIMQfgyEEH4OhBB9CYQQfwuEEIALhBF+CYQRfw2EEYANhA9+DYQPfwuEEX0LhBJ+DYQSfw2FD30JhQ+ADoUQfAmFEH0OhRCACYURfAmFEX0NhRGAC4URfgqFEX8KhRJ9CoUSfgqFEn8OhRKADYUQgQqGD30Mhg9+CoYPgAuGD3wLhhB8CYYQgQ2GEIAJhhGBDYYRfA2GEX0NhhGADYYSfQ2GEoAKhhJ+CYYSfw6HD30Lhw9/DIcPgAyHD3wMhxB8C4cQgA2HEIEMhxF8DIcRgQuHEX0JhxGACYcSfQyHEoALhxJ+DYcSfwuID34KiA9/C4gPfQ6ID4AJiBB9C4gQgAqIEHwLiBF8DIgRfQqIEYANiBJ9CogSfgqIEn8KiBKADogRfg2IEH4LiBB/CYgRfwuJEH0LiRB+C4kQfw2JEIAOiRF+CYkRfw2JEYALfxKFDH8Shg1/E4UNfxOGDn8ShAl/EocLgBGFC4ARhg6AEoUKgBKGCoAShwmAEoQKgBOECoAThQuAE4cJgBOGC4AUhQqAEYQKgBGHDIASgwqAEogJgBSGDIAUhwyAE4gJgBODDIAUhAyBEYYMgRGEDoERhwyBEoMJgRKEDYEShwmBEogMgROECoEThwuBE4gJgRSEDIEUhQ2BFIYJgRSHDoETgwuCEYUMghGGDYIRhAmCEYcJghKEC4ISiAmCEoMKghODCoIThAuCE4cJghSEC4IUhguCFIcMghSFCYIShwmCE4gJgxGEDYMRhQmDEYYJgxGHC4MShAqDEocJgxKICYMTgw6DE4QLgxOICoMThwmDFIQKgxSFDYMUhg6DEoUKgxKGCYMThQuDE4YJhBKFDoQThQuEE4YKfBJ7DHwRegl8EnoJfBJ8DnwTewp9EXsJfRF6C30RfA59EnkKfRJ6C30SfAp9En0OfRN6Cn0Tewt9E3wOfRF5Dn0RfQ19E3kMfRN9CX4Regx+EXwOfhF5Dn4RfQ1+EnkJfhJ9DX4TfAp+E30KfhN6CX4Tewl+FHsLfhN5Cn4UfA5+FHoJfxB6C38Reg5/EXwLfxF9CX8ReQt/EnkKfxJ9DH8TeQt/E30LfxN6CX8TfAp/FHsOfxR8Cn8Rewp/E3sNgBF6DIARewuAEXwJgBF5C4ARfQmAEnkKgBJ6CYASfA2AEn0KgBN6CoATfAmAE3sLgBJ7DYESewt9FIANfhSACn4Ufwp+FIEMfhSCDX4TgA5+FX8NfhWACn4VgQ1+FYIJfhN/DX4TgQ1+E4ILfhR+DX4Ugwt/E38LfxOADn8TgQt/E4IMfxR+DH8Ufwl/FIMLfxSCCn8Vfg5/FX8OfxWCCn8Vgwp/FYAMfxWBCX8WgA5/EoANfxKBC38Tgwp/FoEJgBJ/DoASgQyAE38KgBOBCYATgg2AE34JgBR+C4AUgw2AFX8JgBWCC4AVgwmAFYAJgBWBC4AWfwqAFoAMgBaBDoAWgguAFX4OgBKCDYESgA2BE38NgROAC4ETgQ2BE4IJgRN+DYEUfg2BFIMKgRV/CoEVggmBFYALgRWBDYEWgA2BFoENgRKBCoEUfwqBFIINghOAC4ITgQuCE38MghOCCYIUfw6CFIINghSDCYIUfgqCFX8OghWADYIVggmCFYELghSACoIUgQ2DFIALgxSBC4MUgguDFYAKgxWBDnsRfg17En0NexJ+DnsRfQx7En8LexB+C3sRfAp7EnwKexN9C3sTfgp8EH4OfBB/DXwRfAx8EX0OfBF/CXwSgAp8En8OfBN+DnwQfQt8En0KfBN9DHwTfwl9EH4NfRB9DX0Qfwl9EX8KfRGADX0SgAl9En8LfRN+Cn0Tfw1+EH4OfhF/C34RgAx+EnwJfhKAC34Sfw1+E34OfhB/Cn4Rfgp+En4LfxF+DH8SfguCEoEMghKCDoIRgQuCEYINghGDDIMRgguDEYMLgxGBCYMSgAyDEoEKgxKDC4MTgQ2DE4IJgxGAC4QQggyEEYEKhBGCDYQRgwuEEYQNhBKADYQShAqEE4AJhBOBCoQTgwmEE4QKhBOCDYQUggqFEYEOhRGCC4URgw6FEYQLhRKECYUTgAuFE4ENhRODCYUTgg2FEoEKhRKDCoUSgg2GEYINhhKBC4YSgg2GEoMLhhOCDQ=="},"willow":{"p":[[2759180,0],[7228720,0],[4862494,0],[3679252,0],[6177064,0],[8048968,1],[5018656,1],[8704328,1],[7323448,1],[5940776,1],[10084444,1],[11858032,1]],"d":"fwB/AH8AgAB/AIEAgAB/AYAAgAKAAIECgQB/A4EAgASBAIECfwF/BH8BgAN/AYEAgAF/A4ABgAOAAYEAgQGAA4EBgQGBAX8CggF/AoIBgAOCAYEBfwKAAX8CgQOAAn8AgAKAA4ACgQOBAn8EgQKAAYECgQOCAn8EggKAAIICgQJ/A4ADfwOBBIADgAKAA4EEgAN/A4ADggGBA38EgQOAAIEDgQGBA4IDggOAAoIDgQJ/BIADfwSBBIAEgACABIECgAR/AoAEggGBBH8AgQSABIEEgQSBBIICggSAAYIEgQJ/BYACfwWBAoAFgAOABYEBgAV/BIAFggCBBX8AgQWABIEFgQCBBYIBggWAAoIFgQB/BoAEgAZ/AIAGgAOABoECgQZ/AIEGgASBBoEAggaABH8GfwJ/BoEDfwd/BH8HgAR/B4EBgAd/AoAHgASAB4EEgQd/BIEHgAKBB4EAfwh/A38IgAJ/CIEEgAh/AIAIgAOACIEAgQh/AYEIgASBCIEDfwl/AH8JgASACX8AgAmAA38KfwN/CoAEgAp/AYAKgAN/CoEBgAqBA38LgAGAC38AgAuABIALgQCBC4ADfwyABIAMfwKADIACgAyBAoEMgAF/DYACgA2AA4ANfwOADYEEgQ2AA4AOgAOCAIABgwCAAIEBggKBAIICggCCAIIAgwKDAIMEgAGCBIAAggOAAIMDfwGCAn4BgQJ/AIIDfgCCA34AgwN+AYACfgCAAX0AgAF+AX8CfgB/AH0AfgCAAX4BfwF+A38AfgF/AH0BgQF+AIAAfgOBAH4CgQB9AoEAfAOCAH8AgwB+AIENgQCCDYABgg2BA4EOgASBDoEEgg6AA4IOgQCDDoACgw6BAIMPgASDD4EChA+BAYQPgAOFD4EEhRCBAIAOgQGADoIBgQ6CBIAPgQKAD4IDgQ+BBIEPggKAD4MDgQ+DBIIPggSCD4MDgg+EAIIQhAKCEIMEgxCEAoIQhQODEIUCgxGFAYMRhgR/DYEAfw6AAX8OgQF/DoIBfw+BA38PggB/D4MAfg+DAH4PhAF+EIMBfhCEBH8QgwR/EIQBfhCFAH4QhgB9EIYEfRCHBH4OgAF+DoEAfg+AAn4PgQN9D4ACfQ+BAnwPgQN8D4ADew+BBHwQgQB8EIIBexCBAHsQggR7EYEEfw1/AH8OfwOADn8Cfg5/BH4OfgR/Dn4Bfg9/AX4PfgN/D38AfQ9+AnwPfgN9D30CfRB9AH0QfgJ8EH0BexB9AXsQfAOADn4EgA9+AIAPfwSAD30AgA98AIAQfQKAEHwDgBB7AoARewKAEXoEgBF5BIENfwGBDn8Egg5/AoEOfgKCDn4Cgw5+BIIPfgKCD38Egw9+AoMPfQCED30AhBB9BIQQfAR7EX8FexGABnsQgAd7EH8HexF+BXsRggV7En4IexJ/B3sSgAh7EoEJexKCBnwQfgp8EH8FfBCABnwQgwV8EX0GfBF+CHwRfwh8EYAJfBGBBnwRggl8EYMKfBJ9BnwSfgl8En8FfBKACnwSgQl8EoIKfBKDCnwPfwZ8E38KfBOACnwTgQp9D38IfQ+CBX0QfwZ9EIAFfRCBBn0Qgwl9EIIGfRF8Bn0RfQZ9EYMFfRGEBX0RfgZ9EYIGfRJ9CX0Sfgl9EoIFfRKDCn0Sfwl9EoEGfRKABX0Tfgl9E4AJfROBCX0TggZ9EHwGfRCEBX0ShAl9EnwHfRN/CX0TgwV+D4IJfg99CX4QfAZ+EH0HfhB+CH4QggV+EXwHfhF9B34Rgwp+EYQFfhJ8Bn4SfQd+EoMKfhKEBX4Sfgl+EoIJfhN9CX4TfgZ+E38KfhOACX4TgQp+E4IKfhODBX4RhQd+EXsFfhJ7BX4UgAh/D4AKfw99CX8Pfgp/D3wFfxB8CX8QfQh/EHsIfxF7B38RfAZ/EYQJfxGFCH8SewV/EnwGfxKEBX8ShQp/EoMKfxJ9B38TfgV/E4IKfxODCn8ThAZ/E38JfxOABX8TgQl/FH8JfxSACH8UgQZ/EIUHfxN8CX8TfQqAD4AHgA+ECYAQgwmAEIQFgBF8CoARhAmAEYUGgBJ7CoASfAaAEoQHgBKFCoASfQqAEoMFgBN8CYATfQeAE34FgBOCCoATgwqAE38JgBOABoATgQWAFH4JgBR/CoAUgAqAFIEIgBSCBYAThAiAEIUJgQ9/CoEPgAmBD30IgQ9+CYEPfAmBD4QHgRB8BoEQfQmBEIMJgRCEBYEQhQeBEXwKgRGECYEReweBEnwHgRKECYESewaBEn0JgRKDBYEShQiBE3wIgRN9CIETfgmBE4IJgRODCYETfweBE4AKgROBBoEUfwiBFIAKgRSBCYEQewmBEYUJgROEBoIPgAmCD4EFgg99B4IQfQeCEHwHghF7BoIRfAqCEX0KghGDCYIRhAaCEYUFghJ8CYISfQqCEoQJghKFBoISgwaCEn4FghN+BoITfwWCE4IJghODBoITgAaCE4EKghB+CYIQggmCEoIFghN9CIMPfwmDD4IGgxB8CoMQfQeDEH4FgxCCBoMQgweDEXwHgxF9BYMRgwmDEYQKgxJ8B4MSfQqDEoMHgxKEBoMSfgqDEoIFgxN+CYMTfwqDE4AGgxOBCYMTggiDD4MKgxB/BYMQgAaDEIEGgxF+CYMSfwqDEoAFgxKBBYMRggqED38GhBB/BYQQgAaEEIEIhBCCB4QQgwmEEH4JhBF9CoQRfgeEEX8KhBGABYQRgQaEEYIKhBGDBYQSfQiEEn4HhBJ/CYQSgAqEEoEGhBKCBoQSgwaEE38FhBOACYUQfwaFEIAHhRF/CYURgAWFEYEIhRGCB4URfgiFEn4KhRKAB4USgQmFEoIIhRJ/B3kPggZ5D4AIeQ+BB3kPgwV5EIAJeRCDCXkQggd6D4IGeg+DCnoPgAh6D4EJeg+ECXoQgAV6EIEHehCCCnoQgwh6DoEHeg6CBXoOgwp6D38JehGABnoRgQl6EYIIehGDBnsOgAp7DoEHew6CCnsOgwl7D38Hew+ACHsPgwZ7D4QFexCDBnsQhAl7EYMFew6EBnsPhQl7EIUHexGEBXwOgAZ8DoEIfA6CBnwOgwd8Dn8JfA+ECXwPhQh8EIQFfBGEBnwOhAZ8EIUIfQ2CCH0OgAV9DoIFfQ6DCn0Ofwp9DoQHfQ+EBX0PhQV9EIUKfRF/Bn0RgAh9EYEHfQ6BBX4Oggp+DoMJfg6EB34PhQV+EH8KfhF/B34RgAp+EYEIfhGCCX4QgAp/DoMJfw+ECn8QfwZ/EIAJfxGABX8RgQl/EYIJfxGDCn8QgQl/EIIGgBCABoAQgQqAEIIFgBGCBoAQfwWAEH4FgRB+CoEQfwmBEIAKgRF9CIERfgeBEX8IgQ59CYEQgQaCDn0Jgg98BoIPewaCEIAKghCBCIIRfgmCEX8FghGACIIOfAaCEHsKgw59CYMOfwiDDnwJgw98B4MPewWDEHsIgxGABoMRgQmDEX8Ggw1+BYQOfQeEDn4HhA5/CoQOgAmEDnwJhA97CYQPfAiED4IKhBB7BYQRfAqFDn0GhQ5+B4UOfweFDoAKhQ58CYUPewaFD4AKhQ98BoUQfAmFEXwGhRF9CoUPfQaFEHsGhRB9BYYOfQiGDn4Fhg98CoYPfQWGD34Ihg9/CYYPgAWGD4EJhhB9CoYQfgaGEH8JhhCABYYQfAeGEX4HhhF/CYYRgAmHD34Ihw9/B4cPgAqHD30JhxB+CYcQfwp9D4MIfg6FCX4Phgh+EIEFfw6FCn8OhAZ/D4UGfw+GCn8QhgiADoMJgA6EBYAOhQaADoYFgA+FBoAPhgqAEIYJgBGBCIARgweAEYYFgQ6DCoEOhAeBDoUGgQ+FBoEPhgWBEIYGgRGBB4ERggqBEYMIgg6DB4IOhAmCDoIGgg+FBoIPhgiCEYIIgg6FB4IQhgmDDoMIgw+EB4MPhQp9D3wFfQ97CX0Qewd+DnwFfg59CH4PfAl+D3sKfhB7Cn4RfgV+DnsGfg96B34Qegl/DnsGfw58B38Pewd/D3oKfxB6B38Qfgp/EX4JfxF/B38OfQp/EX0KgA57BoAOfAaADn0GgA56CYAPegWAD3sFgBB6CoARfgWAEX0JgA95BYARfwmBDnsFgQ58CYEPegeBD3sJgRB6BYIOewmCD3oFghB/BYIQegd9FH8JfRSBCH0UgAh9FIIIfhKAB34SgQh+En8IfhR+Bn4UfwV+FIEJfhSCCX4Ugwl+FX8FfhWABn4VgQh/En8HfxKBCn8Sfgp/EoIGfxR+Bn8Ugwp/FH0FfxSCBX8VfwV/FYAIfxKACn8Vfgh/FYIIgBJ/CIASgAaAEoEFgBKCBYASfgqAFIMGgBV/BYAVgAWAFYEKgBWCB4AUfQiAFX4FgRJ+CIESfwmBEoAJgRKBB4ESggqBFH0JgRR+BYEUgwiBFIIFgRV+BYEVfwWBFYAIgRWBB4EVggqCEn8JghKACYISgQqCFH0GghR+CYIUggaCFIAFghSBCoIVgAaCFYEGghSDCIIUfwaDE4MJgxR/BoMUgQqDFIIJgxSDB4MUfgWDFIAGggyABoILgAiCCoAGggiACYIHgAqEDYAHhAyABYQLgQqFC4EKhQqBCYUJgQWFCYAFhAiABYQHgAqGEIEHhQ6BCIUNgQWFDIEIhguBBYYKgQaGCYEKhA2BCIQJgQeECIEIhAeBCoUGgQWFBYEKhQSBCoMNgQeDDIEGgwuBB4IKgQaCCYEKggiBCIIHgQaDB4EKgwaBCoMFgQqCDIEKgguBCIELgQmBCoEKggaBBYIMggeDC4IKgg2CCIMMggiDCoIIgwmCBoIIggWCB4IKggaCCoQPgwqEDoMFgw2DB4QNhAiEDIQIhAuEBoQKgwaECYMFhAiDCYMIgwmDB4MFhAeDCoQGgwuEBoQLgwyDCIMLgwuDCoMKgRCCBYEMgQWBCYIJgQiCCoEGggaDDoQIggyDCYILgwaCCoQJgwqEBYMJhAaDCIQLgweEC4INhAWCDIQGgguEBYENgwqBDIMGggqDCIIJgwWBB4IJgQaDB4IFgwuCDYUKggyFB4ILhQiCCoUHgQmFCoEIhQWCB4UIggaFCoIFhQqBDYQFgQuECoEKhAuBDIQJgQmEB4EIhAqBB4QGgQaECoENhQWBDIUIgAuFCoAKhQiBCoUIgQeFB4EGhQaABYUKgA2DCYAMgwuADYQKgAyECn8NhAiAC4QKgAqEB4AJhAp/DoYIfw2GBYANhgWADIYFgAuGCH8KhQp/CYUKfw2FCn8MhQh/DIQJfwuEBn8KhAV/CYQKfwiECH8HhQV/BoUGfwWEBX8EhAt+DIUKfg2DBn4Mgwd+DIQFfwmDCH8Igwt+CIMKfg2ECn8KgwV+CYMJfgeDB34Ggwt9DoUHfQ2FBX0MhQZ8DoUHfQ6GBX0Mhgh9C4UFfQqFCnwJhQt9DIQGfQyDCX0Lgwt/DIEJfgyBC34LgQp8DYQFewyECHwPgwl7DYMIewyDBXsLhAV8C4QIfAqEBnwJgwp8CIMKfQyCCX4Lggp9CoIJfQmCBn0Iggt7D4IJfA2DCXwMggh8C4IGewqCB3sJggh7CIIGfAiCCHwHgwt+DYEHfQuBCH0KgQl+CYEGfgiBC3oNggZ6DIIJeguCC3wNgQV8DIEGfQyBCX0JgQp9CIEGfAeBBX0GgQt9BYELfA2ABn0JgAp8CIALew2BCXwLgQp8CoELew2ACnsMgAV7C4AKewx/C30Nfwh8DH8KfAyABX0LgAh9CoAHfQiAC3sOfwd6Dn8Jeg1/B3oMfwp7C38Iewp/CHsIfwt6CH8Kewl/CHoHfwV7B38IewZ/BnsFfwt8DX8IfQx/C3sPfgl8Dn4KfA1+CXwMfgl8C34Lfg1+BX0Nfgl9DH4GfQt+Cn0OfQh9DX0FfA19CnwMfQp8D30GfA98CXwOfAh8DXwFew18B3sMfQh8C30GfAp9CXwJfQl8CHwFewd8BXsGfAp9Dn4Jfgp+Bn4JfgZ9CH4KfBB8B3sOfAZ8DHwJfAt8CnwQewh9DXwHfQx8BX0LfAt/DX4Jfwx+Cn4MfQt+DX0HfQx9CH0LfQl9Cn0Gfgp9BX4JfQp+CH0Lfgd9C34NfAZ+CnwKfw19CX4Mfgl/C34Jfwp+Cn8Jfgp/CH4Kfwx9B38LfQd/Cn0Ifwp8CX8JfAV+CXwHfgh8BX8HfAd/B30LfwZ9C38NfAV/DHwHfwt7CH8KewZ/CXsFfwh8Bn8NewaADXsFgAx7B38MewV/CHsLgA18CoAMfAl/C3wFgAt8CYAKfAqACXwKgAh8CoAHfAaABnwGfwZ8CX8FfAuABXwKgAx9B4ALfQqADX4IgAx+CoELfgqBDXwHgQx8B4ELfAiBCnwKgQp7CIAJewiACHsFgg17CoINeguCDnoKggx6CoILegqDDnsHgw17B4IKewmCCXsLggt8BoIKfAiCCXwIggh8BoEIfAeBB3wFgQZ8C4ENfQmBDX4KgQx+BYIMfgaCC34Kggp+B4IJfgqCDX0Kggx9CoILfQeCCn0Kggl9CoMNfQWDDH0Fgwt9C4MLfAqEDXwIgwx8BYMKfAaDCXwGgwh8CIQIfAqEB3wLgg1+CIMLfgWDCn4Hgwl+CoQNfgaEDH4HhQx+BoULfgqFCn4KhA9+B4QLfguFDX8JhQx/BYQKfgWECX4KhAl/CoQIfwuGDn8Ghg1+B4YMfguDDX8Fgg1/BYIMfwqCC38JgwqAB4MJgAmDCIAGgwh/CYMHfwuCB38KhQ9/B4UNgAeGDYAKhgyACoYLgAmGC38Jhgp/C4UMgAWFC4AIhQqAB4UIgAiFB4AIhQaACoUFgAo="}};
  var ANGIN = { value: 0 }, POHON_GEO = {}, POHON_MAT = {};
  function pohonVoxel(nama) {   // isi voxel -> daftar {x,y,z,warna,jenis}
    var d = POHON_DATA[nama === 'pinusSalju' ? 'pinus' : nama], b = atob(d.d), l = [], i, c;
    for (i = 0; i < b.length; i += 4) { c = d.p[b.charCodeAt(i + 3)]; l.push([b.charCodeAt(i) - 128, b.charCodeAt(i + 1), b.charCodeAt(i + 2) - 128, c[0], c[1]]); }
    if (nama === 'pinus' || nama === 'pinusSalju') {   // pucuk: buang tongkat batang gundul, ganti daun meruncing
      var hijau_ = l.filter(function (v) { return v[4] === 1; })[0][3];
      l = l.filter(function (v) { return v[1] <= 25; });
      [26, 27].forEach(function (y) { [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (a) { l.push([a[0], y, a[1], hijau_, 1]); }); });
      [28, 29].forEach(function (y) { l.push([0, y, 0, hijau_, 1]); });
    }
    if (nama === 'ungu') for (i = 0; i < 30; i++) { var a = i * 2.4, r = 6 + (i * 7) % 6; l.push([Math.round(Math.cos(a) * r), 3 + (i * 5) % 17, Math.round(Math.sin(a) * r), i % 3 ? 0xd060ff : 0xf0c0ff, 3]); }   // kubus cahaya melayang
    return l;
  }
  // hanya sisi yang terlihat dari luar yang dibuat, supaya ringan di HP
  function pohonGeo(nama) {
    if (POHON_GEO[nama]) return POHON_GEO[nama];
    var l = pohonVoxel(nama), isi = {}, luar = {}, K = function (x, y, z) { return ((x + 64) * 128 + (y + 2)) * 128 + (z + 64); }, mx = 0, my = 0, i;
    l.forEach(function (v) { isi[K(v[0], v[1], v[2])] = 1; mx = Math.max(mx, Math.abs(v[0]), Math.abs(v[2])); my = Math.max(my, v[1]); });
    var antri = [[mx + 1, my + 1, mx + 1]], ARAH = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]; luar[K(mx + 1, my + 1, mx + 1)] = 1;
    while (antri.length) { var p = antri.pop(); for (i = 0; i < 6; i++) { var x = p[0] + ARAH[i][0], y = p[1] + ARAH[i][1], z = p[2] + ARAH[i][2], k = K(x, y, z); if (Math.abs(x) > mx + 1 || Math.abs(z) > mx + 1 || y > my + 1 || y < -1 || luar[k] || isi[k]) continue; luar[k] = 1; antri.push([x, y, z]); } }
    var bagi = [{ p: [], n: [], c: [], g: [] }, { p: [], n: [], c: [], g: [] }], warnaV = new THREE.Color();
    var SISI = [[[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]], [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]], [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]], [[-1, -1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1]], [[1, -1, 1], [1, 1, 1], [-1, 1, 1], [-1, -1, 1]], [[-1, -1, -1], [-1, 1, -1], [1, 1, -1], [1, -1, -1]]];
    l.forEach(function (v) {
      var jn = v[4], o = bagi[jn >= 2 ? 1 : 0], h = jn === 3 ? 0.3 : 0.5, gy = jn === 3 ? 3 : (jn === 1 ? 1 : 0);
      for (var s = 0; s < 6; s++) {
        var d = ARAH[s]; if (jn !== 3 && !luar[K(v[0] + d[0], v[1] + d[1], v[2] + d[2])]) continue;
        warnaV.setHex(nama === 'pinusSalju' && jn === 1 && (s === 2 || (v[0] + v[2] + v[1]) % 5 === 0) ? 0xf2f8ff : v[3]);
        [0, 1, 2, 0, 2, 3].forEach(function (q) { var t = SISI[s][q]; o.p.push(v[0] + t[0] * h, v[1] + 0.5 + t[1] * h, v[2] + t[2] * h); o.n.push(d[0], d[1], d[2]); o.c.push(warnaV.r, warnaV.g, warnaV.b); o.g.push(gy); });
      }
    });
    var hasil = bagi.map(function (o) {
      if (!o.p.length) return null; var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3)); g.setAttribute('goyang', new THREE.Float32BufferAttribute(o.g, 1));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 12, 0), 100); return g;   // cukup untuk satu chunk penuh
    });
    return (POHON_GEO[nama] = hasil);
  }
  function pohonBahan(nama, cahaya) {
    var k = cahaya ? 'c' : (nama === 'ungu' ? 'u' : 'd'); if (POHON_MAT[k]) return POHON_MAT[k];
    var m = cahaya ? new THREE.MeshBasicMaterial({ vertexColors: true }) : new THREE.MeshLambertMaterial({ vertexColors: true, emissive: k === 'u' ? 0x220844 : 0x000000 });
    m.onBeforeCompile = function (sh) {   // daun bergetar tertiup angin
      sh.uniforms.uAngin = ANGIN;
      sh.vertexShader = 'attribute float goyang;\nuniform float uAngin;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat fa = uAngin * 2.4 + instanceMatrix[3][0] * 0.28 + instanceMatrix[3][2] * 0.22 + position.y * 0.2 + position.x * 0.15;\ntransformed.x += sin(fa) * 0.22 * goyang; transformed.z += cos(fa * 0.87) * 0.22 * goyang; transformed.y += sin(fa * 1.4) * 0.1 * goyang;\nif (goyang > 2.0) transformed.y += sin(uAngin * 1.6 + position.x * 0.5 + position.z * 0.7) * 1.6;\n#endif').replace('#include <project_vertex>', '#include <project_vertex>\nvJarak = -mvPosition.z;');
      sh.vertexShader = 'varying float vJarak;\n' + sh.vertexShader;
      // daun yang menutupi kamera dibuat tembus supaya karakter tetap kelihatan
      sh.fragmentShader = 'varying float vJarak;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\nif (vJarak < 7.5 && (vJarak < 6.0 || mod(gl_FragCoord.x + gl_FragCoord.y, 2.0) < 1.0)) discard;');
    };
    return (POHON_MAT[k] = m);
  }
  var POHON_R = {};
  function lebarPohon(nama) {   // jari-jari tajuk dalam satuan kubus
    return POHON_R[nama] || (POHON_R[nama] = pohonVoxel(nama).reduce(function (r, v) { return v[4] === 3 ? r : Math.max(r, Math.hypot(v[0], v[2]) + 0.5); }, 1));
  }
  // n pohon acak dalam satu chunk; ukuran = besar satu kubus voxel. Jarak antar pohon minimal dua kali lebar tajuk, juga antar chunk
  function pohonLapis(grup, ox, oz, nama, n, ukuran) {
    var letak = [], i, c, ada = grup.userData.pohon || (grup.userData.pohon = []);
    for (i = 0; i < n; i++) {
      var s = ukuran * rnd(0.82, 1.2), ry = rnd(0, 6.283), r = lebarPohon(nama) * s, tepi = UC / 2 - 2 * r, x, z, wx, wz, gy;
      if (ox === 0 && oz === 0) continue;
      for (c = 0; c < 30; c++) {   // cari tempat yang tidak menempel pohon lain
        x = rnd(-tepi, tepi); z = rnd(-tepi, tepi);
        if (ada.every(function (q) { return Math.hypot(x - q.x, z - q.z) >= (r + q.r) * 2; })) break;
      }
      if (c === 30) continue;
      wx = ox + x; wz = oz + z;
      if (sarangKini && Math.hypot(wx - sarangKini.x, wz - sarangKini.z) < sarangKini.r + 5) continue;
      if (danauDekat(wx, wz, 5) || pemukimanMuat(wx, wz, 6) || diJalan(wx, wz, 3.5)) continue;
      gy = tinggiDi(wx, wz); if (gy > 11) continue;
      ada.push({ x: x, z: z, r: r }); letak.push([x, gy - 0.1, z, s, ry]);
    }
    if (!letak.length) return;
    var m = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P3 = new THREE.Vector3(), S3 = new THREE.Vector3();
    pohonGeo(nama).forEach(function (g, bag) {
      if (!g) return; var im = new THREE.InstancedMesh(g, pohonBahan(nama, bag === 1), letak.length); im.position.set(ox, 0, oz);
      letak.forEach(function (t, j) { q.setFromAxisAngle(Y, t[4]); P3.set(t[0], t[1], t[2]); S3.set(t[3], t[3], t[3]); im.setMatrixAt(j, m.compose(P3, q, S3)); });
      grup.add(im);
    });
  }
  // ---------- Tanah Tercemar (bioma iblis): bercak tetap di dunia, satu dijamin tidak jauh dari kota awal ----------
  function tercemarDi(cx, cz) {
    if (Math.max(Math.abs(cx), Math.abs(cz)) <= 2) return false;
    var tepi = (hash2(cx * 5 + 2, cz * 9 + 4) % 100) / 100;
    if (Math.hypot(cx + 7, cz - 7) < 4 + tepi) return true;
    var u = Math.floor(cx / 36), v = Math.floor(cz / 36), h = hash2(u * 13 + 77, v * 29 + 91);
    if (h % 100 >= 55 || (u === -1 && v === 0)) return false;
    return Math.hypot(cx - (u * 36 + 8 + (h >>> 8) % 20), cz - (v * 36 + 8 + (h >>> 16) % 20)) < 4.5 + tepi;
  }
  function bangunChunk(cx, cz) {
    var bm = biomChunk(cx, cz), tb = temaBiom(bm), g = new THREE.Group(), ox = cx * UC, oz = cz * UC, simpan = rng, si = infoSarang(cx, cz), pk = pemukimanChunk(cx, cz);
    sarangKini = si; pemukimanKini = pk; g.userData.key = cx + ',' + cz; g.userData.musuh = [];
    rng = benih(hash2(cx * 7 + 1, cz * 13 + 5));
    var pohonW = warna(tb.pohon, '#2d6a4f'), batangW = warna(tb.batang, '#7f5539'), batuW = warna(tb.batu, '#8d99ae'), ulang;
    var L = function (k, buat, wr, n, fn, basic, geser) { return lapis(g, ox, oz, geo(k, buat), wr, n, fn, basic, geser); };
    var gKotak = function () { return geoKotak; };
    var batu = function (n) { L('batu', function () { return new THREE.DodecahedronGeometry(1, 0); }, batuW, n, function (s) { s *= 0.7; return { x: s, y: s * 0.7, z: s, h: s * 0.3 }; }); };
    var gBatang = function () { return new THREE.CylinderGeometry(0.35, 0.45, 2, 6); };
    if (bm === 'hutan' || bm === 'salju') {
      var rimbun = grafik === 'hemat' ? 0.6 : 1;
      var pk3 = function (nama, n, uk) { pohonLapis(g, ox, oz, nama, Math.round(n * rimbun), uk); };
      if (bm === 'hutan') { pk3('ek', 3, 0.5); pk3('sakura', 2, 0.46); pk3('kuning', 2, 0.46); pk3('birch', 3, 0.46); pk3('pinus', 6, 0.42); pk3('willow', 2, 0.46); }
      else { pk3('pinusSalju', 9, 0.44); pk3('birch', 2, 0.44); }
      batu(11);
    } else if (bm === 'desa') {
      ulang = lapisPasang(function () { L('kotak', gKotak, 0xe7d3a8, 5, function (s) { return { x: 4 * s * 0.7, y: 3 * s * 0.8, z: 4 * s * 0.7, h: 1.5 * s * 0.8 }; }); });
      ulang(function () { L('atap', function () { return new THREE.ConeGeometry(3.4, 2, 4); }, 0xb5532f, 5, function (s) { return { x: s * 0.7, y: s * 0.8, z: s * 0.7, h: 3 * s * 0.8 + 1 * s * 0.8 }; }); });
      L('kotak', gKotak, 0x8b5a2b, 14, function () { return { x: 2.2, y: 1, z: 0.2, h: 0.5 }; });
      ulang = lapisPasang(function () { L('batang', gBatang, batangW, 8, function (s) { return { x: s, y: s, z: s, h: s }; }); });
      ulang(function () { L('tajuk', function () { return new THREE.SphereGeometry(1.6, 8, 6); }, pohonW, 8, function (s) { return { x: s, y: s, z: s, h: 3.2 * s }; }); });
      batu(5);
    } else if (bm === 'gua') {
      L('stalagmit', function () { return new THREE.ConeGeometry(1.1, 5, 6); }, 0x6b6685, 16, function (s) { return { x: s, y: s * 1.2, z: s, h: 3 * s }; });
      L('kristal', function () { return new THREE.OctahedronGeometry(0.9, 0); }, 0x6ee7f9, 8, function (s) { return { x: s * 0.6, y: s * 1.6, z: s * 0.6, h: s * 1.2 }; }, true);
      L('kristal2', function () { return new THREE.OctahedronGeometry(0.7, 0); }, 0xc084fc, 6, function (s) { return { x: s * 0.6, y: s * 1.4, z: s * 0.6, h: s }; }, true);
      batu(9);
    } else if (bm === 'kastil') {
      ulang = lapisPasang(function () { L('pilar', function () { return new THREE.CylinderGeometry(0.9, 1.0, 6, 8); }, 0xb9c0cf, 9, function () { return { x: 1, y: 1, z: 1, h: 3 }; }); });
      ulang(function () { L('pilarTopi', function () { return new THREE.BoxGeometry(2.4, 0.6, 2.4); }, 0x8f98aa, 9, function () { return { x: 1, y: 1, z: 1, h: 6.2 }; }); });
      ulang = lapisPasang(function () { L('obor', function () { return new THREE.BoxGeometry(0.4, 1.2, 0.4); }, 0x4a3b2a, 6, function () { return { x: 1, y: 1, z: 1, h: 0.6 }; }); });
      ulang(function () { L('api', function () { return new THREE.SphereGeometry(0.4, 6, 5); }, 0xffb347, 6, function () { return { x: 1, y: 1, z: 1, h: 1.5 }; }, true); });
      batu(6);
    } else if (bm === 'gurun') {
      ulang = lapisPasang(function () { L('kaktus', function () { return new THREE.CylinderGeometry(0.4, 0.45, 3, 7); }, 0x3f8f4f, 12, function (s) { return { x: s, y: s, z: s, h: 1.5 * s }; }); });
      ulang(function () { L('kaktus2', function () { return new THREE.CylinderGeometry(0.22, 0.25, 1.2, 6); }, 0x3f8f4f, 12, function (s) { return { x: s, y: s, z: s, h: 2 * s }; }, false, { x: 0.7, y: 0, z: 0 }); });
      L('bukit', function () { return new THREE.SphereGeometry(4, 10, 6); }, warna(tb.tanah2, '#d4b370'), 5, function (s) { return { x: s, y: 0.25, z: s, h: 0 }; });
      batu(8);
    } else if (bm === 'rawa') {
      // pohon mati berlumut (tubuh, lumut, cabang atas); pohon hanya di tanah rendah
      ulang = lapisPasang(function () { L('batangMati', function () { return new THREE.CylinderGeometry(0.22, 0.42, 6, 6); }, 0x2a1a0a, 16, function (s) { return { x: s, y: s, z: s, h: 3 * s, maxH: 5 }; }); });
      ulang(function () { L('lumutMati', function () { return new THREE.BoxGeometry(0.75, 1.3, 0.75); }, 0x2a4a1a, 16, function (s) { return { x: s, y: s, z: s, h: 1.4 * s, maxH: 5 }; }); }, true);
      ulang(function () { L('cabangMati', function () { return new THREE.CylinderGeometry(0.08, 0.2, 3.2, 5); }, 0x1a0a05, 16, function (s) { return { x: s, y: s, z: s, h: 7.4 * s, maxH: 5 }; }); });
      L('alang', function () { return new THREE.ConeGeometry(0.12, 1.6, 4); }, 0x3a5a2a, 30, function (s) { return { x: 1, y: s * 0.8, z: 1, h: 0.64 * s, maxH: 5 }; });
      kolamRawa(g, ox, oz);
      pohonLapis(g, ox, oz, 'willow', 5, 0.46);
      batu(6);
    } else if (bm === 'tercemar') {
      pohonLapis(g, ox, oz, 'ungu', grafik === 'hemat' ? 6 : 10, 0.48);
      ulang = lapisPasang(function () { L('batangMati', function () { return new THREE.CylinderGeometry(0.22, 0.42, 6, 6); }, 0x241830, 9, function (s) { return { x: s, y: s, z: s, h: 3 * s, maxH: 6 }; }); });
      ulang(function () { L('cabangMati', function () { return new THREE.CylinderGeometry(0.08, 0.2, 3.2, 5); }, 0x1a1024, 9, function (s) { return { x: s, y: s, z: s, h: 7.4 * s, maxH: 6 }; }); });
      L('kristal', function () { return new THREE.OctahedronGeometry(0.9, 0); }, 0xb44cff, 9, function (s) { return { x: s * 0.5, y: s * 1.3, z: s * 0.5, h: s * 0.9 }; }, true);
      L('rumputUngu', function () { return new THREE.ConeGeometry(0.28, 0.55, 5); }, 0x7a3a9a, 90, function (s) { return { x: s, y: s * 0.8, z: s, h: 0.22 * s, maxH: 9 }; });
      batu(9);
    }
    if (hijau(warnaPetak(bm, 0))) {
      var rw = new THREE.Color(warna(tb.tanah, '#5a9a44')).multiplyScalar(0.92).getHex(), rw2 = new THREE.Color(warna(tb.tanah2, '#5a9a44')).multiplyScalar(1.12).getHex();
      L('rumput', function () { return new THREE.ConeGeometry(0.3, 0.5, 5); }, rw, 110, function (s) { return { x: s, y: s * 0.8, z: s, h: 0.2 * s, maxH: 9 }; });
      L('rumput2', function () { return new THREE.ConeGeometry(0.22, 0.35, 5); }, rw2, 90, function (s) { return { x: s, y: s * 0.8, z: s, h: 0.14 * s, maxH: 9 }; });
    } else if (bm === 'salju') {
      L('rumputSalju', function () { return new THREE.ConeGeometry(0.26, 0.55, 5); }, 0x7fb0dc, 90, function (s) { return { x: s, y: s * 0.8, z: s, h: 0.22 * s, maxH: 9 }; });
    } else if (bm === 'gurun') {
      L('semakGurun', function () { return new THREE.ConeGeometry(0.28, 0.45, 5); }, 0x9c8a4a, 40, function (s) { return { x: s, y: s * 0.8, z: s, h: 0.18 * s, maxH: 9 }; });
    }
    rng = simpan; sarangKini = null; pemukimanKini = null; dunia.add(g);
    var dn; { for (var du = -1; du <= 1; du++) for (var dv = -1; dv <= 1; dv++) { dn = danauPetak(Math.round(ox / 360) + du, Math.round(oz / 360) + dv); if (dn && chunkDari(dn.x) === cx && chunkDari(dn.z) === cz) bangunDanau(g, dn); } }
    if (pk) bangunPemukiman(g, pk);
    if (si) { if (mabar && mabar.logika) hapusLogika(g.userData.key); if (si.jenis === 'goa') bangunGoa(g, si, bm); else bangunSarang(g, si, bm); isiSarang(g, si, bm); }
    return g;
  }
  // ---------- sarang monster & goa bos: satu per chunk tertentu, ditentukan acak tetap dari benih dunia ----------
  var SARANG = {}, sarangPulih = {};
  function infoSarang(cx, cz) {
    var k = (cx + 5000) * 10007 + (cz + 5000); if (k in SARANG) return SARANG[k];
    var r = null;
    if (Math.max(Math.abs(cx), Math.abs(cz)) > 1 && !pemukimanChunk(cx, cz) && !dekatPohon(cx * UC, cz * UC, 22)) {
      var h = hash2(cx * 11 + 3, cz * 17 + 7) % 1000;
      if (h < 300) {
        // goa bos diberi jarak: kalau dua calon goa berdekatan (selisih <= 2 chunk), hanya satu yang jadi goa, sisanya sarang
        var goa = h < 70, a, b, hn;
        for (a = -2; goa && a <= 2; a++) for (b = -2; goa && b <= 2; b++) { if (!a && !b) continue; hn = hash2((cx + a) * 11 + 3, (cz + b) * 17 + 7) % 1000; if (hn < h || (hn === h && (a < 0 || (a === 0 && b < 0)))) goa = false; }
        var sisa = !goa;
        for (a = -1; sisa && a <= 1; a++) for (b = -1; sisa && b <= 1; b++) { if (!a && !b) continue; hn = hash2((cx + a) * 11 + 3, (cz + b) * 17 + 7) % 1000; if (hn < h || (hn === h && (a < 0 || (a === 0 && b < 0)))) sisa = false; }
        if (!goa && !sisa) return (SARANG[k] = null);
        var jn = goa ? 'goa' : 'sarang', h2 = hash2(cx * 19 + 5, cz * 23 + 11), x = cx * UC + ((h2 % 15) - 7), z = cz * UC + (((h2 >>> 8) % 15) - 7);
        r = { jenis: jn, x: x, z: z, r: jn === 'goa' ? 10 : 7, idx: (h2 >>> 16) % 10, key: cx + ',' + cz, cx: cx, cz: cz, k: (h2 >>> 4) % 4, h: tinggiDasar(x, z), n: 5 + (h2 >>> 12) % 3, leash: jn === 'goa' ? 24 : 20 };
        if (pemukimanDi(cx, cz).some(function (q) { return Math.max(Math.abs(x - q.x), Math.abs(z - q.z)) < q.r + r.r + 4; })) r = null;
        if (r && danauDekat(x, z, r.r + 6)) r = null;
        if (r && diJalan(x, z, r.r + 3)) r = null;   // goa/sarang tidak menutup jalan
      }
    }
    return (SARANG[k] = r);
  }
  // peta koordinat lokal goa (pintu menghadap +z lokal) ke dunia, diputar kelipatan 90 derajat
  function keDunia(si, lx, lz) {
    switch (si.k) { case 0: return [si.x + lx, si.z + lz]; case 1: return [si.x + lz, si.z - lx]; case 2: return [si.x - lx, si.z - lz]; default: return [si.x - lz, si.z + lx]; }
  }
  function keLokal(si, dx, dz) {
    switch (si.k) { case 0: return [dx, dz]; case 1: return [-dz, dx]; case 2: return [-dx, -dz]; default: return [dz, -dx]; }
  }
  function labelSarang(teks, warnaCss) {
    var cv = document.createElement('canvas'); cv.width = 512; cv.height = 96; var c = cv.getContext('2d');
    c.fillStyle = 'rgba(15,15,25,0.75)'; c.fillRect(0, 0, 512, 96); c.strokeStyle = warnaCss; c.lineWidth = 6; c.strokeRect(3, 3, 506, 90);
    c.fillStyle = '#fff'; c.font = 'bold 38px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(teks, 256, 50, 480);
    var tx = new THREE.CanvasTexture(cv), sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true }));
    sp.scale.set(9, 1.7, 1); sp.userData.tekstur = tx; return sp;
  }
  function bangunSarang(g, si, bm) {
    var tb = temaBiom(bm), t = monSarang(si, bm), y0 = si.h, i, a, q, tanahG = new THREE.Color(warna(tb.tanah2, '#6a4')).multiplyScalar(0.55).getHex(), batuG = new THREE.Color(warna(tb.batu, '#888')).multiplyScalar(0.8).getHex(), wm = warnaHex(t.warna);
    var gB = geo('batu', function () { return new THREE.DodecahedronGeometry(1, 0); }), gS = geo('bola', function () { return new THREE.SphereGeometry(1, 10, 6); });
    q = new THREE.Mesh(gS, bahan(tanahG)); q.scale.set(4.4, 1.3, 4.4); q.position.set(si.x, y0, si.z); g.add(q);
    for (i = 0; i < 9; i++) { a = i / 9 * 6.283; q = new THREE.Mesh(gB, bahan(batuG)); var s = 0.8 + ((i * 37) % 5) * 0.12; q.scale.set(s, s * 0.8, s); q.position.set(si.x + Math.cos(a) * 5.2, y0 + s * 0.4, si.z + Math.sin(a) * 5.2); q.rotation.y = i; g.add(q); }
    for (i = 0; i < 4; i++) { a = i * 1.57 + 0.6; q = new THREE.Mesh(gS, bahan(wm)); q.scale.set(0.5, 0.7, 0.5); q.position.set(si.x + Math.cos(a) * 1.5, y0 + 1.5, si.z + Math.sin(a) * 1.5); g.add(q); }
    q = new THREE.Mesh(geoKotak, bahan(0x6b4a2a)); q.scale.set(0.3, 4, 0.3); q.position.set(si.x, y0 + 2, si.z - 5.8); g.add(q);
    var p = labelSarang('Sarang ' + t.nama, '#' + new THREE.Color(wm).getHexString()); p.position.set(si.x, y0 + 5.2, si.z - 5.8); g.add(p);
  }
  function bangunGoa(g, si, bm, logika) {
    var tb = temaBiom(bm), y0 = si.h, tier = tierDungeon(si), wb = new THREE.Color(warna(tb.batu, '#777')).multiplyScalar(0.7).getHex(), i, q;
    function kotak(lx, ly, lz, w, h, d, wr, padat) {
      var p = keDunia(si, lx, lz), sw = (si.k % 2) ? d : w, sd = (si.k % 2) ? w : d;
      if (padat) PENGHALANG.push({ x0: p[0] - sw / 2, x1: p[0] + sw / 2, z0: p[1] - sd / 2, z1: p[1] + sd / 2, k: si.key });
      if (logika) return null;
      var m = new THREE.Mesh(geoKotak, bahan(wr)); m.scale.set(sw, h, sd); m.position.set(p[0], y0 + ly + h / 2, p[1]); g.add(m); return m;
    }
    kotak(-3.4, 0, 0, 1.8, 8, 1.8, wb, true); kotak(3.4, 0, 0, 1.8, 8, 1.8, wb, true); kotak(0, 8, 0, 9, 1.6, 2, wb, false);
    kotak(-5.2, 0, 0.4, 1.4, 1.6, 1.4, wb, false); kotak(5.2, 0, -0.3, 1.2, 1.2, 1.2, wb, false);
    if (logika) return;
    var hx = DG_HEX[tier], pm = new THREE.Mesh(new THREE.PlaneGeometry(5, 8), new THREE.MeshBasicMaterial({ color: hx, transparent: true, opacity: 0.55, side: THREE.DoubleSide })), pp = keDunia(si, 0, 0);
    pm.position.set(pp[0], y0 + 4, pp[1]); pm.rotation.y = si.k * Math.PI / 2; g.add(pm);
    var gB = geo('batu', function () { return new THREE.DodecahedronGeometry(1, 0); });
    for (i = 0; i < 8; i++) { var an = i / 8 * 6.283, s2 = 0.9 + ((i * 31) % 5) * 0.2; q = new THREE.Mesh(gB, bahan(wb)); q.scale.set(s2, s2 * 0.8, s2); q.position.set(si.x + Math.cos(an) * 6.5, y0 + s2 * 0.4, si.z + Math.sin(an) * 6.5); q.rotation.y = i; g.add(q); }
    [-1, 1].forEach(function (sg) { var po = keDunia(si, sg * 4.4, 2.2); q = new THREE.Mesh(geoKotak, bahan(0x4a3b2a)); q.scale.set(0.3, 1.8, 0.3); q.position.set(po[0], y0 + 0.9, po[1]); g.add(q); q = new THREE.Mesh(new THREE.SphereGeometry(0.4, 6, 5), bahan(0xffb347, true)); q.position.set(po[0], y0 + 2.1, po[1]); g.add(q); });
    var lb = labelSarang('Dungeon ' + DG_NAMA[tier] + ' ' + '★'.repeat(tier), DG_WARNA[tier]); lb.position.set(pp[0], y0 + 10.8, pp[1]); g.add(lb);
    g.userData.goa = { p: pm };
    g.userData.gerbang = { x: si.x, z: si.z, nama: 'Gerbang Dungeon ' + DG_NAMA[tier], aksi: 'dungeon', si: si, tier: tier, bm: bm };
  }
  function pudarGoa(g) { var go = g.userData.goa; if (go && go.p) go.p.material.opacity = 0.45 + 0.2 * Math.sin(waktu * 3); }
  function jarakKameraDg(jr) {
    var cp = Math.cos(kamera.pitch), sx = Math.sin(kamera.yaw), cz = Math.cos(kamera.yaw), st;
    for (st = 0.6; st <= jr * cp; st += 0.5) {
      var x = P.x + sx * st, z = P.z + cz * st;
      for (var i = 0; i < PENGHALANG.length; i++) { var q = PENGHALANG[i]; if (x > q.x0 - 0.4 && x < q.x1 + 0.4 && z > q.z0 - 0.4 && z < q.z1 + 0.4) return Math.max(2.4, (st - 0.8) / cp); }
    }
    return jr;
  }
  // ---------- DUNGEON: ruang bawah tanah terpisah dari dunia utama, 5 tingkat kesulitan ----------
  var DG_NAMA = ['', 'Mudah', 'Sedang', 'Sulit', 'Ngeri', 'Neraka', 'Kutukan', 'Mimpi Buruk', 'Legenda', 'Mitos', 'Kiamat'];
  var DG_WARNA = ['', '#4ade80', '#a3e635', '#facc15', '#fb923c', '#ef4444', '#f43f5e', '#ec4899', '#a855f7', '#6366f1', '#e879f9'];
  var DG_HEX = [0].concat(DG_WARNA.slice(1).map(function (w) { return parseInt(w.slice(1), 16); }));
  var DG_HP = [0, 1, 1.5, 2.2, 3.2, 4.6, 5.2, 5.8, 6.4, 7, 7.6], DG_ATK = [0, 1, 1.25, 1.6, 2.0, 2.5, 2.7, 2.9, 3.1, 3.3, 3.5], DG_Z = 40000, DG_P = 26;
  var DG_PAL = [null,
    { nama: 'Makam Pemula', lantai: 0x8a94b4, dinding: 0x6a7494, aksen: 0xbbddff, cahaya: 0xddffff, lantaiBos: 0xaa4a4a, dindingBos: 0x7a2020 },
    { nama: 'Katakomba Lumut', lantai: 0x7a9068, dinding: 0x5a7048, aksen: 0xaaff77, cahaya: 0xccff99, lantaiBos: 0x9a6a40, dindingBos: 0x6a4020 },
    { nama: 'Aula Beku', lantai: 0xbcd4ec, dinding: 0x9ab4d0, aksen: 0xcceeff, cahaya: 0xffffff, lantaiBos: 0x9ac0e8, dindingBos: 0x7a9ac8 },
    { nama: 'Jurang Bara', lantai: 0x8a4848, dinding: 0x5a2020, aksen: 0xff6633, cahaya: 0xff8844, lantaiBos: 0xaa4040, dindingBos: 0x7a1010 },
    { nama: 'Gua Kristal', lantai: 0x8a7ab0, dinding: 0x6a5a90, aksen: 0xbb99dd, cahaya: 0xddbbff, lantaiBos: 0xaa5aaa, dindingBos: 0x7a2a7a },
    { nama: 'Perpustakaan Kuno', lantai: 0xaa9060, dinding: 0x8a7040, aksen: 0xddcc88, cahaya: 0xffdd77, lantaiBos: 0xaa6060, dindingBos: 0x7a4040 },
    { nama: 'Kuil Tulang', lantai: 0xcdccbc, dinding: 0xadac9c, aksen: 0xeeedcc, cahaya: 0xffffcc, lantaiBos: 0xbb7060, dindingBos: 0x8b5040 },
    { nama: 'Benteng Bayangan', lantai: 0x5a4a7a, dinding: 0x3a2a5a, aksen: 0xaa88dd, cahaya: 0xbb99ee, lantaiBos: 0x7a3a5a, dindingBos: 0x4a1a3a },
    { nama: 'Tungku Iblis', lantai: 0x8a3828, dinding: 0x6a2010, aksen: 0xee6633, cahaya: 0xff7744, lantaiBos: 0xaa2020, dindingBos: 0x700808 },
    { nama: 'Takhta Kehampaan', lantai: 0x2a2a3a, dinding: 0x1a1a2a, aksen: 0xaa88ee, cahaya: 0xbb99ff, lantaiBos: 0x3a1050, dindingBos: 0x200038 }];
  function tierDungeon(si) { return Math.max(1, Math.min(10, 1 + Math.floor(Math.hypot(si.x, si.z) / 170) + ((si.idx % 3) - 1))); }
  function dgTipe(t, tier, elit) {
    var u = {}, k; for (k in t) u[k] = t[k];
    u.hp = t.hp * DG_HP[tier] * (elit ? 2 : 1); u.serangan = t.serangan * DG_ATK[tier] * (elit ? 1.3 : 1);
    if (elit) { u.nama = 'Elit ' + t.nama; u.ukuran = t.ukuran * 1.3; u.elit = true; }
    return u;
  }
  function dgKotak(grup, x0, x1, z0, z1, h, wr, kunci, basic) {
    var m = new THREE.Mesh(geoKotak, basic ? new THREE.MeshBasicMaterial({ color: wr, transparent: true, opacity: 0.55 }) : bahan(wr));
    m.scale.set(x1 - x0, h, z1 - z0); m.position.set((x0 + x1) / 2, h / 2, (z0 + z1) / 2); grup.add(m);
    if (kunci) PENGHALANG.push({ x0: x0, x1: x1, z0: z0, z1: z1, k: kunci }); return m;
  }
  function dgPortal(grup, x, z, hex, nama, aksi) {
    var cincin = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.28, 8, 24), new THREE.MeshBasicMaterial({ color: hex })); cincin.position.set(x, 2.4, z); grup.add(cincin);
    var dlm = new THREE.Mesh(new THREE.CircleGeometry(1.95, 20), new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.45, side: THREE.DoubleSide })); dlm.position.set(x, 2.4, z); grup.add(dlm);
    var lb = labelSarang(nama, '#' + new THREE.Color(hex).getHexString()); lb.position.set(x, 5.6, z); grup.add(lb);
    return { x: x, z: z, nama: nama, aksi: aksi, dalam: dlm };
  }
  function dgRuangDi(x, z) { var d = dg, i; for (i = 0; i < d.ruang.length; i++) { var r = d.ruang[i]; if (Math.abs(x - r.cx) <= r.h && Math.abs(z - r.cz) <= r.h) return r; } return null; }
  function dgBuatPeta(n, tier) {   // denah bercabang: jalur utama + cabang buntu
    var kunci = {}, ruang = [{ gx: 0, gz: 0, tetangga: [], jarak: 0 }], DIR = [[0, 1], [1, 0], [-1, 0], [0, -1]];
    kunci['0,0'] = 0;
    function tambah(dari, dir) { var gx = ruang[dari].gx + DIR[dir][0], gz = ruang[dari].gz + DIR[dir][1], k = gx + ',' + gz; if (kunci[k] !== undefined) return -1; ruang.push({ gx: gx, gz: gz, tetangga: [dari], jarak: ruang[dari].jarak + 1 }); var id = ruang.length - 1; kunci[k] = id; ruang[dari].tetangga.push(id); return id; }
    var utama = Math.ceil(n * 0.55), cur = 0, tries = 0;
    while (ruang.length < utama && tries++ < 400) { var dr = rng() < 0.5 ? 0 : (rng() < 0.5 ? 1 : 2), nw = tambah(cur, dr); if (nw >= 0) cur = nw; }
    tries = 0; while (ruang.length < n && tries++ < 800) { var asal = 1 + Math.floor(rng() * (ruang.length - 1)), nw2 = tambah(asal, Math.floor(rng() * 4)); }
    return ruang;
  }
  function kunciDg(si) { return petaAktif + ':' + si.key; }
  function muatJeda(j) { var h = {}, k, maks = Date.now() + DG_JEDA; for (k in j || {}) if (+j[k] > Date.now()) h[k] = Math.min(+j[k], maks); return h; }
  function masukDungeon(o) {
    if (dg || status !== 'MAIN') return;
    if (mabar) { angkaDamage(P.x, 3, P.z, 'Dungeon belum tersedia saat mabar', 'sakit'); return; }
    var sisa = Math.ceil(((P.dgJeda && P.dgJeda[kunciDg(o.si)] || 0) - Date.now()) / 1000);
    if (sisa > 0) { angkaDamage(P.x, 3, P.z, '⏳ Dungeon jeda ' + Math.floor(sisa / 60) + ':' + ('0' + sisa % 60).slice(-2), 'sakit'); return; }
    var si = o.si, tier = o.tier, ros = roster(o.bm), n = 5 + Math.min(tier, 5) * 2 + Math.max(0, tier - 5), i, grup = new THREE.Group();
    var tb = temaBiom(o.bm), wd = new THREE.Color(warna(tb.batu, '#777')).multiplyScalar(0.5).getHex(), lt = new THREE.Color(warna(tb.tanah, '#555')).multiplyScalar(0.38).getHex(), lt2 = new THREE.Color(warna(tb.tanah2, '#555')).multiplyScalar(0.3).getHex();
    var peta = dgBuatPeta(n, tier), pal = DG_PAL[tier];
    // ruang bos: aula luas di ujung peta, menempel pada ruang paling selatan supaya tidak menimpa ruang lain
    var induk = 0; peta.forEach(function (r, k) { var q = peta[induk]; if (r.gz > q.gz || (r.gz === q.gz && r.jarak > q.jarak)) induk = k; });
    peta.push({ gx: peta[induk].gx, gz: peta[induk].gz + 1, tetangga: [induk], jarak: peta[induk].jarak + 1, bos: true, h: 20 + tier }); peta[induk].tetangga.push(peta.length - 1);
    peta.forEach(function (r, k) { if (!r.h) r.h = 13; var x = hashStr(o.si.key + ':' + k) % 100; r.jenis = r.bos ? 'bos' : k === 0 ? 'awal' : x < 18 ? 'harta' : x < 36 ? 'jebakan' : x < 56 ? 'kristal' : 'biasa'; });
    n = peta.length;
    dg = { tier: tier, si: si, bm: o.bm, ros: ros, n: n, grup: grup, asal: { x: P.x, z: P.z }, simpan: musuh, ruang: peta, objs: [], selesai: false, bosMati: false, bersih: 0 };
    var terjauh = n - 1; dg.akhir = terjauh;
    musuh.forEach(function (e) { e.m.akar.visible = false; e.bar.style.display = 'none'; }); musuh = [];
    peluru.forEach(function (q) { scene.remove(q.mesh); }); peluru = []; zona.forEach(function (q) { scene.remove(q.mesh); }); zona = []; jadwal = [];
    dunia.visible = false; tanahMesh.visible = false; kota.visible = false; npcObj.m.akar.visible = false;
    dg.simpanPeng = PENGHALANG; PENGHALANG = [];
    var SISI = [[0, 1, 'z', 1], [1, 0, 'x', 1], [-1, 0, 'x', -1], [0, -1, 'z', -1]], hias = new THREE.Group(); grup.add(hias);
    function gelap(c, f) { return new THREE.Color(c).multiplyScalar(f).getHex(); }
    peta.forEach(function (r, k) {
      r.i = k; r.lahir = k === 0; r.bersih = k === 0; r.gerbang = [];
      if (r.bos) { r.cx = peta[induk].cx; r.cz = peta[induk].cz + 13 + r.h; } else { r.cx = r.gx * 26; r.cz = DG_Z + r.gz * 26; }
      var h = r.h, lt = r.bos ? pal.lantaiBos : pal.lantai, wd = r.bos ? pal.dindingBos : pal.dinding, tinggi = r.bos ? 9 : 6;
      function balok(w, t, d, wr, x, y, z, basic) { var m = new THREE.Mesh(geoKotak, bahan(wr, basic)); m.scale.set(w, t, d); m.position.set(r.cx + x, y, r.cz + z); hias.add(m); return m; }
      function lingkar(rad, wr) { var i2, m, sd = Math.round(rad * 3); for (i2 = 0; i2 < sd; i2++) { var an = i2 / sd * 6.283; m = balok(0.7, 0.08, 0.7, wr, Math.cos(an) * rad, 0.04, Math.sin(an) * rad, true); } }
      function kristal(x, z, t, wr) { var m = new THREE.Mesh(geo('kristalG', function () { return new THREE.OctahedronGeometry(0.8, 0); }), bahan(wr, true)); m.scale.set(0.8, t, 0.8); m.position.set(r.cx + x, t * 0.7, r.cz + z); hias.add(m); }
      // lantai petak-petak dan tepian gelap
      var sisiU = r.bos ? 6 : 4, uk = h * 2 / sisiU, a2, b2;
      for (a2 = 0; a2 < sisiU; a2++) for (b2 = 0; b2 < sisiU; b2++) balok(uk, 0.2, uk, gelap(lt, (a2 + b2) & 1 ? 0.62 : 0.52), -h + uk * (a2 + 0.5), -0.1, -h + uk * (b2 + 0.5));
      SISI.forEach(function (sd) {
        var nb = null; r.tetangga.forEach(function (t) { if (peta[t].gx === r.gx + sd[0] && peta[t].gz === r.gz + sd[1]) nb = t; });
        var ax = sd[2], off = sd[3] * (h - 1); // dinding di batas ruang
        function seg(a0, a1, t, wr, kunci, basic) { return ax === 'z' ? dgKotak(grup, r.cx + a0, r.cx + a1, r.cz + off - 1, r.cz + off + 1, t, wr, kunci, basic) : dgKotak(grup, r.cx + off - 1, r.cx + off + 1, r.cz + a0, r.cz + a1, t, wr, kunci, basic); }
        function tepi(a0, a1) { var d0 = (a0 + a1) / 2, l = a1 - a0; if (ax === 'z') balok(l, 0.4, 2.2, pal.aksen, d0, tinggi + 0.2, off, true); else balok(2.2, 0.4, l, pal.aksen, off, tinggi + 0.2, d0, true); }
        if (nb === null) { seg(-h, h, tinggi, wd, 'dg'); tepi(-h, h); }
        else { seg(-h, -3, tinggi, wd, 'dg'); seg(3, h, tinggi, wd, 'dg'); tepi(-h, -3); tepi(3, h); var gm = seg(-3, 3, 6, 0xff3355, null, true); gm.visible = false; var rc = ax === 'z' ? { x0: r.cx - 3, x1: r.cx + 3, z0: r.cz + off - 0.6, z1: r.cz + off + 0.6 } : { x0: r.cx + off - 0.6, x1: r.cx + off + 0.6, z0: r.cz - 3, z1: r.cz + 3 }; rc.k = 'dgG' + k; r.gerbang.push({ rc: rc, mesh: gm }); }
      });
      // pilar sudut berlampu
      [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(function (c) { balok(2.4, tinggi + 1, 2.4, gelap(wd, 1.25), c[0] * (h - 3), (tinggi + 1) / 2, c[1] * (h - 3)); balok(1, 1, 1, pal.cahaya, c[0] * (h - 3), tinggi + 1.6, c[1] * (h - 3), true); PENGHALANG.push({ x0: r.cx + c[0] * (h - 3) - 1.2, x1: r.cx + c[0] * (h - 3) + 1.2, z0: r.cz + c[1] * (h - 3) - 1.2, z1: r.cz + c[1] * (h - 3) + 1.2, k: 'dg' }); });
      var j2, an2;
      if (r.jenis === 'kristal') { for (j2 = 0; j2 < 6; j2++) { an2 = j2 / 6 * 6.283 + 0.5; kristal(Math.cos(an2) * 8, Math.sin(an2) * 8, 1.4 + (j2 % 3) * 0.6, pal.cahaya); } lingkar(6, pal.aksen); }
      else if (r.jenis === 'harta') { for (j2 = 0; j2 < 7; j2++) { an2 = j2 / 7 * 6.283; var gx2 = Math.cos(an2) * 8, gz2 = Math.sin(an2) * 8; balok(1.4, 0.6, 1.4, 0xffd23f, gx2, 0.3, gz2); balok(0.7, 0.5, 0.7, 0xffee88, gx2, 0.85, gz2, true); } }
      else if (r.jenis === 'jebakan') { for (j2 = 0; j2 < 9; j2++) { var tx2 = ((j2 % 3) - 1) * 6, tz2 = (Math.floor(j2 / 3) - 1) * 6; balok(1.8, 0.15, 1.8, 0x3a3a3a, tx2, 0.07, tz2); balok(0.35, 0.7, 0.35, pal.aksen, tx2, 0.4, tz2, true); } }
      else if (r.jenis === 'awal') lingkar(5, pal.aksen);
      else if (r.jenis === 'biasa') { for (j2 = 0; j2 < 4; j2++) balok(1.4, 0.9, 1.4, gelap(wd, 1.15), (j2 % 2 ? 1 : -1) * (6 + j2), 0.45, (j2 < 2 ? -1 : 1) * 8); }
      else {   // aula bos: lingkaran sihir, deretan pilar, altar kristal di belakang
        lingkar(h * 0.25, pal.aksen); lingkar(h * 0.45, pal.aksen); lingkar(h * 0.62, pal.cahaya);
        for (j2 = 0; j2 < 8; j2++) { an2 = (j2 + 0.5) / 8 * 6.283; var px2 = Math.cos(an2) * h * 0.76, pz2 = Math.sin(an2) * h * 0.76; balok(2, 7, 2, gelap(wd, 1.3), px2, 3.5, pz2); balok(1.1, 1.1, 1.1, pal.cahaya, px2, 7.6, pz2, true); PENGHALANG.push({ x0: r.cx + px2 - 1, x1: r.cx + px2 + 1, z0: r.cz + pz2 - 1, z1: r.cz + pz2 + 1, k: 'dg' }); }
        balok(9, 1, 3.5, gelap(wd, 1.4), 0, 0.5, h - 4); kristal(0, h - 4, 4, pal.cahaya); kristal(-3.5, h - 4, 2, pal.aksen); kristal(3.5, h - 4, 2, pal.aksen);
      }
      // obor
      for (var sx = -1; sx <= 1; sx += 2) { balok(0.4, 1.5, 0.4, 0x4a3b2a, sx * (h - 3), 0.75, 2); balok(0.6, 0.6, 0.6, pal.cahaya, sx * (h - 3), 1.9, 2, true); }
    });
    gabungStatis(hias); dg.hias = hias;
    var r0 = peta[0], pa = dgPortal(grup, r0.cx - 7, r0.cz - 6, 0x9b5de5, 'Keluar ke dunia', 'keluarDg'); dg.objs.push(pa); dg.portalAwal = pa;
    var jd = labelSarang(pal.nama + ' • Tingkat ' + tier, DG_WARNA[tier]); jd.position.set(r0.cx, 6.2, r0.cz + 5); grup.add(jd);
    var ak = peta[terjauh], lb2 = labelSarang('☠ Ruang Bos', '#ef4444'); lb2.position.set(ak.cx, 11, ak.cz); grup.add(lb2);
    scene.add(grup);
    P.x = r0.cx; P.z = r0.cz; P.y = 0; P.vy = 0; P.gy = 0; P.lx = P.x; P.lz = P.z; kamera.yaw = Math.PI; P.kebal = 1.5;
    var langit = gelap(pal.dinding, 0.28); scene.background.set(langit); scene.fog.color.set(langit); scene.fog.near = 22; scene.fog.far = 85;
    camera.position.set(P.x, 5, P.z - 9); sfx('naik'); gelombang(P.x, P.z, 6, DG_HEX[tier]);
    angkaDamage(P.x, 3.4, P.z, '🕳 ' + pal.nama + ' (' + DG_NAMA[tier] + ') • ' + n + ' ruang', 'kritis'); perbaruiHud();
  }
  function dgKunci(r, ya) {
    r.gerbang.forEach(function (g) {
      PENGHALANG = PENGHALANG.filter(function (q) { return q !== g.rc; });
      if (ya) PENGHALANG.push(g.rc); g.mesh.visible = ya;
    });
  }
  function dgIsiRuang(r) {
    var d = dg, tier = d.tier, ros = d.ros, si = d.si, j, t, elit, k = r.i, akhir = k === d.akhir, sk = { x: r.cx, z: r.cz, leash: 40, key: 'dg' + k }, daun = r.tetangga.length === 1 && k !== 0, bosSemua = tier >= 9, kali = (P.dgKali && P.dgKali[kunciDg(si)]) || 0;
    r.lahir = true; r.musuh = [];
    function taruh(tp, bos, el, ops) { var u = lahirkan(tp, r.cx + rnd(-7.5, 7.5), r.cz + rnd(-7.5, 7.5), bos, el, ops); u.dg = true; u.dgR = k; u.keadaan = 'patroli'; r.musuh.push(u); return u; }
    function jagoan(idxB, tierB, akh) { var tb = ros.b[(idxB + kali * 3) % 10]; if (d.bm === 'rawa') tb = tipeBos(BOS_RAWA[(idxB + tier + kali) % BOS_RAWA.length], tb.hp, tb.serangan); else if (akh) { var ib = (idxB + tier * 7 + kali * 5 + hashStr(d.bm)) % BOS_BARU.length; while (BOS_BARU[ib].bukanBos || BOS_BARU[ib].danau) ib = (ib + 1) % BOS_BARU.length; if (BOS_BARU[ib].voxel === 'hidra') ib = (ib + 1) % BOS_BARU.length; tb = tipeBos(ib, tb.hp, tb.serangan); } if (akh && tier === 10) tb = nagaSS(tb); if (!tb.jurus) buatJurus(tb, d.bm); var u = taruh(dgTipe(tb, tierB, false), true, false, { sarang: { x: r.cx, z: r.cz, leash: 40, key: 'dgB' + k }, lair: true }); if (akh) u.dgAkhir = true; else u.dgMini = true; return u; }
    if (akhir) {
      var bs = jagoan(si.idx, tier, true); bs.x = r.cx; bs.z = r.cz + 5; bs.m.akar.position.set(bs.x, 0, bs.z);
      if (tier === 10) { }   // Naga SS bertarung sendirian
      else if (bosSemua) { jagoan(si.idx + 3, 4, false); jagoan(si.idx + 6, 4, false); }
      else { var pool = ros.m.slice(0, Math.min(10, 3 + tier * 2)); for (j = 0; j < Math.min(tier, 3) * 2; j++) taruh(dgTipe(pool[Math.floor(rng() * pool.length)], tier, false), false, false, { sarang: sk }); }
      angkaDamage(r.cx, 4.4, r.cz - 4, '⚠ BOS: ' + bs.t.nama, 'kritis'); sfx('naik');
    } else if (bosSemua) {   // tingkat tertinggi: setiap ruang dijaga bos
      var nb = 1 + (k % 3 === 0 ? 1 : 0) + (daun ? 1 : 0); for (j = 0; j < nb; j++) jagoan(si.idx + k * 3 + j * 2 + 1, 3 + (daun ? 1 : 0), false);
      angkaDamage(r.cx, 4.2, r.cz - 4, '⚠ Ruang para bos!', 'kritis');
    } else {
      var n = 3 + Math.min(tier, 5) + Math.floor(r.jarak / 3) + (daun ? 2 : 0), pool2 = ros.m.slice(0, Math.min(10, 3 + tier * 2));
      for (j = 0; j < n; j++) { t = pool2[Math.floor(rng() * pool2.length)]; elit = tier >= 3 && rng() < Math.min(0.4, 0.12 * (tier - 2)); taruh(dgTipe(t, tier, elit), false, elit, { sarang: sk }); }
      if (tier >= 3 && daun) { jagoan(si.idx + k + 2, Math.max(1, tier - 2), false); angkaDamage(r.cx, 4.2, r.cz - 4, '⚠ Penjaga ruang', 'kritis'); }
    }
    dgKunci(r, true);
  }
  function nagaSS(dasar) {   // bos tingkat 10: Naga Kehampaan peringkat SS (model Raja Naga, lebih besar)
    var i = BOS_BARU.map(function (b) { return b.nama; }).indexOf('Raja Naga'), t = tipeBos(i, dasar.hp, dasar.serangan);
    t.nama = 'Naga Kehampaan'; t.rank = 'SS'; t.ukuran = 4; t.hp *= 0.6; return t;
  }
  var tblKeluarDg = null, yakinKeluar = 0;
  function tombolKeluarDg() {   // selalu bisa pulang lewat pintu masuk, walau ruangan masih terkunci
    var ya = !!dg && !dg.guild && status === 'MAIN' && !P.mati;
    if (!tblKeluarDg) {
      if (!ya) return;
      tblKeluarDg = dom('div'); tblKeluarDg.style.cssText = 'position:absolute;right:12px;top:70px;z-index:8;padding:8px 12px;border-radius:18px;background:rgba(0,0,0,.6);border:2px solid #ffd166;color:#fff;font-weight:800;font-size:13px';
      tblKeluarDg.addEventListener('click', function () { if (Date.now() < yakinKeluar) { yakinKeluar = 0; keluarDungeon(false); } else yakinKeluar = Date.now() + 3000; });
      kotak.appendChild(tblKeluarDg);
    }
    tblKeluarDg.style.display = ya ? 'block' : 'none'; if (ya) tblKeluarDg.textContent = Date.now() < yakinKeluar ? 'Ketuk lagi untuk keluar' : '🚪 Keluar';
  }
  function dgTik(dt) {
    if (dg.guild) { dg.objs.forEach(function (o) { if (o.dalam) o.dalam.material.opacity = 0.35 + 0.15 * Math.sin(waktu * 3); }); return; }
    var d = dg, r = dgRuangDi(P.x, P.z), i;
    if (r && !r.lahir && Math.abs(P.x - r.cx) < r.h - 3.5 && Math.abs(P.z - r.cz) < r.h - 3.5) dgIsiRuang(r);
    for (i = 1; i < d.n; i++) {
      r = d.ruang[i]; if (!r.lahir || r.bersih) continue;
      if (!musuh.some(function (q) { return q.dgR === i && !q.mati; })) {
        r.bersih = true; d.bersih++; dgKunci(r, false); angkaDamage(r.cx, 3.4, r.cz, '🚪 Ruang bersih! (' + d.bersih + '/' + (d.n - 1) + ')', 'kritis'); sfx('naik');
        if (r.tetangga.length === 1) for (var c = 0; c < 4; c++) jatuhOrb(r.cx + rnd(-3, 3), r.cz + rnd(-3, 3), 'koin', 12 * d.tier);
      }
    }
    if (!d.selesai && d.bersih >= d.n - 1 && d.bosMati) dgSelesai();
    d.objs.forEach(function (o) { if (o.dalam) o.dalam.material.opacity = 0.35 + 0.15 * Math.sin(waktu * 3); });
    d.ruang.forEach(function (q) { q.gerbang.forEach(function (g) { if (g.mesh.visible) g.mesh.material.opacity = 0.45 + 0.15 * Math.sin(waktu * 5); }); });
  }
  function dgPanggil() {
    if (dg.guild) return null;
    var d = dg, r = dgRuangDi(P.x, P.z) || d.ruang[d.akhir];
    if (musuh.filter(function (q) { return q.dgR === r.i && !q.mati; }).length >= 14) return null;
    var t = d.ros.m[Math.floor(rng() * Math.min(10, 3 + d.tier * 2))], u = lahirkan(dgTipe(t, d.tier, false), r.cx + rnd(-8, 8), r.cz + rnd(-8, 8), false, false, { sarang: { x: r.cx, z: r.cz, leash: 40, key: 'dg' + r.i } });
    u.dg = true; u.dgR = r.i; return u;
  }
  function dgBosMati(e) {
    var d = dg; if (!d) return; var tier = d.tier, i;
    if (e.dgMini) { angkaDamage(e.x, 4.6, e.z, '🏆 Penjaga tumbang!', 'kritis'); sfx('naik'); for (i = 0; i < 4; i++) jatuhOrb(e.x + rnd(-2, 2), e.z + rnd(-2, 2), 'koin', 10 * tier + 10); return; }
    d.bosMati = true; d.posBos = { x: e.x, z: e.z }; angkaDamage(e.x, 4.8, e.z, '🏆 BOS TUMBANG!' + (d.bersih < d.n - 1 ? ' Bersihkan semua ruang.' : ''), 'kritis'); sfx('naik'); gelombang(e.x, e.z, 10, DG_HEX[tier]);
  }
  function dgSelesai() {
    var d = dg, tier = d.tier, i, ps = d.posBos || { x: d.ruang[d.akhir].cx, z: d.ruang[d.akhir].cz }; d.selesai = true;
    (P.dgJeda || (P.dgJeda = {}))[kunciDg(d.si)] = Date.now() + DG_JEDA; (P.dgKali || (P.dgKali = {}))[kunciDg(d.si)] = (P.dgKali[kunciDg(d.si)] || 0) + 1; simpanProgres();   // jeda hanya untuk dungeon ini
    sarangPulih[d.si.key] = waktu; angkaDamage(ps.x, 4.8, ps.z, '🏆 DUNGEON ' + DG_NAMA[tier].toUpperCase() + ' TAKLUK!', 'kritis'); sfx('naik'); gelombang(ps.x, ps.z, 10, DG_HEX[tier]); partikel(ps.x, 1.5, ps.z, 30, DG_HEX[tier]);
    var it = pilihJatuhan(Math.max(Math.min(tier, 5), tahap - 1)); if (it) jatuhOrb(ps.x, ps.z - 2, 'barang', 0, it.id);
    if (tier >= 3) { var it2 = pilihJatuhan(Math.max(Math.min(tier, 5), tahap - 1)); if (it2) jatuhOrb(ps.x + 1.5, ps.z - 2, 'barang', 0, it2.id); }
    for (i = 0; i < 8 + tier * 3; i++) jatuhOrb(ps.x + rnd(-3, 3), ps.z + rnd(-3, 3), 'koin', Math.round(18 * tier + 20));
    for (i = 0; i < 6; i++) jatuhOrb(ps.x + rnd(-3, 3), ps.z + rnd(-3, 3), 'xp', 40 * tier);
    dapatXp(60 * tier * tier); skor += 50;
    var ak = d.ruang[d.akhir], pa = dgPortal(d.grup, ak.cx + 7, ak.cz - 7, 0xffd166, 'Keluar (dungeon selesai)', 'keluarDg'); d.objs.push(pa); perbaruiHud();
  }
  function keluarDungeon(kalah) {
    var d = dg; if (!d) return;
    musuh.forEach(function (e) { scene.remove(e.m.akar); if (e.bar) e.bar.remove(); }); peluru.forEach(function (q) { scene.remove(q.mesh); }); peluru = []; zona.forEach(function (q) { scene.remove(q.mesh); }); zona = []; jadwal = [];
    if (d.hias) d.hias.children.forEach(function (c) { c.geometry.dispose(); });
    scene.remove(d.grup); d.grup.traverse(function (o) { if (o.userData && o.userData.tekstur) { o.userData.tekstur.dispose(); o.material.dispose(); } });
    musuh = d.simpan; musuh.forEach(function (e) { e.m.akar.visible = true; }); PENGHALANG = d.simpanPeng; dg = null;
    dunia.visible = true; tanahMesh.visible = true; kota.visible = true; npcObj.m.akar.visible = true; tcx = tcz = null;
    if (d.guild) warga = warga.filter(function (w) { if (w.k !== 'guild') return true; if (w.gelEl) w.gelEl.remove(); return false; });
    if (kalah) { P.x = 0; P.z = 33; P.mati = 0; P.hp = P.hpMax; P.en = P.enMax; P.sta = 100; P.m.akar.rotation.x = 0; P.kebal = 3; }
    else if (d.guild) { P.x = d.asal.x; P.z = d.asal.z; }
    else { var kl = keDunia(d.si, 0, 6); P.x = kl[0]; P.z = kl[1]; P.kebal = 1.5; }
    P.y = 0; P.vy = 0; P.gy = undefined; P.lx = P.x + 99; cx0 = cz0 = null; perbaruiDunia(true);
    var bm = biomDi(P.x, P.z); scene.background.copy(warnaLangit(bm)); scene.fog.color.copy(warnaKabut(bm)); camera.position.set(P.x, 6, P.z + 9);
    sfx('naik'); angkaDamage(P.x, 3, P.z, d.guild ? 'Keluar dari Guild' : kalah ? 'Kamu tumbang di dungeon, dibawa pulang ke kota' : (d.selesai ? 'Kembali dengan hasil jarahan!' : 'Keluar dari dungeon'), 'kritis'); simpanProgres(); perbaruiHud();
  }
  // ---------- guild petualang: ruang dalam terpisah (seperti dungeon), masuk lewat portal di pintu ----------
  var GZ = 60000, pintuGuild = null, bukaMisi = function () { };
  function masukGuild() {
    if (dg || status !== 'MAIN') return;
    if (mabar) { angkaDamage(P.x, 3, P.z, 'Guild belum tersedia saat mabar', 'sakit'); return; }
    var grup = new THREE.Group(), st = new THREE.Group(); grup.add(st);
    dg = { guild: true, tier: 1, grup: grup, asal: { x: P.x, z: P.z }, simpan: musuh, ruang: [], gerbang: [], objs: [], n: 1 };
    musuh.forEach(function (e) { e.m.akar.visible = false; e.bar.style.display = 'none'; }); musuh = [];
    peluru.forEach(function (q) { scene.remove(q.mesh); }); peluru = []; zona.forEach(function (q) { scene.remove(q.mesh); }); zona = []; jadwal = [];
    dunia.visible = false; tanahMesh.visible = false; kota.visible = false; npcObj.m.akar.visible = false;
    dg.simpanPeng = PENGHALANG; PENGHALANG = [];
    function K(w, h, d, wr, x, y, z, padat) {
      var m = new THREE.Mesh(geoKotak, bahan(wr)); m.scale.set(w, h, d); m.position.set(x, y, GZ + z); st.add(m);
      if (padat) PENGHALANG.push({ x0: x - w / 2, x1: x + w / 2, z0: GZ + z - d / 2, z1: GZ + z + d / 2, k: 'guild' });
      return m;
    }
    for (var i = -3; i <= 3; i++) K(3, 0.2, 22, i % 2 ? 0x8a5a32 : 0x7c4f2b, i * 3, -0.1, 0);   // lantai papan
    K(5, 0.04, 15, 0x991b1b, 0, 0.02, -1);   // karpet
    K(22, 5, 1, 0xc9a66b, 0, 2.5, 11.5, true); K(22, 5, 1, 0xb8955c, 0, 2.5, -11.5, true); K(1, 5, 22, 0xbd9a62, -11, 2.5, 0, true); K(1, 5, 22, 0xbd9a62, 11, 2.5, 0, true);
    [-10.3, 10.3].forEach(function (x) { [-7, 0, 7].forEach(function (z) { K(0.5, 5, 0.5, 0x5a3a1a, x, 2.5, z); }); });
    K(9, 1.2, 1.2, 0x6b3a1e, 0, 0.6, 5.5, true); K(9.4, 0.15, 1.5, 0xd4a017, 0, 1.27, 5.5);   // meja resepsionis
    [-4, 4].forEach(function (x) { K(1.6, 3.4, 0.1, 0x1d4ed8, x, 2.8, 10.9); K(0.5, 0.5, 0.12, 0xffd166, x, 3.2, 10.85); });
    [[-6.5, -5], [6.5, -5], [6.5, 2]].forEach(function (q) { K(2.4, 0.2, 2.4, 0x8b5a2b, q[0], 0.95, q[1], true); K(0.3, 0.9, 0.3, 0x5a3a1a, q[0], 0.45, q[1]); K(0.3, 0.35, 0.3, 0xf59e0b, q[0] + 0.5, 1.2, q[1]); });
    K(0.3, 3, 5.2, 0x5a3a1a, -10.4, 2.2, 2, true);   // papan misi
    [[0.6, 2.6, '#fef3c7'], [2, 2.2, '#fde68a'], [3.3, 2.7, '#fef9c3'], [1.3, 1.4, '#fde68a'], [2.9, 1.3, '#fef3c7']].forEach(function (k) { K(0.08, 0.7, 0.9, warnaHex(k[2]), -10.2, k[1], k[0]); });
    gabungStatis(st);
    function label(t, c, x, y, z) { var l = labelSarang(t, c); l.scale.set(5, 0.95, 1); l.position.set(x, y, GZ + z); grup.add(l); }
    label('📋 Papan Misi', '#fbbf24', -9, 4.4, 2); label('Setor Misi', '#86efac', 0, 3.9, 6);
    var keluar = dgPortal(grup, 8, GZ - 8.5, 0x9b5de5, '🚪 Keluar', 'keluarDg'); dg.objs.push(keluar);
    scene.add(grup);
    function orang(o) { o.induk = grup; o.k = 'guild'; o.z += GZ; var w = tambahWarga(o); dg.objs.push(w); return w; }
    orang({ nama: 'Lina (Setor Misi)', x: 0, z: 7, ang: Math.PI, baju: '#e11d48', kulit: '#f5d0a9', celana: '#1f2937', peran: 'diam', aksi: 'setor' });
    orang({ nama: 'Petualang', x: -6.5, z: -3, ang: Math.PI, baju: '#16a34a', senjata: '#cbd5e1', peran: 'diam', dialog: ['Ambil misi di papan sebelah kiri, lalu setor ke Lina.'] });
    orang({ nama: 'Guild Master', x: -3.5, z: 7, ang: Math.PI, peran: 'diam', aksi: 'papanMisi' });
    orang({ nama: 'Petualang Veteran', x: 6.5, z: 0.2, ang: 0, baju: '#7c3aed', topi: '#4c1d95', peran: 'diam', dialog: ['Misi selesai? Jangan lupa disetor, hadiahnya menunggu.'] });
    dg.objs.push({ x: -9, z: GZ + 2, nama: 'Papan Misi Guild', aksi: 'papanMisi' });
    P.x = 0; P.z = GZ - 5.5; P.y = 0; P.vy = 0; P.gy = 0; P.lx = P.x; P.lz = P.z; kamera.yaw = Math.PI;
    scene.background.set(0x1a120b); scene.fog.color.set(0x1a120b); scene.fog.near = 30; scene.fog.far = 80;
    camera.position.set(P.x, 5, P.z - 6); sfx('naik'); angkaDamage(P.x, 3.4, P.z, '🏛 Guild Petualang', 'kritis'); perbaruiHud();
  }
  // ----- misi guild: ambil di papan, setor ke resepsionis -----
  var MAKS_MISI = 3;
  var JENIS_MISI = {
    bunuh: { ikon: '⚔', teks: 'Kalahkan monster', n: function (lv) { return 5 + Math.floor(lv / 2); }, koin: 14, xp: 9 },
    elit: { ikon: '♛', teks: 'Kalahkan monster Elit', n: function (lv) { return 1 + Math.floor(lv / 8); }, koin: 90, xp: 55 },
    bos: { ikon: '💀', teks: 'Tumbangkan bos', n: function () { return 1; }, koin: 260, xp: 160 },
    usir: { ikon: '🛡', teks: 'Usir monster dari', n: function (lv) { return 6 + Math.floor(lv / 2); }, koin: 18, xp: 12 },
    antar: { ikon: '📦', teks: 'Antar paket ke', n: function () { return 1; }, koin: 0, xp: 40 },
    papan: { ikon: '📜', teks: 'Misi:', n: function () { return 1; }, koin: 0, xp: 0 }
  };
  var RANK = [['F', 0], ['E', 4], ['D', 10], ['C', 20], ['B', 35], ['A', 55], ['S', 80]], SYARAT = { bunuh: 0, antar: 1, elit: 1, usir: 2, bos: 3 };
  function rankIdx() { var n = (P && P.misiSelesai) || 0, r = 0; RANK.forEach(function (q, i) { if (n >= q[1]) r = i; }); return r; }
  function rankNama() { return RANK[rankIdx()][0]; }
  function semuaPemukiman() {
    var rx0 = wilDari(chunkDari(P.x)), rz0 = wilDari(chunkDari(P.z)), l = [], a, b;
    for (a = rx0 - 4; a <= rx0 + 4; a++) for (b = rz0 - 4; b <= rz0 + 4; b++) isiWilayah(a, b).forEach(function (q) { l.push(q); });
    return l;
  }
  function pilihTujuan(dMin, dMax, dari, benih) {
    var l = semuaPemukiman().filter(function (q) { var d = jarak(P.x, P.z, q.x, q.z); return d >= dMin && d <= dMax && (!dari || q.nama !== dari.nama); });
    if (!l.length) l = semuaPemukiman().filter(function (q) { return !dari || q.nama !== dari.nama; });
    l.sort(function (a, b) { return jarak(P.x, P.z, a.x, a.z) - jarak(P.x, P.z, b.x, b.z); });
    var q = l[benih % l.length]; return q ? { x: q.x, z: q.z, r: q.r, nama: q.nama } : null;
  }
  function buatMisi(k, asal, benih) {
    var J = JENIS_MISI[k], r = rankIdx(), n = Math.round(J.n(P.lv) * (1 + 0.25 * r)), sk = (1 + (P.lv - 1) * 0.1) * (1 + 0.6 * r) * (asal ? 1.3 : 1), m = { jenis: k, n: n, maju: 0, koin: Math.round(J.koin * n * sk), xp: Math.round(J.xp * n * sk) };
    if (asal) m.asal = asal.nama;
    if (k === 'usir') m.tujuan = asal ? { x: asal.x, z: asal.z, r: asal.r, nama: asal.nama } : pilihTujuan(60, 500, null, benih);
    if (k === 'antar') { m.tujuan = pilihTujuan(140, 800, asal, benih); if (!m.tujuan) return null; var d = jarak(P.x, P.z, m.tujuan.x, m.tujuan.z); m.koin = Math.round((60 + d * 0.5) * (1 + 0.5 * r) * (asal ? 1.3 : 1)); m.xp = Math.round(m.xp + d * 0.08); }
    if (k === 'usir' && !m.tujuan) return null; return m;
  }
  function tawaranDesa(q) { return [buatMisi('usir', q, 0), buatMisi('antar', q, (P.misiSelesai || 0))].filter(Boolean); }
  function cekAntar() {
    if (!P || !P.misi || dg) return;
    P.misi.forEach(function (m) { if (m.jenis === 'antar' && m.maju < 1 && m.tujuan && jarak(P.x, P.z, m.tujuan.x, m.tujuan.z) < m.tujuan.r) { m.maju = 1; angkaDamage(P.x, 3.6, P.z, '📦 Paket tiba di ' + m.tujuan.nama + '! Setor misinya', 'kritis'); sfx('naik'); simpanProgres(); } });
  }
  function catatMisi(e) {
    if (!P.misi) return;
    var mq = e.misiQ; if (mq && P.misi.indexOf(mq) >= 0) { var tq = tahapPapan(mq); if (tq && (tq.o.k === 'B' || tq.o.k === 'X')) majuPapan(mq); }
    P.misi.forEach(function (m) {
      if (m.maju >= m.n || m.jenis === 'papan' || m.jenis === 'antar' || (m.jenis === 'elit' && !e.t.elit) || (m.jenis === 'bos' && !e.t.bos) || (m.jenis === 'usir' && m.tujuan && jarak(e.x, e.z, m.tujuan.x, m.tujuan.z) > 95)) return;
      m.maju++; if (m.maju >= m.n) { angkaDamage(P.x, 3.6, P.z, '📋 Misi selesai! Setor di Guild', 'kritis'); sfx('naik'); }
      simpanProgres();
    });
  }
  function muatMisi(l) {
    return (Array.isArray(l) ? l : []).slice(0, MAKS_MISI).filter(function (m) { return m && Object.prototype.hasOwnProperty.call(JENIS_MISI, m.jenis) && (m.jenis !== 'papan' || (PAPAN[m.qid] && m.tujuan && isFinite(m.tujuan.x))); }).map(function (m) { var n = m.jenis === 'papan' ? jumlahPapan(m.qid) : Math.max(1, m.n | 0); return { qid: m.jenis === 'papan' ? m.qid | 0 : undefined, jenis: m.jenis, n: n, maju: Math.max(0, Math.min(n, m.maju | 0)), koin: Math.max(0, m.koin | 0), xp: Math.max(0, m.xp | 0), tujuan: m.tujuan && isFinite(m.tujuan.x) ? { x: +m.tujuan.x, z: +m.tujuan.z, r: +m.tujuan.r || 20, nama: String(m.tujuan.nama).slice(0, 40) } : undefined, asal: m.asal ? String(m.asal).slice(0, 40) : undefined }; });
  }

  var PAPAN = [
    ["F", "🐀", "Basmi Tikus Gudang", "Pembunuhan", "Bunuh 10 tikus raksasa di gudang roti Pak Tua", 5, "B,Tikus Raksasa,serigala,10"],
    ["F", "🌿", "Panen Herbal", "Koleksi", "Kumpulkan 20 daun sage di pinggir hutan", 8, "A,🌿,Daun Sage,6"],
    ["F", "📦", "Antar Paket ke Desa Sebelah", "Pengiriman", "Kirim bingkisan ke kakek di desa sebelah", 10, "T,Kakek Desa"],
    ["F", "🐔", "Tangkap Ayam Hilang", "Pencarian", "Ayam Pak Tani lepas ke ladang, tolong tangkap", 4, "J,🐔,Ayam,3"],
    ["F", "🌾", "Cabut Rumput Liar", "Jasa", "Cabut rumput liar di ladang Bu Sari", 6, "K,🌾,Cabut rumput,5"],
    ["F", "💧", "Timba Air Sumur", "Jasa", "Timba 20 ember air untuk penginapan", 5, "K,💧,Timba air,5"],
    ["F", "🐛", "Basmi Ulat Kebun", "Pembunuhan", "Ulat raksasa menyerang kebun tomat", 7, "B,Ulat Raksasa,ular,6"],
    ["F", "🧹", "Bersihkan Gudang Guild", "Jasa", "Rapikan gudang guild yang penuh debu", 3, "K,🧹,Bersihkan debu,5"],
    ["F", "🔍", "Cari Kucing Hilang", "Pencarian", "Kucing putih Nyonya Tua hilang sejak kemarin", 6, "C,🐈,Kucing Putih"],
    ["F", "🐟", "Tangkap Ikan di Danau", "Koleksi", "Tangkap 10 ikan emas di Danau Utara", 10, "J,🐟,Ikan Emas,5"],
    ["F", "📜", "Antar Surat Cinta", "Pengiriman", "Rahasia — antar surat dari pemuda ke gadis desa", 8, "T,Gadis Desa"],
    ["F", "🐇", "Bantu Petani Berburu Kelinci", "Pembunuhan", "Kelinci merusak ladang wortel", 7, "B,Kelinci Perusak,slime,6"],
    ["F", "🍞", "Bantu Toko Roti", "Jasa", "Bantu jualan roti di pasar pagi", 5, "K,🍞,Jual roti,4"],
    ["F", "🌳", "Kumpulkan Kayu Bakar", "Koleksi", "Kumpulkan 30 potong kayu di hutan tepi", 8, "A,🪵,Kayu Bakar,8"],
    ["F", "🐸", "Basmi Katak Rawa", "Pembunuhan", "Katak beracun muncul di sumur desa", 12, "B,Katak Beracun,slime,6"],
    ["E", "🐺", "Basmi Serigala Hutan", "Pembunuhan", "3 serigala memangsa ternak warga", 30, "B,Serigala Hutan,serigala,3"],
    ["E", "👺", "Usir Goblin Pencuri", "Pembunuhan", "Goblin mencuri hasil panen di malam hari", 35, "B,Goblin Pencuri,manusia,5"],
    ["E", "🕷️", "Bersihkan Sarang Laba-laba", "Pembunuhan", "Laba-laba raksasa di loteng rumah kosong", 25, "B,Laba-laba Raksasa,laba,5"],
    ["E", "🦇", "Basmi Kelelawar Gua", "Pembunuhan", "Kelelawar penghisap darah di gua selatan", 40, "B,Kelelawar Gua,kelelawar,6"],
    ["E", "🌊", "Selamatkan Nelayan Tenggelam", "Penyelamatan", "Nelayan terjebak badai di laut dekat", 45, "W,🧍,Nelayan,1;H"],
    ["E", "🧙", "Cari Jamu untuk Dukun", "Koleksi", "Kumpulkan 5 akar ajaib untuk dukun desa", 30, "A,🫚,Akar Ajaib,5"],
    ["E", "👻", "Tenangkan Rumah Berhantu", "Investigasi", "Rumah tua berisik tiap malam — cek penyebabnya", 50, "P,🔍,Periksa suara,3;B,Hantu Rumah Tua,hantu,1"],
    ["E", "🐗", "Buru Babi Hutan Ganas", "Pembunuhan", "Babi hutan merusak kebun warga", 35, "B,Babi Hutan Ganas,serigala,3"],
    ["E", "🗺️", "Petakan Hutan Timur", "Eksplorasi", "Buat peta sederhana hutan timur", 40, "E,4"],
    ["E", "🔑", "Ambil Kunci Hilang", "Pencarian", "Kunci gudang pedagang jatuh di sungai", 25, "C,🔑,Kunci Gudang"],
    ["E", "🐍", "Basmi Ular Berbisa", "Pembunuhan", "Ular berbisa bersarang di lumbung", 38, "B,Ular Berbisa,ular,5"],
    ["E", "💊", "Antar Obat ke Desa Wabah", "Pengiriman", "Desa tetangga terkena demam — antar obat", 60, "A,💊,Kotak Obat,2;T,Tabib Desa Wabah"],
    ["E", "🦌", "Lindungi Rusa dari Pemburu Liar", "Perlindungan", "Pemburu ilegal memburu rusa suci", 45, "B,Pemburu Liar,manusia,5"],
    ["E", "🪨", "Bersihkan Longsor Jalan", "Jasa", "Longsor menutup jalan utama desa", 30, "K,🪨,Singkirkan batu,5"],
    ["E", "🔥", "Padamkan Kebakaran Lumbung", "Penyelamatan", "Lumbung terbakar — selamatkan hasil panen", 55, "K,🔥,Siram api,6"],
    ["E", "🐦", "Tangkap Burung Langka", "Koleksi", "Burung biru langka lepas dari kandang bangsawan", 70, "J,🐦,Burung Biru,1"],
    ["E", "👤", "Cari Anak Hilang", "Pencarian", "Anak pedagang hilang di pasar", 65, "C,🧒,Anak Pedagang;H"],
    ["E", "🍄", "Kumpulkan Jamur Ajaib", "Koleksi", "Jamur bercahaya di gua barat", 35, "A,🍄,Jamur Bercahaya,6"],
    ["E", "🐎", "Tangkap Kuda Lepas", "Pencarian", "Kuda bangsawan lepas ke padang", 50, "J,🐎,Kuda Bangsawan,1"],
    ["E", "⚔️", "Bantu Penjaga Desa Latihan", "Jasa", "Jadi sparring partner penjaga desa", 40, "B,Penjaga Latihan,manusia,3"],
    ["D", "👹", "Basmi Kamp Goblin", "Pembunuhan", "Kamp goblin (10-15 ekor) di hutan", 120, "B,Goblin,manusia,12"],
    ["D", "🐗", "Buru Orc Pengganggu", "Pembunuhan", "Orc menyerang desa tetangga", 150, "B,Orc Pengganggu,golem,3"],
    ["D", "💀", "Bersihkan Kuburan Angker", "Pembunuhan", "Skeleton bangkit dari kuburan tua", 180, "B,Skeleton,manusia,8"],
    ["D", "🕸️", "Selamatkan Tawanan Goblin", "Penyelamatan", "Warga desa ditawan goblin", 160, "B,Goblin Penjaga,manusia,6;W,🧍,Tawanan,2;H"],
    ["D", "🏚️", "Eksplorasi Rumah Terkutuk", "Eksplorasi", "Rumah bangsawan terbengkalai — ada harta?", 140, "E,3;A,💰,Harta Terpendam,2"],
    ["D", "🐉", "Buru Wyvern Kecil", "Pembunuhan", "Wyvern muda memangsa ternak", 200, "X,Wyvern Muda,naga"],
    ["D", "🌊", "Selamatkan Kapal Karam", "Penyelamatan", "Kapal dagang karam di pantai batu", 220, "W,🧍,Awak Kapal,3;H"],
    ["D", "🧟", "Basmi Zombie Desa", "Pembunuhan", "Wabah zombie di desa terpencil", 240, "B,Zombie,manusia,10"],
    ["D", "🔮", "Cari Kristal Sihir", "Koleksi", "Kristal sihir di gua berbahaya", 180, "B,Penjaga Kristal,golem,4;A,🔮,Kristal Sihir,3"],
    ["D", "🦂", "Bunuh Kalajengking Raksasa", "Pembunuhan", "Kalajengking sebesar kuda di gurun", 250, "X,Kalajengking Raksasa,laba"],
    ["D", "🗿", "Aktifkan Golem Penjaga", "Investigasi", "Golem penjaga kuil kuno rusak", 200, "P,🔧,Periksa bagian golem,3;K,🗿,Aktifkan golem,3"],
    ["D", "🕵️", "Investigasi Pencurian Bank", "Investigasi", "Bank guild dirampok — cari pelaku", 170, "P,🔍,Cari jejak perampok,3;B,Perampok Bank,manusia,3"],
    ["D", "🐙", "Usir Kraken Kecil", "Pembunuhan", "Kraken kecil menyerang pelabuhan", 280, "X,Kraken Kecil,ular"],
    ["D", "🎭", "Bongkar Kultus Gelap", "Investigasi", "Sekte gelap di kota bawah", 300, "P,🕯,Kumpulkan bukti,3;X,Pemimpin Kultus,hantu"],
    ["D", "🏔️", "Cari Pendaki Hilang", "Penyelamatan", "3 pendaki hilang di gunung bersalju", 260, "E,3;W,🧍,Pendaki,3;H"],
    ["D", "🐺", "Bunuh Alpha Werewolf", "Pembunuhan", "Werewolf pemimpin kawanan", 320, "X,Alpha Werewolf,serigala"],
    ["D", "⚗️", "Cari Ramuan Penyembuh Langka", "Koleksi", "Bahan ramuan langka di rawa", 200, "A,⚗️,Bahan Ramuan,6"],
    ["D", "🏰", "Rebut Kembali Benteng Kecil", "Penaklukan", "Benteng desa direbut bandit", 350, "B,Bandit,manusia,8;X,Ketua Bandit,manusia"],
    ["D", "🌪️", "Selidiki Angin Aneh di Lembah", "Investigasi", "Angin aneh di lembah — sumber sihir?", 280, "E,3;P,🌀,Teliti pusaran,2;X,Roh Angin,hantu"],
    ["D", "🦎", "Basmi Lizardman Perampas", "Pembunuhan", "Lizardman serang desa tepi rawa", 300, "B,Lizardman,ular,8"],
    ["C", "🐉", "Bunuh Naga Muda", "Pembunuhan", "Naga muda (umur 50 tahun) memangsa ternak", 500, "X,Naga Muda,naga"],
    ["C", "👹", "Bunuh Orc Chieftain", "Pembunuhan", "Pemimpin orc dengan pasukan besar", 600, "B,Pasukan Orc,golem,5;X,Orc Chieftain,golem"],
    ["C", "💀", "Hancurkan Lich Pertama", "Pembunuhan", "Lich bangkit di menara kuno", 700, "B,Skeleton Pengawal,manusia,5;X,Lich,hantu"],
    ["C", "🏰", "Selamatkan Putri yang Diculik", "Penyelamatan", "Putri diculik bandit untuk tebusan", 650, "B,Penculik,manusia,6;W,👸,Putri,1;H"],
    ["C", "🌋", "Selidiki Gunung Meletus", "Investigasi", "Gunung mulai berasap — ada penyebab?", 550, "E,3;P,🌋,Teliti asap,3;X,Golem Magma,golem"],
    ["C", "🐙", "Bunuh Kraken Dewasa", "Pembunuhan", "Kraken dewasa menghancurkan kapal", 800, "X,Kraken Dewasa,ular"],
    ["C", "🦂", "Bunuh Ratu Kalajengking", "Pembunuhan", "Ratu kalajengking di gurun selatan", 750, "X,Ratu Kalajengking,laba"],
    ["C", "🕷️", "Hancurkan Sarang Laba-laba Raksasa", "Pembunuhan", "Sarang laba-laba sebesar rumah", 600, "B,Laba-laba Penjaga,laba,8;X,Induk Laba-laba,laba"],
    ["C", "👻", "Eksorsisme Hantu Bangsawan", "Investigasi", "Hantu bangsawan mengganggu istana", 700, "P,🕯,Nyalakan lilin,4;X,Hantu Bangsawan,hantu"],
    ["C", "🧙", "Buru Penyihir Terlarang", "Pembunuhan", "Penyihir gelap membunuh warga", 850, "E,2;X,Penyihir Terlarang,manusia"],
    ["C", "🏔️", "Selamatkan Tim Ekspedisi", "Penyelamatan", "Tim ekspedisi hilang di kuil kuno", 700, "B,Penjaga Kuil,golem,5;W,🧍,Anggota Ekspedisi,3;H"],
    ["C", "🐲", "Bunuh Basilisk", "Pembunuhan", "Basilisk membatu warga desa", 900, "X,Basilisk,ular"],
    ["C", "⚔️", "Bantu Perang Desa vs Bandit", "Pembunuhan", "30 bandit menyerang desa", 800, "B,Bandit,manusia,15"],
    ["C", "🕳️", "Eksplorasi Dungeon Pertama", "Eksplorasi", "Dungeon 5 lantai — pertama kali dibuka", 750, "E,5;B,Monster Dungeon,slime,8;X,Penjaga Lantai,golem"],
    ["C", "🦇", "Bunuh Vampire Pertama", "Pembunuhan", "Vampire memangsa gadis desa", 1000, "X,Vampire,kelelawar"],
    ["C", "🔥", "Selamatkan Desa dari Kebakaran", "Penyelamatan", "Desa terbakar — selamatkan warga", 600, "K,🔥,Siram api,4;W,🧍,Warga,3;H"],
    ["C", "🐉", "Bunuh Hydra Rawa", "Pembunuhan", "Hydra 5 kepala di rawa selatan", 1100, "X,Hydra Lima Kepala,ular"],
    ["B", "🐉", "Bunuh Naga Dewasa", "Pembunuhan", "Naga berumur 300 tahun", 2500, "X,Naga Dewasa,naga"],
    ["B", "👹", "Bunuh Demon General", "Pembunuhan", "Jenderal iblis dengan pasukan", 3000, "B,Pasukan Iblis,manusia,8;X,Demon General,golem"],
    ["B", "💀", "Hancurkan Lich Agung", "Pembunuhan", "Lich kuno yang bangkit kembali", 3500, "B,Undead,manusia,8;X,Lich Agung,hantu"],
    ["B", "🏰", "Rebut Kembali Kastil Hilang", "Penaklukan", "Kastil tua dikuasai undead", 4000, "B,Undead Kastil,hantu,12;X,Komandan Undead,golem"],
    ["B", "🕷️", "Bunuh Putri Laba-laba (Arachne)", "Pembunuhan", "Arachne di sarang bawah tanah", 2800, "X,Arachne,laba"],
    ["B", "🐙", "Bunuh Cthulhu Muda", "Pembunuhan", "Makhluk laut kuno muncul", 5000, "X,Cthulhu Muda,ular"],
    ["B", "🦇", "Bunuh Vampire Lord", "Pembunuhan", "Vampire lord penguasa kastil", 4500, "B,Pelayan Vampire,kelelawar,8;X,Vampire Lord,kelelawar"],
    ["B", "🐉", "Hancurkan Kerajaan Iblis Kecil", "Penaklukan", "Ekspedisi ke kerajaan iblis", 6000, "B,Prajurit Iblis,manusia,12;X,Panglima Iblis,naga"],
    ["B", "🌋", "Padamkan Gunung Berapi", "Investigasi", "Gunung akan meletus — hentikan!", 3500, "K,🌋,Segel kawah,4;X,Golem Lahar,golem"],
    ["B", "🏔️", "Eksplorasi Kuil Dewa Kuno", "Eksplorasi", "Kuil terkutuk di puncak gunung", 4000, "E,4;P,📿,Baca prasasti,3;X,Penjaga Kuil Dewa,golem"],
    ["B", "⚔️", "Bantu Perang Kerajaan", "Pembunuhan", "Perang melawan kerajaan tetangga", 5000, "B,Prajurit Musuh,manusia,16;X,Jenderal Musuh,manusia"],
    ["B", "🐉", "Bunuh Naga Biru Petir", "Pembunuhan", "Naga biru dengan nafas petir", 4500, "X,Naga Biru Petir,naga"],
    ["B", "💀", "Kalahkan Death Knight", "Pembunuhan", "Death knight jenderal undead", 3800, "X,Death Knight,manusia"],
    ["A", "🐉", "Bunuh Naga Purba (Ancient Dragon)", "Pembunuhan", "Naga berumur 1000+ tahun", 10000, "X,Ancient Dragon,naga"],
    ["A", "👹", "Bunuh Demon Lord Pertama", "Pembunuhan", "Demon lord penguasa iblis", 15000, "B,Pengawal Iblis,golem,8;X,Demon Lord,manusia"],
    ["A", "💀", "Hancurkan Lich King", "Pembunuhan", "Raja lich penguasa semua undead", 12000, "B,Ksatria Undead,hantu,10;X,Lich King,hantu"],
    ["A", "🌪️", "Hentikan Kiamat Meteor", "Investigasi", "Meteor raksasa menuju bumi", 20000, "A,🔷,Batu Penangkal,5;K,☄️,Bangun perisai,5"],
    ["A", "🏰", "Rebut Kembali Ibu Kota", "Penaklukan", "Ibu kota jatuh ke iblis", 15000, "B,Iblis Penjajah,manusia,15;X,Gubernur Iblis,naga"],
    ["A", "🐙", "Bunuh Great Old One", "Pembunuhan", "Cthulhu dewasa bangkit", 30000, "X,Great Old One,ular"],
    ["A", "⚔️", "Selamatkan Kerajaan dari Invasi", "Penaklukan", "Invasi besar-besaran", 25000, "B,Pasukan Invasi,manusia,20;X,Raja Penyerbu,golem"],
    ["A", "🔮", "Hancurkan Kristal Kiamat", "Investigasi", "Kristal kekuatan dewa akan hancur", 18000, "P,🔮,Cari inti kristal,3;K,🔮,Hancurkan kristal,4"],
    ["A", "🐉", "Bunuh Tiamat / Raja Naga", "Pembunuhan", "Raja semua naga", 40000, "X,Tiamat Raja Naga,naga"],
    ["S", "👑", "Kalahkan Dewa Kegelapan", "Pembunuhan", "Dewa kegelapan membangkitkan diri", 50000, "B,Bayangan Gelap,hantu,10;X,Dewa Kegelapan,hantu", "Godslayer"],
    ["S", "🌌", "Tutup Gerbang Dimensi Lain", "Investigasi", "Gerbang ke dimensi iblis terbuka", 50000, "A,🗝,Segel Dimensi,4;B,Iblis Dimensi,kelelawar,10;K,🌌,Tutup gerbang,4", "World Savior"],
    ["S", "🐲", "Bunuh Bahamut / Naga Dewa", "Pembunuhan", "Naga dewa yang menciptakan dunia", 50000, "X,Bahamut,naga"],
    ["S", "⚔️", "Hentikan Perang Para Dewa", "Diplomasi", "Perang antar dewa akan menghancurkan dunia", 50000, "T,Dewa Perang Utara;B,Pengawal Dewa,golem,6;T,Dewa Perang Selatan;B,Pengawal Dewa,golem,6;T,Dewa Penengah", "God Mediator"],
    ["S", "🌑", "Selamatkan Dunia dari Void", "Investigasi", "Void akan menelan seluruh dunia", 50000, "E,5;A,✨,Pecahan Cahaya,5;X,Penguasa Void,hantu", "Savior of Worlds"],
    ["S", "🏆", "Bunuh Raja Iblis Sejati", "Pembunuhan", "Raja iblis asli (bukan reinkarnasi)", 50000, "B,Jenderal Iblis,manusia,10;X,Raja Iblis Sejati,golem", "Demon Lord Slayer"],
    ["C", "👹", "Mengalahkan Ogre", "Pembunuhan", "Ogre buas mengganggu jalan dagang", 900, "E,2;X,Ogre,golem"],
    ["C", "🧭", "Menyelamatkan Petualang Hilang", "Pencarian", "Satu regu petualang tidak pulang dari hutan", 800, "C,👣,Jejak;B,Serigala Buas,serigala,6;W,🧝,Petualang,2;H"],
    ["C", "🕳️", "Menaklukkan Dungeon Tingkat Rendah", "Investigasi", "Lorong bawah tanah dikuasai monster kecil", 900, "E,3;B,Penjaga Lorong,kelelawar,8;X,Bos Dungeon Rendah,golem"],
    ["C", "🕸️", "Menghancurkan Sarang Monster", "Pembunuhan", "Sarang monster di dekat desa terus membesar", 1000, "B,Anak Sarang,laba,8;K,🥚,Hancurkan sarang,3"],
    ["B", "🐉", "Memburu Wyvern", "Pembunuhan", "Wyvern menyambar ternak warga", 5000, "C,🪶,Jejak wyvern;X,Wyvern Liar,naga"],
    ["B", "👹", "Mengalahkan Troll Raksasa", "Pembunuhan", "Troll raksasa menguasai jembatan tua", 4500, "E,2;X,Troll Raksasa,golem"],
    ["B", "🛡️", "Melindungi Desa dari Invasi", "Pertahanan", "Gerombolan monster menuju desa", 5000, "B,Penyerbu,manusia,12;B,Penunggang Serigala,serigala,6;X,Panglima Penyerbu,manusia"],
    ["B", "🏚️", "Menaklukkan Dungeon Menengah", "Investigasi", "Dungeon berisi arwah penasaran", 5500, "E,3;B,Arwah Dungeon,hantu,10;K,🗝,Buka segel,3;X,Bos Dungeon Menengah,golem"],
    ["A", "🐲", "Memburu Naga Muda", "Pembunuhan", "Naga muda mulai membakar ladang", 20000, "C,🥚,Jejak naga;X,Naga Muda,naga"],
    ["A", "😈", "Mengalahkan Iblis Kuat", "Pembunuhan", "Iblis kuat meneror lembah", 22000, "B,Pengikut Iblis,manusia,10;X,Iblis Agung,golem"],
    ["A", "🏰", "Menaklukkan Dungeon Tingkat Tinggi", "Investigasi", "Dungeon dalam yang belum pernah ditaklukkan", 25000, "E,4;B,Ksatria Kutukan,hantu,10;K,🗝,Buka segel,4;X,Penguasa Dungeon,golem"],
    ["A", "🌋", "Menghentikan Bencana Monster", "Pertahanan", "Ribuan monster keluar dari retakan tanah", 24000, "B,Monster Mengamuk,serigala,12;K,🕳,Tutup retakan,4;X,Induk Bencana,laba"],
    ["S", "🐉", "Memburu Naga Kuno", "Pembunuhan", "Naga kuno bangun dari tidur seribu tahun", 55000, "C,🦴,Jejak naga kuno;B,Keturunan Naga,naga,6;X,Naga Kuno,naga"],
    ["S", "👿", "Mengalahkan Raja Iblis", "Pembunuhan", "Raja iblis mengumpulkan pasukannya", 60000, "B,Pasukan Iblis,manusia,12;X,Jenderal Kegelapan,golem;X,Raja Iblis,hantu"],
    ["S", "🌀", "Menutup Dungeon Bencana", "Investigasi", "Dungeon ini memuntahkan monster tanpa henti", 55000, "E,4;B,Makhluk Bencana,kelelawar,12;K,🌀,Tutup dungeon,5"],
    ["S", "⚔️", "Menghentikan Invasi Monster Legendaris", "Pertahanan", "Monster legendaris memimpin serbuan besar", 60000, "B,Pasukan Legenda,golem,10;X,Behemoth,golem;X,Phoenix Hitam,naga"],
    ["SS", "🌌", "Menghadapi Naga Kehampaan", "Pembunuhan", "Naga dari kehampaan menelan cahaya", 120000, "A,✨,Pecahan Cahaya,4;B,Bayangan Hampa,hantu,12;X,Naga Kehampaan,naga"],
    ["SS", "🔮", "Menjelajahi Dungeon Dimensi", "Investigasi", "Dungeon yang berpindah antar dimensi", 110000, "E,6;B,Makhluk Dimensi,kelelawar,12;A,🗝,Kunci Dimensi,5;X,Penjaga Dimensi,golem"],
    ["SS", "🦖", "Mengalahkan Monster Kuno Kelas Bencana", "Pembunuhan", "Monster purba yang pernah menghancurkan kerajaan", 130000, "C,🦴,Fosil purba;X,Leviathan Purba,ular;X,Titan Bencana,golem"],
    ["SS", "🌍", "Menghentikan Kehancuran Dunia", "Investigasi", "Dunia retak, waktu hampir habis", 150000, "E,5;K,🔮,Segel dunia,5;B,Pembawa Kiamat,hantu,12;X,Sang Penghancur,golem"]
  ];
  var XP_PAPAN = [25, 70, 200, 500, 1500, 5000, 15000, 40000], URUT_PAPAN = ['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS'], ASING = { B: 3, X: 2, A: 3, K: 3, J: 3, C: 2, T: 1, P: 3, E: 1, W: 3, H: 0 };
  var LABEL_P = { B: 'Kalahkan', X: 'Tumbangkan bos', A: 'Ambil', K: '', J: 'Tangkap', C: 'Cari', T: 'Temui', P: '', E: 'Jelajahi titik', W: 'Bebaskan', H: 'Antar ke tempat aman' };
  function langkahPapan(qid) {
    return PAPAN[qid][6].split(';').map(function (s) {
      var a = s.split(','), k = a[0], o = { k: k, n: 1, ikon: '🚩', nama: '' };
      if (k === 'B') { o.nama = a[1]; o.bentuk = a[2]; o.n = +a[3]; } else if (k === 'X') { o.nama = a[1]; o.bentuk = a[2]; }
      else if (k === 'T') { o.nama = a[1]; o.ikon = '💬'; } else if (k === 'E') o.n = +a[1]; else if (k === 'H') o.ikon = '🏁';
      else { o.ikon = a[1]; o.nama = a[2]; o.n = +(a[3] || 1); }
      return o;
    });
  }
  function jumlahPapan(qid) { return langkahPapan(qid).reduce(function (t, o) { return t + o.n; }, 0); }
  function tahapPapan(m) { var l = langkahPapan(m.qid), sisa = m.maju, i; for (i = 0; i < l.length; i++) { if (sisa < l[i].n) return { i: i, o: l[i], sudah: sisa }; sisa -= l[i].n; } return null; }
  function teksTahap(t) { return (LABEL_P[t.o.k] + ' ' + t.o.nama).trim() + (t.o.n > 1 ? ' ' + t.sudah + '/' + t.o.n : ''); }
  // 10 misi acak, sama selama 10 menit (diacak dari jam, jadi tidak bisa diulang dengan keluar-masuk)
  function slotPapan() { return Math.floor(Date.now() / 600000); }
  function pilihPapan() {
    var s = slotPapan() % 2147483000 + 1, bobot = [23, 23, 19, 15, 10, 6, 4], l = [], r, x, i, c;
    function acak() { s = (s * 48271) % 2147483647; return s / 2147483647; }
    c = []; for (i = 0; i < PAPAN.length; i++) if (PAPAN[i][0] === 'SS') c.push(i);
    l.push(c[Math.floor(acak() * c.length)]);   // selalu ada satu misi mitologi di papan
    while (l.length < 10) {
      x = acak() * 100; for (r = 0; r < 6 && x >= bobot[r]; r++) x -= bobot[r];
      c = []; for (i = 0; i < PAPAN.length; i++) if (PAPAN[i][0] === URUT_PAPAN[r] && l.indexOf(i) < 0) c.push(i);
      if (c.length) l.push(c[Math.floor(acak() * c.length)]);
    }
    return l.sort(function (a, b) { return URUT_PAPAN.indexOf(PAPAN[a][0]) - URUT_PAPAN.indexOf(PAPAN[b][0]) || a - b; });
  }
  function lokasiPapan(qid) {
    var a = qid * 2.4, d = 52 + (qid % 5) * 9, i, x, z;
    for (i = 0; i < 24; i++, a += 0.7) { x = Math.cos(a) * d; z = Math.sin(a) * d; if (!pemukimanDi(chunkDari(x), chunkDari(z)).some(function (q) { return Math.abs(x - q.x) < q.r + 20 && Math.abs(z - q.z) < q.r + 20; })) break; if (i % 8 === 7) d += 20; }
    return { x: Math.round(x), z: Math.round(z) };
  }
  function ambilPapan(qid) {
    var q = PAPAN[qid], r = URUT_PAPAN.indexOf(q[0]), p = lokasiPapan(qid);
    return { jenis: 'papan', qid: qid, n: jumlahPapan(qid), maju: 0, koin: q[5], xp: XP_PAPAN[r], tujuan: { x: p.x, z: p.z, r: 6, nama: q[2] } };
  }
  function majuPapan(m, pesanP) {
    m.maju = Math.min(m.n, m.maju + 1); sfx('koin');
    if (m.maju >= m.n) { angkaDamage(P.x, 3.6, P.z, '📋 Misi selesai! Setor ke Lina di Guild', 'kritis'); sfx('naik'); }
    else if (pesanP) angkaDamage(P.x, 3.6, P.z, pesanP, 'kritis');
    simpanProgres(); perbaruiHud();
  }
  var adeganP = [], matP = {}, hudT = 0;
  function ikonP(teks, uk) {
    var mt = matP[teks];
    if (!mt) { var c = document.createElement('canvas'); c.width = c.height = 96; var x = c.getContext('2d'); x.font = '70px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(teks, 48, 52); mt = matP[teks] = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true }); }
    var s = new THREE.Sprite(mt); s.scale.set(uk, uk, 1); return s;
  }
  function hapusAdegan(a) {
    scene.remove(a.g);
    for (var i = musuh.length - 1; i >= 0; i--) if (musuh[i].misiQ === a.m && !musuh[i].mati) { scene.remove(musuh[i].m.akar); musuh[i].bar.remove(); musuh.splice(i, 1); }
  }
  function bangunAdegan(m, t) {
    var a = { m: m, i: t.i, g: new THREE.Group(), obj: [], t: 0 }, q = PAPAN[m.qid], o = t.o, c = m.tujuan, i, ang, r, x, z;
    var tiang = new THREE.Mesh(geoKotak, new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.35 })); tiang.scale.set(0.35, 14, 0.35); tiang.position.set(c.x, tinggiDi(c.x, c.z) + 7, c.z); a.g.add(tiang);
    var tanda = ikonP(q[1], 2.6); tanda.position.set(c.x, tinggiDi(c.x, c.z) + 5.5, c.z); a.g.add(tanda);
    function taruh(x, z, ikon, nama, orang) {
      var g = new THREE.Group(), h = null;
      if (orang) { h = buatManusia(0x8d99ae, 0xf1c27d, 0x4b5563, null, 1, false); rambut(h, 0x3b2a1a, null); g.add(h.akar); }
      var s = ikonP(ikon, orang ? 0.9 : 1.6); s.position.y = orang ? 3.6 : 1.1; g.add(s); g.position.set(x, tinggiDi(x, z), z); a.g.add(g);
      var it = { x: x, z: z, nama: nama, aksi: 'misiObj', g: g, h: h, adegan: a, kerja: 0 }; a.obj.push(it); return it;
    }
    var jml = o.k === 'C' ? 3 : o.k === 'H' ? 1 : (o.k === 'B' || o.k === 'X') ? 0 : o.n - t.sudah;
    for (i = 0; i < jml; i++) {
      ang = i / Math.max(1, jml) * 6.283 + m.qid; r = o.k === 'T' ? 0 : o.k === 'E' ? 12 + 6 * ((i + t.sudah) % 3) : 7; x = c.x + Math.cos(ang) * r; z = c.z + Math.sin(ang) * r;
      if (o.k === 'H') { var dk = Math.hypot(c.x, c.z) || 1; x = c.x - c.x / dk * 24; z = c.z - c.z / dk * 24; }
      var it = taruh(x, z, o.k === 'C' ? '❓' : o.ikon, o.k === 'C' ? 'Cari ' + o.nama : o.nama || (o.k === 'H' ? 'Tempat aman' : 'Titik jelajah'), o.k === 'T' || o.k === 'W');
      if (o.k === 'C') it.isi = i === m.qid % 3;
    }
    if (o.k === 'H') { var w = langkahPapan(m.qid)[t.i - 1], n = w ? w.n : 1; a.ikut = []; for (i = 0; i < n; i++) { var f = taruh(P.x + 2 + i, P.z + 2, w ? w.ikon : '🧍', w ? w.nama : 'Korban', true); f.aksi = null; a.ikut.push(f); } }
    scene.add(a.g); return a;
  }
  function musuhPapan(a, t) {
    var m = a.m, o = t.o, c = m.tujuan, bos = o.k === 'X', hidup = musuh.filter(function (e) { return e.misiQ === m && !e.mati; }).length, rk = PAPAN[m.qid][0];
    var perlu = Math.min(bos ? 1 : 5, o.n - t.sudah) - hidup;
    var WR = { slime: '#84cc16', serigala: '#8a8a92', kelelawar: '#6b4a7a', laba: '#4a3a3a', golem: '#8a7a6a', hantu: '#c7d2fe', ular: '#4d8a3a', jamur: '#c2410c', naga: '#b91c1c', manusia: '#7a8a3a' };
    while (perlu-- > 0) {
      var tp = jenis({ nama: o.nama, warna: WR[o.bentuk], bentuk: o.bentuk, ukuran: bos ? 2.2 : 1, kecepatan: 3.6 }, bos), mito = rk === 'SS', rk2 = mito ? 'SPESIAL' : rk, k = (bos ? KUAT_B : KUAT_M)[rk2], ang = Math.random() * 6.283;
      tp.rank = rk2; tp.hp = k[0] * (mito ? 1.6 : 1); tp.serangan = k[1] * (mito ? 1.2 : 1);
      var e = lahirkan(tp, c.x + Math.cos(ang) * rnd(3, 8), c.z + Math.sin(ang) * rnd(3, 8), bos, false, { sarang: { x: c.x, z: c.z, leash: 34, key: 'misi' + m.qid }, lair: bos }); e.misiQ = m;
    }
  }
  function perbaruiPapan(dt) {
    var i, a;
    for (i = adeganP.length - 1; i >= 0; i--) {
      a = adeganP[i]; var t0 = P.misi.indexOf(a.m) >= 0 ? tahapPapan(a.m) : null;
      if (!t0 || t0.i !== a.i || (!dg && jarak(P.x, P.z, a.m.tujuan.x, a.m.tujuan.z) > 120 && !a.ikut)) { hapusAdegan(a); adeganP.splice(i, 1); }
      else a.g.visible = !dg;
    }
    if (dg || P.mati) return;
    hudT -= dt; if (hudT <= 0) { hudT = 0.5; if (adeganP.length) perbaruiHud(); }
    P.misi.forEach(function (m) {
      if (m.jenis !== 'papan') return; var t = tahapPapan(m); if (!t) return;
      var a = adeganP.filter(function (q) { return q.m === m; })[0], d = jarak(P.x, P.z, m.tujuan.x, m.tujuan.z);
      if (!a) { if (d > 80 && t.o.k !== 'H') return; a = bangunAdegan(m, t); adeganP.push(a); }
      if ((t.o.k === 'B' || t.o.k === 'X') && d < 45) { a.t -= dt; if (a.t <= 0) { a.t = 1.5; musuhPapan(a, t); } }
      for (var j = a.obj.length - 1; j >= 0; j--) {
        var it = a.obj[j], dp = jarak(P.x, P.z, it.x, it.z);
        if (t.o.k === 'J' && dp < 9 && dp > 0.1) {   // buruan kabur, tapi lebih lambat dari pemain dan tidak jauh dari lokasi
          var vx = (it.x - P.x) / dp, vz = (it.z - P.z) / dp; if (jarak(it.x, it.z, m.tujuan.x, m.tujuan.z) > 16) { var ux = m.tujuan.x - it.x, uz = m.tujuan.z - it.z, ul = Math.hypot(ux, uz) || 1; vx = ux / ul - vz; vz = uz / ul + (it.x - P.x) / dp; }
          var vl = Math.hypot(vx, vz) || 1; it.x += vx / vl * 3.8 * dt; it.z += vz / vl * 3.8 * dt; it.g.position.set(it.x, tinggiDi(it.x, it.z) + Math.abs(Math.sin(waktu * 9)) * 0.4, it.z);
        }
        if (it.kerja > 0) {
          if (dp > 5.5) { it.kerja = 0; angkaDamage(P.x, 3, P.z, 'Terlalu jauh, kerjanya batal', 'sakit'); }
          else { it.kerja += dt; P.ayun = Math.max(P.ayun, 0.05); it.g.rotation.y = Math.sin(waktu * 18) * 0.4; if (Math.random() < dt * 8) partikel(it.x, 1, it.z, 3, 0xffd166); if (it.kerja > 2.2) { a.g.remove(it.g); a.obj.splice(j, 1); majuPapan(m, '✔ ' + t.o.nama); return; } }
        }
        if (t.o.k === 'E' && dp < 3.5) { a.g.remove(it.g); a.obj.splice(j, 1); majuPapan(m, '🚩 Titik ditemukan'); return; }
      }
      if (a.ikut) {
        a.ikut.forEach(function (f, n) { var df = jarak(f.x, f.z, P.x, P.z), jr = 2.2 + n * 1.1; if (df > jr) { var s = df > 25 ? df - jr : Math.min(df - jr, 6 * dt); f.x += (P.x - f.x) / df * s; f.z += (P.z - f.z) / df * s; } f.g.position.set(f.x, tinggiDi(f.x, f.z), f.z); f.g.rotation.y = Math.atan2(P.x - f.x, P.z - f.z); });
        var aman = a.obj[0]; if (jarak(P.x, P.z, aman.x, aman.z) < 5) majuPapan(m, '🏁 Mereka selamat!');
      }
    });
  }
  function aksiPapan(it) {
    var a = it.adegan, m = a.m, t = tahapPapan(m), j = a.obj.indexOf(it); if (!t || j < 0 || t.i !== a.i) return;
    var k = t.o.k;
    if (k === 'K') { if (!(it.kerja > 0)) { it.kerja = 0.01; angkaDamage(P.x, 3.2, P.z, t.o.nama + '... tetap di dekatnya', 'kritis'); } return; }
    if (k === 'H' || k === 'E') return;
    if (k === 'C' && !it.isi) { a.g.remove(it.g); a.obj.splice(j, 1); sfx('klik'); angkaDamage(P.x, 3.2, P.z, 'Kosong... cari di tempat lain', 'sakit'); return; }
    a.g.remove(it.g); a.obj.splice(j, 1);
    majuPapan(m, k === 'T' ? '💬 ' + t.o.nama + ': "Terima kasih, petualang."' : '✔ ' + t.o.nama);
  }
  function objekPapan() { var l = []; adeganP.forEach(function (a) { a.obj.forEach(function (it) { if (it.aksi) l.push(it); }); }); return l; }
  function hudPapan() {
    var i, m, t; if (!P || !P.misi) return '';
    for (i = 0; i < P.misi.length; i++) { m = P.misi[i]; if (m.jenis !== 'papan') continue; t = tahapPapan(m); if (t) return '📜 ' + teksTahap(t) + ' • ' + Math.round(jarak(P.x, P.z, m.tujuan.x, m.tujuan.z)) + ' m'; }
    return '';
  }

  function isiSarang(g, si, bm) {
    if (tamu() || waktu < (sarangPulih[si.key] || -1e9) + 180) return;
    var daftar = g.userData.musuh, i, a, r, e;
    if (si.jenis === 'sarang') {
      for (i = 0; i < si.n; i++) { a = i / si.n * 6.283 + rnd(0, 0.5); r = rnd(3.5, 6.5); e = lahirkan(monSarang(si, bm), si.x + Math.cos(a) * r, si.z + Math.sin(a) * r, false, false, { sarang: si }); daftar.push(e); }
    }
  }
  function buangChunk(g) {
    g.children.forEach(function (im) { if (im.dispose) im.dispose(); if (im.userData && im.userData.tekstur) { im.userData.tekstur.dispose(); im.material.dispose(); } });
    (g.userData.musuh || []).forEach(function (e) { scene.remove(e.m.akar); if (e.bar) e.bar.remove(); var ix = musuh.indexOf(e); if (ix >= 0) musuh.splice(ix, 1); });
    if (g.userData.pemukiman) { g.userData.pemukiman.traverse(function (o) { if (o.isMesh && o.geometry !== geoKotak && (o.userData.milik || (o.geometry.type === 'BufferGeometry' || o.geometry.type === 'CircleGeometry'))) o.geometry.dispose(); }); warga = warga.filter(function (w) { if (w.k !== g.userData.key) return true; if (w.gelEl) w.gelEl.remove(); return false; }); }
    PENGHALANG = PENGHALANG.filter(function (q) { return q.k !== g.userData.key; }); dunia.remove(g);
  }
  // ---------- tekstur tanah: rumput + bercak tanah, gurun, salju (rumput biru + batu kecil), batu halus; atlas 2x2 tanpa sambungan ----------
  var TILE_BIOM = { hutan: 0, desa: 0, rawa: 0, gurun: 1, salju: 2, gua: 3, kastil: 3, tercemar: 3 }, TILE_K = [1.25, 1.12, 1.08, 1.12], atlasTex = null;
  function buatAtlas() {
    var TS = 192, PAD = 32, CS = 256, atlas = document.createElement('canvas'), ac, sd = 7, tl;
    atlas.width = atlas.height = CS * 2; ac = atlas.getContext('2d');
    function ac1() { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }
    function lat(seed, ix, iy, per) { ix = ((ix % per) + per) % per; iy = ((iy % per) + per) % per; var h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
    function nz(seed, x, y, per) {
      var x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, a, b, c, d; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      a = lat(seed, x0, y0, per); b = lat(seed, x0 + 1, y0, per); c = lat(seed, x0, y0 + 1, per); d = lat(seed, x0 + 1, y0 + 1, per);
      return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    }
    function fb(seed, u, v, per, oct) { var s = 0, a = 1, n = 0, f = 1, i; for (i = 0; i < oct; i++) { s += nz(seed + i * 7, u * f, v * f, per * f) * a; n += a; a *= 0.5; f *= 2; } return s / n; }
    function ulang(c, fn) { for (var dx = -1; dx <= 1; dx++) for (var dy = -1; dy <= 1; dy++) fn(dx * TS, dy * TS); }
    function dasar(fnLum) {
      var c = document.createElement('canvas'); c.width = c.height = TS; var x = c.getContext('2d'), im = x.createImageData(TS, TS), px, py, l, i;
      for (py = 0; py < TS; py++) for (px = 0; px < TS; px++) { l = fnLum(px / TS * 4, py / TS * 4); i = (py * TS + px) * 4; im.data[i] = Math.min(255, l[0]); im.data[i + 1] = Math.min(255, l[1]); im.data[i + 2] = Math.min(255, l[2]); im.data[i + 3] = 255; }
      x.putImageData(im, 0, 0); return [c, x];
    }
    function goresan(c, x, n, pj, warna, lw) { for (var i = 0; i < n; i++) { var px = ac1() * TS, py = ac1() * TS, l = pj[0] + ac1() * pj[1], dx = (ac1() - 0.5) * 3; x.strokeStyle = warna(); x.lineWidth = lw + ac1() * 0.6; ulang(c, function (ox, oy) { x.beginPath(); x.moveTo(px + ox, py + oy); x.lineTo(px + ox + dx, py + oy - l); x.stroke(); }); } }
    function bercak(c, x, n, rmin, rmax, rgb, a0) { for (var i = 0; i < n; i++) { var px = ac1() * TS, py = ac1() * TS, r = rmin + ac1() * (rmax - rmin); ulang(c, function (ox, oy) { var g = x.createRadialGradient(px + ox, py + oy, 0, px + ox, py + oy, r); g.addColorStop(0, 'rgba(' + rgb + ',' + a0 + ')'); g.addColorStop(0.7, 'rgba(' + rgb + ',' + (a0 * 0.5) + ')'); g.addColorStop(1, 'rgba(' + rgb + ',0)'); x.fillStyle = g; x.fillRect(px + ox - r, py + oy - r, r * 2, r * 2); }); } }
    var tiles = [], t;
    // 0 rumput: lapisan hijau berbintik, helai daun, bercak tanah cokelat
    t = dasar(function (u, v) { var b = fb(11, u, v, 4, 4) * 0.75 + fb(23, u * 3, v * 3, 12, 3) * 0.25, l = (0.58 + b * 0.5) * 255; return [l * 0.97, l, l * 0.9]; });
    bercak(t[0], t[1], 5, 14, 30, '235,105,55', 0.8); bercak(t[0], t[1], 7, 5, 11, '200,90,50', 0.7);
    goresan(t[0], t[1], 900, [2, 5], function () { var s = ac1(); return s < 0.5 ? 'rgba(255,255,230,' + (0.25 + ac1() * 0.3) + ')' : 'rgba(40,70,30,' + (0.25 + ac1() * 0.3) + ')'; }, 0.8);
    tiles.push(t[0]);
    // 1 gurun: riak pasir, butir, kerikil
    t = dasar(function (u, v) { var rp = Math.sin((u / 4 * 5 + fb(31, u * 0.5, v * 0.5, 2, 3) * 0.35) * 6.2832) * 0.5 + 0.5, l = (0.68 + fb(47, u, v, 4, 4) * 0.2 + rp * 0.16) * 255; return [l, l * 0.98, l * 0.94]; });
    for (var k = 0; k < 1400; k++) { t[1].fillStyle = ac1() < 0.5 ? 'rgba(120,90,50,0.3)' : 'rgba(255,245,215,0.4)'; t[1].fillRect(ac1() * TS, ac1() * TS, 1, 1); }
    for (k = 0; k < 26; k++) { var qx = ac1() * TS, qy = ac1() * TS, qr = 1 + ac1() * 2.2; ulang(t[0], function (ox, oy) { t[1].fillStyle = 'rgba(110,85,55,0.55)'; t[1].beginPath(); t[1].ellipse(qx + ox, qy + oy, qr * 1.3, qr, 0, 0, 6.3); t[1].fill(); t[1].fillStyle = 'rgba(255,240,210,0.35)'; t[1].fillRect(qx + ox - qr * 0.6, qy + oy - qr, qr, 1); }); }
    tiles.push(t[0]);
    // 2 salju: putih kebiruan, rumput biru, batu kecil
    t = dasar(function (u, v) { var l = (0.82 + fb(61, u, v, 4, 5) * 0.2 + fb(73, u * 4, v * 4, 16, 2) * 0.08) * 255; return [l * 0.96, l * 0.99, l]; });
    bercak(t[0], t[1], 10, 10, 26, '120,165,230', 0.45);
    goresan(t[0], t[1], 260, [3, 6], function () { return 'rgba(' + (60 + ((ac1() * 40) | 0)) + ',' + (120 + ((ac1() * 50) | 0)) + ',215,' + (0.45 + ac1() * 0.3) + ')'; }, 1.1);
    for (k = 0; k < 7; k++) { var sx = ac1() * TS, sy = ac1() * TS, sr = 3 + ac1() * 4; ulang(t[0], function (ox, oy) { t[1].fillStyle = 'rgba(90,96,110,0.85)'; t[1].beginPath(); t[1].ellipse(sx + ox, sy + oy, sr * 1.3, sr, 0, 0, 6.3); t[1].fill(); t[1].fillStyle = 'rgba(210,218,232,0.8)'; t[1].beginPath(); t[1].ellipse(sx + ox - sr * 0.2, sy + oy - sr * 0.3, sr * 0.8, sr * 0.45, 0, 0, 6.3); t[1].fill(); }); }
    for (k = 0; k < 160; k++) { t[1].fillStyle = 'rgba(255,255,255,0.9)'; t[1].fillRect(ac1() * TS, ac1() * TS, 1.3, 1.3); }
    tiles.push(t[0]);
    // 3 batu halus (gua, kastil, jalan kota, lereng terjal): retakan tipis
    t = dasar(function (u, v) { var l = (0.74 + fb(89, u, v, 4, 4) * 0.28) * 255; return [l, l * 0.98, l * 0.95]; });
    t[1].strokeStyle = 'rgba(30,30,35,0.4)'; t[1].lineWidth = 1;
    for (k = 0; k < 14; k++) { var cx = ac1() * TS, cy = ac1() * TS, seg = []; for (var j = 0; j < 6; j++) { cx += (ac1() - 0.5) * 40; cy += (ac1() - 0.5) * 40; seg.push([cx, cy]); } (function (sg) { ulang(t[0], function (ox, oy) { t[1].beginPath(); t[1].moveTo(sg[0][0] + ox, sg[0][1] + oy); for (var q = 1; q < sg.length; q++) t[1].lineTo(sg[q][0] + ox, sg[q][1] + oy); t[1].stroke(); }); })(seg); }
    tiles.push(t[0]);
    for (var n = 0; n < 4; n++) {
      var tx = n % 2, ty = n >> 1; ac.save(); ac.beginPath(); ac.rect(tx * CS, ty * CS, CS, CS); ac.clip();
      for (var ox = -1; ox <= 1; ox++) for (var oy = -1; oy <= 1; oy++) ac.drawImage(tiles[n], tx * CS + PAD + ox * TS, ty * CS + PAD + oy * TS);
      ac.restore();
    }
    var tex = new THREE.CanvasTexture(atlas); tex.anisotropy = 4; return tex;
  }
  function buatTanah() {
    var n = SPAN * SPAN * 6, gm = new THREE.BufferGeometry();
    gm.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    gm.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    gm.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    gm.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); atlasTex = atlasTex || buatAtlas();
    tanahMesh = new THREE.Mesh(gm, new THREE.MeshLambertMaterial({ vertexColors: true, map: atlasTex })); tanahMesh.frustumCulled = false; scene.add(tanahMesh);
  }
  var HG = new Float32Array((SPAN + 1) * (SPAN + 1));
  function warnaiTanah(px, pz) {
    var sx = Math.round(px / GRID), sz = Math.round(pz / GRID); if (sx === tcx && sz === tcz) return; tcx = sx; tcz = sz;
    tanahMesh.position.set(sx * GRID, 0, sz * GRID);
    var uvA = tanahMesh.geometry.attributes.uv, ua = uvA.array, uq = 0, pos = tanahMesh.geometry.attributes.position, pa = pos.array, col = tanahMesh.geometry.attributes.color, arr = col.array, half = SPAN * GRID / 2, W = SPAN + 1, ix, iz, wx, wz, c, q = 0, p = 0;
    for (iz = 0; iz <= SPAN; iz++) for (ix = 0; ix <= SPAN; ix++) HG[iz * W + ix] = tinggiDi(sx * GRID - half + ix * GRID, sz * GRID - half + iz * GRID);
    function titik(a, b) { pa[p++] = -half + a * GRID; pa[p++] = HG[b * W + a]; pa[p++] = -half + b * GRID; }
    for (iz = 0; iz < SPAN; iz++) for (ix = 0; ix < SPAN; ix++) {
      var ha = HG[iz * W + ix], hb = HG[iz * W + ix + 1], hc = HG[(iz + 1) * W + ix], hd = HG[(iz + 1) * W + ix + 1];
      titik(ix, iz); titik(ix, iz + 1); titik(ix + 1, iz); titik(ix + 1, iz); titik(ix, iz + 1); titik(ix + 1, iz + 1);
      wx = sx * GRID - half + (ix + 0.5) * GRID; wz = sz * GRID - half + (iz + 0.5) * GRID;
      var kt = warnaKota(wx, wz), gi = Math.floor(wx / GRID), gj = Math.floor(wz / GRID), bmC = biomDi(wx, wz); c = kt || warnaPetak(bmC, (gi + gj) & 1);
      var r = c.r, g = c.g, b = c.b;
      if (!kt) {
        var c0 = warnaPetak(bmC, 0), c1 = warnaPetak(bmC, 1), vv = (nilai2(gi, gj) - 0.5) * 0.16 + (bising(wx / 9, wz / 9) - 0.5) * 0.14;
        r = (c0.r + c1.r) / 2 * (1 + vv); g = (c0.g + c1.g) / 2 * (1 + vv); b = (c0.b + c1.b) / 2 * (1 + vv);
        if (hijau(c0)) { r *= 0.8; g *= 0.97; b *= 0.74; }
      }
      if (!kt) {
        var tinggi = (ha + hb + hc + hd) / 4, miring = (Math.max(ha, hb, hc, hd) - Math.min(ha, hb, hc, hd)) / GRID;
        var ts = halus(0.55, 1.1, miring), tr = Math.max(halus(8, 13, tinggi), ts * 0.8), tsal = halus(12.5, 15.5, tinggi) * (1 - ts * 0.7);
        r += (0.46 - r) * tr; g += (0.45 - g) * tr; b += (0.48 - b) * tr;
        r += (0.95 - r) * tsal; g += (0.97 - g) * tsal; b += (1 - b) * tsal;
      }
      var tl = kt ? 3 : (TILE_BIOM[bmC] || 0), tk, pi_ = gi & 1, pj_ = gj & 1, fu = nilai2(gi >> 1, (gj >> 1) + 5000) < 0.5, fv = nilai2((gi >> 1) + 9000, gj >> 1) < 0.5, cn = [0, 0, 0, 1, 1, 0, 1, 0, 0, 1, 1, 1], su, sv, w6;
      if (!kt) { if (tsal > 0.5) tl = 2; else if (tr > 0.6) tl = 3; }
      tk = TILE_K[tl]; r *= tk; g *= tk; b *= tk;
      for (var v = 0; v < 6; v++) {
        arr[q++] = r; arr[q++] = g; arr[q++] = b;
        su = (pi_ + cn[v * 2]) / 2; sv = (pj_ + cn[v * 2 + 1]) / 2; if (fu) su = 1 - su; if (fv) sv = 1 - sv;
        ua[uq++] = ((tl & 1) * 256 + 32 + 192 * su) / 512; ua[uq++] = 1 - ((tl >> 1) * 256 + 32 + 192 * sv) / 512;
      }
    }
    uvA.needsUpdate = true; pos.needsUpdate = true; col.needsUpdate = true; tanahMesh.geometry.computeVertexNormals();
  }
  function perbaruiDunia(paksa) {
    if (dg) return;
    var px = P ? P.x : 0, pz = P ? P.z : 6, ccx = chunkDari(px), ccz = chunkDari(pz), k, dx, dz;
    warnaiTanah(px, pz);
    if (!paksa && ccx === cx0 && ccz === cz0) return; cx0 = ccx; cz0 = ccz;
    var perlu = {}; for (dx = -1; dx <= 1; dx++) for (dz = -1; dz <= 1; dz++) perlu[(ccx + dx) + ',' + (ccz + dz)] = [ccx + dx, ccz + dz];
    for (k in chunks) if (!perlu[k]) { buangChunk(chunks[k]); delete chunks[k]; }
    for (k in perlu) if (!chunks[k]) chunks[k] = bangunChunk(perlu[k][0], perlu[k][1]);
  }
  function bangunDunia() {
    for (var k in chunks) buangChunk(chunks[k]); chunks = {}; SARANG = {}; sarangPulih = {}; cx0 = cz0 = tcx = tcz = null;
    pasangTema(); if (!tanahMesh) buatTanah(); bangunKota();
    scene.background.copy(warnaLangit(petaAktif)); scene.fog.color.copy(warnaKabut(petaAktif));
    perbaruiDunia(true);
  }
  function suasanaBiom(dt) {
    var bm = biomDi(P.x, P.z), kk = Math.min(1, dt * 1.5), tf = terang();
    scene.background.lerp(warnaLangit(bm).clone().multiplyScalar(tf), kk); scene.fog.color.lerp(warnaKabut(bm).clone().multiplyScalar(tf), kk);
    scene.fog.near += ((bm === 'gua' ? 8 : 18) - scene.fog.near) * kk; scene.fog.far += ((bm === 'gua' ? 46 : 64) * PANDANG[setel.pandang].f * GRAFIK[grafik].jauh - scene.fog.far) * kk;
  }

  // ---------- desa & kerajaan: tiap wilayah bioma punya satu desa, sebagian juga punya kerajaan (besar atau kecil) ----------
  var WIL = {}, JAL = {}, wilBenih = null, pemukimanKini = null, WP = 7, JALAN_MAKS = 460;   // petak 7x7 chunk, paling banyak satu pemukiman per petak; lebih dekat dari JALAN_MAKS = disambung jalan
  var NAMA_DESA = ['Sukamaju', 'Mekarsari', 'Tirta Jaya', 'Harapan', 'Sumber Rejo', 'Karang Asri', 'Sindang Sari', 'Lembah Hijau', 'Wanasari', 'Batu Ampar'];
  var NAMA_RAJA = ['Arunika', 'Cakrawala', 'Nirwana', 'Garuda', 'Mandala', 'Surya', 'Candra', 'Bhumi'];
  function isiBioma(br, bz) {
    var l = ['kerajaan', 'kerajaan', 'kastil', 'kastil', 'desa', 'desa', 'desa', 'desa', 'desa', 'desa', null, null, null, null, null, null], i, j, t;
    for (i = l.length - 1; i > 0; i--) { j = hash2(br * 97 + i * 13 + 5, bz * 89 + i * 7 + 3) % (i + 1); t = l[i]; l[i] = l[j]; l[j] = t; }
    if (br === 0 && bz === 0) [[10, 'kerajaan'], [9, 'desa']].forEach(function (a) { var k = l[a[0]] === a[1] ? a[0] : l.findIndex(function (v, n) { return v === a[1] && n !== 10; }); t = l[a[0]]; l[a[0]] = l[k]; l[k] = t; });   // dekat kota selalu ada kerajaan dan desa
    return l;
  }
  var BEDA_DATAR = 3;   // beda tinggi tanah paling besar di lahan istana (termasuk halaman luarnya)
  function lahanDatar(x, z, r) {   // tinggi rata-rata bila lahannya datar, null bila berbukit
    var R = r + 10, n = Math.ceil(R / 6), i, j, h, mn = 1e9, mx = -1e9, jml = 0;
    for (i = -n; i <= n; i++) for (j = -n; j <= n; j++) {
      h = tinggiDasar(x + i * R / n, z + j * R / n); if (h < mn) mn = h; if (h > mx) mx = h; if (mx - mn > BEDA_DATAR) return null; jml += h;
    }
    return jml / ((2 * n + 1) * (2 * n + 1));
  }
  function isiWilayah(rx, rz) {
    if (wilBenih !== dunSeed) { WIL = {}; JAL = {}; wilBenih = dunSeed; }
    var k = rx + ',' + rz; if (WIL[k]) return WIL[k];
    var h = hash2(rx * 41 + 13, rz * 43 + 29), l = [];
    function buat(jenisP, cx, cz, r, nama, batu) {
      var x = cx * UC, z = cz * UC; l.push({ jenis: jenisP, cx: cx, cz: cz, x: x, z: z, r: r, nama: nama, batu: batu, h: Math.min(3, tinggiDasar(x, z)) });
    }
    // tiap bioma = 4x4 petak: tepat 4 istana (2 kerajaan, 2 kastil), 6 desa, 6 petak kosong
    var br = Math.floor(rx / 4), bz = Math.floor(rz / 4), jn = isiBioma(br, bz)[(rz - bz * 4) * 4 + (rx - br * 4)];
    if (jn) {   // digeser acak paling jauh satu chunk dari tengah petak: antar pemukiman minimal 5 chunk
      var cx = WP * rx - 14 + 2 + (h >>> 1) % 3, cz = WP * rz - 14 + 2 + (h >>> 5) % 3, nr = (h >>> 24) % NAMA_RAJA.length;
      if (jn === 'desa') buat(jn, cx, cz, 28, 'Desa ' + NAMA_DESA[(h >>> 4) % NAMA_DESA.length], ((h >>> 9) & 1) === 1);
      else {   // istana: cari lahan datar di petak ini; bila semuanya berbukit, petak ini tidak diberi istana
        var rI = jn === 'kerajaan' ? 52 : 24, coba = [[cx, cz]], a, b, t, hr;
        for (a = 1; a <= 5; a++) for (b = 1; b <= 5; b++) coba.push([WP * rx - 14 + a, WP * rz - 14 + b]);
        for (t = 0; t < coba.length; t++) {
          hr = lahanDatar(coba[t][0] * UC, coba[t][1] * UC, rI); if (hr === null) continue;
          buat(jn, coba[t][0], coba[t][1], rI, (jn === 'kerajaan' ? 'Kerajaan ' : 'Kastil ') + NAMA_RAJA[nr], true); l[l.length - 1].h = hr; break;
        }
      }
    }
    return (WIL[k] = l);
  }
  function wilDari(c) { return Math.floor((c + 14) / WP); }
  function pemukimanDi(cx, cz) { return isiWilayah(wilDari(cx), wilDari(cz)); }
  // ---------- jalan antar pemukiman yang berdekatan ----------
  function jalanWilayah(rx, rz) {
    isiWilayah(rx, rz); var k = rx + ',' + rz; if (JAL[k]) return JAL[k];
    var semua = [], ruas = [], a, b, i, j;
    for (a = rx - 2; a <= rx + 2; a++) for (b = rz - 2; b <= rz + 2; b++) isiWilayah(a, b).forEach(function (q) { semua.push(q); });
    function ujung(q) { return q.jenis === 'desa' ? q.z : q.z + q.r + 8; }   // kastil hanya punya gerbang di sisi +z
    for (i = 0; i < semua.length; i++) for (j = i + 1; j < semua.length; j++) {
      var p = semua[i], q = semua[j]; if (Math.hypot(p.x - q.x, p.z - q.z) > JALAN_MAKS) continue;
      var pz = ujung(p), qz = ujung(q), mx = Math.abs(p.x - q.x) >= 110 ? (p.x + q.x) / 2 : Math.max(p.x, q.x) + 55;
      var jl = [[p.x, p.z], [p.x, pz], [mx, pz], [mx, qz], [q.x, qz], [q.x, q.z]], baru = [];
      for (var n = 1; n < jl.length; n++) baru.push({ x0: Math.min(jl[n - 1][0], jl[n][0]), x1: Math.max(jl[n - 1][0], jl[n][0]), z0: Math.min(jl[n - 1][1], jl[n][1]), z1: Math.max(jl[n - 1][1], jl[n][1]), a: jl[n - 1], b: jl[n] });
      // jangan menembus pemukiman lain
      if (semua.some(function (o) { return o !== p && o !== q && baru.some(function (s) { return s.x0 < o.x + o.r + 3 && s.x1 > o.x - o.r - 3 && s.z0 < o.z + o.r + 3 && s.z1 > o.z - o.r - 3; }); })) continue;
      ruas.push.apply(ruas, baru);
    }
    ruas.push.apply(ruas, ruteWilayah(rx, rz));
    return (JAL[k] = ruas);
  }
  function diJalan(x, z, lebih) {
    var l = jalanWilayah(wilDari(chunkDari(x)), wilDari(chunkDari(z))), w = 3.4 + (lebih || 0), i;
    for (i = 0; i < l.length; i++) if (x > l[i].x0 - w && x < l[i].x1 + w && z > l[i].z0 - w && z < l[i].z1 + w) return true;
    return false;
  }
  function pemukimanChunk(cx, cz) { var l = pemukimanDi(cx, cz); for (var i = 0; i < l.length; i++) if (l[i].cx === cx && l[i].cz === cz) return l[i]; return null; }
  function warnaPemukiman(wx, wz) {
    var q = pemukimanMuat(wx, wz, 0);
    if (!q) { if (!diJalan(wx, wz)) return null; var kj = 'pmj' + ((Math.floor(wx / GRID) + Math.floor(wz / GRID)) & 1); return CW[kj] || (CW[kj] = new THREE.Color(kj === 'pmj1' ? '#b3a077' : '#bda981')); }
    var par = (Math.floor(wx / GRID) + Math.floor(wz / GRID)) & 1, dz_ = wz - q.z, jalan = Math.abs(wx - q.x) < 3.6 || (q.jenis === 'kerajaan' ? JALAN_RAJA.some(function (z) { return Math.abs(dz_ - z) < 2.4; }) : Math.abs(dz_) < 3.6), batuL = q.jenis !== 'desa';
    if (!jalan && !batuL) return null;
    var k = 'pm' + (jalan ? 'j' : 'b') + par;
    return CW[k] || (CW[k] = new THREE.Color(jalan ? (par ? '#b3a077' : '#bda981') : (par ? '#8a8680' : '#979289')));
  }
  function bangunPemukiman(g, q) {
    var s = new THREE.Group(), st = new THREE.Group(), r = q.r, X = q.x, Z = q.z, Y = q.h, kunci = g.userData.key, acak = benih(hash2(q.cx * 29 + 3, q.cz * 31 + 7));
    g.add(s); s.add(st); g.userData.pemukiman = s;
    function K(w, h, d, wr, x, y, z, padat) {
      var m = new THREE.Mesh(geoKotak, bahan(wr)); m.scale.set(w, h, d); m.position.set(X + x, Y + y, Z + z); st.add(m);
      if (padat) PENGHALANG.push({ x0: X + x - w / 2, x1: X + x + w / 2, z0: Z + z - d / 2, z1: Z + z + d / 2, k: kunci });
      return m;
    }
    function atap(x, y, z, w, h, d, wr) { var m = new THREE.Mesh(geo('atap', function () { var c = new THREE.ConeGeometry(0.7071, 1, 4); c.rotateY(Math.PI / 4); return c; }), bahan(wr)); m.scale.set(w, h, d); m.position.set(X + x, Y + y, Z + z); st.add(m); }
    // dinding satu sisi dengan celah gerbang di tengah; sumbu 'x' = sisi utara/selatan
    function sisi(sumbu, tetap, celah, buat) { var p = r - celah, t = celah + p / 2; [-t, t].forEach(function (u) { if (sumbu === 'x') buat(u, tetap, p, true); else buat(tetap, u, p, false); }); }
    if (q.jenis === 'desa') {
      var pagar = function (x, z, p, datar) {
        if (q.batu) { K(datar ? p : 0.8, 1.3, datar ? 0.8 : p, 0x9ca3af, x, 0.65, z, true); K(datar ? p : 1, 0.25, datar ? 1 : p, 0x6b7280, x, 1.4, z); return; }
        K(datar ? p : 0.4, 0.01, datar ? 0.4 : p, 0x6b4a2a, x, 0, z, true);
        [0.6, 1.15].forEach(function (ty) { K(datar ? p : 0.14, 0.18, datar ? 0.14 : p, 0x9a6b3a, x, ty, z); });
        for (var u = -p / 2; u <= p / 2 + 0.01; u += p / Math.round(p / 2)) K(0.28, 1.6, 0.28, 0x7c5230, x + (datar ? u : 0), 0.8, z + (datar ? 0 : u));
      };
      [-r, r].forEach(function (t) { sisi('x', t, 4.5, pagar); sisi('z', t, 4.5, pagar); });
      var dinding = [0xe7d3a8, 0xdcc9a0, 0xd8b48a, 0xc9d3b0], genteng = [0xb5532f, 0x8b3a2a, 0x6b7f3a, 0x7a4a2a];
      [[-11, -11], [11, -11], [-11, 11], [11, 11], [-21, -21], [21, -21], [-21, 21], [21, 21], [-21, -10], [21, -10], [-21, 10], [21, 10]].forEach(function (p, i) {
        var w = 5 + Math.floor(acak() * 2), hh = 3.2 + acak(), ip = Math.floor(acak() * 4), depan = p[1] < 0 ? 1 : -1;
        K(w, hh, 5, dinding[(ip + i) % 4], p[0], hh / 2, p[1], true); atap(p[0], hh + 1.2, p[1], w * 1.25, 2.4, 6.2, genteng[ip]);
        K(1.3, 2.2, 0.15, 0x5a3a1a, p[0], 1.1, p[1] + depan * 2.56); K(0.9, 0.9, 0.12, 0xfde68a, p[0] + 1.8, 2, p[1] + depan * 2.55);
      });
      K(2.2, 0.9, 2.2, 0x8d877c, 4.6, 0.45, 4.6, true); K(1.5, 0.1, 1.5, 0x38bdf8, 4.6, 0.92, 4.6); [-0.9, 0.9].forEach(function (u) { K(0.15, 2, 0.15, 0x5b3a1e, 4.6 + u, 1.6, 4.6); }); atap(4.6, 3.1, 4.6, 2.8, 1, 2.8, 0x7a4a2a);
      [[-4.6, -4.6], [4.6, -20], [-4.6, 20], [20, 4.6], [-20, -4.6]].forEach(function (p) { K(0.15, 2.8, 0.15, 0x444444, p[0], 1.4, p[1]); K(0.45, 0.45, 0.45, 0xfde047, p[0], 3, p[1]); });
    } else if (q.jenis === 'kerajaan') {
      bangunKerajaan(g, q, K, atap, sisi, acak);
    } else {
      var besar = false, tg = besar ? 6 : 4, wd = besar ? 0xcfc8ba : 0xb8b2a6, wa = [0x3b5bdb, 0xb91c1c, 0x7c3aed, 0x15803d][Math.floor(acak() * 4)];
      var tembok = function (x, z, p, datar) {
        K(datar ? p : 1.8, tg, datar ? 1.8 : p, wd, x, tg / 2, z, true);
        for (var u = -p / 2 + 1; u < p / 2; u += 3) K(1.3, 0.9, 1.3, 0xa8a296, x + (datar ? u : 0), tg + 0.45, z + (datar ? 0 : u));
      };
      sisi('x', r - 1, besar ? 6 : 4.5, tembok); sisi('x', -r + 1, 0, tembok); sisi('z', r - 1, 0, tembok); sisi('z', -r + 1, 0, tembok);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (p) { var m = r - 1, l = besar ? 4.6 : 3.2; K(l, tg + 4, l, wd, p[0] * m, (tg + 4) / 2, p[1] * m, true); atap(p[0] * m, tg + 5.8, p[1] * m, l * 1.3, 3.6, l * 1.3, wa); });
      var iw = besar ? 30 : 17, ih = besar ? 11 : 7.5, iz = besar ? -22 : -12, id = besar ? 13 : 9;
      K(iw, ih, id, 0xd6d0c4, 0, ih / 2, iz, true); atap(0, ih + 2, iz, iw * 1.1, 4, id * 1.2, wa);
      K(besar ? 5 : 3.6, besar ? 5 : 4, 0.2, 0x4a2f1b, 0, besar ? 2.5 : 2, iz + id / 2 + 0.05); [-1, 1].forEach(function (u) { K(1, 3, 0.1, 0xdc2626, u * iw * 0.3, ih * 0.6, iz + id / 2 + 0.06); });
      var rumah = function (p, i) { K(5.6, 3.6, 5, 0xe7d3a8, p[0], 1.8, p[1], true); atap(p[0], 4.8, p[1], 7, 2.3, 6.2, i % 2 ? 0xb5532f : 0x8b3a2a); K(1.3, 2.2, 0.15, 0x5a3a1a, p[0], 1.1, p[1] + 2.56); };
      [[-15, 2], [15, 2], [-15, 14], [15, 14]].forEach(rumah);
    }
    gabungStatis(st);
    var papan = labelSarang(q.nama, q.jenis === 'desa' ? '#86efac' : '#ffd166'); papan.position.set(X, Y + (q.jenis === 'desa' ? 4.6 : (q.jenis === 'kerajaan' ? 16 : 9.5)), Z + r); g.add(papan);
    function orang(o) { o.induk = s; o.k = kunci; o.y = Y; o.x += X; o.z += Z; if (o.zona) o.zona = { x0: X + o.zona.x0, x1: X + o.zona.x1, z0: Z + o.zona.z0, z1: Z + o.zona.z1 }; return tambahWarga(o); }
    var BJ = ['#ef4444', '#3b82f6', '#22c55e', '#a855f7', '#f59e0b', '#14b8a6'], bj = function () { return BJ[Math.floor(acak() * BJ.length)]; };
    if (q.jenis === 'desa') {
      orang({ nama: 'Pemilik Penginapan', x: -6, z: -4, baju: '#f97316', peran: 'diam', aksi: 'inap' }); orang({ nama: 'Pedagang ' + q.nama, x: 6, z: -4, baju: '#0ea5e9', peran: 'diam', aksi: 'toko' });
      orang({ nama: 'Kepala Desa (Misi)', x: 0, z: -4, baju: '#e9c46a', peran: 'diam', aksi: 'misiDesa', dialog: ['Selamat datang di ' + q.nama + '!', 'Di dalam pagar ini monster tidak bisa masuk.', 'Istirahatlah sebentar, petualang.'] });
      [['Petani', 'Panen tahun ini lumayan, asal monster tidak mengganggu.'], ['Pedagang', 'Desa kami makin luas sekarang.'], ['Peternak', 'Pagar ini sudah diperkuat, tenang saja.'], ['Pemuda Desa', 'Aku sedang latihan jadi penjaga.'], ['Nenek', 'Hati-hati di luar pagar, Nak.'], ['Penduduk', 'Kabarnya ada kerajaan di sekitar sini.'], ['Anak Desa', 'Kak, ajari aku jadi petualang!'], ['Ibu Desa', 'Sudah makan? Jangan bertarung dengan perut kosong.']].forEach(function (a, i) {
        orang({ nama: a[0], x: i % 2 ? 2 : -2, z: i < 2 ? -2 : 2, baju: bj(), ukuran: i === 2 ? 0.75 : 1, peran: 'jalan', zona: i % 2 ? { x0: -3, x1: 3, z0: -24, z1: -3 } : { x0: -24, x1: 3, z0: -3, z1: 3 }, dialog: [a[1]] });
      });
    } else {
      var gz = r + 0.6, penjaga = { baju: '#475569', topi: '#9ca3af', senjata: '#d1d5db', celana: '#334155', peran: 'jaga' };
      [-1, 1].forEach(function (u) { var o = {}, k; for (k in penjaga) o[k] = penjaga[k]; o.nama = 'Penjaga ' + q.nama; o.x = u * (q.jenis === 'kerajaan' ? 5 : 3.6); o.z = gz; o.dialog = ['Selamat datang di ' + q.nama + '.']; orang(o); });
      orang({ nama: 'Pemilik Penginapan', x: -6, z: q.jenis === 'kerajaan' ? -9 : -3, baju: '#f97316', peran: 'diam', aksi: 'inap' }); orang({ nama: 'Pedagang ' + q.nama, x: 6, z: q.jenis === 'kerajaan' ? -9 : -3, baju: '#0ea5e9', peran: 'diam', aksi: 'toko' });
      orang({ nama: (q.jenis === 'kerajaan' ? 'Raja ' + q.nama.slice(9) : 'Tuan Kastil') + ' (Misi)', x: 0, z: q.jenis === 'kerajaan' ? -26 : -5, baju: '#b91c1c', topi: '#facc15', peran: 'diam', aksi: 'misiDesa', dialog: ['Kerajaan kami terbuka untuk para pahlawan.'] });
      for (var n = 0; n < (q.jenis === 'kerajaan' ? 8 : 4); n++) orang({ nama: 'Warga', x: n % 2 ? 4 : -4, z: 1 + n, baju: bj(), peran: 'jalan', zona: q.jenis === 'kerajaan' ? { x0: -3, x1: 3, z0: -20, z1: 40 } : { x0: -10, x1: 10, z0: -4, z1: 18 }, dialog: ['Temboknya kokoh, kami aman di sini.'] });
    }
  }

  // kerajaan besar: tembok dan menara, istana di utara, pasar di barat, guild petualang di timur, rumah warga, jalan setapak
  var JALAN_RAJA = [-20, 3, 24];
  function bangunKerajaan(g, q, K, atap, sisi, acak) {
    var r = q.r, X = q.x, Z = q.z, Y = q.h, BATU = 0x9a9aa2, GELAP = 0x55555f, MERAH = 0xa52520, KAYU = 0x6b3f1d, TANAH = 0x8a744c, tg = 8;
    var tembok = function (x, z, p, datar) {
      K(datar ? p : 2.4, tg, datar ? 2.4 : p, BATU, x, tg / 2, z, true);
      for (var u = -p / 2 + 1; u < p / 2; u += 3.4) K(1.4, 1.1, 1.4, BATU, x + (datar ? u : 0), tg + 0.55, z + (datar ? 0 : u));
    };
    function menara(x, z, l, h) { K(l, h, l, BATU, x, h / 2, z, true); K(l + 0.9, 1, l + 0.9, GELAP, x, h + 0.5, z); atap(x, h + 3.5, z, l * 1.5, 5, l * 1.5, MERAH); }
    sisi('x', r - 1, 6, tembok); sisi('x', -r + 1, 0, tembok); sisi('z', r - 1, 0, tembok); sisi('z', -r + 1, 0, tembok);
    [-1, 1].forEach(function (u) {
      menara(u * (r - 1.5), -r + 1.5, 6, 13); menara(u * (r - 1.5), r - 1.5, 6, 13); menara(u * (r - 1), 0, 4.6, 11); menara(u * 24, -r + 1, 4.6, 11); menara(u * 26, r - 1, 4.6, 11);
      menara(u * 8.6, r - 1, 5, 12);   // menara gerbang
    });
    K(12.4, 2, 3.6, GELAP, 0, 10, r - 1);
    // istana
    var cz = -38;
    K(24, 10, 14, 0xd6d0c4, 0, 5, cz, true); K(25, 1.2, 15, GELAP, 0, 10.5, cz); K(10, 15, 9, 0xd6d0c4, 0, 18, cz); atap(0, 29.5, cz, 14, 8, 13, MERAH);
    [[-12, -7], [12, -7], [-12, 7], [12, 7]].forEach(function (p) { menara(p[0], cz + p[1], 4.4, 14); });
    K(4.4, 5.4, 0.25, 0x2a1a10, 0, 2.7, cz + 7.1); [-6, 6].forEach(function (x) { K(1.4, 4.4, 0.12, 0xbb1e1e, x, 6, cz + 7.1); });
    K(0.18, 5, 0.18, KAYU, 0, 36, cz); K(2.4, 1.4, 0.12, 0xbb1e1e, 1.3, 37.6, cz);
    // pasar di barat
    var kain = [0xbb1e1e, 0x1e4abb, 0xd4a520], mx = -27, mz = -9, n = 0;
    [-7, 0, 7].forEach(function (dx) { [-5.5, 0, 5.5].forEach(function (dz) {
      if (!dx && !dz) return; var x = mx + dx, z = mz + dz, w = kain[n++ % 3];
      K(3.2, 1.1, 1.4, KAYU, x, 0.55, z, true); K(3.8, 0.22, 2.4, w, x, 3, z);
      [-1.7, 1.7].forEach(function (a) { [-1, 1].forEach(function (b) { K(0.14, 2.9, 0.14, KAYU, x + a, 1.45, z + b); }); });
      K(0.6, 0.45, 0.6, [0xef4444, 0xf97316, 0x34d399][n % 3], x - 0.7, 1.35, z); K(0.6, 0.45, 0.6, 0xfcd34d, x + 0.7, 1.35, z);
    }); });
    K(2.8, 1.3, 2.8, BATU, mx, 0.65, mz, true); K(2, 0.12, 2, 0x3a7ac0, mx, 1.34, mz); [-1.2, 1.2].forEach(function (a) { K(0.18, 2.4, 0.18, KAYU, mx + a, 2, mz); }); atap(mx, 3.7, mz, 3.8, 1.2, 3.4, MERAH);
    // guild petualang di timur (masuk lewat portal)
    var gx = 27, gz = -10, depan = gz + 5.6;
    K(11, 6.5, 11, BATU, gx, 3.25, gz, true); K(7, 4, 7, KAYU, gx, 8.5, gz); atap(gx, 12.7, gz, 9.4, 4.5, 9.4, MERAH);
    [-3.4, 3.4].forEach(function (a) { K(1.3, 1.3, 0.15, GELAP, gx + a, 3.6, depan); K(0.7, 0.7, 0.7, 0xffcc00, gx + a * 1.25, 5.6, depan + 0.2); K(1, 1, 0.15, GELAP, gx + a * 0.6, 8.6, gz + 3.56); });
    [-1, 1].forEach(function (u) {   // pedang bersilang di atas pintu
      function bilah(w, h, d, wr, jauh, maju) { var a = u * Math.PI / 4, m = K(w, h, d, wr, gx - Math.sin(a) * jauh, 8 + Math.cos(a) * jauh, gz + 3.7 + maju); m.rotation.z = a; }
      bilah(0.3, 3, 0.1, 0xd9dde3, 0.4, u * 0.06); bilah(1.2, 0.22, 0.14, 0xd4a520, -1.1, 0.08); bilah(0.4, 0.8, 0.16, 0x3a2412, -1.55, 0.08);
    });
    var pg = papanTeks('⚔ GUILD PETUALANG', 7, 1.2, '#1f2937', '#fbbf24'); pg.position.set(X + gx, Y + 6, Z + depan + 0.12); pg.userData.tekstur = pg.material.map; g.add(pg);
    var awal = g.children.length, pt = dgPortal(g, X + gx, Z + depan + 0.3, 0x38bdf8, '🚪 Masuk Guild', 'guild-masuk');
    g.children.slice(awal).forEach(function (o) { if (o.isSprite) { o.scale.set(5, 0.95, 1); o.position.set(X + gx, Y + 4.7, Z + depan + 0.9); } else { o.scale.setScalar(0.72); o.position.y = Y + 1.7; } });
    g.userData.gerbang = { x: X + gx, z: Z + depan + 0.8, nama: pt.nama, aksi: 'guild-masuk' };
    // rumah warga dan jalan setapak ke jalan terdekat
    var atapR = [0x7a2a1a, 0xa52520, 0x8b4a2a], dinding = [0x8a5a32, 0xe7d3a8, 0xc9a66b];
    function rumah(x, z) {
      var w = 4.4 + acak(), h = 3 + acak() * 0.8, rz = JALAN_RAJA.reduce(function (a, b) { return Math.abs(b - z) < Math.abs(a - z) ? b : a; }), arah = rz > z ? 1 : -1, c = Math.floor(acak() * 3);
      K(w, h, 4.4, dinding[c], x, h / 2, z, true); atap(x, h + 1.2, z, w * 1.3, 2.4, 5.8, atapR[Math.floor(acak() * 3)]); K(1.1, 2.1, 0.15, 0x2a1a10, x, 1.05, z + arah * 2.27);
      var panjang = Math.abs(rz - z) - 2.2 - 2; if (panjang > 0) K(1.4, 0.06, panjang, TANAH, x, 0.04, z + arah * (2.2 + panjang / 2));
    }
    [9.5, 17.5, 30.5, 40.5].forEach(function (z) { [10, 19, 28, 37, 45].forEach(function (x) { rumah(-x, z); rumah(x, z); }); });
    [-44, -33, -27].forEach(function (z, i) { (i === 2 ? [34, 44] : [22, 32, 43]).forEach(function (x) { rumah(-x, z); rumah(x, z); }); });
    [-12, -5].forEach(function (z) { rumah(-44, z); rumah(44, z); rumah(12, z - 1); rumah(-12, z - 1); });
  }

  // ---------- penginapan ----------
  function inap() {
    var biaya = 15 + P.lv * 4;
    if (P.koin < biaya) { angkaDamage(P.x, 3, P.z, 'Koin kurang untuk menginap (' + biaya + ')', 'sakit'); return; }
    P.koin -= biaya; P.hp = P.hpMax; P.en = P.enMax; P.sta = 100; if (jam >= 6) hariKe++; jam = 6; sfx('naik'); partikel(P.x, 1.5, P.z, 18, 0x86efac);
    angkaDamage(P.x, 3, P.z, '🛏 Istirahat nyenyak sampai pagi (-' + biaya + ' koin)', 'kritis'); simpanProgres(); perbaruiHud();
  }
  // ---------- siang & malam: malam monster lebih kuat tapi hadiah lebih banyak ----------
  var jam = 8, DETIK_HARI = 360, hariKe = 0;
  function malamKah() { return !dg && (jam < 5.5 || jam >= 19); }
  function terang() { var d = Math.sin((jam - 6) / 12 * Math.PI); return 0.38 + 0.62 * Math.max(0, Math.min(1, d * 1.6)); }
  function tikWaktu(dt) {
    var jl = jam; jam = (jam + dt * 24 / DETIK_HARI) % 24; if (jam < jl) hariKe++; var f = dg ? 1 : terang();
    lampuLangit.intensity = 0.85 * (0.45 + 0.55 * f); matahari.intensity = 0.8 * f;
  }
  // ---------- kuburan: barang di tas jatuh ke satu kuburan bertanda, bukan hilang ----------
  var kuburanMesh = null;
  function hapusKuburan() { if (kuburanMesh) { scene.remove(kuburanMesh); kuburanMesh = null; } }
  function pasangKuburan() {
    hapusKuburan(); if (!P || !P.kuburan) return; var k = P.kuburan, g = new THREE.Group(), y = tinggiDasar(k.x, k.z);
    var batu = new THREE.Mesh(geoKotak, bahan(0x9ca3af)); batu.scale.set(1.2, 1.6, 0.35); batu.position.set(0, 0.8, 0); g.add(batu);
    var s1 = new THREE.Mesh(geoKotak, bahan(0xe5e7eb)); s1.scale.set(0.2, 0.9, 0.12); s1.position.set(0, 1.3, 0.2); g.add(s1); var s2 = new THREE.Mesh(geoKotak, bahan(0xe5e7eb)); s2.scale.set(0.7, 0.18, 0.12); s2.position.set(0, 1.45, 0.2); g.add(s2);
    var tn = new THREE.Mesh(geoKotak, bahan(0x6b5b4b)); tn.scale.set(1.6, 0.25, 2.2); tn.position.set(0, 0.12, 0.9); g.add(tn);
    var sinar = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 70, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0x9be7ff, transparent: true, opacity: 0.32, fog: false, depthWrite: false })); sinar.position.y = 35; g.add(sinar);
    var lb = labelSarang('⚰ Kuburanmu', '#9be7ff'); lb.position.set(0, 3.6, 0); g.add(lb);
    g.position.set(k.x, y, k.z); scene.add(g); kuburanMesh = g;
  }
  function buatKuburan() {
    var tas = P.tas.slice(), koin = Math.floor(P.koin * 0.5), lama = P.kuburan;
    if (!tas.length && !koin && !lama) return false;
    P.tas = []; P.koin -= koin;
    if (lama) { tas = (lama.tas || []).concat(tas); koin += lama.koin || 0; }
    P.kuburan = { x: Math.round(P.x), z: Math.round(P.z), tas: tas, koin: koin }; pasangKuburan(); return true;
  }
  function ambilKuburan() {
    var k = P.kuburan; if (!k) return; var sisa = [], n = 0;
    (k.tas || []).forEach(function (x) { var b = KAT[x.id]; if (!b) return; if (b.jenis === 'ramuan') { if (tambahTas(x.id, x.jml)) n++; else sisa.push(x); } else if (tambahTas(x.id, 1)) n++; else sisa.push(x); });
    P.koin += k.koin || 0; var koin = k.koin || 0; k.koin = 0; k.tas = sisa;
    if (sisa.length) angkaDamage(P.x, 3.2, P.z, 'Tas penuh, ' + sisa.length + ' barang masih di kuburan', 'sakit'); else { P.kuburan = null; hapusKuburan(); }
    sfx('koin'); angkaDamage(P.x, 3.8, P.z, '⚰ Diambil: ' + n + ' barang, +' + koin + ' koin', 'kritis'); simpanProgres(); perbaruiHud();
  }
  function bangkitDariKuburan() {
    var ada = buatKuburan(); P.mati = 0; P.hp = P.hpMax; P.en = P.enMax; P.sta = 100; P.m.akar.rotation.x = 0; P.kebal = 3; P.x = 0; P.z = 33; P.y = 0; P.vy = 0; P.gy = undefined; P.lx = P.x + 99; kamera.yaw = Math.PI;
    musuh.forEach(function (e) { if (!e.mati && !e.t.bos && e.keadaan === 'kejar') e.keadaan = 'patroli'; });
    sfx('naik'); angkaDamage(P.x, 3, P.z, ada ? 'Kamu tumbang! Barangmu ada di ⚰ kuburan (ada di peta)' : 'Kamu tumbang, bangkit di kota', 'kritis'); simpanProgres(); perbaruiHud();
  }
  // ---------- peta mini (ketuk untuk memperbesar) ----------
  var petaMini = null, petaBesar = false, petaT = 0;
  function kunciPem(q) { return q.jenis + ':' + q.cx + ',' + q.cz; }
  function daftarSemua() { var l = semuaPemukiman().slice(); l.push({ jenis: 'kota', cx: 0, cz: 0, x: 0, z: 0, r: 27, nama: namaKota }); return l; }
  var kunjT = 0;
  function catatKunjungan(dt) {
    kunjT -= dt; if (kunjT > 0 || dg || !P.kunj) return; kunjT = 0.6;
    daftarSemua().forEach(function (q) { if (jarak(P.x, P.z, q.x, q.z) < q.r + 4) { var k = kunciPem(q); if (!P.kunj[k]) { P.kunj[k] = 1; if (q.jenis !== 'kota') { angkaDamage(P.x, 3.4, P.z, '🗺 Menemukan ' + q.nama + ' (bisa teleport lewat peta)', 'kritis'); simpanProgres(); } } } });
  }
  var BIAYA_TP = 25;
  function teleportKe(q) {
    if (status !== 'MAIN' || dg || mabar) return false;
    if (bosDihadapi()) { angkaDamage(P.x, 3, P.z, 'Tidak bisa teleport saat melawan bos!', 'sakit'); return false; }
    if (pulangCd > 0) { angkaDamage(P.x, 3, P.z, 'Teleport siap dalam ' + Math.ceil(pulangCd) + ' detik', 'sakit'); return false; }
    if (P.koin < BIAYA_TP) { angkaDamage(P.x, 3, P.z, 'Teleport butuh ' + BIAYA_TP + ' koin', 'sakit'); return false; }
    P.koin -= BIAYA_TP; pulangCd = 15; P.x = q.x; P.z = q.jenis === 'kota' ? 33 : q.z + 6; P.y = 0; P.vy = 0; P.gy = undefined; P.lx = P.x + 99; kamera.yaw = Math.PI; sfx('naik'); partikel(P.x, 1.5, P.z, 20, 0x9dc3ff);
    angkaDamage(P.x, 3, P.z, '✨ Tiba di ' + q.nama, 'kritis'); perbaruiHud(); return true;
  }
  function gambarPetaMini() {
    var kv = petaMini; var tampak = (status === 'MAIN' && !dg) || editTata; kv.style.display = tampak ? 'block' : 'none'; if (!tampak) return;
    var c = kv.getContext('2d'), N = 220, tengah = N / 2, jangkau = petaBesar ? 1400 : 400, sk = N / (jangkau * 2), i, j, x, z, kz = jangkau / 11;
    for (i = 0; i < 22; i++) for (j = 0; j < 22; j++) { x = P.x + (i + 0.5 - 11) * kz; z = P.z + (j + 0.5 - 11) * kz; c.fillStyle = '#' + warnaPetak(biomDi(x, z), 0).getHexString(); c.fillRect(i * 10, j * 10, 10, 10); }
    function titik(wx, wz) { return [Math.max(9, Math.min(N - 9, tengah + (wx - P.x) * sk)), Math.max(9, Math.min(N - 9, tengah + (wz - P.z) * sk))]; }
    function tanda(wx, wz, ikon, ukuran, redup) { var t = titik(wx, wz); c.globalAlpha = redup ? 0.45 : 1; c.font = ukuran + 'px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ikon, t[0], t[1]); c.globalAlpha = 1; return t; }
    var rw = wilDari(chunkDari(P.x)), rh = wilDari(chunkDari(P.z)), u, v;
    c.strokeStyle = '#e9d8a6'; c.lineWidth = 3; c.beginPath();
    for (u = rw - (petaBesar ? 3 : 1); u <= rw + (petaBesar ? 3 : 1); u++) for (v = rh - (petaBesar ? 3 : 1); v <= rh + (petaBesar ? 3 : 1); v++) jalanWilayah(u, v).forEach(function (s) { c.moveTo(tengah + (s.a[0] - P.x) * sk, tengah + (s.a[1] - P.z) * sk); c.lineTo(tengah + (s.b[0] - P.x) * sk, tengah + (s.b[1] - P.z) * sk); });
    c.stroke();
    petaTitik = [];
    daftarSemua().forEach(function (q) {
      if (Math.abs(q.x - P.x) > jangkau || Math.abs(q.z - P.z) > jangkau) return; var tuju = P.kunj && P.kunj[kunciPem(q)] || q.jenis === 'kota';
      var t = tanda(q.x, q.z, q.jenis === 'kota' ? '⭐' : q.jenis === 'desa' ? '🏠' : '🏰', q.jenis === 'kerajaan' ? 30 : q.jenis === 'kastil' ? 19 : q.jenis === 'kota' ? 24 : 18, !tuju);
      if (petaBesar && tuju) { c.strokeStyle = '#a5f3fc'; c.lineWidth = 2; c.beginPath(); c.arc(t[0], t[1], 13, 0, 6.283); c.stroke(); } if (tuju) petaTitik.push({ q: q, t: t });
    });
    NAGA_SS.forEach(function (d, i) {
      if (waktu < (ssPulih[i] || 0)) return; var q = ssAktif[i] || tempatSS(i); var t = tanda(q.x, q.z, '🐲', petaBesar ? 19 : 17); c.fillStyle = '#facc15'; c.font = 'bold 9px sans-serif'; c.fillText('SS', t[0] + 9, t[1] - 7);
    });
    SAMAR.forEach(function (d, i) {   // penanda mirip kastil/gunung biasa, dibedakan titik berwarna
      if (waktu < (samarPulih[i] || 0)) return; var q = samarAktif[i] || tempatSamar(i); if (Math.abs(q.x - P.x) > jangkau || Math.abs(q.z - P.z) > jangkau) return;
      var t = tanda(q.x, q.z, d.ikon, 19); c.fillStyle = d.titik; c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath(); c.arc(t[0] + 8, t[1] - 8, 4.5, 0, 6.283); c.fill(); c.stroke();
    });
    (P.misi || []).forEach(function (m) { if (m.tujuan && m.maju < m.n) tanda(m.tujuan.x, m.tujuan.z, m.jenis === 'antar' ? '📦' : m.jenis === 'papan' ? '📜' : '🛡', 20); });
    var pn_ = tempatPohon(); if (Math.abs(pn_.x - P.x) <= jangkau && Math.abs(pn_.z - P.z) <= jangkau) tanda(pn_.x, pn_.z, '🌳', 24);
    if (P.kuburan) tanda(P.kuburan.x, P.kuburan.z, '⚰', 22);
    var brK = Math.floor(rw / 4), bzK = Math.floor(rh / 4);   // kereta kuda di bioma sekitar
    for (u = brK - 1; u <= brK + 1; u++) for (v = bzK - 1; v <= bzK + 1; v++) for (var ik = 0; ik < 4; ik++) { var pk = posisiKereta(u, v, ik, hariKe + jam / 24); if (pk && Math.abs(pk.x - P.x) <= jangkau && Math.abs(pk.z - P.z) <= jangkau) tanda(pk.x, pk.z, '🐴', petaBesar ? 14 : 17); }
    musuh.forEach(function (e) { if (e.t.bos && e.bosDunia == null && !e.mati) tanda(e.x, e.z, '💀', 22); });
    var bt = bosTerdekat(); if (bt) tanda(bt.x, bt.z, '💀', 22);   // yang terdekat selalu tampak (di tepi peta kalau jauh)
    bosSekitar(P.x, P.z, Math.ceil(jangkau / PETAK_BOS), function (q) { if (!bosSiap(q.kunci)) return; var t_ = bosAktif[q.kunci] || q; if (Math.abs(t_.x - P.x) <= jangkau && Math.abs(t_.z - P.z) <= jangkau) tanda(t_.x, t_.z, BOS_BARU[q.i].danau ? '🌊' : '💀', petaBesar ? 13 : 20); });
    if (Math.abs(-7 * UC - P.x) <= jangkau && Math.abs(7 * UC - P.z) <= jangkau) tanda(-7 * UC, 7 * UC, '☠', petaBesar ? 16 : 22);   // Tanah Tercemar terdekat
    if (petaBesar) { c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(0, N - 22, N, 22); c.fillStyle = '#fff'; c.font = '11px sans-serif'; c.textAlign = 'center'; c.fillText('Ketuk lingkaran biru = teleport (' + BIAYA_TP + ' koin)', tengah, N - 11); }
    c.save(); c.translate(tengah, tengah); c.rotate(-P.hadap); c.fillStyle = '#ef4444'; c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -12); c.lineTo(8, 9); c.lineTo(-8, 9); c.closePath(); c.stroke(); c.fill(); c.restore();
  }
  var petaTitik = [];
  function buatPetaMini() {
    petaMini = document.createElement('canvas'); petaMini.width = petaMini.height = 220; petaMini.id = 'peta-mini';
    petaMini.style.cssText = 'position:absolute;left:10px;top:104px;width:108px;height:108px;border-radius:12px;border:2px solid rgba(255,255,255,.75);background:#000;z-index:6;display:none;opacity:.93';
    kotak.appendChild(petaMini);
    function ganti(e) {
      e.preventDefault(); e.stopPropagation();
      if (petaBesar) {
        var tp = e.changedTouches && e.changedTouches[0] || e, rc = petaMini.getBoundingClientRect(), px = (tp.clientX - rc.left) / rc.width * 220, pz = (tp.clientY - rc.top) / rc.height * 220, best = null, bd = 26;
        petaTitik.forEach(function (o) { var d = Math.hypot(o.t[0] - px, o.t[1] - pz); if (d < bd) { bd = d; best = o.q; } });
        if (best) { if (teleportKe(best)) { petaBesar = false; petaMini.style.width = petaMini.style.height = '108px'; } gambarPetaMini(); return; }
      }
      petaBesar = !petaBesar; petaMini.style.width = petaMini.style.height = petaBesar ? 'min(260px,70vmin)' : '108px'; gambarPetaMini();
    }
    petaMini.addEventListener('touchstart', ganti, { passive: false }); petaMini.addEventListener('mousedown', ganti);
    setInterval(gambarPetaMini, 300);
  }

  // ---------- kota kerajaan berbenteng di titik awal: aman dari monster, penuh warga ----------
  var TK = 27, kota = null, PENGHALANG = [], warga = [], papanMisi = null, healCd = 0, dummy = null, dummyAmp = 0, dummyT = 0, cssKota = false, pulangCd = 0;
  var namaKota = String((C.kota && C.kota.nama) || 'Kota Kerajaan').slice(0, 24);
  function rect(x0, x1, z0, z1) { PENGHALANG.push({ x0: x0, x1: x1, z0: z0, z1: z1 }); }
  function rectPusat(x, z, w, d) { rect(x - w / 2, x + w / 2, z - d / 2, z + d / 2); }
  function dorongKeluar(o, r) {
    dorongPohon(o, r);
    for (var i = 0; i < PENGHALANG.length; i++) {
      var q = PENGHALANG[i], cx = Math.max(q.x0, Math.min(q.x1, o.x)), cz = Math.max(q.z0, Math.min(q.z1, o.z)), dx = o.x - cx, dz = o.z - cz, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-6) { var d = Math.sqrt(d2); o.x += dx / d * (r - d); o.z += dz / d * (r - d); }
      else { var a = o.x - q.x0, b = q.x1 - o.x, c = o.z - q.z0, e = q.z1 - o.z, m = Math.min(a, b, c, e); if (m === a) o.x = q.x0 - r; else if (m === b) o.x = q.x1 + r; else if (m === c) o.z = q.z0 - r; else o.z = q.z1 + r; }
    }
  }
  function dalamKota(x, z) { return (Math.abs(x) < TK && Math.abs(z) < TK) || !!pemukimanMuat(x, z, 0); }
  function pemukimanMuat(x, z, lebih) { if (dg) return null; var l = pemukimanDi(chunkDari(x), chunkDari(z)); for (var i = 0; i < l.length; i++) if (Math.abs(x - l[i].x) < l[i].r + lebih && Math.abs(z - l[i].z) < l[i].r + lebih) return l[i]; return null; }
  function luarKota(o) {   // monster tidak boleh masuk kota: dorong ke sisi terdekat di luar tembok
    var q = pemukimanMuat(o.x, o.z, 0.8);
    if (q) { var R = q.r + 0.8, lx = o.x - q.x, lz = o.z - q.z; if (R - Math.abs(lx) < R - Math.abs(lz)) o.x = q.x + (lx < 0 ? -R : R); else o.z = q.z + (lz < 0 ? -R : R); }
    var B = TK + 0.8; if (Math.abs(o.x) >= B || Math.abs(o.z) >= B) return;
    var dE = B - o.x, dW = o.x + B, dS = B - o.z, dN = o.z + B, m = Math.min(dE, dW, dS, dN);
    if (m === dE) o.x = B; else if (m === dW) o.x = -B; else if (m === dS) o.z = B; else o.z = -B;
  }
  function pangkat(lv) { return lv < 3 ? 'F' : lv < 5 ? 'E' : lv < 8 ? 'D' : lv < 11 ? 'C' : lv < 15 ? 'B' : lv < 20 ? 'A' : 'S'; }
  function warnaKota(wx, wz) {
    if (Math.abs(wx) >= TK || Math.abs(wz) >= TK) return warnaPemukiman(wx, wz);
    var par = (Math.floor(wx / GRID) + Math.floor(wz / GRID)) & 1, jalan = (Math.abs(wx) < 3.4 && wz > -14) || Math.hypot(wx, wz) < 7, k = (jalan ? 'kj' : 'kb') + par;
    return CW[k] || (CW[k] = new THREE.Color(jalan ? (par ? '#b3a584' : '#bfb190') : (par ? '#8a8680' : '#979289')));
  }
  function papanTeks(teks, w, h, bg, fg) {
    var c = document.createElement('canvas'); c.width = 256; c.height = Math.max(32, Math.round(256 * h / w)); var x = c.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); x.strokeStyle = fg; x.lineWidth = 6; x.strokeRect(3, 3, c.width - 6, c.height - 6);
    x.fillStyle = fg; x.font = 'bold ' + Math.round(c.height * 0.5) + 'px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(teks, c.width / 2, c.height / 2 + 2, c.width - 16);
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), side: THREE.DoubleSide }));
  }
  // ---------- 12 tipe NPC x 10 tema warna ----------
  var TEMA_NPC = [[0xcc2222, 0x881111, 0xffcc44], [0x2255cc, 0x113388, 0xffdd44], [0x22aa44, 0x116622, 0xffee66], [0xddaa22, 0xaa7711, 0xffffff], [0x8833cc, 0x551188, 0xffdd44], [0x22aacc, 0x117788, 0xffffff], [0xee7722, 0xbb4400, 0xffee66], [0x7a5a3a, 0x5a3a1a, 0xddcc88], [0x333344, 0x1a1a22, 0x9944ff], [0xeee8dd, 0xccc8bb, 0xddcc44]];
  var matNpc = {};
  // tema: nomor tetap untuk tipe yang warnanya khas; tanpa tema = acak dari 10
  var NPC_TIPE = { raja: { tema: 0 }, penjaga: { tema: 1 }, guildmaster: { tema: 4 }, pedagang: {}, pandai: { tema: 7 }, penginap: {}, pendeta: { tema: 9 }, sesepuh: { tema: 7 }, anak: {}, warga: {}, petualang: {}, cendekia: {} };
  function tipeDariNama(n) {
    var pola = [[/^Penjaga|^Ksatria/, 'penjaga'], [/^Raja|^Tuan Kastil/, 'raja'], [/^Guild Master/, 'guildmaster'], [/^Pedagang|^Penjual|^Tukang/, 'pedagang'], [/^Pandai Besi/, 'pandai'], [/^Pemilik Penginapan/, 'penginap'], [/^Pendeta/, 'pendeta'], [/^Sesepuh|^Nenek|^Kepala Desa/, 'sesepuh'], [/^Anak/, 'anak'], [/^Warga|Tani$|^Petani|^Peternak|^Penduduk|^Ibu Desa|^Pemuda/, 'warga'], [/^Petualang/, 'petualang'], [/^Cendekiawan/, 'cendekia']];
    for (var i = 0; i < pola.length; i++) if (pola[i][0].test(n)) return pola[i][1];
    return null;
  }
  function hiasNpc(m, tipe, tema) {
    var T = TEMA_NPC[tema], P1 = T[0], P2 = T[1], AK = T[2];
    var EMAS = 0xffcc44, BESI = 0x9999aa, KULIT = 0x6a4a2a, KULIT2 = 0x3a2410, KAYU = 0x8b5a2b, PUTIH = 0xf5f5ff, HITAM = 0x1a1a22, JERAMI = 0xddaa55;
    var B = sendi(m.badan, 0, 0, 0), L = sendi(m.lk, 0, 0, 0), R = sendi(m.rk, 0, 0, 0);
    function k(g, w, h, d, c, x, y, z) { var o = new THREE.Mesh(geoKotak, matNpc[c] || (matNpc[c] = new THREE.MeshLambertMaterial({ color: c }))); o.scale.set(w, h, d); o.position.set(x, y, z); g.add(o); return o; }
    function jubah(c, tepi) { k(B, 0.84, 1.02, 0.49, c, 0, 1.35, 0); k(B, 0.78, 0.55, 0.52, c, 0, 0.62, 0); k(B, 0.8, 0.09, 0.54, tepi, 0, 0.36, 0); }
    function celemek(c) { k(B, 0.6, 1.15, 0.06, c, 0, 1.05, 0.27); k(B, 0.82, 0.08, 0.5, KULIT2, 0, 1.3, 0); }
    function mantel(c, tepi) { k(B, 0.86, 1.3, 0.08, c, 0, 1.15, -0.29); k(B, 0.9, 0.1, 0.1, tepi, 0, 0.52, -0.29); }
    function buku(g, x) { k(g, 0.34, 0.44, 0.12, AK, x, -0.72, 0.22); k(g, 0.27, 0.36, 0.14, PUTIH, x, -0.72, 0.22); }
    if (tipe === 'raja') {
      k(B, 0.78, 0.16, 0.78, EMAS, 0, 2.66, 0); [-0.27, 0, 0.27].forEach(function (x) { k(B, 0.16, 0.26, 0.16, EMAS, x, 2.86, 0.28); k(B, 0.16, 0.26, 0.16, EMAS, x, 2.86, -0.28); }); k(B, 0.14, 0.11, 0.05, AK, 0, 2.66, 0.4);
      jubah(P1, EMAS); mantel(P1, EMAS); k(B, 0.9, 0.16, 0.56, PUTIH, 0, 1.84, 0);
      k(R, 0.09, 1.4, 0.09, EMAS, 0, -0.45, 0.32); k(R, 0.26, 0.26, 0.26, 0x44aaff, 0, 0.36, 0.32);
    } else if (tipe === 'penjaga') {
      k(B, 0.8, 0.34, 0.8, BESI, 0, 2.55, 0); k(B, 0.12, 0.28, 0.4, P1, 0, 2.86, 0); k(B, 0.86, 0.5, 0.52, BESI, 0, 1.55, 0); k(B, 0.24, 0.24, 0.05, EMAS, 0, 1.58, 0.28);
      var p = new THREE.Mesh(geo('tameng', function () { var c = new THREE.CylinderGeometry(0.46, 0.46, 0.1, 14); c.rotateX(Math.PI / 2); return c; }), matNpc[P1] || (matNpc[P1] = new THREE.MeshLambertMaterial({ color: P1 }))); p.position.set(-0.08, -0.55, 0.26); L.add(p); k(L, 0.2, 0.2, 0.08, EMAS, -0.08, -0.55, 0.33);
    } else if (tipe === 'guildmaster') {
      k(B, 0.98, 0.1, 0.98, P1, 0, 2.6, 0); k(B, 0.62, 0.28, 0.62, P1, 0, 2.79, 0); k(B, 0.64, 0.08, 0.64, AK, 0, 2.7, 0); k(B, 0.42, 0.28, 0.42, P1, 0, 3.05, 0); k(B, 0.22, 0.28, 0.22, P1, 0.07, 3.3, 0);
      jubah(P2, AK); k(R, 0.14, 0.5, 0.14, PUTIH, 0, -0.75, 0.25).rotation.x = 1.2; k(R, 0.18, 0.09, 0.18, P1, 0, -0.75, 0.25).rotation.x = 1.2; buku(L, 0);
    } else if (tipe === 'pedagang') {
      k(B, 0.86, 0.18, 0.86, P2, 0, 2.6, 0); k(B, 0.7, 0.08, 0.3, P2, 0, 2.53, 0.5);
      k(B, 0.1, 1.2, 0.5, KULIT2, 0, 1.4, 0).rotation.z = -0.65; k(B, 0.3, 0.46, 0.46, KULIT, -0.52, 0.95, 0.02); k(B, 0.33, 0.12, 0.48, KULIT2, -0.52, 1.2, 0.02);
      k(R, 0.2, 0.2, 0.07, EMAS, 0, -0.92, 0.2);
    } else if (tipe === 'pandai') {
      celemek(KULIT); k(B, 0.1, 0.08, 0.03, HITAM, 0.22, 2.08, 0.36); k(B, 0.13, 0.06, 0.03, HITAM, -0.18, 2.42, 0.36);
      k(R, 0.09, 0.75, 0.09, KAYU, 0, -0.62, 0.3); k(R, 0.42, 0.26, 0.26, 0x4a4a5a, 0, -0.2, 0.3);
    } else if (tipe === 'penginap') {
      celemek(PUTIH); k(B, 0.22, 0.6, 0.52, PUTIH, -0.34, 1.6, 0); k(B, 0.23, 0.08, 0.53, P1, -0.34, 1.42, 0);
      k(R, 0.28, 0.34, 0.28, KAYU, 0, -0.8, 0.24); k(R, 0.3, 0.12, 0.3, PUTIH, 0, -0.58, 0.24); k(R, 0.08, 0.2, 0.08, KAYU, 0.18, -0.8, 0.24);
    } else if (tipe === 'pendeta') {
      jubah(PUTIH, EMAS); k(B, 0.09, 0.42, 0.04, EMAS, 0, 1.45, 0.27); k(B, 0.3, 0.09, 0.04, EMAS, 0, 1.53, 0.27); k(B, 0.62, 0.07, 0.62, EMAS, 0, 2.92, 0); buku(L, 0);
    } else if (tipe === 'sesepuh') {
      jubah(P2, AK); k(B, 0.74, 0.16, 0.74, PUTIH, 0, 2.58, -0.02); k(B, 0.74, 0.62, 0.14, PUTIH, 0, 2.26, -0.36);
      k(B, 0.56, 0.3, 0.14, PUTIH, 0, 1.96, 0.4); k(B, 0.4, 0.34, 0.12, PUTIH, 0, 1.66, 0.34); k(B, 0.22, 0.28, 0.1, PUTIH, 0, 1.38, 0.31);
      k(R, 0.1, 1.9, 0.1, KAYU, 0, -0.45, 0.32); k(R, 0.24, 0.24, 0.24, AK, 0, 0.6, 0.32);
    } else if (tipe === 'anak') {
      k(B, 0.46, 0.46, 0.2, AK, 0, 1.45, -0.34); k(R, 0.07, 0.5, 0.07, KAYU, 0, -0.75, 0.28); k(R, 0.34, 0.09, 0.09, P1, 0, -0.5, 0.28); k(R, 0.09, 0.34, 0.09, AK, 0, -0.5, 0.28);
    } else if (tipe === 'warga') {
      k(B, 1.18, 0.09, 1.18, JERAMI, 0, 2.58, 0); k(B, 0.68, 0.3, 0.68, JERAMI, 0, 2.76, 0); k(B, 0.7, 0.08, 0.7, P1, 0, 2.66, 0);
      k(R, 0.08, 1.6, 0.08, KAYU, 0, -0.5, 0.32); k(R, 0.4, 0.08, 0.08, BESI, 0, 0.3, 0.32); [-0.17, 0, 0.17].forEach(function (x) { k(R, 0.07, 0.34, 0.07, BESI, x, 0.5, 0.32); });
    } else if (tipe === 'petualang') {
      mantel(P2, AK); k(B, 0.56, 0.66, 0.3, KULIT, 0, 1.42, -0.46); k(B, 0.6, 0.14, 0.32, KULIT2, 0, 1.76, -0.46); k(B, 0.84, 0.12, 0.49, KULIT2, 0, 0.98, 0);
      var sw = sendi(B, -0.48, 0.95, 0); sw.rotation.x = 0.55; k(sw, 0.09, 0.82, 0.05, BESI, 0, -0.35, 0); k(sw, 0.28, 0.07, 0.1, EMAS, 0, 0.08, 0); k(sw, 0.09, 0.26, 0.08, KULIT2, 0, 0.24, 0);
      gabungStatis(sw);
    } else if (tipe === 'cendekia') {
      jubah(P2, AK); [-0.17, 0.17].forEach(function (x) { k(B, 0.24, 0.04, 0.03, HITAM, x, 2.35, 0.39); k(B, 0.24, 0.04, 0.03, HITAM, x, 2.15, 0.39); k(B, 0.04, 0.24, 0.03, HITAM, x - 0.1, 2.25, 0.39); k(B, 0.04, 0.24, 0.03, HITAM, x + 0.1, 2.25, 0.39); }); k(B, 0.12, 0.04, 0.03, HITAM, 0, 2.27, 0.39);
      buku(L, 0); k(B, 0.16, 0.8, 0.16, JERAMI, 0.2, 1.5, -0.36).rotation.z = 0.5;
      k(R, 0.04, 0.4, 0.04, KAYU, 0, -0.72, 0.24); k(R, 0.1, 0.28, 0.05, PUTIH, 0, -0.45, 0.24);
    }
    gabungStatis(B); gabungStatis(L); gabungStatis(R);
  }
  function tambahWarga(o) {
    var tipe = o.tipe || tipeDariNama(o.nama || ''), tema = tipe ? NPC_TIPE[tipe].tema : null;
    if (tipe && tema == null) tema = Math.floor(Math.random() * TEMA_NPC.length);
    if (tipe === 'anak') o.ukuran = 0.72;
    var m = buatManusia(tipe ? TEMA_NPC[tema][0] : warnaHex(o.baju || '#8d99ae'), warnaHex(o.kulit || '#f1c27d'), tipe ? TEMA_NPC[tema][1] : warnaHex(o.celana || '#4b5563'), o.senjata ? warnaHex(o.senjata) : null, o.ukuran || 1, false);
    if (tipe === 'sesepuh') { /* rambut putih dipasang hiasNpc */ }
    else if (o.topi && !tipe) bagian(m.badan, 0.82, 0.3, 0.82, warnaHex(o.topi), 0, 2.58, 0); else rambut(m, [0x3b2a1a, 0x1f2937, 0x92400e, 0xd4a574, 0x6b2f1a][Math.floor(Math.random() * 5)], null);
    if (o.senjata) pasangSenjata(m, o.peran === 'latih' || o.peran === 'jaga' || o.peran === 'patroli' ? (o.peran === 'latih' ? 'pedang' : 'tombak') : 'pedang', warnaHex(o.senjata));
    if (tipe) hiasNpc(m, tipe, tema);
    (o.induk || kota).add(m.akar);
    var w = { k: o.k || null, y: o.y || 0, m: m, nama: o.nama, x: o.x, z: o.z, ang: o.ang || 0, peran: o.peran || 'diam', dialog: o.dialog || null, gel: o.gel || null, aksi: o.aksi || null, di: 0, t: Math.random() * 6, tunggu: Math.random() * 2, tj: null, zona: o.zona || null, rute: o.rute || null, ri: o.ri || 0, kec: o.kec || 1.8, pusat: o.pusat || null, rad: o.rad || 5, sudut: Math.random() * 6.28, hadapPemain: o.hadapPemain !== false, tinggi: 2.8 * (o.ukuran || 1), gelT: 2 + Math.random() * 4, gelSisa: 0, gelEl: null, ayun: 0 };
    w.rx = w.x; w.rz = w.z; w.ang0 = w.ang; w.berani = !!o.senjata; w.cek = Math.random() * 0.25; w.waspada = 0; w.alarm = 0; w.tusuk = 0; w.tmr = 0; w.jedaNgobrol = 4 + Math.random() * 6; w.skalaY = m.akar.scale.y;
    m.akar.position.set(w.x, w.y, w.z); m.akar.rotation.y = w.ang; warga.push(w); return w;
  }
  // menggabungkan semua kotak statis kota per bahan supaya ringan di HP (puluhan benda jadi segelintir)
  function gabungStatis(grup) {
    var peta = {}, hapus = [], k;
    grup.children.forEach(function (c) {
      if (!c.isMesh || c.isInstancedMesh || c.material.map || !c.geometry) return;
      var gm = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone(); c.updateMatrix(); gm.applyMatrix4(c.matrix);
      (peta[c.material.uuid] = peta[c.material.uuid] || { mat: c.material, list: [] }).list.push(gm); hapus.push(c);
    });
    hapus.forEach(function (c) { grup.remove(c); });
    for (k in peta) {
      var L = peta[k].list, total = 0, i, o = 0; L.forEach(function (gm) { total += gm.attributes.position.count; });
      var pos = new Float32Array(total * 3), nor = new Float32Array(total * 3);
      L.forEach(function (gm) { pos.set(gm.attributes.position.array, o * 3); nor.set(gm.attributes.normal.array, o * 3); o += gm.attributes.position.count; gm.dispose(); });
      var gb = new THREE.BufferGeometry(); gb.setAttribute('position', new THREE.BufferAttribute(pos, 3)); gb.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      grup.add(new THREE.Mesh(gb, peta[k].mat));
    }
  }
  function bangunKota() {
    if (kota) dunia.remove(kota);
    warga.forEach(function (w) { if (w.gelEl) w.gelEl.remove(); }); warga = []; PENGHALANG = []; kota = new THREE.Group(); dunia.add(kota);
    if (!cssKota) { cssKota = true; var st = document.createElement('style'); st.textContent = '.gelembung{position:absolute;left:0;top:0;max-width:150px;padding:4px 8px;border-radius:10px;background:rgba(255,255,255,.92);color:#111;font-size:12px;font-weight:600;text-align:center;box-shadow:0 1px 4px rgba(0,0,0,.4)}'; document.head.appendChild(st); }
    var g = kota, K = function (w, h, d, wr, x, y, z, basic) { var m = new THREE.Mesh(geoKotak, bahan(wr, basic)); m.scale.set(w, h, d); m.position.set(x, y, z); g.add(m); return m; };
    var S = function (rA, rB, h, wr, x, y, z, basic, seg) { var m = new THREE.Mesh(geo('sil' + rA + '_' + rB + '_' + h + '_' + (seg || 14), function () { return new THREE.CylinderGeometry(rA, rB, h, seg || 14); }), bahan(wr, basic)); m.position.set(x, y, z); g.add(m); return m; };
    var atap = function (x, y, z, w, d, h, wr) { var m = new THREE.Mesh(geo('atap', function () { var c = new THREE.ConeGeometry(0.7071, 1, 4); c.rotateY(Math.PI / 4); return c; }), bahan(wr)); m.scale.set(w, h, d); m.position.set(x, y, z); g.add(m); return m; };
    var DINDING = 0xb8b2a6, GENTENG = 0xb5532f, KAYU = 0x8b5a2b;
    // tembok, gerbang, menara sudut
    K(54, 5, 2, DINDING, 0, 2.5, -26); K(22.5, 5, 2, DINDING, -15.75, 2.5, 26); K(22.5, 5, 2, DINDING, 15.75, 2.5, 26); K(2, 5, 54, DINDING, -26, 2.5, 0); K(2, 5, 54, DINDING, 26, 2.5, 0);
    rect(-27, 27, -27, -25); rect(-27, -4.5, 25, 27); rect(4.5, 27, 25, 27); rect(-27, -25, -27, 27); rect(25, 27, -27, 27);
    var gigi = new THREE.InstancedMesh(geoKotak, bahan(0xa8a296), 80), mt = new THREE.Matrix4(), ng = 0, i, v;
    gigi.frustumCulled = false;
    for (i = -25; i <= 25; i += 3) {
      [[i, -26], [-26, i]].forEach(function (p) { mt.makeScale(1.4, 1, 1.4); mt.setPosition(p[0], 5.5, p[1]); gigi.setMatrixAt(ng++, mt); });
      [[i, 26]].forEach(function (p) { if (Math.abs(p[0]) > 6) { mt.makeScale(1.4, 1, 1.4); mt.setPosition(p[0], 5.5, p[1]); gigi.setMatrixAt(ng++, mt); } });
      mt.makeScale(1.4, 1, 1.4); mt.setPosition(26, 5.5, i); gigi.setMatrixAt(ng++, mt);
    }
    gigi.count = ng; g.add(gigi);
    for (v = -1; v <= 1; v += 2) { K(2, 8, 2.4, 0xa8a296, 4.5 * v, 4, 26); rect(v > 0 ? 3.5 : -5.5, v > 0 ? 5.5 : -3.5, 24.8, 27.2); }
    K(11, 1.4, 2.4, 0xa8a296, 0, 7.4, 26);
    var pg = papanTeks(namaKota.toUpperCase(), 8, 1.2, '#3b2a1a', '#ffd166'); pg.position.set(0, 5.4, 24.7); pg.rotation.y = Math.PI; g.add(pg);
    var pg2 = papanTeks(namaKota.toUpperCase(), 8, 1.2, '#3b2a1a', '#ffd166'); pg2.position.set(0, 5.4, 27.3); g.add(pg2);
    [[-26, -26], [26, -26], [-26, 26], [26, 26]].forEach(function (p) { S(3, 3.2, 9, DINDING, p[0], 4.5, p[1], false, 12); atap(p[0], 11, p[1], 7.6, 7.6, 4, 0xb91c1c); rectPusat(p[0], p[1], 6, 6); });
    // istana
    K(20, 8, 9, 0xd6d0c4, 0, 4, -19.5); K(8, 7, 6, 0xcfc8ba, 0, 11.5, -20); atap(0, 17.5, -20, 9, 7, 5, 0x3b5bdb); rect(-10, 10, -24, -15);
    [[-10, -15.5], [10, -15.5], [-10, -23.5], [10, -23.5]].forEach(function (p) { S(1.6, 1.7, 11, 0xd6d0c4, p[0], 5.5, p[1], false, 12); atap(p[0], 12.5, p[1], 3.8, 3.8, 3.2, 0x3b5bdb); rectPusat(p[0], p[1], 3.2, 3.2); });
    K(3.2, 4.2, 0.3, 0x4a2f1b, 0, 2.1, -14.9); K(1.2, 4, 0.1, 0xdc2626, -6, 5, -14.95); K(1.2, 4, 0.1, 0xdc2626, 6, 5, -14.95); K(0.15, 4, 0.15, 0x555555, 0, 21.5, -20); K(2.2, 1.3, 0.1, 0xdc2626, 1.1, 22.2, -20);
    K(5, 0.3, 2, 0xa8a296, 0, 0.15, -13.8);
    // alun-alun: air mancur
    S(2.6, 2.8, 0.9, 0x9a948a, 0, 0.45, 0); S(2.1, 2.1, 0.12, 0x4fc3f7, 0, 0.9, 0, true); S(0.35, 0.35, 2.4, 0xb8b2a6, 0, 1.7, 0, false, 8); S(0.9, 0.9, 0.2, 0x4fc3f7, 0, 2.9, 0, true, 10); rectPusat(0, 0, 5.4, 5.4);
    // guild petualang
    K(10, 6, 8, 0xc9a66b, -17, 3, -4); atap(-17, 7.5, -4, 11.4, 9.2, 3.2, 0x6b3a1e); rect(-22, -12, -8, 0);
    K(0.2, 3.2, 2.4, 0x5a3a1a, -11.9, 1.6, -4);
    var pgl = papanTeks('⚔ GUILD PETUALANG', 6.4, 1.2, '#1f2937', '#fbbf24'); pgl.position.set(-11.85, 4.7, -4); pgl.rotation.y = Math.PI / 2; g.add(pgl);
    var pt = dgPortal(g, -11.6, -4, 0x38bdf8, '🚪 Masuk Guild', 'guild-masuk'); g.children.slice(-3).forEach(function (o) { if (!o.isSprite) { o.rotation.y = Math.PI / 2; o.scale.setScalar(0.75); o.position.y = 1.75; } else { o.scale.set(5, 0.95, 1); o.position.set(-11.2, 3.7, -4); } });
    pintuGuild = { x: -11, z: -4, nama: pt.nama, aksi: 'guild-masuk' };
    // halaman latihan
    dummy = new THREE.Group(); dummy.position.set(-18, 0, 9); g.add(dummy);
    var dm = function (w, h, d, wr, x, y, z) { var m = new THREE.Mesh(geoKotak, bahan(wr)); m.scale.set(w, h, d); m.position.set(x, y, z); dummy.add(m); };
    dm(0.25, 1.8, 0.25, KAYU, 0, 0.9, 0); dm(1.0, 1.3, 0.6, 0xd9c28f, 0, 1.9, 0); dm(1.5, 0.2, 0.2, KAYU, 0, 1.6, 0); rectPusat(-18, 9, 1.1, 1.1);
    // pasar
    [-9, -3, 3, 9].forEach(function (z, idx) {
      var wr = [0xdc2626, 0x2563eb, 0x16a34a, 0xf59e0b][idx];
      K(1.6, 1, 4, KAYU, 14, 0.5, z); K(0.15, 3.2, 0.15, 0x5b3a1e, 13.1, 1.6, z - 1.9); K(0.15, 3.2, 0.15, 0x5b3a1e, 13.1, 1.6, z + 1.9); K(0.15, 3.2, 0.15, 0x5b3a1e, 15.3, 1.6, z - 1.9); K(0.15, 3.2, 0.15, 0x5b3a1e, 15.3, 1.6, z + 1.9);
      K(2.9, 0.18, 4.6, wr, 14.2, 3.3, z); K(0.7, 0.5, 0.7, [0xef4444, 0x9ca3af, 0x60a5fa, 0xfcd34d][idx], 13.8, 1.25, z - 1); K(0.7, 0.5, 0.7, [0xf97316, 0x6b7280, 0x34d399, 0xd97706][idx], 13.8, 1.25, z + 1);
      rectPusat(14, z, 1.8, 4);
    });
    [[11.5, -12], [11.2, 13], [-6, 13], [22.5, 6]].forEach(function (p) { K(1, 1, 1, KAYU, p[0], 0.5, p[1]); rectPusat(p[0], p[1], 1, 1); });
    // rumah dan penginapan
    var rumah = function (x, z, w, d, h, wb, pintu, papan) {
      K(w, h, d, wb, x, h / 2, z); atap(x, h + 1.4, z, w * 1.2, d * 1.2, 2.8, GENTENG); rectPusat(x, z, w, d);
      var px = pintu === 'timur' ? x + w / 2 : pintu === 'barat' ? x - w / 2 : x, pz = pintu === 'selatan' ? z + d / 2 : pintu === 'utara' ? z - d / 2 : z, sx = pintu === 'timur' || pintu === 'barat', arah = pintu === 'timur' || pintu === 'selatan' ? 1 : -1;
      K(sx ? 0.2 : 1.6, 2.6, sx ? 1.6 : 0.2, 0x5a3a1a, px + (sx ? 0.05 * arah : 0), 1.3, pz + (sx ? 0 : 0.05 * arah));
      K(sx ? 0.2 : 1.0, 1.0, sx ? 1.0 : 0.2, 0xfde68a, px + (sx ? 0.05 * arah : 0) + (sx ? 0 : 2), 2.4, pz + (sx ? 2 : 0.05 * arah), true);
      if (papan) { var pt = papanTeks(papan, 5, 1, '#3b2a1a', '#fde68a'); pt.position.set(px + (sx ? 0.15 * arah : 0), h - 0.4, pz + (sx ? 0 : 0.15 * arah)); if (sx) pt.rotation.y = arah * Math.PI / 2; else if (arah < 0) pt.rotation.y = Math.PI; g.add(pt); }
    };
    rumah(-19, -19, 6, 6, 4.5, 0xe7d3a8, 'selatan'); rumah(19, -19, 6, 6, 4.5, 0xdcc9a0, 'selatan'); rumah(-17, 19, 7, 6, 4.5, 0xe8d6b0, 'timur'); rumah(17, 18, 9, 7, 5.5, 0xd8c196, 'barat', 'PENGINAPAN');
    // lampu jalan
    [[-3.8, 8], [3.8, 8], [-3.8, 15], [3.8, 15], [-3.8, 21], [3.8, 21], [-7, -8], [7, -8]].forEach(function (p) { K(0.15, 3, 0.15, 0x444444, p[0], 1.5, p[1]); K(0.45, 0.45, 0.45, 0xfde047, p[0], 3.2, p[1], true); });
    // ladang di luar gerbang selatan
    [-9, 9].forEach(function (lx) { K(7, 0.1, 6, 0x7a5230, lx, 0.05, 34); for (var bx = -2.5; bx <= 2.5; bx += 1.25) for (var bz = -2; bz <= 2; bz += 1) K(0.3, 0.55, 0.3, (bx + bz) % 2 ? 0x4ade80 : 0x22c55e, lx + bx, 0.35, 34 + bz); });
    gabungStatis(g);
    // warga: tiap orang punya kegiatan sendiri
    var R = function (a) { return a[Math.floor(Math.random() * a.length)]; };
    var BAJU = ['#ef4444', '#3b82f6', '#22c55e', '#a855f7', '#f59e0b', '#14b8a6'];
    var arah = function (dx, dz) { return Math.atan2(dx, dz); };
    tambahWarga({ nama: 'Penjaga Gerbang', x: -3, z: 23.5, ang: arah(0, 1), baju: '#475569', topi: '#9ca3af', senjata: '#d1d5db', celana: '#334155', peran: 'jaga', dialog: ['Selamat datang di ' + namaKota + ', petualang!', 'Di luar tembok monster makin ganas. Hati-hati.', 'Di dalam kota kamu aman. Monster tidak bisa masuk.'] });
    tambahWarga({ nama: 'Penjaga Gerbang', x: 3, z: 23.5, ang: arah(0, 1), baju: '#475569', topi: '#9ca3af', senjata: '#d1d5db', celana: '#334155', peran: 'jaga', dialog: ['Sudah mampir ke Guild Petualang?', 'Guild ada di sisi barat. Tekan 💬 di portal pintunya.'] });
    tambahWarga({ nama: 'Ksatria Kerajaan', x: -2.6, z: -12.4, ang: arah(0, 1), baju: '#eab308', topi: '#facc15', senjata: '#f8fafc', celana: '#92400e', peran: 'jaga', dialog: ['Yang Mulia Raja sedang bersidang di dalam istana.', 'Hanya pahlawan bertingkat tinggi yang boleh menghadap.'] });
    tambahWarga({ nama: 'Ksatria Kerajaan', x: 2.6, z: -12.4, ang: arah(0, 1), baju: '#eab308', topi: '#facc15', senjata: '#f8fafc', celana: '#92400e', peran: 'jaga', dialog: ['Kerajaan ini dilindungi para petualang seperti kamu.'] });
    tambahWarga({ nama: 'Penjaga Patroli', x: 23.5, z: 5, baju: '#475569', topi: '#9ca3af', senjata: '#d1d5db', celana: '#334155', peran: 'patroli', rute: [[-23.5, 23], [23.5, 23], [23.5, -12], [-23.5, -12]], ri: 2, kec: 2.2, dialog: ['Aku berpatroli menjaga tembok.', 'Ada yang mencurigakan? Lapor padaku.'] });
    tambahWarga({ nama: 'Petualang', x: -7.8, z: -2.2, ang: arah(-1, -0.6), baju: '#16a34a', senjata: '#cbd5e1', peran: 'diam', hadapPemain: false, dialog: ['Misi hari ini... slime lagi? Hmm.', 'Hadiahnya lumayan kalau berhasil menumbangkan bos.'] });
    tambahWarga({ nama: 'Petualang Pelatih', x: -16.4, z: 9.2, ang: arah(-1, 0), baju: '#2563eb', senjata: '#e5e7eb', peran: 'latih', hadapPemain: false, dialog: ['Hyaa! Tebasanku harus sempurna!', 'Latihan dulu sebelum keluar kota.'] });
    tambahWarga({ nama: 'Petualang Pemula', x: -19.6, z: 9.2, ang: arah(1, 0), baju: '#f97316', senjata: '#e5e7eb', peran: 'latih', hadapPemain: false, dialog: ['Boneka ini tidak pernah mengeluh, haha.'] });
    tambahWarga({ nama: 'Petualang Veteran', x: -8, z: 8, baju: '#7c3aed', topi: '#4c1d95', senjata: '#f1f5f9', peran: 'jalan', zona: { x0: -10, x1: 10, z0: 3, z1: 21 }, dialog: ['Aku baru pulang dari hutan. Hampir mati dikejar goblin!', 'Tips: lompat lalu serang. Tebasan jatuhnya sakit sekali.'] });
    ['Pedagang Apel', 'Pandai Besi', 'Penjual Ramuan', 'Tukang Roti'].slice(0, 4).forEach(function (n, idx) {
      var z = [-9, -3, 3, 9][idx];
      tambahWarga({ nama: n, x: 16.3, z: z, ang: arah(-1, 0), baju: R(BAJU), peran: 'jualan', hadapPemain: false, aksi: (idx === 1 || idx === 2) ? 'toko' : null,
        gel: [['🍎 Apel segar! Manis sekali!', 'Apel, apel! Murah meriah!'], ['🗡 Skin pedang, zirah, helm!', 'Senjata tajam untuk petualang! Tekan 💬'], ['🧪 Ramuan, jimat, sepatu! Tekan 💬', 'Ramuan murah, nyawa terjamin!'], ['🍞 Roti hangat dari oven!', 'Roti! Roti! Masih panas!']][idx],
        dialog: [['Mau apel? Eh, bayar dulu ya.', 'Apelku paling manis di seluruh kerajaan!'], ['Senjataku ditempa dengan api naga.', 'Kalau sudah kuat, pilih senjata di layar judul!'], ['Satu tetes ramuan, luka sembuh seketika.', 'Pendeta di alun-alun juga bisa menyembuhkanmu gratis.'], ['Roti buatanku dipesan sampai ke istana.', 'Ambil satu, kamu terlihat lapar.']][idx] });
    });
    tambahWarga({ nama: 'Pendeta', x: 4.2, z: 3.4, ang: arah(-1, -0.4), baju: '#f8fafc', kulit: '#f5d0a9', celana: '#e2e8f0', peran: 'diam', aksi: 'heal' });
    tambahWarga({ nama: 'Warga', x: -6, z: 10, baju: R(BAJU), peran: 'jalan', zona: { x0: -9, x1: 10, z0: -9, z1: 12 }, dialog: ['Cuaca hari ini bagus ya.', 'Katanya di balik hutan ada naga api...'], gel: ['Hari yang cerah~', 'Mau belanja dulu ah.'] });
    tambahWarga({ nama: 'Warga', x: 8, z: -6, baju: R(BAJU), peran: 'jalan', zona: { x0: -9, x1: 10, z0: -9, z1: 12 }, dialog: ['Kota ini aman berkat para penjaga.'], gel: ['Permisi, permisi...', 'Ramai sekali hari ini.'] });
    tambahWarga({ nama: 'Anak Kecil', x: 5.5, z: 0, baju: R(BAJU), ukuran: 0.65, peran: 'lari', pusat: [0, 0], rad: 5.6, kec: 0.55, hadapPemain: false, dialog: ['Kejar aku! Hihi!', 'Aku mau jadi petualang kalau sudah besar!'], gel: ['Hihi!', 'Kejar aku!'] });
    [['Pak Tani', -9, '#a16207', ['Ladang di luar tembok subur, tapi rawan monster.', 'Kalau ada monster, aku lari ke gerbang!']], ['Bu Tani', 9, '#be185d', ['Sayurnya hampir siap panen.', 'Jagalah kami, petualang.']]].forEach(function (t) {
      tambahWarga({ nama: t[0], x: t[1], z: 33, baju: t[2], topi: '#d9a441', peran: 'tani', zona: { x0: t[1] - 3, x1: t[1] + 3, z0: 32, z1: 36 }, kec: 1.4, dialog: t[3] });
    });
    tambahWarga({ nama: 'Raja', x: 0, z: -12.2, ang: arah(0, 1), peran: 'diam', dialog: ['Selamat datang di kerajaanku, petualang.', 'Monster mengancam rakyatku. Bicaralah dengan Tetua, lalu kalahkan mereka.'] });
    tambahWarga({ nama: 'Pemilik Penginapan', x: 11.4, z: 19.6, ang: arah(-1, 0), peran: 'diam', aksi: 'inap' });
    tambahWarga({ nama: 'Sesepuh Desa', x: -8.5, z: 15, ang: arah(1, 0), peran: 'diam', dialog: ['Dulu kakekku melihat naga api di balik hutan...', 'Ramalan menyebut seorang petualang akan menyelamatkan kota ini.'] });
    tambahWarga({ nama: 'Cendekiawan', x: 8, z: 9, ang: arah(-1, 0), peran: 'diam', dialog: ['Aku sedang meneliti sejarah para bos monster.', 'Catatan kuno bilang tiap monster punya cara bergerak sendiri.'] });
    // objek yang bisa diajak bicara selain warga: dialog dinamis ditangani bicara()
  }

  // ---------- model karakter ----------
  function bagian(grup, w, h, d, warnaBagian, x, y, z) {
    var m = new THREE.Mesh(geoKotak, new THREE.MeshLambertMaterial({ color: warnaBagian })); m.scale.set(w, h, d); m.position.set(x, y, z); grup.add(m); return m;
  }
  function sendi(grup, x, y, z) { var s = new THREE.Group(); s.position.set(x, y, z); grup.add(s); return s; }
  function bayangan(ukuran) {
    var b = new THREE.Mesh(new THREE.CircleGeometry(0.7 * ukuran, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28 }));
    b.rotation.x = -Math.PI / 2; b.position.y = 0.04; return b;
  }
  function buatManusia(wBaju, wKulit, wCelana, senjata, ukuran, tanduk) {
    var g = new THREE.Group(), body = new THREE.Group(); g.add(body);
    var torso = bagian(body, 0.8, 1.0, 0.45, wBaju, 0, 1.35, 0);
    var kepala = bagian(body, 0.7, 0.7, 0.7, wKulit, 0, 2.2, 0);
    bagian(body, 0.12, 0.12, 0.05, 0x111111, -0.17, 2.25, 0.36); bagian(body, 0.12, 0.12, 0.05, 0x111111, 0.17, 2.25, 0.36);
    if (tanduk) { bagian(body, 0.15, 0.4, 0.15, 0xfff1c1, -0.25, 2.7, 0).rotation.z = 0.3; bagian(body, 0.15, 0.4, 0.15, 0xfff1c1, 0.25, 2.7, 0).rotation.z = -0.3; }
    var lk = sendi(body, -0.55, 1.8, 0), rk = sendi(body, 0.55, 1.8, 0);
    bagian(lk, 0.28, 0.9, 0.28, wKulit, 0, -0.4, 0); bagian(rk, 0.28, 0.9, 0.28, wKulit, 0, -0.4, 0);
    var kk = sendi(body, -0.2, 0.9, 0), kn = sendi(body, 0.2, 0.9, 0);
    bagian(kk, 0.33, 0.9, 0.33, wCelana, 0, -0.45, 0); bagian(kn, 0.33, 0.9, 0.33, wCelana, 0, -0.45, 0);
    var sj = null; if (senjata) { sj = bagian(rk, 0.1, 1.3, 0.1, senjata, 0, -0.9, 0.35); sj.rotation.x = 1.2; }
    g.scale.setScalar(ukuran); var bay = bayangan(ukuran * 1.2); var luar = new THREE.Group(); luar.add(g); luar.add(bay);
    return { akar: luar, badan: body, kepala: kepala, lk: lk, rk: rk, kk: kk, kn: kn, sj: sj, torso: torso, tinggi: 2.7 * ukuran, bahan: [] };
  }
  function buatSlime(wr, ukuran) {
    var g = new THREE.Mesh(new THREE.SphereGeometry(0.9, 14, 10), new THREE.MeshLambertMaterial({ color: wr, transparent: true, opacity: 0.9 }));
    g.position.y = 0.8; g.scale.set(1, 0.8, 1);
    var mt = new THREE.Group(); mt.add(g);
    var m1 = bagian(mt, 0.14, 0.14, 0.05, 0x111111, -0.3, 1.0, 0.82), m2 = bagian(mt, 0.14, 0.14, 0.05, 0x111111, 0.3, 1.0, 0.82);
    mt.scale.setScalar(ukuran); var luar = new THREE.Group(); luar.add(mt); luar.add(bayangan(ukuran * 1.3));
    return { akar: luar, badan: mt, kepala: g, lk: null, rk: null, kk: null, kn: null, tinggi: 1.9 * ukuran, slime: true, bahan: [] };
  }
  // ---------- bentuk monster: tiap jenis punya rangka dan gerakan sendiri ----------
  function warnaMod(hex, f) { var c = new THREE.Color(hex); c.r = Math.min(1, c.r * f); c.g = Math.min(1, c.g * f); c.b = Math.min(1, c.b * f); return c.getHex(); }
  var geoBola = null;
  function bola(grup, r, wr, x, y, z, sx, sy, sz) {
    geoBola = geoBola || new THREE.SphereGeometry(1, 10, 8);
    var m = new THREE.Mesh(geoBola, new THREE.MeshLambertMaterial({ color: wr })); m.scale.set(r * (sx || 1), r * (sy || 1), r * (sz || 1)); m.position.set(x, y, z); grup.add(m); return m;
  }
  function bungkus(g, body, uk, ek) {
    g.scale.setScalar(uk); var luar = new THREE.Group(); luar.add(g); luar.add(bayangan(uk * (ek.bay || 1.2)));
    var o = { akar: luar, badan: body, kepala: null, lk: null, rk: null, kk: null, kn: null, sj: null, bahan: [], hover: 0 }, k;
    for (k in ek) o[k] = ek[k];
    o.tinggi = (ek.tinggi || 2) * uk + o.hover; return o;
  }
  function buatSerigala(wr, uk) {
    var g = new THREE.Group(), b = new THREE.Group(), gl = warnaMod(wr, 0.55), tr = warnaMod(wr, 1.35); g.add(b);
    bagian(b, 0.7, 0.62, 1.5, wr, 0, 1.0, 0); bagian(b, 0.5, 0.3, 1.1, tr, 0, 0.78, 0.05);
    var kp = sendi(b, 0, 1.3, 0.8);
    bagian(kp, 0.58, 0.52, 0.55, wr, 0, 0, 0.1); bagian(kp, 0.3, 0.24, 0.42, tr, 0, -0.1, 0.5); bagian(kp, 0.12, 0.1, 0.1, 0x111111, 0, -0.02, 0.72);
    bagian(kp, 0.1, 0.1, 0.06, 0xff3b3b, -0.17, 0.1, 0.38); bagian(kp, 0.1, 0.1, 0.06, 0xff3b3b, 0.17, 0.1, 0.38);
    bagian(kp, 0.14, 0.28, 0.12, gl, -0.2, 0.4, 0); bagian(kp, 0.14, 0.28, 0.12, gl, 0.2, 0.4, 0);
    var ek = sendi(b, 0, 1.2, -0.75); bagian(ek, 0.16, 0.16, 0.75, gl, 0, 0.12, -0.32).rotation.x = 0.5;
    var kaki = []; [[-0.24, 0.5], [0.24, 0.5], [-0.24, -0.5], [0.24, -0.5]].forEach(function (p) { var s = sendi(b, p[0], 0.72, p[1]); bagian(s, 0.2, 0.72, 0.2, gl, 0, -0.36, 0); kaki.push(s); });
    return bungkus(g, b, uk, { kepala: kp, kaki: kaki, ekor: [ek], tinggi: 1.9, topY: 1.9, bay: 1.5 });
  }
  function buatKelelawar(wr, uk) {
    var g = new THREE.Group(), b = new THREE.Group(), gl = warnaMod(wr, 0.5); g.add(b);
    bagian(b, 0.55, 0.65, 0.45, wr, 0, 0, 0); var kp = bagian(b, 0.45, 0.4, 0.4, wr, 0, 0.5, 0.05);
    bagian(b, 0.12, 0.3, 0.1, gl, -0.15, 0.82, 0); bagian(b, 0.12, 0.3, 0.1, gl, 0.15, 0.82, 0);
    bagian(b, 0.09, 0.09, 0.05, 0xffee58, -0.11, 0.54, 0.27); bagian(b, 0.09, 0.09, 0.05, 0xffee58, 0.11, 0.54, 0.27);
    bagian(b, 0.06, 0.1, 0.04, 0xffffff, -0.07, 0.36, 0.25); bagian(b, 0.06, 0.1, 0.04, 0xffffff, 0.07, 0.36, 0.25);
    var sl = sendi(b, -0.28, 0.15, 0), sr = sendi(b, 0.28, 0.15, 0);
    [[sl, -1], [sr, 1]].forEach(function (a) { bagian(a[0], 0.9, 0.06, 0.55, gl, a[1] * 0.45, 0, 0); bagian(a[0], 0.8, 0.05, 0.4, wr, a[1] * 1.3, -0.03, 0.05); });
    return bungkus(g, b, uk, { kepala: kp, sayap: [sl, sr], hover: 1.5 * uk, tinggi: 1.1, topY: 1.0, bay: 1.1 });
  }
  function buatLaba(wr, uk) {
    var g = new THREE.Group(), b = new THREE.Group(), gl = warnaMod(wr, 0.6); g.add(b);
    bola(b, 0.62, wr, 0, 0.85, -0.5, 1, 0.9, 1.15); bola(b, 0.4, gl, 0, 0.85, 0.2); bagian(b, 0.18, 0.05, 0.3, 0xdc2626, 0, 1.43, -0.5);
    [-0.16, 0.16].forEach(function (x) { bagian(b, 0.1, 0.1, 0.05, 0xff3b3b, x, 0.98, 0.56); bagian(b, 0.06, 0.06, 0.05, 0xff3b3b, x * 1.7, 0.9, 0.54); });
    bagian(b, 0.08, 0.25, 0.08, 0xe5e7eb, -0.1, 0.62, 0.55).rotation.x = -0.4; bagian(b, 0.08, 0.25, 0.08, 0xe5e7eb, 0.1, 0.62, 0.55).rotation.x = -0.4;
    var kaki = [], i, s;
    for (i = 0; i < 4; i++) for (s = -1; s <= 1; s += 2) {
      var pv = sendi(b, s * 0.3, 0.85, 0.3 - i * 0.28), dasar = s * (i - 1.5) * 0.35; pv.rotation.y = dasar;
      bagian(pv, 0.75, 0.09, 0.09, gl, s * 0.37, 0.12, 0).rotation.z = s * 0.35; bagian(pv, 0.09, 0.9, 0.09, gl, s * 0.78, -0.3, 0);
      kaki.push({ p: pv, base: dasar, fase: ((i + (s > 0 ? 0 : 1)) % 2) * Math.PI });
    }
    return bungkus(g, b, uk, { kaki: kaki, tinggi: 1.6, topY: 1.6, bay: 1.5 });
  }
  function buatGolem(wr, uk) {
    var g = new THREE.Group(), b = new THREE.Group(), gl = warnaMod(wr, 0.7), tr = warnaMod(wr, 1.25); g.add(b);
    bagian(b, 1.25, 1.3, 0.85, wr, 0, 1.9, 0); bagian(b, 1.0, 0.5, 0.7, gl, 0, 1.0, 0);
    var kp = bagian(b, 0.7, 0.62, 0.65, tr, 0, 2.85, 0.05);
    bagian(b, 0.14, 0.1, 0.06, 0xffd166, -0.18, 2.9, 0.4); bagian(b, 0.14, 0.1, 0.06, 0xffd166, 0.18, 2.9, 0.4); bagian(b, 0.5, 0.1, 0.06, gl, 0, 2.65, 0.4);
    bagian(b, 0.6, 0.3, 0.7, tr, -0.95, 2.45, 0); bagian(b, 0.6, 0.3, 0.7, tr, 0.95, 2.45, 0);
    bagian(b, 0.5, 0.14, 0.4, 0x4d7c0f, -0.95, 2.67, 0.05); bagian(b, 0.3, 0.12, 0.3, 0x4d7c0f, 0.9, 2.65, -0.1);
    var lk = sendi(b, -1.0, 2.2, 0), rk = sendi(b, 1.0, 2.2, 0);
    [lk, rk].forEach(function (a) { bagian(a, 0.5, 1.3, 0.5, wr, 0, -0.65, 0); bagian(a, 0.7, 0.55, 0.7, tr, 0, -1.4, 0); });
    var kk = sendi(b, -0.4, 1.0, 0), kn = sendi(b, 0.4, 1.0, 0); bagian(kk, 0.55, 1.0, 0.6, gl, 0, -0.5, 0); bagian(kn, 0.55, 1.0, 0.6, gl, 0, -0.5, 0);
    return bungkus(g, b, uk, { kepala: kp, lk: lk, rk: rk, kk: kk, kn: kn, tinggi: 3.3, topY: 3.3, amp: 0.45, bay: 1.7 });
  }
  function buatHantu(wr, uk) {
    var g = new THREE.Group(), b = new THREE.Group(); g.add(b);
    function bt(w, h, d, wrn, x, y, z) { var m = bagian(b, w, h, d, wrn, x, y, z); m.material.transparent = true; m.material.opacity = 0.78; return m; }
    var kp = bt(0.85, 0.8, 0.75, wr, 0, 1.9, 0); bt(0.95, 0.9, 0.8, wr, 0, 1.2, 0);
    var ekor = [bt(0.3, 0.45, 0.6, wr, -0.3, 0.6, 0), bt(0.3, 0.6, 0.6, wr, 0, 0.55, 0), bt(0.3, 0.45, 0.6, wr, 0.3, 0.6, 0)]; ekor.forEach(function (q) { q.userData.y0 = q.position.y; });
    bagian(b, 0.16, 0.24, 0.05, 0x111827, -0.2, 1.95, 0.39); bagian(b, 0.16, 0.24, 0.05, 0x111827, 0.2, 1.95, 0.39); bagian(b, 0.18, 0.22, 0.05, 0x111827, 0, 1.55, 0.4);
    var lk = sendi(b, -0.6, 1.55, 0.1), rk = sendi(b, 0.6, 1.55, 0.1);
    [lk, rk].forEach(function (s) { var a = bagian(s, 0.2, 0.8, 0.2, wr, 0, -0.35, 0); a.material.transparent = true; a.material.opacity = 0.78; });
    return bungkus(g, b, uk, { kepala: kp, lk: lk, rk: rk, ekorH: ekor, hover: 0.5 * uk, tinggi: 2.4, topY: 2.4, bay: 1.0 });
  }
  function buatUlar(wr, uk) {
    var g = new THREE.Group(), b = new THREE.Group(), gl = warnaMod(wr, 0.6); g.add(b);
    var kp = sendi(b, 0, 0.35, 0.3); bagian(kp, 0.62, 0.5, 0.8, wr, 0, 0, 0.1);
    bagian(kp, 0.1, 0.12, 0.06, 0xfacc15, -0.2, 0.12, 0.45); bagian(kp, 0.1, 0.12, 0.06, 0xfacc15, 0.2, 0.12, 0.45);
    var lidah = bagian(kp, 0.06, 0.04, 0.35, 0xdc2626, 0, -0.1, 0.65), seg = [], i, s;
    for (i = 1; i < 9; i++) { s = 0.6 - i * 0.045; seg.push(bagian(b, s, s * 0.85, 0.62, i % 2 ? gl : wr, 0, s * 0.42, -i * 0.5 + 0.1)); }
    return bungkus(g, b, uk, { kepala: kp, seg: seg, lidah: lidah, tinggi: 1.2, topY: 1.2, bay: 1.4 });
  }
  function buatJamur(wr, uk) {
    var g = new THREE.Group(), b = new THREE.Group(); g.add(b);
    bagian(b, 0.55, 1.0, 0.55, 0xf5e6c8, 0, 0.7, 0); var tp = bola(b, 0.95, wr, 0, 1.5, 0, 1, 0.55, 1);
    [[-0.5, 1.82, 0.2, 0.28], [0.35, 1.9, -0.3, 0.22], [0.1, 2.0, 0.35, 0.2]].forEach(function (p) { bagian(b, p[3], 0.1, p[3], 0xffffff, p[0], p[1], p[2]); });
    bagian(b, 0.1, 0.14, 0.05, 0x111111, -0.14, 0.9, 0.29); bagian(b, 0.1, 0.14, 0.05, 0x111111, 0.14, 0.9, 0.29); bagian(b, 0.18, 0.06, 0.05, 0x7f1d1d, 0, 0.65, 0.29);
    var kk = sendi(b, -0.15, 0.25, 0), kn = sendi(b, 0.15, 0.25, 0); bagian(kk, 0.2, 0.25, 0.3, 0xf5e6c8, 0, -0.12, 0.05); bagian(kn, 0.2, 0.25, 0.3, 0xf5e6c8, 0, -0.12, 0.05);
    return bungkus(g, b, uk, { kepala: tp, kk: kk, kn: kn, tinggi: 2.1, topY: 2.1, bay: 1.2 });
  }
  function buatNaga(wr, uk) {
    var g = new THREE.Group(), b = new THREE.Group(), gl = warnaMod(wr, 0.6), tr = warnaMod(wr, 1.4); g.add(b);
    bagian(b, 1.1, 1.0, 2.1, wr, 0, 1.6, 0); bagian(b, 0.8, 0.3, 1.7, 0xfde68a, 0, 1.15, 0.05);
    bagian(b, 0.5, 0.5, 1.0, wr, 0, 2.15, 1.15).rotation.x = -0.55;
    var kp = sendi(b, 0, 2.65, 1.75);
    bagian(kp, 0.75, 0.6, 0.8, wr, 0, 0, 0.1); bagian(kp, 0.5, 0.35, 0.55, tr, 0, -0.12, 0.62);
    bagian(kp, 0.1, 0.1, 0.06, 0xfacc15, -0.22, 0.12, 0.5); bagian(kp, 0.1, 0.1, 0.06, 0xfacc15, 0.22, 0.12, 0.5);
    bagian(kp, 0.14, 0.5, 0.14, 0xfff1c1, -0.25, 0.5, -0.2).rotation.x = -0.5; bagian(kp, 0.14, 0.5, 0.14, 0xfff1c1, 0.25, 0.5, -0.2).rotation.x = -0.5;
    var api = bagian(kp, 0.3, 0.2, 0.2, 0xff7a1a, 0, -0.15, 0.95); api.visible = false;
    var ekor = [], i; for (i = 0; i < 4; i++) { var s = sendi(b, 0, 1.5 - i * 0.05, -1.1 - i * 0.65); bagian(s, 0.55 - i * 0.1, 0.5 - i * 0.09, 0.8, i % 2 ? gl : wr, 0, 0, -0.3); ekor.push(s); }
    var sl = sendi(b, -0.55, 2.0, 0.1), sr = sendi(b, 0.55, 2.0, 0.1);
    [[sl, -1], [sr, 1]].forEach(function (a) { bagian(a[0], 1.7, 0.08, 1.1, gl, a[1] * 0.85, 0.1, -0.1); bagian(a[0], 1.5, 0.07, 0.8, tr, a[1] * 2.0, 0.05, 0.1); bagian(a[0], 0.08, 0.08, 1.2, wr, a[1] * 0.9, 0.15, -0.1); });
    var kaki = []; [[-0.5, 0.75], [0.5, 0.75], [-0.5, -0.75], [0.5, -0.75]].forEach(function (p) { var s = sendi(b, p[0], 1.1, p[1]); bagian(s, 0.4, 1.1, 0.4, gl, 0, -0.55, 0); kaki.push(s); });
    return bungkus(g, b, uk, { kepala: kp, kaki: kaki, ekor: ekor, sayap: [sl, sr], api: api, tinggi: 3.4, topY: 3.4, bay: 2.0 });
  }
  // ---------- monster penyamar: kastil dan tiga gunung yang bangun jadi raksasa ----------
  // detik = jeda antar pukulan (kastil 2x/10 detik, gunung 3x/12 detik), lapis = jumlah bar darah
  var SAMAR = [
    { samar: 'kastil', nama: 'Kastil Hidup', warna: '#8a8a9a', lapis: 5, hpBar: 1400, serangan: 45, detik: 5, zona: 8, w: 0xffaa44, jurus: 'HANTAM KASTIL', ikon: '🏰', titik: '#ef4444', r: 165, a: 2.35 },
    { samar: 'api', nama: 'Gunung Berapi', warna: '#c2410c', lapis: 4, hpBar: 1000, serangan: 38, detik: 4, zona: 7, w: 0xff6600, jurus: 'ERUPSI', ikon: '🌋', titik: '#ef4444', r: 245, a: 4.15 },
    { samar: 'batu', nama: 'Gunung Batu', warna: '#6a5a4a', lapis: 4, hpBar: 1000, serangan: 36, detik: 4, zona: 7, w: 0xaa9966, jurus: 'HANTAM BATU', ikon: '⛰', titik: '#22c55e', r: 215, a: 1.05 },
    { samar: 'es', nama: 'Gunung Es', warna: '#88aacc', lapis: 4, hpBar: 1000, serangan: 34, detik: 4, zona: 7, w: 0x88ddff, jurus: 'BEKUKAN', ikon: '🏔', titik: '#38bdf8', r: 285, a: 5.35, lambat: true }
  ];
  var BADAN_SAMAR = { kastil: 5, api: 5, batu: 5, es: 5 }, TINGGI_SAMAR = { kastil: 19, api: 15, batu: 15, es: 15 };
  function bahanS(w, pijar, kuat) { return new THREE.MeshLambertMaterial({ color: w, emissive: pijar || 0, emissiveIntensity: pijar ? (kuat || 1) : 0 }); }
  function balokS(g, w, h, d, m, x, y, z) { var o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); g.add(o); return o; }
  function limasS(g, r, t, seg, m, x, y, z) { var o = new THREE.Mesh(new THREE.ConeGeometry(r, t, seg), m); o.position.set(x, y, z); o.rotation.y = Math.PI / 4; g.add(o); return o; }
  function grupS(induk, x, y, z) { var g = new THREE.Group(); g.position.set(x || 0, y || 0, z || 0); induk.add(g); return g; }
  function acak01(i) { var v = Math.sin(i * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); }
  // gabungkan balok sebahan di tiap bagian supaya ringan digambar
  function ringkasS(g) {
    var kel = [], i, o;
    for (i = g.children.length - 1; i >= 0; i--) {
      o = g.children[i]; if (!o.isMesh) { ringkasS(o); continue; }
      var k = kel.filter(function (q) { return q.m === o.material; })[0]; if (!k) kel.push(k = { m: o.material, l: [] }); k.l.push(o); g.remove(o);
    }
    kel.forEach(function (k) {
      var pos = [], nor = [];
      k.l.forEach(function (q) { q.updateMatrix(); var gm = q.geometry.index ? q.geometry.toNonIndexed() : q.geometry.clone(); gm.applyMatrix4(q.matrix); var a = gm.attributes.position.array, b = gm.attributes.normal.array, j; for (j = 0; j < a.length; j++) { pos.push(a[j]); nor.push(b[j]); } });
      var bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      var m = new THREE.Mesh(bg, k.m); m.userData.gabung = true; g.add(m);
    });
  }
  function kastilS() {
    var batu = bahanS(0x8a8a9a), gelap = bahanS(0x4a4555), terang = bahanS(0xb8b8c8), atap = bahanS(0x8a1a1a), atap2 = bahanS(0x5a3a20), kayu = bahanS(0x4a2a15), besi = bahanS(0x3a3a3a), mata = bahanS(0x223344, 0x66ccff), hampa = bahanS(0x050505), emas = bahanS(0xffdd44), lumut = bahanS(0x2a5a2a);
    var akar = new THREE.Group(), lain = grupS(akar), bagianS = [], i, ix, iz, k;
    function tumpuk(g, b, n, y, m) { for (ix = 0; ix < n; ix++) for (iz = 0; iz < n; iz++) balokS(g, b, b, b, m || (acak01(y * 7 + ix * 3 + iz) > 0.75 ? gelap : batu), (ix - (n - 1) / 2) * b, y, (iz - (n - 1) / 2) * b); }
    var badan = grupS(akar); [[4, gelap], [4], [4], [3, terang], [3]].forEach(function (L, l) { tumpuk(badan, 2.5, L[0], 2.5 * l + 1.25, L[1]); });
    for (i = -2; i <= 2; i++) { balokS(badan, 1.2, 1.5, 1.2, terang, i * 1.8, 13.25, 4.5); balokS(badan, 1.2, 1.5, 1.2, terang, i * 1.8, 13.25, -4.5); balokS(badan, 0.35, 5, 0.35, besi, i * 1.2, 5, 5.45); limasS(badan, 0.4, 1.2, 4, terang, i * 1.1, 2.4, 5.4).rotation.x = Math.PI; }
    balokS(badan, 6, 5, 0.35, hampa, 0, 5, 5.05); balokS(badan, 7, 0.6, 0.5, gelap, 0, 7.8, 5.2); balokS(badan, 0.6, 5.5, 0.5, gelap, -3.2, 5, 5.2); balokS(badan, 0.6, 5.5, 0.5, gelap, 3.2, 5, 5.2);
    var kepala = grupS(akar); tumpuk(kepala, 2.2, 3, 1.1, gelap); for (k = 1; k <= 4; k++) tumpuk(kepala, 2.2, 2, 2.2 * k + 1.1, k === 4 ? terang : batu);
    for (i = -1; i <= 1; i += 2) { balokS(kepala, 2.0, 2.6, 0.4, gelap, i * 1.4, 5, 2.4); balokS(kepala, 1.5, 2.0, 0.3, mata, i * 1.4, 5, 2.65); }
    balokS(kepala, 0.3, 9, 0.3, besi, 0, 15.5, 0); balokS(kepala, 3.5, 2.2, 0.15, atap, 1.9, 18.5, 0); balokS(kepala, 0.8, 0.8, 0.8, emas, 0, 20.3, 0);
    function menara() { var g = grupS(akar), l; tumpuk(g, 2.2, 2, 1.1, gelap); for (l = 1; l <= 5; l++) tumpuk(g, 2.2, 2, 2.2 * l + 1.1, l === 5 ? terang : batu); for (i = -1; i <= 1; i++) { balokS(g, 0.9, 1.3, 0.9, terang, i * 1.3, 13.85, 1.55); balokS(g, 0.9, 1.3, 0.9, terang, i * 1.3, 13.85, -1.55); } limasS(g, 2.6, 4.2, 4, atap, 0, 16.7, 0); balokS(g, 0.7, 1.1, 0.2, mata, 0, 8.7, 2.25); balokS(g, 0.8, 1.6, 0.2, lumut, -1, 4, 2.2); return g; }
    var tl = menara(), tr = menara(), kl = menara(), kr = menara();
    // tembok, gerbang, dan bangunan kecil penyamaran
    for (i = -1; i <= 1; i += 2) { balokS(lain, 4, 7, 1.5, gelap, i * 6.5, 3.5, 7.5); balokS(lain, 4, 7, 1.5, gelap, i * 6.5, 3.5, -7.5); balokS(lain, 1.5, 7, 12, gelap, i * 8.5, 3.5, 0); for (k = -1; k <= 1; k++) { balokS(lain, 0.9, 1.2, 0.9, terang, i * 5 + k * 1.5, 7.6, 7.8); balokS(lain, 0.9, 1.2, 0.9, terang, i * 8.7, 7.6, k * 3); } }
    balokS(lain, 5, 5, 3, batu, 0, 2.5, 7.5); balokS(lain, 6, 1, 3.5, gelap, 0, 5.5, 7.5); balokS(lain, 2, 3, 0.5, kayu, 0, 1.5, 9.1); limasS(lain, 3.5, 2.5, 4, atap, 0, 7.5, 7.5);
    balokS(lain, 6, 6, 5, batu, -13, 3, 0); limasS(lain, 4.5, 3.5, 4, atap2, -13, 7.7, 0); balokS(lain, 5, 4, 5, batu, 13, 2, 0); limasS(lain, 3.8, 2.8, 4, atap2, 13, 5.4, 0);
    bagianS = [[badan, [0, 0, 0], [0, 25, 0]], [kepala, [0, 12.5, 0], [0, 37.5, 0]], [tl, [-8.5, 0, 7.5], [-13, 35, 0]], [tr, [8.5, 0, 7.5], [13, 35, 0]], [kl, [-8.5, 0, -7.5], [-5, 0, 0]], [kr, [8.5, 0, -7.5], [5, 0, 0]]];
    akar.scale.setScalar(0.4);
    return { akar: akar, atur: function (p, jalan, ayun) {
      var et = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2, i, b, a, c;
      for (i = 0; i < 6; i++) { b = bagianS[i]; a = b[1]; c = b[2]; b[0].position.set(a[0] + (c[0] - a[0]) * et, a[1] + (c[1] - a[1]) * et, a[2] + (c[2] - a[2]) * et); b[0].rotation.set(0, 0, 0); }
      tl.rotation.set((Math.PI + ayun) * et + Math.sin(jalan) * 0.25 * et, 0, 0.15 * et); tr.rotation.set((Math.PI + ayun) * et - Math.sin(jalan) * 0.25 * et, 0, -0.15 * et);
      kl.scale.setScalar(1 + 0.4 * et); kr.scale.setScalar(1 + 0.4 * et); kl.rotation.x = Math.sin(jalan) * 0.3 * et; kr.rotation.x = -Math.sin(jalan) * 0.3 * et;
      lain.scale.setScalar(Math.max(0.001, 1 - et * 1.5)); lain.visible = et < 0.66;
    } };
  }
  function gunungS(tipe) {
    var P0 = { api: [0x4a3a2a, 0x6a5a4a, 0x3a2a1a, 0xff5500, 0xffaa00], batu: [0x6a5a4a, 0x8a7a6a, 0x4a3a2a, 0x3a7a3a, 0xddaa00], es: [0x88aacc, 0xddffff, 0x5a7a99, 0x4488cc, 0x00ffff] }[tipe];
    var u = bahanS(P0[0], tipe === 'es' ? 0x224466 : 0, 0.5), t = bahanS(P0[1], tipe === 'es' ? 0x335577 : 0, 0.5), d = bahanS(P0[2]), ak = bahanS(P0[3], tipe === 'batu' ? 0 : P0[3], 0.9), mata = bahanS(0x222222, P0[4]), hampa = bahanS(0x050505), kayu = bahanS(0x5a3a20), daun = bahanS(0x2a5a2a), salju = bahanS(0xf0f8ff);
    var akar = new THREE.Group(), camo = grupS(akar), mon = grupS(akar), bs = 3.2, i, ix, iz, a, r, n = 0;
    function ac() { return acak01(++n); }
    [5, 5, 4, 4, 3, 3, 2].forEach(function (s, l) { for (ix = 0; ix < s; ix++) for (iz = 0; iz < s; iz++) { if (s > 2 && (ix === 0 || ix === s - 1) && (iz === 0 || iz === s - 1)) continue; var v = ac(); balokS(camo, bs, bs, bs, v > 0.85 ? d : v > 0.72 ? t : u, (ix - (s - 1) / 2) * bs, bs * (l + 0.5), (iz - (s - 1) / 2) * bs); } });
    if (tipe === 'api') { balokS(camo, bs * 1.7, 0.6, bs * 1.7, ak, 0, bs * 7 + 0.3, 0); for (i = 0; i < 10; i++) { a = ac() * 6.283; r = 5 + ac() * 4; balokS(camo, 0.8, 1.4, 0.8, ak, Math.cos(a) * r, 3 + ac() * 12, Math.sin(a) * r); } }
    if (tipe === 'batu') { for (i = 0; i < 14; i++) { a = ac() * 6.283; r = 4 + ac() * 5; balokS(camo, 2, 0.5, 2, ak, Math.cos(a) * r, bs * (2 + Math.floor(ac() * 5)) + 0.2, Math.sin(a) * r); } }
    if (tipe === 'es') { limasS(camo, bs * 1.4, bs * 2.2, 4, t, 0, bs * 8.1, 0); for (i = 0; i < 12; i++) { a = i / 12 * 6.283; limasS(camo, 0.6, 3, 5, i % 2 ? ak : t, Math.cos(a) * 8.5, bs * 2 + ac() * 6, Math.sin(a) * 8.5); } }
    for (i = 0; i < 8; i++) { a = i / 8 * 6.283 + 0.4; r = 10 + ac() * 3; if (tipe === 'es') balokS(camo, 1.4, 1.4, 1.4, salju, Math.cos(a) * r, 0.6, Math.sin(a) * r); else { balokS(camo, 0.6, 2.2, 0.6, kayu, Math.cos(a) * r, 1.1, Math.sin(a) * r); balokS(camo, 2.2, 2.2, 2.2, daun, Math.cos(a) * r, 3.2, Math.sin(a) * r); } }
    bs = 1.9;
    function susun(g, m, nx, ny, nz, y0, arah, sk) { var j, k, l, w = bs * (sk || 1); for (j = 0; j < ny; j++) for (k = 0; k < nx; k++) for (l = 0; l < nz; l++) balokS(g, w, bs, w, m || (ac() > 0.86 ? ak : ac() > 0.7 ? u : t), (k - (nx - 1) / 2) * w, y0 + arah * j * bs, (l - (nz - 1) / 2) * w); }
    var pinggul = grupS(mon, 0, bs * 4.5, 0), kaki = [], tangan = [];
    susun(pinggul, d, 3, 1, 3, 0, 1);
    [-1, 1].forEach(function (s) { var h = grupS(pinggul, s * bs * 1.2, -bs * 0.5, 0); susun(h, u, 2, 2, 2, -bs * 0.5, -1); var lt = grupS(h, 0, -bs * 2, 0); susun(lt, t, 2, 2, 2, -bs * 0.5, -1); balokS(lt, bs * 2.6, bs * 0.65, bs * 3, d, 0, -bs * 2.3, 0.3); kaki.push({ p: h, l: lt, s: s }); });
    var dada = grupS(pinggul, 0, bs * 0.5, 0); susun(dada, null, 3, 4, 3, bs * 0.5, 1);
    var kepala = grupS(dada, 0, bs * 4, 0); susun(kepala, u, 3, 3, 3, bs * 0.5, 1);
    balokS(kepala, bs * 0.75, bs * 0.75, bs * 0.3, mata, -bs * 0.75, bs * 1.6, bs * 1.55); balokS(kepala, bs * 0.75, bs * 0.75, bs * 0.3, mata, bs * 0.75, bs * 1.6, bs * 1.55); balokS(kepala, bs * 1.6, bs * 0.55, 0.3, hampa, 0, bs * 0.6, bs * 1.55);
    if (tipe === 'es') for (i = 0; i < 4; i++) limasS(kepala, bs * 0.35, bs * 1.2, 5, t, (i - 1.5) * bs * 0.7, bs * 3.6, 0); else balokS(kepala, bs * 1.5, 0.4, bs * 1.5, ak, 0, bs * 3 + 0.2, 0);
    [-1, 1].forEach(function (s) { var b = grupS(dada, s * bs * 2.4, bs * 3.4, 0); susun(b, u, 2, 2, 2, -bs * 0.5, -1, 0.88); var si = grupS(b, 0, -bs * 2, 0); susun(si, t, 2, 2, 2, -bs * 0.5, -1, 0.88); balokS(si, bs * 2.2, bs * 0.9, bs * 2.2, d, 0, -bs * 2.35, 0); balokS(si, bs * 0.9, bs * 0.35, bs * 0.9, ak, 0, -bs * 2.9, 0); tangan.push({ b: b, si: si, s: s }); });
    akar.scale.setScalar(0.6);
    return { akar: akar, atur: function (p, jalan, ayun) {
      var sc = Math.max(0, Math.min(1, p / 0.55)), sm = Math.max(0, (p - 0.45) / 0.55);
      camo.scale.setScalar(Math.max(0.001, 1 - sc * sc * (3 - 2 * sc))); camo.visible = sc < 0.99;
      mon.scale.setScalar(Math.max(0.001, 1 - Math.pow(1 - sm, 3))); mon.visible = sm > 0.01;
      kaki.forEach(function (k) { var f = jalan + (k.s > 0 ? Math.PI : 0); k.p.rotation.x = Math.sin(f) * 0.55; k.l.rotation.x = Math.max(0, -Math.sin(f)) * 0.55; });
      tangan.forEach(function (k) { k.b.rotation.x = ayun + Math.sin(jalan + (k.s > 0 ? 0 : Math.PI)) * 0.3; k.si.rotation.x = -ayun * 0.15; });
      dada.rotation.x = Math.max(0, -ayun - 1.5) * -0.08;
    } };
  }
  function buatSamar(jn, uk) {
    var d = jn === 'kastil' ? kastilS() : gunungS(jn), g = new THREE.Group(), b = new THREE.Group(); ringkasS(d.akar); d.akar.scale.multiplyScalar(1 / uk); b.add(d.akar); g.add(b); d.atur(0, 0, 0);
    return bungkus(g, b, uk, { samar: d, tinggi: TINGGI_SAMAR[jn] / uk, topY: TINGGI_SAMAR[jn] / uk, bay: 2 });
  }
  // gerak penyamar: diam = menyamar, sadar = berubah jadi raksasa, lalu mengangkat tangan sebelum menghantam
  function animSamar(e, gerak, dt) {
    var m = e.m, d = m.samar, sadar = e.keadaan !== 'patroli';
    m.p = Math.max(0, Math.min(1, (m.p || 0) + (sadar ? dt / 1.6 : -dt / 2.2)));
    if (gerak && m.p >= 1) m.jalan = (m.jalan || 0) + dt * 4; else m.jalan = 0;
    var tuju = 0;
    if (e.keadaan === 'bidik') { m.bidikT = (m.bidikT || 0) + dt; tuju = -Math.PI * 0.95; } else m.bidikT = 0;
    m.ayun = (m.ayun || 0) + (tuju - (m.ayun || 0)) * Math.min(1, dt * (tuju ? 5 : 16));
    d.atur(m.p, m.jalan, m.ayun); if (!sadar && m.p <= 0) e.hadap = 0;
    poseSamar(e, dt);
  }
  // gerak badan, cahaya pengisian, suara, dan gelombang untuk jurus bos penyamar
  function poseSamar(e, dt) {
    var m = e.m, g = m.akar.children[0], sm = SAMAR.filter(function (q) { return q.samar === e.t.samar; })[0];
    if (!g || !sm) return;
    var bid = e.keadaan === 'bidik', k = 0, p = 0, y = 0, rx = 0, rz = 0, i, a, R = 9;
    if (bid) {
      k = Math.min(1, m.bidikT / 1.3); m.isiT = (m.isiT || 0) - dt;
      if (m.isiT <= 0) { m.isiT = 0.12; for (i = 0; i < 2; i++) { a = Math.random() * 6.283; partikel(e.x + Math.cos(a) * R, rnd(1, m.tinggi * 0.6), e.z + Math.sin(a) * R, 1, sm.w); } }
      y = k * 0.8; rx = -0.14 * k; rz = Math.sin(waktu * 30) * 0.025 * k;
    } else {
      if (m.tadiBid && !(e.pingsan > 0)) { m.lepasT = 0.8; gelombang(e.x, e.z, R + 4, sm.w); if (jarak(e.x, e.z, P.x, P.z) < 60) sfx(sm.samar === 'api' ? 'j_sembur' : 'j_hantam'); if (sm.samar === 'api') partikel(e.x, m.tinggi, e.z, 30, 0xff6600); }
      if (m.lepasT > 0) { m.lepasT -= dt; p = Math.sin(Math.PI * (1 - Math.max(0, m.lepasT) / 0.8)); rx = 0.17 * p; y = -0.5 * p; }
    }
    m.tadiBid = bid; g.position.y = y; g.rotation.x = rx; g.rotation.z = rz;
  }
  function tipeSamar(i) {
    var d = SAMAR[i], t = jenis({ nama: d.nama, warna: d.warna, bentuk: 'golem', hp: 100, serangan: d.serangan, kecepatan: 3.2, ukuran: 3.5 }, true);
    t.hp = d.hpBar * d.lapis; t.samar = d.samar; t.lapis = d.lapis; t.badan = BADAN_SAMAR[d.samar]; t.sm = i; t.rank = 'SPESIAL'; return t;
  }
  var samarAktif = {}, samarPulih = {}, samarSisa = {}, posSamar = [], samarBenih = null;
  function tempatSamar(i) {
    if (samarBenih !== dunSeed) { posSamar = []; samarBenih = dunSeed; }
    if (posSamar[i]) return posSamar[i];
    var d = SAMAR[i], n, x, z;
    for (n = 0; n < 40; n++) {
      var a = d.a + n * 0.17, r = d.r + n * 4; x = Math.cos(a) * r; z = Math.sin(a) * r;
      if (pemukimanDi(chunkDari(x), chunkDari(z)).some(function (q) { return Math.max(Math.abs(x - q.x), Math.abs(z - q.z)) < q.r + 26; })) continue;
      var qb = tempatBos(petakBos(x) + ',' + petakBos(z)); if (qb && jarak(qb.x, qb.z, x, z) < 55) continue;
      break;
    }
    return (posSamar[i] = { x: x, z: z });
  }
  function jagaSamar(orang) {
    SAMAR.forEach(function (d, i) {
      var p = tempatSamar(i), e = samarAktif[i], jd = 1e9;
      if (e && musuh.indexOf(e) < 0) { delete samarAktif[i]; e = null; }
      orang.forEach(function (o) { jd = Math.min(jd, jarak(o.x, o.z, e ? e.x : p.x, e ? e.z : p.z)); });
      if (e) {
        if (!e.mati && jd > 170) { samarSisa[i] = e.hp / e.hpMax; scene.remove(e.m.akar); e.bar.remove(); musuh.splice(musuh.indexOf(e), 1); if (tuan()) siarMati(e); delete samarAktif[i]; }
      } else if (jd < 140 && waktu >= (samarPulih[i] || 0)) {
        e = lahirkan(tipeSamar(i), p.x, p.z, true, false, { sarang: { x: p.x, z: p.z, leash: 40, key: 'samar' + i }, lair: true }); e.samarDunia = i; e.hadap = 0;
        if (samarSisa[i]) e.hp = e.hpMax * samarSisa[i];
        samarAktif[i] = e;
      }
    });
  }
  // serangan penyamar: tepat satu pukulan tiap D.detik, ada lingkaran merah dulu supaya bisa dihindari
  function seranganSamar(e, TG) {
    var d = SAMAR[e.t.sm], dmg = seranganM(e);
    var lempar = d.samar === 'kastil' && Math.random() < 0.5;   // kastil punya 2 serangan: meninju tanah atau melempar bangunan
    angkaDamage(e.x, 6, e.z, lempar ? 'LEMPAR BANGUNAN!' : d.jurus + '!', 'kritis'); sfx('j_raung');
    if (lempar) { lemparBangunan(e, TG.x, TG.z, 1.3); zonaBahaya(TG.x, TG.z, d.zona * 0.85, 1.3, dmg * 1.1, 0xff8844, false); if (e.hp < e.hpMax * 0.5) { var qx = TG.x + rnd(-9, 9), qz = TG.z + rnd(-9, 9); lemparBangunan(e, qx, qz, 1.3); zonaBahaya(qx, qz, d.zona * 0.7, 1.3, dmg * 0.8, 0xff8844, false); } }
    else { zonaBahaya(TG.x, TG.z, d.zona, 1.3, dmg, d.w, d.lambat); tunda(1.3, function () { if (!e.mati) gelombang(TG.x, TG.z, d.zona * 1.3, d.w); }); }
    tunda(1.3, function () { if (!e.mati) { sfx('hantam'); getar(60); partikel(TG.x, 1, TG.z, 24, d.w); } });
  }
  // sebuah rumah dari kastil dilempar melengkung ke arah sasaran
  function lemparBangunan(e, tx, tz, dur) {
    var g = new THREE.Group(), bd = new THREE.Mesh(new THREE.BoxGeometry(4, 3.4, 4), new THREE.MeshLambertMaterial({ color: 0x8a8a9a })), at = new THREE.Mesh(new THREE.ConeGeometry(3.2, 2.4, 4), new THREE.MeshLambertMaterial({ color: 0x9a3020 })), n = 14, sx = e.x, sz = e.z, sy = 12;
    at.position.y = 2.9; at.rotation.y = Math.PI / 4; g.add(bd); g.add(at); g.position.set(sx, sy, sz); scene.add(g);
    for (var q = 1; q <= n; q++) (function (q) { tunda(q * dur / n, function () { var f = q / n; g.position.set(sx + (tx - sx) * f, sy * (1 - f) + Math.sin(f * Math.PI) * 10 + 0.3, sz + (tz - sz) * f); g.rotation.x += 0.35; g.rotation.z += 0.2; if (q === n) { scene.remove(g); bd.geometry.dispose(); bd.material.dispose(); at.geometry.dispose(); at.material.dispose(); partikel(tx, 1.5, tz, 26, 0xb8b8c8); gelombang(tx, tz, 6, 0xff8844); } }); })(q);
  }
  // ---------- Naga rank SS: 4 naga raksasa, 20 bar darah bertumpuk, 20 jurus ----------
  var SS_KALI = 3.15;            // berapa kali lebih besar dari naga rank S
  var SS_PANJANG_LAMA = 12;     // panjang naga rank S (satuan dunia, hasil ukur)
  var SS_LAPIS = 20;
  var NAGA_SS = [
    { el: 'fire', nama: 'Naga Neraka', unsur: 'Api', warna: '#c73e0a', w: 0xff6a00, efek: 'bakar', r: 760, a: 0.45 },
    { el: 'earth', nama: 'Naga Bumi Purba', unsur: 'Bumi', warna: '#8f7a42', w: 0xa8c040, efek: 'pental', r: 760, a: 2.02 },
    { el: 'water', nama: 'Naga Samudra', unsur: 'Air', warna: '#1a6a9a', w: 0x44ccff, efek: 'beku', r: 760, a: 3.59 },
    { el: 'lightning', nama: 'Naga Guntur', unsur: 'Petir', warna: '#5a2a9a', w: 0xc9a0ff, efek: 'kejut', r: 760, a: 5.16 }
  ];
  var WARNA_LAPIS = ['#ef4444', '#f97316', '#f59e0b', '#eab308', '#84cc16', '#22c55e', '#10b981', '#14b8a6', '#06b6d4', '#0ea5e9', '#3b82f6', '#6366f1', '#8b5cf6', '#a855f7', '#d946ef', '#ec4899', '#f43f5e', '#a16207', '#64748b', '#b91c1c'];
  var ssAktif = {}, ssPulih = {}, ssSisa = {};
  function tempatSS(i) { var d = NAGA_SS[i]; return { x: Math.cos(d.a) * d.r, z: Math.sin(d.a) * d.r }; }
  function tipeSS(i) {
    var d = NAGA_SS[i], t = jenis({ nama: d.nama + ' SS', warna: d.warna, bentuk: 'golem', hp: 1000, serangan: 60, kecepatan: 6, ukuran: 3.5 }, true);
    t.ss = i; t.rank = 'SS'; t.badan = 7.5; return t;
  }
  function buatNagaSS(i) {
    var g = new THREE.Group(), b = new THREE.Group(), isi = new THREE.Group();
    g.add(b); b.add(isi);
    if (!window.NagaSS) return bungkus(g, b, 1, { tinggi: 6, topY: 6 });
    var naga = window.NagaSS.buat(NAGA_SS[i].el), geser = new THREE.Group();
    naga.gerak('diam', 0, 10); geser.add(naga.akar); geser.updateMatrixWorld(true);
    var kotak = new THREE.Box3(), mt = new THREE.Matrix4(), v = new THREE.Vector3(), j;
    naga.akar.traverse(function (o) { if (!o.isInstancedMesh) return; for (j = 0; j < o.count; j++) { o.getMatrixAt(j, mt); v.setFromMatrixPosition(mt).applyMatrix4(o.matrixWorld); kotak.expandByPoint(v); } });
    var sk = SS_KALI * SS_PANJANG_LAMA / Math.max(1, kotak.max.x - kotak.min.x);
    geser.position.y = -kotak.min.y; isi.add(geser); isi.scale.setScalar(sk); isi.rotation.y = -Math.PI / 2;   // model menghadap +x, permainan memakai +z
    return bungkus(g, b, 1, { naga: naga, tinggi: 6, topY: 6, bay: 9 });
  }
  function poseSS(e, nama, lama) { e.pose = { n: nama, t: 0, lama: lama }; if (tuan()) siar({ t: 'ssPose', id: e.id, n: nama, l: lama }); }
  function animSS(e, gerak, dt) {
    var m = e.m, q = e.pose; if (!m.naga) return;
    if (q) { q.t += dt; if (q.t < q.lama) { m.naga.gerak(q.n, q.t, dt); return; } e.pose = null; }
    m.waktu = (m.waktu || 0) + dt; m.naga.gerak(gerak ? 'jalan' : 'diam', m.waktu * (gerak ? 0.7 : 1), dt);
  }
  // 20 jurus. c = { e: naga, x,z: sasaran, ux,uz: arah, dmg, w, efek, d: data }
  function zSS(c, x, z, r, tg, kali, kena) {
    zonaBahaya(x, z, r, tg, c.dmg * (kali || 1), c.w, false, c.efek);
    if (kena) zona[zona.length - 1].kena = kena;
  }
  function nantiSS(c, t, fn) { tunda(t, function () { if (!c.e.mati) fn(); }); }
  function letusSS(c, x, z, r, tg) { nantiSS(c, tg, function () { partikel(x, 1.5, z, 14, c.w); if (c.d.el === 'lightning') petir(x, z); gelombang(x, z, r, c.w); }); }
  function barisSS(c, ox, oz, vx, vz, n, jd, r, tg, jeda, kali) { for (var i = 0; i < n; i++) { var x = ox + vx * jd * (i + 1), z = oz + vz * jd * (i + 1); zSS(c, x, z, r, tg + i * jeda, kali); letusSS(c, x, z, r, tg + i * jeda); } }
  var JURUS_SS = [
    { n: 'Napas', p: 'raung', f: function (c) { [-0.28, 0, 0.28].forEach(function (a) { var v = putarU(c.ux, c.uz, a); barisSS(c, c.x - c.ux * 18, c.z - c.uz * 18, v[0], v[1], 9, 4.2, 3, 0.9, 0.09, 0.9); }); } },
    { n: 'Bola Raksasa', p: 'raung', f: function (c) { [[0, 0], [9, 5], [-8, -6]].forEach(function (o, i) { nantiSS(c, i * 0.35, function () { bolaSS(c, c.x + o[0], c.z + o[1], 6); }); }); } },
    { n: 'Cincin', p: 'raung', f: function (c) { [6, 13, 20].forEach(function (R, k) { var n = Math.round(R * 1.1); for (var i = 0; i < n; i++) { var a = i / n * 6.283; zSS(c, c.x + Math.cos(a) * R, c.z + Math.sin(a) * R, 2.2, 1.2 + k * 0.55, 0.9); } nantiSS(c, 1.2 + k * 0.55, function () { gelombang(c.x, c.z, R + 2, c.w); }); }); } },
    { n: 'Hujan Meteor', p: 'raung', f: function (c) { for (var i = 0; i < 16; i++) { var x = c.x + rnd(-18, 18), z = c.z + rnd(-18, 18); zSS(c, x, z, 3.6, 1 + i * 0.16, 0.85); letusSS(c, x, z, 3.6, 1 + i * 0.16); } zSS(c, c.x, c.z, 3.6, 1.2, 0.85); } },
    { n: 'Injakan Raksasa', p: 'terjang', lama: 3, f: function (c) { zSS(c, c.x, c.z, 13, 1.7, 1.4, function (pp) { efekTarget(pp, 'pental', c.dmg); }); nantiSS(c, 1.7, function () { gelombang(c.x, c.z, 28, c.w); getar(90); partikel(c.x, 1, c.z, 36, 0xbba070); }); } },
    { n: 'Sabetan Ekor', p: 'ekor', f: function (c) { var dasar = Math.atan2(c.uz, c.ux); for (var i = 0; i < 11; i++) { var a = dasar - 1.6 + i * 0.32, x = c.x - c.ux * 14 + Math.cos(a) * 15, z = c.z - c.uz * 14 + Math.sin(a) * 15; zSS(c, x, z, 4, 1 + i * 0.07, 1); letusSS(c, x, z, 4, 1 + i * 0.07); } } },
    { n: 'Raungan', p: 'raung', f: function (c) { zonaBahaya(c.x, c.z, 24, 1.8, c.dmg * 0.8, 0xffffff, true, 'kejut'); nantiSS(c, 1.8, function () { gelombang(c.x, c.z, 34, 0xffffff); getar(120); }); } },
    { n: 'Kepakan Sayap', p: 'terbang', lama: 3, f: function (c) { for (var k = 0; k < 3; k++) (function (k) { zSS(c, c.x, c.z, 17, 1 + k * 0.6, 0.45, function (pp) { var dx = pp.x - c.e.x, dz = pp.z - c.e.z, d = Math.hypot(dx, dz) || 1; tarikTarget(pp, dx / d * 6, dz / d * 6); }); nantiSS(c, 1 + k * 0.6, function () { gelombang(c.x, c.z, 22, 0xffffff); }); })(k); } },
    { n: 'Pusaran', p: 'raung', f: function (c) { for (var k = 0; k < 4; k++) zSS(c, c.x, c.z, 20, 0.7 + k * 0.35, 0.001, function (pp) { tarikTarget(pp, (c.x - pp.x) * 0.3, (c.z - pp.z) * 0.3); }); zSS(c, c.x, c.z, 8, 2.6, 1.5); letusSS(c, c.x, c.z, 16, 2.6); } },
    { n: 'Terjangan', p: 'terjang', lama: 2.6, f: function (c) { var dx = c.x - c.e.x, dz = c.z - c.e.z, d = Math.hypot(dx, dz) || 1, n = Math.ceil(Math.min(d + 16, 90) / 7); barisSS(c, c.e.x, c.e.z, dx / d, dz / d, n, 7, 6, 1.1, 0.07, 1.1); nantiSS(c, 1.3, function () { c.e.x = c.x - dx / d * 5; c.e.z = c.z - dz / d * 5; getar(60); }); } },
    { n: 'Hantaman Langit', p: 'terbang', lama: 3.2, f: function (c) { zSS(c, c.x, c.z, 16, 2.4, 1.6, function (pp) { efekTarget(pp, 'pental', c.dmg); }); nantiSS(c, 2.4, function () { c.e.x = c.x; c.e.z = c.z; gelombang(c.x, c.z, 34, c.w); getar(120); partikel(c.x, 1, c.z, 40, c.w); }); } },
    { n: 'Retakan Lima Arah', p: 'terjang', f: function (c) { for (var k = 0; k < 5; k++) { var v = putarU(c.ux, c.uz, k * 1.2566); barisSS(c, c.x - c.ux * 9, c.z - c.uz * 9, v[0], v[1], 8, 4, 2.4, 1, 0.1, 0.9); } } },
    { n: 'Spiral', p: 'raung', f: function (c) { for (var i = 0; i < 28; i++) { var a = i * 0.62, R = 2 + i * 0.75; zSS(c, c.x + Math.cos(a) * R, c.z + Math.sin(a) * R, 3, 0.8 + i * 0.08, 0.85); letusSS(c, c.x + Math.cos(a) * R, c.z + Math.sin(a) * R, 3, 0.8 + i * 0.08); } } },
    { n: 'Salib Kembar', p: 'ekor', f: function (c) { [0, 0.785].forEach(function (putar, k) { for (var j = 0; j < 4; j++) { var a = putar + j * 1.5708; barisSS(c, c.x, c.z, Math.cos(a), Math.sin(a), 6, 4, 2.8, 1 + k * 1.1, 0.06, 0.9); } }); zSS(c, c.x, c.z, 3, 1, 0.9); } },
    { n: 'Penjara', p: 'raung', f: function (c) { for (var i = 0; i < 14; i++) { var a = i / 14 * 6.283; zSS(c, c.x + Math.cos(a) * 9, c.z + Math.sin(a) * 9, 2.4, 0.8, 0.6); } zSS(c, c.x, c.z, 6.5, 2.1, 1.5); letusSS(c, c.x, c.z, 10, 2.1); } },
    { n: 'Kejaran', p: 'jalan', f: function (c) { for (var i = 0; i < 9; i++) nantiSS(c, i * 0.45, function () { var T = c.e.tgt || P; zSS(c, T.x, T.z, 4, 0.75, 0.75); letusSS(c, T.x, T.z, 4, 0.75); }); } },
    { n: 'Dinding Maju', p: 'raung', f: function (c) { for (var k = 0; k < 6; k++) for (var j = -4; j <= 4; j++) { if (j === (k % 3) * 2 - 2) continue; var f = -15 + k * 6, x = c.x + c.ux * f - c.uz * j * 4.4, z = c.z + c.uz * f + c.ux * j * 4.4; zSS(c, x, z, 2.4, 1 + k * 0.45, 0.9); } } },
    { n: 'Papan Catur', p: 'terjang', f: function (c) { [0, 1].forEach(function (g) { for (var i = -2; i <= 2; i++) for (var j = -2; j <= 2; j++) if ((i + j + 4) % 2 === g) zSS(c, c.x + i * 7, c.z + j * 7, 4.6, 1.2 + g * 1.2, 0.9); }); } },
    { n: 'Perisai Sisik', p: 'raung', f: function (c) { c.e.perisai = 5; angkaDamage(c.x, 7, c.z, '🛡 ' + c.e.t.nama + ' kebal 5 detik!', 'kritis'); zSS(c, c.e.x, c.e.z, 14, 1.2, 0.8); letusSS(c, c.e.x, c.e.z, 20, 1.2); zSS(c, c.x, c.z, 5, 1.6, 0.8); } },
    { n: 'Kiamat', p: 'terbang', lama: 4.5, f: function (c) { for (var k = 0; k < 3; k++) { for (var i = 0; i < 12; i++) { var x = c.x + rnd(-22, 22), z = c.z + rnd(-22, 22); zSS(c, x, z, 6, 1.6 + k * 1.1 + i * 0.03, 1.1); letusSS(c, x, z, 6, 1.6 + k * 1.1 + i * 0.03); } zSS(c, c.x + rnd(-3, 3), c.z + rnd(-3, 3), 5, 2 + k * 1.1, 1.1); } getar(120); } }
  ];
  function bolaSS(c, tx, tz, rad) {
    var m = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4, 0), new THREE.MeshBasicMaterial({ color: c.w })), sx = c.e.x + c.ux * 5, sz = c.e.z + c.uz * 5, sy = 6, n = 13;
    m.position.set(sx, sy, sz); scene.add(m); zSS(c, tx, tz, rad, 1.3, 1.2); letusSS(c, tx, tz, rad + 3, 1.3);
    for (var q = 1; q <= n; q++) (function (q) { tunda(q * 0.1, function () { var f = q / n; m.position.set(sx + (tx - sx) * f, sy * (1 - f) + 1, sz + (tz - sz) * f); m.rotation.x += 0.4; if (q === n) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); } }); })(q);
  }
  function seranganSS(e, TG, paksa) {
    var d = NAGA_SS[e.t.ss], k = paksa;
    if (k == null) { if (!e.kantongSS || !e.kantongSS.length) { e.kantongSS = JURUS_SS.map(function (q, i) { return i; }).sort(function () { return Math.random() - 0.5; }); } k = e.kantongSS.pop(); }
    var j = JURUS_SS[k], dx = TG.x - e.x, dz = TG.z - e.z, jd = Math.hypot(dx, dz) || 1;
    // kerusakan dihitung dari darah pemain, pertahanan sudah diperhitungkan: sekali kena kira-kira 12%
    var c = { e: e, x: TG.x, z: TG.z, ux: dx / jd, uz: dz / jd, dmg: P.hpMax * 0.12 * (100 + defTotal()) / 100, w: d.w, efek: d.efek, d: d };
    var nama = j.n + ' ' + d.unsur + '!';
    angkaDamage(TG.x, 6, TG.z, nama, 'kritis'); if (tuan()) siar({ t: 'info', x: r1(TG.x), y: 6, z: r1(TG.z), teks: nama });
    sfx('skill'); bunyiMonster(e, 'serang'); poseSS(e, j.p, j.lama || 2.4); j.f(c);
    return j;
  }
  function tikSS(e, TG, jr, kec, dt) {
    var marah = e.hp < e.hpMax * 0.5;
    if (marah && !e.fase2) { e.fase2 = true; angkaDamage(TG.x, 8, TG.z, '💢 ' + e.t.nama + ' MENGAMUK!', 'kritis'); sfx('naik'); }
    hadapi(e, TG.x, TG.z, dt); e.cd -= dt;
    if (jr > 45 || TG.mati) { e.keadaan = 'pulang'; return false; }
    var jalan = jr > 12 && !e.pose; if (jalan) gerakKe(e, TG.x, TG.z, kec, dt);
    if (e.cd <= 0 && jr < 32 && !(e.pingsan > 0)) { var j = seranganSS(e, TG); e.cd = (j.n === 'Kiamat' ? 6 : 3.6) * (marah ? 0.75 : 1); }
    return jalan;
  }
  function jagaSS(orang) {
    NAGA_SS.forEach(function (d, i) {
      var p = tempatSS(i), e = ssAktif[i], jd = 1e9;
      if (e && musuh.indexOf(e) < 0) { delete ssAktif[i]; e = null; }
      orang.forEach(function (o) { jd = Math.min(jd, jarak(o.x, o.z, e ? e.x : p.x, e ? e.z : p.z)); });
      if (e) {
        if (!e.mati && jd > 300) { ssSisa[i] = e.hp / e.hpMax; scene.remove(e.m.akar); e.bar.remove(); musuh.splice(musuh.indexOf(e), 1); if (tuan()) siarMati(e); delete ssAktif[i]; }
      } else if (jd < 220 && waktu >= (ssPulih[i] || 0)) {
        e = lahirkan(tipeSS(i), p.x, p.z, true, false, { sarang: { x: p.x, z: p.z, leash: 40, key: 'ss' + i }, lair: true }); e.ssNo = i;
        e.hpMax = SS_LAPIS * Math.max(900, Math.round(P.dmg * 30)); e.hp = e.hpMax * (ssSisa[i] || 1); e.cd = 2;
        ssAktif[i] = e;
      }
    });
  }
  function buatMonster(t, bos) { var m = buatMonsterDasar(t, bos); if (t.hias) hiasi(m, t.hias, warnaHex(t.warna)); return m; }
  function buatMonsterDasar(t, bos) {
    if (t.ss != null) return buatNagaSS(t.ss);
    if (t.samar) return buatSamar(t.samar, t.ukuran);
    if (t.vox || /Lizardman/i.test(t.nama)) return buatBosVox('lizard', t.ukuran);
    if (t.model != null) return buatBosBaru(t.model, t.ukuran);
    if (t.mini != null) return buatMiniBaru(t.mini, t.ukuran);
    var wr = warnaHex(t.warna), u = t.ukuran, m;
    switch (t.bentuk) {
      case 'slime': return buatSlime(wr, u);
      case 'serigala': return buatSerigala(wr, u);
      case 'kelelawar': return buatKelelawar(wr, u);
      case 'laba': return buatLaba(wr, u);
      case 'golem': return buatGolem(wr, u);
      case 'hantu': return buatHantu(wr, u);
      case 'ular': return buatUlar(wr, u);
      case 'jamur': return buatJamur(wr, u);
      case 'naga': return buatNaga(wr, u);
    }
    m = buatManusia(wr, 0xd9b38c, 0x2b2b2b, t.serang === 'jauh' ? 0xb388ff : 0x9aa0a6, u, bos);
    pasangSenjata(m, t.serang === 'jauh' ? 'tongkat' : 'pedang', t.serang === 'jauh' ? 0xb388ff : 0x9aa0a6);
    if (t.serang === 'jauh' && !bos) { var tp = warnaMod(wr, 0.5); bagian(m.badan, 1.0, 0.1, 1.0, tp, 0, 2.58, 0); bagian(m.badan, 0.6, 0.5, 0.6, tp, 0, 2.88, 0); bagian(m.badan, 0.3, 0.4, 0.3, tp, 0, 3.28, 0); m.topY = 3.5; }
    else if (!bos && Math.random() < 0.45) bagian(m.badan, 0.8, 0.24, 0.8, 0x6b7280, 0, 2.62, 0);
    return m;
  }
  // gerak tiap bentuk monster: berjalan, bersiap menyerang (bidik), menerjang
  // status serangan: ancang (0..1 saat bersiap) dan pukul (0..1 ayunan sesaat setelah bersiap atau saat menerjang)
  var LAMA_PUKUL = 0.35;
  // gaya gerak tiap jurus bos (jurus naga di JURUS_ANIM punya pose model sendiri)
  var GAYA = {}, LAMA_GAYA = { hantam: 0.8, sembur: 1.2, raung: 1.1, lompat: 0.9, seruduk: 0.7, putar: 1.2, cakar: 0.8, tembak: 0.55 };
  [['hantam', 'banting ledakan gempa retakan tentakel'], ['sembur', 'garis napasApi plasma lavaGaris tsunami kilat duriEs'],
   ['raung', 'hujan panggil perisai amuk lolongFenrir jerit raungan arwah longsor salju badaiPetir hujanAir gelembung esBeku akarTanah letusMagma'],
   ['lompat', 'lompat terkamFenrir'], ['seruduk', 'terjang'], ['putar', 'pancar pusaran sedot angin ekorTitan teleport'],
   ['cakar', 'cakarFenrir batuPanas orbAir'], ['tembak', 'tembak beruntun lambat']].forEach(function (g) { g[1].split(' ').forEach(function (k) { GAYA[k] = g[0]; }); });
  // pose seluruh badan bos saat mengeluarkan jurus; berlaku untuk semua bentuk model
  function poseJurus(e, st) {
    var g = e.m.akar.children[0], H = e.m.tinggi, y = 0, rx = 0, ry = 0, rz = 0, z = 0;
    if (!g) return;
    var k = st.ancang, p = st.pukul, m = st.maju, halus = m * m * (3 - 2 * m), getarB = Math.sin(waktu * 34);
    switch (st.gaya) {
      case 'hantam': y = H * 0.12 * k; rx = -0.28 * k + 0.34 * p; break;
      case 'sembur': rx = -0.2 * k + 0.14 * p; z = -H * 0.08 * k + H * 0.05 * p; rz = getarB * 0.015 * p; break;
      case 'raung': y = H * 0.1 * Math.max(k, p); rx = -0.26 * Math.max(k, p); rz = getarB * 0.04 * p; break;
      case 'lompat': if (m) { y = Math.sin(Math.PI * m) * (H * 0.6 + 2); rx = Math.sin(Math.PI * 2 * m) * 0.3; } else { y = -H * 0.07 * k; rx = 0.18 * k; } break;
      case 'seruduk': rx = -0.22 * k + 0.32 * p; z = -H * 0.14 * k; break;
      case 'putar': ry = m ? -0.6 + (Math.PI * 2 + 0.6) * halus : -0.6 * k; y = H * 0.08 * p; break;
      case 'cakar': ry = m ? -0.5 + 1.1 * Math.min(1, m * 3) - 0.6 * Math.max(0, m - 0.5) * 2 : -0.5 * k; z = H * 0.16 * p; rx = 0.16 * p; break;
      case 'tembak': rx = -0.14 * k; z = -H * 0.09 * p; break;
    }
    g.position.set(0, y, z); g.rotation.set(rx, ry, rz);
  }
  // cahaya pengisian jurus, gelombang saat dilepas, kubah perisai dan cincin amuk
  var geoKubah = null, geoCincin = null, matKubah = null, matAmuk = null;
  function efekJurus(e, st, dt) {
    var t = e.t, m = e.m; if (!t.jurus || !t.elem) return;
    var R = Math.max(1.6, t.ukuran * 1.1), w = t.elem.w, i, a;
    if (st.bid && (st.gaya || st.jurus)) {
      e.isiT = (e.isiT || 0) - dt;
      if (e.isiT <= 0) { e.isiT = 0.12; for (i = 0; i < 2; i++) { a = Math.random() * 6.283; partikel(e.x + Math.cos(a) * R, rnd(0.3, m.tinggi * 0.7), e.z + Math.sin(a) * R, 1, w); } }
    } else if (e.tadiBid) {
      var sj = st.gaya || { injak: 'hantam', duriBumi: 'hantam', ekor: 'putar', napasEs: 'sembur', semburApi: 'sembur' }[st.jurus];
      if (sj && jarak(e.x, e.z, P.x, P.z) < 45) sfx('j_' + sj);
      if (st.gaya) { gelombang(e.x, e.z, R + 2.5, w); if (st.gaya === 'raung') { tunda(0.18, function () { if (!e.mati) gelombang(e.x, e.z, R + 5, w); }); tunda(0.36, function () { if (!e.mati) gelombang(e.x, e.z, R + 7.5, 0xffffff); }); } }
    }
    e.tadiBid = st.bid;
    var lindung = e.perisai > 0 || (e.fl & 1), amuk = e.amuk > 0 || (e.fl & 2);
    if (lindung && !m.kubah) {
      if (!geoKubah) { geoKubah = new THREE.SphereGeometry(1, 16, 12); matKubah = new THREE.MeshBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.22, depthWrite: false }); }
      m.kubah = new THREE.Mesh(geoKubah, matKubah); m.kubah.position.y = m.tinggi * 0.5; m.akar.add(m.kubah);
    }
    if (m.kubah) { m.kubah.visible = !!lindung; m.kubah.scale.setScalar(Math.max(R, m.tinggi * 0.65) * (1 + Math.sin(waktu * 9) * 0.04)); }
    if (amuk && !m.cincinAmuk) {
      if (!geoCincin) { geoCincin = new THREE.TorusGeometry(1, 0.07, 6, 32); matAmuk = new THREE.MeshBasicMaterial({ color: 0xff3b1a, transparent: true, opacity: 0.8 }); }
      m.cincinAmuk = new THREE.Mesh(geoCincin, matAmuk); m.cincinAmuk.rotation.x = Math.PI / 2; m.akar.add(m.cincinAmuk);
    }
    if (m.cincinAmuk) { m.cincinAmuk.visible = !!amuk; m.cincinAmuk.scale.set(R, R, 1); m.cincinAmuk.position.y = 0.3 + (waktu * 1.6 % 1) * m.tinggi * 0.5; }
  }
  function statusSerang(e, dt) {
    var bid = e.keadaan === 'bidik', ancang = 0, pukul = 0;
    if (bid) { e.aksiAnim = JURUS_ANIM[e.aksi] ? e.aksi : ''; e.gayaA = e.t.jurus ? GAYA[e.aksi] || '' : ''; if (!e.abaAwal || e.aba > e.abaAwal) e.abaAwal = e.aba || 0.6; ancang = Math.max(0, Math.min(1, 1 - e.aba / e.abaAwal)); }
    else { if (e.abaAwal && !(e.pingsan > 0)) e.pukulT = e.lamaPukul = e.aksiAnim === 'napasEs' || e.aksiAnim === 'semburApi' ? 1.6 : e.aksiAnim ? 0.9 : LAMA_GAYA[e.gayaA] || LAMA_PUKUL; e.abaAwal = 0; }
    var maju = 0;
    if (e.pukulT > 0) { e.pukulT -= dt; maju = Math.max(0, Math.min(1, 1 - e.pukulT / e.lamaPukul)); pukul = Math.sin(Math.PI * maju * 0.8); }
    if (e.keadaan === 'terjang') pukul = 1;
    return { bid: bid, ancang: ancang, pukul: pukul, maju: maju, jurus: bid || e.pukulT > 0 ? e.aksiAnim : '', gaya: bid || e.pukulT > 0 ? e.gayaA : '' };
  }
  // tulang model blok: kaki melangkah, tangan/sayap berayun, kepala dan ekor ikut bergerak
  function animTulang(rangka, w, jalan, st) {
    for (var i = 0; i < rangka.length; i++) {
      var t = rangka[i], r = t.o.rotation, fase = (t.sisi < 0 ? 0 : Math.PI) + (t.belakang ? Math.PI : 0);
      if (t.jenis === 'kaki') r.x = Math.sin(w * 0.9 + fase) * 0.55 * jalan - (t.belakang ? -0.25 : 0.25) * st.pukul;
      else if (t.jenis === 'tangan') {
        if (t.sayap) { r.z = t.sisi * (Math.sin(w * 0.8) * (0.12 + 0.22 * jalan) + 0.6 * st.ancang - 0.55 * st.pukul); r.x = 0; }
        else { r.x = -Math.sin(w * 0.9 + fase) * 0.4 * jalan - 2.1 * st.ancang * (1 - st.pukul) - 1.1 * st.pukul; r.z = t.sisi * 0.25 * st.ancang; }
      }
      else if (t.jenis === 'kepala') r.x = Math.sin(w * 1.8) * 0.05 * jalan - 0.3 * st.ancang + 0.4 * st.pukul;
      else r.y = Math.sin(w * 0.7) * (0.14 + 0.2 * jalan) + 0.6 * st.pukul;
    }
  }
  function animMusuh(e, gerak, dt) {
    if (e.m.naga) return animSS(e, gerak, dt);
    if (e.m.samar) return animSamar(e, gerak, dt);
    var st = statusSerang(e, dt), badan = e.m.badan;
    e.jalanK = (e.jalanK || 0) + ((gerak ? 1 : 0) - (e.jalanK || 0)) * Math.min(1, dt * 8);
    badan.position.z = st.pukul * 0.55 - st.ancang * 0.25;   // tubuh mundur lalu menerkam
    if (e.t.jurus) { poseJurus(e, st); efekJurus(e, st, dt); }
    if (e.m.khusus) {
      e.m.khusus(e.lompatT * 0.35 + e.id, { fase: e.lompatT, jalan: e.jalanK, ancang: st.ancang, pukul: st.pukul, terbang: (e.alt || 0) > 0.6, maju: st.maju, jurus: st.jurus, gaya: st.gaya });
      if (e.m.tulang) animTulang(e.m.tulang, e.lompatT, e.jalanK, st);
      badan.position.y = Math.abs(Math.sin(e.lompatT * 0.9)) * 0.1 * e.jalanK;
      badan.rotation.z = Math.sin(e.lompatT * 0.9) * 0.05 * e.jalanK;
      badan.rotation.x = st.pukul * 0.22 - st.ancang * 0.16;
      if (st.jurus) { badan.position.z = 0; badan.rotation.x = 0; }   // injak/ekor punya gerak tubuh sendiri
      return;
    }
    animBentuk(e, gerak, dt);
    if (st.pukul > 0) ayunPukul(e, st.pukul);
  }
  // ayunan serangan untuk monster biasa, menimpa pose berjalan sesaat
  function ayunPukul(e, p) {
    var m = e.m, b = e.t.bentuk;
    if (b === 'serigala' || b === 'naga') { m.kaki[0].rotation.x = m.kaki[1].rotation.x = -1.2 * p; m.kepala.rotation.x = 0.55 * p; m.badan.rotation.x = -0.2 * p; }
    else if (b === 'kelelawar') { m.badan.rotation.x = 0.9 * p; m.sayap[0].rotation.z = 0.8 * p; m.sayap[1].rotation.z = -0.8 * p; }
    else if (b === 'laba') { m.badan.rotation.x = 0.3 * p; for (var i = 0; i < m.kaki.length; i++) if (i % 4 === 0) m.kaki[i].p.rotation.y = m.kaki[i].base + (m.kaki[i].base > 0 ? -0.7 : 0.7) * p; }
    else if (b === 'golem' || b === 'hantu') { m.lk.rotation.x = m.rk.rotation.x = -2.5 + 2.1 * p; m.badan.rotation.x = 0.3 * p; }
    else if (b === 'ular') { m.kepala.position.z = (m.kepala.userData.z0 || 0) + 0.6 * p; m.kepala.rotation.x = 0.35 * p; }
    else if (b === 'slime' || b === 'jamur') m.badan.rotation.x = 0.35 * p;
    else { m.rk.rotation.x = -2.2 + 2.6 * p; m.lk.rotation.x = -0.5 * p; m.badan.rotation.x = 0.25 * p; }
  }
  function animBentuk(e, gerak, dt) {
    var t = e.t, m = e.m, w = e.lompatT, b = t.bentuk, bid = e.keadaan === 'bidik', ser = e.keadaan === 'terjang', ay, i, s, k = Math.min(1, dt * 12);
    function ke(obj, sumbu, tujuan) { obj.rotation[sumbu] += (tujuan - obj.rotation[sumbu]) * k; }
    if (b === 'slime' || b === 'jamur') m.badan.rotation.x = 0;
    if (b === 'ular') { if (m.kepala.userData.z0 == null) m.kepala.userData.z0 = m.kepala.position.z; m.kepala.position.z = m.kepala.userData.z0; }
    if (b === 'slime') {
      s = 1 + Math.sin(w) * 0.12; if (!bid) m.badan.scale.set(t.ukuran * (2 - s), t.ukuran * s, t.ukuran * (2 - s)); m.akar.position.y = gerak ? Math.abs(Math.sin(w * 0.5)) * 0.4 : 0;
    } else if (b === 'serigala' || b === 'naga') {
      var nag = b === 'naga'; ay = gerak ? Math.sin(w * 1.3) * (nag ? 0.6 : 0.95) : 0;
      m.kaki[0].rotation.x = ay; m.kaki[3].rotation.x = ay; m.kaki[1].rotation.x = -ay; m.kaki[2].rotation.x = -ay;
      for (i = 0; i < m.ekor.length; i++) m.ekor[i].rotation.y = Math.sin(w * 0.9 - i * 0.7) * (nag ? 0.35 : 0.55);
      m.badan.position.y = gerak ? Math.abs(Math.sin(w * 1.3)) * 0.07 : 0; ke(m.badan, 'x', bid ? (nag ? -0.12 : 0.3) : (ser ? -0.15 : 0));
      ke(m.kepala, 'x', bid ? (nag ? -0.7 : 0.4) : Math.sin(w * 0.65) * 0.05);
      if (nag) { var fl = 0.25 + Math.sin(w * 0.9) * 0.45; m.sayap[0].rotation.z = -fl; m.sayap[1].rotation.z = fl; m.api.visible = bid; }
    } else if (b === 'kelelawar') {
      var f1 = Math.sin(w * 2.6); m.sayap[0].rotation.z = -f1 * 0.9; m.sayap[1].rotation.z = f1 * 0.9;
      m.akar.position.y = m.hover * (diLuarTarung(e) ? 1.6 : 0.2) + Math.sin(w * 0.7) * 0.25; ke(m.badan, 'x', bid ? 0.8 : (gerak ? 0.35 : 0));
    } else if (b === 'laba') {
      for (i = 0; i < m.kaki.length; i++) { var kq = m.kaki[i]; kq.p.rotation.y = kq.base + (gerak ? Math.sin(w * 1.8 + kq.fase) * 0.4 : 0); }
      m.badan.position.y = gerak ? Math.abs(Math.sin(w * 1.8)) * 0.06 : Math.sin(w * 0.6) * 0.02; ke(m.badan, 'x', bid ? -0.5 : 0);
    } else if (b === 'golem') {
      ay = gerak ? Math.sin(w * 0.8) * 0.5 : 0; m.kk.rotation.x = ay; m.kn.rotation.x = -ay;
      m.lk.rotation.x = bid ? -2.5 : (ser ? -1.4 : -ay); m.rk.rotation.x = bid ? -2.5 : (ser ? -1.4 : ay);
      m.badan.position.y = gerak ? Math.abs(Math.sin(w * 0.8)) * 0.1 : 0; ke(m.badan, 'x', bid ? -0.2 : 0);
    } else if (b === 'hantu') {
      m.akar.position.y = m.hover + Math.sin(w * 0.6) * 0.3;
      for (i = 0; i < m.ekorH.length; i++) m.ekorH[i].position.y = m.ekorH[i].userData.y0 + Math.sin(w * 1.5 + i * 1.6) * 0.12;
      m.lk.rotation.x = bid ? -2.2 : -1.2 + Math.sin(w) * 0.2; m.rk.rotation.x = bid ? -2.2 : -1.2 - Math.sin(w) * 0.2; ke(m.badan, 'x', gerak ? 0.2 : 0);
    } else if (b === 'ular') {
      var amp = gerak ? 0.9 : 0.3, sp = gerak ? 1.6 : 0.8;
      for (i = 0; i < m.seg.length; i++) m.seg[i].position.x = Math.sin(w * sp - (i + 1) * 0.75) * amp * (0.2 + i * 0.07);
      m.kepala.position.x = Math.sin(w * sp) * amp * 0.15; m.kepala.position.y += ((bid ? 1.0 : 0.35) - m.kepala.position.y) * k; ke(m.kepala, 'y', Math.cos(w * sp) * 0.25 * amp); ke(m.kepala, 'x', bid ? -0.6 : 0);
      m.lidah.scale.z = 0.35 * (0.4 + Math.abs(Math.sin(w * 3)) * 1.2);
    } else if (b === 'jamur') {
      m.akar.position.y = gerak ? Math.abs(Math.sin(w * 0.55)) * 0.5 : 0; ay = gerak ? Math.sin(w) * 0.6 : 0; m.kk.rotation.x = ay; m.kn.rotation.x = -ay;
    } else {
      ay = gerak ? Math.sin(w) * 0.8 : 0; m.kk.rotation.x = ay; m.kn.rotation.x = -ay; m.lk.rotation.x = -ay; m.rk.rotation.x = bid ? -2 + (0.6 - e.aba) * 1.5 : ay;
      ke(m.badan, 'x', gerak ? (ser ? 0.35 : 0.1) : 0);
    }
  }
  function semuaBahan(obj) { var l = []; obj.traverse(function (o) { if (o.isMesh && o.material && o.material.color && o.geometry === geoKotak || (o.isMesh && o.geometry && (o.geometry.type === 'SphereGeometry' || o.userData.gabung))) l.push(o.material); }); return l; }
  function kilat(model, warnaKilat) { model.kilatT = 0.18; model.kilatW = warnaKilat; }
  function terapkanKilat(model, dt) {
    if (!model.bahan.length) { model.bahan = semuaBahan(model.akar); model.asli = model.bahan.map(function (b) { return b.color.getHex(); }); }
    var aktif = model.kilatT > 0; if (aktif) model.kilatT -= dt;
    for (var i = 0; i < model.bahan.length; i++) { if (aktif) model.bahan[i].color.setHex(model.kilatW); else model.bahan[i].color.setHex(model.asli[i]); }
  }
  // senjata dengan bentuk sendiri-sendiri (pedang, tombak, palu, busur, tongkat), dirakit dari kotak dan sedikit bentuk lain
  // ---------- 40 skin senjata (10 per senjata): model 3D dibangun dari bentuk dasar, denyut cahaya, serpihan berputar ----------
  var SKN = (function () {
    var T = THREE;
    var NAMA = {
      pedang: ['Pedang Naga Api', 'Katana Frostbite', 'Bilah Neon Cyber', 'Pedang Kristal Langit', 'Sabit Bayangan', 'Pedang Paladin Surya', 'Pedang Ular Racun', 'Pedang Trisula Laut', 'Katana Samurai Sakura', 'Pedang Kosmos Hampa'],
      tombak: ['Tombak Naga Api', 'Tombak Es Frostbite', 'Pike Neon Cyber', 'Tombak Kristal Langit', 'Sabit Bayangan', 'Trisula Surya', 'Tombak Ular Racun', 'Harpun Laut', 'Naginata Sakura', 'Tombak Kosmos Hampa'],
      palu: ['Palu Badai Thor', 'Palu Perang Inferno', 'Palu Penjaga Es', 'Palu Penghancur Cyber', 'Palu Perisai Suci', 'Palu Benteng Bayangan', 'Palu Penghancur Racun', 'Palu Pelindung Laut', 'Palu Penjaga Sakura', 'Palu Pemecah Hampa'],
      busur: ['Busur Naga Api', 'Busur Panjang Es', 'Busur Majemuk Cyber', 'Busur Kristal Langit', 'Busur Sabit Bayangan', 'Busur Bersayap Surya', 'Busur Ular Racun', 'Busur Ombak Laut', 'Yumi Sakura', 'Busur Kosmos Hampa']
    };
    var TEMA = ['Fantasi epik', 'Es / musim dingin', 'Cyberpunk', 'Kristal / magis', 'Gelap / kematian', 'Suci / matahari', 'Racun / ular', 'Laut / Atlantis', 'Jepang / sakura', 'Angkasa / kosmik'];
    var PART = [0xff5500, 0xaaddff, 0x00ffff, 0xaaccff, 0xaa44ff, 0xffdd66, 0x66ff00, 0x66aaff, 0xffaacc, 0xaa66ff];
    // palet bersama tombak & busur: [tip, tipE, tipEI, trim, trimE, trimEI, glow, glowE, glowEI, gagang, tali]
    var PAL = [
      [0xcc2200, 0xff4400, 0.85, 0xddaa00, 0x553300, 0.5, 0xffcc44, 0xff6600, 1, 0x2a0000, 0xddccaa],
      [0xaaddff, 0x4488ff, 0.7, 0xffffff, 0x4488ff, 0.35, 0xddeeff, 0x88ddff, 1, 0x2244aa, 0xaaddff],
      [0x1a1a2a, 0x00ffff, 0.75, 0x222233, 0xff00ff, 0.6, 0x00ffff, 0x00ffff, 1, 0x0a0a14, 0x00ffff],
      [0x99ddff, 0x6699ff, 0.8, 0xccccff, 0x9966ff, 0.4, 0xffddff, 0xaa66ff, 1, 0x4444aa, 0x99ddff],
      [0x221133, 0x6622aa, 0.7, 0x110022, 0x440088, 0.45, 0xcc66ff, 0xaa44ff, 1, 0x0a0000, 0x6622aa],
      [0xffddaa, 0xffaa00, 0.9, 0xffcc44, 0xff8800, 0.55, 0xffffaa, 0xffff00, 1, 0x552200, 0xffddaa],
      [0x44ff00, 0x22cc00, 0.75, 0x113300, 0x44ff00, 0.35, 0xaaff44, 0x88ff00, 1, 0x0a2200, 0x66ff00],
      [0x3366cc, 0x2266ff, 0.7, 0xccccff, 0x4488ff, 0.45, 0xccffff, 0x88ddff, 1, 0x113366, 0x88ccff],
      [0xffddff, 0xff88aa, 0.55, 0x110000, 0xff88aa, 0.25, 0xffaacc, 0xff88aa, 0.95, 0x1a0000, 0xffaacc],
      [0x220044, 0x8800ff, 0.8, 0x110022, 0x6622ff, 0.5, 0xcc66ff, 0xaa44ff, 1, 0x050005, 0xaa44ff]
    ];
    var OPAK = { 1: 0.85, 3: 0.78 };
    // pedang: [bilah, emisi, ei, lebar, panjang, lengkung, opak, pelindung, emisi, ei, gagang, ujung, emisi, ei]
    var PD = [
      [0xcc2200, 0xff4400, 0.85, 0.22, 3.2, 0, 1, 0xddaa00, 0x553300, 0.4, 0x220000, 0xffaa00, 0xff6600, 0.8],
      [0xaaddff, 0x4488ff, 0.7, 0.11, 3.3, 0.18, 0.95, 0xffffff, 0x4488ff, 0.25, 0x2244aa, 0x88ddff, 0x4488ff, 0.7],
      [0x111122, 0x00ffff, 0.8, 0.15, 3.1, 0, 1, 0x222233, 0xff00ff, 0.55, 0x0a0a0a, 0x00ffff, 0x00ffff, 1],
      [0x99ddff, 0x6699ff, 0.8, 0.17, 3.2, 0, 0.78, 0xccccff, 0x9966ff, 0.45, 0x4444aa, 0xffddff, 0xaa66ff, 0.85],
      [0x221133, 0x6622aa, 0.6, 0.2, 3.3, 0.4, 1, 0x110022, 0x440088, 0.35, 0x0a0000, 0xaa44ff, 0xaa44ff, 0.75],
      [0xffddaa, 0xffaa00, 0.95, 0.26, 3.0, 0, 1, 0xffcc44, 0xff8800, 0.55, 0x552200, 0xffffaa, 0xffff00, 1],
      [0x44ff00, 0x22cc00, 0.75, 0.16, 3.1, 0.12, 1, 0x113300, 0x44ff00, 0.35, 0x0a2200, 0x88ff00, 0x88ff00, 0.9],
      [0x3366cc, 0x2266ff, 0.7, 0.21, 3.2, 0, 1, 0xccccff, 0x4488ff, 0.45, 0x113366, 0x88ccff, 0x4488ff, 0.8],
      [0xffddff, 0xff88aa, 0.55, 0.11, 3.3, 0.18, 1, 0x110000, 0xff88aa, 0.25, 0x1a0000, 0xffaacc, 0xff88aa, 0.75],
      [0x220044, 0x8800ff, 0.8, 0.17, 3.2, 0, 1, 0x110022, 0x6622ff, 0.55, 0x050005, 0xaa44ff, 0xaa44ff, 0.95]
    ];
    // palu: [bentuk perisai, kepala, emisi, ei, gagang, hiasan, emisi, ei, badan, emisi, ei, tepi, emisi, ei, bos, emisi, ei]
    var PL = [
      ['round', 0x8899aa, 0x4488ff, 0.55, 0x442200, 0xddcc44, 0xffcc00, 0.75, 0x445566, 0x2266cc, 0.45, 0xddcc44, 0xffcc00, 0.65, 0xccccff, 0x4488ff, 0.9],
      ['kite', 0x552200, 0xff4400, 0.85, 0x220000, 0xffaa00, 0xff6600, 0.9, 0x661100, 0xff2200, 0.55, 0xffaa00, 0xff6600, 0.75, 0xffcc44, 0xffaa00, 1],
      ['tower', 0xaaddff, 0x4488ff, 0.6, 0x2244aa, 0xffffff, 0x88ddff, 0.6, 0x4488cc, 0x2266ff, 0.5, 0xffffff, 0x88ddff, 0.7, 0xddeeff, 0x88ddff, 0.95],
      ['round', 0x222233, 0x00ffff, 0.75, 0x0a0a0a, 0xff00ff, 0xff00ff, 0.85, 0x111122, 0x00ffff, 0.55, 0xff00ff, 0xff00ff, 0.75, 0x00ffff, 0x00ffff, 1],
      ['kite', 0xffddaa, 0xffaa00, 0.8, 0x552200, 0xffffaa, 0xffff00, 0.9, 0xffdd88, 0xffaa00, 0.6, 0xffffaa, 0xffff00, 0.8, 0xffffff, 0xffff88, 1],
      ['tower', 0x221133, 0x6622aa, 0.65, 0x0a0000, 0xaa44ff, 0xaa44ff, 0.8, 0x110022, 0x440088, 0.55, 0xaa44ff, 0xaa44ff, 0.75, 0xcc66ff, 0xaa44ff, 0.95],
      ['round', 0x224400, 0x44ff00, 0.75, 0x0a2200, 0x88ff00, 0x88ff00, 0.9, 0x113300, 0x44ff00, 0.55, 0x88ff00, 0x88ff00, 0.8, 0xaaff44, 0x88ff00, 1],
      ['kite', 0x3366cc, 0x2266ff, 0.65, 0x113366, 0x88ccff, 0x4488ff, 0.7, 0x2266aa, 0x2266ff, 0.55, 0x88ccff, 0x4488ff, 0.75, 0xccffff, 0x88ddff, 0.95],
      ['round', 0xffddff, 0xff88aa, 0.55, 0x1a0000, 0xffaacc, 0xff88aa, 0.7, 0xffccdd, 0xff88aa, 0.5, 0xffaacc, 0xff88aa, 0.7, 0xffddff, 0xffaacc, 0.9],
      ['tower', 0x220044, 0x8800ff, 0.8, 0x050005, 0xaa44ff, 0xaa44ff, 0.85, 0x110033, 0x6622ff, 0.6, 0xaa44ff, 0xaa44ff, 0.8, 0xcc66ff, 0xaa44ff, 1]
    ];
    var DIM = { round: [2.0, 2.0], kite: [1.7, 2.3], tower: [1.6, 2.5] };
    // busur: lengan atas, lengan bawah (opsional), hiasan ujung
    var BS = [
      { l: [[0, 0, 0], [0.05, 0.5, -0.1], [0.1, 1.1, -0.05], [0.05, 1.6, 0.1], [0, 1.9, 0.25]], d: 'horns' },
      { l: [[0, 0, 0], [0, 0.6, -0.15], [0, 1.2, -0.25], [0, 1.8, -0.25], [0, 2.2, -0.15]] },
      { l: [[0, 0, 0], [0.1, 0.4, -0.05], [0.05, 0.9, -0.1], [0, 1.4, -0.05], [0, 1.9, 0.1]] },
      { l: [[0, 0, 0], [0, 0.5, -0.1], [0, 1.0, -0.15], [0, 1.5, -0.1], [0, 1.9, 0.1]], d: 'crystal' },
      { l: [[0, 0, 0], [0.15, 0.5, 0.05], [0.3, 1.0, 0.15], [0.25, 1.5, 0.25], [0.1, 1.9, 0.3]] },
      { l: [[0, 0, 0], [0.15, 0.5, -0.1], [0.35, 1.0, -0.2], [0.45, 1.5, -0.1], [0.4, 1.9, 0.1]], d: 'wings' },
      { l: [[0, 0, 0], [0.15, 0.4, -0.05], [-0.1, 0.8, -0.05], [0.15, 1.2, -0.05], [-0.05, 1.6, 0], [0, 1.9, 0.15]] },
      { l: [[0, 0, 0], [0.12, 0.4, -0.1], [-0.08, 0.8, -0.2], [0.12, 1.2, -0.15], [0, 1.6, 0], [0, 1.9, 0.1]] },
      { l: [[0, 0, 0], [0.1, 0.5, -0.05], [0.2, 1.2, -0.1], [0.22, 1.9, -0.05], [0.15, 2.4, 0.05]], b: [[0, 0, 0], [-0.08, -0.4, -0.05], [-0.12, -0.85, -0.1], [-0.08, -1.15, -0.05]] },
      { l: [[0, 0, 0], [0.15, 0.4, -0.1], [0.3, 0.8, -0.05], [0.35, 1.2, 0.15], [0.25, 1.6, 0.3], [0.1, 1.9, 0.35]] }
    ];

    function mulai() {
      var s = { pul: [], an: [] };
      s.mat = function (c, e, ei, op) { var o = { color: c, emissive: e || 0, emissiveIntensity: (ei || 0) * 0.55 }; if (op && op < 1) { o.transparent = true; o.opacity = op; } var m = new T.MeshLambertMaterial(o); if (ei) s.pul.push({ m: m, b: ei * 0.55 }); return m; };
      s.polos = function (c) { return new T.MeshLambertMaterial({ color: c }); };
      return s;
    }
    function M(g, mat, x, y, z, rx, ry, rz, par) { var q = new T.Mesh(g, mat); q.position.set(x || 0, y || 0, z || 0); q.rotation.set(rx || 0, ry || 0, rz || 0); if (par) par.add(q); return q; }
    function ekstrusi(sh, d) { var g = new T.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, steps: 1 }); g.translate(0, 0, -d / 2); return g; }
    function selesai(s, g, part) {
      return { g: g, part: part, anim: function (t) { var k = 0.85 + Math.sin(t * 2.5) * 0.15, i; for (i = 0; i < s.pul.length; i++) s.pul[i].m.emissiveIntensity = s.pul[i].b * k; for (i = 0; i < s.an.length; i++) s.an[i](t); } };
    }

    // ----- pedang -----
    function pedang(i) {
      var d = PD[i], s = mulai(), g = new T.Group(), w = d[3], l = d[4], c = d[5], sh = new T.Shape(), n = 24, k, t;
      sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0);
      for (k = 1; k <= n; k++) { t = k / n; sh.lineTo(w / 2 + c * t * t, t * l); }
      sh.lineTo(c, l + 0.4);
      for (k = n; k >= 0; k--) { t = k / n; sh.lineTo(-w / 2 + c * t * t, t * l); }
      sh.closePath();
      M(ekstrusi(sh, 0.06), s.mat(d[0], d[1], d[2], d[6]), 0, 0.05, 0, 0, 0, 0, g).scale.set(1.6, 1, 1.5);
      M(new T.BoxGeometry(0.8, 0.15, 0.22), s.mat(d[7], d[8], d[9]), 0, 0, 0, 0, 0, 0, g);
      M(new T.CylinderGeometry(0.08, 0.09, 1.2, 10), s.polos(d[10]), 0, -0.6, 0, 0, 0, 0, g);
      M(new T.SphereGeometry(0.14, 10, 8), s.mat(d[11], d[12], d[13]), 0, -1.3, 0, 0, 0, 0, g);
      g.scale.setScalar(0.42); g.position.y = 0.25; g.rotation.y = Math.PI / 2;
      var o = new T.Group(); o.add(g); return selesai(s, o, PART[i]);
    }

    // ----- tombak -----
    function kepalaTombak(i, s, tip, trim, glow) {
      var g = new T.Group(), q, a, sg, N, L, sh, k, t, w, cur;
      function Mi(geo, mat, x, y, z, rx, ry, rz) { return M(geo, mat, x, y, z, rx, ry, rz, g); }
      if (i === 0) {
        N = 26; L = 1.9; sh = new T.Shape(); sh.moveTo(0, 0);
        for (k = 1; k <= N; k++) { t = k / N; w = 0.24 * (1 - 0.5 * t) * (0.55 + 0.45 * Math.sin(t * Math.PI * 5)); sh.lineTo(w, t * L); }
        sh.lineTo(0, L + 0.45);
        for (k = N; k >= 1; k--) { t = k / N; w = 0.24 * (1 - 0.5 * t) * (0.55 + 0.45 * Math.sin(t * Math.PI * 5)); sh.lineTo(-w, t * L); }
        sh.closePath(); Mi(ekstrusi(sh, 0.07), tip);
        Mi(new T.ConeGeometry(0.09, 0.5, 6), trim, -0.28, 0.15, 0, 0, 0, 0.9); Mi(new T.ConeGeometry(0.09, 0.5, 6), trim, 0.28, 0.15, 0, 0, 0, -0.9); Mi(new T.SphereGeometry(0.09, 8, 8), glow, 0, 0.08, 0.06);
      } else if (i === 1) {
        Mi(new T.ConeGeometry(0.06, 2.8, 4), tip, 0, 1.4, 0, 0, Math.PI / 4, 0); Mi(new T.TorusGeometry(0.14, 0.03, 6, 14), trim, 0, 0.05, 0, Math.PI / 2, 0, 0); Mi(new T.OctahedronGeometry(0.1, 0), glow, 0, 0.25, 0);
      } else if (i === 2) {
        Mi(new T.CylinderGeometry(0.055, 0.055, 1.6, 4), tip, 0, 0.85, 0, 0, Math.PI / 4, 0);
        for (k = 0; k < 4; k++) Mi(new T.TorusGeometry(0.085, 0.02, 6, 12), glow, 0, 0.25 + k * 0.4, 0, Math.PI / 2, 0, 0);
        Mi(new T.ConeGeometry(0.065, 0.55, 4), tip, 0, 1.9, 0, 0, Math.PI / 4, 0); Mi(new T.BoxGeometry(0.2, 0.1, 0.2), trim, 0, 0.05, 0);
      } else if (i === 3) {
        Mi(new T.ConeGeometry(0.22, 1.5, 6), tip, 0, 0.85, 0); Mi(new T.ConeGeometry(0.22, 0.45, 6), tip, 0, -0.05, 0, Math.PI, 0, 0);
        var pc = []; for (k = 0; k < 3; k++) { q = Mi(new T.OctahedronGeometry(0.11, 0), glow, 0, 0.9, 0); pc.push([q, k * Math.PI * 2 / 3, 0.9 + k * 0.35]); }
        s.an.push(function (tt) { pc.forEach(function (p) { var aa = p[1] + tt * 1.5; p[0].position.set(0.45 * Math.cos(aa), p[2] + Math.sin(tt * 2 + p[1]) * 0.15, 0.45 * Math.sin(aa)); p[0].rotation.set(tt * 1.5, tt * 2, 0); }); });
      } else if (i === 4) {
        sh = new T.Shape(); sh.moveTo(0, 0); sh.bezierCurveTo(0.6, -0.12, 1.2, 0.12, 1.68, 0.96); sh.bezierCurveTo(1.2, 0.48, 0.6, 0.18, 0.06, 0.14); sh.closePath();
        Mi(ekstrusi(sh, 0.07), tip, 0, 0.1, 0); Mi(new T.CylinderGeometry(0.09, 0.1, 0.22, 8), trim, 0, 0.1, 0); Mi(new T.BoxGeometry(0.18, 0.18, 0.12), glow, 0.25, 0.25, 0);
      } else if (i === 5) {
        Mi(new T.ConeGeometry(0.06, 1.6, 6), tip, 0, 0.85, 0);
        [-1, 1].forEach(function (sgn) {
          cur = new T.CatmullRomCurve3([new T.Vector3(0, 0, 0), new T.Vector3(sgn * 0.35, 0.15, 0), new T.Vector3(sgn * 0.42, 0.55, 0), new T.Vector3(sgn * 0.37, 1.05, 0), new T.Vector3(sgn * 0.32, 1.45, 0)]);
          Mi(new T.TubeGeometry(cur, 16, 0.055, 6, false), tip); Mi(new T.ConeGeometry(0.06, 0.35, 6), tip, sgn * 0.32, 1.65, 0);
        });
        Mi(new T.BoxGeometry(0.95, 0.09, 0.14), trim, 0, 0.05, 0); Mi(new T.SphereGeometry(0.11, 8, 8), glow, 0, 0.12, 0.08);
      } else if (i === 6) {
        N = 36; L = 1.6; var pts = []; for (k = 0; k <= N; k++) { t = k / N; pts.push({ y: t * L, x: 0.22 * Math.sin(t * Math.PI * 3), w: 0.15 * (1 - 0.4 * t) }); }
        sh = new T.Shape(); sh.moveTo(pts[0].x + pts[0].w, 0); for (k = 1; k <= N; k++) sh.lineTo(pts[k].x + pts[k].w, pts[k].y); sh.lineTo(pts[N].x, pts[N].y + 0.35); for (k = N; k >= 0; k--) sh.lineTo(pts[k].x - pts[k].w, pts[k].y); sh.closePath();
        Mi(ekstrusi(sh, 0.05), tip);
        [-1, 1].forEach(function (sgn) { Mi(new T.ConeGeometry(0.04, 0.38, 5), tip, pts[N].x + sgn * 0.09, pts[N].y + 0.28, 0, 0, 0, -sgn * 0.35); });
        Mi(new T.TorusGeometry(0.15, 0.045, 6, 14), tip, 0, 0.05, 0, Math.PI / 2, 0, 0); Mi(new T.SphereGeometry(0.065, 8, 8), glow, 0, 0.06, 0.08);
      } else if (i === 7) {
        Mi(new T.CylinderGeometry(0.06, 0.06, 0.6, 4), tip, 0, 0.35, 0, 0, Math.PI / 4, 0); Mi(new T.ConeGeometry(0.09, 0.55, 4), tip, 0, 0.95, 0, 0, Math.PI / 4, 0);
        [-1, 1].forEach(function (sgn) { Mi(new T.ConeGeometry(0.055, 0.38, 4), tip, sgn * 0.12, 0.55, 0, 0, 0, -sgn * 2.36); });
        Mi(new T.TorusGeometry(0.1, 0.025, 6, 14), trim, 0, 0.08, 0, Math.PI / 2, 0, 0); Mi(new T.SphereGeometry(0.07, 8, 8), glow, 0, 0.65, 0.1);
      } else if (i === 8) {
        sh = new T.Shape(); sh.moveTo(0, 0); sh.bezierCurveTo(0.02, 0.5, 0.02, 1.2, 0.1, 1.7); sh.lineTo(0.35, 2.05); sh.bezierCurveTo(0.4, 1.5, 0.3, 0.8, 0.1, 0); sh.closePath();
        Mi(ekstrusi(sh, 0.05), tip); Mi(new T.CylinderGeometry(0.085, 0.095, 0.16, 8), trim, 0, 0.08, 0); Mi(new T.CircleGeometry(0.08, 5), glow, 0.12, 0.25, 0.06);
      } else {
        sh = new T.Shape(); sh.moveTo(-0.12, 0); sh.lineTo(0.12, 0); N = 8; L = 1.8;
        for (k = 1; k <= N; k++) { t = k / N; w = 0.18 * (1 - 0.3 * t); sh.lineTo(w, t * L - 0.05); if (k < N) sh.lineTo(w * 0.7, t * L); }
        sh.lineTo(0, L + 0.35);
        for (k = N; k >= 1; k--) { t = k / N; w = 0.18 * (1 - 0.3 * t); if (k < N) sh.lineTo(-w * 0.7, t * L); sh.lineTo(-w, t * L - 0.05); }
        sh.closePath(); Mi(ekstrusi(sh, 0.07), tip);
        var rg = []; for (k = 0; k < 3; k++) { var gr = new T.Group(); M(new T.TorusGeometry(0.32 + k * 0.05, 0.025, 6, 22, Math.PI * 1.5), glow, 0, 0, 0, Math.PI / 2, 0, 0, gr); gr.position.y = 0.75 + k * 0.42; g.add(gr); rg.push([gr, k * 2.09, gr.position.y]); }
        s.an.push(function (tt) { rg.forEach(function (r) { r[0].rotation.y = tt * 1.2 + r[1]; r[0].position.y = r[2] + Math.sin(tt * 2 + r[1]) * 0.08; }); });
      }
      return g;
    }
    function tombak(i) {
      var p = PAL[i], s = mulai(), g = new T.Group(), tip = s.mat(p[0], p[1], p[2], OPAK[i]), trim = s.mat(p[3], p[4], p[5]), glow = s.mat(p[6], p[7], p[8]);
      M(new T.CylinderGeometry(0.055, 0.065, 2.6, 8), s.polos(p[9]), 0, -1.3, 0, 0, 0, 0, g); M(new T.ConeGeometry(0.065, 0.28, 8), trim, 0, -2.65, 0, Math.PI, 0, 0, g);
      g.add(kepalaTombak(i, s, tip, trim, glow)); g.scale.setScalar(0.55); g.position.y = 0.9;
      var o = new T.Group(); o.add(g); return selesai(s, o, PART[i]);
    }

    // ----- palu + perisai -----
    function perisaiGeo(tp) {
      var d = DIM[tp], hw = d[0] / 2, hh = d[1] / 2, sh = new T.Shape(), k, a;
      if (tp === 'round') { for (k = 0; k <= 32; k++) { a = k / 32 * Math.PI * 2; if (k) sh.lineTo(Math.cos(a) * hw, Math.sin(a) * hh); else sh.moveTo(hw, 0); } sh.closePath(); }
      else if (tp === 'kite') { sh.moveTo(-hw, hh); sh.lineTo(hw, hh); sh.lineTo(hw, -hh * 0.2); sh.quadraticCurveTo(hw * 0.6, -hh * 0.7, 0, -hh); sh.quadraticCurveTo(-hw * 0.6, -hh * 0.7, -hw, -hh * 0.2); sh.closePath(); }
      else { sh.moveTo(-hw, -hh); sh.lineTo(hw, -hh); sh.lineTo(hw, hh - hw); for (k = 1; k <= 16; k++) { a = Math.PI * k / 16; sh.lineTo(Math.cos(a) * hw, hh - hw + Math.sin(a) * hw); } sh.closePath(); }
      var g = new T.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 }); g.translate(0, 0, -0.05); g.center(); return g;
    }
    function palu(i) {
      var d = PL[i], s = mulai(), g = new T.Group(), head = s.mat(d[1], d[2], d[3]), trim = s.mat(d[5], d[6], d[7]);
      M(new T.CylinderGeometry(0.09, 0.11, 2.4, 10), s.polos(d[4]), 0, -0.3, 0, 0, 0, 0, g);
      M(new T.BoxGeometry(1.4, 0.85, 0.75), head, 0, 1.0, 0, 0, 0, 0, g);
      M(new T.BoxGeometry(1.44, 0.12, 0.79), trim, 0, 0.7, 0, 0, 0, 0, g); M(new T.BoxGeometry(1.44, 0.12, 0.79), trim, 0, 1.3, 0, 0, 0, 0, g);
      M(new T.ConeGeometry(0.14, 0.38, 6), trim, -0.88, 1.0, 0, 0, 0, Math.PI / 2, g); M(new T.ConeGeometry(0.14, 0.38, 6), trim, 0.88, 1.0, 0, 0, 0, -Math.PI / 2, g);
      M(new T.SphereGeometry(0.15, 8, 8), trim, 0, -1.55, 0, 0, 0, 0, g);
      g.scale.setScalar(0.55); g.position.y = 0.7; g.rotation.y = Math.PI / 2;
      var o = new T.Group(); o.add(g);
      var ps = new T.Group(), body = s.mat(d[8], d[9], d[10]), tepi = s.mat(d[11], d[12], d[13]), boss = s.mat(d[14], d[15], d[16]);
      M(perisaiGeo(d[0]), [body, tepi], 0, 0, 0, 0, 0, 0, ps); var bq = M(new T.SphereGeometry(0.3, 12, 10), boss, 0, 0, 0.1, 0, 0, 0, ps); bq.scale.z = 0.5; ps.scale.setScalar(0.4);
      var r = selesai(s, o, PART[i]); r.perisai = ps; return r;
    }

    // ----- busur + panah -----
    function kepalaPanah(i, s, tip, trim, glow) {
      var g = new T.Group(), sh, k, t, w, N, L, cur;
      function Mi(geo, mat, x, y, z, rx, ry, rz) { return M(geo, mat, x, y, z, rx, ry, rz, g); }
      if (i === 0) {
        N = 20; L = 0.95; sh = new T.Shape(); sh.moveTo(0, 0);
        for (k = 1; k <= N; k++) { t = k / N; w = 0.19 * (1 - 0.55 * t) * (0.55 + 0.45 * Math.sin(t * Math.PI * 5)); sh.lineTo(w, t * L); }
        sh.lineTo(0, L + 0.32);
        for (k = N; k >= 1; k--) { t = k / N; w = 0.19 * (1 - 0.55 * t) * (0.55 + 0.45 * Math.sin(t * Math.PI * 5)); sh.lineTo(-w, t * L); }
        sh.closePath(); Mi(ekstrusi(sh, 0.055), tip); Mi(new T.ConeGeometry(0.055, 0.28, 6), trim, -0.16, 0.1, 0, 0, 0, 0.9); Mi(new T.ConeGeometry(0.055, 0.28, 6), trim, 0.16, 0.1, 0, 0, 0, -0.9);
      } else if (i === 1) {
        Mi(new T.ConeGeometry(0.045, 1.2, 4), tip, 0, 0.6, 0, 0, Math.PI / 4, 0); Mi(new T.TorusGeometry(0.09, 0.022, 6, 12), trim, 0, 0.02, 0, Math.PI / 2, 0, 0); Mi(new T.OctahedronGeometry(0.07, 0), glow, 0, 0.2, 0);
      } else if (i === 2) {
        Mi(new T.CylinderGeometry(0.04, 0.04, 0.55, 4), tip, 0, 0.28, 0, 0, Math.PI / 4, 0);
        for (k = 0; k < 3; k++) Mi(new T.TorusGeometry(0.065, 0.018, 6, 10), glow, 0, 0.18 + k * 0.18, 0, Math.PI / 2, 0, 0);
        Mi(new T.ConeGeometry(0.055, 0.35, 4), tip, 0, 0.72, 0, 0, Math.PI / 4, 0); Mi(new T.BoxGeometry(0.13, 0.06, 0.13), trim, 0, 0.03, 0);
      } else if (i === 3) {
        var cq = Mi(new T.OctahedronGeometry(0.2, 0), tip, 0, 0.55, 0); cq.scale.set(1, 2.8, 1); Mi(new T.OctahedronGeometry(0.075, 0), glow, 0.28, 0.6, 0);
      } else if (i === 4) {
        sh = new T.Shape(); sh.moveTo(0, 0); sh.bezierCurveTo(0.45, -0.05, 0.85, 0.15, 1.0, 0.7); sh.bezierCurveTo(0.75, 0.35, 0.4, 0.17, 0.04, 0.1); sh.closePath();
        Mi(ekstrusi(sh, 0.045), tip); Mi(new T.CylinderGeometry(0.06, 0.065, 0.1, 8), trim, 0, 0.05, 0); Mi(new T.BoxGeometry(0.1, 0.1, 0.07), glow, 0.16, 0.14, 0);
      } else if (i === 5) {
        Mi(new T.ConeGeometry(0.04, 0.85, 6), tip, 0, 0.42, 0);
        [-1, 1].forEach(function (sg) { cur = new T.CatmullRomCurve3([new T.Vector3(0, 0, 0), new T.Vector3(sg * 0.18, 0.08, 0), new T.Vector3(sg * 0.22, 0.32, 0), new T.Vector3(sg * 0.19, 0.65, 0)]); Mi(new T.TubeGeometry(cur, 12, 0.032, 6, false), tip); Mi(new T.ConeGeometry(0.035, 0.2, 6), tip, sg * 0.19, 0.75, 0); });
        Mi(new T.BoxGeometry(0.5, 0.06, 0.09), trim, 0, 0.02, 0); Mi(new T.SphereGeometry(0.055, 8, 8), glow, 0, 0.07, 0.05);
      } else if (i === 6) {
        N = 24; L = 0.75; var pt = []; for (k = 0; k <= N; k++) { t = k / N; pt.push({ y: t * L, x: 0.1 * Math.sin(t * Math.PI * 3), w: 0.07 * (1 - 0.4 * t) }); }
        sh = new T.Shape(); sh.moveTo(pt[0].x + pt[0].w, 0); for (k = 1; k <= N; k++) sh.lineTo(pt[k].x + pt[k].w, pt[k].y); sh.lineTo(pt[N].x, pt[N].y + 0.24); for (k = N; k >= 0; k--) sh.lineTo(pt[k].x - pt[k].w, pt[k].y); sh.closePath();
        Mi(ekstrusi(sh, 0.04), tip); [-1, 1].forEach(function (sg) { Mi(new T.ConeGeometry(0.026, 0.22, 5), tip, pt[N].x + sg * 0.055, pt[N].y + 0.18, 0, 0, 0, -sg * 0.35); });
        Mi(new T.TorusGeometry(0.08, 0.028, 6, 12), tip, 0, 0.04, 0, Math.PI / 2, 0, 0);
      } else if (i === 7) {
        Mi(new T.CylinderGeometry(0.04, 0.04, 0.4, 4), tip, 0, 0.22, 0, 0, Math.PI / 4, 0); Mi(new T.ConeGeometry(0.06, 0.38, 4), tip, 0, 0.62, 0, 0, Math.PI / 4, 0);
        [-1, 1].forEach(function (sg) { Mi(new T.ConeGeometry(0.038, 0.24, 4), tip, sg * 0.08, 0.36, 0, 0, 0, -sg * 2.36); });
        Mi(new T.TorusGeometry(0.07, 0.018, 6, 12), trim, 0, 0.04, 0, Math.PI / 2, 0, 0); Mi(new T.SphereGeometry(0.045, 8, 8), glow, 0, 0.43, 0.06);
      } else if (i === 8) {
        sh = new T.Shape(); sh.moveTo(0, 0); sh.bezierCurveTo(0.22, 0.2, 0.25, 0.6, 0.08, 0.95); sh.lineTo(0, 1.05); sh.lineTo(-0.08, 0.95); sh.bezierCurveTo(-0.25, 0.6, -0.22, 0.2, 0, 0); sh.closePath();
        Mi(ekstrusi(sh, 0.035), tip); Mi(new T.CylinderGeometry(0.055, 0.065, 0.09, 8), trim, 0, 0.04, 0); Mi(new T.CircleGeometry(0.055, 5), glow, 0, 0.35, 0.045);
      } else {
        sh = new T.Shape(); sh.moveTo(-0.08, 0); sh.lineTo(0.08, 0); N = 5; L = 0.95;
        for (k = 1; k <= N; k++) { t = k / N; w = 0.11 * (1 - 0.3 * t); sh.lineTo(w, t * L - 0.04); if (k < N) sh.lineTo(w * 0.7, t * L); }
        sh.lineTo(0, L + 0.22);
        for (k = N; k >= 1; k--) { t = k / N; w = 0.11 * (1 - 0.3 * t); if (k < N) sh.lineTo(-w * 0.7, t * L); sh.lineTo(-w, t * L - 0.04); }
        sh.closePath(); Mi(ekstrusi(sh, 0.045), tip); Mi(new T.TorusGeometry(0.16, 0.016, 6, 22, Math.PI * 1.5), glow, 0, 0.55, 0, Math.PI / 2, 0, 0);
      }
      return g;
    }
    function busur(i) {
      var p = PAL[i], d = BS[i], s = mulai(), g = new T.Group(), tip = s.mat(p[0], p[1], p[2]), trim = s.mat(p[3], p[4], p[5]), glow = s.mat(p[6], p[7], p[8]);
      var kayu = s.polos(p[9]), tali = new T.MeshLambertMaterial({ color: p[10], emissive: p[10], emissiveIntensity: 0.3 }), bulu = new T.MeshLambertMaterial({ color: i === 0 ? 0xff5522 : PART[i], emissive: PART[i], emissiveIntensity: 0.25, side: T.DoubleSide });
      function titik(a) { return a.map(function (q) { return new T.Vector3(q[0], q[1], -q[2]); }); }
      var atas = titik(d.l), bawah = d.b ? titik(d.b) : atas.map(function (q) { return new T.Vector3(q.x, -q.y, q.z); });
      M(new T.TubeGeometry(new T.CatmullRomCurve3(atas), 36, 0.13, 6, false), tip, 0, 0, 0, 0, 0, 0, g); M(new T.TubeGeometry(new T.CatmullRomCurve3(bawah), 36, 0.13, 6, false), tip, 0, 0, 0, 0, 0, 0, g);
      M(new T.CylinderGeometry(0.16, 0.16, 0.5, 10), trim, 0, 0, 0, 0, 0, 0, g);
      var uT = atas[atas.length - 1], uB = bawah[bawah.length - 1];
      [uT, uB].forEach(function (q, n) {
        M(new T.SphereGeometry(0.1, 8, 6), trim, q.x, q.y, q.z, 0, 0, 0, g);
        if (d.d === 'horns') M(new T.ConeGeometry(0.1, 0.4, 6), trim, q.x, q.y + (n ? -0.2 : 0.2), q.z - 0.1, n ? 0.5 : -0.5, 0, 0, g);
        else if (d.d === 'crystal') M(new T.OctahedronGeometry(0.15, 0), glow, q.x, q.y, q.z, 0, 0, 0, g);
        else if (d.d === 'wings') { var ws = new T.Shape(); ws.moveTo(0, 0); ws.bezierCurveTo(0.3, 0.15, 0.45, 0.4, 0.4, 0.7); ws.bezierCurveTo(0.25, 0.45, 0.1, 0.25, 0, 0.1); ws.closePath(); M(ekstrusi(ws, 0.04), trim, q.x, q.y, q.z, 0, n ? Math.PI : 0, (n ? -1 : 1) * 0.4, g); }
      });
      var dir = new T.Vector3().subVectors(uB, uT), len = dir.length(), mid = new T.Vector3().addVectors(uT, uB).multiplyScalar(0.5), st = M(new T.CylinderGeometry(0.03, 0.03, len, 5), tali, mid.x, mid.y, mid.z, 0, 0, 0, g);
      st.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.clone().normalize());
      // panah terpasang di tali, mengarah ke depan (+z)
      var tt = (0 - uT.y) / (uB.y - uT.y), nock = new T.Vector3().lerpVectors(uT, uB, tt), ar = new T.Group();
      M(new T.CylinderGeometry(0.05, 0.05, 1.0, 6), kayu, 0, 0, 0.5, Math.PI / 2, 0, 0, ar);
      var fs = new T.Shape(); fs.moveTo(0, 0); fs.lineTo(0.25, 0.04); fs.lineTo(0.25, 0.28); fs.lineTo(0, 0.24); fs.closePath(); var fg = new T.ShapeGeometry(fs);
      for (var f = 0; f < 3; f++) { var fw = new T.Group(); fw.rotation.z = f * Math.PI * 2 / 3; M(fg, bulu, 0, 0, 0.08, 0, -Math.PI / 2, 0, fw); ar.add(fw); }
      var kh = kepalaPanah(i, s, tip, trim, glow); kh.position.z = 1.0; kh.rotation.x = Math.PI / 2; kh.scale.setScalar(0.72); ar.add(kh);
      ar.position.copy(nock); g.add(ar); g.scale.setScalar(0.36); g.position.y = 0.4;
      var o = new T.Group(); o.add(g); return selesai(s, o, PART[i]);
    }
    var FN = { pedang: pedang, tombak: tombak, palu: palu, busur: busur };
    return { NAMA: NAMA, TEMA: TEMA, PART: PART, ada: function (j) { return !!FN[j]; }, bangun: function (j, i) { return FN[j](i); } };
  })();
  function isiTameng(B) {
    [[0.72, 0.86, 0.12, 0, 0, 0, 0x334155], [0.78, 0.1, 0.16, 0, 0.4, 0, 0xcbd5e1], [0.78, 0.1, 0.16, 0, -0.4, 0, 0xcbd5e1], [0.1, 0.86, 0.16, -0.35, 0, 0, 0xcbd5e1], [0.1, 0.86, 0.16, 0.35, 0, 0, 0xcbd5e1], [0.24, 0.24, 0.18, 0, 0, 0.07, 0xe2e8f0]].forEach(function (q) { B(q[0], q[1], q[2], q[6], q[3], q[4], q[5]); });
  }
  // bentuk bilah: [panjang, setengah lebar, tebal, ruas, lebar(t), lengkung(t)]
  function bltRuncing(s) { return function (t) { return t < s ? 1 : Math.max(0, (1 - t) / (1 - s)); }; }
  function bltLurus() { return 0; }
  var BLT_BENTUK = {
    stiletto: [2.4, 0.095, 0.04, 22, bltRuncing(0.94), bltLurus], dirk: [2.2, 0.145, 0.05, 22, bltRuncing(0.82), bltLurus], tanto: [2.1, 0.17, 0.055, 20, bltRuncing(0.72), bltLurus],
    kris: [2.3, 0.175, 0.055, 44, function (t) { return bltRuncing(0.9)(t) * (0.85 + 0.2 * Math.sin(t * Math.PI * 8)); }, function (t) { return 0.1 * Math.sin(t * Math.PI * 8); }],
    karambit: [1.9, 0.155, 0.05, 26, bltRuncing(0.88), function (t) { return -0.95 * t * t; }],
    kukri: [2.4, 0.235, 0.06, 24, function (t) { return bltRuncing(0.7)(t) * (0.75 + 0.45 * Math.sin(Math.PI * t)); }, function (t) { return 0.55 * t * t; }],
    leaf: [2.15, 0.21, 0.05, 22, function (t) { return bltRuncing(0.86)(t) * (0.55 + 0.55 * Math.sin(Math.PI * t)); }, bltLurus],
    bowie: [2.3, 0.24, 0.06, 22, function (t) { return t < 0.6 ? 1 : t < 0.85 ? 1 - (t - 0.6) / 0.25 * 0.8 : Math.max(0, (1 - t) / 0.15 * 0.2 + 0.2 * (1 - (t - 0.85) / 0.15)); }, bltLurus],
    push: [1.7, 0.23, 0.055, 14, function (t) { return Math.max(0.05, (1 - t) * 1.15); }, bltLurus], katar: [1.9, 0.155, 0.115, 16, bltRuncing(0.85), bltLurus],
    kunai: [2.05, 0.195, 0.048, 20, function (t) { return Math.min(1, 0.35 + 0.85 * Math.sin(Math.PI * Math.min(t * 1.05, 1))); }, bltLurus],
    curved: [2.25, 0.155, 0.052, 26, bltRuncing(0.92), function (t) { return 0.38 * t * t; }],
    hooked: [2.0, 0.18, 0.055, 26, bltRuncing(0.86), function (t) { return t < 0.75 ? 0 : -0.75 * Math.pow((t - 0.75) / 0.25, 2); }],
    needle: [2.6, 0.06, 0.032, 18, bltRuncing(0.96), bltLurus],
    jambiya: [2.1, 0.19, 0.058, 24, function (t) { return bltRuncing(0.8)(t) * (0.85 + 0.28 * Math.sin(Math.PI * t)); }, function (t) { return -0.35 * t * t; }],
    flame: [2.2, 0.185, 0.055, 34, bltRuncing(0.88), function (t) { return 0.12 * Math.sin(t * Math.PI * 6); }]
  };
  var bltGeo = {};
  function bltBilah(nama) {   // penampang wajik; dibuat sekali lalu dipakai ulang
    if (bltGeo[nama]) return bltGeo[nama];
    var b = BLT_BENTUK[nama], pos = [], idx = [], i, segs = b[3];
    for (i = 0; i <= segs; i++) {
      var t = i / segs, y = t * b[0], w = Math.max(b[4](t) * b[1], 0.001), tk = Math.max(b[2] * Math.pow(1 - t, 0.45), 0.001), cx = b[5](t);
      pos.push(cx - w, y, 0, cx, y, tk, cx + w, y, 0, cx, y, -tk);
    }
    for (i = 0; i < segs; i++) { var a = i * 4, n = a + 4; for (var k = 0; k < 4; k++) { var k2 = (k + 1) % 4; idx.push(a + k, a + k2, n + k2, a + k, n + k2, n + k); } }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return (bltGeo[nama] = g);
  }
  function bangunBelati(i) {
    var d = BELATI20[i], E = BLT_EL[d[1]];
    function mat(c, em, ei) { return new THREE.MeshPhongMaterial({ color: c, emissive: em || 0, emissiveIntensity: ei || 0, shininess: 80, specular: 0x888888, flatShading: true, side: THREE.DoubleSide }); }
    var bilah = mat(new THREE.Color(E[0]).multiplyScalar(0.85).getHex(), E[1], 0.22), logam = mat(E[2], E[1], 0.15), aksen = mat(new THREE.Color(E[2]).lerp(new THREE.Color(E[0]), 0.6).getHex()), gagang = mat(E[3]), permata = mat(E[4], E[4], 0.9);
    var satu = new THREE.Group();
    function M(geo, m, x, y, rz) { var q = new THREE.Mesh(geo, m); q.position.set(x || 0, y || 0, 0); q.rotation.z = rz || 0; satu.add(q); return q; }
    var kotak = function (w, h, t) { return new THREE.BoxGeometry(w, h, t); }, kerucut = function (r, h, n) { return new THREE.ConeGeometry(r, h, n); };
    M(bltBilah(d[2]), bilah, 0, 0.02);
    switch (d[3]) {
      case 'bar': M(kotak(0.68, 0.072, 0.12), logam); [-1, 1].forEach(function (s) { M(new THREE.SphereGeometry(0.06, 8, 6), aksen, s * 0.336); }); break;
      case 'wing': [-1, 1].forEach(function (s) { M(kotak(0.44, 0.064, 0.112), aksen, s * 0.24, 0.02, s * 0.42); }); M(new THREE.SphereGeometry(0.08, 8, 6), logam); break;
      case 'ring': M(new THREE.TorusGeometry(0.216, 0.024, 6, 18), logam); M(kotak(0.62, 0.044, 0.072), aksen); break;
      case 'spike': M(kotak(0.36, 0.064, 0.104), logam); [-1, 1].forEach(function (s) { M(kerucut(0.05, 0.3, 6), aksen, s * 0.24, 0.088, -s * 0.55); }); break;
      case 'crystal': M(new THREE.OctahedronGeometry(0.16, 0), aksen).scale.set(1.7, 0.5, 0.7); M(new THREE.OctahedronGeometry(0.08, 0), permata); break;
      case 'claw': M(kotak(0.336, 0.072, 0.112), logam); [-1, 1].forEach(function (s) { for (var k = 0; k < 2; k++) M(kerucut(0.037, 0.24, 5), aksen, s * (0.15 + k * 0.096), 0.064 + k * 0.032, -s * (0.7 + k * 0.35)); }); break;
      default: M(new THREE.CylinderGeometry(0.16, 0.16, 0.036, 14), logam); M(new THREE.CylinderGeometry(0.08, 0.08, 0.056, 12), aksen);
    }
    M(new THREE.CylinderGeometry(0.07, 0.082, 0.78, 8), gagang, 0, -0.44);
    [0, 1].forEach(function (k) { M(new THREE.TorusGeometry(0.082, 0.012, 4, 10), aksen, 0, -0.2 - k * 0.3).rotation.x = Math.PI / 2; });
    var py = -0.88;
    if (d[4] === 'orb') M(new THREE.SphereGeometry(0.102, 10, 8), logam, 0, py);
    else if (d[4] === 'gem') M(new THREE.OctahedronGeometry(0.12, 0), permata, 0, py);
    else if (d[4] === 'cube') M(kotak(0.153, 0.153, 0.153), logam, 0, py);
    else M(kerucut(0.076, 0.255, 6), logam, 0, py, Math.PI);
    M(new THREE.IcosahedronGeometry(0.06, 0), permata, 0, 0.01).position.z = 0.11;
    function pegang() { var luar = new THREE.Group(), dalam = satu.clone(); dalam.position.y = 0.18; dalam.scale.set(0.85, 0.52, 0.85); luar.add(dalam); return luar; }
    var g1 = pegang(), g2 = pegang(); g1.scale.setScalar(0.68); g2.scale.setScalar(0.68); return { g: g1, kiri: g2, part: E[0], anim: function (t) { bilah.emissiveIntensity = 0.22 + Math.sin(t * 2.2 + i) * 0.1; permata.emissiveIntensity = 0.9 + Math.sin(t * 3.4 + i) * 0.3; } };
  }
  // ---------- skin buku (Healer), tinju (Monk), dan serigala (Beast Tamer) ----------
  // warna elemen: [dasar, pendar, logam, permata]
  var SK_EL = {
    tulang: [0x4a3a26, 0x8a6a3a, 0xb0a080, 0xffe0aa], darah: [0x3a0808, 0xb00010, 0x6a1a1a, 0xff5566], es: [0x16354c, 0x1a9fff, 0x4a7a9a, 0xcaf6ff],
    bayangan: [0x140a1e, 0x8a2be2, 0x3a1a5a, 0xc06bff], api: [0x3a1206, 0xff2a00, 0x7a2a0a, 0xffd24a], hampa: [0x0a0510, 0x7a1fff, 0x1a0a2a, 0x9a3bff],
    racun: [0x1a2a0a, 0x55cc00, 0x3a4a1a, 0xdfff88], kuno: [0x2e2818, 0xa08050, 0xc8b088, 0xffeecc], petir: [0x2a2408, 0xffd400, 0x8a7a2a, 0xffffff],
    emas: [0x4a3a10, 0xffa000, 0xd0aa50, 0xfff0a0], suci: [0x5a4a20, 0xffcc66, 0xb09040, 0xfffbe0], laut: [0x0a2a33, 0x0077aa, 0x2a5a6a, 0x9ff0ff],
    kabut: [0x2a2a3a, 0x88aacc, 0x6a7a8a, 0xffffff], ungu: [0x2a0a3a, 0xaa44ff, 0x5a2a7a, 0xddaaff], angin: [0x22303a, 0x88ccff, 0x4a5a6a, 0xffffff]
  };
  // [nama, elemen, gaya, kelangkaan]
  var SKIN_KELAS = {
    buku: [
      ['Kitab Kematian', 'tulang', 'skull', 'langka'], ['Necronomicon', 'darah', 'eye', 'legenda'], ['Grimoire Helheim', 'es', 'rune', 'epik'], ['Kitab Bayangan', 'bayangan', 'eye', 'langka'], ['Tome Roh', 'hampa', 'star', 'epik'],
      ['Kitab Kutukan', 'racun', 'rune', 'langka'], ['Codex Rune', 'petir', 'rune', 'epik'], ['Kitab Tulang', 'kuno', 'skull', 'langka'], ['Codex Terkutuk', 'api', 'chains', 'epik'], ['Kitab Norns', 'emas', 'circle', 'legenda'],
      ['Tome Pembusukan', 'racun', 'clasp', 'langka'], ['Kitab Es Abadi', 'es', 'gem', 'epik'], ['Kitab Serigala', 'kabut', 'wolf', 'langka'], ['Kitab Ular Dunia', 'laut', 'serpent', 'epik'], ['Kitab Gagak', 'bayangan', 'feather', 'langka'],
      ['Kitab Malam Abadi', 'hampa', 'star', 'epik'], ['Kitab Jiwa Hilang', 'suci', 'gem', 'legenda'], ['Kitab Penghakiman', 'emas', 'circle', 'legenda'], ['Kitab Bisikan', 'ungu', 'eye', 'langka'], ['Kitab Dunia Bawah', 'darah', 'skull', 'epik']
    ],
    tinju: [
      ['Tinju Baja', 'tulang', 'plated', 'langka'], ['Buku Besi', 'petir', 'spiked', 'langka'], ['Cakar Serigala', 'kabut', 'beast', 'langka'], ['Tinju Api', 'api', 'energy', 'epik'], ['Tinju Es Abadi', 'es', 'crystal', 'epik'],
      ['Tinju Bayangan', 'bayangan', 'energy', 'epik'], ['Buku Void', 'hampa', 'rune', 'legenda'], ['Cakar Iblis', 'darah', 'claw', 'epik'], ['Tinju Suci', 'suci', 'gem', 'legenda'], ['Buku Neraka', 'api', 'skull', 'epik'],
      ['Tinju Racun', 'racun', 'claw', 'langka'], ['Buku Kuno', 'kuno', 'crystal', 'langka'], ['Tinju Emas', 'emas', 'gem', 'epik'], ['Cakar Gagak', 'hampa', 'claw', 'langka'], ['Buku Petir', 'petir', 'spiked', 'epik'],
      ['Tinju Laut', 'laut', 'rune', 'langka'], ['Buku Darah', 'darah', 'skull', 'epik'], ['Tinju Mistis', 'ungu', 'gem', 'langka'], ['Buku Tulang', 'tulang', 'plated', 'langka'], ['Cakar Naga', 'emas', 'claw', 'legenda']
    ],
    staf: [
      ['Serigala Api', 'api', 'bushy', 'epik'], ['Serigala Es', 'es', 'straight', 'epik'], ['Serigala Petir', 'petir', 'bushy', 'epik'], ['Serigala Bayangan', 'bayangan', 'straight', 'epik'], ['Serigala Darah', 'darah', 'bushy', 'langka'],
      ['Serigala Void', 'hampa', 'straight', 'legenda'], ['Serigala Racun', 'racun', 'bushy', 'langka'], ['Serigala Angin', 'angin', 'straight', 'langka'], ['Serigala Emas', 'emas', 'bushy', 'legenda'], ['Serigala Suci', 'suci', 'straight', 'legenda'],
      ['Serigala Samudra', 'laut', 'bushy', 'langka'], ['Serigala Kabut', 'kabut', 'straight', 'langka'], ['Serigala Tulang', 'tulang', 'bushy', 'langka'], ['Serigala Purba', 'kuno', 'straight', 'epik'], ['Serigala Mistis', 'ungu', 'bushy', 'epik'],
      ['Serigala Badai', 'petir', 'straight', 'langka'], ['Serigala Magma', 'api', 'straight', 'epik'], ['Serigala Gletser', 'es', 'bushy', 'langka'], ['Serigala Malam', 'bayangan', 'bushy', 'epik'], ['Serigala Kiamat', 'hampa', 'bushy', 'epik']
    ]
  };
  function skBahan(E) {
    function mat(c, em, ei) { return new THREE.MeshPhongMaterial({ color: c, emissive: em || 0, emissiveIntensity: ei || 0, shininess: 70, specular: 0x777777, flatShading: true }); }
    return { utama: mat(E[0], E[1], 0.22), logam: mat(E[2], E[1], 0.18), aksen: mat(new THREE.Color(E[2]).lerp(new THREE.Color(E[3]), 0.45).getHex()), permata: mat(E[3], E[3], 0.9) };
  }
  function skTambah(grup) { return function (geo, m, x, y, z, rx, ry, rz) { var q = new THREE.Mesh(geo, m); q.position.set(x || 0, y || 0, z || 0); q.rotation.set(rx || 0, ry || 0, rz || 0); grup.add(q); return q; }; }
  function skKotak(a, b, c) { return new THREE.BoxGeometry(a, b, c); }
  function skKerucut(r, h, n) { return new THREE.ConeGeometry(r, h, n || 8); }
  function skBola(r) { return new THREE.SphereGeometry(r, 10, 8); }
  function skCincin(r, t, busur) { return new THREE.TorusGeometry(r, t, 6, 20, busur || Math.PI * 2); }
  function skPermata(r) { return new THREE.OctahedronGeometry(r, 0); }
  function skTengkorak(M, B, x, y, z) {
    M(skBola(0.17), B.logam, x, y, z).scale.set(1, 0.9, 0.7); M(skKotak(0.13, 0.1, 0.09), B.logam, x, y - 0.15, z);
    [-1, 1].forEach(function (s) { M(skBola(0.042), B.permata, x + s * 0.055, y + 0.02, z + 0.12); }); M(skKerucut(0.024, 0.05, 4), B.logam, x, y - 0.06, z + 0.13, Math.PI);
  }
  function skAnimasi(B, i, lain) { return function (t) { B.utama.emissiveIntensity = 0.22 + Math.sin(t * 1.9 + i) * 0.1; B.permata.emissiveIntensity = 0.9 + Math.sin(t * 3.1 + i) * 0.3; if (lain) lain(t); }; }
  function bangunBuku(i) {
    var d = SKIN_KELAS.buku[i], E = SK_EL[d[1]], B = skBahan(E), g = new THREE.Group(), M = skTambah(g), W = 1.15, H = 1.7, T = 0.46, z = T / 2 + 0.025;
    var kertas = new THREE.MeshLambertMaterial({ color: 0xefe4c8 });
    M(skKotak(W, H, 0.05), B.utama, 0, 0, T / 2 - 0.025); M(skKotak(W, H, 0.05), B.utama, 0, 0, -T / 2 + 0.025);
    M(skKotak(W - 0.1, H - 0.1, T - 0.11), kertas, 0.01); M(skKotak(0.065, H, T), B.utama, -W / 2 + 0.032);
    [-0.55, 0, 0.55].forEach(function (y) { M(skKotak(0.08, 0.048, T + 0.012), B.logam, -W / 2 + 0.032, y); });
    [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(function (c) { M(skKotak(0.17, 0.17, 0.03), B.logam, c[0] * (W / 2 - 0.085), c[1] * (H / 2 - 0.085), T / 2 + 0.015); });
    var k, a;
    switch (d[2]) {
      case 'skull': skTengkorak(M, B, 0, 0.12, z + 0.05); break;
      case 'gem': M(skPermata(0.17), B.permata, 0, 0.15, z + 0.02); M(skCincin(0.24, 0.028), B.logam, 0, 0.15, z); for (k = 0; k < 4; k++) { a = k * Math.PI / 2 + Math.PI / 4; M(skBola(0.04), B.aksen, Math.cos(a) * 0.36, 0.15 + Math.sin(a) * 0.36, z); } break;
      case 'eye': M(skCincin(0.19, 0.045, Math.PI), B.logam, 0, 0.12, z); M(skCincin(0.19, 0.045, Math.PI), B.logam, 0, 0.12, z, 0, 0, Math.PI); M(skBola(0.085), B.permata, 0, 0.12, z + 0.03); break;
      case 'rune': M(skKotak(0.055, 0.56, 0.04), B.permata, 0, 0.12, z); [-1, 1].forEach(function (s) { M(skKotak(0.055, 0.32, 0.04), B.permata, s * 0.085, 0.2, z, 0, 0, -s * 0.62); }); break;
      case 'star': for (k = 0; k < 5; k++) { a = k * Math.PI * 2 / 5 + Math.PI / 2; M(skKerucut(0.05, 0.3, 4), B.permata, Math.cos(a) * 0.15, 0.12 + Math.sin(a) * 0.15, z, 0, 0, a - Math.PI / 2); } M(skCincin(0.3, 0.025), B.logam, 0, 0.12, z); break;
      case 'chains': for (k = 0; k < 7; k++) M(skCincin(0.085, 0.025), B.logam, -0.45 + k * 0.15, 0.45 - k * 0.15, z + 0.02, 0, 0, k % 2 ? 0.35 : -0.35); M(skPermata(0.12), B.permata, 0, 0, z + 0.06); break;
      case 'clasp': [-0.4, 0.4].forEach(function (y) { M(skKotak(0.24, 0.13, T + 0.04), B.logam, W / 2 - 0.08, y); M(skBola(0.045), B.permata, W / 2 - 0.08, y, z + 0.02); }); M(skPermata(0.15), B.permata, -0.05, 0.05, z); break;
      case 'circle': M(skCincin(0.29, 0.034), B.logam, 0, 0.12, z); M(skCincin(0.17, 0.024), B.permata, 0, 0.12, z + 0.015); M(skPermata(0.085), B.permata, 0, 0.12, z + 0.03); for (k = 0; k < 8; k++) { a = k * Math.PI / 4; M(skKotak(0.028, 0.11, 0.03), B.aksen, Math.cos(a) * 0.38, 0.12 + Math.sin(a) * 0.38, z, 0, 0, a - Math.PI / 2); } break;
      case 'serpent': var kurva = new THREE.CatmullRomCurve3([[-0.3, 0.42], [0.24, 0.22], [-0.22, 0], [0.3, -0.22], [-0.14, -0.44]].map(function (q) { return new THREE.Vector3(q[0], q[1], 0); })); M(new THREE.TubeGeometry(kurva, 32, 0.045, 6, false), B.logam, 0, 0, z); M(skKerucut(0.075, 0.18), B.aksen, -0.16, -0.5, z, 0, 0, 0.55); M(skBola(0.03), B.permata, -0.16, -0.47, z + 0.07); break;
      case 'feather': M(skKotak(0.038, 0.62, 0.03), B.logam, 0, 0.06, z); for (k = 0; k < 6; k++) [-1, 1].forEach(function (s) { M(skKotak(0.2 - k * 0.02, 0.026, 0.025), B.permata, s * (0.085 - k * 0.008), 0.33 - k * 0.095, z, 0, 0, s * 0.35); }); break;
      case 'wolf': M(skKerucut(0.22, 0.4, 4), B.logam, 0, 0.14, z + 0.04, 0, Math.PI / 4); [-1, 1].forEach(function (s) { M(skKerucut(0.06, 0.18, 4), B.logam, s * 0.11, 0.39, z + 0.04); M(skBola(0.032), B.permata, s * 0.07, 0.16, z + 0.16); }); break;
    }
    var luar = new THREE.Group(); g.scale.setScalar(0.52); g.position.set(0, 0.45, 0.14); luar.add(g);
    return { g: luar, part: E[3], anim: skAnimasi(B, i) };
  }
  function bangunTinju(i) {
    var d = SKIN_KELAS.tinju[i], E = SK_EL[d[1]], B = skBahan(E), satu = new THREE.Group(), M = skTambah(satu), k, x;
    M(new THREE.CylinderGeometry(0.3, 0.4, 0.62, 10), B.utama, 0, -0.42);
    [0, 1, 2].forEach(function (n) { M(skCincin(0.36 - n * 0.02, 0.055), B.aksen, 0, -0.22 - n * 0.18, 0, Math.PI / 2); });
    M(skKotak(0.9, 0.64, 0.6), B.utama, 0, 0.14);
    for (k = 0; k < 4; k++) { x = -0.29 + k * 0.193; M(skKotak(0.15, 0.16, 0.28), B.utama, x, 0.36, 0.3, -0.45); M(skBola(0.105), B.aksen, x, 0.48, 0.2); }
    M(skBola(0.15), B.utama, -0.52, 0.24, 0.18); M(skKotak(0.16, 0.14, 0.22), B.utama, -0.56, 0.1, 0.32, 0, 0, 0.35);
    switch (d[2]) {
      case 'spiked': for (k = 0; k < 4; k++) M(skKerucut(0.07, 0.34), B.aksen, -0.29 + k * 0.193, 0.66, 0.18); break;
      case 'claw': case 'beast': for (k = 0; k < 4; k++) M(skKerucut(0.072, k === 0 || k === 3 ? 0.42 : 0.52), B.aksen, -0.29 + k * 0.193, 0.56, 0.42, 0.6);
        if (d[2] === 'beast') for (k = 0; k < 7; k++) M(skKerucut(0.05, 0.18, 4), B.utama, -0.33 + k * 0.11, 0.5, -0.1 + (k % 3) * 0.08, -0.5, 0, (k % 2 - 0.5) * 0.8); break;
      case 'gem': M(skPermata(0.24), B.permata, 0, 0.18, 0.36); M(skCincin(0.28, 0.042), B.logam, 0, 0.18, 0.34); break;
      case 'rune': for (k = 0; k < 3; k++) { x = -0.28 + k * 0.28; M(skKotak(0.045, 0.32, 0.03), B.permata, x, 0.16, 0.32); M(skKotak(0.045, 0.18, 0.03), B.permata, x + (k === 2 ? -0.06 : 0.06), 0.21, 0.32, 0, 0, k === 2 ? -0.7 : 0.7); } break;
      case 'skull': skTengkorak(M, B, 0, 0.18, 0.34); break;
      case 'crystal': for (k = 0; k < 6; k++) M(skPermata(0.1), B.permata, -0.3 + k * 0.12, 0.45 + (k % 3) * 0.08, 0.12 + (k % 2) * 0.2, k * 0.4, k * 0.7, (k - 2.5) * 0.2).scale.y = 1.6 + (k % 3) * 0.4; break;
      case 'energy': for (k = 0; k < 3; k++) M(skCincin(0.58, 0.028), B.permata, 0, 0.15 + k * 0.18, 0, Math.PI / 2 + (k - 1) * 0.35, 0, k * 0.8); M(skBola(0.14), B.permata, 0, 0.15, 0.34); break;
      case 'plated': M(skKotak(0.78, 0.2, 0.44), B.aksen, 0, 0.2, 0.2); M(skKotak(0.6, 0.14, 0.4), B.logam, 0, 0.2, 0.28); for (k = 0; k < 4; k++) M(skBola(0.035), B.permata, -0.28 + k * 0.187, 0.24, 0.49); break;
    }
    function pegang(kaca) { var luar = new THREE.Group(), dalam = satu.clone(); dalam.scale.set(0.55 * kaca, 0.55, 0.55); dalam.position.set(0, 0.03, 0); dalam.rotation.set(-1.25, 0, Math.PI); luar.add(dalam); return luar; }
    return { g: pegang(1), kiri: pegang(-1), part: E[3], anim: skAnimasi(B, i) };
  }
  function bangunStaf(i) {
    var d = SKIN_KELAS.staf[i], E = SK_EL[d[1]], B = skBahan(E), g = new THREE.Group(), M = skTambah(g);
    M(skKotak(0.12, 2.3, 0.12), B.utama, 0, 0.7); M(skKotak(0.18, 0.18, 0.18), B.logam, 0, 1.55);
    [-1, 1].forEach(function (s) { M(skKotak(0.1, 0.5, 0.1), B.utama, s * 0.22, 1.95, 0, 0, 0, -s * 0.35); });
    // kepala serigala di puncak staf
    M(skKotak(0.32, 0.3, 0.3), B.logam, 0, 2.08); M(skKotak(0.18, 0.14, 0.24), B.logam, 0, 2.02, 0.24);
    [-1, 1].forEach(function (s) { M(skKerucut(0.075, 0.22, 4), B.aksen, s * 0.11, 2.32); M(skBola(0.045), B.permata, s * 0.09, 2.14, 0.16); });
    var cincin = M(skCincin(0.38, 0.022), B.permata, 0, 2.08, 0, Math.PI / 2);
    return { g: g, part: E[3], anim: skAnimasi(B, i, function (t) { cincin.rotation.z = t * 1.5; }) };
  }
  var BANGUN_KELAS = { buku: bangunBuku, tinju: bangunTinju, staf: bangunStaf };
  // 20 tongkat Penyihir: [nama, elemen, bentuk kepala, kelangkaan]
  SKIN_KELAS.tongkat = [
    ['Tongkat Bara', 'api', 'bola', 'langka'], ['Tongkat Embun Beku', 'es', 'kristal', 'langka'], ['Tongkat Kilat', 'petir', 'trisula', 'epik'], ['Tongkat Bulan Gelap', 'bayangan', 'sabit', 'epik'], ['Tongkat Lubang Hitam', 'hampa', 'cincin', 'legenda'],
    ['Tongkat Bisa Ular', 'racun', 'bola', 'langka'], ['Tongkat Tengkorak', 'tulang', 'tengkorak', 'langka'], ['Tongkat Surya', 'emas', 'matahari', 'legenda'], ['Tongkat Malaikat', 'suci', 'sayap', 'legenda'], ['Tongkat Pasang Laut', 'laut', 'trisula', 'langka'],
    ['Tongkat Kabut', 'kabut', 'sabit', 'langka'], ['Tongkat Nujum', 'ungu', 'kristal', 'epik'], ['Tongkat Angin Puyuh', 'angin', 'cincin', 'langka'], ['Tongkat Tetua', 'kuno', 'sayap', 'langka'], ['Tongkat Darah', 'darah', 'tengkorak', 'epik'],
    ['Tongkat Meteor', 'api', 'matahari', 'epik'], ['Tongkat Aurora', 'es', 'cincin', 'epik'], ['Tongkat Guntur', 'petir', 'bola', 'epik'], ['Tongkat Gerhana', 'bayangan', 'matahari', 'langka'], ['Tongkat Semesta', 'hampa', 'sayap', 'legenda']
  ];
  function bangunTongkat(i) {
    var d = SKIN_KELAS.tongkat[i], E = SK_EL[d[1]], B = skBahan(E), g = new THREE.Group(), M = skTambah(g), putar = new THREE.Group(), R = skTambah(putar), k, a, y = 1.75;
    M(new THREE.CylinderGeometry(0.045, 0.06, 2.0, 8), B.utama, 0, 0.5); [-0.35, 0.2, 1.35].forEach(function (h) { M(skCincin(0.075, 0.022), B.logam, 0, h, 0, Math.PI / 2); });
    putar.position.y = y; g.add(putar);
    switch (d[2]) {
      case 'bola': M(skBola(0.2), B.permata, 0, y); M(skCincin(0.27, 0.025), B.logam, 0, y); break;
      case 'kristal': M(skPermata(0.2), B.permata, 0, y + 0.08).scale.y = 1.9; [-1, 1].forEach(function (s) { M(skPermata(0.1), B.aksen, s * 0.18, y - 0.12, 0, 0, 0, -s * 0.5).scale.y = 1.8; }); break;
      case 'trisula': [-0.2, 0, 0.2].forEach(function (x) { M(skKerucut(0.06, x ? 0.4 : 0.55, 6), B.permata, x, y + (x ? 0.12 : 0.2)); }); M(skKotak(0.52, 0.08, 0.1), B.logam, 0, y - 0.12); break;
      case 'sabit': M(skCincin(0.3, 0.05, Math.PI * 1.3), B.logam, 0, y + 0.1, 0, 0, 0, Math.PI * 0.85); M(skBola(0.1), B.permata, 0, y + 0.1); break;
      case 'cincin': M(skBola(0.12), B.permata, 0, y); R(skCincin(0.3, 0.028), B.logam, 0, 0, 0, Math.PI / 2.6); R(skCincin(0.36, 0.018), B.permata, 0, 0, 0, -Math.PI / 3, Math.PI / 4); break;
      case 'tengkorak': skTengkorak(M, B, 0, y + 0.05, 0); [-1, 1].forEach(function (s) { M(skKerucut(0.05, 0.3, 6), B.aksen, s * 0.18, y + 0.22, 0, 0, 0, -s * 0.6); }); break;
      case 'matahari': M(skBola(0.15), B.permata, 0, y); M(skCincin(0.23, 0.03), B.logam, 0, y); for (k = 0; k < 8; k++) { a = k * Math.PI / 4; R(skKerucut(0.045, 0.2, 4), B.aksen, Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0, 0, 0, a - Math.PI / 2); } break;
      case 'sayap': M(skPermata(0.16), B.permata, 0, y); [-1, 1].forEach(function (s) { for (k = 0; k < 3; k++) M(skKotak(0.36 - k * 0.07, 0.07, 0.05), B.logam, s * (0.27 - k * 0.02), y + 0.14 - k * 0.1, 0, 0, 0, s * (0.55 - k * 0.15)); }); break;
    }
    var pecahan = []; for (k = 0; k < 2 + i % 3; k++) pecahan.push(M(skPermata(0.05), B.permata));
    return { g: g, part: E[3], anim: skAnimasi(B, i, function (t) { putar.rotation.z = t * 0.9; pecahan.forEach(function (q, n) { var w = t * 1.8 + n * Math.PI * 2 / pecahan.length; q.position.set(Math.cos(w) * 0.42, y - 0.2 + Math.sin(t * 2 + n) * 0.12, Math.sin(w) * 0.42); }); }) };
  }
  BANGUN_KELAS.tongkat = bangunTongkat;
  // skin ke 11-20 pedang, tombak, palu, busur: [nama, elemen]
  var VARIAN = {
    pedang: [['Pedang Darah Rembulan', 'darah'], ['Claymore Purba', 'kuno'], ['Pedang Badai', 'petir'], ['Rapier Embun', 'es'], ['Pedang Hantu Kabut', 'kabut'], ['Pedang Raja Emas', 'emas'], ['Bilah Nujum', 'ungu'], ['Pedang Tulang Naga', 'tulang'], ['Pedang Angin Timur', 'angin'], ['Pedang Fajar Suci', 'suci']],
    tombak: [['Tombak Darah', 'darah'], ['Lembing Purba', 'kuno'], ['Tombak Halilintar', 'petir'], ['Tombak Gletser', 'es'], ['Tombak Arwah', 'kabut'], ['Tombak Kaisar', 'emas'], ['Tombak Mistis', 'ungu'], ['Tombak Tulang', 'tulang'], ['Tombak Topan', 'angin'], ['Tombak Malaikat', 'suci']],
    palu: [['Palu Darah Titan', 'darah'], ['Godam Purba', 'kuno'], ['Palu Halilintar', 'petir'], ['Palu Gletser', 'es'], ['Palu Kabut Kelam', 'kabut'], ['Godam Raja Emas', 'emas'], ['Palu Nujum', 'ungu'], ['Palu Tulang Raksasa', 'tulang'], ['Palu Topan', 'angin'], ['Palu Pengadilan Suci', 'suci']],
    busur: [['Busur Darah', 'darah'], ['Busur Purba', 'kuno'], ['Busur Halilintar', 'petir'], ['Busur Gletser', 'es'], ['Busur Arwah', 'kabut'], ['Busur Emas Kaisar', 'emas'], ['Busur Mistis', 'ungu'], ['Busur Tulang', 'tulang'], ['Busur Angin Utara', 'angin'], ['Busur Seraphim', 'suci']]
  };
  // bentuk dasar skin 1-10 diwarnai ulang dan diberi kristal melayang
  function bangunVarian(j, i) {
    var v = VARIAN[j][i - 10], E = SK_EL[v[1]], o = SKN.bangun(j, (i - 7) % 10), warnaBaru = new THREE.Color(E[2]).lerp(new THREE.Color(E[3]), 0.35), terang = new THREE.Color(E[1]), sudah = [];
    [o.g, o.kiri, o.perisai].forEach(function (akar) { if (akar) akar.traverse(function (q) { var m = q.material; if (!q.isMesh || !m || !m.color || sudah.indexOf(m) >= 0) return; sudah.push(m); m.color.lerp(warnaBaru, 0.8); if (m.emissive && m.emissive.getHex()) m.emissive.copy(terang); }); });
    var kr = new THREE.MeshBasicMaterial({ color: E[3] }), M = skTambah(o.g), inti = [], k, y = j === 'busur' ? 0.4 : j === 'tombak' ? 1.6 : 0.9, lama = o.anim;
    for (k = 0; k < 2 + i % 3; k++) inti.push(M(skPermata(0.055 + (i % 2) * 0.02), kr));
    o.anim = function (t) { if (lama) lama(t); inti.forEach(function (q, n) { var w = t * (1.4 + (i % 4) * 0.3) + n * Math.PI * 2 / inti.length; q.position.set(Math.cos(w) * 0.42, y + Math.sin(t * 2.2 + n * 2) * 0.22, Math.sin(w) * 0.42); q.rotation.y = w; }); };
    o.part = E[3]; return o;
  }
  function skinSrg() { var b = P && P.pakai ? KAT[P.pakai.senjata] : null; return b && b.untuk === 'staf' && b.sk >= 0 ? b.sk : -1; }
  // warnai serigala pendamping sesuai skin dan siapkan hiasan mode mengamuk (aktif saat Raja Hutan)
  function hiasKawanSrg(g) {
    var sk = skinSrg(); if (sk < 0) return { sk: sk, amuk: null, mata: [] };
    var d = SKIN_KELAS.staf[sk], E = SK_EL[d[1]], badan = new THREE.Color(E[2]).lerp(new THREE.Color(E[1]), 0.35), mata = [];
    g.traverse(function (o) {
      if (!o.isMesh) return; var h = o.material.color.getHex();
      o.material = o.material.clone();
      if (h === 0x8a8f98) o.material.color.copy(badan);
      else if (h === 0x5c6068) o.material.color.copy(badan).multiplyScalar(0.55);
      else if (h === 0x4aa03c) o.material.color.setHex(E[1]);
      else if (h === 0x88ff44) { o.material = new THREE.MeshBasicMaterial({ color: E[3] }); o.userData.asal = E[3]; mata.push(o); }
    });
    var nyala = new THREE.MeshBasicMaterial({ color: E[3] }), M = skTambah(g);
    if (d[2] === 'bushy') M(skBola(0.2), nyala, 0, 1.18, -1.25); else M(skKerucut(0.09, 0.45, 6), nyala, 0, 1.2, -1.34, -1);
    var amuk = new THREE.Group(), A = skTambah(amuk), cincin = [], k; amuk.visible = false;
    for (k = 0; k < 6; k++) A(skKerucut(0.09, 0.3 + k * 0.03, 6), nyala, 0, 1.18, -0.55 + k * 0.22);
    [-1, 1].forEach(function (s) { A(skKerucut(0.1, 0.42, 6), nyala, s * 0.34, 1.14, 0.35, 0, 0, -s * 0.6); });
    for (k = 0; k < 3; k++) cincin.push(A(skCincin(1.15, 0.035), nyala, 0, 0.45 + k * 0.35, 0, Math.PI / 2));
    amuk.userData.cincin = cincin; g.add(amuk);
    return { sk: sk, amuk: amuk, mata: mata };
  }
  function pasangSenjata(m, jenisS, wr, kilau, skin, item) {
    if (!m.sj) return; m.sj.parent.remove(m.sj); if (m.sjKiri && m.sjKiri.parent) m.sjKiri.parent.remove(m.sjKiri); m.sjKiri = null; if (m.skPerisai && m.skPerisai.parent) m.skPerisai.parent.remove(m.skPerisai); m.skPerisai = null; m.skAnim = null;
    var skm = (item && item.sk >= 0 && jenisS === 'belati' && BELATI20[item.sk]) ? bangunBelati(item.sk) : (item && item.sk >= 0 && SKIN_KELAS[jenisS] && SKIN_KELAS[jenisS][item.sk]) ? BANGUN_KELAS[jenisS](item.sk) : (item && item.sk >= 10 && VARIAN[jenisS]) ? bangunVarian(jenisS, item.sk) : (item && item.sk >= 0 && SKN.ada(jenisS)) ? SKN.bangun(jenisS, item.sk) : null, w = new THREE.Group(), logam = wr || 0xdfe6ee, kayu = 0x8b5a2b, emas = 0xd4a017, B = function (a, b, c, wrn, x, y, z) { return bagian(w, a, b, c, wrn, x, y, z); };
    var mata = function (bawaan) { return skin ? logam : bawaan; };
    var putar = jenisS !== 'busur' && jenisS !== 'tombak' && jenisS !== 'tongkat' && jenisS !== 'staf' && jenisS !== 'buku' && jenisS !== 'belati' && jenisS !== 'tinju';
    function kotakK(l) { l.forEach(function (q) { if (putar) B(q[2], q[1], q[0], q[6], q[5], q[4], q[3]); else B(q[0], q[1], q[2], q[6], q[3], q[4], q[5]); }); }
    if (skm) {
      w.add(skm.g); m.skAnim = skm.anim; m.skPart = skm.part;
      if (skm.kiri) { keTangan(m, true, skm.kiri, 0, -0.82, 0.14); skm.kiri.rotation.x = 1.25; m.sjKiri = skm.kiri; }
      if (skm.perisai) { keTangan(m, true, skm.perisai, -0.12, -0.55, 0.3); m.skPerisai = skm.perisai; }
    } else if (jenisS === 'tombak') {
      kotakK([[0.08, 2.2, 0.08, 0, 0.65, 0, 0xd6c7b2], [0.12, 0.14, 0.12, 0, 1.75, 0, 0xf1f5f9], [0.22, 0.24, 0.08, 0, 1.92, 0, mata(0xe2e8f0)], [0.12, 0.28, 0.06, 0, 2.16, 0, mata(0xffffff)], [0.2, 0.1, 0.2, 0, 1.68, 0, 0x38bdf8]]);
    } else if (jenisS === 'palu') {
      kotakK([[0.12, 1.1, 0.12, 0, 0.35, 0, 0x3b2f2a], [0.16, 0.12, 0.16, 0, -0.2, 0, 0x94a3b8], [0.7, 0.46, 0.46, 0, 0.98, 0, mata(0x64748b)], [0.76, 0.12, 0.52, 0, 0.98, 0, 0x94a3b8], [0.52, 0.5, 0.12, 0, 0.98, 0, 0x475569], [0.18, 0.5, 0.5, -0.42, 0.98, 0, 0xcbd5e1], [0.18, 0.5, 0.5, 0.42, 0.98, 0, 0xcbd5e1]]);
    } else if (jenisS === 'busur') {   // lengkung bertingkat, tali, dan anak panah
      [1, -1].forEach(function (u) { kotakK([[0.08, 0.38, 0.08, 0, 0.4 + u * 0.32, 0.08, mata(0x3b82f6)], [0.07, 0.34, 0.07, 0, 0.4 + u * 0.64, 0.12, mata(0x60a5fa)], [0.06, 0.28, 0.06, 0, 0.4 + u * 0.88, -0.06, 0x1e3a8a]]); });
      kotakK([[0.1, 0.3, 0.1, 0, 0.4, 0, 0x1e3a8a], [0.025, 1.96, 0.025, 0, 0.4, -0.1, 0xe2e8f0], [0.035, 0.035, 0.65, 0, 0.38, 0.15, 0xcbd5e1], [0.085, 0.085, 0.14, 0, 0.38, 0.52, 0xffffff], [0.11, 0.03, 0.12, 0, 0.38, -0.14, 0x38bdf8], [0.04, 0.1, 0.12, 0, 0.38, -0.14, 0x38bdf8]]);
    } else if (jenisS === 'tongkat') {   // tongkat sihir: batang kayu, kait emas, kristal ungu menyala
      var kg = skin ? wr : 0xbb66ff; B(0.09, 2.0, 0.09, 0x5b3a1e, 0, 0.5, 0); B(0.3, 0.1, 0.3, emas, 0, 1.4, 0); B(0.12, 0.34, 0.12, emas, -0.16, 1.62, 0).rotation.z = 0.35; B(0.12, 0.34, 0.12, emas, 0.16, 1.62, 0).rotation.z = -0.35; B(0.26, 0.26, 0.26, kg, 0, 1.68, 0).rotation.set(0.6, 0.6, 0); B(0.4, 0.4, 0.4, 0xe9d5ff, 0, 1.68, 0).material.opacity = 0.5; B(0.14, 0.14, 0.14, emas, 0, 0.0, 0);
    } else if (jenisS === 'buku') {   // kitab suci besar bersinar
      B(0.62, 0.8, 0.2, 0xfff8dd, 0, 0.42, 0.12); B(0.68, 0.14, 0.22, emas, 0, 0.8, 0.12); B(0.68, 0.14, 0.22, emas, 0, 0.04, 0.12); B(0.48, 0.64, 0.23, 0xfff3bb, 0.05, 0.42, 0.12); B(0.1, 0.34, 0.24, emas, -0.1, 0.42, 0.12); B(0.26, 0.1, 0.24, emas, -0.1, 0.5, 0.12);
    } else if (jenisS === 'belati') {   // belati kanan; satu lagi di tangan kiri
      var db = function (par) { var bl = 0xd8d8ff, gl = 0xaa66ff; bagian(par, 0.1, 0.3, 0.1, 0x3b2a1b, 0, -0.06, 0); bagian(par, 0.3, 0.07, 0.16, 0x9ca3af, 0, 0.12, 0); bagian(par, 0.12, 0.75, 0.05, bl, 0, 0.55, 0); bagian(par, 0.06, 0.75, 0.06, gl, 0, 0.55, 0); bagian(par, 0.1, 0.16, 0.05, bl, 0, 1.0, 0); };
      var bw = new THREE.Group(); w.add(bw); db(bw); bw.scale.setScalar(0.68); var dk = new THREE.Group(), bk = new THREE.Group(); dk.add(bk); db(bk); bk.scale.setScalar(0.68); keTangan(m, true, dk, 0, -0.82, 0.14); dk.rotation.x = 1.25; m.sjKiri = dk;
    } else if (jenisS === 'staf') {   // staf akar bercabang dengan permata hijau
      B(0.12, 2.3, 0.12, 0x6b4423, 0, 0.7, 0); B(0.18, 0.18, 0.18, emas, 0, 1.55, 0); B(0.1, 0.5, 0.1, 0x6b4423, -0.22, 1.95, 0).rotation.z = 0.35; B(0.1, 0.5, 0.1, 0x6b4423, 0.22, 1.95, 0).rotation.z = -0.35;
      var oh = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), new THREE.MeshBasicMaterial({ color: 0x88cc44 })); oh.position.set(0, 2.05, 0); w.add(oh);
    } else if (jenisS === 'tinju') {   // tangan kosong: tidak ada senjata di tangan
    } else {   // pedang
      kotakK([[0.1, 0.3, 0.1, 0, -0.06, 0, 0x4a2e1b], [0.14, 0.08, 0.14, 0, -0.22, 0, 0xd4a017], [0.44, 0.08, 0.16, 0, 0.1, 0, 0xd4a017], [0.18, 0.92, 0.06, 0, 0.6, 0, mata(0xe2e8f0)], [0.08, 0.92, 0.07, 0, 0.6, 0, mata(0xffffff)], [0.13, 0.22, 0.05, 0, 1.16, 0, mata(0xf8fafc)], [0.06, 0.18, 0.06, 0, 1.3, 0, mata(0xffffff)]]);
    }
    if (kilau && !skm) {
      var gm = function (g, x, y, z) { var q = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: kilau, transparent: true, opacity: 0.38 })); q.position.set(x, y, z); w.add(q); return q; };
      if (jenisS === 'tombak') { gm(new THREE.BoxGeometry(0.2, 2.6, 0.2), 0, 0.75, 0); gm(new THREE.SphereGeometry(0.3, 8, 6), 0, 2.2, 0); }
      else if (jenisS === 'palu') gm(new THREE.BoxGeometry(0.75, 0.75, 1.0), 0, 1.25, 0);
      else if (jenisS === 'busur') { gm(new THREE.BoxGeometry(0.2, 1.6, 0.2), 0, 0.4, 0); gm(new THREE.SphereGeometry(0.22, 8, 6), 0, 0.4, 0.4); }
      else if (jenisS === 'tinju') { }
      else if (jenisS === 'tongkat' || jenisS === 'staf') gm(new THREE.SphereGeometry(0.4, 8, 6), 0, jenisS === 'staf' ? 2.05 : 1.68, 0);
      else gm(new THREE.BoxGeometry(0.14, 1.45, 0.28), 0, 0.95, 0);
    }
    m.sjRX = (jenisS === 'busur' || jenisS === 'tongkat' || jenisS === 'buku') ? 0.1 : 1.25; w.rotation.x = m.sjRX; keTangan(m, false, w, 0, -0.82, 0.14); m.sj = w; m.sjY = w.position.y; m.sjIkut = jenisS === 'tinju';
  }
  function rambut(m, wr, jubah) {
    bagian(m.badan, 0.78, 0.26, 0.78, wr, 0, 2.6, -0.02); bagian(m.badan, 0.78, 0.55, 0.18, wr, 0, 2.3, -0.3);
    if (jubah) { var jb = sendi(m.badan, 0, 1.85, -0.28); bagian(jb, 0.7, 1.1, 0.08, jubah, 0, -0.55, 0); m.jubahM = jb; }
  }
  // ---------- rig: siku dan lutut (pivot mengikuti contoh karakter bertulang) ----------
  var SIKU_Y = -0.42, LUTUT_Y = -0.45;
  function pecahSendi(atas, py) {
    var bawah = sendi(atas, 0, py, 0);
    atas.children.slice().forEach(function (c) {
      if (c === bawah) return;
      var h = c.isMesh && c.geometry === geoKotak ? c.scale.y : 0, a = c.position.y + h / 2, b = c.position.y - h / 2;
      if (h && a > py + 0.04 && b < py - 0.04) {   // melewati sendi: potong dua
        var d = new THREE.Mesh(geoKotak, c.material.clone()); d.scale.set(c.scale.x, py - b, c.scale.z); d.position.set(c.position.x, (b - py) / 2, c.position.z); bawah.add(d);
        c.scale.y = a - py; c.position.y = (a + py) / 2;
      } else if (c.position.y < py) { atas.remove(c); c.position.y -= py; bawah.add(c); }
    });
    return bawah;
  }
  function rigKarakter(m) {
    m.sikuL = pecahSendi(m.lk, SIKU_Y); m.sikuR = pecahSendi(m.rk, SIKU_Y); m.lututL = pecahSendi(m.kk, LUTUT_Y); m.lututR = pecahSendi(m.kn, LUTUT_Y);
  }
  // tempel benda ke tangan; y diukur dari bahu seperti sebelumnya
  function keTangan(m, kiri, obj, x, y, z) {
    var siku = kiri ? m.sikuL : m.sikuR; (siku || (kiri ? m.lk : m.rk)).add(obj); obj.position.set(x, y - (siku ? SIKU_Y : 0), z);
  }
  // ---------- karakter pilihan: warna baju menentukan senjata (merah pedang, hitam palu+tameng, putih tombak, biru busur) ----------
  var WARNA_KAR = [
    { kode: 'merah', baju: 0xe01018, senjata: 'pedang', sepatu: 0xe01018, nama: 'Pedang', ikon: '🗡', peran: 'Fighter' },
    { kode: 'hitam', baju: 0x26262e, senjata: 'palu', sepatu: 0x1c1c22, tameng: true, nama: 'Palu', ikon: '🔨', peran: 'Tank' },
    { kode: 'putih', baju: 0xe8e6f4, senjata: 'tombak', sepatu: 0xf4f4fa, nama: 'Tombak', ikon: '🔱', peran: 'Fighter' },
    { kode: 'biru', baju: 0x1c46b0, senjata: 'busur', sepatu: 0x1c46b0, tinggi: 1.04, nama: 'Busur', ikon: '🏹', peran: 'Sniper' },
    { kode: 'ungu', baju: 0x7b2cbf, senjata: 'tongkat', sepatu: 0x5a189a, nama: 'Penyihir', ikon: '🔮', peran: 'Mage' },
    { kode: 'emas', baju: 0xf4ecc8, senjata: 'buku', sepatu: 0xffe888, nama: 'Healer', ikon: '📖', peran: 'Support' },
    { kode: 'bayangan', baju: 0x1c1626, senjata: 'belati', sepatu: 0x0e0a16, nama: 'Assassin', ikon: '🗡', peran: 'Burst' },
    { kode: 'hutan', baju: 0x3a8833, senjata: 'staf', sepatu: 0x4a3015, nama: 'Beast Tamer', ikon: '🐺', peran: 'Summon' },
    { kode: 'oranye', baju: 0xff8822, senjata: 'tinju', sepatu: 0x222226, nama: 'Monk', ikon: '👊', peran: 'Brawler' }
  ];
  var RAMBUT_KAR = { merah: 0x4a2a1c, hitam: 0x1d1c22, putih: 0xc9c7e4, biru: 0x1d1c24, ungu: 0x5a3418, emas: 0xffe888, bayangan: 0x14101e, hutan: 0x3a2010, oranye: 0x1a1a1a };
  // kelas menentukan senjata; tiap kelas punya versi cowok dan cewek
  var KARAKTER = {};
  ['cewek', 'cowok'].forEach(function (jk) {
    WARNA_KAR.forEach(function (w) { KARAKTER[jk + '-' + w.kode] = { nama: w.nama, ikon: w.ikon, peran: w.peran, jk: jk, w: w }; });
  });
  var KAR_DASAR = 'cowok-merah';
  function kodeKelas(senjata) { for (var i = 0; i < WARNA_KAR.length; i++) if (WARNA_KAR[i].senjata === senjata) return WARNA_KAR[i].kode; return 'merah'; }
  var karAktif = KAR_DASAR;
  function idKar(k) { return Object.prototype.hasOwnProperty.call(KARAKTER, k) ? k : KAR_DASAR; }
  function buatKarakter(id) {
    var K = KARAKTER[id], w = K.w, cewek = K.jk === 'cewek', rb = (w.kode === 'ungu' && cewek) ? 0xb8c4d8 : RAMBUT_KAR[w.kode], kulit = 0xffcc99;
    var m = buatManusia(w.baju, kulit, 0x24242c, 0xdfe6ee, w.tinggi || 1, false), b = m.badan, garis = w.kode === 'hitam' || w.kode === 'putih' ? 0xb8b8cc : w.baju;
    function B(grup, a, t, c, wr, x, y, z) { return bagian(grup, a, t, c, wr, x, y, z); }
    m.rambut = [];
    if (w.kode === 'biru') { b.parent.scale.y = 1.23; m.tinggi = 2.7 * 1.23; }   // baju biru: lebih tinggi
    function R(a, t, c, x, y, z) { var q = B(b, a, t, c, rb, x, y, z); m.rambut.push(q); return q; }
    B(b, 0.26, 0.12, 0.26, kulit, 0, 1.86, 0);
    [m.lk, m.rk].forEach(function (l) { B(l, 0.34, 0.42, 0.34, w.baju, 0, -0.14, 0); });
    [m.kk, m.kn].forEach(function (k, i) {
      B(k, 0.37, 0.16, 0.44, w.sepatu, 0, -0.76, 0.04); B(k, 0.39, 0.09, 0.46, 0xf4f4fa, 0, -0.855, 0.04); B(k, 0.16, 0.07, 0.03, 0xf4f4fa, 0, -0.74, 0.27);
      if (cewek) B(k, 0.04, 0.62, 0.08, garis, i ? 0.17 : -0.17, -0.34, 0.1);
    });
    if (cewek) {
      R(0.82, 0.2, 0.82, 0, 2.6, -0.02); R(0.8, 0.9, 0.16, 0, 2.1, -0.38);
      R(0.3, 0.2, 0.08, -0.22, 2.46, 0.38); R(0.22, 0.15, 0.08, 0.04, 2.48, 0.38); R(0.22, 0.2, 0.08, 0.27, 2.46, 0.38);
      [-1, 1].forEach(function (s) { R(0.14, 0.75, 0.5, s * 0.41, 2.22, -0.08); R(0.16, w.kode === 'hitam' ? 0.45 : 0.9, 0.1, s * 0.35, w.kode === 'hitam' ? 2.1 : 1.85, 0.3); });
      if (w.kode === 'hitam') { R(0.3, 0.25, 0.3, 0.2, 2.78, -0.3); R(0.26, 1.1, 0.24, 0.42, 2.2, -0.45); }
      else R(0.66, 0.7, 0.14, 0, 1.4, -0.3);
    } else {
      R(0.8, 0.22, 0.8, 0, 2.6, -0.02); R(0.78, 0.55, 0.14, 0, 2.3, -0.36);
      [-1, 1].forEach(function (s) { R(0.12, 0.36, 0.55, s * 0.39, 2.38, -0.08); });
      R(0.26, 0.2, 0.09, -0.24, 2.45, 0.37); R(0.2, 0.12, 0.09, 0.02, 2.5, 0.37); R(0.24, 0.17, 0.09, 0.26, 2.46, 0.37);
      R(0.3, 0.14, 0.3, -0.18, 2.75, 0.08); R(0.34, 0.12, 0.34, 0.16, 2.74, -0.16);
    }
    if (w.kode === 'hitam') {   // baju hitam: agak berotot (versi cewek sedikit lebih ramping)
      var f = cewek ? 0.75 : 1; m.otot = [];
      var O = function (grup, a, t, c, x, y, z, terang) { var q = B(grup, a, t, c, w.baju, x, y, z); q.userData.terang = terang || 1; q.material.color.multiplyScalar(q.userData.terang); m.otot.push(q); };
      m.lk.position.x = -0.55 - 0.2 * f; m.rk.position.x = 0.55 + 0.2 * f;
      [m.lk, m.rk].forEach(function (l) {
        l.children[0].scale.x = l.children[0].scale.z = 0.28 + 0.2 * f;     // lengan bawah tebal
        O(l, 0.34 + 0.3 * f, 0.34, 0.36 + 0.26 * f, 0, 0.02, 0, 1.35);      // bahu bulat
        O(l, 0.34 + 0.22 * f, 0.3, 0.34 + 0.22 * f, 0, -0.27, 0);           // bisep
      });
      O(b, 0.8 + 0.36 * f, 0.48, 0.45 + 0.12 * f, 0, 1.6, 0);               // dada bidang
      [-1, 1].forEach(function (sg) {
        O(b, 0.46, 0.3, 0.1, sg * 0.25, 1.64, 0.25 + 0.06 * f, 1.8);        // otot dada
        for (var n = 0; n < 2; n++) O(b, 0.2, 0.13, 0.06, sg * 0.12, 1.24 - n * 0.17, 0.24, 1.8);   // otot perut
      });
    }
    if (w.kode === 'ungu') {   // penyihir: baju ungu, sisanya zirah dan aksesoris
      var jb0 = cewek ? 0x5a2aa0 : 0x3c1e70, em = 0xffdd44, kr0 = cewek ? 0x3a1a78 : 0x4a0e78, jw = cewek ? 0xcc99ff : 0x9d4edd;
      B(b, 1.18, 0.1, 1.18, jb0, 0, 2.72, 0); B(b, 0.8, 0.3, 0.8, jb0, 0, 2.9, 0); B(b, 0.56, 0.3, 0.56, jb0, 0.02, 3.18, 0); B(b, 0.34, 0.3, 0.34, jb0, 0.06, 3.46, 0).rotation.z = -0.25; B(b, 0.16, 0.16, 0.16, 0xbb66ff, 0.16, 3.7, 0);
      B(b, 0.84, 0.09, 0.84, em, 0, 2.8, 0);
      [-1, 1].forEach(function (sg) { B(b, 0.55, 0.28, 0.7, jb0, sg * 0.62, 2.0, 0); B(b, 0.57, 0.06, 0.72, em, sg * 0.62, 2.16, 0); B(b, 0.2, 0.7, 0.5, jb0, sg * 0.5, 0.62, 0.05); });
      B(b, 0.88, 0.12, 0.52, em, 0, 1.0, 0); B(b, 0.16, 0.16, 0.06, jw, 0, 1.0, 0.28); B(b, 0.5, cewek ? 0.85 : 0.7, 0.08, jb0, 0, cewek ? 0.55 : 0.62, 0.27); B(b, 0.52, 0.07, 0.1, em, 0, cewek ? 0.14 : 0.27, 0.27);
      B(b, 0.14, 0.2, 0.1, 0xbb66ff, 0, 1.62, 0.28).rotation.z = 0.78; B(b, 0.9, 0.16, 0.5, jb0, 0, 1.9, 0);
      var jbU = sendi(b, 0, 1.85, -0.28); B(jbU, 0.8, 1.3, 0.08, kr0, 0, -0.65, 0); B(jbU, 0.82, 0.1, 0.1, em, 0, -1.28, 0); m.jubahM = jbU;
      [m.kk, m.kn].forEach(function (k) { B(k, 0.4, 0.1, 0.47, em, 0, -0.66, 0.04); });
    } else if (w.kode === 'emas') {   // healer: jubah putih keemasan dan lingkaran cahaya
      var em2 = 0xffcc00, pt = 0xfff8dd;
      var halo = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.06, 6, 18), new THREE.MeshBasicMaterial({ color: 0xffee66 })); halo.rotation.x = Math.PI / 2; halo.position.set(0, 3.05, 0); b.add(halo); m.halo = halo;
      B(b, 0.5, 0.2, 0.5, em2, 0, 2.7, -0.05);
      [-1, 1].forEach(function (sg) { B(b, 0.5, 0.26, 0.66, pt, sg * 0.6, 2.0, 0); B(b, 0.52, 0.06, 0.68, em2, sg * 0.6, 2.15, 0); B(b, 0.18, 0.95, 0.74, pt, sg * 0.46, 0.55, 0); B(b, 0.2, 0.1, 0.76, em2, sg * 0.46, 0.08, 0); });
      B(b, 0.86, 0.14, 0.52, em2, 0, 1.0, 0); B(b, 0.2, 0.2, 0.06, 0xffffff, 0, 1.0, 0.28); B(b, 0.62, 0.95, 0.08, pt, 0, 0.5, 0.27); B(b, 0.64, 0.08, 0.1, em2, 0, 0.04, 0.27);
      B(b, 0.18, 0.3, 0.08, em2, 0, 1.55, 0.26); B(b, 0.3, 0.1, 0.08, em2, 0, 1.6, 0.26);
      var jbH = sendi(b, 0, 1.85, -0.28); B(jbH, 0.7, 1.2, 0.08, pt, 0, -0.6, 0); B(jbH, 0.72, 0.1, 0.1, em2, 0, -1.18, 0); m.jubahM = jbH;
    } else if (w.kode === 'bayangan') {   // assassin: tudung hitam, syal ungu
      var ug = 0x7a3cc8, hd = 0x100c18;
      m.rambut.forEach(function (q) { if (q.position.y > 2.55 && q.scale.x > 0.6) { q.scale.x = q.scale.z = 0.72; q.position.y = 2.56; q.scale.y = 0.08; } else if (Math.abs(q.position.x) > 0.34) q.scale.x = 0.04; });
      B(b, 0.82, 0.13, 0.82, hd, 0, 2.63, -0.02); [-1, 1].forEach(function (sg) { B(b, 0.07, 0.56, 0.74, hd, sg * 0.385, 2.3, -0.05); B(b, 0.09, 0.05, 0.04, 0xcc66ff, sg * 0.17, 2.3, 0.37); });
      B(b, 0.8, 0.66, 0.1, hd, 0, 2.28, -0.4); B(b, 0.72, 0.16, 0.66, ug, 0, 1.95, 0.02); B(b, 0.6, 0.18, 0.07, ug, 0, 2.0, 0.36);
      var sy = sendi(b, -0.4, 1.9, -0.4); B(sy, 0.2, 1.0, 0.08, ug, 0, -0.5, 0); m.jubahM = sy;
      [-1, 1].forEach(function (sg) { B(b, 0.36, 0.16, 0.5, 0x241838, sg * 0.55, 1.93, 0); B(b, 0.18, 0.12, 0.18, ug, sg * 0.58, 2.06, 0); });
      B(b, 0.88, 0.14, 0.52, 0x4a2a7a, 0, 1.0, 0); B(b, 0.22, 0.26, 0.14, ug, 0.4, 0.9, 0.2); B(b, 0.22, 0.26, 0.14, ug, -0.4, 0.9, 0.2); B(b, 0.18, 0.1, 0.08, 0xcc66ff, 0, 1.0, 0.28);
      [m.lk, m.rk].forEach(function (l) { B(l, 0.37, 0.2, 0.37, ug, 0, -0.5, 0); });
      [m.kk, m.kn].forEach(function (k) { B(k, 0.4, 0.14, 0.47, ug, 0, -0.62, 0.04); });
    } else if (w.kode === 'hutan') {   // beast tamer: tanduk rusa, kulit, daun
      var kl = 0x6a4a2a, dn = 0x4aa03c;
      B(b, 0.84, 0.12, 0.84, kl, 0, 2.58, 0);
      [-1, 1].forEach(function (sg) {
        B(b, 0.1, 0.5, 0.1, 0x8b5a2b, sg * 0.3, 2.88, 0).rotation.z = sg * -0.3; B(b, 0.1, 0.34, 0.1, 0x8b5a2b, sg * 0.5, 3.08, 0).rotation.z = sg * -0.7; B(b, 0.1, 0.3, 0.1, 0x8b5a2b, sg * 0.22, 3.12, 0);
        B(b, 0.6, 0.42, 0.7, kl, sg * 0.68, 1.98, 0); B(b, 0.62, 0.08, 0.72, 0xe8dcc0, sg * 0.68, 2.2, 0);
      });
      B(b, 0.94, 0.14, 0.94, dn, 0, 1.9, 0); B(b, 0.9, 0.16, 0.54, kl, 0, 1.0, 0); B(b, 0.1, 0.3, 0.08, 0xffffff, 0, 0.8, 0.3);
      var jbT = sendi(b, 0, 1.85, -0.28); B(jbT, 0.8, 0.9, 0.1, 0x5a4a3a, 0, -0.45, 0); B(jbT, 0.82, 0.12, 0.12, dn, 0, -0.9, 0); m.jubahM = jbT;
      [m.kk, m.kn].forEach(function (k) { B(k, 0.38, 0.5, 0.42, kl, 0, -0.46, 0.04); });
    } else if (w.kode === 'oranye') {   // monk: ikat kepala merah, perban putih, tasbih
      var mr = 0xcc2222;
      B(b, 0.84, 0.15, 0.84, mr, 0, 2.55, 0); var ek = sendi(b, -0.3, 2.55, -0.42); B(ek, 0.16, 0.75, 0.06, mr, 0, -0.38, 0); m.jubahM = ek;
      B(b, 0.9, 0.18, 0.54, 0x111111, 0, 1.0, 0); B(b, 0.25, 0.25, 0.14, 0xffffff, 0, 1.0, 0.28);
      [m.lk, m.rk].forEach(function (l) { B(l, 0.38, 0.5, 0.38, 0xf4f4f4, 0, -0.62, 0); B(l, 0.4, 0.07, 0.4, 0xd8d8d8, 0, -0.5, 0); B(l, 0.4, 0.07, 0.4, 0xd8d8d8, 0, -0.72, 0); });
      B(b, 0.14, 1.1, 0.06, 0xffffff, 0.15, 1.45, 0.25).rotation.z = 0.3;
      for (var ti = 0; ti < 7; ti++) { var ta = (ti / 6) * Math.PI - Math.PI / 2; B(b, 0.13, 0.13, 0.13, 0xffd166, Math.cos(ta) * 0.42, 1.95 - Math.sin(ta) * 0.3 + 0.12, 0.3); }
      [m.kk, m.kn].forEach(function (k) { B(k, 0.36, 0.14, 0.36, 0xf4f4f4, 0, -0.55, 0); });
    }
    if (w.tameng) {
      var t = new THREE.Group(); t.position.set(-0.12, -0.55, 0.3); m.lk.add(t); m.tameng = t;
      isiTameng(function (a, b2, c, wr, x, y, z) { B(t, a, b2, c, wr, x, y, z); });
    }
    var sj0 = m.sj; sj0.parent.remove(sj0); rigKarakter(m); keTangan(m, false, sj0, 0, -0.9, 0.35); sj0.visible = false;
    return m;
  }

  // hiasan khas tiap monster (tanduk, duri, api, es, kristal, ...) dipasang di atas bentuk dasarnya
  function hiasi(m, kode, wr) {
    var b = m.badan; if (!b) return;
    var y = m.slime ? 1.8 : (m.topY || 2.4), i, q, gelap = warnaMod(wr, 0.55);
    function k(w, h, d, col, x, yy, z) { return bagian(b, w, h, d, col, x, yy, z); }
    switch (kode) {
      case 'tanduk': [-1, 1].forEach(function (s) { q = k(0.18, 0.7, 0.18, 0xe8e0c8, s * 0.35, y + 0.2, 0); q.rotation.z = -s * 0.4; }); break;
      case 'duri': for (i = -2; i <= 2; i++) { q = k(0.16, 0.5, 0.16, 0xd9d2b0, i * 0.25, y * 0.72 - Math.abs(i) * 0.08, -0.35); q.rotation.x = -0.5; } break;
      case 'api': for (i = 0; i < 3; i++) k(0.22, i === 1 ? 0.6 : 0.4, 0.22, i === 1 ? 0xffd24a : 0xff7a2a, (i - 1) * 0.28, y + 0.3, 0); break;
      case 'es': for (i = -1; i <= 1; i++) { q = k(0.2, 0.75, 0.2, 0xbfefff, i * 0.32, y + 0.25, 0); q.rotation.z = i * 0.3; } break;
      case 'kristal': [[-0.6, 0xc084fc], [0.6, 0x6ee7f9], [0, 0xc084fc]].forEach(function (a, j) { q = k(0.22, 0.7, 0.22, a[1], a[0], y * (j === 2 ? 1 : 0.75) + 0.2, 0); q.rotation.z = a[0] * 0.5; }); break;
      case 'lumut': k(0.8, 0.15, 0.7, 0x4f8a3a, 0, y + 0.05, 0); k(0.4, 0.12, 0.4, 0x6aa84f, 0.3, y + 0.17, 0.1); k(0.3, 0.1, 0.5, 0x3f7a30, -0.4, y * 0.7, -0.4); break;
      case 'mahkota': mahkota(m); break;
      case 'goblin': case 'goblinraja':   // telinga runcing besar, hidung panjang, taring, cawat
        m.kepala.material.color.setHex(wr); [m.lk, m.rk].forEach(function (ar) { if (ar && ar.children[0]) ar.children[0].material.color.setHex(wr); });
        [-1, 1].forEach(function (sg) { q = k(0.62, 0.14, 0.26, wr, sg * 0.62, 2.34, 0); q.rotation.z = -sg * 0.45; q = k(0.2, 0.14, 0.1, 0x3a1e1e, sg * 0.14, 2.0, 0.37); });
        k(0.16, 0.16, 0.34, warnaMod(wr, 0.85), 0, 2.15, 0.5); k(0.7, 0.3, 0.5, 0x6b4423, 0, 0.95, 0); k(0.74, 0.1, 0.1, 0xf8f4e0, 0, 2.0, 0.38);
        if (kode === 'goblinraja') { mahkota(m); k(0.16, 0.7, 0.16, 0x78350f, 0.75, 1.2, 0.3); k(0.38, 0.38, 0.38, 0x78350f, 0.75, 1.65, 0.3); } break;
      case 'bandit': k(0.74, 0.22, 0.74, 0x7f1d1d, 0, 2.28, 0); k(0.74, 0.28, 0.1, 0x111111, 0, 2.05, 0.38); k(0.2, 0.5, 0.1, 0x7f1d1d, 0.38, 2.0, -0.3); break;
      case 'banditraja': k(0.74, 0.22, 0.74, 0x7f1d1d, 0, 2.28, 0); k(0.74, 0.28, 0.1, 0x111111, 0, 2.05, 0.38); mahkota(m); k(1.0, 0.1, 0.5, 0x7a3a1a, 0, 1.9, 0.05); k(0.14, 1.0, 0.14, 0xd1d5db, 0.8, 1.0, 0.4); break;
      case 'kurcaci': k(0.74, 0.5, 0.2, 0xd9d2c0, 0, 1.85, 0.32); k(0.44, 0.5, 0.2, 0xe5e0d0, 0, 1.45, 0.32); k(0.8, 0.28, 0.8, 0x6b7280, 0, 2.62, 0); k(0.2, 0.3, 0.2, 0xfacc15, 0, 2.88, 0); k(0.5, 0.14, 0.7, 0x4b5563, 0.85, 1.05, 0.2); break;
      case 'ksatria': [-1, 1].forEach(function (sg) { k(0.5, 0.34, 0.7, 0x1f2937, sg * 0.66, 2.0, 0); k(0.14, 0.7, 0.14, 0xe5e7eb, sg * 0.3, 2.9, 0).rotation.z = -sg * 0.5; }); k(0.84, 0.3, 0.84, 0x1f2937, 0, 2.6, 0); k(0.7, 0.9, 0.08, 0x7f1d1d, 0, 1.4, -0.3); k(0.5, 0.1, 0.12, 0xef4444, 0, 2.25, 0.4); break;
      case 'firaun': k(0.86, 0.3, 0.86, 0xfacc15, 0, 2.6, 0); k(0.86, 0.1, 0.86, 0x1d4ed8, 0, 2.45, 0); k(0.7, 0.8, 0.14, 0xfacc15, 0, 2.2, -0.42); k(0.14, 0.7, 0.14, 0x1d4ed8, 0, 1.9, 0.5); k(0.8, 0.14, 0.3, 0xfacc15, 0, 1.78, 0.3); break;
      case 'dukun': k(0.84, 0.18, 0.84, 0x4b2e1a, 0, 2.6, 0); [-1, 1].forEach(function (sg) { k(0.1, 0.5, 0.1, 0xf3f4f6, sg * 0.3, 2.9, 0).rotation.z = -sg * 0.3; }); k(0.7, 0.3, 0.1, 0xf3f4f6, 0, 2.15, 0.38); k(0.1, 1.9, 0.1, 0x5b3a1e, 0.85, 1.2, 0.3); k(0.34, 0.34, 0.34, 0x84cc16, 0.85, 2.3, 0.3); break;
      case 'zirah': [-1, 1].forEach(function (s) { k(0.5, 0.35, 0.7, 0x9aa0a6, s * 0.75, y * 0.72, 0); k(0.3, 0.12, 0.5, 0xd1d5db, s * 0.75, y * 0.72 + 0.22, 0); }); k(0.9, 0.2, 0.2, 0xb0b6bd, 0, y * 0.45, 0.45); break;
      case 'racun': for (i = 0; i < 4; i++) k(0.22, 0.22, 0.22, 0x9be34a, (i % 2 ? 0.5 : -0.5), y * 0.6 + i * 0.22, (i < 2 ? 0.2 : -0.2)); break;
      case 'topi': k(1.1, 0.1, 1.1, 0x4b3a6a, 0, y + 0.02, 0); k(0.7, 0.5, 0.7, 0x4b3a6a, 0, y + 0.3, 0); k(0.35, 0.5, 0.35, 0x4b3a6a, 0.05, y + 0.78, 0); break;
      case 'daun': for (i = 0; i < 4; i++) { q = k(0.15, 0.55, 0.3, 0x5fbf5a, Math.cos(i * 1.57) * 0.35, y + 0.15, Math.sin(i * 1.57) * 0.35); q.rotation.z = Math.cos(i * 1.57) * 0.5; q.rotation.x = Math.sin(i * 1.57) * 0.5; } break;
      case 'bulu': k(1.1, 0.3, 1.0, 0xe8e4da, 0, y * 0.78, 0); k(0.5, 0.25, 0.3, 0xe8e4da, 0, y * 0.5, -0.5); break;
      case 'tulang': [-1, 1].forEach(function (s) { k(0.12, 0.7, 0.12, 0xf1efe6, s * 0.3, y + 0.2, 0.1); }); k(0.9, 0.1, 0.2, 0xf1efe6, 0, y * 0.75, 0.45); k(0.7, 0.1, 0.2, 0xf1efe6, 0, y * 0.65, 0.45); break;
      case 'jubah': k(1.2, y * 0.75, 0.12, gelap, 0, y * 0.5, -0.6); k(1.3, 0.2, 1.0, gelap, 0, y * 0.85, 0); break;
      case 'lava': [[-0.6, 0.5], [0.5, 0.3], [0, 0.8]].forEach(function (a) { k(0.3, 0.3, 0.3, 0xff5a1a, a[0], y * a[1] + 0.2, 0.5); }); break;
      case 'pasir': [-1, 1].forEach(function (s) { k(0.55, 0.4, 0.6, 0xd9b46a, s * 0.7, y * 0.7, 0); }); break;
    }
  }
  function mahkota(m, besar) { var k = bagian(m.badan, 0.5, 0.18, 0.5, 0xffd166, 0, m.slime ? 1.9 : (m.topY || 2.7), 0); if (m.slime) k.position.set(0, 1.8, 0); return k; }
  function warnaHex(s) { return new THREE.Color(s).getHex(); }

  // ---------- barang: skin senjata, perlengkapan, ramuan, koin ----------
  var senjataDasar = senjataAktif, TAS_MAKS = 24;
  var SLOT = { senjata: { nama: 'Senjata', ikon: '⚔' }, baju: { nama: 'Baju', ikon: '🛡' }, topi: { nama: 'Topi', ikon: '🎩' }, sepatu: { nama: 'Sepatu', ikon: '👢' }, jimat: { nama: 'Jimat', ikon: '📿' } };
  var URUT_SLOT = ['senjata', 'baju', 'topi', 'sepatu', 'jimat'];
  var LANGKA = { biasa: { nama: 'Biasa', w: '#cbd5e1', bobot: 46, jual: 25 }, langka: { nama: 'Langka', w: '#60a5fa', bobot: 32, jual: 80 }, epik: { nama: 'Epik', w: '#c084fc', bobot: 17, jual: 220 }, legenda: { nama: 'Legenda', w: '#fbbf24', bobot: 5, jual: 500 } };
  var ATR = [['dmg', 'Serangan', ''], ['hp', 'Nyawa', ''], ['kec', 'Kecepatan', '%'], ['krit', 'Kritis', '%'], ['hisap', 'Sedot nyawa', '%'], ['koin', 'Bonus koin', '%'], ['aspd', 'Kecepatan serang', '%'], ['cd', 'Potongan cooldown', '%'], ['mana', 'Mana Regen', '%'], ['mp', 'Max Mana', ''], ['heal', 'Heal', '%'], ['hpr', 'HP Regen', '%'], ['sta', 'Stamina Regen', '%'], ['def', 'Defense', ''], ['srg', 'Damage Serigala', '%']];
  var ATR_BATAS = { dmg: [-20, 60], hp: [-50, 400], kec: [-30, 40], krit: [0, 60], hisap: [0, 30], koin: [0, 100], aspd: [0, 60], cd: [0, 50], mana: [0, 100], mp: [0, 400], heal: [0, 100], hpr: [0, 100], sta: [0, 100], def: [0, 120], srg: [0, 120] };
  var BAWAAN = [
    { lama: true, id: 'pdg-api', nama: 'Pedang Api', jenis: 'senjata', untuk: 'pedang', warna: '#ff6b35', kilau: '#ff9a3c', harga: 140, langka: 'langka', atribut: { dmg: 5 } },
    { lama: true, id: 'pdg-es', nama: 'Pedang Es', jenis: 'senjata', untuk: 'pedang', warna: '#9be7ff', kilau: '#67e8f9', harga: 160, langka: 'langka', atribut: { dmg: 3, kec: 6 } },
    { lama: true, id: 'pdg-raja', nama: 'Pedang Raja', jenis: 'senjata', untuk: 'pedang', warna: '#fde047', kilau: '#facc15', langka: 'legenda', bos: true, atribut: { dmg: 12, krit: 8 } },
    { lama: true, id: 'tbk-petir', nama: 'Tombak Petir', jenis: 'senjata', untuk: 'tombak', warna: '#fef08a', kilau: '#a5f3fc', harga: 150, langka: 'langka', atribut: { dmg: 4, krit: 8 } },
    { lama: true, id: 'tbk-naga', nama: 'Tombak Naga', jenis: 'senjata', untuk: 'tombak', warna: '#34d399', kilau: '#10b981', langka: 'epik', bos: true, atribut: { dmg: 9, hisap: 4 } },
    { lama: true, id: 'plu-magma', nama: 'Palu Magma', jenis: 'senjata', untuk: 'palu', warna: '#f97316', kilau: '#ef4444', harga: 170, langka: 'langka', atribut: { dmg: 8, kec: -4 } },
    { lama: true, id: 'plu-gunung', nama: 'Palu Gunung', jenis: 'senjata', untuk: 'palu', warna: '#a8a29e', kilau: '#fde68a', langka: 'epik', bos: true, atribut: { dmg: 14, hp: 30 } },
    { lama: true, id: 'bsr-hutan', nama: 'Busur Hutan', jenis: 'senjata', untuk: 'busur', warna: '#a3e635', kilau: '#84cc16', harga: 140, langka: 'langka', atribut: { dmg: 4, kec: 5 } },
    { lama: true, id: 'bsr-bintang', nama: 'Busur Bintang', jenis: 'senjata', untuk: 'busur', warna: '#c4b5fd', kilau: '#e9d5ff', langka: 'legenda', bos: true, atribut: { dmg: 11, krit: 12 } },
    { lama: true, id: 'tkt-kristal', nama: 'Tongkat Kristal', jenis: 'senjata', untuk: 'tongkat', warna: '#c084fc', kilau: '#e9d5ff', harga: 150, langka: 'langka', atribut: { dmg: 5, krit: 4 } },
    { lama: true, id: 'tkt-arcana', nama: 'Tongkat Arcana', jenis: 'senjata', untuk: 'tongkat', warna: '#a855f7', kilau: '#f0abfc', langka: 'legenda', bos: true, atribut: { dmg: 12, krit: 10 } },
    { lama: true, id: 'bk-cahaya', nama: 'Kitab Cahaya', jenis: 'senjata', untuk: 'buku', warna: '#fde68a', kilau: '#fef08a', harga: 150, langka: 'langka', atribut: { dmg: 4, hp: 25 } },
    { lama: true, id: 'bk-bangkit', nama: 'Kitab Kebangkitan', jenis: 'senjata', untuk: 'buku', warna: '#ffffff', kilau: '#fde047', langka: 'legenda', bos: true, atribut: { dmg: 9, hp: 80, hisap: 4 } },
    { lama: true, id: 'blt-bayang', nama: 'Belati Bayangan', jenis: 'senjata', untuk: 'belati', warna: '#a78bfa', kilau: '#c4b5fd', harga: 140, langka: 'langka', atribut: { dmg: 4, kec: 5, krit: 4 } },
    { lama: true, id: 'blt-malam', nama: 'Belati Malam Abadi', jenis: 'senjata', untuk: 'belati', warna: '#7c3aed', kilau: '#d946ef', langka: 'legenda', bos: true, atribut: { dmg: 11, krit: 14 } },
    { lama: true, id: 'stf-tua', nama: 'Staf Akar Tua', jenis: 'senjata', untuk: 'staf', warna: '#84cc16', kilau: '#a3e635', harga: 150, langka: 'langka', atribut: { dmg: 4, hp: 30 } },
    { lama: true, id: 'stf-raja', nama: 'Staf Raja Hutan', jenis: 'senjata', untuk: 'staf', warna: '#22c55e', kilau: '#86efac', langka: 'epik', bos: true, atribut: { dmg: 10, hp: 60, hisap: 3 } },
    { lama: true, id: 'tnj-besi', nama: 'Sarung Tinju Besi', jenis: 'senjata', untuk: 'tinju', warna: '#e5e7eb', kilau: '#cbd5e1', harga: 140, langka: 'langka', atribut: { dmg: 5, kec: 4 } },
    { lama: true, id: 'tnj-naga', nama: 'Sarung Naga Api', jenis: 'senjata', untuk: 'tinju', warna: '#fb923c', kilau: '#f97316', langka: 'epik', bos: true, atribut: { dmg: 11, krit: 8 } },
    { id: 'bj-kulit', nama: 'Baju Kulit', jenis: 'baju', model: 'kulit', warna: '#92400e', harga: 60, langka: 'biasa', atribut: { hp: 25 } },
    { id: 'bj-besi', nama: 'Zirah Besi', jenis: 'baju', model: 'zirah', warna: '#9ca3af', harga: 180, langka: 'langka', atribut: { hp: 60, kec: -4 } },
    { id: 'bj-jubah', nama: 'Jubah Penyihir', jenis: 'baju', model: 'jubah', warna: '#7c3aed', harga: 170, langka: 'langka', atribut: { dmg: 5, hp: 20 } },
    { id: 'bj-naga', nama: 'Zirah Sisik Naga', jenis: 'baju', model: 'zirah', warna: '#059669', langka: 'epik', bos: true, atribut: { hp: 120, dmg: 6 } },
    { id: 'tp-petualang', nama: 'Topi Petualang', jenis: 'topi', model: 'topi', warna: '#a16207', harga: 50, langka: 'biasa', atribut: { hp: 10 } },
    { id: 'tp-baja', nama: 'Helm Baja', jenis: 'topi', model: 'helm', warna: '#94a3b8', harga: 150, langka: 'langka', atribut: { hp: 35, dmg: 2 } },
    { id: 'tp-mahkota', nama: 'Mahkota Emas', jenis: 'topi', model: 'mahkota', warna: '#facc15', langka: 'legenda', bos: true, atribut: { dmg: 7, koin: 20 } },
    { id: 'sp-kulit', nama: 'Sepatu Kulit', jenis: 'sepatu', warna: '#78350f', harga: 55, langka: 'biasa', atribut: { kec: 8 } },
    { id: 'sp-angin', nama: 'Sepatu Angin', jenis: 'sepatu', warna: '#7dd3fc', harga: 190, langka: 'langka', atribut: { kec: 16 } },
    { id: 'sp-dewa', nama: 'Sepatu Dewa', jenis: 'sepatu', warna: '#fcd34d', langka: 'epik', bos: true, atribut: { kec: 22, hp: 20 } },
    { id: 'jm-kuat', nama: 'Cincin Kekuatan', jenis: 'jimat', warna: '#ef4444', harga: 130, langka: 'langka', atribut: { dmg: 6 } },
    { id: 'jm-vampir', nama: 'Kalung Vampir', jenis: 'jimat', warna: '#be123c', harga: 200, langka: 'epik', atribut: { hisap: 6 } },
    { id: 'jm-untung', nama: 'Jimat Keberuntungan', jenis: 'jimat', warna: '#22c55e', harga: 120, langka: 'langka', atribut: { koin: 25, krit: 5 } },
    { id: 'jm-raja', nama: 'Jimat Raja', jenis: 'jimat', warna: '#f59e0b', langka: 'legenda', bos: true, atribut: { dmg: 8, hp: 40, koin: 15 } },
    { id: 'rm-nyawa', nama: 'Ramuan Nyawa', jenis: 'ramuan', efek: 'hp', nilai: 60, warna: '#ef4444', harga: 25 },
    { id: 'rm-energi', nama: 'Ramuan Energi', jenis: 'ramuan', efek: 'en', nilai: 100, warna: '#38bdf8', harga: 20 },
    { id: 'rm-kuat', nama: 'Ramuan Kekuatan', jenis: 'ramuan', efek: 'kuat', nilai: 20, warna: '#f59e0b', harga: 45 }
  ];
  // 40 skin: 2 per senjata dijual di toko, 8 sisanya jatuh dari monster dan bos menurut kelangkaan
  var SK_STAT = [
    { l: 'langka', a: { dmg: 5 }, h: 240 }, { l: 'langka', a: { dmg: 3, kec: 6 }, h: 260 }, { l: 'epik', a: { dmg: 8, krit: 8 } }, { l: 'epik', a: { dmg: 7, hisap: 4 } }, { l: 'epik', a: { dmg: 9, hisap: 5 } },
    { l: 'legenda', a: { dmg: 13, hp: 40 } }, { l: 'langka', a: { dmg: 4, krit: 7 } }, { l: 'langka', a: { dmg: 3, hp: 30 } }, { l: 'epik', a: { dmg: 6, krit: 10, kec: 6 } }, { l: 'legenda', a: { dmg: 16, krit: 10, hisap: 5 } }
  ];
  ['pedang', 'tombak', 'palu', 'busur'].forEach(function (j) {
    SKN.NAMA[j].forEach(function (nm, i) {
      var st = SK_STAT[i], a = {}, k, c = '#' + ('000000' + SKN.PART[i].toString(16)).slice(-6);
      for (k in st.a) a[k] = st.a[k];
      if (j === 'palu') a.hp = (a.hp || 0) + (st.l === 'legenda' ? 60 : st.l === 'epik' ? 40 : 25);
      if (j === 'palu') a.dmg = Math.round(a.dmg * 1.15);
      if (j === 'busur' && st.l !== 'langka') a.krit = (a.krit || 0) + 4;
      if (j === 'tombak') a.kec = (a.kec || 0) + 2;
      BAWAAN.push({ id: 'sk-' + j + '-' + i, nama: nm, jenis: 'senjata', untuk: j, warna: c, kilau: c, harga: st.h || 0, langka: st.l, bos: !st.h, sk: i, atribut: a });
    });
  });
  // ---------- 20 skin belati Assassin: 2 dijual di toko, 18 jatuh dari monster ----------
  // warna elemen: [bilah, pendar, pelindung, gagang, permata]
  var BLT_EL = {
    suci: [0xfff2c0, 0xffcc66, 0x6a5420, 0x3a2c10, 0xfffbe0], api: [0xff7a2a, 0xff2a00, 0x3a1206, 0x2a0a04, 0xffd24a], es: [0x9fe8ff, 0x1a9fff, 0x0d2a44, 0x123a55, 0xcaf6ff],
    petir: [0xfff37a, 0xffd400, 0x2a2408, 0x4a3a10, 0xffffff], bayangan: [0x7a4fc0, 0x8a2be2, 0x120a1e, 0x1e1030, 0xc06bff], darah: [0xff3a44, 0xb00010, 0x1a0508, 0x3a0a10, 0xff5566],
    alam: [0x9dff72, 0x2ecc40, 0x142a0e, 0x1e3a14, 0xd6ff9a], hampa: [0x4a2f8a, 0x7a1fff, 0x050208, 0x0a0510, 0x9a3bff], emas: [0xffd35a, 0xffa000, 0x8a6a10, 0x5a3a10, 0xfff0a0],
    pelangi: [0xff66cc, 0x66ffee, 0x2a1a3a, 0x3a2a4a, 0xffffff], laut: [0x3fd0e0, 0x0077aa, 0x0a2a33, 0x0e3a44, 0x9ff0ff], angin: [0xd6f2ff, 0x88ccff, 0x2a3a4a, 0x334455, 0xffffff],
    kristal: [0xc0e8ff, 0x44aaff, 0x223344, 0x2a3a4a, 0xffffff], racun: [0xa8ff3a, 0x55cc00, 0x1a2a0a, 0x243a10, 0xdfff88], bintang: [0xffe8ff, 0xff88ff, 0x3a2a4a, 0x4a3a5a, 0xffffff]
  };
  // [nama, elemen, bentuk bilah, pelindung, pangkal, kelangkaan, atribut, harga (0 = hanya jatuh dari monster)]
  var BELATI20 = [
    ['Bilah Bayangan', 'bayangan', 'stiletto', 'disc', 'orb', 'langka', { dmg: 4, kec: 5, krit: 6 }],
    ['Taring Mamba', 'racun', 'stiletto', 'bar', 'gem', 'langka', { dmg: 4, krit: 6 }, 150],
    ['Kris Naga Api', 'api', 'kris', 'claw', 'gem', 'epik', { dmg: 9, krit: 6 }],
    ['Karambit Roh', 'hampa', 'karambit', 'ring', 'orb', 'epik', { dmg: 6, krit: 8, hisap: 4 }],
    ['Tanto Fajar', 'suci', 'tanto', 'disc', 'gem', 'epik', { dmg: 7, hp: 30 }, 320],
    ['Dirk Samudra', 'laut', 'dirk', 'bar', 'orb', 'langka', { dmg: 4, hp: 25 }],
    ['Kukri Petir', 'petir', 'kukri', 'spike', 'gem', 'epik', { dmg: 8, kec: 8 }],
    ['Daun Es Abadi', 'es', 'leaf', 'crystal', 'gem', 'langka', { dmg: 5, hp: 20 }],
    ['Kunai Bintang', 'bintang', 'kunai', 'disc', 'orb', 'langka', { dmg: 4, koin: 15 }],
    ['Jambiya Darah', 'darah', 'jambiya', 'wing', 'spike', 'epik', { dmg: 7, hisap: 5 }],
    ['Keluk Pelangi', 'pelangi', 'curved', 'ring', 'gem', 'epik', { dmg: 6, krit: 8, koin: 20 }],
    ['Kait Angin', 'angin', 'hooked', 'bar', 'orb', 'langka', { dmg: 3, kec: 10 }],
    ['Katar Kristal', 'kristal', 'katar', 'crystal', 'gem', 'langka', { dmg: 6, krit: 4 }],
    ['Bowie Emas', 'emas', 'bowie', 'wing', 'orb', 'epik', { dmg: 8, koin: 25 }],
    ['Dorong Void', 'hampa', 'push', 'claw', 'cube', 'legenda', { dmg: 13, krit: 8, hp: 30 }],
    ['Bilah Alam', 'alam', 'leaf', 'claw', 'gem', 'langka', { dmg: 4, hp: 35 }],
    ['Stiletto Neraka', 'api', 'stiletto', 'spike', 'gem', 'langka', { dmg: 6, krit: 5 }],
    ['Keris Suci', 'suci', 'kris', 'wing', 'orb', 'legenda', { dmg: 11, hp: 60, hisap: 4 }],
    ['Jarum Petir', 'petir', 'needle', 'disc', 'gem', 'legenda', { dmg: 10, krit: 18, kec: 8 }],
    ['Bilah Kiamat', 'hampa', 'flame', 'crystal', 'spike', 'legenda', { dmg: 16, krit: 14, hisap: 3 }]
  ];
  BELATI20.forEach(function (d, i) {
    var c = '#' + ('000000' + BLT_EL[d[1]][0].toString(16)).slice(-6);
    BAWAAN.push({ id: 'blt20-' + i, nama: d[0], jenis: 'senjata', untuk: 'belati', warna: c, kilau: c, harga: d[7] || 0, langka: d[5], bos: !d[7], sk: i, atribut: d[6] });
  });
  // 20 buku Healer, 20 tinju Monk, 10 serigala Beast Tamer: 2 per senjata di toko, sisanya jatuh dari monster
  var ATR_KELAS = {
    buku: { langka: { dmg: 4, heal: 8, mp: 30 }, epik: { dmg: 7, heal: 14, cd: 6, hp: 30 }, legenda: { dmg: 12, heal: 22, cd: 10, mana: 20, hp: 60 } },
    tinju: { langka: { dmg: 5, sta: 8, def: 6 }, epik: { dmg: 8, def: 12, aspd: 8, hisap: 3 }, legenda: { dmg: 13, def: 20, aspd: 14, krit: 8, hp: 40 } },
    staf: { langka: { dmg: 4, srg: 12, hp: 25 }, epik: { dmg: 7, srg: 22, hp: 45, hisap: 3 }, legenda: { dmg: 12, srg: 40, hp: 80, hpr: 10 } }
  };
  var HARGA_KELAS = { buku: { 0: 160, 2: 320 }, tinju: { 0: 160, 4: 320 }, staf: { 0: 170, 1: 330 } };
  ['buku', 'tinju', 'staf'].forEach(function (j) {
    SKIN_KELAS[j].forEach(function (d, i) {
      var c = '#' + ('000000' + SK_EL[d[1]][3].toString(16)).slice(-6), h = HARGA_KELAS[j][i] || 0;
      BAWAAN.push({ id: 'sk-' + j + '-' + i, nama: d[0], jenis: 'senjata', untuk: j, warna: c, kilau: c, harga: h, langka: d[3], bos: !h, sk: i, atribut: ATR_KELAS[j][d[3]] });
    });
  });
  // 20 tongkat dan skin ke 11-20 pedang, tombak, palu, busur
  SKIN_KELAS.tongkat.forEach(function (d, i) {
    var c = '#' + ('000000' + SK_EL[d[1]][3].toString(16)).slice(-6), h = i === 0 ? 170 : i === 2 ? 330 : 0;
    BAWAAN.push({ id: 'sk-tongkat-' + i, nama: d[0], jenis: 'senjata', untuk: 'tongkat', warna: c, kilau: c, harga: h, langka: d[3], bos: !h, sk: i });
  });
  var LANGKA_VARIAN = ['langka', 'langka', 'epik', 'langka', 'epik', 'legenda', 'epik', 'langka', 'epik', 'legenda'];
  Object.keys(VARIAN).forEach(function (j) {
    VARIAN[j].forEach(function (v, n) {
      var c = '#' + ('000000' + SK_EL[v[1]][3].toString(16)).slice(-6);
      BAWAAN.push({ id: 'sk-' + j + '-' + (n + 10), nama: v[0], jenis: 'senjata', untuk: j, warna: c, kilau: c, harga: 0, langka: LANGKA_VARIAN[n], bos: true, sk: n + 10 });
    });
  });
  // atribut tiap skin berbeda: serangan naik menurut kelangkaan, ditambah pasangan atribut khas senjatanya
  var ATR_KHAS = {
    pedang: ['aspd', 'krit', 'hisap', 'hp', 'kec', 'def'], tombak: ['krit', 'kec', 'aspd', 'sta', 'hisap', 'hp'], palu: ['hp', 'def', 'hpr', 'cd', 'sta', 'hisap'], busur: ['krit', 'aspd', 'kec', 'sta', 'koin', 'hisap'],
    tongkat: ['mana', 'mp', 'cd', 'krit', 'hp', 'koin'], buku: ['heal', 'mp', 'cd', 'mana', 'hp', 'def'], staf: ['srg', 'hpr', 'hp', 'mana', 'def', 'kec'], tinju: ['def', 'sta', 'aspd', 'hpr', 'hisap', 'krit']
  };
  var NILAI_ATR = { aspd: 6, krit: 5, hisap: 2, hp: 25, kec: 4, def: 8, sta: 8, hpr: 5, cd: 4, koin: 10, mana: 8, mp: 30, heal: 8, srg: 12 };
  var KALI_LANGKA = { langka: 1, epik: 1.7, legenda: 2.6 };
  var PASANGAN = [[0, 1], [2, 3], [4, 5], [0, 2], [1, 3], [0, 4], [2, 5], [1, 4], [3, 5], [0, 3], [1, 2], [4, 0], [5, 1], [3, 4], [2, 4], [0, 5], [1, 5], [3, 2], [4, 3], [5, 2]];
  BAWAAN.forEach(function (o) {
    var khas = ATR_KHAS[o.untuk]; if (!khas || !(o.sk >= 0)) return;
    var kali = KALI_LANGKA[o.langka], a = { dmg: Math.round(4 * kali + (o.sk % 4) + (o.untuk === 'palu' ? 2 : 0)) };
    PASANGAN[o.sk].forEach(function (p, n) { var k = khas[p]; a[k] = Math.round(NILAI_ATR[k] * kali * (n ? 0.7 : 1) + (o.sk % 3)); });
    if (o.langka === 'legenda') { var t = khas[(PASANGAN[o.sk][0] + 3) % 6]; if (!a[t]) a[t] = Math.round(NILAI_ATR[t] * 1.3); }
    o.atribut = a;
  });
  // harga skin senjata di toko dibuat 3 kali lipat
  BAWAAN.forEach(function (o) { if (o.jenis === 'senjata' && o.harga) o.harga *= 3; });
  function hanyaJatuh(b) { return b.sk >= 0 && b.bos; }
  var KAT = {}, DAFTAR = [];
  function wr6(v, d) { return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(v || '')) ? String(v) : d; }
  function slug(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 20) || 'x'; }
  function barang(o, def, id) {
    if (!o || typeof o !== 'object') return null;
    var j = String(o.jenis || def); if (j !== 'ramuan' && !SLOT[j]) j = def; if (j !== 'ramuan' && !SLOT[j]) return null;
    var a = o.atribut && typeof o.atribut === 'object' ? o.atribut : {}, at = {}, i, k, v, untuk = SENJATA[o.untuk] ? o.untuk : 'pedang', css = wr6(o.warna, '#94a3b8');
    for (i = 0; i < ATR.length; i++) { k = ATR[i][0]; v = Math.round(angka(a[k], 0, ATR_BATAS[k][0], ATR_BATAS[k][1])); if (v) at[k] = v; }
    var b = { id: id, nama: String(o.nama || 'Barang').slice(0, 24), jenis: j, untuk: j === 'senjata' ? untuk : null, langka: LANGKA[o.langka] ? o.langka : 'biasa', atr: at, harga: Math.round(angka(o.harga, 0, 0, 9999)),
      warna: warnaHex(css), warnaCss: css, kilau: o.kilau ? warnaHex(wr6(o.kilau, '#ffffff')) : null, kilauCss: wr6(o.kilau, ''), model: String(o.model || '').slice(0, 12), sk: (o.sk >= 0 ? o.sk | 0 : -1), lama: !!o.lama, bos: !!o.bos, efek: null, nilai: 0 };
    if (j === 'ramuan') { b.efek = ['hp', 'en', 'kuat'].indexOf(o.efek) >= 0 ? o.efek : 'hp'; b.nilai = Math.round(angka(o.nilai, 50, 5, 100)); }
    b.ikon = j === 'senjata' ? SENJATA[untuk].ikon : j === 'ramuan' ? '🧪' : SLOT[j].ikon; return b;
  }
  (function () {
    BAWAAN.forEach(function (o) { var b = barang(o, o.jenis, o.id); if (b) { KAT[b.id] = b; if (!o.lama) DAFTAR.push(b); } });
    [['skin', 'senjata'], ['perlengkapan', 'baju']].forEach(function (p) {
      (Array.isArray(C[p[0]]) ? C[p[0]] : []).slice(0, 40).forEach(function (o, n) {
        var b = barang(o, p[1], 'u-' + slug(o && o.nama || p[0] + n)); if (!b) return; var id = b.id, c = 2; while (KAT[b.id]) b.id = id + '-' + c++;
        b.dev = true; b.bos = (typeof o.dropBos === 'boolean') ? o.dropBos : b.harga === 0; if (b.jenis === 'ramuan') b.bos = false; KAT[b.id] = b; DAFTAR.push(b);
      });
    });
  })();
  function teksAtr(b) {
    var l = []; ATR.forEach(function (a) { var v = b.atr[a[0]]; if (v) l.push((v > 0 ? '+' : '') + v + a[2] + ' ' + a[1]); });
    if (b.jenis === 'ramuan') l.push(b.efek === 'hp' ? 'Pulihkan ' + b.nilai + '% nyawa' : b.efek === 'en' ? 'Isi energi penuh' : '+50% serangan ' + b.nilai + ' detik');
    return l.join(' • ') || 'Hanya hiasan';
  }
  function hargaJual(b) { return Math.max(5, Math.round(b.harga ? b.harga * 0.5 : LANGKA[b.langka].jual)); }
  // ---------- atribut yang selalu aktif per senjata (berlaku dengan atau tanpa skin) ----------
  var PASIF = {
    pedang: { nama: 'Pedang Ksatria', atr: { aspd: 15, krit: 10, hisap: 8, hp: 80 } },
    tombak: { nama: 'Tombak Penjelajah', atr: { krit: 15, kec: 10, aspd: 10, sta: 20 } },
    palu: { nama: 'Palu Benteng', atr: { hp: 200, def: 40, hpr: 15, cd: 10 } },
    busur: { nama: 'Busur Elang', atr: { krit: 20, aspd: 15, kec: 15, sta: 15 } },
    tongkat: { nama: 'Tongkat Arkana', atr: { mana: 25, mp: 200, cd: 20, dmg: 8 } },
    buku: { nama: 'Buku Doa Suci', atr: { mana: 20, mp: 150, cd: 15, heal: 20 } },
    belati: { nama: 'Belati Bayangan', atr: { aspd: 20, krit: 25, kec: 10, hisap: 10 } },
    staf: { nama: 'Staf Akar Hutan', atr: { hpr: 20, srg: 30, hp: 150, mana: 10 } },
    tinju: { nama: 'Bungkus Tinju Naga', atr: { hpr: 15, def: 30, cd: 10, sta: 20 } }
  };
  function teksPasif() { var p = PASIF[senjataAktif]; if (!p) return ''; var l = []; ATR.forEach(function (a) { var v = p.atr[a[0]]; if (v) l.push(a[1] + ' +' + v + a[2]); }); return p.nama + ' (Selalu Aktif): ' + l.join(' • '); }
  var S = { dmg: 0, hp: 0, kec: 0, krit: 0, hisap: 0, koin: 0 }, tSimpan = 0, tPenuh = -9, petunjukToko = false;
  function adaTas(id) { for (var i = 0; i < P.tas.length; i++) if (P.tas[i].id === id) return i; return -1; }
  function punya(id) { var b = KAT[id]; return adaTas(id) >= 0 || (b && P.pakai[b.jenis] === id); }
  function tasPenuh(id) { var b = KAT[id]; return P.tas.length >= TAS_MAKS && !(b && b.jenis === 'ramuan' && adaTas(id) >= 0); }
  function tambahTas(id, n) {
    var b = KAT[id]; if (!b) return false; n = n || 1;
    if (b.jenis === 'ramuan') { var i = adaTas(id); if (i >= 0) { P.tas[i].jml = Math.min(99, P.tas[i].jml + n); return true; } }
    if (P.tas.length >= TAS_MAKS) return false; P.tas.push({ id: id, jml: b.jenis === 'ramuan' ? n : 1 }); return true;
  }
  function kurangTas(id, n) { var i = adaTas(id); if (i < 0) return false; P.tas[i].jml -= (n || 1); if (P.tas[i].jml <= 0) P.tas.splice(i, 1); return true; }
  function jmlRamuan(id) { var i = adaTas(id); return i >= 0 ? P.tas[i].jml : 0; }
  function hitungStat() {
    S = {}; ATR.forEach(function (a) { S[a[0]] = 0; });
    if (PASIF[senjataAktif]) for (var pk in PASIF[senjataAktif].atr) S[pk] += PASIF[senjataAktif].atr[pk];
    URUT_SLOT.forEach(function (s) { var b = KAT[P.pakai[s]]; if (b) for (var k in b.atr) S[k] += b.atr[k]; });
    var a = P.alok; S.krit += a.critR || 0; S.kec += (a.spd || 0) * 2;
    S.cd = Math.min(50, S.cd); P.enMax = 100 + (a.mp || 0) * 10 + S.mp; if (P.en > P.enMax) P.en = P.enMax;
    P.dmg = Math.max(1, Math.round((P.dmgD + (a.atk || 0) * 3 + S.dmg + (P.kuat > 0 ? Math.round(P.dmgD * 0.5) : 0)) * (P.rajaT > 0 ? 1.5 : 1))); P.hpMax = Math.max(30, Math.round((P.hpD + (a.hp || 0) * 25 + S.hp) * (PERAN[senjataAktif] ? PERAN[senjataAktif].hp : 1))); if (P.hp > P.hpMax) P.hp = P.hpMax;
  }
  // ---------- poin status: 3 poin tiap naik level ----------
  var POIN_PER_LEVEL = 3, KUNCI_POIN = ['hp', 'mp', 'atk', 'def', 'critR', 'critD', 'spd', 'hpR', 'mpR'];
  function poinSisa() { var t = 0; KUNCI_POIN.forEach(function (k) { t += P.alok[k] || 0; }); return Math.max(0, (P.lv - 1) * POIN_PER_LEVEL - t); }
  function muatPoin(j) { var h = {}, sisa = (P.lv - 1) * POIN_PER_LEVEL; KUNCI_POIN.forEach(function (k) { var n = Math.max(0, Math.min(sisa, (j && j[k]) | 0)); if (n) h[k] = n; sisa -= n; }); return h; }
  function tambahPoin(k) {
    if (KUNCI_POIN.indexOf(k) < 0 || !poinSisa()) return false;
    var hpLama = P.hpMax; P.alok[k] = (P.alok[k] || 0) + 1; hitungStat();
    if (k === 'hp') P.hp = Math.min(P.hpMax, P.hp + P.hpMax - hpLama); if (k === 'mp') P.en = Math.min(P.enMax, P.en + 10);
    sfx('koin'); simpanProgres(); perbaruiHud(); return true;
  }
  function regenMp() { return Math.round((3 + (P.alok.mpR || 0) * 0.5) * (1 + (S.mana || 0) / 100) * 10) / 10; }
  // HP regen dari atribut: 20% = 1% nyawa maksimum per detik
  function regenHp() { return (P.alok.hpR || 0) * 0.5 + P.hpMax * 0.05 * (S.hpr || 0) / 100; }
  function jedaCd(d) { return d * (1 - (S.cd || 0) / 100); }
  function kaliHeal() { return 1 + (S.heal || 0) / 100; }
  function defTotal() { return (P.alok.def || 0) * 4 + (S.def || 0); }
  function critKali() { return 1.8 + (P.alok.critD || 0) * 0.05; }
  function bersihHias(M, key) { (M[key] || []).forEach(function (x) { if (x.parent) x.parent.remove(x); }); M[key] = []; }
  function tandaHias(M, key, mesh) { (M[key] = M[key] || []).push(mesh); return mesh; }
  function pasangPenampilan() {
    var M = P.m, pm = C.pemain, sk = KAT[P.pakai.senjata], bj = KAT[P.pakai.baju], tp = KAT[P.pakai.topi], sp = KAT[P.pakai.sepatu], jm = KAT[P.pakai.jimat];
    if (sk && !cocokSenjata(sk)) { P.tas.push({ id: P.pakai.senjata, jml: 1 }); delete P.pakai.senjata; sk = null; }   // simpanan lama: kembalikan ke tas
    senjataAktif = senjataDasar; P.sjn = SENJATA[senjataAktif]; P.kilau = sk ? sk.kilau : null; hitungStat();
    pasangSenjata(M, senjataAktif, sk ? sk.warna : warnaHex(warna(pm.senjata, '#e5e7eb')), sk ? sk.kilau : null, !!sk, sk);
    bersihHias(M, 'hBaju'); M.torso.material.color.setHex(bj ? bj.warna : (KARAKTER[karAktif].w ? KARAKTER[karAktif].w.baju : warnaHex(warna(pm.warna, '#3b82f6'))));
    if (M.tameng) M.tameng.visible = senjataAktif === 'palu' && !M.skPerisai;
    (M.otot || []).forEach(function (o) { o.material.color.copy(M.torso.material.color).multiplyScalar(o.userData.terang); });
    (M.rambut || []).forEach(function (r) { r.visible = !(tp && r.position.y > 2.55); });
    if (bj) {
      var B = function (a, b2, c, wrn, x, y, z) { return tandaHias(M, 'hBaju', bagian(M.badan, a, b2, c, wrn, x, y, z)); }, trg = warnaMod(bj.warna, 1.3), gl = warnaMod(bj.warna, 0.6);
      B(0.84, 0.12, 0.5, 0x3f2a14, 0, 0.98, 0);
      if (bj.model === 'zirah') { B(0.45, 0.24, 0.55, trg, -0.56, 1.98, 0); B(0.45, 0.24, 0.55, trg, 0.56, 1.98, 0); B(0.62, 0.55, 0.1, trg, 0, 1.45, 0.26); }
      else if (bj.model === 'jubah') { B(0.9, 0.9, 0.52, bj.warna, 0, 0.82, 0); B(0.92, 0.1, 0.54, 0xffd166, 0, 1.0, 0); }
      else { B(0.12, 0.9, 0.06, gl, -0.2, 1.4, 0.24).rotation.z = 0.5; B(0.12, 0.9, 0.06, gl, 0.2, 1.4, 0.24).rotation.z = -0.5; }
    }
    bersihHias(M, 'hPeran');
    (function () {
      var R = function (par, a, b2, c, wrn, x, y, z) { return tandaHias(M, 'hPeran', bagian(par, a, b2, c, wrn, x, y, z)); }, bw = bj ? bj.warna : warnaHex(warna(pm.warna, '#3b82f6')), tr = warnaMod(bw, 1.35);
      if (senjataAktif === 'palu') {   // Tank: pelindung bahu besar + tameng di tangan kiri
        R(M.badan, 0.6, 0.34, 0.7, 0x9ca3af, -0.62, 1.98, 0); R(M.badan, 0.6, 0.34, 0.7, 0x9ca3af, 0.62, 1.98, 0); R(M.badan, 0.9, 0.5, 0.1, 0x9ca3af, 0, 1.5, 0.27);
        if (!M.tameng && !M.skPerisai) isiTameng(function (a, b2, c, wr, x, y, z) { R(M.sikuL || M.lk, a, b2, c, wr, x - 0.12, y - 0.55 - (M.sikuL ? SIKU_Y : 0), z + 0.3); });
      } else if (senjataAktif === 'busur') {   // Sniper: tudung, syal, tabung panah
        R(M.badan, 0.84, 0.3, 0.84, 0x14532d, 0, 2.62, -0.02); R(M.badan, 0.84, 0.5, 0.2, 0x14532d, 0, 2.38, -0.36); R(M.badan, 0.9, 0.2, 0.55, 0xfacc15, 0, 1.95, 0.02);
        R(M.badan, 0.28, 1.0, 0.28, 0x7c4a1e, 0.2, 1.5, -0.4).rotation.z = 0.25; for (var qi = 0; qi < 3; qi++) R(M.badan, 0.05, 0.3, 0.05, 0xf3f4f6, 0.28 + qi * 0.05, 2.1, -0.4);
      } else {   // Fighter: pelindung bahu bergaya hero + ikat kepala + jubah pendek
        R(M.badan, 0.5, 0.26, 0.62, tr, -0.58, 2.0, 0); R(M.badan, 0.5, 0.26, 0.62, tr, 0.58, 2.0, 0); R(M.badan, 0.82, 0.14, 0.5, 0xfacc15, 0, 1.0, 0);
        R(M.badan, 0.76, 0.12, 0.76, 0xdc2626, 0, 2.5, 0); R(M.badan, 0.7, 0.9, 0.08, 0xdc2626, 0, 1.4, -0.3);
      }
    })();
    bersihHias(M, 'hTopi');
    if (tp) {
      var Tt = function (a, b2, c, wrn, x, y, z) { return tandaHias(M, 'hTopi', bagian(M.badan, a, b2, c, wrn, x, y, z)); };
      if (tp.model === 'mahkota') { Tt(0.8, 0.22, 0.8, tp.warna, 0, 2.7, 0); [[-0.32, -0.32], [0.32, -0.32], [-0.32, 0.32], [0.32, 0.32], [0, 0.36]].forEach(function (q) { Tt(0.14, 0.26, 0.14, tp.warna, q[0], 2.92, q[1]); }); Tt(0.14, 0.14, 0.05, 0xef4444, 0, 2.7, 0.41); }
      else if (tp.model === 'topi') { Tt(1.15, 0.08, 1.15, tp.warna, 0, 2.55, 0); Tt(0.7, 0.34, 0.7, tp.warna, 0, 2.76, 0); Tt(0.72, 0.1, 0.72, 0x3f2a14, 0, 2.66, 0); }
      else { Tt(0.88, 0.42, 0.88, tp.warna, 0, 2.66, 0); Tt(0.1, 0.42, 0.06, warnaMod(tp.warna, 0.7), 0, 2.3, 0.44); Tt(0.12, 0.3, 0.7, 0xdc2626, 0, 2.98, 0); }
    }
    bersihHias(M, 'hSepatu'); if (sp) [M.lututL || M.kk, M.lututR || M.kn].forEach(function (k) { tandaHias(M, 'hSepatu', bagian(k, 0.42, 0.3, 0.5, sp.warna, 0, -0.78 - (M.lututL ? LUTUT_Y : 0), 0.06)); });
    bersihHias(M, 'hJimat'); if (jm) { tandaHias(M, 'hJimat', bagian(M.badan, 0.18, 0.18, 0.07, jm.warna, 0, 1.78, 0.27)); tandaHias(M, 'hJimat', bagian(M.badan, 0.4, 0.04, 0.05, 0xfde68a, 0, 1.9, 0.26)); }
    M.bahan = []; M.kilatT = 0;
  }
  function sesuaikan(diam) { hitungStat(); pasangPenampilan(); if (!diam) simpanProgres(); perbaruiHud(); }
  function cocokSenjata(b) { return b.jenis !== 'senjata' || b.untuk === senjataDasar; }
  // ganti perlengkapan dikunci saat bertarung, kecuali sudah aman di dalam kota atau guild (monster tidak bisa masuk)
  function terkunciTempur() { return dalamTempur() && !(dg && dg.guild) && !dalamKota(P.x, P.z); }
  function pakaiBarang(id) {
    if (terkunciTempur()) { angkaDamage(P.x, 3, P.z, 'Saat bertarung hanya bisa minum ramuan', 'sakit'); return false; }
    var b = KAT[id], i = adaTas(id); if (!b || i < 0 || b.jenis === 'ramuan' || !cocokSenjata(b)) return false;
    var lama = P.pakai[b.jenis]; P.tas.splice(i, 1); if (lama) P.tas.push({ id: lama, jml: 1 }); P.pakai[b.jenis] = id; sfx('naik'); sesuaikan(); return true;
  }
  function lepasBarang(slot) {
    if (terkunciTempur()) { angkaDamage(P.x, 3, P.z, 'Saat bertarung hanya bisa minum ramuan', 'sakit'); return false; }
    var id = P.pakai[slot]; if (!id || P.tas.length >= TAS_MAKS) return false; P.tas.push({ id: id, jml: 1 }); delete P.pakai[slot]; sfx('klik'); sesuaikan(); return true;
  }
  function pakaiRamuan(id) {
    var b = KAT[id]; if (!b || b.jenis !== 'ramuan' || adaTas(id) < 0 || (status !== 'MAIN' && status !== 'MENU')) return 'tidak ada';
    if (b.efek === 'hp') { if (P.hp >= P.hpMax) return 'Nyawa sudah penuh'; var h = Math.round(P.hpMax * b.nilai / 100); P.hp = Math.min(P.hpMax, P.hp + h); angkaDamage(P.x, 3, P.z, '+' + h + ' HP', 'sembuh'); }
    else if (b.efek === 'en') { if (P.en >= P.enMax) return 'Energi sudah penuh'; P.en = P.enMax; angkaDamage(P.x, 3, P.z, 'Energi penuh!', 'sembuh'); }
    else { P.kuat = b.nilai; hitungStat(); angkaDamage(P.x, 3, P.z, 'Kekuatan naik!', 'kritis'); }
    kurangTas(id, 1); sfx('naik'); partikel(P.x, 1.5, P.z, 12, 0x9dff9d); simpanProgres(); perbaruiHud(); return 'ok';
  }
  function ramuanCepat(id) { id = id || 'rm-nyawa'; var r = pakaiRamuan(id); if (r === 'tidak ada') angkaDamage(P.x, 3, P.z, 'Tidak punya ' + (KAT[id] ? KAT[id].nama : 'ramuan'), 'sakit'); else if (r !== 'ok') angkaDamage(P.x, 3, P.z, r, 'sakit'); }
  function dapatKoin(n) {
    P.koin += n; angkaDamage(P.x, 2.6, P.z, '+' + n + ' 🪙', 'koin'); sfx('koin');
    if (!petunjukToko) { petunjukToko = true; $('dialog-nama').textContent = 'Koin!'; $('dialog-teks').textContent = 'Belanjakan koinmu di Pandai Besi atau Penjual Ramuan di pasar kota (tombol 🏰 untuk pulang). Skin dan perlengkapan ada di tombol 🎒.'; tampil('dialog', true); clearTimeout(bicara.t); bicara.t = setTimeout(function () { tampil('dialog', false); }, 6000); }
    if (waktu - tSimpan > 4) { tSimpan = waktu; simpanProgres(); }
  }
  function ambilBarang(ob) {
    var b = KAT[ob.id]; if (!b) return true;
    if (tasPenuh(ob.id)) { if (waktu - tPenuh > 2) { tPenuh = waktu; angkaDamage(P.x, 3, P.z, 'Tas penuh!', 'sakit'); } return false; }
    tambahTas(ob.id, 1); angkaDamage(P.x, 3, P.z, '🎁 ' + b.nama, 'kritis'); sfx('naik'); simpanProgres(); return true;
  }
  function pilihJatuhan(tk) {
    var bobot = {}, tot = 0, k, r, pilih = 'biasa';
    for (k in LANGKA) { bobot[k] = LANGKA[k].bobot * (k === 'biasa' ? Math.max(0.2, 1 - tk * 0.1) : 1 + tk * (k === 'legenda' ? 0.25 : 0.12)); tot += bobot[k]; }
    r = Math.random() * tot; for (k in bobot) { if (r < bobot[k]) { pilih = k; break; } r -= bobot[k]; }
    var semua = DAFTAR.filter(function (b) { return b.bos && b.jenis !== 'ramuan' && cocokSenjata(b) && !punya(b.id); }), cocok = semua.filter(function (b) { return b.langka === pilih; }), df = cocok.length ? cocok : semua;
    return df.length ? df[Math.floor(Math.random() * df.length)] : null;
  }
  var skV = null;
  function skPercik(m) { if (!m.sj || !m.skPart) return; skV = skV || new THREE.Vector3(); skV.set(0, rnd(0.2, 1.9), 0); m.sj.localToWorld(skV); partikel(skV.x, skV.y, skV.z, 1, m.skPart); }
  function pilihSkin(elit) {
    var pool = DAFTAR.filter(function (b) { return b.sk >= 0 && b.bos && cocokSenjata(b) && !punya(b.id); }), tot = 0, r, i, w = [];
    pool.forEach(function (b) { var x = (b.langka === 'langka' ? 60 : b.langka === 'epik' ? 30 : 10) * (elit && b.langka !== 'langka' ? 1.6 : 1) * (b.untuk === senjataDasar ? 1 : 0.5); w.push(x); tot += x; });
    r = Math.random() * tot; for (i = 0; i < pool.length; i++) { if (r < w[i]) return pool[i]; r -= w[i]; } return null;
  }
  function jatuhanMusuh(e) {
    var itS = null;
    var kn = Math.max(1, Math.round((6 + e.t.hp * 0.14 + e.t.serangan * 0.5) * (e.t.elit ? 2.2 : 1) * (e.t.bos ? 2 + tahap * 0.5 : 1) * (1 + S.koin / 100) * rnd(0.85, 1.15) * 0.4)), np = e.t.bos ? 6 : (e.t.elit ? 3 : Math.min(3, 1 + Math.floor(kn / 14))), i;
    for (i = 0; i < np; i++) jatuhOrb(e.x + rnd(-1.3, 1.3), e.z + rnd(-1.3, 1.3), 'koin', Math.max(1, Math.round(kn / np)));
    if (e.t.bos) {
      if (Math.random() < Math.min(0.85, 0.45 + 0.06 * (tahap - 1))) { var it = pilihJatuhan(tahap - 1); if (it) { jatuhOrb(e.x, e.z + 1.5, 'barang', 0, it.id); angkaDamage(e.x, 4.2, e.z, '🎁 ' + LANGKA[it.langka].nama + '!', 'kritis'); } }
    } else if (Math.random() < (e.t.elit ? 0.07 : 0.014) * (1 + (tahap - 1) * 0.15) * (malamKah() ? 1.5 : 1) && (itS = pilihSkin(e.t.elit))) {
      jatuhOrb(e.x + rnd(-1, 1), e.z + rnd(-1, 1), 'barang', 0, itS.id); angkaDamage(e.x, 4.2, e.z, '🎁 Skin ' + LANGKA[itS.langka].nama + '!', 'kritis');
    } else if (Math.random() < (e.t.elit ? 0.3 : 0.09) * (e.t.mini != null ? 1.4 : 1)) {
      var idb = null;
      if (e.t.elit) { var dk = DAFTAR.filter(function (b) { return !b.bos && b.jenis !== 'ramuan' && b.harga > 0 && cocokSenjata(b) && !punya(b.id); }); if (dk.length) idb = dk[Math.floor(Math.random() * dk.length)].id; }
      if (!idb) idb = Math.random() < 0.65 ? 'rm-nyawa' : 'rm-energi';
      jatuhOrb(e.x + rnd(-1, 1), e.z + rnd(-1, 1), 'barang', 0, idb);
    }
  }

  // ---------- animasi pemain: diam, jalan, lari, lompat, hindar, serang tiap senjata, jurus putar ----------
  function ease(a, b, x) { var t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
  function poseSerang(u, jn, c, L) {
    var p1 = ease(0, 0.4, u), p2 = ease(0.4, 0.72, u), a = {};
    function K(l, wv, sv) { return l + (wv - l) * p1 + (sv - wv) * p2; }
    var maju = c % 2 ? 1 : -1;   // kaki depan berganti tiap kombo
    if (jn === 'tombak' || jn === 'staf') {
      a.rkx = K(L.rkx, 0.5, -1.4); a.sx = K(0, -0.2, 1.75); a.sy = K(0, 0.25, -0.55); a.bx = K(L.bx, -0.12, 0.3); a.lkx = K(L.lkx, 0.4, -0.5);
      a.kk = K(L.kk, 0.35 * maju, -0.55 * maju); a.kn = K(L.kn, -0.35 * maju, 0.5 * maju);
      if (c === 3) { a.by = K(0, 0.9, -1.1); a.rkz = K(0, 0.4, -0.2); }
    } else if (jn === 'palu') {
      a.rkx = K(L.rkx, -3.0, 0.45); a.lkx = K(L.lkx, -2.8, 0.1); a.bx = K(L.bx, -0.35, 0.6); a.kk = K(L.kk, 0.3, -0.5); a.kn = K(L.kn, -0.3, 0.4);
      if (c === 3) a.by = K(0, 0.5, -0.4);
    } else if (jn === 'busur' || jn === 'tongkat' || jn === 'buku') {
      a.rkx = K(L.rkx, -1.45, -1.5); a.lkx = K(L.lkx, -1.45, -0.8); a.lkz = K(0, -0.2, -0.6); a.by = K(0, 0.5, 0.45); a.bx = K(L.bx, 0, -0.08); a.kk = K(L.kk, -0.2, -0.2); a.kn = K(L.kn, 0.2, 0.2);
    } else if (c === 3) {   // pedang, kombo 3: tebasan dari atas
      a.rkx = K(L.rkx, -3.0, 0.5); a.lkx = K(L.lkx, -2.4, 0.1); a.bx = K(L.bx, -0.3, 0.6); a.kk = K(L.kk, 0.3, -0.55); a.kn = K(L.kn, -0.3, 0.5);
    } else if (c === 2) {   // pedang, kombo 2: tebasan balik ke luar
      a.rkx = K(L.rkx, -1.5, -0.5); a.rkz = K(0, -0.7, 0.9); a.by = K(0, -0.6, 0.8); a.bx = K(L.bx, 0, 0.18); a.kk = K(L.kk, -0.3, 0.45); a.kn = K(L.kn, 0.3, -0.35);
    } else {                // pedang, kombo 1: tebasan menyilang
      a.rkx = K(L.rkx, -2.3, -0.2); a.rkz = K(0, 0.7, -0.6); a.by = K(0, 0.6, -0.7); a.bx = K(L.bx, -0.1, 0.2); a.kk = K(L.kk, 0.3, -0.45); a.kn = K(L.kn, -0.3, 0.4); a.lkx = K(L.lkx, -0.3, -0.9);
    }
    return a;
  }
  function poseSkill(u) { return { by: u < 0.78 ? 6.283 * ease(0, 0.78, u) : 0, lkz: -1.45, rkz: 1.45, lkx: 0, rkx: -1.57, kk: -0.5, kn: 0.5, bx: 0.1, sx: 0.3 }; }
  function sikuSerang(a, u, jn, c, L) {
    var p1 = ease(0, 0.4, u), p2 = ease(0.4, 0.72, u);
    function K(l, wv, sv) { return l + (wv - l) * p1 + (sv - wv) * p2; }
    if (jn === 'tinju') {   // pukulan bergantian kanan dan kiri
      var kn = c !== 2;
      a.rkx = kn ? K(L.rkx, 0.35, -1.55) : K(L.rkx, -0.7, -0.6); a.sr = kn ? K(L.sr, -2.0, -0.02) : K(L.sr, -1.7, -1.8);
      a.lkx = kn ? K(L.lkx, -0.7, -0.6) : K(L.lkx, 0.35, -1.55); a.sl = kn ? K(L.sl, -1.7, -1.8) : K(L.sl, -2.0, -0.02);
      a.rkz = 0; a.lkz = 0; a.by = K(0, kn ? -0.45 : 0.45, kn ? 0.5 : -0.5); a.sx = 0;
    } else if (jn === 'busur' || jn === 'tongkat' || jn === 'buku') { a.sr = K(L.sr, -0.1, -0.1); a.sl = K(L.sl, -1.9, -0.5); }
    else { a.sr = K(L.sr, -1.5, -0.1); a.sl = K(L.sl, -0.9, -0.7); }
  }
  function animPemain(dt, gerak, kec) {
    var M = P.m, w = P.langkah, lari = Math.max(0, Math.min(1, (kec - 3.2) / 2.6)), amp = gerak ? 0.5 + lari * 0.55 : 0, ay = Math.sin(w) * amp, air = !P.tanah, dash = P.hindarT > 0, napas = Math.sin(waktu * 2.2);
    var L = { kk: ay, kn: -ay, lkx: -ay * 1.05 + napas * 0.03, lkz: 0, rkx: -0.2 + ay * 0.55 + napas * 0.02, rkz: 0, bx: gerak ? 0.05 + lari * 0.14 : 0, by: 0, bz: 0, bpy: gerak ? Math.abs(Math.sin(w)) * (0.05 + lari * 0.07) : napas * 0.015, sx: 0, sy: 0 };
    var lari_ = gerak ? lari : 0;
    L.sl = -0.18 - lari_ * 1.1 - Math.max(0, ay) * 0.45; L.sr = -0.18 - lari_ * 0.9 - Math.max(0, -ay) * 0.45;
    L.tl = gerak ? Math.max(0, -Math.cos(w)) * (0.7 + lari * 0.8) + 0.1 : 0.05; L.tr = gerak ? Math.max(0, Math.cos(w)) * (0.7 + lari * 0.8) + 0.1 : 0.05;
    if (senjataAktif === 'tinju' && !gerak) { L.lkx = -0.55; L.rkx = -0.45; L.sl = -1.7; L.sr = -1.6; L.lkz = -0.05; }   // kuda-kuda petinju
    if (P.tahan && !dash) { L.lkx = -1.45; L.lkz = -0.25; L.bx = 0.12; L.rkx = -0.5; L.sl = -0.7; }
    if (dash) { L.kk = 0.9; L.kn = -0.5; L.lkx = 0.9; L.rkx = 0.8; L.bx = 0.75; L.bz = 0.25; L.bpy = 0; }
    else if (P.terjun) { L.kk = 0.1; L.kn = 0.1; L.lkx = -2.9; L.rkx = -2.9; L.bx = 0.2; L.sx = -0.4; L.bpy = 0; }
    else if (air) { var naik = P.vy > 0; L.kk = naik ? -0.7 : 0.5; L.kn = naik ? 0.3 : -0.6; L.lkx = naik ? -2.4 : -0.6; L.lkz = naik ? -0.3 : -0.9; L.rkx = naik ? -2.2 : -0.5; L.rkz = naik ? 0.3 : 0.9; L.bx = naik ? -0.05 : 0.12; L.bpy = 0; }
    if (!dash && !P.terjun && senjataAktif !== 'busur' && senjataAktif !== 'tongkat' && senjataAktif !== 'buku') {   // diam & jalan: senjata jarak dekat dipegang tegak
      var tegak = { pedang: 0.2, palu: 0.12, tombak: 0.04, belati: 0.2, staf: 0.04 }[senjataAktif];
      if (tegak !== undefined) { if (!air) L.rkx = -0.35 + ay * 0.2 + napas * 0.02; L.rkz += senjataAktif === 'palu' ? 0.2 : 0.06; L.sx = tegak - L.rkx - (M.sjRX === undefined ? 1.25 : M.sjRX); }
    }
    if (dash) { L.tl = 0.3; L.tr = 1.3; L.sl = -0.9; L.sr = -0.9; }
    else if (P.terjun) { L.tl = 0.7; L.tr = 0.7; L.sl = -0.2; L.sr = -0.2; }
    else if (air) { L.tl = P.vy > 0 ? 1.2 : 0.35; L.tr = P.vy > 0 ? 0.6 : 0.7; L.sl = -0.7; L.sr = -0.7; }
    if (tunggang) { L.kk = L.kn = -1.45; L.tl = L.tr = 1.45; L.lkx = L.rkx = -0.7; L.lkz = -0.15; L.rkz = 0.15; L.bx = 0.1; L.by = L.bz = 0; L.bpy = 0; L.sl = L.sr = -0.9; }
    var F = L, kf, A = null, bl = 0;
    if (P.ayun > 0 && !P.terjun) {
      var u = 1 - P.ayun / (P.ayunDur || 0.28); bl = Math.min(1, (1 - u) / 0.22);
      var kar = P.ayunJenis === 'k' && P.sk && P.sk.k === senjataAktif;
      if (kar) bl = Math.min(1, u / 0.1, (1 - u) / 0.14);
      A = kar ? poseJurusKar(u * P.ayunDur) : P.ayunJenis === 'skill' ? poseSkill(u) : poseSerang(u, senjataAktif, P.combo || 1, L);
      if (!kar && P.ayunJenis !== 'skill') sikuSerang(A, u, senjataAktif, P.combo || 1, L);
      else if (!kar) { A.sl = -0.1; A.sr = -0.1; }
      if (A.sx === undefined) A.sx = 0;   // ayunan biasa tetap seperti semula, tidak ikut sudut pegang
      F = {}; for (kf in L) F[kf] = L[kf]; for (kf in A) F[kf] = L[kf] + (A[kf] - L[kf]) * bl;
      if (kar) F.by = A.by;   // putaran penuh tidak boleh diputar balik saat memudar
    }
    var q = P.pose || (P.pose = {}), r = Math.min(1, dt * 18);
    for (kf in F) { if (kf === 'by') q.by = F.by; else q[kf] = (q[kf] === undefined ? F[kf] : q[kf] + (F[kf] - q[kf]) * r); }
    M.kk.rotation.x = q.kk; M.kn.rotation.x = q.kn; M.lk.rotation.x = q.lkx; M.lk.rotation.z = q.lkz; M.rk.rotation.x = q.rkx; M.rk.rotation.z = q.rkz;
    M.badan.rotation.x = q.bx; M.badan.rotation.y = q.by; M.badan.rotation.z = q.bz; M.badan.position.y = q.bpy;
    if (M.sikuL) { M.sikuL.rotation.x = q.sl; M.sikuR.rotation.x = q.sr; M.lututL.rotation.x = q.tl; M.lututR.rotation.x = q.tr;
      if (!air && !dash) {   // lutut ditekuk: pinggul ikut turun agar telapak tetap di tanah
        var dl = 0.45 * Math.cos(q.kk) + 0.45 * Math.cos(q.kk + q.tl), dr = 0.45 * Math.cos(q.kn) + 0.45 * Math.cos(q.kn + q.tr); M.badan.position.y -= Math.max(0, 0.9 - Math.max(dl, dr)); } }
    if (M.sj) { M.sj.rotation.x = (M.sjRX === undefined ? 1.25 : M.sjRX) + (M.sjIkut ? 0 : q.sx - (M.sikuR ? q.sr : 0)); M.sj.position.y = (M.sjY === undefined ? -0.82 : M.sjY) + q.sy;
      var tl = P.ayunDur - P.ayun; M.sj.visible = !(P.ayun > 0 && P.ayunJenis === 'k' && P.sk && P.sk.k === 'tombak' && P.sk.i === 1 && tl > 0.45 && tl < 1.08); }
    if (M.jubahM) M.jubahM.rotation.x = 0.08 + lari * 0.5 + (gerak ? 0.15 : 0) + Math.sin(waktu * 7 + w) * (gerak ? 0.12 : 0.03) + (air ? 0.35 : 0) + (dash ? 0.8 : 0);
  }

  // ---------- keadaan ----------
  var status = 'JUDUL', tahap = 1, modeAktif = 'baru', multMusuh = 1, multBos = 1, tanggal = '', waktu = 0, skor = 0, kill = 0, bosMuncul = false, bosKalah = false, sfxNyala = true;
  var P, anak = [], musuh = [], peluru = [], orbs = [], efek = [], npcObj = null, npcBicara = 0, misiMulai = false;
  var kamera = { yaw: Math.PI, pitch: 0.38, jarak: 9 };
  var masuk = { x: 0, y: 0, serang: false, lompat: false, hindar: false, skill: false };

  function reset() {
    musuh.forEach(function (e) { scene.remove(e.m.akar); }); peluru.forEach(function (p) { scene.remove(p.mesh); }); orbs.forEach(function (o) { scene.remove(o.mesh); }); efek.forEach(function (f) { scene.remove(f.mesh); });
    if (P) scene.remove(P.m.akar); musuh.forEach(function (e) { if (e.bar) e.bar.remove(); });
    zona.forEach(function (q) { scene.remove(q.mesh); }); zona = []; jadwal = [];
    tahap = 1; musuh = []; peluru = []; anak.forEach(function (q) { scene.remove(q.mesh); }); anak = []; orbs = []; efek = []; partikelAktif.forEach(function (q) { q.mesh.visible = false; kolam.push(q); }); partikelAktif = []; skor = 0; kill = 0; bosMuncul = false; bosKalah = false; tungguTahap = 0; bosAktif = {}; bosPulih = {}; bosSisa = {}; samarAktif = {}; samarPulih = {}; samarSisa = {}; misiMulai = false; npcBicara = 0;
    hapusKawanSrg(); if (tunggang) { scene.remove(tunggang.m.akar); tunggang = null; } kunciTombolNaga = '';
    var pm = C.pemain, kr = KARAKTER[karAktif].w, m = kr ? buatKarakter(karAktif) : buatManusia(warnaHex(warna(pm.warna, '#3b82f6')), warnaHex(warna(pm.kulit, '#f1c27d')), 0x374151, warnaHex(warna(pm.senjata, '#e5e7eb')), 1, false);
    pasangSenjata(m, senjataAktif, warnaHex(warna(pm.senjata, '#e5e7eb'))); if (!kr) rambut(m, 0x3b2a1a, 0xb91c1c); scene.add(m.akar);
    P = { m: m, x: 0, y: 0, z: 6, vy: 0, vx: 0, vz: 0, hadap: Math.PI, hp: 100, hpMax: 100, en: 100, enMax: 100, alok: {}, lv: 1, xp: 0, xpNext: 40, dmg: 16, serangCd: 0, combo: 0, comboT: 0, ayun: 0, hindarT: 0, hindarCd: 0, kebal: 0, skillCd: 0, tanah: true, mati: 0, langkah: 0, terjun: false, sjn: SENJATA[senjataAktif], koin: 0, tas: [], pakai: {}, dmgD: 16, hpD: 100, kuat: 0, pose: null, ayunDur: 0.28, ayunJenis: 'serang', efekT: 0, efekCombo: 1, kilau: null };
    m.akar.position.set(P.x, 0, P.z); P.naga = { t: [], p: 0 }; P.jurusBeli = {}; P.misi = []; P.dgJeda = {}; P.dgKali = {}; P.rmBeli = null; P.buku = {}; P.misiSelesai = 0; P.papan = null; P.gelar = []; P.kunj = {}; P.kuburan = null; hapusKuburan(); P.sta = 100; P.staT = 0; P.staKosong = 0; P.tm = 100; P.tahan = false; P.tmT = 0; P.tmPatah = 0; P.rajaT = 0; P.defBuff = 0; hitungStat(); pasangPenampilan(); P.hp = P.hpMax; if (senjataAktif === 'staf') buatKawanSrg();
    if (npcObj) scene.remove(npcObj.m.akar);
    var n = C.npc || D.npc, nm = buatManusia(warnaHex(warna(n.warna, '#e9c46a')), 0xf1c27d, 0x6b4f2a, 0x8b5a2b, 1, false);
    pasangSenjata(nm, 'tongkat', 0xffd166); rambut(nm, 0xe5e7eb, null); nm.akar.position.set(-4, 0, -2); nm.akar.rotation.y = 0.8; scene.add(nm.akar);
    npcObj = { m: nm, x: -4, z: -2, nama: String(n.nama || 'Penduduk').slice(0, 20), dialog: (Array.isArray(n.dialog) && n.dialog.length ? n.dialog : D.npc.dialog).slice(0, 6).map(function (s) { return String(s).slice(0, 120); }), selesai: String(n.selesai || D.npc.selesai).slice(0, 120) };
    for (var i = 0; i < JUMLAH; i++) munculMusuh(false);
    perbaruiHud();
  }

  // memilih jenis monster liar sesuai bioma tempat muncul; makin jauh dari kota makin banyak jenis kuat terbuka
  // ---------- jurus bos: tiap bos punya 6 jurus berbeda (gabungan unik), tiap serangan ada tanda bahaya merah di tanah ----------
  var JR = {
    banting: { jarak: 5.5, tel: 0.9 }, tembak: { jarak: 9, tel: 0.6 }, terjang: { jarak: 11, tel: 0.6 }, panggil: { jarak: 13, tel: 0.7 },
    hujan: { jarak: 16, tel: 0.7 }, ledakan: { jarak: 7, tel: 0.9 }, garis: { jarak: 14, tel: 0.7 }, lompat: { jarak: 15, tel: 0.8 }, teleport: { jarak: 16, tel: 0.6 },
    pancar: { jarak: 12, tel: 0.7 }, beruntun: { jarak: 13, tel: 0.6 }, perisai: { jarak: 99, tel: 0.5 }, amuk: { jarak: 99, tel: 0.5 }, pusaran: { jarak: 13, tel: 0.8 }, lambat: { jarak: 9, tel: 0.7 },
    napasApi: { jarak: 15, tel: 0.9 }, raungan: { jarak: 12, tel: 1.0 }, retakan: { jarak: 18, tel: 0.9 }, esBeku: { jarak: 16, tel: 0.9 }, duriEs: { jarak: 16, tel: 0.8 }, salju: { jarak: 18, tel: 0.8 },
    batuPanas: { jarak: 26, tel: 1.0 }, lavaGaris: { jarak: 17, tel: 0.8 }, letusMagma: { jarak: 18, tel: 0.9 }, gempa: { jarak: 15, tel: 1.0 }, longsor: { jarak: 22, tel: 0.9 }, akarTanah: { jarak: 18, tel: 0.8 },
    badaiPetir: { jarak: 24, tel: 1.0 }, kilat: { jarak: 20, tel: 0.7 }, angin: { jarak: 18, tel: 0.9 }, jerit: { jarak: 14, tel: 0.9 }, sedot: { jarak: 18, tel: 0.9 }, arwah: { jarak: 30, tel: 0.9 },
    tsunami: { jarak: 20, tel: 0.9 }, gelembung: { jarak: 20, tel: 0.9 }, hujanAir: { jarak: 22, tel: 0.9 },
    terkamFenrir: { jarak: 20, tel: 0.8 }, cakarFenrir: { jarak: 12, tel: 0.7 }, lolongFenrir: { jarak: 16, tel: 1.0 },
    tentakel: { jarak: 16, tel: 1.0 }, plasma: { jarak: 20, tel: 1.1 }, orbAir: { jarak: 22, tel: 0.9 }, ekorTitan: { jarak: 14, tel: 1.1 },
    injak: { jarak: 9, tel: 1.0 }, ekor: { jarak: 10, tel: 1.1 },
    napasEs: { jarak: 18, tel: 1.0 }, semburApi: { jarak: 18, tel: 1.0 }, duriBumi: { jarak: 20, tel: 1.0 }
  };
  var JNAMA = { tentakel: 'Hantaman Tentakel Beruntun', plasma: 'Nafas Plasma', orbAir: 'Bola Samudra', ekorTitan: 'Hantaman Ekor Titan', terkamFenrir: 'Terkaman Fenrir', cakarFenrir: 'Cakar Darah', lolongFenrir: 'Lolong Es Abadi', banting: 'Banting', tembak: 'Tembakan', terjang: 'Terjangan', panggil: 'Panggil Pasukan', hujan: 'Hujan', ledakan: 'Ledakan', garis: 'Semburan', lompat: 'Terkaman Lompat', teleport: 'Menghilang', pancar: 'Letusan', beruntun: 'Tembakan Beruntun', perisai: 'Perisai Kebal', amuk: 'Amuk', pusaran: 'Pusaran Tarik', lambat: 'Gelombang Pelambat', napasApi: 'Napas Api Neraka', raungan: 'Raungan Kejut', retakan: 'Retakan Tanah', esBeku: 'Pembeku Abadi', duriEs: 'Duri Es', salju: 'Badai Salju', batuPanas: 'Lempar Batu Panas', lavaGaris: 'Semburan Lava', letusMagma: 'Letusan Magma', gempa: 'Gempa Bumi', longsor: 'Longsor Batu', akarTanah: 'Akar Penjerat', badaiPetir: 'Badai Petir', kilat: 'Sambaran Kilat', angin: 'Angin Puyuh', jerit: 'Jeritan Arwah', sedot: 'Sedot Nyawa', arwah: 'Panggil Arwah', tsunami: 'Tsunami', gelembung: 'Gelembung Penjerat', hujanAir: 'Hujan Penyembuh', injak: 'Injakan Raksasa', ekor: 'Sabetan Ekor', napasEs: 'Napas Es Pembeku', semburApi: 'Semburan Api', duriBumi: 'Duri Bumi' };
  var JURUS_ANIM = { injak: 1, ekor: 1, napasEs: 1, semburApi: 1, duriBumi: 1 };   // jurus naga dengan animasi sendiri
  var ELEM_JR = { banting: 1, tembak: 1, hujan: 1, ledakan: 1, garis: 1, pancar: 1, beruntun: 1, lambat: 1 };
  var ELEMEN = { hutan: { n: 'Duri', w: 0x7ddf64 }, desa: { n: 'Api', w: 0xffb347 }, gua: { n: 'Batu', w: 0xb388ff }, kastil: { n: 'Baja', w: 0xcbd5e1 }, gurun: { n: 'Meteor', w: 0xffa94d }, rawa: { n: 'Racun', w: 0x9be34a }, salju: { n: 'Es', w: 0xbfefff }, tercemar: { n: 'Kegelapan', w: 0xb44cff } };
  function hashStr(a) { var h = 7; for (var i = 0; i < a.length; i++) h = (Math.imul(h, 31) + a.charCodeAt(i)) | 0; return h >>> 0; }
  function buatJurus(t, bm) {
    var semua = Object.keys(JR), pool = semua.filter(function (k) { return k !== t.pola && !JURUS_ANIM[k] && !(k === 'teleport' && ['golem', 'slime', 'jamur'].indexOf(t.bentuk) >= 0); }), h = hashStr(t.nama + bm), pilih = [t.pola !== 'biasa' ? t.pola : 'banting'];
    while (pilih.length < 6 && pool.length) { h = (Math.imul(h, 1103515245) + 12345) >>> 0; pilih.push(pool.splice((h >>> 8) % pool.length, 1)[0]); }
    t.jurus = pilih; t.elem = ELEMEN[bm] || ELEMEN.hutan; return t;
  }
  var zona = [], jadwal = [];
  function tunda(d, fn) { jadwal.push({ t: d, fn: fn }); }
  function zonaBahaya(x, z, r, tunggu, dmg, w, lambat, efek) {
    var m = new THREE.Mesh(new THREE.CircleGeometry(r, 24), new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.2, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.position.set(x, tinggiDi(x, z) + 0.15, z); scene.add(m);
    zona.push({ mesh: m, x: x, z: z, r: r, t: 0, d: tunggu, dmg: dmg, w: w, lambat: !!lambat, efek: efek || null }); ancangZona(x, z, r); if (tuan()) siar({ t: 'zona', x: r1(x), z: r1(z), r: r, d: tunggu, w: w, l: lambat ? 1 : 0 });
  }
  function tembakArah(e, ux, uz, dmg, wr) {
    var m = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), new THREE.MeshBasicMaterial({ color: wr })); m.position.set(e.x, 1.6 * Math.min(e.t.ukuran, 2), e.z); scene.add(m);
    peluru.push({ mesh: m, vx: ux * 13, vz: uz * 13, umur: 3, dmg: dmg, h: m.position.y }); if (tuan()) siarPel(e.x, e.z, m.position.y, ux * 13, uz * 13, wr);
  }
  function pilihAksi(e) {
    if (e.antri && e.antri.length) return e.antri.shift();
    if (e.t.kombo && e.t.kombo.length && Math.random() < (e.fase2 ? 0.5 : 0.3)) { var kb = e.t.kombo[Math.floor(Math.random() * e.t.kombo.length)]; e.antri = kb.a.slice(); angkaDamage(e.x, e.m.tinggi + 2.8, e.z, '⚡ Kombo: ' + kb.n + '!', 'kritis'); if (tuan()) siar({ t: 'info', x: r1(e.x), y: r1(e.m.tinggi + 2.8), z: r1(e.z), teks: '⚡ Kombo: ' + kb.n + '!' }); return e.antri.shift(); }
    if (!e.kantong || !e.kantong.length) { e.kantong = (e.t.khas ? e.t.dasar.concat(e.t.khas.slice(0, e.babak || 1)) : e.t.jurus).slice(); for (var i = e.kantong.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), x = e.kantong[i]; e.kantong[i] = e.kantong[j]; e.kantong[j] = x; } if (e.kantong[e.kantong.length - 1] === e.aksi) e.kantong.unshift(e.kantong.pop()); }
    return e.kantong.pop();
  }
  function jurusBos(e, aks) {
    var t = e.t, w = t.elem.w, dmg = seranganM(e), TGt = e.tgt || P, dx = TGt.x - e.x, dz = TGt.z - e.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, i, a, r2;
    angkaDamage(e.x, e.m.tinggi + 1.8, e.z, JNAMA[aks] + (ELEM_JR[aks] ? ' ' + t.elem.n : '') + '!', 'kritis'); if (tuan()) siar({ t: 'info', x: r1(e.x), y: r1(e.m.tinggi + 1.8), z: r1(e.z), teks: JNAMA[aks] + (ELEM_JR[aks] ? ' ' + t.elem.n : '') + '!' });
    switch (aks) {
      case 'hujan': zonaBahaya(TGt.x, TGt.z, 3, 1.0, dmg * 0.9, w); for (i = 0; i < 6; i++) { a = rng() * 6.283; r2 = rnd(2, 8); zonaBahaya(TGt.x + Math.cos(a) * r2, TGt.z + Math.sin(a) * r2, 3, 1.0 + i * 0.12, dmg * 0.9, w); } break;
      case 'ledakan': zonaBahaya(e.x, e.z, 10, 0.9, dmg * 1.2, w); break;
      case 'garis': for (i = 0; i < 7; i++) zonaBahaya(e.x + ux * (3 + i * 2.6), e.z + uz * (3 + i * 2.6), 2.3, 0.7 + i * 0.12, dmg, w); break;
      case 'lompat': var tx = TGt.x, tz = TGt.z; zonaBahaya(tx, tz, 5.5, 0.9, dmg * 1.3, w); tunda(0.9, function () { if (!e.mati) { e.x = tx; e.z = tz; } }); break;
      case 'teleport': e.m.akar.visible = false; partikel(e.x, 1.5, e.z, 14, w); tunda(0.5, function () { if (e.mati) return; e.x = TGt.x - ux * 3.5; e.z = TGt.z - uz * 3.5; e.m.akar.visible = true; partikel(e.x, 1.5, e.z, 14, w); zonaBahaya(e.x, e.z, 5, 0.45, dmg * 1.1, w); }); break;
      case 'pancar': for (i = 0; i < 8; i++) tembakArah(e, Math.cos(i * 0.785), Math.sin(i * 0.785), dmg * 0.7, w); break;
      case 'beruntun': for (i = 0; i < 5; i++) tunda(i * 0.28, function () { if (e.mati) return; var qx = TGt.x - e.x, qz = TGt.z - e.z, qd = Math.hypot(qx, qz) || 1; tembakArah(e, qx / qd, qz / qd, dmg * 0.7, w); }); break;
      case 'perisai': e.perisai = 3.5; e.hp = Math.min(e.hpMax, e.hp + e.hpMax * 0.04); gelombang(e.x, e.z, 4, 0x60a5fa); break;
      case 'amuk': e.amuk = 4.5; gelombang(e.x, e.z, 5, 0xff4d4d); break;
      case 'pusaran': for (i = 0; i < 8; i++) tunda(i * 0.15, function () { var qx = e.x - TGt.x, qz = e.z - TGt.z, qd = Math.hypot(qx, qz); if (e.mati || TGt.mati || qd < 2.5) return; tarikTarget(TGt, qx / qd * 1.1, qz / qd * 1.1); }); zonaBahaya(e.x, e.z, 6, 1.3, dmg * 1.2, w); break;
      case 'lambat': zonaBahaya(e.x, e.z, 9, 0.8, dmg * 0.6, w, true); break;
      case 'injak': tunda(0.25, function () { if (e.mati) return; var ix = e.x - Math.sin(e.hadap) * 5, iz = e.z - Math.cos(e.hadap) * 5; sfx('hantam'); getar(80); gelombang(ix, iz, 8, 0xc9a06a); partikel(ix, 0.5, iz, 30, 0x8a6a42); }); break;
      case 'napasEs': case 'semburApi': napasNaga(e, aks, dmg, ux, uz); break;
      case 'duriBumi': duriBumiSerang(e, dmg, TGt, ux, uz); break;
      case 'ekor': tunda(0.45, function () { if (e.mati) return; sfx('hantam'); getar(60); gelombang(e.x, e.z, 12, w); partikel(e.x, 0.6, e.z, 24, 0xc9a06a); }); break;
      default: if (KHAS[aks]) khasBos(e, aks, dmg, TGt, ux, uz);
    }
  }
  var KHAS = { tentakel: 1, plasma: 1, orbAir: 1, ekorTitan: 1, terkamFenrir: 1, cakarFenrir: 1, lolongFenrir: 1, napasApi: 1, raungan: 1, retakan: 1, esBeku: 1, duriEs: 1, salju: 1, batuPanas: 1, lavaGaris: 1, letusMagma: 1, gempa: 1, longsor: 1, akarTanah: 1, badaiPetir: 1, kilat: 1, angin: 1, jerit: 1, sedot: 1, arwah: 1, tsunami: 1, gelembung: 1, hujanAir: 1 };
  // efek khusus pada pemain: beku/akar/gel/kejut = tidak bisa gerak sebentar, bakar = terbakar beberapa detik
  function lukaiLangsung(d) {
    if (P.mati || status !== 'MAIN') return; P.tempurT = 4; d *= 100 / (100 + defTotal()); P.hp -= d; angkaDamage(P.x, 3.2, P.z, '🔥-' + Math.round(d), 'sakit');
    if (P.hp <= 0) { P.hp = 0; P.mati = 0.001; setTimeout(function () { if (status === 'MAIN') akhir(false); }, 900); }
  }
  function efekP(k, dmg) {
    if (P.mati) return;
    if (k === 'pental') { P.vy = 9; P.tanah = false; getar(80); return; }
    if (k === 'bakar') { P.bakar = 4; P.bakarD = Math.max(2, dmg * 0.12); P.bakarT = 0.1; angkaDamage(P.x, 3.8, P.z, '🔥 Terbakar!', 'sakit'); return; }
    if (k === 'lambat') { P.lambat = 3; return; }
    if (P.beku > 0 || P.bekuKebal > 0) return;
    var W = { beku: [2, 0x9fdcff, '❄ Terbeku!'], akar: [1.5, 0x6b8e23, '🌿 Terjerat!'], gel: [1.3, 0x88ddff, '🫧 Terperangkap!'], kejut: [0.9, 0xfff27a, '⚡ Tersengat!'] }[k];
    if (!W) return; P.beku = W[0]; P.bekuW = W[1]; angkaDamage(P.x, 3.8, P.z, W[2], 'sakit'); partikel(P.x, 1.4, P.z, 12, W[1]);
  }
  function efekTarget(tg, k, dmg) { if (tg === P) efekP(k, dmg); else kirimKe(tg.id, { t: 'efk', k: k, d: Math.round(dmg) }); }
  function lemparBatu(e, tx, tz, dmg, rad) {
    var m = new THREE.Mesh(new THREE.DodecahedronGeometry(1.8, 0), new THREE.MeshBasicMaterial({ color: 0xff5a00 })), sx = e.x, sz = e.z, sy = e.m.tinggi * 0.8, n = 11;
    m.position.set(sx, sy, sz); scene.add(m); zonaBahaya(tx, tz, rad, 1.15, dmg * 1.3, 0xff6a00, false, 'bakar');
    for (var q = 1; q <= n; q++) (function (q) { tunda(q * 0.1, function () { var f = q / n; m.position.set(sx + (tx - sx) * f, sy * (1 - f) + Math.sin(f * Math.PI) * 9 + 0.5, sz + (tz - sz) * f); m.rotation.x += 0.5; if (q === n) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); partikel(tx, 1, tz, 16, 0xff6a00); } }); })(q);
  }
  function putarU(ux, uz, a) { var c = Math.cos(a), s2 = Math.sin(a); return [ux * c - uz * s2, ux * s2 + uz * c]; }
  // naga es / naga api: semburan dari mulut ke depan; es membekukan, api membakar (darah berkurang terus)
  function napasNaga(e, aks, dmg, ux, uz) {
    var es = aks === 'napasEs', w = es ? 0x9fdcff : 0xff6a00, x = e.x, z = e.z, j;
    var m = new THREE.Vector3(x + ux * 6, tinggiDi(x, z) + e.m.tinggi * 0.6, z + uz * 6); if (e.m.mulut) e.m.mulut.getWorldPosition(m);
    for (j = 0; j < 8; j++) { var d = 4 + j * 3; zonaBahaya(x + ux * d, z + uz * d, 2.6 + j * 0.3, 0.6 + j * 0.08, dmg * (es ? 0.5 : 0.6), w, es, es ? 'beku' : 'bakar'); }
    e.diam = 1.5; getar(50);
    var o = { x: r1(m.x), y: r1(m.y), z: r1(m.z), bx: r1(x), bz: r1(z), ux: r2(ux), uz: r2(uz), es: es ? 1 : 0 };
    tunda(0.3, function () { if (e.mati) return; gambarNapas(o); if (tuan()) siar({ t: 'napas', x: o.x, y: o.y, z: o.z, bx: o.bx, bz: o.bz, ux: o.ux, uz: o.uz, es: o.es }); });
  }
  function gambarNapas(o) {
    var geo = new THREE.BoxGeometry(1, 1, 1), warna = o.w || (o.es ? [0xffffff, 0xbfefff, 0x7dd3fc] : [0xffe066, 0xff8c1a, 0xff3b1a]);
    var bahan = warna.map(function (c) { return new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85 }); }), butir = [], n = 0;
    (function langkah() {
      var i, dt = 0.04;
      if (n < 26) for (i = 0; i < 7; i++) {
        var d = 6 + Math.random() * 20, sp = (Math.random() - 0.5) * d * 0.35, tx = o.bx + o.ux * d - o.uz * sp, tz = o.bz + o.uz * d + o.ux * sp, lama = 0.45 + Math.random() * 0.2;
        var b = new THREE.Mesh(geo, bahan[(Math.random() * 3) | 0]); b.position.set(o.x, o.y, o.z); scene.add(b);
        butir.push({ m: b, u: 0, lama: lama, vx: (tx - o.x) / lama, vy: (tinggiDi(tx, tz) + 0.6 - o.y) / lama, vz: (tz - o.z) / lama });
      }
      for (i = butir.length - 1; i >= 0; i--) {
        var q = butir[i]; q.u += dt;
        if (q.u >= q.lama) { scene.remove(q.m); butir.splice(i, 1); continue; }
        q.m.position.x += q.vx * dt; q.m.position.y += q.vy * dt; q.m.position.z += q.vz * dt; q.m.scale.setScalar(0.4 + q.u / q.lama * 1.8); q.m.rotation.x += 0.3; q.m.rotation.y += 0.2;
      }
      if (++n < 26 || butir.length) tunda(dt, langkah); else { geo.dispose(); bahan.forEach(function (b) { b.dispose(); }); }
    })();
  }
  // naga bumi: barisan tanah runcing dari bawah tanah; menusuk, melempar pemain ke belakang, damage besar
  function duriBumiSerang(e, dmg, TG, ux, uz) {
    var sudah = [], ex = e.x, ez = e.z;
    function tancap(x, z, r, tunggu) {
      zonaBahaya(x, z, r, tunggu, 0, 0xa0522d);
      zona[zona.length - 1].kena = function (pp) {
        if (sudah.indexOf(pp) >= 0) return; sudah.push(pp);
        var qx = pp.x - ex, qz = pp.z - ez, qd = Math.hypot(qx, qz) || 1;
        kenaTarget(pp, dmg * 1.7); efekTarget(pp, 'pental', 0);
        for (var i = 0; i < 7; i++) tunda(i * 0.035, function () { if (!pp.mati) tarikTarget(pp, qx / qd * 1.1, qz / qd * 1.1); });
      };
      tunda(tunggu, function () { if (e.mati) return; gambarDuri(x, z, r); if (tuan()) siar({ t: 'duri', x: r1(x), z: r1(z), r: r }); });
    }
    for (var j = 0; j < 6; j++) tancap(ex + ux * (5 + j * 3), ez + uz * (5 + j * 3), 2.4, 0.5 + j * 0.1);
    tancap(TG.x, TG.z, 4, 1.0);
  }
  function gambarDuri(x, z, r) {
    var g = new THREE.Group(), geo = new THREE.ConeGeometry(0.55, 1, 5), bahan = [0x8a6a42, 0x6b4f2e].map(function (c) { return new THREE.MeshLambertMaterial({ color: c }); }), i, n = 0;
    for (i = 0; i < 7; i++) {
      var a = i * 1.047, d = i < 6 ? r * 0.6 : 0, t = i < 6 ? 2 + Math.random() * 1.2 : 4, c = new THREE.Mesh(geo, bahan[i % 2]);
      c.scale.set(1 + t * 0.15, t, 1 + t * 0.15); c.position.set(Math.cos(a) * d, t / 2, Math.sin(a) * d); c.rotation.set(Math.sin(a) * 0.3 * (i < 6), 0, -Math.cos(a) * 0.3 * (i < 6)); g.add(c);
    }
    g.position.set(x, tinggiDi(x, z) - 4.2, z); scene.add(g); sfx('hantam'); partikel(x, 0.4, z, 12, 0x8a6a42);
    var dasar = tinggiDi(x, z);
    (function langkah() {
      n++; var naik = n < 4 ? n / 3 : n < 26 ? 1 : 1 - (n - 26) / 8;
      g.position.y = dasar - 4.2 * (1 - Math.max(0, Math.min(1, naik)));
      if (n < 34) tunda(0.04, langkah); else { scene.remove(g); geo.dispose(); bahan.forEach(function (b) { b.dispose(); }); }
    })();
  }
  function khasBos(e, aks, dmg, TG, ux, uz) {
    var b = e.babak || 1, w = e.t.elem.w, i;
    function sebar(n, pusat, jr, r, tg, efek, lambat, w2) { for (var j = 0; j < n; j++) { var a = rng() * 6.283, d = rnd(1, jr); zonaBahaya(pusat.x + Math.cos(a) * d, pusat.z + Math.sin(a) * d, r, tg + j * 0.1, dmg * 0.85, w2 || w, lambat, efek); } }
    function sembuh(p) { e.hp = Math.min(e.hpMax, e.hp + e.hpMax * p); }
    switch (aks) {
      case 'tentakel':   // delapan tentakel menghantam air bergantian
        for (i = 0; i < 8; i++) { zonaBahaya(e.x + Math.cos(i * 0.785) * 9, e.z + Math.sin(i * 0.785) * 9, 3.6, 0.7 + i * 0.18, dmg, w); }
        for (i = 0; i < 4; i++) tunda(0.9 + i * 0.4, function () { if (!e.mati) { getar(50); sfx('hantam'); gelombang(e.x, e.z, 12, 0x88ddff); } }); break;
      case 'plasma':   // sinar plasma lurus dari mulut
        for (i = 0; i < 10; i++) zonaBahaya(e.x + ux * (3 + i * 2.6), e.z + uz * (3 + i * 2.6), 2.8, 0.55 + i * 0.05, dmg * 1.1, w);
        tunda(0.55, function () { if (e.mati) return; var p = 27, m = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.5, p, 8), new THREE.MeshBasicMaterial({ color: e.t.nama === 'Raja Kraken' ? 0xdd88ff : 0x7ffcff, transparent: true, opacity: 0.75 })); m.position.set(e.x + ux * p / 2, tinggiDi(e.x, e.z) + 2.2, e.z + uz * p / 2); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(ux, 0, uz)); scene.add(m); getar(60); sfx('hantam'); tunda(0.6, function () { scene.remove(m); m.geometry.dispose(); m.material.dispose(); }); }); break;
      case 'orbAir':   // bola air besar lalu gelombang: yang kena terperangkap
        var ax = TG.x, az = TG.z, bola = new THREE.Mesh(new THREE.SphereGeometry(1.8, 14, 10), new THREE.MeshBasicMaterial({ color: 0x35c9ff, transparent: true, opacity: 0.7 })); bola.position.set(ax, tinggiDi(ax, az) + 9, az); scene.add(bola);
        for (i = 1; i <= 7; i++) (function (i) { tunda(i * 0.14, function () { bola.position.y = tinggiDi(ax, az) + 9 - i * 1.2; }); })(i);
        zonaBahaya(ax, az, 10, 1.1, dmg, w, false, 'gel'); tunda(1.1, function () { scene.remove(bola); bola.geometry.dispose(); bola.material.dispose(); gelombang(ax, az, 10, w); partikel(ax, 1, az, 30, w); }); break;
      case 'ekorTitan':
        zonaBahaya(e.x, e.z, 9, 0.8, dmg * 1.2, w, false, 'kejut'); tunda(0.8, function () { if (e.mati) return; getar(80); sfx('hantam'); gelombang(e.x, e.z, 16, w); });
        for (i = 0; i < 10; i++) zonaBahaya(e.x + Math.cos(i * 0.628) * 13, e.z + Math.sin(i * 0.628) * 13, 3.4, 1.4, dmg, w); break;
      case 'napasApi': for (i = 0; i < 9; i++) zonaBahaya(e.x + ux * (3 + i * 2.6), e.z + uz * (3 + i * 2.6), 2.7, 0.7 + i * 0.1, dmg, w, false, 'bakar'); if (b >= 3) [-0.5, 0.5].forEach(function (sd) { var v = putarU(ux, uz, sd); for (var j = 0; j < 7; j++) zonaBahaya(e.x + v[0] * (3 + j * 2.6), e.z + v[1] * (3 + j * 2.6), 2.4, 0.9 + j * 0.1, dmg, w, false, 'bakar'); }); break;
      case 'terkamFenrir':   // melompat menerkam: jejak bahaya sampai ke pemain, hantaman membekukan di titik tujuan
        for (i = 0; i < 6; i++) zonaBahaya(e.x + ux * (3 + i * 2.6), e.z + uz * (3 + i * 2.6), 2.2, 0.6 + i * 0.08, dmg * 0.7, w);
        zonaBahaya(TG.x, TG.z, 5.2, 1.0, dmg * 1.2, w, false, 'beku'); if (b >= 2) zonaBahaya(TG.x + rnd(-8, 8), TG.z + rnd(-8, 8), 4.5, 1.2, dmg, w, false, 'beku'); break;
      case 'cakarFenrir': [-0.5, 0, 0.5].concat(b >= 3 ? [-1.0, 1.0] : []).forEach(function (sd) { var v = putarU(ux, uz, sd); for (var j = 0; j < 5; j++) zonaBahaya(e.x + v[0] * (3 + j * 2.6), e.z + v[1] * (3 + j * 2.6), 2.3, 0.6 + j * 0.08, dmg, 0xdc2626, false, 'bakar'); }); break;
      case 'lolongFenrir':
        zonaBahaya(e.x, e.z, 14, 1.1, dmg, w, false, 'beku'); gelombang(e.x, e.z, 14, w); getar(40);
        for (i = 0; i < 6; i++) (function (i) { tunda(0.3 + i * 0.25, function () { if (!e.mati) zonaBahaya(TG.x + rnd(-7, 7), TG.z + rnd(-7, 7), 3, 0.8, dmg * 0.8, 0xdbeafe, true, i % 3 === 2 ? 'beku' : null); }); })(i);
        if (b >= 2 && musuh.filter(function (q) { return q.anakBos === e.id && !q.mati; }).length < 6) { anakBuah(e); anakBuah(e); } break;
      case 'raungan': zonaBahaya(e.x, e.z, 13, 1.0, dmg * 1.2, w, false, 'kejut'); gelombang(e.x, e.z, 13, w); getar(40); break;
      case 'retakan': [-0.45, 0, 0.45].forEach(function (sd) { var v = putarU(ux, uz, sd); for (var j = 0; j < 7; j++) zonaBahaya(e.x + v[0] * (4 + j * 3), e.z + v[1] * (4 + j * 3), 2.5, 0.8 + j * 0.1, dmg * 0.9, 0xa21caf); }); break;
      case 'esBeku': zonaBahaya(TG.x, TG.z, 5, 0.95, dmg, w, false, 'beku'); zonaBahaya(e.x, e.z, 9, 1.2, dmg * 0.8, 0x7dd3fc, true); if (b >= 2) zonaBahaya(TG.x + rnd(-7, 7), TG.z + rnd(-7, 7), 4.5, 1.2, dmg, w, false, 'beku'); break;
      case 'duriEs': [-0.4, 0, 0.4].forEach(function (sd) { var v = putarU(ux, uz, sd); for (var j = 0; j < 6; j++) zonaBahaya(e.x + v[0] * (4 + j * 2.8), e.z + v[1] * (4 + j * 2.8), 2.3, 0.7 + j * 0.1, dmg, w, true); }); break;
      case 'salju': for (i = 0; i < 9; i++) (function (i) { tunda(i * 0.22, function () { if (!e.mati) zonaBahaya(TG.x + rnd(-6, 6), TG.z + rnd(-6, 6), 3, 0.8, dmg * 0.8, 0xdbeafe, true, i % 3 === 2 ? 'beku' : null); }); })(i); break;
      case 'batuPanas': lemparBatu(e, TG.x, TG.z, dmg, 6.5); if (b >= 2) lemparBatu(e, TG.x + rnd(-8, 8), TG.z + rnd(-8, 8), dmg, 6); if (b >= 3) lemparBatu(e, TG.x + rnd(-9, 9), TG.z + rnd(-9, 9), dmg, 6); break;
      case 'lavaGaris': for (i = 0; i < 10; i++) zonaBahaya(e.x + ux * (3 + i * 2.6), e.z + uz * (3 + i * 2.6), 2.6, 0.7 + i * 0.1, dmg, w, false, 'bakar'); break;
      case 'letusMagma': sebar(10, e, 15, 3.2, 0.8, 'bakar'); zonaBahaya(e.x, e.z, 6, 0.8, dmg, w, false, 'bakar'); break;
      case 'gempa': zonaBahaya(e.x, e.z, 8, 0.8, dmg * 1.1, w, false, 'kejut'); tunda(0.6, function () { if (!e.mati) zonaBahaya(e.x, e.z, 15, 0.8, dmg, 0x8a6a42); }); getar(40); break;
      case 'longsor': sebar(10, TG, 8, 3, 0.8); break;
      case 'akarTanah': zonaBahaya(TG.x, TG.z, 4.5, 1.0, dmg * 0.7, 0x5c8a34, false, 'akar'); zonaBahaya(TG.x + rnd(-6, 6), TG.z + rnd(-6, 6), 4, 1.2, dmg * 0.7, 0x5c8a34, false, 'akar'); break;
      case 'badaiPetir': for (i = 0; i < 14; i++) (function (i) { tunda(i * 0.3, function () { if (e.mati || TG.mati) return; var px = TG.x + (i % 2 ? rnd(-8, 8) : 0), pz = TG.z + (i % 2 ? rnd(-8, 8) : 0); zonaBahaya(px, pz, 2.8, 0.75, dmg * 0.9, 0xfff27a, false, 'kejut'); tunda(0.75, function () { petir(px, pz); }); }); })(i); break;
      case 'kilat': for (i = 0; i < 10; i++) (function (i) { var px = e.x + ux * (3 + i * 2.4), pz = e.z + uz * (3 + i * 2.4); zonaBahaya(px, pz, 2.4, 0.7 + i * 0.08, dmg, 0xfff27a, false, 'kejut'); tunda(0.7 + i * 0.08, function () { petir(px, pz); }); })(i); break;
      case 'angin': for (i = 0; i < 8; i++) tunda(i * 0.15, function () { var qx = e.x - TG.x, qz = e.z - TG.z, qd = Math.hypot(qx, qz); if (e.mati || TG.mati || qd < 2.5) return; tarikTarget(TG, qx / qd * 1.1, qz / qd * 1.1); }); zonaBahaya(e.x, e.z, 7, 1.3, dmg * 1.1, 0xc7d2fe, true); break;
      case 'jerit': zonaBahaya(e.x, e.z, 12, 1.0, dmg, w, false, 'kejut'); gelombang(e.x, e.z, 12, w); break;
      case 'sedot': for (i = 0; i < 8; i++) tunda(i * 0.15, function () { var qx = e.x - TG.x, qz = e.z - TG.z, qd = Math.hypot(qx, qz); if (e.mati || TG.mati || qd < 2.5) return; tarikTarget(TG, qx / qd * 1.1, qz / qd * 1.1); }); zonaBahaya(e.x, e.z, 6, 1.3, dmg * 1.2, w); sembuh(0.03); break;
      case 'arwah': for (i = 0; i < 3; i++) if (BOS_BARU[e.t.model] && musuh.filter(function (q) { return q.anakBos === e.id && !q.mati; }).length < 8) anakBuah(e); partikel(e.x, 3, e.z, 16, w); break;
      case 'tsunami': for (i = 0; i < 9; i++) zonaBahaya(e.x + ux * (3 + i * 2.6), e.z + uz * (3 + i * 2.6), 2.4 + i * 0.3, 0.7 + i * 0.1, dmg, w, true); break;
      case 'gelembung': sebar(5, TG, 5, 3.2, 1.0, 'gel', false, 0x88ddff); break;
      case 'hujanAir': sebar(8, TG, 8, 3, 0.8, null, true); sembuh(0.04); break;
    }
  }
  // 3 bar darah: tiap bar habis, bos masuk babak berikutnya dan membuka jurus khas baru
  function babakBos(e) {
    var t = e.t, bb = e.hp > e.hpMax * 2 / 3 ? 1 : e.hp > e.hpMax / 3 ? 2 : 3;
    if (!e.babak) { e.babak = bb; return; }
    if (bb <= e.babak) return;
    e.babak = bb; e.kantong = null; e.amuk = 3.5; e.antri = [t.khas[bb - 1]];
    angkaDamage(e.x, e.m.tinggi + 2.8, e.z, '💥 Bar ' + Math.max(1, Math.ceil(e.hp / e.hpMax * t.lapis)) + ' lagi! ' + JNAMA[t.khas[bb - 1]], 'kritis'); if (tuan()) siar({ t: 'info', x: r1(e.x), y: r1(e.m.tinggi + 2.8), z: r1(e.z), teks: '💥 ' + JNAMA[t.khas[bb - 1]] });
    gelombang(e.x, e.z, 12, t.elem.w); sfx('naik'); getar(70);
  }
  // Lizardman (lincah, berkelompok, bertombak) dan Basilisk (monster biasa yang tebal, bukan bos)
  function tipeLizard() { var t = jenis({ nama: 'Lizardman', warna: '#377a45', bentuk: 'manusia', hp: 300, serangan: 21, kecepatan: 5.4, ukuran: 1.3, serang: 'dekat' }, false); t.rank = 'B'; t.pola = 'terjang'; t.tebal = 1.7; t.vox = 'lizard'; return t; }
  function tipeBasilisk() { var i = BOS_BARU.map(function (b) { return b.nama; }).indexOf('Basilisk'), t = jenis({ nama: 'Basilisk', warna: BOS_BARU[i].warna, bentuk: 'ular', hp: 520, serangan: 24, kecepatan: 3.4, ukuran: 2.0, serang: 'dekat' }, false); t.rank = 'B'; t.model = i; t.tebal = 2.6; return t; }
  function pilihKhusus(bm, x, z) {
    if (Math.hypot(x, z) < 330) return null;
    var r = rng(), hidup = function (n) { return musuh.filter(function (q) { return !q.mati && q.t.nama.indexOf(n) >= 0; }).length; };
    if (r < ({ rawa: 0.22, hutan: 0.07, gurun: 0.07 }[bm] || 0) && hidup('Lizardman') < 4) return tipeLizard();
    if (r > 1 - ({ rawa: 0.07, gua: 0.08, gurun: 0.07 }[bm] || 0) && hidup('Basilisk') < 1) return tipeBasilisk();
    return null;
  }
  function pilihTipe(bm, x, z) {
    var daftar;
    if (bm === petaAktif) { daftar = TIPE.filter(function (q) { return !q.biom || q.biom.indexOf(bm) >= 0; }); if (!daftar.length) daftar = TIPE; } else daftar = roster(bm).m;
    var baru = saringRank(MINI_T.filter(function (t) { return t.nama !== 'Ular Hijau'; }), x, z), lama = saringRank(daftar, x, z), l = rng() < 0.5 ? baru : lama;   // model baru dan lama muncul bercampur
    return l[Math.floor(rng() * l.length)];
  }
  function munculMusuh(bos) {
    var a, r, x, z, t; if (tamu()) return null; if (dg) return dgPanggil();
    var pc = pusatSpawn(), coba;
    for (coba = 0; coba < 8; coba++) {   // monster liar muncul renggang: jaga jarak dari monster lain
      a = rng() * 6.283; r = rnd(22, 46); x = pc.x + Math.cos(a) * r; z = pc.z + Math.sin(a) * r;
      if (musuh.every(function (q) { return q.mati || jarak(q.x, q.z, x, z) >= 11; })) break;
    }
    if (bos) t = bosTahap(); else t = pilihKhusus(biomDi(x, z), x, z) || pilihTipe(biomDi(x, z), x, z);
    var elit = !bos && (t.elit || (kill >= 2 && rng() < 0.12));
    if (elit) { t = { nama: 'Elit ' + t.nama, warna: t.warna, hp: t.hp * 2, serangan: t.serangan * 1.3, kecepatan: t.kecepatan * 1.05, ukuran: t.ukuran * 1.3, bentuk: t.bentuk, serang: t.serang, bos: false, elit: true, hias: t.hias, mini: t.mini, model: t.model, rank: t.rank, tebal: t.tebal, pola: t.pola, vox: t.vox }; }
    var tmp = { x: x, z: z }; luarKota(tmp);
    var u = lahirkan(t, tmp.x, tmp.z, bos, elit, null);
    if (!bos && t.vox === 'lizard') for (var k = 0; k < 2; k++) { var kw = { x: tmp.x + (k ? 3.5 : -3.5), z: tmp.z + rnd(-3, 3) }; luarKota(kw); lahirkan(tipeLizard(), kw.x, kw.z, false, false, null); }
    return u;
  }
  function lahirkan(t, x, z, bos, elit, ops) {
    var skala = 1 + (P.lv - 1) * 0.12 + (tahap - 1) * 0.25, lair = !!(ops && ops.lair);
    var hk = bos ? (lair ? multBos * (1 + (P.lv - 1) * 0.1) : multBos) : skala; if (!t.samar && t.ss == null) hk *= KERAS_HP;
    if (bos && !t.jurus && !t.samar && t.ss == null) buatJurus(t, biomDi(x, z));
    var m = buatMonster(t, bos);
    if (elit) mahkota(m); m.akar.position.set(x, 0, z); scene.add(m.akar);
    var hpAwal = t.hp * hk; if (!bos && !t.bos && !t.samar) hpAwal = Math.max(hpAwal, hpSetara(t) * (t.tebal || 1));
    var e = { t: t, m: m, x: x, z: z, y: 0, vy: 0, hp: hpAwal, hpMax: hpAwal, tj: 0, tjx: 0, tjz: 0, kenaT: false, keadaan: 'patroli', tujuanX: x, tujuanZ: z, tunggu: rnd(0.2, 2), aba: 0, cd: rnd(0.5, 1.5), kx: 0, kz: 0, mati: 0, hadap: 0, lompatT: rng() * 6, bar: dom('div', 'bar-musuh'), gy: 0, sarang: ops && ops.sarang || null, lair: lair, aksi: null, id: ++idMusuh };
    if (bos && t.jurus) { e.aksi = pilihAksi(e); }
    e.bar.innerHTML = '<span class="nama"></span><div class="isi"><div></div></div>'; e.bar.firstChild.textContent = (elit ? '♛ ' : '') + (t.rank ? '[' + t.rank + '] ' : '') + t.nama + (bos ? ' ★' : ''); if (t.samar) e.cd = 0.8;
    e.bar.style.display = 'none'; $('lapisan').appendChild(e.bar); musuh.push(e); if (tuan()) siarLahir(e); return e;
  }

  // ---------- elemen DOM ----------
  function dom(tag, kelas) { var e = document.createElement(tag); if (kelas) e.className = kelas; return e; }
  var lapisan = $('lapisan');
  function angkaDamage(x, y, z, teks, kelas) {
    var e = dom('div', 'dmg ' + (kelas || '')); e.textContent = teks; lapisan.appendChild(e);
    var v = new THREE.Vector3(x, y + tinggiDi(x, z), z); efek.push({ dom: e, v: v, t: 0, umur: 0.9, jenis: 'dmg' });
  }
  function proyeksi(v) {
    var p = v.clone().project(camera); if (p.z > 1) return null;
    return { x: (p.x * 0.5 + 0.5) * kotak.clientWidth, y: (-p.y * 0.5 + 0.5) * kotak.clientHeight };
  }

  // ---------- suara ----------
  var ac = null;
  function sfx(nama) {
    if (!sfxNyala) return;
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume();
      var tabel = { serang: [220, 'square', 0.08, 90], kena: [150, 'sawtooth', 0.15, 60], mati: [300, 'triangle', 0.3, 60], lompat: [330, 'sine', 0.12, 520], skill: [200, 'sawtooth', 0.35, 700], hindar: [500, 'sine', 0.12, 250], naik: [440, 'triangle', 0.4, 880], klik: [600, 'square', 0.05, 600], sakit: [120, 'square', 0.25, 50], ambil: [700, 'sine', 0.1, 1000], koin: [900, 'sine', 0.09, 1500] };
      if (RAGAM[nama]) { RAGAM[nama](ac.currentTime); return; }
      var d = tabel[nama]; if (!d) return; var o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
      o.type = d[1]; o.frequency.setValueAtTime(d[0], t); o.frequency.exponentialRampToValueAtTime(Math.max(30, d[3]), t + d[2]);
      g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + d[2]); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + d[2] + 0.02);
    } catch (e) { }
  }
  // suara buatan sendiri (tanpa file): nada meluncur dan desis yang disaring
  var bisingBuf = null, sfxLalu = {}, tujuan = null;
  function nada(t, jenis, dari, ke, lama, keras) {
    var o = ac.createOscillator(), g = ac.createGain(); o.type = jenis; o.frequency.setValueAtTime(dari, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, ke), t + lama);
    g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(keras, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + lama); o.connect(g); g.connect(tujuan || ac.destination); o.start(t); o.stop(t + lama + 0.02);
  }
  function desis(t, saring, dari, ke, lama, keras) {
    if (!bisingBuf) { bisingBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); var d = bisingBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    var s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = bisingBuf; s.loop = true; f.type = saring; f.frequency.setValueAtTime(dari, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, ke), t + lama);
    g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(keras, t + Math.min(0.04, lama / 3)); g.gain.exponentialRampToValueAtTime(0.001, t + lama); s.connect(f); f.connect(g); g.connect(tujuan || ac.destination); s.start(t); s.stop(t + lama + 0.02);
  }
  var RAGAM = {
    pedang: function (t) { desis(t, 'bandpass', 3000, 700, 0.16, 0.25); nada(t, 'triangle', 1400, 500, 0.1, 0.04); },
    tombak: function (t) { desis(t, 'highpass', 900, 4000, 0.12, 0.16); nada(t, 'square', 300, 120, 0.08, 0.05); },
    palu: function (t) { desis(t, 'lowpass', 900, 150, 0.3, 0.3); nada(t, 'sine', 160, 45, 0.3, 0.2); },
    busur: function (t) { nada(t, 'triangle', 520, 150, 0.14, 0.15); desis(t + 0.02, 'bandpass', 2500, 5000, 0.14, 0.12); },
    tongkat: function (t) { nada(t, 'sine', 900, 1500, 0.2, 0.12); desis(t, 'bandpass', 2000, 4000, 0.15, 0.08); },
    buku: function (t) { nada(t, 'sine', 1200, 1800, 0.25, 0.1); nada(t + 0.05, 'triangle', 1800, 2400, 0.2, 0.06); },
    belati: function (t) { desis(t, 'bandpass', 4000, 1500, 0.1, 0.2); },
    staf: function (t) { desis(t, 'lowpass', 1200, 300, 0.18, 0.22); nada(t, 'triangle', 220, 120, 0.12, 0.08); },
    tinju: function (t) { desis(t, 'lowpass', 1500, 200, 0.12, 0.28); nada(t, 'sine', 140, 60, 0.12, 0.12); },
    sihir: function (t) { nada(t, 'sine', 400, 1600, 0.4, 0.14); desis(t, 'bandpass', 1500, 5000, 0.35, 0.12); },
    putar: function (t) { desis(t, 'bandpass', 400, 2400, 0.22, 0.22); desis(t + 0.18, 'bandpass', 2400, 400, 0.22, 0.18); },
    api: function (t) { desis(t, 'lowpass', 2500, 250, 0.7, 0.3); nada(t, 'sawtooth', 110, 55, 0.5, 0.06); },
    hantam: function (t) { nada(t, 'sine', 130, 32, 0.55, 0.35); desis(t, 'lowpass', 1800, 90, 0.5, 0.35); },
    tameng: function (t) { nada(t, 'square', 880, 860, 0.25, 0.05); nada(t, 'triangle', 1320, 1300, 0.45, 0.1); desis(t, 'highpass', 3000, 2000, 0.08, 0.15); },
    petir: function (t) { desis(t, 'highpass', 6000, 800, 0.18, 0.35); desis(t + 0.07, 'lowpass', 1200, 60, 0.6, 0.3); nada(t, 'sawtooth', 1600, 60, 0.25, 0.08); },
    hujan: function (t) { for (var i = 0; i < 4; i++) desis(t + i * 0.06, 'bandpass', 4000, 1500, 0.1, 0.14); },
    langkah: function (t) { desis(t, 'lowpass', 500, 120, 0.07, 0.09); },
    // suara jurus bos, satu untuk tiap gaya gerak
    j_hantam: function (t) { nada(t, 'sine', 95, 28, 0.8, 0.4); desis(t, 'lowpass', 1400, 60, 0.7, 0.35); desis(t + 0.12, 'lowpass', 600, 50, 0.5, 0.2); },
    j_sembur: function (t) { desis(t, 'bandpass', 600, 2600, 0.5, 0.3); desis(t + 0.25, 'lowpass', 2800, 200, 0.9, 0.28); nada(t, 'sawtooth', 90, 60, 0.9, 0.06); },
    j_raung: function (t) { nada(t, 'sawtooth', 190, 70, 1.0, 0.14); nada(t + 0.04, 'square', 143, 52, 1.0, 0.07); desis(t, 'bandpass', 900, 300, 0.9, 0.2); },
    j_lompat: function (t) { desis(t, 'bandpass', 300, 2600, 0.45, 0.22); nada(t + 0.85, 'sine', 120, 35, 0.4, 0.35); desis(t + 0.85, 'lowpass', 1500, 80, 0.35, 0.3); },
    j_seruduk: function (t) { desis(t, 'bandpass', 200, 1600, 0.5, 0.3); nada(t, 'square', 80, 130, 0.45, 0.07); },
    j_putar: function (t) { for (var i = 0; i < 3; i++) desis(t + i * 0.22, 'bandpass', 500, 2600, 0.24, 0.22); nada(t, 'triangle', 220, 660, 0.7, 0.07); },
    j_cakar: function (t) { for (var i = 0; i < 3; i++) { desis(t + i * 0.09, 'highpass', 5000, 1200, 0.1, 0.24); nada(t + i * 0.09, 'sawtooth', 1100, 300, 0.09, 0.05); } },
    j_tembak: function (t) { nada(t, 'square', 700, 160, 0.18, 0.1); desis(t, 'bandpass', 2600, 900, 0.16, 0.2); }
  };

  // ---------- suara monster & musik latar (buatan sendiri, tanpa file kecuali naga) ----------
  function siapAc() { try { if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) { } return ac; }
  ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) { window.addEventListener(ev, siapAc, { passive: true }); });
  var SUARA_NAGA = ['suara/naga-es.mp3', 'suara/naga-2.mp3'], nagaMain = null;
  function adaNaga(e) { return e.t.bentuk === 'naga' || /Naga|Wyvern|Hydra/.test(e.t.nama || ''); }
  function suaraNaga(e, vol, paksa) {
    try {
      if (nagaMain && !nagaMain.ended && !nagaMain.paused) { if (!paksa) return; nagaMain.pause(); }
      var es = /Es|Salju|Beku/.test(e.t.nama || ''), a = new Audio(SUARA_NAGA[es ? (Math.random() < 0.75 ? 0 : 1) : (Math.random() < 0.5 ? 0 : 1)]);
      a.volume = Math.max(0.05, Math.min(1, vol)); nagaMain = a; var p = a.play(); if (p && p.catch) p.catch(function () { });
    } catch (x) { }
  }
  var SUARA_BENTUK = {
    slime: function (t) { nada(t, 'sine', 200, 420, 0.18, 0.2); nada(t + 0.12, 'sine', 380, 160, 0.16, 0.14); },
    serigala: function (t) { nada(t, 'sawtooth', 240, 130, 0.35, 0.12); desis(t, 'bandpass', 700, 300, 0.35, 0.12); },
    kelelawar: function (t) { nada(t, 'square', 3200, 5200, 0.1, 0.05); nada(t + 0.1, 'square', 4800, 2600, 0.12, 0.05); },
    laba: function (t) { desis(t, 'highpass', 4500, 6500, 0.25, 0.14); nada(t, 'square', 900, 700, 0.05, 0.05); nada(t + 0.08, 'square', 900, 700, 0.05, 0.05); },
    golem: function (t) { nada(t, 'sine', 90, 38, 0.6, 0.3); desis(t, 'lowpass', 500, 80, 0.55, 0.28); },
    hantu: function (t) { nada(t, 'sine', 500, 900, 0.7, 0.1); nada(t, 'sine', 507, 905, 0.7, 0.1); desis(t, 'bandpass', 1400, 600, 0.6, 0.05); },
    ular: function (t) { desis(t, 'highpass', 5000, 3000, 0.6, 0.2); },
    jamur: function (t) { nada(t, 'triangle', 160, 360, 0.12, 0.18); desis(t + 0.05, 'bandpass', 1200, 500, 0.12, 0.1); },
    manusia: function (t) { nada(t, 'sawtooth', 180, 110, 0.22, 0.12); desis(t, 'bandpass', 900, 500, 0.18, 0.1); },
    naga: function (t) { nada(t, 'sawtooth', 120, 50, 0.9, 0.2); desis(t, 'lowpass', 900, 100, 0.9, 0.22); }
  };
  var suaraMsT = 0, suaraTipe = {};
  function bunyiMonster(e, jenis) {
    if (!sfxNyala || !siapAc()) return;
    var d = Math.hypot(e.x - P.x, e.z - P.z); if (d > 38) return;
    var v = Math.max(0.08, 1 - d / 38); if (e.t.bos) v = Math.min(1, v * 1.4);
    var n = adaNaga(e), b = n ? 'naga' : (SUARA_BENTUK[e.t.bentuk] ? e.t.bentuk : 'manusia');
    var now = ac.currentTime; if (now - suaraMsT < 0.1) return; var kunci = b + jenis; if (suaraTipe[kunci] && now - suaraTipe[kunci] < (jenis === 'ambien' ? 3 : 0.35)) return;
    suaraMsT = now; suaraTipe[kunci] = now;
    if (n && jenis !== 'sakit') { suaraNaga(e, v, jenis === 'mati'); return; }
    var kenceng = jenis === 'ambien' ? 0.45 : jenis === 'sakit' ? 0.6 : 1, tuning = e.t.bos ? 0.75 : 1;
    var g = ac.createGain(); g.gain.value = v * kenceng; g.connect(ac.destination); tujuan = g;
    try {
      if (jenis === 'mati') { SUARA_BENTUK[b](now); nada(now + 0.05, 'sawtooth', 220 * tuning, 40, 0.5, 0.1); }
      else if (jenis === 'sakit') nada(now, 'square', 360 * tuning, 180 * tuning, 0.1, 0.12);
      else { SUARA_BENTUK[b](now); if (e.t.bos) nada(now, 'sawtooth', 90, 45, 0.7, 0.18); }
    } catch (x) { } tujuan = null;
  }

  // ---------- suara gerak, efek lahir/kena/mati, efek serangan monster biasa ----------
  var SM = {
    ringan: function (t, v) { desis(t, 'lowpass', 900, 200, 0.06, 0.1 * v); },
    berat: function (t, v) { nada(t, 'sine', 100, 36, 0.22, 0.3 * v); desis(t, 'lowpass', 600, 80, 0.2, 0.22 * v); },
    lendir: function (t, v) { nada(t, 'sine', 240, 90, 0.16, 0.14 * v); desis(t, 'bandpass', 900, 400, 0.1, 0.08 * v); },
    meliuk: function (t, v) { desis(t, 'highpass', 2200, 1100, 0.3, 0.07 * v); },
    jamur: function (t, v) { nada(t, 'sine', 300, 150, 0.12, 0.1 * v); },
    kepakKecil: function (t, v) { desis(t, 'lowpass', 500, 180, 0.1, 0.11 * v); desis(t + 0.09, 'lowpass', 500, 180, 0.09, 0.08 * v); },
    kepakBesar: function (t, v) { nada(t, 'sine', 75, 42, 0.35, 0.32 * v); desis(t, 'lowpass', 450, 90, 0.35, 0.28 * v); },
    hembus: function (t, v) { desis(t, 'bandpass', 500, 900, 0.5, 0.05 * v); },
    ancang: function (t, v) { nada(t, 'triangle', 200, 520, 0.3, 0.08 * v); },
    gigit: function (t, v) { desis(t, 'highpass', 3500, 1200, 0.08, 0.2 * v); nada(t, 'square', 380, 140, 0.07, 0.07 * v); },
    tampar: function (t, v) { nada(t, 'sine', 200, 70, 0.18, 0.2 * v); desis(t, 'bandpass', 1200, 300, 0.14, 0.18 * v); },
    bisa: function (t, v) { desis(t, 'bandpass', 1800, 3000, 0.35, 0.16 * v); nada(t, 'sawtooth', 160, 90, 0.25, 0.04 * v); },
    hantam: function (t, v) { nada(t, 'sine', 120, 34, 0.4, 0.34 * v); desis(t, 'lowpass', 1500, 90, 0.35, 0.3 * v); },
    jatuh: function (t, v) { nada(t, 'sine', 120, 40, 0.4, 0.25 * v); desis(t, 'lowpass', 700, 100, 0.35, 0.2 * v); },
    muncul: function (t, v) { nada(t, 'sine', 300, 900, 0.25, 0.08 * v); desis(t, 'bandpass', 1500, 4000, 0.25, 0.07 * v); },
    tebas: function (t, v) { desis(t, 'bandpass', 3000, 800, 0.14, 0.2 * v); nada(t, 'triangle', 1200, 500, 0.08, 0.04 * v); },
    mendarat: function (t, v) { nada(t, 'sine', 140, 50, 0.16, 0.2 * v); desis(t, 'lowpass', 900, 150, 0.12, 0.16 * v); },
    lSalju: function (t, v) { desis(t, 'bandpass', 3000, 1500, 0.07, 0.12 * v); },
    lPasir: function (t, v) { desis(t, 'lowpass', 1800, 600, 0.09, 0.1 * v); },
    lLumpur: function (t, v) { nada(t, 'sine', 160, 70, 0.1, 0.1 * v); desis(t, 'bandpass', 700, 300, 0.1, 0.08 * v); },
    lBatu: function (t, v) { nada(t, 'square', 800, 400, 0.025, 0.04 * v); desis(t, 'highpass', 2500, 1500, 0.05, 0.1 * v); },
    letus: function (t, v) { nada(t, 'sine', 150, 50, 0.2, 0.22 * v); desis(t, 'lowpass', 1600, 120, 0.25, 0.2 * v); },
    letusApi: function (t, v) { desis(t, 'lowpass', 3000, 300, 0.4, 0.22 * v); nada(t, 'sawtooth', 120, 55, 0.3, 0.08 * v); },
    letusEs: function (t, v) { nada(t, 'triangle', 1800, 900, 0.22, 0.09 * v); desis(t, 'highpass', 5000, 2500, 0.2, 0.16 * v); nada(t, 'sine', 120, 60, 0.18, 0.12 * v); }
  };
  var letusTerakhir = -1, ancangZonaT = -1;
  function suaraLetus(z) {   // ledakan zona bahaya (semua jurus bos dan naga SS): menurut efek dan ukuran
    var d = Math.hypot(z.x - P.x, z.z - P.z); if (d > 55 || waktu - letusTerakhir < 0.06) return; letusTerakhir = waktu;
    var v = Math.pow(1 - d / 55, 1.3) * Math.min(1.3, 0.5 + z.r * 0.08);
    suaraM(z.efek === 'bakar' ? 'letusApi' : z.efek === 'pental' || z.efek === 'kejut' || z.r >= 7 ? 'hantam' : z.efek === 'lambat' ? 'letusEs' : 'letus', v);
  }
  function ancangZona(x, z, r) {   // zona merah muncul: nada naik pendek sebagai peringatan
    var d = Math.hypot(x - P.x, z - P.z); if (r < 3 || d > 45 || waktu - ancangZonaT < 0.35) return; ancangZonaT = waktu; suaraM('ancang', Math.pow(1 - d / 45, 1.2) * 0.7);
  }
  function langkahPemain() {   // langkah pemain menurut jenis tanah
    var jn = 'langkah';
    try { if (dg) jn = 'lBatu'; else if (dalamKota(P.x, P.z)) jn = 'lBatu'; else { var b = biomDi(P.x, P.z); jn = /salju|es|beku/.test(b) ? 'lSalju' : /gurun|pasir/.test(b) ? 'lPasir' : /rawa|lumpur|tercemar/.test(b) ? 'lLumpur' : /gunung|batu|gua|kastil|lava|vulkan/.test(b) ? 'lBatu' : 'langkah'; } } catch (x) { }
    if (jn === 'langkah') sfx('langkah'); else suaraM(jn, 1);
  }
  function suaraM(n, v) {
    if (!sfxNyala || !(v > 0.03) || !SM[n]) return;
    try { siapAc(); if (ac) SM[n](ac.currentTime, Math.min(1.4, v)); } catch (x) { }
  }
  function volJarak(e) { var uk = e.t.ukuran || 1, r = 30 + uk * 4, d = Math.hypot(e.x - P.x, e.z - P.z); return d >= r ? 0 : Math.pow(1 - d / r, 1.4) * Math.min(1.5, 0.7 + uk * 0.18); }
  var langkahBingkai = 0;
  function langkahMusuh(e, dt) {   // langkah kaki, kepak sayap, melata: sesuai bentuk dan ukuran
    var px = e._lx, pz = e._lz; e._lx = e.x; e._lz = e.z; if (px == null || e.mati) return;
    var v = volJarak(e), kec = Math.hypot(e.x - px, e.z - pz) / Math.max(dt, 0.001), b = e.t.bentuk, uk = e.t.ukuran || 1;
    var terbang = b === 'kelelawar' || (bisaTerbang(e.t) && (e.alt || 0) > 0.5);
    if (terbang) {
      e._kp = (e._kp || 0) - dt;
      if (e._kp <= 0) { var besar = uk > 1.8; e._kp = (besar ? 0.95 : 0.42) + Math.random() * 0.1; if (v > 0 && langkahBingkai < 5) { langkahBingkai++; suaraM(besar ? 'kepakBesar' : 'kepakKecil', v); } }
      return;
    }
    if (b === 'hantu') { e._kp = (e._kp || 0) - dt; if (e._kp <= 0) { e._kp = 2.2 + Math.random(); if (v > 0 && kec > 0.5 && langkahBingkai < 5) { langkahBingkai++; suaraM('hembus', v); } } return; }
    if (kec < 0.8 || kec > 60) { e._ja = 0; return; }
    e._ja = (e._ja || 0) + kec * dt;
    var pj = b === 'ular' ? 3.2 : b === 'slime' ? 2.2 : 1.3 + uk * 0.9;
    if (e._ja < pj) return; e._ja = 0; if (v <= 0 || langkahBingkai >= 5) return; langkahBingkai++;
    var berat = uk >= 2.2 || b === 'golem' || e.t.bos;
    suaraM(b === 'ular' ? 'meliuk' : b === 'slime' ? 'lendir' : b === 'jamur' ? 'jamur' : berat ? 'berat' : 'ringan', v);
    if (berat && e.t.bos && v > 0.5) getar(20);
  }
  function efekLahir(e, dt) {   // muncul: membesar dengan sedikit memantul, debu dan suara
    if (e.m.naga || e.m.samar || e.hantu) return;
    if (e._lh == null) { e._lh = waktu < 3 ? 9 : 0; if (e._lh === 0) { var v = volJarak(e); if (v > 0) { partikel(e.x, 0.6, e.z, e.t.bos ? 18 : 7, warnaHex(e.t.warna)); suaraM('muncul', v); } } }
    if (e._lh >= 0.5) return; e._lh += dt;
    var q = Math.min(1, e._lh / 0.5), s = 1 + 2.70158 * Math.pow(q - 1, 3) + 1.70158 * Math.pow(q - 1, 2);
    e.m.akar.scale.setScalar(q >= 1 ? 1 : Math.max(0.05, s));
  }
  function reaksiKena(e) {   // badan terhentak ke belakang sesaat saat dipukul
    if (e.rekoil == null || e.m.naga || e.m.samar) return;
    var g = e.m.akar.children[0]; if (!g) return;
    if (e.rekoil > 0) g.rotation.x = -0.4 * (e.t.bos ? 0.3 : 1) * Math.min(1, e.rekoil / (e.t.bos ? 0.14 : 0.24));
    else { g.rotation.x = 0; e.rekoil = null; }
  }
  function animMati(e, dt) {   // jatuh sesuai bentuk: terkapar, gepeng, melayang, atau berputar jatuh
    var ak = e.m.akar, g = ak.children[0], b = e.t.bentuk, bos = !!e.t.bos, dur = bos ? 1.5 : 0.9, p = Math.min(1, e.mati / dur), w = warnaHex(e.t.warna), uk = e.t.ukuran || 1;
    if (!e._om) { e._om = 1; ak.rotation.order = 'YXZ'; if (!e.m.naga && g) g.rotation.x = 0; }
    if ((e.alt || 0) > 0.05 && g) { e.alt = Math.max(0, e.alt - 10 * dt); g.position.y = e.alt; }
    if (b === 'slime' || b === 'jamur') ak.scale.set(1 + p * 0.5, Math.max(0.04, 1 - p * 0.96), 1 + p * 0.5);
    else if (b === 'hantu') { ak.position.y += dt * 1.6; ak.scale.setScalar(Math.max(0.02, 1 - p)); ak.rotation.y += dt * 5; }
    else {
      var jt = Math.min(1, e.mati / (dur * 0.4));
      if (b === 'kelelawar') { ak.rotation.z += dt * 12; ak.rotation.x = -1.2 * jt; }
      else { ak.rotation.x = -1.5 * jt * jt; ak.rotation.z = 0.25 * jt * Math.sin(e.id); }
      if (!e._th && jt >= 1) { e._th = 1; var v = volJarak(e); if (v > 0) { suaraM('jatuh', v); partikel(e.x, 0.3, e.z, bos ? 16 : 6, 0xc9a06a); } }
      if (p > 0.5) ak.position.y -= dt * 0.9;
      ak.scale.setScalar(p > 0.7 ? Math.max(0.02, 1 - (p - 0.7) / 0.3) : 1);
    }
    if (bos) { e._ld = (e._ld || 0) - dt; if (e._ld <= 0) { e._ld = 0.22; partikel(e.x + rnd(-uk, uk), rnd(0.5, Math.max(1, e.m.tinggi)), e.z + rnd(-uk, uk), 7, p > 0.6 ? 0xffd166 : w); } }
  }
  function efekSerangBiasa(e, aks) {   // efek saat monster biasa menyerang: percikan, gelombang, dan suara menurut bentuk
    var d = Math.hypot(e.x - P.x, e.z - P.z); if (d > 40) return;
    var b = e.t.bentuk, uk = e.t.ukuran || 1, fx = -Math.sin(e.hadap), fz = -Math.cos(e.hadap), px = e.x + fx * (uk * 0.9 + 0.8), pz = e.z + fz * (uk * 0.9 + 0.8), y = Math.max(0.6, e.m.tinggi * 0.45), w = warnaHex(e.t.warna), v = volJarak(e);
    if (aks === 'tembak' || e.t.serang === 'jauh') { partikel(px, y + 0.3, pz, 6, w); sfx('j_tembak'); return; }
    if (aks === 'banting') { suaraM('hantam', v); return; }
    if (b === 'serigala' || b === 'laba' || b === 'kelelawar') { partikel(px, y, pz, 6, 0xffffff); suaraM('gigit', v); }
    else if (b === 'ular') { partikel(px, y, pz, 9, 0x7cff4d); suaraM('bisa', v); }
    else if (b === 'naga') { partikel(px, y + 0.4, pz, 12, 0xff8a1f); if (d < 24) sfx('api'); }
    else if (b === 'golem') { gelombang(px, pz, 2.5 + uk, 0xc9a06a); partikel(px, 0.4, pz, 12, 0x8a6a42); suaraM('hantam', v); }
    else if (b === 'slime' || b === 'jamur') { partikel(px, y, pz, 8, b === 'jamur' ? 0xc8a2ff : w); suaraM('tampar', v); }
    else if (b === 'hantu') { partikel(px, y, pz, 8, 0xbfd0ff); suaraM('hembus', v * 2); }
    else { partikel(px, y, pz, 5, 0xffffff); suaraM('tebas', v); }
    if (aks === 'terjang') partikel(e.x, 0.3, e.z, 6, 0xdddddd);
  }
  function suaraMusuhPerBingkai(dt) {
    langkahBingkai = 0;
    for (var i = 0; i < musuh.length; i++) {
      var e = musuh[i]; if (e.mati && e._kd === 'mati') continue;
      langkahMusuh(e, dt);
      var kd = e.keadaan;
      if (kd !== e._kd) {
        if (kd === 'bidik' || kd === 'terjang') bunyiMonster(e, 'serang');
        if (kd === 'bidik' && !e.t.jurus && !e.t.samar && e.t.ss == null) { var vv = volJarak(e); if (vv > 0) { partikel(e.x, Math.max(1, e.m.tinggi * 0.9), e.z, 4, 0xff8a3c); suaraM('ancang', vv); } }
        else if (kd === 'mati') bunyiMonster(e, 'mati');
        e._kd = kd;
      }
      if (!e.mati) { e._sn = (e._sn == null ? Math.random() * 8 : e._sn) - dt; if (e._sn <= 0) { e._sn = 7 + Math.random() * 9; if (Math.hypot(e.x - P.x, e.z - P.z) < 24) bunyiMonster(e, 'ambien'); } }
    }
  }
  // musik latar: dibuat langsung oleh kode, suasananya mengikuti keadaan (siang, malam, gua, bos)
  var musikNyala = true; try { musikNyala = localStorage.getItem('niko-rpg-musik') !== '0'; } catch (e) { }
  var musMaster = null, musT = 0, musLangkah = 0, musNada = 2;
  var MUSIK = {
    siang: { skala: [0, 2, 4, 7, 9], akor: [0, 5, 7, 5], langkah: 0.34, ml: 0.55, jenisM: 'triangle' },
    malam: { skala: [0, 3, 5, 7, 10], akor: [0, -4, -2, -5], langkah: 0.5, ml: 0.3, jenisM: 'sine' },
    gua: { skala: [0, 1, 5, 7, 8], akor: [0, 0, -2, 1], langkah: 0.6, ml: 0.22, jenisM: 'sine' },
    bos: { skala: [0, 3, 5, 6, 7, 10], akor: [0, 0, -2, 1], langkah: 0.2, ml: 0.6, jenisM: 'sawtooth' }
  };
  function suasanaMusik() { if (bosDihadapi()) return 'bos'; if (dg && !dg.guild) return 'gua'; return malamKah() ? 'malam' : 'siang'; }
  function jadwalMusik(t, k, M) {
    var lb = k % 8, bar = Math.floor(k / 8), akar = 55 * Math.pow(2, 3 + M.akor[bar % M.akor.length] / 12);
    var f = function (st) { return akar * Math.pow(2, st / 12); };
    if (lb === 0) {
      var bl = M.langkah * 8;
      [0, M.skala[2], 7].forEach(function (st, i) { var o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = f(st); o.detune.value = (i - 1) * 4;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.03, t + bl * 0.3); g.gain.linearRampToValueAtTime(0.0001, t + bl * 0.98); o.connect(g); g.connect(tujuan); o.start(t); o.stop(t + bl); });
    }
    if (lb === 0 || lb === 4) nada(t, 'sine', f(-12), f(-12) * 0.98, M.langkah * 3.2, 0.09);
    if (M === MUSIK.bos) { if (lb % 2 === 0) nada(t, 'sine', 130, 42, 0.18, 0.2); else desis(t, 'highpass', 7000, 8000, 0.05, 0.05); }
    else if (M === MUSIK.gua && lb === 3) desis(t, 'lowpass', 600, 200, M.langkah * 4, 0.04);
    if (Math.random() < M.ml) {
      musNada = Math.max(0, Math.min(M.skala.length * 2 - 1, musNada + Math.floor(Math.random() * 5) - 2));
      var oct = musNada >= M.skala.length ? 12 : 0, st2 = M.skala[musNada % M.skala.length] + oct + 12;
      nada(t, M.jenisM, f(st2), f(st2) * 0.995, M.langkah * (M === MUSIK.bos ? 1.6 : 2.6), M === MUSIK.bos ? 0.03 : 0.05);
    }
  }
  setInterval(function () {
    if (!musikNyala || !sfxNyala || status !== 'MAIN' || !ac || ac.state !== 'running' || document.hidden) { musT = 0; return; }
    try {
      if (!musMaster) { musMaster = ac.createGain(); musMaster.gain.value = 0.55; musMaster.connect(ac.destination); }
      if (!musT || musT < ac.currentTime - 0.3) musT = ac.currentTime + 0.05;
      var M = MUSIK[suasanaMusik()] || MUSIK.siang;
      tujuan = musMaster;
      while (musT < ac.currentTime + 0.5) { jadwalMusik(musT, musLangkah++, M); musT += M.langkah; }
    } catch (e) { } tujuan = null;
  }, 150);
  function getar(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { } }

  // ---------- HUD ----------
  function targetTahap() { return Math.min(60, TARGET + (tahap - 1) * 3); }
  function teksMisi() {
    if (tamu()) return mabar.misiTeks || 'Mabar: bantu kawanmu!';
    if (dg && dg.guild) return '🏛 Guild Petualang • Rank ' + rankNama() + ' • Misi aktif: ' + P.misi.length + '/' + MAKS_MISI;
    if (dg) return '🕳 Dungeon ' + DG_NAMA[dg.tier] + ' • Bersih ' + dg.bersih + '/' + (dg.n - 1) + (dg.bosMati ? ' • Bos tumbang' : ' • ☠ Bos di ruang terjauh') + (dg.selesai ? ' • SELESAI, cari portal keluar' : '');
    var th = (malamKah() ? '🌙 ' : '☀ ') + 'Tahap ' + tahap + (TAHAP_MAKS ? '/' + TAHAP_MAKS : '') + ' • ';
    var hp_ = hudPapan(); if (hp_) return hp_;
    if (!misiMulai) return 'Bicara dengan ' + npcObj.nama + ' (tombol 💬 saat dekat)';
    if (bosKalah) return th + 'Bos tumbang!';
    var bd = bosDihadapi(); if (bd) return th + 'Kalahkan ' + bd.t.nama + '!';
    var bt = bosTerdekat(); return th + (bt ? 'Cari bos 💀 • Terdekat: ' + bt.nama + ' (' + Math.round(bt.d) + ' m)' : 'Semua bos tumbang, tunggu muncul lagi');
  }
  function perbaruiHud() {
    $('hp-isi').style.width = Math.max(0, P.hp / P.hpMax * 100) + '%';
    var tmB = $('tm-bar'); if (tmB) { var pl = senjataAktif === 'palu'; tmB.style.display = pl ? '' : 'none'; $('btn-tahan').style.display = pl ? '' : 'none'; if (pl) { $('tm-isi').style.width = Math.max(0, P.tm) + '%'; tmB.querySelector('.bar').classList[P.tmPatah > 0 ? 'add' : 'remove']('pecah'); $('btn-tahan').classList[P.tahan ? 'add' : 'remove']('aktif'); } }
    $('en-isi').style.width = Math.max(0, P.en / P.enMax * 100) + '%'; $('st-isi').style.width = Math.max(0, P.sta) + '%'; $('st-isi').parentNode.classList[P.staKosong > 0 ? 'add' : 'remove']('habis');
    $('xp-isi').style.width = Math.min(100, P.xp / P.xpNext * 100) + '%';
    $('lv').textContent = 'Lv ' + P.lv + ' • Peringkat ' + pangkat(P.lv); $('skor').textContent = 'Skor: ' + skor + (dg ? '' : malamKah() ? '  🌙 Malam: musuh lebih kuat, hadiah x1,5' : '  ☀ Siang'); $('misi').textContent = teksMisi();
    var kk_ = $('koin'); if (kk_) kk_.textContent = '🪙 ' + P.koin; var rn_ = $('rm-n'); if (rn_) rn_.textContent = jmlRamuan('rm-nyawa'); var rn2_ = $('rm-n2'), rn3_ = $('rm-n3'); if (rn2_) rn2_.textContent = jmlRamuan('rm-energi'); if (rn3_) rn3_.textContent = jmlRamuan('rm-kuat'); var bd_ = $('bidik'); if (bd_) bd_.style.opacity = senjataAktif === 'busur' ? 0.95 : 0.4;
  }
  function tampil(id, ya) { $(id).classList[ya ? 'remove' : 'add']('sembunyi'); }
  var online = true; try { online = localStorage.getItem('niko-rpg-online') !== '0'; } catch (e) { }
  function kirimSkor() { if (!online || modeAktif === 'mabar') return; try { console.log('NIKO_SKOR:' + Math.max(0, Math.floor(skor))); } catch (e) { } }

  // ---------- aksi pemain ----------
  function jarak(ax, az, bx, bz) { return Math.hypot(ax - bx, az - bz); }
  function serangPemain(baru) {
    if (status !== 'MAIN' || P.mati || P.tahan || P.beku > 0) return;
    if (tunggang) { semburNaga(); return; }
    if (!P.tanah && P.y > 0.6 && !P.terjun) { if (baru) { P.terjun = true; P.vy = -24; sfx('skill'); } return; }
    if (P.serangCd > 0 || P.hindarT > 0 || P.terjun) return;
    var biayaS = STA[senjataAktif] || 12; if (P.sta < biayaS) { P.staKosong = 0.45; return; } P.sta -= biayaS; P.staT = 0.7;
    var W = P.sjn, mul = W.dmg * (P.combo === 2 ? 1.6 : 1);
    P.combo = P.comboT > 0 ? (P.combo % 3) + 1 : 1; mul = W.dmg * (P.combo === 3 ? 1.6 : 1);
    P.comboT = 0.9; P.serangCd = (P.combo === 3 ? W.cd3 : W.cd) / (1 + (S.aspd || 0) / 100); P.ayunDur = P.ayun = Math.max(0.24, Math.min(W.lambat ? 0.8 : 0.52, P.serangCd * 0.95)); P.ayunJenis = 'serang'; P.efekT = P.ayunDur * 0.4; P.efekCombo = P.combo; sfx(RAGAM[senjataAktif] ? senjataAktif : 'serang');
    var cfx = -Math.sin(kamera.yaw), cfz = -Math.cos(kamera.yaw), kena = 0, bt_ = null, bj_ = 1e9;   // bidik ke arah tanda +
    musuh.forEach(function (e) { if (e.mati) return; var dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz) || 1; if (d < (W.jauh ? 44 : 9) && (dx * cfx + dz * cfz) / d > (W.jauh ? 0.93 : 0.85) && d < bj_) { bj_ = d; bt_ = e; } });
    if (bt_) { var ddx = bt_.x - P.x, ddz = bt_.z - P.z, dd = Math.hypot(ddx, ddz) || 1; cfx = ddx / dd; cfz = ddz / dd; }
    P.hadap = Math.atan2(-cfx, -cfz); var fx = cfx, fz = cfz;
    if (W.jauh) { panah(fx, fz, mul); return; }
    musuh.forEach(function (e) {
      if (e.mati) return; var dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz), r = W.jangkau + (e.t.badan || e.t.ukuran * 0.8);
      if (d < r && (d < 1.2 || e.t.ss != null || (dx * fx + dz * fz) / d > W.dot)) { lukai(e, P.dmg * mul, W.dorong * (P.combo === 3 ? 1.8 : 1)); kena++; }
    });
    if (kena) { P.en = Math.min(P.enMax, P.en + 6 * kena); }
  }
  // busur: panah melesat, membidik musuh terdekat di depan
  function panah(fx, fz, mul) {
    var terdekat = null, jd = 1e9;
    musuh.forEach(function (e) { if (e.mati) return; var dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz); if (d < 44 && d < jd && (dx * fx + dz * fz) / (d || 1) > 0.7) { jd = d; terdekat = e; } });
    if (terdekat) { var dx = terdekat.x - P.x, dz = terdekat.z - P.z, d = Math.hypot(dx, dz) || 1; fx = dx / d; fz = dz / d; }
    if (P.sjn && P.sjn.sihir) {   // sihir: bola cahaya kecil yang meledak sedikit saat kena
      var wb = P.sjn.sihir, mb = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), new THREE.MeshBasicMaterial({ color: wb })); mb.position.set(P.x + fx * 1, 1.6 + P.y + (P.gy || 0), P.z + fz * 1); scene.add(mb);
      anak.push({ mesh: mb, vx: fx * 34, vz: fz * 34, umur: 1.3, dmg: P.dmg * mul, h: 1.6 + P.y, sihir: wb }); return;
    }
    var m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.1), new THREE.MeshBasicMaterial({ color: 0xfff1a8 }));
    m.position.set(P.x + fx * 1, 1.5 + P.y + (P.gy || 0), P.z + fz * 1); m.rotation.y = Math.atan2(fx, fz); scene.add(m);
    anak.push({ mesh: m, vx: fx * 44, vz: fz * 44, umur: 1.1, dmg: P.dmg * mul, h: 1.5 + P.y });
  }
  function terjunMendarat() {
    P.terjun = false; sfx('kena'); getar(40); gelombang(P.x, P.z, 6, 0xffb347); partikel(P.x, 0.3, P.z, 16, 0xffd166);
    musuh.forEach(function (e) { if (!e.mati && jarak(e.x, e.z, P.x, P.z) < 6 + (e.t.badan || e.t.ukuran)) lukai(e, P.dmg * 1.2 * SENJATA[senjataAktif].dmg, 9); });
  }
  function bakar(e, dur) { if (e.hantu) { statusE(e, 'bakar', dur); return; } e.bakar = Math.max(e.bakar || 0, dur); e.bakarT = 0.3; }
  function petir(x, z) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(0.4, 18, 0.4), new THREE.MeshBasicMaterial({ color: 0xfff27a, transparent: true, opacity: 1 }));
    m.position.set(x, tinggiDi(x, z) + 9, z); scene.add(m); efek.push({ mesh: m, t: 0, umur: 0.3, jenis: 'petir' }); partikel(x, 0.5, z, 8, 0xfff27a); gelombang(x, z, 3, 0xfff27a);
  }
  // sasaran skill: bos dalam jangkauan selalu didahulukan, baru musuh terdekat
  function bosDulu(a, b) { return (b.t.bos ? 1 : 0) - (a.t.bos ? 1 : 0) || jarak(a.x, a.z, P.x, P.z) - jarak(b.x, b.z, P.x, P.z); }
  function cariBos(jangkau) { return musuh.filter(function (e) { return !e.mati && e.t.bos && !e.t.samar && jarak(e.x, e.z, P.x, P.z) < jangkau + e.t.ukuran; }).sort(bosDulu)[0] || null; }
  function jurusUnik(k) {
    var J = JURUS[k], fx = -Math.sin(P.hadap), fz = -Math.cos(P.hadap);
    P.en -= 40; P.skillCd = jedaCd(J.cd); P.ayun = P.ayunDur = 0.5; P.ayunJenis = 'skill'; suaraSkill(k, k === 'tongkat' ? 2 : 1); lingkaran(P.x, P.z, 3, WARNA_SKILL[k][0], 0.8); kubah(P.x, P.z, 7, WARNA_SKILL[k][0], 0.55); guncang(0.25, 0.35); getar(30);
    if (k === 'busur') {
      var terdekat = null, jd = 1e9;
      musuh.forEach(function (e) { if (e.mati) return; var dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz); if (d < 28 && d < jd && (dx * fx + dz * fz) / (d || 1) > 0.5) { jd = d; terdekat = e; } });
      var bosJ = cariBos(28); if (bosJ) terdekat = bosJ;
      if (terdekat) { var ddx = terdekat.x - P.x, ddz = terdekat.z - P.z, dd = Math.hypot(ddx, ddz) || 1; fx = ddx / dd; fz = ddz / dd; }
      [-0.24, 0, 0.24].forEach(function (sd) {
        var c = Math.cos(sd), sn = Math.sin(sd), ux = fx * c - fz * sn, uz = fx * sn + fz * c;
        var m = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 1.4), new THREE.MeshBasicMaterial({ color: 0xff7a2a })); m.position.set(P.x + ux, tinggiDi(P.x, P.z) + 1.5 + P.y, P.z + uz); m.rotation.y = Math.atan2(ux, uz); scene.add(m);
        anak.push({ mesh: m, vx: ux * 28, vz: uz * 28, umur: 1.1, dmg: P.dmg * 1.15, h: 1.5 + P.y, api: true, bos: bosJ });
      });
    } else if (k === 'pedang') {
      var w = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.6, 24, 1, Math.PI / 2 - 1.0, 2.0), new THREE.MeshBasicMaterial({ color: 0x7df9ff, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
      w.rotation.order = 'YXZ'; w.rotation.set(-Math.PI / 2, Math.atan2(-fx, -fz), 0); w.scale.setScalar(2.6); w.position.set(P.x + fx * 1.5, tinggiDi(P.x, P.z) + 1.1 + P.y, P.z + fz * 1.5); scene.add(w);
      anak.push({ mesh: w, vx: fx * 24, vz: fz * 24, umur: 0.7, dmg: P.dmg * 2.2, h: 1.1 + P.y, tembus: true, sudah: [], gel: true });
    } else if (k === 'tombak') {
      musuh.forEach(function (e) { if (e.mati) return; var dx = e.x - P.x, dz = e.z - P.z, an = dx * fx + dz * fz, sisi = Math.abs(-dx * fz + dz * fx); if (an > -0.5 && an < 9 && sisi < 2.2 + e.t.ukuran * 0.8) lukai(e, P.dmg * 2.4, 9); });
      P.dashX = fx; P.dashZ = fz; P.hindarT = 0.22; P.kebal = Math.max(P.kebal, 0.5);
      musuh.filter(function (e) { return !e.mati && jarak(e.x, e.z, P.x + fx * 5, P.z + fz * 5) < 13; }).sort(bosDulu).slice(0, 3).forEach(function (e) { petir(e.x, e.z); lukai(e, P.dmg * 1.3, 0); });
    } else if (k === 'palu') {
      gelombang(P.x, P.z, 11, 0xffb347); setTimeout(function () { if (P) gelombang(P.x, P.z, 7, 0xffd166); }, 140); partikel(P.x, 0.4, P.z, 26, 0xb08a50); getar(80);
      musuh.forEach(function (e) { if (!e.mati && jarak(e.x, e.z, P.x, P.z) < 10 + e.t.ukuran) { lukai(e, P.dmg * 2.4, 14); statusE(e, 'pingsan', e.t.bos ? 0.9 : 1.9); } });
    } else if (k === 'tongkat') {
      musuh.filter(function (e) { return !e.mati && jarak(e.x, e.z, P.x, P.z) < 22; }).sort(bosDulu).slice(0, 5).forEach(function (e, n) {
        tunda(0.3 + n * 0.1, function () { if (e.mati) return; var y0 = tinggiDi(e.x, e.z); var m1 = new THREE.Mesh(new THREE.BoxGeometry(0.8, 15, 0.8), new THREE.MeshBasicMaterial({ color: 0xb44cff, transparent: true, opacity: 0.9 })); m1.position.set(e.x, y0 + 7.5, e.z); scene.add(m1); efek.push({ jenis: 'tebas', mesh: m1, t: 0, umur: 0.35 }); gelombang(e.x, e.z, 3, 0xc77dff); lukai(e, P.dmg * 2.2, 6); });
      });
    } else if (k === 'buku') {
      var hh = Math.round(P.hpMax * 0.35 * kaliHeal()); P.hp = Math.min(P.hpMax, P.hp + hh); angkaDamage(P.x, 3, P.z, '+' + hh + ' HP', 'sembuh'); gelombang(P.x, P.z, 8, 0xffe066); partikel(P.x, 1.8, P.z, 18, 0xffe066);
      musuh.forEach(function (e) { if (!e.mati && jarak(e.x, e.z, P.x, P.z) < 8 + e.t.ukuran) lukai(e, P.dmg * 1.5, 6); });
    } else if (k === 'belati') {
      gelombang(P.x, P.z, 7, 0x7a3cc8); partikel(P.x, 1.4, P.z, 24, 0x7a3cc8);
      musuh.forEach(function (e) { if (!e.mati && jarak(e.x, e.z, P.x, P.z) < 7 + e.t.ukuran) { lukai(e, P.dmg * 1.6, 4); e.lambatE = 2.5; } });
    } else if (k === 'staf') {
      gelombang(P.x, P.z, 9, 0x4aa03c); partikel(P.x, 0.6, P.z, 24, 0x4aa03c);
      musuh.forEach(function (e) { if (!e.mati && jarak(e.x, e.z, P.x, P.z) < 9 + e.t.ukuran) { lukai(e, P.dmg, 0); if (!e.mati) statusE(e, 'pingsan', e.t.bos ? 1 : 2); } });
    } else if (k === 'tinju') {
      gelombang(P.x, P.z, 8, 0xffd166); gelombang(P.x, P.z, 5, 0xff8822); getar(60);
      musuh.forEach(function (e) { if (!e.mati && jarak(e.x, e.z, P.x, P.z) < 8 + e.t.ukuran) lukai(e, P.dmg * 2, 14); });
    }
  }
  function keahlian() {
    if (tunggang) return;
    if (P.skillCd > 0 || P.en < 40 || status !== 'MAIN' || P.beku > 0) return;
    if (JURUS[senjataAktif] && P.jurusBeli[senjataAktif]) { jurusUnik(senjataAktif); return; }
    P.en -= 40; P.skillCd = jedaCd(3); P.ayun = P.ayunDur = 0.5; P.ayunJenis = 'skill'; suaraSkill('pedang', 1); lingkaran(P.x, P.z, 3, 0xfff1a8, 0.7); kubah(P.x, P.z, 8, 0xfff1a8, 0.5); guncang(0.25, 0.3); getar(30);
    musuh.forEach(function (e) { if (!e.mati && jarak(e.x, e.z, P.x, P.z) < 8 + e.t.ukuran) lukai(e, P.dmg * 2.6, 12); });
    gelombang(P.x, P.z, 8, 0xfff1a8);
  }
  // ---------- skill karakter: gerakan dipindahkan dari demo "4 karakter bertulang + 13 skill" ----------
  var SKILL = {   // [ikon, nama, jeda detik, energi]
    pedang: [['⚔', 'Ayunan', 4, 20], ['🌀', 'Memutar', 7, 25], ['🔥', 'Api', 10, 35]],
    busur: [['🌧', 'Hujan', 8, 22], ['🔥', 'Berapi', 6, 18], ['🏹', '5 Panah', 10, 26]],
    palu: [['🛡', 'Tameng', 9, 20], ['🌋', 'Tanah', 6, 25], ['⤵', 'Lompat', 10, 30], ['🌪', 'Putar 3x', 12, 35]],
    tombak: [['⚡', 'Beruntun', 5, 20], ['🔱', 'Lempar', 7, 25], ['🌩', 'Petir', 10, 35]],
    tongkat: [['🔥', 'Api', 5, 20], ['❄', 'Es', 8, 25], ['⚡', 'Petir', 8, 28], ['🌌', 'Kegelapan', 40, 45]],
    buku: [['📄', 'Lembaran', 6, 20], ['🙏', 'Doa', 15, 30], ['📖', 'Kebangkitan', 90, 50]],
    belati: [['🗡', 'Tusuk', 5, 22], ['🌧', 'Hujan', 12, 26], ['✖', 'Eksekusi', 75, 50]],
    staf: [['🐺', 'Gigit', 7, 22], ['🌿', 'Akar', 14, 26], ['👑', 'Raja Hutan', 80, 50]],
    tinju: [['👊', 'Seribu', 4, 18], ['🦶', 'Tendang', 10, 28], ['🐉', 'Naga Api', 70, 50]]
  };
  // lintasan [waktu, sudut]: a/az = lengan senjata, f = siku, l/lz = lengan lain, f2 = sudut bidik,
  // tx/ty = badan, h = tinggi pinggul/lompatan, ky = putaran badan, kaki = lutut
  function beruntun(dasar, titik, tarik, lepas) {
    var p = [[0, dasar], [0.08, tarik]]; titik.forEach(function (t) { p.push([t, lepas], [t + 0.09, tarik]); }); p.push([1.15, dasar]); return p;
  }
  var GERAK = {
    pedang: [
      { d: 0.85, ty: [[0, 0], [0.22, -0.85], [0.48, 0.95], [0.85, 0]], tx: [[0, 0], [0.22, 0.1], [0.48, -0.15], [0.85, 0]], a: [[0, -0.25], [0.22, -1.15], [0.48, -1.35], [0.85, -0.25]], az: [[0, 0.25], [0.22, 1.05], [0.48, 0.15], [0.85, 0.25]], f: [[0, -2.15], [0.22, -0.65], [0.48, -0.15], [0.85, -2.15]], lz: [[0, -0.18], [0.48, -0.65], [0.85, -0.18]] },
      { d: 1.05, ky: [[0, 0], [0.18, 0], [0.78, -6.2832], [1.05, -6.2832]], a: [[0, -0.25], [0.2, -1.25], [0.78, -1.25], [1.05, -0.25]], az: [[0, 0.25], [0.2, 1.45], [0.78, 1.45], [1.05, 0.25]], f: [[0, -2.15], [0.2, -0.25], [0.78, -0.25], [1.05, -2.15]], l: [[0, 0], [0.2, -0.4], [0.78, -0.4], [1.05, 0]], lz: [[0, -0.18], [0.2, -1.1], [0.78, -1.1], [1.05, -0.18]] },
      { d: 1.25, a: [[0, -0.25], [0.32, -2.75], [0.58, -0.55], [1.25, -0.25]], az: [[0, 0.25], [0.32, 0.15], [0.58, -0.1], [1.25, 0.25]], f: [[0, -2.15], [0.32, -0.25], [0.58, -0.35], [1.25, -2.15]], tx: [[0, 0], [0.32, 0.22], [0.58, -0.35], [1.25, 0]], ty: [[0, 0], [0.32, -0.35], [0.58, 0.45], [1.25, 0]], lz: [[0, -0.18], [0.58, -0.8], [1.25, -0.18]] }
    ],
    busur: [   // busur ada di tangan kanan karakter game, jadi lengan bidik = a
      { d: 1.65, a: [[0, -0.15], [0.25, -2.05], [0.45, -2.15], [1.65, -0.15]], l: [[0, 0.15], [0.25, -1.75], [0.36, -2], [0.46, -1.2], [0.72, -1.6], [1.65, 0.15]], tx: [[0, 0], [0.25, -0.15], [1.65, 0]] },
      { d: 1.05, a: [[0, -0.15], [0.25, -1.52], [0.5, -1.55], [1.05, -0.15]], l: [[0, 0.15], [0.25, -1.45], [0.48, -1.5], [0.6, -0.9], [1.05, 0.15]], lz: [[0, 0.2], [0.25, 0.35], [1.05, 0]] },
      { d: 1.35, a: [[0, -0.15], [0.12, -1.52], [1, -1.55], [1.35, -0.15]], l: [[0, 0.15], [0.1, -1.4], [0.15, -1.54], [0.27, -1.4], [0.33, -1.54], [0.45, -1.4], [0.51, -1.54], [0.63, -1.4], [0.69, -1.54], [0.81, -1.4], [0.87, -1.54], [1.05, -1.4], [1.35, 0.15]], lz: [[0, 0], [0.12, 0.3], [1.05, 0.3], [1.35, 0]] }
    ],
    palu: [
      { d: 1.25, h: [[0, 0], [0.15, -0.1], [1.05, -0.1], [1.25, 0]], tx: [[0, 0], [0.15, 0.12], [1.05, 0.12], [1.25, 0]], l: [[0, -0.25], [0.15, -1.45], [1.05, -1.45], [1.25, -0.25]], lz: [[0, -0.15], [0.15, 0.35], [1.05, 0.35], [1.25, -0.15]], a: [[0, -0.1], [0.2, 0.25], [1.25, -0.1]], az: [[0, 0.35], [0.2, 0.65], [1.25, 0.35]], f: [[0, -2.5], [0.2, -2], [1.25, -2.5]], kaki: [[0, 0], [0.15, -0.35], [1.05, -0.35], [1.25, 0]] },
      { d: 1.15, a: [[0, -0.1], [0.32, -2.85], [0.52, -0.65], [1.15, -0.1]], az: [[0, 0.35], [0.32, 0.1], [1.15, 0.35]], f: [[0, -2.5], [0.32, -0.2], [0.52, -0.3], [1.15, -2.5]], tx: [[0, 0], [0.32, -0.28], [0.52, 0.55], [1.15, 0]], h: [[0, 0], [0.52, -0.28], [0.8, -0.15], [1.15, 0]], l: [[0, -0.25], [0.32, -0.5], [0.52, 0.1], [1.15, -0.25]], kaki: [[0, 0], [0.52, -0.55], [0.8, -0.3], [1.15, 0]] },
      { d: 1.55, h: [[0, 0], [0.2, -0.25], [0.68, 2.2], [0.95, -0.3], [1.2, -0.12], [1.55, 0]], a: [[0, -0.1], [0.25, -1.2], [0.55, -2.85], [0.85, -2.6], [0.96, -0.65], [1.55, -0.1]], f: [[0, -2.5], [0.55, -0.2], [0.96, -0.3], [1.55, -2.5]], tx: [[0, 0], [0.55, -0.15], [0.8, -0.25], [0.96, 0.55], [1.55, 0]], l: [[0, -0.25], [0.55, -0.8], [0.96, 0.2], [1.55, -0.25]], kaki: [[0, 0], [0.25, -0.35], [0.65, -0.45], [0.96, -0.5], [1.55, 0]] },
      { d: 1.85, ky: [[0, 0], [0.22, 0], [1.55, 18.8496], [1.85, 18.8496]], h: [[0, 0], [0.4, 0.16], [0.65, 0], [0.85, 0.16], [1.1, 0], [1.3, 0.14], [1.55, 0]], a: [[0, -0.1], [0.2, -1.15], [1.55, -1.15], [1.85, -0.1]], az: [[0, 0.35], [0.2, 1.45], [1.55, 1.45], [1.85, 0.35]], f: [[0, -2.5], [0.2, -0.3], [1.55, -0.3], [1.85, -2.5]], lz: [[0, -0.15], [0.2, -0.9], [1.55, -0.9], [1.85, -0.15]] }
    ],
    tombak: [
      { d: 1.15, f: beruntun(-2.85, [0.15, 0.33, 0.51, 0.69], -1.18, -0.05), a: beruntun(-0.1, [0.15, 0.33, 0.51, 0.69], -1.38, -1.56), ty: beruntun(0, [0.15, 0.33, 0.51, 0.69], -0.45, 0.25), tx: [[0, 0], [0.08, 0.12], [1.15, 0]], l: [[0, -0.2], [0.08, -0.85], [1.15, -0.2]] },
      { d: 1.45, ty: [[0, 0], [0.28, -0.65], [0.5, 0.45], [1.45, 0]], tx: [[0, 0], [0.28, -0.15], [0.5, 0.2], [1.45, 0]], a: [[0, -0.1], [0.28, -2.35], [0.5, -1.45], [1.45, -0.1]], az: [[0, 0.25], [0.5, 0.05], [1.45, 0.25]], f: [[0, -2.85], [0.28, -1.2], [0.5, -0.05], [0.8, -0.4], [1.45, -2.85]], l: [[0, -0.2], [0.28, -0.9], [0.5, 0.15], [1.45, -0.2]] },
      { d: 1.25, ty: [[0, 0], [0.35, -0.45], [0.52, 0.45], [1.25, 0]], tx: [[0, 0], [0.35, -0.12], [0.52, 0.22], [1.25, 0]], a: [[0, -0.1], [0.35, -1.25], [0.52, -1.56], [1.25, -0.1]], f: [[0, -2.85], [0.35, -1.5], [0.52, -0.02], [1.25, -2.85]], l: [[0, -0.2], [0.35, -0.8], [0.52, -0.3], [1.25, -0.2]] }
    ]
  };
  GERAK.tongkat = GERAK.busur.concat([GERAK.busur[1]]); GERAK.buku = GERAK.busur; GERAK.belati = GERAK.pedang; GERAK.staf = GERAK.tombak;
  GERAK.tongkat = GERAK.tongkat.slice(); GERAK.buku = GERAK.busur.slice(); GERAK.belati = GERAK.pedang.slice(); GERAK.staf = GERAK.tombak.slice();
  // koreografi khusus ulti (skill terakhir tiap kelas); waktunya pas dengan saat serangan mengenai
  GERAK.pedang[2] = { d: 1.5, a: [[0, -0.25], [0.4, -2.95], [0.5, -3.0], [0.6, -0.35], [1.1, -0.35], [1.5, -0.25]], az: [[0, 0.25], [0.4, -0.15], [0.6, -0.1], [1.5, 0.25]], f: [[0, -2.15], [0.4, -0.5], [0.6, -0.05], [1.5, -2.15]], l: [[0, 0], [0.4, -2.7], [0.6, -0.6], [1.1, -0.6], [1.5, 0]], le: [[0, -0.2], [0.4, -0.7], [0.6, -0.2], [1.5, -0.2]], lz: [[0, -0.18], [0.4, 0.35], [0.6, -0.5], [1.5, -0.18]], tx: [[0, 0], [0.4, -0.35], [0.6, 0.55], [1.1, 0.5], [1.5, 0]], h: [[0, 0], [0.2, -0.05], [0.45, 0.7], [0.6, -0.08], [1.5, 0]], kaki: [[0, 0], [0.2, -0.4], [0.45, -0.7], [0.6, -0.6], [1.1, -0.55], [1.5, 0]] };
  GERAK.busur[2] = { d: 1.45, a: [[0, -0.15], [0.12, -1.52], [1.0, -1.55], [1.1, -2.1], [1.45, -0.15]], l: [[0, 0.15], [0.1, -1.4], [0.15, -1.54], [0.27, -1.4], [0.33, -1.54], [0.45, -1.4], [0.51, -1.54], [0.63, -1.4], [0.69, -1.54], [0.81, -1.4], [0.87, -1.54], [1.05, -0.9], [1.45, 0.15]], le: [[0, -0.2], [0.1, -1.9], [0.15, -0.9], [0.27, -1.9], [0.33, -0.9], [0.45, -1.9], [0.51, -0.9], [0.63, -1.9], [0.69, -0.9], [0.81, -1.9], [0.87, -0.9], [1.45, -0.2]], lz: [[0, 0], [0.12, 0.3], [1.05, 0.3], [1.45, 0]], tx: [[0, 0], [0.12, 0.08], [0.9, -0.1], [1.0, -0.4], [1.45, 0]], h: [[0, 0], [0.9, 0], [1.05, 0.45], [1.3, 0]], kaki: [[0, 0], [0.12, -0.45], [0.9, -0.45], [1.45, 0]] };
  GERAK.palu[3] = { d: 1.95, ky: [[0, 0], [0.22, 0], [1.5, 18.8496], [1.95, 18.8496]], h: [[0, 0], [0.4, 0.3], [0.65, 0.05], [0.85, 0.35], [1.1, 0.05], [1.35, 1.6], [1.6, -0.1], [1.95, 0]], a: [[0, -0.1], [0.2, -1.15], [1.3, -1.15], [1.45, -2.9], [1.6, -0.5], [1.95, -0.1]], az: [[0, 0.35], [0.2, 1.45], [1.3, 1.45], [1.45, 0.1], [1.95, 0.35]], f: [[0, -2.5], [0.2, -0.3], [1.5, -0.2], [1.95, -2.5]], l: [[0, 0], [0.2, -0.9], [1.3, -0.9], [1.45, -2.6], [1.6, -0.5], [1.95, 0]], lz: [[0, -0.15], [0.2, -0.9], [1.3, -0.9], [1.6, -0.3], [1.95, -0.15]], tx: [[0, 0], [1.3, 0], [1.45, -0.3], [1.6, 0.6], [1.95, 0]], kaki: [[0, 0], [0.25, -0.3], [1.2, -0.3], [1.4, -0.7], [1.6, -0.7], [1.95, 0]] };
  GERAK.tombak[2] = { d: 1.5, ty: [[0, 0], [0.35, -0.55], [0.52, 0.45], [1.1, 0.4], [1.5, 0]], tx: [[0, 0], [0.3, -0.3], [0.52, 0.45], [1.1, 0.4], [1.5, 0]], a: [[0, -0.1], [0.35, -2.9], [0.52, -1.5], [1.1, -1.5], [1.5, -0.1]], f: [[0, -2.85], [0.35, -1.4], [0.52, -0.02], [1.1, -0.02], [1.5, -2.85]], l: [[0, -0.2], [0.35, -1.6], [0.52, 0.6], [1.1, 0.5], [1.5, -0.2]], lz: [[0, 0], [0.52, -0.7], [1.1, -0.6], [1.5, 0]], h: [[0, 0], [0.12, -0.05], [0.34, 1.5], [0.52, 0], [1.5, 0]], kaki: [[0, 0], [0.12, -0.5], [0.34, -0.8], [0.52, -0.7], [1.1, -0.6], [1.5, 0]] };
  GERAK.tongkat[3] = { d: 2.1, a: [[0, -0.15], [0.35, -2.8], [1.55, -2.9], [1.72, -0.9], [2.1, -0.15]], az: [[0, 0], [0.35, 0.35], [1.55, 0.45], [2.1, 0]], l: [[0, 0.15], [0.35, -2.7], [1.55, -2.8], [1.72, -0.9], [2.1, 0.15]], le: [[0, -0.2], [0.35, -0.5], [1.55, -0.3], [1.72, -0.1], [2.1, -0.2]], lz: [[0, 0], [0.35, -0.5], [1.55, -0.65], [1.72, -0.2], [2.1, 0]], tx: [[0, 0], [0.35, -0.25], [1.55, -0.3], [1.75, 0.5], [2.1, 0]], h: [[0, 0], [0.5, 1.1], [1.0, 1.35], [1.55, 1.5], [1.75, 0], [2.1, 0]], kaki: [[0, 0], [0.5, 0.25], [1.55, 0.3], [1.75, -0.6], [2.1, 0]] };
  GERAK.buku[2] = { d: 2.0, a: [[0, -0.15], [0.45, -2.7], [1.5, -2.6], [2.0, -0.15]], az: [[0, 0], [0.45, 0.8], [1.5, 0.9], [2.0, 0]], l: [[0, 0.15], [0.45, -2.6], [1.5, -2.5], [2.0, 0.15]], lz: [[0, 0], [0.45, -0.9], [1.5, -1.0], [2.0, 0]], le: [[0, -0.2], [0.45, -0.15], [1.5, -0.15], [2.0, -0.2]], tx: [[0, 0], [0.2, 0.3], [0.5, -0.3], [1.5, -0.25], [2.0, 0]], h: [[0, 0], [0.2, -0.08], [0.7, 1.3], [1.4, 1.45], [2.0, 0]], kaki: [[0, 0], [0.2, -0.6], [0.6, 0.25], [1.5, 0.25], [2.0, 0]] };
  GERAK.belati[2] = { d: 1.35, ky: [[0, 0], [0.42, 0], [0.66, -6.2832], [1.35, -6.2832]], a: [[0, -0.25], [0.2, 0.5], [0.45, -2.7], [0.62, -0.4], [1.0, -0.4], [1.35, -0.25]], az: [[0, 0.25], [0.45, 0.9], [0.62, -0.5], [1.0, -0.5], [1.35, 0.25]], f: [[0, -2.15], [0.45, -0.6], [0.62, -0.1], [1.35, -2.15]], l: [[0, 0], [0.2, 0.5], [0.45, -2.7], [0.62, -0.4], [1.0, -0.4], [1.35, 0]], le: [[0, -0.2], [0.45, -0.6], [0.62, -0.1], [1.35, -0.2]], lz: [[0, -0.18], [0.45, -0.9], [0.62, 0.5], [1.0, 0.5], [1.35, -0.18]], tx: [[0, 0], [0.2, 0.75], [0.45, -0.2], [0.62, 0.6], [1.0, 0.55], [1.35, 0]], h: [[0, 0], [0.2, -0.1], [0.45, 1.0], [0.62, -0.08], [1.35, 0]], kaki: [[0, 0], [0.2, -0.8], [0.45, -0.5], [0.62, -0.75], [1.0, -0.7], [1.35, 0]] };
  GERAK.staf[2] = { d: 1.6, a: [[0, -0.1], [0.18, -0.9], [0.32, -3.0], [1.15, -2.9], [1.6, -0.1]], az: [[0, 0.25], [0.32, 0.6], [1.15, 0.65], [1.6, 0.25]], f: [[0, -2.85], [0.32, -0.15], [1.15, -0.2], [1.6, -2.85]], l: [[0, -0.2], [0.18, -1.0], [0.32, 0.7], [1.15, 0.6], [1.6, -0.2]], le: [[0, -0.2], [0.18, -1.9], [0.32, -0.9], [1.15, -0.9], [1.6, -0.2]], lz: [[0, 0], [0.32, -1.1], [1.15, -1.1], [1.6, 0]], tx: [[0, 0], [0.18, 0.55], [0.32, -0.4], [1.15, -0.35], [1.6, 0]], kaki: [[0, 0], [0.18, -0.75], [0.32, -0.35], [1.15, -0.35], [1.6, 0]] };
  GERAK.tinju = [
    { d: 0.8, a: [[0, -0.7], [0.15, -1.55], [0.22, -0.6], [0.3, -0.6], [0.45, -1.55], [0.8, -0.7]], f: [[0, -1.8], [0.15, -0.02], [0.22, -1.9], [0.3, -1.9], [0.45, -0.02], [0.8, -1.8]], l: [[0, -0.7], [0.15, -0.6], [0.3, -1.55], [0.45, -0.6], [0.8, -0.7]], le: [[0, -1.8], [0.15, -1.9], [0.3, -0.02], [0.45, -1.9], [0.8, -1.8]], ty: [[0, 0], [0.15, 0.35], [0.3, -0.35], [0.45, 0.45], [0.8, 0]], kaki: [[0, 0], [0.1, -0.35], [0.65, -0.35], [0.8, 0]] },
    { d: 1.0, a: [[0, -0.7], [0.3, -0.9], [0.55, -0.3], [1.0, -0.7]], f: [[0, -1.8], [1.0, -1.8]], l: [[0, -0.7], [0.55, -1.0], [1.0, -0.7]], le: [[0, -1.8], [1.0, -1.8]], ky: [[0, 0], [0.22, 0], [0.55, -6.2832], [1.0, -6.2832]], h: [[0, 0], [0.2, -0.1], [0.4, 0.9], [0.55, 0], [1.0, 0]], tx: [[0, 0], [0.4, -0.3], [0.55, -0.35], [1.0, 0]], kk: [[0, 0], [0.4, -0.6], [0.55, -1.6], [0.75, -1.4], [1.0, 0]], sk: [[0, 0.1], [0.4, 1.6], [0.55, 0.05], [1.0, 0.1]], kakiKanan: [[0, 0], [0.4, 0.2], [1.0, 0]] },
    { d: 1.55, a: [[0, -0.7], [0.3, 0.45], [0.52, 0.5], [0.62, -1.55], [1.15, -1.55], [1.55, -0.7]], f: [[0, -1.8], [0.3, -1.9], [0.52, -1.9], [0.62, -0.02], [1.15, -0.02], [1.55, -1.8]], l: [[0, -0.7], [0.3, 0.45], [0.52, 0.5], [0.62, -1.55], [1.15, -1.55], [1.55, -0.7]], le: [[0, -1.8], [0.3, -1.9], [0.52, -1.9], [0.62, -0.02], [1.15, -0.02], [1.55, -1.8]], az: [[0, 0.1], [0.3, 0.35], [0.62, -0.25], [1.15, -0.25], [1.55, 0.1]], lz: [[0, -0.1], [0.3, -0.35], [0.62, 0.25], [1.15, 0.25], [1.55, -0.1]], tx: [[0, 0], [0.45, -0.2], [0.62, 0.35], [1.15, 0.3], [1.55, 0]], h: [[0, 0], [0.45, -0.12], [1.55, 0]], kaki: [[0, 0], [0.2, -0.7], [1.15, -0.7], [1.55, 0]] }
  ];
  function lintas(pts, t) {
    if (t <= pts[0][0]) return pts[0][1];
    for (var i = 0; i < pts.length - 1; i++) if (t <= pts[i + 1][0]) return pts[i][1] + (pts[i + 1][1] - pts[i][1]) * ease(pts[i][0], pts[i + 1][0], t);
    return pts[pts.length - 1][1];
  }
  function poseJurusKar(t) {
    var g = GERAK[P.sk.k][P.sk.i], p = {};
    function v(n, d) { return g[n] ? lintas(g[n], t) : d; }
    p.rkx = v('a', -0.2); p.rkz = v('az', 0); p.lkx = v('l', 0); p.lkz = v('lz', 0); p.bx = v('tx', 0); p.by = v('ty', 0) + v('ky', 0);
    p.bpy = v('h', 0); p.kk = g.kk ? v('kk', 0) : v('kaki', 0); p.kn = g.kakiKanan ? v('kakiKanan', 0) : v('kaki', 0); p.sy = 0;
    p.tl = g.sk ? v('sk', 0) : Math.max(0, -p.kk) * 1.8; p.tr = Math.max(0, -p.kn) * 1.8;   // tekuk lutut
    p.sl = g.le ? v('le', 0) : -0.25 - Math.max(0, -p.lkx) * 0.25;                            // tekuk siku kiri
    var rjx = P.m.sjRX === undefined ? 1.25 : P.m.sjRX, f = v('f', -1.2);
    if (P.sk.k === 'busur' || P.sk.k === 'tongkat' || P.sk.k === 'buku') { p.sr = -0.12; p.sx = -p.rkx - rjx; }   // busur tetap tegak
    else if (P.sk.k === 'tinju') { p.sr = f; p.sx = 0; }
    else { var a = v('a', -0.2); p.sr = Math.max(-1.6, f * 0.75); p.rkx = a + (f - p.sr) * 0.4; p.sx = a + f + Math.PI - p.rkx - rjx; p.sx = Math.atan2(Math.sin(p.sx), Math.cos(p.sx)); }
    return p;
  }
  function busurKilat(r, wr, y, sudut, x, z, umur) {   // lengkungan tebasan
    var geo = new THREE.TorusGeometry(r, 0.13, 6, 30, Math.PI * 0.95); geo.rotateZ(Math.PI * 0.025); geo.rotateX(Math.PI / 2);
    var m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: wr, transparent: true, opacity: 0.9 })); m.position.set(x, tinggiDi(x, z) + y, z); m.rotation.y = sudut; scene.add(m);
    efek.push({ jenis: 'tebas', mesh: m, t: 0, umur: umur || 0.35 });
  }
  function ruas(a, b, w, wr, umur) {   // satu ruas sinar (petir, tombak terbang, anak panah jatuh)
    var d = b.clone().sub(a), l = d.length(); if (l < 0.01) return;
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, w, l), new THREE.MeshBasicMaterial({ color: wr, transparent: true, opacity: 0.95 }));
    m.position.copy(a).add(b).multiplyScalar(0.5); m.lookAt(b); scene.add(m); efek.push({ jenis: 'tebas', mesh: m, t: 0, umur: umur });
  }
  function sambar(a, b, wr) {
    var lama = a.clone(), i, p;
    for (i = 1; i <= 8; i++) { p = a.clone().lerp(b, i / 8); if (i < 8) { p.x += rnd(-0.35, 0.35); p.y += rnd(-0.3, 0.3); p.z += rnd(-0.35, 0.35); } ruas(lama, p, 0.16, wr, 0.3); ruas(lama, p, 0.06, 0xffffff, 0.3); lama = p; }
  }
  // ---------- serigala Beast Tamer: ikut ke mana pun, menggigit musuh sendiri, disuruh lewat skill ----------
  var kawanSrg;
  function buatKawanSrg() {
    if (kawanSrg) scene.remove(kawanSrg.mesh);
    var g = new THREE.Group(), c = 0x8a8f98, dk = 0x5c6068;
    bagian(g, 0.6, 0.5, 1.3, c, 0, 0.75, 0); bagian(g, 0.5, 0.45, 0.5, c, 0, 1.0, 0.85); bagian(g, 0.26, 0.2, 0.3, dk, 0, 0.9, 1.22); bagian(g, 0.12, 0.2, 0.1, dk, -0.16, 1.3, 0.78); bagian(g, 0.12, 0.2, 0.1, dk, 0.16, 1.3, 0.78);
    bagian(g, 0.1, 0.07, 0.05, 0x88ff44, -0.14, 1.06, 1.1); bagian(g, 0.1, 0.07, 0.05, 0x88ff44, 0.14, 1.06, 1.1);
    bagian(g, 0.16, 0.16, 0.7, c, 0, 0.95, -0.95).rotation.x = 0.6; bagian(g, 0.62, 0.1, 0.5, 0x4aa03c, 0, 1.05, 0.2);
    var kaki = []; [[-0.2, 0.45], [0.2, 0.45], [-0.2, -0.45], [0.2, -0.45]].forEach(function (q) { var kp = new THREE.Group(); kp.position.set(q[0], 0.5, q[1]); g.add(kp); bagian(kp, 0.17, 0.5, 0.17, dk, 0, -0.25, 0); kaki.push(kp); });
    var sv = hiasKawanSrg(g);
    scene.add(g); kawanSrg = { sk: sv.sk, amuk: sv.amuk, mata: sv.mata, mesh: g, x: P.x + 2, z: P.z + 2, tgt: null, skala: 1, auto: 2.5, skill: false, tT: 0, kaki: kaki, ph: 0, hadap: 0 };
  }
  function hapusKawanSrg() { if (kawanSrg) { scene.remove(kawanSrg.mesh); kawanSrg = null; } }
  function perbaruiKawanSrg(dt) {
    var w = kawanSrg; if (!w || !P || P.mati) return;
    if (w.sk !== skinSrg()) { var lx = w.x, lz = w.z; buatKawanSrg(); w = kawanSrg; w.x = lx; w.z = lz; }
    var raja = P.rajaT > 0, tx, tz, laju, dp = jarak(w.x, w.z, P.x, P.z);
    if (w.amuk) { w.amuk.visible = raja; if (raja) w.amuk.userData.cincin.forEach(function (r, n) { r.rotation.z += dt * (1.2 + n * 0.6); }); w.mata.forEach(function (q) { q.material.color.setHex(raja ? 0xff2000 : q.userData.asal); }); }
    w.skala += ((raja ? 2 : 1) - w.skala) * Math.min(1, dt * 4); w.mesh.scale.setScalar(w.skala * 0.95);
    if (dp > 26) { w.x = P.x + 2; w.z = P.z + 2; w.tgt = null; }
    if (w.tgt && !w.tgt.mati) { tx = w.tgt.x; tz = w.tgt.z; laju = raja ? 32 : 25; w.tT += dt; if (w.tT > 3) w.tgt = null; }
    else {
      w.tgt = null; tx = P.x + Math.sin(P.hadap + 2.4) * 2.8; tz = P.z + Math.cos(P.hadap + 2.4) * 2.8; laju = dp > 9 ? 30 : Math.min(12, 2 + dp * 2);
      w.auto -= dt; if (w.auto <= 0 && dalamTempur()) { var bd = 10, bt = null; musuh.forEach(function (e) { if (e.mati || e.t.samar) return; var dd = jarak(e.x, e.z, P.x, P.z); if (dd < bd) { bd = dd; bt = e; } }); if (bt) { w.tgt = bt; w.skill = false; w.tT = 0; } w.auto = raja ? 1.4 : 2.6; }
    }
    var dx = tx - w.x, dz = tz - w.z, d = Math.hypot(dx, dz) || 1, gerak = d > 0.5, st = Math.min(d, laju * dt);
    if (gerak) { w.x += dx / d * st; w.z += dz / d * st; w.hadap = Math.atan2(dx, dz); w.ph += dt * (laju > 14 ? 22 : 12); if (laju > 14) partikel(w.x, 0.3, w.z, 1, 0x66cc44); }
    w.mesh.position.set(w.x, tinggiDi(w.x, w.z), w.z); w.mesh.rotation.y = w.hadap;
    w.kaki.forEach(function (k, i) { k.rotation.x = gerak ? Math.sin(w.ph + (i % 2 ? Math.PI : 0)) * 0.7 : 0; });
    if (w.tgt && !w.tgt.mati && jarak(w.x, w.z, w.tgt.x, w.tgt.z) < 1.9 * w.skala + (w.tgt.t.badan || w.tgt.t.ukuran * 0.8)) {
      var e2 = w.tgt, kuat = w.skill ? 2.2 : 0.6; w.tgt = null; sfx('kena'); partikel(e2.x, 1.2, e2.z, 8, 0x66cc44); lukai(e2, P.dmg * kuat * (raja ? 1.3 : 1) * (1 + (S.srg || 0) / 100), 4);
      if (w.skill && !e2.mati) { statusE(e2, 'pingsan', e2.t.bos ? 0.5 : 1); angkaDamage(e2.x, e2.m.tinggi + 1.2, e2.z, '🐺 Gigit!', 'kritis'); } w.skill = false;
    }
    if (raja) { P.rajaA = (P.rajaA || 0) - dt; if (P.rajaA <= 0) { P.rajaA = 0.18; partikel(w.x, 1.2, w.z, 2, 0x66ff66); partikel(P.x, 1.4, P.z, 2, 0x66ff66); } }
  }
  function skillKarakter(i) {
    var d = SKILL[senjataAktif] && SKILL[senjataAktif][i]; if (tunggang || !d || status !== 'MAIN' || P.mati || !P.tanah || (P.ayun > 0 && P.ayunJenis === 'k')) return;
    P.cdK = P.cdK || [0, 0, 0, 0]; if (P.cdK[i] > 0 || P.en < d[3]) return;
    var k = senjataAktif, g = GERAK[k][i];
    if (k === 'belati' && i === 2 && !musuh.some(function (e) { return !e.mati && !e.t.samar && jarak(e.x, e.z, P.x, P.z) < 30; })) { angkaDamage(P.x, 3, P.z, 'Tidak ada target', 'sakit'); return; }
    P.cdK[i] = jedaCd(d[2]); P.en -= d[3]; P.sk = { k: k, i: i }; P.ayunDur = P.ayun = g.d; P.ayunJenis = 'k'; P.serangCd = g.d * 0.85; getar(30);
    var fx = -Math.sin(P.hadap), fz = -Math.cos(P.hadap), dekat = null, jd = 24;
    musuh.forEach(function (e) { var j = jarak(e.x, e.z, P.x, P.z); if (!e.mati && j < jd) { jd = j; dekat = e; } });
    var bosS = cariBos(24); if (bosS) { dekat = bosS; jd = jarak(bosS.x, bosS.z, P.x, P.z); }
    if (dekat && k !== 'palu') { fx = (dekat.x - P.x) / (jd || 1); fz = (dekat.z - P.z) / (jd || 1); P.hadap = Math.atan2(-fx, -fz); }   // bidik bos, kalau tidak ada musuh terdekat
    function nanti(t, fn) { tunda(t, function () { if (!P.mati) fn(); }); }
    function area(x, z, rad, kali, dorong, pingsan) { musuh.forEach(function (e) { if (!e.mati && jarak(e.x, e.z, x, z) < rad + e.t.ukuran) { lukai(e, P.dmg * kali, dorong); if (pingsan && !e.mati) statusE(e, 'pingsan', e.t.bos ? pingsan / 2 : pingsan); } }); }
    function garis(panjang, lebar, kali) { musuh.forEach(function (e) { if (e.mati) return; var dx = e.x - P.x, dz = e.z - P.z, an = dx * fx + dz * fz, sisi = Math.abs(-dx * fz + dz * fx); if (an > -0.5 && an < panjang && sisi < lebar + e.t.ukuran * 0.8) lukai(e, P.dmg * kali, 8); }); }
    function maju(lama) { P.dashX = fx; P.dashZ = fz; P.hindarT = lama; P.kebal = Math.max(P.kebal, lama + 0.25); }
    function titik(an, y) { var x = P.x + fx * an, z = P.z + fz * an; return new THREE.Vector3(x, tinggiDi(x, z) + y, z); }
    function lempar(sd, wr, tebal, laju, kali, tembus, api, ekstra) {
      var c = Math.cos(sd), sn = Math.sin(sd), ux = fx * c - fz * sn, uz = fx * sn + fz * c;
      var m = new THREE.Mesh(new THREE.BoxGeometry(tebal, tebal, 1.4), new THREE.MeshBasicMaterial({ color: wr })); m.position.set(P.x + ux, tinggiDi(P.x, P.z) + 1.5 + P.y, P.z + uz); m.rotation.y = Math.atan2(ux, uz); scene.add(m);
      var ao = { mesh: m, vx: ux * laju, vz: uz * laju, umur: 1.1, dmg: P.dmg * kali, h: 1.5 + P.y, tembus: tembus, sudah: [], api: api, bos: bosS }; if (ekstra) for (var xk in ekstra) ao[xk] = ekstra[xk]; anak.push(ao);
    }
    function hantam(an, rad, kali, pingsan) { var p = titik(an, 0.3); gelombang(p.x, p.z, rad, 0xcbd5e1); partikel(p.x, 0.4, p.z, 26, 0xb6c2d2); area(p.x, p.z, rad, kali, 12, pingsan); getar(50); }
    var hadap = Math.atan2(fx, fz);
    suaraSkill(k, i);
    var sasaranUlti = null;
    efekSkill(k, i, { x: P.x, z: P.z, fx: fx, fz: fz, tg: dekat ? { x: dekat.x, z: dekat.z } : null, sasaran: function () { return sasaranUlti; } });
    if (k === 'pedang') {
      if (i === 0) nanti(0.3, function () { busurKilat(2.2, 0xdff6ff, 1.35, hadap, P.x, P.z); garis(5, 2.2, 2.2); });
      else if (i === 1) [0.2, 0.48].forEach(function (t, n) { nanti(t, function () { gelombang(P.x, P.z, 5.5, 0xbfefff); busurKilat(2.4, 0x93c5fd, 1.3, hadap, P.x, P.z); busurKilat(2.4, 0xbfefff, 1.3, hadap + Math.PI, P.x, P.z); area(P.x, P.z, 5.5, n ? 1 : 1.7, 9); }); });
      else nanti(0.54, function () { lempar(0, 0xff5500, 1.1, 20, 3, true, true); gelombang(P.x, P.z, 4, 0xff5500); [1.5, 3, 4.5, 6].forEach(function (an, n) { nanti(n * 0.08, function () { var p = titik(an, 1.2); busurKilat(1.3, 0xff8a1f, 1.2, hadap, p.x, p.z, 0.3); partikel(p.x, 1, p.z, 8, 0xffcc33); }); }); });
    } else if (k === 'busur') {
      if (i === 0) {
        var tx = dekat ? dekat.x : P.x + fx * 9, tz = dekat ? dekat.z : P.z + fz * 9;
        nanti(0.4, function () { ruas(titik(0.8, 1.8), titik(3.5, 8), 0.1, 0x38bdf8, 0.3); });
        [0.55, 0.8, 1.05, 1.3].forEach(function (t) { nanti(t, function () { var y = tinggiDi(tx, tz); for (var n = 0; n < 7; n++) { var x = tx + rnd(-3.5, 3.5), z = tz + rnd(-3.5, 3.5); ruas(new THREE.Vector3(x, y + 5, z), new THREE.Vector3(x, y + 0.2, z), 0.09, 0x60a5fa, 0.22); } gelombang(tx, tz, 5, 0x60a5fa); area(tx, tz, 5.5, 0.8, 2); }); });
      } else if (i === 1) nanti(0.5, function () { lempar(0, 0xff5500, 0.4, 34, 3, false, true); partikel(P.x + fx, 1.5, P.z + fz, 14, 0xff8a1f); });
      else [0.15, 0.33, 0.51, 0.69, 0.87].forEach(function (t) { nanti(t, function () { lempar(rnd(-0.05, 0.05), 0x7dd3fc, 0.16, 38, 0.8, false); }); });
    } else if (k === 'palu') {
      if (i === 0) { P.kebal = Math.max(P.kebal, 3); [0.15, 1.15, 2.15].forEach(function (t) { nanti(t, function () { gelombang(P.x, P.z, 4, 0x60a5fa); var p = titik(1, 1.3); busurKilat(1.1, 0xbae6fd, 1.3, hadap, p.x, p.z, 0.9); }); }); nanti(0.15, function () { area(P.x, P.z, 4, 0.8, 16); }); }
      else if (i === 1) nanti(0.5, function () { hantam(1, 6.5, 2.2, 1.4); });
      else if (i === 2) { P.kebal = Math.max(P.kebal, 1.4); nanti(0.2, function () { maju(0.35); }); nanti(0.95, function () { hantam(1.1, 8, 3, 1.8); }); }
      else { P.kebal = Math.max(P.kebal, 1.6); for (var s = 0; s < 6; s++) (function (n) { nanti(0.26 + n * 0.215, function () { gelombang(P.x, P.z, 5, n % 2 ? 0x94a3b8 : 0xcbd5e1); partikel(P.x, 0.4, P.z, 8, 0xcbd5e1); area(P.x, P.z, 5, 0.65, 6); }); })(s); }
    } else if (k === 'tombak') {
      if (i === 0) [0.15, 0.33, 0.51, 0.69].forEach(function (t) { nanti(t, function () { ruas(titik(1, 1.4), titik(4.5, 1.4), 0.14, 0xe0f2fe, 0.2); garis(5.5, 1.2, 0.8); }); });
      else if (i === 1) nanti(0.45, function () { lempar(0, 0xf1f5f9, 0.22, 28, 3.2, true); for (var n = 1; n < 6; n++) (function (n) { nanti(n * 0.07, function () { var p = titik(n * 3, 1.4); partikel(p.x, 1.4, p.z, 4, 0xbae6fd); }); })(n); });
      else nanti(0.5, function () { sambar(titik(1.2, 1.5), titik(12, 1.2), 0x38bdf8); var p = titik(11, 0.3); gelombang(p.x, p.z, 3.5, 0x38bdf8); partikel(p.x, 1, p.z, 16, 0x38bdf8); garis(12, 1.8, 3); getar(50); });
    } else if (k === 'tongkat') {
      var cp = dekat ? { x: dekat.x, z: dekat.z } : { x: P.x + fx * 6, z: P.z + fz * 6 }, tiang = function (x, z, tinggi, tebal, wr, umur) { var y0 = tinggiDi(x, z); ruas(new THREE.Vector3(x, y0 + 0.1, z), new THREE.Vector3(x, y0 + tinggi, z), tebal, wr, umur); };
      if (i === 0) nanti(0.4, function () {   // jurus api: tiang api menyala di depan, musuh terbakar
        var c = bosS ? { x: bosS.x, z: bosS.z } : titik(4, 0), rad = 3.6; gelombang(c.x, c.z, rad, 0xff5511); gelombang(c.x, c.z, rad * 0.6, 0xffaa00); partikel(c.x, 1.2, c.z, 30, 0xff5511);
        for (var n = 0; n < 7; n++) tiang(c.x + rnd(-2, 2), c.z + rnd(-2, 2), 2.4 + rnd(0, 1.6), 0.4, n % 2 ? 0xff5511 : 0xffaa00, 0.85);
        musuh.forEach(function (e) { if (!e.mati && jarak(e.x, e.z, c.x, c.z) < rad + e.t.ukuran) { lukai(e, P.dmg * 2.2, 3); if (!e.mati) bakar(e, 3.5); } }); getar(40);
      });
      else if (i === 1) nanti(0.4, function () {   // jurus es: pecahan es, musuh membeku
        gelombang(cp.x, cp.z, 4.2, 0x44ccff); gelombang(cp.x, cp.z, 2.5, 0xbbeeff); partikel(cp.x, 1, cp.z, 30, 0xaaeeff);
        for (var n = 0; n < 8; n++) { var an = n / 8 * 6.283, rr = 1.2 + (n % 3) * 0.9; tiang(cp.x + Math.cos(an) * rr, cp.z + Math.sin(an) * rr, 1.6 + (n % 3) * 0.7, 0.35, n % 2 ? 0x88eeff : 0xe0faff, 1.2); }
        area(cp.x, cp.z, 4.2, 1.9, 4, 2.2); getar(40);
      });
      else if (i === 2) {   // jurus petir: sambaran dari langit ke musuh terdekat
        var sasar = musuh.filter(function (e) { return !e.mati && jarak(e.x, e.z, P.x, P.z) < 24; }).sort(bosDulu).slice(0, 4).map(function (e) { return { x: e.x, z: e.z, e: e }; });
        while (sasar.length < 3) sasar.push({ x: P.x + fx * (4 + sasar.length * 3) + rnd(-2, 2), z: P.z + fz * (4 + sasar.length * 3) + rnd(-2, 2) });
        sasar.forEach(function (q, n) { nanti(0.45 + n * 0.12, function () { var y0 = tinggiDi(q.x, q.z); sambar(new THREE.Vector3(q.x + rnd(-1, 1), y0 + 16, q.z + rnd(-1, 1)), new THREE.Vector3(q.x, y0 + 0.3, q.z), 0xffee33); gelombang(q.x, q.z, 3.4, 0xffee33); partikel(q.x, 0.8, q.z, 16, 0xffee66); area(q.x, q.z, 3, 2.3, 4, 0.7); getar(30); }); });
      } else {   // kegelapan: inti hampa menarik musuh lalu meledak
        var vc = bosS ? { x: bosS.x, z: bosS.z } : titik(5, 0);
        nanti(0.4, function () { gelombang(vc.x, vc.z, 8, 0xaa33ff); partikel(vc.x, 1.5, vc.z, 36, 0xaa44ff); var inti = new THREE.Mesh(new THREE.SphereGeometry(0.9, 14, 12), new THREE.MeshBasicMaterial({ color: 0x150022 })); inti.position.set(vc.x, tinggiDi(vc.x, vc.z) + 1.6, vc.z); scene.add(inti); efek.push({ jenis: 'tebas', mesh: inti, t: 0, umur: 1.5 }); var au = new THREE.Mesh(new THREE.SphereGeometry(1.25, 12, 10), new THREE.MeshBasicMaterial({ color: 0xbb44ff, transparent: true, opacity: 0.45, wireframe: true })); au.position.copy(inti.position); scene.add(au); efek.push({ jenis: 'tebas', mesh: au, t: 0, umur: 1.5 }); });
        [0.6, 0.9, 1.2, 1.5].forEach(function (t) { nanti(t, function () { gelombang(vc.x, vc.z, 8, 0xcc55ff); musuh.forEach(function (e) { if (e.mati || e.t.samar || jarak(e.x, e.z, vc.x, vc.z) > 10) return; if (!e.t.bos) { e.x += (vc.x - e.x) * 0.3; e.z += (vc.z - e.z) * 0.3; } lukai(e, P.dmg * 0.7, 0); }); }); });
        nanti(1.7, function () { gelombang(vc.x, vc.z, 9, 0xff66dd); partikel(vc.x, 1.5, vc.z, 40, 0xff66dd); area(vc.x, vc.z, 7.5, 3, 8, 1.2); getar(80); });
      }
    } else if (k === 'buku') {
      var pulih = function (pct) { var h = Math.round(P.hpMax * pct * kaliHeal()); P.hp = Math.min(P.hpMax, P.hp + h); angkaDamage(P.x, 3, P.z, '+' + h + ' HP', 'sembuh'); };
      if (i === 0) nanti(0.35, function () {
        pulih(0.3); P.beku = 0; P.bakar = 0; P.lambat = 0; P.racun = 0; angkaDamage(P.x, 3.7, P.z, '✨ Debuff hilang', 'sembuh'); partikel(P.x, 1.8, P.z, 16, 0xffe066); gelombang(P.x, P.z, 3.2, 0xffe066);
        ruas(titik(0, 1.2), titik(0, 4), 0.3, 0xffe066, 0.5); var hl = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.07, 6, 20), new THREE.MeshBasicMaterial({ color: 0xffee66, transparent: true, opacity: 0.9 })); hl.rotation.x = Math.PI / 2; hl.position.set(P.x, tinggiDi(P.x, P.z) + 3.2, P.z); scene.add(hl); efek.push({ jenis: 'tebas', mesh: hl, t: 0, umur: 0.7 });
      });
      else if (i === 1) { var cx = P.x, cz = P.z; nanti(0.4, function () { gelombang(cx, cz, 6, 0xffe066); busurKilat(6, 0xffe066, 0.3, 0, cx, cz, 5); }); for (var tk = 0; tk < 10; tk++) (function (n) { nanti(0.5 + n * 0.5, function () { if (jarak(P.x, P.z, cx, cz) < 6.5) { var h = Math.round(P.hpMax * 0.035 * kaliHeal()); P.hp = Math.min(P.hpMax, P.hp + h); P.defBuff = 0.8; angkaDamage(P.x, 3, P.z, '+' + h, 'sembuh'); } gelombang(cx, cz, 5.5, 0xfff3b0); partikel(cx, 0.4, cz, 6, 0xffe066); }); })(tk); }
      else nanti(0.5, function () {
        P.hp = P.hpMax; P.en = Math.min(P.enMax, P.en + 40); P.beku = 0; P.bakar = 0; P.lambat = 0; P.racun = 0; P.kebal = Math.max(P.kebal, 3); angkaDamage(P.x, 3.7, P.z, '📖 Kebangkitan! Nyawa penuh', 'sembuh'); sfx('naik'); getar(60);
        for (var n = 0; n < 9; n++) (function (n) { nanti(n * 0.09, function () { var x = P.x + rnd(-8, 8), z = P.z + rnd(-8, 8), y0 = tinggiDi(x, z); ruas(new THREE.Vector3(x, y0 + 16, z), new THREE.Vector3(x, y0 + 0.2, z), 0.45, 0xffffff, 0.45); partikel(x, 0.6, z, 6, 0xfff3b0); }); })(n);
        gelombang(P.x, P.z, 9, 0xffffff); gelombang(P.x, P.z, 6, 0xffe066); area(P.x, P.z, 9, 1.6, 8);
      });
    } else if (k === 'belati') {
      if (i === 0) {
        var tg = dekat && jd < 16 + (dekat.t.bos ? dekat.t.ukuran : 0) ? dekat : null;
        nanti(0.1, function () { partikel(P.x, 1.2, P.z, 14, 0x7a3cc8); if (tg && !tg.mati) { P.x = tg.x + fx * 1.8; P.z = tg.z + fz * 1.8; P.hadap = Math.atan2(fx, fz); P.kebal = Math.max(P.kebal, 0.6); partikel(P.x, 1.2, P.z, 16, 0x7a3cc8); } else maju(0.2); });
        [0.3, 0.46].forEach(function (t, n) { nanti(t, function () { if (tg && !tg.mati) { lukai(tg, P.dmg * 2.2, 3); busurKilat(1.4, 0xcc88ff, 1.3, hadap + (n ? 0.9 : -0.9), tg.x, tg.z, 0.25); partikel(tg.x, 1.2, tg.z, 6, 0xaa66ff); } else garis(4, 1.6, 1.5); }); });
      } else if (i === 1) {
        P.dashX = -fx; P.dashZ = -fz; P.hindarT = 0.22; P.kebal = Math.max(P.kebal, 0.5);
        nanti(0.35, function () { for (var n = 0; n < 6; n++) lempar((n - 2.5) * (bosS ? 0.07 : 0.2), 0xb26bff, 0.16, 36, 1.0, true, false, { lambat: true }); gelombang(P.x, P.z, 3, 0xb26bff); partikel(P.x + fx, 1.5, P.z + fz, 14, 0xb26bff); });
      } else {
        var tgt = null, ulang = P.exeUlang; P.exeUlang = false;
        musuh.forEach(function (e) { if (!e.mati && !e.t.samar && jarak(e.x, e.z, P.x, P.z) < 30 && (!tgt || e.hp < tgt.hp)) tgt = e; });
        tgt = cariBos(30) || tgt;   // eksekusi: bos dulu, bukan musuh yang darahnya paling sedikit
        sasaranUlti = tgt;
        if (!tgt) { P.cdK[i] = 0; P.en += d[3]; P.ayun = 0; angkaDamage(P.x, 3, P.z, 'Tidak ada target', 'sakit'); return; }
        partikel(P.x, 1.4, P.z, 20, 0x14101e);
        nanti(0.25, function () { var dx = tgt.x - P.x, dz = tgt.z - P.z, dd = Math.hypot(dx, dz) || 1; P.x = tgt.x - dx / dd * 1.6; P.z = tgt.z - dz / dd * 1.6; P.hadap = Math.atan2(-dx / dd, -dz / dd); P.kebal = Math.max(P.kebal, 1); partikel(P.x, 1.4, P.z, 22, 0x7a3cc8); });
        nanti(0.6, function () {
          var an = Math.atan2(tgt.x - P.x, tgt.z - P.z); busurKilat(2.8, 0xb26bff, 1.4, an + 0.7, tgt.x, tgt.z, 0.5); busurKilat(2.8, 0xe9d5ff, 1.4, an - 0.7, tgt.x, tgt.z, 0.5); gelombang(tgt.x, tgt.z, 4, 0x7a3cc8); getar(70);
          lukai(tgt, P.dmg * 6.5, 6); area(tgt.x, tgt.z, 3, 1.8, 6); if (tgt.mati && !ulang) { P.cdK[i] = 0; P.exeUlang = true; angkaDamage(P.x, 3.8, P.z, '🔁 Eksekusi siap lagi!', 'kritis'); }
        });
      }
    } else if (k === 'staf') {
      if (i === 0) nanti(0.35, function () { if (kawanSrg && dekat && !dekat.mati) { kawanSrg.tgt = dekat; kawanSrg.skill = true; kawanSrg.tT = 0; } else area(P.x + fx * 4, P.z + fz * 4, 3, 1.8, 3, 1); partikel(P.x + fx, 2.2, P.z + fz, 10, 0x88cc44); });
      else if (i === 1) nanti(0.5, function () {
        gelombang(P.x + fx * 2, P.z + fz * 2, 3, 0x6b4423); getar(40);
        for (var n = 1; n <= 8; n++) for (var q = -1; q <= 1; q += 2) { var a = titik(n * 1.1, 0.1), b = titik(n * 1.1, 1.2 + (n % 3) * 0.5); a.x += -fz * q * 1.1; a.z += fx * q * 1.1; b.x += -fz * q * 1.1; b.z += fx * q * 1.1; ruas(a, b, 0.22, n % 2 ? 0x6b4423 : 0x4aa03c, 0.8); }
        musuh.forEach(function (e) { if (e.mati) return; var dx = e.x - P.x, dz = e.z - P.z, an = dx * fx + dz * fz, sisi = Math.abs(-dx * fz + dz * fx); if (an > -0.5 && an < 10 && sisi < 3.4 + e.t.ukuran * 0.8) { lukai(e, P.dmg * 0.9, 0); if (!e.mati) { statusE(e, 'pingsan', e.t.bos ? 1.5 : 3); partikel(e.x, 0.5, e.z, 10, 0x4aa03c); } } });
      });
      else nanti(0.3, function () { P.rajaT = 10; hitungStat(); angkaDamage(P.x, 3.7, P.z, '👑 Raja Hutan!', 'kritis'); gelombang(P.x, P.z, 7, 0x66ff66); partikel(P.x, 1.5, P.z, 24, 0x66ff66); sfx('naik'); getar(60); });
    } else if (k === 'tinju') {
      if (i === 0) { nanti(0.05, function () { maju(0.14); }); [0.15, 0.3, 0.45].forEach(function (t, n) { nanti(t, function () { var p = titik(1.8, 1.4); ruas(titik(0.8, 1.4), titik(3.2, 1.4), 0.3, 0xff8822, 0.18); partikel(p.x, 1.3, p.z, 6, 0xffa84a); area(P.x + fx * 1.8, P.z + fz * 1.8, n === 2 ? 3 : 2.6, n === 2 ? 1.2 : 0.8, n === 2 ? 16 : 3); if (n === 2) { gelombang(p.x, p.z, 3.5, 0xff8822); getar(40); } }); }); }
      else if (i === 1) { P.kebal = Math.max(P.kebal, 1); nanti(0.25, function () { maju(0.26); }); nanti(0.55, function () { var p = titik(2.2, 0.3); gelombang(p.x, p.z, 5, 0xffd166); gelombang(p.x, p.z, 3.5, 0xfff3b0); busurKilat(2, 0xffd166, 0.6, hadap, p.x, p.z, 0.5); busurKilat(1.4, 0xffd166, 1.0, hadap, p.x, p.z, 0.5); partikel(p.x, 0.8, p.z, 18, 0xffd166); area(p.x, p.z, 4.5, 2, 14); getar(50); }); }
      else { nanti(0.05, function () { for (var n = 0; n < 4; n++) partikel(P.x, 1.6, P.z, 6, 0xff7a1a); gelombang(P.x, P.z, 3, 0xff7a1a); });
        nanti(0.6, function () {
          ruas(titik(1, 1.4), titik(15, 1.4), 1.2, 0xff7a1a, 0.5); ruas(titik(1, 1.4), titik(15, 1.4), 0.5, 0xffe066, 0.5); for (var n = 1; n <= 10; n++) { var p = titik(n * 1.5, 1.3); partikel(p.x, 1.3, p.z, 5, n % 2 ? 0xff7a1a : 0xffd166); }
          var pe = titik(15, 0.3); gelombang(pe.x, pe.z, 4, 0xff7a1a); getar(90);
          musuh.forEach(function (e) { if (e.mati) return; var dx = e.x - P.x, dz = e.z - P.z, an = dx * fx + dz * fz, sisi = Math.abs(-dx * fz + dz * fx); if (an > -0.5 && an < 16 && sisi < 2.4 + e.t.ukuran * 0.8) { lukai(e, P.dmg * 6, 10); if (!e.mati) bakar(e, 3); } });
        }); }
    }
  }
  // ---------- efek & suara skill/ulti karakter ----------
  var goyang = { t: 0, a: 0 };
  function guncang(a, lama) { goyang.a = Math.max(goyang.a * (goyang.t > 0 ? 1 : 0), a); goyang.t = Math.max(goyang.t, lama); }
  function bahanFx(wr, op) { return new THREE.MeshBasicMaterial({ color: wr, transparent: true, opacity: op === undefined ? 0.9 : op, side: THREE.DoubleSide, depthWrite: false }); }
  function fx(obj, umur, up) { scene.add(obj); efek.push({ jenis: 'fx', mesh: obj, t: 0, umur: umur, up: up }); return obj; }
  function buangFx(obj) { scene.remove(obj); obj.traverse(function (o) { if (o.geometry && o.geometry !== geoKotak) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
  function pudarFx(obj, o) { obj.traverse(function (q) { if (q.material) { if (q.userData.op === undefined) q.userData.op = q.material.opacity; q.material.opacity = q.userData.op * o; } }); }
  function balok(induk, wr, w, h, d, x, y, z, op) { var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bahanFx(wr, op)); m.position.set(x || 0, y || 0, z || 0); induk.add(m); return m; }
  function cincinFx(induk, wr, r, tebal, y, op) { var m = new THREE.Mesh(new THREE.RingGeometry(r - tebal, r, 36), bahanFx(wr, op)); m.rotation.x = -Math.PI / 2; m.position.y = y || 0; induk.add(m); return m; }
  function muncul(pr) { return Math.min(1, pr / 0.12) * Math.min(1, (1 - pr) / 0.25); }
  // lingkaran sihir berputar di tanah, ikut pemain bila diberi ikut = true
  function lingkaran(x, z, r, wr, umur, ikut) {
    var g = new THREE.Group(), luar = new THREE.Group(), dalam = new THREE.Group(), i; g.add(luar); g.add(dalam);
    cincinFx(luar, wr, r, 0.14, 0, 0.9); cincinFx(dalam, wr, r * 0.62, 0.09, 0.01, 0.8); cincinFx(g, 0xffffff, r * 0.3, 0.05, 0.02, 0.6);
    for (i = 0; i < 8; i++) { var a = i / 8 * 6.283, p = balok(luar, wr, 0.3, 0.02, 0.3, Math.cos(a) * r * 0.82, 0.02, Math.sin(a) * r * 0.82, 0.9); p.rotation.y = -a; }
    for (i = 0; i < 3; i++) { var b = i / 3 * 6.283; var q = balok(dalam, wr, r * 1.05, 0.02, 0.07, Math.cos(b) * r * 0.3, 0.015, Math.sin(b) * r * 0.3, 0.6); q.rotation.y = -b - Math.PI / 2; }
    g.position.set(x, tinggiDi(x, z) + 0.12, z);
    fx(g, umur, function (pr, dt) { if (ikut) g.position.set(P.x, tinggiDi(P.x, P.z) + 0.12, P.z); luar.rotation.y += dt * 1.8; dalam.rotation.y -= dt * 2.6; g.scale.setScalar(ease(0, 0.18, pr) * 0.9 + 0.1); pudarFx(g, muncul(pr)); });
  }
  // pilar cahaya
  function pilar(x, z, r, tinggi, wr, umur) {
    var g = new THREE.Group();
    [[0.65, 0.22], [0.36, 0.45], [0.13, 0.85]].forEach(function (s, n) { var m = new THREE.Mesh(new THREE.CylinderGeometry(r * s[0], r * s[0] * 1.15, tinggi, 14, 1, true), bahanFx(n === 2 ? 0xffffff : wr, s[1])); m.position.y = tinggi / 2; g.add(m); });
    g.position.set(x, tinggiDi(x, z), z);
    fx(g, umur, function (pr, dt) { var k = ease(0, 0.15, pr); g.scale.set(k * (1 + pr * 0.35), ease(0, 0.1, pr), k * (1 + pr * 0.35)); g.rotation.y += dt * 4; pudarFx(g, muncul(pr)); });
  }
  // kubah energi yang membesar
  function kubah(x, z, r, wr, umur, op) {
    var m = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 10, 0, 6.283, 0, Math.PI / 2), bahanFx(wr, (op || 0.45) * 0.6)); m.position.set(x, tinggiDi(x, z), z);
    fx(m, umur, function (pr) { m.scale.setScalar(0.3 + r * (1 - (1 - pr) * (1 - pr))); pudarFx(m, 1 - pr); });
  }
  // retakan tanah dan batu yang terlempar
  function retakan(x, z, r, wr, umur) {
    var g = new THREE.Group(), batu = [], i, j;
    for (i = 0; i < 7; i++) { var a = i / 7 * 6.283 + rnd(-0.2, 0.2), px = 0, pz = 0; for (j = 0; j < 3; j++) { a += rnd(-0.5, 0.5); var l = r / 3, q = balok(g, wr, 0.16 - j * 0.04, 0.05, l, px + Math.sin(a) * l / 2, 0.1, pz + Math.cos(a) * l / 2, 0.95); q.rotation.y = a; px += Math.sin(a) * l; pz += Math.cos(a) * l; } }
    for (i = 0; i < 10; i++) { var an = rnd(0, 6.283), s = rnd(0.18, 0.5), b = balok(g, 0x6b6258, s, s, s, Math.sin(an), 0.2, Math.cos(an), 1); batu.push({ m: b, vx: Math.sin(an) * rnd(2, 6), vy: rnd(5, 10), vz: Math.cos(an) * rnd(2, 6) }); }
    g.position.set(x, tinggiDi(x, z), z);
    fx(g, umur, function (pr, dt) { batu.forEach(function (b) { b.vy -= 22 * dt; b.m.position.x += b.vx * dt; b.m.position.z += b.vz * dt; b.m.position.y = Math.max(0.15, b.m.position.y + b.vy * dt); if (b.m.position.y <= 0.16) b.vx = b.vz = 0; else b.m.rotation.x += dt * 7; }); pudarFx(g, Math.min(1, (1 - pr) / 0.35)); });
  }
  // butiran berputar naik mengelilingi pemain (mengumpulkan tenaga)
  function aura(wr, r, umur, naik) {
    var g = new THREE.Group(), l = [], i;
    for (i = 0; i < 20; i++) l.push({ m: balok(g, i % 4 ? wr : 0xffffff, 0.12, naik ? 0.45 : 0.12, 0.12, 0, 0, 0, 0.95), a: i / 20 * 6.283 * 3, y: i / 20 });
    g.position.set(P.x, tinggiDi(P.x, P.z) + P.y, P.z);
    fx(g, umur, function (pr, dt, t) { g.position.set(P.x, tinggiDi(P.x, P.z) + P.y, P.z); l.forEach(function (q) { var h = (q.y + t * 1.1) % 1, rr = r * (1.1 - h * 0.6), a = q.a + t * 5; q.m.position.set(Math.cos(a) * rr, h * 3.6, Math.sin(a) * rr); }); pudarFx(g, muncul(pr)); });
  }
  // pedang raksasa jatuh dari langit
  function pedangLangit(x, z, wr) {
    var g = new THREE.Group(), y0 = tinggiDi(x, z);
    balok(g, wr, 0.9, 6, 0.22, 0, 3.6, 0, 0.9); balok(g, 0xfff3b0, 0.35, 6, 0.26, 0, 3.6, 0, 0.95); balok(g, wr, 0.55, 0.55, 0.2, 0, 0.5, 0, 0.9).rotation.z = Math.PI / 4; balok(g, 0xffd166, 2.6, 0.4, 0.45, 0, 6.8, 0, 1); balok(g, 0x7a2a12, 0.32, 1.4, 0.32, 0, 7.7, 0, 1); balok(g, 0xffd166, 0.5, 0.5, 0.5, 0, 8.6, 0, 1);
    g.position.set(x, y0 + 14, z); g.rotation.y = P.hadap;
    fx(g, 1.0, function (pr) { g.position.y = y0 + 14 * (1 - ease(0, 0.18, pr)) - 0.5; pudarFx(g, Math.min(1, (1 - pr) / 0.4)); });
  }
  // naga api yang meluncur ke depan
  function nagaApi(x, z, fxx, fzz, jarakT) {
    var g = new THREE.Group(), ruasN = [], i, kepala = new THREE.Group();
    balok(kepala, 0xff7a1a, 1.3, 1.0, 1.5, 0, 0, 0, 0.95); balok(kepala, 0xffd166, 0.9, 0.35, 1.0, 0, -0.55, 0.5, 0.95); balok(kepala, 0xff4a10, 1.0, 0.4, 0.8, 0, 0.1, 1.05, 0.95);
    [-1, 1].forEach(function (s) { balok(kepala, 0xfff3b0, 0.22, 0.22, 0.1, s * 0.4, 0.3, 0.78, 1); var t = balok(kepala, 0xffe066, 0.18, 0.18, 1.2, s * 0.45, 0.75, -0.5, 1); t.rotation.x = 0.5; balok(kepala, 0xffd166, 0.08, 0.08, 1.1, s * 0.85, -0.1, 0.5, 0.9).rotation.y = s * 0.7; });
    g.add(kepala);
    for (i = 0; i < 16; i++) { var s2 = 1.05 - i * 0.05, q = new THREE.Group(); balok(q, i % 2 ? 0xff5a12 : 0xff9a2a, s2, s2, s2, 0, 0, 0, 0.9); balok(q, 0xffe066, 0.16, s2 * 0.6, 0.3, 0, s2 * 0.7, 0, 0.9); g.add(q); ruasN.push(q); }
    var y0 = tinggiDi(x, z) + 1.5, sudut = Math.atan2(fxx, fzz);
    function letak(obj, d, f) { var sisi = Math.sin(d * 0.9 - f) * 0.9 * Math.min(1, d / 3); obj.position.set(x + fxx * d - fzz * sisi, y0 + Math.cos(d * 0.7 - f) * 0.45, z + fzz * d + fxx * sisi); obj.rotation.y = sudut; }
    fx(g, 1.05, function (pr, dt, t) { var d = 1 + jarakT * ease(0, 0.62, pr); letak(kepala, d, t * 14); ruasN.forEach(function (q, n) { var dd = d - (n + 1) * 0.75; q.visible = dd > 0.3; letak(q, Math.max(0.3, dd), t * 14); }); if (Math.random() < 0.6) partikel(kepala.position.x, 1.2, kepala.position.z, 2, 0xff8a1f); pudarFx(g, Math.min(1, (1 - pr) / 0.3)); });
  }
  // puting beliung mengelilingi pemain
  function beliung(umur, wr) {
    var g = new THREE.Group(), l = [], i;
    for (i = 0; i < 7; i++) { var c = new THREE.Mesh(new THREE.TorusGeometry(1.4 + i * 0.45, 0.07 + i * 0.012, 5, 28, Math.PI * 1.5), bahanFx(i % 2 ? wr : 0xffffff, 0.75)); c.rotation.x = Math.PI / 2; c.position.y = 0.25 + i * 0.45; g.add(c); l.push(c); }
    g.position.set(P.x, tinggiDi(P.x, P.z), P.z);
    fx(g, umur, function (pr, dt) { g.position.set(P.x, tinggiDi(P.x, P.z), P.z); l.forEach(function (c, n) { c.rotation.z += dt * (14 - n); }); g.scale.setScalar(0.5 + 0.6 * ease(0, 0.3, pr)); pudarFx(g, muncul(pr)); });
  }
  // sayap cahaya di punggung pemain
  function sayapCahaya(umur) {
    var g = new THREE.Group(), sisi = [], s, i;
    for (s = -1; s <= 1; s += 2) { var w = new THREE.Group(); for (i = 0; i < 6; i++) { var b = balok(w, i % 2 ? 0xfff3b0 : 0xffffff, 2.6 - i * 0.25, 0.3, 0.06, s * (1.5 - i * 0.08), 1.1 - i * 0.36, -0.5, 0.85); b.rotation.z = s * (0.55 - i * 0.17); } g.add(w); sisi.push(w); }
    fx(g, umur, function (pr, dt, t) { g.position.set(P.x, tinggiDi(P.x, P.z) + 1.3 + P.m.badan.position.y, P.z); g.rotation.y = P.hadap + Math.PI; sisi.forEach(function (w, n) { w.rotation.y = (n ? -1 : 1) * Math.sin(t * 6) * 0.3; }); g.scale.setScalar(0.4 + 0.8 * ease(0, 0.3, pr)); pudarFx(g, muncul(pr)); });
  }
  // bola-bola yang mengitari satu titik lalu tersedot ke tengah
  function orbit(x, z, r, wr, umur) {
    var g = new THREE.Group(), l = [], i;
    for (i = 0; i < 12; i++) { var m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), bahanFx(i % 2 ? wr : 0xffffff, 0.95)); g.add(m); l.push(m); }
    g.position.set(x, tinggiDi(x, z) + 1.6, z);
    fx(g, umur, function (pr, dt, t) { var rr = r * (1 - ease(0.45, 1, pr)) + 0.3; l.forEach(function (m, n) { var a = n / 12 * 6.283 + t * (3 + pr * 9); m.position.set(Math.cos(a) * rr, Math.sin(a * 2 + n) * rr * 0.25, Math.sin(a) * rr); }); pudarFx(g, Math.min(1, pr / 0.15)); });
  }
  // cakar raksasa: tiga goresan melengkung
  function cakar(x, z, wr, arah) {
    [-0.7, 0, 0.7].forEach(function (g) { busurKilat(2.6, wr, 1.5 + g, arah + g * 0.25, x, z, 0.55); });
  }
  function kilatLayar(wr, kuat, lama) {
    var d = document.createElement('div'); d.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:3;background:radial-gradient(ellipse at center,transparent 25%,' + wr + ' 100%);opacity:0;transition:opacity .12s';
    lapisan.appendChild(d); setTimeout(function () { d.style.opacity = kuat * 0.55; }, 20); setTimeout(function () { d.style.transition = 'opacity .4s'; d.style.opacity = 0; }, lama); setTimeout(function () { d.remove(); }, lama + 450);
  }
  function judulUlti(ikon, nama, wr) {
    var d = document.createElement('div'); d.textContent = ikon + ' ' + nama.toUpperCase();
    d.style.cssText = 'position:absolute;left:0;right:0;top:22%;text-align:center;pointer-events:none;z-index:4;font-weight:900;font-style:italic;font-size:30px;letter-spacing:6px;color:#fff;text-shadow:0 0 14px ' + wr + ',0 0 30px ' + wr + ',0 3px 0 #000;transform:scale(1.8);opacity:0;transition:transform .18s ease-out,opacity .18s';
    lapisan.appendChild(d); setTimeout(function () { d.style.opacity = 1; d.style.transform = 'scale(1)'; }, 20); setTimeout(function () { d.style.transition = 'opacity .35s,transform .35s'; d.style.opacity = 0; d.style.transform = 'translateX(40px)'; }, 1000); setTimeout(function () { d.remove(); }, 1400);
  }
  // ----- suara: tiap skill punya bunyinya sendiri, dibuat langsung (tanpa file) -----
  function deret(t, jenis, nadaL, jeda, lama, keras) { nadaL.forEach(function (f, i) { nada(t + i * jeda, jenis, f, f * 0.995, lama, keras); }); }
  function dentum(t, keras) { nada(t, 'sine', 120, 30, 0.9, keras); nada(t, 'triangle', 70, 30, 0.7, keras * 0.6); desis(t, 'lowpass', 2200, 60, 0.8, keras * 0.9); }
  function geledek(t) { desis(t, 'highpass', 7000, 900, 0.14, 0.35); desis(t + 0.05, 'lowpass', 1400, 60, 0.7, 0.3); nada(t, 'sawtooth', 1800, 50, 0.22, 0.09); }
  function tebas(t, f) { desis(t, 'bandpass', f, f / 4, 0.16, 0.28); nada(t, 'triangle', f / 2.2, f / 6, 0.11, 0.05); }
  function kumpul(t, lama) { nada(t, 'sawtooth', 70, 520, lama, 0.07); nada(t, 'sine', 180, 1400, lama, 0.1); desis(t, 'bandpass', 300, 5000, lama, 0.12); }
  var SUARA_SKILL = {
    pedang: [function (t) { tebas(t + 0.25, 3600); nada(t + 0.28, 'square', 1900, 700, 0.12, 0.04); },
      function (t) { [0.18, 0.46].forEach(function (d) { desis(t + d, 'bandpass', 500, 3200, 0.25, 0.26); tebas(t + d + 0.05, 2600); }); },
      function (t) { kumpul(t, 0.5); dentum(t + 0.54, 0.34); desis(t + 0.54, 'lowpass', 3500, 200, 1.1, 0.32); deret(t + 0.6, 'sawtooth', [220, 277, 330], 0.08, 0.5, 0.05); }],
    busur: [function (t) { nada(t + 0.38, 'triangle', 620, 180, 0.16, 0.16); for (var i = 0; i < 16; i++) { desis(t + 0.55 + i * 0.055, 'bandpass', 5200 - (i % 4) * 500, 1400, 0.09, 0.1); } },
      function (t) { nada(t + 0.15, 'sawtooth', 90, 200, 0.35, 0.05); nada(t + 0.5, 'triangle', 700, 120, 0.2, 0.18); desis(t + 0.5, 'lowpass', 3000, 300, 0.6, 0.28); },
      function (t) { kumpul(t, 0.15); [0.15, 0.33, 0.51, 0.69, 0.87].forEach(function (d, i) { nada(t + d, 'triangle', 500 + i * 110, 160 + i * 30, 0.13, 0.16); desis(t + d, 'bandpass', 2500, 6000, 0.14, 0.14); }); dentum(t + 0.95, 0.24); deret(t + 0.9, 'sine', [1047, 1319, 1568], 0.05, 0.4, 0.08); }],
    palu: [function (t) { nada(t + 0.15, 'square', 660, 650, 0.35, 0.05); deret(t + 0.15, 'triangle', [990, 1480], 0.03, 0.6, 0.1); desis(t + 0.15, 'highpass', 3000, 1800, 0.1, 0.18); },
      function (t) { desis(t + 0.2, 'bandpass', 300, 1500, 0.3, 0.2); dentum(t + 0.5, 0.36); },
      function (t) { nada(t + 0.2, 'sine', 160, 620, 0.45, 0.1); desis(t + 0.65, 'bandpass', 2800, 300, 0.3, 0.25); dentum(t + 0.96, 0.4); desis(t + 1.05, 'lowpass', 600, 80, 0.6, 0.2); },
      function (t) { for (var i = 0; i < 6; i++) { desis(t + 0.26 + i * 0.215, 'bandpass', 350, 2200 + i * 200, 0.2, 0.24); nada(t + 0.3 + i * 0.215, 'square', 330, 300, 0.1, 0.03); } dentum(t + 1.6, 0.4); }],
    tombak: [function (t) { [0.15, 0.33, 0.51, 0.69].forEach(function (d, i) { desis(t + d, 'highpass', 1200, 5200, 0.1, 0.17); nada(t + d, 'square', 380 + i * 40, 130, 0.07, 0.05); }); },
      function (t) { desis(t + 0.2, 'bandpass', 600, 1800, 0.25, 0.14); desis(t + 0.45, 'highpass', 800, 6000, 0.45, 0.22); nada(t + 0.45, 'sine', 900, 250, 0.4, 0.12); },
      function (t) { kumpul(t, 0.45); geledek(t + 0.5); geledek(t + 0.68); geledek(t + 0.86); dentum(t + 0.52, 0.32); }],
    tongkat: [function (t) { nada(t + 0.1, 'sine', 300, 900, 0.3, 0.1); desis(t + 0.4, 'lowpass', 3200, 200, 0.9, 0.34); nada(t + 0.4, 'sawtooth', 130, 45, 0.6, 0.09); },
      function (t) { deret(t + 0.4, 'sine', [1760, 2349, 2093, 2794, 3136], 0.05, 0.35, 0.07); desis(t + 0.4, 'highpass', 5000, 9000, 0.6, 0.13); nada(t + 0.4, 'triangle', 600, 1500, 0.3, 0.06); },
      function (t) { nada(t + 0.1, 'sawtooth', 500, 1800, 0.35, 0.04); [0.45, 0.57, 0.69, 0.81].forEach(function (d) { geledek(t + d); }); },
      function (t) { kumpul(t, 0.4); nada(t + 0.4, 'sawtooth', 55, 52, 1.35, 0.14); nada(t + 0.4, 'sine', 233, 60, 1.3, 0.12); [0.6, 0.9, 1.2, 1.5].forEach(function (d, i) { desis(t + d, 'bandpass', 200, 1200 + i * 400, 0.3, 0.2); }); dentum(t + 1.7, 0.45); deret(t + 1.72, 'square', [110, 117, 185], 0.02, 0.8, 0.05); }],
    buku: [function (t) { for (var i = 0; i < 5; i++) desis(t + 0.05 + i * 0.06, 'highpass', 2500, 4500, 0.06, 0.12); deret(t + 0.3, 'sine', [784, 988, 1175], 0.07, 0.3, 0.1); },
      function (t) { deret(t + 0.3, 'sine', [523, 659, 784, 1047], 0.04, 1.4, 0.07); deret(t + 1.2, 'triangle', [1568, 2093], 0.5, 0.6, 0.04); },
      function (t) { kumpul(t, 0.45); deret(t + 0.5, 'sine', [523, 659, 784, 1047, 1319, 1568, 2093], 0.09, 1.2, 0.09); deret(t + 0.5, 'triangle', [262, 330, 392], 0, 1.8, 0.08); dentum(t + 0.5, 0.2); }],
    belati: [function (t) { desis(t + 0.08, 'bandpass', 600, 4000, 0.16, 0.2); tebas(t + 0.3, 5200); tebas(t + 0.46, 6000); },
      function (t) { desis(t + 0.05, 'bandpass', 2000, 500, 0.2, 0.18); for (var i = 0; i < 6; i++) desis(t + 0.35 + i * 0.025, 'bandpass', 6000, 2000, 0.08, 0.14); nada(t + 0.35, 'sawtooth', 900, 200, 0.2, 0.05); },
      function (t) { nada(t, 'sine', 90, 40, 0.5, 0.2); nada(t + 0.05, 'sawtooth', 1200, 80, 0.3, 0.05); desis(t + 0.25, 'bandpass', 300, 6000, 0.3, 0.2); tebas(t + 0.6, 7000); tebas(t + 0.66, 4500); dentum(t + 0.62, 0.34); nada(t + 0.7, 'square', 2400, 2350, 0.5, 0.04); }],
    staf: [function (t) { nada(t + 0.05, 'sawtooth', 300, 520, 0.2, 0.08); nada(t + 0.22, 'sawtooth', 480, 120, 0.3, 0.1); desis(t + 0.35, 'lowpass', 1500, 300, 0.15, 0.24); },
      function (t) { desis(t + 0.5, 'lowpass', 700, 150, 0.9, 0.3); for (var i = 0; i < 8; i++) nada(t + 0.5 + i * 0.045, 'square', 120 + i * 18, 70, 0.06, 0.05); },
      function (t) { nada(t + 0.3, 'sawtooth', 110, 210, 0.4, 0.14); nada(t + 0.66, 'sawtooth', 220, 70, 1.0, 0.15); nada(t + 0.3, 'square', 73, 60, 1.4, 0.05); desis(t + 0.3, 'bandpass', 900, 250, 1.3, 0.2); dentum(t + 0.3, 0.22); }],
    tinju: [function (t) { [0.15, 0.3, 0.45].forEach(function (d, i) { desis(t + d, 'lowpass', 2200, 200, 0.09, 0.3); nada(t + d, 'sine', 180 - i * 25, 55, 0.11, 0.2); }); },
      function (t) { desis(t + 0.25, 'bandpass', 400, 3000, 0.3, 0.22); dentum(t + 0.55, 0.34); },
      function (t) { kumpul(t, 0.58); dentum(t + 0.6, 0.4); nada(t + 0.6, 'sawtooth', 260, 90, 0.9, 0.12); nada(t + 0.62, 'sawtooth', 273, 95, 0.9, 0.1); desis(t + 0.6, 'lowpass', 3000, 200, 1.2, 0.32); }]
  };
  function suaraSkill(k, i) { if (!sfxNyala || !siapAc()) return; try { SUARA_SKILL[k][i](ac.currentTime + 0.01); } catch (e) { } }
  // ----- efek tambahan tiap skill; ulti (skill terakhir) mendapat judul, kilat layar, dan lingkaran sihir -----
  var WARNA_SKILL = { pedang: [0xbfefff, 0x93c5fd, 0xff6a14], busur: [0x60a5fa, 0xff6a14, 0x7dd3fc], palu: [0x60a5fa, 0xd6b98c, 0xc9a06a, 0xcbd5e1], tombak: [0xe0f2fe, 0xbae6fd, 0x38bdf8], tongkat: [0xff7a1a, 0x88eeff, 0xffee33, 0xaa33ff], buku: [0xffe066, 0xfff3b0, 0xfff8dd], belati: [0xb26bff, 0xb26bff, 0x9b4dff], staf: [0x88cc44, 0x6b4423, 0x66ff66], tinju: [0xff8822, 0xffd166, 0xff5a12] };
  function efekSkill(k, i, c) {
    var wr = WARNA_SKILL[k][i], ulti = i === SKILL[k].length - 1, x = c.x, z = c.z, fxx = c.fx, fzz = c.fz, arah = Math.atan2(fxx, fzz);
    function nanti(t, fn) { tunda(t, function () { if (!P.mati) fn(); }); }
    function depan(an) { return { x: x + fxx * an, z: z + fzz * an }; }
    var tg = c.tg || depan(8), css = '#' + ('000000' + wr.toString(16)).slice(-6), d = GERAK[k][i].d;
    lingkaran(x, z, ulti ? 4.2 : 1.7, wr, ulti ? d + 0.2 : 0.6, ulti);
    if (ulti) { judulUlti(SKILL[k][i][0], SKILL[k][i][1], css); kilatLayar(k === 'belati' || k === 'tongkat' ? '#1a0630' : css, 0.75, 350); aura(wr, 1.6, Math.min(1.1, d), true); guncang(0.08, 0.4); }
    if (k === 'pedang') {
      if (i === 0) nanti(0.3, function () { var p = depan(2); busurKilat(3, 0x93c5fd, 1.1, arah, x, z, 0.3); partikel(p.x, 1.3, p.z, 10, wr); guncang(0.1, 0.2); });
      else if (i === 1) nanti(0.18, function () { beliung(0.6, wr); });
      else nanti(0.54, function () { var p = depan(6); pedangLangit(p.x, p.z, 0xff6a14); retakan(p.x, p.z, 5, 0xffb347, 1.2); kubah(p.x, p.z, 5.5, 0xff7a1a, 0.6); [2.5, 5, 7.5, 10].forEach(function (an, n) { nanti(n * 0.07, function () { var q = depan(an); pilar(q.x, q.z, 0.8, 5 + n, 0xff5a12, 0.6); partikel(q.x, 1, q.z, 10, 0xffcc33); }); }); guncang(0.5, 0.6); kilatLayar('#ff6a14', 0.7, 120); });
    } else if (k === 'busur') {
      if (i === 0) nanti(0.55, function () { lingkaran(tg.x, tg.z, 5, wr, 1.1); [0, 0.25, 0.5, 0.75].forEach(function (t) { nanti(t, function () { partikel(tg.x + rnd(-3, 3), 0.4, tg.z + rnd(-3, 3), 8, 0xbfdbfe); guncang(0.07, 0.15); }); }); });
      else if (i === 1) nanti(0.5, function () { var p = depan(2); pilar(p.x, p.z, 0.5, 3, 0xff5a12, 0.35); kubah(p.x, p.z, 2, 0xffa84a, 0.3); guncang(0.14, 0.2); });
      else { [0.15, 0.33, 0.51, 0.69, 0.87].forEach(function (t, n) { nanti(t, function () { var p = depan(1.6); busurKilat(0.8 + n * 0.2, n % 2 ? 0xffffff : wr, 1.5, arah, p.x, p.z, 0.3); guncang(0.08, 0.12); }); });
        nanti(0.95, function () { ruas(new THREE.Vector3(x, tinggiDi(x, z) + 1.5, z), new THREE.Vector3(x + fxx * 20, tinggiDi(x, z) + 1.5, z + fzz * 20), 1.1, 0x38bdf8, 0.45); ruas(new THREE.Vector3(x, tinggiDi(x, z) + 1.5, z), new THREE.Vector3(x + fxx * 20, tinggiDi(x, z) + 1.5, z + fzz * 20), 0.45, 0xffffff, 0.45); for (var n = 3; n <= 18; n += 3) { var q = depan(n); gelombang(q.x, q.z, 2, wr); partikel(q.x, 1.4, q.z, 6, 0xbae6fd); } guncang(0.3, 0.35); }); }
    } else if (k === 'palu') {
      if (i === 0) nanti(0.15, function () { kubah(x, z, 2.6, wr, 3, 0.4); });
      else if (i === 1) nanti(0.5, function () { var p = depan(1); retakan(p.x, p.z, 4.5, 0x3b2f2a, 1.2); guncang(0.35, 0.35); });
      else if (i === 2) nanti(0.96, function () { var p = depan(1.1); retakan(P.x + fxx, P.z + fzz, 6.5, 0xffb347, 1.4); kubah(p.x, p.z, 6, 0xd6b98c, 0.55); guncang(0.55, 0.5); });
      else { nanti(0.2, function () { beliung(1.45, 0xcbd5e1); }); nanti(1.6, function () { retakan(P.x, P.z, 7, 0xffd166, 1.4); kubah(P.x, P.z, 8, 0xffffff, 0.6); pilar(P.x, P.z, 1.4, 9, 0xcbd5e1, 0.6); guncang(0.6, 0.6); kilatLayar('#ffffff', 0.6, 100); }); }
    } else if (k === 'tombak') {
      if (i === 0) [0.15, 0.33, 0.51, 0.69].forEach(function (t, n) { nanti(t, function () { var p = depan(4.5); kubah(p.x, p.z, 1, wr, 0.2); busurKilat(0.6, 0xffffff, 1.4 + (n % 2 ? 0.4 : -0.3), arah, p.x, p.z, 0.2); guncang(0.06, 0.1); }); });
      else if (i === 1) nanti(0.45, function () { for (var n = 1; n <= 5; n++) (function (n) { nanti(n * 0.06, function () { var p = depan(n * 3); busurKilat(1.1, wr, 1.4, arah, p.x, p.z, 0.25); }); })(n); guncang(0.2, 0.25); });
      else nanti(0.5, function () { [2, 5, 8, 11].forEach(function (an, n) { nanti(n * 0.11, function () { var q = depan(an), s = n % 2 ? 1.5 : -1.5, sx = q.x - fzz * s, sz = q.z + fxx * s, y0 = tinggiDi(sx, sz); sambar(new THREE.Vector3(sx + rnd(-2, 2), y0 + 18, sz + rnd(-2, 2)), new THREE.Vector3(sx, y0 + 0.2, sz), 0x38bdf8); pilar(sx, sz, 0.6, 8, 0x38bdf8, 0.4); retakan(sx, sz, 2.5, 0x7dd3fc, 0.8); guncang(0.35, 0.25); }); }); kilatLayar('#bae6fd', 0.8, 90); });
    } else if (k === 'tongkat') {
      if (i === 0) nanti(0.4, function () { var p = depan(4); pilar(p.x, p.z, 1.8, 7, 0xff5511, 0.8); retakan(p.x, p.z, 4, 0xffaa00, 1.1); guncang(0.25, 0.3); });
      else if (i === 1) nanti(0.4, function () { kubah(tg.x, tg.z, 4.5, 0xaaeeff, 0.8); lingkaran(tg.x, tg.z, 4.2, 0xbbeeff, 1.6); guncang(0.18, 0.25); });
      else if (i === 2) nanti(0.45, function () { kilatLayar('#fff7a0', 0.7, 80); guncang(0.3, 0.5); });
      else { var v = depan(5); nanti(0.3, function () { orbit(v.x, v.z, 8, 0xbb44ff, 1.45); lingkaran(v.x, v.z, 8, 0xaa33ff, 1.5); }); [0.6, 0.9, 1.2, 1.5].forEach(function (t) { nanti(t, function () { kubah(v.x, v.z, 4, 0x3b0a66, 0.3); guncang(0.14, 0.2); }); }); nanti(1.7, function () { kubah(v.x, v.z, 10, 0xff66dd, 0.7, 0.6); kubah(v.x, v.z, 6, 0xffffff, 0.35, 0.7); pilar(v.x, v.z, 2.2, 16, 0xaa33ff, 0.8); retakan(v.x, v.z, 8, 0xff66dd, 1.4); guncang(0.7, 0.7); kilatLayar('#ff66dd', 0.85, 130); }); }
    } else if (k === 'buku') {
      if (i === 0) nanti(0.35, function () { aura(0xfff3b0, 1.1, 0.8, false); });
      else if (i === 1) nanti(0.4, function () { kubah(x, z, 6, 0xffe066, 1.0, 0.35); pilar(x, z, 0.5, 6, 0xffe066, 5); });
      else nanti(0.5, function () { pilar(P.x, P.z, 2, 18, 0xffe066, 1.3); sayapCahaya(1.6); kubah(P.x, P.z, 10, 0xfff3b0, 0.9, 0.45); lingkaran(P.x, P.z, 9, 0xffffff, 1.2); guncang(0.3, 0.5); kilatLayar('#fff3b0', 0.85, 160); });
    } else if (k === 'belati') {
      if (i === 0) nanti(0.1, function () { pilar(x, z, 0.6, 3, 0x3b1466, 0.35); });
      else if (i === 1) nanti(0.35, function () { var p = depan(1); busurKilat(2, wr, 1.5, arah, p.x, p.z, 0.3); guncang(0.12, 0.18); });
      else { nanti(0.06, function () { P.m.akar.visible = false; pilar(x, z, 0.9, 4, 0x1a0630, 0.45); }); tunda(0.25, function () { P.m.akar.visible = true; });
        nanti(0.6, function () { var t = c.sasaran(); if (!t) return; var an = Math.atan2(t.x - P.x, t.z - P.z); cakar(t.x, t.z, 0x9b4dff, an + 1.57); lingkaran(t.x, t.z, 3.2, 0x9b4dff, 0.8); pilar(t.x, t.z, 0.9, 10, 0x7a1fd1, 0.5); retakan(t.x, t.z, 3.5, 0xcc88ff, 1); guncang(0.55, 0.4); kilatLayar('#ff2255', 0.6, 100); }); }
    } else if (k === 'staf') {
      if (i === 0) nanti(0.35, function () { var t = c.tg || depan(4); cakar(t.x, t.z, 0x88cc44, arah); guncang(0.12, 0.18); });
      else if (i === 1) nanti(0.5, function () { [2.5, 5.5, 8.5].forEach(function (an, n) { nanti(n * 0.08, function () { var q = depan(an); lingkaran(q.x, q.z, 2, 0x4aa03c, 0.9); }); }); guncang(0.22, 0.4); });
      else nanti(0.3, function () { pilar(P.x, P.z, 1.6, 9, 0x66ff66, 0.9); kubah(P.x, P.z, 8, 0x66ff66, 0.8, 0.4); [0, 0.18, 0.36].forEach(function (t, n) { nanti(t, function () { gelombang(P.x, P.z, 6 + n * 2.5, n % 2 ? 0xffd166 : 0x66ff66); cakar(P.x + fxx * 2, P.z + fzz * 2, 0x66ff66, arah + (n - 1) * 1.2); }); }); aura(0x88ff66, 2, 2.5, false); guncang(0.45, 0.8); });
    } else if (k === 'tinju') {
      if (i === 0) [0.15, 0.3, 0.45].forEach(function (t, n) { nanti(t, function () { var p = depan(2.4); kubah(p.x, p.z, 0.9 + n * 0.4, wr, 0.22); guncang(0.1, 0.12); }); });
      else if (i === 1) nanti(0.55, function () { var p = depan(2.2); retakan(p.x, p.z, 4, 0xffd166, 1); pilar(p.x, p.z, 0.8, 4, 0xffd166, 0.4); guncang(0.35, 0.35); });
      else nanti(0.6, function () { nagaApi(x, z, fxx, fzz, 15); var p = depan(15); nanti(0.55, function () { pilar(p.x, p.z, 2, 10, 0xff5a12, 0.8); kubah(p.x, p.z, 6, 0xff7a1a, 0.6); retakan(p.x, p.z, 5, 0xffb347, 1.2); guncang(0.5, 0.45); if (sfxNyala && siapAc()) dentum(ac.currentTime, 0.35); }); guncang(0.4, 0.5); kilatLayar('#ff7a1a', 0.75, 120); });
    }
  }
  // tameng palu: tahan tombol untuk menangkis; bar tameng terpisah, habis = tameng pecah sebentar
  function tahanMulai() { if (senjataAktif !== 'palu' || status !== 'MAIN' || P.mati || P.tmPatah > 0 || P.tm < 8) return; P.tahan = true; P.tahanT = 0; sfx('tameng'); }
  function tahanLepas() { P.tahan = false; }
  function hindar() {
    if (P.hindarCd > 0 || status !== 'MAIN' || P.beku > 0) return; var gratis_ = senjataAktif === 'tombak' || senjataAktif === 'busur' || senjataAktif === 'belati'; if (!gratis_) { if (P.sta < STA_HINDAR) { P.staKosong = 0.45; return; } P.sta -= STA_HINDAR; P.staT = 0.7; } P.hindarT = 0.28; P.kebal = 0.45; P.hindarCd = 0.9; sfx('hindar');
    var dx = masuk.x, dz = masuk.y, n = Math.hypot(dx, dz);
    if (n > 0.1) { var fx = -Math.sin(kamera.yaw), fz = -Math.cos(kamera.yaw), rx = Math.cos(kamera.yaw), rz = -Math.sin(kamera.yaw); P.dashX = fx * dz / n + rx * dx / n; P.dashZ = fz * dz / n + rz * dx / n; }
    else { P.dashX = -Math.sin(P.hadap); P.dashZ = -Math.cos(P.hadap); }
  }
  function lompat() { if (P.tanah && status === 'MAIN' && !(P.beku > 0)) { if (P.sta < STA_LOMPAT) { P.staKosong = 0.45; return; } P.sta -= STA_LOMPAT; P.staT = 0.7; P.vy = 9.5; P.tanah = false; sfx('lompat'); } }
  function terdekatBicara() {
    var terbaik = null, bd = 4.5, kandidat = [npcObj, pintuGuild], i, d;
    if (dg) dg.objs.forEach(function (o) { kandidat.push(o); }); else for (var kc in chunks) if (chunks[kc].userData.gerbang) kandidat.push(chunks[kc].userData.gerbang);
    if (!dg) for (i = 0; i < warga.length; i++) if (warga[i].dialog || warga[i].aksi) kandidat.push(warga[i]);
    if (!dg) kandidat = kandidat.concat(objekPapan());
    if (!dg && P.kuburan) kandidat.push({ x: P.kuburan.x, z: P.kuburan.z, nama: 'Kuburanmu', aksi: 'kuburan' });
    for (i = 0; i < kandidat.length; i++) { if (!kandidat[i]) continue; d = jarak(P.x, P.z, kandidat[i].x, kandidat[i].z); if (d < bd) { bd = d; terbaik = kandidat[i]; } }
    return terbaik;
  }
  function bicara() {
    if (status !== 'MAIN') return; var o = terdekatBicara(); if (!o) return;
    sfx('klik'); var teks, nama = o.nama;
    if (o.aksi === 'misiObj') { aksiPapan(o); return; }
    if (o.aksi === 'toko') { bukaToko(o.nama); return; }
    if (o.aksi === 'dungeon') { masukDungeon(o); return; }
    if (o.aksi === 'guild-masuk') { masukGuild(); return; }
    if (o.aksi === 'papanMisi') { bukaMisi('papan'); return; }
    if (o.aksi === 'setor') { bukaMisi('setor'); return; }
    if (o.aksi === 'misiDesa') { var qm = pemukimanMuat(o.x, o.z, 3); if (qm) { bukaMisi('desa', qm); return; } }
    if (o.aksi === 'inap') { inap(); return; }
    if (o.aksi === 'kuburan') { ambilKuburan(); return; }
    if (o.aksi === 'keluarDg') { keluarDungeon(false); return; }
    if (o === npcObj) {
      if (bosKalah) teks = npcObj.selesai;
      else { teks = npcObj.dialog[Math.min(npcBicara, npcObj.dialog.length - 1)]; npcBicara++; if (npcBicara >= npcObj.dialog.length) { if (!misiMulai) { misiMulai = true; P.hp = P.hpMax; P.en = P.enMax; } npcBicara = npcObj.dialog.length - 1; } }
    } else if (o.aksi === 'heal') {
      if (healCd > 0) teks = 'Istirahatlah sebentar, aku perlu berdoa lagi (' + Math.ceil(healCd) + ' detik).';
      else { healCd = 20; P.hp = P.hpMax; P.en = P.enMax; partikel(P.x, 1.5, P.z, 20, 0x9dff9d); gelombang(P.x, P.z, 4, 0x9dff9d); sfx('naik'); teks = 'Semoga cahaya melindungimu. Nyawa dan energimu pulih sepenuhnya!'; }
    } else if (o.mode) teks = o.mode === 'lawan' || o.mode === 'siaga' ? 'Mundur, petualang! Ada monster!' : 'Jangan sekarang!! Ada monster!';
    else { teks = o.dialog[o.di % o.dialog.length]; o.di++; o.diamT = 5; }
    $('dialog-nama').textContent = nama; $('dialog-teks').textContent = teks; tampil('dialog', true); clearTimeout(bicara.t); bicara.t = setTimeout(function () { tampil('dialog', false); }, 4500); perbaruiHud();
  }

  function bonusKrit() { return { busur: 15, tombak: 18, belati: 14, tongkat: 6, tinju: 8 }[senjataAktif] || 0; }
  function dalamTempur() { return P && P.tempurT > 0; }
  function lukai(e, dmg, dorong) {
    if (e.mati) return; e.rekoil = e.t.bos ? 0.14 : 0.24; P.tempurT = 4; var kr = Math.random() * 100 < S.krit + bonusKrit(); if (kr) dmg *= critKali(); if (e.perisai > 0) dmg *= 0.25; dmg = Math.round(dmg * rnd(0.9, 1.1)); if (e.hantu) return hantuKena(e, dmg, dorong, kr); e.hp -= dmg; kilat(e.m, 0xffffff);
    if (S.hisap > 0 && !P.mati) P.hp = Math.min(P.hpMax, P.hp + Math.max(1, Math.round(dmg * S.hisap / 100)));
    var dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz) || 1; var ks = e.t.samar || e.t.ss != null ? 0 : e.t.bos ? 0.25 : 1; e.kx = dx / d * dorong * ks; e.kz = dz / d * dorong * ks; if (e.keadaan !== 'mati' && e.keadaan !== 'bidik' && e.keadaan !== 'terjang') e.keadaan = 'kejar';
    var bs = e.t.ss != null, bx = bs ? P.x - dx / d * 2 : e.x, bz = bs ? P.z - dz / d * 2 : e.z; angkaDamage(bx, bs ? 3.5 : e.m.tinggi + 0.6, bz, '' + dmg + (kr ? '!' : ''), (kr || dmg > P.dmg * 1.3) ? 'kritis' : ''); sfx('kena'); bunyiMonster(e, 'sakit'); partikel(bx, 1.2, bz, 4, e.t.elit ? 0xffd166 : warnaHex(e.t.warna));
    if (e.hp <= 0) matiMusuh(e);
  }
  function matiMusuh(e) {
    catatMisi(e);
    e.mati = 0.001; e.keadaan = 'mati'; e.m.akar.visible = true; catatBuku(e.t.nama); if (tuan()) siarMati(e); if (!e.lair && !e.dg) kill++; skor += e.t.bos ? 50 : e.t.elit ? 15 : 10; sfx('mati'); partikel(e.x, 1, e.z, e.t.bos ? 30 : 14, e.t.bos ? 0xffd166 : warnaHex(e.t.warna));
    var n = e.t.bos ? 8 : (e.t.elit ? 5 : 2); for (var i = 0; i < n; i++) jatuhOrb(e.x + rnd(-1, 1), e.z + rnd(-1, 1), 'xp', e.t.bos ? 30 : (10 + e.t.hp * 0.2) * (e.t.elit ? 1 : 0.5));
    jatuhanMusuh(e); telurDariMusuh(e);
    if (e.sarang && e.samarDunia == null && e.ssNo == null) sarangSelesai(e);
    if (e.bosDunia != null) { bosPulih[e.bosDunia] = waktu + 300; delete bosSisa[e.bosDunia]; delete bosAktif[e.bosDunia]; bosKalah = true; tungguTahap = 1.8; }
    else if (e.ssNo != null) { ssPulih[e.ssNo] = waktu + 900; delete ssSisa[e.ssNo]; delete ssAktif[e.ssNo]; bosKalah = true; tungguTahap = 1.8; for (var s2 = 0; s2 < 40; s2++) jatuhOrb(P.x + rnd(-5, 5), P.z + rnd(-5, 5), 'koin', 60); }
    else if (e.samarDunia != null) { samarPulih[e.samarDunia] = waktu + 300; delete samarSisa[e.samarDunia]; delete samarAktif[e.samarDunia]; bosKalah = true; tungguTahap = 1.8; }
    else if (e.lair) { /* bos goa: tidak memajukan tahap */ }
    else if (e.t.bos) { bosKalah = true; tungguTahap = 1.8; }
    perbaruiHud();
  }
  function sarangSelesai(e) {
    if (e.dg) { if (e.dgAkhir || e.dgMini) dgBosMati(e); return; }
    var sk = e.sarang;
    if (e.lair) {
      sarangPulih[sk.key] = waktu; angkaDamage(e.x, 4.6, e.z, '🏆 ' + e.t.nama + ' ditaklukkan!', 'kritis'); sfx('naik');
      var it = pilihJatuhan(Math.max(0, tahap - 1)); if (it) { jatuhOrb(e.x, e.z - 1.5, 'barang', 0, it.id); }
      for (var i = 0; i < 6; i++) jatuhOrb(e.x + rnd(-2, 2), e.z + rnd(-2, 2), 'koin', Math.round(14 + e.t.hp * 0.05));
    } else if (!musuh.some(function (q) { return q !== e && !q.mati && q.sarang && q.sarang.key === sk.key; })) sarangPulih[sk.key] = waktu;
  }
  // monster harus selalu ada: diisi lagi berkala (juga saat melawan bos), sarang kosong terisi lagi, tahap tidak macet
  var tungguTahap = 0, jedaLahir = 0, jedaSarang = 0;
  function jagaMusuh(dt) {
    if (tungguTahap > 0) { tungguTahap -= dt; if (tungguTahap <= 0) { if (TAHAP_MAKS > 0 && tahap >= TAHAP_MAKS) akhir(true); else tahapBerikut(); } }
    if (dg || tamu()) return;
    jedaLahir -= dt; if (jedaLahir <= 0) {
      jedaLahir = 1.5;
      jagaBosDunia();
      if (musuh.filter(function (q) { return !q.t.bos && !q.sarang && !q.mati; }).length < JUMLAH * jmlPemain()) munculMusuh(false);
    }
    jedaSarang -= dt; if (jedaSarang <= 0) {
      jedaSarang = 5;
      for (var k in chunks) {
        var g = chunks[k], p = k.split(','), si = infoSarang(+p[0], +p[1]);
        if (!si || si.jenis !== 'sarang' || (g.userData.musuh || []).some(function (q) { return musuh.indexOf(q) >= 0; }) || jarak(P.x, P.z, si.x, si.z) < 30) continue;
        g.userData.musuh = []; isiSarang(g, si, biomChunk(+p[0], +p[1]));
      }
    }
  }
  // ---------- bos dunia: tersebar merata di seluruh dunia, satu bos tiap petak besar (petak kota awal tanpa bos) ----------
  var bosAktif = {}, bosPulih = {}, bosSisa = {}, posBos = {}, posBenih = null, urutBos = null, PETAK_BOS = 360;
  function petakBos(v) { return Math.round(v / PETAK_BOS); }
  // nomor petak melingkar dari kota: petak dekat diisi peringkat rendah, makin jauh makin tinggi
  function jenisPetak(u, v) {
    if (!urutBos) urutBos = BOS_BARU.map(function (b, j) { return j; }).filter(function (j) { return !BOS_BARU[j].bukanBos && !BOS_BARU[j].danau; }).sort(function (a, b) { return URUT_R.indexOf(rankDari(BOS_BARU[a].nama, true)) - URUT_R.indexOf(rankDari(BOS_BARU[b].nama, true)) || a - b; });
    var k = Math.max(Math.abs(u), Math.abs(v)), pos = v === -k ? u + k : u === k ? 2 * k + v + k : v === k ? 4 * k + k - u : 6 * k + k - v;
    var no = (2 * k - 1) * (2 * k - 1) - 1 + pos, n = urutBos.length, h = n >> 1;
    return no < n ? no : h + (no - n) % (n - h);
  }
  function tempatBos(kunci) {
    if (posBenih !== dunSeed) { posBos = {}; posBenih = dunSeed; }
    if (kunci in posBos) return posBos[kunci];
    var q = kunci.split(','), u = +q[0], v = +q[1];
    if (!u && !v) return (posBos[kunci] = null);
    var dn = danauPetak(u, v);
    if (dn) return (posBos[kunci] = { x: dn.x, z: dn.z, i: BOS_BARU.map(function (b) { return b.nama; }).indexOf(dn.bos), kunci: kunci });
    var h = hash2(u * 31 + 17 + (dunSeed % 1000), v * 37 + 29), jarakAcak = PETAK_BOS * 0.36, n, x, z;
    var x0 = u * PETAK_BOS + ((h % 1000) / 999 - 0.5) * jarakAcak, z0 = v * PETAK_BOS + (((h >>> 10) % 1000) / 999 - 0.5) * jarakAcak;
    for (n = 0; n < 10; n++) {
      x = Math.round(x0 + (n ? Math.cos(n * 2.4) * n * 9 : 0)); z = Math.round(z0 + (n ? Math.sin(n * 2.4) * n * 9 : 0));
      if (!pemukimanDi(chunkDari(x), chunkDari(z)).some(function (p) { return Math.max(Math.abs(x - p.x), Math.abs(z - p.z)) < p.r + 24; })) break;
    }
    if (dekatPohon(x, z, 30)) { var pn = tempatPohon(), sd = Math.atan2(z - pn.z, x - pn.x); x = Math.round(pn.x + Math.cos(sd) * (R_POHON + 34)); z = Math.round(pn.z + Math.sin(sd) * (R_POHON + 34)); }
    var no = jenisPetak(u, v), i = urutBos[no];
    if (BOS_BARU[i].voxel === 'hidra' && biomDi(x, z) !== 'rawa') i = urutBos[(no + 1) % urutBos.length];   // Hydra hanya di rawa
    return (posBos[kunci] = { x: x, z: z, i: i, kunci: kunci });
  }
  // panggil fn untuk setiap bos yang petaknya berada dalam radius (petak) dari titik x,z
  function bosSekitar(x, z, petak, fn) {
    var cu = petakBos(x), cv = petakBos(z), u, v, q;
    for (u = cu - petak; u <= cu + petak; u++) for (v = cv - petak; v <= cv + petak; v++) { q = tempatBos(u + ',' + v); if (q) fn(q); }
    for (var k in posBos) {   // bos penjelajah yang sudah berjalan keluar dari petaknya tetap ditemukan
      q = posBos[k]; if (!q) continue; var w = k.split(',');
      if ((Math.abs(w[0] - cu) > petak || Math.abs(w[1] - cv) > petak) && Math.max(Math.abs(q.x - x), Math.abs(q.z - z)) <= petak * PETAK_BOS) fn(q);
    }
  }
  function bosSiap(i) { return waktu >= (bosPulih[i] || 0); }
  // ---------- bos tier S ke atas: berkeliling map; yang bersayap terbang ----------
  var RANK_JELAJAH = ['S', 'SS', 'SSS', 'SPESIAL'];
  function bosKeliling(i) { return !BOS_BARU[i].danau && RANK_JELAJAH.indexOf(rankDari(BOS_BARU[i].nama, true)) >= 0; }
  function bisaTerbang(t) {   // hanya monster bersayap
    if (t.model != null) { var d = BOS_BARU[t.model]; return !!d && (/^(es|api|bumi|raja|griffin|phoenix)$/.test(d.voxel || '') || d.nama === 'Wyvern' || d.nama === 'Naga Blok'); }
    if (t.mini != null) return /^(Elit )?(Kelelawar|Gagak|Imp Api)$/.test(t.nama);
    return t.bentuk === 'naga';
  }
  function diLuarTarung(e) { return e.keadaan === 'patroli' || e.keadaan === 'pulang'; }
  function tujuanBaru(p) {   // titik berikutnya: memutari map pada jarak yang kira-kira sama dari kota awal (tingkat kesulitan wilayah tetap)
    var n, x, z, a, r;
    if (p.r0 === undefined) p.r0 = Math.max(200, Math.hypot(p.x, p.z));
    for (n = 0; n < 8; n++) {
      a = Math.atan2(p.z, p.x) + p.arah * (0.15 + Math.random() * 0.35); r = p.r0 + (Math.random() - 0.5) * 90;
      x = Math.cos(a) * r; z = Math.sin(a) * r;
      if (!dalamKota(x, z)) break;
    }
    p.tx = x; p.tz = z; p.batas = waktu + 40;
  }
  function aturTerbang(e, naik, dt) {
    var tuju = naik ? (e.t.bos ? 4 : 2.6) : 0, a = e.alt || 0;
    e.alt = a < tuju ? Math.min(tuju, a + 4 * dt) : Math.max(tuju, a - 6 * dt);
    e.m.akar.children[0].position.y = e.alt;
  }
  function langkahJelajah(p, kec, dt) {
    if (!p.arah) p.arah = Math.random() < 0.5 ? -1 : 1;
    if (p.tx === undefined || waktu > p.batas || jarak(p.x, p.z, p.tx, p.tz) < 4) tujuanBaru(p);
    var dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz) || 1;
    p.x += dx / d * kec * dt; p.z += dz / d * kec * dt; luarKota(p);
  }
  function jelajahJauh(dt) {   // bos yang belum dimuat (pemain jauh) tetap berpindah
    for (var k in posBos) { var p = posBos[k]; if (p && !bosAktif[k] && bosSiap(k) && bosKeliling(p.i)) langkahJelajah(p, BOS_BARU[p.i].kecepatan * 0.7, dt); }
  }
  function jagaBosDunia() {
    var orang = tuan() ? semuaPemain() : [P], i, j, e, p, d;
    for (i = musuh.length - 1; i >= 0; i--) {   // anak buah dari bos yang sudah tidak ada dibereskan setelah pemain menjauh
      e = musuh[i]; if (!e.anakBos || e.mati || musuh.some(function (q) { return q.id === e.anakBos && !q.mati; }) || orang.some(function (o) { return jarak(o.x, o.z, e.x, e.z) < 70; })) continue;
      scene.remove(e.m.akar); e.bar.remove(); musuh.splice(i, 1); if (tuan()) siarMati(e);
    }
    jagaSamar(orang);
    jagaSS(orang);
    var daftar = {}, kunci, q;
    for (j = 0; j < orang.length; j++) bosSekitar(orang[j].x, orang[j].z, 1, function (p_) { daftar[p_.kunci] = 1; });
    for (kunci in bosAktif) daftar[kunci] = 1;
    for (kunci in daftar) {
      q = tempatBos(kunci); if (!q) continue;
      p = q; i = q.i; e = bosAktif[kunci]; d = 1e9;
      if (e && musuh.indexOf(e) < 0) { delete bosAktif[kunci]; e = null; }
      for (j = 0; j < orang.length; j++) d = Math.min(d, jarak(orang[j].x, orang[j].z, e ? e.x : p.x, e ? e.z : p.z));
      if (e) {
        if (e.mati) continue;
        if (d > 130) {   // pemain jauh: bos disimpan (darahnya diingat) supaya HP tidak berat
          bosSisa[kunci] = e.hp / e.hpMax;
          musuh.filter(function (q) { return q === e || q.anakBos === e.id; }).forEach(function (q) { scene.remove(q.m.akar); q.bar.remove(); musuh.splice(musuh.indexOf(q), 1); if (tuan()) siarMati(q); });
          delete bosAktif[kunci];
        } else if (musuh.filter(function (q) { return q.anakBos === e.id && !q.mati; }).length < 4) anakBuah(e);
      } else if (d < 90 && bosSiap(kunci)) {
        var kb = KUAT_B[rankDari(BOS_BARU[i].nama, true)], t = tipeBos(i, kb[0], kb[1]);
        e = lahirkan(t, p.x, p.z, true, false, { sarang: { x: p.x, z: p.z, leash: BOS_BARU[i].danau ? 20 : 34, key: 'bos' + kunci }, lair: true }); e.bosDunia = kunci;
        if (bosSisa[kunci]) e.hp = e.hpMax * bosSisa[kunci];
        if (bosKeliling(i)) e.jelajah = p;
        bosAktif[kunci] = e; for (j = 0; j < 4; j++) anakBuah(e);
        angkaDamage(P.x, 3, P.z, '⚠ Wilayah ' + t.nama + '!', 'kritis'); sfx('skill');
      }
    }
  }
  function bosTerdekat() {
    var best = null, bd = 1e9, i, p, d;
    bosSekitar(P.x, P.z, 2, function (q) { if (!bosSiap(q.kunci)) return; var p = bosAktif[q.kunci] || q, d = jarak(P.x, P.z, p.x, p.z); if (d < bd) { bd = d; best = { nama: '[' + rankDari(BOS_BARU[q.i].nama, true) + '] ' + BOS_BARU[q.i].nama, x: p.x, z: p.z, d: d }; } });
    return best;
  }
  // bos yang sedang dihadapi (untuk bar darah besar di atas layar)
  function bosDihadapi() {
    var best = null, bd = 45, i, e, d;
    for (i = 0; i < musuh.length; i++) { e = musuh[i]; if (e.t.ss != null && !e.mati && jarak(P.x, P.z, e.x, e.z) < 60) return e; }
    for (i = 0; i < musuh.length; i++) { e = musuh[i]; if (!e.t.bos || e.mati || (e.t.samar && e.keadaan === 'patroli')) continue; d = jarak(P.x, P.z, e.x, e.z); if (e.dg && dg) d = Math.min(d, e.keadaan === 'patroli' ? d : 0); if (d < bd) { bd = d; best = e; } }
    return best;
  }
  var barBos = null;
  function gambarBarBos() {
    if (!barBos) {
      var gaya = document.createElement('style'); gaya.textContent = '#bar-bos{position:absolute;left:50%;top:6px;transform:translateX(-50%);width:min(320px,36vw);text-align:center;pointer-events:none;z-index:7;color:#fff;font-weight:800;font-size:13px;text-shadow:0 1px 3px #000}#bar-bos .isi{position:relative;height:14px;margin-top:2px;background:rgba(0,0,0,.65);border:2px solid #ffd166;border-radius:8px;overflow:hidden}#bar-bos .isi div{position:absolute;left:0;top:0;height:100%;background:linear-gradient(#ff5d5d,#b91c1c)}#bar-bos .isi span{position:relative;display:block;font-size:10px;line-height:14px}#bar-bos .lapis{display:flex;gap:3px;margin-top:2px}#bar-bos .lapis b{flex:1;height:14px;background:rgba(0,0,0,.65);border:2px solid #ffd166;border-radius:5px;overflow:hidden}#bar-bos .lapis i{display:block;height:100%;background:linear-gradient(#ff5d5d,#b91c1c)}@media (orientation:portrait){#bar-bos{top:74px;width:58vw}}';
      document.head.appendChild(gaya); barBos = dom('div'); barBos.id = 'bar-bos'; barBos.innerHTML = '<div class="nm"></div><div class="isi"><div></div><span></span></div><div class="lapis"></div>'; kotak.appendChild(barBos);
    }
    var e = status === 'MAIN' && P && !P.mati ? bosDihadapi() : null; barBos.style.display = e ? 'block' : 'none'; if (!e) return;
    barBos.firstChild.textContent = '💀 ' + (e.t.rank ? '[' + e.t.rank + '] ' : '') + e.t.nama + (e.fase2 ? ' • MENGAMUK' : '');
    var isi = barBos.children[1], lp = barBos.children[2], n = e.t.lapis || 0, i;
    if (e.t.ss != null) {   // satu bar, warnanya bertumpuk: di bawah warna yang sedang terkuras sudah kelihatan warna bar berikutnya
      var f = Math.max(0, e.hp / e.hpMax) * SS_LAPIS, sisa = Math.max(1, Math.ceil(f - 1e-6)), lebar = Math.max(0, Math.min(1, f - (sisa - 1)));
      isi.style.display = ''; lp.style.display = 'none'; isi.style.background = sisa > 1 ? WARNA_LAPIS[(sisa - 2) % SS_LAPIS] : 'rgba(0,0,0,.65)';
      isi.firstChild.style.background = WARNA_LAPIS[(sisa - 1) % SS_LAPIS]; isi.firstChild.style.width = lebar * 100 + '%'; isi.lastChild.textContent = '×' + sisa + ' bar'; isi.lastChild.style.cssText = 'font-size:11px;text-shadow:0 0 3px #000,0 0 3px #000';
      return;
    }
    isi.style.background = ''; isi.firstChild.style.background = ''; isi.lastChild.style.cssText = '';
    isi.style.display = n ? 'none' : ''; lp.style.display = n ? 'flex' : 'none';
    if (n) {
      while (lp.children.length > n) lp.removeChild(lp.lastChild); while (lp.children.length < n) lp.appendChild(dom('b')).appendChild(dom('i'));
      for (i = 0; i < n; i++) lp.children[i].firstChild.style.width = Math.max(0, Math.min(1, e.hp / e.hpMax * n - i)) * 100 + '%';
      barBos.firstChild.textContent += ' • sisa ' + Math.max(0, Math.ceil(e.hp / e.hpMax * n - 1e-6)) + ' bar';
    } else {
      isi.firstChild.style.width = Math.max(0, e.hp / e.hpMax * 100) + '%';
      isi.lastChild.textContent = Math.max(0, Math.ceil(e.hp)) + ' / ' + Math.ceil(e.hpMax);
    }
  }
  function tahapBerikut() {
    tahap++; kill = 0; bosMuncul = false; bosKalah = false; P.hp = Math.min(P.hpMax, P.hp + P.hpMax * 0.5); P.en = P.enMax;
    angkaDamage(P.x, 3.4, P.z, 'TAHAP ' + tahap + '!', 'kritis'); sfx('naik'); gelombang(P.x, P.z, 7, 0xffd166); partikel(P.x, 1.5, P.z, 24, 0xffd166);
    for (var i = musuh.filter(function (q) { return !q.t.bos && !q.mati && !q.sarang; }).length; i < JUMLAH * jmlPemain(); i++) munculMusuh(false);
    simpanProgres(); kirimSkor(); perbaruiHud();
  }
  var geoKoin = null;
  function jatuhOrb(x, z, jenisOrb, nilai, idB) {
    var m, umur = 25; if (malamKah() && (jenisOrb === 'koin' || jenisOrb === 'xp') && nilai) nilai = Math.round(nilai * 1.5);
    if (jenisOrb === 'koin') { geoKoin = geoKoin || new THREE.CylinderGeometry(0.32, 0.32, 0.09, 12).rotateX(Math.PI / 2); m = new THREE.Mesh(geoKoin, new THREE.MeshBasicMaterial({ color: 0xfbbf24 })); }
    else if (jenisOrb === 'barang') {
      var lw = warnaHex(LANGKA[(KAT[idB] || { langka: 'biasa' }).langka].w); m = new THREE.Group(); m.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.5), new THREE.MeshBasicMaterial({ color: lw })));
      var sinar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 5, 0.12), new THREE.MeshBasicMaterial({ color: lw, transparent: true, opacity: 0.35 })); sinar.position.y = 2.4; m.add(sinar); umur = 90;
    } else m = new THREE.Mesh(new THREE.OctahedronGeometry(0.35), new THREE.MeshBasicMaterial({ color: jenisOrb === 'hp' ? 0xff5d73 : 0x7df9ff }));
    m.position.set(x, 0.8, z); scene.add(m);
    orbs.push({ mesh: m, x: x, z: z, jenis: jenisOrb, nilai: nilai, id: idB, umur: umur, t: rng() * 6 });
  }
  function dapatXp(n) {
    P.xp += n;
    while (P.xp >= P.xpNext) { P.xp -= P.xpNext; P.lv++; P.xpNext = Math.round(P.xpNext * 1.45); P.hpD += 20; P.dmgD += 4; hitungStat(); P.hp = Math.min(P.hpMax, P.hp + P.hpMax * 0.3); sfx('naik'); angkaDamage(P.x, 3.2, P.z, 'NAIK LEVEL ' + P.lv + '!  +3 Poin Status', 'kritis'); gelombang(P.x, P.z, 5, 0x9dff9d); partikel(P.x, 1.5, P.z, 20, 0x9dff9d); kirimSkor(); simpanProgres(); }
  }
  function terluka(dmg) {
    if (P.kebal > 0 || status !== 'MAIN') return; P.tempurT = 4;
    if (P.tahan && senjataAktif === 'palu' && P.tm > 0) {
      var sempurna = P.tahanT < 0.28, ser = sempurna ? 1 : 0.85;   // 0,28 detik pertama = tangkisan sempurna
      P.tm -= sempurna ? dmg * 0.15 : dmg * 0.7 + 3; P.tmT = 1; dmg *= (1 - ser); P.kebal = 0.35; sfx('tameng'); getar(25); partikel(P.x, 1.4, P.z, 10, 0x93c5fd); gelombang(P.x, P.z, 2.2, 0x93c5fd);
      angkaDamage(P.x, 3.2, P.z, sempurna ? '🛡 Tangkis sempurna!' : '🛡 Tertahan', 'sembuh');
      if (P.tm <= 0) { P.tm = 0; P.tahan = false; P.tmPatah = 2.2; angkaDamage(P.x, 3.8, P.z, '💥 Tameng pecah!', 'sakit'); sfx('kena'); }
      if (dmg < 1) return;
    }
    if ((P.m.tameng && P.m.tameng.visible) || P.m.skPerisai) dmg *= 0.75; dmg *= (PERAN[senjataAktif] ? PERAN[senjataAktif].red : 1); if (P.defBuff > 0) dmg *= 0.6; dmg *= 100 / (100 + defTotal()); P.hp -= dmg; P.kebal = 0.6; sfx('sakit');
    if (musuh.some(function (q) { return q.t.nama === 'Hydra' && !q.mati && jarak(P.x, P.z, q.x, q.z) < 22; })) { if (!(P.racun > 0)) angkaDamage(P.x, 3.8, P.z, '☠ Keracunan! Lambat & HP berkurang', 'sakit'); P.racun = 8; P.racunT = 1; } getar(60); kilat(P.m, 0xff4444);
    angkaDamage(P.x, 3.2, P.z, '-' + Math.round(dmg), 'sakit'); $('darah').style.opacity = 0.55; setTimeout(function () { $('darah').style.opacity = 0; }, 160);
    if (P.hp <= 0) { P.hp = 0; P.mati = 0.001; setTimeout(function () { if (status === 'MAIN') akhir(false); }, 900); }
  }

  // ---------- efek visual ----------
  function tebasan(x, y, z, hadap, combo) {
    var m = new THREE.Mesh(new THREE.RingGeometry(1.0, 2.4, 20, 1, 0, 2.2), new THREE.MeshBasicMaterial({ color: P.kilau || (combo === 3 ? 0xffd166 : 0xffffff), transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
    m.position.set(x, y + tinggiDi(x, z), z); m.rotation.set(-Math.PI / 2 + (combo % 2 ? 0.4 : -0.4), hadap, 0); m.rotation.order = 'YXZ'; m.rotation.y = hadap + Math.PI; scene.add(m);
    efek.push({ mesh: m, t: 0, umur: 0.22, jenis: 'tebas' });
  }
  var kolam = [], partikelAktif = [], geoP = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  function partikel(x, y, z, n, wr) {
    for (var i = 0; i < n; i++) {
      var q = kolam.pop(); if (!q) { if (partikelAktif.length > 90) return; q = { mesh: new THREE.Mesh(geoP, new THREE.MeshBasicMaterial({ color: 0xffffff })) }; scene.add(q.mesh); }
      q.gy = tinggiDi(x, z); q.mesh.visible = true; q.mesh.material.color.setHex(wr); q.mesh.position.set(x, y + q.gy, z); q.mesh.scale.setScalar(rnd(0.6, 1.3));
      q.vx = rnd(-4, 4); q.vy = rnd(2, 7); q.vz = rnd(-4, 4); q.umur = q.maks = rnd(0.35, 0.7); partikelAktif.push(q);
    }
  }
  function gelombang(x, z, r, wr) {
    var m = new THREE.Mesh(new THREE.RingGeometry(0.6, 1, 32), new THREE.MeshBasicMaterial({ color: wr, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.15 + tinggiDi(x, z), z); scene.add(m); efek.push({ mesh: m, t: 0, umur: 0.45, jenis: 'gel', r: r });
  }

  // ---------- pembaruan ----------
  function perbarui(dt) {
    waktu += dt; ANGIN.value = waktu; suaraMusuhPerBingkai(dt);
    // pemain
    if (P.mati) { P.mati += dt; P.m.akar.rotation.x = Math.min(1.4, P.mati * 2.2); }
    else {
      var yaw = kamera.yaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
      var ix = masuk.x, iy = masuk.y, n = Math.hypot(ix, iy); if (n > 1) { ix /= n; iy /= n; }
      var dx = fx * iy + rx * ix, dz = fz * iy + rz * ix, lari = 6.2 * Math.max(0.5, 1 + S.kec / 100) * (P.lambat > 0 ? 0.5 : 1) * (P.racun > 0 ? 0.6 : 1) * (P.beku > 0 ? 0 : 1) * (P.tahan ? 0.5 : 1) * (P.rajaT > 0 ? 1.3 : 1) * (tunggang ? 1.8 : 1); if (P.lambat > 0) P.lambat -= dt;
      if (P.racun > 0) {   // racun Hydra: 1,5% nyawa per detik
        P.racun -= dt; P.racunT -= dt; P.hp -= P.hpMax * 0.015 * dt;
        if (P.racunT <= 0) { P.racunT = 1; angkaDamage(P.x, 3.2, P.z, '☠-' + Math.round(P.hpMax * 0.015), 'sakit'); partikel(P.x, 1.6, P.z, 6, 0x7ddc3a); }
        if (P.hp <= 0) { P.hp = 0; P.racun = 0; P.mati = 0.001; setTimeout(function () { if (status === 'MAIN') akhir(false); }, 900); }
      }
      if (P.hindarT > 0) { P.hindarT -= dt; P.vx = P.dashX * 19; P.vz = P.dashZ * 19; }
      else { P.vx = dx * lari; P.vz = dz * lari; }
      if (Math.hypot(dx, dz) > 0.1 || P.hindarT > 0) { var ta = Math.atan2(-(P.hindarT > 0 ? P.dashX : dx), -(P.hindarT > 0 ? P.dashZ : dz)); var sel = ((ta - P.hadap + Math.PI * 3) % (Math.PI * 2)) - Math.PI; P.hadap += sel * Math.min(1, dt * 14); }
      if (P.gy === undefined || Math.abs(P.x - P.lx) + Math.abs(P.z - P.lz) > 4) { P.gy = tinggiDi(P.x, P.z); P.y = 0; P.vy = 0; }
      var ox0 = P.x, oz0 = P.z; P.x += P.vx * dt; P.z += P.vz * dt; if (tunggang) dorongPohon(P, 1.5); else dorongKeluar(P, 0.6);
      var g0 = P.gy, g1 = tinggiDi(P.x, P.z), mv = Math.hypot(P.x - ox0, P.z - oz0);
      if (!tunggang && mv > 1e-4 && g1 - g0 > 1.6 * mv) {   // tebing terlalu curam: geser menyusuri lereng atau tertahan
        var gx = tinggiDi(P.x, oz0), gz = tinggiDi(ox0, P.z), ddx = Math.abs(P.x - ox0), ddz = Math.abs(P.z - oz0);
        if (ddx > 1e-5 && gx - g0 <= 1.6 * ddx) { P.z = oz0; g1 = gx; } else if (ddz > 1e-5 && gz - g0 <= 1.6 * ddz) { P.x = ox0; g1 = gz; } else { P.x = ox0; P.z = oz0; g1 = g0; }
      }
      if (tunggang) {   // terbang: melewati tebing, air, dan tembok
        P.gy = Math.max(g1, g0 + (g1 - g0) * Math.min(1, dt * 6)); P.vy = 0; P.tanah = false; P.y += (TINGGI_TERBANG - P.y) * Math.min(1, dt * 4);
      } else {
        if (g0 - g1 > 0.5 && P.tanah) { P.y += g0 - g1; P.tanah = false; }
        P.gy = g1;
        P.vy -= 26 * dt; var vJatuh = P.vy, adaTanah = P.tanah; P.y += P.vy * dt; if (P.y <= 0) { P.y = 0; P.vy = 0; P.tanah = true; if (P.terjun) terjunMendarat(); else if (!adaTanah && vJatuh < -5) { suaraM('mendarat', Math.min(1.2, -vJatuh / 14)); partikel(P.x, 0.2, P.z, 3, 0xc9a06a); } }
      }
      if (P.m.skAnim) { P.m.skAnim(waktu); P.skT = (P.skT || 0) - dt; if (P.skT <= 0 && status === 'MAIN') { P.skT = 0.16; skPercik(P.m); } }
      P.serangCd -= dt; P.comboT -= dt; P.hindarCd -= dt; P.skillCd -= dt; if (P.cdK) for (var ck = 0; ck < 4; ck++) P.cdK[ck] -= dt; P.kebal -= dt; P.ayun -= dt; if (P.defBuff > 0) P.defBuff -= dt; if (P.rajaT > 0) { P.rajaT -= dt; if (P.rajaT <= 0) { P.rajaT = 0; hitungStat(); } } perbaruiKawanSrg(dt);
      if (senjataAktif !== 'palu') P.tahan = false;
      if (P.tahan) { P.tahanT += dt; P.tm -= 2.5 * dt; P.tmT = 1; if (P.tm <= 0) { P.tm = 0; P.tahan = false; P.tmPatah = 1.6; angkaDamage(P.x, 3.8, P.z, '💥 Tameng habis!', 'sakit'); } }
      else { P.tmT -= dt; if (P.tmT <= 0) P.tm = Math.min(100, P.tm + (P.tmPatah > 0 ? 10 : 16) * dt); }
      if (P.tmPatah > 0) { P.tmPatah -= dt; if (P.tmPatah <= 0 && P.tm < 25) P.tmPatah = 0.01; }
      P.tempurT = (P.tempurT || 0) - dt; for (var tq = 0; tq < musuh.length; tq++) { var te = musuh[tq]; if (!te.mati && te.keadaan === 'kejar' && Math.abs(te.x - P.x) < 26 && Math.abs(te.z - P.z) < 26) { P.tempurT = Math.max(P.tempurT, 2.5); break; } }
      if (P.tempurT <= 0 && !P.mati && P.hp > 0 && P.hp < P.hpMax) P.hp = Math.min(P.hpMax, P.hp + P.hpMax * 0.05 * dt);
      if (P.beku > 0) { P.beku -= dt; kilat(P.m, P.bekuW || 0x9fdcff); if (P.beku <= 0) P.bekuKebal = 2.5; } else if (P.bekuKebal > 0) P.bekuKebal -= dt;
      if (P.bakar > 0) { P.bakar -= dt; P.bakarT = (P.bakarT || 0) - dt; kilat(P.m, 0xff6a00); if (P.bakarT <= 0) { P.bakarT = 0.5; lukaiLangsung(P.bakarD || 3); } }
      P.en = Math.min(P.enMax, P.en + regenMp() * dt); if (!P.mati && P.hp > 0 && P.hp < P.hpMax) P.hp = Math.min(P.hpMax, P.hp + regenHp() * dt); P.staT -= dt; P.staKosong = Math.max(0, P.staKosong - dt); if (P.staT <= 0) P.sta = Math.min(100, P.sta + 30 * (1 + (S.sta || 0) / 100) * dt);
      if (masuk.serang) serangPemain();
      // animasi
      var kecP = Math.hypot(P.vx, P.vz), gerak = kecP > 0.5 && P.tanah && P.hindarT <= 0; P.langkah += dt * (gerak ? 5 + kecP * 1.0 : 0);
      animPemain(dt, gerak, kecP);
      var injak = Math.floor(P.langkah / Math.PI); if (gerak && injak !== P.injak) langkahPemain(); P.injak = injak;
      if (P.kuat > 0) { P.kuat -= dt; if (P.kuat <= 0) { P.kuat = 0; hitungStat(); } }
      if (P.efekT > 0) { P.efekT -= dt; if (P.efekT <= 0) { var hx = -Math.sin(P.hadap), hz = -Math.cos(P.hadap); tebasan(P.x + hx * 1.6, 1.4, P.z + hz * 1.6, P.hadap, P.efekCombo); if (P.kilau) partikel(P.x + hx * 2.2, 1.4, P.z + hz * 2.2, 6, P.kilau); } }
    }
    P.lx = P.x; P.lz = P.z; P.m.akar.position.set(P.x, (P.gy || 0) + P.y, P.z); P.m.akar.rotation.y = P.hadap + Math.PI; terapkanKilat(P.m, dt);
    perbaruiNaga(dt); if (tunggang) P.m.akar.position.y += DUDUK;
    // NPC
    npcObj.m.akar.rotation.y = Math.atan2(P.x - npcObj.x, P.z - npcObj.z); npcObj.m.rk.rotation.x = Math.sin(waktu * 2) * 0.1;
    tampil('btn-bicara', !!terdekatBicara()); tombolKeluarDg(); healCd = Math.max(0, healCd - dt); pulangCd = Math.max(0, pulangCd - dt); perbaruiWarga(dt); perbaruiPapan(dt);
    // musuh
    for (var i = musuh.length - 1; i >= 0; i--) {
      var e = musuh[i], t = e.t;
      if (e.mati) { e.mati += dt; animMati(e, dt); if (e.mati > (e.t.bos ? 1.5 : 0.9)) { scene.remove(e.m.akar); e.bar.remove(); musuh.splice(i, 1);  if (e.t.bos) gelombang(e.x, e.z, (e.t.ukuran || 1) * 3, warnaHex(e.t.warna)); } continue; }
      if (e.hantu) { hantuUpdate(e, dt); continue; }
      var TG = targetE(e); e.tgt = TG;
      var jr = jarak(e.x, e.z, TG.x, TG.z), kec = t.kecepatan;
      if (e.diam > 0) { e.diam -= dt; kec = 0; e.cd = Math.max(e.cd, 0.3); }
      if (e.pingsan > 0) { e.pingsan -= dt; kec = 0; e.cd = Math.max(e.cd, 0.4); if (e.keadaan === 'bidik' || e.keadaan === 'terjang') e.keadaan = 'kejar'; if (((e.pingsan * 5) | 0) % 2) kilat(e.m, 0xffe066); }
      if (e.lambatE > 0) { e.lambatE -= dt; kec *= 0.45; }
      if (t.khas && !e.mati) babakBos(e);
      if (t.jurus && !t.khas && !e.fase2 && e.hp < e.hpMax * 0.5 && !e.mati) { e.fase2 = true; e.amuk = 5; angkaDamage(e.x, e.m.tinggi + 2.4, e.z, '🔥 FASE 2: ' + t.nama + ' mengamuk!', 'kritis'); gelombang(e.x, e.z, 9, 0xff4d4d); sfx('naik'); getar(60); }
      if (e.amuk > 0) { e.amuk -= dt; kec *= 1.6; if (((e.amuk * 4) | 0) % 2) kilat(e.m, 0xff4d4d); }
      if (e.perisai > 0) { e.perisai -= dt; if (((e.perisai * 4) | 0) % 2) kilat(e.m, 0x60a5fa); }
      if (e.bakar > 0) { e.bakar -= dt; e.bakarT -= dt; if (e.bakarT <= 0) { e.bakarT = 0.5; lukai(e, Math.max(1, P.dmg * 0.3), 0); partikel(e.x, 1.4, e.z, 3, 0xff7a2a); } }
      if (!e.lair && !e.sarang && jr > 60) { var a3 = rng() * 6.283; e.x = TG.x + Math.cos(a3) * rnd(24, 34); e.z = TG.z + Math.sin(a3) * rnd(24, 34); e.tujuanX = e.x; e.tujuanZ = e.z; e.keadaan = 'patroli'; e.tunggu = 1; jr = jarak(e.x, e.z, TG.x, TG.z); }
      if (e.sarang && e.keadaan !== 'pulang' && jarak(e.x, e.z, e.sarang.x, e.sarang.z) > e.sarang.leash) e.keadaan = 'pulang';
      e.x += e.kx * dt; e.z += e.kz * dt; e.kx *= Math.max(0, 1 - dt * 7); e.kz *= Math.max(0, 1 - dt * 7);
      var langkahE = false;
      if (e.keadaan === 'patroli' && e.jelajah) {
        var pj = e.jelajah; pj.x = e.x; pj.z = e.z;
        var mendarat = bisaTerbang(t) && (waktu + e.id * 3) % 18 > 14;   // bos bersayap sesekali mendarat sebentar
        if (!mendarat) { langkahJelajah(pj, kec * 0.7, dt); hadapi(e, pj.tx, pj.tz, dt); e.x = pj.x; e.z = pj.z; langkahE = true; }
        e.sarang.x = e.x; e.sarang.z = e.z;
        if (jr < 15 && !TG.mati) e.keadaan = 'kejar';
      } else if (e.keadaan === 'patroli') {
        e.tunggu -= dt; if (e.tunggu <= 0 && !t.samar && t.ss == null) { var a = Math.random() * 6.283, r = e.sarang ? rnd(1, 6) : rnd(3, 9); e.tujuanX = (e.sarang ? e.sarang.x : e.x) + Math.cos(a) * r; e.tujuanZ = (e.sarang ? e.sarang.z : e.z) + Math.sin(a) * r; e.tunggu = rnd(2, 4); }
        var td = jarak(e.x, e.z, e.tujuanX, e.tujuanZ); if (td > 0.6 && !t.samar && t.ss == null) { gerakKe(e, e.tujuanX, e.tujuanZ, kec * 0.4, dt); langkahE = true; }
        if (jr < (t.ss != null ? 22 : t.samar ? 18 : e.lair ? 15 : e.sarang ? 11 : 13) && !TG.mati) { e.keadaan = 'kejar'; if (t.samar) { angkaDamage(e.x, 8, e.z, '⚠ ' + t.nama + ' BANGUN!', 'kritis'); sfx('naik'); getar(80); e.cd = 1.6; } }
      } else if (t.ss != null && e.keadaan !== 'pulang') {
        langkahE = tikSS(e, TG, jr, kec, dt);
      } else if (t.samar && e.keadaan !== 'pulang') {
        hadapi(e, TG.x, TG.z, dt); e.cd -= dt;
        if (e.keadaan === 'bidik') { e.aba -= dt; if (e.aba <= 0) e.keadaan = 'kejar'; }
        else {
          if (jr > 40) { e.keadaan = 'pulang'; }
          else if (jr > 11) { gerakKe(e, TG.x, TG.z, kec, dt); langkahE = true; }
          if (e.cd <= 0 && jr < 24 && !TG.mati && !(e.pingsan > 0)) { seranganSamar(e, TG); e.keadaan = 'bidik'; e.aba = 1.3; e.cd = SAMAR[t.sm].detik; }
        }
      } else if (e.keadaan === 'kejar') {
        var batas = t.jurus ? JR[e.aksi].jarak : t.pola === 'banting' ? 5.5 : t.pola === 'terjang' ? 11 : t.pola === 'panggil' ? 13 : (t.serang === 'jauh' ? 9 : 1.6 + t.ukuran * 0.9);
        if (jr > 32) e.keadaan = 'patroli';
        else if (jr > batas) { gerakKe(e, TG.x, TG.z, kec, dt); langkahE = true; } else hadapi(e, TG.x, TG.z, dt);
        e.cd -= dt; if (jr <= batas + 0.4 && e.cd <= 0 && !TG.mati) { e.keadaan = 'bidik'; e.aba = t.jurus ? JR[e.aksi].tel : (t.pola === 'banting' ? 0.9 : 0.6);
          if (t.jurus && e.aksi === 'banting') { zonaBahaya(e.x, e.z, 8 + t.ukuran, e.aba, 0, t.elem.w); zona[zona.length - 1].kena = function () {}; }
          if (t.jurus && (e.aksi === 'injak' || e.aksi === 'ekor')) {
            hadapi(e, TG.x, TG.z, 1);
            var ux = TG.x - e.x, uz = TG.z - e.z, ud = Math.hypot(ux, uz) || 1;
            if (e.aksi === 'injak') zonaBahaya(e.x + ux / ud * 5, e.z + uz / ud * 5, 7, e.aba + 0.25, seranganM(e) * 1.3, t.elem.w);
            else zonaBahaya(e.x, e.z, 12, e.aba + 0.45, seranganM(e), t.elem.w);
          } }
      } else if (e.keadaan === 'bidik') {
        hadapi(e, TG.x, TG.z, dt); e.aba -= dt; kilat(e.m, 0xff9a3c); e.m.akar.children[0].scale.setScalar(t.bentuk === 'slime' ? t.ukuran : t.ukuran * (1 + Math.max(0, 0.6 - e.aba) * 0.12));
        if (e.aba <= 0) {
          e.m.akar.children[0].scale.setScalar(t.ukuran);
          var aks = t.jurus ? e.aksi : t.pola;
          if (!t.jurus && !t.samar && t.ss == null) efekSerangBiasa(e, aks);
          if (t.jurus && (aks === 'banting' || aks === 'terjang' || aks === 'panggil' || aks === 'tembak')) { angkaDamage(e.x, e.m.tinggi + 1.8, e.z, JNAMA[aks] + (ELEM_JR[aks] ? ' ' + t.elem.n : '') + '!', 'kritis'); if (tuan()) siar({ t: 'info', x: r1(e.x), y: r1(e.m.tinggi + 1.8), z: r1(e.z), teks: JNAMA[aks] + '!' }); }
          if (aks === 'banting') { gelombang(e.x, e.z, 8, 0xff8a3c); partikel(e.x, 0.4, e.z, 14, 0xffb347); sfx('kena'); getar(30); if (jr < 8 + t.ukuran && TG.y < 1.2) kenaTarget(TG, seranganM(e)); }
          else if (aks === 'terjang') { var tdx = TG.x - e.x, tdz = TG.z - e.z, td2 = Math.hypot(tdx, tdz) || 1; e.tjx = tdx / td2; e.tjz = tdz / td2; e.tj = 0.6; e.kenaT = false; e.keadaan = 'terjang'; sfx('hindar'); }
          else if (aks === 'panggil') { panggil(e); }
          else if (aks === 'tembak' || (!t.jurus && t.serang === 'jauh')) { tembak(e); }
          else if (t.jurus && JR[aks]) { jurusBos(e, aks); }
          else if (jr < 2.4 + t.ukuran * 1.0) { kenaTarget(TG, seranganM(e)); }
          if (e.keadaan !== 'terjang') { e.keadaan = 'kejar'; e.cd = t.bos ? (e.antri && e.antri.length ? 0.35 : (e.fase2 ? 0.7 : 1.3)) : rnd(0.8, 1.4); if (t.jurus) e.aksi = pilihAksi(e); }
        }
      }
      else if (e.keadaan === 'terjang') {
        e.x += e.tjx * 17 * dt; e.z += e.tjz * 17 * dt; e.hadap = Math.atan2(-e.tjx, -e.tjz); e.tj -= dt; langkahE = true; partikel(e.x, 0.3, e.z, 1, 0xdddddd);
        if (!e.kenaT && jr < 2.6 + t.ukuran * 0.7) { e.kenaT = true; kenaTarget(TG, seranganM(e)); }
        if (e.tj <= 0) { e.keadaan = 'kejar'; e.cd = e.fase2 ? 0.8 : 1.5; if (t.jurus) e.aksi = pilihAksi(e); }
      }
      else if (e.keadaan === 'pulang') {
        gerakKe(e, e.sarang.x, e.sarang.z, kec * 1.3, dt); langkahE = true; e.hp = Math.min(e.hpMax, e.hp + e.hpMax * 0.2 * dt);
        if (jarak(e.x, e.z, e.sarang.x, e.sarang.z) < 4) { e.keadaan = 'patroli'; e.tunggu = 1; }
      }
      // pisah antar musuh & pemain
      for (var j = 0; j < musuh.length; j++) { var q = musuh[j]; if (q === e || q.mati || t.samar || t.ss != null || q.t.ss != null) continue; var qd = jarak(e.x, e.z, q.x, q.z), mn = (t.ukuran + q.t.ukuran) * 0.7; if (qd < mn && qd > 0.01) { e.x += (e.x - q.x) / qd * (mn - qd) * 0.5; e.z += (e.z - q.z) / qd * (mn - qd) * 0.5; } }
      var pd = jarak(e.x, e.z, TG.x, TG.z), pm = t.badan || 0.9 + t.ukuran * 0.5; if (t.samar || t.ss != null) { if (TG === P && pd < pm && pd > 0.01) { P.x += (P.x - e.x) / pd * (pm - pd); P.z += (P.z - e.z) / pd * (pm - pd); } } else if (pd < pm && pd > 0.01 && !TG.mati) { e.x += (e.x - TG.x) / pd * (pm - pd) * 0.6; e.z += (e.z - TG.z) / pd * (pm - pd) * 0.6; }
      // animasi
      e.lompatT += dt * (langkahE ? 9 : 3);
      e.m.akar.position.y = 0; efekLahir(e, dt); animMusuh(e, langkahE, dt); if (e.rekoil != null) { e.rekoil -= dt; reaksiKena(e); } if (t.ss == null) dorongKeluar(e, 0.7 + t.ukuran * 0.4); e.gy = tinggiDi(e.x, e.z); e.m.akar.position.y += e.gy;
      if (bisaTerbang(t)) aturTerbang(e, e.keadaan === 'pulang' || (e.keadaan === 'patroli' && !(e.jelajah && (waktu + e.id * 3) % 18 > 14)), dt);
      luarKota(e); e.m.akar.position.x = e.x; e.m.akar.position.z = e.z; e.m.akar.rotation.y = e.hadap + Math.PI; terapkanKilat(e.m, dt);
    }
    if (!tamu()) jelajahJauh(dt);
    jagaMusuh(dt);
    gambarBarBos();
    // panah pemain
    for (var ak = anak.length - 1; ak >= 0; ak--) {
      var an = anak[ak], hit = false; an.mesh.position.x += an.vx * dt; an.mesh.position.z += an.vz * dt; an.umur -= dt; an.mesh.position.y = tinggiDi(an.mesh.position.x, an.mesh.position.z) + an.h; if (an.api) partikel(an.mesh.position.x, an.h, an.mesh.position.z, 1, 0xff9a3c); if (an.gel) an.mesh.material.opacity = Math.min(0.85, an.umur * 2.5);
      for (var mi = 0; mi < musuh.length && !hit; mi++) { var me = musuh[mi]; if (!me.mati && !(an.bos && !an.tembus && !an.bos.mati && !me.t.bos) && jarak(an.mesh.position.x, an.mesh.position.z, me.x, me.z) < (an.tembus ? 2.4 : 1) + (me.t.badan || me.t.ukuran * 0.8)) { if (an.tembus) { if (an.sudah.indexOf(me) >= 0) continue; an.sudah.push(me); } lukai(me, an.dmg, an.tembus ? 7 : (an.sihir ? 2 : SENJATA.busur.dorong)); if (an.api) bakar(me, 3.5); if (an.lambat) me.lambatE = 2; if (an.sihir && !an.tembus) { var sx_ = me; musuh.forEach(function (q) { if (q !== sx_ && !q.mati && jarak(q.x, q.z, sx_.x, sx_.z) < 3) lukai(q, an.dmg * 0.4, 1); }); gelombang(sx_.x, sx_.z, 2.6, an.sihir); } partikel(me.x, 1.2, me.z, 5, an.sihir ? an.sihir : an.api ? 0xff7a2a : 0xfff1a8); if (!an.tembus) hit = true; } }
      if (hit || an.umur <= 0) { scene.remove(an.mesh); anak.splice(ak, 1); }
    }
    // zona bahaya bos & jadwal jurus
    for (var zi = zona.length - 1; zi >= 0; zi--) {
      var zz = zona[zi]; zz.t += dt; zz.mesh.material.opacity = 0.15 + 0.4 * Math.min(1, zz.t / zz.d) * (0.8 + 0.2 * Math.sin(zz.t * 22));
      if (zz.t >= zz.d) {
        gelombang(zz.x, zz.z, zz.r * 1.2, zz.w); partikel(zz.x, 0.5, zz.z, 8, zz.w); suaraLetus(zz);
        if (!zz.visual) semuaPemain().forEach(function (pp) { if (!pp.mati && jarak(pp.x, pp.z, zz.x, zz.z) < zz.r && pp.y < 1.6) { if (zz.dmg > 0) kenaTarget(pp, zz.dmg); if (zz.lambat) lambatTarget(pp); if (zz.efek) efekTarget(pp, zz.efek, zz.dmg); if (zz.kena) zz.kena(pp); } });
        scene.remove(zz.mesh); zz.mesh.geometry.dispose(); zona.splice(zi, 1);
      }
    }
    for (var ji = jadwal.length - 1; ji >= 0; ji--) { jadwal[ji].t -= dt; if (jadwal[ji].t <= 0) { var fj = jadwal[ji].fn; jadwal.splice(ji, 1); fj(); } }
    // peluru musuh
    for (var k = peluru.length - 1; k >= 0; k--) {
      var p = peluru[k]; p.mesh.position.x += p.vx * dt; p.mesh.position.z += p.vz * dt; p.umur -= dt; p.mesh.position.y = tinggiDi(p.mesh.position.x, p.mesh.position.z) + p.h;
      if (dalamKota(p.mesh.position.x, p.mesh.position.z)) p.umur = 0;
      else if (!p.visual) { var plist = semuaPemain(); for (var pq = 0; pq < plist.length; pq++) { var pp2 = plist[pq]; if (!pp2.mati && jarak(p.mesh.position.x, p.mesh.position.z, pp2.x, pp2.z) < 1.1 && pp2.y < 2.2) { kenaTarget(pp2, p.dmg); p.umur = 0; break; } } }
      if (p.umur <= 0) { scene.remove(p.mesh); peluru.splice(k, 1); }
    }
    // orb
    for (var o = orbs.length - 1; o >= 0; o--) {
      var ob = orbs[o]; ob.umur -= dt; ob.t += dt; ob.mesh.rotation.y += dt * 3; ob.mesh.position.y = tinggiDi(ob.x, ob.z) + 0.8 + Math.sin(ob.t * 3) * 0.15;
      var od = jarak(ob.x, ob.z, P.x, P.z);
      if (od < (ob.jenis === 'barang' ? 4 : 6) && !P.mati) { ob.x += (P.x - ob.x) / (od || 1) * 9 * dt; ob.z += (P.z - ob.z) / (od || 1) * 9 * dt; ob.mesh.position.x = ob.x; ob.mesh.position.z = ob.z; }
      if (od < 1.2 && !P.mati) {
        if (ob.jenis === 'barang') { if (ambilBarang(ob)) ob.umur = 0; }
        else { if (ob.jenis === 'hp') { P.hp = Math.min(P.hpMax, P.hp + ob.nilai * 0.6); angkaDamage(P.x, 3, P.z, '+' + Math.round(ob.nilai * 0.6) + ' HP', 'sembuh'); } else if (ob.jenis === 'koin') dapatKoin(ob.nilai); else dapatXp(ob.nilai); sfx('ambil'); ob.umur = 0; }
      }
      if (ob.umur <= 0) { scene.remove(ob.mesh); orbs.splice(o, 1); }
    }
    // partikel
    for (var pi = partikelAktif.length - 1; pi >= 0; pi--) {
      var q = partikelAktif[pi]; q.umur -= dt; q.vy -= 16 * dt; q.mesh.position.x += q.vx * dt; q.mesh.position.y = Math.max(q.gy + 0.05, q.mesh.position.y + q.vy * dt); q.mesh.position.z += q.vz * dt; q.mesh.scale.setScalar(Math.max(0.05, q.umur / q.maks));
      if (q.umur <= 0) { q.mesh.visible = false; kolam.push(q); partikelAktif.splice(pi, 1); }
    }
    // efek
    for (var f = efek.length - 1; f >= 0; f--) {
      var fe = efek[f]; fe.t += dt; var pr = fe.t / fe.umur;
      if (fe.jenis === 'tebas') { fe.mesh.material.opacity = 0.8 * (1 - pr); fe.mesh.scale.setScalar(1 + pr * 0.5); }
      else if (fe.jenis === 'petir') { fe.mesh.material.opacity = 1 - pr; fe.mesh.scale.x = fe.mesh.scale.z = 1 + pr * 2; }
      else if (fe.jenis === 'gel') { fe.mesh.scale.setScalar(fe.r * pr + 0.5); fe.mesh.material.opacity = 0.8 * (1 - pr); }
      else if (fe.jenis === 'fx') fe.up(Math.min(1, pr), dt, fe.t);
      else if (fe.jenis === 'dmg') { var pp = proyeksi(new THREE.Vector3(fe.v.x, fe.v.y + pr * 1.6, fe.v.z)); if (pp) { fe.dom.style.transform = 'translate(' + pp.x + 'px,' + pp.y + 'px) translate(-50%,-50%)'; fe.dom.style.opacity = 1 - pr * pr; } else fe.dom.style.opacity = 0; }
      if (pr >= 1) { if (fe.jenis === 'fx') buangFx(fe.mesh); else if (fe.mesh) scene.remove(fe.mesh); if (fe.dom) fe.dom.remove(); efek.splice(f, 1); }
    }
    if (dg) dgTik(dt); else { perbaruiDunia(false); suasanaBiom(dt); } tikWaktu(dt); cekAntar(); catatKunjungan(dt); mabarTik(dt); perbaruiPohon(dt);
    // kamera
    kamera.yaw += (kamera.dyaw || 0); kamera.dyaw = 0;
    var pk_ = !dg && pemukimanMuat(P.x, P.z, 0), raksasa = musuh.some(function (q) { return q.t.bos && !q.mati && !q.t.samar && q.m.tinggi > 3.5 && jarak(q.x, q.z, P.x, P.z) < 30; }), jk = raksasa ? kamera.jarak * 1.9 : kamera.jarak, kj = dg || (pk_ && pk_.jenis === 'kerajaan') ? jarakKameraDg(jk) : jk, cx, cy, cz; if (tunggang) kj = Math.max(kj, kamera.jarak * 1.7); var dekatSS = !dg && musuh.some(function (q) { return q.t.ss != null && !q.mati && jarak(q.x, q.z, P.x, P.z) < 34; }); if (dekatSS) kj = Math.max(kj, kamera.jarak * 2.7); if (musuh.some(function (q) { return q.t.samar && !q.mati && q.keadaan !== 'patroli' && jarak(q.x, q.z, P.x, P.z) < 34; })) kj = Math.max(kj, kamera.jarak * 1.9); cx = P.x + Math.sin(kamera.yaw) * Math.cos(kamera.pitch) * kj, cy = (P.gy || 0) + P.y + 1.8 + Math.sin(kamera.pitch) * kj, cz = P.z + Math.cos(kamera.yaw) * Math.cos(kamera.pitch) * kj;
    camera.position.x += (cx - camera.position.x) * Math.min(1, dt * 10); camera.position.y += (Math.max(tinggiDi(cx, cz) + 0.8, cy) - camera.position.y) * Math.min(1, dt * 10); camera.position.z += (cz - camera.position.z) * Math.min(1, dt * 10);
    if (goyang.t > 0) { goyang.t -= dt; var gy_ = goyang.a * Math.min(1, goyang.t * 4); camera.position.x += rnd(-gy_, gy_); camera.position.y += rnd(-gy_, gy_); if (goyang.t <= 0) goyang.a = 0; }
    var jph = dg ? 999 : Math.hypot(P.x - tempatPohon().x, P.z - tempatPohon().z), naikP = 7 * halus(16, 45, jph) * (1 - halus(90, 160, jph)) * Math.max(0, Math.min(1, (0.3 - kamera.pitch) / 0.25));   // mendongak ke pohon raksasa hanya kalau layar digeser ke atas
    camera.lookAt(P.x, (P.gy || 0) + P.y + 1.7 + (tunggang ? 0 : naikP) + (dekatSS ? 3.5 : 0), P.z);
    for (var kg in chunks) pudarGoa(chunks[kg], dt);
    // bar musuh
    musuh.forEach(function (e2) {
      var pp2 = proyeksi(new THREE.Vector3(e2.x, (e2.gy || 0) + (e2.alt || 0) + e2.m.tinggi + 0.5, e2.z)), jr2 = jarak(e2.x, e2.z, P.x, P.z);
      if (!pp2 || jr2 > 30 || e2.mati || e2.t.samar || e2.t.ss != null) { e2.bar.style.display = 'none'; return; }
      e2.bar.style.display = 'block'; e2.bar.style.transform = 'translate(' + pp2.x + 'px,' + pp2.y + 'px) translate(-50%,-100%)'; e2.bar.querySelector('.isi div').style.width = Math.max(0, e2.hp / e2.hpMax * 100) + '%';
    });
    // tombol skill
    var sc = $('btn-skill'), jb = JURUS[senjataAktif] && P.jurusBeli[senjataAktif] ? JURUS[senjataAktif] : null, lbl = jb ? jb.ikon + '|' + jb.nama.split(' ')[0] : '✨|Jurus';
    if (lbl !== sc._lbl) { sc._lbl = lbl; sc.innerHTML = lbl.split('|')[0] + '<small>' + lbl.split('|')[1] + '</small>'; }
    sc.classList[P.skillCd > 0 || P.en < 40 ? 'add' : 'remove']('isi-cd');     var sk3 = SKILL[senjataAktif];
    for (var n = 0; n < 4; n++) {
      var bk = $('btn-sk' + n); if (!bk || !sk3) continue;
      bk.style.display = sk3[n] ? 'flex' : 'none'; if (!sk3[n]) continue;
      var sisa = P.cdK ? Math.ceil(P.cdK[n]) : 0, isi = (sisa > 0 ? sisa : sk3[n][0]) + '<small>' + sk3[n][1] + '</small>';
      if (isi !== bk._lbl) { bk._lbl = isi; bk.innerHTML = isi; }
      bk.classList[sisa > 0 || P.en < sk3[n][3] ? 'add' : 'remove']('isi-cd');
    }
$('btn-hindar').classList[P.hindarCd > 0 ? 'add' : 'remove']('isi-cd');
    perbaruiHud();
  }
  // ---------- warga pintar: sadar bahaya, lari & sembunyi, saling memperingatkan, penjaga melawan, ngobrol ----------
  var TERIAK = ['MONSTER!! LARI!!', 'Tolooong!! Ada monster!', 'Selamatkan diri!!', 'Cepat masuk kota!!'];
  var SERU = ['PERTAHANKAN KERAJAAN!', 'Mundur, makhluk jelek!', 'Tidak akan kubiarkan lewat!', 'Semua berlindung di belakangku!'];
  var OBROLAN = ['Sudah dengar? Ada bos raksasa di luar.', 'Panen tahun ini bagus ya.', 'Hati-hati, malam hari monster makin ganas.', 'Para penjaga hebat sekali.', 'Nanti mampir ke pasar, yuk.', 'Kudengar petualang baru itu kuat.', 'Iya, aku juga dengar begitu.', 'Haha, betul sekali!'];
  function acak(a) { return a[Math.floor(Math.random() * a.length)]; }
  function ucap(w, teks, lama) { if (!w.gelEl) { w.gelEl = dom('div', 'gelembung'); lapisan.appendChild(w.gelEl); } w.gelEl.textContent = teks; w.gelSisa = lama || 2.5; }
  function ancaman(w, r) {
    var terbaik = null, bd = r;
    for (var i = 0; i < musuh.length; i++) {
      var e = musuh[i]; if (e.mati || e.dg || (e.t.samar && e.keadaan === 'patroli')) continue;   // yang sedang menyamar tidak ketahuan
      // tembok kota utama menghalangi pandangan warga biasa; dari dalam hanya kelihatan lewat gerbang
      if (!w.k && w.peran !== 'jaga' && w.peran !== 'patroli' && Math.abs(w.x) < 26 && Math.abs(w.z) < 26 && !(e.z > 26 && Math.abs(e.x) < 10)) continue;
      var d = jarak(w.x, w.z, e.x, e.z) - (e.t.ukuran || 1) * 0.6; if (d < bd) { bd = d; terbaik = e; }
    }
    return terbaik;
  }
  function peringatkan(w) { warga.forEach(function (o) { if (o !== w && !o.mode && !o.alarm && o.k === w.k && jarak(o.x, o.z, w.x, w.z) < 9) o.alarm = 0.4 + Math.random() * 0.8; }); }
  // jalan menuju titik; kota utama hanya bisa dilewati lewat gerbang selatan
  function jalanWarga(w, x, z, kec, dt) {
    if (!w.k && Math.abs(w.x) < 40 && (w.z > 26) !== (z > 26) && (Math.abs(w.x) > 2.5 || Math.abs(w.z - 26) > 3.5)) { var luar = w.z > 26; if (Math.abs(w.x) > 2.5 || (luar ? w.z > 30 : w.z < 22)) { x = 0; z = luar ? 29 : 23; } else { x = 0; z = luar ? 22 : 30; } }
    var dx = x - w.x, dz = z - w.z, d = Math.hypot(dx, dz); if (d < 0.6) return null;
    var l = Math.min(d, kec * dt), a = Math.atan2(dx, dz), lihat = Math.min(d, 1.4), i, b;
    if (!w.sisi) w.sisi = Math.random() < 0.5 ? -1 : 1;
    for (i = 0; i < BELOK.length; i++) {   // ada tembok di depan: belok dan susuri sisinya
      b = a + BELOK[i] * w.sisi;
      if (bebas(w.x + Math.sin(b) * lihat, w.z + Math.cos(b) * lihat, 0.7)) { w.x += Math.sin(b) * l; w.z += Math.cos(b) * l; return b; }
    }
    w.sisi = -w.sisi; return a;
  }
  var BELOK = [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.4];
  function bebas(x, z, r) {
    for (var i = 0; i < PENGHALANG.length; i++) { var q = PENGHALANG[i]; if (x > q.x0 - r && x < q.x1 + r && z > q.z0 - r && z < q.z1 + r) return false; }
    return true;
  }
  function tujuanWarga(zona) {   // titik tujuan acak yang tidak berada di dalam tembok atau bangunan
    var i, x, z;
    for (i = 0; i < 8; i++) { x = zona.x0 + Math.random() * (zona.x1 - zona.x0); z = zona.z0 + Math.random() * (zona.z1 - zona.z0); if (bebas(x, z, 0.9)) break; }
    return [x, z];
  }
  function titikAman(w) {
    var p = w.k ? pemukimanMuat(w.rx, w.rz, 6) : null, cx = p ? p.x : 0, cz = p ? p.z : 0;
    return [cx + rnd(-8, 8), cz + (p ? rnd(-3, 3) : rnd(5, 11))];
  }
  // mengembalikan null kalau warga sedang santai (rutinitas biasa jalan terus)
  function reaksiWarga(w, dt) {
    if (w.k === 'guild') return null;
    var jaga = w.peran === 'jaga' || w.peran === 'patroli', berani = jaga || w.berani, layan = !!w.aksi || w.peran === 'jualan';
    w.cek -= dt; if (w.cek <= 0) { w.cek = 0.25; w.musuhDekat = ancaman(w, berani ? 15 : 12); }
    var e = w.musuhDekat; if (e && e.mati) e = w.musuhDekat = null;
    if (w.alarm > 0) { w.alarm -= dt; if (w.alarm <= 0) { w.alarm = 0; if (!w.mode) { w.waspada = 4; w.mode = berani ? 'siaga' : layan ? 'takut' : 'lari'; w.tujuan = null; ucap(w, berani ? 'Siaga!!' : acak(TERIAK), 2); } } }
    if (e) {
      w.waspada = 3;
      var mau = berani ? 'lawan' : layan ? 'takut' : 'lari';
      if (w.mode !== mau && !(mau === 'lari' && w.mode === 'sembunyi' && jarak(w.x, w.z, e.x, e.z) > 6)) { if (!w.mode) peringatkan(w); w.mode = mau; w.tujuan = null; ucap(w, berani ? acak(SERU) : acak(TERIAK), 2.5); }
    } else if (w.mode) {
      w.waspada -= dt; if (w.mode === 'lawan') w.mode = 'siaga';
      if (w.waspada <= 0) { w.mode = null; w.tujuan = null; w.pulang = true; if (Math.random() < 0.4) ucap(w, 'Syukurlah, sudah aman...', 2.5); }
    }
    if (!w.mode) return null;
    var r = { gerak: false, sudut: null };
    if (w.mode === 'lari') {
      if (!w.tujuan) w.tujuan = titikAman(w);
      r.sudut = jalanWarga(w, w.tujuan[0], w.tujuan[1], 5.2, dt); r.gerak = r.sudut !== null;
      w.tmr += dt; if (!r.gerak) w.mode = 'sembunyi';
    } else if (w.mode === 'lawan' && e) {
      var d = jarak(w.x, w.z, e.x, e.z), dekat = 2.2 + (e.t.ukuran || 1) * 0.7;
      r.sudut = Math.atan2(e.x - w.x, e.z - w.z);
      if (d > dekat && !e.t.bos && (w.k || (e.z > 27 && w.z > 14)) && jarak(w.x, w.z, w.rx, w.rz) < 16) { jalanWarga(w, e.x, e.z, 4.2, dt); r.gerak = true; }
      w.tusuk -= dt;
      var terhalang = !w.k && Math.abs(w.x) < 26 && Math.abs(w.z) < 26 && !(e.z > 26 && Math.abs(e.x) < 10);
      if (!terhalang && d <= dekat + 0.6 && w.tusuk <= 0) {
        w.tusuk = 1.2; w.ayun = 0.35;
        if (!e.t.bos && !tamu() && e.hp > e.hpMax * 0.3) { var luka = Math.max(1, Math.round(e.hpMax * 0.05)); e.hp = Math.max(e.hpMax * 0.3, e.hp - luka); angkaDamage(e.x, e.m.tinggi + 0.6, e.z, '' + luka, ''); partikel(e.x, 1.2, e.z, 4, 0xe5e7eb); }
      }
    }
    return r;
  }
  // warga yang berpapasan berhenti lalu mengobrol bergantian
  function obrolanWarga(w, dt) {
    if (w.teman) {
      var o = w.teman;
      if (w.mode || o.mode || o.teman !== w) { w.teman = null; w.jedaNgobrol = 15; return false; }
      if (w.pemimpin) { w.tObrol -= dt; if (w.tObrol <= 0) { if (w.baris <= 0) { w.teman = o.teman = null; w.jedaNgobrol = o.jedaNgobrol = 14 + Math.random() * 10; return false; } ucap(w.baris % 2 ? o : w, acak(OBROLAN), 2); w.baris--; w.tObrol = 2.1; } }
      return true;
    }
    if (w.jedaNgobrol > 0) { w.jedaNgobrol -= dt; return false; }
    if (w.peran !== 'jalan' && w.peran !== 'tani') return false;
    for (var i = 0; i < warga.length; i++) {
      var b = warga[i]; if (b === w || b.teman || b.mode || b.jedaNgobrol > 0 || b.k !== w.k || (b.peran !== 'jalan' && b.peran !== 'tani') || jarak(w.x, w.z, b.x, b.z) > 3.5) continue;
      w.teman = b; b.teman = w; w.pemimpin = true; b.pemimpin = false; w.baris = 4; w.tObrol = 0.2; return true;
    }
    return false;
  }
  function perbaruiWarga(dt) {
    kota.visible = Math.hypot(P.x, P.z) < 120;
    dummyT += dt; if (dummyAmp > 0) { dummyAmp = Math.max(0, dummyAmp - dt * 0.8); dummy.rotation.z = Math.sin(dummyT * 28) * dummyAmp; }
    warga.forEach(function (w) {
      var dP = jarak(w.x, w.z, P.x, P.z), M = w.m, gerak = false, tx, tz, d, sudutTujuan = null;
      M.akar.visible = dP < 75; if (dP >= 75) { hapusGel(w); return; }
      w.t += dt;
      var reaksi = reaksiWarga(w, dt), ngobrol = !reaksi && obrolanWarga(w, dt), balik;
      if (w.diamT > 0) w.diamT -= dt;
      if (reaksi) { gerak = reaksi.gerak; sudutTujuan = reaksi.sudut; }
      else if (ngobrol) sudutTujuan = Math.atan2(w.teman.x - w.x, w.teman.z - w.z);
      else if (w.diamT > 0) sudutTujuan = Math.atan2(P.x - w.x, P.z - w.z);
      else if (w.pulang && w.peran !== 'jalan' && w.peran !== 'patroli' && w.peran !== 'tani') {   // kembali ke tempatnya
        balik = jalanWarga(w, w.rx, w.rz, 2.6, dt); if (balik === null) { w.pulang = false; w.ang = w.ang0; if (w.peran === 'lari') w.sudut = Math.atan2(w.rz - w.pusat[1], w.rx - w.pusat[0]); } else { sudutTujuan = balik; gerak = true; }
      }
      else if (w.peran === 'tani') {
        if (w.tunggu > 0) { w.tunggu -= dt; M.rk.rotation.x = M.lk.rotation.x = -0.9 + Math.sin(w.t * 5) * 0.5; }
        else {
          if (!w.tj) w.tj = tujuanWarga(w.zona);
          balik = jalanWarga(w, w.tj[0], w.tj[1], w.kec, dt); if (balik === null) { w.tj = null; w.tunggu = 3 + Math.random() * 3; } else { sudutTujuan = balik; gerak = true; }
        }
      }
      else if (w.peran === 'jalan') {
        if (w.tunggu > 0) w.tunggu -= dt;
        else {
          if (!w.tj) { w.tj = tujuanWarga(w.zona); w.tmr = 0; }
          w.tmr += dt; balik = w.tmr > 9 ? null : jalanWarga(w, w.tj[0], w.tj[1], w.kec, dt);
          if (balik === null) { w.tj = null; w.tunggu = 1.5 + Math.random() * 3; } else { sudutTujuan = balik; gerak = true; }
        }
      } else if (w.peran === 'patroli') {
        var rt = w.rute[w.ri % w.rute.length]; tx = rt[0] - w.x; tz = rt[1] - w.z; d = Math.hypot(tx, tz);
        if (d < 0.8) w.ri++; else { balik = jalanWarga(w, rt[0], rt[1], w.kec, dt); if (balik !== null) { sudutTujuan = balik; gerak = true; } }
      } else if (w.peran === 'lari') {
        w.sudut += w.kec * dt; var nx = w.pusat[0] + Math.cos(w.sudut) * w.rad, nz = w.pusat[1] + Math.sin(w.sudut) * w.rad;
        sudutTujuan = Math.atan2(nx - w.x, nz - w.z); w.x = nx; w.z = nz; gerak = true;
      } else if (w.peran === 'latih') {
        var ph = w.t % 1.8; if (ph < 0.35) { M.rk.rotation.x = -1.7 + (ph / 0.35) * 2.5; if (ph > 0.17 && !w.pukul) { w.pukul = true; dummyAmp = 0.28; sfx('serang'); } } else { M.rk.rotation.x = 0.2; w.pukul = false; }
      } else if (w.peran === 'jualan') {
        M.rk.rotation.x = w.gelSisa > 0 ? -2.3 + Math.sin(w.t * 7) * 0.5 : -0.25;
      }
      if (gerak) {
        dorongKeluar(w, 0.7); var ay = Math.sin(w.t * (w.peran === 'lari' || w.mode === 'lari' ? 14 : 8)) * 0.8; M.kk.rotation.x = ay; M.kn.rotation.x = -ay; M.lk.rotation.x = -ay; M.rk.rotation.x = ay;
    if (M.sikuL) { M.lututL.rotation.x = Math.max(0, -ay) + 0.05; M.lututR.rotation.x = Math.max(0, ay) + 0.05; M.sikuL.rotation.x = M.sikuR.rotation.x = -0.25 - Math.abs(ay) * 0.4; }
      } else {
        M.kk.rotation.x = M.kn.rotation.x = M.lk.rotation.x = 0;
        if (w.peran !== 'latih' && w.peran !== 'jualan' && !(w.peran === 'tani' && w.tunggu > 0)) { M.rk.rotation.x = Math.sin(w.t * 1.6) * 0.06; M.lk.rotation.x = 0; }
        if (w.hadapPemain && dP < 7 && !w.mode && !w.teman) { var sp = Math.atan2(P.x - w.x, P.z - w.z), sl = ((sp - w.ang + Math.PI * 3) % (Math.PI * 2)) - Math.PI; w.ang += sl * Math.min(1, dt * 6); }
      }
      if (sudutTujuan !== null) { var sel = ((sudutTujuan - w.ang + Math.PI * 3) % (Math.PI * 2)) - Math.PI; w.ang += sel * Math.min(1, dt * 8); }
      if (w.mode === 'lari') { M.lk.rotation.x = -2.6 + Math.sin(w.t * 16) * 0.5; M.rk.rotation.x = -2.6 - Math.sin(w.t * 16) * 0.5; }
      else if (w.mode === 'sembunyi' || w.mode === 'takut') { M.lk.rotation.x = M.rk.rotation.x = -2.8 + Math.sin(w.t * 22) * 0.12; }
      else if (w.mode === 'lawan' || w.mode === 'siaga') { w.ayun = Math.max(0, w.ayun - dt); M.rk.rotation.x = w.ayun > 0 ? -1.9 + Math.sin(w.ayun / 0.35 * Math.PI) * -0.4 : -0.9; }
      M.akar.scale.y = w.skalaY * (w.mode === 'sembunyi' || w.mode === 'takut' ? 0.72 : 1);
      if (w.k && w.k !== 'guild') w.y = tinggiDi(w.x, w.z);
      M.akar.position.set(w.x, w.y, w.z); M.akar.rotation.y = w.ang;
      // gelembung ucapan
      if (w.gel && !w.mode && !w.teman && dP < 16) { w.gelT -= dt; if (w.gelT <= 0) { w.gelT = 5 + Math.random() * 5; w.gelSisa = 3.2; if (!w.gelEl) { w.gelEl = dom('div', 'gelembung'); lapisan.appendChild(w.gelEl); } w.gelEl.textContent = w.gel[Math.floor(Math.random() * w.gel.length)]; } }
      if (w.gelSisa > 0 && w.gelEl) {
        w.gelSisa -= dt; var pp = proyeksi(new THREE.Vector3(w.x, w.y + w.tinggi + 0.5, w.z));
        if (pp && dP < (w.mode ? 34 : 20)) { w.gelEl.style.display = 'block'; w.gelEl.style.transform = 'translate(' + pp.x + 'px,' + pp.y + 'px) translate(-50%,-100%)'; } else w.gelEl.style.display = 'none';
      } else hapusGel(w);
    });
  }
  function hapusGel(w) { if (w.gelEl) w.gelEl.style.display = 'none'; w.gelSisa = 0; }
  function hadapi(e, x, z, dt) { var ta = Math.atan2(-(x - e.x), -(z - e.z)); var sel = ((ta - e.hadap + Math.PI * 3) % (Math.PI * 2)) - Math.PI; e.hadap += sel * Math.min(1, dt * 10); }
  function gerakKe(e, x, z, kec, dt) { var dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz) || 1; e.x += dx / d * kec * dt; e.z += dz / d * kec * dt; hadapi(e, x, z, dt); }
  // monster biasa setara dengan pemain: tahan sekitar 7 pukulan dan tiap pukulannya sekitar 9% nyawa maksimum (peringkat tinggi lebih kuat)
  var SETARA_PUKULAN = 7, SETARA_SAKIT = 0.09;
  function faktorRank(t) { var i = URUT_R.indexOf(t.rank); return 0.8 + 0.08 * Math.max(0, i); }
  function hpSetara(t) { var kr = Math.min(100, (S && S.krit) || 0) / 100; return (P.dmg || P.dmgD || 16) * (1 + kr * (critKali() - 1)) * SETARA_PUKULAN * faktorRank(t) * (t.elit ? 2 : 1); }
  var NAGA_SAKIT = { S: 0.3, SS: 0.38, SPESIAL: 0.38 };
  function seranganM(e) {
    var dasar = e.t.serangan * mulDmg();
    // naga raksasa: sekali kena minimal sekian bagian darah penuh, zirah hanya meredam setengahnya
    var naga = e.t.bos && e.t.bentuk === 'naga' && NAGA_SAKIT[e.t.rank];
    if (naga) return Math.max(dasar, P.hpMax * naga * (1 + defTotal() / 200));
    return e.t.bos ? dasar : Math.max(dasar, P.hpMax * SETARA_SAKIT * faktorRank(e.t) * (e.t.elit ? 1.3 : 1));
  }
  function mulDmg() { return KERAS_ATK * multMusuh * (1 + (tahap - 1) * 0.08) * (1 + ((P ? P.lv : 1) - 1) * 0.2) * (malamKah() ? 1.3 : 1); }
  function tembak(e) {
    if (Math.hypot(e.x - P.x, e.z - P.z) < 35) sfx('j_tembak');
    var sudut = e.t.bos ? [-0.32, 0, 0.32] : [0], i;
    for (i = 0; i < sudut.length; i++) {
      var m = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), new THREE.MeshBasicMaterial({ color: warnaHex(e.t.warna) })); m.position.set(e.x, 1.6 * Math.min(e.t.ukuran, 2), e.z); scene.add(m);
      var TGt = e.tgt || P, dx = TGt.x - e.x, dz = TGt.z - e.z, d = Math.hypot(dx, dz) || 1, c = Math.cos(sudut[i]), sn = Math.sin(sudut[i]), ux = (dx * c - dz * sn) / d, uz = (dx * sn + dz * c) / d;
      peluru.push({ mesh: m, vx: ux * 13, vz: uz * 13, umur: 3, dmg: seranganM(e), h: m.position.y }); if (tuan()) siarPel(e.x, e.z, m.position.y, ux * 13, uz * 13, warnaHex(e.t.warna));
    }
  }
  function panggil(e) {
    sfx('skill'); gelombang(e.x, e.z, 5, 0xd946ef); partikel(e.x, 1, e.z, 12, 0xd946ef);
    if (musuh.filter(function (q) { return !q.t.bos && !q.mati && !q.sarang; }).length >= 10) return;
    for (var i = 0; i < 2; i++) { var n = munculMusuh(false); if (!n) break; n.x = e.x + rnd(-4, 4); n.z = e.z + rnd(-4, 4); n.keadaan = 'kejar'; n.m.akar.position.set(n.x, 0, n.z); }
  }

  // ---------- telur naga & naga tunggangan ----------
  var TELUR_BUTUH = 100, TUNGGU_S = 30 * 60000, TUNGGU_SS = 60 * 60000, NAGA_MAKS = 12, TINGGI_TERBANG = 11, DUDUK = 1.4;
  var NAGA_TG = {
    es: { nama: 'Naga Es', warna: '#6fc3ea', uk: 3.6, kuat: 1.6, napas: [0xffffff, 0xbfefff, 0x7dd3fc] },
    api: { nama: 'Naga Api', warna: '#ff5a14', uk: 3.6, kuat: 1.6, napas: [0xffe066, 0xff8c1a, 0xff3b1a] },
    bumi: { nama: 'Naga Bumi', warna: '#80683a', uk: 3.6, kuat: 1.6, napas: [0xcbbd8a, 0x80683a, 0x5f7a2a] },
    raja: { nama: 'Raja Naga', warna: '#ab2626', uk: 4.2, kuat: 2.2, ss: true, napas: [0xffd23f, 0xff3b1a, 0x8e1d1d] },
    hampa: { nama: 'Naga Kehampaan', warna: '#8a4aff', uk: 4.2, kuat: 2.2, ss: true, napas: [0xe9d5ff, 0x8a4aff, 0x3a1a5a] }
  };
  // bos naga -> [jenis telur, peluang]: tier S 25%, yang lebih kuat 5%
  var TELUR_BOS = { 'Naga Es Agung': ['es', 0.25], 'Naga Api Agung': ['api', 0.25], 'Naga Bumi Agung': ['bumi', 0.25], 'Raja Naga': ['raja', 0.05], 'Naga Kehampaan': ['hampa', 0.05] };
  var tunggang = null;
  function muatNaga(j) {
    var h = { t: [], p: 0 };
    (j && Array.isArray(j.t) ? j.t : []).slice(0, NAGA_MAKS).forEach(function (x) { if (x && NAGA_TG[x.j]) h.t.push({ j: x.j, k: Math.max(0, Math.min(TELUR_BUTUH, x.k | 0)), w: Math.min(Date.now(), +x.w || Date.now()), n: x.n ? 1 : 0 }); });
    h.p = Math.max(0, Math.min(h.t.length - 1, (j && j.p) | 0)); return h;
  }
  function sisaTunggu(x) { return Math.max(0, x.w + (NAGA_TG[x.j].ss ? TUNGGU_SS : TUNGGU_S) - Date.now()); }
  function menetas(x) { return !!x.n || (x.k >= TELUR_BUTUH && !sisaTunggu(x)); }
  function jamTunggu(ms) { var d = Math.ceil(ms / 1000); return Math.floor(d / 60) + ':' + ('0' + d % 60).slice(-2); }
  // telur menetas kalau monsternya cukup DAN waktunya sudah lewat (waktu tetap berjalan saat game ditutup)
  function cekMenetas() {
    var berubah = false;
    P.naga.t.forEach(function (x) { if (!x.n && menetas(x)) { x.n = 1; berubah = true; angkaDamage(P.x, 4.4, P.z, '🐣 ' + NAGA_TG[x.j].nama + ' menetas!', 'kritis'); sfx('naik'); } });
    if (berubah) simpanProgres();
  }
  function nagaDipilih() {
    var l = P.naga.t, x = l[P.naga.p], i;
    if (x && menetas(x)) return x;
    for (i = 0; i < l.length; i++) if (menetas(l[i])) { P.naga.p = i; return l[i]; }
    return null;
  }
  // dipanggil tiap monster mati: hitungan erami, lalu peluang telur baru
  function telurDariMusuh(e) {
    if (!P || !P.naga || modeAktif === 'harian' || modeAktif === 'mabar') return;
    var berubah = false;
    P.naga.t.forEach(function (x) {
      if (x.n || x.k >= TELUR_BUTUH) return; x.k++; berubah = true;
      if (x.k % 25 === 0) angkaDamage(P.x, 4.4, P.z, '🥚 ' + x.k + '/' + TELUR_BUTUH, 'sembuh');
    });
    var d = e.t.bos && TELUR_BOS[e.t.nama];
    if (d && P.naga.t.length < NAGA_MAKS && Math.random() < d[1]) {
      P.naga.t.push({ j: d[0], k: 0, w: Date.now(), n: 0 }); berubah = true;
      angkaDamage(e.x, 5.4, e.z, '🥚 Telur ' + NAGA_TG[d[0]].nama + '!', 'kritis'); sfx('naik'); partikel(e.x, 1.5, e.z, 24, warnaHex(NAGA_TG[d[0]].warna));
      angkaDamage(P.x, 3.6, P.z, 'Ketuk 🥚 untuk melihat telur', 'sembuh');
    }
    if (berubah) { simpanProgres(); cekMenetas(); }
  }
  function laranganNaik() {
    if (mabar) return 'Naga belum bisa dipakai saat mabar';
    if (dg) return 'Naga tidak bisa dipakai di dalam ruangan';
    if (dalamKota(P.x, P.z)) return 'Naga tidak boleh di dalam kota';
    return '';
  }
  function naikNaga() {
    if (status !== 'MAIN' || P.mati || P.beku > 0) return;
    var x = nagaDipilih(); if (!x) { angkaDamage(P.x, 3, P.z, 'Belum ada naga yang menetas', 'sakit'); return; }
    var alasan = laranganNaik(); if (alasan) { angkaDamage(P.x, 3, P.z, alasan, 'sakit'); return; }
    var model = buatBosVox(x.j, NAGA_TG[x.j].uk); scene.add(model.akar);
    tunggang = { j: x.j, m: model, cd: 0, sembur: 0, t: 0, bayangY: model.akar.children[1] ? model.akar.children[1].position.y : 0 };
    P.tahan = false; P.terjun = false; P.tanah = false; P.vy = 0; sfx('naik'); partikel(P.x, 1.5, P.z, 20, warnaHex(NAGA_TG[x.j].warna)); tombolNaga();
  }
  function turunNaga(alasan) {
    if (!tunggang) return;
    scene.remove(tunggang.m.akar); tunggang = null; masuk.serang = false;
    P.tanah = false; P.vy = 0; P.gy = tinggiDi(P.x, P.z); P.kebal = Math.max(P.kebal, 0.8);
    if (alasan) angkaDamage(P.x, 3.4, P.z, alasan, 'sakit');
    tombolNaga();
  }
  function semburNaga() {
    var g = tunggang; if (!g || g.cd > 0 || status !== 'MAIN' || P.mati || P.beku > 0) return;
    if (P.sta < 10) { P.staKosong = 0.45; return; } P.sta -= 10; P.staT = 0.7;
    var d = NAGA_TG[g.j], fx = -Math.sin(kamera.yaw), fz = -Math.cos(kamera.yaw), bidik = null, bj = 1e9;
    musuh.forEach(function (e) { if (e.mati) return; var dx = e.x - P.x, dz = e.z - P.z, r = Math.hypot(dx, dz) || 1; if (r < 24 && (dx * fx + dz * fz) / r > 0.7 && r < bj) { bj = r; bidik = e; } });
    if (bidik) { fx = (bidik.x - P.x) / (bj || 1); fz = (bidik.z - P.z) / (bj || 1); }
    P.hadap = Math.atan2(-fx, -fz); g.cd = 0.9; g.sembur = 0.5;
    var mulut = new THREE.Vector3(P.x + fx * 3, (P.gy || 0) + P.y + 1, P.z + fz * 3); if (g.m.mulut) { g.m.akar.updateMatrixWorld(true); g.m.mulut.getWorldPosition(mulut); }
    gambarNapas({ x: mulut.x, y: mulut.y, z: mulut.z, bx: P.x, bz: P.z, ux: fx, uz: fz, es: g.j === 'es' ? 1 : 0, w: d.napas }); sfx('skill'); sfx('api'); getar(30);
    musuh.slice().forEach(function (e) {
      if (e.mati) return; var dx = e.x - P.x, dz = e.z - P.z, r = Math.hypot(dx, dz) || 1;
      if (r < 24 + e.t.ukuran && (r < 5 || (dx * fx + dz * fz) / r > 0.85)) lukai(e, P.dmg * d.kuat, 6);
    });
  }
  function perbaruiNaga(dt) {
    cekMenetas();
    if (tunggang) {
      var alasan = laranganNaik();
      if (P.mati) turunNaga(''); else if (alasan) turunNaga(alasan);
    }
    if (tunggang) {
      var g = tunggang, a = g.m.akar; g.t += dt; g.cd -= dt; g.kepak = (g.kepak || 0) - dt; if (g.kepak <= 0) { g.kepak = 0.85; suaraM('kepakBesar', 0.8); } g.sembur = Math.max(0, g.sembur - dt);
      a.position.set(P.x, (P.gy || 0) + P.y + Math.sin(g.t * 3.4) * 0.15, P.z); a.rotation.y = P.hadap + Math.PI;
      if (a.children[1]) a.children[1].position.y = g.bayangY - P.y;   // bayangan tetap di tanah
      if (g.m.khusus) g.m.khusus(g.t * 1.6, { fase: 0, jalan: 0, ancang: 0, pukul: g.sembur > 0 ? 0.5 : 0 });
    }
    tombolNaga();
  }
  var kunciTombolNaga = '';
  function tombolNaga() {
    var n = $('btn-naik'), k = $('btn-telur'); if (!n || !k || !P || !P.naga) return;
    var ada = P.naga.t.some(menetas), tampakN = !!tunggang || (ada && !laranganNaik()), kunci = [tampakN, !!tunggang, P.naga.t.length].join();
    if (kunci === kunciTombolNaga) return; kunciTombolNaga = kunci;
    n.style.display = tampakN ? 'flex' : 'none'; n.innerHTML = tunggang ? '⬇<small>Turun</small>' : '🐉<small>Naik</small>';
    $('btn-serang').innerHTML = tunggang ? '🔥<small>Sembur</small>' : '⚔<small>Serang</small>';
    k.style.display = P.naga.t.length ? 'flex' : 'none';
    // tombol yang tidak berfungsi saat menunggang disamarkan
    ['btn-lompat', 'btn-skill', 'btn-sk0', 'btn-sk1', 'btn-sk2', 'btn-sk3'].forEach(function (id) { var e = $(id); if (e) e.style.opacity = tunggang ? '0.2' : ''; });
  }
  var jamKandang = 0;
  function tutupKandang() { clearInterval(jamKandang); var l = $('layar-naga'); if (l) l.remove(); if (status === 'MENU') { status = 'MAIN'; terakhir = performance.now(); } }
  function bukaKandang() {
    if ($('layar-naga')) { tutupKandang(); return; }
    if (status !== 'MAIN') return; status = 'MENU'; masuk.x = masuk.y = 0; masuk.serang = false;
    var l = document.createElement('div'); l.id = 'layar-naga'; l.className = 'layar'; l.style.cssText = 'justify-content:flex-start;overflow-y:auto;touch-action:pan-y;pointer-events:auto';
    function el(tag, teks, css, induk) { var e = document.createElement(tag); e.textContent = teks; if (css) e.style.cssText = css; (induk || l).appendChild(e); return e; }
    function gambar() {
      l.innerHTML = ''; el('h1', '🐉 Kandang Naga'); el('p', 'Telur menetas setelah ' + TELUR_BUTUH + ' monster dikalahkan dan waktu tunggunya habis (S 30 menit, SS 60 menit).'); cekMenetas();
      P.naga.t.forEach(function (x, i) {
        var d = NAGA_TG[x.j], siap = menetas(x), pakai = siap && i === P.naga.p;
        var b = el('button', (siap ? '🐉 ' : '🥚 Telur ') + d.nama + (siap ? (pakai ? ' ✔ dipilih' : ' — pilih') : ' ⚔ ' + x.k + '/' + TELUR_BUTUH + (sisaTunggu(x) ? ' · ⏳ ' + jamTunggu(sisaTunggu(x)) : ' · ⏳ ✔')), 'flex:none;width:min(300px,90%);padding:11px;border-radius:11px;border:2px solid ' + d.warna + ';background:' + (pakai ? '#3b3170' : '#161c2e') + ';color:#fff;font-weight:700;font-size:14px;touch-action:pan-y');
        b.disabled = !siap; b.onclick = function () { if (tunggang) { turunNaga(''); } P.naga.p = i; simpanProgres(); gambar(); };
      });
      var t = el('button', 'TUTUP'); t.className = 'btn'; t.style.flex = 'none'; t.onclick = tutupKandang;
    }
    gambar(); kotak.appendChild(l);
    jamKandang = setInterval(function () { if (!l.isConnected) { clearInterval(jamKandang); return; } if (P.naga.t.some(function (x) { return !x.n; })) { var y = l.scrollTop; gambar(); l.scrollTop = y; } }, 1000);
  }
  function buatTombolNaga() {
    var n = document.createElement('div'); n.className = 'tbl'; n.id = 'btn-naik'; n.style.cssText = 'right:14px;top:60px;width:52px;height:52px;background:rgba(168,85,247,.5);display:none'; kotak.appendChild(n);
    var k = document.createElement('div'); k.className = 'ikon'; k.id = 'btn-telur'; k.textContent = '🥚'; k.style.display = 'none'; k.style.pointerEvents = 'auto'; $('atas-kanan').appendChild(k);
    pasangTombol('btn-naik', function () { if (tunggang) turunNaga(''); else naikNaga(); });
    pasangTombol('btn-telur', bukaKandang);
  }
  // ---------- simpan progres & tantangan harian ----------
  var pilihPeta = DASAR_PETA, pilihSenjata = senjataAktif, pilihKar = KAR_DASAR;
  function kunciSimpan() { return 'niko-rpg-sv-' + String(C.judul).slice(0, 30); }
  function muatProgres() { try { var v = JSON.parse(localStorage.getItem(kunciSimpan()) || 'null'); return v && v.lv > 0 ? v : null; } catch (e) { return null; } }
  function simpanProgres() {
    if (modeAktif === 'harian' || modeAktif === 'mabar' || !P) return;
    try { localStorage.setItem(kunciSimpan(), JSON.stringify({ buku: P.buku, lv: P.lv, xp: Math.round(P.xp), xpNext: P.xpNext, hpMax: P.hpD, dmg: P.dmgD, hpD: P.hpD, dmgD: P.dmgD, peta: petaAktif, senjata: senjataDasar, kar: karAktif, koin: P.koin, tas: P.tas, pakai: P.pakai, jurus: P.jurusBeli, misi: P.misi, dgJeda: P.dgJeda, dgKali: P.dgKali, misiSelesai: P.misiSelesai, papan: P.papan, gelar: P.gelar, kunj: P.kunj, kuburan: P.kuburan, hari: hariKe, rmBeli: P.rmBeli, alok: P.alok, naga: P.naga })); } catch (e) { }
  }
  function infoHarian() {
    var d = new Date(), tgl = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(), h = 0, i, str = tgl + C.judul;
    for (i = 0; i < str.length; i++) h = (Math.imul(h, 31) + str.charCodeAt(i)) | 0;
    var r = benih(h), pk = BIOMA, sk = Object.keys(SENJATA);
    return { tgl: tgl, seed: h, peta: pk[Math.floor(r() * pk.length)], senjata: sk[Math.floor(r() * sk.length)] };
  }
  // ---------- alur permainan ----------
  // tiap kelas hanya memegang senjatanya sendiri, di semua mode
  function kunciSenjataKarakter() { var w = KARAKTER[karAktif] && KARAKTER[karAktif].w; if (w) senjataAktif = senjataDasar = w.senjata; }
  function pasangProgres(sv) {
      P.lv = sv.lv; P.xp = sv.xp || 0; P.xpNext = sv.xpNext || 40; P.hpD = sv.hpD || sv.hpMax || 100; P.dmgD = sv.dmgD || sv.dmg || 16; P.koin = Math.max(0, sv.koin | 0); P.alok = muatPoin(sv.alok); P.naga = muatNaga(sv.naga);
      (Array.isArray(sv.tas) ? sv.tas : []).forEach(function (x) { if (x && KAT[x.id] && P.tas.length < TAS_MAKS && adaTas(x.id) < 0) P.tas.push({ id: x.id, jml: KAT[x.id].jenis === 'ramuan' ? Math.max(1, Math.min(99, x.jml | 0)) : 1 }); });
      P.misi = muatMisi(sv.misi); P.misiSelesai = sv.misiSelesai | 0; P.buku = muatBuku(sv.buku); P.papan = sv.papan && Array.isArray(sv.papan.ids) ? sv.papan : null; P.gelar = Array.isArray(sv.gelar) ? sv.gelar.slice(0, 20).map(String) : []; hariKe = sv.hari | 0; P.rmBeli = sv.rmBeli && typeof sv.rmBeli === 'object' ? { hari: sv.rmBeli.hari | 0, n: Math.max(0, sv.rmBeli.n | 0) } : null; P.kunj = sv.kunj && typeof sv.kunj === 'object' ? sv.kunj : {}; P.kuburan = sv.kuburan && sv.kuburan.x !== undefined ? sv.kuburan : null; pasangKuburan(); P.dgJeda = muatJeda(sv.dgJeda); P.dgKali = sv.dgKali && typeof sv.dgKali === 'object' ? sv.dgKali : {};
      if (sv.jurus) Object.keys(JURUS).forEach(function (k) { if (sv.jurus[k]) P.jurusBeli[k] = true; });
      var pk = sv.pakai || {}; URUT_SLOT.forEach(function (sl) { var b = KAT[pk[sl]]; if (b && b.jenis === sl && adaTas(b.id) < 0) P.pakai[sl] = b.id; });
      hitungStat(); P.hp = P.hpMax; pasangPenampilan(); P.en = P.enMax; musuh.forEach(function (e) { var k = (1 + (P.lv - 1) * 0.12) * KERAS_HP; if (!e.t.bos) { e.hp = e.hpMax = Math.max(e.t.hp * k, hpSetara(e.t)); } }); perbaruiHud();
  }
  function mulai(mode) {
    modeAktif = (typeof mode === 'string') ? mode : 'baru'; multMusuh = 1; multBos = 1;
    var sv = modeAktif === 'lanjut' ? muatProgres() : null; if (modeAktif === 'lanjut' && !sv) modeAktif = 'baru';
    if (modeAktif === 'harian') { var h = infoHarian(); tanggal = h.tgl; rng = benih(h.seed); petaAktif = petaKunci || h.peta; senjataAktif = h.senjata; multMusuh = 1.2; multBos = 1.3; }
    else { rng = Math.random; petaAktif = petaKunci || (sv && PETA_PILIH[sv.peta] ? sv.peta : pilihPeta); senjataAktif = sv && SENJATA[sv.senjata] ? sv.senjata : pilihSenjata; }
    senjataDasar = senjataAktif; karAktif = sv ? (KARAKTER[sv.kar] ? sv.kar : 'cowok-' + kodeKelas(sv.senjata)) : pilihKar;
    kunciSenjataKarakter();
    dunSeed = modeAktif === 'harian' ? infoHarian().seed : ((Math.random() * 1e9) | 0);
    reset(); bangunDunia();
    if (sv) pasangProgres(sv);
    status = 'MAIN'; tampil('layar-judul', false); tampil('layar-jeda', false); tampil('layar-akhir', false); tampil('dialog', false); sfx('klik'); hitungStat(); P.en = P.enMax; terakhir = performance.now(); if (modeAktif === 'baru') tutorial(); terapkanTata();
  }
  function akhir(menang) {
    if (dg && !menang) { keluarDungeon(true); return; }
    if (modeAktif === 'mabar' && !menang) { mabarBangkit(); return; }
    if (!menang && (modeAktif === 'baru' || modeAktif === 'lanjut')) { bangkitDariKuburan(); return; }
    status = menang ? 'MENANG' : 'KALAH'; kirimSkor(); tampil('layar-akhir', true); if (menang) simpanProgres();
    $('akhir-judul').textContent = menang ? 'KAMU MENANG!' : 'KAMU TUMBANG'; $('akhir-teks').textContent = 'Skor: ' + skor + '  •  Level ' + P.lv + '  •  Tahap ' + tahap + '  •  Musuh dikalahkan: ' + kill;
    try {
      var harian = modeAktif === 'harian', kunci = (harian ? 'niko-rpg-h-' + tanggal + '-' : 'niko-rpg-') + String(C.judul).slice(0, 30), ter = +localStorage.getItem(kunci) || 0;
      if (skor > ter) localStorage.setItem(kunci, skor); $('akhir-rekor').textContent = (harian ? 'Rekor tantangan hari ini: ' : 'Skor tertinggi: ') + Math.max(skor, ter);
    } catch (e) { $('akhir-rekor').textContent = ''; }
  }
  function tutorial() {
    try { if (localStorage.getItem('niko-rpg-tuto')) return; localStorage.setItem('niko-rpg-tuto', '1'); } catch (e) { return; }
    ['Selamat datang! Geser layar kiri untuk berjalan, tombol ⚔ Serang untuk menyerang.', 'Stamina (bar hijau) terkuras saat menyerang dan menghindar, jadi atur ritme seranganmu.', 'Bicara dengan Tetua Desa 💬 untuk memulai misi. Toko, guild, dan penyembuh ada di kota.', 'Di luar kota ada gerbang bercahaya: itu pintu Dungeon dengan 5 tingkat kesulitan. Kalahkan bosnya untuk jarahan besar!'].forEach(function (tk, i) {
      setTimeout(function () { if (status !== 'MAIN' || mabar) return; $('dialog-nama').textContent = '💡 Tips'; $('dialog-teks').textContent = tk; tampil('dialog', true); clearTimeout(bicara.t); bicara.t = setTimeout(function () { tampil('dialog', false); }, 5000); }, 3000 + i * 6000);
    });
  }
  function terapkanSetel() {
    kamera.jarak = JARAKK[setel.jarak].f;
    var st = $('gaya-setel'); if (!st) { st = document.createElement('style'); st.id = 'gaya-setel'; document.head.appendChild(st); }
    st.textContent = '';
    terapkanTata();
  }
  var TATA = [['btn-serang', 'Serang'], ['btn-lompat', 'Lompat'], ['btn-hindar', 'Hindar'], ['btn-tahan', 'Tahan'], ['btn-skill', 'Jurus'], ['btn-sk0', 'Skill 1'], ['btn-sk1', 'Skill 2'], ['btn-sk2', 'Skill 3'], ['btn-sk3', 'Skill 4'], ['btn-bicara', 'Bicara'], ['btn-naik', 'Naga'], ['btn-ramuan', 'Ramuan'], ['btn-ramuan2', 'Ramuan 2'], ['btn-ramuan3', 'Ramuan 3'], ['peta-mini', 'Peta'], ['bar-bawah', 'Bar nyawa'], ['joy-petunjuk', 'Joystick']];
  var tata = {}, editTata = false;
  try { var tt = JSON.parse(localStorage.getItem('niko-rpg-tata')) || {}; TATA.forEach(function (a) { var v = tt[a[0]]; if (v) tata[a[0]] = { x: Math.max(-1, Math.min(1, +v.x || 0)), y: Math.max(-1, Math.min(1, +v.y || 0)), s: Math.max(0.6, Math.min(1.8, +v.s || 1)) }; }); } catch (e) { }
  function ukuranTata(id) { return (tata[id] ? tata[id].s : 1) * (id.indexOf('btn-') === 0 ? TOMBOL[setel.tombol].f : 1); }
  function terapkanTata() {   // geser disimpan sebagai bagian dari lebar/tinggi layar supaya pas di layar apa pun
    TATA.forEach(function (a) {
      var e = $(a[0]); if (!e) return; var v = tata[a[0]];
      e.style.translate = v ? (v.x * kotak.clientWidth) + 'px ' + (v.y * kotak.clientHeight) + 'px' : '';
      e.style.scale = String(ukuranTata(a[0]));
    });
    var j = $('joy'); if (j) j.style.scale = String(ukuranTata('joy-petunjuk'));
  }
  window.addEventListener('resize', function () { setTimeout(terapkanTata, 100); });
  function aturTata() {
    var lapis = document.createElement('div'); lapis.id = 'atur-tata';
    lapis.style.cssText = 'position:absolute;inset:0;z-index:30;touch-action:none;background:rgba(5,8,16,.25)';
    var bingkai = document.createElement('div'); bingkai.style.cssText = 'position:absolute;border:2px dashed #ffd166;border-radius:10px;pointer-events:none;display:none'; lapis.appendChild(bingkai);
    var bilah = document.createElement('div'); bilah.style.cssText = 'position:absolute;left:50%;top:6px;transform:translateX(-50%);display:flex;gap:6px;align-items:center;background:rgba(5,8,16,.92);border:1px solid rgba(255,255,255,.3);border-radius:12px;padding:6px 8px;white-space:nowrap';
    var nama = document.createElement('span'); nama.style.cssText = 'min-width:96px;font-size:12px;font-weight:700;color:#ffd166'; nama.textContent = 'Geser tombol'; bilah.appendChild(nama);
    var pilih = null, seret = null;
    function isi(id) { return tata[id] || (tata[id] = { x: 0, y: 0, s: 1 }); }
    function tandai() {
      if (!pilih) { bingkai.style.display = 'none'; return; }
      var r = $(pilih[0]).getBoundingClientRect(), k = kotak.getBoundingClientRect();
      bingkai.style.display = 'block'; bingkai.style.left = (r.left - k.left - 4) + 'px'; bingkai.style.top = (r.top - k.top - 4) + 'px'; bingkai.style.width = (r.width + 4) + 'px'; bingkai.style.height = (r.height + 4) + 'px';
      nama.textContent = pilih[1] + ' ' + Math.round(isi(pilih[0]).s * 100) + '%';
    }
    function simpan() { try { localStorage.setItem('niko-rpg-tata', JSON.stringify(tata)); } catch (e) { } }
    function tombol(teks, fn) { var b = document.createElement('button'); b.textContent = teks; b.style.cssText = 'min-width:36px;padding:7px 10px;border-radius:9px;border:0;background:#4338ca;color:#fff;font-weight:800;font-size:13px'; b.addEventListener('pointerdown', function (e) { e.stopPropagation(); }); b.onclick = fn; bilah.appendChild(b); }
    function besar(d) { if (!pilih) return; var v = isi(pilih[0]); v.s = Math.max(0.6, Math.min(1.8, Math.round((v.s + d) * 10) / 10)); terapkanTata(); tandai(); simpan(); }
    tombol('−', function () { besar(-0.1); }); tombol('+', function () { besar(0.1); });
    tombol('Reset', function () { tata = {}; pilih = null; nama.textContent = 'Geser tombol'; terapkanTata(); tandai(); simpan(); });
    tombol('Selesai', tutup); lapis.appendChild(bilah); bilah.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    lapis.addEventListener('pointerdown', function (e) {
      e.preventDefault(); var kena = null, luas = 1e9;
      TATA.forEach(function (a) { var el = $(a[0]); if (!el) return; var r = el.getBoundingClientRect(); if (r.width && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom && r.width * r.height < luas) { kena = a; luas = r.width * r.height; } });
      if (!kena) return; pilih = kena; var v = isi(kena[0]), r = $(kena[0]).getBoundingClientRect(), k = kotak.getBoundingClientRect();
      seret = { id: e.pointerId, x: e.clientX, y: e.clientY, vx: v.x, vy: v.y, cx: r.left + r.width / 2 - k.left, cy: r.top + r.height / 2 - k.top };
      try { lapis.setPointerCapture(e.pointerId); } catch (er) { } tandai();
    });
    lapis.addEventListener('pointermove', function (e) {
      if (!seret || e.pointerId !== seret.id) return; var v = isi(pilih[0]), W = kotak.clientWidth, H = kotak.clientHeight;
      var dx = Math.max(16 - seret.cx, Math.min(W - 16 - seret.cx, e.clientX - seret.x)), dy = Math.max(16 - seret.cy, Math.min(H - 16 - seret.cy, e.clientY - seret.y));
      v.x = seret.vx + dx / W; v.y = seret.vy + dy / H; terapkanTata(); tandai();
    });
    function lepas() { if (seret) { seret = null; simpan(); } }
    lapis.addEventListener('pointerup', lepas); lapis.addEventListener('pointercancel', lepas);
    var bc = $('btn-bicara'), bcSembunyi = bc.classList.contains('sembunyi'); bc.classList.remove('sembunyi');
    $('layar-setel').classList.add('sembunyi'); $('layar-jeda').classList.add('sembunyi'); editTata = true; kotak.appendChild(lapis); gambarPetaMini(); terapkanTata();
    function tutup() { editTata = false; lapis.remove(); if (bcSembunyi) bc.classList.add('sembunyi'); if (status === 'JEDA') { $('layar-jeda').classList.remove('sembunyi'); $('layar-setel').classList.remove('sembunyi'); } gambarPetaMini(); }
    aturTata.tutup = tutup;
  }
  (function () {   // tombol & layar Pengaturan di menu jeda
    function el(tag, kelas, teks) { var e = document.createElement(tag); if (kelas) e.className = kelas; if (teks !== undefined) e.textContent = teks; return e; }
    var buka = el('button', 'btn', '⚙ PENGATURAN'); buka.id = 'btn-setel'; $('layar-jeda').appendChild(buka);
    var lay = el('div', 'layar sembunyi'); lay.id = 'layar-setel'; kotak.appendChild(lay);
    lay.style.cssText = 'justify-content:flex-start;gap:6px;overflow-y:auto;padding:12px;z-index:22;background:rgba(5,8,16,.94);touch-action:pan-y';
    function gambar() {
      var gulir = lay.scrollTop; lay.innerHTML = '';
      function judul(t) { var h = el('div', null, t); h.style.cssText = 'font-weight:800;color:#ffd166;margin-top:4px'; lay.appendChild(h); }
      function baris(nama, pilihan, kini, ubah) {
        var r = el('div'); r.style.cssText = 'display:flex;align-items:center;gap:6px;width:100%;max-width:420px;touch-action:pan-y';
        var n = el('span', null, nama); n.style.cssText = 'flex:1;text-align:left;font-size:13px'; r.appendChild(n);
        Object.keys(pilihan).forEach(function (k) {
          var b = el('button', null, pilihan[k].nama); b.dataset.k = k;
          b.style.cssText = 'min-width:68px;padding:7px 8px;border-radius:9px;border:2px solid ' + (k === kini ? '#ffd166' : 'rgba(255,255,255,.2)') + ';background:' + (k === kini ? '#4338ca' : 'rgba(255,255,255,.08)') + ';color:#fff;font-weight:700;font-size:12px;touch-action:pan-y';
          b.onclick = function () { ubah(k); gambar(); }; r.appendChild(b);
        });
        lay.appendChild(r);
      }
      function atur(kunci) { return function (k) { setel[kunci] = k; try { localStorage.setItem('niko-rpg-setel', JSON.stringify(setel)); } catch (e) { } terapkanSetel(); }; }
      judul('Grafik');
      baris('Kualitas', GRAFIK, grafik, function (k) { grafik = k; try { localStorage.setItem('niko-rpg-grafik', k); } catch (e) { } pasangGrafik(); });
      baris('Jarak pandang', PANDANG, setel.pandang, atur('pandang'));
      baris('Jarak kamera', JARAKK, setel.jarak, atur('jarak'));
      judul('Kontrol');
      baris('Kepekaan kamera', PEKA, setel.peka, atur('peka'));
      baris('Balik kamera atas-bawah', YATIDAK, setel.balik, atur('balik'));
      baris('Ukuran tombol', TOMBOL, setel.tombol, atur('tombol'));
      var at = el('button', 'btn', '✥ ATUR POSISI & UKURAN TOMBOL'); at.id = 'btn-atur'; at.style.cssText = 'flex-shrink:0;padding:9px 16px;font-size:13px'; at.onclick = aturTata; lay.appendChild(at);
      judul('Suara');
      baris('Efek suara', YATIDAK, sfxNyala ? 'ya' : 'tidak', function (k) { sfxNyala = k === 'ya'; $('btn-suara').textContent = sfxNyala ? '🔊' : '🔇'; });
      baris('Musik latar', YATIDAK, musikNyala ? 'ya' : 'tidak', function (k) { musikNyala = k === 'ya'; try { localStorage.setItem('niko-rpg-musik', musikNyala ? '1' : '0'); } catch (e) { } });
      var t = el('button', 'btn', '← KEMBALI'); t.style.flexShrink = '0'; t.onclick = function () { lay.classList.add('sembunyi'); }; lay.appendChild(t);
      lay.scrollTop = gulir;
    }
    buka.addEventListener('click', function () { lay.scrollTop = 0; gambar(); lay.classList.remove('sembunyi'); });
    terapkanSetel();
  })();
  // ---------- buku histori monster: apa yang sudah dan belum pernah dibunuh ----------
  function muatBuku(j) { var h = {}; if (j && typeof j === 'object') Object.keys(j).slice(0, 600).forEach(function (k) { var n = j[k] | 0; if (n > 0) h[String(k).slice(0, 60)] = n; }); return h; }
  function catatBuku(nama) {
    if (!P) return; var k = String(nama).replace(/^Elit /, ''), buku = P.buku || (P.buku = {});
    var baru = !buku[k]; buku[k] = (buku[k] || 0) + 1;
    if (baru) { angkaDamage(P.x, 4.4, P.z, '📖 Tercatat di buku: ' + k, 'kritis'); simpanProgres(); }
  }
  function daftarBuku() {
    var ada = {}, kelompok = [];
    function isi(judul, nama) { var l = nama.filter(function (n) { if (!n || Object.prototype.hasOwnProperty.call(ada, n)) return false; ada[n] = 1; return true; }); if (l.length) kelompok.push({ judul: judul, nama: l }); }
    function ambil(t) { return t.nama; }
    var bioma = { hutan: 'Hutan', desa: 'Desa', gua: 'Gua', kastil: 'Kastil', gurun: 'Gurun', salju: 'Salju', rawa: 'Rawa', tercemar: 'Tanah Tercemar' };
    isi('Bos Dunia', BOS_BARU.filter(function (b) { return !b.bukanBos; }).map(ambil));
    isi('Naga Rank SS', NAGA_SS.map(function (d, i) { return tipeSS(i).nama; }));
    isi('Bos Samaran', SAMAR.map(function (d, i) { return tipeSamar(i).nama; }));
    isi('Monster Umum', ['Lizardman', 'Basilisk'].concat(TIPE.map(ambil)).concat(MINI_T.filter(function (t) { return t.nama !== 'Ular Hijau'; }).map(ambil)));
    Object.keys(FAUNA_DATA).forEach(function (bm) { isi('Monster ' + (bioma[bm] || bm), FAUNA_DATA[bm].m.map(function (a) { return a[0]; })); isi('Bos ' + (bioma[bm] || bm), FAUNA_DATA[bm].b.map(function (a) { return a[0]; })); });
    isi('Anak Buah Bos', BOS_BARU.map(function (b) { return b.anak && b.anak[0]; }));
    isi('Lainnya (misi dan lain-lain)', Object.keys(P.buku || {}));
    return kelompok;
  }
  // gambar monster untuk buku: model aslinya dipotret sekali lalu disimpan; yang belum dibunuh dihitamkan lewat CSS
  var fotoCache = {}, fotoMesin = null;
  function tipeBuku(n) {
    var i, bm, l;
    if (n === 'Lizardman') return tipeLizard(); if (n === 'Basilisk') return tipeBasilisk();
    for (i = 0; i < BOS_BARU.length; i++) if (BOS_BARU[i].nama === n) return tipeBos(i, 100, 10);
    for (i = 0; i < SAMAR.length; i++) if (tipeSamar(i).nama === n) return tipeSamar(i);
    for (i = 0; i < NAGA_SS.length; i++) if (tipeSS(i).nama === n) return tipeSS(i);
    l = TIPE.concat(MINI_T); for (i = 0; i < l.length; i++) if (l[i].nama === n) return l[i];
    for (bm in FAUNA_DATA) { l = roster(bm).m.concat(roster(bm).b); for (i = 0; i < l.length; i++) if (l[i].nama === n) return l[i]; }
    for (i = 0; i < BOS_BARU.length; i++) { var d = BOS_BARU[i].anak; if (d && d[0] === n) return jenis({ nama: d[0], warna: d[1], bentuk: d[2], hias: d[3], ukuran: UKR_M[d[2]] * 1.1, hp: 45, serangan: 7 }, false); }
    return jenis({ nama: n, warna: '#8a6fb0', bentuk: /serigala|anjing/i.test(n) ? 'serigala' : /laba/i.test(n) ? 'laba' : /naga/i.test(n) ? 'naga' : /ular/i.test(n) ? 'ular' : /golem/i.test(n) ? 'golem' : /slime/i.test(n) ? 'slime' : 'manusia', ukuran: 1, hp: 45, serangan: 7 }, false);
  }
  function fotoMonster(n) {
    if (n in fotoCache) return fotoCache[n];
    var url = '';
    try {
      if (!fotoMesin) {
        var r = new THREE.WebGLRenderer({ alpha: true, antialias: true }); r.setSize(128, 128); r.outputEncoding = renderer.outputEncoding;
        var sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xffffff, 0x666666, 1)); var mt = new THREE.DirectionalLight(0xffffff, 0.5); mt.position.set(3, 5, 4); sc.add(mt);
        fotoMesin = { r: r, sc: sc, cam: new THREE.PerspectiveCamera(30, 1, 0.1, 2000) };
      }
      var t = tipeBuku(n), m = buatMonster(t, !!t.bos), f = fotoMesin;
      if (m.khusus) m.khusus(0);
      if (m.akar.children[1]) m.akar.children[1].visible = false;   // tanpa bayangan lantai
      fotoMesin.sc.add(m.akar); m.akar.updateMatrixWorld(true);
      var kotak3 = new THREE.Box3(), satu = new THREE.Box3(), mx = new THREE.Matrix4();
      m.akar.children[0].traverseVisible(function (o) {   // model voxel memakai instance, jadi dihitung per balok
        if (!o.isMesh) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        for (var i = 0, j = o.isInstancedMesh ? o.count : 1; i < j; i++) { if (o.isInstancedMesh) { o.getMatrixAt(i, mx); mx.premultiply(o.matrixWorld); } else mx.copy(o.matrixWorld); kotak3.union(satu.copy(o.geometry.boundingBox).applyMatrix4(mx)); }
      });
      var c = kotak3.getCenter(new THREE.Vector3()), rad = kotak3.getSize(new THREE.Vector3()).length() / 2 || 1, jr = rad * 3.6, arah = new THREE.Vector3(0.75, 0.3, 0.6).normalize();
      f.cam.position.copy(c).addScaledVector(arah, jr); f.cam.lookAt(c); f.r.render(f.sc, f.cam);
      url = f.r.domElement.toDataURL(); f.sc.remove(m.akar);
    } catch (e) { if (fotoMesin) while (fotoMesin.sc.children.length > 2) fotoMesin.sc.remove(fotoMesin.sc.children[2]); }
    return (fotoCache[n] = url);
  }
  var bukaBuku = (function () {
    var lay = null, saring = 'semua', jedaSendiri = false;
    function el(tag, teks, gaya) { var e = document.createElement(tag); if (teks !== undefined) e.textContent = teks; if (gaya) e.style.cssText = gaya; return e; }
    function tutup() { lay.classList.add('sembunyi'); if (jedaSendiri) { jedaSendiri = false; jeda(false); } }
    function gambar() {
      var buku = P.buku || {}, semua = daftarBuku(), total = 0, sudah = 0;
      semua.forEach(function (k) { k.nama.forEach(function (n) { total++; if (buku[n]) sudah++; }); });
      lay.innerHTML = '';
      lay.appendChild(el('div', '📖 Buku Monster', 'font-weight:800;font-size:18px;color:#ffd166'));
      lay.appendChild(el('div', 'Sudah dibunuh ' + sudah + ' dari ' + total + ' • Belum ' + (total - sudah), 'font-size:13px'));
      var atas = el('div', undefined, 'display:flex;gap:6px;flex-shrink:0');
      [['semua', 'Semua'], ['sudah', 'Sudah'], ['belum', 'Belum'], ['tutup', '✕ Tutup']].forEach(function (q) {
        var b = el('button', q[1], 'padding:8px 14px;border-radius:9px;font-weight:700;color:#fff;background:' + (q[0] === saring ? '#4338ca' : 'rgba(255,255,255,.1)') + ';border:2px solid ' + (q[0] === saring ? '#ffd166' : 'rgba(255,255,255,.2)'));
        b.id = 'buku-' + q[0]; b.onclick = function () { if (q[0] === 'tutup') tutup(); else { saring = q[0]; gambar(); muatFoto(); } }; atas.appendChild(b);
      });
      lay.appendChild(atas);
      semua.forEach(function (k) {
        var isi = k.nama.filter(function (n) { return saring === 'semua' || (saring === 'sudah') === !!buku[n]; }); if (!isi.length) return;
        var n_ = k.nama.filter(function (n) { return buku[n]; }).length;
        lay.appendChild(el('div', k.judul + ' (' + n_ + '/' + k.nama.length + ')', 'font-weight:800;color:#a5f3fc;width:100%;max-width:520px;text-align:left;margin-top:6px'));
        var kisi = el('div', undefined, 'display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:6px;width:100%;max-width:640px;flex-shrink:0');
        isi.forEach(function (n) {
          var kartu = el('div', undefined, 'display:flex;flex-direction:column;align-items:center;padding:4px;border-radius:10px;font-size:11px;text-align:center;border:2px solid ' + (buku[n] ? '#22c55e' : 'rgba(255,255,255,.18)') + ';background:rgba(255,255,255,.08)');
          var img = el('img', undefined, 'width:100%;aspect-ratio:1;border-radius:7px;background:#cfd8e8;' + (buku[n] ? '' : 'filter:brightness(0);'));
          // filter menghitamkan seluruh elemen, jadi latar terang diletakkan di bungkusnya
          var bingkai = el('div', undefined, 'width:100%;aspect-ratio:1;border-radius:7px;background:#cfd8e8;overflow:hidden'); img.style.background = 'transparent'; img.alt = ''; img.dataset.n = n; img.className = 'buku-foto';
          bingkai.appendChild(img); kartu.appendChild(bingkai); kartu.appendChild(el('div', n, 'font-weight:700;margin-top:3px')); kartu.appendChild(el('div', buku[n] ? '✅ ×' + buku[n] : 'belum', 'opacity:.75'));
          kisi.appendChild(kartu);
        });
        lay.appendChild(kisi);
      });
    }
    var antre = [], jalan = false, pengintai = null;
    function potret() {
      if (lay.classList.contains('sembunyi')) { antre = []; jalan = false; return; }
      for (var i = 0; i < 2 && antre.length; i++) { var img = antre.shift(), u = fotoMonster(img.dataset.n); if (u) img.src = u; }
      if (antre.length) setTimeout(potret, 30); else jalan = false;
    }
    function muatFoto() {
      if (pengintai) pengintai.disconnect(); antre = [];
      pengintai = new IntersectionObserver(function (l) {
        l.forEach(function (x) { if (x.isIntersecting) { pengintai.unobserve(x.target); antre.push(x.target.firstChild); } });
        if (!jalan && antre.length) { jalan = true; setTimeout(potret, 0); }
      }, { root: lay, rootMargin: '150px' });
      Array.prototype.forEach.call(lay.querySelectorAll('.buku-foto'), function (img) { if (fotoCache[img.dataset.n]) img.src = fotoCache[img.dataset.n]; else pengintai.observe(img.parentNode); });
    }
    function buka() {
      if (!P || (status !== 'MAIN' && status !== 'JEDA')) return;
      if (!lay) { lay = el('div'); lay.id = 'layar-buku'; lay.className = 'layar sembunyi'; lay.style.cssText = 'justify-content:flex-start;gap:6px;overflow-y:auto;padding:12px;z-index:23;background:rgba(5,8,16,.95);touch-action:pan-y'; kotak.appendChild(lay); }
      if (status === 'MAIN' && !mabar) { jedaSendiri = true; jeda(true); }
      lay.scrollTop = 0; gambar(); lay.classList.remove('sembunyi'); muatFoto();
    }
    var ikon = el('div', '📖'); ikon.className = 'ikon'; ikon.id = 'btn-buku'; ikon.addEventListener('click', buka);
    $('atas-kanan').insertBefore(ikon, $('btn-suara'));
    var tb = el('button', '📖 BUKU MONSTER'); tb.className = 'btn'; tb.id = 'btn-buku-jeda'; tb.onclick = buka; $('layar-jeda').appendChild(tb);
    return buka;
  })();
  function jeda(ya) { if (!ya) { if (editTata) aturTata.tutup(); var ls = $('layar-setel'); if (ls) ls.classList.add('sembunyi'); } if (ya && status === 'MAIN') { status = 'JEDA'; tampil('dialog', false); tampil('layar-jeda', true); } else if (!ya && status === 'JEDA') { status = 'MAIN'; tampil('layar-jeda', false); terakhir = performance.now(); } }
  // ---------- kereta kuda antar istana & pasukan patroli kerajaan ----------
  // Tiap bioma punya 4 istana dan 4 kereta: satu istana satu kereta. Kereta singgah 10 hari game, lalu pindah
  // bersama-sama ke istana berikutnya (perjalanan paling lama 3 hari). Posisinya dihitung dari hari & jam, jadi tidak perlu disimpan.
  var SINGGAH = 10, JALAN_HARI = 3, LAJU_KERETA = 3.2, RUTE = {};   // perjalanan terjauh selesai dalam JALAN_HARI
  // 20 jenis: [nama, warna kuda, warna surai, baju kusir, muatan, warna muatan, ukuran kuda]
  var JENIS_KERETA = [
    ['Petani', 0x6a4a2a, 0x2a1a0a, 0x6a4a2a, 'jerami', 0xc8a850, 0.85], ['Pedagang', 0x8a5a2a, 0x3a2010, 0x3a5a8a, 'tenda', 0xa03030, 0.85],
    ['Bangsawan', 0xf0f0f0, 0xd0d0d0, 0x1a1a30, 'atap', 0x1a1a30, 0.95], ['Militer', 0x2a2a2a, 0x1a1a1a, 0x5a1a1a, 'tombak', 0x3a3a42, 0.9],
    ['Pengembara', 0x8a5a3a, 0x1a1a1a, 0x803090, 'kerucut', 0x803090, 0.85], ['Sayuran', 0x9a9a9a, 0x4a4a4a, 0x4a6a3a, 'buah', 0xc84a2a, 0.85],
    ['Pandai Besi', 0x5a3a1a, 0x1a0a00, 0x3a2818, 'tungku', 0xff6020, 0.9], ['Musafir', 0xc8a060, 0x8a6a3a, 0x8a7a5a, 'tenda', 0xc8b898, 0.88],
    ['Kurir Kerajaan', 0x7a4a2a, 0x3a1a0a, 0xc02020, 'bendera', 0xc02020, 0.9], ['Kargo Berat', 0x4a3a2a, 0x2a1a0a, 0x4a3a2a, 'tong', 0x6a4a2a, 1.1],
    ['Ikan', 0x7d8a96, 0x2f3a44, 0x2b6f8f, 'buah', 0x7fc4d8, 0.85], ['Anggur', 0x5c2e22, 0x1a0a0a, 0x6b1f4a, 'tong', 0x7a2448, 0.95],
    ['Tabib', 0xe8ddc8, 0x9a8a6a, 0x2f8f5a, 'atap', 0xe8e8e8, 0.88], ['Wol', 0xa87848, 0x4a2a14, 0x8a6a9a, 'buah', 0xf4efe4, 0.85],
    ['Harta Raja', 0x1c1c22, 0xd4af37, 0x8a1c1c, 'peti', 0xd4af37, 1.0], ['Penebang', 0x6e4628, 0x2a1608, 0x7a3b20, 'kayu', 0x8b5a2b, 1.05],
    ['Pemahat Batu', 0x55555c, 0x25252a, 0x54606a, 'balok', 0x9a9a94, 1.1], ['Bunga', 0xd8b088, 0x7a4a2a, 0xd0608a, 'buah', 0xff8fab, 0.82],
    ['Tembikar', 0x9a6238, 0x3a2010, 0xa0673c, 'tong', 0xc0653a, 0.85], ['Sirkus', 0xf4f0e8, 0xc04040, 0xd0a030, 'kerucut', 0xd03a3a, 0.9]
  ];
  function kotakM(g, w, h, d, wr, x, y, z) { var m = new THREE.Mesh(geoKotak, bahan(wr)); m.scale.set(w, h, d); m.position.set(x, y, z); g.add(m); return m; }
  function silM(g, ra, rb, h, wr, x, y, z, seg) { var m = new THREE.Mesh(geo('kr' + ra + '_' + rb + '_' + h + '_' + (seg || 8), function () { return new THREE.CylinderGeometry(ra, rb, h, seg || 8); }), bahan(wr)); m.position.set(x, y, z); g.add(m); return m; }
  function buatKereta(j) {
    var J = JENIS_KERETA[j], luar = new THREE.Group(), g = new THREE.Group(), kaki = [], roda = [], b = J[6], i, s, m;
    luar.add(g); g.position.z = 1.4;
    var kuda = new THREE.Group(); g.add(kuda); kuda.scale.setScalar(b);
    var K = function (w, h, d, wr, x, y, z) { return kotakM(kuda, w, h, d, wr, x, y, z); };
    K(0.9, 0.85, 2.2, J[1], 0, 1.35, 0); K(0.95, 0.9, 0.7, J[1], 0, 1.4, 0.85);
    m = silM(kuda, 0.28, 0.42, 1, J[1], 0, 2, 1.15); m.rotation.x = -0.55;
    m = K(0.42, 0.45, 0.95, J[1], 0, 2.45, 1.75); m.rotation.x = 0.25; K(0.3, 0.28, 0.35, J[1], 0, 2.25, 2.15);
    for (s = -1; s <= 1; s += 2) { K(0.1, 0.25, 0.1, J[1], s * 0.15, 2.75, 1.82); K(0.07, 0.07, 0.07, 0x000000, s * 0.22, 2.52, 1.95); }
    m = K(0.1, 0.45, 0.7, J[2], 0, 2.45, 1.35); m.rotation.x = -0.55; m = K(0.16, 0.9, 0.16, J[2], 0, 1.4, -1.25); m.rotation.x = 0.5;
    [[-0.35, 0.7], [0.35, 0.7], [-0.35, -0.75], [0.35, -0.75]].forEach(function (p, n) {
      var k = new THREE.Group(); k.position.set(p[0], 1.1, p[1]); kotakM(k, 0.2, 1.05, 0.2, J[1], 0, -0.52, 0); kotakM(k, 0.22, 0.12, 0.24, 0x1a1a1a, 0, -1.1, 0); k.userData.fase = n === 1 || n === 2 ? Math.PI : 0; kuda.add(k); kaki.push(k);
    });
    // gerobak
    var c = new THREE.Group(); c.position.z = -3.2; g.add(c);
    var berat = J[4] === 'tong' || J[4] === 'balok' || J[4] === 'kayu', R = berat ? 0.8 : 0.65, W = berat ? 1.9 : 1.6, L = 2.8, H = 0.75, Y = R + 0.45, atas = Y + H, KAYU = 0x7a5a3a, TUA = 0x4a3018;
    var C = function (w, h, d, wr, x, y, z) { return kotakM(c, w, h, d, wr, x, y, z); };
    C(W, H, L, KAYU, 0, Y + H / 2, 0); C(W * 1.03, 0.1, L * 1.02, TUA, 0, atas, 0);
    for (s = -1; s <= 1; s += 2) C(0.12, 0.12, 2.6, TUA, s * 0.5, Y + 0.15, L / 2 + 1.2);
    [-0.9, 0.9].forEach(function (z) {
      C(W + 0.5, 0.1, 0.1, 0x3a3a42, 0, R, z);
      for (s = -1; s <= 1; s += 2) {
        var r = new THREE.Group(); r.position.set(s * (W / 2 + 0.22), R, z);
        var t = new THREE.Mesh(geo('ban' + R, function () { return new THREE.TorusGeometry(R - 0.06, 0.09, 5, 14); }), bahan(0x5a3a1a)); t.rotation.y = Math.PI / 2; r.add(t);
        for (i = 0; i < 4; i++) { var jr = kotakM(r, 0.08, (R - 0.06) * 2, 0.08, 0x5a3a1a, 0, 0, 0); jr.rotation.x = i * Math.PI / 4; }
        kotakM(r, 0.2, 0.22, 0.22, TUA, 0, 0, 0); c.add(r); roda.push(r);
      }
    });
    // kusir
    var kz = L / 2 - 0.4; C(0.5, 0.6, 0.35, J[3], 0, atas + 0.3, kz); C(0.34, 0.34, 0.34, 0xe6c4a0, 0, atas + 0.8, kz); C(0.5, 0.1, 0.5, TUA, 0, atas + 1.0, kz); C(0.3, 0.16, 0.3, TUA, 0, atas + 1.1, kz);
    var w = J[5], mt = J[4];
    if (mt === 'jerami' || mt === 'balok' || mt === 'peti') { for (i = 0; i < 4; i++) C(0.65, 0.45, 0.6, w, (i % 2) * 0.7 - 0.35, atas + 0.25, Math.floor(i / 2) * 0.7 - 0.9); if (mt === 'peti') C(0.5, 0.3, 0.5, 0xffe066, 0, atas + 0.6, -0.55); else C(0.6, 0.4, 0.6, w, 0, atas + 0.65, -0.55); }
    else if (mt === 'tong') for (i = 0; i < 4; i++) { var bx = (i % 2) * 0.8 - 0.4, bz = Math.floor(i / 2) * 0.85 - 1; silM(c, 0.36, 0.36, 0.8, w, bx, atas + 0.4, bz); silM(c, 0.38, 0.38, 0.08, 0x3a3a42, bx, atas + 0.55, bz); }
    else if (mt === 'kayu') for (i = 0; i < 5; i++) { m = silM(c, 0.22, 0.22, 2, w, (i % 3) * 0.48 - 0.48 + (i > 2 ? 0.24 : 0), atas + 0.22 + (i > 2 ? 0.38 : 0), -0.5); m.rotation.x = Math.PI / 2; }
    else if (mt === 'buah') for (i = 0; i < 14; i++) C(0.3, 0.3, 0.3, i % 4 === 3 ? 0x4a8a3a : w, (i % 3) * 0.42 - 0.42, atas + 0.14 + (i % 5 === 0 ? 0.2 : 0), Math.floor(i / 3) * 0.36 - 1.15).rotation.y = i;
    else if (mt === 'tenda') { m = new THREE.Mesh(geo('tenda', function () { return new THREE.CylinderGeometry(0.85, 0.85, 1.9, 10, 1, false, -Math.PI / 2, Math.PI); }), bahan(w)); m.rotation.x = -Math.PI / 2; m.position.set(0, atas, -0.45); c.add(m); }
    else if (mt === 'atap') { for (s = -1; s <= 1; s += 2) { C(0.12, 0.9, 0.12, TUA, s * 0.7, atas + 0.45, 0.25); C(0.12, 0.9, 0.12, TUA, s * 0.7, atas + 0.45, -1.3); C(0.05, 0.6, 1.3, KAYU, s * 0.76, atas + 0.35, -0.55); } C(W * 1.08, 0.3, 2, w, 0, atas + 1.05, -0.55); C(W * 1.12, 0.08, 2.04, 0xd4af37, 0, atas + 0.88, -0.55); }
    else if (mt === 'kerucut') { m = new THREE.Mesh(geo('atapK', function () { var q = new THREE.ConeGeometry(1.15, 1.1, 4); q.rotateY(Math.PI / 4); return q; }), bahan(w)); m.position.set(0, atas + 0.55, -0.55); c.add(m); C(0.1, 0.5, 0.1, 0xd4af37, 0, atas + 1.3, -0.55); }
    else if (mt === 'tombak') { C(W, 0.6, 0.12, w, 0, atas + 0.25, -L / 2 + 0.1); for (i = 0; i < 5; i++) { C(0.07, 2.3, 0.07, TUA, i * 0.3 - 0.6, atas + 1.1, -0.6 - (i % 2) * 0.4); C(0.14, 0.3, 0.14, 0x8a8a95, i * 0.3 - 0.6, atas + 2.35, -0.6 - (i % 2) * 0.4); } }
    else if (mt === 'tungku') { C(0.6, 0.35, 0.3, 0x3a3a42, -0.4, atas + 0.2, -0.6); C(0.75, 0.12, 0.4, 0x3a3a42, -0.4, atas + 0.45, -0.6); C(0.7, 0.8, 0.7, TUA, 0.4, atas + 0.4, -0.6); m = new THREE.Mesh(geoKotak, bahan(w, true)); m.scale.set(0.55, 0.15, 0.55); m.position.set(0.4, atas + 0.86, -0.6); c.add(m); }
    else { C(0.5, 0.4, 0.7, TUA, 0, atas + 0.2, -0.9); C(0.5, 0.4, 0.7, TUA, 0, atas + 0.2, 0); C(0.08, 2.4, 0.08, TUA, -0.65, atas + 1.2, -1.2); C(0.05, 0.5, 0.85, w, -0.65, atas + 2.1, -0.77); }
    return { akar: luar, kaki: kaki, roda: roda };
  }
  function buatPrajurit(peran) {   // 0 komandan, 1 pembawa panji, lainnya tombak & perisai
    var g = new THREE.Group(), kaki = [], seragam = peran === 0 ? 0x1a1a30 : 0x8a2020, s;
    for (s = -1; s <= 1; s += 2) { var k = new THREE.Group(); k.position.set(s * 0.14, 0.8, 0); kotakM(k, 0.2, 0.8, 0.2, seragam, 0, -0.4, 0); kotakM(k, 0.22, 0.16, 0.3, 0x3a2818, 0, -0.74, 0.05); g.add(k); kaki.push(k); kotakM(g, 0.15, 0.65, 0.15, seragam, s * 0.37, 1.15, 0); }
    kotakM(g, 0.55, 0.7, 0.35, seragam, 0, 1.15, 0); kotakM(g, 0.58, 0.42, 0.39, 0x9a9aa5, 0, 1.27, 0); kotakM(g, 0.36, 0.34, 0.34, 0xe6c4a0, 0, 1.68, 0); kotakM(g, 0.44, 0.2, 0.42, 0x8a8a95, 0, 1.93, 0);
    if (peran === 0) { kotakM(g, 0.7, 1.15, 0.06, 0xc02020, 0, 0.98, -0.24); kotakM(g, 0.14, 0.34, 0.14, 0xd4af37, 0, 2.18, 0); for (s = -1; s <= 1; s += 2) kotakM(g, 0.22, 0.18, 0.3, 0xd4af37, s * 0.4, 1.5, 0); }
    if (peran === 1) { kotakM(g, 0.08, 3.8, 0.08, 0x4a3018, 0.5, 2.1, 0); kotakM(g, 0.05, 0.85, 1.2, 0xc8a020, 0.5, 3.45, -0.64); kotakM(g, 0.07, 0.35, 0.35, 0x8a2020, 0.5, 3.45, -0.64); }
    else { kotakM(g, 0.06, 2.5, 0.06, 0x4a3018, 0.5, 1.6, 0); kotakM(g, 0.14, 0.32, 0.14, 0x9a9aa5, 0.5, 2.98, 0); kotakM(g, 0.08, 0.75, 0.6, 0x8a2020, -0.5, 1.15, 0.1); kotakM(g, 0.1, 0.2, 0.2, 0xd4af37, -0.54, 1.15, 0.1); }
    return { akar: g, kaki: kaki };
  }
  function istanaBioma(br, bz) {
    var l = [], i, j;
    for (i = 0; i < 4; i++) for (j = 0; j < 4; j++) isiWilayah(br * 4 + i, bz * 4 + j).forEach(function (q) { if (q.jenis === 'kerajaan' || q.jenis === 'kastil') l.push(q); });
    var mx = 0, mz = 0; l.forEach(function (q) { mx += q.x / l.length; mz += q.z / l.length; });
    return l.sort(function (a, b) { return Math.atan2(a.z - mz, a.x - mx) - Math.atan2(b.z - mz, b.x - mx); });
  }
  function ruteBioma(br, bz) {   // jalan melingkar antar 4 istana; lewat tepi petak supaya tidak menembus pemukiman
    var k = dunSeed + ':' + br + ',' + bz; if (RUTE[k]) return RUTE[k];
    var ist = istanaBioma(br, bz), ruas = ist.map(function (A, n) {
      var B = ist[(n + 1) % ist.length], za = A.z + A.r + 8, zb = B.z + B.r + 8, kol = (WP * wilDari(A.cx) - 14) * UC + 40, baris = (WP * (wilDari(B.cz) + 1) - 14) * UC + 40;
      var p = [[A.x, za], [kol, za], [kol, baris], [B.x, baris], [B.x, zb]], seg = [], total = 0, i;
      for (i = 1; i < p.length; i++) { var pj = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); seg.push({ a: p[i - 1], b: p[i], pj: pj, x0: Math.min(p[i - 1][0], p[i][0]), x1: Math.max(p[i - 1][0], p[i][0]), z0: Math.min(p[i - 1][1], p[i][1]), z1: Math.max(p[i - 1][1], p[i][1]) }); total += pj; }
      return { seg: seg, total: total };
    });
    return (RUTE[k] = { istana: ist, ruas: ruas, acak: br === 0 && bz === 0 ? 0 : hash2(br * 31 + 3, bz * 37 + 11) });
  }
  function ruteWilayah(rx, rz) {   // potongan jalan kereta yang melewati petak (rx, rz)
    var br = Math.floor(rx / 4), bz = Math.floor(rz / 4), hasil = [], i, j, L = WP * UC, x0 = (WP * rx - 14) * UC - UC, z0 = (WP * rz - 14) * UC - UC;
    for (i = br - 1; i <= br + 1; i++) for (j = bz - 1; j <= bz + 1; j++) ruteBioma(i, j).ruas.forEach(function (r) { r.seg.forEach(function (s) { if (s.x1 >= x0 && s.x0 <= x0 + L + UC && s.z1 >= z0 && s.z0 <= z0 + L + UC) hasil.push(s); }); });
    return hasil;
  }
  function posisiKereta(br, bz, i, T) {
    var R = ruteBioma(br, bz), n = R.istana.length; if (!n) return null;
    var putar = SINGGAH + JALAN_HARI, t = T - 0.34 + R.acak % putar, ke = Math.floor(t / putar), sisa = t - ke * putar;
    var asal = (((i + ke) % n) + n) % n, tuju = (asal + 1) % n, jenisK = ((R.acak % 20) + i * 5) % 20;
    var r = R.ruas[asal], d = sisa * DETIK_HARI * LAJU_KERETA;   // laju tetap; yang sampai lebih dulu menunggu di istana
    if (d >= r.total) { var B = R.istana[tuju]; return { x: B.x + 10, z: B.z + B.r + 17, arah: -Math.PI / 2, jalan: false, jenis: jenisK, di: B, lagi: putar - sisa }; }
    var k = 0; while (k < r.seg.length - 1 && d > r.seg[k].pj) d -= r.seg[k++].pj;
    var s = r.seg[k], f = s.pj ? Math.min(1, d / s.pj) : 0;
    return { x: s.a[0] + (s.b[0] - s.a[0]) * f, z: s.a[1] + (s.b[1] - s.a[1]) * f, arah: Math.atan2(s.b[0] - s.a[0], s.b[1] - s.a[1]), jalan: true, jenis: jenisK, di: R.istana[tuju] };
  }
  var KERETA = (function () {
    var ada = {}, waktuK = 0;
    function keliling(q, d) {   // titik di jalur persegi mengelilingi istana
      var h = q.r + 11, s = h * 2, u = ((d % (4 * s)) + 4 * s) % (4 * s);
      if (u < s) return [q.x - h + u, q.z + h, Math.PI / 2];
      if (u < 2 * s) return [q.x + h, q.z + h - (u - s), Math.PI];
      if (u < 3 * s) return [q.x + h - (u - 2 * s), q.z - h, -Math.PI / 2];
      return [q.x - h, q.z - h + (u - 3 * s), 0];
    }
    return function (dt) {
      waktuK += dt;
      var luar = !!P && !dg && biomDi(P.x, P.z) !== 'gua', batas = 150 * GRAFIK[grafik].jauh, pakai = {}, k;
      if (luar) {
        var br = Math.floor(wilDari(chunkDari(P.x)) / 4), bz = Math.floor(wilDari(chunkDari(P.z)) / 4), T = hariKe + jam / 24, a, b;
        for (a = br - 1; a <= br + 1; a++) for (b = bz - 1; b <= bz + 1; b++) {
          var R = ruteBioma(a, b);
          R.istana.forEach(function (q, i) {
            var p = posisiKereta(a, b, i, T), kk = 'k' + a + ',' + b + ',' + i;
            if (p && Math.hypot(p.x - P.x, p.z - P.z) < batas) {
              var o = ada[kk] || (ada[kk] = buatKereta(p.jenis)); if (!o.akar.parent) scene.add(o.akar); pakai[kk] = 1;
              o.akar.position.set(p.x, tinggiDi(p.x, p.z), p.z); o.akar.rotation.y = p.arah;
              o.kaki.forEach(function (g) { g.rotation.x = p.jalan ? Math.sin(waktuK * 8 + g.userData.fase) * 0.38 : 0; });
              if (p.jalan) o.roda.forEach(function (g) { g.rotation.x = waktuK * 5; });
            }
            if (Math.hypot(q.x - P.x, q.z - P.z) < batas + q.r) for (var n = 0; n < 6; n++) {
              var jalur = keliling(q, waktuK * 2.2 - Math.floor(n / 2) * 1.8), sisi = n % 2 ? 0.75 : -0.75, px = jalur[0] + Math.cos(jalur[2]) * sisi, pz = jalur[1] - Math.sin(jalur[2]) * sisi;
              if (Math.hypot(px - P.x, pz - P.z) > batas) continue;
              var kp = 'p' + a + ',' + b + ',' + i + ',' + n, s = ada[kp] || (ada[kp] = buatPrajurit(n)); if (!s.akar.parent) scene.add(s.akar); pakai[kp] = 1;
              s.akar.position.set(px, tinggiDi(px, pz), pz); s.akar.rotation.y = jalur[2];
              s.kaki.forEach(function (g, m) { g.rotation.x = Math.sin(waktuK * 7 + m * Math.PI) * 0.45; });
            }
          });
        }
      }
      for (k in ada) if (!pakai[k]) { scene.remove(ada[k].akar); delete ada[k]; }
    };
  })();

  // ---------- suasana grafik: awan kotak bergerak, bayangan asli, rumput dan bunga ----------
  var VIS = (function () {
    var acakV = function (n) { var v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
    var matAwan = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.62, fog: false });
    var matTeduh = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.13, depthWrite: false });
    var kubus = new THREE.BoxGeometry(1, 1, 1), datar = new THREE.PlaneGeometry(1, 1); datar.rotateX(-Math.PI / 2);
    var LEBAR = 130, awan = [], waktu = 0, tandai = 0, bayangAktif = false;
    function kotakAwan(g, w, h, d, x, y, z) { var m = new THREE.Mesh(kubus, matAwan); m.scale.set(w, h, d); m.position.set(x, y, z); m.userData.awan = true; g.add(m); }
    for (var i = 0; i < 22; i++) {
      var g = new THREE.Group(), w = 5 + acakV(i) * 4, h = 1.8 + acakV(i + 40) * 0.8, d = 3.5 + acakV(i + 80) * 2.5;
      kotakAwan(g, w, h, d, 0, 0, 0);
      kotakAwan(g, w * 0.55, h * 0.85, d * 0.8, -w * 0.08, h * 0.9, 0);
      kotakAwan(g, w * 0.4, h * 0.75, d * 0.7, w * 0.68, -h * 0.08, d * 0.1);
      kotakAwan(g, w * 0.35, h * 0.7, d * 0.65, -w * 0.66, -h * 0.1, -d * 0.12);
      var teduh = new THREE.Mesh(datar, matTeduh); teduh.scale.set(w * 1.25, 1, d * 1.1); teduh.userData.awan = true; teduh.renderOrder = 1;
      g.visible = teduh.visible = false; scene.add(g); scene.add(teduh);
      awan.push({ g: g, t: teduh, x: acakV(i + 7) * LEBAR, z: acakV(i + 19) * LEBAR, y: 30 + acakV(i + 33) * 8, v: 1.1 + acakV(i + 51) * 0.9 });
    }
    function bungkus(v, pusat) { return ((v - pusat) % LEBAR + LEBAR * 1.5) % LEBAR - LEBAR / 2 + pusat; }
    // rumput dan bunga mengisi sekitar pemain (posisi tetap per petak, jadi tidak berkedip saat berjalan)
    var N = 700, geoR = new THREE.ConeGeometry(0.13, 0.5, 4); geoR.translate(0, 0.22, 0);
    var rumput = new THREE.InstancedMesh(geoR, new THREE.MeshLambertMaterial({ color: 0xffffff }), N); rumput.frustumCulled = false; rumput.userData.awan = true; rumput.instanceColor = new THREE.BufferAttribute(new Float32Array(N * 3), 3); rumput.count = 0; scene.add(rumput);
    var bantu = new THREE.Object3D(), warnaR = new THREE.Color(), kunci = '';
    var BUNGA = [0xffe066, 0xff8fab, 0xffffff, 0xb197fc];
    function tanamRumput() {
      var bm = biomDi(P.x, P.z), cx = Math.round(P.x / 6), cz = Math.round(P.z / 6), k = cx + ',' + cz + ',' + bm + ',' + !!dg;
      if (k === kunci) return; kunci = k;
      var n = 0, JARAK = 1.7, R2 = 16;
      if (!dg && bm !== 'gua' && bm !== 'salju' && bm !== 'gurun') {
        var dasar = new THREE.Color(warna(temaBiom(bm).tanah, '#6aa84f'));
        for (var a = -R2; a <= R2 && n < N; a++) for (var b = -R2; b <= R2 && n < N; b++) {
          var gx = Math.round(cx * 6 / JARAK) + a, gz = Math.round(cz * 6 / JARAK) + b, r = acakV(gx * 13.13 + gz * 7.77);
          if (r > 0.55) continue;
          var x = (gx + acakV(gx + gz * 31) - 0.5) * JARAK, z = (gz + acakV(gz + gx * 17) - 0.5) * JARAK;
          if ((Math.abs(x) < 27 && Math.abs(z) < 27) || pemukimanMuat(x, z, 1) || diJalan(x, z, 1)) continue;   // tidak tumbuh di lantai kota dan jalan
          var bunga = r < 0.05;
          bantu.position.set(x, tinggiDi(x, z), z); bantu.rotation.set(0, r * 40, 0); bantu.scale.set(1, bunga ? 0.8 : 0.6 + r, 1); bantu.updateMatrix();
          rumput.setMatrixAt(n, bantu.matrix);
          if (bunga) warnaR.setHex(BUNGA[Math.floor(r * 80) % 4]); else warnaR.copy(dasar).multiplyScalar(0.7 + r * 0.9);
          rumput.setColorAt(n, warnaR); n++;
        }
      }
      rumput.count = n; rumput.instanceMatrix.needsUpdate = true; if (rumput.instanceColor) rumput.instanceColor.needsUpdate = true;
    }
    function aturBayangan(ya) {
      bayangAktif = ya; renderer.shadowMap.enabled = ya; renderer.shadowMap.type = THREE.PCFSoftShadowMap; matahari.castShadow = ya;
      if (ya) { var c = matahari.shadow.camera; c.left = c.bottom = -24; c.right = c.top = 24; c.near = 1; c.far = 90; c.updateProjectionMatrix(); matahari.shadow.mapSize.set(1024, 1024); matahari.shadow.bias = -0.0015; scene.add(matahari.target); }
      else { matahari.position.set(30, 50, 20); matahari.target.position.set(0, 0, 0); matahari.target.updateMatrixWorld(); }
      scene.traverse(function (o) { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) { m.needsUpdate = true; }); });
      tandai = 0;
    }
    function tandaiBayangan() {   // benda baru (wilayah, musuh) ikut diberi bayangan
      scene.traverse(function (o) {
        if (!o.isMesh || o.userData.awan) return;
        var m = Array.isArray(o.material) ? o.material[0] : o.material, padat = !!m && !m.transparent && !m.isMeshBasicMaterial;
        o.receiveShadow = padat;
        if (o === tanahMesh) { o.castShadow = false; return; }
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        o.castShadow = padat && (o.geometry.boundingBox.max.y - o.geometry.boundingBox.min.y) * Math.abs(o.scale.y) > 0.25;
      });
    }
    return function (dt) {
      var G = GRAFIK[grafik], luar = !!P && !dg && biomDi(P.x, P.z) !== 'gua', f = terang();
      waktu += dt;
      matAwan.color.setRGB(f, f, Math.min(1, f * 1.06));
      for (var i = 0; i < awan.length; i++) {
        var a = awan[i], on = luar && i < G.awan; a.g.visible = a.t.visible = on; if (!on) continue;
        var x = bungkus(a.x + waktu * a.v, P.x), z = bungkus(a.z + waktu * a.v * 0.25, P.z);
        a.g.position.set(x, a.y, z); a.t.position.set(x, tinggiDi(x, z) + 0.08, z);
      }
      rumput.visible = !!G.rumput && luar; if (rumput.visible) tanamRumput();
      if (!!G.bayang !== bayangAktif) aturBayangan(!!G.bayang);
      if (bayangAktif && P) {
        matahari.position.set(P.x + 14, 24, P.z + 9); matahari.target.position.set(P.x, 0, P.z); matahari.target.updateMatrixWorld();
        matahari.intensity = 1.1 * f; lampuLangit.intensity = 0.62 * (0.45 + 0.55 * f);
        tandai -= dt; if (tandai <= 0) { tandai = 0.7; tandaiBayangan(); }
      }
    };
  })();

  var terakhir = performance.now();
  function putaran(now) {
    requestAnimationFrame(putaran);
    var dt = Math.min(0.05, (now - terakhir) / 1000); terakhir = now;
    if (status === 'MAIN') perbarui(dt);
    else if (status === 'JUDUL') { kamera.yaw += dt * 0.3; if (P) { camera.position.set(P.x + Math.sin(kamera.yaw) * 11, 5, P.z + Math.cos(kamera.yaw) * 11); camera.lookAt(P.x, 1.5, P.z); } }
    KERETA(dt); VIS(dt);
    renderer.render(scene, camera);
  }

  // ---------- kontrol ----------
  function pasangTombol(id, awal, akhir_) {
    var el = $(id);
    var down = function (e) { e.preventDefault(); e.stopPropagation(); el.classList.add('aktif'); awal(); };
    var up = function (e) { e.preventDefault(); e.stopPropagation(); el.classList.remove('aktif'); if (akhir_) akhir_(); };
    el.addEventListener('touchstart', down, { passive: false }); el.addEventListener('touchend', up, { passive: false }); el.addEventListener('touchcancel', up, { passive: false });
    el.addEventListener('mousedown', down); el.addEventListener('mouseup', up); el.addEventListener('mouseleave', function (e) { if (el.classList.contains('aktif')) up(e); });
  }
  pasangTombol('btn-serang', function () { masuk.serang = true; serangPemain(true); }, function () { masuk.serang = false; });
  pasangTombol('btn-tahan', tahanMulai, tahanLepas); pasangTombol('btn-lompat', lompat); pasangTombol('btn-hindar', hindar); pasangTombol('btn-skill', keahlian); pasangTombol('btn-bicara', bicara); buatTombolNaga();
  var joy = { id: null, ox: 0, oy: 0 }, cam = { id: null, x: 0, y: 0 };
  function dalam(el, x, y) { var r = el.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }
  kotak.addEventListener('touchstart', function (e) {
    if (status !== 'MAIN') return;
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i], r = kotak.getBoundingClientRect(), lx = t.clientX - r.left, ly = t.clientY - r.top;
      if (lx < r.width * 0.45 && ly > r.height * 0.35 && joy.id === null) { joy.id = t.identifier; joy.ox = lx; joy.oy = ly; var b = $('joy'); b.style.left = lx + 'px'; b.style.top = ly + 'px'; b.classList.add('aktif'); $('joy-knob').style.transform = 'translate(0,0)'; }
      else if (cam.id === null && lx >= r.width * 0.3) { cam.id = t.identifier; cam.x = t.clientX; cam.y = t.clientY; }
    }
  }, { passive: true });
  kotak.addEventListener('touchmove', function (e) {
    if (status !== 'MAIN') return; e.preventDefault();
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i], r = kotak.getBoundingClientRect();
      if (t.identifier === joy.id) { var dx = t.clientX - r.left - joy.ox, dy = t.clientY - r.top - joy.oy, d = Math.hypot(dx, dy), mx = 48; if (d > mx) { dx *= mx / d; dy *= mx / d; } $('joy-knob').style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; masuk.x = dx / mx; masuk.y = -dy / mx; }
      else if (t.identifier === cam.id) { var pk = PEKA[setel.peka].f; kamera.dyaw = (kamera.dyaw || 0) - (t.clientX - cam.x) * 0.008 * pk; kamera.pitch = Math.max(0.05, Math.min(1.1, kamera.pitch + (t.clientY - cam.y) * 0.005 * pk * (setel.balik === 'ya' ? -1 : 1))); cam.x = t.clientX; cam.y = t.clientY; }
    }
  }, { passive: false });
  function lepas(e) {
    for (var i = 0; i < e.changedTouches.length; i++) {
      var id = e.changedTouches[i].identifier;
      if (id === joy.id) { joy.id = null; masuk.x = masuk.y = 0; $('joy').classList.remove('aktif'); }
      if (id === cam.id) cam.id = null;
    }
  }
  kotak.addEventListener('touchend', lepas); kotak.addEventListener('touchcancel', lepas);
  var tombolKeys = {}, tutupPanel = function () { };
  function hitungKeys() { masuk.x = (tombolKeys.KeyD || tombolKeys.ArrowRight ? 1 : 0) - (tombolKeys.KeyA || tombolKeys.ArrowLeft ? 1 : 0); masuk.y = (tombolKeys.KeyW || tombolKeys.ArrowUp ? 1 : 0) - (tombolKeys.KeyS || tombolKeys.ArrowDown ? 1 : 0); }
  window.addEventListener('keydown', function (e) {
    if (e.repeat) return; tombolKeys[e.code] = true; hitungKeys();
    if (e.code === 'Space') lompat(); if (e.code === 'KeyJ') { masuk.serang = true; serangPemain(true); } if (e.code === 'KeyK') keahlian(); if (e.code === 'KeyF') tahanMulai(); if (e.code === 'ShiftLeft') hindar(); if (e.code === 'KeyE') bicara(); if (e.code === 'KeyN') { if (tunggang) turunNaga(''); else naikNaga(); } if (e.code === 'KeyQ') kamera.dyaw = 0.4; if (e.code === 'KeyR') kamera.dyaw = -0.4;
    if (e.code === 'KeyI') { if (status === 'MENU') tutupPanel(); else bukaTas(); }
    if (e.code === 'KeyH' && status === 'MAIN') ramuanCepat();
    if (e.code === 'Escape') { if (status === 'MENU') tutupPanel(); else jeda(status === 'MAIN'); }
  });
  window.addEventListener('keyup', function (e) { tombolKeys[e.code] = false; hitungKeys(); if (e.code === 'KeyJ') masuk.serang = false; if (e.code === 'KeyF') tahanLepas(); });
  // ---------- tampilan tas (inventori) dan toko ----------
  var bukaTas = function () { }, bukaToko = function () { }, misiQ = null, bukaStatus = function () { };
  (function () {
    var st = document.createElement('style');
    st.textContent = '.pnl{position:absolute;inset:0;z-index:25;background:rgba(5,8,16,.93);display:flex;flex-direction:column;padding:10px;gap:8px;font-size:13px;color:#fff}.pnl,.pnl *{touch-action:pan-y}'
      + '.pk{display:flex;align-items:center;gap:8px}.pk b{font-size:17px;color:#ffd166;flex:1}.pk .kn{color:#fbbf24;font-weight:700}.px{min-width:36px;height:36px;border-radius:18px;border:2px solid rgba(255,255,255,.6);background:rgba(0,0,0,.4);color:#fff;font-size:14px;padding:0 10px}'
      + '.pi{flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:8px;padding-bottom:8px}.stat{font-size:12px;color:#cbd5e1;line-height:1.5;background:rgba(255,255,255,.07);border-radius:10px;padding:8px}'
      + '.sb{display:flex;gap:6px}.sl{flex:1;border:2px dashed rgba(255,255,255,.28);border-radius:10px;padding:4px 2px;text-align:center;font-size:10px;min-height:58px;cursor:pointer;color:#94a3b8}.sl.isi{border-style:solid}.sl.on,.br.on{background:rgba(255,209,102,.22)}.sl i,.br i{display:block;font-style:normal;font-size:22px}'
      + '.gr{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}.br{position:relative;border:2px solid #475569;border-radius:10px;padding:4px 2px;text-align:center;font-size:10px;min-height:62px;cursor:pointer;overflow:hidden;word-break:break-word}.br em{position:absolute;top:1px;right:4px;font-style:normal;font-weight:800;color:#fff;font-size:11px}'
      + '.dt{background:rgba(255,255,255,.09);border-radius:10px;padding:10px;line-height:1.5}.dt b{font-size:15px}.dt .pr{display:flex;gap:8px;margin-top:8px;flex-wrap:wrap}.pb{padding:9px 14px;border-radius:10px;border:0;background:linear-gradient(#6366f1,#4338ca);color:#fff;font-weight:700;font-size:13px}.pb.h{background:linear-gradient(#10b981,#047857)}.pb.m{background:#475569;color:#cbd5e1}.pb.b{background:linear-gradient(#ef4444,#b91c1c)}'
      + '.tb{display:flex;gap:6px}.tb button{flex:1;padding:8px 2px;border-radius:9px;border:2px solid rgba(255,255,255,.3);background:rgba(255,255,255,.08);color:#fff;font-size:12px;font-weight:700}.tb button.on{border-color:#ffd166;background:rgba(255,209,102,.25)}'
      + '.bs{display:flex;align-items:center;gap:8px;border:2px solid #475569;border-radius:10px;padding:7px;background:rgba(255,255,255,.06)}.bs .ik{font-size:26px;width:36px;text-align:center}.bs .tx{flex:1;font-size:11px;color:#cbd5e1;line-height:1.35}.bs .tx b{font-size:13px;display:block}.ps{color:#7dffa1;min-height:16px;font-size:12px}'
      + '.dmg.koin{color:#fbbf24;font-size:17px}#koin{margin-top:2px;font-weight:700;color:#fbbf24}#btn-ramuan,#btn-ramuan2,#btn-ramuan3{right:170px;bottom:30px;width:52px;height:52px;background:rgba(239,68,68,.4)}#btn-ramuan2{right:auto;left:128px;width:46px;height:46px;background:rgba(59,130,246,.45)}#btn-ramuan3{right:auto;left:182px;width:46px;height:46px;background:rgba(234,179,8,.45)}#bidik{position:fixed;left:50%;top:50%;width:26px;height:26px;margin:-13px 0 0 -13px;pointer-events:none;z-index:5;opacity:.4}#bidik:before,#bidik:after{content:\"\";position:absolute;background:#fff;box-shadow:0 0 3px #000}#bidik:before{left:12px;top:0;width:2px;height:26px}#bidik:after{top:12px;left:0;height:2px;width:26px}#btn-ramuan b,#btn-ramuan2 b,#btn-ramuan3 b{position:absolute;top:-5px;right:-3px;background:#ef4444;border-radius:9px;font-size:11px;padding:0 5px;border:1px solid #fff}';
    document.head.appendChild(st);
    var tas = dom('div', 'pnl sembunyi'), toko = dom('div', 'pnl sembunyi'), pilihT = null, tabT = 'senjata', pesan = '', namaToko = 'Toko Kerajaan', yakinBuang = null;
    tas.id = 'layar-tas'; toko.id = 'layar-toko'; kotak.appendChild(tas); kotak.appendChild(toko);
    var misi = dom('div', 'pnl sembunyi'); misi.id = 'layar-misi'; kotak.appendChild(misi);
    st.textContent += '.tas2{flex:1;min-height:0;display:grid;gap:8px;grid-template-columns:1fr;overflow-y:auto;align-content:start}.kol{display:flex;flex-direction:column;gap:8px;min-width:0}'
      + '@media (orientation:landscape){.tas2{grid-template-columns:minmax(0,5fr) minmax(0,7fr);overflow:hidden;align-content:stretch}.tas2>.kol{overflow-y:auto;min-height:0}}'
      + '.st6{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}.st6 div{background:rgba(255,255,255,.07);border-radius:8px;padding:4px 2px;text-align:center;font-size:10px;color:#94a3b8}.st6 b{display:block;font-size:13px;color:#fff}'
      + '.kt{display:grid;grid-template-columns:repeat(auto-fill,minmax(58px,1fr));gap:6px}.kt .br{height:58px;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(255,255,255,.06)}.kt .br span{display:block;width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:9px;color:#cbd5e1}.kt .kosong{border:2px solid rgba(255,255,255,.1);border-radius:10px;height:58px}'
      + '.sb .sl{min-width:0}.sb .sl span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.judul2{font-size:11px;font-weight:700;color:#94a3b8;text-transform:uppercase}';
    var kn = dom('div'); kn.id = 'koin'; $('hud').appendChild(kn);
    var rm = dom('div', 'tbl'); rm.id = 'btn-ramuan'; rm.innerHTML = '🧪<b id="rm-n">0</b><small>Ramuan</small>'; kotak.appendChild(rm);
    var rm2 = dom('div', 'tbl'); rm2.id = 'btn-ramuan2'; rm2.innerHTML = '⚡<b id="rm-n2">0</b><small>Energi</small>'; kotak.appendChild(rm2);
    var rm3 = dom('div', 'tbl'); rm3.id = 'btn-ramuan3'; rm3.innerHTML = '💪<b id="rm-n3">0</b><small>Kuat</small>'; kotak.appendChild(rm3);
    var bdk = dom('div', ''); bdk.id = 'bidik'; kotak.appendChild(bdk);
    function el(tag, kelas, teks) { var e = dom(tag, kelas); if (teks !== undefined) e.textContent = teks; return e; }
    function tutupSemua() { tampil('layar-tas', false); tampil('layar-toko', false); tampil('layar-misi', false); tampil('layar-status', false); if (status === 'MENU') { status = 'MAIN'; terakhir = performance.now(); } }
    tutupPanel = tutupSemua;
    function kepala(judul, p, tombolLain) {
      var k = el('div', 'pk'); k.appendChild(el('b', null, judul)); k.appendChild(el('span', 'kn', '🪙 ' + P.koin));
      if (tombolLain) k.appendChild(tombolLain); var x = el('button', 'px', '✕'); x.onclick = tutupSemua; k.appendChild(x); return k;
    }
    function selisih(b) {
      var lama = KAT[P.pakai[b.jenis]], l = [];
      ATR.forEach(function (a) { var d = (b.atr[a[0]] || 0) - (lama && lama !== b ? (lama.atr[a[0]] || 0) : 0); if (b === lama) d = 0; if (d) { var s = el('div', null, (d > 0 ? '▲ +' : '▼ ') + d + a[2] + ' ' + a[1]); s.style.color = d > 0 ? '#7dffa1' : '#ff8a8a'; l.push(s); } });
      return l;
    }
    function infoBarang(b) {
      var d = el('div', 'dt'), n = el('b', null, b.ikon + ' ' + b.nama); n.style.color = LANGKA[b.langka].w; d.appendChild(n);
      d.appendChild(el('div', null, LANGKA[b.langka].nama + ' • ' + (b.jenis === 'senjata' ? 'Skin ' + SENJATA[b.untuk].nama : b.jenis === 'ramuan' ? 'Ramuan' : SLOT[b.jenis].nama)));
      d.appendChild(el('div', null, teksAtr(b))); if (b.jenis !== 'ramuan') selisih(b).forEach(function (x) { d.appendChild(x); }); return d;
    }
    function kartu(b, jml, on, klik) {
      var e = el('div', 'br' + (on ? ' on' : '')); e.style.borderColor = LANGKA[b.langka].w; var i = el('i', null, b.ikon); i.style.color = b.warnaCss; e.appendChild(i); e.appendChild(el('span', null, b.nama));
      if (jml > 1) e.appendChild(el('em', null, 'x' + jml)); e.onclick = klik; return e;
    }
    var PESAN_TEMPUR = '⚔ Kamu sedang bertarung. Menjauh dari monster atau masuk kota dulu.';
    function gambarTas() {
      tas.innerHTML = ''; tas.appendChild(kepala('🎒 Tas', tas));
      var badan = el('div', 'tas2'), kiri = el('div', 'kol'), kanan = el('div', 'kol'); badan.appendChild(kiri); badan.appendChild(kanan); tas.appendChild(badan);
      var sb = el('div', 'sb'); URUT_SLOT.forEach(function (s) {
        var b = KAT[P.pakai[s]], e = el('div', 'sl' + (b ? ' isi' : '') + (pilihT && pilihT.slot === s ? ' on' : '')), i = el('i', null, b ? b.ikon : SLOT[s].ikon);
        if (b) { e.style.borderColor = LANGKA[b.langka].w; i.style.color = b.warnaCss; } else i.style.opacity = 0.35; e.appendChild(i); e.appendChild(el('span', null, SLOT[s].nama));
        e.onclick = function () { pilihT = b ? { slot: s } : null; pesan = b ? '' : 'Slot ' + SLOT[s].nama + ' masih kosong.'; yakinBuang = null; gambarTas(); }; sb.appendChild(e);
      }); kiri.appendChild(el('div', 'judul2', 'Dipakai')); kiri.appendChild(sb);
      var st6 = el('div', 'st6'); [['⚔ Serangan', P.dmg], ['❤ Nyawa', P.hpMax], ['👟 Cepat', (S.kec >= 0 ? '+' : '') + S.kec + '%'], ['💥 Kritis', S.krit + '%'], ['🩸 Sedot', S.hisap + '%'], ['🪙 Bonus', S.koin + '%']].forEach(function (a) { var d = el('div', null, a[0]); d.appendChild(el('b', null, String(a[1]))); st6.appendChild(d); }); kiri.appendChild(st6); var ps_ = el('div', 'ps', teksPasif()); ps_.style.color = '#ffe08a'; kiri.appendChild(ps_);
      if (pilihT) {
        var b2 = KAT[pilihT.slot ? P.pakai[pilihT.slot] : pilihT.id];
        if (b2) {
          var d = infoBarang(b2), pr = el('div', 'pr'), t;
          if (pilihT.slot) { t = el('button', 'pb m', 'Lepas'); t.onclick = function () { if (!lepasBarang(pilihT.slot)) pesan = terkunciTempur() ? PESAN_TEMPUR : 'Tas penuh, tidak bisa melepas.'; else { pesan = 'Dilepas: ' + b2.nama; pilihT = null; } gambarTas(); }; pr.appendChild(t); }
          else if (b2.jenis === 'ramuan') { t = el('button', 'pb h', 'Gunakan'); t.onclick = function () { var r = pakaiRamuan(b2.id); pesan = r === 'ok' ? 'Dipakai: ' + b2.nama : r; if (!jmlRamuan(b2.id)) pilihT = null; gambarTas(); }; pr.appendChild(t); }
          else if (!cocokSenjata(b2)) { t = el('button', 'pb m', 'Khusus ' + SENJATA[b2.untuk].nama); pr.appendChild(t); }
          else { t = el('button', 'pb h', 'Pakai'); t.onclick = function () { if (pakaiBarang(b2.id)) { pesan = 'Dipakai: ' + b2.nama; pilihT = { slot: b2.jenis }; } else pesan = terkunciTempur() ? PESAN_TEMPUR : 'Barang ini tidak bisa dipakai.'; gambarTas(); }; pr.appendChild(t); }
          if (!pilihT.slot) { var bu = el('button', 'pb b', yakinBuang === b2.id ? 'Yakin buang?' : 'Buang'); bu.onclick = function () { if (yakinBuang !== b2.id) { yakinBuang = b2.id; gambarTas(); return; } kurangTas(b2.id, 99); pilihT = null; yakinBuang = null; pesan = 'Dibuang: ' + b2.nama; simpanProgres(); gambarTas(); }; pr.appendChild(bu); }
          d.insertBefore(pr, d.children[1] || null); kiri.appendChild(d);
        } else pilihT = null;
      }
      kiri.appendChild(el('div', 'ps', pesan));
      kanan.appendChild(el('div', 'judul2', 'Isi tas ' + P.tas.length + '/' + TAS_MAKS));
      var gr = el('div', 'kt'); P.tas.slice().sort(function (p, q) { var u = KAT[p.id], v = KAT[q.id]; return (u && !cocokSenjata(u) ? 1 : 0) - (v && !cocokSenjata(v) ? 1 : 0); }).forEach(function (x) { var b = KAT[x.id]; if (b) { var kt = kartu(b, x.jml, pilihT && pilihT.id === x.id, function () { pilihT = { id: x.id }; pesan = ''; yakinBuang = null; gambarTas(); }); if (!cocokSenjata(b)) { kt.style.opacity = '.45'; kt.appendChild(el('em', null, '🔒')); } gr.appendChild(kt); } });
      for (var k = P.tas.length; k < TAS_MAKS; k++) gr.appendChild(el('div', 'kosong')); kanan.appendChild(gr);
      perbaruiHud();
    }
    function gambarMisi(mode) {
      var qd = misiQ; misi.innerHTML = ''; misi.appendChild(kepala(mode === 'desa' ? '🏘 Misi ' + qd.nama : mode === 'setor' ? '📨 Setor Misi' : '📋 Papan Misi', misi)); var isi = el('div', 'pi'); misi.appendChild(isi);
      isi.appendChild(el('div', 'stat', '🎖 Rank Guild: ' + rankNama() + '  •  misi selesai: ' + (P.misiSelesai || 0) + (rankIdx() < 6 ? '  •  rank berikut di ' + RANK[rankIdx() + 1][1] : '  •  rank tertinggi!')));
      function baris(m, tombol) {
        var J = JENIS_MISI[m.jenis], r = el('div', 'bs'), tx = el('div', 'tx'); r.appendChild(el('div', 'ik', J.ikon));
        tx.appendChild(el('b', null, J.teks + (m.tujuan ? ' ' + m.tujuan.nama + (m.jenis === 'papan' && m.maju < m.n ? ' — ' + teksTahap(tahapPapan(m)) : '') + ' (' + Math.round(jarak(P.x, P.z, m.tujuan.x, m.tujuan.z)) + ' m)' : '') + ' (' + m.maju + '/' + m.n + ')')); tx.appendChild(el('span', null, 'Hadiah: 🪙 ' + m.koin + ' • ' + m.xp + ' XP')); r.appendChild(tx); if (tombol) r.appendChild(tombol); return r;
      }
      if (mode === 'papan') {
        var sisaP = 600 - Math.floor(Date.now() / 1000) % 600, sudah = P.papan && P.papan.slot === slotPapan() ? P.papan.ids : [];
        isi.appendChild(el('div', 'judul2', '10 misi dari ' + PAPAN.length + ' • berganti dalam ' + Math.floor(sisaP / 60) + ':' + ('0' + sisaP % 60).slice(-2)));
        if (P.gelar && P.gelar.length) isi.appendChild(el('div', 'stat', '🏆 Gelar: ' + P.gelar.join(', ')));
        pilihPapan().forEach(function (qid) {
          var q = PAPAN[qid], r = URUT_PAPAN.indexOf(q[0]), ada = P.misi.some(function (x) { return x.qid === qid; }), beres = sudah.indexOf(qid) >= 0, kunci = r > rankIdx() + 1;
          var t = el('button', 'pb' + (ada || beres || kunci ? ' m' : ' h'), ada ? 'Diambil' : beres ? 'Selesai' : kunci ? '🔒 Rank ' + RANK[r - 1][0] : 'Ambil'), br = el('div', 'bs'), tx = el('div', 'tx');
          br.appendChild(el('div', 'ik', q[1])); tx.appendChild(el('b', null, '[' + q[0] + '] ' + q[2])); tx.appendChild(el('span', null, q[3] + ' • ' + q[4])); tx.appendChild(el('span', null, ' — 🪙 ' + q[5] + ' • ' + XP_PAPAN[r] + ' XP' + (q[7] ? ' • Gelar ' + q[7] : ''))); br.appendChild(tx); br.appendChild(t);
          if (!ada && !beres && !kunci) t.onclick = function () { if (P.misi.length >= MAKS_MISI) pesan = 'Misi sudah penuh.'; else { P.misi.push(ambilPapan(qid)); pesan = 'Misi diambil. Ikuti tanda 📜 di peta, lalu setor ke Lina.'; sfx('klik'); simpanProgres(); } gambarMisi(mode); };
          isi.appendChild(br);
        });
      }
      if (mode === 'desa') {
        isi.appendChild(el('div', 'judul2', 'Permintaan warga'));
        tawaranDesa(qd).forEach(function (m) {
          var ada = P.misi.some(function (q) { return q.jenis === m.jenis && q.asal === m.asal; }), t = el('button', 'pb' + (ada ? ' m' : ' h'), ada ? 'Diambil' : 'Ambil');
          if (!ada) t.onclick = function () { if (P.misi.length >= MAKS_MISI) pesan = 'Misi sudah penuh.'; else { P.misi.push(m); pesan = m.asal ? 'Misi diambil. Setelah selesai, setor ke ' + m.asal + '.' : 'Misi diambil. Setelah selesai, setor ke Lina.'; sfx('klik'); simpanProgres(); } gambarMisi(mode); };
          isi.appendChild(baris(m, t));
        });
      }
      isi.appendChild(el('div', 'judul2', 'Misiku'));
      if (!P.misi.length) isi.appendChild(el('div', 'stat', 'Belum ada misi. Ambil di Papan Misi.'));
      P.misi.forEach(function (m) {
        var selesai = m.maju >= m.n, t = null;
        if ((mode === 'setor' && !m.asal) || (mode === 'desa' && m.asal === qd.nama)) {
          t = el('button', 'pb' + (selesai ? ' h' : ' m'), selesai ? 'Setor' : 'Belum');
          if (selesai) t.onclick = function () { var i = P.misi.indexOf(m); if (i < 0) return; var r0 = rankIdx(); P.misi.splice(i, 1); P.koin += m.koin; dapatXp(m.xp); P.misiSelesai = (P.misiSelesai || 0) + 1; if (m.jenis === 'papan') { if (!P.papan || P.papan.slot !== slotPapan()) P.papan = { slot: slotPapan(), ids: [] }; P.papan.ids.push(m.qid); var gl = PAPAN[m.qid][7]; if (gl) { P.gelar = P.gelar || []; if (P.gelar.indexOf(gl) < 0) P.gelar.push(gl); } } sfx('koin'); pesan = 'Disetor! +' + m.koin + ' koin, +' + m.xp + ' XP'; if (rankIdx() > r0) { pesan += '  🎖 NAIK RANK GUILD: ' + rankNama() + '! Misi lebih sulit terbuka.'; sfx('naik'); } simpanProgres(); gambarMisi(mode); };
        } else if (m.asal && mode !== 'desa') { t = el('button', 'pb m', 'Setor di ' + m.asal.slice(0, 14)); t.disabled = true;
        }
        var br = baris(m, t);
        if (m.maju < m.n) { var bt = el('button', 'pb b', 'Batal'); bt.onclick = function () { var i = P.misi.indexOf(m); if (i >= 0) P.misi.splice(i, 1); pesan = 'Misi dibatalkan.'; simpanProgres(); gambarMisi(mode); }; br.appendChild(bt); }
        isi.appendChild(br);
      });
      isi.appendChild(el('div', 'ps', pesan)); perbaruiHud();
    }
    bukaMisi = function (mode, q) { if (status !== 'MAIN') return; misiQ = q || null; masuk.x = masuk.y = 0; masuk.serang = false; status = 'MENU'; pesan = ''; gambarMisi(mode); tampil('layar-misi', true); sfx('klik'); };
    var RAMUAN_PER_HARI = 10;   // batas beli ramuan (semua jenis) per hari game
    function sisaRamuan() { return P.rmBeli && P.rmBeli.hari === hariKe ? Math.max(0, RAMUAN_PER_HARI - P.rmBeli.n) : RAMUAN_PER_HARI; }
    function beli(b) {
      if (b.jenis === 'ramuan' && !sisaRamuan()) { pesan = 'Batas beli ' + RAMUAN_PER_HARI + ' ramuan hari ini habis. Datang lagi besok.'; return; }
      if (b.jenis !== 'ramuan' && punya(b.id)) { pesan = 'Kamu sudah punya ' + b.nama; return; }
      if (P.koin < b.harga) { pesan = 'Koin tidak cukup.'; return; }
      if (tasPenuh(b.id)) { pesan = 'Tas penuh. Jual atau buang barang dulu.'; return; }
      P.koin -= b.harga; tambahTas(b.id, 1); sfx('koin'); pesan = 'Dibeli: ' + b.nama + '.';
      if (b.jenis === 'ramuan') { P.rmBeli = { hari: hariKe, n: RAMUAN_PER_HARI - sisaRamuan() + 1 }; pesan += ' Sisa jatah hari ini: ' + sisaRamuan() + '.'; }
      if (b.jenis !== 'ramuan' && !P.pakai[b.jenis]) { pakaiBarang(b.id); pesan += ' Langsung dipakai.'; } else simpanProgres();
      perbaruiHud();
    }
    var BIOM_TOKO = ['hutan', 'gurun', 'salju', 'rawa', 'gua', 'kastil', 'desa'];
    // stok khas bioma: berganti tiap 4 hari game; barang langka bobotnya kecil sehingga jarang muncul
    function stokBioma() {
      var bm = biomDi(P.x, P.z), per = Math.floor(hariKe / 4), r = benih(hash2(BIOM_TOKO.indexOf(bm) + 11, per * 7 + 3)), pool = DAFTAR.filter(function (b) { return b.jenis !== 'ramuan' && !hanyaJatuh(b) && cocokSenjata(b) && !punya(b.id); }), hasil = pool.filter(function (b) { return b.sk >= 0; }), n, i, tot, x, k;
      pool = pool.filter(function (b) { return !(b.sk >= 0); }); n = Math.min(4, pool.length);
      for (k = 0; k < n; k++) {
        tot = 0; pool.forEach(function (b) { tot += LANGKA[b.langka].bobot; }); x = r() * tot;
        for (i = 0; i < pool.length; i++) { x -= LANGKA[pool[i].langka].bobot; if (x <= 0) break; }
        i = Math.min(i, pool.length - 1); hasil.push(pool[i]); pool.splice(i, 1);
      }
      hasil.sort(function (a, b) { return hargaKhas(a) - hargaKhas(b); }); return { bm: bm, sisa: 4 - (hariKe % 4), daftar: hasil };
    }
    function hargaKhas(b) { return Math.round(Math.max(b.harga || 0, LANGKA[b.langka].jual * 3)); }
    function gambarToko() {
      toko.innerHTML = ''; var kt = el('button', 'px', '🎒'); kt.onclick = function () { bukaTas(); };
      toko.appendChild(kepala('🏪 ' + namaToko, toko, kt)); var tb = el('div', 'tb');
      [['senjata', 'Skin Senjata'], ['khas', 'Khas Bioma'], ['jurus', 'Jurus Unik'], ['pakaian', 'Pakaian'], ['ramuan', 'Ramuan'], ['jual', 'Jual']].forEach(function (t) { var e = el('button', tabT === t[0] ? 'on' : '', t[1]); e.onclick = function () { tabT = t[0]; pesan = ''; gambarToko(); }; tb.appendChild(e); });
      toko.appendChild(tb); var isi = el('div', 'pi'); toko.appendChild(isi);
      var daftar = (tabT === 'jual' || tabT === 'jurus' || tabT === 'khas') ? [] : DAFTAR.filter(function (b) { return b.harga > 0 && cocokSenjata(b) && (tabT === 'senjata' ? b.jenis === 'senjata' : tabT === 'ramuan' ? b.jenis === 'ramuan' : (b.jenis !== 'senjata' && b.jenis !== 'ramuan')); });
      function baris(b, ket, tombol) {
        var r = el('div', 'bs'); r.style.borderColor = LANGKA[b.langka].w; var ik = el('div', 'ik', b.ikon); ik.style.color = b.warnaCss; r.appendChild(ik);
        var tx = el('div', 'tx'), nm = el('b', null, b.nama + (ket || '')); nm.style.color = LANGKA[b.langka].w; tx.appendChild(nm); tx.appendChild(el('span', null, teksAtr(b))); r.appendChild(tx); r.appendChild(tombol); return r;
      }
      if (tabT === 'ramuan') isi.appendChild(el('div', 'stat', 'Jatah beli ramuan hari ini: ' + sisaRamuan() + ' dari ' + RAMUAN_PER_HARI + '.'));
      daftar.forEach(function (b) {
        var punyaIni = b.jenis !== 'ramuan' && punya(b.id), t = el('button', 'pb' + (punyaIni || P.koin < b.harga || (b.jenis === 'ramuan' && !sisaRamuan()) ? ' m' : ' h'), punyaIni ? 'Dimiliki' : '🪙 ' + b.harga);
        if (!punyaIni) t.onclick = function () { beli(b); gambarToko(); }; isi.appendChild(baris(b, b.jenis === 'ramuan' && jmlRamuan(b.id) ? ' (punya ' + jmlRamuan(b.id) + ')' : '', t));
      });
      if (tabT === 'khas') {
        var sb = stokBioma(); isi.appendChild(el('div', 'stat', 'Dagangan khas bioma ' + sb.bm + '. Ganti stok dalam ' + sb.sisa + ' hari game. Barang langka jarang muncul.'));
        sb.daftar.forEach(function (b) {
          var hg = hargaKhas(b), t = el('button', 'pb' + (P.koin < hg ? ' m' : ' h'), '🪙 ' + hg);
          t.onclick = function () { if (P.koin < hg) pesan = 'Koin tidak cukup.'; else if (tasPenuh(b.id)) pesan = 'Tas penuh.'; else { P.koin -= hg; tambahTas(b.id, 1); sfx('koin'); pesan = 'Dibeli: ' + b.nama + '.'; if (!P.pakai[b.jenis]) { pakaiBarang(b.id); pesan += ' Langsung dipakai.'; } else simpanProgres(); } gambarToko(); };
          isi.appendChild(baris(b, '', t));
        });
      }
      if (tabT === 'jurus') {
        Object.keys(JURUS).filter(function (k) { return k === senjataDasar; }).forEach(function (k) {
          var J = JURUS[k], milik = !!P.jurusBeli[k], t = el('button', 'pb' + (milik || P.koin < J.harga ? ' m' : ' h'), milik ? 'Dimiliki' : '🪙 ' + J.harga);
          if (!milik) t.onclick = function () { if (P.koin < J.harga) pesan = 'Koin tidak cukup.'; else { P.koin -= J.harga; P.jurusBeli[k] = true; sfx('koin'); pesan = 'Dibeli: ' + J.nama + '. Aktif saat kamu memakai ' + SENJATA[k].nama + '.'; simpanProgres(); perbaruiHud(); } gambarToko(); };
          var r = el('div', 'bs'); r.style.borderColor = '#f59e0b'; var ik = el('div', 'ik', J.ikon); r.appendChild(ik);
          var tx = el('div', 'tx'); tx.appendChild(el('b', null, J.nama + ' (' + SENJATA[k].nama + ')')); tx.appendChild(el('span', null, J.ket)); r.appendChild(tx); r.appendChild(t); isi.appendChild(r);
        });
      }
      if (tabT === 'jual') {
        P.tas.forEach(function (x) {
          var b = KAT[x.id]; if (!b) return; var t = el('button', 'pb b', 'Jual 🪙 ' + hargaJual(b));
          t.onclick = function () { P.koin += hargaJual(b); kurangTas(b.id, 1); sfx('koin'); pesan = 'Terjual: ' + b.nama; simpanProgres(); gambarToko(); }; isi.appendChild(baris(b, x.jml > 1 ? ' x' + x.jml : '', t));
        });
        if (!P.tas.length) isi.appendChild(el('div', 'stat', 'Tasmu kosong, tidak ada yang bisa dijual. Barang yang sedang dipakai tidak dijual.'));
      } else if (!daftar.length && tabT !== 'jurus' && tabT !== 'khas') isi.appendChild(el('div', 'stat', 'Belum ada barang di bagian ini.'));
      isi.appendChild(el('div', 'ps', pesan)); perbaruiHud();
    }
    bukaTas = function () { if (status !== 'MAIN' && status !== 'MENU') return; masuk.x = masuk.y = 0; masuk.serang = false; status = 'MENU'; tampil('layar-toko', false); pilihT = null; pesan = ''; yakinBuang = null; gambarTas(); tampil('layar-tas', true); };
    bukaToko = function (nama) { if (status !== 'MAIN' && status !== 'MENU') return; masuk.x = masuk.y = 0; masuk.serang = false; status = 'MENU'; tampil('layar-tas', false); namaToko = nama || 'Toko Kerajaan'; pesan = ''; gambarToko(); tampil('layar-toko', true); sfx('klik'); };
    var bt = dom('div', 'ikon'); bt.id = 'btn-tas'; bt.textContent = '🎒'; bt.title = 'Tas'; $('atas-kanan').insertBefore(bt, $('atas-kanan').firstChild);
    bt.addEventListener('click', function () { if (status === 'MENU' && !tas.classList.contains('sembunyi')) tutupSemua(); else bukaTas(); });
    // ---------- panel status ----------
    var stl = dom('div'); stl.id = 'layar-status'; stl.className = 'layar sembunyi'; stl.style.cssText = 'padding:0;gap:0;overflow:hidden;background:rgba(6,10,30,.96);text-align:left'; kotak.appendChild(stl);
    var cssS = dom('style'); cssS.textContent = '#stp{position:absolute;left:50%;top:50%;width:830px;height:440px;color:#fff;font-weight:700}#stp div{box-sizing:border-box}#stp .kt2{position:absolute;background:linear-gradient(#1d2766,#161d4d);border:2px solid #4655b8;border-radius:12px;padding:8px 10px}'
      + '#stp .jd{font-size:15px;color:#dbe4ff;margin-bottom:4px}#stp .jd:before{content:"◈ ";color:#8fb4ff}#stp .br2{display:flex;align-items:center;gap:8px;height:31px;font-size:13px}#stp .br2 span{flex:1;white-space:nowrap}#stp .br2 i{width:20px;font-style:normal;text-align:center}'
      + '#stp button{font-family:inherit;font-weight:800;color:#fff;cursor:pointer}#stp .tb{width:28px;height:28px;flex-shrink:0;border-radius:7px;border:2px solid #7cc0ff;background:#2563eb;font-size:19px;line-height:20px;padding:0}#stp .tb:disabled{opacity:.3;border-color:#64748b;background:#334155}'
      + '#stp .nv{display:flex;align-items:center;gap:10px;width:100%;height:50px;padding:0 14px;margin-bottom:7px;border:2px solid transparent;border-radius:10px;background:none;font-size:15px;text-align:left}#stp .nv.on{background:#1d6fe8;border-color:#8fd0ff;box-shadow:0 0 14px #3b82f6}'
      + '#stp .slot{width:56px;height:56px;border-radius:10px;border:2px solid #7c5ce0;background:#3a2a7a;display:flex;align-items:center;justify-content:center;font-size:28px}#stp .slot+small{display:block;width:56px;text-align:center;font-size:10px;margin-top:3px;color:#cbd5e1;white-space:nowrap;overflow:hidden}';
    document.head.appendChild(cssS);
    var stp = dom('div'); stp.id = 'stp'; stl.appendChild(stp);
    var tabS = 'status', rdS = null, gambarKar = '';
    function skalaStatus() { var k = Math.min(kotak.clientWidth / 838, kotak.clientHeight / 448); stp.style.transform = 'translate(-50%,-50%) scale(' + k + ')'; }
    window.addEventListener('resize', skalaStatus);
    function fotoKarakter() {   // karakter beserta senjata yang sedang dipakai, digambar sekali tiap panel dibuka
      try {
        if (!rdS) { rdS = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); rdS.setSize(300, 280); }
        var pm = C.pemain, kr = KARAKTER[karAktif].w, m = kr ? buatKarakter(karAktif) : buatManusia(warnaHex(warna(pm.warna, '#3b82f6')), warnaHex(warna(pm.kulit, '#f1c27d')), 0x374151, 0xe5e7eb, 1, false), sk = KAT[P.pakai.senjata];
        pasangSenjata(m, senjataAktif, sk ? sk.warna : warnaHex(warna(pm.senjata, '#e5e7eb')), sk ? sk.kilau : null, !!sk, sk); if (!kr) rambut(m, 0x3b2a1a, 0xb91c1c);
        if (m.tameng) m.tameng.visible = senjataAktif === 'palu' && !m.skPerisai;
        var sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 300 / 280, 0.1, 50), l = new THREE.DirectionalLight(0xffffff, 0.8);
        l.position.set(2, 5, 6); sc.add(l); sc.add(new THREE.AmbientLight(0xffffff, 0.65));
        m.akar.position.set(0, 0, 0); m.akar.rotation.set(0, 0.35, 0); sc.add(m.akar);
        var bx = new THREE.Box3().setFromObject(m.akar), t = bx.getCenter(new THREE.Vector3()), uk = bx.getSize(new THREE.Vector3()), jr = Math.max(uk.y, uk.x, uk.z) * 1.9;
        cam.position.set(t.x, t.y + jr * 0.12, t.z + jr); cam.lookAt(t); rdS.render(sc, cam); return rdS.domElement.toDataURL();
      } catch (e) { return ''; }
    }
    function kotakS(x, y, w, h, judul) { var d = el('div', 'kt2'); d.style.cssText = 'left:' + x + 'px;top:' + y + 'px;width:' + w + 'px;height:' + h + 'px'; if (judul) d.appendChild(el('div', 'jd', judul)); stp.appendChild(d); return d; }
    function tombolTambah(k) { var t = el('button', 'tb', '+'); t.dataset.k = k; t.disabled = !poinSisa(); t.onclick = function () { if (tambahPoin(k)) gambarStatus(); }; return t; }
    function barisS(ke, ikon, nama, nilai, k) { var r = el('div', 'br2'); r.appendChild(el('i', null, ikon)); r.appendChild(el('span', null, nama)); r.appendChild(el('b', null, nilai)); if (k) r.appendChild(tombolTambah(k)); else { var g = el('div'); g.style.width = '28px'; r.appendChild(g); } ke.appendChild(r); }
    function bilah(ke, ikon, nama, kini, maks, wrn, k) {
      var r = el('div'); r.style.cssText = 'display:flex;align-items:center;gap:8px;height:40px'; var i = el('div', null, ikon); i.style.cssText = 'font-size:20px;width:26px'; r.appendChild(i);
      var t = el('div'); t.style.flex = '1'; var a = el('div'); a.style.cssText = 'display:flex;justify-content:space-between;font-size:13px'; a.appendChild(el('span', null, nama)); a.appendChild(el('span', null, Math.ceil(kini) + ' / ' + maks)); t.appendChild(a);
      var b = el('div'); b.style.cssText = 'height:9px;border-radius:5px;background:#0d1238;overflow:hidden'; var c = el('div'); c.style.cssText = 'height:100%;background:' + wrn + ';width:' + Math.max(0, Math.min(100, kini / maks * 100)) + '%'; b.appendChild(c); t.appendChild(b); r.appendChild(t); r.appendChild(tombolTambah(k)); ke.appendChild(r);
    }
    function gambarStatus() {
      stp.innerHTML = ''; var sisa = poinSisa();
      var jd = el('div', null, '✦ ' + ({ status: 'Status', skill: 'Skill', misi: 'Quest' })[tabS]); jd.style.cssText = 'position:absolute;left:8px;top:2px;font-size:26px'; stp.appendChild(jd);
      var po = el('div', null, '💎 Poin Status'); po.style.cssText = 'position:absolute;left:520px;top:4px;width:240px;height:34px;padding:6px 14px;border-radius:9px;background:#141a48;border:2px solid #4655b8;font-size:14px'; var pn = el('b', null, String(sisa)); pn.id = 'st-poin'; pn.style.cssText = 'float:right;color:#ffd84a;font-size:18px;line-height:18px'; po.appendChild(pn); stp.appendChild(po);
      var x = el('button', null, '✕'); x.id = 'st-tutup'; x.style.cssText = 'position:absolute;right:6px;top:0;width:42px;height:42px;border-radius:11px;border:2px solid #fca5a5;background:#dc2626;font-size:20px'; x.onclick = tutupSemua; stp.appendChild(x);
      var nav = el('div'); nav.style.cssText = 'position:absolute;left:0;top:50px;width:142px'; stp.appendChild(nav);
      [['status', '👤', 'Status'], ['tas', '🎒', 'Inventory'], ['skill', '🔥', 'Skill'], ['misi', '📜', 'Quest'], ['peta', '📍', 'Map'], ['setel', '⚙', 'Settings']].forEach(function (n) {
        var b = el('button', 'nv' + (tabS === n[0] ? ' on' : '')); b.dataset.n = n[0]; b.appendChild(el('span', null, n[1])); b.appendChild(el('span', null, n[2]));
        b.onclick = function () {
          if (n[0] === 'tas') { tampil('layar-status', false); bukaTas(); }
          else if (n[0] === 'peta') { tutupSemua(); if (petaMini && !petaBesar) { petaBesar = true; petaMini.style.width = petaMini.style.height = 'min(260px,70vmin)'; gambarPetaMini(); } }
          else if (n[0] === 'setel') { tutupSemua(); jeda(true); var bs = $('btn-setel'); if (bs) bs.click(); }
          else { tabS = n[0]; gambarStatus(); }
        }; nav.appendChild(b);
      });
      if (tabS === 'skill' || tabS === 'misi') {
        var k = kotakS(150, 50, 674, 386, tabS === 'skill' ? 'Skill ' + SENJATA[senjataAktif].nama : 'Misi yang sedang diambil');
        if (tabS === 'skill') { SKILL[senjataAktif].forEach(function (q) { barisS(k, q[0], q[1], 'Energi ' + q[3] + ' • jeda ' + q[2] + ' dtk'); }); var J = JURUS[senjataAktif]; if (J) barisS(k, '✨', 'Jurus unik: ' + J.nama, P.jurusBeli[senjataAktif] ? 'Sudah dibeli' : 'Belum dibeli'); }
        else { (P.misi || []).forEach(function (m) { var J2 = JENIS_MISI[m.jenis]; barisS(k, J2.ikon, J2.teks + (m.tujuan ? ' ' + m.tujuan.nama : '') + (m.jenis === 'papan' && m.maju < m.n ? ' — ' + teksTahap(tahapPapan(m)) : ''), m.maju + '/' + m.n + '  •  🪙 ' + m.koin); }); if (!P.misi || !P.misi.length) k.appendChild(el('div', 'br2', 'Belum ada misi. Ambil di Guild atau dari warga desa.')); }
        skalaStatus(); return;
      }
      var kr = KARAKTER[karAktif], nama = kr && kr.w ? kr.nama + ' • ' + kr.peran : (C.pemain.nama || 'Pahlawan');
      var nm = el('div', null, nama); nm.style.cssText = 'position:absolute;left:150px;width:280px;top:46px;text-align:center;font-size:22px'; stp.appendChild(nm);
      var lv = el('div', null, 'Lv. ' + P.lv); lv.style.cssText = 'position:absolute;left:150px;width:280px;top:73px;text-align:center;font-size:20px;color:#ffd84a'; stp.appendChild(lv);
      var ex = el('div'); ex.style.cssText = 'position:absolute;left:154px;width:272px;top:101px;display:flex;align-items:center;gap:8px;font-size:12px'; ex.appendChild(el('span', null, 'EXP'));
      var eb = el('div'); eb.style.cssText = 'flex:1;height:11px;border-radius:6px;background:#0d1238;border:1px solid #4655b8;overflow:hidden'; var ei = el('div'); ei.style.cssText = 'height:100%;background:#ffd84a;width:' + Math.min(100, P.xp / P.xpNext * 100) + '%'; eb.appendChild(ei); ex.appendChild(eb); ex.appendChild(el('span', null, Math.round(P.xp) + ' / ' + P.xpNext)); stp.appendChild(ex);
      var al = el('div'); al.style.cssText = 'position:absolute;left:185px;top:262px;width:210px;height:34px;border:3px solid #4fc3ff;border-radius:50%;box-shadow:0 0 16px #38bdf8'; stp.appendChild(al);
      if (gambarKar) { var im = el('img'); im.src = gambarKar; im.style.cssText = 'position:absolute;left:184px;top:114px;width:212px;height:198px;pointer-events:none'; stp.appendChild(im); }
      var d = kotakS(436, 46, 388, 108, 'Data Karakter'); var kiri = el('div'); kiri.style.cssText = 'float:left;width:238px;margin-top:-4px'; d.appendChild(kiri);
      bilah(kiri, '❤️', 'HP', P.hp, P.hpMax, '#3ee34f', 'hp'); bilah(kiri, '⚡', 'MP', P.en, P.enMax, '#38b6ff', 'mp');
      var daya = Math.round(P.dmg * 4 + P.hpMax * 0.5 + P.enMax * 0.5 + defTotal() * 4 + S.krit * 5 + (critKali() - 1) * 100 + S.kec * 3 + (P.alok.hpR || 0) * 10 + (P.alok.mpR || 0) * 10);
      var pw = el('div'); pw.style.cssText = 'float:right;width:116px;text-align:center;border-left:2px solid #4655b8;height:72px'; pw.appendChild(el('div', null, '⚔ Power')); var pv = el('div', null, daya.toLocaleString('id-ID')); pv.id = 'st-power'; pv.style.cssText = 'font-size:30px;color:#ffd84a'; pw.appendChild(pv); d.appendChild(pw);
      var st2 = kotakS(436, 160, 388, 168, 'Statistik'), a = el('div'), b = el('div'); a.style.cssText = 'float:left;width:174px'; b.style.cssText = 'float:right;width:180px;border-left:2px solid #4655b8;padding-left:8px'; st2.appendChild(a); st2.appendChild(b);
      barisS(a, '🗡', 'ATK', String(P.dmg), 'atk'); barisS(a, '🛡', 'DEF', String(defTotal()), 'def'); barisS(a, '⭐', 'CRIT Rate', (S.krit + bonusKrit()) + '%', 'critR'); barisS(a, '💥', 'CRIT DMG', Math.round(critKali() * 100) + '%', 'critD');
      barisS(b, '👢', 'SPD', String(100 + S.kec), 'spd'); barisS(b, '➕', 'HP Regen', Math.round(regenHp() * 10) / 10 + '/s', 'hpR'); barisS(b, '💧', 'MP Regen', regenMp() + '/s', 'mpR'); barisS(b, '🌀', 'Element', 'None');
      var pl = kotakS(150, 334, 344, 104, 'Perlengkapan'), br = el('div'); br.style.cssText = 'display:flex;gap:8px'; pl.appendChild(br);
      URUT_SLOT.forEach(function (s) { var it = KAT[P.pakai[s]], w = el('div'), c = el('div', 'slot', it ? it.ikon : SLOT[s].ikon); if (it) c.style.borderColor = LANGKA[it.langka].w; else c.style.opacity = 0.4; w.appendChild(c); w.appendChild(el('small', null, it ? LANGKA[it.langka].nama : SLOT[s].nama)); br.appendChild(w); });
      var sk2 = kotakS(500, 334, 226, 104, 'Skill Utama'), bs = el('div'); bs.style.cssText = 'display:flex;gap:' + (SKILL[senjataAktif].length > 3 ? 1 : 10) + 'px'; sk2.appendChild(bs);
      SKILL[senjataAktif].forEach(function (q) { var w = el('div'), c = el('div', 'slot', q[0]); if (SKILL[senjataAktif].length > 3) c.style.width = c.style.height = '48px'; w.appendChild(c); w.appendChild(el('small', null, q[1])); if (SKILL[senjataAktif].length > 3) w.lastChild.style.width = '48px'; bs.appendChild(w); });
      var em = kotakS(732, 334, 92, 104, 'Elemen'), ei2 = el('div', null, '✧'); ei2.style.cssText = 'text-align:center;font-size:34px;color:#94a3b8;line-height:40px'; em.appendChild(ei2); var en2 = el('div', null, 'None'); en2.style.cssText = 'text-align:center;font-size:12px'; em.appendChild(en2);
      skalaStatus();
    }
    bukaStatus = function () { if (status !== 'MAIN' && status !== 'MENU') return; masuk.x = masuk.y = 0; masuk.serang = false; status = 'MENU'; tampil('layar-tas', false); tampil('layar-toko', false); tabS = 'status'; gambarKar = fotoKarakter(); tampil('layar-status', true); gambarStatus(); sfx('klik'); };
    var bst = dom('div', 'ikon'); bst.id = 'btn-status'; bst.textContent = '👤'; bst.title = 'Status'; $('atas-kanan').insertBefore(bst, $('atas-kanan').firstChild);
    var titik = dom('b'); titik.id = 'st-titik'; titik.style.cssText = 'position:absolute;right:-4px;top:-4px;min-width:17px;height:17px;border-radius:9px;background:#dc2626;color:#fff;font-size:11px;line-height:17px;text-align:center;display:none'; bst.style.position = 'relative'; bst.appendChild(titik);
    bst.addEventListener('click', function () { if (status === 'MENU' && !stl.classList.contains('sembunyi')) tutupSemua(); else bukaStatus(); });
    setInterval(function () { if (!P) return; var n = poinSisa(); titik.textContent = n > 99 ? '99+' : n; titik.style.display = n ? 'block' : 'none'; }, 500);
    pasangTombol('btn-ramuan', function () { ramuanCepat('rm-nyawa'); }); pasangTombol('btn-ramuan2', function () { ramuanCepat('rm-energi'); }); pasangTombol('btn-ramuan3', function () { ramuanCepat('rm-kuat'); });
    [0, 1, 2, 3].forEach(function (n) {
      var t = dom('div', 'tbl'); t.id = 'btn-sk' + n; t.style.cssText = 'right:' + (n < 3 ? 200 - n * 50 : 250) + 'px;bottom:170px;width:38px;height:38px;font-size:15px;background:rgba(168,85,247,.45)'; kotak.appendChild(t);
      pasangTombol('btn-sk' + n, function () { skillKarakter(n); });
    });
  })();
  // ---------- mabar: satu pemain jadi tuan rumah (menjalankan semua musuh), pemain lain menerima gambarnya ----------
  var SERVER_WS = window.NIKO_SERVER_WS || 'wss://niko-gemini.nazril-niko.workers.dev', mabar = null, idMusuh = 0;
  var KEAD = ['patroli', 'kejar', 'bidik', 'terjang', 'pulang', 'mati'], PALET = [0x3b82f6, 0xef4444, 0x22c55e, 0xf59e0b, 0xa855f7, 0x14b8a6, 0xec4899, 0x64748b];
  function tamu() { return !!mabar && modeAktif === 'mabar' && !mabar.host; }
  function tuan() { return !!mabar && modeAktif === 'mabar' && mabar.host; }
  var EMOTE = ['👋', '👍', '😂', '🆘', '❤'];
  // ---------- kotak pesan mabar ----------
  function tambahChat(nama, teks, sendiri) {
    var l = $('mabar-log'); if (!l) return; var b = dom('div', ''); b.style.cssText = 'margin-top:2px;padding:2px 7px;border-radius:8px;background:rgba(0,0,0,.5);font-size:12px;color:#fff;word-break:break-word';
    var n = dom('b', ''); n.textContent = (sendiri ? 'Kamu' : nama) + ': '; n.style.color = sendiri ? '#86efac' : '#fde68a'; b.appendChild(n); b.appendChild(document.createTextNode(teks)); l.appendChild(b);
    while (l.children.length > 6) l.removeChild(l.firstChild);
    setTimeout(function () { if (b.parentNode) b.remove(); }, 15000);
  }
  var chatT = 0;
  function kirimChat(inp) {
    var t = inp.value.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 80); inp.value = ''; var n = Date.now(); if (!t || n - chatT < 1000) return; chatT = n;
    siar({ t: 'chat', s: t }); tambahChat('', t, true); if (P) angkaDamage(P.x, 4.4, P.z, t.slice(0, 24), 'kritis');
  }
  function buatChat() {
    var w = dom('div', ''); w.id = 'mabar-chat'; w.style.cssText = 'position:absolute;left:8px;top:70px;width:min(230px,52vw);z-index:6;pointer-events:none';
    var log = dom('div', ''); log.id = 'mabar-log'; w.appendChild(log);
    var baris = dom('div', ''); baris.style.cssText = 'display:none;gap:4px;margin-top:4px;pointer-events:auto'; var inp = dom('input', ''); inp.maxLength = 80; inp.placeholder = 'Ketik pesan...'; inp.style.cssText = 'flex:1;min-width:0;border:0;border-radius:8px;padding:5px 8px;font-size:13px;background:rgba(255,255,255,.92)';
    ['keydown', 'keyup', 'keypress'].forEach(function (e) { inp.addEventListener(e, function (ev) { ev.stopPropagation(); if (e === 'keydown' && ev.key === 'Enter') kirimChat(inp); }); });
    var kb = dom('button', ''); kb.textContent = 'Kirim'; kb.style.cssText = 'border:0;border-radius:8px;padding:4px 9px;background:#22c55e;color:#fff;font-size:13px'; kb.addEventListener('click', function (ev) { ev.stopPropagation(); kirimChat(inp); });
    baris.appendChild(inp); baris.appendChild(kb); w.appendChild(baris); $('lapisan').appendChild(w);
    return function () { var buka = baris.style.display === 'none'; baris.style.display = buka ? 'flex' : 'none'; if (buka) inp.focus(); else inp.blur(); };
  }
  function siar(o) { if (mabar && mabar.ws && mabar.ws.readyState === 1) { try { mabar.ws.send(JSON.stringify(o)); } catch (e) { } } }
  function kirimKe(id, o) { o.to = id; siar(o); }
  function r1(v) { return Math.round(v * 10) / 10; } function r2(v) { return Math.round(v * 100) / 100; }
  function daftarJauh() { var l = []; if (tuan()) for (var k in mabar.pemain) { var r = mabar.pemain[k]; if (r.m) l.push(r); } return l; }
  function semuaPemain() { return [P].concat(daftarJauh()); }
  function jmlPemain() { return 1 + daftarJauh().length; }
  function pusatSpawn() { if (!tuan()) return P; if (mabar.pusatPaksa) return mabar.pusatPaksa; var l = semuaPemain().filter(function (q) { return !q.mati; }); return l.length ? l[Math.floor(Math.random() * l.length)] : P; }
  function targetE(e) {
    if (!tuan()) return P;
    var best = P, bd = P.mati ? 1e9 : jarak(e.x, e.z, P.x, P.z), l = daftarJauh(), i, d;
    for (i = 0; i < l.length; i++) { if (l[i].mati) continue; d = jarak(e.x, e.z, l[i].x, l[i].z); if (d < bd) { bd = d; best = l[i]; } }
    return best;
  }
  function kenaTarget(tg, dmg) { if (tg === P) terluka(dmg); else kirimKe(tg.id, { t: 'luka', d: Math.round(dmg) }); }
  function lambatTarget(tg) { if (tg === P) P.lambat = 3; else kirimKe(tg.id, { t: 'lbt' }); }
  function tarikTarget(tg, dx, dz) { if (tg === P) { P.x += dx; P.z += dz; dorongKeluar(P, 0.6); } else kirimKe(tg.id, { t: 'trk', dx: r2(dx), dz: r2(dz) }); }
  function statusE(e, k, v) { if (e.hantu) kirimKe(mabar.hostId, { t: 'st', id: e.id, k: k, v: v }); else if (k === 'pingsan') e.pingsan = v; else bakar(e, v); }
  function siarLahir(e, ke) { var o = { t: 'lahir', id: e.id, x: r1(e.x), z: r1(e.z), tp: e.t, lair: e.lair ? 1 : 0 }; if (ke) o.to = ke; siar(o); }
  function siarMati(e) { siar({ t: 'mati', id: e.id }); }
  function siarPel(x, z, h, vx, vz, w) { siar({ t: 'pel', x: r1(x), z: r1(z), h: r1(h), vx: r2(vx), vz: r2(vz), w: w }); }
  function lepasGrup(g) {
    (g.userData.musuh || []).forEach(function (e) { scene.remove(e.m.akar); if (e.bar) e.bar.remove(); var ix = musuh.indexOf(e); if (ix >= 0) musuh.splice(ix, 1); });
    g.userData.musuh = []; PENGHALANG = PENGHALANG.filter(function (q) { return q.k !== g.userData.key; });
  }
  function hapusLogika(k) { if (mabar && mabar.logika && mabar.logika[k]) { lepasGrup(mabar.logika[k]); delete mabar.logika[k]; } }
  function perbaruiLogika(dt) {
    mabar.tLog += dt; if (mabar.tLog < 1) return; mabar.tLog = 0;
    var perlu = {}, k, dx, dz, l = daftarJauh();
    l.forEach(function (r) { var cx = chunkDari(r.x), cz = chunkDari(r.z); for (dx = -1; dx <= 1; dx++) for (dz = -1; dz <= 1; dz++) perlu[(cx + dx) + ',' + (cz + dz)] = [cx + dx, cz + dz]; });
    for (k in mabar.logika) if (!perlu[k] || chunks[k]) hapusLogika(k);
    for (k in perlu) if (!chunks[k] && !mabar.logika[k]) {
      var si = infoSarang(perlu[k][0], perlu[k][1]), g = { userData: { musuh: [], key: k } }; mabar.logika[k] = g;
      if (si) { var bm = biomChunk(si.cx, si.cz); if (si.jenis === 'goa') bangunGoa(g, si, bm, true); isiSarang(g, si, bm); }
    }
  }
  // ----- pemain lain -----
  function avatarBuat(r, senjata, kar) {
    var kid = idKar(kar), kr = KARAKTER[kid].w, m = kr ? buatKarakter(kid) : buatManusia(PALET[r.id % 8], 0xf1c27d, 0x374151, 0xe5e7eb, 1, false); pasangSenjata(m, SENJATA[senjata] ? senjata : 'pedang', 0xe5e7eb); if (!kr) rambut(m, 0x2a1a0a, PALET[r.id % 8]); if (m.tameng) m.tameng.visible = senjata === 'palu';
    scene.add(m.akar); r.m = m; r.fase = 0; r.ayun = 0; r.hadap = 0; r.gy = 0; r.y = 0; r.mati = 0; r.hp = 100;
    r.bar = dom('div', 'bar-musuh'); r.bar.innerHTML = '<span class="nama"></span><div class="isi"><div></div></div>'; r.bar.firstChild.textContent = '👤 ' + r.nama; r.bar.style.display = 'none'; $('lapisan').appendChild(r.bar);
  }
  function avatarLepas(r) { if (r.m) { scene.remove(r.m.akar); r.m = null; } if (r.bar) { r.bar.remove(); r.bar = null; } }
  function avatarUpdate(r, dt) {
    if (!r.m) return; var k = Math.min(1, dt * 12), ox = r.x, oz = r.z, M = r.m;
    r.x += (r.tx - r.x) * k; r.z += (r.tz - r.z) * k; r.y = r.ty; r.gy = tinggiDi(r.x, r.z);
    var v = Math.hypot(r.x - ox, r.z - oz) / Math.max(dt, 0.001), sel = ((r.th - r.hadap + Math.PI * 3) % (Math.PI * 2)) - Math.PI; r.hadap += sel * Math.min(1, dt * 14);
    r.fase += dt * (v > 0.5 ? 9 : 0); var ay = v > 0.5 ? Math.sin(r.fase) * 0.8 : 0; M.kk.rotation.x = ay; M.kn.rotation.x = -ay; M.lk.rotation.x = -ay; M.rk.rotation.x = ay;
    if (M.sikuL) { M.lututL.rotation.x = Math.max(0, -ay) + 0.05; M.lututR.rotation.x = Math.max(0, ay) + 0.05; M.sikuL.rotation.x = M.sikuR.rotation.x = -0.25 - Math.abs(ay) * 0.4; }
    if (r.ayun > 0) { r.ayun -= dt; M.rk.rotation.x = -1.7 + (1 - r.ayun / 0.35) * 2.4; }
    M.akar.position.set(r.x, r.gy + r.y, r.z); M.akar.rotation.y = r.hadap + Math.PI; M.akar.rotation.x = r.mati ? 1.4 : 0;
    var pp = proyeksi(new THREE.Vector3(r.x, r.gy + r.y + 3.2, r.z)), jr = jarak(r.x, r.z, P.x, P.z);
    if (!pp || jr > 70) r.bar.style.display = 'none'; else { r.bar.style.display = 'block'; r.bar.style.transform = 'translate(' + pp.x + 'px,' + pp.y + 'px) translate(-50%,-100%)'; r.bar.querySelector('.isi div').style.width = Math.max(0, r.hp) + '%'; }
  }
  // ----- musuh bayangan (di pemain tamu) -----
  function buatHantuJauh(d) {
    if (!d || !d.tp || mabar.hantu[d.id]) return;
    var t = jenis(d.tp, !!d.tp.bos); t.elit = !!d.tp.elit; if (d.tp.ss != null) { t.ss = d.tp.ss % 4; t.rank = 'SS'; t.badan = 7.5; } if (d.tp.model != null) t.model = d.tp.model % BOS_BARU.length; if (d.tp.mini != null) t.mini = d.tp.mini % 20; if (d.tp.kombo) t.kombo = d.tp.kombo; t.rank = d.tp.rank; var si = SAMAR[d.tp.sm]; if (si && d.tp.samar === si.samar) { t.samar = si.samar; t.sm = d.tp.sm; t.lapis = si.lapis; t.badan = BADAN_SAMAR[si.samar]; t.ukuran = 3.5; } var m = buatMonster(t, !!t.bos); if (t.elit) mahkota(m);
    m.akar.position.set(d.x, 0, d.z); scene.add(m.akar);
    var e = { id: d.id, t: t, m: m, x: d.x, z: d.z, y: 0, vy: 0, hp: 1, hpMax: 1, keadaan: 'patroli', mati: 0, hadap: 0, lompatT: Math.random() * 6, bar: dom('div', 'bar-musuh'), gy: 0, hantu: true, tx: d.x, tz: d.z, th: 0, fl: 0, lair: !!d.lair, sarang: null, terakhir: waktu, aba: 0 };
    e.bar.innerHTML = '<span class="nama"></span><div class="isi"><div></div></div>'; e.bar.firstChild.textContent = t.nama + (t.bos ? ' ★' : ''); e.bar.style.display = 'none'; $('lapisan').appendChild(e.bar);
    musuh.push(e); mabar.hantu[d.id] = e;
  }
  function hantuUpdate(e, dt) {
    if (waktu - e.terakhir > 4) { scene.remove(e.m.akar); e.bar.remove(); var ix = musuh.indexOf(e); if (ix >= 0) musuh.splice(ix, 1); delete mabar.hantu[e.id]; return; }
    var k = Math.min(1, dt * 10), ox = e.x, oz = e.z; e.x += (e.tx - e.x) * k; e.z += (e.tz - e.z) * k;
    var gerak = Math.hypot(e.x - ox, e.z - oz) / Math.max(dt, 0.001) > 0.6, sel = ((e.th - e.hadap + Math.PI * 3) % (Math.PI * 2)) - Math.PI; e.hadap += sel * Math.min(1, dt * 10);
    e.lompatT += dt * (gerak ? 9 : 3); e.m.akar.position.y = 0; animMusuh(e, gerak, dt); e.gy = tinggiDi(e.x, e.z); if (bisaTerbang(e.t)) aturTerbang(e, jarak(e.x, e.z, P.x, P.z) > 13, dt); e.m.akar.position.set(e.x, e.m.akar.position.y + e.gy, e.z); e.m.akar.rotation.y = e.hadap + Math.PI; terapkanKilat(e.m, dt);
    if ((e.fl & 1) && ((waktu * 4) | 0) % 2) kilat(e.m, 0x60a5fa); if ((e.fl & 2) && ((waktu * 4) | 0) % 2) kilat(e.m, 0xff4d4d); e.m.akar.visible = !(e.fl & 4);
  }
  function hantuKena(e, dmg, dorong, kr) {
    kilat(e.m, 0xffffff); if (S.hisap > 0 && !P.mati) P.hp = Math.min(P.hpMax, P.hp + Math.max(1, Math.round(dmg * S.hisap / 100)));
    angkaDamage(e.x, e.m.tinggi + 0.6, e.z, '' + dmg + (kr ? '!' : ''), kr ? 'kritis' : ''); sfx('kena'); bunyiMonster(e, 'sakit'); partikel(e.x, 1.2, e.z, 4, warnaHex(e.t.warna));
    kirimKe(mabar.hostId, { t: 'hit', id: e.id, d: dmg, r: dorong, x: r1(P.x), z: r1(P.z) });
  }
  function lukaiJauh(e, dmg, dorong, ax, az) {
    if (e.mati || e.hantu) return; e.rekoil = e.t.bos ? 0.14 : 0.24; if (e.perisai > 0) dmg = Math.max(1, Math.round(dmg * 0.25));
    e.hp -= dmg; kilat(e.m, 0xffffff); var dx = e.x - ax, dz = e.z - az, d = Math.hypot(dx, dz) || 1, ks = e.t.samar ? 0 : e.t.bos ? 0.25 : 1; e.kx = dx / d * dorong * ks; e.kz = dz / d * dorong * ks; if (e.keadaan !== 'mati' && e.keadaan !== 'bidik' && e.keadaan !== 'terjang') e.keadaan = 'kejar';
    angkaDamage(e.x, e.m.tinggi + 0.6, e.z, '' + dmg, ''); partikel(e.x, 1.2, e.z, 4, warnaHex(e.t.warna)); if (e.hp <= 0) matiMusuh(e);
  }
  function hadiahHantu(e) {
    sfx('mati'); partikel(e.x, 1, e.z, e.t.bos ? 30 : 14, e.t.bos ? 0xffd166 : warnaHex(e.t.warna)); skor += e.t.bos ? 50 : e.t.elit ? 15 : 10;
    var n = e.t.bos ? 8 : (e.t.elit ? 5 : 2); for (var i = 0; i < n; i++) jatuhOrb(e.x + rnd(-1, 1), e.z + rnd(-1, 1), 'xp', e.t.bos ? 30 : (10 + e.t.hp * 0.2) * (e.t.elit ? 1 : 0.5));
    jatuhanMusuh(e); if (e.lair) angkaDamage(e.x, 4.6, e.z, '🏆 Goa ' + e.t.nama + ' ditaklukkan!', 'kritis'); perbaruiHud();
  }
  // ----- pesan -----
  function tambahPemain(id, nama) { if (!mabar || id === mabar.id) return; if (!mabar.pemain[id]) mabar.pemain[id] = { id: id, nama: String(nama || 'Pemain').slice(0, 16), x: 0, z: 0, tx: 0, tz: 0, ty: 0, th: 0, m: null, bar: null, jalan: false }; }
  // ----- ruangan tersimpan: peta dan progres semua pemain disimpan di HP pembuat kode -----
  var K_RUANG = 'niko-rpg-ruang', MAKS_RUANG = 8;
  function daftarRuang() { try { var v = JSON.parse(localStorage.getItem(K_RUANG) || '[]'); return Array.isArray(v) ? v.filter(function (r) { return r && /^[A-Z0-9]{4,8}$/.test(r.kode) && r.pemain; }) : []; } catch (e) { return []; } }
  function muatRuang(kode) { return daftarRuang().filter(function (r) { return r.kode === kode; })[0] || null; }
  function tulisRuang(rek) { rek.waktu = Date.now(); try { localStorage.setItem(K_RUANG, JSON.stringify([rek].concat(daftarRuang().filter(function (r) { return r.kode !== rek.kode; })).slice(0, MAKS_RUANG))); } catch (e) { } }
  // progres disimpan menurut nama pemain; nama kembar dalam satu ruangan diberi nomor
  function kunciPemain(id) {
    var nm = function (i) { return i === mabar.id ? mabar.nama : (mabar.pemain[i] || {}).nama; }, n = 1;
    Object.keys(mabar.pemain).concat(mabar.id).forEach(function (i) { if (+i < +id && nm(+i) === nm(id)) n++; });
    return '@' + nm(id) + (n > 1 ? '#' + n : '');
  }
  function dataMabar() { return { kar: karAktif, lv: P.lv, xp: Math.round(P.xp), xpNext: P.xpNext, hpD: P.hpD, dmgD: P.dmgD, koin: P.koin, tas: P.tas, pakai: P.pakai, jurus: P.jurusBeli, alok: P.alok }; }
  function catatPemain(id, d) {
    if (!mabar.rek || !d || !(d.lv > 0) || JSON.stringify(d).length > 4000) return;
    var kp = kunciPemain(id); mabar.rek.pemain[kp] = d; if (mabar.host) siar({ t: 'rek', k: kp, d: d });
  }
  function simpanMabar() {
    if (!mabar || !mabar.jalan || !P) return;
    if (!mabar.host) { kirimKe(mabar.hostId, { t: 'simpan', d: dataMabar() }); if (mabar.rek) { mabar.rek.pemain[kunciPemain(mabar.id)] = dataMabar(); tulisRuang(mabar.rek); } return; }
    if (mabar.rek) { catatPemain(mabar.id, dataMabar()); tulisRuang(mabar.rek); }
  }
  // ----- satu kelas hanya untuk satu orang (tuan rumah yang memutuskan) -----
  function kodeKar(k) { return String(k).split('-')[1]; }
  function pemakaiKelas(kode, kecuali) { for (var i in mabar.kar) if (+i !== kecuali && kodeKar(mabar.kar[i]) === kode) return +i; return 0; }
  function terapkanKar(k) { if (!KARAKTER[k]) return; pilihKar = karAktif = k; pilihSenjata = senjataAktif = senjataDasar = KARAKTER[k].w.senjata; if (!mabar.jalan) reset(); }
  function aturKar(id, mau) {
    var baru = !mabar.kar[id], sv = baru && mabar.rek ? mabar.rek.pemain[kunciPemain(id)] : null, jk = String(mau).split('-')[0] === 'cewek' ? 'cewek' : 'cowok';
    var calon = [sv && sv.kar, mau, mabar.kar[id]].concat(WARNA_KAR.map(function (w) { return jk + '-' + w.kode; }));
    for (var i = 0; i < calon.length; i++) if (calon[i] && KARAKTER[calon[i]] && !pemakaiKelas(kodeKar(calon[i]), id)) { mabar.kar[id] = calon[i]; break; }
    if (id === mabar.id) terapkanKar(mabar.kar[id]);
    siar({ t: 'kar', m: mabar.kar }); panelMabar();
    return baru;
  }
  function mintaKar(k) { if (mabar.host) aturKar(mabar.id, k); else kirimKe(mabar.hostId, { t: 'pilih', k: k }); }
  function kirimMulai(id) { kirimKe(id, { t: 'mulai', seed: mabar.seed, peta: petaAktif, k: mabar.kar[id], sv: mabar.rek ? mabar.rek.pemain[kunciPemain(id)] || null : null }); }
  function mabarPesan(d) {
    var dariHost = d.dari === mabar.hostId, r, e;
    switch (d.t) {
      case 'penuh': mabarTutup('Ruangan penuh (maksimal 4 pemain).'); return;
      case 'hai': mabar.id = d.id; mabar.hostId = d.host; mabar.host = d.id === d.host; (d.daftar || []).forEach(function (q) { tambahPemain(q.id, q.nama); });
        if (mabar.host) { mabar.rek = muatRuang(mabar.kode); if (mabar.rek && PETA[mabar.rek.peta]) petaAktif = mabar.rek.peta; aturKar(mabar.id, karAktif); } else mintaKar(karAktif);
        panelMabar(); if (mabar.host && mabar.otomatis) { mabar.otomatis = false; mabarMulaiTuan(); } return;
      case 'masuk': tambahPemain(d.id, d.nama); mabar.hostId = d.host; panelMabar(); return;
      case 'keluar':
        if (d.id === mabar.hostId && !mabar.host) { mabarTutup('Tuan rumah keluar, ruangan ditutup.'); return; }
        r = mabar.pemain[d.id]; if (r) { avatarLepas(r); delete mabar.pemain[d.id]; } if (mabar.host) { delete mabar.kar[d.id]; siar({ t: 'kar', m: mabar.kar }); } panelMabar(); return;
      case 'mulai': if (dariHost && !mabar.host) { terapkanKar(d.k); mabar.rek = muatRuang(mabar.kode) || { kode: mabar.kode, pemain: {} }; mabar.rek.seed = d.seed | 0; mabar.rek.peta = PETA[d.peta] ? d.peta : DASAR_PETA; mabar.rek.tamu = true; if (d.sv && d.sv.lv > 0) mabar.rek.pemain[kunciPemain(mabar.id)] = d.sv; tulisRuang(mabar.rek); mulaiMabar(d.seed, d.peta, d.sv); } return;
      case 'rek': if (dariHost && !mabar.host && mabar.rek && typeof d.k === 'string' && d.k.length < 40 && d.d && d.d.lv > 0 && JSON.stringify(d.d).length <= 4000) mabar.rek.pemain[d.k] = d.d; return;
      case 'kar': if (dariHost && !mabar.host && d.m) { mabar.kar = d.m; if (!mabar.jalan && mabar.kar[mabar.id]) terapkanKar(mabar.kar[mabar.id]); panelMabar(); } return;
      case 'pilih': if (mabar.host && mabar.pemain[d.dari]) { if (aturKar(d.dari, d.k) && mabar.jalan) kirimMulai(d.dari); } return;
      case 'simpan': if (tuan() && mabar.jalan && mabar.pemain[d.dari]) catatPemain(d.dari, d.d); return;
      case 'pos':
        r = mabar.pemain[d.dari]; if (!r || !mabar.jalan) return;
        if (!r.m) { avatarBuat(r, d.s, d.k); r.x = r.tx = +d.x || 0; r.z = r.tz = +d.z || 0; if (tuan()) { mabar.pusatPaksa = r; for (var i = 0; i < JUMLAH; i++) munculMusuh(false); mabar.pusatPaksa = null; } }
        r.tx = +d.x || 0; r.tz = +d.z || 0; r.ty = +d.y || 0; r.th = +d.h || 0; r.hp = +d.hp || 0; r.mati = d.m ? 1 : 0; r.jalan = true; return;
      case 'aks': r = mabar.pemain[d.dari]; if (r) r.ayun = 0.35; return;
      case 'chat': r = mabar.pemain[d.dari]; if (r && typeof d.s === 'string') { var cs = d.s.replace(/[\u0000-\u001f<>]/g, '').slice(0, 80); if (cs) { tambahChat(r.nama, cs, false); if (r.m) angkaDamage(r.x, 4.4, r.z, cs.slice(0, 24), 'kritis'); } } return;
      case 'emo': r = mabar.pemain[d.dari]; if (r && r.m && EMOTE.indexOf(d.e) >= 0) angkaDamage(r.x, 3.8, r.z, d.e, 'kritis'); return;
      // --- khusus tuan rumah ---
      case 'hit': if (tuan()) { e = musuh.filter(function (q) { return q.id === d.id; })[0]; if (e && d.d > 0 && d.d < 20000) lukaiJauh(e, +d.d, Math.min(20, +d.r || 0), +d.x, +d.z); } return;
      case 'st': if (tuan()) { e = musuh.filter(function (q) { return q.id === d.id; })[0]; if (e && !e.mati) { if (d.k === 'pingsan') e.pingsan = Math.min(3, +d.v || 0); else if (d.k === 'bakar') bakar(e, Math.min(5, +d.v || 0)); } } return;
      case 'minta': if (tuan()) { e = musuh.filter(function (q) { return q.id === d.id; })[0]; if (e && !e.mati) siarLahir(e, d.dari); } return;
      // --- khusus tamu (hanya dipercaya dari tuan rumah) ---
      case 'lahir': if (tamu() && dariHost) buatHantuJauh(d); return;
      case 'sn': if (tamu() && dariHost) mabarTerapSn(d); return;
      case 'mati': if (tamu() && dariHost) { e = mabar.hantu[d.id]; if (e && !e.mati) { if (jarak(e.x, e.z, P.x, P.z) < 80) { hadiahHantu(e); catatBuku(e.t.nama); } e.mati = 0.001; e.keadaan = 'mati'; delete mabar.hantu[d.id]; } } return;
      case 'info': if (tamu() && dariHost) angkaDamage(+d.x, +d.y, +d.z, String(d.teks).slice(0, 40), 'kritis'); return;
      case 'zona': if (tamu() && dariHost) { zonaBahaya(+d.x, +d.z, Math.min(14, +d.r || 3), Math.min(3, +d.d || 1), 0, +d.w || 0xff7a2a, !!d.l); zona[zona.length - 1].visual = true; } return;
      case 'napas': if (tamu() && dariHost) gambarNapas({ x: +d.x || 0, y: +d.y || 0, z: +d.z || 0, bx: +d.bx || 0, bz: +d.bz || 0, ux: +d.ux || 0, uz: +d.uz || 0, es: d.es ? 1 : 0 }); return;
      case 'duri': if (tamu() && dariHost) gambarDuri(+d.x || 0, +d.z || 0, Math.min(6, +d.r || 3)); return;
      case 'pel': if (tamu() && dariHost) { var mm = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), new THREE.MeshBasicMaterial({ color: +d.w || 0xffffff })); mm.position.set(+d.x, +d.h, +d.z); scene.add(mm); peluru.push({ mesh: mm, vx: +d.vx, vz: +d.vz, umur: 3, dmg: 0, h: +d.h, visual: true }); } return;
      case 'misi': if (tamu() && dariHost) mabar.misiTeks = String(d.teks).slice(0, 90); return;
      case 'luka': if (dariHost && status === 'MAIN' && !P.mati) terluka(Math.min(300, +d.d || 0)); return;
      case 'lbt': if (dariHost) P.lambat = 3; return;
      case 'ssPose': if (dariHost && mabar.hantu[d.id]) mabar.hantu[d.id].pose = { n: String(d.n), t: 0, lama: +d.l || 2 }; return;
      case 'efk': if (dariHost) efekP(d.k, +d.d || 10); return;
      case 'trk': if (dariHost && status === 'MAIN') { P.x += Math.max(-3, Math.min(3, +d.dx || 0)); P.z += Math.max(-3, Math.min(3, +d.dz || 0)); dorongKeluar(P, 0.6); } return;
    }
  }
  function mabarTerapSn(d) {
    (d.e || []).forEach(function (a) {
      var e = mabar.hantu[a[0]];
      if (!e) { if (!mabar.minta[a[0]] || waktu - mabar.minta[a[0]] > 2) { mabar.minta[a[0]] = waktu; kirimKe(mabar.hostId, { t: 'minta', id: a[0] }); } return; }
      if (e.mati) return; e.tx = a[1]; e.tz = a[2]; e.th = a[3]; e.keadaan = KEAD[a[4]] || 'patroli'; e.aksi = JURUS_ANIM[a[7]] || GAYA[a[7]] ? a[7] : ''; e.hp = a[5]; e.fl = a[6]; e.terakhir = waktu;
    });
  }
  function mabarSnapshot() {
    var ps = semuaPemain(), l = [];
    musuh.forEach(function (e) {
      if (e.mati || e.hantu || l.length >= 60) return; var dekat = false, i;
      for (i = 0; i < ps.length; i++) if (jarak(e.x, e.z, ps[i].x, ps[i].z) < 90) { dekat = true; break; }
      if (dekat) l.push([e.id, r1(e.x), r1(e.z), r2(e.hadap), KEAD.indexOf(e.keadaan), Math.max(0, Math.round(e.hp / e.hpMax * 1000) / 1000), (e.perisai > 0 ? 1 : 0) | (e.amuk > 0 ? 2 : 0) | (e.m.akar.visible ? 0 : 4), e.keadaan === 'bidik' && (JURUS_ANIM[e.aksi] || GAYA[e.aksi]) ? e.aksi : 0]);
    });
    siar({ t: 'sn', e: l });
  }
  function mabarTik(dt) {
    if (!mabar || modeAktif !== 'mabar' || !mabar.jalan) return;
    var k, info = $('mabar-info');
    mabar.tKirim += dt; if (mabar.tKirim >= 0.08) { mabar.tKirim = 0; siar({ t: 'pos', x: r1(P.x), z: r1(P.z), y: r2(P.y), h: r2(P.hadap), s: senjataAktif, k: karAktif, hp: Math.round(Math.max(0, P.hp) / P.hpMax * 100), m: P.mati ? 1 : 0 }); }
    if (P.ayun > (mabar.ayunLama || 0) + 0.05) siar({ t: 'aks' }); mabar.ayunLama = P.ayun;
    for (k in mabar.pemain) avatarUpdate(mabar.pemain[k], dt);
    if (mabar.host) {
      mabar.tSn += dt; if (mabar.tSn >= 0.1) { mabar.tSn = 0; mabarSnapshot(); }
      mabar.tMisi += dt; if (mabar.tMisi >= 1) { mabar.tMisi = 0; siar({ t: 'misi', teks: teksMisi() }); }
      perbaruiLogika(dt);
    }
    mabar.tSimpan += dt; if (mabar.tSimpan >= 5) { mabar.tSimpan = 0; simpanMabar(); }
    if (info) info.textContent = '🌐 Ruang ' + mabar.kode + ' • ' + (1 + Object.keys(mabar.pemain).length) + ' pemain' + (mabar.host ? ' • kamu tuan rumah' : '');
  }
  function mabarBangkit() {
    setTimeout(function () {
      if (!mabar || modeAktif !== 'mabar') return; P.mati = 0; P.hp = P.hpMax; P.en = P.enMax; P.sta = 100; P.x = 0; P.z = 33; P.y = 0; P.vy = 0; P.gy = 0; P.m.akar.rotation.x = 0; P.kebal = 3;
      sfx('naik'); angkaDamage(P.x, 3, P.z, 'Bangkit di ' + namaKota, 'kritis');
    }, 3000);
  }
  function mabarBersih() { if (!mabar) return; for (var k in mabar.pemain) avatarLepas(mabar.pemain[k]); for (k in (mabar.logika || {})) hapusLogika(k); var i = $('mabar-info'); if (i) i.remove(); i = $('mabar-emo'); if (i) i.remove(); i = $('mabar-chat'); if (i) i.remove(); }
  function mabarTutup(pesan) {
    var m = mabar; if (!m) return; if (modeAktif === 'mabar') simpanMabar(); pilihKar = m.karAwal; mabarBersih(); mabar = null; try { m.ws.onclose = null; m.ws.close(); } catch (e) { }
    var aktif = modeAktif === 'mabar'; modeAktif = 'baru';
    karAktif = pilihKar; pilihSenjata = senjataAktif = senjataDasar = KARAKTER[pilihKar].w.senjata; if (!aktif) reset();
    if (aktif) { status = 'JUDUL'; tampil('layar-judul', true); tampil('layar-akhir', false); tampil('layar-jeda', false); rng = Math.random; dunSeed = (Math.random() * 1e9) | 0; reset(); bangunDunia(); }
    panelMabar(pesan || '');
  }
  function mulaiMabar(seed, peta, sv) {
    if (!mabar) return;
    modeAktif = 'mabar'; multMusuh = 1; multBos = 1; rng = Math.random; petaAktif = PETA[peta] ? peta : DASAR_PETA; senjataAktif = pilihSenjata; senjataDasar = senjataAktif; kunciSenjataKarakter(); dunSeed = seed | 0;
    mabar.jalan = true; mabar.logika = {}; mabar.hantu = {}; mabar.tKirim = mabar.tSn = mabar.tMisi = mabar.tLog = mabar.tSimpan = 0; mabar.minta = {}; mabar.misiTeks = '';
    for (var k in mabar.pemain) { avatarLepas(mabar.pemain[k]); mabar.pemain[k].jalan = false; }
    reset(); bangunDunia(); misiMulai = true;
    if (sv && sv.lv > 0) pasangProgres(sv);
    var hud = dom('div', 'mabar-info'); hud.id = 'mabar-info'; hud.style.cssText = 'position:absolute;top:6px;left:50%;transform:translateX(-50%);font-size:12px;color:#fff;background:rgba(0,0,0,.45);padding:2px 10px;border-radius:10px;pointer-events:none;z-index:5'; $('lapisan').appendChild(hud);
    var em = dom('div', 'mabar-info'); em.id = 'mabar-emo'; em.style.cssText = 'position:absolute;top:34px;left:50%;transform:translateX(-50%);display:flex;gap:6px;z-index:6;pointer-events:auto'; $('lapisan').appendChild(em);
    EMOTE.forEach(function (x) { var b = dom('button', ''); b.textContent = x; b.style.cssText = 'font-size:18px;border:0;border-radius:10px;background:rgba(0,0,0,.45);padding:2px 7px'; b.addEventListener('click', function (ev) { ev.stopPropagation(); sfx('klik'); siar({ t: 'emo', e: x }); angkaDamage(P.x, 3.8, P.z, x, 'kritis'); }); em.appendChild(b); });
    var tglChat = buatChat(), bc = dom('button', ''); bc.id = 'mabar-btn-chat'; bc.textContent = '💬'; bc.style.cssText = 'font-size:18px;border:0;border-radius:10px;background:rgba(0,0,0,.45);padding:2px 7px'; bc.addEventListener('click', function (ev) { ev.stopPropagation(); sfx('klik'); tglChat(); }); em.appendChild(bc);
    status = 'MAIN'; tampil('layar-judul', false); tampil('layar-jeda', false); tampil('layar-akhir', false); tampil('dialog', false); var pm = $('layar-mabar'); if (pm) pm.style.display = 'none'; sfx('klik'); terakhir = performance.now();
  }
  function mabarMulaiTuan() {
    if (!tuan_lobi()) return;
    var rek = mabar.rek || { kode: mabar.kode, seed: (Math.random() * 1e9) | 0, peta: petaAktif, pemain: {} };
    mabar.rek = rek; mabar.seed = rek.seed; petaAktif = PETA[rek.peta] ? rek.peta : petaAktif; rek.peta = petaAktif; rek.tamu = false;
    for (var k in mabar.pemain) if (mabar.kar[k]) kirimMulai(+k);
    mulaiMabar(mabar.seed, petaAktif, rek.pemain[kunciPemain(mabar.id)]); tulisRuang(rek);
  }
  function tuan_lobi() { return !!mabar && mabar.host && !mabar.jalan; }
  // ----- panel lobi -----
  function panelMabar(pesan) {
    var p = $('layar-mabar');
    if (!p) {
      p = dom('div', 'pnl'); p.id = 'layar-mabar'; p.style.cssText = 'position:absolute;inset:0;background:rgba(10,14,28,.97);display:flex;flex-direction:column;align-items:center;justify-content:center;justify-content:safe center;gap:8px;z-index:60;color:#fff;font-size:14px;text-align:center;padding:12px;overflow-y:auto';
      $('layar-judul').parentNode.appendChild(p);
    }
    if (pesan === undefined && p.style.display === 'none') return;
    p.style.display = 'flex'; p.innerHTML = '';
    function el(tag, teks, css) { var x = document.createElement(tag); if (teks) x.textContent = teks; if (css) x.style.cssText = css; p.appendChild(x); return x; }
    function tb(teks, fn, css) { var b = el('button', teks, 'padding:9px 16px;border-radius:12px;border:0;font-size:15px;font-weight:bold;color:#fff;background:#2563eb;' + (css || '')); b.addEventListener('click', function () { sfx('klik'); fn(); }); return b; }
    el('div', '🌐 Mabar (main bareng)', 'font-size:20px;font-weight:bold');
    if (pesan) el('div', pesan, 'color:#fbbf24');
    if (!mabar) {
      var nama = el('input', '', 'padding:8px;border-radius:8px;border:0;text-align:center;width:200px'); nama.placeholder = 'Namamu'; nama.maxLength = 16; try { nama.value = localStorage.getItem('niko-rpg-nama') || ''; } catch (e) { }
      var kode = el('input', '', 'padding:8px;border-radius:8px;border:0;text-align:center;width:200px;text-transform:uppercase'); kode.placeholder = 'Kode ruangan (untuk gabung)'; kode.maxLength = 8;
      function masuk(k, auto) { var n = (nama.value || '').trim() || 'Pemain'; try { localStorage.setItem('niko-rpg-nama', n); } catch (e) { } mabarSambung(k, n, auto); panelMabar(); }
      var baris = el('div', '', 'display:flex;gap:8px;flex-wrap:wrap;justify-content:center');
      function kodeBaru() { var abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', k = ''; for (var i = 0; i < 5; i++) k += abc[Math.floor(Math.random() * abc.length)]; return k; }
      var b0 = tb('⚡ Main langsung', function () { masuk(kodeBaru(), true); }, 'background:#16a34a'); baris.appendChild(b0);
      var b1 = tb('➕ Buat ruangan', function () { masuk(kodeBaru()); }); baris.appendChild(b1);
      var b2 = tb('🔑 Gabung', function () { var k = (kode.value || '').trim().toUpperCase(); if (!/^[A-Z0-9]{4,8}$/.test(k)) { panelMabar('Isi kode ruangan 4 sampai 8 huruf atau angka.'); return; } masuk(k); }); baris.appendChild(b2);
      var his = daftarRuang();
      if (his.length) {
        el('div', '🗺️ Histori map (tersimpan di HP ini, masuk lagi tanpa kode)', 'font-size:13px;font-weight:bold;color:#ffd166;margin-top:6px');
        his.slice(0, MAKS_RUANG).forEach(function (r) {
          var bt = r.waktu ? new Date(r.waktu) : null, tgl = bt ? bt.getDate() + '/' + (bt.getMonth() + 1) + ' ' + ('0' + bt.getHours()).slice(-2) + ':' + ('0' + bt.getMinutes()).slice(-2) : '';
          var ps = Object.keys(r.pemain), lvMax = 0; ps.forEach(function (q) { lvMax = Math.max(lvMax, (r.pemain[q] || {}).lv || 0); });
          tb('▶ ' + (PETA[r.peta] ? PETA[r.peta].nama : 'Map') + ' • ' + r.kode + '\n' + ps.length + ' pemain • Lv ' + lvMax + (tgl ? ' • ' + tgl : '') + (r.tamu ? ' • ikut' : ' • milikmu'), function () { masuk(r.kode, true); }, 'background:#b45309;font-size:12px;white-space:pre-line;min-width:230px');
        });
      }
      el('div', 'Butuh internet. Map dan progresmu tersimpan di HP semua pemain; kalau tuan rumah pergi, siapa pun yang masuk lagi bisa melanjutkan map yang sama. Satu ruangan maksimal 4 pemain. Skor mabar tidak masuk papan skor.', 'font-size:12px;color:#94a3b8;max-width:280px');
    } else {
      el('div', 'Kode ruangan: ' + mabar.kode, 'font-size:22px;font-weight:bold;letter-spacing:3px;color:#ffd166');
      el('div', 'Bagikan kode ini ke temanmu.', 'font-size:12px;color:#94a3b8');
      tb('📤 Bagikan kode', function () { var tk = 'Ayo mabar di NIKO RPG! Buka game, pilih 🌐 MABAR > Gabung, kode ruangan: ' + mabar.kode; if (navigator.share) { navigator.share({ text: tk }).catch(function () { }); } else if (navigator.clipboard) { navigator.clipboard.writeText(tk).then(function () { panelMabar('Teks undangan disalin.'); }, function () { }); } }, 'background:#7c3aed');
      var kelas = function (i) { var K = KARAKTER[mabar.kar[i]]; return K ? ' — ' + K.ikon + ' ' + K.nama : ''; };
      var l = ['👤 ' + mabar.nama + ' (kamu)' + (mabar.host ? ' ★ tuan rumah' : '') + kelas(mabar.id)]; for (var k in mabar.pemain) l.push('👤 ' + mabar.pemain[k].nama + kelas(k) + (+k === mabar.hostId ? ' ★ tuan rumah' : ''));
      el('div', l.join('\n'), 'white-space:pre-line;background:rgba(255,255,255,.08);padding:8px 14px;border-radius:10px;min-width:200px');
      if (mabar.id && !mabar.jalan && mabar.kar[mabar.id]) {
        el('div', 'Pilih kelas (satu kelas untuk satu orang):', 'font-size:12px;color:#94a3b8');
        var grid = el('div', '', 'display:flex;flex-wrap:wrap;gap:6px;justify-content:center;max-width:480px'), jk = mabar.kar[mabar.id].split('-')[0];
        WARNA_KAR.forEach(function (w) {
          var dipakai = pemakaiKelas(w.kode, mabar.id), punyaku = kodeKar(mabar.kar[mabar.id]) === w.kode;
          var b = tb(w.ikon + ' ' + w.nama + (dipakai ? ' 🔒' : ''), function () { mintaKar(jk + '-' + w.kode); }, 'font-size:12px;padding:6px 10px;background:' + (punyaku ? '#16a34a' : '#334155') + (dipakai ? ';opacity:.4' : ''));
          b.disabled = !!dipakai; grid.appendChild(b);
        });
        tb('👦/👧 Ganti tubuh', function () { mintaKar((jk === 'cowok' ? 'cewek' : 'cowok') + '-' + kodeKar(mabar.kar[mabar.id])); }, 'font-size:12px;padding:6px 10px;background:#475569');
      }
      if (!mabar.id) {   // bar tunggu: berjalan sampai server menjawab, gagal otomatis setelah MABAR_TUNGGU detik
        var teksT = el('div'), luar = el('div', '', 'width:240px;height:12px;border-radius:8px;background:#1e293b;overflow:hidden'), isiT = document.createElement('div');
        isiT.style.cssText = 'height:100%;width:0;background:#22c55e'; luar.appendChild(isiT);
        var mT = mabar, gerak = function () {
          if (mabar !== mT || mT.id || !luar.isConnected) return;
          var dtk = (Date.now() - mT.mulaiSambung) / 1000;
          if (dtk >= MABAR_TUNGGU) { mabarTutup('Server tidak menjawab. Cek internetmu lalu coba lagi.'); return; }
          isiT.style.width = (dtk / MABAR_TUNGGU * 100) + '%';
          teksT.textContent = 'Menghubungkan... ' + Math.floor(dtk) + ' dtk (maksimal ' + MABAR_TUNGGU + ' dtk)';
          setTimeout(gerak, 250);
        };
        gerak();
      }
      else if (mabar.host && !mabar.jalan) tb('▶ MULAI (peta ' + PETA[petaAktif].nama + ')', mabarMulaiTuan, 'background:#16a34a');
      else if (!mabar.jalan) el('div', 'Menunggu tuan rumah memulai...', 'color:#94a3b8');
    }
    tb('✖ ' + (mabar ? 'Keluar ruangan' : 'Tutup'), function () { if (mabar) mabarTutup(''); else p.style.display = 'none'; }, 'background:#475569');
  }
  var MABAR_TUNGGU = 20;
  function mabarSambung(kode, nama, otomatis) {
    var ws; try { ws = new WebSocket(SERVER_WS + '/api/ruang/' + kode + '?nama=' + encodeURIComponent(nama)); } catch (e) { panelMabar('Tidak bisa terhubung ke server.'); return; }
    mabar = { ws: ws, kode: kode, nama: nama, id: 0, hostId: 0, host: false, pemain: {}, jalan: false, tKirim: 0, tSn: 0, tMisi: 0, tLog: 0, misiTeks: '', minta: {}, hantu: {}, logika: {}, kar: {}, rek: null, seed: 0, tSimpan: 0, karAwal: pilihKar, otomatis: !!otomatis, mulaiSambung: Date.now() };
    var m = mabar, buka = false;
    ws.onopen = function () { buka = true; };
    ws.onmessage = function (ev) { if (mabar !== m) return; var d; try { d = JSON.parse(ev.data); } catch (e) { return; } if (d && typeof d.t === 'string') mabarPesan(d); };
    ws.onclose = function () { if (mabar === m) mabarTutup(buka ? 'Koneksi mabar terputus.' : 'Tidak bisa terhubung. Cek internetmu.'); };
    ws.onerror = function () { };
  }
  $('btn-mulai').addEventListener('click', function () { mulai('baru'); }); $('btn-ulang').addEventListener('click', function () { mulai(modeAktif); });
  // layar judul: pilih senjata & peta, lanjutkan, tantangan harian
  (function () {
    var st = document.createElement('style');
    st.textContent = '#layar-judul{gap:7px;overflow-y:auto;justify-content:safe center;padding:14px 12px;background:rgba(5,8,16,.94);touch-action:pan-y}#layar-judul>*{flex-shrink:0}#layar-judul .pilih{display:flex;flex-wrap:nowrap;overflow-x:auto;gap:6px;align-items:center;width:100%;max-width:520px;font-size:12px;color:#cbd5e1;white-space:nowrap;scrollbar-width:none;touch-action:pan-x pan-y}.pilih::-webkit-scrollbar{display:none}.pilih .label{flex:0 0 62px;text-align:right}#layar-judul .chip{flex:0 0 auto;touch-action:pan-x pan-y}#layar-judul .baris{display:grid;grid-template-columns:1fr 1fr;width:100%;max-width:360px}.chip{padding:6px 10px;border-radius:999px;border:2px solid rgba(255,255,255,.35);background:rgba(255,255,255,.1);color:#fff;font-size:13px;cursor:pointer}.chip.on{border-color:#ffd166;background:rgba(255,209,102,.25)}.baris{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}#layar-judul .btn{padding:10px 18px;font-size:15px}.btn2{background:linear-gradient(#f59e0b,#b45309)!important}.btn3{background:linear-gradient(#10b981,#047857)!important}.kecil{font-size:11px;color:#9fb0d0}';
    document.head.appendChild(st);
    var j = $('layar-judul'), tombol = $('btn-mulai'), bs = dom('div', 'pilih'), bp = dom('div', 'pilih'), br = dom('div', 'baris'), hari = infoHarian(), kecil = dom('div', 'kecil');
    function chips(baris, label, daftar, ambil, pasang) {
      var lb = dom('span', 'label'); lb.textContent = label; baris.appendChild(lb);
      Object.keys(daftar).forEach(function (k) {
        var c = dom('button', 'chip' + (ambil() === k ? ' on' : '')); c.textContent = daftar[k].ikon + ' ' + daftar[k].nama + (daftar[k].peran ? ' • ' + daftar[k].peran : '');
        c.addEventListener('click', function () { sfx('klik'); pasang(k); Array.prototype.forEach.call(baris.querySelectorAll('.chip'), function (x) { x.classList.remove('on'); }); c.classList.add('on'); });
        baris.appendChild(c);
      });
    }
    var bk = dom('div', 'pilih'), pilihJK = pilihKar.split('-')[0], pilihKode = pilihKar.split('-')[1], KELAS_MENU = {};
    WARNA_KAR.forEach(function (w) { KELAS_MENU[w.kode] = { ikon: w.ikon, nama: w.nama, peran: w.peran }; });
    function setKar() { pilihKar = karAktif = pilihJK + '-' + pilihKode; var w = KARAKTER[pilihKar].w; pilihSenjata = senjataAktif = senjataDasar = w.senjata; reset(); }
    chips(bk, 'Kelas:', KELAS_MENU, function () { return pilihKode; }, function (k) { pilihKode = k; setKar(); });
    chips(bs, 'Tubuh:', { cowok: { ikon: '👦', nama: 'Cowok' }, cewek: { ikon: '👧', nama: 'Cewek' } }, function () { return pilihJK; }, function (k) { pilihJK = k; setKar(); });
    pilihSenjata = senjataAktif = senjataDasar = KARAKTER[pilihKar].w.senjata;
    var bo = dom('div', 'pilih'), MODE = { online: { ikon: '📶', nama: 'Online' }, offline: { ikon: '✈', nama: 'Offline' } };
    chips(bo, 'Mode:', MODE, function () { return online ? 'online' : 'offline'; }, function (k) { online = k === 'online'; try { localStorage.setItem('niko-rpg-online', online ? '1' : '0'); } catch (e) { } });
    var bg = dom('div', 'pilih'); chips(bg, 'Grafik:', GRAFIK, function () { return grafik; }, function (k) { grafik = k; try { localStorage.setItem('niko-rpg-grafik', k); } catch (e) { } pasangGrafik(); });
    chips(bp, 'Peta:', PETA_PILIH, function () { return pilihPeta; }, function (k) { pilihPeta = k; petaAktif = k; rng = Math.random; bangunDunia(); });
    tombol.textContent = '▶ MAIN BARU'; tombol.parentNode.insertBefore(bk, tombol); tombol.parentNode.insertBefore(bs, tombol); tombol.parentNode.insertBefore(bp, tombol); if (petaKunci) { bp.textContent = 'Peta: ' + PETA[petaKunci].ikon + ' ' + PETA[petaKunci].nama + ' (sesuai judul)'; } tombol.parentNode.insertBefore(bo, tombol); tombol.parentNode.insertBefore(bg, tombol);
    j.insertBefore(br, tombol); br.appendChild(tombol);
    var sv = muatProgres();
    if (sv) { var bl = dom('button', 'btn btn3'); bl.textContent = '⏩ LANJUTKAN (Lv ' + sv.lv + ')'; bl.addEventListener('click', function () { mulai('lanjut'); }); br.insertBefore(bl, tombol); }
    var bh = dom('button', 'btn btn2'); bh.textContent = '📅 TANTANGAN HARIAN'; bh.addEventListener('click', function () { mulai('harian'); }); br.appendChild(bh); var bmb = dom('button', 'btn btn2'); bmb.textContent = '🌐 MABAR'; bmb.addEventListener('click', function () { sfx('klik'); panelMabar(''); }); br.appendChild(bmb);
    // menu awal yang rapi: tiap pilihan jadi kotak berbaris teratur, tanpa geser ke samping
    [[bk, 'k-karakter'], [bs, 'k-senjata'], [bp, 'k-peta'], [bo, 'k-mode'], [bg, 'k-grafik']].forEach(function (a) { a[0].classList.add(a[1]); });
    Array.prototype.forEach.call(j.querySelectorAll('.pilih .label'), function (l) { l.textContent = l.textContent.replace(':', ''); });
    bh.style.order = 1; bh.style.gridColumn = '1 / -1'; j.classList.add('rapi');
    var gaya = dom('style'); gaya.textContent = [
      '#layar-judul.rapi{background:rgba(7,10,20,.94);overflow-y:auto;justify-content:safe center;gap:8px;padding:12px;touch-action:pan-y}',
      '#layar-judul.rapi h1{font-size:23px;margin:0}#layar-judul.rapi>p{margin:0;font-size:12px!important;max-width:380px}',
      '#layar-judul.rapi .pilih{display:grid;gap:5px;width:100%;max-width:380px;overflow:visible;white-space:normal;padding:8px;box-sizing:border-box;border-radius:12px;background:rgba(255,255,255,.06);touch-action:pan-y}',
      '#layar-judul.rapi .pilih .label{grid-column:1/-1;width:auto;text-align:left;font-weight:700;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#ffd166}',
      '#layar-judul.rapi .chip{min-width:0;width:100%;padding:6px 2px;border-radius:9px;border-width:1.5px;font-size:11.5px;line-height:1.2;touch-action:pan-y}',
      '#layar-judul.rapi .chip.on{border-color:#ffd166;background:rgba(255,209,102,.28);font-weight:700}',
      '#layar-judul.rapi .k-karakter{grid-template-columns:repeat(3,1fr)}',
      '#layar-judul.rapi .k-senjata,#layar-judul.rapi .k-mode{grid-template-columns:repeat(2,1fr)}',
      '#layar-judul.rapi .k-peta,#layar-judul.rapi .k-grafik{grid-template-columns:repeat(3,1fr)}',
      '#layar-judul.rapi>p:nth-of-type(2){display:none}#layar-judul.rapi .baris{position:sticky;bottom:-12px;z-index:2;background:#070a14;padding:8px 0;margin-bottom:-4px}',
      '#layar-judul.rapi .baris{gap:6px;max-width:380px}#layar-judul.rapi .btn{margin:0;padding:11px 8px;font-size:14px}#layar-judul.rapi .btn3{grid-column:1/-1}',
      '@media (orientation:landscape){#layar-judul.rapi{flex-direction:row;flex-wrap:wrap;align-content:safe center;align-items:stretch}#layar-judul.rapi>h1,#layar-judul.rapi>p{width:100%;max-width:none}#layar-judul.rapi .pilih{width:calc(50% - 6px);align-content:start}#layar-judul.rapi .baris{max-width:none;width:100%;grid-template-columns:none;grid-auto-flow:column;grid-auto-columns:1fr}#layar-judul.rapi .baris .btn{grid-column:auto!important;font-size:12px}}'
    ].join(''); document.head.appendChild(gaya);
    kecil.textContent = 'Hari ini: peta ' + PETA[petaKunci || hari.peta].nama + ' (kelas pilihanmu; musuh lebih kuat, bos lebih tebal).'; j.appendChild(kecil);
  })();

  // ---------- MODE LARI: satu jalan lurus, kadang bercabang, penuh rintangan, monster mengejar ----------
  function modeLari() {
    var bm = petaKunci || DASAR_PETA, t = temaBiom(bm), LAJUR = [-2.4, 0, 2.4], PETAK = 2;
    petaAktif = bm; pasangTema(); scene.background = warnaLangit(bm).clone(); scene.fog.color.copy(warnaKabut(bm)); scene.fog.near = 35; scene.fog.far = 95;
    ['hud', 'joy-petunjuk', 'joy', 'btn-serang', 'btn-lompat', 'btn-hindar', 'btn-skill', 'btn-sk0', 'btn-sk1', 'btn-sk2', 'btn-ramuan', 'btn-ramuan2', 'btn-ramuan3', 'bidik', 'btn-tas', 'btn-status', 'bar-bawah', 'btn-jeda'].forEach(function (id) { if ($(id)) $(id).style.display = 'none'; });
    var info = dom('div'); info.style.cssText = 'position:absolute;left:12px;top:12px;font-weight:700;text-shadow:0 1px 3px #000;pointer-events:none;line-height:1.5'; kotak.appendChild(info);
    var pesanEl = dom('div'); pesanEl.style.cssText = 'position:absolute;left:0;right:0;top:22%;text-align:center;font-size:18px;font-weight:800;color:#ffd166;text-shadow:0 2px 4px #000;pointer-events:none'; kotak.appendChild(pesanEl);
    var akar = new THREE.Group(); scene.add(akar);
    var jalan = false, d, lajur, x, y, vy, seluncur, laju, jarakM, luka, koin, petak, benda, cabang, cabangBerikut, barisBerikut, sisi, pemain, monster, waktuL = 0, lama = performance.now(), pilih = KAR_DASAR;
    function kotakL(grup, w, h, dl, wr, px, py, pz) { var m = new THREE.Mesh(geoKotak, bahan(wr)); m.scale.set(w, h, dl); m.position.set(px, py, pz); grup.add(m); return m; }
    function hex(c) { return new THREE.Color(c).getHex(); }
    // geser samping jalan pada jarak z: 0 di jalan lurus, melengkung keluar-masuk di cabang
    function geserDi(z, s) { for (var i = 0; i < cabang.length; i++) { var c = cabang[i]; if (z > c.a && z < c.b) return s * 8 * Math.sin(Math.PI * (z - c.a) / (c.b - c.a)); } return 0; }
    function diCabang(z) { return cabang.some(function (c) { return z > c.a && z < c.b; }); }
    function buatPetak(z) {
      var g = new THREE.Group(), n = Math.round(z / PETAK), wj = hex(n % 2 ? t.tanah : t.tanah2);
      (diCabang(z) ? [-1, 1] : [1]).forEach(function (s) {
        var o = geserDi(z, s); kotakL(g, 7.6, 0.4, PETAK + 0.05, wj, o, -0.2, -z);
        [-4, 4].forEach(function (tp) { kotakL(g, 0.4, 0.5, PETAK * 0.8, hex(t.batu), o + tp, 0, -z); });
      });
      if (n % 4 === 0) [-1, 1].forEach(function (s) {
        var px = geserDi(z, s) + s * (6 + Math.random() * 5), tg = 1.5 + Math.random() * 2.5;
        if (bm === 'gurun') { kotakL(g, 0.7, tg, 0.7, 0x3f7d44, px, tg / 2, -z); kotakL(g, 1.6, 0.45, 0.45, 0x3f7d44, px, tg * 0.6, -z); }
        else if (bm === 'gua' || bm === 'kastil') kotakL(g, 1.6, tg + 1, 1.6, hex(t.batu), px, (tg + 1) / 2, -z);
        else { kotakL(g, 0.5, tg, 0.5, hex(t.batang), px, tg / 2, -z); kotakL(g, 2, 1.8, 2, hex(t.pohon), px, tg + 0.6, -z); }
      });
      akar.add(g); return { z: z, g: g };
    }
    function taruhBaris(z) {
      var lebar = Math.abs(geserDi(z, 1)); if (diCabang(z) && lebar < 4) return;   // di pangkal cabang kedua jalan masih menumpuk: jangan taruh rintangan
      (diCabang(z) ? [-1, 1] : [1]).forEach(function (s) {
        var o = geserDi(z, s), urut = [0, 1, 2].sort(function () { return Math.random() - 0.5; }), jml = Math.random() < (s < 0 && diCabang(z) ? 0.75 : 0.45) ? 2 : 1, i;
        for (i = 0; i < jml; i++) {
          var jn = ['batu', 'palang', 'tembok'][Math.floor(Math.random() * 3)], g = new THREE.Group(), px = o + LAJUR[urut[i]];
          if (jn === 'batu') kotakL(g, 1.8, 0.9, 0.9, hex(t.batu), px, 0.45, -z);
          else if (jn === 'palang') { kotakL(g, 2.2, 0.6, 0.5, 0xb45309, px, 2.0, -z); [-1, 1].forEach(function (k) { kotakL(g, 0.18, 2.3, 0.18, 0x7c3a0a, px + k * 1.05, 1.15, -z); }); }
          else kotakL(g, 2.0, 3.2, 0.8, 0x7f1d1d, px, 1.6, -z);
          akar.add(g); benda.push({ z: z, x: px, jn: jn, g: g });
        }
        for (i = jml; i < 3; i++) if (Math.random() < (s < 0 && diCabang(z) ? 0.9 : 0.5)) { var kg = new THREE.Group(); kotakL(kg, 0.6, 0.6, 0.15, 0xfbbf24, o + LAJUR[urut[i]], 1, -z); akar.add(kg); benda.push({ z: z, x: o + LAJUR[urut[i]], jn: 'koin', g: kg }); }
      });
    }
    function isi() {
      while (cabangBerikut < d + 160) { cabang.push({ a: cabangBerikut, b: cabangBerikut + 60 }); cabangBerikut += 150 + Math.random() * 90; }
      var z = petak.length ? petak[petak.length - 1].z + PETAK : -16;
      for (; z < d + 100; z += PETAK) petak.push(buatPetak(z));
      for (; barisBerikut < d + 95; barisBerikut += 13 + Math.random() * 5) taruhBaris(barisBerikut);
      while (petak.length && petak[0].z < d - 18) akar.remove(petak.shift().g);
      benda = benda.filter(function (b) { if (b.z < d - 14) { akar.remove(b.g); return false; } return true; });
      cabang = cabang.filter(function (c) { return c.b > d - 20; });
    }
    function siapkan() {
      while (akar.children.length) akar.remove(akar.children[0]);
      d = 0; lajur = 1; x = 0; y = 0; vy = 0; seluncur = 0; laju = 11; jarakM = 6.6; luka = 0; koin = 0; sisi = 1; petak = []; benda = []; cabang = []; cabangBerikut = 70; barisBerikut = 30;
      var kr = KARAKTER[pilih].w;
      pemain = kr ? buatKarakter(pilih) : buatManusia(0x3b82f6, 0xf1c27d, 0x374151, null, 1, false);
      if (!kr) rambut(pemain, 0x3b2a1a, null); if (pemain.sj) pemain.sj.visible = false; if (pemain.tameng) pemain.tameng.visible = false;
      pemain.akar.rotation.y = Math.PI; akar.add(pemain.akar);
      monster = buatMonster(BOS, true); var mw = new THREE.Group(); mw.add(monster.akar); mw.scale.setScalar(1.05 / BOS.ukuran); mw.rotation.y = Math.PI; akar.add(mw); monster.bungkus = mw;
      isi(); gambar(0);
    }
    function gambar(dt) {
      var o = geserDi(d, sisi), ay = jalan && y === 0 ? Math.sin(waktuL * 14) * 0.9 : 0;
      pemain.akar.position.set(o + x, y, -d); pemain.kk.rotation.x = ay; pemain.kn.rotation.x = -ay; pemain.lk.rotation.x = -ay; pemain.rk.rotation.x = ay;
      pemain.badan.rotation.x = seluncur > 0 ? -1.25 : 0; pemain.badan.position.y = seluncur > 0 ? 0.25 : 0;
      monster.bungkus.position.set(geserDi(d - jarakM, sisi) + x * 0.5, Math.abs(Math.sin(waktuL * 9)) * 0.25, -d + jarakM);
      camera.position.set(o + x * 0.4, 7.5, -d + 12); camera.lookAt(o + x * 0.4, 0.5, -d - 8);
      info.innerHTML = '🏃 ' + Math.floor(d) + ' m<br>🪙 ' + koin + (luka > 0 ? '<br><span style="color:#ff6b6b">⚠ Monster dekat!</span>' : '');
    }
    function selesai() {
      jalan = false; var sk = Math.floor(d) + koin * 5, rekor = 0, kc = 'niko-lari-' + String(C.judul).slice(0, 30);
      try { rekor = +localStorage.getItem(kc) || 0; if (sk > rekor) localStorage.setItem(kc, sk); } catch (e) { }
      try { console.log('NIKO_SKOR:' + sk); } catch (e) { }
      $('akhir-judul').textContent = 'TERTANGKAP!'; $('akhir-teks').textContent = Math.floor(d) + ' m  •  ' + koin + ' koin  •  Skor ' + sk; $('akhir-rekor').textContent = 'Skor tertinggi: ' + Math.max(sk, rekor); pesanEl.textContent = ''; tampil('layar-akhir', true); sfx('sakit');
    }
    function langkah(dt) {
      waktuL += dt; laju = Math.min(22, laju + dt * 0.18); luka = Math.max(0, luka - dt);
      var lalu = d; d += laju * (luka > 4 ? 0.6 : 1) * dt;
      cabang.forEach(function (c) { if (lalu <= c.a && d > c.a) sisi = lajur === 0 ? -1 : lajur === 2 ? 1 : sisi; });
      x += (LAJUR[lajur] - x) * Math.min(1, dt * 12);
      vy -= 30 * dt; y += vy * dt; if (y < 0) { y = 0; vy = 0; } seluncur = Math.max(0, seluncur - dt);
      jarakM += ((luka > 0 ? 3.4 : 6.6) - jarakM) * Math.min(1, dt * 2);
      var dekat = cabang.some(function (c) { return c.a - d > 0 && c.a - d < 28; });
      pesanEl.textContent = dekat ? '⬅ Cabang! Pilih lajur kiri atau kanan ➡' : d < 25 ? 'Usap: ◀ ▶ pindah, ▲ lompat, ▼ meluncur' : '';
      var px = geserDi(d, sisi) + x;
      for (var i = benda.length - 1; i >= 0; i--) {
        var b = benda[i]; if (b.z < lalu - 0.5 || b.z > d + 0.5 || Math.abs(b.x - px) > 1.2) continue;
        if (b.jn === 'koin') { koin++; sfx('koin'); akar.remove(b.g); benda.splice(i, 1); continue; }
        if ((b.jn === 'batu' && y > 0.8) || (b.jn === 'palang' && seluncur > 0)) continue;
        akar.remove(b.g); benda.splice(i, 1); sfx('sakit'); getar(80);
        if (luka > 0) { selesai(); return; }
        luka = 5;
      }
      isi();
    }
    function aksi(a) {
      if (!jalan) return;
      if (a === 'kiri') lajur = Math.max(0, lajur - 1); else if (a === 'kanan') lajur = Math.min(2, lajur + 1);
      else if (a === 'lompat' && y === 0) { vy = 10; seluncur = 0; sfx('lompat'); } else if (a === 'luncur') { seluncur = 0.7; if (y > 0) vy = -18; }
    }
    var sx = null, sy = 0;
    function geserMulai(px, py) { sx = px; sy = py; }
    function geserGerak(px, py) { if (sx === null) return; var dx = px - sx, dy = py - sy; if (Math.max(Math.abs(dx), Math.abs(dy)) < 30) return; aksi(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'kiri' : 'kanan') : (dy < 0 ? 'lompat' : 'luncur')); sx = null; }
    kotak.addEventListener('touchstart', function (e) { var q = e.changedTouches[0]; geserMulai(q.clientX, q.clientY); }, { passive: true });
    kotak.addEventListener('touchmove', function (e) { var q = e.changedTouches[0]; geserGerak(q.clientX, q.clientY); }, { passive: true });
    window.addEventListener('keydown', function (e) { var a = { ArrowLeft: 'kiri', KeyA: 'kiri', ArrowRight: 'kanan', KeyD: 'kanan', ArrowUp: 'lompat', KeyW: 'lompat', Space: 'lompat', ArrowDown: 'luncur', KeyS: 'luncur' }[e.code]; if (a) aksi(a); });
    // layar judul khusus lari
    var j = $('layar-judul'), lamaTombol = $('btn-mulai'), mulaiB = lamaTombol.cloneNode(true);
    j.innerHTML = ''; var h = dom('h1'); h.textContent = String(C.judul).slice(0, 40); var p = dom('p'); p.textContent = 'Lari dari kejaran ' + BOS.nama + '! Peta: ' + PETA[bm].nama + '. Sekali menabrak, monster mendekat. Menabrak lagi, tertangkap.';
    var baris = dom('div'); baris.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;justify-content:center;max-width:360px';
    Object.keys(KARAKTER).forEach(function (k) {
      var c = dom('button', 'chip' + (k === pilih ? ' on' : '')); c.textContent = KARAKTER[k].ikon + ' ' + KARAKTER[k].nama + (KARAKTER[k].jk === 'cewek' ? ' ♀' : ' ♂');
      c.addEventListener('click', function () { pilih = k; Array.prototype.forEach.call(baris.children, function (q) { q.classList.remove('on'); }); c.classList.add('on'); sfx('klik'); siapkan(); }); baris.appendChild(c);
    });
    mulaiB.textContent = '▶ MULAI LARI'; j.appendChild(h); j.appendChild(p); j.appendChild(baris); j.appendChild(mulaiB);
    function main() { siapkan(); jalan = true; tampil('layar-judul', false); tampil('layar-akhir', false); lama = performance.now(); sfx('klik'); }
    mulaiB.addEventListener('click', main);
    var ulang = $('btn-ulang'), u2 = ulang.cloneNode(true); ulang.parentNode.replaceChild(u2, ulang); u2.addEventListener('click', main);
    siapkan();
    (function putar(now) { requestAnimationFrame(putar); var dt = Math.max(0, Math.min(0.05, ((now || lama) - lama) / 1000)); lama = now || lama; if (jalan && !document.hidden) { langkah(dt); gambar(dt); } renderer.render(scene, camera); })();
    window.NikoLari = { keadaan: function () { return { jalan: jalan, d: d, koin: koin, sisi: sisi, lajur: lajur, cabang: cabang.map(function (c) { return c.a; }) }; }, maju: function (n) { d = n; petak.forEach(function (q) { akar.remove(q.g); }); benda.forEach(function (q) { akar.remove(q.g); }); petak = []; benda = []; barisBerikut = n + 12; for (var z = n - 16; z < n; z += PETAK) petak.push(buatPetak(z)); isi(); gambar(0); } };
  }

  $('btn-lanjut').addEventListener('click', function () { sfx('klik'); jeda(false); }); $('btn-jeda').addEventListener('click', function () { jeda(true); });
  $('btn-suara').addEventListener('click', function () { sfxNyala = !sfxNyala; this.textContent = sfxNyala ? '🔊' : '🔇'; });
  document.addEventListener('visibilitychange', function () { if (document.hidden) jeda(true); });
  $('judul-teks').textContent = String(C.judul).slice(0, 40); $('deskripsi-teks').textContent = String(C.deskripsi).slice(0, 160);
  document.title = String(C.judul).slice(0, 40);

  if (MODE_LARI) { modeLari(); return; }
  bangunDunia(); reset(); buatPetaMini(); requestAnimationFrame(putaran);
  window.NikoRPG = { naga: { naik: naikNaga, turun: turunNaga, sembur: semburNaga, sedang: function () { return !!tunggang; }, mulai: function () { mulai('baru'); } }, status: { buka: function () { bukaStatus(); }, tambah: tambahPoin, sisa: poinSisa }, rakitBos: rakitBos, skn: SKN, guild: masukGuild, matiMusuh: matiMusuh, P: function () { return P; }, musuh: function () { return musuh; }, wilayah: isiWilayah, pindah: function (x, z) { P.x = x; P.z = z; perbaruiDunia(); }, warga: function () { return warga.length; }, barang: { KAT: KAT, DAFTAR: DAFTAR, S: function () { return S; }, tambahTas: tambahTas, pakaiBarang: pakaiBarang, lepasBarang: lepasBarang, pakaiRamuan: pakaiRamuan, jatuhOrb: jatuhOrb, jatuhanMusuh: jatuhanMusuh, pilihJatuhan: pilihJatuhan, bukaTas: bukaTas, bukaToko: bukaToko, dapatKoin: dapatKoin, simpan: simpanProgres, jmlRamuan: jmlRamuan }, keadaan: function () { return { tahap: tahap, chunk: Object.keys(chunks).length, biom: biomDi(P.x, P.z), status: status, hp: P.hp, lv: P.lv, kill: kill, skor: skor, x: P.x, z: P.z, y: P.y, musuh: musuh.length, bos: bosMuncul, misi: misiMulai, orb: orbs.length }; }, uji: { voxFenrir: function () { return voxFenrir(); }, lahirkan: lahirkan, tipeBos: tipeBos, bosBaru: function () { return BOS_BARU; }, tipeSamar: tipeSamar, seranganSamar: seranganSamar, terluka: terluka, kolam: KOLAM_UJI, tipeBos: tipeBos, MINI_T: MINI_T, pilihAksi: pilihAksi, BOS_BARU: BOS_BARU, semuaPem: semuaPemukiman, warga: function () { return warga; }, setJam: function (j) { jam = j; }, status: function () { return status; }, bangkit: function () { bangkitDariKuburan(); }, pulangCd: function (v) { pulangCd = v; }, petaTitik: function () { return petaTitik; }, dg: function () { return dg; }, masukDg: masukDungeon, keluarDg: keluarDungeon, tierDungeon: tierDungeon, mabar: function () { return mabar; }, siar: siar, jmlPemain: jmlPemain, JUMLAH: JUMLAH, jurusBos: jurusBos, JR: JR, JURUS: JURUS, keahlian: keahlian, lahirkan: lahirkan, tinggiDi: tinggiDi, infoSarang: infoSarang, roster: roster, biomChunk: biomChunk, chunks: function () { return chunks; }, TIPE: TIPE, jenis: jenis, dalamKota: dalamKota, warga: function () { return warga; }, kota: function () { return kota; }, biomDi: biomDi, setTahap: function (n) { tahap = n; }, bosTahap: bosTahap, peluru: function () { return peluru; }, tahapBerikut: tahapBerikut, musuh: function () { return musuh; }, P: function () { return P; }, kamera: kamera, lukai: lukai, muncul: munculMusuh, dapatXp: dapatXp, anak: function () { return anak; }, partikel: function () { return partikelAktif.length; }, peta: function () { return petaAktif; }, senjata: function () { return senjataAktif; }, mode: function () { return modeAktif; }, harian: infoHarian } };
})();
