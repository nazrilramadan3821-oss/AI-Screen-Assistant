package com.nazril.nikoadmin;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.os.SystemClock;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.webkit.WebViewAssetLoader;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

public class MainActivity extends Activity {
    static final String SERVER = "https://niko-gemini.nazril-niko.workers.dev";
    static final String ALIAS = "niko_admin_kunci";
    static final int MINTA_KUNCI = 7;
    static final int MINTA_CSV = 8;
    static final long JEDA_KUNCI_MS = 30000;

    WebView w;
    boolean terbuka = false;
    boolean dimuat = false;
    long henti = 0;
    byte[] csvIsi;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        w = new WebView(this);
        w.setBackgroundColor(0xFF050A1A);
        setContentView(w);
        w.setVisibility(View.INVISIBLE);
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        final WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        w.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return loader.shouldInterceptRequest(r.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return !"appassets.androidplatform.net".equals(r.getUrl().getHost());
            }
        });
        w.addJavascriptInterface(new Api(), "Api");
        minta();
    }

    // Kunci layar HP (sidik jari, PIN, pola) sebelum panel dibuka.
    void minta() {
        KeyguardManager km = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
        if (km != null && km.isDeviceSecure()) {
            Intent i = km.createConfirmDeviceCredentialIntent("Admin Niko", "Buka kunci untuk masuk");
            if (i != null) {
                startActivityForResult(i, MINTA_KUNCI);
                return;
            }
        }
        buka();
    }

    void buka() {
        terbuka = true;
        w.setVisibility(View.VISIBLE);
        if (!dimuat) {
            dimuat = true;
            w.loadUrl("https://appassets.androidplatform.net/assets/index.html");
        } else {
            w.evaluateJavascript("window.dibuka&&window.dibuka()", null);
        }
    }

    @Override
    protected void onActivityResult(int req, int hasil, Intent data) {
        super.onActivityResult(req, hasil, data);
        if (req == MINTA_KUNCI) {
            if (hasil == RESULT_OK) buka();
            else finish();
        } else if (req == MINTA_CSV) {
            final byte[] isi = csvIsi;
            csvIsi = null;
            if (hasil != RESULT_OK || data == null || data.getData() == null || isi == null) {
                hasilCsv(false, "Unduhan CSV dibatalkan");
                return;
            }
            try {
                OutputStream o = getContentResolver().openOutputStream(data.getData(), "wt");
                o.write(isi);
                o.close();
                hasilCsv(true, "CSV tersimpan");
            } catch (Exception e) {
                hasilCsv(false, "Gagal menyimpan CSV");
            }
        }
    }

    @Override
    protected void onStop() {
        super.onStop();
        henti = SystemClock.elapsedRealtime();
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (terbuka && SystemClock.elapsedRealtime() - henti > JEDA_KUNCI_MS) {
            terbuka = false;
            w.setVisibility(View.INVISIBLE);
            minta();
        }
    }

    // ===== Penyimpanan kunci admin terenkripsi (Android Keystore) =====
    SharedPreferences pref() {
        return getSharedPreferences("admin", MODE_PRIVATE);
    }

    static SecretKey kunciAes() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (!ks.containsAlias(ALIAS)) {
            KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            g.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .build());
            g.generateKey();
        }
        return (SecretKey) ks.getKey(ALIAS, null);
    }

    static String kunci(String teks) throws Exception {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, kunciAes());
        byte[] ct = c.doFinal(teks.getBytes("UTF-8"));
        return Base64.encodeToString(c.getIV(), Base64.NO_WRAP) + ":" + Base64.encodeToString(ct, Base64.NO_WRAP);
    }

    static String buka(String simpan) throws Exception {
        String[] p = simpan.split(":");
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, kunciAes(), new GCMParameterSpec(128, Base64.decode(p[0], Base64.NO_WRAP)));
        return new String(c.doFinal(Base64.decode(p[1], Base64.NO_WRAP)), "UTF-8");
    }

    String kunciAdmin() {
        try {
            String s = pref().getString("k", "");
            return s.isEmpty() ? "" : buka(s);
        } catch (Exception e) {
            return "";
        }
    }

    // Hasil dikirim balik ke halaman: window.__balas(id, status, teks)
    void balas(final String id, final int status, final String teks) {
        final String js = "window.__balas(" + JSONObject.quote(id) + "," + status + "," + JSONObject.quote(teks) + ")";
        runOnUiThread(new Runnable() {
            public void run() {
                w.evaluateJavascript(js, null);
            }
        });
    }

    void hasilCsv(boolean ok, String teks) {
        final String js = "window.hasilCsv&&window.hasilCsv(" + ok + "," + JSONObject.quote(teks) + ")";
        runOnUiThread(new Runnable() {
            public void run() {
                w.evaluateJavascript(js, null);
            }
        });
    }

    String http(String metode, String jalur, String badan, String kunci) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(SERVER + jalur).openConnection();
        c.setRequestMethod(metode);
        c.setConnectTimeout(10000);
        c.setReadTimeout(25000);
        c.setRequestProperty("X-Admin-Key", kunci);
        c.setRequestProperty("Accept", "application/json");
        if (badan != null && !badan.isEmpty()) {
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json");
            OutputStream o = c.getOutputStream();
            o.write(badan.getBytes("UTF-8"));
            o.close();
        }
        int st = c.getResponseCode();
        InputStream in = st < 400 ? c.getInputStream() : c.getErrorStream();
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        if (in != null) {
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
        }
        return st + "\n" + bo.toString("UTF-8");
    }

    // Tukar kunci utama dengan token perangkat. Gagal apa pun = kembalikan kunci utama (cara lama).
    String tukar(String utama) {
        try {
            String nama = android.os.Build.MODEL == null ? "Perangkat" : android.os.Build.MODEL;
            String h = http("POST", "/api/admin/masuk", new JSONObject().put("nama", nama).toString(), utama);
            int i = h.indexOf('\n');
            if (Integer.parseInt(h.substring(0, i)) != 200) return utama;
            String t = new JSONObject(h.substring(i + 1)).optString("token", "");
            return t.startsWith("adm_") ? t : utama;
        } catch (Exception e) {
            return utama;
        }
    }

    void kerjakan(final String id, final String metode, final String jalur, final String badan, final String kunci, final boolean simpanBila200) {
        new Thread(new Runnable() {
            public void run() {
                try {
                    String h = http(metode, jalur, badan, kunci);
                    int i = h.indexOf('\n');
                    int st = Integer.parseInt(h.substring(0, i));
                    if (simpanBila200 && st == 200) pref().edit().putString("k", kunci(kunci)).apply();
                    balas(id, st, h.substring(i + 1));
                } catch (Exception e) {
                    balas(id, 0, String.valueOf(e.getMessage()));
                }
            }
        }).start();
    }

    class Api {
        @JavascriptInterface
        public boolean adaKunci() {
            return !kunciAdmin().isEmpty();
        }

        // Kunci utama hanya dipakai sekali: ditukar dengan token perangkat yang bisa dicabut dari server.
        // Kalau server belum mendukung, kunci utama tetap disimpan (cara lama).
        @JavascriptInterface
        public void masuk(final String id, final String kunciUtama) {
            final String k = kunciUtama == null ? "" : kunciUtama.trim();
            new Thread(new Runnable() {
                public void run() {
                    try {
                        String h = http("GET", "/api/admin/users?limit=1", null, k);
                        int i = h.indexOf('\n');
                        int st = Integer.parseInt(h.substring(0, i));
                        if (st == 200) pref().edit().putString("k", kunci(tukar(k))).apply();
                        balas(id, st, h.substring(i + 1));
                    } catch (Exception e) {
                        balas(id, 0, String.valueOf(e.getMessage()));
                    }
                }
            }).start();
        }

        // Dipanggil saat aplikasi dibuka: pemasangan lama yang masih memegang kunci utama ditukar ke token.
        @JavascriptInterface
        public void tukarKunci() {
            new Thread(new Runnable() {
                public void run() {
                    try {
                        String k = kunciAdmin();
                        if (k.isEmpty() || k.startsWith("adm_")) return;
                        String t = tukar(k);
                        if (!t.equals(k)) pref().edit().putString("k", kunci(t)).apply();
                    } catch (Exception ignored) {
                    }
                }
            }).start();
        }

        @JavascriptInterface
        public void keluar() {
            pref().edit().remove("k").apply();
        }

        @JavascriptInterface
        public void panggil(String id, String metode, String jalur, String badan) {
            if (!jalur.startsWith("/api/admin/")) {
                balas(id, 400, "{\"error\":\"Alamat tidak diizinkan\"}");
                return;
            }
            kerjakan(id, metode, jalur, badan, kunciAdmin(), false);
        }

        // Ambil CSV pengguna dari server, lalu minta HP membuka pemilih lokasi simpan (tanpa izin tambahan).
        @JavascriptInterface
        public void unduhCsv(final String id) {
            final String kunci = kunciAdmin();
            new Thread(new Runnable() {
                public void run() {
                    try {
                        HttpURLConnection c = (HttpURLConnection) new URL(SERVER + "/api/admin/export.csv").openConnection();
                        c.setConnectTimeout(10000);
                        c.setReadTimeout(25000);
                        c.setRequestProperty("X-Admin-Key", kunci);
                        int st = c.getResponseCode();
                        InputStream in = st < 400 ? c.getInputStream() : c.getErrorStream();
                        ByteArrayOutputStream bo = new ByteArrayOutputStream();
                        if (in != null) {
                            byte[] buf = new byte[4096];
                            int n;
                            while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
                        }
                        if (st != 200) {
                            balas(id, st, bo.toString("UTF-8"));
                            return;
                        }
                        String nama = "pengguna-niko.csv";
                        String cd = c.getHeaderField("Content-Disposition");
                        if (cd != null) {
                            java.util.regex.Matcher m = java.util.regex.Pattern.compile("filename=\"([A-Za-z0-9._-]{1,80})\"").matcher(cd);
                            if (m.find()) nama = m.group(1);
                        }
                        csvIsi = bo.toByteArray();
                        final String namaFile = nama;
                        runOnUiThread(new Runnable() {
                            public void run() {
                                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                                i.addCategory(Intent.CATEGORY_OPENABLE);
                                i.setType("text/csv");
                                i.putExtra(Intent.EXTRA_TITLE, namaFile);
                                startActivityForResult(i, MINTA_CSV);
                            }
                        });
                        balas(id, 202, namaFile);
                    } catch (Exception e) {
                        balas(id, 0, String.valueOf(e.getMessage()));
                    }
                }
            }).start();
        }

        @JavascriptInterface
        public void salin(final String teks) {
            runOnUiThread(new Runnable() {
                public void run() {
                    android.content.ClipboardManager cm = (android.content.ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                    if (cm != null) cm.setPrimaryClip(android.content.ClipData.newPlainText("kode", teks));
                }
            });
        }

        @JavascriptInterface
        public String server() {
            return SERVER;
        }
    }
}
