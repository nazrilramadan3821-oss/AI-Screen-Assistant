package com.nazril.asisten;

import android.webkit.JavascriptInterface;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.webkit.WebViewAssetLoader;

public class MainActivity extends Activity {
        
                private java.io.OutputStream gOut; private java.io.File gFile;
    @android.webkit.JavascriptInterface
    public void galeriBagian(String b64, boolean awal, String ext) {
        try {
            if (awal || gOut == null) {
                gFile = new java.io.File(getCacheDir(), "robot-tmp." + ext);
                gOut = new java.io.FileOutputStream(gFile);
            }
            gOut.write(android.util.Base64.decode(b64, android.util.Base64.DEFAULT));
        } catch (Exception e) { }
    }
    @android.webkit.JavascriptInterface
    public String galeriSelesai(String ext) {
        try {
            gOut.close(); gOut = null;
            String nama = "robot-" + System.currentTimeMillis() + "." + ext;
            if (android.os.Build.VERSION.SDK_INT < 29) {
                java.io.File d = getExternalFilesDir(android.os.Environment.DIRECTORY_MOVIES);
                d.mkdirs();
                java.io.File t = new java.io.File(d, nama);
                java.io.FileInputStream in0 = new java.io.FileInputStream(gFile);
                java.io.FileOutputStream out0 = new java.io.FileOutputStream(t);
                byte[] b0 = new byte[65536]; int n0;
                while ((n0 = in0.read(b0)) > 0) out0.write(b0, 0, n0);
                in0.close(); out0.close();
                return "HP lama, tersimpan di folder aplikasi: " + t.getAbsolutePath();
            }
            android.content.ContentValues cv = new android.content.ContentValues();
            cv.put(android.provider.MediaStore.Video.Media.DISPLAY_NAME, nama);
            cv.put(android.provider.MediaStore.Video.Media.MIME_TYPE, ext.equals("mp4") ? "video/mp4" : "video/webm");
            cv.put(android.provider.MediaStore.Video.Media.RELATIVE_PATH, "Movies/AI Asisten");
            cv.put(android.provider.MediaStore.Video.Media.IS_PENDING, 1);
            android.net.Uri uri = getContentResolver().insert(android.provider.MediaStore.Video.Media.EXTERNAL_CONTENT_URI, cv);
            java.io.OutputStream os = getContentResolver().openOutputStream(uri);
            java.io.FileInputStream in1 = new java.io.FileInputStream(gFile);
            byte[] b1 = new byte[65536]; int n1;
            while ((n1 = in1.read(b1)) > 0) os.write(b1, 0, n1);
            in1.close(); os.close();
            cv.clear();
            cv.put(android.provider.MediaStore.Video.Media.IS_PENDING, 0);
            getContentResolver().update(uri, cv, null, null);
            gFile.delete();
            return "OK";
        } catch (Exception e) { return "ERR " + e.getMessage(); }
    }@android.webkit.JavascriptInterface
public void bukaVideo() {
        runOnUiThread(() -> startActivity(new android.content.Intent(MainActivity.this, VideoDemoActivity.class)));
                                                                     }
    private static final int REQ_FILE_CHOOSER = 1;
        private static final int REQ_SCREEN_CAPTURE = 1001;

            private WebView w;
                private ValueCallback<Uri[]> cb;
                    private WebViewAssetLoader loader;
                        private MediaProjectionManager projectionManager;

