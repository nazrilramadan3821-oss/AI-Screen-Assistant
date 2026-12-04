package com.nazril.asisten;

import android.content.Context;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;

/**
 * Menyusun naskah video 2D (maks. 30 scene).
 * - Mode topik : pengguna hanya mengetik topik, AI membuat alur lengkap.
 * - Mode alur  : pengguna menulis alur sendiri, AI merapikan + menambah visual.
 * Kalau AI gagal / offline, dipakai penyusun lokal (offline()).
 */
public class VideoScriptAi {

  public static final int MAX_SCENE = 30;
  private static final String MODEL = "gemini-flash-lite-latest";

  public static final List<String> VISUALS = Arrays.asList(
      "phone", "book", "question", "article", "bulb", "star", "check", "heart", "chat", "none");
  // 5 latar polos lama + 5 latar hutan baru (urutan lama jangan diubah)
  public static final List<String> BGS = Arrays.asList(
      "biru", "ungu", "hijau", "oranye", "teal",
      "hutan", "hutan_senja", "hutan_malam", "sungai", "padang", "pulau",
      // 12 latar adegan bergaya kartun cerita (dalam ruangan + luar ruangan)
      "kamar", "dapur", "ruang_tamu", "kelas", "perpustakaan", "klinik",
      "halaman", "ladang", "jalan", "taman", "pasar", "pantai", "desa", "angkasa");
  public static final List<String> FOREST = Arrays.asList("hutan", "hutan_senja", "hutan_malam", "sungai", "padang");
  public static final List<String> ADEGAN = Arrays.asList(
      "kamar", "dapur", "ruang_tamu", "kelas", "perpustakaan", "klinik",
      "halaman", "ladang", "jalan", "taman", "pasar", "pantai", "desa", "angkasa");
  /** 12 ekspresi tokoh manusia. */
  public static final List<String> EXPRS = Arrays.asList(
      "senang", "sedih", "kaget", "bingung", "marah", "takut",
      "malu", "lelah", "ngantuk", "semangat", "mikir", "kepanasan");
  /** 12 teks efek suara yang muncul di dekat tokoh (teks aslinya ada di Video2D). */
  public static final List<String> FXS = Arrays.asList(
      "none", "gerah", "brrr", "wuss", "hah", "terik", "duar", "tok", "zzz", "ting", "hmm", "uhuk", "wow");
  public static final int BG_POLOS = 5;
  public static final List<String> MOODS = Arrays.asList("happy", "think", "wow");
  /** Tokoh pendamping robot. */
  public static final List<String> CHARS = Arrays.asList("none", "rusa", "hantu", "kelinci", "tupai", "beruang");
  /** Aksi tokoh manusia: berjalan, berdiri diam, duduk istirahat, melambai. */
  public static final List<String> AKSI = Arrays.asList("jalan", "diam", "duduk", "lambai");
  /** Suara latar tipis yang bisa dipilih per scene. */
  public static final List<String> SFX = Arrays.asList(
      "kicau", "jangkrik", "angin", "sungai", "daun", "hantu", "katak", "ombak", "camar");

  public static class Scene {
    public String text = "";
    public String kind = "isi";      // pembuka | isi | contoh | penutup
    public String visual = "none";
    public String bg = "biru";
    public String mood = "happy";
    public String chr = "none";      // tokoh pendamping (lihat CHARS)
    public String expr = "senang";   // ekspresi tokoh manusia (lihat EXPRS)
    public String fx = "none";       // teks efek (lihat FXS)
    public String aksi = "";         // aksi tokoh manusia (lihat AKSI); kosong = ditebak dari kalimat
    public List<String> sfx = new ArrayList<>();   // suara latar (lihat SFX), kosong = ikut latar
  }

  // ------------------------------------------------------------------ AI

