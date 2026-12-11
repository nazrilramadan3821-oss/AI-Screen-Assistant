/* Panel Jendela Mengambang: buka aplikasi atau situs sebagai jendela kecil di atas layar.
 * Memakai objek Jendela dari FloatingBridge (status, mintaIzinOverlay, bukaWeb,
 * daftarAplikasi, bukaAplikasi, tutupSemua). Gaya mengikuti niko-privasi.js. */
(function(){
  var GAYA='display:block;width:100%;text-align:left;margin:6px 0;background:#1e293b;color:#e2e8f0;border:1px solid #334155;border-radius:12px;padding:12px;font:15px system-ui';
  var PRESET=[
    {n:'WhatsApp Web',u:'https://web.whatsapp.com/',d:true,i:'💬'},
    {n:'Telegram Web',u:'https://web.telegram.org/k/',d:false,i:'✈️'},
    {n:'YouTube',u:'https://m.youtube.com/',d:false,i:'▶️'},
    {n:'Google',u:'https://www.google.com/',d:false,i:'🔎'}
  ];

  function el(t,css,txt){var e=document.createElement(t);if(css)e.style.cssText=css;if(txt!=null)e.textContent=txt;return e;}
  function ada(){return typeof Jendela!=='undefined';}
  function status(){var s={};try{s=JSON.parse(Jendela.status());}catch(e){}return s;}

  window.nikoJendelaPanel=function(){
    var ov=document.getElementById('jendelaPanel');
    if(!ov){
      ov=el('div','position:fixed;inset:0;z-index:60;background:rgba(0,0,0,.6);display:flex;align-items:flex-end;justify-content:center');
      ov.id='jendelaPanel';
      ov.onclick=function(e){if(e.target===ov)ov.style.display='none';};
      var b=el('div','width:100%;max-width:520px;max-height:88%;overflow:auto;background:#0f172a;color:#e2e8f0;border-radius:20px 20px 0 0;padding:18px;font:15px system-ui;box-sizing:border-box');
      b.id='jendelaBox';ov.appendChild(b);document.body.appendChild(ov);
    }
    ov.style.display='flex';
    var box=document.getElementById('jendelaBox');box.textContent='';

    box.appendChild(el('h3','margin:0 0 4px','Jendela Mengambang'));
    box.appendChild(el('div','color:#94a3b8;font-size:13px;margin-bottom:10px',
      'Buka aplikasi atau situs sebagai jendela kecil yang bisa digeser, diubah ukurannya, dan dikecilkan.'));

    if(!ada()){
      box.appendChild(el('div','color:#fbbf24','Fitur ini belum terpasang di aplikasi (objek Jendela tidak ditemukan).'));
      tombolTutup(box,ov);return;
    }

    var st=status();
    var info=el('div','min-height:18px;margin:8px 0;font-size:13px;color:#94a3b8');
    function kabar(t,warna){info.textContent=t;info.style.color=warna||'#94a3b8';}

    /* --- izin --- */
    if(!st.overlay){
      var iz=el('button',GAYA+';border-color:#fbbf24;color:#fbbf24','⚠️ Beri izin "Tampil di atas aplikasi lain" dulu');
      iz.onclick=function(){try{Jendela.mintaIzinOverlay();}catch(e){}kabar('Aktifkan izinnya, lalu kembali ke sini dan buka panel ini lagi.','#fbbf24');};
      box.appendChild(iz);
    }

    /* --- jendela web --- */
    box.appendChild(el('div','font-weight:700;margin:14px 0 2px','Jendela web'));
    box.appendChild(el('div','color:#94a3b8;font-size:12px','Berjalan di semua perangkat. Situs berjalan sebagai halaman web, bukan aplikasinya.'));
    PRESET.forEach(function(p){
      var b=el('button',GAYA,p.i+'  '+p.n);
      b.onclick=function(){bukaWeb(p.u,p.n,p.d);};
      box.appendChild(b);
    });
    var row=el('div','display:flex;gap:8px;margin:6px 0');
    var url=el('input','flex:1;min-width:0;box-sizing:border-box;padding:11px;border-radius:12px;border:1px solid #334155;background:#1e293b;color:#e2e8f0;font:15px system-ui');
    url.placeholder='Alamat situs, mis. situs-saya.com';url.type='url';url.setAttribute('autocapitalize','none');
    var go=el('button',GAYA+';width:auto;margin:0;text-align:center;background:#3b82f6;border-color:#3b82f6;color:#fff;font-weight:700','Buka');
    go.onclick=function(){var v=url.value.trim();if(!v){kabar('Isi alamat situsnya dulu.','#fbbf24');return;}bukaWeb(v,'',cekDesk.checked);};
    row.appendChild(url);row.appendChild(go);box.appendChild(row);
    var lab=el('label','display:flex;align-items:center;gap:8px;font-size:13px;color:#94a3b8;margin-bottom:4px');
    var cekDesk=el('input');cekDesk.type='checkbox';
    lab.appendChild(cekDesk);lab.appendChild(document.createTextNode('Tampilan desktop (untuk situs yang menolak ponsel)'));
    box.appendChild(lab);

    function bukaWeb(u,judul,desk){
      var h='';try{h=Jendela.bukaWeb(u,judul,!!desk);}catch(e){h='gagal';}
      if(h==='ok'){kabar('Jendela dibuka. Geser bilah judulnya untuk memindahkan.','#34d399');ov.style.display='none';}
      else if(h==='izin')kabar('Izin "Tampil di atas aplikasi lain" belum diberikan.','#fbbf24');
      else if(h==='url')kabar('Alamat tidak valid.','#f87171');
      else kabar('Gagal membuka jendela.','#f87171');
    }

    /* --- aplikasi terpasang --- */
    box.appendChild(el('div','font-weight:700;margin:16px 0 2px','Aplikasi terpasang'));
    box.appendChild(el('div','color:#94a3b8;font-size:12px',
      st.freeform
        ? 'Perangkat ini mendukung jendela freeform: aplikasi akan muncul sebagai jendela kecil.'
        : 'Perangkat ini belum mendukung jendela freeform, jadi aplikasi akan terbuka layar penuh (atau di sisi layar terpisah kalau mode layar terpisah sedang aktif). Untuk jendela kecil sungguhan, pakai Jendela web di atas.'));
    box.appendChild(info);
    var cari=el('input','width:100%;box-sizing:border-box;padding:11px;border-radius:12px;border:1px solid #334155;background:#1e293b;color:#e2e8f0;font:15px system-ui;margin:4px 0 8px');
    cari.placeholder='Cari aplikasi…';box.appendChild(cari);
    var daftar=[];try{daftar=JSON.parse(Jendela.daftarAplikasi());}catch(e){}
    var list=el('div');box.appendChild(list);
    if(!daftar.length)list.appendChild(el('div','color:#94a3b8','Daftar aplikasi tidak tersedia.'));
    var baris=[];
    daftar.forEach(function(a){
      var b=el('button',GAYA,a.n);
      b.onclick=function(){
        var h='';try{h=Jendela.bukaAplikasi(a.p);}catch(e){h='gagal';}
        if(h==='mengambang'){kabar(a.n+' dibuka sebagai jendela mengambang.','#34d399');ov.style.display='none';}
        else if(h==='penuh'){kabar(a.n+' dibuka layar penuh (perangkat tidak mendukung jendela freeform).','#fbbf24');ov.style.display='none';}
        else kabar(a.n+' tidak bisa dibuka.','#f87171');
      };
      list.appendChild(b);baris.push([a.n.toLowerCase(),b]);
    });
    cari.oninput=function(){var q=cari.value.toLowerCase();baris.forEach(function(r){r[1].style.display=r[0].indexOf(q)<0?'none':'block';});};

    /* --- tutup semua --- */
    if(st.jumlah>0){
      var ts=el('button',GAYA+';border-color:#f87171;color:#f87171;text-align:center;margin-top:12px','Tutup semua jendela web ('+st.jumlah+')');
      ts.onclick=function(){try{Jendela.tutupSemua();}catch(e){}ts.style.display='none';kabar('Semua jendela web ditutup.','#34d399');};
      box.appendChild(ts);
    }
    tombolTutup(box,ov);
  };

  function tombolTutup(box,ov){
    var t=el('button',GAYA+';text-align:center;margin-top:12px','Tutup');
    t.onclick=function(){ov.style.display='none';};box.appendChild(t);
  }
})();
