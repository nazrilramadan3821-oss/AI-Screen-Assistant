package com.nazril.asisten;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.RadialGradient;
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
import android.speech.tts.Voice;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.util.Base64;
import android.view.Surface;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Generator video AI gaya "gambar AI per adegan" (pengganti Video2D bergaya kartun).
 *
 * Alur:
 *   1. Gemini (worker niko-gemini) menulis naskah: narasi + prompt gambar per adegan, tokoh konsisten.
 *   2. Worker niko-gambar membuat satu gambar per adegan dari prompt itu (sinematik / realistis).
 *   3. TTS membacakan narasi; durasi adegan mengikuti panjang suara.
 *   4. Tiap gambar digerakkan (zoom/geser sinematik), crossfade antar adegan, subtitel, musik latar tipis.
 *   5. Semua dienkode H.264 + AAC menjadi MP4 (tanpa izin rekam layar).
 *
 * Semua pemanggilan bersifat blocking: jalankan dari thread latar.
 */
public class VideoAi {

  // ================================================================ pengaturan

  public static class Settings {
    public int shortSide = 720;          // 480, 720, 1080, 1440, 2160
    public String aspect = "9:16";       // 1:1, 16:9, 9:16, 4:5
    public String quality = "Medium";    // Low, Medium, High, Ultra
    public int fps = 30;                 // 24, 30, 60
    public int durSec = 0;               // 0 = otomatis (6-8 adegan); selain itu target total detik
    public String gaya = "sinematik";    // sinematik | dokumenter | lukisan | render3d
    public String voice = "auto";        // auto | pria | wanita | ceria | berat | normal
    public boolean narasi = true;
    public boolean suaraAi = true;       // suara ekspresif dari Gemini TTS; gagal -> otomatis pakai TTS bawaan HP
    public boolean subtitle = true;
    public boolean musik = true;
    public boolean rapikanAi = true;     // false: tiap baris pengguna dipakai persis sebagai narasi
    public float musikVol = 0.05f;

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

  /** Hasil naskah per adegan. */
  public static class Adegan {
    public String narasi = "";
    public String prompt = "";
    public String emosi = "";       // arahan gaya suara (bahasa Inggris) untuk Gemini TTS
    public File gambar;     // berkas jpg di cache (null jika belum/gagal dibuat)
    short[] pcm;            // narasi 44,1 kHz mono (null jika tanpa suara)
    float nat, dur, start;
  }

  private static final String URL_GEMINI = "https://niko-gemini.nazril-niko.workers.dev/?api=generativelanguage&model=gemini-flash-lite-latest";
  private static final String URL_GAMBAR = "https://niko-gambar.nazril-niko.workers.dev";
  private static final int SR = 44100;
  private static final String AVC = "video/avc";

  /** Set true dari UI untuk membatalkan; dicek di sela tiap langkah. */
  public static volatile boolean batal = false;

  private static void cek() throws Exception { if (batal) throw new Exception("Dibatalkan."); }

  // ================================================================ dukungan perangkat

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

  // ================================================================ tahapan (naskah -> gambar -> render)

  private static File dirKerja(Context ctx) {
    File dir = new File(ctx.getCacheDir(), "videoai");
    if (!dir.exists()) dir.mkdirs();
    return dir;
  }

  /** Tahap 1: AI menulis naskah (memakai 1 kredit chat). Berkas gambar lama dihapus. */
  public static List<Adegan> naskah(Context ctx, String input, Settings st) throws Exception {
    batal = false;
    File[] lama = dirKerja(ctx).listFiles();
    if (lama != null) for (File f : lama) f.delete();
    List<Adegan> sc = tulisNaskah(input, st);
    if (sc.isEmpty()) throw new Exception("Naskah kosong.");
    return sc;
  }

  /** Tahap 2: membuat gambar untuk adegan yang belum punya gambar (1 kredit gambar per adegan). */
  public static void gambarSemua(Context ctx, List<Adegan> sc, Settings st, Callback cb) throws Exception {
    batal = false;
    buatGambar(sc, st, dirKerja(ctx), cb);
  }

  /** Mengulang gambar satu adegan (1 kredit gambar). Gambar lama diganti hanya jika yang baru berhasil. */
  public static void gambarSatu(Context ctx, Adegan a, Settings st) throws Exception {
    batal = false;
    File baru = buatSatuGambar(token(), a, st, dirKerja(ctx), "ulang");
    a.gambar = baru;
  }

