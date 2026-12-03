package com.nazril.asisten;

import android.app.Activity;
import android.content.ContentValues;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.HorizontalScrollView;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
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
 * Layar "Buat Video 2D":
 *  - ketik topik saja  -> AI membuat alur (maks. 8 scene)
 *  - tulis alur sendiri (>= 2 baris) -> AI merapikan + menambah visual
 *  - pilih kualitas 480p / 720p HD / 1080p Full HD
 */
public class Video2DActivity extends Activity {

  private static final int BG = 0xFF0A0F2E;

  private EditText input;
  private CheckBox cbAi, cbSuara, cbLatar;
  private final Video2D.Settings set = new Video2D.Settings();
  private EditText etDurasi;
  private int durMode = 0;   // detik; 0 = otomatis; -1 = kustom
  private TextView infoDurasi;
  private Button btnBuat, btnSimpan;
  private TextView status, naskah;
  private ProgressBar bar;
  private VideoView video;

  private File hasil;
  private volatile boolean sibuk = false;

  @Override
  protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().setStatusBarColor(BG);
    getWindow().setNavigationBarColor(BG);

    ScrollView sv = new ScrollView(this);
    sv.setBackgroundColor(BG);
    LinearLayout root = new LinearLayout(this);
    root.setOrientation(LinearLayout.VERTICAL);
    int pad = dp(20);
    root.setPadding(pad, dp(36), pad, dp(28));
    sv.addView(root);

    root.addView(text("Buat Video 2D", 24, Color.WHITE, true));
    TextView petunjuk = text(
        "Cukup ketik TOPIK, AI melengkapi alurnya. Atau tulis alur sendiri (satu baris = satu adegan, maks. 8 baris): "
      + "baris 1 = pembuka, baris diawali \"Contoh\" = contoh, baris terakhir = penutup. AI akan merapikan dan menambah gambar.",
        13, 0xFFA5C8FF, false);
    petunjuk.setPadding(0, dp(6), 0, dp(10));
    root.addView(petunjuk);

