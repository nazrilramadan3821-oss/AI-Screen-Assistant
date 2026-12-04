package com.nazril.asisten;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.RadialGradient;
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
import android.media.ExifInterface;
import android.media.MediaMuxer;
import android.net.Uri;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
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
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Random;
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
    public String host = "pria";         // pembawa cerita: robot | pria | wanita (manusia berjalan kiri-kanan)
    public String voice = "auto";        // suara narator: auto | pria | wanita | ceria | berat | normal
    public boolean ambience = true;      // suara latar tipis (burung, jangkrik, angin, dst.)
    public boolean musik = true;         // musik latar tipis buatan kode (pad lembut + denting kotak musik)
    public float musikVol = 0.09f;       // kekerasan musik latar (0..0.12)
    public float ambVol = 0.05f;         // kekerasan suara latar (0..1), kecil supaya narasi tetap jelas

    // ---- latar belakang (dipilih pengguna lewat tombol Ganti Latar)
    public String bgMode = "auto";       // auto = AI memilih per adegan | tema = satu tema untuk semua adegan | gambar = foto sendiri | warna = warna polos
    public String bgTema = "hutan";      // dipakai jika bgMode == "tema" (lihat VideoScriptAi.BGS)
    public int bgWarna = 0xFF1E3A8A;     // dipakai jika bgMode == "warna"
    public String bgPath = null;         // berkas gambar latar (salinan di penyimpanan aplikasi)
    public float bgZoom = 1f;            // 1..3 (1 = pas menutupi layar)
    public float bgX = 0f, bgY = 0f;     // geser -1..1 (berlaku bila gambar lebih besar dari layar setelah zoom)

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

  // ============================================================ latar pilihan pengguna

  /** Sisi terpanjang gambar latar yang disimpan/dipakai render (cukup untuk 1080p + zoom). */
  public static final int LATAR_MAX = 2560;

  /**
   * Mengganti bg tiap adegan sesuai pilihan pengguna (Settings.bgMode).
   * "kustom" = gambar atau warna polos buatan pengguna, digambar oleh Painter.drawKustom
   * sebagai lapisan paling bawah (sebelum tokoh, properti, teks).
   */
  static void terapkanLatar(List<VideoScriptAi.Scene> scenes, Settings st) {
    String mode = st.bgMode == null ? "auto" : st.bgMode;
    String bg = null;
    if ("gambar".equals(mode) || "warna".equals(mode)) bg = "kustom";
    else if ("tema".equals(mode) && st.bgTema != null && VideoScriptAi.BGS.contains(st.bgTema)) bg = st.bgTema;
    if (bg == null) return;
    for (VideoScriptAi.Scene s : scenes) s.bg = bg;
  }

  /**
   * Menyalin gambar yang dipilih dari galeri ke penyimpanan aplikasi (files/latar_kustom.jpg),
   * diperkecil dan diputar sesuai EXIF. Tidak butuh izin baca galeri karena memakai Uri dari pemilih sistem.
   */
  public static File simpanLatar(Context ctx, Uri uri) throws Exception {
    File dir = ctx.getFilesDir();
    File raw = new File(dir, "latar_raw.tmp");
    try {
      try (InputStream is = ctx.getContentResolver().openInputStream(uri);
           OutputStream os = new FileOutputStream(raw)) {
        if (is == null) throw new Exception("Gambar tidak bisa dibuka");
        byte[] buf = new byte[65536];
        int n;
        while ((n = is.read(buf)) > 0) os.write(buf, 0, n);
      } catch (SecurityException e) {
        throw new Exception("Izin membaca gambar ditolak. Coba pilih lagi lewat pemilih foto.");
      }
      Bitmap b = decodeScaled(raw.getAbsolutePath(), LATAR_MAX);
      if (b == null) throw new Exception("Format gambar tidak didukung. Pakai JPG, PNG, atau WebP.");
      if (b.hasAlpha()) {                       // PNG transparan -> alas putih (MP4 tidak mendukung transparan)
        Bitmap flat = Bitmap.createBitmap(b.getWidth(), b.getHeight(), Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(flat);
        cv.drawColor(0xFFFFFFFF);
        cv.drawBitmap(b, 0, 0, null);
        b.recycle();
        b = flat;
      }
      File out = new File(dir, "latar_kustom.jpg");
      try (OutputStream os = new FileOutputStream(out)) {
        if (!b.compress(Bitmap.CompressFormat.JPEG, 92, os)) throw new Exception("Gagal menyimpan gambar latar");
      }
      b.recycle();
      return out;
    } catch (OutOfMemoryError e) {
      throw new Exception("Memori HP tidak cukup untuk gambar ini. Pilih gambar yang lebih kecil.");
    } finally {
      raw.delete();
    }
  }

  /** Membaca gambar dengan ukuran terbatas (sisi terpanjang <= maxSide) dan memutarnya sesuai EXIF. null jika gagal. */
  public static Bitmap decodeScaled(String path, int maxSide) {
    BitmapFactory.Options o = new BitmapFactory.Options();
    o.inJustDecodeBounds = true;
    BitmapFactory.decodeFile(path, o);
    if (o.outWidth <= 0 || o.outHeight <= 0) return null;
    int ss = 1;
    while (Math.max(o.outWidth, o.outHeight) / (ss * 2) >= maxSide) ss *= 2;
    BitmapFactory.Options d = new BitmapFactory.Options();
    d.inSampleSize = ss;
    Bitmap b = BitmapFactory.decodeFile(path, d);
    if (b == null) return null;
    Matrix mx = new Matrix();
    try {
      int ori = new ExifInterface(path).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
      switch (ori) {
        case ExifInterface.ORIENTATION_ROTATE_90: mx.postRotate(90); break;
        case ExifInterface.ORIENTATION_ROTATE_180: mx.postRotate(180); break;
        case ExifInterface.ORIENTATION_ROTATE_270: mx.postRotate(270); break;
        case ExifInterface.ORIENTATION_FLIP_HORIZONTAL: mx.postScale(-1, 1); break;
        case ExifInterface.ORIENTATION_FLIP_VERTICAL: mx.postScale(1, -1); break;
        case ExifInterface.ORIENTATION_TRANSPOSE: mx.postRotate(90); mx.postScale(-1, 1); break;
        case ExifInterface.ORIENTATION_TRANSVERSE: mx.postRotate(270); mx.postScale(-1, 1); break;
        default: break;
      }
    } catch (Throwable ignored) {}
    float k = Math.min(1f, maxSide / (float) Math.max(b.getWidth(), b.getHeight()));
    mx.postScale(k, k);
    if (mx.isIdentity()) return b;
    Bitmap r2 = Bitmap.createBitmap(b, 0, 0, b.getWidth(), b.getHeight(), mx, true);
    if (r2 != b) b.recycle();
    return r2;
  }

  /**
   * Satu frame contoh (latar + tokoh + properti + kartu teks) untuk pratinjau langsung.
   * Memakai Painter yang sama dengan render MP4, jadi yang terlihat di pratinjau = hasil video.
   * latar = gambar kecil untuk mode "gambar" (boleh null di mode lain).
   */
  public static Bitmap pratinjau(Settings st, Bitmap latar, int lebarPx) {
    int W = Math.max(64, lebarPx);
    int H = Math.max(64, Math.round(W * (float) st.h() / st.w()));
    Bitmap bmp = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
    Canvas c = new Canvas(bmp);
    float vw, vh;
    if (W >= H) { vh = 1080f; vw = 1080f * W / H; } else { vw = 1080f; vh = 1080f * H / W; }
    c.scale(W / vw, H / vh);
    VideoScriptAi.Scene s = new VideoScriptAi.Scene();
    s.text = "Pratinjau latar belakang";
    s.kind = "isi";
    s.visual = "star";
    s.bg = "hutan";                         // contoh untuk mode otomatis
    List<VideoScriptAi.Scene> satu = new ArrayList<>();
    satu.add(s);
    terapkanLatar(satu, st);
    Painter pt = new Painter();
    pt.setLatar(st, latar);
    pt.drawFrame(c, vw, vh, s, 0, 1, 1.5f, 6f, 1f, 2f, st.host);
    return bmp;
  }

  // ============================================================ render utama

  /** Blocking. Panggil dari thread latar. Mengembalikan durasi total (detik). */
  public static float render(Context ctx, List<VideoScriptAi.Scene> scenes, Settings st,
                             boolean narasi, File out, Callback cb) throws Exception {
    final int n = scenes.size();
    final float[] nat = new float[n];   // durasi alami (mengikuti panjang narasi/teks)
    final float[] dur = new float[n];   // durasi akhir tiap scene
    final short[][] pcm = new short[n][];

    // ---- 0. latar pilihan pengguna menggantikan latar pilihan AI (Settings.bgMode)
    terapkanLatar(scenes, st);

    // ---- 1. narasi TTS -> PCM 44.1kHz mono (0-20%)
    if (narasi) {
      cb.onProgress(1, "Menyiapkan suara narasi...");
      synthAll(ctx, scenes, pcm, st, cb);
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

    // ---- 2. audio AAC (20-30%): narasi + suara latar tipis
    List<Chunk> audio = null;
    MediaFormat audioFormat = null;
    boolean anyVoice = false;
    for (short[] p : pcm) if (p != null && p.length > 0) anyVoice = true;
    boolean anyAmb = false;
    if (st.ambience) for (VideoScriptAi.Scene sc : scenes) if (!Amb.pilih(sc).isEmpty()) anyAmb = true;
    if (anyVoice || anyAmb || st.musik) {
      cb.onProgress(20, "Memproses audio...");
      int total = (int) (totalSec * SR) + SR / 10;
      for (int i = 0; i < n; i++) {
        if (pcm[i] == null) continue;
        total = Math.max(total, (int) (start[i] * SR) + SR / 10 + pcm[i].length);
      }
      short[] mix = new short[total];
      if (anyAmb || st.musik) {
        float[] amb = anyAmb ? Amb.mix(scenes, start, dur, total, Math.min(st.ambVol, 0.05f)) : new float[total];
        if (st.musik) Musik.tambah(amb, Math.min(st.musikVol, 0.12f), suasanaSendu(scenes));
        // suara latar mengecil saat narator bicara (jeda 0,2 detik di awal dan akhir)
        for (int i = 0; i < n; i++) {
          if (pcm[i] == null) continue;
          int da = (int) (start[i] * SR) + SR / 10, db = Math.min(total, da + pcm[i].length);
          int fd = SR / 5;
          for (int j = Math.max(0, da - fd); j < Math.min(total, db + fd); j++) {
            float w = j < da ? 1f - (da - j) / (float) fd : (j > db ? 1f - (j - db) / (float) fd : 1f);
            amb[j] *= 1f - 0.55f * w;
          }
        }
        for (int j = 0; j < total; j++) mix[j] = clip16((int) (amb[j] * 32767f));
      }
      for (int i = 0; i < n; i++) {
        if (pcm[i] == null) continue;
        int off = (int) (start[i] * SR) + SR / 10;
        for (int j = 0; j < pcm[i].length && off + j < total; j++) mix[off + j] = clip16(mix[off + j] + pcm[i][j]);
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

  /** True kalau cerita lebih banyak malam / sedih: musik latar memakai akor yang lebih tenang. */
  private static boolean suasanaSendu(List<VideoScriptAi.Scene> sc) {
    int n = 0;
    for (VideoScriptAi.Scene s : sc) if ("hutan_malam".equals(s.bg) || "sedih".equals(s.expr)) n++;
    return n * 2 > sc.size();
  }

  private static short clip16(int v) { return (short) Math.max(-32768, Math.min(32767, v)); }

  // ============================================================ TTS

  private static void synthAll(Context ctx, List<VideoScriptAi.Scene> scenes, short[][] pcm, Settings st, Callback cb) throws Exception {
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
      terapkanSuara(tts, st);
      final float serak = kadarSerak(st);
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
          if (serak > 0f && pcm[i] != null) pcm[i] = seraki(pcm[i], serak);
        }
        f.delete();
        cb.onProgress(1 + (int) (18f * (i + 1) / scenes.size()), "Membuat suara narasi " + (i + 1) + "/" + scenes.size());
      }
    } finally {
      try { holder[0].shutdown(); } catch (Throwable ignored) {}
    }
  }

  /** Gaya suara narator: auto mengikuti pembawa (pria -> suara pria, wanita -> suara wanita, robot -> normal). */
  static String gayaSuara(Settings st) {
    String v = st.voice == null ? "auto" : st.voice;
    if ("auto".equals(v)) return "pria".equals(st.host) ? "pria" : "wanita".equals(st.host) ? "wanita" : "normal";
    return v;
  }

  private static void terapkanSuara(TextToSpeech tts, Settings st) {
    String v = gayaSuara(st);
    float pitch = 1f, rate = 1f;
    switch (v) {
      case "pria":   pitch = 0.92f; rate = 0.97f; break;   // pitch di bawah ~0.85 membuat TTS pecah/serak
      case "serak":  pitch = 0.88f; rate = 0.95f; break;
      case "wanita": pitch = 1.05f; rate = 1.00f; break;
      case "ceria":  pitch = 1.20f; rate = 1.06f; break;
      case "berat":  pitch = 0.86f; rate = 0.94f; break;
      default: break;
    }
    tts.setPitch(pitch);
    tts.setSpeechRate(rate);
    // Kalau HP punya lebih dari satu suara Indonesia, pria/berat memakai suara kedua, yang lain suara pertama.
    try {
      List<Voice> idv = new ArrayList<>();
      if (tts.getVoices() != null) {
        for (Voice vo : tts.getVoices()) {
          String lg = vo.getLocale().getLanguage();
          if ("id".equals(lg) || "in".equals(lg)) idv.add(vo);
        }
      }
      if (idv.isEmpty()) return;
      // buang suara yang belum terpasang, utamakan kualitas tertinggi, lalu urut nama supaya pilihan stabil
      List<Voice> terpasang = new ArrayList<>();
      for (Voice vo : idv) {
        if (vo.getFeatures() == null || !vo.getFeatures().contains("notInstalled")) terpasang.add(vo);
      }
      if (!terpasang.isEmpty()) idv = terpasang;
      Collections.sort(idv, new Comparator<Voice>() {
        @Override public int compare(Voice a, Voice b) {
          if (a.getQuality() != b.getQuality()) return b.getQuality() - a.getQuality();
          return a.getName().compareTo(b.getName());
        }
      });
      boolean lelaki = "pria".equals(v) || "berat".equals(v) || "serak".equals(v);
      tts.setVoice(idv.get(lelaki && idv.size() > 1 ? 1 : 0));
    } catch (Throwable ignored) {}
  }

  /** Seberapa serak suara narator: pria/berat agak serak, gaya "serak" lebih serak, lainnya normal. */
  static float kadarSerak(Settings st) {
    String v = gayaSuara(st);
    return "serak".equals(v) ? 1f : 0f;     // hanya gaya "serak" (tidak ada di menu); pria/berat kini jernih
  }

  /** Membuat suara agak serak: sedikit desis napas (mengikuti keras-lemah suara), distorsi lembut, dan getaran amplitudo halus. */
  private static short[] seraki(short[] in, float kadar) {
    if (in == null || in.length == 0) return in;
    float[] y = new float[in.length];
    Random rnd = new Random(7);
    float env = 0f, prevN = 0f, peakIn = 0f, peakOut = 0f;
    double ph = 0, dph = 2 * Math.PI * 62.0 / SR;
    for (int i = 0; i < in.length; i++) {
      float x = in[i] / 32768f;
      float a = Math.abs(x);
      peakIn = Math.max(peakIn, a);
      env += (a - env) * (a > env ? 0.02f : 0.0015f);
      float n = rnd.nextFloat() * 2f - 1f;
      float hf = n - prevN * 0.6f;                         // desis (frekuensi tinggi)
      prevN = n;
      float v = x + hf * env * (0.30f * kadar);
      v = (float) Math.tanh(v * (1f + 1.4f * kadar));      // distorsi lembut -> terdengar kasar
      v *= 1f - 0.16f * kadar * (0.5f + 0.5f * (float) Math.sin(ph));
      ph += dph;
      y[i] = v;
      peakOut = Math.max(peakOut, Math.abs(v));
    }
    float g = peakOut > 0.001f ? peakIn / peakOut : 1f;    // keras suara tetap seperti aslinya
    short[] o = new short[in.length];
    for (int i = 0; i < in.length; i++) o[i] = clip16((int) (y[i] * g * 32767f));
    return o;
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
    Bitmap latarBmp = null;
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
      if ("gambar".equals(q.bgMode)) {
        try {
          latarBmp = q.bgPath == null ? null : decodeScaled(q.bgPath, LATAR_MAX);
        } catch (OutOfMemoryError e) {
          throw new Exception("Memori HP tidak cukup untuk memuat gambar latar. Pilih gambar yang lebih kecil.");
        }
        if (latarBmp == null) throw new Exception("Gambar latar tidak bisa dibaca. Pilih ulang lewat tombol Ganti Latar.");
      }
      pt.setLatar(q, latarBmp);
      pt.setJalan(scenes, dur);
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
          pt.drawFrame(c, vw, vh, scenes.get(sceneIdx), sceneIdx, scenes.size(), ts, dur[sceneIdx], nat[sceneIdx], t, q.host);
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
      if (latarBmp != null) latarBmp.recycle();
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

    int textColor = 0xFF0F172A;
    float scroll = 0f;          // jarak latar bergeser (px): dunia bergerak ke kiri saat tokoh berjalan
    boolean walkMode = false;   // true: tokoh berjalan di tempat, latar yang bergeser
    float walkV = 1f;           // 1 = berjalan penuh, 0 = berhenti
    float restV = 0f;           // 1 = tokoh tidak berjalan (diam / duduk / melambai)
    String aksiV = "jalan";     // aksi tokoh manusia pada scene ini: jalan | diam | duduk | lambai

    // profil kecepatan jalan per scene: kecepatan awal, tujuan, dan jarak (detik jalan) sampai awal scene
    float[] wv0 = null, wvt = null, wd0 = null;
    static final float W_RAMP = 0.45f;

    /** True kalau kalimat scene menyebut tokoh berhenti / beristirahat / duduk, jadi tokoh tidak boleh berjalan. */
    static boolean diam(VideoScriptAi.Scene s) {
      if (s == null) return false;
      String l = s.text == null ? "" : s.text.toLowerCase(Locale.ROOT);
      if (l.contains("tanpa berhenti") || l.contains("tidak berhenti") || l.contains("tak berhenti")
          || l.contains("tak henti") || l.contains("tidak henti") || l.contains("terus berjalan")) return false;
      if ("zzz".equals(s.fx) || "ngantuk".equals(s.expr)) return true;
      String[] k = {"berhenti", "terhenti", "istirahat", "rehat", "melepas lelah", "melepaskan lelah",
          "duduk", "bersantai", "singgah", "mematung", "terdiam", "berdiam", "tertidur", "terlelap",
          "bersandar", "termenung", "menunggu", "bermalam"};
      for (String w : k) if (l.contains(w)) return true;
      return false;
    }

    /**
     * Aksi tokoh manusia: pilihan AI (kolom aksi) dipakai bila bukan "jalan"; kalau kalimat jelas menyebut
     * berhenti / istirahat, itu menang atas "jalan"; kalau AI tidak mengisi, ditebak dari kata kunci.
     */
    static String aksiDari(VideoScriptAi.Scene s) {
      if (s == null) return "jalan";
      String a = s.aksi == null ? "" : s.aksi;
      if ("duduk".equals(a) || "diam".equals(a) || "lambai".equals(a)) return a;
      String l = s.text == null ? "" : s.text.toLowerCase(Locale.ROOT);
      if (diam(s)) {
        String[] dudukKata = {"istirahat", "rehat", "melepas lelah", "melepaskan lelah", "duduk", "bersantai",
            "bersandar", "bermalam", "tertidur", "terlelap"};
        for (String w : dudukKata) if (l.contains(w)) return "duduk";
        if ("zzz".equals(s.fx) || "ngantuk".equals(s.expr)) return "duduk";
        return "diam";
      }
      if ("pembuka".equals(s.kind) || "penutup".equals(s.kind)) {
        String[] salam = {"halo", "hai ", "hai,", "hai!", "selamat datang", "sampai jumpa", "sampai bertemu",
            "selamat tinggal", "dadah", "terima kasih"};
        for (String w : salam) if (l.contains(w)) return "lambai";
      }
      return "jalan";
    }

    /** Hitung profil jalan seluruh video (dipanggil sekali sebelum menggambar frame). */
    void setJalan(List<VideoScriptAi.Scene> sc, float[] dur) {
      int n = sc.size();
      wv0 = new float[n]; wvt = new float[n]; wd0 = new float[n];
      float v = 1f, d = 0f;
      for (int i = 0; i < n; i++) {
        wv0[i] = v;
        wvt[i] = "jalan".equals(aksiDari(sc.get(i))) ? 1f : 0f;
        wd0[i] = d;
        d = jalanDetik(i, dur[i]);
        v = wvt[i];
      }
    }

    /** Jarak jalan kumulatif (dalam detik jalan penuh) pada detik ts di scene i. */
    float jalanDetik(int i, float ts) {
      float v0 = wv0[i], vt = wvt[i], rp = W_RAMP, dd;
      if (ts < rp) {
        float q = ts / rp;
        dd = v0 * ts + (vt - v0) * rp * (q * q * q - 0.5f * q * q * q * q);
      } else {
        dd = v0 * rp + 0.5f * (vt - v0) * rp + vt * (ts - rp);
      }
      return wd0[i] + dd;
    }

    /** Kecepatan jalan (0..1) pada detik ts di scene i: melambat halus saat harus berhenti, mulai lagi halus. */
    float jalanKecepatan(int i, float ts) {
      float v0 = wv0[i], vt = wvt[i];
      if (ts >= W_RAMP) return vt;
      float q = ts / W_RAMP;
      return v0 + (vt - v0) * q * q * (3f - 2f * q);
    }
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

    // ---- latar kustom (gambar / warna polos pilihan pengguna)
    Bitmap latarBmp = null;
    String latarMode = "auto";
    int latarWarna = 0xFF1E3A8A;
    float latarZoom = 1f, latarX = 0f, latarY = 0f;
    final Paint bmpPaint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);

    void setLatar(Settings st, Bitmap bmp) {
      latarMode = st.bgMode == null ? "auto" : st.bgMode;
      latarWarna = st.bgWarna | 0xFF000000;
      latarZoom = Math.max(1f, Math.min(3f, st.bgZoom));
      latarX = Math.max(-1f, Math.min(1f, st.bgX));
      latarY = Math.max(-1f, Math.min(1f, st.bgY));
      latarBmp = bmp;
    }

    /** Lapisan PALING BAWAH: gambar pengguna (menutupi layar, bisa di-zoom dan digeser) atau warna polos. */
    void drawKustom(Canvas c, float VW, float VH) {
      Bitmap b = latarBmp;
      if ("gambar".equals(latarMode) && b != null && !b.isRecycled()) {
        float bw = b.getWidth(), bh = b.getHeight();
        float sc = Math.max(VW / bw, VH / bh) * latarZoom;
        float dw = bw * sc, dh = bh * sc;
        float cx = VW / 2f + latarX * Math.max(0f, (dw - VW) / 2f);
        float cy = VH / 2f + latarY * Math.max(0f, (dh - VH) / 2f);
        m.reset();
        m.setScale(sc, sc);
        m.postTranslate(cx - dw / 2f, cy - dh / 2f);
        c.drawBitmap(b, m, bmpPaint);
      } else {
        p.setStyle(Paint.Style.FILL);
        p.setColor("warna".equals(latarMode) ? latarWarna : 0xFF1E3A8A);
        c.drawRect(0, 0, VW, VH, p);
      }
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

    void drawFrame(Canvas c, float VW, float VH, VideoScriptAi.Scene s, int idx, int total, float ts, float dur, float nat, float gt, String host) {
      int pi = Math.max(0, VideoScriptAi.BGS.indexOf(s.bg));
      boolean aerial = "pulau".equals(s.bg);            // pulau terpencil: pandangan dari atas
      int fk = VideoScriptAi.FOREST.indexOf(s.bg);
      boolean adegan = VideoScriptAi.ADEGAN.contains(s.bg);
      boolean hutan = fk >= 0;
      int[] pal = (hutan || aerial || adegan) ? PAL[0] : PAL[pi];
      int accent = (aerial || adegan) ? 0xFFFBBF24 : hutan ? F_ACC[fk] : pal[2];
      textColor = adegan ? 0xFFFFFFFF : 0xFF0F172A;

      // ---- mode jalan: tokoh berjalan di tempat, latar bergeser (parallax). Di adegan penutup melambat lalu berhenti.
      boolean humanHost = "pria".equals(host) || "wanita".equals(host);
      walkMode = humanHost && !aerial && (hutan || "desa".equals(s.bg));
      float wExtra = 0f, wFak = 1f;
      if (walkMode && "penutup".equals(s.kind)) {
        float u = ts - Math.max(dur - 3f, 0f), kk = 2.5f;
        if (u > 0f) {
          if (u < kk) {
            float q = u / kk;
            wExtra = kk * (q * q * q - 0.5f * q * q * q * q);
            wFak = 1f - q * q * (3f - 2f * q);
          } else {
            wExtra = kk * 0.5f + (u - kk);
            wFak = 0f;
          }
        }
      }
      float wSpd = wFak, wSec = gt - wExtra;
      if (wvt != null && idx >= 0 && idx < wvt.length) {
        wSpd = jalanKecepatan(idx, ts) * wFak;
        wSec = jalanDetik(idx, ts) - wvt[idx] * wExtra;
      }
      walkV = wSpd;
      String ak = humanHost ? aksiDari(s) : "jalan";
      // adegan penutup: setelah berhenti berjalan, tokoh melambai pamit
      if (humanHost && "jalan".equals(ak) && "penutup".equals(s.kind) && idx == total - 1 && (!walkMode || walkV < 0.05f)) ak = "lambai";
      aksiV = ak;
      restV = "jalan".equals(ak) ? 0f : 1f;
      scroll = walkMode ? 150f * Math.max(0f, wSec) : 0f;

      // tata letak adaptif (dihitung dulu karena latar hutan butuh garis tanah)
      boolean tall = VH >= VW * 1.2f;
      float hb = tall ? 250 : 180;                     // batas bawah header
      float cardH = Math.min(450f, VH * 0.30f);
      float cardTop = VH - cardH - (tall ? 110 : 60);
      float stageH = cardTop - hb;
      float rs = Math.min(1f, stageH / 700f);
      float ps = Math.min(1f, stageH / 480f);

      float icx = VW / 2f, icy = hb + stageH * 0.5f, iR = Math.min(VW * 0.40f, stageH * 0.46f);
      if ("kustom".equals(s.bg)) {
        drawKustom(c, VW, VH);
      } else if (aerial) {
        drawPulau(c, VW, VH, icx, icy, iR, hb, gt);
      } else if (adegan) {
        drawAdegan(c, VW, VH, s.bg, cardTop - 85, hb, gt);
      } else if (hutan) {
        drawForest(c, VW, VH, fk, cardTop - 85, hb, gt);
      } else {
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
      }

      // ---- kehidupan di latar: warga, hewan, burung, kupu-kupu (ikut bergeser saat tokoh berjalan)
      if (!aerial && !"kustom".equals(s.bg)) Hidup.gambar(c, VW, cardTop - 85, hb, s.bg, gt, scroll);

      // ---- HUD: titik progres + label jenis scene
      float dotGap = Math.min(44f, (VW - 140f) / Math.max(1, total - 1));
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

      // ---- panggung: pembawa (robot atau manusia yang berjalan kiri-kanan) + tokoh pendamping + properti
      float fxX = VW * 0.5f, fxY = hb + stageH * 0.12f;
      if (aerial) {
        drawAerialStage(c, VW, icx, icy, iR, hb, s, host, gt, ts, nat, enter0(ts), accent, ps);
      } else {
      boolean hasProp = !"none".equals(s.visual);
      boolean hasChr = s.chr != null && !"none".equals(s.chr);
      boolean human = "pria".equals(host) || "wanita".equals(host);
      boolean compact = hasChr || human;
      float enter = (ts - 0.05f) / 0.55f;
      boolean speaking = ts < nat - 0.6f;               // mulut bergerak hanya selama narasi
      if (human) {
        float lo = VW * (hasChr ? 0.20f : 0.22f), hi = VW * (hasChr ? 0.52f : 0.78f);
        float cx = (lo + hi) / 2f, amp = (hi - lo) / 2f, w = 0.55f;
        float hx, v, face;
        if (walkMode) {
          hx = cx;                 // tokoh di tengah jalur, dunia yang bergeser
          v = walkV;
          face = 1f;               // menghadap kanan
        } else if (restV > 0.5f) {
          hx = cx;                 // sedang berhenti / istirahat: diam di tempat
          v = 0f;
          face = 1f;
        } else {
          hx = cx + amp * (float) Math.sin(w * gt);
          v = (float) Math.cos(w * gt);              // kecepatan: + ke kanan, - ke kiri
          face = clamp(v * 2f + 0.5f) * 2f - 1f;     // berbalik halus di ujung jalur
        }
        c.save();
        c.translate(0, cardTop - 50);
        c.scale(rs, rs);
        drawHuman(c, hx / rs, gt, enter, speaking, "wanita".equals(host), accent, face, v, s.expr);
        fxX = hx; fxY = cardTop - 50 - 640 * rs;
        c.restore();
      } else {
        float robotX = hasChr ? VW * (hasProp ? (tall ? 0.26f : 0.24f) : (tall ? 0.30f : 0.28f))
            : hasProp ? VW * (tall ? 0.33f : 0.30f) : VW / 2;
        c.save();
        c.translate(robotX, cardTop - 50);
        c.scale(rs, rs);
        drawRobot(c, 0, 0, gt, enter, s.mood, speaking, accent);
        c.restore();
      }
      if (hasChr) {
        c.save();
        c.translate(VW * (tall ? 0.78f : 0.76f), cardTop - 50);
        c.scale(rs, rs);
        drawChar(c, s.chr, gt, (ts - 0.25f) / 0.55f, speaking);
        c.restore();
      }
      if (hasProp) {
        float pe = pop((ts - 0.35f) / 0.5f) * ps * (compact ? 0.7f : 1f);
        float py = compact ? hb + stageH * 0.30f + (float) Math.sin(gt * 2.2f) * 12
            : hb + stageH * 0.48f + (float) Math.sin(gt * 2.2f) * 16;
        float px = compact ? VW * (tall ? 0.56f : 0.52f) : VW * (tall ? 0.73f : 0.70f);
        c.save();
        c.translate(px, py);
        c.scale(pe, pe);
        drawProp(c, s.visual, gt, accent);
        c.restore();
      }
      }

      // ---- teks efek suara (gerah..., WUSSS!, HAH!, dst.)
      if (s.fx != null && !"none".equals(s.fx)) drawFx(c, s.fx, fxX, fxY, ts, gt);

      // ---- kartu teks (mengetik per kata)
      rr(c, 70, cardTop, VW - 70, cardTop + cardH, 56, adegan ? 0xD92B2140 : 0xF2FFFFFF);
      rr(c, 70, cardTop, 106, cardTop + cardH, 18, accent);
      drawText(c, s.text, ts, nat, VW - 70 - 70 - 120, cardTop, cardH);

      // ---- tulisan kecil di akhir video
      if (idx == total - 1 && ts > dur - 2.6f) {
        float wa = clamp((ts - (dur - 2.6f)) / 0.5f);
        String wm = "Dibuat dengan AI Screen Assistant";
        tp.setTextSize(tall ? 34 : 26);
        tp.setColor(((int) (wa * 235) << 24) | 0xFFFFFF);
        tp.setShadowLayer(6, 0, 2, ((int) (wa * 160) << 24));
        c.drawText(wm, (VW - tp.measureText(wm)) / 2f, VH - (tall ? 44 : 20), tp);
        tp.clearShadowLayer();
      }

      // ---- transisi: tirai geser antar scene; fade hitam hanya di awal dan akhir video
      float fade = idx == 0 ? 1f - clamp(ts / 0.3f) : 0f;
      float fo = idx == total - 1 ? clamp((ts - (dur - 0.25f)) / 0.25f) : 0f;
      float a = Math.max(fade, fo);
      if (a > 0) {
        p.setStyle(Paint.Style.FILL);
        p.setColor(((int) (a * 255) << 24) | 0x000000);
        c.drawRect(0, 0, VW, VH, p);
      }
      if (idx < total - 1) tirai(c, VW, VH, clamp((ts - (dur - 0.35f)) / 0.35f), false, accent);
      if (idx > 0) tirai(c, VW, VH, clamp(ts / 0.4f), true, accent);
    }

    void poli(Canvas c, float x1, float y1, float x2, float y2, float x3, float y3, float x4, float y4, int col) {
      path.reset();
      path.moveTo(x1, y1); path.lineTo(x2, y2); path.lineTo(x3, y3); path.lineTo(x4, y4);
      path.close();
      p.setStyle(Paint.Style.FILL);
      p.setColor(col);
      c.drawPath(path, p);
    }

    /**
     * Tirai miring dengan garis aksen. keluar=false: menutup layar dari kanan (prog 0..1, akhir scene).
     * keluar=true: layar terbuka ke kiri (prog 0..1, awal scene berikutnya, mulai dari tertutup penuh).
     */
    void tirai(Canvas c, float VW, float VH, float prog, boolean keluar, int accent) {
      float k = 140f, bw = 55f;
      int cn = 0xFF0F172A, ca = accent | 0xFF000000;
      if (!keluar) {
        if (prog <= 0f) return;
        float xl = (VW + 2 * k) * (1f - prog) - k;
        poli(c, xl + k - bw, 0, VW + 300, 0, VW + 300, VH, xl - k - bw, VH, ca);
        poli(c, xl + k, 0, VW + 300, 0, VW + 300, VH, xl - k, VH, cn);
      } else {
        if (prog >= 1f) return;
        float xr = VW + k - (VW + 2 * k) * prog;
        poli(c, -300, 0, xr + k + bw, 0, xr - k + bw, VH, -300, VH, ca);
        poli(c, -300, 0, xr + k, 0, xr - k, VH, -300, VH, cn);
      }
    }

    void drawText(Canvas c, String text, float ts, float nat, float width, float top, float cardH) {
      int len = text.length();
      float revealT = Math.max(1.0f, nat * 0.65f - 0.3f);
      int vis = (int) (len * clamp((ts - 0.3f) / revealT));
      if (vis > 0 && vis < len) { while (vis < len && !Character.isWhitespace(text.charAt(vis))) vis++; }
      if (vis >= len) vis = len;
      tp.setColor(textColor);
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

    // -------------------------------------------------- 12 latar adegan bergaya kartun cerita
    static float fmod(float a, float b) { return ((a % b) + b) % b; }
    static float wrapX(float v, float period, float margin) { return fmod(v + margin, period) - margin; }

    void lg(Canvas c, float x1, float y1, float x2, float y2, int c1, int c2) {
      p.setStyle(Paint.Style.FILL);
      p.setShader(new LinearGradient(0, y1, 0, y2, c1, c2, Shader.TileMode.CLAMP));
      c.drawRect(x1, y1, x2, y2, p);
      p.setShader(null);
    }

    void cloud(Canvas c, float x, float y, float s, int col) {
      oval(c, x, y, 95 * s, 34 * s, col);
      oval(c, x - 52 * s, y + 8 * s, 62 * s, 26 * s, col);
      oval(c, x + 58 * s, y + 8 * s, 66 * s, 26 * s, col);
    }

    /** Dinding + lantai ruangan. */
    void interior(Canvas c, float VW, float VH, float gY, int w1, int w2, int f1, int f2) {
      lg(c, 0, 0, VW, gY, w1, w2);
      lg(c, 0, gY, VW, VH, f1, f2);
      rr(c, 0, gY - 14, VW, gY + 4, 0, shade(f1, 0.8f));
      for (int i = 0; i < 14; i++) {
        float bx = VW / 2f + (i - 7) * (VW / 6f), tx = VW / 2f + (i - 7) * (VW / 2.2f);
        line(c, bx, gY + 4, tx, VH, 3, 0x22000000);
      }
    }

    void windowAt(Canvas c, float x, float y, float w, float h, int curtain, float gt) {
      rr(c, x - 12, y - 12, x + w + 12, y + h + 12, 10, 0xFFFFFFFF);
      lg(c, x, y, x + w, y + h, 0xFF7DD3FC, 0xFFE0F2FE);
      dot(c, x + w * 0.7f, y + h * 0.3f, 60, 0x55FFF176);
      dot(c, x + w * 0.7f, y + h * 0.3f, 32, 0xFFFFF176);
      cloud(c, x + w * 0.3f + (float) Math.sin(gt * 0.3f) * 14, y + h * 0.25f, 0.5f, 0xCCFFFFFF);
      float sw = (float) Math.sin(gt * 2f) * 6;
      line(c, x + w * 0.05f, y + h * 0.95f, x + w * 0.5f + sw, y + h * 0.62f, 8, 0xFF16A34A);
      oval(c, x + w * 0.45f + sw, y + h * 0.62f, 34, 14, 0xFF22C55E);
      rr(c, x + w / 2 - 5, y, x + w / 2 + 5, y + h, 0, 0xFFFFFFFF);
      rr(c, x, y + h / 2 - 5, x + w, y + h / 2 + 5, 0, 0xFFFFFFFF);
      rr(c, x - 64, y - 30, x + 26, y + h + 70, 12, curtain);
      rr(c, x + w - 26, y - 30, x + w + 64, y + h + 70, 12, curtain);
    }

    void wallClock(Canvas c, float x, float y, float rad, float gt) {
      dot(c, x, y, rad + 8, 0xFF334155);
      dot(c, x, y, rad, 0xFFFFFFFF);
      line(c, x, y, x, y - rad * 0.65f, 5, 0xFF334155);
      float a = (float) Math.toRadians(gt * 20 - 90);
      line(c, x, y, x + (float) Math.cos(a) * rad * 0.8f, y + (float) Math.sin(a) * rad * 0.8f, 3, 0xFFEF4444);
    }

    void flower(Canvas c, float x, float baseY, float h, int col, float gt, int i) {
      float sw = (float) Math.sin(gt * 1.6f + i) * 5;
      line(c, x, baseY, x + sw, baseY - h, 5, 0xFF16A34A);
      oval(c, x + sw - 14, baseY - h * 0.4f, 16, 7, 0xFF22C55E);
      for (int k = 0; k < 5; k++) {
        double a = k * Math.PI * 2 / 5;
        dot(c, x + sw + (float) Math.cos(a) * 13, baseY - h + (float) Math.sin(a) * 13, 10, col);
      }
      dot(c, x + sw, baseY - h, 8, 0xFFFDE047);
    }

    void butterfly(Canvas c, float x, float y, float gt, int col) {
      float fl = Math.abs((float) Math.sin(gt * 12)) * 0.8f + 0.2f;
      oval(c, x - 10, y, 12 * fl, 16, col);
      oval(c, x + 10, y, 12 * fl, 16, col);
      rr(c, x - 2, y - 10, x + 2, y + 10, 2, 0xFF1F2937);
    }

    void bgTree(Canvas c, float x, float gY, float h, float gt, int i, boolean mango) {
      float sw = (float) Math.sin(gt * 1.1f + i) * 6;
      rr(c, x - 26, gY - h, x + 26, gY + 6, 8, 0xFF8B5A2B);
      dot(c, x - 90 + sw, gY - h - 20, 100, 0xFF16A34A);
      dot(c, x + 90 + sw, gY - h - 20, 100, 0xFF16A34A);
      dot(c, x + sw, gY - h - 90, 115, 0xFF22C55E);
      if (mango) for (int k = 0; k < 6; k++) oval(c, x - 110 + k * 44 + sw, gY - h - 40 - (k % 3) * 48, 14, 19, 0xFFF59E0B);
    }

    void drawAdegan(Canvas c, float VW, float VH, String key, float gY, float hb, float gt) {
      p.setStyle(Paint.Style.FILL);
      switch (key) {
        case "kamar": {
          interior(c, VW, VH, gY, 0xFFE0D2BC, 0xFFCDBBA0, 0xFFB98B5E, 0xFF9C7048);
          windowAt(c, VW * 0.30f, hb + 20, 240, 270, 0xFFF9A8D4, gt);
          rr(c, VW * 0.02f, gY - 400, VW * 0.02f + 200, gY + 6, 8, 0xFF8D5B3A);
          rr(c, VW * 0.02f - 10, gY - 420, VW * 0.02f + 210, gY - 396, 6, 0xFF70462A);
          line(c, VW * 0.02f + 100, gY - 380, VW * 0.02f + 100, gY, 4, 0xFF5E3A22);
          dot(c, VW * 0.02f + 84, gY - 200, 7, 0xFFFDE68A);
          dot(c, VW * 0.02f + 116, gY - 200, 7, 0xFFFDE68A);
          rr(c, VW * 0.44f, gY - 360, VW * 0.98f, gY - 60, 28, 0xFFA16C3A);
          rr(c, VW * 0.455f, gY - 340, VW * 0.965f, gY - 80, 22, 0xFFB98050);
          rr(c, VW * 0.43f, gY - 200, VW * 0.99f, gY + 14, 16, 0xFF5B8DEF);
          for (int i = 0; i < 6; i++) line(c, VW * 0.47f + i * 70, gY - 170, VW * 0.47f + i * 70 - 14, gY - 20, 6, 0x33FFFFFF);
          rr(c, VW * 0.46f, gY - 262, VW * 0.68f, gY - 186, 30, 0xFFFFFFFF);
          rr(c, VW * 0.43f, gY - 200, VW * 0.99f, gY - 160, 16, 0xFF4A78D8);
          wallClock(c, VW * 0.88f, hb + 90, 50, gt);
          rr(c, VW * 0.06f, hb + 40, VW * 0.06f + 120, hb + 130, 6, 0xFF6B7280);
          rr(c, VW * 0.06f + 8, hb + 48, VW * 0.06f + 112, hb + 122, 4, 0xFFA7C4A0);
          break;
        }
        case "dapur": {
          interior(c, VW, VH, gY, 0xFFBFE3DF, 0xFFA7D1CC, 0xFFD6C5A0, 0xFFB9A57C);
          for (float x = 0; x < VW; x += 70) line(c, x, hb, x, gY, 2, 0x33FFFFFF);
          for (float y = hb; y < gY; y += 70) line(c, 0, y, VW, y, 2, 0x33FFFFFF);
          for (int i = 0; i < 3; i++) {
            float lx = VW * (0.2f + i * 0.3f);
            line(c, lx, hb, lx, hb + 100, 4, 0xFF94A3B8);
            oval(c, lx, hb + 112, 46, 28, 0xFF64748B);
            dot(c, lx, hb + 136, 12, 0xAAFDE047);
          }
          rr(c, 0, gY - 300, VW, gY + 6, 0, 0xFFA86F3C);
          for (int i = 0; i < 6; i++) {
            float x0 = i * VW / 6f;
            rr(c, x0 + 14, gY - 270, x0 + VW / 6f - 14, gY - 20, 8, 0xFF8D5B2E);
            dot(c, x0 + VW / 6f - 40, gY - 150, 7, 0xFFFDE68A);
          }
          rr(c, 0, gY - 318, VW, gY - 292, 0, 0xFFE5E7EB);
          oval(c, VW * 0.14f, gY - 332, 78, 24, 0xFFFFFFFF);
          for (int i = 0; i < 4; i++) dot(c, VW * 0.14f - 36 + i * 24, gY - 346, 14, i % 2 == 0 ? 0xFFEF4444 : 0xFFF59E0B);
          oval(c, VW * 0.36f, gY - 326, 90, 18, 0xFFF1F5F9);
          rr(c, VW * 0.34f, gY - 360, VW * 0.38f, gY - 330, 8, 0xFFD97706);
          rr(c, VW * 0.60f, gY - 362, VW * 0.60f + 54, gY - 320, 8, 0xFFF1F5F9);
          rr(c, VW * 0.72f, gY - 400, VW * 0.72f + 150, gY - 322, 10, 0xFF475569);
          rr(c, VW * 0.72f - 10, gY - 416, VW * 0.72f + 160, gY - 396, 8, 0xFF334155);
          for (int i = 0; i < 3; i++) {
            float sx2 = VW * 0.72f + 40 + i * 36, sy2 = gY - 420 - fmod(gt * 40 + i * 30, 90);
            dot(c, sx2, sy2, 12 + i * 2, ((int) (90 - fmod(gt * 40 + i * 30, 90)) << 24) | 0x00FFFFFF);
          }
          break;
        }
        case "ruang_tamu": {
          interior(c, VW, VH, gY, 0xFFC7D2E3, 0xFFB4C2D8, 0xFFC8A982, 0xFFA98B62);
          rr(c, VW * 0.08f, gY - 340, VW * 0.64f, gY - 170, 50, 0xFF5B7BA0);
          rr(c, VW * 0.07f, gY - 260, VW * 0.65f, gY + 8, 40, 0xFF6D8FB5);
          rr(c, VW * 0.04f, gY - 250, VW * 0.12f, gY, 30, 0xFF5B7BA0);
          rr(c, VW * 0.60f, gY - 250, VW * 0.68f, gY, 30, 0xFF5B7BA0);
          rr(c, VW * 0.15f, gY - 300, VW * 0.27f, gY - 190, 24, 0xFFFCA5A5);
          rr(c, VW * 0.42f, gY - 300, VW * 0.54f, gY - 190, 24, 0xFFFDE68A);
          rr(c, VW * 0.72f, hb + 40, VW * 0.72f + 200, hb + 220, 10, 0xFFFFFFFF);
          rr(c, VW * 0.72f + 14, hb + 54, VW * 0.72f + 186, hb + 206, 6, 0xFF93C5FD);
          dot(c, VW * 0.72f + 100, hb + 140, 30, 0xFFFDE047);
          line(c, VW * 0.9f, gY - 320, VW * 0.9f, gY, 8, 0xFF94A3B8);
          tri(c, VW * 0.9f - 54, gY - 320, VW * 0.9f + 54, gY - 320, VW * 0.9f, gY - 410, 0xFFFDE68A);
          dot(c, VW * 0.9f, gY - 330, 120, 0x18FDE047);
          rr(c, VW * 0.71f, gY - 90, VW * 0.71f + 70, gY, 10, 0xFFB45309);
          oval(c, VW * 0.71f + 35, gY - 150, 50, 24, 0xFF22C55E);
          oval(c, VW * 0.71f + 5, gY - 120, 26, 14, 0xFF16A34A);
          break;
        }
        case "kelas": {
          interior(c, VW, VH, gY, 0xFFF1E6C8, 0xFFE6D8B0, 0xFFC9A978, 0xFFA98B5A);
          rr(c, VW * 0.10f, hb + 30, VW * 0.90f, hb + 360, 12, 0xFF8D5B2E);
          rr(c, VW * 0.10f + 14, hb + 44, VW * 0.90f - 14, hb + 346, 8, 0xFF2F6B4F);
          line(c, VW * 0.16f, hb + 110, VW * 0.5f, hb + 100, 6, 0x88FFFFFF);
          line(c, VW * 0.16f, hb + 170, VW * 0.62f, hb + 176, 6, 0x88FFFFFF);
          line(c, VW * 0.16f, hb + 230, VW * 0.40f, hb + 226, 6, 0x88FDE047);
          rr(c, VW * 0.10f, hb + 360, VW * 0.90f, hb + 378, 4, 0xFF70462A);
          wallClock(c, VW * 0.92f, hb + 440 > gY - 120 ? gY - 160 : hb + 440, 40, gt);
          for (int d = 0; d < 2; d++) {
            float dx = VW * (d == 0 ? 0.04f : 0.64f);
            rr(c, dx, gY - 170, dx + 300, gY - 140, 6, 0xFFB07A3F);
            rr(c, dx + 24, gY - 140, dx + 36, gY + 4, 3, 0xFF70462A);
            rr(c, dx + 264, gY - 140, dx + 276, gY + 4, 3, 0xFF70462A);
            rr(c, dx + 30, gY - 320 + 120, dx + 70, gY - 170, 8, 0xFF9A6A38);
          }
          break;
        }
        case "perpustakaan": {
          interior(c, VW, VH, gY, 0xFF5B4030, 0xFF4A3326, 0xFF7A5230, 0xFF5E3F24);
          float rh = Math.max(80f, (gY - hb - 60) / 3f);
          int[] bc = {0xFFEF4444, 0xFF3B82F6, 0xFFF59E0B, 0xFF22C55E, 0xFF8B5CF6, 0xFFEC4899, 0xFF14B8A6};
          for (int row = 0; row < 3; row++) {
            float y0 = hb + 20 + row * rh;
            for (int i = 0; i * 26 < VW + 26; i++) {
              float bw = 18 + (i * 7 + row * 3) % 12, bh = rh * (0.55f + ((i * 37 + row * 11) % 40) / 100f);
              rr(c, i * 26, y0 + rh - bh, i * 26 + bw, y0 + rh, 3, bc[(i + row * 2) % bc.length]);
            }
            rr(c, 0, y0 + rh, VW, y0 + rh + 14, 0, 0xFF3B2718);
          }
          dot(c, VW * 0.5f, hb + 10, 280, 0x1EFDE047);
          break;
        }
        case "klinik": {
          interior(c, VW, VH, gY, 0xFFE6F4F1, 0xFFD4ECE8, 0xFFCBD5E1, 0xFFAFBBCC);
          rr(c, VW * 0.10f, hb + 30, VW * 0.10f + 170, hb + 200, 18, 0xFFFFFFFF);
          rr(c, VW * 0.10f + 62, hb + 56, VW * 0.10f + 108, hb + 174, 6, 0xFFEF4444);
          rr(c, VW * 0.10f + 26, hb + 92, VW * 0.10f + 144, hb + 138, 6, 0xFFEF4444);
          for (int i = 0; i < 6; i++) rr(c, VW * 0.32f + i * 34, hb, VW * 0.32f + i * 34 + 22, gY - 120, 0, 0x55A7F3D0);
          rr(c, VW * 0.46f, gY - 190, VW * 0.99f, gY + 6, 14, 0xFFFFFFFF);
          rr(c, VW * 0.46f, gY - 190, VW * 0.99f, gY - 150, 14, 0xFF93C5FD);
          rr(c, VW * 0.48f, gY - 250, VW * 0.64f, gY - 180, 28, 0xFFF1F5F9);
          line(c, VW * 0.41f, gY - 400, VW * 0.41f, gY, 6, 0xFF94A3B8);
          rr(c, VW * 0.41f - 20, gY - 400, VW * 0.41f + 20, gY - 310, 10, 0xFFBAE6FD);
          dot(c, VW * 0.41f, gY - 290 + fmod(gt * 30, 40), 5, 0xFF38BDF8);
          break;
        }
        case "halaman": {
          lg(c, 0, 0, VW, gY, 0xFF7DD3FC, 0xFFE0F2FE);
          dot(c, VW * 0.82f, hb + 90, 130, 0x33FFF176);
          dot(c, VW * 0.82f, hb + 90, 70, 0xFFFFF176);
          for (int i = 0; i < 3; i++) cloud(c, fmod(gt * 14 + i * 430, VW + 300) - 150, hb + 40 + i * 80, 1f, 0xCCFFFFFF);
          lg(c, 0, gY - 100, VW, VH, 0xFF86EFAC, 0xFF22C55E);
          for (float x = -10; x < VW; x += 54) {
            rr(c, x, gY - 160, x + 34, gY + 10, 8, 0xFFFFFFFF);
            tri(c, x, gY - 160, x + 34, gY - 160, x + 17, gY - 192, 0xFFFFFFFF);
          }
          rr(c, 0, gY - 120, VW, gY - 98, 0, 0xFFF1F5F9);
          rr(c, 0, gY - 50, VW, gY - 28, 0, 0xFFF1F5F9);
          bgTree(c, VW * 0.16f, gY - 10, 330, gt, 1, true);
          int[] fc = {0xFFF472B6, 0xFFFACC15, 0xFFFB7185, 0xFFFFFFFF, 0xFFC084FC};
          for (int i = 0; i < 11; i++) flower(c, (i * 109 + 70) % (VW - 40) + 20, gY + 46, 90 + (i * 31) % 70, fc[i % 5], gt, i);
          butterfly(c, fmod(gt * 60, VW + 100) - 50, hb + 300 + (float) Math.sin(gt * 2) * 40, gt, 0xFFFB923C);
          butterfly(c, VW - fmod(gt * 45, VW + 100) + 50, hb + 420 + (float) Math.sin(gt * 2.6f) * 30, gt, 0xFFA78BFA);
          for (int i = 0; i < 9; i++) {
            float px2 = fmod(i * 131 + gt * (20 + i * 2), VW + 60) - 30, py2 = fmod(i * 177 + gt * (50 + i * 4), gY - hb) + hb;
            c.save(); c.translate(px2, py2); c.rotate(gt * 80 + i * 30); oval(c, 0, 0, 12, 6, 0xCCF9A8D4); c.restore();
          }
          break;
        }
        case "ladang": {
          lg(c, 0, 0, VW, gY, 0xFFE9D8A6, 0xFFF6E7C1);
          dot(c, VW * 0.78f, hb + 100, 170, 0x33FDBA74);
          dot(c, VW * 0.78f, hb + 100, 100, 0xFFFB923C);
          path.reset(); path.moveTo(0, gY - 40);
          for (float x = 0; x <= VW + 40; x += 40) path.lineTo(x, gY - 150 - 50 * (float) Math.sin(x * 0.005f + 2));
          path.lineTo(VW + 40, gY - 40); path.close();
          p.setStyle(Paint.Style.FILL); p.setColor(0xFFC9A66B); c.drawPath(path, p);
          for (float x = -10; x < VW; x += 54) {
            rr(c, x, gY - 140, x + 30, gY + 8, 6, 0xFFD6BC8A);
            tri(c, x, gY - 140, x + 30, gY - 140, x + 15, gY - 168, 0xFFD6BC8A);
          }
          rr(c, 0, gY - 100, VW, gY - 82, 0, 0xFFC4A874);
          lg(c, 0, gY - 30, VW, VH, 0xFFC8A061, 0xFF9A7440);
          for (int i = 0; i < 10; i++) {
            float cx2 = (i * 211 + 40) % VW, cy2 = gY - 10 + (i * 29) % 70;
            line(c, cx2, cy2, cx2 + 40, cy2 + 14, 4, 0x558B6B3A);
            line(c, cx2 + 40, cy2 + 14, cx2 + 70, cy2 + 4, 4, 0x558B6B3A);
          }
          rr(c, VW * 0.18f - 20, gY - 340, VW * 0.18f + 20, gY + 8, 8, 0xFF6B4A2B);
          line(c, VW * 0.18f, gY - 260, VW * 0.18f - 110, gY - 360, 12, 0xFF6B4A2B);
          line(c, VW * 0.18f, gY - 300, VW * 0.18f + 100, gY - 400, 12, 0xFF6B4A2B);
          line(c, VW * 0.18f - 70, gY - 320, VW * 0.18f - 120, gY - 300, 7, 0xFF6B4A2B);
          for (int i = 0; i < 5; i++) {
            float x = VW * (0.45f + i * 0.1f);
            line(c, x, gY + 40, x + 14, gY - 40, 5, 0xFF8B6B3A);
            oval(c, x + 24, gY - 36, 22, 8, 0xFFA16207);
          }
          for (int i = 0; i < 6; i++) {
            float y = gY - 40 + i * 12;
            line(c, 0, y + (float) Math.sin(gt * 3 + i) * 3, VW, y + (float) Math.sin(gt * 3 + i + 1) * 3, 3, 0x14FFFFFF);
          }
          break;
        }
        case "jalan": {
          lg(c, 0, 0, VW, gY, 0xFF93C5FD, 0xFFE0F2FE);
          int[] bcol = {0xFF94A3B8, 0xFFCBD5E1, 0xFFA8B5C8, 0xFFE2D9C5, 0xFF9AA9BE};
          for (int i = 0; i < 8; i++) {
            float bx = i * (VW / 7f) - 20, bh = 220 + (i * 67) % 200, bw = VW / 7f - 8;
            rr(c, bx, gY - 60 - bh, bx + bw, gY - 60, 0, bcol[i % 5]);
            for (int wy = 0; wy < bh - 40; wy += 54) for (int wx = 0; wx + 40 < bw; wx += 48)
              rr(c, bx + 14 + wx, gY - 60 - bh + 20 + wy, bx + 38 + wx, gY - 60 - bh + 50 + wy, 3, ((wx / 48 + wy / 54 + i) % 3 == 0) ? 0xFFFDE68A : 0xFF7DA2C9);
          }
          rr(c, 0, gY - 60, VW, gY, 0, 0xFF4B5563);
          for (float x = -fmod(gt * 120, 120); x < VW; x += 120) rr(c, x, gY - 32, x + 60, gY - 26, 2, 0xFFFDE047);
          float carx = fmod(gt * 160, VW + 500) - 250;
          rr(c, carx, gY - 92, carx + 150, gY - 44, 14, 0xFFEF4444);
          rr(c, carx + 36, gY - 124, carx + 112, gY - 84, 12, 0xFFFCA5A5);
          dot(c, carx + 34, gY - 42, 16, 0xFF111827); dot(c, carx + 116, gY - 42, 16, 0xFF111827);
          lg(c, 0, gY, VW, VH, 0xFFD1D5DB, 0xFFB6BDC8);
          for (float x = 0; x < VW; x += 140) line(c, x, gY, x - 30, VH, 3, 0x22000000);
          line(c, VW * 0.9f, gY - 330, VW * 0.9f, gY + 4, 10, 0xFF475569);
          rr(c, VW * 0.9f - 50, gY - 346, VW * 0.9f + 20, gY - 316, 10, 0xFF475569);
          dot(c, VW * 0.9f - 30, gY - 304, 16, 0xFFFDE68A);
          break;
        }
        case "taman": {
          lg(c, 0, 0, VW, gY, 0xFF7DD3FC, 0xFFE0F2FE);
          for (int i = 0; i < 2; i++) cloud(c, fmod(gt * 12 + i * 600, VW + 300) - 150, hb + 50 + i * 90, 1f, 0xCCFFFFFF);
          rr(c, 0, gY - 120, VW, gY, 0, 0xFF4ADE80);
          bgTree(c, VW * 0.12f, gY - 10, 300, gt, 0, false);
          bgTree(c, VW * 0.5f, gY - 10, 250, gt, 2, false);
          bgTree(c, VW * 0.88f, gY - 10, 320, gt, 4, false);
          lg(c, 0, gY, VW, VH, 0xFFEBDDBA, 0xFFD7C497);
          rr(c, VW * 0.28f, gY - 130, VW * 0.28f + 280, gY - 100, 8, 0xFF8B5A2B);
          rr(c, VW * 0.28f, gY - 190, VW * 0.28f + 280, gY - 150, 8, 0xFFA16C3A);
          rr(c, VW * 0.28f + 24, gY - 100, VW * 0.28f + 40, gY - 14, 4, 0xFF334155);
          rr(c, VW * 0.28f + 240, gY - 100, VW * 0.28f + 256, gY - 14, 4, 0xFF334155);
          int[] fc2 = {0xFFF472B6, 0xFFFACC15, 0xFFFB7185, 0xFFC084FC};
          for (int i = 0; i < 8; i++) flower(c, (i * 143 + 60) % (VW - 40) + 20, gY - 16, 50 + (i * 23) % 40, fc2[i % 4], gt, i);
          butterfly(c, fmod(gt * 55, VW + 100) - 50, hb + 320 + (float) Math.sin(gt * 2) * 40, gt, 0xFFFB923C);
          for (int i = 0; i < 2; i++) {
            float bx = fmod(gt * (80 + i * 30) + i * 300, VW + 200) - 100, by = hb + 140 + i * 70 + (float) Math.sin(gt * 3 + i) * 12;
            line(c, bx - 16, by, bx, by + 8 * (float) Math.sin(gt * 10), 4, 0xFF334155);
            line(c, bx, by + 8 * (float) Math.sin(gt * 10), bx + 16, by, 4, 0xFF334155);
          }
          break;
        }
        case "pasar": {
          interior(c, VW, VH, gY, 0xFFFDE9B0, 0xFFF9D977, 0xFFD6C7A7, 0xFFB5A583);
          for (int i = 0; i < 10; i++) {
            float x0 = i * VW / 10f;
            rr(c, x0, hb, x0 + VW / 10f, hb + 110, 0, i % 2 == 0 ? 0xFFEF4444 : 0xFFFFFFFF);
            oval(c, x0 + VW / 20f, hb + 110, VW / 20f, 24, i % 2 == 0 ? 0xFFEF4444 : 0xFFFFFFFF);
          }
          for (int s2 = 0; s2 < 2; s2++) {
            float x0 = VW * (s2 == 0 ? 0.03f : 0.56f);
            rr(c, x0, gY - 190, x0 + VW * 0.4f, gY - 150, 8, 0xFF8B5A2B);
            rr(c, x0 + 20, gY - 150, x0 + 40, gY + 4, 4, 0xFF6B4423);
            rr(c, x0 + VW * 0.4f - 40, gY - 150, x0 + VW * 0.4f - 20, gY + 4, 4, 0xFF6B4423);
            int[] fr = {0xFFEF4444, 0xFFF59E0B, 0xFF22C55E, 0xFFA855F7};
            for (int k = 0; k < 3; k++) {
              float cx2 = x0 + 40 + k * (VW * 0.4f - 80) / 3f;
              rr(c, cx2, gY - 250, cx2 + (VW * 0.4f - 80) / 3f - 14, gY - 190, 8, 0xFFB45309);
              for (int j = 0; j < 5; j++) dot(c, cx2 + 18 + j * 18, gY - 262 + (j % 2) * 8, 15, fr[(k + s2 * 2 + j) % 4]);
            }
          }
          for (int i = 0; i < 4; i++) {
            float lx = VW * (0.2f + i * 0.2f);
            line(c, lx, hb + 130, lx, hb + 190 + (float) Math.sin(gt * 2 + i) * 6, 3, 0xFF78350F);
            dot(c, lx, hb + 210 + (float) Math.sin(gt * 2 + i) * 6, 22, 0xFFEF4444);
          }
          break;
        }
        case "pantai": {
          lg(c, 0, 0, VW, gY - 120, 0xFF38BDF8, 0xFFBAE6FD);
          dot(c, VW * 0.8f, hb + 80, 130, 0x33FFF176);
          dot(c, VW * 0.8f, hb + 80, 70, 0xFFFFF176);
          cloud(c, fmod(gt * 12, VW + 300) - 150, hb + 50, 1f, 0xCCFFFFFF);
          lg(c, 0, gY - 240, VW, gY - 40, 0xFF0EA5E9, 0xFF38BDF8);
          for (int i = 0; i < 9; i++) {
            float wx = fmod(i * 230 + gt * 30, VW + 200) - 100, wy = gY - 220 + (i % 4) * 40;
            line(c, wx, wy, wx + 90, wy, 5, 0x66FFFFFF);
          }
          lg(c, 0, gY - 50, VW, VH, 0xFFFDE68A, 0xFFF5D18B);
          for (float x = 0; x <= VW; x += 30) dot(c, x, gY - 50 + (float) Math.sin(x * 0.03f + gt * 2) * 8, 22, 0xAAFFFFFF);
          path.reset(); path.moveTo(VW * 0.12f, gY + 20); path.quadTo(VW * 0.1f, gY - 200, VW * 0.19f, gY - 380);
          p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(34); p.setStrokeCap(Paint.Cap.ROUND); p.setColor(0xFF8B5A2B);
          c.drawPath(path, p); p.setStyle(Paint.Style.FILL);
          for (int k = 0; k < 6; k++) {
            c.save(); c.translate(VW * 0.19f, gY - 380); c.rotate(-80 + k * 32 + (float) Math.sin(gt * 1.5f + k) * 4);
            oval(c, 80, 0, 90, 18, k % 2 == 0 ? 0xFF16A34A : 0xFF22C55E);
            c.restore();
          }
          float ux = VW * 0.82f;
          line(c, ux, gY - 260, ux, gY + 10, 8, 0xFF78350F);
          for (int k = 0; k < 6; k++) {
            p.setColor(k % 2 == 0 ? 0xFFEF4444 : 0xFFFFFFFF);
            r.set(ux - 130, gY - 330, ux + 130, gY - 190);
            c.drawArc(r, 180 + k * 30, 30, true, p);
          }
          dot(c, VW * 0.5f, gY + 14, 10, 0xFFFDA4AF);
          dot(c, VW * 0.56f, gY + 26, 8, 0xFFFBCFE8);
          for (int i = 0; i < 2; i++) {
            float bx = fmod(gt * (70 + i * 30) + i * 400, VW + 200) - 100, by = hb + 140 + i * 80;
            line(c, bx - 18, by, bx, by + 9 * (float) Math.sin(gt * 9), 4, 0xFFFFFFFF);
            line(c, bx, by + 9 * (float) Math.sin(gt * 9), bx + 18, by, 4, 0xFFFFFFFF);
          }
          break;
        }
        case "desa": {
          lg(c, 0, 0, VW, gY - 110, 0xFF60A5FA, 0xFFFEF3C7);
          dot(c, VW * 0.18f, hb + 90, 120, 0x33FFF176);
          dot(c, VW * 0.18f, hb + 90, 64, 0xFFFFF176);
          for (int i = 0; i < 2; i++) cloud(c, fmod(gt * 10 + i * 560, VW + 300) - 150, hb + 60 + i * 80, 1f, 0xDDFFFFFF);
          tri(c, VW * 0.05f, gY - 110, VW * 0.30f, gY - 400, VW * 0.58f, gY - 110, 0xFF7C9CC4);
          tri(c, VW * 0.40f, gY - 110, VW * 0.68f, gY - 340, VW * 0.98f, gY - 110, 0xFF8EAED3);
          oval(c, VW * 0.25f, gY - 90, VW * 0.5f, 80, 0xFF6FBF73);
          oval(c, VW * 0.80f, gY - 80, VW * 0.5f, 70, 0xFF5DAE62);
          lg(c, 0, gY - 130, VW, gY, 0xFFA3D977, 0xFF6BAF3A);
          for (int i = 0; i < 5; i++) {
            float yy = gY - 118 + i * 24;
            line(c, 0, yy, VW, yy, 4, 0x3322863A);
            for (float x = -fmod(scroll + gt * 6 + i * 31, 40); x < VW; x += 40)
              line(c, x, yy + 12, x + 6, yy + 2 + (float) Math.sin(gt * 3 + x) * 3, 3, 0x6622863A);
          }
          float hx = wrapX(VW * 0.70f - scroll * 0.5f, VW + 700f, 350f);
          rr(c, hx, gY - 230, hx + 220, gY - 100, 6, 0xFFE9D8B4);
          tri(c, hx - 24, gY - 226, hx + 110, gY - 330, hx + 244, gY - 226, 0xFFB45309);
          rr(c, hx + 28, gY - 190, hx + 88, gY - 130, 6, 0xFF7DD3FC);
          rr(c, hx + 128, gY - 190, hx + 190, gY - 100, 6, 0xFF8B5A2B);
          float[] kx = {wrapX(VW * 0.10f - scroll * 0.5f, VW + 500f, 250f), wrapX(VW * 0.55f - scroll * 0.5f, VW + 500f, 250f)};
          for (int i = 0; i < 2; i++) {
            line(c, kx[i], gY - 20, kx[i] + 20, gY - 300, 18, 0xFF8B5A2B);
            palmTop(c, kx[i] + 20, gY - 310, 90, gt, i);
          }
          lg(c, 0, gY, VW, VH, 0xFFD9C08C, 0xFFB8985F);
          for (int i = 0; i < 7; i++) oval(c, wrapX((i * 191 + 80) - scroll, VW + 80f, 40f), gY + 40 + (i * 53) % 200, 22 + i % 3 * 8, 8, 0x22000000);
          int[] fcd = {0xFFF472B6, 0xFFFACC15, 0xFFFB7185};
          for (int i = 0; i < 5; i++) flower(c, wrapX((i * 233 + 40) % (VW - 40) + 20 - scroll, VW + 80f, 40f), gY + 6, 46 + (i * 17) % 30, fcd[i % 3], gt, i);
          for (int i = 0; i < 2; i++) {
            float bx = fmod(gt * (80 + i * 30) + i * 300, VW + 200) - 100, by = hb + 140 + i * 70 + (float) Math.sin(gt * 3 + i) * 12;
            line(c, bx - 16, by, bx, by + 8 * (float) Math.sin(gt * 10), 4, 0xFF334155);
            line(c, bx, by + 8 * (float) Math.sin(gt * 10), bx + 16, by, 4, 0xFF334155);
          }
          break;
        }
        case "angkasa": {
          lg(c, 0, 0, VW, gY, 0xFF04050E, 0xFF1E1B4B);
          dot(c, VW * 0.22f, hb + 260, 280, 0x1FA855F7);
          dot(c, VW * 0.86f, hb + 560, 320, 0x1F38BDF8);
          float zona = Math.max(200f, gY - hb + 150);
          for (int i = 0; i < 70; i++) {
            float sx = (i * 277 + 31) % VW, sy = hb - 150 + (i * 491) % zona;
            float tw = 0.35f + 0.65f * Math.abs((float) Math.sin(gt * (1.2f + (i % 5) * 0.4f) + i));
            dot(c, sx, sy, 1.5f + (i % 3), ((int) (255 * tw) << 24) | 0x00FFFFFF);
          }
          float ss = fmod(gt * 0.35f, 1f);
          if (ss < 0.35f) {
            float k = ss / 0.35f, sx0 = VW * (1.05f - k * 0.9f), sy0 = hb + 40 + k * 260;
            int fade = (int) (255 * (1f - k)) << 24;
            line(c, sx0, sy0, sx0 + 170, sy0 - 62, 5, fade | 0x00FFFFFF);
            dot(c, sx0, sy0, 7, fade | 0x00FFFFFF);
          }
          float px = VW * 0.76f, py = hb + 250;
          p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(14); p.setStrokeCap(Paint.Cap.ROUND); p.setColor(0xDDFDE68A);
          r.set(px - 230, py - 52, px + 230, py + 52);
          c.drawArc(r, 180, 180, false, p);
          p.setStyle(Paint.Style.FILL);
          dot(c, px, py, 118, 0xFFF59E0B);
          oval(c, px, py - 40, 100, 14, 0x33B45309);
          oval(c, px, py + 10, 106, 16, 0x33B45309);
          oval(c, px, py + 60, 80, 12, 0x33B45309);
          p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(14); p.setStrokeCap(Paint.Cap.ROUND); p.setColor(0xDDFDE68A);
          c.drawArc(r, 0, 180, false, p);
          p.setStyle(Paint.Style.FILL);
          dot(c, VW * 0.14f, hb + 470, 64, 0xFFCBD5E1);
          dot(c, VW * 0.12f, hb + 450, 12, 0x55475569);
          dot(c, VW * 0.165f, hb + 490, 9, 0x55475569);
          float rk = fmod(gt * 90, VW + 400) - 200, ry = hb + 420 - rk * 0.12f;
          c.save();
          c.translate(rk, ry);
          c.rotate(-8);
          oval(c, -60, 0, 50 + (float) Math.sin(gt * 30) * 10, 14, 0xCCFB923C);
          rr(c, -40, -22, 56, 22, 20, 0xFFE5E7EB);
          tri(c, 56, -22, 98, 0, 56, 22, 0xFFEF4444);
          dot(c, 14, 0, 11, 0xFF38BDF8);
          tri(c, -40, -22, -62, -44, -14, -22, 0xFFEF4444);
          tri(c, -40, 22, -62, 44, -14, 22, 0xFFEF4444);
          c.restore();
          lg(c, 0, gY, VW, VH, 0xFF9CA3AF, 0xFF6B7280);
          oval(c, VW * 0.2f, gY + 4, VW * 0.45f, 46, 0xFFA8AFBA);
          oval(c, VW * 0.85f, gY + 10, VW * 0.4f, 40, 0xFFA8AFBA);
          for (int i = 0; i < 6; i++) {
            float cx2 = (i * 211 + 90) % VW, cy2 = gY + 50 + (i * 67) % 220;
            oval(c, cx2, cy2, 46 + i % 3 * 14, 14 + i % 3 * 4, 0x33111827);
            oval(c, cx2 - 6, cy2 - 4, 40 + i % 3 * 12, 10 + i % 3 * 3, 0x22FFFFFF);
          }
          break;
        }
        default: break;
      }
      // debu / serbuk halus melayang (seperti contoh)
      float span = Math.max(100f, gY - hb);
      for (int i = 0; i < 16; i++) {
        float x = fmod(i * 97 + gt * (6 + i % 4), VW);
        float y = hb + fmod(i * 181 - gt * (9 + i % 5), span);
        float tw = 0.5f + 0.5f * (float) Math.sin(gt * 2 + i);
        dot(c, x, y, 3 + i % 3, ((int) (40 + 60 * tw) << 24) | 0x00FFFFFF);
      }
    }

    // -------------------------------------------------- 12 teks efek suara
    final String[][] FX = {{"gerah", "gerah..."}, {"brrr", "brrr..."}, {"wuss", "WUSSS!"}, {"hah", "HAH!"},
        {"terik", "terik..."}, {"duar", "DUAR!"}, {"tok", "tok tok!"}, {"zzz", "zzz..."},
        {"ting", "TING!"}, {"hmm", "hmm..."}, {"uhuk", "uhuk!"}, {"wow", "WOW!"}};
    final int[] FX_COL = {0xFFFDE047, 0xFF93C5FD, 0xFFFFFFFF, 0xFFFDBA74, 0xFFFDE047, 0xFFFB7185,
        0xFFFCD34D, 0xFFC4B5FD, 0xFFFDE047, 0xFFE2E8F0, 0xFFFCA5A5, 0xFFFDE047};

    void drawFx(Canvas c, String key, float x, float y, float ts, float gt) {
      int idx = -1;
      for (int i = 0; i < FX.length; i++) if (FX[i][0].equals(key)) idx = i;
      if (idx < 0) return;
      float a0 = ts - 0.45f;
      if (a0 < 0 || a0 > 3.2f) return;
      float sc = pop(a0 / 0.3f) * (1f - clamp((a0 - 2.7f) / 0.5f));
      if (sc <= 0.01f) return;
      c.save();
      c.translate(x, y + (float) Math.sin(gt * 5) * 5);
      c.rotate(-8 + (float) Math.sin(gt * 4) * 3);
      c.scale(sc, sc);
      tp.setTextSize(78);
      String tx = FX[idx][1];
      float w = tp.measureText(tx);
      tp.setStyle(Paint.Style.STROKE);
      tp.setStrokeWidth(14);
      tp.setStrokeJoin(Paint.Join.ROUND);
      tp.setColor(0xFF1E1B4B);
      c.drawText(tx, -w / 2, 0, tp);
      tp.setStyle(Paint.Style.FILL);
      tp.setColor(FX_COL[idx]);
      c.drawText(tx, -w / 2, 0, tp);
      c.restore();
    }

    // -------------------------------------------------- 12 ekspresi wajah manusia
    void faceExpr(Canvas c, float t, String ex, boolean speaking, int skin, int hair, int dark, int lip) {
      float blink = (t % 3.5f) < 0.12f ? 0.2f : 1f;
      float x1 = 14, x2 = 46, ey = -498;
      boolean arcEyes = "senang".equals(ex) || "malu".equals(ex);
      boolean lineEyes = "ngantuk".equals(ex);
      boolean wide = "kaget".equals(ex) || "takut".equals(ex);
      boolean lidded = "lelah".equals(ex) || "kepanasan".equals(ex);
      for (int k = 0; k < 2; k++) {
        float x = k == 0 ? x1 : x2;
        if (arcEyes) {
          p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(5); p.setStrokeCap(Paint.Cap.ROUND); p.setColor(dark);
          r.set(x - 9, ey - 6, x + 9, ey + 10);
          c.drawArc(r, 200, 140, false, p);
          p.setStyle(Paint.Style.FILL);
        } else if (lineEyes) {
          line(c, x - 8, ey + 3, x + 8, ey + 3, 5, dark);
        } else if (wide) {
          dot(c, x, ey, 14, dark);
          dot(c, x, ey, 12, 0xFFFFFFFF);
          dot(c, x + 1, ey + 1, "kaget".equals(ex) ? 4 : 3, dark);
        } else if (lidded) {
          oval(c, x, ey + 4, 8, 5 * blink + 1, dark);
          line(c, x - 9, ey - 1, x + 9, ey - 1, 4, shade(skin, 0.7f));
        } else if ("mikir".equals(ex)) {
          oval(c, x + 4, ey - 4, 7, 9 * blink + 1, dark);
        } else if ("marah".equals(ex)) {
          oval(c, x, ey + 2, 7, 6 * blink + 1, dark);
        } else {
          oval(c, x, ey, 7, 9 * blink + 1, dark);
        }
      }
      // alis
      float[] b;   // x1a,y1a,x1b,y1b, x2a,y2a,x2b,y2b
      switch (ex) {
        case "sedih": b = new float[]{4, -514, 26, -525, 36, -525, 58, -514}; break;
        case "marah": b = new float[]{4, -528, 26, -513, 36, -513, 58, -528}; break;
        case "kaget": case "takut": b = new float[]{4, -532, 26, -537, 36, -537, 58, -532}; break;
        case "bingung": b = new float[]{4, -516, 26, -516, 36, -538, 58, -528}; break;
        case "mikir": b = new float[]{4, -536, 26, -530, 36, -520, 58, -520}; break;
        case "lelah": case "kepanasan": b = new float[]{4, -512, 26, -514, 36, -514, 58, -512}; break;
        case "semangat": b = new float[]{4, -526, 26, -531, 36, -531, 58, -526}; break;
        default: b = new float[]{4, -518, 26, -522, 36, -522, 58, -518}; break;
      }
      line(c, b[0], b[1], b[2], b[3], "marah".equals(ex) ? 7 : 5, hair);
      line(c, b[4], b[5], b[6], b[7], "marah".equals(ex) ? 7 : 5, hair);
      dot(c, 60, -484, 6, shade(skin, 0.88f));
      // pipi
      int blush = "malu".equals(ex) ? 0x88F472B6 : "marah".equals(ex) || "kepanasan".equals(ex) ? 0x66EF4444 : 0x44F472B6;
      dot(c, 22, -468, "malu".equals(ex) ? 15 : 11, blush);
      // mulut
      if (speaking) {
        float open = 4 + 16 * Math.abs((float) Math.sin(t * 13f));
        oval(c, 38, -456, 14, open / 2f + 2f, lip);
      } else {
        p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(5); p.setStrokeCap(Paint.Cap.ROUND); p.setStrokeJoin(Paint.Join.ROUND); p.setColor(lip);
        switch (ex) {
          case "sedih": case "marah":
            r.set(24, -462, 54, -444); c.drawArc(r, 200, 140, false, p); break;
          case "takut": case "bingung":
            path.reset(); path.moveTo(24, -456);
            for (int i = 1; i <= 5; i++) path.lineTo(24 + i * 6, -456 + (i % 2 == 1 ? -5 : 0));
            c.drawPath(path, p); break;
          case "malu":
            r.set(28, -466, 50, -452); c.drawArc(r, 20, 140, false, p); break;
          case "lelah":
            c.drawLine(26, -456, 50, -456, p); break;
          case "mikir":
            c.drawLine(30, -456, 52, -460, p); break;
          default:
            r.set(22, -474, 56, -446); c.drawArc(r, 20, 140, false, p); break;
        }
        p.setStyle(Paint.Style.FILL);
        if ("kaget".equals(ex)) oval(c, 38, -456, 8, 12, lip);
        if ("kepanasan".equals(ex)) oval(c, 38, -456, 12, 9, lip);
        if ("ngantuk".equals(ex)) oval(c, 38, -456, 6, 7, lip);
        if ("semangat".equals(ex)) { oval(c, 38, -458, 16, 11, lip); oval(c, 38, -462, 12, 4, 0xFFFFFFFF); }
      }
      // pelengkap: keringat, air mata, tanda tanya, Z, titik pikiran, kilau
      if ("takut".equals(ex) || "kepanasan".equals(ex) || "lelah".equals(ex) || "bingung".equals(ex)) {
        float dy = (float) Math.sin(t * 3) * 3;
        tri(c, 70, -540 + dy, 62, -520 + dy, 78, -520 + dy, 0xFF7DD3FC);
        dot(c, 70, -516 + dy, 8, 0xFF7DD3FC);
      }
      if ("sedih".equals(ex)) dot(c, 20, -482 + fmod(t * 40, 30), 5, 0xFF7DD3FC);
      tp.setStyle(Paint.Style.FILL);
      if ("bingung".equals(ex)) { tp.setColor(0xFFFDE047); tp.setTextSize(54); c.drawText("?", 76, -560 + (float) Math.sin(t * 4) * 4, tp); }
      if ("ngantuk".equals(ex)) { tp.setColor(0xFFC4B5FD); tp.setTextSize(48); c.drawText("Z", 76, -550 - fmod(t * 20, 20), tp); }
      if ("mikir".equals(ex)) for (int i = 0; i < 3; i++) dot(c, 80 + i * 22, -560 - i * 14, 6 + i * 3, 0xCCFFFFFF);
      if ("semangat".equals(ex)) for (int i = 0; i < 3; i++) {
        float tw = 0.5f + 0.5f * (float) Math.sin(t * 6 + i * 2);
        dot(c, 70 + i * 16, -560 + (i % 2) * 22, 3 + tw * 4, 0xFFFDE047);
      }
    }

    // -------------------------------------------------- pulau terpencil (pandangan dari atas / foto udara)
    static float enter0(float ts) { return (ts - 0.05f) / 0.55f; }

    /** Bentuk pulau tak beraturan (satuan: jari-jari referensi 330). */
    void blobPath(float r0, float wob, float ph) {
      path.reset();
      for (int d = 0; d <= 360; d += 6) {
        double a = Math.toRadians(d);
        float rad = r0 * (1f + 0.12f * (float) Math.sin(3 * a + 1) + 0.07f * (float) Math.sin(5 * a + 2) + 0.04f * (float) Math.sin(7 * a))
            + wob * (float) Math.sin(12 * a + ph);
        float x = rad * (float) Math.cos(a), y = rad * 0.94f * (float) Math.sin(a);
        if (d == 0) path.moveTo(x, y); else path.lineTo(x, y);
      }
      path.close();
    }

    void blob(Canvas c, float r0, int col) {
      blobPath(r0, 0, 0);
      p.setStyle(Paint.Style.FILL);
      p.setColor(col);
      c.drawPath(path, p);
    }

    void palmTop(Canvas c, float x, float y, float size, float t, int idx) {
      c.save();
      c.translate(x, y);
      oval(c, 8, 10, size * 1.05f, size * 0.95f, 0x33000000);
      c.rotate((float) Math.sin(t * 1.2f + idx) * 6f + idx * 17);
      for (int k = 0; k < 8; k++) {
        c.save();
        c.rotate(k * 45f);
        oval(c, size * 0.55f, 0, size * 0.58f, size * 0.14f, (k % 2 == 0) ? 0xFF1B7F3A : 0xFF22A04B);
        line(c, size * 0.1f, 0, size * 1.05f, 0, 3, 0xFF16692F);
        c.restore();
      }
      dot(c, 0, 0, size * 0.16f, 0xFF7C4A21);
      dot(c, 4, -3, size * 0.07f, 0xFFA16207);
      c.restore();
    }

    void drawPulau(Canvas c, float VW, float VH, float icx, float icy, float R, float hb, float gt) {
      float sc = R / 330f;
      // laut: makin jauh dari pulau makin dalam
      float rad = Math.max(VW, VH) * 0.75f;
      float f1 = Math.min(0.35f, R * 1.35f / rad);
      float f2 = Math.min(0.7f, f1 + 0.22f);
      p.setStyle(Paint.Style.FILL);
      p.setShader(new RadialGradient(icx, icy, rad, new int[]{0xFF67E8F9, 0xFF2BC4E0, 0xFF0A7BB8, 0xFF04365F},
          new float[]{0f, f1, f2, 1f}, Shader.TileMode.CLAMP));
      c.drawRect(0, 0, VW, VH, p);
      p.setShader(null);

      // riak ombak di permukaan laut
      for (int i = 0; i < 46; i++) {
        float x = ((i * 137.5f + gt * (16 + (i % 5) * 3)) % (VW + 80)) - 40;
        float y = (i * 251.3f) % VH;
        float len = 30 + (i % 4) * 14;
        int al = (int) (40 + 40 * Math.sin(gt * 1.5f + i));
        line(c, x, y, x + len, y + (i % 3 - 1) * 3, 4, (al << 24) | 0x00FFFFFF);
      }

      c.save();
      c.translate(icx, icy);
      c.scale(sc, sc);
      // buih ombak di tepi pulau
      for (int j = 0; j < 3; j++) {
        float rr0 = 330f * (1.2f + 0.06f * j + 0.025f * (float) Math.sin(gt * 1.5f + j));
        blobPath(rr0, 6f, gt * 2f + j);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(7);
        p.setColor(((0x66 - j * 0x1C) << 24) | 0x00FFFFFF);
        c.drawPath(path, p);
      }
      p.setStyle(Paint.Style.FILL);
      blob(c, 330f * 1.2f, 0x6638D9E8);        // laguna dangkal
      blob(c, 330f * 1.0f, 0xFFF5DEB3);        // pantai berpasir
      blob(c, 330f * 0.84f, 0xFF4CAF50);       // rumput
      blob(c, 330f * 0.62f, 0xFF2E8B3E);       // hutan kecil
      blob(c, 330f * 0.30f, 0xFF6FBF5A);       // bukit
      oval(c, -60, 40, 52, 30, 0xFF38BDF8);    // kolam air tawar
      oval(c, -66, 34, 34, 16, 0x66FFFFFF);
      float[][] pm = {{25, .66f}, {95, .62f}, {150, .70f}, {205, .64f}, {255, .70f}, {330, .62f}};
      for (int i = 0; i < pm.length; i++) {
        double a = Math.toRadians(pm[i][0]);
        palmTop(c, (float) Math.cos(a) * 330f * pm[i][1], (float) Math.sin(a) * 330f * pm[i][1] * 0.94f, 52, gt, i);
      }
      // gubuk
      c.save();
      c.translate(-125, -100);
      oval(c, 6, 8, 62, 52, 0x33000000);
      rr(c, -56, -44, 56, 44, 8, 0xFFB45309);
      rr(c, -56, -44, 56, 0, 8, 0xFFD97706);
      rr(c, -56, -4, 56, 4, 2, 0xFF92400E);
      c.restore();
      // api unggun
      c.translate(10, -5);
      for (int k = 0; k < 8; k++) {
        double a = k * Math.PI / 4;
        dot(c, (float) Math.cos(a) * 24, (float) Math.sin(a) * 24, 7, 0xFF78716C);
      }
      float fl = 14 + (float) Math.sin(gt * 14) * 3;
      dot(c, 0, 0, fl + 6, 0x55FB923C);
      dot(c, 0, 0, fl, 0xFFF97316);
      dot(c, 0, 0, fl * 0.5f, 0xFFFDE047);
      c.restore();

      // perahu kecil mengitari pulau jauh di laut
      float ba = gt * 0.18f;
      float bx = icx + (float) Math.cos(ba) * R * 1.65f, by = icy + (float) Math.sin(ba) * R * 1.45f;
      c.save();
      c.translate(bx, by);
      c.rotate((float) Math.toDegrees(ba) + 90);
      for (int k = 1; k < 5; k++) oval(c, 0, k * 22, 8 + k * 3, 5 + k * 2, ((0x55 - k * 0x10) << 24) | 0x00FFFFFF);
      oval(c, 0, 0, 14 * sc + 8, 26 * sc + 12, 0xFF92400E);
      rr(c, -3, -12, 3, 12, 2, 0xFFFFFFFF);
      c.restore();

      // bayangan awan yang melintas
      for (int i = 0; i < 3; i++) {
        float x = ((gt * 18 + i * 520) % (VW + 700)) - 350;
        float y = hb + 80 + i * 330 % Math.max(1f, VH - hb - 200);
        oval(c, x, y, 230, 95, 0x1F000000);
        oval(c, x + 120, y + 30, 150, 70, 0x1F000000);
      }

      // kompas
      float kx = VW - 120, ky = hb + 100;
      p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(5); p.setColor(0x99FFFFFF);
      c.drawCircle(kx, ky, 52, p);
      p.setStyle(Paint.Style.FILL);
      tri(c, kx - 14, ky, kx + 14, ky, kx, ky - 48, 0xFFEF4444);
      tri(c, kx - 14, ky, kx + 14, ky, kx, ky + 48, 0xFFFFFFFF);
    }

    void drawAerialStage(Canvas c, float VW, float icx, float icy, float R, float hb,
                         VideoScriptAi.Scene s, String host, float gt, float ts, float nat, float enter,
                         int accent, float ps) {
      float sc = R / 330f;
      boolean speaking = ts < nat - 0.6f;
      boolean human = "pria".equals(host) || "wanita".equals(host);
      boolean hasChr = s.chr != null && !"none".equals(s.chr);
      float en = pop(enter);

      c.save();
      c.translate(icx, icy);
      c.scale(sc, sc);
      if (human) {
        float w = 0.55f;
        float hx = 180f * (float) Math.sin(w * gt);
        float v = (float) Math.cos(w * gt);
        float face = clamp(v * 2f + 0.5f) * 2f - 1f;
        drawTopHuman(c, hx, 125, gt, en, speaking, "wanita".equals(host), accent, face, v);
      } else {
        drawTopRobot(c, -60, 125, gt, en, speaking, accent);
      }
      if (hasChr) {
        c.save();
        c.translate(150, -70);
        drawTopChar(c, s.chr, gt, pop((ts - 0.25f) / 0.55f));
        c.restore();
      }
      c.restore();

      if (!"none".equals(s.visual)) {   // properti: lencana kecil di pojok kiri atas laut
        float pe = pop((ts - 0.35f) / 0.5f) * ps * 0.42f;
        float px = VW * 0.16f, py = hb + 105;
        dot(c, px, py, 92 * Math.min(1f, pe * 2.4f), 0x44FFFFFF);
        c.save();
        c.translate(px, py);
        c.scale(pe, pe);
        drawProp(c, s.visual, gt, accent);
        c.restore();
      }
    }

    void drawTopHuman(Canvas c, float x, float y, float t, float en, boolean speaking, boolean wanita, int accent, float face, float v) {
      if (en <= 0.01f) return;
      float k = pop(en);
      int skin = wanita ? 0xFFF3C9A0 : 0xFFE5B07A;
      int hair = wanita ? 0xFF5B3A29 : 0xFF1F2937;
      int shirt = wanita ? 0xFFEC4899 : 0xFF3B82F6;
      float amp = Math.min(1f, Math.abs(v) * 2.5f);
      float st = (float) Math.sin(x * 0.06f) * 22f * amp;
      if (Math.abs(face) < 0.08f) face = face < 0 ? -0.08f : 0.08f;
      c.save();
      c.translate(x, y);
      c.scale(k, k);
      oval(c, 4, 8, 46, 56, 0x40000000);
      c.scale(face, 1f);
      oval(c, st, -16, 22, 11, 0xFF111827);      // kaki
      oval(c, -st, 16, 22, 11, 0xFF111827);
      oval(c, -st * 0.8f, -50, 20, 10, shirt);   // lengan belakang
      dot(c, -st * 0.8f + 18, -50, 8, skin);
      oval(c, 0, 0, 26, 46, shirt);              // bahu dan badan
      if (wanita) oval(c, -4, 0, 12, 40, 0x33FFFFFF); else rr(c, -4, -6, 4, 6, 2, accent);
      if (speaking) {                            // tangan menjelaskan ke depan
        float g = (float) Math.sin(t * 5f) * 10f;
        oval(c, 24 + g, 52, 26, 10, shirt);
        dot(c, 46 + g, 52, 9, skin);
      } else {
        oval(c, st * 0.8f, 50, 20, 10, shirt);
        dot(c, st * 0.8f + 18, 50, 8, skin);
      }
      if (wanita) oval(c, -14, 0, 36, 24, hair);   // rambut panjang
      dot(c, 16, 0, 25, skin);                     // kepala
      dot(c, 14, -25, 7, skin);
      dot(c, 14, 25, 7, skin);
      dot(c, 11, 0, 23, hair);
      dot(c, 40, 0, 5, skin);                      // hidung
      c.restore();
      if (speaking) {                              // gelembung bicara
        for (int i = 0; i < 3; i++) {
          float pu = 0.5f + 0.5f * (float) Math.sin(t * 7f - i * 0.9f);
          dot(c, x + (i - 1) * 24, y - 100 - pu * 8, 7 + pu * 2, 0xCCFFFFFF);
        }
      }
    }

    void drawTopRobot(Canvas c, float x, float y, float t, float en, boolean speaking, int accent) {
      if (en <= 0.01f) return;
      float k = pop(en);
      c.save();
      c.translate(x, y + (float) Math.sin(t * 3f) * 4f);
      c.scale(k, k);
      oval(c, 6, 10, 56, 56, 0x40000000);
      rr(c, -14, -64, 14, -40, 8, 0xFFCBD5E1);
      rr(c, -14, 40, 14, 64, 8, 0xFFCBD5E1);
      rr(c, -44, -44, 44, 44, 16, 0xFFF1F5F9);
      rr(c, -32, -32, 32, 32, 12, 0xFF0F172A);
      rr(c, 6, -20, 26, 20, 8, 0xFF22D3EE);
      dot(c, -12, 0, 8 + (float) Math.sin(t * 6f) * 2f, accent);
      if (speaking) for (int i = 0; i < 3; i++) {
        float pu = 0.5f + 0.5f * (float) Math.sin(t * 7f - i * 0.9f);
        dot(c, (i - 1) * 24, -90 - pu * 8, 7, 0xCCFFFFFF);
      }
      c.restore();
    }

    /** Tokoh pendamping dilihat dari atas, menghadap kiri. */
    void drawTopChar(Canvas c, String name, float t, float en) {
      float k = pop(en);
      if (k <= 0.01f) return;
      c.save();
      c.scale(k, k);
      oval(c, 4, 8, 70, 46, 0x38000000);
      float sw = (float) Math.sin(t * 3f);
      switch (name) {
        case "rusa":
          for (int i = 0; i < 4; i++) dot(c, (i < 2 ? -34 : 34), (i % 2 == 0 ? -30 : 30), 8, 0xFF8A5528);
          oval(c, 0, 0, 62, 30, 0xFFB9783F);
          for (int i = 0; i < 5; i++) dot(c, -30 + i * 15, (i % 2 == 0 ? -8 : 8), 5, 0xFFFDE8C8);
          dot(c, 64, 0, 9, 0xFFFDE8C8);
          oval(c, -72, 0, 26, 18, 0xFFB9783F);
          dot(c, -96, 0, 6, 0xFF2B1B10);
          for (int sg = -1; sg <= 1; sg += 2) {
            line(c, -70, sg * 12, -92, sg * 46, 6, 0xFF6B4423);
            line(c, -84, sg * 34, -64, sg * 52, 5, 0xFF6B4423);
            line(c, -90, sg * 44, -112, sg * 54, 5, 0xFF6B4423);
          }
          break;
        case "hantu": {
          float fp = (float) Math.sin(t * 4f) * 7f;
          oval(c, 4, -54, 24, 52 + fp, 0xFF6B4423);
          oval(c, 4, 54, 24, 52 + fp, 0xFF6B4423);
          oval(c, 44, 0, 28, 14, 0xFF6B4423);
          oval(c, 0, 0, 38, 32, 0xFF8B5E34);
          oval(c, 6, 0, 22, 20, 0xFFF5DEB3);
          dot(c, -36, 0, 22, 0xFF8B5E34);
          dot(c, -44, -9, 8, 0xFFFFFFFF); dot(c, -44, 9, 8, 0xFFFFFFFF);
          dot(c, -47, -9, 4, 0xFF111827); dot(c, -47, 9, 4, 0xFF111827);
          tri(c, -56, -5, -56, 5, -70, 0, 0xFFF97316);
          break;
        }
        case "kelinci":
          oval(c, 0, 0, 50, 32, 0xFFFFFFFF);
          dot(c, 54, 0, 14, 0xFFFFFFFF);
          oval(c, -52, 0, 24, 21, 0xFFFFFFFF);
          oval(c, -26, -14 + sw * 2, 30, 8, 0xFFFFFFFF);
          oval(c, -26, 14 - sw * 2, 30, 8, 0xFFFFFFFF);
          oval(c, -26, -14 + sw * 2, 20, 4, 0xFFFDA4AF);
          oval(c, -26, 14 - sw * 2, 20, 4, 0xFFFDA4AF);
          dot(c, -74, 0, 5, 0xFFF472B6);
          dot(c, -62, -9, 3, 0xFF1F2937); dot(c, -62, 9, 3, 0xFF1F2937);
          break;
        case "tupai":
          oval(c, 62, -sw * 12, 56, 26, 0xFFB45309);
          oval(c, 62, -sw * 12, 38, 12, 0xFFF59E0B);
          oval(c, 0, 0, 40, 24, 0xFFD97706);
          dot(c, -44, 0, 19, 0xFFD97706);
          dot(c, -38, -16, 8, 0xFFD97706); dot(c, -38, 16, 8, 0xFFD97706);
          dot(c, -62, 0, 5, 0xFF1F2937);
          dot(c, -52, -8, 3, 0xFF1F2937); dot(c, -52, 8, 3, 0xFF1F2937);
          oval(c, -26, 0, 12, 9, 0xFFA16207);
          break;
        case "beruang":
          oval(c, 0, 0, 58, 48, 0xFF8B5A2B);
          dot(c, -30, -48, 15, 0xFF8B5A2B); dot(c, -30, 48, 15, 0xFF8B5A2B);
          dot(c, 30, -48, 15, 0xFF8B5A2B); dot(c, 30, 48, 15, 0xFF8B5A2B);
          dot(c, -58, 0, 29, 0xFF8B5A2B);
          dot(c, -50, -26, 11, 0xFF8B5A2B); dot(c, -50, 26, 11, 0xFF8B5A2B);
          dot(c, -50, -26, 5, 0xFFD2A679); dot(c, -50, 26, 5, 0xFFD2A679);
          oval(c, -82, 0, 14, 11, 0xFFD2A679);
          dot(c, -92, 0, 4, 0xFF1F2937);
          dot(c, -72, -10, 3, 0xFF1F2937); dot(c, -72, 10, 3, 0xFF1F2937);
          break;
        default: break;
      }
      c.restore();
    }

    // -------------------------------------------------- latar hutan
    // urutan sama dengan VideoScriptAi.BGS setelah 5 latar polos: hutan, hutan_senja, hutan_malam, sungai, padang
    final int[] F_ACC = {0xFFFDE047, 0xFFFBBF24, 0xFF67E8F9, 0xFFFDE047, 0xFFF9A8D4};
    final int[][] F_SKY = {
        {0xFF38BDF8, 0xFFD9F99D}, {0xFF9A3412, 0xFFFDBA74}, {0xFF0B1026, 0xFF1E3A5F},
        {0xFF38BDF8, 0xFFE0F2FE}, {0xFF60A5FA, 0xFFFEF9C3}};
    final int[][] F_TREE = {      // lapis jauh, tengah, dekat
        {0xFF4D9A6B, 0xFF2F7D4F, 0xFF14532D}, {0xFF8A5A44, 0xFF5B3A33, 0xFF2E1F2B},
        {0xFF16324F, 0xFF0F2540, 0xFF081428}, {0xFF5BAE7E, 0xFF3A8F5F, 0xFF1F6B45},
        {0xFF86C27A, 0xFF5FA55A, 0xFF3E8745}};
    final int[][] F_GROUND = {
        {0xFF3FA55B, 0xFF166534}, {0xFF4D7C3A, 0xFF1F3D1C}, {0xFF14532D, 0xFF052E16},
        {0xFF4CAF6A, 0xFF1B6B3A}, {0xFF8BC34A, 0xFF4D8F2F}};

    static int shade(int col, float f) {
      int a = col >>> 24;
      int rr_ = Math.min(255, (int) (((col >> 16) & 255) * f));
      int gg = Math.min(255, (int) (((col >> 8) & 255) * f));
      int bb = Math.min(255, (int) ((col & 255) * f));
      return (a << 24) | (rr_ << 16) | (gg << 8) | bb;
    }

    void oval(Canvas c, float cx, float cy, float rx, float ry, int col) {
      p.setStyle(Paint.Style.FILL);
      p.setColor(col);
      r.set(cx - rx, cy - ry, cx + rx, cy + ry);
      c.drawOval(r, p);
    }

    void dot(Canvas c, float cx, float cy, float rad, int col) {
      p.setStyle(Paint.Style.FILL);
      p.setColor(col);
      c.drawCircle(cx, cy, rad, p);
    }

    void line(Canvas c, float x1, float y1, float x2, float y2, float w, int col) {
      p.setStyle(Paint.Style.STROKE);
      p.setStrokeWidth(w);
      p.setStrokeCap(Paint.Cap.ROUND);
      p.setColor(col);
      c.drawLine(x1, y1, x2, y2, p);
      p.setStyle(Paint.Style.FILL);
    }

    void tri(Canvas c, float x1, float y1, float x2, float y2, float x3, float y3, int col) {
      path.reset();
      path.moveTo(x1, y1);
      path.lineTo(x2, y2);
      path.lineTo(x3, y3);
      path.close();
      p.setStyle(Paint.Style.FILL);
      p.setColor(col);
      c.drawPath(path, p);
    }

    void drawForest(Canvas c, float VW, float VH, int k, float groundY, float hb, float gt) {
      p.setStyle(Paint.Style.FILL);
      p.setShader(new LinearGradient(0, 0, 0, groundY, F_SKY[k][0], F_SKY[k][1], Shader.TileMode.CLAMP));
      c.drawRect(0, 0, VW, VH, p);
      p.setShader(null);

      float sx = VW * 0.78f, sy = hb + (groundY - hb) * 0.22f;
      if (k == 2) {   // malam: bintang + bulan sabit
        for (int i = 0; i < 28; i++) {
          float x = (i * 197 + 40) % VW, y = (i * 83) % (groundY * 0.55f);
          float tw = 0.5f + 0.5f * (float) Math.sin(gt * 2 + i);
          dot(c, x, y, 3 + (i % 3), ((int) (110 + 120 * tw) << 24) | 0x00FFFFFF);
        }
        dot(c, sx, sy, 150, 0x22FFF7D6);
        dot(c, sx, sy, 78, 0xFFFFF7D6);
        dot(c, sx + 32, sy - 14, 66, 0xFF10264A);
      } else {
        boolean sore = k == 1;
        dot(c, sx, sy, 170 + (float) Math.sin(gt * 2) * 10, sore ? 0x33FFB347 : 0x33FFF3A0);
        dot(c, sx, sy, 84, sore ? 0xFFFFB347 : 0xFFFFF176);
        for (int i = 0; i < 5; i++) {   // sinar matahari tipis
          c.save();
          c.translate(sx, sy);
          c.rotate(gt * 5 + i * 28 - 56);
          tri(c, 0, 0, -46, 1500, 46, 1500, 0x12FFFFFF);
          c.restore();
        }
        for (int i = 0; i < 3; i++) {   // awan
          float x = ((gt * 14 + i * 430) % (VW + 300)) - 150, y = hb + 30 + i * 80;
          oval(c, x, y, 95, 34, 0x88FFFFFF);
          oval(c, x - 52, y + 8, 62, 26, 0x88FFFFFF);
          oval(c, x + 58, y + 8, 66, 26, 0x88FFFFFF);
        }
      }

      // bukit jauh
      path.reset();
      path.moveTo(0, groundY);
      for (float x = 0; x <= VW + 40; x += 40) {
        float xs = x + scroll * 0.1f;
        float y = groundY - 170 - 60 * (float) Math.sin(xs * 0.004f + 1) - 35 * (float) Math.sin(xs * 0.011f);
        path.lineTo(x, y);
      }
      path.lineTo(VW + 40, groundY);
      path.close();
      p.setColor(shade(F_TREE[k][0], 1.12f));
      c.drawPath(path, p);

      drawTrees(c, VW, groundY, 0, F_TREE[k][0], gt, k == 2);
      drawTrees(c, VW, groundY, 1, F_TREE[k][1], gt, k == 2);

      if (k == 3) {   // sungai mengalir di belakang tokoh
        p.setShader(new LinearGradient(0, groundY - 130, 0, groundY - 40, 0xFF7DD3FC, 0xFF0EA5E9, Shader.TileMode.CLAMP));
        c.drawRect(0, groundY - 130, VW, groundY - 40, p);
        p.setShader(null);
        for (int i = 0; i < 12; i++) {
          float x = ((gt * 70 + i * 170) % (VW + 200)) - 100, y = groundY - 118 + (i % 4) * 19;
          line(c, x, y, x + 60 + (i % 3) * 14, y, 5, 0x77FFFFFF);
        }
      }

      drawTrees(c, VW, groundY, 2, F_TREE[k][2], gt, k == 2);

      // tanah + rumput
      p.setShader(new LinearGradient(0, groundY, 0, VH, F_GROUND[k][0], F_GROUND[k][1], Shader.TileMode.CLAMP));
      c.drawRect(0, groundY, VW, VH, p);
      p.setShader(null);
      int blade = shade(F_GROUND[k][0], 1.18f);
      int wj0 = (int) (scroll / 36f);
      float woff = scroll - wj0 * 36f;
      for (int i = 0; i * 36 < VW + 72; i++) {
        int wj = i + wj0;
        float x = i * 36 - woff, sw = (float) Math.sin(gt * 2 + wj * 0.7f) * 5;
        tri(c, x, groundY + 8, x + 10 + sw, groundY - 26 - (wj % 3) * 9, x + 20, groundY + 8, blade);
        if (wj % 7 == 3) {
          dot(c, x + 8, groundY + 26, 8, (wj % 2 == 0) ? 0xFFF9A8D4 : 0xFFFDE047);
          dot(c, x + 8, groundY + 26, 3, 0xFFFFFFFF);
        }
      }

      if (k == 2) {   // kunang-kunang
        for (int i = 0; i < 14; i++) {
          float x = (i * 173) % VW + 40 * (float) Math.sin(gt * 0.8f + i);
          float y = groundY - 110 - (i * 97) % 450 + 30 * (float) Math.sin(gt * 1.1f + i * 2);
          float pulse = 0.5f + 0.5f * (float) Math.sin(gt * 3 + i * 1.7f);
          dot(c, x, y, 16, ((int) (30 + 50 * pulse) << 24) | 0x00FFF59D);
          dot(c, x, y, 5, ((int) (110 + 145 * pulse) << 24) | 0x00FFF59D);
        }
      } else {        // daun berguguran
        int lc = k == 1 ? 0xCCF59E0B : 0xCC86EFAC;
        for (int i = 0; i < 8; i++) {
          float x = ((i * 211 + gt * (25 + i * 3)) % (VW + 100)) - 50;
          float y = (gt * (60 + i * 7) + i * 260) % (groundY * 0.9f);
          c.save();
          c.translate(x, y);
          c.rotate(gt * 90 + i * 40);
          oval(c, 0, 0, 15, 7, lc);
          c.restore();
        }
      }
    }

    void drawTrees(Canvas c, float VW, float groundY, int layer, int col, float gt, boolean malam) {
      int n = layer == 2 ? 4 : 7 + layer;
      for (int i = 0; i < n; i++) {
        float x;
        if (layer == 2) x = i == 0 ? 30 : i == 1 ? 190 : i == 2 ? VW - 190 : VW - 30;
        else x = (i + 0.5f) * VW / n + ((i * 131 + layer * 57) % 60 - 30);
        if (layer < 2) x = wrapX(x - scroll * (layer == 0 ? 0.25f : 0.55f), VW + 520f, 260f);
        float h = layer == 0 ? 280 + (i * 37) % 70 : layer == 1 ? 400 + (i * 53) % 110 : 640 + (i * 41) % 120;
        float tw = 20 + layer * 14;
        float sway = (float) Math.sin(gt * 1.1f + i * 1.3f) * (4 + layer * 3);
        rr(c, x - tw / 2, groundY - h, x + tw / 2, groundY + 4, 6, shade(col, 0.62f));
        float top = groundY - h;
        if ((i + layer) % 2 == 0) {      // pohon pinus: segitiga bertingkat
          for (int t = 0; t < 3; t++) {
            float w = (150 + layer * 55) * (1f - t * 0.22f);
            float y0 = top + 40 + t * (h * 0.17f);
            tri(c, x - w / 2 + sway * (t + 1) * 0.3f, y0 + h * 0.26f, x + w / 2 + sway * (t + 1) * 0.3f, y0 + h * 0.26f,
                x + sway, y0 - h * 0.1f, col);
          }
        } else {                          // pohon bulat: tiga gumpalan daun
          float rad = 80 + layer * 36;
          dot(c, x - rad * 0.6f + sway, top + rad * 0.55f, rad * 0.78f, col);
          dot(c, x + rad * 0.6f + sway, top + rad * 0.55f, rad * 0.78f, col);
          dot(c, x + sway, top - rad * 0.2f, rad * 0.9f, shade(col, 1.08f));
        }
        if (malam && layer == 1 && i % 3 == 0) {   // mata kecil di balik pohon (suasana malam)
          dot(c, x - 10, groundY - h * 0.45f, 4, 0xCCFDE047);
          dot(c, x + 10, groundY - h * 0.45f, 4, 0xCCFDE047);
        }
      }
    }

    // -------------------------------------------------- tokoh pendamping (menghadap kiri ke arah robot)
    void drawChar(Canvas c, String name, float t, float enter, boolean speaking) {
      float s = pop(enter);
      if (s <= 0.01f) return;
      c.save();
      c.scale(s, s);
      oval(c, 0, 4, 140, 17, 0x44000000);
      float sp = speaking ? 1.7f : 1f;
      switch (name) {
        case "rusa": drawRusa(c, t, sp); break;
        case "hantu": drawHantu(c, t, sp); break;
        case "kelinci": drawKelinci(c, t, sp); break;
        case "tupai": drawTupai(c, t, sp); break;
        case "beruang": drawBeruang(c, t, sp); break;
        default: break;
      }
      c.restore();
    }

    // -------------------------------------------------- tokoh pendamping (lebih detail: bayangan, kilau, pipi, mulut bicara)

    /** Garis lengkung (untuk senyum, bulu, belang). */
    void kurva(Canvas c, float x1, float y1, float cx, float cy, float x2, float y2, float w, int col) {
      path.reset();
      path.moveTo(x1, y1);
      path.quadTo(cx, cy, x2, y2);
      p.setStyle(Paint.Style.STROKE);
      p.setStrokeWidth(w);
      p.setStrokeCap(Paint.Cap.ROUND);
      p.setColor(col);
      c.drawPath(path, p);
      p.setStyle(Paint.Style.FILL);
    }

    /** Mata bulat berkilau. ry kecil = sedang berkedip. */
    void mataKilau(Canvas c, float x, float y, float rx, float ry, int ink) {
      oval(c, x, y, rx, ry, ink);
      if (ry > rx * 0.55f) {
        dot(c, x + rx * 0.30f, y - ry * 0.35f, rx * 0.36f, 0xFFFFFFFF);
        dot(c, x - rx * 0.35f, y + ry * 0.35f, rx * 0.18f, 0xCCFFFFFF);
      }
    }

    /** 0..1: seberapa terbuka mulut saat tokoh bicara. */
    float bukaMulut(float t, float sp) {
      return sp > 1.2f ? 0.35f + 0.65f * Math.abs((float) Math.sin(t * 9f)) : 0f;
    }

    void drawRusa(Canvas c, float t, float sp) {
      int brown = 0xFFB9783F, dark = 0xFF8A5528, cream = 0xFFFDE8C8, horn = 0xFF6B4423, ink = 0xFF1F2937, hoof = 0xFF3F2A1A;
      float mo = bukaMulut(t, sp);
      float bob = (float) Math.sin(t * 2.2f * sp) * 4f;
      for (float lx : new float[]{-92, -52, 62, 102}) rr(c, lx - 12, -150, lx + 12, 0, 8, dark);
      for (float lx : new float[]{-92, -52, 62, 102}) rr(c, lx - 14, -14, lx + 14, 2, 6, hoof);
      oval(c, 14, -184 + bob, 125, 62, dark);
      oval(c, 10, -192 + bob, 125, 62, brown);
      oval(c, 8, -166 + bob, 100, 26, 0xFFE9B97A);
      oval(c, -30, -222 + bob, 60, 16, 0x24FFFFFF);
      for (int i = 0; i < 6; i++) dot(c, -60 + i * 32, -205 + (i % 2) * 28 + bob, 7, cream);
      for (int i = 0; i < 4; i++) dot(c, -44 + i * 34, -178 + (i % 2) * 10 + bob, 5, 0x88FDE8C8);
      oval(c, 140, -218 + (float) Math.sin(t * 5) * 4, 16, 22, cream);
      line(c, -92, -205 + bob, -140, -292 + bob, 56, dark);
      line(c, -92, -205 + bob, -140, -292 + bob, 52, brown);
      line(c, -104, -225 + bob, -130, -272 + bob, 22, 0x44FDE8C8);
      c.save();
      c.translate(0, bob);
      c.rotate((float) Math.sin(t * 1.6f) * 3, -150, -300);
      line(c, -150, -345, -142, -425, 9, horn);
      line(c, -144, -398, -178, -425, 8, horn);
      line(c, -147, -372, -180, -388, 8, horn);
      line(c, -142, -425, -146, -446, 7, horn);
      line(c, -122, -345, -108, -420, 9, horn);
      line(c, -111, -398, -80, -420, 8, horn);
      line(c, -108, -420, -104, -442, 7, horn);
      oval(c, -128, -338, 14, 30, dark);
      oval(c, -128, -336, 7, 20, 0xFFFDA4AF);
      oval(c, -162, -310, 54, 42, brown);
      oval(c, -176, -330, 26, 12, 0x24FFFFFF);
      oval(c, -150, -344, 14, 32, brown);
      oval(c, -150, -342, 7, 20, 0xFFFDA4AF);
      oval(c, -208, -295, 34, 25, cream);
      oval(c, -184, -298, 14, 9, 0x55F87171);
      dot(c, -236, -297, 9, 0xFF2B1B10);
      dot(c, -239, -300, 3, 0x88FFFFFF);
      float bl = (t % 3.2f) < 0.12f ? 2f : 9f;
      mataKilau(c, -174, -322, 8, bl, ink);
      if (mo > 0.05f) {
        oval(c, -214, -280, 13, 3f + 9f * mo, 0xFF7F1D1D);
      } else {
        kurva(c, -232, -284, -216, -272, -196, -286, 4, ink);
      }
      c.restore();
    }

    void drawHantu(Canvas c, float t, float sp) {
      int brown = 0xFF8B5E34, dark = 0xFF6B4423, cream = 0xFFF5DEB3, ring = 0xFFFBBF24, ink = 0xFF111827;
      float mo = bukaMulut(t, sp);
      rr(c, -150, -32, 150, -6, 12, 0xFF6B4423);
      rr(c, -150, -32, 150, -24, 10, 0x22FFFFFF);
      rr(c, -44, -44, -22, -22, 6, 0xFFF59E0B);
      rr(c, 22, -44, 44, -22, 6, 0xFFF59E0B);
      for (int i = 0; i < 3; i++) {
        line(c, -42 + i * 9, -26, -42 + i * 9, -12, 4, 0xFFB45309);
        line(c, 24 + i * 9, -26, 24 + i * 9, -12, 4, 0xFFB45309);
      }
      float tilt = (float) Math.sin(t * 1.4f * sp) * 4f;
      c.save();
      c.rotate(tilt, 0, -40);
      oval(c, 5, -164, 100, 122, dark);
      oval(c, 0, -170, 100, 122, brown);
      oval(c, -42, -232, 42, 28, 0x22FFFFFF);
      oval(c, 0, -150, 68, 90, cream);
      for (int r = 0; r < 4; r++) {
        int cols = (r % 2 == 0) ? 3 : 2;
        for (int k = 0; k < cols; k++) {
          float fx = cols == 3 ? -38 + k * 38 : -19 + k * 38;
          float fy = -206 + r * 32;
          kurva(c, fx - 14, fy, fx, fy + 14, fx + 14, fy, 5, 0xFFD2B07A);
        }
      }
      float flap = (float) Math.sin(t * 3f * sp) * 5f;
      c.save(); c.translate(-98, -235); c.rotate(10 + flap); oval(c, 0, 62, 30, 86, dark); oval(c, -6, 50, 16, 62, 0x22FFFFFF); c.restore();
      c.save(); c.translate(98, -235); c.rotate(-10 - flap); oval(c, 0, 62, 30, 86, dark); oval(c, 6, 50, 16, 62, 0x22FFFFFF); c.restore();
      tri(c, -82, -268, -34, -276, -86, -332, dark);
      tri(c, 82, -268, 34, -276, 86, -332, dark);
      tri(c, -74, -274, -44, -278, -80, -318, 0xFFA97B4E);
      tri(c, 74, -274, 44, -278, 80, -318, 0xFFA97B4E);
      oval(c, -46, -245, 58, 56, 0xFFFDE9B8);
      oval(c, 46, -245, 58, 56, 0xFFFDE9B8);
      float blink = (t % 3.6f) < 0.14f ? 0.1f : 1f;
      dot(c, -46, -245, 48, ring);
      dot(c, 46, -245, 48, ring);
      oval(c, -46, -245, 40, 40 * blink + 1, 0xFFFFFFFF);
      oval(c, 46, -245, 40, 40 * blink + 1, 0xFFFFFFFF);
      oval(c, -52, -245, 17, 17 * blink + 1, ink);
      oval(c, 40, -245, 17, 17 * blink + 1, ink);
      if (blink > 0.5f) {
        dot(c, -46, -251, 6, 0xFFFFFFFF);
        dot(c, 46, -251, 6, 0xFFFFFFFF);
      }
      line(c, -92, -288, -28, -280, 8, dark);
      line(c, 92, -288, 28, -280, 8, dark);
      oval(c, -76, -212, 15, 9, 0x55F87171);
      oval(c, 76, -212, 15, 9, 0x55F87171);
      float oy = 10f * mo;
      tri(c, -15, -242, 15, -242, 0, -214, 0xFFF97316);
      tri(c, -11, -224 + oy, 11, -224 + oy, 0, -206 + oy, 0xFFEA580C);
      c.restore();
    }

    void drawKelinci(Canvas c, float t, float sp) {
      int white = 0xFFFFFFFF, grey = 0xFFE2E8F0, shadow = 0xFFCBD5E1, pink = 0xFFFDA4AF, ink = 0xFF1F2937;
      float mo = bukaMulut(t, sp);
      float hop = -Math.abs((float) Math.sin(t * 3.4f * sp)) * 34f;
      c.save();
      c.translate(0, hop);
      dot(c, 120, -96, 24, shadow);
      dot(c, 118, -100, 22, white);
      oval(c, 24, -112, 96, 86, shadow);
      oval(c, 20, -118, 96, 86, white);
      oval(c, 30, -150, 54, 22, 0x10000000);
      oval(c, 62, -80, 56, 50, grey);
      oval(c, 62, -88, 38, 28, 0x40FFFFFF);
      oval(c, -62, -62, 28, 18, white);
      oval(c, -30, -58, 28, 18, white);
      for (int i = 0; i < 2; i++) {
        line(c, -74 + i * 32, -60, -74 + i * 32, -50, 2, shadow);
        line(c, -62 + i * 32, -60, -62 + i * 32, -50, 2, shadow);
      }
      float w = (float) Math.sin(t * 2.2f) * 6f;
      c.save(); c.translate(-80, -280); c.rotate(-12 + w); oval(c, 0, -52, 21, 84, shadow); oval(c, 0, -54, 19, 82, white); oval(c, 0, -50, 10, 62, pink); c.restore();
      c.save(); c.translate(-42, -284); c.rotate(10 - w); oval(c, 0, -52, 21, 84, shadow); oval(c, 0, -54, 19, 82, white); oval(c, 0, -50, 10, 62, pink); c.restore();
      oval(c, -58, -222, 64, 56, shadow);
      oval(c, -62, -228, 64, 56, white);
      oval(c, -100, -208, 18, 12, 0x66FDA4AF);
      float bl = (t % 3.0f) < 0.12f ? 2f : 9f;
      mataKilau(c, -88, -240, 9, bl, ink);
      line(c, -108, -256, -84, -262, 3, 0xFF94A3B8);
      dot(c, -124, -226, 8, 0xFFF472B6);
      for (int i = 0; i < 3; i++) line(c, -122, -222 + i * 8, -160, -232 + i * 12, 2.5f, 0xFF94A3B8);
      if (mo > 0.05f) {
        oval(c, -116, -206, 10, 3f + 8f * mo, 0xFF7F1D1D);
      } else {
        rr(c, -119, -212, -107, -196, 3, shadow);
        rr(c, -118, -212, -108, -198, 3, white);
        kurva(c, -126, -218, -118, -206, -108, -218, 3, ink);
      }
      tri(c, -105, -85, -105, -50, -166, -68, 0xFFF97316);
      line(c, -120, -76, -120, -62, 3, 0xFFC2410C);
      line(c, -138, -72, -138, -64, 3, 0xFFC2410C);
      line(c, -166, -68, -186, -78, 7, 0xFF22C55E);
      line(c, -166, -68, -188, -58, 7, 0xFF22C55E);
      line(c, -166, -68, -192, -68, 6, 0xFF16A34A);
      c.restore();
    }

    void drawTupai(Canvas c, float t, float sp) {
      int orange = 0xFFD97706, tail = 0xFFB45309, cream = 0xFFFDE68A, ink = 0xFF1F2937, dark = 0xFF92400E;
      float mo = bukaMulut(t, sp);
      c.save();
      c.translate(70, -90);
      c.rotate(-14 + (float) Math.sin(t * 2f * sp) * 8f);
      oval(c, 52, -150, 62, 138, tail);
      oval(c, 52, -150, 36, 106, 0xFFF59E0B);
      oval(c, 40, -190, 14, 66, 0x55FFF3C4);
      for (int i = 0; i < 4; i++) kurva(c, 16, -92 - i * 38, 52, -80 - i * 38, 88, -92 - i * 38, 6, 0x55713F12);
      c.restore();
      oval(c, 4, -122, 72, 92, dark);
      oval(c, 0, -128, 72, 92, orange);
      oval(c, 20, -176, 30, 40, 0x22FFFFFF);
      oval(c, -26, -122, 42, 68, cream);
      oval(c, -30, -14, 42, 18, tail);
      oval(c, 40, -14, 42, 18, tail);
      for (int i = 0; i < 3; i++) line(c, -60 + i * 10, -14, -60 + i * 10, -6, 2.5f, dark);
      float bob = (float) Math.sin(t * 2.6f * sp) * 4f;
      c.save();
      c.translate(0, bob);
      dot(c, -66, -302, 19, orange); dot(c, -66, -302, 10, 0xFFFDA4AF);
      dot(c, -18, -304, 19, orange); dot(c, -18, -304, 10, 0xFFFDA4AF);
      line(c, -66, -318, -70, -342, 5, tail);
      line(c, -18, -320, -14, -344, 5, tail);
      dot(c, -38, -246, 56, dark);
      dot(c, -42, -250, 56, orange);
      oval(c, -60, -280, 24, 12, 0x24FFFFFF);
      oval(c, -72, -236, 34, 26, cream);
      oval(c, -28, -232, 14, 9, 0x55F87171);
      float bl = (t % 3.3f) < 0.12f ? 2f : 10f;
      mataKilau(c, -62, -262, 10, bl, ink);
      line(c, -78, -280, -50, -278, 4, dark);
      dot(c, -98, -244, 8, ink);
      dot(c, -100, -247, 2.5f, 0x99FFFFFF);
      for (int i = 0; i < 2; i++) line(c, -94, -238 + i * 8, -130, -246 + i * 14, 2.5f, 0x99713F12);
      if (mo > 0.05f) {
        oval(c, -84, -224, 12, 3f + 9f * mo, 0xFF7F1D1D);
      } else {
        kurva(c, -92, -228, -82, -218, -68, -230, 4, ink);
        rr(c, -86, -226, -78, -214, 2, 0xFFFFFFFF);
      }
      c.restore();
      dot(c, -100, -158, 9, orange);
      dot(c, -68, -158, 9, orange);
      oval(c, -84, -148, 24, 28, 0xFFA16207);
      oval(c, -90, -156, 6, 10, 0x33FFFFFF);
      oval(c, -84, -170, 25, 13, 0xFF713F12);
      for (int i = 0; i < 4; i++) line(c, -102 + i * 12, -174, -100 + i * 12, -164, 2, 0xFF5B3010);
      line(c, -84, -182, -84, -196, 5, 0xFF713F12);
    }

    void drawBeruang(Canvas c, float t, float sp) {
      int brown = 0xFF8B5A2B, dark = 0xFF6B4220, light = 0xFFD9AE7E, belly = 0xFFEBC896, ink = 0xFF1F2937;
      float mo = bukaMulut(t, sp);
      float bob = (float) Math.sin(t * 2.4f * sp) * 5f;
      oval(c, -62, -34, 52, 38, dark);
      oval(c, 62, -34, 52, 38, dark);
      oval(c, -62, -38, 50, 34, brown);
      oval(c, 62, -38, 50, 34, brown);
      oval(c, -62, -24, 28, 18, light);
      oval(c, 62, -24, 28, 18, light);
      for (int i = -1; i <= 1; i++) {
        dot(c, -62 + i * 22, -56, 8, light);
        dot(c, 62 + i * 22, -56, 8, light);
      }
      oval(c, 5, -164 + bob, 118, 140, dark);
      oval(c, 0, -170 + bob, 118, 140, brown);
      oval(c, -42, -236 + bob, 48, 56, 0x20FFFFFF);
      oval(c, 0, -142 + bob, 76, 98, belly);
      for (int i = 0; i < 3; i++) kurva(c, -26, -176 + i * 30 + bob, 0, -162 + i * 30 + bob, 26, -176 + i * 30 + bob, 5, 0x22A0652A);
      c.save(); c.translate(-108, -250 + bob); c.rotate(12);
      oval(c, 0, 70, 32, 72, dark);
      oval(c, 0, 68, 30, 70, brown);
      dot(c, 0, 134, 28, brown); dot(c, 0, 140, 16, light);
      c.restore();
      c.save(); c.translate(108, -250 + bob); c.rotate(-130 + (float) Math.sin(t * 6f) * 18f);
      oval(c, 0, 70, 32, 72, dark);
      oval(c, 0, 68, 30, 70, brown);
      dot(c, 0, 134, 28, brown); dot(c, 0, 140, 16, light);
      for (int i = -1; i <= 1; i++) dot(c, i * 14, 156, 5, 0xFFF5E6D0);
      c.restore();
      c.save();
      c.translate(0, bob);
      dot(c, -76, -410, 32, dark); dot(c, -76, -408, 30, brown); dot(c, -76, -406, 17, 0xFFC98A63);
      dot(c, 76, -410, 32, dark); dot(c, 76, -408, 30, brown); dot(c, 76, -406, 17, 0xFFC98A63);
      dot(c, 4, -326, 90, dark);
      dot(c, 0, -330, 90, brown);
      oval(c, -30, -386, 36, 18, 0x22FFFFFF);
      oval(c, -62, -314, 17, 11, 0x55F87171);
      oval(c, 62, -314, 17, 11, 0x55F87171);
      oval(c, 0, -306, 46, 34, light);
      oval(c, 0, -322, 19, 13, ink);
      oval(c, -6, -326, 6, 3, 0x88FFFFFF);
      line(c, 0, -312, 0, -300, 5, ink);
      if (mo > 0.05f) {
        float h = 4f + 15f * mo;
        oval(c, 0, -290, 21, h, 0xFF7F1D1D);
        oval(c, 0, -290 + h * 0.55f, 11, h * 0.45f, 0xFFF87171);
      } else {
        kurva(c, -22, -298, -11, -282, 0, -300, 5, ink);
        kurva(c, 0, -300, 11, -282, 22, -298, 5, ink);
      }
      float bl = (t % 3.4f) < 0.12f ? 2f : 11f;
      mataKilau(c, -36, -348, 10, bl, ink);
      mataKilau(c, 36, -348, 10, bl, ink);
      line(c, -52, -374, -24, -370, 5, dark);
      line(c, 52, -374, 24, -370, 5, dark);
      c.restore();
    }

    // -------------------------------------------------- manusia pembawa cerita (berjalan kiri-kanan)
    /** x: posisi tengah badan (sudah dibagi skala), face: -1 menghadap kiri .. 1 menghadap kanan, v: arah gerak. */
    void drawHuman(Canvas c, float x, float t, float enter, boolean speaking, boolean wanita, int accent, float face, float v, String expr) {
      float s = pop(enter);
      if (s <= 0.01f) return;
      int skin = wanita ? 0xFFF3C9A0 : 0xFFE5B07A;
      int hair = wanita ? 0xFF5B3A29 : 0xFF1F2937;
      int shirt = wanita ? 0xFFEC4899 : 0xFF3B82F6;
      int pants = wanita ? 0xFF7C3AED : 0xFF334155;
      int dark = 0xFF1F2937, lip = 0xFF7F1D1D;
      boolean rest = restV > 0.5f;
      boolean duduk = rest && "duduk".equals(aksiV);
      boolean lambai = rest && "lambai".equals(aksiV);
      float amp = Math.min(1f, Math.abs(v) * 2.5f);
      float stride = walkMode ? t * 7f : x * 0.045f;
      float sw = (float) Math.sin(stride) * 26f * amp;
      float bounce = -Math.abs((float) Math.sin(stride)) * 10f * amp + (rest ? (float) Math.sin(t * 2.4f) * 4f : 0f);
      if (Math.abs(face) < 0.08f) face = face < 0 ? -0.08f : 0.08f;

      c.save();
      c.translate(x, 0);
      c.scale(s, s);
      oval(c, 0, 4, 115, 16, 0x44000000);
      c.translate(0, bounce);
      c.scale(face, 1f);

      if (duduk) {   // batang pohon tumbang sebagai tempat duduk
        rr(c, -105, -104, 105, -4, 34, 0xFF6B4220);
        rr(c, -105, -104, 105, -74, 30, 0xFF8B5A2B);
        oval(c, 105, -54, 20, 50, 0xFFD9AE7E);
        oval(c, 105, -54, 11, 30, 0xFFB9783F);
        c.translate(0, 85f);   // badan turun ke atas batang
      }

      // lengan belakang
      c.save(); c.translate(-58, -395); c.rotate(-sw * 0.9f);
      rr(c, -15, 0, 15, 160, 14, shade(shirt, 0.8f)); dot(c, 0, 166, 19, skin);
      c.restore();
      // kaki
      if (duduk) {
        for (int k = 0; k < 2; k++) {
          int pc = (k == 0 && !wanita) ? shade(pants, 0.8f) : pants;
          c.save(); c.translate(12 + k * 20, -205); c.rotate(-90f);
          if (wanita) rr(c, -13, 0, 13, 110, 10, skin); else rr(c, -18, 0, 18, 110, 10, pc);
          c.translate(0, 110); c.rotate(90f);
          if (wanita) { rr(c, -13, 0, 13, 120, 10, skin); rr(c, -16, 106, 42, 126, 10, 0xFFE11D48); }
          else { rr(c, -18, 0, 18, 120, 10, pc); rr(c, -20, 106, 44, 126, 10, 0xFF111827); }
          c.restore();
        }
      } else {
        for (int k = 0; k < 2; k++) {
          float sgn = k == 0 ? 1f : -1f;
          c.save(); c.translate(sgn * 24, -205); c.rotate(sgn * sw);
          if (wanita) { rr(c, -13, 0, 13, 200, 10, skin); rr(c, -16, 186, 42, 210, 10, 0xFFE11D48); }
          else { rr(c, -18, 0, 18, 200, 10, pants); rr(c, -20, 186, 44, 210, 10, 0xFF111827); }
          c.restore();
        }
      }
      if (wanita) {   // rok
        path.reset();
        path.moveTo(-66, -255); path.lineTo(66, -255); path.lineTo(104, -150); path.lineTo(-104, -150); path.close();
        p.setStyle(Paint.Style.FILL); p.setColor(pants); c.drawPath(path, p);
      }
      // badan
      rr(c, -64, -425, 64, wanita ? -240 : -195, 36, shirt);
      if (wanita) {
        rr(c, -64, -262, 64, -240, 8, accent);
      } else {
        tri(c, -24, -425, 24, -425, 0, -386, 0xFFFFFFFF);
        rr(c, -8, -392, 8, -300, 5, accent);
      }
      // lengan depan: melambai, menunjuk/menjelaskan saat bicara, atau mengayun saat berjalan
      c.save(); c.translate(58, -395);
      if (lambai) {
        c.rotate(-155f + (float) Math.sin(t * 7f) * 22f);
        rr(c, -15, 0, 15, 160, 14, shirt);
        dot(c, 0, 168, 21, skin);
      } else if (speaking && !rest) {
        c.rotate(-62 + (float) Math.sin(t * 5f) * 16f);
        rr(c, -15, 0, 15, 112, 14, shirt);
        c.translate(0, 106);
        c.rotate(-48 + (float) Math.sin(t * 5f + 1f) * 14f);
        rr(c, -14, 0, 14, 102, 12, shirt);
        dot(c, 0, 108, 19, skin);
      } else {
        c.rotate(sw * 0.9f + (rest ? (speaking ? -16f + (float) Math.sin(t * 3f) * 7f : (float) Math.sin(t * 1.8f) * 3f) : 0f));
        rr(c, -15, 0, 15, 160, 14, shirt);
        dot(c, 0, 166, 19, skin);
      }
      c.restore();
      // leher + kepala
      rr(c, -15, -448, 15, -415, 6, skin);
      float hb = (float) Math.sin(t * 2.4f) * 3f;
      c.save();
      c.translate(0, hb);
      if (wanita) oval(c, -10, -478, 76, 96, hair);
      dot(c, 0, -492, 64, skin);
      dot(c, -58, -488, 12, skin);
      oval(c, -4, -540, 68, 34, hair);
      rr(c, -66, -548, -42, -470, 12, hair);
      if (wanita) dot(c, -34, -552, 9, accent);
      faceExpr(c, t, expr == null ? "senang" : expr, speaking, skin, hair, dark, lip);
      c.restore();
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

  // ============================================================ musik latar tipis (dibuat lewat kode)

  /**
   * Musik latar sangat tipis: pad lembut (3 nada akor + bas) dan denting seperti kotak musik,
   * 4 akor berulang pada 72 bpm. Ikut mengecil saat narator bicara (lihat render).
   */
  static class Musik {
    static final float[] TAB = new float[4096];
    static {
      for (int i = 0; i < TAB.length; i++) TAB[i] = (float) Math.sin(2 * Math.PI * i / TAB.length);
    }
    static float sin(double cycles) {
      return TAB[(int) ((cycles - Math.floor(cycles)) * 4096) & 4095];
    }

    static void tambah(float[] b, float vol, boolean sendu) {
      final double[][] ceria = {{261.63, 329.63, 392.00}, {196.00, 246.94, 293.66}, {220.00, 261.63, 329.63}, {174.61, 220.00, 261.63}};
      final double[][] tenang = {{220.00, 261.63, 329.63}, {174.61, 220.00, 261.63}, {261.63, 329.63, 392.00}, {196.00, 246.94, 293.66}};
      final double[][] ak = sendu ? tenang : ceria;
      final int[] pola = {0, 1, 2, 1, 2, 1, 2, 1};
      final int clen = (int) (3.3333f * SR);      // satu akor = 4 ketukan
      final int att = (int) (0.9f * SR);          // pangkal dan ujung akor saling menyatu
      final int nlen = clen / 8;                  // satu denting tiap setengah ketuk
      final int total = b.length;
      for (int ci = 0; ; ci++) {
        int cs = ci * clen;
        if (cs >= total) break;
        double[] f = ak[ci % ak.length];
        int a = Math.max(0, cs - att), e = Math.min(total, cs + clen + att);
        for (int n = a; n < e; n++) {
          int l = n - cs;
          float env = l < 0 ? (l + att) / (float) att : (l > clen ? 1f - (l - clen) / (float) att : 1f);
          env = env * env * (3f - 2f * env);
          double tt = n / (double) SR;
          float pad = (sin(f[0] * tt) + sin(f[1] * tt) + sin(f[2] * tt)) * 0.33f + sin(f[0] * 0.5 * tt) * 0.25f;
          float v = pad * env * 0.6f;
          if (l >= 0 && l < clen) {
            int k = l / nlen;
            float u = (l % nlen) / (float) SR;
            double fr = f[pola[k % pola.length]] * 2.0;
            float benv = (float) Math.exp(-u * 5.0) * Math.min(1f, u * 80f);
            v += (sin(fr * tt) + 0.3f * sin(fr * 2.0 * tt)) * benv * 0.5f;
          }
          float g = Math.min(1f, n / (float) SR) * Math.min(1f, (total - n) / (1.5f * SR));
          b[n] += v * vol * g;
        }
      }
    }
  }

  // ============================================================ suara latar tipis (dibuat lewat kode)

  /**
   * 7 suara latar sintetis: kicau, jangkrik, angin, sungai, daun, hantu, katak.
   * Tiap scene memilih 1-3 suara (dari AI atau otomatis mengikuti latar), dicampur sangat tipis
   * di bawah narasi, dan disambung antar scene dengan crossfade supaya tidak terputus.
   */
  static class Amb {
    static List<String> pilih(VideoScriptAi.Scene s) {
      List<String> o = new ArrayList<>(s.sfx);
      String bg = s.bg == null ? "" : s.bg;
      if (o.isEmpty()) {
        switch (bg) {
          case "hutan": o.add("kicau"); o.add("angin"); o.add("daun"); break;
          case "hutan_senja": o.add("kicau"); o.add("jangkrik"); o.add("angin"); break;
          case "hutan_malam": o.add("jangkrik"); o.add("hantu"); o.add("katak"); o.add("angin"); break;
          case "sungai": o.add("sungai"); o.add("kicau"); o.add("katak"); break;
          case "padang": o.add("angin"); o.add("kicau"); o.add("daun"); break;
          case "pulau": o.add("ombak"); o.add("camar"); o.add("angin"); break;
          case "halaman": o.add("kicau"); o.add("angin"); break;
          case "taman": o.add("kicau"); o.add("daun"); break;
          case "ladang": o.add("angin"); break;
          case "pantai": o.add("ombak"); o.add("camar"); break;
          case "jalan": o.add("angin"); break;
          case "desa": o.add("kicau"); o.add("angin"); o.add("daun"); break;
          default: break;
        }
      }
      boolean hutan = VideoScriptAi.FOREST.contains(bg);
      if (hutan && "hantu".equals(s.chr) && !o.contains("hantu")) o.add("hantu");
      return o;
    }

    static float[] mix(List<VideoScriptAi.Scene> sc, float[] start, float[] dur, int total, float vol) {
      float[] out = new float[total];
      final float X = 0.3f;                       // setengah lebar crossfade (detik)
      int n = sc.size();
      for (int i = 0; i < n; i++) {
        List<String> names = pilih(sc.get(i));
        if (names.isEmpty()) continue;
        int a = Math.max(0, (int) ((start[i] - X) * SR));
        int b = Math.min(total, (int) ((start[i] + dur[i] + X) * SR));
        int len = b - a;
        if (len <= 0) continue;
        float[] buf = new float[len];
        Random r = new Random(1000L + i * 7919L + names.hashCode());
        for (String nm : names) {
          switch (nm) {
            case "kicau": kicau(buf, r); break;
            case "jangkrik": jangkrik(buf, r); break;
            case "angin": angin(buf, r); break;
            case "sungai": sungai(buf, r); break;
            case "daun": daun(buf, r); break;
            case "hantu": hantu(buf, r); break;
            case "katak": katak(buf, r); break;
            case "ombak": ombak(buf, r); break;
            case "camar": camar(buf, r); break;
            default: break;
          }
        }
        int up = (i == 0) ? SR / 10 : (int) (2 * X * SR);
        int dn = (i == n - 1) ? (int) (0.4f * SR) : (int) (2 * X * SR);
        for (int k = 0; k < len; k++) {
          float g = vol;
          if (k < up) g *= k / (float) up;
          if (k > len - dn) g *= (len - k) / (float) dn;
          out[a + k] += buf[k] * g;
        }
      }
      return out;
    }

    static void chirp(float[] b, int pos, int d, float fa, float fb, float amp) {
      double ph = 0;
      for (int k = 0; k < d; k++) {
        int idx = pos + k;
        if (idx >= b.length) return;
        if (idx < 0) continue;
        float u = k / (float) d;
        float f = fa + (fb - fa) * u + 60f * (float) Math.sin(u * 40);
        ph += 2 * Math.PI * f / SR;
        float env = (float) Math.sin(Math.PI * u);
        env *= env;
        b[idx] += amp * env * (float) (Math.sin(ph) + 0.25 * Math.sin(2 * ph));
      }
    }

    /** Burung berkicau: rangkaian nada pendek naik-turun dengan jeda acak. */
    static void kicau(float[] b, Random r) {
      int pos = (int) (r.nextFloat() * 0.8f * SR);
      while (pos < b.length) {
        int nsyl = 2 + r.nextInt(4);
        float f0 = 2400 + r.nextFloat() * 2000;
        int p2 = pos;
        for (int k = 0; k < nsyl; k++) {
          int d = (int) ((0.05f + r.nextFloat() * 0.07f) * SR);
          float fa = f0 * (0.9f + r.nextFloat() * 0.4f);
          float fb = fa * (r.nextBoolean() ? 1.35f : 0.7f);
          chirp(b, p2, d, fa, fb, 0.55f);
          p2 += d + (int) ((0.03f + r.nextFloat() * 0.05f) * SR);
        }
        pos = p2 + (int) ((1.0f + r.nextFloat() * 2.2f) * SR);
      }
    }

    /** Jangkrik: dua suara bernada tinggi, berdenyut tiga kali per siklus. */
    static void jangkrik(float[] b, Random r) {
      float[] fr = {4300f + r.nextInt(300), 5000f + r.nextInt(300)};
      float[] cyc = {0.52f, 0.71f};
      double[] ph = new double[2];
      for (int i = 0; i < b.length; i++) {
        float t = i / (float) SR;
        for (int c = 0; c < 2; c++) {
          float u = (t + c * 0.17f) % cyc[c];
          float e = 0;
          for (int k = 0; k < 4; k++) {
            float w = u - k * 0.055f;
            if (w >= 0 && w < 0.032f) e = (float) Math.sin(Math.PI * w / 0.032f);
          }
          if (e > 0) {
            ph[c] += 2 * Math.PI * fr[c] / SR;
            b[i] += 0.22f * e * (float) Math.sin(ph[c]);
          }
        }
      }
    }

    /** Angin: derau yang disaring rendah, naik-turun pelan. */
    static void angin(float[] b, Random r) {
      float l1 = 0, l2 = 0;
      float p1 = r.nextFloat() * 6.28f, p2 = r.nextFloat() * 6.28f;
      for (int i = 0; i < b.length; i++) {
        float n = r.nextFloat() * 2 - 1;
        l1 += 0.045f * (n - l1);
        l2 += 0.06f * (l1 - l2);
        float t = i / (float) SR;
        float g = 0.35f + 0.65f * (0.5f + 0.5f * (float) Math.sin(2 * Math.PI * 0.13 * t + p1))
            * (0.6f + 0.4f * (float) Math.sin(2 * Math.PI * 0.047 * t + p2));
        b[i] += l2 * g * 7f;
      }
    }

    /** Aliran sungai: derau pita menengah + gelembung kecil. */
    static void sungai(float[] b, Random r) {
      float a = 0, c2 = 0, m = 0.6f, mt = 0.6f;
      for (int i = 0; i < b.length; i++) {
        float n = r.nextFloat() * 2 - 1;
        a += 0.22f * (n - a);
        c2 += 0.015f * (a - c2);
        if (i % 2205 == 0) mt = 0.5f + r.nextFloat() * 0.5f;
        m += 0.002f * (mt - m);
        b[i] += (a - c2) * m * 0.7f;
      }
      int pos = r.nextInt(SR / 4);
      while (pos < b.length) {
        chirp(b, pos, (int) ((0.025f + r.nextFloat() * 0.03f) * SR), 500 + r.nextInt(500), 1200 + r.nextInt(900), 0.18f);
        pos += (int) ((0.12f + r.nextFloat() * 0.5f) * SR);
      }
    }

    /** Gemerisik daun: letupan derau tinggi yang singkat. */
    static void daun(float[] b, Random r) {
      int pos = (int) (r.nextFloat() * SR);
      while (pos < b.length) {
        int d = (int) ((0.12f + r.nextFloat() * 0.35f) * SR);
        float amp = 0.25f + r.nextFloat() * 0.4f;
        float lp = 0;
        for (int k = 0; k < d && pos + k < b.length; k++) {
          float u = k / (float) d;
          float env = (float) Math.sin(Math.PI * u);
          env *= env;
          float n = r.nextFloat() * 2 - 1;
          lp += 0.3f * (n - lp);
          float hp = n - lp;
          float cr = r.nextFloat() < 0.08f ? hp * 2.2f : hp * 0.6f;
          b[pos + k] += cr * env * amp;
        }
        pos += d + (int) ((0.2f + r.nextFloat() * 1.4f) * SR);
      }
    }

    static void nada(float[] b, int pos, int d, float f, float amp) {
      double ph = 0;
      for (int k = 0; k < d; k++) {
        int idx = pos + k;
        if (idx >= b.length) return;
        float u = k / (float) d;
        float env = Math.min(1f, u * 12f) * Math.min(1f, (1 - u) * 5f);
        ph += 2 * Math.PI * f * (1f - 0.04f * u) / SR;
        b[idx] += amp * env * (float) (Math.sin(ph) + 0.2 * Math.sin(2 * ph));
      }
    }

    /** Burung hantu: "hu - hu - huuu" bernada rendah, jarang-jarang. */
    static void hantu(float[] b, Random r) {
      int pos = (int) ((1.0f + r.nextFloat() * 2f) * SR);
      float f = 380f + r.nextInt(60);
      float[] dd = {0.22f, 0.22f, 0.55f};
      float[] gap = {0.14f, 0.2f, 0f};
      while (pos < b.length) {
        int p = pos;
        for (int k = 0; k < 3; k++) {
          nada(b, p, (int) (dd[k] * SR), f * (k == 2 ? 0.93f : 1f), 0.5f);
          p += (int) ((dd[k] + gap[k]) * SR);
        }
        pos = p + (int) ((3.5f + r.nextFloat() * 4f) * SR);
      }
    }

    /** Ombak: derau laut yang naik-turun pelan seperti gelombang datang. */
    static void ombak(float[] b, Random r) {
      float l1 = 0, l2 = 0, ph = r.nextFloat() * 6.28f;
      for (int i = 0; i < b.length; i++) {
        float n = r.nextFloat() * 2 - 1;
        l1 += 0.12f * (n - l1);
        l2 += 0.05f * (l1 - l2);
        float t = i / (float) SR;
        float sw = 0.5f + 0.5f * (float) Math.sin(2 * Math.PI * 0.11 * t + ph);
        float g = 0.15f + 0.85f * sw * sw;
        b[i] += (l2 * 6f + (l1 - l2) * 1.2f) * g;
      }
    }

    /** Camar: dua teriakan melengking yang menurun, jarang-jarang. */
    static void camar(float[] b, Random r) {
      int pos = (int) ((1.5f + r.nextFloat() * 3f) * SR);
      while (pos < b.length) {
        float f = 1400f + r.nextInt(300);
        int d1 = (int) (0.34f * SR), d2 = (int) (0.26f * SR);
        chirp(b, pos, d1, f, f * 0.68f, 0.38f);
        chirp(b, pos + d1 + (int) (0.08f * SR), d2, f * 0.92f, f * 0.6f, 0.34f);
        pos += d1 + d2 + (int) ((4f + r.nextFloat() * 5f) * SR);
      }
    }

    /** Katak: "krok krok" nada rendah yang bergetar cepat. */
    static void katak(float[] b, Random r) {
      int pos = (int) ((0.5f + r.nextFloat() * 2f) * SR);
      while (pos < b.length) {
        int reps = 2 + r.nextInt(3);
        float f = 180f + r.nextInt(90);
        int p = pos;
        for (int k = 0; k < reps; k++) {
          int d = (int) (0.16f * SR);
          double ph = 0;
          for (int j = 0; j < d; j++) {
            int idx = p + j;
            if (idx >= b.length) break;
            float u = j / (float) d;
            ph += 2 * Math.PI * (f * (1f + 0.25f * u)) / SR;
            float am = 0.5f + 0.5f * (float) Math.sin(2 * Math.PI * 38 * j / SR);
            float env = (float) Math.sin(Math.PI * u);
            b[idx] += 0.4f * env * am * (float) Math.sin(ph);
          }
          p += d + (int) (0.07f * SR);
        }
        pos = p + (int) ((2f + r.nextFloat() * 4f) * SR);
      }
    }
  }
}
