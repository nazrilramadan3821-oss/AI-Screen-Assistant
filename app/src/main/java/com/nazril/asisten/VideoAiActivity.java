package com.nazril.asisten;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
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
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/**
 * Layar "Buat Video AI". Alur tiga tahap supaya hasil bisa diatur sebelum memakai kredit:
 *   1. BUAT NASKAH  -> judul, penutup, narasi, prompt gambar, gerak kamera, tempo, suara suasana per adegan. Semua bisa disunting.
 *   2. BUAT GAMBAR  -> 1 kredit gambar per adegan (prompt yang sama dengan gambar tersimpan tidak memakai kredit). Bisa ULANGI per adegan.
 *   3. RENDER VIDEO -> suara + ambient + musik + gerak kamera + subtitel sorot kata -> MP4. Bisa disimpan ke galeri atau dibagikan.
 * Semua tugas panjang berjalan di VideoAiService (tetap jalan saat layar dikunci, ada notifikasi progres).
 * Proyek tersimpan otomatis dan bisa dibuka lagi lewat tombol PROYEK TERSIMPAN.
 */
public class VideoAiActivity extends Activity {

  private static final int BG = 0xFF0A0F2C, PANEL = 0xFF141B4D, CHIP = 0xFF1B2250, ACCENT = 0xFF6C5CFF,
      TXT = 0xFFFFFFFF, SUB = 0xFFA9C4FF, BTN = 0xFFD8DAD9, BAHAYA = 0xFF8B2C3A;

  private static final String[] GERAK = {"auto", "zoom_in", "zoom_out", "pan_kiri", "pan_kanan", "naik", "turun"};
  private static final String[] TEMPO = {"tenang", "sedang", "cepat"};
  private static final String[] SUASANA = {"", "hujan", "ombak", "angin", "hutan", "malam", "kota", "keramaian"};

  // ---- Template video. Satu indeks = satu template; urutannya harus sama dengan chip cGenre di onCreate.
  //      Template mengatur nada naskah (genre), gaya visual, rasio, durasi, suara narator, dan pilihan suara/kartu.
  //      Durasi sengaja pendek (30 dtk = sekitar 5 adegan = 5 kredit gambar) supaya jatah gambar harian tidak cepat habis.
  private static final String[] TPL_NAMA = {"Bebas", "Edukasi", "Cerita pendek", "Promosi", "Berita", "Motivasi",
      "Fakta unik", "Tips cepat", "Kisah sejarah"};
  private static final String[] TPL_NILAI = {"umum", "edukasi", "cerita", "promosi", "berita", "motivasi",
      "fakta", "tips", "sejarah"};
  private static final String[] CONTOH = {
      "Contoh topik: sehari di pasar tradisional Makassar saat pagi",
      "Contoh topik: cara kerja panel surya untuk pemula",
      "Contoh topik: nelayan tua dan ikan terakhir di perairan Selayar",
      "Contoh topik: promosi kopi susu gula aren dari kedai lokal",
      "Contoh topik: festival layang-layang di pantai Losari",
      "Contoh topik: bangkit setelah gagal ujian, mulai lagi hari ini",
      "Contoh topik: 5 fakta unik tentang gurita yang jarang diketahui",
      "Contoh topik: 3 tips hemat listrik di rumah tanpa alat mahal",
      "Contoh topik: kisah Pelabuhan Sunda Kelapa dari masa kerajaan sampai sekarang"};
  private static final int[] GAYA_TEMPLATE = {-1, 1, 0, 3, 1, 0, 4, 3, 2};   // indeks chip gaya; -1 = tidak diubah
  private static final String[] TPL_ASPEK = {null, "16:9", "16:9", "9:16", "16:9", "9:16", "9:16", "9:16", "16:9"};
  private static final String[] TPL_DURASI = {null, "30", "60", "30", "30", "30", "30", "30", "60"};   // nilai chip cDur
  private static final String[] TPL_SUARA = {null, "wanita", "auto", "ceria", "pria", "berat", "ceria", "wanita", "berat"};
  // Huruf = pilihan yang DINYALAKAN: m musik latar, a suara suasana, k kartu judul/penutup, s subtitel. null = tidak diubah.
  private static final String[] TPL_OPSI = {null, "mks", "maks", "mks", "ks", "mks", "ms", "ms", "maks"};

