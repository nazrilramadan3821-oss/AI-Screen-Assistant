import { akun, tokenDari, emailDari } from "./auth.js";
import { dompet } from "./kredit.js";
import { CORS, reply, galat } from "./balas.js";
import { belumMasuk } from "./potong.js";
import { TINGKAT, segarkan } from "./pengaturan.js";

// Kode undangan: admin membuat kode, pengguna memasukkannya di aplikasi.
// Kode bisa memberi pangkat VIP (perunggu/perak/emas), persetujuan otomatis, atau keduanya.
// Jatah tiap pangkat tetap diatur admin lewat pengaturan (tidak ada angka jatah di sini).

// Tanpa I, L, O, 0, 1 supaya tidak salah baca. 31 huruf x 10 posisi = sekitar 49 bit, tidak bisa ditebak.
const ABJAD = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function kodeBaru() {
  let s = "";
  const maks = 256 - (256 % ABJAD.length);
  while (s.length < 10) {
    const b = crypto.getRandomValues(new Uint8Array(16));
    for (const x of b) if (x < maks && s.length < 10) s += ABJAD[x % ABJAD.length];
  }
  return s;
}

export const tampilKode = (k) => "NIKO-" + k.slice(0, 5) + "-" + k.slice(5);

// Terima "niko-abcde-fghjk", "ABCDEFGHJK", dan sejenisnya. Hasil: 10 karakter baku, atau null.
export function bakukanKode(teks) {
  let s = String(teks || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (s.length === 14 && s.startsWith("NIKO")) s = s.slice(4);
  return /^[A-Z0-9]{10}$/.test(s) && [...s].every((c) => ABJAD.includes(c)) ? s : null;
}

// Periksa permintaan admin untuk membuat kode. Hasil: { galat } atau { data }.
export function periksaBuat(b) {
  if (!b || typeof b !== "object") return { galat: "Data tidak sah" };
  const tingkat = b.tingkat === undefined ? null : b.tingkat;
  if (!(tingkat === null || TINGKAT.includes(tingkat))) return { galat: "Pangkat tidak dikenal" };
  const setuju = b.setuju === true;
  if (!tingkat && !setuju) return { galat: "Kode harus memberi pangkat VIP, persetujuan otomatis, atau keduanya" };
  const maks = b.maks === undefined ? 1 : b.maks;
  if (!Number.isInteger(maks) || maks < 1 || maks > 1000) return { galat: "Jumlah pemakaian harus 1–1000" };
  const hari = b.hari === undefined ? 30 : b.hari;
  if (!Number.isInteger(hari) || hari < 0 || hari > 365) return { galat: "Masa berlaku harus 0–365 hari (0 = tanpa batas)" };
  const catatan = b.catatan === undefined ? "" : b.catatan;
  if (typeof catatan !== "string" || catatan.length > 80) return { galat: "Catatan maksimal 80 huruf" };
  return { data: { tingkat, setuju, maks, hari, catatan: catatan.trim() } };
}

// Satu sel CSV. Sel yang diawali = + - @ diberi tanda kutip di depan supaya tidak dibaca sebagai rumus di Excel.
export function selCsv(v) {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
// BOM di depan supaya Excel membaca UTF-8 dengan benar.
export const buatCsv = (baris) => "﻿" + baris.map((r) => r.map(selCsv).join(",")).join("\r\n") + "\r\n";

// Pengguna memasukkan kode: POST /api/undangan/pakai  { kode }
export async function tebusKode(req, env) {
  const uid = await akun(tokenDari(req));
  if (!uid) return belumMasuk();
  const teks = await req.text();
  let b = null;
  if (teks.length <= 500) { try { b = JSON.parse(teks); } catch (e) {} }
  const kode = bakukanKode(b && b.kode);
  const bk = env.KREDIT.get(env.KREDIT.idFromName("__daftar__"));
  const email = emailDari(uid);
  await bk.catat(uid, email);
  const d = dompet(env, uid);
  const status = await d.cekStatus();
  if (status === "diblokir") return galat(403, "Akun ini diblokir.", "DIBLOKIR");
  // Kode salah format tetap dihitung sebagai percobaan gagal supaya tidak bisa ditebak-tebak.
  const h = await bk.kodeTebus(uid, email, kode, TINGKAT);
  if (h.galat === "jebakan") {
    await d.blokirKarena("kode jebakan");
    await bk.isiStatus(uid, "diblokir");
    await bk.tambahLog({ jenis: "status", uid, email, dari: status, ke: "diblokir", oleh: "otomatis", alasan: "memakai kode jebakan" });
    return galat(400, "Kode tidak berlaku.", "KODE_TIDAK_BERLAKU");
  }
  if (h.galat === "terlalu_sering") return galat(429, "Terlalu banyak percobaan. Coba lagi 10 menit lagi.", "TERLALU_SERING");
  if (h.galat === "sudah_dipakai") return galat(409, "Kamu sudah pernah memakai kode ini.", "SUDAH_DIPAKAI");
  if (h.galat) return galat(400, "Kode tidak berlaku.", "KODE_TIDAK_BERLAKU");
  let disetujui = status === "disetujui";
  if (h.setuju && status === "menunggu") {
    await d.aturStatus("disetujui");
    await bk.isiStatus(uid, "disetujui");
    await bk.tambahLog({ jenis: "status", uid, email, dari: "menunggu", ke: "disetujui", oleh: "kode undangan" });
    disetujui = true;
  }
  segarkan();
  return Response.json({ ok: true, tingkat: h.tingkatAkhir, disetujui }, { headers: { ...CORS, "Cache-Control": "no-store" } });
}
