package com.nazril.asisten;

import android.app.ActivityOptions;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Rect;
import android.os.Build;
import android.provider.Settings;
import android.util.DisplayMetrics;

/**
 * Membuka aplikasi lain (WhatsApp, Telegram, dll.) sebagai jendela mengambang SUNGGUHAN.
 *
 * Android tidak punya API publik "buka aplikasi ini di jendela kecil". Yang tersedia hanya
 * ActivityOptions.setLaunchBounds(), dan itu hanya dihormati kalau perangkat mendukung
 * mode freeform (Android 7+). Karena itu ada tiga tingkat, dari yang terbaik:
 *
 *  1. MENGAMBANG: perangkat mendukung freeform, aplikasi muncul di jendela berukuran bounds.
 *  2. SPLIT: layar sedang dalam mode layar terpisah, aplikasi dibuka di sisi sebelahnya.
 *  3. PENUH: aplikasi dibuka biasa (layar penuh). Untuk kasus ini pakai FloatingWindowService
 *     (jendela web) sebagai gantinya.
 *
 * Aplikasi tujuan harus resizable. Aplikasi yang menolak diubah ukurannya akan tetap penuh.
 */
public final class FloatingAppLauncher {

    public static final String MENGAMBANG = "mengambang";
    public static final String SPLIT = "split";
    public static final String PENUH = "penuh";
    public static final String GAGAL = "gagal";

    private FloatingAppLauncher() {
    }

    /**
     * True kalau perangkat menyatakan mendukung freeform, atau pengguna menyalakan
     * "Aktifkan jendela freeform" di Opsi Pengembang.
     */
    public static boolean freeformDidukung(Context c) {
        if (Build.VERSION.SDK_INT < 24) return false;
        if (c.getPackageManager().hasSystemFeature("android.software.freeform_window_management")) {
            return true;
        }
        try {
            return Settings.Global.getInt(c.getContentResolver(), "enable_freeform_support", 0) == 1;
        } catch (Exception e) {
            return false;
        }
    }

    /** Membuka paket dan mengembalikan salah satu konstanta di atas. */
    public static String buka(Context c, String paket) {
        if (paket == null || paket.equals(c.getPackageName())) return GAGAL;
        PackageManager pm = c.getPackageManager();
        Intent li = pm.getLaunchIntentForPackage(paket);
        if (li == null) return GAGAL; // tidak terpasang atau tidak punya layar peluncur

        li.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            if (freeformDidukung(c)) {
                ActivityOptions o = ActivityOptions.makeBasic();
                o.setLaunchBounds(batasDefault(c));
                c.startActivity(li, o.toBundle());
                return MENGAMBANG;
            }
            if (Build.VERSION.SDK_INT >= 24) {
                // Hanya berpengaruh kalau layar sudah dalam mode layar terpisah.
                li.addFlags(Intent.FLAG_ACTIVITY_LAUNCH_ADJACENT);
            }
            c.startActivity(li);
            return PENUH; // bisa jadi SPLIT kalau sistem menerapkan LAUNCH_ADJACENT; tidak bisa dipastikan
        } catch (Exception e) {
            return GAGAL;
        }
    }

    /** Jendela di tengah-atas layar: lebar 85%, tinggi 60%. */
    private static Rect batasDefault(Context c) {
        DisplayMetrics dm = c.getResources().getDisplayMetrics();
        int w = (int) (dm.widthPixels * 0.85f);
        int h = (int) (dm.heightPixels * 0.60f);
        int kiri = (dm.widthPixels - w) / 2;
        int atas = (int) (dm.heightPixels * 0.08f);
        return new Rect(kiri, atas, kiri + w, atas + h);
    }
}
