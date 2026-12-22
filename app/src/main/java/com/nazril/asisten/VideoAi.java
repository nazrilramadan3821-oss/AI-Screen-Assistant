package com.nazril.asisten;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Path;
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
import android.text.Spannable;
import android.text.SpannableString;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.text.style.ForegroundColorSpan;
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
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Random;
import java.util.Set;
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
 * Tahap (masing-masing blocking, panggil dari thread latar atau VideoAiService):
 *   naskah()      AI menulis judul, penutup, narasi, prompt gambar, gerak kamera, tempo, suasana suara per adegan
 *   gambarSemua() / gambarSatu()   gambar AI per adegan (cache menurut prompt, hemat kredit)
 *   renderAkhir() suara Gemini + ambient + musik + gerak kamera + kartu judul/penutup + subtitel sorot kata -> MP4
 * Proyek (naskah + gambar) tersimpan di penyimpanan aplikasi sehingga bisa dilanjutkan.
 */
public class VideoAi {

  // ================================================================ data

  public static class Settings {
    public int shortSide = 720;          // 480, 720, 1080, 1440, 2160
    public String aspect = "9:16";       // 1:1, 16:9, 9:16, 4:5
    public String quality = "Medium";    // Low, Medium, High, Ultra
    public int fps = 30;                 // 24, 30, 60
    public int durSec = 0;               // 0 = otomatis (6-8 adegan); selain itu target total detik
    public String gaya = "sinematik";    // sinematik | dokumenter | lukisan | render3d
    public String genre = "umum";        // umum | edukasi | cerita | promosi | berita | motivasi
    public String voice = "auto";        // auto | pria | wanita | ceria | berat
    public boolean narasi = true;
    public boolean suaraAi = true;       // suara ekspresif Gemini; gagal -> suara bawaan HP
    public boolean subtitle = true;
    public boolean kartuJudul = true;    // kartu judul di awal dan kartu penutup di akhir
    public boolean musik = true;
    public String latar = "";            // Cerita 3D: tempat utama cerita (kosong = AI memilih)
    public String jamAwal = "";          // Cerita 3D: kartu waktu di awal, mis. 16.31 (kosong = tanpa)
    public String tokohTetap = "";       // Cerita 3D: daftar tokoh tersimpan (JSON) yang dipakai ulang; tidak disimpan di proyek
    public int seed = 0;                 // seed pembuat gambar untuk satu proyek (0 = acak); menjaga tampilan antar adegan mirip
    public boolean debu = true;          // debu cahaya melayang di atas gambar
    public boolean ambien = true;        // suara suasana (hujan, ombak, pasar, dst.) per adegan
    public boolean rapikanAi = true;     // false: tiap baris pengguna dipakai persis sebagai narasi
    public float musikVol = 0.05f;
    public float ambienVol = 0.07f;
    public float dialogVol = 1f;         // pengali volume suara tokoh / narasi
    public String dekor = "";            // objek dari 3D Props Studio (Props3D.tulis), khusus gaya animasi3d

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

    JSONObject toJson() throws Exception {
      return new JSONObject().put("shortSide", shortSide).put("aspect", aspect).put("quality", quality).put("fps", fps)
          .put("durSec", durSec).put("gaya", gaya).put("genre", genre).put("voice", voice).put("narasi", narasi)
          .put("suaraAi", suaraAi).put("subtitle", subtitle).put("kartuJudul", kartuJudul).put("musik", musik)
          .put("ambien", ambien).put("rapikanAi", rapikanAi).put("seed", seed).put("latar", latar).put("jamAwal", jamAwal)
          .put("musikVol", musikVol).put("ambienVol", ambienVol).put("dialogVol", dialogVol).put("dekor", dekor);
    }
    void dariJson(JSONObject o) {
      if (o == null) return;
      shortSide = o.optInt("shortSide", shortSide); aspect = o.optString("aspect", aspect);
      quality = o.optString("quality", quality); fps = o.optInt("fps", fps); durSec = o.optInt("durSec", durSec);
      gaya = o.optString("gaya", gaya); genre = o.optString("genre", genre); voice = o.optString("voice", voice);
      narasi = o.optBoolean("narasi", narasi); suaraAi = o.optBoolean("suaraAi", suaraAi);
      subtitle = o.optBoolean("subtitle", subtitle); kartuJudul = o.optBoolean("kartuJudul", kartuJudul);
      musik = o.optBoolean("musik", musik); ambien = o.optBoolean("ambien", ambien);
      rapikanAi = o.optBoolean("rapikanAi", rapikanAi); seed = o.optInt("seed", seed);
      latar = o.optString("latar", latar); jamAwal = o.optString("jamAwal", jamAwal);
      musikVol = (float) o.optDouble("musikVol", musikVol); ambienVol = (float) o.optDouble("ambienVol", ambienVol);
      dialogVol = (float) o.optDouble("dialogVol", dialogVol); dekor = o.optString("dekor", dekor);
    }
  }

  public interface Callback { void onProgress(int pct, String msg); }

  /** Satu adegan. */
  public static class Adegan {
    public String narasi = "";
    public String prompt = "";           // prompt gambar (Inggris), boleh disunting pengguna
    public String emosi = "";            // arahan gaya suara (Inggris) untuk Gemini TTS
    public String gerak = "auto";        // zoom_in | zoom_out | pan_kiri | pan_kanan | naik | turun | auto
    public String tempo = "sedang";      // tenang | sedang | cepat
    public String suasana = "";          // hujan | ombak | angin | hutan | malam | kota | keramaian | "" (hening)
    public String tokoh = "";            // pembicara (gaya Cerita 3D); kosong = narator
    public String suara = "";            // suara pembicara: pria | wanita | ceria | berat, atau nama suara Gemini; kosong = ikut pengaturan
    public File suaraFile;               // rekaman suara pengguna (WAV 44,1 kHz mono); bila ada, dipakai menggantikan suara AI
    public float nada = 1f;              // efek nada untuk rekaman: <1 lebih rendah, >1 lebih tinggi
    float[] env;                         // amplop kekerasan suara (30 per detik) untuk denyut kamera
    public File gambar;                  // berkas jpg (null jika belum/gagal dibuat)
    short[] pcm;                         // narasi 44,1 kHz mono
    float nat, dur, start;
  }

  /** Satu proyek video: judul, penutup, daftar adegan. */
  public static class Proyek {
    public String id;
    public String input = "";
    public String judul = "";
    public String penutup = "";
    public String cast = "";   // Cerita 3D: daftar tokoh (JSON) dari naskah, untuk disimpan dan dipakai ulang
    public long diubah;
    public final List<Adegan> adegan = new ArrayList<>();
  }

  /** Ringkasan proyek tersimpan untuk daftar pilihan. */
  public static class Ringkas {
    public String id, judul;
    public long diubah;
    public int jumlah;
  }

  private static final String URL_GEMINI = "https://niko-gemini.nazril-niko.workers.dev/?api=generativelanguage&model=gemini-flash-lite-latest";
  private static final String URL_GAMBAR = "https://niko-gambar.nazril-niko.workers.dev";
  private static final int SR = 44100;
  private static final String AVC = "video/avc";
  static final String[] GERAK = {"zoom_in", "zoom_out", "pan_kiri", "pan_kanan", "naik", "turun"};
  static final String[] SUASANA = {"hujan", "ombak", "angin", "hutan", "malam", "kota", "keramaian"};

  /** Set true dari UI untuk membatalkan; dicek di sela tiap langkah. */
  public static volatile boolean batal = false;

  private static void cek() throws Exception { if (batal) throw new Exception("Dibatalkan."); }

  // ================================================================ penyimpanan proyek

  static File dirGambar(Context c) { File d = new File(c.getFilesDir(), "videoai/img"); d.mkdirs(); return d; }
  static File dirSuara(Context c) { File d = new File(c.getFilesDir(), "videoai/suara"); d.mkdirs(); return d; }
  static File dirProyek(Context c) { File d = new File(c.getFilesDir(), "videoai/proyek"); d.mkdirs(); return d; }
  static File dirTemp(Context c) { File d = new File(c.getCacheDir(), "videoai"); d.mkdirs(); return d; }

  private static String tulisBerkas(File f, String isi) throws Exception {
    try (OutputStream os = new java.io.FileOutputStream(f)) { os.write(isi.getBytes("UTF-8")); }
    return f.getName();
  }

  private static String bacaBerkas(File f) throws Exception {
    try (InputStream is = new FileInputStream(f)) { return baca(is); }
  }


