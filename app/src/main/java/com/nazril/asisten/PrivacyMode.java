package com.nazril.asisten;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.TreeMap;
import org.json.JSONArray;
import org.json.JSONObject;

/** Mode Privasi: aplikasi dalam daftar ini TIDAK dibaca/ditangkap layarnya oleh AI. */
public final class PrivacyMode {
    private static final String PREF = "niko_privasi";
    private static final String KEY = "diblokir";

    // Aplikasi sensitif yang diblokir secara bawaan (bisa diubah pengguna).
    private static final String[] BAWAAN = {
        "com.whatsapp", "org.telegram.messenger",
        "com.bca.mobile", "id.co.bri.brimo", "com.bankmandiri.livin",
        "com.android.settings", "com.google.android.apps.authenticator2"
    };

    private PrivacyMode() {}

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREF, Context.MODE_PRIVATE);
    }

    public static Set<String> semua(Context c) {
        Set<String> s = prefs(c).getStringSet(KEY, null);
        return s != null ? new HashSet<>(s) : new HashSet<>(Arrays.asList(BAWAAN));
    }

    public static boolean diblokir(Context c, String pkg) {
        return pkg != null && !pkg.isEmpty() && semua(c).contains(pkg.toLowerCase());
    }

    public static void set(Context c, String pkg, boolean blok) {
        Set<String> s = semua(c);
        if (blok) s.add(pkg); else s.remove(pkg);
        prefs(c).edit().putStringSet(KEY, s).apply();
    }

    /** JSON: [{"p":"com.whatsapp","n":"WhatsApp","b":true}, ...] untuk semua aplikasi yang punya ikon peluncur. */
    public static String daftarJson(Context c) {
        try {
            PackageManager pm = c.getPackageManager();
            Intent q = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
            List<ResolveInfo> rs = pm.queryIntentActivities(q, 0);
            Set<String> blok = semua(c);
            TreeMap<String, JSONObject> urut = new TreeMap<>();
            for (ResolveInfo r : rs) {
                String pkg = r.activityInfo.packageName;
                if (pkg.equals(c.getPackageName())) continue;
                String nama = String.valueOf(r.loadLabel(pm));
                JSONObject o = new JSONObject();
                o.put("p", pkg); o.put("n", nama); o.put("b", blok.contains(pkg));
                urut.put(nama.toLowerCase() + "|" + pkg, o);
            }
            JSONArray a = new JSONArray();
            for (JSONObject o : urut.values()) a.put(o);
            return a.toString();
        } catch (Exception e) { return "[]"; }
    }
}
