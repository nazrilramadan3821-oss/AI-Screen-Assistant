#!/usr/bin/env python3
# rapikan_jawaban.py
# Merapikan jawaban "ai seken" sebelum ditampilkan.
# Jalankan dari folder repo:  python3 rapikan_jawaban.py
import os, sys

DIR = sys.argv[1] if len(sys.argv) > 1 else "app/src/main/java/com/nazril/asisten"
AS = os.path.join(DIR, "AssistService.java")
GV = os.path.join(DIR, "GeminiVisionClient.java")

KODE = r"""  // Merapikan jawaban sebelum ditampilkan: tiap soal jadi satu blok
  // (baris "Soal nomor N jawabannya X." + satu paragraf penjelasan tanpa butir),
  // antar soal dipisah satu baris kosong. Jawaban berupa huruf maupun teks pilihan sama-sama ditangani.
  private static final java.util.regex.Pattern POLA_KEPALA =
    java.util.regex.Pattern.compile("(?i)soal\\s+nomor\\s*(\\d+)\\s+jawabannya\\s+(.+?)(?:\\.(?=\\s|$)|\\n|$)");

  private static String bersih(String t) {
    t = t.replace("**", "").replace("\r", "");
    t = t.replaceAll("(?m)^\\s*[\\u2022\\u00B7\\u25AA\\-\\u2013*]+\\s*", "");
    t = t.replaceAll("\\s[\\u2022\\u00B7\\u25AA]\\s", " ");
    t = t.replaceAll("^[\\s\\u2022\\u00B7\\u25AA\\-\\u2013*]+|[\\s\\u2022\\u00B7\\u25AA\\-\\u2013*]+$", "");
    return t.replaceAll("\\s+", " ").trim();
  }

  private static String rapikan(String s) {
    if (s == null) return "";
    java.util.regex.Matcher m = POLA_KEPALA.matcher(s);
    java.util.List<int[]> pos = new java.util.ArrayList<>();
    java.util.List<String[]> kep = new java.util.ArrayList<>();
    while (m.find()) {
      pos.add(new int[] { m.start(), m.end() });
      String jawab = bersih(m.group(2)).replaceAll("[.,;:]+$", "").trim();
      kep.add(new String[] { m.group(1).replaceFirst("^0+(?!$)", ""), jawab });
    }
    if (pos.isEmpty()) return s;
    StringBuilder o = new StringBuilder(bersih(s.substring(0, pos.get(0)[0])));
    for (int i = 0; i < pos.size(); i++) {
      int akhir = i + 1 < pos.size() ? pos.get(i + 1)[0] : s.length();
      String isi = bersih(s.substring(pos.get(i)[1], akhir));
      if (o.length() > 0) o.append("\n\n");
      o.append("Soal nomor ").append(kep.get(i)[0]).append(" jawabannya ").append(kep.get(i)[1]).append(".");
      if (!isi.isEmpty()) o.append("\n").append(isi);
    }
    return o.toString();
  }

"""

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

a = baca(AS)
g = baca(GV)

if "private static String rapikan(" in a:
    sys.exit("Sudah pernah ditempel. Tidak ada yang diubah.")

# 1) AssistService: tambah fungsi rapikan + pakai di done()
a = ganti(a, "private void done(String s) {", KODE + "private void done(String s) {", "awal fungsi done")
a = ganti(a, "s = saring(s);", "s = rapikan(saring(s));", "baris s = saring(s);")

# 2) GeminiVisionClient: aturan format supaya AI menulis rapi dari awal
tambah = (
    '    + "JAWABAN TEKS: kalau pilihan jawaban di layar tidak berhuruf (misalnya Google Form dengan lingkaran pilihan), X adalah isi pilihan yang benar, disalin singkat persis seperti tertulis di layar. "\n'
    '    + "BENTUK PENJELASAN: setelah kalimat pembuka, tulis penjelasan sebagai satu paragraf pendek (1 sampai 3 kalimat) di baris baru. Jangan memakai tanda butir, strip, atau bintang. Satu soal satu blok, antar soal dipisah satu baris kosong. "\n'
)
g = ganti(g, '    + "Kalau bukan soal, rangkum isinya dengan singkat.', tambah + '    + "Kalau bukan soal, rangkum isinya dengan singkat.', "aturan bukan soal")

# cadangan dulu, baru tulis
for p in (AS, GV):
    tulis(p + ".bak", baca(p))
tulis(AS, a)
tulis(GV, g)
print("Selesai. Cadangan: AssistService.java.bak dan GeminiVisionClient.java.bak")
print("Tinggal commit, push, tunggu build, pasang APK.")
