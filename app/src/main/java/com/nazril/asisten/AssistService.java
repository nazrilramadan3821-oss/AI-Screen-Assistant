package com.nazril.asisten;

import android.app.Notification;
import android.os.Build;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.PixelFormat;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.util.DisplayMetrics;
import android.view.WindowManager;

public class AssistService extends Service implements OverlayController.Listener {
  private final Handler ui = new Handler(Looper.getMainLooper());
  private MediaProjection mp;
  private VirtualDisplay vd;
  private ImageReader ir;
  private OverlayController overlay;
  private static final int MAKS_HALAMAN = 80;
  private GeminiVisionClient client;
  private boolean want = false, busy = false;
private int halaman = 0, ulang = 0; private boolean lanjut = false;
  // Jejak layar untuk mengenali layar yang sama
  private int[] jejakLalu, jejakAwal, simpanAwal, simpanAkhir;
  private String hasilSimpan; private final StringBuilder semua = new StringBuilder();
  private volatile boolean dead = false;
  // Kunci soal yang sudah ditulis (nomor + huruf jawaban), supaya soal yang sama tidak ditulis dua kali
  private final java.util.HashSet<String> sudah = new java.util.HashSet<>();
  private static final java.util.regex.Pattern POLA_BLOK =
    java.util.regex.Pattern.compile("(?i)soal\\s+nomor\\s*(\\d+)\\s+jawabannya\\s+([^\\s.,:;]+)");
  private int sw, sh;
  // Pemindaian banyak soal: halaman total, dan pindai susulan (hasil digabung, bukan diulang dari nol)
  private int totalHal = 0;
  private boolean bisaSusulan = false, adaSusulan = false, runSusulan = false;

  @Override
  public IBinder onBind(Intent i) {
    return null;
  }

  @Override
  public int onStartCommand(Intent in, int flags, int startId) {
    NotificationManager nm = getSystemService(NotificationManager.class);
    nm.createNotificationChannel(new NotificationChannel(
      "a", "Asisten", NotificationManager.IMPORTANCE_LOW));
    Notification n = new Notification.Builder(this, "a")
      .setContentTitle("AI Asisten aktif")
      .setContentText("Ketuk tombol AI. Tahan 1 detik untuk berhenti.")
      .setSmallIcon(android.R.drawable.ic_menu_camera)
      .build();

    if (Build.VERSION.SDK_INT >= 29) {
      startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
    } else {
      startForeground(1, n);
    }

    if (mp != null || in == null) return START_NOT_STICKY;
    try {
      MediaProjectionManager m =
        (MediaProjectionManager) getSystemService(Context.MEDIA_PROJECTION_SERVICE);
      Intent data;
      if (Build.VERSION.SDK_INT >= 33) {
        data = in.getParcelableExtra("data", Intent.class);
      } else {
        data = (Intent) in.getParcelableExtra("data");
      }
      mp = m.getMediaProjection(in.getIntExtra("resultCode", 0), data);
      client = new GeminiVisionClient(this);
      setupCapture();
      overlay.showBubble();
    } catch (Exception e) {
      android.util.Log.e("AIScan", "Gagal memulai pemindai", e);
      android.widget.Toast.makeText(this,
        "Gagal memulai pemindai: " + e.getClass().getSimpleName()
        + (e.getMessage() == null ? "" : " - " + e.getMessage()),
        android.widget.Toast.LENGTH_LONG).show();
      stopSelf();
    }
    return START_NOT_STICKY;
  }

