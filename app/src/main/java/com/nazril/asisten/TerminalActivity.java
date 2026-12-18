package com.nazril.asisten;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.text.InputType;
import android.view.KeyEvent;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.io.BufferedReader;
import java.io.File;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Map;

/**
 * Terminal di dalam aplikasi. Perintah diketik sendiri oleh pengguna dan jalan lewat /system/bin/sh di dalam ruang aplikasi
 * (Android membatasi aksesnya ke folder aplikasi ini saja). Tidak ada jalur dari AI atau halaman web ke terminal ini.
 */
public class TerminalActivity extends Activity {
    private TextView keluar;
    private ScrollView gulir;
    private EditText masuk;
    private File folder;
    private volatile Process proses;
    private String terakhir = "";
    private static final int BATAS = 120000;      // karakter keluaran yang disimpan
    private static final int WAKTU_MAKS = 60;      // detik per perintah

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        folder = new File(getFilesDir(), "home");
        folder.mkdirs();

        LinearLayout akar = new LinearLayout(this);
        akar.setOrientation(LinearLayout.VERTICAL);
        akar.setBackgroundColor(Color.parseColor("#0b0f14"));
        akar.setPadding(dp(12), dp(16), dp(12), dp(8));

        TextView judul = new TextView(this);
        judul.setText("Terminal");
        judul.setTextSize(22);
        judul.setTypeface(Typeface.DEFAULT_BOLD);
        judul.setTextColor(Color.parseColor("#f1f5f9"));
        akar.addView(judul);

        gulir = new ScrollView(this);
        keluar = new TextView(this);
        keluar.setTypeface(Typeface.MONOSPACE);
        keluar.setTextSize(12.5f);
        keluar.setTextColor(Color.parseColor("#a7f3d0"));
        keluar.setTextIsSelectable(true);
        keluar.setPadding(dp(8), dp(8), dp(8), dp(8));
        keluar.setBackground(bentuk(Color.parseColor("#05080c"), Color.parseColor("#1f2937"), 10));
        gulir.addView(keluar);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
        lp.topMargin = dp(8);
        akar.addView(gulir, lp);

