package com.nazril.asisten;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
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
 * Layar "Buat Video 3D" (animasi orang lidi 3D memakai Video3D + Stick3D yang sudah ada di aplikasi).
 *
 * Alur:
 *   1. BUAT ALUR   -> satu baris = satu adegan. Dengan AI: VideoScriptAi.generate lalu Video3D.dariAdegan.
 *                      Tanpa AI: Stick3D.dariTeks. Tiap baris bisa disunting; keterangan aksi/kamera/tema di bawahnya
 *                      dibaca dari hasil Stick3D, jadi selalu sesuai mesin.
 *   2. PRATINJAU   -> gambar satu adegan sebelum render.
 *   3. BUAT VIDEO  -> berjalan di VideoAiService (tetap jalan saat layar dikunci, ada notifikasi progres).
 * Aksi, kamera, dan tema ditentukan KATA KUNCI di baris (tebas, orbit, malam, ...). Ketuk kata di bar kata kunci
 * untuk menambahkannya ke baris yang sedang diedit. Video 3D tidak memakai kredit gambar; hanya mode AI yang memakai
 * 1 kredit chat untuk menulis alur.
 */
public class Video3DActivity extends Activity {

  private static final int BG = 0xFF0A0F2C, PANEL = 0xFF141B4D, CHIP = 0xFF1B2250, ACCENT = 0xFF6C5CFF,
      TXT = 0xFFFFFFFF, SUB = 0xFFA9C4FF, BTN = 0xFFD8DAD9, BAHAYA = 0xFF8B2C3A;

  private static final String[][] KATA = {
      {"tebas", "tikam", "tendang", "tendang_putar", "pukul", "tangkis", "jatuh", "salto"},      // aksi
      {"orbit", "dekat", "dari atas", "rendah", "dari belakang", "miring", "samping"},             // kamera
      {"malam", "senja", "salju"},                                                                 // tema
      {"slowmo", "pedang"}};                                                                       // efek

  // alur dan hasil terakhir bertahan selama proses aplikasi hidup (layar boleh dibuat ulang)
  private static List<Stick3D.Shot> shotAktif = new ArrayList<>();
  private static File fileHasil;

  private EditText input;
  private CheckBox cbAi, cbSfx, cbSub, cbGrain;
  private Chips cTema, cRes, cAsp, cQual, cFps, cDur;
  private TextView status, tvKredit, tvJudulAlur;
  private ProgressBar bar;
  private LinearLayout daftar;
  private HorizontalScrollView barKata;
  private VideoView player;
  private TextView btnAlur, btnRender, btnBatal, btnSimpan, btnBagikan;
  private File lastFile;
  private Uri uriGaleri;
  private EditText fokus;                       // baris yang terakhir diedit, tujuan kata kunci
  private final List<Baris> baris = new ArrayList<>();
  private boolean sibukPratinjau = false;

  private class Baris {
    Stick3D.Shot shot;
    LinearLayout box;
    EditText teks;
    TextView info, prat, hapus;
    ImageView thumb;
  }

  private boolean sibuk() { return VideoAiService.berjalan; }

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

    root.addView(text("Buat Video 3D", 26, true, TXT));
    TextView hint = text("Animasi orang lidi 3D. Satu baris = satu adegan. Kata kunci seperti tebas, tendang, orbit, dekat, "
        + "malam, senja, salju, slowmo menentukan aksi, kamera, dan suasana. Proses tetap jalan walau layar dikunci.", 13, true, SUB);
    hint.setPadding(0, dp(8), 0, dp(6));
    root.addView(hint);
    tvKredit = text("", 13, true, 0xFFFBBF24);
    tvKredit.setPadding(0, dp(2), 0, dp(8));
    root.addView(tvKredit);

