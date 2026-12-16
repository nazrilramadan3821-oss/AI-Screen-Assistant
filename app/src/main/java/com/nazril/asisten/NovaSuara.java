package com.nazril.asisten;

import android.content.Context;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import java.util.ArrayList;
import java.util.List;

/**
 * Sambungan ke aplikasi NOVAVOICE Offline (mesin suara Android, paket com.novavoice.offline).
 * Model berjalan di aplikasi itu; NIKO hanya mengirim teks. Tidak memakai internet.
 */
public final class NovaSuara {
    private NovaSuara() {}

    static final String PAKET = "com.novavoice.offline";

    private static Context app;

    /**
     * Kecepatan dan nada tetap untuk NovaVoice. Emosi, gaya, dan prosodi per kalimat membuat suaranya
     * berubah-ubah dan pecah, jadi hanya slider Kecepatan yang dipakai. Nilai persis 1.0/1.0 dihindari
     * karena NovaVoice menganggapnya "nada otomatis" (kecepatan berubah tiap kalimat).
     */
    static void stabilkan(TextToSpeech t, Context c) {
        if (t == null || c == null || !dipilih(c)) return;
        float r = c.getSharedPreferences("p", Context.MODE_PRIVATE).getFloat("suara_rate", 1f);
        r = Math.max(0.75f, Math.min(1.2f, r));
        if (Math.round(r * 100) == 100) r = 0.99f;
        t.setSpeechRate(r);
        t.setPitch(1f);
    }

    static int sid(Context c) {
        return c.getSharedPreferences("p", Context.MODE_PRIVATE).getInt("nova_sid", 0);
    }

    /** Parameter untuk speak/synthesizeToFile: membawa suara NovaVoice yang dipilih di NIKO. */
    static android.os.Bundle param(Context c) {
        android.os.Bundle b = new android.os.Bundle();
        if (c != null && dipilih(c)) b.putInt(PAKET + ".sid", sid(c));
        return b;
    }

    private static TextToSpeech tts;
    private static boolean siap = false;
    private static Runnable tunda;
    private static int nomor = 0;
    private static String idPertama = "", idTerakhir = "";
    private static Runnable saatMulai, saatSelesai;

    public static boolean terpasang(Context c) {
        try {
            c.getPackageManager().getPackageInfo(PAKET, 0);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    public static boolean dipilih(Context c) {
        return c != null && "nova".equals(c.getSharedPreferences("p", Context.MODE_PRIVATE).getString("mesin_suara", "hp"))
            && terpasang(c);
    }

    /** Menyambung lebih awal supaya model sudah siap saat jawaban pertama datang. */
    public static synchronized void sambung(Context c) {
        app = c.getApplicationContext();
        if (tts != null) return;
        tts = new TextToSpeech(c.getApplicationContext(), status -> {
            synchronized (NovaSuara.class) {
                if (status != TextToSpeech.SUCCESS) {
                    tts = null;
                    tunda = null;
                    jalankan(saatSelesai);
                    return;
                }
                siap = true;
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override public void onStart(String id) { if (id.equals(idPertama)) jalankan(saatMulai); }
                    @Override public void onDone(String id) { if (id.equals(idTerakhir)) jalankan(saatSelesai); }
                    @Override public void onError(String id) { jalankan(saatSelesai); }
                });
                if (tunda != null) { tunda.run(); tunda = null; }
            }
        }, PAKET);
    }

    public static synchronized void bicara(Context c, String teks, float kecepatan, float nada, Runnable selesai, Runnable mulai) {
        List<String> t = new ArrayList<>();
        List<Float> r = new ArrayList<>(), p = new ArrayList<>();
        t.add(teks);
        r.add(kecepatan);
        p.add(nada);
        bicaraSegmen(c, t, r, p, selesai, mulai);
    }

    public static synchronized void bicaraSegmen(Context c, final List<String> teks, final List<Float> rr, final List<Float> pp,
                                                 Runnable selesai, Runnable mulai) {
        saatMulai = mulai;
        saatSelesai = selesai;
        final int saya = ++nomor;
        Runnable kirim = () -> {
            if (saya != nomor) return;
            idPertama = saya + "-0";
            idTerakhir = saya + "-" + (teks.size() - 1);
            for (int i = 0; i < teks.size(); i++) {
                tts.setSpeechRate(rr.get(i));
                tts.setPitch(pp.get(i));
                stabilkan(tts, app);
                String s = teks.get(i);
                int batas = TextToSpeech.getMaxSpeechInputLength();
                if (s.length() > batas) s = s.substring(0, batas);
                tts.speak(s, i == 0 ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD, param(app), saya + "-" + i);
            }
        };
        if (siap) {
            kirim.run();
        } else {
            tunda = kirim;
            sambung(c);
        }
    }

    public static synchronized void berhenti() {
        nomor++;
        tunda = null;
        if (tts != null && siap) tts.stop();
        jalankan(saatSelesai);
        saatSelesai = null;
        saatMulai = null;
    }

    private static void jalankan(Runnable r) {
        if (r != null) { try { r.run(); } catch (Throwable e) {} }
    }
}