  /** Tahap 3: suara + musik + video dari adegan yang sudah disunting. Blocking. Mengembalikan durasi (detik). */
  public static float renderAkhir(Context ctx, List<Adegan> sc, Settings st, File out, Callback cb) throws Exception {
    batal = false;
    if (sc.isEmpty()) throw new Exception("Naskah kosong.");
    isiGambarKosong(sc);
    boolean adaGambar = false;
    for (Adegan a : sc) if (a.gambar != null) adaGambar = true;
    if (!adaGambar) throw new Exception("Belum ada gambar. Buat gambar dulu.");
    File dir = dirKerja(ctx);

    // ---- suara narasi (0-12%)
    for (Adegan a : sc) a.pcm = null;
    if (st.narasi) synthAll(ctx, sc, st, dir, cb);
    cek();
    float total = 0;
    for (Adegan a : sc) {
      if (a.pcm != null && a.pcm.length > 0) a.nat = Math.max(3.5f, a.pcm.length / (float) SR + 1.0f);
      else a.nat = Math.min(9f, Math.max(3.5f, 1.8f + a.narasi.length() * 0.06f));
      a.dur = a.nat;
      a.start = total;
      total += a.dur;
    }

    // ---- audio AAC
    List<Chunk> audio = null;
    MediaFormat audioFormat = null;
    boolean adaSuara = false;
    for (Adegan a : sc) if (a.pcm != null) adaSuara = true;
    if (adaSuara || st.musik) {
      cb.onProgress(62, "Memproses audio...");
      int n = (int) (total * SR) + SR / 5;
      short[] mix = new short[n];
      float[] pad = st.musik ? musikPad(n, st.musikVol) : null;
      for (int j = 0; j < n; j++) mix[j] = clip16(pad == null ? 0 : (int) (pad[j] * 32767f));
      for (Adegan a : sc) {
        if (a.pcm == null) continue;
        int off = (int) (a.start * SR) + SR / 8;
        for (int j = 0; j < a.pcm.length && off + j < n; j++) mix[off + j] = clip16(mix[off + j] + a.pcm[j]);
        a.pcm = null;
      }
      AudioResult ar = encodeAudio(mix);
      audio = ar.chunks;
      audioFormat = ar.format;
    }
    cek();

    // ---- video (68-98%)
    encodeVideo(sc, total, st, audio, audioFormat, out, cb);
    cb.onProgress(100, "Selesai");
    return total;
  }

  /** Semuanya sekaligus (tanpa tahap sunting). */
  public static float render(Context ctx, String input, Settings st, File out, Callback cb) throws Exception {
    cb.onProgress(1, "AI menulis naskah dan prompt gambar...");
    List<Adegan> sc = naskah(ctx, input, st);
    gambarSemua(ctx, sc, st, cb);
    return renderAkhir(ctx, sc, st, out, cb);
  }

  /** Adegan tanpa gambar memakai gambar adegan terdekat supaya video tetap utuh. */
  private static void isiGambarKosong(List<Adegan> sc) {
    for (int i = 0; i < sc.size(); i++) {
      if (sc.get(i).gambar != null && sc.get(i).gambar.exists()) continue;
      sc.get(i).gambar = null;
      for (int d = 1; d < sc.size() && sc.get(i).gambar == null; d++) {
        if (i - d >= 0 && sc.get(i - d).gambar != null) sc.get(i).gambar = sc.get(i - d).gambar;
        else if (i + d < sc.size() && sc.get(i + d).gambar != null) sc.get(i).gambar = sc.get(i + d).gambar;
      }
    }
  }

  // ================================================================ kredit

  /** Sisa kredit dari server: {chat, gambar}. null jika tidak terbaca (jangan blokir pengguna). */
  public static int[] kredit() {
    try {
      HttpURLConnection c = (HttpURLConnection) new URL("https://niko-gemini.nazril-niko.workers.dev/api/kredit").openConnection();
      try {
        c.setRequestMethod("GET");
        c.setConnectTimeout(10000);
        c.setReadTimeout(10000);
        c.setRequestProperty("Authorization", "Bearer " + token());
        String s = baca(c.getResponseCode() >= 400 ? c.getErrorStream() : c.getInputStream());
        JSONObject o = new JSONObject(s);
        if (!o.has("gambar") && !o.has("chat")) {
          JSONObject d = o.optJSONObject("data");
          if (d == null) d = o.optJSONObject("kredit");
          if (d != null) o = d;
        }
        JSONObject ch = o.optJSONObject("chat"), gm = o.optJSONObject("gambar");
        if (ch == null || gm == null) return null;
        return new int[]{ch.optInt("sisa", -1), gm.optInt("sisa", -1)};
      } finally {
        c.disconnect();
      }
    } catch (Throwable t) {
      return null;
    }
  }

  // ================================================================ 1. naskah

  private static String token() throws Exception {
    String t = NikoLogin.token();
    if (t == null || t.isEmpty()) throw new Exception("Belum masuk dengan Google / tidak ada internet.");
    return t;
  }

