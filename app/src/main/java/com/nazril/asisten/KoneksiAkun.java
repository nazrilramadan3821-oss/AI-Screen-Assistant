package com.nazril.asisten;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Token layanan web lain (Netlify, dst.) milik pengguna, dienkripsi Android Keystore. Token tidak pernah dicatat ke log. */
final class KoneksiAkun {
    private KoneksiAkun() {}
    private static final String ALIAS = "niko_koneksi";

    private static SharedPreferences sp(Context c) { return c.getSharedPreferences("koneksi", Context.MODE_PRIVATE); }

    private static SecretKey kunci() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(ALIAS)) return (SecretKey) ks.getKey(ALIAS, null);
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return g.generateKey();
    }

    static void simpan(Context c, String layanan, String token) throws Exception {
        Cipher x = Cipher.getInstance("AES/GCM/NoPadding");
        x.init(Cipher.ENCRYPT_MODE, kunci());
        String v = Base64.encodeToString(x.getIV(), Base64.NO_WRAP) + ":"
            + Base64.encodeToString(x.doFinal(token.getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP);
        sp(c).edit().putString("t_" + layanan, v).apply();
    }

    static String token(Context c, String layanan) {
        try {
            String v = sp(c).getString("t_" + layanan, null);
            if (v == null) return null;
            String[] p = v.split(":");
            Cipher x = Cipher.getInstance("AES/GCM/NoPadding");
            x.init(Cipher.DECRYPT_MODE, kunci(), new GCMParameterSpec(128, Base64.decode(p[0], Base64.NO_WRAP)));
            return new String(x.doFinal(Base64.decode(p[1], Base64.NO_WRAP)), StandardCharsets.UTF_8);
        } catch (Exception e) { return null; }
    }

    static boolean ada(Context c, String layanan) { return sp(c).contains("t_" + layanan); }

    static void putus(Context c, String layanan) {
        SharedPreferences.Editor e = sp(c).edit().remove("t_" + layanan).remove("nama_" + layanan);
        for (String k : sp(c).getAll().keySet()) if (k.startsWith("situs_" + layanan + "_")) e.remove(k);
        e.apply();
    }

    /** Data biasa yang bukan rahasia (nama akun, id situs). */
    static String ambil(Context c, String kunci) { return sp(c).getString(kunci, null); }
    static void taruh(Context c, String kunci, String nilai) { sp(c).edit().putString(kunci, nilai).apply(); }
}
