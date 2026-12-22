package com.nazril.asisten;

import android.content.Context;
import android.content.SharedPreferences;
import android.media.MediaPlayer;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import java.util.Locale;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

public class SuaraBola {
    public static volatile boolean aktif = true;
    public static volatile boolean musik = true;
    private static TextToSpeech tts;
    private static Context app;
    private static boolean siap = false;
    private static volatile boolean bahasaOk = true;
    private static String antrian = null;
    private static MediaPlayer mp;
    private static final Pattern ORKESTRA = Pattern.compile("o[rs]kest[a-z]*", Pattern.CASE_INSENSITIVE);
    private static final Handler h = new Handler(Looper.getMainLooper());
    private static final Runnable kedip = new Runnable() {
        boolean buka = false;
        @Override public void run() {
            buka = !buka;
            RobotBodyView.mulutGlobal(buka);
            h.postDelayed(this, 180);
        }
    };

    public static void init(Context c) {
        if (tts != null) return;
        app = c.getApplicationContext();
        if (NovaSuara.dipilih(app)) NovaSuara.sambung(app);
        tts = new TextToSpeech(app, s -> {
            if (s != TextToSpeech.SUCCESS) return;
            siap = true;
            bahasaOk = tts.setLanguage(new Locale("id", "ID")) >= TextToSpeech.LANG_AVAILABLE;
            terapkanSuara(app.getSharedPreferences("p", Context.MODE_PRIVATE).getString("suara_tts", null));
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) { h.post(() -> { h.removeCallbacks(kedip); h.post(kedip); }); }
                @Override public void onDone(String id) { selesai(); }
                @Override public void onError(String id) { selesai(); }
            });
            if (antrian != null) { String t = antrian; antrian = null; bicara(t); }
        });
    }

    public static String daftarSuara() {
        JSONArray a = new JSONArray();
        if (tts == null || !siap) return a.toString();
        try {
            for (Voice v : tts.getVoices()) {
                String bahasa = v.getLocale().getLanguage();
                if (!bahasa.equals("id") && !bahasa.equals("en")) continue;
                if (v.isNetworkConnectionRequired()) continue;
                a.put(v.getName());
            }
        } catch (Exception e) {}
        return a.toString();
    }

    public static void pilihSuara(String nama) {
        if (app != null) app.getSharedPreferences("p", Context.MODE_PRIVATE).edit().putString("suara_tts", nama).apply();
        terapkanSuara(nama);
    }

    private static void terapkanSuara(String nama) {
        if (tts == null || !siap || nama == null) return;
        try {
            for (Voice v : tts.getVoices()) {
                if (v.getName().equals(nama)) { tts.setVoice(v); return; }
            }
        } catch (Exception e) {}
    }

    // ---- Gaya suara, kecepatan, nada, dan emosi ----
    // Android TTS tidak punya aksen daerah; gaya di bawah mengubah nada dan kecepatan suara yang terpasang.
    private static final String[] GAYA = {"Normal", "Anak-anak", "Robot", "Pria dewasa", "Orang tua", "Ceria", "Lembut"};
    // {nada, kecepatan} per gaya, searah dengan GAYA
    private static final float[][] GAYA_NILAI = {
        {1f, 1f}, {1.5f, 1.1f}, {0.6f, 0.9f}, {0.8f, 0.95f}, {0.7f, 0.8f}, {1.2f, 1.1f}, {1.05f, 0.85f}
    };

    private static SharedPreferences sp() {
        return app.getSharedPreferences("p", Context.MODE_PRIVATE);
    }

    public static String ambilSetelan() {
        JSONObject o = new JSONObject();
        try {
            JSONArray g = new JSONArray();
            for (String n : GAYA) g.put(n);
            o.put("daftarGaya", g);
            o.put("gaya", app == null ? "Normal" : sp().getString("suara_gaya", "Normal"));
            o.put("kecepatan", app == null ? 1.0 : (double) sp().getFloat("suara_rate", 1f));
            o.put("nada", app == null ? 1.0 : (double) sp().getFloat("suara_pitch", 1f));
            o.put("emosi", app == null || sp().getBoolean("suara_emosi", true));
        } catch (Exception e) {}
        return o.toString();
    }

    public static void aturSetelan(String gaya, double kecepatan, double nada, boolean emosi) {
        if (app == null) return;
        sp().edit()
            .putString("suara_gaya", gaya == null ? "Normal" : gaya)
            .putFloat("suara_rate", (float) kecepatan)
            .putFloat("suara_pitch", (float) nada)
            .putBoolean("suara_emosi", emosi)
            .apply();
    }

    private static float batas(float v) {
        return Math.max(0.4f, Math.min(2.0f, v));
    }

    /** Pengali {nada, kecepatan} dari aksi robot dan isi kalimat. */
    private static float[] emosi(String aksi, String teks) {
        float p = 1f, r = 1f;
        String a = aksi == null ? "" : aksi.toLowerCase();
        switch (a) {
            case "lompat": case "menari": case "main": case "goyang": case "lari": case "bola": case "kupu":
                p = 1.12f; r = 1.1f; break;   // semangat
            case "santai": case "angguk": case "regang":
                p = 0.97f; r = 0.92f; break;  // tenang
            case "tidur":
                p = 0.9f; r = 0.78f; break;
            case "celingak":
                p = 1.06f; break;             // penasaran
            case "lambai":
                p = 1.05f; r = 0.97f; break;
            default: break;
        }
        String t = teks == null ? "" : teks.toLowerCase().trim();
        if (t.contains("maaf") || t.contains("sedih") || t.contains("turut")) { p *= 0.95f; r *= 0.88f; }  // lembut
        else if (t.endsWith("!")) { p *= 1.05f; r *= 1.05f; }
        else if (t.endsWith("?")) { p *= 1.04f; }
        return new float[]{p, r};
    }

    /** {nada, kecepatan} akhir dari gaya, setelan pengguna, dan emosi. */
    private static float[] hitungGayaEmosi(String aksi, String teks) {
        SharedPreferences sp = sp();
        String gaya = sp.getString("suara_gaya", "Normal");
        float[] dasar = GAYA_NILAI[0];
        for (int i = 0; i < GAYA.length; i++) if (GAYA[i].equals(gaya)) dasar = GAYA_NILAI[i];
        float up = sp.getFloat("suara_pitch", 1f), ur = sp.getFloat("suara_rate", 1f);
        float[] e = sp.getBoolean("suara_emosi", true) ? emosi(aksi, teks) : new float[]{1f, 1f};
        return new float[]{batas(dasar[0] * up * e[0]), batas(dasar[1] * ur * e[1])};
    }

    private static void terapkanGayaDanEmosi(String aksi, String teks) {
        if (tts == null || app == null) return;
        try {
            float[] x = hitungGayaEmosi(aksi, teks);
            tts.setPitch(x[0]);
            tts.setSpeechRate(x[1]);
        } catch (Exception ex) {}
    }

    static void mulutMulai() { h.post(() -> { h.removeCallbacks(kedip); h.post(kedip); }); }
    static void mulutSelesai() { selesai(); }

    public static boolean bisu() {
        try { return app != null && app.getSharedPreferences("p", 0).getBoolean("bisu_bola", false); }
        catch (Exception e) { return false; }
    }

    public static void setBisu(boolean b) {
        try { if (app != null) app.getSharedPreferences("p", 0).edit().putBoolean("bisu_bola", b).apply(); }
        catch (Exception e) { }
        if (b) berhenti();
    }

    public static void musikMulai() {
        if (bisu() || !musik || app == null) return;
        try {
            if (mp == null) {
                int id = app.getResources().getIdentifier("orkestra", "raw", app.getPackageName());
                if (id == 0) return;
                mp = MediaPlayer.create(app, id);
                if (mp == null) return;
                mp.setLooping(false);
            }
            mp.setVolume(0.25f, 0.25f);
            if (!mp.isPlaying()) mp.start();
        } catch (Exception e) {}
    }

    public static void musikBerhenti() {
        try { if (mp != null) { mp.stop(); mp.release(); mp = null; } } catch (Exception e) {}
    }

    private static void selesai() {
        h.post(() -> { h.removeCallbacks(kedip); RobotBodyView.mulutGlobal(false); musikBerhenti(); });
    }

    public static void bicara(String teks) { bicara(teks, null); }

    public static void bicara(String teks, String aksi) { bicara(teks, aksi, false); }

    /**
     * Tes suara dari panel Pilih suara: tetap berbunyi walau robot sedang dibisukan.
     * Mengembalikan keadaan supaya layar bisa menjelaskan kalau ada yang menghalangi:
     * ok, bisu, mati, tts_belum_siap, atau bahasa_kurang.
     */
    public static String tes(String teks) {
        if (app == null) return "tts_belum_siap";
        String ket = "ok";
        if (bisu()) ket = "bisu";
        else if (!aktif) ket = "mati";
        else if (!PiperSuara.dipakai(app) && !siap) ket = "tts_belum_siap";
        else if (!PiperSuara.dipakai(app) && !bahasaOk) ket = "bahasa_kurang";
        bicara(teks, null, true);
        return ket;
    }

    private static void bicara(String teks, String aksi, boolean paksa) {
        if (teks == null || (!paksa && (bisu() || !aktif))) return;
        String bersih = teks.replaceAll("[\\p{So}\\p{Cs}]", "").trim();
        if (bersih.isEmpty()) return;
        if (PiperSuara.dipakai(app)) {
            float[] x = hitungGayaEmosi(aksi, bersih);
            PiperSuara.bicara(app, bersih, x[1], x[0], null, true);
            if (ORKESTRA.matcher(bersih).find()) musikMulai();
            else musikBerhenti();
            return;
        }
        if (tts == null) return;
        if (!siap) { antrian = bersih; return; }
        terapkanGayaDanEmosi(aksi, bersih);
        tts.speak(bersih, TextToSpeech.QUEUE_FLUSH, null, "bola" + System.nanoTime());
        if (ORKESTRA.matcher(bersih).find()) musikMulai();
        else musikBerhenti();
    }

    public static void berhenti() {
        PiperSuara.berhenti();
        if (tts != null) tts.stop();
        musikBerhenti();
        selesai();
    }
}
