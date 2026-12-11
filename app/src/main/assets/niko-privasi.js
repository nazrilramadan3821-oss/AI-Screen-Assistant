/* Panel Mode Privasi: pilih aplikasi yang TIDAK boleh dibaca AI.
 * Memakai Android.privasiDaftar() dan Android.privasiSet() dari MainActivity. */
(function(){
  var GAYA='display:block;width:100%;text-align:left;margin:6px 0;background:#1e293b;color:#e2e8f0;border:1px solid #334155;border-radius:12px;padding:12px;font:15px system-ui';
  window.nikoPrivasiPanel=function(){
    var ov=document.getElementById('privasiPanel');
    if(!ov){
      ov=document.createElement('div');ov.id='privasiPanel';
      ov.style.cssText='position:fixed;inset:0;z-index:60;background:rgba(0,0,0,.6);display:flex;align-items:flex-end;justify-content:center';
      ov.onclick=function(e){if(e.target===ov)ov.style.display='none';};
      var box=document.createElement('div');box.id='privasiBox';
      box.style.cssText='width:100%;max-width:520px;max-height:88%;overflow:auto;background:#0f172a;color:#e2e8f0;border-radius:20px 20px 0 0;padding:18px;font:15px system-ui;box-sizing:border-box';
      ov.appendChild(box);document.body.appendChild(ov);
    }
    ov.style.display='flex';
    var box=document.getElementById('privasiBox');box.textContent='';
    var h=document.createElement('h3');h.textContent='Mode Privasi';h.style.margin='0 0 4px';box.appendChild(h);
    var p=document.createElement('div');p.style.cssText='color:#94a3b8;font-size:13px;margin-bottom:10px';
    p.textContent='Aplikasi yang diaktifkan di bawah tidak akan dibaca atau ditangkap layarnya oleh AI.';box.appendChild(p);
    var cari=document.createElement('input');cari.placeholder='Cari aplikasi…';
    cari.style.cssText='width:100%;box-sizing:border-box;padding:11px;border-radius:12px;border:1px solid #334155;background:#1e293b;color:#e2e8f0;font:15px system-ui;margin-bottom:8px';
    box.appendChild(cari);
    var daftar=[];try{daftar=JSON.parse(Android.privasiDaftar());}catch(e){}
    var list=document.createElement('div');box.appendChild(list);
    if(!daftar.length){var k=document.createElement('div');k.textContent='Daftar aplikasi tidak tersedia.';k.style.color='#94a3b8';list.appendChild(k);}
    var baris=[];
    daftar.forEach(function(a){
      var b=document.createElement('button');b.style.cssText=GAYA+';display:flex;justify-content:space-between;align-items:center;gap:10px';
      var n=document.createElement('span');n.textContent=a.n;
      var st=document.createElement('span');st.style.cssText='font-weight:700;font-size:13px';
      function tampil(){st.textContent=a.b?'🔒 Dilindungi':'Dibaca AI';st.style.color=a.b?'#34d399':'#94a3b8';}
      tampil();
      b.onclick=function(){a.b=!a.b;try{Android.privasiSet(a.p,a.b);}catch(e){}tampil();};
      b.appendChild(n);b.appendChild(st);list.appendChild(b);baris.push([a.n.toLowerCase(),b]);
    });
    cari.oninput=function(){var q=cari.value.toLowerCase();baris.forEach(function(r){r[1].style.display=r[0].indexOf(q)<0?'none':'flex';});};
    var t=document.createElement('button');t.textContent='Tutup';t.style.cssText=GAYA+';text-align:center;margin-top:12px';
    t.onclick=function(){ov.style.display='none';};box.appendChild(t);
  };
})();
