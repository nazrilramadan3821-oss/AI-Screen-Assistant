import { adminHandler, catatPengguna } from "./admin.js";
import { WorkerEntrypoint } from "cloudflare:workers";
import { akun, tokenDari, bebas } from "./auth.js";
import { dompet } from "./kredit.js";
import { ambil, dasarAkun, bebasSet, denganKepribadian } from "./pengaturan.js";
import { CORS, reply, galat } from "./balas.js";
import { denganKredit, belumMasuk } from "./potong.js";
import { solve } from "./solve.js";
import { tebusKode } from "./undangan.js";
import { siagaAktif, catatSiaga, catatHulu } from "./siaga.js";
import { keFormatPesan, cadanganLuar } from "./cadangan2.js";
export { Kredit } from "./kredit.js";
import { galeriRute } from "./galeri.js";
export { Galeri } from "./galeri.js";
import { ruangRute } from "./ruang.js";
export { Ruang } from "./ruang.js";

// Hanya model ini yang boleh dipakai lewat chat dan pindai layar.
const MODEL_CHAT = ["gemini-3.6-flash", "gemini-flash-lite-latest"];

async function geminiAsli(env, model, isi) {
  const r = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_KEY },
      body: JSON.stringify(isi),
    }
  );
  return new Response(bersihkan(await r.text(), r.ok, isi), {
    status: r.status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

async function bacaIsi(req, maks) {
  const teks = await req.text();
  if (teks.length > maks) return null;
  try { return JSON.parse(teks); } catch (e) { return null; }
}

async function rute(req, env) {
  const url = new URL(req.url);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  const rg = await ruangRute(req, env);
  if (rg) return rg;
  const gl = await galeriRute(req, env);
  if (gl) return gl;
  if (url.pathname === "/api/kredit") {
    const uid = await akun(tokenDari(req));
    if (!uid) return belumMasuk();
    const set = await ambil(env);
    const dasar = dasarAkun(set, uid);
    return reply({ ...(await dompet(env, uid).sisa(dasar.batas)), tingkat: (bebas(env, uid) || bebasSet(set, uid)) ? "bebas" : dasar.tingkat, perawatan: set.perawatan.aktif });
  }
  // Batas kecepatan per IP untuk jalur yang memanggil AI atau menebak kode: 60 permintaan per menit.
  if (["/api/solve", "/api/sapa", "/api/chat-stream", "/api/baca-file", "/api/undangan/pakai", "/"].includes(url.pathname) && req.method !== "GET") {
    const ip = req.headers.get("CF-Connecting-IP") || "?";
    const lj = await env.KREDIT.get(env.KREDIT.idFromName("ip:" + ip)).laju((await siagaAktif(env)) ? 20 : 60, 60000);
    if (!lj.ok) { await catatSiaga(env, "laju_ip"); return galat(429, "Terlalu banyak permintaan dari jaringanmu. Tunggu " + lj.tunggu + " detik.", "TERLALU_CEPAT"); }
  }
  if (url.pathname === "/api/solve") return solve(req, env);
  if (url.pathname === "/api/undangan/pakai" && req.method === "POST") return tebusKode(req, env);

  // Kurs mata uang (gratis, tanpa kunci). Hanya untuk pengguna yang sudah masuk; di-cache 1 jam.
  if (url.pathname === "/api/kurs") {
    if (!(await akun(tokenDari(req)))) return belumMasuk();
    return kurs();
  }
  if (req.method !== "POST") return new Response("NIKO Gemini OK");

  // Celetukan robot: tidak memakai kredit chat, tapi dibatasi dan hanya teks pendek.
  if (url.pathname === "/api/sapa") {
    const b = await bacaIsi(req, 8000);
    const teks = b?.contents?.[0]?.parts?.[0]?.text;
    if (typeof teks !== "string" || teks.length > 4000) return galat(400, "Permintaan tidak sah.", "SALAH");
    const isiSapa = {
      contents: [{ role: "user", parts: [{ text: teks }] }],
      generationConfig: { temperature: 1.1, responseMimeType: "application/json", maxOutputTokens: 2048 },
    };
    denganKepribadian(isiSapa, await ambil(env));
    return denganKredit(req, env, "sapaan", async () => {
      const r = await gemini(env, "gemini-flash-lite-latest", isiSapa);
      return [429, 500, 503, 504].includes(r.status) ? await cadangan(env, isiSapa, r) : r;
    });
  }

  // Chat utama dengan jawaban mengalir (SSE). Memakai kredit "sapaan" yang sama dengan /api/sapa.
  if (url.pathname === "/api/chat-stream") {
    const b = await bacaIsi(req, 12000);
    const teks = b?.contents?.[0]?.parts?.[0]?.text;
    if (typeof teks !== "string" || teks.length > 4000) return galat(400, "Permintaan tidak sah.", "SALAH");
    const isiAlir = {
      contents: [{ role: "user", parts: [{ text: teks }] }],
      generationConfig: { temperature: 1.0, maxOutputTokens: 2048 },
    };
    const cari = b.cari === true;
    denganKepribadian(isiAlir, await ambil(env));
    if (cari) isiAlir.tools = [{ google_search: {} }];
    return denganKredit(req, env, "sapaan", () => alirGemini(env, isiAlir, cari));
  }

  // Baca gambar / PDF / teks hasil ekstraksi ZIP. Jawaban berbentuk JSON Gemini biasa (bukan SSE).
  if (url.pathname === "/api/baca-file") {
    const b = await bacaIsi(req, 9000000);
    const teks = b?.teks, mime = b?.mime || "", data = b?.data || "";
    if (typeof teks !== "string" || !teks || teks.length > 30000) return galat(400, "Permintaan tidak sah.", "SALAH");
    if (data && (typeof data !== "string" || !MIME_FILE.includes(mime) || data.length > 8500000)) return galat(400, "Jenis atau ukuran berkas tidak didukung.", "SALAH");
    const bagian = [];
    if (data) bagian.push({ inlineData: { mimeType: mime, data } });
    bagian.push({ text: teks });
    const isiFile = { contents: [{ role: "user", parts: bagian }], generationConfig: { temperature: 0.6, maxOutputTokens: 8192 } };
    return denganKredit(req, env, "layar", () => bacaFile(env, isiFile));
  }

  if (url.pathname !== "/") return galat(404, "Alamat tidak ada.", "SALAH");
  const model = url.searchParams.get("model");
  if (!MODEL_CHAT.includes(model)) return galat(400, "Model tidak diizinkan.", "SALAH");
  const b = await bacaIsi(req, 4000000);
  if (!b || !Array.isArray(b.contents)) return galat(400, "Permintaan tidak sah atau terlalu besar.", "SALAH");
  const isi = { contents: b.contents, systemInstruction: b.systemInstruction, generationConfig: b.generationConfig };
  if (isi.generationConfig) delete isi.generationConfig.candidateCount;
  const set = await ambil(env);
  denganKepribadian(isi, set);
  // Aplikasi memakai Flash Lite untuk scan layar: tidak memotong kredit chat.
  // Jenis ditentukan server dari model, jadi tidak bisa diakali untuk chat 3.6 Flash.
  const jenis = model === "gemini-flash-lite-latest" ? "layar" : "chat";
  return denganKredit(req, env, jenis, async () => { let utama; const t0 = Date.now(); for (const m of (jenis === "chat" ? set.model.urutan : [...new Set([model, "gemini-3.1-flash-lite", "gemini-2.5-flash-lite"])])) { if (utama && Date.now() - t0 > 10000) break; const r = await gemini(env, m, isi); if (![404, 429, 500, 503, 504].includes(r.status)) return r; utama ||= r; } return (jenis === "chat" && utama && [429, 500, 503, 504].includes(utama.status)) ? await cadangan(env, isi, utama) : utama; });
}

export default {
  async fetch(req, env, ctx) {
    const adm = await adminHandler(req, env);
    if (adm) return adm;
    ctx.waitUntil(catatPengguna(req, env).catch(() => {}));
    try { return await rute(req, env); }
    catch (e) { return galat(503, "Server sedang bermasalah. Coba lagi.", "GAGAL"); }
  },
};

// Hanya bisa dipanggil worker niko-gambar lewat service binding, tidak dari internet.
export class KreditInternal extends WorkerEntrypoint {
  async pakaiGambar(token) {
    const uid = await akun(token);
    if (!uid) return { status: 401 };
    const set = await ambil(this.env);
    const pemilik = bebas(this.env, uid) || bebasSet(set, uid);
    if (set.perawatan.aktif && !pemilik) return { status: 503, uid, pesan: set.perawatan.pesan };
    if (pemilik) return { status: 200, uid, hari: "bebas" };
    if ((await dompet(this.env, uid).cekStatus()) !== "disetujui") return { status: 403, uid };
    const p = await dompet(this.env, uid).pakai("gambar", dasarAkun(set, uid).batas);
    return p.ok ? { status: 200, uid, hari: p.hari } : { status: 429 };
  }
  async kembalikanGambar(uid, hari) {
    if (hari !== "bebas") await dompet(this.env, uid).kembalikan("gambar", hari);
  }
}

// Batas waktu tiap panggilan Gemini, supaya tidak menggantung sampai 524.
function gemini(env, model, isi) {
  const mulai = Date.now();
  return gemini2(env, model, isi).then(async (r) => { await catatHulu(env, r.status); console.log("MODEL", model, "status", r.status, "ms", Date.now() - mulai); return r; });
}
function gemini2(env, model, isi) {
  return Promise.race([
    geminiCepat(env, model, isi),
    new Promise((ok) => setTimeout(() => ok(new Response(
      JSON.stringify({ error: { code: 504, status: "TIMEOUT", message: "Gemini terlalu lama menjawab. Coba lagi." } }),
      { status: 504, headers: { ...CORS, "Content-Type": "application/json" } }
    )), 8000)),
  ]);
}

// gemini-3.6-flash: coba level berpikir rendah; kalau ditolak (400), ulangi seperti biasa.
async function geminiCepat(env, model, isi) {
  if (model !== "gemini-3.6-flash" || (isi.generationConfig && isi.generationConfig.thinkingConfig)) {
    return geminiAsli(env, model, isi);
  }
  const cepat = { ...isi, generationConfig: { ...(isi.generationConfig || {}), thinkingConfig: { thinkingLevel: "low" } } };
  const r = await geminiAsli(env, model, cepat);
  if (r.status === 400) return geminiAsli(env, model, isi);
  return r;
}

const MODEL_CEPAT = ["gemini-flash-lite-latest", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite"];

// Membuang tanda LaTeX ($...$, \times, dll.) dari jawaban teks supaya enak dibaca.
const SIMBOL = { times: "×", div: "÷", cdot: "·", pm: "±", leq: "≤", le: "≤", geq: "≥", ge: "≥", neq: "≠", ne: "≠", approx: "≈", rightarrow: "→", to: "→", leftarrow: "←", infty: "∞", pi: "π", ldots: "…", dots: "…" };
function rapikanBagian(t) {
  return t
    .replace(/\$\$([\s\S]+?)\$\$/g, (m, x) => x)
    .replace(/\\\(([\s\S]+?)\\\)/g, (m, x) => x)
    .replace(/\\\[([\s\S]+?)\\\]/g, (m, x) => x)
    .replace(/\$([^$\n]{1,200}?)\$/g, (m, x) => (/^\s|\s$/.test(x) ? m : x))
    .replace(/\\text\{([^{}]*)\}/g, (m, x) => x)
    .replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, (m, a, b) => (/^[\w.]+$/.test(a) && /^[\w.]+$/.test(b) ? a + "/" + b : "(" + a + ")/(" + b + ")"))
    .replace(/\\sqrt\{([^{}]*)\}/g, (m, x) => "√(" + x + ")")
    .replace(/\^\{([^{}]*)\}/g, (m, x) => "^" + x)
    .replace(/\\(left|right)(?![a-zA-Z])/g, "")
    .replace(/\\([a-zA-Z]+)(?![a-zA-Z])/g, (m, k) => (SIMBOL[k] !== undefined ? SIMBOL[k] : m))
    .replace(/\\%/g, "%");
}
function rapikanMatematika(t) {
  return t.split(/(\x60{3}[\s\S]*?\x60{3}|\x60[^\x60\n]*\x60)/).map((b, i) => (i % 2 === 1 ? b : rapikanBagian(b))).join("");
}
function bersihkan(teks, ok, isi) {
  if (!ok || (isi && isi.generationConfig && isi.generationConfig.responseMimeType === "application/json")) return teks;
  try {
    const j = JSON.parse(teks);
    for (const c of j.candidates || []) {
      for (const p of (c.content && c.content.parts) || []) {
        if (typeof p.text === "string") p.text = rapikanMatematika(p.text);
      }
    }
    return JSON.stringify(j);
  } catch (e) { return teks; }
}

// Cadangan saat kuota Gemini habis: teks saja, tanpa gambar.
// Urutan: Cloudflare Workers AI -> Groq -> OpenRouter (dua terakhir aktif kalau kuncinya dipasang).
function jawabanGemini(teks, sumber) {
  return new Response(
    JSON.stringify({
      candidates: [{ content: { role: "model", parts: [{ text: rapikanMatematika(teks) }] }, finishReason: "STOP" }],
      cadangan: sumber, // penanda untuk aplikasi: jawaban ini bukan dari Gemini
    }),
    { status: 200, headers: { ...CORS, "Content-Type": "application/json", "X-Mode": "cadangan" } }
  );
}
async function cadangan(env, isi, gagal) {
  try {
    const pesan = keFormatPesan(isi);
    if (!pesan) return gagal; // ada gambar/berkas: cadangan teks tidak bisa membantu
    if (env.AI) {
      try {
        const out = await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", { messages: pesan, max_tokens: 1024 });
        if (out && out.response) return jawabanGemini(out.response, "workers-ai");
      } catch (e) { console.log("CADANGAN workers-ai gagal"); }
    }
    const teks = await cadanganLuar(env, pesan, 1024);
    return teks ? jawabanGemini(teks.teks, teks.sumber) : gagal;
  } catch (e) {
    return gagal;
  }
}

// ===== Jawaban mengalir (SSE) untuk chat utama =====
// Format ke aplikasi: baris "data: {...}" berisi {t: potongan teks}; di akhir {final: teks yang sudah dirapikan}
// lalu "data: [DONE]". Kalau Gemini penuh, jawaban dari cadangan dikirim sekaligus dengan {cadangan: nama}.
const SSE = { ...CORS, "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store" };

function sseSatu(teks, sumber) {
  const e = JSON.stringify;
  return new Response(
    "data: " + e({ t: teks, cadangan: sumber }) + "\n\n" + "data: " + e({ final: teks }) + "\n\ndata: [DONE]\n\n",
    { status: 200, headers: SSE }
  );
}

const MATA_UANG = ["IDR", "USD", "EUR", "SGD", "MYR", "JPY", "GBP", "AUD", "SAR", "CNY", "KRW", "THB", "INR"];
async function kurs() {
  try {
    const r = await fetch("https://open.er-api.com/v6/latest/USD", { cf: { cacheTtl: 3600, cacheEverything: true }, signal: AbortSignal.timeout(8000) });
    const j = r.ok ? await r.json() : null;
    if (!j || j.result !== "success" || !j.rates) return galat(502, "Kurs sedang tidak tersedia.", "GAGAL");
    const rates = {};
    for (const k of MATA_UANG) if (typeof j.rates[k] === "number") rates[k] = j.rates[k];
    return reply({ basis: "USD", rates, diperbarui: j.time_last_update_utc || "" });
  } catch (e) { return galat(502, "Kurs sedang tidak tersedia.", "GAGAL"); }
}

const MIME_FILE = ["image/png", "image/jpeg", "image/webp", "image/heic", "image/heif", "application/pdf"];

// Panggilan sekali jalan (tanpa SSE) untuk berkas; batas waktu lebih longgar karena PDF bisa besar.
async function bacaFile(env, isi) {
  let r = null;
  for (const m of MODEL_CEPAT) {
    try {
      r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + m + ":generateContent", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_KEY },
        body: JSON.stringify(isi),
        signal: AbortSignal.timeout(25000),
      });
    } catch (e) { r = null; continue; }
    await catatHulu(env, r.status);
    if (![404, 429, 500, 503, 504].includes(r.status)) break;
  }
  if (!r) return galat(502, "Gagal menghubungi AI. Coba lagi.", "GAGAL");
  if (!r.ok) return galat(r.status === 400 ? 400 : 502, r.status === 400 ? "Berkas tidak bisa dibaca AI. Coba berkas lain." : "Gagal menghubungi AI. Coba lagi.", "GAGAL");
  const j = await r.json().catch(() => null);
  const t = (j?.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("");
  if (!t) return galat(502, "AI tidak menemukan isi yang bisa dibaca.", "GAGAL");
  return jawabanFile(t);
}
function jawabanFile(teks) {
  return new Response(
    JSON.stringify({ candidates: [{ content: { role: "model", parts: [{ text: rapikanMatematika(teks) }] }, finishReason: "STOP" }] }),
    { status: 200, headers: { ...CORS, "Content-Type": "application/json" } }
  );
}