  // proyek dan hasil terakhir bertahan selama proses aplikasi hidup (layar boleh dibuat ulang)
  private static VideoAi.Proyek proyekAktif;
  private static File fileHasil;

  private EditText input, etJudul, etPenutup;
  private LinearLayout kotakJudul;
  private CheckBox cbAi, cbSuara, cbSuaraAi, cbKartu, cbAmbien, cbMusik, cbSub;
  private Chips cGenre, cGaya, cVoice, cRes, cAsp, cQual, cFps, cDur;
  private TextView status, tvKredit, tvJudulNaskah;
  private ProgressBar bar;
  private LinearLayout daftar;
  private VideoView player;
  private TextView btnProyek, btnNaskah, btnGambar, btnRender, btnBatal, btnSimpan, btnBagikan;
  private File lastFile;
  private Uri uriGaleri;

  private VideoAi.Proyek proyek;
  private final List<Baris> baris = new ArrayList<>();

  /** Tampilan satu adegan di daftar sunting. */
  private class Baris {
    LinearLayout box;
    TextView judul;
    ImageView thumb;
    EditText narasi, prompt;
    TextView ulang, hapus, gerak, tempo, suasana;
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

    String gayaAwal = getIntent() == null ? null : getIntent().getStringExtra("gaya");
    root.addView(text(gayaAwal != null && gayaAwal.contains("3d") ? "Buat Video AI 3D" : "Buat Video AI", 26, true, TXT));
    TextView hint = text("Tiga tahap: (1) AI menulis naskah, Anda sunting. (2) Buat gambar tiap adegan, ulangi yang jelek. "
        + "(3) Render video. Kredit hanya terpakai saat tahap 1 dan 2. Proses tetap jalan walau layar dikunci.", 13, true, SUB);
    hint.setPadding(0, dp(8), 0, dp(6));
    root.addView(hint);
    tvKredit = text("Kredit: memuat...", 13, true, 0xFFFBBF24);
    tvKredit.setPadding(0, dp(2), 0, dp(6));
    root.addView(tvKredit);

    btnProyek = button(root, "PROYEK TERSIMPAN", v -> bukaProyek());
    btnProyek.setBackgroundColor(CHIP);
    btnProyek.setTextColor(TXT);

    cGenre = chips(root, "Template (mengatur nada naskah, gaya, rasio, durasi, dan suara)", TPL_NAMA, TPL_NILAI, 0);

    input = new EditText(this);
    input.setHint(CONTOH[0]);
    input.setHintTextColor(0xFF7B86B8);
    input.setTextColor(TXT);
    input.setTextSize(16);
    input.setGravity(Gravity.TOP | Gravity.START);
    input.setMinLines(4);
    input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE);
    input.setBackgroundColor(PANEL);
    input.setPadding(dp(14), dp(14), dp(14), dp(14));
    root.addView(input, lp(-1, -2, 12, 0));

    // Tombol kecil: isi kotak topik dengan contoh dari template yang sedang dipilih (boleh disunting).
    TextView btnContoh = text("ISI CONTOH TOPIK", 13, true, TXT);
    btnContoh.setGravity(Gravity.CENTER);
    btnContoh.setBackgroundColor(CHIP);
    btnContoh.setOnClickListener(v -> {
      String c = CONTOH[Math.max(0, Math.min(cGenre.sel, CONTOH.length - 1))];
      input.setText(c.replaceFirst("^Contoh topik:\\s*", ""));
      input.setSelection(input.getText().length());
    });
    root.addView(btnContoh, lp(-1, dp(44), 8, 0));

    cbAi = check(root, "Lengkapi & rapikan dengan AI (matikan: tiap baris dipakai persis)", true);
    cbSuara = check(root, "Suara narasi", true);
    cbSuaraAi = check(root, "Suara AI ekspresif (Gemini)", true);
    cbAmbien = check(root, "Suara suasana (hujan, ombak, pasar, dll.)", true);
    cbMusik = check(root, "Musik latar tipis", true);
    cbKartu = check(root, "Kartu judul dan kartu penutup", true);
    cbSub = check(root, "Subtitel sorot kata", true);

