import { DurableObject } from "cloudflare:workers";

// Jatah harian tiap akun. Ubah angkanya di sini, lalu deploy ulang.
// "layar" (scan layar) dan "sapaan" tidak memotong kredit chat; angkanya hanya pengaman.
export const BATAS = { chat: 20, gambar: 10, layar: 100, sapaan: 100 };

// Tanggal menurut WITA (UTC+8), jadi kredit reset pukul 00.00 WITA.
export const hariWITA = (t = Date.now()) => new Date(t + 8 * 3600000).toISOString().slice(0, 10);

// Satu objek untuk satu akun. Hitungannya tidak bisa diubah dari HP.
export class Kredit extends DurableObject {
  async data() {
    const hari = hariWITA();
    const d = await this.ctx.storage.get("data");
    return d && d.hari === hari ? d : { hari, chat: 0, gambar: 0, layar: 0, sapaan: 0 };
  }
  async pakai(jenis) {
    const d = await this.data();
    if (d[jenis] >= BATAS[jenis]) return { ok: false, hari: d.hari };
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
    l[uid] = { email, terakhir: new Date().toISOString() };
    await this.ctx.storage.put("daftar", l);
  }
  async semua() {
    return (await this.ctx.storage.get("daftar")) || {};
  }
  async lonjakan() {
    const BATAS_LONJAKAN = 40; // permintaan per menit yang masih wajar
    const sekarang = Date.now();
    let w = (await this.ctx.storage.get("waktu")) || [];
    w = w.filter((t) => sekarang - t < 60000);
    w.push(sekarang);
    await this.ctx.storage.put("waktu", w);
    if (w.length > BATAS_LONJAKAN && (await this.cekStatus()) === "disetujui") {
      await this.ctx.storage.put("status", "diblokir");
      await this.ctx.storage.put("alasanBlokir", "otomatis: " + w.length + " permintaan dalam 1 menit");
      return true;
    }
    return false;
  }
  async cekStatus() {
    return (await this.ctx.storage.get("status")) || "menunggu";
  }
  async aturStatus(s) {
    if (["menunggu", "disetujui", "diblokir"].includes(s)) await this.ctx.storage.put("status", s);
  }
  async sisa() {
    const d = await this.data();
    const satu = j => ({ sisa: Math.max(0, BATAS[j] - (d[j] || 0)), batas: BATAS[j] });
    return { chat: satu("chat"), gambar: satu("gambar"), layar: satu("layar"), sapaan: satu("sapaan") };
  }
}

export const dompet = (env, uid) => env.KREDIT.get(env.KREDIT.idFromName(uid));