  private static List<Adegan> tulisNaskah(String input, Settings st) throws Exception {
    int target = st.durSec > 0 ? Math.max(4, Math.min(20, Math.round(st.durSec / 6f))) : 0;
    StringBuilder sys = new StringBuilder();
    sys.append("Kamu sutradara video pendek bergaya generator video AI: tiap adegan = satu gambar sinematik + satu narasi suara. ");
    sys.append("Balas HANYA JSON valid tanpa markdown dengan bentuk: ");
    sys.append("{\"tokoh\":\"deskripsi singkat tokoh utama dalam bahasa Inggris (usia, rambut, pakaian, ciri), kosong jika tidak ada tokoh\",");
    sys.append("\"scenes\":[{\"narasi\":\"...\",\"emosi\":\"...\",\"prompt\":\"...\"}]}. ");
    sys.append("ATURAN narasi: bahasa Indonesia yang natural untuk dibacakan, 1-2 kalimat, maksimal 150 karakter, tanpa emoji, tanpa tanda kurung. ");
    sys.append("ATURAN emosi: 3-8 kata bahasa Inggris tentang cara narator mengucapkan adegan itu, berbeda tiap adegan sesuai isi (contoh: warm and curious, excited and fast, soft and nostalgic, serious and slow, joyful, awed whisper). ");
    sys.append("ATURAN prompt: bahasa Inggris, satu foto konkret yang MENGGAMBARKAN PERSIS isi narasi adegan itu: subjek, aksi, lokasi, waktu, cahaya, sudut kamera. ");
    sys.append("Setiap prompt harus berdiri sendiri: ulangi deskripsi tokoh utama (dari field tokoh) dan lokasi yang sama agar konsisten antar adegan. ");
    sys.append("Dilarang ada teks, huruf, logo, atau layar ponsel/aplikasi di gambar kecuali topik memang tentang itu. ");
    sys.append("Isi gambar tidak boleh keluar dari topik dan cerita; jangan menambah benda yang tidak disebut cerita.");
    String user;
    if (st.rapikanAi) {
      user = "Topik atau alur dari pengguna:\n" + input + "\n\n"
          + (target > 0 ? "Buat TEPAT " + target + " adegan." : "Jika jumlah adegan tidak disebut, buat 6 sampai 8 adegan.")
          + " Susun: pembuka yang menarik, isi yang berurutan, penutup. Baris berawalan 'Contoh' adalah adegan contoh.";
    } else {
      user = "Pengguna menulis alur sendiri, satu baris = satu adegan. Pakai tiap baris sebagai narasi PERSIS (boleh perbaiki ejaan saja). "
          + "Jangan menambah atau mengurangi adegan. Buat prompt gambar untuk tiap baris.\n\n" + input;
    }
    JSONObject body = new JSONObject();
    body.put("systemInstruction", new JSONObject().put("parts", new JSONArray().put(new JSONObject().put("text", sys.toString()))));
    body.put("contents", new JSONArray().put(new JSONObject().put("role", "user")
        .put("parts", new JSONArray().put(new JSONObject().put("text", user)))));
    body.put("generationConfig", new JSONObject().put("responseMimeType", "application/json").put("temperature", 0.8));

    String resp = post(URL_GEMINI, body.toString(), 90000);
    JSONObject r = new JSONObject(resp);
    if (r.has("error")) throw new Exception(pesanError(r));
    JSONArray parts = r.getJSONArray("candidates").getJSONObject(0).getJSONObject("content").getJSONArray("parts");
    StringBuilder sb = new StringBuilder();
    for (int i = 0; i < parts.length(); i++) sb.append(parts.getJSONObject(i).optString("text", ""));
    String js = sb.toString().trim();
    if (js.startsWith("```")) { js = js.replaceAll("^```[a-zA-Z]*", "").replaceAll("```\\s*$", "").trim(); }
    JSONObject j = new JSONObject(js);
    String tokoh = j.optString("tokoh", "").trim();
    JSONArray arr = j.getJSONArray("scenes");
    List<Adegan> out = new ArrayList<>();
    for (int i = 0; i < arr.length() && i < 30; i++) {
      JSONObject o = arr.getJSONObject(i);
      Adegan a = new Adegan();
      a.narasi = o.optString("narasi", "").trim();
      a.emosi = o.optString("emosi", "").trim();
      String p = o.optString("prompt", "").trim();
      if (a.narasi.isEmpty() || p.isEmpty()) continue;
      if (!tokoh.isEmpty() && !p.toLowerCase(Locale.ROOT).contains(tokoh.toLowerCase(Locale.ROOT).substring(0, Math.min(12, tokoh.length())))) p = tokoh + ". " + p;
      a.prompt = p;
      out.add(a);
    }
    return out;
  }

  /** Prompt yang dikirim ke pembuat gambar: prompt adegan (boleh disunting pengguna) + gaya + rasio. */
  private static String promptAkhir(Settings st, Adegan a) {
    String rasio = st.aspect.equals("16:9") ? "wide 16:9 composition" : st.aspect.equals("1:1") ? "square composition"
        : st.aspect.equals("4:5") ? "portrait 4:5 composition" : "vertical 9:16 composition";
    return a.prompt + ". " + gayaPrompt(st.gaya) + ", " + rasio + ", no text, no watermark, no captions";
  }

  private static String gayaPrompt(String g) {
    if ("dokumenter".equals(g)) return "documentary photography, candid, natural colors, realistic, sharp focus, 35mm";
    if ("lukisan".equals(g)) return "detailed digital painting, realistic proportions, painterly brush strokes, soft cinematic lighting, rich color";
    if ("render3d".equals(g)) return "photorealistic 3D render, physically based materials, soft studio lighting, high detail";
    return "cinematic photorealistic photograph, natural lighting, shallow depth of field, 35mm film look, color graded, ultra detailed";
  }

  // ================================================================ 2. gambar

  /** Satu gambar dengan 3 kali percobaan. Melempar Exception jika tetap gagal. */
  private static File buatSatuGambar(String tok, Adegan a, Settings st, File dir, String tag) throws Exception {
    String err = "tidak diketahui";
    for (int percobaan = 0; percobaan < 3 && !batal; percobaan++) {
      try {
        JSONObject body = new JSONObject().put("prompt", promptAkhir(st, a));
        JSONObject r = new JSONObject(postAuth(URL_GAMBAR, body.toString(), 120000, tok));
        if (r.has("error")) throw new Exception(pesanError(r));
        byte[] jpg = Base64.decode(r.getString("image"), Base64.DEFAULT);
        if (jpg.length < 2000) throw new Exception("Gambar kosong");
        File f = new File(dir, "adegan_" + tag + "_" + System.nanoTime() + ".jpg");
        try (OutputStream os = new java.io.FileOutputStream(f)) { os.write(jpg); }
        return f;
      } catch (Throwable t) {
        err = t.getMessage() == null ? t.getClass().getSimpleName() : t.getMessage();
        if (err.startsWith("Kuota habis")) break;   // kuota: tidak ada gunanya mengulang
        try { Thread.sleep(1500L * (percobaan + 1)); } catch (InterruptedException ignored) {}
      }
    }
    if (batal) throw new Exception("Dibatalkan.");
    throw new Exception(err);
  }

