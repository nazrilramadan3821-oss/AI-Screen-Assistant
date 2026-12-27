package com.nazril.asisten;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

/**
 * Proxy CONNECT lokal (127.0.0.1). Hanya menyambungkan jalur; enkripsi TLS tetap
 * langsung antara aplikasi dan Cloudflare, proxy ini tidak bisa membaca isinya.
 */
final class NikoProxy {
    private static final int BATAS_SAMBUNG_MS = 7000;
    private static final int BATAS_DIAM_MS = 300000;

    private final ExecutorService pool = Executors.newCachedThreadPool(r -> {
        Thread t = new Thread(r, "niko-proxy");
        t.setDaemon(true);
        return t;
    });
    private ServerSocket server;

    synchronized int start() throws IOException {
        if (server != null && !server.isClosed()) return server.getLocalPort();
        final ServerSocket s = new ServerSocket(0, 64, InetAddress.getByAddress(new byte[]{127, 0, 0, 1}));
        server = s;
        Thread t = new Thread(() -> terima(s), "niko-proxy-terima");
        t.setDaemon(true);
        t.start();
        return s.getLocalPort();
    }

    private void terima(ServerSocket s) {
        while (!s.isClosed()) {
            try {
                final Socket k = s.accept();
                pool.execute(() -> layani(k));
            } catch (IOException e) {
                if (s.isClosed()) return;
                try { Thread.sleep(200); } catch (InterruptedException ignored) {}
            }
        }
    }

    private void layani(Socket klien) {
        Socket jauh = null;
        try {
            klien.setSoTimeout(15000);
            klien.setTcpNoDelay(true);
            InputStream in = klien.getInputStream();
            String awal = bacaBaris(in);
            String h;
            while ((h = bacaBaris(in)) != null && !h.isEmpty()) { /* buang header */ }
            if (awal == null || !awal.regionMatches(true, 0, "CONNECT ", 0, 8)) {
                kirim(klien, "HTTP/1.1 405 Method Not Allowed\r\nConnection: close\r\n\r\n");
                return;
            }
            String tujuan = awal.substring(8).trim();
            int spasi = tujuan.indexOf(' ');
            if (spasi > 0) tujuan = tujuan.substring(0, spasi);
            int titik2 = tujuan.lastIndexOf(':');
            String host = titik2 > 0 ? tujuan.substring(0, titik2) : tujuan;
            int port = titik2 > 0 ? Integer.parseInt(tujuan.substring(titik2 + 1)) : 443;
            if (host.startsWith("[") && host.endsWith("]")) host = host.substring(1, host.length() - 1);

            // hanya untuk host milik sendiri (workers.dev, pages.dev) di port 443; selain itu ditolak
            if (port != 443 || !NikoDns.milikSendiri(host) && !NikoDns.unduhanGitHub(host)) {
                kirim(klien, "HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
                return;
            }
            jauh = sambung(host, port);
            if (jauh == null) {
                kirim(klien, "HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n");
                return;
            }
            kirim(klien, "HTTP/1.1 200 Connection Established\r\n\r\n");
            klien.setSoTimeout(BATAS_DIAM_MS);
            final Socket a = klien;
            final Socket b = jauh;
            Future<?> f = pool.submit(() -> salin(a, b));
            salin(b, a);
            try { f.get(); } catch (Exception ignored) {}
        } catch (Exception e) {
            // sambungan putus atau permintaan aneh: abaikan
        } finally {
            tutup(klien);
            tutup(jauh);
        }
    }

    private Socket sambung(String host, int port) {
        for (int ulang = 0; ulang < 2; ulang++) {
            List<InetAddress> daftar = NikoDns.unduhanGitHub(host) ? NikoDns.doh(host) : NikoDns.cari(host);
            if (daftar.isEmpty()) daftar = NikoDns.cari(host);
            int dicoba = 0;
            for (InetAddress a : daftar) {
                if (dicoba++ >= 4) break;
                Socket s = new Socket();
                try {
                    s.connect(new InetSocketAddress(a, port), BATAS_SAMBUNG_MS);
                    s.setTcpNoDelay(true);
                    s.setSoTimeout(BATAS_DIAM_MS);
                    return s;
                } catch (IOException e) {
                    tutup(s);
                }
            }
            if (!NikoDns.milikSendiri(host)) break;
            NikoDns.lupakan(host);
        }
        return null;
    }

    private static void salin(Socket dari, Socket ke) {
        byte[] buf = new byte[16 * 1024];
        try {
            InputStream in = dari.getInputStream();
            OutputStream out = ke.getOutputStream();
            int n;
            while ((n = in.read(buf)) != -1) {
                out.write(buf, 0, n);
                out.flush();
            }
            try { ke.shutdownOutput(); } catch (IOException ignored) {}
        } catch (IOException e) {
            tutup(dari);
            tutup(ke);
        }
    }

    private static String bacaBaris(InputStream in) throws IOException {
        StringBuilder sb = new StringBuilder();
        int c;
        while ((c = in.read()) != -1) {
            if (c == '\n') break;
            if (c != '\r') sb.append((char) c);
            if (sb.length() > 8192) throw new IOException("baris terlalu panjang");
        }
        if (c == -1 && sb.length() == 0) return null;
        return sb.toString();
    }

    private static void kirim(Socket s, String teks) throws IOException {
        OutputStream o = s.getOutputStream();
        o.write(teks.getBytes(StandardCharsets.ISO_8859_1));
        o.flush();
    }

    private static void tutup(Socket s) {
        if (s == null) return;
        try { s.close(); } catch (IOException ignored) {}
    }
}
