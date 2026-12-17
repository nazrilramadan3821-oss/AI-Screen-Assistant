package com.nazril.asisten;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ContentValues;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import org.json.JSONObject;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * Buat proyek web satu file dengan AI, periksa, jalankan di WebView terisolasi,
 * tangkap error JavaScript, dan minta AI memperbaikinya (maksimal 3 kali).
 */
public class ProyekActivity extends Activity {
    private WebView web;
    private EditText kolom;
    private TextView status;
    private Button buat, simpan, berhenti;
    private String kode = "", ide = "";
    private final List<String> error = new ArrayList<>();
    private final Handler h = new Handler(Looper.getMainLooper());
    private int sesi = 0;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setBackgroundColor(Color.parseColor("#0f172a"));
        l.setFitsSystemWindows(true);
        int p = (int) (12 * getResources().getDisplayMetrics().density);
        l.setPadding(p, p, p, p);
        TextView judul = new TextView(this);
        judul.setText("Buat proyek web");
        judul.setTextSize(24);
        judul.setTypeface(Typeface.DEFAULT_BOLD);
        judul.setTextColor(Color.WHITE);
        l.addView(judul);
        kolom = new EditText(this);
        kolom.setHint("Mau bikin apa? contoh: kalkulator dengan tombol besar");
        kolom.setTextColor(Color.WHITE);
        kolom.setHintTextColor(Color.parseColor("#64748b"));
        kolom.setTextSize(15);
        kolom.setMaxLines(3);
        kolom.setPadding(dp(14), dp(12), dp(14), dp(12));
        kolom.setBackground(bentuk(Color.parseColor("#0b1220"), Color.parseColor("#334155")));
        LinearLayout.LayoutParams lk = new LinearLayout.LayoutParams(-1, -2);
        lk.topMargin = dp(10); lk.bottomMargin = dp(8);
        l.addView(kolom, lk);
        buat = tombol(l, "Buat dan jalankan", () -> mulai());
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        l.addView(bar);
        berhenti = tombolBaris(bar, "Berhenti", () -> { sesi++; h.removeCallbacksAndMessages(null); selesai("Dihentikan."); });
        simpan = tombolBaris(bar, "Simpan ke Download", () -> simpan());
        status = new TextView(this);
        status.setPadding(0, dp(10), 0, dp(10));
        status.setTextSize(13);
        status.setTextColor(Color.parseColor("#94a3b8"));
        status.setText("Tulis mau bikin apa. AI menulis kodenya, memeriksa, menjalankan di bawah ini, dan memperbaiki sendiri kalau error.\nPermintaan dan kodenya dikirim ke server NIKO.");
        l.addView(status);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setBlockNetworkLoads(true);
        // Kode buatan AI: tanpa jembatan ke Android, tanpa internet, tanpa pindah halaman.
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(ConsoleMessage m) {
                if (m.messageLevel() == ConsoleMessage.MessageLevel.ERROR && error.size() < 10)
                    error.add("baris " + m.lineNumber() + ": " + m.message());
                return true;
            }
        });
        web.setBackgroundColor(Color.WHITE);
        l.addView(web, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(l);
        selesai(null);
    }

    @Override protected void onDestroy() {
        sesi++;
        h.removeCallbacksAndMessages(null);
        web.destroy();
        super.onDestroy();
    }

    private int dp(int v) { return (int) (v * getResources().getDisplayMetrics().density + 0.5f); }

    private GradientDrawable bentuk(int isi, int garis) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(isi);
        g.setCornerRadius(dp(12));
        if (garis != 0) g.setStroke(dp(1), garis);
        return g;
    }

    private void gaya(Button v, boolean utama) {
        v.setAllCaps(false);
        v.setTextSize(14);
        v.setStateListAnimator(null);
        v.setMinHeight(0); v.setMinimumHeight(dp(48));
        v.setTextColor(Color.WHITE);
        if (utama) { v.setTypeface(Typeface.DEFAULT_BOLD); v.setBackground(bentuk(Color.parseColor("#6366f1"), 0)); }
        else v.setBackground(bentuk(Color.parseColor("#1e293b"), Color.parseColor("#334155")));
    }

    private Button tombol(LinearLayout l, String t, Runnable r) {
        Button v = new Button(this);
        v.setText(t);
        gaya(v, true);
        v.setOnClickListener(x -> r.run());
        l.addView(v);
        return v;
    }

    private Button tombolBaris(LinearLayout bar, String t, Runnable r) {
        Button v = new Button(this);
        v.setText(t);
        gaya(v, false);
        v.setOnClickListener(x -> r.run());
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, -2, 1f);
        if (bar.getChildCount() > 0) lp.leftMargin = dp(8);
        bar.addView(v, lp);
        return v;
    }

    private void selesai(String pesan) {
        if (pesan != null) status.setText(pesan);
        buat.setEnabled(true);
        kolom.setEnabled(true);
        berhenti.setVisibility(android.view.View.GONE);
        simpan.setVisibility(kode.isEmpty() ? android.view.View.GONE : android.view.View.VISIBLE);
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    private void mulai() {
        String q = kolom.getText().toString().trim();
        if (q.isEmpty() || q.length() > 1500) { status.setText("Tulis dulu mau bikin apa (maksimal 1500 karakter)."); return; }
        // Kalau sudah ada hasil, permintaan baru dianggap revisi.
        String prompt = kode.isEmpty()
            ? "Buat aplikasi web kecil untuk layar HP: " + q + "\nSatu file HTML lengkap dengan CSS dan JavaScript di dalamnya, tanpa library atau file luar, ringkas (di bawah 250 baris). Balas HANYA kodenya."
            : "Ubah aplikasi web ini sesuai permintaan: " + q + "\nBalas HANYA file HTML lengkap hasil akhirnya.\n-----\n" + kode;
        ide = q;
        sesi++;
        buat.setEnabled(false);
        kolom.setEnabled(false);
        simpan.setVisibility(android.view.View.GONE);
        berhenti.setVisibility(android.view.View.VISIBLE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        status.setText("✍️ AI menulis kode...");
        minta(prompt, sesi, html -> {
            status.setText("🔍 AI memeriksa kode sebelum dijalankan...");
            minta("Periksa file HTML ini: salah ketik, kurung hilang, fungsi atau id yang tidak ada, fitur yang belum jalan. Permintaan awal: " + ide
                + "\nKalau sudah benar balas: AMAN. Kalau ada masalah, balas HANYA file HTML lengkap yang sudah diperbaiki.\n-----\n" + html, sesi,
                cek -> jalankan(utuh(cek) ? cek : html, 0));
        });
    }

    private static boolean utuh(String t) {
        String k = t.toLowerCase();
        return k.contains("<html") && k.contains("</html>");
    }

    private void jalankan(String html, int percobaan) {
        if (!utuh(html)) { selesai("Kode dari AI terpotong. Coba minta aplikasi yang lebih sederhana."); return; }
        kode = html;
        error.clear();
        status.setText("▶️ Menjalankan...");
        web.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
        final int saya = sesi;
        h.postDelayed(() -> {
            if (saya != sesi) return;
            if (error.isEmpty()) { selesai("✅ Jalan, tidak ada error saat dibuka. Coba tombol-tombolnya. Mau ubah sesuatu? Tulis di atas lalu ketuk Buat dan jalankan."); return; }
            String e = android.text.TextUtils.join("\n", error);
            if (percobaan >= 3) { selesai("❌ Masih error setelah 3 kali diperbaiki:\n" + e); return; }
            status.setText("❌ Error: " + e + "\n🛠 AI memperbaiki (percobaan " + (percobaan + 1) + " dari 3)...");
            minta("File HTML ini error saat dijalankan:\n" + e + "\nPerbaiki. Balas HANYA file HTML lengkap.\n-----\n" + html, saya, baru -> jalankan(baru, percobaan + 1));
        }, 4000);
    }

    interface Lanjut { void terima(String t); }

    private void minta(String prompt, int saya, Lanjut l) {
        new Thread(() -> {
            String hasil = null, galat = null;
            try { hasil = ai(prompt); } catch (Exception e) { galat = String.valueOf(e.getMessage()); }
            final String fh = hasil, fg = galat;
            h.post(() -> {
                if (saya != sesi || isDestroyed()) return;
                if (fg != null) selesai("Gagal: " + fg); else l.terima(fh);
            });
        }).start();
    }

    private String ai(String prompt) throws Exception {
        if (prompt.length() > 29500) throw new Exception("Kodenya sudah terlalu panjang untuk AI. Simpan dulu, lalu mulai proyek baru.");
        String tk = NikoLogin.token();
        if (tk == null || tk.isEmpty()) throw new Exception("Masuk dengan Google dulu di menu Akun");
        HttpURLConnection c = (HttpURLConnection) new URL("https://niko-gemini.nazril-niko.workers.dev/api/baca-file").openConnection();
        try {
            c.setRequestMethod("POST");
            c.setDoOutput(true);
            c.setConnectTimeout(10000);
            c.setReadTimeout(90000);
            c.setRequestProperty("Content-Type", "application/json");
            c.setRequestProperty("Authorization", "Bearer " + tk);
            try (OutputStream o = c.getOutputStream()) { o.write(new JSONObject().put("teks", prompt).toString().getBytes(StandardCharsets.UTF_8)); }
            int k = c.getResponseCode();
            String s = GitHubAkun.baca(k < 400 ? c.getInputStream() : c.getErrorStream());
            if (k >= 400) {
                String p = s;
                try { p = new JSONObject(s).getJSONObject("error").optString("message", s); } catch (Exception e) {}
                throw new Exception(p);
            }
            String t = new JSONObject(s).getJSONArray("candidates").getJSONObject(0).getJSONObject("content").getJSONArray("parts").getJSONObject(0).getString("text");
            return t.replaceAll("^\\s*```[a-zA-Z]*\\s*", "").replaceAll("\\s*```\\s*$", "").trim();
        } finally { c.disconnect(); }
    }

    private void simpan() {
        try {
            if (android.os.Build.VERSION.SDK_INT < 29) throw new Exception("Butuh Android 10 ke atas");
            ContentValues cv = new ContentValues();
            String nama = "niko-proyek-" + System.currentTimeMillis() + ".html";
            cv.put(MediaStore.Downloads.DISPLAY_NAME, nama);
            cv.put(MediaStore.Downloads.MIME_TYPE, "text/html");
            Uri u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
            if (u == null) throw new Exception("Tidak bisa membuat file");
            try (OutputStream o = getContentResolver().openOutputStream(u)) { o.write(kode.getBytes(StandardCharsets.UTF_8)); }
            status.setText("Tersimpan di Download: " + nama);
        } catch (Exception e) {
            new AlertDialog.Builder(this).setTitle("Gagal menyimpan").setMessage(String.valueOf(e.getMessage())).setPositiveButton("OK", null).show();
        }
    }
}
