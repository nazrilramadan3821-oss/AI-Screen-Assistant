import sys, re
H = "app/src/main/assets/robot3d.html"
J = "app/src/main/java/com/nazril/asisten/OverlayController.java"
h = open(H, encoding="utf-8").read()
j = open(J, encoding="utf-8").read()
if "add('pusing'" in h:
    sys.exit("SUDAH TERPASANG sebelumnya")

def ganti(s, lama, baru):
    if s.count(lama) != 1:
        sys.exit("GAGAL, penanda tidak cocok: " + lama[:40])
    return s.replace(lama, baru)

h = ganti(h, "const bola=new", """add('pusing','wow',(t,o)=>{const a=t*5;o.hz=.35*sn(a);o.hx=.25*Math.cos(a);o.rz=.16*sn(a*.5);o.ry=.35*sn(a*.4);AS(o,-.3,.7+.25*sn(a),-.5);o.Lh=.15*sn(a*.5);o.Rh=-o.Lh});
const bintang=[0,1,2].map(()=>{const m=new THREE.Mesh(new THREE.OctahedronGeometry(.13),new THREE.MeshBasicMaterial({color:0xffd633}));S.add(m);return m});
const bola=new""")
h = ganti(h, "function benda(){", "function benda(){bintang.forEach((m,i)=>{const a=T*4+i*2.1;m.visible=cur=='pusing';m.position.set(.85*sn(a),3.3+.08*sn(a*2),.85*Math.cos(a));m.rotation.y=a});")
h = ganti(h, "let tAksi=0;", "let tAksi=0,selesai=0;")
h = ganti(h, "const bebas=k=>k!=cur&&", "const bebas=k=>k!=cur&&k!='pusing'&&")
h = ganti(h, "names.filter(k=>k!=cur)", "names.filter(k=>k!=cur&&k!='pusing')")
h = ganti(h, "function randPose(){", "function randPose(){if(Date.now()<selesai)return;")
h = ganti(h, "['pusing|puyeng|mumet',['geleng','sit','pikir']],\n", "")
h = ganti(h, "const KATA=[\n", "const KATA=[\n['pusing|puyeng|mumet',['pusing']],\n")
a, b = h.find("window.robotBicara="), h.find("const ACT=[")
if a < 0 or b < a:
    sys.exit("GAGAL: jalankan atur_gerak.py dulu")
h = h[:a] + """window.robotBicara=function(teks,ms){ms=Math.min(ms||5000,9000);speak=ms/1000;const baru=Date.now()-tAksi<400;tAksi=0;selesai=Date.now()+ms;
const s=String(teks||''),g=(KATA.find(x=>x[0].test(s))||[])[1]||(s.includes('?')?['pikir','look']:null);
if(baru&&(!g||g.includes(cur))){nx=TT+speak;return}
if(baru)delete dipakai[cur];
if(g){const c=g.filter(bebas);setPose(c.length?acak(c):g.slice().sort((x,y)=>(dipakai[x]||0)-(dipakai[y]||0))[0],speak)}else pilih([acak(BICARA)],speak)};
window.poke=function(){if(Date.now()>=selesai)pilih(['surprise','jump','malu','hore','terbang'],3)};
""" + h[b:]
h = ganti(h, "window.setAksi=function(n,d){", "window.setAksi=function(n,d){if(Date.now()<selesai){tAksi=0;return}")

j = ganti(j, "wm.updateViewLayout(v, lp);", """wm.updateViewLayout(v, lp);
            if (e.getEventTime() - e.getDownTime() > 600 && android.os.SystemClock.uptimeMillis() - pusingTerakhir > 6000) {
              pusingTerakhir = android.os.SystemClock.uptimeMillis();
              RobotBodyView.aksiGlobal("putar", kataGeser[urutGeser++ % kataGeser.length]);
            }""")
j, n1 = re.subn(r'\s*else if \(android\.os\.SystemClock\.uptimeMillis\(\) - terakhirBicara > 8000\)\s*RobotBodyView\.aksiGlobal\("lompat", kataGeser\[[^;]*;', "", j)
j, n2 = re.subn(r'private final String\[\] kataGeser = \{[^}]*\};', 'private long pusingTerakhir; private int urutGeser = 0;\nprivate final String[] kataGeser = { "Aduh, aku pusing!", "Pelan-pelan, aku pusing!", "Kepalaku pusing nih!", "Stop dulu, aku pusing!" };', j)
if n1 != 1 or n2 != 1:
    sys.exit("GAGAL: OverlayController.java berbeda")
open(H, "w", encoding="utf-8").write(h)
open(J, "w", encoding="utf-8").write(j)
print("BERHASIL: gerakan dan gelembung sudah sinkron")
