package niko.game;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.graphics.Color;
import android.os.Bundle;
import android.content.SharedPreferences;
import android.widget.Toast;
import org.json.JSONObject;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;

/** EPICREST sebagai aplikasi sendiri: layar penuh, tanpa jembatan ke Android. Server mabar sama dengan versi di dalam AI Screen Assistant. */
public class MainActivity extends Activity {
  private WebView web;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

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
          String u = r.getUrl().toString();
          if (u.startsWith(ASAL + "suara/") && u.matches(".*/suara/[a-z0-9-]+[.]mp3"))
            return new WebResourceResponse("audio/mpeg", null, getAssets().open("niko-game3d/" + u.substring(ASAL.length())));
          if (java.util.regex.Pattern.compile("(?i)/three(\\.min)?\\.js([?#].*)?$").matcher(r.getUrl().toString()).find())
            return new WebResourceResponse("application/javascript", "utf-8", getAssets().open("three.min.js"));
        } catch (Exception ignored) { }
        return null;
      }
    });
    setContentView(web);
    tawarkanPindah();
  }

  private static final String ASISTEN = "com.nazril.asisten";
  private static final int KODE_PINDAH = 72;

  private void mulaiGame(String dataLama) {
    try {
      String html = baca("niko-game3d/index.html");
      for (String n : new String[]{"game-config.js", "naga-ss.js", "ui-epicrest.js", "niko-rpg.js"}) {
        String js = baca(n.equals("game-config.js") ? "epicrest-config.js" : "niko-game3d/" + n);
        html = html.replace("<script src=\"" + n + "\"></script>", "<script>" + js.replace("</script", "<\\/script") + "</script>");
      }
      if (dataLama != null) {
        // ditulis sekali, sebelum game membaca simpanannya
        String isi = JSONObject.quote(dataLama).replace("</", "<\\/");
        String tulis = "<script>(function(){try{if(localStorage.getItem('epicrest-sudah-pindah'))return;var d=JSON.parse(" + isi
            + ");for(var k in d)localStorage.setItem(k,d[k]);localStorage.setItem('epicrest-sudah-pindah','1');}catch(e){}})();</script>";
        html = html.replaceFirst("<script", java.util.regex.Matcher.quoteReplacement(tulis) + "<script");
      }
      web.loadDataWithBaseURL(ASAL, html, "text/html", "utf-8", null);
    } catch (Exception e) {
      Toast.makeText(this, "EPICREST gagal dibuka: " + e.getMessage(), Toast.LENGTH_LONG).show();
      finish();
    }
  }

  /** Saat pertama dibuka: tawarkan membawa data main dari AI Screen Assistant. */
  private void tawarkanPindah() {
    final SharedPreferences p = getSharedPreferences("epicrest", MODE_PRIVATE);
    boolean adaAsisten;
    try { getPackageManager().getPackageInfo(ASISTEN, 0); adaAsisten = true; } catch (Exception e) { adaAsisten = false; }
    if (p.getBoolean("pindahSelesai", false) || !adaAsisten) { mulaiGame(null); return; }
    final Intent minta = new Intent().setClassName(ASISTEN, ASISTEN + ".PindahDataActivity");
    final boolean bisa = minta.resolveActivity(getPackageManager()) != null;
    AlertDialog.Builder d = new AlertDialog.Builder(this).setTitle("Bawa data main lama?").setCancelable(false);
    if (bisa) d.setMessage("Level, barang, dan karaktermu di AI Screen Assistant bisa disalin ke sini. Data di sana tidak dihapus.")
        .setPositiveButton("Salin data", new DialogInterface.OnClickListener() { public void onClick(DialogInterface x, int w) {
          try { startActivityForResult(minta, KODE_PINDAH); } catch (Exception e) { mulaiGame(null); } } })
        .setNegativeButton("Mulai baru", new DialogInterface.OnClickListener() { public void onClick(DialogInterface x, int w) {
          p.edit().putBoolean("pindahSelesai", true).apply(); mulaiGame(null); } });
    else d.setMessage("Data lama hanya bisa disalin kalau AI Screen Assistant diperbarui sekali. Kalau mulai baru, data lama tetap ada di sana tapi tidak ikut ke sini.")
        .setPositiveButton("Perbarui dulu", new DialogInterface.OnClickListener() { public void onClick(DialogInterface x, int w) { finish(); } })
        .setNegativeButton("Mulai baru", new DialogInterface.OnClickListener() { public void onClick(DialogInterface x, int w) {
          p.edit().putBoolean("pindahSelesai", true).apply(); mulaiGame(null); } });
    d.show();
  }

  @Override protected void onActivityResult(int kode, int hasil, Intent i) {
    super.onActivityResult(kode, hasil, i);
    if (kode != KODE_PINDAH) return;
    String data = hasil == RESULT_OK && i != null ? i.getStringExtra("data") : null;
    if (data == null) { tawarkanPindah(); return; }   // dibatalkan: tanya lagi
    getSharedPreferences("epicrest", MODE_PRIVATE).edit().putBoolean("pindahSelesai", true).apply();
    mulaiGame(data);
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
  @Override public void onBackPressed() {
    new AlertDialog.Builder(this).setMessage("Keluar dari EPICREST?")
        .setPositiveButton("Keluar", new DialogInterface.OnClickListener() { public void onClick(DialogInterface d, int w) { finish(); } })
        .setNegativeButton("Batal", null).show();
  }
  @Override protected void onPause() { super.onPause(); if (web != null) web.onPause(); }
  @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
  @Override protected void onDestroy() {
    if (web != null) { web.loadUrl("about:blank"); web.destroy(); web = null; }
    super.onDestroy();
  }
}
