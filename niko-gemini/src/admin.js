import { dompet, BATAS } from "./kredit.js";
import { akun, tokenDari, emailDari } from "./auth.js";
import { CORS } from "./balas.js";
import { kodeBaru, tampilKode, bakukanKode, periksaBuat, buatCsv } from "./undangan.js";
import { lupakanSiaga } from "./siaga.js";
import { galeriAdmin } from "./galeri.js";
import { ambil, segarkan, dasarAkun, bebasSet, gabung, terapkan, TINGKAT, BAWAAN, MODEL_SAH } from "./pengaturan.js";
const enc = new TextEncoder();
const RILIS = "https://github.com/nazrilramadan3821-oss/AI-Screen-Assistant/releases/download/terbaru/";
async function versiRilis() {
  try {
    const r = await fetch(RILIS + "versi.json", { cf: { cacheTtl: 120, cacheEverything: true } });
    if (!r.ok) return null;
    const v = await r.json();
    if (!Number.isInteger(v.kode)) return null;
    return { kode: v.kode, nama: String(v.nama || "").slice(0, 20), url: RILIS + "AI-Screen-Assistant.apk", catatan: String(v.catatan || "").slice(0, 300), wajib: false };
  } catch (e) { return null; }
}

async function sha(t) {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function samaKunci(a, b) {
  const [p, q] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(a)), crypto.subtle.digest("SHA-256", enc.encode(b))]);
  const x = new Uint8Array(p), y = new Uint8Array(q);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
// IP disamarkan di log: dua bagian depan IPv4 / empat hextet pertama IPv6.
function ipTampil(ip) {
  if (ip.includes(".")) return ip.split(".").slice(0, 2).join(".") + ".x.x";
  if (ip.includes(":")) return ip.split(":").slice(0, 3).join(":") + ":…";
  return "?";
}
const buku = (env) => env.KREDIT.get(env.KREDIT.idFromName("__daftar__"));
const STATUS = ["menunggu", "disetujui", "diblokir"];
const RANK = { menunggu: 0, disetujui: 1, diblokir: 2 };
const SUBREQUEST_MAKS = 150; // batas aman jumlah akun yang dibaca per permintaan

function bebasDaftar(env) {
  return String(env.AKUN_BEBAS || "").toLowerCase().split(",").map((x) => x.trim()).filter(Boolean);
}
const akunBebas = (list, uid, email) => list.includes(String(uid).toLowerCase()) || list.includes(String(email || "").toLowerCase());

// Daftar semua akun dengan status terkini. Akun lama yang belum punya salinan status dilengkapi sekali.
async function semuaAkun(env) {
  const b = buku(env);
  const peta = await b.semua();
  const bebas = bebasDaftar(env);
  const setelan = await ambil(env);
  const kosong = Object.keys(peta).filter((u) => !peta[u].status).slice(0, SUBREQUEST_MAKS);
  if (kosong.length) {
    const isi = {};
    await Promise.all(kosong.map(async (u) => { isi[u] = await dompet(env, u).cekStatus(); }));
    await b.isiStatusBanyak(isi);
    for (const u of kosong) peta[u].status = isi[u];
  }
  return Object.entries(peta).map(([uid, v]) => ({
    uid, email: v.email || uid, pertama: v.pertama || "", terakhir: v.terakhir || "",
    status: (akunBebas(bebas, uid, v.email) || bebasSet(setelan, uid)) ? "disetujui" : (v.status || "menunggu"),
    bebas: akunBebas(bebas, uid, v.email) || bebasSet(setelan, uid),
    bebasEnv: akunBebas(bebas, uid, v.email),
  }));
}

const pakaiAngka = (s, d) => ({ chat: s.chat.batas - s.chat.sisa, gambar: s.gambar.batas - s.gambar.sisa, sapaan: s.sapaan.batas - s.sapaan.sisa, layar: s.layar.batas - s.layar.sisa });

