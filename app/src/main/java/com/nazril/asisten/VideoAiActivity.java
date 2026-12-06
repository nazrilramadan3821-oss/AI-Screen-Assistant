package com.nazril.asisten;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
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
 * Layar "Buat Video AI" dengan tiga tahap supaya hasil bisa diatur sebelum memakai kredit:
 *   1. BUAT NASKAH  -> AI menulis narasi + prompt gambar per adegan (1 kredit chat). Semua bisa disunting/dihapus.
 *   2. BUAT GAMBAR  -> 1 kredit gambar per adegan (ada konfirmasi dan cek sisa kredit). Tiap adegan bisa ULANGI GAMBAR.
 *   3. RENDER VIDEO -> suara + subtitel + gerak kamera menjadi MP4. Tidak memakai kredit gambar.
 * Mesin ada di VideoAi.java.
 */
public class VideoAiActivity extends Activity {

  private static final int BG = 0xFF0A0F2C, PANEL = 0xFF141B4D, CHIP = 0xFF1B2250, ACCENT = 0xFF6C5CFF,
      TXT = 0xFFFFFFFF, SUB = 0xFFA9C4FF, BTN = 0xFFD8DAD9, BAHAYA = 0xFF8B2C3A;

  private EditText input;
  private CheckBox cbAi, cbSuara, cbSuaraAi, cbMusik, cbSub;
  private Chips cGaya, cVoice, cRes, cAsp, cQual, cFps, cDur;
  private TextView status, tvKredit, tvJudulNaskah;
  private ProgressBar bar;
  private LinearLayout daftar;
  private VideoView player;
  private TextView btnNaskah, btnGambar, btnRender, btnBatal, btnSimpan;
  private File lastFile;
  private volatile boolean sibuk = false;

  private final List<VideoAi.Adegan> adegan = new ArrayList<>();
  private final List<Baris> baris = new ArrayList<>();

  /** Tampilan satu adegan di daftar sunting. */
  private class Baris {
    LinearLayout box;
    TextView judul;
    ImageView thumb;
    EditText narasi, prompt;
    TextView ulang, hapus;
  }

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

    root.addView(text("Buat Video AI", 26, true, TXT));
    TextView hint = text("Tiga tahap: (1) AI menulis naskah, Anda sunting. (2) Buat gambar tiap adegan, ulangi yang jelek. "
        + "(3) Render video. Kredit hanya terpakai saat tahap 1 dan 2.", 13, true, SUB);
    hint.setPadding(0, dp(8), 0, dp(6));
    root.addView(hint);
    tvKredit = text("Kredit: memuat...", 13, true, 0xFFFBBF24);
    tvKredit.setPadding(0, dp(2), 0, dp(10));
    root.addView(tvKredit);

