import { DurableObject } from "cloudflare:workers";
import { akun, tokenDari } from "./auth.js";
import { reply, galat } from "./balas.js";
import { belumMasuk } from "./potong.js";

// Galeri game komunitas. Game dikirim pengguna sebagai satu file HTML,
// baru tampil di galeri setelah admin menyetujuinya.
const MAKS_HTML = 10000000;   // 10 MB
const MAKS_BARIS = 1900000;   // di atas ini dipecah, karena satu baris penyimpanan Cloudflare maksimal 2 MB
const POTONG = 400000;        // karakter per potongan (paling banyak 1,6 MB dalam UTF-8)
const MAKS_MENUNGGU = 3;        // antrean per akun
const MAKS_PER_HARI = 5;        // kiriman per akun per 24 jam
const MAKS_TOTAL = 30;          // game per akun
const LAPOR_SEMBUNYI = 3;       // jumlah laporan yang menyembunyikan game sampai ditinjau lagi
const HALAMAN = 20;
const MAKS_KOMENTAR = 140;      // panjang komentar
const MAKS_KOMENTAR_HARI = 30;  // komentar per orang per hari
const MAKS_KOMENTAR_TAMPIL = 40;
const JEDA_KOMENTAR = 5000;     // jeda antar komentar (ms)
const MAKS_SKOR = 1000000000;   // batas wajar skor
const TOP_SKOR = 10;            // jumlah baris papan skor
export const GENRE = ["Petualangan", "Aksi", "Teka-teki", "Balapan", "Simulasi", "Edukasi", "Horor ringan", "Platformer", "Tembak-menembak", "Strategi", "Bertahan hidup", "Tower defense", "RPG", "Olahraga", "Musik / ritme", "Kartu / papan", "Mengingat (memory)", "Kuis", "Klik santai (idle)", "Arcade tanpa akhir", "Lainnya"];

