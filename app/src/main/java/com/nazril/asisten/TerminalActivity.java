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
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;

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
    private String stdoutTerakhir = "";
    private String stderrTerakhir = "";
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
            if (hasil == null) { tulis(getString(R.string.terminal_termux_no_result)); return; }
            String out = hasil.getString("stdout", "");
            String err = hasil.getString("stderr", "");
            int kode = hasil.getInt("exitCode", -1);
            stdoutTerakhir = out;
            stderrTerakhir = err;
            if (!out.isEmpty()) {
                tulis(getString(R.string.terminal_stdout_label));
                tulis(TerminalBahasa.terjemahkanOutput(terakhir, out));
            }
            if (!err.isEmpty()) {
                tulis(getString(R.string.terminal_stderr_label));
                tulis(TerminalBahasa.terjemahkanGalat(err));
            }
            tulis(getString(R.string.terminal_termux_finished, kode));
        }
    };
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
        judul.setText(R.string.terminal_title);
        judul.setTextSize(22);
        judul.setTypeface(Typeface.DEFAULT_BOLD);
        judul.setTextColor(Color.parseColor("#f1f5f9"));
        akar.addView(judul);

        LinearLayout modeBar = new LinearLayout(this);
        modeBar.setOrientation(LinearLayout.HORIZONTAL);
        modeAplikasi = tombol(getString(R.string.terminal_mode_app), true, () -> pilihMode(false));
        modeTermuxBtn = tombol(getString(R.string.terminal_mode_termux), false, () -> pilihMode(true));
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
        masuk.setHint(R.string.terminal_command_hint);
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
        baris.addView(tombol(getString(R.string.terminal_run), true, this::jalankan), bobot());
        baris.addView(tombol("↑", false, () -> { masuk.setText(terakhir); masuk.setSelection(terakhir.length()); }), bobot());
        baris.addView(tombol(getString(R.string.terminal_stop), false, this::hentikan), bobot());
        baris.addView(tombol(getString(R.string.terminal_clear), false, () -> keluar.setText("")), bobot());
        akar.addView(baris);
        LinearLayout barisAi = new LinearLayout(this);
        barisAi.setOrientation(LinearLayout.HORIZONTAL);
        barisAi.addView(tombol(getString(R.string.terminal_ask_ai), false, this::tanyaAi), bobot());
        barisAi.addView(tombol(getString(R.string.terminal_termux_guide), false, this::panduanTermux), bobot());
        akar.addView(barisAi);
        LinearLayout barisIndo = new LinearLayout(this);
        barisIndo.setOrientation(LinearLayout.HORIZONTAL);
        barisIndo.addView(tombol(getString(R.string.terminal_ai_command), true, this::perintahIndonesia), bobot());
        akar.addView(barisIndo);
        setContentView(akar);

        tulis(getString(R.string.terminal_start_message, folder.getAbsolutePath()));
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
            gulir.post(() -> gulir.fullScroll(ScrollView.FOCUS_DOWN));
        });
    }

    private void hentikan() {
        Process p = proses;
        if (p != null) { p.destroy(); tulis(getString(R.string.terminal_stopped)); }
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
            tulis(getString(R.string.terminal_mode_termux_active));
        } else {
            tulis(getString(R.string.terminal_mode_app_active));
        }
    }

    @Override public void onRequestPermissionsResult(int kode, String[] izin, int[] hasil) {
        super.onRequestPermissionsResult(kode, izin, hasil);
        if (kode == IZIN_TERMUX) {
            boolean aktif = hasil.length > 0 && hasil[0] == PackageManager.PERMISSION_GRANTED;
            if (!aktif) { modeTermux = false; modeAplikasi.performClick(); panduanTermux(); }
            else { tulis(getString(R.string.terminal_termux_permission_granted)); }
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
            tulis(getString(R.string.terminal_termux_not_installed));
        } else {
            tulis(getString(R.string.terminal_termux_not_ready));
        }
        tulis(getString(R.string.terminal_termux_setup_command));
        tulis(getString(R.string.terminal_termux_restart));
    }

    private void jalankanTermux(String cmd) {
        if (!termuxTerpasang()) { panduanTermux(); return; }
        if (!termuxMendukungHasil()) {
            tulis(getString(R.string.terminal_termux_old_version));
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
            tulis(getString(R.string.terminal_termux_waiting));
        } catch (Exception e) {
            tulis(getString(R.string.terminal_termux_send_failed, Pesan.indo(e)));
        }
    }

    private void tanyaAi() {
        String prompt = getString(R.string.terminal_ai_prompt,
            terakhir.isEmpty() ? "(belum ada)" : terakhir,
            stdoutTerakhir.isEmpty() ? "(belum ada)" : stdoutTerakhir,
            stderrTerakhir.isEmpty() ? "(belum ada)" : stderrTerakhir);
        Intent i = new Intent(this, MainActivity.class);
        i.putExtra("tanya_terminal", prompt);
        i.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        startActivity(i);
    }

    // ---- Perintah dengan bahasa Indonesia: AI hanya mengusulkan, pengguna yang menjalankan ----

    private boolean aiSibuk = false;

    private void perintahIndonesia() {
        if (aiSibuk) { tulis(getString(R.string.terminal_ai_command_thinking) + "\n"); return; }
        final EditText e = new EditText(this);
        e.setHint(R.string.terminal_ai_command_hint);
        e.setMinLines(2);
        e.setMaxLines(5);
        e.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        e.setGravity(android.view.Gravity.TOP | android.view.Gravity.START);
        TextView info = new TextView(this);
        info.setText(R.string.terminal_ai_command_help);
        info.setTextSize(13);
        LinearLayout kotak = new LinearLayout(this);
        kotak.setOrientation(LinearLayout.VERTICAL);
        kotak.setPadding(dp(20), dp(4), dp(20), 0);
        kotak.addView(info);
        kotak.addView(e);
        new android.app.AlertDialog.Builder(this).setTitle(R.string.terminal_ai_command_title).setView(kotak)
            .setPositiveButton(R.string.terminal_ai_command_ask, (d, i) -> mintaPerintah(e.getText().toString()))
            .setNegativeButton(R.string.terminal_ai_command_cancel, null).show();
    }

    private void mintaPerintah(String teks) {
        final String permintaan = PerintahAi.bukaAwalan(teks);
        if (permintaan.isEmpty()) { tulis(getString(R.string.terminal_ai_command_empty) + "\n"); return; }
        if (permintaan.length() > PerintahAi.MAKS_PERMINTAAN) { tulis(getString(R.string.terminal_ai_command_too_long, PerintahAi.MAKS_PERMINTAAN) + "\n"); return; }
        aiSibuk = true;
        tulis("🗣️ " + permintaan + "\n" + getString(R.string.terminal_ai_command_thinking) + "\n");
        final String prompt = PerintahAi.prompt(permintaan, modeTermux, terakhir, stderrTerakhir);
        new Thread(() -> {
            try {
                PerintahAi.Usulan u = PerintahAi.baca(AgenKode.ai(prompt));
                runOnUiThread(() -> { aiSibuk = false; if (u == null) tulis(getString(R.string.terminal_ai_command_bad_reply) + "\n"); else tampilkanUsulan(u); });
            } catch (Exception ex) {
                runOnUiThread(() -> { aiSibuk = false; tulis(getString(R.string.terminal_ai_command_failed, String.valueOf(ex.getMessage())) + "\n"); });
            }
        }).start();
    }

    private void tampilkanUsulan(final PerintahAi.Usulan u) {
        if (u.perintah.isEmpty()) { tulis("🤖 " + u.penjelasan + "\n"); return; }
        TextView v = new TextView(this);
        v.setPadding(dp(20), dp(8), dp(20), 0);
        v.setTextSize(14);
        v.setTextIsSelectable(true);
        String isi = (u.penjelasan.isEmpty() ? "" : u.penjelasan + "\n\n") + u.perintah + (u.berbahaya ? "\n\n" + getString(R.string.terminal_ai_command_danger) : "");
        android.text.SpannableString sp = new android.text.SpannableString(isi);
        int a = u.penjelasan.isEmpty() ? 0 : u.penjelasan.length() + 2;
        sp.setSpan(new android.text.style.TypefaceSpan("monospace"), a, a + u.perintah.length(), android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        sp.setSpan(new android.text.style.StyleSpan(Typeface.BOLD), a, a + u.perintah.length(), android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        if (u.berbahaya) {
            int b = a + u.perintah.length() + 2;
            sp.setSpan(new android.text.style.ForegroundColorSpan(Color.parseColor("#dc2626")), b, isi.length(), android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        }
        v.setText(sp);
        new android.app.AlertDialog.Builder(this).setTitle(R.string.terminal_ai_command_title_result).setView(v)
            .setPositiveButton(u.berbahaya ? R.string.terminal_ai_command_run_anyway : R.string.terminal_ai_command_run, (d, i) -> { masuk.setText(u.perintah); jalankan(); })
            .setNeutralButton(R.string.terminal_ai_command_fill, (d, i) -> { masuk.setText(u.perintah); masuk.setSelection(u.perintah.length()); })
            .setNegativeButton(R.string.terminal_ai_command_cancel, null).show();
    }

    private Thread bacaAliran(InputStream aliran, StringBuilder simpan, int label,
            AtomicBoolean labelDitampilkan, boolean tundaTampilan, String nama) {
        return new Thread(() -> {
            try (BufferedReader r = new BufferedReader(new InputStreamReader(aliran, StandardCharsets.UTF_8))) {
                char[] buf = new char[2048];
                int n;
                while ((n = r.read(buf)) > 0) {
                    String bagian = new String(buf, 0, n);
                    synchronized (simpan) { simpan.append(bagian); }
                    if (!tundaTampilan) {
                        if (labelDitampilkan.compareAndSet(false, true)) tulis(getString(label));
                        tulis(bagian);
                    }
                }
            } catch (IOException e) {
                tulis(getString(R.string.terminal_stream_failed, e.getMessage()));
            }
        }, nama);
    }

    private void tampilkanAliran(int label, String teks) {
        if (teks == null || teks.isEmpty()) return;
        tulis(getString(label));
        tulis(teks);
    }

    private void jalankan() {
        final String cmd = PerintahAi.bukaAwalan(masuk.getText().toString());
        if (cmd.isEmpty()) return;
        if (proses != null) { tulis(getString(R.string.terminal_process_running)); return; }
        masuk.setText("");
        terakhir = cmd;
        tulis("$ " + cmd + "\n");
        if (modeTermux) { jalankanTermux(cmd); return; }
        if (cmd.equals("clear")) { keluar.setText(""); return; }
        if (cmd.equals("help")) {
            tulis(getString(R.string.terminal_help, WAKTU_MAKS));
            return;
        }
        if (cmd.equals("cd") || cmd.startsWith("cd ")) {
            String t = cmd.length() <= 2 ? "" : cmd.substring(3).trim();
            File ke = t.isEmpty() || t.equals("~") ? new File(getFilesDir(), "home") : t.startsWith("/") ? new File(t) : new File(folder, t);
            try { ke = ke.getCanonicalFile(); } catch (Exception e) { tulis(getString(R.string.terminal_invalid_path)); return; }
            if (ke.isDirectory()) { folder = ke; tulis(ke.getAbsolutePath() + "\n"); }
            else tulis(getString(R.string.terminal_folder_missing));
            return;
        }
        final boolean perintahInfo = TerminalBahasa.perintahInformasi(cmd);
        new Thread(() -> {
            Process p = null;
            try {
                ProcessBuilder pb = new ProcessBuilder("/system/bin/sh", "-c", cmd);
                pb.directory(folder);
                Map<String, String> env = pb.environment();
                env.put("HOME", new File(getFilesDir(), "home").getAbsolutePath());
                env.put("TERM", "dumb");
                p = pb.start();
                proses = p;
                final Process pp = p;
                StringBuilder hasilStdout = new StringBuilder();
                StringBuilder hasilStderr = new StringBuilder();
                AtomicBoolean labelStdout = new AtomicBoolean();
                AtomicBoolean labelStderr = new AtomicBoolean();
                Thread bacaStdout = bacaAliran(p.getInputStream(), hasilStdout,
                    R.string.terminal_stdout_label, labelStdout, perintahInfo, "Terminal-stdout");
                Thread bacaStderr = bacaAliran(p.getErrorStream(), hasilStderr,
                    R.string.terminal_stderr_label, labelStderr, perintahInfo, "Terminal-stderr");
                bacaStdout.start();
                bacaStderr.start();
                new Thread(() -> {
                    try { if (!pp.waitFor(WAKTU_MAKS, java.util.concurrent.TimeUnit.SECONDS)) { pp.destroyForcibly(); tulis(getString(R.string.terminal_timeout)); } }
                    catch (InterruptedException ignored) {}
                }).start();
                int kode = p.waitFor();
                bacaStdout.join();
                bacaStderr.join();
                stdoutTerakhir = hasilStdout.toString();
                stderrTerakhir = hasilStderr.toString();
                if (perintahInfo) {
                    tampilkanAliran(R.string.terminal_stdout_label,
                        TerminalBahasa.terjemahkanOutput(cmd, stdoutTerakhir));
                    tampilkanAliran(R.string.terminal_stderr_label,
                        TerminalBahasa.terjemahkanGalat(stderrTerakhir));
                } else if (kode != 0) {
                    tulis(TerminalBahasa.catatanGalat(stderrTerakhir));
                }
                tulis(getString(R.string.terminal_process_finished, kode));
            } catch (Exception e) {
                tulis(getString(R.string.terminal_run_failed, Pesan.indo(e)));
            } finally {
                proses = null;
            }
        }, "Terminal").start();
    }
}
