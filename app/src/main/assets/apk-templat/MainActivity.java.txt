package niko.game;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.content.pm.PackageManager;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;

/** Cangkang game buatan NIKO: membuka game dari assets/game.html di layar penuh. Tanpa jembatan ke Android. */
public class MainActivity extends Activity {
  private WebView web;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    String html = baca("game.html");
    if (html == null) { finish(); return; }
    // DNS operator yang memblokir server mabar dilewati, sama seperti di aplikasi asisten
    try { NikoJaringan.mulai(getApplication()); } catch (Throwable ignored) { }
    web = new WebView(this);
    web.setBackgroundColor(Color.BLACK);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    s.setMediaPlaybackRequiresUserGesture(false);
    web.setWebChromeClient(new WebChromeClient() {
      // On mic mabar: hanya mikrofon, hanya halaman game ini, dan pemain selalu ditanya dulu.
      @Override public void onPermissionRequest(final PermissionRequest req) {
        runOnUiThread(new Runnable() { public void run() { tanyaMic(req); } });
      }
    });
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
        try {
          if (java.util.regex.Pattern.compile("(?i)/three(\\.min)?\\.js([?#].*)?$").matcher(r.getUrl().toString()).find())
            return new WebResourceResponse("application/javascript", "utf-8", getAssets().open("three.min.js"));
        } catch (Exception ignored) { }
        return null;
      }
    });
    setContentView(web);
    web.loadDataWithBaseURL(ASAL, html, "text/html", "utf-8", null);
  }

  private static final String ASAL = "https://game.niko-komunitas.invalid/";
  private static final int KODE_MIC = 71;
  private PermissionRequest mintaMic;
  private boolean micDiizinkan;

  private void tanyaMic(final PermissionRequest req) {
    String[] r = req.getResources();
    String asal = req.getOrigin() == null ? "" : req.getOrigin().toString();
    if (mintaMic != null || r.length != 1 || !PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r[0]) || asal.length() == 0 || !ASAL.startsWith(asal)) { req.deny(); return; }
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
    if (checkSelfPermission("android.permission.RECORD_AUDIO") == PackageManager.PERMISSION_GRANTED) selesaiMic(true);
    else requestPermissions(new String[]{"android.permission.RECORD_AUDIO"}, KODE_MIC);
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
    try {
      InputStream in = getAssets().open(nama);
      ByteArrayOutputStream o = new ByteArrayOutputStream();
      byte[] buf = new byte[8192]; int n;
      while ((n = in.read(buf)) > 0) o.write(buf, 0, n);
      in.close();
      return o.toString("UTF-8");
    } catch (Exception e) { return null; }
  }

  @Override public void onWindowFocusChanged(boolean f) {
    super.onWindowFocusChanged(f);
    if (f) getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
  }
  @Override public void onBackPressed() { finish(); }
  @Override protected void onPause() { super.onPause(); if (web != null) web.onPause(); }
  @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
  @Override protected void onDestroy() {
    if (web != null) { web.loadUrl("about:blank"); web.destroy(); web = null; }
    super.onDestroy();
  }
}
