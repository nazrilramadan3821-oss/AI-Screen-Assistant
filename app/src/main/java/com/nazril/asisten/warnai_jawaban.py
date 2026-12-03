#!/usr/bin/env python3
# warnai_jawaban.py
# Membuat nomor soal (biru) dan jawaban (kuning) berwarna untuk SEMUA soal,
# termasuk soal yang jawabannya berupa teks pilihan (bukan huruf A-E).
# Juga mewarnai tampilan Riwayat. Jalankan dari folder repo:  python3 warnai_jawaban.py
import os, sys

DIR = sys.argv[1] if len(sys.argv) > 1 else "app/src/main/java/com/nazril/asisten"
JF = os.path.join(DIR, "JawabanFormatter.java")
OC = os.path.join(DIR, "OverlayController.java")

def baca(p):
    with open(p, encoding="utf-8") as f:
        return f.read()

def tulis(p, t):
    with open(p, "w", encoding="utf-8") as f:
        f.write(t)

def ganti(t, lama, baru, nama):
    n = t.count(lama)
    if n != 1:
        sys.exit("GAGAL: %s ditemukan %d kali (harus 1). Tidak ada file yang diubah." % (nama, n))
    return t.replace(lama, baru)

j = baca(JF)
o = baca(OC)
if "awalBesar(" in j:
    sys.exit("Sudah pernah ditempel. Tidak ada yang diubah.")

# 1) Pola soal: jawaban boleh huruf A-E ATAU teks pendek sampai titik pertama
j = ganti(j,
    r'''\\s+jawabannya\\s+([A-E])\\b\\s*[.,:]?");''',
    r'''\\s+jawabannya\\s+(?:([A-E])\\b\\s*[.,:]?|(.{1,150}?)(?:\\.(?=\\s|$)|$))");''',
    "pola soal")

# 2) Ambil jawaban dari huruf atau dari teks
j = ganti(j,
    'prevHuruf = m.group(2).toUpperCase();',
    'prevHuruf = m.group(2) != null ? m.group(2).toUpperCase() : awalBesar(m.group(3));',
    "baris prevHuruf")

# 3) Fungsi bantu
j = ganti(j,
    '    private static String nomor(String s) {',
    r'''    private static String awalBesar(String s) {
        s = s.replaceAll("[\\s.,:;]+$", "").trim();
        return s.isEmpty() ? s : Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }

    private static String nomor(String s) {''',
    "fungsi nomor")

# 4) Riwayat ikut berwarna
o = ganti(o,
    r'''resultView.setText("Riwayat " + (i + 1) + "/" + a.length() + " (" + jam + ")\n\n" + o.getString("t"));''',
    r'''android.text.SpannableStringBuilder rw = new android.text.SpannableStringBuilder("Riwayat " + (i + 1) + "/" + a.length() + " (" + jam + ")\n\n");
rw.append(JawabanFormatter.format(o.getString("t")));
resultView.setText(rw);''',
    "baris riwayat")

for p in (JF, OC):
    tulis(p + ".bak2", baca(p))
tulis(JF, j)
tulis(OC, o)
print("Selesai. Cadangan: JawabanFormatter.java.bak2 dan OverlayController.java.bak2")
print("Tinggal commit, push, tunggu build, pasang APK.")