  private static void buatGambar(final List<Adegan> sc, final Settings st, final File dir, final Callback cb) throws Exception {
    final String tok = token();
    final List<Integer> tugas = new ArrayList<>();
    for (int i = 0; i < sc.size(); i++) if (sc.get(i).gambar == null || !sc.get(i).gambar.exists()) tugas.add(i);
    if (tugas.isEmpty()) return;
    final AtomicInteger selesai = new AtomicInteger(0);
    final AtomicInteger gagal = new AtomicInteger(0);
    final String[] galatPertama = {null};
    ExecutorService ex = Executors.newFixedThreadPool(2);
    try {
      List<Future<?>> fs = new ArrayList<>();
      for (final int idx : tugas) {
        fs.add(ex.submit(new Callable<Object>() {
          @Override public Object call() {
            Adegan a = sc.get(idx);
            try {
              a.gambar = buatSatuGambar(tok, a, st, dir, String.valueOf(idx));
            } catch (Throwable t) {
              a.gambar = null;
              gagal.incrementAndGet();
              synchronized (galatPertama) { if (galatPertama[0] == null) galatPertama[0] = t.getMessage(); }
            }
            int n = selesai.incrementAndGet();
            cb.onProgress(100 * n / tugas.size(), "Membuat gambar " + n + "/" + tugas.size() + "...");
            return null;
          }
        }));
      }
      for (Future<?> f : fs) f.get();
    } finally {
      ex.shutdownNow();
    }
    cek();
    if (gagal.get() == tugas.size()) {
      throw new Exception("Semua gambar gagal dibuat: " + (galatPertama[0] == null ? "tidak diketahui" : galatPertama[0]));
    }
    if (gagal.get() > 0) {
      throw new Exception(gagal.get() + " gambar gagal (" + galatPertama[0] + "). Tekan BUAT GAMBAR lagi untuk melengkapi atau ULANGI GAMBAR pada adegan itu.");
    }
  }

  // ================================================================ HTTP

  private static String post(String url, String json, int timeoutMs) throws Exception {
    return postAuth(url, json, timeoutMs, token());
  }

  private static String postAuth(String url, String json, int timeoutMs, String tok) throws Exception {
    HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
    try {
      c.setRequestMethod("POST");
      c.setDoOutput(true);
      c.setConnectTimeout(20000);
      c.setReadTimeout(timeoutMs);
      c.setRequestProperty("Content-Type", "application/json");
      c.setRequestProperty("Authorization", "Bearer " + tok);
      byte[] b = json.getBytes("UTF-8");
      try (OutputStream os = c.getOutputStream()) { os.write(b); }
      int code = c.getResponseCode();
      InputStream is = code >= 400 ? c.getErrorStream() : c.getInputStream();
      String s = baca(is);
      if (code >= 400) {
        String m = s;
        try { m = pesanError(new JSONObject(s)); } catch (Throwable ignored) {}
        if (code == 429) throw new Exception("Kuota habis atau terlalu sering. Tunggu sebentar. (" + m + ")");
        throw new Exception("HTTP " + code + ": " + (m.length() > 200 ? m.substring(0, 200) : m));
      }
      return s;
    } finally {
      c.disconnect();
    }
  }

  private static String baca(InputStream is) throws Exception {
    if (is == null) return "";
    ByteArrayOutputStream bo = new ByteArrayOutputStream();
    byte[] buf = new byte[16384];
    int r;
    while ((r = is.read(buf)) > 0) bo.write(buf, 0, r);
    return bo.toString("UTF-8");
  }

  private static String pesanError(JSONObject r) {
    Object e = r.opt("error");
    if (e instanceof JSONObject) return ((JSONObject) e).optString("message", e.toString());
    return String.valueOf(e);
  }

  // ================================================================ 3. suara narasi

  // ---------------------------------------------------------------- suara Gemini (ekspresif)

  private static final String URL_GEMINI_BASE = "https://niko-gemini.nazril-niko.workers.dev/?api=generativelanguage&model=";
  private static final String[] TTS_MODEL = {"gemini-3.8-flash-tts", "gemini-3.1-flash-tts-preview", "gemini-2.5-flash-preview-tts"};
  private static volatile String ttsModelOk = null;

  private static String namaSuara(String v) {
    if ("pria".equals(v)) return "Charon";
    if ("wanita".equals(v)) return "Aoede";
    if ("ceria".equals(v)) return "Puck";
    if ("berat".equals(v)) return "Algenib";
    return "Sulafat";            // otomatis: hangat, cocok untuk narator
  }