  public static List<Scene> generate(Context ctx, String input, boolean ownFlow) throws Exception {
    String token = NikoLogin.token();
    if (token.isEmpty()) throw new Exception("Belum masuk dengan Google / tidak ada internet.");

    String system =
        "Kamu penulis naskah video pendek edukatif 2D bergaya kartun untuk aplikasi AI Screen Assistant. "
      + "Balas HANYA JSON valid tanpa markdown dengan bentuk: "
      + "{\"scenes\":[{\"text\":\"...\",\"kind\":\"pembuka|isi|contoh|penutup\",\"visual\":\"...\",\"bg\":\"...\",\"mood\":\"...\"}]}. "
      + "Aturan: maksimal 30 scene. Scene pertama kind pembuka, scene terakhir kind penutup. "
      + "text = satu atau dua kalimat pendek, santai, Bahasa Indonesia, maksimal 90 karakter, enak dibacakan narator, "
      + "tanpa emoji, tanpa markdown, tanpa awalan Contoh:. "
      + "visual pilih satu yang paling cocok dengan isi kalimat: phone (layar HP), book (soal/PR/buku), question (pertanyaan), "
      + "article (artikel/teks panjang), bulb (ide/tips), star (ajakan/selamat), check (selesai/berhasil), heart (suka/ramah), chat (ngobrol/tanya jawab), none. "
      + "bg pilih sesuai suasana cerita: hutan (hutan pagi cerah), hutan_senja (sore), hutan_malam (malam), sungai (dekat air), padang (padang rumput), kamar, dapur, ruang_tamu, kelas, perpustakaan, klinik, halaman, ladang (gersang/kemarau), jalan, taman, pasar, pantai, desa (kampung, sawah, pedesaan), angkasa (luar angkasa, planet, roket, astronot) (latar kartun yang cocok dengan tempat kejadian cerita), pulau (pulau terpencil / laut / samudra / kapal / terdampar, digambar dari atas seperti foto udara), "
      + "atau biru, ungu, hijau, oranye, teal untuk latar polos. Kalau ceritanya berlatar pulau terpencil atau di tengah laut, pakai bg pulau untuk SEMUA scene. Selain itu utamakan latar hutan yang mengikuti jalan cerita (misal pagi di awal, senja di akhir, malam kalau ceritanya malam). "
      + "mood pilih happy, think, atau wow. "
      + "expr = ekspresi tokoh manusia, pilih satu: senang, sedih, kaget, bingung, marah, takut, malu, lelah, ngantuk, semangat, mikir, kepanasan. "
      + "fx = teks efek suara kecil di dekat tokoh bila cocok (boleh none), pilih satu: gerah, brrr, wuss, hah, terik, duar, tok, zzz, ting, hmm, uhuk, wow. "
      + "Pilih bg sesuai TEMPAT kejadian tiap scene (kamar saat bangun tidur, dapur saat sarapan, halaman saat di luar rumah, dst). "
      + "chr = tokoh pendamping robot yang ikut bercerita, pilih satu: rusa, hantu (burung hantu), kelinci, tupai, beruang, atau none. "
      + "Pilih tokoh yang cocok dengan isi kalimat dan usahakan konsisten sebagai teman robot sepanjang cerita (boleh berganti kalau ceritanya berganti). "
      + "sfx = daftar suara latar tipis yang cocok dengan suasana, pilih 1 sampai 3 dari: kicau (burung), jangkrik, angin, sungai, daun (gemerisik), hantu (hu-hu burung hantu), katak, ombak (laut), camar (burung laut). "
      + "aksi = gerakan tokoh manusia pada scene itu, pilih satu: jalan (sedang berjalan), diam (berdiri diam: berhenti sejenak, mengamati, menunggu), "
      + "duduk (duduk, beristirahat, melepas lelah, tertidur), lambai (menyapa atau pamit). "
      + "Pilih aksi yang SESUAI kalimat: kalau kalimat menyebut berhenti, istirahat, duduk, atau tidur, JANGAN pilih jalan. "
      + "Bentuk scene lengkap: {\"text\":\"...\",\"kind\":\"...\",\"visual\":\"...\",\"bg\":\"...\",\"mood\":\"...\",\"chr\":\"...\",\"expr\":\"...\",\"fx\":\"...\",\"aksi\":\"...\",\"sfx\":[\"kicau\",\"angin\"]}.";

    String user;
    if (ownFlow) {
      user = "Ini alur video buatan pengguna, satu baris = satu scene (baris berawalan Contoh adalah scene contoh). "
           + "Perbaiki ejaan dan susunan kalimat supaya menarik dan jelas, PERTAHANKAN maksud, urutan, dan jumlah scene "
           + "(maksimal 30). Tambahkan visual, bg, mood, chr, expr, fx, aksi, sfx yang cocok.\n\n" + input;
    } else {
      user = "Topik video: " + input + "\nJika topik menyebut jumlah adegan, buat TEPAT sejumlah itu, tidak kurang dan tidak lebih (maksimal 30). Jika tidak disebut, buat 6 sampai 10 scene. Susun: 1 pembuka yang menyapa, beberapa isi atau contoh nyata, dan 1 penutup. Hitung dulu jumlah scene sebelum menjawab.";
    }

    JSONObject body = new JSONObject();
    body.put("systemInstruction", new JSONObject().put("parts", new JSONArray().put(
        new JSONObject().put("text", system))));
    body.put("contents", new JSONArray().put(new JSONObject()
        .put("role", "user")
        .put("parts", new JSONArray().put(new JSONObject().put("text", user)))));
    body.put("generationConfig", new JSONObject().put("responseMimeType", "application/json"));

    String txt = post(body, token);
    return parse(txt, ownFlow ? input : null);
  }

