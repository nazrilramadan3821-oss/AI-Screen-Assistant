package com.nazril.asisten;

import android.content.Context;
import android.media.MediaPlayer;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import java.util.Locale;
import java.util.regex.Pattern;
import org.json.JSONArray;

public class SuaraBola {
    public static volatile boolean aktif = true;
    public static volatile boolean musik = true;
    private static TextToSpeech tts;
    private static Context app;
    private static boolean siap = false;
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
        tts = new TextToSpeech(app, s -> {
            if (s != TextToSpeech.SUCCESS) return;
            siap = true;
            tts.setLanguage(new Locale("id", "ID"));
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

    public static void bicara(String teks) {
        if (bisu() || !aktif || teks == null) return;
        String bersih = teks.replaceAll("[\\p{So}\\p{Cs}]", "").trim();
        if (bersih.isEmpty() || tts == null) return;
        if (!siap) { antrian = bersih; return; }
        tts.speak(bersih, TextToSpeech.QUEUE_FLUSH, null, "bola" + System.nanoTime());
        if (ORKESTRA.matcher(bersih).find()) musikMulai();
        else musikBerhenti();
    }

    public static void berhenti() {
        if (tts != null) tts.stop();
        musikBerhenti();
        selesai();
    }
}
