/* niko-avatar.js
 * Wajah AI di header chat. Memakai RobotFace (robot-expressions.js) yang sama dengan robot 3D.
 * - Wajah berubah sesuai nada jawaban: senang, serius, penasaran, bingung, semangat, lembut, dll.
 * - Mengangguk saat jawaban positif, menggeleng saat sedih atau ragu.
 * - Mulut bergerak saat jawaban dibacakan.
 * - Nada dan kecepatan suara ikut emosi (dipakai oleh bicara() di index.html).
 * - Bunyi kecil yang lembut saat jawaban selesai (bisa dimatikan di Pengaturan).
 * Semua dipanggil lewat window.NikoAvatar dan dibungkus try/catch di index.html,
 * jadi kalau file ini gagal dimuat, chat tetap jalan seperti biasa.
 */
(function () {
  'use strict';
  if (!window.RobotFace) return;
  var logo = document.querySelector('header .logo');
  if (!logo) return;

  function cfgOn(k) {
    try { var c = window.getCfg && window.getCfg(); return !c || c[k] !== false; } catch (e) { return true; }
  }

  var F = new window.RobotFace();
  var asli = logo.innerHTML;
  var vis = document.createElement('canvas');
  vis.width = 128; vis.height = 80;
  vis.setAttribute('aria-hidden', 'true');
  var vctx = vis.getContext('2d');
  var aktif = false, sibuk = false, tMikir = 0, tKetik = 0, emosiAkhir = 'smile_soft';
  var gerakDikurangi = false;
  try { gerakDikurangi = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  function pasang(on) {
    if (on === aktif) return;
    aktif = on;
    if (on) { logo.classList.add('wajah'); logo.textContent = ''; logo.appendChild(vis); F.set('smile_soft', { duration: .5 }); }
    else { logo.classList.remove('wajah'); logo.innerHTML = asli; }
  }

  // ---- gambar ulang ~20 kali per detik, berhenti saat aplikasi tidak terlihat
  var last = 0, acc = 0;
  function loop(t) {
    requestAnimationFrame(loop);
    var dt = (t - last) / 1000; last = t;
    if (!aktif || document.hidden) return;
    acc += dt;
    if (acc < 0.05) return;
    F.update(acc); acc = 0;
    vctx.clearRect(0, 0, 128, 80);
    vctx.drawImage(F.canvas, 0, 0, 128, 80);
  }
  requestAnimationFrame(loop);
  setInterval(function () { pasang(cfgOn('wajahAI')); }, 1000);

  // ---- emosi dari teks
  var POS = /^(happy|laughing|excited|grin|giggle|joyful|grateful|proud|victory|love|idea|wink|amazed|starstruck|hopeful)$/;
  var NEG = /^(sad|crying|sob|worried|apologetic|disappointed|confused|skeptical|suspicious|lonely|scared|nervous)$/;
  var SEDIH = /sedih|capek|lelah|stres|stress|galau|kecewa|kesepian|menangis|putus asa|takut|cemas/i;

  function bersih(t) { return String(t || '').replace(/```[\s\S]*?```/g, ' ').replace(/[#*`_>|]/g, ' ').replace(/\s+/g, ' ').trim(); }

  function pilihEmosi(teks, tanya) {
    var t = bersih(teks), cap = t.slice(0, 500);
    if (tanya && SEDIH.test(tanya)) return 'calm';           // pengguna sedang sedih: lembut
    var e = F.analyze(cap);
    if (e === 'smile_soft' && t.length > 350) e = 'calm';     // penjelasan panjang: tenang dan serius
    return e;
  }

  // ---- gerak kepala
  function gerak(e) {
    if (!aktif || gerakDikurangi || !vis.animate) return;
    var k;
    if (POS.test(e)) k = [{ transform: 'translateY(0)' }, { transform: 'translateY(4px)' }, { transform: 'translateY(-2px)' }, { transform: 'translateY(3px)' }, { transform: 'translateY(0)' }];
    else if (NEG.test(e)) k = [{ transform: 'translateX(0)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(0)' }];
    else return;
    try { vis.animate(k, { duration: 650, easing: 'ease-in-out' }); } catch (x) {}
  }

  // ---- bunyi kecil (dibuat dengan kode, tanpa berkas suara)
  var au = null;
  function bukaAudio() {
    try {
      au = au || new (window.AudioContext || window.webkitAudioContext)();
      if (au.state === 'suspended') au.resume();
    } catch (e) {}
  }
  function nada(f, t0, d, v) {
    var o = au.createOscillator(), g = au.createGain();
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(v, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    o.connect(g); g.connect(au.destination);
    o.start(t0); o.stop(t0 + d + 0.02);
  }
  function efek(e) {
    if (!cfgOn('efekSuara') || !au) return;
    try {
      var t = au.currentTime + 0.02;
      if (/^(idea|excited|victory|amazed|starstruck|proud)$/.test(e)) { nada(784, t, 0.18, 0.05); nada(1175, t + 0.1, 0.3, 0.05); }   // menemukan sesuatu yang menarik
      else if (NEG.test(e)) nada(392, t, 0.28, 0.035);
      else nada(880, t, 0.2, 0.035);                                                                                                // selesai menjelaskan
    } catch (x) {}
  }

  // ---- kolom ketik: wajah penasaran saat pengguna mengetik
  var box = document.getElementById('box');
  if (box) box.addEventListener('input', function () {
    if (!aktif || sibuk) return;
    clearTimeout(tKetik);
    F.set('curious', { duration: .4 });
    tKetik = setTimeout(function () { if (!sibuk) F.set('smile_soft', { duration: .6 }); }, 2500);
  });

  // ---- suara menurut emosi: [pola emosi, nada, kecepatan]
  //   marah = rendah dan tegas, ceria = tinggi dan cepat, sedih = rendah dan lambat,
  //   malu/cinta = lembut dan pelan, khawatir = tinggi dan terburu-buru, tenang = datar dan pelan.
  var PROSODI = [
    [/^(angry|furious|grumpy|annoyed|pouting|disgusted)$/, 0.90, 1.10],
    [/^(excited|victory|idea|amazed|starstruck|laughing|joyful|tearjoy)$/, 1.12, 1.10],
    [/^(happy|grin|giggle|grateful|proud|wink|playful|hopeful|silly|mischievous|smug)$/, 1.06, 1.04],
    [/^(sad|crying|sob|disappointed|lonely|apologetic|exhausted|tired|ko)$/, 0.92, 0.86],
    [/^(love|shy|kiss|embarrassed|dreamy)$/, 1.03, 0.90],
    [/^(worried|scared|terrified|nervous)$/, 1.08, 1.12],
    [/^(surprised|shocked|dizzy)$/, 1.10, 1.08],
    [/^(thinking|processing|curious|confused|suspicious|skeptical)$/, 1.02, 0.94],
    [/^(focused|determined|alert)$/, 1.00, 0.97],
    [/^(calm|peaceful|relieved)$/, 0.98, 0.92]
  ];
  function prosodi(e) {
    for (var i = 0; i < PROSODI.length; i++) if (PROSODI[i][0].test(e)) return { p: PROSODI[i][1], r: PROSODI[i][2] };
    return { p: 1, r: 1 };
  }

  window.NikoAvatar = {
    /** Pertanyaan terkirim, AI sedang berpikir. */
    mikir: function () {
      sibuk = true; clearTimeout(tKetik); clearTimeout(tMikir); bukaAudio();
      if (!aktif) return;
      F.set('thinking', { duration: .4 });
      tMikir = setTimeout(function () { if (sibuk) F.set('processing', { duration: .5 }); }, 5000);
    },
    /** Jawaban sudah tampil. */
    jawab: function (teks, tanya) {
      sibuk = false; clearTimeout(tMikir);
      var e = pilihEmosi(teks, tanya);
      emosiAkhir = e;
      efek(e);
      if (!aktif) return;
      F.set(e, { duration: .4, hold: 6, then: 'smile_soft' });
      gerak(e);
    },
    /** Jawaban gagal. */
    galat: function () {
      sibuk = false; clearTimeout(tMikir);
      efek('worried');
      if (!aktif) return;
      F.set('worried', { duration: .4, hold: 4, then: 'smile_soft' });
      gerak('worried');
    },
    /** Pengguna menghentikan jawaban. */
    reda: function () {
      sibuk = false; clearTimeout(tMikir);
      if (aktif) F.set('smile_soft', { duration: .5 });
    },
    /** Mulut bergerak selama jawaban dibacakan. */
    bicara: function (on, teks) {
      if (!aktif) return;
      if (on) F.say(bersih(teks).slice(0, 600), { emotion: true });
      else { F.stop(); F.set('smile_soft', { duration: .5 }); }
    },
    /** Pengali nada (p) dan kecepatan (r) suara menurut emosi teks. */
    suara: function (teks, tanya) { return prosodi(pilihEmosi(teks, tanya)); },
    /** Nama emosi dari sebuah teks (dipakai layar Teman untuk suara dan ekspresi per kalimat). */
    analisis: function (teks) { return pilihEmosi(teks, ''); },
    emosi: function () { return emosiAkhir; }
  };

  pasang(cfgOn('wajahAI'));
})();
