package com.nazril.asisten;

import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Iterator;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Jembatan agar fetch() di halaman web (WebView) ikut memakai DNS cadangan NikoNet.
 * Didaftarkan di MainActivity sebagai "NikoNetJs". Sisi JS ada di assets/niko-net.js.
 *
 * Hanya alamat https://*.nazril-niko.workers.dev yang dilayani, supaya halaman lain
 * tidak bisa memakai jembatan ini untuk mengakses alamat sembarang.
 */
public class NetBridge {

  private static final ExecutorService POOL = Executors.newCachedThreadPool();
  private static final int MAKS_BALASAN = 12 * 1024 * 1024;

  private final WebView web;
  private final ConcurrentHashMap<String, HttpURLConnection> berjalan = new ConcurrentHashMap<>();

  public NetBridge(WebView w) {
    this.web = w;
  }

  @JavascriptInterface
  public void kirim(final String id, final String url, final String method, final String headersJson, final String body) {
    POOL.execute(() -> selesai(id, jalankan(id, url, method, headersJson, body)));
  }

  @JavascriptInterface
  public void batal(String id) {
    HttpURLConnection c = berjalan.remove(id);
    if (c != null) {
      try { c.disconnect(); } catch (Exception ignored) {}
    }
  }

  private static boolean diizinkan(String url) {
    try {
      URL u = new URL(url);
      String h = u.getHost().toLowerCase();
      return "https".equals(u.getProtocol())
          && (h.equals("nazril-niko.workers.dev") || h.endsWith(".nazril-niko.workers.dev"));
    } catch (Exception e) {
      return false;
    }
  }

  private String jalankan(String id, String url, String method, String headersJson, String body) {
    JSONObject out = new JSONObject();
    HttpURLConnection c = null;
    try {
      if (!diizinkan(url)) { out.put("error", "alamat tidak diizinkan"); return out.toString(); }
      c = NikoNet.open(url);
      berjalan.put(id, c);
      String m = (method == null || method.isEmpty()) ? "GET" : method.toUpperCase();
      c.setRequestMethod(m);
      c.setConnectTimeout(20000);
      c.setReadTimeout(120000);
      if (headersJson != null && !headersJson.isEmpty()) {
        JSONObject h = new JSONObject(headersJson);
        Iterator<String> it = h.keys();
        while (it.hasNext()) {
          String k = it.next();
          if (k.equalsIgnoreCase("host") || k.equalsIgnoreCase("content-length")) continue;
          c.setRequestProperty(k, h.optString(k));
        }
      }
      if (body != null && !body.isEmpty() && !m.equals("GET") && !m.equals("HEAD")) {
        c.setDoOutput(true);
        byte[] b = body.getBytes("UTF-8");
        c.setFixedLengthStreamingMode(b.length);
        try (OutputStream os = c.getOutputStream()) { os.write(b); }
      }
      int code = c.getResponseCode();
      InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
      ByteArrayOutputStream bo = new ByteArrayOutputStream();
      if (in != null) {
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) {
          bo.write(buf, 0, n);
          if (bo.size() > MAKS_BALASAN) throw new java.io.IOException("balasan terlalu besar");
        }
        in.close();
      }
      JSONObject hs = new JSONObject();
      for (Map.Entry<String, java.util.List<String>> e : c.getHeaderFields().entrySet()) {
        if (e.getKey() == null || e.getValue() == null || e.getValue().isEmpty()) continue;
        String k = e.getKey().toLowerCase();
        if (k.equals("content-type") || k.equals("retry-after")) hs.put(k, e.getValue().get(0));
      }
      out.put("status", code);
      out.put("headers", hs);
      out.put("body", bo.toString("UTF-8"));
    } catch (Exception e) {
      try { out = new JSONObject(); out.put("error", String.valueOf(e.getMessage())); } catch (Exception ignored) {}
    } finally {
      berjalan.remove(id);
      if (c != null) { try { c.disconnect(); } catch (Exception ignored) {} }
    }
    return out.toString();
  }

  private void selesai(String id, String json) {
    final String js = "window.__nikoNetDone&&window.__nikoNetDone(" + JSONObject.quote(id) + "," + JSONObject.quote(json) + ")";
    web.post(() -> web.evaluateJavascript(js, null));
  }
}
