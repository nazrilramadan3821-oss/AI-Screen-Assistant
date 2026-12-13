/* niko-net.js
 * Mengalihkan fetch() ke server Niko (*.nazril-niko.workers.dev) lewat kode Java (NikoNetJs),
 * supaya ikut memakai DNS cadangan dan tetap jalan di jaringan yang memblokir alamat server.
 * Di luar aplikasi (tanpa NikoNetJs), atau untuk alamat lain, fetch() bekerja seperti biasa.
 */
(function () {
  "use strict";
  if (!window.NikoNetJs || window.__nikoNetPasang) return;
  window.__nikoNetPasang = true;

  var asli = window.fetch.bind(window);
  var tunggu = {};
  var urut = 0;
  var cocok = /^https:\/\/([a-z0-9-]+\.)*nazril-niko\.workers\.dev(\/|\?|$)/i;

  window.__nikoNetDone = function (id, json) {
    var t = tunggu[id];
    if (!t) return;
    delete tunggu[id];
    var d;
    try { d = JSON.parse(json); } catch (e) { d = { error: "balasan rusak" }; }
    if (d.error) { t.no(new TypeError("Failed to fetch")); return; }
    var st = d.status;
    var tanpaIsi = st === 204 || st === 205 || st === 304;
    try {
      t.ok(new Response(tanpaIsi ? null : d.body, { status: st, headers: d.headers || {} }));
    } catch (e) {
      t.no(new TypeError("Failed to fetch"));
    }
  };

  function ubahHeaders(h) {
    if (!h) return {};
    if (typeof Headers !== "undefined" && h instanceof Headers) {
      var o = {};
      h.forEach(function (v, k) { o[k] = v; });
      return o;
    }
    return typeof h === "object" && !Array.isArray(h) ? h : null;
  }

  window.fetch = function (input, opts) {
    var url = typeof input === "string" ? input : (input && input.url) || "";
    opts = opts || {};
    var h = ubahHeaders(opts.headers);
    var body = opts.body;
    if (typeof input !== "string" || !cocok.test(url) || h === null ||
        (body != null && typeof body !== "string")) {
      return asli(input, opts);
    }
    var sig = opts.signal;
    if (sig && sig.aborted) return Promise.reject(new DOMException("Aborted", "AbortError"));
    return new Promise(function (ok, no) {
      var id = "n" + (++urut) + "_" + Date.now();
      tunggu[id] = { ok: ok, no: no };
      if (sig) {
        sig.addEventListener("abort", function () {
          if (!tunggu[id]) return;
          delete tunggu[id];
          try { window.NikoNetJs.batal(id); } catch (e) {}
          no(new DOMException("Aborted", "AbortError"));
        });
      }
      try {
        window.NikoNetJs.kirim(id, url, (opts.method || "GET"), JSON.stringify(h), body == null ? "" : body);
      } catch (e) {
        delete tunggu[id];
        asli(input, opts).then(ok, no);
      }
    });
  };
})();
