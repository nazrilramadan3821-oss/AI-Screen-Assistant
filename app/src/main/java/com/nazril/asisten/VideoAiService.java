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
  private static final Handler utama = new Handler(Looper.getMainLooper());

  /** Status yang bisa dibaca layar saat dibuka kembali. */
  public static volatile boolean berjalan = false;
  public static volatile int pct = 0;
  public static volatile String pesan = "";
  /** Hasil tugas terakhir yang belum dilihat layar (layar membaca lalu menurunkan flag lewat konsumsiHasil). */
  private static volatile boolean adaHasil = false;
  private static volatile boolean hasilOk = false;
  private static volatile String hasilPesan = "";

  public static void pasangPendengar(Pendengar p) { pendengar = p; }

  /** true jika ada hasil yang belum dibaca; mengisi ok/pesan lewat array dua elemen. */
  public static synchronized boolean konsumsiHasil(boolean[] ok, String[] msg) {
    if (!adaHasil) return false;
    adaHasil = false;
    ok[0] = hasilOk;
    msg[0] = hasilPesan;
    return true;
  }

  /** Memulai tugas; notifikasi membuka VideoAiActivity. */
  public static boolean mulai(Context c, String judul, Tugas t) { return mulai(c, judul, VideoAiActivity.class, t); }

  /** Memulai tugas. false jika masih ada tugas berjalan atau sistem menolak service latar depan. layar = layar yang dibuka saat notifikasi diketuk. */
  public static synchronized boolean mulai(Context c, String judul, Class<?> layar, Tugas t) {
    if (berjalan) return false;
    berjalan = true;
    pct = 0;
    pesan = judul;
    adaHasil = false;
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
    final String judul = judulTugas;
    new Thread(() -> {
      PowerManager.WakeLock wl = null;
      try {
        wl = ((PowerManager) getSystemService(Context.POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "videoai:render");
        wl.acquire(60L * 60L * 1000L);
      } catch (Throwable ignored) {}
      boolean ok = false;
      String hasil;
      try {
        hasil = t.jalankan((p, m) -> kemajuan(judul, p, m));
        ok = true;
      } catch (Throwable e) {
        String m = e.getMessage();
        hasil = "Gagal: " + (m == null ? e.getClass().getSimpleName() : m);
      } finally {
        try { if (wl != null && wl.isHeld()) wl.release(); } catch (Throwable ignored) {}
      }
      selesai(judul, ok, hasil);
    }, "VideoAiService").start();
    return START_NOT_STICKY;
  }

  private void kemajuan(String judul, final int p, final String m) {
    pct = p;
    pesan = m == null ? "" : m;
    final Pendengar l = pendengar;
    if (l != null) utama.post(() -> l.onKemajuan(p, pesan));
    long now = System.currentTimeMillis();
    if (now - terakhirNotif > 1000) {
      terakhirNotif = now;
      try { ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).notify(ID_PROSES, notif(judul, p, pesan)); }
      catch (Throwable ignored) {}
    }
  }

  private void selesai(String judul, final boolean ok, final String hasil) {
    synchronized (VideoAiService.class) {
      hasilOk = ok;
      hasilPesan = hasil;
      adaHasil = true;
      berjalan = false;
    }
    stopForeground(true);
    final Pendengar l = pendengar;
    if (l != null) {
      utama.post(() -> l.onSelesai(ok, hasil));
    } else {
      // layar sedang tidak terbuka: beri tahu lewat notifikasi
      try {
        Intent buka = new Intent(this, layarTujuan).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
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
    stopSelf();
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
    b.setSmallIcon(android.R.drawable.stat_sys_upload)
        .setContentTitle(judul)
        .setContentText(teks == null ? "" : teks)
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