    cGaya = chips(root, "Gaya visual (berlaku untuk gambar yang dibuat berikutnya)",
        new String[]{"Sinematik", "Dokumenter", "Lukisan", "3D realistis", "3D diorama", "3D tanah liat"},
        new String[]{"sinematik", "dokumenter", "lukisan", "render3d", "diorama3d", "tanahliat"}, 0);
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
    cGenre.onChange = this::terapkanTemplate;
    perbaruiDukungan();
    if (gayaAwal != null) cGaya.pilihNilai(gayaAwal);   // dari menu: "Video AI 3D" membuka dengan gaya 3D

    btnNaskah = button(root, "1. BUAT NASKAH", v -> buatNaskah());

    tvJudulNaskah = text("Naskah dan gambar (sunting langsung di bawah)", 16, true, TXT);
    tvJudulNaskah.setPadding(0, dp(22), 0, dp(4));
    tvJudulNaskah.setVisibility(View.GONE);
    root.addView(tvJudulNaskah);

    kotakJudul = new LinearLayout(this);
    kotakJudul.setOrientation(LinearLayout.VERTICAL);
    kotakJudul.setVisibility(View.GONE);
    etJudul = kotak("", "Judul (kartu di awal video)", 15);
    etPenutup = kotak("", "Penutup (kartu di akhir video)", 15);
    kotakJudul.addView(etJudul, lp(-1, -2, 6, 0));
    kotakJudul.addView(etPenutup, lp(-1, -2, 6, 0));
    root.addView(kotakJudul);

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
    btnSimpan = button(root, "SIMPAN KE GALERI", v -> simpan(false));
    btnBagikan = button(root, "BAGIKAN", v -> bagikan());
    aktifkan(btnSimpan, false);
    aktifkan(btnBagikan, false);

    player = new VideoView(this);
    player.setVisibility(View.GONE);
    root.addView(player, lp(-1, dp(420), 0, 16));

