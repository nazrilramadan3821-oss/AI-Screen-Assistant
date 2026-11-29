// Memeriksa token login Google (Firebase ID token) yang dikirim aplikasi.
const PROYEK = "niko-asisten";
const URL_KUNCI = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
let simpanan = { kunci: [], diambil: 0 };

const keByte = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const keJson = s => JSON.parse(new TextDecoder().decode(keByte(s)));

async function cariKunci(kid) {
  const umur = Date.now() - simpanan.diambil;
  let k = simpanan.kunci.find(x => x.kid === kid);
  if ((k && umur < 3600000) || (!k && umur < 60000)) return k;
  const r = await fetch(URL_KUNCI);
  if (!r.ok) throw new Error("Kunci Google tidak bisa diambil");
  simpanan = { kunci: (await r.json()).keys, diambil: Date.now() };
  return simpanan.kunci.find(x => x.kid === kid);
}

// Hasil: uid akun, atau null kalau token tidak sah.
export async function akun(token) {
  const bagian = String(token || "").split(".");
  if (bagian.length !== 3) return null;
  let kepala, isi, tanda;
  try { kepala = keJson(bagian[0]); isi = keJson(bagian[1]); tanda = keByte(bagian[2]); }
  catch (e) { return null; }
  const kini = Math.floor(Date.now() / 1000);
  if (!kepala || !isi || kepala.alg !== "RS256") return null;
  if (isi.aud !== PROYEK || isi.iss !== "https://securetoken.google.com/" + PROYEK) return null;
  if (!(isi.exp > kini) || !(isi.iat <= kini + 300)) return null;
  if (typeof isi.sub !== "string" || !isi.sub) return null;
  if (!isi.firebase || isi.firebase.sign_in_provider !== "google.com") return null;
  const jwk = await cariKunci(kepala.kid);
  if (!jwk) return null;
  const alg = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
  const kunci = await crypto.subtle.importKey("jwk", jwk, alg, false, ["verify"]);
  const sah = await crypto.subtle.verify(alg, kunci, tanda,
    new TextEncoder().encode(bagian[0] + "." + bagian[1]));
  if (!sah) return null; if (EMAIL.size > 500) EMAIL.clear(); EMAIL.set(isi.sub, isi.email_verified === true ? String(isi.email || "").toLowerCase() : ""); return isi.sub;
}

export const tokenDari = req => (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");

const EMAIL = new Map();
export function bebas(env, uid) {
  const daftar = String((env && env.AKUN_BEBAS) || "").toLowerCase().split(",").map(x => x.trim()).filter(Boolean);
  const surel = EMAIL.get(uid) || "";
  return daftar.includes(String(uid).toLowerCase()) || (surel !== "" && daftar.includes(surel));
}
export const emailDari = (uid) => EMAIL.get(uid) || "";