  private static short[] geminiTts(String tok, String teks, String emosi, String voice) throws Exception {
    String gaya = "an expressive, warm video narrator" + (emosi == null || emosi.isEmpty() ? "" : ", " + emosi)
        + ", with natural intonation, clear emotional variation, and short pauses at commas and full stops";
    String prompt = "Say as " + gaya + ": " + teks;
    JSONObject body = new JSONObject();
    body.put("contents", new JSONArray().put(new JSONObject().put("role", "user")
        .put("parts", new JSONArray().put(new JSONObject().put("text", prompt)))));
    body.put("generationConfig", new JSONObject()
        .put("responseModalities", new JSONArray().put("AUDIO"))
        .put("speechConfig", new JSONObject().put("voiceConfig", new JSONObject()
            .put("prebuiltVoiceConfig", new JSONObject().put("voiceName", namaSuara(voice))))));
    String[] daftar = ttsModelOk != null ? new String[]{ttsModelOk} : TTS_MODEL;
    Exception terakhir = null;
    for (String model : daftar) {
      try {
        JSONObject r = new JSONObject(postAuth(URL_GEMINI_BASE + model, body.toString(), 90000, tok));
        if (r.has("error")) throw new Exception(pesanError(r));
        JSONArray parts = r.getJSONArray("candidates").getJSONObject(0).getJSONObject("content").getJSONArray("parts");
        for (int i = 0; i < parts.length(); i++) {
          JSONObject p = parts.getJSONObject(i);
          JSONObject id = p.has("inlineData") ? p.getJSONObject("inlineData") : p.optJSONObject("inline_data");
          if (id == null) continue;
          byte[] raw = Base64.decode(id.getString("data"), Base64.DEFAULT);
          String mime = id.optString("mimeType", id.optString("mime_type", ""));
          short[] pcm;
          if (raw.length > 12 && raw[0] == 'R' && raw[1] == 'I' && raw[2] == 'F' && raw[3] == 'F') {
            pcm = wavBytesTo44k(raw);
          } else {
            int sr = 24000;
            java.util.regex.Matcher mt = java.util.regex.Pattern.compile("rate=(\\d+)").matcher(mime);
            if (mt.find()) sr = Integer.parseInt(mt.group(1));
            short[] mono = new short[raw.length / 2];
            for (int k = 0; k < mono.length; k++) mono[k] = (short) le16(raw, k * 2);
            pcm = resample(mono, sr);
          }
          if (pcm == null || pcm.length < SR / 4) throw new Exception("audio kosong");
          ttsModelOk = model;
          return rapikanPcm(pcm);
        }
        throw new Exception("respons tanpa audio");
      } catch (Exception e) {
        terakhir = e;
      }
    }
    throw terakhir == null ? new Exception("TTS Gemini gagal") : terakhir;
  }

  /** Buang hening panjang di awal/akhir dan naikkan volume ke level wajar. */
  private static short[] rapikanPcm(short[] p) {
    int a = 0, b = p.length - 1;
    while (a < b && Math.abs(p[a]) < 400) a++;
    while (b > a && Math.abs(p[b]) < 400) b--;
    a = Math.max(0, a - SR / 12);
    b = Math.min(p.length - 1, b + SR / 6);
    short[] o = new short[b - a + 1];
    System.arraycopy(p, a, o, 0, o.length);
    int peak = 1;
    for (short v : o) peak = Math.max(peak, Math.abs((int) v));
    float g = Math.min(3f, 26000f / peak);
    if (g > 1.05f) for (int i = 0; i < o.length; i++) o[i] = clip16((int) (o[i] * g));
    return o;
  }

  private static short[] resample(short[] mono, int sr) {
    if (sr == SR) return mono;
    int outN = (int) ((long) mono.length * SR / sr);
    short[] o = new short[outN];
    for (int i = 0; i < outN; i++) {
      double p = (double) i * sr / SR;
      int i0 = (int) p;
      double fr = p - i0;
      int s0 = mono[Math.min(i0, mono.length - 1)];
      int s1 = mono[Math.min(i0 + 1, mono.length - 1)];
      o[i] = (short) (s0 + (s1 - s0) * fr);
    }
    return o;
  }

  /** Utama: Gemini dulu (ekspresif), adegan yang gagal memakai TTS bawaan HP. */
  private static void synthAll(Context ctx, final List<Adegan> sc, final Settings st, File dir, final Callback cb) throws Exception {
    int gagalAi = 0;
    String galat = null;
    if (st.suaraAi) {
      final String tok = token();
      final AtomicInteger n = new AtomicInteger(0);
      final AtomicInteger gagal = new AtomicInteger(0);
      final String[] g1 = {null};
      ExecutorService ex = Executors.newFixedThreadPool(2);
      try {
        List<Future<?>> fs = new ArrayList<>();
        for (int i = 0; i < sc.size(); i++) {
          final Adegan a = sc.get(i);
          fs.add(ex.submit(new Callable<Object>() {
            @Override public Object call() {
              String err = null;
              for (int k = 0; k < 2 && !batal && a.pcm == null; k++) {
                try { a.pcm = geminiTts(tok, a.narasi, a.emosi, st.voice); err = null; }
                catch (Throwable t) { err = t.getMessage() == null ? t.getClass().getSimpleName() : t.getMessage(); try { Thread.sleep(1200); } catch (InterruptedException ignored) {} }
              }
              if (a.pcm == null) { gagal.incrementAndGet(); synchronized (g1) { if (g1[0] == null) g1[0] = err; } }
              int d = n.incrementAndGet();
              cb.onProgress(50 + (int) (12f * d / sc.size()), "Membuat suara ekspresif " + d + "/" + sc.size() + "...");
              return null;
            }
          }));
        }
        for (Future<?> f : fs) f.get();
      } finally {
        ex.shutdownNow();
      }
      gagalAi = gagal.get();
      galat = g1[0];
    }
    boolean perluBawaan = false;
    for (Adegan a : sc) if (a.pcm == null) perluBawaan = true;
    if (perluBawaan) {
      cb.onProgress(60, st.suaraAi ? "Suara AI gagal (" + galat + "), memakai suara bawaan HP..." : "Membuat suara narasi...");
      synthBawaan(ctx, sc, st, dir, cb);
    }
  }