  private void setupCapture() {
    WindowManager wm = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
    DisplayMetrics dm = new DisplayMetrics();
    wm.getDefaultDisplay().getRealMetrics(dm);
    sw = dm.widthPixels;
    sh = dm.heightPixels;
    overlay = new OverlayController(this, wm, sh, this);

    // Android 14+ mewajibkan callback didaftarkan sebelum createVirtualDisplay
    mp.registerCallback(new MediaProjection.Callback() {
      @Override
      public void onStop() {
        ui.post(() -> stopSelf());
      }
    }, ui);

    ir = ImageReader.newInstance(sw, sh, PixelFormat.RGBA_8888, 2);
    vd = mp.createVirtualDisplay(
      "cap", sw, sh, dm.densityDpi,
      DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
      ir.getSurface(), null, null
    );

    ir.setOnImageAvailableListener(r -> {
      Image img = r.acquireLatestImage();
      if (img == null) return;
      Bitmap bmp = null;
      boolean failed = false; boolean kosong = false;
      try {
        if (want) {
          want = false;
          Image.Plane p = img.getPlanes()[0];
          int w = p.getRowStride() / p.getPixelStride();
          Bitmap full = Bitmap.createBitmap(w, sh, Bitmap.Config.ARGB_8888);
          full.copyPixelsFromBuffer(p.getBuffer());
          bmp = Bitmap.createBitmap(full, 0, 0, sw, sh);
          // createBitmap bisa mengembalikan objek yang sama jika ukurannya identik
          if (bmp != full) full.recycle(); kosong = hitamSemua(bmp);
        }
      } catch (Exception e) {
        failed = true;
      }
      img.close();
      if (kosong) done("Aplikasi ini melindungi layarnya, jadi tidak bisa dipindai. Coba buka aplikasi soal atau dokumen lain."); else if (failed) done("Gagal mengambil layar. Coba lagi.");
      else if (bmp != null) analyze(bmp);
    }, ui);
  }

  private static boolean hitamSemua(Bitmap b) {
    if (b == null) return true;
    int w = b.getWidth(), h = b.getHeight();
    for (int i = 1; i <= 8; i++) for (int j = 1; j <= 8; j++) {
      if ((b.getPixel(w * i / 9, h * j / 9) & 0x00FFFFFF) != 0) return false;
    }
    return true;
  }

  @Override
  public void onCaptureRequested() {
    if (busy || dead) return;
    busy = true;
    android.widget.Toast.makeText(this, NikoAccess.inst == null ? "DEBUG: NikoAccess belum aktif" : "DEBUG paket: [" + NikoAccess.inst.paketAktif() + "]", android.widget.Toast.LENGTH_LONG).show(); // DEBUG_PAKET
    if (NikoAccess.inst != null && NikoAccess.inst.apakahUjian()) { // NONO_UJIAN
      RobotBodyView.aksiGlobal("celingak", null);
      done("Nono ya, gaboleh nyontek! 🙅 Dasar penyontek!");
      return;
    }
    if (!lanjut) {
      // Susulan: hasil lama tetap, hanya kalau ada nomor terlewat (atau batas halaman tercapai) dan panelnya masih terbuka.
      boolean tambah = bisaSusulan && semua.length() > 0 && overlay.panelTerbuka();
      halaman = 0; ulang = 0; jejakLalu = null; runSusulan = tambah;
      if (tambah) adaSusulan = true; else { semua.setLength(0); sudah.clear(); totalHal = 0; adaSusulan = false; }
      bisaSusulan = false;
    }
    lanjut = false;
    overlay.hidePanel();
    overlay.setBubbleVisible(false);

    // Beri jeda agar bubble/panel benar-benar hilang dari frame sebelum diambil
    ui.postDelayed(() -> {
NikoAccess na = NikoAccess.inst;
if (na != null && android.os.Build.VERSION.SDK_INT >= 30) {
na.ambilLayar(b -> ui.post(() -> { if (dead) { b.recycle(); } else if (hitamSemua(b)) { b.recycle(); done("Hasil tangkapan layar kosong (hitam). Aplikasi yang sedang terbuka kemungkinan memblokir tangkapan layar, jadi tidak bisa dipindai."); } else { analyze(b); } }), () -> ui.post(() -> want = true));
} else { want = true; }
}, 250);

    // Batas waktu jika tidak ada frame yang masuk
    ui.postDelayed(() -> {
      if (want) {
        want = false;
        done("Tidak ada gambar layar." + (NikoAccess.kodeGagal != 0 ? " Penyebab: " + NikoAccess.artiKode(NikoAccess.kodeGagal) + " (kode " + NikoAccess.kodeGagal + ")." : "") + " Coba ketuk lagi.");
      }
    }, 3000);
  }