async function daftarPengguna(env, url) {
  const q = (url.searchParams.get("q") || "").trim().toLowerCase();
  const st = url.searchParams.get("status") || "";
  const mulai = Math.max(0, parseInt(url.searchParams.get("offset") || "0", 10) || 0);
  const batas = Math.min(100, Math.max(1, parseInt(url.searchParams.get("limit") || "40", 10) || 40));
  const semua = await semuaAkun(env);
  const hitung = { semua: semua.length, menunggu: 0, disetujui: 0, diblokir: 0 };
  for (const a of semua) hitung[a.status]++;
  let t = semua.filter((a) => (!q || String(a.email).toLowerCase().includes(q)) && (!STATUS.includes(st) || a.status === st));
  t.sort((x, y) => RANK[x.status] - RANK[y.status] || String(y.terakhir).localeCompare(String(x.terakhir)));
  const halaman = t.slice(mulai, mulai + batas);
  const set = await ambil(env);
  const users = await Promise.all(halaman.map(async (a) => {
    const dasar = dasarAkun(set, a.uid);
    const s = await dompet(env, a.uid).sisa(dasar.batas);
    return { uid: a.uid, status: a.status, email: a.email, tingkat: a.bebas ? "bebas" : dasar.tingkat, ...pakaiAngka(s), terakhir: String(a.terakhir).slice(0, 10), pertama: String(a.pertama).slice(0, 10) };
  }));
  const berikut = mulai + batas < t.length ? mulai + batas : null;
  return { users, total: t.length, hitung, offset: mulai, next: berikut };
}

async function detailPengguna(env, uid) {
  const semua = await semuaAkun(env);
  const a = semua.find((x) => x.uid === uid);
  if (!a) return null;
  const d = dompet(env, uid);
  const set = await ambil(env);
  const dasar = dasarAkun(set, uid);
  const [s, r, alasan] = await Promise.all([d.sisa(dasar.batas), d.riwayat(), d.alasan()]);
  const khusus = {};
  for (const j of Object.keys(BATAS)) if (s[j].batas !== dasar.batas[j]) khusus[j] = s[j].batas;
  const batas = {};
  for (const j of Object.keys(BATAS)) batas[j] = s[j].batas;
  const riwayat = Object.entries(r).sort((x, y) => y[0].localeCompare(x[0])).map(([hari, v]) => ({ hari, ...v }));
  return { uid, email: a.email, status: a.status, bebas: a.bebas, bebasEnv: a.bebasEnv, tingkat: a.bebas ? "bebas" : dasar.tingkat, alasan: a.status === "diblokir" ? alasan : "", pertama: a.pertama, terakhir: a.terakhir, hariIni: pakaiAngka(s), batas, bawaan: dasar.batas, khusus, riwayat };
}

// Pemakaian semua pengguna per hari (dijumlahkan dari riwayat tiap akun).
async function statistik(env, hari) {
  const semuaTanpaBatas = await semuaAkun(env);
  const setS = await ambil(env);
  const semua = [...semuaTanpaBatas].sort((x, y) => String(y.terakhir).localeCompare(String(x.terakhir))).slice(0, SUBREQUEST_MAKS);
  const jumlah = {};
  const orang = [];
  await Promise.all(semua.map(async (a) => {
    const r = await dompet(env, a.uid).riwayat();
    let tot = 0;
    const batasHari = new Date(Date.now() + 8 * 3600000 - (hari - 1) * 86400000).toISOString().slice(0, 10);
    for (const [h, v] of Object.entries(r)) {
      if (h >= batasHari) tot += v.chat + v.gambar + v.layar + v.sapaan;
      const j = (jumlah[h] ||= { hari: h, chat: 0, gambar: 0, layar: 0, sapaan: 0, aktif: 0 });
      j.chat += v.chat; j.gambar += v.gambar; j.layar += v.layar; j.sapaan += v.sapaan;
      if (v.chat + v.gambar + v.layar + v.sapaan > 0) j.aktif++;
    }
    orang.push({ email: a.email, total: tot });
  }));
  const harian = Object.values(jumlah).sort((x, y) => y.hari.localeCompare(x.hari)).slice(0, hari).reverse();
  const total = harian.reduce((n, h) => ({ chat: n.chat + h.chat, gambar: n.gambar + h.gambar, layar: n.layar + h.layar, sapaan: n.sapaan + h.sapaan }), { chat: 0, gambar: 0, layar: 0, sapaan: 0 });
  const teratas = orang.filter((o) => o.total > 0).sort((x, y) => y.total - x.total).slice(0, 5);
  const baru = {};
  for (const a of semuaTanpaBatas) { const d = String(a.pertama).slice(0, 10); if (d) baru[d] = (baru[d] || 0) + 1; }
  const pendaftar = harian.map((x) => ({ hari: x.hari, baru: baru[x.hari] || 0 }));
  const pangkat = { emas: 0, perak: 0, perunggu: 0, bebas: 0, biasa: 0 };
  for (const a of semuaTanpaBatas) { const t = a.bebas ? "bebas" : (setS.vip[a.uid] ? setS.vip[a.uid].tingkat : "biasa"); pangkat[t] = (pangkat[t] || 0) + 1; }
  return { harian, total, akunDibaca: semua.length, teratas, pendaftar, pangkat, jumlahAkun: semuaTanpaBatas.length };
}

