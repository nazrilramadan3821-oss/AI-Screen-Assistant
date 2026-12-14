/* niko-kamera.js
 * Layar Teman: maskot meniru ekspresi wajahmu lewat kamera depan.
 * - Wajib dinyalakan sendiri oleh pengguna (ada penjelasan privasi sebelum pertama kali).
 * - Gambar kamera hanya diproses di HP ini: tidak direkam, tidak disimpan, tidak dikirim ke mana pun.
 * - Pengenal wajah (MediaPipe FaceLandmarker) diunduh dari internet saat pertama kali dipakai, lalu disimpan cache.
 * - Kamera mati otomatis saat layar Teman ditutup atau aplikasi masuk latar belakang.
 * - Ekspresi: senyum, tertawa, sedih, marah, kaget, mengantuk. Kepala menoleh membuat mata maskot ikut melirik.
 * Dimuat SETELAH niko-teman.js.
 */
(function () {
  'use strict';
  var T = window.NikoTeman;
  if (!T) return;

  var MP = '0.10.14';
  var BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@' + MP;
  var MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
  var K_SETUJU = 'teman-kamera-ok';

  var EKS = {
    happy: ['happy', '😊 Senyum'], laughing: ['laughing', '😄 Tertawa'], sad: ['sad', '😢 Sedih'], angry: ['angry', '😠 Marah'],
    surprised: ['surprised', '😮 Kaget'], sleepy: ['sleepy', '😴 Mengantuk'], neutral: ['smile_soft', '😐 Biasa']
  };

  var kam = { on: false, memuat: false, stream: null, lm: null, timer: 0, tWaktu: -1, kandidat: '', sama: 0, aktif: '', tTerap: 0, pusat: null, tanpaWajah: 0, tMataTutup: 0 };

  // ================= gaya =================
  var st = document.createElement('style');
  st.textContent =
    '#tCam{position:absolute;right:16px;top:calc(env(safe-area-inset-top) + 66px);z-index:3;width:78px;height:104px;border-radius:16px;overflow:hidden;' +
      'border:2px solid var(--aura);background:#000;box-shadow:0 8px 24px rgba(0,0,0,.5)}' +
    '#tCam[hidden]{display:none}' +
    '#tCam video{width:100%;height:100%;object-fit:cover;transform:scaleX(-1);display:block}' +
    '#tCam .rec{position:absolute;left:6px;top:6px;width:9px;height:9px;border-radius:50%;background:#ff3b30;box-shadow:0 0 8px #ff3b30;animation:tRec 1.2s ease-in-out infinite}' +
    '#tCam .lbl{position:absolute;left:0;right:0;bottom:0;padding:3px 2px;text-align:center;font-size:10.5px;font-weight:700;background:rgba(0,0,0,.6);color:#fff}' +
    '#tKamera[aria-pressed="true"]{border-color:var(--aura);color:var(--aura)}' +
    '.t-kam p{font-size:13.5px;line-height:1.5;margin:6px 0}.t-kam p small{color:var(--mut)}' +
    '@keyframes tRec{0%,100%{opacity:1}50%{opacity:.35}}' +
    '@media (prefers-reduced-motion:reduce){#tCam .rec{animation:none}}';
  document.head.appendChild(st);

  // ================= elemen =================
  var cam = document.createElement('div');
  cam.id = 'tCam'; cam.hidden = true; cam.title = 'Ketuk untuk mematikan kamera';
  cam.innerHTML = '<video muted playsinline autoplay></video><i class="rec"></i><span class="lbl">…</span>';
  T.ov.appendChild(cam);
  var video = cam.querySelector('video'), lbl = cam.querySelector('.lbl');

  var pn = document.createElement('div');
  pn.className = 't-kam';
  pn.innerHTML =
    '<div class="t-ph"><b>Kamera ekspresi</b><button class="icon-btn" data-tutup aria-label="Tutup"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>' +
    '<p>Maskot akan meniru ekspresi wajahmu: senyum, sedih, marah, kaget, dan mengantuk. Kepalamu yang menoleh membuat matanya ikut melirik.</p>' +
    '<p><b>Privasi:</b> gambar kamera hanya diproses di HP ini. Tidak direkam, tidak disimpan, dan tidak dikirim ke mana pun. Kamera mati saat layar Teman ditutup.</p>' +
    '<p><small>Pertama kali, pengenal wajah (±4 MB) diunduh dari internet lalu disimpan. Setelah itu lebih cepat.</small></p>' +
    '<div class="t-chips"><button class="t-chip" id="tKamOk" aria-pressed="true">Nyalakan kamera</button><button class="t-chip" id="tKamBatal">Batal</button></div>';
  T.panelDaftar('kamera', pn);
  pn.querySelector('[data-tutup]').addEventListener('click', function () { T.panelTutup(); });
  pn.querySelector('#tKamBatal').addEventListener('click', function () { T.panelTutup(); });
  pn.querySelector('#tKamOk').addEventListener('click', function () {
    try { localStorage.setItem(K_SETUJU, '1'); } catch (e) {}
    T.panelTutup();
    kameraMulai();
  });

  var IKON = '<svg viewBox="0 0 24 24"><path d="M14.5 4h-5L8 6H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="12.5" r="3.5"/></svg>';
  var btn = T.tombol('tKamera', 'Kamera ekspresi', IKON, function () {
    if (kam.on || kam.memuat) { kameraMati('Kamera dimatikan.'); return; }
    var setuju = false;
    try { setuju = localStorage.getItem(K_SETUJU) === '1'; } catch (e) {}
    if (setuju) kameraMulai(); else T.panelToggle('kamera');
  });
  btn.setAttribute('aria-pressed', 'false');
  cam.addEventListener('click', function () { kameraMati('Kamera dimatikan.'); });

  // ================= izin dan pemuatan =================
  function izinKamera() {
    return new Promise(function (ok, gagal) {
      if (!(window.Android && typeof window.Android.mintaIzinKamera === 'function')) { ok(); return; }
      var t = setTimeout(function () { window.NikoKameraIzin = null; gagal(new Error('izin-waktu')); }, 30000);
      window.NikoKameraIzin = function (v) { clearTimeout(t); window.NikoKameraIzin = null; if (v) ok(); else gagal(new Error('izin-ditolak')); };
      window.Android.mintaIzinKamera();
    });
  }
  function muatLandmarker() {
    return import(BASE + '/vision_bundle.mjs').then(function (mod) {
      return mod.FilesetResolver.forVisionTasks(BASE + '/wasm').then(function (fs) {
        var opsi = function (delegasi) {
          return { baseOptions: { modelAssetPath: MODEL, delegate: delegasi }, runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true };
        };
        return mod.FaceLandmarker.createFromOptions(fs, opsi('GPU')).catch(function () {
          return mod.FaceLandmarker.createFromOptions(fs, opsi('CPU'));
        });
      });
    });
  }

  function pesanGalat(e) {
    var m = String(e && (e.message || e.name) || e);
    if (/izin-ditolak|NotAllowed|Permission/i.test(m)) return 'Izin kamera ditolak. Aktifkan di pengaturan HP, lalu coba lagi.';
    if (/izin-waktu/.test(m)) return 'Izin kamera belum dijawab. Coba lagi.';
    if (/NotFound|Overconstrained|NotReadable/i.test(m)) return 'Kamera depan tidak bisa dibuka (mungkin dipakai aplikasi lain).';
    return 'Pengenal wajah gagal dimuat. Pastikan internet menyala saat pertama kali, lalu coba lagi.';
  }

  async function kameraMulai() {
    if (kam.on || kam.memuat) return;
    kam.memuat = true;
    btn.setAttribute('aria-pressed', 'true');
    T.isiGelembung('Menyiapkan kamera…', true);
    T.setMood('Menyiapkan kamera…');
    try {
      await izinKamera();
      kam.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } }, audio: false });
      if (!kam.memuat) { kam.stream.getTracks().forEach(function (t) { t.stop(); }); return; }   // dimatikan selagi menunggu
      video.srcObject = kam.stream;
      try { await video.play(); } catch (e) {}
      cam.hidden = false; lbl.textContent = 'Memuat…';
      kam.lm = await muatLandmarker();
      if (!kam.memuat) { try { kam.lm.close(); } catch (e) {} kam.lm = null; return; }
    } catch (e) {
      kam.memuat = false;
      kameraMati(pesanGalat(e));
      return;
    }
    kam.memuat = false; kam.on = true;
    kam.tWaktu = -1; kam.kandidat = ''; kam.sama = 0; kam.aktif = ''; kam.pusat = null; kam.tanpaWajah = 0;
    T.setMood('Meniru kamu');
    T.isiGelembung('Kameranya nyala! Coba senyum, cemberut, atau kaget 😄', true);
    kam.timer = setInterval(putaran, 120);
  }

  function kameraMati(pesan) {
    clearInterval(kam.timer); kam.timer = 0;
    T.setCermin(null);
    var ada = kam.on || kam.memuat || kam.stream;
    kam.on = false; kam.memuat = false;
    if (kam.stream) { kam.stream.getTracks().forEach(function (t) { t.stop(); }); kam.stream = null; }
    try { video.srcObject = null; } catch (e) {}
    if (kam.lm) { try { kam.lm.close(); } catch (e) {} kam.lm = null; }
    cam.hidden = true;
    btn.setAttribute('aria-pressed', 'false');
    var mk = T.mk();
    if (mk) { mk.style.setProperty('--lx', '0px'); mk.style.setProperty('--ly', '0px'); }
    if (ada && T.status().terbuka) {
      T.setMood(T.moodAsli());
      if (pesan) T.isiGelembung(pesan, true);
    }
  }

  // ================= membaca ekspresi =================
  function skor(res) {
    var c = res && res.faceBlendshapes && res.faceBlendshapes[0];
    if (!c) return null;
    var daftar = c.categories || c, o = {};
    for (var i = 0; i < daftar.length; i++) o[daftar[i].categoryName || daftar[i].category_name] = daftar[i].score;
    return o;
  }
  function v(b, k) { return b[k] || 0; }
  /** Memilih ekspresi dari skor blendshape (0-1). Ambang ini perkiraan; bisa disetel bila kurang pas. */
  function pilih(b) {
    var senyum = (v(b, 'mouthSmileLeft') + v(b, 'mouthSmileRight')) / 2;
    var cemberut = (v(b, 'mouthFrownLeft') + v(b, 'mouthFrownRight')) / 2;
    var alisTurun = (v(b, 'browDownLeft') + v(b, 'browDownRight')) / 2;
    var alisDalam = v(b, 'browInnerUp');
    var rahang = v(b, 'jawOpen');
    var melotot = (v(b, 'eyeWideLeft') + v(b, 'eyeWideRight')) / 2;
    var kedip = (v(b, 'eyeBlinkLeft') + v(b, 'eyeBlinkRight')) / 2;
    var tekan = (v(b, 'mouthPressLeft') + v(b, 'mouthPressRight')) / 2;
    var cibir = (v(b, 'noseSneerLeft') + v(b, 'noseSneerRight')) / 2;
    if (rahang > 0.45 && (melotot > 0.3 || alisDalam > 0.4)) return 'surprised';
    if (senyum > 0.5 && rahang > 0.3) return 'laughing';
    if (senyum > 0.4) return 'happy';
    if (alisTurun > 0.45 && (cemberut > 0.15 || tekan > 0.2 || cibir > 0.2)) return 'angry';
    if ((cemberut > 0.25 && alisDalam > 0.2) || (alisDalam > 0.5 && senyum < 0.15)) return 'sad';
    if (kedip > 0.8) return 'sleepy';
    return 'neutral';
  }

  function bebas() {
    var s = T.status();
    return s.terbuka && !s.menjawab && !s.bicaraAktif && !s.micOn && !s.tidur;
  }
  function terapkanEkspresi(e) {
    kam.aktif = e; kam.tTerap = Date.now();
    lbl.textContent = EKS[e][1];
    T.setCermin(EKS[e][0]);
    if (!bebas()) return;                             // saat maskot menjawab atau bicara, emosi jawaban didahulukan
    T.terapkan(EKS[e][0], true);
    T.setMood('Meniru: ' + EKS[e][1].replace(/^\S+\s/, ''));
  }
  function mata(res) {
    var lm = res.faceLandmarks && res.faceLandmarks[0], mk = T.mk();
    if (!lm || !lm[1] || !mk || !bebas()) return;
    var h = lm[1];
    if (!kam.pusat) kam.pusat = { x: h.x, y: h.y };
    kam.pusat.x = kam.pusat.x * 0.98 + h.x * 0.02;
    kam.pusat.y = kam.pusat.y * 0.98 + h.y * 0.02;
    var lx = Math.max(-7, Math.min(7, (kam.pusat.x - h.x) * 50));   // kamera depan tidak dicerminkan: x dibalik
    var ly = Math.max(-5, Math.min(5, (h.y - kam.pusat.y) * 35));
    mk.style.setProperty('--lx', lx.toFixed(1) + 'px');
    mk.style.setProperty('--ly', ly.toFixed(1) + 'px');
  }

  function putaran() {
    if (!kam.on) return;
    if (!T.status().terbuka) { kameraMati(); return; }
    if (document.hidden || video.readyState < 2 || video.currentTime === kam.tWaktu) return;
    kam.tWaktu = video.currentTime;
    var res;
    try { res = kam.lm.detectForVideo(video, performance.now()); } catch (e) { return; }
    var b = skor(res);
    if (!b) {
      if (++kam.tanpaWajah > 12) lbl.textContent = 'Wajah tidak terlihat';
      return;
    }
    kam.tanpaWajah = 0;
    T.aktivitas();                                    // ada orang di depan layar: maskot tidak ikut tertidur
    var e = pilih(b);
    if (e === kam.kandidat) kam.sama++; else { kam.kandidat = e; kam.sama = 1; }
    if (kam.sama >= 3 && e !== kam.aktif) terapkanEkspresi(e);
    else if (kam.aktif && bebas() && Date.now() - kam.tTerap > 600) terapkanEkspresi(kam.aktif);   // pulihkan setelah jawaban selesai
    mata(res);
  }

  // ================= keamanan: kamera mati saat layar ditutup atau aplikasi ke latar belakang =================
  T.pada('tutup', function () { kameraMati(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden && (kam.on || kam.memuat)) kameraMati('Kamera dimatikan karena aplikasi ditutup.'); });
  window.addEventListener('pagehide', function () { kameraMati(); });

  window.NikoKamera = { pilih: pilih, skor: skor };   // dipakai untuk pengujian
})();
