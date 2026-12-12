package com.nazril.asisten;

import android.animation.ValueAnimator;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.view.animation.LinearInterpolator;

/** Intro pembuka: animasi buatan kode (tanpa video). Ketuk layar untuk melewati. */
public class SplashActivity extends Activity {
    private static final long DURASI = 2600;
    private boolean done = false;
    private ValueAnimator anim;
    private AudioTrack suara;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN
                | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);

        final IntroView v = new IntroView(this);
        setContentView(v);
        v.setOnClickListener(x -> goNext());

        anim = ValueAnimator.ofFloat(0f, 1f);
        anim.setDuration(DURASI);
        anim.setInterpolator(new LinearInterpolator());
        anim.addUpdateListener(a -> v.setProgress((Float) a.getAnimatedValue()));
        anim.addListener(new android.animation.AnimatorListenerAdapter() {
            @Override public void onAnimationEnd(android.animation.Animator a) { goNext(); }
        });
        mulaiSuara();
        anim.start();
    }

    @Override
    protected void onDestroy() {
        if (anim != null) { anim.removeAllListeners(); anim.cancel(); }
        hentikanSuara();
        super.onDestroy();
    }

    /** Suara intro: dibuat dari gelombang (tanpa file), diputar bersamaan dengan animasi. */
    private void mulaiSuara() {
        try {
            final short[] pcm = SuaraIntro.buat(DURASI / 1000f);
            AudioTrack at = new AudioTrack.Builder()
                    .setAudioAttributes(new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_MEDIA)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                    .setAudioFormat(new AudioFormat.Builder()
                            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                            .setSampleRate(SuaraIntro.SR)
                            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                    .setBufferSizeInBytes(pcm.length * 2)
                    .setTransferMode(AudioTrack.MODE_STATIC).build();
            at.write(pcm, 0, pcm.length);
            at.play();
            suara = at;
        } catch (Throwable e) { suara = null; } // kalau gagal, intro tetap jalan tanpa suara
    }

    private void hentikanSuara() {
        AudioTrack at = suara;
        suara = null;
        if (at == null) return;
        try { at.stop(); } catch (Throwable e) {}
        try { at.release(); } catch (Throwable e) {}
    }

    private void goNext() {
        if (done) return;
        done = true;
        hentikanSuara();
        startActivity(new Intent(this, MainActivity.class));
        finish();
        overridePendingTransition(android.R.anim.fade_in, android.R.anim.fade_out);
    }

    /** Menggambar: bintang berkedip, bola NIKO muncul memantul, cincin denyut, mata berkedip, lalu tulisan. */
    static class IntroView extends View {
        private float t = 0f;
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint teks = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final RectF oval = new RectF();
        private Shader latar, bola, cahaya;
        private float cx, cy, R;
        private final float[] bx = new float[40], by = new float[40], bf = new float[40], br = new float[40];

        IntroView(Context c) {
            super(c);
            java.util.Random r = new java.util.Random(7);
            for (int i = 0; i < bx.length; i++) {
                bx[i] = r.nextFloat(); by[i] = r.nextFloat();
                bf[i] = 1.5f + r.nextFloat() * 3f; br[i] = 0.6f + r.nextFloat() * 1.6f;
            }
            teks.setTypeface(Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD));
            teks.setTextAlign(Paint.Align.CENTER);
        }

        void setProgress(float v) { t = v; invalidate(); }

        @Override
        protected void onSizeChanged(int w, int h, int ow, int oh) {
            cx = w / 2f; cy = h * 0.42f; R = Math.min(w, h) * 0.17f;
            latar = new LinearGradient(0, 0, 0, h, new int[]{Color.parseColor("#070E31"), Color.parseColor("#1b1252")},
                    null, Shader.TileMode.CLAMP);
            // bola & cahaya digambar dengan titik pusat (0,0) lalu dipindah/diskalakan lewat canvas
            bola = new RadialGradient(-R * 0.3f, -R * 0.35f, R * 1.25f,
                    new int[]{Color.parseColor("#bcd2ff"), Color.parseColor("#3b82f6"), Color.parseColor("#1e3a8a")},
                    new float[]{0f, 0.55f, 1f}, Shader.TileMode.CLAMP);
            cahaya = new RadialGradient(0, 0, R * 2.4f,
                    new int[]{Color.argb(170, 80, 140, 255), Color.argb(0, 80, 140, 255)},
                    null, Shader.TileMode.CLAMP);
        }

        private static float seg(float t, float a, float b) { return Math.max(0f, Math.min(1f, (t - a) / (b - a))); }
        private static float keluar(float x) { return 1f - (1f - x) * (1f - x) * (1f - x); }
        /** Skala dengan lonjakan kecil (overshoot) lalu mengendap. */
        private static float pantul(float x) {
            if (x <= 0f) return 0f;
            if (x >= 1f) return 1f;
            double s = 1.70158 * 1.4;
            double y = x - 1;
            return (float) (y * y * ((s + 1) * y + s) + 1);
        }

        @Override
        protected void onDraw(Canvas c) {
            int w = getWidth(), h = getHeight();

            // ZOOM kamera: pelan mendekat + hentakan saat bola mendarat + zoom masuk di akhir
            float zoom = 1f + 0.10f * t;
            float hentak = seg(t, 0.38f, 0.40f) * (1f - seg(t, 0.40f, 0.52f));
            zoom += 0.07f * hentak;
            float akhir = seg(t, 0.80f, 1f);
            zoom += 0.9f * akhir * akhir * akhir;
            // getar singkat saat hentakan
            float gx = 0f, gy = 0f;
            if (hentak > 0f) {
                float amp = getResources().getDisplayMetrics().density * 5f * hentak;
                gx = (float) Math.sin(t * 900f) * amp;
                gy = (float) Math.cos(t * 760f) * amp;
            }
            c.save();
            c.translate(gx, gy);
            c.scale(zoom, zoom, cx, cy);

            p.setShader(latar); p.setStyle(Paint.Style.FILL);
            c.drawRect(-w, -h, w * 2f, h * 2f, p);
            p.setShader(null);

            // bintang berkedip
            float masuk = seg(t, 0f, 0.25f);
            for (int i = 0; i < bx.length; i++) {
                float a = (0.5f + 0.5f * (float) Math.sin(t * bf[i] * 6.28f + i)) * masuk;
                p.setColor(Color.argb((int) (150 * a), 255, 255, 255));
                c.drawCircle(bx[i] * w, by[i] * h, br[i] * getResources().getDisplayMetrics().density, p);
            }

            float skala = pantul(seg(t, 0.08f, 0.42f));
            float denyut = 1f + 0.035f * (float) Math.sin(t * 6.28f * 2.2f) * seg(t, 0.4f, 0.5f);

            // cahaya di belakang bola
            c.save(); c.translate(cx, cy); c.scale(skala * denyut, skala * denyut);
            p.setShader(cahaya); c.drawCircle(0, 0, R * 2.4f, p); p.setShader(null);
            c.restore();

            // cincin yang melebar
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeWidth(getResources().getDisplayMetrics().density * 2f);
            for (int k = 0; k < 2; k++) {
                float u = seg(t, 0.38f + k * 0.14f, 0.9f + k * 0.1f);
                if (u > 0f && u < 1f) {
                    p.setColor(Color.argb((int) (120 * (1f - u)), 140, 180, 255));
                    c.drawCircle(cx, cy, R * (1.1f + keluar(u) * 1.9f), p);
                }
            }
            p.setStyle(Paint.Style.FILL);

            // bola + mata
            c.save(); c.translate(cx, cy); c.scale(skala * denyut, skala * denyut);
            p.setShader(bola); c.drawCircle(0, 0, R, p); p.setShader(null);
            float mata = seg(t, 0.42f, 0.55f);
            if (mata > 0f) {
                float kedip = (t > 0.66f && t < 0.71f) ? 0.12f : 1f; // satu kali berkedip
                p.setColor(Color.WHITE);
                float ew = R * 0.13f, eh = R * 0.19f * kedip * mata;
                oval.set(-R * 0.36f - ew, -R * 0.05f - eh, -R * 0.36f + ew, -R * 0.05f + eh); c.drawOval(oval, p);
                oval.set(R * 0.36f - ew, -R * 0.05f - eh, R * 0.36f + ew, -R * 0.05f + eh); c.drawOval(oval, p);
            }
            c.restore();

            // tulisan NIKO
            float uT = keluar(seg(t, 0.50f, 0.72f));
            if (uT > 0f) {
                teks.setColor(Color.argb((int) (255 * uT), 255, 255, 255));
                teks.setTextSize(Math.min(w, h) * 0.12f);
                teks.setLetterSpacing(0.28f);
                c.drawText("NIKO", cx, cy + R * 1.9f + (1f - uT) * R * 0.3f, teks);
            }
            float uS = keluar(seg(t, 0.66f, 0.86f));
            if (uS > 0f) {
                teks.setColor(Color.argb((int) (255 * uS), 159, 176, 217));
                teks.setTextSize(Math.min(w, h) * 0.04f);
                teks.setLetterSpacing(0.12f);
                teks.setTypeface(Typeface.create(Typeface.SANS_SERIF, Typeface.NORMAL));
                c.drawText("AI Screen Assistant", cx, cy + R * 1.9f + Math.min(w, h) * 0.085f + (1f - uS) * R * 0.2f, teks);
                teks.setTypeface(Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD));
            }

            c.restore();

            // memudar di ujung supaya peralihan ke layar utama halus
            float pudar = seg(t, 0.92f, 1f);
            if (pudar > 0f) { p.setColor(Color.argb((int) (255 * pudar), 7, 14, 49)); c.drawRect(0, 0, w, h, p); }
        }
    }

    /** Penyintesis suara efek intro (mono 16-bit). Waktu kejadian mengikuti progres animasi di IntroView. */
    static class SuaraIntro {
        static final int SR = 22050;

        static short[] buat(float detik) {
            int n = (int) (SR * detik);
            float[] m = new float[n];
            whoosh(m, 0.05f, 1.00f, 0.55f);   // bola melesat masuk
            gedebuk(m, 1.00f, 0.95f);         // bola mendarat (bersamaan hentakan zoom)
            ping(m, 1.00f, 880f, 0.22f);      // cincin pertama
            ping(m, 1.36f, 1320f, 0.18f);     // cincin kedua
            tick(m, 1.12f, 1800f, 0.20f);     // mata menyala
            whoosh(m, 1.28f, 0.30f, 0.30f);   // tulisan NIKO meluncur
            nada(m, 1.35f, 1318.5f, 0.55f, 0.22f); // dentingan E
            nada(m, 1.50f, 1568f, 0.55f, 0.22f);   // G
            nada(m, 1.65f, 2093f, 0.70f, 0.24f);   // C tinggi
            tick(m, 1.74f, 1200f, 0.12f);     // kedip
            whoosh(m, 2.05f, 0.55f, 0.50f);   // zoom keluar ke layar utama

            short[] out = new short[n];
            int fade = (int) (SR * 0.2f);
            for (int i = 0; i < n; i++) {
                float v = m[i];
                int sisa = n - i;
                if (sisa < fade) v *= sisa / (float) fade;
                out[i] = (short) (Math.tanh(v) * 30000);
            }
            return out;
        }

        private static final java.util.Random R = new java.util.Random(3);

        /** Desiran udara: derau yang disaring, makin cerah ke ujung. */
        static void whoosh(float[] m, float mulai, float panjang, float kuat) {
            int a = (int) (mulai * SR), len = (int) (panjang * SR);
            float lp = 0f;
            for (int i = 0; i < len && a + i < m.length; i++) {
                float u = i / (float) len;
                float env = (float) Math.sin(Math.PI * u);
                env *= env;
                float alpha = 0.02f + 0.40f * u * u;
                lp += alpha * ((R.nextFloat() * 2f - 1f) - lp);
                m[a + i] += lp * env * kuat * 3.2f;
            }
        }

        /** Nada sinus dengan peluruhan; f0 -> f1 meluncur. */
        static void nadaMeluncur(float[] m, float mulai, float panjang, float f0, float f1, float amp, float luruh) {
            int a = (int) (mulai * SR), len = (int) (panjang * SR);
            double fase = 0;
            for (int i = 0; i < len && a + i < m.length; i++) {
                float u = i / (float) len;
                double f = f0 * Math.pow(f1 / f0, u);
                fase += 2 * Math.PI * f / SR;
                float serang = Math.min(1f, i / (SR * 0.004f));
                m[a + i] += (float) Math.sin(fase) * amp * serang * (float) Math.exp(-luruh * u);
            }
        }

        static void gedebuk(float[] m, float mulai, float amp) {
            nadaMeluncur(m, mulai, 0.45f, 170f, 42f, amp, 5f);
            int a = (int) (mulai * SR), len = (int) (0.03f * SR);
            for (int i = 0; i < len && a + i < m.length; i++)
                m[a + i] += (R.nextFloat() * 2f - 1f) * 0.35f * (1f - i / (float) len);
        }

        static void ping(float[] m, float mulai, float f, float amp) { nadaMeluncur(m, mulai, 0.6f, f, f * 0.98f, amp, 6f); }

        static void tick(float[] m, float mulai, float f, float amp) { nadaMeluncur(m, mulai, 0.06f, f, f * 1.2f, amp, 7f); }

        static void nada(float[] m, float mulai, float f, float panjang, float amp) {
            nadaMeluncur(m, mulai, panjang, f, f, amp, 5f);
            nadaMeluncur(m, mulai, panjang, f * 2f, f * 2f, amp * 0.3f, 7f);
        }
    }
}
