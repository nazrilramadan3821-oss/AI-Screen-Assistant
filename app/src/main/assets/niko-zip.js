/* Mode Programmer -> berkas ZIP.
 * 1) Menambah aturan format ke prompt Mode Programmer: tiap file ditulis sebagai blok kode
 *    dengan baris "File: jalur/nama.ext" tepat di atasnya.
 * 2) Setelah jawaban datang, kalau ada blok seperti itu, tampil tombol "Simpan ZIP"
 *    (lalu "Bagikan") di bawah gelembung jawaban. Memakai objek Zip dari ZipBridge.
 * Dipasang tanpa mengubah kirim(): membungkus window.mintaJawaban dan window.__awalan
 * setelah halaman selesai dimuat. */
(function(){
  var ATURAN='[Format berkas: kalau jawabanmu berisi kode untuk satu file atau lebih, atau pengguna meminta proyek atau ZIP, '
    +'tulis SETIAP file sebagai blok kode berpagar tiga backtick, dan di baris tepat sebelum blok itu tulis '
    +'"File: jalur/nama.ext" (jalur relatif, tanpa awalan / dan tanpa ..). Satu blok berisi satu file lengkap, jangan dipotong dengan "...". '
    +'Jangan taruh nama file di dalam blok. Aplikasi akan menawarkan tombol Simpan ZIP otomatis.] ';
  var MAKS=200;

  // "File: x" / "**File: x**" / "Berkas: `x`", lalu blok berpagar ``` atau ~~~ di baris berikutnya
  var RE=/^[ \t>*#_-]*(?:File|Berkas|Nama file|Filename)[ \t]*:[ \t*_`]*([^\n`*]+?)[ \t*_`]*[ \t]*\n+[ \t]*(`{3,}|~{3,})[^\n]*\n([\s\S]*?)\n[ \t]*\2[ \t]*(?=\n|$)/gmi;

  function ambilFile(teks){
    var peta={},urut=[],m;
    RE.lastIndex=0;
    while((m=RE.exec(teks))!==null){
      var p=m[1].trim();
      if(!p)continue;
      if(!(p in peta))urut.push(p);
      peta[p]=m[3];                 // jalur sama dua kali: yang terakhir dipakai
      if(urut.length>=MAKS)break;
    }
    return urut.map(function(p){return {p:p,c:peta[p]};});
  }

  function mk(t,css,txt){var e=document.createElement(t);if(css)e.style.cssText=css;if(txt!=null)e.textContent=txt;return e;}
  var BTN='border:1px solid var(--line,#334155);background:var(--raise,#141c33);color:var(--tx,#e9edfb);border-radius:10px;padding:8px 12px;font:600 13px system-ui;cursor:pointer';

  function tempel(teks){
    var files=ambilFile(teks);
    if(!files.length)return;
    var daftar=document.querySelectorAll('.msg.ai');
    var gel=daftar[daftar.length-1];
    if(!gel||gel.querySelector('.nzip-bar'))return;

    var bar=mk('div','display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:10px');
    bar.className='nzip-bar';
    var simpan=mk('button',BTN,'📦 Simpan ZIP ('+files.length+' file)');
    var bagi=mk('button',BTN,'Bagikan');bagi.style.display='none';
    var info=mk('span','font-size:12px;color:var(--mut,#7f89aa)');
    var uri='';

    simpan.onclick=function(){
      if(typeof Zip==='undefined'){info.textContent='Fitur ZIP belum terpasang di aplikasi ini.';return;}
      var d=new Date(),z=function(n){return (n<10?'0':'')+n;};
      var nama='proyek-'+d.getFullYear()+z(d.getMonth()+1)+z(d.getDate())+'-'+z(d.getHours())+z(d.getMinutes());
      var h;
      try{h=JSON.parse(Zip.simpan(nama,JSON.stringify(files)));}catch(e){h={ok:false,pesan:'Gagal menyimpan.'};}
      if(h.ok){
        info.textContent='Tersimpan di folder Download: '+h.nama;info.style.color='#34d399';
        uri=h.uri||'';if(uri)bagi.style.display='inline-block';
      }else{
        info.textContent=h.pesan||'Gagal menyimpan.';info.style.color='#f87171';
      }
    };
    bagi.onclick=function(){
      var ok=false;try{ok=Zip.bagikan(uri);}catch(e){}
      if(!ok){info.textContent='Tidak bisa membuka menu bagikan.';info.style.color='#f87171';}
    };
    bar.appendChild(simpan);bar.appendChild(bagi);bar.appendChild(info);
    gel.appendChild(bar);
    var chat=document.getElementById('chat');if(chat)chat.scrollTop=chat.scrollHeight;
  }

  function modeSekarang(){try{return (typeof mode!=='undefined')?mode:'';}catch(e){return '';}}

  window.addEventListener('load',function(){
    var awalan=window.__awalan;
    if(typeof awalan==='function'){
      window.__awalan=function(){
        var r=awalan.apply(this,arguments);
        return modeSekarang()==='Programmer'?r+ATURAN:r;
      };
    }
    var minta=window.mintaJawaban;
    if(typeof minta==='function'){
      window.mintaJawaban=function(){
        var m=modeSekarang();
        return Promise.resolve(minta.apply(this,arguments)).then(function(t){
          // Ditunda sedikit: kirim() menggambar jawabannya dulu, baru tombol ditempel.
          if(m==='Programmer'&&typeof t==='string')setTimeout(function(){try{tempel(t);}catch(e){}},80);
          return t;
        });
      };
    }
  });

  window.nikoZipUji={ambilFile:ambilFile}; // untuk pengujian
})();
