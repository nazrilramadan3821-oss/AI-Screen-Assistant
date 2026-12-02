/* NIKO Markdown v1
 * Mengubah jawaban AI (markdown) jadi tampilan rapi di bubble chat.
 * Aman: semua teks di-escape dulu, tidak ada HTML mentah dari AI yang lolos.
 * API: NikoMD.render(teks) -> html | NikoMD.polos(teks) -> teks untuk suara
 *      NikoMD.tampil(elemen, teks) | NikoMD.menunggu(elemen)
 */
(function (root) {
  "use strict";

  var SUPD = "⁰¹²³⁴⁵⁶⁷⁸⁹", SUBD = "₀₁₂₃₄₅₆₇₈₉";

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function simple(a) { return /^-?[\w.,]+$/.test(a); }
  function toSup(s) {
    return s.replace(/[0-9]/g, function (d) { return SUPD.charAt(+d); })
      .replace(/\+/g, "⁺").replace(/-/g, "⁻").replace(/n/g, "ⁿ");
  }

  // Rumus LaTeX ringan -> simbol biasa (tanpa $ dan tanpa \perintah)
  var MAP = {
    times: "×", div: "÷", cdot: "·", pm: "±", mp: "∓", leq: "≤", le: "≤", geq: "≥", ge: "≥",
    neq: "≠", ne: "≠", approx: "≈", pi: "π", infty: "∞", rightarrow: "→", to: "→",
    Rightarrow: "⇒", degree: "°", circ: "°", alpha: "α", beta: "β", theta: "θ", Delta: "Δ",
    sum: "Σ", ldots: "…", dots: "…", angle: "∠", triangle: "△", perp: "⊥", parallel: "∥"
  };
  function mathLite(s) {
    if (s.indexOf("\\") < 0 && s.indexOf("$") < 0 && s.indexOf("^") < 0) return s;
    s = s.replace(/\$\$([\s\S]+?)\$\$/g, function (m, a) { return a; })
      .replace(/\\\[([\s\S]+?)\\\]/g, function (m, a) { return a; })
      .replace(/\\\(([\s\S]+?)\\\)/g, function (m, a) { return a; })
      .replace(/\$([^\s$](?:[^$\n]*[^\s$])?)\$(?!\d)/g, function (m, a) { return a; });
    for (var k = 0; k < 4; k++) {
      var before = s;
      s = s.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, function (m, a, b) {
        return (simple(a) ? a : "(" + a + ")") + "/" + (simple(b) ? b : "(" + b + ")");
      });
      s = s.replace(/\\sqrt\s*\{([^{}]*)\}/g, function (m, a) { return "√" + (simple(a) ? a : "(" + a + ")"); });
      s = s.replace(/\\text\w*\s*\{([^{}]*)\}/g, function (m, a) { return a; });
      if (s === before) break;
    }
    s = s.replace(/\\sqrt\s*(\w)/g, "√$1");
    s = s.replace(/\\([A-Za-z]+)/g, function (m, n) {
      if (n === "left" || n === "right" || n === "displaystyle") return "";
      if (n === "quad" || n === "qquad") return " ";
      return MAP.hasOwnProperty(n) ? MAP[n] : m;
    });
    s = s.replace(/\\([%$#&_{}])/g, function (m, c) { return c; }).replace(/\\[,;:! ]/g, " ");
    s = s.replace(/\^\s*\{?\s*°\s*\}?/g, "°");
    s = s.replace(/\^\{([^{}]+)\}/g, function (m, a) { return /^[0-9+\-n]+$/.test(a) ? toSup(a) : "^(" + a + ")"; });
    s = s.replace(/\^([0-9]+|n)(?![\w])/g, function (m, a) { return toSup(a); });
    s = s.replace(/_\{([0-9]+)\}/g, function (m, a) {
      return a.replace(/[0-9]/g, function (d) { return SUBD.charAt(+d); });
    });
    return s;
  }

  // Inline: kode, rumus, tebal, miring, coret
  function inline(s) {
    var codes = [];
    s = s.replace(/`([^`\n]+)`/g, function (m, c) { codes.push(c); return "\u0000" + (codes.length - 1) + "\u0000"; });
    s = esc(mathLite(s));
    s = s.replace(/\*\*\*([^\n*]+?)\*\*\*/g, "<strong><em>$1</em></strong>")
      .replace(/\*\*([^\n]+?)\*\*/g, "<strong>$1</strong>")
      .replace(/__([^\n_]+?)__/g, "<strong>$1</strong>")
      .replace(/~~([^\n]+?)~~/g, "<del>$1</del>")
      .replace(/(^|[^\w*])\*([^\s*][^*\n]*?)\*(?![\w*])/g, "$1<em>$2</em>");
    s = s.replace(/\u0000(\d+)\u0000/g, function (m, i) { return "<code>" + esc(codes[+i]) + "</code>"; });
    return s.replace(/\n/g, "<br>");
  }

  var RE_FENCE = /^\s*(```|~~~)\s*([\w+#.-]*)\s*$/;
  var RE_HEAD = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
  var RE_HR = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
  var RE_LI = /^(\s*)([-*+•]|\d{1,3}[.)])\s+(.*)$/;
  var RE_QUOTE = /^\s{0,3}>\s?(.*)$/;
  var RE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
  var RE_ANS = /^\s*(\*\*|__)?\s*(jawaban(\s+akhir)?|jawab|answer|hasil\s+akhir|kesimpulan)\s*(\*\*|__)?\s*:/i;

  function indentOf(s) { return s.replace(/\t/g, "    ").length; }
  function isBlank(l) { return /^\s*$/.test(l); }
  function startsBlock(lines, i) {
    var l = lines[i];
    return RE_FENCE.test(l) || RE_HEAD.test(l) || RE_HR.test(l) || RE_QUOTE.test(l) ||
      (l.indexOf("|") >= 0 && i + 1 < lines.length && RE_SEP.test(lines[i + 1]) && lines[i + 1].indexOf("-") >= 0);
  }

  function splitRow(l) {
    l = l.trim().replace(/^\|/, "").replace(/\|$/, "");
    var cells = [], cur = "";
    for (var i = 0; i < l.length; i++) {
      var ch = l.charAt(i);
      if (ch === "\\" && l.charAt(i + 1) === "|") { cur += "|"; i++; }
      else if (ch === "|") { cells.push(cur.trim()); cur = ""; }
      else cur += ch;
    }
    cells.push(cur.trim());
    return cells;
  }

  function parseList(lines, i) {
    var m = RE_LI.exec(lines[i]);
    var base = indentOf(m[1]), ordered = /\d/.test(m[2].charAt(0));
    var start = ordered ? parseInt(m[2], 10) : 1;
    var html = "<" + (ordered ? "ol" : "ul") + (ordered && start !== 1 ? ' start="' + start + '"' : "") + ">";
    var n = lines.length;
    while (i < n) {
      m = RE_LI.exec(lines[i]);
      if (!m || indentOf(m[1]) !== base) break;
      var text = [m[3]], nested = "";
      i++;
      while (i < n) {
        var l = lines[i];
        if (isBlank(l)) {
          var j = i;
          while (j < n && isBlank(lines[j])) j++;
          var nx = j < n ? RE_LI.exec(lines[j]) : null;
          if (nx && indentOf(nx[1]) >= base) { i = j; continue; }
          break;
        }
        var lm = RE_LI.exec(l);
        if (lm) {
          var ind = indentOf(lm[1]);
          if (ind > base) { var r = parseList(lines, i); nested += r[0]; i = r[1]; continue; }
          break;
        }
        if (startsBlock(lines, i)) break;
        if (RE_ANS.test(l)) { nested += '<div class="nmd-ans">' + inline(l.trim()) + "</div>"; i++; continue; }
        text.push(l.trim());
        i++;
      }
      html += "<li>" + inline(text.join("\n")) + nested + "</li>";
    }
    return [html + "</" + (ordered ? "ol" : "ul") + ">", i];
  }

  function parseBlocks(lines) {
    var out = [], i = 0, n = lines.length;
    while (i < n) {
      var l = lines[i], m;
      if (isBlank(l)) { i++; continue; }

      if ((m = RE_FENCE.exec(l))) {
        var fence = m[1], lang = m[2], code = [];
        i++;
        while (i < n && lines[i].trim().indexOf(fence) !== 0) { code.push(lines[i]); i++; }
        i++;
        out.push('<div class="nmd-code"><div class="nmd-ch"><span>' + esc(lang || "kode") +
          '</span><button type="button" class="nmd-copy">Salin</button></div><pre><code>' +
          esc(code.join("\n")) + "</code></pre></div>");
        continue;
      }
      if ((m = RE_HEAD.exec(l))) {
        out.push('<h4 class="nmd-h nmd-h' + (m[1].length <= 2 ? 1 : 2) + '">' + inline(m[2]) + "</h4>");
        i++; continue;
      }
      if (RE_HR.test(l)) { out.push("<hr>"); i++; continue; }

      if (l.indexOf("|") >= 0 && i + 1 < n && RE_SEP.test(lines[i + 1]) && lines[i + 1].indexOf("-") >= 0) {
        var head = splitRow(l), seps = splitRow(lines[i + 1]);
        var al = seps.map(function (c) {
          return /^:-+:$/.test(c) ? "center" : /-:$/.test(c) ? "right" : "left";
        });
        var h = "<div class=\"nmd-tw\"><table><thead><tr>";
        head.forEach(function (c, k) { h += '<th style="text-align:' + (al[k] || "left") + '">' + inline(c) + "</th>"; });
        h += "</tr></thead><tbody>";
        i += 2;
        while (i < n && lines[i].indexOf("|") >= 0 && !isBlank(lines[i])) {
          var cells = splitRow(lines[i]);
          h += "<tr>";
          for (var k = 0; k < head.length; k++) {
            h += '<td style="text-align:' + (al[k] || "left") + '">' + inline(cells[k] || "") + "</td>";
          }
          h += "</tr>"; i++;
        }
        out.push(h + "</tbody></table></div>");
        continue;
      }

      if (RE_QUOTE.test(l)) {
        var q = [];
        while (i < n && (m = RE_QUOTE.exec(lines[i]))) { q.push(m[1]); i++; }
        out.push("<blockquote>" + parseBlocks(q) + "</blockquote>");
        continue;
      }

      if (RE_LI.test(l)) {
        var r = parseList(lines, i);
        out.push(r[0]); i = r[1];
        continue;
      }

      if (RE_ANS.test(l)) {
        out.push('<div class="nmd-ans">' + inline(l.trim()) + "</div>");
        i++; continue;
      }
      var para = [l.trim()];
      i++;
      while (i < n && !isBlank(lines[i]) && !RE_LI.test(lines[i]) && !startsBlock(lines, i) && !RE_ANS.test(lines[i])) {
        para.push(lines[i].trim()); i++;
      }
      out.push("<p>" + inline(para.join("\n")) + "</p>");
    }
    return out.join("");
  }

  function render(text) {
    text = String(text == null ? "" : text).replace(/\r\n?/g, "\n");
    return parseBlocks(text.split("\n"));
  }

  // Teks untuk suara: tanpa simbol markdown, kode tidak dibacakan
  function polos(text) {
    var t = String(text == null ? "" : text).replace(/\r\n?/g, "\n");
    t = t.replace(/(```|~~~)[^\n]*\n[\s\S]*?(\1|$)/g, " (kode ada di layar) ");
    t = mathLite(t);
    t = t.replace(/^\s{0,3}#{1,6}\s+/gm, "")
      .replace(/^\s*>\s?/gm, "")
      .replace(/^\s*[-*_]{3,}\s*$/gm, "")
      .replace(/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/gm, "")
      .replace(/^\s*[-*+•]\s+/gm, "")
      .replace(/\|/g, ", ")
      .replace(/(\*\*\*|\*\*|__|~~|`)/g, "")
      .replace(/(^|[^\w*])\*([^\s*][^*\n]*?)\*(?![\w*])/g, "$1$2");
    return t.replace(/\n{3,}/g, "\n\n").trim();
  }

  var CSS = [
    ".msg.md{white-space:normal;line-height:1.55;overflow-wrap:anywhere;min-width:0}",
    ".msg.md>:first-child{margin-top:0}.msg.md>:last-child{margin-bottom:0}",
    ".msg.md p{margin:.5em 0}",
    ".msg.md .nmd-h{margin:.9em 0 .35em;font-weight:700;line-height:1.3}",
    ".msg.md .nmd-h1{font-size:1.15em}.msg.md .nmd-h2{font-size:1.05em}",
    ".msg.md ul,.msg.md ol{margin:.4em 0;padding-left:1.35em}",
    ".msg.md li{margin:.2em 0}.msg.md li>ul,.msg.md li>ol{margin:.2em 0}",
    ".msg.md code{font:.9em ui-monospace,Menlo,Consolas,monospace;background:var(--raise,rgba(127,127,127,.18));padding:.1em .35em;border-radius:6px}",
    ".nmd-code{margin:.6em 0;border:1px solid var(--line,rgba(127,127,127,.3));border-radius:12px;overflow:hidden;background:var(--ink,rgba(0,0,0,.2))}",
    ".nmd-ch{display:flex;justify-content:space-between;align-items:center;padding:5px 8px 5px 12px;font-size:.78em;color:var(--mut,#888);background:var(--raise,rgba(127,127,127,.15))}",
    ".nmd-copy{border:0;border-radius:8px;padding:5px 12px;font:inherit;color:var(--tx,inherit);background:rgba(127,127,127,.22)}",
    ".nmd-code pre{margin:0;padding:10px 12px;overflow-x:auto;-webkit-overflow-scrolling:touch}",
    ".msg.md .nmd-code pre code{background:none;padding:0;font-size:.85em;white-space:pre}",
    ".nmd-tw{overflow-x:auto;margin:.6em 0;-webkit-overflow-scrolling:touch}",
    ".nmd-tw table{border-collapse:collapse;font-size:.92em;min-width:100%}",
    ".nmd-tw th,.nmd-tw td{border:1px solid var(--line,rgba(127,127,127,.3));padding:6px 10px;vertical-align:top}",
    ".nmd-tw th{background:var(--raise,rgba(127,127,127,.15))}",
    ".msg.md blockquote{margin:.5em 0;padding:.05em .8em;border-left:3px solid var(--blue,#3b82f6);color:var(--mut,inherit)}",
    ".msg.md hr{border:0;border-top:1px solid var(--line,rgba(127,127,127,.3));margin:.8em 0}",
    ".nmd-ans{margin:.6em 0;padding:8px 12px;border-radius:12px;background:var(--raise,rgba(127,127,127,.15));border-left:3px solid var(--blue,#3b82f6);font-weight:600}",
    ".nmd-dots i{display:inline-block;width:6px;height:6px;margin:0 2px;border-radius:50%;background:var(--mut,#888);animation:nmd-b 1s infinite ease-in-out}",
    ".nmd-dots i:nth-child(2){animation-delay:.15s}.nmd-dots i:nth-child(3){animation-delay:.3s}",
    "@keyframes nmd-b{0%,80%,100%{opacity:.25;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}",
    ".nmd-in{animation:nmd-in .32s ease both}",
    "@keyframes nmd-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}",
    "@media (prefers-reduced-motion:reduce){.nmd-in,.nmd-dots i{animation:none}}"
  ].join("\n");

  function pasangGaya() {
    if (typeof document === "undefined" || document.getElementById("nmd-style")) return;
    var st = document.createElement("style");
    st.id = "nmd-style"; st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  function salin(teks, tombol) {
    var ok = function () {
      var lama = tombol.textContent; tombol.textContent = "Tersalin";
      setTimeout(function () { tombol.textContent = lama; }, 1500);
    };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(teks).then(ok, function () { salinLama(teks) && ok(); });
        return;
      }
    } catch (e) {}
    if (salinLama(teks)) ok();
  }
  function salinLama(teks) {
    try {
      var ta = document.createElement("textarea");
      ta.value = teks; ta.style.cssText = "position:fixed;opacity:0;top:0;left:0";
      document.body.appendChild(ta); ta.select();
      var r = document.execCommand("copy"); ta.remove(); return r;
    } catch (e) { return false; }
  }

  function tampil(el, text) {
    pasangGaya();
    el.classList.add("md");
    el.innerHTML = render(text);
    var kids = el.children, reduce = false;
    try { reduce = root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}
    if (!reduce) {
      for (var i = 0; i < kids.length; i++) {
        kids[i].className += (kids[i].className ? " " : "") + "nmd-in";
        kids[i].style.animationDelay = Math.min(i * 70, 700) + "ms";
      }
    }
    return el;
  }

  function menunggu(el) {
    pasangGaya();
    el.innerHTML = '<span class="nmd-dots"><i></i><i></i><i></i></span>';
    return el;
  }

  if (typeof document !== "undefined") {
    document.addEventListener("click", function (e) {
      var b = e.target && e.target.closest && e.target.closest(".nmd-copy");
      if (!b) return;
      var pre = b.closest(".nmd-code").querySelector("pre");
      salin(pre ? pre.textContent : "", b);
    });
  }

  var API = { render: render, polos: polos, tampil: tampil, menunggu: menunggu, mathLite: mathLite };
  root.NikoMD = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : globalThis);