        masuk = new EditText(this);
        masuk.setSingleLine(true);
        masuk.setTypeface(Typeface.MONOSPACE);
        masuk.setTextSize(14);
        masuk.setHint("ketik perintah, mis. ls atau help");
        masuk.setHintTextColor(Color.parseColor("#64748b"));
        masuk.setTextColor(Color.WHITE);
        masuk.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS | InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD);
        masuk.setImeOptions(EditorInfo.IME_ACTION_SEND);
        masuk.setBackground(bentuk(Color.parseColor("#0f172a"), Color.parseColor("#334155"), 10));
        masuk.setPadding(dp(10), dp(10), dp(10), dp(10));
        masuk.setOnEditorActionListener((v, id, e) -> {
            if (id == EditorInfo.IME_ACTION_SEND || (e != null && e.getKeyCode() == KeyEvent.KEYCODE_ENTER)) { jalankan(); return true; }
            return false;
        });
        LinearLayout.LayoutParams li = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        li.topMargin = dp(8);
        akar.addView(masuk, li);

        LinearLayout baris = new LinearLayout(this);
        baris.setOrientation(LinearLayout.HORIZONTAL);
        baris.addView(tombol("Jalankan", true, this::jalankan), bobot());
        baris.addView(tombol("↑", false, () -> { masuk.setText(terakhir); masuk.setSelection(terakhir.length()); }), bobot());
        baris.addView(tombol("Stop", false, this::hentikan), bobot());
        baris.addView(tombol("Bersih", false, () -> keluar.setText("")), bobot());
        akar.addView(baris);
        setContentView(akar);

        tulis("Terminal aplikasi. Perintah jalan di dalam ruang aplikasi ini, tidak bisa menyentuh aplikasi lain.\nFolder: " + folder.getAbsolutePath() + "\nKetik help untuk bantuan.\n\n");
    }

    @Override protected void onDestroy() { hentikan(); super.onDestroy(); }

    private int dp(int v) { return (int) (v * getResources().getDisplayMetrics().density + 0.5f); }

    private GradientDrawable bentuk(int isi, int garis, int r) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(isi);
        g.setCornerRadius(dp(r));
        if (garis != 0) g.setStroke(dp(1), garis);
        return g;
    }

    private LinearLayout.LayoutParams bobot() {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, dp(46), 1f);
        p.setMargins(dp(3), dp(8), dp(3), 0);
        return p;
    }

    private Button tombol(String t, boolean utama, Runnable r) {
        Button v = new Button(this);
        v.setText(t);
        v.setAllCaps(false);
        v.setTextColor(Color.WHITE);
        v.setBackground(utama ? bentuk(Color.parseColor("#6366f1"), 0, 10) : bentuk(Color.parseColor("#1e293b"), Color.parseColor("#334155"), 10));
        v.setOnClickListener(x -> r.run());
        return v;
    }

    private void tulis(final String s) {
        runOnUiThread(() -> {
            keluar.append(s);
            CharSequence c = keluar.getText();
            if (c.length() > BATAS) keluar.setText(c.subSequence(c.length() - BATAS / 2, c.length()));
            gulir.post(() -> gulir.fullScroll(ScrollView.FOCUS_DOWN));
        });
    }

    private void hentikan() {
        Process p = proses;
        if (p != null) { p.destroy(); tulis("\n[dihentikan]\n"); }
    }

    private void jalankan() {
        final String cmd = masuk.getText().toString().trim();
        if (cmd.isEmpty()) return;
        if (proses != null) { tulis("Masih ada perintah berjalan. Ketuk Stop dulu.\n"); return; }
        masuk.setText("");
        terakhir = cmd;
        tulis("$ " + cmd + "\n");
        if (cmd.equals("clear")) { keluar.setText(""); return; }
        if (cmd.equals("help")) {
            tulis("Contoh: ls -la, pwd, cat berkas.txt, mkdir proyek, echo halo > a.txt, grep -n kata a.txt, cd proyek\n"
                + "cd mengubah folder kerja. clear membersihkan layar. Satu perintah maksimal " + WAKTU_MAKS + " detik.\n"
                + "Yang tersedia hanya perintah bawaan Android (toybox). Tidak ada git, python, atau node di sini.\n");
            return;
        }
        if (cmd.equals("cd") || cmd.startsWith("cd ")) {
            String t = cmd.length() <= 2 ? "" : cmd.substring(3).trim();
            File ke = t.isEmpty() || t.equals("~") ? new File(getFilesDir(), "home") : t.startsWith("/") ? new File(t) : new File(folder, t);
            try { ke = ke.getCanonicalFile(); } catch (Exception e) { tulis("Alamat tidak sah\n"); return; }
            if (ke.isDirectory()) { folder = ke; tulis(ke.getAbsolutePath() + "\n"); }
            else tulis("cd: tidak ada folder itu\n");
            return;
        }
        new Thread(() -> {
            Process p = null;
            try {
                ProcessBuilder pb = new ProcessBuilder("/system/bin/sh", "-c", cmd);
                pb.directory(folder);
                pb.redirectErrorStream(true);
                Map<String, String> env = pb.environment();
                env.put("HOME", new File(getFilesDir(), "home").getAbsolutePath());
                env.put("TERM", "dumb");
                p = pb.start();
                proses = p;
                final Process pp = p;
                new Thread(() -> {
                    try { if (!pp.waitFor(WAKTU_MAKS, java.util.concurrent.TimeUnit.SECONDS)) { pp.destroyForcibly(); tulis("\n[waktu habis]\n"); } }
                    catch (InterruptedException ignored) {}
                }).start();
                BufferedReader r = new BufferedReader(new InputStreamReader(p.getInputStream(), StandardCharsets.UTF_8));
                char[] buf = new char[2048];
                int n;
                while ((n = r.read(buf)) > 0) tulis(new String(buf, 0, n));
                int kode = p.waitFor();
                tulis(kode == 0 ? "" : "[selesai dengan kode " + kode + "]\n");
            } catch (Exception e) {
                tulis("Gagal menjalankan: " + e.getMessage() + "\n");
            } finally {
                proses = null;
            }
        }, "Terminal").start();
    }
}
