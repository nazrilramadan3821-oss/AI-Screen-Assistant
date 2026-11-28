/* robot-expressions.js - wajah ekspresi robot (68 ekspresi, kedip, lirik, mulut bicara)
   Taruh di app/src/main/assets/, muat SETELAH three.min.js. Tersedia sebagai window.RobotFace.
   Dibungkus IIFE supaya nama D, EX, V, R, dll tidak bentrok dengan kode robot3d.html. */
(function(){
/* ===== RobotFace: salin bagian ini ke robot-expressions.js untuk dipakai di proyek ===== */
const D={ew:1,eh:1,er:.85,es:0,el:0,eb:0,ea:0,eH:0,eS:0,eX:0,eP:0,ey:0,wk:0,ru:1,lx:0,ly:0,
mw:.45,mo:0,mc:0,mr:0,mt:0,mv:0,mk:0,my:0,bl:0,tr:0,sw:0,zz:0,sp:0,qm:0,bn:0,sh:0,sy:0,pu:0};
const EX={
happy:{ea:1,mw:.5,mc:.9,bl:.25},laughing:{ea:1,mw:.6,mo:.8,mc:.8,mt:.6,bn:1,bl:.3},
excited:{eS:1,mw:.55,mo:.7,mc:.9,sp:1,bn:.7},sad:{es:-1,el:.25,eh:.9,mw:.35,mc:-.9,ly:.4},
crying:{es:-.8,el:.2,eh:.85,mw:.4,mo:.5,mc:-.8,mv:.4,tr:1,sh:.3,ly:.3},
angry:{es:1.3,el:.35,eh:.9,mw:.45,mc:-.7,mo:.1,sh:.2},
surprised:{ew:1.1,eh:1.25,er:1,mw:.18,mo:.7,mr:1},shocked:{ew:1.25,eh:1.5,er:1,mw:.28,mo:1.2,mr:1,sh:.6},
confused:{ru:.7,es:.3,mw:.4,mv:1,mk:.4,sy:1,qm:1},thinking:{el:.15,lx:-.6,ly:-.8,mw:.25,mk:.6,pu:.3},
sleepy:{el:.5,mw:.22,mo:.9,mr:1,sy:.7},love:{eH:1,mw:.5,mc:.9,bl:.6,pu:1},
shy:{eh:.8,ly:.9,lx:.4,mw:.2,mc:.4,bl:1,sy:.4},wink:{wk:1,mw:.5,mc:.8,mk:.3,bl:.2},
playful:{wk:1,mw:.5,mo:.2,mc:.8,mt:1,bl:.2,sy:.6},focused:{eh:.7,ew:1.05,es:.3,el:.15,mw:.35},
bored:{el:.5,eh:.8,mw:.3,mc:-.1,mk:-.2,ly:.2},proud:{el:.2,eh:.95,mw:.5,mc:.6,mk:.5,ly:-.2,pu:.3},
worried:{es:-1,el:.1,mw:.35,mv:.5,mc:-.3,mo:.1,sw:1,sh:.15},peaceful:{ea:-1,mw:.4,mc:.6},
neutral:{mc:.2},smile_soft:{mc:.5,mw:.4},grin:{ea:1,mw:.65,mo:.55,mc:.9},
giggle:{ea:1,mw:.3,mo:.25,mc:.7,bl:.6,bn:.6},joyful:{eh:1.1,ea:.6,mw:.55,mo:.6,mc:.9,mt:.4,bn:.5,sp:.5},
starstruck:{eS:1,mw:.3,mo:.8,mr:1,sp:1,pu:.8},grateful:{ea:1,mw:.35,mc:.7,bl:.7},
hopeful:{ew:1.1,eh:1.2,ly:-.7,mw:.3,mc:.5,sp:.5},curious:{ru:1.25,ew:.95,lx:.5,ly:-.4,mw:.2,mo:.25,mr:1,sy:.8},
suspicious:{eh:.45,ew:1.15,el:.3,es:.4,mw:.4,mc:-.15,mk:.3,lx:.8},skeptical:{eh:.9,el:.1,ru:.55,mw:.35,mc:-.2,mk:-.6},
determined:{eh:.9,es:.8,el:.2,mw:.4,mc:.1,pu:.4},mischievous:{eh:.7,es:.9,el:.25,mw:.6,mc:.9,mk:.4,mt:.3},
smug:{el:.45,eh:.85,mw:.5,mc:.4,mk:.8},embarrassed:{eh:.8,ly:.8,lx:.6,mw:.35,mv:.8,mc:.1,bl:1,sw:1},
nervous:{ew:1.1,eh:1.1,mw:.4,mv:1,mc:.1,sw:1,sh:.4},scared:{ew:1.2,eh:1.4,er:1,mw:.4,mo:.5,mv:.6,mc:-.4,sh:.8,sw:.7},
terrified:{ew:1.35,eh:1.6,er:1,mw:.5,mo:1.1,mr:.3,mc:-.5,sh:1.3},dizzy:{eP:1,mw:.4,mv:1,sy:1.5},
ko:{eX:1,mw:.4,mo:.15,mc:-.2,mt:1,sy:.3},tired:{el:.45,eb:.1,eh:.9,mw:.3,mc:-.2,ly:.3},
exhausted:{es:-.5,el:.6,eh:.9,mw:.35,mc:-.3,mv:.3,ly:.5,sy:.5,sw:.6},yawning:{ea:-1,mw:.3,mo:1,mr:1},
sleeping:{ea:-1,mw:.18,mo:.1,mr:1,zz:1,sy:.8},dreamy:{el:.4,ly:-.6,mw:.4,mc:.6,bl:.5,sy:.8,sp:.6},
sob:{es:-1,el:.3,eh:.8,mw:.5,mo:.8,mc:-1,mv:.5,tr:1,sh:.7,ly:.3},tearjoy:{ea:1,mw:.6,mo:.8,mc:.9,mt:.5,tr:1,bn:1},
pouting:{es:.6,el:.25,eh:.85,mw:.25,mc:-.6,bl:.6,ly:.2},grumpy:{es:1,el:.45,eh:.8,mw:.5,mc:-1},
furious:{es:1.5,el:.4,eh:.85,mw:.55,mo:.5,mc:-.9,sh:1},disgusted:{el:.4,eb:.15,es:.3,mw:.4,mv:.7,mc:-.6,mk:.5,lx:-.5},
annoyed:{el:.5,es:.3,eh:.8,mw:.35,mc:-.2},disappointed:{es:-.6,el:.3,eh:.9,mw:.3,mc:-.5,ly:.7},
lonely:{ew:.85,eh:.9,es:-.4,ly:.8,lx:-.4,mw:.2,mc:-.4,sy:.4},apologetic:{es:-.9,el:.15,mw:.3,mv:.4,mc:-.2,sw:.6,ly:.4},
relieved:{ea:-1,mw:.2,mo:.5,mr:1,sw:1},calm:{el:.35,eh:.9,mw:.35,mc:.4},
kiss:{ea:1,mw:.1,mo:.25,mr:1,bl:.8},silly:{ru:.6,ew:1.1,mw:.5,mo:.3,mc:.6,mt:1,mv:.3,sy:1.2},
amazed:{ew:1.15,eh:1.3,er:1,mw:.4,mo:.8,mc:.8,sp:1},speechless:{ew:.4,eh:.4,er:1,mw:.3,sw:.5},
deadpan:{eh:.25,ew:1.2,mw:.4},alert:{ew:.8,eh:1.4,er:.6,mw:.3,sh:.1},
scanning:{ew:1.4,eh:.35,er:.3,mw:.4},processing:{ew:.7,eh:.7,er:.2,mw:.3,pu:1,ly:-.5,lx:.5},
glitch:{er:.15,ew:.9,eh:.9,mw:.45,sh:.5},idea:{ew:1.1,eh:1.3,ly:-.8,mw:.2,mo:.4,mr:1,sp:1},
victory:{ea:1,mw:.65,mo:.7,mc:1,sp:1,bn:1,mt:.2}};
const RULES=[[/wkwk|haha|hehe|lucu|ngakak|😂|🤣/i,'laughing'],[/maaf|mohon maaf|sorry/i,'apologetic'],
[/terima kasih|makasih|thanks/i,'grateful'],[/sayang(ku)? |cinta|suka sekali|love|❤/i,'love'],
[/error|gagal|salah|masalah|gangguan|tidak bisa|gak bisa|failed/i,'worried'],
[/sedih|menyesal|sayang sekali|sayangnya|kehilangan/i,'sad'],[/marah|kesal|menyebalkan/i,'angry'],
[/ngantuk|tidur|istirahat|lelah/i,'sleepy'],[/hebat|keren|bagus|luar biasa|selamat|mantap|berhasil|sukses|wow/i,'excited'],
[/bangga|juara|menang/i,'proud'],[/hitung|soal|rumus|langkah|=|\d\s*[+\-×x*\/]\s*\d/i,'focused'],
[/ide|bagaimana kalau|saran/i,'idea'],[/hmm|mungkin|sepertinya|kira-kira|tidak yakin/i,'thinking'],
[/bingung|aneh|kok bisa/i,'confused'],[/kaget|astaga|tidak mungkin|\?!/i,'surprised'],
[/halo|hai\b|selamat (pagi|siang|sore|malam)/i,'wink'],[/\?\s*$/,'curious'],[/!\s*$/,'happy']];
const V={a:[.9,0],e:[.5,0],i:[.3,0],o:[.7,.9],u:[.45,.8]};
const lerp=(a,b,t)=>a+(b-a)*t,cl01=v=>Math.max(-1,Math.min(1,v));
const rr=(c,x,y,w,h,r)=>{r=Math.max(0,Math.min(r,w/2,h/2));c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath()};

class RobotFace{
 constructor(){
  const c=this.canvas=document.createElement('canvas');c.width=512;c.height=320;this.ctx=c.getContext('2d');
  this.P={...D};this.T={...D};this.name='neutral';this.rate=9;this.t=0;this.ex={...EX};this.cbs=[];
  this.g={x:0,y:0,tx:0,ty:0,hold:0,next:1.5};this.bl={on:0,t:0,next:2,dbl:0};this.bv=0;
  this.sp={on:false,a:0,text:'',t:0,dur:1,o:0,r:0,to:0,tr:0,nx:0,j:-1,segs:[],auto:true,cb:null};
  this.autoBlink=true;this.autoLook=true;
 }
 list(){return Object.keys(this.ex)}
 add(n,p){this.ex[n]=p}
 on(f){this.cbs.push(f)}
 set(n,o={}){const e=this.ex[n];if(!e)return false;const prev=this.name;this.name=n;this.T={...D,...e};
  this.rate=o.duration?4/o.duration:9;if(Math.random()<.4)this.blink();if(n==='scanning')this.scan();
  clearTimeout(this._h);if(o.hold)this._h=setTimeout(()=>this.set(o.then||'neutral',{duration:o.duration}),o.hold*1000);
  this.cbs.forEach(f=>f(n,prev));return true}
 setMood(n,o){return this.set(n,o)}
 lookAt(x,y,h=2){const g=this.g;g.tx=cl01(x);g.ty=cl01(y);g.hold=h}
 look(d,h){const m={left:[-1,0],right:[1,0],up:[0,-1],down:[0,1],center:[0,0]}[d];m&&this.lookAt(m[0],m[1],h)}
 scan(){[['left',0],['right',.9],['up',1.8],['down',2.5],['center',3.3]].forEach(([d,s])=>setTimeout(()=>this.look(d,.8),s*1000))}
 blink(){this.bl.on=1;this.bl.t=0}
 analyze(t){for(const[r,n]of RULES)if(r.test(t))return n;return'smile_soft'}
 say(text,o={}){this.stop();const s=this.sp;let p=0;
  const ss=(text.match(/[^.!?\n]+[.!?]*/g)||[text]).map(x=>x.trim()).filter(Boolean);
  s.segs=ss.map(x=>{const i=text.indexOf(x,p);p=i+x.length;return[i,x]});
  Object.assign(s,{on:true,text,t:0,dur:Math.max(1,text.length*.065),j:-1,auto:o.emotion!==false,cb:o.onDone||null})}
 setSpeaking(on){this.stop();this.sp.on=!!on}
 stop(){const s=this.sp;s.on=false;s.text='';s.cb=null}
 update(dt){
  dt=Math.min(dt,.05);this.t+=dt;const P=this.P,T=this.T,g=this.g,b=this.bl,k=1-Math.exp(-dt*this.rate);
  for(const q in T)P[q]+=(T[q]-P[q])*k;
  if(g.hold>0)g.hold-=dt;else if(this.autoLook){if((g.next-=dt)<0){g.next=1.2+Math.random()*2.8;g.tx=(Math.random()-.5)*.9;g.ty=(Math.random()-.5)*.5}}else{g.tx=g.ty=0}
  const kg=1-Math.exp(-dt*14);g.x+=(g.tx-g.x)*kg;g.y+=(g.ty-g.y)*kg;
  this.bv=0;if(b.on){b.t+=dt;const f=b.t/.2;if(f>=1){b.on=0;if(b.dbl){b.dbl=0;setTimeout(()=>this.blink(),90)}}else this.bv=Math.sin(f*Math.PI)}
  if(this.autoBlink&&(b.next-=dt)<0){b.next=2+Math.random()*3.5;b.dbl=Math.random()<.2;this.blink()}
  this._speech(dt);this.draw();if(this.texture)this.texture.needsUpdate=true}
 _speech(dt){const s=this.sp;s.a+=((s.on?1:0)-s.a)*(1-Math.exp(-dt*10));if(!s.on)return;s.t+=dt;
  if(s.text){const n=s.text.length,i=Math.min(n-1,Math.floor(s.t/s.dur*n)),ch=s.text[i].toLowerCase();
   const v=V[ch]||(/[a-z]/.test(ch)?[.2,0]:[.03,0]);s.to=v[0];s.tr=v[1];
   if(s.auto){const j=s.segs.findIndex((x,q)=>i>=x[0]&&(q===s.segs.length-1||i<s.segs[q+1][0]));if(j>=0&&j!==s.j){s.j=j;this.set(this.analyze(s.segs[j][1]),{duration:.4})}}
   if(s.t>=s.dur){s.on=false;const f=s.cb;s.cb=null;f&&f()}}
  else if((s.nx-=dt)<0){s.nx=.11;const v=Object.values(V)[Math.floor(Math.random()*5)];s.to=v[0];s.tr=v[1]}
  const k=1-Math.exp(-dt*20);s.o+=(s.to-s.o)*k;s.r+=(s.tr-s.r)*k}
 draw(){
  const c=this.ctx,P=this.P,t=this.t;c.clearRect(0,0,512,320);c.save();
  rr(c,6,6,500,308,64);const bg=c.createLinearGradient(0,0,0,320);bg.addColorStop(0,'#10244a');bg.addColorStop(1,'#07122b');
  c.fillStyle=bg;c.fill();c.lineWidth=5;c.strokeStyle='#2a5fb8';c.stroke();c.clip();
  c.translate(256+Math.sin(t*47)*P.sh*3.5,150+Math.sin(t*9)*P.bn*7);c.rotate(Math.sin(t*2.1)*P.sy*.05);
  const sc=1+Math.sin(t*5)*P.pu*.035+Math.sin(t*1.6)*.01;c.scale(sc,sc);
  this.eye(c,-1);this.eye(c,1);this.mouth(c);this.fx(c);c.restore()}
 eye(c,side){
  const P=this.P,t=this.t,g=this.g,R=side>0,k=R?P.ru:1,wk=R?P.wk:0;
  const w=60*P.ew*k,h=Math.max(5,80*P.eh*k*(1-this.bv*.93)*(1-wk)),x=side*104+g.x*18+P.lx*14,y=-14+P.ey*20+g.y*12+P.ly*12;
  const ea=wk>Math.abs(P.ea)?wk:P.ea,gw=Math.min(1,Math.max(Math.abs(ea),P.eH,P.eS,P.eX,P.eP));
  if(gw<1){c.save();c.translate(x,y);c.globalAlpha=1-gw;c.save();
   c.rotate(-side*P.es*.5);c.beginPath();c.rect(-100,-h/2+P.el*h,200,Math.max(0,h*(1-P.el-P.eb)));c.rotate(side*P.es*.5);c.clip();
   const f=c.createLinearGradient(0,-h/2,0,h/2);f.addColorStop(0,'#eafcff');f.addColorStop(1,'#59d2ff');
   c.shadowColor='#5ad8ff';c.shadowBlur=26;c.fillStyle=f;rr(c,-w/2,-h/2,w,h,Math.min(w,h)/2*P.er);c.fill();
   c.shadowBlur=0;c.fillStyle='rgba(255,255,255,.85)';c.beginPath();c.ellipse(-w*.15,-h*.22,w*.14,Math.min(h*.1,9),0,0,7);c.fill();
   c.restore();c.restore()}
  const G=(a,fn)=>{if(a>.01){c.save();c.translate(x,y);c.globalAlpha=Math.min(a,1);c.shadowColor='#5ad8ff';c.shadowBlur=16;fn();c.restore()}};
  G(Math.abs(ea),()=>{c.lineWidth=14;c.lineCap='round';c.strokeStyle='#cffaff';c.beginPath();
   ea>0?c.arc(0,14,w*.55,Math.PI+.4,-.4):c.arc(0,-14,w*.55,.4,Math.PI-.4);c.stroke()});
  G(P.eH,()=>{const s=w/62*(1+.1*Math.sin(t*8));c.scale(s,s);c.fillStyle='#ff6f9f';c.beginPath();c.moveTo(0,30);
   c.bezierCurveTo(-56,-4,-28,-44,0,-16);c.bezierCurveTo(28,-44,56,-4,0,30);c.fill()});
  G(P.eS,()=>{const R=w*.6;c.rotate(Math.sin(t*2)*.25);c.fillStyle='#ffe27a';c.beginPath();
   for(let i=0;i<10;i++){const r=i%2?R*.45:R,a=i*Math.PI/5-Math.PI/2;c.lineTo(Math.cos(a)*r,Math.sin(a)*r)}c.fill()});
  G(P.eX,()=>{const d=w*.32;c.lineWidth=12;c.lineCap='round';c.strokeStyle='#cffaff';c.beginPath();c.moveTo(-d,-d);c.lineTo(d,d);c.moveTo(d,-d);c.lineTo(-d,d);c.stroke()});
  G(P.eP,()=>{c.lineWidth=7;c.lineCap='round';c.strokeStyle='#cffaff';c.beginPath();
   for(let a=0;a<14;a+=.2)c.lineTo(Math.cos(a+t*5)*a*2.6,Math.sin(a+t*5)*a*2.6);c.stroke()});
  if(P.tr>.02){c.save();c.fillStyle='#8fdcff';for(let i=0;i<2;i++){const yy=(t*55+i*35+(R?17:0))%70;
   c.globalAlpha=P.tr*(1-yy/70);c.beginPath();c.ellipse(x+(i?-9:9),y+h/2+yy*.9,5,8,0,0,7);c.fill()}c.restore()}}
 mouth(c){
  const P=this.P,s=this.sp,t=this.t,A=20,o=P.mo*(1-.5*s.a)+s.o*s.a*.9,r=Math.min(1,P.mr*(1-s.a*.5)+s.r*s.a);
  const W=Math.max(6,P.mw*90*(1-s.r*s.a*.3)),cl=-P.mc*A+P.mk*14,cr=-P.mc*A-P.mk*14,cc=(cl+cr)/2+4*P.mc*A,yc=P.mc*A*.5,hh=o*26+2,N=26,top=[],bot=[];
  for(let i=0;i<=N;i++){const th=Math.PI*i/N,u=(1-Math.cos(th))/2,sn=Math.sin(th),wv=Math.sin(u*Math.PI*3+t*6)*P.mv*7;
   const lt=(1-u)*(1-u)*cl+2*u*(1-u)*cc+u*u*cr+wv,x=-W+2*W*u;
   top.push([x,lerp(lt,yc-hh*sn+wv,r)]);bot.push([x,lerp(lt+o*52*sn,yc+hh*sn+wv,r)])}
  const path=()=>{c.beginPath();top.forEach((p,i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]));for(let i=N;i>=0;i--)c.lineTo(bot[i][0],bot[i][1]);c.closePath()};
  const m=N>>1,op=Math.min(1,(o+r)*4);
  c.save();c.translate(0,92+P.my*20);path();c.save();c.globalAlpha=op;c.fillStyle='#061226';c.fill();c.restore();
  if(P.mt>.02){c.save();path();c.clip();c.fillStyle='#ff7fa3';c.globalAlpha=P.mt*op;
   c.beginPath();c.ellipse(W*.1,bot[m][1]-2,W*.5,Math.max(8,o*24),0,0,7);c.fill();c.restore();
   c.save();c.fillStyle='#ff7fa3';c.globalAlpha=P.mt*(1-op);c.beginPath();c.ellipse(12,bot[m][1]+8,16,14,0,0,7);c.fill();c.restore()}
  path();c.lineWidth=8;c.lineJoin='round';c.strokeStyle='#cffaff';c.shadowColor='#5ad8ff';c.shadowBlur=14;c.stroke();c.restore()}
 fx(c){
  const P=this.P,t=this.t;
  if(P.bl>.02){c.fillStyle='rgba(255,120,160,'+P.bl*.55+')';[-150,150].forEach(x=>{c.beginPath();c.ellipse(x,52,28,12,0,0,7);c.fill()})}
  if(P.sw>.02){c.save();c.globalAlpha=P.sw;c.fillStyle='#8fdcff';c.translate(185,-70+Math.sin(t*3)*4);c.beginPath();
   c.moveTo(0,-16);c.quadraticCurveTo(14,4,0,12);c.quadraticCurveTo(-14,4,0,-16);c.fill();c.restore()}
  if(P.zz>.02){c.save();c.fillStyle='#cffaff';c.font='800 34px Nunito,sans-serif';for(let i=0;i<3;i++){const a=(t*.6+i/3)%1;
   c.globalAlpha=P.zz*(1-a);c.fillText(i%2?'Z':'z',140+a*50,-40-a*90)}c.restore()}
  if(P.sp>.02){c.save();c.fillStyle='#fff6b0';[[-170,-90],[165,-100],[-190,20],[190,10]].forEach(([x,y],i)=>{
   const r=(.5+.5*Math.sin(t*6+i*1.7))*14*P.sp;c.beginPath();c.moveTo(x,y-r);c.quadraticCurveTo(x,y,x+r,y);
   c.quadraticCurveTo(x,y,x,y+r);c.quadraticCurveTo(x,y,x-r,y);c.quadraticCurveTo(x,y,x,y-r);c.fill()});c.restore()}
  if(P.qm>.02){c.save();c.globalAlpha=P.qm;c.fillStyle='#ffe27a';c.font='800 54px Nunito,sans-serif';c.fillText('?',170,-70+Math.sin(t*3)*5);c.restore()}}
}

window.RobotFace=RobotFace;
})();
