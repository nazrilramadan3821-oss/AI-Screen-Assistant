package com.nazril.asisten;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;

import com.k2fsa.sherpa.onnx.GeneratedAudio;
import com.k2fsa.sherpa.onnx.OfflineTts;
import com.k2fsa.sherpa.onnx.OfflineTtsConfig;
import com.k2fsa.sherpa.onnx.OfflineTtsModelConfig;
import com.k2fsa.sherpa.onnx.OfflineTtsVitsModelConfig;

import org.apache.commons.compress.archivers.tar.TarArchiveEntry;
import org.apache.commons.compress.archivers.tar.TarArchiveInputStream;
import org.apache.commons.compress.compressors.bzip2.BZip2CompressorInputStream;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Suara Indonesia offline (Piper "news_tts", lewat sherpa-onnx). Hanya untuk pemakaian pribadi:
 * suara ini turunan dataset berlisensi non-komersial.
 * Model (sekitar 70 MB) diunduh saat pertama kali dipilih, bukan dimasukkan ke APK.
 * Jika model belum ada atau gagal dimuat, pemanggil kembali memakai suara bawaan HP.
 */
public final class PiperSuara {
    private PiperSuara() {}

    static final String NAMA = "vits-piper-id_ID-news_tts-medium";
    static final String URL_MODEL = "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/" + NAMA + ".tar.bz2";

    private static volatile int persen = -1;      // -1 diam, 0..100 mengunduh, 101 mengekstrak
    private static volatile String tahap = "";
    private static volatile String galat = "";
    private static volatile boolean sibuk = false;

    private static OfflineTts tts;
    private static final Object kunciTts = new Object();
    private static volatile int token = 0;        // naik setiap ada permintaan baru atau berhenti
    private static volatile AudioTrack trek;

    // ------------------------------------------------------------ berkas

    private static File akar(Context c) { return new File(c.getFilesDir(), "piper"); }
    private static File folder(Context c) { return new File(akar(c), NAMA); }
    private static File tanda(Context c) { return new File(akar(c), ".selesai"); }

    public static boolean siap(Context c) {
        File f = folder(c);
        return tanda(c).exists() && new File(f, "id_ID-news_tts-medium.onnx").exists()
            && new File(f, "tokens.txt").exists() && new File(f, "espeak-ng-data").isDirectory();
    }

    public static boolean dipakai(Context c) {
        if (c == null) return false;
        if (NovaSuara.dipilih(c)) return true;
        return "piper".equals(c.getSharedPreferences("p", Context.MODE_PRIVATE).getString("mesin_suara", "hp")) && siap(c);
    }

    public static String status(Context c) {
        JSONObject o = new JSONObject();
        try {
            o.put("siap", siap(c));
            o.put("nova", NovaSuara.terpasang(c));
            o.put("mesin", c.getSharedPreferences("p", Context.MODE_PRIVATE).getString("mesin_suara", "hp"));
            o.put("unduh", sibuk);
            o.put("persen", persen);
            o.put("tahap", tahap);
            o.put("galat", galat);
        } catch (Exception e) {}
        return o.toString();
    }

    // ------------------------------------------------------------ unduh

