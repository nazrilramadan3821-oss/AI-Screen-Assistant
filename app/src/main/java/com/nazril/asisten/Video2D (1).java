package com.nazril.asisten;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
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
import android.speech.tts.Voice;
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
import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.Locale;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * Video animasi 2D gaya kartun datar: latar (taman, sungai, kota, malam, kamar),
 * karakter anak yang bicara, maskot tetes air, subtitle, dan suara narasi (TTS).
 * Satu baris = satu adegan. Format baris: "tema | teks" (tema boleh dikosongkan).
 */
public class Video2D {

    private static final int FPS = 30;
    private static final float LEAD = 0.55f, TRAIL = 0.7f, TR = 0.5f;
    private static final int INK = 0xFF3A3558;
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static final String[] TEMA = {"taman", "sungai", "kota", "malam", "kamar"};
    private static final int[] BAJU = {0xFFE8453C, 0xFF3D8BFD, 0xFFF2A93B, 0xFF7B5CD6, 0xFF2FB58A};

    private static class Scene {
        int theme, idx;
        String text;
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
                            final int w, final int h, final int voiceIdx,
                            final File out, final VideoMaker.Callback cb) {
        final Context app = ctx.getApplicationContext();
        new Thread(() -> {
            try {
                final String note = render(app, lines, voice, w, h, voiceIdx, out, cb);
                MAIN.post(() -> cb.onDone(out, note));
            } catch (Throwable e) {
                final String msg = String.valueOf(e);
                MAIN.post(() -> cb.onError(msg));
            }
        }, "Video2D").start();
    }

    private static void progress(final VideoMaker.Callback cb, final int p) {
        MAIN.post(() -> cb.onProgress(p));
    }

    private static boolean has(String l, String... k) {
        for (String x : k) if (l.contains(x)) return true;
        return false;
    }

    private static int autoTheme(String s) {
        String l = s.toLowerCase(Locale.ROOT);
        if (has(l, "malam", "bulan", "bintang", "tidur")) return 3;
        if (has(l, "sungai", "bendung", "air", "hujan", "danau")) return 1;
        if (has(l, "kota", "listrik", "lampu", "jalan", "kabel")) return 2;
        if (has(l, "kamar", "kasur", "bangun", "pagi", "mimpi")) return 4;
        return 0;
    }

