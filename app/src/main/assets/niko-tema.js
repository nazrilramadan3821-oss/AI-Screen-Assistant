/* Tema & latar kustom NIKO.
 * Tema bawaan: Gelap, Terang (tetap diurus index.html).
 * Tema baru: Hutan, Laut, Senja, Sakura, Antariksa, Kustom.
 * Dipanggil dari apply() di index.html:  nikoTema(cfg)
 * Panel pengaturan:                      nikoTemaPanel()
 */
(function(){
  var TEMA={
    hutan:{n:'Hutan',ink:'#06140e',panel:'rgba(14,42,30,.72)',raise:'#17382b',line:'rgba(130,210,160,.2)',tx:'#e8f5ec',mut:'#93bba4',a:'#34d399',b:'#a3e635',
      bg:'linear-gradient(180deg,#05100c 0%,#0b2a1e 55%,#134b33 100%)',pre:'linear-gradient(135deg,#0b2a1e,#134b33)'},
    laut:{n:'Laut',ink:'#051627',panel:'rgba(10,44,72,.7)',raise:'#0f3a5e',line:'rgba(130,205,245,.22)',tx:'#e8f7ff',mut:'#8fbad2',a:'#22d3ee',b:'#3b82f6',
      bg:'linear-gradient(180deg,#041322 0%,#08365a 60%,#0b5c86 100%)',pre:'linear-gradient(135deg,#08365a,#0b5c86)'},
    senja:{n:'Senja',ink:'#1b1030',panel:'rgba(56,30,74,.68)',raise:'#3d2454',line:'rgba(255,175,125,.24)',tx:'#fff2e8',mut:'#d6adbb',a:'#fb923c',b:'#f43f5e',
      bg:'linear-gradient(180deg,#1b1030 0%,#5b2a6b 45%,#e8646a 82%,#ffb36b 100%)',pre:'linear-gradient(135deg,#5b2a6b,#ff9a62)'},
    sakura:{n:'Sakura',ink:'#fff3f7',panel:'rgba(255,255,255,.72)',raise:'#ffe4ed',line:'rgba(236,120,165,.28)',tx:'#3b1727',mut:'#9a6279',a:'#ec4899',b:'#f97316',light:1,
      bg:'linear-gradient(180deg,#fff7fa 0%,#ffe1ec 60%,#ffc9db 100%)',pre:'linear-gradient(135deg,#fff0f5,#ffc0d6)'},
    antariksa:{n:'Antariksa',ink:'#04030d',panel:'rgba(22,18,56,.72)',raise:'#1c1744',line:'rgba(155,145,255,.24)',tx:'#eeebff',mut:'#9c98cb',a:'#818cf8',b:'#e879f9',
      bg:'radial-gradient(80% 50% at 80% 0%,rgba(129,140,248,.28),transparent 70%),linear-gradient(180deg,#04030d,#0c0a2a)',pre:'linear-gradient(135deg,#0c0a2a,#3b2d8f)'}
  };
  var KUNCI_BAWAAN={gelap:1,terang:1};
  var VARS=['--ink','--panel','--raise','--line','--tx','--mut'];

  function kunci(nama){return String(nama||'').toLowerCase();}
  function lum(hex){
    var m=/^#?([0-9a-f]{6})$/i.exec(hex||'');if(!m)return 0;
    var n=parseInt(m[1],16),r=(n>>16)&255,g=(n>>8)&255,b=n&255;
    return (0.299*r+0.587*g+0.114*b)/255;
  }
  function kustomDef(c){
    c=c||{};var ink=c.ink||'#10202f',a=c.a||'#38bdf8',b=c.b||'#a78bfa',terang=lum(ink)>0.6;
    var tx=terang?'#1a2230':'#eef3fb';
    return {n:'Kustom',ink:ink,
      panel:'color-mix(in srgb,'+ink+' 78%,'+(terang?'#ffffff':'#ffffff')+' '+(terang?'0%':'12%')+')',
      raise:'color-mix(in srgb,'+ink+' 80%,'+(terang?'#000000':'#ffffff')+' '+(terang?'8%':'18%')+')',
      line:'color-mix(in srgb,'+tx+' 18%,transparent)',tx:tx,
      mut:'color-mix(in srgb,'+tx+' 60%,'+ink+')',a:a,b:b,light:terang,
      bg:c.foto?('linear-gradient(180deg,rgba(0,0,0,'+(terang?'.12':'.45')+'),rgba(0,0,0,'+(terang?'.2':'.62')+')),url('+c.foto+') center/cover no-repeat fixed'):ink,
      foto:!!c.foto};
  }

  // ---------- Gaya latar & partikel ----------
  function pasangGaya(){
    if(document.getElementById('stTema'))return;
    var s=document.createElement('style');s.id='stTema';
    s.textContent=[
    '#latarTema{position:fixed;inset:0;z-index:-1;overflow:hidden;pointer-events:none}',
    'html[data-kt] .dock{background:color-mix(in srgb,var(--ink) 38%,transparent)!important;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}',
    '#latarTema .lp{position:absolute;opacity:0;will-change:transform,opacity}',
    '#latarTema .lapis{position:absolute;left:0;right:0;bottom:0;background-repeat:repeat-x;background-position:bottom left}',
    /* hutan */
    '.t-hutan .p1{height:34%;background-size:auto 100%;opacity:.55;filter:brightness(.7)}',
    '.t-hutan .p2{height:24%;background-size:auto 100%;opacity:.9}',
    '.t-hutan .lp{width:5px;height:5px;border-radius:50%;background:#d9f99d;box-shadow:0 0 10px 3px rgba(190,242,100,.75);animation:tFly var(--d) ease-in-out infinite;animation-delay:var(--w)}',
    '@keyframes tFly{0%{opacity:0;transform:translate(0,0)}25%{opacity:1}50%{opacity:.4;transform:translate(var(--x),-40px)}75%{opacity:1}100%{opacity:0;transform:translate(calc(var(--x)*-1),-90px)}}',
    /* laut */
    '.t-laut .g1,.t-laut .g2,.t-laut .g3{height:22%;background-size:900px 100%;animation:tGel var(--d) linear infinite}',
    '.t-laut .g1{opacity:.35;--d:16s}.t-laut .g2{opacity:.5;height:17%;--d:11s;animation-direction:reverse}.t-laut .g3{opacity:.8;height:11%;--d:7s}',
    '@keyframes tGel{to{background-position-x:900px}}',
    '.t-laut .lp{width:10px;height:10px;border-radius:50%;border:1.5px solid rgba(190,240,255,.7);animation:tGel2 var(--d) ease-in infinite;animation-delay:var(--w);bottom:-20px}',
    '@keyframes tGel2{0%{opacity:0;transform:translate(0,0)}15%{opacity:.9}100%{opacity:0;transform:translate(var(--x),-75vh)}}',
    /* senja */
    '.t-senja .mat{position:absolute;left:50%;bottom:9%;width:170px;height:170px;margin-left:-85px;border-radius:50%;background:radial-gradient(circle,#fff3c4 0%,#ffc36b 45%,rgba(255,150,90,0) 72%);animation:tDenyut 6s ease-in-out infinite}',
    '@keyframes tDenyut{50%{transform:scale(1.08);opacity:.9}}',
    '.t-senja .g1{height:30%;background-size:auto 100%;opacity:.8;filter:brightness(.5) hue-rotate(-20deg)}',
    '.t-senja .g2{height:19%;background-size:auto 100%;filter:brightness(.28)}',
    '.t-senja .lp{width:18px;height:8px;border-top:2px solid rgba(40,10,40,.7);border-radius:50%;animation:tTerbang var(--d) linear infinite;animation-delay:var(--w);top:var(--y)}',
    '@keyframes tTerbang{0%{opacity:0;transform:translateX(-30px)}10%{opacity:.8}90%{opacity:.8}100%{opacity:0;transform:translateX(110vw)}}',
    /* sakura */
    '.t-sakura .lp{width:12px;height:9px;border-radius:80% 0 80% 0;background:linear-gradient(135deg,#ffc2d6,#ff8fb4);top:-20px;animation:tJatuh var(--d) linear infinite;animation-delay:var(--w)}',
    '@keyframes tJatuh{0%{opacity:0;transform:translate(0,0) rotate(0)}10%{opacity:.95}100%{opacity:.2;transform:translate(var(--x),105vh) rotate(540deg)}}',
    '.t-sakura .g1{height:26%;background-size:auto 100%;opacity:.55}',
    /* antariksa */
    '.t-antariksa .lp{width:2px;height:2px;border-radius:50%;background:#fff;box-shadow:0 0 6px 1px rgba(255,255,255,.8);animation:tKedip var(--d) ease-in-out infinite;animation-delay:var(--w);top:var(--y);left:var(--l)}',
    '@keyframes tKedip{0%,100%{opacity:.15}50%{opacity:1}}',
    '.t-antariksa .pl{position:absolute;right:-60px;bottom:14%;width:220px;height:220px;border-radius:50%;background:radial-gradient(circle at 30% 30%,#a5b4fc,#4338ca 55%,#1e1b4b 100%);box-shadow:0 0 60px rgba(129,140,248,.45);animation:tMelayang 14s ease-in-out infinite}',
    '@keyframes tMelayang{50%{transform:translateY(-14px)}}',
    '@media (prefers-reduced-motion:reduce){#latarTema *{animation:none!important}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  function uri(svg){return 'url("data:image/svg+xml,'+encodeURIComponent(svg)+'")';}
  function siluetPohon(warna){
    var p='',x=0,t=[70,100,55,85,120,60,95,75],i;
    for(i=0;i<8;i++){var w=60+(i%3)*14,h=t[i],c=x+w/2;
      p+='<polygon points="'+x+',140 '+c+','+(140-h)+' '+(x+w)+',140" fill="'+warna+'"/>';
      p+='<polygon points="'+(x+8)+',140 '+c+','+(140-h*1.18)+' '+(x+w-8)+',140" fill="'+warna+'"/>';
      x+=w-12;}
    return uri('<svg xmlns="http://www.w3.org/2000/svg" width="'+x+'" height="140" viewBox="0 0 '+x+' 140" preserveAspectRatio="none">'+p+'</svg>');
  }
  function siluetGunung(warna){
    return uri('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="140" viewBox="0 0 600 140" preserveAspectRatio="none"><path d="M0 140 L0 90 L70 40 L130 95 L210 20 L290 100 L370 50 L450 105 L520 45 L600 90 L600 140Z" fill="'+warna+'"/></svg>');
  }
  function gelombang(warna){
    return uri('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="100" viewBox="0 0 900 100" preserveAspectRatio="none"><path d="M0 50 Q112 0 225 50 T450 50 T675 50 T900 50 V100 H0Z" fill="'+warna+'"/></svg>');
  }

  function lapis(kls,bg){var d=document.createElement('div');d.className='lapis '+kls;if(bg)d.style.backgroundImage=bg;return d;}
  function partikel(induk,n,fn){
    for(var i=0;i<n;i++){var p=document.createElement('i');p.className='lp';
      fn(p,i);induk.appendChild(p);}
  }
  function acak(a,b){return a+Math.random()*(b-a);}

  function bangunLatar(id,efek){
    var el=document.getElementById('latarTema');
    if(!el){el=document.createElement('div');el.id='latarTema';document.body.insertBefore(el,document.body.firstChild);}
    el.className='t-'+id;el.innerHTML='';
    if(id==='hutan'){
      el.appendChild(lapis('p1',siluetPohon('#0a2c1e')));el.appendChild(lapis('p2',siluetPohon('#04140d')));
      if(efek)partikel(el,16,function(p){p.style.left=acak(3,97)+'%';p.style.top=acak(35,90)+'%';
        p.style.setProperty('--d',acak(5,10)+'s');p.style.setProperty('--w',acak(0,8)+'s');p.style.setProperty('--x',acak(-30,30)+'px');});
    }else if(id==='laut'){
      el.appendChild(lapis('g1',gelombang('#38bdf8')));el.appendChild(lapis('g2',gelombang('#0ea5e9')));el.appendChild(lapis('g3',gelombang('#075985')));
      if(efek)partikel(el,12,function(p){p.style.left=acak(3,97)+'%';var s=acak(6,14);p.style.width=p.style.height=s+'px';
        p.style.setProperty('--d',acak(7,13)+'s');p.style.setProperty('--w',acak(0,9)+'s');p.style.setProperty('--x',acak(-25,25)+'px');});
    }else if(id==='senja'){
      var m=document.createElement('div');m.className='mat';el.appendChild(m);
      el.appendChild(lapis('g1',siluetGunung('#3b1d52')));el.appendChild(lapis('g2',siluetGunung('#1a0d2a')));
      if(efek)partikel(el,4,function(p){p.style.setProperty('--y',acak(10,40)+'%');p.style.left='0';
        p.style.setProperty('--d',acak(14,24)+'s');p.style.setProperty('--w',acak(0,12)+'s');});
    }else if(id==='sakura'){
      el.appendChild(lapis('g1',siluetPohon('#ffb3cc')));
      if(efek)partikel(el,16,function(p){p.style.left=acak(0,100)+'%';
        p.style.setProperty('--d',acak(9,16)+'s');p.style.setProperty('--w',acak(0,12)+'s');p.style.setProperty('--x',acak(-70,70)+'px');});
    }else if(id==='antariksa'){
      var pl=document.createElement('div');pl.className='pl';el.appendChild(pl);
      partikel(el,efek?40:20,function(p){p.style.setProperty('--y',acak(0,95)+'%');p.style.setProperty('--l',acak(0,100)+'%');
        p.style.setProperty('--d',acak(2.5,6)+'s');p.style.setProperty('--w',acak(0,6)+'s');
        if(!efek){p.style.animation='none';p.style.opacity=.7;}});
    }
  }

  // ---------- Terapkan ----------
  function bersihkan(){
    var r=document.documentElement;
    VARS.forEach(function(v){r.style.removeProperty(v);});
    document.body.style.background='';
    delete r.dataset.kt;r.style.colorScheme='';
    var el=document.getElementById('latarTema');if(el)el.remove();
  }

  window.nikoTema=function(cfg){
    try{
      pasangGaya();
      var k=kunci(cfg.tema),r=document.documentElement;
      if(KUNCI_BAWAAN[k]||(!TEMA[k]&&k!=='kustom')){bersihkan();return;}
      var t=(k==='kustom')?kustomDef(cfg.kustom):TEMA[k];
      r.dataset.tema=t.light?'terang':'gelap';r.dataset.kt='1';
      r.style.colorScheme=t.light?'light':'dark';
      r.style.setProperty('--ink',t.ink);r.style.setProperty('--panel',t.panel);r.style.setProperty('--raise',t.raise);
      r.style.setProperty('--line',t.line);r.style.setProperty('--tx',t.tx);r.style.setProperty('--mut',t.mut);
      if(!cfg.aksen){r.style.setProperty('--blue',t.a);r.style.setProperty('--vio',t.b);} // aksen pilihan pengguna tetap menang
      document.body.style.background=t.bg;
      var efek=cfg.efekTema!==false;
      if(k==='kustom'){var el=document.getElementById('latarTema');if(el)el.remove();}
      else bangunLatar(k,efek);
    }catch(e){}
  };

  // ---------- Panel pengaturan ----------
  var GAYA_TOMBOL='display:block;width:100%;text-align:left;margin:6px 0;background:#1e293b;color:#e2e8f0;border:1px solid #334155;border-radius:12px;padding:12px;font:15px system-ui';

  function kecilkanFoto(file,cb){
    var fr=new FileReader();
    fr.onload=function(){var im=new Image();im.onload=function(){
      var s=Math.min(1,1080/Math.max(im.width,im.height)),c=document.createElement('canvas');
      c.width=Math.round(im.width*s);c.height=Math.round(im.height*s);
      c.getContext('2d').drawImage(im,0,0,c.width,c.height);cb(c.toDataURL('image/jpeg',.72));};
      im.onerror=function(){cb(null);};im.src=fr.result;};
    fr.onerror=function(){cb(null);};fr.readAsDataURL(file);
  }

  window.nikoTemaPanel=function(){
    var cfg=(window.getCfg?getCfg():{});
    var ov=document.getElementById('temaPanel');
    if(!ov){
      ov=document.createElement('div');ov.id='temaPanel';
      ov.style.cssText='position:fixed;inset:0;z-index:60;background:rgba(0,0,0,.6);display:flex;align-items:flex-end;justify-content:center';
      ov.onclick=function(e){if(e.target===ov)ov.style.display='none';};
      var box=document.createElement('div');box.id='temaBox';
      box.style.cssText='width:100%;max-width:520px;max-height:88%;overflow:auto;background:#0f172a;color:#e2e8f0;border-radius:20px 20px 0 0;padding:18px;font:15px system-ui;box-sizing:border-box';
      ov.appendChild(box);document.body.appendChild(ov);
    }
    ov.style.display='flex';isi();

    function isi(){
      var c=(window.getCfg?getCfg():{}),box=document.getElementById('temaBox');box.textContent='';
      var h=document.createElement('h3');h.textContent='Tema & latar';h.style.margin='0 0 12px';box.appendChild(h);

      var grid=document.createElement('div');grid.style.cssText='display:grid;grid-template-columns:repeat(3,1fr);gap:10px';
      var daftar=[['Gelap','linear-gradient(135deg,#060a14,#1a2340)'],['Terang','linear-gradient(135deg,#f4f6fc,#c9d3ee)']]
        .concat(Object.keys(TEMA).map(function(x){return [TEMA[x].n,TEMA[x].pre];}))
        .concat([['Kustom','conic-gradient(from 90deg,#f43f5e,#f59e0b,#10b981,#3b82f6,#8b5cf6,#f43f5e)']]);
      daftar.forEach(function(d){
        var b=document.createElement('button'),aktif=kunci(c.tema)===kunci(d[0])||(!c.tema&&d[0]==='Gelap');
        b.style.cssText='height:74px;border-radius:14px;border:2px solid '+(aktif?'#fff':'transparent')+';background:'+d[1]+';color:#fff;font:700 13px system-ui;text-shadow:0 1px 4px rgba(0,0,0,.7);display:flex;align-items:flex-end;padding:8px';
        if(d[0]==='Terang'||d[0]==='Sakura')b.style.color='#2a1220',b.style.textShadow='none';
        b.textContent=d[0];
        b.onclick=function(){ubah('tema',d[0]);isi();};
        grid.appendChild(b);
      });
      box.appendChild(grid);

      // Efek animasi
      var baris=document.createElement('button');baris.style.cssText=GAYA_TOMBOL+';margin-top:14px';
      baris.textContent='Efek animasi (kunang-kunang, ombak, bintang…): '+(c.efekTema!==false?'Aktif':'Mati');
      baris.onclick=function(){ubah('efekTema',c.efekTema===false);isi();};
      box.appendChild(baris);

      // Kustom
      var hk=document.createElement('h3');hk.textContent='Warna kustom';hk.style.margin='18px 0 6px';box.appendChild(hk);
      var kc=c.kustom||{ink:'#10202f',a:'#38bdf8',b:'#a78bfa'};
      [['Warna latar','ink'],['Warna aksen 1','a'],['Warna aksen 2','b']].forEach(function(f){
        var w=document.createElement('label');w.style.cssText='display:flex;align-items:center;justify-content:space-between;margin:8px 0';
        w.textContent=f[0];
        var i=document.createElement('input');i.type='color';i.value=kc[f[1]]||'#000000';
        i.style.cssText='width:56px;height:36px;border:0;background:none';
        i.oninput=function(){var n=Object.assign({},getCfg().kustom||kc);n[f[1]]=i.value;ubah('kustom',n);if(kunci(getCfg().tema)!=='kustom'){ubah('tema','Kustom');}};
        w.appendChild(i);box.appendChild(w);
      });

      // Foto latar
      var foto=document.createElement('button');foto.style.cssText=GAYA_TOMBOL;
      foto.textContent=kc.foto?'Ganti foto latar':'Pilih foto latar dari galeri';
      var fi=document.createElement('input');fi.type='file';fi.accept='image/*';fi.style.display='none';
      fi.onchange=function(){var f=fi.files&&fi.files[0];if(!f)return;
        kecilkanFoto(f,function(data){
          if(!data){foto.textContent='Foto gagal dibaca';return;}
          var n=Object.assign({},getCfg().kustom||kc);n.foto=data;
          try{ubah('kustom',n);ubah('tema','Kustom');isi();}catch(e){foto.textContent='Foto terlalu besar';}
        });};
      foto.onclick=function(){fi.click();};
      box.appendChild(foto);box.appendChild(fi);
      if(kc.foto){var hp=document.createElement('button');hp.style.cssText=GAYA_TOMBOL;hp.textContent='Hapus foto latar';
        hp.onclick=function(){var n=Object.assign({},getCfg().kustom||kc);delete n.foto;ubah('kustom',n);isi();};box.appendChild(hp);}

      var tt=document.createElement('button');tt.textContent='Tutup';tt.style.cssText=GAYA_TOMBOL+';text-align:center;margin-top:14px';
      tt.onclick=function(){ov.style.display='none';};box.appendChild(tt);
    }
  };
})();