const MAKS_LOGO = 60000;        // logo dikirim sebagai data URL gambar kecil
const MAKS_LINK = 400;
const logoSah = (t) => t.length <= MAKS_LOGO && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/]+=*$/.test(t);
const linkSah = (t) => { if (t.length > MAKS_LINK || /[\s"'<>\\]/.test(t)) return false; try { const u = new URL(t); return u.protocol === "https:" && !u.username && !u.password; } catch (e) { return false; } };

const bersih = (t, maks) => String(t == null ? "" : t).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, maks);
const idBaru = () => [...crypto.getRandomValues(new Uint8Array(8))].map((x) => x.toString(16).padStart(2, "0")).join("");

export class Galeri extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS game (id TEXT PRIMARY KEY, uid TEXT NOT NULL, penulis TEXT, judul TEXT, deskripsi TEXT, genre TEXT, html TEXT, status TEXT, dibuat INTEGER, suka INTEGER DEFAULT 0, lapor INTEGER DEFAULT 0, main INTEGER DEFAULT 0)");
    // Kolom tambahan: logo dan link unduh. Tabel lama ditambah sekali saja.
    const kolom = new Set(this.sql.exec("PRAGMA table_info(game)").toArray().map((x) => x.name));
    for (const k of ["logo", "link"]) if (!kolom.has(k)) this.sql.exec("ALTER TABLE game ADD COLUMN " + k + " TEXT");
    // Game besar: kolom html dikosongkan, isinya disimpan berpotongan di tabel 'potong', panjangnya di kolom 'ukuran'.
    if (!kolom.has("ukuran")) this.sql.exec("ALTER TABLE game ADD COLUMN ukuran INTEGER");
    this.sql.exec("CREATE TABLE IF NOT EXISTS potong (id TEXT NOT NULL, urut INTEGER NOT NULL, isi TEXT NOT NULL, PRIMARY KEY (id, urut))");
    this.sql.exec("CREATE TABLE IF NOT EXISTS aksi (id TEXT, uid TEXT, jenis TEXT, PRIMARY KEY (id, uid, jenis))");
    this.sql.exec("CREATE INDEX IF NOT EXISTS game_status ON game (status, dibuat)");
    // Skor tertinggi tiap pemain di tiap game (satu baris per pemain per game).
    this.sql.exec("CREATE TABLE IF NOT EXISTS skor (id TEXT NOT NULL, uid TEXT NOT NULL, nama TEXT, skor INTEGER NOT NULL, waktu INTEGER, PRIMARY KEY (id, uid))");
    this.sql.exec("CREATE INDEX IF NOT EXISTS skor_papan ON skor (id, skor DESC)");
    // Komentar singkat. Pelapor dicatat di tabel aksi (jenis 'lapor-k') supaya satu orang hanya satu laporan.
    this.sql.exec("CREATE TABLE IF NOT EXISTS komentar (id TEXT PRIMARY KEY, gid TEXT NOT NULL, uid TEXT NOT NULL, nama TEXT, teks TEXT NOT NULL, waktu INTEGER, lapor INTEGER DEFAULT 0)");
    this.sql.exec("CREATE INDEX IF NOT EXISTS komentar_game ON komentar (gid, waktu DESC)");
  }

  // ----- komentar -----
  komentar(uid, gid) {
    const g = this.sql.exec("SELECT id, uid, status FROM game WHERE id=?", String(gid)).toArray()[0];
    if (!g || (g.status !== "disetujui" && g.uid !== uid)) return null;
    const k = this.sql.exec("SELECT id, nama, teks, waktu, (uid=?) saya FROM komentar WHERE gid=? AND (lapor<? OR uid=?) ORDER BY waktu DESC LIMIT ?", uid, g.id, LAPOR_SEMBUNYI, uid, MAKS_KOMENTAR_TAMPIL).toArray();
    return { komentar: k.map((x) => ({ ...x, saya: !!x.saya })), pemilik: g.uid === uid };
  }

  kirimKomentar(uid, d) {
    const g = this.sql.exec("SELECT id, status, uid FROM game WHERE id=?", String(d.id)).toArray()[0];
    if (!g || (g.status !== "disetujui" && g.uid !== uid)) return { error: "Game tidak ditemukan." };
    const teks = bersih(d.teks, MAKS_KOMENTAR);
    if (!teks) return { error: "Komentar kosong." };
    const nama = bersih(d.nama, 30) || "Pemain";
    const kini = Date.now();
    const terakhir = this.sql.exec("SELECT MAX(waktu) w FROM komentar WHERE uid=?", uid).toArray()[0].w || 0;
    if (kini - terakhir < JEDA_KOMENTAR) return { error: "Pelan-pelan dulu, tunggu beberapa detik." };
    const hari = this.sql.exec("SELECT COUNT(*) n FROM komentar WHERE uid=? AND waktu>?", uid, kini - 86400000).toArray()[0].n;
    if (hari >= MAKS_KOMENTAR_HARI) return { error: "Batas komentar hari ini sudah tercapai." };
    const id = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
    this.sql.exec("INSERT INTO komentar (id, gid, uid, nama, teks, waktu) VALUES (?,?,?,?,?,?)", id, g.id, uid, nama, teks, kini);
    return { ok: true, id };
  }

  hapusKomentar(uid, id) {
    const k = this.sql.exec("SELECT k.id FROM komentar k JOIN game g ON g.id=k.gid WHERE k.id=? AND (k.uid=? OR g.uid=?)", String(id), uid, uid).toArray()[0];
    if (!k) return { ok: false };
    this.sql.exec("DELETE FROM komentar WHERE id=?", k.id);
    this.sql.exec("DELETE FROM aksi WHERE id=? AND jenis='lapor-k'", k.id);
    return { ok: true };
  }

  laporKomentar(uid, id) {
    const k = this.sql.exec("SELECT id, uid FROM komentar WHERE id=?", String(id)).toArray()[0];
    if (!k) return { error: "Komentar tidak ditemukan." };
    if (k.uid === uid) return { error: "Ini komentar kamu sendiri." };
    const baru = this.sql.exec("INSERT OR IGNORE INTO aksi (id, uid, jenis) VALUES (?,?,'lapor-k') RETURNING id", k.id, uid).toArray().length;
    if (baru) this.sql.exec("UPDATE komentar SET lapor=lapor+1 WHERE id=?", k.id);
    return { ok: true };
  }

  hapusKomentarGame(id) { this.sql.exec("DELETE FROM aksi WHERE jenis='lapor-k' AND id IN (SELECT id FROM komentar WHERE gid=?)", id); this.sql.exec("DELETE FROM komentar WHERE gid=?", id); }

  // Skor dikirim oleh game itu sendiri lewat aplikasi, jadi papan ini untuk seru-seruan, bukan bukti keaslian.
  kirimSkor(uid, d) {
    const g = this.sql.exec("SELECT id, uid, status FROM game WHERE id=?", String(d.id)).toArray()[0];
    if (!g || (g.status !== "disetujui" && g.uid !== uid)) return { error: "Game tidak ditemukan." };
    const n = Math.floor(Number(d.skor));
    if (!Number.isFinite(n) || n < 0 || n > MAKS_SKOR) return { error: "Skor tidak sah." };
    const lama = this.sql.exec("SELECT skor FROM skor WHERE id=? AND uid=?", g.id, uid).toArray()[0];
    this.sql.exec(
      "INSERT INTO skor (id, uid, nama, skor, waktu) VALUES (?,?,?,?,?) ON CONFLICT(id, uid) DO UPDATE SET nama=excluded.nama, waktu=CASE WHEN excluded.skor>skor THEN excluded.waktu ELSE waktu END, skor=MAX(skor, excluded.skor)",
      g.id, uid, bersih(d.nama, 20) || "Pemain", n, Date.now());
    const hasil = this.papan(uid, g.id);
    return { ...hasil, baru: n, rekor: !lama || n > lama.skor };
  }

  papan(uid, id) {
    const g = this.sql.exec("SELECT id, uid, status FROM game WHERE id=?", String(id)).toArray()[0];
    if (!g || (g.status !== "disetujui" && g.uid !== uid)) return null;
    const papan = this.sql.exec("SELECT nama, skor, (uid=?) saya FROM skor WHERE id=? ORDER BY skor DESC, waktu ASC LIMIT ?", uid, g.id, TOP_SKOR)
      .toArray().map((x) => ({ nama: x.nama, skor: x.skor, saya: !!x.saya }));
    const mine = this.sql.exec("SELECT skor FROM skor WHERE id=? AND uid=?", g.id, uid).toArray()[0];
    const peringkat = mine ? this.sql.exec("SELECT COUNT(*)+1 n FROM skor WHERE id=? AND skor>?", g.id, mine.skor).toArray()[0].n : null;
    const jumlah = this.sql.exec("SELECT COUNT(*) n FROM skor WHERE id=?", g.id).toArray()[0].n;
    return { papan, terbaikku: mine ? mine.skor : null, peringkatku: peringkat, jumlah };
  }

  // Isi HTML sebuah game, baik yang tersimpan utuh maupun yang berpotongan.
  isiHtml(g) {
    if (!g.ukuran) return g.html;
    return this.sql.exec("SELECT isi FROM potong WHERE id=? ORDER BY urut", g.id).toArray().map((x) => x.isi).join("");
  }

  // Badan permintaan kirim diurai di sini (bukan di Worker) karena jatah CPU Durable Object jauh lebih longgar.
  kirimTeks(uid, teks) {
    let d = null;
    try { d = JSON.parse(teks); } catch (e) { }
    return d ? this.kirim(uid, d) : { error: "Permintaan tidak sah." };
  }

  kirim(uid, d) {
    const judul = bersih(d.judul, 60);
    const html = typeof d.html === "string" ? d.html.replace(/^\uFEFF/, "") : "";
    if (judul.length < 3) return { error: "Judul minimal 3 huruf." };
    const link = String(d.link == null ? "" : d.link).trim();
    const logo = typeof d.logo === "string" ? d.logo : "";
    if (link && !linkSah(link)) return { error: "Link unduh harus alamat https:// yang lengkap." };
    if (logo && !logoSah(logo)) return { error: "Logo tidak sah atau terlalu besar." };
    // Game dengan link unduh boleh dikirim tanpa kode HTML (mis. game APK).
    const tanpaKode = !!link && !html;
    if (!tanpaKode && html.length < 200) return { error: "Kode game terlalu pendek. Pastikan isinya satu file HTML lengkap." };
    const byte = new TextEncoder().encode(html).length;
    if (byte > MAKS_HTML) return { error: "Kode game terlalu besar (maks. 10 MB)." };
    if (!tanpaKode && !/<(html|body|canvas|script)/i.test(html)) return { error: "Ini bukan file HTML game yang sah." };
    const baris = (q, ...b) => this.sql.exec(q, ...b).toArray();
    const menunggu = baris("SELECT COUNT(*) n FROM game WHERE uid=? AND status IN ('menunggu','dilaporkan')", uid)[0].n;
    if (menunggu >= MAKS_MENUNGGU) return { error: "Kamu masih punya " + menunggu + " game yang menunggu persetujuan. Tunggu dulu ya." };
    const total = baris("SELECT COUNT(*) n FROM game WHERE uid=?", uid)[0].n;
    if (total >= MAKS_TOTAL) return { error: "Batas " + MAKS_TOTAL + " game per akun tercapai. Hapus yang lama dulu." };
    const hariIni = baris("SELECT COUNT(*) n FROM game WHERE uid=? AND dibuat>?", uid, Date.now() - 86400000)[0].n;
    if (hariIni >= MAKS_PER_HARI) return { error: "Batas kiriman harian tercapai. Coba lagi besok." };
    const genre = GENRE.includes(d.genre) ? d.genre : "Lainnya";
    const id = idBaru();
    this.sql.exec("INSERT INTO game (id, uid, penulis, judul, deskripsi, genre, html, status, dibuat, logo, link) VALUES (?,?,?,?,?,?,?,'menunggu',?,?,?)",
      id, uid, bersih(d.penulis, 30) || "Pemain", judul, bersih(d.deskripsi, 300), genre, byte > MAKS_BARIS ? "" : html, Date.now(), logo, link);
    if (byte > MAKS_BARIS) {
      for (let i = 0, n = 0; i < html.length; n++) {
        let akhir = Math.min(html.length, i + POTONG);
        const c = html.charCodeAt(akhir - 1);
        if (akhir < html.length && c >= 0xd800 && c <= 0xdbff) akhir--;   // jangan memotong emoji di tengah
        this.sql.exec("INSERT INTO potong (id, urut, isi) VALUES (?,?,?)", id, n, html.slice(i, akhir));
        i = akhir;
      }
      this.sql.exec("UPDATE game SET ukuran=? WHERE id=?", html.length, id);
    }
    return { ok: true, id, status: "menunggu" };
  }

  daftar(uid, genre, hal, urut) {
    const h = Math.max(0, Math.min(1000, parseInt(hal, 10) || 0));
    const kond = ["status='disetujui'"], b = [];
    if (genre && GENRE.includes(genre)) { kond.push("genre=?"); b.push(genre); }
    const order = urut === "populer" ? "suka DESC, main DESC, dibuat DESC" : "dibuat DESC";
    const baris = this.sql.exec("SELECT id, penulis, judul, deskripsi, genre, dibuat, suka, main, logo, link, COALESCE(ukuran, length(html)) ukuran, (uid=?) milikku, (SELECT COUNT(*) FROM komentar k WHERE k.gid=game.id AND k.lapor<" + LAPOR_SEMBUNYI + ") komentar FROM game WHERE " + kond.join(" AND ") + " ORDER BY " + order + " LIMIT ? OFFSET ?", uid, ...b, HALAMAN + 1, h * HALAMAN).toArray();
    const sukaku = new Set(this.sql.exec("SELECT id FROM aksi WHERE uid=? AND jenis='suka'", uid).toArray().map((x) => x.id));
    return { game: baris.slice(0, HALAMAN).map((g) => ({ ...g, milikku: !!g.milikku, sukaku: sukaku.has(g.id) })), lagi: baris.length > HALAMAN };
  }

  saya(uid) {
    return { game: this.sql.exec("SELECT id, judul, genre, status, dibuat, suka, main, lapor, logo, link, COALESCE(ukuran, length(html)) ukuran, (SELECT COUNT(*) FROM komentar k WHERE k.gid=game.id AND k.lapor<" + LAPOR_SEMBUNYI + ") komentar FROM game WHERE uid=? ORDER BY dibuat DESC", uid).toArray() };
  }

  // Isi game untuk dimainkan. Hanya game yang disetujui, atau milik sendiri.
  ambil(uid, id) {
    const g = this.sql.exec("SELECT id, uid, judul, html, ukuran, status FROM game WHERE id=?", String(id)).toArray()[0];
    if (!g || (g.status !== "disetujui" && g.uid !== uid)) return null;
    if (g.status === "disetujui" && g.uid !== uid) this.sql.exec("UPDATE game SET main=main+1 WHERE id=?", g.id);
    return { id: g.id, judul: g.judul, html: this.isiHtml(g) };
  }

  hapus(uid, id) {
    const n = this.sql.exec("DELETE FROM game WHERE id=? AND uid=? RETURNING id", String(id), uid).toArray().length;
    if (n) { this.sql.exec("DELETE FROM potong WHERE id=?", String(id)); this.sql.exec("DELETE FROM aksi WHERE id=?", String(id)); this.sql.exec("DELETE FROM skor WHERE id=?", String(id)); this.hapusKomentarGame(String(id)); }
    return { ok: n > 0 };
  }

  suka(uid, id) {
    const g = this.sql.exec("SELECT id FROM game WHERE id=? AND status='disetujui'", String(id)).toArray()[0];
    if (!g) return { error: "Game tidak ditemukan." };
    const ada = this.sql.exec("DELETE FROM aksi WHERE id=? AND uid=? AND jenis='suka' RETURNING id", g.id, uid).toArray().length;
    if (ada) this.sql.exec("UPDATE game SET suka=MAX(suka-1,0) WHERE id=?", g.id);
    else { this.sql.exec("INSERT INTO aksi (id, uid, jenis) VALUES (?,?,'suka')", g.id, uid); this.sql.exec("UPDATE game SET suka=suka+1 WHERE id=?", g.id); }
    return { ok: true, sukaku: !ada, suka: this.sql.exec("SELECT suka FROM game WHERE id=?", g.id).toArray()[0].suka };
  }

  lapor(uid, id) {
    const g = this.sql.exec("SELECT id, uid FROM game WHERE id=? AND status='disetujui'", String(id)).toArray()[0];
    if (!g) return { error: "Game tidak ditemukan." };
    if (g.uid === uid) return { error: "Ini game kamu sendiri." };
    const baru = this.sql.exec("INSERT OR IGNORE INTO aksi (id, uid, jenis) VALUES (?,?,'lapor') RETURNING id", g.id, uid).toArray().length;
    if (baru) {
      this.sql.exec("UPDATE game SET lapor=lapor+1 WHERE id=?", g.id);
      this.sql.exec("UPDATE game SET status='dilaporkan' WHERE id=? AND lapor>=?", g.id, LAPOR_SEMBUNYI);
    }
    return { ok: true };
  }

  // ----- admin -----
  admAntrean() {
    return { game: this.sql.exec("SELECT id, penulis, judul, deskripsi, genre, status, dibuat, lapor, logo, link, COALESCE(ukuran, length(html)) ukuran FROM game WHERE status IN ('menunggu','dilaporkan') ORDER BY dibuat ASC LIMIT 100").toArray() };
  }
  admIsi(id) {
    const g = this.sql.exec("SELECT id, penulis, judul, deskripsi, genre, status, lapor, logo, link, html, ukuran FROM game WHERE id=?", String(id)).toArray()[0];
    return g ? { ...g, html: this.isiHtml(g) } : null;
  }
  admPutuskan(id, setuju) {
    if (setuju) this.sql.exec("UPDATE game SET status='disetujui', lapor=0 WHERE id=?", String(id));
    else this.sql.exec("UPDATE game SET status='ditolak' WHERE id=?", String(id));
    if (setuju) this.sql.exec("DELETE FROM aksi WHERE id=? AND jenis='lapor'", String(id));
    return { ok: true };
  }
  admHapus(id) {
    this.sql.exec("DELETE FROM game WHERE id=?", String(id));
    this.sql.exec("DELETE FROM potong WHERE id=?", String(id));
    this.sql.exec("DELETE FROM aksi WHERE id=?", String(id));
    this.sql.exec("DELETE FROM skor WHERE id=?", String(id));
    this.hapusKomentarGame(String(id));
    return { ok: true };
  }
  admRingkas() {
    const r = this.sql.exec("SELECT status, COUNT(*) n FROM game GROUP BY status").toArray();
    const o = { menunggu: 0, dilaporkan: 0, disetujui: 0, ditolak: 0 };
    for (const x of r) o[x.status] = x.n;
    return o;
  }
}

