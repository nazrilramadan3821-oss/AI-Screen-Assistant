package com.nazril.asisten;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaCodecList;
import android.media.MediaFormat;
import android.media.MediaMuxer;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.view.Surface;

import java.io.File;
import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;

/**
 * Pembuat video animasi 3D stickman (gaya hitam-abu, pertarungan katana, kamera sinematik).
 * Pola sama dengan Video2D: menggambar tiap frame ke Canvas lalu encode ke MP4 (H.264 + AAC).
 * Seluruh 3D dihitung oleh Stick3D (proyeksi perspektif di CPU, tanpa OpenGL/Blender).
 *
 * Fitur: aksi (jalan, lari, lompat, salto, tebas, tikam, tendang, tendang putar, pukul, jatuh), adu pedang dengan percikan,
 * bayangan gerak, garis kecepatan, 4 tema latar (abu, malam, senja, salju), 7 sudut kamera, subtitle dari teks naskah.
 *
 * Pemakaian:
 *   List<Stick3D.Shot> shots = Stick3D.dariTeks("Samurai menghunus katana. Dia menebas lawannya. Lawan jatuh.");
 *   Video3D.Settings st = new Video3D.Settings();
 *   Video3D.render(ctx, shots, st, new File(getFilesDir(), "hasil.mp4"), (pct, msg) -> { ... });   // thread latar!
 */
public class Video3D {

  public static class Settings {
    public int shortSide = 720;          // 480, 720, 1080, 1440
    public String aspect = "9:16";       // 1:1, 16:9, 9:16, 4:5
    public String quality = "Medium";    // Low, Medium, High, Ultra
    public int fps = 30;                 // 24, 30, 60
    public int durSec = 0;               // 0 = sesuai naskah; selain itu total durasi minimal (detik)
    public boolean sfx = true;           // efek suara buatan kode: desing pedang, benturan, langkah, angin
    public float sfxVol = 0.8f;          // 0..1.5
    public boolean grain = true;         // bintik film tipis + vignette
    public boolean subtitle = true;      // tampilkan teks naskah tiap adegan sebagai subtitle di bawah layar
    public String tema = "auto";         // auto (dari kata di naskah) | abu | malam | senja | salju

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

  public interface Callback { void onProgress(int pct, String msg); }

  private static final int SR = 44100;
  private static final String AVC = "video/avc";

  // ============================================================ adaptor dari VideoScriptAi (cukup memakai teks adegan)

  /** Ubah adegan Video2D (VideoScriptAi.Scene) menjadi Shot 3D: hanya kolom `text` yang dipakai. */
  public static List<Stick3D.Shot> dariAdegan(List<VideoScriptAi.Scene> scenes) {
    List<Stick3D.Shot> out = new ArrayList<>();
    if (scenes == null) return out;
    for (VideoScriptAi.Scene sc : scenes) out.add(Stick3D.dariKalimat(sc.text));
    return out;
  }

  // ============================================================ dukungan perangkat

  private static MediaCodecInfo findEncoder() {
    for (MediaCodecInfo ci : new MediaCodecList(MediaCodecList.REGULAR_CODECS).getCodecInfos()) {
      if (!ci.isEncoder()) continue;
      for (String t : ci.getSupportedTypes()) if (AVC.equalsIgnoreCase(t)) return ci;
    }
    return null;
  }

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

  // ============================================================ penggambar frame

  /** Menggambar satu Frame hasil Stick3D (langit, tanah, tokoh, efek) ke kanvas berukuran W x H. */
  static void gambar(Canvas c, Stick3D.Frame f, int W, int H, Paint p, boolean grain, int frameNo) {
    gambar(c, f, W, H, p, grain, frameNo, null);
  }

