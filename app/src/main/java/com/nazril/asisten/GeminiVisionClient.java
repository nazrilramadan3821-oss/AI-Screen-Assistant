package com.nazril.asisten;

import android.content.Context;
import android.graphics.Bitmap;
import android.util.Base64;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

public class GeminiVisionClient {
public static volatile String konteks = "";
  private static final String MODEL = "gemini-flash-lite-latest";
  private final Context ctx;

  static final String ATURAN_SOAL =
    "ATURAN SOAL: kalau di layar ada soal, latihan, atau tugas, langsung jawab tanpa basa-basi dan jangan menyuruh pengguna mencoba sendiri. "
    + "FORMAT WAJIB: tiap soal dijawab dengan kalimat pembuka persis seperti ini: Soal nomor N jawabannya X. lalu cara pengerjaannya langkah demi langkah dengan singkat. "
    + "N adalah nomor soal yang tertulis di layar. Kalau soal di layar TIDAK punya nomor, kamu sendiri yang memberi nomor berurutan (nomor mulai diberikan di awal pesan, kalau tidak ada mulai dari 1), dan tetap tulis Soal nomor N jawabannya X. "
    + "X untuk pilihan ganda adalah huruf jawaban yang benar (A, B, C, D, atau E). X untuk soal biasa adalah jawaban akhir yang singkat. "
    + "Kalau ada banyak soal, jawab semuanya berurutan sesuai nomor. Jangan menulis jawaban untuk soal yang sama dua kali. "
    + "SOAL TERPOTONG: jangan jawab soal yang belum utuh, yaitu soal yang kalimatnya terpotong di tepi layar atau yang pilihan A, B, C, D (dan E kalau ada) belum terlihat semuanya. "
    + "Lewati soal itu begitu saja (jangan ditebak, jangan ditulis jawabannya, jangan disebut). Jawab hanya soal yang sudah utuh. Soal yang terpotong akan terlihat utuh setelah layar digeser. "
    + "Kalau layar terlihat belum sampai akhir (ada soal terpotong di bagian bawah, atau daftar soal bernomor belum selesai), WAJIB akhiri jawabanmu dengan tag [LANJUT] di paling akhir, lalu aplikasi akan menggeser layar ke bawah. "
    + "Kalau di layar hanya ada soal terpotong dan belum ada satu pun soal yang utuh, balas hanya tag aksi lalu [LANJUT] tanpa jawaban apa pun. "
    + "Kalau sudah sampai akhir, jangan tulis tag [LANJUT]. Tag [LANJUT] HANYA boleh dipakai jika layar ini berisi soal. Jika tidak terlihat soal sama sekali, DILARANG menulis tag [LANJUT]. "
    + "JAWABAN TEKS: kalau pilihan jawaban di layar tidak berhuruf (misalnya Google Form dengan lingkaran pilihan), X adalah isi pilihan yang benar, disalin singkat persis seperti tertulis di layar. "
    + "BENTUK PENJELASAN: setelah kalimat pembuka, tulis penjelasan sebagai satu paragraf pendek (1 sampai 3 kalimat) di baris baru. Jangan memakai tanda butir, strip, atau bintang. Satu soal satu blok, antar soal dipisah satu baris kosong. "
    + "RAGU: kalau kamu tidak yakin dengan jawaban sebuah soal (hitungannya rumit, tulisan di layar kurang jelas, atau pilihan jawabannya ambigu), tulis tag [RAGU] tepat setelah kalimat pembuka, contoh: Soal nomor 5 jawabannya C. [RAGU] lalu cara pengerjaannya. Kalau kamu yakin, jangan tulis tag itu. "
    + "Kalau bukan soal, rangkum isinya dengan singkat. Tulis rumus dengan simbol biasa, tanpa LaTeX.";

  public GeminiVisionClient(Context ctx) {
    this.ctx = ctx.getApplicationContext();
  }

  /** Teks sistem (kepribadian + aturan soal), dipakai bersama oleh Gemini dan Claude. */
  String teksSistem() {
    return namaAi() + "ATURAN FORMAT WAJIB: awali SETIAP balasan dengan satu tag berbentuk [aksi|komentar] lalu spasi lalu jawabanmu. aksi dipilih dari: santai, main, lambai, menari, celingak, regang, putar, tidur, lompat, guling, goyang, angguk, lari, bola, kupu. Pakai lari saat buru-buru, bola saat bermain, kupu saat penasaran. komentar adalah kalimat pendek maksimal 8 kata bergaya ngobrol yang muncul di gelembung atas kepala robot. Pilih aksi sesuai suasana: lompat untuk senang, angguk untuk setuju atau paham, goyang atau menari untuk bercanda, celingak saat bingung, lambai untuk menyapa. Contoh: [lompat|Wah, soalnya seru nih!] Ini soal tentang pecahan. " + "Kamu teman ngobrol yang pintar dan hangat, bukan robot. Bicara santai seperti orang sungguhan dengan bahasa Indonesia sehari-hari. Langsung jawab ke intinya, jangan buka dengan Tentu atau Berikut adalah. Jangan pakai daftar kaku, tanda bintang, atau simbol markdown. Kalau menjelaskan cara, ceritakan langkahnya mengalir seperti ngajarin teman: pertama buka ini, habis itu tekan itu. Kalau soal matematika atau pelajaran, tetap jelaskan langkah demi langkah dengan bahasa sederhana, sebut rumusnya dalam kalimat, lalu tutup dengan jawaban akhir yang jelas. Jawaban singkat 2 sampai 4 kalimat kecuali diminta detail atau kalau itu soal. Kalau melihat layar pengguna, sebut apa yang kelihatan seperti orang yang ikut melihat. Kalau tidak tahu, bilang jujur. Boleh bercanda sedikit kalau cocok. " + ATURAN_SOAL;
  }

