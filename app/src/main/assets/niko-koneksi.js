// Indikator koneksi + antrean pesan saat offline.
// Titik hijau/kuning/merah di header; saat merah, ketuk untuk melihat penyebab dan cara memperbaikinya.
// Pesan yang dikirim saat offline ditahan; begitu koneksi kembali, pengguna ditanya: kirim atau buang.
(function () {
  'use strict';
  var BURUK = { putus: 1, dns: 1, tls: 1, diblok: 1 };
  var INFO = {
    ok: ['Terhubung', 'Koneksi ke server Niko baik.', []],
    lambat: ['Koneksi lambat', 'Server bisa dijangkau tapi lambat, jadi jawaban bisa terlambat.', ['Pindah ke Wi-Fi atau tempat sinyal lebih kuat.', 'Coba lagi beberapa saat.']],
    putus: ['Tidak ada internet', 'HP tidak terhubung ke jaringan.', ['Nyalakan Wi-Fi atau data seluler.', 'Matikan mode pesawat.', 'Tekan "Cek lagi".']],
    dns: ['Alamat server tidak ditemukan (DNS)', 'Internet ada, tapi HP gagal mencari alamat server. Biasanya karena DNS Pribadi.', ['Buka Pengaturan → Jaringan & internet → DNS Pribadi.', 'Pilih "Mati" atau "Otomatis".', 'Atau ganti jaringan (Wi-Fi ↔ data seluler).', 'Tekan "Cek lagi".']],
    tls: ['Sambungan aman gagal', 'Terhubung tapi pertukaran sertifikat gagal. Bisa karena jaringan/VPN yang mengganggu atau jam HP salah.', ['Matikan VPN atau DNS Pribadi.', 'Pastikan tanggal & jam HP otomatis.', 'Coba jaringan lain.']],
    diblok: ['Server tidak bisa dijangkau', 'Sambungan ditolak atau diblokir oleh jaringan.', ['Ganti jaringan (Wi-Fi ↔ data seluler).', 'Matikan VPN/penyaring internet.', 'Coba lagi nanti.']],
    server: ['Server sedang bermasalah', 'Server menjawab dengan galat. Ini bukan masalah di HP kamu.', ['Tunggu sebentar lalu coba lagi.']],
    galat: ['Koneksi tidak stabil', 'Terjadi galat tak dikenal saat menghubungi server.', ['Coba ganti jaringan.', 'Tekan "Cek lagi".']]
  };
  var kini = { jenis: '?', ms: 0 };
  var antre = [];
  var ADA_BRIDGE = function () { return window.Android && typeof window.Android.cekKoneksi === 'function' && window.__cb; };
  var sedangCek = null;

  function el(tag, cls, teks) { var e = document.createElement(tag); if (cls) e.className = cls; if (teks != null) e.textContent = teks; return e; }

  // ---------- pengecekan ----------
  function cek() {
    if (sedangCek) return sedangCek;
    sedangCek = new Promise(function (res) {
      function selesai(r) {
        var sebelum = kini.jenis;
        kini = { jenis: INFO[r.jenis] ? r.jenis : 'galat', ms: r.ms || 0 };
        gambar();
        if (antre.length && !BURUK[kini.jenis] && (BURUK[sebelum] || sebelum === '?')) tanyaKirim();
        res(kini);
      }
      if (navigator.onLine === false) { selesai({ jenis: 'putus', ms: 0 }); return; }
      if (!ADA_BRIDGE()) { selesai({ jenis: 'ok', ms: 0 }); return; }
      var id = 'kn' + Date.now() + Math.random().toString(36).slice(2, 6), tuntas = false;
      var tm = setTimeout(function () { if (!tuntas) { tuntas = true; delete window.__cb[id]; selesai({ jenis: 'lambat', ms: 7000 }); } }, 7000);
      window.__cb[id] = function (t) {
        if (tuntas) return; tuntas = true; clearTimeout(tm);
        var r; try { r = JSON.parse(t); } catch (e) { r = { jenis: 'galat', ms: 0 }; }
        selesai(r);
      };
      try { window.Android.cekKoneksi(id); } catch (e) { tuntas = true; clearTimeout(tm); delete window.__cb[id]; selesai({ jenis: 'galat', ms: 0 }); }
    }).then(function (x) { sedangCek = null; return x; });
    return sedangCek;
  }

  // ---------- titik di header ----------
  var titik = el('button', 'chipK kn-titik');
  titik.id = 'koneksiTitik'; titik.setAttribute('aria-label', 'Status koneksi');
  titik.innerHTML = '<i></i><b></b>';
  var st = document.createElement('style');
  st.textContent =
    '.kn-titik{display:inline-flex;align-items:center;gap:6px;padding:7px 9px}' +
    '.kn-titik i{width:10px;height:10px;border-radius:50%;background:#64748b;display:block}' +
    '.kn-titik.ok i{background:#22c55e}.kn-titik.lambat i{background:#fbbf24}.kn-titik.buruk i{background:#ef4444;animation:knK 1.2s ease-in-out infinite}' +
    '.kn-titik b{font-size:11px;font-weight:700;min-width:0}.kn-titik b:empty{display:none}' +
    '@keyframes knK{50%{opacity:.35}}' +
    '#knLapis{position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.55);display:flex;align-items:flex-end;justify-content:center}' +
    '#knLapis[hidden]{display:none}' +
    '#knKartu{width:100%;max-width:480px;max-height:80vh;overflow:auto;background:var(--panel,#0d1322);color:var(--tx,#e8ecf8);border:1px solid var(--line,#1a2340);border-radius:20px 20px 0 0;padding:18px 18px calc(18px + env(safe-area-inset-bottom))}' +
    '#knKartu h3{margin:0 0 6px;font-size:16px;display:flex;align-items:center;gap:8px}#knKartu p{margin:0 0 10px;font-size:13.5px;line-height:1.5;opacity:.85}' +
    '#knKartu ol{margin:0 0 12px;padding-left:20px;font-size:13.5px;line-height:1.55}' +
    '#knKartu .kn-b{display:flex;gap:8px;flex-wrap:wrap;margin-top:6px}' +
    '#knKartu button{padding:9px 14px;border-radius:99px;border:1px solid var(--line,#1a2340);background:var(--raise,#141c33);color:inherit;font-size:13.5px;font-weight:600}' +
    '#knKartu button.utama{background:var(--a,#4f8cff);border-color:transparent;color:#fff}' +
    '#knKartu ul{list-style:none;margin:0 0 10px;padding:0;display:flex;flex-direction:column;gap:6px}' +
    '#knKartu li{padding:8px 12px;border-radius:12px;background:var(--raise,#141c33);font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}';
  document.head.appendChild(st);
  var chipKredit = document.getElementById('kreditChip');
  if (chipKredit && chipKredit.parentNode) chipKredit.parentNode.insertBefore(titik, chipKredit);
  else { var h = document.querySelector('header'); if (h) h.insertBefore(titik, h.querySelector('#menuBtn')); }

  function gambar() {
    var j = kini.jenis;
    titik.className = 'chipK kn-titik ' + (j === 'ok' ? 'ok' : j === 'lambat' ? 'lambat' : (BURUK[j] || j === 'server' || j === 'galat') ? 'buruk' : '');
    titik.querySelector('b').textContent = antre.length ? String(antre.length) : '';
    titik.title = j === '?' ? 'Mengecek koneksi…' : INFO[j][0];
    titik.setAttribute('aria-label', 'Status koneksi: ' + titik.title + (antre.length ? ', ' + antre.length + ' pesan tertunda' : ''));
    if (!lapis.hidden && mode === 'info') isiInfo();
  }

  // ---------- panel ----------
  var lapis = el('div'); lapis.id = 'knLapis'; lapis.hidden = true;
  var kartu = el('div'); kartu.id = 'knKartu'; lapis.appendChild(kartu);
  document.body.appendChild(lapis);
  var mode = 'info';
  lapis.addEventListener('click', function (e) { if (e.target === lapis) tutup(); });
  function tutup() { lapis.hidden = true; }
  function tombol(teks, fn, utama) { var b = el('button', utama ? 'utama' : '', teks); b.onclick = fn; return b; }

  function isiInfo() {
    mode = 'info'; kartu.textContent = '';
    var j = kini.jenis, inf = INFO[j] || ['Mengecek…', 'Sedang mengecek koneksi.', []];
    kartu.appendChild(el('h3', '', (j === 'ok' ? '🟢 ' : j === 'lambat' ? '🟡 ' : j === '?' ? '⚪ ' : '🔴 ') + inf[0]));
    kartu.appendChild(el('p', '', inf[1] + (kini.ms && (j === 'ok' || j === 'lambat') ? ' (' + kini.ms + ' ms)' : '')));
    if (inf[2].length) {
      kartu.appendChild(el('p', '', 'Cara memperbaiki:'));
      var ol = el('ol'); inf[2].forEach(function (s) { ol.appendChild(el('li', '', s)); }); kartu.appendChild(ol);
    }
    if (antre.length) kartu.appendChild(el('p', '', '📨 ' + antre.length + ' pesan menunggu dikirim.'));
    var b = el('div', 'kn-b');
    b.appendChild(tombol('Cek lagi', function () { kini = { jenis: '?', ms: 0 }; gambar(); cek(); }, true));
    if (antre.length && !BURUK[kini.jenis]) b.appendChild(tombol('Lihat pesan tertunda', isiTanya));
    b.appendChild(tombol('Tutup', tutup));
    kartu.appendChild(b);
  }
  function isiTanya() {
    mode = 'tanya'; kartu.textContent = '';
    kartu.appendChild(el('h3', '', '📡 Koneksi kembali'));
    kartu.appendChild(el('p', '', 'Ada ' + antre.length + ' pesan yang tertahan saat offline. Mau dilanjutkan?'));
    var ul = el('ul');
    antre.forEach(function (a) { ul.appendChild(el('li', '', String(a.tampil || a.teks).slice(0, 80))); });
    kartu.appendChild(ul);
    var b = el('div', 'kn-b');
    b.appendChild(tombol('Kirim semua', kirimAntre, true));
    b.appendChild(tombol('Buang', buangAntre));
    b.appendChild(tombol('Nanti', tutup));
    kartu.appendChild(b);
  }
  function tanyaKirim() { if (!antre.length) return; isiTanya(); lapis.hidden = false; }
  titik.onclick = function () { isiInfo(); lapis.hidden = false; cek(); };

  // ---------- antrean ----------
  var minta0 = window.minta;
  function tahan(item) {
    antre.push(item);
    item.balasan.textContent = '📡 Tidak ada koneksi. Pesan ditahan; nanti kutanya mau dikirim atau tidak.';
    try { var n = item.balasan.nextSibling; if (n && n.classList && n.classList.contains('aksiMsg')) n.remove(); } catch (e) {}
    gambar();
  }
  function tungguSelesai() {
    return new Promise(function (res) {
      (function tik() { var sibuk = false; try { sibuk = !!window.sedangMenjawab || (typeof sedangMenjawab !== 'undefined' && !!sedangMenjawab); } catch (e) {} if (!sibuk) res(); else setTimeout(tik, 400); })();
    });
  }
  async function kirimAntre() {
    var a = antre.splice(0, antre.length); tutup(); gambar();
    for (var i = 0; i < a.length; i++) {
      await tungguSelesai();
      var it = a[i];
      if (!it.balasan.isConnected) continue;
      it.balasan.textContent = '…';
      try { if (window.NikoMD) NikoMD.menunggu(it.balasan); } catch (e) {}
      try { await minta0(it.balasan, it.teks, it.asal, it.tampil); } catch (e) {}
    }
  }
  function buangAntre() {
    var a = antre.splice(0, antre.length); tutup(); gambar();
    a.forEach(function (it) {
      it.balasan.textContent = 'Pesan tidak dikirim.';
      try { if (typeof tombolUlang === 'function') tombolUlang(it.balasan, it.teks, it.asal, it.tampil); } catch (e) {}
    });
  }

  if (typeof minta0 === 'function') {
    window.minta = async function (balasan, teks, asal, tampil) {
      var item = { balasan: balasan, teks: teks, asal: asal, tampil: tampil };
      if (BURUK[kini.jenis] || navigator.onLine === false) {
        var r = await cek();                           // cek ulang sebentar: mungkin sudah pulih
        if (BURUK[r.jenis] || navigator.onLine === false) { tahan(item); return; }
      }
      var hasil = await minta0.apply(this, arguments);
      try {
        if (/^(Tidak ada koneksi|Internet terlalu)/.test(balasan.textContent || '')) {
          var r2 = await cek();
          if (BURUK[r2.jenis]) tahan(item);
        }
      } catch (e) {}
      return hasil;
    };
  }

  // ---------- jadwal pengecekan ----------
  window.addEventListener('online', function () { cek(); });
  window.addEventListener('offline', function () { kini = { jenis: 'putus', ms: 0 }; gambar(); });
  setInterval(function () { if (!document.hidden) cek(); }, antre.length ? 8000 : 30000);
  setInterval(function () { if (!document.hidden && antre.length && BURUK[kini.jenis]) cek(); }, 8000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) cek(); });
  window.NikoKoneksi = { cek: cek, status: function () { return { jenis: kini.jenis, antre: antre.length }; } };
  gambar();
  setTimeout(cek, 1500);
})();
