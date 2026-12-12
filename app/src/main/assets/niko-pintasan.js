/* Pintasan cerdas: tombol satu ketukan yang bisa dibuat sendiri.
 * Ketuk pintasan -> instruksinya ditempel ke teks di kolom ketik (atau jawaban AI terakhir
 * kalau kolom kosong) lalu langsung dikirim. Disimpan di HP (localStorage). */
(function(){
  var KUNCI='niko-pintasan';
  var BAWAAN=[
    {n:'Ringkas',t:'Ringkas teks berikut dalam beberapa poin singkat.'},
    {n:'Perbaiki tata bahasa',t:'Perbaiki tata bahasa, ejaan, dan tanda baca teks berikut tanpa mengubah maksudnya. Tampilkan hasil perbaikannya saja.'},
    {n:'Ke bahasa Inggris',t:'Terjemahkan teks berikut ke bahasa Inggris. Tampilkan hanya hasil terjemahannya.'},
    {n:'Jelaskan sederhana',t:'Jelaskan teks berikut dengan bahasa yang sangat sederhana dan beri satu contoh.'},
    {n:'Cek kesalahan',t:'Periksa teks, hitungan, atau rencana berikut. Tunjukkan kesalahan logika atau perhitungan beserta perbaikannya.'},
    {n:'Urutkan prioritas',t:'Dari daftar tugas berikut, urutkan mana yang dikerjakan lebih dulu berdasarkan kepentingan dan tenggat, beri alasan singkat.'},
    {n:'Susun jadwal',t:'Susun jadwal harian yang efisien dari daftar tugas berikut, lengkap dengan jam.'},
    {n:'Jelaskan untuk anak SD',baru:2,t:'Jelaskan teks berikut seperti kepada anak SD: kalimat pendek, kata sehari-hari, dan satu perumpamaan yang mudah dibayangkan.'},
    {n:'Jelaskan untuk pelajar',baru:2,t:'Jelaskan teks berikut untuk pelajar SMP atau SMA: runtut, jelas, dengan satu contoh soal atau kasus.'},
    {n:'Jelaskan versi ahli',baru:2,t:'Jelaskan teks berikut secara mendalam dan teknis seperti kepada ahli, lengkap dengan istilah yang tepat.'},
    {n:'Buat soal latihan',baru:2,t:'Buat 5 soal latihan pilihan ganda dari materi berikut, lengkap dengan kunci jawaban dan pembahasan singkat tiap soal.'},
    {n:'Bandingkan',baru:2,t:'Bandingkan hal-hal berikut dalam bentuk tabel kelebihan dan kekurangan, lalu beri kesimpulan singkat.'},
    {n:'Koreksi + cara baca',baru:2,t:'Perbaiki kalimat berikut, jelaskan kesalahannya dengan singkat, lalu tuliskan cara membacanya yang benar.'},
    {n:'Rapikan ide',baru:2,t:'Susun ide-ide berikut menjadi daftar yang rapi per kategori, lalu tandai satu ide yang paling layak dikerjakan lebih dulu.'}
  ];
  var VERSI=2;

  function salin(x){return {n:x.n,t:x.t};}
  function muat(){
    var s=null,v=1;
    try{s=JSON.parse(localStorage.getItem(KUNCI)||'null');v=+localStorage.getItem(KUNCI+'-v')||1;}catch(e){}
    if(Array.isArray(s)){
      if(v<VERSI){ // tambahkan pintasan bawaan yang baru; yang sudah kamu hapus sebelumnya tidak dikembalikan
        BAWAAN.forEach(function(b){if((b.baru||0)>v&&!s.some(function(x){return x.n===b.n;}))s.push(salin(b));});
        simpan(s);
      }
      return s;
    }
    return BAWAAN.map(salin);
  }
  function simpan(a){try{localStorage.setItem(KUNCI,JSON.stringify(a));localStorage.setItem(KUNCI+'-v',String(VERSI));}catch(e){}}
  var daftar=muat();

  function pasangGaya(){
    if(document.getElementById('stPintasan'))return;
    var s=document.createElement('style');s.id='stPintasan';
    s.textContent='#pintasan{display:flex;gap:6px;overflow-x:auto;padding:0 2px 8px;scrollbar-width:none}'
      +'#pintasan::-webkit-scrollbar{display:none}'
      +'#pintasan button{flex:none;padding:7px 13px;border-radius:99px;font-size:13px;background:var(--panel);border:1px solid var(--line);color:var(--tx);white-space:nowrap}'
      +'#pintasan button:active{background:var(--raise)}'
      +'#pintasan .tbh{color:var(--mut)}';
    document.head.appendChild(s);
  }

  function sumberTeks(){
    var box=document.getElementById('box');
    var t=box&&box.value.trim();
    if(t)return {teks:t,dariBox:true};
    var ai=document.querySelectorAll('.msg.ai');
    for(var i=ai.length-1;i>=0;i--){var x=(ai[i].textContent||'').trim();if(x&&x!=='…')return {teks:x,dariBox:false};}
    return null;
  }

  function jalankan(p){
    var box=document.getElementById('box');
    var src=sumberTeks();
    if(!src){
      if(box){var lama=box.placeholder;box.placeholder='Ketik atau tempel teks dulu, lalu ketuk pintasan';box.focus();
        setTimeout(function(){box.placeholder=lama;},2500);}
      return;
    }
    var pesan=p.n+':\n'+src.teks;
    if(src.dariBox&&box){box.value='';box.dispatchEvent(new Event('input'));}
    try{window.kirim(p.t+'\n\n'+src.teks);}catch(e){}
  }

  function gambar(){
    pasangGaya();
    var wadah=document.getElementById('pintasan');
    if(!wadah){
      var comp=document.querySelector('.dock .composer');if(!comp)return;
      wadah=document.createElement('div');wadah.id='pintasan';comp.parentNode.insertBefore(wadah,comp);
    }
    wadah.textContent='';
    daftar.forEach(function(p){
      var b=document.createElement('button');b.textContent=p.n;b.onclick=function(){jalankan(p);};wadah.appendChild(b);
    });
    var tb=document.createElement('button');tb.className='tbh';tb.textContent='＋ Atur';tb.onclick=window.nikoPintasanPanel;wadah.appendChild(tb);
  }

  var GAYA='display:block;width:100%;text-align:left;margin:6px 0;background:#1e293b;color:#e2e8f0;border:1px solid #334155;border-radius:12px;padding:12px;font:15px system-ui';
  window.nikoPintasanPanel=function(){
    var ov=document.getElementById('pintasanPanel');
    if(!ov){
      ov=document.createElement('div');ov.id='pintasanPanel';
      ov.style.cssText='position:fixed;inset:0;z-index:60;background:rgba(0,0,0,.6);display:flex;align-items:flex-end;justify-content:center';
      ov.onclick=function(e){if(e.target===ov)ov.style.display='none';};
      var b0=document.createElement('div');b0.id='pintasanBox';
      b0.style.cssText='width:100%;max-width:520px;max-height:88%;overflow:auto;background:#0f172a;color:#e2e8f0;border-radius:20px 20px 0 0;padding:18px;font:15px system-ui;box-sizing:border-box';
      ov.appendChild(b0);document.body.appendChild(ov);
    }
    ov.style.display='flex';isi();
    function isi(){
      var box=document.getElementById('pintasanBox');box.textContent='';
      var h=document.createElement('h3');h.textContent='Pintasan';h.style.margin='0 0 4px';box.appendChild(h);
      var p=document.createElement('div');p.style.cssText='color:#94a3b8;font-size:13px;margin-bottom:10px';
      p.textContent='Ketuk pintasan di atas kolom ketik untuk menerapkannya ke teks yang kamu tulis, atau ke jawaban AI terakhir.';box.appendChild(p);

      daftar.forEach(function(x,i){
        var r=document.createElement('div');r.style.cssText='display:flex;align-items:center;gap:8px;margin:6px 0';
        var t=document.createElement('div');t.style.cssText='flex:1;min-width:0';
        var a=document.createElement('b');a.textContent=x.n;var c=document.createElement('div');c.textContent=x.t;
        c.style.cssText='font-size:12.5px;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
        t.appendChild(a);t.appendChild(c);
        var d=document.createElement('button');d.textContent='Hapus';d.style.cssText='padding:8px 12px;border-radius:10px;background:#3b1d1d;color:#fca5a5;border:1px solid #5f1d1d;font:13px system-ui';
        d.onclick=function(){daftar.splice(i,1);simpan(daftar);gambar();isi();};
        r.appendChild(t);r.appendChild(d);box.appendChild(r);
      });

      var hb=document.createElement('h3');hb.textContent='Tambah pintasan';hb.style.margin='16px 0 6px';box.appendChild(hb);
      var nm=document.createElement('input');nm.placeholder='Nama (contoh: Ringkas pesan)';nm.maxLength=24;
      var ins=document.createElement('textarea');ins.placeholder='Perintah untuk AI (contoh: Ringkas pesan ini jadi 3 poin)';ins.rows=3;
      [nm,ins].forEach(function(e){e.style.cssText='width:100%;box-sizing:border-box;padding:11px;border-radius:12px;border:1px solid #334155;background:#1e293b;color:#e2e8f0;font:15px system-ui;margin:4px 0';box.appendChild(e);});
      var tmb=document.createElement('button');tmb.textContent='Tambahkan';tmb.style.cssText=GAYA+';text-align:center;background:#2563eb;border-color:#2563eb';
      tmb.onclick=function(){var n=nm.value.trim(),t=ins.value.trim();if(!n||!t){tmb.textContent='Isi nama dan perintahnya dulu';return;}
        daftar.push({n:n,t:t});simpan(daftar);gambar();isi();};
      box.appendChild(tmb);

      var rs=document.createElement('button');rs.textContent='Kembalikan pintasan bawaan';rs.style.cssText=GAYA+';text-align:center';
      rs.onclick=function(){daftar=BAWAAN.map(salin);simpan(daftar);gambar();isi();};box.appendChild(rs);
      var tt=document.createElement('button');tt.textContent='Tutup';tt.style.cssText=GAYA+';text-align:center';
      tt.onclick=function(){ov.style.display='none';};box.appendChild(tt);
    }
  };

  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',gambar);else gambar();
})();
