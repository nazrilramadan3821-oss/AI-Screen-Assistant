/**
 * NIKO AI AUTO SOLVER V3
 * Baca soal di layar -> tanya AI -> cocokkan jawaban -> pratinjau -> isi setelah disetujui.
 * Baru di V3: soal checkbox (banyak jawaban), pencocokan jawaban yang lebih fleksibel,
 * timeout + coba lagi + pesan error ramah, cek ulang soal hitungan (beda = tidak diisi).
 * API lama tetap sama: reset() solve() preview() fillAnswers() matchAnswer()
 */
(function (root) {
  "use strict";

  var hasDOM = typeof document !== "undefined" && typeof window !== "undefined";
  if (hasDOM && window.NIKO_SOLVER) return;

  // ===================== fungsi murni (bisa dites di Node) =====================
  var SUPD = { "⁰": 0, "¹": 1, "²": 2, "³": 3, "⁴": 4, "⁵": 5, "⁶": 6, "⁷": 7, "⁸": 8, "⁹": 9 };

  function stripLabel(s) {
    return String(s == null ? "" : s)
      .replace(/^\s*(jawaban|jawab|answer|opsi|pilihan)\s*[:\-]?\s*/i, "")
      .replace(/^\s*\(?[a-e]\)\s*/i, "")
      .replace(/^\s*[a-e][.:]\s+/i, "");
  }

  function norm(v) {
    var s = String(v == null ? "" : v);
    s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, function (m) {
      return "^" + m.split("").map(function (c) { return SUPD[c]; }).join("");
    });
    try { s = s.normalize("NFKC"); } catch (e) {}
    s = s.toLowerCase();
    s = s.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, "$1/$2")
      .replace(/\\(times|cdot)/g, "*").replace(/\\div/g, "/")
      .replace(/\\(leq?)\b/g, "<=").replace(/\\(geq?)\b/g, ">=").replace(/\\neq?\b/g, "!=")
      .replace(/\\pi\b/g, "pi").replace(/\\sqrt/g, "sqrt")
      .replace(/\\(left|right|text\w*|displaystyle)\b/g, "")
      .replace(/[\\${}]/g, "");
    s = s.replace(/[×·⋅✕∙]/g, "*").replace(/÷/g, "/").replace(/[−–—]/g, "-")
      .replace(/π/g, "pi").replace(/√/g, "sqrt").replace(/≤/g, "<=").replace(/≥/g, ">=").replace(/≠/g, "!=");
    s = s.replace(/(\d)\s*x\s*(\d)/g, "$1*$2");
    s = s.replace(/(\d),(\d)/g, "$1.$2");
    s = s.replace(/\s+/g, "").replace(/[.;:,]+$/, "");
    return s;
  }
  function key(s) { return norm(stripLabel(s)); }

  function plainNum(s) {
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) return parseFloat(s.replace(/\./g, "").replace(",", "."));
    if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return parseFloat(s.replace(/,/g, ""));
    s = s.replace(",", ".");
    return /^-?(\d+(\.\d+)?|\.\d+)$/.test(s) ? parseFloat(s) : NaN;
  }
  // "12 cm" -> {n:12,u:"cm"}, "3/4" -> {n:0.75,u:""}, "Rp1.500" -> {n:1500,u:""}
  function parseNum(v) {
    var s = String(v == null ? "" : v).toLowerCase().replace(/\s+/g, "").replace(/^rp\.?/, "").replace(/[−–]/g, "-");
    var m = /^(-?[\d.,]+(?:\/[\d.,]+)?)([a-z%°]*)$/.exec(s);
    if (!m) return null;
    var n, p = m[1].split("/");
    if (p.length === 2) {
      var a = plainNum(p[0]), b = plainNum(p[1]);
      n = (isNaN(a) || isNaN(b) || b === 0) ? NaN : a / b;
    } else n = plainNum(p[0]);
    return isNaN(n) ? null : { n: n, u: m[2] };
  }
  function numEq(a, b) {
    if (a.u && b.u && a.u !== b.u) return false;
    return Math.abs(a.n - b.n) <= 1e-9 * Math.max(1, Math.abs(a.n), Math.abs(b.n));
  }

  function similarity(a, b) {
    if (a === b) return 1;
    var m = a.length, n = b.length;
    if (!m || !n || Math.abs(m - n) / Math.max(m, n) > 0.4) return 0;
    var prev = [], cur = [], i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
      }
      var t = prev; prev = cur; cur = t;
    }
    return 1 - prev[n] / Math.max(m, n);
  }

  function res(index, how, fuzzy) { return { index: index, how: how, fuzzy: fuzzy }; }
  function idxs(arr, fn) { var o = []; arr.forEach(function (x, i) { if (fn(x, i)) o.push(i); }); return o; }

  // Cocokkan satu jawaban dengan daftar teks pilihan. Null kalau tidak yakin.
  function matchOption(answer, texts) {
    var raw = stripLabel(Array.isArray(answer) ? answer[0] : answer).trim();
    if (!raw) return null;
    var keys = texts.map(key), ak = norm(raw), hits;

    hits = idxs(keys, function (k) { return k !== "" && k === ak; });
    if (hits.length) return res(hits[0], "exact", false);

    var an = parseNum(raw);
    if (an) {
      hits = idxs(texts, function (t) { var n = parseNum(stripLabel(t)); return n && numEq(n, an); });
      if (hits.length === 1) return res(hits[0], "angka", false);
      if (hits.length > 1) return null;
    }

    var lm = /^\(?([a-e])\)?[.):]?$/i.exec(String(Array.isArray(answer) ? answer[0] : answer).replace(/^\s*(jawaban|jawab|opsi|pilihan)\s*[:\-]?\s*/i, "").trim());
    if (lm) {
      var li = lm[1].toLowerCase().charCodeAt(0) - 97;
      if (li < texts.length) return res(li, "huruf", true);
    }

    if (ak.length >= 3) {
      hits = idxs(keys, function (k) { return k.length >= 3 && (k.indexOf(ak) >= 0 || ak.indexOf(k) >= 0); });
      if (hits.length === 1) return res(hits[0], "mirip", true);
    }

    var best = 0, bi = -1, second = 0;
    keys.forEach(function (k, i) {
      var sc = similarity(ak, k);
      if (sc > best) { second = best; best = sc; bi = i; } else if (sc > second) second = sc;
    });
    if (bi >= 0 && best >= 0.86 && best - second >= 0.08) return res(bi, "mirip", true);
    return null;
  }

  function splitMulti(answer) {
    if (Array.isArray(answer)) return answer.map(String).filter(function (x) { return x.trim(); });
    var s = String(answer == null ? "" : answer);
    var parts = s.split(/\s*\|\s*|\n+/).map(function (p) { return p.replace(/^\s*[-•*]\s+/, "").trim(); }).filter(Boolean);
    if (parts.length === 1 && /;/.test(parts[0])) parts = parts[0].split(/\s*;\s*/).filter(Boolean);
    return parts;
  }
  function answerText(a) { return Array.isArray(a) ? a.join(" | ") : String(a == null ? "" : a); }

  // Terjemahkan jawaban AI -> nomor pilihan. tipe: "single" | "multi"
  function selectIdxs(q, answer) {
    var texts = q.options.map(function (o) { return o.text; });
    var out = { idxs: [], how: [], fuzzy: false, complete: false };
    var parts = q.tipe === "multi" ? splitMulti(answer) : [Array.isArray(answer) ? answer[0] : answer];
    var ok = parts.length > 0;
    parts.forEach(function (p) {
      var m = matchOption(p, texts);
      if (!m) { ok = false; return; }
      if (out.idxs.indexOf(m.index) < 0) { out.idxs.push(m.index); out.how.push(m.how); }
      if (m.fuzzy) out.fuzzy = true;
    });
    out.complete = ok && out.idxs.length > 0;
    return out;
  }

  function isMath(q) {
    var t = q.text + " " + q.options.map(function (o) { return o.text; }).join(" ");
    return /\d/.test(t) && (/[+\-−×÷*\/=^√%²³]/.test(t) ||
      /\b(hitung|berapa|nilai|luas|keliling|volume|persen|akar|pangkat|rata-rata|median|modus|peluang|persamaan|gradien|sudut|kecepatan|jumlah|selisih|hasil|calculate|solve|sum)\b/i.test(t));
  }

  function align(result, qs) {
    var arr = result && Array.isArray(result.answers) ? result.answers : [];
    var useId = arr.length > 0 && arr.every(function (a) { return a && typeof a === "object" && a.id != null; });
    var byId = {};
    if (useId) arr.forEach(function (a) { byId[String(a.id)] = a; });
    return qs.map(function (q, i) {
      var a = useId ? byId[String(q.id)] : arr[i];
      if (a != null && typeof a !== "object") a = { answer: a };
      return { id: q.id, answer: a && a.answer != null ? a.answer : "" };
    });
  }

  function sameSet(a, b) {
    var x = a.slice().sort().join(","), y = b.slice().sort().join(",");
    return x === y;
  }
  function agree(q, a1, a2) {
    var s1 = selectIdxs(q, a1), s2 = selectIdxs(q, a2);
    if (s1.idxs.length && s2.idxs.length) return sameSet(s1.idxs, s2.idxs);
    return key(answerText(a1)) === key(answerText(a2)) && key(answerText(a1)) !== "";
  }

  // Pilih satu elemen per soal: jumlah input paling sedikit, kalau sama ambil yang terluar.
  function dedupeCandidates(cands, contains, orderCmp) {
    var map = [], keys = [];
    cands.forEach(function (c) {
      if (!c.inputs.length) return;
      var k = c.inputs[0], at = keys.indexOf(k);
      if (at < 0) { keys.push(k); map.push(c); return; }
      var prev = map[at];
      if (c.inputs.length < prev.inputs.length || (c.inputs.length === prev.inputs.length && contains(c.el, prev.el))) map[at] = c;
    });
    return map.sort(function (a, b) { return orderCmp(a.el, b.el); });
  }

  function tokenSafe() {
    try { if (typeof getToken === "function") return getToken() || ""; } catch (e) {}
    try { if (root.getToken) return root.getToken() || ""; } catch (e) {}
    try { if (root.Android && root.Android.token) return root.Android.token() || ""; } catch (e) {}
    return "";
  }

  function readVerifyOption() {
    try { if (root.NIKO_OPTIONS && root.NIKO_OPTIONS.verify != null) return !!root.NIKO_OPTIONS.verify; } catch (e) {}
    try {
      var c = JSON.parse(root.localStorage.getItem("asisten-setelan") || "{}");
      if (c.cekUlang != null) return !!c.cekUlang;
    } catch (e) {}
    return true;
  }

  var OPT_SEL = 'input[type="radio"], [role="radio"], input[type="checkbox"], [role="checkbox"]';
  var Q_SEL = '[role="radiogroup"], [role="group"], [role="list"], fieldset, .question, [data-question], .Qr7Oae';
  var MULTI_NOTE = "\n[Soal ini boleh punya lebih dari satu jawaban benar. Tulis SEMUA jawaban yang benar persis seperti teks pilihan, dipisah tanda ' | '.]";
  var RECHECK_NOTE = "\n[Hitung ulang dari awal dengan teliti, langkah demi langkah, lalu beri jawaban akhir.]";

  function isCheckbox(el) {
    return el.type === "checkbox" || (el.getAttribute && el.getAttribute("role") === "checkbox");
  }
  function optionText(item) {
    var t = "";
    try { t = item.labels && item.labels[0] ? item.labels[0].innerText : ""; } catch (e) {}
    t = t || item.getAttribute("aria-label") || item.getAttribute("data-value") ||
      (item.parentElement ? item.parentElement.innerText : "") || "";
    return String(t).trim();
  }

  // ===================== solver =====================
  var NIKO = {
    questions: [],
    answers: [],
    meta: [],
    apiUrl: "https://niko-gemini.nazril-niko.workers.dev/api/solve",
    scanning: false,
    options: { verify: readVerifyOption(), timeoutMs: 30000, retries: 2 },

    _net: {
      fetch: function () { return root.fetch.apply(root, arguments); },
      sleep: function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); },
      online: function () { return typeof navigator === "undefined" || navigator.onLine !== false; }
    },

    log: function () {
      try { console.log.apply(console, ["[NIKO SOLVER]"].concat([].slice.call(arguments))); } catch (e) {}
    },

    // 1. Baca soal yang ada di halaman (radio = satu jawaban, checkbox = banyak jawaban)
    scanScreen: function () {
      var els = [].slice.call(document.querySelectorAll(Q_SEL));
      var cands = els.map(function (el) {
        var all = [].slice.call(el.querySelectorAll(OPT_SEL));
        var inputs = all.filter(function (x) { return !all.some(function (y) { return y !== x && y.contains(x); }); });
        return { el: el, inputs: inputs };
      });
      var picked = dedupeCandidates(cands,
        function (a, b) { return a.contains(b); },
        function (a, b) { return a.compareDocumentPosition(b) & 4 ? -1 : 1; });

      var questions = picked.map(function (c, index) {
        var multi = c.inputs.some(isCheckbox);
        var options = c.inputs.filter(function (x) { return isCheckbox(x) === multi; })
          .map(function (item, i) { return { index: i, text: optionText(item), element: item }; })
          .filter(function (x) { return x.text; });
        return { id: index, text: (c.el.innerText || "").trim().slice(0, 3000), tipe: multi ? "multi" : "single", options: options };
      }).filter(function (q) { return q.text && q.options.length; });

      this.questions = questions;
      this.log("Soal terdeteksi:", questions.length);
      return questions.map(function (q) { return this._payload(q, false); }, this);
    },

    _payload: function (q, recheck) {
      return {
        id: q.id,
        question: q.text + (q.tipe === "multi" ? MULTI_NOTE : "") + (recheck ? RECHECK_NOTE : ""),
        options: q.options.map(function (o) { return o.text; }),
        tipe: q.tipe
      };
    },

    // Kirim ke server dengan timeout dan coba lagi
    _post: async function (body) {
      var o = this.options, n = this._net, attempt, last;
      for (attempt = 0; attempt <= o.retries; attempt++) {
        if (!n.online()) throw new Error("Tidak ada koneksi internet.");
        var ctl = new AbortController();
        var timer = setTimeout(function () { ctl.abort(); }, o.timeoutMs);
        var r = null, data = null, netErr = null;
        try {
          r = await n.fetch(this.apiUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json", "Authorization": "Bearer " + tokenSafe() },
            body: body,
            signal: ctl.signal
          });
          try { data = await r.json(); } catch (e) { data = null; }
        } catch (e) { netErr = e; }
        clearTimeout(timer);

        if (netErr) {
          last = new Error(netErr && netErr.name === "AbortError" ? "AI terlalu lama merespons." : "Koneksi ke server bermasalah.");
          if (attempt < o.retries) { await n.sleep(800 * Math.pow(2, attempt)); continue; }
          throw last;
        }
        if (r.ok) {
          if (!data || typeof data !== "object") throw new Error("Balasan server tidak terbaca.");
          return data;
        }
        var st = r.status;
        var msg = data && data.error ? (typeof data.error === "string" ? data.error : data.error.message) : "";
        if (st === 401 || st === 403) throw new Error("Sesi login habis atau tidak punya izin. Masuk lagi di Pengaturan.");
        if (st === 429 || st >= 500) {
          if (attempt < o.retries) {
            var ra = 0;
            try { ra = parseFloat(r.headers.get("retry-after")) || 0; } catch (e) {}
            await n.sleep(ra > 0 ? Math.min(ra, 5) * 1000 : 800 * Math.pow(2, attempt));
            continue;
          }
          throw new Error(st === 429 ? "Kuota AI sedang habis atau terlalu sering dipakai. Coba lagi sebentar."
            : "Server AI sedang bermasalah (" + st + "). Coba lagi nanti.");
        }
        throw new Error(msg || "AI gagal (" + st + ")");
      }
      throw last || new Error("AI gagal.");
    },

    // 2. Tanya AI. Soal hitungan ditanya dua kali; kalau jawabannya beda, tidak diisi.
    solve: async function () {
      var qs = this.scanScreen();
      if (!qs.length) throw new Error("Tidak ada soal yang ditemukan.");

      var first = await this._post(JSON.stringify({ questions: qs }));
      this.answers = align(first, qs);
      this.meta = qs.map(function () { return {}; });

      if (this.options.verify) {
        var self = this, mathIdx = [];
        this.questions.forEach(function (q, i) { if (isMath(q)) mathIdx.push(i); });
        if (mathIdx.length) {
          try {
            var sub = mathIdx.map(function (i) { return self._payload(self.questions[i], true); });
            var second = align(await this._post(JSON.stringify({ questions: sub })), sub);
            mathIdx.forEach(function (qi, k) {
              var ok = agree(self.questions[qi], self.answers[qi].answer, second[k].answer);
              self.meta[qi] = ok ? { verified: true } : { conflict: true, alt: second[k].answer };
            });
          } catch (e) {
            mathIdx.forEach(function (qi) { self.meta[qi] = { unverified: true }; });
            this.log("Cek ulang gagal:", e.message);
          }
        }
      }
      this.log("Jawaban AI:", this.answers);
      return this.answers;
    },

    // 3. Cocokkan jawaban dengan pilihan (kompatibel: mengembalikan objek pilihan atau null)
    matchAnswer: function (answer, options) {
      var m = matchOption(answer, options.map(function (o) { return o.text; }));
      return m ? options[m.index] : null;
    },

    // 4. Pratinjau sebelum mengisi
    preview: function () {
      var self = this;
      return this.questions.map(function (q, index) {
        var a = self.answers[index];
        if (!a) return { index: index, question: q.text, answer: "", matched: false };
        var sel = selectIdxs(q, a.answer), meta = self.meta[index] || {};
        return {
          index: index, id: q.id, tipe: q.tipe, question: q.text,
          answer: answerText(a.answer),
          matched: sel.complete && !meta.conflict,
          fuzzy: sel.fuzzy, how: sel.how.join(","),
          conflict: !!meta.conflict, alt: meta.alt != null ? answerText(meta.alt) : undefined,
          verified: !!meta.verified, unverified: !!meta.unverified,
          selectedText: sel.idxs.map(function (i) { return q.options[i].text; }).join(" | ") || null,
          _sel: sel.idxs
        };
      });
    },

    // 5. Isi jawaban yang cocok (tidak mengubah pilihan yang sudah benar)
    fillAnswers: function () {
      var self = this, filled = 0;
      this.preview().forEach(function (item) {
        if (!item.matched) return;
        var q = self.questions[item.index];
        item._sel.forEach(function (i) {
          var el = q.options[i].element;
          if (el.disabled) return;
          var on = el.checked === true || (el.getAttribute && el.getAttribute("aria-checked") === "true");
          if (!on) el.click();
          filled++;
        });
      });
      this.log("Terisi:", filled);
      return filled;
    },

    // 6. Mulai sesi baru
    reset: function () {
      this.questions = [];
      this.answers = [];
      this.meta = [];
      this.log("Sesi direset");
    }
  };

  if (hasDOM) window.NIKO_SOLVER = NIKO;
  NIKO.log("NIKO AUTO SOLVER V3 SIAP");

  var API = {
    NIKO: NIKO, norm: norm, parseNum: parseNum, matchOption: matchOption, selectIdxs: selectIdxs,
    splitMulti: splitMulti, isMath: isMath, align: align, agree: agree, dedupeCandidates: dedupeCandidates
  };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : globalThis);
