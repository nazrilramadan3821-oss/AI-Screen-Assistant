import { akun, tokenDari, bebas } from "./auth.js";
import { dompet } from "./kredit.js";
import { galat } from "./balas.js";

export const belumMasuk = () => galat(401, "Silakan masuk dengan Google dulu.", "BELUM_MASUK");

// Cek login, potong 1 kredit, jalankan AI. Kalau AI gagal, kredit dikembalikan.
export async function denganKredit(req, env, jenis, kerja) {
  const uid = await akun(tokenDari(req));
  if (!uid) return belumMasuk();
  if (bebas(env, uid)) { try { return await kerja(); } catch (e) { return galat(502, "Gagal menghubungi AI. Coba lagi.", "GAGAL"); } }
  const d = dompet(env, uid);
  const st = await d.cekStatus();
  if (st !== "disetujui") return galat(403, st === "diblokir" ? "Akun kamu diblokir oleh admin." : "Akun kamu menunggu persetujuan admin.", "MENUNGGU");
  const p = await d.pakai(jenis);
  if (!p.ok) {
    const nama = jenis === "layar" ? "Batas scan layar" : "Kredit " + jenis;
    return galat(429, nama + " hari ini habis. Reset pukul 00.00 WITA.", "KREDIT_HABIS");
  }
  let r;
  try { r = await kerja(); }
  catch (e) { r = galat(502, "Gagal menghubungi AI. Coba lagi.", "GAGAL"); }
  if (!r.ok) await d.kembalikan(jenis, p.hari);
  return r;
}