const gal = (env) => env.GALERI.get(env.GALERI.idFromName("utama"));

async function bacaBadan(req, maks) {
  const t = await req.text();
  if (t.length > maks) return null;
  try { return JSON.parse(t); } catch (e) { return null; }
}

// Rute untuk pengguna aplikasi. Hasil null berarti bukan rute galeri.
export async function galeriRute(req, env) {
  const url = new URL(req.url);
  const p = url.pathname;
  if (!p.startsWith("/api/game/")) return null;
  const uid = await akun(tokenDari(req));
  if (!uid) return belumMasuk();
  const g = gal(env);
  const post = req.method === "POST";
  if (p === "/api/game/daftar" && !post) return reply(await g.daftar(uid, url.searchParams.get("genre") || "", url.searchParams.get("hal"), url.searchParams.get("urut") || ""));
  if (p === "/api/game/saya" && !post) return reply(await g.saya(uid));
  if (p === "/api/game/ambil" && !post) {
    const x = await g.ambil(uid, url.searchParams.get("id") || "");
    return x ? reply(x) : galat(404, "Game tidak ditemukan.", "TIDAK_ADA");
  }
  if (p === "/api/game/papan" && !post) {
    const x = await g.papan(uid, url.searchParams.get("id") || "");
    return x ? reply(x) : galat(404, "Game tidak ditemukan.", "TIDAK_ADA");
  }
  if (p === "/api/game/komentar" && !post) {
    const x = await g.komentar(uid, url.searchParams.get("id") || "");
    return x ? reply(x) : galat(404, "Game tidak ditemukan.", "TIDAK_ADA");
  }
  if (!post) return galat(405, "Metode tidak didukung.", "SALAH");
  if (p === "/api/game/kirim") {
    const t = await req.text();
    if (t.length > MAKS_HTML * 2) return galat(400, "Permintaan tidak sah atau terlalu besar.", "SALAH");
    const x = await g.kirimTeks(uid, t);
    return x.error ? galat(400, x.error, "SALAH") : reply(x);
  }
  const b = await bacaBadan(req, 100000);
  if (!b) return galat(400, "Permintaan tidak sah atau terlalu besar.", "SALAH");
  if (p === "/api/game/skor") { const x = await g.kirimSkor(uid, b); return x.error ? galat(400, x.error, "SALAH") : reply(x); }
  if (p === "/api/game/komentar") { const x = await g.kirimKomentar(uid, b); return x.error ? galat(400, x.error, "SALAH") : reply(x); }
  if (p === "/api/game/komentar/hapus") return reply(await g.hapusKomentar(uid, b.id));
  if (p === "/api/game/komentar/lapor") { const x = await g.laporKomentar(uid, b.id); return x.error ? galat(400, x.error, "SALAH") : reply(x); }
  if (p === "/api/game/hapus") return reply(await g.hapus(uid, b.id));
  if (p === "/api/game/suka") { const x = await g.suka(uid, b.id); return x.error ? galat(404, x.error, "TIDAK_ADA") : reply(x); }
  if (p === "/api/game/lapor") { const x = await g.lapor(uid, b.id); return x.error ? galat(400, x.error, "SALAH") : reply(x); }
  return galat(404, "Alamat tidak ada.", "SALAH");
}

// Rute admin (sudah lolos pemeriksaan kunci admin di admin.js).
export async function galeriAdmin(req, env, p, json) {
  const g = gal(env);
  if (p === "/api/admin/game" && req.method !== "POST") return json({ ...(await g.admAntrean()), ringkas: await g.admRingkas() });
  if (p === "/api/admin/game/isi" && req.method !== "POST") {
    const id = new URL(req.url).searchParams.get("id") || "";
    const x = await g.admIsi(id);
    return x ? json(x) : json({ error: "Game tidak ditemukan" }, 404);
  }
  if (req.method !== "POST") return json({ error: "Metode tidak didukung" }, 405);
  let b = null;
  try { b = await req.json(); } catch (e) { }
  if (!b || typeof b.id !== "string") return json({ error: "Data tidak sah" }, 400);
  if (p === "/api/admin/game/putuskan") return json(await g.admPutuskan(b.id, b.setuju === true));
  if (p === "/api/admin/game/hapus") return json(await g.admHapus(b.id));
  return json({ error: "Alamat tidak ada" }, 404);
}
