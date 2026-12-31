// Alamat cadangan server game: meneruskan permintaan game ke niko-gemini (termasuk WebSocket mabar).
export default {
  fetch(request, env) {
    const p = new URL(request.url).pathname;
    if (p.startsWith("/api/ruang/") || p === "/api/pasar" || p === "/api/papan") return env.SRV.fetch(request);
    return new Response("EPICREST", { status: 200 });
  }
};
