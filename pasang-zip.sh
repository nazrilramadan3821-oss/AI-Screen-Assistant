#!/usr/bin/env bash
# Memasang fitur "Mode Programmer -> Simpan ZIP" ke proyek Android.
# Semua kode ada di dalam skrip ini, jadi tidak butuh file lain.
# Pemakaian:  bash pasang-zip.sh <folder-repo>      (contoh: bash pasang-zip.sh .)
set -e
REPO="${1:-.}"
[ -d "$REPO" ] || { echo "Folder repo tidak ditemukan: $REPO"; exit 1; }
command -v python3 >/dev/null 2>&1 || { echo "Butuh python3 (di Termux: pkg install python)."; exit 1; }

# Cari file proyek yang asli: hanya di src/main, abaikan build, cadangan, dan .git
cari() {
  find "$REPO" \( -name .git -o -name build -o -name 'backup*' -o -name '.gradle' \) -prune -o \
       -path "$1" -type f -print | head -n1
}
MAIN="$(cari '*/src/main/java/*/MainActivity.java')"
INDEX="$(cari '*/src/main/assets/index.html')"
[ -n "$MAIN" ]  || { echo "MainActivity.java (di src/main/java) tidak ditemukan di $REPO"; exit 1; }
[ -n "$INDEX" ] || { echo "assets/index.html (di src/main/assets) tidak ditemukan"; exit 1; }
JAVADIR="$(dirname "$MAIN")"; ASSETDIR="$(dirname "$INDEX")"
echo "MainActivity : $MAIN"
echo "index.html   : $INDEX"

cat > "$JAVADIR/ZipUtil.java" <<'FILE_ZU'
package com.nazril.asisten;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/**
 * Pembuat ZIP murni Java (tanpa kelas Android) supaya mudah diuji.
 * Teks dari AI tidak boleh dipercaya: jalur file dibersihkan agar tidak bisa keluar dari
 * folder tujuan saat ZIP diekstrak ("zip slip"), dan jumlah/ukuran dibatasi.
 */
final class ZipUtil {

    static final int MAKS_FILE = 200;
    static final long MAKS_BYTE = 8L * 1024 * 1024;
    private static final int MAKS_JALUR = 200;

    private ZipUtil() {
    }

    /** Mengembalikan jalur relatif yang aman ("src/Main.java"), atau null kalau tidak valid. */
    static String bersihkanJalur(String p) {
        if (p == null) return null;
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < p.length(); i++) {
            char c = p.charAt(i);
            if (c < 0x20 || c == 0x7f) continue;      // buang karakter kontrol
            if (c == '\\') c = '/';
            if ("<>:\"|?*".indexOf(c) >= 0) c = '_';   // karakter terlarang di Windows
            b.append(c);
        }
        String[] bagian = b.toString().trim().split("/");
        StringBuilder out = new StringBuilder();
        for (String s : bagian) {
            s = s.trim();
            if (s.isEmpty() || s.equals(".")) continue;
            if (s.equals("..")) return null;           // menolak, bukan memperbaiki
            if (out.length() > 0) out.append('/');
            out.append(s);
        }
        if (out.length() == 0 || out.length() > MAKS_JALUR) return null;
        return out.toString();
    }

    /** Nama berkas ZIP yang aman; selalu berakhiran .zip. */
    static String bersihkanNamaZip(String n) {
        String dasar = n == null ? "" : n.trim();
        if (dasar.toLowerCase().endsWith(".zip")) dasar = dasar.substring(0, dasar.length() - 4);
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < dasar.length() && b.length() < 60; i++) {
            char c = dasar.charAt(i);
            if (Character.isLetterOrDigit(c) || c == ' ' || c == '.' || c == '_' || c == '-') b.append(c);
        }
        String hasil = b.toString().trim();
        while (hasil.startsWith(".")) hasil = hasil.substring(1);
        if (hasil.isEmpty()) hasil = "proyek";
        return hasil + ".zip";
    }

    /**
     * @param berkas daftar pasangan {jalur, isi}. Jalur yang sama dua kali: yang terakhir dipakai.
     * @throws IllegalArgumentException kalau kosong, terlalu banyak, terlalu besar, atau jalur tidak valid
     */
    static byte[] buat(List<String[]> berkas) throws IOException {
        Map<String, byte[]> peta = new LinkedHashMap<>();
        long total = 0;
        for (String[] f : berkas) {
            String jalur = bersihkanJalur(f[0]);
            if (jalur == null) throw new IllegalArgumentException("Jalur file tidak valid: " + f[0]);
            byte[] isi = (f[1] == null ? "" : f[1]).getBytes(StandardCharsets.UTF_8);
            peta.remove(jalur);
            peta.put(jalur, isi);
        }
        if (peta.isEmpty()) throw new IllegalArgumentException("Tidak ada file untuk disimpan.");
        if (peta.size() > MAKS_FILE) throw new IllegalArgumentException("Terlalu banyak file (maks " + MAKS_FILE + ").");
        for (byte[] b : peta.values()) total += b.length;
        if (total > MAKS_BYTE) throw new IllegalArgumentException("Ukuran total melebihi 8 MB.");

        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        ZipOutputStream zos = new ZipOutputStream(bos, StandardCharsets.UTF_8);
        try {
            for (Map.Entry<String, byte[]> e : peta.entrySet()) {
                ZipEntry ze = new ZipEntry(e.getKey());
                zos.putNextEntry(ze);
                zos.write(e.getValue());
                zos.closeEntry();
            }
        } finally {
            zos.close();
        }
        return bos.toByteArray();
    }
}
FILE_ZU
cat > "$JAVADIR/ZipBridge.java" <<'FILE_ZB'
package com.nazril.asisten;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.webkit.JavascriptInterface;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * Jembatan JS untuk menyimpan berkas hasil Mode Programmer sebagai ZIP di folder Download.
 * Didaftarkan di MainActivity sebagai "Zip":
 *
 *     webView.addJavascriptInterface(new ZipBridge(MainActivity.this), "Zip");
 */
