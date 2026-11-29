import sys
H = "app/src/main/assets/robot3d.html"
B = "app/src/main/java/com/nazril/asisten/"
J, N = B + "OverlayController.java", B + "NikoOtak.java"
isi = {p: open(p, encoding="utf-8").read() for p in (H, J, N)}
if "const SENDI=" in isi[H]:
    sys.exit("SUDAH TERPASANG sebelumnya")
if "add('pusing'" not in isi[H]:
    sys.exit("GAGAL: jalankan sinkron.py dulu")

def ganti(p, lama, baru):
    if isi[p].count(lama) != 1:
        sys.exit("GAGAL, penanda tidak cocok: " + lama[:40])
    isi[p] = isi[p].replace(lama, baru)

ganti(H, "window.robotLangkah=function(a){if(Array.isArray(a)&&a.length){GS=a.slice(0,8);gi=0;gt=0}};",
"""const SENDI=['kpl','ang','tka','tki','ska','ski','kk','kl','tek'],langkahLama={};let gSel=0;
window.robotLangkah=function(a){if(!Array.isArray(a))return;const s=a.slice(0,8);if(!s.some(x=>x&&SENDI.some(k=>k in x)))return;
const id=JSON.stringify(s.map(x=>SENDI.map(k=>x&&x[k]))),n=Date.now();if(n-(langkahLama[id]||0)<60000)return;langkahLama[id]=n;GS=s;gi=0;gt=0;gSel=0};""")
ganti(H, "function gestur(dt,o){if(!GS)return;", "function gestur(dt,o){if(cur=='pusing'){GS=null;fOv=null}if(!GS)return;Object.assign(o,D);")
ganti(H, "if(gi>=GS.length){GS=null;fOv=null}", "if(gi>=GS.length){gi=0;if(!gSel)gSel=selesai;if(Date.now()>=selesai||selesai!=gSel){GS=null;fOv=null}}")
ganti(J, "RobotBodyView.aksiGlobal(null, teks);", "RobotBodyView.aksiGlobal(null, teks);\nRobotBodyView.sendiGlobal(langkah);")
ganti(N, "Jika robot 3D, tiap langkah boleh ditambah sendi", "Robot 3D: ciptakan gerakan BARU yang unik, tiap langkah WAJIB punya minimal 2 sendi")
for p, s in isi.items():
    open(p, "w", encoding="utf-8").write(s)
print("BERHASIL: AI bisa membuat gerakan baru")
