/* Kerangka game siap pakai untuk tab Game. Dipakai AI sebagai titik awal: mekanik inti sudah jalan,
   AI tinggal mengganti tema, tampilan, dan menambah fitur. File ini hanya mendefinisikan window.NIKO_TEMPLAT. */
(function(){
var KEPALA='<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no"><title>Game</title><style>html,body{margin:0;height:100%;background:#0f172a;overflow:hidden;touch-action:none;font-family:sans-serif}canvas{display:block;width:100vw;height:100vh}</style></head><body><canvas id="c"></canvas><script>';
var DASAR=
'var c=document.getElementById("c"),x=c.getContext("2d"),W,H,D;\n'
+'function ukur(){D=Math.min(window.devicePixelRatio||1,2);W=innerWidth;H=innerHeight;c.width=W*D;c.height=H*D;x.setTransform(D,0,0,D,0,0)}ukur();addEventListener("resize",ukur);\n'
+'var state="judul",skor=0,nyawa=3,tinggi=0,t0=0;\n'
+'try{tinggi=+localStorage.getItem("tinggi")||0}catch(e){}\n'
+'function simpanTinggi(){if(skor>tinggi){tinggi=skor;try{localStorage.setItem("tinggi",tinggi)}catch(e){}}}\n'
+'document.addEventListener("visibilitychange",function(){if(document.hidden&&state==="main")state="jeda"});\n'
+'function teks(s,y,u,w){x.fillStyle=w||"#fff";x.font="bold "+u+"px sans-serif";x.textAlign="center";x.fillText(s,W/2,y)}\n'
+'function layar(){x.fillStyle="#0f172a";x.fillRect(0,0,W,H);}\n'
+'function overlay(){if(state==="main")return;x.fillStyle="rgba(15,23,42,.8)";x.fillRect(0,0,W,H);\n'
+' if(state==="judul"){teks("JUDUL GAME",H*.4,36);teks("Ketuk untuk mulai",H*.5,18,"#94a3b8")}\n'
+' if(state==="jeda"){teks("Jeda",H*.45,34);teks("Ketuk untuk lanjut",H*.53,18,"#94a3b8")}\n'
+' if(state==="selesai"){teks("Game Over",H*.38,36);teks("Skor "+skor+"  Tertinggi "+tinggi,H*.47,20);teks("Ketuk untuk main lagi",H*.56,18,"#94a3b8")}}\n'
+'function ketukAwal(){if(state==="jeda"){state="main";return true}if(state!=="main"){mulai();return true}return false}\n';
var AKHIR='requestAnimationFrame(function(t){t0=t;loop(t)});</script></body></html>';

var TANGKAP=KEPALA+DASAR
+'var px=0,benda=[],spawn=0;\n'
+'function mulai(){skor=0;nyawa=3;benda=[];px=W/2;spawn=0;state="main"}\n'
+'function geser(e){var t=e.touches?e.touches[0]:e;px=t.clientX}\n'
+'c.addEventListener("touchstart",function(e){e.preventDefault();if(!ketukAwal())geser(e)},{passive:false});\n'
+'c.addEventListener("touchmove",function(e){e.preventDefault();geser(e)},{passive:false});\n'
+'c.addEventListener("mousedown",function(e){if(!ketukAwal())geser(e)});\n'
+'c.addEventListener("mousemove",function(e){if(e.buttons)geser(e)});\n'
+'function loop(t){var dt=Math.min((t-t0)/1000,.05);t0=t;\n'
+' if(state==="main"){spawn-=dt;if(spawn<=0){spawn=Math.max(.35,1-skor*.01);benda.push({x:20+Math.random()*(W-40),y:-20,v:120+skor*3,bagus:Math.random()<.8})}\n'
+'  for(var i=benda.length-1;i>=0;i--){var b=benda[i];b.y+=b.v*dt;\n'
+'   if(b.y>H-60&&b.y<H-20&&Math.abs(b.x-px)<40){benda.splice(i,1);if(b.bagus)skor++;else nyawa--}\n'
+'   else if(b.y>H+20){benda.splice(i,1);if(b.bagus)nyawa--}}\n'
+'  if(nyawa<=0){state="selesai";simpanTinggi()}}\n'
+' layar();\n'
+' benda.forEach(function(b){x.fillStyle=b.bagus?"#facc15":"#ef4444";x.beginPath();x.arc(b.x,b.y,14,0,7);x.fill()});\n'
+' x.fillStyle="#38bdf8";x.fillRect(px-40,H-40,80,16);\n'
+' teks("Skor "+skor+"   Nyawa "+nyawa,34,20);\n'
+' overlay();requestAnimationFrame(loop)}\n'
+AKHIR;

var LONCAT=KEPALA+DASAR
+'var py=0,vy=0,rintang=[],spawn=0,kec=260,tanah;\n'
+'function mulai(){skor=0;nyawa=1;rintang=[];tanah=H*.75;py=tanah;vy=0;spawn=1;kec=260;state="main"}\n'
+'function lompat(){if(ketukAwal())return;if(py>=tanah-1)vy=-720}\n'
+'c.addEventListener("touchstart",function(e){e.preventDefault();lompat()},{passive:false});\n'
+'c.addEventListener("mousedown",lompat);\n'
+'addEventListener("keydown",function(e){if(e.code==="Space")lompat()});\n'
+'function loop(t){var dt=Math.min((t-t0)/1000,.05);t0=t;tanah=H*.75;\n'
+' if(state==="main"){vy+=1800*dt;py+=vy*dt;if(py>tanah){py=tanah;vy=0}\n'
+'  kec+=6*dt;skor+=dt*10;spawn-=dt;\n'
+'  if(spawn<=0){spawn=.9+Math.random()*1.1;rintang.push({x:W+20,w:24+Math.random()*20,h:30+Math.random()*40})}\n'
+'  for(var i=rintang.length-1;i>=0;i--){var r=rintang[i];r.x-=kec*dt;\n'
+'   if(r.x+r.w<0){rintang.splice(i,1);continue}\n'
+'   if(r.x<W*.2+16&&r.x+r.w>W*.2-16&&py>tanah-r.h-2){state="selesai";skor=Math.floor(skor);simpanTinggi()}}}\n'
+' layar();x.fillStyle="#334155";x.fillRect(0,tanah,W,H-tanah);\n'
+' rintang.forEach(function(r){x.fillStyle="#ef4444";x.fillRect(r.x,tanah-r.h,r.w,r.h)});\n'
+' x.fillStyle="#38bdf8";x.fillRect(W*.2-16,py-32,32,32);\n'
+' teks("Skor "+Math.floor(skor),34,20);\n'
+' overlay();requestAnimationFrame(loop)}\n'
+AKHIR;

var KUIS='<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no"><title>Kuis</title><style>body{margin:0;background:#0f172a;color:#fff;font-family:sans-serif;display:flex;justify-content:center}#a{width:100%;max-width:480px;padding:20px;box-sizing:border-box}button{display:block;width:100%;margin:10px 0;padding:16px;font-size:17px;border:0;border-radius:12px;background:#4338ca;color:#fff}button.benar{background:#16a34a}button.salah{background:#dc2626}h1,h2{text-align:center}</style></head><body><div id="a"></div><script>\n'
+'var SOAL=[{t:"Contoh pertanyaan 1?",p:["A","B","C","D"],b:0},{t:"Contoh pertanyaan 2?",p:["A","B","C","D"],b:1},{t:"Contoh pertanyaan 3?",p:["A","B","C","D"],b:2}]; /* ganti dengan soal bertema sesuai ide, minimal 10 soal */\n'
+'var A=document.getElementById("a"),i=0,skor=0,nyawa=3,tinggi=0,kunci=false,urut=[];\n'
+'try{tinggi=+localStorage.getItem("tinggi")||0}catch(e){}\n'
+'function acak(a){a=a.slice();for(var k=a.length-1;k>0;k--){var j=Math.floor(Math.random()*(k+1)),s=a[k];a[k]=a[j];a[j]=s}return a}\n'
+'function judul(){A.innerHTML="<h1>JUDUL KUIS</h1><p style=\\"text-align:center\\">Skor tertinggi: "+tinggi+"</p><button id=m>Mulai</button>";document.getElementById("m").onclick=mulai}\n'
+'function mulai(){urut=acak(SOAL);i=0;skor=0;nyawa=3;tanya()}\n'
+'function tanya(){if(i>=urut.length||nyawa<=0)return akhir();kunci=false;var q=urut[i];\n'
+' A.innerHTML="<p>Soal "+(i+1)+"/"+urut.length+"  Skor "+skor+"  Nyawa "+nyawa+"</p><h2>"+q.t+"</h2>";\n'
+' q.p.forEach(function(o,n){var b=document.createElement("button");b.textContent=o;b.onclick=function(){jawab(b,n)};A.appendChild(b)})}\n'
+'function jawab(b,n){if(kunci)return;kunci=true;var q=urut[i],bs=A.querySelectorAll("button");\n'
+' if(n===q.b){skor++;b.className="benar"}else{nyawa--;b.className="salah";bs[q.b].className="benar"}\n'
+' setTimeout(function(){i++;tanya()},900)}\n'
+'function akhir(){if(skor>tinggi){tinggi=skor;try{localStorage.setItem("tinggi",tinggi)}catch(e){}}\n'
+' A.innerHTML="<h1>Selesai</h1><p style=\\"text-align:center\\">Skor "+skor+" - Tertinggi "+tinggi+"</p><button id=m>Main lagi</button>";document.getElementById("m").onclick=mulai}\n'
+'judul();</script></body></html>';

window.NIKO_TEMPLAT={
  'Tangkap benda jatuh':{kode:TANGKAP,ket:'Geser untuk menangkap benda bagus dan menghindari yang buruk (kontrol geser, nyawa, skor).'},
  'Lompat / lari tanpa akhir':{kode:LONCAT,ket:'Ketuk untuk melompati rintangan yang makin cepat (kontrol satu ketukan).'},
  'Kuis pilihan ganda':{kode:KUIS,ket:'Soal pilihan ganda berurutan acak dengan nyawa dan skor tertinggi.'}
};
})();
