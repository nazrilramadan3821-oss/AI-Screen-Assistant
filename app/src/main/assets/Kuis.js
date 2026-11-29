/* Kuis latihan AI Asisten - dimuat dari index.html lewat <script src="kuis.js"></script> */
var KUIS_CSS="#kuis{position:fixed;inset:0;z-index:30;background:var(--bg);display:flex;flex-direction:column;padding:16px;gap:12px;overflow:auto}\n#kuis[hidden]{display:none}\n#kuis h3{margin:0;display:flex;justify-content:space-between;align-items:center;font-size:18px}\n#kuis button{background:var(--panel);border:1px solid var(--line);color:var(--text);border-radius:12px;padding:12px 14px;font:15px system-ui;text-align:left}\n#kuis button.utama{background:linear-gradient(135deg,var(--a),var(--b));border:0;text-align:center;font-weight:600}\n#kuis button.benar{background:#14532d;border-color:#22c55e;opacity:1}\n#kuis button.salah{background:#5f1d1d;border-color:#ef4444;opacity:1}\n#kuis button.chip{padding:8px 13px;border-radius:999px;font-size:14px;text-align:center}\n#kuis button.chip.on{background:linear-gradient(135deg,var(--a),var(--b));border:0;font-weight:600}\n#kuis .baris{display:flex;flex-wrap:wrap;gap:8px}\n#kuis select,#kuis input[type=text]{width:100%;background:var(--panel);color:var(--text);border:1px solid var(--line);border-radius:12px;padding:11px 12px;font:15px system-ui}\n#kuis textarea{flex:none;width:100%;min-height:80px}\n#kuis p{margin:0;white-space:pre-wrap}\n#kuis .redup{color:var(--mut);font-size:13px}\n#kuis .bar{height:8px;border-radius:6px;background:var(--line);overflow:hidden;margin-top:-6px}\n#kuis .bar>div{height:100%;background:linear-gradient(90deg,var(--a),var(--b))}\n#menuAtur #kuisBtn::before{content:\"\\1F4DD  \"}";
(function(){
var menu=document.getElementById("menuAtur"); if(!menu) return;
/* Buang kuis versi lama yang masih ada di index.html, lalu pasang yang baru */
var lamaBtn=document.getElementById("kuisBtn"); if(lamaBtn) lamaBtn.remove();
var lamaK=document.getElementById("kuis"); if(lamaK) lamaK.remove();
var gaya=document.createElement("style"); gaya.id="kuis-css"; gaya.textContent=KUIS_CSS; document.head.appendChild(gaya);
var K=document.createElement("div"); K.id="kuis"; K.hidden=true; document.body.appendChild(K);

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

var S=Object.assign({jenjang:"SMP",kelas:7,mapel:"Matematika",topik:"",n:5,sulit:"Sedang",tipe:"campur",timer:0}, lsGet("kuis_set",{}));
if(!KUR[S.jenjang]) S.jenjang="SMP";
if(!KUR[S.jenjang][S.mapel]){ S.mapel=Object.keys(KUR[S.jenjang])[0]; S.topik=""; }
S.kelas=Number(S.kelas); if(DAFTAR_KELAS[S.jenjang].indexOf(S.kelas)<0) S.kelas=DAFTAR_KELAS[S.jenjang][0];

var soal=[], no=0, skor=0, sesi=0, tmr=null, t0=0, R=null, hasilList=[], bebas="";

/* ===== Helper UI ===== */
function el(tag,teks,kelas,induk){ var e=document.createElement(tag); if(teks!=null) e.textContent=teks; if(kelas) e.className=kelas; (induk||K).appendChild(e); return e; }
function reaksi(a,t){ try{Android.reaksi(a,t)}catch(e){} }
function stopTimer(){ if(tmr){ clearInterval(tmr); tmr=null; } }
function kepala(judul){ stopTimer(); K.innerHTML=""; var h=el("h3"); var s=document.createElement("span"); s.textContent=judul;
var x=document.createElement("button"); x.textContent="Tutup"; x.onclick=function(){ sesi++; stopTimer(); K.hidden=true; }; h.append(s,x); }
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
chips("Waktu per soal",TIMER_OPSI,S.timer,function(v){ S.timer=v; simpanS(); ulang(); });
var mulai=el("button","Mulai kuis "+S.mapel+" kelas "+S.kelas,"utama");
mulai.onclick=function(){ buat("Mata pelajaran: "+S.mapel+(S.topik?". Topik: "+S.topik:". Topik: campuran dari berbagai bab utama, urutan acak."),{label:S.mapel+(S.topik?" \u00b7 "+S.topik:"")}); };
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
var ini=++sesi; R={bahan:bahan,meta:meta,jenjang:S.jenjang,kelas:S.kelas,sulit:S.sulit,n:S.n,tipe:S.tipe,timer:S.timer};
kepala("Kuis latihan"); el("p","Nino sedang membuat soal...","redup"); reaksi("celingak","Aku siapkan soalnya, ya!");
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
headers:{"Content-Type":"application/json","Authorization":"Bearer "+token},
body:JSON.stringify({contents:[{role:"user",parts:[{text:perintah}]}],generationConfig:{responseMimeType:"application/json",maxOutputTokens:8192}})});
var d=await r.json(); if(!r.ok) throw new Error((d.error&&d.error.message)||"Terjadi kesalahan");
var teks=d.candidates[0].content.parts.map(function(p){return p.text||""}).join("");
var data; try{ data=JSON.parse(teks.replace(/^\s*```(json)?|```\s*$/g,"")); }catch(e){ throw new Error("Format soal tidak terbaca. Coba lagi."); }
data=rapikan(data,R.tipe).slice(0,R.n);
if(!data.length) throw new Error("Soal tidak lengkap. Coba lagi.");
if(ini!==sesi) return;
soal=data; no=0; skor=0; hasilList=[]; t0=Date.now(); tampil();
}catch(e){ if(ini===sesi){ awal("Gagal: "+pesanJelas(e.message)); } }
}

