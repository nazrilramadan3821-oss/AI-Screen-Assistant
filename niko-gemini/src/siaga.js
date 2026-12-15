// Mode siaga (otomatis saat banyak kejadian mencurigakan) dan pemantau kuota Gemini.
// Semua catatan disimpan di objek "__daftar__"; modul ini hanya jembatan tipis dengan cache singkat.
const buku = (env) => env.KREDIT.get(env.KREDIT.idFromName("__daftar__"));
let cache = { t: 0, aktif: false };

export async function siagaAktif(env) {
  if (Date.now() - cache.t < 10000) return cache.aktif;
  try { cache = { t: Date.now(), aktif: (await buku(env).siaga()).aktif }; } catch (e) { cache.t = Date.now(); }
  return cache.aktif;
}
export const lupakanSiaga = () => { cache.t = 0; };
export async function catatSiaga(env, jenis) { try { await buku(env).siagaCatat(jenis); } catch (e) {} }
// Dipanggil tiap kali Gemini menjawab; hanya status 429 (kuota) yang dicatat.
export async function catatHulu(env, status) { if (status === 429) { try { await buku(env).hulu429(); } catch (e) {} } }
