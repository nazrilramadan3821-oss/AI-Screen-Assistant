package com.nazril.asisten;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import java.util.Locale;
import org.json.JSONArray;

public class SuaraBola {
    public static volatile boolean aktif = true;
    private static TextToSpeech tts;
    private static Context app;
    private static boolean siap = false;
    private static String antrian = null;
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

    private static void selesai() {
        h.post(() -> { h.removeCallbacks(kedip); RobotBodyView.mulutGlobal(false); });
    }

    public static void bicara(String teks) {
        if (!aktif || teks == null) return;
        String bersih = teks.replaceAll("[\\p{So}\\p{Cs}]", "").trim();
        if (bersih.isEmpty() || tts == null) return;
        if (!siap) { antrian = bersih; return; }
        tts.speak(bersih, TextToSpeech.QUEUE_FLUSH, null, "bola" + System.nanoTime());
    }

    public static void berhenti() {
        if (tts != null) tts.stop();
        selesai();
    }
}
