package com.nazril.asisten;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Build;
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
    private String keluaranTerakhir = "";
    private boolean modeTermux = false;
    private Button modeAplikasi, modeTermuxBtn;
    private static final int IZIN_TERMUX = 4401;
    private static final String AKSI_HASIL_TERMUX = "com.nazril.asisten.TERMUX_RESULT";
    private static final String TERMUX_ACTION_RUN_COMMAND = "com.termux.RUN_COMMAND";
    private static final String TERMUX_SERVICE_RUN_COMMAND = "com.termux.app.RunCommandService";
    private static final String TERMUX_EXTRA_COMMAND_PATH = "com.termux.RUN_COMMAND_PATH";
    private static final String TERMUX_EXTRA_ARGUMENTS = "com.termux.RUN_COMMAND_ARGUMENTS";
    private static final String TERMUX_EXTRA_WORKDIR = "com.termux.RUN_COMMAND_WORKDIR";
    private static final String TERMUX_EXTRA_BACKGROUND = "com.termux.RUN_COMMAND_BACKGROUND";
    private static final String TERMUX_EXTRA_PENDING_INTENT = "com.termux.RUN_COMMAND_PENDING_INTENT";
    private static final String TERMUX_EXTRA_RESULT = "result";
    private final BroadcastReceiver penerimaTermux = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) {
            Bundle hasil = intent.getBundleExtra(TERMUX_EXTRA_RESULT);
            if (hasil == null) { tulis("[Termux] Tidak ada data hasil.\n"); return; }
            String out = hasil.getString("stdout", "");
            String err = hasil.getString("stderr", "");
            int kode = hasil.getInt("exitCode", -1);
            keluaranTerakhir = (out + (err.isEmpty() ? "" : "\n" + err)).trim();
            if (!out.isEmpty()) tulis(out);
            if (!err.isEmpty()) tulis(err);
            tulis("[Termux selesai dengan kode " + kode + "]\n");
        }
    };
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

        LinearLayout modeBar = new LinearLayout(this);
        modeBar.setOrientation(LinearLayout.HORIZONTAL);
        modeAplikasi = tombol("Aplikasi", true, () -> pilihMode(false));
        modeTermuxBtn = tombol("Termux", false, () -> pilihMode(true));
        modeBar.addView(modeAplikasi, bobot());
        modeBar.addView(modeTermuxBtn, bobot());
        akar.addView(modeBar);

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
        LinearLayout barisAi = new LinearLayout(this);
        barisAi.setOrientation(LinearLayout.HORIZONTAL);
        barisAi.addView(tombol("Tanya AI", false, this::tanyaAi), bobot());
        barisAi.addView(tombol("Panduan Termux", false, this::panduanTermux), bobot());
        akar.addView(barisAi);
        setContentView(akar);

        tulis("Terminal aplikasi. Perintah jalan di dalam ruang aplikasi ini, tidak bisa menyentuh aplikasi lain.\nFolder: " + folder.getAbsolutePath() + "\nKetik help untuk bantuan.\n\n");
        if (Build.VERSION.SDK_INT >= 33) {
            registerReceiver(penerimaTermux, new IntentFilter(AKSI_HASIL_TERMUX), Context.RECEIVER_NOT_EXPORTED);
        } else {
            registerReceiver(penerimaTermux, new IntentFilter(AKSI_HASIL_TERMUX));
        }
    }

    @Override protected void onDestroy() {
        hentikan();
        try { unregisterReceiver(penerimaTermux); } catch (Exception ignored) {}
        super.onDestroy();
    }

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

    private void pilihMode(boolean termux) {
        modeTermux = termux;
        modeAplikasi.setBackground(bentuk(termux ? Color.parseColor("#1e293b") : Color.parseColor("#6366f1"), termux ? Color.parseColor("#334155") : 0, 10));
        modeTermuxBtn.setBackground(bentuk(termux ? Color.parseColor("#6366f1") : Color.parseColor("#1e293b"), termux ? 0 : Color.parseColor("#334155"), 10));
        if (termux) {
            if (!termuxTerpasang()) { panduanTermux(); return; }
            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{"com.termux.permission.RUN_COMMAND"}, IZIN_TERMUX);
                return;
            }
            tulis("Mode Termux aktif. Perintah jalan di Termux dan tetap perlu tombol Jalankan.\n");
        } else {
            tulis("Mode Aplikasi aktif. Perintah jalan di ruang aplikasi ini.\n");
        }
    }

    @Override public void onRequestPermissionsResult(int kode, String[] izin, int[] hasil) {
        super.onRequestPermissionsResult(kode, izin, hasil);
        if (kode == IZIN_TERMUX) {
            boolean aktif = hasil.length > 0 && hasil[0] == PackageManager.PERMISSION_GRANTED;
            if (!aktif) { modeTermux = false; modeAplikasi.performClick(); panduanTermux(); }
            else { tulis("Izin Termux aktif. Ketuk Jalankan untuk menjalankan perintah.\n"); }
        }
    }

    private boolean termuxTerpasang() {
        try { getPackageManager().getPackageInfo("com.termux", 0); return true; }
        catch (PackageManager.NameNotFoundException e) { return false; }
    }

    private boolean termuxMendukungHasil() {
        try {
            String[] bagian = getPackageManager().getPackageInfo("com.termux", 0).versionName.split("\\.");
            int mayor = Integer.parseInt(bagian[0]);
            int minor = Integer.parseInt(bagian[1].replaceAll("[^0-9].*$", ""));
            return mayor > 0 || minor >= 109;
        } catch (Exception e) {
            return false;
        }
    }

    private void panduanTermux() {
        if (!termuxTerpasang()) {
            tulis("Termux belum terpasang.\nPasang Termux dari F-Droid, bukan Google Play Store: https://f-droid.org/packages/com.termux/\n");
        } else {
            tulis("Izin Termux belum aktif atau belum dikonfigurasi.\n");
        }
        tulis("Di Termux jalankan:\necho \"allow-external-apps=true\" >> ~/.termux/termux.properties\n");
        tulis("Lalu tutup Termux sepenuhnya, buka lagi, dan berikan izin yang diminta.\n");
    }

    private void jalankanTermux(String cmd) {
        if (!termuxTerpasang()) { panduanTermux(); return; }
        if (!termuxMendukungHasil()) {
            tulis("Termux terlalu lama atau versinya tidak dikenali. Perbarui Termux dari F-Droid ke versi 0.109 atau lebih baru agar hasil perintah bisa dikirim kembali.\n");
            return;
        }
        if (checkSelfPermission("com.termux.permission.RUN_COMMAND") != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{"com.termux.permission.RUN_COMMAND"}, IZIN_TERMUX);
            return;
        }
        try {
            Intent hasil = new Intent(AKSI_HASIL_TERMUX);
            hasil.setPackage(getPackageName());
            PendingIntent pending = PendingIntent.getBroadcast(this, (int) System.currentTimeMillis(), hasil,
                PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0));
            Intent i = new Intent(TERMUX_ACTION_RUN_COMMAND);
            i.setComponent(new ComponentName("com.termux", TERMUX_SERVICE_RUN_COMMAND));
            i.putExtra(TERMUX_EXTRA_COMMAND_PATH, "/data/data/com.termux/files/usr/bin/bash");
            i.putExtra(TERMUX_EXTRA_ARGUMENTS, new String[]{"-lc", cmd});
            i.putExtra(TERMUX_EXTRA_WORKDIR, "/data/data/com.termux/files/home");
            i.putExtra(TERMUX_EXTRA_BACKGROUND, true);
            i.putExtra(TERMUX_EXTRA_PENDING_INTENT, pending);
            startService(i);
            tulis("[Menunggu hasil Termux]\n");
        } catch (Exception e) {
            tulis("Gagal mengirim perintah ke Termux: " + e.getMessage() + "\n");
        }
    }

    private void tanyaAi() {
        String prompt = "Sarankan satu perintah yang aman untuk tujuan berikut. "
            + "Jangan menjalankan apa pun. Jangan menyarankan perintah destruktif atau memerlukan root. "
            + "Perintah terakhir: " + (terakhir.isEmpty() ? "(belum ada)" : terakhir)
            + "\nKeluaran terakhir:\n" + (keluaranTerakhir.isEmpty() ? "(belum ada)" : keluaranTerakhir);
        Intent i = new Intent(this, MainActivity.class);
        i.putExtra("tanya_terminal", prompt);
        i.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        startActivity(i);
    }

    private void jalankan() {
        final String cmd = masuk.getText().toString().trim();
        if (cmd.isEmpty()) return;
        if (proses != null) { tulis("Masih ada perintah berjalan. Ketuk Stop dulu.\n"); return; }
        masuk.setText("");
        terakhir = cmd;
        tulis("$ " + cmd + "\n");
        if (modeTermux) { jalankanTermux(cmd); return; }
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
                StringBuilder hasil = new StringBuilder();
                while ((n = r.read(buf)) > 0) {
                    String bagian = new String(buf, 0, n);
                    hasil.append(bagian);
                    tulis(bagian);
                }
                int kode = p.waitFor();
                keluaranTerakhir = hasil.toString().trim();
                tulis(kode == 0 ? "" : "[selesai dengan kode " + kode + "]\n");
            } catch (Exception e) {
                tulis("Gagal menjalankan: " + e.getMessage() + "\n");
            } finally {
                proses = null;
            }
        }, "Terminal").start();
    }
}
