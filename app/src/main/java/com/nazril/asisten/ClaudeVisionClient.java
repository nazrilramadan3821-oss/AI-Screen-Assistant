package com.nazril.asisten;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Klien Claude (Anthropic Messages API) untuk membaca tangkapan layar.
 * Dipakai oleh GeminiVisionClient kalau pengguna menyalakan Claude di "Pengaturan Claude".
 * Key diisi pengguna sendiri dan hanya disimpan di perangkat ini (SharedPreferences "p").
 */
public class ClaudeVisionClient {
  static final String PREF = "p";
  static final String K_KEY = "claude_key";
  static final String K_MODEL = "claude_model";
  static final String K_ON = "claude_on";
  static final String MODEL_DEFAULT = "claude-sonnet-5-5";
  private static final String ENDPOINT = "https://api.anthropic.com/v1/messages";

  private final Context ctx;

  public ClaudeVisionClient(Context ctx) {
    this.ctx = ctx.getApplicationContext();
  }

  /** True kalau Claude dinyalakan dan key sudah diisi. */
  static boolean aktif(Context c) {
    SharedPreferences sp = c.getSharedPreferences(PREF, Context.MODE_PRIVATE);
    return sp.getBoolean(K_ON, false) && !sp.getString(K_KEY, "").trim().isEmpty();
  }

  String request(String b64, String konteks, String sistem) throws Exception {
    SharedPreferences sp = ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE);
    String key = sp.getString(K_KEY, "").trim();
    String model = sp.getString(K_MODEL, MODEL_DEFAULT).trim();
    if (model.isEmpty()) model = MODEL_DEFAULT;
    if (key.isEmpty()) throw new Exception("API key Claude belum diisi (buka Pengaturan Claude).");

    JSONObject source = new JSONObject()
      .put("type", "base64")
      .put("media_type", "image/jpeg")
      .put("data", b64);
    JSONArray content = new JSONArray()
      .put(new JSONObject().put("type", "image").put("source", source))
      .put(new JSONObject().put("type", "text")
        .put("text", konteks + "Lihat tangkapan layar ini. " + GeminiVisionClient.ATURAN_SOAL));

    JSONObject body = new JSONObject()
      .put("model", model)
      .put("max_tokens", 1500)
      .put("system", sistem)
      .put("messages", new JSONArray().put(
        new JSONObject().put("role", "user").put("content", content)));
    byte[] payload = body.toString().getBytes("UTF-8");

    String last = "Terjadi kesalahan";
    for (int t = 0; t < 3; t++) {
      HttpURLConnection c = (HttpURLConnection) new URL(ENDPOINT).openConnection();
      int code;
      String txt;
      try {
        c.setRequestMethod("POST");
        c.setDoOutput(true);
        c.setConnectTimeout(20000);
        c.setReadTimeout(90000);
        c.setRequestProperty("Content-Type", "application/json");
        c.setRequestProperty("x-api-key", key);
        c.setRequestProperty("anthropic-version", "2023-06-01");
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
        JSONArray cs = j.optJSONArray("content");
        StringBuilder sb = new StringBuilder();
        for (int i = 0; cs != null && i < cs.length(); i++) {
          JSONObject b = cs.getJSONObject(i);
          if ("text".equals(b.optString("type"))) sb.append(b.optString("text", ""));
        }
        if (sb.length() > 0) return sb.toString();
        throw new Exception("Claude tidak memberi jawaban");
      }

      JSONObject er = j.optJSONObject("error");
      last = "Claude: " + (er != null ? er.optString("message", "HTTP " + code) : "HTTP " + code);
      if (code == 401) last = "API key Claude salah atau tidak berlaku.";
      if (code != 429 && code != 503 && code != 529) break;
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