    public static void unduh(final Context ctx) {
        final Context c = ctx.getApplicationContext();
        if (sibuk || siap(c)) return;
        sibuk = true; galat = ""; persen = 0; tahap = "unduh";
        new Thread(() -> {
            File arsip = new File(c.getCacheDir(), NAMA + ".tar.bz2");
            try {
                HttpURLConnection k = (HttpURLConnection) new URL(URL_MODEL).openConnection();
                k.setConnectTimeout(20000);
                k.setReadTimeout(60000);
                k.setRequestProperty("User-Agent", "NikoApp");
                if (k.getResponseCode() != 200) throw new Exception("Server menjawab " + k.getResponseCode());
                long total = k.getContentLengthLong();
                try (InputStream in = k.getInputStream(); OutputStream out = new FileOutputStream(arsip)) {
                    byte[] buf = new byte[64 * 1024];
                    long baca = 0; int n;
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n);
                        baca += n;
                        if (total > 0) persen = (int) Math.min(100, baca * 100 / total);
                    }
                }
                k.disconnect();

                tahap = "ekstrak"; persen = 101;
                File tujuan = akar(c);
                deleteRekursif(tujuan);
                tujuan.mkdirs();
                String dasar = tujuan.getCanonicalPath() + File.separator;
                try (TarArchiveInputStream tar = new TarArchiveInputStream(
                        new BZip2CompressorInputStream(new BufferedInputStream(new FileInputStream(arsip), 1 << 16)))) {
                    TarArchiveEntry e;
                    byte[] buf = new byte[64 * 1024];
                    while ((e = tar.getNextTarEntry()) != null) {
                        File f = new File(tujuan, e.getName());
                        if (!f.getCanonicalPath().startsWith(dasar)) continue; // tolak jalur berbahaya
                        if (e.isDirectory()) { f.mkdirs(); continue; }
                        f.getParentFile().mkdirs();
                        try (OutputStream out = new FileOutputStream(f)) {
                            int n;
                            while ((n = tar.read(buf)) > 0) out.write(buf, 0, n);
                        }
                    }
                }
                if (!new File(folder(c), "id_ID-news_tts-medium.onnx").exists()) throw new Exception("Isi berkas model tidak lengkap");
                new FileOutputStream(tanda(c)).close();
            } catch (Throwable t) {
                galat = "Gagal mengunduh: " + (t.getMessage() == null ? t.getClass().getSimpleName() : t.getMessage());
                deleteRekursif(akar(c));
            } finally {
                arsip.delete();
                sibuk = false; persen = -1; tahap = "";
            }
        }, "unduh-piper").start();
    }

    public static void hapus(Context ctx) {
        Context c = ctx.getApplicationContext();
        berhenti();
        synchronized (kunciTts) {
            if (tts != null) { try { tts.release(); } catch (Throwable t) {} tts = null; }
        }
        deleteRekursif(akar(c));
        galat = "";
    }

    private static void deleteRekursif(File f) {
        if (f == null || !f.exists()) return;
        File[] a = f.listFiles();
        if (a != null) for (File x : a) deleteRekursif(x);
        f.delete();
    }

    // ------------------------------------------------------------ bicara

    private static OfflineTts muatTts(Context c) {
        synchronized (kunciTts) {
            if (tts != null) return tts;
            File f = folder(c);
            OfflineTtsVitsModelConfig vits = new OfflineTtsVitsModelConfig();
            vits.setModel(new File(f, "id_ID-news_tts-medium.onnx").getAbsolutePath());
            vits.setTokens(new File(f, "tokens.txt").getAbsolutePath());
            vits.setDataDir(new File(f, "espeak-ng-data").getAbsolutePath());
            OfflineTtsModelConfig mc = new OfflineTtsModelConfig();
            mc.setVits(vits);
            mc.setNumThreads(Math.max(2, Math.min(4, Runtime.getRuntime().availableProcessors() / 2)));
            mc.setProvider("cpu");
            OfflineTtsConfig cfg = new OfflineTtsConfig();
            cfg.setModel(mc);
            tts = new OfflineTts(null, cfg);
            return tts;
        }
    }

    private static final Pattern KALIMAT = Pattern.compile("[^.!?\\n]+[.!?]*");

    /** Kalimat panjang dipotong di koma atau spasi (potongan 30-100 huruf) supaya suara pertama cepat keluar. */
    private static List<String> potong(String s) {
        List<String> r = new ArrayList<>();
        while (s.length() > 100) {
            int i = -1;
            for (int k = Math.min(100, s.length() - 1); k >= 30; k--) {
                char ch = s.charAt(k);
                if (ch == ',' || ch == ';' || ch == ':') { i = k + 1; break; }
            }
            if (i < 0) {
                for (int k = Math.min(100, s.length() - 1); k >= 30; k--) if (s.charAt(k) == ' ') { i = k; break; }
            }
            if (i < 0) i = 100;
            String a = s.substring(0, i).trim();
            if (a.length() > 1) r.add(a);
            s = s.substring(i).trim();
        }
        if (s.length() > 1) r.add(s);
        return r;
    }

    private static List<String> pecah(String teks) {
        List<String> out = new ArrayList<>();
        Matcher m = KALIMAT.matcher(teks);
        while (m.find()) {
            String s = m.group().trim();
            if (s.length() > 1) for (String b : potong(s)) out.add(b);
        }
        if (out.size() > 12) return new ArrayList<>(out.subList(0, 12)); // jawaban sangat panjang: cukup awalnya
        return out;
    }

    /**
     * @param kecepatan 1.0 = normal. @param nada 1.0 = normal (diatur lewat laju putar, jadi ikut mempercepat).
     * @param selesai   dipanggil di thread latar saat selesai atau dihentikan; boleh null.
     * @param mulut     true: gerakkan mulut robot (untuk robot mengambang).
     */
    public static void bicara(final Context ctx, final String teks, float kecepatan, float nada, final Runnable selesai, final boolean mulut) {
        bicara(ctx, teks, kecepatan, nada, selesai, mulut, null);
    }

    /** @param mulai dipanggil di thread latar tepat saat bunyi pertama keluar; boleh null. */
    public static void bicara(final Context ctx, final String teks, float kecepatan, float nada, final Runnable selesai, final boolean mulut, final Runnable mulai) {
        final Context c = ctx.getApplicationContext();
        berhenti();
        if (NovaSuara.dipilih(c)) {
            if (mulut) SuaraBola.mulutMulai();
            NovaSuara.bicara(c, teks, kecepatan, nada, () -> {
                if (mulut) SuaraBola.mulutSelesai();
                if (selesai != null) selesai.run();
            }, mulai);
            return;
        }
        final int saya = ++token;
        final float p = Math.max(0.8f, Math.min(1.3f, nada));
        final float r = Math.max(0.5f, Math.min(2.0f, kecepatan));
        new Thread(() -> {
            AudioTrack t = null;
            try {
                OfflineTts m = muatTts(c);
                if (mulut) SuaraBola.mulutMulai();
                long frame = 0;
                for (String kal : pecah(teks)) {
                    if (saya != token) break;
                    GeneratedAudio a = m.generate(kal, 0, r / p);
                    float[] s = a.getSamples();
                    if (s == null || s.length == 0) continue;
                    if (t == null) {
                        int sr = Math.round(a.getSampleRate() * p);
                        int min = AudioTrack.getMinBufferSize(sr, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_FLOAT);
                        t = new AudioTrack.Builder()
                            .setAudioAttributes(new AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_MEDIA)
                                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                            .setAudioFormat(new AudioFormat.Builder()
                                .setEncoding(AudioFormat.ENCODING_PCM_FLOAT)
                                .setSampleRate(sr)
                                .setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                            .setBufferSizeInBytes(Math.max(min, 32768))
                            .setTransferMode(AudioTrack.MODE_STREAM).build();
                        trek = t;
                        t.play();
                        if (mulai != null) { try { mulai.run(); } catch (Throwable e) {} }
                    }
                    if (saya != token) break;
                    t.write(s, 0, s.length, AudioTrack.WRITE_BLOCKING);
                    frame += s.length;
                }
                if (t != null && saya == token) {
                    t.stop(); // sisa suara di penyangga tetap diputar sampai habis
                    long batas = System.currentTimeMillis() + 60000;
                    while (saya == token && t.getPlaybackHeadPosition() < frame && System.currentTimeMillis() < batas) Thread.sleep(40);
                }
            } catch (Throwable e) {
                galat = "Suara Piper gagal: " + e.getMessage();
                // Gagal memuat model: kembalikan ke suara bawaan HP supaya robot tidak diam.
                c.getSharedPreferences("p", Context.MODE_PRIVATE).edit().putString("mesin_suara", "hp").apply();
                if (saya == token) SuaraBola.bicara(teks);
            } finally {
                if (t != null) { try { t.release(); } catch (Throwable e) {} if (trek == t) trek = null; }
                if (mulut) SuaraBola.mulutSelesai();
                if (selesai != null) selesai.run();
            }
        }, "bicara-piper").start();
    }

    /** Mengubah nada dengan resampling linear (p > 1 lebih tinggi dan lebih singkat). */
    private static float[] ubahNada(float[] s, float p) {
        if (Math.abs(p - 1f) < 0.01f || s.length < 2) return s;
        int n = Math.max(1, (int) (s.length / p));
        float[] o = new float[n];
        for (int i = 0; i < n; i++) {
            float x = i * p;
            int j = (int) x;
            float f = x - j;
            float a = s[Math.min(j, s.length - 1)], b = s[Math.min(j + 1, s.length - 1)];
            o[i] = a + (b - a) * f;
        }
        return o;
    }

    /**
     * Seperti bicara(), tetapi setiap kalimat punya kecepatan dan nada sendiri (suara mengikuti emosi tiap kalimat).
     * @param mulai dipanggil saat bunyi pertama keluar; boleh null.
     */
    public static void bicaraSegmen(final Context ctx, final List<String> kalimat, final List<Float> rr, final List<Float> pp,
                                    final Runnable selesai, final Runnable mulai) {
        final Context c = ctx.getApplicationContext();
        berhenti();
        if (NovaSuara.dipilih(c)) {
            NovaSuara.bicaraSegmen(c, kalimat, rr, pp, selesai, mulai);
            return;
        }
        final int saya = ++token;
        new Thread(() -> {
            AudioTrack t = null;
            try {
                OfflineTts m = muatTts(c);
                long frame = 0;
                int dipakai = 0;
                for (int i = 0; i < kalimat.size() && dipakai < 14; i++) {
                    float r = Math.max(0.5f, Math.min(2.0f, rr.get(i)));
                    float p = Math.max(0.8f, Math.min(1.3f, pp.get(i)));
                    for (String kal : potong(kalimat.get(i).trim())) {
                        if (saya != token || dipakai >= 14) break;
                        dipakai++;
                        GeneratedAudio a = m.generate(kal, 0, r / p);
                        float[] s = a.getSamples();
                        if (s == null || s.length == 0) continue;
                        s = ubahNada(s, p);
                        if (t == null) {
                            int sr = a.getSampleRate();
                            int min = AudioTrack.getMinBufferSize(sr, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_FLOAT);
                            t = new AudioTrack.Builder()
                                .setAudioAttributes(new AudioAttributes.Builder()
                                    .setUsage(AudioAttributes.USAGE_MEDIA)
                                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                                .setAudioFormat(new AudioFormat.Builder()
                                    .setEncoding(AudioFormat.ENCODING_PCM_FLOAT)
                                    .setSampleRate(sr)
                                    .setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                                .setBufferSizeInBytes(Math.max(min, 32768))
                                .setTransferMode(AudioTrack.MODE_STREAM).build();
                            trek = t;
                            t.play();
                            if (mulai != null) { try { mulai.run(); } catch (Throwable e) {} }
                        }
                        if (saya != token) break;
                        t.write(s, 0, s.length, AudioTrack.WRITE_BLOCKING);
                        frame += s.length;
                    }
                }
                if (t != null && saya == token) {
                    t.stop();
                    long batas = System.currentTimeMillis() + 60000;
                    while (saya == token && t.getPlaybackHeadPosition() < frame && System.currentTimeMillis() < batas) Thread.sleep(40);
                }
            } catch (Throwable e) {
                galat = "Suara Piper gagal: " + e.getMessage();
                c.getSharedPreferences("p", Context.MODE_PRIVATE).edit().putString("mesin_suara", "hp").apply();
            } finally {
                if (t != null) { try { t.release(); } catch (Throwable e) {} if (trek == t) trek = null; }
                if (selesai != null) selesai.run();
            }
        }, "bicara-piper-emosi").start();
    }

    private static volatile boolean memanaskan = false;

    /** Memuat model di latar belakang supaya jawaban pertama langsung bersuara (dipanggil saat layar Teman dibuka). */
    public static void panaskan(final Context ctx) {
        if (ctx != null && NovaSuara.dipilih(ctx)) { NovaSuara.sambung(ctx); return; }
        if (ctx == null || memanaskan || !dipakai(ctx)) return;
        memanaskan = true;
        final Context c = ctx.getApplicationContext();
        new Thread(() -> {
            try {
                OfflineTts m = muatTts(c);
                m.generate("Halo.", 0, 1.0f);      // pemanasan: inisialisasi runtime ONNX
            } catch (Throwable e) {
            } finally { memanaskan = false; }
        }, "piper-panas").start();
    }

    public static void berhenti() {
        token++;
        NovaSuara.berhenti();
        AudioTrack t = trek;
        if (t != null) { try { t.pause(); t.flush(); } catch (Throwable e) {} }
    }
}
