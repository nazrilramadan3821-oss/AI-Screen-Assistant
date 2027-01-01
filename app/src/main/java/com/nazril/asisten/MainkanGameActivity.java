package com.nazril.asisten;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;

/**
 * Memainkan game kiriman pengguna lain. Sengaja memakai WebView TERPISAH tanpa jembatan "Android"
 * (token login, berkas, GitHub, dll.), dengan asal (origin) sendiri sehingga penyimpanan lokalnya
 * tidak bercampur dengan aplikasi. Jangan menambahkan addJavascriptInterface di sini.
 *
 * Papan skor: game cukup mencetak console.log("NIKO_SKOR:123"). Aplikasi hanya membaca baris
 * konsol itu (angka bulat saja), tanpa jembatan apa pun ke game. Skor tertinggi sesi ini disimpan
 * di skorTerbaik, lalu diambil MainActivity setelah game ditutup.
 */
public class MainkanGameActivity extends Activity {
  static final String EXTRA_BERKAS = "berkas";
  static final String EXTRA_JUDUL = "judul";
  /** true: berkas ada di penyimpanan tetap (game yang dipasang ke layar utama) dan tidak dihapus setelah dibuka. */
  static final String EXTRA_TETAP = "tetap";
  /** true: layar penuh tanpa bilah judul (dibuka dari ikon EPICREST). */
  static final String EXTRA_POLOS = "polos";
  /** Skor tertinggi yang dilaporkan game pada sesi bermain terakhir; -1 kalau tidak ada. */
  static volatile long skorTerbaik = -1;
  private static final java.util.regex.Pattern POLA_SKOR = java.util.regex.Pattern.compile("^NIKO_SKOR:(\\d{1,10})$");
  private static final String ASAL = "https://game.niko-komunitas.invalid/";
  private WebView web;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    String judul = getIntent().getStringExtra(EXTRA_JUDUL);
    String html = baca(getIntent().getStringExtra(EXTRA_BERKAS));
    if (html == null) { finish(); return; }
    skorTerbaik = -1;
    if (ApkGame.game3d(html)) setRequestedOrientation(android.content.pm.ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);

    LinearLayout root = new LinearLayout(this);
    root.setOrientation(LinearLayout.VERTICAL);
    root.setBackgroundColor(Color.BLACK);

