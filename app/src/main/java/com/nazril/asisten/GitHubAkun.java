package com.nazril.asisten;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Token GitHub milik pengguna (dienkripsi Android Keystore) dan panggilan ke api.github.com. Token tidak pernah dicatat ke log. */
final class GitHubAkun {
    private GitHubAkun() {}
    private static final String ALIAS = "niko_github";

    private static SharedPreferences sp(Context c) { return c.getSharedPreferences("github", Context.MODE_PRIVATE); }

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

    static void simpan(Context c, String token) throws Exception {
        Cipher x = Cipher.getInstance("AES/GCM/NoPadding");
        x.init(Cipher.ENCRYPT_MODE, kunci());
        String v = Base64.encodeToString(x.getIV(), Base64.NO_WRAP) + ":"
            + Base64.encodeToString(x.doFinal(token.getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP);
        sp(c).edit().putString("t", v).apply();
    }

    static String token(Context c) {
        try {
            String v = sp(c).getString("t", null);
            if (v == null) return null;
            String[] p = v.split(":");
            Cipher x = Cipher.getInstance("AES/GCM/NoPadding");
            x.init(Cipher.DECRYPT_MODE, kunci(), new GCMParameterSpec(128, Base64.decode(p[0], Base64.NO_WRAP)));
            return new String(x.doFinal(Base64.decode(p[1], Base64.NO_WRAP)), StandardCharsets.UTF_8);
        } catch (Exception e) { return null; }
    }

    static void keluar(Context c) { sp(c).edit().clear().apply(); }

    /** path diawali "/". Mengembalikan isi respons; galat HTTP menjadi Exception dengan pesan yang bisa dibaca. */
    static String api(Context c, String metode, String path, JSONObject isi) throws Exception {
        String t = token(c);
        if (t == null) throw new Exception("Belum tersambung ke GitHub");
        HttpURLConnection h = (HttpURLConnection) new URL("https://api.github.com" + path).openConnection();
        try {
            h.setInstanceFollowRedirects(false);
            h.setRequestMethod(metode);
            h.setConnectTimeout(15000);
            h.setReadTimeout(30000);
            h.setRequestProperty("Authorization", "Bearer " + t);
            h.setRequestProperty("Accept", "application/vnd.github+json");
            h.setRequestProperty("X-GitHub-Api-Version", "2022-11-28");
            h.setRequestProperty("User-Agent", "AI-Screen-Assistant");
            if (isi != null) {
                h.setDoOutput(true);
                h.setRequestProperty("Content-Type", "application/json");
                try (OutputStream o = h.getOutputStream()) { o.write(isi.toString().getBytes(StandardCharsets.UTF_8)); }
            }
            int k = h.getResponseCode();
            String s = baca(k < 400 ? h.getInputStream() : h.getErrorStream());
            if (k >= 200 && k < 300) return "GET".equals(metode) && path.contains("/contents/") ? isiBesar(c, path, s) : s;
            String p = s;
            try { p = new JSONObject(s).optString("message", s); } catch (Exception e) {}
            if (k == 401) throw new Exception("Token salah atau kedaluwarsa (401)");
            if (k == 403 && path.contains("/actions/"))
                throw new Exception("403: Token tidak punya izin Actions/Workflow. Berikan Actions: Read and write pada fine-grained token untuk repo ini.");
            if (k == 403 && p.contains("not accessible by personal access token"))
                throw new Exception("Token belum punya izin yang cukup untuk langkah ini (" + metode + " " + path.split("\\?")[0] + ").\n\nBuka github.com > Settings > Developer settings > Fine-grained tokens > pilih token ini > Edit. Pastikan izin Repository ini Read and write: Contents, Pull requests, Administration, Pages. Actions cukup Read-only. Setelah disimpan, token yang sama langsung berlaku, tidak perlu ditempel ulang.");
            if (k == 403) throw new Exception("Token tidak punya izin untuk ini, atau kena batas GitHub (403): " + Pesan.indo(p));
            if (k == 404) throw new Exception("Tidak ditemukan atau token tidak diberi akses (404)");
            if (k == 409) throw new Exception("File sudah berubah di GitHub. Buka ulang filenya dulu (409)");
            throw new Exception("GitHub " + k + ": " + Pesan.indo(p));
        } finally { h.disconnect(); }
    }

    /** Log job Actions: GitHub membalas dengan pengalihan ke URL sementara, yang diunduh TANPA token. */
    static String log(Context c, String path) throws Exception {
        String t = token(c);
        if (t == null) throw new Exception("Belum tersambung ke GitHub");
        HttpURLConnection h = (HttpURLConnection) new URL("https://api.github.com" + path).openConnection();
        String ke;
        try {
            h.setInstanceFollowRedirects(false);
            h.setConnectTimeout(15000);
            h.setReadTimeout(30000);
            h.setRequestProperty("Authorization", "Bearer " + t);
            h.setRequestProperty("User-Agent", "AI-Screen-Assistant");
            int k = h.getResponseCode();
            if (k != 302) throw new Exception("Log build tidak bisa dibaca (" + k + ")");
            ke = h.getHeaderField("Location");
        } finally { h.disconnect(); }
        if (ke == null || !ke.startsWith("https://")) throw new Exception("Alamat log build tidak sah");
        HttpURLConnection u = (HttpURLConnection) new URL(ke).openConnection();
        try {
            u.setConnectTimeout(15000);
            u.setReadTimeout(30000);
            return baca(u.getInputStream());
        } finally { u.disconnect(); }
    }

    /** Mengunduh berkas biner dari GitHub (mis. zipball). Pengalihan ke codeload diikuti TANPA token. Maksimal 'batas' byte. */
    static byte[] unduh(Context c, String path, int batas) throws Exception {
        String t = token(c);
        if (t == null) throw new Exception("Belum tersambung ke GitHub");
        HttpURLConnection h = (HttpURLConnection) new URL("https://api.github.com" + path).openConnection();
        String ke;
        try {
            h.setInstanceFollowRedirects(false);
            h.setConnectTimeout(15000);
            h.setReadTimeout(30000);
            h.setRequestProperty("Authorization", "Bearer " + t);
            h.setRequestProperty("User-Agent", "AI-Screen-Assistant");
            int k = h.getResponseCode();
            if (k != 302) throw new Exception("Repo tidak bisa diunduh (" + k + ")");
            ke = h.getHeaderField("Location");
        } finally { h.disconnect(); }
        if (ke == null || !ke.startsWith("https://")) throw new Exception("Alamat unduhan tidak sah");
        HttpURLConnection u = (HttpURLConnection) new URL(ke).openConnection();
        try {
            u.setConnectTimeout(15000);
            u.setReadTimeout(60000);
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            try (InputStream is = u.getInputStream()) {
                byte[] b = new byte[16384];
                int n;
                while ((n = is.read(b)) > 0) {
                    bo.write(b, 0, n);
                    if (bo.size() > batas) throw new Exception("Repo terlalu besar untuk diterbitkan dari HP");
                }
            }
            return bo.toByteArray();
        } finally { u.disconnect(); }
    }

    /** API contents hanya menyertakan isi file sampai 1 MB. Di atas itu (sampai 100 MB) isinya diambil lewat API blob. */
    private static String isiBesar(Context c, String path, String s) throws Exception {
        if (!s.startsWith("{")) return s;   // daftar folder
        JSONObject f = new JSONObject(s);
        if (!"none".equals(f.optString("encoding"))) return s;
        String repo = path.substring(0, path.indexOf("/contents/"));
        JSONObject b = new JSONObject(api(c, "GET", repo + "/git/blobs/" + f.getString("sha"), null));
        return f.put("content", b.getString("content")).put("encoding", "base64").toString();
    }

    static String baca(InputStream is) throws Exception {
        if (is == null) return "";
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        byte[] b = new byte[16384];
        int n;
        while ((n = is.read(b)) > 0) bo.write(b, 0, n);
        return bo.toString("UTF-8");
    }
}
