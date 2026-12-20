/* Mode Programmer: preset bahasa, impor proyek (ZIP / berkas), pratinjau web, gabung ke ZIP.
 * Butuh: niko-zip.js (tombol ZIP), objek Jendela (FloatingBridge) dan objek Berkas (BerkasBridge).
 * Semua bagian aman kalau objek native belum ada: tombolnya hanya menampilkan pesan. */
(function(){
  var KUNCI='nikoProyekPreset';
  var BAHASA=[
    ['','Otomatis'],
    ['Java untuk Android','Java (Android)'],
    ['Kotlin untuk Android','Kotlin (Android)'],
    ['Python','Python'],
    ['JavaScript dengan Node.js','JavaScript (Node)'],
    ['web (HTML, CSS, JavaScript). Untuk program kecil jadikan SATU file index.html yang berisi CSS dan JS-nya','Web (HTML/CSS/JS)'],
    ['C atau C++','C / C++'],
    ['PHP','PHP'],
    ['Go','Go']
  ];
  var GAYA=[
    ['','Biasa'],
    ['ringkas: kode secukupnya tanpa komentar yang tidak perlu','Ringkas'],
    ['dengan komentar penjelas yang rapi pada bagian penting','Berkomentar'],
    ['lengkap: komentar, penanganan galat, dan pengecekan input','Lengkap']
  ];
  // Batas supaya prompt tidak membengkak
  var MAKS_BERKAS=150, MAKS_PER=150000, MAKS_TOTAL=250000, MAKS_ZIP_BYTE=20*1024*1024;
  var BINER=/\.(png|jpe?g|gif|webp|bmp|ico|icns|mp3|mp4|m4a|mov|avi|mkv|wav|ogg|zip|jar|aar|apk|aab|so|dex|class|pdf|ttf|otf|woff2?|keystore|jks|bin|exe|dll|o|a|db|sqlite)$/i;
  var FOLDER_ABAIKAN=/(^|\/)(node_modules|\.git|build|\.gradle|\.idea|__pycache__|dist|\.next|venv|\.venv|target|Pods)\//;

  var preset={b:'',g:''};
  try{var tersimpan=JSON.parse(localStorage.getItem(KUNCI)||'{}');if(tersimpan&&typeof tersimpan==='object'){preset.b=tersimpan.b||'';preset.g=tersimpan.g||'';}}catch(e){}
  var proyek=new Map();   // jalur -> isi teks (proyek yang diimpor)
  var dilewati=0;

  function mk(t,css,txt){var e=document.createElement(t);if(css)e.style.cssText=css;if(txt!=null)e.textContent=txt;return e;}
  var BTN='border:1px solid var(--line,#334155);background:var(--raise,#141c33);color:var(--tx,#e9edfb);border-radius:10px;padding:7px 11px;font:600 12px system-ui;cursor:pointer';
  var SEL='border:1px solid var(--line,#334155);background:var(--raise,#141c33);color:var(--tx,#e9edfb);border-radius:10px;padding:6px 8px;font:12px system-ui;max-width:46vw';
  function modeSekarang(){try{return (typeof mode!=='undefined')?mode:'';}catch(e){return '';}}

  // ------------------------------------------------------------------ jalur & penanda

  function bersih(p){
    if(typeof p!=='string')return null;
    var bagian=p.replace(/\\/g,'/').replace(/[\u0000-\u001f]/g,'').split('/'),o=[];
    for(var i=0;i<bagian.length;i++){
      var s=bagian[i].trim();
      if(!s||s==='.')continue;
      if(s==='..')return null;
      o.push(s);
    }
    return o.length?o.join('/'):null;
  }
  function gabungJalur(dir,rel){
    var o=(dir?dir.split('/'):[]).filter(Boolean),b=rel.replace(/^\/+/,'').split('/');
    for(var i=0;i<b.length;i++){
      if(b[i]==='..')o.pop();else if(b[i]&&b[i]!=='.')o.push(b[i]);
    }
    return o.join('/');
  }
  function penanda(files,batas){
    var s='',total=0;
    for(var i=0;i<files.length;i++){
      var blok='=== FILE: '+files[i].p+' ===\n'+files[i].c+'\n=== END FILE ===\n';
      if(batas&&total+blok.length>batas)break;
      s+=blok;total+=blok.length;
    }
    return s;
  }

  // ------------------------------------------------------------------ pembaca ZIP (tanpa pustaka)

  async function bacaZip(u8){
    if(typeof DecompressionStream==='undefined')throw new Error('WebView terlalu lama (butuh pembaruan Android System WebView)');
    var dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength),e=-1;
    for(var i=u8.length-22;i>=Math.max(0,u8.length-22-65535);i--){
      if(dv.getUint32(i,true)===0x06054b50){e=i;break;}
    }
    if(e<0)throw new Error('bukan berkas ZIP yang valid');
    var n=dv.getUint16(e+10,true),off=dv.getUint32(e+16,true);
    if(n===0xffff||off===0xffffffff)throw new Error('ZIP64 tidak didukung');
    var hasil=[],p=off,total=0;
    for(var k=0;k<n;k++){
      if(p+46>u8.length||dv.getUint32(p,true)!==0x02014b50)break;
      var flag=dv.getUint16(p+8,true),met=dv.getUint16(p+10,true),cs=dv.getUint32(p+20,true),us=dv.getUint32(p+24,true);
      var nl=dv.getUint16(p+28,true),el=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),lo=dv.getUint32(p+42,true);
      var nama=new TextDecoder('utf-8').decode(u8.subarray(p+46,p+46+nl));
      p+=46+nl+el+cl;
      if(nama.charAt(nama.length-1)==='/')continue;                 // folder
      if(BINER.test(nama)||FOLDER_ABAIKAN.test(nama)||(flag&1)||us>MAKS_PER*4){hasil.push({p:nama,lewati:true});continue;}
      total+=us;if(total>MAKS_ZIP_BYTE)throw new Error('isi ZIP terlalu besar');
      var ln=dv.getUint16(lo+26,true),le=dv.getUint16(lo+28,true),ds=lo+30+ln+le,data=u8.subarray(ds,ds+cs),isi;
      if(met===0)isi=data;
      else if(met===8){
        isi=new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      }else{hasil.push({p:nama,lewati:true});continue;}
      hasil.push({p:nama,u8:isi});
    }
    return hasil;
  }

  // ------------------------------------------------------------------ menerima berkas dari native

  function base64ke(b64){var bin=atob(b64),a=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);return a;}
  async function ambilBytes(id){
    var bagian=[],total=0;
    for(var i=0;;i++){
      var b64=Berkas.potong(id,i);
      if(!b64)break;
      var a=base64ke(b64);bagian.push(a);total+=a.length;
      if(i%8===7)await new Promise(function(r){setTimeout(r,0);});
    }
    var u8=new Uint8Array(total),pos=0;
    bagian.forEach(function(a){u8.set(a,pos);pos+=a.length;});
    return u8;
  }
  function jumlahKarakter(m){var t=0;m.forEach(function(c){t+=c.length;});return t;}
  function tambahTeks(nama,u8,peta,catat){
    var p=bersih(nama);
    if(!p||BINER.test(p)||FOLDER_ABAIKAN.test(p)){dilewati++;return;}
    var t;
    try{t=new TextDecoder('utf-8',{fatal:true}).decode(u8);}catch(e){dilewati++;return;}
    if(t.indexOf('\u0000')>=0||t.length>MAKS_PER){dilewati++;return;}
    if(!peta.has(p)&&(peta.size>=MAKS_BERKAS||jumlahKarakter(peta)+t.length>MAKS_TOTAL)){catat.batas=true;dilewati++;return;}
    // File dengan nama sama sudah ada: beri tahu pengguna (sama persis diabaikan, beda isi diganti).
    if(peta.has(p)){
      if(peta.get(p)===t){(catat.sama=catat.sama||[]).push(p);return;}
      (catat.ganti=catat.ganti||[]).push(p);
    }
    peta.set(p,t);
  }
  function daftarNama(l){return l.length>3?l.slice(0,3).join(', ')+' dan '+(l.length-3)+' lainnya':l.join(', ');}

  window.nikoBerkasSiap=async function(js){
    var o;try{o=JSON.parse(js);}catch(e){return;}
    if(o.pesan)kabar(o.pesan,'#fbbf24');
    if(!o.berkas||!o.berkas.length)return;
    kabar('Membaca berkas…');
    var baru=new Map(proyek),catat={},galat=[];
    dilewati=0;
    for(var i=0;i<o.berkas.length;i++){
      var b=o.berkas[i];
      try{
        var u8=await ambilBytes(b.id);
        if(/\.zip$/i.test(b.nama)){
          var entri=await bacaZip(u8),paths=entri.map(function(x){return x.p;});
          // ZIP dari GitHub biasanya dibungkus satu folder: buang supaya jalurnya bersih
          var akar=paths.length?paths[0].split('/')[0]:'',serupa=paths.length>0&&paths.every(function(p){return p.indexOf('/')>0&&p.split('/')[0]===akar;});
          entri.forEach(function(x){
            if(x.lewati){dilewati++;return;}
            tambahTeks(serupa?x.p.slice(akar.length+1):x.p,x.u8,baru,catat);
          });
        }else{
          tambahTeks(b.nama,u8,baru,catat);
        }
      }catch(e){galat.push(b.nama+': '+(e&&e.message?e.message:'gagal dibaca'));}
      finally{try{Berkas.lepas(b.id);}catch(z){}}
    }
    proyek=baru;
    perbaruiChip();
    var ringkas='Terbaca '+proyek.size+' berkas teks.';
    if(dilewati)ringkas+=' '+dilewati+' dilewati (biner, terlalu besar, atau folder build).';
    if(catat.batas)ringkas+=' Batas jumlah/ukuran tercapai.';
    if(catat.sama)ringkas+=' ⚠️ Berkas yang sama sudah dilampirkan sebelumnya dan dilewati: '+daftarNama(catat.sama)+'.';
    if(catat.ganti)ringkas+=' ⚠️ Nama berkas sudah ada, isinya diganti dengan versi baru: '+daftarNama(catat.ganti)+'.';
    if(galat.length)ringkas+=' '+galat.join(' ');
    kabar(ringkas,galat.length||catat.batas||catat.sama||catat.ganti?'#fbbf24':'#34d399');
  };

  // ------------------------------------------------------------------ strip di tab Programmer

  var strip,info,chip;
  function kabar(t,w){if(info){info.textContent=t;info.style.color=w||'var(--mut,#7f89aa)';}}
  function perbaruiChip(){
    if(!chip)return;
    chip.textContent='';
    if(!proyek.size){chip.style.display='none';return;}
    chip.style.display='inline-flex';
    chip.appendChild(mk('span',null,'📎 '+proyek.size+' berkas terlampir di setiap pesan'));
    var x=mk('button','border:none;background:none;color:#f87171;font:700 14px system-ui;padding:0 0 0 8px;cursor:pointer','✕');
    x.title='Lepas berkas';
    x.onclick=function(){proyek=new Map();dilewati=0;perbaruiChip();kabar('Berkas dilepas.');};
    chip.appendChild(x);
  }
  function pilihan(daftar,nilai,saat){
    var s=mk('select',SEL);
    daftar.forEach(function(d){var o=document.createElement('option');o.value=d[0];o.textContent=d[1];if(d[0]===nilai)o.selected=true;s.appendChild(o);});
    s.onchange=function(){saat(s.value);try{localStorage.setItem(KUNCI,JSON.stringify(preset));}catch(e){}};
    return s;
  }
  function buatStrip(){
    var tab=document.querySelector('button.mode');
    if(!tab||document.getElementById('nproyek'))return;
    strip=mk('div','display:none;flex-wrap:wrap;gap:6px;align-items:center;margin:8px 16px 0');
    strip.id='nproyek';
    strip.appendChild(pilihan(BAHASA,preset.b,function(v){preset.b=v;}));
    strip.appendChild(pilihan(GAYA,preset.g,function(v){preset.g=v;}));
    var btn=mk('button',BTN,'📎 Berkas');
    btn.title='Lampirkan ZIP proyek atau berkas kode';
    btn.onclick=function(){
      if(typeof Berkas==='undefined'){kabar('Pemilih berkas belum terpasang di aplikasi ini.','#f87171');return;}
      try{Berkas.pilih();}catch(e){kabar('Tidak bisa membuka pemilih berkas.','#f87171');}
    };
    strip.appendChild(btn);
    chip=mk('span','display:none;align-items:center;font:12px system-ui;color:var(--tx,#e9edfb);border:1px solid var(--line,#334155);border-radius:10px;padding:6px 10px');
    strip.appendChild(chip);
    info=mk('div','flex-basis:100%;font:12px system-ui;color:var(--mut,#7f89aa);min-height:0');
    strip.appendChild(info);
    tab.parentElement.insertAdjacentElement('afterend',strip);
    perbaruiChip();tampil();
  }
  function tampil(){if(strip)strip.style.display=modeSekarang()==='Programmer'?'flex':'none';}

  // ------------------------------------------------------------------ gabung hasil AI dengan proyek

  window.nikoZipGabung=function(files){
    if(!proyek.size)return null;
    var peta=new Map(proyek),ubah=0;
    files.forEach(function(f){
      var p=bersih(f.p);if(!p)return;
      if(peta.get(p)!==f.c)ubah++;
      peta.set(p,f.c);
    });
    var out=[];peta.forEach(function(c,p){out.push({p:p,c:c});});
    return {files:out,label:ubah+' diubah, '+out.length+' total'};
  };
  // Setelah ZIP tersimpan, proyek kerja ikut diperbarui supaya permintaan berikutnya memakai versi terbaru.
  window.nikoZipSelesai=function(files){
    if(!proyek.size)return;
    var baru=new Map();
    files.forEach(function(f){var p=bersih(f.p);if(p)baru.set(p,f.c);});
    proyek=baru;perbaruiChip();
  };

  // ------------------------------------------------------------------ pratinjau web

  function rakitHtml(files){
    var peta={};
    files.forEach(function(f){var p=bersih(f.p);if(p)peta[p]=f.c;});
    var utama=files.filter(function(f){return /(^|\/)index\.html?$/i.test(f.p);})[0]||files.filter(function(f){return /\.html?$/i.test(f.p);})[0];
    var dir=bersih(utama.p).indexOf('/')>=0?bersih(utama.p).replace(/\/[^\/]*$/,''):'';
    function cari(href){
      if(/^([a-z][a-z0-9+.-]*:)?\/\//i.test(href)||/^data:/i.test(href))return null;
      var q=gabungJalur(dir,href.split('#')[0].split('?')[0]);
      return Object.prototype.hasOwnProperty.call(peta,q)?peta[q]:null;
    }
    var h=utama.c;
    h=h.replace(/<link\b[^>]*>/gi,function(tag){
      if(!/rel=["']?stylesheet/i.test(tag))return tag;
      var m=/href=["']([^"']+)["']/i.exec(tag);if(!m)return tag;
      var c=cari(m[1]);return c==null?tag:'<style>\n'+c.replace(/<\/style/gi,'<\\/style')+'\n</style>';
    });
    h=h.replace(/<script\b([^>]*?)\bsrc=["']([^"']+)["']([^>]*)>\s*<\/script>/gi,function(tag,a,src){
      var c=cari(src);return c==null?tag:'<script>\n'+c.replace(/<\/script/gi,'<\\/script')+'\n<\/script>';
    });
    if(!/name=["']viewport["']/i.test(h)){
      var meta='<meta name="viewport" content="width=device-width,initial-scale=1">';
      h=/<head[^>]*>/i.test(h)?h.replace(/<head[^>]*>/i,function(m){return m+meta;}):meta+h;
    }
    return h;
  }

  window.nikoZipTambahan=function(bar,files,pesan){
    var punyaHtml=files.some(function(f){return /\.html?$/i.test(f.p);});
    if(!punyaHtml)return;
    var jalan=mk('button',BTN,'▶ Jalankan');
    var galat=mk('button',BTN,'🐞 Kirim galat ke AI');
    jalan.onclick=function(){
      if(typeof Jendela==='undefined'){pesan('Fitur pratinjau belum terpasang di aplikasi ini.','#f87171');return;}
      var r;try{r=Jendela.bukaHtml(rakitHtml(files),'Pratinjau');}catch(e){r='gagal';}
      if(r==='ok')pesan('Pratinjau dibuka di jendela mengambang. Kalau ada yang error, tekan 🐞.','#34d399');
      else if(r==='izin')pesan('Izin "Tampil di atas aplikasi lain" belum aktif (Pengaturan → Jendela Mengambang).','#fbbf24');
      else if(r==='besar')pesan('Kodenya terlalu besar untuk pratinjau.','#f87171');
      else pesan('Gagal membuka pratinjau.','#f87171');
    };
    galat.onclick=function(){
      var g=[];try{g=JSON.parse(Jendela.galatPratinjau());}catch(e){}
      if(!g.length){pesan('Belum ada galat tercatat. Jalankan dulu, coba fiturnya di jendela pratinjau, lalu tekan lagi.','#fbbf24');return;}
      if(typeof kirim!=='function'){pesan('Tidak bisa mengirim ke AI dari sini.','#f87171');return;}
      pesan('Galat dikirim ke AI…');
      kirim('Saat dijalankan, kode tadi menghasilkan galat berikut. Tolong perbaiki dan tulis ulang berkas yang berubah:\n'
        +g.join('\n')+'\n\nKode yang dijalankan:\n'+penanda(files,60000));
    };
    bar.insertBefore(galat,bar.children[1]||null);
    bar.insertBefore(jalan,bar.children[1]||null);
  };

  // ------------------------------------------------------------------ prompt: preset + lampiran

  window.addEventListener('load',function(){
    var awalan=window.__awalan;
    if(typeof awalan==='function'){
      window.__awalan=function(){
        var r=awalan.apply(this,arguments);
        if(modeSekarang()!=='Programmer')return r;
        var t='';
        if(preset.b)t+='bahasa atau teknologi yang dipakai: '+preset.b+'. ';
        if(preset.g)t+='gaya kode: '+preset.g+'. ';
        return t?r+'[Preferensi pengguna: '+t+'Ikuti kecuali pengguna meminta yang lain.] ':r;
      };
    }
    var minta=window.mintaJawaban;
    if(typeof minta==='function'){
      window.mintaJawaban=function(){
        var args=Array.prototype.slice.call(arguments);
        if(modeSekarang()==='Programmer'&&proyek.size){
          var daftar=[];proyek.forEach(function(c,p){daftar.push({p:p,c:c});});
          args[0]='[BERKAS PROYEK DARI PENGGUNA ('+daftar.length+' berkas), masing-masing dibatasi penanda === FILE: jalur === dan === END FILE ===. '
            +'Kalau diminta mengubah proyek, tulis ulang HANYA berkas yang berubah dengan penanda yang sama dan isi LENGKAP; berkas yang tidak berubah jangan ditulis ulang.]\n'
            +penanda(daftar)+'[AKHIR BERKAS PROYEK]\n\n'+(args[0]||'');
        }
        return minta.apply(this,args);
      };
    }
    buatStrip();
  });
  // Strip hanya tampil di tab Programmer: periksa setiap kali ada ketukan (mode diganti oleh klik tab)
  document.addEventListener('click',function(){setTimeout(tampil,0);},true);
  window.nikoProyekUji={bacaZip:bacaZip,rakitHtml:rakitHtml,bersih:bersih};
})();