  private static String post(JSONObject body, String token) throws Exception {
    byte[] payload = body.toString().getBytes("UTF-8");
    String last = "Terjadi kesalahan";
    for (int t = 0; t < 3; t++) {
      HttpURLConnection c = (HttpURLConnection) new URL(
          "https://niko-gemini.nazril-niko.workers.dev/?api=generativelanguage&model=" + MODEL).openConnection();
      int code;
      String txt;
      try {
        c.setRequestMethod("POST");
        c.setDoOutput(true);
        c.setConnectTimeout(20000);
        c.setReadTimeout(60000);
        c.setRequestProperty("Content-Type", "application/json");
        c.setRequestProperty("Authorization", "Bearer " + token);
        try (OutputStream os = c.getOutputStream()) { os.write(payload); }
        code = c.getResponseCode();
        InputStream is = code < 400 ? c.getInputStream() : c.getErrorStream();
        txt = read(is);
      } finally {
        c.disconnect();
      }
      JSONObject j;
      try { j = new JSONObject(txt); } catch (Exception x) { j = new JSONObject(); }
      if (code < 400) {
        JSONArray cs = j.optJSONArray("candidates");
        if (cs != null && cs.length() > 0) {
          JSONObject cont = cs.getJSONObject(0).optJSONObject("content");
          JSONArray ps = cont == null ? null : cont.optJSONArray("parts");
          StringBuilder sb = new StringBuilder();
          for (int i = 0; ps != null && i < ps.length(); i++) sb.append(ps.getJSONObject(i).optString("text", ""));
          if (sb.length() > 0) return sb.toString();
        }
        throw new Exception("AI tidak memberi jawaban");
      }
      JSONObject er = j.optJSONObject("error");
      last = er != null ? er.optString("message", "HTTP " + code) : "HTTP " + code;
      if (er != null && "KREDIT_HABIS".equals(er.optString("status"))) break;
      if (code != 503 && code != 429) break;
      Thread.sleep(2500);
    }
    throw new Exception(last);
  }

  private static String read(InputStream is) throws Exception {
    if (is == null) return "";
    ByteArrayOutputStream o = new ByteArrayOutputStream();
    byte[] b = new byte[4096];
    int n;
    while ((n = is.read(b)) > 0) o.write(b, 0, n);
    return o.toString("UTF-8");
  }

  /** userInput != null berarti mode alur sendiri: dipakai sebagai cadangan teks bila AI mengembalikan scene kosong. */
  static List<Scene> parse(String raw, String userInput) throws Exception {
    int a = raw.indexOf('{');
    int b = raw.lastIndexOf('}');
    if (a < 0 || b <= a) throw new Exception("Format jawaban AI tidak dikenali");
    JSONArray arr = new JSONObject(raw.substring(a, b + 1)).optJSONArray("scenes");
    if (arr == null || arr.length() == 0) throw new Exception("AI tidak membuat scene");
    List<Scene> out = new ArrayList<>();
    for (int i = 0; i < arr.length() && out.size() < MAX_SCENE; i++) {
      JSONObject o = arr.getJSONObject(i);
      Scene s = new Scene();
      s.text = clean(o.optString("text", ""), 120);
      if (s.text.isEmpty()) continue;
      s.kind = o.optString("kind", "isi").toLowerCase(Locale.ROOT);
      s.visual = pick(o.optString("visual", "none"), VISUALS, "none");
      s.bg = pick(o.optString("bg", ""), BGS, bgByPos(out.size(), arr.length(), s.text));
      String kw = bgKata(s.text);
      if (kw != null) s.bg = kw;
      s.mood = pick(o.optString("mood", ""), MOODS, "happy");
      s.chr = pick(o.optString("chr", ""), CHARS, guessChr(s.text));
      s.expr = pick(o.optString("expr", ""), EXPRS, guessExpr(s.text));
      s.fx = pick(o.optString("fx", ""), FXS, guessFx(s.text));
      s.aksi = pick(o.optString("aksi", ""), AKSI, "");
      JSONArray fx = o.optJSONArray("sfx");
      for (int k = 0; fx != null && k < fx.length() && s.sfx.size() < 3; k++) {
        String n = fx.optString(k, "").trim().toLowerCase(Locale.ROOT);
        if (SFX.contains(n) && !s.sfx.contains(n)) s.sfx.add(n);
      }
      out.add(s);
    }
    if (out.isEmpty()) throw new Exception("Scene kosong");
    urutWaktu(out);
    normalize(out);
    return out;
  }

