import { DurableObject } from "cloudflare:workers";
import { InitRuang, kodeDunia } from "./ruang-inti.js";
import { galat } from "./balas.js";
import { pasar } from "./pasar.js";

const papan = (env) => env.RUANG.get(env.RUANG.idFromName("#papan"));
const urut = (a, b) => (b[1].bos + b[1].raid * 3) - (a[1].bos + a[1].raid * 3);

// Satu ruang mabar = satu Durable Object berdasarkan kode ruang (4-8 huruf/angka).
export class Ruang extends DurableObject {
  constructor(state, env) {
    super(state, env); this.r = new InitRuang(); this.detak = null;
    // jumlah kemenangan raid dan jadwalnya disimpan per server
    state.blockConcurrencyWhile(async () => { this.raidAwal = (await state.storage.get("raid")) || null; });
  }
  // selama ada pemain di server utama, monster digerakkan 5x sedetik
  nyalakan() {
    if (!this.r.dunia || this.detak) return;
    this.r.monster((v) => { this.raidAwal = v; this.ctx.storage.put("raid", v); }, this.raidAwal,
      (isi) => this.ctx.waitUntil(papan(this.env).fetch("https://ruang/catat", { method: "POST", body: JSON.stringify(isi) })));
    this.detak = setInterval(() => { if (!this.r.klien.size) { clearInterval(this.detak); this.detak = null; this.r.mons = null; return; } this.r.tik(0.2); }, 200);
  }
  // papan peringkat gabungan 3 server, disimpan di satu objek khusus ("#papan")
  async papanRute(req, jalur) {
    const d = (await this.ctx.storage.get("papan")) || { p: {}, g: {} };
    if (jalur === "/catat") {
      const isi = await req.json(), tambah = (o, n) => { const x = Object.hasOwn(o, n) ? o[n] : (o[n] = { bos: 0, raid: 0 }); x[isi.raid ? "raid" : "bos"]++; };
      for (const q of isi.pemain) tambah(d.p, q.nama);
      for (const g of new Set(isi.pemain.map((q) => q.guild).filter(Boolean))) tambah(d.g, g);
      // simpan 300 teratas saja
      for (const k of ["p", "g"]) d[k] = Object.fromEntries(Object.entries(d[k]).sort(urut).slice(0, 300));
      await this.ctx.storage.put("papan", d);
      return new Response("ok");
    }
    const atas = (o) => Object.entries(o).sort(urut).slice(0, 20).map(([nama, v]) => ({ nama, bos: v.bos, raid: v.raid }));
    return new Response(JSON.stringify({ pemain: atas(d.p), guild: atas(d.g) }), { headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" } });
  }
  // pasar pemain, disimpan di satu objek khusus ("#pasar")
  async pasarRute(req) {
    let b = null; try { b = JSON.parse((await req.text()).slice(0, 600)); } catch (e) { /* bukan JSON */ }
    const d = (await this.ctx.storage.get("pasar")) || {};
    const h = pasar(d, b, Date.now());
    if (h.ubah) await this.ctx.storage.put("pasar", d);
    delete h.ubah;
    return new Response(JSON.stringify(h), { headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" } });
  }
  async fetch(req) {
    const jalur = new URL(req.url).pathname;
    if (jalur === "/pasar") return this.pasarRute(req);
    if (jalur === "/catat" || jalur === "/papan") return this.papanRute(req, jalur);
    this.r.dunia = kodeDunia((new URL(req.url).pathname.replace(/\/jumlah$/, "").split("/").pop() || "").toUpperCase());
    if (new URL(req.url).pathname.endsWith("/jumlah"))
      return (this.r.sapu(), new Response(JSON.stringify({ jumlah: this.r.klien.size }), { headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" } }));
    const [klien, server] = Object.values(new WebSocketPair());
    server.accept();
    const nama = new URL(req.url).searchParams.get("nama") || "Pemain";
    this.r.sapu();
    if (!this.r.gabung(server, nama)) { server.close(1000, "penuh"); return new Response(null, { status: 101, webSocket: klien }); }
    this.nyalakan();
    server.addEventListener("message", (e) => this.r.terima(server, e.data));
    const pergi = () => this.r.keluar(server);
    server.addEventListener("close", pergi); server.addEventListener("error", pergi);
    return new Response(null, { status: 101, webSocket: klien });
  }
}

export async function ruangRute(req, env) {
  const url = new URL(req.url);
  if (url.pathname === "/api/pasar" && req.method === "POST") {
    const ipP = req.headers.get("CF-Connecting-IP") || "?";
    const l = await env.KREDIT.get(env.KREDIT.idFromName("pasar:" + ipP)).laju(40, 60000);
    if (!l.ok) return galat(429, "Terlalu sering. Tunggu " + l.tunggu + " detik.", "TERLALU_CEPAT");
    return env.RUANG.get(env.RUANG.idFromName("#pasar")).fetch(new Request("https://ruang/pasar", { method: "POST", body: await req.text() }));
  }
  if (url.pathname === "/api/papan") return papan(env).fetch("https://ruang/papan");
  const j = url.pathname.match(/^\/api\/ruang\/([A-Za-z0-9]{4,8})\/jumlah$/);
  if (j) return env.RUANG.get(env.RUANG.idFromName(j[1].toUpperCase())).fetch(req);   // hanya angka jumlah orang di ruang
  const m = url.pathname.match(/^\/api\/ruang\/([A-Za-z0-9]{4,8})$/);
  if (!m) return null;
  if (req.headers.get("Upgrade") !== "websocket") return galat(426, "Butuh koneksi WebSocket.", "SALAH");
  const ip = req.headers.get("CF-Connecting-IP") || "?";
  const lj = await env.KREDIT.get(env.KREDIT.idFromName("ruang:" + ip)).laju(20, 60000);   // 20 sambungan per menit per jaringan
  if (!lj.ok) return galat(429, "Terlalu sering bergabung. Tunggu " + lj.tunggu + " detik.", "TERLALU_CEPAT");
  return env.RUANG.get(env.RUANG.idFromName(m[1].toUpperCase())).fetch(req);
}