// Daftar sumber dari pencarian Google (grounding), maksimal 4, tanpa duplikat.
function daftarSumber(meta) {
  const out = [], lihat = new Set();
  for (const c of meta?.groundingChunks || []) {
    const u = c?.web?.uri; if (!u || lihat.has(u)) continue;
    lihat.add(u); out.push("• " + (c.web.title || u) + "\n  " + u);
    if (out.length >= 4) break;
  }
  return out.length ? "\n\nSumber:\n" + out.join("\n") : "";
}

async function alirGemini(env, isi, cari) {
  const model = "gemini-flash-lite-latest";
  let r = null;
  try {
    r = await Promise.race([
      fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":streamGenerateContent?alt=sse", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_KEY },
        body: JSON.stringify(isi),
      }),
      new Promise((_, tolak) => setTimeout(() => tolak(new Error("timeout")), cari ? 14000 : 8000)),
    ]);
  } catch (e) { r = null; }

  if (cari && r && !r.ok && r.status === 400) {
    // Pencarian web tidak tersedia untuk model/akun ini: ulangi tanpa pencarian.
    const { tools, ...polos } = isi;
    return alirGemini(env, polos, false);
  }
  if (r) await catatHulu(env, r.status);
  if (!r || !r.ok || !r.body) {
    const gagal = galat(502, "Gagal menghubungi AI. Coba lagi.", "GAGAL");
    if (!r || [429, 500, 503, 504].includes(r.status)) {
      const c = await cadangan(env, isi, gagal);
      if (c.status === 200) {
        try {
          const j = await c.json();
          const t = j?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (t) return sseSatu(t, j.cadangan || "cadangan");
        } catch (e) {}
      }
    }
    return gagal;
  }

  const { readable, writable } = new TransformStream();
  const enc = new TextEncoder();
  (async () => {
    const w = writable.getWriter();
    const dec = new TextDecoder();
    const rd = r.body.getReader();
    let buf = "", penuh = "", galatAliran = false, meta = null;
    const kirim = (o) => w.write(enc.encode("data: " + JSON.stringify(o) + "\n\n"));
    try {
      for (;;) {
        const { done, value } = await rd.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf("\n")) >= 0) {
          const baris = buf.slice(0, i).replace(/\r$/, "");
          buf = buf.slice(i + 1);
          if (!baris.startsWith("data:")) continue;
          const d = baris.slice(5).trim();
          if (!d || d === "[DONE]") continue;
          try {
            const j = JSON.parse(d);
            const t = (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("");
            if (t) { penuh += t; await kirim({ t }); }
            if (j.candidates?.[0]?.groundingMetadata) meta = j.candidates[0].groundingMetadata;
          } catch (e) {}
        }
      }
    } catch (e) { galatAliran = true; }
    try {
      if (penuh && !galatAliran) await kirim({ final: rapikanMatematika(penuh) + (cari ? daftarSumber(meta) : "") });
      await w.write(enc.encode("data: [DONE]\n\n"));
      await w.close();
    } catch (e) {}
  })();
  return new Response(readable, { status: 200, headers: SSE });
}
