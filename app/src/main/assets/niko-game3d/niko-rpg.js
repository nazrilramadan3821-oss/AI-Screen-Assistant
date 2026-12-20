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
      kecepatan: angka(m.kecepatan, 3.4, 1, 7), ukuran: angka(m.ukuran, bos ? 2.2 : 1, 0.6, 3.5), bentuk: m.bentuk === 'slime' ? 'slime' : 'manusia', serang: m.serang === 'jauh' ? 'jauh' : 'dekat', bos: !!bos };
  }
  var TIPE = C.musuh.slice(0, 6).map(function (m) { return jenis(m, false); });
  var BOS = jenis(C.bos || D.bos, true);
  var TARGET = angka(C.misi && C.misi.target, 10, 3, 60), JUMLAH = angka(C.jumlahMusuh, 6, 2, 12);
  var T = C.tema;
  var RADIUS = 52;

  // ---------- elemen halaman ----------
  var $ = function (id) { return document.getElementById(id); };
  var kotak = $('game-container');
  var scene = new THREE.Scene();
  scene.background = new THREE.Color(warna(T.langit, '#8ecae6'));
  scene.fog = new THREE.Fog(warna(T.kabut, '#b7e0f2'), 28, 90);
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

  // ---------- dunia ----------
  function papanCatur() {
    var c = document.createElement('canvas'); c.width = c.height = 64; var g = c.getContext('2d');
    g.fillStyle = warna(T.tanah, '#6aa84f'); g.fillRect(0, 0, 64, 64); g.fillStyle = warna(T.tanah2, '#5b9444'); g.fillRect(0, 0, 32, 32); g.fillRect(32, 32, 32, 32);
    var t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(60, 60); t.magFilter = THREE.NearestFilter; return t;
  }
  var tanah = new THREE.Mesh(new THREE.CircleGeometry(RADIUS + 6, 48), new THREE.MeshLambertMaterial({ map: papanCatur() }));
  tanah.rotation.x = -Math.PI / 2; scene.add(tanah);
  var cincin = new THREE.Mesh(new THREE.RingGeometry(RADIUS, RADIUS + 1.2, 64), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
  cincin.rotation.x = -Math.PI / 2; cincin.position.y = 0.05; scene.add(cincin);
  var rnd = function (a, b) { return a + Math.random() * (b - a); };
  (function hias() {
    var n = 70, tr = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.35, 0.45, 2, 6), new THREE.MeshLambertMaterial({ color: warna(T.batang, '#7f5539') }), n);
    var mh = new THREE.InstancedMesh(new THREE.ConeGeometry(1.7, 4, 7), new THREE.MeshLambertMaterial({ color: warna(T.pohon, '#2d6a4f') }), n);
    var m = new THREE.Matrix4(), i, a, r, s;
    for (i = 0; i < n; i++) {
      a = Math.random() * 6.283; r = rnd(14, RADIUS - 2); s = rnd(0.8, 1.6);
      m.makeScale(s, s, s); m.setPosition(Math.cos(a) * r, s, Math.sin(a) * r); tr.setMatrixAt(i, m);
      m.makeScale(s, s, s); m.setPosition(Math.cos(a) * r, 2 * s + 1.6 * s, Math.sin(a) * r); mh.setMatrixAt(i, m);
    }
    scene.add(tr); scene.add(mh);
    var nb = 30, bt = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: warna(T.batu, '#8d99ae') }), nb);
    for (i = 0; i < nb; i++) { a = Math.random() * 6.283; r = rnd(10, RADIUS - 1); s = rnd(0.5, 1.4); m.makeScale(s, s * 0.7, s); m.setPosition(Math.cos(a) * r, s * 0.3, Math.sin(a) * r); bt.setMatrixAt(i, m); }
    scene.add(bt);
  })();

  // ---------- model karakter ----------
  var geoKotak = new THREE.BoxGeometry(1, 1, 1);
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
    if (senjata) { var p = bagian(rk, 0.1, 1.3, 0.1, senjata, 0, -0.9, 0.35); p.rotation.x = 1.2; }
    g.scale.setScalar(ukuran); var bay = bayangan(ukuran * 1.2); var luar = new THREE.Group(); luar.add(g); luar.add(bay);
    return { akar: luar, badan: body, lk: lk, rk: rk, kk: kk, kn: kn, tinggi: 2.7 * ukuran, bahan: [] };
  }
  function buatSlime(wr, ukuran) {
    var g = new THREE.Mesh(new THREE.SphereGeometry(0.9, 14, 10), new THREE.MeshLambertMaterial({ color: wr, transparent: true, opacity: 0.9 }));
    g.position.y = 0.8; g.scale.set(1, 0.8, 1);
    var mt = new THREE.Group(); mt.add(g);
    var m1 = bagian(mt, 0.14, 0.14, 0.05, 0x111111, -0.3, 1.0, 0.82), m2 = bagian(mt, 0.14, 0.14, 0.05, 0x111111, 0.3, 1.0, 0.82);
    mt.scale.setScalar(ukuran); var luar = new THREE.Group(); luar.add(mt); luar.add(bayangan(ukuran * 1.3));
    return { akar: luar, badan: mt, lk: null, rk: null, kk: null, kn: null, tinggi: 1.9 * ukuran, slime: true, bahan: [] };
  }
  function semuaBahan(obj) { var l = []; obj.traverse(function (o) { if (o.isMesh && o.material && o.material.color && o.geometry === geoKotak || (o.isMesh && o.geometry && o.geometry.type === 'SphereGeometry')) l.push(o.material); }); return l; }
  function kilat(model, warnaKilat) { model.kilatT = 0.18; model.kilatW = warnaKilat; }
  function terapkanKilat(model, dt) {
    if (!model.bahan.length) { model.bahan = semuaBahan(model.akar); model.asli = model.bahan.map(function (b) { return b.color.getHex(); }); }
    var aktif = model.kilatT > 0; if (aktif) model.kilatT -= dt;
    for (var i = 0; i < model.bahan.length; i++) { if (aktif) model.bahan[i].color.setHex(model.kilatW); else model.bahan[i].color.setHex(model.asli[i]); }
  }
  function warnaHex(s) { return new THREE.Color(s).getHex(); }

  // ---------- keadaan ----------
  var status = 'JUDUL', waktu = 0, skor = 0, kill = 0, bosMuncul = false, bosKalah = false, sfxNyala = true;
  var P, musuh = [], peluru = [], orbs = [], efek = [], npcObj = null, npcBicara = 0, misiMulai = false;
  var kamera = { yaw: Math.PI, pitch: 0.38, jarak: 9 };
  var masuk = { x: 0, y: 0, serang: false, lompat: false, hindar: false, skill: false };

  function reset() {
    musuh.forEach(function (e) { scene.remove(e.m.akar); }); peluru.forEach(function (p) { scene.remove(p.mesh); }); orbs.forEach(function (o) { scene.remove(o.mesh); }); efek.forEach(function (f) { scene.remove(f.mesh); });
    if (P) scene.remove(P.m.akar);
    musuh = []; peluru = []; orbs = []; efek = []; skor = 0; kill = 0; bosMuncul = false; bosKalah = false; misiMulai = false; npcBicara = 0;
    var pm = C.pemain, m = buatManusia(warnaHex(warna(pm.warna, '#3b82f6')), warnaHex(warna(pm.kulit, '#f1c27d')), 0x374151, warnaHex(warna(pm.senjata, '#e5e7eb')), 1, false);
    scene.add(m.akar);
    P = { m: m, x: 0, y: 0, z: 6, vy: 0, vx: 0, vz: 0, hadap: Math.PI, hp: 100, hpMax: 100, en: 100, lv: 1, xp: 0, xpNext: 40, dmg: 16, serangCd: 0, combo: 0, comboT: 0, ayun: 0, hindarT: 0, hindarCd: 0, kebal: 0, skillCd: 0, tanah: true, mati: 0, langkah: 0 };
    m.akar.position.set(P.x, 0, P.z);
    if (npcObj) scene.remove(npcObj.m.akar);
    var n = C.npc || D.npc, nm = buatManusia(warnaHex(warna(n.warna, '#e9c46a')), 0xf1c27d, 0x6b4f2a, 0x8b5a2b, 1, false);
    nm.akar.position.set(-4, 0, -2); nm.akar.rotation.y = 0.8; scene.add(nm.akar);
    npcObj = { m: nm, x: -4, z: -2, nama: String(n.nama || 'Penduduk').slice(0, 20), dialog: (Array.isArray(n.dialog) && n.dialog.length ? n.dialog : D.npc.dialog).slice(0, 6).map(function (s) { return String(s).slice(0, 120); }), selesai: String(n.selesai || D.npc.selesai).slice(0, 120) };
    for (var i = 0; i < JUMLAH; i++) munculMusuh(false);
    perbaruiHud();
  }

  function munculMusuh(bos) {
    var t = bos ? BOS : TIPE[Math.floor(Math.random() * TIPE.length)], a, r, x, z, tries = 0;
    do { a = Math.random() * 6.283; r = rnd(18, RADIUS - 4); x = Math.cos(a) * r; z = Math.sin(a) * r; tries++; } while (tries < 8 && Math.hypot(x - P.x, z - P.z) < 14);
    var skala = 1 + (P.lv - 1) * 0.12;
    var m = t.bentuk === 'slime' ? buatSlime(warnaHex(t.warna), t.ukuran) : buatManusia(warnaHex(t.warna), 0xd9b38c, 0x2b2b2b, t.serang === 'jauh' ? 0xb388ff : 0x9aa0a6, t.ukuran, bos);
    m.akar.position.set(x, 0, z); scene.add(m.akar);
    var e = { t: t, m: m, x: x, z: z, y: 0, vy: 0, hp: t.hp * (bos ? 1 : skala), hpMax: t.hp * (bos ? 1 : skala), keadaan: 'patroli', tujuanX: x, tujuanZ: z, tunggu: rnd(0.2, 2), aba: 0, cd: rnd(0.5, 1.5), kx: 0, kz: 0, mati: 0, hadap: 0, lompatT: Math.random() * 6, bar: dom('div', 'bar-musuh') };
    e.bar.innerHTML = '<span class="nama"></span><div class="isi"><div></div></div>'; e.bar.firstChild.textContent = t.nama + (bos ? ' ★' : '');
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
  function teksMisi() {
    if (bosKalah) return 'Misi selesai!';
    if (!misiMulai) return 'Bicara dengan ' + npcObj.nama + ' (tombol 💬 saat dekat)';
    if (bosMuncul) return 'Kalahkan ' + BOS.nama + '!';
    return String(C.misi.teks || 'Kalahkan monster').slice(0, 40) + ': ' + Math.min(kill, TARGET) + '/' + TARGET;
  }
  function perbaruiHud() {
    $('hp-isi').style.width = Math.max(0, P.hp / P.hpMax * 100) + '%';
    $('en-isi').style.width = Math.max(0, P.en) + '%';
    $('xp-isi').style.width = Math.min(100, P.xp / P.xpNext * 100) + '%';
    $('lv').textContent = 'Lv ' + P.lv; $('skor').textContent = 'Skor: ' + skor; $('misi').textContent = teksMisi();
  }
  function tampil(id, ya) { $(id).classList[ya ? 'remove' : 'add']('sembunyi'); }
  function kirimSkor() { try { console.log('NIKO_SKOR:' + Math.max(0, Math.floor(skor))); } catch (e) { } }

  // ---------- aksi pemain ----------
  function jarak(ax, az, bx, bz) { return Math.hypot(ax - bx, az - bz); }
  function serangPemain() {
    if (P.serangCd > 0 || P.hindarT > 0 || status !== 'MAIN') return;
    P.combo = P.comboT > 0 ? (P.combo % 3) + 1 : 1; P.comboT = 0.9; P.serangCd = P.combo === 3 ? 0.55 : 0.32; P.ayun = 0.28; sfx('serang');
    var fx = -Math.sin(P.hadap), fz = -Math.cos(P.hadap), kena = 0;
    musuh.forEach(function (e) {
      if (e.mati) return; var dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz), r = 3.4 + e.t.ukuran * 0.8;
      if (d < r && (d < 1.2 || (dx * fx + dz * fz) / d > 0.15)) { lukai(e, P.dmg * (P.combo === 3 ? 1.6 : 1), P.combo === 3 ? 9 : 5); kena++; }
    });
    if (kena) { P.en = Math.min(100, P.en + 6 * kena); }
    tebasan(P.x + fx * 1.6, 1.4, P.z + fz * 1.6, P.hadap, P.combo);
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
  function bicara() {
    if (status !== 'MAIN' || jarak(P.x, P.z, npcObj.x, npcObj.z) > 4.5) return;
    sfx('klik'); var teks;
    if (bosKalah) teks = npcObj.selesai;
    else { teks = npcObj.dialog[Math.min(npcBicara, npcObj.dialog.length - 1)]; npcBicara++; if (npcBicara >= npcObj.dialog.length) { if (!misiMulai) { misiMulai = true; P.hp = P.hpMax; P.en = 100; } npcBicara = npcObj.dialog.length - 1; } }
    $('dialog-nama').textContent = npcObj.nama; $('dialog-teks').textContent = teks; tampil('dialog', true); clearTimeout(bicara.t); bicara.t = setTimeout(function () { tampil('dialog', false); }, 4500); perbaruiHud();
  }

  function lukai(e, dmg, dorong) {
    if (e.mati) return; dmg = Math.round(dmg * rnd(0.9, 1.1)); e.hp -= dmg; kilat(e.m, 0xffffff);
    var dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz) || 1; var ks = e.t.bos ? 0.25 : 1; e.kx = dx / d * dorong * ks; e.kz = dz / d * dorong * ks; e.aba = 0; if (e.keadaan !== 'mati') e.keadaan = 'kejar';
    angkaDamage(e.x, e.m.tinggi + 0.6, e.z, '' + dmg, dmg > P.dmg * 1.3 ? 'kritis' : ''); sfx('kena');
    if (e.hp <= 0) matiMusuh(e);
  }
  function matiMusuh(e) {
    e.mati = 0.001; e.keadaan = 'mati'; kill++; skor += e.t.bos ? 500 : 10 + e.t.hp; sfx('mati');
    var n = e.t.bos ? 8 : 2; for (var i = 0; i < n; i++) jatuhOrb(e.x + rnd(-1, 1), e.z + rnd(-1, 1), i % 3 === 0 ? 'hp' : 'xp', e.t.bos ? 30 : 10 + e.t.hp * 0.2);
    if (e.t.bos) { bosKalah = true; setTimeout(function () { if (status === 'MAIN') akhir(true); }, 1800); }
    else if (kill >= TARGET && !bosMuncul && misiMulai !== null) { bosMuncul = true; var b = munculMusuh(true); b.x = P.x + 0; b.z = P.z - 22; b.m.akar.position.set(b.x, 0, b.z); angkaDamage(P.x, 3, P.z, '⚠ ' + BOS.nama + ' muncul!', 'kritis'); }
    perbaruiHud();
  }
  function jatuhOrb(x, z, jenisOrb, nilai) {
    var m = new THREE.Mesh(new THREE.OctahedronGeometry(0.35), new THREE.MeshBasicMaterial({ color: jenisOrb === 'hp' ? 0xff5d73 : 0x7df9ff })); m.position.set(x, 0.8, z); scene.add(m);
    orbs.push({ mesh: m, x: x, z: z, jenis: jenisOrb, nilai: nilai, umur: 25, t: Math.random() * 6 });
  }
  function dapatXp(n) {
    P.xp += n; skor += Math.round(n);
    while (P.xp >= P.xpNext) { P.xp -= P.xpNext; P.lv++; P.xpNext = Math.round(P.xpNext * 1.45); P.hpMax += 20; P.hp = P.hpMax; P.dmg += 4; sfx('naik'); angkaDamage(P.x, 3.2, P.z, 'NAIK LEVEL ' + P.lv + '!', 'kritis'); gelombang(P.x, P.z, 5, 0x9dff9d); kirimSkor(); }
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
      P.x += P.vx * dt; P.z += P.vz * dt;
      var rr = Math.hypot(P.x, P.z); if (rr > RADIUS - 1) { P.x *= (RADIUS - 1) / rr; P.z *= (RADIUS - 1) / rr; }
      P.vy -= 26 * dt; P.y += P.vy * dt; if (P.y <= 0) { P.y = 0; P.vy = 0; P.tanah = true; }
      P.serangCd -= dt; P.comboT -= dt; P.hindarCd -= dt; P.skillCd -= dt; P.kebal -= dt; P.ayun -= dt;
      P.en = Math.min(100, P.en + 3 * dt);
      if (masuk.serang) serangPemain();
      // animasi
      var gerak = Math.hypot(P.vx, P.vz) > 0.5 && P.tanah; P.langkah += dt * (gerak ? 11 : 0); var ay = Math.sin(P.langkah) * (gerak ? 0.9 : 0);
      var M = P.m; M.kk.rotation.x = ay; M.kn.rotation.x = -ay; M.lk.rotation.x = -ay;
      M.rk.rotation.x = P.ayun > 0 ? -1.6 + (1 - P.ayun / 0.28) * 2.4 : ay;
      M.badan.rotation.z = P.kebal > 0.3 && P.hindarT > 0 ? 0.3 : 0;
    }
    P.m.akar.position.set(P.x, P.y, P.z); P.m.akar.rotation.y = P.hadap; terapkanKilat(P.m, dt);
    // NPC
    npcObj.m.akar.rotation.y = Math.atan2(P.x - npcObj.x, P.z - npcObj.z); npcObj.m.rk.rotation.x = Math.sin(waktu * 2) * 0.1;
    var dekat = jarak(P.x, P.z, npcObj.x, npcObj.z) < 4.5; tampil('btn-bicara', dekat);
    // musuh
    for (var i = musuh.length - 1; i >= 0; i--) {
      var e = musuh[i], t = e.t;
      if (e.mati) { e.mati += dt; e.m.akar.scale.setScalar(Math.max(0.01, 1 - e.mati * 1.6)); e.m.akar.rotation.y += dt * 8; if (e.mati > 0.65) { scene.remove(e.m.akar); e.bar.remove(); musuh.splice(i, 1); if (!bosMuncul && kill < TARGET + 3 && musuh.filter(function (q) { return !q.t.bos; }).length < JUMLAH) munculMusuh(false); } continue; }
      var jr = jarak(e.x, e.z, P.x, P.z), kec = t.kecepatan * (e.t.bos ? 1 : 1);
      e.x += e.kx * dt; e.z += e.kz * dt; e.kx *= Math.max(0, 1 - dt * 7); e.kz *= Math.max(0, 1 - dt * 7);
      var langkahE = false;
      if (e.keadaan === 'patroli') {
        e.tunggu -= dt; if (e.tunggu <= 0) { var a = Math.random() * 6.283, r = rnd(3, 9); e.tujuanX = Math.max(-RADIUS + 3, Math.min(RADIUS - 3, e.x + Math.cos(a) * r)); e.tujuanZ = Math.max(-RADIUS + 3, Math.min(RADIUS - 3, e.z + Math.sin(a) * r)); e.tunggu = rnd(2, 4); }
        var td = jarak(e.x, e.z, e.tujuanX, e.tujuanZ); if (td > 0.6) { gerakKe(e, e.tujuanX, e.tujuanZ, kec * 0.4, dt); langkahE = true; }
        if (jr < 13 && !P.mati) e.keadaan = 'kejar';
      } else if (e.keadaan === 'kejar') {
        var batas = t.serang === 'jauh' ? 9 : 1.6 + t.ukuran * 0.9;
        if (jr > 32) e.keadaan = 'patroli';
        else if (jr > batas) { gerakKe(e, P.x, P.z, kec, dt); langkahE = true; } else hadapi(e, P.x, P.z, dt);
        e.cd -= dt; if (jr <= batas + 0.4 && e.cd <= 0 && !P.mati) { e.keadaan = 'bidik'; e.aba = 0.6; }
      } else if (e.keadaan === 'bidik') {
        hadapi(e, P.x, P.z, dt); e.aba -= dt; kilat(e.m, 0xff9a3c); e.m.akar.children[0].scale.setScalar(t.bentuk === 'slime' ? t.ukuran : t.ukuran * (1 + (0.6 - e.aba) * 0.12));
        if (e.aba <= 0) {
          e.m.akar.children[0].scale.setScalar(t.ukuran);
          if (t.serang === 'jauh') { tembak(e); }
          else if (jr < 2.4 + t.ukuran * 1.0) { terluka(t.serangan); }
          e.keadaan = 'kejar'; e.cd = t.bos ? 1.2 : rnd(1.1, 1.8);
        }
      }
      // pisah antar musuh & pemain
      for (var j = 0; j < musuh.length; j++) { var q = musuh[j]; if (q === e || q.mati) continue; var qd = jarak(e.x, e.z, q.x, q.z), mn = (t.ukuran + q.t.ukuran) * 0.7; if (qd < mn && qd > 0.01) { e.x += (e.x - q.x) / qd * (mn - qd) * 0.5; e.z += (e.z - q.z) / qd * (mn - qd) * 0.5; } }
      var pd = jarak(e.x, e.z, P.x, P.z), pm = 0.9 + t.ukuran * 0.5; if (pd < pm && pd > 0.01 && !P.mati) { e.x += (e.x - P.x) / pd * (pm - pd) * 0.6; e.z += (e.z - P.z) / pd * (pm - pd) * 0.6; }
      // animasi
      e.lompatT += dt * (langkahE ? 9 : 3);
      if (t.bentuk === 'slime') { var s = 1 + Math.sin(e.lompatT) * 0.12; if (e.keadaan !== 'bidik') e.m.badan.scale.set(t.ukuran * (2 - s), t.ukuran * s, t.ukuran * (2 - s)); e.m.akar.position.y = langkahE ? Math.abs(Math.sin(e.lompatT * 0.5)) * 0.4 : 0; }
      else { var ay2 = langkahE ? Math.sin(e.lompatT) * 0.8 : 0; e.m.kk.rotation.x = ay2; e.m.kn.rotation.x = -ay2; e.m.lk.rotation.x = -ay2; e.m.rk.rotation.x = e.keadaan === 'bidik' ? -2 + (0.6 - e.aba) * 1.5 : ay2; }
      e.m.akar.position.x = e.x; e.m.akar.position.z = e.z; e.m.akar.rotation.y = e.hadap; terapkanKilat(e.m, dt);
    }
    // peluru musuh
    for (var k = peluru.length - 1; k >= 0; k--) {
      var p = peluru[k]; p.mesh.position.x += p.vx * dt; p.mesh.position.z += p.vz * dt; p.umur -= dt;
      if (jarak(p.mesh.position.x, p.mesh.position.z, P.x, P.z) < 1.1 && P.y < 2.2 && !P.mati) { terluka(p.dmg); p.umur = 0; }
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
    // efek
    for (var f = efek.length - 1; f >= 0; f--) {
      var fe = efek[f]; fe.t += dt; var pr = fe.t / fe.umur;
      if (fe.jenis === 'tebas') { fe.mesh.material.opacity = 0.8 * (1 - pr); fe.mesh.scale.setScalar(1 + pr * 0.5); }
      else if (fe.jenis === 'gel') { fe.mesh.scale.setScalar(fe.r * pr + 0.5); fe.mesh.material.opacity = 0.8 * (1 - pr); }
      else if (fe.jenis === 'dmg') { var pp = proyeksi(new THREE.Vector3(fe.v.x, fe.v.y + pr * 1.6, fe.v.z)); if (pp) { fe.dom.style.transform = 'translate(' + pp.x + 'px,' + pp.y + 'px) translate(-50%,-50%)'; fe.dom.style.opacity = 1 - pr * pr; } else fe.dom.style.opacity = 0; }
      if (pr >= 1) { if (fe.mesh) scene.remove(fe.mesh); if (fe.dom) fe.dom.remove(); efek.splice(f, 1); }
    }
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
  function hadapi(e, x, z, dt) { var ta = Math.atan2(-(x - e.x), -(z - e.z)); var sel = ((ta - e.hadap + Math.PI * 3) % (Math.PI * 2)) - Math.PI; e.hadap += sel * Math.min(1, dt * 10); }
  function gerakKe(e, x, z, kec, dt) { var dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz) || 1; e.x += dx / d * kec * dt; e.z += dz / d * kec * dt; hadapi(e, x, z, dt); }
  function tembak(e) {
    var m = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), new THREE.MeshBasicMaterial({ color: warnaHex(e.t.warna) })); m.position.set(e.x, 1.6 * e.t.ukuran, e.z); scene.add(m);
    var dx = P.x - e.x, dz = P.z - e.z, d = Math.hypot(dx, dz) || 1; peluru.push({ mesh: m, vx: dx / d * 13, vz: dz / d * 13, umur: 3, dmg: e.t.serangan });
  }

  // ---------- alur permainan ----------
  function mulai() { reset(); status = 'MAIN'; tampil('layar-judul', false); tampil('layar-jeda', false); tampil('layar-akhir', false); tampil('dialog', false); sfx('klik'); terakhir = performance.now(); }
  function akhir(menang) {
    status = menang ? 'MENANG' : 'KALAH'; kirimSkor(); tampil('layar-akhir', true);
    $('akhir-judul').textContent = menang ? 'KAMU MENANG!' : 'KAMU TUMBANG'; $('akhir-teks').textContent = 'Skor: ' + skor + '  •  Level ' + P.lv + '  •  Musuh dikalahkan: ' + kill;
    try { var kunci = 'niko-rpg-' + String(C.judul).slice(0, 30), ter = +localStorage.getItem(kunci) || 0; if (skor > ter) localStorage.setItem(kunci, skor); $('akhir-rekor').textContent = 'Skor tertinggi: ' + Math.max(skor, ter); } catch (e) { $('akhir-rekor').textContent = ''; }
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
  pasangTombol('btn-serang', function () { masuk.serang = true; serangPemain(); }, function () { masuk.serang = false; });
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
    if (e.code === 'Space') lompat(); if (e.code === 'KeyJ') { masuk.serang = true; serangPemain(); } if (e.code === 'KeyK') keahlian(); if (e.code === 'ShiftLeft') hindar(); if (e.code === 'KeyE') bicara(); if (e.code === 'KeyQ') kamera.dyaw = 0.4; if (e.code === 'KeyR') kamera.dyaw = -0.4;
    if (e.code === 'Escape') jeda(status === 'MAIN');
  });
  window.addEventListener('keyup', function (e) { tombolKeys[e.code] = false; hitungKeys(); if (e.code === 'KeyJ') masuk.serang = false; });
  $('btn-mulai').addEventListener('click', mulai); $('btn-ulang').addEventListener('click', mulai);
  $('btn-lanjut').addEventListener('click', function () { sfx('klik'); jeda(false); }); $('btn-jeda').addEventListener('click', function () { jeda(true); });
  $('btn-suara').addEventListener('click', function () { sfxNyala = !sfxNyala; this.textContent = sfxNyala ? '🔊' : '🔇'; });
  document.addEventListener('visibilitychange', function () { if (document.hidden) jeda(true); });
  $('judul-teks').textContent = String(C.judul).slice(0, 40); $('deskripsi-teks').textContent = String(C.deskripsi).slice(0, 160);
  document.title = String(C.judul).slice(0, 40);

  reset(); requestAnimationFrame(putaran);
  window.NikoRPG = { keadaan: function () { return { status: status, hp: P.hp, lv: P.lv, kill: kill, skor: skor, x: P.x, z: P.z, y: P.y, musuh: musuh.length, bos: bosMuncul, misi: misiMulai, orb: orbs.length }; }, uji: { musuh: function () { return musuh; }, P: function () { return P; }, kamera: kamera, lukai: lukai } };
})();
