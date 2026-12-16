package com.nazril.asisten;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.media.Image;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.media.MediaMuxer;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextPaint;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * Versi 2: robot maskot bicara + teks efek ketik + transisi geser + suara narasi (TTS).
 * Baris 1 = pembuka, baris diawali "Contoh" = contoh, baris terakhir = penutup.
 */
public class VideoMaker {

    public interface Callback {
        void onProgress(int percent);
        void onDone(File file, String note);
        void onError(String message);
    }

    private static final int W = 720, H = 1280, FPS = 30;
    private static final float LEAD = 0.55f, TRAIL = 0.7f;
    private static final int[][] PAL = {
            {0xFF0A1C5A, 0xFF1E4FD8},
            {0xFF071A52, 0xFF2563EB},
            {0xFF053B3B, 0xFF12B5A0},
            {0xFF2B0A5A, 0xFF7B3FE4}
    };
    private static final Handler MAIN = new Handler(Looper.getMainLooper());

    private static class Scene {
        int type;
        String spoken, shown;
        short[] pcm;
        float speechSec, dur, tx;
        int startFrame, endFrame;
        float[] mouth;
        StaticLayout lay;
        TextPaint tp;
    }

    private static class Wav {
        short[] pcm;
        int rate;
    }

    // ------------------------------------------------------------------ pintu masuk
    public static void make(final Context ctx, final List<String> lines, final boolean voice,
                            final File out, final Callback cb) {
        final Context app = ctx.getApplicationContext();
        new Thread(() -> {
            try {
                final String note = render(app, lines, voice, out, cb);
                MAIN.post(() -> cb.onDone(out, note));
            } catch (Throwable e) {
                final String msg = String.valueOf(e);
                MAIN.post(() -> cb.onError(msg));
            }
        }, "VideoMaker").start();
    }

    private static void progress(final Callback cb, final int p) {
        MAIN.post(() -> cb.onProgress(p));
    }

    private static String render(Context app, List<String> lines, boolean voice, File out, Callback cb) throws Exception {
        if (lines == null || lines.isEmpty()) throw new IllegalArgumentException("Tidak ada adegan");
        int n = lines.size();
        List<Scene> scenes = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            Scene s = new Scene();
            String line = lines.get(i).trim();
            if (line.length() > 200) line = line.substring(0, 200);
            s.spoken = line;
            s.shown = line;
            if (n > 1 && i == n - 1) s.type = 3;
            else if (i == 0) s.type = 0;
            else if (line.toLowerCase(Locale.ROOT).startsWith("contoh")) {
                s.type = 2;
                String r = line.substring(6).trim();
                if (r.startsWith(":") || r.startsWith("-")) r = r.substring(1).trim();
                if (!r.isEmpty()) s.shown = r;
            } else s.type = 1;
            s.tx = (s.type == 0 || s.type == 3) ? 360f : (i % 2 == 0 ? 290f : 430f);
            scenes.add(s);
        }

        // ---- suara narasi
        int sr = 22050;
        boolean audioOk = false;
        String note = voice ? "Suara tidak tersedia, video dibuat tanpa suara." : "Tanpa suara (dimatikan).";
        if (voice) {
            TextToSpeech tts = null;
            try {
                tts = initTts(app);
                if (tts != null) {
                    List<short[]> pcms = new ArrayList<>();
                    int rate0 = 0;
                    boolean fail = false;
                    for (int i = 0; i < n; i++) {
                        File wav = new File(app.getCacheDir(), "tts_" + i + ".wav");
                        if (!synth(tts, scenes.get(i).spoken, wav, app)) { fail = true; break; }
                        Wav w = readWav(wav);
                        wav.delete();
                        if (rate0 == 0) rate0 = w.rate;
                        pcms.add(w.rate == rate0 ? w.pcm : resample(w.pcm, w.rate, rate0));
                        progress(cb, 2 + 18 * (i + 1) / n);
                    }
                    if (!fail) {
                        for (int i = 0; i < n; i++) scenes.get(i).pcm = pcms.get(i);
                        sr = rate0;
                        audioOk = true;
                        note = "Suara narasi: aktif.";
                    } else {
                        note = "Suara gagal dibuat (cek data suara Indonesia di pengaturan TTS). Video tanpa suara.";
                    }
                } else {
                    note = "Suara Indonesia belum tersedia di HP ini. Video dibuat tanpa suara.";
                }
            } catch (Exception e) {
                audioOk = false;
                note = "Suara gagal (" + e.getMessage() + "). Video tanpa suara.";
            } finally {
                shutdownTts(tts);
            }
        }

