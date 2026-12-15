export default {
  async fetch(req, env) {
    const cors = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    };
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    if (req.method !== "POST") return new Response("NIKO gambar", { headers: cors });
    let potongan = null;
    try {
      const { prompt, bahasa, seed, steps } = await req.json();
      if (!prompt || !prompt.trim() || prompt.length > 1900) {
        return Response.json({ error: "Prompt kosong atau terlalu panjang" }, { status: 400, headers: cors });
      }
      const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      const k = await env.AUTH.pakaiGambar(token);
      if (k.status !== 200) {
        const pesan = k.pesan ? k.pesan : k.status === 429 ? "Kredit gambar hari ini habis. Reset pukul 00.00 WITA." : "Silakan masuk dengan Google dulu.";
        return Response.json({ error: pesan }, { status: k.status, headers: cors });
      }
      potongan = k;
      let inggris = prompt.trim();
      // Prompt dari aplikasi sudah bahasa Inggris (bahasa = "en"): jangan diterjemahkan lagi, nanti isinya rusak.
      if (bahasa !== "en") {
        try {
          const h = await env.AI.run("@cf/meta/m2m100-1.2b", { text: inggris, source_lang: "id", target_lang: "en" });
          if (h.translated_text) inggris = h.translated_text;
        } catch (e) {}
      }
      const langkah = Number.isInteger(steps) ? Math.min(8, Math.max(4, steps)) : 4;
      const masukan = { prompt: inggris, steps: langkah };
      if (Number.isInteger(seed) && seed > 0 && seed < 2147483647) masukan.seed = seed;   // seed sama = tampilan antar gambar lebih mirip
      let out;
      try {
        out = await env.AI.run("@cf/black-forest-labs/flux-1-schnell", masukan);
      } catch (e) {
        if (!masukan.seed) throw e;
        delete masukan.seed;                                   // model menolak seed: ulangi tanpa seed
        out = await env.AI.run("@cf/black-forest-labs/flux-1-schnell", masukan);
      }
      if (!out || !out.image) throw new Error("Gambar tidak dihasilkan");
      return Response.json({ image: out.image }, { headers: cors });
    } catch (e) {
      // Gagal membuat gambar: kredit dikembalikan.
      if (potongan) await env.AUTH.kembalikanGambar(potongan.uid, potongan.hari);
      return Response.json({ error: String(e.message || e) }, { status: 500, headers: cors });
    }
  },
};