  /** Naskah gaya Cerita 3D: tokoh tetap, tiap adegan satu baris dialog, sudut kamera bervariasi, gambar dipakai ulang antar baris. */
  private static Proyek tulisNaskahDialog(String input, Settings st) throws Exception {
    int target = st.durSec > 0 ? Math.max(8, Math.min(28, Math.round(st.durSec / 3.5f))) : 0;
    StringBuilder sys = new StringBuilder();
    sys.append("Kamu penulis skenario animasi 3D pendek bergaya TikTok: tokoh-tokoh berbicara, kamera berpindah cepat, ceritanya lucu atau seru. ");
    sys.append("Balas HANYA JSON valid tanpa markdown: {\"judul\":\"...\",\"gaya\":\"...\",\"tokoh\":[{\"nama\":\"...\",\"rupa\":\"...\",\"suara\":\"...\"}],");
    sys.append("\"scenes\":[{\"tokoh\":\"...\",\"narasi\":\"...\",\"shot\":\"...\",\"bingkai\":[\"...\"],\"aksi\":\"...\",\"emosi\":\"...\",\"tempo\":\"...\",\"suasana\":\"...\"}]}. ");
    sys.append("ATURAN judul: pendek, bahasa Indonesia, maksimal 6 kata. ");
    sys.append("ATURAN gaya: satu atau dua kalimat bahasa Inggris tentang LATAR yang SAMA di semua adegan: lokasi utama beserta benda-benda pentingnya (gerobak, papan harga, kursi, panci, gedung) dan cahaya. ");
    sys.append("ATURAN tokoh: 2 sampai 4 tokoh bernama pendek Indonesia. rupa = deskripsi bahasa Inggris yang TETAP (bentuk rambut kotak, warna kulit, pakaian, ciri khas). suara = pria, wanita, ceria, atau berat; tiap tokoh suara berbeda. ");
    sys.append("ATURAN scenes: satu scene = satu baris ucapan satu tokoh (isi tokoh = nama persis dari daftar) atau narator (tokoh kosong) untuk keterangan singkat seperti waktu dan tempat. ");
    sys.append("narasi = ucapan persis, bahasa Indonesia santai sehari-hari, maksimal 60 karakter, tanpa emoji dan tanda kurung. ");
    sys.append("Cerita harus punya pembuka yang menarik perhatian di 2 adegan pertama, konflik atau kejutan di tengah, dan akhir yang lucu atau menyentuh. ");
    sys.append("ATURAN shot, pilih satu: wide (seluruh tubuh semua tokoh dan seluruh latar terlihat, lengkap dengan benda-benda penting), medium (setengah badan), close_up (wajah, hanya untuk emosi kuat), over_shoulder, low_angle, insert (detail benda seperti panci, papan harga, jam). WAJIB: minimal 40 persen scene memakai wide atau medium, dan close_up maksimal 25 persen. Adegan pertama dan setiap perpindahan tempat memakai wide. ");
    sys.append("ATURAN bingkai: daftar nama tokoh yang terlihat di gambar scene itu (boleh kosong untuk insert atau pemandangan). Nama persis dari daftar tokoh. Tokoh yang berbicara harus ada di bingkai. ");
    sys.append("ATURAN aksi: satu kalimat bahasa Inggris tentang apa yang terjadi, di mana, dan benda apa yang terlihat. JANGAN menjelaskan wajah, rambut, atau baju tokoh (itu otomatis dari daftar tokoh). ");
    sys.append("ATURAN pemakaian ulang gambar: baris berurutan di lokasi dan sudut yang sama BOLEH berbagi gambar; untuk itu salin shot, bingkai, dan aksi PERSIS sama. Ganti hanya saat sudut, lokasi, atau tokoh di bingkai berubah, minimal tiap 2 sampai 3 baris. ");
    sys.append("ATURAN emosi: 3-8 kata bahasa Inggris tentang cara mengucapkan baris itu. tempo: tenang, sedang, atau cepat. ");
    sys.append("ATURAN suasana (suara latar tipis): hujan, ombak, angin, hutan, malam, kota, keramaian, atau hening; jika ragu pilih hening. ");
    String tambahan = "";
    if (st.latar != null && !st.latar.isEmpty()) tambahan += "LATAR UTAMA cerita: " + st.latar + " (tulis di gaya dalam bahasa Inggris, lengkap dengan benda khas tempat itu). ";
    if (st.jamAwal != null && !st.jamAwal.isEmpty()) tambahan += "Scene PERTAMA wajib narator (tokoh kosong) dengan narasi persis \"Pukul " + st.jamAwal + "\", shot wide, bingkai kosong, aksi berupa pemandangan pembuka tempat itu. ";
    if (st.tokohTetap != null && !st.tokohTetap.isEmpty()) tambahan += "TOKOH TETAP: pakai tokoh-tokoh ini persis (nama, rupa, suara tidak boleh diubah) dan tulis semuanya di daftar tokoh: " + st.tokohTetap + ". Boleh menambah tokoh baru bila perlu. ";
    String user = "Ide dari pengguna:\n" + input + "\n\n" + tambahan + "\n"
        + (target > 0 ? "Buat sekitar " + target + " scene." : "Jika jumlah tidak disebut, buat 14 sampai 20 scene.");
    JSONObject body = new JSONObject();
    body.put("systemInstruction", new JSONObject().put("parts", new JSONArray().put(new JSONObject().put("text", sys.toString()))));
    body.put("contents", new JSONArray().put(new JSONObject().put("role", "user")
        .put("parts", new JSONArray().put(new JSONObject().put("text", user)))));
    body.put("generationConfig", new JSONObject().put("responseMimeType", "application/json").put("temperature", 0.9));
    String resp = post(URL_GEMINI, body.toString(), 90000);
    JSONObject r = new JSONObject(resp);
    if (r.has("error")) throw new Exception(pesanError(r));
    JSONArray parts = r.getJSONArray("candidates").getJSONObject(0).getJSONObject("content").getJSONArray("parts");
    StringBuilder sb = new StringBuilder();
    for (int i = 0; i < parts.length(); i++) sb.append(parts.getJSONObject(i).optString("text", ""));
    String js = sb.toString().trim();
    if (js.startsWith("```")) { js = js.replaceAll("^```[a-zA-Z]*", "").replaceAll("```\\s*$", "").trim(); }
    JSONObject j = new JSONObject(js);
    Proyek pr = new Proyek();
    pr.judul = j.optString("judul", "").trim();
    String visual = j.optString("gaya", "").trim();
    if (j.optJSONArray("tokoh") != null) pr.cast = j.optJSONArray("tokoh").toString();
    Map<String, String> suaraTokoh = new HashMap<>();
    java.util.Map<String, String> rupaTokoh = new java.util.HashMap<>();
    JSONArray cast = j.optJSONArray("tokoh");
    List<String> suaraOk = Arrays.asList("pria", "wanita", "ceria", "berat");
    if (cast != null) for (int i = 0; i < cast.length(); i++) {
      JSONObject c = cast.optJSONObject(i);
      if (c == null) continue;
      String sv = c.optString("suara", "").trim().toLowerCase(Locale.ROOT);
      String nm = c.optString("nama", "").trim().toLowerCase(Locale.ROOT);
      suaraTokoh.put(nm, suaraOk.contains(sv) ? sv : "");
      rupaTokoh.put(nm, c.optString("rupa", "").trim());
    }
    JSONArray arr = j.getJSONArray("scenes");
    List<String> suasanaOk = Arrays.asList(SUASANA);
    for (int i = 0; i < arr.length() && i < 30; i++) {
      JSONObject o = arr.getJSONObject(i);
      Adegan a = new Adegan();
      a.narasi = o.optString("narasi", "").trim();
      String aksi = o.optString("aksi", "").trim();
      if (a.narasi.isEmpty()) continue;
      a.tokoh = o.optString("tokoh", "").trim();
      String sv = suaraTokoh.get(a.tokoh.toLowerCase(Locale.ROOT));
      a.suara = sv == null ? "" : sv;
      a.emosi = o.optString("emosi", "").trim();
      String shot = o.optString("shot", "").trim().toLowerCase(Locale.ROOT);
      // Prompt disusun di sini, bukan oleh AI: rupa tokoh disalin PERSIS dari daftar supaya wajah dan baju konsisten.
      StringBuilder pp = new StringBuilder();
      switch (shot) {
        case "wide": pp.append("wide establishing shot, full bodies of all characters visible together with the whole set, shop signage and props"); break;
        case "medium": pp.append("medium shot, characters from the waist up"); break;
        case "over_shoulder": pp.append("over-the-shoulder shot"); break;
        case "low_angle": pp.append("low angle shot looking up at the character"); break;
        case "insert": pp.append("close-up insert shot of the object"); break;
        default: pp.append("close-up shot of the face");
      }
      JSONArray bk = o.optJSONArray("bingkai");
      if (bk != null) for (int k = 0; k < bk.length(); k++) {
        String nm = bk.optString(k, "").trim();
        String rp = rupaTokoh.get(nm.toLowerCase(Locale.ROOT));
        if (!nm.isEmpty() && rp != null && !rp.isEmpty()) pp.append(". ").append(nm).append(": ").append(rp);
      }
      if (!aksi.isEmpty()) pp.append(". ").append(aksi);
      if (!visual.isEmpty()) pp.append(". Set: ").append(visual);
      a.prompt = pp.toString();
      switch (shot) {
        case "close_up": case "insert": a.gerak = "zoom_in"; break;
        case "low_angle": a.gerak = "naik"; break;
        case "wide": a.gerak = i % 2 == 0 ? "pan_kanan" : "pan_kiri"; break;
        case "over_shoulder": a.gerak = "pan_kiri"; break;
        default: a.gerak = "auto";
      }
      String t = o.optString("tempo", "").trim().toLowerCase(Locale.ROOT);
      a.tempo = ("tenang".equals(t) || "cepat".equals(t)) ? t : "sedang";
      String su = o.optString("suasana", "").trim().toLowerCase(Locale.ROOT);
      a.suasana = suasanaOk.contains(su) ? su : "";
      pr.adegan.add(a);
    }
    return pr;
  }

  // ======================================================================== Animasi 3D (mesin Toon3D)

  static volatile Toon3D.Dunia duniaAktif;
  static final String[] LOKASI3 = {"warung", "kampus", "rumah", "sekolah", "kantor", "pasar", "taman", "jalan"};
  static final String[] SHOT3 = {"wide", "medium", "close", "two", "ots", "follow", "low", "high"};
  static final String[] AKSI3 = {"bicara", "jalan", "lari", "lompat", "duduk", "berdiri", "tunjuk", "lambai", "angkat_bahu", "makan", "minum", "garuk", "tepuk", "kipas", "pegang_perut",
      "ketik", "ambil", "letakkan", "pindah", "bawa", "buka_pintu"};
  static final String[] EMOSI3 = {"netral", "senang", "sedih", "marah", "kaget", "tertawa", "menangis", "takut", "bingung"};

  private static String pilihDari(String v, String[] ok, String def) {
    String k = v == null ? "" : v.trim().toLowerCase(Locale.ROOT);
    for (String o : ok) if (o.equals(k)) return o;
    return def;
  }

  /** Ringkasan adegan 3D yang bisa disunting pengguna: "lokasi=warung; shot=wide; aksi=jalan; emosi=senang; hadir=Budi,Sari; papan=...". */
  static String ringkas3D(String lokasi, String shot, String aksi, String benda, String emosi, String hadir, String papan) {
    return "lokasi=" + lokasi + "; shot=" + shot + "; aksi=" + aksi + (benda == null || benda.isEmpty() ? "" : "; benda=" + benda) + "; emosi=" + emosi + "; hadir=" + hadir + (papan == null || papan.isEmpty() ? "" : "; papan=" + papan);
  }

  static Map<String, String> urai3D(String prompt) {
    Map<String, String> m = new HashMap<>();
    if (prompt == null) return m;
    for (String bag : prompt.split(";")) {
      int i = bag.indexOf('=');
      if (i > 0) m.put(bag.substring(0, i).trim().toLowerCase(Locale.ROOT), bag.substring(i + 1).trim());
    }
    return m;
  }

