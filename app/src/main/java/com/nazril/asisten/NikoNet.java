package com.nazril.asisten;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.Socket;
import java.net.URL;
import java.net.UnknownHostException;
import java.util.concurrent.ConcurrentHashMap;

import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLSocketFactory;

/**
 * Koneksi HTTP dengan cadangan DNS.
 *
 * Banyak operator/WiFi memblokir atau membelokkan alamat server (workers.dev) lewat DNS bawaan,
 * sehingga aplikasi hanya jalan setelah pengguna mengganti DNS ke 1.1.1.1 atau Google.
 * Kelas ini mencoba DNS bawaan HP dulu. Jika gagal (UnknownHost / alamat diblokir), nama server
 * dicari lewat DNS-over-HTTPS (Cloudflare 1.1.1.1, lalu Google 8.8.8.8) dan koneksi tetap
 * memakai nama asli untuk SNI, pengecekan sertifikat, dan header Host.
 *
 * Pemakaian: ganti  (HttpURLConnection) new URL(u).openConnection()  dengan  NikoNet.open(u).
 */
public final class NikoNet {
  private NikoNet() {}

  private static final long TTL_MS = 5 * 60 * 1000L;
  private static final ConcurrentHashMap<String, Object[]> CACHE = new ConcurrentHashMap<>();

  public static HttpURLConnection open(String url) throws IOException {
    URL u = new URL(url);
    if (!"https".equalsIgnoreCase(u.getProtocol())) return (HttpURLConnection) u.openConnection();
    final String host = u.getHost();

    // 1) Alamat workers.dev sering dibelokkan operator ke IP palsu yang tampak normal.
    //    Untuk alamat itu, DoH didahulukan; DNS bawaan hanya dipakai kalau DoH gagal.
    boolean workers = host.toLowerCase().endsWith(".workers.dev");
    if (!workers) {
      boolean sistemOk = false;
      try {
        InetAddress[] a = InetAddress.getAllByName(host);
        sistemOk = a != null && a.length > 0 && !dicurigai(a[0]);
      } catch (UnknownHostException e) {
        sistemOk = false;
      }
      if (sistemOk) return (HttpURLConnection) u.openConnection();
    }

    // 2) Cadangan: DNS-over-HTTPS.
    String ip = cari(host);
    if (ip == null) return (HttpURLConnection) u.openConnection(); // biarkan gagal seperti semula

    int port = u.getPort() == -1 ? 443 : u.getPort();
    URL lewatIp = new URL("https", ip, port, u.getFile());
    HttpsURLConnection c = (HttpsURLConnection) lewatIp.openConnection();
    c.setSSLSocketFactory(new SniFactory((SSLSocketFactory) SSLSocketFactory.getDefault(), host));
    final javax.net.ssl.HostnameVerifier dasar = HttpsURLConnection.getDefaultHostnameVerifier();
    c.setHostnameVerifier((h, session) -> dasar.verify(host, session));
    c.setRequestProperty("Host", port == 443 ? host : host + ":" + port);
    return c;
  }

  /** Alamat yang hampir pasti hasil pemblokiran (loopback, 0.0.0.0, dll). */
  private static boolean dicurigai(InetAddress a) {
    return a.isAnyLocalAddress() || a.isLoopbackAddress() || a.isSiteLocalAddress() || a.isLinkLocalAddress();
  }

  private static String cari(String host) {
    Object[] hit = CACHE.get(host);
    if (hit != null && System.currentTimeMillis() < (Long) hit[1]) return (String) hit[0];
    String[] penyedia = {
      "https://1.1.1.1/dns-query?name=" + host + "&type=A",
      "https://8.8.8.8/resolve?name=" + host + "&type=A",
      "https://1.0.0.1/dns-query?name=" + host + "&type=A"
    };
    for (String p : penyedia) {
      try {
        String ip = tanyaDoh(p);
        if (ip != null) {
          CACHE.put(host, new Object[]{ip, System.currentTimeMillis() + TTL_MS});
          return ip;
        }
      } catch (Exception ignored) {
      }
    }
    return null;
  }

  private static String tanyaDoh(String alamat) throws Exception {
    HttpURLConnection c = (HttpURLConnection) new URL(alamat).openConnection();
    try {
      c.setConnectTimeout(4000);
      c.setReadTimeout(4000);
      c.setRequestProperty("Accept", "application/dns-json");
      if (c.getResponseCode() != 200) return null;
      InputStream in = c.getInputStream();
      ByteArrayOutputStream bo = new ByteArrayOutputStream();
      byte[] buf = new byte[2048];
      int n;
      while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
      JSONArray ans = new JSONObject(bo.toString("UTF-8")).optJSONArray("Answer");
      if (ans == null) return null;
      for (int i = 0; i < ans.length(); i++) {
        JSONObject r = ans.getJSONObject(i);
        if (r.optInt("type") == 1) { // A record
          String d = r.optString("data");
          if (d.matches("\\d+\\.\\d+\\.\\d+\\.\\d+")) return d;
        }
      }
      return null;
    } finally {
      c.disconnect();
    }
  }

  /** Mengirim nama server asli (bukan IP) sebagai SNI. */
  private static final class SniFactory extends SSLSocketFactory {
    private final SSLSocketFactory d;
    private final String host;

    SniFactory(SSLSocketFactory d, String host) { this.d = d; this.host = host; }

    @Override public Socket createSocket(Socket s, String h, int p, boolean auto) throws IOException {
      return d.createSocket(s, host, p, auto);
    }
    @Override public Socket createSocket(String h, int p) throws IOException { return d.createSocket(host, p); }
    @Override public Socket createSocket(String h, int p, InetAddress la, int lp) throws IOException { return d.createSocket(host, p, la, lp); }
    @Override public Socket createSocket(InetAddress a, int p) throws IOException { return d.createSocket(a, p); }
    @Override public Socket createSocket(InetAddress a, int p, InetAddress la, int lp) throws IOException { return d.createSocket(a, p, la, lp); }
    @Override public String[] getDefaultCipherSuites() { return d.getDefaultCipherSuites(); }
    @Override public String[] getSupportedCipherSuites() { return d.getSupportedCipherSuites(); }
  }
}
