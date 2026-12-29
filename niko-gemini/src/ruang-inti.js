// Inti ruang mabar: relai pesan antar pemain dalam satu ruang. Tidak bergantung pada Cloudflare,
// jadi bisa diuji di Node. Server TIDAK memahami isi game; hanya meneruskan pesan JSON kecil.
export const MAKS_PESAN = 6000;      // karakter per pesan
export const MAKS_LAJU = 60;         // pesan per detik per pemain
export const MAKS_DUNIA = 50;        // pemain per server utama (ada 3)
export const JARAK_DUNIA = 90;       // di Server Dunia, gerakan hanya diteruskan ke pemain sedekat ini
export const HIDUP_DUNIA = 5000;     // penghitung monster harus masih mengirim gerakan dalam selang ini
export const DIAM_DUNIA = 20000;     // sambungan server utama yang diam selama ini dianggap sudah pergi
export const kodeDunia = (kode) => /^DUNIA[1-3]$/.test(kode);

export class InitRuang {
  constructor() { this.klien = new Map(); this.berikut = 1; this.dunia = false; }
  idHost() {
    let h = null, aktif = null; const kini = Date.now();
    for (const k of this.klien.values()) {
      if (h === null || k.id < h) h = k.id;
      if (this.dunia && kini - k.gerak < HIDUP_DUNIA && (aktif === null || k.id < aktif)) aktif = k.id;
    }
    return aktif === null ? h : aktif;
  }
  // server utama: buang sambungan hantu (game ditutup tanpa pamit) dan ganti penghitung monster yang berhenti
  sapu() {
    if (!this.dunia) return;
    const kini = Date.now();
    for (const [w, k] of [...this.klien]) if (kini - k.terakhir > DIAM_DUNIA) { try { w.close(1000, "diam"); } catch (e) { /* sudah putus */ } this.keluar(w); }
    const h = this.idHost();
    if (h !== null && h !== this.host) { this.host = h; for (const w of this.klien.keys()) this.kirim(w, { t: "tuan", host: h }); }
  }
  daftar() { return [...this.klien.values()].map((k) => ({ id: k.id, nama: k.nama })); }
  kirim(ws, obj) { try { ws.send(JSON.stringify(obj)); } catch (e) { /* koneksi putus */ } }
  gabung(ws, nama) {
    nama = String(nama || "Pemain").replace(/[<>]/g, "").slice(0, 16) || "Pemain";
    if (this.dunia && this.klien.size >= MAKS_DUNIA) { this.kirim(ws, { t: "penuh" }); return false; }
    const id = this.berikut++, kini = Date.now();
    this.klien.set(ws, { id, nama, mulai: kini, n: 0, terakhir: kini, gerak: kini });
    this.host = this.idHost();
    this.kirim(ws, { t: "hai", id, host: this.idHost(), daftar: this.daftar() });
    for (const [w, k] of this.klien) if (w !== ws) this.kirim(w, { t: "masuk", id, nama, host: this.idHost() });
    return true;
  }
  terima(ws, teks) {
    const k = this.klien.get(ws); if (!k) return;
    if (typeof teks !== "string" || teks.length > MAKS_PESAN) return;
    const kini = Date.now(); if (kini - k.mulai > 1000) { k.mulai = kini; k.n = 0; }
    if (++k.n > MAKS_LAJU) return;
    let d; try { d = JSON.parse(teks); } catch (e) { return; }
    if (!d || typeof d !== "object" || typeof d.t !== "string" || d.t.length > 12) return;
    k.terakhir = kini; if (d.t === "pos") k.gerak = kini;
    if (this.dunia && kini - (this.disapu || 0) >= 1000) { this.disapu = kini; this.sapu(); }
    if (d.t === "hb" || d.t === "tuan") return;
    d.dari = k.id;
    if (d.to !== undefined) {
      for (const [w, o] of this.klien) if (o.id === d.to) this.kirim(w, d);
      return;
    }
    if (this.dunia && d.t === "pos") {
      // yang jauh tetap dapat kabar sesekali (1 dari 10) supaya posisinya tidak basi
      k.x = +d.x || 0; k.z = +d.z || 0; k.ke = (k.ke || 0) + 1; const host = this.idHost();
      for (const [w, o] of this.klien) if (w !== ws && (o.id === host || k.ke % 10 === 1 || o.x === undefined || Math.hypot(o.x - k.x, o.z - k.z) < JARAK_DUNIA)) this.kirim(w, d);
      return;
    }
    for (const w of this.klien.keys()) if (w !== ws) this.kirim(w, d);
  }
  keluar(ws) {
    const k = this.klien.get(ws); if (!k) return;
    this.klien.delete(ws);
    for (const w of this.klien.keys()) this.kirim(w, { t: "keluar", id: k.id, host: this.idHost() });
  }
}
