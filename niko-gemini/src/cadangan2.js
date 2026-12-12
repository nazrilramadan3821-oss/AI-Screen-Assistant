// Cadangan tingkat 2 (teks saja): dicoba kalau Gemini dan Workers AI sama-sama gagal.
// Urutan: Groq, lalu OpenRouter. Masing-masing hanya dipakai kalau kuncinya sudah dipasang
// sebagai secret di Worker (GROQ_KEY / OPENROUTER_KEY). Kalau belum ada, otomatis dilewati.
//
// Pasang kunci (sekali saja, di folder niko-gemini):
//   npx wrangler secret put GROQ_KEY
//   npx wrangler secret put OPENROUTER_KEY
// Nama model bisa diganti tanpa ubah kode lewat variabel GROQ_MODEL / OPENROUTER_MODEL.

const PENYEDIA = [
  {
    nama: "groq",
    kunci: "GROQ_KEY",
    url: "https://api.groq.com/openai/v1/chat/completions",
    model: (env) => env.GROQ_MODEL || "llama-3.3-70b-versatile",
  },
  {
    nama: "openrouter",
    kunci: "OPENROUTER_KEY",
    url: "https://openrouter.ai/api/v1/chat/completions",
    model: (env) => env.OPENROUTER_MODEL || "meta-llama/llama-3.3-70b-instruct:free",
  },
];

const BATAS_WAKTU_MS = 8000;

// Ubah permintaan format Gemini menjadi daftar pesan format OpenAI.
// Mengembalikan null kalau ada gambar/berkas (penyedia cadangan hanya menerima teks).
export function keFormatPesan(isi) {
  const pesan = [];
  const sys = (isi?.systemInstruction?.parts || []).map((p) => p.text || "").join("");
  if (sys) pesan.push({ role: "system", content: sys });
  for (const c of isi?.contents || []) {
    const parts = c.parts || [];
    if (parts.some((p) => p.inlineData || p.fileData)) return null;
    pesan.push({
      role: c.role === "model" ? "assistant" : "user",
      content: parts.map((p) => p.text || "").join(""),
    });
  }
  return pesan.length ? pesan : null;
}

async function tanya(penyedia, env, pesan, maksToken) {
  const ctl = new AbortController();
  const waktu = setTimeout(() => ctl.abort(), BATAS_WAKTU_MS);
  try {
    const r = await fetch(penyedia.url, {
      method: "POST",
      signal: ctl.signal,
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + env[penyedia.kunci] },
      body: JSON.stringify({ model: penyedia.model(env), messages: pesan, max_tokens: maksToken }),
    });
    if (!r.ok) return null;
    const j = await r.json();
    const teks = j?.choices?.[0]?.message?.content;
    return typeof teks === "string" && teks.trim() ? teks : null;
  } catch (e) {
    return null;
  } finally {
    clearTimeout(waktu);
  }
}

// Mengembalikan { teks, sumber }, atau null kalau semua penyedia gagal / tidak ada kunci.
export async function cadanganLuar(env, pesan, maksToken = 1024) {
  for (const p of PENYEDIA) {
    if (!env[p.kunci]) continue;
    const teks = await tanya(p, env, pesan, maksToken);
    if (teks) {
      console.log("CADANGAN", p.nama, "berhasil");
      return { teks, sumber: p.nama };
    }
    console.log("CADANGAN", p.nama, "gagal");
  }
  return null;
}