  private static Proyek tulisNaskah3D(String input, Settings st) throws Exception {
    int target = st.durSec > 0 ? Math.max(8, Math.min(28, Math.round(st.durSec / 3.5f))) : 0;
    StringBuilder sys = new StringBuilder();
    sys.append("Kamu penulis skenario animasi 3D pendek bergaya TikTok. Tokoh-tokoh kotak seperti mainan berbicara, bergerak, dan berekspresi di sebuah lokasi. ");
    sys.append("Balas HANYA JSON valid tanpa markdown: {\"judul\":\"...\",\"tokoh\":[{\"nama\":\"...\",\"suara\":\"...\",\"pria\":true,\"kulit\":\"...\",\"rambut\":\"...\",\"gaya\":\"...\",\"baju\":\"...\",\"celana\":\"...\",\"kacamata\":false,\"tinggi\":\"...\",\"badan\":\"...\"}],");
    sys.append("\"scenes\":[{\"tokoh\":\"...\",\"narasi\":\"...\",\"lokasi\":\"...\",\"papan\":\"...\",\"hadir\":[\"...\"],\"shot\":\"...\",\"aksi\":\"...\",\"benda\":\"...\",\"emosi\":\"...\",\"nada\":\"...\",\"tempo\":\"...\",\"suasana\":\"...\"}]}. ");
    sys.append("ATURAN judul: pendek, bahasa Indonesia, maksimal 6 kata. ");
    sys.append("ATURAN tokoh: 3 sampai 5 tokoh bernama pendek Indonesia (jangan kurang dari 3), tampilan SANGAT berbeda satu sama lain. suara = pria, wanita, ceria, atau berat. pria = true/false. kulit = terang, sawo, atau gelap. rambut = warna (hitam, cokelat, pirang, abu, merah). gaya rambut = pendek, panjang, kuncir, topi, botak, jilbab, poni, atau keriting. baju dan celana = warna (merah, biru, hijau, kuning, putih, hitam, oranye, ungu, pink, abu, cokelat, navy, tosca, krem). tinggi = pendek, normal, tinggi, atau anak. badan = kurus, normal, atau gemuk. ");
    sys.append("ATURAN lokasi (pilih satu per scene, persis dari daftar): warung, kampus, rumah, sekolah, kantor, pasar, taman, jalan. Cerita sebaiknya melewati 2 sampai 4 lokasi berbeda (mis. warung lalu jalan lalu rumah) supaya tidak monoton; lokasi hanya berganti bila cerita pindah tempat. Di tiap lokasi sudah ada properti dan figuran (pembeli, koki, orang lewat), jadi sebut hal-hal itu dalam dialog bila cocok. ");
    sys.append("ATURAN papan: tulisan papan nama tempat (maksimal 24 karakter, huruf kapital, boleh ada harga) HANYA pada scene pertama di tiap lokasi; kosongkan di scene lain di lokasi yang sama. ");
    sys.append("ATURAN scenes: satu scene = satu baris ucapan satu tokoh (isi tokoh = nama persis dari daftar) atau narator (tokoh kosong) untuk keterangan singkat seperti waktu dan tempat. ");
    sys.append("narasi = ucapan persis, bahasa Indonesia santai sehari-hari, maksimal 60 karakter, tanpa emoji dan tanda kurung. ");
    sys.append("Cerita punya pembuka yang menarik di 2 scene pertama, konflik atau kejutan di tengah, dan akhir yang lucu atau menyentuh. ");
    sys.append("ATURAN hadir: daftar nama semua tokoh yang tampil di scene itu (2 sampai 5, termasuk yang bicara; usahakan 3 atau lebih di scene pembuka dan scene ramai), persis dari daftar tokoh. ");
    sys.append("ATURAN shot, pilih satu: wide (seluruh tubuh dan lokasi), medium (setengah badan), close (wajah, hanya untuk emosi kuat), two (dua tokoh sekaligus), ots (dari balik bahu lawan bicara), follow (mengikuti tokoh yang berjalan), low (dari bawah, untuk tokoh yang gagah atau marah). Scene pertama di tiap lokasi WAJIB wide. Pakai variasi: sedikitnya 30% wide atau two, dan jangan memakai shot yang sama tiga kali berturut-turut. ");
    sys.append("ATURAN aksi, pilih satu: bicara (biasa), jalan, lari, lompat, duduk, berdiri, tunjuk, lambai, angkat_bahu, makan (menyendok makanan), minum, garuk (garuk kepala, saat bingung), tepuk (tepuk tangan, saat senang), kipas (mengipasi mulut, saat kepedasan), pegang_perut (saat lapar, sakit perut, atau tertawa). Pilih aksi yang SESUAI kalimat dan emosi, dan pakai aksi selain bicara pada sedikitnya separuh scene supaya animasi hidup dan tidak diam. 'duduk' hanya di lokasi yang punya tempat duduk (warung, kampus, rumah, sekolah, kantor, taman). ");
    sys.append("ATURAN interaksi benda: aksi juga boleh makan atau minum (isi benda dengan makanan/minumannya), ketik (mengetik di hp atau laptop), ambil (mengambil benda dari meja), letakkan (menaruh benda di meja), pindah (memindahkan benda di meja), bawa (berjalan membawa benda), buka_pintu. Untuk aksi ini isi benda dengan SATU id: seblak, mie_ayam, bakso, nasi_goreng, pizza, burger, buah, es_teh, kopi, gelas, botol, hp, laptop, buku, tas, kamera, piring, headphone. Selain aksi ini benda kosong. Pakai hanya bila cocok dengan cerita. Setelah makan atau ketik, scene berikutnya dengan aksi bicara membuat tokoh bicara sambil terus melakukannya. ");
    sys.append("ATURAN emosi, pilih satu: netral, senang, sedih, marah, kaget, tertawa, menangis, takut, bingung. Ekspresi wajah dan gerak tubuh mengikuti emosi, jadi pilih sesuai isi kalimat dan ganti-ganti. ");
    sys.append("ATURAN nada: 3-8 kata bahasa Inggris tentang cara mengucapkan baris itu. tempo: tenang, sedang, atau cepat. ");
    sys.append("ATURAN suasana (suara latar tipis): hujan, ombak, angin, hutan, malam, kota, keramaian, atau hening; jika ragu pilih hening. ");
    String tambahan = "";
    if (st.latar != null && !st.latar.isEmpty()) tambahan += "LOKASI UTAMA cerita: " + st.latar + ". ";
    if (st.jamAwal != null && !st.jamAwal.isEmpty()) tambahan += "Scene PERTAMA wajib narator (tokoh kosong) dengan narasi persis \"Pukul " + st.jamAwal + "\", shot wide. ";
    if (st.tokohTetap != null && !st.tokohTetap.isEmpty()) tambahan += "TOKOH TETAP: pakai tokoh-tokoh ini persis (semua field tidak boleh diubah): " + st.tokohTetap + ". Boleh menambah tokoh baru. ";
    String user = "Ide dari pengguna:\n" + input + "\n\n" + tambahan + "\n"
        + (target > 0 ? "Buat sekitar " + target + " scene." : "Jika jumlah tidak disebut, buat 18 sampai 26 scene.");
    JSONObject body = new JSONObject();
    body.put("systemInstruction", new JSONObject().put("parts", new JSONArray().put(new JSONObject().put("text", sys.toString()))));
    body.put("contents", new JSONArray().put(new JSONObject().put("role", "user")
        .put("parts", new JSONArray().put(new JSONObject().put("text", user)))));
    body.put("generationConfig", new JSONObject().put("responseMimeType", "application/json").put("temperature", 0.9));
    String resp = post(URL_GEMINI, body.toString(), 90000);
    JSONObject r = new JSONObject(resp);
    if (r.has("error")) throw new Exception(pesanError(r));
    JSONArray parts = r.getJSONArray("candidates").getJSONObject(0).getJSONObject("content").getJSONArray("parts");
    StringBuilder sb = new StringBuilder();
    for (int i = 0; i < parts.length(); i++) sb.append(parts.getJSONObject(i).optString("text", ""));
    String js = sb.toString().trim();
    if (js.startsWith("```")) { js = js.replaceAll("^```[a-zA-Z]*", "").replaceAll("```\\s*$", "").trim(); }
    JSONObject j = new JSONObject(js);
    Proyek pr = new Proyek();
    pr.judul = j.optString("judul", "").trim();
    JSONArray cast = j.optJSONArray("tokoh");
    if (cast == null || cast.length() == 0) throw new Exception("Naskah tanpa tokoh. Coba lagi.");
    pr.cast = cast.toString();
    Map<String, String> suaraTokoh = new HashMap<>();
    List<String> namaTokoh = new ArrayList<>();
    List<String> suaraOk = Arrays.asList("pria", "wanita", "ceria", "berat");
    for (int i = 0; i < cast.length(); i++) {
      JSONObject c = cast.optJSONObject(i);
      if (c == null) continue;
      String nm = c.optString("nama", "").trim();
      if (nm.isEmpty()) continue;
      namaTokoh.add(nm);
      String sv = c.optString("suara", "").trim().toLowerCase(Locale.ROOT);
      boolean pria = c.optBoolean("pria", true);
      String pilih;
      if ("ceria".equals(sv)) pilih = new String[]{"Puck", "Zephyr", "Laomedeia"}[i % 3];
      else if ("berat".equals(sv)) pilih = new String[]{"Algenib", "Gacrux", "Rasalgethi"}[i % 3];
      else pilih = pria ? POOL_PRIA[i % POOL_PRIA.length] : POOL_WANITA[i % POOL_WANITA.length];
      suaraTokoh.put(nm.toLowerCase(Locale.ROOT), pilih);
    }
    JSONArray arr = j.getJSONArray("scenes");
    List<String> suasanaOk = Arrays.asList(SUASANA);
    String lokTerakhir = "warung";
    for (int i = 0; i < arr.length() && i < 30; i++) {
      JSONObject o = arr.getJSONObject(i);
      Adegan a = new Adegan();
      a.narasi = o.optString("narasi", "").trim();
      if (a.narasi.isEmpty()) continue;
      a.tokoh = o.optString("tokoh", "").trim();
      if (!a.tokoh.isEmpty()) {
        String benar = null;
        for (String nm : namaTokoh) if (nm.equalsIgnoreCase(a.tokoh)) benar = nm;
        a.tokoh = benar == null ? "" : benar;
      }
      String sv = suaraTokoh.get(a.tokoh.toLowerCase(Locale.ROOT));
      a.suara = sv == null ? "" : sv;
      a.emosi = o.optString("nada", "").trim();
      String lok = pilihDari(o.optString("lokasi", ""), LOKASI3, lokTerakhir);
      boolean ganti = !lok.equals(lokTerakhir) || pr.adegan.isEmpty();
      lokTerakhir = lok;
      String shot = pilihDari(o.optString("shot", ""), SHOT3, "medium");
      if (a.tokoh.isEmpty() || ganti) shot = "wide";
      String aksi = pilihDari(o.optString("aksi", ""), AKSI3, "bicara");
      String emo = pilihDari(o.optString("emosi", ""), EMOSI3, "netral");
      StringBuilder hd = new StringBuilder();
      JSONArray ha = o.optJSONArray("hadir");
      if (ha != null) for (int k = 0; k < ha.length(); k++) {
        String nm = ha.optString(k, "").trim();
        for (String ok : namaTokoh) if (ok.equalsIgnoreCase(nm)) { if (hd.length() > 0) hd.append(','); hd.append(ok); break; }
      }
      if (hd.length() == 0 && !a.tokoh.isEmpty()) hd.append(a.tokoh);
      String papan = ganti ? o.optString("papan", "").trim().replace(";", " ").replace("=", " ") : "";
      if (papan.length() > 30) papan = papan.substring(0, 30);
      Props3D.Model bm = Props3D.cari(o.optString("benda", ""));
      a.prompt = ringkas3D(lok, shot, aksi, bm == null ? "" : bm.id, emo, hd.toString(), papan);
      a.gerak = "auto";
      String t = o.optString("tempo", "").trim().toLowerCase(Locale.ROOT);
      a.tempo = ("tenang".equals(t) || "cepat".equals(t)) ? t : "sedang";
      String su = o.optString("suasana", "").trim().toLowerCase(Locale.ROOT);
      a.suasana = suasanaOk.contains(su) ? su : "";
      pr.adegan.add(a);
    }
    variasiShot3D(pr);
    return pr;
  }

  /** Pastikan kamera bervariasi: tidak lebih dari dua shot dekat berturut-turut, dan tidak ada shot sama dua kali berturut-turut. */
  static void variasiShot3D(Proyek pr) {
    String prev = "", prev2 = "";
    int dekat = 0;
    for (int i = 0; i < pr.adegan.size(); i++) {
      Adegan a = pr.adegan.get(i);
      Map<String, String> m = urai3D(a.prompt);
      String shot = pilihDari(m.get("shot"), SHOT3, "medium");
      boolean lebar = shot.equals("wide") || shot.equals("two");
      boolean bergerak = !"bicara".equals(pilihDari(m.get("aksi"), AKSI3, "bicara")) && !a.tokoh.isEmpty();
      if (!lebar && dekat >= 2) shot = (i % 2 == 0) ? "wide" : "two";
      if (shot.equals(prev) && shot.equals(prev2)) shot = shot.equals("medium") ? "ots" : "medium";
      if (shot.equals(prev) && !shot.equals("wide")) shot = shot.equals("medium") ? "two" : "medium";
      if (bergerak && (shot.equals("close") || shot.equals("ots"))) shot = "follow";
      lebar = shot.equals("wide") || shot.equals("two");
      dekat = lebar ? 0 : dekat + 1;
      if (!shot.equals(pilihDari(m.get("shot"), SHOT3, "medium"))) {
        a.prompt = ringkas3D(pilihDari(m.get("lokasi"), LOKASI3, "warung"), shot, pilihDari(m.get("aksi"), AKSI3, "bicara"),
            m.get("benda") == null ? "" : m.get("benda"), pilihDari(m.get("emosi"), EMOSI3, "netral"), m.get("hadir") == null ? "" : m.get("hadir"), m.get("papan"));
      }
      prev2 = prev; prev = shot;
    }
  }

  private static Toon3D.Rupa rupaDari(JSONObject c, int idx) {
    Toon3D.Rupa r = new Toon3D.Rupa();
    r.nama = c.optString("nama", "Tokoh" + idx).trim();
    r.pria = c.optBoolean("pria", true);
    int[] bajuAda = {0x4F8CFF, 0xC0392B, 0x3E9B5B, 0xE8B923};
    r.kulit = Toon3D.warnaKulit(c.optString("kulit", ""), 0xE9BE92);
    r.rambut = Toon3D.warna(c.optString("rambut", ""), 0x2B1D14);
    r.baju = Toon3D.warna(c.optString("baju", ""), bajuAda[idx % 4]);
    r.celana = Toon3D.warna(c.optString("celana", ""), 0x2F3A55);
    r.topi = Toon3D.warna(c.optString("topi", ""), 0xC0392B);
    String g = c.optString("gaya", c.optString("gayaRambut", "pendek")).trim().toLowerCase(Locale.ROOT);
    List<String> gOk = Arrays.asList("pendek", "panjang", "kuncir", "topi", "botak", "jilbab", "poni", "keriting");
    r.gaya = gOk.contains(g) ? g : (r.pria ? "pendek" : "panjang");
    r.kacamata = c.optBoolean("kacamata", false);
    String tg = c.optString("tinggi", "normal").toLowerCase(Locale.ROOT);
    r.tinggi = tg.contains("anak") ? 0.72f : tg.contains("pendek") ? 0.88f : tg.contains("tinggi") ? 1.08f : 1f;
    String bd = c.optString("badan", "normal").toLowerCase(Locale.ROOT);
    r.lebar = bd.contains("gemuk") ? 1.28f : bd.contains("kurus") ? 0.84f : 1f;
    return r;
  }

