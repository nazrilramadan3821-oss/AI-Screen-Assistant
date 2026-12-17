package com.nazril.asisten;

import android.app.Activity;
import android.app.AlertDialog;
import android.Manifest;
import android.content.pm.PackageManager;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaPlayer;
import android.media.MediaRecorder;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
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
import android.widget.Button;
import android.widget.EditText;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.MediaController;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;
import android.widget.VideoView;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.RandomAccessFile;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Random;

/**
 * Studio Video: satu layar untuk semua jenis video. Alurnya sama untuk semua template:
 * ide -> pilih template -> naskah (bisa disunting) -> buat video -> putar, simpan, bagikan.
 *
 * Template gambar AI (sinematik, dokumenter, 3D, diorama, lukisan, tanah liat) memakai mesin VideoAi.
 * Template animasi (kartun 2D, orang lidi 3D) memakai mesin Video2D dan Video3D.
 * Semua pekerjaan berat berjalan di VideoAiService supaya tetap lanjut saat layar ditutup.
 */
public class VideoStudioActivity extends Activity {

  private static final int BG = 0xFF0A0F2C, PANEL = 0xFF141B4D, PANEL2 = 0xFF1C2563, TXT = 0xFFFFFFFF, SUB = 0xFFA9C4FF,
      AKSEN = 0xFF4F8CFF, HIJAU = 0xFF2ECC71, MERAH = 0xFFFF6B6B;

  // ---- template: id, label, deskripsi, apakah gambar AI
  private static final String[][] TEMPLATE = {
      {"sinematik", "🎬 Sinematik", "Foto nyata bergaya film, cahaya dramatis.", "1"},
      {"dokumenter", "📷 Dokumenter", "Foto apa adanya, warna natural.", "1"},
      {"render3d", "🧊 3D Render", "Gambar 3D realistis dengan kedalaman.", "1"},
      {"diorama3d", "🏝️ Diorama", "Miniatur 3D isometrik yang rapi.", "1"},
      {"lukisan", "🎨 Lukisan", "Lukisan digital dengan sapuan kuas.", "1"},
      {"tanahliat", "🧸 Tanah liat", "Gaya stop-motion tanah liat.", "1"},
      {"animasi3d", "🎭 Animasi 3D", "Tokoh 3D blok yang benar-benar bergerak: jalan, lari, lompat, duduk, tertawa, menangis. Bibir ikut suara, mata berkedip, kamera sinematik otomatis, 8 lokasi. Tanpa kredit gambar.", "1"},
      {"cerita3d", "🧱 Cerita 3D", "Cerita ber-tokoh seperti animasi 3D TikTok: dialog, label nama, potongan kamera cepat, suara beda tiap tokoh.", "1"},
      {"kartun2d", "🖍️ Kartun 2D", "Tokoh dan latar kartun datar. Tanpa kredit gambar.", "0"},
      {"lidi3d", "🕴️ Orang lidi 3D", "Aksi duel orang lidi 3D. Tanpa kredit gambar.", "0"}};

  private static final String[] CONTOH = {
      "sehari di pasar tradisional Makassar saat pagi",
      "cara kerja panel surya untuk pemula",
      "nelayan tua dan ikan terakhir di perairan Selayar",
      "promosi kopi susu gula aren dari kedai lokal",
      "festival layang-layang di pantai Losari",
      "bangkit setelah gagal ujian, mulai lagi hari ini",
      "dua pendekar bertarung di atas jembatan saat senja"};

  // ---- hasil yang bertahan walau layar ditutup (dibaca lagi saat layar dibuka)
  static volatile VideoAi.Proyek proyekAktif;
  static volatile List<VideoScriptAi.Scene> adeganAktif;
  static volatile File fileHasil;

  // ---- pilihan pengguna
  private String templ = "sinematik";
  private String rasio = "9:16";
  private int durasi = 0;
  private int resolusi = 720;
  private String suara = "auto";
  private boolean narasi = true, musik = true, subtitel = true;
  private String latar = "";
  private float volDialog = 1f, volMusik = 0.08f, volEfek = 0.10f;
  private boolean pakaiDekor = true;
  private boolean kartuWaktu = false, pakaiTokoh = false;
  private LinearLayout kCerita;
  private Button btnSimpanTokoh;
  private int seedProyek = new Random().nextInt(2000000000) + 1;   // menjaga tampilan antar gambar dalam satu proyek mirip

  private VideoAi.Proyek proyek;
  private List<VideoScriptAi.Scene> adegan;
  private File lastFile;
  private Uri uriGaleri;

  // ---- tampilan
  private EditText input;
  private LinearLayout daftar, gridTemplate, kartuNaskah, kartuHasil;
  private TextView status, tvKredit, tvTemplateInfo;
  private ProgressBar bar;
  private Button btnNaskah, btnBuat, btnBatal, btnSimpan, btnBagikan, btnLanjut;
  private VideoView player;
  private final List<TextView> kartuTemplate = new ArrayList<>();

  private boolean sibuk() { return VideoAiService.berjalan; }
  private boolean ai() { for (String[] t : TEMPLATE) if (t[0].equals(templ)) return "1".equals(t[3]); return true; }

  // ================================================================ UI

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().setStatusBarColor(BG);
    ScrollView sv = new ScrollView(this);
    sv.setBackgroundColor(BG);
    LinearLayout root = new LinearLayout(this);
    root.setOrientation(LinearLayout.VERTICAL);
    root.setPadding(dp(16), dp(28), dp(16), dp(48));
    sv.addView(root);
    setContentView(sv);

    root.addView(text("Studio Video", 28, true, TXT));
    TextView s = text("Satu tempat untuk semua video. Tulis ide, pilih template, selesai.", 14, false, SUB);
    s.setPadding(0, dp(4), 0, dp(4));
    root.addView(s);
    tvKredit = text("", 12, false, SUB);
    root.addView(tvKredit);

    // ---- 1. ide
    LinearLayout k1 = kartu(root, "1. Ide");
    input = new EditText(this);
    input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
    input.setMinLines(3);
    input.setGravity(Gravity.TOP | Gravity.START);
    input.setHint("Tulis topik atau alur ceritamu...");
    input.setHintTextColor(0x88FFFFFF);
    input.setTextColor(TXT);
    input.setTextSize(15);
    input.setBackground(bulat(PANEL2, 10));
    input.setPadding(dp(12), dp(10), dp(12), dp(10));
    k1.addView(input, lp(-1, -2, 4, 8));
    LinearLayout.LayoutParams lpC = lp(-2, -2, 0, 0);
    Button acak = tombol("🎲 Beri aku ide", false);
    acak.setOnClickListener(v -> input.setText(CONTOH[new Random().nextInt(CONTOH.length)]));
    k1.addView(acak, lpC);

