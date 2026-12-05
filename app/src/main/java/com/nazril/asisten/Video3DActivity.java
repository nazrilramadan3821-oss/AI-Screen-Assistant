package com.nazril.asisten;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.MediaController;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;
import android.widget.VideoView;

import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * Layar "Buat Video 3D" (orang lidi 3D). UI dibuat lewat kode, gayanya sama dengan layar Buat Video 2D.
 * Memakai Video3D + Stick3D + VideoScriptAi yang sudah ada di aplikasi.
 *
 * Alur: teks -> (opsional) VideoScriptAi.generate -> Video3D.dariAdegan -> Video3D.render -> MP4.
 * Tanpa AI: teks langsung dipecah per baris oleh Stick3D.dariTeks.
 * Video3D menggambar frame sendiri ke Surface encoder, jadi TIDAK butuh izin rekam layar.
 */
public class Video3DActivity extends Activity {

  private static final int BG = 0xFF0A0F2C, PANEL = 0xFF141B4D, CHIP = 0xFF1B2250, ACCENT = 0xFF6C5CFF,
      TXT = 0xFFFFFFFF, SUB = 0xFFA9C4FF, BTN = 0xFFD8DAD9;

  private EditText input;
  private CheckBox cbAi, cbSfx, cbSub, cbGrain;
  private Chips cTema, cRes, cAsp, cQual, cFps, cDur;
  private TextView status;
  private ProgressBar bar;
  private ImageView preview;
  private VideoView player;
  private TextView btnBuat, btnSimpan, btnPratinjau;
  private File lastFile;
  private volatile boolean sibuk = false;

  // ------------------------------------------------------------------ UI

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().setStatusBarColor(BG);
    ScrollView sv = new ScrollView(this);
    sv.setBackgroundColor(BG);
    LinearLayout root = new LinearLayout(this);
    root.setOrientation(LinearLayout.VERTICAL);
    root.setPadding(dp(16), dp(28), dp(16), dp(40));
    sv.addView(root);
    setContentView(sv);

    TextView title = text("Buat Video 3D", 26, true, TXT);
    root.addView(title);
    TextView hint = text("Ketik TOPIK, AI melengkapi alurnya. Atau tulis alur sendiri (satu baris = satu adegan), "
        + "misalnya: Dua pendekar berduel pedang di malam hari.", 13, true, SUB);
    hint.setPadding(0, dp(8), 0, dp(10));
    root.addView(hint);

