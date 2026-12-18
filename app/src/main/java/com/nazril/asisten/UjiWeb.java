package com.nazril.asisten;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.webkit.ConsoleMessage;
import android.webkit.JsPromptResult;
import android.webkit.JsResult;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * Mencoba halaman web buatan AI di WebView tanpa internet: menangkap error JavaScript, mengukur letak semua tombol
 * (viewport 360x640), lalu mengklik semuanya sekali dan melihat apakah ada error atau perubahan teks.
 * Hasilnya berupa laporan teks untuk dinilai AI. null = halaman tidak bisa diuji di sini.
 */
final class UjiWeb {
  private UjiWeb() {}

  private static final String JS = "(function(){var o={err:[],el:[],w:document.documentElement.scrollWidth,h:document.documentElement.scrollHeight};"
    + "var L=[].slice.call(document.querySelectorAll('button,a,input,select,textarea,[onclick],[role=button]')).slice(0,80);"
    + "function nm(e){return String(e.innerText||e.value||e.id||e.getAttribute('aria-label')||e.tagName).replace(/\\s+/g,' ').trim().slice(0,14)}"
    + "L.forEach(function(e){var r=e.getBoundingClientRect();o.el.push([nm(e),Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)])});"
    + "function tx(){return String(document.body?document.body.innerText:'').replace(/\\s+/g,' ').slice(0,240)}"
    + "o.sebelum=tx();"
    + "L.forEach(function(e){try{var h=e.getAttribute('href');if(e.tagName==='A'&&h&&h.charAt(0)!=='#')return;if(e.tagName==='INPUT'||e.tagName==='SELECT'||e.tagName==='TEXTAREA')return;e.click()}catch(x){o.err.push('klik \"'+nm(e)+'\": '+x.message)}});"
    + "o.sesudah=tx();return JSON.stringify(o)})()";

  /** Memeriksa sintaks JavaScript lewat WebView. "OK", pesan error, atau null kalau tidak bisa diperiksa. */
  static String sintaksJs(final Context c, final String src) {
    final String[] hasil = {null};
    final CountDownLatch kunci = new CountDownLatch(1);
    final Handler h = new Handler(Looper.getMainLooper());
    final WebView[] wv = {null};
    h.post(() -> {
      try {
        final WebView w = new WebView(c.getApplicationContext());
        wv[0] = w;
        w.getSettings().setJavaScriptEnabled(true);
        w.getSettings().setBlockNetworkLoads(true);
        w.setWebViewClient(new WebViewClient() {
          @Override public void onPageFinished(WebView v, String u) {
            String js = "(function(){try{new Function(" + JSONObject.quote(src) + ");return 'OK'}catch(e){return String(e.message)}})()";
            v.evaluateJavascript(js, val -> { hasil[0] = val; kunci.countDown(); });
          }
        });
        w.loadDataWithBaseURL("https://uji.invalid/", "<html></html>", "text/html", "utf-8", null);
      } catch (Throwable e) { kunci.countDown(); }
    });
    try { kunci.await(10, TimeUnit.SECONDS); } catch (InterruptedException ignored) {}
    h.post(() -> { try { if (wv[0] != null) wv[0].destroy(); } catch (Throwable ignored) {} });
    if (hasil[0] == null || hasil[0].equals("null")) return null;
    try { return new JSONArray("[" + hasil[0] + "]").getString(0); } catch (Exception e) { return null; }
  }

  /** Error JavaScript yang pasti merusak halaman, diambil dari laporan uji(); null kalau bersih. Error jaringan (uji berjalan tanpa internet) diabaikan. */
  static String kesalahanKeras(String laporan) {
    if (laporan == null) return null;
    StringBuilder r = new StringBuilder();
    boolean kumpul = false;
    for (String baris : laporan.split("\n")) {
      String t = baris.trim();
      if (t.startsWith("Error JavaScript di konsol:") || t.startsWith("Error saat semua tombol diklik sekali:")) {
        kumpul = true;
        String sisa = t.substring(t.indexOf(':') + 1).trim();
        if (!sisa.isEmpty() && !sisa.equals("tidak ada")) r.append(sisa).append('\n');
        else if (sisa.equals("tidak ada")) kumpul = false;
        continue;
      }
      if (t.startsWith("Teks halaman") || t.startsWith("Viewport") || t.startsWith("Error saat")) { kumpul = false; continue; }
      if (kumpul && !t.isEmpty()) {
        String k = t.toLowerCase();
        if (k.contains("failed to load resource") || k.contains("net::err") || k.contains("favicon") || k.contains("resizeobserver")) continue;
        r.append(t).append('\n');
      }
    }
    String hasil = r.toString().trim();
    return hasil.isEmpty() ? null : (hasil.length() > 1200 ? hasil.substring(0, 1200) : hasil);
  }

