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
  function cek(){
    if(!window.Android||!Android.mintaPengumuman||!window.__cb)return;
    var id='umum'+Date.now();
    window.__cb[id]=function(t){
      try{var a=(JSON.parse(t)||{}).pengumuman;if(a&&a.id&&a.teks&&a.id!==lihat())tampil(a)}catch(e){}
    };
    try{Android.mintaPengumuman(id)}catch(e){delete window.__cb[id]}
  }
  window.NikoPengumuman={cek:cek,tampil:tampil};
  setTimeout(cek,4000);
  document.addEventListener('visibilitychange',function(){if(!document.hidden)setTimeout(cek,800)});
})();