    private static String render(Context app, List<String> lines, boolean voice, int W, int H,
                                 int voiceIdx, File out, VideoMaker.Callback cb) throws Exception {
        if (lines == null || lines.isEmpty()) throw new IllegalArgumentException("Tidak ada adegan");
        final boolean land = W > H;

        List<Scene> scenes = new ArrayList<>();
        for (String raw : lines) {
            String line = raw == null ? "" : raw.trim();
            if (line.length() > 220) line = line.substring(0, 220);
            int theme = -1;
            int p = line.indexOf('|');
            if (p > 0) {
                String nm = line.substring(0, p).trim().toLowerCase(Locale.ROOT);
                for (int k = 0; k < TEMA.length; k++) if (TEMA[k].equals(nm)) theme = k;
                if (theme >= 0) line = line.substring(p + 1).trim();
            }
            if (line.isEmpty()) continue;
            Scene s = new Scene();
            int i = scenes.size();
            s.idx = i;
            s.text = line;
            s.theme = theme >= 0 ? theme : autoTheme(line);
            s.tx = W * (land ? (i % 2 == 0 ? 0.27f : 0.73f) : (i % 2 == 0 ? 0.30f : 0.70f));
            scenes.add(s);
        }
        if (scenes.isEmpty()) throw new IllegalArgumentException("Tidak ada adegan");
        int n = scenes.size();

        // ---- suara narasi
        int sr = 22050;
        boolean audioOk = false;
        String note = voice ? "Suara tidak tersedia, video dibuat tanpa suara." : "Tanpa suara (dimatikan).";
        if (voice) {
            TextToSpeech tts = null;
            final String[] vname = {""};
            try {
                tts = initTts(app, voiceIdx, vname);
                if (tts != null) {
                    List<short[]> pcms = new ArrayList<>();
                    int rate0 = 0;
                    boolean fail = false;
                    for (int i = 0; i < n; i++) {
                        File wav = new File(app.getCacheDir(), "tts2d_" + i + ".wav");
                        if (!synth(tts, scenes.get(i).text, wav)) { fail = true; break; }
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
                        note = "Suara narasi: aktif" + (vname[0].isEmpty() ? "." : " (" + vname[0] + ").");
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
                s.speechSec = Math.max(1.8f, s.text.length() / 14f);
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

        Painter pt = new Painter(W, H);
        for (Scene s : scenes) pt.prepare(s);

        File vOut = audioOk ? new File(app.getCacheDir(), "v2d_tmp.mp4") : out;
        renderVideo(pt, scenes, total, W, H, vOut, cb);

        if (audioOk) {
            File aOut = new File(app.getCacheDir(), "a2d_tmp.m4a");
            progress(cb, 92);
            try {
                encodeAudio(joinPcm(scenes, leadS, trailS), sr, aOut);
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

    private static TextToSpeech initTts(final Context app, int voiceIdx, String[] vname) throws Exception {
        final CountDownLatch latch = new CountDownLatch(1);
        final boolean[] ok = {false};
        final TextToSpeech[] holder = new TextToSpeech[1];
        MAIN.post(() -> {
            holder[0] = new TextToSpeech(app, status -> {
                ok[0] = (status == TextToSpeech.SUCCESS);
                latch.countDown();
            });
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
        t.setPitch(1.0f);
        try {
            Set<Voice> all = t.getVoices();
            if (all != null) {
                List<Voice> cand = new ArrayList<>();
                for (Voice v : all) {
                    if (v.getLocale() != null && "id".equals(v.getLocale().getLanguage())
                            && !v.isNetworkConnectionRequired()) cand.add(v);
                }
                if (!cand.isEmpty()) {
                    Collections.sort(cand, (a, b) -> {
                        int d = b.getQuality() - a.getQuality();
                        return d != 0 ? d : a.getName().compareTo(b.getName());
                    });
                    Voice pick = cand.get(Math.abs(voiceIdx) % cand.size());
                    t.setVoice(pick);
                    vname[0] = pick.getName();
                }
            }
        } catch (Exception ignored) { }
        return t;
    }

    private static boolean synth(TextToSpeech tts, String text, File f) throws Exception {
        final CountDownLatch l = new CountDownLatch(1);
        final boolean[] good = {false};
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { }
            @Override public void onDone(String id) { good[0] = true; l.countDown(); }
            @Override public void onError(String id) { l.countDown(); }
            @Override public void onError(String id, int code) { l.countDown(); }
        });
        if (f.exists()) f.delete();
        int r = tts.synthesizeToFile(text, null, f, "u" + System.nanoTime());
        if (r != TextToSpeech.SUCCESS) return false;
        if (!l.await(40, TimeUnit.SECONDS)) return false;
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

    private static short[] joinPcm(List<Scene> scenes, int leadS, int trailS) {
        int totalS = 0;
        for (Scene s : scenes) totalS += leadS + s.pcm.length + trailS;
        short[] pcm = new short[totalS];
        int pos = 0;
        for (Scene s : scenes) {
            pos += leadS;
            System.arraycopy(s.pcm, 0, pcm, pos, s.pcm.length);
            pos += s.pcm.length + trailS;
        }
        return pcm;
    }

    // ------------------------------------------------------------------ video
    private static void renderVideo(Painter pt, List<Scene> scenes, int total, int W, int H,
                                    File out, VideoMaker.Callback cb) throws Exception {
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
                fillYuv(img, px, W, H);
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

    private static void fillYuv(Image img, int[] px, int W, int H) {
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
    private static void encodeAudio(short[] pcm, int sr, File out) throws Exception {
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
        final int W, H;
        final float u;
        final boolean land;
        final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
        final Paint line = new Paint(Paint.ANTI_ALIAS_FLAG);
        final TextPaint chip = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        final Path path = new Path();
        final RectF rf = new RectF();

        Painter(int w, int h) {
            W = w;
            H = h;
            land = w > h;
            u = Math.min(w, h) / 720f;
            line.setStyle(Paint.Style.STROKE);
            line.setStrokeCap(Paint.Cap.ROUND);
            line.setStrokeJoin(Paint.Join.ROUND);
            line.setColor(INK);
            line.setStrokeWidth(4f * u);
            chip.setColor(INK);
            chip.setTextSize(30f * u);
            chip.setTypeface(Typeface.DEFAULT_BOLD);
            chip.setTextAlign(Paint.Align.CENTER);
        }

        void prepare(Scene s) {
            TextPaint tp = new TextPaint(Paint.ANTI_ALIAS_FLAG);
            tp.setColor(Color.WHITE);
            tp.setTypeface(Typeface.DEFAULT_BOLD);
            int len = s.text.length();
            float ts = (land ? 36f : 44f) * u * (len > 120 ? 0.82f : (len > 70 ? 0.92f : 1f));
            tp.setTextSize(ts);
            s.tp = tp;
            int lw = (int) (W - 2f * W * 0.06f - 2f * 26f * u);
            s.lay = new StaticLayout(s.text, tp, lw, Layout.Alignment.ALIGN_CENTER, 1.15f, 0f, false);
        }

        // ---------------------------------------------------------- bingkai
        void frame(Canvas c, List<Scene> sc, int si, int fl, float t, float g, float totalSec) {
            int n = sc.size();
            Scene s = sc.get(si);
            float prevTx = si > 0 ? sc.get(si - 1).tx : -W * 0.2f;
            if (si > 0 && t < TR) {
                float e = smooth(t / TR);
                Scene p = sc.get(si - 1);
                float pd = p.dur;
                float pp = si >= 2 ? sc.get(si - 2).tx : -W * 0.2f;
                drawScene(c, p, n, pd, (int) (pd * FPS), g, pp);
                int sv = c.saveLayerAlpha(0, 0, W, H, (int) (255 * e));
                drawScene(c, s, n, t, fl, g, prevTx);
                c.restoreToCount(sv);
            } else {
                drawScene(c, s, n, t, fl, g, prevTx);
            }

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

        void drawScene(Canvas c, Scene s, int n, float t, int fl, float g, float prevTx) {
            switch (s.theme) {
                case 1: themeSungai(c, g); break;
                case 2: themeKota(c, g); break;
                case 3: themeMalam(c, g); break;
                case 4: themeKamar(c, g); break;
                default: themeTaman(c, g); break;
            }

            // posisi kotak subtitle (dipakai juga untuk menentukan tinggi karakter)
            float margin = W * 0.06f;
            float pad = 26f * u;
            float boxH = s.lay.getHeight() + 2f * pad;
            float bottom = H - (land ? 30f : 70f) * u;
            float top = bottom - boxH;

            // karakter anak
            float gy = Math.min(H * (land ? 0.74f : 0.78f), top - 14f * u);
            float k = (land ? 0.82f : 0.95f) * u;
            float e = smooth(t / 0.7f);
            float x = lerp(prevTx, s.tx, e);
            float hop = 0f;
            if (t < 0.7f) hop = 26f * u * (float) Math.sin(Math.PI * t / 0.7f);

            boolean talking = t > LEAD && t < LEAD + s.speechSec;
            float mo = 0f;
            if (s.mouth != null) {
                mo = s.mouth[Math.max(0, Math.min(fl, s.mouth.length - 1))];
            } else if (talking) {
                float v = 0.5f + 0.5f * (float) Math.sin(2 * Math.PI * 6.5 * t);
                float m = 0.6f + 0.4f * (float) Math.sin(2 * Math.PI * 1.7 * t + 1);
                mo = v * m;
            }
            boolean wave = s.idx == 0 && t < LEAD + 1.6f;
            kid(c, x, gy - hop, k, g, mo, wave, BAJU[s.idx % BAJU.length]);

            // maskot tetes air di sisi lain
            float dx = s.tx < W * 0.5f ? W * (land ? 0.74f : 0.76f) : W * (land ? 0.26f : 0.24f);
            drop(c, dx, gy - 170f * u, 0.95f * u, g);

            // subtitle
            float pe = smooth((t - 0.1f) / 0.4f);
            fill.setShader(null);
            fill.setColor(0xFF2E2A4D);
            fill.setAlpha((int) (225 * pe));
            rf.set(margin, top, W - margin, bottom);
            c.drawRoundRect(rf, 34f * u, 34f * u, fill);
            s.tp.setAlpha((int) (255 * pe));
            c.save();
            c.translate(margin + pad, top + pad);
            s.lay.draw(c);
            c.restore();

            // label adegan
            float cw = 230f * u, ch = 54f * u;
            rrect(c, 30f * u, 36f * u, 30f * u + cw, 36f * u + ch, ch / 2f, 0xFFFFE066, true);
            c.drawText("Adegan " + (s.idx + 1) + "/" + n, 30f * u + cw / 2f, 36f * u + ch / 2f + 10f * u, chip);
        }

        // ---------------------------------------------------------- bentuk dasar
        void gradBg(Canvas c, int top, int bot) {
            fill.setShader(new LinearGradient(0, 0, 0, H, top, bot, Shader.TileMode.CLAMP));
            fill.setAlpha(255);
            c.drawRect(0, 0, W, H, fill);
            fill.setShader(null);
        }

        void oval(Canvas c, float l, float t, float r, float b, int col, boolean outline) {
            rf.set(l, t, r, b);
            fill.setShader(null);
            fill.setColor(col);
            c.drawOval(rf, fill);
            if (outline) c.drawOval(rf, line);
        }

        void rrect(Canvas c, float l, float t, float r, float b, float rad, int col, boolean outline) {
            rf.set(l, t, r, b);
            fill.setShader(null);
            fill.setColor(col);
            c.drawRoundRect(rf, rad, rad, fill);
            if (outline) c.drawRoundRect(rf, rad, rad, line);
        }

        void circ(Canvas c, float x, float y, float r, int col, boolean outline) {
            fill.setShader(null);
            fill.setColor(col);
            c.drawCircle(x, y, r, fill);
            if (outline) c.drawCircle(x, y, r, line);
        }

        void poly(Canvas c, int col, float... p) {
            path.reset();
            path.moveTo(p[0], p[1]);
            for (int i = 2; i + 1 < p.length; i += 2) path.lineTo(p[i], p[i + 1]);
            path.close();
            fill.setShader(null);
            fill.setColor(col);
            c.drawPath(path, fill);
            c.drawPath(path, line);
        }

        float drift(float base, float speed, float g) {
            float span = W + 400f;
            return ((base * span + g * speed * u) % span) - 200f;
        }

        void ground(Canvas c, float hy, int col) {
            poly(c, col, -10, hy, W + 10, hy, W + 10, H + 10, -10, H + 10);
        }

        void face(Canvas c, float x, float y, float r) {
            circ(c, x - r * 0.33f, y - r * 0.1f, r * 0.08f, INK, false);
            circ(c, x + r * 0.33f, y - r * 0.1f, r * 0.08f, INK, false);
            rf.set(x - r * 0.3f, y + r * 0.02f, x + r * 0.3f, y + r * 0.5f);
            c.drawArc(rf, 20, 140, false, line);
            circ(c, x - r * 0.55f, y + r * 0.25f, r * 0.12f, 0x66FF7A7A, false);
            circ(c, x + r * 0.55f, y + r * 0.25f, r * 0.12f, 0x66FF7A7A, false);
        }

        void sun(Canvas c, float x, float y, float r, float g) {
            for (int pass = 0; pass < 2; pass++) {
                line.setColor(pass == 0 ? INK : 0xFFFFC72C);
                line.setStrokeWidth((pass == 0 ? 10f : 5f) * u);
                for (int i = 0; i < 12; i++) {
                    float a = (float) (i * Math.PI / 6 + g * 0.4);
                    float ca = (float) Math.cos(a), sa = (float) Math.sin(a);
                    c.drawLine(x + ca * r * 1.25f, y + sa * r * 1.25f, x + ca * r * 1.6f, y + sa * r * 1.6f, line);
                }
            }
            line.setColor(INK);
            line.setStrokeWidth(4f * u);
            circ(c, x, y, r, 0xFFFFD84D, true);
            face(c, x, y, r);
        }

        void moon(Canvas c, float x, float y, float r) {
            circ(c, x, y, r, 0xFFFFF3B0, true);
            circ(c, x + r * 0.45f, y - r * 0.5f, r * 0.14f, 0xFFEBD98A, false);
            circ(c, x - r * 0.5f, y + r * 0.55f, r * 0.1f, 0xFFEBD98A, false);
            face(c, x, y, r);
        }

        void cloud(Canvas c, float x, float y, float s) {
            float[] ox = {-52, 0, 54, 92};
            float[] oy = {8, -14, -4, 14};
            float[] orr = {32, 44, 36, 28};
            for (int pass = 0; pass < 2; pass++) {
                float grow = pass == 0 ? 3.5f * u : 0f;
                int col = pass == 0 ? INK : 0xFFFFFFFF;
                for (int i = 0; i < 4; i++) circ(c, x + ox[i] * s, y + oy[i] * s, orr[i] * s + grow, col, false);
                rrect(c, x - 84 * s - grow, y + 4 * s - grow, x + 118 * s + grow, y + 42 * s + grow, 20 * s, col, false);
            }
        }

        void hill(Canvas c, float y0, float amp, float ph, int col) {
            path.reset();
            path.moveTo(-10, H + 10);
            path.lineTo(-10, y0);
            path.cubicTo(W * 0.25f, y0 - amp, W * 0.55f, y0 + amp * ph, W + 10, y0 - amp * 0.3f);
            path.lineTo(W + 10, H + 10);
            path.close();
            fill.setShader(null);
            fill.setColor(col);
            c.drawPath(path, fill);
            c.drawPath(path, line);
        }

        void tree(Canvas c, float x, float gy, float s, float g) {
            float sw = 3f * s * (float) Math.sin(g * 1.2 + x);
            rrect(c, x - 10 * s, gy - 100 * s, x + 10 * s, gy, 6 * s, 0xFF9A6A3A, true);
            circ(c, x - 34 * s + sw, gy - 96 * s, 32 * s, 0xFF5CC55A, true);
            circ(c, x + 34 * s + sw, gy - 98 * s, 32 * s, 0xFF5CC55A, true);
            circ(c, x + sw, gy - 128 * s, 48 * s, 0xFF4CB04A, true);
        }

        void flower(Canvas c, float x, float gy, float s, float g, int petal) {
            float sw = 6f * s * (float) Math.sin(g * 1.8 + x * 0.05f);
            line.setColor(0xFF2F8F3A);
            line.setStrokeWidth(5f * u);
            c.drawLine(x, gy, x + sw, gy - 70 * s, line);
            line.setColor(INK);
            line.setStrokeWidth(4f * u);
            for (int i = 0; i < 5; i++) {
                double a = i * Math.PI * 2 / 5 + g * 0.3;
                circ(c, x + sw + (float) Math.cos(a) * 16 * s, gy - 70 * s + (float) Math.sin(a) * 16 * s,
                        13 * s, petal, true);
            }
            circ(c, x + sw, gy - 70 * s, 10 * s, 0xFFFFD84D, true);
        }

        void house(Canvas c, float x, float gy, float w, float h, int wall, int roof, boolean lit) {
            rrect(c, x, gy - h, x + w, gy, 4 * u, wall, true);
            poly(c, roof, x - 10 * u, gy - h, x + w / 2, gy - h - h * 0.55f, x + w + 10 * u, gy - h);
            int wc = lit ? 0xFFFFE680 : 0xFFBFE6FF;
            rrect(c, x + w * 0.12f, gy - h * 0.80f, x + w * 0.40f, gy - h * 0.48f, 3 * u, wc, true);
            rrect(c, x + w * 0.60f, gy - h * 0.80f, x + w * 0.88f, gy - h * 0.48f, 3 * u, wc, true);
            rrect(c, x + w * 0.42f, gy - h * 0.40f, x + w * 0.58f, gy, 3 * u, 0xFFB5734A, true);
        }

        void pole(Canvas c, float x, float gy, float hgt) {
            line.setStrokeWidth(6f * u);
            c.drawLine(x, gy, x, gy - hgt, line);
            c.drawLine(x - 40 * u, gy - hgt + 22 * u, x + 40 * u, gy - hgt + 22 * u, line);
            line.setStrokeWidth(4f * u);
        }

        void wire(Canvas c, float x1, float x2, float y, float g) {
            float mx = (x1 + x2) / 2f, my = y + 40 * u;
            path.reset();
            path.moveTo(x1, y);
            path.quadTo(mx, my, x2, y);
            c.drawPath(path, line);
            float tt = (g * 0.6f) % 1f;
            float px = (1 - tt) * (1 - tt) * x1 + 2 * (1 - tt) * tt * mx + tt * tt * x2;
            float py = (1 - tt) * (1 - tt) * y + 2 * (1 - tt) * tt * my + tt * tt * y;
            circ(c, px, py, 8 * u, 0xFFFFE04A, true);
        }

        void mountain(Canvas c, float x, float hy, float w, float h, int col) {
            poly(c, col, x - w / 2, hy, x, hy - h, x + w / 2, hy);
            poly(c, 0xFFFFFFFF, x - w * 0.12f, hy - h * 0.76f, x, hy - h, x + w * 0.12f, hy - h * 0.76f);
        }

        void river(Canvas c, float g, float hy) {
            poly(c, 0xFF52B8F6, W * 0.46f, hy, W * 0.58f, hy, W * 0.92f, H + 10, W * 0.18f, H + 10);
            line.setColor(0xFFE8F7FF);
            line.setStrokeWidth(5f * u);
            for (int i = 0; i < 6; i++) {
                float tt = ((i / 6f) + g * 0.18f) % 1f;
                float y = hy + (H - hy) * tt;
                float cx = lerp(W * 0.52f, W * 0.55f, tt);
                float hw = lerp(W * 0.06f, W * 0.37f, tt);
                c.drawLine(cx - hw * 0.55f, y, cx - hw * 0.25f, y, line);
                c.drawLine(cx + hw * 0.1f, y + 10 * u * tt, cx + hw * 0.4f, y + 10 * u * tt, line);
            }
            line.setColor(INK);
            line.setStrokeWidth(4f * u);
        }

        void stars(Canvas c, float g) {
            for (int i = 0; i < 36; i++) {
                float px = ((i * 7919) % 1000) / 1000f * W;
                float py = ((i * 104729) % 1000) / 1000f * H * 0.5f;
                float a = 0.45f + 0.55f * (float) Math.sin(g * 2f + i);
                fill.setShader(null);
                fill.setColor(0xFFFFFFFF);
                fill.setAlpha((int) (255 * Math.max(0.15f, a)));
                c.drawCircle(px, py, (2f + (i % 3)) * u, fill);
            }
        }

        // ---------------------------------------------------------- tema latar
        void themeTaman(Canvas c, float g) {
            float hy = H * 0.62f;
            gradBg(c, 0xFF8FD0FF, 0xFFE4F5FF);
            sun(c, W * (land ? 0.86f : 0.80f), H * (land ? 0.17f : 0.12f), 62f * u, g);
            cloud(c, drift(0.15f, 18f, g), H * (land ? 0.22f : 0.14f), 0.9f * u);
            cloud(c, drift(0.60f, 12f, g), H * 0.24f, 0.7f * u);
            hill(c, hy - 60f * u, 50f * u, 1f, 0xFF9BDB74);
            ground(c, hy, 0xFF7BD257);
            tree(c, W * 0.06f, hy + 40f * u, 0.9f * u, g);
            tree(c, W * 0.94f, hy + 30f * u, 0.8f * u, g);
            int[] pet = {0xFFFF7A9C, 0xFFFFA64D, 0xFFB58CFF, 0xFFFF6B6B};
            for (int i = 0; i < 7; i++) {
                float fx = W * (0.07f + 0.145f * i);
                float fy = hy + (H - hy) * (0.14f + 0.09f * (i % 3));
                flower(c, fx, fy, 0.9f * u, g, pet[i % pet.length]);
            }
        }

        void themeSungai(Canvas c, float g) {
            float hy = H * 0.52f;
            gradBg(c, 0xFF8FD0FF, 0xFFDDF3FF);
            sun(c, W * (land ? 0.38f : 0.14f), H * 0.10f, 46f * u, g);
            cloud(c, drift(0.45f, 14f, g), H * 0.13f, 0.8f * u);
            mountain(c, W * 0.20f, hy, W * 0.55f, H * 0.24f, 0xFF8E9BE8);
            mountain(c, W * 0.62f, hy, W * 0.70f, H * 0.30f, 0xFF7B88DD);
            mountain(c, W * 0.95f, hy, W * 0.50f, H * 0.20f, 0xFF9AA6EE);
            ground(c, hy, 0xFF7BD257);
            river(c, g, hy);
            tree(c, W * 0.08f, hy + 90f * u, 1.0f * u, g);
            tree(c, W * 0.93f, hy + 80f * u, 0.9f * u, g);
        }

        void themeKota(Canvas c, float g) {
            float hy = H * 0.64f;
            gradBg(c, 0xFFFFA97A, 0xFFFFE2C4);
            sun(c, W * (land ? 0.50f : 0.20f), H * 0.24f, 70f * u, g);
            cloud(c, drift(0.30f, 16f, g), H * 0.12f, 0.9f * u);
            cloud(c, drift(0.75f, 10f, g), H * 0.20f, 0.7f * u);
            ground(c, hy, 0xFF86D860);
            int[] wall = {0xFFFFC9C9, 0xFFC9E4FF, 0xFFFFF2B8, 0xFFD9C9FF};
            float gy = hy + 60f * u;
            for (int i = 0; i < 4; i++) {
                float hh = (100f + 24f * (i % 2)) * u;
                house(c, W * (0.03f + 0.24f * i), gy, W * 0.19f, hh, wall[i], 0xFFE8574F, false);
            }
            float py = hy + 130f * u;
            float ph = 270f * u;
            float[] px = {W * 0.12f, W * 0.50f, W * 0.88f};
            wire(c, px[0], px[1], py - ph + 22f * u, g);
            wire(c, px[1], px[2], py - ph + 22f * u, g + 0.5f);
            for (float xx : px) pole(c, xx, py, ph);
        }

        void themeMalam(Canvas c, float g) {
            float hy = H * 0.66f;
            gradBg(c, 0xFF141A55, 0xFF3A3F8F);
            stars(c, g);
            moon(c, W * (land ? 0.82f : 0.78f), H * (land ? 0.18f : 0.13f), 58f * u);
            hill(c, hy - 80f * u, 60f * u, 1f, 0xFF2D3280);
            ground(c, hy, 0xFF2F7D5B);
            int[] wall = {0xFF6070D8, 0xFF8A64C8, 0xFF5E86D8, 0xFF7A68D0};
            float gy = hy + 70f * u;
            for (int i = 0; i < 4; i++) {
                float hh = (100f + 24f * ((i + 1) % 2)) * u;
                house(c, W * (0.03f + 0.24f * i), gy, W * 0.19f, hh, wall[i], 0xFFD65A6B, true);
            }
        }

        void themeKamar(Canvas c, float g) {
            float hy = H * 0.60f;
            fill.setShader(null);
            fill.setColor(0xFFF8E9CF);
            c.drawRect(0, 0, W, hy, fill);
            ground(c, hy, 0xFFD9A066);
            line.setColor(0x55704A22);
            for (int i = 1; i <= 5; i++) {
                float y = hy + (H - hy) * (i / 6f);
                c.drawLine(0, y, W, y, line);
            }
            line.setColor(INK);
            rrect(c, -10, hy - 28f * u, W + 10, hy, 0, 0xFFE9D3AE, true);

            // jendela dengan tirai
            float ww = 250f * u, wh = 290f * u;
            float wx = W * 0.62f - ww / 2f, wy = H * 0.09f;
            fill.setShader(new LinearGradient(0, wy, 0, wy + wh, 0xFF8FD0FF, 0xFFE4F5FF, Shader.TileMode.CLAMP));
            rf.set(wx, wy, wx + ww, wy + wh);
            c.drawRoundRect(rf, 10f * u, 10f * u, fill);
            fill.setShader(null);
            circ(c, wx + ww * 0.5f, wy + wh * 0.38f, 44f * u, 0xFFFFE066, false);
            c.drawRoundRect(rf, 10f * u, 10f * u, line);
            c.drawLine(wx + ww / 2f, wy, wx + ww / 2f, wy + wh, line);
            c.drawLine(wx, wy + wh / 2f, wx + ww, wy + wh / 2f, line);
            rrect(c, wx - 34f * u, wy - 22f * u, wx + ww * 0.2f, wy + wh + 30f * u, 14f * u, 0xFFF6A8C3, true);
            rrect(c, wx + ww * 0.8f, wy - 22f * u, wx + ww + 34f * u, wy + wh + 30f * u, 14f * u, 0xFFF6A8C3, true);

            // kasur dan lemari
            bed(c, W * 0.04f, hy + 70f * u, 300f * u);
            float lx = W * (land ? 0.86f : 0.82f);
            float ly = hy - 320f * u;
            rrect(c, lx, ly, lx + 150f * u, ly + 370f * u, 12f * u, 0xFFB5773F, true);
            c.drawLine(lx + 75f * u, ly + 12f * u, lx + 75f * u, ly + 358f * u, line);
            circ(c, lx + 62f * u, ly + 190f * u, 6f * u, 0xFFFFE066, true);
            circ(c, lx + 88f * u, ly + 190f * u, 6f * u, 0xFFFFE066, true);
        }

        void bed(Canvas c, float x, float by, float w) {
            rrect(c, x, by - 250f * u, x + w, by - 40f * u, 22f * u, 0xFFC98744, true);
            rrect(c, x + w * 0.08f, by - 150f * u, x + w * 0.58f, by - 90f * u, 26f * u, 0xFFFFFFFF, true);
            rrect(c, x - 16f * u, by - 110f * u, x + w + 16f * u, by - 10f * u, 20f * u, 0xFF58A8F8, true);
        }

        // ---------------------------------------------------------- karakter
        void kid(Canvas c, float cx, float gy, float k, float g, float mouth, boolean wave, int shirt) {
            final int skin = 0xFFFFDDBA, hair = 0xFF22223A;
            line.setStrokeWidth(4f * u / k);

            // bayangan
            c.save();
            c.translate(cx, gy);
            c.scale(k, k);
            oval(c, -90, -12, 90, 12, 0x33000000, false);

            float bob = 5f * Math.abs((float) Math.sin(g * 2.2));
            c.translate(0, -bob);

            // kaki dan sepatu
            rrect(c, -40, -92, -6, -12, 10, 0xFF3B4A8C, true);
            rrect(c, 6, -92, 40, -12, 10, 0xFF3B4A8C, true);
            oval(c, -56, -26, -4, 4, 0xFF5A3E2B, true);
            oval(c, 4, -26, 56, 4, 0xFF5A3E2B, true);

            // lengan kiri
            float angL = 8f + 6f * (float) Math.sin(g * 1.7);
            c.save();
            c.translate(-58, -195);
            c.rotate(angL);
            rrect(c, -14, -6, 14, 92, 14, shirt, true);
            circ(c, 0, 100, 15, skin, true);
            c.restore();

            // badan
            rrect(c, -58, -215, 58, -80, 30, shirt, true);

            // lengan kanan (melambai bila wave)
            float angR = -(8f + 6f * (float) Math.sin(g * 1.9 + 1));
            if (wave) angR = -(125f + 18f * (float) Math.sin(g * 9));
            c.save();
            c.translate(58, -195);
            c.rotate(angR);
            rrect(c, -14, -6, 14, 92, 14, shirt, true);
            circ(c, 0, 100, 15, skin, true);
            c.restore();

            // kepala
            circ(c, 0, -290, 94, hair, true);
            poly(c, hair, -22, -378, 8, -448, 26, -372);
            oval(c, -80, -312, 80, -202, skin, true);

            // mata (berkedip)
            float ph = g % 3.4f;
            float eye = 1f;
            if (ph > 3.2f) eye = 1f - 0.9f * (float) Math.sin(Math.PI * Math.min(1f, (ph - 3.2f) / 0.2f));
            for (int sg = -1; sg <= 1; sg += 2) {
                float ex = sg * 32, ey = -262;
                float eh = Math.max(2f, 15f * eye);
                oval(c, ex - 11, ey - eh, ex + 11, ey + eh, INK, false);
                if (eye > 0.5f) circ(c, ex - 3, ey - 5, 4, 0xFFFFFFFF, false);
                circ(c, sg * 54, -236, 13, 0x55FF7A7A, false);
            }

            // mulut
            if (mouth < 0.08f) {
                rf.set(-16, -246, 16, -222);
                c.drawArc(rf, 20, 140, false, line);
            } else {
                float hw = 13f + 6f * mouth, hh = 3f + 12f * mouth;
                oval(c, -hw, -232 - hh, hw, -232 + hh, 0xFF7A1F2B, true);
            }
            c.restore();
            line.setStrokeWidth(4f * u);
        }

        void drop(Canvas c, float x, float y, float k, float g) {
            c.save();
            c.translate(x, y + 10f * u * (float) Math.sin(g * 2.0));
            c.scale(k, k);
            line.setStrokeWidth(4f * u / k);
            path.reset();
            path.moveTo(0, -80);
            path.cubicTo(20, -40, 52, -10, 52, 24);
            path.cubicTo(52, 56, 28, 78, 0, 78);
            path.cubicTo(-28, 78, -52, 56, -52, 24);
            path.cubicTo(-52, -10, -20, -40, 0, -80);
            path.close();
            fill.setShader(null);
            fill.setColor(0xFF4DB8FF);
            c.drawPath(path, fill);
            c.drawPath(path, line);
            oval(c, -38, 0, -24, 26, 0x99FFFFFF, false);
            circ(c, -16, 28, 5, INK, false);
            circ(c, 16, 28, 5, INK, false);
            rf.set(-9, 34, 9, 50);
            c.drawArc(rf, 20, 140, false, line);
            circ(c, -30, 42, 6, 0x66FF7A7A, false);
            circ(c, 30, 42, 6, 0x66FF7A7A, false);
            c.restore();
            line.setStrokeWidth(4f * u);
        }
    }
}
