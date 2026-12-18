package com.nazril.asisten;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import java.util.ArrayDeque;
import java.util.HashMap;
import java.util.Map;

/**
 * Menjalankan satu tugas panjang (naskah, gambar, atau render video) sebagai foreground service supaya tidak mati
 * saat layar dikunci atau aplikasi ditutup. Menampilkan notifikasi progres dengan tombol Batal, dan notifikasi
 * "selesai" kalau layar video sedang tidak terbuka.
 *
 * Pemakaian dari layar:
 *   VideoAiService.pasangPendengar(...) di onResume, lepas (null) di onPause.
 *   VideoAiService.mulai(this, "Membuat video", cb -> { ...; return "pesan selesai"; });
 *
 * Manifest (di dalam application):
 *   <service android:name=".VideoAiService" android:exported="false" android:foregroundServiceType="dataSync" />
 * dan izin: FOREGROUND_SERVICE_DATA_SYNC (Android 14+), WAKE_LOCK. POST_NOTIFICATIONS sudah ada.
 */
public class VideoAiService extends Service {

  /** Pekerjaan blocking; mengembalikan pesan hasil. Boleh melempar Exception. */
  public interface Tugas { String jalankan(VideoAi.Callback cb) throws Exception; }

  /** Dipanggil di thread utama. */
  public interface Pendengar {
    void onKemajuan(int pct, String msg);
    void onSelesai(boolean ok, String pesan);
  }

  private static final String KANAL = "videoai";
  private static final int ID_PROSES = 4711, ID_HASIL = 4712;
  private static final String AKSI_BATAL = "com.nazril.asisten.VIDEOAI_BATAL";

  private static volatile Tugas menunggu;
  private static volatile String judulTugas = "";
  private static volatile Class<?> layarTujuan = VideoAiActivity.class;   // layar yang dibuka saat notifikasi diketuk
  private static volatile Pendengar pendengar;
  private static volatile Class<?> pendengarLayar;   // null = menerima apa saja (cara lama)
  /** Tugas yang menunggu giliran (hanya lewat antri()). */
  private static final ArrayDeque<Object[]> antrean = new ArrayDeque<>();
  /** Hasil yang belum dilihat, per layar pemilik tugas, supaya hasil satu layar tidak diambil layar lain. */
  private static final Map<Class<?>, Object[]> hasilLayar = new HashMap<>();
  private static final Handler utama = new Handler(Looper.getMainLooper());

  /** Status yang bisa dibaca layar saat dibuka kembali. */
  public static volatile boolean berjalan = false;
  public static volatile int pct = 0;
  public static volatile String pesan = "";
  /** Hasil tugas terakhir yang belum dilihat layar (layar membaca lalu menurunkan flag lewat konsumsiHasil). */
  public static void pasangPendengar(Pendengar p) { pendengarLayar = null; pendengar = p; }

  /** Pendengar khusus satu layar: hanya menerima kemajuan dan hasil tugas milik layar itu. */
  public static void pasangPendengar(Class<?> layar, Pendengar p) { pendengarLayar = p == null ? null : layar; pendengar = p; }

  /** true jika ada hasil yang belum dibaca (dari layar mana pun, cara lama); mengisi ok/pesan lewat array dua elemen. */
  public static synchronized boolean konsumsiHasil(boolean[] ok, String[] msg) {
    if (hasilLayar.isEmpty()) return false;
    Class<?> k = hasilLayar.keySet().iterator().next();
    return konsumsiHasil(k, ok, msg);
  }

  /** Seperti di atas, tetapi hanya hasil tugas milik layar ini. */
  public static synchronized boolean konsumsiHasil(Class<?> layar, boolean[] ok, String[] msg) {
    Object[] h = hasilLayar.remove(layar);
    if (h == null) return false;
    ok[0] = (Boolean) h[0];
    msg[0] = (String) h[1];
    return true;
  }

  /** Jumlah tugas yang menunggu giliran. */
  public static synchronized int jumlahAntre() { return antrean.size(); }

