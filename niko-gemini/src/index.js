import { WorkerEntrypoint } from "cloudflare:workers";
import { akun, tokenDari } from "./auth.js";
import { dompet } from "./kredit.js";
import { CORS, reply, galat } from "./balas.js";
import { denganKredit, belumMasuk } from "./potong.js";
import { solve } from "./solve.js";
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
  return new Response(await r.text(), {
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
    return denganKredit(req, env, "sapaan", () => gemini(env, "gemini-flash-lite-latest", {
      contents: [{ role: "user", parts: [{ text: teks }] }],
      generationConfig: { temperature: 1.1, responseMimeType: "application/json", maxOutputTokens: 2048 },
    }));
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
  return denganKredit(req, env, jenis, async () => { let utama; const t0 = Date.now(); for (const m of [...new Set([model, ...(jenis === "chat" ? ["gemini-flash-lite-latest", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite", "gemini-3.8-flash", "gemini-flash-latest", "gemini-3.5-flash", "gemini-3-flash-preview", "gemini-2.5-flash"] : ["gemini-3.1-flash-lite", "gemini-2.5-flash-lite", "gemini-3.5-flash", "gemini-flash-latest", "gemini-3-flash-preview", "gemini-2.5-flash"])])]) { if (utama && Date.now() - t0 > 60000) break; const r = await gemini(env, m, isi); if (![404, 429, 500, 503, 504].includes(r.status)) return r; utama ||= r; } return utama; });
}

export default {
  async fetch(req, env) {
    try { return await rute(req, env); }
    catch (e) { return galat(503, "Server sedang bermasalah. Coba lagi.", "GAGAL"); }
  },
};

// Hanya bisa dipanggil worker niko-gambar lewat service binding, tidak dari internet.
export class KreditInternal extends WorkerEntrypoint {
  async pakaiGambar(token) {
    const uid = await akun(token);
    if (!uid) return { status: 401 };
    const p = await dompet(this.env, uid).pakai("gambar");
    return p.ok ? { status: 200, uid, hari: p.hari } : { status: 429 };
  }
  async kembalikanGambar(uid, hari) {
    await dompet(this.env, uid).kembalikan("gambar", hari);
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
    )), 25000)),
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