  static void gambar(Canvas c, Stick3D.Frame f, int W, int H, Paint p, boolean grain, int frameNo, String sub) {
    c.save();
    if (Math.abs(f.tiltDeg) > 0.05f) {
      c.rotate(-f.tiltDeg, W / 2f, H / 2f);
      c.scale(1.12f, 1.12f, W / 2f, H / 2f);   // sedikit diperbesar supaya sudut tidak kosong saat miring
    }
    float hz = Math.max(-H, Math.min(2f * H, f.horizon));
    p.setStyle(Paint.Style.FILL);
    p.setShader(new LinearGradient(0, Math.min(0, hz - H), 0, Math.max(1f, hz), f.skyTop, f.skyBot, Shader.TileMode.CLAMP));
    c.drawRect(-W, -H, 2f * W, hz + 1f, p);
    p.setShader(new LinearGradient(0, hz, 0, Math.max(hz + 1f, H * 1.5f), f.gndTop, f.gndBot, Shader.TileMode.CLAMP));
    c.drawRect(-W, hz, 2f * W, 3f * H, p);
    p.setShader(null);

    RectF r = new RectF();
    for (Stick3D.Prim q : f.prims) {
      p.setColor(q.color);
      if (q.type == Stick3D.LINE) {
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setStrokeWidth(q.w);
        c.drawLine(q.x1, q.y1, q.x2, q.y2, p);
      } else if (q.type == Stick3D.DISC) {
        p.setStyle(Paint.Style.FILL);
        c.drawCircle(q.x1, q.y1, q.w, p);
      } else {
        p.setStyle(Paint.Style.FILL);
        r.set(q.x1 - q.x2, q.y1 - q.y2, q.x1 + q.x2, q.y1 + q.y2);
        c.drawOval(r, p);
      }
    }
    c.restore();

    p.setStyle(Paint.Style.FILL);
    if (f.flash > 0.01f) {
      p.setColor(((int) (Math.min(1f, f.flash) * 235) << 24) | 0xFFFFFF);
      c.drawRect(0, 0, W, H, p);
    }
    if (grain) {
      float rad = (float) Math.hypot(W, H) * 0.62f;
      p.setShader(new RadialGradient(W / 2f, H / 2f, rad, new int[]{0x00000000, 0x00000000, ((int) (f.dark * 255) << 24)},
          new float[]{0f, 0.55f, 1f}, Shader.TileMode.CLAMP));
      c.drawRect(0, 0, W, H, p);
      p.setShader(null);
      Random rn = new Random(frameNo * 7919L);   // bintik film tipis
      p.setColor(0x16FFFFFF);
      for (int i = 0; i < 40; i++) c.drawCircle(rn.nextFloat() * W, rn.nextFloat() * H, 1f + rn.nextFloat() * 1.5f, p);
      p.setColor(0x14000000);
      for (int i = 0; i < 40; i++) c.drawCircle(rn.nextFloat() * W, rn.nextFloat() * H, 1f + rn.nextFloat() * 1.5f, p);
    }
    if (sub != null && sub.length() > 0) subtitel(c, sub, W, H);
  }

  /** Subtitle putih dengan garis tepi hitam di bagian bawah layar. */
  private static void subtitel(Canvas c, String sub, int W, int H) {
    float size = Math.min(W, H) * 0.055f;
    int tw = (int) (W * 0.86f);
    TextPaint ts = new TextPaint(Paint.ANTI_ALIAS_FLAG), tf = new TextPaint(Paint.ANTI_ALIAS_FLAG);
    ts.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
    tf.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
    ts.setTextSize(size); tf.setTextSize(size);
    ts.setStyle(Paint.Style.STROKE); ts.setStrokeWidth(size * 0.18f); ts.setColor(0xE6000000);
    tf.setStyle(Paint.Style.FILL); tf.setColor(0xFFFFFFFF);
    StaticLayout lo = new StaticLayout(sub, ts, tw, Layout.Alignment.ALIGN_CENTER, 1.05f, 0f, false);
    StaticLayout lf = new StaticLayout(sub, tf, tw, Layout.Alignment.ALIGN_CENTER, 1.05f, 0f, false);
    float y = Math.max(H * 0.55f, H * 0.88f - lf.getHeight());
    c.save();
    c.translate((W - tw) / 2f, y);
    lo.draw(c);
    lf.draw(c);
    c.restore();
  }

  /** Satu frame sebagai Bitmap (untuk pratinjau di layar sebelum render). */
  public static Bitmap pratinjau(Settings st, Stick3D.Shot s, float t, int lebarPx) {
    int W = st.w(), H = st.h();
    Bitmap full = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
    Canvas c = new Canvas(full);
    gambar(c, Stick3D.frame(s, 0, t, W, H), W, H, new Paint(Paint.ANTI_ALIAS_FLAG), st.grain, 0, st.subtitle ? s.text : null);
    if (lebarPx <= 0 || lebarPx >= W) return full;
    Bitmap out = Bitmap.createScaledBitmap(full, lebarPx, Math.round(H * (lebarPx / (float) W)), true);
    full.recycle();
    return out;
  }

  // ============================================================ render utama