  /**
   * Seperti mulai(), tetapi kalau masih ada tugas berjalan, tugas ini menunggu giliran dan jalan otomatis setelah yang berjalan selesai.
   * 0 = langsung jalan, 1 = masuk antrean, -1 = ditolak sistem.
   */
  public static synchronized int antri(Context c, String judul, Class<?> layar, Tugas t) {
    if (berjalan) {
      antrean.add(new Object[]{judul, layar, t});
      return 1;
    }
    return mulai(c, judul, layar, t) ? 0 : -1;
  }

  /** Memulai tugas; notifikasi membuka VideoAiActivity. */
  public static boolean mulai(Context c, String judul, Tugas t) { return mulai(c, judul, VideoAiActivity.class, t); }

  /** Memulai tugas. false jika masih ada tugas berjalan atau sistem menolak service latar depan. layar = layar yang dibuka saat notifikasi diketuk. */
  public static synchronized boolean mulai(Context c, String judul, Class<?> layar, Tugas t) {
    if (berjalan) return false;
    berjalan = true;
    pct = 0;
    pesan = judul;
    hasilLayar.remove(layar == null ? VideoAiActivity.class : layar);
    menunggu = t;
    judulTugas = judul;
    layarTujuan = layar == null ? VideoAiActivity.class : layar;
    Intent i = new Intent(c.getApplicationContext(), VideoAiService.class);
    try {
      if (Build.VERSION.SDK_INT >= 26) c.getApplicationContext().startForegroundService(i);
      else c.getApplicationContext().startService(i);
      return true;
    } catch (Throwable e) {
      berjalan = false;
      menunggu = null;
      return false;
    }
  }

  // ------------------------------------------------------------------ service

  private long terakhirNotif = 0;

  @Override public IBinder onBind(Intent intent) { return null; }

  @Override public int onStartCommand(Intent in, int flags, int startId) {
    if (in != null && AKSI_BATAL.equals(in.getAction())) {
      VideoAi.batal = true;
      return START_NOT_STICKY;
    }
    final Tugas t = menunggu;
    menunggu = null;
    buatKanal();
    Notification n = notif(judulTugas, 0, "Memulai...");
    try {
      if (Build.VERSION.SDK_INT >= 29) startForeground(ID_PROSES, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
      else startForeground(ID_PROSES, n);
    } catch (Throwable e) {
      berjalan = false;
      stopSelf();
      return START_NOT_STICKY;
    }
    if (t == null) {            // service dihidupkan ulang sistem tanpa tugas
      berjalan = false;
      stopForeground(true);
      stopSelf();
      return START_NOT_STICKY;
    }
    final String judul0 = judulTugas;
    final Class<?> layar0 = layarTujuan;
    new Thread(() -> {
      Tugas tt = t;
      String judul = judul0;
      Class<?> layar = layar0;
      while (tt != null) {
        PowerManager.WakeLock wl = null;
        try {
          wl = ((PowerManager) getSystemService(Context.POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "videoai:render");
          wl.acquire(60L * 60L * 1000L);
        } catch (Throwable ignored) {}
        boolean ok = false;
        String hasil;
        final String j = judul;
        try {
          hasil = tt.jalankan((p, m) -> kemajuan(j, p, m));
          ok = true;
        } catch (Throwable e) {
          String m = e.getMessage();
          hasil = "Gagal: " + (m == null ? e.getClass().getSimpleName() : m);
        } finally {
          try { if (wl != null && wl.isHeld()) wl.release(); } catch (Throwable ignored) {}
        }
        Object[] lanjut = selesai(judul, layar, ok, hasil);
        if (lanjut == null) { tt = null; continue; }
        judul = (String) lanjut[0];
        layar = (Class<?>) lanjut[1];
        tt = (Tugas) lanjut[2];
        VideoAi.batal = false;
        try { ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).notify(ID_PROSES, notif(judul, 0, "Memulai...")); } catch (Throwable ignored) {}
      }
    }, "VideoAiService").start();
    return START_NOT_STICKY;
  }

  private void kemajuan(String judul, final int p, final String m) {
    pct = p;
    pesan = m == null ? "" : m;
    final Pendengar l = pendengar;
    final Class<?> pl = pendengarLayar;
    if (l != null && (pl == null || pl == layarTujuan)) utama.post(() -> l.onKemajuan(p, pesan));
    long now = System.currentTimeMillis();
    if (now - terakhirNotif > 1000) {
      terakhirNotif = now;
      try { ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).notify(ID_PROSES, notif(judul, p, pesan)); }
      catch (Throwable ignored) {}
    }
  }