  /** Efek suara buatan kode dari kejadian animasi: langkah, mendarat, kaget, potongan kamera, tepuk, melompat. */
  static float[] efek3D(List<float[]> kej, int n) {
    float[] o = new float[n];
    Random r = new Random(11);
    for (float[] k : kej) {
      int s0 = (int) (k[0] * SR);
      int jenis = (int) k[1];
      if (s0 < 0 || s0 >= n) continue;
      int len; float amp;
      switch (jenis) {
        case 0: {          // langkah: ketukan tumpul pendek
          len = (int) (0.07f * SR); amp = 0.20f;
          float lp = 0f;
          for (int j = 0; j < len && s0 + j < n; j++) {
            float env = (float) Math.exp(-j / (0.018f * SR));
            lp += 0.25f * ((r.nextFloat() * 2f - 1f) - lp);
            o[s0 + j] += (lp * 1.6f + 0.5f * (float) Math.sin(2 * Math.PI * 95 * j / SR)) * env * amp;
          }
          break;
        }
        case 1: {          // mendarat: gedebuk rendah
          len = (int) (0.22f * SR); amp = 0.42f;
          for (int j = 0; j < len && s0 + j < n; j++) {
            float env = (float) Math.exp(-j / (0.06f * SR));
            o[s0 + j] += ((float) Math.sin(2 * Math.PI * 70 * j / SR) * 0.9f + (r.nextFloat() * 2f - 1f) * 0.25f) * env * amp;
          }
          break;
        }
        case 2: {          // kaget: nada naik singkat
          len = (int) (0.22f * SR); amp = 0.28f;
          double ph = 0;
          for (int j = 0; j < len && s0 + j < n; j++) {
            float u = j / (float) len, env = (float) Math.exp(-3.5f * u);
            ph += 2 * Math.PI * (380 + 520 * u) / SR;
            o[s0 + j] += (float) Math.sin(ph) * env * amp;
          }
          break;
        }
        case 3: {          // potongan kamera: desir pendek
          len = (int) (0.20f * SR); amp = 0.16f;
          float lp = 0f;
          for (int j = 0; j < len && s0 + j < n; j++) {
            float u = j / (float) len, env = (float) Math.sin(Math.PI * u);
            float x = r.nextFloat() * 2f - 1f;
            lp += (0.08f + 0.5f * u) * (x - lp);
            o[s0 + j] += (x - lp) * 0.6f * env * amp + lp * 0.3f * env * amp;
          }
          break;
        }
        case 4: {          // tepuk tangan
          len = (int) (0.05f * SR); amp = 0.30f;
          float prev = 0f;
          for (int j = 0; j < len && s0 + j < n; j++) {
            float env = (float) Math.exp(-j / (0.011f * SR));
            float x = r.nextFloat() * 2f - 1f;
            o[s0 + j] += (x - prev * 0.5f) * env * amp;
            prev = x;
          }
          break;
        }
        default: {         // melompat: nada naik cepat
          len = (int) (0.14f * SR); amp = 0.20f;
          double ph = 0;
          for (int j = 0; j < len && s0 + j < n; j++) {
            float u = j / (float) len, env = 1f - u;
            ph += 2 * Math.PI * (220 + 340 * u) / SR;
            o[s0 + j] += (float) Math.sin(ph) * env * amp;
          }
        }
      }
    }
    return o;
  }

  /** Susun dunia 3D dari proyek setelah durasi adegan dan amplop suara diketahui. */
  static Toon3D.Dunia bangunDunia3D(Proyek p, Settings st) {
    Toon3D.Naskah ns = new Toon3D.Naskah();
    try {
      JSONArray cast = new JSONArray(p.cast == null || p.cast.isEmpty() ? "[]" : p.cast);
      for (int i = 0; i < cast.length(); i++) { JSONObject c = cast.optJSONObject(i); if (c != null) ns.cast.add(rupaDari(c, i)); }
    } catch (Exception ignored) {}
    if (ns.cast.isEmpty()) {
      try {
        ns.cast.add(rupaDari(new JSONObject("{\"nama\":\"Budi\",\"pria\":true,\"baju\":\"merah\"}"), 0));
        ns.cast.add(rupaDari(new JSONObject("{\"nama\":\"Sari\",\"pria\":false,\"baju\":\"hijau\",\"gaya\":\"panjang\"}"), 1));
      } catch (Exception ignored) {}
    }
    ns.rasio = st.w() / (float) st.h();
    ns.dekor.addAll(Props3D.baca(st.dekor));
    for (Adegan a : p.adegan) {
      Map<String, String> m = urai3D(a.prompt);
      Toon3D.Adegan t = new Toon3D.Adegan();
      t.tokoh = a.tokoh == null ? "" : a.tokoh;
      t.narasi = a.narasi;
      t.lokasi = pilihDari(m.get("lokasi"), LOKASI3, "warung");
      t.shot = pilihDari(m.get("shot"), SHOT3, "medium");
      t.aksi = pilihDari(m.get("aksi"), AKSI3, "bicara");
      t.emosi = pilihDari(m.get("emosi"), EMOSI3, "netral");
      Props3D.Model bm = Props3D.cari(m.get("benda"));
      if (bm == null) bm = Props3D.dariTeks(m.get("benda"));
      t.benda = bm == null ? "" : bm.id;
      t.papan = m.get("papan") == null ? "" : m.get("papan");
      String h = m.get("hadir");
      if (h != null) for (String nm : h.split(",")) if (!nm.trim().isEmpty()) t.hadir.add(nm.trim());
      t.start = a.start; t.dur = a.dur; t.env = a.env;
      ns.adegan.add(t);
    }
    return new Toon3D.Dunia(ns);
  }

  /** Menyimpan proyek (naskah + referensi gambar + pengaturan). Gagal diam-diam: penyimpanan tidak boleh menghentikan kerja. */
  public static void simpanProyek(Context ctx, Proyek p, Settings st) {
    try {
      if (p.id == null) p.id = String.valueOf(System.currentTimeMillis());
      p.diubah = System.currentTimeMillis();
      JSONObject j = new JSONObject().put("id", p.id).put("judul", p.judul).put("penutup", p.penutup)
          .put("input", p.input).put("diubah", p.diubah).put("cast", p.cast == null ? "" : p.cast).put("set", st.toJson());
      JSONArray arr = new JSONArray();
      for (Adegan a : p.adegan) {
        arr.put(new JSONObject().put("narasi", a.narasi).put("prompt", a.prompt).put("emosi", a.emosi)
            .put("gerak", a.gerak).put("tempo", a.tempo).put("suasana", a.suasana).put("tokoh", a.tokoh).put("suara", a.suara)
            .put("suaraFile", a.suaraFile == null ? "" : a.suaraFile.getName()).put("nada", a.nada)
            .put("gambar", a.gambar == null ? "" : a.gambar.getName()));
      }
      j.put("adegan", arr);
      tulisBerkas(new File(dirProyek(ctx), p.id + ".json"), j.toString());
    } catch (Throwable ignored) {}
  }

  public static List<Ringkas> daftarProyek(Context ctx) {
    List<Ringkas> out = new ArrayList<>();
    File[] fs = dirProyek(ctx).listFiles();
    if (fs == null) return out;
    for (File f : fs) {
      try {
        JSONObject j = new JSONObject(bacaBerkas(f));
        Ringkas r = new Ringkas();
        r.id = j.getString("id");
        r.judul = j.optString("judul", "").trim();
        if (r.judul.isEmpty()) {
          String in = j.optString("input", "").trim().replace('\n', ' ');
          r.judul = in.length() > 40 ? in.substring(0, 40) + "..." : in;
        }
        r.diubah = j.optLong("diubah", f.lastModified());
        r.jumlah = j.optJSONArray("adegan") == null ? 0 : j.getJSONArray("adegan").length();
        out.add(r);
      } catch (Throwable ignored) {}
    }
    Collections.sort(out, new Comparator<Ringkas>() {
      @Override public int compare(Ringkas a, Ringkas b) { return Long.compare(b.diubah, a.diubah); }
    });
    return out;
  }

  /** Memuat proyek; pengaturan tersimpannya disalin ke st. */
  public static Proyek muatProyek(Context ctx, String id, Settings st) throws Exception {
    JSONObject j = new JSONObject(bacaBerkas(new File(dirProyek(ctx), id + ".json")));
    Proyek p = new Proyek();
    p.id = j.getString("id");
    p.judul = j.optString("judul", "");
    p.penutup = j.optString("penutup", "");
    p.input = j.optString("input", "");
    p.cast = j.optString("cast", "");
    p.diubah = j.optLong("diubah", 0);
    if (st != null) st.dariJson(j.optJSONObject("set"));
    JSONArray arr = j.getJSONArray("adegan");
    File img = dirGambar(ctx);
    for (int i = 0; i < arr.length(); i++) {
      JSONObject o = arr.getJSONObject(i);
      Adegan a = new Adegan();
      a.narasi = o.optString("narasi", ""); a.prompt = o.optString("prompt", ""); a.emosi = o.optString("emosi", "");
      a.gerak = o.optString("gerak", "auto"); a.tempo = o.optString("tempo", "sedang");
      a.suasana = o.optString("suasana", "");
      a.tokoh = o.optString("tokoh", ""); a.suara = o.optString("suara", "");
      String sf = o.optString("suaraFile", "");
      if (!sf.isEmpty() && new File(dirSuara(ctx), sf).exists()) a.suaraFile = new File(dirSuara(ctx), sf);
      a.nada = (float) o.optDouble("nada", 1.0);
      String g = o.optString("gambar", "");
      if (!g.isEmpty() && new File(img, g).exists()) a.gambar = new File(img, g);
      p.adegan.add(a);
    }
    return p;
  }

  public static void hapusProyek(Context ctx, String id) {
    new File(dirProyek(ctx), id + ".json").delete();
    pangkasGambar(ctx);
  }

  /** Menghapus gambar yatim (tidak dipakai proyek mana pun) yang lebih tua dari file ke-120 terbaru. */
  static void pangkasGambar(Context ctx) {
    try {
      Set<String> dipakai = new HashSet<>();
      File[] ps = dirProyek(ctx).listFiles();
      if (ps != null) {
        // simpan hanya 15 proyek terbaru
        Arrays.sort(ps, new Comparator<File>() {
          @Override public int compare(File a, File b) { return Long.compare(b.lastModified(), a.lastModified()); }
        });
        for (int i = 0; i < ps.length; i++) {
          if (i >= 15) { ps[i].delete(); continue; }
          try {
            JSONArray arr = new JSONObject(bacaBerkas(ps[i])).getJSONArray("adegan");
            for (int k = 0; k < arr.length(); k++) dipakai.add(arr.getJSONObject(k).optString("gambar", ""));
          } catch (Throwable ignored) {}
        }
      }
      File[] gs = dirGambar(ctx).listFiles();
      if (gs == null) return;
      Arrays.sort(gs, new Comparator<File>() {
        @Override public int compare(File a, File b) { return Long.compare(b.lastModified(), a.lastModified()); }
      });
      for (int i = 120; i < gs.length; i++) if (!dipakai.contains(gs[i].getName())) gs[i].delete();
    } catch (Throwable ignored) {}
  }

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

  /** Tahap 1: AI menulis naskah (1 kredit chat). Proyek langsung disimpan. */
  public static Proyek naskah(Context ctx, String input, Settings st) throws Exception {
    batal = false;
    Proyek p = tulisNaskah(input, st);
    if (p.adegan.isEmpty()) throw new Exception("Naskah kosong.");
    p.input = input;
    p.id = String.valueOf(System.currentTimeMillis());
    simpanProyek(ctx, p, st);
    pangkasGambar(ctx);
    return p;
  }

  /** Tahap 2: gambar untuk adegan yang belum punya gambar (1 kredit gambar per adegan, kecuali ada di cache prompt). */
  public static void gambarSemua(Context ctx, Proyek p, Settings st, Callback cb) throws Exception {
    batal = false;
    try {
      buatGambar(p.adegan, st, dirGambar(ctx), cb);
    } finally {
      simpanProyek(ctx, p, st);
    }
  }

  /** Mengulang gambar satu adegan (selalu minta gambar baru, 1 kredit gambar). Lama diganti hanya jika yang baru berhasil. */
  public static void gambarSatu(Context ctx, Proyek p, Adegan a, Settings st) throws Exception {
    batal = false;
    a.gambar = buatSatuGambar(token(), a, st, dirGambar(ctx), true);
    simpanProyek(ctx, p, st);
  }

