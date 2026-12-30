// Monster server utama: posisi, kejar, serang, darah, dan raid dihitung di server, sama untuk semua pemain.
// Server tidak mengenal jenis monster: rupa dan angkanya diminta sekali dari HP pemain terdekat ('spawn' -> 'tipe').
export const PER_PEMAIN = 12, MAKS_MONSTER = 300, PANDANG = 90;
export const RAID_JEDA = 5 * 3600000, RAID_AWAL = 60000, RAID_LAMA = 300000;
export const PULIH_BOS = 600000, PULIH_SARANG = 180000, MAKS_SITUS = 60, MAKS_BOS = 150, BOS_JAUH = 5500;
// jurus bos digambar dan dihitung di HP tiap pemain; yang memindahkan bos tidak dipakai (posisi milik server)
const JURUS_DILARANG = /^(perisai|amuk|teleport|lompat)$/;
const KEAD = { patroli: 0, kejar: 1, bidik: 2, terjang: 3, pulang: 4 };
const jarak = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const r1 = (v) => Math.round(v * 10) / 10;
const angka = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d);

export class DuniaMonster {
  constructor(kirimKe, pemain, simpan, awal, catat) {
    this.catat = catat || (() => {});   // (daftarId, raid) saat bos kalah
    this.kirimKe = kirimKe;           // (idPemain, pesan)
    this.pemain = pemain;             // () => [{id, x, z, mati, ada}]
    this.simpan = simpan || (() => {});
    this.menang = (awal && awal.menang) || 0; this.raidLalu = (awal && awal.raidLalu) || 0; this.raidNo = 0;
    this.m = new Map(); this.id = 0; this.situs = new Map(); this.istirahat = new Map(); this.minta = new Map(); this.raid = null; this.jadwal = 0; this.tSiar = 0; this.tKabar = 0; this.tunda = [];
  }
  semua(o) { for (const p of this.pemain()) this.kirimKe(p.id, o); }
  lahirPesan(e) { return { t: "lahir", id: e.id, x: r1(e.x), z: r1(e.z), tp: e.tp, lair: 0 }; }
  terima(pid, d) {
    const p = this.pemain().find((q) => q.id === pid); if (!p) return;
    if (d.t === "tipe") {
      const izin = this.minta.get(pid); if (!izin || !d.tp || typeof d.tp !== "object") return;
      this.minta.delete(pid);
      if (!!izin.raid !== !!d.raid || (izin.raid && this.raid) || this.m.size >= MAKS_MONSTER) return;
      const e = this.baru(angka(d.x, -1e6, 1e6, p.x), angka(d.z, -1e6, 1e6, p.z), d); e.raid = !!izin.raid;
      this.semua(this.lahirPesan(e));
      if (e.raid) { this.jadwal = Date.now() + RAID_JEDA; this.raidLalu = Date.now(); this.simpan({ menang: this.menang, raidLalu: this.raidLalu }); }
      if (e.raid) { this.raid = e; this.raidSisa = RAID_LAMA; }
      return;
    }
    if (d.t === "situs") { this.tambahSitus(p, d); return; }
    const e = this.m.get(d.id); if (!e) return;
    if (d.t === "tembok") {   // HP pemain melihat monster masuk tembok/air: kembalikan ke titik aman lalu memutar
      const x = angka(d.x, -1e6, 1e6, e.x), z = angka(d.z, -1e6, 1e6, e.z);
      if (Math.hypot(x - e.x, z - e.z) > 6) return;
      e.x = x; e.z = z; e.putar = 1.2; e.sisi = e.sisi === 1 ? -1 : 1; e.ax = x; e.az = z; return;
    }
    if (d.t === "tuju") {   // titik jalan baru bos keliling, sudah dicek HP pemain (darat, garis tanpa laut)
      if (!e.roam || !e.tanya) return; const x = angka(d.x, -1e6, 1e6, e.x), z = angka(d.z, -1e6, 1e6, e.z), j = Math.hypot(x - e.x, z - e.z);
      if (j > 1500 || j < 1) return; e.tanya = 0; e.tx = x; e.tz = z; e.antar = !!d.antar; e.batas = Date.now() + (j / Math.max(0.5, e.cepat * (e.antar ? 1.7 : 0.8))) * 1000 + 30000; return;
    }
    if (d.t === "minta") this.kirimKe(pid, this.lahirPesan(e));
    else if (d.t === "hit") { const n = angka(d.d, 0, 1e9, 0); if (n <= 0 || jarak(p, e) > 80) return; e.hp -= n; e.lawan = pid; e.kena0 = Date.now(); if (e.bos) (e.kena || (e.kena = new Set())).add(pid); if (e.hp <= 0) this.mati(e); }
    else if (d.t === "st") {
      if (d.k === "pingsan") e.pingsan = angka(d.v, 0, e.bos ? 1 : 3, 0);
      else if (d.k === "tarik" && !e.bos && Array.isArray(d.v)) {   // jurus penarik: geser monster biasa ke titik tarik
        const x = angka(d.v[0], -1e6, 1e6, e.x), z = angka(d.v[1], -1e6, 1e6, e.z), j = Math.hypot(x - e.x, z - e.z), f = angka(d.v[2], 0, 1, 0);
        if (jarak(p, e) <= 80 && j >= 1.2 && j <= 30) { e.x += (x - e.x) * f; e.z += (z - e.z) * f; }
      }
      else if (d.k === "lambat") e.lambat = angka(d.v, 0, 5, 0);
      else if (d.k === "bakar") { e.bakar = angka(d.v, 0, 5, 0); e.lawan = pid; }
    }
  }
  // bos dunia dan penghuni sarang: letaknya dikabarkan HP pemain yang berada di dekatnya
  tambahSitus(p, d) {
    const key = String(d.key || "").slice(0, 32), kini = Date.now(), peta = !!d.peta && /^(bos|ss)/.test(key);
    if (!key || !d.tp || typeof d.tp !== "object" || this.situs.has(key) || kini < (this.istirahat.get(key) || 0) || this.m.size >= MAKS_MONSTER) return;
    const x = angka(d.x, -1e6, 1e6, p.x), z = angka(d.z, -1e6, 1e6, p.z); if (!peta && Math.hypot(x - p.x, z - p.z) > 110) return;
    if (peta ? this.jumlahBos() >= MAKS_BOS && !this.lepasBosJauh(p, x, z) : this.situs.size - this.jumlahBos() >= MAKS_SITUS) return;
    const e = this.baru(x, z, d); e.key = key; this.situs.set(key, e.id);
    if (peta) { e.tetap = true; e.roam = !!d.roam; e.i = angka(d.i, -1, 999, -1); e.tb = !!d.tb; e.pulih = angka(d.pulih, 60000, 3600000, PULIH_BOS); e.tx = undefined; e.tanya = 0; e.kena0 = 0; }
    this.semua(this.lahirPesan(e));
  }
  // daftar bos penuh: lepas bos utuh yang paling jauh dari semua pemain, supaya pulau yang sedang didatangi tetap punya bos
  lepasBosJauh(p, x, z) {
    const ps = this.pemain().filter((q) => q.ada); if (!ps.length || jarak(p, { x, z }) > BOS_JAUH) return false;
    let korban = null, terjauh = BOS_JAUH;
    for (const [k, id] of this.situs) {
      if (!/^bos/.test(k)) continue; const e = this.m.get(id); if (!e || e.hp < e.hpMax) continue;
      const d = Math.min(...ps.map((q) => jarak(q, e))); if (d > terjauh) { terjauh = d; korban = e; }
    }
    if (!korban) return false;
    this.hapus(korban); this.semua({ t: "mati", id: korban.id }); return true;
  }
  baru(x, z, d) {
    const hp = angka(d.hp, 1, 1e12, 100), tp = d.tp;
    const jurus = [].concat(tp.jurus || [], tp.dasar || [], tp.khas || [], tp.laut === 'ular' ? ['lautOmbak', 'lautLilit'] : tp.laut === 'hiu' ? ['lautTerkam', 'lautPusaran'] : []).filter((j) => typeof j === "string" && !JURUS_DILARANG.test(j)).slice(0, 12);
    const e = { id: ++this.id, x, z, hx: x, hz: z, ax: x, az: z, hadap: 0, tp, hp, hpMax: hp, dmg: angka(d.dmg, 0, 1e7, 5), cepat: angka(d.spd, 0.5, 8, 3),
      jangkau: 2 + angka(tp.ukuran, 0.5, 30, 1), bos: !!tp.bos, raid: false, jurus, aksi: "", lamaAksi: 0, putar: 0, sisi: 1, cd: 1, skill: 3, pingsan: 0, lambat: 0, bakar: 0, kead: "patroli", tunggu: 0, sepi: 0, lawan: 0 };
    this.m.set(e.id, e); return e;
  }
  jumlahBos() { let n = 0; for (const k of this.situs.keys()) if (/^(bos|ss)/.test(k)) n++; return n; }
  hapus(e) { this.m.delete(e.id); if (e.key) this.situs.delete(e.key); }
  mati(e) {
    if (e.key) this.istirahat.set(e.key, Date.now() + (e.bos ? (e.pulih || PULIH_BOS) : PULIH_SARANG));
    this.hapus(e); this.semua({ t: "mati", id: e.id });
    if (e.bos && e.kena) this.catat([...e.kena], e === this.raid);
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
      e.sepi = dekat || e.raid || e.tetap ? 0 : e.sepi + dt; if (e.sepi > 10) { this.hapus(e); continue; }
      if (e.tetap && !dekat && e.hp < e.hpMax && kini - (e.kena0 || 0) > 15000) e.hp = Math.min(e.hpMax, e.hp + e.hpMax * 0.02 * dt);
      if (e.bakar > 0) { e.bakar -= dt; e.hp -= e.hpMax * (e.bos ? 0.001 : 0.03) * dt; if (e.hp <= 0) { this.mati(e); continue; } }
      e.cd -= dt; e.skill -= dt;
      if (e.pingsan > 0) { e.pingsan -= dt; e.kead = "patroli"; continue; }
      if (e.lamaAksi > 0) { e.lamaAksi -= dt; e.kead = "bidik"; continue; }
      e.aksi = "";
      if (e.putar > 0) {   // memutari tembok: melangkah menyamping
        e.putar -= dt; const a = e.hadap + e.sisi * 1.57; e.x += Math.sin(a) * e.cepat * dt; e.z += Math.cos(a) * e.cepat * dt; e.kead = "kejar"; continue;
      }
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
        if ((e.bos || e.tp.laut) && e.skill <= 0 && j < 28) this.jurus(e, T, ps, kini);
      } else if (e.roam) { this.keliling(e, v, dt, ps, kini); }
      else if (Math.hypot(e.x - e.hx, e.z - e.hz) > 14) { this.jalan(e, e.hx, e.hz, v, dt); e.kead = "pulang"; }
      else {
        e.tunggu -= dt; if (e.tunggu <= 0) { e.tunggu = 3 + Math.random() * 4; e.ax = e.hx + Math.random() * 12 - 6; e.az = e.hz + Math.random() * 12 - 6; }
        this.jalan(e, e.ax, e.az, v * 0.45, dt); e.kead = "patroli";
      }
    }
    this.tSiar += dt; if (this.tSiar >= 0.19) { this.tSiar = 0; this.siar(ps); }
    this.tKabar += dt; if (this.tKabar >= 1) { this.tKabar = 0; this.isi(ps); this.petaBos(); this.raidTik(ps, kini); }
  }
  // bos keliling: titik tujuan dipilih HP pemain (server tidak mengenal peta), server yang berjalan ke sana
  keliling(e, v, dt, ps, kini) {
    e.kead = "patroli";
    if (e.tx === undefined || kini > e.batas || Math.hypot(e.tx - e.x, e.tz - e.z) < 4) {
      e.tx = undefined;
      if (kini >= (e.tanya || 0) + 8000 || !e.tanya) {
        const p = ps[(this.giliranTuju = (this.giliranTuju || 0) + 1) % ps.length];
        e.tanya = kini; this.kirimKe(p.id, { t: "tuju", id: e.id, x: r1(e.x), z: r1(e.z), i: e.i, tb: e.tb ? 1 : 0, k: r1(e.cepat) });
      }
      return;
    }
    this.jalan(e, e.tx, e.tz, v * (e.antar ? 2.4 : 0.8), dt); e.hx = e.x; e.hz = e.z;
  }
  jurus(e, T, ps, kini) {
    e.skill = 5; e.hadap = Math.atan2(T.x - e.x, T.z - e.z);
    if (e.jurus.length) {
      e.aksi = e.jurus[Math.floor(Math.random() * e.jurus.length)]; e.lamaAksi = 1.2; e.kead = "bidik";
      for (const p of ps) if (jarak(p, e) < PANDANG) this.kirimKe(p.id, { t: "jurus", id: e.id, a: e.aksi, x: r1(e.x), z: r1(e.z), h: r1(e.hadap), tx: r1(T.x), tz: r1(T.z), d: Math.round(e.dmg) });
      return;
    }
    const q = { x: T.x, z: T.z, r: 5, d: e.dmg * 1.3, kapan: kini + 1200 };
    this.tunda.push(q); for (const p of ps) if (jarak(p, q) < PANDANG) this.kirimKe(p.id, { t: "zona", x: r1(q.x), z: r1(q.z), r: q.r, d: 1.2, w: 0xff5a3a });
  }
  siar(ps) {
    for (const p of ps) {
      const l = [];
      for (const e of this.m.values()) { if (l.length >= 60) break; if (jarak(e, p) < PANDANG) l.push([e.id, r1(e.x), r1(e.z), r1(e.hadap), KEAD[e.kead] || 0, Math.max(0, Math.round((e.hp / e.hpMax) * 1000) / 1000), 0, e.aksi || 0]); }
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
      if (this.minta.get(p.id) && this.minta.get(p.id).raid && !this.raid) continue;
      this.minta.set(p.id, { raid: false }); this.kirimKe(p.id, { t: "spawn", x: r1(x), z: r1(z) });
    }
  }
  petaBos() {   // letak semua bos untuk peta semua pemain
    const b = []; for (const [k, id] of this.situs) { if (!/^(bos|ss)/.test(k)) continue; const e = this.m.get(id); if (e) b.push([k, Math.round(e.x), Math.round(e.z), Math.max(1, Math.round((e.hp / e.hpMax) * 100))]); }
    this.semua({ t: "bm", b });
  }
  raidTik(ps, kini) {
    if (!this.jadwal) this.jadwal = Math.max(kini + RAID_AWAL, this.raidLalu + RAID_JEDA);
    const e = this.raid;
    if (e) {
      this.raidSisa -= 1000;
      if (this.raidSisa <= 0) { this.hapus(e); this.raid = null; this.semua({ t: "mati", id: e.id, kabur: 1 }); }
    } else if (kini >= this.jadwal) {
      const calon = ps.filter((q) => !q.mati && q.z < 30000); if (!calon.length) return; const p = calon[(this.giliran || 0) % calon.length];
      // jadwal 5 jam baru dipakai setelah bosnya benar-benar muncul; kalau tidak dijawab, minta lagi 5 detik kemudian
      this.jadwal = kini + 5000; if (!this.minta.get(p.id) || !this.minta.get(p.id).raid) this.raidNo++; this.giliran = (this.giliran || 0) + 1;
      this.minta.set(p.id, { raid: true }); this.kirimKe(p.id, { t: "spawn", raid: this.raidNo, menang: this.menang, pemain: ps.length });
    }
    const o = this.raid ? { t: "raid", no: this.raidNo, x: r1(this.raid.x), z: r1(this.raid.z), sisa: Math.ceil(this.raidSisa / 1000), nama: String(this.raid.tp.nama || "Bos").slice(0, 40) }
      : { t: "raid", no: this.raidNo, sisa: 0, lagi: Math.max(0, Math.ceil((this.jadwal - kini) / 1000)) };
    this.semua(o);
  }
}
