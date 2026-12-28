import { DurableObject } from "cloudflare:workers";
import { InitRuang } from "./ruang-inti.js";
import { galat, reply } from "./balas.js";

// Satu ruang mabar = satu Durable Object berdasarkan kode ruang (4-8 huruf/angka).
export class Ruang extends DurableObject {
  constructor(state, env) { super(state, env); this.r = new InitRuang(); }
  async fetch(req) {
    if (req.headers.get("Upgrade") !== "websocket") return new Response(String(this.r.klien.size));   // hanya dipakai ruangRute untuk menghitung yang online
    const [klien, server] = Object.values(new WebSocketPair());
    server.accept();
    const nama = new URL(req.url).searchParams.get("nama") || "Pemain";
    if (!this.r.gabung(server, nama)) { server.close(1000, "penuh"); return new Response(null, { status: 101, webSocket: klien }); }
    server.addEventListener("message", (e) => this.r.terima(server, e.data));
    const pergi = () => this.r.keluar(server);
    server.addEventListener("close", pergi); server.addEventListener("error", pergi);
    return new Response(null, { status: 101, webSocket: klien });
  }
}

// GET /api/ruang-online?kode=ABCDE,FGHJK  ->  {"online":{"ABCDE":2,"FGHJK":0}}  (paling banyak 8 kode)
async function jumlahOnline(req, env, url) {
  const ip = req.headers.get("CF-Connecting-IP") || "?";
  const lj = await env.KREDIT.get(env.KREDIT.idFromName("ruang-online:" + ip)).laju(30, 60000);
  if (!lj.ok) return galat(429, "Terlalu sering. Tunggu " + lj.tunggu + " detik.", "TERLALU_CEPAT");
  const daftar = [...new Set((url.searchParams.get("kode") || "").toUpperCase().split(","))].filter((k) => /^[A-Z0-9]{4,8}$/.test(k)).slice(0, 8);
  const online = {};
  await Promise.all(daftar.map(async (k) => {
    const j = await env.RUANG.get(env.RUANG.idFromName(k)).fetch("https://ruang/online");
    online[k] = Number(await j.text()) || 0;
  }));
  return reply({ online });
}

export async function ruangRute(req, env) {
  const url = new URL(req.url);
  if (url.pathname === "/api/ruang-online") return jumlahOnline(req, env, url);
  const m = url.pathname.match(/^\/api\/ruang\/([A-Za-z0-9]{4,8})$/);
  if (!m) return null;
  if (req.headers.get("Upgrade") !== "websocket") return galat(426, "Butuh koneksi WebSocket.", "SALAH");
  const ip = req.headers.get("CF-Connecting-IP") || "?";
  const lj = await env.KREDIT.get(env.KREDIT.idFromName("ruang:" + ip)).laju(20, 60000);   // 20 sambungan per menit per jaringan
  if (!lj.ok) return galat(429, "Terlalu sering bergabung. Tunggu " + lj.tunggu + " detik.", "TERLALU_CEPAT");
  return env.RUANG.get(env.RUANG.idFromName(m[1].toUpperCase())).fetch(req);
}
