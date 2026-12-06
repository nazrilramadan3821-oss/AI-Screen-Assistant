import os, sys
B = "app/src/main/java/com/nazril/asisten/"
H = "app/src/main/assets/index.html"
K = B + "Kredit.java"
if os.path.exists(K):
    sys.exit("SUDAH TERPASANG sebelumnya")
isi = {p: open(p, encoding="utf-8", newline="").read() for p in
       (H, B + "MainActivity.java", B + "NikoOtak.java", B + "GeminiVisionClient.java", B + "AutoFillService.java")}

def ganti(p, lama, baru):
    if isi[p].count(lama) != 1:
        sys.exit("GAGAL, penanda tidak cocok di " + p.split("/")[-1] + ": " + lama[:40])
    isi[p] = isi[p].replace(lama, baru)

ganti(B + "NikoOtak.java", "JSONObject h = tanya(key, per, boleh);", "Kredit.siap(ctx);\n          JSONObject h = tanya(key, per, boleh);")
ganti(B + "NikoOtak.java", "int code = c.getResponseCode();", "int code = c.getResponseCode();\n      Kredit.catat(code);")
ganti(B + "GeminiVisionClient.java", "code = c.getResponseCode();", "code = c.getResponseCode();\n        Kredit.siap(ctx); Kredit.catat(code);")
ganti(B + "AutoFillService.java", "int kode = c.getResponseCode();", "int kode = c.getResponseCode();\n        Kredit.siap(this); Kredit.catat(kode);")
ganti(B + "MainActivity.java", "public void saveUkuran(String n) {", """public void catatKredit(int kode) { Kredit.siap(MainActivity.this); Kredit.catat(kode); }
@android.webkit.JavascriptInterface
public String infoKredit() { Kredit.siap(MainActivity.this); return Kredit.ringkasan(); }
@android.webkit.JavascriptInterface
public void aturBatas(int n) { Kredit.siap(MainActivity.this); Kredit.aturBatas(n); }
@android.webkit.JavascriptInterface
public void saveUkuran(String n) {""")

ganti(H, "</body>", """<script>
(function(){
var asli=window.fetch;
window.fetch=function(u,o){
var janji=asli.apply(this,arguments);
if(String(u&&u.url||u).indexOf("generativelanguage")>-1) janji.then(function(r){ try{Android.catatKredit(r.status)}catch(e){} },function(){});
return janji;
};
var menu=document.getElementById("menuAtur"); if(!menu) return;
var b=document.createElement("button"); b.id="kreditBtn"; b.type="button"; b.textContent="\\uD83D\\uDCB3 Kredit Gemini"; menu.appendChild(b);
b.onclick=function(){
var w=document.createElement("div");
w.style.cssText="position:fixed;inset:0;z-index:50;background:rgba(0,0,0,.7);display:flex;align-items:center;justify-content:center;padding:20px";
w.innerHTML='<div style="background:#131a30;color:#fff;border:1px solid #24304f;border-radius:16px;padding:18px;width:100%;max-width:340px;font:15px system-ui"><div id="krIsi" style="white-space:pre-wrap;line-height:1.6"></div><p style="margin:14px 0 6px">Batas permintaan per hari:</p><input id="krBatas" type="number" min="1" style="width:100%;box-sizing:border-box;padding:10px;font-size:16px;border-radius:10px;border:1px solid #24304f"><div style="display:flex;gap:8px;margin-top:12px"><button id="krSimpan" style="flex:1;padding:12px;border-radius:10px;border:0;background:#2563eb;color:#fff">Simpan</button><button id="krTutup" style="flex:1;padding:12px;border-radius:10px;border:0;background:#334155;color:#fff">Tutup</button></div></div>';
w.onclick=function(e){ e.stopPropagation(); };
document.body.appendChild(w);
var t=w.querySelector("#krIsi"), n=w.querySelector("#krBatas");
function muat(){ try{ var d=JSON.parse(Android.infoKredit()); t.textContent=d.teks; n.value=d.batas; }catch(e){ t.textContent="Kredit hanya bisa dilihat di aplikasi."; } }
muat();
w.querySelector("#krSimpan").onclick=function(){ var v=parseInt(n.value,10); if(v>0){ try{Android.aturBatas(v)}catch(e){} muat(); } };
w.querySelector("#krTutup").onclick=function(){ w.remove(); };
};
})();
</script>
</body>""")

kelas = """package com.nazril.asisten;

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
      s.edit().putString("hari", hari).putInt("pakai", 0).putInt("tolak", 0).apply();
    return s;
  }

  public static synchronized void catat(int kode) {
    if (app == null) return;
    SharedPreferences s = data();
    if (kode >= 200 && kode < 300) s.edit().putInt("pakai", s.getInt("pakai", 0) + 1).apply();
    else if (kode == 429) s.edit().putInt("tolak", s.getInt("tolak", 0) + 1).apply();
  }

  public static synchronized void aturBatas(int n) {
    if (app != null && n > 0) data().edit().putInt("batas", n).apply();
  }

  public static synchronized String ringkasan() {
    SharedPreferences s = data();
    int batas = s.getInt("batas", 500), pakai = s.getInt("pakai", 0), tolak = s.getInt("tolak", 0);
    Calendar c = Calendar.getInstance(PASIFIK);
    c.add(Calendar.DAY_OF_MONTH, 1);
    c.set(Calendar.HOUR_OF_DAY, 0);
    c.set(Calendar.MINUTE, 0);
    String reset = new SimpleDateFormat("dd/MM HH:mm", Locale.US).format(c.getTime());
    String teks = "Kredit Gemini (perkiraan)\\n\\nSisa: " + Math.max(0, batas - pakai) + " dari " + batas
      + "\\nTerpakai hari ini: " + pakai + "\\nDitolak (429): " + tolak + "\\nReset: " + reset
      + (tolak > 0 ? "\\n\\nGemini sempat menolak. Batas mungkin habis atau permintaan terlalu cepat." : "")
      + "\\n\\nHanya menghitung pemakaian di HP ini.";
    try { return new org.json.JSONObject().put("teks", teks).put("batas", batas).toString(); }
    catch (Exception e) { return "{}"; }
  }
}
"""
for p, s in isi.items():
    open(p, "w", encoding="utf-8", newline="").write(s)
open(K, "w", encoding="utf-8").write(kelas)
print("BERHASIL: menu Kredit Gemini terpasang")