  // ------------------------------------------------------------- offline

  /** Penyusun lokal: baris 1 = pembuka, baris diawali Contoh = contoh, baris terakhir = penutup. */
  public static List<Scene> offline(String input) {
    List<String> lines = new ArrayList<>();
    for (String l : input.split("\\r?\\n")) {
      String t = clean(l, 160);
      if (!t.isEmpty()) lines.add(t);
    }
    if (lines.size() == 1) {   // topik saja, tanpa AI: buat kerangka sederhana
      String topik = lines.get(0);
      lines = new ArrayList<>(Arrays.asList(
          "Halo! Kali ini kita bahas: " + topik,
          "Yuk kenalan dulu dengan intinya",
          "Contoh: coba lihat langsung bagaimana " + topik + " dipakai",
          "Gampang kan? Yuk coba sekarang!"));
    }
    while (lines.size() > MAX_SCENE) lines.remove(lines.size() - 2); // pertahankan pembuka & penutup
    List<Scene> out = new ArrayList<>();
    for (int i = 0; i < lines.size(); i++) {
      Scene s = new Scene();
      s.text = lines.get(i);
      s.bg = bgByPos(i, lines.size(), s.text);
      s.visual = guessVisual(s.text);
      s.chr = guessChr(s.text);
      s.expr = guessExpr(s.text);
      s.fx = guessFx(s.text);
      out.add(s);
    }
    normalize(out);
    return out;
  }

  // ------------------------------------------------------------- helper

  private static boolean tiba(String l) {
    return l.contains("sampai") || l.contains("akhirnya") || l.contains("pintu") || l.contains("tiba di");
  }

  private static String bgKata(String text) {
    String l = text.toLowerCase(Locale.ROOT);
    if (l.contains("jangkrik") || l.contains("malam") || l.contains("bintang")) return "hutan_malam";
    if (l.contains("desa") && tiba(l)) return "desa";
    if (l.contains("senja") || l.contains("oranye") || l.contains("sore") || l.contains("tenggelam")) return "hutan_senja";
    if (l.contains("sungai") || l.contains("air ") || l.contains("tepian")) return "sungai";
    return null;
  }

  private static int fase(String bg) {
    if ("hutan".equals(bg) || "sungai".equals(bg) || "padang".equals(bg)) return 0;
    if ("hutan_senja".equals(bg)) return 1;
    if ("hutan_malam".equals(bg)) return 2;
    if ("desa".equals(bg)) return 3;
    return -1;
  }

  /** Cerita maju searah waktu: siang -> senja -> malam -> desa. Latar tidak mundur ke waktu sebelumnya. */
  private static void urutWaktu(List<Scene> sc) {
    boolean adaWaktu = false;
    for (Scene s : sc) { int f = fase(s.bg); if (f == 1 || f == 2) adaWaktu = true; }
    if (!adaWaktu) return;
    int cur = 0;
    for (Scene s : sc) {
      int f = fase(s.bg);
      if (f < 0) continue;
      if (f == 3 && cur >= 1 && !tiba(s.text.toLowerCase(Locale.ROOT))) f = cur;   // desa baru muncul saat sampai
      if (f > cur) cur = f;
      if (cur == 1) s.bg = "hutan_senja";
      else if (cur == 2) s.bg = "hutan_malam";
      else if (cur == 3) s.bg = "desa";
    }
  }