public class ZipBridge {

    private final Context ctx;

    public ZipBridge(Context c) {
        this.ctx = c.getApplicationContext();
    }

    /**
     * @param namaZip nama yang diinginkan (dibersihkan otomatis)
     * @param json    [{"p":"src/Main.java","c":"isi file"}, ...]
     * @return JSON {"ok":true,"nama":"...","uri":"content://..."} atau {"ok":false,"pesan":"..."}
     */
    @JavascriptInterface
    public String simpan(String namaZip, String json) {
        try {
            JSONArray arr = new JSONArray(json);
            List<String[]> berkas = new ArrayList<>();
            for (int i = 0; i < arr.length() && i <= ZipUtil.MAKS_FILE; i++) {
                JSONObject o = arr.getJSONObject(i);
                berkas.add(new String[]{o.optString("p", ""), o.optString("c", "")});
            }
            byte[] zip = ZipUtil.buat(berkas);
            String nama = ZipUtil.bersihkanNamaZip(namaZip);
            return tulisKeDownload(nama, zip);
        } catch (IllegalArgumentException e) {
            return gagal(e.getMessage());
        } catch (Exception e) {
            return gagal("Gagal membuat ZIP.");
        }
    }

    /** Membuka lembar bagikan untuk ZIP yang baru disimpan (uri dari hasil simpan). */
    @JavascriptInterface
    public boolean bagikan(String uri) {
        try {
            // Hanya berkas yang dibuat lewat MediaStore oleh aplikasi ini.
            if (uri == null || !uri.startsWith("content://media/")) return false;
            Intent kirim = new Intent(Intent.ACTION_SEND)
                    .setType("application/zip")
                    .putExtra(Intent.EXTRA_STREAM, Uri.parse(uri))
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent pilih = Intent.createChooser(kirim, "Bagikan ZIP")
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(pilih);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private String tulisKeDownload(String nama, byte[] data) throws Exception {
        if (Build.VERSION.SDK_INT >= 29) {
            ContentResolver cr = ctx.getContentResolver();
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, nama);
            v.put(MediaStore.MediaColumns.MIME_TYPE, "application/zip");
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            v.put(MediaStore.MediaColumns.IS_PENDING, 1);
            Uri uri = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
            if (uri == null) return gagal("Tidak bisa membuat berkas di Download.");
            try (OutputStream os = cr.openOutputStream(uri)) {
                if (os == null) throw new java.io.IOException("stream null");
                os.write(data);
            } catch (Exception e) {
                cr.delete(uri, null, null);
                throw e;
            }
            ContentValues selesai = new ContentValues();
            selesai.put(MediaStore.MediaColumns.IS_PENDING, 0);
            cr.update(uri, selesai, null, null);
            String namaAsli = nama; // Android menambah " (1)" sendiri kalau nama sudah dipakai
            try (Cursor c = cr.query(uri, new String[]{MediaStore.MediaColumns.DISPLAY_NAME}, null, null, null)) {
                if (c != null && c.moveToFirst()) namaAsli = c.getString(0);
            } catch (Exception ignored) {
            }
            return sukses(namaAsli, uri.toString());
        }
        // Android 9 ke bawah: tulis langsung ke folder Download (butuh WRITE_EXTERNAL_STORAGE).
        File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
        if (!dir.exists() && !dir.mkdirs()) return gagal("Folder Download tidak bisa dibuka.");
        File f = new File(dir, nama);
        String dasar = nama.substring(0, nama.length() - 4);
        for (int i = 1; f.exists() && i < 1000; i++) f = new File(dir, dasar + " (" + i + ").zip");
        try (FileOutputStream fo = new FileOutputStream(f)) {
            fo.write(data);
        }
        return sukses(f.getName(), "");
    }

    private static String sukses(String nama, String uri) {
        try {
            return new JSONObject().put("ok", true).put("nama", nama).put("uri", uri).toString();
        } catch (Exception e) {
            return "{\"ok\":true}";
        }
    }

    private static String gagal(String pesan) {
        try {
            return new JSONObject().put("ok", false).put("pesan", pesan == null ? "Gagal." : pesan).toString();
        } catch (Exception e) {
            return "{\"ok\":false}";
        }
    }
}
FILE_ZB
cat > "$ASSETDIR/niko-zip.js" <<'FILE_JS'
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
FILE_JS
echo "File baru ditulis: ZipUtil.java, ZipBridge.java, niko-zip.js"

status=0
python3 - "$MAIN" "$INDEX" <<'PY' || status=$?
import re, sys
main, index = sys.argv[1:3]
gagal = []
def baca(p):  return open(p, encoding='utf-8').read()
def tulis(p, s): open(p, 'w', encoding='utf-8').write(s)

# MainActivity.java: daftarkan jembatan "Zip"
s = baca(main)
if 'new ZipBridge(' in s:
    print('MainActivity: sudah terpasang, dilewati.')
else:
    m = re.search(r'([\w.]+)\s*\.addJavascriptInterface\(new FloatingBridge\([^;]*?"Jendela"\s*\)\s*;', s)
    if not m:
        m = re.search(r'([\w.]+)\s*\.addJavascriptInterface\([^;]*?"Android"\s*\)\s*;', s)
    if m:
        awal = s.rfind('\n', 0, m.start()) + 1
        indent = re.match(r'[ \t]*', s[awal:]).group(0)
        baris = '\n%s%s.addJavascriptInterface(new ZipBridge(MainActivity.this), "Zip");' % (indent, m.group(1))
        s = s[:m.end()] + baris + s[m.end():]
        tulis(main, s); print('MainActivity: jembatan "Zip" ditambahkan (variabel: %s).' % m.group(1))
    else:
        gagal.append('MainActivity: tidak menemukan addJavascriptInterface. Tambahkan sendiri:\n'
                     '   webView.addJavascriptInterface(new ZipBridge(MainActivity.this), "Zip");')

# index.html: muat niko-zip.js
s = baca(index)
if 'niko-zip.js' in s:
    print('index.html: sudah terpasang, dilewati.')
else:
    for tag in ('<script src="niko-jendela.js"></script>', '<script src="niko-privasi.js"></script>'):
        if tag in s:
            s = s.replace(tag, tag + '\n<script src="niko-zip.js"></script>', 1)
            tulis(index, s); print('index.html: script niko-zip.js ditambahkan.'); break
    else:
        gagal.append('index.html: tambahkan sendiri  <script src="niko-zip.js"></script>  setelah niko-privasi.js.')

if gagal:
    print('\nPERLU DIKERJAKAN MANUAL:')
    for g in gagal: print(' -', g)
    sys.exit(2)
PY

echo
echo "Selesai. Periksa:  cd $REPO && git status && git diff"
echo "Lalu kirim:        git add -A && git commit -m 'Tambah ZIP Mode Programmer' && git push"
echo "(hapus skrip ini dulu kalau kamu mengunggahnya ke repo:  git rm pasang-zip.sh)"
exit $status