    input = new EditText(this);
    input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
    input.setMinLines(5);
    input.setGravity(Gravity.TOP | Gravity.START);
    input.setTextColor(Color.WHITE);
    input.setHintTextColor(0xFF7C8BB5);
    input.setHint("Contoh topik: cara memakai AI Screen Assistant untuk mengerjakan PR");
    input.setBackgroundColor(0xFF141B45);
    input.setPadding(dp(12), dp(10), dp(12), dp(10));
    root.addView(input, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

    cbAi = check("Lengkapi & rapikan dengan AI", true);
    cbSuara = check("Suara narasi", true);
    cbLatar = check("Suara latar hutan (tipis)", true);
    root.addView(cbAi);
    root.addView(cbSuara);
    root.addView(cbLatar);

    // ---- Pembawa cerita + suara narator
    root.addView(judul("Pembawa cerita"));
    final String[] hostKey = {"robot", "pria", "wanita"};
    root.addView(chips(java.util.Arrays.asList("Robot", "Pria (jalan kiri-kanan)", "Wanita (jalan kiri-kanan)"), null, 1, i -> set.host = hostKey[i]));
    root.addView(judul("Suara narator"));
    final String[] voiceKey = {"auto", "pria", "wanita", "ceria", "berat", "normal"};
    root.addView(chips(java.util.Arrays.asList("Otomatis", "Pria", "Wanita", "Ceria", "Berat", "Normal"), null, 0, i -> set.voice = voiceKey[i]));

    // ---- Pengaturan render (seperti aplikasi referensi)
    root.addView(judul("Resolusi (sisi pendek)"));
    final int[] res = {480, 720, 1080, 1440, 2160};
    List<String> rl = new ArrayList<>();
    List<Boolean> ok = new ArrayList<>();
    for (int r : res) {
      rl.add(r + "p");
      ok.add(Video2D.isSupported(r * 16 / 9 & ~1, r, 30));   // uji ukuran terbesar (16:9)
    }
    root.addView(chips(rl, ok, 1, i -> set.shortSide = res[i]));

    root.addView(judul("Rasio aspek"));
    final String[] asp = {"1:1", "16:9", "9:16", "4:5"};
    root.addView(chips(java.util.Arrays.asList(asp), null, 2, i -> set.aspect = asp[i]));

    root.addView(judul("Kualitas"));
    final String[] kq = {"Low", "Medium", "High", "Ultra"};
    root.addView(chips(java.util.Arrays.asList(kq), null, 1, i -> set.quality = kq[i]));

    root.addView(judul("FPS"));
    final int[] fp = {24, 30, 60};
    root.addView(chips(java.util.Arrays.asList("24", "30", "60"), null, 1, i -> set.fps = fp[i]));

    root.addView(judul("Durasi video"));
    final int[] dr = {0, 30, 60, 120, 300, -1};
    root.addView(chips(java.util.Arrays.asList("Otomatis", "30 dtk", "1 menit", "2 menit", "5 menit", "Kustom"), null, 0, i -> {
      durMode = dr[i];
      if (etDurasi != null) etDurasi.setVisibility(durMode == -1 ? View.VISIBLE : View.GONE);
      if (infoDurasi != null) updateInfo();
    }));
    etDurasi = new EditText(this);
    etDurasi.setInputType(InputType.TYPE_CLASS_NUMBER);
    etDurasi.setHint("Durasi dalam detik (maks. 600 = 10 menit)");
    etDurasi.setTextColor(Color.WHITE);
    etDurasi.setHintTextColor(0xFF7C8BB5);
    etDurasi.setBackgroundColor(0xFF141B45);
    etDurasi.setPadding(dp(12), dp(8), dp(12), dp(8));
    etDurasi.setVisibility(View.GONE);
    root.addView(etDurasi);
    infoDurasi = text("Otomatis: mengikuti panjang narasi (sekitar 20-40 detik).", 12, 0xFF7C8BB5, false);
    root.addView(infoDurasi);

    btnBuat = button("BUAT VIDEO", 0xFFD8DAD9, 0xFF111111);
    btnSimpan = button("SIMPAN KE GALERI", 0xFFD8DAD9, 0xFF111111);
    btnSimpan.setEnabled(false);
    btnSimpan.setAlpha(0.4f);
    root.addView(btnBuat);
    root.addView(btnSimpan);

    bar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
    bar.setMax(100);
    bar.setVisibility(View.GONE);
    root.addView(bar);
    status = text("", 13, 0xFFA5C8FF, true);
    root.addView(status);

    video = new VideoView(this);
    video.setVisibility(View.GONE);
    LinearLayout.LayoutParams vlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(480));
    vlp.topMargin = dp(10);
    root.addView(video, vlp);

    naskah = text("", 13, 0xFFE2E8F0, false);
    naskah.setPadding(0, dp(12), 0, 0);
    root.addView(naskah);

    setContentView(sv);