        // ---- waktu tiap adegan
        int leadS = (int) (LEAD * sr), trailS = (int) (TRAIL * sr);
        for (Scene s : scenes) {
            if (audioOk) {
                s.speechSec = s.pcm.length / (float) sr;
                s.dur = (leadS + s.pcm.length + trailS) / (float) sr;
            } else {
                s.speechSec = Math.max(1.8f, s.spoken.length() / 14f);
                s.dur = LEAD + s.speechSec + TRAIL;
            }
        }
        double cum = 0;
        for (Scene s : scenes) {
            s.startFrame = (int) Math.round(cum * FPS);
            cum += s.dur;
        }
        int total = (int) Math.round(cum * FPS);
        for (int i = 0; i < n; i++) {
            scenes.get(i).endFrame = (i == n - 1) ? total : scenes.get(i + 1).startFrame;
        }
        if (audioOk) for (Scene s : scenes) s.mouth = envelope(s, sr, leadS);

        Painter pt = new Painter();
        for (Scene s : scenes) pt.prepare(s);

        File vOut = audioOk ? new File(app.getCacheDir(), "v_tmp.mp4") : out;
        renderVideo(pt, scenes, total, vOut, cb);

        if (audioOk) {
            File aOut = new File(app.getCacheDir(), "a_tmp.m4a");
            progress(cb, 92);
            try {
                encodeAudio(scenes, sr, leadS, trailS, aOut);
                progress(cb, 96);
                merge(vOut, aOut, out);
            } catch (Exception e) {
                copyFile(vOut, out);
                note = "Suara gagal digabung (" + e.getMessage() + "). Video tanpa suara.";
            }
            vOut.delete();
            aOut.delete();
        }
        progress(cb, 100);
        return note;
    }

    // ------------------------------------------------------------------ TTS
    private static void shutdownTts(final TextToSpeech t) {
        if (t == null) return;
        MAIN.post(() -> t.shutdown());
    }

    private static TextToSpeech initTts(final Context app) throws Exception {
        final CountDownLatch latch = new CountDownLatch(1);
        final boolean[] ok = {false};
        final TextToSpeech[] holder = new TextToSpeech[1];
        MAIN.post(() -> {
            holder[0] = new TextToSpeech(app, status -> {
                ok[0] = (status == TextToSpeech.SUCCESS);
                latch.countDown();
            }, NovaSuara.dipilih(app) ? NovaSuara.PAKET : null);
        });
        if (!latch.await(8, TimeUnit.SECONDS) || !ok[0]) {
            shutdownTts(holder[0]);
            return null;
        }
        TextToSpeech t = holder[0];
        int r = t.setLanguage(new Locale("id", "ID"));
        if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) {
            shutdownTts(t);
            return null;
        }
        t.setSpeechRate(0.95f);
        t.setPitch(1.1f);
        return t;
    }

    private static boolean synth(TextToSpeech tts, String text, File f, Context app) throws Exception {
        final CountDownLatch l = new CountDownLatch(1);
        final boolean[] good = {false};
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { }
            @Override public void onDone(String id) { good[0] = true; l.countDown(); }
            @Override public void onError(String id) { l.countDown(); }
            @Override public void onError(String id, int code) { l.countDown(); }
        });
        if (f.exists()) f.delete();
        NovaSuara.stabilkan(tts, app);
        int r = tts.synthesizeToFile(text, NovaSuara.param(app), f, "u" + System.nanoTime());
        if (r != TextToSpeech.SUCCESS) return false;
        if (!l.await(NovaSuara.dipilih(app) ? 180 : 40, TimeUnit.SECONDS)) return false;
        return good[0] && f.length() > 44;
    }

    private static byte[] readAll(File f) throws Exception {
        InputStream in = new FileInputStream(f);
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        byte[] b = new byte[65536];
        int n;
        while ((n = in.read(b)) > 0) bo.write(b, 0, n);
        in.close();
        return bo.toByteArray();
    }

    private static int le16(byte[] b, int p) { return (b[p] & 255) | ((b[p + 1] & 255) << 8); }
    private static int le32(byte[] b, int p) { return le16(b, p) | (le16(b, p + 2) << 16); }

    private static Wav readWav(File f) throws Exception {
        byte[] b = readAll(f);
        if (b.length < 44 || b[0] != 'R' || b[1] != 'I' || b[2] != 'F' || b[3] != 'F')
            throw new Exception("format audio TTS tidak dikenal");
        int ch = 1, rate = 22050, bits = 16, fmt = 1, dataOff = -1, dataLen = 0;
        int pos = 12;
        while (pos + 8 <= b.length) {
            String id = new String(b, pos, 4, "US-ASCII");
            int sz = le32(b, pos + 4);
            if (id.equals("fmt ")) {
                fmt = le16(b, pos + 8);
                ch = le16(b, pos + 10);
                rate = le32(b, pos + 12);
                bits = le16(b, pos + 22);
            } else if (id.equals("data")) {
                dataOff = pos + 8;
                dataLen = (sz <= 0 || dataOff + sz > b.length) ? b.length - dataOff : sz;
                break;
            }
            if (sz < 0) break;
            pos += 8 + sz + (sz & 1);
        }
        if (dataOff < 0 || fmt != 1 || bits != 16 || ch < 1) throw new Exception("audio TTS bukan PCM 16-bit");
        int frames = dataLen / (2 * ch);
        short[] pcm = new short[frames];
        for (int i = 0; i < frames; i++) {
            int sum = 0;
            for (int c = 0; c < ch; c++) sum += (short) le16(b, dataOff + (i * ch + c) * 2);
            pcm[i] = (short) (sum / ch);
        }
        Wav w = new Wav();
        w.pcm = pcm;
        w.rate = rate;
        return w;
    }

    private static short[] resample(short[] in, int from, int to) {
        int n = (int) ((long) in.length * to / from);
        short[] o = new short[n];
        for (int i = 0; i < n; i++) {
            double p = (double) i * from / to;
            int i0 = Math.min((int) p, in.length - 1);
            int i1 = Math.min(in.length - 1, i0 + 1);
            double fr = p - i0;
            o[i] = (short) (in[i0] * (1 - fr) + in[i1] * fr);
        }
        return o;
    }

    private static float[] envelope(Scene s, int sr, int leadS) {
        int nf = Math.max(1, s.endFrame - s.startFrame);
        float[] raw = new float[nf];
        int w = Math.max(1, sr / FPS);
        float mx = 1f;
        for (int k = 0; k < nf; k++) {
            int p0 = (int) ((long) k * sr / FPS) - leadS;
            if (p0 < 0 || p0 >= s.pcm.length) continue;
            int p1 = Math.min(s.pcm.length, p0 + w);
            double sum = 0;
            for (int i = p0; i < p1; i++) sum += (double) s.pcm[i] * s.pcm[i];
            raw[k] = (float) Math.sqrt(sum / Math.max(1, p1 - p0));
            if (raw[k] > mx) mx = raw[k];
        }
        float[] o = new float[nf];
        float prev = 0f;
        for (int k = 0; k < nf; k++) {
            float v = Math.min(1f, raw[k] / (mx * 0.7f));
            prev = 0.55f * v + 0.45f * prev;
            o[k] = prev;
        }
        return o;
    }

    // ------------------------------------------------------------------ video
    private static void renderVideo(Painter pt, List<Scene> scenes, int total, File out, Callback cb) throws Exception {
        MediaFormat fmt = MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_AVC, W, H);
        fmt.setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible);
        fmt.setInteger(MediaFormat.KEY_BIT_RATE, 4000000);
        fmt.setInteger(MediaFormat.KEY_FRAME_RATE, FPS);
        fmt.setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 1);

        MediaCodec enc = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_VIDEO_AVC);
        if (out.exists()) out.delete();
        MediaMuxer muxer = new MediaMuxer(out.getAbsolutePath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
        Drainer dr = new Drainer(enc, muxer);
        try {
            enc.configure(fmt, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
            enc.start();

            Bitmap bmp = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(bmp);
            int[] px = new int[W * H];
            float totalSec = total / (float) FPS;
            int si = 0;

            for (int f = 0; f < total; f++) {
                while (si < scenes.size() - 1 && f >= scenes.get(si).endFrame) si++;
                Scene s = scenes.get(si);
                int fl = f - s.startFrame;
                pt.frame(canvas, scenes, si, fl, fl / (float) FPS, f / (float) FPS, totalSec);
                bmp.getPixels(px, 0, W, 0, 0, W, H);

                int idx;
                while ((idx = enc.dequeueInputBuffer(10000)) < 0) dr.drain(false);
                Image img = enc.getInputImage(idx);
                if (img == null) throw new IllegalStateException("Encoder HP ini tidak mendukung getInputImage");
                fillYuv(img, px);
                enc.queueInputBuffer(idx, 0, W * H * 3 / 2, f * 1000000L / FPS, 0);
                dr.drain(false);

                if (f % 6 == 0) progress(cb, 20 + 70 * f / total);
            }

            int idx;
            while ((idx = enc.dequeueInputBuffer(10000)) < 0) dr.drain(false);
            enc.queueInputBuffer(idx, 0, 0, total * 1000000L / FPS, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
            dr.drain(true);
        } finally {
            try { enc.stop(); } catch (Exception ignored) { }
            enc.release();
            dr.close();
        }
    }

    private static void fillYuv(Image img, int[] px) {
        Image.Plane[] pl = img.getPlanes();
        ByteBuffer yb = pl[0].getBuffer();
        ByteBuffer ub = pl[1].getBuffer();
        ByteBuffer vb = pl[2].getBuffer();
        int ys = pl[0].getRowStride();
        int us = pl[1].getRowStride(), up = pl[1].getPixelStride();
        int vs = pl[2].getRowStride(), vp = pl[2].getPixelStride();
        byte[] row = new byte[W];
        for (int j = 0; j < H; j++) {
            int o = j * W;
            for (int i = 0; i < W; i++) {
                int p = px[o + i];
                int r = (p >> 16) & 255, g = (p >> 8) & 255, b = p & 255;
                row[i] = (byte) (((66 * r + 129 * g + 25 * b + 128) >> 8) + 16);
            }
            yb.position(j * ys);
            yb.put(row, 0, W);
            if ((j & 1) == 0) {
                int cj = j >> 1;
                for (int i = 0; i < W; i += 2) {
                    int p = px[o + i];
                    int r = (p >> 16) & 255, g = (p >> 8) & 255, b = p & 255;
                    int u = ((-38 * r - 74 * g + 112 * b + 128) >> 8) + 128;
                    int v = ((112 * r - 94 * g - 18 * b + 128) >> 8) + 128;
                    int ci = i >> 1;
                    ub.put(cj * us + ci * up, (byte) u);
                    vb.put(cj * vs + ci * vp, (byte) v);
                }
            }
        }
    }

    private static class Drainer {
        final MediaCodec enc;
        final MediaMuxer muxer;
        final MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
        int track = -1;
        boolean started = false;

        Drainer(MediaCodec enc, MediaMuxer muxer) {
            this.enc = enc;
            this.muxer = muxer;
        }

        void drain(boolean eos) {
            while (true) {
                int o = enc.dequeueOutputBuffer(info, 10000);
                if (o == MediaCodec.INFO_TRY_AGAIN_LATER) {
                    if (!eos) return;
                } else if (o == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                    track = muxer.addTrack(enc.getOutputFormat());
                    muxer.start();
                    started = true;
                } else if (o >= 0) {
                    ByteBuffer buf = enc.getOutputBuffer(o);
                    if ((info.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0) info.size = 0;
                    if (info.size > 0 && started && buf != null) {
                        buf.position(info.offset);
                        buf.limit(info.offset + info.size);
                        muxer.writeSampleData(track, buf, info);
                    }
                    enc.releaseOutputBuffer(o, false);
                    if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) return;
                }
            }
        }

        void close() {
            try { if (started) muxer.stop(); } catch (Exception ignored) { }
            try { muxer.release(); } catch (Exception ignored) { }
        }
    }

    // ------------------------------------------------------------------ audio (PCM -> AAC) + gabung
    private static void encodeAudio(List<Scene> scenes, int sr, int leadS, int trailS, File out) throws Exception {
        int totalS = 0;
        for (Scene s : scenes) totalS += leadS + s.pcm.length + trailS;
        short[] pcm = new short[totalS];
        int pos = 0;
        for (Scene s : scenes) {
            pos += leadS;
            System.arraycopy(s.pcm, 0, pcm, pos, s.pcm.length);
            pos += s.pcm.length + trailS;
        }

        MediaFormat af = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, sr, 1);
        af.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC);
        af.setInteger(MediaFormat.KEY_BIT_RATE, 64000);
        af.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16384);

        MediaCodec ac = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC);
        if (out.exists()) out.delete();
        MediaMuxer am = new MediaMuxer(out.getAbsolutePath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
        boolean started = false;
        try {
            ac.configure(af, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
            ac.start();
            MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
            int p = 0, track = -1;
            boolean inDone = false, outDone = false;
            while (!outDone) {
                if (!inDone) {
                    int ii = ac.dequeueInputBuffer(10000);
                    if (ii >= 0) {
                        ByteBuffer ib = ac.getInputBuffer(ii);
                        ib.clear();
                        ib.order(ByteOrder.LITTLE_ENDIAN);
                        int maxS = ib.remaining() / 2;
                        int cnt = Math.min(maxS, pcm.length - p);
                        long pts = (long) p * 1000000L / sr;
                        if (cnt <= 0) {
                            ac.queueInputBuffer(ii, 0, 0, pts, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
                            inDone = true;
                        } else {
                            for (int i = 0; i < cnt; i++) ib.putShort(pcm[p + i]);
                            ac.queueInputBuffer(ii, 0, cnt * 2, pts, 0);
                            p += cnt;
                        }
                    }
                }
                int oi = ac.dequeueOutputBuffer(info, 10000);
                if (oi == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                    track = am.addTrack(ac.getOutputFormat());
                    am.start();
                    started = true;
                } else if (oi >= 0) {
                    ByteBuffer ob = ac.getOutputBuffer(oi);
                    if ((info.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0) info.size = 0;
                    if (info.size > 0 && started && ob != null) {
                        ob.position(info.offset);
                        ob.limit(info.offset + info.size);
                        am.writeSampleData(track, ob, info);
                    }
                    ac.releaseOutputBuffer(oi, false);
                    if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) outDone = true;
                }
            }
        } finally {
            try { ac.stop(); } catch (Exception ignored) { }
            ac.release();
            try { if (started) am.stop(); } catch (Exception ignored) { }
            try { am.release(); } catch (Exception ignored) { }
        }
    }

    private static int pickTrack(MediaExtractor ex, String prefix) {
        for (int i = 0; i < ex.getTrackCount(); i++) {
            String mime = ex.getTrackFormat(i).getString(MediaFormat.KEY_MIME);
            if (mime != null && mime.startsWith(prefix)) return i;
        }
        return -1;
    }

    private static void copyTrack(MediaExtractor ex, MediaMuxer mm, int track) {
        ByteBuffer buf = ByteBuffer.allocate(1 << 20);
        MediaCodec.BufferInfo bi = new MediaCodec.BufferInfo();
        while (true) {
            buf.clear();
            int sz = ex.readSampleData(buf, 0);
            if (sz < 0) break;
            bi.offset = 0;
            bi.size = sz;
            bi.presentationTimeUs = ex.getSampleTime();
            bi.flags = (ex.getSampleFlags() & MediaExtractor.SAMPLE_FLAG_SYNC) != 0
                    ? MediaCodec.BUFFER_FLAG_KEY_FRAME : 0;
            mm.writeSampleData(track, buf, bi);
            ex.advance();
        }
    }

    private static void merge(File video, File audio, File out) throws Exception {
        MediaExtractor vx = new MediaExtractor();
        MediaExtractor ax = new MediaExtractor();
        MediaMuxer mm = null;
        try {
            vx.setDataSource(video.getAbsolutePath());
            ax.setDataSource(audio.getAbsolutePath());
            int vi = pickTrack(vx, "video/"), ai = pickTrack(ax, "audio/");
            if (vi < 0 || ai < 0) throw new Exception("track video/audio tidak ditemukan");
            vx.selectTrack(vi);
            ax.selectTrack(ai);
            if (out.exists()) out.delete();
            mm = new MediaMuxer(out.getAbsolutePath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
            int vt = mm.addTrack(vx.getTrackFormat(vi));
            int at = mm.addTrack(ax.getTrackFormat(ai));
            mm.start();
            copyTrack(vx, mm, vt);
            copyTrack(ax, mm, at);
            mm.stop();
        } finally {
            if (mm != null) { try { mm.release(); } catch (Exception ignored) { } }
            vx.release();
            ax.release();
        }
    }

    private static void copyFile(File src, File dst) throws Exception {
        if (dst.exists()) dst.delete();
        InputStream in = new FileInputStream(src);
        FileOutputStream o = new FileOutputStream(dst);
        byte[] b = new byte[65536];
        int n;
        while ((n = in.read(b)) > 0) o.write(b, 0, n);
        in.close();
        o.close();
    }

    // ------------------------------------------------------------------ menggambar
    private static float smooth(float x) {
        x = Math.min(Math.max(x, 0f), 1f);
        return x * x * (3 - 2 * x);
    }

    private static float lerp(float a, float b, float t) { return a + (b - a) * t; }

    private static class Painter {
        final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
        final Paint stroke = new Paint(Paint.ANTI_ALIAS_FLAG);
        final TextPaint brand = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        final TextPaint chip = new TextPaint(Paint.ANTI_ALIAS_FLAG);

        Painter() {
            stroke.setStyle(Paint.Style.STROKE);
            stroke.setStrokeCap(Paint.Cap.ROUND);
            brand.setColor(Color.WHITE);
            brand.setTextSize(30);
            brand.setTypeface(Typeface.DEFAULT_BOLD);
            chip.setColor(0xFF3A2A00);
            chip.setTextSize(30);
            chip.setTypeface(Typeface.DEFAULT_BOLD);
            chip.setTextAlign(Paint.Align.CENTER);
        }

        void prepare(Scene s) {
            TextPaint tp = new TextPaint(Paint.ANTI_ALIAS_FLAG);
            tp.setColor(Color.WHITE);
            tp.setTypeface(Typeface.DEFAULT_BOLD);
            int len = s.shown.length();
            float size = (s.type == 0 || s.type == 3) ? (len > 70 ? 52 : 64)
                    : (len > 110 ? 40 : (len > 60 ? 46 : 54));
            tp.setTextSize(size);
            s.tp = tp;
            s.lay = new StaticLayout(s.shown, tp, W - 160, Layout.Alignment.ALIGN_NORMAL, 1.18f, 0f, false);
        }

        void frame(Canvas c, List<Scene> sc, int si, int fl, float t, float g, float totalSec) {
            int n = sc.size();
            Scene s = sc.get(si);
            float tr = 0.5f;
            if (si > 0 && t < tr) {
                float e = smooth(t / tr);
                Scene p = sc.get(si - 1);
                drawScene(c, p, si - 1, n, p.dur, -W * e, g, false);
                drawScene(c, s, si, n, t, W * (1f - e), g, false);
            } else {
                drawScene(c, s, si, n, t, 0f, g, si == 0);
            }
            drawRobot(c, s, si, si > 0 ? sc.get(si - 1).tx : s.tx, fl, t, g);

            float fa = 1f - smooth(g / 0.4f);
            float fb = smooth((g - (totalSec - 0.4f)) / 0.4f);
            float a = Math.max(fa, fb);
            if (a > 0.01f) {
                fill.setShader(null);
                fill.setColor(Color.BLACK);
                fill.setAlpha((int) (255 * a));
                c.drawRect(0, 0, W, H, fill);
            }
        }

        void drawScene(Canvas c, Scene s, int si, int n, float t, float dx, float g, boolean pop) {
            c.save();
            c.translate(dx, 0);
            int[] pal = PAL[s.type];
            fill.setShader(new LinearGradient(0, 0, 0, H, pal[0], pal[1], Shader.TileMode.CLAMP));
            fill.setAlpha(255);
            c.drawRect(0, 0, W, H, fill);
            fill.setShader(null);
            fill.setColor(Color.WHITE);
            fill.setAlpha(26);
            c.drawCircle(W * 0.88f + 30f * (float) Math.sin(g * 0.8), H * 0.16f, 220, fill);
            c.drawCircle(W * 0.08f, H * 0.62f + 30f * (float) Math.cos(g * 0.7), 260, fill);

            brand.setAlpha(170);
            c.drawText("AI Screen Assistant", 50, 96, brand);
            for (int i = 0; i < n; i++) {
                fill.setColor(Color.WHITE);
                fill.setAlpha(i <= si ? 230 : 70);
                c.drawCircle(W - 50 - (n - 1 - i) * 26f, 88, 7, fill);
            }

            float pe = pop ? smooth(t / 0.5f) : 1f;
            float oy = pop ? (1f - pe) * 60f : 0f;
            float top = 150 + oy, bottom = 770 + oy;
            RectF card = new RectF(40, top, W - 40, bottom);
            fill.setColor(Color.WHITE);
            fill.setAlpha((int) (38 * pe));
            c.drawRoundRect(card, 44, 44, fill);
            stroke.setColor(Color.WHITE);
            stroke.setAlpha((int) (80 * pe));
            stroke.setStrokeWidth(3);
            c.drawRoundRect(card, 44, 44, stroke);

            if (s.type == 2) {
                fill.setColor(0xFFFFC857);
                fill.setAlpha((int) (255 * pe));
                c.drawRoundRect(new RectF(70, top + 34, 280, top + 92), 29, 29, fill);
                chip.setAlpha((int) (255 * pe));
                c.drawText("CONTOH", 175, top + 74, chip);
            }

            float textTop = (s.type == 0 || s.type == 3)
                    ? top + ((bottom - top) - s.lay.getHeight()) / 2f
                    : top + (s.type == 2 ? 120 : 60);
            float prog = Math.min(1f, Math.max(0f, (t - LEAD * 0.6f) / (s.speechSec * 0.92f)));
            int vis = (int) (s.shown.length() * prog);
            s.tp.setAlpha((int) (255 * pe));
            for (int i = 0; i < s.lay.getLineCount(); i++) {
                int st = s.lay.getLineStart(i);
                if (st >= vis) break;
                int en = Math.min(s.lay.getLineEnd(i), vis);
                c.drawText(s.shown, st, en, 80, textTop + s.lay.getLineBaseline(i), s.tp);
            }
            c.restore();
        }

        void drawRobot(Canvas c, Scene s, int si, float prevTx, int fl, float t, float g) {
            float R = 0.62f;
            float baseY = 1235f;
            float rx, hop = 0f, walk = 0f;
            if (si == 0) {
                float e = smooth(t / 0.9f);
                rx = -160f + (s.tx + 160f) * e;
                if (t < 0.9f) walk = 10f * Math.abs((float) Math.sin(t * 14f));
            } else {
                float e = smooth(t / 0.7f);
                rx = prevTx + (s.tx - prevTx) * e;
                if (t < 0.7f) hop = 30f * (float) Math.sin(Math.PI * t / 0.7f);
            }
            rx += 10f * (float) Math.sin(g * 1.3f);

            boolean speaking = t > LEAD && t < LEAD + s.speechSec;
            float mo = 0f;
            if (s.mouth != null) {
                mo = s.mouth[Math.max(0, Math.min(fl, s.mouth.length - 1))];
            } else if (speaking) {
                float v = 0.5f + 0.5f * (float) Math.sin(2 * Math.PI * 6.5 * t);
                float m = 0.6f + 0.4f * (float) Math.sin(2 * Math.PI * 1.7 * t + 1);
                mo = v * m;
            }

            float angL = 8f + 6f * (float) Math.sin(g * 1.7);
            float angR = -(8f + 6f * (float) Math.sin(g * 1.9 + 1));
            if (s.type == 0) {
                float k = smooth((t - 0.2f) / 0.3f) * (1f - smooth((t - (LEAD + 1.4f)) / 0.4f));
                angR = lerp(angR, -(125f + 18f * (float) Math.sin(g * 9)), k);
            } else if (s.type == 3) {
                float k = smooth((t - (LEAD + 0.3f)) / 0.3f);
                angR = lerp(angR, -(125f + 18f * (float) Math.sin(g * 9)), k);
            } else if (s.type == 1 && speaking) {
                float q = (float) Math.sin(g * 2.6);
                angR = -(35f + 28f * q * q);
                angL = 14f + 10f * (float) Math.sin(g * 2.1 + 2);
            } else if (s.type == 2) {
                float k = smooth((t - 0.35f) / 0.4f);
                angR = lerp(angR, -(150f + 6f * (float) Math.sin(g * 6)), k);
            }

            float ph = g % 3.2f;
            float eye = 1f;
            if (ph > 3.0f) eye = 1f - 0.92f * (float) Math.sin(Math.PI * Math.min(1f, (ph - 3.0f) / 0.2f));
            float chest = speaking ? 0.95f : 0.65f + 0.22f * (float) Math.sin(2 * Math.PI * 1.4 * g);
            float wob = 8f * (float) Math.sin(g * 3);
            float bob = 4f * Math.abs((float) Math.sin(g * 2.2)) + walk;

            fill.setShader(null);
            fill.setColor(Color.BLACK);
            fill.setAlpha((int) (80 * (1f - hop / 40f)));
            c.drawOval(new RectF(rx - 120, baseY - 10, rx + 120, baseY + 14), fill);

            robot(c, rx, baseY - hop, R, bob, angL, angR, mo, eye, wob, chest);
        }

        private void rrGrad(Canvas c, float l, float t, float r, float b, float rad, int c1, int c2) {
            fill.setShader(new LinearGradient(0, t, 0, b, c1, c2, Shader.TileMode.CLAMP));
            fill.setAlpha(255);
            c.drawRoundRect(new RectF(l, t, r, b), rad, rad, fill);
            fill.setShader(null);
        }

        private void dot(Canvas c, float x, float y, float r, int col) {
            fill.setShader(null);
            fill.setColor(col);
            c.drawCircle(x, y, r, fill);
        }

        private void robot(Canvas c, float rx, float gy, float R, float bobv, float angL, float angR,
                           float mouth, float eyeOpen, float wob, float chest) {
            c.save();
            c.translate(rx, gy);
            c.scale(R, R);
            float yb = -bobv;
            float hy = yb - 440;

            for (int sg = -1; sg <= 1; sg += 2) {
                float px = sg * 120, py = yb - 285;
                c.save();
                c.rotate(sg < 0 ? angL : angR, px, py);
                rrGrad(c, px - 20, py - 22, px + 20, py + 132, 20, 0xFFFFFFFF, 0xFFCDDEFF);
                dot(c, px, py + 140, 27, 0xFF2F6BFF);
                dot(c, px - 8, py + 131, 8, 0xFFAACDFF);
                c.restore();
            }
            for (int sg = -1; sg <= 1; sg += 2) {
                float xc = sg * 56;
                rrGrad(c, xc - 25, yb - 150, xc + 25, -30, 22, 0xFFE8F0FF, 0xFFB9CCF5);
                rrGrad(c, xc - 48 + sg * 6, -36, xc + 44 + sg * 6, 0, 18, 0xFF3B7BFF, 0xFF1E40C8);
            }
            rrGrad(c, -112, yb - 330, 112, yb - 120, 70, 0xFFFFFFFF, 0xFFCDDDFF);
            rrGrad(c, -50, yb - 285, 50, yb - 215, 28, 0xFF0E266E, 0xFF091A54);
            dot(c, 0, yb - 250, 25, Color.rgb((int) (14 + 20 * chest), (int) (38 + 60 * chest), (int) (110 + 50 * chest)));
            dot(c, 0, yb - 250, 15, Color.rgb((int) (40 + 14 * chest), (int) (150 + 80 * chest), (int) (190 + 58 * chest)));
            dot(c, -4, yb - 255, 5, 0xFFE6FCFF);
            fill.setShader(null);
            fill.setColor(0xFF0B1F62);
            c.drawRect(-26, yb - 346, 26, yb - 322, fill);

            stroke.setColor(0xFFC8DAFF);
            stroke.setStrokeWidth(9);
            c.drawLine(0, yb - 537, wob, yb - 615, stroke);
            dot(c, wob, yb - 623, 21, 0xFFFF6096);
            dot(c, wob - 7, yb - 631, 7, 0xFFFFCDE4);
            for (int sg = -1; sg <= 1; sg += 2) {
                dot(c, sg * 182, hy, 26, 0xFFECF3FF);
                dot(c, sg * 186, hy + 4, 14, 0xFFD6E4FF);
            }
            rrGrad(c, -170, yb - 545, 170, yb - 335, 100, 0xFFFFFFFF, 0xFFCEDEFF);
            rrGrad(c, -135, hy - 62, 135, hy + 62, 58, 0xFF0C2268, 0xFF08164A);

            float cy = hy - 6;
            for (int sg = -1; sg <= 1; sg += 2) {
                float cx = sg * 58;
                float r = 27;
                float rh = Math.max(2f, r * eyeOpen);
                fill.setShader(null);
                fill.setColor(0xFF35DDF8);
                fill.setAlpha(40);
                c.drawOval(new RectF(cx - r * 1.4f, cy - rh * 1.4f, cx + r * 1.4f, cy + rh * 1.4f), fill);
                fill.setColor(0xFF35DDF8);
                c.drawOval(new RectF(cx - r, cy - rh, cx + r, cy + rh), fill);
                if (eyeOpen > 0.5f) {
                    dot(c, cx - 8, cy - 9 * eyeOpen, 8, 0xFFFFFFFF);
                    dot(c, cx + 9, cy + 9 * eyeOpen, 4, 0xFFBEF5FF);
                }
            }

            if (mouth < 0.08f) {
                stroke.setColor(0xFF6FE6FF);
                stroke.setStrokeWidth(6);
                c.drawArc(new RectF(-26, hy + 10, 26, hy + 42), 25, 130, false, stroke);
            } else {
                float hw = 16f + 8f * mouth, hh = 4f + 16f * mouth;
                fill.setShader(null);
                fill.setColor(0xFF6FE6FF);
                c.drawOval(new RectF(-hw, hy + 30 - hh, hw, hy + 30 + hh), fill);
                if (mouth > 0.4f) {
                    fill.setColor(0xFF0A2A6A);
                    c.drawOval(new RectF(-hw * 0.7f, hy + 30 - hh * 0.55f, hw * 0.7f, hy + 30 + hh * 0.55f), fill);
                }
            }
            c.restore();
        }
    }
}
