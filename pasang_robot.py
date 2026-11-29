import subprocess, sys
P = "app/src/main/assets/robot3d.html"
h = subprocess.check_output(["git", "show", "454bcf2:" + P]).decode("utf-8")

BARU = r"""const AS=(o,x,z,e)=>{o.Lsx=o.Rsx=x;o.Lsz=o.Rsz=z;o.Lex=o.Rex=e};
const add=(k,f,fn)=>{POSES[k]={n:k,f,fn}};
add('goyang','happy',(t,o)=>{const w=sn(t*6);o.rz=.18*w;o.hz=-.2*w;AS(o,-.3,.8,-1.2);o.Lh=.2*w;o.Rh=-.2*w});
add('hore','happy',(t,o)=>{const w=ab(sn(t*6));AS(o,0,2.5+.3*w,-.2);o.y=.15*w});
add('bola','open',(t,o)=>{const w=Math.max(0,sn(t*5));o.Rh=-.9*w;o.Rk=.5*(1-w);AS(o,-.2,.6,-.5);o.hx=.25});
add('kupu','wow',(t,o)=>{o.hy=.6*sn(t*1.7);o.hx=-.25;o.ry=.35*sn(t*1.7);AS(o,-1.8,.4+.3*sn(t*3.4),-.3);o.y=.12*Math.max(0,sn(t*3.4))});
add('tepuk','happy',(t,o)=>{AS(o,-1.2,-.3+.45*ab(sn(t*9)),-.7);o.y=.03*ab(sn(t*9))});
add('hormat','open',(t,o)=>{o.Rsz=1.5;o.Rsx=-.4;o.Rex=-2;o.Lsz=.05});
add('sedih','sleep',(t,o)=>{o.hx=.4;o.rx=.08;AS(o,.1,.05,0);o.hy=.15*sn(t)});
add('malu','wink',(t,o)=>{AS(o,-1,-.15,-1.9);o.hz=.22;o.ry=.3*sn(t*2)});
add('pikir','open',(t,o)=>{o.Rsx=-.8;o.Rsz=-.1;o.Rex=-2.1;o.Lsx=-.5;o.Lsz=-.2;o.Lex=-1.3;o.hz=.18;o.hy=.2*sn(t)});
add('tinju','open',(t,o)=>{const w=sn(t*8);AS(o,0,.25,0);o.Lsx=-.4-1.1*Math.max(0,w);o.Rsx=-.4-1.1*Math.max(0,-w);o.Lex=-1.8*(1-Math.max(0,w));o.Rex=-1.8*(1-Math.max(0,-w));o.ry=.15*w});
add('tendang','happy',(t,o)=>{const w=Math.max(0,sn(t*4));o.Rh=-1.2*w;o.rx=-.15*w;AS(o,-.2,1.1,-.3)});
add('robot','open',(t,o)=>{const a=Math.floor(t*2)%2;o.Lsx=a?-1.5:0;o.Rsx=a?0:-1.5;o.Lex=o.Rex=-1.5;o.Lsz=o.Rsz=.25;o.hy=a?.5:-.5});
add('terbang','wow',(t,o)=>{o.y=.35+.12*sn(t*3);AS(o,0,1.5+.5*sn(t*10),0);o.Lk=o.Rk=.5;o.rx=.15});
add('jongkok','open',(t,o)=>{const k=(1-Math.cos(t*4))/2;o.y=-.35*k;o.Lh=o.Rh=-.9*k;o.Lk=o.Rk=1.6*k;AS(o,-1.4*k,.2,0)});
add('tidur','sleep',(t,o)=>{o.y=-.9;o.Lh=o.Rh=-1.5;o.Lk=o.Rk=.25;o.hx=.3+.05*sn(t*1.5);o.hz=.35;AS(o,-.4,.15,-.3)});
add('geleng','open',(t,o)=>{o.hy=.55*sn(t*7);AS(o,0,.2,0)});
const bola=new THREE.Mesh(new THREE.SphereGeometry(.24,20,14),M(0xff8a1f));S.add(bola);
const kupu=new THREE.Group();S.add(kupu);
const sayap=[-1,1].map(s=>{const g=G(kupu,0,0,0),m=new THREE.Mesh(new THREE.CircleGeometry(.16,16),new THREE.MeshBasicMaterial({color:0xff8a1f,side:THREE.DoubleSide}));m.position.x=s*.15;g.add(m);return g});
function benda(){bola.visible=cur=='bola';kupu.visible=cur=='kupu';
bola.position.set(.6,.25+ab(sn(T*5))*.6,.9);kupu.position.set(1.3*sn(T*1.7),3+.25*sn(T*4),.9);
sayap[0].rotation.y=-ab(sn(T*14));sayap[1].rotation.y=ab(sn(T*14))}
"""

def ganti(lama, baru):
    global h
    if h.count(lama) != 1:
        sys.exit("GAGAL, penanda tidak cocok: " + lama[:30])
    h = h.replace(lama, baru)

ganti("const TH=[", BARU + "const TH=[")
a = h.index("const ACT=[")
b = h.index("\n", a)
h = h[:a] + "const ACT=['stand','hore','wave','dance','look','stretch','spin','tidur','jump','goyang','nod','run','bola','kupu'];" + h[b:]
ganti("R.render(S,C)", "benda();R.render(S,C)")
open(P, "w", encoding="utf-8").write(h)
print("BERHASIL: robot3d.html, 12441 byte, gerakan baru terpasang" if False else "BERHASIL: robot3d.html, %d byte, gerakan baru terpasang" % len(h.encode()))
