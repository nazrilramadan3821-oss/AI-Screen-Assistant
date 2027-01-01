// Pengumuman dari admin: muncul sekali per pengumuman, lalu diingat per HP.
(function(){
  var KUNCI='niko-umum-lihat';
  function lihat(){try{return localStorage.getItem(KUNCI)||''}catch(e){return ''}}
  function simpan(id){try{localStorage.setItem(KUNCI,id)}catch(e){}}
  function tampil(a){
    if(document.getElementById('umumKartu'))return;
    var st=document.createElement('style');
    st.textContent='#umumKartu{position:fixed;inset:0;z-index:99998;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(0,0,0,.55)}'+
      '#umumKartu .u{max-width:340px;width:100%;background:#141a2c;color:#eaf0ff;border:1px solid #2f4fa3;border-radius:18px;padding:20px;box-shadow:0 10px 40px rgba(0,0,0,.5)}'+
      '#umumKartu h3{margin:0 0 8px;font-size:17px}#umumKartu p{margin:0 0 16px;font-size:14px;line-height:1.5;white-space:pre-wrap;color:#c9d4f0}'+
      '#umumKartu button{width:100%;padding:11px;border:0;border-radius:12px;background:#3b6bff;color:#fff;font:600 15px system-ui}';
    document.head.appendChild(st);
    var k=document.createElement('div');k.id='umumKartu';k.setAttribute('role','dialog');k.setAttribute('aria-modal','true');
    var u=document.createElement('div');u.className='u';
    var h=document.createElement('h3');h.textContent='📢 '+(a.judul||'Pengumuman');
    var p=document.createElement('p');p.textContent=a.teks||'';
    var b=document.createElement('button');b.textContent='Oke, mengerti';
    b.onclick=function(){simpan(a.id);k.remove();st.remove()};
    u.appendChild(h);u.appendChild(p);u.appendChild(b);k.appendChild(u);document.body.appendChild(k);
  }
  function tolak(){try{return localStorage.getItem('niko-versi-tolak')||''}catch(e){return ''}}
  function tampilVersi(v){
    if(document.getElementById('umumKartu'))return;
    var st=document.createElement('style');
    st.textContent='#umumKartu{position:fixed;inset:0;z-index:99998;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(0,0,0,.55)}'+
      '#umumKartu .u{max-width:340px;width:100%;background:#141a2c;color:#eaf0ff;border:1px solid #2f4fa3;border-radius:18px;padding:20px}'+
      '#umumKartu h3{margin:0 0 8px;font-size:17px}#umumKartu p{margin:0 0 14px;font-size:14px;line-height:1.5;white-space:pre-wrap;color:#c9d4f0}'+
      '#umumKartu button{width:100%;padding:11px;border:0;border-radius:12px;background:#3b6bff;color:#fff;font:600 15px system-ui;margin-top:6px}#umumKartu button.n{background:#26304d}';
    document.head.appendChild(st);
    var k=document.createElement('div');k.id='umumKartu';k.setAttribute('role','dialog');k.setAttribute('aria-modal','true');
    var u=document.createElement('div');u.className='u';
    var h=document.createElement('h3');h.textContent=v.judul||'⬆️ Versi baru '+(v.nama||'')+' tersedia';
    var p=document.createElement('p');p.textContent=(v.catatan||'Ada perbaikan dan fitur baru.')+(v.wajib?'\n\nPembaruan ini wajib.':'');
    var b=document.createElement('button');b.textContent=v.tombol||'Perbarui sekarang';
    // APK dari GitHub diunduh dan dipasang dari dalam aplikasi; tautan lain dibuka di luar.
    var link=v.url;
    b.onclick=function(){
      try{
        if(v.bangun&&!link){
          b.disabled=true;p.textContent='⏳ Menyiapkan... Biarkan aplikasi terbuka.';
          window.__apkStatus=function(x){
            p.textContent=(x.galat?'❌ ':'⏳ ')+x.teks+(x.persen>0?' ('+x.persen+'%)':'');
            if(x.galat)b.disabled=false;
            else if(x.selesai&&x.link){link=x.link;b.disabled=false;b.textContent='Pasang';b.onclick()}
          };
          Android.buatApkEpicrest();return;
        }
        if(!Android.pasangApk||link.indexOf('https://github.com/')!==0||!/\.apk$/.test(link)){Android.bukaUnduhan(link);return}
        window.__apkUnduh=function(x){p.textContent=(x.galat?'❌ ':'⬇ ')+x.teks+(x.persen>0?' ('+x.persen+'%)':'');if(x.galat)b.disabled=false};
        var ok=Android.pasangApk(link);
        if(ok==='mulai'){b.disabled=true;p.textContent='⬇ Mengunduh pembaruan... Setelah selesai, ketuk "Instal".'}
        else if(ok==='izin')p.textContent='Aktifkan "Izinkan dari sumber ini", kembali ke sini, lalu ketuk Perbarui lagi.';
        else Android.bukaUnduhan(link);
      }catch(e){}
    };
    u.appendChild(h);u.appendChild(p);u.appendChild(b);
    if(!v.wajib){var n=document.createElement('button');n.className='n';n.textContent='Nanti saja';
      n.onclick=function(){try{if(v.kode)localStorage.setItem('niko-versi-tolak',String(v.kode))}catch(e){}k.remove();st.remove()};u.appendChild(n)}
    k.appendChild(u);document.body.appendChild(k);
  }
  function cek(){
    if(!window.Android||!Android.mintaPengumuman||!window.__cb)return;
    var id='umum'+Date.now();
    window.__cb[id]=function(t){
      try{var j=JSON.parse(t)||{};var v=j.versi;var ada=false;try{ada=v&&v.url&&/^https:\/\//.test(v.url)&&v.kode>(Android.kodeVersi?Android.kodeVersi():1e9)&&(v.wajib||String(v.kode)!==tolak())}catch(e){}
        if(ada)tampilVersi(v);else{var a=j.pengumuman;if(a&&a.id&&a.teks&&a.id!==lihat())tampil(a)}}catch(e){}
    };
    try{Android.mintaPengumuman(id)}catch(e){delete window.__cb[id]}
  }
  // APK game EPICREST dari Galeri (paket niko.g2a575cc21e): menimpa game yang sudah ada, terpisah dari asisten.
  var tombolGame=document.getElementById('mEpicrest');
  if(tombolGame)tombolGame.addEventListener('click',function(){
    document.getElementById('sheet').hidden=true;
    tampilVersi({judul:'⬆️ Perbarui game EPICREST',tombol:'Perbarui sekarang',bangun:true,
      catatan:'Mengambil game terbaru, membangun APK (sekitar 3-6 menit), lalu membuka pemasang Android.'});
  });
  window.NikoPengumuman={cek:cek,tampil:tampil};
  setTimeout(cek,4000);
  document.addEventListener('visibilitychange',function(){if(!document.hidden)setTimeout(cek,800)});
})();
