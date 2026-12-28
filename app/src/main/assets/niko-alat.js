/* Alat harian NIKO: tugas prioritas, ulangi hafalan (spaced repetition), kalkulator,
 * konversi satuan dan mata uang, ringkas notifikasi + saran balasan.
 * Semua data disimpan di HP (localStorage). Dibuka dari tombol "Alat" di menu +.
 * Memakai fungsi dari index.html: kirim(), mode, box, tombolMsg tidak dipakai di sini.
 */
(function(){
'use strict';
var el=function(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
var ls={
  ambil:function(k,d){try{var v=JSON.parse(localStorage.getItem(k));return v==null?d:v}catch(e){return d}},
  simpan:function(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
};
var DAY=864e5;

// ---------- gaya ----------
var st=document.createElement('style');
st.textContent=
'.alatTabs{display:flex;gap:8px;overflow-x:auto;padding:0 0 10px;margin:0 -4px;scrollbar-width:none}'+
'.alatTabs::-webkit-scrollbar{display:none}'+
'.alatTab{flex:none;padding:8px 14px;border-radius:99px;background:var(--panel);border:1px solid var(--line);color:var(--mut);font:inherit;font-size:13.5px}'+
'.alatTab[aria-pressed="true"]{color:var(--tx);border-color:var(--blue)}'+
'.alatIn{width:100%;box-sizing:border-box;height:42px;border-radius:12px;border:1px solid var(--line);background:var(--panel);color:var(--tx);padding:0 12px;font:inherit;font-size:14.5px;margin:4px 0}'+
'.alatRow{display:flex;gap:8px;align-items:center;margin:6px 0}'+
'.alatRow>*{min-width:0}'+
'.alatRow>.alatIn{width:auto;flex:1}'+
'.alatBtn{padding:10px 16px;border-radius:12px;background:linear-gradient(135deg,#3b82f6,#7c5cff);border:0;color:#fff;font:700 13.5px system-ui}'+
'.alatBtn.lembut{background:var(--panel);border:1px solid var(--line);color:var(--tx);font-weight:600}'+
'.gJudul{font:800 17px system-ui;margin:2px 0 4px}.gLangkah{font:700 13.5px system-ui;margin:12px 0 6px}.gChips{display:flex;flex-wrap:wrap;gap:8px}'+
'.gChip{padding:9px 13px;border-radius:999px;border:1.5px solid var(--line);background:var(--panel);color:var(--tx);font:600 13.5px system-ui}.gChip.on{border-color:#7c5cff;background:rgba(124,92,255,.22);color:var(--tx)}'+
'.gBesar{width:100%;padding:15px;font-size:16px;margin-top:14px;border-radius:14px}.gLanjut{margin-top:12px;border:1px solid var(--line);border-radius:12px;padding:4px 12px;background:var(--panel)}.gLanjut summary{padding:10px 0;font:600 13.5px system-ui;cursor:pointer}'+
'.alatKecil{padding:6px 10px;border-radius:10px;background:var(--panel);border:1px solid var(--line);color:var(--tx);font-size:12.5px}'+
'.alatHasil{font-size:22px;font-weight:700;margin:10px 2px;word-break:break-word}'+
'.alatInfo{font-size:12.5px;color:var(--mut);margin:6px 2px}'+
'.alatT{display:flex;gap:10px;align-items:flex-start;padding:10px 12px;margin:6px 0;border-radius:14px;background:var(--panel);border:1px solid var(--line)}'+
'.alatT.selesai b{text-decoration:line-through;opacity:.55}'+
'.alatT>div{flex:1;min-width:0}'+
'.alatT b{display:block;font-size:14.5px;font-weight:600;word-break:break-word}'+
'.alatT small{color:var(--mut);font-size:12px}'+
'.alatT.telat small.tg{color:#f87171}'+
'.alatLencana{display:inline-block;min-width:16px;padding:0 5px;margin-left:4px;border-radius:99px;background:#ef4444;color:#fff;font-size:10px;line-height:16px;text-align:center}'+
'.alatSel{flex:1;height:42px;border-radius:12px;border:1px solid var(--line);background:var(--panel);color:var(--tx);padding:0 8px;font:inherit;font-size:14px}';
document.head.appendChild(st);

// ---------- kirim ke AI (selalu di mode AI Chat) ----------
function kirimAI(prompt,label){
  try{
    if(typeof sedangMenjawab!=='undefined'&&sedangMenjawab){return false}
    var m0=document.querySelector('.mode');
    if(typeof mode!=='undefined'&&mode!=='AI Chat'&&m0)m0.click();
    tutup();
    var b=document.getElementById('box');if(b){b.value='';}
    kirim(prompt.slice(0,3300),label,label);
    return true;
  }catch(e){return false}
}

// ---------- Tugas prioritas ----------
var K_TUGAS='niko-tugas';
var tugas=ls.ambil(K_TUGAS,[]);if(!Array.isArray(tugas))tugas=[];
function simpanTugas(){ls.simpan(K_TUGAS,tugas);lencana()}
function kelompok(t,now){
  if(!t.due)return 3;
  if(t.due<now)return 0;
  var h=new Date(now);h.setHours(23,59,59,999);
  if(t.due<=h.getTime())return 1;
  return t.due-now<=3*DAY?2:3;
}
var NAMA_KEL=['Terlambat','Hari ini','Dalam 3 hari','Nanti'];
var NAMA_P={3:'Tinggi',2:'Sedang',1:'Rendah'};
function urutkan(a){
  var now=Date.now();
  return a.slice().sort(function(x,y){
    return ((x.done?1:0)-(y.done?1:0))||(kelompok(x,now)-kelompok(y,now))||(y.p-x.p)||((x.due||Infinity)-(y.due||Infinity));
  });
}
function fmtWaktu(ms){
  try{return new Date(ms).toLocaleString('id-ID',{weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}catch(e){return new Date(ms).toString()}
}
function tabTugas(h){
  var f=el('div','alatRow');
  var i=el('input','alatIn');i.placeholder='Tugas baru…';i.maxLength=120;i.style.margin='0';
  f.appendChild(i);h.appendChild(f);
  var f2=el('div','alatRow');
  var d=el('input','alatIn');d.type='datetime-local';d.style.margin='0';d.setAttribute('aria-label','Tenggat');
  var p=el('select','alatSel');[[3,'Tinggi'],[2,'Sedang'],[1,'Rendah']].forEach(function(x){var o=el('option',null,x[1]);o.value=x[0];if(x[0]===2)o.selected=true;p.appendChild(o)});
  p.style.flex='0 0 104px';f2.appendChild(d);f2.appendChild(p);h.appendChild(f2);
  var tb=el('button','alatBtn','Tambah tugas');tb.type='button';
  tb.onclick=function(){
    var t=i.value.trim();if(!t){i.focus();return}
    var due=d.value?new Date(d.value).getTime():null;if(due!==null&&isNaN(due))due=null;
    tugas.push({id:Date.now()+Math.random().toString(36).slice(2,6),t:t,due:due,p:+p.value,done:false});
    if(tugas.length>100)tugas=tugas.slice(-100);
    simpanTugas();render();
  };
  h.appendChild(tb);
  i.onkeydown=function(e){if(e.key==='Enter')tb.click()};
  var aktif=urutkan(tugas);
  if(!aktif.length){h.appendChild(el('div','alatInfo','Belum ada tugas. Tambahkan tugas dengan tenggat, aplikasi mengurutkan yang paling mendesak di atas.'));return}
  var now=Date.now(),terakhir=-1;
  aktif.forEach(function(x){
    var k=x.done?4:kelompok(x,now);
    if(k!==terakhir){terakhir=k;h.appendChild(el('h2','pcJudul',k===4?'Selesai':NAMA_KEL[k]))}
    var r=el('div','alatT'+(x.done?' selesai':'')+(k===0?' telat':''));
    var cb=el('button','alatKecil',x.done?'↺':'✓');cb.type='button';cb.setAttribute('aria-label',x.done?'Batalkan selesai':'Tandai selesai');
    cb.onclick=function(){x.done=!x.done;simpanTugas();render()};
    var isi=el('div');isi.appendChild(el('b',null,x.t));
    isi.appendChild(el('small','tg',NAMA_P[x.p]+(x.due?' · '+fmtWaktu(x.due):' · tanpa tenggat')));
    r.appendChild(cb);r.appendChild(isi);
    if(x.due&&!x.done){
      var ing=el('button','alatKecil','⏰');ing.type='button';ing.setAttribute('aria-label','Buat pengingat');
      ing.onclick=function(){try{Android.buatPengingat(x.t,x.due)}catch(e){ing.textContent='✗'}};
      r.appendChild(ing);
    }
    var hp=el('button','alatKecil','🗑');hp.type='button';hp.setAttribute('aria-label','Hapus');
    hp.onclick=function(){tugas=tugas.filter(function(y){return y!==x});simpanTugas();render()};
    r.appendChild(hp);h.appendChild(r);
  });
  var belum=aktif.filter(function(x){return !x.done});
  if(belum.length>1){
    var ai=el('button','alatBtn lembut','Minta AI atur prioritas & beri saran');ai.type='button';ai.style.marginTop='10px';
    ai.onclick=function(){
      var baris=belum.slice(0,25).map(function(x){return '- ['+NAMA_P[x.p]+'] '+x.t+(x.due?' (tenggat: '+fmtWaktu(x.due)+')':'')}).join('\n');
      kirimAI('Sekarang '+fmtWaktu(Date.now())+'. Ini daftar tugasku. Urutkan dari yang paling mendesak, beri alasan singkat, dan sarankan rencana kerja hari ini.\n\n'+baris,'📋 Atur prioritas tugasku ('+belum.length+' tugas)');
    };
    h.appendChild(ai);
  }
}

// ---------- Ulangi hafalan ----------
var K_KARTU='niko-kartu';
var kartu=ls.ambil(K_KARTU,[]);if(!Array.isArray(kartu))kartu=[];
var JEDA=[1,3,7,14,30];
function simpanKartu(){ls.simpan(K_KARTU,kartu);lencana()}
window.tambahKartu=function(q,a){
  q=String(q||'').replace(/\s+/g,' ').trim().slice(0,200);a=String(a||'').trim().slice(0,1200);
  if(!a)return null;
  if(kartu.some(function(k){return k.a===a}))return false;
  kartu.push({id:Date.now()+Math.random().toString(36).slice(2,6),q:q||'(tanpa pertanyaan)',a:a,tahap:0,jatuh:Date.now()+JEDA[0]*DAY});
  if(kartu.length>200)kartu=kartu.slice(-200);
  simpanKartu();return true;
};
function jatuhTempo(){var n=Date.now();return kartu.filter(function(k){return k.jatuh<=n}).sort(function(a,b){return a.jatuh-b.jatuh})}
var tampilJawab=false;
function tabUlangi(h){
  var due=jatuhTempo();
  h.appendChild(el('div','alatInfo','Ketuk "Hafalkan" di bawah jawaban AI untuk menyimpan kartu. Kartu muncul lagi setelah 1, 3, 7, 14, lalu 30 hari.'));
  if(!kartu.length){h.appendChild(el('div','pcKosong','Belum ada kartu.'));return}
  if(!due.length){
    var nxt=kartu.reduce(function(m,k){return Math.min(m,k.jatuh)},Infinity);
    h.appendChild(el('div','alatHasil','Tidak ada yang perlu diulang 🎉'));
    h.appendChild(el('div','alatInfo','Kartu berikutnya: '+fmtWaktu(nxt)));
  }else{
    var k=due[0];
    h.appendChild(el('h2','pcJudul','Perlu diulang: '+due.length));
    var kt=el('div','pcKartu');kt.appendChild(el('b',null,'Pertanyaan'));
    var q=el('p',null,k.q);q.style.cssText='margin:6px 0;font-size:15px;white-space:pre-wrap';kt.appendChild(q);
    if(tampilJawab){
      kt.appendChild(el('b',null,'Jawaban'));
      var a=el('p',null,k.a);a.style.cssText='margin:6px 0;font-size:14.5px;white-space:pre-wrap;max-height:240px;overflow:auto';kt.appendChild(a);
    }
    h.appendChild(kt);
    var r=el('div','alatRow');
    if(!tampilJawab){
      var s=el('button','alatBtn','Tampilkan jawaban');s.type='button';s.onclick=function(){tampilJawab=true;render()};r.appendChild(s);
    }else{
      var lupa=el('button','alatBtn lembut','Lupa');lupa.type='button';
      lupa.onclick=function(){k.tahap=0;k.jatuh=Date.now()+10*60*1000;tampilJawab=false;simpanKartu();render()};
      var ingat=el('button','alatBtn','Ingat');ingat.type='button';
      ingat.onclick=function(){
        k.tahap=Math.min(k.tahap+1,JEDA.length);
        k.jatuh=Date.now()+(k.tahap>=JEDA.length?60:JEDA[k.tahap])*DAY;
        tampilJawab=false;simpanKartu();render();
      };
      r.appendChild(lupa);r.appendChild(ingat);
    }
    h.appendChild(r);
  }
  h.appendChild(el('h2','pcJudul','Semua kartu ('+kartu.length+')'));
  kartu.slice().sort(function(a,b){return a.jatuh-b.jatuh}).forEach(function(k){
    var r=el('div','alatT');var i=el('div');i.appendChild(el('b',null,k.q));
    i.appendChild(el('small',null,k.jatuh<=Date.now()?'Sekarang waktunya mengulang':'Ulang: '+fmtWaktu(k.jatuh)));
    var hp=el('button','alatKecil','🗑');hp.type='button';hp.setAttribute('aria-label','Hapus kartu');
    hp.onclick=function(){kartu=kartu.filter(function(y){return y!==k});tampilJawab=false;simpanKartu();render()};
    r.appendChild(i);r.appendChild(hp);h.appendChild(r);
  });
}

// ---------- Kalkulator ----------
function hitung(teks){
  var s=String(teks).replace(/\s+/g,'').replace(/[×xX]/g,'*').replace(/÷/g,'/').replace(/[−–]/g,'-').replace(/,/g,'.').replace(/\*\*/g,'^').replace(/π/g,'pi').replace(/√/g,'sqrt');
  var p=0;
  function err(){throw new Error('x')}
  function angka(){
    var m=/^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(p));if(!m)err();
    p+=m[0].length;return parseFloat(m[0]);
  }
  var FN={sqrt:Math.sqrt,sin:function(x){return Math.sin(x*Math.PI/180)},cos:function(x){return Math.cos(x*Math.PI/180)},tan:function(x){return Math.tan(x*Math.PI/180)},log:Math.log10,ln:Math.log,abs:Math.abs,round:Math.round,floor:Math.floor,ceil:Math.ceil};
  function utama(){
    var c=s[p];
    if(c==='('){p++;var v=ekspr();if(s[p]!==')')err();p++;return v}
    if(/[a-z]/i.test(c||'')){
      var m=/^[a-z]+/i.exec(s.slice(p))[0].toLowerCase();p+=m.length;
      if(m==='pi')return Math.PI;
      if(m==='e')return Math.E;
      if(!FN[m]||s[p]!=='(')err();
      p++;var a=ekspr();if(s[p]!==')')err();p++;return FN[m](a);
    }
    return angka();
  }
  function pasca(){var v=utama();while(s[p]==='%'){p++;v=v/100}return v}
  function unari(){
    if(s[p]==='-'){p++;return -unari()}
    if(s[p]==='+'){p++;return unari()}
    var b=pasca();
    if(s[p]==='^'){p++;return Math.pow(b,unari())}
    return b;
  }
  function suku(){var v=unari();while(s[p]==='*'||s[p]==='/'){var o=s[p++];var r=unari();v=o==='*'?v*r:v/r}return v}
  function ekspr(){var v=suku();while(s[p]==='+'||s[p]==='-'){var o=s[p++];var a=p;var r=suku();if(/^[\d.]+%+$/.test(s.slice(a,p)))r=v*r;v=o==='+'?v+r:v-r}return v}
  if(!s)return null;
  try{
    var hasil=ekspr();if(p!==s.length)err();
    if(!isFinite(hasil))return {galat:'Tidak terdefinisi (misalnya dibagi nol)'};
    return {nilai:hasil};
  }catch(e){return {galat:'Ekspresi belum lengkap atau tidak valid'}}
}
function fmtAngka(n){
  if(n===0)return '0';
  var a=Math.abs(n);
  if(a>=1e15||a<1e-7)return n.toExponential(6).replace(/\.?0+e/,'e');
  var r=+n.toPrecision(12);
  try{return r.toLocaleString('id-ID',{maximumFractionDigits:8})}catch(e){return String(r)}
}
window.nikoHitung=hitung;
function tabHitung(h){
  var i=el('input','alatIn');i.placeholder='Contoh: (125000 + 45000) * 15%';i.inputMode='text';i.autocomplete='off';i.setAttribute('aria-label','Ekspresi hitung');
  h.appendChild(i);
  var tombol=el('div','tlsChips');
  ['+','−','×','÷','(',')','%','^','√(','π'].forEach(function(t){
    var b=el('button','tlsChip',t);b.type='button';b.onclick=function(){i.value+=t;i.focus();ubah()};tombol.appendChild(b);
  });
  h.appendChild(tombol);
  var hasil=el('div','alatHasil','');h.appendChild(hasil);
  var r=el('div','alatRow');
  var sl=el('button','alatBtn','Jelaskan langkahnya');sl.type='button';
  var sn=el('button','alatBtn lembut','Salin hasil');sn.type='button';
  r.appendChild(sl);r.appendChild(sn);h.appendChild(r);
  var cur=null;
  function ubah(){
    var o=hitung(i.value);cur=o;
    if(!o){hasil.textContent='';hasil.style.color='';return}
    if(o.galat){hasil.textContent=o.galat;hasil.style.cssText='font-size:14px;font-weight:400;color:var(--mut)'}
    else{hasil.style.cssText='';hasil.textContent='= '+fmtAngka(o.nilai)}
  }
  i.oninput=ubah;i.onkeydown=function(e){if(e.key==='Enter')ubah()};
  sl.onclick=function(){
    ubah();if(!cur||cur.galat){i.focus();return}
    var e=i.value.trim();
    kirimAI('Jelaskan langkah demi langkah cara menghitung: '+e+'\nHasil dari kalkulatorku: '+fmtAngka(cur.nilai)+'. Periksa juga apakah hasil itu benar.','🧮 Jelaskan hitungan: '+e.slice(0,60));
  };
  sn.onclick=function(){
    ubah();if(!cur||cur.galat)return;
    var t=fmtAngka(cur.nilai),ok=false;
    try{ok=!!(window.Android&&Android.salin&&Android.salin(t))}catch(e){}
    if(!ok){try{navigator.clipboard.writeText(t);ok=true}catch(e){}}
    sn.textContent=ok?'Tersalin ✓':'Gagal menyalin';setTimeout(function(){sn.textContent='Salin hasil'},1400);
  };
  setTimeout(function(){i.focus()},60);
}

// ---------- Satuan & mata uang ----------
var KAT={
  'Panjang':{mm:.001,cm:.01,m:1,km:1000,inci:.0254,kaki:.3048,yard:.9144,mil:1609.344},
  'Berat':{mg:1e-6,g:.001,kg:1,ons:.1,ton:1000,pon:.45359237},
  'Volume':{ml:.001,L:1,'m³':1000,sdt:.005,sdm:.015,cangkir:.24,galon:3.785411784},
  'Luas':{'cm²':1e-4,'m²':1,are:100,ha:1e4,'km²':1e6,acre:4046.8564224},
  'Kecepatan':{'m/s':1,'km/jam':1/3.6,mph:.44704,knot:.514444},
  'Waktu':{detik:1,menit:60,jam:3600,hari:DAY/1000,minggu:7*DAY/1000},
  'Data':{B:1,KB:1024,MB:1048576,GB:1073741824,TB:1099511627776},
  'Suhu':{'°C':1,'°F':1,K:1},
  'Mata uang':null
};
var NAMA_UANG={IDR:'Rupiah',USD:'Dolar AS',EUR:'Euro',SGD:'Dolar Singapura',MYR:'Ringgit',JPY:'Yen',GBP:'Pound',AUD:'Dolar Australia',SAR:'Riyal Saudi',CNY:'Yuan',KRW:'Won',THB:'Baht',INR:'Rupee'};
function konversiSuhu(v,d,k){
  var c=d==='°C'?v:d==='°F'?(v-32)*5/9:v-273.15;
  return k==='°C'?c:k==='°F'?c*9/5+32:c+273.15;
}
window.nikoKonversi=function(kat,v,d,k,kurs){
  if(kat==='Suhu')return konversiSuhu(v,d,k);
  if(kat==='Mata uang'){if(!kurs||!kurs[d]||!kurs[k])return null;return v/kurs[d]*kurs[k]}
  var u=KAT[kat];return v*u[d]/u[k];
};
var K_KURS='niko-kurs';
function ambilKurs(sesudah){
  var c=ls.ambil(K_KURS,null);
  if(c&&c.rates&&Date.now()-c.t<3600e3){sesudah(c,false);return}
  var id='kurs'+Date.now();
  var selesai=false;
  var t=setTimeout(function(){if(selesai)return;selesai=true;delete window.__cb[id];sesudah(c&&c.rates?c:null,true)},15000);
  window.__cb[id]=function(raw){
    if(selesai)return;selesai=true;clearTimeout(t);
    try{
      if(String(raw).indexOf('GALAT')===0)throw new Error(raw);
      var j=JSON.parse(raw);
      if(!j.rates)throw new Error('kosong');
      var baru={t:Date.now(),rates:j.rates,diperbarui:j.diperbarui||''};
      ls.simpan(K_KURS,baru);sesudah(baru,false);
    }catch(e){sesudah(c&&c.rates?c:null,true)}
  };
  try{Android.mintaKurs(id)}catch(e){selesai=true;clearTimeout(t);delete window.__cb[id];sesudah(c&&c.rates?c:null,true)}
}
var katAktif='Panjang';
function tabSatuan(h){
  var cp=el('div','tlsChips');
  Object.keys(KAT).forEach(function(n){
    var b=el('button','tlsChip',n);b.type='button';
    if(n===katAktif)b.style.borderColor='var(--blue)';
    b.onclick=function(){katAktif=n;render()};cp.appendChild(b);
  });
  h.appendChild(cp);
  var v=el('input','alatIn');v.value='1';v.inputMode='decimal';v.setAttribute('aria-label','Jumlah');h.appendChild(v);
  var r=el('div','alatRow');
  var d=el('select','alatSel'),k=el('select','alatSel');
  var sw=el('button','alatKecil','⇄');sw.type='button';sw.setAttribute('aria-label','Tukar');
  r.appendChild(d);r.appendChild(sw);r.appendChild(k);h.appendChild(r);
  var out=el('div','alatHasil','');h.appendChild(out);
  var info=el('div','alatInfo','');h.appendChild(info);
  var kurs=null;
  function isi(daftar,awalD,awalK){
    [d,k].forEach(function(s,ix){
      s.textContent='';
      daftar.forEach(function(n){var o=el('option',null,katAktif==='Mata uang'?n+' · '+(NAMA_UANG[n]||''):n);o.value=n;s.appendChild(o)});
      s.value=ix?awalK:awalD;
    });
  }
  function hitungUlang(){
    var x=parseFloat(String(v.value).replace(',','.'));
    if(isNaN(x)){out.textContent='';return}
    var y=window.nikoKonversi(katAktif,x,d.value,k.value,kurs);
    out.textContent=y==null?'Kurs belum tersedia':fmtAngka(x)+' '+d.value+' = '+fmtAngka(y)+' '+k.value;
  }
  v.oninput=d.onchange=k.onchange=hitungUlang;
  sw.onclick=function(){var a=d.value;d.value=k.value;k.value=a;hitungUlang()};
  if(katAktif==='Mata uang'){
    isi(Object.keys(NAMA_UANG),'USD','IDR');
    out.textContent='Mengambil kurs…';
    var tutupAwal=katAktif;
    ambilKurs(function(c,gagal){
      if(katAktif!==tutupAwal||!document.body.contains(out))return;
      if(!c){out.textContent='';info.textContent='Kurs belum bisa diambil. Pastikan ada internet dan kamu sudah masuk (menu Akun).';return}
      kurs=c.rates;
      var ada=Object.keys(NAMA_UANG).filter(function(n){return kurs[n]});
      var d0=d.value,k0=k.value;isi(ada,kurs[d0]?d0:'USD',kurs[k0]?k0:'IDR');
      info.textContent=gagal?'Tidak ada internet: memakai kurs tersimpan ('+new Date(c.t).toLocaleString('id-ID')+'). Kurs bisa berbeda dari kurs bank.':'Kurs tengah, diperbarui '+(c.diperbarui||'baru saja')+'. Kurs bank/penukaran uang biasanya berbeda.';
      hitungUlang();
    });
  }else{
    var ks=Object.keys(katAktif==='Suhu'?{'°C':1,'°F':1,K:1}:KAT[katAktif]);
    isi(ks,ks[0],ks[Math.min(2,ks.length-1)]);
    hitungUlang();
  }
}

// ---------- Notifikasi ----------
function fmtJam(ms){try{return new Date(ms).toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'})}catch(e){return ''}}
function tabNotif(h){
  var A=window.Android;
  if(!A||typeof A.notifAktif!=='function'){h.appendChild(el('div','pcKosong','Fitur ini hanya ada di aplikasi Android.'));return}
  h.appendChild(el('div','alatInfo','Isi notifikasi hanya dibaca di HP ini dan hanya dikirim ke AI saat kamu menekan tombol Ringkas atau Balasan di bawah. Izin bisa dicabut kapan saja di Setelan Android.'));
  var aktif=false;try{aktif=!!A.notifAktif()}catch(e){}
  if(!aktif){
    var b=el('button','alatBtn','Izinkan akses notifikasi');b.type='button';
    b.onclick=function(){try{A.bukaIzinNotif()}catch(e){}};
    var c=el('button','alatBtn lembut','Sudah diizinkan, cek lagi');c.type='button';c.style.marginLeft='8px';c.onclick=render;
    var w=el('div','alatRow');w.appendChild(b);h.appendChild(w);var w2=el('div','alatRow');w2.appendChild(c);h.appendChild(w2);
    h.appendChild(el('div','alatInfo','Di layar yang terbuka, pilih NIKO lalu aktifkan. Kalau Android menahan izin untuk aplikasi dari luar Play Store, buka Info Aplikasi NIKO lalu pilih "Izinkan setelan terbatas" dari menu titik tiga.'));
    return;
  }
  var daftar=[];try{daftar=JSON.parse(A.notifDaftar()||'[]')}catch(e){}
  if(!daftar.length){h.appendChild(el('div','pcKosong','Belum ada notifikasi baru dalam 6 jam terakhir (yang masuk sebelum izin diberikan tidak ikut terbaca).'));var rf=el('button','alatBtn lembut','Muat ulang');rf.type='button';rf.onclick=render;h.appendChild(rf);return}
  var rs=el('button','alatBtn','Ringkas semua ('+daftar.length+')');rs.type='button';
  rs.onclick=function(){
    var baris=daftar.slice(0,20).map(function(n){return '['+n.app+'] '+(n.judul?n.judul+': ':'')+n.teks}).join('\n').slice(0,3000);
    kirimAI('Ringkas notifikasi HP-ku berikut. Kelompokkan per aplikasi, tandai yang penting atau mendesak, dan abaikan promosi. Jawab singkat dalam bahasa Indonesia.\n\n'+baris,'🔔 Ringkas '+daftar.length+' notifikasi');
  };
  h.appendChild(rs);
  daftar.slice(0,20).forEach(function(n){
    var r=el('div','alatT');var i=el('div');
    i.appendChild(el('b',null,(n.judul||n.app)));
    var p=el('div',null,n.teks);p.style.cssText='font-size:13.5px;margin:2px 0;white-space:pre-wrap;word-break:break-word';i.appendChild(p);
    i.appendChild(el('small',null,n.app+' · '+fmtJam(n.waktu)));
    r.appendChild(i);
    if(n.pesan){
      var bl=el('button','alatKecil','Balasan');bl.type='button';
      bl.onclick=function(){kirimAI('Buat 3 pilihan balasan singkat (satu santai, satu sopan, satu sangat singkat) untuk pesan dari '+(n.judul||'seseorang')+' lewat '+n.app+':\n"'+n.teks+'"','💬 Saran balasan untuk '+(n.judul||n.app))};
      r.appendChild(bl);
    }
    h.appendChild(r);
  });
}

// ---------- Konsep game ----------
var K_GAME='niko-game-ide';
var IDE_ACAK=[
  'Kucing penjaga perpustakaan yang berpetualang di dunia buku',
  'Robot kecil yang mengumpulkan sinar matahari supaya kota tidak gelap',
  'Balapan perahu di sungai penuh ikan ajaib',
  'Penyihir muda yang meracik ramuan untuk menolong desa',
  'Detektif sekolah yang mencari barang-barang hilang',
  'Petani di planet asing yang menanam sayur antargalaksi'
];
// Ide per genre: tombol "Ide acak" memilih dari genre yang sedang dipilih (Bebas = semua).
var IDE_GENRE={
  'Petualangan':['Anak desa mencari peta harta karun di hutan yang berubah tiap malam','Kura-kura pemberani yang mengantar surat antarpulau','Penjelajah gua kristal yang dibantu kelelawar pemandu'],
  'Aksi':['Ninja kucing melompati atap kota sambil menghindari lampu sorot','Pilot pesawat kertas melawan burung camar raksasa','Pemadam kebakaran robot menyelamatkan gedung yang terus tumbuh'],
  'Teka-teki':['Memutar cermin untuk memantulkan sinar ke lilin yang mati','Menyusun pipa air supaya taman gersang kembali hijau','Memindahkan kotak sihir ke tempatnya sebelum bulan terbit'],
  'Balapan':['Balap gerobak labu di jalan desa saat panen','Balap kapal layar melewati pusaran dan paus','Balap sepeda di kota terapung dengan jalan yang berputar'],
  'Simulasi':['Mengelola warung kopi di stasiun kereta uap','Merawat kebun binatang mini di atap gedung','Mengatur pasar malam: stan, antrean, dan cuaca'],
  'Edukasi':['Menyusun tata surya sambil belajar nama dan urutan planet','Petualangan hitung-hitungan di pasar tradisional','Belajar huruf dan kata dengan memberi makan monster lucu'],
  'Horor ringan':['Mencari kunci di sekolah tua dengan senter yang makin redup','Rumah boneka yang berpindah ruangan setiap lampu padam','Menjaga api unggun dari bayangan yang mendekat'],
  'Platformer':['Siput berloncatan menuju puncak menara jam','Hantu kecil yang bisa menembus dinding tertentu','Tikus pencuri keju di dapur raksasa'],
  'Tembak-menembak':['Penembak ketapel membersihkan taman dari hama berbaju zirah','Pertahanan pangkalan bulan: tembak meteor dengan laser, tanpa kekerasan ke makhluk hidup','Tim robot tembak bola warna di arena untuk merebut bendera'],
  'Strategi':['Memimpin koloni semut merebut bukit gula dari semut api','Membangun benteng pasir sebelum ombak pasang','Mengatur jalur kereta barang antarkota dengan jatah batu bara terbatas'],
  'Bertahan hidup':['Terdampar di pulau kecil: cari air, api, dan makanan sebelum badai','Bertahan 7 malam di stasiun kutub tanpa pemanas','Penjaga mercusuar menghadapi kabut dan kapal tersesat'],
  'Tower defense':['Menara bunga matahari melawan gerombolan siput lapar','Pertahankan kastil es dari api naga kecil','Menjaga lumbung dari tikus dengan perangkap dan kucing'],
  'RPG':['Pandai besi muda yang mengembara mencari besi langit','Tim tiga sahabat mengusir kabut dari lembah','Penyihir pasar malam yang menukar mantra dengan barang'],
  'Olahraga':['Sepak bola mini dengan satu tombol tendang dan satu tombol lompat','Lempar bola basket ke ring yang bergerak','Lari estafet antarhewan di lintasan hutan'],
  'Musik / ritme':['Ketuk nada gamelan yang jatuh tepat di garisnya','Ritme drum anak jalanan untuk membuka pintu kota','Band robot yang tampil kalau kamu tepat mengetuk irama'],
  'Kartu / papan':['Kartu monster sederhana: tiap kartu punya serang dan jaga','Ular tangga dengan kartu kejutan dan jebakan','Catur mini 5x5 melawan komputer yang bisa dipilih tingkatnya'],
  'Mengingat (memory)':['Cari pasangan kartu buah yang makin cepat membalik','Hafalkan urutan lampu kota malam lalu ulangi','Cocokkan pasangan bayangan hewan di kebun binatang'],
  'Kuis':['Kuis pengetahuan umum Indonesia dengan nyawa dan bantuan 50:50','Tebak lagu daerah dari nada pertama yang dimainkan','Tebak gambar yang dibuka potongan demi potongan'],
  'Klik santai (idle)':['Pabrik teh yang terus berjalan walau ditinggal','Menumbuhkan hutan dengan menyiram tanpa henti','Toko permen otomatis dengan peningkatan bertahap'],
  'Arcade tanpa akhir':['Menangkap bintang jatuh sambil menghindari meteor, makin cepat tanpa akhir','Ikan kecil menghindari jaring yang makin rapat','Menumpuk kotak setinggi mungkin sebelum menara goyah']
};
function ideAcak(g){
  var daftar=(g&&IDE_GENRE[g])||null;
  if(!daftar){
    daftar=IDE_ACAK.slice();
    for(var k in IDE_GENRE)daftar=daftar.concat(IDE_GENRE[k]);
  }
  return daftar[Math.floor(Math.random()*daftar.length)];
}
function tabGame(root){
  var h=el('div');   // isi 'pengaturan lanjutan' (terlipat); tampilan utama dibuat di bagian bawah fungsi
  var ide=el('textarea','alatIn');
  ide.rows=3;ide.maxLength=600;ide.style.height='auto';ide.style.padding='10px 12px';
  ide.placeholder='Contoh: kucing penjaga perpustakaan yang berpetualang di dunia buku';
  ide.setAttribute('aria-label','Ide game');
  ide.value=ls.ambil(K_GAME,'');
  function pilih(label,opsi,awal){
    var r=el('div','alatRow');
    var l=el('span','alatInfo',label);l.style.cssText='width:78px;margin:0;flex:none';
    var s=el('select','alatSel');
    opsi.forEach(function(n){var o=el('option',null,n);o.value=n;s.appendChild(o)});
    s.value=awal;
    r.appendChild(l);r.appendChild(s);h.appendChild(r);
    return s;
  }
  // Cerita siap pakai untuk mesin 3D RPG: bisa langsung dipasang tanpa AI.
  var CERITA=[
    {id:'Penjaga Hutan',ide:'Pahlawan muda menjaga desa dari para goblin di hutan, lalu menantang Raja Goblin.',c:{judul:'Penjaga Hutan',deskripsi:'Goblin mengacau hutan. Lindungi desa dan kalahkan Raja Goblin!',peta:'hutan',pemain:{nama:'Penjaga',warna:'#3b82f6',kulit:'#f1c27d',senjata:'#e5e7eb',jenisSenjata:'pedang'},
      musuh:[{nama:'Slime Hijau',warna:'#57cc99',hp:40,serangan:8,kecepatan:3.2,ukuran:1,bentuk:'slime',serang:'dekat'},{nama:'Prajurit Goblin',warna:'#9c6644',hp:60,serangan:12,kecepatan:3.8,ukuran:1,bentuk:'manusia',serang:'dekat'},{nama:'Penyihir Gelap',warna:'#7b2cbf',hp:45,serangan:14,kecepatan:2.8,ukuran:1,bentuk:'manusia',serang:'jauh'},{nama:'Serigala Hutan',warna:'#9ca3af',hp:50,serangan:11,kecepatan:5,ukuran:1,bentuk:'serigala',serang:'dekat'},{nama:'Jamur Beracun',warna:'#dc2626',hp:35,serangan:9,kecepatan:3,ukuran:1,bentuk:'jamur',serang:'dekat'},{nama:'Laba-laba Hutan',warna:'#3f3f46',hp:50,serangan:11,kecepatan:4.2,ukuran:1,bentuk:'laba',serang:'dekat'}],
      bos:{nama:'Raja Goblin',warna:'#c1121f',hp:420,serangan:24,kecepatan:3.6,ukuran:2.2,bentuk:'manusia',serang:'dekat',pola:'terjang'},
      npc:{nama:'Tetua Desa',warna:'#e9c46a',dialog:['Selamat datang, penjaga!','Para goblin mengacau hutan kami.','Kalahkan mereka, lalu hadapi rajanya.'],selesai:'Terima kasih! Hutan kami aman lagi.'},misi:{target:10,teks:'Usir goblin'},jumlahMusuh:6}},
    {id:'Rahasia Piramida',ide:'Arkeolog dan petualang masuk piramida gurun yang dijaga mumi, lalu melawan Firaun Bayangan.',c:{judul:'Rahasia Piramida',deskripsi:'Badai pasir membuka piramida kuno. Hadapi mumi dan Firaun Bayangan!',peta:'gurun',pemain:{nama:'Petualang',warna:'#f59e0b',kulit:'#d9a066',senjata:'#fde68a',jenisSenjata:'tombak'},
      musuh:[{nama:'Kalajengking Pasir',warna:'#b45309',hp:45,serangan:10,kecepatan:3.6,ukuran:0.9,bentuk:'slime',serang:'dekat'},{nama:'Mumi Penjaga',warna:'#e7e5e4',hp:70,serangan:13,kecepatan:3.2,ukuran:1.1,bentuk:'manusia',serang:'dekat'},{nama:'Penyihir Pasir',warna:'#0e7490',hp:45,serangan:14,kecepatan:2.8,ukuran:1,bentuk:'manusia',serang:'jauh'},{nama:'Ular Gurun',warna:'#ca8a04',hp:45,serangan:12,kecepatan:4,ukuran:1,bentuk:'ular',serang:'dekat'},{nama:'Golem Pasir',warna:'#d6b370',hp:100,serangan:15,kecepatan:2.2,ukuran:1.1,bentuk:'golem',serang:'dekat'},{nama:'Hantu Mumi',warna:'#e7e5e4',hp:40,serangan:13,kecepatan:3,ukuran:1,bentuk:'hantu',serang:'jauh'}],
      bos:{nama:'Firaun Bayangan',warna:'#4c1d95',hp:480,serangan:26,kecepatan:3.5,ukuran:2.3,bentuk:'manusia',serang:'dekat',pola:'panggil'},
      npc:{nama:'Dr. Arkeolog',warna:'#fbbf24',dialog:['Kamu datang tepat waktu!','Piramida ini terbuka karena badai pasir.','Mumi-mumi menjaganya. Kalahkan mereka, lalu hadapi Firaun Bayangan.'],selesai:'Luar biasa! Rahasia piramida tetap aman.'},misi:{target:10,teks:'Kalahkan penjaga piramida'},jumlahMusuh:6}},
    {id:'Badai Salju',ide:'Pengembara menembus badai salju untuk menyelamatkan desa gunung dari Raksasa Es.',c:{judul:'Badai Salju',deskripsi:'Desa gunung membeku. Kalahkan makhluk es dan Raksasa Es!',peta:'salju',pemain:{nama:'Pengembara',warna:'#ef4444',kulit:'#f1c27d',senjata:'#cbd5e1',jenisSenjata:'palu'},
      musuh:[{nama:'Slime Beku',warna:'#7dd3fc',hp:45,serangan:9,kecepatan:3,ukuran:1,bentuk:'slime',serang:'dekat'},{nama:'Serigala Es',warna:'#94a3b8',hp:60,serangan:13,kecepatan:4.2,ukuran:1,bentuk:'manusia',serang:'dekat'},{nama:'Penyihir Es',warna:'#38bdf8',hp:45,serangan:14,kecepatan:2.8,ukuran:1,bentuk:'manusia',serang:'jauh'},{nama:'Serigala Salju',warna:'#e2e8f0',hp:55,serangan:13,kecepatan:5,ukuran:1,bentuk:'serigala',serang:'dekat'},{nama:'Hantu Badai',warna:'#bae6fd',hp:40,serangan:13,kecepatan:3,ukuran:1,bentuk:'hantu',serang:'jauh'},{nama:'Golem Es',warna:'#7dd3fc',hp:100,serangan:15,kecepatan:2.2,ukuran:1.1,bentuk:'golem',serang:'dekat'}],
      bos:{nama:'Raksasa Es',warna:'#0ea5e9',hp:560,serangan:28,kecepatan:3.2,ukuran:2.0,bentuk:'golem',serang:'dekat',pola:'banting'},
      npc:{nama:'Nenek Gunung',warna:'#a78bfa',dialog:['Dinginnya sampai ke tulang...','Makhluk es turun dari puncak.','Kalahkan mereka, lalu hentikan Raksasa Es.'],selesai:'Salju mulai mencair. Terima kasih, pengembara!'},misi:{target:9,teks:'Usir makhluk es'},jumlahMusuh:6}},
    {id:'Gua Kristal',ide:'Penambang pemberani masuk gua kristal yang dijaga Naga Batu.',c:{judul:'Gua Kristal',deskripsi:'Kristal ajaib bersinar di dalam gua. Singkirkan penjaganya dan Naga Batu!',peta:'gua',pemain:{nama:'Penambang',warna:'#22c55e',kulit:'#c68642',senjata:'#fcd34d',jenisSenjata:'busur'},
      musuh:[{nama:'Slime Gua',warna:'#a78bfa',hp:40,serangan:9,kecepatan:3,ukuran:1,bentuk:'slime',serang:'dekat'},{nama:'Goblin Penambang',warna:'#a16207',hp:60,serangan:12,kecepatan:3.8,ukuran:1,bentuk:'manusia',serang:'dekat'},{nama:'Penyihir Kristal',warna:'#06b6d4',hp:45,serangan:14,kecepatan:2.8,ukuran:1,bentuk:'manusia',serang:'jauh'},{nama:'Kelelawar Gua',warna:'#6d28d9',hp:30,serangan:9,kecepatan:4.6,ukuran:0.9,bentuk:'kelelawar',serang:'dekat'},{nama:'Laba-laba Kristal',warna:'#0e7490',hp:55,serangan:12,kecepatan:4.2,ukuran:1.1,bentuk:'laba',serang:'dekat'},{nama:'Golem Kristal',warna:'#67e8f9',hp:105,serangan:15,kecepatan:2.2,ukuran:1.1,bentuk:'golem',serang:'dekat'}],
      bos:{nama:'Naga Batu',warna:'#57534e',hp:520,serangan:27,kecepatan:3.3,ukuran:1.8,bentuk:'naga',serang:'dekat',pola:'tembak'},
      npc:{nama:'Mandor Tambang',warna:'#fb923c',dialog:['Hati-hati, gua ini berbahaya!','Kristalnya menarik banyak monster.','Habisi mereka, lalu hadapi Naga Batu.'],selesai:'Gua kembali aman. Kristalnya milikmu!'},misi:{target:10,teks:'Bersihkan gua'},jumlahMusuh:6}},
    {id:'Kastil Terkutuk',ide:'Ksatria memasuki kastil terkutuk untuk menumbangkan Raja Kegelapan.',c:{judul:'Kastil Terkutuk',deskripsi:'Kastil kuno dikuasai kegelapan. Patahkan kutukannya!',peta:'kastil',pemain:{nama:'Ksatria',warna:'#6366f1',kulit:'#f1c27d',senjata:'#e2e8f0',jenisSenjata:'pedang'},
      musuh:[{nama:'Slime Hantu',warna:'#c4b5fd',hp:45,serangan:10,kecepatan:3,ukuran:1,bentuk:'slime',serang:'dekat'},{nama:'Prajurit Tulang',warna:'#d6d3d1',hp:70,serangan:14,kecepatan:3.6,ukuran:1.1,bentuk:'manusia',serang:'dekat'},{nama:'Penyihir Kegelapan',warna:'#7e22ce',hp:50,serangan:15,kecepatan:2.8,ukuran:1,bentuk:'manusia',serang:'jauh'},{nama:'Hantu Kastil',warna:'#c7d2fe',hp:40,serangan:13,kecepatan:3,ukuran:1,bentuk:'hantu',serang:'jauh'},{nama:'Kelelawar Vampir',warna:'#7f1d1d',hp:32,serangan:10,kecepatan:4.6,ukuran:0.9,bentuk:'kelelawar',serang:'dekat'},{nama:'Golem Zirah',warna:'#64748b',hp:105,serangan:16,kecepatan:2.2,ukuran:1.1,bentuk:'golem',serang:'dekat'}],
      bos:{nama:'Raja Kegelapan',warna:'#1f2937',hp:600,serangan:30,kecepatan:3.6,ukuran:2.5,bentuk:'manusia',serang:'dekat',pola:'terjang'},
      npc:{nama:'Penjaga Gerbang',warna:'#94a3b8',dialog:['Berhenti, ksatria.','Kastil ini dikutuk oleh Raja Kegelapan.','Kalahkan pasukannya, lalu hadapi dia di aula utama.'],selesai:'Kutukan terpatahkan. Kamu pahlawan kerajaan!'},misi:{target:12,teks:'Kalahkan pasukan kegelapan'},jumlahMusuh:7}},
    {id:'Desa Diserang',ide:'Pemuda desa membela kampungnya dari perampok dan Ketua Bandit.',c:{judul:'Desa Diserang',deskripsi:'Perampok menyerbu desa. Pertahankan rumah-rumah dan kalahkan Ketua Bandit!',peta:'desa',pemain:{nama:'Pemuda Desa',warna:'#10b981',kulit:'#f1c27d',senjata:'#d1d5db',jenisSenjata:'pedang'},
      musuh:[{nama:'Slime Liar',warna:'#84cc16',hp:40,serangan:8,kecepatan:3.2,ukuran:1,bentuk:'slime',serang:'dekat'},{nama:'Perampok',warna:'#7c2d12',hp:60,serangan:12,kecepatan:3.9,ukuran:1,bentuk:'manusia',serang:'dekat'},{nama:'Pemanah Bandit',warna:'#a16207',hp:42,serangan:12,kecepatan:3,ukuran:1,bentuk:'manusia',serang:'jauh'},{nama:'Anjing Liar',warna:'#a16207',hp:48,serangan:10,kecepatan:5,ukuran:0.9,bentuk:'serigala',serang:'dekat'},{nama:'Jamur Liar',warna:'#ea580c',hp:35,serangan:9,kecepatan:3,ukuran:1,bentuk:'jamur',serang:'dekat'},{nama:'Ular Rumput',warna:'#65a30d',hp:42,serangan:11,kecepatan:4,ukuran:1,bentuk:'ular',serang:'dekat'}],
      bos:{nama:'Ketua Bandit',warna:'#991b1b',hp:400,serangan:24,kecepatan:3.8,ukuran:2.2,bentuk:'manusia',serang:'dekat',pola:'banting'},
      npc:{nama:'Kepala Desa',warna:'#facc15',dialog:['Tolong kami, nak!','Perampok menyerbu dari hutan.','Usir mereka, lalu kalahkan ketuanya.'],selesai:'Desa selamat! Kamu pahlawan kami.'},misi:{target:9,teks:'Usir perampok'},jumlahMusuh:6}}
  ];
  var K_SKIN='niko-game-skin';
  var daftarSkin=(function(){var v=ls.ambil(K_SKIN,[]);return Array.isArray(v)?v.slice(0,30):[]})();
  function skinCfg(){var o={skin:[],perlengkapan:[]};daftarSkin.forEach(function(x){(x.jenis==='senjata'?o.skin:o.perlengkapan).push(x)});if(!o.skin.length)delete o.skin;if(!o.perlengkapan.length)delete o.perlengkapan;return o}
  function teksCerita(c){var c2={},k,e=skinCfg();for(k in c)c2[k]=c[k];for(k in e)c2[k]=e[k];return '// Cerita siap pakai dari AI Screen Assistant. Ubah file ini untuk mengganti cerita, musuh, tema, peta, dan misi.\n// peta: hutan, desa, gua, kastil, gurun, rawa, salju. pemain.jenisSenjata: pedang, tombak, palu, busur.\n// bentuk monster: slime, manusia, serigala, kelelawar, laba, golem, hantu, ular, jamur, naga. skin dan perlengkapan: lihat contoh di bawah.\nwindow.GAME_CONFIG = '+JSON.stringify(c2,null,2)+';\n'}
  var cerita=pilih('Cerita',['Tulis sendiri (pakai AI)'].concat(CERITA.map(function(x){return x.id})),'Tulis sendiri (pakai AI)');
  var genre=pilih('Genre',['Bebas','Petualangan','Aksi','Teka-teki','Balapan','Simulasi','Edukasi','Horor ringan','Platformer','Tembak-menembak','Strategi','Bertahan hidup','Tower defense','RPG','Olahraga','Musik / ritme','Kartu / papan','Mengingat (memory)','Kuis','Klik santai (idle)','Arcade tanpa akhir'],'Bebas');
  var alat=pilih('Platform',['HP','PC','Web'],'HP');
  var umur=pilih('Pemain',['Semua umur','Anak-anak','Remaja','Dewasa'],'Semua umur');
  var lv=pilih('Level',['Tanpa level','1','3','5','8','10','15'],'5');
  var RPG3D='3D RPG Aksi (musuh, NPC, bos)';
  var mesin=pilih('Mesin',['2D Canvas','2D Platformer','2D Tembak atas-bawah','2D Puzzle','3D Three.js','3D dunia blok',RPG3D],'2D Canvas');
  var templat=pilih('Template',['Tanpa template'].concat(Object.keys(window.NIKO_TEMPLAT||{})),'Tanpa template');
  var papan=pilih('Papan skor',['Skor tertinggi saja','Top 5 di HP'],'Skor tertinggi saja');
  var MESIN3D='Pustaka luar satu-satunya: Three.js r128 dari https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js. Kalau Three.js gagal dimuat, tampilkan pesan yang jelas. Jaga tetap ringan di HP (pixelRatio maksimal 2, kurang dari 300 objek).';
  var MESINTEKS={
    '2D Canvas':'Gambar dengan canvas 2D atau emoji.',
    '2D Platformer':'Platformer 2D samping (side-scroller) dengan canvas: gravitasi, lompat (makin lama ditekan makin tinggi), coyote time, peta level dari array teks (tile), kamera mengikuti pemain, koin, musuh berpatroli, duri, dan bendera tujuan. Kontrol: tombol kiri, kanan, dan lompat besar di bawah layar.',
    '2D Tembak atas-bawah':'Penembak pesawat atas-bawah (shoot em up) dengan canvas: pemain digeser dengan jari dan menembak otomatis, musuh datang bergelombang dengan pola berbeda, ada power-up (peluru ganda, perisai), ledakan partikel, dan bos di akhir level. Musuh berupa robot, meteor, atau makhluk fantasi.',
    '2D Puzzle':'Puzzle 2D berbasis kotak (grid): pilih satu pola yang jelas (cocokkan 3, geser balok, atau dorong kotak ala Sokoban), level dari data array, penghitung langkah, tombol Ulang dan Batalkan langkah, bintang 1 sampai 3 sesuai hasil. Pastikan tiap level pasti bisa diselesaikan.',
    '3D Three.js':'Game 3D dengan Three.js. Model 3D (karakter, musuh, pohon, benda) dibangun dari bentuk dasar (kotak, bola, silinder) yang digabung dalam Group, dengan cahaya, bayangan sederhana, dan kamera orang ketiga yang mengikuti pemain. Kontrol: joystick virtual kiri bawah dan tombol aksi kanan bawah. '+MESIN3D,
    '3D dunia blok':'Game 3D dunia blok (voxel) dengan Three.js: dunia dari kubus (InstancedMesh) per potongan 16x16 dengan tinggi acak dan warna polos tanpa gambar, karakter dari kotak, kamera orang pertama atau ketiga. Kontrol: joystick virtual, tombol Lompat, Gali, dan Taruh yang tersusun tanpa tumpang tindih. '+MESIN3D
  };
  // Ide sering ditempel dari jawaban AI sebelumnya: buang sapaan, penjelasan fitur, tanda markdown, dan rapikan spasi.
  function bersihIde(t){
    var x=String(t||'').replace(/[*#`_]{1,3}/g,' ');
    x=x.replace(/^[\s\S]*?\bBerikut (?:adalah |ini )?(?:konsep|ide|rancangan)[^:\n]*:/i,'');
    x=x.split(/(?<=[.!?])\s+|\n+/).filter(function(k){
      return !/\b(Halo,? Boss|Hai,? Boss|Sebagai perancang game|PANEL GAME|fitur PEMROGRAMAN|aplikasi Niko)\b/i.test(k);
    }).join(' ');
    return x.replace(/\s+/g,' ').trim();
  }
  function potongIde(t,maks){
    if(t.length<=maks)return t;
    var p=t.slice(0,maks),i=p.lastIndexOf(' ');
    return (i>maks*0.6?p.slice(0,i):p).replace(/[,;:\s]+$/,'');
  }
  function lvTeks(){return lv.value==='Tanpa level'?'Tanpa level (sekali main atau tanpa akhir)':'Jumlah level: '+lv.value}
  var info=el('div','alatInfo','');
  function ceritaPilihan(){for(var i=0;i<CERITA.length;i++)if(CERITA[i].id===cerita.value)return CERITA[i];return null}
  cerita.onchange=function(){var c=ceritaPilihan();if(!c){info.textContent='';return}ide.value=c.ide;mesin.value=RPG3D;genre.value='RPG';info.textContent=''};
  var r=el('div','alatRow');
  var acak=el('button','alatBtn lembut','🎲 Ide acak');acak.type='button';
  acak.onclick=function(){ide.value=ideAcak(genre.value);info.textContent=''};
  var buat=el('button','alatBtn','🎮 Buat konsep');buat.type='button';
  buat.onclick=function(){
    var t=ide.value.trim();
    if(!t){info.textContent='Tulis idemu dulu, atau tekan Ide acak.';return}
    ls.simpan(K_GAME,t);
    var p='Kamu perancang game yang sabar dan suka mengajari pemula. Buatkan konsep game sederhana dari ideku.\n\n'
      +'Ideku: '+(bersihIde(t)||t)+'\n'
      +'Mesin: '+mesin.value+'. Genre: '+genre.value+'. Platform: '+alat.value+'. Pemain: '+umur.value+'. '+lvTeks()+'.\n\n'
      +'Tulis dalam bahasa Indonesia dengan bagian berikut, tiap bagian diawali judul biasa (tanpa tanda bintang atau pagar):\n'
      +'1. Judul game dan satu kalimat pengantar.\n'
      +'2. Alur cerita: awal, konflik, dan akhir, singkat saja.\n'
      +'3. Karakter: pemeran utama dan 2 sampai 3 karakter lain, masing-masing dengan nama, sifat, dan kemampuan.\n'
      +(lv.value==='Tanpa level'?'4. Alur permainan tanpa level: bagaimana kesulitan naik pelan-pelan, rintangan atau musuh yang muncul, dan cara skor tertinggi disimpan.\n':'4. Nama level: tepat '+lv.value+' level, tiap level dengan nama yang menarik, tujuannya, dan tingkat kesulitannya.\n')
      +'5. Aturan permainan: kontrol, cara menang, cara kalah, skor atau nyawa.\n'
      +'6. Tips pemula: alat pembuat game yang cocok untuk pemula dan langkah pertama membuat prototipe dalam satu minggu.\n'
      +'Pakai bahasa sederhana dan jangan bertele-tele.';
    if(!kirimAI(p,'🎮 Konsep game: '+t.slice(0,40)))info.textContent='AI masih menjawab, coba lagi sebentar lagi.';
  };
  r.appendChild(acak);r.appendChild(buat);
  var r2=el('div','alatRow');
  var gh=el('button','alatBtn','🚀 Buat game langsung di GitHub');gh.type='button';
  gh.onclick=function(){
    var t=ide.value.trim();
    if(!t){info.textContent='Tulis idemu dulu, atau tekan Ide acak.';return}
    ls.simpan(K_GAME,t);
    var lvl=lv.value==='Tanpa level'
      ?'Tanpa level: sekali main/tanpa akhir, kesulitan naik pelan, skor tertinggi di localStorage.'
      :lv.value+' level: ada layar pilih level, tiap level bernama dan bertujuan sendiri, kesulitan naik bertahap, level terbuka satu per satu, kemajuan di localStorage.';
    if(mesin.value===RPG3D){
      var tg='Repo ini sudah berisi mesin game 3D RPG aksi (sudut pandang orang ketiga, musuh dengan AI, NPC, misi, level, bos). Tugasmu HANYA mengubah file game-config.js, jangan sentuh index.html atau niko-rpg.js. '
        +'Isi window.GAME_CONFIG dengan ide ini: '+potongIde(bersihIde(t)||t,400)+'. Genre: '+genre.value+'. Pemain: '+umur.value+'. '
        +'Semua teks bahasa Indonesia. Ubah: judul (maks 40 huruf), deskripsi (maks 160), peta (satu dari "hutan", "desa", "gua", "kastil", "gurun", "rawa", "salju": pilih yang paling cocok, warna dunia ikut peta), pemain.jenisSenjata ("pedang", "tombak", "palu" atau "busur"), tema (opsional, warna hex #rrggbb untuk langit, kabut, tanah, tanah2, pohon, batang, batu kalau ingin mengganti warna peta), '
        +'pemain {nama, warna, kulit, senjata}, musuh (5 sampai 8 jenis; tiap jenis: nama, warna, hp 30-120, serangan 6-20, kecepatan 2.5-4.5, ukuran 0.8-1.6, bentuk: pakai BERMACAM-MACAM bentuk supaya tidak sama semua ("slime", "manusia", "serigala", "kelelawar", "laba", "golem", "hantu", "ular", "jamur", "naga"), biom opsional berisi daftar peta tempat monster itu muncul, serang "dekat" atau "jauh"; sertakan minimal satu penyerang jarak jauh), '
        +'bos {nama, warna, hp 300-800, serangan 18-35, kecepatan 3-4.2, ukuran 1.8-3, bentuk ("manusia", "golem", "naga", "laba", "serigala", "hantu" atau "slime"), serang "dekat", pola: satu dari "banting", "tembak", "terjang", "panggil"}, bosLain (opsional, 3 sampai 5 bos tambahan untuk tahap berikutnya, bentuk sama dengan bos tetapi nama, warna, dan pola berbeda-beda), tahap: '+(lv.value==='Tanpa level'?'0 (tanpa akhir: bos tumbang lalu lanjut tahap berikutnya di dunia yang dibuat sendiri)':lv.value+' (jumlah tahap sampai game selesai)')+', '
        +'kota {nama: nama kota kerajaan di titik awal, maks 24 huruf}, npc {nama, warna, dialog (3 sampai 5 kalimat pendek yang menjelaskan cerita dan misi), selesai (kalimat terima kasih setelah bos kalah)}, misi {target 8-15, teks pendek}, jumlahMusuh 5-8. '
        +''
        +(daftarSkin.length?'Skin dan perlengkapan dari pembuat game (salin PERSIS ke kunci "skin" untuk jenis senjata dan "perlengkapan" untuk selain senjata, jangan diubah): '+JSON.stringify(skinCfg())+'. ':'')
        +'Tambahkan juga 2 sampai 3 skin senjata dan 2 perlengkapan buatanmu sendiri yang cocok dengan tema (format sama seperti contoh di file: nama, untuk, warna, kilau, harga, dropBos, langka, atribut). '
        +'Pertahankan struktur dan nama kunci persis seperti file yang ada (hanya nilainya yang diganti), dan pastikan file tetap JavaScript yang valid.';
      try{Android.buatGameGithub3d(t.slice(0,60),tg);info.textContent='Membuka GitHub...'}
      catch(e){info.textContent='Fitur ini hanya ada di aplikasi.'}
      return;
    }
    var tugas='Buat game web lengkap sebagai SATU file index.html (HTML, CSS, JS di dalamnya, tanpa file gambar) plus README.md singkat. '+MESINTEKS[mesin.value]+' '
      +'Ide: '+potongIde(bersihIde(t)||t,350)+'. Genre: '+genre.value+'. Pemain: '+umur.value+'. '+lvl+' '
      +'Layar HP tegak 360x640, tetap rapi di layar besar, kontrol sentuh (ketuk/geser) dengan tombol besar. '
      +'Ada layar judul + tombol Mulai, skor/nyawa, tombol Jeda, layar Game Over + Main lagi. Semua teks bahasa Indonesia. '
      +'Kalau ideku singkat, lengkapi sendiri: nama game, tokoh, tujuan, rintangan/musuh, dan aturan menang-kalah tanpa bertanya balik. '
      +'Kualitas: gerak dan loop game pakai requestAnimationFrame dengan delta waktu supaya kecepatannya sama di HP lambat maupun cepat; '
      +'ada animasi halus (efek saat kena, saat dapat skor, transisi layar); suara dibuat sendiri lewat WebAudio (tanpa file suara): fungsi sfx(nama) untuk lompat, skor, kena, menang, kalah, klik; tiap bunyi dari osilator (sine/square/triangle) dengan gain meluruh 0.05-0.4 detik dan nada meluncur naik atau turun; AudioContext dibuat dan di-resume saat ketukan pertama; tombol 🔊/🔇 tersimpan di localStorage; '
      +'getar (navigator.vibrate) saat kalah jika tersedia; kesulitan naik bertahap dan adil; '
      +'jeda otomatis saat tab disembunyikan; ukuran canvas mengikuti layar dan tajam di layar HP; skor tertinggi disimpan di localStorage dibungkus try/catch. '
      +'Papan skor: tiap skor bertambah dan saat Game Over, cetak console.log("NIKO_SKOR:"+Math.floor(skor)) (angka bulat, makin tinggi makin baik, tanpa teks lain di baris itu). '
      +'Sebelum selesai, telusuri kode sekali lagi untuk mencari bug (variabel tak terdefinisi, tombol yang tidak berfungsi, game yang tidak bisa dimulai ulang) dan perbaiki. '
      +'README.md berisi cara main, kontrol, dan cara melihat game lewat GitHub Pages.';
    if(papan.value!=='Skor tertinggi saja')tugas+=' Papan skor: simpan 5 skor terbaik di localStorage (kunci "papan", dibungkus try/catch), tampilkan di layar judul dan layar Game Over lengkap dengan urutan 1 sampai 5; skor baru yang masuk 5 besar diberi tanda.';
    var TP=window.NIKO_TEMPLAT&&window.NIKO_TEMPLAT[templat.value];
    if(TP){
      if(mesin.value!=='2D Canvas'){info.textContent='Template hanya untuk mesin 2D Canvas. Ganti Mesin atau pilih Tanpa template.';return}
      tugas+=' TEMPLAT: mulai dari kerangka index.html berikut yang SUDAH BERJALAN. Pertahankan mekanik intinya (loop, kontrol, nyawa, skor, jeda, game over), tetapi ganti judul, tema, warna, bentuk, dan teks sesuai ideku, lalu kembangkan dengan syarat-syarat di atas. Kerangka:\n'+TP.kode;
    }
    try{Android.buatGameGithub(t.slice(0,60),tugas);info.textContent='Membuka GitHub...'}
    catch(e){info.textContent='Fitur ini hanya ada di aplikasi.'}
  };
  r2.appendChild(gh);
  var r3=el('div','alatRow');
  var langsung=el('button','alatBtn lembut','⚡ Pasang cerita siap pakai (tanpa AI)');langsung.type='button';
  langsung.onclick=function(){
    var c=ceritaPilihan();
    if(!c){info.textContent='Pilih dulu satu cerita di bagian Cerita.';return}
    try{Android.buatGameGithub3dCerita(c.c.judul,teksCerita(c.c));info.textContent='Membuka GitHub...'}
    catch(e){info.textContent='Fitur ini hanya ada di aplikasi.'}
  };
  r3.appendChild(langsung);
  // ----- skin & perlengkapan buatan pembuat game -----
  var advH=h;h=el('div');
  h.appendChild(el('div','alatInfo','🎨 Skin senjata & perlengkapan (opsional). Tambahkan sendiri, nanti ikut masuk ke game (tombol ⚡ atau 🚀). Di dalam game, skin dijual di toko dan bos bisa menjatuhkannya, tiap barang menambah atribut.'));
  var sNama=el('input','alatIn');sNama.placeholder='Nama skin, mis. Pedang Naga';sNama.maxLength=24;h.appendChild(sNama);
  var sJenis=pilih('Jenis',['Skin senjata','Baju','Topi','Sepatu','Jimat'],'Skin senjata');
  var sUntuk=pilih('Senjata',['pedang','tombak','palu','busur'],'pedang');
  var sLangka=pilih('Langka',['biasa','langka','epik','legenda'],'langka');
  var rw=el('div','alatRow');var lw=el('span','alatInfo','Warna');lw.style.cssText='width:78px;margin:0;flex:none';
  var sWarna=el('input','alatIn');sWarna.type='color';sWarna.value='#ff6b35';sWarna.style.cssText='flex:1;padding:2px';
  var sKilau=el('input','alatIn');sKilau.type='color';sKilau.value='#ffd166';sKilau.style.cssText='flex:1;padding:2px';
  rw.appendChild(lw);rw.appendChild(sWarna);rw.appendChild(sKilau);h.appendChild(rw);
  function angkaIn(ph){var i=el('input','alatIn');i.type='number';i.placeholder=ph;i.style.cssText='margin:0;min-width:0';return i}
  var ra=el('div','alatRow'),aDmg=angkaIn('Serangan'),aHp=angkaIn('Nyawa'),aKec=angkaIn('Kec. %'),aKrit=angkaIn('Kritis %');ra.appendChild(aDmg);ra.appendChild(aHp);ra.appendChild(aKec);ra.appendChild(aKrit);h.appendChild(ra);
  var rb=el('div','alatRow'),aHarga=angkaIn('Harga di toko (0 = tidak dijual)'),cb=el('label','alatInfo','');cb.style.cssText='margin:0;display:flex;align-items:center;gap:6px;white-space:nowrap';
  var sBos=el('input');sBos.type='checkbox';sBos.checked=false;cb.appendChild(sBos);cb.appendChild(document.createTextNode('Jatuh dari bos'));rb.appendChild(aHarga);rb.appendChild(cb);h.appendChild(rb);
  var daftarEl=el('div','alatInfo','');
  function gambarSkin(){daftarEl.textContent='';
    if(!daftarSkin.length){daftarEl.textContent='Belum ada skin buatanmu.';return}
    daftarSkin.forEach(function(x,i){var b=el('button','alatBtn lembut','✕ '+x.nama+' ('+(x.jenis==='senjata'?'skin '+x.untuk:x.jenis)+')');b.type='button';b.style.margin='2px 4px 2px 0';
      b.onclick=function(){daftarSkin.splice(i,1);ls.simpan(K_SKIN,daftarSkin);gambarSkin()};daftarEl.appendChild(b)})}
  var tambahBtn=el('button','alatBtn','➕ Tambah skin');tambahBtn.type='button';
  tambahBtn.onclick=function(){
    var nm=sNama.value.trim();if(!nm){info.textContent='Tulis nama skin dulu.';return}
    if(daftarSkin.length>=30){info.textContent='Maksimal 30 skin.';return}
    var jn={'Skin senjata':'senjata','Baju':'baju','Topi':'topi','Sepatu':'sepatu','Jimat':'jimat'}[sJenis.value]||'senjata',at={};
    [['dmg',aDmg],['hp',aHp],['kec',aKec],['krit',aKrit]].forEach(function(p){var v=Math.round(+p[1].value);if(v)at[p[0]]=v});
    var x={nama:nm,jenis:jn,warna:sWarna.value,langka:sLangka.value,harga:Math.max(0,Math.min(9999,Math.round(+aHarga.value)||0)),dropBos:!!sBos.checked,atribut:at};
    if(jn==='senjata'){x.untuk=sUntuk.value;x.kilau=sKilau.value}else x.model=jn==='baju'?'zirah':jn==='topi'?'helm':undefined;
    if(!x.harga&&!x.dropBos)x.dropBos=true;
    daftarSkin.push(x);ls.simpan(K_SKIN,daftarSkin);sNama.value='';gambarSkin();info.textContent='Skin "'+nm+'" ditambahkan. Dia ikut masuk ke game saat kamu memasang cerita atau membuat game 3D.'};
  var rt=el('div','alatRow');rt.appendChild(tambahBtn);h.appendChild(rt);h.appendChild(daftarEl);gambarSkin();
  var skinB=h;h=advH;
  // ===== tampilan utama untuk pemula: 3 langkah + satu tombol besar =====
  root.appendChild(el('div','gJudul','🎮 Buat game kamu sendiri'));
  root.appendChild(el('div','alatInfo','Ikuti 3 langkah. Yang lain tidak perlu diisi, sudah diatur otomatis.'));
  root.appendChild(el('div','gLangkah','1. Pilih jenis game'));
  var JENIS=[['⚔ Petualangan 3D',RPG3D,'RPG'],['🕹 Game 2D','2D Canvas','Bebas'],['🏃 Platformer','2D Platformer','Platformer'],['🧩 Puzzle','2D Puzzle','Teka-teki'],['🚀 Tembak-tembakan','2D Tembak atas-bawah','Tembak-menembak']];
  var barisJ=el('div','gChips'),chipJ=[];
  var langkah2=el('div','gLangkah','2. Pilih cerita (langsung jadi) atau tulis idemu sendiri'),barisC=el('div','gChips'),chipC=[];
  var tulis=el('div'),deskC=el('div','alatInfo','');
  function segarkan(){
    var tiga=mesin.value===RPG3D,c=ceritaPilihan();
    chipJ.forEach(function(x){x[0].classList[x[1]===mesin.value?'add':'remove']('on')});
    langkah2.style.display=barisC.style.display=tiga?'':'none';
    chipC.forEach(function(x){x[0].classList[x[1]===cerita.value?'add':'remove']('on')});
    tulis.style.display=(tiga&&c)?'none':'';
    deskC.style.display=(tiga&&c)?'':'none';deskC.textContent=c?c.ide:'';
    mulai.textContent=(tiga&&c)?'🚀 Buat game sekarang (langsung jadi)':'🚀 Buat game dengan AI';
    petunjuk.textContent=(tiga&&c)?'Game dibuat di akun GitHub-mu tanpa menunggu AI. Kamu tetap diminta setuju dulu.':'AI menulis kodenya lalu game bisa dimainkan lewat GitHub. Kamu tetap diminta setuju dulu.';
  }
  JENIS.forEach(function(j){
    var b=el('button','gChip',j[0]);b.type='button';
    b.onclick=function(){mesin.value=j[1];genre.value=j[2];if(j[1]!==RPG3D)cerita.value='Tulis sendiri (pakai AI)';else if(!ceritaPilihan()){cerita.value=CERITA[0].id;cerita.onchange()}info.textContent='';segarkan()};
    barisJ.appendChild(b);chipJ.push([b,j[1]]);
  });
  CERITA.forEach(function(c){var b=el('button','gChip',c.id);b.type='button';b.onclick=function(){cerita.value=c.id;cerita.onchange();segarkan()};barisC.appendChild(b);chipC.push([b,c.id])});
  var bs=el('button','gChip','✍ Tulis sendiri');bs.type='button';bs.onclick=function(){cerita.value='Tulis sendiri (pakai AI)';cerita.onchange();segarkan()};barisC.appendChild(bs);chipC.push([bs,'Tulis sendiri (pakai AI)']);
  root.appendChild(barisJ);root.appendChild(langkah2);root.appendChild(barisC);root.appendChild(deskC);
  tulis.appendChild(el('div','gLangkah','3. Ceritakan idemu (singkat saja)'));tulis.appendChild(ide);
  buat.className='alatBtn lembut';buat.textContent='📝 Hanya konsep (tulisan)';var rAcak=el('div','alatRow');rAcak.appendChild(acak);rAcak.appendChild(buat);tulis.appendChild(rAcak);root.appendChild(tulis);
  var mulai=el('button','alatBtn gBesar','🚀 Buat game');mulai.type='button';
  var petunjuk=el('div','alatInfo','');
  mulai.onclick=function(){
    if(mesin.value===RPG3D&&ceritaPilihan()){langsung.onclick();return}
    if(!ide.value.trim()){ide.value=ideAcak(genre.value);info.textContent='Idenya masih kosong, jadi saya isi contoh dulu. Ubah kalau mau, lalu tekan Buat game lagi.';return}
    gh.onclick();
  };
  root.appendChild(mulai);root.appendChild(petunjuk);root.appendChild(info);
  var saya=el('button','alatBtn lembut','📂 Game saya');saya.type='button';
  saya.onclick=function(){try{Android.bukaGameSaya()}catch(e){info.textContent='Fitur ini hanya ada di aplikasi.'}};
  var rSaya=el('div','alatRow');rSaya.appendChild(saya);root.appendChild(rSaya);
  var d1=el('details','gLanjut'),s1=el('summary',null,'⚙ Pengaturan lanjutan (boleh dilewati)');d1.appendChild(s1);d1.appendChild(h);root.appendChild(d1);
  var d2=el('details','gLanjut'),s2=el('summary',null,'🎨 Skin & perlengkapan buatan sendiri (opsional)');d2.appendChild(s2);d2.appendChild(skinB);root.appendChild(d2);
  mesin.onchange=function(){segarkan()};
  function kosongkanIdeCerita(){if(CERITA.some(function(c){return c.ide===ide.value}))ide.value=''}
  var tulisLama=bs.onclick;bs.onclick=function(){kosongkanIdeCerita();tulisLama()};
  JENIS.forEach(function(j,i){if(j[1]!==RPG3D){var lama=chipJ[i][0].onclick;chipJ[i][0].onclick=function(){kosongkanIdeCerita();lama()}}});
  var simpanIde=ide.value;mesin.value=RPG3D;genre.value='RPG';cerita.value=CERITA[0].id;cerita.onchange();if(simpanIde&&!CERITA.some(function(c){return c.ide===simpanIde}))ide.dataset.lama=simpanIde;
  segarkan();
}

// ---------- galeri game komunitas ----------
var SERVER_GALERI='https://niko-gemini.nazril-niko.workers.dev';
var GENRE_GALERI=['Petualangan','Aksi','Teka-teki','Balapan','Simulasi','Edukasi','Horor ringan','Platformer','Tembak-menembak','Strategi','Bertahan hidup','Tower defense','RPG','Olahraga','Musik / ritme','Kartu / papan','Mengingat (memory)','Kuis','Klik santai (idle)','Arcade tanpa akhir','Lainnya'];
var K_GALERI_NAMA='niko-galeri-nama';
function galeriApi(metode,jalur,badan){
  var tk='';try{tk=window.getToken?window.getToken():''}catch(e){}
  if(!tk)return Promise.resolve({ok:false,pesan:'Masuk dengan akun Google dulu untuk memakai galeri.'});
  var opsi={method:metode,headers:{'Authorization':'Bearer '+tk}};
  if(badan){opsi.headers['Content-Type']='application/json';opsi.body=JSON.stringify(badan)}
  return fetch(SERVER_GALERI+jalur,opsi).then(function(r){
    return r.json().catch(function(){return {}}).then(function(j){
      if(r.ok)return {ok:true,data:j};
      return {ok:false,pesan:(j&&j.error&&j.error.message)||'Gagal ('+r.status+'). Coba lagi nanti.'};
    });
  }).catch(function(){return {ok:false,pesan:'Tidak bisa terhubung ke server. Periksa internetmu.'}});
}
function yakin(teks,ya){
  return new Promise(function(res){
    var o=el('div');o.style.cssText='position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(0,0,0,.55)';
    var k=el('div');k.style.cssText='max-width:340px;width:100%;background:var(--panel);color:var(--tx);border:1px solid var(--line);border-radius:16px;padding:18px';
    k.setAttribute('role','dialog');k.setAttribute('aria-modal','true');
    var t=el('p',null,teks);t.style.cssText='margin:0 0 14px;font-size:14px;line-height:1.5';
    var r=el('div','alatRow');
    var n=el('button','alatBtn lembut','Batal');n.type='button';
    var y=el('button','alatBtn',ya||'Ya');y.type='button';
    function tutupD(v){o.remove();res(v)}
    n.onclick=function(){tutupD(false)};y.onclick=function(){tutupD(true)};
    r.appendChild(n);r.appendChild(y);k.appendChild(t);k.appendChild(r);o.appendChild(k);document.body.appendChild(o);
  });
}
var galeriLayar='daftar',galeriGenre='',galeriUrut='baru',galeriHal=0;
// Sampul kartu: gradien warna (tetap untuk tiap game), emoji sesuai genre, dan judul besar.
var EMOJI_GENRE={'Petualangan':'🧭','Aksi':'⚡','Teka-teki':'🧩','Balapan':'🏎️','Simulasi':'🏪','Edukasi':'📚','Horor ringan':'👻','Platformer':'🦘','Tembak-menembak':'🎯','Strategi':'♟️','Bertahan hidup':'🏕️','Tower defense':'🏰','RPG':'⚔️','Olahraga':'⚽','Musik / ritme':'🎵','Kartu / papan':'🃏','Mengingat (memory)':'🧠','Kuis':'❓','Klik santai (idle)':'👆','Arcade tanpa akhir':'🕹️','Lainnya':'🎮'};
function sampul(id,judul,genre){
  var hh=0,s=String(id);for(var i=0;i<s.length;i++)hh=(hh*31+s.charCodeAt(i))>>>0;
  var a=hh%360,b=(a+40+(hh>>>8)%80)%360;
  var d=el('div');
  d.style.cssText='position:relative;height:92px;border-radius:12px;overflow:hidden;margin:0 0 8px;display:flex;align-items:flex-end;padding:10px 12px;box-sizing:border-box;color:#fff;background:linear-gradient(135deg,hsl('+a+',60%,34%),hsl('+b+',65%,22%))';
  var em=el('span',null,EMOJI_GENRE[genre]||'🎮');em.setAttribute('aria-hidden','true');
  em.style.cssText='position:absolute;right:10px;top:6px;font-size:44px;line-height:1;filter:drop-shadow(0 2px 4px rgba(0,0,0,.35))';
  var t=el('b',null,judul);
  t.style.cssText='font-size:17px;line-height:1.2;text-shadow:0 1px 3px rgba(0,0,0,.55);max-width:78%;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word';
  d.appendChild(em);d.appendChild(t);
  return d;
}
// Logo pilihan pengguna di atas sampul; hanya data gambar yang diterima.
function pasangLogo(sampulEl,logo){
  if(!/^data:image\/(png|jpeg|webp);base64,/.test(logo||''))return sampulEl;
  var g=el('img');g.src=logo;g.alt='Logo game';
  g.style.cssText='position:absolute;right:10px;top:10px;width:72px;height:72px;border-radius:14px;object-fit:cover;background:#fff';
  if(sampulEl.firstChild)sampulEl.firstChild.style.display='none';   // ganti emoji genre
  sampulEl.appendChild(g);return sampulEl;
}
// Logo yang dipasang sendiri untuk game yang sudah diposting: disimpan di HP ini, menggantikan logo dari server.
var K_LOGO='niko-galeri-logo';
function logoGame(x){return galeriBacaJson(K_LOGO,{})[x.id]||x.logo||''}
function tombolLogo(x,info){
  var b=el('button','alatKecil','🖼 Ganti logo');b.type='button';
  b.onclick=function(){
    var f=el('input');f.type='file';f.accept='image/*';f.style.display='none';document.body.appendChild(f);
    f.onchange=function(){
      var g=f.files&&f.files[0];f.remove();if(!g)return;
      bacaLogo(g).then(function(d){
        if(!d){info.textContent='Gambar tidak bisa dibaca.';return}
        var m=galeriBacaJson(K_LOGO,{});m[x.id]=d;ls.simpan(K_LOGO,m);
        var a=galeriBacaJson(K_APK,{}),ada=!!a[x.id];delete a[x.id];ls.simpan(K_APK,a);   // APK lama masih berlogo lama
        render();
        yakin('Logo diganti di HP ini. Ketuk Pasang untuk ikon pintasan baru (hapus dulu ikon lama).'+(ada?' Untuk APK: ketuk Buat APK lagi, dan copot game versi lama sebelum memasang yang baru.':''),'Oke');
      });
    };
    f.click();
  };
  return b;
}
// Tombol Unduh dan Salin link untuk game yang punya link.
function tombolUnduh(baris,link,info){
  if(!/^https:\/\//.test(link||''))return;
  var u=el('button','alatBtn','⬇ Unduh');u.type='button';
  u.onclick=function(){
    yakin('Link ini dari pembuat game, bukan dari Niko. Buka hanya kalau kamu percaya:\n'+link,'Buka').then(function(ya){
      if(!ya)return;
      if(window.Android&&Android.bukaUnduhan)Android.bukaUnduhan(link);else window.open(link,'_blank','noopener');
    });
  };
  var s=el('button','alatKecil','🔗 Salin link');s.type='button';
  s.onclick=function(){
    if(window.Android&&Android.salinLinkGame)Android.salinLinkGame(link);else if(navigator.clipboard)navigator.clipboard.writeText(link);
    info.textContent='Link disalin.';
  };
  baris.appendChild(u);baris.appendChild(s);
}
// Mengecilkan gambar pilihan jadi logo 160x160 (dipotong di tengah).
function bacaLogo(file){
  return new Promise(function(res){
    var url=URL.createObjectURL(file),im=new Image();
    im.onload=function(){
      var c=document.createElement('canvas');c.width=c.height=160;var s=Math.min(im.width,im.height);
      var x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,160,160);x.drawImage(im,(im.width-s)/2,(im.height-s)/2,s,s,0,0,160,160);
      URL.revokeObjectURL(url);res(c.toDataURL('image/jpeg',0.85));
    };
    im.onerror=function(){URL.revokeObjectURL(url);res('')};
    im.src=url;
  });
}
var KODE_LINK=/^https?:\/\/\S+$/i;   // teks satu baris berupa link saja, bukan kode HTML
var galeriAktif=null,galeriDraf=null,galeriPapanGame=null,galeriSkorBaru=null,galeriKomGame=null;
// Galeri hanya menerima SATU file HTML: skrip, gaya, gambar, atau suara dari file lain akan gagal dimuat.
function fileLuar(k){
  return /<script[^>]+src\s*=\s*["'](?!https?:|\/\/|data:)[^"']+["']/i.test(k)
    ||/<link[^>]+href\s*=\s*["'](?!https?:|\/\/|data:)[^"']+["']/i.test(k)
    ||/<(img|audio|source|video)[^>]+src\s*=\s*["'](?!https?:|\/\/|data:|blob:)[^"']+["']/i.test(k);
}
// Catatan singkat tentang kode yang akan diposting: file lain yang dipanggil, dan dukungan papan skor.
function catatanKode(k){
  var t=fileLuar(k)
    ?'⚠ Game ini memanggil file lain (skrip, gaya, gambar, atau suara). Galeri hanya menerima SATU file HTML, jadi gabungkan dulu isinya ke index.html.'
    :'✅ Kode terlihat berupa satu file lengkap.';
  return t+(/NIKO_SKOR/.test(k)?' 🏆 Mendukung papan skor.':' ℹ Tanpa papan skor (game belum mengirim skor).');
}
function tabGaleri(h){
  var nav=el('div','alatRow');
  [['daftar','🌐 Jelajah'],['kirim','➕ Posting'],['saya','📁 Punyaku']].forEach(function(t){
    var b=el('button','alatKecil',t[1]);b.type='button';
    if(galeriLayar===t[0])b.style.borderColor='var(--blue)';
    b.onclick=function(){galeriLayar=t[0];galeriHal=0;render()};
    nav.appendChild(b);
  });
  h.appendChild(nav);
  if(galeriLayar==='papan')return galeriPapan(h);
  if(galeriLayar==='komentar')return galeriKomentar(h);
  if(galeriLayar==='kirim')return galeriKirim(h);
  if(galeriLayar==='saya')return galeriSaya(h);
  return galeriDaftar(h);
}
function galeriMain(id,judul,info){
  info.textContent='Mengambil game...';
  galeriApi('GET','/api/game/ambil?id='+encodeURIComponent(id)).then(function(r){
    if(!r.ok){info.textContent=r.pesan;return}
    galeriAktif={id:id,judul:r.data.judul||judul};
    var ok=false;try{ok=Android.mainkanGame(r.data.judul||judul,r.data.html)}catch(e){}
    info.textContent=ok?'':'Game hanya bisa dimainkan di aplikasi.';
  });
}
function galeriPasang(id,judul,info,logo){
  info.textContent='Menyiapkan game...';
  galeriApi('GET','/api/game/ambil?id='+encodeURIComponent(id)).then(function(r){
    if(!r.ok){info.textContent=r.pesan;return}
    var ok='';try{ok=Android.pasangGameDiHp(r.data.judul||judul,r.data.html,logo||'')}catch(e){ok='gagal'}
    info.textContent=ok==='ok'?'Konfirmasi di layar HP: ketuk "Tambah" supaya ikon game muncul di layar utama. Gamenya tersimpan, jalan tanpa internet.':ok==='tidak-didukung'?'Peluncur HP-mu tidak mendukung pintasan. Coba lewat peluncur lain.':'Gagal memasang game.';
  });
}
var K_APK='niko-galeri-apk';
function galeriLinkApk(id){var m=galeriBacaJson(K_APK,{});return /^https:\/\/github\.com\//.test(m[id]||'')?m[id]:''}
// Bagikan game: kalau APK sudah dibuat, yang dibagikan link unduh APK-nya; kalau belum, ajakan membuka di Galeri.
function galeriBagikan(id,judul,info){
  var l=galeriLinkApk(id);
  var t=l?('Ayo main "'+judul+'"! Unduh dan pasang APK-nya di sini:\n'+l+'\n(Kalau HP menolak, izinkan "pasang dari sumber ini" saat diminta.)')
         :('Ayo main "'+judul+'" di AI Asisten! Buka aplikasinya > Game > Galeri, lalu cari judul "'+judul+'".');
  try{if(window.Android&&Android.bagikan)Android.bagikan(t,judul);else if(navigator.share)navigator.share({text:t});else if(navigator.clipboard){navigator.clipboard.writeText(t);info.textContent='Teks ajakan disalin.'}}catch(e){info.textContent='Tidak bisa membuka menu bagikan.'}
  if(!l&&info)info.textContent='Tips: ketuk 📦 Buat APK dulu supaya temanmu bisa langsung mengunduh dan memasang gamenya.';
}
// Panel kemajuan APK: menempel di bawah layar supaya tetap terlihat walau daftar game digulir atau digambar ulang.
var apkPanel=null,apkSibuk=false;
function apkBukaPanel(judul){
  if(apkPanel)apkPanel.kotak.remove();
  var k=el('div');k.style.cssText='position:fixed;left:12px;right:12px;bottom:16px;z-index:99998;background:var(--panel);color:var(--tx);border:1px solid var(--line);border-radius:16px;padding:14px;box-shadow:0 8px 30px rgba(0,0,0,.5)';
  var j=el('b',null,'📦 '+judul),p=el('div','alatInfo','');
  var luar=el('div');luar.style.cssText='height:12px;border-radius:6px;background:rgba(127,127,127,.3);overflow:hidden;margin:8px 0';
  var isi=el('div');isi.style.cssText='height:100%;width:0;background:linear-gradient(90deg,#3b82f6,#8b5cf6);transition:width .4s';luar.appendChild(isi);
  var br=el('div','alatRow'),pasang=el('button','alatKecil','📲 Pasang APK'),bagi=el('button','alatKecil','📤 Bagikan'),ulang=el('button','alatKecil','🔁 Buat ulang'),tutup=el('button','alatKecil','Tutup');
  [pasang,bagi,ulang,tutup].forEach(function(x){x.type='button';br.appendChild(x)});
  pasang.style.display=bagi.style.display=ulang.style.display='none';
  tutup.onclick=function(){k.style.display='none'};   // proses tetap jalan; ketuk Buat APK lagi untuk melihatnya
  k.appendChild(j);k.appendChild(luar);k.appendChild(p);k.appendChild(br);document.body.appendChild(k);
  apkPanel={kotak:k,judul:judul,pasang:pasang,bagi:bagi,ulang:ulang,
    atur:function(teks,persen){isi.style.width=persen+'%';p.textContent=persen+'% • '+teks}};
  return apkPanel;
}
function apkSiap(pn,id,judul,link,info){
  pn.pasang.style.display=pn.bagi.style.display='';
  pn.bagi.onclick=function(){galeriBagikan(id,judul,info)};
  pn.pasang.onclick=function(){
    window.__apkUnduh=function(s){pn.atur((s.galat?'❌ ':'⬇ ')+s.teks,s.persen)};
    var ok='';try{ok=Android.pasangApk(link)}catch(e){ok='gagal'}
    if(ok==='mulai')pn.atur('⬇ Mengunduh APK...',0);
    else pn.atur(ok==='izin'?'Aktifkan "Izinkan dari sumber ini", kembali ke sini, lalu ketuk Pasang APK lagi.':'❌ Tidak bisa memasang APK.',0);
  };
}
function galeriBuatApk(id,judul,logo,info){
  if(typeof Android==='undefined'||!Android.buatApkGame){info.textContent='Buat APK hanya bisa di aplikasi.';return}
  if(apkSibuk){apkPanel.kotak.style.display='';info.textContent='Masih membuat APK "'+apkPanel.judul+'". Tunggu sampai selesai.';return}
  var lama=galeriLinkApk(id);
  if(lama){
    var pl=apkBukaPanel(judul);pl.atur('APK sudah pernah dibuat.',100);apkSiap(pl,id,judul,lama,info);
    pl.ulang.style.display='';pl.ulang.onclick=function(){var m=galeriBacaJson(K_APK,{});delete m[id];ls.simpan(K_APK,m);pl.kotak.remove();apkPanel=null;galeriBuatApk(id,judul,logo,info)};
    return;
  }
  yakin('Buat APK asli untuk "'+judul+'"?\n\nNIKO akan membuat repo PUBLIK baru di akun GitHub-mu (niko-game-...), membangun APK di GitHub Actions (gratis, sekitar 3-6 menit), lalu memberimu link unduh yang bisa dibagikan. Perlu GitHub yang sudah tersambung di aplikasi.','Buat APK').then(function(ya){
    if(!ya||apkSibuk)return;
    apkSibuk=true;
    var pn=apkBukaPanel(judul);pn.atur('⏳ Mengambil game...',2);
    function gagal(teks){apkSibuk=false;pn.atur('❌ '+teks,0)}
    galeriApi('GET','/api/game/ambil?id='+encodeURIComponent(id)).then(function(r){
      if(!r.ok){gagal(r.pesan);return}
      window.__apkStatus=function(s){
        if(s.galat){gagal(s.teks);return}
        pn.atur((s.selesai?'✅ ':'⏳ ')+s.teks,s.persen);
        if(s.selesai&&s.link){
          apkSibuk=false;var m=galeriBacaJson(K_APK,{});m[id]=s.link;ls.simpan(K_APK,m);apkSiap(pn,id,judul,s.link,info);pn.kotak.style.display='';
        }
      };
      var ok='';try{ok=Android.buatApkGame(r.data.judul||judul,r.data.html,logo||'')}catch(e){ok='gagal'}
      if(ok!=='mulai')gagal('Game ini tidak bisa dijadikan APK.');
    },function(){gagal('Gagal mengambil game.')});
  });
}
function galeriDaftar(h){
  var r1=el('div','alatRow');
  var g=el('select','alatSel');
  var o0=el('option',null,'Semua genre');o0.value='';g.appendChild(o0);
  GENRE_GALERI.forEach(function(n){var o=el('option',null,n);o.value=n;g.appendChild(o)});
  g.value=galeriGenre;
  g.onchange=function(){galeriGenre=g.value;galeriHal=0;render()};
  var u=el('select','alatSel');
  [['baru','Terbaru'],['populer','Terpopuler']].forEach(function(t){var o=el('option',null,t[1]);o.value=t[0];u.appendChild(o)});
  u.value=galeriUrut;
  u.onchange=function(){galeriUrut=u.value;galeriHal=0;render()};
  r1.appendChild(g);r1.appendChild(u);h.appendChild(r1);
  var info=el('div','alatInfo','Memuat galeri...');
  var kotak=el('div');
  h.appendChild(kotak);h.appendChild(info);
  galeriApi('GET','/api/game/daftar?hal='+galeriHal+'&urut='+galeriUrut+(galeriGenre?'&genre='+encodeURIComponent(galeriGenre):'')).then(function(r){
    if(!r.ok){info.textContent=r.pesan;return}
    var ls2=r.data.game||[];
    info.textContent=ls2.length?'':'Belum ada game di sini. Jadilah yang pertama posting!';
    ls2.forEach(function(x){
      var k=el('div','alatKartu');k.style.cssText='border:1px solid var(--line);background:var(--panel);border-radius:14px;padding:12px;margin:8px 0';
      var jd=pasangLogo(sampul(x.id,x.judul,x.genre),logoGame(x));
      var meta=el('div','alatInfo',x.genre+' · oleh '+x.penulis+' · ❤ '+x.suka+' · ▶ '+x.main);
      k.appendChild(jd);k.appendChild(meta);
      if(x.deskripsi){var d=el('div',null,x.deskripsi);d.style.cssText='font-size:13px;margin:4px 2px 8px';k.appendChild(d)}
      var br=el('div','alatRow');
      var main=el('button','alatBtn','▶ Main');main.type='button';main.onclick=function(){galeriMain(x.id,x.judul,info)};
      var suka=el('button','alatKecil',(x.sukaku?'❤ ':'🤍 ')+x.suka);suka.type='button';
      suka.onclick=function(){galeriApi('POST','/api/game/suka',{id:x.id}).then(function(s){if(s.ok){x.sukaku=s.data.sukaku;x.suka=s.data.suka;suka.textContent=(x.sukaku?'❤ ':'🤍 ')+x.suka}else info.textContent=s.pesan})};
      var skorB=el('button','alatKecil','🏆 Skor');skorB.type='button';
      skorB.onclick=function(){galeriPapanGame={id:x.id,judul:x.judul};galeriLayar='papan';render()};
      var kom=el('button','alatKecil','💬 '+(x.komentar||0));kom.type='button';
      kom.onclick=function(){galeriKomGame={id:x.id,judul:x.judul,asal:'daftar'};galeriLayar='komentar';render()};
      var pasang=el('button','alatKecil','📲 Pasang');pasang.type='button';pasang.onclick=function(){galeriPasang(x.id,x.judul,info,logoGame(x))};
      var apkB=el('button','alatKecil','📦 Buat APK');apkB.type='button';apkB.onclick=function(){galeriBuatApk(x.id,x.judul,logoGame(x),info)};
      var bagiB=el('button','alatKecil','📤 Bagikan');bagiB.type='button';bagiB.onclick=function(){galeriBagikan(x.id,x.judul,info)};
      var adaKode=x.ukuran!==0;   // game link saja tidak punya Main, Pasang, dan Skor
      if(adaKode){br.appendChild(main);br.appendChild(pasang);br.appendChild(apkB)}
      br.appendChild(bagiB);
      if(x.milikku&&adaKode)br.appendChild(tombolLogo(x,info));
      tombolUnduh(br,x.link,info);
      br.appendChild(suka);if(adaKode)br.appendChild(skorB);br.appendChild(kom);
      if(!x.milikku){
        var lp=el('button','alatKecil','🚩 Lapor');lp.type='button';
        lp.onclick=function(){
          yakin('Laporkan game ini karena isinya tidak pantas atau berbahaya?','Laporkan').then(function(ya){
            if(!ya)return;
            galeriApi('POST','/api/game/lapor',{id:x.id}).then(function(s){info.textContent=s.ok?'Terima kasih, laporanmu diterima.':s.pesan});
          });
        };
        br.appendChild(lp);
      }
      k.appendChild(br);kotak.appendChild(k);
    });
    var nb=el('div','alatRow');
    if(galeriHal>0){var p=el('button','alatKecil','← Sebelumnya');p.type='button';p.onclick=function(){galeriHal--;render()};nb.appendChild(p)}
    if(r.data.lagi){var n=el('button','alatKecil','Berikutnya →');n.type='button';n.onclick=function(){galeriHal++;render()};nb.appendChild(n)}
    if(nb.childNodes.length)h.appendChild(nb);
  });
}
// Uji game lewat penguji aplikasi (jalan di thread latar; maks. 30 detik). Selalu terpenuhi: {bisa, error, luar}.
function ujiGame(k){
  return new Promise(function(res){
    var selesai=false,kosong={bisa:false,error:'',luar:false};
    function akhir(o){if(selesai)return;selesai=true;res(o||kosong)}
    if(typeof Android==='undefined'||!Android.ujiGame){akhir(null);return}
    window.__hasilUji=akhir;
    setTimeout(function(){akhir(null)},30000);
    try{Android.ujiGame(k)}catch(e){akhir(null)}
  });
}
function catatanUji(u){
  return u==='OK'?' 🧪 Lolos uji otomatis (tidak ada error saat dibuka dan semua tombol diklik).'
    :u==='ADA'?' ⚠ Diposting walau penguji menemukan error JavaScript.'
    :u==='LUAR'?' ℹ Memakai pustaka dari internet (mis. Three.js), jadi tidak bisa diuji otomatis di HP.'
    :u==='TERHALANG'?' ℹ Penguji tidak bisa menjalankan game ini di HP.':'';
}
function galeriKirim(h){
  h.appendChild(el('div','alatInfo','Pilih logo, isi judul, dan kalau punya, isi link unduh (mis. APK). Kalau tanpa link, game harus berupa SATU file HTML lengkap (seperti hasil 🚀 Buat game di GitHub). Cara termudah: buka GitHub, pilih repo game-nya, lalu ketuk 🏆 Posting ke Galeri (kodenya terisi otomatis). Atau ketuk 📋 Salin kode HTML game, lalu Tempel dari papan klip di sini. Game baru tampil di galeri setelah disetujui admin, biasanya butuh waktu.'));
  var judul=el('input','alatIn');judul.type='text';judul.maxLength=60;judul.placeholder='Judul game';judul.setAttribute('aria-label','Judul game');
  var desk=el('textarea','alatIn');desk.rows=2;desk.maxLength=300;desk.style.cssText='height:auto;padding:10px 12px';desk.placeholder='Deskripsi singkat (cara main, dll.)';desk.setAttribute('aria-label','Deskripsi');
  var nama=el('input','alatIn');nama.type='text';nama.maxLength=30;nama.placeholder='Nama penulis yang ditampilkan';nama.setAttribute('aria-label','Nama penulis');
  nama.value=ls.ambil(K_GALERI_NAMA,'');
  var genreR=el('div','alatRow');var gs=el('select','alatSel');
  GENRE_GALERI.forEach(function(n){var o=el('option',null,n);o.value=n;gs.appendChild(o)});gs.value='Lainnya';genreR.appendChild(gs);
  var kode=el('textarea','alatIn');kode.rows=6;kode.style.cssText='height:auto;padding:10px 12px;font-family:monospace;font-size:12px';
  kode.placeholder='Tempel kode HTML game di sini (mulai dari <!DOCTYPE html>)';kode.setAttribute('aria-label','Kode HTML game');
  var logo='';
  var logoR=el('div','alatRow');
  var pilih=el('input');pilih.type='file';pilih.accept='image/*';pilih.style.display='none';
  var bLogo=el('button','alatKecil','🖼 Pilih logo game');bLogo.type='button';bLogo.onclick=function(){pilih.click()};
  var lihat=el('img');lihat.alt='Logo pilihan';lihat.style.cssText='display:none;width:56px;height:56px;border-radius:12px';
  pilih.onchange=function(){
    var f=pilih.files&&pilih.files[0];if(!f)return;
    bacaLogo(f).then(function(d){logo=d;lihat.src=d;lihat.style.display=d?'':'none';info.textContent=d?'':'Gambar tidak bisa dibaca.'});
  };
  logoR.appendChild(bLogo);logoR.appendChild(lihat);logoR.appendChild(pilih);
  var link=el('input','alatIn');link.type='url';link.maxLength=400;link.placeholder='Link unduh game, https://... (boleh kosong)';link.setAttribute('aria-label','Link unduh game');
  [judul,logoR,desk,nama,genreR,link,kode].forEach(function(x){h.appendChild(x)});
  var info=el('div','alatInfo','');
  var draf=galeriDraf;galeriDraf=null;   // kode yang dikirim dari layar GitHub lewat tombol "Posting ke Galeri"
  var besar='';   // kode yang terlalu besar untuk kotak teks (membuat HP macet) disimpan di sini
  function isiKode(){return kode.value.trim()||besar.trim()}
  if(draf&&draf.html){
    judul.value=String(draf.judul||'').slice(0,60);
    if(draf.html.length>1500000){besar=draf.html;kode.placeholder='Kode game dari GitHub sudah dimuat (tidak ditampilkan karena besar).'}else kode.value=draf.html;
    info.textContent='Kode game dari GitHub sudah terisi ('+draf.html.length+' karakter). Cek judulnya, lalu ketuk Kirim untuk ditinjau. '+catatanKode(draf.html)+catatanUji(draf.uji);
  }
  var br=el('div','alatRow');
  var tempel=el('button','alatKecil','📋 Tempel dari papan klip');tempel.type='button';
  tempel.onclick=function(){
    try{navigator.clipboard.readText().then(function(t){
      if(KODE_LINK.test(t.trim())){info.textContent='Yang ada di papan klip adalah link, bukan kode HTML. Di GitHub ketuk 📋 Salin kode HTML game, lalu tempel lagi.';return}
      kode.value=t;info.textContent=t.length+' karakter ditempel. '+catatanKode(t)}).catch(function(){info.textContent='Tahan lama di kotak kode lalu pilih Tempel.'})}
    catch(e){info.textContent='Tahan lama di kotak kode lalu pilih Tempel.'}
  };
  var kirim=el('button','alatBtn','🚀 Kirim untuk ditinjau');kirim.type='button';
  function prosesKirim(){
    var j=judul.value.trim(),k=isiKode(),l=link.value.trim();
    if(l&&!/^https:\/\/\S+$/i.test(l)){info.textContent='Link unduh harus diawali https:// dan tanpa spasi.';return}
    if(j.length<3){info.textContent='Judul minimal 3 huruf.';return}
    if(KODE_LINK.test(k)){info.textContent='Yang kamu tempel adalah link, bukan kode HTML. Di GitHub ketuk 📋 Salin kode HTML game, lalu tempel di kotak kode.';return}
    if(k.length<200&&!(l&&!k)){info.textContent='Tempel dulu kode HTML game-nya, atau isi link unduh.';return}
    if(fileLuar(k)){info.textContent=catatanKode(k);return}
    if(k.length>10000000){info.textContent='Kode terlalu besar (maks. sekitar 10 MB).';return}
    yakin('Kirim game ini ke galeri? Game dan link-nya akan diperiksa admin dan hanya boleh berisi game, tanpa konten berbahaya atau tidak pantas.','Kirim').then(function(ya){
      if(!ya)return;
      ls.simpan(K_GALERI_NAMA,nama.value.trim());
      kirim.disabled=true;info.textContent='Mengirim...';
      galeriApi('POST','/api/game/kirim',{judul:j,deskripsi:desk.value.trim(),penulis:nama.value.trim(),genre:gs.value,html:k,logo:logo,link:l}).then(function(r){
        kirim.disabled=false;
        if(!r.ok){info.textContent=r.pesan;return}
        info.textContent='Terkirim! Game akan muncul di galeri setelah disetujui admin.';
        try{if(r.data&&r.data.id){var sb=galeriBacaJson(K_GALERI_STATUS,null);if(sb)sb[r.data.id]='menunggu';else sb={};ls.simpan(K_GALERI_STATUS,sb)}}catch(e){}
        kode.value='';besar='';judul.value='';desk.value='';link.value='';logo='';lihat.style.display='none';
      });
    });
  };
  // Uji dulu (kecuali sudah diuji di layar GitHub), lalu jalankan proses kirim biasa.
  kirim.onclick=function(){
    var k=isiKode();
    var sudah=!!(draf&&draf.teruji)&&k===String(draf.html||'').trim();
    // Kalau ada yang salah di formulir, proses kirim biasa yang menampilkan pesannya.
    if(sudah||judul.value.trim().length<3||k.length<200||KODE_LINK.test(k)||fileLuar(k)||k.length>10000000)return prosesKirim();
    kirim.disabled=true;info.textContent='Menguji game... (butuh beberapa detik)';
    ujiGame(k).then(function(u){
      kirim.disabled=false;
      if(u.bisa&&u.error&&!u.luar){
        info.textContent='⚠ Game ini menghasilkan error saat dijalankan: '+u.error.slice(0,300);
        yakin('Game ini menghasilkan error JavaScript dan kemungkinan tidak bisa dimainkan:\n'+u.error.slice(0,200)+'\n\nTetap kirim ke Galeri?','Tetap kirim').then(function(ya){if(ya)prosesKirim()});
        return;
      }
      info.textContent=u.bisa&&!u.luar?'🧪 Lolos uji: tidak ada error saat dibuka dan semua tombol diklik.':'';
      prosesKirim();
    });
  };
  br.appendChild(tempel);br.appendChild(kirim);h.appendChild(br);h.appendChild(info);
}
function galeriKomentar(h){
  var g=galeriKomGame;
  if(!g){galeriLayar='daftar';return galeriDaftar(h)}
  var nav=el('div','alatRow');
  var kb=el('button','alatKecil','← Kembali');kb.type='button';kb.onclick=function(){galeriLayar=g.asal||'daftar';render()};
  nav.appendChild(kb);h.appendChild(nav);
  var jd=el('b',null,'💬 '+g.judul);jd.style.cssText='display:block;font-size:16px;margin:6px 2px';h.appendChild(jd);
  var kotak=el('div');h.appendChild(kotak);
  var info=el('div','alatInfo','Memuat komentar...');h.appendChild(info);
  var f=el('div','alatRow');
  var ti=el('input','alatIn');ti.type='text';ti.maxLength=140;ti.placeholder='Tulis komentar singkat (maks 140 huruf)';ti.setAttribute('aria-label','Komentar');ti.style.cssText='flex:1;min-width:0;margin:0';
  var kr=el('button','alatBtn','Kirim');kr.type='button';
  f.appendChild(ti);f.appendChild(kr);h.appendChild(f);
  function muat(){
    galeriApi('GET','/api/game/komentar?id='+encodeURIComponent(g.id)).then(function(r){
      if(!r.ok){info.textContent=r.pesan;return}
      var l=r.data.komentar||[],pemilik=!!r.data.pemilik;
      info.textContent=l.length?'':'Belum ada komentar. Jadilah yang pertama!';
      kotak.textContent='';
      l.forEach(function(x){
        var b=el('div');b.style.cssText='padding:9px 12px;margin:5px 0;border-radius:12px;background:var(--panel);border:1px solid '+(x.saya?'var(--blue)':'var(--line)');
        var n=el('b',null,x.nama+(x.saya?' (kamu)':''));n.style.fontSize='13px';
        var t=el('div',null,x.teks);t.style.cssText='margin:3px 0;word-break:break-word';
        b.appendChild(n);b.appendChild(t);
        var ab=el('div','alatRow');
        if(x.saya||pemilik){
          var hp=el('button','alatKecil','🗑 Hapus');hp.type='button';
          hp.onclick=function(){galeriApi('POST','/api/game/komentar/hapus',{id:x.id}).then(function(s){if(s.ok)muat();else info.textContent=s.pesan})};
          ab.appendChild(hp);
        }
        if(!x.saya){
          var lp=el('button','alatKecil','🚩 Lapor');lp.type='button';
          lp.onclick=function(){yakin('Laporkan komentar ini?','Laporkan').then(function(ya){
            if(!ya)return;
            galeriApi('POST','/api/game/komentar/lapor',{id:x.id}).then(function(s){info.textContent=s.ok?'Terima kasih, laporanmu diterima.':s.pesan});
          })};
          ab.appendChild(lp);
        }
        b.appendChild(ab);kotak.appendChild(b);
      });
    });
  }
  kr.onclick=function(){
    var t=ti.value.trim();if(!t)return;
    kr.disabled=true;
    galeriApi('POST','/api/game/komentar',{id:g.id,teks:t,nama:ls.ambil(K_GALERI_NAMA,'')}).then(function(s){
      kr.disabled=false;
      if(s.ok){ti.value='';muat()}else info.textContent=s.pesan;
    });
  };
  muat();
}
function galeriPapan(h){
  var g=galeriPapanGame;
  if(!g){galeriLayar='daftar';return galeriDaftar(h)}
  var nav=el('div','alatRow');
  var kb=el('button','alatKecil','← Kembali');kb.type='button';kb.onclick=function(){galeriLayar='daftar';render()};
  var mb=el('button','alatKecil','▶ Main');mb.type='button';
  var pb2=el('button','alatKecil','📲 Pasang');pb2.type='button';nav.appendChild(kb);nav.appendChild(mb);nav.appendChild(pb2);h.appendChild(nav);
  var jd=el('b',null,'🏆 '+g.judul);jd.style.cssText='display:block;font-size:16px;margin:6px 2px';h.appendChild(jd);
  var baru=galeriSkorBaru;galeriSkorBaru=null;
  if(baru&&baru.id===g.id){
    var bk=el('div','alatInfo','Skormu barusan: '+baru.skor+(baru.rekor?' · rekor barumu! 🎉':''));bk.style.fontWeight='700';h.appendChild(bk);
  }
  var kotak=el('div');h.appendChild(kotak);
  var info=el('div','alatInfo','Memuat papan skor...');h.appendChild(info);
  mb.onclick=function(){galeriMain(g.id,g.judul,info)};
  pb2.onclick=function(){galeriPasang(g.id,g.judul,info)};
  galeriApi('GET','/api/game/papan?id='+encodeURIComponent(g.id)).then(function(r){
    if(!r.ok){info.textContent=r.pesan;return}
    var d=r.data,p=d.papan||[];
    info.textContent=p.length?'':'Belum ada skor. Mainkan game ini dan jadilah yang pertama! (Hanya game yang mengirim skor yang tampil di sini.)';
    p.forEach(function(x,i){
      var b=el('div');
      b.style.cssText='display:flex;gap:10px;align-items:center;padding:9px 12px;margin:5px 0;border-radius:12px;background:var(--panel);border:1px solid '+(x.saya?'var(--blue)':'var(--line)');
      var no=el('b',null,['🥇','🥈','🥉'][i]||(i+1)+'.');no.style.cssText='width:30px;flex:none;text-align:center';
      var nm=el('span',null,x.nama+(x.saya?' (kamu)':''));nm.style.cssText='flex:1;min-width:0;word-break:break-word';
      b.appendChild(no);b.appendChild(nm);b.appendChild(el('b',null,String(x.skor)));
      kotak.appendChild(b);
    });
    if(d.terbaikku!=null)h.appendChild(el('div','alatInfo','Rekormu: '+d.terbaikku+' · peringkat '+d.peringkatku+' dari '+d.jumlah+' pemain'));
  });
}
// Dipanggil aplikasi setelah game komunitas ditutup: kirim skor tertinggi sesi itu, lalu tampilkan papan skornya.
// Pemberitahuan dalam aplikasi: status game yang kita posting dibandingkan dengan yang terakhir dilihat.
// Tidak ada notifikasi dorong; pengecekan jalan saat aplikasi dibuka atau kembali ke layar (paling cepat tiap 3 menit).
var K_GALERI_STATUS='niko-galeri-status',K_GALERI_BARU='niko-galeri-kabar',galeriCekTerakhir=0;
function galeriBacaJson(k,def){var v=ls.ambil(k,def);return v&&typeof v==='object'?v:def}
function galeriTandaiLencana(){
  var n=Object.keys(galeriBacaJson(K_GALERI_BARU,{})).length;
  ['btnGaleri','btnGame'].forEach(function(id){
    var b=document.getElementById(id);if(!b)return;
    var o=b.querySelector('.lencanaGaleri');
    if(n&&!o){o=document.createElement('span');o.className='lencanaGaleri';o.style.cssText='position:absolute;top:2px;right:6px;min-width:16px;height:16px;border-radius:8px;background:#e5484d;color:#fff;font-size:10px;line-height:16px;text-align:center;padding:0 4px;box-sizing:border-box';b.style.position='relative';b.appendChild(o)}
    if(o){if(n)o.textContent=String(n);else o.remove()}
  });
}
window.__cekGaleri=function(paksa){
  var kini=Date.now();
  if(!paksa&&kini-galeriCekTerakhir<180000)return;
  var tk='';try{tk=window.getToken?window.getToken():''}catch(e){}
  if(!tk)return;
  galeriCekTerakhir=kini;
  galeriApi('GET','/api/game/saya').then(function(r){
    if(!r.ok)return;
    var lama=galeriBacaJson(K_GALERI_STATUS,null),baru={},kabar=galeriBacaJson(K_GALERI_BARU,{});
    (r.data.game||[]).forEach(function(x){
      baru[x.id]=x.status;
      var s0=lama&&lama[x.id];
      if(lama&&s0&&s0!==x.status&&(x.status==='disetujui'||x.status==='ditolak'))kabar[x.id]={judul:x.judul,status:x.status};
    });
    ls.simpan(K_GALERI_STATUS,baru);
    ls.simpan(K_GALERI_BARU,kabar);
    galeriTandaiLencana();
  });
};
window.__gameSelesai=function(){
  try{window.__cekGaleri()}catch(e){}
  var s='';try{s=Android.skorGameTerakhir()}catch(e){}
  var n=parseInt(s,10);
  if(!galeriAktif||!(n>=0))return;
  var g=galeriAktif;
  galeriApi('POST','/api/game/skor',{id:g.id,skor:n,nama:ls.ambil(K_GALERI_NAMA,'')}).then(function(r){
    if(!r.ok)return;
    galeriSkorBaru={id:g.id,skor:r.data.baru,rekor:!!r.data.rekor};
    galeriPapanGame={id:g.id,judul:g.judul};galeriLayar='papan';
    bukaGame('Galeri');
  });
};
// Dipanggil aplikasi setelah tombol "Posting ke Galeri" di layar GitHub: buka Posting dengan kode game terisi.
window.bukaGaleriPosting=function(){
  var d=null;try{d=JSON.parse(Android.ambilKirimGaleri()||'null')}catch(e){}
  galeriDraf=d;galeriLayar='kirim';galeriHal=0;
  bukaGame('Galeri');
};
function galeriSaya(h){
  var info=el('div','alatInfo','Memuat...');h.appendChild(info);
  var NAMA={menunggu:'⏳ Menunggu persetujuan',disetujui:'✅ Tayang',ditolak:'❌ Ditolak admin',dilaporkan:'🚩 Ditinjau ulang (dilaporkan)'};
  galeriApi('GET','/api/game/saya').then(function(r){
    if(!r.ok){info.textContent=r.pesan;return}
    var l=r.data.game||[];
    var kabar=galeriBacaJson(K_GALERI_BARU,{}),ks=Object.keys(kabar);
    if(ks.length){
      ks.forEach(function(id){
        var n=kabar[id],b=el('div','alatInfo',(n.status==='disetujui'?'🎉 Game "':'❌ Game "')+n.judul+(n.status==='disetujui'?'" disetujui dan sekarang tayang!':'" ditolak admin.'));
        b.style.cssText='font-weight:700;padding:8px 10px;border:1px solid var(--blue);border-radius:10px;margin:6px 0';h.insertBefore(b,info);
      });
      ls.simpan(K_GALERI_BARU,{});galeriTandaiLencana();
    }
    var sb={};l.forEach(function(x){sb[x.id]=x.status});ls.simpan(K_GALERI_STATUS,sb);
    info.textContent=l.length?'':'Kamu belum posting game.';
    l.forEach(function(x){
      var k=el('div');k.style.cssText='border:1px solid var(--line);background:var(--panel);border-radius:14px;padding:12px;margin:8px 0';
      var jd=pasangLogo(sampul(x.id,x.judul,x.genre),logoGame(x));
      k.appendChild(jd);k.appendChild(el('div','alatInfo',(NAMA[x.status]||x.status)+' · ❤ '+x.suka+' · ▶ '+x.main));
      var br=el('div','alatRow');
      var m=el('button','alatKecil','▶ Coba');m.type='button';m.onclick=function(){galeriMain(x.id,x.judul,info)};
      var d=el('button','alatKecil','🗑 Hapus');d.type='button';
      d.onclick=function(){
        yakin('Hapus game "'+x.judul+'"? Tidak bisa dibatalkan.','Hapus').then(function(ya){
          if(!ya)return;
          galeriApi('POST','/api/game/hapus',{id:x.id}).then(function(s){if(s.ok)render();else info.textContent=s.pesan});
        });
      };
      var sk=el('button','alatKecil','🏆 Skor');sk.type='button';
      sk.onclick=function(){galeriPapanGame={id:x.id,judul:x.judul};galeriLayar='papan';render()};
      var kom=el('button','alatKecil','💬 '+(x.komentar||0));kom.type='button';
      kom.onclick=function(){galeriKomGame={id:x.id,judul:x.judul,asal:'saya'};galeriLayar='komentar';render()};
      var apk2=el('button','alatKecil','📦 Buat APK');apk2.type='button';apk2.onclick=function(){galeriBuatApk(x.id,x.judul,logoGame(x),info)};
      var bagi2=el('button','alatKecil','📤 Bagikan');bagi2.type='button';bagi2.onclick=function(){galeriBagikan(x.id,x.judul,info)};
      if(x.ukuran!==0){br.appendChild(m);br.appendChild(apk2);br.appendChild(sk)}
      br.appendChild(bagi2);if(x.ukuran!==0)br.appendChild(tombolLogo(x,info));
      tombolUnduh(br,x.link,info);br.appendChild(kom);br.appendChild(d);k.appendChild(br);h.appendChild(k);
    });
  });
}

// ---------- panel ----------
var TAB=[['Tugas',tabTugas],['Ulangi',tabUlangi],['Hitung',tabHitung],['Satuan',tabSatuan],['Notifikasi',tabNotif]];
var TAB_GAME=[['Game',tabGame],['Galeri',tabGaleri]];
var tabAktif='Tugas',panel=null,isiEl=null;
function tutup(){if(panel)panel.hidden=true}
function render(){
  // Game dan Galeri ada di panel sendiri. Fungsi Galeri memanggil render() setelah ganti tab, filter, halaman, atau papan skor,
  // jadi kalau panel Game sedang terbuka, panel itu yang digambar ulang (bukan panel Alat).
  if(panelGame&&!panelGame.hidden){renderGame();return}
  if(!panel)return;
  var tabs=panel.querySelectorAll('.alatTab');
  tabs.forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.t===tabAktif))});
  isiEl.textContent='';
  var f=TAB.filter(function(t){return t[0]===tabAktif})[0];
  try{f[1](isiEl)}catch(e){isiEl.appendChild(el('div','pcKosong','Gagal memuat: '+e.message))}
}
function buka(tab){
  if(tab)tabAktif=tab;
  if(!panel){
    panel=el('div','panelCari');panel.id='alatPanel';
    var kotak=el('div','pcBox');kotak.setAttribute('role','dialog');kotak.setAttribute('aria-label','Alat harian');
    var kep=el('div','pcHead');var jd=el('b',null,'Alat harian');jd.style.cssText='flex:1;align-self:center;font-size:16px';kep.appendChild(jd);
    var x=el('button','icon-btn');x.type='button';x.setAttribute('aria-label','Tutup');x.innerHTML='<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>';x.onclick=tutup;kep.appendChild(x);
    kotak.appendChild(kep);
    var tb=el('div','alatTabs');
    TAB.forEach(function(t){var b=el('button','alatTab',t[0]);b.type='button';b.dataset.t=t[0];b.onclick=function(){tabAktif=t[0];tampilJawab=false;render()};tb.appendChild(b)});
    kotak.appendChild(tb);
    isiEl=el('div');kotak.appendChild(isiEl);
    panel.appendChild(kotak);document.body.appendChild(panel);
    panel.onclick=function(e){if(e.target===panel)tutup()};
    document.addEventListener('keydown',function(e){if(e.key==='Escape')tutup()});
  }
  panel.hidden=false;tampilJawab=false;render();
}
window.bukaAlat=buka;

// Panel Game/Galeri terpisah dari alat harian.
var panelGame=null,isiGame=null,tabGameAktif='Game';
function bukaGame(tab){
  tabGameAktif=tab||'Game';
  if(!panelGame){
    panelGame=el('div','panelCari');
    var kotak=el('div','pcBox');kotak.setAttribute('role','dialog');kotak.setAttribute('aria-label','Game');
    var kep=el('div','pcHead');var jd=el('b',null,'Game');jd.style.cssText='flex:1;align-self:center;font-size:16px';kep.appendChild(jd);
    var x=el('button','icon-btn');x.type='button';x.setAttribute('aria-label','Tutup');x.innerHTML='<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>';x.onclick=function(){panelGame.hidden=true};kep.appendChild(x);
    kotak.appendChild(kep);
    var tb=el('div','alatTabs');
    TAB_GAME.forEach(function(t){var b=el('button','alatTab',t[0]);b.type='button';b.dataset.t=t[0];b.onclick=function(){tabGameAktif=t[0];renderGame()};tb.appendChild(b)});
    kotak.appendChild(tb);
    isiGame=el('div');kotak.appendChild(isiGame);
    panelGame.appendChild(kotak);document.body.appendChild(panelGame);
    panelGame.onclick=function(e){if(e.target===panelGame)panelGame.hidden=true};
  }
  panelGame.hidden=false;renderGame();
}
function renderGame(){
  if(!panelGame)return;
  panelGame.querySelectorAll('.alatTab').forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.t===tabGameAktif))});
  isiGame.textContent='';
  var f=TAB_GAME.filter(function(t){return t[0]===tabGameAktif})[0];
  try{f[1](isiGame)}catch(e){isiGame.appendChild(el('div','pcKosong','Gagal memuat: '+e.message))}
}
window.bukaGame=bukaGame;

// lencana angka di tombol Alat: tugas terlambat/hari ini + kartu jatuh tempo
function lencana(){
  var b=document.getElementById('btnAlat');if(!b)return;
  var now=Date.now(),n=tugas.filter(function(t){return !t.done&&t.due&&kelompok(t,now)<=1}).length+jatuhTempo().length;
  var l=b.querySelector('.alatLencana');
  if(!n){if(l)l.remove();return}
  if(!l){l=el('span','alatLencana');b.appendChild(l)}
  l.textContent=n>9?'9+':String(n);
}
var tombol=document.getElementById('btnAlat');
if(tombol)tombol.onclick=function(){buka()};
// Galeri game komunitas: tombol sendiri di menu +, langsung membuka tab Galeri
var tombolGaleri=document.getElementById('btnGaleri');
if(tombolGaleri)tombolGaleri.onclick=function(){galeriLayar='daftar';galeriHal=0;bukaGame('Galeri')};
var tombolGame=document.getElementById('btnGame');
if(tombolGame)tombolGame.onclick=function(){bukaGame('Game')};
lencana();
setInterval(lencana,60000);
setTimeout(function(){try{galeriTandaiLencana();window.__cekGaleri()}catch(e){}},4000);
})();