  private static void normalize(List<Scene> sc) {
    for (int i = 0; i < sc.size(); i++) {
      Scene s = sc.get(i);
      String low = s.text.toLowerCase(Locale.ROOT);
      boolean contoh = low.startsWith("contoh") || "contoh".equals(s.kind);
      if (i == 0) s.kind = "pembuka";
      else if (i == sc.size() - 1) s.kind = "penutup";
      else s.kind = contoh ? "contoh" : "isi";
      if ("contoh".equals(s.kind)) s.text = s.text.replaceFirst("(?i)^contoh\\s*[:\\-]?\\s*", "");
      if (s.text.isEmpty()) s.text = "...";
      if ("none".equals(s.visual) && !"pembuka".equals(s.kind)) s.visual = guessVisual(s.text);
      if ("penutup".equals(s.kind) && "none".equals(s.visual)) s.visual = "check";
    }
    // Kalau salah satu scene menyebut pulau terpencil/laut, seluruh cerita berlatar pulau (pandangan dari atas)
    boolean adaPulau = false;
    for (Scene s : sc) if (isPulau(s.text.toLowerCase(Locale.ROOT))) adaPulau = true;
    if (adaPulau) for (Scene s : sc) s.bg = "pulau";
    // Kalau tidak ada satu pun tokoh pendamping, pilihkan satu tokoh yang konsisten untuk seluruh cerita
    boolean adaChr = false;
    StringBuilder semua = new StringBuilder();
    for (Scene s : sc) { if (!"none".equals(s.chr)) adaChr = true; semua.append(s.text); }
    if (!adaChr) {
      String tokoh = CHARS.get(1 + Math.abs(semua.toString().hashCode()) % (CHARS.size() - 1));
      for (Scene s : sc) s.chr = tokoh;
    }
  }

  /** Latar mengikuti alur: pagi di awal, hutan/sungai/padang di tengah, senja di akhir; kata kunci menang. */
  private static String bgByPos(int i, int total, String text) {
    String l = text == null ? "" : text.toLowerCase(Locale.ROOT);
    if (l.contains("angkasa") || l.contains("roket") || l.contains("planet") || l.contains("astronot") || l.contains("galaksi")) return "angkasa";
    if (isPulau(l)) return "pulau";
    if (l.contains("kamar") || l.contains("kasur") || l.contains("tempat tidur") || l.contains("bangun")) return "kamar";
    if (l.contains("dapur") || l.contains("sarapan") || l.contains("masak") || l.contains("makanan")) return "dapur";
    if (l.contains("ruang tamu") || l.contains("sofa")) return "ruang_tamu";
    if (l.contains("kelas") || l.contains("sekolah") || l.contains("guru")) return "kelas";
    if (l.contains("perpustakaan") || l.contains("buku")) return "perpustakaan";
    if (l.contains("klinik") || l.contains("dokter") || l.contains("rumah sakit") || l.contains("obat")) return "klinik";
    if (l.contains("halaman") || l.contains("pekarangan") || l.contains("pohon mangga")) return "halaman";
    if (l.contains("ladang") || l.contains("gersang") || l.contains("kemarau") || l.contains("kering")) return "ladang";
    if (l.contains("desa") || l.contains("kampung") || l.contains("sawah") || l.contains("petani")) return "desa";
    if (l.contains("jalan raya") || l.contains("kota") || l.contains("macet")) return "jalan";
    if (l.contains("taman")) return "taman";
    if (l.contains("pasar") || l.contains("belanja")) return "pasar";
    if (l.contains("pantai")) return "pantai";
    if (l.contains("malam") || l.contains("bintang") || l.contains("bulan") || l.contains("tidur") || l.contains("hantu")) return "hutan_malam";
    if (l.contains("sungai") || l.contains("air") || l.contains("danau") || l.contains("ikan") || l.contains("hujan")) return "sungai";
    if (l.contains("padang") || l.contains("rumput") || l.contains("bukit") || l.contains("kebun")) return "padang";
    if (l.contains("sore") || l.contains("senja") || l.contains("matahari terbenam")) return "hutan_senja";
    if (l.contains("pagi") || l.contains("hutan") || l.contains("pohon")) return "hutan";
    if (i == 0) return "hutan";
    if (i == total - 1) return "hutan_senja";
    String[] tengah = {"hutan", "sungai", "padang", "hutan"};
    return tengah[(i - 1) % tengah.length];
  }

  /** Kata kunci cerita berlatar pulau terpencil / laut (digambar dari atas). */
  static boolean isPulau(String low) {
    if (low.contains("angkasa")) return false;
    return low.contains("pulau") || low.contains("terpencil") || low.contains("samudra") || low.contains("lautan")
        || low.contains("terdampar") || low.contains("daratan terdekat") || low.contains("kapal");
  }