    if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
      requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 11);   // agar progres tampil di notifikasi
    }
    muatKredit();
  }

  @Override protected void onResume() {
    super.onResume();
    VideoAiService.pasangPendengar(getClass(), pend);
    if (proyek == null && proyekAktif != null) { proyek = proyekAktif; terapkanProyekKeUi(); }
    if (proyek == null && !sibuk()) bukaTerakhir();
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
    if (proyek != null && !sibuk()) { kumpulkan(); simpanProyek(); }
  }

  private final VideoAiService.Pendengar pend = new VideoAiService.Pendengar() {
    @Override public void onKemajuan(int pct, String msg) {
      bar.setIndeterminate(false);
      bar.setProgress(pct);
      status.setText(msg);
    }
    @Override public void onSelesai(boolean ok, String pesan) {
      VideoAiService.konsumsiHasil(getClass(), new boolean[1], new String[1]);   // hasil sudah ditangani di sini
      tangani(ok, pesan);
    }
  };

  /** Dipanggil setelah tugas selesai (atau saat layar dibuka kembali setelah tugas selesai). */
  private void tangani(boolean ok, String pesan) {
    if (proyekAktif != null && proyek != proyekAktif) proyek = proyekAktif;
    tampilkanDaftar();
    if (fileHasil != null && fileHasil.exists() && !fileHasil.equals(lastFile)) {
      lastFile = fileHasil;
      uriGaleri = null;
      aktifkan(btnSimpan, true);
      aktifkan(btnBagikan, true);
      putar(lastFile);
    }
    atur(false, pesan == null ? "" : pesan);
    bar.setIndeterminate(false);
    muatKredit();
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
    st.genre = cGenre.value();
    st.voice = cVoice.value();
    st.narasi = cbSuara.isChecked();
    st.suaraAi = cbSuaraAi.isChecked();
    st.musik = cbMusik.isChecked();
    st.ambien = cbAmbien.isChecked();
    st.kartuJudul = cbKartu.isChecked();
    st.subtitle = cbSub.isChecked();
    st.rapikanAi = cbAi.isChecked();
    return st;
  }

  private void terapkanKeUi(VideoAi.Settings st) {
    cRes.pilihNilai(String.valueOf(st.shortSide));
    cAsp.pilihNilai(st.aspect);
    cQual.pilihNilai(st.quality);
    cFps.pilihNilai(String.valueOf(st.fps));
    cDur.pilihNilai(String.valueOf(st.durSec));
    cGaya.pilihNilai(st.gaya);
    cGenre.pilihNilai(st.genre);
    cVoice.pilihNilai(st.voice);
    cbSuara.setChecked(st.narasi);
    cbSuaraAi.setChecked(st.suaraAi);
    cbMusik.setChecked(st.musik);
    cbAmbien.setChecked(st.ambien);
    cbKartu.setChecked(st.kartuJudul);
    cbSub.setChecked(st.subtitle);
    cbAi.setChecked(st.rapikanAi);
    input.setHint(CONTOH[Math.max(0, indexGenre(st.genre))]);
    perbaruiDukungan();
  }

  private int indexGenre(String g) {
    for (int i = 0; i < cGenre.values.length; i++) if (cGenre.values[i].equals(g)) return i;
    return 0;
  }

  /**
   * Template: ganti contoh topik, lalu terapkan paketnya (gaya visual, rasio, durasi, suara narator, pilihan suara/kartu).
   * Hanya dipanggil saat pengguna mengetuk chip; membuka proyek lama tidak menimpa pengaturannya.
   * Isi kotak topik yang sudah diketik tidak disentuh, hanya petunjuknya.
   */
  private void terapkanTemplate() {
    int i = cGenre.sel;
    if (i < 0 || i >= CONTOH.length) return;
    input.setHint(CONTOH[i]);
    if (GAYA_TEMPLATE[i] >= 0) cGaya.select(GAYA_TEMPLATE[i], false);
    if (TPL_ASPEK[i] != null) cAsp.pilihNilai(TPL_ASPEK[i]);
    if (TPL_DURASI[i] != null) cDur.pilihNilai(TPL_DURASI[i]);
    if (TPL_SUARA[i] != null) cVoice.pilihNilai(TPL_SUARA[i]);
    String o = TPL_OPSI[i];
    if (o != null) {
      cbMusik.setChecked(o.indexOf('m') >= 0);
      cbAmbien.setChecked(o.indexOf('a') >= 0);
      cbKartu.setChecked(o.indexOf('k') >= 0);
      cbSub.setChecked(o.indexOf('s') >= 0);
    }
    perbaruiDukungan();   // rasio berubah: segarkan resolusi yang didukung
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

  private interface KreditCb { void siap(int[] k); }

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

  // ------------------------------------------------------------------ proyek tersimpan

  private SharedPreferences prefs() { return getSharedPreferences("videoai", MODE_PRIVATE); }

  private void simpanProyek() {
    if (proyek == null) return;
    VideoAi.simpanProyek(getApplicationContext(), proyek, settings());
    prefs().edit().putString("terakhir", proyek.id).apply();
  }

  private void bukaTerakhir() {
    String id = prefs().getString("terakhir", null);
    if (id == null) return;
    try { muat(id, false); } catch (Throwable ignored) {}
  }

  private void bukaProyek() {
    if (sibuk()) return;
    final List<VideoAi.Ringkas> ls = VideoAi.daftarProyek(this);
    if (ls.isEmpty()) { toast("Belum ada proyek tersimpan."); return; }
    SimpleDateFormat df = new SimpleDateFormat("d MMM HH:mm", new Locale("id", "ID"));
    String[] item = new String[ls.size()];
    for (int i = 0; i < ls.size(); i++) {
      VideoAi.Ringkas r = ls.get(i);
      item[i] = r.judul + "\n" + r.jumlah + " adegan, " + df.format(new Date(r.diubah));
    }
    final AlertDialog d = new AlertDialog.Builder(this).setTitle("Proyek tersimpan (tahan lama untuk menghapus)")
        .setItems(item, (dd, w) -> { try { muat(ls.get(w).id, true); } catch (Throwable e) { toast("Gagal membuka: " + pesan(e)); } })
        .setNegativeButton("Tutup", null).create();
    d.show();
    d.getListView().setOnItemLongClickListener((p, v, pos, id) -> {
      final VideoAi.Ringkas r = ls.get(pos);
      new AlertDialog.Builder(this).setTitle("Hapus proyek?").setMessage(r.judul)
          .setNegativeButton("Batal", null)
          .setPositiveButton("Hapus", (x, y) -> { VideoAi.hapusProyek(this, r.id); d.dismiss(); toast("Proyek dihapus."); }).show();
      return true;
    });
  }

  private void muat(String id, boolean tampilPesan) throws Exception {
    VideoAi.Settings st = new VideoAi.Settings();
    VideoAi.Proyek p = VideoAi.muatProyek(this, id, st);
    proyek = p;
    proyekAktif = p;
    terapkanKeUi(st);
    input.setText(p.input);
    lastFile = null;
    uriGaleri = null;
    player.setVisibility(View.GONE);
    aktifkan(btnSimpan, false);
    aktifkan(btnBagikan, false);
    prefs().edit().putString("terakhir", p.id).apply();
    tampilkanDaftar();
    if (tampilPesan) status.setText("Proyek dibuka (" + p.adegan.size() + " adegan).");
  }

  private void terapkanProyekKeUi() { tampilkanDaftar(); if (proyek != null) input.setText(proyek.input); }

  // ------------------------------------------------------------------ tahap 1: naskah

  private void buatNaskah() {
    final String teks = input.getText().toString().trim();
    if (teks.isEmpty()) { toast("Tulis topik atau alur dulu."); return; }
    if (sibuk()) return;
    if (proyek != null && !proyek.adegan.isEmpty()) {
      new AlertDialog.Builder(this).setTitle("Buat naskah baru?")
          .setMessage("Proyek yang sekarang tetap tersimpan di PROYEK TERSIMPAN. Naskah baru memakai 1 kredit chat.")
          .setNegativeButton("Batal", null)
          .setPositiveButton("Buat baru", (d, w) -> jalankanNaskah(teks)).show();
    } else {
      jalankanNaskah(teks);
    }
  }

  private void jalankanNaskah(final String teks) {
    if (proyek != null) { kumpulkan(); simpanProyek(); }
    final VideoAi.Settings st = settings();
    final android.content.Context app = getApplicationContext();
    boolean mulai = VideoAiService.mulai(app, "Menulis naskah", cb -> {
      cb.onProgress(1, "AI menulis naskah dan prompt gambar...");
      VideoAi.Proyek pr = VideoAi.naskah(app, teks, st);
      proyekAktif = pr;
      return "Naskah siap (" + pr.adegan.size() + " adegan). Sunting narasi atau prompt jika perlu, lalu tekan BUAT GAMBAR.";
    });
    if (!mulai) { toast("Masih ada proses yang berjalan."); return; }
    atur(true, "AI menulis naskah dan prompt gambar...");
    bar.setIndeterminate(true);
  }

  // ------------------------------------------------------------------ daftar adegan (sunting)

  private void tampilkanDaftar() {
    daftar.removeAllViews();
    baris.clear();
    if (proyek == null) proyek = proyekAktif;
    List<VideoAi.Adegan> adegan = proyek == null ? new ArrayList<VideoAi.Adegan>() : proyek.adegan;
    if (proyek != null) { etJudul.setText(proyek.judul); etPenutup.setText(proyek.penutup); }
    for (int i = 0; i < adegan.size(); i++) {
      final VideoAi.Adegan a = adegan.get(i);
      final Baris r = new Baris();
      r.box = new LinearLayout(this);
      r.box.setOrientation(LinearLayout.VERTICAL);
      r.box.setBackgroundColor(PANEL);
      r.box.setPadding(dp(12), dp(12), dp(12), dp(12));
      daftar.addView(r.box, lp(-1, -2, 12, 0));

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

      // pengatur gerak kamera, tempo, dan suara suasana: ketuk untuk mengganti pilihan
      LinearLayout atur = new LinearLayout(this);
      atur.setOrientation(LinearLayout.HORIZONTAL);
      r.gerak = kecil("", CHIP);
      r.tempo = kecil("", CHIP);
      r.suasana = kecil("", CHIP);
      r.gerak.setOnClickListener(v -> { a.gerak = berikut(GERAK, a.gerak); labelPengatur(r, a); });
      r.tempo.setOnClickListener(v -> { a.tempo = berikut(TEMPO, a.tempo); labelPengatur(r, a); });
      r.suasana.setOnClickListener(v -> { a.suasana = berikut(SUASANA, a.suasana); labelPengatur(r, a); });
      for (TextView t : new TextView[]{r.gerak, r.tempo, r.suasana}) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, dp(44), 1f);
        p.rightMargin = dp(6);
        atur.addView(t, p);
      }
      r.box.addView(atur, lp(-1, -2, 10, 0));
      labelPengatur(r, a);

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
      r.box.addView(aksi, lp(-1, -2, 8, 0));

      baris.add(r);
      isiThumb(r, a);
    }
    boolean ada = !adegan.isEmpty();
    tvJudulNaskah.setVisibility(ada ? View.VISIBLE : View.GONE);
    kotakJudul.setVisibility(ada ? View.VISIBLE : View.GONE);
    btnGambar.setVisibility(ada ? View.VISIBLE : View.GONE);
    btnRender.setVisibility(ada ? View.VISIBLE : View.GONE);
    perbaruiTombolGambar();
  }

  private static String berikut(String[] daftar, String sekarang) {
    int i = 0;
    for (int k = 0; k < daftar.length; k++) if (daftar[k].equals(sekarang == null ? "" : sekarang)) i = k;
    return daftar[(i + 1) % daftar.length];
  }

  private void labelPengatur(Baris r, VideoAi.Adegan a) {
    r.gerak.setText("Gerak: " + (a.gerak == null ? "auto" : a.gerak.replace('_', ' ')));
    r.tempo.setText("Tempo: " + (a.tempo == null ? "sedang" : a.tempo));
    r.suasana.setText("Suara: " + (a.suasana == null || a.suasana.isEmpty() ? "hening" : a.suasana));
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
    if (proyek == null) return 0;
    for (VideoAi.Adegan a : proyek.adegan) if (a.gambar == null || !a.gambar.exists()) n++;
    return n;
  }

  private void perbaruiTombolGambar() {
    int n = jumlahBelumBergambar();
    btnGambar.setText(n == 0 ? "2. GAMBAR SUDAH LENGKAP" : "2. BUAT GAMBAR (" + n + " adegan)");
  }

  /** Salin isi kotak sunting kembali ke data proyek. */
  private void kumpulkan() {
    if (proyek == null) return;
    proyek.judul = etJudul.getText().toString().trim();
    proyek.penutup = etPenutup.getText().toString().trim();
    for (int i = 0; i < baris.size() && i < proyek.adegan.size(); i++) {
      proyek.adegan.get(i).narasi = baris.get(i).narasi.getText().toString().trim();
      proyek.adegan.get(i).prompt = baris.get(i).prompt.getText().toString().trim();
    }
  }

  private void hapusAdegan(int idx) {
    if (sibuk() || proyek == null) return;
    kumpulkan();
    if (idx >= 0 && idx < proyek.adegan.size()) proyek.adegan.remove(idx);
    simpanProyek();
    tampilkanDaftar();
    status.setText("Adegan dihapus. Sisa " + proyek.adegan.size() + " adegan.");
  }

  // ------------------------------------------------------------------ tahap 2: gambar

  private void buatGambar() {
    if (sibuk() || proyek == null) return;
    kumpulkan();
    simpanProyek();
    final int belum = jumlahBelumBergambar();
    if (belum == 0) { toast("Semua adegan sudah bergambar. Pakai ULANGI GAMBAR untuk yang tidak cocok."); return; }
    for (VideoAi.Adegan a : proyek.adegan) if (a.prompt.isEmpty()) { toast("Ada prompt gambar yang kosong."); return; }
    final int perlu = VideoAi.perluKredit(this, proyek.adegan, settings());   // yang ada di cache prompt tidak dihitung
    if (perlu == 0) { jalankanGambar(); return; }
    konfirmasiKredit(perlu, belum - perlu, this::jalankanGambar);
  }

  /** Cek sisa kredit gambar, lalu minta konfirmasi sebelum memakainya. */
  private void konfirmasiKredit(final int perlu, final int dariCache, final Runnable lanjut) {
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
      String cache = dariCache > 0 ? " " + dariCache + " adegan memakai gambar tersimpan tanpa kredit." : "";
      new AlertDialog.Builder(this).setTitle("Pakai kredit gambar?")
          .setMessage("Ini memakai " + perlu + " kredit gambar" + sisa + "." + cache)
          .setNegativeButton("Batal", null)
          .setPositiveButton("Lanjut", (d, w) -> lanjut.run()).show();
    });
  }

  private void jalankanGambar() {
    if (sibuk() || proyek == null) return;
    final VideoAi.Settings st = settings();
    final VideoAi.Proyek p = proyek;
    final android.content.Context app = getApplicationContext();
    boolean mulai = VideoAiService.mulai(app, "Membuat gambar", cb -> {
      VideoAi.gambarSemua(app, p, st, cb);
      return "Gambar selesai. Ulangi yang kurang cocok, atur gerak kamera, lalu RENDER VIDEO.";
    });
    if (!mulai) { toast("Masih ada proses yang berjalan."); return; }
    atur(true, "Membuat gambar...");
  }

  private void ulangiGambar(final int idx) {
    if (sibuk() || proyek == null || idx < 0 || idx >= proyek.adegan.size()) return;
    kumpulkan();
    simpanProyek();
    final VideoAi.Adegan a = proyek.adegan.get(idx);
    if (a.prompt.isEmpty()) { toast("Prompt gambar kosong."); return; }
    konfirmasiKredit(1, 0, () -> {
      if (sibuk()) return;
      final VideoAi.Settings st = settings();
      final VideoAi.Proyek p = proyek;
      final android.content.Context app = getApplicationContext();
      boolean mulai = VideoAiService.mulai(app, "Mengulang gambar", cb -> {
        cb.onProgress(10, "Membuat ulang gambar adegan " + (idx + 1) + "...");
        VideoAi.gambarSatu(app, p, a, st);
        return "Gambar adegan " + (idx + 1) + " diganti.";
      });
      if (!mulai) { toast("Masih ada proses yang berjalan."); return; }
      atur(true, "Membuat ulang gambar adegan " + (idx + 1) + "...");
      bar.setIndeterminate(true);
    });
  }

  // ------------------------------------------------------------------ tahap 3: render

  private void render() {
    if (sibuk() || proyek == null) return;
    kumpulkan();
    // buang adegan tanpa narasi
    for (int i = proyek.adegan.size() - 1; i >= 0; i--) if (proyek.adegan.get(i).narasi.isEmpty()) proyek.adegan.remove(i);
    if (proyek.adegan.isEmpty()) { toast("Belum ada adegan."); return; }
    simpanProyek();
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
    if (sibuk() || proyek == null) return;
    final VideoAi.Proyek p = proyek;
    final android.content.Context app = getApplicationContext();
    final File out = new File(getCacheDir(), "videoai_" + System.currentTimeMillis() + ".mp4");
    boolean mulai = VideoAiService.mulai(app, "Membuat video", cb -> {
      float detik;
      try {
        detik = VideoAi.renderAkhir(app, p, st, out, cb);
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
    atur(true, "Menyiapkan suara...");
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

  /** Menyimpan ke galeri. Mengembalikan Uri (API 29+) atau null (Android lama). Dipakai ulang jika sudah tersimpan. */
  private Uri simpanKeGaleri() throws Exception {
    if (uriGaleri != null) return uriGaleri;
    String nama = "VideoAI_" + System.currentTimeMillis() + ".mp4";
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
    if (!dir.exists() && !dir.mkdirs()) throw new IllegalStateException("Folder Movies tidak bisa dibuat (izin penyimpanan?).");
    File dst = new File(dir, nama);
    try (InputStream is = new FileInputStream(lastFile); OutputStream os = new java.io.FileOutputStream(dst)) {
      salin(is, os);
    }
    sendBroadcast(new Intent(Intent.ACTION_MEDIA_SCANNER_SCAN_FILE, Uri.fromFile(dst)));
    return null;
  }

  private void simpan(boolean diam) {
    if (lastFile == null || !lastFile.exists()) { toast("Belum ada video."); return; }
    try {
      simpanKeGaleri();
      if (!diam) toast("Tersimpan di galeri (Movies/AI Screen Assistant).");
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

  // ------------------------------------------------------------------ pembantu UI

  private void atur(boolean kerja, String pesan) {
    bar.setVisibility(kerja ? View.VISIBLE : View.GONE);
    if (kerja) bar.setProgress(0);
    status.setText(pesan);
    View[] k = {btnProyek, btnNaskah, btnGambar, btnRender};
    for (View v : k) { v.setEnabled(!kerja); v.setAlpha(kerja ? 0.45f : 1f); }
    if (kerja) { aktifkan(btnSimpan, false); aktifkan(btnBagikan, false); }
    else if (lastFile != null && lastFile.exists()) { aktifkan(btnSimpan, true); aktifkan(btnBagikan, true); }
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