  /** Tahap 3: suara + ambient + musik + video. Blocking. Mengembalikan durasi total (detik). */
  public static float renderAkhir(Context ctx, Proyek p, Settings st, File out, Callback cb) throws Exception {
    batal = false;
    List<Adegan> sc = p.adegan;
    if (sc.isEmpty()) throw new Exception("Naskah kosong.");
    final boolean toon = "animasi3d".equals(st.gaya);
    if (!toon) {
      isiGambarKosong(sc);
      boolean adaGambar = false;
      for (Adegan a : sc) if (a.gambar != null) adaGambar = true;
      if (!adaGambar) throw new Exception("Belum ada gambar. Buat gambar dulu.");
    }
    simpanProyek(ctx, p, st);
    File dir = dirTemp(ctx);

    // ---- suara narasi
    for (Adegan a : sc) a.pcm = null;
    if (st.narasi) synthAll(ctx, sc, st, dir, cb);
    cek();
    float total = 0;
    for (Adegan a : sc) {
      boolean dlg = "cerita3d".equals(st.gaya) || toon;
      if (a.pcm != null && a.pcm.length > 0) a.nat = dlg ? Math.max(1.6f, a.pcm.length / (float) SR + 0.45f) : Math.max(3.5f, a.pcm.length / (float) SR + 1.0f);
      else a.nat = dlg ? Math.min(6f, Math.max(1.8f, 0.9f + a.narasi.length() * 0.055f)) : Math.min(9f, Math.max(3.5f, 1.8f + a.narasi.length() * 0.06f));
      a.env = a.pcm != null ? amplop(a.pcm) : null;
      a.dur = a.nat;
      a.start = total;
      total += a.dur;
    }

    // ---- Animasi 3D: dunia dibangun sekarang (durasi dan amplop suara sudah diketahui); suasana otomatis dari lokasi
    Toon3D.Dunia dunia3d = null;
    if (toon) {
      dunia3d = bangunDunia3D(p, st);
      for (Adegan a : sc) {
        if (a.suasana != null && !a.suasana.isEmpty()) continue;
        String lok = urai3D(a.prompt).get("lokasi");
        if (lok == null) continue;
        switch (lok) {
          case "warung": case "pasar": case "kampus": a.suasana = "keramaian"; break;
          case "jalan": a.suasana = "kota"; break;
          case "taman": a.suasana = "hutan"; break;
          default: break;
        }
      }
    }

    // ---- audio AAC: narasi + ambient + musik
    List<Chunk> audio = null;
    MediaFormat audioFormat = null;
    boolean adaSuara = false;
    for (Adegan a : sc) if (a.pcm != null) adaSuara = true;
    if (adaSuara || st.musik || st.ambien || toon) {
      cb.onProgress(62, "Memproses audio...");
      int n = (int) Math.round(Math.round(total * st.fps) / (double) st.fps * SR);   // sama persis dengan jumlah frame video
      float[] bed = st.musik ? musikPad(n, st.musikVol) : new float[n];
      if (st.ambien) {
        float[] amb = ambienMix(sc, n, st.ambienVol);
        for (int j = 0; j < n; j++) bed[j] += amb[j];
      }
      if (dunia3d != null) {
        float[] fx = efek3D(dunia3d.kejadian(), n);
        for (int j = 0; j < n; j++) bed[j] += fx[j];
      }
      short[] mix = new short[n];
      for (int j = 0; j < n; j++) mix[j] = clip16((int) (Math.max(-1f, Math.min(1f, bed[j])) * 32767f));
      for (Adegan a : sc) {
        if (a.pcm == null) continue;
        int off = (int) (a.start * SR) + SR / 8;
        for (int j = 0; j < a.pcm.length && off + j < n; j++) mix[off + j] = clip16(mix[off + j] + Math.round(a.pcm[j] * st.dialogVol));
        a.pcm = null;
      }
      AudioResult ar = encodeAudio(mix);
      audio = ar.chunks;
      audioFormat = ar.format;
    }
    cek();

    // ---- video
    duniaAktif = dunia3d;
    try {
      encodeVideo(sc, total, st, audio, audioFormat, out, cb, p.judul, p.penutup);
    } finally {
      duniaAktif = null;
    }
    cb.onProgress(100, "Selesai");
    return total;
  }

  /** Kekerasan suara per 1/30 detik, 0..1, dihaluskan: dipakai untuk denyut kamera saat tokoh bicara. */
  private static float[] amplop(short[] pcm) {
    int per = SR / 30, n = pcm.length / per + 1;
    float[] e = new float[n];
    float mx = 1e-6f;
    for (int i = 0; i < n; i++) {
      int a = i * per, b = Math.min(pcm.length, a + per);
      double sum = 0;
      for (int j = a; j < b; j++) sum += (double) pcm[j] * pcm[j];
      e[i] = (float) Math.sqrt(sum / Math.max(1, b - a));
      if (e[i] > mx) mx = e[i];
    }
    for (int i = 0; i < n; i++) {
      e[i] /= mx;
      if (i > 0) e[i] = 0.6f * e[i - 1] + 0.4f * e[i];
    }
    return e;
  }