export async function catatPengguna(request, env) {
  const token = tokenDari(request);
  if (!token) return;
  const uid = await akun(token);
  if (!uid) return;
  await buku(env).catat(uid, emailDari(uid));
}

async function bacaJson(request) {
  try { return await request.json(); } catch (e) { return null; }
}
const tidakSah = () => json({ error: "Data tidak sah" }, 400);

export async function adminHandler(request, env) {
  const url = new URL(request.url);
  const p = url.pathname;
  // Pengumuman untuk semua pengguna aplikasi (tanpa kunci; isinya memang publik).
  if (p === "/api/pengumuman") {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    const bkU = buku(env);
    let [a, ver] = await Promise.all([bkU.pengumuman(), bkU.versi()]);
    const rilis = await versiRilis();   // rilis otomatis dari GitHub dipakai kalau lebih baru dari yang diatur admin
    if (rilis && (!ver || rilis.kode > ver.kode)) ver = rilis;
    return new Response(JSON.stringify({ pengumuman: a ? { id: a.id, judul: a.judul, teks: a.teks } : null, versi: ver ? { kode: ver.kode, nama: ver.nama, url: ver.url, catatan: ver.catatan, wajib: !!ver.wajib } : null }), { headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "public, max-age=60" } });
  }
  if (p === "/admin") return new Response(HALAMAN, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Frame-Options": "DENY", "X-Robots-Tag": "noindex" } });
  if (!p.startsWith("/api/admin/")) return null;
  const k = request.headers.get("X-Admin-Key") || "";
  const ip = request.headers.get("CF-Connecting-IP") || "?";
  const tampil = ipTampil(ip);
  const bkAman = buku(env);
  const kunciIp = await bkAman.adminCek(ip);
  if (kunciIp.terkunci) return json({ error: "Terlalu banyak percobaan. Coba lagi " + Math.ceil(kunciIp.detik / 60) + " menit lagi." }, 429);
  // Dua jenis kunci: kunci utama (rahasia di Cloudflare) atau token perangkat "adm_..." yang bisa dicabut.
  let idPerangkat = null;
  const utama = !k.startsWith("adm_") && !!env.ADMIN_KEY && (await samaKunci(k, env.ADMIN_KEY));
  if (!utama && k.startsWith("adm_") && k.length <= 80) idPerangkat = await bkAman.perangkatCari(await sha(k));
  const sah = utama || !!idPerangkat;
  await bkAman.adminHasil(ip, tampil, sah);
  if (!sah) return json({ error: "Kunci salah" }, 403);
  const post = request.method === "POST";

  // Perangkat admin: HP menukar kunci utama dengan token sendiri; token bisa dicabut satu per satu atau semuanya.
  if (p === "/api/admin/masuk" && post) {
    if (!utama) return json({ error: "Hanya dengan kunci utama" }, 403);
    const b = await bacaJson(request);
    const token = "adm_" + [...crypto.getRandomValues(new Uint8Array(24))].map((x) => x.toString(16).padStart(2, "0")).join("");
    const id = await bkAman.perangkatBuat(await sha(token), b && b.nama, tampil);
    if (!id) return json({ error: "Terlalu banyak perangkat (maks. 10). Cabut yang lama dulu." }, 409);
    return json({ ok: true, token, id });
  }
  if (p === "/api/admin/perangkat" && !post) return json({ perangkat: (await bkAman.perangkatDaftar()).map((x) => ({ ...x, ini: x.id === idPerangkat })), utama });
  if (p === "/api/admin/perangkat/cabut" && post) {
    const b = await bacaJson(request);
    if (!b || !(b.semua === true || typeof b.id === "string")) return tidakSah();
    const n = await bkAman.perangkatCabut(b.semua === true ? "*" : b.id);
    return json({ ok: true, dicabut: n });
  }

  // Mode siaga dan pantauan kuota Gemini.
  if (p === "/api/admin/siaga" && !post) return json(await bkAman.siaga());
  if (p === "/api/admin/siaga" && post) {
    const b = await bacaJson(request);
    if (!b || typeof b.aktif !== "boolean") return tidakSah();
    await bkAman.siagaAtur(b.aktif, b.menit);
    lupakanSiaga();
    return json({ ok: true, ...(await bkAman.siaga()) });
  }

  // Kode jebakan: tidak memberi apa pun, pemakainya langsung diblokir. Taruh di tempat yang seharusnya tidak dijangkau pengguna biasa.
  if (p === "/api/admin/jebakan" && post) {
    const b = await bacaJson(request);
    const catatan = b && typeof b.catatan === "string" ? b.catatan.trim().slice(0, 80) : "";
    for (let i = 0; i < 5; i++) {
      const kode = kodeBaru();
      if (await bkAman.kodeBuat(kode, { tingkat: null, setuju: false, maks: 1000, berakhir: "", catatan, jebakan: true })) return json({ ok: true, kode: tampilKode(kode) });
    }
    return json({ error: "Gagal membuat kode, coba lagi" }, 500);
  }

  if (p.startsWith("/api/admin/game")) return galeriAdmin(request, env, p, json);

  if (p === "/api/admin/users") return json(await daftarPengguna(env, url));

  if (p === "/api/admin/user") {
    const d = await detailPengguna(env, url.searchParams.get("uid") || "");
    return d ? json(d) : json({ error: "Akun tidak ditemukan" }, 404);
  }

  if (p === "/api/admin/status" && post) {
    const b = await bacaJson(request);
    if (!b || typeof b.uid !== "string" || !STATUS.includes(b.status)) return tidakSah();
    const bk = buku(env);
    const peta = await bk.semua();
    if (!peta[b.uid]) return json({ error: "Akun tidak ditemukan" }, 404);
    const dari = await dompet(env, b.uid).cekStatus();
    await dompet(env, b.uid).aturStatus(b.status);
    await bk.isiStatus(b.uid, b.status);
    if (dari !== b.status) await bk.tambahLog({ jenis: "status", uid: b.uid, email: peta[b.uid].email, dari, ke: b.status, oleh: "admin" });
    return json({ ok: true });
  }

  if (p === "/api/admin/kuota" && post) {
    const b = await bacaJson(request);
    if (!b || typeof b.uid !== "string") return tidakSah();
    const bk = buku(env);
    const peta = await bk.semua();
    if (!peta[b.uid]) return json({ error: "Akun tidak ditemukan" }, 404);
    const k = {};
    for (const j of Object.keys(BATAS)) {
      if (!(j in b)) continue;
      if (b[j] !== null && !(Number.isInteger(b[j]) && b[j] >= 0 && b[j] <= 100000)) return tidakSah();
      k[j] = b[j];
    }
    if (!Object.keys(k).length) return tidakSah();
    const baru = await dompet(env, b.uid).aturKuota(k);
    await bk.tambahLog({ jenis: "kuota", uid: b.uid, email: peta[b.uid].email, ke: JSON.stringify(k), oleh: "admin" });
    return json({ ok: true, batas: baru });
  }

  if (p === "/api/admin/stats") {
    const h = Math.min(30, Math.max(1, parseInt(url.searchParams.get("hari") || "14", 10) || 14));
    return json(await statistik(env, h));
  }

  if (p === "/api/admin/log") {
    const sejak = url.searchParams.get("sejak") || "";
    const maks = Math.min(200, Math.max(1, parseInt(url.searchParams.get("limit") || "50", 10) || 50));
    const [g0, aman, peta] = await Promise.all([buku(env).log(sejak), buku(env).logAman(sejak), buku(env).semua()]);
    const g = g0.concat(aman).sort((x, y) => (x.t < y.t ? -1 : x.t > y.t ? 1 : 0));
    const log = g.slice(-maks).reverse().map((e) => ({ ...e, email: e.email || (peta[e.uid] && peta[e.uid].email) || e.uid }));
    return json({ log });
  }

  if (p === "/api/admin/pengaturan") {
    const bk = buku(env);
    const simpan = await bk.pengaturan();
    if (!post) return json({ pengaturan: { ...gabung(simpan), vip: undefined }, bawaan: { ...BAWAAN, vip: undefined }, modelSah: MODEL_SAH, tingkatDaftar: TINGKAT });
    const b = await bacaJson(request);
    const h = terapkan(simpan, b);
    if (h.galat) return json({ error: h.galat }, 400);
    await bk.simpanPengaturan(h.simpan);
    segarkan();
    await bk.tambahLog({ jenis: "pengaturan", ke: Object.keys(b).join(", "), oleh: "admin" });
    return json({ ok: true, pengaturan: { ...gabung(h.simpan), vip: undefined } });
  }

  if (p === "/api/admin/vip") {
    const bk = buku(env);
    const simpan = (await bk.pengaturan()) || {};
    if (!post) {
      const peta = await bk.semua();
      const daftar = Object.entries(gabung(simpan).vip).map(([uid, v]) => ({ uid, email: (peta[uid] && peta[uid].email) || v.email || uid, tingkat: v.tingkat, sejak: v.sejak || "" }));
      daftar.sort((x, y) => TINGKAT.indexOf(y.tingkat) - TINGKAT.indexOf(x.tingkat) || x.email.localeCompare(y.email));
      return json({ vip: daftar, tingkat: TINGKAT, jatah: gabung(simpan).tingkat });
    }
    const b = await bacaJson(request);
    if (!b || typeof b.uid !== "string" || !(b.tingkat === null || b.tingkat === "bebas" || TINGKAT.includes(b.tingkat))) return tidakSah();
    const peta = await bk.semua();
    if (!peta[b.uid]) return json({ error: "Akun tidak ditemukan" }, 404);
    simpan.vip = simpan.vip || {};
    const dari = simpan.vip[b.uid] ? simpan.vip[b.uid].tingkat : null;
    if (b.tingkat === null) delete simpan.vip[b.uid];
    else simpan.vip[b.uid] = { tingkat: b.tingkat, email: peta[b.uid].email, sejak: (simpan.vip[b.uid] && simpan.vip[b.uid].sejak) || new Date().toISOString() };
    await bk.simpanPengaturan(simpan);
    segarkan();
    if (dari !== b.tingkat) await bk.tambahLog({ jenis: "vip", uid: b.uid, email: peta[b.uid].email, dari: dari || "-", ke: b.tingkat || "-", oleh: "admin" });
    return json({ ok: true, tingkat: b.tingkat });
  }

  // Kode undangan: daftar, buat, matikan/aktifkan.
  if (p === "/api/admin/undangan" && !post) {
    const u = await buku(env).kodeDaftar();
    const kini = Date.now();
    const daftar = Object.entries(u).map(([kode, v]) => ({
      kode: tampilKode(kode), tingkat: v.tingkat, setuju: v.setuju, maks: v.maks, dipakai: v.dipakai.length,
      pengguna: v.dipakai.map((x) => x.email || x.uid), dibuat: v.dibuat, berakhir: v.berakhir || "", catatan: v.catatan || "",
      jebakan: v.jebakan === true, status: !v.aktif ? "mati" : (v.berakhir && Date.parse(v.berakhir) < kini) ? "kedaluwarsa" : v.dipakai.length >= v.maks ? "habis" : "aktif",
    }));
    daftar.sort((x, y) => String(y.dibuat).localeCompare(String(x.dibuat)));
    return json({ undangan: daftar, tingkat: TINGKAT });
  }
  if (p === "/api/admin/undangan" && post) {
    const h = periksaBuat(await bacaJson(request));
    if (h.galat) return json({ error: h.galat }, 400);
    const { tingkat, setuju, maks, hari, catatan } = h.data;
    const berakhir = hari ? new Date(Date.now() + hari * 86400000).toISOString() : "";
    for (let i = 0; i < 5; i++) {
      const kode = kodeBaru();
      if (await buku(env).kodeBuat(kode, { tingkat, setuju, maks, berakhir, catatan })) return json({ ok: true, kode: tampilKode(kode), berakhir });
    }
    return json({ error: "Gagal membuat kode, coba lagi" }, 500);
  }
  if (p === "/api/admin/undangan/aktif" && post) {
    const b = await bacaJson(request);
    const kode = b && bakukanKode(b.kode);
    if (!kode || typeof b.aktif !== "boolean") return tidakSah();
    return (await buku(env).kodeAktif(kode, b.aktif)) ? json({ ok: true }) : json({ error: "Kode tidak ditemukan" }, 404);
  }

  // Ekspor semua pengguna ke CSV (butuh header X-Admin-Key, jadi diunduh lewat aplikasi/halaman admin).
  if (p === "/api/admin/export.csv" && !post) {
    const [semua, set] = await Promise.all([semuaAkun(env), ambil(env)]);
    semua.sort((x, y) => String(x.email).localeCompare(String(y.email)));
    const baris = [["email", "uid", "status", "pangkat_vip", "akun_bebas", "pertama_masuk", "terakhir_aktif"]];
    for (const a of semua) baris.push([a.email, a.uid, a.status, a.bebas ? "bebas" : (set.vip[a.uid] ? set.vip[a.uid].tingkat : ""), a.bebas ? "ya" : "tidak", String(a.pertama).slice(0, 10), String(a.terakhir).slice(0, 10)]);
    await buku(env).tambahAman({ jenis: "ekspor", ke: semua.length + " akun", oleh: "admin" });
    const nama = "pengguna-niko-" + new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10) + ".csv";
    return new Response(buatCsv(baris), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="' + nama + '"', "Cache-Control": "no-store" } });
  }

  if (p === "/api/admin/versi") {
    const bk = buku(env);
    if (!post) return json({ versi: await bk.versi() });
    const b = await bacaJson(request);
    if (!b || typeof b !== "object") return tidakSah();
    if (b.hapus === true) { await bk.aturVersi(null); await bk.tambahLog({ jenis: "versi", ke: "dihapus", oleh: "admin" }); return json({ ok: true, versi: null }); }
    const url2 = String(b.url || "").trim();
    if (!Number.isInteger(b.kode) || b.kode < 1 || b.kode > 100000) return json({ error: "Kode versi harus angka bulat (mis. 3)" }, 400);
    if (!/^https:\/\/[^\s]{4,300}$/.test(url2)) return json({ error: "Tautan unduhan harus diawali https://" }, 400);
    const v = { kode: b.kode, nama: String(b.nama || "").trim().slice(0, 20), url: url2, catatan: String(b.catatan || "").trim().slice(0, 300), wajib: b.wajib === true, dibuat: new Date().toISOString() };
    await bk.aturVersi(v);
    await bk.tambahLog({ jenis: "versi", ke: "v" + (v.nama || v.kode), oleh: "admin" });
    return json({ ok: true, versi: v });
  }

  if (p === "/api/admin/pengumuman") {
    const bk = buku(env);
    if (!post) return json({ pengumuman: await bk.pengumuman() });
    const b = await bacaJson(request);
    if (!b || typeof b !== "object") return tidakSah();
    const teks = String(b.teks || "").trim();
    if (!teks) { await bk.aturPengumuman(null); await bk.tambahLog({ jenis: "pengumuman", ke: "dihapus", oleh: "admin" }); return json({ ok: true, pengumuman: null }); }
    if (teks.length > 500) return json({ error: "Pesan terlalu panjang (maks 500 huruf)" }, 400);
    const hari = b.hari == null ? 0 : b.hari;
    if (!Number.isInteger(hari) || hari < 0 || hari > 365) return tidakSah();
    const a = { id: Date.now().toString(36), judul: String(b.judul || "").trim().slice(0, 80), teks, dibuat: new Date().toISOString(), berakhir: hari ? new Date(Date.now() + hari * 86400000).toISOString() : "" };
    await bk.aturPengumuman(a);
    await bk.tambahLog({ jenis: "pengumuman", ke: teks.slice(0, 60), oleh: "admin" });
    return json({ ok: true, pengumuman: a });
  }
  return null;
}
const HALAMAN = `<!doctype html>
<html lang="id"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>Admin Niko</title>
<style>
:root{--bg:#f6f7f9;--k:#fff;--t:#1b1f24;--r:#5c6670;--g:#d9dee3;--a:#2f5bd8;--s:#b42318;--b:#fff}
@media(prefers-color-scheme:dark){:root{--bg:#12151a;--k:#1b2027;--t:#e8ecf0;--r:#98a3ae;--g:#2c343d;--a:#7f9cf5;--s:#f97066;--b:#10131a}}
*{box-sizing:border-box}
body{margin:0;padding:16px;background:var(--bg);color:var(--t);font:16px/1.5 system-ui,sans-serif}
main{max-width:760px;margin:0 auto}
h1{font-size:1.4rem}
.k{background:var(--k);border:1px solid var(--g);border-radius:10px;padding:14px;margin-bottom:14px}
label{display:block;font-size:.9rem;color:var(--r);margin-bottom:6px}
input{width:100%;padding:10px 12px;font:inherit;color:var(--t);background:var(--bg);border:1px solid var(--g);border-radius:8px}
button{margin-top:10px;padding:10px 16px;font:inherit;font-weight:600;color:var(--b);background:var(--a);border:0;border-radius:8px}
#galat{color:var(--s);min-height:1.4em}
.r{display:flex;gap:20px}.r b{font-size:1.3rem;display:block}.r span{color:var(--r);font-size:.85rem}
.w{overflow-x:auto}table{width:100%;border-collapse:collapse;min-width:420px}
th,td{text-align:left;padding:8px;border-bottom:1px solid var(--g)}
.n{text-align:right}[hidden]{display:none!important}
</style></head>
<body><main><h1>Admin Niko</h1>
<section class="k" id="masuk">
<label for="kunci">Kunci admin</label>
<input id="kunci" type="password" autocomplete="off">
<button id="tombol" type="button">Buka data pengguna</button>
<p id="galat" role="alert"></p></section>
<section id="isi" hidden>
<div class="k r"><div><b id="jp">0</b><span>pengguna</span></div><div><b id="jc">0</b><span>chat</span></div><div><b id="jg">0</b><span>gambar</span></div></div>
<div class="k"><label for="cari">Cari email</label><input id="cari" type="search">
<div class="w"><table><thead><tr><th>Email</th><th class="n">Chat hari ini</th><th class="n">Gambar hari ini</th><th class="n">Sapaan hari ini</th><th class="n">Scan layar hari ini</th><th>Terakhir</th><th>Status</th></tr></thead><tbody id="baris"></tbody></table></div></div>
<button id="keluar" type="button">Kunci kembali</button></section></main>
<script>
const $=i=>document.getElementById(i);let semua=[];let kunciAktif="";
async function muat(){
$("galat").textContent="";const k=$("kunci").value;
if(!k){$("galat").textContent="Isi kunci admin dulu.";return}
try{const r=await fetch("/api/admin/users",{headers:{"X-Admin-Key":k},cache:"no-store"});
if(r.status===403)throw new Error("Kunci salah.");
if(!r.ok)throw new Error("Server error ("+r.status+").");
semua=(await r.json()).users||[];kunciAktif=k;$("kunci").value="";
$("masuk").hidden=true;$("isi").hidden=false;gambar()}
catch(e){$("galat").textContent=e.message}}
function sel(t,c){const d=document.createElement("td");if(c)d.className=c;d.textContent=t;return d}
function aksi(u){const d=document.createElement("td");const l=document.createElement("div");l.textContent=u.status;d.append(l);
for(const x of [["disetujui","Setujui"],["diblokir","Blokir"]]){if(u.status===x[0])continue;const t=document.createElement("button");t.type="button";t.textContent=x[1];t.style.cssText="margin:2px 6px 2px 0;padding:4px 10px;font-size:.8rem";t.onclick=()=>ubah(u.uid,x[0]);d.append(t)}return d}
async function ubah(uid,st){try{const r=await fetch("/api/admin/status",{method:"POST",headers:{"X-Admin-Key":kunciAktif,"Content-Type":"application/json"},body:JSON.stringify({uid:uid,status:st})});if(!r.ok)throw new Error("gagal");const u=semua.find(x=>x.uid===uid);if(u)u.status=st;gambar()}catch(e){alert("Gagal mengubah status.")}}
function gambar(){const q=$("cari").value.trim().toLowerCase();
const t=semua.filter(u=>String(u.email||"").toLowerCase().includes(q));
const b=$("baris");b.replaceChildren();
for(const u of t){const tr=document.createElement("tr");
tr.append(sel(u.email||"-"),sel(String(u.chat??0),"n"),sel(String(u.gambar??0),"n"),sel(String(u.sapaan??0),"n"),sel(String(u.layar??0),"n"),sel(u.terakhir||"-"),aksi(u));b.append(tr)}
$("jp").textContent=semua.length;
$("jc").textContent=semua.reduce((n,u)=>n+(Number(u.chat)||0),0);
$("jg").textContent=semua.reduce((n,u)=>n+(Number(u.gambar)||0),0)}
$("tombol").onclick=muat;$("kunci").onkeydown=e=>{if(e.key==="Enter")muat()};
$("cari").oninput=gambar;
$("keluar").onclick=()=>{semua=[];$("isi").hidden=true;$("masuk").hidden=false};
</script></body></html>`;
