#!/data/data/com.termux/files/usr/bin/bash
# Memasang fitur Jendela Mengambang ke proyek Android.
# Pemakaian:  bash pasang-jendela.sh <ZIP-fitur> <folder-repo>
# Contoh:     bash pasang-jendela.sh ~/storage/downloads/Jendela-Mengambang-AI-Screen-Assistant.zip ~/AI-Screen-Assistant
set -e

ZIP="$1"; REPO="$2"
if [ -z "$ZIP" ] || [ -z "$REPO" ]; then
  echo "Pemakaian: bash pasang-jendela.sh <ZIP-fitur> <folder-repo>"; exit 1
fi
[ -f "$ZIP" ] || { echo "ZIP tidak ditemukan: $ZIP"; exit 1; }
[ -d "$REPO" ] || { echo "Folder repo tidak ditemukan: $REPO"; exit 1; }

# Alat yang dibutuhkan (hanya dipasang kalau belum ada)
for alat in unzip python3; do
  if ! command -v "$alat" >/dev/null 2>&1; then
    if command -v pkg >/dev/null 2>&1; then
      p="$alat"; [ "$alat" = python3 ] && p=python
      echo "Memasang $p ..."; pkg install -y "$p"
    else
      echo "Pasang dulu: $alat"; exit 1
    fi
  fi
done

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
unzip -q -o "$ZIP" -d "$TMP"
SRC="$(find "$TMP" -type d -name jendela-mengambang | head -n1)"
[ -n "$SRC" ] || { echo "Isi ZIP tidak sesuai (folder jendela-mengambang tidak ada)."; exit 1; }

# --- cari lokasi di proyek (abaikan folder build) ---
cari() { find "$REPO" -path '*/build/*' -prune -o -path '*/.git/*' -prune -o "$@" -print | head -n1; }
MAIN="$(cari -name MainActivity.java)"
MANIFEST="$(cari -path '*src/main/AndroidManifest.xml')"
INDEX="$(cari -path '*src/main/assets/index.html')"
[ -n "$MAIN" ]     || { echo "MainActivity.java tidak ditemukan di $REPO"; exit 1; }
[ -n "$MANIFEST" ] || { echo "AndroidManifest.xml tidak ditemukan"; exit 1; }
[ -n "$INDEX" ]    || { echo "assets/index.html tidak ditemukan"; exit 1; }
JAVADIR="$(dirname "$MAIN")"
ASSETDIR="$(dirname "$INDEX")"
echo "MainActivity : $MAIN"
echo "Manifest     : $MANIFEST"
echo "index.html   : $INDEX"

# --- salin file baru ---
cp "$SRC"/java/com/nazril/asisten/*.java "$JAVADIR"/
cp "$SRC"/assets/niko-jendela.js "$ASSETDIR"/
echo "File baru disalin."

# --- edit file yang sudah ada ---
status=0
python3 - "$MAIN" "$MANIFEST" "$INDEX" <<'PY' || status=$?
import re, sys
main, manifest, index = sys.argv[1:4]
gagal = []

def baca(p):  return open(p, encoding='utf-8').read()
def tulis(p, s): open(p, 'w', encoding='utf-8').write(s)

# 1) AndroidManifest.xml
s = baca(manifest)
if 'FloatingWindowService' in s:
    print('Manifest: sudah terpasang, dilewati.')
else:
    if 'FOREGROUND_SERVICE_SPECIAL_USE' not in s:
        s = re.sub(r'(\n[ \t]*)(<application\b)',
                   r'\1<uses-permission android:name="android.permission.FOREGROUND_SERVICE_SPECIAL_USE" />\1\2',
                   s, count=1)
    servis = ('    <service\n'
              '        android:name="com.nazril.asisten.FloatingWindowService"\n'
              '        android:exported="false"\n'
              '        android:foregroundServiceType="specialUse">\n'
              '        <property\n'
              '            android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE"\n'
              '            android:value="Jendela web mengambang yang dibuka sendiri oleh pengguna" />\n'
              '    </service>\n')
    if '</application>' in s:
        s = s.replace('</application>', servis + '    </application>', 1)
        tulis(manifest, s); print('Manifest: izin dan service ditambahkan.')
    else:
        gagal.append('Manifest: tag </application> tidak ditemukan.')

# 2) MainActivity.java
s = baca(main)
if 'FloatingBridge' in s:
    print('MainActivity: sudah terpasang, dilewati.')
else:
    m = re.search(r'([\w.]+)\s*\.addJavascriptInterface\([^;]*?"Android"\s*\)\s*;', s)
    if m:
        # dibuat langsung di bawah baris yang ditemukan, dengan indentasi yang sama
        awal = s.rfind('\n', 0, m.start()) + 1
        indent = re.match(r'[ \t]*', s[awal:]).group(0)
        baris = f'\n{indent}{m.group(1)}.addJavascriptInterface(new FloatingBridge(MainActivity.this), "Jendela");'
        s = s[:m.end()] + baris + s[m.end():]
        tulis(main, s); print('MainActivity: jembatan "Jendela" ditambahkan (variabel: %s).' % m.group(1))
    else:
        gagal.append('MainActivity: baris addJavascriptInterface(..., "Android") tidak ditemukan.\n'
                     '   Tambahkan sendiri:  webView.addJavascriptInterface(new FloatingBridge(MainActivity.this), "Jendela");')

# 3) index.html
s = baca(index)
if 'niko-jendela' in s:
    print('index.html: sudah terpasang, dilewati.')
else:
    ubah = False
    tag = '<script src="niko-privasi.js"></script>'
    if tag in s:
        s = s.replace(tag, tag + '\n<script src="niko-jendela.js"></script>', 1); ubah = True
    else:
        gagal.append('index.html: tag niko-privasi.js tidak ditemukan; tambahkan <script src="niko-jendela.js"></script> sendiri.')
    m = re.search(r'^[^\n]*nikoPrivasiPanel\(\)[^\n]*\]\],?[ \t]*$', s, re.M)
    if m:
        grup = ("\n  ['jendela','Jendela Mengambang',[\n"
                "  {t:'Buka aplikasi atau situs sebagai jendela mengambang…',type:'btn',run:()=>nikoJendelaPanel()}]],")
        s = s[:m.end()] + grup + s[m.end():]; ubah = True
    else:
        gagal.append('index.html: grup menu Privasi tidak ditemukan; tambahkan grup Jendela Mengambang sendiri (lihat PANDUAN.md).')
    if ubah:
        tulis(index, s); print('index.html: script dan menu ditambahkan.')

if gagal:
    print('\nPERLU DIKERJAKAN MANUAL:')
    for g in gagal: print(' -', g)
    sys.exit(2)
PY

echo
echo "Selesai. Periksa perubahan:"
echo "  cd $REPO && git status && git diff"
echo "Kalau sudah benar:"
echo "  git add -A && git commit -m 'Tambah jendela mengambang' && git push"
exit $status
