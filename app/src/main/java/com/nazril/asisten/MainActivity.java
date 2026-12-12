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
    @JavascriptInterface public String daftarSuara() { return SuaraBola.daftarSuara(); }
    @JavascriptInterface public void pilihSuara(String n) { SuaraBola.pilihSuara(n); }
    @JavascriptInterface public void tesSuara() { SuaraBola.bicara("Halo, aku NIKO. Suara ini sudah dipilih."); }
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
                else if (em.contains("MENUNGGU")) jawaban = "Akunmu sedang menunggu persetujuan admin. Kamu bisa chat setelah disetujui, silakan hubungi admin.";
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
                hasil = "{\"galat\":\"" + String.valueOf(e.getMessage()).replace("\"", "'") + "\"}";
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
    @JavascriptInterface public void bukaTautan(String url) {
        if (!"https://www.tiktok.com/@nazz38210".equals(url) && !"https://discord.gg/BHGxGFGph".equals(url)) return;
        try {
            android.content.Intent i = new android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(url));
            i.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (Exception e) {}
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

                                                                                                                                                w.setWebViewClient(new WebViewClient() {
                                                                                                                                                            @Override
                                                                                                                                                                        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                                                                                                                                                                                        return loader.shouldInterceptRequest(r.getUrl());
                                                                                                                                                                                                    }
                                                                                                                                                                                                            });

                                                                                                                                                                                                                    w.setWebChromeClient(new WebChromeClient() {
                                                                                                                                                                                                                     @Override
                                                                                                                                                                                                                     public void onPermissionRequest(final android.webkit.PermissionRequest request) {
                                                                                                                                                                                                                         runOnUiThread(() -> request.grant(request.getResources()));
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
                    return "Gagal: " + e.getMessage();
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
                    android.widget.Toast.makeText(MainActivity.this, "Gagal menyimpan: " + e.getMessage(), android.widget.Toast.LENGTH_LONG).show();
                }
            }
        });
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
                        public void onRmsChanged(float v) {}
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
    public void logoutGoogle() { NikoLogin.keluar(MainActivity.this, MainActivity.this.w); }
    @android.webkit.JavascriptInterface
    public String akun() { return NikoLogin.akun(MainActivity.this, MainActivity.this.w); }
}
