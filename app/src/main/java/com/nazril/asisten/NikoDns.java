package com.nazril.asisten;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.Proxy;
import java.net.URL;
import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** Pencari IP lewat DNS-over-HTTPS (Cloudflare/Google, dipanggil pakai alamat IP, bukan nama). */
final class NikoDns {
    private NikoDns() {}

    /** Host milik sendiri. Kalau nanti pakai domain pribadi, tambahkan di sini, contoh ".namadomain.com". */
    private static final String[] AKHIRAN_SENDIRI = {".workers.dev", ".pages.dev"};

    private static final String[] ENDPOINT = {
        "https://1.1.1.1/dns-query?name=%s&type=%s",
        "https://8.8.8.8/resolve?name=%s&type=%s",
        "https://1.0.0.1/dns-query?name=%s&type=%s",
        "https://8.8.4.4/resolve?name=%s&type=%s"
    };

    private static final class Isi {
        final List<InetAddress> alamat;
        final long habis;
        Isi(List<InetAddress> a, long h) { alamat = a; habis = h; }
    }

    private static final Map<String, Isi> CACHE = new ConcurrentHashMap<>();

    static boolean milikSendiri(String host) {
        if (host == null) return false;
        String h = host.toLowerCase(Locale.ROOT);
        for (String a : AKHIRAN_SENDIRI) if (h.endsWith(a)) return true;
        return false;
    }

    /** Tempat APK game disimpan; diizinkan lewat proxy lokal sebagai jalur cadangan unduhan. */
    static boolean unduhanGitHub(String host) {
        if (host == null) return false;
        String h = host.toLowerCase(Locale.ROOT);
        return h.equals("github.com") || h.endsWith(".githubusercontent.com");
    }

    static boolean literalIp(String s) {
        if (s == null || s.isEmpty()) return false;
        if (s.indexOf(':') >= 0) return s.matches("[0-9a-fA-F:.]+");
        return s.matches("\\d{1,3}(\\.\\d{1,3}){3}");
    }

    static void lupakan(String host) {
        if (host != null) CACHE.remove(host);
    }

    /** Host milik sendiri: DoH dulu. Host lain: DNS sistem dulu, DoH kalau gagal. */
    static List<InetAddress> cari(String host) {
        if (host == null) return Collections.emptyList();
        if (literalIp(host)) {
            try { return Collections.singletonList(InetAddress.getByName(host)); }
            catch (Exception e) { return Collections.emptyList(); }
        }
        if (milikSendiri(host)) {
            List<InetAddress> d = doh(host);
            if (!d.isEmpty()) return d;
            return sistem(host);
        }
        List<InetAddress> s = sistem(host);
        if (!s.isEmpty()) return s;
        return doh(host);
    }

    private static List<InetAddress> sistem(String host) {
        try {
            List<InetAddress> hasil = new ArrayList<>();
            Collections.addAll(hasil, InetAddress.getAllByName(host));
            return hasil;
        } catch (Exception e) {
            return Collections.emptyList();
        }
    }

    static List<InetAddress> doh(String host) {
        if (host == null) return Collections.emptyList();
        Isi c = CACHE.get(host);
        if (c != null && c.habis > System.currentTimeMillis()) return c.alamat;
        long mulai = System.currentTimeMillis();
        for (String ep : ENDPOINT) {
            if (System.currentTimeMillis() - mulai > 9000) break;
            Isi a = tanya(ep, host, "A");
            if (a == null) continue;
            if (a.alamat.isEmpty()) {
                Isi v6 = tanya(ep, host, "AAAA");
                if (v6 != null) a = v6;
            }
            if (!a.alamat.isEmpty()) {
                CACHE.put(host, a);
                return a.alamat;
            }
            break;
        }
        return Collections.emptyList();
    }

    private static Isi tanya(String ep, String host, String tipe) {
        HttpURLConnection c = null;
        try {
            String u = String.format(Locale.US, ep, URLEncoder.encode(host, "UTF-8"), tipe);
            c = (HttpURLConnection) new URL(u).openConnection(Proxy.NO_PROXY);
            c.setConnectTimeout(2500);
            c.setReadTimeout(3500);
            c.setRequestProperty("Accept", "application/dns-json");
            if (c.getResponseCode() != 200) return null;
            JSONObject j = new JSONObject(bacaSemua(c.getInputStream()));
            JSONArray jawab = j.optJSONArray("Answer");
            List<InetAddress> hasil = new ArrayList<>();
            int ttl = 300;
            if (jawab != null) {
                for (int i = 0; i < jawab.length(); i++) {
                    JSONObject r = jawab.getJSONObject(i);
                    int jenis = r.optInt("type");
                    if (jenis != 1 && jenis != 28) continue;
                    String data = r.optString("data", "");
                    if (!literalIp(data)) continue;
                    hasil.add(InetAddress.getByName(data));
                    ttl = Math.min(ttl, Math.max(30, r.optInt("TTL", 300)));
                }
            }
            return new Isi(hasil, System.currentTimeMillis() + ttl * 1000L);
        } catch (Exception e) {
            return null;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    private static String bacaSemua(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        int n;
        while ((n = in.read(buf)) != -1) {
            out.write(buf, 0, n);
            if (out.size() > 65536) break;
        }
        return out.toString("UTF-8");
    }
}