                                                            @JavascriptInterface public String statusIzin() {
        org.json.JSONObject o = new org.json.JSONObject();
        try {
            o.put("overlay", android.provider.Settings.canDrawOverlays(this));
            o.put("notif", androidx.core.app.NotificationManagerCompat.from(this).areNotificationsEnabled());
            android.os.PowerManager pm = (android.os.PowerManager) getSystemService(POWER_SERVICE);
            o.put("baterai", pm != null && pm.isIgnoringBatteryOptimizations(getPackageName()));
            o.put("akses", aksesAktif());
        } catch (Exception e) {}
        return o.toString();
    }
    private boolean aksesAktif() {
        String d = android.provider.Settings.Secure.getString(getContentResolver(), android.provider.Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
        return d != null && d.contains(getPackageName() + "/com.nazril.asisten.NikoAccess");
    }
    @JavascriptInterface public void bukaIzin(String jenis) {
        android.content.Intent i;
        try {
            switch (jenis) {
                case "overlay": i = new android.content.Intent(android.provider.Settings.ACTION_MANAGE_OVERLAY_PERMISSION, android.net.Uri.parse("package:" + getPackageName())); break;
                case "notif": i = new android.content.Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, getPackageName()); break;
                case "baterai": i = new android.content.Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS); break;
                case "akses": i = new android.content.Intent(android.provider.Settings.ACTION_ACCESSIBILITY_SETTINGS); break;
                default: i = new android.content.Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, android.net.Uri.parse("package:" + getPackageName()));
            }
            i.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (Exception e) {}
    }
    /** Mainkan game kiriman komunitas di jendela terpisah (tanpa akses ke jembatan Android). */
    @JavascriptInterface public boolean mainkanGame(String judul, String html) {
        try {
            if (html == null || html.length() < 50 || html.length() > 10000000) return false;   // sama dengan batas Galeri
            String nama = "game-main-" + System.currentTimeMillis() + ".html";
            java.io.FileOutputStream o = new java.io.FileOutputStream(new java.io.File(getCacheDir(), nama));
            o.write(html.getBytes("UTF-8")); o.close();
            Intent i = new Intent(this, MainkanGameActivity.class);
            i.putExtra(MainkanGameActivity.EXTRA_BERKAS, nama);
            i.putExtra(MainkanGameActivity.EXTRA_JUDUL, judul == null ? "" : judul);
            startActivity(i);
            return true;
        } catch (Exception e) { return false; }
    }
    /** Pasang game komunitas ke layar utama HP: disimpan permanen, dibuka lewat ikon pintasan (jalan offline). Hasil: "ok", "tidak-didukung", atau "gagal". */
    @JavascriptInterface public String pasangGameDiHp(String judul, String html, String logo) {
        try {
            if (html == null || html.length() < 50 || html.length() > 10000000) return "gagal";
            String nama = "g" + Integer.toHexString(html.hashCode()) + ".html";
            java.io.File dir = new java.io.File(getFilesDir(), "game-terpasang");
            if (!dir.isDirectory() && !dir.mkdirs()) return "gagal";
            java.io.FileOutputStream o = new java.io.FileOutputStream(new java.io.File(dir, nama));
            o.write(html.getBytes("UTF-8")); o.close();
            android.content.pm.ShortcutManager sm = (android.content.pm.ShortcutManager) getSystemService(android.content.pm.ShortcutManager.class);
            if (sm == null || !sm.isRequestPinShortcutSupported()) return "tidak-didukung";
            String label = (judul == null || judul.trim().isEmpty()) ? "Game NIKO" : judul.trim();
            if (label.length() > 24) label = label.substring(0, 24);
            Intent i = new Intent(this, MainkanGameActivity.class).setAction(Intent.ACTION_VIEW);
            i.putExtra(MainkanGameActivity.EXTRA_BERKAS, nama);
            i.putExtra(MainkanGameActivity.EXTRA_JUDUL, label);
            i.putExtra(MainkanGameActivity.EXTRA_TETAP, true);
            android.content.pm.ShortcutInfo info = new android.content.pm.ShortcutInfo.Builder(this, "game-" + nama)
                .setShortLabel(label).setLongLabel(label)
                .setIcon(ikonGame(logo, label))
                .setIntent(i).build();
            try { sm.updateShortcuts(java.util.Collections.singletonList(info)); } catch (Exception e) { }   // ikon lama ikut diperbarui
            return sm.requestPinShortcut(info, null) ? "ok" : "gagal";
        } catch (Exception e) { return "gagal"; }
    }
    private android.graphics.drawable.Icon ikonGame(String logo, String label) {
        try {
            byte[] png = ApkGame.ikonPng(logo, label);
            android.graphics.Bitmap bm = android.graphics.BitmapFactory.decodeByteArray(png, 0, png.length);
            if (bm != null) return android.graphics.drawable.Icon.createWithBitmap(bm);
        } catch (Throwable e) { }
        return android.graphics.drawable.Icon.createWithResource(this, getApplicationInfo().icon);
    }
    /** Membuat APK asli dari game lewat GitHub Actions di akun GitHub pengguna. Kemajuan dikirim ke window.__apkStatus({teks, link, selesai, galat}). */
    @JavascriptInterface public String buatApkGame(String judul, String html, String logo) {
        if (html == null || html.length() < 50 || html.length() > 10000000) return "gagal";
        ApkGame.jalankan(getApplicationContext(), judul, html, logo, (teks, link, selesai, galat, persen) -> {
            try {
                String js = "try{window.__apkStatus&&__apkStatus(" + new org.json.JSONObject().put("teks", teks).put("link", link).put("selesai", selesai).put("galat", galat).put("persen", persen).toString() + ")}catch(e){}";
                runOnUiThread(() -> w.evaluateJavascript(js, null));
            } catch (Exception e) { }
        });
        return "mulai";
    }
    /** Satu tombol: ambil game EPICREST terbaru dari GitHub, bangun APK (repo dan paket sama), kemajuan ke window.__apkStatus. */
    @JavascriptInterface public String buatApkEpicrest() {
        new Thread(() -> {
            try {
                kabarApk("Mengambil game EPICREST terbaru...", "", false, false, 1);
                String html = teksGame("niko-game3d/index.html");
                for (String n : new String[]{"game-config.js", "naga-ss.js", "ui-epicrest.js", "niko-rpg.js"}) {
                    String tag = "<script src=\"" + n + "\"></script>";
                    if (!html.contains(tag)) throw new java.io.IOException("susunan index.html berubah (" + n + ")");
                    String js = teksGame(n.equals("game-config.js") ? "epicrest-config.js" : "niko-game3d/" + n);
                    html = html.replace(tag, "<script>" + js.replace("</script", "<\\/script") + "</script>");
                }
                String logo = "data:image/png;base64," + android.util.Base64.encodeToString(unduhGame("niko-game3d/epicrest-ikon.png"), android.util.Base64.NO_WRAP);
                buatApkGame("EPICREST", html, logo);
            } catch (Exception e) { kabarApk("Gagal mengambil game: " + e.getMessage(), "", true, true, 0); }
        }).start();
        return "mulai";
    }
    private void kabarApk(String teks, String link, boolean selesai, boolean galat, int persen) {
        try {
            String js = "try{window.__apkStatus&&__apkStatus(" + new org.json.JSONObject().put("teks", teks).put("link", link).put("selesai", selesai).put("galat", galat).put("persen", persen).toString() + ")}catch(e){}";
            runOnUiThread(() -> w.evaluateJavascript(js, null));
        } catch (Exception e) { }
    }
    private String teksGame(String jalur) throws java.io.IOException {
        return new String(unduhGame(jalur), java.nio.charset.StandardCharsets.UTF_8);
    }
    private byte[] unduhGame(String jalur) throws java.io.IOException {
        String alamat = "https://raw.githubusercontent.com/nazrilramadan3821-oss/AI-Screen-Assistant/main/app/src/main/assets/" + jalur;
        java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(alamat).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        try {
            if (c.getResponseCode() != 200) throw new java.io.IOException("server menjawab " + c.getResponseCode());
            try (java.io.InputStream in = c.getInputStream()) {
                java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
                byte[] b = new byte[65536]; int n;
                while ((n = in.read(b)) > 0) o.write(b, 0, n);
                return o.toByteArray();
            }
        } finally { c.disconnect(); }
    }
    /** Unduh APK game lalu buka pemasang Android. Kemajuan dikirim ke window.__apkUnduh({teks, persen, galat}). Hasil: "mulai", "izin", atau "gagal". */
    @JavascriptInterface public String pasangApk(String link) {
        if (link == null || !link.startsWith("https://github.com/") || !link.endsWith(".apk")) return "gagal";
        try {
            if (!getPackageManager().canRequestPackageInstalls()) {
                startActivity(new android.content.Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, android.net.Uri.parse("package:" + getPackageName())));
                return "izin";
            }
            PasangApk.mulai(MainActivity.this, link, this::kabarUnduh);
            return "mulai";
        } catch (Exception e) { return "gagal"; }
    }
    private void kabarUnduh(String teks, int persen, boolean galat) {
        try {
            String js = "try{window.__apkUnduh&&__apkUnduh(" + new org.json.JSONObject().put("teks", teks).put("persen", persen).put("galat", galat).toString() + ")}catch(e){}";
            runOnUiThread(() -> w.evaluateJavascript(js, null));
        } catch (Exception e) { }
    }
    /** Skor tertinggi dari game komunitas yang baru ditutup, sebagai teks angka. Kosong kalau tidak ada. Dibaca sekali lalu dihapus. */
    @JavascriptInterface public String skorGameTerakhir() {
        long n = MainkanGameActivity.skorTerbaik;
        MainkanGameActivity.skorTerbaik = -1;
        return n < 0 ? "" : String.valueOf(n);
    }
    /** Game dari GitHub yang menunggu diposting ke Galeri (dititipkan GitHubActivity). Berisi {judul, html}; dibaca sekali lalu dihapus. */
    @JavascriptInterface public String ambilKirimGaleri() {
        try {
            java.io.File f = new java.io.File(getCacheDir(), "galeri-kirim.json");
            if (!f.isFile() || f.length() > 40000000) { f.delete(); return ""; }
            java.io.FileInputStream in = new java.io.FileInputStream(f);
            java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[8192]; int n;
            while ((n = in.read(buf)) > 0) o.write(buf, 0, n);
            in.close();
            f.delete();
            return o.toString("UTF-8");
        } catch (Exception e) { return ""; }
    }
    /**
     * Menguji game yang ditempel di Galeri &gt; Posting: dijalankan di penguji tersembunyi (tanpa internet, semua tombol diklik sekali).
     * Berjalan di thread latar; hasilnya {bisa, error, luar} dikirim ke window.__hasilUji.
     */
    @JavascriptInterface public void ujiGame(final String html) {
        new Thread(() -> {
            String hasil = "{\"bisa\":false,\"error\":\"\",\"luar\":false}";
            try {
                boolean luar = UjiWeb.pustakaLuar(html);
                String lap = (html == null || html.length() > 10000000) ? null : UjiWeb.uji(this, html);
                String keras = UjiWeb.kesalahanKeras(lap);
                hasil = new org.json.JSONObject().put("bisa", lap != null).put("error", keras == null ? "" : keras).put("luar", luar).toString();
            } catch (Throwable e) { }
            final String js = "try{window.__hasilUji&&__hasilUji(" + hasil + ")}catch(e){}";
            runOnUiThread(() -> w.evaluateJavascript(js, null));
        }).start();
    }
    /** Setelah game komunitas ditutup, beri tahu halaman supaya skornya bisa dikirim. */
    @Override protected void onResume() {
        super.onResume();
        if (w != null) w.evaluateJavascript("try{window.__gameSelesai&&__gameSelesai()}catch(e){}try{window.__cekGaleri&&__cekGaleri()}catch(e){}", null);
    }
    /** Salin teks ke papan klip. Mengembalikan true kalau berhasil. */
    @JavascriptInterface public boolean salin(String teks) {
        try {
            android.content.ClipboardManager cm = (android.content.ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
            cm.setPrimaryClip(android.content.ClipData.newPlainText("AI Asisten", teks == null ? "" : teks));
            return true;
        } catch (Exception e) { return false; }
    }
    /** Buka menu bagikan HP (WhatsApp, Catatan, Drive, dll.) dengan teks ini. */
    @JavascriptInterface public void bagikan(String teks, String judul) {
        final String t = teks == null ? "" : teks;
        final String j = judul == null ? "" : judul;
        runOnUiThread(() -> {
            try {
                android.content.Intent i = new android.content.Intent(android.content.Intent.ACTION_SEND);
                i.setType("text/plain");
                i.putExtra(android.content.Intent.EXTRA_TEXT, t);
                if (!j.isEmpty()) i.putExtra(android.content.Intent.EXTRA_SUBJECT, j);
                startActivity(android.content.Intent.createChooser(i, "Bagikan lewat"));
            } catch (Exception e) {}
        });
    }
    // ===== Pintasan ikon aplikasi (tekan lama ikon): Scan layar, Tanya cepat =====
    private String aksiCepat = null;
    private String tanyaTerminal = null;
    private void bacaAksiCepat(Intent i) { aksiCepat = (i == null) ? null : i.getStringExtra("aksi_cepat"); }
    private void bacaTanyaTerminal(Intent i) {
        if (i == null) return;
        tanyaTerminal = i.getStringExtra("tanya_terminal");
    }
    private void kirimTanyaTerminal() {
        if (tanyaTerminal == null) return;
        String p = tanyaTerminal;
        tanyaTerminal = null;
        w.evaluateJavascript("try{box.value=" + org.json.JSONObject.quote(p) + ";fit();kirim(" + org.json.JSONObject.quote(p) + ",true,'terminal-ai');}catch(e){}",
            null);
    }
    private void jalankanAksiCepat() {
        final String a = aksiCepat;
        if (a == null) return;
        aksiCepat = null;
        w.evaluateJavascript("window.__aksiCepat&&window.__aksiCepat(" + org.json.JSONObject.quote(a) + ")", null);
    }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); bacaAksiCepat(i); jalankanAksiCepat(); bacaTanyaTerminal(i); kirimTanyaTerminal(); }
    @JavascriptInterface public String daftarSuara() { return SuaraBola.daftarSuara(); }
    @JavascriptInterface public void pilihSuara(String n) { SuaraBola.pilihSuara(n); }
    @JavascriptInterface public String tesSuara() { return SuaraBola.tes("Halo, aku NIKO. Suara ini sudah dipilih."); }
    @JavascriptInterface public String ambilSetelanSuara() { return SuaraBola.ambilSetelan(); }
    @JavascriptInterface public void aturSuara(String gaya, double kecepatan, double nada, boolean emosi) { SuaraBola.aturSetelan(gaya, kecepatan, nada, emosi); }
    @JavascriptInterface public String statusPiper() { return PiperSuara.status(this); }
    @JavascriptInterface public void unduhPiper() { PiperSuara.unduh(getApplicationContext()); }
    @JavascriptInterface public void hapusPiper() { PiperSuara.hapus(getApplicationContext()); }
    @JavascriptInterface public void pilihMesinSuara(String m) {
        getSharedPreferences("p", MODE_PRIVATE).edit().putString("mesin_suara", "piper".equals(m) || "nova".equals(m) ? m : "hp").apply();
        if ("nova".equals(m)) NovaSuara.sambung(getApplicationContext());
    }
    /** Membacakan jawaban chat dengan Piper. false = Piper tidak dipakai, pemanggil memakai suara HP. */
    @JavascriptInterface public boolean bacaPiper(String teks, double kecepatan, double nada) {
        if (!PiperSuara.dipakai(this)) return false;
        PiperSuara.bicara(this, teks, (float) kecepatan, (float) nada,
            () -> runOnUiThread(() -> w.evaluateJavascript("try{NikoAvatar.bicara(false)}catch(e){}", null)), false,
            () -> runOnUiThread(() -> w.evaluateJavascript("try{window.NikoTemanMulai&&NikoTemanMulai()}catch(e){}", null)));
        return true;
    }
    @JavascriptInterface public void panaskanPiper() { PiperSuara.panaskan(getApplicationContext()); }
    /** Membacakan jawaban dengan Piper; setiap kalimat punya kecepatan dan nada sendiri. json = [{"t":"...","r":1.0,"p":1.0}, ...] */
    @JavascriptInterface public boolean bacaPiperEmosi(String json) {
        if (!PiperSuara.dipakai(this)) return false;
        try {
            org.json.JSONArray a = new org.json.JSONArray(json);
            java.util.List<String> t = new java.util.ArrayList<>();
            java.util.List<Float> r = new java.util.ArrayList<>(), p = new java.util.ArrayList<>();
            for (int i = 0; i < a.length(); i++) {
                org.json.JSONObject o = a.getJSONObject(i);
                String s = o.optString("t", "").trim();
                if (s.length() < 2) continue;
                t.add(s); r.add((float) o.optDouble("r", 1.0)); p.add((float) o.optDouble("p", 1.0));
            }
            if (t.isEmpty()) return false;
            PiperSuara.bicaraSegmen(this, t, r, p,
                () -> runOnUiThread(() -> w.evaluateJavascript("try{NikoAvatar.bicara(false)}catch(e){}", null)),
                () -> runOnUiThread(() -> w.evaluateJavascript("try{window.NikoTemanMulai&&NikoTemanMulai()}catch(e){}", null)));
            return true;
        } catch (Exception e) { return false; }
    }

    // ---- Kamera (layar Teman: maskot meniru ekspresi wajah). Gambar hanya diproses di HP dan tidak disimpan.
    /** Meminta izin kamera Android; hasilnya dikirim ke window.NikoKameraIzin(true/false). */
    @JavascriptInterface public void mintaIzinKamera() {
        runOnUiThread(() -> {
            if (checkSelfPermission(android.Manifest.permission.CAMERA) == android.content.pm.PackageManager.PERMISSION_GRANTED) {
                w.evaluateJavascript("try{window.NikoKameraIzin&&NikoKameraIzin(true)}catch(e){}", null);
            } else {
                requestPermissions(new String[]{android.Manifest.permission.CAMERA}, 21);
            }
        });
    }
    @Override public void onRequestPermissionsResult(int kode, String[] izin, int[] hasil) {
        super.onRequestPermissionsResult(kode, izin, hasil);
        if (kode == 21) {
            final boolean ok = hasil != null && hasil.length > 0 && hasil[0] == android.content.pm.PackageManager.PERMISSION_GRANTED;
            w.evaluateJavascript("try{window.NikoKameraIzin&&NikoKameraIzin(" + ok + ")}catch(e){}", null);
        }
    }
    @JavascriptInterface public void berhentiPiper() { PiperSuara.berhenti(); }
    @JavascriptInterface public void musikBola(boolean on) { SuaraBola.musik = on; if (!on) SuaraBola.musikBerhenti(); }
    @JavascriptInterface public void mintaJawaban(String teks, String id) {
        new Thread(() -> {
            String jawaban;
            try {
                java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL("https://niko-gemini.nazril-niko.workers.dev/api/sapa").openConnection();
                c.setRequestMethod("POST");
                c.setRequestProperty("Content-Type", "application/json");
                String tk = NikoLogin.token();
                if (tk != null && !tk.isEmpty()) c.setRequestProperty("Authorization", "Bearer " + tk);
                c.setDoOutput(true);
                c.setConnectTimeout(8000);
                c.setReadTimeout(30000);
                org.json.JSONObject body = new org.json.JSONObject().put("contents", new org.json.JSONArray().put(new org.json.JSONObject()
                    .put("role", "user")
                    .put("parts", new org.json.JSONArray().put(new org.json.JSONObject().put("text", teks)))));
                c.getOutputStream().write(body.toString().getBytes("UTF-8"));
                java.io.InputStream in = c.getResponseCode() < 400 ? c.getInputStream() : c.getErrorStream();
                java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
                byte[] buf = new byte[4096];
                int n;
                while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
                String raw = bo.toString("UTF-8"); if (c.getResponseCode() >= 400) { String pesanErr = raw; try { org.json.JSONObject ej = new org.json.JSONObject(raw); pesanErr = ej.optString("pesan", ej.optString("error", ej.optString("message", raw))); } catch (Exception z) {} throw new Exception("HTTP " + c.getResponseCode() + ": " + pesanErr); }
                org.json.JSONObject rj = new org.json.JSONObject(raw);
                boolean modeCadangan = rj.optString("cadangan", "").length() > 0;
                String t = rj.getJSONArray("candidates").getJSONObject(0)
                    .getJSONObject("content").getJSONArray("parts").getJSONObject(0).getString("text");
                try {
                    org.json.JSONObject j = new org.json.JSONObject(t);
                    jawaban = j.optString("teks", j.optString("jawaban", j.optString("response", t)));
                } catch (Exception x) {
                    jawaban = t;
                }
                if (modeCadangan) jawaban = jawaban + "\n\n(Mode cadangan: Gemini sedang penuh, jawaban ini teks saja. Scan gambar baru bisa lagi nanti.)";
            } catch (Exception e) {
                String em = String.valueOf(e.getMessage());
                if (em.contains("diblokir")) { int ix = em.indexOf(": "); jawaban = ix >= 0 ? em.substring(ix + 2) : "Akunmu diblokir. Hubungi admin."; }
                else if (em.contains("MENUNGGU")) jawaban = "Akunmu sedang menunggu persetujuan admin. Kamu bisa chat setelah disetujui, silakan hubungi admin. Punya kode undangan? Ketuk ikon ⚡ di pojok atas lalu masukkan kodenya.";
                else if (em.contains("BELUM_MASUK")) jawaban = "Kamu belum masuk. Buka menu lalu Akun untuk masuk dengan Google.";
                else if (em.contains("KREDIT_HABIS")) jawaban = "Kredit chat hari ini sudah habis. Reset pukul 00.00 WITA.";
                else if (em.contains("GAGAL")) jawaban = "Layanan AI sedang bermasalah. Coba lagi sebentar lagi.";
                else jawaban = "Maaf, aku belum bisa menjawab sekarang. Coba lagi.\n(" + em + ")";
            }
            final String hasil = org.json.JSONObject.quote(jawaban);
            final String idq = org.json.JSONObject.quote(id);
            runOnUiThread(() -> w.evaluateJavascript("window.__jawab(" + idq + "," + hasil + ")", null));
        }).start();
    }
    // ===== Jawaban mengalir (streaming) =====
    private final java.util.Set<String> batalAlir = java.util.concurrent.ConcurrentHashMap.newKeySet();

    /** Halaman menekan Berhenti: hentikan membaca aliran dan jangan kirim apa pun lagi ke halaman. */
    @JavascriptInterface public void hentikanAlir(String id) { if (id != null) batalAlir.add(id); }

    private void alirJs(String js) { runOnUiThread(() -> w.evaluateJavascript(js, null)); }

    /**
     * Seperti mintaJawaban, tetapi jawaban dikirim ke halaman sepotong demi sepotong lewat SSE.
     * Kalau server belum mendukung atau aliran gagal sebelum ada data, halaman otomatis memakai cara lama.
     */
    @JavascriptInterface public void mintaJawabanAlir(String teks, String id) { alirInti(teks, id, false); }
    /** Sama seperti mintaJawabanAlir, tetapi server boleh mencari di web (Google Search) dan menyertakan sumber. */
    @JavascriptInterface public void mintaJawabanCari(String teks, String id) { alirInti(teks, id, true); }

    private void alirInti(String teks, String id, boolean cari) {
        new Thread(() -> {
            final String idq = org.json.JSONObject.quote(id);
            java.net.HttpURLConnection c = null;
            boolean adaData = false;
            try {
                c = (java.net.HttpURLConnection) new java.net.URL("https://niko-gemini.nazril-niko.workers.dev/api/chat-stream").openConnection();
                c.setRequestMethod("POST");
                c.setRequestProperty("Content-Type", "application/json");
                c.setRequestProperty("Accept", "text/event-stream");
                String tk = NikoLogin.token();
                if (tk != null && !tk.isEmpty()) c.setRequestProperty("Authorization", "Bearer " + tk);
                c.setDoOutput(true);
                c.setConnectTimeout(8000);
                c.setReadTimeout(cari ? 45000 : 30000);
                org.json.JSONObject body = new org.json.JSONObject().put("contents", new org.json.JSONArray().put(new org.json.JSONObject()
                    .put("role", "user")
                    .put("parts", new org.json.JSONArray().put(new org.json.JSONObject().put("text", teks)))));
                if (cari) body.put("cari", true);
                c.getOutputStream().write(body.toString().getBytes("UTF-8"));
                int kode = c.getResponseCode();
                if (kode >= 400) {
                    java.io.InputStream es = c.getErrorStream();
                    String raw = "";
                    if (es != null) {
                        java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
                        byte[] buf = new byte[4096];
                        int n;
                        while ((n = es.read(buf)) > 0) bo.write(buf, 0, n);
                        raw = bo.toString("UTF-8");
                    }
                    String pesan = null, status = "";
                    try {
                        org.json.JSONObject e = new org.json.JSONObject(raw).optJSONObject("error");
                        if (e != null) { pesan = e.optString("message", null); status = e.optString("status", ""); }
                    } catch (Exception z) {}
                    String tampil = null;
                    if (status.equals("MENUNGGU") || status.equals("DIBLOKIR")) tampil = pesan != null ? pesan : "Akunmu sedang menunggu persetujuan admin.";
                    else if (status.equals("BELUM_MASUK")) tampil = "Kamu belum masuk. Buka menu lalu Akun untuk masuk dengan Google.";
                    else if (status.equals("KREDIT_HABIS")) tampil = "Kredit chat hari ini sudah habis. Reset pukul 00.00 WITA.";
                    else if (status.equals("GAGAL")) tampil = "Layanan AI sedang bermasalah. Coba lagi sebentar lagi.";
                    if (tampil != null) alirJs("window.__alirSelesai(" + idq + "," + org.json.JSONObject.quote(tampil) + ",false)");
                    else alirJs("window.__alirGagal(" + idq + ")"); // mis. server belum diperbarui: pakai cara lama
                    return;
                }
                java.io.BufferedReader r = new java.io.BufferedReader(new java.io.InputStreamReader(c.getInputStream(), "UTF-8"));
                String baris, akhir = null;
                boolean cadangan = false;
                while ((baris = r.readLine()) != null) {
                    if (batalAlir.contains(id)) break;
                    if (!baris.startsWith("data:")) continue;
                    String d = baris.substring(5).trim();
                    if (d.isEmpty()) continue;
                    if (d.equals("[DONE]")) break;
                    org.json.JSONObject j = new org.json.JSONObject(d);
                    String t = j.optString("t", "");
                    if (!t.isEmpty()) { adaData = true; alirJs("window.__alirD(" + idq + "," + org.json.JSONObject.quote(t) + ")"); }
                    if (j.has("final")) akhir = j.optString("final", null);
                    if (j.optString("cadangan", "").length() > 0) cadangan = true;
                }
                if (batalAlir.remove(id)) return; // dihentikan oleh pengguna
                if (!adaData && akhir == null) alirJs("window.__alirGagal(" + idq + ")");
                else alirJs("window.__alirSelesai(" + idq + "," + (akhir == null ? "null" : org.json.JSONObject.quote(akhir)) + "," + cadangan + ")");
            } catch (Exception e) {
                if (batalAlir.remove(id)) return;
                alirJs("window.__alirGagal(" + idq + ")"); // sudah ada data: halaman tampilkan yang ada; belum: cara lama
            } finally {
                if (c != null) c.disconnect();
                batalAlir.remove(id);
            }
        }).start();
    }
    // ===== Baca gambar / PDF / teks ZIP =====
    /** mime dan b64 boleh kosong (untuk teks hasil ekstraksi ZIP). Hasil dikirim lewat window.__jawab(id, teks). */
    @JavascriptInterface public void mintaJawabanFile(String teks, String mime, String b64, String id) {
        new Thread(() -> {
            String jawaban;
            try {
                java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL("https://niko-gemini.nazril-niko.workers.dev/api/baca-file").openConnection();
                c.setRequestMethod("POST");
                c.setRequestProperty("Content-Type", "application/json");
                String tk = NikoLogin.token();
                if (tk != null && !tk.isEmpty()) c.setRequestProperty("Authorization", "Bearer " + tk);
                c.setDoOutput(true);
                c.setConnectTimeout(10000);
                c.setReadTimeout(60000);
                org.json.JSONObject body = new org.json.JSONObject().put("teks", teks);
                if (b64 != null && !b64.isEmpty()) body.put("mime", mime).put("data", b64);
                c.getOutputStream().write(body.toString().getBytes("UTF-8"));
                int kode = c.getResponseCode();
                java.io.InputStream in = kode < 400 ? c.getInputStream() : c.getErrorStream();
                java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n;
                while (in != null && (n = in.read(buf)) > 0) bo.write(buf, 0, n);
                String raw = bo.toString("UTF-8");
                if (kode >= 400) {
                    String pesan = raw, status = "";
                    try {
                        org.json.JSONObject e = new org.json.JSONObject(raw).optJSONObject("error");
                        if (e != null) { pesan = e.optString("message", raw); status = e.optString("status", ""); }
                    } catch (Exception z) {}
                    if (status.equals("MENUNGGU") || status.equals("DIBLOKIR")) jawaban = pesan;
                    else if (status.equals("BELUM_MASUK")) jawaban = "Kamu belum masuk. Buka menu lalu Akun untuk masuk dengan Google.";
                    else if (status.equals("KREDIT_HABIS")) jawaban = "Batas scan hari ini habis. Reset pukul 00.00 WITA.";
                    else jawaban = "Maaf, aku belum bisa membaca berkas itu. " + pesan;
                } else {
                    org.json.JSONObject rj = new org.json.JSONObject(raw);
                    jawaban = rj.getJSONArray("candidates").getJSONObject(0).getJSONObject("content").getJSONArray("parts").getJSONObject(0).getString("text");
                }
            } catch (Exception e) {
                jawaban = "Maaf, aku belum bisa membaca berkas itu sekarang. Coba lagi.\n(" + Pesan.indo(e) + ")";
            }
            final String hasil = org.json.JSONObject.quote(jawaban);
            final String idq = org.json.JSONObject.quote(id);
            runOnUiThread(() -> w.evaluateJavascript("window.__jawab(" + idq + "," + hasil + ")", null));
        }).start();
    }
    // ===== Kurs mata uang dan notifikasi =====
    /** Hasil JSON dari /api/kurs dikirim lewat window.__jawab(id, json). Kalau gagal: teks yang diawali "GALAT". */
    @JavascriptInterface public void mintaKurs(String id) {
        new Thread(() -> {
            String hasil;
            try {
                java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL("https://niko-gemini.nazril-niko.workers.dev/api/kurs").openConnection();
                c.setConnectTimeout(8000);
                c.setReadTimeout(12000);
                String tk = NikoLogin.token();
                if (tk != null && !tk.isEmpty()) c.setRequestProperty("Authorization", "Bearer " + tk);
                int kode = c.getResponseCode();
                java.io.InputStream in = kode < 400 ? c.getInputStream() : c.getErrorStream();
                java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
                byte[] buf = new byte[4096];
                int n;
                while (in != null && (n = in.read(buf)) > 0) bo.write(buf, 0, n);
                hasil = kode < 400 ? bo.toString("UTF-8") : "GALAT " + kode;
            } catch (Exception e) {
                hasil = "GALAT " + Pesan.indo(e);
            }
            final String h = org.json.JSONObject.quote(hasil);
            final String idq = org.json.JSONObject.quote(id);
            runOnUiThread(() -> w.evaluateJavascript("window.__jawab(" + idq + "," + h + ")", null));
        }).start();
    }
    @JavascriptInterface public boolean notifAktif() {
        try {
            String s = android.provider.Settings.Secure.getString(getContentResolver(), "enabled_notification_listeners");
            return s != null && s.contains(getPackageName());
        } catch (Exception e) { return false; }
    }
    @JavascriptInterface public String notifDaftar() { return NotifListener.json(); }
    @JavascriptInterface public void bukaIzinNotif() {
        try {
            startActivity(new android.content.Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS").addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception e) {
            android.widget.Toast.makeText(MainActivity.this, "Tidak bisa membuka pengaturan notifikasi", android.widget.Toast.LENGTH_SHORT).show();
        }
    }
    // Hanya tautan https dari info pembaruan admin; tidak menerima skema lain.
    @JavascriptInterface public void bukaUnduhan(String url) {
        if (url == null || !url.startsWith("https://") || url.length() > 400) return;
        try {
            android.content.Intent i = new android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(url));
            i.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (Exception e) {}
    }
    @JavascriptInterface public int kodeVersi() {
        try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; } catch (Exception e) { return 0; }
    }
    @JavascriptInterface public void mintaPengumuman(String id) {
        new Thread(() -> {
            String hasil;
            try {
                java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL("https://niko-gemini.nazril-niko.workers.dev/api/pengumuman").openConnection();
                c.setRequestMethod("GET");
                c.setConnectTimeout(8000);
                c.setReadTimeout(10000);
                java.io.InputStream in = c.getResponseCode() < 400 ? c.getInputStream() : c.getErrorStream();
                java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
                byte[] buf = new byte[4096];
                int n;
                while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
                hasil = bo.toString("UTF-8");
            } catch (Exception e) {
                hasil = "{}";
            }
            final String h = org.json.JSONObject.quote(hasil);
            final String idq = org.json.JSONObject.quote(id);
            runOnUiThread(() -> w.evaluateJavascript("window.__jawab(" + idq + "," + h + ")", null));
        }).start();
    }
    @JavascriptInterface public void mintaKredit(String id) {
        new Thread(() -> {
            String hasil;
            try {
                java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL("https://niko-gemini.nazril-niko.workers.dev/api/kredit").openConnection();
                c.setRequestMethod("GET");
                String tk = NikoLogin.token();
                if (tk != null && !tk.isEmpty()) c.setRequestProperty("Authorization", "Bearer " + tk);
                c.setConnectTimeout(8000);
                c.setReadTimeout(15000);
                java.io.InputStream in = c.getResponseCode() < 400 ? c.getInputStream() : c.getErrorStream();
                java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
                byte[] buf = new byte[4096];
                int n;
                while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
                hasil = bo.toString("UTF-8");
            } catch (Exception e) {
                hasil = "{\"galat\":\"" + String.valueOf(Pesan.indo(e)).replace("\"", "'") + "\"}";
            }
            final String h = org.json.JSONObject.quote(hasil);
            final String idq = org.json.JSONObject.quote(id);
            runOnUiThread(() -> w.evaluateJavascript("window.__jawab(" + idq + "," + h + ")", null));
        }).start();
    }
    // Cek koneksi ke server: hasilnya JSON {jenis, ms, status}. jenis: ok, lambat, putus, dns, tls, diblok, server, galat.
    @JavascriptInterface public void cekKoneksi(String id) {
        new Thread(() -> {
            String jenis = "ok"; int status = 0; long ms = 0;
            long t0 = System.currentTimeMillis();
            try {
                android.net.ConnectivityManager cm = (android.net.ConnectivityManager) getSystemService(android.content.Context.CONNECTIVITY_SERVICE);
                android.net.NetworkInfo ni = cm == null ? null : cm.getActiveNetworkInfo();
                if (ni == null || !ni.isConnected()) {
                    jenis = "putus";
                } else {
                    java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL("https://niko-gemini.nazril-niko.workers.dev/api/pengumuman").openConnection();
                    c.setRequestMethod("GET");
                    c.setConnectTimeout(5000);
                    c.setReadTimeout(5000);
                    status = c.getResponseCode();
                    ms = System.currentTimeMillis() - t0;
                    if (status >= 500) jenis = "server";
                    else if (ms > 2500) jenis = "lambat";
                    c.disconnect();
                }
            } catch (java.net.UnknownHostException e) { jenis = "dns";
            } catch (javax.net.ssl.SSLException e) { jenis = "tls";
            } catch (java.net.SocketTimeoutException e) { jenis = "lambat"; ms = 5000;
            } catch (java.net.ConnectException e) { jenis = "diblok";
            } catch (Exception e) { jenis = "galat"; }
            if (ms == 0) ms = System.currentTimeMillis() - t0;
            final String h = org.json.JSONObject.quote("{\"jenis\":\"" + jenis + "\",\"ms\":" + ms + ",\"status\":" + status + "}");
            final String idq = org.json.JSONObject.quote(id);
            runOnUiThread(() -> w.evaluateJavascript("window.__jawab(" + idq + "," + h + ")", null));
        }).start();
    }
    // Pengguna memasukkan kode undangan; server memberi pangkat VIP dan/atau menyetujui akun.
    @JavascriptInterface public void pakaiKode(String id, String kode) {
        new Thread(() -> {
            String hasil;
            try {
                java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL("https://niko-gemini.nazril-niko.workers.dev/api/undangan/pakai").openConnection();
                c.setRequestMethod("POST");
                String tk = NikoLogin.token();
                if (tk != null && !tk.isEmpty()) c.setRequestProperty("Authorization", "Bearer " + tk);
                c.setRequestProperty("Content-Type", "application/json");
                c.setConnectTimeout(8000);
                c.setReadTimeout(15000);
                c.setDoOutput(true);
                java.io.OutputStream o = c.getOutputStream();
                o.write(new org.json.JSONObject().put("kode", kode == null ? "" : kode).toString().getBytes("UTF-8"));
                o.close();
                java.io.InputStream in = c.getResponseCode() < 400 ? c.getInputStream() : c.getErrorStream();
                java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
                byte[] buf = new byte[4096];
                int n;
                while (in != null && (n = in.read(buf)) > 0) bo.write(buf, 0, n);
                hasil = bo.toString("UTF-8");
            } catch (Exception e) {
                hasil = "{\"galat\":\"" + String.valueOf(Pesan.indo(e)).replace("\"", "'") + "\"}";
            }
            final String h = org.json.JSONObject.quote(hasil);
            final String idq = org.json.JSONObject.quote(id);
            runOnUiThread(() -> w.evaluateJavascript("window.__jawab(" + idq + "," + h + ")", null));
        }).start();
    }
    @JavascriptInterface public void buatPengingat(String judul, long mulai) {
        try {
            android.content.Intent i = new android.content.Intent(android.content.Intent.ACTION_INSERT)
                .setData(android.provider.CalendarContract.Events.CONTENT_URI)
                .putExtra(android.provider.CalendarContract.Events.TITLE, judul)
                .putExtra(android.provider.CalendarContract.EXTRA_EVENT_BEGIN_TIME, mulai)
                .putExtra(android.provider.CalendarContract.EXTRA_EVENT_END_TIME, mulai + 60L * 60 * 1000)
                .putExtra(android.provider.CalendarContract.Events.HAS_ALARM, 1)
                .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (Exception e) {
            android.widget.Toast.makeText(MainActivity.this, "Aplikasi kalender tidak ditemukan", android.widget.Toast.LENGTH_SHORT).show();
        }
    }
    @JavascriptInterface public String privasiDaftar() { return PrivacyMode.daftarJson(MainActivity.this); }
    @JavascriptInterface public void privasiSet(String pkg, boolean blok) { PrivacyMode.set(MainActivity.this, pkg, blok); }
    @JavascriptInterface public void salinLinkGame(String url) {
        runOnUiThread(() -> ((android.content.ClipboardManager) getSystemService(CLIPBOARD_SERVICE))
                .setPrimaryClip(android.content.ClipData.newPlainText("Link game", url)));
    }
    @JavascriptInterface public void bukaTautan(String url) {
        if (!"https://www.tiktok.com/@nazz38210".equals(url) && !"https://discord.gg/BHGxGFGph".equals(url)) return;
        try {
            android.content.Intent i = new android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(url));
            i.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (Exception e) {}
    }
    @JavascriptInterface public int suaraNova() { return NovaSuara.sid(this); }
    /** Memilih suara NovaVoice, memutar contoh, dan melaporkan berapa lama sampai bunyi pertama keluar. */
    @JavascriptInterface public void pilihSuaraNova(int sid) {
        if (sid < 0 || sid > 9) return;
        getSharedPreferences("p", MODE_PRIVATE).edit().putInt("nova_sid", sid).apply();
        PiperSuara.berhenti();
        final long t0 = android.os.SystemClock.elapsedRealtime();
        NovaSuara.bicara(this, "Halo, aku NIKO.", 1f, 1f, null, () -> {
            final long ms = android.os.SystemClock.elapsedRealtime() - t0;
            runOnUiThread(() -> w.evaluateJavascript("window.__novaMulai&&__novaMulai(" + ms + ")", null));
        });
    }
    @JavascriptInterface public void bukaProyek() {
        startActivity(new android.content.Intent(this, ProyekActivity.class));
    }
    @JavascriptInterface public void buatGameGithub(String ide, String tugas) {
        startActivity(new android.content.Intent(this, GitHubActivity.class).putExtra("gameNama", ide).putExtra("gameTugas", tugas));
    }
    @JavascriptInterface public void buatGameGithub3d(String ide, String tugas) {
        startActivity(new android.content.Intent(this, GitHubActivity.class).putExtra("gameNama", ide).putExtra("gameTugas", tugas).putExtra("game3d", true));
    }
    /** Cerita siap pakai: repo baru berisi mesin 3D RPG dan game-config.js dari cerita itu, tanpa AI. */
    @JavascriptInterface public void buatGameGithub3dCerita(String judul, String isiConfig) {
        startActivity(new android.content.Intent(this, GitHubActivity.class).putExtra("gameNama", judul).putExtra("gameConfig", isiConfig).putExtra("game3d", true));
    }
    @JavascriptInterface public void bukaGameSaya() {
        startActivity(new android.content.Intent(this, GameSayaActivity.class));
    }
    @JavascriptInterface public void bukaClaude() {
        startActivity(new android.content.Intent(this, ClaudeKeyActivity.class));
    }
    @JavascriptInterface public void bukaTerminal() {
        startActivity(new android.content.Intent(this, TerminalActivity.class));
    }
    @JavascriptInterface public void bukaKoneksi() {
        startActivity(new android.content.Intent(this, KoneksiActivity.class));
    }
    @JavascriptInterface public void bukaGithub() {
        startActivity(new android.content.Intent(this, GitHubActivity.class));
    }
    /** Menjalankan perintah tindakan dari chat. Mengembalikan hasilnya, atau "" kalau itu pertanyaan biasa untuk AI. */
    @JavascriptInterface public String perintah(String teks) {
        NikoPerintah p = NikoPerintah.baca(teks);
        if (p == null) return "";
        try {
            switch (p.jenis) {
                case PROYEK:
                    bukaProyek();
                    return "Membuka Buat proyek.";
                case GITHUB:
                    bukaGithub();
                    return "Membuka GitHub.";
                case CARI_PROYEK:
                    startActivity(new android.content.Intent(this, GitHubActivity.class).putExtra("cari", p.nilai));
                    return "Membuka GitHub, mencari proyek: " + p.nilai;
                case TUGAS_GITHUB: {
                    String[] bagi = p.nilai.split("\n", 2);
                    startActivity(new android.content.Intent(this, GitHubActivity.class).putExtra("cari", bagi[0]).putExtra("tugas", bagi[1]));
                    return "Membuka GitHub, repo " + bagi[0] + ". Tugasnya: " + bagi[1] + ". Kamu akan diminta setuju dulu sebelum ada yang diubah.";
                }
                case SITUS:
                    startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(p.nilai))
                        .addCategory(android.content.Intent.CATEGORY_BROWSABLE));
                    return "Membuka " + p.nilai;
                default:
                    android.content.pm.PackageManager pm = getPackageManager();
                    android.content.Intent q = new android.content.Intent(android.content.Intent.ACTION_MAIN).addCategory(android.content.Intent.CATEGORY_LAUNCHER);
                    String paket = null, nama = null;
                    java.util.List<String> mirip = new java.util.ArrayList<>();
                    for (android.content.pm.ResolveInfo r : pm.queryIntentActivities(q, 0)) {
                        String l = String.valueOf(r.loadLabel(pm));
                        if (l.equalsIgnoreCase(p.nilai)) { paket = r.activityInfo.packageName; nama = l; mirip.clear(); break; }
                        if (l.toLowerCase(java.util.Locale.ROOT).contains(p.nilai) && !mirip.contains(l)) {
                            mirip.add(l); paket = r.activityInfo.packageName; nama = l;
                        }
                    }
                    if (mirip.size() > 1) return "Ada beberapa aplikasi yang mirip: " + android.text.TextUtils.join(", ", mirip) + ". Sebut nama lengkapnya.";
                    if (paket == null) return "Aplikasi \"" + p.nilai + "\" tidak ditemukan di HP ini. Daftar aplikasinya ada di Pengaturan > Jendela Mengambang.";
                    android.content.Intent buka = pm.getLaunchIntentForPackage(paket);
                    if (buka == null) return nama + " terpasang tapi tidak bisa dibuka dari sini.";
                    startActivity(buka);
                    return "Membuka " + nama + ".";
            }
        } catch (Exception e) {
            return "Gagal menjalankan perintah: " + Pesan.indo(e);
        }
    }
    @JavascriptInterface public void robotBersuara(boolean on) { SuaraBola.aktif = on; if (!on) SuaraBola.berhenti(); }
    protected void onCreate(Bundle b) { SuaraBola.init(this);
                                        super.onCreate(b);

                                                loader = new WebViewAssetLoader.Builder()
                                                                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                                                                                .build();

                                                                                        w = new WebView(this);
                                                                                                setContentView(w);

                                                                                                        WebSettings s = w.getSettings();
                                                                                                                s.setJavaScriptEnabled(true);
                                                                                                                        s.setDomStorageEnabled(true);

                                                                                                                                // Jembatan agar JavaScript bisa memanggil Android.startScreenCapture()
                                                                                                                                        w.addJavascriptInterface(this, "Android");
                                                                                                                                        w.addJavascriptInterface(new FloatingBridge(MainActivity.this), "Jendela");
                                                                                                                                        w.addJavascriptInterface(new ZipBridge(MainActivity.this), "Zip");
                                                                                                                                        w.addJavascriptInterface(new BerkasBridge(MainActivity.this, w), "Berkas");

                                                                                                                                                w.setWebChromeClient(new WebChromeClient() {
    @Override public void onPermissionRequest(final android.webkit.PermissionRequest req) {
        runOnUiThread(() -> {
            boolean kamera = false, dalam = "appassets.androidplatform.net".equals(req.getOrigin().getHost());
            for (String r : req.getResources()) if (android.webkit.PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) kamera = true;
            if (kamera && dalam && checkSelfPermission(android.Manifest.permission.CAMERA) == android.content.pm.PackageManager.PERMISSION_GRANTED) {
                req.grant(new String[]{android.webkit.PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            } else req.deny();
        });
    }
});
w.setWebViewClient(new WebViewClient() {
                                                                                                                                                            @Override
                                                                                                                                                                        public void onPageFinished(WebView v, String url) { jalankanAksiCepat(); kirimTanyaTerminal(); }
  @Override
  public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                                                                                                                                                                                        return loader.shouldInterceptRequest(r.getUrl());
                                                                                                                                                                                                    }
                                                                                                                                                                                                            });

                                                                                                                                                                                                                    w.setWebChromeClient(new WebChromeClient() {
                                                                                                                                                                                                                     @Override
                                                                                                                                                                                                                     public void onPermissionRequest(final android.webkit.PermissionRequest request) {
                                                                                                                                                                                                                         runOnUiThread(() -> {
                                                                                                                                                                                                                             // Hanya kamera, hanya untuk halaman bawaan aplikasi, dan hanya kalau pengguna sudah memberi izin Android. Selain itu ditolak.
                                                                                                                                                                                                                             android.net.Uri asal = request.getOrigin();
                                                                                                                                                                                                                             String[] minta = request.getResources();
                                                                                                                                                                                                                             boolean boleh = asal != null && "https".equals(asal.getScheme()) && "appassets.androidplatform.net".equals(asal.getHost())
                                                                                                                                                                                                                                 && minta.length == 1 && android.webkit.PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(minta[0])
                                                                                                                                                                                                                                 && checkSelfPermission(android.Manifest.permission.CAMERA) == android.content.pm.PackageManager.PERMISSION_GRANTED;
                                                                                                                                                                                                                             if (boleh) request.grant(minta); else request.deny();
                                                                                                                                                                                                                         });
                                                                                                                                                                                                                         }   
                                                                                                                                                                                                                                @Override
                                                                                                                                                                                                                                            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> c,
                                                                                                                                                                                                                                                                                         FileChooserParams p) {
                                                                                                                                                                                                                                                                                                         if (cb != null) cb.onReceiveValue(null);
                                                                                                                                                                                                                                                                                                                         cb = c;
                                                                                                                                                                                                                                                                                                                                         try {
                                                                                                                                                                                                                                                                                                                                                             startActivityForResult(p.createIntent(), REQ_FILE_CHOOSER);
                                                                                                                                                                                                                                                                                                                                                                             } catch (ActivityNotFoundException e) {
                                                                                                                                                                                                                                                                                                                                                                                                 cb = null;
                                                                                                                                                                                                                                                                                                                                                                                                                     return false;
                                                                                                                                                                                                                                                                                                                                                                                                                                     }
                                                                                                                                                                                                                                                                                                                                                                                                                                                     return true;
                                                                                                                                                                                                                                                                                                                                                                                                                                                                 }
                                                                                                                                                                                                                                                                                                                                                                                                                                                                         });

                                                                                                                                                                                                                                                                                                                                                                                                     if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO)
                                                                                                                                                                                                                                                                                                                                                                                                        != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                                                                                                                                                                                                                                                                                                                                                                                                            requestPermissions(new String[]{android.Manifest.permission.RECORD_AUDIO}, 77);
                                                                                                                                                                                                                                                                                                                                                                                                            }                                                                    
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 w.addJavascriptInterface(new NikoBridge(), "NikoNative");
        w.addJavascriptInterface(new Object() {
            
    
    
    @android.webkit.JavascriptInterface
            public void kostum(int sh, int col, String isi) {
MainActivity.this.getSharedPreferences("p", android.content.Context.MODE_PRIVATE).edit()
.putInt("k_shape", sh).putInt("k_color", col == 0 ? 0 : (0xFF000000 | col)).putString("k_isi", isi == null ? "" : isi).apply();
}
@android.webkit.JavascriptInterface
public String simpanGambar(String data) {
                try {
                    if (android.os.Build.VERSION.SDK_INT < 29) return "Gagal: butuh Android 10 ke atas";
                    int k = data.indexOf(",");
                    byte[] b = android.util.Base64.decode(k >= 0 ? data.substring(k + 1) : data, android.util.Base64.DEFAULT);
                    android.content.ContentValues cv = new android.content.ContentValues();
                    cv.put(android.provider.MediaStore.Images.Media.DISPLAY_NAME, "niko-gambar-" + System.currentTimeMillis() + ".jpg");
                    cv.put(android.provider.MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
                    cv.put(android.provider.MediaStore.Images.Media.RELATIVE_PATH, "Pictures/AI Asisten");
                    android.net.Uri u = MainActivity.this.getContentResolver().insert(android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI, cv);
                    if (u == null) return "Gagal: tidak bisa membuat file";
                    java.io.OutputStream o = MainActivity.this.getContentResolver().openOutputStream(u);
                    o.write(b);
                    o.close();
                    return "OK";
                } catch (Exception e) {
                    return "Gagal: " + Pesan.indo(e);
                }
            }
        }, "NikoSimpan");
        w.setDownloadListener(new android.webkit.DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent, String contentDisposition, String mimeType, long contentLength) {
                try {
                    String name = android.webkit.URLUtil.guessFileName(url, contentDisposition, mimeType);
                    android.app.DownloadManager.Request rq = new android.app.DownloadManager.Request(android.net.Uri.parse(url));
                    rq.setMimeType(mimeType);
                    String cookie = android.webkit.CookieManager.getInstance().getCookie(url);
                    if (cookie != null) rq.addRequestHeader("Cookie", cookie);
                    rq.addRequestHeader("User-Agent", userAgent);
                    rq.setTitle(name);
                    rq.allowScanningByMediaScanner();
                    rq.setNotificationVisibility(android.app.DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                    rq.setDestinationInExternalPublicDir(android.os.Environment.DIRECTORY_PICTURES, name);
                    ((android.app.DownloadManager) getSystemService(android.content.Context.DOWNLOAD_SERVICE)).enqueue(rq);
                    android.widget.Toast.makeText(MainActivity.this, "Mengunduh gambar ke galeri...", android.widget.Toast.LENGTH_SHORT).show();
                } catch (Exception e) {
                    android.widget.Toast.makeText(MainActivity.this, "Gagal menyimpan: " + Pesan.indo(e), android.widget.Toast.LENGTH_LONG).show();
                }
            }
        });
        bacaAksiCepat(getIntent());
        bacaTanyaTerminal(getIntent());
        w.loadUrl("https://appassets.androidplatform.net/assets/index.html");
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     }

                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         class NikoBridge {
        @JavascriptInterface
        public void startBg() {
            runOnUiThread(() -> { try {
                Intent i = new Intent(MainActivity.this, VoiceService.class);
                if (android.os.Build.VERSION.SDK_INT >= 26) startForegroundService(i); else startService(i);
            } catch (Exception e) {} });
        }
        @JavascriptInterface
        public void stopBg() { runOnUiThread(() -> stopService(new Intent(MainActivity.this, VoiceService.class))); }
        @JavascriptInterface
        public void openAccess() { runOnUiThread(() -> startActivity(new Intent(android.provider.Settings.ACTION_ACCESSIBILITY_SETTINGS))); }
        @JavascriptInterface
        public void openBattery() { runOnUiThread(() -> startActivity(new Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))); }

        @android.webkit.JavascriptInterface
