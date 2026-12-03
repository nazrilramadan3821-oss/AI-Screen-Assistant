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
 * Menyusun naskah video 2D (maks. 8 scene).
 * - Mode topik : pengguna hanya mengetik topik, AI membuat alur lengkap.
 * - Mode alur  : pengguna menulis alur sendiri, AI merapikan + menambah visual.
 * Kalau AI gagal / offline, dipakai penyusun lokal (offline()).
 */
public class VideoScriptAi {

  public static final int MAX_SCENE = 8;
  private static final String MODEL = "gemini-flash-lite-latest";

  public static final List<String> VISUALS = Arrays.asList(
      "phone", "book", "question", "article", "bulb", "star", "check", "heart", "chat", "none");
  public static final List<String> BGS = Arrays.asList("biru", "ungu", "hijau", "oranye", "teal");
  public static final List<String> MOODS = Arrays.asList("happy", "think", "wow");

  public static class Scene {
    public String text = "";
    public String kind = "isi";      // pembuka | isi | contoh | penutup
    public String visual = "none";
    public String bg = "biru";
    public String mood = "happy";
  }

  // ------------------------------------------------------------------ AI

  public static List<Scene> generate(Context ctx, String input, boolean ownFlow) throws Exception {
    String token = NikoLogin.token();
    if (token.isEmpty()) throw new Exception("Belum masuk dengan Google / tidak ada internet.");

    String system =
        "Kamu penulis naskah video pendek edukatif 2D bergaya kartun untuk aplikasi AI Screen Assistant. "
      + "Balas HANYA JSON valid tanpa markdown dengan bentuk: "
      + "{\"scenes\":[{\"text\":\"...\",\"kind\":\"pembuka|isi|contoh|penutup\",\"visual\":\"...\",\"bg\":\"...\",\"mood\":\"...\"}]}. "
      + "Aturan: maksimal 8 scene. Scene pertama kind pembuka, scene terakhir kind penutup. "
      + "text = satu atau dua kalimat pendek, santai, Bahasa Indonesia, maksimal 90 karakter, enak dibacakan narator, "
      + "tanpa emoji, tanpa markdown, tanpa awalan Contoh:. "
      + "visual pilih satu yang paling cocok dengan isi kalimat: phone (layar HP), book (soal/PR/buku), question (pertanyaan), "
      + "article (artikel/teks panjang), bulb (ide/tips), star (ajakan/selamat), check (selesai/berhasil), heart (suka/ramah), chat (ngobrol/tanya jawab), none. "
      + "bg pilih dari biru, ungu, hijau, oranye, teal dan variasikan antar scene. mood pilih happy, think, atau wow.";

    String user;
    if (ownFlow) {
      user = "Ini alur video buatan pengguna, satu baris = satu scene (baris berawalan Contoh adalah scene contoh). "
           + "Perbaiki ejaan dan susunan kalimat supaya menarik dan jelas, PERTAHANKAN maksud, urutan, dan jumlah scene "
           + "(maksimal 8). Tambahkan visual, bg, mood yang cocok.\n\n" + input;
    } else {
      user = "Topik video: " + input + "\nBuat alur 6 sampai 8 scene: 1 pembuka yang menyapa, beberapa isi atau contoh nyata, dan 1 penutup yang mengajak mencoba.";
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
      s.bg = pick(o.optString("bg", ""), BGS, BGS.get(out.size() % BGS.size()));
      s.mood = pick(o.optString("mood", ""), MOODS, "happy");
      out.add(s);
    }
    if (out.isEmpty()) throw new Exception("Scene kosong");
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
      s.bg = BGS.get(i % BGS.size());
      s.visual = guessVisual(s.text);
      out.add(s);
    }
    normalize(out);
    return out;
  }

  // ------------------------------------------------------------- helper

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
