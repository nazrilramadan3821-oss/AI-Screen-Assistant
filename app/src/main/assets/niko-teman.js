/* niko-teman.js
 * Layar "Teman": tombol robot di header membuka layar khusus ngobrol dengan robot 3D besar
 * yang melayang di tengah layar. Auranya berubah warna mengikuti emosi:
 *   marah = merah, ceria = kuning, sedih = biru, jatuh cinta/malu = merah muda,
 *   berpikir = ungu, khawatir = oranye, kaget = cyan, tenang = hijau kebiruan.
 * Obrolan memakai mesin chat yang sama dengan layar utama (kirim lewat #box dan #send),
 * emosinya dari NikoAvatar (niko-avatar.js). Dimuat SETELAH niko-avatar.js.
 * Semua dibungkus try/catch: kalau gagal, layar utama tetap jalan.
 */
(function () {
  'use strict';
  var A = window.NikoAvatar;
  var header = document.querySelector('header');
  var menuBtn = document.getElementById('menuBtn');
  var box = document.getElementById('box');
  var send = document.getElementById('send');
  var chat = document.getElementById('chat');
  if (!A || !header || !menuBtn || !box || !send || !chat) return;

  // ================= gaya =================
  var st = document.createElement('style');
  st.textContent =
    '@property --aura{syntax:"<color>";inherits:true;initial-value:#2dd4bf}' +
    '#temanBtn{position:relative}' +
    '#temanBtn::after{content:"";position:absolute;top:7px;right:7px;width:8px;height:8px;border-radius:50%;background:#2dd4bf;box-shadow:0 0 8px #2dd4bf}' +
    '#temanLayar{position:fixed;inset:0;z-index:35;display:flex;flex-direction:column;--aura:#2dd4bf;--napas:3.4s;' +
      'padding-top:env(safe-area-inset-top);transition:--aura .8s ease;' +
      'background:radial-gradient(120% 70% at 50% 38%,color-mix(in srgb,var(--aura) 22%,#060a14),#060a14 72%)}' +
    '#temanLayar[hidden]{display:none}' +
    '#temanLayar .t-atas{display:flex;align-items:center;gap:12px;padding:12px 16px}' +
    '#temanLayar .t-judul{flex:1;min-width:0;line-height:1.25}' +
    '#temanLayar .t-judul b{display:block;font-size:16px}' +
    '#temanLayar .t-judul small{color:var(--aura);font-size:12.5px;font-weight:700;transition:color .8s}' +
    '#temanLayar .t-panggung{position:relative;flex:1;min-height:0;display:grid;place-items:center}' +
    '#temanLayar .t-robot{position:relative;width:min(82vw,340px);height:min(100%,420px)}' +
    '.t-aura{position:absolute;inset:-12% -26%;border-radius:50%;' +
      'background:radial-gradient(closest-side,color-mix(in srgb,var(--aura) 80%,transparent) 0%,' +
      'color-mix(in srgb,var(--aura) 34%,transparent) 50%,transparent 100%);' +
      'filter:blur(14px);animation:tNapas var(--napas) ease-in-out infinite}' +
    '.t-cincin{position:absolute;left:50%;top:48%;width:88%;aspect-ratio:1;border-radius:50%;transform:translate(-50%,-50%);' +
      'border:2px solid color-mix(in srgb,var(--aura) 70%,transparent);' +
      'box-shadow:0 0 36px var(--aura),inset 0 0 36px color-mix(in srgb,var(--aura) 55%,transparent);' +
      'opacity:.55;animation:tCincin var(--napas) ease-in-out infinite}' +
    '.t-melayang{position:absolute;inset:0;animation:tMelayang 4.2s ease-in-out infinite}' +
    '.t-melayang iframe{width:100%;height:100%;border:0;background:transparent;display:block}' +
    '.t-bayang{position:absolute;left:50%;bottom:-2%;width:44%;height:16px;transform:translateX(-50%);border-radius:50%;' +
      'background:radial-gradient(closest-side,rgba(0,0,0,.5),transparent);animation:tBayang 4.2s ease-in-out infinite}' +
    '#temanLayar.bicara .t-aura{animation-duration:.55s}' +
    '#temanLayar .t-gelembung{margin:0 16px 10px;padding:12px 16px;max-height:24vh;overflow-y:auto;border-radius:20px;' +
      'background:color-mix(in srgb,var(--panel) 88%,transparent);border:1px solid color-mix(in srgb,var(--aura) 45%,var(--line));' +
      'white-space:pre-wrap;word-wrap:break-word;font-size:14.5px;line-height:1.5;transition:border-color .8s}' +
    '#temanLayar .t-gelembung.diam{color:var(--mut)}' +
    '#temanLayar .t-bawah{display:flex;align-items:flex-end;gap:8px;padding:6px 16px calc(14px + env(safe-area-inset-bottom))}' +
    '#temanLayar .t-input{flex:1;min-height:46px;max-height:110px;resize:none;padding:12px 16px;border-radius:24px;outline:0;' +
      'background:var(--panel);border:1px solid var(--line);color:var(--tx);font:inherit}' +
    '#temanLayar .t-input:focus{border-color:var(--aura)}' +
    '#temanLayar .t-tbl{width:46px;height:46px;border-radius:50%;display:grid;place-items:center;flex:none;background:var(--panel);border:1px solid var(--line)}' +
    '#temanLayar .t-tbl.kirim{background:var(--aura);border-color:transparent;color:#060a14}' +
    '#temanLayar .t-tbl.kirim:disabled{opacity:.4}' +
    '#temanLayar .t-tbl[aria-pressed="true"]{border-color:var(--aura);color:var(--aura)}' +
    '@keyframes tMelayang{0%,100%{transform:translateY(8px)}50%{transform:translateY(-14px)}}' +
    '@keyframes tBayang{0%,100%{transform:translateX(-50%) scale(1);opacity:.9}50%{transform:translateX(-50%) scale(.72);opacity:.5}}' +
    '@keyframes tNapas{0%,100%{transform:scale(.94);opacity:.78}50%{transform:scale(1.08);opacity:1}}' +
    '@keyframes tCincin{0%,100%{transform:translate(-50%,-50%) scale(.97)}50%{transform:translate(-50%,-50%) scale(1.04)}}' +
    '@media (prefers-reduced-motion:reduce){.t-aura,.t-cincin,.t-melayang,.t-bayang{animation:none!important}}';
  document.head.appendChild(st);

  // ================= tombol di header =================
  var btn = document.createElement('button');
  btn.className = 'icon-btn';
  btn.id = 'temanBtn';
  btn.setAttribute('aria-label', 'Ngobrol dengan robot');
  btn.innerHTML = '<svg viewBox="0 0 24 24"><rect x="5" y="8" width="14" height="11" rx="4"/><path d="M12 8V5M10 4h4M9 13.2v.6M15 13.2v.6M9.5 16.5c1.4.9 3.6.9 5 0M3 13v2M21 13v2"/></svg>';
  header.insertBefore(btn, menuBtn);

  // ================= layar teman =================
  var ov = document.createElement('div');
  ov.id = 'temanLayar';
  ov.hidden = true;
  ov.setAttribute('role', 'dialog');
  ov.setAttribute('aria-label', 'Ngobrol dengan robot');
  ov.innerHTML =
    '<div class="t-atas">' +
      '<button class="icon-btn" id="tKembali" aria-label="Kembali"><svg viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></svg></button>' +
      '<div class="t-judul"><b>Teman</b><small id="tMood">Tenang</small></div>' +
      '<button class="icon-btn" id="tSuara" aria-label="Bacakan jawaban" aria-pressed="false"><svg viewBox="0 0 24 24"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg></button>' +
    '</div>' +
    '<div class="t-panggung"><div class="t-robot">' +
      '<div class="t-aura"></div><div class="t-cincin"></div><div class="t-bayang"></div><div class="t-melayang"></div>' +
    '</div></div>' +
    '<div class="t-gelembung diam" id="tGelembung" role="status" aria-live="polite"></div>' +
    '<div class="t-bawah">' +
      '<button class="t-tbl" id="tMik" aria-label="Bicara"><svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button>' +
      '<textarea class="t-input" id="tInput" rows="1" placeholder="Ngobrol sama aku…" aria-label="Pesan"></textarea>' +
      '<button class="t-tbl kirim" id="tKirim" aria-label="Kirim" disabled><svg viewBox="0 0 24 24"><path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/></svg></button>' +
    '</div>';
  document.body.appendChild(ov);

  var kotak = ov.querySelector('.t-melayang');
  var gel = ov.querySelector('#tGelembung');
  var mood = ov.querySelector('#tMood');
  var inp = ov.querySelector('#tInput');
  var tKirim = ov.querySelector('#tKirim');
  var tSuara = ov.querySelector('#tSuara');
  var frame = null, siap = false, terbuka = false;

  // ================= emosi -> aura =================
  // [nama, pola emosi, warna aura, detik per napas, pose, label]
  var KEL = [
    ['marah', /^(angry|furious|grumpy|annoyed|pouting|disgusted)$/, '#ff3b30', 0.7, 'tinju', 'Marah'],
    ['ceria', /^(happy|laughing|excited|grin|giggle|joyful|grateful|proud|victory|wink|playful|silly|smug|tearjoy|hopeful|mischievous)$/, '#ffd60a', 1.6, 'hore', 'Ceria'],
    ['sedih', /^(sad|crying|sob|disappointed|lonely|apologetic|tired|exhausted|ko)$/, '#3b82f6', 4.2, 'sedih', 'Sedih'],
    ['cinta', /^(love|shy|kiss|embarrassed|dreamy)$/, '#ff5fa2', 2.4, 'malu', 'Malu-malu'],
    ['pikir', /^(thinking|processing|focused|curious|confused|suspicious|skeptical|scanning|glitch|deadpan|alert|speechless|determined)$/, '#a78bfa', 1.8, 'pikir', 'Berpikir'],
    ['takut', /^(worried|scared|terrified|nervous)$/, '#ff9f0a', 1.0, 'geleng', 'Khawatir'],
    ['kaget', /^(surprised|shocked|amazed|starstruck|idea|dizzy)$/, '#22d3ee', 1.2, 'surprise', 'Kaget']
  ];
  var TENANG = ['tenang', null, '#2dd4bf', 3.4, 'stand', 'Tenang'];
  var HORE = ['hore', 'goyang', 'thumbs', 'nod', 'dance'];
  var kini = null, tBalik = 0, bicaraAktif = false, tKetik = 0;

  function kelompok(e) {
    for (var i = 0; i < KEL.length; i++) if (KEL[i][1].test(e)) return KEL[i];
    return TENANG;
  }
  function kirimKeRobot(fn, a, b) {
    try { if (frame && siap && frame.contentWindow && frame.contentWindow[fn]) frame.contentWindow[fn](a, b); } catch (e) {}
  }
  function terapkan(e, tanpaPose) {
    var k = kelompok(e);
    kini = { e: e, k: k };
    ov.style.setProperty('--aura', k[2]);
    ov.style.setProperty('--napas', k[3] + 's');
    mood.textContent = k[5];
    kirimKeRobot('setFace', k === TENANG ? null : e);
    if (!tanpaPose) kirimKeRobot('setPose', k[0] === 'ceria' ? HORE[Math.floor(Math.random() * HORE.length)] : k[4], 6);
  }
  function jadwalBalik(ms) {
    clearTimeout(tBalik);
    tBalik = setTimeout(function () {
      if (bicaraAktif) { jadwalBalik(2000); return; }
      terapkan('smile_soft');
    }, ms);
  }

  // ================= teks gelembung =================
  function bersih(t) { return String(t || '').replace(/```[\s\S]*?```/g, ' [kode] ').replace(/[#*`_>|]/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim(); }
  function isiGelembung(t, diam) {
    gel.textContent = t;
    gel.classList.toggle('diam', !!diam);
    gel.scrollTop = 0;
  }
  function jawabanTerakhir() {
    var a = chat.querySelectorAll('.msg.ai');
    return a.length ? bersih(a[a.length - 1].textContent) : '';
  }
  // jawaban yang sedang mengalir di layar utama ikut tampil di gelembung
  var pengamat = new MutationObserver(function () {
    if (!terbuka) return;
    var t = jawabanTerakhir();
    if (t) isiGelembung(t, false);
  });

  // ================= buka / tutup =================
  function bacaSuara() { try { return !!window.getCfg().suara; } catch (e) { return false; } }
  function aturSuara(on) {
    try {
      var c = window.getCfg(); c.suara = !!on;
      localStorage.setItem('asisten-setelan', JSON.stringify(c));
    } catch (e) {}
    tSuara.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  function buka() {
    if (terbuka) return;
    terbuka = true;
    ov.hidden = false;
    try { sheetTutup(); } catch (e) {}
    tSuara.setAttribute('aria-pressed', bacaSuara() ? 'true' : 'false');
    frame = document.createElement('iframe');
    frame.title = 'Robot 3D';
    frame.tabIndex = -1;
    frame.addEventListener('load', function () { siap = true; terapkan(kini ? kini.e : 'smile_soft', true); });
    frame.src = 'robot3d.html';
    kotak.appendChild(frame);
    var t = jawabanTerakhir();
    if (t) isiGelembung(t, false);
    else isiGelembung('Hai! Aku siap ngobrol. Ketik atau tekan mikrofon ya.', true);
    terapkan('smile_soft', true);
    pengamat.observe(chat, { childList: true, subtree: true, characterData: true });
    setTimeout(function () { try { inp.focus({ preventScroll: true }); } catch (e) {} }, 300);
  }
  function sheetTutup() { var s = document.getElementById('sheet'); if (s) s.hidden = true; }
  function tutup() {
    if (!terbuka) return;
    terbuka = false;
    ov.hidden = true;
    pengamat.disconnect();
    clearTimeout(tBalik); clearTimeout(tKetik);
    siap = false;
    if (frame) { frame.remove(); frame = null; }
    inp.blur();
  }

  btn.addEventListener('click', buka);
  ov.querySelector('#tKembali').addEventListener('click', tutup);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && terbuka) tutup(); });
  tSuara.addEventListener('click', function () { aturSuara(!bacaSuara()); });

  // ================= kirim pesan lewat mesin chat utama =================
  function aturTinggi() {
    inp.style.height = 'auto';
    inp.style.height = Math.min(inp.scrollHeight, 110) + 'px';
    tKirim.disabled = !inp.value.trim();
  }
  function kirimPesan() {
    var t = inp.value.trim();
    if (!t) return;
    if (box.value.trim()) return;                    // pesan lain masih menunggu di layar utama
    box.value = t;
    box.dispatchEvent(new Event('input', { bubbles: true }));
    inp.value = '';
    aturTinggi();
    try { send.click(); } catch (e) {}
  }
  inp.addEventListener('input', function () {
    aturTinggi();
    if (bicaraAktif || (kini && kini.e === 'thinking')) return;
    clearTimeout(tKetik);
    terapkan('curious', true);
    tKetik = setTimeout(function () { if (!bicaraAktif && kini && kini.e === 'curious') terapkan('smile_soft', true); }, 2500);
  });
  inp.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); kirimPesan(); }
  });
  tKirim.addEventListener('click', kirimPesan);
  ov.querySelector('#tMik').addEventListener('click', function () {
    var mik = document.querySelector('.tool[data-aksi="Bicara"]');
    if (mik) mik.click();
  });

  // ================= ikut emosi dari NikoAvatar =================
  function bungkus(nama, sesudah) {
    var asli = A[nama];
    A[nama] = function () {
      var r = asli.apply(A, arguments);
      try { if (terbuka) sesudah.apply(null, arguments); } catch (e) {}
      return r;
    };
  }
  bungkus('mikir', function () {
    clearTimeout(tBalik);
    terapkan('thinking');
    if (!jawabanTerakhir()) isiGelembung('Hmm, aku pikir dulu ya…', true);
  });
  bungkus('jawab', function () {
    terapkan(A.emosi());
    var t = jawabanTerakhir();
    if (t) isiGelembung(t, false);
    jadwalBalik(7000);
  });
  bungkus('galat', function () {
    terapkan('worried');
    var t = jawabanTerakhir();
    if (t) isiGelembung(t, false);
    jadwalBalik(5000);
  });
  bungkus('reda', function () { terapkan('smile_soft'); });
  bungkus('bicara', function (on) {
    bicaraAktif = !!on;
    ov.classList.toggle('bicara', !!on);
    kirimKeRobot('mulutSuara', !!on);
    if (!on) jadwalBalik(1500);
  });
})();