public void mulut(boolean on) { RobotBodyView.mulutGlobal(on); }
android.speech.SpeechRecognizer sr;
        void js(final String s) {
            w.post(() -> w.evaluateJavascript("try{window." + s + "}catch(e){}", null));
        }
        @JavascriptInterface
        public void listen(final String lang) {
            runOnUiThread(() -> {
                try {
                    if (!android.speech.SpeechRecognizer.isRecognitionAvailable(MainActivity.this)) {
                        js("onNikoError('tidak tersedia')");
                        return;
                    }
                    if (sr != null) sr.destroy();
                    sr = android.speech.SpeechRecognizer.createSpeechRecognizer(MainActivity.this);
                    sr.setRecognitionListener(new android.speech.RecognitionListener() {
                        public void onReadyForSpeech(android.os.Bundle b) { js("onNikoState('listen')"); }
                        public void onBeginningOfSpeech() {}
                        public void onRmsChanged(float v) { js("onNikoRms(" + v + ")"); }
                        public void onBufferReceived(byte[] b) {}
                        public void onEndOfSpeech() {}
                        public void onError(int e) { js("onNikoError('" + e + "')"); }
                        public void onResults(android.os.Bundle b) {
                            java.util.ArrayList<String> l = b.getStringArrayList(android.speech.SpeechRecognizer.RESULTS_RECOGNITION);
                            if (l != null && !l.isEmpty()) js("onNikoResult(" + org.json.JSONObject.quote(l.get(0)) + ")");
                            else js("onNikoError('7')");
                        }
                        public void onPartialResults(android.os.Bundle b) {}
                        public void onEvent(int t, android.os.Bundle b) {}
                    });
                    Intent i = new Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                    i.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_MODEL, android.speech.RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                    i.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE, lang);
                    sr.startListening(i);
                } catch (Exception e) {
                    js("onNikoError('tidak tersedia')");
                }
            });
        }
        @JavascriptInterface
        public void stop() {
            runOnUiThread(() -> { if (sr != null) { sr.destroy(); sr = null; } });
        }
    }

    // Dipanggil dari JavaScript: Android.startScreenCapture()
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             @JavascriptInterface
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 public void startScreenCapture() {
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         runOnUiThread(() -> {
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     projectionManager = (MediaProjectionManager)
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         getSystemService(MEDIA_PROJECTION_SERVICE);
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     startActivityForResult(projectionManager.createScreenCaptureIntent(),
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         REQ_SCREEN_CAPTURE);
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 });
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     }
@android.webkit.JavascriptInterface
public void saveName(String n) {
MainActivity.this.getSharedPreferences("p", android.content.Context.MODE_PRIVATE).edit().putString("nama", n == null ? "" : n.trim()).apply();
}
@android.webkit.JavascriptInterface
public void saveJeda(String n) {
MainActivity.this.getSharedPreferences("p", android.content.Context.MODE_PRIVATE).edit().putString("jeda", n).apply();
}
@android.webkit.JavascriptInterface
public String token() { return NikoLogin.token(); }
@android.webkit.JavascriptInterface
public void saveUkuran(String n) {
MainActivity.this.getSharedPreferences("p", android.content.Context.MODE_PRIVATE).edit().putString("ukuran", n).apply();
}
@android.webkit.JavascriptInterface
public String ambilRiwayat() {
return getSharedPreferences("p", 0).getString("riwayat_bola", "[]");
}
@android.webkit.JavascriptInterface
public void reaksi(final String aksi, final String teks) {
runOnUiThread(() -> RobotBodyView.aksiGlobal(aksi, teks));
}
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         @Override
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             protected void onActivityResult(int rc, int res, Intent d) {
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     super.onActivityResult(rc, res, d);
        NikoLogin.hasil(MainActivity.this, rc, d);

                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             if (rc == REQ_FILE_CHOOSER) {
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         if (cb != null) {
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         cb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, d));
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         cb = null;
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     }
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 return;
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         }

                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 if (rc == REQ_SCREEN_CAPTURE) {
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             if (res == RESULT_OK && d != null) {
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             Intent svc = new Intent(this, AssistService.class);
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             svc.putExtra("resultCode", res);
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             svc.putExtra("data", d);
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             if (Build.VERSION.SDK_INT >= 26) {
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 startForegroundService(svc);
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 } else {
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     startService(svc);
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     }
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 } else {
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 w.evaluateJavascript("onScreenCaptureDenied()", null);
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             }
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     }
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         }

                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             @Override
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 public void onBackPressed() {
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         if (w.canGoBack()) {
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     w.goBack();
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             } else {
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         super.onBackPressed();
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 }
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     }
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     
    // NIKO_LOGIN_PINDAH
    @android.webkit.JavascriptInterface
    public void loginGoogle() { NikoLogin.mulai(MainActivity.this, MainActivity.this.w); }
    @android.webkit.JavascriptInterface
    public String tukarData(String isi) { return DataAkun.tukarWeb(MainActivity.this, isi); }
    @android.webkit.JavascriptInterface
    public void logoutGoogle() { NikoLogin.keluar(MainActivity.this, MainActivity.this.w); }
    @android.webkit.JavascriptInterface
    public String akun() { return NikoLogin.akun(MainActivity.this, MainActivity.this.w); }
}
