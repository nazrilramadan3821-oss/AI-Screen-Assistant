package com.nazril.asisten;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.webkit.JavascriptInterface;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.Collator;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

/**
 * Jembatan JS ke fitur jendela mengambang. Didaftarkan di MainActivity sebagai "Jendela":
 *
 *     webView.addJavascriptInterface(new FloatingBridge(this), "Jendela");
 *
 * Semua metode dipanggil dari thread JavaBridge, jadi pekerjaan UI dipindah ke thread utama.
 */
public class FloatingBridge {

    private final Context ctx;
    private final Handler utama = new Handler(Looper.getMainLooper());

    public FloatingBridge(Context c) {
        this.ctx = c.getApplicationContext();
    }

    /** JSON: {"overlay":bool,"freeform":bool,"sdk":int,"jumlah":int} */
    @JavascriptInterface
    public String status() {
        try {
            JSONObject o = new JSONObject();
            o.put("overlay", Settings.canDrawOverlays(ctx));
            o.put("freeform", FloatingAppLauncher.freeformDidukung(ctx));
            o.put("sdk", Build.VERSION.SDK_INT);
            o.put("jumlah", FloatingWindowService.jumlahAktif);
            return o.toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    /** Membuka layar pengaturan "Tampil di atas aplikasi lain" untuk aplikasi ini. */
    @JavascriptInterface
    public void mintaIzinOverlay() {
        utama.post(new Runnable() {
            @Override
            public void run() {
                Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:" + ctx.getPackageName()))
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try {
                    ctx.startActivity(i);
                } catch (Exception ignored) {
                }
            }
        });
    }

    /**
     * Buka halaman web sebagai jendela mengambang.
     * @return "ok", "izin" (izin overlay belum ada), atau "url" (alamat tidak valid)
     */
    @JavascriptInterface
    public String bukaWeb(String url, String judul, boolean desktop) {
        final String bersih = FloatingWindowService.bersihkanUrl(url);
        if (bersih == null) return "url";
        if (!Settings.canDrawOverlays(ctx)) return "izin";
        final String j = judul;
        final boolean d = desktop;
        utama.post(new Runnable() {
            @Override
            public void run() {
                FloatingWindowService.buka(ctx, bersih, j, d);
            }
        });
        return "ok";
    }

    /**
     * Pratinjau HTML di jendela mengambang yang tidak punya jembatan JS (aman untuk kode dari AI).
     * @return "ok", "izin", atau "besar" (lebih dari 1,5 juta karakter)
     */
    @JavascriptInterface
    public String bukaHtml(String html, String judul) {
        if (html == null || html.isEmpty() || html.length() > 1500000) return "besar";
        if (!Settings.canDrawOverlays(ctx)) return "izin";
        final String h = html;
        final String j = (judul == null || judul.trim().isEmpty()) ? "Pratinjau" : judul;
        utama.post(new Runnable() {
            @Override
            public void run() {
                FloatingWindowService.bukaHtml(ctx, h, j);
            }
        });
        return "ok";
    }

    /** JSON array berisi galat JavaScript yang tercatat di jendela pratinjau terakhir. */
    @JavascriptInterface
    public String galatPratinjau() {
        JSONArray arr = new JSONArray();
        synchronized (FloatingWindowService.galatPratinjau) {
            for (String g : FloatingWindowService.galatPratinjau) arr.put(g);
        }
        return arr.toString();
    }

    /** JSON: [{"p":"com.whatsapp","n":"WhatsApp"}, ...] aplikasi dengan layar peluncur, terurut nama. */
    @JavascriptInterface
    public String daftarAplikasi() {
        try {
            PackageManager pm = ctx.getPackageManager();
            Intent q = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
            List<ResolveInfo> hasil = pm.queryIntentActivities(q, 0);
            final List<String[]> baris = new ArrayList<>();
            java.util.Set<String> sudah = new java.util.HashSet<>();
            for (ResolveInfo r : hasil) {
                String p = r.activityInfo.packageName;
                if (p.equals(ctx.getPackageName()) || !sudah.add(p)) continue;
                baris.add(new String[]{p, String.valueOf(r.loadLabel(pm))});
            }
            final Collator col = Collator.getInstance(Locale.getDefault());
            Collections.sort(baris, new Comparator<String[]>() {
                @Override
                public int compare(String[] a, String[] b) {
                    return col.compare(a[1], b[1]);
                }
            });
            JSONArray arr = new JSONArray();
            for (String[] b : baris) {
                arr.put(new JSONObject().put("p", b[0]).put("n", b[1]));
            }
            return arr.toString();
        } catch (Exception e) {
            return "[]";
        }
    }

    /**
     * Buka aplikasi terpasang. Mengembalikan "mengambang", "penuh", atau "gagal"
     * (lihat FloatingAppLauncher).
     */
    @JavascriptInterface
    public String bukaAplikasi(String paket) {
        return FloatingAppLauncher.buka(ctx, paket);
    }

    @JavascriptInterface
    public void tutupSemua() {
        utama.post(new Runnable() {
            @Override
            public void run() {
                FloatingWindowService.tutupSemua(ctx);
            }
        });
    }
}