  @Override
  public void onStopRequested() {
    stopSelf();
  }

  // Rata-rata terang tiap kotak 4x4 piksel, tanpa bilah status (jam) dan tombol navigasi.
  private int[] jejak(Bitmap b) {
    int w = b.getWidth(), atas = b.getHeight() / 20, h = b.getHeight() - atas - b.getHeight() * 7 / 100;
    int[] p = new int[w * h];
    b.getPixels(p, 0, w, 0, atas, w, h);
    int kw = w / 4, kh = h / 4;
    int[] j = new int[kw * kh];
    for (int y = 0; y < kh * 4; y++)
      for (int x = 0; x < kw * 4; x++) {
        int c = p[y * w + x];
        j[(y / 4) * kw + x / 4] += (((c >> 16) & 255) * 3 + ((c >> 8) & 255) * 6 + (c & 255)) / 10;
      }
    return j;
  }

  // Sengaja ketat: satu angka saja berubah sudah dianggap layar berbeda.
  private boolean layarSama(int[] a, int[] b) {
    if (a == null || b == null || a.length != b.length) return false;
    int beda = 0;
    for (int i = 0; i < a.length; i++)
      if (Math.abs(a[i] - b[i]) > 12 * 16 && ++beda > 3) return false;
    return true;
  }
private void analyze(final Bitmap bmp) {
    overlay.setBubbleVisible(true);
    String nm = getSharedPreferences("p", 0).getString("nama", "").trim();
    overlay.showPanel((nm.isEmpty() ? "Nino" : nm) + " sedang berpikir... [v3 paket: " + (NikoAccess.inst == null ? "NikoAccess mati" : NikoAccess.inst.paketAktif()) + "]");
    RobotBodyView.aksiGlobal("celingak", null);
    new Thread(() -> {
      String ans;
      try {
        int[] kini = jejak(bmp);
        if (halaman > 0 && layarSama(kini, jejakLalu)) {
          ans = "##SAMA##";
        } else if (halaman == 0 && hasilSimpan != null && (layarSama(kini, simpanAwal) || layarSama(kini, simpanAkhir))) {
          ans = "##ULANG##";
        } else {
          jejakLalu = kini;
          if (halaman == 0) jejakAwal = kini;
          String kt = semua.length() > 1500 ? semua.substring(semua.length() - 1500) : semua.toString();
          String noInfo = "Kalau soal di layar tidak ada nomornya, beri nomor sendiri berurutan mulai dari " + (sudah.size() + 1) + ". ";
          GeminiVisionClient.konteks = halaman == 0 ? konteksAwal(noInfo, kt) : "Ini lanjutan setelah layar digeser ke bawah. Soal yang sudah dijawab sebelumnya (jangan dijawab ulang): " + kt + " Jawab hanya soal baru yang belum ada di situ, termasuk soal yang tadi terpotong dan sekarang sudah terlihat utuh. " + noInfo + "ATURAN KHUSUS LANJUTAN, mengalahkan aturan lain: kalau di layar ini tidak ada soal sama sekali, balas HANYA [TANPA_SOAL]. Kalau semua soal yang terlihat sudah dijawab sebelumnya, balas HANYA [SAMA]. ";
          ans = client.analyzeScreenshot(bmp);
        }
      } catch (Exception e) {
        ans = "Gagal: " + pesanJelas(e);
      }
      bmp.recycle();
      final String out = ans;
      ui.post(() -> done(out));
    }).start();
  }

