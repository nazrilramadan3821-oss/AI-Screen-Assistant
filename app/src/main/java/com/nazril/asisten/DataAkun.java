package com.nazril.asisten;

import android.content.Context;
import android.content.SharedPreferences;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;
import java.util.Map;
import java.util.Set;

/**
 * Memisahkan data tiap akun di satu HP. Saat akun berganti, data akun lama disimpan di berkas
 * tersendiri dan data akun baru dipasang kembali. Data yang sudah ada sebelum fitur ini
 * menjadi milik akun yang sedang masuk saat aplikasi pertama kali dibuka.
 */
final class DataAkun {
    private DataAkun() {}
    private static final String TAMU = "tamu";                 // belum masuk
    private static final String[] BERKAS = { "github", "koneksi", "gh_game" };
    private static final String[] KUNCI_P = { "nama", "riwayat_bola", "claude_key", "claude_model", "claude_on" };

    private static String uid() {
        try {
            FirebaseUser u = FirebaseAuth.getInstance().getCurrentUser();
            return u == null ? TAMU : u.getUid();
        } catch (Throwable e) { return null; }   // keadaan tidak diketahui: jangan pindahkan apa pun
    }

    private static SharedPreferences sp(Context c, String nama) {
        return c.getApplicationContext().getSharedPreferences(nama, Context.MODE_PRIVATE);
    }

    /** Token, repo, dan preferensi pribadi. */
    static synchronized void selaraskan(Context c) {
        String baru = uid();
        if (baru == null) return;
        SharedPreferences tanda = sp(c, "akun_data");
        String lama = tanda.getString("pemilik", null);
        if (baru.equals(lama) || (lama == null && TAMU.equals(baru))) return;
        if (lama != null) {
            for (String b : BERKAS) {
                salin(sp(c, b), sp(c, b + "@" + lama), null);
                salin(sp(c, b + "@" + baru), sp(c, b), null);
            }
            salin(sp(c, "p"), sp(c, "p@" + lama), KUNCI_P);
            salin(sp(c, "p@" + baru), sp(c, "p"), KUNCI_P);
        }
        tanda.edit().putString("pemilik", baru).commit();
    }

    /** Menyamakan isi tujuan dengan asal. kunci == null berarti seluruh berkas. */
    @SuppressWarnings("unchecked")
    private static void salin(SharedPreferences asal, SharedPreferences tujuan, String[] kunci) {
        SharedPreferences.Editor e = tujuan.edit();
        if (kunci == null) e.clear();
        else for (String k : kunci) e.remove(k);
        for (Map.Entry<String, ?> x : asal.getAll().entrySet()) {
            String k = x.getKey();
            if (kunci != null && !java.util.Arrays.asList(kunci).contains(k)) continue;
            Object v = x.getValue();
            if (v instanceof String) e.putString(k, (String) v);
            else if (v instanceof Boolean) e.putBoolean(k, (Boolean) v);
            else if (v instanceof Integer) e.putInt(k, (Integer) v);
            else if (v instanceof Long) e.putLong(k, (Long) v);
            else if (v instanceof Float) e.putFloat(k, (Float) v);
            else if (v instanceof Set) e.putStringSet(k, (Set<String>) v);
        }
        e.commit();
    }

    /**
     * Data halaman (chat, sematan, ingatan, tugas, dll). isi = seluruh localStorage sekarang (JSON).
     * Mengembalikan isi milik akun yang baru masuk kalau akun berganti, atau "" kalau tidak berubah.
     */
    static synchronized String tukarWeb(Context c, String isi) {
        String baru = uid();
        if (baru == null || isi == null) return "";
        SharedPreferences tanda = sp(c, "akun_data");
        String lama = tanda.getString("pemilik_web", null);
        if (baru.equals(lama) || (lama == null && TAMU.equals(baru))) return "";
        SharedPreferences.Editor e = tanda.edit().putString("pemilik_web", baru);
        if (lama == null) { e.commit(); return ""; }
        if (!e.putString("web@" + lama, isi).commit()) return "";
        return tanda.getString("web@" + baru, "{}");
    }
}