  /** Blocking. Panggil dari thread latar. Mengembalikan durasi total (detik). */
  public static float render(Context ctx, List<Stick3D.Shot> shots, Settings st, File out, Callback cb) throws Exception {
    if (shots == null || shots.isEmpty()) throw new IllegalArgumentException("Daftar adegan kosong: tidak ada yang bisa dirender.");
    final int n = shots.size();
    if (st.tema != null && !"auto".equals(st.tema)) for (Stick3D.Shot s : shots) s.tema = st.tema;
    float natTotal = 0;
    for (Stick3D.Shot s : shots) natTotal += s.dur;
    float k = st.durSec > natTotal ? st.durSec / natTotal : 1f;   // dipanjangkan proporsional, tidak pernah dipendekkan
    final float[] dur = new float[n], start = new float[n];
    float total = 0;
    for (int i = 0; i < n; i++) { dur[i] = shots.get(i).dur * k; start[i] = total; total += dur[i]; }

    List<Chunk> audio = null;
    MediaFormat audioFormat = null;
    if (st.sfx) {
      cb.onProgress(2, "Membuat efek suara...");
      short[] pcm = Sfx.buat(shots, start, dur, (int) (total * SR) + SR / 5, st.sfxVol);
      AudioResult ar = encodeAudio(pcm);
      audio = ar.chunks;
      audioFormat = ar.format;
    }
    encodeVideo(shots, dur, start, total, st, audio, audioFormat, out, cb);
    cb.onProgress(100, "Selesai");
    return total;
  }

