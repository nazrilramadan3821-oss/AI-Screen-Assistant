import sys
H = "app/src/main/assets/robot3d.html"
B = "app/src/main/java/com/nazril/asisten/"
J, R = B + "OverlayController.java", B + "RobotBodyView.java"
isi = {p: open(p, encoding="utf-8", newline="").read() for p in (H, J, R)}
if "const UCAP=" in isi[H]:
    sys.exit("SUDAH TERPASANG sebelumnya")

def ganti(p, lama, baru):
    if isi[p].count(lama) != 1:
        sys.exit("GAGAL, penanda tidak cocok di " + p.split("/")[-1] + ": " + lama[:40])
    isi[p] = isi[p].replace(lama, baru)

# jeda 3 menit, tidur dan duduk lebih lama
ganti(H, "JEDA=60000;", "JEDA=180000,LAMA={sit:20,tidur:40};let tUcap=0,lanjut=null;")
ganti(H, "(langkahLama[id]||0)<60000", "(langkahLama[id]||0)<180000")
ganti(H, "function setPose(k,hold){if(POSES[k]){", "function setPose(k,hold){if(POSES[k]){if(LAMA[k])hold=Math.max(hold||0,LAMA[k]);")
ganti(H, "Math.cos(P.ry))}nx=TT+(hold||4+Math.random()*3)", "Math.cos(P.ry));clearTimeout(tUcap);tUcap=setTimeout(ucap,800)}nx=TT+(hold||8+Math.random()*4)")
ganti(H, "function randPose(){if(Date.now()<selesai)return;const c=names.filter(bebas);if(c.length)setPose(acak(c));else pilih(BICARA)}",
"""function randPose(){if(Date.now()<selesai)return;const l=lanjut;lanjut=null;if(l&&cur=='sit'){setPose(l);return}
const c=names.filter(k=>k!='tidur'&&bebas(k));if(!c.length){pilih(BICARA);return}const k=acak(c);if(k=='sit'&&bebas('tidur'))lanjut='tidur';setPose(k)}""")
ganti(H, "{nx=TT+speak;return}", "{nx=TT+Math.max(speak,LAMA[cur]||0);return}")

# setiap gerakan punya gelembung teks
ganti(H, "window.setPose=setPose;", """const UCAP={stand:['Aku siap bantu!','Aku berdiri tegak!'],wave:['Halo! Dadah!','Hai, aku di sini!'],walk:['Jalan-jalan dulu~','Aku keliling sebentar.'],
dance:['Ayo menari!','Lalala, joget dulu!'],jump:['Hup! Aku lompat!','Lompat tinggi!'],bow:['Salam hormat~','Terima kasih ya!'],sit:['Duduk dulu, istirahat.','Aku rehat sebentar ya.'],
surprise:['Wah, kaget aku!','Eh, apa itu?!'],thumbs:['Mantap, jempol!','Kamu keren!'],look:['Ada apa di sana ya?','Aku lihat-lihat dulu.'],stretch:['Regangkan badan dulu~','Uhh, pegal nih.'],
spin:['Aku berputar!','Wiii, muter!'],nod:['Iya, setuju!','Angguk-angguk.'],run:['Lari dulu!','Aku olahraga lari!'],goyang:['Goyang dikit~','Asyik, goyang!'],hore:['Hore!','Yeay, semangat!'],
bola:['Main bola yuk!','Aku tendang bolanya!'],kupu:['Ada kupu-kupu!','Kupu-kupu, tunggu!'],tepuk:['Prok prok prok!','Tepuk tangan!'],hormat:['Siap, hormat!','Siap laksanakan!'],
sedih:['Aku lagi sedih...','Huhu, sepi nih.'],malu:['Aduh, aku malu~','Jangan dilihatin, hehe.'],pikir:['Hmm, mikir dulu...','Apa ya...?'],tinju:['Latihan tinju!','Hiya! Satu dua!'],
tendang:['Ciat! Tendangan!','Lihat tendanganku!'],robot:['Bip bup, mode robot.','Gerak robot dulu.'],terbang:['Aku terbang!','Wuss, melayang!'],jongkok:['Latihan jongkok!','Naik turun, huff.'],
tidur:['Zzz... tidur dulu.','Zzz... zzz...'],geleng:['Bukan, bukan~','Geleng-geleng.'],pusing:['Aduh, aku pusing!','Kepalaku muter!']},urutUcap={};
function ucap(){const u=UCAP[cur];if(!u||!window.NikoBola||Date.now()<selesai)return;const t=u[urutUcap[cur]=((urutUcap[cur]??-1)+1)%u.length];
speak=(3000+70*t.length)/1000;const rehat=LAMA[cur]?Math.max(0,nx-TT)+(lanjut?LAMA.tidur:0):0;NikoBola.gelembung(t,Math.round(rehat*1000))}
setTimeout(ucap,1500);setInterval(()=>{if(LAMA[cur])ucap()},12000);
window.setPose=setPose;""")

ganti(R, "public static java.util.function.Consumer<String> bicaraBola;", """public static java.util.function.Consumer<String> bicaraBola;
public static java.util.function.BiConsumer<String, Integer> bicaraGerak;""")
ganti(R, 'web.loadUrl("file:///android_asset/robot3d.html");', """web.addJavascriptInterface(new Object() {
            @android.webkit.JavascriptInterface
            public void gelembung(final String t, final int istirahat) {
                post(new Runnable() { public void run() {
                    if (shape == SHAPE3D && bicaraGerak != null) bicaraGerak.accept(t, istirahat);
                } });
            }
        }, "NikoBola");
        web.loadUrl("file:///android_asset/robot3d.html");""")

ganti(J, "RobotBodyView.bicaraBola = null;", "RobotBodyView.bicaraBola = null;\n    RobotBodyView.bicaraGerak = null;")
ganti(J, "RobotBodyView.bicaraBola = new ", """RobotBodyView.bicaraGerak = new java.util.function.BiConsumer<String, Integer>() { @Override public void accept(String x, Integer ms) { OverlayController.this.komentarGerak(x, ms); } };
RobotBodyView.bicaraBola = new """)
ganti(J, "uptimeMillis() - terakhirBicara > 25000)", "uptimeMillis() - terakhirBicara > 25000 && android.os.SystemClock.uptimeMillis() > istirahatSampai)")
ganti(J, "public void komentar(final String teks) {", """private long istirahatSampai;
private void komentarGerak(String teks, int istirahat) {
istirahatSampai = istirahat > 0 ? android.os.SystemClock.uptimeMillis() + istirahat : 0;
android.os.PowerManager pm = (android.os.PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
boolean panelBuka = panel != null && panel.isAttachedToWindow() && panel.getVisibility() == View.VISIBLE;
if (jedaSapaan() == 0 || bubble == null || bubble.getVisibility() != View.VISIBLE || panelBuka || !pm.isInteractive()) return;
long sebelum = terakhirBicara;
komentar(teks);
terakhirBicara = sebelum;
}
public void komentar(final String teks) {""")
for p, s in isi.items():
    open(p, "w", encoding="utf-8", newline="").write(s)
print("BERHASIL: tidur lebih lama, jeda 3 menit, semua gerakan bergelembung")
