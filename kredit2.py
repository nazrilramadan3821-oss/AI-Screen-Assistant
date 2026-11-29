import re, sys
B = "app/src/main/java/com/nazril/asisten/"
H = "app/src/main/assets/index.html"
nama = [H] + [B + n + ".java" for n in ("Kredit", "MainActivity", "NikoOtak", "GeminiVisionClient", "AutoFillService")]
isi = {p: open(p, encoding="utf-8", newline="").read() for p in nama}
K = B + "Kredit.java"
if "kelompok" in isi[K]:
    sys.exit("SUDAH TERPASANG sebelumnya")

def ganti(p, lama, baru):
    if isi[p].count(lama) != 1:
        sys.exit("GAGAL, penanda tidak cocok di " + p.split("/")[-1] + ": " + lama[:40])
    isi[p] = isi[p].replace(lama, baru)

ganti(B + "NikoOtak.java", "Kredit.catat(code);", "Kredit.catat(MODEL, code);")
ganti(B + "GeminiVisionClient.java", "Kredit.catat(code);", "Kredit.catat(MODEL, code);")
ganti(B + "AutoFillService.java", "Kredit.catat(kode);", "Kredit.catat(MODEL, kode);")
M = B + "MainActivity.java"
ganti(M, "public void catatKredit(int kode) { Kredit.siap(MainActivity.this); Kredit.catat(kode); }",
         "public void catatKredit(String alamat, int kode) { Kredit.siap(MainActivity.this); Kredit.catat(alamat, kode); }")
ganti(M, "public void aturBatas(int n) { Kredit.siap(MainActivity.this); Kredit.aturBatas(n); }",
         "public void aturBatas(int chat, int lite) { Kredit.siap(MainActivity.this); Kredit.aturBatas(chat, lite); }")

ganti(H, "Android.catatKredit(r.status)", "Android.catatKredit(String(u&&u.url||u),r.status)")
kotak = '<input id="%s" type="number" min="1" style="width:100%%;box-sizing:border-box;padding:10px;font-size:16px;border-radius:10px;border:1px solid #24304f">'
ganti(H, '<p style="margin:14px 0 6px">Batas permintaan per hari:</p>' + kotak % "krBatas",
         '<p style="margin:14px 0 6px">Batas harian Chat:</p>' + kotak % "krChat"
         + '<p style="margin:10px 0 6px">Batas harian Layar &amp; robot:</p>' + kotak % "krLite")
ganti(H, 'n=w.querySelector("#krBatas");', 'c=w.querySelector("#krChat"), l=w.querySelector("#krLite");')
ganti(H, "n.value=d.batas;", "c.value=d.chat; l.value=d.lite;")
ganti(H, 'var v=parseInt(n.value,10); if(v>0){ try{Android.aturBatas(v)}catch(e){} muat(); }',
         'var a=parseInt(c.value,10), z=parseInt(l.value,10); if(a>0&&z>0){ try{Android.aturBatas(a,z)}catch(e){} muat(); }')

isi[K] = """package com.nazril.asisten;

import android.content.Context;
import android.content.SharedPreferences;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

public final class Kredit {
  private static Context app;
  private static final TimeZone PASIFIK = TimeZone.getTimeZone("America/Los_Angeles");

  public static void siap(Context c) { if (c != null) app = c.getApplicationContext(); }

  private static SharedPreferences data() {
    SharedPreferences s = app.getSharedPreferences("kredit", Context.MODE_PRIVATE);
    SimpleDateFormat f = new SimpleDateFormat("yyyyMMdd", Locale.US);
    f.setTimeZone(PASIFIK);
    String hari = f.format(new Date());
    if (!hari.equals(s.getString("hari", "")))
      s.edit().putString("hari", hari).putInt("pakai_chat", 0).putInt("tolak_chat", 0)
        .putInt("pakai_lite", 0).putInt("tolak_lite", 0).apply();
    return s;
  }

  private static String kelompok(String model) {
    if (model == null) return null;
    if (model.contains("lite")) return "lite";
    if (model.contains("3.6-flash")) return "chat";
    return null;
  }

  public static synchronized void catat(String model, int kode) {
    String k = kelompok(model);
    if (app == null || k == null) return;
    SharedPreferences s = data();
    String kunci = kode >= 200 && kode < 300 ? "pakai_" + k : kode == 429 ? "tolak_" + k : null;
    if (kunci != null) s.edit().putInt(kunci, s.getInt(kunci, 0) + 1).apply();
  }

  public static synchronized void aturBatas(int chat, int lite) {
    if (app != null && chat > 0 && lite > 0)
      data().edit().putInt("batas_chat", chat).putInt("batas_lite", lite).apply();
  }

  private static String baris(SharedPreferences s, String judul, String k, int batas) {
    int pakai = s.getInt("pakai_" + k, 0), tolak = s.getInt("tolak_" + k, 0);
    return judul + "\\nSisa: " + Math.max(0, batas - pakai) + " dari " + batas + " (terpakai " + pakai + ")"
      + (tolak > 0 ? "\\nDitolak Google: " + tolak + " kali" : "") + "\\n\\n";
  }

  public static synchronized String ringkasan() {
    SharedPreferences s = data();
    int chat = s.getInt("batas_chat", 20), lite = s.getInt("batas_lite", 500);
    Calendar c = Calendar.getInstance(PASIFIK);
    c.add(Calendar.DAY_OF_MONTH, 1);
    c.set(Calendar.HOUR_OF_DAY, 0);
    c.set(Calendar.MINUTE, 0);
    String reset = new SimpleDateFormat("dd/MM HH:mm", Locale.US).format(c.getTime());
    String teks = "Kredit Gemini (perkiraan)\\n\\n"
      + baris(s, "\\uD83D\\uDCAC Chat (3.6 Flash)", "chat", chat)
      + baris(s, "\\uD83E\\uDD16 Layar & robot (Flash Lite)", "lite", lite)
      + "Reset: " + reset + "\\nHanya menghitung HP ini.";
    try { return new org.json.JSONObject().put("teks", teks).put("chat", chat).put("lite", lite).toString(); }
    catch (Exception e) { return "{}"; }
  }
}
"""
for p, s in isi.items():
    open(p, "w", encoding="utf-8", newline="").write(s)
print("BERHASIL: kredit Chat dan Robot dipisah")
