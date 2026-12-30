// Pasar pemain: logika murni (tanpa Cloudflare) supaya bisa diuji di Node.
// d = { n: nomor berikut, l: [dagangan], k: { token: koin hasil jualan yang belum diambil } }
export const UMUR = 7 * 24 * 3600 * 1000, MAKS_SAYA = 10, MAKS_SEMUA = 300;
const lihat = (x) => ({ id: x.id, nama: x.nama, item: x.item, jml: x.jml, harga: x.harga });
export function pasar(d, b, kini) {
  d.l = d.l || []; d.k = d.k || {}; d.n = d.n || 1;
  const token = String((b && b.token) || "");
  if (!/^[a-z0-9]{16,40}$/.test(token)) return { galat: "Token tidak sah" };
  if (b.aksi === "jual") {
    const item = String(b.item || ""), jml = b.jml | 0, harga = b.harga | 0;
    if (!/^[\w-]{1,40}$/.test(item) || jml < 1 || jml > 99 || harga < 1 || harga > 1000000) return { galat: "Data jualan tidak sah" };
    if (d.l.filter((x) => x.token === token).length >= MAKS_SAYA) return { galat: "Maksimal " + MAKS_SAYA + " jualan" };
    if (d.l.length >= MAKS_SEMUA) return { galat: "Pasar sedang penuh" };
    d.l.push({ id: d.n++, token, nama: String(b.nama || "Pemain").replace(/[<>]/g, "").slice(0, 16), item, jml, harga, w: kini });
  } else if (b.aksi === "beli" || b.aksi === "batal") {
    const i = d.l.findIndex((x) => x.id === (b.id | 0)), x = d.l[i];
    if (!x) return { galat: "Barang sudah tidak ada" };
    if (b.aksi === "batal" && x.token !== token) return { galat: "Bukan jualanmu" };
    if (b.aksi === "beli") {
      if (x.token === token) return { galat: "Itu jualanmu sendiri" };
      if (x.harga !== (b.harga | 0) || kini - x.w > UMUR) return { galat: "Barang sudah tidak ada" };
      d.k[x.token] = (d.k[x.token] || 0) + x.harga;
    }
    d.l.splice(i, 1);
    return { barang: lihat(x), ubah: true };
  } else if (b.aksi === "ambil") {
    const koin = d.k[token] || 0; delete d.k[token];
    return { koin, ubah: koin > 0 };
  } else if (b.aksi !== "lihat") return { galat: "Aksi tidak dikenal" };
  return {
    ubah: b.aksi === "jual", koin: d.k[token] || 0,
    saya: d.l.filter((x) => x.token === token).map((x) => ({ ...lihat(x), habis: kini - x.w > UMUR })),
    l: d.l.filter((x) => x.token !== token && kini - x.w <= UMUR).slice(-80).reverse().map(lihat),
  };
}
