package com.nazril.nikoadmin;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.Editable;
import android.text.InputType;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Admin Niko: setujui atau tolak pengguna dari HP.
 * Memakai API yang sama dengan halaman /admin di server (X-Admin-Key).
 * Kunci admin hanya disimpan di HP ini (tidak ada di dalam APK).
 */
public class AdminActivity extends Activity {

  private static final String SERVER = PeriksaJob.SERVER;
  private static final long MUAT_ULANG_MS = 30000;
  private static final int BATAS_SERVER = 40; // server hanya mengirim 40 pengguna terbaru

  private static final String[][] MENU = {
      {"dashboard", "🏠", "Dashboard"},
      {"akun", "👤", "Manajemen Akun"},
      {"log", "📋", "Log Aktivitas"},
      {"ai", "🧠", "Pengaturan AI"},
      {"app", "⚙️", "Pengaturan Aplikasi"},
      {"notif", "🔔", "Notifikasi"},
      {"aman", "🛡️", "Keamanan"},
      {"tentang", "ℹ️", "Tentang Aplikasi"},
  };

  private final ExecutorService pool = Executors.newSingleThreadExecutor();
  private final Handler ui = new Handler(Looper.getMainLooper());
  private SharedPreferences pref;

  private FrameLayout akar;
  private View layarMasuk, layarUtama, scrim;
  private LinearLayout panelMenu, isi, daftarAkun;
  private ScrollView gulung;
  private TextView pilServer, lencanaLonceng, lencanaMenu, galat;
  private EditText kolomKunci, kolomCari;
  private final List<View> barisMenu = new ArrayList<>();

  private String kunci = "";
  private String halaman = "dashboard";
  private String filter = "semua";
  private String cari = "";
  private boolean masuk = false, memuat = false, online = false, menuTerbuka = false;
  private final List<JSONObject> semua = new ArrayList<>();

  private final Runnable otomatis = new Runnable() {
    @Override public void run() {
      if (masuk && pref.getBoolean("auto", true)) muat(false);
      ui.postDelayed(this, MUAT_ULANG_MS);
    }
  };

  // ------------------------------------------------------------ siklus hidup

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    pref = getSharedPreferences("admin", Context.MODE_PRIVATE);
    getWindow().setStatusBarColor(Tema.BG1);
    getWindow().setNavigationBarColor(Tema.BG1);

    akar = new FrameLayout(this);
    akar.setBackground(Tema.latar());
    layarMasuk = buatMasuk();
    layarUtama = buatUtama();
    akar.addView(layarMasuk);
    akar.addView(layarUtama);
    buatMenuGeser();
    setContentView(akar);

