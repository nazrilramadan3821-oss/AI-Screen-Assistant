// Benda 3D yang dipegang atau dipakai robot saat bermain.
// "di": kanan/kiri = digenggam satu tangan, dua = dipegang dua tangan, kepala, badan, lantai, langit.
// "kanan" = tangan di sisi kanan layar.
function buatBenda({holder,robot,head,arms,M}){
const V=(x,y,z)=>new THREE.Vector3(x,y,z),ATAS=V(0,1,0),sn=Math.sin,cs=Math.cos,ab=Math.abs,PI=Math.PI;
const MAT={};const mt=(c,o)=>o?M(c,o):(MAT[c]||(MAT[c]=M(c,{roughness:.55,metalness:.05})));
const tembus=(c,a)=>new THREE.MeshStandardMaterial({color:c,transparent:true,opacity:a,roughness:.2,depthWrite:false,side:THREE.DoubleSide});
const isi=(p,geo,c,x,y,z)=>{const m=new THREE.Mesh(geo,typeof c=='object'?c:mt(c));m.position.set(x||0,y||0,z||0);p.add(m);return m};
const kotak=(p,c,w,h,d,x,y,z)=>isi(p,new THREE.BoxGeometry(w,h,d),c,x,y,z);
const tabung=(p,c,r1,r2,h,x,y,z)=>isi(p,new THREE.CylinderGeometry(r1,r2,h,24),c,x,y,z);
const bulat=(p,c,r,x,y,z)=>isi(p,new THREE.SphereGeometry(r,20,14),c,x,y,z);
const kerucut=(p,c,r,h,x,y,z)=>isi(p,new THREE.ConeGeometry(r,h,24),c,x,y,z);
const cincin=(p,c,r,t,x,y,z)=>isi(p,new THREE.TorusGeometry(r,t,10,36),c,x,y,z);
const grup=(p,x,y,z)=>{const g=new THREE.Group();g.position.set(x||0,y||0,z||0);p.add(g);return g};
// batang: silinder yang bisa direntangkan dari titik a ke titik b
const batang=(p,c,r)=>isi(p,new THREE.CylinderGeometry(r,r,1,10),c);
const rentang=(m,a,b)=>{const d=b.clone().sub(a),l=d.length()||.001;m.position.copy(a).addScaledVector(d,.5);m.scale.set(1,l,1);m.quaternion.setFromUnitVectors(ATAS,d.divideScalar(l));return m};
const garis=(p,c,r,a,b)=>rentang(batang(p,c,r),a,b);
// arah: putar grup supaya sumbu Y-nya menunjuk ke arah tertentu
const arah=(g,v)=>g.quaternion.setFromUnitVectors(ATAS,v.clone().normalize());
const COKLAT=0x9a5b2b,TUA=0x5a3416,HITAM=0x1b1f2a,PUTIH=0xf5f7ff,MERAH=0xe8323c,KUNING=0xffd23a,HIJAU=0x2fbf5b,BIRU=0x2f8cff,ABU=0x9aa6b8,PERAK=0xdfe6f0,ORANYE=0xff8a1f,PINK=0xff7ab8,UNGU=0x9b4dff;
const ujungPancing=V(0,0,0);
const B={};const def=(nama,di,buat)=>B[nama]={di,buat};

def('pancing','kanan',g=>{const t=garis(g,COKLAT,.055,V(.01,-.25,-.15),V(.05,1.05,.65));const tali=batang(g,PUTIH,.012),pel=bulat(g,MERAH,.11);
return c=>{const u=V(.05,1.05,.65),ikan=c.ada('ikan'),b=ikan?V(u.x+.1*sn(c.T*5),u.y-1.1,u.z):V(u.x+.05,.2-c.R.y+.05*sn(c.T*4),u.z);rentang(tali,u,b);pel.visible=!ikan;pel.position.copy(b);ujungPancing.copy(c.R).add(b)}});
def('ikan','bebas',g=>{const b=bulat(g,ORANYE,.26);b.scale.set(.75,1.35,.55);const e=kerucut(g,ORANYE,.2,.28,0,-.43,0);bulat(g,PUTIH,.07,.06,.17,.13);bulat(g,HITAM,.035,.06,.17,.19);
return c=>{if(c.ada('pancing'))g.position.copy(ujungPancing).add(V(0,-.25,0));else g.position.copy(c.R).add(V(0,.1,.2));g.rotation.z=.35*sn(c.T*7)}});
def('air','lantai',g=>{const k=tabung(g,tembus(0x35a7ff,.5),.62,.62,.08,1.3,.07,1.0);const r=cincin(g,PUTIH,.4,.018,1.3,.13,1.0);r.rotation.x=PI/2;
return c=>{const s=.5+(c.T*.6)%1*.9;r.scale.set(s,s,1)}});
def('kolam','lantai',g=>{tabung(g,tembus(0x35a7ff,.45),1.5,1.5,.85,0,.43,0);const o=[0,1,2].map(i=>{const r=cincin(g,PUTIH,1.45-i*.28,.022,0,.87,0);r.rotation.x=PI/2;return r});const cip=[0,1,2,3,4,5].map(()=>bulat(g,0xbfe8ff,.07));
return c=>{o.forEach((r,i)=>r.position.y=.87+.05*sn(c.T*3+i*2));cip.forEach((m,i)=>{const a=i*1.05,t=(c.T*1.3+i*.37)%1;m.position.set(cs(a)*(1.1+t*.4),.9+sn(t*PI)*.7,sn(a)*(1.1+t*.4))})}});
def('pelampung','badan',g=>{const r=cincin(g,MERAH,.68,.17,0,1.22,0);r.rotation.x=PI/2;for(let i=0;i<4;i++){const a=i*PI/2+PI/4,b=bulat(g,PUTIH,.18,cs(a)*.68,1.22,sn(a)*.68);b.scale.set(1,1.05,1)}});

def('gitar','badan',g=>{const badan=grup(g,-.2,1.28,.7);const a=bulat(badan,ORANYE,.4);a.scale.set(1,1,.32);const b=bulat(badan,ORANYE,.3,.3,.18,0);b.scale.set(1,1,.4);
const lub=tabung(badan,HITAM,.13,.13,.05,.05,.02,.13);lub.rotation.x=PI/2;kotak(badan,TUA,.22,.08,.06,-.16,-.12,.14);const leher=batang(g,TUA,.075),kep=kotak(g,HITAM,.22,.28,.1),senar=batang(g,PUTIH,.014);
return c=>{const p=badan.position,u=c.R.clone();u.z=Math.max(u.z,.65);const d=u.clone().sub(p),l=Math.max(.9,Math.min(1.35,d.length()));d.y+=.12;d.normalize();const e=p.clone().addScaledVector(d,l);
rentang(leher,p.clone().addScaledVector(d,.3),e);kep.position.copy(e);arah(kep,d);rentang(senar,p.clone().add(V(-.18*d.x,-.18*d.y,.17)),e.clone().add(V(0,0,.09)))}});
def('drum','lantai',g=>{const d=(x,y,z,r,w)=>{tabung(g,w,r,r,.36,x,y,z);tabung(g,PUTIH,r*.96,r*.96,.05,x,y+.2,z);const c=cincin(g,PERAK,r,.025,x,y+.19,z);c.rotation.x=PI/2;garis(g,PERAK,.03,V(x,0,z),V(x,y-.18,z))};
d(0,.62,1.25,.42,MERAH);d(-.8,.82,.9,.28,BIRU);const s=tabung(g,KUNING,.42,.42,.035,1.05,1.15,.75);s.rotation.z=-.18;garis(g,PERAK,.025,V(1.05,0,.75),V(1.05,1.15,.75));
return c=>{s.rotation.x=.12*sn(c.T*18)*(c.p<3?1:.4)}});
def('stik','bebas',g=>{const s=[0,1].map(()=>({b:batang(g,KUNING,.04),k:bulat(g,PUTIH,.07)}));
return c=>{[[c.L,V(-.45,1.0,1.15)],[c.R,V(.4,1.0,1.15)]].forEach(([h,t],i)=>{const d=t.clone().sub(h).normalize(),a=h.clone().addScaledVector(d,-.12),b=h.clone().addScaledVector(d,.75);rentang(s[i].b,a,b);s[i].k.position.copy(b)})}});

def('sepeda','badan',g=>{const roda=[-.95,.95].map(z=>{const w=grup(g,0,.42,z),t=cincin(w,HITAM,.42,.075);t.rotation.y=PI/2;const v=cincin(w,PERAK,.34,.022);v.rotation.y=PI/2;for(let i=0;i<4;i++){const a=i*PI/4;garis(w,PERAK,.016,V(0,cs(a)*.36,sn(a)*.36),V(0,-cs(a)*.36,-sn(a)*.36))}return w});
for(const x of[-.34,.34]){garis(g,MERAH,.05,V(x,.42,-.95),V(x,.75,-.25));garis(g,MERAH,.05,V(x,.75,-.25),V(x,.42,.25));garis(g,MERAH,.05,V(x,.42,.25),V(x,.42,-.95));garis(g,MERAH,.05,V(x,.75,-.25),V(0,1.05,.75))}
garis(g,MERAH,.06,V(0,.42,.95),V(0,1.05,.75));kotak(g,HITAM,.4,.1,.42,0,1.02,-.45);garis(g,MERAH,.05,V(0,.7,-.28),V(0,1,-.42));const st=batang(g,MERAH,.05),setir=batang(g,HITAM,.055),bel=bulat(g,KUNING,.1);
return c=>{roda.forEach(w=>w.rotation.x=c.T*7);const t=c.tengah.clone();t.z=Math.max(.65,t.z);t.y=Math.max(1.15,t.y);rentang(st,V(0,1.05,.75),t);rentang(setir,t.clone().add(V(-.7,0,0)),t.clone().add(V(.7,0,0)));bel.position.copy(t).add(V(.4,.13,0))}});

def('balon','dua',g=>{const b=bulat(g,M(MERAH,{roughness:.15}),.4);const k=kerucut(g,MERAH,.1,.14);
return c=>{const s=.55+Math.min(c.p/6,1)*.6+.03*sn(c.T*9);b.scale.set(s,s*1.15,s);b.position.set(0,-.3,.5+.2*s);k.position.set(0,-.3-.47*s,.5+.2*s)}});
def('balontali','kanan',g=>{const b=bulat(g,M(MERAH,{roughness:.15}),.38);b.scale.set(1,1.2,1);const t=batang(g,PUTIH,.014),k=kerucut(g,MERAH,.1,.14);
return c=>{const u=V(.05+.15*sn(c.T*2),1.25+.12*sn(c.T*2.7),0);b.position.copy(u);k.position.copy(u).add(V(0,-.5,0));rentang(t,V(0,0,0),k.position)}});
def('meletus','langit',g=>{const w=[MERAH,KUNING,HIJAU,BIRU,PINK,UNGU],s=[];for(let i=0;i<24;i++)s.push(kotak(g,w[i%6],.14,.09,.03));
return c=>{s.forEach((m,i)=>{const a=i*2.4,t=(c.p*.8+i*.013)%1.4,r=.2+t*1.1;m.position.set(cs(a)*r*1.2,2.2+sn(a)*r-t*t*.5,1.3);m.rotation.set(c.T*3+i,c.T*2,i)})}});

def('kamera','dua',g=>{const k=grup(g,0,-.2,.3);kotak(k,HITAM,.72,.46,.3);kotak(k,PERAK,.72,.1,.32,0,.2,0);const l=tabung(k,HITAM,.17,.17,.2,.05,-.04,.22);l.rotation.x=PI/2;const ll=tabung(k,M(0x3fa8ff,{roughness:.05,metalness:.7}),.11,.11,.03,.05,-.04,.33);ll.rotation.x=PI/2;kotak(k,MERAH,.12,.08,.12,-.24,.29,0);
const f=bulat(k,new THREE.MeshBasicMaterial({color:0xffffff}),.15,.27,.32,.1);return c=>{f.visible=(c.T%1.6)<.18}});
def('kacamata','kepala',g=>{for(const x of[-.28,.28]){const l=tabung(g,HITAM,.22,.22,.05,x,.08,.97);l.rotation.x=PI/2;cincin(g,KUNING,.22,.025,x,.08,.99)}kotak(g,KUNING,.14,.04,.04,0,.1,.98)});

def('topikoki','kepala',g=>{tabung(g,PUTIH,.44,.42,.24,0,.8,0);for(const[x,y,z,r]of[[-.28,.98,0,.23],[.28,.98,0,.23],[0,1.06,.05,.27],[0,.96,.24,.22]])bulat(g,PUTIH,r,x,y,z)});
def('panci','lantai',g=>{kotak(g,ABU,1.0,.5,.7,.15,.25,1.2);const a=bulat(g,ORANYE,.15,.15,.53,1.2);a.scale.set(2,.3,1.6);tabung(g,PERAK,.4,.36,.42,.15,.8,1.2);const s=tabung(g,ORANYE,.37,.37,.03,.15,1.02,1.2);const r=cincin(g,HITAM,.41,.03,.15,1.02,1.2);r.rotation.x=PI/2;
const u=[0,1,2].map(()=>bulat(g,tembus(0xffffff,.45),.1));return c=>u.forEach((m,i)=>{const t=(c.T*.6+i/3)%1;m.position.set(.15+.25*sn(i*2+c.T),1.15+t*.7,1.2);m.scale.setScalar(.6+t)})});
def('sendok','bebas',g=>{const t=batang(g,COKLAT,.045),u=bulat(g,COKLAT,.14);u.scale.set(1,.55,1);return c=>{const d=V(.15,1.08,1.2).sub(c.R).normalize(),b=c.R.clone().addScaledVector(d,.75);rentang(t,c.R.clone().addScaledVector(d,-.15),b);u.position.copy(b)}});

def('sapu','bebas',g=>{const t=batang(g,COKLAT,.05),k=grup(g);kotak(k,KUNING,.62,.3,.22,0,.19,0);kotak(k,MERAH,.64,.09,.24,0,.37,0);for(let i=-3;i<=3;i++)kotak(k,0xd9a520,.035,.14,.24,i*.085,.07,0);
const debu=[0,1,2,3,4].map(()=>bulat(g,tembus(0xc9b79c,.75),.08));
return c=>{const x=Math.max(-1.1,Math.min(1.1,c.tengah.x*1.8+.2*sn(c.T*6))),f=V(x,0,1.15);k.position.copy(f);const p=V(x,.4,1.15),d=c.R.clone().sub(p);rentang(t,p,p.clone().addScaledVector(d,1.18));debu.forEach((m,i)=>{const s=(c.T+i*.2)%1;m.position.set(x+(i-2)*.22*(1+s),.1+s*.4,1.35+s*.2);m.scale.setScalar(1.3-s)})}});

def('sayap','badan',g=>{for(const s of[-1,1]){const w=kotak(g,MERAH,1.35,.13,.55,s*1.2,1.62,-.2);w.rotation.z=s*.08;kotak(g,PUTIH,.28,.15,.57,s*1.62,1.655,-.2);bulat(g,KUNING,.11,s*1.9,1.68,-.2)}
kotak(g,MERAH,.12,.6,.4,0,1.55,-.85);kotak(g,MERAH,.9,.1,.32,0,1.35,-.85);const pr=grup(g,0,1.15,.55);pr.scale.setScalar(.65);kotak(pr,KUNING,.95,.11,.04);kotak(pr,KUNING,.11,.95,.04);bulat(pr,HITAM,.11);return c=>{pr.rotation.z=c.T*22}});
def('awan','langit',g=>{const a=[0,1,2].map(()=>{const k=grup(g);for(const[x,y,r]of[[0,0,.25],[.27,-.04,.18],[-.27,-.05,.17]])bulat(k,PUTIH,r,x,y,0);return k});return c=>a.forEach((k,i)=>{k.position.set(((c.T*.55+i*1.4)%4.2)-2.1,[3.1,.9,2.1][i],-1.4);k.scale.setScalar(.85)})});

def('roket','badan',g=>{const api=[];for(const x of[-.72,.72]){tabung(g,PERAK,.24,.24,.95,x,1.5,-.35);kerucut(g,MERAH,.25,.36,x,2.15,-.35);tabung(g,HITAM,.2,.26,.16,x,.95,-.35);const a=grup(g,x,.88,-.35);const o=kerucut(a,new THREE.MeshBasicMaterial({color:ORANYE}),.2,.7,0,-.35,0);o.rotation.x=PI;const i=kerucut(a,new THREE.MeshBasicMaterial({color:KUNING}),.11,.45,0,-.22,.1);i.rotation.x=PI;api.push(a)}
return c=>api.forEach((a,i)=>{const s=.8+.35*ab(sn(c.T*19+i));a.scale.set(1,s,1)})});
def('helm','kepala',g=>{const k=bulat(g,tembus(0x9fd8ff,.2),1.28,0,.08,.05);k.renderOrder=2;const r=cincin(g,PERAK,.5,.07,0,-.82,0);r.rotation.x=PI/2});
def('bulan','lantai',g=>{tabung(g,0x6b7085,1.75,1.9,.2,0,-.07,0);for(const[x,z,r]of[[-1.2,.6,.28],[1.15,.75,.22],[.2,1.35,.17],[-.5,-1.2,.3]]){const k=cincin(g,0x40445a,r,.05,x,.05,z);k.rotation.x=PI/2}bulat(g,KUNING,.28,-1.35,3.2,-1)});
def('bendera','kanan',g=>{const k=grup(g);garis(k,PERAK,.04,V(0,-.4,0),V(0,1.25,0));bulat(k,KUNING,.08,0,1.3,0);const a=kotak(k,MERAH,.75,.26,.04,.4,1.08,0),b=kotak(k,PUTIH,.75,.26,.04,.4,.82,0);
return c=>{a.rotation.y=.25*sn(c.T*6);b.rotation.y=.25*sn(c.T*6+.5)}});

def('ikatkepala','kepala',g=>{const r=cincin(g,MERAH,.87,.09,0,.37,0);r.rotation.x=PI/2;r.scale.set(1.04,.98,1);const t=[0,1].map(i=>kotak(g,MERAH,.45,.12,.04,-1.0,.32-i*.17,-.3));return c=>t.forEach((m,i)=>m.rotation.z=.35*sn(c.T*8+i*1.7)+(i?.35:-.1))});
const diTangan=(nama,buat,v)=>def(nama,'kanan',g=>{const k=grup(g),f=buat(k);return c=>{arah(k,c.lengan(v));if(f)f(c,k)}});
diTangan('pedang',k=>{kotak(k,PERAK,.14,1.15,.05,0,.75,0);kerucut(k,PERAK,.075,.2,0,1.42,0);kotak(k,KUNING,.42,.08,.12,0,.15,0);tabung(k,HITAM,.06,.06,.35,0,-.03,0)},V(.05,.95,.35));

def('kanvas','lantai',g=>{const e=grup(g,1.2,0,.55);e.rotation.y=-.3;for(const x of[-.42,.42])garis(e,COKLAT,.04,V(x*1.2,0,0),V(x*.5,2.15,0));garis(e,COKLAT,.04,V(0,0,-.55),V(0,1.9,-.05));kotak(e,COKLAT,1.05,.08,.14,0,.92,.05);kotak(e,PUTIH,.95,.95,.06,0,1.45,.06);
const w=[BIRU,BIRU,HIJAU,KUNING,MERAH,ORANYE,UNGU],s=[[-.2,1.75,.5,.16],[.16,1.66,.42,.13],[0,1.15,.8,.2],[.22,1.75,.17,.17],[-.1,1.38,.26,.26],[.02,1.52,.28,.1],[.25,1.32,.16,.2]].map((q,i)=>kotak(e,w[i],q[2],q[3],.02,q[0],q[1],.11+i*.002));
return c=>s.forEach((m,i)=>{const n=c.bagian*2+Math.min(2,c.p/2.5)+1;m.visible=i<n})});
diTangan('kuas',k=>{tabung(k,COKLAT,.035,.045,.75,0,.22,0);tabung(k,PERAK,.06,.05,.13,0,.65,0);const u=kerucut(k,BIRU,.08,.24,0,.82,0)},V(.3,.65,.6));
def('palet','kiri',g=>{const k=grup(g,-.08,-.12,.2);const p=tabung(k,0xd9a566,.4,.4,.06);p.rotation.x=PI/2;p.scale.set(1.15,1,.85);[MERAH,KUNING,HIJAU,BIRU,UNGU].forEach((w,i)=>{const a=i*1.15+.4;bulat(k,w,.085,cs(a)*.27,sn(a)*.2,.05)})});

def('layangan','langit',g=>{const k=grup(g);const s=new THREE.Shape();s.moveTo(0,.5);s.lineTo(.38,.1);s.lineTo(0,-.42);s.lineTo(-.38,.1);const d=new THREE.ShapeGeometry(s);isi(k,d,new THREE.MeshBasicMaterial({color:MERAH,side:THREE.DoubleSide}));garis(k,KUNING,.025,V(0,.5,.02),V(0,-.42,.02));garis(k,KUNING,.025,V(-.38,.1,.02),V(.38,.1,.02));
const ek=[0,1,2,3].map(i=>kotak(k,[KUNING,HIJAU,BIRU,PINK][i],.17,.09,.03)),t=batang(g,PUTIH,.012);
return c=>{k.position.set(1.15+.28*sn(c.T*1.4),3.12+.18*sn(c.T*2.3),.2);k.rotation.z=-.3+.2*sn(c.T*1.9);ek.forEach((m,i)=>m.position.set(.1*sn(c.T*7-i),-.55-i*.17,0));rentang(t,c.R,k.position)}});

diTangan('raket',k=>{tabung(k,HITAM,.055,.055,.35,0,.05,0);tabung(k,PERAK,.028,.028,.35,0,.38,0);const r=cincin(k,MERAH,.3,.04,0,.85,0);r.scale.set(1,1.15,1);for(let i=-2;i<=2;i++){kotak(k,PUTIH,.012,.62-ab(i)*.07,.012,i*.095,.85,0);kotak(k,PUTIH,.54-ab(i)*.07,.012,.012,0,.85+i*.11,0)}},V(.2,.92,.25));
def('kok','langit',g=>{const k=grup(g);const b=kerucut(k,PUTIH,.17,.3,0,.08,0);b.rotation.x=PI;bulat(k,MERAH,.09,0,-.1,0);return c=>{const t=(c.T*.8)%2,u=t<1?t:2-t;k.position.set(1.5-u*2.8,2.5+sn(u*PI)*.9,1.0);k.rotation.z=t<1?-1.2:1.2}});

def('barbel','bebas',g=>{const t=batang(g,PERAK,.065),p=[0,1,2,3].map(i=>tabung(g,i<2?HITAM:MERAH,i<2?.36:.25,i<2?.36:.25,.15));
return c=>{const d=c.R.clone().sub(c.L).normalize(),m=c.tengah,h=Math.max(1.15,c.R.distanceTo(c.L)/2+.35),a=m.clone().addScaledVector(d,-h),b=m.clone().addScaledVector(d,h);rentang(t,a,b);[[a,.1],[b,-.1],[a,-.07],[b,.07]].forEach(([q,s],i)=>{p[i].position.copy(q).addScaledVector(d,s);arah(p[i],d)})}});

def('topisulap','kiri',g=>{const k=grup(g,0,.08,.15);tabung(k,HITAM,.3,.27,.48);tabung(k,HITAM,.46,.46,.05,0,.25,0);tabung(k,MERAH,.31,.3,.1,0,.14,0);tabung(k,0x000000,.25,.25,.02,0,.28,0);k.rotation.x=.35});
def('kelinci','kiri',g=>{const k=grup(g,0,.4,.15);bulat(k,PUTIH,.24,0,.1,0);for(const x of[-.1,.1]){const t=bulat(k,PUTIH,.09,x,.46,0);t.scale.set(.8,2.6,.6);const d=bulat(k,PINK,.045,x,.48,.05);d.scale.set(.8,3,.5);bulat(k,HITAM,.035,x*.8,.15,.22)}bulat(k,PINK,.04,0,.06,.24);return c=>{k.position.y=.28+Math.min(1,c.p)*.24+.05*ab(sn(c.T*5))}});
diTangan('tongkat',k=>{tabung(k,HITAM,.045,.045,.85,0,.3,0);tabung(k,PUTIH,.048,.048,.18,0,.8,0);const b=[0,1,2,3].map(()=>isi(k,new THREE.OctahedronGeometry(.09),new THREE.MeshBasicMaterial({color:KUNING})));return c=>b.forEach((m,i)=>{const a=c.T*5+i*PI/2;m.position.set(cs(a)*.24,.95+sn(a*1.3)*.2,sn(a)*.24);m.rotation.y=a})},V(.05,.9,.45));
diTangan('baton',k=>{bulat(k,COKLAT,.09,0,0,0);tabung(k,PUTIH,.018,.032,1.0,0,.52,0)},V(.05,.85,.55));
def('not','langit',g=>{const w=[KUNING,PINK,HIJAU,0x5ff3ff],n=w.map(c=>{const k=grup(g),m=new THREE.MeshBasicMaterial({color:c});const h=bulat(k,m,.12);h.scale.set(1.2,.85,.7);kotak(k,m,.035,.42,.035,.12,.21,0);kotak(k,m,.2,.08,.035,.21,.4,0);return k});
return c=>n.forEach((k,i)=>{const t=(c.T*.4+i/4)%1,s=i%2?1:-1;k.position.set(s*(1.25+.2*sn(c.T*2+i)),1.5+t*1.9,.4);k.scale.setScalar(sn(t*PI)*.9+.2)})});

def('telinga','kepala',g=>{for(const s of[-1,1]){const a=kerucut(g,ORANYE,.28,.55,s*.52,.82,.25);a.rotation.z=-s*.4;const b=kerucut(g,PINK,.15,.34,s*.52,.8,.4);b.rotation.z=-s*.4;for(let i=0;i<3;i++){const k=garis(g,PUTIH,.014,V(s*.55,-.2-i*.09,.84),V(s*.98,-.14-i*.14,.82))}}});
def('ekor','badan',g=>{const s=[];for(let i=0;i<10;i++)s.push(bulat(g,ORANYE,.15-i*.006));return c=>s.forEach((m,i)=>m.position.set(.4+i*.12+.09*i*sn(c.T*3)*.35,1.05+i*i*.012,-.3))});
def('benang','lantai',g=>{const k=grup(g,0,.34,1.05);bulat(k,PINK,.33);for(let i=0;i<4;i++){const r=cincin(k,0xd9458a,.335,.018);r.rotation.set(i*.8,i*1.3,0)}const t=batang(g,PINK,.018);return c=>{k.position.x=.7*sn(c.T*1.6);k.rotation.z=-k.position.x*3;rentang(t,V(-1.1,.04,.9),k.position.clone().add(V(0,-.25,0)))}});

// ===== Benda tambahan untuk adegan buatan AI =====
def('payung','kanan',g=>{const t=batang(g,PERAK,.035),k=grup(g);const a=isi(k,new THREE.ConeGeometry(.9,.45,8,1,true),new THREE.MeshStandardMaterial({color:UNGU,side:THREE.DoubleSide,flatShading:true}));bulat(k,KUNING,.07,0,.26,0);return c=>{const u=V(.5,3.4,.2).sub(c.R);k.position.copy(u);k.rotation.z=-.2;a.rotation.y=c.T;rentang(t,V(0,-.15,0),u)}});
def('hujan','langit',g=>{const s=[];for(let i=0;i<26;i++)s.push(kotak(g,tembus(0x7fc8ff,.85),.03,.2,.03));return c=>s.forEach((m,i)=>m.position.set(((i*.618)%1)*3.6-1.8,3.8-((c.T*1.6+i*.137)%1)*3.7,((i*.371)%1)*2-.6))});
def('buku','dua',g=>{const k=grup(g,0,-.25,.35);for(const s of[-1,1]){const h=grup(k);h.rotation.y=-s*.28;kotak(h,BIRU,.5,.66,.05,s*.25,0,0);kotak(h,PUTIH,.45,.58,.03,s*.25,0,-.035);kotak(h,KUNING,.3,.07,.02,s*.25,.12,.035)}k.rotation.x=-.2});
diTangan('eskrim',k=>{const a=kerucut(k,0xd99a4e,.2,.55,0,.1,0);a.rotation.x=PI;bulat(k,PINK,.24,0,.48,0);bulat(k,0xfff1c4,.19,0,.75,0);bulat(k,MERAH,.08,0,.95,0)},V(.1,1,.15));
diTangan('bunga',k=>{garis(k,HIJAU,.03,V(0,-.15,0),V(0,.7,0));for(let i=0;i<6;i++){const a=i*PI/3;bulat(k,PINK,.14,cs(a)*.2,.75+sn(a)*.2,0)}bulat(k,KUNING,.13,0,.75,.08)},V(.2,1,.2));
diTangan('mikrofon',k=>{tabung(k,HITAM,.075,.055,.5,0,.1,0);bulat(k,M(PERAK,{metalness:.7,roughness:.35}),.17,0,.47,0)},V(-.6,.8,.35));
def('hp','kanan',g=>{const k=grup(g,0,.15,.18);kotak(k,HITAM,.34,.62,.07);kotak(k,new THREE.MeshBasicMaterial({color:0x5ff3ff}),.28,.52,.02,0,0,.045)});
diTangan('palu',k=>{tabung(k,COKLAT,.05,.05,.75,0,.22,0);kotak(k,ABU,.55,.26,.26,0,.68,0)},V(.4,.85,.35));
def('teropong','dua',g=>{const k=grup(g,0,.1,.25);for(const x of[-.2,.2]){const a=tabung(k,HITAM,.15,.19,.6,x,0,0);a.rotation.x=-PI/2;const l=tabung(k,M(0x3fa8ff,{metalness:.7,roughness:.1}),.14,.14,.03,x,0,.31);l.rotation.x=PI/2}kotak(k,ABU,.2,.1,.2)});
def('piala','dua',g=>{const k=grup(g,0,-.3,.35),e=M(KUNING,{metalness:.2,roughness:.3,emissive:0x5a4300});tabung(k,e,.32,.16,.42,0,.22,0);tabung(k,e,.05,.05,.2,0,-.08,0);tabung(k,TUA,.22,.26,.14,0,-.24,0);for(const s of[-1,1])cincin(k,e,.14,.035,s*.33,.24,0)});
def('kado','dua',g=>{const k=grup(g,0,-.25,.38);kotak(k,HIJAU,.65,.55,.45);kotak(k,MERAH,.13,.57,.47);kotak(k,MERAH,.67,.12,.47);for(const s of[-1,1]){const p=cincin(k,MERAH,.12,.045,s*.12,.37,0);p.rotation.z=s*.6}});
def('kue','dua',g=>{const k=grup(g,0,-.3,.4);tabung(k,PERAK,.48,.48,.05,0,-.16,0);tabung(k,PINK,.38,.38,.3);tabung(k,PUTIH,.4,.4,.08,0,.18,0);tabung(k,BIRU,.035,.035,.24,0,.34,0);const a=kerucut(k,new THREE.MeshBasicMaterial({color:ORANYE}),.07,.16,0,.54,0);return c=>{a.scale.y=.8+.35*ab(sn(c.T*13))}});
diTangan('gelas',k=>{tabung(k,tembus(0xcfeeff,.5),.2,.16,.45,0,.15,0);tabung(k,ORANYE,.17,.15,.32,0,.1,0);garis(k,MERAH,.022,V(0,.1,0),V(.14,.62,0))},V(0,1,.05));
def('senter','kanan',g=>{const k=grup(g,0,0,.2);const a=tabung(k,ABU,.1,.1,.5);a.rotation.x=PI/2;const b=tabung(k,KUNING,.17,.11,.18,0,0,.32);b.rotation.x=PI/2;const s=kerucut(k,tembus(0xfff3a0,.35),.5,1.4,0,0,1.05);s.rotation.x=-PI/2;return c=>{k.rotation.y=.5*sn(c.T*2)}});
def('mahkota','kepala',g=>{const e=M(KUNING,{metalness:.2,roughness:.3,emissive:0x5a4300});isi(g,new THREE.CylinderGeometry(.46,.42,.22,24,1,true),new THREE.MeshStandardMaterial({color:KUNING,side:THREE.DoubleSide}),0,.9,0);for(let i=0;i<6;i++){const a=i*PI/3;kerucut(g,e,.1,.28,cs(a)*.44,1.12,sn(a)*.44);bulat(g,i%2?MERAH:BIRU,.06,cs(a+.5)*.47,.9,sn(a+.5)*.47)}});
def('jubah','badan',g=>{const k=grup(g,0,2.0,-.45);const m=isi(k,new THREE.CylinderGeometry(.55,1.25,1.65,20,1,true,PI*.5,PI),new THREE.MeshStandardMaterial({color:MERAH,side:THREE.DoubleSide}),0,-.82,.12);return c=>{k.rotation.x=.2+.14*sn(c.T*5)}});
def('pohon','lantai',g=>{tabung(g,COKLAT,.17,.22,1.5,-1.35,.75,-.4);for(const[x,y,r]of[[-1.35,1.95,.6],[-1.05,1.65,.38],[-1.65,1.7,.38]])bulat(g,HIJAU,r,x,y,-.4);for(const[x,y]of[[-1.1,2.1],[-1.55,1.8],[-1.2,1.65]])bulat(g,MERAH,.1,x,y,.2)});
def('api','lantai',g=>{for(let i=0;i<3;i++){const k=tabung(g,COKLAT,.1,.1,.9,0,.12,1.15);k.rotation.set(0,i*PI/3,PI/2)}const a=[[ORANYE,.32,.75],[KUNING,.19,.5],[MERAH,.2,.5]].map(([w,r,h],i)=>kerucut(g,new THREE.MeshBasicMaterial({color:w}),r,h,i==2?.2:0,.15+h/2,1.15+i*.08));return c=>a.forEach((m,i)=>m.scale.set(1,.85+.25*ab(sn(c.T*9+i*2)),1))});
def('bola','lantai',g=>{const b=bulat(g,PUTIH,.32);const t=[0,1,2,3,4].map(i=>bulat(b,HITAM,.1,cs(i*1.26)*.22,sn(i*1.26)*.22,.18));return c=>{b.position.set(.85*sn(c.T*2),.34+ab(sn(c.T*5))*.35,1.15);b.rotation.z=-b.position.x*3}});
def('bantal','kepala',g=>{const a=bulat(g,0xcfe0ff,.45,.85,-.55,-.15);a.scale.set(1.35,.7,1);a.rotation.z=.5});
def('zzz','langit',g=>{const z=[0,1,2].map(()=>{const k=grup(g),m=new THREE.MeshBasicMaterial({color:0xbfe0ff});kotak(k,m,.3,.06,.04,0,.13,0);kotak(k,m,.3,.06,.04,0,-.13,0);const d=kotak(k,m,.36,.06,.04);d.rotation.z=.75;return k});return c=>z.forEach((k,i)=>{const t=(c.T*.35+i/3)%1;k.position.set(.9+t*.7,2.4+t*1.2,.5);k.scale.setScalar(.35+t*.75)})});
def('sarung','bebas',g=>{const s=[0,1].map(()=>{const k=grup(g);bulat(k,MERAH,.3);bulat(k,MERAH,.13,.2,-.05,.12);tabung(k,PUTIH,.18,.18,.14,0,-.27,0);return k});return c=>{s[0].position.copy(c.L);s[1].position.copy(c.R)}});

// ===== Tampilkan sesuai daftar =====
const jadi={},_a=V(0,0,0),_b=V(0,0,0);
function genggam(i){return robot.worldToLocal(arms[i].el.localToWorld(V(0,-.52,.06)))}
function tampil(daftar,T,p,bagian){const aktif=new Set(daftar.filter(n=>B[n]));
for(const n in jadi)jadi[n].g.visible=aktif.has(n);if(!aktif.size)return;
holder.updateMatrixWorld(true);const L=genggam(0),R=genggam(1);
const c={T,p,bagian,L,R,tengah:L.clone().add(R).multiplyScalar(.5),ada:n=>aktif.has(n),
// lengan: arah benda genggam, mengikuti ayunan lengan bawah
lengan:v=>{const e=robot.worldToLocal(arms[1].el.localToWorld(V(0,0,0))),f=R.clone().sub(e).normalize();return v.clone().normalize().addScaledVector(f,.18)}};
// pancing dihitung lebih dulu karena ikan menggantung di ujungnya
for(const n of[...aktif].sort((x,y)=>(y=='pancing')-(x=='pancing'))){const d=B[n];let j=jadi[n];
if(!j){const induk=d.di=='kepala'?head:d.di=='lantai'||d.di=='langit'?holder:robot,g=grup(induk);j=jadi[n]={g,gerak:d.buat(g)}}
j.g.visible=true;if(d.di=='kanan')j.g.position.copy(R);else if(d.di=='kiri')j.g.position.copy(L);else if(d.di=='dua')j.g.position.copy(c.tengah);
if(j.gerak)j.gerak(c)}}
return{tampil,nama:Object.keys(B)}}
