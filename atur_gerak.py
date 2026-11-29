import sys
P = "app/src/main/assets/robot3d.html"
h = open(P, encoding="utf-8").read()
if "const dipakai=" in h:
    sys.exit("SUDAH TERPASANG sebelumnya")
a = h.find("function setPose(")
b = h.find("addEventListener('message'")
if a < 0 or b < a or "add('goyang'" not in h:
    sys.exit("GAGAL: robot3d.html bukan versi 30 gerakan")

BARU = r"""const dipakai={},JEDA=60000;let tAksi=0;
function setPose(k,hold){if(POSES[k]){if(k!=cur){const n=Date.now();dipakai[cur]=n;dipakai[k]=n;cur=k;T=0;P.ry=Math.atan2(Math.sin(P.ry),Math.cos(P.ry))}nx=TT+(hold||4+Math.random()*3)}}
const bebas=k=>k!=cur&&Date.now()-(dipakai[k]||0)>=JEDA,acak=a=>a[Math.floor(Math.random()*a.length)];
const BICARA=['nod','wave','look','pikir','thumbs','goyang','tepuk','stand','stretch','hormat','geleng','malu'];
function pilih(list,hold){let c=bebas(list[0])?[list[0]]:list.filter(bebas);if(!c.length)c=BICARA.filter(bebas);if(!c.length)c=names.filter(bebas);
if(!c.length)c=[names.filter(k=>k!=cur).sort((x,y)=>(dipakai[x]||0)-(dipakai[y]||0))[0]];setPose(acak(c),hold)}
function randPose(){const c=names.filter(bebas);if(c.length)setPose(acak(c));else pilih(BICARA)}
window.setPose=setPose;window.setColor=setColor;window.speak=s=>{speak=s||3};
const KATA=[
['bola|gol|tendang',['bola','tendang']],
['kupu|bunga|taman',['kupu','look']],
['terbang|langit|awan',['terbang','jump']],
['joget|nari|menari|musik|lagu|goyang',['dance','goyang','robot','spin']],
['ngantuk|tidur|bobo|hoam',['tidur','sit','stretch']],
['capek|lelah|istirahat|mager|santai|rehat',['sit','stretch','tidur']],
['pusing|puyeng|mumet',['geleng','sit','pikir']],
['olahraga|lari|gerak|jalan',['run','walk','jongkok','stretch']],
['marah|kesal|sebel|pukul|lawan',['tinju','geleng','tendang']],
['sedih|maaf|sorry|yah|gagal|kecewa|nangis|kangen',['sedih','bow','pikir']],
['wah|wow|waduh|kaget|astaga|hah|loh|lho|serius',['surprise','jump','geleng']],
['halo|hallo|hai|hay|pagi|siang|sore|malam|dadah|bye|jumpa',['wave','hormat','bow']],
['makasih|terima kasih|permisi',['bow','hormat','wave']],
['siap|laksanakan',['hormat','thumbs','nod']],
['hore|yey|yeay|asik|asyik|senang|semangat|menang|yuhu|ayo|yuk',['hore','jump','tepuk','dance']],
['keren|bagus|hebat|mantap|pintar|jago|selamat',['thumbs','tepuk','hore']],
['malu|hehe|hihi|cie|sayang|imut|lucu|gemes',['malu','goyang','spin']],
['hmm|kenapa|gimana|bagaimana|apa|siapa|mana|kapan|bingung|mungkin|pikir',['pikir','look','geleng']],
['tidak|nggak|enggak|gak|ga|jangan|bukan',['geleng','pikir']],
['iya|oke|ok|baik|betul|benar|beres',['nod','thumbs','hormat']]
].map(([r,p])=>[new RegExp('\\b('+r+')(nya|lah|kah|deh|dong)?\\b','i'),p]);
window.robotBicara=function(teks,ms){speak=(ms||5000)/1000;const hold=speak+.5,baru=Date.now()-tAksi<400;tAksi=0;
const cocok=KATA.filter(x=>x[0].test(String(teks||''))).map(x=>x[1]);if(!cocok.length&&String(teks||'').includes('?'))cocok.push(['pikir','look']);
const ganti=k=>{if(baru)delete dipakai[cur];setPose(k,hold)};
for(const g of cocok){if(baru&&g.includes(cur)){nx=TT+hold;return}const c=g.filter(bebas);if(c.length){ganti(acak(c));return}}
if(baru){nx=TT+hold;return}pilih([acak(BICARA)],hold)};
window.poke=function(){pilih(['surprise','jump','malu','hore','terbang'],3)};
const ACT=[['stand','look','stretch','nod'],['hore','jump','tepuk','run'],['wave','hormat','bow'],['dance','goyang','robot','spin'],['look','pikir','geleng'],['stretch','jongkok','hormat'],['spin','dance','robot'],['tidur','sit'],['jump','hore','terbang'],['goyang','dance','robot'],['nod','thumbs','bow'],['run','walk','jongkok'],['bola','tendang'],['kupu','look','terbang']];
window.setAksi=function(n,d){pilih(ACT[(n|0)%ACT.length],(d||4000)/1000+1.5);tAksi=Date.now()};
"""
h = h[:a] + BARU + h[b:]
open(P, "w", encoding="utf-8").write(h)
print("BERHASIL: aturan gerakan terpasang")
