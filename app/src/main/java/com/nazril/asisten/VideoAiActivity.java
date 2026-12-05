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
 * Layar "Buat Video AI" (pengganti Buat Video 2D bergaya kartun): gambar AI per adegan + narasi + subtitel.
 * Mesin render ada di VideoAi.java. UI dibuat lewat kode, gayanya sama dengan layar lama.
 */
public class VideoAiActivity extends Activity {

  private static final int BG = 0xFF0A0F2C, PANEL = 0xFF141B4D, CHIP = 0xFF1B2250, ACCENT = 0xFF6C5CFF,
      TXT = 0xFFFFFFFF, SUB = 0xFFA9C4FF, BTN = 0xFFD8DAD9;

  private EditText input;
  private CheckBox cbAi, cbSuara, cbSuaraAi, cbMusik, cbSub;
  private Chips cGaya, cVoice, cRes, cAsp, cQual, cFps, cDur;
  private TextView status;
  private ProgressBar bar;
  private VideoView player;
  private TextView btnBuat, btnSimpan, btnBatal;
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

    TextView title = text("Buat Video AI", 26, true, TXT);
    root.addView(title);
    TextView hint = text("Cukup ketik TOPIK, AI menulis naskah dan membuat gambar tiap adegan. Atau tulis alur sendiri "
        + "(satu baris = satu adegan, matikan 'Lengkapi dengan AI' agar baris dipakai persis).", 13, true, SUB);
    hint.setPadding(0, dp(8), 0, dp(10));
    root.addView(hint);

    input = new EditText(this);
    input.setHint("Contoh topik: sehari di pasar tradisional Makassar saat pagi");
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
    cbSuara = check(root, "Suara narasi", true);
    cbSuaraAi = check(root, "Suara AI ekspresif (Gemini)", true);
    cbMusik = check(root, "Musik latar tipis", true);
    cbSub = check(root, "Subtitel", true);

    cGaya = chips(root, "Gaya visual", new String[]{"Sinematik", "Dokumenter", "Lukisan", "3D realistis"},
        new String[]{"sinematik", "dokumenter", "lukisan", "render3d"}, 0);
    cVoice = chips(root, "Suara narator", new String[]{"Otomatis", "Pria", "Wanita", "Ceria", "Berat"},
        new String[]{"auto", "pria", "wanita", "ceria", "berat"}, 0);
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

    btnBuat = button(root, "BUAT VIDEO", v -> buat());
    btnBatal = button(root, "BATAL", v -> { VideoAi.batal = true; status.setText("Membatalkan..."); });
    btnBatal.setVisibility(View.GONE);
    btnSimpan = button(root, "SIMPAN KE GALERI", v -> simpan());
    btnSimpan.setEnabled(false);
    btnSimpan.setAlpha(0.45f);

    player = new VideoView(this);
    player.setVisibility(View.GONE);
    root.addView(player, lp(-1, dp(420), 0, 16));
  }

  @Override protected void onPause() {
    super.onPause();
    try { if (player.isPlaying()) player.pause(); } catch (Throwable ignored) {}
  }

  // ------------------------------------------------------------------ pengaturan & naskah

  private VideoAi.Settings settings() {
    VideoAi.Settings st = new VideoAi.Settings();
    st.shortSide = Integer.parseInt(cRes.value());
    st.aspect = cAsp.value();
    st.quality = cQual.value();
    st.fps = Integer.parseInt(cFps.value());
    st.durSec = Integer.parseInt(cDur.value());
    st.gaya = cGaya.value();
    st.voice = cVoice.value();
    st.narasi = cbSuara.isChecked();
    st.suaraAi = cbSuaraAi.isChecked();
    st.musik = cbMusik.isChecked();
    st.subtitle = cbSub.isChecked();
    st.rapikanAi = cbAi.isChecked();
    return st;
  }

  /** Menonaktifkan resolusi yang tidak didukung encoder HP ini (mis. 4K di 60 fps). */
  private void perbaruiDukungan() {
    VideoAi.Settings t = new VideoAi.Settings();
    t.aspect = cAsp.value();
    int fps = Integer.parseInt(cFps.value());
    int pertama = -1;
    for (int i = 0; i < cRes.values.length; i++) {
      t.shortSide = Integer.parseInt(cRes.values[i]);
      boolean ok;
      try { ok = VideoAi.isSupported(t.w(), t.h(), fps); } catch (Throwable e) { ok = false; }
      cRes.enable(i, ok);
      if (ok && pertama < 0) pertama = i;
    }
    if (!cRes.enabled[cRes.sel] && pertama >= 0) cRes.select(pertama, false);
  }

  // ------------------------------------------------------------------ aksi

  private void buat() {
    final String teks = input.getText().toString().trim();
    if (teks.isEmpty()) { toast("Tulis topik atau alur dulu."); return; }
    if (sibuk) return;
    final VideoAi.Settings st = settings();
    if (!VideoAi.isSupported(st.w(), st.h(), st.fps)) {
      toast("HP ini tidak mendukung " + st.label() + ". Turunkan resolusi atau FPS.");
      return;
    }
    sibuk = true;
    VideoAi.batal = false;
    lastFile = null;
    btnSimpan.setEnabled(false); btnSimpan.setAlpha(0.45f);
    player.setVisibility(View.GONE);
    atur(true, "Memulai...");
    final File out = new File(getCacheDir(), "videoai_" + System.currentTimeMillis() + ".mp4");
    new Thread(() -> {
      try {
        float total = VideoAi.render(this, teks, st, out, (pct, msg) -> ui(() -> {
          bar.setProgress(pct);
          status.setText(msg == null ? String.valueOf(pct) + "%" : String.valueOf(msg));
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
    String nama = "VideoAI_" + System.currentTimeMillis() + ".mp4";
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
    btnBatal.setVisibility(kerja ? View.VISIBLE : View.GONE);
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
      view = new HorizontalScrollView(VideoAiActivity.this);
      view.setHorizontalScrollBarEnabled(false);
      LinearLayout row = new LinearLayout(VideoAiActivity.this);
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