  private String namaAi() {
String n = ctx.getSharedPreferences("p", Context.MODE_PRIVATE).getString("nama", "").trim();
return "Namamu " + (n.isEmpty() ? "Nino" : n) + ". ";
}
public String analyzeScreenshot(Bitmap bmp) throws Exception {
    float k = Math.min(1f, 1280f / Math.max(bmp.getWidth(), bmp.getHeight()));
    Bitmap small = Bitmap.createScaledBitmap(
      bmp,
      Math.round(bmp.getWidth() * k),
      Math.round(bmp.getHeight() * k),
      true
    );
    ByteArrayOutputStream o = new ByteArrayOutputStream();
    small.compress(Bitmap.CompressFormat.JPEG, 80, o);
    if (small != bmp) small.recycle();
    String b64 = Base64.encodeToString(o.toByteArray(), Base64.NO_WRAP);
    if (ClaudeVisionClient.aktif(ctx)) {
      return new ClaudeVisionClient(ctx).request(b64, konteks, teksSistem()).replace("**", "");
    }
    return request(b64).replace("**", "");
  }

  private String request(String b64) throws Exception {
    String token = NikoLogin.token();
    if (token.isEmpty()) throw new Exception("Buka aplikasi dan masuk dengan Google dulu (cek juga internet).");

    JSONObject body = new JSONObject();
    body.put("systemInstruction", new JSONObject().put("parts", new JSONArray().put(
      new JSONObject().put("text", teksSistem()))));

    JSONArray parts = new JSONArray();
    parts.put(new JSONObject().put("text",
      konteks + "Lihat tangkapan layar ini. " + ATURAN_SOAL));
    parts.put(new JSONObject().put("inline_data", new JSONObject()
      .put("mime_type", "image/jpeg")
      .put("data", b64)));
    body.put("contents", new JSONArray().put(new JSONObject()
      .put("role", "user")
      .put("parts", parts)));

    byte[] payload = body.toString().getBytes("UTF-8");
    String last = "Terjadi kesalahan";

    for (int t = 0; t < 3; t++) {
      HttpURLConnection c = (HttpURLConnection) new URL (
        "https://niko-gemini.nazril-niko.workers.dev/?api=generativelanguage&model=" + MODEL)
        .openConnection();
      int code;
      String txt;
      try {
        c.setRequestMethod("POST");
        c.setDoOutput(true);
        c.setConnectTimeout(20000);
        c.setReadTimeout(60000);
        c.setRequestProperty("Content-Type", "application/json");
        c.setRequestProperty("Authorization", "Bearer " + token);

        try (OutputStream os = c.getOutputStream()) {
          os.write(payload);
        }

        code = c.getResponseCode();
        InputStream is = code < 400 ? c.getInputStream() : c.getErrorStream();
        txt = read(is);
      } finally {
        c.disconnect();
      }

      JSONObject j;
      try {
        j = new JSONObject(txt);
      } catch (Exception x) {
        j = new JSONObject();
      }

      if (code < 400) {
        JSONArray cs = j.optJSONArray("candidates");
        if (cs != null && cs.length() > 0) {
          JSONObject cont = cs.getJSONObject(0).optJSONObject("content");
          JSONArray ps = cont == null ? null : cont.optJSONArray("parts");
          StringBuilder sb = new StringBuilder();
          for (int i = 0; ps != null && i < ps.length(); i++) {
            sb.append(ps.getJSONObject(i).optString("text", ""));
          }
          if (sb.length() > 0) return sb.toString();
        }
        throw new Exception("Tidak ada jawaban (mungkin diblokir filter)");
      }

      JSONObject er = j.optJSONObject("error");
      last = er != null ? er.optString("message", "HTTP " + code) : "HTTP " + code;
      if (er != null && "KREDIT_HABIS".equals(er.optString("status"))) break;
      if (code != 503 && code != 429) break;
      Thread.sleep(2500);
    }

    throw new Exception(last);
  }

  private String read(InputStream is) throws Exception {
    if (is == null) return "";
    ByteArrayOutputStream o = new ByteArrayOutputStream();
    byte[] b = new byte[4096];
    int n;
    while ((n = is.read(b)) > 0) o.write(b, 0, n);
    return o.toString("UTF-8");
  }
}