    if (android.os.Build.VERSION.SDK_INT >= 33
        && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED) {
      requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 1);
    }

    kunci = pref.getString("kunci", "");
    tampilkanLayar(!kunci.isEmpty());
    if (!kunci.isEmpty()) muat(true);
  }

  @Override protected void onResume() {
    super.onResume();
    ui.removeCallbacks(otomatis);
    if (masuk) muat(false);
    ui.postDelayed(otomatis, MUAT_ULANG_MS);
  }

  @Override protected void onPause() {
    super.onPause();
    ui.removeCallbacks(otomatis);
  }

  @Override protected void onDestroy() {
    super.onDestroy();
    pool.shutdownNow();
  }

  @Override public void onBackPressed() {
    if (menuTerbuka) { geserMenu(false); return; }
    if (masuk && !halaman.equals("dashboard")) { tampilkanHalaman("dashboard"); return; }
    super.onBackPressed();
  }

  private int dp(int v) { return Tema.dp(this, v); }

  private void tampilkanLayar(boolean utama) {
    layarMasuk.setVisibility(utama ? View.GONE : View.VISIBLE);
    layarUtama.setVisibility(utama ? View.VISIBLE : View.GONE);
    if (utama) tampilkanHalaman(halaman);
  }

  // ------------------------------------------------------------ bagian umum

  private LinearLayout.LayoutParams lp(int w, int h, int atas) {
    LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(w, h);
    p.topMargin = dp(atas);
    return p;
  }

  private LinearLayout.LayoutParams lpBobot(float bobot, int atas, int kanan) {
    LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, bobot);
    p.topMargin = dp(atas);
    p.rightMargin = dp(kanan);
    return p;
  }

  private LinearLayout kartuKosong() {
    LinearLayout k = new LinearLayout(this);
    k.setOrientation(LinearLayout.VERTICAL);
    k.setBackground(Tema.kotak(this, Tema.KARTU, 14, Tema.GARIS));
    k.setPadding(dp(14), dp(12), dp(14), dp(12));
    return k;
  }

  private void tambah(LinearLayout induk, View v, int atas) {
    induk.addView(v, lp(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, atas));
  }

  /** Banner: gambar karakter di kiri, teks di kanan. */
  private View banner(String kecil, String besar, String keterangan, int tinggiDp) {
    FrameLayout f = new FrameLayout(this);
    f.setBackground(Tema.kotak(this, Tema.BG1, 16, Tema.GARIS));
    final ImageView gambar = new ImageView(this);
    gambar.setScaleType(ImageView.ScaleType.MATRIX);
    gambar.setImageResource(R.drawable.banner_karakter);
    gambar.addOnLayoutChangeListener((v, l, t, r, bt, ol, ot, or, ob) -> {
      if (gambar.getDrawable() == null || bt - t == 0) return;
      float skala = (bt - t) / (float) gambar.getDrawable().getIntrinsicHeight();
      Matrix m = new Matrix();
      m.setScale(skala, skala);
      gambar.setImageMatrix(m);
    });
    f.addView(gambar, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

    View selimut = new View(this);
    selimut.setBackground(new GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT,
        new int[]{Color.TRANSPARENT, Color.parseColor("#B0040A1C"), Color.parseColor("#F2040A1C")}));
    f.addView(selimut, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

    LinearLayout t = new LinearLayout(this);
    t.setOrientation(LinearLayout.VERTICAL);
    t.setGravity(Gravity.CENTER_VERTICAL | Gravity.END);
    t.setPadding(dp(8), dp(8), dp(14), dp(8));
    TextView a = Tema.teks(this, kecil, 12, Tema.TEKS, false);
    a.setGravity(Gravity.END);
    TextView b = Tema.teks(this, besar, 28, Tema.TEKS, true);
    b.setGravity(Gravity.END);
    b.setShadowLayer(12, 0, 0, Tema.AKSEN);
    TextView c = Tema.teks(this, keterangan, 12, Tema.REDUP, false);
    c.setGravity(Gravity.END);
    t.addView(a);
    t.addView(b);
    t.addView(c);
    FrameLayout.LayoutParams lt = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.MATCH_PARENT, Gravity.END);
    f.addView(t, lt);
    f.setLayoutParams(new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(tinggiDp)));
    return f;
  }

  // ------------------------------------------------------------ layar masuk

  private View buatMasuk() {
    ScrollView sv = new ScrollView(this);
    LinearLayout l = new LinearLayout(this);
    l.setOrientation(LinearLayout.VERTICAL);
    l.setPadding(dp(18), dp(48), dp(18), dp(24));
    l.addView(banner("Selamat datang di", "NIKO ADMIN", "Panel admin • kelola dengan mudah", 170));

    LinearLayout k = kartuKosong();
    k.addView(Tema.teks(this, "Masuk dengan kunci admin", 15, Tema.TEKS, true));
    kolomKunci = Tema.kolom(this, "Kunci admin");
    kolomKunci.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
    tambah(k, kolomKunci, 10);
    Button masukBtn = Tema.tombol(this, "Masuk", Tema.AKSEN);
    tambah(k, masukBtn, 10);
    galat = Tema.teks(this, "", 13, Tema.MERAH_T, false);
    tambah(k, galat, 8);
    tambah(l, k, 14);
    k.addView(Tema.teks(this, "Kunci disimpan di HP ini saja, bukan di dalam aplikasi.", 11, Tema.REDUP, false));

    masukBtn.setOnClickListener(v -> {
      String x = kolomKunci.getText().toString().trim();
      if (x.isEmpty()) { galat.setText("Isi kunci admin dulu."); return; }
      kunci = x;
      muat(true);
    });
    sv.addView(l);
    return sv;
  }

  // ------------------------------------------------------------ rangka utama

  private View buatUtama() {
    LinearLayout col = new LinearLayout(this);
    col.setOrientation(LinearLayout.VERTICAL);

    LinearLayout bar = new LinearLayout(this);
    bar.setOrientation(LinearLayout.HORIZONTAL);
    bar.setGravity(Gravity.CENTER_VERTICAL);
    bar.setPadding(dp(14), dp(40), dp(14), dp(8));

    TextView burger = Tema.teks(this, "☰", 22, Tema.TEKS, true);
    burger.setPadding(dp(4), dp(4), dp(14), dp(4));
    burger.setOnClickListener(v -> geserMenu(true));
    bar.addView(burger);

    pilServer = Tema.chip(this, "●  Menghubungkan...", Tema.KUNING, Color.parseColor("#33F5B942"));
    pilServer.setTextSize(12);
    bar.addView(pilServer);

    View spasi = new View(this);
    bar.addView(spasi, new LinearLayout.LayoutParams(0, 1, 1f));

    FrameLayout lonceng = new FrameLayout(this);
    TextView ikon = Tema.teks(this, "🔔", 22, Tema.TEKS, false);
    ikon.setPadding(dp(8), dp(4), dp(8), dp(4));
    lonceng.addView(ikon);
    lencanaLonceng = Tema.teks(this, "0", 10, Color.WHITE, true);
    lencanaLonceng.setGravity(Gravity.CENTER);
    lencanaLonceng.setBackground(Tema.lingkaran(Tema.MERAH));
    lencanaLonceng.setVisibility(View.GONE);
    lonceng.addView(lencanaLonceng, new FrameLayout.LayoutParams(dp(18), dp(18), Gravity.END | Gravity.TOP));
    lonceng.setOnClickListener(v -> { filter = "menunggu"; tampilkanHalaman("akun"); });
    bar.addView(lonceng);

    TextView avatar = Tema.teks(this, "A", 14, Tema.TEKS, true);
    avatar.setGravity(Gravity.CENTER);
    avatar.setBackground(Tema.kotak(this, Tema.KARTU, 20, Tema.KUNING));
    LinearLayout.LayoutParams la = new LinearLayout.LayoutParams(dp(34), dp(34));
    la.leftMargin = dp(8);
    bar.addView(avatar, la);

    col.addView(bar);

    gulung = new ScrollView(this);
    gulung.setFillViewport(false);
    isi = new LinearLayout(this);
    isi.setOrientation(LinearLayout.VERTICAL);
    isi.setPadding(dp(14), dp(4), dp(14), dp(24));
    gulung.addView(isi);
    col.addView(gulung, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
    return col;
  }

  private void buatMenuGeser() {
    scrim = new View(this);
    scrim.setBackgroundColor(Color.parseColor("#99000000"));
    scrim.setVisibility(View.GONE);
    scrim.setOnClickListener(v -> geserMenu(false));
    akar.addView(scrim, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

    panelMenu = new LinearLayout(this);
    panelMenu.setOrientation(LinearLayout.VERTICAL);
    panelMenu.setBackground(Tema.kotak(this, Tema.BG1, 0, Tema.GARIS));
    panelMenu.setPadding(dp(14), dp(44), dp(14), dp(14));

    TextView judul = Tema.teks(this, "NIKO", 26, Tema.TEKS, true);
    judul.setShadowLayer(12, 0, 0, Tema.AKSEN);
    panelMenu.addView(judul);
    panelMenu.addView(Tema.teks(this, "ADMIN PANEL", 11, Tema.REDUP, true));

    for (final String[] m : MENU) {
      LinearLayout baris = new LinearLayout(this);
      baris.setOrientation(LinearLayout.HORIZONTAL);
      baris.setGravity(Gravity.CENTER_VERTICAL);
      baris.setPadding(dp(12), dp(11), dp(12), dp(11));
      baris.setTag(m[0]);
      TextView ik = Tema.teks(this, m[1], 17, Tema.TEKS, false);
      ik.setMinWidth(dp(30));
      baris.addView(ik);
      TextView nama = Tema.teks(this, m[2], 15, Tema.TEKS, false);
      baris.addView(nama, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
      if (m[0].equals("akun")) {
        lencanaMenu = Tema.teks(this, "0", 11, Color.WHITE, true);
        lencanaMenu.setGravity(Gravity.CENTER);
        lencanaMenu.setBackground(Tema.lingkaran(Tema.MERAH));
        lencanaMenu.setVisibility(View.GONE);
        baris.addView(lencanaMenu, new LinearLayout.LayoutParams(dp(20), dp(20)));
      }
      baris.setOnClickListener(v -> { if (m[0].equals("akun")) filter = "semua"; tampilkanHalaman(m[0]); geserMenu(false); });
      barisMenu.add(baris);
      panelMenu.addView(baris, lp(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, 4));
    }

    View spasi = new View(this);
    panelMenu.addView(spasi, new LinearLayout.LayoutParams(1, 0, 1f));
    ImageView maskot = new ImageView(this);
    maskot.setImageResource(R.drawable.maskot);
    maskot.setAdjustViewBounds(true);
    maskot.setBackground(Tema.kotak(this, Tema.KARTU, 14, Tema.GARIS));
    maskot.setPadding(dp(4), dp(4), dp(4), dp(4));
    panelMenu.addView(maskot, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

    FrameLayout.LayoutParams lpm = new FrameLayout.LayoutParams(dp(280), ViewGroup.LayoutParams.MATCH_PARENT);
    akar.addView(panelMenu, lpm);
    panelMenu.setTranslationX(-dp(290));
  }

  private void geserMenu(boolean buka) {
    menuTerbuka = buka;
    if (buka) scrim.setVisibility(View.VISIBLE);
    panelMenu.animate().translationX(buka ? 0 : -dp(290)).setDuration(200).withEndAction(() -> {
      if (!menuTerbuka) scrim.setVisibility(View.GONE);
    }).start();
  }

  private void tandaiMenuAktif() {
    for (View b : barisMenu) {
      boolean aktif = b.getTag().equals(halaman);
      b.setBackground(aktif ? Tema.kotak(this, Tema.AKSEN, 12, 0) : null);
    }
  }

  // ------------------------------------------------------------ halaman

  private void tampilkanHalaman(String id) {
    halaman = id;
    daftarAkun = null;
    isi.removeAllViews();
    tandaiMenuAktif();
    switch (id) {
      case "akun": halamanAkun(); break;
      case "log": halamanLog(); break;
      case "ai": halamanAi(); break;
      case "app": halamanApp(); break;
      case "notif": halamanNotif(); break;
      case "aman": halamanAman(); break;
      case "tentang": halamanTentang(); break;
      default: halaman = "dashboard"; tandaiMenuAktif(); halamanDashboard();
    }
    gulung.scrollTo(0, 0);
  }

  /** Dipanggil setelah data baru datang. Halaman dengan kolom isian hanya menyegarkan daftarnya. */
  private void segarkan() {
    if (!masuk) return;
    perbaruiLencana();
    if (halaman.equals("akun") && daftarAkun != null) { isiDaftarAkun(); return; }
    if (halaman.equals("dashboard") || halaman.equals("log") || halaman.equals("notif")) {
      int y = gulung.getScrollY();
      tampilkanHalaman(halaman);
      gulung.scrollTo(0, y);
    }
  }

  private int hitung(String status) {
    int n = 0;
    for (JSONObject u : semua) if (status.equals(u.optString("status"))) n++;
    return n;
  }

  private void perbaruiLencana() {
    int m = hitung("menunggu");
    lencanaLonceng.setVisibility(m > 0 ? View.VISIBLE : View.GONE);
    lencanaLonceng.setText(m > 99 ? "99+" : String.valueOf(m));
    lencanaMenu.setVisibility(m > 0 ? View.VISIBLE : View.GONE);
    lencanaMenu.setText(m > 99 ? "99+" : String.valueOf(m));
    if (online) {
      pilServer.setText("●  Server Online");
      pilServer.setTextColor(Tema.HIJAU_T);
      pilServer.setBackground(Tema.kotak(this, Color.parseColor("#3316A34A"), 20, 0));
    } else {
      pilServer.setText("●  Tidak tersambung");
      pilServer.setTextColor(Tema.MERAH_T);
      pilServer.setBackground(Tema.kotak(this, Color.parseColor("#33DC2626"), 20, 0));
    }
  }

  private View judulBagian(String t, String chip, int warnaChip) {
    LinearLayout r = new LinearLayout(this);
    r.setOrientation(LinearLayout.HORIZONTAL);
    r.setGravity(Gravity.CENTER_VERTICAL);
    TextView a = Tema.teks(this, t, 16, Tema.TEKS, true);
    r.addView(a);
    if (chip != null) {
      TextView c = Tema.chip(this, chip, warnaChip, Color.parseColor("#26FFFFFF"));
      LinearLayout.LayoutParams l = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
      l.leftMargin = dp(8);
      r.addView(c, l);
    }
    return r;
  }

  private View kartuStat(String ikon, String label, String nilai, int warna) {
    LinearLayout k = kartuKosong();
    k.setOrientation(LinearLayout.HORIZONTAL);
    k.setGravity(Gravity.CENTER_VERTICAL);
    TextView i = Tema.teks(this, ikon, 18, Tema.TEKS, false);
    i.setGravity(Gravity.CENTER);
    i.setBackground(Tema.lingkaran(Color.argb(60, Color.red(warna), Color.green(warna), Color.blue(warna))));
    k.addView(i, new LinearLayout.LayoutParams(dp(40), dp(40)));
    LinearLayout t = new LinearLayout(this);
    t.setOrientation(LinearLayout.VERTICAL);
    t.setPadding(dp(10), 0, 0, 0);
    t.addView(Tema.teks(this, label, 11, Tema.REDUP, false));
    t.addView(Tema.teks(this, nilai, 22, Tema.TEKS, true));
    k.addView(t);
    return k;
  }

  private void halamanDashboard() {
    isi.addView(banner("Selamat datang di", "NIKO ADMIN", "Panel admin • kelola dengan mudah", 140));

    String total = semua.size() >= BATAS_SERVER ? BATAS_SERVER + "+" : String.valueOf(semua.size());
    LinearLayout b1 = new LinearLayout(this);
    b1.addView(kartuStat("👥", "Total Pengguna", total, Tema.AKSEN), lpBobot(1, 0, 8));
    b1.addView(kartuStat("⏳", "Akun Pending", String.valueOf(hitung("menunggu")), Tema.UNGU), lpBobot(1, 0, 0));
    tambah(isi, b1, 12);
    LinearLayout b2 = new LinearLayout(this);
    b2.addView(kartuStat("✅", "Akun Disetujui", String.valueOf(hitung("disetujui")), Tema.HIJAU), lpBobot(1, 0, 8));
    b2.addView(kartuStat("🛡️", "Akun Ditolak", String.valueOf(hitung("diblokir")), Tema.KUNING), lpBobot(1, 0, 0));
    tambah(isi, b2, 8);
    TextView cat = Tema.teks(this, "Server hanya mengirim " + BATAS_SERVER + " pengguna terbaru, jadi angka di atas dihitung dari data itu.", 10, Tema.REDUP, false);
    tambah(isi, cat, 6);

    // menunggu persetujuan
    int menunggu = hitung("menunggu");
    LinearLayout kb = kartuKosong();
    kb.addView(judulBagian("Akun Baru Menunggu Persetujuan", menunggu + " Pending", Tema.KUNING));
    int tampil = 0;
    for (JSONObject u : semua) {
      if (!"menunggu".equals(u.optString("status"))) continue;
      if (tampil++ >= 5) break;
      tambah(kb, kartuPengguna(u), 10);
    }
    if (tampil == 0) tambah(kb, Tema.teks(this, "Tidak ada akun yang menunggu. 🎉", 13, Tema.REDUP, false), 10);
    if (menunggu > 0) {
      Button semuaBtn = Tema.tombol(this, "Lihat Semua →", Tema.AKSEN);
      semuaBtn.setOnClickListener(v -> { filter = "menunggu"; tampilkanHalaman("akun"); });
      tambah(kb, semuaBtn, 10);
    }
    tambah(isi, kb, 14);

    // aktivitas terbaru
    LinearLayout ka = kartuKosong();
    ka.addView(judulBagian("Aktivitas Terbaru", null, 0));
    List<Riwayat.Item> r = Riwayat.semua(this);
    if (r.isEmpty()) tambah(ka, Tema.teks(this, "Belum ada aktivitas yang tercatat di HP ini.", 13, Tema.REDUP, false), 8);
    for (int i = 0; i < r.size() && i < 4; i++) tambah(ka, barisAktivitas(r.get(i)), 8);
    if (!r.isEmpty()) {
      Button lb = Tema.tombol(this, "Lihat Semua →", Tema.AKSEN);
      lb.setOnClickListener(v -> tampilkanHalaman("log"));
      tambah(ka, lb, 10);
    }
    tambah(isi, ka, 14);

    // aksi cepat
    LinearLayout kc = kartuKosong();
    kc.addView(judulBagian("Aksi Cepat", null, 0));
    LinearLayout c1 = new LinearLayout(this);
    c1.addView(aksiCepat("🧠  Atur AI", "ai"), lpBobot(1, 0, 8));
    c1.addView(aksiCepat("👤  Kelola Pengguna", "akun"), lpBobot(1, 0, 0));
    tambah(kc, c1, 10);
    LinearLayout c2 = new LinearLayout(this);
    c2.addView(aksiCepat("📋  Lihat Log", "log"), lpBobot(1, 0, 8));
    c2.addView(aksiCepat("⚙️  Pengaturan", "app"), lpBobot(1, 0, 0));
    tambah(kc, c2, 8);
    tambah(isi, kc, 14);
  }

  private Button aksiCepat(String t, final String tujuan) {
    Button b = Tema.tombol(this, t, Color.parseColor("#14307A"));
    b.setBackground(Tema.kotak(this, Color.parseColor("#102760"), 8, Tema.GARIS));
    b.setTextSize(12);
    b.setOnClickListener(v -> { if (tujuan.equals("akun")) filter = "semua"; tampilkanHalaman(tujuan); });
    return b;
  }

  private View barisAktivitas(Riwayat.Item it) {
    LinearLayout r = new LinearLayout(this);
    r.setOrientation(LinearLayout.HORIZONTAL);
    r.setGravity(Gravity.CENTER_VERTICAL);
    String ikon, judul;
    int warna;
    if (Riwayat.SETUJU.equals(it.jenis)) { ikon = "✓"; judul = "Akun disetujui"; warna = Tema.HIJAU; }
    else if (Riwayat.BLOKIR.equals(it.jenis)) { ikon = "✕"; judul = "Akun ditolak"; warna = Tema.MERAH; }
    else { ikon = "👤"; judul = "Pengguna baru mendaftar"; warna = Tema.AKSEN; }
    TextView i = Tema.teks(this, ikon, 13, Color.WHITE, true);
    i.setGravity(Gravity.CENTER);
    i.setBackground(Tema.lingkaran(warna));
    r.addView(i, new LinearLayout.LayoutParams(dp(30), dp(30)));
    LinearLayout t = new LinearLayout(this);
    t.setOrientation(LinearLayout.VERTICAL);
    t.setPadding(dp(10), 0, 0, 0);
    t.addView(Tema.teks(this, judul, 13, Tema.TEKS, true));
    t.addView(Tema.teks(this, it.email, 12, Tema.REDUP, false));
    r.addView(t, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
    r.addView(Tema.teks(this, Riwayat.lalu(it.waktu), 11, Tema.REDUP, false));
    return r;
  }

  private View kartuPengguna(final JSONObject u) {
    final String uid = u.optString("uid");
    final String email = u.optString("email", "-");
    final String st = u.optString("status");

    LinearLayout k = new LinearLayout(this);
    k.setOrientation(LinearLayout.VERTICAL);
    k.setBackground(Tema.kotak(this, Color.parseColor("#0A1432"), 12, Color.parseColor("#1A3270")));
    k.setPadding(dp(12), dp(10), dp(12), dp(10));

    LinearLayout atas = new LinearLayout(this);
    atas.setOrientation(LinearLayout.HORIZONTAL);
    atas.setGravity(Gravity.CENTER_VERTICAL);
    int[] palet = {Tema.AKSEN, Tema.UNGU, Tema.HIJAU, Tema.KUNING, Tema.MERAH};
    TextView av = Tema.teks(this, email.isEmpty() ? "?" : email.substring(0, 1).toUpperCase(), 16, Color.WHITE, true);
    av.setGravity(Gravity.CENTER);
    av.setBackground(Tema.lingkaran(palet[Math.abs(email.hashCode()) % palet.length]));
    atas.addView(av, new LinearLayout.LayoutParams(dp(42), dp(42)));
    LinearLayout t = new LinearLayout(this);
    t.setOrientation(LinearLayout.VERTICAL);
    t.setPadding(dp(10), 0, 0, 0);
    t.addView(Tema.teks(this, email, 14, Tema.TEKS, true));
    t.addView(Tema.teks(this, "Terakhir aktif: " + u.optString("terakhir", "-"), 11, Tema.REDUP, false));
    t.addView(Tema.teks(this, "Chat " + u.optInt("chat") + " · Gambar " + u.optInt("gambar") + " · Sapaan " + u.optInt("sapaan")
        + " · Layar " + u.optInt("layar") + "  (hari ini)", 10, Tema.REDUP, false));
    atas.addView(t, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
    int warna = st.equals("disetujui") ? Tema.HIJAU_T : st.equals("diblokir") ? Tema.MERAH_T : Tema.KUNING;
    atas.addView(Tema.chip(this, st.equals("diblokir") ? "DITOLAK" : st.toUpperCase(), warna, Color.parseColor("#26FFFFFF")));
    k.addView(atas);

    LinearLayout aksi = new LinearLayout(this);
    aksi.setOrientation(LinearLayout.HORIZONTAL);
    if (!st.equals("disetujui")) {
      Button a = Tema.tombol(this, "✓  Setujui", Tema.HIJAU);
      a.setOnClickListener(v -> ubah(uid, "disetujui"));
      aksi.addView(a, lpBobot(1, 0, 8));
    }
    if (!st.equals("diblokir")) {
      Button d = Tema.tombol(this, st.equals("menunggu") ? "✕  Tolak" : "✕  Blokir", Tema.MERAH);
      d.setOnClickListener(v -> new AlertDialog.Builder(AdminActivity.this)
          .setMessage((st.equals("menunggu") ? "Tolak " : "Blokir ") + email + "?")
          .setPositiveButton(st.equals("menunggu") ? "Tolak" : "Blokir", (x, y) -> ubah(uid, "diblokir"))
          .setNegativeButton("Batal", null).show());
      aksi.addView(d, lpBobot(1, 0, 0));
    }
    tambah(k, aksi, 10);
    return k;
  }

  private void halamanAkun() {
    isi.addView(Tema.teks(this, "Manajemen Akun", 20, Tema.TEKS, true));
    kolomCari = Tema.kolom(this, "Cari email");
    kolomCari.setText(cari);
    kolomCari.addTextChangedListener(new TextWatcher() {
      public void beforeTextChanged(CharSequence s, int a, int b, int c) {}
      public void onTextChanged(CharSequence s, int a, int b, int c) {}
      public void afterTextChanged(Editable e) { cari = e.toString().trim().toLowerCase(); isiDaftarAkun(); }
    });
    tambah(isi, kolomCari, 10);

    LinearLayout chips = new LinearLayout(this);
    String[][] f = {{"semua", "Semua"}, {"menunggu", "Menunggu"}, {"disetujui", "Disetujui"}, {"diblokir", "Ditolak"}};
    for (final String[] x : f) {
      boolean aktif = filter.equals(x[0]);
      TextView c = Tema.chip(this, x[1], aktif ? Color.WHITE : Tema.REDUP, aktif ? Tema.AKSEN : Tema.KARTU);
      c.setTextSize(12);
      c.setOnClickListener(v -> { filter = x[0]; tampilkanHalaman("akun"); });
      LinearLayout.LayoutParams l = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
      l.rightMargin = dp(6);
      chips.addView(c, l);
    }
    tambah(isi, chips, 10);

    daftarAkun = new LinearLayout(this);
    daftarAkun.setOrientation(LinearLayout.VERTICAL);
    tambah(isi, daftarAkun, 10);
    isiDaftarAkun();
  }

  private void isiDaftarAkun() {
    if (daftarAkun == null) return;
    daftarAkun.removeAllViews();
    int n = 0;
    for (JSONObject u : semua) {
      if (!filter.equals("semua") && !filter.equals(u.optString("status"))) continue;
      if (!cari.isEmpty() && !u.optString("email").toLowerCase().contains(cari)) continue;
      tambah(daftarAkun, kartuPengguna(u), 8);
      n++;
    }
    if (n == 0) tambah(daftarAkun, Tema.teks(this, semua.isEmpty() ? "Belum ada data pengguna." : "Tidak ada yang cocok.", 13, Tema.REDUP, false), 8);
  }

  private void halamanLog() {
    isi.addView(Tema.teks(this, "Log Aktivitas", 20, Tema.TEKS, true));
    tambah(isi, Tema.teks(this, "Catatan ini hanya ada di HP ini: persetujuan, penolakan, dan pengguna baru yang terdeteksi aplikasi. Server belum menyimpan log.", 11, Tema.REDUP, false), 4);
    LinearLayout k = kartuKosong();
    List<Riwayat.Item> r = Riwayat.semua(this);
    if (r.isEmpty()) k.addView(Tema.teks(this, "Belum ada aktivitas.", 13, Tema.REDUP, false));
    for (Riwayat.Item it : r) tambah(k, barisAktivitas(it), 10);
    tambah(isi, k, 10);
    if (!r.isEmpty()) {
      Button h = Tema.tombol(this, "Hapus log di HP ini", Color.parseColor("#4A5560"));
      h.setOnClickListener(v -> new AlertDialog.Builder(this).setMessage("Hapus semua log di HP ini?")
          .setPositiveButton("Hapus", (x, y) -> { Riwayat.hapus(this); tampilkanHalaman("log"); })
          .setNegativeButton("Batal", null).show());
      tambah(isi, h, 12);
    }
  }

  private void halamanAi() {
    isi.addView(Tema.teks(this, "Pengaturan AI", 20, Tema.TEKS, true));
    LinearLayout k = kartuKosong();
    k.addView(Tema.teks(this, "Belum tersedia", 15, Tema.KUNING, true));
    tambah(k, Tema.teks(this, "Model AI dan batas pemakaian harian saat ini diatur di server (kode dan konfigurasi Cloudflare), "
        + "belum ada API admin untuk mengubahnya dari aplikasi ini. Halaman ini disiapkan untuk nanti kalau API-nya ditambahkan.", 13, Tema.REDUP, false), 6);
    tambah(isi, k, 12);
  }

  private void halamanApp() {
    isi.addView(Tema.teks(this, "Pengaturan Aplikasi", 20, Tema.TEKS, true));
    LinearLayout k = kartuKosong();

    Switch n = new Switch(this);
    n.setText("Notifikasi pengguna baru");
    n.setTextColor(Tema.TEKS);
    n.setChecked(pref.getBoolean("notif", true));
    n.setOnCheckedChangeListener((b, on) -> {
      pref.edit().putBoolean("notif", on).apply();
      if (on) PeriksaJob.jadwalkan(this); else PeriksaJob.batalkan(this);
    });
    k.addView(n);
    k.addView(Tema.teks(this, "Diperiksa sekitar tiap 15 menit, termasuk saat aplikasi ditutup.", 11, Tema.REDUP, false));

    Switch a = new Switch(this);
    a.setText("Muat ulang otomatis (30 detik)");
    a.setTextColor(Tema.TEKS);
    a.setChecked(pref.getBoolean("auto", true));
    a.setOnCheckedChangeListener((b, on) -> pref.edit().putBoolean("auto", on).apply());
    tambah(k, a, 16);
    k.addView(Tema.teks(this, "Hanya berlaku saat aplikasi terbuka.", 11, Tema.REDUP, false));
    tambah(isi, k, 12);

    LinearLayout t = kartuKosong();
    t.addView(Tema.teks(this, "Kalau notifikasi tidak datang", 14, Tema.TEKS, true));
    tambah(t, Tema.teks(this, "Beberapa HP (Xiaomi, Oppo, Vivo, dll.) menghentikan aplikasi di latar belakang. Buka pengaturan baterai aplikasi Admin Niko dan pilih \"Tanpa batasan\".", 12, Tema.REDUP, false), 4);
    tambah(isi, t, 12);
  }

  private void halamanNotif() {
    isi.addView(Tema.teks(this, "Notifikasi", 20, Tema.TEKS, true));
    LinearLayout k = kartuKosong();
    int n = 0;
    for (Riwayat.Item it : Riwayat.semua(this)) {
      if (!Riwayat.BARU.equals(it.jenis)) continue;
      tambah(k, barisAktivitas(it), n == 0 ? 0 : 10);
      if (++n >= 30) break;
    }
    if (n == 0) k.addView(Tema.teks(this, "Belum ada pengguna baru yang terdeteksi sejak aplikasi dipasang.", 13, Tema.REDUP, false));
    tambah(isi, k, 12);
    boolean aktif = pref.getBoolean("notif", true);
    tambah(isi, Tema.teks(this, aktif ? "Notifikasi aktif. Atur di Pengaturan Aplikasi." : "Notifikasi dimatikan. Aktifkan di Pengaturan Aplikasi.", 11, Tema.REDUP, false), 8);
  }

  private void halamanAman() {
    isi.addView(Tema.teks(this, "Keamanan", 20, Tema.TEKS, true));
    LinearLayout k = kartuKosong();
    k.addView(Tema.teks(this, "Kunci admin", 15, Tema.TEKS, true));
    tambah(k, Tema.teks(this, "Kunci disimpan di penyimpanan pribadi aplikasi ini di HP, tanpa enkripsi tambahan. Kalau HP hilang atau dipakai orang lain, "
        + "keluar dari aplikasi ini lalu ganti ADMIN_KEY di server.", 12, Tema.REDUP, false), 4);
    Button x = Tema.tombol(this, "Keluar dan hapus kunci dari HP", Tema.MERAH);
    x.setOnClickListener(v -> new AlertDialog.Builder(this).setMessage("Hapus kunci dari HP ini dan keluar?")
        .setPositiveButton("Keluar", (a, b) -> keluarAkun()).setNegativeButton("Batal", null).show());
    tambah(k, x, 12);
    tambah(isi, k, 12);
  }

  private void halamanTentang() {
    isi.addView(Tema.teks(this, "Tentang Aplikasi", 20, Tema.TEKS, true));
    LinearLayout k = kartuKosong();
    k.addView(Tema.teks(this, "Admin Niko  v1.0", 15, Tema.TEKS, true));
    tambah(k, Tema.teks(this, "Untuk menyetujui atau menolak pengguna aplikasi AI Screen Assistant (NIKO).", 12, Tema.REDUP, false), 4);
    tambah(k, Tema.teks(this, "Server: " + SERVER, 11, Tema.REDUP, false), 8);
    tambah(isi, k, 12);
  }

  // ------------------------------------------------------------ jaringan

  private void muat(final boolean tampilkanGalat) {
    if (memuat) return;
    memuat = true;
    final String k = kunci;
    pool.execute(() -> {
      String pesan = null;
      JSONArray users = null;
      boolean kunciSalah = false, adaJaringan = true;
      try {
        HttpURLConnection c = (HttpURLConnection) new URL(SERVER + "/api/admin/users").openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setRequestProperty("X-Admin-Key", k);
        int code = c.getResponseCode();
        if (code == 403) { kunciSalah = true; pesan = "Kunci salah."; }
        else if (code != 200) pesan = "Server error (" + code + ").";
        else users = new JSONObject(baca(c.getInputStream())).optJSONArray("users");
        c.disconnect();
      } catch (Exception e) {
        adaJaringan = false;
        pesan = "Tidak bisa tersambung ke server. Cek internet atau DNS.";
      }
      final String p = pesan;
      final JSONArray hasil = users;
      final boolean salah = kunciSalah, jaringan = adaJaringan;
      ui.post(() -> {
        memuat = false;
        if (p != null) {
          if (salah) { keluarAkun(); }
          if (tampilkanGalat || salah) galat.setText(p);
          if (masuk) { online = jaringan; perbaruiLencana(); }
          return;
        }
        semua.clear();
        if (hasil != null) for (int i = 0; i < hasil.length(); i++) semua.add(hasil.optJSONObject(i));
        pref.edit().putString("kunci", k).apply();
        boolean baruMasuk = !masuk;
        masuk = true;
        online = true;
        kolomKunci.setText("");
        galat.setText("");

        Set<String> menunggu = new HashSet<>();
        for (JSONObject u : semua) if ("menunggu".equals(u.optString("status"))) menunggu.add(u.optString("uid"));
        PeriksaJob.tandaiDilihat(AdminActivity.this, menunggu);
        if (pref.getBoolean("notif", true)) PeriksaJob.jadwalkan(AdminActivity.this);

        if (baruMasuk) tampilkanLayar(true);
        segarkan();
        perbaruiLencana();
      });
    });
  }

  private void ubah(final String uid, final String status) {
    final String k = kunci;
    String em = uid;
    for (JSONObject u : semua) if (uid.equals(u.optString("uid"))) em = u.optString("email", uid);
    final String email = em;
    pool.execute(() -> {
      boolean ok = false;
      try {
        HttpURLConnection c = (HttpURLConnection) new URL(SERVER + "/api/admin/status").openConnection();
        c.setRequestMethod("POST");
        c.setDoOutput(true);
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setRequestProperty("X-Admin-Key", k);
        c.setRequestProperty("Content-Type", "application/json");
        byte[] b = new JSONObject().put("uid", uid).put("status", status).toString().getBytes("UTF-8");
        try (OutputStream os = c.getOutputStream()) { os.write(b); }
        ok = c.getResponseCode() == 200;
        c.disconnect();
      } catch (Exception ignored) {
      }
      final boolean berhasil = ok;
      ui.post(() -> {
        if (!berhasil) {
          new AlertDialog.Builder(AdminActivity.this).setMessage("Gagal mengubah status. Coba lagi.").setPositiveButton("OK", null).show();
          return;
        }
        Riwayat.tambah(AdminActivity.this, status.equals("disetujui") ? Riwayat.SETUJU : Riwayat.BLOKIR, email);
        for (JSONObject u : semua) {
          if (uid.equals(u.optString("uid"))) { try { u.put("status", status); } catch (Exception ignored) {} }
        }
        if (halaman.equals("akun")) { perbaruiLencana(); isiDaftarAkun(); } else segarkan();
      });
    });
  }

  private static String baca(InputStream in) throws Exception {
    ByteArrayOutputStream bo = new ByteArrayOutputStream();
    byte[] buf = new byte[4096];
    int n;
    while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
    in.close();
    return bo.toString("UTF-8");
  }

  private void keluarAkun() {
    masuk = false;
    online = false;
    kunci = "";
    pref.edit().remove("kunci").remove("dilihat").apply();
    PeriksaJob.batalkan(this);
    semua.clear();
    halaman = "dashboard";
    geserMenu(false);
    tampilkanLayar(false);
  }
}
