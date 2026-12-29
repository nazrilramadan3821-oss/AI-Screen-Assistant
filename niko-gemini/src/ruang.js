import { DurableObject } from "cloudflare:workers";
import { InitRuang, kodeDunia } from "./ruang-inti.js";
import { galat } from "./balas.js";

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
    this.r.monster((v) => { this.raidAwal = v; this.ctx.storage.put("raid", v); }, this.raidAwal);
    this.detak = setInterval(() => { if (!this.r.klien.size) { clearInterval(this.detak); this.detak = null; this.r.mons = null; return; } this.r.tik(0.2); }, 200);
  }
  async fetch(req) {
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