    input = new EditText(this);
    input.setHint("Contoh topik: dua pendekar berduel di tepi tebing saat senja");
    input.setHintTextColor(0xFF7B86B8);
    input.setTextColor(TXT);
    input.setTextSize(16);
    input.setGravity(Gravity.TOP | Gravity.START);
    input.setMinLines(5);
    input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE);
    input.setBackgroundColor(PANEL);
    input.setPadding(dp(14), dp(14), dp(14), dp(14));
    root.addView(input, lp(-1, -2, 0, 0));

    cbAi = check(root, "Lengkapi & rapikan dengan AI", true);
    cbSfx = check(root, "Efek suara (pedang, langkah, dll.)", true);
    cbSub = check(root, "Subtitel", true);
    cbGrain = check(root, "Efek grain film", false);

    cTema = chips(root, "Tema suasana", new String[]{"Otomatis", "Siang", "Senja", "Malam", "Salju"},
        new String[]{"", "siang", "senja", "malam", "salju"}, 0);
    cRes = chips(root, "Resolusi (sisi pendek)", new String[]{"480p", "720p", "1080p", "1440p", "2160p"},
        new String[]{"480", "720", "1080", "1440", "2160"}, 1);
    cAsp = chips(root, "Rasio aspek", new String[]{"1:1", "16:9", "9:16", "4:5"},
        new String[]{"1:1", "16:9", "9:16", "4:5"}, 2);
    cQual = chips(root, "Kualitas", new String[]{"Low", "Medium", "High", "Ultra"},
        new String[]{"Low", "Medium", "High", "Ultra"}, 1);
    cFps = chips(root, "FPS", new String[]{"24", "30", "60"}, new String[]{"24", "30", "60"}, 1);
    cDur = chips(root, "Durasi video", new String[]{"Otomatis", "30 dtk", "1 menit", "2 menit"},
        new String[]{"0", "30", "60", "120"}, 0);
    Runnable cek = this::perbaruiDukungan;
    cRes.onChange = cek; cAsp.onChange = cek; cFps.onChange = cek;
    perbaruiDukungan();

    bar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
    bar.setMax(100);
    bar.setVisibility(View.GONE);
    LinearLayout.LayoutParams bp = lp(-1, dp(8), 0, 16);
    root.addView(bar, bp);
    status = text("", 13, true, SUB);
    status.setPadding(0, dp(6), 0, 0);
    root.addView(status);

    btnPratinjau = button(root, "PRATINJAU ADEGAN PERTAMA", v -> pratinjau());
    btnBuat = button(root, "BUAT VIDEO", v -> buat());
    btnSimpan = button(root, "SIMPAN KE GALERI", v -> simpan());
    btnSimpan.setEnabled(false);
    btnSimpan.setAlpha(0.45f);

    preview = new ImageView(this);
    preview.setAdjustViewBounds(true);
    preview.setVisibility(View.GONE);
    root.addView(preview, lp(-1, -2, 0, 16));

    player = new VideoView(this);
    player.setVisibility(View.GONE);
    root.addView(player, lp(-1, dp(420), 0, 16));
  }

  @Override protected void onPause() {
    super.onPause();
    try { if (player.isPlaying()) player.pause(); } catch (Throwable ignored) {}
  }

  // ------------------------------------------------------------------ pengaturan & naskah

  private Video3D.Settings settings() {
    Video3D.Settings st = new Video3D.Settings();
    st.shortSide = Integer.parseInt(cRes.value());
    st.aspect = cAsp.value();
    st.quality = cQual.value();
    st.fps = Integer.parseInt(cFps.value());
    st.durSec = Integer.parseInt(cDur.value());
    st.sfx = cbSfx.isChecked();
    st.subtitle = cbSub.isChecked();
    st.grain = cbGrain.isChecked();
    String t = cTema.value();
    if (!t.isEmpty()) st.tema = t;   // "Otomatis" = biarkan bawaan Video3D.Settings
    return st;
  }

  /** Blocking (AI butuh jaringan): panggil dari thread latar. */
  private List<Stick3D.Shot> susunAdegan(String teks) throws Throwable {
    if (cbAi.isChecked()) {
      List<VideoScriptAi.Scene> scenes = VideoScriptAi.generate(this, teks, true);
      return Video3D.dariAdegan(scenes);
    }
    return Stick3D.dariTeks(teks);
  }

  /** Menonaktifkan resolusi yang tidak didukung encoder HP ini (mis. 4K di 60 fps). */
  private void perbaruiDukungan() {
    Video3D.Settings t = new Video3D.Settings();
    t.aspect = cAsp.value();
    int fps = Integer.parseInt(cFps.value());
    int pertama = -1;
    for (int i = 0; i < cRes.values.length; i++) {
      t.shortSide = Integer.parseInt(cRes.values[i]);
      boolean ok;
      try { ok = Video3D.isSupported(t.w(), t.h(), fps); } catch (Throwable e) { ok = false; }
      cRes.enable(i, ok);
      if (ok && pertama < 0) pertama = i;
    }
    if (!cRes.enabled[cRes.sel] && pertama >= 0) cRes.select(pertama, false);
  }

  // ------------------------------------------------------------------ aksi

  private void pratinjau() {
    final String teks = input.getText().toString().trim();
    if (teks.isEmpty()) { toast("Tulis topik atau alur dulu."); return; }
    if (sibuk) return;
    sibuk = true;
    atur(true, "Menyiapkan pratinjau...");
    final Video3D.Settings st = settings();
    new Thread(() -> {
      try {
        List<Stick3D.Shot> shots = Stick3D.dariTeks(teks);   // pratinjau cepat tanpa AI
        if (shots == null || shots.isEmpty()) throw new IllegalStateException("Alur kosong.");
        final Bitmap bm = Video3D.pratinjau(st, shots.get(0), 1f, 360);
        ui(() -> {
          preview.setImageBitmap(bm);
          preview.setVisibility(View.VISIBLE);
          sibuk = false; atur(false, "Pratinjau siap (dari baris pertama).");
        });
      } catch (Throwable e) {
        ui(() -> { sibuk = false; atur(false, "Pratinjau gagal: " + pesan(e)); });
      }
    }).start();
  }

  private void buat() {
    final String teks = input.getText().toString().trim();
    if (teks.isEmpty()) { toast("Tulis topik atau alur dulu."); return; }
    if (sibuk) return;
    final Video3D.Settings st = settings();
    if (!Video3D.isSupported(st.w(), st.h(), st.fps)) {
      toast("HP ini tidak mendukung " + st.label() + ". Turunkan resolusi atau FPS.");
      return;
    }
    sibuk = true;
    lastFile = null;
    btnSimpan.setEnabled(false); btnSimpan.setAlpha(0.45f);
    player.setVisibility(View.GONE);
    atur(true, cbAi.isChecked() ? "AI menyusun adegan..." : "Menyusun adegan...");
    final File out = new File(getCacheDir(), "video3d_" + System.currentTimeMillis() + ".mp4");
    new Thread(() -> {
      try {
        List<Stick3D.Shot> shots = susunAdegan(teks);
        if (shots == null || shots.isEmpty()) throw new IllegalStateException("Daftar adegan kosong.");
        float total = Video3D.render(this, shots, st, out, (pct, msg) -> ui(() -> {
          bar.setProgress(pct);
          status.setText(msg == null ? (pct + "%") : (msg + " (" + pct + "%)"));
        }));
        final float detik = total;
        ui(() -> {
          lastFile = out;
          sibuk = false;
          atur(false, "Selesai (" + Math.round(detik) + " detik). Memutar...");
          btnSimpan.setEnabled(true); btnSimpan.setAlpha(1f);
          putar(out);
        });
      } catch (Throwable e) {
        out.delete();
        ui(() -> { sibuk = false; atur(false, "Gagal: " + pesan(e)); });
      }
    }).start();
  }

  private void putar(File f) {
    player.setVisibility(View.VISIBLE);
    MediaController mc = new MediaController(this);
    mc.setAnchorView(player);
    player.setMediaController(mc);
    player.setVideoURI(Uri.fromFile(f));
    player.setOnPreparedListener(mp -> { mp.setLooping(true); player.start(); });
  }

  private void simpan() {
    if (lastFile == null || !lastFile.exists()) { toast("Belum ada video."); return; }
    String nama = "Video3D_" + System.currentTimeMillis() + ".mp4";
    try {
      if (Build.VERSION.SDK_INT >= 29) {
        ContentValues v = new ContentValues();
        v.put(MediaStore.Video.Media.DISPLAY_NAME, nama);
        v.put(MediaStore.Video.Media.MIME_TYPE, "video/mp4");
        v.put(MediaStore.Video.Media.RELATIVE_PATH, Environment.DIRECTORY_MOVIES + "/AI Screen Assistant");
        Uri dst = getContentResolver().insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, v);
        if (dst == null) throw new IllegalStateException("Galeri menolak berkas.");
        try (InputStream is = new FileInputStream(lastFile); OutputStream os = getContentResolver().openOutputStream(dst)) {
          salin(is, os);
        }
      } else {
        File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES), "AI Screen Assistant");
        if (!dir.exists() && !dir.mkdirs()) throw new IllegalStateException("Folder Movies tidak bisa dibuat (izin penyimpanan?).");
        File dst = new File(dir, nama);
        try (InputStream is = new FileInputStream(lastFile); OutputStream os = new java.io.FileOutputStream(dst)) {
          salin(is, os);
        }
        sendBroadcast(new Intent(Intent.ACTION_MEDIA_SCANNER_SCAN_FILE, Uri.fromFile(dst)));
      }
      toast("Tersimpan di galeri (Movies/AI Screen Assistant).");
    } catch (Throwable e) {
      toast("Gagal menyimpan: " + pesan(e));
    }
  }

  private static void salin(InputStream is, OutputStream os) throws Exception {
    byte[] buf = new byte[64 * 1024];
    int n;
    while ((n = is.read(buf)) > 0) os.write(buf, 0, n);
    os.flush();
  }

  // ------------------------------------------------------------------ pembantu UI

  private void atur(boolean kerja, String pesan) {
    bar.setVisibility(kerja ? View.VISIBLE : View.GONE);
    if (kerja) bar.setProgress(0);
    status.setText(pesan);
    btnBuat.setEnabled(!kerja); btnBuat.setAlpha(kerja ? 0.45f : 1f);
    btnPratinjau.setEnabled(!kerja); btnPratinjau.setAlpha(kerja ? 0.45f : 1f);
  }

  private void ui(Runnable r) { if (!isFinishing()) runOnUiThread(r); }
  private void toast(String s) { Toast.makeText(this, s, Toast.LENGTH_LONG).show(); }
  private static String pesan(Throwable e) {
    String m = e.getMessage();
    return e.getClass().getSimpleName() + (m == null ? "" : ": " + m);
  }

  private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

  private LinearLayout.LayoutParams lp(int w, int h, int top, int bottom) {
    LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(w, h);
    p.topMargin = dp(top); p.bottomMargin = dp(bottom);
    return p;
  }

  private TextView text(String s, int sp, boolean bold, int color) {
    TextView t = new TextView(this);
    t.setText(s); t.setTextSize(sp); t.setTextColor(color);
    if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
    return t;
  }

  private CheckBox check(LinearLayout root, String s, boolean on) {
    CheckBox c = new CheckBox(this);
    c.setText(s); c.setChecked(on); c.setTextColor(TXT); c.setTextSize(15);
    c.setTypeface(Typeface.DEFAULT_BOLD);
    c.setPadding(dp(8), dp(10), 0, dp(10));
    root.addView(c);
    return c;
  }

  private TextView button(LinearLayout root, String s, View.OnClickListener l) {
    TextView t = text(s, 15, true, 0xFF111111);
    t.setGravity(Gravity.CENTER);
    t.setBackgroundColor(BTN);
    t.setOnClickListener(l);
    root.addView(t, lp(-1, dp(56), 14, 0));
    return t;
  }

  private Chips chips(LinearLayout root, String judul, String[] label, String[] nilai, int def) {
    TextView t = text(judul, 15, true, TXT);
    t.setPadding(0, dp(18), 0, dp(8));
    root.addView(t);
    Chips c = new Chips(label, nilai, def);
    root.addView(c.view);
    return c;
  }

  /** Baris pilihan (satu terpilih), bisa digeser ke samping. */
  private class Chips {
    final String[] values; final boolean[] enabled; final List<TextView> vs = new ArrayList<>();
    final HorizontalScrollView view; int sel; Runnable onChange;

    Chips(String[] labels, String[] values, int def) {
      this.values = values; this.sel = def;
      enabled = new boolean[labels.length];
      view = new HorizontalScrollView(Video3DActivity.this);
      view.setHorizontalScrollBarEnabled(false);
      LinearLayout row = new LinearLayout(Video3DActivity.this);
      row.setOrientation(LinearLayout.HORIZONTAL);
      view.addView(row);
      for (int i = 0; i < labels.length; i++) {
        final int idx = i;
        enabled[i] = true;
        TextView c = text(labels[i], 14, true, TXT);
        c.setPadding(dp(18), dp(14), dp(18), dp(14));
        c.setOnClickListener(v -> { if (enabled[idx]) select(idx, true); });
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        p.rightMargin = dp(8);
        row.addView(c, p);
        vs.add(c);
      }
      paint();
    }
    String value() { return values[sel]; }
    void enable(int i, boolean on) { enabled[i] = on; paint(); }
    void select(int i, boolean notify) { sel = i; paint(); if (notify && onChange != null) onChange.run(); }
    void paint() {
      for (int i = 0; i < vs.size(); i++) {
        TextView c = vs.get(i);
        GradientDrawable g = new GradientDrawable();
        g.setColor(i == sel ? ACCENT : CHIP);
        g.setCornerRadius(dp(3));
        c.setBackground(g);
        c.setAlpha(enabled[i] ? 1f : 0.35f);
      }
    }
  }
}