  static String guessExpr(String t) {
    String l = t == null ? "" : t.toLowerCase(Locale.ROOT);
    if (l.contains("sedih") || l.contains("menangis") || l.contains("kehilangan") || l.contains("kosong")) return "sedih";
    if (l.contains("tiba-tiba") || l.contains("tersentak") || l.contains("kaget") || l.contains("terkejut")) return "kaget";
    if (l.contains("bingung") || l.contains("kenapa") || l.contains("mengapa") || l.contains("tidak ada") || l.contains("?")) return "bingung";
    if (l.contains("marah") || l.contains("kesal") || l.contains("protes")) return "marah";
    if (l.contains("takut") || l.contains("seram") || l.contains("bahaya") || l.contains("ancaman")) return "takut";
    if (l.contains("malu")) return "malu";
    if (l.contains("panas") || l.contains("gerah") || l.contains("terik") || l.contains("menyengat")) return "kepanasan";
    if (l.contains("lelah") || l.contains("capek") || l.contains("batuk") || l.contains("pengap") || l.contains("sesak")) return "lelah";
    if (l.contains("ngantuk") || l.contains("tidur") || l.contains("mengantuk")) return "ngantuk";
    if (l.contains("ingat") || l.contains("mungkin") || l.contains("pikir") || l.contains("teringat")) return "mikir";
    if (l.contains("yuk") || l.contains("ayo") || l.contains("rajin") || l.contains("berhasil") || l.contains("semangat")) return "semangat";
    return "senang";
  }

  static String guessFx(String t) {
    String l = t == null ? "" : t.toLowerCase(Locale.ROOT);
    if (l.contains("gerah") || l.contains("pengap") || l.contains("panas")) return "gerah";
    if (l.contains("dingin") || l.contains("menggigil")) return "brrr";
    if (l.contains("angin") || l.contains("berlari") || l.contains("berlari")) return "wuss";
    if (l.contains("tersentak") || l.contains("bangun") || l.contains("kaget")) return "hah";
    if (l.contains("terik") || l.contains("menyengat")) return "terik";
    if (l.contains("meledak") || l.contains("ledakan") || l.contains("petir")) return "duar";
    if (l.contains("mengetuk") || l.contains("ketuk") || l.contains("pintu")) return "tok";
    if (l.contains("tidur") || l.contains("mengantuk")) return "zzz";
    if (l.contains("ide") || l.contains("teringat") || l.contains("berhasil")) return "ting";
    if (l.contains("pikir") || l.contains("mungkin")) return "hmm";
    if (l.contains("batuk")) return "uhuk";
    if (l.contains("luar biasa") || l.contains("indah") || l.contains("wow")) return "wow";
    return "none";
  }

  /** Tokoh pendamping dari kata kunci; none kalau tidak ada petunjuk. */
  private static String guessChr(String t) {
    String l = t == null ? "" : t.toLowerCase(Locale.ROOT);
    if (l.contains("hantu") || l.contains("malam") || l.contains("bijak") || l.contains("belajar")) return "hantu";
    if (l.contains("kelinci") || l.contains("wortel") || l.contains("lompat") || l.contains("cepat")) return "kelinci";
    if (l.contains("tupai") || l.contains("kacang") || l.contains("simpan") || l.contains("tabung")) return "tupai";
    if (l.contains("beruang") || l.contains("madu") || l.contains("besar") || l.contains("kuat")) return "beruang";
    if (l.contains("rusa") || l.contains("hutan") || l.contains("jalan") || l.contains("petualang")) return "rusa";
    return "none";
  }

  private static String guessVisual(String t) {
    String l = t.toLowerCase(Locale.ROOT);
    if (l.contains("foto") || l.contains("layar") || l.contains(" hp") || l.contains("gambar")) return "phone";
    if (l.contains("soal") || l.contains("pr ") || l.contains("tugas") || l.contains("buku")) return "book";
    if (l.contains("artikel") || l.contains("ringkas") || l.contains("baca") || l.contains("teks")) return "article";
    if (l.contains("tanya") || l.contains("?")) return "question";
    if (l.contains("ide") || l.contains("tips") || l.contains("cara")) return "bulb";
    if (l.contains("ngobrol") || l.contains("jawab") || l.contains("suara")) return "chat";
    if (l.contains("yuk") || l.contains("coba") || l.contains("selamat")) return "star";
    if (l.contains("terima kasih") || l.contains("sampai jumpa")) return "heart";
    return "none";
  }

  private static String pick(String v, List<String> allowed, String def) {
    v = v == null ? "" : v.trim().toLowerCase(Locale.ROOT);
    return allowed.contains(v) ? v : def;
  }

  private static String clean(String s, int max) {
    s = s == null ? "" : s.replace("**", "").replace("*", "").replaceAll("\\s+", " ").trim();
    return s.length() > max ? s.substring(0, max).trim() : s;
  }
}
