package com.nazril.asisten;

import android.app.Notification;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.LinkedList;

/**
 * Membaca notifikasi yang masuk (hanya setelah pengguna memberi izin di Setelan Android).
 * Isinya disimpan di memori saja (maksimal 30, maksimal 6 jam), tidak ditulis ke penyimpanan
 * dan tidak dikirim ke mana pun sampai pengguna sendiri menekan tombol ringkas atau balasan di aplikasi.
 */
public class NotifListener extends NotificationListenerService {
    private static final int MAKS = 30;
    private static final long UMUR = 6L * 60 * 60 * 1000;
    private static final LinkedList<String[]> DAFTAR = new LinkedList<>(); // kunci, aplikasi, judul, teks, waktu, pesan

    private void catat(StatusBarNotification sbn) {
        try {
            if (sbn == null || getPackageName().equals(sbn.getPackageName())) return;
            Notification n = sbn.getNotification();
            if (n == null) return;
            if ((n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
            if ((n.flags & Notification.FLAG_ONGOING_EVENT) != 0) return;
            Bundle e = n.extras;
            if (e == null) return;
            CharSequence j = e.getCharSequence(Notification.EXTRA_TITLE);
            CharSequence t = e.getCharSequence(Notification.EXTRA_TEXT);
            CharSequence big = e.getCharSequence(Notification.EXTRA_BIG_TEXT);
            String isi = big != null && big.length() > 0 ? big.toString() : (t == null ? "" : t.toString());
            String judul = j == null ? "" : j.toString();
            if (judul.isEmpty() && isi.isEmpty()) return;
            String app = sbn.getPackageName();
            try {
                PackageManager pm = getPackageManager();
                app = pm.getApplicationLabel(pm.getApplicationInfo(sbn.getPackageName(), 0)).toString();
            } catch (Exception ignore) {}
            boolean pesan = Notification.CATEGORY_MESSAGE.equals(n.category);
            String[] baris = { sbn.getKey(), app, cut(judul, 120), cut(isi, 400), String.valueOf(sbn.getPostTime()), pesan ? "1" : "0" };
            synchronized (DAFTAR) {
                for (int i = DAFTAR.size() - 1; i >= 0; i--) if (DAFTAR.get(i)[0].equals(baris[0])) DAFTAR.remove(i);
                DAFTAR.addFirst(baris);
                while (DAFTAR.size() > MAKS) DAFTAR.removeLast();
            }
        } catch (Exception ignore) {}
    }

    private static String cut(String s, int n) { return s.length() > n ? s.substring(0, n) : s; }

    @Override public void onListenerConnected() {
        try {
            StatusBarNotification[] a = getActiveNotifications();
            if (a != null) for (StatusBarNotification s : a) catat(s);
        } catch (Exception ignore) {}
    }

    @Override public void onNotificationPosted(StatusBarNotification sbn) { catat(sbn); }

    /** Daftar notifikasi terbaru sebagai JSON: [{app, judul, teks, waktu, pesan}] */
    public static String json() {
        JSONArray a = new JSONArray();
        long batas = System.currentTimeMillis() - UMUR;
        synchronized (DAFTAR) {
            for (String[] b : DAFTAR) {
                long w = 0;
                try { w = Long.parseLong(b[4]); } catch (Exception ignore) {}
                if (w < batas) continue;
                try {
                    a.put(new JSONObject().put("app", b[1]).put("judul", b[2]).put("teks", b[3]).put("waktu", w).put("pesan", "1".equals(b[5])));
                } catch (Exception ignore) {}
            }
        }
        return a.toString();
    }
}
