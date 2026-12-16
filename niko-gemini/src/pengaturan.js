import { BATAS } from "./kredit.js";

// Pangkat VIP dari yang terendah ke tertinggi.
export const TINGKAT = ["perunggu", "perak", "emas"];
export const MODEL_SAH = ["gemini-flash-lite-latest", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite", "gemini-3.6-flash"];

// Nilai bawaan. Admin bisa mengubahnya dari aplikasi; yang diubah disimpan, sisanya tetap bawaan.
export const BAWAAN = {
  batas: { ...BATAS },
  lonjakan: 40, // permintaan per menit sebelum diblokir otomatis (0 = mati)
  model: { urutan: ["gemini-flash-lite-latest", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite"] },
  perawatan: { aktif: false, pesan: "Niko sedang perawatan sebentar. Coba lagi nanti ya." },
  kepribadian: "",
  tingkat: {
    perunggu: { chat: 40, gambar: 20, layar: 150, sapaan: 150 },
    perak: { chat: 80, gambar: 40, layar: 250, sapaan: 250 },
    emas: { chat: 200, gambar: 100, layar: 500, sapaan: 500 },
  },
  vip: {}, // { uid: { tingkat, email, sejak } }
};

const JENIS = Object.keys(BATAS);
const angka = (v) => Number.isInteger(v) && v >= 0 && v <= 100000;

// Gabungkan bawaan dengan yang tersimpan.
export function gabung(simpan) {
  const s = simpan || {};
  const h = structuredClone(BAWAAN);
  if (s.batas) for (const j of JENIS) if (angka(s.batas[j])) h.batas[j] = s.batas[j];
  if (Number.isInteger(s.lonjakan) && s.lonjakan >= 0 && s.lonjakan <= 1000) h.lonjakan = s.lonjakan;
  if (s.model && Array.isArray(s.model.urutan) && s.model.urutan.length && s.model.urutan.every((m) => MODEL_SAH.includes(m))) h.model.urutan = s.model.urutan;
  if (s.perawatan) {
    h.perawatan.aktif = s.perawatan.aktif === true;
    if (typeof s.perawatan.pesan === "string" && s.perawatan.pesan.trim()) h.perawatan.pesan = s.perawatan.pesan.trim().slice(0, 200);
  }
  if (typeof s.kepribadian === "string") h.kepribadian = s.kepribadian.slice(0, 500);
  if (s.tingkat) for (const t of TINGKAT) if (s.tingkat[t]) for (const j of JENIS) if (angka(s.tingkat[t][j])) h.tingkat[t][j] = s.tingkat[t][j];
  if (s.vip && typeof s.vip === "object") for (const [uid, v] of Object.entries(s.vip)) if (v && (TINGKAT.includes(v.tingkat) || v.tingkat === "bebas")) h.vip[uid] = v;
  return h;
}

// Periksa perubahan dari admin. Hasil: { ok, simpan } atau { galat }.
export function terapkan(lama, p) {
  if (!p || typeof p !== "object" || Array.isArray(p)) return { galat: "Data tidak sah" };
  const s = structuredClone(lama || {});
  if ("batas" in p) {
    if (!p.batas || typeof p.batas !== "object") return { galat: "Jatah tidak sah" };
    s.batas = s.batas || {};
    for (const [j, v] of Object.entries(p.batas)) {
      if (!JENIS.includes(j) || !angka(v)) return { galat: "Jatah " + j + " tidak sah (0–100000)" };
      s.batas[j] = v;
    }
  }
  if ("lonjakan" in p) {
    if (!Number.isInteger(p.lonjakan) || p.lonjakan < 0 || p.lonjakan > 1000) return { galat: "Batas blokir otomatis harus 0–1000 (0 = mati)" };
    s.lonjakan = p.lonjakan;
  }
  if ("model" in p) {
    const u = p.model && p.model.urutan;
    if (!Array.isArray(u) || !u.length || !u.every((m) => MODEL_SAH.includes(m)) || new Set(u).size !== u.length) return { galat: "Urutan model tidak sah" };
    s.model = { urutan: u };
  }
  if ("perawatan" in p) {
    const w = p.perawatan;
    if (!w || typeof w.aktif !== "boolean") return { galat: "Mode perawatan tidak sah" };
    if ("pesan" in w && (typeof w.pesan !== "string" || w.pesan.length > 200)) return { galat: "Pesan perawatan maksimal 200 huruf" };
    s.perawatan = { ...(s.perawatan || {}), aktif: w.aktif };
    if (typeof w.pesan === "string") s.perawatan.pesan = w.pesan.trim();
  }
  if ("kepribadian" in p) {
    if (typeof p.kepribadian !== "string" || p.kepribadian.length > 500) return { galat: "Kepribadian maksimal 500 huruf" };
    s.kepribadian = p.kepribadian.trim();
  }
  if ("tingkat" in p) {
    if (!p.tingkat || typeof p.tingkat !== "object") return { galat: "Jatah pangkat tidak sah" };
    s.tingkat = s.tingkat || {};
    for (const [t, q] of Object.entries(p.tingkat)) {
      if (!TINGKAT.includes(t) || !q || typeof q !== "object") return { galat: "Pangkat tidak dikenal: " + t };
      s.tingkat[t] = s.tingkat[t] || {};
      for (const [j, v] of Object.entries(q)) {
        if (!JENIS.includes(j) || !angka(v)) return { galat: "Jatah " + t + "/" + j + " tidak sah" };
        s.tingkat[t][j] = v;
      }
    }
  }
  return { ok: true, simpan: s };
}

// Cache singkat supaya tiap permintaan tidak perlu menanyai penyimpanan.
let cache = { t: 0, v: null };
export async function ambil(env) {
  if (cache.v && Date.now() - cache.t < 30000) return cache.v;
  let simpan = null;
  try { simpan = await env.KREDIT.get(env.KREDIT.idFromName("__daftar__")).pengaturan(); } catch (e) { if (cache.v) return cache.v; }
  cache = { t: Date.now(), v: gabung(simpan) };
  return cache.v;
}
export const segarkan = () => { cache = { t: 0, v: null }; };

// Akun bebas: tidak memakai kredit sama sekali (dari daftar AKUN_BEBAS atau ditandai admin dari aplikasi).
export const bebasSet = (set, uid) => !!(set && set.vip && set.vip[uid] && set.vip[uid].tingkat === "bebas");

// Jatah dasar akun: pengaturan global, ditimpa jatah pangkat VIP kalau punya.
export function dasarAkun(set, uid) {
  const v = set.vip[uid];
  const tingkat = v ? v.tingkat : null;
  return { batas: { ...set.batas, ...(tingkat && set.tingkat[tingkat] ? set.tingkat[tingkat] : {}) }, tingkat };
}

// Tambahkan gaya bicara dari admin ke instruksi sistem Gemini.
export function denganKepribadian(isi, set) {
  if (!set.kepribadian) return isi;
  const lama = isi.systemInstruction && Array.isArray(isi.systemInstruction.parts) ? isi.systemInstruction.parts : [];
  isi.systemInstruction = { parts: [...lama, { text: "Gaya bicara Niko: " + set.kepribadian }] };
  return isi;
}
