import { adminHandler, catatPengguna } from "./admin.js";
import { WorkerEntrypoint } from "cloudflare:workers";
import { akun, tokenDari, bebas } from "./auth.js";
import { dompet } from "./kredit.js";
import { CORS, reply, galat } from "./balas.js";
import { denganKredit, belumMasuk } from "./potong.js";
import { solve } from "./solve.js";
import { keFormatPesan, cadanganLuar } from "./cadangan2.js";
export { Kredit } from "./kredit.js";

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
  if (url.pathname === "/api/kredit") {
    const uid = await akun(tokenDari(req));
    return uid ? reply(await dompet(env, uid).sisa()) : belumMasuk();
  }
  if (url.pathname === "/api/solve") return solve(req, env);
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
    return denganKredit(req, env, "sapaan", async () => {
      const r = await gemini(env, "gemini-flash-lite-latest", isiSapa);
      return [429, 500, 503, 504].includes(r.status) ? await cadangan(env, isiSapa, r) : r;
    });
  }

  if (url.pathname !== "/") return galat(404, "Alamat tidak ada.", "SALAH");
  const model = url.searchParams.get("model");
  if (!MODEL_CHAT.includes(model)) return galat(400, "Model tidak diizinkan.", "SALAH");
  const b = await bacaIsi(req, 4000000);
  if (!b || !Array.isArray(b.contents)) return galat(400, "Permintaan tidak sah atau terlalu besar.", "SALAH");
  const isi = { contents: b.contents, systemInstruction: b.systemInstruction, generationConfig: b.generationConfig };
  if (isi.generationConfig) delete isi.generationConfig.candidateCount;
  // Aplikasi memakai Flash Lite untuk scan layar: tidak memotong kredit chat.
  // Jenis ditentukan server dari model, jadi tidak bisa diakali untuk chat 3.6 Flash.
  const jenis = model === "gemini-flash-lite-latest" ? "layar" : "chat";
  return denganKredit(req, env, jenis, async () => { let utama; const t0 = Date.now(); for (const m of (jenis === "chat" ? MODEL_CEPAT : [...new Set([model, "gemini-3.1-flash-lite", "gemini-2.5-flash-lite"])])) { if (utama && Date.now() - t0 > 10000) break; const r = await gemini(env, m, isi); if (![404, 429, 500, 503, 504].includes(r.status)) return r; utama ||= r; } return (jenis === "chat" && utama && [429, 500, 503, 504].includes(utama.status)) ? await cadangan(env, isi, utama) : utama; });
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
    if (bebas(this.env, uid)) return { status: 200, uid, hari: "bebas" };
    if ((await dompet(this.env, uid).cekStatus()) !== "disetujui") return { status: 403, uid };
    const p = await dompet(this.env, uid).pakai("gambar");
    return p.ok ? { status: 200, uid, hari: p.hari } : { status: 429 };
  }
  async kembalikanGambar(uid, hari) {
    if (hari !== "bebas") await dompet(this.env, uid).kembalikan("gambar", hari);
  }
}

// Batas waktu tiap panggilan Gemini, supaya tidak menggantung sampai 524.
function gemini(env, model, isi) {
  const mulai = Date.now();
  return gemini2(env, model, isi).then((r) => { console.log("MODEL", model, "status", r.status, "ms", Date.now() - mulai); return r; });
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