  private String pesanJelas(Exception e) {
String m = String.valueOf(e.getMessage());
String k = m.toLowerCase(java.util.Locale.US);
if (e instanceof java.net.UnknownHostException || e instanceof java.net.ConnectException)
return "Tidak ada koneksi internet. Periksa data atau Wi-Fi.";
if (e instanceof java.net.SocketTimeoutException) return "Internet terlalu lambat. Coba lagi.";
if (k.contains("api key") || k.contains("api_key")) return "Kunci Gemini di server bermasalah. Hubungi pembuat aplikasi.";
if (k.contains("quota") || k.contains("exhausted") || k.contains("429")) return "Kuota Gemini habis atau terlalu sering. Tunggu sebentar lalu coba lagi.";
if (k.contains("overloaded") || k.contains("high demand") || k.contains("503")) return "Server Gemini sedang sibuk. Coba lagi sebentar.";
return m;
}
  private volatile boolean mintaStop = false;
  private android.widget.Button tombolStop;

  private void tampilStop() {
    if (tombolStop != null || dead) return;
    android.widget.Button b = new android.widget.Button(this);
    b.setText(teksStop());
    android.view.WindowManager.LayoutParams p = new android.view.WindowManager.LayoutParams(-2, -2,
        android.os.Build.VERSION.SDK_INT >= 26
            ? android.view.WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
            : android.view.WindowManager.LayoutParams.TYPE_PHONE,
        android.view.WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON,
        android.graphics.PixelFormat.TRANSLUCENT);
    p.gravity = android.view.Gravity.TOP | android.view.Gravity.END;
    p.y = 120;
    b.setOnClickListener(v -> {
      mintaStop = true;
      sembunyiStop();
      android.widget.Toast.makeText(this, "Menghentikan scan...", android.widget.Toast.LENGTH_SHORT).show();
    });
    try {
      ((android.view.WindowManager) getSystemService(WINDOW_SERVICE)).addView(b, p);
      tombolStop = b;
    } catch (Exception e) {}
  }

  private void sembunyiStop() {
    if (tombolStop == null) return;
    try {
      ((android.view.WindowManager) getSystemService(WINDOW_SERVICE)).removeView(tombolStop);
    } catch (Exception e) {}
    tombolStop = null;
  }

  private void akhiriScan() {
    mintaStop = false;
    sembunyiStop();
    String hasil = semua.length() > 0 ? urutkan(semua.toString()) : "Scan dihentikan.";
    if (semua.length() > 0) overlay.simpanRiwayat(hasil);
    tentukanSusulan(false);
    overlay.showPanel(hasil);
  }

  private void geserLayar() {
NikoAccess na = NikoAccess.inst;
if (na == null || dead) return;
if (mintaStop) { akhiriScan(); return; }
android.util.DisplayMetrics d2 = getResources().getDisplayMetrics();
float x = d2.widthPixels * 0.5f;
na.swipe(x, d2.heightPixels * 0.78f, x, d2.heightPixels * 0.28f, 450);
ui.postDelayed(() -> { if (dead) return; if (mintaStop) { akhiriScan(); return; } lanjut = true; onCaptureRequested(); }, 1500);
}
  private void ingat(String hasil, boolean sampaiAkhir) {
    hasilSimpan = hasil;
    simpanAwal = jejakAwal;
    simpanAkhir = sampaiAkhir ? jejakLalu : null;
  }

