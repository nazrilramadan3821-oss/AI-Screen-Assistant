/* Mode Programmer -> berkas ZIP.
 * 1) Menambah aturan format ke prompt Mode Programmer: tiap file ditulis sebagai blok kode
 *    dengan baris "File: jalur/nama.ext" tepat di atasnya.
 * 2) Setelah jawaban datang, kalau ada blok seperti itu, tampil tombol "Simpan ZIP"
 *    (lalu "Bagikan") di bawah gelembung jawaban. Memakai objek Zip dari ZipBridge.
 * Dipasang tanpa mengubah kirim(): membungkus window.mintaJawaban dan window.__awalan
 * setelah halaman selesai dimuat. */
(function(){
  var ATURAN='[ATURAN KHUSUS MODE PROGRAMMER, mengalahkan aturan "tanpa simbol markdown" yang lain. '
    +'Setiap file kode ditulis PERSIS dengan penanda berikut, tanpa tiga backtick:\n'
    +'=== FILE: jalur/nama.ext ===\n(isi file lengkap, apa adanya, jangan dipotong dengan "...")\n=== END FILE ===\n'
    +'Jalur relatif, tanpa awalan / dan tanpa ... Satu penanda untuk satu file. Penjelasan singkat boleh ditulis di luar penanda. '
    +'Aplikasi akan menampilkan kodenya rapi dan menawarkan tombol Simpan ZIP.] ';
  var MAKS=200;

  // "File: x" / "**File: x**" / "Berkas: `x`", lalu blok berpagar ``` atau ~~~ di baris berikutnya
  var RE=/^[ \t>*#_-]*(?:File|Berkas|Nama file|Filename)[ \t]*:[ \t*_`]*([^\n`*]+?)[ \t*_`]*[ \t]*\n+[ \t]*(`{3,}|~{3,})[^\n]*\n([\s\S]*?)\n[ \t]*\2[ \t]*(?=\n|$)/gmi;

  // === FILE: x === ... === END FILE ===   ->   "File: x" + blok berpagar (ditampilkan rapi oleh NikoMD)
  var RE_PENANDA=/^[ \t]*={3,}[ \t]*(?:FILE|BERKAS)[ \t]*:[ \t]*([^\n=]+?)[ \t]*={3,}[ \t]*\n([\s\S]*?)\n?[ \t]*={3,}[ \t]*(?:END|AKHIR)[ \t]*(?:FILE|BERKAS)?[ \t]*={3,}[ \t]*(?=\n|$)/gmi;
  function ekstensi(p){var m=/\.([A-Za-z0-9]{1,6})$/.exec(p);return m?m[1].toLowerCase():'';}
  function ubahPenanda(teks){
    return teks.replace(RE_PENANDA,function(m,p,isi){
      var pagar='```';while(isi.indexOf(pagar)>=0)pagar+='`';
      return 'File: '+p.trim()+'\n'+pagar+ekstensi(p)+'\n'+isi.replace(/\s+$/,'')+'\n'+pagar;
    });
  }
  // Cadangan: blok kode berpagar tanpa nama file -> kode-1.java, kode-2.py, ... (blok perintah shell dilewati)
  var EKS={java:'java',python:'py',py:'py',javascript:'js',js:'js',typescript:'ts',ts:'ts',html:'html',css:'css',json:'json',kotlin:'kt',kt:'kt',c:'c',cpp:'cpp','c++':'cpp',csharp:'cs',cs:'cs',go:'go',rust:'rs',php:'php',ruby:'rb',swift:'swift',sql:'sql',xml:'xml',yaml:'yml',yml:'yml',markdown:'md',md:'md'};
  var LEWATI={bash:1,sh:1,shell:1,console:1,zsh:1,cmd:1,powershell:1,text:1,txt:1,'':1};
  function ambilBlok(teks){
    var r=[],re=/^[ \t]*(`{3,}|~{3,})[ \t]*([A-Za-z0-9+#]*)[^\n]*\n([\s\S]*?)\n[ \t]*\1[ \t]*(?=\n|$)/gm,m,n=0;
    while((m=re.exec(teks))!==null&&r.length<MAKS){
      var lang=m[2].toLowerCase();if(LEWATI[lang])continue;
      n++;r.push({p:'kode-'+n+'.'+(EKS[lang]||'txt'),c:m[3]});
    }
    return r;
  }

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
    var files=ambilFile(teks),cadangan=false;
    if(!files.length){files=ambilBlok(teks);cadangan=true;}
    if(!files.length)return;
    var label=files.length+(cadangan?' blok kode':' file');
    if(typeof window.nikoZipGabung==='function'){
      try{var g=window.nikoZipGabung(files);if(g&&g.files&&g.files.length){files=g.files;label=g.label||label;}}catch(e){}
    }
    var daftar=document.querySelectorAll('.msg.ai');
    var gel=daftar[daftar.length-1];
    if(!gel||gel.querySelector('.nzip-bar'))return;

    var bar=mk('div','display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:10px');
    bar.className='nzip-bar';
    var simpan=mk('button',BTN,'📦 Simpan ZIP ('+label+')');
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
        try{if(typeof window.nikoZipSelesai==='function')window.nikoZipSelesai(files);}catch(e){}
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
    try{if(typeof window.nikoZipTambahan==='function')window.nikoZipTambahan(bar,files,function(t,w){info.textContent=t;info.style.color=w||'var(--mut,#7f89aa)';});}catch(e){}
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
          if(m==='Programmer'&&typeof t==='string'){
            try{t=ubahPenanda(t);}catch(e){}
            // Ditunda sedikit: kirim() menggambar jawabannya dulu, baru tombol ditempel.
            var akhir=t;setTimeout(function(){try{tempel(akhir);}catch(e){}},80);
          }
          return t;
        });
      };
    }
  });

  window.nikoZipUji={ambilFile:ambilFile,ubahPenanda:ubahPenanda,ambilBlok:ambilBlok}; // untuk pengujian
})();