    LinearLayout bar = new LinearLayout(this);
    bar.setOrientation(LinearLayout.HORIZONTAL);
    bar.setGravity(Gravity.CENTER_VERTICAL);
    bar.setBackgroundColor(Color.parseColor("#141a2c"));
    int p = (int) (10 * getResources().getDisplayMetrics().density);
    bar.setPadding(p, p, p, p);
    TextView tutup = new TextView(this);
    tutup.setText("✕ Tutup");
    tutup.setTextColor(Color.WHITE);
    tutup.setTextSize(15);
    tutup.setPadding(p, p / 2, p * 2, p / 2);
    tutup.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { finish(); } });
    TextView nama = new TextView(this);
    nama.setText(judul == null ? "Game komunitas" : judul);
    nama.setTextColor(Color.parseColor("#c9d4f0"));
    nama.setTextSize(14);
    nama.setSingleLine(true);
    nama.setEllipsize(android.text.TextUtils.TruncateAt.END);
    bar.addView(tutup);
    bar.addView(nama, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
    final boolean polos = getIntent().getBooleanExtra(EXTRA_POLOS, false);
    if (!polos) root.addView(bar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
    else layarPenuh();

    web = new WebView(this);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    s.setAllowFileAccessFromFileURLs(false);
    s.setAllowUniversalAccessFromFileURLs(false);
    s.setGeolocationEnabled(false);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    s.setSupportMultipleWindows(false);
    final boolean bolehMic = ApkGame.game3d(html);
    web.setWebChromeClient(new WebChromeClient() {
      // On mic mabar: hanya mikrofon, hanya game 3D, dan pemain selalu ditanya dulu.
      @Override public void onPermissionRequest(final PermissionRequest req) {
        runOnUiThread(new Runnable() { public void run() { tanyaMic(req, bolehMic); } });
      }
      @Override public boolean onConsoleMessage(ConsoleMessage m) {
        try {
          java.util.regex.Matcher x = POLA_SKOR.matcher(m.message() == null ? "" : m.message().trim());
          if (x.matches()) { long n = Long.parseLong(x.group(1)); if (n > skorTerbaik) skorTerbaik = n; }
        } catch (Exception e) { }
        return true;
      }
    });
    web.setWebViewClient(new WebViewClient() {
      // Game tidak boleh membawa pemain ke halaman lain.
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
      // Three.js disajikan dari aset aplikasi: game 3D jalan tanpa internet dan tidak bergantung pada CDN.
      @Override public android.webkit.WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
        try {
          String u = r.getUrl().toString();
          if (u.startsWith(ASAL + "suara/") && u.matches(".*/suara/[a-z0-9-]+\\.mp3"))   // suara bawaan game
            return new android.webkit.WebResourceResponse("audio/mpeg", null, getAssets().open("niko-game3d/" + u.substring(ASAL.length())));
          if (java.util.regex.Pattern.compile("(?i)/three(\\.min)?\\.js([?#].*)?$").matcher(r.getUrl().toString()).find())
            return new android.webkit.WebResourceResponse("application/javascript", "utf-8", getAssets().open("three.min.js"));
        } catch (Exception ignored) { }
        return null;
      }
    });
    root.addView(web, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
    setContentView(root);
    web.loadDataWithBaseURL(ASAL, html, "text/html", "utf-8", null);
  }

  @SuppressWarnings("deprecation")
  private void layarPenuh() {
    getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
  }

  @Override public void onWindowFocusChanged(boolean fokus) {
    super.onWindowFocusChanged(fokus);
    if (fokus && getIntent().getBooleanExtra(EXTRA_POLOS, false)) layarPenuh();
  }

  private static final int KODE_MIC = 71;
  private PermissionRequest mintaMic;
  private boolean micDiizinkan;

  private void tanyaMic(final PermissionRequest req, boolean boleh) {
    String[] r = req.getResources();
    String asal = req.getOrigin() == null ? "" : req.getOrigin().toString();
    if (!boleh || mintaMic != null || r.length != 1 || !PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r[0]) || asal.length() == 0 || !ASAL.startsWith(asal)) { req.deny(); return; }
    mintaMic = req;
    if (micDiizinkan) { lanjutMic(); return; }
    new AlertDialog.Builder(this)
      .setTitle("Nyalakan mic?")
      .setMessage("Game ini meminta mikrofon untuk ngobrol saat mabar. Suaramu dikirim ke pemain di dekatmu.")
      .setPositiveButton("Izinkan", new DialogInterface.OnClickListener() { public void onClick(DialogInterface d, int w) { micDiizinkan = true; lanjutMic(); } })
      .setNegativeButton("Tolak", new DialogInterface.OnClickListener() { public void onClick(DialogInterface d, int w) { selesaiMic(false); } })
      .setOnCancelListener(new DialogInterface.OnCancelListener() { public void onCancel(DialogInterface d) { selesaiMic(false); } })
      .show();
  }

  private void lanjutMic() {
    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) selesaiMic(true);
    else requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, KODE_MIC);
  }

  private void selesaiMic(boolean ya) {
    PermissionRequest req = mintaMic;
    mintaMic = null;
    if (req == null || web == null) return;
    if (ya) req.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE}); else req.deny();
  }

  @Override public void onRequestPermissionsResult(int kode, String[] izin, int[] hasil) {
    if (kode == KODE_MIC) selesaiMic(hasil.length > 0 && hasil[0] == PackageManager.PERMISSION_GRANTED);
  }

  private String baca(String nama) {
    if (nama == null || nama.contains("/") || nama.contains("..")) return null;
    try {
      boolean tetap = getIntent().getBooleanExtra(EXTRA_TETAP, false);
      File f = tetap ? new File(new File(getFilesDir(), "game-terpasang"), nama) : new File(getCacheDir(), nama);
      if (!f.isFile() || f.length() > 31000000) return null;   // 10 juta karakter bisa sampai ~30 MB UTF-8
      InputStream in = new FileInputStream(f);
      ByteArrayOutputStream o = new ByteArrayOutputStream();
      byte[] buf = new byte[8192]; int n;
      while ((n = in.read(buf)) > 0) o.write(buf, 0, n);
      in.close();
      if (!tetap) f.delete();
      return o.toString("UTF-8");
    } catch (Exception e) { return null; }
  }

  @Override protected void onPause() { super.onPause(); if (web != null) web.onPause(); }
  @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
  @Override protected void onDestroy() {
    if (web != null) { web.loadUrl("about:blank"); web.destroy(); web = null; }
    super.onDestroy();
  }
}
