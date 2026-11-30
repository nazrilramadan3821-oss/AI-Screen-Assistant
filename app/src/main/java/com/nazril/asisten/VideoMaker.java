package com.nazril.asisten;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.media.Image;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaFormat;
import android.media.MediaMuxer;
import android.os.Handler;
import android.os.Looper;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextPaint;

import java.io.File;
import java.nio.ByteBuffer;
import java.util.List;

public class VideoMaker {

    public interface Callback {
        void onProgress(int percent);
        void onDone(File file);
        void onError(String message);
    }

    private static final int W = 720, H = 1280, FPS = 30;
    private static final float SCENE_SEC = 3.5f;
    private static final int[][] PALETTE = {
            {0xFF0A1C5A, 0xFF1E4FD8},
            {0xFF2B0A5A, 0xFF7B3FE4},
            {0xFF053B3B, 0xFF12B5A0},
            {0xFF5A1010, 0xFFE0573A},
            {0xFF0A2A5A, 0xFF35DDF8}
    };

    private static final Handler MAIN = new Handler(Looper.getMainLooper());

    public static void make(final List<String> scenes, final File out, final Callback cb) {
        new Thread(() -> {
            try {
                render(scenes, out, cb);
                MAIN.post(() -> cb.onDone(out));
            } catch (Throwable e) {
                final String msg = String.valueOf(e);
                MAIN.post(() -> cb.onError(msg));
            }
        }, "VideoMaker").start();
    }

    private static void render(List<String> scenes, File out, final Callback cb) throws Exception {
        if (scenes == null || scenes.isEmpty()) throw new IllegalArgumentException("Tidak ada adegan");
        final int perScene = Math.round(SCENE_SEC * FPS);
        final int total = perScene * scenes.size();

        MediaFormat fmt = MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_AVC, W, H);
        fmt.setInteger(MediaFormat.KEY_COLOR_FORMAT,
                MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible);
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

            Painter painter = new Painter(scenes);
            Bitmap bmp = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(bmp);
            int[] px = new int[W * H];

            for (int f = 0; f < total; f++) {
                int si = f / perScene;
                float t = (f % perScene) / (float) FPS;
                float g = f / (float) FPS;
                painter.draw(canvas, si, scenes.size(), t, g);
                bmp.getPixels(px, 0, W, 0, 0, W, H);

                int idx;
                while ((idx = enc.dequeueInputBuffer(10000)) < 0) dr.drain(false);
                Image img = enc.getInputImage(idx);
                if (img == null) throw new IllegalStateException("Encoder HP ini tidak mendukung getInputImage");
                fill(img, px);
                enc.queueInputBuffer(idx, 0, W * H * 3 / 2, f * 1000000L / FPS, 0);
                dr.drain(false);

                if (f % 6 == 0) {
                    final int pct = f * 100 / total;
                    MAIN.post(() -> cb.onProgress(pct));
                }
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

    private static void fill(Image img, int[] px) {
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

    private static float smooth(float x) {
        x = Math.min(Math.max(x, 0f), 1f);
        return x * x * (3 - 2 * x);
    }

    private static class Painter {
        final Paint bg = new Paint(Paint.ANTI_ALIAS_FLAG);
        final Paint dot = new Paint(Paint.ANTI_ALIAS_FLAG);
        final TextPaint brand = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        final TextPaint num = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        final TextPaint[] tps;
        final StaticLayout[] layouts;

        Painter(List<String> scenes) {
            brand.setColor(Color.WHITE);
            brand.setTextSize(30);
            brand.setTypeface(Typeface.DEFAULT_BOLD);
            num.setColor(Color.WHITE);
            num.setTextSize(220);
            num.setTypeface(Typeface.DEFAULT_BOLD);

            tps = new TextPaint[scenes.size()];
            layouts = new StaticLayout[scenes.size()];
            for (int i = 0; i < scenes.size(); i++) {
                String s = scenes.get(i);
                TextPaint tp = new TextPaint(Paint.ANTI_ALIAS_FLAG);
                tp.setColor(Color.WHITE);
                tp.setTypeface(Typeface.DEFAULT_BOLD);
                tp.setTextSize(s.length() > 120 ? 40 : (s.length() > 60 ? 50 : 62));
                tps[i] = tp;
                layouts[i] = new StaticLayout(s, tp, W - 120,
                        Layout.Alignment.ALIGN_NORMAL, 1.15f, 0f, false);
            }
        }

        void draw(Canvas c, int si, int count, float t, float g) {
            int[] pal = PALETTE[si % PALETTE.length];
            bg.setShader(new LinearGradient(0, 0, 0, H, pal[0], pal[1], Shader.TileMode.CLAMP));
            c.drawRect(0, 0, W, H, bg);

            dot.setColor(Color.WHITE);
            dot.setAlpha(28);
            c.drawCircle(W * 0.85f + 30f * (float) Math.sin(g * 0.8), H * 0.18f, 220, dot);
            c.drawCircle(W * 0.10f, H * 0.85f + 30f * (float) Math.cos(g * 0.7), 280, dot);

            float in = smooth(t / 0.6f);
            float outv = 1f - smooth((t - (SCENE_SEC - 0.35f)) / 0.35f);
            float a = in * outv;

            brand.setAlpha(150);
            c.drawText("AI Screen Assistant", 60, 110, brand);

            num.setAlpha((int) (40 * a));
            c.drawText(String.format("%02d", si + 1), 50, 440, num);

            StaticLayout lay = layouts[si];
            tps[si].setAlpha((int) (255 * a));
            c.save();
            c.translate(60, (H - lay.getHeight()) / 2f + (1f - in) * 70f);
            lay.draw(c);
            c.restore();

            for (int i = 0; i < count; i++) {
                float cx = W / 2f + (i - (count - 1) / 2f) * 34f;
                dot.setColor(Color.WHITE);
                dot.setAlpha(i <= si ? 230 : 70);
                c.drawCircle(cx, H - 120, 9, dot);
            }
        }
    }
  }
