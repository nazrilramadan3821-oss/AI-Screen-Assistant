package com.nazril.asisten;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.webkit.JavascriptInterface;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * Jembatan JS untuk menyimpan berkas hasil Mode Programmer sebagai ZIP di folder Download.
 * Didaftarkan di MainActivity sebagai "Zip":
 *
 *     webView.addJavascriptInterface(new ZipBridge(MainActivity.this), "Zip");
 */
public class ZipBridge {

    private final Context ctx;

    public ZipBridge(Context c) {
        this.ctx = c.getApplicationContext();
    }

    /**
     * @param namaZip nama yang diinginkan (dibersihkan otomatis)
     * @param json    [{"p":"src/Main.java","c":"isi file"}, ...]
     * @return JSON {"ok":true,"nama":"...","uri":"content://..."} atau {"ok":false,"pesan":"..."}
     */
    @JavascriptInterface
    public String simpan(String namaZip, String json) {
        try {
            JSONArray arr = new JSONArray(json);
            List<String[]> berkas = new ArrayList<>();
            for (int i = 0; i < arr.length() && i <= ZipUtil.MAKS_FILE; i++) {
                JSONObject o = arr.getJSONObject(i);
                berkas.add(new String[]{o.optString("p", ""), o.optString("c", "")});
            }
            byte[] zip = ZipUtil.buat(berkas);
            String nama = ZipUtil.bersihkanNamaZip(namaZip);
            return tulisKeDownload(nama, zip);
        } catch (IllegalArgumentException e) {
            return gagal(e.getMessage());
        } catch (Exception e) {
            return gagal("Gagal membuat ZIP.");
        }
    }

    /** Membuka lembar bagikan untuk ZIP yang baru disimpan (uri dari hasil simpan). */
    @JavascriptInterface
    public boolean bagikan(String uri) {
        try {
            // Hanya berkas yang dibuat lewat MediaStore oleh aplikasi ini.
            if (uri == null || !uri.startsWith("content://media/")) return false;
            Intent kirim = new Intent(Intent.ACTION_SEND)
                    .setType("application/zip")
                    .putExtra(Intent.EXTRA_STREAM, Uri.parse(uri))
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent pilih = Intent.createChooser(kirim, "Bagikan ZIP")
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(pilih);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private String tulisKeDownload(String nama, byte[] data) throws Exception {
        if (Build.VERSION.SDK_INT >= 29) {
            ContentResolver cr = ctx.getContentResolver();
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, nama);
            v.put(MediaStore.MediaColumns.MIME_TYPE, "application/zip");
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            v.put(MediaStore.MediaColumns.IS_PENDING, 1);
            Uri uri = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
            if (uri == null) return gagal("Tidak bisa membuat berkas di Download.");
            try (OutputStream os = cr.openOutputStream(uri)) {
                if (os == null) throw new java.io.IOException("stream null");
                os.write(data);
            } catch (Exception e) {
                cr.delete(uri, null, null);
                throw e;
            }
            ContentValues selesai = new ContentValues();
            selesai.put(MediaStore.MediaColumns.IS_PENDING, 0);
            cr.update(uri, selesai, null, null);
            String namaAsli = nama; // Android menambah " (1)" sendiri kalau nama sudah dipakai
            try (Cursor c = cr.query(uri, new String[]{MediaStore.MediaColumns.DISPLAY_NAME}, null, null, null)) {
                if (c != null && c.moveToFirst()) namaAsli = c.getString(0);
            } catch (Exception ignored) {
            }
            return sukses(namaAsli, uri.toString());
        }
        // Android 9 ke bawah: tulis langsung ke folder Download (butuh WRITE_EXTERNAL_STORAGE).
        File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
        if (!dir.exists() && !dir.mkdirs()) return gagal("Folder Download tidak bisa dibuka.");
        File f = new File(dir, nama);
        String dasar = nama.substring(0, nama.length() - 4);
        for (int i = 1; f.exists() && i < 1000; i++) f = new File(dir, dasar + " (" + i + ").zip");
        try (FileOutputStream fo = new FileOutputStream(f)) {
            fo.write(data);
        }
        return sukses(f.getName(), "");
    }

    private static String sukses(String nama, String uri) {
        try {
            return new JSONObject().put("ok", true).put("nama", nama).put("uri", uri).toString();
        } catch (Exception e) {
            return "{\"ok\":true}";
        }
    }

    private static String gagal(String pesan) {
        try {
            return new JSONObject().put("ok", false).put("pesan", pesan == null ? "Gagal." : pesan).toString();
        } catch (Exception e) {
            return "{\"ok\":false}";
        }
    }
}
