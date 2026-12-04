/* Kuis latihan AI Asisten - dimuat dari index.html lewat <script src="kuis.js"></script> */
var KUIS_CSS=":root{--bg:var(--ink,#060a14);--text:var(--tx,#e9edfb);--a:var(--blue,#3b82f6);--b:var(--vio,#7c5cff)}\n#kuis{position:fixed;inset:0;z-index:30;background:var(--bg);display:flex;flex-direction:column;padding:16px;gap:12px;overflow:auto}\n#kuis[hidden]{display:none}\n#kuis h3{margin:0;display:flex;justify-content:space-between;align-items:center;font-size:18px}\n#kuis button{background:var(--panel);border:1px solid var(--line);color:var(--text);border-radius:12px;padding:12px 14px;font:15px system-ui;text-align:left}\n#kuis button.utama{background:linear-gradient(135deg,var(--a),var(--b));border:0;text-align:center;font-weight:600}\n#kuis button.benar{background:#14532d;border-color:#22c55e;opacity:1}\n#kuis button.salah{background:#5f1d1d;border-color:#ef4444;opacity:1}\n#kuis button.chip{padding:8px 13px;border-radius:999px;font-size:14px;text-align:center}\n#kuis button.chip.on{background:linear-gradient(135deg,var(--a),var(--b));border:0;font-weight:600}\n#kuis .baris{display:flex;flex-wrap:wrap;gap:8px}\n#kuis select,#kuis input[type=text]{width:100%;background:var(--panel);color:var(--text);border:1px solid var(--line);border-radius:12px;padding:11px 12px;font:15px system-ui}\n#kuis textarea{flex:none;width:100%;min-height:80px}\n#kuis p{margin:0;white-space:pre-wrap}\n#kuis .redup{color:var(--mut);font-size:13px}\n#kuis .bar{height:8px;border-radius:6px;background:var(--line);overflow:hidden;margin-top:-6px}\n#kuis .bar>div{height:100%;background:linear-gradient(90deg,var(--a),var(--b))}\n#menuAtur #kuisBtn::before{content:\"\\1F4DD  \"}";
(function(){
var menu=document.getElementById("menuAtur");   /* menu baru memakai #sheet; dibuka lewat window.bukaKuis */
/* Buang kuis versi lama yang masih ada di index.html, lalu pasang yang baru */
var lamaBtn=document.getElementById("kuisBtn"); if(lamaBtn) lamaBtn.remove();
var lamaK=document.getElementById("kuis"); if(lamaK) lamaK.remove();
var gaya=document.createElement("style"); gaya.id="kuis-css"; gaya.textContent=KUIS_CSS; document.head.appendChild(gaya);
var K=document.createElement("div"); K.id="kuis"; K.hidden=true; document.body.appendChild(K);

/* ===== Model AI & pesan galat (sebelumnya tidak terdefinisi -> kuis macet di "membuat soal") ===== */
var MODEL="gemini-flash-lite-latest";
function pesanJelas(m){
m=String(m||"");
if(/failed to fetch|networkerror|load failed|network request/i.test(m)) return "Tidak bisa tersambung ke server. Cek internet, atau ganti WiFi/data seluler.";
if(/not verified|certificate|ssl/i.test(m)) return "Jaringan memblokir alamat server. Coba data seluler, WiFi lain, atau aktifkan DNS Pribadi (dns.google).";
if(/429|quota|kredit|habis|limit/i.test(m)) return "Kredit chat hari ini habis. Kredit direset tiap hari pukul 00.00 WITA.";
if(/401|403|unauthor|token|masuk dengan google/i.test(m)) return "Sesi masuk berakhir. Masuk dengan Google lagi lalu coba kembali.";
return m||"Terjadi kesalahan. Coba lagi.";
}

/* ===== Kurikulum: jenjang -> mata pelajaran -> topik (Kurikulum Merdeka) ===== */
var DAFTAR_KELAS={SD:[1,2,3,4,5,6],SMP:[7,8,9],SMA:[10,11,12]};
var KUR={
SD:{
"Matematika":["Bilangan & operasi hitung","Pecahan & desimal","KPK & FPB","Bangun datar & bangun ruang","Keliling, luas & volume","Pengukuran (panjang, berat, waktu)","Data & diagram"],
"Bahasa Indonesia":["Membaca & memahami teks","Kata baku & ejaan","Kalimat & paragraf","Puisi, pantun & dongeng","Surat & teks prosedur"],
"IPAS":["Makhluk hidup & lingkungan","Tubuh manusia & kesehatan","Gaya, energi & benda","Bumi & tata surya","Sumber daya alam","Kehidupan sosial & budaya"],
"PPKn":["Pancasila","Norma, hak & kewajiban","Keberagaman Indonesia","Gotong royong & aturan"],
"Bahasa Inggris":["Vocabulary dasar","Greetings & introduction","Simple sentences","Things around us"]},
SMP:{
"Matematika":["Bilangan bulat & pecahan","Aljabar","Persamaan & pertidaksamaan linear","Perbandingan & aritmetika sosial","Garis, sudut & segitiga","Teorema Pythagoras","Lingkaran","Bangun ruang sisi datar & lengkung","Statistika & peluang"],
"IPA":["Klasifikasi makhluk hidup","Zat, wujud & perubahannya","Gerak & gaya","Usaha, energi & pesawat sederhana","Getaran, gelombang & cahaya","Listrik & kemagnetan","Sistem tubuh manusia","Ekosistem & lingkungan","Bumi & tata surya","Pewarisan sifat"],
"IPS":["Interaksi sosial","Kondisi geografis Indonesia","Sejarah kerajaan & kolonialisme","Kegiatan ekonomi","Masyarakat, budaya & globalisasi"],
"Bahasa Indonesia":["Teks narasi, deskripsi & eksposisi","Teks berita & iklan","Ejaan & tata bahasa","Puisi & cerpen","Kalimat efektif"],
"Bahasa Inggris":["Tenses","Descriptive & recount text","Procedure & narrative text","Vocabulary & expressions"],
"PPKn":["Pancasila & UUD 1945","Bhinneka Tunggal Ika","Hak, kewajiban & norma","Bela negara"],
"Informatika":["Berpikir komputasional","Perangkat keras & jaringan","Keamanan & etika digital","Algoritma & pemrograman dasar","Aplikasi perkantoran"]},
SMA:{
"Matematika":["Eksponen & logaritma","Fungsi & persamaan kuadrat","Trigonometri","Barisan & deret","Limit & turunan","Integral","Matriks","Vektor","Peluang & statistika","Program linear"],
"Fisika":["Besaran & vektor","Kinematika","Dinamika & hukum Newton","Usaha, energi & momentum","Fluida","Suhu & kalor","Gelombang & bunyi","Listrik & magnet","Fisika modern"],
"Kimia":["Struktur atom & tabel periodik","Ikatan kimia","Stoikiometri","Larutan asam basa","Termokimia","Laju reaksi","Kesetimbangan kimia","Redoks & elektrokimia","Hidrokarbon & polimer"],
"Biologi":["Sel & jaringan","Genetika","Evolusi","Sistem organ manusia","Bioteknologi","Ekologi & lingkungan","Keanekaragaman hayati"],
"Ekonomi":["Kelangkaan & kebutuhan","Permintaan & penawaran","Pasar & uang","Inflasi & kebijakan ekonomi","Akuntansi dasar","Perdagangan internasional"],
"Sosiologi":["Interaksi & struktur sosial","Kelompok & lembaga sosial","Perubahan sosial","Konflik & integrasi","Penelitian sosial"],
"Geografi":["Pengetahuan peta & penginderaan jauh","Litosfer & atmosfer","Hidrosfer & biosfer","Kependudukan","Sumber daya & mitigasi bencana"],
"Sejarah":["Masa praaksara & kerajaan","Kolonialisme & perlawanan","Pergerakan nasional","Proklamasi & revolusi kemerdekaan","Indonesia masa Orde Lama sampai Reformasi"],
"Bahasa Indonesia":["Teks (hasil observasi, eksposisi, editorial, cerpen)","Ejaan & tata bahasa","Karya ilmiah","Sastra (puisi, novel, drama)"],
"Bahasa Inggris":["Tenses & grammar","Reading comprehension","Analytical exposition & narrative","Conditional sentences & passive voice"],
"Informatika":["Algoritma & pemrograman","Jaringan & internet","Basis data","Kecerdasan artifisial","Keamanan siber"],
"PPKn":["Pancasila sebagai ideologi","UUD 1945 & konstitusi","HAM & demokrasi","Wawasan nusantara & bela negara"]}
};
var SULIT={
Mudah:"MUDAH: konsep dasar dan hafalan, satu langkah, bahasa sederhana.",
Sedang:"SEDANG: pemahaman konsep dan penerapan, 2-3 langkah penyelesaian.",
Sulit:"SULIT: penalaran tingkat lanjut (HOTS), banyak langkah, pengecoh meyakinkan."};
var NAMA_TIPE={pg:"Pilihan ganda",bs:"Benar/Salah",isian:"Isian"};
var TIPE_OPSI=[{v:"pg",t:"Pilihan ganda"},{v:"bs",t:"Benar/Salah"},{v:"isian",t:"Isian"},{v:"campur",t:"Campur"}];
var TIMER_OPSI=[{v:0,t:"Tanpa"},{v:30,t:"30 dtk"},{v:60,t:"60 dtk"},{v:120,t:"2 mnt"}];

/* ===== Penyimpanan lokal ===== */
function lsGet(k,d){ try{ var v=localStorage.getItem(k); return v?JSON.parse(v):d; }catch(e){ return d; } }
function lsSet(k,v){ try{ localStorage.setItem(k,JSON.stringify(v)); }catch(e){} }

var S=Object.assign({jenjang:"SMP",kelas:7,mapel:"Matematika",topik:"",n:5,sulit:"Sedang",tipe:"campur",timer:0,mode:"latihan",campur:false,suara:false}, lsGet("kuis_set",{}));
if(!KUR[S.jenjang]) S.jenjang="SMP";
if(!KUR[S.jenjang][S.mapel]){ S.mapel=Object.keys(KUR[S.jenjang])[0]; S.topik=""; }
S.kelas=Number(S.kelas); if(DAFTAR_KELAS[S.jenjang].indexOf(S.kelas)<0) S.kelas=DAFTAR_KELAS[S.jenjang][0];

var soal=[], no=0, skor=0, sesi=0, tmr=null, t0=0, R=null, hasilList=[], bebas="", ujianEnd=0;

/* ===== Helper UI ===== */
function el(tag,teks,kelas,induk){ var e=document.createElement(tag); if(teks!=null) e.textContent=teks; if(kelas) e.className=kelas; (induk||K).appendChild(e); return e; }
function reaksi(a,t){ try{Android.reaksi(a,t)}catch(e){} }
function stopTimer(){ if(tmr){ clearInterval(tmr); tmr=null; } }
function kepala(judul){ stopTimer(); stopSuara(); K.innerHTML=""; var h=el("h3"); var s=document.createElement("span"); s.textContent=judul;
var x=document.createElement("button"); x.textContent="Tutup"; x.onclick=function(){ sesi++; stopTimer(); stopSuara(); K.hidden=true; }; h.append(s,x); }
function layarTerakhir(){ try{ var a=JSON.parse(Android.ambilRiwayat()||"[]"); return a.length?String(a[0].t||""):""; }catch(e){ return ""; } }
function simpanS(){ lsSet("kuis_set",S); }
function chips(judul,opsi,nilai,set){
el("label",judul,"redup"); var r=el("div",null,"baris");
opsi.forEach(function(o){ var b=el("button",o.t,"chip"+(String(o.v)===String(nilai)?" on":""),r); b.type="button"; b.onclick=function(){ set(o.v); }; });
}
function pilih(judul,opsi,nilai,set){
el("label",judul,"redup"); var s=el("select");
opsi.forEach(function(o){ var op=document.createElement("option"); op.value=o.v; op.textContent=o.t; if(o.v===nilai) op.selected=true; s.appendChild(op); });
s.onchange=function(){ set(s.value); };
}
function shuffle(a){ for(var i=a.length-1;i>0;i--){ var j=Math.floor(Math.random()*(i+1)), x=a[i]; a[i]=a[j]; a[j]=x; } return a; }
function bersih(t){ return String(t).replace(/^\s*[A-Da-d][.)]\s+/,""); }
function fmt(d){ return d>=60?Math.floor(d/60)+" mnt "+(d%60)+" dtk":d+" dtk"; }
function jawabanBenar(q){ return q.tipe==="pg"?bersih(q.pilihan[q.benar]):q.tipe==="bs"?(q.benar?"Benar":"Salah"):q.jawaban; }
function nrm(s){ s=String(s).toLowerCase().replace(/,/g,".").replace(/[^\p{L}\p{N}.\-\/]/gu,""); if(/^\d{1,3}(\.\d{3})+$/.test(s)) s=s.replace(/\./g,""); return s.replace(/\.$/,""); }
function cocok(a,q){ var x=nrm(a); return [q.jawaban].concat(q.alternatif||[]).some(function(k){ var y=nrm(k); if(x===y) return true;
var nx=Number(x), ny=Number(y); return x!==""&&y!==""&&isFinite(nx)&&isFinite(ny)&&Math.abs(nx-ny)<1e-9; }); }


/* ===== Suara (Nino membacakan & mendengar jawaban) ===== */
var _hLama=null;
function stopSuara(){
try{ speechSynthesis.cancel(); }catch(e){}
try{ NikoNative.mulut(false); }catch(e){}
if(_hLama){ try{ NikoNative.stop(); }catch(e){} window.onNikoResult=_hLama.r; window.onNikoError=_hLama.e; window.onNikoState=_hLama.s; _hLama=null; }
}
function bicara(teks,selesai){
try{
if(!window.speechSynthesis||!teks){ if(selesai) selesai(); return; }
speechSynthesis.cancel();
var u=new SpeechSynthesisUtterance(teks); u.lang="id-ID"; u.rate=1;
u.onstart=function(){ try{ NikoNative.mulut(true); }catch(e){} };
u.onend=u.onerror=function(){ try{ NikoNative.mulut(false); }catch(e){} if(selesai) selesai(); };
speechSynthesis.speak(u);
}catch(e){ if(selesai) selesai(); }
}
function dengar(hasilFn,galatFn){
if(!window.NikoNative){ galatFn("Fitur suara hanya jalan di aplikasi Android."); return; }
try{ speechSynthesis.cancel(); }catch(e){}
if(!_hLama) _hLama={r:window.onNikoResult,e:window.onNikoError,s:window.onNikoState};
var pulih=function(){ if(_hLama){ window.onNikoResult=_hLama.r; window.onNikoError=_hLama.e; window.onNikoState=_hLama.s; _hLama=null; } };
window.onNikoState=function(){};
window.onNikoResult=function(t){ pulih(); hasilFn(String(t||"")); };
window.onNikoError=function(e){ pulih(); galatFn(e==="9"?"Izin mikrofon belum diberikan.":e==="tidak tersedia"?"Mesin suara Google tidak ditemukan.":"Suara tidak terdengar. Coba lagi."); };
NikoNative.listen("id-ID");
}
/*@@pure*/
function nomorSuara(t,pil){
var s=" "+String(t).toLowerCase().replace(/[.,!?]/g," ")+" ", m=s.match(/\s(?:pilihan|jawaban|opsi|huruf)\s+([abcd])\s/);
if(m) return "abcd".indexOf(m[1]);
var x=nrm(t), i;
for(i=0;i<pil.length;i++){ if(x!==""&&nrm(pil[i])===x) return i; }
var kata={"a":0,"b":1,"be":1,"c":2,"ce":2,"se":2,"d":3,"de":3,"pertama":0,"kedua":1,"ketiga":2,"keempat":3,"satu":0,"dua":1,"tiga":2,"empat":3};
var w=s.trim().split(/\s+/);
for(i=w.length-1;i>=0;i--){ if(Object.prototype.hasOwnProperty.call(kata,w[i])) return kata[w[i]]; }
var best=-1, bl=0;
pil.forEach(function(p,j){ var n=nrm(p); if(n.length>=3&&x&&(x.indexOf(n)>=0||n.indexOf(x)>=0)&&n.length>bl){ best=j; bl=n.length; } });
return best;
}
function benarSalahSuara(t){
var s=" "+String(t).toLowerCase().replace(/[.,!?]/g," ")+" ";
if(/\s(salah|tidak|bukan|keliru|false)\s/.test(s)) return false;
if(/\s(benar|betul|ya|iya|true|tepat)\s/.test(s)) return true;
return null;
}
/*@@end*/

/* ===== Latih yang lemah ===== */
function lemah(){
var h=lsGet("kuis_riwayat",[]), g={};
h.forEach(function(x){
var p=String(x.m||"").split(" · "), mp=p[0], tp=p.slice(1).join(" · ");
if(!KUR[x.j]||!KUR[x.j][mp]) return;
var k=x.j+"|"+(x.k||"")+"|"+mp+"|"+tp, a=g[k]||(g[k]={j:x.j,k:x.k,m:mp,t:tp,n:0,s:0,c:0,sl:[]});
a.n+=x.n; a.s+=x.skor; a.c++;
(x.sl||[]).forEach(function(z){ if(a.sl.length<3&&a.sl.indexOf(z)<0) a.sl.push(z); });
});
var arr=Object.keys(g).map(function(k){ var a=g[k]; a.p=Math.round(a.s*100/a.n); return a; }).filter(function(a){ return a.p<100; });
arr.sort(function(a,b){ return a.p-b.p||b.c-a.c; });
return arr[0]||null;
}
function mulaiLemah(a){
S.jenjang=a.j; var kl=Number(a.k); S.kelas=DAFTAR_KELAS[a.j].indexOf(kl)>=0?kl:DAFTAR_KELAS[a.j][0];
S.mapel=a.m; S.topik=KUR[a.j][a.m].indexOf(a.t)>=0?a.t:""; S.mode="latihan"; simpanS();
buat("Mata pelajaran: "+a.m+(S.topik?". Topik: "+S.topik:". Topik: campuran dari berbagai bab utama.")+". Fokuskan pada konsep dasar yang sering membuat siswa salah, dengan variasi soal yang melatih pemahaman."+(a.sl.length?" Contoh soal yang sering salah: "+a.sl.join(" | "):""),{label:a.m+(S.topik?" · "+S.topik:"")});
}
function tombolLemah(){
var lm=lemah(); if(!lm) return;
var b=el("button","🎯 Latih yang lemah: "+lm.m+(lm.t?" · "+lm.t:"")+" ("+lm.p+"%)","utama"); b.onclick=function(){ mulaiLemah(lm); };
}

/* ===== Kartu hasil (gambar untuk dibagikan) ===== */
function teksBungkus(g,t,x,y,maxW,lh){
var w=String(t).split(" "), b="", yy=y;
w.forEach(function(k){ var u=b?b+" "+k:k; if(g.measureText(u).width>maxW&&b){ g.fillText(b,x,yy); yy+=lh; b=k; } else b=u; });
if(b) g.fillText(b,x,yy);
}
function kartu(judul,sub,persen,baris){
var c=document.createElement("canvas"); c.width=1080; c.height=1350; var g=c.getContext("2d");
var bg=g.createLinearGradient(0,0,1080,1350); bg.addColorStop(0,"#1e1b4b"); bg.addColorStop(1,"#0f766e"); g.fillStyle=bg; g.fillRect(0,0,1080,1350);
g.fillStyle="rgba(255,255,255,.08)"; g.beginPath(); g.arc(900,200,260,0,7); g.fill(); g.beginPath(); g.arc(120,1200,300,0,7); g.fill();
g.fillStyle="#fff"; g.textAlign="center";
g.font="600 42px sans-serif"; g.fillText("AI Asisten · Kuis",540,120);
g.font="bold 72px sans-serif"; teksBungkus(g,judul,540,250,900,84);
var cx=540, cy=650, r=200; g.lineWidth=36; g.lineCap="round";
g.strokeStyle="rgba(255,255,255,.2)"; g.beginPath(); g.arc(cx,cy,r,0,Math.PI*2); g.stroke();
g.strokeStyle=persen>=75?"#4ade80":persen>=50?"#facc15":"#f87171";
g.beginPath(); g.arc(cx,cy,r,-Math.PI/2,-Math.PI/2+Math.PI*2*Math.max(0.01,persen/100)); g.stroke();
g.fillStyle="#fff"; g.font="bold 130px sans-serif"; g.textBaseline="middle"; g.fillText(persen+"%",cx,cy); g.textBaseline="alphabetic";
g.font="40px sans-serif"; teksBungkus(g,sub,540,960,900,52);
g.font="bold 46px sans-serif"; baris.slice(0,3).forEach(function(b,i){ g.fillText(b,540,1090+i*62); });
g.font="30px sans-serif"; g.fillStyle="rgba(255,255,255,.7)";
g.fillText(new Date().toLocaleDateString("id-ID",{day:"numeric",month:"long",year:"numeric"}),540,1300);
return c.toDataURL("image/jpeg",0.92);
}
function tombolKartu(judul,sub,persen,baris){
var b=el("button","📷 Simpan kartu hasil ke Galeri"), s=null;
if(navigator.share){ s=el("button","📤 Bagikan teks hasil"); s.onclick=function(){ navigator.share({title:judul,text:judul+"\n"+sub+"\nNilai "+persen+"%\n"+baris.join("\n")}).catch(function(){}); }; }
var st=el("p","","redup");
b.onclick=function(){ var r="Fitur simpan hanya jalan di aplikasi Android."; try{ r=NikoSimpan.simpanGambar(kartu(judul,sub,persen,baris)); }catch(e){} st.textContent=(r==="OK")?"Tersimpan di Galeri (folder AI Asisten). Buka Galeri lalu bagikan ke teman atau guru.":r; };
}
function akhiriUjian(){
stopTimer();
for(var i=no;i<soal.length;i++) hasilList.push({tipe:soal[i].tipe,tepat:false,q:soal[i],dipilih:null});
no=soal.length; hasil();
}
function salahRingkas(){ return hasilList.filter(function(h){ return !h.tepat; }).slice(0,3).map(function(h){ return String(h.q.soal).slice(0,100); }); }

/* ===== Layar pengaturan ===== */
function ulang(){ awal(null,K.scrollTop); }
function awal(pesan,posisi){
kepala("Kuis latihan"); K.hidden=false;
if(pesan) el("p",pesan,"err");
el("p","Pilih jenjang dan materi. Nino membuat soal baru setiap kali.","redup");
chips("Jenjang",Object.keys(KUR).map(function(j){ return {v:j,t:j}; }),S.jenjang,function(v){ S.jenjang=v; S.kelas=DAFTAR_KELAS[v][0]; S.mapel=Object.keys(KUR[v])[0]; S.topik=""; simpanS(); ulang(); });
chips("Kelas",DAFTAR_KELAS[S.jenjang].map(function(k){ return {v:k,t:"Kelas "+k}; }),S.kelas,function(v){ S.kelas=Number(v); simpanS(); ulang(); });
pilih("Mata pelajaran",Object.keys(KUR[S.jenjang]).map(function(m){ return {v:m,t:m}; }),S.mapel,function(v){ S.mapel=v; S.topik=""; simpanS(); ulang(); });
pilih("Topik / bab",[{v:"",t:"Semua topik (acak)"}].concat(KUR[S.jenjang][S.mapel].map(function(t){ return {v:t,t:t}; })),S.topik,function(v){ S.topik=v; simpanS(); });
chips("Jumlah soal",[5,10,15].map(function(n){ return {v:n,t:n+" soal"}; }),S.n,function(v){ S.n=v; simpanS(); ulang(); });
chips("Tingkat kesulitan",Object.keys(SULIT).map(function(s){ return {v:s,t:s}; }),S.sulit,function(v){ S.sulit=v; simpanS(); ulang(); });
chips("Tipe soal",TIPE_OPSI,S.tipe,function(v){ S.tipe=v; simpanS(); ulang(); });
chips("Mode",[{v:"latihan",t:"Latihan"},{v:"ujian",t:"Ujian"}],S.mode,function(v){ S.mode=v; simpanS(); ulang(); });
if(S.mode==="ujian"){
chips("Isi ujian",[{v:false,t:"Mapel terpilih"},{v:true,t:"Campur semua mapel"}],S.campur,function(v){ S.campur=(v===true); simpanS(); ulang(); });
el("p","Waktu ujian "+S.n+" menit (1 menit per soal). Jawaban benar dan penjelasan baru muncul setelah selesai.","redup");
}else{
chips("Waktu per soal",TIMER_OPSI,S.timer,function(v){ S.timer=v; simpanS(); ulang(); });
}
chips("Mode suara",[{v:false,t:"Mati"},{v:true,t:"Hidup (Nino membacakan soal)"}],S.suara,function(v){ S.suara=(v===true); simpanS(); ulang(); });
var ujianM=S.mode==="ujian";
var mulai=el("button",(ujianM?"Mulai ujian ":"Mulai kuis ")+(ujianM&&S.campur?"campur kelas "+S.kelas:S.mapel+" kelas "+S.kelas),"utama");
mulai.onclick=function(){ if(ujianM&&S.campur){ buat("Soal ujian campuran dari mata pelajaran: "+Object.keys(KUR[S.jenjang]).join(", ")+". Bagi rata antar mata pelajaran dan acak urutannya.",{label:"Ujian campur"}); return; } buat("Mata pelajaran: "+S.mapel+(S.topik?". Topik: "+S.topik:". Topik: campuran dari berbagai bab utama, urutan acak."),{label:S.mapel+(S.topik?" \u00b7 "+S.topik:"")}); };
tombolLemah();
var bahan=layarTerakhir();
if(bahan){ el("label","Atau dari layar","redup"); var d=el("button","Buat dari soal layar terakhir","utama"); d.onclick=function(){ buat(bahan,{label:"Dari layar"}); };
el("p",bahan.slice(0,160)+(bahan.length>160?"...":""),"redup"); }
el("label","Atau tulis topik sendiri","redup");
var t=el("textarea"); t.placeholder="Misalnya: pecahan kelas 5"; t.value=bebas; t.oninput=function(){ bebas=t.value; };
var b=el("button","Buat dari topik","utama"); b.onclick=function(){ if(t.value.trim()) buat("Topik: "+t.value.trim(),{label:"Topik bebas"}); };
var rw=el("button","\uD83D\uDCCA Riwayat & statistik"); rw.onclick=statistik;
K.scrollTop=posisi||0;
}

/* ===== Membuat soal ===== */
function rapikan(data,tipePilih){
var out=[];
(Array.isArray(data)?data:[]).forEach(function(q){
if(!q||!q.soal) return;
var t=q.tipe; if(!t) t=Array.isArray(q.pilihan)?"pg":(typeof q.benar==="boolean"?"bs":"isian");
if(t==="pg"){ var b=Number(q.benar); if(q.benar==null||!Array.isArray(q.pilihan)||q.pilihan.length!==4||!(b>=0&&b<=3)||b%1) return; q.benar=b; }
else if(t==="bs"){ var s=String(q.benar).toLowerCase(); if(["true","false","benar","salah"].indexOf(s)<0) return; q.benar=(s==="true"||s==="benar"); }
else if(t==="isian"){ if(q.jawaban==null||!String(q.jawaban).trim()) return; q.jawaban=String(q.jawaban); q.alternatif=Array.isArray(q.alternatif)?q.alternatif.map(String):[]; }
else return;
q.tipe=t; if(tipePilih!=="campur"&&t!==tipePilih) return; out.push(q);
});
return out;
}
function instruksiTipe(){
return S.tipe==="pg"?"Semua soal bertipe pilihan ganda (tipe \"pg\").":
S.tipe==="bs"?"Semua soal bertipe benar/salah (tipe \"bs\"): pernyataan yang harus dinilai benar atau salah.":
S.tipe==="isian"?"Semua soal bertipe isian singkat (tipe \"isian\"): jawaban berupa angka atau kata/frasa pendek yang pasti dan tidak ambigu.":
"Campur tiga tipe, urutan acak: sekitar separuh \"pg\", seperempat \"bs\", seperempat \"isian\".";
}
async function buat(bahan,meta){
var ini=++sesi; R={bahan:bahan,meta:meta,jenjang:S.jenjang,kelas:S.kelas,sulit:S.sulit,n:S.n,tipe:S.tipe,timer:(S.mode==="ujian"?0:S.timer),ujian:(S.mode==="ujian"),suara:S.suara};
kepala("Kuis latihan"); var info=el("p","Nino sedang membuat soal... 0 dtk","redup"); reaksi("celingak","Aku siapkan soalnya, ya!");
var mulaiT=Date.now(), tikBuat=setInterval(function(){ var d=Math.round((Date.now()-mulaiT)/1000); info.textContent="Nino sedang membuat soal... "+d+" dtk"+(d>=15?" (agak lama, biasanya 10-30 dtk; kalau terus lama, cek internet)":""); },1000);
var batal=new AbortController(), tmo=setTimeout(function(){ batal.abort(); },60000);
try{
var token=getToken(); if(!token) throw new Error("Masuk dengan Google dulu (cek juga internet).");
var perintah="Kamu guru berpengalaman di Indonesia. Konteks: siswa kelas "+R.kelas+" "+R.jenjang+", Kurikulum Merdeka. Sesuaikan materi, istilah, dan tingkat bahasa tepat untuk kelas "+R.kelas+"; jangan memakai materi yang baru dipelajari di kelas yang lebih tinggi.\n"+
"Buat "+R.n+" soal latihan BARU dalam bahasa Indonesia (untuk Bahasa Inggris, soal boleh berbahasa Inggris dan penjelasan tetap bahasa Indonesia) yang sesuai bahan di bawah. Ubah angka atau konteksnya, jangan menyalin soal asli.\n"+
"Tingkat kesulitan: "+SULIT[R.sulit]+"\n"+instruksiTipe()+"\n"+
"Pastikan jawaban benar dan tidak ambigu; pilihan ganda hanya punya satu jawaban benar. Tulis rumus dengan simbol biasa. Penjelasan singkat (1-2 kalimat).\n"+
"Balas HANYA JSON array. Bentuk tiap tipe:\n"+
"pg: {\"tipe\":\"pg\",\"soal\":\"...\",\"pilihan\":[\"...\",\"...\",\"...\",\"...\"],\"benar\":0,\"penjelasan\":\"...\"} (benar = nomor 0 sampai 3)\n"+
"bs: {\"tipe\":\"bs\",\"soal\":\"pernyataan...\",\"benar\":true,\"penjelasan\":\"...\"}\n"+
"isian: {\"tipe\":\"isian\",\"soal\":\"...\",\"jawaban\":\"...\",\"alternatif\":[\"bentuk lain yang juga benar\"],\"penjelasan\":\"...\"}\n\n"+
"Bahan:\n"+bahan.slice(0,4000);
var r=await fetch("https://niko-gemini.nazril-niko.workers.dev/?api=generativelanguage&model=" + MODEL,{method:"POST",
signal:batal.signal,headers:{"Content-Type":"application/json","Authorization":"Bearer "+token},
body:JSON.stringify({contents:[{role:"user",parts:[{text:perintah}]}],generationConfig:{responseMimeType:"application/json",maxOutputTokens:8192}})});
var d; try{ d=await r.json(); }catch(e){ throw new Error("Server tidak menjawab dengan benar (kode "+r.status+"). Coba lagi atau ganti jaringan."); }
if(!r.ok) throw new Error((d.error&&d.error.message)||"Terjadi kesalahan");
var teks=d.candidates[0].content.parts.map(function(p){return p.text||""}).join("");
var data; try{ data=JSON.parse(teks.replace(/^\s*```(json)?|```\s*$/g,"")); }catch(e){ throw new Error("Format soal tidak terbaca. Coba lagi."); }
data=rapikan(data,R.tipe).slice(0,R.n);
if(!data.length) throw new Error("Soal tidak lengkap. Coba lagi.");
if(ini!==sesi) return;
soal=data; no=0; skor=0; hasilList=[]; t0=Date.now(); ujianEnd=t0+soal.length*60000; tampil();
}catch(e){ if(ini===sesi){ awal("Gagal: "+(e&&e.name==="AbortError"?"Server terlalu lama menjawab (lebih dari 60 detik). Cek internet atau coba jumlah soal lebih sedikit.":pesanJelas(e.message))); } }
finally{ clearTimeout(tmo); clearInterval(tikBuat); }
}

/* ===== Mengerjakan soal ===== */
function judulSoal(){ return "Soal "+(no+1)+"/"+soal.length+(R&&R.ujian?"":"  \u00b7  Skor "+skor); }
function tampil(){
var q=soal[no]; kepala(judulSoal());
var kunci=false, reveal=function(){}, demo=function(){}, sisa=R.timer, wk=null, terapSuara=function(){}, bacaPil="", vst=null;
if(R.ujian){ wk=el("p","","redup");
var tikU=function(){ var sU=Math.ceil((ujianEnd-Date.now())/1000); wk.textContent="\u23F1 Sisa waktu ujian "+fmt(Math.max(sU,0)); return sU; };
if(tikU()<=0){ akhiriUjian(); return; }
tmr=setInterval(function(){ if(tikU()<=0) akhiriUjian(); },1000); }
else if(R.timer){ wk=el("p","\u23F1 "+sisa+" dtk","redup");
tmr=setInterval(function(){ sisa--; wk.textContent="\u23F1 "+Math.max(sisa,0)+" dtk"; if(sisa<=0) selesai(false,true); },1000); }
el("p","["+NAMA_TIPE[q.tipe]+"]","redup"); el("p",q.soal);
var bacaan="Soal nomor "+(no+1)+". "+q.soal+(q.tipe==="bs"?". Benar atau salah?":"");
if(R.suara){
var bc=el("button","\uD83D\uDD0A Bacakan lagi"); bc.onclick=function(){ if(!kunci) bicara(bacaan+bacaPil); };
var mk=el("button","\uD83C\uDFA4 Jawab dengan suara","utama"); vst=el("p","","redup");
mk.onclick=function(){ if(kunci) return; vst.textContent="Mendengarkan..."; dengar(function(t){ vst.textContent="Terdengar: "+t; terapSuara(t); },function(m){ vst.textContent=m; }); };
}
var d=null;
function selesai(tepat,habis,dipilih){
if(kunci) return; kunci=true; stopTimer(); stopSuara(); if(d) d.disabled=true;
if(tepat) skor++;
hasilList.push({tipe:q.tipe,tepat:tepat,q:q,dipilih:(dipilih==null?null:dipilih)});
if(R.ujian){ no++; if(no<soal.length) tampil(); else hasil(); return; }
K.querySelector("h3 span").textContent=judulSoal();
reveal(dipilih);
reaksi(tepat?"lompat":"celingak", tepat?"Benar! Hebat!":habis?"Waktunya habis!":"Belum tepat, ayo coba lagi!");
el("p",(habis?"Waktu habis. ":tepat?"Benar. ":"Belum tepat. ")+(tepat?"":"Jawaban benar: "+jawabanBenar(q)+". ")+(q.penjelasan||""));
if(R.suara) bicara((habis?"Waktu habis. ":tepat?"Benar. ":"Belum tepat. ")+(tepat?"":"Jawaban benar "+jawabanBenar(q)+". ")+(q.penjelasan||""));
var l=el("button",no+1<soal.length?"Lanjut":"Lihat hasil","utama");
l.onclick=function(){ no++; if(no<soal.length) tampil(); else hasil(); }; l.scrollIntoView({block:"nearest"});
}
if(q.tipe==="pg"){
var urut=shuffle([0,1,2,3]);
bacaPil=". Pilihan. "+urut.map(function(a,i){ return "ABCD"[i]+". "+bersih(q.pilihan[a]); }).join(". ");
var tombol=urut.map(function(asli,i){ var b=el("button","ABCD"[i]+".  "+bersih(q.pilihan[asli])); b.dataset.asli=asli; b.onclick=function(){ selesai(asli===q.benar,false,asli); }; return b; });
reveal=function(p){ tombol.forEach(function(t){ var a=Number(t.dataset.asli); t.disabled=true; if(a===q.benar) t.className="benar"; else if(a===p) t.className="salah"; }); };
demo=function(){ tombol[urut.indexOf(q.benar)].click(); };
terapSuara=function(t){ var i=nomorSuara(t,urut.map(function(a){ return bersih(q.pilihan[a]); })); if(i<0){ vst.textContent="Terdengar: "+t+" (tidak dikenali, sebut A, B, C, atau D)"; return; } tombol[i].click(); };
}else if(q.tipe==="bs"){
var tb=[true,false].map(function(v){ var b=el("button",v?"Benar":"Salah"); b.dataset.v=String(v); b.onclick=function(){ selesai(v===q.benar,false,v); }; return b; });
reveal=function(p){ tb.forEach(function(t){ var v=t.dataset.v==="true"; t.disabled=true; if(v===q.benar) t.className="benar"; else if(v===p) t.className="salah"; }); };
demo=function(){ tb[q.benar?0:1].click(); };
terapSuara=function(t){ var v=benarSalahSuara(t); if(v===null){ vst.textContent="Terdengar: "+t+" (sebut benar atau salah)"; return; } tb[v?0:1].click(); };
}else{
var inp=el("input"); inp.type="text"; inp.placeholder="Ketik jawabanmu"; inp.setAttribute("autocomplete","off");
var cek=el("button",R.ujian?"Simpan jawaban":"Periksa jawaban","utama");
var kirim=function(){ if(!inp.value.trim()) return; selesai(cocok(inp.value,q),false,inp.value); };
cek.onclick=kirim; inp.onkeydown=function(e){ if(e.key==="Enter") kirim(); };
reveal=function(){ inp.disabled=true; cek.disabled=true; };
demo=function(){ inp.value=q.jawaban; kirim(); };
terapSuara=function(t){ inp.value=t.trim(); kirim(); };
}
if(!R.ujian){ d=el("button","Demo AI Jawab","utama"); d.onclick=function(){ d.disabled=true; demo(); }; }
if(R.suara) bicara(bacaan+bacaPil);
}

/* ===== Hasil & riwayat ===== */
function simpanRiwayat(dur){
var tp={}; hasilList.forEach(function(h){ var a=tp[h.tipe]||(tp[h.tipe]=[0,0]); a[1]++; if(h.tepat) a[0]++; });
var h=lsGet("kuis_riwayat",[]);
h.unshift({w:Date.now(),j:R.jenjang,k:R.kelas,m:R.meta.label,s:R.sulit,n:soal.length,skor:skor,d:dur,tp:tp,uj:(R.ujian?1:0),sl:salahRingkas()});
lsSet("kuis_riwayat",h.slice(0,100));
}
function hasil(){
stopTimer();
var dur=Math.round((Date.now()-t0)/1000), n=soal.length, pct=Math.round(skor*100/n);
simpanRiwayat(dur);
kepala(R.ujian?"Hasil ujian":"Hasil kuis"); el("p","Skor kamu: "+skor+" dari "+n+" ("+pct+"%)");
el("p","Waktu "+fmt(dur)+"  \u00b7  Kelas "+R.kelas+" "+R.jenjang+" \u00b7 "+R.meta.label+" \u00b7 "+R.sulit,"redup");
reaksi(pct>=50?"menari":"lambai", skor===n?"Sempurna! Keren!":pct>=50?"Bagus, terus berlatih!":"Semangat, pasti bisa!");
var salah=hasilList.filter(function(h){ return !h.tepat; });
if(salah.length){ el("p","Perlu dipelajari lagi:","redup");
salah.forEach(function(h){ el("p","\u2022 "+h.q.soal+"\n   Jawaban: "+jawabanBenar(h.q)+(h.dipilih===null?"  (tidak dijawab)":"")+(R.ujian&&h.q.penjelasan?"\n   Penjelasan: "+h.q.penjelasan:"")); }); }
el("button",R.ujian?"Ulangi ujian (soal baru)":"Latihan lagi (soal baru)","utama").onclick=function(){ buat(R.bahan,R.meta); };
tombolLemah();
tombolKartu(R.ujian?"Hasil ujian":"Hasil kuis",R.meta.label+" \u00b7 "+R.jenjang+" kelas "+R.kelas,pct,["Skor "+skor+" dari "+n,"Waktu "+fmt(dur),"Tingkat: "+R.sulit]);
el("button","Ubah pengaturan").onclick=function(){ awal(); };
el("button","\uD83D\uDCCA Riwayat & statistik").onclick=statistik;
}
function statistik(){
kepala("Riwayat & statistik"); var h=lsGet("kuis_riwayat",[]);
if(!h.length){ el("p","Belum ada kuis yang selesai. Ayo mulai kuis pertamamu!","redup"); el("button","Kembali","utama").onclick=function(){ awal(); }; return; }
var ts=0, tk=0, best=0, grup={}, tipe={};
h.forEach(function(x){ ts+=x.n; tk+=x.skor; best=Math.max(best,Math.round(x.skor*100/x.n));
var k=x.j+(x.k?" kelas "+x.k:"")+" \u00b7 "+x.m, g=grup[k]||(grup[k]={n:0,s:0,c:0}); g.n+=x.n; g.s+=x.skor; g.c++;
Object.keys(x.tp||{}).forEach(function(t){ var a=tipe[t]||(tipe[t]=[0,0]); a[0]+=x.tp[t][0]; a[1]+=x.tp[t][1]; }); });
var acc=Math.round(tk*100/ts);
el("p","Kuis selesai: "+h.length+"\nTotal soal: "+ts+"\nAkurasi keseluruhan: "+acc+"%\nNilai terbaik: "+best+"%");
var bar=function(p){ var b=el("div",null,"bar"); var i=document.createElement("div"); i.style.width=p+"%"; b.appendChild(i); };
bar(acc);
el("p","Per mata pelajaran (terlemah di atas)","redup");
Object.keys(grup).map(function(k){ return {k:k,p:Math.round(grup[k].s*100/grup[k].n),c:grup[k].c}; })
.sort(function(a,b){ return a.p-b.p; }).forEach(function(g){ el("p",(g.p<60?"\u26A0 ":"")+g.k+" \u2014 "+g.p+"% ("+g.c+" kuis)"); bar(g.p); });
el("p","Per tipe soal","redup");
Object.keys(tipe).forEach(function(t){ el("p",NAMA_TIPE[t]+": "+Math.round(tipe[t][0]*100/tipe[t][1])+"% ("+tipe[t][0]+"/"+tipe[t][1]+")"); });
el("p","10 kuis terakhir","redup");
h.slice(0,10).forEach(function(x){ el("p",new Date(x.w).toLocaleDateString("id-ID",{day:"numeric",month:"short"})+"  "+x.j+(x.k?" kls "+x.k:"")+" \u00b7 "+x.m+" \u00b7 "+x.s+"  \u2192  "+x.skor+"/"+x.n+(x.d?"  ("+fmt(x.d)+")":"")); });
tombolLemah();
tombolKartu("Statistik belajar","Kuis selesai: "+h.length,acc,["Total soal: "+ts,"Akurasi: "+acc+"%","Nilai terbaik: "+best+"%"]);
el("button","Kembali","utama").onclick=function(){ awal(); };
var hp=el("button","Hapus riwayat"); hp.onclick=function(){ if(hp.dataset.y){ lsSet("kuis_riwayat",[]); statistik(); } else { hp.dataset.y="1"; hp.textContent="Ketuk lagi untuk menghapus semua"; } };
}

var tb0=document.createElement("button"); tb0.id="kuisBtn"; tb0.type="button"; tb0.textContent="Kuis latihan";
tb0.onclick=function(){ awal(); }; if(menu) menu.insertBefore(tb0,menu.firstChild);
window.bukaKuis=function(){ awal(); };
})();