  static String uji(final Context c, final String html) {
    final String[] hasil = {null};
    final CountDownLatch kunci = new CountDownLatch(1);
    final StringBuilder konsol = new StringBuilder();
    final Handler h = new Handler(Looper.getMainLooper());
    final WebView[] wv = {null};
    h.post(() -> {
      try {
        final WebView w = new WebView(c.getApplicationContext());
        wv[0] = w;
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setBlockNetworkLoads(true);
        float d = c.getResources().getDisplayMetrics().density;
        int lw = (int) (360 * d), lh = (int) (640 * d);
        w.measure(View.MeasureSpec.makeMeasureSpec(lw, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(lh, View.MeasureSpec.EXACTLY));
        w.layout(0, 0, lw, lh);
        w.setWebChromeClient(new WebChromeClient() {
          @Override public boolean onConsoleMessage(ConsoleMessage m) {
            if (m.messageLevel() == ConsoleMessage.MessageLevel.ERROR && konsol.length() < 1500)
              konsol.append("baris ").append(m.lineNumber()).append(": ").append(m.message()).append('\n');
            return true;
          }
          @Override public boolean onJsAlert(WebView v, String u, String msg, JsResult r) { r.cancel(); return true; }
          @Override public boolean onJsConfirm(WebView v, String u, String msg, JsResult r) { r.cancel(); return true; }
          @Override public boolean onJsPrompt(WebView v, String u, String msg, String def, JsPromptResult r) { r.cancel(); return true; }
        });
        w.setWebViewClient(new WebViewClient() {
          @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
          @Override public void onPageFinished(final WebView v, String u) {
            h.postDelayed(() -> v.evaluateJavascript(JS, val -> { hasil[0] = val; kunci.countDown(); }), 500);
          }
        });
        w.loadDataWithBaseURL("https://uji.invalid/", html, "text/html", "utf-8", null);
      } catch (Throwable e) { kunci.countDown(); }
    });
    try { kunci.await(20, TimeUnit.SECONDS); } catch (InterruptedException ignored) {}
    h.post(() -> { try { if (wv[0] != null) wv[0].destroy(); } catch (Throwable ignored) {} });
    if (hasil[0] == null || hasil[0].equals("null")) return null;
    try {
      String isi = new JSONArray("[" + hasil[0] + "]").getString(0);
      JSONObject o = new JSONObject(isi);
      StringBuilder r = new StringBuilder();
      r.append("Viewport 360x640. Ukuran dokumen: ").append(o.optInt("w")).append('x').append(o.optInt("h")).append(".\n");
      String ek = konsol.toString().trim();
      r.append("Error JavaScript di konsol: ").append(ek.isEmpty() ? "tidak ada" : "\n" + ek).append('\n');
      JSONArray er = o.optJSONArray("err");
      StringBuilder es = new StringBuilder();
      for (int i = 0; er != null && i < er.length() && i < 6; i++) es.append(er.getString(i)).append('\n');
      r.append("Error saat semua tombol diklik sekali: ").append(es.length() == 0 ? "tidak ada" : "\n" + es.toString().trim()).append('\n');
      r.append("Teks halaman sebelum klik: ").append(o.optString("sebelum")).append('\n');
      r.append("Teks halaman sesudah klik semua tombol: ").append(o.optString("sesudah")).append('\n');
      JSONArray el = o.optJSONArray("el");
      if (el == null || el.length() == 0) r.append("Tidak ada tombol atau elemen interaktif.\n");
      else {
        boolean ukur = false;
        List<int[]> idx = new ArrayList<>();
        for (int i = 0; i < el.length(); i++) {
          JSONArray a = el.getJSONArray(i);
          if (a.getInt(3) > 0 || a.getInt(4) > 0) ukur = true;
          idx.add(new int[]{i, a.getInt(2), a.getInt(1)});
        }
        if (!ukur) r.append("Letak elemen tidak bisa diukur di sini (semua berukuran 0), jadi tata letak tidak ikut dinilai.\n");
        else {
          Collections.sort(idx, (x, y) -> Math.abs(x[1] - y[1]) < 10 ? Integer.compare(x[2], y[2]) : Integer.compare(x[1], y[1]));
          r.append("Tata letak elemen interaktif per baris, dari atas ke bawah (teks(x,lebarxtinggi)):\n");
          int barisY = Integer.MIN_VALUE;
          StringBuilder b = new StringBuilder();
          for (int[] k : idx) {
            JSONArray a = el.getJSONArray(k[0]);
            if (Math.abs(a.getInt(2) - barisY) >= 10) {
              if (b.length() > 0) r.append(b).append('\n');
              b.setLength(0);
              b.append("y=").append(a.getInt(2)).append(": ");
              barisY = a.getInt(2);
            }
            b.append(a.getString(0)).append('(').append(a.getInt(1)).append(',').append(a.getInt(3)).append('x').append(a.getInt(4)).append(") ");
          }
          if (b.length() > 0) r.append(b).append('\n');
        }
      }
      return r.toString();
    } catch (Exception e) { return null; }
  }
}
