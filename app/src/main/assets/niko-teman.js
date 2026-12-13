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
    '#temanLayar .t-robot{position:relative;width:min(94vw,390px);height:min(100%,440px)}' +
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

  // ================= maskot 2D (gaya kartun, efek berbeda tiap emosi) =================
  var NAMA = ['tenang', 'ceria', 'marah', 'sedih', 'cinta', 'pikir', 'takut', 'kaget'];
  var css2 =
    '#temanLayar .t-melayang{display:grid;place-items:center}' +
    '#temanLayar[data-k="maskot"] .t-bayang,#temanLayar[data-k="maskot"] .t-cincin{display:none}' +
    '.mk{width:100%;height:auto;max-height:100%;overflow:visible;stroke:none}' +
    '.mk .pil{fill:#f6f7fb;stroke:var(--aura);stroke-width:12}' +
    '.mk .wj,.mk .fx,.mk .mb{opacity:0;transition:opacity .25s}' +
    '.mk .gerak{transform-box:fill-box;transform-origin:50% 100%}' +
    '.mk .mt{transform-box:fill-box;transform-origin:center;animation:tKedip 4.6s infinite}' +
    '.mk.bicara .mu{opacity:0}.mk.bicara .mb{opacity:1}' +
    '.mk .mb{transform-box:fill-box;transform-origin:center}' +
    '.mk.bicara .mb{animation:tMulut .26s ease-in-out infinite alternate}' +
    '.mk .bars{opacity:0;transition:opacity .3s}.mk.bicara .bars,.mk.dengar .bars{opacity:1}' +
    '.mk .br{transform-box:fill-box;transform-origin:center;animation:tBar .5s ease-in-out infinite alternate}' +
    '.mk .br:nth-child(2){animation-delay:.1s}.mk .br:nth-child(3){animation-delay:.2s}.mk .br:nth-child(4){animation-delay:.05s}' +
    '.mk .br:nth-child(5){animation-delay:.25s}.mk .br:nth-child(6){animation-delay:.15s}.mk .br:nth-child(7){animation-delay:.3s}' +
    '.mk .api{transform-box:fill-box;transform-origin:50% 100%;animation:tApi .32s ease-in-out infinite alternate}' +
    '.mk .uap{animation:tUap 1.8s ease-out infinite}.mk .uap.b{animation-delay:.9s}' +
    '.mk .kl{transform-box:fill-box;transform-origin:center;animation:tKilau 1.2s ease-in-out infinite}' +
    '.mk .kl.b{animation-delay:.4s}.mk .kl.c{animation-delay:.8s}' +
    '.mk .hati{animation:tHati 2.4s ease-out infinite}.mk .hati.b{animation-delay:.8s}.mk .hati.c{animation-delay:1.6s}' +
    '.mk .rg{animation:tHujan .8s linear infinite}.mk .rg.b{animation-delay:.27s}.mk .rg.c{animation-delay:.53s}' +
    '.mk .tetes{animation:tHujan 1.6s ease-in infinite}' +
    '.mk .tt{animation:tTitik 1.2s ease-in-out infinite}.mk .tt.b{animation-delay:.25s}.mk .tt.c{animation-delay:.5s}' +
    '.mk .tanya{transform-box:fill-box;transform-origin:center;animation:tNapas 1.8s ease-in-out infinite}' +
    '.mk .ledak{transform-box:fill-box;transform-origin:50% 100%;animation:tLedak .5s ease-out infinite alternate}' +
    '.mk[data-e="marah"] .gerak,.mk[data-e="takut"] .gerak{animation:tGetar .12s linear infinite}' +
    '.mk[data-e="ceria"] .gerak{animation:tLompat .8s ease-in-out infinite}' +
    '.mk[data-e="sedih"] .gerak{animation:tLunglai 3.4s ease-in-out infinite}' +
    '.mk[data-e="cinta"] .gerak{animation:tGoyang 2.2s ease-in-out infinite}' +
    '.mk[data-e="kaget"] .gerak{animation:tLompat .5s ease-out 2}' +
    '@keyframes tKedip{0%,92%,100%{transform:scaleY(1)}96%{transform:scaleY(.1)}}' +
    '@keyframes tMulut{from{transform:scaleY(.35)}to{transform:scaleY(1.1)}}' +
    '@keyframes tBar{from{transform:scaleY(.3)}to{transform:scaleY(1.7)}}' +
    '@keyframes tApi{from{transform:scale(.94,.88)}to{transform:scale(1.04,1.14)}}' +
    '@keyframes tUap{0%{transform:translateY(0) scale(.7);opacity:0}25%{opacity:.95}100%{transform:translateY(-30px) scale(1.3);opacity:0}}' +
    '@keyframes tKilau{0%,100%{transform:scale(.3) rotate(0);opacity:.2}50%{transform:scale(1.1) rotate(25deg);opacity:1}}' +
    '@keyframes tHati{0%{transform:translateY(14px) scale(.6);opacity:0}25%{opacity:1}100%{transform:translateY(-34px) scale(1);opacity:0}}' +
    '@keyframes tHujan{0%{transform:translateY(-6px);opacity:0}30%{opacity:1}100%{transform:translateY(24px);opacity:0}}' +
    '@keyframes tTitik{0%,100%{opacity:.25;transform:translateY(0)}50%{opacity:1;transform:translateY(-6px)}}' +
    '@keyframes tLedak{from{transform:scale(.8)}to{transform:scale(1.15)}}' +
    '@keyframes tGetar{0%{transform:translateX(-2.5px)}50%{transform:translateX(2.5px)}100%{transform:translateX(-2.5px)}}' +
    '@keyframes tLompat{0%,100%{transform:translateY(0) scale(1,1)}50%{transform:translateY(-16px) scale(.98,1.04)}}' +
    '@keyframes tLunglai{0%,100%{transform:translateY(0) scale(1,1)}50%{transform:translateY(7px) scale(1.03,.96)}}' +
    '@keyframes tGoyang{0%,100%{transform:rotate(-3deg)}50%{transform:rotate(3deg)}}' +
    '@media (prefers-reduced-motion:reduce){.mk *{animation:none!important}}';
  NAMA.forEach(function (n) {
    css2 += '.mk[data-e="' + n + '"] .wj-' + n + ',.mk[data-e="' + n + '"] .fx-' + n + '{opacity:1}';
  });
  var st2 = document.createElement('style');
  st2.textContent = css2;
  document.head.appendChild(st2);

  function maskotSVG() {
    var K = 'fill="none" stroke="#161a2b" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"';
    var mata = function (x, y, rx, ry) { return '<ellipse class="mt" cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="#161a2b"/>'; };
    var pipi = '<circle cx="92" cy="204" r="10" fill="#ff9db0" opacity=".55"/><circle cx="228" cy="204" r="10" fill="#ff9db0" opacity=".55"/>';
    var hati = 'M0 8C-18-4-14-18-6-16 -2-15 0-11 0-9 0-11 2-15 6-16 14-18 18-4 0 8Z';
    var bintang = 'M0-14 4-4 14 0 4 4 0 14-4 4-14 0-4-4Z';
    var o = '<svg class="mk" data-e="tenang" viewBox="0 0 320 300" aria-hidden="true">';
    o += '<ellipse cx="160" cy="268" rx="78" ry="9" fill="rgba(0,0,0,.38)"/>';
    o += '<g class="gerak">';
    // efek di sekitar badan
    o += '<g class="fx fx-marah"><g class="api"><polygon points="72,118 80,72 98,102 112,50 130,100 148,36 166,98 184,46 200,102 216,58 228,106 246,80 250,120" fill="#ff4d1f"/>' +
         '<polygon points="102,118 118,86 132,110 148,68 164,110 180,80 194,114" fill="#ffb703"/></g>' +
         '<g class="uap"><circle cx="40" cy="122" r="16" fill="#d5d9e4"/><circle cx="56" cy="106" r="12" fill="#d5d9e4"/></g>' +
         '<g class="uap b"><circle cx="280" cy="122" r="16" fill="#d5d9e4"/><circle cx="264" cy="106" r="12" fill="#d5d9e4"/></g></g>';
    o += '<g class="fx fx-ceria">' +
         '<g transform="translate(58 92)"><path class="kl" d="' + bintang + '" fill="#ffd60a"/></g>' +
         '<g transform="translate(268 84) scale(1.2)"><path class="kl b" d="' + bintang + '" fill="#ffd60a"/></g>' +
         '<g transform="translate(236 46)"><path class="kl c" d="' + bintang + '" fill="#ffe680"/></g>' +
         '<g transform="translate(86 50) scale(.8)"><path class="kl c" d="' + bintang + '" fill="#ffe680"/></g></g>';
    o += '<g class="fx fx-sedih"><ellipse cx="160" cy="86" rx="64" ry="22" fill="#7f95c7"/><circle cx="130" cy="78" r="24" fill="#7f95c7"/><circle cx="172" cy="68" r="28" fill="#7f95c7"/>' +
         '<path class="rg" d="M128 112v14" stroke="#5aa9ff" stroke-width="5" stroke-linecap="round"/>' +
         '<path class="rg b" d="M160 112v14" stroke="#5aa9ff" stroke-width="5" stroke-linecap="round"/>' +
         '<path class="rg c" d="M192 112v14" stroke="#5aa9ff" stroke-width="5" stroke-linecap="round"/></g>';
    o += '<g class="fx fx-cinta">' +
         '<g transform="translate(70 100)"><path class="hati" d="' + hati + '" fill="#ff5fa2"/></g>' +
         '<g transform="translate(252 92) scale(1.2)"><path class="hati b" d="' + hati + '" fill="#ff5fa2"/></g>' +
         '<g transform="translate(160 76) scale(.9)"><path class="hati c" d="' + hati + '" fill="#ff8fc2"/></g></g>';
    o += '<g class="fx fx-pikir"><text class="tanya" x="236" y="88" font-size="56" font-weight="800" fill="#a78bfa" font-family="sans-serif">?</text>' +
         '<circle class="tt" cx="62" cy="96" r="6" fill="#a78bfa"/><circle class="tt b" cx="82" cy="88" r="7" fill="#a78bfa"/><circle class="tt c" cx="104" cy="78" r="8" fill="#a78bfa"/></g>';
    o += '<g class="fx fx-kaget"><g class="ledak"><path d="M160 100V60M108 108L88 74M212 108L232 74" fill="none" stroke="#22d3ee" stroke-width="9" stroke-linecap="round"/></g></g>';
    // badan
    o += '<rect class="pil" x="45" y="110" width="230" height="140" rx="70"/>';
    o += '<path d="M76 142q14-16 40-18" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".85"/>';
    // wajah
    o += '<g class="wj wj-tenang">' + mata(120, 178, 10, 13) + mata(200, 178, 10, 13) + '<path class="mu" d="M146 206q14 11 28 0" ' + K + '/></g>';
    o += '<g class="wj wj-ceria"><path class="mt" d="M106 186q14-22 28 0" ' + K + '/><path class="mt" d="M186 186q14-22 28 0" ' + K + '/>' +
         '<path class="mu" d="M138 198q22 34 44 0z" fill="#161a2b" stroke="#161a2b" stroke-width="5" stroke-linejoin="round"/><ellipse class="mu" cx="160" cy="214" rx="10" ry="6" fill="#ff7a90"/>' + pipi + '</g>';
    o += '<g class="wj wj-marah">' + mata(122, 186, 9, 10) + mata(198, 186, 9, 10) +
         '<path d="M100 158L138 176M220 158L182 176" ' + K.replace('7"', '8"') + '/><path class="mu" d="M142 216q18-16 36 0" ' + K + '/></g>';
    o += '<g class="wj wj-sedih">' + mata(120, 186, 9, 12) + mata(200, 186, 9, 12) +
         '<path d="M102 172L134 158M218 172L186 158" ' + K.replace('7"', '6"') + '/><path class="mu" d="M146 216q14-12 28 0" ' + K + '/>' +
         '<path class="tetes" d="M206 200q-8 14 0 20q8-6 0-20z" fill="#5aa9ff"/></g>';
    o += '<g class="wj wj-cinta"><g transform="translate(120 178) scale(1.15)"><path d="' + hati + '" fill="#ff4d8d"/></g><g transform="translate(200 178) scale(1.15)"><path d="' + hati + '" fill="#ff4d8d"/></g>' +
         '<path class="mu" d="M146 204q14 12 28 0" ' + K + '/>' + pipi + '</g>';
    o += '<g class="wj wj-pikir">' + mata(128, 174, 9, 12) + mata(208, 174, 9, 12) +
         '<path class="mu" d="M148 210q10-4 24-1" ' + K + '/><path d="M192 150q14-8 28-2" ' + K.replace('7"', '6"') + '/></g>';
    o += '<g class="wj wj-takut"><circle class="mt" cx="120" cy="180" r="13" fill="#fff" stroke="#161a2b" stroke-width="5"/><circle cx="122" cy="182" r="5" fill="#161a2b"/>' +
         '<circle class="mt" cx="200" cy="180" r="13" fill="#fff" stroke="#161a2b" stroke-width="5"/><circle cx="202" cy="182" r="5" fill="#161a2b"/>' +
         '<path d="M104 160L132 152M216 160L188 152" ' + K.replace('7"', '6"') + '/><path class="mu" d="M140 212q7-9 14 0t14 0t14 0" ' + K.replace('7"', '6"') + '/>' +
         '<path class="tetes" d="M244 150q-9 16 0 22q9-6 0-22z" fill="#8fd3ff"/></g>';
    o += '<g class="wj wj-kaget">' + mata(120, 178, 11, 16) + mata(200, 178, 11, 16) + '<ellipse class="mu" cx="160" cy="214" rx="10" ry="13" fill="#161a2b"/></g>';
    o += '<g class="mb"><ellipse cx="160" cy="208" rx="15" ry="11" fill="#161a2b"/></g>';
    o += '</g>';
    // batang suara
    o += '<g class="bars" transform="translate(160 289)">';
    for (var i = 0; i < 7; i++) o += '<rect class="br" x="' + (-39 + i * 12) + '" y="-6" width="6" height="12" rx="3" fill="var(--aura)"/>';
    o += '</g></svg>';
    return o;
  }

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
      '<button class="icon-btn" id="tGanti" aria-label="Ganti karakter"><svg viewBox="0 0 24 24"><path d="M7 7h11l-3-3M17 17H6l3 3"/></svg></button>' +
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
  var frame = null, siap = false, terbuka = false, mk = null;
  var karakter = 'maskot';
  try { if (localStorage.getItem('teman-karakter') === 'robot3d') karakter = 'robot3d'; } catch (e) {}

  function lepasKarakter() {
    siap = false;
    if (frame) { frame.remove(); frame = null; }
    kotak.innerHTML = '';
    mk = null;
  }
  function pasangKarakter() {
    lepasKarakter();
    ov.setAttribute('data-k', karakter);
    if (karakter === 'maskot') {
      kotak.innerHTML = maskotSVG();
      mk = kotak.querySelector('.mk');
      siap = true;
      terapkan(kini ? kini.e : 'smile_soft', true);
    } else {
      frame = document.createElement('iframe');
      frame.title = 'Robot 3D';
      frame.tabIndex = -1;
      frame.addEventListener('load', function () { siap = true; terapkan(kini ? kini.e : 'smile_soft', true); });
      frame.src = 'robot3d.html';
      kotak.appendChild(frame);
    }
  }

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
    if (mk) mk.setAttribute('data-e', k[0]);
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
  // Suara layar Teman: bawaan NYALA (setelan umum "Bacakan jawaban" bawaannya mati, jadi dulu tidak ada suara).
  // Pilihan ini hanya berlaku selama layar Teman terbuka; setelan umum dikembalikan saat ditutup.
  var temanSuara = true, suaraAsal = false;
  try { if (localStorage.getItem('teman-suara') === '0') temanSuara = false; } catch (e) {}
  var IKON_SUARA = '<svg viewBox="0 0 24 24"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>';
  var IKON_BISU = '<svg viewBox="0 0 24 24"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M16 9l5 6M21 9l-5 6"/></svg>';
  function bacaSuara() { return temanSuara; }
  function tampilSuara() {
    tSuara.innerHTML = temanSuara ? IKON_SUARA : IKON_BISU;
    tSuara.setAttribute('aria-pressed', temanSuara ? 'true' : 'false');
    tSuara.setAttribute('aria-label', temanSuara ? 'Suara nyala, ketuk untuk mematikan' : 'Suara mati, ketuk untuk menyalakan');
  }
  function aturSuara(on) {
    temanSuara = !!on;
    try { localStorage.setItem('teman-suara', on ? '1' : '0'); } catch (e) {}
    try { window.getCfg().suara = temanSuara; } catch (e) {}
    if (!on) { try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) {} }
    tampilSuara();
    isiGelembung(on ? 'Suara dinyalakan. Jawabanku akan dibacakan.' : 'Suara dimatikan.', true);
  }

  function buka() {
    if (terbuka) return;
    terbuka = true;
    ov.hidden = false;
    try { sheetTutup(); } catch (e) {}
    try { var c = window.getCfg(); suaraAsal = !!c.suara; c.suara = temanSuara; } catch (e) {}
    tampilSuara();
    pasangKarakter();
    var t = jawabanTerakhir();
    if (t) isiGelembung(t, false);
    else isiGelembung('Hai! Aku siap ngobrol. Ketik atau tekan mikrofon ya.', true);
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
    try { window.getCfg().suara = suaraAsal; window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) {}
    lepasKarakter();
    inp.blur();
  }

  btn.addEventListener('click', buka);
  ov.querySelector('#tKembali').addEventListener('click', tutup);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && terbuka) tutup(); });
  tSuara.addEventListener('click', function () { aturSuara(!bacaSuara()); });
  ov.querySelector('#tGanti').addEventListener('click', function () {
    karakter = karakter === 'maskot' ? 'robot3d' : 'maskot';
    try { localStorage.setItem('teman-karakter', karakter); } catch (e) {}
    pasangKarakter();
  });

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
    if (mk) mk.classList.remove('dengar');
    try { send.click(); } catch (e) {}
  }
  inp.addEventListener('input', function () {
    aturTinggi();
    if (bicaraAktif || (kini && kini.e === 'thinking')) return;
    clearTimeout(tKetik);
    terapkan('curious', true);
    if (mk) mk.classList.add('dengar');
    tKetik = setTimeout(function () { if (mk) mk.classList.remove('dengar'); if (!bicaraAktif && kini && kini.e === 'curious') terapkan('smile_soft', true); }, 2500);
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
    if (mk) mk.classList.toggle('bicara', !!on);
    kirimKeRobot('mulutSuara', !!on);
    if (!on) jadwalBalik(1500);
  });
})();
