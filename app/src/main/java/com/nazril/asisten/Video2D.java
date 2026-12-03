package com.nazril.asisten;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaCodecList;
import android.media.MediaFormat;
import android.media.MediaMuxer;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.text.Spannable;
import android.text.SpannableString;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.text.Layout;
import android.text.style.ForegroundColorSpan;
import android.view.Surface;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * Pembuat video 2D: menggambar tiap frame dengan Canvas (karakter robot kotak, latar bertekstur,
 * properti seperti HP/buku/lampu), lalu meng-encode ke MP4 (H.264 + AAC narasi TTS).
 * Resolusi 480p-2160p, rasio 1:1 / 16:9 / 9:16 / 4:5, FPS 24/30/60, durasi sampai 10 menit.
 */
public class Video2D {

  /** Pengaturan render: resolusi (sisi pendek), rasio, kualitas, FPS, durasi. */
  public static class Settings {
    public int shortSide = 720;          // 480, 720, 1080, 1440, 2160
    public String aspect = "9:16";       // 1:1, 16:9, 9:16, 4:5
    public String quality = "Medium";    // Low, Medium, High, Ultra
    public int fps = 30;                 // 24, 30, 60
    public int durSec = 0;               // 0 = otomatis (mengikuti narasi), selain itu durasi minimal total

    public int w() { return dim(true); }
    public int h() { return dim(false); }
    private int dim(boolean wd) {
      String[] a = aspect.split(":");
      double aw = Double.parseDouble(a[0]), ah = Double.parseDouble(a[1]);
      double w, h;
      if (aw >= ah) { h = shortSide; w = shortSide * aw / ah; } else { w = shortSide; h = shortSide * ah / aw; }
      return ((int) Math.round(wd ? w : h)) & ~1;
    }
    public int bitrate() {
      double bpp = "Low".equals(quality) ? 0.05 : "High".equals(quality) ? 0.14 : "Ultra".equals(quality) ? 0.22 : 0.09;
      return (int) Math.min(60_000_000L, Math.max(500_000L, (long) (w() * (double) h() * fps * bpp)));
    }
    public String label() { return shortSide + "p " + aspect + " " + fps + "fps " + quality; }
  }

  public interface Callback {
    void onProgress(int pct, String msg);
  }

  private static final int SR = 44100;
  private static final String AVC = "video/avc";

  // ============================================================ dukungan perangkat

  private static MediaCodecInfo findEncoder() {
    for (MediaCodecInfo ci : new MediaCodecList(MediaCodecList.REGULAR_CODECS).getCodecInfos()) {
      if (!ci.isEncoder()) continue;
      for (String t : ci.getSupportedTypes()) if (AVC.equalsIgnoreCase(t)) return ci;
    }
    return null;
  }

  /** true jika encoder H.264 di HP ini sanggup menghasilkan ukuran + fps tersebut. */
  public static boolean isSupported(int w, int h, int fps) {
    try {
      MediaCodecInfo ci = findEncoder();
      if (ci == null) return false;
      MediaCodecInfo.VideoCapabilities vc = ci.getCapabilitiesForType(AVC).getVideoCapabilities();
      return vc.isSizeSupported(w, h) && vc.areSizeAndRateSupported(w, h, fps);
    } catch (Throwable t) {
      return false;
    }
  }

  // ============================================================ render utama

  /** Blocking. Panggil dari thread latar. Mengembalikan durasi total (detik). */
  public static float render(Context ctx, List<VideoScriptAi.Scene> scenes, Settings st,
                             boolean narasi, File out, Callback cb) throws Exception {
    final int n = scenes.size();
    final float[] nat = new float[n];   // durasi alami (mengikuti panjang narasi/teks)
    final float[] dur = new float[n];   // durasi akhir tiap scene
    final short[][] pcm = new short[n][];

    // ---- 1. narasi TTS -> PCM 44.1kHz mono (0-20%)
    if (narasi) {
      cb.onProgress(1, "Menyiapkan suara narasi...");
      synthAll(ctx, scenes, pcm, cb);
    }
    float natTotal = 0;
    for (int i = 0; i < n; i++) {
      String tx = scenes.get(i).text;
      if (pcm[i] != null && pcm[i].length > 0) {
        nat[i] = Math.max(2.8f, pcm[i].length / (float) SR + 0.8f);
      } else {
        nat[i] = Math.min(7f, Math.max(3f, 1.8f + tx.length() * 0.055f));
      }
      natTotal += nat[i];
    }
    // durasi target: scene dipanjangkan proporsional (tidak pernah dipendekkan agar narasi tidak terpotong)
    float k = st.durSec > natTotal ? st.durSec / natTotal : 1f;
    float totalSec = 0;
    final float[] start = new float[n];
    for (int i = 0; i < n; i++) { dur[i] = nat[i] * k; start[i] = totalSec; totalSec += dur[i]; }

    // ---- 2. audio AAC (20-30%)
    List<Chunk> audio = null;
    MediaFormat audioFormat = null;
    boolean anyVoice = false;
    for (short[] p : pcm) if (p != null && p.length > 0) anyVoice = true;
    if (anyVoice) {
      cb.onProgress(20, "Memproses audio...");
      int total = 0;
      for (int i = 0; i < n; i++) {
        if (pcm[i] == null) continue;
        total = Math.max(total, (int) (start[i] * SR) + SR / 10 + pcm[i].length);
      }
      short[] mix = new short[total];
      for (int i = 0; i < n; i++) {
        if (pcm[i] == null) continue;
        int off = (int) (start[i] * SR) + SR / 10;
        System.arraycopy(pcm[i], 0, mix, off, pcm[i].length);
        pcm[i] = null;
      }
      AudioResult ar = encodeAudio(mix);
      audio = ar.chunks;
      audioFormat = ar.format;
    }

    // ---- 3. video (30-98%)
    encodeVideo(scenes, nat, dur, start, totalSec, st, audio, audioFormat, out, cb);
    cb.onProgress(100, "Selesai");
    return totalSec;
  }

