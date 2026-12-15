/* niko-kenangan.js
 * Layar Teman: ingatan otomatis, level kedekatan, sapaan pintar, dan kostum yang terbuka bertahap.
 * - Ingatan: fakta tentang pengguna (nama, umur, suka, tinggal, sekolah, acara) dicatat dari obrolan di layar Teman,
 *   memakai pola kalimat di HP (tanpa panggilan AI tambahan, jadi tidak memakai kredit).
 *   Daftarnya sama dengan "ingatan" bawaan aplikasi (kunci niko-ingatan), jadi perintah
 *   "apa yang kamu ingat" dan "lupakan ingatan 1" tetap berlaku.
 * - Level kedekatan: poin naik tiap ngobrol dan tiap hari berturut-turut. Level membuka kostum dan mengubah gaya bicara.
 * - Sapaan: menyinggung acara yang pernah diceritakan, memanggil nama, menyebut hari berturut-turut.
 * Semua data disimpan di HP ini (localStorage). Dimuat SETELAH niko-teman.js.
 */
(function () {
  'use strict';
  var T = window.NikoTeman;
  if (!T) return;

  var K_ING = 'niko-ingatan', K_LV = 'teman-lv', K_ACARA = 'teman-acara', MAKS_ING = 30, MAKS_OTOMATIS = 24;

  function baca(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function tulis(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function hari(ts) { var x = new Date(ts || Date.now()); return x.getFullYear() + '-' + p2(x.getMonth() + 1) + '-' + p2(x.getDate()); }
  function awalHari(ts) { var x = new Date(ts || Date.now()); x.setHours(0, 0, 0, 0); return x.getTime(); }
  function el(tag, cls, teks) { var e = document.createElement(tag); if (cls) e.className = cls; if (teks != null) e.textContent = teks; return e; }
  function sinkronIndex() { try { if (typeof window.muatIngatan === 'function') window.muatIngatan(); } catch (e) {} }

  // ================= level kedekatan =================
  var LEVEL = [['Kenalan', 0], ['Teman Baru', 25], ['Teman', 80], ['Akrab', 180], ['Sahabat', 350]];
  var BUKA = { warna: { '#f6f7fb': 1, '#fff1d6': 1, '#d9f7ea': 2, '#dcecff': 3, '#ffe0ec': 4, '#ece4ff': 5 } };
  var NAMA_BUKA = { '#fff1d6': 'warna Krem', '#d9f7ea': 'warna Mint', '#dcecff': 'warna Biru', '#ffe0ec': 'warna Pink', '#ece4ff': 'warna Ungu' };
  BUKA.fitur = { warnasendiri: 2 };
  NAMA_BUKA.warnasendiri = 'Warna sendiri';
  // Daftar kostum dan level bukanya diambil dari katalog di niko-teman.js (satu sumber).
  (T.katalog ? T.katalog() : []).forEach(function (sl) {
    BUKA[sl.id] = {};
    sl.item.forEach(function (i) { if (i[0]) { BUKA[sl.id][i[0]] = i[2]; NAMA_BUKA[i[0]] = i[1]; } });
  });
  var GAYA = [
    'bicaralah sopan dan ramah',
    'bicaralah ramah dan hangat',
    'bicaralah santai seperti teman, boleh pakai emoji sesekali',
    'bicaralah akrab seperti teman dekat, hangat dan penuh perhatian',
    'bicaralah seperti sahabat sejati: sangat akrab, jujur, hangat, dan ingat cerita lama'
  ];
  var d = baca(K_LV, null) || {};
  d = { xp: +d.xp || 0, hari: d.hari || '', streak: +d.streak || 0, xpHari: +d.xpHari || 0, tglXp: d.tglXp || '', terakhir: +d.terakhir || 0,
    koin: +d.koin || 0, koinHari: +d.koinHari || 0, tglKoin: d.tglKoin || '', beli: (d.beli && typeof d.beli === 'object') ? d.beli : {}, misi: (d.misi && typeof d.misi === 'object') ? d.misi : {} };
  function simpanLv() { tulis(K_LV, d); }
  function levelDari(xp) { var l = 1; for (var i = 0; i < LEVEL.length; i++) if (xp >= LEVEL[i][1]) l = i + 1; return l; }
  function level() { return levelDari(d.xp); }

  function kunci(jenis, nilai) {
    var tabel = BUKA[jenis];
    if (!tabel || !nilai) return 0;
    var perlu = tabel[nilai] || 1;
    if (d.beli[jenis + ':' + nilai]) return 0;       // sudah dibeli di toko
    return perlu > level() ? perlu : 0;
  }
  // ---- koin & toko
  var HARGA = { 2: 40, 3: 90, 4: 160, 5: 300 };
  function harga(lv) { return HARGA[lv] || 40 * lv; }
  function tambahKoin(n, batasHarian) {
    if (batasHarian) {
      if (d.tglKoin !== hari()) { d.tglKoin = hari(); d.koinHari = 0; }
      n = Math.min(n, batasHarian - d.koinHari);
      if (n <= 0) return 0;
      d.koinHari += n;
    }
    d.koin += n; simpanLv(); segarUI();
    return n;
  }
  // ---- misi harian: tiga tugas kecil, hadiahnya koin (otomatis diberikan saat selesai)
  var MISI = [
    ['chat', 'Ngobrol 5 kali', 5, 10],
    ['kostum', 'Ganti kostum sekali', 1, 5],
    ['ingat', 'Ceritakan sesuatu tentangmu (aku catat)', 1, 8]
  ];
  function misiHariIni() {
    if (d.misi.tgl !== hari()) d.misi = { tgl: hari(), n: {}, ok: {} };
    return d.misi;
  }
  function misiMaju(id, n) {
    var m = misiHariIni();
    for (var i = 0; i < MISI.length; i++) {
      var x = MISI[i];
      if (x[0] !== id || m.ok[id]) continue;
      m.n[id] = (m.n[id] || 0) + (n || 1);
      if (m.n[id] >= x[2]) {
        m.ok[id] = 1; m.n[id] = x[2];
        tambahKoin(x[3]);
        tampilToast('✅ Misi selesai: ' + x[1], '+' + x[3] + ' koin');
        if (MISI.every(function (z) { return m.ok[z[0]]; }) && !m.semua) { m.semua = 1; tambahKoin(15); setTimeout(function () { tampilToast('🏆 Semua misi hari ini beres!', '+15 koin bonus'); }, 2600); }
      }
      simpanLv(); segarUI();
    }
  }
  function bukaDi(lv) {
    var o = [];
    Object.keys(BUKA).forEach(function (j) { Object.keys(BUKA[j]).forEach(function (k) { if (BUKA[j][k] === lv && NAMA_BUKA[k]) o.push(NAMA_BUKA[k]); }); });
    return o;
  }

  // ---- toast kecil (dipakai untuk "aku catat" dan naik level; tidak menimpa gelembung jawaban)
  var st = document.createElement('style');
  st.textContent =
    '#tToast{position:absolute;left:50%;top:calc(env(safe-area-inset-top) + 66px);transform:translateX(-50%);z-index:6;max-width:88%;' +
      'padding:9px 14px;border-radius:16px;background:var(--panel);border:1px solid var(--aura);font-size:13px;line-height:1.4;text-align:center;' +
      'box-shadow:0 10px 30px rgba(0,0,0,.45);animation:tToast .3s ease-out}' +
    '#tToast[hidden]{display:none}#tToast small{display:block;color:var(--mut);font-size:11.5px}' +
    '@keyframes tToast{from{opacity:0;transform:translate(-50%,-8px)}to{opacity:1;transform:translate(-50%,0)}}' +
    '.t-lvh{display:flex;justify-content:space-between;align-items:baseline;font-weight:700;margin:4px 0 8px}' +
    '.t-lvh span:last-child{color:var(--mut);font-size:12.5px;font-weight:500}' +
    '.t-bar{height:10px;border-radius:99px;background:var(--raise);overflow:hidden}' +
    '.t-bar i{display:block;height:100%;border-radius:99px;background:var(--aura);transition:width .6s ease,background .8s}' +
    '.t-ing{list-style:none;display:flex;flex-direction:column;gap:6px;margin:0;padding:0}' +
    '.t-ing li{display:flex;align-items:center;gap:8px;padding:8px 12px;border-radius:14px;background:var(--raise);border:1px solid var(--line);font-size:13.5px}' +
    '.t-ing li span{flex:1;min-width:0;word-wrap:break-word}' +
    '.t-ing li button{flex:none;width:26px;height:26px;border-radius:50%;color:var(--mut);border:1px solid var(--line)}' +
    '.t-kosong{color:var(--mut);font-size:13px;margin:2px 0}' +
    '.t-cat{display:block;color:var(--mut);font-size:11.5px;margin-top:10px;line-height:1.45}';
  document.head.appendChild(st);

  var toast = el('div'); toast.id = 'tToast'; toast.hidden = true; toast.setAttribute('role', 'status');
  T.ov.appendChild(toast);
  var tToast = 0;
  function tampilToast(utama, kecil, aksi) {
    toast.textContent = '';
    toast.appendChild(document.createTextNode(utama));
    if (kecil) toast.appendChild(el('small', '', kecil));
    toast.hidden = false;
    toast.onclick = function () { toast.hidden = true; if (aksi) aksi(); };
    clearTimeout(tToast);
    tToast = setTimeout(function () { toast.hidden = true; }, 5500);
  }

  // ---- lencana level di judul
  var lencana = el('span', 't-lv', 'Lv 1');
  T.judul.querySelector('b').appendChild(lencana);
  var koinLencana = el('span', 't-lv t-koin', '🪙 0');
  T.judul.querySelector('b').appendChild(koinLencana);

  function naikLevel(lv) {
    var buka = bukaDi(lv);
    tampilToast('🎉 Naik level! Kita sekarang "' + LEVEL[lv - 1][0] + '" (Lv ' + lv + ')', buka.length ? 'Terbuka: ' + buka.join(', ') : '');
    T.atur({ kunci: kunci });
    setTimeout(function () { try { T.terapkan('victory'); T.jadwalBalik(5000); } catch (e) {} }, 600);
  }
  function tambahXp(n) {
    if (d.tglXp !== hari()) { d.tglXp = hari(); d.xpHari = 0; }
    n = Math.min(n, 60 - d.xpHari);                  // batas harian: 60 poin, supaya tidak bisa dikebut dalam sehari
    if (n <= 0) return;
    var sebelum = level();
    d.xp += n; d.xpHari += n;
    simpanLv();
    segarUI();
    var sesudah = level();
    if (sesudah > sebelum) { tambahKoin(25); naikLevel(sesudah); }
  }
  function cekHarian() {
    var sekarang = hari();
    if (d.hari === sekarang) return;
    var kemarin = hari(Date.now() - 86400000);
    d.streak = d.hari === kemarin ? d.streak + 1 : 1;
    d.hari = sekarang;
    simpanLv();
    tambahXp(10 + Math.min(d.streak, 5));
    var bonus = 15 + Math.min(d.streak, 5) * 2;
    tambahKoin(bonus);
    setTimeout(function () { tampilToast('🪙 +' + bonus + ' koin (hadiah datang hari ini)', 'Tukar di tab Toko pada menu Kostum'); }, 1200);
  }

  // ================= ingatan otomatis =================
  var AKHIR = '(?=\\s+(?:dan|tapi|karena|soalnya|sejak|terus|lalu|yang)\\b|[.,!?;]|$)';
  var KATA_ACARA = '(?:ujian|ulangan|tes|presentasi|interview|wawancara|lomba|rapat|deadline|pertandingan|turnamen|praktikum|sidang|konser|perjalanan|liburan|operasi|kontrol|check ?up|pentas|audisi)';
  var RE = {
    nama: new RegExp('\\b(?:namaku|nama saya|panggil(?:\\s+aku|\\s+saya)?|aku dipanggil|saya dipanggil)\\s+(?:adalah\\s+)?([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ\'\\-]{1,19})\\b', 'i'),
    umur: /\b(?:umur(?:ku| saya)|usiaku|usia saya)\s+(?:sekarang\s+)?(\d{1,2})\b|\b(?:aku|saya)\s+(\d{1,2})\s+tahun\b/i,
    tinggal: new RegExp('\\b(?:aku|saya)\\s+(?:tinggal|berasal|lahir|besar)\\s+(?:di|dari)\\s+([^.,!?;]{2,30}?)' + AKHIR, 'i'),
    sekolah: new RegExp('\\b(?:aku|saya)\\s+(?:sekolah|kuliah|bekerja|kerja|magang)\\s+(?:di|sebagai)\\s+([^.,!?;]{2,35}?)' + AKHIR, 'i'),
    kelas: /\b(?:aku|saya)\s+(?:sekarang\s+)?(?:duduk di\s+)?(kelas|semester)\s+(\d{1,2}|[ivx]{1,4}|satu|dua|tiga|empat|lima|enam|tujuh|delapan)\b/i,
    suka: new RegExp('\\b(?:aku|saya|gue|gw)\\s+(?:sangat |paling |lagi |banget )?(?:suka|senang|gemar|hobi|doyan)\\s+(?:banget\\s+)?(?:sama\\s+|dengan\\s+|main\\s+)?([^.,!?;]{2,40}?)' + AKHIR, 'i'),
    takSuka: new RegExp('\\b(?:aku|saya|gue|gw)\\s+(?:tidak|nggak|gak|ga|kurang|nggak terlalu)\\s+(?:suka|senang)\\s+([^.,!?;]{2,40}?)' + AKHIR + '|\\b(?:aku|saya)\\s+benci\\s+([^.,!?;]{2,40}?)' + AKHIR, 'i'),
    ultah: /\bulang tahun(?:ku| saya)\s+(?:(?:tanggal|tgl|pada|di)\s+)?(\d{1,2}\s+[A-Za-z]{3,10}|[A-Za-z]{3,10}\s+\d{1,2})/i
  };
  var RE_ACARA1 = new RegExp('\\b(?:(besok|lusa|nanti malam|nanti sore|hari ini|minggu depan|bulan depan)\\s+)?(?:aku|saya)\\s+(?:(?:ada|mau|akan|harus|bakal|lagi mau)\\s+(?:ada\\s+)?)?(' + KATA_ACARA + '[^.,!?;]{0,35}?)' + AKHIR, 'i');
  var RE_ACARA2 = new RegExp('\\b(besok|lusa|nanti malam|nanti sore|hari ini|minggu depan|bulan depan)\\s+(?:ada\\s+)?(' + KATA_ACARA + '[^.,!?;]{0,35}?)' + AKHIR, 'i');
  var SINGKIR = /^(kamu|dirimu|kau|anda|ini|itu|banget|sekali|apa|siapa|bagaimana|gimana)$/i;
  var TUNGGAL = { 'Nama pengguna: ': 1, 'Umur pengguna: ': 1, 'Tinggal di: ': 1, 'Sekolah/kerja: ': 1, 'Kelas/semester: ': 1, 'Ulang tahun: ': 1 };

  function rapi(x) { return String(x).replace(/\s+/g, ' ').replace(/^[\s"'“”]+|[\s"'“”]+$/g, '').trim(); }
  function kapital(x) { return x.charAt(0).toUpperCase() + x.slice(1); }
  function ekstrak(kalimat) {
    var o = [], m;
    if ((m = RE.nama.exec(kalimat)) && !SINGKIR.test(m[1])) o.push(['Nama pengguna: ', kapital(rapi(m[1]))]);
    if ((m = RE.umur.exec(kalimat))) { var u = +(m[1] || m[2]); if (u >= 5 && u <= 99) o.push(['Umur pengguna: ', u + ' tahun']); }
    if ((m = RE.tinggal.exec(kalimat))) o.push(['Tinggal di: ', kapital(rapi(m[1]))]);
    if ((m = RE.sekolah.exec(kalimat))) o.push(['Sekolah/kerja: ', rapi(m[1])]);
    if ((m = RE.kelas.exec(kalimat))) o.push(['Kelas/semester: ', rapi(m[1] + ' ' + m[2])]);
    if ((m = RE.takSuka.exec(kalimat))) { var ts = rapi(m[1] || m[2]); if (!SINGKIR.test(ts)) o.push(['Tidak suka: ', ts]); }
    else if ((m = RE.suka.exec(kalimat))) { var su = rapi(m[1]); if (!SINGKIR.test(su)) o.push(['Suka: ', su]); }
    if ((m = RE.ultah.exec(kalimat))) o.push(['Ulang tahun: ', rapi(m[1])]);
    return o;
  }
  function jatuhTempo(kata) {
    var h = awalHari(), k = String(kata || '').toLowerCase(), hariKe = 0;
    if (k === 'besok') hariKe = 1; else if (k === 'lusa') hariKe = 2; else if (k === 'minggu depan') hariKe = 7; else if (k === 'bulan depan') hariKe = 30;
    return h + hariKe * 86400000 + 86399000;
  }
  function ekstrakAcara(kalimat) {
    if (/\b(?:tadi|kemarin|barusan|sudah|udah|baru saja|baru aja|tadi pagi|semalam)\b/i.test(kalimat)) return null;   // sudah lewat
    var m = RE_ACARA1.exec(kalimat), waktu, apa;
    if (m) { waktu = m[1]; apa = m[2]; }
    else if ((m = RE_ACARA2.exec(kalimat))) { waktu = m[1]; apa = m[2]; }
    else return null;
    apa = rapi(apa).toLowerCase();
    if (apa.length < 4) return null;
    return { t: apa, due: jatuhTempo(waktu), ts: Date.now(), tanya: false, sem: '' };
  }

  var terakhirDicatat = null;
  function pelajari(tanya) {
    var t = rapi(tanya);
    if (t.length < 4 || t.length > 500) return;
    if (/^(?:tolong\s+)?(?:lupakan|hapus|ingat|ingatlah|catat|apa\s+(?:saja\s+)?yang|lihat\s+ingatan|daftar\s+ingatan)/i.test(t)) return;   // perintah ingatan ditangani aplikasi
    var kal = t.split(/(?<=[.!?])\s+|\n+/).filter(function (k) { return k && !/\?\s*$/.test(k); });
    var fakta = [], acara = [];
    kal.forEach(function (k) {
      ekstrak(k).forEach(function (f) { fakta.push(f); });
      var a = ekstrakAcara(k); if (a) acara.push(a);
    });
    var tambah = [];
    if (fakta.length) {
      var ing = baca(K_ING, []);
      if (!Array.isArray(ing)) ing = [];
      fakta.forEach(function (f) {
        var teks = f[0] + f[1];
        if (TUNGGAL[f[0]]) ing = ing.filter(function (x) { return String(x).indexOf(f[0]) !== 0; });
        if (ing.some(function (x) { return String(x).toLowerCase() === teks.toLowerCase(); })) return;
        if (ing.length >= MAKS_OTOMATIS) return;
        ing.push(teks); tambah.push(teks);
      });
      if (tambah.length) { tulis(K_ING, ing.slice(0, MAKS_ING)); sinkronIndex(); misiMaju('ingat'); }
    }
    var acaraBaru = [];
    if (acara.length) {
      var ac = baca(K_ACARA, []);
      if (!Array.isArray(ac)) ac = [];
      acara.forEach(function (a) {
        if (ac.some(function (x) { return x.t === a.t && hari(x.due) === hari(a.due); })) return;
        ac.push(a); acaraBaru.push(a);
      });
      if (acaraBaru.length) tulis(K_ACARA, ac.slice(-10));
    }
    var daftar = tambah.concat(acaraBaru.map(function (a) { return 'Acara: ' + a.t; }));
    if (!daftar.length) return;
    terakhirDicatat = { teks: tambah, acara: acaraBaru };
    tampilToast('🧠 Aku catat: ' + daftar[0] + (daftar.length > 1 ? ' (+' + (daftar.length - 1) + ' lagi)' : ''), 'Ketuk untuk membatalkan', batalkanCatat);
    segarPanel();
  }
  function batalkanCatat() {
    var c = terakhirDicatat; terakhirDicatat = null;
    if (!c) return;
    if (c.teks.length) {
      var ing = baca(K_ING, []).filter(function (x) { return c.teks.indexOf(x) < 0; });
      tulis(K_ING, ing); sinkronIndex();
    }
    if (c.acara.length) {
      var ac = baca(K_ACARA, []).filter(function (x) { return !c.acara.some(function (a) { return a.t === x.t && a.due === x.due; }); });
      tulis(K_ACARA, ac);
    }
    segarPanel();
  }

  function namaPengguna() {
    var ing = baca(K_ING, []);
    for (var i = ing.length - 1; i >= 0; i--) if (String(ing[i]).indexOf('Nama pengguna: ') === 0) return String(ing[i]).slice(15);
    return '';
  }
  function acaraAktif() {
    var batas = awalHari() - 7 * 86400000;
    var ac = baca(K_ACARA, []).filter(function (a) { return a && a.due >= batas; });
    return ac;
  }
  function acaraMendatang() {
    var h = awalHari();
    return acaraAktif().filter(function (a) { return a.due >= h && a.due < h + 3 * 86400000; }).map(function (a) { return a.t; }).join(', ');
  }

  // ---- konteks untuk AI (hanya saat layar Teman terbuka): gaya bicara menurut level, nama, acara
  function temanKonteks() {
    var b = ['Kamu adalah "Teman", maskot yang menjadi sahabat pengguna. Gaya bicara: ' + GAYA[level() - 1] + '.'];
    var nama = namaPengguna();
    if (nama) b.push('Panggil pengguna "' + nama + '".');
    var ac = acaraMendatang();
    if (ac) b.push('Pengguna pernah bercerita punya acara: ' + ac + ' (singgung dengan hangat hanya bila relevan).');
    b.push('Jawab ringkas, maksimal 4 kalimat, tanpa markdown atau daftar, supaya enak dibacakan, kecuali pengguna meminta penjelasan panjang.');
    return '[' + b.join(' ') + ']\n';
  }
  var ktxAsli = typeof window.konteksIngatan === 'function' ? window.konteksIngatan : null;
  if (ktxAsli) {
    window.konteksIngatan = function () {
      var r = ktxAsli.apply(this, arguments);
      try { if (T.status().terbuka) return r + temanKonteks(); } catch (e) {}
      return r;
    };
  }

  // ================= sapaan pintar =================
  var pertama = false;
  function sapaan() {
    var nama = namaPengguna(), lv = level(), n = new Date(), mulai = awalHari();
    var ac = acaraAktif(), i, a;
    for (i = 0; i < ac.length; i++) {                // acara kemarin atau lebih lama: tanyakan hasilnya
      a = ac[i];
      if (!a.tanya && a.due < mulai) {
        a.tanya = true; tulis(K_ACARA, ac);
        return { t: 'Kemarin kamu bilang ada ' + a.t + '. Gimana, lancar' + (nama ? ', ' + nama : '') + '?', e: 'curious' };
      }
    }
    for (i = 0; i < ac.length; i++) {                // acara hari ini atau besok: beri semangat
      a = ac[i];
      if (a.due >= mulai && a.due < mulai + 2 * 86400000 && a.sem !== hari()) {
        a.sem = hari(); tulis(K_ACARA, ac);
        return { t: (a.due < mulai + 86400000 ? 'Hari ini' : 'Besok') + ' kamu ada ' + a.t + ' ya. Semangat' + (nama ? ', ' + nama : '') + '! 💪', e: 'hopeful' };
      }
    }
    var jam = n.getHours(), waktu = jam < 11 ? 'pagi' : jam < 15 ? 'siang' : jam < 18 ? 'sore' : 'malam', t;
    if (pertama && !nama) return { t: 'Hai! Aku Teman. Senang kenalan! Siapa namamu?', e: 'happy' };
    var lama = d.terakhir && (Date.now() - d.terakhir > 3 * 86400000);
    if (lama && lv >= 3) t = 'Lama nggak ngobrol! Aku kangen' + (nama ? ', ' + nama : '') + '. Cerita dong, apa kabar?';
    else if (lv === 1) t = 'Selamat ' + waktu + (nama ? ', ' + nama : '') + '. Ada yang bisa kubantu?';
    else if (lv === 2) t = 'Halo' + (nama ? ', ' + nama : '') + '! Apa kabar hari ini?';
    else if (lv === 3) t = 'Hai' + (nama ? ' ' + nama : '') + '! Senang kamu mampir 😄';
    else if (lv === 4) t = (nama ? 'Eh, ' + nama + '! ' : 'Eh! ') + 'Kangen nih. Cerita dong, harimu gimana?';
    else t = 'Akhirnya datang juga' + (nama ? ', ' + nama : '') + '! Aku tungguin lho 🤗 Gimana harimu?';
    if (d.streak >= 3) t += ' 🔥 ' + d.streak + ' hari berturut-turut!';
    return { t: t, e: 'happy' };
  }

  // ================= panel Kedekatan =================
  var panel = el('div');
  T.panelDaftar('dekat', panel);
  function segarUI() {
    var lv = level();
    lencana.textContent = 'Lv ' + lv;
    koinLencana.textContent = '🪙 ' + d.koin;
    segarPanel();
  }
  function segarPanel() {
    if (panel.hidden) return;
    var lv = level(), cur = LEVEL[lv - 1][1], nxt = lv < LEVEL.length ? LEVEL[lv][1] : null;
    panel.textContent = '';
    var kep = el('div', 't-ph'); kep.appendChild(el('b', '', 'Kedekatan'));
    var x = el('button', 'icon-btn'); x.setAttribute('aria-label', 'Tutup'); x.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>';
    x.onclick = function () { T.panelTutup(); };
    kep.appendChild(x); panel.appendChild(kep);

    var lh = el('div', 't-lvh'); lh.appendChild(el('span', '', 'Lv ' + lv + ' · ' + LEVEL[lv - 1][0]));
    lh.appendChild(el('span', '', nxt ? d.xp + ' / ' + nxt + ' poin' : d.xp + ' poin · level tertinggi'));
    panel.appendChild(lh);
    var bar = el('div', 't-bar'), isi = el('i');
    isi.style.width = (nxt ? Math.max(4, Math.min(100, (d.xp - cur) / (nxt - cur) * 100)) : 100) + '%';
    bar.appendChild(isi); panel.appendChild(bar);
    if (d.streak > 0) panel.appendChild(el('div', 't-pl', '🔥 ' + d.streak + ' hari berturut-turut'));
    if (nxt) {
      var b = bukaDi(lv + 1);
      panel.appendChild(el('div', 't-pl', 'Lv ' + (lv + 1) + ' (' + LEVEL[lv][0] + ') membuka: ' + (b.length ? b.join(', ') : 'gaya bicara yang lebih akrab')));
    }
    panel.appendChild(el('div', 't-pl', '🎯 Misi hari ini'));
    var mi = misiHariIni(), ulm = el('ul', 't-ing');
    MISI.forEach(function (x) {
      var li = el('li'); li.appendChild(el('span', '', (mi.ok[x[0]] ? '✅ ' : '⬜ ') + x[1] + (x[2] > 1 ? ' (' + (mi.n[x[0]] || 0) + '/' + x[2] + ')' : '') + ' · 🪙 ' + x[3]));
      ulm.appendChild(li);
    });
    panel.appendChild(ulm);
    panel.appendChild(el('div', 't-pl', 'Poin didapat dari ngobrol (maks. 60 per hari) dan dari datang tiap hari.'));

    panel.appendChild(el('div', 't-pl', 'Yang aku ingat tentangmu'));
    var ing = baca(K_ING, []), ac = acaraAktif();
    var ul = el('ul', 't-ing');
    ing.forEach(function (teks, i) {
      var li = el('li'); li.appendChild(el('span', '', teks));
      var h = el('button', '', '×'); h.setAttribute('aria-label', 'Lupakan: ' + teks);
      h.onclick = function () { var a = baca(K_ING, []); a.splice(i, 1); tulis(K_ING, a); sinkronIndex(); segarPanel(); };
      li.appendChild(h); ul.appendChild(li);
    });
    ac.forEach(function (a) {
      var li = el('li'); li.appendChild(el('span', '', 'Acara: ' + a.t + ' (' + new Date(a.due).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) + ')'));
      var h = el('button', '', '×'); h.setAttribute('aria-label', 'Lupakan acara: ' + a.t);
      h.onclick = function () { tulis(K_ACARA, baca(K_ACARA, []).filter(function (z) { return !(z.t === a.t && z.due === a.due); })); segarPanel(); };
      li.appendChild(h); ul.appendChild(li);
    });
    if (ul.children.length) panel.appendChild(ul);
    else panel.appendChild(el('div', 't-kosong', 'Belum ada. Ceritakan sesuatu, misalnya "aku suka basket" atau "besok aku ujian".'));

    if (ul.children.length) {
      var lupa = el('button', 't-chip', 'Lupakan semua'); lupa.style.marginTop = '10px';
      lupa.onclick = function () {
        if (!lupa.dataset.yakin) { lupa.dataset.yakin = '1'; lupa.textContent = 'Ketuk lagi untuk menghapus semua'; return; }
        tulis(K_ING, []); tulis(K_ACARA, []); sinkronIndex(); segarPanel();
      };
      panel.appendChild(lupa);
    }
    panel.appendChild(el('small', 't-cat', 'Semua ingatan disimpan di HP ini saja dan dicatat dari obrolan di layar Teman. Kamu juga bisa mengetik "apa yang kamu ingat" atau "ingat bahwa …".'));
  }
  T.judul.addEventListener('click', function () { segarPanel0(); });
  function segarPanel0() { T.panelToggle('dekat'); }
  T.pada('panel', function (id) { if (id === 'dekat') { panel.hidden = false; segarPanel(); } });

  // ================= sambungan ke layar Teman =================
  T.atur({ kunci: kunci });
  T.pada('buka', function () {
    var kosong = !document.querySelector('#chat .msg.ai');
    var barusan = d.terakhir && (Date.now() - d.terakhir < 30 * 60 * 1000);
    pertama = d.xp === 0 && !d.hari;                 // sebelum poin harian ditambahkan
    cekHarian();
    if (!kosong && barusan) return;                  // baru saja ngobrol: tampilkan jawaban terakhir, jangan menyapa ulang
    var s = sapaan();
    T.isiGelembung(s.t, false);
    T.terapkan(s.e);
    T.jadwalBalik(6000);
  });
  T.pada('tutup', function () { d.terakhir = Date.now(); simpanLv(); toast.hidden = true; });
  T.pada('jawab', function (suara, tanya) {
    if (tanya) pelajari(tanya);
    tambahXp(3);
    tambahKoin(2, 30);
    misiMaju('chat');
  });
  T.pada('kostum', function () { misiMaju('kostum'); });

  // ================= Toko =================
  var yakin = '';
  function daftarBarang() {
    var o = [];
    (T.katalog() || []).forEach(function (sl) {
      sl.item.forEach(function (i) {
        if (!i[0]) return;
        var lv = kunci(sl.id, i[0]);
        if (lv) o.push({ k: sl.id + ':' + i[0], nama: i[1], lv: lv, h: harga(i[2]) });
      });
    });
    var lw = kunci('fitur', 'warnasendiri');
    if (lw) o.push({ k: 'fitur:warnasendiri', nama: '🎨 Warna sendiri', lv: lw, h: harga(BUKA.fitur.warnasendiri) });
    o.sort(function (a, b) { return a.h - b.h; });
    return o;
  }
  function belanja(b) {
    if (d.koin < b.h) { tampilToast('Koinmu belum cukup', 'Kurang ' + (b.h - d.koin) + ' koin. Ngobrol & datang tiap hari untuk menambah.'); return; }
    if (yakin !== b.k) { yakin = b.k; T.gambar(); return; }
    d.koin -= b.h; d.beli[b.k] = 1; yakin = '';
    simpanLv(); T.atur({ kunci: kunci }); segarUI();
    tampilToast('🛍️ Dibeli: ' + b.nama, 'Sisa ' + d.koin + ' koin');
  }
  if (T.tab) T.tab('toko', '🪙 Toko', function (isi) {
    isi.appendChild(el('div', 't-pl', 'Koinmu: 🪙 ' + d.koin + ' · dapat dari ngobrol, hadiah harian, dan naik level.'));
    var brg = daftarBarang();
    if (!brg.length) { isi.appendChild(el('div', 't-kosong', 'Semua sudah terbuka. Keren!')); return; }
    brg.forEach(function (b) {
      var c = el('button', 't-chip' + (d.koin < b.h ? ' kunci' : ''));
      c.textContent = yakin === b.k ? 'Beli ' + b.nama + '? Ketuk lagi · 🪙 ' + b.h : b.nama + ' · 🪙 ' + b.h;
      c.onclick = function () { belanja(b); };
      isi.appendChild(c);
    });
  });
  segarUI();
})();