  /** Adegan tanpa gambar memakai gambar adegan terdekat supaya video tetap utuh. */
  private static void isiGambarKosong(List<Adegan> sc) {
    for (int i = 0; i < sc.size(); i++) {
      if (sc.get(i).gambar != null && sc.get(i).gambar.exists()) continue;
      sc.get(i).gambar = null;
      for (int d = 1; d < sc.size() && sc.get(i).gambar == null; d++) {
        if (i - d >= 0 && sc.get(i - d).gambar != null && sc.get(i - d).gambar.exists()) sc.get(i).gambar = sc.get(i - d).gambar;
        else if (i + d < sc.size() && sc.get(i + d).gambar != null && sc.get(i + d).gambar.exists()) sc.get(i).gambar = sc.get(i + d).gambar;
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

  private static String genreArahan(String g) {
    if ("edukasi".equals(g)) return "Genre EDUKASI: jelaskan langkah demi langkah dengan bahasa sederhana, fakta jelas, nada ramah seperti guru yang menarik.";
    if ("cerita".equals(g)) return "Genre CERITA PENDEK: alur bercerita dengan tokoh, konflik kecil, dan akhir yang berkesan; nada naratif dan emosional.";
    if ("promosi".equals(g)) return "Genre PROMOSI PRODUK: nada persuasif dan positif, tonjolkan manfaat nyata, tutup dengan ajakan bertindak yang jelas. Jangan mengarang klaim palsu.";
    if ("berita".equals(g)) return "Genre BERITA SINGKAT: nada netral dan lugas ala pembaca berita, urutan 5W1H, tanpa opini.";
    if ("motivasi".equals(g)) return "Genre MOTIVASI: nada hangat dan membangkitkan semangat, kalimat pendek yang kuat, tutup dengan pesan yang mengena.";
    if ("fakta".equals(g)) return "Genre FAKTA UNIK: tiap adegan satu fakta yang mengejutkan dan benar, buka dengan kalimat pemancing rasa penasaran, nada antusias. Jangan mengarang angka atau klaim yang tidak pasti; kalau ragu, pakai ungkapan umum.";
    if ("tips".equals(g)) return "Genre TIPS CEPAT: tiap adegan satu tips praktis yang bisa langsung dicoba, kalimat sangat singkat dan jelas, pembuka langsung ke manfaat, tutup dengan ajakan menyimpan atau mencoba.";
    if ("sejarah".equals(g)) return "Genre KISAH SEJARAH: urutkan kejadian secara kronologis, sebut tokoh dan tempat seperlunya, nada bercerita yang tenang dan berwibawa. Jangan mengarang tanggal atau peristiwa; kalau tidak yakin, gunakan penjelasan umum.";
    return "";
  }

  private static Proyek tulisNaskah(String input, Settings st) throws Exception {
    if ("cerita3d".equals(st.gaya)) return tulisNaskahDialog(input, st);
    if ("animasi3d".equals(st.gaya)) return tulisNaskah3D(input, st);
    int target = st.durSec > 0 ? Math.max(4, Math.min(20, Math.round(st.durSec / 6f))) : 0;
    StringBuilder sys = new StringBuilder();
    sys.append("Kamu sutradara video pendek bergaya generator video AI: tiap adegan = satu gambar sinematik + satu narasi suara. ");
    sys.append("Balas HANYA JSON valid tanpa markdown dengan bentuk: ");
    sys.append("{\"judul\":\"...\",\"penutup\":\"...\",\"tokoh\":\"deskripsi singkat tokoh utama dalam bahasa Inggris (usia, rambut, pakaian, ciri), kosong jika tidak ada tokoh\",");
    sys.append("\"visual\":\"satu kalimat arahan visual yang SAMA untuk semua adegan, bahasa Inggris: palet warna, jenis cahaya, lensa, suasana, era dan tempat\",");
    sys.append("\"scenes\":[{\"narasi\":\"...\",\"emosi\":\"...\",\"gerak\":\"...\",\"tempo\":\"...\",\"suasana\":\"...\",\"prompt\":\"...\"}]}. ");
    sys.append("ATURAN judul: judul pendek yang menarik, bahasa Indonesia, maksimal 6 kata. ");
    sys.append("ATURAN penutup: kalimat penutup atau ajakan pendek, bahasa Indonesia, maksimal 8 kata. ");
    sys.append("ATURAN narasi: bahasa Indonesia yang natural untuk dibacakan, 1-2 kalimat, maksimal 150 karakter, tanpa emoji, tanpa tanda kurung. ");
    sys.append("ATURAN emosi: 3-8 kata bahasa Inggris tentang cara narator mengucapkan adegan itu, berbeda tiap adegan sesuai isi (contoh: warm and curious, excited and fast, soft and nostalgic, serious and slow, joyful, awed whisper). ");
    sys.append("ATURAN gerak (gerak kamera pada gambar), pilih satu: zoom_in (pembuka atau penekanan), zoom_out (hasil atau kesimpulan), pan_kiri atau pan_kanan (pemandangan luas, perjalanan), naik (langit, bangunan tinggi, harapan), turun (detail di bawah, fokus pada sesuatu). Variasikan antar adegan sesuai isi. ");
    sys.append("ATURAN tempo gerak: tenang, sedang, atau cepat, sesuai suasana adegan. ");
    sys.append("ATURAN suasana (suara latar tipis), pilih satu: hujan, ombak, angin, hutan, malam, kota, keramaian, atau hening. Pilih selain hening HANYA jika cocok dengan tempat dan waktu di adegan; jika ragu pilih hening. ");
    sys.append("ATURAN prompt: bahasa Inggris, satu foto konkret yang MENGGAMBARKAN PERSIS isi narasi adegan itu: subjek, aksi, lokasi, waktu, cahaya, sudut kamera. ");
    sys.append("Setiap prompt harus berdiri sendiri: ulangi deskripsi tokoh utama (dari field tokoh) dan lokasi yang sama agar konsisten antar adegan. ");
    sys.append("Dilarang ada teks, huruf, logo, atau layar ponsel/aplikasi di gambar kecuali topik memang tentang itu. ");
    sys.append("Isi gambar tidak boleh keluar dari topik dan cerita; jangan menambah benda yang tidak disebut cerita. ");
    String ga = genreArahan(st.genre);
    if (!ga.isEmpty()) sys.append(ga);
    String user;
    if (st.rapikanAi) {
      user = "Topik atau alur dari pengguna:\n" + input + "\n\n"
          + (target > 0 ? "Buat TEPAT " + target + " adegan." : "Jika jumlah adegan tidak disebut, buat 6 sampai 8 adegan.")
          + " Susun: pembuka yang menarik, isi yang berurutan, penutup. Baris berawalan 'Contoh' adalah adegan contoh.";
    } else {
      user = "Pengguna menulis alur sendiri, satu baris = satu adegan. Pakai tiap baris sebagai narasi PERSIS (boleh perbaiki ejaan saja). "
          + "Jangan menambah atau mengurangi adegan. Buat prompt gambar dan field lain untuk tiap baris.\n\n" + input;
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
    Proyek pr = new Proyek();
    pr.judul = j.optString("judul", "").trim();
    pr.penutup = j.optString("penutup", "").trim();
    String tokoh = j.optString("tokoh", "").trim();
    String visual = j.optString("visual", "").trim();
    JSONArray arr = j.getJSONArray("scenes");
    List<String> gerakOk = Arrays.asList(GERAK), suasanaOk = Arrays.asList(SUASANA);
    for (int i = 0; i < arr.length() && i < 30; i++) {
      JSONObject o = arr.getJSONObject(i);
      Adegan a = new Adegan();
      a.narasi = o.optString("narasi", "").trim();
      a.emosi = o.optString("emosi", "").trim();
      String p = o.optString("prompt", "").trim();
      if (a.narasi.isEmpty() || p.isEmpty()) continue;
      if (!tokoh.isEmpty() && !p.toLowerCase(Locale.ROOT).contains(tokoh.toLowerCase(Locale.ROOT).substring(0, Math.min(12, tokoh.length())))) p = tokoh + ". " + p;
      if (!visual.isEmpty() && !p.contains(visual)) p = p + ". Consistent look across all shots: " + visual;
      a.prompt = p;
      String g = o.optString("gerak", "").trim().toLowerCase(Locale.ROOT);
      a.gerak = gerakOk.contains(g) ? g : "auto";
      String t = o.optString("tempo", "").trim().toLowerCase(Locale.ROOT);
      a.tempo = ("tenang".equals(t) || "cepat".equals(t)) ? t : "sedang";
      String su = o.optString("suasana", "").trim().toLowerCase(Locale.ROOT);
      a.suasana = suasanaOk.contains(su) ? su : "";
      pr.adegan.add(a);
    }
    return pr;
  }

  /** Prompt yang dikirim ke pembuat gambar: prompt adegan (boleh disunting) + gaya + rasio. */
  private static String promptAkhir(Settings st, Adegan a) {
    String rasio = st.aspect.equals("16:9") ? "wide 16:9 composition" : st.aspect.equals("1:1") ? "square composition"
        : st.aspect.equals("4:5") ? "portrait 4:5 composition" : "vertical 9:16 composition";
    return a.prompt + ". " + gayaPrompt(st.gaya) + ", " + rasio + ", no text, no watermark, no captions";
  }

  private static String gayaPrompt(String g) {
    if ("cerita3d".equals(g)) return "stylized low-poly 3D animation frame, simple blocky toy-like characters with big rectangular hair and plain expressive faces, matte flat shading, soft overcast daylight, muted earthy color palette, richly detailed set with props and shop signage, everyday Indonesian setting, game cinematic camera";
    if ("dokumenter".equals(g)) return "documentary photography, candid, natural colors, realistic, sharp focus, 35mm";
    if ("lukisan".equals(g)) return "detailed digital painting, realistic proportions, painterly brush strokes, soft cinematic lighting, rich color";
    if ("render3d".equals(g)) return "photorealistic 3D render, physically based materials, global illumination, soft studio lighting, depth of field, high detail";
    if ("diorama3d".equals(g)) return "isometric 3D render, miniature diorama, tilt-shift effect, soft studio lighting, clean detailed model, high detail";
    if ("tanahliat".equals(g)) return "3D render in claymation style, handmade clay texture, soft lighting, stop-motion look, rich color, high detail";
    return "cinematic photorealistic photograph, natural lighting, shallow depth of field, 35mm film look, color graded, ultra detailed";
  }

  // ================================================================ 2. gambar (dengan cache menurut prompt)

  private static String sha1(String s) {
    try {
      byte[] d = MessageDigest.getInstance("SHA-1").digest(s.getBytes("UTF-8"));
      StringBuilder sb = new StringBuilder();
      for (byte b : d) sb.append(String.format("%02x", b));
      return sb.toString();
    } catch (Exception e) {
      return Integer.toHexString(s.hashCode());
    }
  }

  /**
   * Satu gambar. Tanpa paksa: prompt yang sama dengan gambar yang sudah ada di cache dipakai ulang (tanpa kredit).
   * Dengan paksa (ULANGI GAMBAR): selalu minta gambar baru. Melempar Exception jika tetap gagal setelah 3 percobaan.
   */
  private static File buatSatuGambar(String tok, Adegan a, Settings st, File dir, boolean paksa) throws Exception {
    String pa = promptAkhir(st, a);
    String kunci = sha1(pa + (st.seed > 0 ? "|" + st.seed : ""));
    File cache = new File(dir, kunci + ".jpg");
    if (!paksa && cache.exists() && cache.length() > 2000) { cache.setLastModified(System.currentTimeMillis()); return cache; }
    String err = "tidak diketahui";
    for (int percobaan = 0; percobaan < 3 && !batal; percobaan++) {
      try {
        JSONObject body = new JSONObject().put("prompt", pa).put("bahasa", "en").put("steps", 6);
        if (st.seed > 0 && !paksa) body.put("seed", st.seed);
        JSONObject r = new JSONObject(postAuth(URL_GAMBAR, body.toString(), 120000, tok));
        if (r.has("error")) throw new Exception(pesanError(r));
        byte[] jpg = Base64.decode(r.getString("image"), Base64.DEFAULT);
        if (jpg.length < 2000) throw new Exception("Gambar kosong");
        File f = paksa ? new File(dir, kunci + "_" + System.nanoTime() + ".jpg") : cache;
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

  /** Jumlah adegan yang benar-benar butuh permintaan ke server (bukan dari cache). Dipakai untuk perkiraan kredit. */
  public static int perluKredit(Context ctx, List<Adegan> sc, Settings st) {
    if ("animasi3d".equals(st.gaya)) return 0;   // dirender di HP, tanpa gambar AI
    File dir = dirGambar(ctx);
    int n = 0;
    Set<String> sudah = new HashSet<>();
    for (Adegan a : sc) {
      if (a.gambar != null && a.gambar.exists()) continue;
      String k = sha1(promptAkhir(st, a) + (st.seed > 0 ? "|" + st.seed : ""));
      File c = new File(dir, k + ".jpg");
      if (c.exists() && c.length() > 2000) continue;
      if (sudah.add(k)) n++;
    }
    return n;
  }

  private static void buatGambar(final List<Adegan> sc, final Settings st, final File dir, final Callback cb) throws Exception {
    final String tok = token();
    final List<Integer> tugas = new ArrayList<>();
    final java.util.Map<String, Integer> pertama = new java.util.HashMap<>();
    final List<Integer> kembar = new ArrayList<>();        // adegan dengan prompt sama: memakai gambar adegan pertama, tanpa kredit
    for (int i = 0; i < sc.size(); i++) {
      if (sc.get(i).gambar != null && sc.get(i).gambar.exists()) continue;
      String k = sha1(promptAkhir(st, sc.get(i)) + (st.seed > 0 ? "|" + st.seed : ""));
      if (pertama.containsKey(k)) kembar.add(i); else { pertama.put(k, i); tugas.add(i); }
    }
    if (tugas.isEmpty() && kembar.isEmpty()) return;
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
              a.gambar = buatSatuGambar(tok, a, st, dir, false);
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
    for (int i : kembar) sc.get(i).gambar = sc.get(pertama.get(sha1(promptAkhir(st, sc.get(i)) + (st.seed > 0 ? "|" + st.seed : "")))).gambar;
    if (gagal.get() == tugas.size() && !tugas.isEmpty()) {
      throw new Exception("Semua gambar gagal dibuat: " + (galatPertama[0] == null ? "tidak diketahui" : galatPertama[0]));
    }
    if (gagal.get() > 0) {
      throw new Exception(gagal.get() + " gambar gagal (" + galatPertama[0] + "). Tekan BUAT GAMBAR lagi untuk melengkapi atau ULANGI GAMBAR pada adegan itu.");
    }
  }

  // ================================================================ suara suasana (ambient) buatan kode

  /** Campuran suara suasana semua adegan (tipis), dengan fade 0,5 detik di tepi tiap adegan. */
  private static float[] ambienMix(List<Adegan> sc, int n, float vol) {
    float[] o = new float[n];
    Random rnd = new Random(7);
    List<String> ok = Arrays.asList(SUASANA);
    int fade = SR / 2;
    for (Adegan a : sc) {
      if (a.suasana == null || !ok.contains(a.suasana)) continue;
      int s0 = Math.max(0, (int) ((a.start - 0.5f) * SR)), s1 = Math.min(n, (int) ((a.start + a.dur + 0.5f) * SR));
      int len = s1 - s0;
      if (len <= 0) continue;
      float[] g = ambienGenerasi(a.suasana, len, rnd);
      for (int j = 0; j < len; j++) {
        float f = 1f;
        if (j < fade) f = j / (float) fade; else if (len - j < fade) f = (len - j) / (float) fade;
        o[s0 + j] += g[j] * f * vol;
      }
    }
    return o;
  }

  private static void norm(float[] g, float puncak) {
    float m = 1e-6f;
    for (float v : g) m = Math.max(m, Math.abs(v));
    float k = puncak / m;
    for (int i = 0; i < g.length; i++) g[i] *= k;
  }

  private static float[] ambienGenerasi(String tipe, int len, Random r) {
    float[] g = new float[len];
    final double DUA_PI = 2 * Math.PI;
    switch (tipe) {
      case "hujan": {
        float lp = 0;
        for (int i = 0; i < len; i++) {
          float w = r.nextFloat() * 2 - 1;
          lp += (w - lp) * 0.35f;
          g[i] = (w - lp) * 0.9f;
          if (r.nextInt(900) == 0) g[i] += (r.nextFloat() - 0.5f) * 1.2f;   // tetes sesekali
        }
        break;
      }
      case "ombak": {
        float b = 0;
        for (int i = 0; i < len; i++) {
          b = b * 0.997f + (r.nextFloat() * 2 - 1) * 0.03f;
          float m = (float) Math.pow(0.5 + 0.5 * Math.sin(DUA_PI * i / (SR * 9.0)), 1.6);
          g[i] = b * (0.25f + 0.75f * m);
        }
        break;
      }
      case "angin": {
        float l = 0;
        for (int i = 0; i < len; i++) {
          float t = i / (float) SR;
          l += ((r.nextFloat() * 2 - 1) - l) * 0.03f;
          float m = 0.55f + 0.45f * (float) (Math.sin(DUA_PI * 0.17 * t) * Math.sin(DUA_PI * 0.41 * t + 1));
          g[i] = l * m;
        }
        break;
      }
      case "hutan": {
        float l = 0;
        for (int i = 0; i < len; i++) {            // angin tipis
          l += ((r.nextFloat() * 2 - 1) - l) * 0.03f;
          g[i] = l * 0.35f;
        }
        int pos = (int) (SR * (0.4 + r.nextFloat()));
        while (pos < len) {                        // kicau burung: 1-3 nada menyapu naik atau turun
          int kali = 1 + r.nextInt(3);
          float f0 = 2200 + r.nextInt(1500);
          boolean naik = r.nextBoolean();
          int p = pos;
          for (int k = 0; k < kali; k++) {
            int d = (int) (SR * (0.08 + r.nextFloat() * 0.12));
            double ph = 0;
            for (int s = 0; s < d && p + s < len; s++) {
              float t = s / (float) d;
              double f = f0 + (naik ? 1 : -1) * 900 * t;
              ph += DUA_PI * f / SR;
              g[p + s] += 0.5f * (float) (Math.sin(ph) * Math.sin(Math.PI * t));
            }
            p += d + (int) (SR * 0.09);
          }
          pos += (int) (SR * (0.9 + r.nextFloat() * 2.8));
        }
        break;
      }
      case "malam": {
        float l = 0;
        double ph1 = 0, ph2 = 0;
        for (int i = 0; i < len; i++) {            // jangkrik: 3 denyut cepat per kelompok, dua "ekor" berbeda
          float t = i / (float) SR;
          l += ((r.nextFloat() * 2 - 1) - l) * 0.02f;
          float gp1 = t % 0.38f, gp2 = (t + 0.11f) % 0.43f;
          float e1 = gp1 < 0.12f && (gp1 % 0.04f) < 0.022f ? 1f : 0f;
          float e2 = gp2 < 0.12f && (gp2 % 0.04f) < 0.022f ? 1f : 0f;
          ph1 += DUA_PI * 4200 / SR;
          ph2 += DUA_PI * 4550 / SR;
          g[i] = l * 0.5f + 0.3f * (float) (Math.sin(ph1) * e1) + 0.22f * (float) (Math.sin(ph2) * e2);
        }
        break;
      }
      case "kota": {
        float b = 0, w2 = 0;
        int next = (int) (SR * (1 + r.nextInt(4)));
        int akhirLewat = -1, mulaiLewat = 0;
        for (int i = 0; i < len; i++) {
          b = b * 0.998f + (r.nextFloat() * 2 - 1) * 0.02f;
          float v = b;
          if (i >= next && akhirLewat < 0) { mulaiLewat = i; akhirLewat = i + (int) (SR * 3.2); }
          if (akhirLewat > 0) {                    // kendaraan lewat: desir tengah yang naik lalu turun
            float t = (i - mulaiLewat) / (float) (akhirLewat - mulaiLewat);
            w2 += ((r.nextFloat() * 2 - 1) - w2) * 0.12f;
            v += w2 * (float) Math.sin(Math.PI * t) * 0.9f;
            if (i >= akhirLewat) { akhirLewat = -1; next = i + (int) (SR * (4 + r.nextInt(8))); }
          }
          g[i] = v;
        }
        break;
      }
      default: {                                   // keramaian: gumam beberapa "suara" tanpa kata + denting sesekali
        int V = 7;
        float[] a1 = new float[V], a2 = new float[V], env = new float[V], tgt = new float[V];
        int[] sisa = new int[V];
        for (int i = 0; i < len; i++) {
          float sum = 0;
          for (int v = 0; v < V; v++) {
            if (sisa[v] <= 0) { tgt[v] = r.nextFloat() < 0.25f ? 0.05f : 0.3f + r.nextFloat() * 0.7f; sisa[v] = (int) (SR * (0.12 + r.nextFloat() * 0.18)); }
            sisa[v]--;
            env[v] += (tgt[v] - env[v]) * 0.0008f;
            float w = r.nextFloat() * 2 - 1;
            float kc = 0.05f + 0.012f * v;         // tiap suara punya pita sedikit berbeda
            a1[v] += (w - a1[v]) * kc;
            a2[v] += (a1[v] - a2[v]) * kc * 1.6f;
            sum += (a1[v] - a2[v]) * env[v];
          }
          g[i] = sum;
          if (r.nextInt(14000) == 0) g[i] += (r.nextFloat() - 0.5f) * 3f;   // denting piring atau barang
        }
        break;
      }
    }
    norm(g, 0.9f);
    return g;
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

  static final String[] SUARA_GEMINI = {"Zephyr", "Puck", "Charon", "Kore", "Fenrir", "Leda", "Orus", "Aoede", "Callirrhoe", "Autonoe", "Enceladus", "Iapetus", "Umbriel", "Algieba", "Despina", "Erinome", "Algenib", "Rasalgethi", "Laomedeia", "Achernar", "Alnilam", "Schedar", "Gacrux", "Pulcherrima", "Achird", "Zubenelgenubi", "Vindemiatrix", "Sadachbia", "Sadaltager", "Sulafat"};
  static final String[] POOL_PRIA = {"Charon", "Fenrir", "Orus", "Iapetus", "Algieba", "Alnilam"};
  static final String[] POOL_WANITA = {"Aoede", "Kore", "Leda", "Callirrhoe", "Despina", "Sulafat"};
  private static String namaSuara(String v) {
    if (v != null) for (String n : SUARA_GEMINI) if (n.equals(v)) return n;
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

  /** Ubah nada dengan membaca ulang sampel lebih cepat/lambat (durasi ikut berubah). faktor > 1 = lebih tinggi. */
  static short[] ubahNada(short[] x, float faktor) {
    if (x == null || Math.abs(faktor - 1f) < 0.01f) return x;
    int n = (int) (x.length / faktor);
    short[] o = new short[n];
    for (int i = 0; i < n; i++) {
      float pos = i * faktor;
      int i0 = (int) pos;
      float f = pos - i0;
      short a = x[Math.min(x.length - 1, i0)], b = x[Math.min(x.length - 1, i0 + 1)];
      o[i] = (short) (a + (b - a) * f);
    }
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
    for (Adegan a : sc) {
      if (a.suaraFile != null && a.suaraFile.exists()) {
        try { a.pcm = ubahNada(wavTo44k(a.suaraFile), a.nada); } catch (Exception e) { a.pcm = null; }
      }
    }
    int gagalAi = 0;
    String galat = null;
    // NovaVoice dipilih di Pengaturan: jangan lewat Gemini sama sekali.
    final boolean nova = NovaSuara.dipilih(ctx);
    if (st.suaraAi && !nova) {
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
                try { a.pcm = geminiTts(tok, a.narasi, a.emosi, a.suara == null || a.suara.isEmpty() ? st.voice : a.suara); err = null; }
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
      cb.onProgress(60, nova ? "Membuat suara NovaVoice..." : st.suaraAi ? "Suara AI gagal (" + galat + "), memakai suara bawaan HP..." : "Membuat suara narasi...");
      synthBawaan(ctx, sc, st, dir, cb);
    }
  }

  private static void synthBawaan(Context ctx, List<Adegan> sc, Settings st, File dir, Callback cb) throws Exception {
    final CountDownLatch ready = new CountDownLatch(1);
    final boolean[] ok = {false};
    final TextToSpeech[] holder = new TextToSpeech[1];
    holder[0] = new TextToSpeech(ctx.getApplicationContext(), s -> { ok[0] = s == TextToSpeech.SUCCESS; ready.countDown(); }, NovaSuara.dipilih(ctx) ? NovaSuara.PAKET : null);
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
        NovaSuara.stabilkan(tts, ctx);
        int r = tts.synthesizeToFile(sc.get(i).narasi, NovaSuara.param(ctx), f, "s" + i);
        if (r == TextToSpeech.SUCCESS) {
          done[0].await(NovaSuara.dipilih(ctx) ? 180 : 30, TimeUnit.SECONDS);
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

  static short[] wavTo44k(File f) throws Exception {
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
                                  File out, Callback cb, String judul, String penutup) throws Exception {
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
    pt.judul = judul == null ? "" : judul;
    pt.penutup = penutup == null ? "" : penutup;
    pt.kartu = q.kartuJudul;
    pt.debu = q.debu;
    if ("cerita3d".equals(q.gaya)) { pt.dialog = true; pt.XF = 0f; pt.kartu = false; }
    if ("animasi3d".equals(q.gaya) && duniaAktif != null) { pt.dialog = true; pt.XF = 0f; pt.kartu = false; pt.toon = duniaAktif; pt.debu = false; }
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

  /**
   * Menggambar satu frame: gambar adegan + gerak kamera (sesuai pilihan AI per adegan) + crossfade + vinyet
   * + kartu judul/penutup + subtitel sorot kata + fade awal/akhir.
   */
  private static class Painter {
    Toon3D.Dunia toon;                     // bila ada: latar 3D dirender langsung (bukan gambar AI)
    float XF = 0.6f;                       // lama crossfade antar adegan (detik); 0 = potongan keras (Cerita 3D)
    boolean dialog = false;                // gaya Cerita 3D: label tokoh, subtitel tebal bergaris tepi, denyut kamera
    static final float KARTU = 2.6f;       // lama kartu judul dan kartu penutup (detik)
    static final int KUNING = 0xFFFFD54F;
    final int W, H;
    final boolean subtitle;
    String judul = "", penutup = "";
    boolean kartu = false;
    final Paint pImg = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG | Paint.DITHER_FLAG);
    final Paint pFill = new Paint();
    final TextPaint tp = new TextPaint(Paint.ANTI_ALIAS_FLAG);
    final TextPaint tpJudul = new TextPaint(Paint.ANTI_ALIAS_FLAG);
    final TextPaint tpPenutup = new TextPaint(Paint.ANTI_ALIAS_FLAG);
    final Matrix m = new Matrix();
    final Paint pDot = new Paint(Paint.ANTI_ALIAS_FLAG);
    boolean debu = true;
    final Paint pGrad = new Paint();
    final Paint pVig = new Paint();
    // cache bitmap: hanya 2 gambar sekaligus di memori
    final File[] kunci = new File[2];
    final Bitmap[] bmp = new Bitmap[2];
    int slot = 0;

    Painter(int w, int h, boolean sub) {
      W = w; H = h; subtitle = sub;
      float s = Math.min(W, H);
      tp.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
      tp.setTextSize(s * 0.052f);
      tp.setShadowLayer(s * 0.012f, 0, s * 0.004f, 0xCC000000);
      tpJudul.setColor(0xFFFFFFFF);
      tpJudul.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
      tpJudul.setTextSize(s * 0.092f);
      tpJudul.setShadowLayer(s * 0.016f, 0, s * 0.006f, 0xDD000000);
      tpPenutup.setColor(0xFFFFFFFF);
      tpPenutup.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
      tpPenutup.setTextSize(s * 0.070f);
      tpPenutup.setShadowLayer(s * 0.014f, 0, s * 0.005f, 0xDD000000);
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

    /** Gambar satu adegan penuh dengan gerak kamera pilihan AI; prog 0..1 dalam adegan. */
    void gambarAdegan(Canvas c, Adegan a, int k, float prog, int alpha) {
      Bitmap b = muat(a.gambar);
      if (b == null) {
        pFill.setColor(0xFF10131F);
        pFill.setAlpha(alpha);
        c.drawRect(0, 0, W, H, pFill);
        return;
      }
      float e = ease(prog);
      float amp = "cepat".equals(a.tempo) ? 0.22f : "tenang".equals(a.tempo) ? 0.08f : 0.14f;
      String g = (a.gerak == null || "auto".equals(a.gerak)) ? GERAK[k % 4] : a.gerak;
      float zoom, panX = 0f, panY = 0f;      // pan -1..1
      float zPan = 1.15f + amp * 0.3f;
      switch (g) {
        case "zoom_out":  zoom = 1.04f + amp * (1f - e); break;
        case "pan_kanan": zoom = zPan; panX = 0.85f - 1.7f * e; panY = -0.1f; break;   // kamera bergerak ke kanan
        case "pan_kiri":  zoom = zPan; panX = -0.85f + 1.7f * e; panY = 0.1f; break;   // kamera bergerak ke kiri
        case "naik":      zoom = zPan; panY = -0.85f + 1.7f * e; break;                 // kamera miring ke atas
        case "turun":     zoom = zPan; panY = 0.85f - 1.7f * e; break;                  // kamera miring ke bawah
        default:          zoom = 1.04f + amp * e; break;                                // zoom_in
      }
      if (dialog && a.env != null) {      // kamera berdenyut halus mengikuti suara tokoh
        int ix = (int) ((prog * a.dur - 0.125f) * 30f);
        if (ix >= 0 && ix < a.env.length) zoom *= 1f + 0.022f * a.env[ix];
      }
      float iw = b.getWidth(), ih = b.getHeight();
      float s = Math.max(W / iw, H / ih) * zoom;
      float ox = (iw * s - W) / 2f, oy = (ih * s - H) / 2f;
      float sw = (float) Math.sin(prog * 9.4f + k), sv = (float) Math.cos(prog * 7.1f + k * 2f);   // goyang tangan sangat halus
      float tx = -ox + panX * ox * 0.9f + sw * W * 0.003f, ty = -oy + panY * oy * 0.9f + sv * H * 0.0025f;
      m.reset();
      m.postScale(s, s);
      m.postTranslate(tx, ty);
      pImg.setAlpha(alpha);
      c.drawBitmap(b, m, pImg);
    }

    /** Butiran debu bercahaya yang melayang pelan supaya gambar diam terasa hidup. */
    void debuCahaya(Canvas c, float t) {
      float s = Math.min(W, H);
      for (int i = 0; i < 22; i++) {
        float seed = i * 37.1f;
        float x = (seed * 0.137f + t * (0.012f + 0.004f * (i % 5))) % 1f;
        float y = (seed * 0.291f - t * (0.02f + 0.006f * (i % 4))) % 1f;
        if (y < 0) y += 1f;
        float tw = 0.5f + 0.5f * (float) Math.sin(t * 1.3f + seed);
        pDot.setColor(0xFFFFF4D6);
        pDot.setAlpha((int) (26 + 60 * tw));
        c.drawCircle(x * W + (float) Math.sin(t * 0.7f + seed) * s * 0.01f, y * H, s * (0.004f + 0.0035f * (i % 4)), pDot);
      }
    }

    void frame(Canvas c, List<Adegan> sc, int idx, float t, float total) {
      Adegan a = sc.get(idx);
      float ts = t - a.start;
      c.drawColor(0xFF000000);
      if (toon != null) gambarToon(c, toon.frame(t, W, H));
      else gambarAdegan(c, a, idx, ts / a.dur, 255);
      // crossfade ke adegan berikutnya di akhir adegan ini
      if (toon == null && idx + 1 < sc.size()) {
        float sisa = a.dur - ts;
        if (XF > 0f && sisa < XF) {
          float al = 1f - sisa / XF;
          gambarAdegan(c, sc.get(idx + 1), idx + 1, 0f, (int) (255 * ease(al)));
        }
      }
      if (debu) debuCahaya(c, t);
      // vinyet + gradasi bawah untuk subtitel
      c.drawRect(0, 0, W, H, pVig);
      if (subtitle && !dialog) c.drawRect(0, 0, W, H, pGrad);
      if (kartu && !judul.isEmpty() && t < KARTU) kartuTeks(c, judul, tpJudul, H * 0.30f, t, true);
      if (kartu && !penutup.isEmpty() && total - t < KARTU && total > KARTU * 1.5f) kartuTeks(c, penutup, tpPenutup, H * 0.40f, KARTU - (total - t), false);
      if (subtitle) { if (dialog) subDialog(c, a, ts); else subtitel(c, a, ts); }
      // fade dari/ke hitam
      float fade = 1f;
      if (t < 0.5f && toon == null) fade = t / 0.5f;   // animasi 3D langsung tampil: tanpa frame hitam di awal
      if (total - t < 0.8f) fade = Math.min(fade, (total - t) / 0.8f);
      if (fade < 1f) {
        pFill.setColor(0xFF000000);
        pFill.setAlpha((int) (255 * (1f - Math.max(0f, fade))));
        c.drawRect(0, 0, W, H, pFill);
      }
    }

    final Path toonPath = new Path();
    final Paint toonPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    final TextPaint toonTeks = new TextPaint(Paint.ANTI_ALIAS_FLAG);

    /** Gambar hasil mesin 3D: langit, latar, lalu grup yang sudah terurut. */
    void gambarToon(Canvas c, Toon3D.Frame f) {
      toonPaint.setShader(new LinearGradient(0, 0, 0, H, 0xFF000000 | f.langitAtas, 0xFF000000 | f.langitBawah, Shader.TileMode.CLAMP));
      toonPaint.setStyle(Paint.Style.FILL);
      c.drawRect(0, 0, W, H, toonPaint);
      toonPaint.setShader(null);
      for (Toon3D.Poly p : f.latar) toonPoly(c, p);
      for (Toon3D.Grup g : f.grup) for (Toon3D.Poly p : g.poly) toonPoly(c, p);
    }

    void toonPoly(Canvas c, Toon3D.Poly p) {
      toonPath.reset();
      float mnx = 1e9f, mxx = -1e9f, mny = 1e9f, mxy = -1e9f;
      for (int i = 0; i < p.n; i++) {
        if (i == 0) toonPath.moveTo(p.x[i], p.y[i]); else toonPath.lineTo(p.x[i], p.y[i]);
        mnx = Math.min(mnx, p.x[i]); mxx = Math.max(mxx, p.x[i]); mny = Math.min(mny, p.y[i]); mxy = Math.max(mxy, p.y[i]);
      }
      toonPath.close();
      if (p.teks != null) {
        float lebar = mxx - mnx, tinggi = mxy - mny;
        if (lebar < 6f || tinggi < 4f) return;
        toonTeks.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
        toonTeks.setColor(0xFF000000 | p.warnaTeks);
        float ukuran = tinggi * 0.5f;
        toonTeks.setTextSize(ukuran);
        float w = toonTeks.measureText(p.teks);
        if (w > lebar * 0.95f) { ukuran *= lebar * 0.95f / w; toonTeks.setTextSize(ukuran); w = toonTeks.measureText(p.teks); }
        c.drawText(p.teks, (mnx + mxx) / 2f - w / 2f, (mny + mxy) / 2f + ukuran * 0.35f, toonTeks);
        return;
      }
      toonPaint.setStyle(Paint.Style.FILL);
      toonPaint.setColor(0xFF000000 | p.isi);
      toonPaint.setAlpha((int) (255 * Math.max(0f, Math.min(1f, p.alpha))));
      c.drawPath(toonPath, toonPaint);
      if (p.garis >= 0 && p.alpha >= 0.99f) {
        toonPaint.setStyle(Paint.Style.STROKE);
        toonPaint.setStrokeWidth(p.tebalGaris);
        toonPaint.setStrokeJoin(Paint.Join.ROUND);
        toonPaint.setColor(0xFF000000 | p.garis);
        c.drawPath(toonPath, toonPaint);
      }
    }

    /** Kartu teks besar di atas gambar: meredupkan latar, teks masuk halus, garis aksen di bawahnya. */
    void kartuTeks(Canvas c, String teks, TextPaint paint, float yTengah, float tt, boolean keluar) {
      float a = Math.min(1f, tt / 0.5f);
      if (keluar) a = Math.min(a, Math.max(0f, (KARTU - tt) / 0.6f));
      a = ease(a);
      if (a <= 0f) return;
      pFill.setColor(0xFF000000);
      pFill.setAlpha((int) (110 * a));
      c.drawRect(0, 0, W, H, pFill);
      int lebar = (int) (W * 0.82f);
      paint.setAlpha((int) (255 * a));
      StaticLayout lay = StaticLayout.Builder.obtain(teks, 0, teks.length(), paint, lebar)
          .setAlignment(Layout.Alignment.ALIGN_CENTER).setLineSpacing(0f, 1.05f).build();
      float naik = (1f - a) * H * 0.02f;     // sedikit bergerak naik saat muncul
      c.save();
      c.translate((W - lebar) / 2f, yTengah - lay.getHeight() / 2f + naik);
      lay.draw(c);
      c.restore();
      pFill.setColor(KUNING);
      pFill.setAlpha((int) (255 * a));
      float lw = W * 0.18f, ly = yTengah + lay.getHeight() / 2f + H * 0.012f + naik;
      c.drawRect((W - lw) / 2f, ly, (W + lw) / 2f, ly + Math.max(3f, H * 0.004f), pFill);
    }

    /** Subtitel per potongan frasa (maks. 6 kata). Kata yang sedang/ sudah diucapkan berwarna kuning (sorot kata). */
    final TextPaint tpTepi = new TextPaint(Paint.ANTI_ALIAS_FLAG);
    final TextPaint tpIsi = new TextPaint(Paint.ANTI_ALIAS_FLAG);
    final TextPaint tpLabel = new TextPaint(Paint.ANTI_ALIAS_FLAG);
    final Paint pChip = new Paint(Paint.ANTI_ALIAS_FLAG);
    static final int[] WARNA_TOKOH = {0xFF7C5CFF, 0xFFFFC83D, 0xFF2EC4B6, 0xFFFF6B8A, 0xFF4F8CFF, 0xFF8BD450};

    /** Subtitel gaya animasi TikTok: label nama tokoh di atas, kalimat kapital tebal bergaris tepi di tengah bawah. */
    void subDialog(Canvas c, Adegan a, float ts) {
      if (a.narasi == null || a.narasi.trim().isEmpty()) return;
      float al = Math.min(1f, ts / 0.08f);
      float s = Math.min(W, H);
      Typeface tf = Typeface.create(Typeface.DEFAULT, Typeface.BOLD);
      for (TextPaint t : new TextPaint[]{tpTepi, tpIsi}) { t.setTypeface(tf); t.setTextSize(s * 0.064f); }
      tpTepi.setStyle(Paint.Style.STROKE);
      tpTepi.setStrokeWidth(s * 0.016f);
      tpTepi.setStrokeJoin(Paint.Join.ROUND);
      tpTepi.setColor(0xFF1A1230);
      tpIsi.setStyle(Paint.Style.FILL);
      tpIsi.setColor(0xFFFFFFFF);
      tpTepi.setAlpha((int) (255 * al));
      tpIsi.setAlpha((int) (255 * al));
      String teks = a.narasi.trim().toUpperCase(java.util.Locale.ROOT);
      int lebar = (int) (W * 0.82f);
      StaticLayout lt = StaticLayout.Builder.obtain(teks, 0, teks.length(), tpTepi, lebar).setAlignment(Layout.Alignment.ALIGN_CENTER).setLineSpacing(0f, 1.0f).build();
      StaticLayout li = StaticLayout.Builder.obtain(teks, 0, teks.length(), tpIsi, lebar).setAlignment(Layout.Alignment.ALIGN_CENTER).setLineSpacing(0f, 1.0f).build();
      float y = H * 0.74f - li.getHeight() / 2f;
      c.save();
      c.translate((W - lebar) / 2f, y);
      lt.draw(c);
      li.draw(c);
      c.restore();
      if (a.tokoh != null && !a.tokoh.isEmpty()) {
        tpLabel.setTypeface(tf);
        tpLabel.setTextSize(s * 0.030f);
        tpLabel.setColor(0xFFFFFFFF);
        tpLabel.setAlpha((int) (255 * al));
        String nama = a.tokoh.toUpperCase(java.util.Locale.ROOT);
        float tw = tpLabel.measureText(nama), ph = s * 0.026f, pv = s * 0.012f;
        float cx = W / 2f, top = y - tpLabel.getTextSize() - pv * 2.4f;
        pChip.setColor(WARNA_TOKOH[Math.abs(a.tokoh.toLowerCase(java.util.Locale.ROOT).hashCode()) % WARNA_TOKOH.length]);
        pChip.setAlpha((int) (255 * al));
        c.drawRoundRect(cx - tw / 2f - ph, top, cx + tw / 2f + ph, top + tpLabel.getTextSize() + pv * 2f, s * 0.02f, s * 0.02f, pChip);
        c.drawText(nama, cx - tw / 2f, top + pv + tpLabel.getTextSize() * 0.82f, tpLabel);
      }
    }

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
      float cur = mulai, alpha = 1f, frak = 1f;
      String tampil = pot.get(pot.size() - 1);
      for (String p : pot) {
        float d = (akhir - mulai) * p.length() / tot;
        if (ts < cur + d) {
          tampil = p;
          frak = Math.max(0f, Math.min(1f, (ts - cur) / d));
          alpha = Math.min(1f, (ts - cur) / 0.12f + 0.15f);
          break;
        }
        cur += d;
      }
      if (ts > akhir) alpha = Math.max(0f, 1f - (ts - akhir) / 0.4f);
      if (alpha <= 0f) return;
      // sorot kata: kata ke-i berwarna kuning bila porsi hurufnya sudah dilewati
      String[] kt = tampil.split(" ");
      int jumlah = tampil.length();
      SpannableString ss = new SpannableString(tampil);
      int al = (int) (255 * Math.max(0f, Math.min(1f, alpha))) << 24;
      int pos = 0;
      for (String w : kt) {
        int akhirKata = pos + w.length();
        boolean sudah = (akhirKata / (float) jumlah) <= frak + 0.04f || pos == 0 && frak > 0.02f;
        ss.setSpan(new ForegroundColorSpan(al | (sudah ? (KUNING & 0xFFFFFF) : 0xFFFFFF)), pos, akhirKata, Spannable.SPAN_EXCLUSIVE_EXCLUSIVE);
        pos = akhirKata + 1;
      }
      int lebar = (int) (W * 0.84f);
      StaticLayout lay = StaticLayout.Builder.obtain(ss, 0, ss.length(), tp, lebar)
          .setAlignment(Layout.Alignment.ALIGN_CENTER).setLineSpacing(0f, 1.05f).build();
      c.save();
      c.translate((W - lebar) / 2f, H * 0.90f - lay.getHeight());
      lay.draw(c);
      c.restore();
    }
  }
}
