package com.nazril.asisten;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Membuat APK asli dari sebuah game: proyek Android kecil (cangkang WebView + game + logo) diunggah ke repo publik
 * di akun GitHub pengguna, lalu GitHub Actions membangunnya dan menerbitkan APK sebagai Release. Hasilnya link unduh
 * yang bisa dibagikan ke siapa pun. Memakai token GitHub yang sudah tersambung di aplikasi.
 */
final class ApkGame {
  interface Kabar { void tahap(String teks, String link, boolean selesai, boolean galat, int persen); }

  private ApkGame() {}

  /** Sidik pendek untuk nama repo dan paket. */
  static String sidik(String html) {
    return Integer.toHexString(html.hashCode()) + Integer.toHexString(html.length());
  }

  static void jalankan(final Context c, final String judul, final String html, final String logo, final Kabar k) {
    new Thread(() -> {
      try { buat(c, judul, html, logo, k); }
      catch (Exception e) { k.tahap(Pesan.indo(e), "", true, true, 0); }
    }).start();
  }

  /** Game 3D (mesin NikoRPG / three.js) dimainkan mendatar; game lain mengikuti posisi HP. */
  static boolean game3d(String html) {
    return java.util.regex.Pattern.compile("NikoRPG|(?i:three(\\.min)?\\.js)").matcher(html).find();
  }

  private static String templat(Context c, String nama) throws Exception {
    InputStream in = c.getAssets().open("apk-templat/" + nama + ".txt");
    ByteArrayOutputStream o = new ByteArrayOutputStream();
    byte[] b = new byte[8192]; int n;
    while ((n = in.read(b)) > 0) o.write(b, 0, n);
    in.close();
    return o.toString("UTF-8");
  }

  private static String xml(String s) {
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;").replace("'", "&apos;").replace("\n", " ");
  }

  /** Logo game (data:image/...;base64) menjadi PNG 192x192. Tanpa logo: kotak berwarna dengan huruf pertama judul. */
  static byte[] ikonPng(String logo, String judul) {
    Bitmap src = null;
    try {
      if (logo != null && logo.matches("^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$")) {
        byte[] d = Base64.decode(logo.substring(logo.indexOf(',') + 1), Base64.DEFAULT);
        src = BitmapFactory.decodeByteArray(d, 0, d.length);
      }
    } catch (Exception e) { src = null; }
    Bitmap out = Bitmap.createBitmap(192, 192, Bitmap.Config.ARGB_8888);
    Canvas cv = new Canvas(out);
    Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    if (src != null) {
      android.graphics.Path klip = new android.graphics.Path();
      klip.addRoundRect(new RectF(0, 0, 192, 192), 40, 40, android.graphics.Path.Direction.CW);
      cv.clipPath(klip);
      int s = Math.min(src.getWidth(), src.getHeight());
      android.graphics.Rect dari = new android.graphics.Rect((src.getWidth() - s) / 2, (src.getHeight() - s) / 2, (src.getWidth() + s) / 2, (src.getHeight() + s) / 2);
      cv.drawBitmap(src, dari, new android.graphics.Rect(0, 0, 192, 192), p);
    } else {
      p.setColor(android.graphics.Color.parseColor("#3b5bdb"));
      cv.drawRoundRect(new RectF(0, 0, 192, 192), 40, 40, p);
      p.setColor(android.graphics.Color.WHITE); p.setTextSize(110); p.setTextAlign(Paint.Align.CENTER); p.setFakeBoldText(true);
      String h = (judul == null || judul.trim().isEmpty()) ? "G" : new String(Character.toChars(judul.trim().codePointAt(0))).toUpperCase();
      cv.drawText(h, 96, 136, p);
    }
    ByteArrayOutputStream bo = new ByteArrayOutputStream();
    out.compress(Bitmap.CompressFormat.PNG, 100, bo);
    return bo.toByteArray();
  }