  private static void encodeVideo(List<Stick3D.Shot> shots, float[] dur, float[] start, float totalSec, Settings q,
                                  List<Chunk> audio, MediaFormat audioFormat, File out, Callback cb) throws Exception {
    final int FPS = q.fps, W = q.w(), H = q.h();
    MediaFormat vf = MediaFormat.createVideoFormat(AVC, W, H);
    int br = q.bitrate();
    try {
      MediaCodecInfo ci = findEncoder();
      if (ci != null) br = ci.getCapabilitiesForType(AVC).getVideoCapabilities().getBitrateRange().clamp(br);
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

      Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
      MediaCodec.BufferInfo bi = new MediaCodec.BufferInfo();
      State st2 = new State();
      int totalFrames = Math.round(totalSec * FPS);
      int idx = 0;
      for (int f = 0; f < totalFrames; f++) {
        float t = f / (float) FPS;
        while (idx < shots.size() - 1 && t >= start[idx] + dur[idx]) idx++;
        float ts = t - start[idx];
        Stick3D.Frame fr = Stick3D.frame(shots.get(idx), idx, ts, W, H);
        Canvas c = surface.lockHardwareCanvas();
        try {
          gambar(c, fr, W, H, paint, q.grain, f, q.subtitle ? shots.get(idx).text : null);
        } finally {
          surface.unlockCanvasAndPost(c);
        }
        muxer = drain(enc, bi, muxer, st2, audio, audioFormat, false, FPS);
        if (f % 15 == 0) {
          int pct = 5 + (int) (93f * f / totalFrames);
          cb.onProgress(pct, "Membuat video 3D " + q.label() + "... " + pct + "%");
        }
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

  // ============================================================ muxer / audio encoder (pola sama dengan Video2D)

  private static class State { boolean started; int vTrack = -1, aTrack = -1; long frameCount; }
  private static class Chunk {
    byte[] data; long pts; int flags;
    Chunk(byte[] d, long p, int f) { data = d; pts = p; flags = f; }
  }
  private static class AudioResult { List<Chunk> chunks = new ArrayList<>(); MediaFormat format; }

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
        bi.presentationTimeUs = st.frameCount * 1_000_000L / FPS;
        st.frameCount++;
        mux.writeSampleData(st.vTrack, ob, bi);
      }
      enc.releaseOutputBuffer(oi, false);
      if ((bi.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) return mux;
    }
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

  // ============================================================ efek suara buatan kode

  /** Desing pedang, benturan, langkah kaki, angin tipis: semua disintesis, tanpa berkas audio. */
  static final class Sfx {
    static short[] buat(List<Stick3D.Shot> shots, float[] start, float[] dur, int total, float vol) {
      float[] m = new float[total];
      Random rn = new Random(42);
      // angin latar (derau yang disaring sangat halus) + dengung rendah
      float lp = 0f;
      for (int i = 0; i < total; i++) {
        float x = rn.nextFloat() * 2f - 1f;
        lp += 0.004f * (x - lp);
        float swell = 0.65f + 0.35f * (float) Math.sin(i / (float) SR * 0.7f);
        m[i] += lp * 5.5f * 0.05f * swell + (float) Math.sin(2 * Math.PI * 55.0 * i / SR) * 0.012f;
      }
      for (int s = 0; s < shots.size(); s++) {
        Stick3D.Shot sh = shots.get(s);
        float slow = sh.slowmo ? 1f / 0.6f : 1f;
        float t0 = start[s];
        String a = sh.aksiA;
        float hit = Stick3D.hitWaktu(a);
        if (hit >= 0) {
          float th = t0 + hit * slow;
          desing(m, th - 0.26f * slow, 0.3f * slow, 0.5f, rn);
          if ("tangkis".equals(sh.aksiB)) ting(m, th, 1f, rn); else dentum(m, th, 1f, rn);
        }
        if ("tendang_putar".equals(a)) desing(m, t0 + 0.35f * slow, 0.5f * slow, 0.45f, rn);
        if ("salto".equals(a)) { desing(m, t0 + 0.3f, 0.8f, 0.4f, rn); dentum(m, t0 + 1.2f, 0.55f, rn); }
        if ("jatuh".equals(a) || "jatuh".equals(sh.aksiB)) dentum(m, t0 + 0.95f, 0.6f, rn);
        if ("lompat".equals(a)) { desing(m, t0 + 0.3f, 0.35f, 0.35f, rn); dentum(m, t0 + 1.2f, 0.5f, rn); }
        if ("jalan".equals(a) || "lari".equals(a)) {
          float step = "lari".equals(a) ? 0.345f : 0.59f;
          for (float tt = 0.2f; tt < dur[s]; tt += step) dentum(m, t0 + tt, "lari".equals(a) ? 0.22f : 0.14f, rn);
        }
        if (sh.pedang && hit < 0) desing(m, t0 + 0.15f, 0.35f, 0.2f, rn);   // pedang dihunus
      }
      short[] out = new short[total];
      int fi = Math.min(total, SR / 5), fo = Math.min(total, SR);
      for (int i = 0; i < total; i++) {
        float g = vol;
        if (i < fi) g *= i / (float) fi;
        if (i >= total - fo) g *= (total - 1 - i) / (float) fo;
        float v = (float) Math.tanh(m[i] * g * 1.2f);   // pelunak puncak
        out[i] = (short) (v * 30000f);
      }
      return out;
    }

    /** Desing: derau dengan filter yang naik cepat. */
    static void desing(float[] m, float t, float len, float amp, Random rn) {
      int i0 = (int) (t * SR), n = (int) (len * SR);
      float lp = 0f;
      for (int i = 0; i < n; i++) {
        int k = i0 + i;
        if (k < 0 || k >= m.length) continue;
        float u = i / (float) n;
        float env = (float) Math.sin(Math.PI * u);
        float a = 0.03f + 0.55f * u * u;
        lp += a * ((rn.nextFloat() * 2f - 1f) - lp);
        m[k] += lp * env * amp * 1.6f;
      }
    }

    /** Denting logam: beberapa sinus tinggi yang meluruh cepat (adu pedang). */
    static void ting(float[] m, float t, float amp, Random rn) {
      int i0 = (int) (t * SR), n = (int) (0.6f * SR);
      for (int i = 0; i < n; i++) {
        int k = i0 + i;
        if (k < 0 || k >= m.length) continue;
        float ts = i / (float) SR;
        float env = (float) Math.exp(-ts * 7.0);
        double v = Math.sin(2 * Math.PI * 1850.0 * ts) * 0.5 + Math.sin(2 * Math.PI * 2790.0 * ts) * 0.35 + Math.sin(2 * Math.PI * 4310.0 * ts) * 0.25;
        float noise = (rn.nextFloat() * 2f - 1f) * (float) Math.exp(-ts * 60.0) * 0.5f;
        m[k] += ((float) v * env * 0.35f + noise) * amp;
      }
    }

    /** Dentuman: sinus yang turun cepat + sedikit derau benturan. */
    static void dentum(float[] m, float t, float amp, Random rn) {
      int i0 = (int) (t * SR), n = (int) (0.45f * SR);
      double ph = 0;
      for (int i = 0; i < n; i++) {
        int k = i0 + i;
        if (k < 0 || k >= m.length) continue;
        float ts = i / (float) SR;
        double f = 48.0 + 110.0 * Math.exp(-ts * 14.0);
        ph += 2 * Math.PI * f / SR;
        float env = (float) Math.exp(-ts * 8.5);
        float noise = (rn.nextFloat() * 2f - 1f) * (float) Math.exp(-ts * 38.0) * 0.55f;
        m[k] += ((float) Math.sin(ph) * env * 0.9f + noise) * amp;
      }
    }
  }
}