  // Menangani layar tanpa soal baru. Hasil true berarti sudah selesai diurus.
  private boolean tanpaSoalBaru(String s) {
    boolean ulangan = s.equals("##ULANG##");
    boolean kosong = s.contains("[TANPA_SOAL]");
    boolean sama = s.equals("##SAMA##") || s.contains("[SAMA]");
    if (!ulangan && (halaman == 0 || (!kosong && !sama))) return false;
    busy = false;
    overlay.setBubbleVisible(true);
    if (ulangan) {
      tentukanSusulan(false);
      overlay.showPanel(hasilSimpan + "\n\n(Layar yang sama: ini jawaban sebelumnya, tidak memakai kuota.)");
      return true;
    }
    if (mintaStop) { akhiriScan(); return true; }
    if (!kosong && ++ulang < 2 && NikoAccess.inst != null) {
      tampilStop();
      perbaruiStop();
      overlay.hidePanel();
      ui.postDelayed(() -> geserLayar(), 300);
      return true;
    }
    sembunyiStop();
    String catatan = kosong ? "Berhenti: tidak ada soal lagi."
      : ulang >= 2 ? "Berhenti: soal yang sama terlihat 3 kali." : "Scan dihentikan.";
    String hasil = urutkan(semua.toString());
    ingat(hasil, true);
    overlay.simpanRiwayat(hasil);
    overlay.showPanel(hasil + "\n\n(" + catatan + ")");
    tentukanSusulan(false);
    getar();
    return true;
  }
// Membuang blok "Soal nomor N jawabannya X" yang sudah pernah ditulis.
  private String saring(String s) {
    java.util.regex.Matcher m = POLA_BLOK.matcher(s);
    java.util.List<Integer> mulai = new java.util.ArrayList<>();
    java.util.List<String> kunci = new java.util.ArrayList<>();
    while (m.find()) {
      String j = m.group(2);
      mulai.add(m.start());
      kunci.add(m.group(1).replaceFirst("^0+(?!$)", "") + (j.matches("(?i)[A-E]") ? "|" + j.toUpperCase() : ""));
    }
    if (mulai.isEmpty()) return s;
    StringBuilder o = new StringBuilder(s.substring(0, mulai.get(0)).trim());
    for (int i = 0; i < mulai.size(); i++) {
      if (!sudah.add(kunci.get(i))) continue;
      int akhir = i + 1 < mulai.size() ? mulai.get(i + 1) : s.length();
      if (o.length() > 0) o.append("\n\n");
      o.append(s.substring(mulai.get(i), akhir).trim());
    }
    return o.toString();
  }

  // Merapikan jawaban sebelum ditampilkan: tiap soal jadi satu blok
  // (baris "Soal nomor N jawabannya X." + satu paragraf penjelasan tanpa butir),
  // antar soal dipisah satu baris kosong. Jawaban berupa huruf maupun teks pilihan sama-sama ditangani.
  private static final java.util.regex.Pattern POLA_KEPALA =
    java.util.regex.Pattern.compile("(?i)soal\\s+nomor\\s*(\\d+)\\s+jawabannya\\s+(.+?)(?:\\.(?=\\s|$)|\\n|$)");

  private static String bersih(String t) {
    t = t.replace("**", "").replace("\r", "");
    t = t.replaceAll("(?m)^\\s*[\\u2022\\u00B7\\u25AA\\-\\u2013*]+\\s*", "");
    t = t.replaceAll("\\s[\\u2022\\u00B7\\u25AA]\\s", " ");
    t = t.replaceAll("^[\\s\\u2022\\u00B7\\u25AA\\-\\u2013*]+|[\\s\\u2022\\u00B7\\u25AA\\-\\u2013*]+$", "");
    return t.replaceAll("\\s+", " ").trim();
  }