/* ===== Mengerjakan soal ===== */
function judulSoal(){ return "Soal "+(no+1)+"/"+soal.length+"  \u00b7  Skor "+skor; }
function tampil(){
var q=soal[no]; kepala(judulSoal());
var kunci=false, reveal=function(){}, demo=function(){}, sisa=R.timer, wk=null;
if(R.timer){ wk=el("p","\u23F1 "+sisa+" dtk","redup");
tmr=setInterval(function(){ sisa--; wk.textContent="\u23F1 "+Math.max(sisa,0)+" dtk"; if(sisa<=0) selesai(false,true); },1000); }
el("p","["+NAMA_TIPE[q.tipe]+"]","redup"); el("p",q.soal);
var d=null;
function selesai(tepat,habis,dipilih){
if(kunci) return; kunci=true; stopTimer(); if(d) d.disabled=true;
if(tepat) skor++;
hasilList.push({tipe:q.tipe,tepat:tepat,q:q});
K.querySelector("h3 span").textContent=judulSoal();
reveal(dipilih);
reaksi(tepat?"lompat":"celingak", tepat?"Benar! Hebat!":habis?"Waktunya habis!":"Belum tepat, ayo coba lagi!");
el("p",(habis?"Waktu habis. ":tepat?"Benar. ":"Belum tepat. ")+(tepat?"":"Jawaban benar: "+jawabanBenar(q)+". ")+(q.penjelasan||""));
var l=el("button",no+1<soal.length?"Lanjut":"Lihat hasil","utama");
l.onclick=function(){ no++; if(no<soal.length) tampil(); else hasil(); }; l.scrollIntoView({block:"nearest"});
}
if(q.tipe==="pg"){
var urut=shuffle([0,1,2,3]);
var tombol=urut.map(function(asli,i){ var b=el("button","ABCD"[i]+".  "+bersih(q.pilihan[asli])); b.dataset.asli=asli; b.onclick=function(){ selesai(asli===q.benar,false,asli); }; return b; });
reveal=function(p){ tombol.forEach(function(t){ var a=Number(t.dataset.asli); t.disabled=true; if(a===q.benar) t.className="benar"; else if(a===p) t.className="salah"; }); };
demo=function(){ tombol[urut.indexOf(q.benar)].click(); };
}else if(q.tipe==="bs"){
var tb=[true,false].map(function(v){ var b=el("button",v?"Benar":"Salah"); b.dataset.v=String(v); b.onclick=function(){ selesai(v===q.benar,false,v); }; return b; });
reveal=function(p){ tb.forEach(function(t){ var v=t.dataset.v==="true"; t.disabled=true; if(v===q.benar) t.className="benar"; else if(v===p) t.className="salah"; }); };
demo=function(){ tb[q.benar?0:1].click(); };
}else{
var inp=el("input"); inp.type="text"; inp.placeholder="Ketik jawabanmu"; inp.setAttribute("autocomplete","off");
var cek=el("button","Periksa jawaban","utama");
var kirim=function(){ if(!inp.value.trim()) return; selesai(cocok(inp.value,q),false,inp.value); };
cek.onclick=kirim; inp.onkeydown=function(e){ if(e.key==="Enter") kirim(); };
reveal=function(){ inp.disabled=true; cek.disabled=true; };
demo=function(){ inp.value=q.jawaban; kirim(); };
}
d=el("button","Demo AI Jawab","utama"); d.onclick=function(){ d.disabled=true; demo(); };
}

