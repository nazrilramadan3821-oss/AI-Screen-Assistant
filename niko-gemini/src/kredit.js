import { DurableObject } from "cloudflare:workers";

// Jatah harian tiap akun. Ubah angkanya di sini, lalu deploy ulang.
// "layar" (scan layar) dan "sapaan" tidak memotong kredit chat; angkanya hanya pengaman.
export const BATAS = { chat: 20, gambar: 10, layar: 100, sapaan: 100 };

// Tanggal menurut WITA (UTC+8), jadi kredit reset pukul 00.00 WITA.
export const hariWITA = (t = Date.now()) => new Date(t + 8 * 3600000).toISOString().slice(0, 10);

// Satu objek untuk satu akun. Hitungannya tidak bisa diubah dari HP.
export class Kredit extends DurableObject {
  // Jatah akun ini: nilai bawaan BATAS, kecuali admin menetapkan angka khusus.
  async batas(dasar) {
    return { ...BATAS, ...(dasar || {}), ...((await this.ctx.storage.get("kuota")) || {}) };
  }
  async data() {
    const hari = hariWITA();
    const d = await this.ctx.storage.get("data");
    if (d && d.hari !== hari) await this.arsip(d); // simpan hari lama ke riwayat (sekali per hari)
    return d && d.hari === hari ? d : { hari, chat: 0, gambar: 0, layar: 0, sapaan: 0 };
  }
  async arsip(d) {
    const r = (await this.ctx.storage.get("riwayat")) || {};
    if (r[d.hari]) return;
    r[d.hari] = { chat: d.chat || 0, gambar: d.gambar || 0, layar: d.layar || 0, sapaan: d.sapaan || 0 };
    const kunci = Object.keys(r).sort();
    while (kunci.length > 30) delete r[kunci.shift()];
    await this.ctx.storage.put("riwayat", r);
  }
  async riwayat() {
    const d = await this.data();
    const r = { ...((await this.ctx.storage.get("riwayat")) || {}) };
    r[d.hari] = { chat: d.chat, gambar: d.gambar, layar: d.layar, sapaan: d.sapaan };
    return r;
  }
  async aturKuota(k) {
    const sekarang = (await this.ctx.storage.get("kuota")) || {};
    for (const j of Object.keys(BATAS)) {
      if (!(j in k)) continue;
      if (k[j] === null) delete sekarang[j];
      else if (Number.isInteger(k[j]) && k[j] >= 0 && k[j] <= 100000) sekarang[j] = k[j];
    }
    if (Object.keys(sekarang).length) await this.ctx.storage.put("kuota", sekarang);
    else await this.ctx.storage.delete("kuota");
    return this.batas();
  }
  async pakai(jenis, dasar) {
    const d = await this.data();
    const b = await this.batas(dasar);
    if (d[jenis] >= b[jenis]) return { ok: false, hari: d.hari };
    d[jenis]++;
    await this.ctx.storage.put("data", d);
    return { ok: true, hari: d.hari };
  }
  async kembalikan(jenis, hari) {
    const d = await this.data();
    if (d.hari !== hari || d[jenis] <= 0) return;
    d[jenis]--;
    await this.ctx.storage.put("data", d);
  }
  async catat(uid, email) {
    const l = (await this.ctx.storage.get("daftar")) || {};
    const lama = l[uid];
    if (lama && lama.email === email && Date.now() - Date.parse(lama.terakhir) < 600000) return;
    const kini = new Date().toISOString();
    l[uid] = { ...(lama || {}), email, terakhir: kini, pertama: (lama && lama.pertama) || kini };
    await this.ctx.storage.put("daftar", l);
    if (!lama) {
      await this.tambahLog({ jenis: "daftar", uid, email, ke: "menunggu", oleh: "pengguna" });
      await this.kabari("🆕 Pendaftar baru di Niko: " + (email || uid) + "\nStatus: menunggu persetujuan.");
    }
  }
  // Salinan status akun di daftar, supaya hitungan dan filter tidak perlu menanyai tiap akun.
  async isiStatus(uid, status) {
    const l = (await this.ctx.storage.get("daftar")) || {};
    if (!l[uid] || l[uid].status === status) return;
    l[uid].status = status;
    await this.ctx.storage.put("daftar", l);
  }
  async isiStatusBanyak(peta) {
    const l = (await this.ctx.storage.get("daftar")) || {};
    for (const [uid, st] of Object.entries(peta)) if (l[uid]) l[uid].status = st;
    await this.ctx.storage.put("daftar", l);
  }
  // Log aktivitas admin (200 terbaru). Disimpan di objek "__daftar__".
  async tambahLog(e) {
    const g = (await this.ctx.storage.get("log")) || [];
    g.push({ t: new Date().toISOString(), ...e });
    await this.ctx.storage.put("log", g.slice(-200));
  }
  async log(sejak) {
    const g = (await this.ctx.storage.get("log")) || [];
    return sejak ? g.filter((x) => x.t > sejak) : g;
  }
  async pengaturan() {
    return (await this.ctx.storage.get("pengaturan")) || null;
  }
  async simpanPengaturan(p) {
    await this.ctx.storage.put("pengaturan", p);
  }
  async aturPengumuman(p) {
    if (!p) await this.ctx.storage.delete("pengumuman");
    else await this.ctx.storage.put("pengumuman", p);
  }
  async pengumuman() {
    const p = await this.ctx.storage.get("pengumuman");
    if (!p) return null;
    if (p.berakhir && Date.parse(p.berakhir) < Date.now()) return null;
    return p;
  }
  async aturVersi(v) {
    if (!v) await this.ctx.storage.delete("versi");
    else await this.ctx.storage.put("versi", v);
  }
  async versi() {
    return (await this.ctx.storage.get("versi")) || null;
  }
  // ---- Keamanan admin: batas percobaan kunci per IP, perangkat baru, dan log terpisah (agar tidak menimpa log aktivitas)
  async tambahAman(e) {
    const g = (await this.ctx.storage.get("logAman")) || [];
    g.push({ t: new Date().toISOString(), ...e });
    await this.ctx.storage.put("logAman", g.slice(-200));
  }
  async logAman(sejak) {
    const g = (await this.ctx.storage.get("logAman")) || [];
    return sejak ? g.filter((x) => x.t > sejak) : g;
  }
  // Sebelum kunci diperiksa: apakah IP ini sedang dikunci?
  async adminCek(ip) {
    const m = (await this.ctx.storage.get("adminGagal")) || {};
    const e = m[ip];
    if (e && e.kunci && e.kunci > Date.now()) return { terkunci: true, detik: Math.ceil((e.kunci - Date.now()) / 1000) };
    return { terkunci: false };
  }
  // Sesudah kunci diperiksa. 5 salah dalam 10 menit = kunci 15 menit.
  async adminHasil(ip, tampil, ok) {
    const kini = Date.now();
    const m = (await this.ctx.storage.get("adminGagal")) || {};
    for (const [k, v] of Object.entries(m)) if ((!v.kunci || v.kunci < kini) && !(v.n || []).some((t) => kini - t < 600000)) delete m[k];
    if (ok) {
      delete m[ip];
      await this.ctx.storage.put("adminGagal", m);
      const dikenal = (await this.ctx.storage.get("adminIp")) || [];
      if (!dikenal.includes(ip)) {
        dikenal.push(ip);
        await this.ctx.storage.put("adminIp", dikenal.slice(-20));
        await this.tambahAman({ jenis: "admin_masuk", ke: tampil });
        if (dikenal.length > 1) await this.kabari("🔑 Login admin dari jaringan baru: " + tampil);
      }
      return;
    }
    const e = m[ip] || { n: [] };
    e.n = (e.n || []).filter((t) => kini - t < 600000);
    e.n.push(kini);
    let kunci = false;
    if (e.n.length >= 5) { e.kunci = kini + 900000; e.n = []; kunci = true; }
    await this.siagaCatat("admin_gagal");
    m[ip] = e;
    await this.ctx.storage.put("adminGagal", m);
    await this.tambahAman({ jenis: kunci ? "admin_kunci" : "admin_gagal", ke: tampil });
    if (kunci) await this.kabari("🚨 Kunci admin ditebak berulang kali dari " + tampil + ". IP dikunci 15 menit.");
  }
  // Batas kecepatan: maksimal `maks` permintaan per jendela `ms` (jendela tetap).
  async laju(maks, ms) {
    const kini = Date.now();
    const d = (await this.ctx.storage.get("laju")) || { mulai: kini, n: 0 };
    if (kini - d.mulai >= ms) { d.mulai = kini; d.n = 0; }
    d.n++;
    await this.ctx.storage.put("laju", d);
    return { ok: d.n <= maks, tunggu: Math.max(1, Math.ceil((d.mulai + ms - kini) / 1000)) };
  }
  // ---- Mode siaga: 30 kejadian mencurigakan dalam 5 menit mengetatkan batas kecepatan selama 30 menit
  async siagaCatat(jenis) {
    const kini = Date.now();
    const s = (await this.ctx.storage.get("siagaPeristiwa")) || [];
    const baru = s.filter((x) => kini - x < 300000);
    baru.push(kini);
    await this.ctx.storage.put("siagaPeristiwa", baru);
    const a = (await this.ctx.storage.get("siaga")) || null;
    if (baru.length >= 30 && !(a && a.sampai > kini)) {
      await this.ctx.storage.put("siaga", { sampai: kini + 1800000, otomatis: true, sebab: jenis });
      await this.tambahAman({ jenis: "siaga_on", ke: "otomatis (" + jenis + ")" });
      await this.kabari("🛡️ Mode siaga menyala otomatis (" + baru.length + " kejadian mencurigakan dalam 5 menit). Batas kecepatan diperketat 30 menit.");
    }
  }
  async siaga() {
    const a = (await this.ctx.storage.get("siaga")) || null;
    const kini = Date.now();
    const s = ((await this.ctx.storage.get("siagaPeristiwa")) || []).filter((x) => kini - x < 300000);
    const h = ((await this.ctx.storage.get("hulu429")) || []).filter((x) => kini - x < 3600000);
    return { aktif: !!(a && a.sampai > kini), sampai: a && a.sampai > kini ? new Date(a.sampai).toISOString() : "", otomatis: !!(a && a.otomatis), kejadian5menit: s.length, gemini429Jam: h.length };
  }
  async siagaAtur(aktif, menit) {
    if (aktif) await this.ctx.storage.put("siaga", { sampai: Date.now() + Math.min(1440, Math.max(5, menit || 30)) * 60000, otomatis: false, sebab: "admin" });
    else { await this.ctx.storage.delete("siaga"); await this.ctx.storage.delete("siagaPeristiwa"); }
    await this.tambahAman({ jenis: aktif ? "siaga_on" : "siaga_off", ke: "oleh admin" });
  }
  // ---- Kuota Gemini: tanda bahaya kalau 429 dari Gemini sering muncul
  async hulu429() {
    const kini = Date.now();
    const h = ((await this.ctx.storage.get("hulu429")) || []).filter((x) => kini - x < 3600000);
    h.push(kini);
    await this.ctx.storage.put("hulu429", h);
    const baru = h.filter((x) => kini - x < 600000).length;
    const terakhir = (await this.ctx.storage.get("huluKabar")) || 0;
    if (baru >= 5 && kini - terakhir > 3600000) {
      await this.ctx.storage.put("huluKabar", kini);
      await this.tambahAman({ jenis: "kuota_gemini", ke: baru + " penolakan kuota dalam 10 menit" });
      await this.kabari("⚠️ Kuota Gemini kemungkinan hampir/sudah habis: " + baru + " penolakan (429) dalam 10 menit. Cek kuota API di Google AI Studio.");
    }
  }
  // ---- Perangkat admin: tiap HP memegang token sendiri yang bisa dicabut; kunci utama tidak perlu disimpan di HP
  async perangkatBuat(hash, nama, ip) {
    const p = (await this.ctx.storage.get("perangkat")) || {};
    if (Object.keys(p).length >= 10) return null;
    const id = crypto.randomUUID().slice(0, 8);
    const kini = new Date().toISOString();
    p[id] = { hash, nama: String(nama || "Perangkat").slice(0, 40), ip, dibuat: kini, terakhir: kini };
    await this.ctx.storage.put("perangkat", p);
    await this.tambahAman({ jenis: "perangkat_baru", ke: p[id].nama + " · " + ip });
    return id;
  }
  async perangkatCari(hash) {
    const p = (await this.ctx.storage.get("perangkat")) || {};
    for (const [id, v] of Object.entries(p)) {
      if (v.hash === hash) {
        if (Date.now() - Date.parse(v.terakhir) > 60000) { v.terakhir = new Date().toISOString(); await this.ctx.storage.put("perangkat", p); }
        return id;
      }
    }
    return null;
  }
  async perangkatDaftar() {
    const p = (await this.ctx.storage.get("perangkat")) || {};
    return Object.entries(p).map(([id, v]) => ({ id, nama: v.nama, ip: v.ip, dibuat: v.dibuat, terakhir: v.terakhir }));
  }
  async perangkatCabut(id) {
    const p = (await this.ctx.storage.get("perangkat")) || {};
    let n = 0;
    if (id === "*") { n = Object.keys(p).length; await this.ctx.storage.delete("perangkat"); }
    else if (p[id]) { n = 1; delete p[id]; await this.ctx.storage.put("perangkat", p); }
    if (n) await this.tambahAman({ jenis: "perangkat_cabut", ke: id === "*" ? "semua (" + n + ")" : id });
    return n;
  }
  // Kabar ke Telegram admin (opsional: aktif kalau TELEGRAM_TOKEN dan TELEGRAM_CHAT diisi).
  async kabari(teks) {
    const { TELEGRAM_TOKEN: t, TELEGRAM_CHAT: c } = this.env;
    if (!t || !c) return;
    try {
      await fetch("https://api.telegram.org/bot" + t + "/sendMessage", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: c, text: teks }),
      });
    } catch (e) {}
  }
  // ---- Kode undangan (disimpan di objek "__daftar__") ----
  async kodeBuat(kode, isi) {
    const u = (await this.ctx.storage.get("undangan")) || {};
    if (u[kode]) return false;
    u[kode] = { ...isi, dibuat: new Date().toISOString(), aktif: true, dipakai: [] };
    await this.ctx.storage.put("undangan", u);
    await this.tambahLog({ jenis: "undangan", ke: "buat " + kode.slice(0, 3) + "…", oleh: "admin" });
    return true;
  }
  async kodeDaftar() {
    return (await this.ctx.storage.get("undangan")) || {};
  }
  async kodeAktif(kode, aktif) {
    const u = (await this.ctx.storage.get("undangan")) || {};
    if (!u[kode]) return false;
    u[kode].aktif = aktif === true;
    await this.ctx.storage.put("undangan", u);
    await this.tambahLog({ jenis: "undangan", ke: (aktif ? "aktifkan " : "matikan ") + kode.slice(0, 3) + "…", oleh: "admin" });
    return true;
  }
  // Seluruh penebusan dikerjakan di sini sekaligus, jadi dua orang yang memakai kode terakhir bersamaan
  // tidak bisa melewati batas pemakaian. Maksimal 5 percobaan gagal per akun per 10 menit.
  async kodeTebus(uid, email, kode, urutanTingkat) {
    const kini = Date.now();
    const salah = (await this.ctx.storage.get("undanganSalah")) || {};
    const lama = (salah[uid] || []).filter((t) => kini - t < 600000);
    if (lama.length >= 5) return { galat: "terlalu_sering" };
    const gagal = async () => {
      lama.push(kini);
      salah[uid] = lama;
      for (const [k, v] of Object.entries(salah)) if (!v.some((t) => kini - t < 600000)) delete salah[k];
      await this.ctx.storage.put("undanganSalah", salah);
      return { galat: "tidak_berlaku" };
    };
    const u = (await this.ctx.storage.get("undangan")) || {};
    const k = kode ? u[kode] : null;
    if (k && k.jebakan && k.aktif) {                  // kode jebakan: pemakainya dicatat dan akunnya akan diblokir pemanggil
      k.dipakai.push({ uid, email, t: new Date(kini).toISOString() });
      await this.ctx.storage.put("undangan", u);
      await this.tambahAman({ jenis: "jebakan", uid, ke: (email || uid) + " memakai " + kode.slice(0, 3) + "…" });
      await this.kabari("🪤 Kode jebakan dipakai oleh " + (email || uid) + ". Akunnya diblokir otomatis.");
      return { galat: "jebakan" };
    }
    if (!k || !k.aktif || (k.berakhir && Date.parse(k.berakhir) < kini)) return gagal();
    if (k.dipakai.some((x) => x.uid === uid)) return { galat: "sudah_dipakai" };
    if (k.dipakai.length >= k.maks) return gagal();
    k.dipakai.push({ uid, email, t: new Date(kini).toISOString() });
    await this.ctx.storage.put("undangan", u);
    // Pangkat hanya naik: kode perak tidak menurunkan akun yang sudah emas.
    const set = (await this.ctx.storage.get("pengaturan")) || {};
    set.vip = set.vip || {};
    const sekarang = set.vip[uid] ? set.vip[uid].tingkat : null;
    let tingkatAkhir = sekarang;
    if (k.tingkat && urutanTingkat.indexOf(k.tingkat) > urutanTingkat.indexOf(sekarang)) {
      set.vip[uid] = { tingkat: k.tingkat, email, sejak: (set.vip[uid] && set.vip[uid].sejak) || new Date(kini).toISOString() };
      await this.ctx.storage.put("pengaturan", set);
      tingkatAkhir = k.tingkat;
      await this.tambahLog({ jenis: "vip", uid, email, dari: sekarang || "-", ke: k.tingkat, oleh: "kode undangan" });
    }
    await this.tambahLog({ jenis: "undangan", uid, email, ke: "pakai " + kode.slice(0, 3) + "…", oleh: "pengguna" });
    return { ok: true, setuju: k.setuju === true, tingkatAkhir };
  }
  async semua() {
    return (await this.ctx.storage.get("daftar")) || {};
  }
  async lonjakan(uid, maks) {
    const BATAS_LONJAKAN = Number.isInteger(maks) ? maks : 40; // permintaan per menit yang masih wajar
    if (BATAS_LONJAKAN === 0) return false; // dimatikan admin
    const sekarang = Date.now();
    let w = (await this.ctx.storage.get("waktu")) || [];
    w = w.filter((t) => sekarang - t < 60000);
    w.push(sekarang);
    await this.ctx.storage.put("waktu", w);
    if (w.length > BATAS_LONJAKAN && (await this.cekStatus()) === "disetujui") {
      await this.ctx.storage.put("status", "diblokir");
      await this.ctx.storage.put("alasanBlokir", "otomatis: " + w.length + " permintaan dalam 1 menit");
      if (uid) {
        try {
          const buku = this.env.KREDIT.get(this.env.KREDIT.idFromName("__daftar__"));
          await buku.isiStatus(uid, "diblokir");
          await buku.tambahLog({ jenis: "status", uid, ke: "diblokir", oleh: "otomatis", alasan: w.length + " permintaan/menit" });
          await buku.kabari("⛔ Akun diblokir otomatis (aktivitas tidak wajar): " + uid);
          await buku.siagaCatat("blokir_otomatis");
        } catch (e) {}
      }
      return true;
    }
    return false;
  }
  async cekStatus() {
    return (await this.ctx.storage.get("status")) || "menunggu";
  }
  async blokirKarena(alasan) {
    await this.ctx.storage.put("status", "diblokir");
    await this.ctx.storage.put("alasanBlokir", alasan);
  }
  async aturStatus(s) {
    if (!["menunggu", "disetujui", "diblokir"].includes(s)) return;
    await this.ctx.storage.put("status", s);
    if (s !== "diblokir") await this.ctx.storage.delete("alasanBlokir");
  }
  async alasan() {
    return (await this.ctx.storage.get("alasanBlokir")) || "";
  }
  async sisa(dasar) {
    const d = await this.data();
    const B = await this.batas(dasar);
    const satu = j => ({ sisa: Math.max(0, B[j] - (d[j] || 0)), batas: B[j] });
    return { chat: satu("chat"), gambar: satu("gambar"), layar: satu("layar"), sapaan: satu("sapaan") };
  }
}

export const dompet = (env, uid) => env.KREDIT.get(env.KREDIT.idFromName(uid));