    // ---- 2. template
    LinearLayout k2 = kartu(root, "2. Template");
    gridTemplate = new LinearLayout(this);
    gridTemplate.setOrientation(LinearLayout.VERTICAL);
    k2.addView(gridTemplate, lp(-1, -2, 4, 4));
    for (int i = 0; i < TEMPLATE.length; i += 2) {
      LinearLayout baris = new LinearLayout(this);
      baris.setOrientation(LinearLayout.HORIZONTAL);
      gridTemplate.addView(baris, lp(-1, -2, 0, 8));
      for (int j = i; j < Math.min(i + 2, TEMPLATE.length); j++) {
        final String id = TEMPLATE[j][0];
        TextView t = text(TEMPLATE[j][1], 15, true, TXT);
        t.setGravity(Gravity.CENTER);
        t.setPadding(dp(8), dp(14), dp(8), dp(14));
        t.setOnClickListener(v -> { templ = id; segarTemplate(); });
        kartuTemplate.add(t);
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, -2, 1f);
        p.rightMargin = j % 2 == 0 ? dp(8) : 0;
        baris.addView(t, p);
      }
    }
    tvTemplateInfo = text("", 12, false, SUB);
    k2.addView(tvTemplateInfo);

    // ---- 3. pengaturan
    LinearLayout k3 = kartu(root, "3. Pengaturan");
    pilihan(k3, "Rasio", new String[]{"9:16 Vertikal", "16:9 Lebar", "1:1 Kotak"}, new String[]{"9:16", "16:9", "1:1"}, 0, v -> rasio = v);
    pilihan(k3, "Durasi", new String[]{"Otomatis", "± 30 dtk", "± 60 dtk"}, new String[]{"0", "30", "60"}, 0, v -> durasi = Integer.parseInt(v));
    final LinearLayout lanjut = new LinearLayout(this);
    lanjut.setOrientation(LinearLayout.VERTICAL);
    lanjut.setVisibility(View.GONE);
    final Button bukaLanjut = tombol("⚙️  Pengaturan lanjutan  ▾", false);
    bukaLanjut.setOnClickListener(v -> {
      boolean buka = lanjut.getVisibility() != View.VISIBLE;
      lanjut.setVisibility(buka ? View.VISIBLE : View.GONE);
      bukaLanjut.setText(buka ? "⚙️  Pengaturan lanjutan  ▴" : "⚙️  Pengaturan lanjutan  ▾");
    });
    k3.addView(bukaLanjut, lp(-1, dp(44), 8, 4));
    k3.addView(lanjut);
    pilihan(lanjut, "Kualitas", new String[]{"480p", "720p", "1080p", "4K"}, new String[]{"480", "720", "1080", "2160"}, 1, v -> resolusi = Integer.parseInt(v));
    pilihan(lanjut, "Suara", new String[]{"Otomatis", "Pria", "Wanita", "Ceria", "Berat"}, new String[]{"auto", "pria", "wanita", "ceria", "berat"}, 0, v -> suara = v);
    saklar(lanjut, "Narasi suara", true, v -> narasi = v);
    saklar(lanjut, "Musik latar", true, v -> musik = v);
    saklar(lanjut, "Subtitel", true, v -> subtitel = v);
    pilihan(lanjut, "Volume suara tokoh", new String[]{"70%", "100%", "130%"}, new String[]{"0.7", "1", "1.3"}, 1, v -> volDialog = Float.parseFloat(v));
    pilihan(lanjut, "Volume musik", new String[]{"Pelan", "Sedang", "Keras"}, new String[]{"0.03", "0.08", "0.14"}, 1, v -> volMusik = Float.parseFloat(v));
    pilihan(lanjut, "Volume efek suasana", new String[]{"Mati", "Pelan", "Sedang", "Keras"}, new String[]{"0", "0.05", "0.10", "0.18"}, 2, v -> volEfek = Float.parseFloat(v));
    saklar(lanjut, "Pakai objek dari 3D Props Studio (Animasi 3D)", true, v -> pakaiDekor = v);
    Button studioProps = tombol("🪑  3D Props Studio", false);
    studioProps.setOnClickListener(v -> startActivity(new Intent(this, PropsStudioActivity.class)));
    lanjut.addView(studioProps, lp(-1, -2, 6, 6));

    kCerita = new LinearLayout(this);
    kCerita.setOrientation(LinearLayout.VERTICAL);
    lanjut.addView(kCerita);
    kCerita.addView(text("Khusus Cerita 3D", 12, true, AKSEN));
    pilihan(kCerita, "Latar cerita", new String[]{"Otomatis", "Warung makan", "Kampus", "Rumah", "Sekolah", "Kantor", "Pasar", "Taman"},
        new String[]{"", "warung", "kampus", "rumah", "sekolah", "kantor", "pasar", "taman"}, 0, v -> latar = v);
    saklar(kCerita, "Kartu waktu di awal (mis. 16.31)", false, v -> kartuWaktu = v);
    if (!tokohTersimpan().isEmpty()) saklar(kCerita, "Pakai tokoh yang disimpan", false, v -> pakaiTokoh = v);
    else kCerita.addView(text("Setelah naskah jadi, tekan “Simpan tokoh” untuk memakai tokoh yang sama di proyek berikutnya.", 11, false, SUB));
    kCerita.setVisibility(View.GONE);

    btnNaskah = tombol("✍️  Buat Naskah", true);
    btnNaskah.setOnClickListener(v -> buatNaskah());
    root.addView(btnNaskah, lp(-1, dp(52), 14, 6));
    btnLanjut = tombol("📂  Lanjutkan proyek terakhir", false);
    btnLanjut.setOnClickListener(v -> lanjutkan());
    root.addView(btnLanjut, lp(-1, dp(44), 0, 6));

    // ---- progres
    bar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
    bar.setMax(100);
    bar.setVisibility(View.GONE);
    root.addView(bar, lp(-1, -2, 6, 0));
    status = text("", 13, false, SUB);
    root.addView(status);
    btnBatal = tombol("Batalkan", false);
    btnBatal.setVisibility(View.GONE);
    btnBatal.setOnClickListener(v -> { VideoAi.batal = true; toast("Membatalkan..."); });
    root.addView(btnBatal, lp(-2, dp(40), 4, 0));

    // ---- naskah
    kartuNaskah = kartu(root, "4. Naskah");
    kartuNaskah.setVisibility(View.GONE);
    daftar = new LinearLayout(this);
    daftar.setOrientation(LinearLayout.VERTICAL);
    kartuNaskah.addView(daftar, lp(-1, -2, 4, 0));
    btnSimpanTokoh = tombol("💾  Simpan tokoh untuk proyek lain", false);
    btnSimpanTokoh.setVisibility(View.GONE);
    btnSimpanTokoh.setOnClickListener(v -> {
      if (proyek != null && proyek.cast != null && !proyek.cast.isEmpty()) {
        getSharedPreferences("niko_video", MODE_PRIVATE).edit().putString(kunciTokoh(), proyek.cast).apply();
        toast("Tokoh disimpan. Aktifkan “Pakai tokoh yang disimpan” untuk proyek berikutnya.");
      }
    });
    kartuNaskah.addView(btnSimpanTokoh, lp(-1, dp(44), 8, 0));
    btnBuat = tombol("🎬  Buat Video", true);
    btnBuat.setOnClickListener(v -> buatVideo());
    kartuNaskah.addView(btnBuat, lp(-1, dp(52), 10, 0));

    // ---- hasil
    kartuHasil = kartu(root, "5. Hasil");
    kartuHasil.setVisibility(View.GONE);
    player = new VideoView(this);
    kartuHasil.addView(player, lp(-1, dp(360), 6, 8));
    LinearLayout aksi = new LinearLayout(this);
    aksi.setOrientation(LinearLayout.HORIZONTAL);
    btnSimpan = tombol("💾 Simpan", true);
    btnSimpan.setOnClickListener(v -> simpan());
    btnBagikan = tombol("📤 Bagikan", false);
    btnBagikan.setOnClickListener(v -> bagikan());
    aksi.addView(btnSimpan, new LinearLayout.LayoutParams(0, dp(46), 1f));
    LinearLayout.LayoutParams pb = new LinearLayout.LayoutParams(0, dp(46), 1f);
    pb.leftMargin = dp(8);
    aksi.addView(btnBagikan, pb);
    kartuHasil.addView(aksi, lp(-1, -2, 0, 0));

    segarTemplate();
    muatKredit();
    segarLanjut();
  }

  @Override protected void onResume() {
    super.onResume();
    VideoAiService.pasangPendengar(getClass(), pend);
    if (VideoAiService.berjalan) {
      atur(true, VideoAiService.pesan);
      bar.setProgress(VideoAiService.pct);
    } else {
      boolean[] ok = new boolean[1];
      String[] msg = new String[1];
      if (VideoAiService.konsumsiHasil(getClass(), ok, msg)) tangani(ok[0], msg[0]);
    }
  }

  @Override protected void onPause() {
    if (merekam) berhentiRekam();
    if (pemutar != null) { try { pemutar.release(); } catch (Throwable ignored) {} pemutar = null; }
    super.onPause();
    VideoAiService.pasangPendengar(null);
    try { if (player.isPlaying()) player.pause(); } catch (Throwable ignored) {}
    if (!sibuk()) { kumpulkan(); simpanProyek(); }
  }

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

  /** Dipanggil setelah tugas selesai (atau saat layar dibuka kembali setelah tugas selesai). */
  private void tangani(boolean ok, String pesan) {
    if (proyekAktif != null) { proyek = proyekAktif; adegan = null; }
    else if (adeganAktif != null) { adegan = adeganAktif; proyek = null; }
    tampilkanDaftar();
    File f = fileHasil;
    if (f != null && f.exists() && !f.equals(lastFile)) {
      lastFile = f;
      uriGaleri = null;
      kartuHasil.setVisibility(View.VISIBLE);
      putar(f);
    }
    atur(false, pesan == null ? "" : pesan);
    bar.setIndeterminate(false);
    muatKredit();
    segarLanjut();
  }

  // ================================================================ template dan pengaturan

  private void segarTemplate() {
    for (int i = 0; i < kartuTemplate.size(); i++) {
      boolean aktif = TEMPLATE[i][0].equals(templ);
      kartuTemplate.get(i).setBackground(bulat(aktif ? AKSEN : PANEL2, 12));
      if (aktif) tvTemplateInfo.setText(TEMPLATE[i][2]);
    }
    if (kCerita != null) kCerita.setVisibility("cerita3d".equals(templ) || "animasi3d".equals(templ) ? View.VISIBLE : View.GONE);
  }

  private interface Pilih { void ok(String v); }
  private interface Saklar { void ok(boolean v); }

  private void pilihan(LinearLayout induk, String label, String[] teks, final String[] nilai, int awal, final Pilih cb) {
    TextView l = text(label, 12, false, SUB);
    l.setPadding(0, dp(8), 0, dp(4));
    induk.addView(l);
    HorizontalScrollView hs = new HorizontalScrollView(this);
    hs.setHorizontalScrollBarEnabled(false);
    LinearLayout baris = new LinearLayout(this);
    baris.setOrientation(LinearLayout.HORIZONTAL);
    hs.addView(baris);
    induk.addView(hs);
    final List<TextView> chips = new ArrayList<>();
    for (int i = 0; i < teks.length; i++) {
      final int idx = i;
      TextView c = text(teks[i], 13, true, TXT);
      c.setPadding(dp(14), dp(8), dp(14), dp(8));
      c.setOnClickListener(v -> {
        for (int j = 0; j < chips.size(); j++) chips.get(j).setBackground(bulat(j == idx ? AKSEN : PANEL2, 20));
        cb.ok(nilai[idx]);
      });
      LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-2, -2);
      p.rightMargin = dp(6);
      baris.addView(c, p);
      chips.add(c);
    }
    for (int j = 0; j < chips.size(); j++) chips.get(j).setBackground(bulat(j == awal ? AKSEN : PANEL2, 20));
    cb.ok(nilai[awal]);
  }

  private void saklar(LinearLayout induk, String label, boolean awal, final Saklar cb) {
    Switch sw = new Switch(this);
    sw.setText(label);
    sw.setTextColor(TXT);
    sw.setChecked(awal);
    sw.setPadding(0, dp(8), 0, dp(2));
    sw.setOnCheckedChangeListener((v, on) -> cb.ok(on));
    induk.addView(sw);
    cb.ok(awal);
  }

  private VideoAi.Settings stAi() {
    VideoAi.Settings st = new VideoAi.Settings();
    st.aspect = rasio; st.durSec = durasi; st.shortSide = resolusi; st.gaya = templ; st.voice = suara; st.seed = seedProyek;
    st.narasi = narasi; st.musik = musik; st.subtitle = subtitel; st.kartuJudul = true;
    st.dialogVol = volDialog; st.musikVol = volMusik; st.ambienVol = volEfek;
    if ("animasi3d".equals(templ) && pakaiDekor) st.dekor = PropsStudioActivity.tersimpan(this);
    if ("cerita3d".equals(templ) || "animasi3d".equals(templ)) {
      st.subtitle = true; st.kartuJudul = false; st.narasi = true;
      st.latar = DESK_LATAR.containsKey(latar) ? DESK_LATAR.get(latar) : latar;
      if (kartuWaktu) st.jamAwal = String.format(Locale.US, "%02d.%02d", 6 + new Random().nextInt(16), new Random().nextInt(60));
      if (pakaiTokoh) st.tokohTetap = tokohTersimpan();
    }
    return st;
  }

  private static final java.util.Map<String, String> DESK_LATAR = new java.util.HashMap<>();
  static {
    DESK_LATAR.put("warung", "an Indonesian street food stall (warung) with a signboard, price list, cooking pots and plastic stools");
    DESK_LATAR.put("kampus", "an Indonesian university campus with a gate, benches and notice boards");
    DESK_LATAR.put("rumah", "a cozy Indonesian family house with living room, sofa, TV and a dining table");
    DESK_LATAR.put("sekolah", "an Indonesian school classroom with desks, blackboard and flags");
    DESK_LATAR.put("kantor", "a modern office with desks, computers and a meeting table");
    DESK_LATAR.put("pasar", "a busy Indonesian traditional market with stalls, baskets and hanging signs");
    DESK_LATAR.put("taman", "a city park with trees, benches, a fountain and a food cart");
  }

  private String kunciTokoh() { return "animasi3d".equals(templ) ? "tokoh3d" : "tokoh"; }

  private String tokohTersimpan() {
    try { return getSharedPreferences("niko_video", MODE_PRIVATE).getString(kunciTokoh(), ""); } catch (Exception e) { return ""; }
  }

  private Video2D.Settings st2() {
    Video2D.Settings st = new Video2D.Settings();
    st.aspect = rasio; st.durSec = durasi; st.shortSide = resolusi; st.voice = suara; st.musik = musik;
    return st;
  }

  private Video3D.Settings st3() {
    Video3D.Settings st = new Video3D.Settings();
    st.aspect = rasio; st.durSec = durasi; st.shortSide = resolusi; st.subtitle = subtitel;
    return st;
  }

  // ================================================================ naskah

  private void buatNaskah() {
    final String teks = input.getText().toString().trim();
    if (teks.isEmpty()) { toast("Tulis ide dulu, atau tekan Beri aku ide."); return; }
    if (sibuk()) { toast("Masih ada proses yang berjalan."); return; }
    if (haveNaskah()) {
      new AlertDialog.Builder(this).setTitle("Buat naskah baru?")
          .setMessage("Naskah yang sekarang akan diganti. Proyek gambar AI tetap tersimpan di Lanjutkan proyek.")
          .setNegativeButton("Batal", null)
          .setPositiveButton("Buat baru", (d, w) -> jalankanNaskah(teks)).show();
    } else {
      jalankanNaskah(teks);
    }
  }

  private boolean haveNaskah() {
    return (proyek != null && !proyek.adegan.isEmpty()) || (adegan != null && !adegan.isEmpty());
  }

  private void jalankanNaskah(final String teks) {
    if (haveNaskah()) { kumpulkan(); simpanProyek(); }
    final boolean pakaiAi = ai();
    seedProyek = new Random().nextInt(2000000000) + 1;
    final VideoAi.Settings sa = stAi();
    final Context app = getApplicationContext();
    VideoAi.batal = false;
    proyekAktif = null;
    adeganAktif = null;
    fileHasil = null;
    boolean mulai = VideoAiService.mulai(app, "Menulis naskah", VideoStudioActivity.class, cb -> {
      cb.onProgress(1, "AI menulis naskah...");
      if (pakaiAi) {
        VideoAi.Proyek pr = VideoAi.naskah(app, teks, sa);
        proyekAktif = pr;
        return "Naskah siap (" + pr.adegan.size() + " adegan). Sunting jika perlu, lalu tekan Buat Video.";
      }
      List<VideoScriptAi.Scene> sc;
      try {
        sc = VideoScriptAi.generate(app, teks, false);
      } catch (Exception e) {
        sc = VideoScriptAi.offline(teks);   // AI gagal: susun naskah sederhana di HP supaya tetap jalan
      }
      if (sc == null || sc.isEmpty()) throw new Exception("Naskah kosong. Coba ide yang lebih jelas.");
      adeganAktif = sc;
      return "Naskah siap (" + sc.size() + " adegan). Sunting jika perlu, lalu tekan Buat Video.";
    });
    if (!mulai) { toast("Masih ada proses yang berjalan."); return; }
    lastFile = null;
    kartuHasil.setVisibility(View.GONE);
    atur(true, "AI menulis naskah...");
    bar.setIndeterminate(true);
  }

  private final List<EditText> kotakNarasi = new ArrayList<>();
  private final List<EditText> kotakPrompt = new ArrayList<>();

  private void tampilkanDaftar() {
    daftar.removeAllViews();
    kotakNarasi.clear();
    kotakPrompt.clear();
    int n = proyek != null ? proyek.adegan.size() : adegan != null ? adegan.size() : 0;
    kartuNaskah.setVisibility(n == 0 ? View.GONE : View.VISIBLE);
    btnSimpanTokoh.setVisibility(proyek != null && ("cerita3d".equals(templ) || "animasi3d".equals(templ)) && proyek.cast != null && !proyek.cast.isEmpty() ? View.VISIBLE : View.GONE);
    if (n == 0) return;
    if (proyek != null && !proyek.judul.isEmpty()) {
      TextView j = text("“" + proyek.judul + "”", 16, true, TXT);
      j.setPadding(0, 0, 0, dp(6));
      daftar.addView(j);
    }
    for (int i = 0; i < n; i++) {
      final int idx = i;
      LinearLayout kt = new LinearLayout(this);
      kt.setOrientation(LinearLayout.VERTICAL);
      kt.setBackground(bulat(PANEL2, 10));
      kt.setPadding(dp(10), dp(10), dp(10), dp(10));
      daftar.addView(kt, lp(-1, -2, 0, 8));

      LinearLayout atas = new LinearLayout(this);
      atas.setOrientation(LinearLayout.HORIZONTAL);
      atas.setGravity(Gravity.CENTER_VERTICAL);
      kt.addView(atas);
      String tk = proyek != null ? proyek.adegan.get(i).tokoh : "";
      TextView no = text("Adegan " + (i + 1) + (tk == null || tk.isEmpty() ? "" : "  ·  " + tk.toUpperCase()), 13, true, SUB);
      atas.addView(no, new LinearLayout.LayoutParams(0, -2, 1f));
      if (proyek != null) {
        Button ulang = tombol("🔄 Gambar", false);
        ulang.setTextSize(12);
        ulang.setOnClickListener(v -> ulangiGambar(idx));
        atas.addView(ulang, new LinearLayout.LayoutParams(-2, dp(34)));
      }
      Button hapus = tombol("✕", false);
      hapus.setTextSize(12);
      hapus.setOnClickListener(v -> hapusAdegan(idx));
      atas.addView(hapus, new LinearLayout.LayoutParams(dp(44), dp(34)));

      if (proyek != null && !"animasi3d".equals(templ)) {
        VideoAi.Adegan a = proyek.adegan.get(i);
        ImageView im = new ImageView(this);
        im.setScaleType(ImageView.ScaleType.CENTER_CROP);
        im.setBackground(bulat(0xFF0A0F2C, 8));
        Bitmap bm = null;
        if (a.gambar != null && a.gambar.exists()) {
          BitmapFactory.Options o = new BitmapFactory.Options();
          o.inSampleSize = 4;
          bm = BitmapFactory.decodeFile(a.gambar.getAbsolutePath(), o);
        }
        if (bm != null) im.setImageBitmap(bm);
        kt.addView(im, lp(-1, dp(a.gambar != null ? 150 : 40), 6, 0));
        if (bm == null) {
          TextView t = text("Belum ada gambar (dibuat saat Buat Video)", 12, false, SUB);
          kt.addView(t);
        }
      }

      EditText nr = kotak(proyek != null ? proyek.adegan.get(i).narasi : adegan.get(i).text, "Narasi...");
      kt.addView(nr, lp(-1, -2, 6, 0));
      kotakNarasi.add(nr);
      final LinearLayout lain = new LinearLayout(this);
      lain.setOrientation(LinearLayout.VERTICAL);
      final boolean terbuka = proyek != null && (rekamIdx == i || proyek.adegan.get(i).suaraFile != null);
      lain.setVisibility(terbuka ? View.VISIBLE : View.GONE);
      if (proyek != null) {
        final Button bl = tombol(terbuka ? "⋯  Sembunyikan opsi adegan" : "⋯  Opsi adegan (suara, detail)", false);
        bl.setTextSize(12);
        bl.setOnClickListener(v -> {
          boolean b = lain.getVisibility() != View.VISIBLE;
          lain.setVisibility(b ? View.VISIBLE : View.GONE);
          bl.setText(b ? "⋯  Sembunyikan opsi adegan" : "⋯  Opsi adegan (suara, detail)");
        });
        kt.addView(bl, lp(-1, dp(38), 6, 0));
        kt.addView(lain, lp(-1, -2, 0, 0));
      }
      if (proyek != null) {
        EditText pr = kotak(proyek.adegan.get(i).prompt, "animasi3d".equals(templ) ? "lokasi=...; shot=...; aksi=...; emosi=...; hadir=..." : "Prompt gambar (bahasa Inggris)...");
        pr.setTextSize(12);
        pr.setTextColor(SUB);
        lain.addView(pr, lp(-1, -2, 6, 0));
        kotakPrompt.add(pr);
      }
      if (proyek != null) lain.addView(barisSuara(idx), lp(-1, -2, 6, 0));
    }
  }

  // ------------------------------------------------------------------ rekam suara sendiri
  private AudioRecord rekam;
  private volatile boolean merekam;
  private Thread utasRekam;
  private int rekamIdx = -1;
  private File rekamFile;
  private MediaPlayer pemutar;
  private int menungguIzin = -1;

  private View barisSuara(final int idx) {
    final VideoAi.Adegan a = proyek.adegan.get(idx);
    LinearLayout kol = new LinearLayout(this);
    kol.setOrientation(LinearLayout.VERTICAL);
    final boolean ada = a.suaraFile != null && a.suaraFile.exists();
    final boolean sedang = merekam && rekamIdx == idx;
    TextView st = text(sedang ? "🔴 Merekam... ketuk Berhenti" : ada ? "🎙 Memakai suara rekamanmu" : "🎙 Suara: AI (bisa diganti suaramu sendiri)", 12, false, ada || sedang ? TXT : SUB);
    kol.addView(st);
    LinearLayout br = new LinearLayout(this);
    br.setOrientation(LinearLayout.HORIZONTAL);
    kol.addView(br, lp(-1, -2, 4, 0));
    Button rec = tombol(sedang ? "⏹ Berhenti" : "🎙 Rekam", false);
    rec.setTextSize(12);
    rec.setOnClickListener(v -> { if (sedang) berhentiRekam(); else mulaiRekam(idx); });
    br.addView(rec, new LinearLayout.LayoutParams(0, dp(36), 1f));
    if (ada && !sedang) {
      Button putar = tombol("▶ Putar", false);
      putar.setTextSize(12);
      putar.setOnClickListener(v -> putarRekaman(a.suaraFile));
      br.addView(putar, new LinearLayout.LayoutParams(0, dp(36), 1f));
      Button del = tombol("🗑", false);
      del.setTextSize(12);
      del.setOnClickListener(v -> { try { a.suaraFile.delete(); } catch (Throwable ignored) {} a.suaraFile = null; a.nada = 1f; simpanProyek(); tampilkanDaftar(); });
      br.addView(del, new LinearLayout.LayoutParams(dp(48), dp(36)));
      final String[] nm = {"Asli", "Tinggi", "Rendah"};
      final float[] nv = {1f, 1.2f, 0.82f};
      int cur = a.nada > 1.05f ? 1 : a.nada < 0.95f ? 2 : 0;
      Button nada = tombol("Nada: " + nm[cur], false);
      nada.setTextSize(12);
      nada.setOnClickListener(v -> { a.nada = nv[(cur + 1) % 3]; simpanProyek(); tampilkanDaftar(); });
      br.addView(nada, new LinearLayout.LayoutParams(0, dp(36), 1.2f));
    }
    return kol;
  }

  private void mulaiRekam(int idx) {
    if (sibuk()) return;
    if (merekam) berhentiRekam();
    if (Build.VERSION.SDK_INT >= 23 && checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
      menungguIzin = idx;
      requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, 77);
      return;
    }
    final int sr = 44100;
    int min = AudioRecord.getMinBufferSize(sr, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
    if (min <= 0) { Toast.makeText(this, "Mikrofon tidak tersedia", Toast.LENGTH_SHORT).show(); return; }
    try {
      rekam = new AudioRecord(MediaRecorder.AudioSource.MIC, sr, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(min, sr / 2) * 2);
      if (rekam.getState() != AudioRecord.STATE_INITIALIZED) { rekam.release(); rekam = null; Toast.makeText(this, "Mikrofon tidak bisa dipakai", Toast.LENGTH_SHORT).show(); return; }
      rekamFile = new File(VideoAi.dirSuara(this), "rek_" + System.currentTimeMillis() + "_" + idx + ".wav");
      rekamIdx = idx;
      merekam = true;
      final AudioRecord rc = rekam;
      final File f = rekamFile;
      rc.startRecording();
      utasRekam = new Thread(() -> {
        try (RandomAccessFile out = new RandomAccessFile(f, "rw")) {
          out.setLength(0);
          out.write(new byte[44]);
          byte[] buf = new byte[4096];
          long total = 0;
          while (merekam && total < sr * 2L * 120) {   // maksimal 2 menit
            int r = rc.read(buf, 0, buf.length);
            if (r <= 0) break;
            out.write(buf, 0, r);
            total += r;
          }
          out.seek(0);
          out.write(kepalaWav(total, sr));
        } catch (Throwable ignored) {}
      });
      utasRekam.start();
      tampilkanDaftar();
    } catch (Throwable e) {
      merekam = false;
      Toast.makeText(this, "Gagal merekam: " + e.getMessage(), Toast.LENGTH_SHORT).show();
    }
  }

  private void berhentiRekam() {
    if (!merekam) return;
    merekam = false;
    try { if (utasRekam != null) utasRekam.join(1500); } catch (Throwable ignored) {}
    try { rekam.stop(); } catch (Throwable ignored) {}
    try { rekam.release(); } catch (Throwable ignored) {}
    rekam = null;
    if (proyek != null && rekamIdx >= 0 && rekamIdx < proyek.adegan.size() && rekamFile != null && rekamFile.length() > 44 + 44100) {
      VideoAi.Adegan a = proyek.adegan.get(rekamIdx);
      if (a.suaraFile != null && !a.suaraFile.equals(rekamFile)) try { a.suaraFile.delete(); } catch (Throwable ignored) {}
      a.suaraFile = rekamFile;
      simpanProyek();
    } else if (rekamFile != null) {
      try { rekamFile.delete(); } catch (Throwable ignored) {}
      Toast.makeText(this, "Rekaman terlalu pendek", Toast.LENGTH_SHORT).show();
    }
    rekamIdx = -1;
    tampilkanDaftar();
  }

  private static byte[] kepalaWav(long dataLen, int sr) {
    long rate = sr * 2L;
    byte[] h = new byte[44];
    byte[] r = "RIFF".getBytes(), w = "WAVEfmt ".getBytes(), d = "data".getBytes();
    System.arraycopy(r, 0, h, 0, 4);
    le(h, 4, dataLen + 36, 4);
    System.arraycopy(w, 0, h, 8, 8);
    le(h, 16, 16, 4); le(h, 20, 1, 2); le(h, 22, 1, 2);
    le(h, 24, sr, 4); le(h, 28, rate, 4); le(h, 32, 2, 2); le(h, 34, 16, 2);
    System.arraycopy(d, 0, h, 36, 4);
    le(h, 40, dataLen, 4);
    return h;
  }

  private static void le(byte[] b, int o, long v, int n) { for (int i = 0; i < n; i++) b[o + i] = (byte) ((v >> (8 * i)) & 0xFF); }

  private void putarRekaman(File f) {
    try {
      if (pemutar != null) { try { pemutar.release(); } catch (Throwable ignored) {} pemutar = null; }
      pemutar = new MediaPlayer();
      pemutar.setDataSource(f.getAbsolutePath());
      pemutar.setOnCompletionListener(m -> { try { m.release(); } catch (Throwable ignored) {} if (pemutar == m) pemutar = null; });
      pemutar.prepare();
      pemutar.start();
    } catch (Throwable e) { Toast.makeText(this, "Tidak bisa memutar", Toast.LENGTH_SHORT).show(); }
  }

  @Override public void onRequestPermissionsResult(int req, String[] perms, int[] res) {
    super.onRequestPermissionsResult(req, perms, res);
    if (req == 77) {
      int i = menungguIzin; menungguIzin = -1;
      if (res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED && i >= 0) mulaiRekam(i);
      else Toast.makeText(this, "Izin mikrofon diperlukan untuk merekam suara", Toast.LENGTH_LONG).show();
    }
  }

  private EditText kotak(String isi, String hint) {
    EditText e = new EditText(this);
    e.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
    e.setText(isi);
    e.setHint(hint);
    e.setHintTextColor(0x66FFFFFF);
    e.setTextColor(TXT);
    e.setTextSize(14);
    e.setBackground(bulat(0xFF0F1640, 8));
    e.setPadding(dp(10), dp(8), dp(10), dp(8));
    return e;
  }

  /** Salin isi kotak sunting kembali ke data. */
  private void kumpulkan() {
    if (proyek != null) {
      for (int i = 0; i < kotakNarasi.size() && i < proyek.adegan.size(); i++) proyek.adegan.get(i).narasi = kotakNarasi.get(i).getText().toString().trim();
      for (int i = 0; i < kotakPrompt.size() && i < proyek.adegan.size(); i++) proyek.adegan.get(i).prompt = kotakPrompt.get(i).getText().toString().trim();
    } else if (adegan != null) {
      for (int i = 0; i < kotakNarasi.size() && i < adegan.size(); i++) adegan.get(i).text = kotakNarasi.get(i).getText().toString().trim();
    }
  }

  private void simpanProyek() {
    if (proyek != null) {
      try { VideoAi.simpanProyek(this, proyek, stAi()); } catch (Throwable ignored) {}
    }
  }

  private void hapusAdegan(int idx) {
    if (sibuk()) return;
    kumpulkan();
    if (proyek != null && idx >= 0 && idx < proyek.adegan.size()) proyek.adegan.remove(idx);
    else if (adegan != null && idx >= 0 && idx < adegan.size()) adegan.remove(idx);
    tampilkanDaftar();
  }

  // ================================================================ buat video

  private void buatVideo() {
    if (sibuk()) { toast("Masih ada proses yang berjalan."); return; }
    kumpulkan();
    if (proyek != null && !ai() || adegan != null && ai()) {
      toast("Template berbeda jenis dengan naskah yang ada. Tekan Buat Naskah lagi untuk template ini.");
      return;
    }
    if (proyek != null) {
      for (int i = proyek.adegan.size() - 1; i >= 0; i--) if (proyek.adegan.get(i).narasi.isEmpty()) proyek.adegan.remove(i);
      if (proyek.adegan.isEmpty()) { toast("Belum ada adegan."); return; }
      for (VideoAi.Adegan a : proyek.adegan) if (a.prompt.isEmpty()) { toast("Ada prompt gambar yang kosong."); return; }
      simpanProyek();
      final VideoAi.Settings st = stAi();
      if (!VideoAi.isSupported(st.w(), st.h(), st.fps)) { toast("HP ini tidak mendukung " + st.label() + ". Turunkan kualitas."); return; }
      final int perlu = VideoAi.perluKredit(this, proyek.adegan, st);
      if (perlu == 0) { jalankanAi(); return; }
      konfirmasiKredit(perlu, this::jalankanAi);
    } else if (adegan != null) {
      for (int i = adegan.size() - 1; i >= 0; i--) if (adegan.get(i).text.isEmpty()) adegan.remove(i);
      if (adegan.isEmpty()) { toast("Belum ada adegan."); return; }
      if ("lidi3d".equals(templ)) jalankanLidi(); else jalankan2D();
    } else {
      toast("Buat naskah dulu.");
    }
  }

  private void konfirmasiKredit(final int perlu, final Runnable lanjut) {
    status.setText("Memeriksa kredit...");
    muatKredit(k -> {
      status.setText("");
      if (k != null && k[1] >= 0 && k[1] < perlu) {
        new AlertDialog.Builder(this).setTitle("Kredit gambar tidak cukup")
            .setMessage("Butuh " + perlu + " kredit gambar, sisa " + k[1] + ". Hapus beberapa adegan, pakai template Kartun 2D atau Orang lidi (tanpa kredit gambar), atau coba lagi setelah reset pukul 00.00 WITA.")
            .setPositiveButton("OK", null).show();
        return;
      }
      String sisa = (k == null || k[1] < 0) ? "" : " (sisa " + k[1] + ")";
      new AlertDialog.Builder(this).setTitle("Pakai kredit gambar?")
          .setMessage("Gambar adegan memakai " + perlu + " kredit gambar" + sisa + ". Gambar yang sudah pernah dibuat dipakai ulang tanpa kredit.")
          .setNegativeButton("Batal", null)
          .setPositiveButton("Lanjut", (d, w) -> lanjut.run()).show();
    });
  }

  private File keluaran(String awalan) { return new File(getCacheDir(), awalan + System.currentTimeMillis() + ".mp4"); }

  private void mulaiRender(String judul, VideoAiService.Tugas t) {
    VideoAi.batal = false;
    boolean mulai = VideoAiService.mulai(getApplicationContext(), judul, VideoStudioActivity.class, t);
    if (!mulai) { toast("Masih ada proses yang berjalan."); return; }
    lastFile = null;
    uriGaleri = null;
    kartuHasil.setVisibility(View.GONE);
    atur(true, "Menyiapkan...");
  }

  private void jalankanAi() {
    final VideoAi.Settings st = stAi();
    final VideoAi.Proyek p = proyek;
    final Context app = getApplicationContext();
    final File out = keluaran("studio_");
    mulaiRender("Membuat video", cb -> {
      try {
        // tahap gambar: hanya untuk adegan yang belum bergambar (kredit sudah dikonfirmasi)
        boolean belum = false;
        if (!"animasi3d".equals(st.gaya)) for (VideoAi.Adegan a : p.adegan) if (a.gambar == null) belum = true;
        if (belum) {
          cb.onProgress(2, "Membuat gambar adegan...");
          VideoAi.gambarSemua(app, p, st, (pct, msg) -> cb.onProgress(Math.min(45, pct * 45 / 100), msg));
        }
        float detik = VideoAi.renderAkhir(app, p, st, out, (pct, msg) -> cb.onProgress(45 + pct * 55 / 100, msg));
        proyekAktif = p;
        fileHasil = out;
        return "Selesai (" + Math.round(detik) + " detik).";
      } catch (Exception e) {
        out.delete();
        proyekAktif = p;   // gambar yang sudah jadi tetap bisa dipakai lagi
        throw e;
      }
    });
  }

  private void jalankan2D() {
    final Video2D.Settings st = st2();
    if (!Video2D.isSupported(st.w(), st.h(), st.fps)) { toast("HP ini tidak mendukung " + st.label() + ". Turunkan kualitas."); return; }
    final List<VideoScriptAi.Scene> sc = new ArrayList<>(adegan);
    final boolean nr = narasi;
    final Context app = getApplicationContext();
    final File out = keluaran("studio_");
    mulaiRender("Membuat video 2D", cb -> {
      try {
        float detik = Video2D.render(app, sc, st, nr, out, (pct, msg) -> cb.onProgress(pct, msg));
        adeganAktif = sc;
        fileHasil = out;
        return "Selesai (" + Math.round(detik) + " detik).";
      } catch (Exception e) {
        out.delete();
        adeganAktif = sc;
        throw e;
      }
    });
  }

  private void jalankanLidi() {
    final Video3D.Settings st = st3();
    if (!Video3D.isSupported(st.w(), st.h(), st.fps)) { toast("HP ini tidak mendukung " + st.label() + ". Turunkan kualitas."); return; }
    final List<VideoScriptAi.Scene> sc = new ArrayList<>(adegan);
    final Context app = getApplicationContext();
    final File out = keluaran("studio_");
    mulaiRender("Membuat video orang lidi", cb -> {
      try {
        float detik = Video3D.render(app, Video3D.dariAdegan(sc), st, out, (pct, msg) -> cb.onProgress(pct, msg));
        adeganAktif = sc;
        fileHasil = out;
        return "Selesai (" + Math.round(detik) + " detik).";
      } catch (Exception e) {
        out.delete();
        adeganAktif = sc;
        throw e;
      }
    });
  }

  private void ulangiGambar(final int idx) {
    if (sibuk() || proyek == null || idx < 0 || idx >= proyek.adegan.size()) return;
    kumpulkan();
    simpanProyek();
    final VideoAi.Adegan a = proyek.adegan.get(idx);
    if (a.prompt.isEmpty()) { toast("Prompt gambar kosong."); return; }
    konfirmasiKredit(1, () -> {
      if (sibuk()) return;
      final VideoAi.Settings st = stAi();
      final VideoAi.Proyek p = proyek;
      final Context app = getApplicationContext();
      VideoAi.batal = false;
      boolean mulai = VideoAiService.mulai(app, "Mengulang gambar", VideoStudioActivity.class, cb -> {
        cb.onProgress(10, "Membuat ulang gambar adegan " + (idx + 1) + "...");
        VideoAi.gambarSatu(app, p, a, st);
        proyekAktif = p;
        return "Gambar adegan " + (idx + 1) + " diganti. Tekan Buat Video untuk merender ulang.";
      });
      if (!mulai) { toast("Masih ada proses yang berjalan."); return; }
      atur(true, "Membuat ulang gambar adegan " + (idx + 1) + "...");
      bar.setIndeterminate(true);
    });
  }

  // ================================================================ proyek tersimpan

  private void segarLanjut() {
    boolean ada = false;
    try { ada = !VideoAi.daftarProyek(this).isEmpty(); } catch (Throwable ignored) {}
    btnLanjut.setVisibility(ada ? View.VISIBLE : View.GONE);
  }

  private void lanjutkan() {
    if (sibuk()) { toast("Masih ada proses yang berjalan."); return; }
    try {
      List<VideoAi.Ringkas> l = VideoAi.daftarProyek(this);
      if (l.isEmpty()) { toast("Belum ada proyek tersimpan."); return; }
      VideoAi.Settings st = new VideoAi.Settings();
      proyek = VideoAi.muatProyek(this, l.get(0).id, st);
      adegan = null;
      proyekAktif = proyek;
      adeganAktif = null;
      templ = st.gaya;
      rasio = st.aspect;
      if (st.seed > 0) seedProyek = st.seed;
      input.setText(proyek.input);
      segarTemplate();
      tampilkanDaftar();
      atur(false, "Proyek dimuat. Template, rasio, dan pengaturan mengikuti proyek; ubah bila perlu lalu tekan Buat Video.");
    } catch (Throwable e) {
      toast("Gagal memuat proyek: " + pesan(e));
    }
  }

  // ================================================================ kredit

  private interface KreditCb { void siap(int[] k); }

  private void muatKredit() { muatKredit(null); }

  private void muatKredit(final KreditCb cb) {
    new Thread(() -> {
      final int[] k = VideoAi.kredit();
      ui(() -> {
        tvKredit.setText(k == null ? "Kredit: tidak terbaca (tetap bisa mencoba)"
            : "Kredit hari ini: chat " + k[0] + ", gambar " + k[1] + " (reset 00.00 WITA)");
        if (cb != null) cb.siap(k);
      });
    }).start();
  }

  // ================================================================ putar, simpan, bagikan

  private void putar(File f) {
    MediaController mc = new MediaController(this);
    mc.setAnchorView(player);
    player.setMediaController(mc);
    player.setVideoURI(Uri.fromFile(f));
    player.setOnPreparedListener(mp -> { mp.setLooping(true); player.start(); });
  }

  private Uri simpanKeGaleri() throws Exception {
    if (uriGaleri != null) return uriGaleri;
    String nama = "Studio_" + System.currentTimeMillis() + ".mp4";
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
    File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES), "AI Screen Assistant");
    if (!dir.exists() && !dir.mkdirs()) throw new IllegalStateException("Tidak bisa membuat folder.");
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

  // ================================================================ pembantu UI

  private void atur(boolean kerja, String pesan) {
    bar.setVisibility(kerja ? View.VISIBLE : View.GONE);
    if (kerja) bar.setProgress(0);
    status.setText(pesan);
    View[] k = {btnNaskah, btnBuat, btnLanjut};
    for (View v : k) { v.setEnabled(!kerja); v.setAlpha(kerja ? 0.45f : 1f); }
    btnBatal.setVisibility(kerja ? View.VISIBLE : View.GONE);
  }

  private LinearLayout kartu(LinearLayout root, String judul) {
    LinearLayout k = new LinearLayout(this);
    k.setOrientation(LinearLayout.VERTICAL);
    k.setBackground(bulat(PANEL, 14));
    k.setPadding(dp(14), dp(14), dp(14), dp(14));
    k.addView(text(judul, 16, true, TXT));
    root.addView(k, lp(-1, -2, 12, 0));
    return k;
  }

  private Button tombol(String teks, boolean utama) {
    Button b = new Button(this);
    b.setText(teks);
    b.setAllCaps(false);
    b.setTextColor(TXT);
    b.setTypeface(Typeface.DEFAULT_BOLD);
    b.setBackground(bulat(utama ? AKSEN : PANEL2, 12));
    return b;
  }

  private GradientDrawable bulat(int warna, int rDp) {
    GradientDrawable g = new GradientDrawable();
    g.setColor(warna);
    g.setCornerRadius(dp(rDp));
    return g;
  }

  private TextView text(String s, int sp, boolean bold, int color) {
    TextView t = new TextView(this);
    t.setText(s);
    t.setTextSize(sp);
    t.setTextColor(color);
    if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
    return t;
  }

  private LinearLayout.LayoutParams lp(int w, int h, int top, int bottom) {
    LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(w, h);
    p.topMargin = dp(top);
    p.bottomMargin = dp(bottom);
    return p;
  }

  private void ui(Runnable r) { if (!isFinishing()) runOnUiThread(r); }
  private void toast(String s) { Toast.makeText(this, s, Toast.LENGTH_LONG).show(); }
  private static String pesan(Throwable e) {
    String m = e.getMessage();
    return e.getClass().getSimpleName() + (m == null ? "" : ": " + m);
  }
  private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }
}
