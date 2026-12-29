// Monster server utama: posisi, kejar, serang, darah, dan raid dihitung di server, sama untuk semua pemain.
// Server tidak mengenal jenis monster: rupa dan angkanya diminta sekali dari HP pemain terdekat ('spawn' -> 'tipe').
export const PER_PEMAIN = 6, MAKS_MONSTER = 80, PANDANG = 90;
export const RAID_JEDA = 3600000, RAID_AWAL = 60000, RAID_LAMA = 600000;
const KEAD = { patroli: 0, kejar: 1, terjang: 3, pulang: 4 };
const jarak = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const r1 = (v) => Math.round(v * 10) / 10;
const angka = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d);

export class DuniaMonster {
  constructor(kirimKe, pemain, simpan, awal) {
    this.kirimKe = kirimKe;           // (idPemain, pesan)
    this.pemain = pemain;             // () => [{id, x, z, mati, ada}]
    this.simpan = simpan || (() => {});
    this.menang = (awal && awal.menang) || 0; this.raidLalu = (awal && awal.raidLalu) || 0; this.raidNo = 0;
    this.m = new Map(); this.id = 0; this.minta = new Map(); this.raid = null; this.jadwal = 0; this.tSiar = 0; this.tKabar = 0; this.tunda = [];
  }
  semua(o) { for (const p of this.pemain()) this.kirimKe(p.id, o); }
  lahirPesan(e) { return { t: "lahir", id: e.id, x: r1(e.x), z: r1(e.z), tp: e.tp, lair: 0 }; }
  terima(pid, d) {
    const p = this.pemain().find((q) => q.id === pid); if (!p) return;
    if (d.t === "tipe") {
      const izin = this.minta.get(pid); if (!izin || !d.tp || typeof d.tp !== "object") return;
      this.minta.delete(pid);
      if (!!izin.raid !== !!d.raid || (izin.raid && this.raid) || this.m.size >= MAKS_MONSTER) return;
      const x = angka(d.x, -1e6, 1e6, p.x), z = angka(d.z, -1e6, 1e6, p.z), hp = angka(d.hp, 1, 1e12, 100);
      const e = { id: ++this.id, x, z, hx: x, hz: z, ax: x, az: z, hadap: 0, tp: d.tp, hp, hpMax: hp, dmg: angka(d.dmg, 0, 1e7, 5), cepat: angka(d.spd, 0.5, 8, 3),
        jangkau: 2 + angka(d.tp.ukuran, 0.5, 30, 1), bos: !!d.tp.bos, raid: !!izin.raid, cd: 1, skill: 4, pingsan: 0, lambat: 0, bakar: 0, kead: "patroli", tunggu: 0, sepi: 0, lawan: 0 };
      this.m.set(e.id, e); this.semua(this.lahirPesan(e));
      if (e.raid) { this.raid = e; this.raidSisa = RAID_LAMA; }
      return;
    }
    const e = this.m.get(d.id); if (!e) return;
    if (d.t === "minta") this.kirimKe(pid, this.lahirPesan(e));
    else if (d.t === "hit") { const n = angka(d.d, 0, 1e9, 0); if (n <= 0 || jarak(p, e) > 80) return; e.hp -= n; e.lawan = pid; if (e.hp <= 0) this.mati(e); }
    else if (d.t === "st") {
      if (d.k === "pingsan") e.pingsan = angka(d.v, 0, e.bos ? 1 : 3, 0);
      else if (d.k === "lambat") e.lambat = angka(d.v, 0, 5, 0);
      else if (d.k === "bakar") { e.bakar = angka(d.v, 0, 5, 0); e.lawan = pid; }
    }
  }
  mati(e) {
    this.m.delete(e.id); this.semua({ t: "mati", id: e.id });
    if (e === this.raid) { this.raid = null; this.menang++; this.semua({ t: "menang" }); this.simpan({ menang: this.menang, raidLalu: this.raidLalu }); }
  }
  luka(p, n) { this.kirimKe(p.id, { t: "luka", d: Math.round(n) }); }
  jalan(e, x, z, v, dt) {
    const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz); if (d < 0.3) return false;
    const l = Math.min(d, v * dt); e.x += (dx / d) * l; e.z += (dz / d) * l; e.hadap = Math.atan2(dx, dz); return true;
  }
  tik(dt, kini) {
    const ps = this.pemain().filter((p) => p.ada);
    if (!ps.length) return;
    this.tunda = this.tunda.filter((q) => { if (kini < q.kapan) return true; for (const p of ps) if (!p.mati && jarak(p, q) < q.r) this.luka(p, q.d); return false; });
    for (const e of [...this.m.values()]) {
      const dekat = ps.some((p) => jarak(e, p) < PANDANG);
      e.sepi = dekat || e.raid ? 0 : e.sepi + dt; if (e.sepi > 10) { this.m.delete(e.id); continue; }
      if (e.bakar > 0) { e.bakar -= dt; e.hp -= e.hpMax * (e.bos ? 0.001 : 0.03) * dt; if (e.hp <= 0) { this.mati(e); continue; } }
      e.cd -= dt; e.skill -= dt;
      if (e.pingsan > 0) { e.pingsan -= dt; e.kead = "patroli"; continue; }
      let v = e.cepat; if (e.lambat > 0) { e.lambat -= dt; v *= 0.45; }
      let T = null, best = e.bos ? 30 : 18;
      for (const p of ps) { if (p.mati) continue; const j = jarak(e, p); if (j < best || (p.id === e.lawan && j < 45)) { T = p; best = j; if (p.id === e.lawan && j < 45) break; } }
      if (T && Math.hypot(T.x - e.hx, T.z - e.hz) < 70) {
        const j = jarak(e, T);
        if (j > e.jangkau) { this.jalan(e, T.x, T.z, v, dt); e.kead = "kejar"; }
        else {
          e.hadap = Math.atan2(T.x - e.x, T.z - e.z); e.kead = e.cd > 1.2 ? "terjang" : "kejar";
          if (e.cd <= 0) { e.cd = 1.6; e.kead = "terjang"; this.luka(T, e.dmg); }
        }
        if (e.bos && e.skill <= 0) {   // jurus bos: lingkaran bahaya di kaki sasaran
          e.skill = 6; const q = { x: T.x, z: T.z, r: 5, d: e.dmg * 1.3, kapan: kini + 1200 };
          this.tunda.push(q); for (const p of ps) if (jarak(p, q) < PANDANG) this.kirimKe(p.id, { t: "zona", x: r1(q.x), z: r1(q.z), r: q.r, d: 1.2, w: 0xff5a3a });
        }
      } else if (Math.hypot(e.x - e.hx, e.z - e.hz) > 14) { this.jalan(e, e.hx, e.hz, v, dt); e.kead = "pulang"; }
      else {
        e.tunggu -= dt; if (e.tunggu <= 0) { e.tunggu = 3 + Math.random() * 4; e.ax = e.hx + Math.random() * 12 - 6; e.az = e.hz + Math.random() * 12 - 6; }
        this.jalan(e, e.ax, e.az, v * 0.45, dt); e.kead = "patroli";
      }
    }
    this.tSiar += dt; if (this.tSiar >= 0.19) { this.tSiar = 0; this.siar(ps); }
    this.tKabar += dt; if (this.tKabar >= 1) { this.tKabar = 0; this.isi(ps); this.raidTik(ps, kini); }
  }
  siar(ps) {
    for (const p of ps) {
      const l = [];
      for (const e of this.m.values()) { if (l.length >= 60) break; if (jarak(e, p) < PANDANG) l.push([e.id, r1(e.x), r1(e.z), r1(e.hadap), KEAD[e.kead] || 0, Math.max(0, Math.round((e.hp / e.hpMax) * 1000) / 1000), 0, 0]); }
      this.kirimKe(p.id, { t: "sn", e: l });
    }
  }
  isi(ps) {   // minta satu monster baru untuk tiap pemain yang sekitarnya sepi
    if (this.m.size >= MAKS_MONSTER) return;
    for (const p of ps) {
      if (p.mati) continue;
      let n = 0; for (const e of this.m.values()) if (jarak(e, p) < 55) n++;
      if (n >= PER_PEMAIN) continue;
      const a = Math.random() * 6.283, r = 22 + Math.random() * 24, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
      if (Math.hypot(x, z) < 45) continue;   // kota awal aman
      this.minta.set(p.id, { raid: false }); this.kirimKe(p.id, { t: "spawn", x: r1(x), z: r1(z) });
    }
  }
  raidTik(ps, kini) {
    if (!this.jadwal) this.jadwal = Math.max(kini + RAID_AWAL, this.raidLalu + RAID_JEDA);
    const e = this.raid;
    if (e) {
      this.raidSisa -= 1000;
      if (this.raidSisa <= 0) { this.m.delete(e.id); this.raid = null; this.semua({ t: "mati", id: e.id, kabur: 1 }); }
    } else if (kini >= this.jadwal) {
      const p = ps.find((q) => !q.mati && q.z < 30000); if (!p) return;
      this.jadwal = kini + RAID_JEDA; this.raidLalu = kini; this.raidNo++; this.simpan({ menang: this.menang, raidLalu: kini });
      this.minta.set(p.id, { raid: true }); this.kirimKe(p.id, { t: "spawn", raid: this.raidNo, menang: this.menang, pemain: ps.length });
    } else if (this.minta.size) { /* menunggu jawaban */ }
    const o = this.raid ? { t: "raid", no: this.raidNo, x: r1(this.raid.x), z: r1(this.raid.z), sisa: Math.ceil(this.raidSisa / 1000), nama: String(this.raid.tp.nama || "Bos").slice(0, 40) }
      : { t: "raid", no: this.raidNo, sisa: 0, lagi: Math.max(0, Math.ceil((this.jadwal - kini) / 1000)) };
    this.semua(o);
  }
}
