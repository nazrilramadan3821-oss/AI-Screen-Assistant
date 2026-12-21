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
            { nama: 'Penyihir Gelap', warna: '#7b2cbf', hp: 45, serangan: 14, kecepatan: 2.8, ukuran: 1, bentuk: 'manusia', serang: 'jauh' }],
    bos: { nama: 'Raja Goblin', warna: '#c1121f', hp: 420, serangan: 24, kecepatan: 3.6, ukuran: 2.2, bentuk: 'manusia', serang: 'dekat' },
    npc: { nama: 'Tetua Desa', warna: '#e9c46a', dialog: ['Selamat datang, pahlawan!', 'Monster mengacau desa kami.', 'Kalahkan mereka semua, lalu hadapi rajanya.'], selesai: 'Terima kasih, pahlawan! Desa kami selamat.' },
    misi: { target: 10, teks: 'Kalahkan monster' }, jumlahMusuh: 6
  };
  function gabung(a, b) { var o = {}, k; for (k in a) o[k] = a[k]; for (k in (b || {})) { o[k] = (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k])) ? gabung(a[k], b[k]) : b[k]; } return o; }
  var C = gabung(D, window.GAME_CONFIG || {});
  if (!Array.isArray(C.musuh) || !C.musuh.length) C.musuh = D.musuh;
  function angka(v, d, mn, mx) { v = +v; if (!isFinite(v)) v = d; return Math.max(mn, Math.min(mx, v)); }
  function warna(v, d) { return /^#[0-9a-f]{3,8}$/i.test(String(v || '')) ? v : d; }
  function jenis(m, bos) {
    return { nama: String(m.nama || 'Monster').slice(0, 24), warna: warna(m.warna, '#888888'), hp: angka(m.hp, 50, 10, 3000), serangan: angka(m.serangan, 10, 1, 80),
      kecepatan: angka(m.kecepatan, 3.4, 1, 7), ukuran: angka(m.ukuran, bos ? 2.2 : 1, 0.6, 3.5), bentuk: m.bentuk === 'slime' ? 'slime' : 'manusia', serang: (m.serang === 'jauh' || m.pola === 'tembak') ? 'jauh' : 'dekat', bos: !!bos,
      pola: bos && ['banting', 'tembak', 'terjang', 'panggil'].indexOf(m.pola) >= 0 ? m.pola : 'biasa' };
  }
  var TIPE = C.musuh.slice(0, 6).map(function (m) { return jenis(m, false); });
  var BOS = jenis(C.bos || D.bos, true);
  var TARGET = angka(C.misi && C.misi.target, 10, 3, 60), JUMLAH = angka(C.jumlahMusuh, 6, 2, 12);
  var TAHAP_MAKS = angka(C.tahap, 0, 0, 30);   // 0 = tanpa akhir: tiap bos tumbang, lanjut ke tahap berikutnya dengan bos baru
  // bos selain bos cerita: tiap tahap berikutnya memakai satu varian (angka hp dan serangan = pengali terhadap bos cerita)
  var VARIAN_BOS = [
    { nama: 'Raksasa Batu', warna: '#78716c', hp: 1.3, serangan: 1.1, kecepatan: 2.7, ukuran: 2.9, bentuk: 'manusia', serang: 'dekat', pola: 'banting' },
    { nama: 'Penyihir Agung', warna: '#7c3aed', hp: 0.9, serangan: 0.9, kecepatan: 2.8, ukuran: 2.1, bentuk: 'manusia', serang: 'jauh', pola: 'tembak' },
    { nama: 'Ksatria Kilat', warna: '#0ea5e9', hp: 1.0, serangan: 1.0, kecepatan: 4.2, ukuran: 2.0, bentuk: 'manusia', serang: 'dekat', pola: 'terjang' },
    { nama: 'Ratu Pemanggil', warna: '#db2777', hp: 1.0, serangan: 0.9, kecepatan: 3.2, ukuran: 2.2, bentuk: 'manusia', serang: 'dekat', pola: 'panggil' },
    { nama: 'Raja Slime', warna: '#22c55e', hp: 1.4, serangan: 1.0, kecepatan: 2.6, ukuran: 3.2, bentuk: 'slime', serang: 'dekat', pola: 'banting' },
    { nama: 'Naga Api', warna: '#ea580c', hp: 1.2, serangan: 1.1, kecepatan: 3.4, ukuran: 2.6, bentuk: 'manusia', serang: 'jauh', pola: 'tembak' }
  ];
  function bosTahap() {
    var v, lain = Array.isArray(C.bosLain) ? C.bosLain.slice(0, 6) : [], k = tahap - 1;
    if (tahap <= 1) return BOS;
    if (lain.length) v = jenis(lain[(tahap - 2) % lain.length], true);
    else { var d = VARIAN_BOS[(tahap - 2) % VARIAN_BOS.length]; v = jenis({ nama: d.nama, warna: d.warna, hp: BOS.hp * d.hp, serangan: BOS.serangan * d.serangan, kecepatan: d.kecepatan, ukuran: d.ukuran, bentuk: d.bentuk, serang: d.serang, pola: d.pola }, true); }
    v.hp = Math.min(3000, v.hp * (1 + 0.3 * k)); v.serangan = Math.min(80, v.serangan * (1 + 0.08 * k)); return v;
  }
  // ---------- jenis senjata & peta ----------
  var SENJATA = {
    pedang: { nama: 'Pedang', ikon: '🗡', dmg: 1, jangkau: 3.4, dot: 0.15, cd: 0.32, cd3: 0.55, dorong: 5, panjang: 1.3, tebal: 0.1 },
    tombak: { nama: 'Tombak', ikon: '🔱', dmg: 0.9, jangkau: 4.9, dot: 0.6, cd: 0.4, cd3: 0.6, dorong: 4, panjang: 2.3, tebal: 0.08 },
    palu: { nama: 'Palu', ikon: '🔨', dmg: 1.6, jangkau: 3.2, dot: -0.4, cd: 0.62, cd3: 0.85, dorong: 11, panjang: 1.1, tebal: 0.16, kepala: true },
    busur: { nama: 'Busur', ikon: '🏹', dmg: 0.95, jangkau: 0, dot: 0, cd: 0.45, cd3: 0.45, dorong: 3, panjang: 1.4, tebal: 0.07, jauh: true }
  };
  var PETA = {
    hutan: { nama: 'Hutan', ikon: '🌲', tema: {} },
    desa: { nama: 'Desa', ikon: '🏘', tema: { langit: '#9bd1f0', kabut: '#cfe9f7', tanah: '#8ab867', tanah2: '#7aa85a', batu: '#a3a3a3' } },
    gua: { nama: 'Gua', ikon: '🕳', tema: { langit: '#0c0a1a', kabut: '#161228', tanah: '#3a3550', tanah2: '#2f2a44', batu: '#5b5675' } },
    kastil: { nama: 'Kastil', ikon: '🏰', tema: { langit: '#4a5a7a', kabut: '#6b7a99', tanah: '#7d8597', tanah2: '#6c7486', batu: '#9aa3b5' } },
    gurun: { nama: 'Gurun', ikon: '🏜', tema: { langit: '#f4d6a0', kabut: '#f3dcb0', tanah: '#e0c080', tanah2: '#d4b370', batu: '#b08a50' } },
    rawa: { nama: 'Rawa', ikon: '🐊', tema: { langit: '#6b7f5a', kabut: '#7d8f6a', tanah: '#4a5a3a', tanah2: '#3f4d31', pohon: '#2f4a2a', batang: '#4a3a2a', batu: '#6b705c' } },
    salju: { nama: 'Salju', ikon: '❄', tema: { langit: '#c9def0', kabut: '#e6f0f8', tanah: '#eef4f8', tanah2: '#dde8f0', pohon: '#2f5d50', batu: '#aab8c6' } }
  };
  var DASAR_PETA = String(C.peta || 'hutan').toLowerCase(); if (!PETA[DASAR_PETA]) DASAR_PETA = 'hutan';
  var petaAktif = DASAR_PETA, senjataAktif = String((C.pemain && C.pemain.jenisSenjata) || 'pedang').toLowerCase(); if (!SENJATA[senjataAktif]) senjataAktif = 'pedang';
  var T = {}, cacheTema = {};
  function temaBiom(bm) {
    if (cacheTema[bm] && cacheTema[bm].dasar === DASAR_PETA) return cacheTema[bm].t;
    var ut = (window.GAME_CONFIG && window.GAME_CONFIG.tema) || {}, t = {}, k;
    for (k in D.tema) t[k] = D.tema[k]; for (k in PETA[bm].tema) t[k] = PETA[bm].tema[k]; if (bm === DASAR_PETA) for (k in ut) t[k] = ut[k];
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
  var dunia = new THREE.Group(); scene.add(dunia);
  var camera = new THREE.PerspectiveCamera(60, 1, 0.1, 150);
  var renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); }
  catch (e) { $('pesan-gagal').style.display = 'flex'; return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  kotak.insertBefore(renderer.domElement, kotak.firstChild);
  renderer.domElement.id = 'kanvas3d';
  function ukur() {
    var w = kotak.clientWidth || window.innerWidth, h = kotak.clientHeight || window.innerHeight;
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', ukur); ukur();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x556655, 0.85));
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
  function biomChunk(cx, cz) { if (Math.max(Math.abs(cx), Math.abs(cz)) <= 1) return petaAktif; var l = Object.keys(PETA); return l[hash2(cx, cz) % l.length]; }
  function biomDi(x, z) { return biomChunk(chunkDari(x), chunkDari(z)); }
  function warnaPetak(bm, par) { var k = bm + par; if (!CW[k]) { var t = temaBiom(bm); CW[k] = new THREE.Color(warna(par ? t.tanah2 : t.tanah, '#6aa84f')); } return CW[k]; }
  function warnaLangit(bm) { return CL[bm] || (CL[bm] = new THREE.Color(warna(temaBiom(bm).langit, '#8ecae6'))); }
  function warnaKabut(bm) { return CK[bm] || (CK[bm] = new THREE.Color(warna(temaBiom(bm).kabut, '#b7e0f2'))); }
  // satu lapis hiasan: n benda tersebar acak dalam satu chunk; fn(s) memberi skala {x,y,z} dan tinggi dasar h
  function lapis(grup, ox, oz, g, wr, n, fn, basic, geser) {
    var im = new THREE.InstancedMesh(g, bahan(wr, basic), n), m = new THREE.Matrix4(), i, x, z, o, dekat;
    im.frustumCulled = false;
    for (i = 0; i < n; i++) {
      x = rnd(-UC / 2, UC / 2); z = rnd(-UC / 2, UC / 2); o = fn(rnd(0.8, 1.6), i);
      dekat = ox === 0 && oz === 0;   // chunk awal berisi kota
      if (dekat) m.makeScale(0, 0, 0); else m.makeScale(o.x, o.y, o.z);
      m.setPosition(ox + x + (geser ? geser.x : 0), o.h + (geser ? geser.y : 0), oz + z + (geser ? geser.z : 0)); im.setMatrixAt(i, m);
    }
    grup.add(im); return im;
  }
  // memutar ulang urutan acak yang sama, supaya lapisan kedua (atap, tajuk pohon) tepat di atas lapisan pertama
  function lapisPasang(buat) { var simpan = rng, nilai = [], idx = 0; rng = function () { var v = simpan(); nilai.push(v); return v; }; buat(); rng = function () { return nilai[idx++ % nilai.length]; }; return function (buat2, tetap) { idx = 0; buat2(); if (!tetap) rng = simpan; }; }
  function bangunChunk(cx, cz) {
    var bm = biomChunk(cx, cz), tb = temaBiom(bm), g = new THREE.Group(), ox = cx * UC, oz = cz * UC, simpan = rng;
    rng = benih(hash2(cx * 7 + 1, cz * 13 + 5));
    var pohonW = warna(tb.pohon, '#2d6a4f'), batangW = warna(tb.batang, '#7f5539'), batuW = warna(tb.batu, '#8d99ae'), ulang;
    var L = function (k, buat, wr, n, fn, basic, geser) { return lapis(g, ox, oz, geo(k, buat), wr, n, fn, basic, geser); };
    var gKotak = function () { return geoKotak; };
    var batu = function (n) { L('batu', function () { return new THREE.DodecahedronGeometry(1, 0); }, batuW, n, function (s) { s *= 0.7; return { x: s, y: s * 0.7, z: s, h: s * 0.3 }; }); };
    var gBatang = function () { return new THREE.CylinderGeometry(0.35, 0.45, 2, 6); };
    if (bm === 'hutan' || bm === 'salju') {
      var jum = bm === 'hutan' ? 26 : 20;
      ulang = lapisPasang(function () { L('batang', gBatang, batangW, jum, function (s) { return { x: s, y: s, z: s, h: s }; }); });
      ulang(function () { L('pinus', function () { return new THREE.ConeGeometry(1.7, 4, 7); }, pohonW, jum, function (s) { return { x: s, y: s, z: s, h: 3.6 * s }; }); }, bm === 'salju');
      if (bm === 'salju') ulang(function () { L('saljuTopi', function () { return new THREE.ConeGeometry(0.75, 1.6, 7); }, 0xffffff, jum, function (s) { return { x: s, y: s, z: s, h: 4.8 * s }; }); });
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
      ulang = lapisPasang(function () { L('batangRawa', function () { return new THREE.CylinderGeometry(0.25, 0.4, 3.5, 6); }, batangW, 12, function (s) { return { x: s, y: s, z: s, h: 1.75 * s }; }); });
      ulang(function () { L('tajukRawa', function () { return new THREE.SphereGeometry(1.5, 7, 5); }, pohonW, 12, function (s) { return { x: s * 1.2, y: s * 0.5, z: s * 1.2, h: 3.6 * s }; }); });
      L('kolam', function () { return new THREE.CylinderGeometry(1, 1, 0.1, 14); }, 0x2f5f5a, 6, function (s) { return { x: s * 2.4, y: 1, z: s * 2.4, h: 0.06 }; });
      L('alang', function () { return new THREE.ConeGeometry(0.12, 1.6, 4); }, 0x8a7a3a, 24, function (s) { return { x: 1, y: s * 0.8, z: 1, h: 0.64 * s }; });
      batu(6);
    }
    rng = simpan; dunia.add(g); return g;
  }
  function buangChunk(g) { g.children.forEach(function (im) { if (im.dispose) im.dispose(); }); dunia.remove(g); }
  function buatTanah() {
    var gm = new THREE.PlaneGeometry(SPAN * GRID, SPAN * GRID, SPAN, SPAN); gm.rotateX(-Math.PI / 2); gm = gm.toNonIndexed();
    gm.setAttribute('color', new THREE.BufferAttribute(new Float32Array(gm.attributes.position.count * 3), 3));
    tanahMesh = new THREE.Mesh(gm, new THREE.MeshLambertMaterial({ vertexColors: true })); scene.add(tanahMesh);
  }
  function warnaiTanah(px, pz) {
    var sx = Math.round(px / GRID), sz = Math.round(pz / GRID); if (sx === tcx && sz === tcz) return; tcx = sx; tcz = sz;
    tanahMesh.position.set(sx * GRID, 0, sz * GRID);
    var col = tanahMesh.geometry.attributes.color, arr = col.array, half = SPAN * GRID / 2, q = 0, ix, iz, v, wx, wz, c;
    for (iz = 0; iz < SPAN; iz++) for (ix = 0; ix < SPAN; ix++) {
      wx = sx * GRID - half + (ix + 0.5) * GRID; wz = sz * GRID - half + (iz + 0.5) * GRID;
      c = warnaKota(wx, wz) || warnaPetak(biomDi(wx, wz), (Math.floor(wx / GRID) + Math.floor(wz / GRID)) & 1);
      for (v = 0; v < 6; v++) { arr[q++] = c.r; arr[q++] = c.g; arr[q++] = c.b; }
    }
    col.needsUpdate = true;
  }
  function perbaruiDunia(paksa) {
    var px = P ? P.x : 0, pz = P ? P.z : 6, ccx = chunkDari(px), ccz = chunkDari(pz), k, dx, dz;
    warnaiTanah(px, pz);
    if (!paksa && ccx === cx0 && ccz === cz0) return; cx0 = ccx; cz0 = ccz;
    var perlu = {}; for (dx = -1; dx <= 1; dx++) for (dz = -1; dz <= 1; dz++) perlu[(ccx + dx) + ',' + (ccz + dz)] = [ccx + dx, ccz + dz];
    for (k in chunks) if (!perlu[k]) { buangChunk(chunks[k]); delete chunks[k]; }
    for (k in perlu) if (!chunks[k]) chunks[k] = bangunChunk(perlu[k][0], perlu[k][1]);
  }
  function bangunDunia() {
    for (var k in chunks) buangChunk(chunks[k]); chunks = {}; cx0 = cz0 = tcx = tcz = null;
    pasangTema(); if (!tanahMesh) buatTanah(); bangunKota();
    scene.background.copy(warnaLangit(petaAktif)); scene.fog.color.copy(warnaKabut(petaAktif));
    perbaruiDunia(true);
  }
  function suasanaBiom(dt) {
    var bm = biomDi(P.x, P.z), kk = Math.min(1, dt * 1.5);
    scene.background.lerp(warnaLangit(bm), kk); scene.fog.color.lerp(warnaKabut(bm), kk);
    scene.fog.near += ((bm === 'gua' ? 8 : 18) - scene.fog.near) * kk; scene.fog.far += ((bm === 'gua' ? 46 : 64) - scene.fog.far) * kk;
  }

  // ---------- kota kerajaan berbenteng di titik awal: aman dari monster, penuh warga ----------
  var TK = 27, kota = null, PENGHALANG = [], warga = [], papanMisi = null, healCd = 0, dummy = null, dummyAmp = 0, dummyT = 0, cssKota = false, pulangCd = 0;
  var namaKota = String((C.kota && C.kota.nama) || 'Kota Kerajaan').slice(0, 24);
  function rect(x0, x1, z0, z1) { PENGHALANG.push({ x0: x0, x1: x1, z0: z0, z1: z1 }); }
  function rectPusat(x, z, w, d) { rect(x - w / 2, x + w / 2, z - d / 2, z + d / 2); }
  function dorongKeluar(o, r) {
    for (var i = 0; i < PENGHALANG.length; i++) {
      var q = PENGHALANG[i], cx = Math.max(q.x0, Math.min(q.x1, o.x)), cz = Math.max(q.z0, Math.min(q.z1, o.z)), dx = o.x - cx, dz = o.z - cz, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-6) { var d = Math.sqrt(d2); o.x += dx / d * (r - d); o.z += dz / d * (r - d); }
      else { var a = o.x - q.x0, b = q.x1 - o.x, c = o.z - q.z0, e = q.z1 - o.z, m = Math.min(a, b, c, e); if (m === a) o.x = q.x0 - r; else if (m === b) o.x = q.x1 + r; else if (m === c) o.z = q.z0 - r; else o.z = q.z1 + r; }
    }
  }
  function dalamKota(x, z) { return Math.abs(x) < TK && Math.abs(z) < TK; }
  function luarKota(o) {   // monster tidak boleh masuk kota: dorong ke sisi terdekat di luar tembok
    var B = TK + 0.8; if (Math.abs(o.x) >= B || Math.abs(o.z) >= B) return;
    var dE = B - o.x, dW = o.x + B, dS = B - o.z, dN = o.z + B, m = Math.min(dE, dW, dS, dN);
    if (m === dE) o.x = B; else if (m === dW) o.x = -B; else if (m === dS) o.z = B; else o.z = -B;
  }
  function pangkat(lv) { return lv < 3 ? 'F' : lv < 5 ? 'E' : lv < 8 ? 'D' : lv < 11 ? 'C' : lv < 15 ? 'B' : lv < 20 ? 'A' : 'S'; }
  function warnaKota(wx, wz) {
    if (Math.abs(wx) >= TK || Math.abs(wz) >= TK) return null;
    var par = (Math.floor(wx / GRID) + Math.floor(wz / GRID)) & 1, jalan = (Math.abs(wx) < 3.4 && wz > -14) || Math.hypot(wx, wz) < 7, k = (jalan ? 'kj' : 'kb') + par;
    return CW[k] || (CW[k] = new THREE.Color(jalan ? (par ? '#b3a584' : '#bfb190') : (par ? '#8a8680' : '#979289')));
  }
  function papanTeks(teks, w, h, bg, fg) {
    var c = document.createElement('canvas'); c.width = 256; c.height = Math.max(32, Math.round(256 * h / w)); var x = c.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); x.strokeStyle = fg; x.lineWidth = 6; x.strokeRect(3, 3, c.width - 6, c.height - 6);
    x.fillStyle = fg; x.font = 'bold ' + Math.round(c.height * 0.5) + 'px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(teks, c.width / 2, c.height / 2 + 2, c.width - 16);
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), side: THREE.DoubleSide }));
  }
  function tambahWarga(o) {
    var m = buatManusia(warnaHex(o.baju || '#8d99ae'), warnaHex(o.kulit || '#f1c27d'), warnaHex(o.celana || '#4b5563'), o.senjata ? warnaHex(o.senjata) : null, o.ukuran || 1, false);
    if (o.topi) bagian(m.badan, 0.82, 0.3, 0.82, warnaHex(o.topi), 0, 2.58, 0); else rambut(m, [0x3b2a1a, 0x1f2937, 0x92400e, 0xd4a574, 0x6b2f1a][Math.floor(Math.random() * 5)], null);
    if (o.senjata) pasangSenjata(m, o.peran === 'latih' || o.peran === 'jaga' || o.peran === 'patroli' ? (o.peran === 'latih' ? 'pedang' : 'tombak') : 'pedang', warnaHex(o.senjata));
    kota.add(m.akar);
    var w = { m: m, nama: o.nama, x: o.x, z: o.z, ang: o.ang || 0, peran: o.peran || 'diam', dialog: o.dialog || null, gel: o.gel || null, aksi: o.aksi || null, di: 0, t: Math.random() * 6, tunggu: Math.random() * 2, tj: null, zona: o.zona || null, rute: o.rute || null, ri: o.ri || 0, kec: o.kec || 1.8, pusat: o.pusat || null, rad: o.rad || 5, sudut: Math.random() * 6.28, hadapPemain: o.hadapPemain !== false, tinggi: 2.8 * (o.ukuran || 1), gelT: 2 + Math.random() * 4, gelSisa: 0, gelEl: null, ayun: 0 };
    m.akar.position.set(w.x, 0, w.z); m.akar.rotation.y = w.ang; warga.push(w); return w;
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
    K(0.2, 2.6, 0.2, KAYU, -9.5, 1.3, -5.3); K(0.2, 2.6, 0.2, KAYU, -9.5, 1.3, -2.7); K(0.15, 1.7, 2.8, KAYU, -9.5, 2.3, -4);
    var pp = papanTeks('📋 MISI', 2.4, 1.4, '#f3e5ab', '#5b3a1e'); pp.position.set(-9.4, 2.3, -4); pp.rotation.y = Math.PI / 2; g.add(pp); rectPusat(-9.5, -4, 0.6, 2.8);
    papanMisi = { x: -8.6, z: -4, nama: 'Papan Misi Guild', papan: true };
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
    gabungStatis(g);
    // warga: tiap orang punya kegiatan sendiri
    var R = function (a) { return a[Math.floor(Math.random() * a.length)]; };
    var BAJU = ['#ef4444', '#3b82f6', '#22c55e', '#a855f7', '#f59e0b', '#14b8a6'];
    var arah = function (dx, dz) { return Math.atan2(dx, dz); };
    tambahWarga({ nama: 'Penjaga Gerbang', x: -3, z: 23.5, ang: arah(0, 1), baju: '#475569', topi: '#9ca3af', senjata: '#d1d5db', celana: '#334155', peran: 'jaga', dialog: ['Selamat datang di ' + namaKota + ', petualang!', 'Di luar tembok monster makin ganas. Hati-hati.', 'Di dalam kota kamu aman. Monster tidak bisa masuk.'] });
    tambahWarga({ nama: 'Penjaga Gerbang', x: 3, z: 23.5, ang: arah(0, 1), baju: '#475569', topi: '#9ca3af', senjata: '#d1d5db', celana: '#334155', peran: 'jaga', dialog: ['Sudah daftar ke Guild Petualang?', 'Guild ada di sisi barat, dekat alun-alun.'] });
    tambahWarga({ nama: 'Ksatria Kerajaan', x: -2.6, z: -12.4, ang: arah(0, 1), baju: '#eab308', topi: '#facc15', senjata: '#f8fafc', celana: '#92400e', peran: 'jaga', dialog: ['Yang Mulia Raja sedang bersidang di dalam istana.', 'Hanya pahlawan bertingkat tinggi yang boleh menghadap.'] });
    tambahWarga({ nama: 'Ksatria Kerajaan', x: 2.6, z: -12.4, ang: arah(0, 1), baju: '#eab308', topi: '#facc15', senjata: '#f8fafc', celana: '#92400e', peran: 'jaga', dialog: ['Kerajaan ini dilindungi para petualang seperti kamu.'] });
    tambahWarga({ nama: 'Penjaga Patroli', x: 23.5, z: 5, baju: '#475569', topi: '#9ca3af', senjata: '#d1d5db', celana: '#334155', peran: 'patroli', rute: [[-23.5, 23], [23.5, 23], [23.5, -12], [-23.5, -12]], ri: 2, kec: 2.2, dialog: ['Aku berpatroli menjaga tembok.', 'Ada yang mencurigakan? Lapor padaku.'] });
    tambahWarga({ nama: 'Lina (Resepsionis Guild)', x: -10.6, z: -6.6, ang: arah(1, 0.2), baju: '#e11d48', kulit: '#f5d0a9', celana: '#1f2937', peran: 'diam', aksi: 'guild' });
    tambahWarga({ nama: 'Petualang', x: -7.8, z: -2.2, ang: arah(-1, -0.6), baju: '#16a34a', senjata: '#cbd5e1', peran: 'diam', hadapPemain: false, dialog: ['Misi hari ini... slime lagi? Hmm.', 'Hadiahnya lumayan kalau berhasil menumbangkan bos.'] });
    tambahWarga({ nama: 'Petualang Pelatih', x: -16.4, z: 9.2, ang: arah(-1, 0), baju: '#2563eb', senjata: '#e5e7eb', peran: 'latih', hadapPemain: false, dialog: ['Hyaa! Tebasanku harus sempurna!', 'Latihan dulu sebelum keluar kota.'] });
    tambahWarga({ nama: 'Petualang Pemula', x: -19.6, z: 9.2, ang: arah(1, 0), baju: '#f97316', senjata: '#e5e7eb', peran: 'latih', hadapPemain: false, dialog: ['Boneka ini tidak pernah mengeluh, haha.'] });
    tambahWarga({ nama: 'Petualang Veteran', x: -8, z: 8, baju: '#7c3aed', topi: '#4c1d95', senjata: '#f1f5f9', peran: 'jalan', zona: { x0: -10, x1: 10, z0: 3, z1: 21 }, dialog: ['Aku baru pulang dari hutan. Hampir mati dikejar goblin!', 'Tips: lompat lalu serang. Tebasan jatuhnya sakit sekali.'] });
    ['Pedagang Apel', 'Pandai Besi', 'Penjual Ramuan', 'Tukang Roti'].slice(0, 4).forEach(function (n, idx) {
      var z = [-9, -3, 3, 9][idx];
      tambahWarga({ nama: n, x: 16.3, z: z, ang: arah(-1, 0), baju: R(BAJU), peran: 'jualan', hadapPemain: false,
        gel: [['🍎 Apel segar! Manis sekali!', 'Apel, apel! Murah meriah!'], ['🗡 Pedang, tombak, palu, busur!', 'Senjata tajam untuk petualang!'], ['🧪 Ramuan penyembuh! Manjur!', 'Ramuan murah, nyawa terjamin!'], ['🍞 Roti hangat dari oven!', 'Roti! Roti! Masih panas!']][idx],
        dialog: [['Mau apel? Eh, bayar dulu ya.', 'Apelku paling manis di seluruh kerajaan!'], ['Senjataku ditempa dengan api naga.', 'Kalau sudah kuat, pilih senjata di layar judul!'], ['Satu tetes ramuan, luka sembuh seketika.', 'Pendeta di alun-alun juga bisa menyembuhkanmu gratis.'], ['Roti buatanku dipesan sampai ke istana.', 'Ambil satu, kamu terlihat lapar.']][idx] });
    });
    tambahWarga({ nama: 'Pendeta', x: 4.2, z: 3.4, ang: arah(-1, -0.4), baju: '#f8fafc', kulit: '#f5d0a9', celana: '#e2e8f0', peran: 'diam', aksi: 'heal' });
    tambahWarga({ nama: 'Warga', x: -6, z: 10, baju: R(BAJU), peran: 'jalan', zona: { x0: -9, x1: 10, z0: -9, z1: 12 }, dialog: ['Cuaca hari ini bagus ya.', 'Katanya di balik hutan ada naga api...'], gel: ['Hari yang cerah~', 'Mau belanja dulu ah.'] });
    tambahWarga({ nama: 'Warga', x: 8, z: -6, baju: R(BAJU), peran: 'jalan', zona: { x0: -9, x1: 10, z0: -9, z1: 12 }, dialog: ['Kota ini aman berkat para penjaga.'], gel: ['Permisi, permisi...', 'Ramai sekali hari ini.'] });
    tambahWarga({ nama: 'Anak Kecil', x: 5.5, z: 0, baju: R(BAJU), ukuran: 0.65, peran: 'lari', pusat: [0, 0], rad: 5.6, kec: 0.55, hadapPemain: false, dialog: ['Kejar aku! Hihi!', 'Aku mau jadi petualang kalau sudah besar!'], gel: ['Hihi!', 'Kejar aku!'] });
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
    bagian(body, 0.8, 1.0, 0.45, wBaju, 0, 1.35, 0);
    var kepala = bagian(body, 0.7, 0.7, 0.7, wKulit, 0, 2.2, 0);
    bagian(body, 0.12, 0.12, 0.05, 0x111111, -0.17, 2.25, 0.36); bagian(body, 0.12, 0.12, 0.05, 0x111111, 0.17, 2.25, 0.36);
    if (tanduk) { bagian(body, 0.15, 0.4, 0.15, 0xfff1c1, -0.25, 2.7, 0).rotation.z = 0.3; bagian(body, 0.15, 0.4, 0.15, 0xfff1c1, 0.25, 2.7, 0).rotation.z = -0.3; }
    var lk = sendi(body, -0.55, 1.8, 0), rk = sendi(body, 0.55, 1.8, 0);
    bagian(lk, 0.28, 0.9, 0.28, wKulit, 0, -0.4, 0); bagian(rk, 0.28, 0.9, 0.28, wKulit, 0, -0.4, 0);
    var kk = sendi(body, -0.2, 0.9, 0), kn = sendi(body, 0.2, 0.9, 0);
    bagian(kk, 0.33, 0.9, 0.33, wCelana, 0, -0.45, 0); bagian(kn, 0.33, 0.9, 0.33, wCelana, 0, -0.45, 0);
    var sj = null; if (senjata) { sj = bagian(rk, 0.1, 1.3, 0.1, senjata, 0, -0.9, 0.35); sj.rotation.x = 1.2; }
    g.scale.setScalar(ukuran); var bay = bayangan(ukuran * 1.2); var luar = new THREE.Group(); luar.add(g); luar.add(bay);
    return { akar: luar, badan: body, kepala: kepala, lk: lk, rk: rk, kk: kk, kn: kn, sj: sj, tinggi: 2.7 * ukuran, bahan: [] };
  }
  function buatSlime(wr, ukuran) {
    var g = new THREE.Mesh(new THREE.SphereGeometry(0.9, 14, 10), new THREE.MeshLambertMaterial({ color: wr, transparent: true, opacity: 0.9 }));
    g.position.y = 0.8; g.scale.set(1, 0.8, 1);
    var mt = new THREE.Group(); mt.add(g);
    var m1 = bagian(mt, 0.14, 0.14, 0.05, 0x111111, -0.3, 1.0, 0.82), m2 = bagian(mt, 0.14, 0.14, 0.05, 0x111111, 0.3, 1.0, 0.82);
    mt.scale.setScalar(ukuran); var luar = new THREE.Group(); luar.add(mt); luar.add(bayangan(ukuran * 1.3));
    return { akar: luar, badan: mt, kepala: g, lk: null, rk: null, kk: null, kn: null, tinggi: 1.9 * ukuran, slime: true, bahan: [] };
  }
  function semuaBahan(obj) { var l = []; obj.traverse(function (o) { if (o.isMesh && o.material && o.material.color && o.geometry === geoKotak || (o.isMesh && o.geometry && o.geometry.type === 'SphereGeometry')) l.push(o.material); }); return l; }
  function kilat(model, warnaKilat) { model.kilatT = 0.18; model.kilatW = warnaKilat; }
  function terapkanKilat(model, dt) {
    if (!model.bahan.length) { model.bahan = semuaBahan(model.akar); model.asli = model.bahan.map(function (b) { return b.color.getHex(); }); }
    var aktif = model.kilatT > 0; if (aktif) model.kilatT -= dt;
    for (var i = 0; i < model.bahan.length; i++) { if (aktif) model.bahan[i].color.setHex(model.kilatW); else model.bahan[i].color.setHex(model.asli[i]); }
  }
  // senjata dengan bentuk sendiri-sendiri (pedang, tombak, palu, busur, tongkat), dirakit dari kotak dan sedikit bentuk lain
  function pasangSenjata(m, jenisS, wr) {
    if (!m.sj) return; m.rk.remove(m.sj);
    var w = new THREE.Group(), logam = wr || 0xdfe6ee, kayu = 0x8b5a2b, emas = 0xd4a017, B = function (a, b, c, wrn, x, y, z) { return bagian(w, a, b, c, wrn, x, y, z); };
    if (jenisS === 'tombak') {
      B(0.07, 2.5, 0.07, kayu, 0, 0.7, 0); B(0.14, 0.14, 0.14, 0xdc2626, 0, 1.6, 0);
      var tp = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.55, 4), new THREE.MeshLambertMaterial({ color: logam })); tp.position.set(0, 2.2, 0); w.add(tp);
    } else if (jenisS === 'palu') {
      B(0.08, 1.4, 0.08, kayu, 0, 0.45, 0); B(0.75, 0.5, 0.5, 0x6b7280, 0, 1.25, 0); B(0.8, 0.1, 0.55, emas, 0, 1.25, 0); B(0.12, 0.12, 0.12, emas, 0, -0.3, 0);
    } else if (jenisS === 'busur') {
      var bg = new THREE.TorusGeometry(0.75, 0.055, 6, 18, Math.PI); bg.rotateZ(-Math.PI / 2); bg.rotateY(-Math.PI / 2);
      var bm = new THREE.Mesh(bg, new THREE.MeshLambertMaterial({ color: 0x8b5a2b })); bm.position.set(0, 0.4, 0); w.add(bm); B(0.02, 1.5, 0.02, 0xf3f4f6, 0, 0.4, 0); B(0.1, 0.22, 0.1, 0x5b3a1e, 0, 0.4, 0.4);
    } else if (jenisS === 'tongkat') {
      B(0.08, 1.9, 0.08, 0x5b3a1e, 0, 0.5, 0); var ob = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: wr || 0xb388ff })); ob.position.set(0, 1.6, 0); w.add(ob); B(0.3, 0.08, 0.3, emas, 0, 1.35, 0);
    } else {   // pedang
      B(0.14, 1.25, 0.05, logam, 0, 0.95, 0); B(0.1, 0.15, 0.04, logam, 0, 1.65, 0).rotation.z = 0.78; B(0.12, 1.1, 0.02, 0xffffff, 0, 0.95, 0.03);
      B(0.6, 0.1, 0.16, emas, 0, 0.28, 0); B(0.1, 0.42, 0.1, 0x5b3a1e, 0, 0, 0); B(0.17, 0.17, 0.17, emas, 0, -0.27, 0);
    }
    w.position.set(0, -0.85, 0.3); w.rotation.x = jenisS === 'busur' ? 0.1 : 1.25; m.rk.add(w); m.sj = w;
  }
  function rambut(m, wr, jubah) {
    bagian(m.badan, 0.78, 0.26, 0.78, wr, 0, 2.6, -0.02); bagian(m.badan, 0.78, 0.55, 0.18, wr, 0, 2.3, -0.3);
    if (jubah) bagian(m.badan, 0.7, 1.1, 0.08, jubah, 0, 1.35, -0.28);
  }
  function mahkota(m, besar) { var k = bagian(m.badan, 0.5, 0.18, 0.5, 0xffd166, 0, m.slime ? 1.9 : 2.7, 0); if (m.slime) k.position.set(0, 1.8, 0); return k; }
  function warnaHex(s) { return new THREE.Color(s).getHex(); }

  // ---------- keadaan ----------
  var status = 'JUDUL', tahap = 1, modeAktif = 'baru', multMusuh = 1, multBos = 1, tanggal = '', waktu = 0, skor = 0, kill = 0, bosMuncul = false, bosKalah = false, sfxNyala = true;
  var P, anak = [], musuh = [], peluru = [], orbs = [], efek = [], npcObj = null, npcBicara = 0, misiMulai = false;
  var kamera = { yaw: Math.PI, pitch: 0.38, jarak: 9 };
  var masuk = { x: 0, y: 0, serang: false, lompat: false, hindar: false, skill: false };

  function reset() {
    musuh.forEach(function (e) { scene.remove(e.m.akar); }); peluru.forEach(function (p) { scene.remove(p.mesh); }); orbs.forEach(function (o) { scene.remove(o.mesh); }); efek.forEach(function (f) { scene.remove(f.mesh); });
    if (P) scene.remove(P.m.akar);
    tahap = 1; musuh = []; peluru = []; anak.forEach(function (q) { scene.remove(q.mesh); }); anak = []; orbs = []; efek = []; partikelAktif.forEach(function (q) { q.mesh.visible = false; kolam.push(q); }); partikelAktif = []; skor = 0; kill = 0; bosMuncul = false; bosKalah = false; misiMulai = false; npcBicara = 0;
    var pm = C.pemain, m = buatManusia(warnaHex(warna(pm.warna, '#3b82f6')), warnaHex(warna(pm.kulit, '#f1c27d')), 0x374151, warnaHex(warna(pm.senjata, '#e5e7eb')), 1, false);
    pasangSenjata(m, senjataAktif, warnaHex(warna(pm.senjata, '#e5e7eb'))); rambut(m, 0x3b2a1a, 0xb91c1c); scene.add(m.akar);
    P = { m: m, x: 0, y: 0, z: 6, vy: 0, vx: 0, vz: 0, hadap: Math.PI, hp: 100, hpMax: 100, en: 100, lv: 1, xp: 0, xpNext: 40, dmg: 16, serangCd: 0, combo: 0, comboT: 0, ayun: 0, hindarT: 0, hindarCd: 0, kebal: 0, skillCd: 0, tanah: true, mati: 0, langkah: 0, terjun: false, sjn: SENJATA[senjataAktif] };
    m.akar.position.set(P.x, 0, P.z);
    if (npcObj) scene.remove(npcObj.m.akar);
    var n = C.npc || D.npc, nm = buatManusia(warnaHex(warna(n.warna, '#e9c46a')), 0xf1c27d, 0x6b4f2a, 0x8b5a2b, 1, false);
    pasangSenjata(nm, 'tongkat', 0xffd166); rambut(nm, 0xe5e7eb, null); nm.akar.position.set(-4, 0, -2); nm.akar.rotation.y = 0.8; scene.add(nm.akar);
    npcObj = { m: nm, x: -4, z: -2, nama: String(n.nama || 'Penduduk').slice(0, 20), dialog: (Array.isArray(n.dialog) && n.dialog.length ? n.dialog : D.npc.dialog).slice(0, 6).map(function (s) { return String(s).slice(0, 120); }), selesai: String(n.selesai || D.npc.selesai).slice(0, 120) };
    for (var i = 0; i < JUMLAH; i++) munculMusuh(false);
    perbaruiHud();
  }

  function munculMusuh(bos) {
    var t = bos ? bosTahap() : TIPE[Math.floor(rng() * TIPE.length)], a, r, x, z;
    var elit = !bos && (t.elit || (kill >= 2 && rng() < 0.12));
    if (elit) { t = { nama: 'Elit ' + t.nama, warna: t.warna, hp: t.hp * 2, serangan: t.serangan * 1.3, kecepatan: t.kecepatan * 1.05, ukuran: t.ukuran * 1.3, bentuk: t.bentuk, serang: t.serang, bos: false, elit: true }; }
    a = rng() * 6.283; r = rnd(20, 34); x = P.x + Math.cos(a) * r; z = P.z + Math.sin(a) * r; var tmp = { x: x, z: z }; luarKota(tmp); x = tmp.x; z = tmp.z;
    var skala = 1 + (P.lv - 1) * 0.12 + (tahap - 1) * 0.25;
    var m = t.bentuk === 'slime' ? buatSlime(warnaHex(t.warna), t.ukuran) : buatManusia(warnaHex(t.warna), 0xd9b38c, 0x2b2b2b, t.serang === 'jauh' ? 0xb388ff : 0x9aa0a6, t.ukuran, bos);
    if (!m.slime) pasangSenjata(m, t.serang === 'jauh' ? 'tongkat' : 'pedang', t.serang === 'jauh' ? 0xb388ff : 0x9aa0a6);
    if (elit) mahkota(m); m.akar.position.set(x, 0, z); scene.add(m.akar);
    var e = { t: t, m: m, x: x, z: z, y: 0, vy: 0, hp: t.hp * (bos ? multBos : skala), hpMax: t.hp * (bos ? multBos : skala), tj: 0, tjx: 0, tjz: 0, kenaT: false, keadaan: 'patroli', tujuanX: x, tujuanZ: z, tunggu: rnd(0.2, 2), aba: 0, cd: rnd(0.5, 1.5), kx: 0, kz: 0, mati: 0, hadap: 0, lompatT: rng() * 6, bar: dom('div', 'bar-musuh') };
    e.bar.innerHTML = '<span class="nama"></span><div class="isi"><div></div></div>'; e.bar.firstChild.textContent = (elit ? '♛ ' : '') + t.nama + (bos ? ' ★' : '');
    e.bar.style.display = 'none'; $('lapisan').appendChild(e.bar); musuh.push(e); return e;
  }

  // ---------- elemen DOM ----------
  function dom(tag, kelas) { var e = document.createElement(tag); if (kelas) e.className = kelas; return e; }
  var lapisan = $('lapisan');
  function angkaDamage(x, y, z, teks, kelas) {
    var e = dom('div', 'dmg ' + (kelas || '')); e.textContent = teks; lapisan.appendChild(e);
    var v = new THREE.Vector3(x, y, z); efek.push({ dom: e, v: v, t: 0, umur: 0.9, jenis: 'dmg' });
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
      var tabel = { serang: [220, 'square', 0.08, 90], kena: [150, 'sawtooth', 0.15, 60], mati: [300, 'triangle', 0.3, 60], lompat: [330, 'sine', 0.12, 520], skill: [200, 'sawtooth', 0.35, 700], hindar: [500, 'sine', 0.12, 250], naik: [440, 'triangle', 0.4, 880], klik: [600, 'square', 0.05, 600], sakit: [120, 'square', 0.25, 50], ambil: [700, 'sine', 0.1, 1000] };
      var d = tabel[nama]; if (!d) return; var o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
      o.type = d[1]; o.frequency.setValueAtTime(d[0], t); o.frequency.exponentialRampToValueAtTime(Math.max(30, d[3]), t + d[2]);
      g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + d[2]); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + d[2] + 0.02);
    } catch (e) { }
  }
  function getar(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { } }

  // ---------- HUD ----------
  function targetTahap() { return Math.min(60, TARGET + (tahap - 1) * 3); }
  function teksMisi() {
    var th = 'Tahap ' + tahap + (TAHAP_MAKS ? '/' + TAHAP_MAKS : '') + ' • ';
    if (!misiMulai) return 'Bicara dengan ' + npcObj.nama + ' (tombol 💬 saat dekat)';
    if (bosKalah) return th + 'Bos tumbang!';
    if (bosMuncul) { var bb = musuh.filter(function (q) { return q.t.bos && !q.mati; })[0]; return th + 'Kalahkan ' + (bb ? bb.t.nama : 'bos') + '!'; }
    return th + String(C.misi.teks || 'Kalahkan monster').slice(0, 40) + ': ' + Math.min(kill, targetTahap()) + '/' + targetTahap();
  }
  function perbaruiHud() {
    $('hp-isi').style.width = Math.max(0, P.hp / P.hpMax * 100) + '%';
    $('en-isi').style.width = Math.max(0, P.en) + '%';
    $('xp-isi').style.width = Math.min(100, P.xp / P.xpNext * 100) + '%';
    $('lv').textContent = 'Lv ' + P.lv + ' • Peringkat ' + pangkat(P.lv); $('skor').textContent = 'Skor: ' + skor; $('misi').textContent = teksMisi();
  }
  function tampil(id, ya) { $(id).classList[ya ? 'remove' : 'add']('sembunyi'); }
  function kirimSkor() { try { console.log('NIKO_SKOR:' + Math.max(0, Math.floor(skor))); } catch (e) { } }

  // ---------- aksi pemain ----------
  function jarak(ax, az, bx, bz) { return Math.hypot(ax - bx, az - bz); }
  function serangPemain(baru) {
    if (status !== 'MAIN' || P.mati) return;
    if (!P.tanah && P.y > 0.6 && !P.terjun) { if (baru) { P.terjun = true; P.vy = -24; sfx('skill'); } return; }
    if (P.serangCd > 0 || P.hindarT > 0 || P.terjun) return;
    var W = P.sjn, mul = W.dmg * (P.combo === 2 ? 1.6 : 1);
    P.combo = P.comboT > 0 ? (P.combo % 3) + 1 : 1; mul = W.dmg * (P.combo === 3 ? 1.6 : 1);
    P.comboT = 0.9; P.serangCd = P.combo === 3 ? W.cd3 : W.cd; P.ayun = 0.28; sfx('serang');
    var fx = -Math.sin(P.hadap), fz = -Math.cos(P.hadap), kena = 0;
    if (W.jauh) { panah(fx, fz, mul); return; }
    musuh.forEach(function (e) {
      if (e.mati) return; var dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz), r = W.jangkau + e.t.ukuran * 0.8;
      if (d < r && (d < 1.2 || (dx * fx + dz * fz) / d > W.dot)) { lukai(e, P.dmg * mul, W.dorong * (P.combo === 3 ? 1.8 : 1)); kena++; }
    });
    if (kena) { P.en = Math.min(100, P.en + 6 * kena); }
    tebasan(P.x + fx * 1.6, 1.4, P.z + fz * 1.6, P.hadap, P.combo);
  }
  // busur: panah melesat, membidik musuh terdekat di depan
  function panah(fx, fz, mul) {
    var terdekat = null, jd = 1e9;
    musuh.forEach(function (e) { if (e.mati) return; var dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz); if (d < 26 && d < jd && (dx * fx + dz * fz) / (d || 1) > 0.7) { jd = d; terdekat = e; } });
    if (terdekat) { var dx = terdekat.x - P.x, dz = terdekat.z - P.z, d = Math.hypot(dx, dz) || 1; fx = dx / d; fz = dz / d; }
    var m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.1), new THREE.MeshBasicMaterial({ color: 0xfff1a8 }));
    m.position.set(P.x + fx * 1, 1.5 + P.y, P.z + fz * 1); m.rotation.y = Math.atan2(fx, fz); scene.add(m);
    anak.push({ mesh: m, vx: fx * 30, vz: fz * 30, umur: 1.0, dmg: P.dmg * mul });
  }
  function terjunMendarat() {
    P.terjun = false; sfx('kena'); getar(40); gelombang(P.x, P.z, 6, 0xffb347); partikel(P.x, 0.3, P.z, 16, 0xffd166);
    musuh.forEach(function (e) { if (!e.mati && jarak(e.x, e.z, P.x, P.z) < 6 + e.t.ukuran) lukai(e, P.dmg * 2.1 * SENJATA[senjataAktif].dmg, 9); });
  }
  function keahlian() {
    if (P.skillCd > 0 || P.en < 40 || status !== 'MAIN') return;
    P.en -= 40; P.skillCd = 3; P.ayun = 0.5; sfx('skill'); getar(30);
    musuh.forEach(function (e) { if (!e.mati && jarak(e.x, e.z, P.x, P.z) < 8 + e.t.ukuran) lukai(e, P.dmg * 2.6, 12); });
    gelombang(P.x, P.z, 8, 0xfff1a8);
  }
  function hindar() {
    if (P.hindarCd > 0 || status !== 'MAIN') return; P.hindarT = 0.28; P.kebal = 0.45; P.hindarCd = 0.9; sfx('hindar');
    var dx = masuk.x, dz = masuk.y, n = Math.hypot(dx, dz);
    if (n > 0.1) { var fx = -Math.sin(kamera.yaw), fz = -Math.cos(kamera.yaw), rx = Math.cos(kamera.yaw), rz = -Math.sin(kamera.yaw); P.dashX = fx * dz / n + rx * dx / n; P.dashZ = fz * dz / n + rz * dx / n; }
    else { P.dashX = -Math.sin(P.hadap); P.dashZ = -Math.cos(P.hadap); }
  }
  function lompat() { if (P.tanah && status === 'MAIN') { P.vy = 9.5; P.tanah = false; sfx('lompat'); } }
  function terdekatBicara() {
    var terbaik = null, bd = 4.5, kandidat = [npcObj, papanMisi], i, d;
    for (i = 0; i < warga.length; i++) if (warga[i].dialog || warga[i].aksi) kandidat.push(warga[i]);
    for (i = 0; i < kandidat.length; i++) { if (!kandidat[i]) continue; d = jarak(P.x, P.z, kandidat[i].x, kandidat[i].z); if (d < bd) { bd = d; terbaik = kandidat[i]; } }
    return terbaik;
  }
  function bicara() {
    if (status !== 'MAIN') return; var o = terdekatBicara(); if (!o) return;
    sfx('klik'); var teks, nama = o.nama;
    if (o === npcObj) {
      if (bosKalah) teks = npcObj.selesai;
      else { teks = npcObj.dialog[Math.min(npcBicara, npcObj.dialog.length - 1)]; npcBicara++; if (npcBicara >= npcObj.dialog.length) { if (!misiMulai) { misiMulai = true; P.hp = P.hpMax; P.en = 100; } npcBicara = npcObj.dialog.length - 1; } }
    } else if (o.papan) {
      teks = '📋 Misi Guild — ' + teksMisi() + '. Peringkatmu: ' + pangkat(P.lv) + ' (Lv ' + P.lv + '). Bos tumbang = naik tahap dan skor besar.';
    } else if (o.aksi === 'guild') {
      teks = 'Selamat datang di Guild Petualang! Peringkatmu sekarang ' + pangkat(P.lv) + '. Naik level untuk mencapai peringkat S. Papan misi ada di sebelah pintu.';
    } else if (o.aksi === 'heal') {
      if (healCd > 0) teks = 'Istirahatlah sebentar, aku perlu berdoa lagi (' + Math.ceil(healCd) + ' detik).';
      else { healCd = 20; P.hp = P.hpMax; P.en = 100; partikel(P.x, 1.5, P.z, 20, 0x9dff9d); gelombang(P.x, P.z, 4, 0x9dff9d); sfx('naik'); teks = 'Semoga cahaya melindungimu. Nyawa dan energimu pulih sepenuhnya!'; }
    } else { teks = o.dialog[o.di % o.dialog.length]; o.di++; }
    $('dialog-nama').textContent = nama; $('dialog-teks').textContent = teks; tampil('dialog', true); clearTimeout(bicara.t); bicara.t = setTimeout(function () { tampil('dialog', false); }, 4500); perbaruiHud();
  }

  function lukai(e, dmg, dorong) {
    if (e.mati) return; dmg = Math.round(dmg * rnd(0.9, 1.1)); e.hp -= dmg; kilat(e.m, 0xffffff);
    var dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz) || 1; var ks = e.t.bos ? 0.25 : 1; e.kx = dx / d * dorong * ks; e.kz = dz / d * dorong * ks; e.aba = 0; if (e.keadaan !== 'mati') e.keadaan = 'kejar';
    angkaDamage(e.x, e.m.tinggi + 0.6, e.z, '' + dmg, dmg > P.dmg * 1.3 ? 'kritis' : ''); sfx('kena'); partikel(e.x, 1.2, e.z, 4, e.t.elit ? 0xffd166 : warnaHex(e.t.warna));
    if (e.hp <= 0) matiMusuh(e);
  }
  function matiMusuh(e) {
    e.mati = 0.001; e.keadaan = 'mati'; kill++; skor += e.t.bos ? 500 * tahap : (10 + e.t.hp) * (e.t.elit ? 2 : 1); sfx('mati'); partikel(e.x, 1, e.z, e.t.bos ? 30 : 14, e.t.bos ? 0xffd166 : warnaHex(e.t.warna));
    var n = e.t.bos ? 8 : (e.t.elit ? 5 : 2); for (var i = 0; i < n; i++) jatuhOrb(e.x + rnd(-1, 1), e.z + rnd(-1, 1), i % 3 === 0 ? 'hp' : 'xp', e.t.bos ? 30 : 10 + e.t.hp * 0.2);
    if (e.t.bos) { bosKalah = true; setTimeout(function () { if (status !== 'MAIN') return; if (TAHAP_MAKS > 0 && tahap >= TAHAP_MAKS) akhir(true); else tahapBerikut(); }, 1800); }
    else if (kill >= targetTahap() && !bosMuncul) { bosMuncul = true; var b = munculMusuh(true); b.x = P.x - Math.sin(kamera.yaw) * 22; b.z = P.z - Math.cos(kamera.yaw) * 22; luarKota(b); b.m.akar.position.set(b.x, 0, b.z); angkaDamage(P.x, 3, P.z, '⚠ ' + b.t.nama + ' muncul!', 'kritis'); sfx('skill'); }
    perbaruiHud();
  }
  function tahapBerikut() {
    tahap++; kill = 0; bosMuncul = false; bosKalah = false; P.hp = Math.min(P.hpMax, P.hp + P.hpMax * 0.5); P.en = 100;
    angkaDamage(P.x, 3.4, P.z, 'TAHAP ' + tahap + '!', 'kritis'); sfx('naik'); gelombang(P.x, P.z, 7, 0xffd166); partikel(P.x, 1.5, P.z, 24, 0xffd166);
    for (var i = musuh.filter(function (q) { return !q.t.bos && !q.mati; }).length; i < JUMLAH; i++) munculMusuh(false);
    simpanProgres(); kirimSkor(); perbaruiHud();
  }
  function jatuhOrb(x, z, jenisOrb, nilai) {
    var m = new THREE.Mesh(new THREE.OctahedronGeometry(0.35), new THREE.MeshBasicMaterial({ color: jenisOrb === 'hp' ? 0xff5d73 : 0x7df9ff })); m.position.set(x, 0.8, z); scene.add(m);
    orbs.push({ mesh: m, x: x, z: z, jenis: jenisOrb, nilai: nilai, umur: 25, t: rng() * 6 });
  }
  function dapatXp(n) {
    P.xp += n; skor += Math.round(n);
    while (P.xp >= P.xpNext) { P.xp -= P.xpNext; P.lv++; P.xpNext = Math.round(P.xpNext * 1.45); P.hpMax += 20; P.hp = P.hpMax; P.dmg += 4; sfx('naik'); angkaDamage(P.x, 3.2, P.z, 'NAIK LEVEL ' + P.lv + '!', 'kritis'); gelombang(P.x, P.z, 5, 0x9dff9d); partikel(P.x, 1.5, P.z, 20, 0x9dff9d); kirimSkor(); simpanProgres(); }
  }
  function terluka(dmg) {
    if (P.kebal > 0 || status !== 'MAIN') return; P.hp -= dmg; P.kebal = 0.6; sfx('sakit'); getar(60); kilat(P.m, 0xff4444);
    angkaDamage(P.x, 3.2, P.z, '-' + Math.round(dmg), 'sakit'); $('darah').style.opacity = 0.55; setTimeout(function () { $('darah').style.opacity = 0; }, 160);
    if (P.hp <= 0) { P.hp = 0; P.mati = 0.001; setTimeout(function () { if (status === 'MAIN') akhir(false); }, 900); }
  }

  // ---------- efek visual ----------
  function tebasan(x, y, z, hadap, combo) {
    var m = new THREE.Mesh(new THREE.RingGeometry(1.0, 2.4, 20, 1, 0, 2.2), new THREE.MeshBasicMaterial({ color: combo === 3 ? 0xffd166 : 0xffffff, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.rotation.set(-Math.PI / 2 + (combo % 2 ? 0.4 : -0.4), hadap, 0); m.rotation.order = 'YXZ'; m.rotation.y = hadap + Math.PI; scene.add(m);
    efek.push({ mesh: m, t: 0, umur: 0.22, jenis: 'tebas' });
  }
  var kolam = [], partikelAktif = [], geoP = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  function partikel(x, y, z, n, wr) {
    for (var i = 0; i < n; i++) {
      var q = kolam.pop(); if (!q) { if (partikelAktif.length > 90) return; q = { mesh: new THREE.Mesh(geoP, new THREE.MeshBasicMaterial({ color: 0xffffff })) }; scene.add(q.mesh); }
      q.mesh.visible = true; q.mesh.material.color.setHex(wr); q.mesh.position.set(x, y, z); q.mesh.scale.setScalar(rnd(0.6, 1.3));
      q.vx = rnd(-4, 4); q.vy = rnd(2, 7); q.vz = rnd(-4, 4); q.umur = q.maks = rnd(0.35, 0.7); partikelAktif.push(q);
    }
  }
  function gelombang(x, z, r, wr) {
    var m = new THREE.Mesh(new THREE.RingGeometry(0.6, 1, 32), new THREE.MeshBasicMaterial({ color: wr, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.15, z); scene.add(m); efek.push({ mesh: m, t: 0, umur: 0.45, jenis: 'gel', r: r });
  }

  // ---------- pembaruan ----------
  function perbarui(dt) {
    waktu += dt;
    // pemain
    if (P.mati) { P.mati += dt; P.m.akar.rotation.x = Math.min(1.4, P.mati * 2.2); }
    else {
      var yaw = kamera.yaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
      var ix = masuk.x, iy = masuk.y, n = Math.hypot(ix, iy); if (n > 1) { ix /= n; iy /= n; }
      var dx = fx * iy + rx * ix, dz = fz * iy + rz * ix, lari = 6.2;
      if (P.hindarT > 0) { P.hindarT -= dt; P.vx = P.dashX * 19; P.vz = P.dashZ * 19; }
      else { P.vx = dx * lari; P.vz = dz * lari; }
      if (Math.hypot(dx, dz) > 0.1 || P.hindarT > 0) { var ta = Math.atan2(-(P.hindarT > 0 ? P.dashX : dx), -(P.hindarT > 0 ? P.dashZ : dz)); var sel = ((ta - P.hadap + Math.PI * 3) % (Math.PI * 2)) - Math.PI; P.hadap += sel * Math.min(1, dt * 14); }
      P.x += P.vx * dt; P.z += P.vz * dt; dorongKeluar(P, 0.6);
      P.vy -= 26 * dt; P.y += P.vy * dt; if (P.y <= 0) { P.y = 0; P.vy = 0; P.tanah = true; if (P.terjun) terjunMendarat(); }
      P.serangCd -= dt; P.comboT -= dt; P.hindarCd -= dt; P.skillCd -= dt; P.kebal -= dt; P.ayun -= dt;
      P.en = Math.min(100, P.en + 3 * dt);
      if (masuk.serang) serangPemain();
      // animasi
      var gerak = Math.hypot(P.vx, P.vz) > 0.5 && P.tanah; P.langkah += dt * (gerak ? 11 : 0); var ay = Math.sin(P.langkah) * (gerak ? 0.9 : 0);
      var M = P.m; M.kk.rotation.x = ay; M.kn.rotation.x = -ay; M.lk.rotation.x = -ay;
      M.rk.rotation.x = P.ayun > 0 ? -1.6 + (1 - P.ayun / 0.28) * 2.4 : ay;
      M.badan.rotation.z = P.kebal > 0.3 && P.hindarT > 0 ? 0.3 : 0;
    }
    P.m.akar.position.set(P.x, P.y, P.z); P.m.akar.rotation.y = P.hadap + Math.PI; terapkanKilat(P.m, dt);
    // NPC
    npcObj.m.akar.rotation.y = Math.atan2(P.x - npcObj.x, P.z - npcObj.z); npcObj.m.rk.rotation.x = Math.sin(waktu * 2) * 0.1;
    tampil('btn-bicara', !!terdekatBicara()); healCd = Math.max(0, healCd - dt); pulangCd = Math.max(0, pulangCd - dt); perbaruiWarga(dt);
    // musuh
    for (var i = musuh.length - 1; i >= 0; i--) {
      var e = musuh[i], t = e.t;
      if (e.mati) { e.mati += dt; e.m.akar.scale.setScalar(Math.max(0.01, 1 - e.mati * 1.6)); e.m.akar.rotation.y += dt * 8; if (e.mati > 0.65) { scene.remove(e.m.akar); e.bar.remove(); musuh.splice(i, 1); if (!bosMuncul && kill < targetTahap() + 3 && musuh.filter(function (q) { return !q.t.bos; }).length < JUMLAH) munculMusuh(false); } continue; }
      var jr = jarak(e.x, e.z, P.x, P.z), kec = t.kecepatan;
      if (!t.bos && jr > 60) { var a3 = rng() * 6.283; e.x = P.x + Math.cos(a3) * rnd(24, 34); e.z = P.z + Math.sin(a3) * rnd(24, 34); e.tujuanX = e.x; e.tujuanZ = e.z; e.keadaan = 'patroli'; e.tunggu = 1; jr = jarak(e.x, e.z, P.x, P.z); }
      e.x += e.kx * dt; e.z += e.kz * dt; e.kx *= Math.max(0, 1 - dt * 7); e.kz *= Math.max(0, 1 - dt * 7);
      var langkahE = false;
      if (e.keadaan === 'patroli') {
        e.tunggu -= dt; if (e.tunggu <= 0) { var a = Math.random() * 6.283, r = rnd(3, 9); e.tujuanX = e.x + Math.cos(a) * r; e.tujuanZ = e.z + Math.sin(a) * r; e.tunggu = rnd(2, 4); }
        var td = jarak(e.x, e.z, e.tujuanX, e.tujuanZ); if (td > 0.6) { gerakKe(e, e.tujuanX, e.tujuanZ, kec * 0.4, dt); langkahE = true; }
        if (jr < 13 && !P.mati) e.keadaan = 'kejar';
      } else if (e.keadaan === 'kejar') {
        var batas = t.pola === 'banting' ? 5.5 : t.pola === 'terjang' ? 11 : t.pola === 'panggil' ? 13 : (t.serang === 'jauh' ? 9 : 1.6 + t.ukuran * 0.9);
        if (jr > 32) e.keadaan = 'patroli';
        else if (jr > batas) { gerakKe(e, P.x, P.z, kec, dt); langkahE = true; } else hadapi(e, P.x, P.z, dt);
        e.cd -= dt; if (jr <= batas + 0.4 && e.cd <= 0 && !P.mati) { e.keadaan = 'bidik'; e.aba = t.pola === 'banting' ? 0.9 : 0.6; }
      } else if (e.keadaan === 'bidik') {
        hadapi(e, P.x, P.z, dt); e.aba -= dt; kilat(e.m, 0xff9a3c); e.m.akar.children[0].scale.setScalar(t.bentuk === 'slime' ? t.ukuran : t.ukuran * (1 + Math.max(0, 0.6 - e.aba) * 0.12));
        if (e.aba <= 0) {
          e.m.akar.children[0].scale.setScalar(t.ukuran);
          if (t.pola === 'banting') { gelombang(e.x, e.z, 8, 0xff8a3c); partikel(e.x, 0.4, e.z, 14, 0xffb347); sfx('kena'); getar(30); if (jr < 8 + t.ukuran && P.y < 1.2) terluka(t.serangan * mulDmg()); }
          else if (t.pola === 'terjang') { var tdx = P.x - e.x, tdz = P.z - e.z, td2 = Math.hypot(tdx, tdz) || 1; e.tjx = tdx / td2; e.tjz = tdz / td2; e.tj = 0.6; e.kenaT = false; e.keadaan = 'terjang'; sfx('hindar'); }
          else if (t.pola === 'panggil') { panggil(e); }
          else if (t.serang === 'jauh') { tembak(e); }
          else if (jr < 2.4 + t.ukuran * 1.0) { terluka(t.serangan * mulDmg()); }
          if (e.keadaan !== 'terjang') { e.keadaan = 'kejar'; e.cd = t.bos ? 1.2 : rnd(1.1, 1.8); }
        }
      }
      else if (e.keadaan === 'terjang') {
        e.x += e.tjx * 17 * dt; e.z += e.tjz * 17 * dt; e.hadap = Math.atan2(-e.tjx, -e.tjz); e.tj -= dt; langkahE = true; partikel(e.x, 0.3, e.z, 1, 0xdddddd);
        if (!e.kenaT && jr < 2.6 + t.ukuran * 0.7) { e.kenaT = true; terluka(t.serangan * mulDmg()); }
        if (e.tj <= 0) { e.keadaan = 'kejar'; e.cd = 1.5; }
      }
      // pisah antar musuh & pemain
      for (var j = 0; j < musuh.length; j++) { var q = musuh[j]; if (q === e || q.mati) continue; var qd = jarak(e.x, e.z, q.x, q.z), mn = (t.ukuran + q.t.ukuran) * 0.7; if (qd < mn && qd > 0.01) { e.x += (e.x - q.x) / qd * (mn - qd) * 0.5; e.z += (e.z - q.z) / qd * (mn - qd) * 0.5; } }
      var pd = jarak(e.x, e.z, P.x, P.z), pm = 0.9 + t.ukuran * 0.5; if (pd < pm && pd > 0.01 && !P.mati) { e.x += (e.x - P.x) / pd * (pm - pd) * 0.6; e.z += (e.z - P.z) / pd * (pm - pd) * 0.6; }
      // animasi
      e.lompatT += dt * (langkahE ? 9 : 3);
      if (t.bentuk === 'slime') { var s = 1 + Math.sin(e.lompatT) * 0.12; if (e.keadaan !== 'bidik') e.m.badan.scale.set(t.ukuran * (2 - s), t.ukuran * s, t.ukuran * (2 - s)); e.m.akar.position.y = langkahE ? Math.abs(Math.sin(e.lompatT * 0.5)) * 0.4 : 0; }
      else { var ay2 = langkahE ? Math.sin(e.lompatT) * 0.8 : 0; e.m.kk.rotation.x = ay2; e.m.kn.rotation.x = -ay2; e.m.lk.rotation.x = -ay2; e.m.rk.rotation.x = e.keadaan === 'bidik' ? -2 + (0.6 - e.aba) * 1.5 : ay2; }
      luarKota(e); e.m.akar.position.x = e.x; e.m.akar.position.z = e.z; e.m.akar.rotation.y = e.hadap + Math.PI; terapkanKilat(e.m, dt);
    }
    // panah pemain
    for (var ak = anak.length - 1; ak >= 0; ak--) {
      var an = anak[ak], hit = false; an.mesh.position.x += an.vx * dt; an.mesh.position.z += an.vz * dt; an.umur -= dt;
      for (var mi = 0; mi < musuh.length && !hit; mi++) { var me = musuh[mi]; if (!me.mati && jarak(an.mesh.position.x, an.mesh.position.z, me.x, me.z) < 1 + me.t.ukuran * 0.8) { lukai(me, an.dmg, SENJATA.busur.dorong); partikel(me.x, 1.2, me.z, 5, 0xfff1a8); hit = true; } }
      if (hit || an.umur <= 0) { scene.remove(an.mesh); anak.splice(ak, 1); }
    }
    // peluru musuh
    for (var k = peluru.length - 1; k >= 0; k--) {
      var p = peluru[k]; p.mesh.position.x += p.vx * dt; p.mesh.position.z += p.vz * dt; p.umur -= dt;
      if (dalamKota(p.mesh.position.x, p.mesh.position.z)) p.umur = 0;
      else if (jarak(p.mesh.position.x, p.mesh.position.z, P.x, P.z) < 1.1 && P.y < 2.2 && !P.mati) { terluka(p.dmg); p.umur = 0; }
      if (p.umur <= 0) { scene.remove(p.mesh); peluru.splice(k, 1); }
    }
    // orb
    for (var o = orbs.length - 1; o >= 0; o--) {
      var ob = orbs[o]; ob.umur -= dt; ob.t += dt; ob.mesh.rotation.y += dt * 3; ob.mesh.position.y = 0.8 + Math.sin(ob.t * 3) * 0.15;
      var od = jarak(ob.x, ob.z, P.x, P.z);
      if (od < 6 && !P.mati) { ob.x += (P.x - ob.x) / (od || 1) * 9 * dt; ob.z += (P.z - ob.z) / (od || 1) * 9 * dt; ob.mesh.position.x = ob.x; ob.mesh.position.z = ob.z; }
      if (od < 1.2 && !P.mati) { if (ob.jenis === 'hp') { P.hp = Math.min(P.hpMax, P.hp + ob.nilai * 0.6); angkaDamage(P.x, 3, P.z, '+' + Math.round(ob.nilai * 0.6) + ' HP', 'sembuh'); } else dapatXp(ob.nilai); sfx('ambil'); ob.umur = 0; }
      if (ob.umur <= 0) { scene.remove(ob.mesh); orbs.splice(o, 1); }
    }
    // partikel
    for (var pi = partikelAktif.length - 1; pi >= 0; pi--) {
      var q = partikelAktif[pi]; q.umur -= dt; q.vy -= 16 * dt; q.mesh.position.x += q.vx * dt; q.mesh.position.y = Math.max(0.05, q.mesh.position.y + q.vy * dt); q.mesh.position.z += q.vz * dt; q.mesh.scale.setScalar(Math.max(0.05, q.umur / q.maks));
      if (q.umur <= 0) { q.mesh.visible = false; kolam.push(q); partikelAktif.splice(pi, 1); }
    }
    // efek
    for (var f = efek.length - 1; f >= 0; f--) {
      var fe = efek[f]; fe.t += dt; var pr = fe.t / fe.umur;
      if (fe.jenis === 'tebas') { fe.mesh.material.opacity = 0.8 * (1 - pr); fe.mesh.scale.setScalar(1 + pr * 0.5); }
      else if (fe.jenis === 'gel') { fe.mesh.scale.setScalar(fe.r * pr + 0.5); fe.mesh.material.opacity = 0.8 * (1 - pr); }
      else if (fe.jenis === 'dmg') { var pp = proyeksi(new THREE.Vector3(fe.v.x, fe.v.y + pr * 1.6, fe.v.z)); if (pp) { fe.dom.style.transform = 'translate(' + pp.x + 'px,' + pp.y + 'px) translate(-50%,-50%)'; fe.dom.style.opacity = 1 - pr * pr; } else fe.dom.style.opacity = 0; }
      if (pr >= 1) { if (fe.mesh) scene.remove(fe.mesh); if (fe.dom) fe.dom.remove(); efek.splice(f, 1); }
    }
    perbaruiDunia(false); suasanaBiom(dt);
    // kamera
    kamera.yaw += (kamera.dyaw || 0); kamera.dyaw = 0;
    var cx = P.x + Math.sin(kamera.yaw) * Math.cos(kamera.pitch) * kamera.jarak, cy = P.y + 1.8 + Math.sin(kamera.pitch) * kamera.jarak, cz = P.z + Math.cos(kamera.yaw) * Math.cos(kamera.pitch) * kamera.jarak;
    camera.position.x += (cx - camera.position.x) * Math.min(1, dt * 10); camera.position.y += (Math.max(0.6, cy) - camera.position.y) * Math.min(1, dt * 10); camera.position.z += (cz - camera.position.z) * Math.min(1, dt * 10);
    camera.lookAt(P.x, P.y + 1.7, P.z);
    // bar musuh
    musuh.forEach(function (e2) {
      var pp2 = proyeksi(new THREE.Vector3(e2.x, e2.m.tinggi + 0.5, e2.z)), jr2 = jarak(e2.x, e2.z, P.x, P.z);
      if (!pp2 || jr2 > 30 || e2.mati) { e2.bar.style.display = 'none'; return; }
      e2.bar.style.display = 'block'; e2.bar.style.transform = 'translate(' + pp2.x + 'px,' + pp2.y + 'px) translate(-50%,-100%)'; e2.bar.querySelector('.isi div').style.width = Math.max(0, e2.hp / e2.hpMax * 100) + '%';
    });
    // tombol skill
    var sc = $('btn-skill'); sc.classList[P.skillCd > 0 || P.en < 40 ? 'add' : 'remove']('isi-cd'); $('btn-hindar').classList[P.hindarCd > 0 ? 'add' : 'remove']('isi-cd');
    perbaruiHud();
  }
  function perbaruiWarga(dt) {
    var jp = Math.hypot(P.x, P.z); kota.visible = jp < 120; if (!kota.visible) return;
    dummyT += dt; if (dummyAmp > 0) { dummyAmp = Math.max(0, dummyAmp - dt * 0.8); dummy.rotation.z = Math.sin(dummyT * 28) * dummyAmp; }
    warga.forEach(function (w) {
      var dP = jarak(w.x, w.z, P.x, P.z), M = w.m, gerak = false, tx, tz, d, sudutTujuan = null;
      M.akar.visible = dP < 75; if (dP >= 75) { hapusGel(w); return; }
      w.t += dt;
      if (w.peran === 'jalan') {
        if (w.tunggu > 0) w.tunggu -= dt;
        else {
          if (!w.tj) { w.tj = [w.zona.x0 + Math.random() * (w.zona.x1 - w.zona.x0), w.zona.z0 + Math.random() * (w.zona.z1 - w.zona.z0)]; w.tmr = 0; }
          tx = w.tj[0] - w.x; tz = w.tj[1] - w.z; d = Math.hypot(tx, tz); w.tmr += dt;
          if (d < 0.6 || w.tmr > 9) { w.tj = null; w.tunggu = 1.5 + Math.random() * 3; }
          else { w.x += tx / d * w.kec * dt; w.z += tz / d * w.kec * dt; sudutTujuan = Math.atan2(tx, tz); gerak = true; }
        }
      } else if (w.peran === 'patroli') {
        var rt = w.rute[w.ri % w.rute.length]; tx = rt[0] - w.x; tz = rt[1] - w.z; d = Math.hypot(tx, tz);
        if (d < 0.8) w.ri++; else { w.x += tx / d * w.kec * dt; w.z += tz / d * w.kec * dt; sudutTujuan = Math.atan2(tx, tz); gerak = true; }
      } else if (w.peran === 'lari') {
        w.sudut += w.kec * dt; var nx = w.pusat[0] + Math.cos(w.sudut) * w.rad, nz = w.pusat[1] + Math.sin(w.sudut) * w.rad;
        sudutTujuan = Math.atan2(nx - w.x, nz - w.z); w.x = nx; w.z = nz; gerak = true;
      } else if (w.peran === 'latih') {
        var ph = w.t % 1.8; if (ph < 0.35) { M.rk.rotation.x = -1.7 + (ph / 0.35) * 2.5; if (ph > 0.17 && !w.pukul) { w.pukul = true; dummyAmp = 0.28; sfx('serang'); } } else { M.rk.rotation.x = 0.2; w.pukul = false; }
      } else if (w.peran === 'jualan') {
        M.rk.rotation.x = w.gelSisa > 0 ? -2.3 + Math.sin(w.t * 7) * 0.5 : -0.25;
      }
      if (gerak) {
        dorongKeluar(w, 0.7); var ay = Math.sin(w.t * (w.peran === 'lari' ? 12 : 8)) * 0.8; M.kk.rotation.x = ay; M.kn.rotation.x = -ay; M.lk.rotation.x = -ay; M.rk.rotation.x = ay;
        var sel = ((sudutTujuan - w.ang + Math.PI * 3) % (Math.PI * 2)) - Math.PI; w.ang += sel * Math.min(1, dt * 8);
      } else {
        M.kk.rotation.x = M.kn.rotation.x = M.lk.rotation.x = 0;
        if (w.peran !== 'latih' && w.peran !== 'jualan') M.rk.rotation.x = Math.sin(w.t * 1.6) * 0.06;
        if (w.hadapPemain && dP < 7) { var sp = Math.atan2(P.x - w.x, P.z - w.z), sl = ((sp - w.ang + Math.PI * 3) % (Math.PI * 2)) - Math.PI; w.ang += sl * Math.min(1, dt * 6); }
      }
      M.akar.position.set(w.x, 0, w.z); M.akar.rotation.y = w.ang;
      // gelembung ucapan
      if (w.gel && dP < 16) { w.gelT -= dt; if (w.gelT <= 0) { w.gelT = 5 + Math.random() * 5; w.gelSisa = 3.2; if (!w.gelEl) { w.gelEl = dom('div', 'gelembung'); lapisan.appendChild(w.gelEl); } w.gelEl.textContent = w.gel[Math.floor(Math.random() * w.gel.length)]; } }
      if (w.gelSisa > 0 && w.gelEl) {
        w.gelSisa -= dt; var pp = proyeksi(new THREE.Vector3(w.x, w.tinggi + 0.5, w.z));
        if (pp && dP < 20) { w.gelEl.style.display = 'block'; w.gelEl.style.transform = 'translate(' + pp.x + 'px,' + pp.y + 'px) translate(-50%,-100%)'; } else w.gelEl.style.display = 'none';
      } else hapusGel(w);
    });
  }
  function hapusGel(w) { if (w.gelEl) w.gelEl.style.display = 'none'; w.gelSisa = 0; }
  function hadapi(e, x, z, dt) { var ta = Math.atan2(-(x - e.x), -(z - e.z)); var sel = ((ta - e.hadap + Math.PI * 3) % (Math.PI * 2)) - Math.PI; e.hadap += sel * Math.min(1, dt * 10); }
  function gerakKe(e, x, z, kec, dt) { var dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz) || 1; e.x += dx / d * kec * dt; e.z += dz / d * kec * dt; hadapi(e, x, z, dt); }
  function mulDmg() { return multMusuh * (1 + (tahap - 1) * 0.08); }
  function tembak(e) {
    var sudut = e.t.bos ? [-0.32, 0, 0.32] : [0], i;
    for (i = 0; i < sudut.length; i++) {
      var m = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), new THREE.MeshBasicMaterial({ color: warnaHex(e.t.warna) })); m.position.set(e.x, 1.6 * Math.min(e.t.ukuran, 2), e.z); scene.add(m);
      var dx = P.x - e.x, dz = P.z - e.z, d = Math.hypot(dx, dz) || 1, c = Math.cos(sudut[i]), sn = Math.sin(sudut[i]), ux = (dx * c - dz * sn) / d, uz = (dx * sn + dz * c) / d;
      peluru.push({ mesh: m, vx: ux * 13, vz: uz * 13, umur: 3, dmg: e.t.serangan * mulDmg() });
    }
  }
  function panggil(e) {
    sfx('skill'); gelombang(e.x, e.z, 5, 0xd946ef); partikel(e.x, 1, e.z, 12, 0xd946ef);
    if (musuh.filter(function (q) { return !q.t.bos && !q.mati; }).length >= 10) return;
    for (var i = 0; i < 2; i++) { var n = munculMusuh(false); n.x = e.x + rnd(-4, 4); n.z = e.z + rnd(-4, 4); n.keadaan = 'kejar'; n.m.akar.position.set(n.x, 0, n.z); }
  }

  // ---------- simpan progres & tantangan harian ----------
  var pilihPeta = DASAR_PETA, pilihSenjata = senjataAktif;
  function kunciSimpan() { return 'niko-rpg-sv-' + String(C.judul).slice(0, 30); }
  function muatProgres() { try { var v = JSON.parse(localStorage.getItem(kunciSimpan()) || 'null'); return v && v.lv > 0 ? v : null; } catch (e) { return null; } }
  function simpanProgres() {
    if (modeAktif === 'harian' || !P) return;
    try { localStorage.setItem(kunciSimpan(), JSON.stringify({ lv: P.lv, xp: Math.round(P.xp), xpNext: P.xpNext, hpMax: P.hpMax, dmg: P.dmg, peta: petaAktif, senjata: senjataAktif })); } catch (e) { }
  }
  function infoHarian() {
    var d = new Date(), tgl = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(), h = 0, i, str = tgl + C.judul;
    for (i = 0; i < str.length; i++) h = (Math.imul(h, 31) + str.charCodeAt(i)) | 0;
    var r = benih(h), pk = Object.keys(PETA), sk = Object.keys(SENJATA);
    return { tgl: tgl, seed: h, peta: pk[Math.floor(r() * pk.length)], senjata: sk[Math.floor(r() * sk.length)] };
  }
  // ---------- alur permainan ----------
  function mulai(mode) {
    modeAktif = (typeof mode === 'string') ? mode : 'baru'; multMusuh = 1; multBos = 1;
    var sv = modeAktif === 'lanjut' ? muatProgres() : null; if (modeAktif === 'lanjut' && !sv) modeAktif = 'baru';
    if (modeAktif === 'harian') { var h = infoHarian(); tanggal = h.tgl; rng = benih(h.seed); petaAktif = h.peta; senjataAktif = h.senjata; multMusuh = 1.2; multBos = 1.3; }
    else { rng = Math.random; petaAktif = sv && PETA[sv.peta] ? sv.peta : pilihPeta; senjataAktif = sv && SENJATA[sv.senjata] ? sv.senjata : pilihSenjata; }
    dunSeed = modeAktif === 'harian' ? infoHarian().seed : ((Math.random() * 1e9) | 0);
    reset(); bangunDunia();
    if (sv) { P.lv = sv.lv; P.xp = sv.xp || 0; P.xpNext = sv.xpNext || 40; P.hpMax = sv.hpMax || 100; P.hp = P.hpMax; P.dmg = sv.dmg || 16; musuh.forEach(function (e) { var k = 1 + (P.lv - 1) * 0.12; if (!e.t.bos) { e.hp = e.hpMax = e.t.hp * k; } }); perbaruiHud(); }
    status = 'MAIN'; tampil('layar-judul', false); tampil('layar-jeda', false); tampil('layar-akhir', false); tampil('dialog', false); sfx('klik'); terakhir = performance.now();
  }
  function akhir(menang) {
    status = menang ? 'MENANG' : 'KALAH'; kirimSkor(); tampil('layar-akhir', true); if (menang) simpanProgres();
    $('akhir-judul').textContent = menang ? 'KAMU MENANG!' : 'KAMU TUMBANG'; $('akhir-teks').textContent = 'Skor: ' + skor + '  •  Level ' + P.lv + '  •  Tahap ' + tahap + '  •  Musuh dikalahkan: ' + kill;
    try {
      var harian = modeAktif === 'harian', kunci = (harian ? 'niko-rpg-h-' + tanggal + '-' : 'niko-rpg-') + String(C.judul).slice(0, 30), ter = +localStorage.getItem(kunci) || 0;
      if (skor > ter) localStorage.setItem(kunci, skor); $('akhir-rekor').textContent = (harian ? 'Rekor tantangan hari ini: ' : 'Skor tertinggi: ') + Math.max(skor, ter);
    } catch (e) { $('akhir-rekor').textContent = ''; }
  }
  function jeda(ya) { if (ya && status === 'MAIN') { status = 'JEDA'; tampil('layar-jeda', true); } else if (!ya && status === 'JEDA') { status = 'MAIN'; tampil('layar-jeda', false); terakhir = performance.now(); } }
  var terakhir = performance.now();
  function putaran(now) {
    requestAnimationFrame(putaran);
    var dt = Math.min(0.05, (now - terakhir) / 1000); terakhir = now;
    if (status === 'MAIN') perbarui(dt);
    else if (status === 'JUDUL') { kamera.yaw += dt * 0.3; if (P) { camera.position.set(P.x + Math.sin(kamera.yaw) * 11, 5, P.z + Math.cos(kamera.yaw) * 11); camera.lookAt(P.x, 1.5, P.z); } }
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
  pasangTombol('btn-lompat', lompat); pasangTombol('btn-hindar', hindar); pasangTombol('btn-skill', keahlian); pasangTombol('btn-bicara', bicara);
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
      else if (t.identifier === cam.id) { kamera.dyaw = (kamera.dyaw || 0) - (t.clientX - cam.x) * 0.008; kamera.pitch = Math.max(0.05, Math.min(1.1, kamera.pitch + (t.clientY - cam.y) * 0.005)); cam.x = t.clientX; cam.y = t.clientY; }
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
  var tombolKeys = {};
  function hitungKeys() { masuk.x = (tombolKeys.KeyD || tombolKeys.ArrowRight ? 1 : 0) - (tombolKeys.KeyA || tombolKeys.ArrowLeft ? 1 : 0); masuk.y = (tombolKeys.KeyW || tombolKeys.ArrowUp ? 1 : 0) - (tombolKeys.KeyS || tombolKeys.ArrowDown ? 1 : 0); }
  window.addEventListener('keydown', function (e) {
    if (e.repeat) return; tombolKeys[e.code] = true; hitungKeys();
    if (e.code === 'Space') lompat(); if (e.code === 'KeyJ') { masuk.serang = true; serangPemain(true); } if (e.code === 'KeyK') keahlian(); if (e.code === 'ShiftLeft') hindar(); if (e.code === 'KeyE') bicara(); if (e.code === 'KeyQ') kamera.dyaw = 0.4; if (e.code === 'KeyR') kamera.dyaw = -0.4;
    if (e.code === 'Escape') jeda(status === 'MAIN');
  });
  window.addEventListener('keyup', function (e) { tombolKeys[e.code] = false; hitungKeys(); if (e.code === 'KeyJ') masuk.serang = false; });
  (function () {
    var b = dom('div', 'ikon'); b.id = 'btn-pulang'; b.textContent = '🏰'; b.title = 'Pulang ke kota'; $('atas-kanan').insertBefore(b, $('atas-kanan').firstChild);
    b.addEventListener('click', function () {
      if (status !== 'MAIN') return;
      if (bosMuncul && !bosKalah) { angkaDamage(P.x, 3, P.z, 'Tidak bisa pulang saat melawan bos!', 'sakit'); return; }
      if (pulangCd > 0) { angkaDamage(P.x, 3, P.z, 'Tunggu ' + Math.ceil(pulangCd) + ' detik', 'sakit'); return; }
      pulangCd = 10; P.x = 0; P.z = 33; P.y = 0; P.vy = 0; kamera.yaw = Math.PI; sfx('naik'); partikel(P.x, 1.5, P.z, 20, 0x9dc3ff); angkaDamage(P.x, 3, P.z, 'Tiba di ' + namaKota, 'kritis');
    });
  })();
  $('btn-mulai').addEventListener('click', function () { mulai('baru'); }); $('btn-ulang').addEventListener('click', function () { mulai(modeAktif); });
  // layar judul: pilih senjata & peta, lanjutkan, tantangan harian
  (function () {
    var st = document.createElement('style');
    st.textContent = '#layar-judul{gap:8px;overflow-y:auto;justify-content:safe center}.pilih{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;align-items:center;font-size:12px;color:#cbd5e1}.chip{padding:6px 10px;border-radius:999px;border:2px solid rgba(255,255,255,.35);background:rgba(255,255,255,.1);color:#fff;font-size:13px;cursor:pointer}.chip.on{border-color:#ffd166;background:rgba(255,209,102,.25)}.baris{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}#layar-judul .btn{padding:10px 18px;font-size:15px}.btn2{background:linear-gradient(#f59e0b,#b45309)!important}.btn3{background:linear-gradient(#10b981,#047857)!important}.kecil{font-size:11px;color:#9fb0d0}';
    document.head.appendChild(st);
    var j = $('layar-judul'), tombol = $('btn-mulai'), bs = dom('div', 'pilih'), bp = dom('div', 'pilih'), br = dom('div', 'baris'), hari = infoHarian(), kecil = dom('div', 'kecil');
    function chips(baris, label, daftar, ambil, pasang) {
      baris.appendChild(document.createTextNode(label));
      Object.keys(daftar).forEach(function (k) {
        var c = dom('button', 'chip' + (ambil() === k ? ' on' : '')); c.textContent = daftar[k].ikon + ' ' + daftar[k].nama;
        c.addEventListener('click', function () { sfx('klik'); pasang(k); Array.prototype.forEach.call(baris.querySelectorAll('.chip'), function (x) { x.classList.remove('on'); }); c.classList.add('on'); });
        baris.appendChild(c);
      });
    }
    chips(bs, 'Senjata:', SENJATA, function () { return pilihSenjata; }, function (k) { pilihSenjata = k; senjataAktif = k; reset(); });
    chips(bp, 'Peta:', PETA, function () { return pilihPeta; }, function (k) { pilihPeta = k; petaAktif = k; rng = Math.random; bangunDunia(); });
    tombol.textContent = '▶ MAIN BARU'; tombol.parentNode.insertBefore(bs, tombol); tombol.parentNode.insertBefore(bp, tombol);
    j.insertBefore(br, tombol); br.appendChild(tombol);
    var sv = muatProgres();
    if (sv) { var bl = dom('button', 'btn btn3'); bl.textContent = '⏩ LANJUTKAN (Lv ' + sv.lv + ')'; bl.addEventListener('click', function () { mulai('lanjut'); }); br.insertBefore(bl, tombol); }
    var bh = dom('button', 'btn btn2'); bh.textContent = '📅 TANTANGAN HARIAN'; bh.addEventListener('click', function () { mulai('harian'); }); br.appendChild(bh);
    kecil.textContent = 'Hari ini: peta ' + PETA[hari.peta].nama + ', senjata ' + SENJATA[hari.senjata].nama + ' (musuh lebih kuat, bos lebih tebal).'; j.appendChild(kecil);
  })();

  $('btn-lanjut').addEventListener('click', function () { sfx('klik'); jeda(false); }); $('btn-jeda').addEventListener('click', function () { jeda(true); });
  $('btn-suara').addEventListener('click', function () { sfxNyala = !sfxNyala; this.textContent = sfxNyala ? '🔊' : '🔇'; });
  document.addEventListener('visibilitychange', function () { if (document.hidden) jeda(true); });
  $('judul-teks').textContent = String(C.judul).slice(0, 40); $('deskripsi-teks').textContent = String(C.deskripsi).slice(0, 160);
  document.title = String(C.judul).slice(0, 40);

  bangunDunia(); reset(); requestAnimationFrame(putaran);
  window.NikoRPG = { keadaan: function () { return { tahap: tahap, chunk: Object.keys(chunks).length, biom: biomDi(P.x, P.z), status: status, hp: P.hp, lv: P.lv, kill: kill, skor: skor, x: P.x, z: P.z, y: P.y, musuh: musuh.length, bos: bosMuncul, misi: misiMulai, orb: orbs.length }; }, uji: { dalamKota: dalamKota, warga: function () { return warga; }, kota: function () { return kota; }, biomDi: biomDi, setTahap: function (n) { tahap = n; }, bosTahap: bosTahap, peluru: function () { return peluru; }, tahapBerikut: tahapBerikut, musuh: function () { return musuh; }, P: function () { return P; }, kamera: kamera, lukai: lukai, muncul: munculMusuh, dapatXp: dapatXp, anak: function () { return anak; }, partikel: function () { return partikelAktif.length; }, peta: function () { return petaAktif; }, senjata: function () { return senjataAktif; }, mode: function () { return modeAktif; }, harian: infoHarian } };
})();
