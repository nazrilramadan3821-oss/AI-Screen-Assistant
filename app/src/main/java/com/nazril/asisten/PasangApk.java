package com.nazril.asisten;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInstaller;
import android.os.Build;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Proxy;
import java.net.URL;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Mengunduh APK game di dalam aplikasi lalu menyerahkannya ke pemasang Android. Tidak memakai DownloadManager
 * karena pengunduh sistem tidak ikut jalur cadangan DNS (DoH) sehingga gagal di sebagian operator.
 */
final class PasangApk {
    interface Kabar { void ubah(String teks, int persen, boolean galat); }

    private static final String AKSI = ".PASANG_APK";
    private static final AtomicBoolean SIBUK = new AtomicBoolean();
    private static BroadcastReceiver penerima;

    private PasangApk() {}

    static void mulai(Activity act, String link, Kabar k) {
        if (!SIBUK.compareAndSet(false, true)) return;   // unduhan sebelumnya masih jalan
        new Thread(() -> {
            File f = new File(act.getCacheDir(), "game-pasang.apk");
            try {
                try {
                    unduh(link, f, Proxy.NO_PROXY, k);
                } catch (IOException pertama) {
                    int port = NikoJaringan.portProxy();
                    if (port <= 0) throw pertama;
                    k.ubah("Mencoba jalur cadangan DNS...", 0, false);
                    unduh(link, f, new Proxy(Proxy.Type.HTTP, new InetSocketAddress(
                            InetAddress.getByAddress(new byte[]{127, 0, 0, 1}), port)), k);
                }
                k.ubah("Unduhan selesai. Ketuk \"Instal\" di layar pemasang.", 100, false);
                pasang(act, f, k);
            } catch (Exception e) {
                k.ubah("Unduhan gagal: " + e.getClass().getSimpleName() + " " + e.getMessage(), 0, true);
            } finally {
                f.delete();
                SIBUK.set(false);
            }
        }).start();
    }

    private static void unduh(String link, File f, Proxy p, Kabar k) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(link).openConnection(p);
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        try {
            int kode = c.getResponseCode();
            if (kode != 200) throw new IOException("server menjawab " + kode);
            long total = c.getContentLengthLong(), ada = 0;
            int lalu = -1;
            try (InputStream in = c.getInputStream(); OutputStream o = new FileOutputStream(f)) {
                byte[] b = new byte[32768];
                int n;
                while ((n = in.read(b)) > 0) {
                    o.write(b, 0, n);
                    ada += n;
                    int persen = total > 0 ? (int) (ada * 100 / total) : 0;
                    if (persen != lalu) { lalu = persen; k.ubah("Mengunduh APK...", persen, false); }
                }
            }
            if (total > 0 && ada != total) throw new IOException("unduhan terputus");
        } finally {
            c.disconnect();
        }
    }

    private static void pasang(Activity act, File f, Kabar k) throws IOException {
        Context c = act.getApplicationContext();
        String aksi = c.getPackageName() + AKSI;
        if (penerima != null) c.unregisterReceiver(penerima);
        penerima = new BroadcastReceiver() {
            @Override public void onReceive(Context x, Intent i) {
                int status = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
                if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                    try { act.startActivity((Intent) i.getParcelableExtra(Intent.EXTRA_INTENT)); }
                    catch (Exception e) { k.ubah("Pemasang tidak bisa dibuka: " + e.getMessage(), 100, true); }
                } else if (status == PackageInstaller.STATUS_SUCCESS) {
                    k.ubah("Terpasang. Cari ikon gamenya di layar HP.", 100, false);
                } else if (status != PackageInstaller.STATUS_FAILURE_ABORTED) {
                    String kenapa = status == PackageInstaller.STATUS_FAILURE_CONFLICT
                            ? "bentrok dengan versi lama. Hapus dulu game lamanya, lalu pasang lagi."
                            : String.valueOf(i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE));
                    k.ubah("Gagal memasang: " + kenapa, 100, true);
                } else {
                    k.ubah("Pemasangan dibatalkan.", 100, true);
                }
            }
        };
        if (Build.VERSION.SDK_INT >= 33) c.registerReceiver(penerima, new IntentFilter(aksi), Context.RECEIVER_NOT_EXPORTED);
        else c.registerReceiver(penerima, new IntentFilter(aksi));

        PackageInstaller pi = c.getPackageManager().getPackageInstaller();
        int id = pi.createSession(new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL));
        try (PackageInstaller.Session s = pi.openSession(id)) {
            try (InputStream in = new FileInputStream(f); OutputStream o = s.openWrite("game.apk", 0, f.length())) {
                byte[] b = new byte[65536];
                int n;
                while ((n = in.read(b)) > 0) o.write(b, 0, n);
                s.fsync(o);
            }
            int bendera = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            s.commit(PendingIntent.getBroadcast(c, id, new Intent(aksi).setPackage(c.getPackageName()), bendera).getIntentSender());
        }
    }
}