    btnBuat.setOnClickListener(v -> mulai());
    btnSimpan.setOnClickListener(v -> simpan());
  }

  // ----------------------------------------------------------------- alur

  private void mulai() {
    if (sibuk) return;
    final String raw = input.getText().toString().trim();
    if (raw.isEmpty()) { toast("Tulis topik atau alur dulu"); return; }

    int baris = 0;
    for (String l : raw.split("\\r?\\n")) if (!l.trim().isEmpty()) baris++;
    final boolean alurSendiri = baris >= 2;
    final boolean pakaiAi = cbAi.isChecked();
    final boolean suara = cbSuara.isChecked();
    int d = durMode;
    if (d == -1) {
      try { d = Integer.parseInt(etDurasi.getText().toString().trim()); } catch (Exception e) { d = 0; }
      if (d <= 0) { toast("Isi durasi kustom dalam detik"); return; }
      d = Math.min(600, d);
    }
    set.durSec = d;
    if (!Video2D.isSupported(set.w(), set.h(), set.fps)) {
      toast("HP tidak mendukung " + set.w() + "x" + set.h() + " " + set.fps + "fps. Turunkan resolusi atau FPS.");
      return;
    }
    final Video2D.Settings q = set;
    q.ambience = cbLatar.isChecked();

    sibuk = true;
    btnBuat.setEnabled(false);
    btnSimpan.setEnabled(false);
    btnSimpan.setAlpha(0.4f);
    video.setVisibility(View.GONE);
    naskah.setText("");
    bar.setVisibility(View.VISIBLE);
    bar.setProgress(0);

    new Thread(() -> {
      try {
        List<VideoScriptAi.Scene> sc;
        if (pakaiAi) {
          ui(2, alurSendiri ? "AI merapikan alurmu..." : "AI menyusun alur dari topik...");
          try {
            sc = VideoScriptAi.generate(this, raw, alurSendiri);
          } catch (Exception e) {
            sc = VideoScriptAi.offline(raw);
            final String m = e.getMessage();
            runOnUiThread(() -> toast("AI gagal (" + m + "), memakai alur biasa"));
          }
        } else {
          sc = VideoScriptAi.offline(raw);
        }
        final List<VideoScriptAi.Scene> fin = sc;
        runOnUiThread(() -> tampilNaskah(fin));

        File out = new File(getCacheDir(), "video2d_" + System.currentTimeMillis() + ".mp4");
        final float total = Video2D.render(this, fin, q, suara, out, (pct, msg) -> ui(pct, msg));
        hasil = out;
        runOnUiThread(() -> selesai(out, total));
      } catch (Throwable e) {
        final String m = e.getMessage() == null ? e.toString() : e.getMessage();
        runOnUiThread(() -> {
          status.setText("Gagal: " + m);
          akhir();
        });
      }
    }).start();
  }

  private void tampilNaskah(List<VideoScriptAi.Scene> sc) {
    StringBuilder sb = new StringBuilder("Alur video (" + sc.size() + " adegan):\n");
    for (int i = 0; i < sc.size(); i++) {
      VideoScriptAi.Scene s = sc.get(i);
      sb.append(i + 1).append(". [").append(s.kind).append("] ").append(s.text).append('\n');
    }
    naskah.setText(sb.toString());
  }

  private void selesai(File f, float total) {
    status.setText("Video siap (" + q2(total) + ", " + set.label() + "). Ketuk video untuk putar/jeda.");
    bar.setProgress(100);
    video.setVisibility(View.VISIBLE);
    MediaController mc = new MediaController(this);
    mc.setAnchorView(video);
    video.setMediaController(mc);
    video.setVideoURI(Uri.fromFile(f));
    video.setOnPreparedListener(mp -> { mp.setLooping(true); video.start(); });
    btnSimpan.setEnabled(true);
    btnSimpan.setAlpha(1f);
    akhir();
  }

  private void akhir() {
    sibuk = false;
    btnBuat.setEnabled(true);
    if (hasil == null) bar.setVisibility(View.GONE);
  }

  private void ui(final int pct, final String msg) {
    runOnUiThread(() -> { bar.setProgress(pct); status.setText(msg); });
  }

  // --------------------------------------------------------------- simpan

  private void simpan() {
    if (hasil == null || !hasil.exists()) return;
    String nama = "AI_Video_" + System.currentTimeMillis() + ".mp4";
    try {
      if (Build.VERSION.SDK_INT >= 29) {
        ContentValues cv = new ContentValues();
        cv.put(MediaStore.Video.Media.DISPLAY_NAME, nama);
        cv.put(MediaStore.Video.Media.MIME_TYPE, "video/mp4");
        cv.put(MediaStore.Video.Media.RELATIVE_PATH, Environment.DIRECTORY_MOVIES + "/AIScreenAssistant");
        cv.put(MediaStore.Video.Media.IS_PENDING, 1);
        Uri u = getContentResolver().insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, cv);
        if (u == null) throw new Exception("Tidak bisa membuat berkas di galeri");
        try (OutputStream os = getContentResolver().openOutputStream(u); InputStream is = new FileInputStream(hasil)) {
          salin(is, os);
        }
        cv.clear();
        cv.put(MediaStore.Video.Media.IS_PENDING, 0);
        getContentResolver().update(u, cv, null, null);
        toast("Tersimpan di galeri (Movies/AIScreenAssistant)");
      } else {
        File dir = getExternalFilesDir(Environment.DIRECTORY_MOVIES);
        File tujuan = new File(dir, nama);
        try (OutputStream os = new java.io.FileOutputStream(tujuan); InputStream is = new FileInputStream(hasil)) {
          salin(is, os);
        }
        toast("Tersimpan: " + tujuan.getAbsolutePath());
      }
    } catch (Exception e) {
      toast("Gagal menyimpan: " + e.getMessage());
    }
  }

  private static void salin(InputStream is, OutputStream os) throws Exception {
    byte[] buf = new byte[65536];
    int n;
    while ((n = is.read(buf)) > 0) os.write(buf, 0, n);
    os.flush();
  }

  // --------------------------------------------------------------- util UI

  private interface Pick { void on(int i); }

  private String q2(float sec) {
    int s = Math.round(sec);
    return s >= 60 ? (s / 60) + " mnt " + (s % 60) + " dtk" : s + " dtk";
  }

  private void updateInfo() {
    if (durMode == 0) infoDurasi.setText("Otomatis: mengikuti panjang narasi (sekitar 20-40 detik).");
    else if (durMode > 0) infoDurasi.setText("Adegan dipanjangkan merata sampai " + q2(durMode) + ". Jika narasi lebih panjang, durasi mengikuti narasi.");
    else infoDurasi.setText("Kustom: isi detik di bawah (maks. 600). Video panjang butuh waktu render lebih lama.");
  }

  private TextView judul(String s) {
    TextView t = text(s, 14, Color.WHITE, true);
    t.setPadding(0, dp(14), 0, dp(4));
    return t;
  }

  /** Baris pilihan (chip) yang bisa digeser; ok == null berarti semua aktif. */
  private View chips(List<String> items, List<Boolean> ok, int def, Pick pick) {
    HorizontalScrollView hs = new HorizontalScrollView(this);
    hs.setHorizontalScrollBarEnabled(false);
    LinearLayout row = new LinearLayout(this);
    row.setOrientation(LinearLayout.HORIZONTAL);
    hs.addView(row);
    final List<TextView> all = new ArrayList<>();
    final int[] cur = {def};
    for (int i = 0; i < items.size(); i++) {
      final int idx = i;
      final boolean on = ok == null || ok.get(i);
      TextView t = new TextView(this);
      t.setText(items.get(i));
      t.setTextSize(13);
      t.setTypeface(Typeface.DEFAULT_BOLD);
      t.setPadding(dp(14), dp(9), dp(14), dp(9));
      t.setAlpha(on ? 1f : 0.35f);
      LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
      lp.rightMargin = dp(8);
      row.addView(t, lp);
      all.add(t);
      t.setOnClickListener(v -> {
        if (!on) { toast("HP ini tidak mendukung pilihan itu"); return; }
        cur[0] = idx;
        warna(all, idx);
        pick.on(idx);
      });
    }
    if (ok != null && !ok.get(def)) {            // default tidak didukung -> pilih yang tertinggi yang didukung
      for (int i = ok.size() - 1; i >= 0; i--) if (ok.get(i)) { cur[0] = i; break; }
    }
    warna(all, cur[0]);
    pick.on(cur[0]);
    return hs;
  }

  private void warna(List<TextView> all, int sel) {
    for (int i = 0; i < all.size(); i++) {
      all.get(i).setBackgroundColor(i == sel ? 0xFF6D5BFF : 0xFF1B2358);
      all.get(i).setTextColor(Color.WHITE);
    }
  }

  private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }
  private void toast(String m) { Toast.makeText(this, m, Toast.LENGTH_LONG).show(); }

  private TextView text(String s, int sp, int color, boolean bold) {
    TextView t = new TextView(this);
    t.setText(s);
    t.setTextSize(sp);
    t.setTextColor(color);
    if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
    return t;
  }

  private CheckBox check(String s, boolean on) {
    CheckBox c = new CheckBox(this);
    c.setText(s);
    c.setChecked(on);
    c.setTextColor(Color.WHITE);
    c.setTypeface(Typeface.DEFAULT_BOLD);
    return c;
  }

  private Button button(String s, int bg, int fg) {
    Button b = new Button(this);
    b.setText(s);
    b.setTextColor(fg);
    b.setTypeface(Typeface.DEFAULT_BOLD);
    b.setBackgroundColor(bg);
    LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(52));
    lp.topMargin = dp(12);
    b.setLayoutParams(lp);
    return b;
  }
}
