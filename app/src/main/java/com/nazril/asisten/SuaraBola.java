package com.nazril.asisten;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import java.util.Locale;

public class SuaraBola {
    public static volatile boolean aktif = true;
    private static TextToSpeech tts;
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
        tts = new TextToSpeech(c.getApplicationContext(), s -> {
            if (s != TextToSpeech.SUCCESS) return;
            siap = true;
            tts.setLanguage(new Locale("id", "ID"));
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) { h.post(() -> { h.removeCallbacks(kedip); h.post(kedip); }); }
                @Override public void onDone(String id) { selesai(); }
                @Override public void onError(String id) { selesai(); }
            });
            if (antrian != null) { String t = antrian; antrian = null; bicara(t); }
        });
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
