import { dompet } from "./kredit.js";
import { akun, tokenDari, emailDari } from "./auth.js";
const enc = new TextEncoder();
async function samaKunci(a, b) {
  const [p, q] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(a)), crypto.subtle.digest("SHA-256", enc.encode(b))]);
  const x = new Uint8Array(p), y = new Uint8Array(q);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
async function daftarPengguna(env) {
  const buku = await env.KREDIT.get(env.KREDIT.idFromName("__daftar__")).semua();
  const urut = Object.entries(buku).sort((x, y) => String(y[1].terakhir).localeCompare(String(x[1].terakhir))).slice(0, 40);
  const bebasList = String(env.AKUN_BEBAS || "").toLowerCase().split(",").map((x) => x.trim()).filter(Boolean);
  const hasil = await Promise.all(urut.map(async ([uid, v]) => {
    const d = dompet(env, uid);
    const [s, st] = await Promise.all([d.sisa(), d.cekStatus()]);
    const gratis = bebasList.includes(String(uid).toLowerCase()) || bebasList.includes(String(v.email || "").toLowerCase());
    return { uid, status: gratis ? "disetujui" : st, email: v.email || uid, chat: s.chat.batas - s.chat.sisa, gambar: s.gambar.batas - s.gambar.sisa, sapaan: s.sapaan.batas - s.sapaan.sisa, layar: s.layar.batas - s.layar.sisa, terakhir: String(v.terakhir).slice(0, 10) };
  }));
  const rank = { menunggu: 0, disetujui: 1, diblokir: 2 };
  return hasil.sort((a, b) => rank[a.status] - rank[b.status]);
}
export async function catatPengguna(request, env) {
  const token = tokenDari(request);
  if (!token) return;
  const uid = await akun(token);
  if (!uid) return;
  await env.KREDIT.get(env.KREDIT.idFromName("__daftar__")).catat(uid, emailDari(uid));
}
export async function adminHandler(request, env) {
  const p = new URL(request.url).pathname;
  if (p === "/admin") return new Response(HALAMAN, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Frame-Options": "DENY", "X-Robots-Tag": "noindex" } });
  if (p === "/api/admin/users") {
    const k = request.headers.get("X-Admin-Key") || "";
    if (!env.ADMIN_KEY || !(await samaKunci(k, env.ADMIN_KEY))) return json({ error: "Kunci salah" }, 403);
    return json({ users: await daftarPengguna(env) });
  }
  if (p === "/api/admin/status" && request.method === "POST") {
    const k = request.headers.get("X-Admin-Key") || "";
    if (!env.ADMIN_KEY || !(await samaKunci(k, env.ADMIN_KEY))) return json({ error: "Kunci salah" }, 403);
    let b;
    try { b = await request.json(); } catch (e) { return json({ error: "Data tidak sah" }, 400); }
    if (!b || typeof b.uid !== "string" || !["menunggu", "disetujui", "diblokir"].includes(b.status)) return json({ error: "Data tidak sah" }, 400);
    await dompet(env, b.uid).aturStatus(b.status);
    return json({ ok: true });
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
