package com.nazril.asisten;

import android.content.Context;
import android.content.Intent;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.lang.ref.WeakReference;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Jembatan JS untuk memilih berkas (ZIP proyek atau berkas kode) dan menyerahkan isinya ke halaman.
 * Didaftarkan di MainActivity sebagai "Berkas":
 *
 *     webView.addJavascriptInterface(new BerkasBridge(MainActivity.this, webView), "Berkas");
 *
 * Alurnya: JS memanggil pilih() -> BerkasPilihActivity membuka pemilih sistem -> isi berkas
 * disimpan di memori -> JS diberi tahu lewat window.nikoBerkasSiap(json) -> JS mengambil isinya
 * per potongan lewat potong() lalu memanggil lepas().
 */
public class BerkasBridge {

    static final int MAKS_BERKAS = 5 * 1024 * 1024;   // per berkas
    static final int MAKS_TOTAL = 15 * 1024 * 1024;   // sekali pilih
    private static final int POTONG = 192 * 1024;

    private static final Map<String, byte[]> ISI = new ConcurrentHashMap<>();
    private static volatile WeakReference<WebView> web = new WeakReference<>(null);

    private final Context ctx;

    public BerkasBridge(Context c, WebView w) {
        this.ctx = c;
        web = new WeakReference<>(w);
    }

    /** Membuka pemilih berkas. Hasilnya datang lewat window.nikoBerkasSiap(json). */
    @JavascriptInterface
    public void pilih() {
        try {
            ctx.startActivity(new Intent(ctx, BerkasPilihActivity.class)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception e) {
            beritahu(null, "Tidak bisa membuka pemilih berkas.");
        }
    }

    /** Potongan ke-indeks (192 KB mentah) dalam Base64; string kosong kalau sudah habis. */
    @JavascriptInterface
    public String potong(String id, int indeks) {
        byte[] d = ISI.get(id);
        if (d == null || indeks < 0) return "";
        long dari = (long) indeks * POTONG;
        if (dari >= d.length) return "";
        int mulai = (int) dari;
        int panjang = Math.min(POTONG, d.length - mulai);
        return Base64.encodeToString(d, mulai, panjang, Base64.NO_WRAP);
    }

    @JavascriptInterface
    public void lepas(String id) {
        ISI.remove(id);
    }

    // ---------------------------------------------------------------- dipakai BerkasPilihActivity

    static String simpan(byte[] data) {
        String id = java.util.UUID.randomUUID().toString();
        ISI.put(id, data);
        return id;
    }

    /** Kirim daftar berkas (id, nama, ukuran) ke halaman. berkas boleh null kalau hanya ada pesan. */
    static void beritahu(List<String[]> berkas, String pesan) {
        try {
            JSONArray arr = new JSONArray();
            if (berkas != null) {
                for (String[] b : berkas) {
                    arr.put(new JSONObject().put("id", b[0]).put("nama", b[1]).put("ukuran", Long.parseLong(b[2])));
                }
            }
            final String json = new JSONObject().put("berkas", arr).put("pesan", pesan == null ? "" : pesan).toString();
            final WebView w = web.get();
            if (w == null) return;
            // JSON adalah literal JS yang sah; disisipkan sebagai argumen fungsi.
            w.post(new Runnable() {
                @Override
                public void run() {
                    w.evaluateJavascript("window.nikoBerkasSiap&&window.nikoBerkasSiap(" + JSONObject.quote(json) + ")", null);
                }
            });
        } catch (Exception ignored) {
        }
    }
}