  private static void synthBawaan(Context ctx, List<Adegan> sc, Settings st, File dir, Callback cb) throws Exception {
    final CountDownLatch ready = new CountDownLatch(1);
    final boolean[] ok = {false};
    final TextToSpeech[] holder = new TextToSpeech[1];
    holder[0] = new TextToSpeech(ctx.getApplicationContext(), s -> { ok[0] = s == TextToSpeech.SUCCESS; ready.countDown(); });
    try {
      if (!ready.await(10, TimeUnit.SECONDS) || !ok[0]) return;   // tanpa suara
      TextToSpeech tts = holder[0];
      tts.setLanguage(new Locale("id", "ID"));
      terapkanSuara(tts, st.voice);
      final CountDownLatch[] done = new CountDownLatch[1];
      tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
        @Override public void onStart(String id) {}
        @Override public void onDone(String id) { if (done[0] != null) done[0].countDown(); }
        @Override public void onError(String id) { if (done[0] != null) done[0].countDown(); }
      });
      for (int i = 0; i < sc.size(); i++) {
        cek();
        if (sc.get(i).pcm != null) continue;   // sudah dibuat Gemini
        File f = new File(dir, "tts_" + i + ".wav");
        if (f.exists()) f.delete();
        done[0] = new CountDownLatch(1);
        int r = tts.synthesizeToFile(sc.get(i).narasi, new Bundle(), f, "s" + i);
        if (r == TextToSpeech.SUCCESS) {
          done[0].await(30, TimeUnit.SECONDS);
          try { sc.get(i).pcm = wavTo44k(f); } catch (Exception e) { sc.get(i).pcm = null; }
        }
        f.delete();
        cb.onProgress(50 + (int) (12f * (i + 1) / sc.size()), "Membuat suara narasi " + (i + 1) + "/" + sc.size());
      }
    } finally {
      try { holder[0].shutdown(); } catch (Throwable ignored) {}
    }
  }

  private static void terapkanSuara(TextToSpeech tts, String v) {
    if (v == null || v.equals("auto")) v = "normal";
    float pitch = 1f, rate = 1f;
    switch (v) {
      case "pria":   pitch = 0.92f; rate = 0.97f; break;
      case "wanita": pitch = 1.05f; rate = 1.00f; break;
      case "ceria":  pitch = 1.20f; rate = 1.06f; break;
      case "berat":  pitch = 0.86f; rate = 0.94f; break;
      default: break;
    }
    tts.setPitch(pitch);
    tts.setSpeechRate(rate);
    try {
      List<Voice> idv = new ArrayList<>();
      if (tts.getVoices() != null) {
        for (Voice vo : tts.getVoices()) {
          String lg = vo.getLocale().getLanguage();
          if ("id".equals(lg) || "in".equals(lg)) idv.add(vo);
        }
      }
      if (idv.isEmpty()) return;
      List<Voice> terpasang = new ArrayList<>();
      for (Voice vo : idv) if (vo.getFeatures() == null || !vo.getFeatures().contains("notInstalled")) terpasang.add(vo);
      if (!terpasang.isEmpty()) idv = terpasang;
      Collections.sort(idv, new Comparator<Voice>() {
        @Override public int compare(Voice a, Voice b) {
          if (a.getQuality() != b.getQuality()) return b.getQuality() - a.getQuality();
          return a.getName().compareTo(b.getName());
        }
      });
      boolean lelaki = "pria".equals(v) || "berat".equals(v);
      tts.setVoice(idv.get(lelaki && idv.size() > 1 ? 1 : 0));
    } catch (Throwable ignored) {}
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
    return wavBytesTo44k(b);
  }

  private static short[] wavBytesTo44k(byte[] b) throws Exception {
    if (b.length < 44) return null;
    int pos = 12, ch = 1, sr = 22050, bits = 16, dataOff = -1, dataLen = 0;
    while (pos + 8 <= b.length) {
      String id = new String(b, pos, 4, "US-ASCII");
      int len = le32(b, pos + 4);
      if (id.equals("fmt ")) { ch = le16(b, pos + 10); sr = le32(b, pos + 12); bits = le16(b, pos + 22); }
      else if (id.equals("data")) {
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

  private static int le16(byte[] b, int p) { return (b[p] & 0xFF) | (b[p + 1] << 8); }
  private static int le32(byte[] b, int p) {
    return (b[p] & 0xFF) | ((b[p + 1] & 0xFF) << 8) | ((b[p + 2] & 0xFF) << 16) | ((b[p + 3] & 0xFF) << 24);
  }
  private static short clip16(int v) { return (short) Math.max(-32768, Math.min(32767, v)); }

  /** Musik latar tipis: pad akor lembut (Am - F - C - G, 8 detik per akor) dengan envelope halus. */
  private static float[] musikPad(int n, float vol) {
    float[] o = new float[n];
    double[][] akor = {{220.0, 261.63, 329.63}, {174.61, 220.0, 261.63}, {196.0, 261.63, 329.63}, {196.0, 246.94, 293.66}};
    int per = SR * 8;
    for (int c = 0; c * per < n; c++) {
      double[] fr = akor[c % akor.length];
      int a = c * per, b = Math.min(n, a + per + SR);
      for (int j = a; j < b; j++) {
        double t = (j - a) / (double) SR;
        double env = Math.min(1.0, t / 2.0) * Math.min(1.0, (per / (double) SR + 1.0 - t) / 2.0);
        double s = 0;
        for (double f : fr) s += Math.sin(2 * Math.PI * f * t) + 0.4 * Math.sin(2 * Math.PI * f * 2 * t) * 0.5;
        o[j] += (float) (s / 3.0 * env * vol);
      }
    }
    int fade = Math.min(n, SR * 2);
    for (int j = 0; j < fade; j++) { float g = j / (float) fade; o[j] *= g; o[n - 1 - j] *= g; }
    return o;
  }

  // ================================================================ audio encoder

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

  // ================================================================ video encoder

  private static class State {
    boolean started;
    int vTrack = -1, aTrack = -1;
    long frameCount;
  }

  private static void encodeVideo(List<Adegan> sc, float total, Settings q, List<Chunk> audio, MediaFormat audioFormat,
                                  File out, Callback cb) throws Exception {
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
    Painter pt = new Painter(W, H, q.subtitle);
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

      int totalFrames = Math.round(total * FPS);
      MediaCodec.BufferInfo bi = new MediaCodec.BufferInfo();
      State st2 = new State();
      int idx = 0;
      for (int f = 0; f < totalFrames; f++) {
        if (batal) throw new Exception("Dibatalkan.");
        float t = f / (float) FPS;
        while (idx < sc.size() - 1 && t >= sc.get(idx).start + sc.get(idx).dur) idx++;
        Canvas c = surface.lockHardwareCanvas();
        try {
          pt.frame(c, sc, idx, t, total);
        } finally {
          surface.unlockCanvasAndPost(c);
        }
        muxer = drain(enc, bi, muxer, st2, audio, audioFormat, false, FPS);
        if (f % 15 == 0) {
          int pct = 68 + (int) (30f * f / totalFrames);
          cb.onProgress(pct, "Membuat video " + q.label() + "... " + pct + "%");
        }
      }
      enc.signalEndOfInputStream();
      muxer = drain(enc, bi, muxer, st2, audio, audioFormat, true, FPS);
      muxStarted = st2.started;
    } finally {
      pt.bebas();
      try { enc.stop(); } catch (Throwable ignored) {}
      enc.release();
      if (surface != null) surface.release();
      if (muxer != null) {
        try { if (muxStarted) muxer.stop(); } catch (Throwable ignored) {}
        muxer.release();
      }
    }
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
        bi.presentationTimeUs = st.frameCount * 1_000_000L / FPS;
        st.frameCount++;
        mux.writeSampleData(st.vTrack, ob, bi);
      }
      enc.releaseOutputBuffer(oi, false);
      if ((bi.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) return mux;
    }
  }

  // ================================================================ penggambar frame

  /** Menggambar satu frame: gambar adegan + gerak kamera sinematik + crossfade + vinyet + subtitel + fade awal/akhir. */
  private static class Painter {
    static final float XF = 0.6f;          // lama crossfade antar adegan (detik)
    final int W, H;
    final boolean subtitle;
    final Paint pImg = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG | Paint.DITHER_FLAG);
    final Paint pFill = new Paint();
    final TextPaint tp = new TextPaint(Paint.ANTI_ALIAS_FLAG);
    final Matrix m = new Matrix();
    final Paint pGrad = new Paint();
    final Paint pVig = new Paint();
    // cache bitmap: hanya 2 gambar sekaligus di memori
    final File[] kunci = new File[2];
    final Bitmap[] bmp = new Bitmap[2];
    int slot = 0;

    Painter(int w, int h, boolean sub) {
      W = w; H = h; subtitle = sub;
      tp.setColor(0xFFFFFFFF);
      tp.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
      tp.setTextSize(Math.min(W, H) * 0.052f);
      tp.setShadowLayer(Math.min(W, H) * 0.012f, 0, Math.min(W, H) * 0.004f, 0xCC000000);
      pGrad.setShader(new LinearGradient(0, H * 0.55f, 0, H, 0x00000000, 0xB3000000, Shader.TileMode.CLAMP));
      pVig.setShader(new RadialGradient(W / 2f, H / 2f, Math.max(W, H) * 0.75f, 0x00000000, 0x55000000, Shader.TileMode.CLAMP));
    }

    void bebas() {
      for (int i = 0; i < 2; i++) { if (bmp[i] != null) bmp[i].recycle(); bmp[i] = null; kunci[i] = null; }
    }

    Bitmap muat(File f) {
      if (f == null) return null;
      for (int i = 0; i < 2; i++) if (kunci[i] != null && kunci[i].equals(f)) return bmp[i];
      BitmapFactory.Options o = new BitmapFactory.Options();
      o.inJustDecodeBounds = true;
      BitmapFactory.decodeFile(f.getAbsolutePath(), o);
      int maxSide = Math.max(W, H) * 3 / 2, s = 1;
      while (Math.max(o.outWidth, o.outHeight) / (s * 2) >= maxSide) s *= 2;
      o = new BitmapFactory.Options();
      o.inSampleSize = s;
      Bitmap b = BitmapFactory.decodeFile(f.getAbsolutePath(), o);
      slot ^= 1;
      if (bmp[slot] != null) bmp[slot].recycle();
      bmp[slot] = b;
      kunci[slot] = f;
      return b;
    }

    static float ease(float x) { x = Math.max(0f, Math.min(1f, x)); return x * x * (3f - 2f * x); }

    /** Gambar satu adegan penuh dengan gerak kamera; progres 0..1 dalam adegan. */
    void gambarAdegan(Canvas c, Adegan a, int k, float prog, int alpha) {
      Bitmap b = muat(a.gambar);
      if (b == null) {
        pFill.setColor(0xFF10131F);
        pFill.setAlpha(alpha);
        c.drawRect(0, 0, W, H, pFill);
        return;
      }
      float e = ease(prog);
      float zoom, panX = 0f, panY = 0f;      // pan -1..1
      switch (k % 4) {
        case 0:  zoom = 1.04f + 0.14f * e; break;                              // zoom in
        case 1:  zoom = 1.18f - 0.14f * e; break;                              // zoom out
        case 2:  zoom = 1.14f; panX = -0.8f + 1.6f * e; panY = -0.15f; break;  // geser kiri -> kanan
        default: zoom = 1.14f; panX = 0.8f - 1.6f * e; panY = 0.15f; break;    // geser kanan -> kiri
      }
      float iw = b.getWidth(), ih = b.getHeight();
      float s = Math.max(W / iw, H / ih) * zoom;
      float ox = (iw * s - W) / 2f, oy = (ih * s - H) / 2f;
      float tx = -ox + panX * ox * 0.9f, ty = -oy + panY * oy * 0.9f;
      m.reset();
      m.postScale(s, s);
      m.postTranslate(tx, ty);
      pImg.setAlpha(alpha);
      c.drawBitmap(b, m, pImg);
    }

    void frame(Canvas c, List<Adegan> sc, int idx, float t, float total) {
      Adegan a = sc.get(idx);
      float ts = t - a.start;
      c.drawColor(0xFF000000);
      gambarAdegan(c, a, idx, ts / a.dur, 255);
      // crossfade ke adegan berikutnya di akhir adegan ini
      if (idx + 1 < sc.size()) {
        float sisa = a.dur - ts;
        if (sisa < XF) {
          float al = 1f - sisa / XF;
          gambarAdegan(c, sc.get(idx + 1), idx + 1, 0f, (int) (255 * ease(al)));
        }
      }
      // vinyet + gradasi bawah untuk subtitel
      c.drawRect(0, 0, W, H, pVig);
      if (subtitle) c.drawRect(0, 0, W, H, pGrad);
      if (subtitle) subtitel(c, a, ts);
      // fade dari/ke hitam
      float fade = 1f;
      if (t < 0.5f) fade = t / 0.5f;
      if (total - t < 0.8f) fade = Math.min(fade, (total - t) / 0.8f);
      if (fade < 1f) {
        pFill.setColor(0xFF000000);
        pFill.setAlpha((int) (255 * (1f - Math.max(0f, fade))));
        c.drawRect(0, 0, W, H, pFill);
      }
    }

    /** Subtitel per potongan frasa (maks. 6 kata), waktu tiap potongan sebanding panjang hurufnya. */
    void subtitel(Canvas c, Adegan a, float ts) {
      String[] kata = a.narasi.trim().split("\\s+");
      List<String> pot = new ArrayList<>();
      StringBuilder sb = new StringBuilder();
      int n = 0;
      for (String w : kata) {
        if (sb.length() > 0) sb.append(' ');
        sb.append(w);
        n++;
        if (n >= 6 || w.endsWith(".") || w.endsWith(",") || w.endsWith("!") || w.endsWith("?")) {
          pot.add(sb.toString()); sb.setLength(0); n = 0;
        }
      }
      if (sb.length() > 0) pot.add(sb.toString());
      if (pot.isEmpty()) return;
      float mulai = 0.15f, akhir = Math.max(mulai + 1f, a.dur - 0.7f);
      if (ts < mulai) return;
      int tot = 0;
      for (String p : pot) tot += p.length();
      float cur = mulai, alpha = 1f;
      String tampil = pot.get(pot.size() - 1);
      for (String p : pot) {
        float d = (akhir - mulai) * p.length() / tot;
        if (ts < cur + d) {
          tampil = p;
          alpha = Math.min(1f, Math.min((ts - cur) / 0.15f, 1f));
          break;
        }
        cur += d;
      }
      if (ts > akhir) alpha = Math.max(0f, 1f - (ts - akhir) / 0.4f);
      if (alpha <= 0f) return;
      tp.setAlpha((int) (255 * Math.max(0f, Math.min(1f, alpha))));
      int lebar = (int) (W * 0.84f);
      StaticLayout lay = StaticLayout.Builder.obtain(tampil, 0, tampil.length(), tp, lebar)
          .setAlignment(Layout.Alignment.ALIGN_CENTER).setLineSpacing(0f, 1.05f).build();
      c.save();
      c.translate((W - lebar) / 2f, H * 0.90f - lay.getHeight());
      lay.draw(c);
      c.restore();
    }
  }
}