  private static String rapikan(String s) {
    if (s == null) return "";
    java.util.regex.Matcher m = POLA_KEPALA.matcher(s);
    java.util.List<int[]> pos = new java.util.ArrayList<>();
    java.util.List<String[]> kep = new java.util.ArrayList<>();
    while (m.find()) {
      pos.add(new int[] { m.start(), m.end() });
      String jawab = bersih(m.group(2)).replaceAll("[.,;:]+$", "").trim();
      kep.add(new String[] { m.group(1).replaceFirst("^0+(?!$)", ""), jawab });
    }
    if (pos.isEmpty()) return s;
    StringBuilder o = new StringBuilder(bersih(s.substring(0, pos.get(0)[0])));
    for (int i = 0; i < pos.size(); i++) {
      int akhir = i + 1 < pos.size() ? pos.get(i + 1)[0] : s.length();
      String isi = bersih(s.substring(pos.get(i)[1], akhir));
      if (o.length() > 0) o.append("\n\n");
      o.append("Soal nomor ").append(kep.get(i)[0]).append(" jawabannya ").append(kep.get(i)[1]).append(".");
      if (!isi.isEmpty()) o.append("\n").append(isi);
    }
    return o.toString();
  }

private void done(String s) {
if (dead) return;
if (tanpaSoalBaru(s)) return;
if (runSusulan && halaman == 0 && (s.contains("[TANPA_SOAL]") || s.contains("[SAMA]"))) { susulanKosong(); return; }
String aksi = null, komen = null;
java.util.regex.Matcher mt = java.util.regex.Pattern.compile("^\\s*\\[(\\w+)(?:\\|([^\\]]*))?\\]\\s*").matcher(s);
if (mt.find() && !mt.group(1).equalsIgnoreCase("LANJUT")) { aksi = mt.group(1); komen = mt.group(2); s = s.substring(mt.end()); }
    busy = false;
    overlay.setBubbleVisible(true);
boolean galat = s.startsWith("Gagal") || s.startsWith("Tidak ada gambar");
boolean lagi = false;
java.util.regex.Matcher ml = java.util.regex.Pattern.compile("\\s*\\[LANJUT\\]\\s*$", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(s);
if (ml.find()) { lagi = true; s = s.substring(0, ml.start()); }
if (!galat) {
  String sebelum = s.trim();
  s = rapikan(saring(s));
  // Semua soal di layar ini sudah pernah ditulis: perlakukan seperti layar tanpa soal baru
  if (!sebelum.isEmpty() && s.isEmpty() && halaman > 0 && tanpaSoalBaru("[SAMA]")) return;
  if (runSusulan && halaman == 0 && s.trim().isEmpty()) { susulanKosong(); return; }
  halaman++; totalHal++; ulang = 0;
  if (!s.trim().isEmpty()) { if (semua.length() > 0) semua.append("\n\n"); semua.append(s.trim()); }
}
RobotBodyView.aksiGlobal(aksi, komen);
if (lagi && !galat && halaman < MAKS_HALAMAN && NikoAccess.inst != null && !mintaStop) {
tampilStop();
perbaruiStop();
overlay.hidePanel();
ui.postDelayed(() -> geserLayar(), 300);
return;
}
boolean dihentikan = mintaStop; mintaStop = false; sembunyiStop();
String tampil = urutkan(semua.toString());
if (tampil.isEmpty()) tampil = s;
else if (galat) tampil = tampil + "\n\n(" + s + ")";
else if (lagi && halaman >= MAKS_HALAMAN) tampil = tampil + "\n\n(Berhenti di halaman " + MAKS_HALAMAN + ". Biarkan panel ini terbuka, lalu ketuk bola untuk lanjut.)";
if (!galat && semua.length() > 0) {
  overlay.simpanRiwayat(tampil);
  ingat(semua.toString(), !(lagi && halaman >= MAKS_HALAMAN));
}
overlay.showPanel(tampil);
tentukanSusulan(lagi && halaman >= MAKS_HALAMAN);
if (!dihentikan) getar();
  }

  // ---- Pemindaian banyak soal: progres, getar, nomor terlewat, susulan ----
  private String teksStop() {
    return "■ STOP · hal. " + totalHal + " · " + sudah.size() + " soal";
  }

  private void perbaruiStop() {
    if (tombolStop != null) tombolStop.setText(teksStop());
  }

  @SuppressWarnings("deprecation")
  private void getar() {
    try {
      android.os.Vibrator v = (android.os.Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
      if (v == null || !v.hasVibrator()) return;
      long[] pola = { 0, 180, 120, 180 };
      if (Build.VERSION.SDK_INT >= 26) v.vibrate(android.os.VibrationEffect.createWaveform(pola, -1));
      else v.vibrate(pola, -1);
    } catch (Exception e) { }
  }

  // Ketukan berikutnya boleh menambah ke hasil ini kalau ada nomor terlewat atau batas halaman tercapai.
  private void tentukanSusulan(boolean batasTercapai) {
    bisaSusulan = batasTercapai || !JawabanFormatter.nomorHilang(semua.toString()).isEmpty();
  }

  // Pindai susulan yang tidak menemukan soal baru: tampilkan hasil yang ada dengan catatan.
  private void susulanKosong() {
    busy = false;
    overlay.setBubbleVisible(true);
    runSusulan = false;
    tentukanSusulan(false);
    overlay.showPanel(urutkan(semua.toString()) + "\n\n(Nomor yang dicari tidak terlihat di layar ini.)");
    getar();
  }

  // Konteks untuk layar pertama sebuah putaran. Pada pindai susulan hanya nomor yang terlewat yang dijawab.
  private String konteksAwal(String noInfo, String kt) {
    if (!runSusulan) return noInfo;
    java.util.List<Integer> h = JawabanFormatter.nomorHilang(semua.toString());
    if (!h.isEmpty()) {
      StringBuilder n = new StringBuilder();
      for (int i = 0; i < h.size() && i < 30; i++) { if (i > 0) n.append(", "); n.append(h.get(i)); }
      return "Ini pindai susulan. Jawab HANYA soal bernomor " + n + " kalau soalnya terlihat utuh di layar ini. Soal lain sudah dijawab sebelumnya, jangan ditulis lagi. Kalau tidak ada satu pun nomor itu di layar, balas HANYA [TANPA_SOAL]. ATURAN KHUSUS SUSULAN, mengalahkan aturan lain: jangan pernah menulis tag [LANJUT]. ";
    }
    return "Ini lanjutan dari pemindaian sebelumnya. Soal yang sudah dijawab sebelumnya (jangan dijawab ulang): " + kt + " Jawab hanya soal baru yang belum ada di situ, termasuk soal yang tadi terpotong dan sekarang sudah terlihat utuh. " + noInfo;
  }

  private static class Blok {
    int no; String teks;
    Blok(int n, String t) { no = n; teks = t; }
  }

  // Setelah pindai susulan, susun ulang blok jawaban menurut nomor soal.
  private String urutkan(String s) {
    if (!adaSusulan) return s;
    java.util.regex.Matcher m = POLA_BLOK.matcher(s);
    java.util.List<Integer> mulai = new java.util.ArrayList<>();
    java.util.List<Integer> nomor = new java.util.ArrayList<>();
    while (m.find()) {
      mulai.add(m.start());
      int n;
      try { n = Integer.parseInt(m.group(1)); } catch (Exception e) { n = Integer.MAX_VALUE; }
      nomor.add(n);
    }
    if (mulai.size() < 2) return s;
    java.util.List<Blok> b = new java.util.ArrayList<>();
    for (int i = 0; i < mulai.size(); i++) {
      int akhir = i + 1 < mulai.size() ? mulai.get(i + 1) : s.length();
      b.add(new Blok(nomor.get(i), s.substring(mulai.get(i), akhir).trim()));
    }
    java.util.Collections.sort(b, new java.util.Comparator<Blok>() {
      @Override public int compare(Blok x, Blok y) { return Integer.compare(x.no, y.no); }
    });
    StringBuilder o = new StringBuilder(s.substring(0, mulai.get(0)).trim());
    for (Blok x : b) { if (o.length() > 0) o.append("\n\n"); o.append(x.teks); }
    return o.toString();
  }

  @Override
  public void onDestroy() {
sembunyiStop();
    dead = true;
    ui.removeCallbacksAndMessages(null);
    if (overlay != null) overlay.destroy();
    try { if (vd != null) vd.release(); } catch (Exception ignored) {}
    try { if (ir != null) ir.close(); } catch (Exception ignored) {}
    try { if (mp != null) mp.stop(); } catch (Exception ignored) {}
    super.onDestroy();
  }
}