/* ===== Hasil & riwayat ===== */
function simpanRiwayat(dur){
var tp={}; hasilList.forEach(function(h){ var a=tp[h.tipe]||(tp[h.tipe]=[0,0]); a[1]++; if(h.tepat) a[0]++; });
var h=lsGet("kuis_riwayat",[]);
h.unshift({w:Date.now(),j:R.jenjang,k:R.kelas,m:R.meta.label,s:R.sulit,n:soal.length,skor:skor,d:dur,tp:tp});
lsSet("kuis_riwayat",h.slice(0,100));
}
function hasil(){
stopTimer();
var dur=Math.round((Date.now()-t0)/1000), n=soal.length, pct=Math.round(skor*100/n);
simpanRiwayat(dur);
kepala("Hasil kuis"); el("p","Skor kamu: "+skor+" dari "+n+" ("+pct+"%)");
el("p","Waktu "+fmt(dur)+"  \u00b7  Kelas "+R.kelas+" "+R.jenjang+" \u00b7 "+R.meta.label+" \u00b7 "+R.sulit,"redup");
reaksi(pct>=50?"menari":"lambai", skor===n?"Sempurna! Keren!":pct>=50?"Bagus, terus berlatih!":"Semangat, pasti bisa!");
var salah=hasilList.filter(function(h){ return !h.tepat; });
if(salah.length){ el("p","Perlu dipelajari lagi:","redup");
salah.forEach(function(h){ el("p","\u2022 "+h.q.soal+"\n   Jawaban: "+jawabanBenar(h.q)); }); }
el("button","Latihan lagi (soal baru)","utama").onclick=function(){ buat(R.bahan,R.meta); };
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
el("button","Kembali","utama").onclick=function(){ awal(); };
var hp=el("button","Hapus riwayat"); hp.onclick=function(){ if(hp.dataset.y){ lsSet("kuis_riwayat",[]); statistik(); } else { hp.dataset.y="1"; hp.textContent="Ketuk lagi untuk menghapus semua"; } };
}

var tb0=document.createElement("button"); tb0.id="kuisBtn"; tb0.type="button"; tb0.textContent="Kuis latihan";
tb0.onclick=function(){ awal(); }; menu.insertBefore(tb0,menu.firstChild);
})();
