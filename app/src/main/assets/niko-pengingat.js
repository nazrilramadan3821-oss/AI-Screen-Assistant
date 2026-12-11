/* Pengingat otomatis NIKO.
 * Mencari tanggal/jam dalam teks (bahasa Indonesia). Kalau ketemu, muncul tombol
 * "Buat pengingat" yang membuka form kalender HP (tanpa izin tambahan).
 * Dipanggil dari index.html: tombolPengingat(elemenPesan)
 */
(function(){
  var HARI=['minggu','senin','selasa','rabu','kamis','jumat','sabtu'];
  var BULAN=['januari','februari','maret','april','mei','juni','juli','agustus','september','oktober','november','desember'];
  var BULAN_P={jan:0,feb:1,mar:2,apr:3,jun:5,jul:6,agu:7,agt:7,sep:8,okt:9,nov:10,des:11};

  function bulanDari(s){
    s=s.toLowerCase();var i=BULAN.indexOf(s);if(i>=0)return i;
    var p=s.slice(0,3);return BULAN_P.hasOwnProperty(p)?BULAN_P[p]:(p==='mei'?4:-1);
  }

  // Kembalikan {waktu:Date, judul:String} atau null
  function cari(teks,sekarang){
    sekarang=sekarang||new Date();
    var t=' '+String(teks||'').replace(/\s+/g,' ')+' ',tl=t.toLowerCase();
    var tgl=null,m;

    // 12 Desember 2026 / 12 Des / 12 Desember
    m=tl.match(/\b(\d{1,2})\s+(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember|jan|feb|mar|apr|jun|jul|agu|agt|sep|okt|nov|des)[a-z]*\.?(?:\s+(\d{4}))?/);
    if(m){var b=bulanDari(m[2]);if(b>=0){tgl=new Date(m[3]?+m[3]:sekarang.getFullYear(),b,+m[1]);
      if(!m[3]&&(startHari(sekarang)-tgl)/864e5>31)tgl.setFullYear(tgl.getFullYear()+1);}}
    // 12/12/2026 atau 12-12-2026
    if(!tgl){m=tl.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})\b/);
      if(m){var th=+m[3];if(th<100)th+=2000;tgl=new Date(th,+m[2]-1,+m[1]);}}
    // hari ini / besok / lusa
    if(!tgl){
      if(/\bbesok\b/.test(tl))tgl=tambahHari(sekarang,1);
      else if(/\blusa\b/.test(tl))tgl=tambahHari(sekarang,2);
      else if(/\b(hari ini|nanti malam|malam ini|sore ini|pagi ini|siang ini)\b/.test(tl))tgl=tambahHari(sekarang,0);
    }
    // nama hari: "senin", "senin depan"
    if(!tgl){
      m=tl.match(/\b(senin|selasa|rabu|kamis|jumat|jum'at|sabtu|minggu)\b(\s+depan)?/);
      if(m){var h=HARI.indexOf(m[1].replace("jum'at","jumat"));
        var selisih=(h-sekarang.getDay()+7)%7;if(selisih===0||m[2])selisih+=(selisih===0?7:0);
        if(m[2]&&selisih<7&&(h-sekarang.getDay()+7)%7!==0)selisih+=7;
        tgl=tambahHari(sekarang,selisih);}
    }
    // N hari lagi / N jam lagi
    if(!tgl){m=tl.match(/\b(\d{1,3})\s+hari\s+(?:lagi|lagi)\b/);if(m)tgl=tambahHari(sekarang,+m[1]);}

    // jam
    var jam=null,mnt=0;
    m=tl.match(/\b(?:jam|pukul|pkl\.?)\s*(\d{1,2})(?:[.:](\d{2}))?/)||tl.match(/\b(\d{1,2})[.:](\d{2})\b/);
    if(m){jam=+m[1];mnt=m[2]?+m[2]:0;}
    if(jam!==null){
      var sekit=tl.slice(Math.max(0,m.index-12),m.index+m[0].length+14);
      if(/(sore|malam)/.test(sekit)&&jam<12)jam+=12;
      if(/siang/.test(sekit)&&jam<11)jam+=12;
      if(jam>23||mnt>59)jam=null;
    }

    if(!tgl&&jam===null)return null;
    if(!tgl){tgl=startHari(sekarang);}
    var w=new Date(tgl.getFullYear(),tgl.getMonth(),tgl.getDate(),jam===null?9:jam,mnt,0);
    if(!tgl||isNaN(w))return null;
    // tanpa tanggal, hanya jam, dan jamnya sudah lewat → besok
    if(w<=sekarang&&jam!==null&&jam<12&&w.getHours()+12<24&&startHari(w).getTime()===startHari(sekarang).getTime()&&!/(pagi)/.test(tl)){var w2=new Date(w.getTime()+12*36e5);if(w2>sekarang)w=w2;}
    if(w<=sekarang&&!/\d{4}/.test(tl)&&jam!==null&&!/(besok|lusa|senin|selasa|rabu|kamis|jumat|sabtu|minggu|\d{1,2}\s+(?:jan|feb|mar|apr|mei|jun|jul|agu|agt|sep|okt|nov|des))/.test(tl))w=tambahHari(w,1);
    if(w<sekarang)return null; // jadwal yang sudah lewat tidak ditawarkan
    return {waktu:w,judul:judulDari(teks)};
  }

  function startHari(d){return new Date(d.getFullYear(),d.getMonth(),d.getDate());}
  function tambahHari(d,n){var x=new Date(d.getFullYear(),d.getMonth(),d.getDate(),d.getHours(),d.getMinutes());x.setDate(x.getDate()+n);return x;}
  function judulDari(teks){
    var s=String(teks||'').replace(/[*_#`>]/g,'').split(/[\n.!?]/)[0].trim();
    if(s.length>60)s=s.slice(0,57)+'…';return s||'Pengingat NIKO';
  }
  function format(w){
    var h=['Min','Sen','Sel','Rab','Kam','Jum','Sab'][w.getDay()];
    var p=function(n){return n<10?'0'+n:n};
    return h+', '+w.getDate()+' '+BULAN[w.getMonth()].slice(0,3)+' '+w.getFullYear()+' '+p(w.getHours())+'.'+p(w.getMinutes());
  }

  // Tombol di bawah pesan AI
  window.tombolPengingat=function(el){
    try{
      var hasil=cari(el.textContent||'');
      if(!hasil)return;
      var w=document.createElement('div');
      w.style.cssText='align-self:flex-start;margin-top:8px';
      var b=document.createElement('button');
      b.textContent='⏰ Buat pengingat · '+format(hasil.waktu);
      b.style.cssText='padding:10px 16px;border-radius:99px;font:700 13px system-ui;color:#fff;background:linear-gradient(135deg,#3b82f6,#7c5cff);border:0';
      b.onclick=function(){
        try{Android.buatPengingat(hasil.judul,hasil.waktu.getTime());}
        catch(e){b.textContent='Fitur pengingat belum tersambung ke aplikasi';}
      };
      w.appendChild(b);
      el.parentNode.insertBefore(w,el.nextSibling);
    }catch(e){}
  };
  window.nikoCariJadwal=cari; // untuk pengujian
})();