  private static void taruh(Context c, String repo, String jalur, byte[] isi, String pesan) throws Exception {
    String sha = null;
    try { sha = new JSONObject(GitHubAkun.api(c, "GET", "/repos/" + repo + "/contents/" + jalur, null)).optString("sha", null); } catch (Exception e) { sha = null; }
    JSONObject j = new JSONObject().put("message", pesan).put("content", Base64.encodeToString(isi, Base64.NO_WRAP));
    if (sha != null && !sha.isEmpty()) j.put("sha", sha);
    GitHubAkun.api(c, "PUT", "/repos/" + repo + "/contents/" + jalur, j);
  }

  private static void buat(Context c, String judul, String html, String logo, Kabar k) throws Exception {
    if (html == null || html.length() < 50 || html.length() > 10000000) throw new Exception("Game ini tidak bisa dijadikan APK (kosong atau terlalu besar).");
    if (GitHubAkun.token(c) == null) throw new Exception("Belum tersambung ke GitHub. Buka menu GitHub di aplikasi dan sambungkan akunmu dulu, lalu coba lagi.");
    String label = (judul == null || judul.trim().isEmpty()) ? "Game NIKO" : judul.trim();
    if (label.length() > 30) label = label.substring(0, 30);
    k.tahap("Mengecek akun GitHub...", "", false, false, 5);
    String pemilik = new JSONObject(GitHubAkun.api(c, "GET", "/user", null)).getString("login");
    // Repo dan paket mengikuti judul (bukan isi game): versi baru dengan judul sama menimpa yang lama.
    String id = sidik(pemilik + "/" + label.toLowerCase(java.util.Locale.ROOT));
    String nama = "niko-game-" + id;
    String repo = pemilik + "/" + nama;

    k.tahap("Menyiapkan repo " + nama + "...", "", false, false, 10);
    try {
      GitHubAkun.api(c, "GET", "/repos/" + repo, null);
    } catch (Exception e) {
      try {
        GitHubAkun.api(c, "POST", "/user/repos", new JSONObject().put("name", nama).put("private", false).put("description", "APK game " + label + " (dibuat NIKO)"));
      } catch (Exception e2) {
        throw new Exception("Gagal membuat repo di GitHub-mu. Token perlu izin membuat repo dan Actions/Workflow (token klasik: centang repo + workflow).\n" + e2.getMessage());
      }
    }

    k.tahap("Mengunggah proyek APK...", "", false, false, 20);
    String paket = "niko.g" + id.replaceAll("[^0-9a-f]", "");
    String pesan = "Proyek APK dari NIKO";
    taruh(c, repo, "settings.gradle", templat(c, "settings.gradle").getBytes(StandardCharsets.UTF_8), pesan);
    taruh(c, repo, "build.gradle", templat(c, "build.gradle").getBytes(StandardCharsets.UTF_8), pesan);
    taruh(c, repo, "gradle.properties", templat(c, "gradle.properties").getBytes(StandardCharsets.UTF_8), pesan);
    taruh(c, repo, "app/build.gradle", templat(c, "app_build.gradle").replace("@@PAKET@@", paket).replace("@@VERSI@@", String.valueOf(System.currentTimeMillis() / 60000)).getBytes(StandardCharsets.UTF_8), pesan);
    taruh(c, repo, "app/src/main/AndroidManifest.xml", templat(c, "AndroidManifest.xml").replace("@@JUDUL@@", xml(label)).replace("@@ARAH@@", game3d(html) ? "sensorLandscape" : "unspecified").replace("@@IZIN_MIC@@", game3d(html) ? "    <uses-permission android:name=\"android.permission.RECORD_AUDIO\" />\n    <uses-permission android:name=\"android.permission.MODIFY_AUDIO_SETTINGS\" />\n" : "").getBytes(StandardCharsets.UTF_8), pesan);
    taruh(c, repo, "app/src/main/java/niko/game/MainActivity.java", templat(c, "MainActivity.java").getBytes(StandardCharsets.UTF_8), pesan);
    for (String kelas : new String[]{"NikoDns", "NikoProxy", "NikoJaringan"})   // jalur cadangan DNS untuk mabar
      taruh(c, repo, "app/src/main/java/niko/game/" + kelas + ".java", templat(c, kelas + ".java").getBytes(StandardCharsets.UTF_8), pesan);
    k.tahap("Mengunggah logo dan game...", "", false, false, 30);
    taruh(c, repo, "app/src/main/res/drawable-nodpi/ic_launcher.png", ikonPng(logo, label), pesan);
    taruh(c, repo, "app/src/main/assets/game.html", html.getBytes(StandardCharsets.UTF_8), pesan);
    if (java.util.regex.Pattern.compile("(?i)three(\\.min)?\\.js").matcher(html).find()) {
      InputStream in = c.getAssets().open("three.min.js");
      ByteArrayOutputStream o = new ByteArrayOutputStream();
      byte[] b = new byte[8192]; int n;
      while ((n = in.read(b)) > 0) o.write(b, 0, n);
      in.close();
      taruh(c, repo, "app/src/main/assets/three.min.js", o.toByteArray(), pesan);
    }
    taruh(c, repo, ".github/workflows/apk.yml", templat(c, "apk.yml").getBytes(StandardCharsets.UTF_8), pesan);

    k.tahap("Memulai build di GitHub Actions...", "", false, false, 40);
    long lama = 0;
    try { JSONArray r0 = new JSONObject(GitHubAkun.api(c, "GET", "/repos/" + repo + "/actions/runs?event=workflow_dispatch&per_page=1", null)).optJSONArray("workflow_runs"); if (r0 != null && r0.length() > 0) lama = r0.getJSONObject(0).optLong("id"); } catch (Exception e) { }
    boolean mulai = false; Exception terakhir = null;
    for (int i = 0; i < 8 && !mulai; i++) {
      try { GitHubAkun.api(c, "POST", "/repos/" + repo + "/actions/workflows/apk.yml/dispatches", new JSONObject().put("ref", "main")); mulai = true; }
      catch (Exception e) {
        terakhir = e;
        try { Thread.sleep(4000); } catch (InterruptedException ie) { }
        if (i == 3) { try { GitHubAkun.api(c, "POST", "/repos/" + repo + "/actions/workflows/apk.yml/dispatches", new JSONObject().put("ref", new JSONObject(GitHubAkun.api(c, "GET", "/repos/" + repo, null)).optString("default_branch", "main"))); mulai = true; } catch (Exception e3) { terakhir = e3; } }
      }
    }
    if (!mulai) throw new Exception("Build tidak bisa dimulai: " + (terakhir == null ? "" : terakhir.getMessage()));

    long batas = System.currentTimeMillis() + 15 * 60 * 1000L;
    long run = 0;
    long mulaiJalan = 0;
    int persen = 50;
    while (System.currentTimeMillis() < batas) {
      try { Thread.sleep(10000); } catch (InterruptedException ie) { }
      JSONArray rs = new JSONObject(GitHubAkun.api(c, "GET", "/repos/" + repo + "/actions/runs?event=workflow_dispatch&per_page=1", null)).optJSONArray("workflow_runs");
      if (rs == null || rs.length() == 0) { k.tahap("Menunggu build dimulai...", "", false, false, 45); continue; }
      JSONObject r = rs.getJSONObject(0); run = r.optLong("id");
      if (run == lama) { k.tahap("Menunggu build dimulai...", "", false, false, 45); continue; }
      String st = r.optString("status");
      if (!"completed".equals(st)) {
        // GitHub tidak memberi persen build: diperkirakan dari lama berjalan (rata-rata sekitar 4 menit), mentok di 95
        if (!"queued".equals(st)) {
          if (mulaiJalan == 0) mulaiJalan = System.currentTimeMillis();
          persen = (int) Math.min(95, 55 + (System.currentTimeMillis() - mulaiJalan) * 40 / 240000);
        }
        k.tahap("Sedang membangun APK (" + ("queued".equals(st) ? "antre" : "berjalan") + ")... biasanya 3-6 menit.", "", false, false, persen); continue;
      }
      if ("success".equals(r.optString("conclusion"))) {
        String link = "https://github.com/" + repo + "/releases/download/apk/game.apk";
        k.tahap("APK siap! Ketuk Pasang APK.", link, true, false, 100);
        return;
      }
      throw new Exception("Build di GitHub gagal. Lihat log di https://github.com/" + repo + "/actions/runs/" + run);
    }
    throw new Exception("Build terlalu lama. Cek hasilnya di https://github.com/" + repo + "/actions");
  }
}
