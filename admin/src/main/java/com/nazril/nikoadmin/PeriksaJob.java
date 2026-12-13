package com.nazril.nikoadmin;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashSet;
import java.util.Set;

/**
 * Memeriksa server secara berkala (sekitar tiap 15 menit, batas terkecil Android untuk tugas berkala)
 * dan memunculkan notifikasi bila ada pengguna baru berstatus "menunggu" yang belum pernah dilihat.
 */
public class PeriksaJob extends JobService {

  static final String SERVER = "https://niko-gemini.nazril-niko.workers.dev";
  static final String KANAL = "menunggu";
  static final int ID_JOB = 4107;
  static final int ID_NOTIF = 4108;
  static final String PREF = "admin";
  static final String KUNCI = "kunci";
  static final String DILIHAT = "dilihat";

  public static void jadwalkan(Context c) {
    JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
    if (js == null) return;
    for (JobInfo j : js.getAllPendingJobs()) if (j.getId() == ID_JOB) return; // sudah terjadwal
    js.schedule(new JobInfo.Builder(ID_JOB, new ComponentName(c, PeriksaJob.class))
        .setPeriodic(15 * 60 * 1000L)
        .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
        .setPersisted(true)
        .build());
  }

  public static void batalkan(Context c) {
    JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
    if (js != null) js.cancel(ID_JOB);
    NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
    if (nm != null) nm.cancel(ID_NOTIF);
  }

  /** Dipanggil saat admin sudah melihat daftar: semua yang menunggu dianggap sudah dilihat. */
  public static void tandaiDilihat(Context c, Set<String> menunggu) {
    c.getSharedPreferences(PREF, Context.MODE_PRIVATE).edit().putStringSet(DILIHAT, new HashSet<>(menunggu)).apply();
    NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
    if (nm != null) nm.cancel(ID_NOTIF);
  }

  @Override public boolean onStartJob(final JobParameters p) {
    new Thread(() -> {
      try { periksa(); } catch (Exception ignored) {}
      jobFinished(p, false);
    }).start();
    return true;
  }

  @Override public boolean onStopJob(JobParameters p) { return true; }

  private void periksa() throws Exception {
    SharedPreferences pref = getSharedPreferences(PREF, Context.MODE_PRIVATE);
    String kunci = pref.getString(KUNCI, "");
    if (kunci.isEmpty()) return;

    HttpURLConnection c = (HttpURLConnection) new URL(SERVER + "/api/admin/users").openConnection();
    c.setConnectTimeout(15000);
    c.setReadTimeout(30000);
    c.setRequestProperty("X-Admin-Key", kunci);
    if (c.getResponseCode() != 200) { c.disconnect(); return; }
    ByteArrayOutputStream bo = new ByteArrayOutputStream();
    InputStream in = c.getInputStream();
    byte[] buf = new byte[4096];
    int n;
    while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
    in.close();
    c.disconnect();

    JSONArray users = new JSONObject(bo.toString("UTF-8")).optJSONArray("users");
    Set<String> menunggu = new HashSet<>();
    Set<String> dilihat = new HashSet<>(pref.getStringSet(DILIHAT, new HashSet<String>()));
    int baru = 0;
    String contoh = "";
    if (users != null) {
      for (int i = 0; i < users.length(); i++) {
        JSONObject u = users.optJSONObject(i);
        if (u == null || !"menunggu".equals(u.optString("status"))) continue;
        String uid = u.optString("uid");
        menunggu.add(uid);
        if (!dilihat.contains(uid)) {
          baru++;
          if (contoh.isEmpty()) contoh = u.optString("email");
          Riwayat.tambah(this, Riwayat.BARU, u.optString("email", uid));
        }
      }
    }
    if (baru == 0) return;

    // Catat supaya tidak diberitahu dua kali; yang sudah tidak menunggu ikut dibuang dari catatan.
    pref.edit().putStringSet(DILIHAT, menunggu).apply();
    if (pref.getBoolean("notif", true)) tampilkan(baru, contoh);
  }

  private void tampilkan(int baru, String contoh) {
    NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
    if (nm == null) return;
    nm.createNotificationChannel(new NotificationChannel(KANAL, "Pengguna menunggu", NotificationManager.IMPORTANCE_DEFAULT));
    PendingIntent buka = PendingIntent.getActivity(this, 0, new Intent(this, AdminActivity.class),
        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    String judul = baru == 1 ? "1 pengguna baru menunggu persetujuan" : baru + " pengguna baru menunggu persetujuan";
    Notification nt = new Notification.Builder(this, KANAL)
        .setSmallIcon(android.R.drawable.ic_dialog_info)
        .setContentTitle(judul)
        .setContentText(baru == 1 ? contoh : contoh + " dan lainnya")
        .setContentIntent(buka)
        .setAutoCancel(true)
        .build();
    nm.notify(ID_NOTIF, nt);
  }
}
