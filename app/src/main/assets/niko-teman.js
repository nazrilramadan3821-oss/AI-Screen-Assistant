/* niko-teman.js
 * Mode teman: robot 3D besar melayang di tengah layar chat, dengan aura warna mengikuti emosi.
 *   marah = merah, ceria = kuning, sedih = biru, jatuh cinta/malu = merah muda,
 *   berpikir = ungu, khawatir = oranye, kaget = cyan terang, tenang = hijau kebiruan.
 * Memakai robot3d.html (iframe transparan) dan emosi dari NikoAvatar (niko-avatar.js).
 * Dimuat SETELAH niko-avatar.js. Semua dibungkus try/catch: kalau gagal, chat tetap jalan.
 * Bisa dimatikan di Pengaturan > "Robot melayang di tengah" (kunci cfg: modeTeman).
 */
(function () {
  'use strict';
  var app = document.querySelector('.app');
  if (!app || !window.NikoAvatar) return;

  function cfgOn() {
    try { var c = window.getCfg && window.getCfg(); return !c || c.modeTeman !== false; } catch (e) { return true; }
  }

  // ---- gaya
  var st = document.createElement('style');
  st.textContent =
    '@property --aura{syntax:"<color>";inherits:true;initial-value:#2dd4bf}' +
    '.app{isolation:isolate}' +
    '#teman{position:absolute;left:50%;top:15%;width:min(72%,320px);height:41%;transform:translateX(-50%);' +
      'z-index:-1;pointer-events:none;--aura:#2dd4bf;--napas:3.2s;transition:--aura .8s ease,opacity .5s}' +
    '#teman[hidden]{display:none}' +
    'body.teman .hero h1,body.teman .hero>p{visibility:hidden}' +
    '#teman.ramai{opacity:.6}' +
    '#teman .t-aura{position:absolute;inset:-14% -22%;border-radius:50%;' +
      'background:radial-gradient(closest-side,color-mix(in srgb,var(--aura) 78%,transparent) 0%,' +
      'color-mix(in srgb,var(--aura) 34%,transparent) 48%,transparent 100%);' +
      'filter:blur(14px);animation:tNapas var(--napas) ease-in-out infinite}' +
    '#teman .t-cincin{position:absolute;left:50%;top:50%;width:92%;aspect-ratio:1;border-radius:50%;' +
      'transform:translate(-50%,-50%);border:2px solid color-mix(in srgb,var(--aura) 70%,transparent);' +
      'box-shadow:0 0 36px var(--aura),inset 0 0 36px color-mix(in srgb,var(--aura) 55%,transparent);' +
      'opacity:.55;animation:tCincin var(--napas) ease-in-out infinite}' +
    '#teman .t-melayang{position:absolute;inset:0;animation:tMelayang 4.2s ease-in-out infinite}' +
    '#teman iframe{width:100%;height:100%;border:0;background:transparent;display:block}' +
    '#teman .t-bayang{position:absolute;left:50%;bottom:-3%;width:46%;height:16px;transform:translateX(-50%);' +
      'border-radius:50%;background:radial-gradient(closest-side,rgba(0,0,0,.45),transparent);' +
      'animation:tBayang 4.2s ease-in-out infinite}' +
    '@keyframes tMelayang{0%,100%{transform:translateY(8px)}50%{transform:translateY(-12px)}}' +
    '@keyframes tBayang{0%,100%{transform:translateX(-50%) scale(1);opacity:.9}50%{transform:translateX(-50%) scale(.72);opacity:.5}}' +
    '@keyframes tNapas{0%,100%{transform:scale(.94);opacity:.78}50%{transform:scale(1.08);opacity:1}}' +
    '@keyframes tCincin{0%,100%{transform:translate(-50%,-50%) scale(.97)}50%{transform:translate(-50%,-50%) scale(1.04)}}' +
    '#teman.bicara .t-aura{animation-duration:.55s}' +
    '@media (prefers-reduced-motion:reduce){#teman .t-aura,#teman .t-cincin,#teman .t-melayang,#teman .t-bayang{animation:none!important}}';
  document.head.appendChild(st);

  // ---- elemen
  var stage = document.createElement('div');
  stage.id = 'teman';
  stage.setAttribute('aria-hidden', 'true');
  stage.innerHTML = '<div class="t-aura"></div><div class="t-cincin"></div><div class="t-bayang"></div><div class="t-melayang"></div>';
  app.insertBefore(stage, app.firstChild);
  var kotak = stage.querySelector('.t-melayang');
  var frame = null, siap = false;

  // ---- emosi -> kelompok
  var KEL = [
    ['marah',  /^(angry|furious|grumpy|annoyed|pouting|disgusted)$/,                                         '#ff3b30', 0.7, 'tinju'],
    ['ceria',  /^(happy|laughing|excited|grin|giggle|joyful|grateful|proud|victory|wink|playful|silly|smug|tearjoy|hopeful|mischievous)$/, '#ffd60a', 1.6, 'hore'],
    ['sedih',  /^(sad|crying|sob|disappointed|lonely|apologetic|tired|exhausted|ko)$/,                       '#3b82f6', 4.2, 'sedih'],
    ['cinta',  /^(love|shy|kiss|embarrassed|dreamy)$/,                                                       '#ff5fa2', 2.4, 'malu'],
    ['pikir',  /^(thinking|processing|focused|curious|confused|suspicious|skeptical|scanning|glitch|deadpan|alert|speechless|determined)$/, '#a78bfa', 1.8, 'pikir'],
    ['takut',  /^(worried|scared|terrified|nervous)$/,                                                       '#ff9f0a', 1.0, 'geleng'],
    ['kaget',  /^(surprised|shocked|amazed|starstruck|idea|dizzy)$/,                                         '#22d3ee', 1.2, 'surprise']
  ];
  var TENANG = ['tenang', null, '#2dd4bf', 3.4, 'stand'];
  var HORE = ['hore', 'goyang', 'thumbs', 'nod', 'dance'];

  function kelompok(e) {
    for (var i = 0; i < KEL.length; i++) if (KEL[i][1].test(e)) return KEL[i];
    return TENANG;
  }

  var tBalik = 0, bicaraAktif = false, kini = null;

  function kirim(fn, a, b) {
    try { if (frame && siap && frame.contentWindow && frame.contentWindow[fn]) frame.contentWindow[fn](a, b); } catch (e) {}
  }

  function terapkan(e, opsi) {
    opsi = opsi || {};
    var k = kelompok(e);
    kini = { e: e, k: k };
    stage.style.setProperty('--aura', k[2]);
    stage.style.setProperty('--napas', k[3] + 's');
    stage.dataset.emosi = k[0];
    kirim('setFace', k === TENANG ? null : e);
    if (!opsi.tanpaPose) {
      var pose = k[0] === 'ceria' ? HORE[Math.floor(Math.random() * HORE.length)] : k[4];
      kirim('setPose', pose, 6);
    }
  }

  function jadwalBalik(ms) {
    clearTimeout(tBalik);
    tBalik = setTimeout(function () {
      if (bicaraAktif) { jadwalBalik(2000); return; }
      terapkan('smile_soft');
    }, ms);
  }

  // ---- pasang robot 3D
  function nyalakan(on) {
    stage.hidden = !on;
    document.body.classList.toggle('teman', !!on);
    window.NIKO_TEMAN_AKTIF = !!on;
    if (on && !frame) {
      frame = document.createElement('iframe');
      frame.title = 'Robot 3D';
      frame.tabIndex = -1;
      frame.addEventListener('load', function () {
        siap = true;
        terapkan(kini ? kini.e : 'smile_soft', { tanpaPose: true });
      });
      frame.src = 'robot3d.html';
      kotak.appendChild(frame);
    } else if (!on && frame) {
      siap = false;
      frame.remove();
      frame = null;
    }
  }

  // ---- bungkus NikoAvatar: emosi yang sama menggerakkan robot besar dan aura
  var A = window.NikoAvatar;
  function bungkus(nama, sesudah) {
    var asli = A[nama];
    A[nama] = function () {
      var r = asli.apply(A, arguments);
      try { if (!stage.hidden) sesudah.apply(null, arguments); } catch (e) {}
      return r;
    };
  }

  bungkus('mikir', function () {
    clearTimeout(tBalik);
    terapkan('thinking');
  });
  bungkus('jawab', function () {
    var e = A.emosi();
    terapkan(e);
    jadwalBalik(7000);
  });
  bungkus('galat', function () {
    terapkan('worried');
    jadwalBalik(5000);
  });
  bungkus('reda', function () {
    terapkan('smile_soft');
  });
  bungkus('bicara', function (on) {
    bicaraAktif = !!on;
    stage.classList.toggle('bicara', !!on);
    kirim('mulutSuara', !!on);
    if (!on) jadwalBalik(1500);
  });

  // ---- pengguna mengetik: robot penasaran
  var box = document.getElementById('box'), tKetik = 0;
  if (box) box.addEventListener('input', function () {
    if (stage.hidden || bicaraAktif) return;
    if (kini && kini.e === 'thinking') return;
    clearTimeout(tKetik);
    terapkan('curious', { tanpaPose: true });
    tKetik = setTimeout(function () { if (!bicaraAktif && kini && kini.e === 'curious') terapkan('smile_soft', { tanpaPose: true }); }, 2500);
  });

  // ---- cek setelan dan isi obrolan tiap detik
  var chat = document.getElementById('chat');
  function cek() {
    var on = cfgOn();
    if (on === stage.hidden) nyalakan(on);
    if (chat) stage.classList.toggle('ramai', !!chat.querySelector('.msg'));
  }
  setInterval(cek, 1000);
  nyalakan(cfgOn());
  cek();
})();