    input = new EditText(this);
    input.setHint("Contoh topik: sehari di pasar tradisional Makassar saat pagi");
    input.setHintTextColor(0xFF7B86B8);
    input.setTextColor(TXT);
    input.setTextSize(16);
    input.setGravity(Gravity.TOP | Gravity.START);
    input.setMinLines(4);
    input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE);
    input.setBackgroundColor(PANEL);
    input.setPadding(dp(14), dp(14), dp(14), dp(14));
    root.addView(input, lp(-1, -2, 0, 0));

    cbAi = check(root, "Lengkapi & rapikan dengan AI (matikan: tiap baris dipakai persis)", true);
    cbSuara = check(root, "Suara narasi", true);
    cbSuaraAi = check(root, "Suara AI ekspresif (Gemini)", true);
    cbMusik = check(root, "Musik latar tipis", true);
    cbSub = check(root, "Subtitel", true);

    cGaya = chips(root, "Gaya visual (berlaku untuk gambar yang dibuat berikutnya)",
        new String[]{"Sinematik", "Dokumenter", "Lukisan", "3D realistis"},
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
    cDur = chips(root, "Target durasi (menentukan jumlah adegan)", new String[]{"Otomatis", "30 dtk", "1 menit", "2 menit"},
        new String[]{"0", "30", "60", "120"}, 0);
    Runnable cek = this::perbaruiDukungan;
    cRes.onChange = cek; cAsp.onChange = cek; cFps.onChange = cek;
    perbaruiDukungan();

    btnNaskah = button(root, "1. BUAT NASKAH", v -> buatNaskah());

    tvJudulNaskah = text("Naskah dan gambar (sunting langsung di bawah)", 16, true, TXT);
    tvJudulNaskah.setPadding(0, dp(22), 0, dp(4));
    tvJudulNaskah.setVisibility(View.GONE);
    root.addView(tvJudulNaskah);
    daftar = new LinearLayout(this);
    daftar.setOrientation(LinearLayout.VERTICAL);
    root.addView(daftar);

    btnGambar = button(root, "2. BUAT GAMBAR", v -> buatGambar());
    btnRender = button(root, "3. RENDER VIDEO", v -> render());
    btnGambar.setVisibility(View.GONE);
    btnRender.setVisibility(View.GONE);

    bar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
    bar.setMax(100);
    bar.setVisibility(View.GONE);
    root.addView(bar, lp(-1, dp(8), 16, 0));
    status = text("", 13, true, SUB);
    status.setPadding(0, dp(6), 0, 0);
    root.addView(status);

    btnBatal = button(root, "BATAL", v -> { VideoAi.batal = true; status.setText("Membatalkan..."); });
    btnBatal.setVisibility(View.GONE);
    btnSimpan = button(root, "SIMPAN KE GALERI", v -> simpan());
    btnSimpan.setEnabled(false);
    btnSimpan.setAlpha(0.45f);

    player = new VideoView(this);
    player.setVisibility(View.GONE);
    root.addView(player, lp(-1, dp(420), 0, 16));

    muatKredit();
  }

  @Override protected void onPause() {
    super.onPause();
    try { if (player.isPlaying()) player.pause(); } catch (Throwable ignored) {}
  }

  // ------------------------------------------------------------------ pengaturan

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

  // ------------------------------------------------------------------ kredit

  /** Mengambil sisa kredit dari server dan menampilkannya. Hasil juga diberikan ke callback (null jika tidak terbaca). */
  private void muatKredit() { muatKredit(null); }

  private void muatKredit(final KreditCb cb) {
    new Thread(() -> {
      final int[] k = VideoAi.kredit();
      ui(() -> {
        tvKredit.setText(k == null ? "Kredit: tidak terbaca (tetap bisa mencoba)"
            : "Kredit hari ini: chat " + k[0] + " sisa, gambar " + k[1] + " sisa (reset 00.00 WITA)");
        if (cb != null) cb.siap(k);
      });
    }).start();
  }

  private interface KreditCb { void siap(int[] k); }

  // ------------------------------------------------------------------ tahap 1: naskah

  private void buatNaskah() {
    final String teks = input.getText().toString().trim();
    if (teks.isEmpty()) { toast("Tulis topik atau alur dulu."); return; }
    if (sibuk) return;
    if (!adegan.isEmpty()) {
      new AlertDialog.Builder(this).setTitle("Buat naskah baru?")
          .setMessage("Naskah dan gambar yang sekarang akan diganti. Gambar baru memakai kredit gambar lagi.")
          .setNegativeButton("Batal", null)
          .setPositiveButton("Buat baru", (d, w) -> jalankanNaskah(teks)).show();
    } else {
      jalankanNaskah(teks);
    }
  }

  private void jalankanNaskah(final String teks) {
    sibuk = true;
    atur(true, "AI menulis naskah dan prompt gambar...");
    bar.setIndeterminate(true);
    final VideoAi.Settings st = settings();
    new Thread(() -> {
      try {
        final List<VideoAi.Adegan> hasil = VideoAi.naskah(this, teks, st);
        ui(() -> {
          bar.setIndeterminate(false);
          adegan.clear(); adegan.addAll(hasil);
          lastFile = null;
          player.setVisibility(View.GONE);
          btnSimpan.setEnabled(false); btnSimpan.setAlpha(0.45f);
          tampilkanDaftar();
          sibuk = false;
          atur(false, "Naskah siap (" + hasil.size() + " adegan). Sunting narasi atau prompt jika perlu, lalu tekan BUAT GAMBAR.");
          muatKredit();
        });
      } catch (Throwable e) {
        ui(() -> { bar.setIndeterminate(false); sibuk = false; atur(false, "Gagal: " + pesan(e)); });
      }
    }).start();
  }

  // ------------------------------------------------------------------ daftar adegan (sunting)

  private void tampilkanDaftar() {
    daftar.removeAllViews();
    baris.clear();
    for (int i = 0; i < adegan.size(); i++) {
      final VideoAi.Adegan a = adegan.get(i);
      final Baris r = new Baris();
      r.box = new LinearLayout(this);
      r.box.setOrientation(LinearLayout.VERTICAL);
      r.box.setBackgroundColor(PANEL);
      r.box.setPadding(dp(12), dp(12), dp(12), dp(12));
      LinearLayout.LayoutParams bp = lp(-1, -2, 12, 0);
      daftar.addView(r.box, bp);

      r.judul = text("Adegan " + (i + 1), 15, true, TXT);
      r.box.addView(r.judul);

      r.thumb = new ImageView(this);
      r.thumb.setScaleType(ImageView.ScaleType.CENTER_CROP);
      r.thumb.setBackgroundColor(0xFF000000);
      r.box.addView(r.thumb, lp(-1, dp(170), 8, 0));

      r.narasi = kotak(a.narasi, "Narasi (dibacakan dan jadi subtitel)", 15);
      r.box.addView(r.narasi, lp(-1, -2, 8, 0));
      TextView lab = text("Prompt gambar (bahasa Inggris, boleh disunting)", 12, true, SUB);
      lab.setPadding(0, dp(8), 0, dp(2));
      r.box.addView(lab);
      r.prompt = kotak(a.prompt, "Prompt gambar", 12);
      r.box.addView(r.prompt);

      LinearLayout aksi = new LinearLayout(this);
      aksi.setOrientation(LinearLayout.HORIZONTAL);
      r.ulang = kecil("ULANGI GAMBAR", CHIP);
      r.hapus = kecil("HAPUS", BAHAYA);
      final int idx = i;
      r.ulang.setOnClickListener(v -> ulangiGambar(idx));
      r.hapus.setOnClickListener(v -> hapusAdegan(idx));
      LinearLayout.LayoutParams p1 = new LinearLayout.LayoutParams(0, dp(44), 1f);
      p1.rightMargin = dp(8);
      aksi.addView(r.ulang, p1);
      aksi.addView(r.hapus, new LinearLayout.LayoutParams(0, dp(44), 1f));
      r.box.addView(aksi, lp(-1, -2, 10, 0));

      baris.add(r);
      isiThumb(r, a);
    }
    boolean ada = !adegan.isEmpty();
    tvJudulNaskah.setVisibility(ada ? View.VISIBLE : View.GONE);
    btnGambar.setVisibility(ada ? View.VISIBLE : View.GONE);
    btnRender.setVisibility(ada ? View.VISIBLE : View.GONE);
    perbaruiTombolGambar();
  }

  private void isiThumb(Baris r, VideoAi.Adegan a) {
    if (a.gambar != null && a.gambar.exists()) {
      BitmapFactory.Options o = new BitmapFactory.Options();
      o.inSampleSize = 4;
      Bitmap bm = BitmapFactory.decodeFile(a.gambar.getAbsolutePath(), o);
      r.thumb.setImageBitmap(bm);
      r.thumb.setVisibility(View.VISIBLE);
      r.ulang.setText("ULANGI GAMBAR");
    } else {
      r.thumb.setImageDrawable(null);
      r.thumb.setVisibility(View.GONE);
      r.ulang.setText("BUAT GAMBAR INI");
    }
  }

  private int jumlahBelumBergambar() {
    int n = 0;
    for (VideoAi.Adegan a : adegan) if (a.gambar == null || !a.gambar.exists()) n++;
    return n;
  }

  private void perbaruiTombolGambar() {
    int n = jumlahBelumBergambar();
    btnGambar.setText(n == 0 ? "2. GAMBAR SUDAH LENGKAP" : "2. BUAT GAMBAR (" + n + " adegan)");
  }

  /** Salin isi kotak sunting kembali ke data adegan. Adegan tanpa narasi dibuang. */
  private void kumpulkan() {
    for (int i = 0; i < baris.size() && i < adegan.size(); i++) {
      adegan.get(i).narasi = baris.get(i).narasi.getText().toString().trim();
      adegan.get(i).prompt = baris.get(i).prompt.getText().toString().trim();
    }
  }

  private void hapusAdegan(int idx) {
    if (sibuk) return;
    kumpulkan();
    if (idx >= 0 && idx < adegan.size()) adegan.remove(idx);
    tampilkanDaftar();
    status.setText("Adegan dihapus. Sisa " + adegan.size() + " adegan.");
  }

  // ------------------------------------------------------------------ tahap 2: gambar

  private void buatGambar() {
    if (sibuk) return;
    kumpulkan();
    final int perlu = jumlahBelumBergambar();
    if (perlu == 0) { toast("Semua adegan sudah bergambar. Pakai ULANGI GAMBAR untuk yang tidak cocok."); return; }
    for (VideoAi.Adegan a : adegan) if (a.prompt.isEmpty()) { toast("Ada prompt gambar yang kosong."); return; }
    konfirmasiKredit(perlu, () -> jalankanGambar(perlu));
  }

  /** Cek sisa kredit gambar, lalu minta konfirmasi sebelum memakainya. */
  private void konfirmasiKredit(final int perlu, final Runnable lanjut) {
    status.setText("Memeriksa kredit...");
    muatKredit(k -> {
      status.setText("");
      if (k != null && k[1] >= 0 && k[1] < perlu) {
        new AlertDialog.Builder(this).setTitle("Kredit gambar tidak cukup")
            .setMessage("Butuh " + perlu + " kredit gambar, sisa " + k[1] + ". Hapus beberapa adegan, atau coba lagi setelah reset pukul 00.00 WITA.")
            .setPositiveButton("OK", null).show();
        return;
      }
      String sisa = (k == null || k[1] < 0) ? "" : " (sisa " + k[1] + ")";
      new AlertDialog.Builder(this).setTitle("Pakai kredit gambar?")
          .setMessage("Ini memakai " + perlu + " kredit gambar" + sisa + ".")
          .setNegativeButton("Batal", null)
          .setPositiveButton("Lanjut", (d, w) -> lanjut.run()).show();
    });
  }

  private void jalankanGambar(final int perlu) {
    if (sibuk) return;
    sibuk = true;
    atur(true, "Membuat gambar...");
    final VideoAi.Settings st = settings();
    new Thread(() -> {
      String galat = null;
      try {
        VideoAi.gambarSemua(this, adegan, st, (pct, msg) -> ui(() -> { bar.setProgress(pct); status.setText(msg); }));
      } catch (Throwable e) {
        galat = pesan(e);
      }
      final String g = galat;
      ui(() -> {
        for (int i = 0; i < baris.size() && i < adegan.size(); i++) isiThumb(baris.get(i), adegan.get(i));
        perbaruiTombolGambar();
        sibuk = false;
        atur(false, g == null ? "Gambar selesai. Ulangi yang kurang cocok, lalu RENDER VIDEO." : "Gagal sebagian: " + g);
        muatKredit();
      });
    }).start();
  }

  private void ulangiGambar(final int idx) {
    if (sibuk || idx < 0 || idx >= adegan.size()) return;
    kumpulkan();
    final VideoAi.Adegan a = adegan.get(idx);
    if (a.prompt.isEmpty()) { toast("Prompt gambar kosong."); return; }
    konfirmasiKredit(1, () -> {
      if (sibuk) return;
      sibuk = true;
      atur(true, "Membuat ulang gambar adegan " + (idx + 1) + "...");
      bar.setIndeterminate(true);
      final VideoAi.Settings st = settings();
      new Thread(() -> {
        String galat = null;
        try { VideoAi.gambarSatu(this, a, st); } catch (Throwable e) { galat = pesan(e); }
        final String g = galat;
        ui(() -> {
          bar.setIndeterminate(false);
          if (idx < baris.size() && idx < adegan.size() && adegan.get(idx) == a) isiThumb(baris.get(idx), a);
          perbaruiTombolGambar();
          sibuk = false;
          atur(false, g == null ? "Gambar adegan " + (idx + 1) + " diganti." : "Gagal: " + g);
          muatKredit();
        });
      }).start();
    });
  }

  // ------------------------------------------------------------------ tahap 3: render

  private void render() {
    if (sibuk) return;
    kumpulkan();
    // buang adegan tanpa narasi
    for (int i = adegan.size() - 1; i >= 0; i--) if (adegan.get(i).narasi.isEmpty()) adegan.remove(i);
    if (adegan.isEmpty()) { toast("Belum ada adegan."); return; }
    tampilkanDaftar();
    if (jumlahBelumBergambar() > 0) {
      new AlertDialog.Builder(this).setTitle("Ada adegan tanpa gambar")
          .setMessage("Adegan itu akan memakai gambar adegan terdekat. Lanjut render, atau buat gambarnya dulu?")
          .setNegativeButton("Buat gambar dulu", null)
          .setPositiveButton("Tetap render", (d, w) -> jalankanRender()).show();
    } else {
      jalankanRender();
    }
  }

  private void jalankanRender() {
    final VideoAi.Settings st = settings();
    if (!VideoAi.isSupported(st.w(), st.h(), st.fps)) {
      toast("HP ini tidak mendukung " + st.label() + ". Turunkan resolusi atau FPS.");
      return;
    }
    if (sibuk) return;
    sibuk = true;
    lastFile = null;
    btnSimpan.setEnabled(false); btnSimpan.setAlpha(0.45f);
    player.setVisibility(View.GONE);
    atur(true, "Menyiapkan suara...");
    final File out = new File(getCacheDir(), "videoai_" + System.currentTimeMillis() + ".mp4");
    new Thread(() -> {
      try {
        float total = VideoAi.renderAkhir(this, adegan, st, out, (pct, msg) -> ui(() -> {
          bar.setProgress(pct);
          status.setText(msg == null ? (pct + "%") : msg);
        }));
        final float detik = total;
        ui(() -> {
          lastFile = out;
          sibuk = false;
          atur(false, "Selesai (" + Math.round(detik) + " detik). Memutar...");
          btnSimpan.setEnabled(true); btnSimpan.setAlpha(1f);
          putar(out);
          muatKredit();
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
    View[] k = {btnNaskah, btnGambar, btnRender};
    for (View v : k) { v.setEnabled(!kerja); v.setAlpha(kerja ? 0.45f : 1f); }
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

  private EditText kotak(String isi, String petunjuk, int sp) {
    EditText e = new EditText(this);
    e.setText(isi);
    e.setHint(petunjuk);
    e.setHintTextColor(0xFF7B86B8);
    e.setTextColor(TXT);
    e.setTextSize(sp);
    e.setGravity(Gravity.TOP | Gravity.START);
    e.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE);
    e.setBackgroundColor(0xFF0F1540);
    e.setPadding(dp(10), dp(10), dp(10), dp(10));
    return e;
  }

  private TextView kecil(String s, int warna) {
    TextView t = text(s, 13, true, TXT);
    t.setGravity(Gravity.CENTER);
    t.setBackgroundColor(warna);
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
