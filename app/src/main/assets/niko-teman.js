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
  var NAMA = ['tenang', 'ceria', 'marah', 'sedih', 'cinta', 'pikir', 'takut', 'kaget', 'tidur'];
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
    '.mk.bicara.lip .mb{animation:none;transform:scale(var(--mx,1),var(--my,.3));transition:transform .07s linear}' +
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

  // Katalog kostum: tiap slot punya daftar [id, nama, level terbuka]. Level terbuka diatur di sini.
  var KAT = [
    { id: 'kepala', nama: 'Kepala', item: [['', 'Tanpa', 0], ['topi', 'Topi', 1], ['pita', 'Pita', 2], ['kupluk', 'Kupluk', 2], ['kuping', 'Kuping kucing', 3], ['mahkota', 'Mahkota', 5]] },
    { id: 'wajah', nama: 'Wajah', item: [['', 'Tanpa', 0], ['kacamatabulat', 'Kacamata bulat', 2], ['kacamata', 'Kacamata', 3], ['kacamatahitam', 'Kacamata hitam', 4]] },
    { id: 'audio', nama: 'Telinga', item: [['', 'Tanpa', 0], ['headphone', 'Headphone', 4]] },
    { id: 'baju', nama: 'Baju', item: [['', 'Tanpa', 0], ['kaos', 'Kaos', 1], ['hoodie', 'Hoodie', 2], ['jersey', 'Jersey', 3], ['jas', 'Jas', 4], ['jubah', 'Jubah', 5]] },
    { id: 'tas', nama: 'Tas', item: [['', 'Tanpa', 0], ['ransel', 'Ransel', 2], ['selempang', 'Tas selempang', 3], ['jetpack', 'Jetpack', 5]] },
    { id: 'leher', nama: 'Leher', item: [['', 'Tanpa', 0], ['dasi', 'Dasi kupu-kupu', 1], ['syal', 'Syal', 2], ['lonceng', 'Lonceng', 3]] }
  ];
  var KATCSS = KAT.map(function (sl) {
    return sl.item.filter(function (i) { return i[0]; }).map(function (i) {
      return '.mk[data-' + sl.id + '="' + i[0] + '"] .a-' + sl.id + '-' + i[0] + '{display:block}';
    }).join('');
  }).join('');

  var css3 =
    '.mk .pil{fill:var(--badan,#f6f7fb)}' +
    '.mk .wj{transform:translate(var(--lx,0px),var(--ly,0px));transition:opacity .25s,transform .18s ease-out}' +
    '.mk .aks{display:none}' +
    KATCSS +
    '.mk .ang{display:none}' +
    '.mk[data-anggota="ya"] .ang,.mk[data-anggota="tangan"] .ang-t,.mk[data-anggota="kaki"] .ang-k{display:block}' +
    '.mk[data-anggota="ya"] .ang-t,.mk[data-anggota="ya"] .ang-k{display:block}' +
    '.mk[data-e="ceria"] .lg-k,.mk[data-e="cinta"] .lg-k,.mk[data-e="kaget"] .lg-k{transform-origin:54px 178px;animation:tLambaiK .7s ease-in-out infinite}' +
    '.mk[data-e="ceria"] .lg-n,.mk[data-e="cinta"] .lg-n,.mk[data-e="kaget"] .lg-n{transform-origin:266px 178px;animation:tLambaiN .7s ease-in-out infinite .35s}' +
    '@keyframes tLambaiK{0%,100%{transform:rotate(0)}50%{transform:rotate(32deg)}}' +
    '@keyframes tLambaiN{0%,100%{transform:rotate(0)}50%{transform:rotate(-32deg)}}' +
    '.t-warna{display:flex;align-items:center;gap:10px;margin-top:12px;width:100%;color:var(--tx);font-size:13.5px}' +
    '.t-warna input{width:46px;height:34px;padding:0;border:2px solid var(--line);border-radius:10px;background:none}' +
    '.t-warna small{color:var(--mut);font-size:11.5px}' +
    '.t-tabs{display:flex;gap:6px;overflow-x:auto;margin:6px 0 10px;padding-bottom:4px;scrollbar-width:none}' +
    '.t-tab{flex:none;padding:7px 13px;border-radius:99px;font-size:13px;color:var(--mut);border:1px solid var(--line)}' +
    '.t-tab[aria-pressed="true"]{color:var(--tx);border-color:var(--aura);background:var(--raise);font-weight:700}' +
    '.mk .zz{animation:tZ 2.4s ease-in-out infinite}.mk .zz.b{animation-delay:.8s}.mk .zz.c{animation-delay:1.6s}' +
    '.mk[data-e="tidur"] .gerak{animation:tLunglai 5s ease-in-out infinite}' +
    '.mk.colek .gerak{animation:tColek .45s ease-out!important}' +
    '.mk.mic .bars{opacity:1}' +
    '.mk.mic .br{animation:none;transform:scaleY(calc(.3 + var(--lvl,0)*var(--f,1)*1.8));transition:transform .09s}' +
    '@keyframes tZ{0%{transform:translate(0,8px);opacity:0}30%{opacity:1}100%{transform:translate(10px,-18px);opacity:0}}' +
    '@keyframes tColek{0%{transform:scale(1,1)}30%{transform:scale(1.12,.84)}60%{transform:scale(.94,1.1)}100%{transform:scale(1,1)}}' +
    '#temanLayar .t-gelembung{position:relative}' +
    '.t-gelembung .k{opacity:.55;transition:opacity .3s,color .3s}.t-gelembung .k.lalu{opacity:.85}' +
    '.t-gelembung .k.now{opacity:1;color:var(--aura);font-weight:600}' +
    '#temanLayar #tMik[aria-pressed="true"]{background:var(--aura);color:#060a14;border-color:transparent}' +
    '#temanLayar .t-judul{cursor:pointer}#temanLayar .t-lv{display:inline-block;margin-left:6px;padding:1px 8px;border-radius:99px;font-size:11px;font-weight:800;vertical-align:2px;background:var(--aura);color:#060a14;transition:background .8s}' +
    '.t-chip.kunci,.t-dot.kunci{opacity:.45}' +
    '#temanLayar .t-panel{max-height:64vh;overflow-y:auto;position:absolute;left:0;right:0;bottom:0;z-index:4;padding:14px 16px calc(18px + env(safe-area-inset-bottom));' +
      'background:linear-gradient(var(--panel),var(--panel)),#0b1020;border-top:1px solid var(--line);border-radius:24px 24px 0 0;box-shadow:0 -12px 40px rgba(0,0,0,.5)}' +
    '#temanLayar .t-panel[hidden]{display:none}' +
    '.t-ph{display:flex;align-items:center;justify-content:space-between;margin-bottom:4px}' +
    '.t-pl{color:var(--mut);font-size:12.5px;margin:10px 0 6px}' +
    '.t-chips{display:flex;flex-wrap:wrap;gap:8px}' +
    '.t-chip{padding:8px 14px;border-radius:99px;background:var(--raise);border:1px solid var(--line);font-size:13.5px}' +
    '.t-chip[aria-pressed="true"]{background:var(--aura);border-color:transparent;color:#060a14;font-weight:700}' +
    '.t-dot{width:34px;height:34px;border-radius:50%;border:2px solid var(--line)}' +
    '.t-dot[aria-pressed="true"]{box-shadow:0 0 0 2px var(--panel),0 0 0 4px var(--aura)}' +
    '@media (prefers-reduced-motion:reduce){.mk *{animation:none!important}}';
  var st3 = document.createElement('style');
  st3.textContent = css3;
  document.head.appendChild(st3);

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
    // kostum: lapisan belakang badan
    o += '<g class="aks a-baju-jubah"><path d="M60 130Q20 190 14 268Q160 288 306 268Q300 190 260 130Z" fill="#dc2626"/><path d="M60 130Q20 190 14 268M260 130Q300 190 306 268" fill="none" stroke="#991b1b" stroke-width="5"/></g>';
    o += '<g class="aks a-tas-ransel"><rect x="236" y="138" width="66" height="102" rx="26" fill="#7c3aed"/><rect x="254" y="168" width="36" height="40" rx="12" fill="#6d28d9"/><path d="M262 188h20" stroke="#c4b5fd" stroke-width="4" stroke-linecap="round"/><path d="M252 138q16-14 32 0" fill="none" stroke="#5b21b6" stroke-width="6" stroke-linecap="round"/></g>';
    o += '<g class="aks a-tas-jetpack"><rect x="16" y="150" width="34" height="86" rx="16" fill="#64748b"/><rect x="270" y="150" width="34" height="86" rx="16" fill="#64748b"/><rect x="22" y="172" width="22" height="8" rx="4" fill="var(--aura)"/><rect x="276" y="172" width="22" height="8" rx="4" fill="var(--aura)"/><path d="M20 238L33 272L46 238Z" fill="#ff7a1a"/><path d="M26 238L33 258L40 238Z" fill="#ffd60a"/><path d="M274 238L287 272L300 238Z" fill="#ff7a1a"/><path d="M280 238L287 258L294 238Z" fill="#ffd60a"/></g>';
    // tangan dan kaki (di belakang badan; baju menutupi pangkalnya)
    o += '<g class="ang ang-k"><rect x="104" y="236" width="32" height="36" rx="14" fill="var(--badan)" stroke="var(--aura)" stroke-width="4"/><rect x="184" y="236" width="32" height="36" rx="14" fill="var(--badan)" stroke="var(--aura)" stroke-width="4"/><ellipse cx="118" cy="272" rx="27" ry="11" fill="var(--badan)" stroke="var(--aura)" stroke-width="4"/><ellipse cx="202" cy="272" rx="27" ry="11" fill="var(--badan)" stroke="var(--aura)" stroke-width="4"/></g>';
    o += '<g class="ang ang-t"><g class="lg lg-k"><path d="M56 176Q24 196 30 232" fill="none" stroke="var(--aura)" stroke-width="26" stroke-linecap="round"/><path d="M56 176Q24 196 30 232" fill="none" stroke="var(--badan)" stroke-width="16" stroke-linecap="round"/></g><g class="lg lg-n"><path d="M264 176Q296 196 290 232" fill="none" stroke="var(--aura)" stroke-width="26" stroke-linecap="round"/><path d="M264 176Q296 196 290 232" fill="none" stroke="var(--badan)" stroke-width="16" stroke-linecap="round"/></g></g>';
    // badan
    o += '<rect class="pil" x="45" y="110" width="230" height="140" rx="70"/>';
    o += '<path d="M76 142q14-16 40-18" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".85"/>';
    // kostum: baju, tas, leher (di depan badan, di belakang wajah)
    o += '<g class="aks a-tas-ransel"><path d="M92 118Q56 168 70 236" fill="none" stroke="#6d28d9" stroke-width="10" stroke-linecap="round"/></g>';
    o += '<g class="aks a-tas-selempang"><path d="M88 118Q50 168 62 232" fill="none" stroke="#92400e" stroke-width="9" stroke-linecap="round"/><rect x="40" y="222" width="58" height="42" rx="12" fill="#b45309"/><path d="M40 238h58" stroke="#92400e" stroke-width="5"/><circle cx="69" cy="247" r="4.5" fill="#fcd34d"/></g>';
    o += '<g class="aks a-baju-kaos"><path d="M46 234Q160 252 274 234Q292 254 274 266Q160 282 46 266Q28 254 46 234Z" fill="#3b82f6"/><path d="M50 248Q160 268 270 248" stroke="#fff" stroke-width="5" fill="none" opacity=".85"/><path d="M160 246l5 9 10 1-7 7 2 10-10-5-10 5 2-10-7-7 10-1z" fill="#fde047"/></g>';
    o += '<g class="aks a-baju-hoodie"><path d="M46 234Q160 252 274 234Q292 254 274 266Q160 282 46 266Q28 254 46 234Z" fill="#161a2b" stroke="var(--aura)" stroke-width="4"/><path d="M104 242Q160 266 216 242" fill="none" stroke="var(--aura)" stroke-width="5" opacity=".85"/><path d="M142 256v16M178 256v16" stroke="#fff" stroke-width="5" stroke-linecap="round"/><circle cx="142" cy="274" r="3.5" fill="#fff"/><circle cx="178" cy="274" r="3.5" fill="#fff"/><text x="236" y="266" font-size="16" font-weight="800" fill="var(--aura)" font-family="sans-serif">N</text></g>';
    o += '<g class="aks a-baju-jersey"><path d="M46 234Q160 252 274 234Q292 254 274 266Q160 282 46 266Q28 254 46 234Z" fill="#ef4444"/><path d="M44 250Q160 270 276 250" stroke="#fff" stroke-width="5" fill="none"/><text x="160" y="270" text-anchor="middle" font-size="20" font-weight="800" fill="#fff" font-family="sans-serif">7</text></g>';
    o += '<g class="aks a-baju-jas"><path d="M46 234Q160 252 274 234Q292 254 274 266Q160 282 46 266Q28 254 46 234Z" fill="#1e293b"/><path d="M126 240L160 274L194 240Z" fill="#fff"/><path d="M126 240L146 278M194 240L174 278" stroke="#0f172a" stroke-width="5"/><path d="M154 250h12l5 22-11 8-11-8z" fill="#ef4444"/></g>';
    o += '<g class="aks a-baju-jubah"><path d="M58 232Q160 252 262 232L264 246Q160 266 56 246Z" fill="#b91c1c"/><circle cx="160" cy="250" r="9" fill="#fbbf24" stroke="#d97706" stroke-width="3"/></g>';
    o += '<g class="aks a-leher-dasi"><path d="M160 248L132 232V262Z" fill="#ef4444"/><path d="M160 248L188 232V262Z" fill="#ef4444"/><rect x="152" y="240" width="16" height="16" rx="5" fill="#b91c1c"/></g>';
    o += '<g class="aks a-leher-syal"><path d="M50 234Q160 254 270 234L272 250Q160 270 48 250Z" fill="#f97316"/><path d="M98 241v14M142 250v14M186 250v14M230 241v14" stroke="#fed7aa" stroke-width="4" opacity=".75"/><path d="M236 252L262 256L268 288L242 290Z" fill="#f97316"/><path d="M243 278l24-2" stroke="#fed7aa" stroke-width="4"/></g>';
    o += '<g class="aks a-leher-lonceng"><path d="M62 238Q160 260 258 238" fill="none" stroke="#ef4444" stroke-width="6"/><circle cx="160" cy="260" r="11" fill="#fbbf24" stroke="#d97706" stroke-width="3"/><path d="M149 260h22" stroke="#d97706" stroke-width="3"/><circle cx="160" cy="267" r="2.5" fill="#92400e"/></g>';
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
    o += '<g class="wj wj-tidur"><path d="M104 184q16 12 32 0M184 184q16 12 32 0" ' + K + '/><ellipse class="mu" cx="160" cy="212" rx="6" ry="5" fill="#161a2b"/></g>';
    o += '<g class="fx fx-tidur"><text class="zz" x="236" y="104" font-size="34" font-weight="800" fill="#94a3b8" font-family="sans-serif">Z</text>' +
         '<text class="zz b" x="262" y="74" font-size="26" font-weight="800" fill="#94a3b8" font-family="sans-serif">z</text>' +
         '<text class="zz c" x="280" y="48" font-size="20" font-weight="800" fill="#94a3b8" font-family="sans-serif">z</text></g>';
    // kostum: telinga, wajah, kepala (paling depan)
    o += '<g class="aks a-audio-headphone"><path d="M58 178C58 70 262 70 262 178" fill="none" stroke="#334155" stroke-width="12" stroke-linecap="round"/><rect x="40" y="152" width="26" height="52" rx="12" fill="var(--aura)"/><rect x="254" y="152" width="26" height="52" rx="12" fill="var(--aura)"/></g>';
    o += '<g class="aks a-wajah-kacamata"><circle cx="120" cy="180" r="27" fill="rgba(120,200,255,.16)" stroke="#161a2b" stroke-width="6"/><circle cx="200" cy="180" r="27" fill="rgba(120,200,255,.16)" stroke="#161a2b" stroke-width="6"/><path d="M147 178q13-8 26 0" fill="none" stroke="#161a2b" stroke-width="6"/></g>';
    o += '<g class="aks a-wajah-kacamatahitam"><rect x="92" y="160" width="54" height="36" rx="14" fill="#0b0e1a"/><rect x="174" y="160" width="54" height="36" rx="14" fill="#0b0e1a"/><path d="M146 172h28" stroke="#0b0e1a" stroke-width="7"/><path d="M102 168h16M184 168h16" stroke="#fff" stroke-width="4" opacity=".35" stroke-linecap="round"/></g>';
    o += '<g class="aks a-wajah-kacamatabulat"><circle cx="120" cy="180" r="23" fill="rgba(255,220,120,.12)" stroke="#f59e0b" stroke-width="5"/><circle cx="200" cy="180" r="23" fill="rgba(255,220,120,.12)" stroke="#f59e0b" stroke-width="5"/><path d="M143 178q17-9 34 0" fill="none" stroke="#f59e0b" stroke-width="5"/></g>';
    o += '<g class="aks a-kepala-topi"><polygon points="126,114 194,114 160,48" fill="#ff6b9d" stroke="#fff" stroke-width="4" stroke-linejoin="round"/><path d="M139 92h42M133 104h54" stroke="#fff" stroke-width="5" opacity=".7"/><circle cx="160" cy="46" r="9" fill="#ffd60a"/></g>';
    o += '<g class="aks a-kepala-mahkota"><path d="M112 118L118 76L140 98L160 66L180 98L202 76L208 118Z" fill="#ffd60a" stroke="#e0a800" stroke-width="5" stroke-linejoin="round"/><circle cx="160" cy="92" r="6" fill="#ff4d8d"/><circle cx="126" cy="104" r="4.5" fill="#22d3ee"/><circle cx="194" cy="104" r="4.5" fill="#22d3ee"/></g>';
    o += '<g class="aks a-kepala-pita"><path d="M236 124L276 104V144Z" fill="#ff5fa2"/><path d="M236 124L196 104V144Z" fill="#ff5fa2"/><circle cx="236" cy="124" r="10" fill="#ff8fc2"/></g>';
    o += '<g class="aks a-kepala-kupluk"><path d="M98 126Q98 72 160 72Q222 72 222 126Z" fill="#ef4444"/><rect x="92" y="112" width="136" height="20" rx="10" fill="#b91c1c"/><circle cx="160" cy="68" r="11" fill="#fff"/></g>';
    o += '<g class="aks a-kepala-kuping"><polygon points="80,132 92,70 136,112" fill="#2b3252"/><polygon points="92,120 98,88 120,112" fill="#ff8fc2"/><polygon points="240,132 228,70 184,112" fill="#2b3252"/><polygon points="228,120 222,88 200,112" fill="#ff8fc2"/></g>';
    o += '</g>';
    // batang suara
    o += '<g class="bars" transform="translate(160 289)">';
    var FB = [.6, 1, .8, 1.2, .9, 1.1, .7];
    for (var i = 0; i < 7; i++) o += '<rect class="br" style="--f:' + FB[i] + '" x="' + (-39 + i * 12) + '" y="-6" width="6" height="12" rx="3" fill="var(--aura)"/>';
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
      '<button class="icon-btn" id="tKostum" aria-label="Kostum"><svg viewBox="0 0 24 24"><path d="M8 4 4 7l2 3 2-1v11h8V9l2 1 2-3-4-3c-.5 1.5-2 2.5-4 2.5S8.5 5.5 8 4z"/></svg></button>' +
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
      terapKostum();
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
  var menjawab = false, micOn = false, micGalat = 0, tMic = 0, hLama = null;
  var tBangun = 0, tidurAktif = false, tTerakhir = Date.now(), tCek = 0, tMata = 0, ketukan = [], panelBuka = false;
  var kar = null, cermin = null;
  var kostum = { badan: '#f6f7fb', anggota: '' };
  KAT.forEach(function (sl) { kostum[sl.id] = ''; });
  try {
    var kk = JSON.parse(localStorage.getItem('teman-kostum') || 'null');
    if (kk) {
      if (/^#[0-9a-f]{6}$/i.test(kk.badan || '')) kostum.badan = kk.badan;
      if (['tangan', 'kaki', 'ya'].indexOf(kk.anggota) >= 0) kostum.anggota = kk.anggota;
      KAT.forEach(function (sl) {
        if (typeof kk[sl.id] === 'string' && sl.item.some(function (i) { return i[0] === kk[sl.id]; })) kostum[sl.id] = kk[sl.id];
        if (kk.aks && sl.item.some(function (i) { return i[0] === kk.aks; })) kostum[sl.id] = kk.aks;   // format lama: satu aksesori
      });
    }
  } catch (e) {}

  function kelompok(e) {
    for (var i = 0; i < KEL.length; i++) if (KEL[i][1].test(e)) return KEL[i];
    return TENANG;
  }
  function kirimKeRobot(fn, a, b) {
    try { if (frame && siap && frame.contentWindow && frame.contentWindow[fn]) frame.contentWindow[fn](a, b); } catch (e) {}
  }
  function terapkan(e, tanpaPose) {
    tidurAktif = false;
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
      terapkan(cermin || 'smile_soft');              // kalau kamera sedang meniru wajah pengguna, kembali ke ekspresi itu
    }, ms);
  }

  // ================= teks gelembung =================
  function bersih(t) { return String(t || '').replace(/```[\s\S]*?```/g, ' [kode] ').replace(/[#*`_>|]/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim(); }
  function isiGelembung(t, diam) {
    if (kar) { kar.t.forEach(clearTimeout); kar = null; }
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
    if (!terbuka || kar) return;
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
    tTerakhir = Date.now();
    try { window.Android && window.Android.panaskanPiper && window.Android.panaskanPiper(); } catch (e) {}
    clearInterval(tCek); tCek = setInterval(cekIdle, 1000);
    var t = jawabanTerakhir();
    if (t) isiGelembung(t, false);
    else isiGelembung('Hai! Aku siap ngobrol. Ketik atau tekan mikrofon ya.', true);
    pengamat.observe(chat, { childList: true, subtree: true, characterData: true });
    picu('buka');
    setTimeout(function () { try { inp.focus({ preventScroll: true }); } catch (e) {} }, 300);
  }
  function sheetTutup() { var s = document.getElementById('sheet'); if (s) s.hidden = true; }
  function tutup() {
    if (!terbuka) return;
    terbuka = false;
    ov.hidden = true;
    pengamat.disconnect();
    clearTimeout(tBalik); clearTimeout(tKetik); clearInterval(tCek);
    picu('tutup');
    micOff(); karaokeBerhenti(); lipBerhenti(); panelToggle(false, true); tidurAktif = false;
    bicaraAktif = false; menjawab = false; tunggu = null; clearTimeout(tTunggu);   // jangan tersangkut saat ditutup di tengah jawaban
    ov.classList.remove('bicara');
    try { window.Android && window.Android.berhentiPiper && window.Android.berhentiPiper(); } catch (e) {}
    try { window.getCfg().suara = suaraAsal; window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) {}
    lepasKarakter();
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
    if (menjawab) return;                            // tunggu jawaban sekarang selesai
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
  ov.querySelector('#tMik').addEventListener('click', function () { aktivitas(); if (micOn) micOff('Mikrofon dimatikan.'); else micNyala(); });

  // ================= ikut emosi dari NikoAvatar =================
  function bungkus(nama, sesudah) {
    var asli = A[nama];
    A[nama] = function () {
      var r = asli.apply(A, arguments);
      try { if (terbuka) sesudah.apply(null, arguments); } catch (e) {}
      return r;
    };
  }
  // Penanda status dijaga SELALU (juga saat layar Teman tertutup), supaya tidak tersangkut kalau jawaban datang setelah ditutup.
  function lacak(nama, fn) {
    var asli = A[nama];
    A[nama] = function () { var r = asli.apply(A, arguments); try { fn.apply(null, arguments); } catch (e) {} return r; };
  }
  lacak('mikir', function () { menjawab = true; });
  lacak('jawab', function () { menjawab = false; });
  lacak('galat', function () { menjawab = false; });
  lacak('reda', function () { menjawab = false; });
  lacak('bicara', function (on) { bicaraAktif = !!on; });

  bungkus('mikir', function () {
    picu('kirim');
    menjawab = true; clearTimeout(tMic); aktivitas();
    clearTimeout(tBalik);
    terapkan('thinking');
    isiGelembung('Hmm, aku pikir dulu ya…', true);
  });
  bungkus('jawab', function (suara, tanya) {
    menjawab = false; aktivitas();
    picu('jawab', suara, tanya);
    terapkan(A.emosi());
    var t = jawabanTerakhir();
    if (t) isiGelembung(t, false);
    jadwalBalik(7000);
    if (micOn) micJadwal(3200);          // kalau suara tidak mulai, dengarkan lagi
  });
  bungkus('galat', function () {
    menjawab = false; aktivitas();
    terapkan('worried');
    var t = jawabanTerakhir();
    if (t) isiGelembung(t, false);
    jadwalBalik(5000);
    if (micOn) micJadwal(1800);
  });
  bungkus('reda', function () { menjawab = false; terapkan('smile_soft'); if (micOn) micJadwal(1000); });
  bungkus('bicara', function (on, teks) {
    bicaraAktif = !!on;
    if (on) {
      aktivitas(); clearTimeout(tMic);
      if (piperDipakai()) {                    // Piper butuh beberapa detik sebelum bunyi pertama: tunggu sinyalnya
        mood.textContent = 'Menyiapkan suara…';
        clearTimeout(tTunggu);
        tTunggu = setTimeout(function () { suaraMulai(); }, 20000);
        tunggu = teks;
      } else suaraMulai(teks);
    } else {
      clearTimeout(tTunggu); tunggu = null;
      ov.classList.remove('bicara'); if (mk) mk.classList.remove('bicara');
      kirimKeRobot('mulutSuara', false);
      karaokeBerhenti(); lipBerhenti(); jadwalBalik(1500); if (micOn) micJadwal(600);
    }
  });
  var tTunggu = 0, tunggu = null;
  function piperDipakai() {
    try { var st4 = JSON.parse(window.Android.statusPiper()); return !!((st4.siap && st4.mesin === 'piper') || (st4.nova && st4.mesin === 'nova')); } catch (e) { return false; }
  }
  // bunyi pertama benar-benar keluar: mulut, aura, dan subtitle baru mulai di sini
  function suaraMulai(teks) {
    if (!bicaraAktif) return;
    clearTimeout(tTunggu);
    if (teks === undefined) teks = tunggu;
    tunggu = null;
    if (kini) mood.textContent = kini.k[5];
    ov.classList.add('bicara'); if (mk) mk.classList.add('bicara');
    kirimKeRobot('mulutSuara', true);
    karaokeMulai(teks);
    lipMulai(teks);
  }
  // ---- gerak mulut mengikuti huruf: a lebar, o/u bulat, e/i pipih, b/m/p tertutup, spasi/koma jeda
  var lip = null;
  function bentukMulut(c) {
    c = c.toLowerCase();
    if ('a'.indexOf(c) >= 0 && c) return [1.05, 1.15];
    if ('ou'.indexOf(c) >= 0 && c) return [.6, 1.0];
    if ('ei'.indexOf(c) >= 0 && c) return [1.2, .65];
    if ('bmp'.indexOf(c) >= 0 && c) return [.9, .12];
    if (/[a-z]/.test(c)) return [.95, .38];
    if (',;:'.indexOf(c) >= 0 && c) return [.9, .1];
    return [.9, .1];
  }
  function lipBerhenti() {
    if (!lip) return;
    clearInterval(lip.iv); lip = null;
    if (mk) { mk.classList.remove('lip'); mk.style.removeProperty('--mx'); mk.style.removeProperty('--my'); }
  }
  function lipMulai(teks) {
    lipBerhenti();
    var t = String(teks || jawabanTerakhir() || '').replace(/\s+/g, ' ').trim();
    if (!t || !mk) return;
    var kec = 1; try { kec = window.getCfg().kecepatan || 1; } catch (e) {}
    var cps = Math.max(5, 14 * kec);
    var mulai = Date.now();
    mk.classList.add('lip');
    lip = { iv: setInterval(function () {
      if (!mk) return;
      var i = Math.floor((Date.now() - mulai) / 1000 * cps);
      var bt;
      if (i < t.length) bt = bentukMulut(t.charAt(i));
      else { var f = (Date.now() - mulai) / 130; bt = f % 3 < 1 ? [1.05, 1] : f % 3 < 2 ? [.7, .9] : [.95, .35]; }   // suara lebih lama dari perkiraan: tetap bergerak
      mk.style.setProperty('--mx', bt[0]); mk.style.setProperty('--my', bt[1]);
    }, 70) };
  }
  window.NikoTemanMulai = function () { if (terbuka && tunggu !== null) suaraMulai(); };

  // ================= (2) maskot hidup: mata mengikuti jari, colek, ngantuk lalu tidur =================
  function aktivitas() { tTerakhir = Date.now(); if (tidurAktif) bangun(); }
  function tidur() {
    if (tidurAktif || !terbuka) return;
    tidurAktif = true;
    ov.style.setProperty('--aura', '#64748b');
    ov.style.setProperty('--napas', '6s');
    mood.textContent = 'Tidur';
    if (mk) mk.setAttribute('data-e', 'tidur');
    kirimKeRobot('setFace', 'sleeping'); kirimKeRobot('setPose', 'tidur', 60);
    isiGelembung('Zzz… ketuk aku kalau mau ngobrol.', true);
  }
  function bangun() {
    if (!tidurAktif) return;
    tBangun = Date.now();
    terapkan('surprised');
    isiGelembung('Eh, aku ketiduran ya? Ada apa?', true);
    jadwalBalik(1800);
  }
  function cekIdle() {
    if (!terbuka || tidurAktif || micOn || bicaraAktif || menjawab || panelBuka) return;
    if (Date.now() - tTerakhir > 40000) tidur();
  }
  ov.addEventListener('pointerdown', aktivitas);
  ov.addEventListener('pointermove', function (e) {
    if (!tidurAktif) tTerakhir = Date.now();
    if (!mk) return;
    var r = kotak.getBoundingClientRect();
    var dx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (r.width / 2)));
    var dy = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (r.height / 2)));
    mk.style.setProperty('--lx', (dx * 7).toFixed(1) + 'px');
    mk.style.setProperty('--ly', (dy * 5).toFixed(1) + 'px');
    clearTimeout(tMata);
    tMata = setTimeout(function () { if (mk) { mk.style.setProperty('--lx', '0px'); mk.style.setProperty('--ly', '0px'); } }, 1500);
  });
  var KATA_COLEK = ['Hihi, geli!', 'Eh, kaget aku!', 'Ada apa? 😄', 'Hehe, iya?'];
  kotak.addEventListener('click', function () {
    if (!mk) return;
    if (tidurAktif) { aktivitas(); return; }
    if (Date.now() - tBangun < 500) return;        // ketukan yang baru saja membangunkan, bukan colek
    tTerakhir = Date.now();
    var n = Date.now();
    ketukan = ketukan.filter(function (t) { return n - t < 3000; }); ketukan.push(n);
    mk.classList.remove('colek'); void mk.getBoundingClientRect(); mk.classList.add('colek');
    setTimeout(function () { if (mk) mk.classList.remove('colek'); }, 480);
    var bebas = !bicaraAktif && !menjawab && !micOn;
    if (ketukan.length >= 5) {
      terapkan('angry', true);
      if (bebas) isiGelembung('Hei, geli tahu! Berhenti dong 😤', true);
    } else {
      terapkan(['surprised', 'giggle', 'laughing', 'wink'][Math.floor(Math.random() * 4)], true);
      if (bebas) isiGelembung(KATA_COLEK[Math.floor(Math.random() * KATA_COLEK.length)], true);
    }
    jadwalBalik(2200);
  });

  // ================= (1) ngobrol suara tanpa tangan: dengar -> jawab -> dengar lagi =================
  function natif() { return !!(window.NikoNative && typeof window.NikoNative.listen === 'function'); }
  function micUI() {
    var b = ov.querySelector('#tMik');
    b.setAttribute('aria-pressed', micOn ? 'true' : 'false');
    b.setAttribute('aria-label', micOn ? 'Matikan mikrofon' : 'Ngobrol dengan suara');
    inp.placeholder = micOn ? 'Mendengarkan… ketuk mikrofon untuk berhenti' : 'Ngobrol sama aku…';
    if (!micOn && mk) mk.classList.remove('mic');
  }
  function micJadwal(ms) { clearTimeout(tMic); tMic = setTimeout(micMulai, ms); }
  function micPasang() {
    if (!hLama) hLama = { r: window.onNikoResult, e: window.onNikoError, s: window.onNikoState, m: window.onNikoRms };
    window.onNikoState = function (st2) { if (st2 === 'listen' && micOn) { if (mk) mk.classList.add('mic'); mood.textContent = 'Mendengarkan…'; } };
    window.onNikoRms = function (v) { if (mk) mk.style.setProperty('--lvl', Math.max(0, Math.min(1, (v + 2) / 12)).toFixed(2)); };
    window.onNikoResult = function (t) {
      if (mk) mk.classList.remove('mic');
      micGalat = 0;
      t = String(t || '').trim();
      if (!micOn) return;
      if (!t) { micJadwal(400); return; }
      isiGelembung('“' + t + '”', true);
      if (box.value.trim()) box.value = '';
      box.value = t;
      box.dispatchEvent(new Event('input', { bubbles: true }));
      try { send.click(); } catch (e) {}
    };
    window.onNikoError = function (e) {
      if (mk) mk.classList.remove('mic');
      if (!micOn) return;
      if (e === '9') { micOff('Izin mikrofon belum diberikan. Aktifkan lewat pengaturan HP.'); return; }
      if (e === 'tidak tersedia') { micOff('Mesin suara Google tidak ditemukan di HP ini.'); return; }
      if (e === '8') { micJadwal(1500); return; }
      micGalat++;
      if (micGalat >= 3) { micOff('Aku tidak mendengar apa-apa, jadi mikrofon kumatikan. Ketuk lagi kalau mau lanjut.'); return; }
      micJadwal(400);
    };
  }
  function micMulai() {
    if (!micOn || !terbuka) return;
    if (menjawab || bicaraAktif) { micJadwal(800); return; }
    micPasang();
    try { window.NikoNative.listen('id-ID'); } catch (e) { micOff('Mikrofon tidak bisa dibuka.'); }
  }
  function micNyala() {
    if (!natif()) { var m = document.querySelector('.tool[data-aksi="Bicara"]'); if (m) m.click(); return; }
    micOn = true; micGalat = 0;
    try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) {}
    try { window.Android && window.Android.berhentiPiper && window.Android.berhentiPiper(); } catch (e) {}
    micUI();
    isiGelembung('Aku dengarkan… silakan bicara.', true);
    micMulai();
  }
  function micOff(pesan) {
    var tadi = micOn;
    micOn = false; clearTimeout(tMic);
    if (tadi) { try { window.NikoNative.stop(); } catch (e) {} }
    if (hLama) { window.onNikoResult = hLama.r; window.onNikoError = hLama.e; window.onNikoState = hLama.s; window.onNikoRms = hLama.m; hLama = null; }
    micUI();
    if (pesan) isiGelembung(pesan, true);
  }

  // ================= (4) subtitle sinkron suara (perkiraan waktu per kalimat) =================
  function karaokeBerhenti() {
    if (!kar) return;
    kar.t.forEach(clearTimeout);
    var teks = kar.teks; kar = null;
    gel.textContent = teks; gel.scrollTop = 0;
  }
  function sorot(i) {
    if (!kar) return;
    kar.sp.forEach(function (s2, j) { s2.className = 'k' + (j < i ? ' lalu' : j === i ? ' now' : ''); });
    gel.scrollTop = Math.max(0, kar.sp[i].offsetTop - gel.clientHeight * 0.3);
    if (!tidurAktif && kar.emo && kar.emo[i]) terapkan(kar.emo[i], true);   // wajah maskot mengikuti emosi kalimat yang sedang diucapkan
  }
  function karaokeMulai(teksSuara) {
    karaokeBerhenti();
    var t = jawabanTerakhir();
    if (!t) return;
    var bag = t.match(/[^.!?\n]+[.!?]*\s*/g) || [t];
    if (bag.length < 2) return;
    gel.textContent = ''; gel.classList.remove('diam');
    var sp = bag.map(function (b) { var e = document.createElement('span'); e.className = 'k'; e.textContent = b; gel.appendChild(e); return e; });
    var kec = 1;
    try { kec = window.getCfg().kecepatan || 1; } catch (e) {}
    var emo = bag.map(function (b) { try { return A.analisis(b); } catch (e) { return 'smile_soft'; } });
    var acc = 700, tm = [];
    bag.forEach(function (b, i) {
      var r = 1;
      try { r = A.suara(b).r || 1; } catch (e) {}
      var cps = Math.max(5, 14 * kec * r);
      tm.push(setTimeout(function () { sorot(i); }, acc));
      acc += b.length / cps * 1000;
    });
    kar = { t: tm, sp: sp, teks: t, emo: emo };
    gel.scrollTop = 0;
  }

  // ================= (9) suara per emosi: tiap kalimat punya nada dan kecepatan sendiri =================
  var bicaraAsli = typeof window.bicara === 'function' ? window.bicara : null;
  var tokenBicara = 0;
  function jepit(v, a, b) { return Math.max(a, Math.min(b, v)); }
  window.bicara = function (t) {
    if (!terbuka || !bicaraAsli) return bicaraAsli ? bicaraAsli.apply(this, arguments) : undefined;
    var selesai = false;
    try { selesai = bicaraEmosi(t); } catch (e) {}
    if (!selesai) return bicaraAsli.apply(this, arguments);
  };
  function bicaraEmosi(t) {
    var cfg;
    try { cfg = window.getCfg(); } catch (e) { return false; }
    if (!cfg) return false;
    if (!cfg.suara) return true;                       // suara mati: tidak ada yang dibacakan
    var bag = (String(t || '').match(/[^.!?\n]+[.!?]*/g) || []).map(function (b) { return b.trim(); }).filter(function (b) { return b.length > 1; });
    if (bag.length < 2) return false;                  // satu kalimat: cara bawaan sudah cukup
    var kec = cfg.kecepatan || 1, nada = cfg.nada || 1;
    var segs = bag.map(function (b) {
      var m = A.suara(b);
      return { t: b, r: jepit(kec * m.r, 0.5, 2), p: jepit(nada * m.p, 0.8, 1.3) };
    });
    var saya = ++tokenBicara;
    try {
      if (window.Android && typeof window.Android.bacaPiperEmosi === 'function' &&
          window.Android.bacaPiperEmosi(JSON.stringify(segs))) { A.bicara(true, t); return true; }
    } catch (e) {}
    if (!window.speechSynthesis) return true;
    try {
      speechSynthesis.cancel();
      var n = segs.length, bhs = cfg.bahasa === 'English' ? 'en-US' : 'id-ID';
      segs.forEach(function (sg, i) {
        var u = new SpeechSynthesisUtterance(sg.t);
        u.rate = sg.r; u.pitch = jepit(sg.p, 0.5, 2); u.lang = bhs;
        if (i === 0) u.onstart = function () { if (saya === tokenBicara) { try { A.bicara(true, t); } catch (e) {} } };
        if (i === n - 1) u.onend = u.onerror = function () { if (saya === tokenBicara) { try { A.bicara(false); } catch (e) {} } };
        speechSynthesis.speak(u);
      });
    } catch (e) {}
    return true;
  }

  // ================= (6) kostum: aksesori, warna badan, karakter =================
  var WARNA = [['#f6f7fb', 'Putih'], ['#fff1d6', 'Krem'], ['#d9f7ea', 'Mint'], ['#dcecff', 'Biru'], ['#ffe0ec', 'Pink'], ['#ece4ff', 'Ungu']];
  var KAR = [['maskot', 'Maskot'], ['robot3d', 'Robot 3D']];
  var kunci = function () { return 0; };               // diganti niko-kenangan.js: mengembalikan level yang dibutuhkan, 0 = terbuka

  // ---- pengelola panel (satu panel terbuka pada satu waktu)
  var paneli = {}, panelAktif = '';
  function panelDaftar(id, el) { el.hidden = true; el.classList.add('t-panel'); ov.appendChild(el); paneli[id] = el; return el; }
  function panelTampil(id, diam) {
    panelAktif = id || '';
    Object.keys(paneli).forEach(function (k) { paneli[k].hidden = (k !== panelAktif); });
    panelBuka = !!panelAktif;
    if (!diam) aktivitas();
    picu('panel', panelAktif);
  }
  function panelToggle(on, diam) {                     // kompatibel: tombol Kostum
    if (on) {
      if (karakter !== 'maskot') { karakter = 'maskot'; try { localStorage.setItem('teman-karakter', karakter); } catch (e) {} pasangKarakter(); }
      panelTampil('kostum', diam);
    } else if (!diam || panelAktif) panelTampil('', diam);
  }

  // Warna sendiri: terangkan sedikit supaya mata dan mulut gelap tetap terbaca.
  function terangkan(hex) {
    var m = /^#([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return null;
    var n = parseInt(m[1], 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, h = 0, sa = 0;
    if (mx !== mn) {
      var d = mx - mn; sa = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
      h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6;
    }
    if (l < .55) l = .55;
    function f(p, q, t) { if (t < 0) t += 1; if (t > 1) t -= 1; if (t < 1 / 6) return p + (q - p) * 6 * t; if (t < 1 / 2) return q; if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6; return p; }
    var q = l < .5 ? l * (1 + sa) : l + sa - l * sa, p = 2 * l - q;
    return '#' + [f(p, q, h + 1 / 3), f(p, q, h), f(p, q, h - 1 / 3)].map(function (v) { return ('0' + Math.round(v * 255).toString(16)).slice(-2); }).join('');
  }
  var TAB = [['set', 'Set'], ['kepala', 'Kepala'], ['wajah', 'Wajah'], ['audio', 'Telinga'], ['baju', 'Baju'], ['tas', 'Tas'], ['leher', 'Leher'], ['badan', 'Badan'], ['warna', 'Warna'], ['kar', 'Karakter']];
  var SET = [
    ['gamer', '🎮 Gamer', { kepala: 'topi', wajah: 'kacamata', audio: 'headphone', baju: 'hoodie' }],
    ['pelajar', '🎒 Pelajar', { wajah: 'kacamatabulat', baju: 'kaos', tas: 'ransel', leher: 'dasi' }],
    ['bos', '💼 Bos', { wajah: 'kacamatahitam', baju: 'jas' }],
    ['pahlawan', '🦸 Pahlawan', { kepala: 'kuping', wajah: 'kacamatahitam', baju: 'jubah', tas: 'jetpack' }]
  ];
  var tabAktif = 'kepala';
  var panel = document.createElement('div');
  panel.innerHTML = '<div class="t-ph"><b>Kostum</b><button class="icon-btn" data-tutup aria-label="Tutup"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>' +
    '<div class="t-tabs" id="tTabs" role="tablist"></div><div class="t-chips" id="tIsi"></div>';
  panelDaftar('kostum', panel);
  var cTabs = panel.querySelector('#tTabs'), cIsi = panel.querySelector('#tIsi');
  function simpanKostum() { try { localStorage.setItem('teman-kostum', JSON.stringify(kostum)); } catch (e) {} picu('kostum'); }
  function terkunci(jenis, nilai) {
    var lv = kunci(jenis, nilai);
    if (lv) isiGelembung('🔒 Ini terbuka di Lv ' + lv + ', atau beli di tab Toko 🪙.', true);
    return !!lv;
  }
  function chip(teks, ditekan, lv, fn) {
    var b = document.createElement('button'); b.className = 't-chip' + (lv ? ' kunci' : '');
    b.textContent = teks + (lv ? ' 🔒 Lv ' + lv : '');
    b.setAttribute('aria-pressed', ditekan ? 'true' : 'false');
    b.addEventListener('click', fn);
    return b;
  }
  var TAB_LUAR = {};
  function gambarPanel() {
    cTabs.textContent = ''; cIsi.textContent = '';
    TAB.forEach(function (t) {
      var b = document.createElement('button'); b.className = 't-tab'; b.textContent = t[1];
      b.setAttribute('role', 'tab'); b.setAttribute('aria-pressed', t[0] === tabAktif ? 'true' : 'false');
      b.addEventListener('click', function () { tabAktif = t[0]; gambarPanel(); });
      cTabs.appendChild(b);
    });
    if (TAB_LUAR[tabAktif]) {
      TAB_LUAR[tabAktif](cIsi);
    } else if (tabAktif === 'set') {
      SET.forEach(function (st) {
        var lv = 0, sama = true;
        KAT.forEach(function (sl) {
          var id = st[2][sl.id] || '';
          lv = Math.max(lv, kunci(sl.id, id));
          if ((kostum[sl.id] || '') !== id) sama = false;
        });
        cIsi.appendChild(chip(st[1], sama, lv, function () {
          if (lv) { isiGelembung('🔒 Set ini terbuka di Lv ' + lv + '. Ngobrol lebih sering supaya kita makin dekat ya!', true); return; }
          KAT.forEach(function (sl) { kostum[sl.id] = st[2][sl.id] || ''; });
          simpanKostum(); terapKostum(); aktivitas();
        }));
      });
    } else if (tabAktif === 'badan') {
      [['', 'Tanpa tangan & kaki'], ['tangan', 'Tangan saja'], ['kaki', 'Kaki saja'], ['ya', 'Tangan & kaki']].forEach(function (a) {
        cIsi.appendChild(chip(a[1], kostum.anggota === a[0], 0, function () { kostum.anggota = a[0]; simpanKostum(); terapKostum(); aktivitas(); }));
      });
    } else if (tabAktif === 'warna') {
      WARNA.forEach(function (w) {
        var lv = kunci('warna', w[0]);
        var b = document.createElement('button'); b.className = 't-dot' + (lv ? ' kunci' : ''); b.style.background = w[0];
        b.setAttribute('aria-label', w[1] + (lv ? ' (terbuka di Lv ' + lv + ')' : ''));
        b.setAttribute('aria-pressed', w[0] === kostum.badan ? 'true' : 'false');
        b.addEventListener('click', function () { if (terkunci('warna', w[0])) return; kostum.badan = w[0]; simpanKostum(); terapKostum(); aktivitas(); });
        cIsi.appendChild(b);
      });
      var lvW = kunci('fitur', 'warnasendiri');
      var baris = document.createElement('label'); baris.className = 't-warna';
      var inp = document.createElement('input'); inp.type = 'color'; inp.value = /^#[0-9a-f]{6}$/i.test(kostum.badan) ? kostum.badan : '#f6f7fb';
      var tk = document.createElement('span');
      tk.textContent = lvW ? '🎨 Warna sendiri 🔒 Lv ' + lvW : '🎨 Warna sendiri';
      var kc = document.createElement('small'); kc.textContent = 'Dibuat agak terang supaya wajah tetap terbaca.';
      baris.appendChild(inp); baris.appendChild(tk); baris.appendChild(kc);
      if (lvW) inp.disabled = true;
      baris.addEventListener('click', function () { if (lvW) terkunci('fitur', 'warnasendiri'); });
      inp.addEventListener('input', function () {
        var c = terangkan(inp.value); if (!c) return;
        kostum.badan = c; if (mk) mk.style.setProperty('--badan', c);
      });
      inp.addEventListener('change', function () { simpanKostum(); aktivitas(); });
      cIsi.appendChild(baris);
    } else if (tabAktif === 'kar') {
      KAR.forEach(function (k) {
        cIsi.appendChild(chip(k[1], k[0] === karakter, 0, function () {
          karakter = k[0];
          try { localStorage.setItem('teman-karakter', karakter); } catch (e) {}
          pasangKarakter(); terapKostum(); aktivitas();
        }));
      });
    } else {
      var sl = KAT.filter(function (x) { return x.id === tabAktif; })[0];
      if (sl) sl.item.forEach(function (i) {
        cIsi.appendChild(chip(i[1], (kostum[sl.id] || '') === i[0], kunci(sl.id, i[0]), function () {
          if (terkunci(sl.id, i[0])) return;
          kostum[sl.id] = i[0]; simpanKostum(); terapKostum(); aktivitas();
        }));
      });
    }
  }
  function terapKostum() {
    if (mk) {
      KAT.forEach(function (sl) { mk.setAttribute('data-' + sl.id, kostum[sl.id] || ''); });
      mk.style.setProperty('--badan', kostum.badan);
      mk.setAttribute('data-anggota', kostum.anggota || '');
    }
    gambarPanel();
  }
  panel.querySelector('[data-tutup]').addEventListener('click', function () { panelTampil(''); });
  ov.querySelector('#tKostum').addEventListener('click', function () { if (panelAktif === 'kostum') panelTampil(''); else panelToggle(true); });
  terapKostum();

  // ================= API untuk modul lain (niko-kenangan.js, niko-kamera.js) =================
  var kait = {};
  function picu(n) { var a = [].slice.call(arguments, 1); (kait[n] || []).forEach(function (f) { try { f.apply(null, a); } catch (e) {} }); }
  window.NikoTeman = {
    ov: ov,
    judul: ov.querySelector('.t-judul'),
    pada: function (n, f) { (kait[n] = kait[n] || []).push(f); },
    tombol: function (id, label, svg, fn) {
      var b = document.createElement('button');
      b.className = 'icon-btn'; b.id = id; b.setAttribute('aria-label', label); b.innerHTML = svg;
      ov.querySelector('.t-atas').insertBefore(b, ov.querySelector('#tKostum'));
      b.addEventListener('click', fn);
      return b;
    },
    panelDaftar: panelDaftar,
    panelToggle: function (id) { panelTampil(panelAktif === id ? '' : id); },
    panelTutup: function () { panelTampil('', true); },
    terapkan: terapkan, isiGelembung: isiGelembung, jadwalBalik: jadwalBalik,
    kirimKeRobot: kirimKeRobot, aktivitas: aktivitas,
    mk: function () { return mk; },
    status: function () { return { terbuka: terbuka, menjawab: menjawab, bicaraAktif: bicaraAktif, micOn: micOn, tidur: tidurAktif, panel: panelAktif }; },
    setMood: function (t) { mood.textContent = t; },
    setCermin: function (e) { cermin = e || null; },
    moodAsli: function () { return kini ? kini.k[5] : 'Tenang'; },
    atur: function (o) { if (o && o.kunci) kunci = o.kunci; terapKostum(); },
    kostum: function () { return kostum; },
    katalog: function () { return KAT; },
    gambar: function () { gambarPanel(); },
    tab: function (id, nama, fn) { TAB_LUAR[id] = fn; TAB.push([id, nama]); gambarPanel(); }
  };
})();