  // ============================================================ TTS

  private static void synthAll(Context ctx, List<VideoScriptAi.Scene> scenes, short[][] pcm, Callback cb) throws Exception {
    final CountDownLatch ready = new CountDownLatch(1);
    final boolean[] ok = {false};
    final TextToSpeech[] holder = new TextToSpeech[1];
    holder[0] = new TextToSpeech(ctx.getApplicationContext(), status -> {
      ok[0] = status == TextToSpeech.SUCCESS;
      ready.countDown();
    });
    try {
      if (!ready.await(10, TimeUnit.SECONDS) || !ok[0]) return;   // tanpa suara
      TextToSpeech tts = holder[0];
      tts.setLanguage(new Locale("id", "ID"));
      final CountDownLatch[] done = new CountDownLatch[1];
      tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
        @Override public void onStart(String id) {}
        @Override public void onDone(String id) { if (done[0] != null) done[0].countDown(); }
        @Override public void onError(String id) { if (done[0] != null) done[0].countDown(); }
      });
      for (int i = 0; i < scenes.size(); i++) {
        File f = new File(ctx.getCacheDir(), "tts_" + i + ".wav");
        if (f.exists()) f.delete();
        done[0] = new CountDownLatch(1);
        int r = tts.synthesizeToFile(scenes.get(i).text, new Bundle(), f, "s" + i);
        if (r == TextToSpeech.SUCCESS) {
          done[0].await(30, TimeUnit.SECONDS);
          try { pcm[i] = wavTo44k(f); } catch (Exception e) { pcm[i] = null; }
        }
        f.delete();
        cb.onProgress(1 + (int) (18f * (i + 1) / scenes.size()), "Membuat suara narasi " + (i + 1) + "/" + scenes.size());
      }
    } finally {
      try { holder[0].shutdown(); } catch (Throwable ignored) {}
    }
  }

  private static short[] wavTo44k(File f) throws Exception {
    byte[] b;
    try (FileInputStream in = new FileInputStream(f)) {
      ByteArrayOutputStream bo = new ByteArrayOutputStream();
      byte[] buf = new byte[8192];
      int r;
      while ((r = in.read(buf)) > 0) bo.write(buf, 0, r);
      b = bo.toByteArray();
    }
    if (b.length < 44) return null;
    int pos = 12, ch = 1, sr = 22050, bits = 16, dataOff = -1, dataLen = 0;
    while (pos + 8 <= b.length) {
      String id = new String(b, pos, 4, "US-ASCII");
      int len = le32(b, pos + 4);
      if (id.equals("fmt ")) {
        ch = le16(b, pos + 10);
        sr = le32(b, pos + 12);
        bits = le16(b, pos + 22);
      } else if (id.equals("data")) {
        dataOff = pos + 8;
        dataLen = (len <= 0 || len > b.length - dataOff) ? b.length - dataOff : len;
        break;
      }
      pos += 8 + Math.max(len, 0) + (len & 1);
    }
    if (dataOff < 0 || bits != 16 || ch < 1 || sr < 8000) return null;
    int frames = dataLen / (2 * ch);
    if (frames < 10) return null;
    short[] mono = new short[frames];
    for (int i = 0; i < frames; i++) mono[i] = (short) le16(b, dataOff + i * 2 * ch);
    int outN = (int) ((long) frames * SR / sr);
    short[] o = new short[outN];
    for (int i = 0; i < outN; i++) {
      double p = (double) i * sr / SR;
      int i0 = (int) p;
      double fr = p - i0;
      int s0 = mono[Math.min(i0, frames - 1)];
      int s1 = mono[Math.min(i0 + 1, frames - 1)];
      o[i] = (short) (s0 + (s1 - s0) * fr);
    }
    return o;
  }

  private static int le16(byte[] b, int p) { return (b[p] & 0xFF) | (b[p + 1] << 8); }   // bertanda untuk sampel
  private static int le32(byte[] b, int p) {
    return (b[p] & 0xFF) | ((b[p + 1] & 0xFF) << 8) | ((b[p + 2] & 0xFF) << 16) | ((b[p + 3] & 0xFF) << 24);
  }

  // ============================================================ audio encoder

  private static class Chunk {
    byte[] data; long pts; int flags;
    Chunk(byte[] d, long p, int f) { data = d; pts = p; flags = f; }
  }
  private static class AudioResult {
    List<Chunk> chunks = new ArrayList<>();
    MediaFormat format;
  }

  private static AudioResult encodeAudio(short[] pcm) throws Exception {
    MediaFormat f = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, SR, 1);
    f.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC);
    f.setInteger(MediaFormat.KEY_BIT_RATE, 96000);
    f.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16384);
    MediaCodec ac = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC);
    AudioResult res = new AudioResult();
    try {
      ac.configure(f, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
      ac.start();
      int pos = 0;
      boolean inDone = false, outDone = false;
      MediaCodec.BufferInfo bi = new MediaCodec.BufferInfo();
      while (!outDone) {
        if (!inDone) {
          int ii = ac.dequeueInputBuffer(10000);
          if (ii >= 0) {
            ByteBuffer ib = ac.getInputBuffer(ii);
            ib.clear();
            int len = Math.min(ib.capacity() / 2, pcm.length - pos);
            long pts = (long) pos * 1_000_000L / SR;
            if (len <= 0) {
              ac.queueInputBuffer(ii, 0, 0, pts, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
              inDone = true;
            } else {
              ib.order(java.nio.ByteOrder.LITTLE_ENDIAN).asShortBuffer().put(pcm, pos, len);
              ac.queueInputBuffer(ii, 0, len * 2, pts, 0);
              pos += len;
            }
          }
        }
        int oi = ac.dequeueOutputBuffer(bi, 10000);
        if (oi == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
          res.format = ac.getOutputFormat();
        } else if (oi >= 0) {
          if ((bi.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0) bi.size = 0;
          if (bi.size > 0) {
            ByteBuffer ob = ac.getOutputBuffer(oi);
            byte[] d = new byte[bi.size];
            ob.position(bi.offset);
            ob.limit(bi.offset + bi.size);
            ob.get(d);
            res.chunks.add(new Chunk(d, bi.presentationTimeUs, bi.flags & ~MediaCodec.BUFFER_FLAG_END_OF_STREAM));
          }
          ac.releaseOutputBuffer(oi, false);
          if ((bi.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) outDone = true;
        }
      }
    } finally {
      try { ac.stop(); } catch (Throwable ignored) {}
      ac.release();
    }
    if (res.format == null) throw new Exception("Encoder audio gagal");
    return res;
  }

  // ============================================================ video encoder

  private static void encodeVideo(List<VideoScriptAi.Scene> scenes, float[] nat, float[] dur, float[] start, float totalSec,
                                  Settings q, List<Chunk> audio, MediaFormat audioFormat,
                                  File out, Callback cb) throws Exception {
    final int FPS = q.fps;
    final int W = q.w(), H = q.h();
    MediaFormat vf = MediaFormat.createVideoFormat(AVC, W, H);
    int br = q.bitrate();
    try {
      MediaCodecInfo ci = findEncoder();
      if (ci != null) {
        br = ci.getCapabilitiesForType(AVC).getVideoCapabilities().getBitrateRange().clamp(br);
      }
    } catch (Throwable ignored) {}
    vf.setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface);
    vf.setInteger(MediaFormat.KEY_BIT_RATE, br);
    vf.setInteger(MediaFormat.KEY_FRAME_RATE, FPS);
    vf.setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 1);

    MediaCodec enc = MediaCodec.createEncoderByType(AVC);
    Surface surface = null;
    MediaMuxer muxer = null;
    boolean muxStarted = false;
    try {
      try {
        enc.configure(vf, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
      } catch (Exception e) {
        throw new Exception("HP ini tidak mendukung " + q.label() + ". Pilih resolusi atau FPS yang lebih rendah.");
      }
      surface = enc.createInputSurface();
      enc.start();
      if (out.exists()) out.delete();
      muxer = new MediaMuxer(out.getAbsolutePath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);

      Painter pt = new Painter();
      int totalFrames = Math.round(totalSec * FPS);
      MediaCodec.BufferInfo bi = new MediaCodec.BufferInfo();
      State st2 = new State();
      float vw, vh;   // kanvas virtual: sisi pendek selalu 1080
      if (W >= H) { vh = 1080f; vw = 1080f * W / H; } else { vw = 1080f; vh = 1080f * H / W; }
      float sx = W / vw, sy = H / vh;
      int sceneIdx = 0;

      for (int f = 0; f < totalFrames; f++) {
        float t = f / (float) FPS;
        while (sceneIdx < scenes.size() - 1 && t >= start[sceneIdx] + dur[sceneIdx]) sceneIdx++;
        float ts = t - start[sceneIdx];

        Canvas c = surface.lockHardwareCanvas();
        try {
          c.save();
          c.scale(sx, sy);
          pt.drawFrame(c, vw, vh, scenes.get(sceneIdx), sceneIdx, scenes.size(), ts, dur[sceneIdx], nat[sceneIdx], t);
          c.restore();
        } finally {
          surface.unlockCanvasAndPost(c);
        }
        muxer = drain(enc, bi, muxer, st2, audio, audioFormat, false, FPS);
        if (f % 15 == 0) cb.onProgress(30 + (int) (68f * f / totalFrames),
            "Membuat video " + q.label() + "... " + (30 + (int) (68f * f / totalFrames)) + "%");
      }
      enc.signalEndOfInputStream();
      muxer = drain(enc, bi, muxer, st2, audio, audioFormat, true, FPS);
      muxStarted = st2.started;
    } finally {
      try { enc.stop(); } catch (Throwable ignored) {}
      enc.release();
      if (surface != null) surface.release();
      if (muxer != null) {
        try { if (muxStarted) muxer.stop(); } catch (Throwable ignored) {}
        muxer.release();
      }
    }
  }

  private static class State {
    boolean started;
    int vTrack = -1, aTrack = -1;
    long frameCount;
  }

  private static MediaMuxer drain(MediaCodec enc, MediaCodec.BufferInfo bi, MediaMuxer mux, State st,
                                  List<Chunk> audio, MediaFormat audioFormat, boolean end, int FPS) {
    while (true) {
      int oi = enc.dequeueOutputBuffer(bi, end ? 10000 : 0);
      if (oi == MediaCodec.INFO_TRY_AGAIN_LATER) {
        if (!end) return mux;
        continue;
      }
      if (oi == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
        st.vTrack = mux.addTrack(enc.getOutputFormat());
        if (audio != null && audioFormat != null) st.aTrack = mux.addTrack(audioFormat);
        mux.start();
        st.started = true;
        if (st.aTrack >= 0) {
          MediaCodec.BufferInfo ab = new MediaCodec.BufferInfo();
          for (Chunk ch : audio) {
            ab.set(0, ch.data.length, ch.pts, ch.flags);
            mux.writeSampleData(st.aTrack, ByteBuffer.wrap(ch.data), ab);
          }
        }
        continue;
      }
      if (oi < 0) continue;
      ByteBuffer ob = enc.getOutputBuffer(oi);
      if ((bi.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0) bi.size = 0;
      if (bi.size > 0 && st.started) {
        ob.position(bi.offset);
        ob.limit(bi.offset + bi.size);
        // timestamp dari penghitung frame, supaya durasi tepat walau render lebih cepat dari real-time
        bi.presentationTimeUs = st.frameCount * 1_000_000L / FPS;
        st.frameCount++;
        mux.writeSampleData(st.vTrack, ob, bi);
      }
      enc.releaseOutputBuffer(oi, false);
      if ((bi.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) return mux;
    }
  }

  // ============================================================ penggambar frame (virtual 1080x1920)

  private static class Painter {
    final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    final Paint tex = new Paint();
    final TextPaint tp = new TextPaint(Paint.ANTI_ALIAS_FLAG);
    final RectF r = new RectF();
    final Path path = new Path();
    final Matrix m = new Matrix();
    final BitmapShader texShader;
    final Typeface bold = Typeface.create(Typeface.DEFAULT, Typeface.BOLD);

    // palet: {atas, bawah, aksen}
    final int[][] PAL = {
        {0xFF1E3A8A, 0xFF3B82F6, 0xFFFBBF24},   // biru
        {0xFF4C1D95, 0xFF8B5CF6, 0xFF34D399},   // ungu
        {0xFF064E3B, 0xFF10B981, 0xFFFDE047},   // hijau
        {0xFF9A3412, 0xFFFB923C, 0xFF60A5FA},   // oranye
        {0xFF134E4A, 0xFF2DD4BF, 0xFFF472B6}    // teal
    };

    String cacheText = null;
    int cacheVis = -1;
    int cacheW = -1;
    StaticLayout cacheLayout = null;

    Painter() {
      Bitmap tile = Bitmap.createBitmap(72, 72, Bitmap.Config.ARGB_8888);
      Canvas tc = new Canvas(tile);
      Paint d = new Paint(Paint.ANTI_ALIAS_FLAG);
      d.setColor(0x26FFFFFF);
      tc.drawCircle(18, 18, 6, d);
      tc.drawRect(48, 48, 58, 58, d);
      d.setColor(0x14FFFFFF);
      tc.drawRect(0, 35, 72, 37, d);
      texShader = new BitmapShader(tile, Shader.TileMode.REPEAT, Shader.TileMode.REPEAT);
      tex.setShader(texShader);
      tp.setTypeface(bold);
    }

    static float clamp(float x) { return x < 0 ? 0 : (x > 1 ? 1 : x); }
    static float pop(float x) {            // easeOutBack
      x = clamp(x);
      float c1 = 1.70158f, c3 = c1 + 1f;
      float y = x - 1f;
      return 1f + c3 * y * y * y + c1 * y * y;
    }

    void rr(Canvas c, float l, float t, float rt, float b, float rad, int col) {
      p.setStyle(Paint.Style.FILL);
      p.setColor(col);
      r.set(l, t, rt, b);
      c.drawRoundRect(r, rad, rad, p);
    }

    void drawFrame(Canvas c, float VW, float VH, VideoScriptAi.Scene s, int idx, int total, float ts, float dur, float nat, float gt) {
      int pi = Math.max(0, VideoScriptAi.BGS.indexOf(s.bg));
      int[] pal = PAL[pi];
      int accent = pal[2];

      // ---- latar gradasi + tekstur
      p.setShader(new LinearGradient(0, 0, 0, VH, pal[0], pal[1], Shader.TileMode.CLAMP));
      p.setStyle(Paint.Style.FILL);
      c.drawRect(0, 0, VW, VH, p);
      p.setShader(null);
      m.setTranslate(gt * 14f, gt * 22f);
      texShader.setLocalMatrix(m);
      c.drawRect(0, 0, VW, VH, tex);

      // kotak melayang
      for (int i = 0; i < 9; i++) {
        float sp = 30 + (i * 37) % 50;
        float x = (i * 173 + 60) % (VW - 40);
        float y = VH - 20 - ((gt * sp + i * 230) % (VH + 80));
        float sz = 36 + (i * 29) % 60;
        c.save();
        c.translate(x, y);
        c.rotate(gt * (20 + i * 7));
        rr(c, -sz / 2, -sz / 2, sz / 2, sz / 2, 10, 0x22FFFFFF);
        c.restore();
      }

      // ---- HUD: titik progres + label jenis scene
      boolean tall = VH >= VW * 1.2f;
      float hb = tall ? 250 : 180;                     // batas bawah header
      float dotGap = 44;
      float x0 = VW / 2 - (total - 1) * dotGap / 2f;
      for (int i = 0; i < total; i++) {
        p.setColor(i == idx ? accent : (i < idx ? 0xFFFFFFFF : 0x55FFFFFF));
        c.drawCircle(x0 + i * dotGap, hb - 140, i == idx ? 14 : 10, p);
      }
      String label = "pembuka".equals(s.kind) ? "PEMBUKA" : "contoh".equals(s.kind) ? "CONTOH"
          : "penutup".equals(s.kind) ? "PENUTUP" : "MATERI";
      tp.setColor(0xFF0F172A);
      tp.setTextSize(40);
      float lw = tp.measureText(label) + 70;
      float lx = VW / 2 - lw / 2;
      rr(c, lx, hb - 80, lx + lw, hb - 4, 38, accent);
      c.drawText(label, lx + 35, hb - 27, tp);

      // tata letak adaptif
      float cardH = Math.min(450f, VH * 0.30f);
      float cardTop = VH - cardH - (tall ? 110 : 60);
      float stageH = cardTop - hb;
      float rs = Math.min(1f, stageH / 700f);
      float ps = Math.min(1f, stageH / 480f);

      // ---- panggung: robot + properti
      boolean hasProp = !"none".equals(s.visual);
      float robotX = hasProp ? VW * (tall ? 0.33f : 0.30f) : VW / 2;
      float enter = (ts - 0.05f) / 0.55f;
      boolean speaking = ts < nat - 0.6f;               // mulut bergerak hanya selama narasi
      c.save();
      c.translate(robotX, cardTop - 50);
      c.scale(rs, rs);
      drawRobot(c, 0, 0, gt, enter, s.mood, speaking, accent);
      c.restore();
      if (hasProp) {
        float pe = pop((ts - 0.35f) / 0.5f) * ps;
        float py = hb + stageH * 0.48f + (float) Math.sin(gt * 2.2f) * 16;
        c.save();
        c.translate(VW * (tall ? 0.73f : 0.70f), py);
        c.scale(pe, pe);
        drawProp(c, s.visual, gt, accent);
        c.restore();
      }

      // ---- kartu teks (mengetik per kata)
      rr(c, 70, cardTop, VW - 70, cardTop + cardH, 56, 0xF2FFFFFF);
      rr(c, 70, cardTop, 106, cardTop + cardH, 18, accent);
      drawText(c, s.text, ts, nat, VW - 70 - 70 - 120, cardTop, cardH);

      // ---- fade masuk/keluar
      float fade = 1f - clamp(ts / 0.3f);
      float fo = clamp((ts - (dur - 0.25f)) / 0.25f);
      float a = Math.max(fade, fo);
      if (a > 0) {
        p.setColor(((int) (a * 255) << 24) | 0x000000);
        c.drawRect(0, 0, VW, VH, p);
      }
    }

    void drawText(Canvas c, String text, float ts, float nat, float width, float top, float cardH) {
      int len = text.length();
      float revealT = Math.max(1.0f, nat * 0.65f - 0.3f);
      int vis = (int) (len * clamp((ts - 0.3f) / revealT));
      if (vis > 0 && vis < len) { while (vis < len && !Character.isWhitespace(text.charAt(vis))) vis++; }
      if (vis >= len) vis = len;
      tp.setColor(0xFF0F172A);
      tp.setTextSize((len > 70 ? 50 : 58) * (cardH < 400 ? 0.8f : 1f));
      if (cacheLayout == null || !text.equals(cacheText) || vis != cacheVis || cacheW != (int) width) {
        cacheW = (int) width;
        SpannableString sp = new SpannableString(text);
        if (vis < len) sp.setSpan(new ForegroundColorSpan(0x00000000), vis, len, Spannable.SPAN_EXCLUSIVE_EXCLUSIVE);
        cacheLayout = StaticLayout.Builder.obtain(sp, 0, len, tp, (int) width)
            .setAlignment(Layout.Alignment.ALIGN_NORMAL).setLineSpacing(0, 1.12f).build();
        cacheText = text;
        cacheVis = vis;
      }
      float h = cacheLayout.getHeight();
      c.save();
      c.translate(140, top + (cardH - h) / 2f);
      cacheLayout.draw(c);
      c.restore();
    }

    // -------------------------------------------------- karakter robot kotak
    void drawRobot(Canvas c, float cx, float baseY, float t, float enter, String mood, boolean speaking, int accent) {
      float s = pop(enter);
      if (s <= 0.01f) return;
      c.save();
      c.translate(cx, baseY);
      c.scale(s, s);
      // bayangan
      p.setColor(0x44000000);
      r.set(-150, -14, 150, 26);
      c.drawOval(r, p);
      float bounce = -Math.abs((float) Math.sin(t * 3.2f)) * 16f;
      c.translate(0, bounce);

      // kaki
      rr(c, -95, -70, -35, 0, 14, 0xFF334155);
      rr(c, 35, -70, 95, 0, 14, 0xFF334155);
      rr(c, -105, -22, -25, 4, 10, accent);
      rr(c, 25, -22, 105, 4, 10, accent);
      // badan
      rr(c, -125, -340, 125, -55, 40, 0xFFF1F5F9);
      rr(c, -78, -295, 78, -175, 22, 0xFF0F172A);
      for (int i = 0; i < 3; i++) {
        boolean on = ((int) (t * 2 + i) % 3) == 0;
        p.setColor(on ? accent : 0xFF475569);
        c.drawRect(-52 + i * 40, -262, -24 + i * 40, -234, p);
      }
      rr(c, -52, -215, 52, -197, 9, 0xFF475569);
      // lengan kiri
      c.save();
      c.translate(-135, -300);
      c.rotate(14 + (float) Math.sin(t * 2) * 4);
      rr(c, -20, 0, 20, 140, 18, 0xFFCBD5E1);
      rr(c, -28, 128, 28, 176, 16, accent);
      c.restore();
      // lengan kanan melambai
      c.save();
      c.translate(135, -300);
      boolean wave = "happy".equals(mood) || "wow".equals(mood);
      c.rotate(wave ? -150 + (float) Math.sin(t * 7) * 22 : -20);
      rr(c, -20, 0, 20, 140, 18, 0xFFCBD5E1);
      rr(c, -28, 128, 28, 176, 16, accent);
      c.restore();

      // kepala
      float hb = (float) Math.sin(t * 2.4f) * 6f;
      c.save();
      c.translate(0, -340 + hb);
      if ("think".equals(mood)) c.rotate((float) Math.sin(t * 1.5f) * 4f);
      // antena
      p.setColor(0xFF94A3B8);
      c.drawRect(-5, -290, 5, -230, p);
      p.setColor(accent);
      c.drawCircle(0, -300, 17 + (float) Math.sin(t * 6) * 4, p);
      // telinga
      rr(c, -178, -150, -146, -70, 12, accent);
      rr(c, 146, -150, 178, -70, 12, accent);
      // kepala + layar wajah
      rr(c, -150, -235, 150, 0, 48, 0xFFF8FAFC);
      rr(c, -118, -198, 118, -34, 30, 0xFF0F172A);
      drawFace(c, t, mood, speaking);
      c.restore();
      c.restore();
    }

    void drawFace(Canvas c, float t, String mood, boolean speaking) {
      int cy = 0xFF22D3EE;
      float blink = (t % 3.4f) < 0.12f ? 0.12f : 1f;
      p.setColor(cy);
      p.setStyle(Paint.Style.FILL);
      if ("wow".equals(mood)) {
        c.drawCircle(-52, -128, 26 * blink + 2, p);
        c.drawCircle(52, -128, 26 * blink + 2, p);
      } else if ("think".equals(mood)) {
        rr(c, -78, -148, -30, -148 + 40 * blink, 8, cy);
        rr(c, 30, -140, 70, -140 + 28 * blink, 8, cy);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(8);
        p.setStrokeCap(Paint.Cap.ROUND);
        c.drawLine(24, -170, 76, -182, p);
        p.setStyle(Paint.Style.FILL);
      } else {   // happy: mata kotak
        rr(c, -76, -150, -32, -150 + 44 * blink, 10, cy);
        rr(c, 32, -150, 76, -150 + 44 * blink, 10, cy);
      }
      // mulut
      if (speaking) {
        float open = 8 + 28 * Math.abs((float) Math.sin(t * 13f));
        rr(c, -34, -78, 34, -78 + open, 12, cy);
      } else {
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(9);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setColor(cy);
        r.set(-34, -92, 34, -52);
        c.drawArc(r, 20, 140, false, p);
        p.setStyle(Paint.Style.FILL);
      }
    }

    // -------------------------------------------------- properti
    void drawProp(Canvas c, String v, float t, int accent) {
      switch (v) {
        case "phone": {
          rr(c, -115, -210, 115, 210, 38, 0xFF0F172A);
          rr(c, -96, -176, 96, 176, 20, 0xFFE0F2FE);
          rr(c, -96, -176, 96, -120, 20, accent);
          for (int i = 0; i < 5; i++) rr(c, -74, -90 + i * 54, 74 - (i % 2) * 36, -70 + i * 54, 10, 0xFF94A3B8);
          float y = -176 + (t * 120f) % 340f;
          rr(c, -96, y, 96, y + 12, 6, (accent & 0x00FFFFFF) | 0x99000000);
          p.setColor(0xFF334155);
          c.drawCircle(0, -193, 6, p);
          break;
        }
        case "book": {
          c.save(); c.rotate(-4);
          rr(c, -190, -120, 0, 130, 14, 0xFFFFFFFF);
          rr(c, 0, -120, 190, 130, 14, 0xFFFEF3C7);
          p.setColor(0xFF475569);
          c.drawRect(-4, -120, 4, 130, p);
          for (int i = 0; i < 5; i++) {
            rr(c, -160, -80 + i * 38, -30, -68 + i * 38, 6, 0xFFCBD5E1);
            rr(c, 30, -80 + i * 38, 160 - (i % 2) * 40, -68 + i * 38, 6, 0xFFD6C28A);
          }
          rr(c, 120, -120, 150, -50, 4, accent);
          c.restore();
          c.save(); c.translate(150, 120); c.rotate(-40 + (float) Math.sin(t * 5) * 5);
          rr(c, -10, -110, 10, 60, 4, 0xFFFBBF24);
          rr(c, -10, -130, 10, -110, 4, 0xFFF472B6);
          path.reset(); path.moveTo(-10, 60); path.lineTo(10, 60); path.lineTo(0, 86); path.close();
          p.setColor(0xFF334155); c.drawPath(path, p);
          c.restore();
          break;
        }
        case "question": {
          p.setColor(0x33FFFFFF);
          c.drawCircle(0, 0, 170, p);
          p.setColor(accent);
          p.setTypeface(bold);
          p.setTextAlign(Paint.Align.CENTER);
          p.setTextSize(330 + (float) Math.sin(t * 4) * 14);
          c.drawText("?", 0, 115, p);
          p.setTextAlign(Paint.Align.LEFT);
          break;
        }
        case "article": {
          rr(c, -160, -210, 160, 210, 20, 0xFFFFFFFF);
          rr(c, -125, -170, 40, -140, 8, accent);
          rr(c, -125, -110, 125, -20, 10, 0xFFBAE6FD);
          int hl = (int) (t * 2.5f) % 6;
          for (int i = 0; i < 6; i++) {
            float y = 10 + i * 30;
            if (i == hl) rr(c, -130, y - 4, 130 - (i % 3) * 30, y + 20, 6, 0x88FDE047);
            rr(c, -125, y, 125 - (i % 3) * 30, y + 14, 6, 0xFF94A3B8);
          }
          break;
        }
        case "bulb": {
          float g = 170 + (float) Math.sin(t * 4) * 12;
          p.setColor(0x33FDE047);
          c.drawCircle(0, -40, g, p);
          p.setColor(0xFFFDE047);
          c.drawCircle(0, -40, 110, p);
          rr(c, -52, 50, 52, 120, 16, 0xFF94A3B8);
          rr(c, -40, 124, 40, 150, 12, 0xFF64748B);
          p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(10); p.setStrokeCap(Paint.Cap.ROUND);
          p.setColor(0xFFFDE68A);
          for (int i = 0; i < 8; i++) {
            c.save(); c.rotate(i * 45 + t * 25); c.drawLine(0, -170, 0, -205, p); c.restore();
          }
          p.setStyle(Paint.Style.FILL);
          break;
        }
        case "star": {
          float sc = 1f + (float) Math.sin(t * 4) * 0.08f;
          c.save(); c.rotate(t * 25); c.scale(sc, sc);
          path.reset();
          for (int i = 0; i < 10; i++) {
            double ang = Math.PI * i / 5 - Math.PI / 2;
            float rad = (i % 2 == 0) ? 170 : 72;
            float x = (float) Math.cos(ang) * rad, y = (float) Math.sin(ang) * rad;
            if (i == 0) path.moveTo(x, y); else path.lineTo(x, y);
          }
          path.close();
          p.setStyle(Paint.Style.FILL); p.setColor(accent);
          c.drawPath(path, p);
          c.restore();
          break;
        }
        case "check": {
          p.setColor(0xFF22C55E);
          c.drawCircle(0, 0, 150, p);
          float q = clamp(t * 1.4f % 2f);
          p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(30); p.setStrokeCap(Paint.Cap.ROUND);
          p.setStrokeJoin(Paint.Join.ROUND); p.setColor(0xFFFFFFFF);
          path.reset(); path.moveTo(-62, 4);
          if (q < 0.4f) { float k = q / 0.4f; path.lineTo(-62 + 47 * k, 4 + 46 * k); }
          else { float k = (q - 0.4f) / 0.6f; path.lineTo(-15, 50); path.lineTo(-15 + 85 * k, 50 - 95 * k); }
          c.drawPath(path, p);
          p.setStyle(Paint.Style.FILL);
          break;
        }
        case "heart": {
          float sc = 1f + (float) Math.sin(t * 6) * 0.09f;
          c.save(); c.scale(sc, sc);
          path.reset();
          path.moveTo(0, 100);
          path.cubicTo(-190, -20, -100, -150, 0, -55);
          path.cubicTo(100, -150, 190, -20, 0, 100);
          p.setStyle(Paint.Style.FILL); p.setColor(0xFFF43F5E);
          c.drawPath(path, p);
          c.restore();
          break;
        }
        case "chat": {
          rr(c, -190, -170, 60, -30, 36, 0xFFFFFFFF);
          path.reset(); path.moveTo(-150, -32); path.lineTo(-170, 20); path.lineTo(-100, -32); path.close();
          p.setColor(0xFFFFFFFF); c.drawPath(path, p);
          for (int i = 0; i < 3; i++) {
            p.setColor(0xFF64748B);
            c.drawCircle(-110 + i * 50, -100 - Math.max(0f, (float) Math.sin(t * 6 - i)) * 14, 12, p);
          }
          rr(c, -60, 20, 190, 160, 36, accent);
          path.reset(); path.moveTo(150, 158); path.lineTo(176, 206); path.lineTo(100, 158); path.close();
          p.setColor(accent); c.drawPath(path, p);
          rr(c, -20, 62, 150, 78, 8, 0x99FFFFFF);
          rr(c, -20, 100, 100, 116, 8, 0x99FFFFFF);
          break;
        }
        default: break;
      }
    }
  }
}