  /** Mengembalikan tugas berikutnya dari antrean ({judul, layar, tugas}), atau null kalau service boleh berhenti. */
  private Object[] selesai(String judul, Class<?> layar, final boolean ok, final String hasil) {
    final Object[] berikut;
    final Pendengar l;
    final Class<?> pl;
    synchronized (VideoAiService.class) {
      hasilLayar.put(layar == null ? VideoAiActivity.class : layar, new Object[]{ok, hasil});
      berikut = antrean.poll();
      if (berikut != null) {       // berjalan tetap true: tugas berikut langsung jalan di thread yang sama
        judulTugas = (String) berikut[0];
        layarTujuan = berikut[1] == null ? VideoAiActivity.class : (Class<?>) berikut[1];
        pct = 0;
        pesan = judulTugas;
      } else berjalan = false;
      l = pendengar;
      pl = pendengarLayar;
    }
    final Class<?> tujuan = layar == null ? VideoAiActivity.class : layar;
    if (berikut == null) stopForeground(true);
    if (l != null && (pl == null || pl == tujuan)) {
      utama.post(() -> l.onSelesai(ok, hasil));
    } else {
      // layar pemilik tugas sedang tidak terbuka: beri tahu lewat notifikasi
      try {
        Intent buka = new Intent(this, tujuan).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(this, 0, buka, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, KANAL) : new Notification.Builder(this);
        b.setSmallIcon(android.R.drawable.stat_sys_download_done)
            .setContentTitle(ok ? judul + " selesai" : judul + " gagal")
            .setContentText(hasil)
            .setContentIntent(pi)
            .setAutoCancel(true);
        ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).notify(ID_HASIL, b.build());
      } catch (Throwable ignored) {}
    }
    if (berikut == null) { stopSelf(); return null; }
    return berikut;
  }

  // ------------------------------------------------------------------ notifikasi

  private void buatKanal() {
    if (Build.VERSION.SDK_INT >= 26) {
      NotificationChannel ch = new NotificationChannel(KANAL, "Pembuatan video", NotificationManager.IMPORTANCE_LOW);
      ch.setDescription("Progres pembuatan video AI");
      ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).createNotificationChannel(ch);
    }
  }

  private Notification notif(String judul, int p, String teks) {
    Intent buka = new Intent(this, layarTujuan).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
    PendingIntent pi = PendingIntent.getActivity(this, 0, buka, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    Intent batal = new Intent(this, VideoAiService.class).setAction(AKSI_BATAL);
    PendingIntent pb = PendingIntent.getService(this, 1, batal, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, KANAL) : new Notification.Builder(this);
    // Tampilan ringkas hanya memperlihatkan judul dan batang progres, jadi persen dan kegiatan yang sedang berjalan ditaruh di judul.
    String kegiatan = (teks == null || teks.trim().isEmpty()) ? "Memulai..." : teks.trim();
    String persen = p > 0 ? Math.min(100, p) + "%" : "";
    b.setSmallIcon(android.R.drawable.stat_sys_upload)
        .setContentTitle(persen.isEmpty() ? kegiatan : persen + " · " + kegiatan)
        .setContentText(judul)
        .setSubText(persen.isEmpty() ? null : persen)
        .setStyle(new Notification.BigTextStyle().bigText(judul + "\n" + kegiatan + (persen.isEmpty() ? "" : "  (" + persen + ")")))
        .setContentIntent(pi)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setProgress(100, Math.max(0, Math.min(100, p)), p <= 0);
    if (Build.VERSION.SDK_INT >= 23) {
      b.addAction(new Notification.Action.Builder(Icon.createWithResource(this, android.R.drawable.ic_menu_close_clear_cancel), "Batal", pb).build());
    }
    return b.build();
  }
}