    input = new EditText(this);
    input.setHint("Contoh: dua pendekar berduel pedang di tepi tebing saat senja, lalu satu jatuh");
    input.setHintTextColor(0xFF7B86B8);
    input.setTextColor(TXT);
    input.setTextSize(16);
    input.setGravity(Gravity.TOP | Gravity.START);
    input.setMinLines(4);
    input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE);
    input.setBackgroundColor(PANEL);
    input.setPadding(dp(14), dp(14), dp(14), dp(14));
    root.addView(input, lp(-1, -2, 0, 0));

    cbAi = check(root, "Lengkapi alur dengan AI (memakai 1 kredit chat)", true);
    cbSfx = check(root, "Efek suara (pedang, langkah, dll.)", true);
    cbSub = check(root, "Subtitel", true);
    cbGrain = check(root, "Efek grain film", false);

    cTema = chips(root, "Tema suasana (bawaan semua adegan)", new String[]{"Otomatis", "Siang", "Senja", "Malam", "Salju"},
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

    btnAlur = button(root, "1. BUAT ALUR", v -> buatAlur());

    tvJudulAlur = text("Alur adegan (sunting langsung)", 16, true, TXT);
    tvJudulAlur.setPadding(0, dp(22), 0, dp(4));
    tvJudulAlur.setVisibility(View.GONE);
    root.addView(tvJudulAlur);

    // bar kata kunci: ketuk untuk menambahkan ke baris yang sedang diedit
    barKata = new HorizontalScrollView(this);
    barKata.setHorizontalScrollBarEnabled(false);
    LinearLayout isiBar = new LinearLayout(this);
    isiBar.setOrientation(LinearLayout.HORIZONTAL);
    barKata.addView(isiBar);
    for (String[] grup : KATA) {
      for (final String k : grup) {
        TextView c = text(k.replace('_', ' '), 13, true, TXT);
        c.setPadding(dp(14), dp(10), dp(14), dp(10));
        GradientDrawable g = new GradientDrawable();
        g.setColor(CHIP);
        g.setCornerRadius(dp(3));
        c.setBackground(g);
        c.setOnClickListener(v -> tambahKata(k));
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        p.rightMargin = dp(6);
        isiBar.addView(c, p);
      }
    }
    barKata.setVisibility(View.GONE);
    root.addView(barKata, lp(-1, -2, 6, 0));

    daftar = new LinearLayout(this);
    daftar.setOrientation(LinearLayout.VERTICAL);
    root.addView(daftar);

    btnRender = button(root, "2. BUAT VIDEO", v -> render());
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
    btnBagikan = button(root, "BAGIKAN", v -> bagikan());
    aktifkan(btnSimpan, false);
    aktifkan(btnBagikan, false);

    player = new VideoView(this);
    player.setVisibility(View.GONE);
    root.addView(player, lp(-1, dp(420), 0, 16));

    if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
      requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 11);
    }
    String simpanan = prefs().getString("teks", "");
    if (!simpanan.isEmpty()) input.setText(simpanan);
    muatKredit();
  }

  @Override protected void onResume() {
    super.onResume();
    VideoAiService.pasangPendengar(getClass(), pend);
    if (!shotAktif.isEmpty() && baris.isEmpty()) tampilkanDaftar();
    boolean[] ok = {false};
    String[] msg = {null};
    if (VideoAiService.konsumsiHasil(getClass(), ok, msg)) {
      tangani(ok[0], msg[0]);
    } else if (sibuk()) {
      atur(true, VideoAiService.pesan);
      bar.setProgress(VideoAiService.pct);
    }
  }

  @Override protected void onPause() {
    super.onPause();
    VideoAiService.pasangPendengar(null);
    try { if (player.isPlaying()) player.pause(); } catch (Throwable ignored) {}
    prefs().edit().putString("teks", input.getText().toString()).apply();
    if (!sibuk()) kumpulkan();
  }

  private SharedPreferences prefs() { return getSharedPreferences("video3d", MODE_PRIVATE); }

  private final VideoAiService.Pendengar pend = new VideoAiService.Pendengar() {
    @Override public void onKemajuan(int pct, String msg) {
      bar.setIndeterminate(false);
      bar.setProgress(pct);
      status.setText(msg);
    }
    @Override public void onSelesai(boolean ok, String pesan) {
      VideoAiService.konsumsiHasil(getClass(), new boolean[1], new String[1]);
      tangani(ok, pesan);
    }
  };

  private void tangani(boolean ok, String pesan) {
    tampilkanDaftar();
    if (fileHasil != null && fileHasil.exists() && !fileHasil.equals(lastFile)) {
      lastFile = fileHasil;
      uriGaleri = null;
      putar(lastFile);
    }
    atur(false, pesan == null ? "" : pesan);
    bar.setIndeterminate(false);
    muatKredit();
  }

  // ------------------------------------------------------------------ pengaturan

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

  private void muatKredit() {
    new Thread(() -> {
      final int[] k = VideoAi.kredit();
      ui(() -> tvKredit.setText(k == null ? "" : "Kredit chat hari ini: " + k[0] + " sisa (mode AI memakai 1)"));
    }).start();
  }

  // ------------------------------------------------------------------ tahap 1: alur

  private void buatAlur() {
    final String teks = input.getText().toString().trim();
    if (teks.isEmpty()) { toast("Tulis topik atau alur dulu."); return; }
    if (sibuk()) return;
    if (!cbAi.isChecked()) {
      try {
        shotAktif = new ArrayList<>(Stick3D.dariTeks(teks));
      } catch (Throwable e) {
        toast("Gagal membaca alur: " + pesan(e));
        return;
      }
      lastFile = null;
      tampilkanDaftar();
      status.setText("Alur siap (" + shotAktif.size() + " adegan). Sunting, lalu BUAT VIDEO.");
      return;
    }
    final android.content.Context app = getApplicationContext();
    boolean mulai = VideoAiService.mulai(app, "Menulis alur 3D", Video3DActivity.class, cb -> {
      cb.onProgress(5, "AI menyusun alur 3D...");
      List<VideoScriptAi.Scene> scenes = VideoScriptAi.generate(app, teks, true);
      List<?> mentah = Video3D.dariAdegan(scenes);
      List<Stick3D.Shot> hasil = new ArrayList<>();
      for (Object o : mentah) hasil.add((Stick3D.Shot) o);
      if (hasil.isEmpty()) throw new Exception("Alur kosong.");
      shotAktif = hasil;
      return "Alur siap (" + hasil.size() + " adegan). Sunting, lalu BUAT VIDEO.";
    });
    if (!mulai) { toast("Masih ada proses yang berjalan."); return; }
    atur(true, "AI menyusun alur 3D...");
    bar.setIndeterminate(true);
  }

  // ------------------------------------------------------------------ daftar adegan

  private void tampilkanDaftar() {
    daftar.removeAllViews();
    baris.clear();
    fokus = null;
    for (int i = 0; i < shotAktif.size(); i++) {
      final Stick3D.Shot s = shotAktif.get(i);
      final Baris r = new Baris();
      r.shot = s;
      r.box = new LinearLayout(this);
      r.box.setOrientation(LinearLayout.VERTICAL);
      r.box.setBackgroundColor(PANEL);
      r.box.setPadding(dp(12), dp(12), dp(12), dp(12));
      daftar.addView(r.box, lp(-1, -2, 12, 0));

      r.box.addView(text("Adegan " + (i + 1), 15, true, TXT));
      r.teks = kotak(s.text == null ? "" : s.text, "Isi adegan (pakai kata kunci)", 15);
      r.teks.setOnFocusChangeListener((v, punya) -> { if (punya) fokus = r.teks; });
      r.box.addView(r.teks, lp(-1, -2, 8, 0));

      r.info = text(keterangan(s), 12, true, SUB);
      r.info.setPadding(0, dp(6), 0, 0);
      r.box.addView(r.info);

      r.thumb = new ImageView(this);
      r.thumb.setAdjustViewBounds(true);
      r.thumb.setBackgroundColor(0xFF000000);
      r.thumb.setVisibility(View.GONE);
      r.box.addView(r.thumb, lp(-1, -2, 8, 0));

      LinearLayout aksi = new LinearLayout(this);
      aksi.setOrientation(LinearLayout.HORIZONTAL);
      r.prat = kecil("PRATINJAU", CHIP);
      r.hapus = kecil("HAPUS", BAHAYA);
      final int idx = i;
      r.prat.setOnClickListener(v -> pratinjau(idx));
      r.hapus.setOnClickListener(v -> hapusAdegan(idx));
      LinearLayout.LayoutParams p1 = new LinearLayout.LayoutParams(0, dp(44), 1f);
      p1.rightMargin = dp(8);
      aksi.addView(r.prat, p1);
      aksi.addView(r.hapus, new LinearLayout.LayoutParams(0, dp(44), 1f));
      r.box.addView(aksi, lp(-1, -2, 10, 0));
      baris.add(r);
    }
    boolean ada = !shotAktif.isEmpty();
    tvJudulAlur.setVisibility(ada ? View.VISIBLE : View.GONE);
    barKata.setVisibility(ada ? View.VISIBLE : View.GONE);
    btnRender.setVisibility(ada ? View.VISIBLE : View.GONE);
  }

  /** Keterangan dibaca dari hasil Stick3D, jadi selalu sesuai dengan yang akan dirender. */
  private String keterangan(Stick3D.Shot s) {
    StringBuilder sb = new StringBuilder();
    sb.append("Aksi: ").append(s.aksiA).append(" vs ").append(s.aksiB);
    sb.append("  |  Kamera: ").append(s.kamera);
    sb.append("  |  Tema: ").append(s.tema == null || s.tema.isEmpty() ? "siang" : s.tema);
    if (s.pedang) sb.append("  |  pedang");
    if (s.slowmo) sb.append("  |  slowmo");
    return sb.toString();
  }

  private void tambahKata(String k) {
    EditText e = fokus != null ? fokus : (baris.isEmpty() ? null : baris.get(baris.size() - 1).teks);
    if (e == null) return;
    String t = e.getText().toString();
    e.setText(t + (t.isEmpty() || t.endsWith(" ") ? "" : " ") + k);
    e.setSelection(e.getText().length());
    // perbarui keterangan baris itu langsung
    for (Baris r : baris) {
      if (r.teks == e) {
        try { r.info.setText(keterangan(Stick3D.dariKalimat(e.getText().toString()))); } catch (Throwable ignored) {}
      }
    }
  }

  /** Teks yang berubah dibaca ulang oleh Stick3D; baris yang tidak diubah mempertahankan hasil AI-nya. */
  private void kumpulkan() {
    List<Stick3D.Shot> baru = new ArrayList<>();
    for (Baris r : baris) {
      String t = r.teks.getText().toString().trim();
      if (t.isEmpty()) continue;
      if (r.shot.text != null && t.equals(r.shot.text)) { baru.add(r.shot); continue; }
      try { baru.add(Stick3D.dariKalimat(t)); } catch (Throwable e) { baru.add(r.shot); }
    }
    if (!baris.isEmpty()) shotAktif = baru;
  }

  private void hapusAdegan(int idx) {
    if (sibuk()) return;
    kumpulkan();
    if (idx >= 0 && idx < shotAktif.size()) shotAktif.remove(idx);
    tampilkanDaftar();
    status.setText("Adegan dihapus. Sisa " + shotAktif.size() + " adegan.");
  }

  private void pratinjau(final int idx) {
    if (sibuk() || sibukPratinjau) return;
    kumpulkan();
    if (idx < 0 || idx >= shotAktif.size()) return;
    final Stick3D.Shot s = shotAktif.get(idx);
    final Video3D.Settings st = settings();
    sibukPratinjau = true;
    status.setText("Menggambar pratinjau adegan " + (idx + 1) + "...");
    new Thread(() -> {
      Bitmap bm = null;
      String galat = null;
      try { bm = Video3D.pratinjau(st, s, 1f, 360); } catch (Throwable e) { galat = pesan(e); }
      final Bitmap hasil = bm;
      final String g = galat;
      ui(() -> {
        sibukPratinjau = false;
        // daftar bisa sudah dibangun ulang; cari barisnya lewat objek adegan
        for (Baris r : baris) {
          if (r.shot == s && hasil != null) { r.thumb.setImageBitmap(hasil); r.thumb.setVisibility(View.VISIBLE); }
        }
        status.setText(g == null ? "Pratinjau adegan " + (idx + 1) + " siap." : "Pratinjau gagal: " + g);
      });
    }).start();
  }

  // ------------------------------------------------------------------ tahap 2: render

  private void render() {
    if (sibuk()) return;
    kumpulkan();
    if (shotAktif.isEmpty()) { toast("Belum ada adegan."); return; }
    final Video3D.Settings st = settings();
    if (!Video3D.isSupported(st.w(), st.h(), st.fps)) {
      toast("HP ini tidak mendukung " + st.label() + ". Turunkan resolusi atau FPS.");
      return;
    }
    final List<Stick3D.Shot> shots = new ArrayList<>(shotAktif);
    final android.content.Context app = getApplicationContext();
    final File out = new File(getCacheDir(), "video3d_" + System.currentTimeMillis() + ".mp4");
    boolean mulai = VideoAiService.mulai(app, "Membuat video 3D", Video3DActivity.class, cb -> {
      float detik;
      try {
        detik = Video3D.render(app, shots, st, out, (pct, msg) -> cb.onProgress(pct, msg));
      } catch (Exception e) {
        out.delete();
        throw e;
      }
      fileHasil = out;
      return "Selesai (" + Math.round(detik) + " detik). Memutar...";
    });
    if (!mulai) { toast("Masih ada proses yang berjalan."); return; }
    lastFile = null;
    uriGaleri = null;
    aktifkan(btnSimpan, false);
    aktifkan(btnBagikan, false);
    player.setVisibility(View.GONE);
    atur(true, "Merender video 3D...");
  }

  private void putar(File f) {
    player.setVisibility(View.VISIBLE);
    MediaController mc = new MediaController(this);
    mc.setAnchorView(player);
    player.setMediaController(mc);
    player.setVideoURI(Uri.fromFile(f));
    player.setOnPreparedListener(mp -> { mp.setLooping(true); player.start(); });
  }

  // ------------------------------------------------------------------ simpan dan bagikan

  private Uri simpanKeGaleri() throws Exception {
    if (uriGaleri != null) return uriGaleri;
    String nama = "Video3D_" + System.currentTimeMillis() + ".mp4";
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
      uriGaleri = dst;
      return dst;
    }
    // Android 8 dan 9: menulis ke folder Movies butuh izin penyimpanan (Android 10+ tidak perlu)
    if (checkSelfPermission("android.permission.WRITE_EXTERNAL_STORAGE") != PackageManager.PERMISSION_GRANTED) {
      requestPermissions(new String[]{"android.permission.WRITE_EXTERNAL_STORAGE"}, 12);
      throw new IllegalStateException("Beri izin penyimpanan, lalu tekan tombolnya lagi.");
    }
    File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES), "AI Screen Assistant");
    if (!dir.exists() && !dir.mkdirs()) throw new IllegalStateException("Folder Movies tidak bisa dibuat.");
    File dst = new File(dir, nama);
    try (InputStream is = new FileInputStream(lastFile); OutputStream os = new java.io.FileOutputStream(dst)) {
      salin(is, os);
    }
    sendBroadcast(new Intent(Intent.ACTION_MEDIA_SCANNER_SCAN_FILE, Uri.fromFile(dst)));
    return null;
  }

  private void simpan() {
    if (lastFile == null || !lastFile.exists()) { toast("Belum ada video."); return; }
    try {
      simpanKeGaleri();
      toast("Tersimpan di galeri (Movies/AI Screen Assistant).");
    } catch (Throwable e) {
      toast("Gagal menyimpan: " + pesan(e));
    }
  }

  private void bagikan() {
    if (lastFile == null || !lastFile.exists()) { toast("Belum ada video."); return; }
    try {
      Uri u = simpanKeGaleri();
      if (u == null) { toast("Video sudah disimpan di galeri. Bagikan dari aplikasi Galeri."); return; }
      Intent i = new Intent(Intent.ACTION_SEND);
      i.setType("video/mp4");
      i.putExtra(Intent.EXTRA_STREAM, u);
      i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
      startActivity(Intent.createChooser(i, "Bagikan video"));
    } catch (Throwable e) {
      toast("Gagal membagikan: " + pesan(e));
    }
  }

  private static void salin(InputStream is, OutputStream os) throws Exception {
    byte[] buf = new byte[64 * 1024];
    int n;
    while ((n = is.read(buf)) > 0) os.write(buf, 0, n);
    os.flush();
  }

  private void aktifkan(View v, boolean on) { v.setEnabled(on); v.setAlpha(on ? 1f : 0.45f); }

  private void atur(boolean kerja, String pesan) {
    bar.setVisibility(kerja ? View.VISIBLE : View.GONE);
    if (kerja) bar.setProgress(0);
    status.setText(pesan);
    View[] k = {btnAlur, btnRender};
    for (View v : k) { v.setEnabled(!kerja); v.setAlpha(kerja ? 0.45f : 1f); }
    btnBatal.setVisibility(kerja ? View.VISIBLE : View.GONE);
    if (kerja) { aktifkan(btnSimpan, false); aktifkan(btnBagikan, false); }
    else if (lastFile != null && lastFile.exists()) { aktifkan(btnSimpan, true); aktifkan(btnBagikan, true); }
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
    void pilihNilai(String v) { for (int i = 0; i < values.length; i++) if (values[i].equals(v)) { select(i, false); return; } }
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
