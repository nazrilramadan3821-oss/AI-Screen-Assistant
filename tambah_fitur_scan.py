#!/usr/bin/env python3
# tambah_fitur_scan.py
# Lima perbaikan untuk pemindaian soal banyak halaman:
#  1) baris "Kunci" di atas hasil + tombol "Salin kunci"
#  2) peringatan nomor yang terlewat + pindai susulan (hasil digabung)
#  3) progres di tombol STOP (halaman dan jumlah soal)
#  4) layar tetap menyala selama memindai, bergetar saat selesai
#  5) jawaban yang diragukan (tag [RAGU]) berwarna oranye
# Jalankan dari folder repo:  python3 tambah_fitur_scan.py
import os, re, sys

DIR = sys.argv[1] if len(sys.argv) > 1 else "app/src/main/java/com/nazril/asisten"
AS = os.path.join(DIR, "AssistService.java")
OC = os.path.join(DIR, "OverlayController.java")
JF = os.path.join(DIR, "JawabanFormatter.java")
GV = os.path.join(DIR, "GeminiVisionClient.java")
MF = os.path.normpath(os.path.join(DIR, "..", "..", "..", "..", "AndroidManifest.xml"))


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
o = baca(OC)
j = baca(JF)
g = baca(GV)

if "nomorHilang(" in j or "perbaruiStop(" in a:
    sys.exit("Sudah pernah ditempel. Tidak ada yang diubah.")

# =====================================================================
# JawabanFormatter.java: baris kunci, nomor terlewat, tanda ragu (oranye)
# =====================================================================
j = ganti(j,
    r'''    private JawabanFormatter() {}''',
    r'''    private JawabanFormatter() {}

    private static final int WARNA_RAGU = Color.parseColor("#FFA040");
    private static final String NOMOR_SOAL = "(\\d+|pertama|kedua|ketiga|keempat|kelima|keenam|ketujuh|kedelapan|kesembilan|kesepuluh)";
    // Jawaban boleh huruf A-E atau teks pendek sampai titik pertama.
    private static final Pattern POLA_KUNCI = Pattern.compile(
        "(?i)soal\\s+(?:nomor\\s*)?" + NOMOR_SOAL + "\\s+jawabannya\\s+(?:([A-E])\\b\\s*[.,:]?|(.{1,150}?)(?:\\.(?=\\s|$)|$))");
    private static final Pattern POLA_RAGU = Pattern.compile("(?i)\\[\\s*ragu\\s*\\]");

    private static int angka(String s) {
        try { return Integer.parseInt(s.trim()); } catch (Exception e) { return Integer.MAX_VALUE; }
    }

    // Daftar {nomor, jawaban, "1" kalau ragu}, urut menurut nomor soal.
    private static List<String[]> daftarKunci(String teks) {
        List<String[]> hasil = new ArrayList<>();
        Matcher m = POLA_KUNCI.matcher(teks);
        List<Integer> mulai = new ArrayList<>();
        List<String[]> kepala = new ArrayList<>();
        while (m.find()) {
            String jw = m.group(2) != null ? m.group(2).toUpperCase() : (m.group(3) == null ? "" : m.group(3));
            mulai.add(m.start());
            kepala.add(new String[] { nomor(m.group(1)).replaceFirst("^0+(?!$)", ""), jw });
        }
        for (int i = 0; i < kepala.size(); i++) {
            int akhir = i + 1 < mulai.size() ? mulai.get(i + 1) : teks.length();
            boolean ragu = POLA_RAGU.matcher(teks.substring(mulai.get(i), akhir)).find();
            String jw = POLA_RAGU.matcher(kepala.get(i)[1]).replaceAll("").replaceAll("[\\s.,:;]+$", "").trim();
            if (jw.isEmpty()) continue;
            hasil.add(new String[] { kepala.get(i)[0], Character.toUpperCase(jw.charAt(0)) + jw.substring(1), ragu ? "1" : "0" });
        }
        java.util.Collections.sort(hasil, new java.util.Comparator<String[]>() {
            @Override public int compare(String[] x, String[] y) { return Integer.compare(angka(x[0]), angka(y[0])); }
        });
        return hasil;
    }

    private static List<Integer> hilangDari(List<String[]> d) {
        List<Integer> h = new ArrayList<>();
        java.util.TreeSet<Integer> ada = new java.util.TreeSet<>();
        for (String[] x : d) { int n = angka(x[0]); if (n != Integer.MAX_VALUE) ada.add(n); }
        if (ada.size() < 2) return h;
        int lo = ada.first(), hi = ada.last();
        if (hi - lo > 500) return h;
        for (int i = lo; i <= hi; i++) if (!ada.contains(i)) h.add(i);
        return h;
    }

    // Nomor yang melompat di antara nomor terkecil dan terbesar yang sudah terbaca.
    public static List<Integer> nomorHilang(String mentah) {
        if (mentah == null) return new ArrayList<>();
        return hilangDari(daftarKunci(bersihkan(mentah)));
    }

    // Satu baris kunci untuk disalin, misalnya "1 Tegalsari · 2 Halmahera · 22 D · 23 D?". Kosong kalau kurang dari 2 soal.
    public static String kunciTeks(String mentah) {
        if (mentah == null) return "";
        List<String[]> d = daftarKunci(bersihkan(mentah));
        if (d.size() < 2) return "";
        StringBuilder sb = new StringBuilder();
        for (String[] x : d) {
            if (sb.length() > 0) sb.append(" · ");
            sb.append(x[0]).append(' ').append(x[1]);
            if ("1".equals(x[2])) sb.append('?');
        }
        return sb.toString();
    }

    private static String sebutNomor(List<Integer> h) {
        StringBuilder sb = new StringBuilder();
        int n = Math.min(h.size(), 10);
        for (int i = 0; i < n; i++) {
            if (i > 0) sb.append(i == n - 1 && h.size() == n ? " dan " : ", ");
            sb.append(h.get(i));
        }
        if (h.size() > n) sb.append(" dan ").append(h.size() - n).append(" nomor lain");
        return sb.toString();
    }

    private static void tambahCatatanOranye(SpannableStringBuilder out, String t) {
        int s = out.length();
        out.append(t);
        out.setSpan(new StyleSpan(Typeface.BOLD), s, out.length(), FLAG);
        out.setSpan(new ForegroundColorSpan(WARNA_RAGU), s, out.length(), FLAG);
        out.setSpan(new RelativeSizeSpan(0.9f), s, out.length(), FLAG);
        out.append("\n");
    }

    private static void tambahKunci(SpannableStringBuilder out, String teks, boolean petunjuk) {
        List<String[]> d = daftarKunci(teks);
        if (d.size() < 2) return;
        String judul = "Kunci · " + d.size() + " soal";
        int s = out.length();
        out.append(judul);
        out.setSpan(new StyleSpan(Typeface.BOLD), s, out.length(), FLAG);
        out.setSpan(new ForegroundColorSpan(WARNA_NOMOR), s, out.length(), FLAG);
        out.append("\n");
        boolean adaRagu = false;
        for (int i = 0; i < d.size(); i++) {
            String[] x = d.get(i);
            if (i > 0) out.append(" · ");
            int a = out.length();
            out.append(x[0]).append(' ');
            int b = out.length();
            boolean ragu = "1".equals(x[2]);
            out.append(x[1].length() > 24 ? x[1].substring(0, 23) + "…" : x[1]);
            if (ragu) { out.append("?"); adaRagu = true; }
            int e = out.length();
            out.setSpan(new StyleSpan(Typeface.BOLD), a, e, FLAG);
            out.setSpan(new ForegroundColorSpan(WARNA_NOMOR), a, b, FLAG);
            out.setSpan(new ForegroundColorSpan(ragu ? WARNA_RAGU : WARNA_JAWABAN), b, e, FLAG);
        }
        out.append("\n");
        if (adaRagu) tambahCatatanOranye(out, "Oranye dan tanda ? = ragu, cek sendiri.");
        List<Integer> h = hilangDari(d);
        if (!h.isEmpty()) {
            tambahCatatanOranye(out, "⚠ Nomor " + sebutNomor(h) + " belum terbaca."
                + (petunjuk ? " Biarkan panel ini terbuka, geser aplikasi ke soal itu, lalu ketuk bola untuk menambahkannya." : ""));
        }
        out.append("\n");
    }''',
    "konstruktor JawabanFormatter")

j = ganti(j,
    r'''    public static SpannableStringBuilder format(String mentah) {
        SpannableStringBuilder out = new SpannableStringBuilder();
        if (mentah == null) return out;
        String teks = bersihkan(mentah);
''',
    r'''    public static SpannableStringBuilder format(String mentah) {
        return format(mentah, false);
    }

    // petunjuk = true: peringatan nomor terlewat memuat cara menyusulnya (untuk panel hasil terbaru).
    public static SpannableStringBuilder format(String mentah, boolean petunjuk) {
        SpannableStringBuilder out = new SpannableStringBuilder();
        if (mentah == null) return out;
        String teks = bersihkan(mentah);
        tambahKunci(out, teks, petunjuk);
''',
    "awal fungsi format")

j = ganti(j,
    r'''        String bNo = "No. " + no, bJwb = "Jawaban: " + huruf;''',
    r'''        boolean ragu = POLA_RAGU.matcher(huruf + " " + cara).find();
        huruf = POLA_RAGU.matcher(huruf).replaceAll("").trim();
        cara = POLA_RAGU.matcher(cara).replaceAll(" ");
        String bNo = "No. " + no, bJwb = "Jawaban: " + huruf;''',
    "baris bNo/bJwb")

j = ganti(j,
    r'''        out.setSpan(new ForegroundColorSpan(WARNA_JAWABAN), e - bJwb.length(), e, FLAG);''',
    r'''        out.setSpan(new ForegroundColorSpan(ragu ? WARNA_RAGU : WARNA_JAWABAN), e - bJwb.length(), e, FLAG);''',
    "warna jawaban")

j = ganti(j,
    r'''        for (String k : pecahKalimat(cara)) out.append("• ").append(rapikanRumus(k)).append("\n");''',
    r'''        if (ragu) tambahCatatanOranye(out, "⚠ ragu, cek sendiri");
        for (String k : pecahKalimat(cara)) out.append("• ").append(rapikanRumus(k)).append("\n");''',
    "baris butir penjelasan")

# =====================================================================
# GeminiVisionClient.java: aturan tag [RAGU]
# =====================================================================
g = ganti(g,
    r'''    + "Kalau bukan soal, rangkum isinya dengan singkat. Tulis rumus dengan simbol biasa, tanpa LaTeX.";''',
    r'''    + "RAGU: kalau kamu tidak yakin dengan jawaban sebuah soal (hitungannya rumit, tulisan di layar kurang jelas, atau pilihan jawabannya ambigu), tulis tag [RAGU] tepat setelah kalimat pembuka, contoh: Soal nomor 5 jawabannya C. [RAGU] lalu cara pengerjaannya. Kalau kamu yakin, jangan tulis tag itu. "
    + "Kalau bukan soal, rangkum isinya dengan singkat. Tulis rumus dengan simbol biasa, tanpa LaTeX.";''',
    "akhir ATURAN_SOAL")

# =====================================================================
# OverlayController.java: tombol "Salin kunci", status panel
# =====================================================================
o = ganti(o,
    r'''  private TextView resultView;
''',
    r'''  private TextView resultView;
  private Button tombolKunci; private String kunciKini = "";
''',
    "deklarasi resultView")

o = ganti(o,
    r'''      LinearLayout baris = new LinearLayout(ctx);''',
    r'''      tombolKunci = new Button(ctx);
      tombolKunci.setText("Salin kunci");
      tombolKunci.setAllCaps(false);
      tombolKunci.setTextSize(12);
      tombolKunci.setVisibility(View.GONE);
      tombolKunci.setOnClickListener(v -> {
        try {
          android.content.ClipboardManager cm = (android.content.ClipboardManager) ctx.getSystemService(Context.CLIPBOARD_SERVICE);
          cm.setPrimaryClip(android.content.ClipData.newPlainText("Kunci jawaban", kunciKini));
          tombolKunci.setText("Tersalin");
          ui.postDelayed(() -> tombolKunci.setText("Salin kunci"), 1500);
        } catch (Exception e) { tombolKunci.setText("Gagal"); }
      });

      LinearLayout baris = new LinearLayout(ctx);''',
    "baris pembuatan LinearLayout baris")

o = ganti(o,
    r'''      baris.addView(salin, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
''',
    r'''      baris.addView(salin, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
      baris.addView(tombolKunci, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1.4f));
''',
    "penambahan tombol Salin")

o = ganti(o,
    r'''    resultView.setText(JawabanFormatter.format(text));''',
    r'''    kunciKini = JawabanFormatter.kunciTeks(text);
    perbaruiTombolKunci();
    resultView.setText(JawabanFormatter.format(text, true));''',
    "baris resultView.setText di showPanel")

o = ganti(o,
    r'''org.json.JSONObject o = a.getJSONObject(i);''',
    r'''org.json.JSONObject o = a.getJSONObject(i);
kunciKini = JawabanFormatter.kunciTeks(o.getString("t")); perbaruiTombolKunci();''',
    "baris riwayat getJSONObject")

o = ganti(o,
    r'''  public void hidePanel() {''',
    r'''  public boolean panelTerbuka() {
    return panel != null && panel.isAttachedToWindow() && panel.getVisibility() == View.VISIBLE;
  }

  private void perbaruiTombolKunci() {
    if (tombolKunci != null) tombolKunci.setVisibility(kunciKini == null || kunciKini.isEmpty() ? View.GONE : View.VISIBLE);
  }

  public void hidePanel() {''',
    "awal hidePanel")

# =====================================================================
# AssistService.java: progres, layar menyala, getar, nomor hilang, susulan
# =====================================================================
a = ganti(a,
    r'''  private int sw, sh;
''',
    r'''  private int sw, sh;
  // Pemindaian banyak soal: halaman total, dan pindai susulan (hasil digabung, bukan diulang dari nol)
  private int totalHal = 0;
  private boolean bisaSusulan = false, adaSusulan = false, runSusulan = false;
''',
    "deklarasi sw, sh")

a = ganti(a,
    r'''    busy = true; if (!lanjut) { halaman = 0; ulang = 0; semua.setLength(0); jejakLalu = null; sudah.clear(); } lanjut = false;''',
    r'''    busy = true;
    if (!lanjut) {
      // Susulan: hasil lama tetap, hanya kalau ada nomor terlewat (atau batas halaman tercapai) dan panelnya masih terbuka.
      boolean tambah = bisaSusulan && semua.length() > 0 && overlay.panelTerbuka();
      halaman = 0; ulang = 0; jejakLalu = null; runSusulan = tambah;
      if (tambah) adaSusulan = true; else { semua.setLength(0); sudah.clear(); totalHal = 0; adaSusulan = false; }
      bisaSusulan = false;
    }
    lanjut = false;''',
    "baris busy = true di onCaptureRequested")

a = ganti(a,
    r'''GeminiVisionClient.konteks = halaman == 0 ? noInfo : ''',
    r'''GeminiVisionClient.konteks = halaman == 0 ? konteksAwal(noInfo, kt) : ''',
    "baris konteks")

a = ganti(a,
    r'''    b.setText("■ STOP");''',
    r'''    b.setText(teksStop());''',
    "teks tombol STOP")

a = ganti(a,
    r'''        android.view.WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
''',
    r'''        android.view.WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON,
''',
    "flag jendela tombol STOP")

a = ganti(a,
    r'''    String hasil = semua.length() > 0 ? semua.toString() : "Scan dihentikan.";
    if (semua.length() > 0) overlay.simpanRiwayat(hasil);
    overlay.showPanel(hasil);''',
    r'''    String hasil = semua.length() > 0 ? urutkan(semua.toString()) : "Scan dihentikan.";
    if (semua.length() > 0) overlay.simpanRiwayat(hasil);
    tentukanSusulan(false);
    overlay.showPanel(hasil);''',
    "isi akhiriScan")

a = ganti(a,
    r'''      overlay.showPanel(hasilSimpan + "\n\n(Layar yang sama: ini jawaban sebelumnya, tidak memakai kuota.)");''',
    r'''      tentukanSusulan(false);
      overlay.showPanel(hasilSimpan + "\n\n(Layar yang sama: ini jawaban sebelumnya, tidak memakai kuota.)");''',
    "panel layar yang sama")

a = ganti(a,
    r'''      tampilStop();
''',
    r'''      tampilStop();
      perbaruiStop();
''',
    "tampilStop di tanpaSoalBaru")

a = ganti(a,
    r'''    String hasil = semua.toString();
    ingat(hasil, true);''',
    r'''    String hasil = urutkan(semua.toString());
    ingat(hasil, true);''',
    "hasil akhir tanpaSoalBaru")

a = ganti(a,
    r'''    overlay.showPanel(hasil + "\n\n(" + catatan + ")");
    return true;''',
    r'''    overlay.showPanel(hasil + "\n\n(" + catatan + ")");
    tentukanSusulan(false);
    getar();
    return true;''',
    "panel akhir tanpaSoalBaru")

a = ganti(a,
    r'''if (tanpaSoalBaru(s)) return;
''',
    r'''if (tanpaSoalBaru(s)) return;
if (runSusulan && halaman == 0 && (s.contains("[TANPA_SOAL]") || s.contains("[SAMA]"))) { susulanKosong(); return; }
''',
    "pemanggilan tanpaSoalBaru di done")

a = ganti(a,
    r'''  halaman++; ulang = 0;
''',
    r'''  if (runSusulan && halaman == 0 && s.trim().isEmpty()) { susulanKosong(); return; }
  halaman++; totalHal++; ulang = 0;
''',
    "baris halaman++ di done")

a = ganti(a,
    r'''
tampilStop();
overlay.hidePanel();
''',
    r'''
tampilStop();
perbaruiStop();
overlay.hidePanel();
''',
    "tampilStop di done")

a = ganti(a,
    r'''mintaStop = false; sembunyiStop();
String tampil = semua.toString();''',
    r'''boolean dihentikan = mintaStop; mintaStop = false; sembunyiStop();
String tampil = urutkan(semua.toString());''',
    "awal tampilan akhir di done")

a = ganti(a,
    r'''. Ketuk bola lagi untuk lanjut.)";''',
    r'''. Biarkan panel ini terbuka, lalu ketuk bola untuk lanjut.)";''',
    "catatan batas halaman")

a = ganti(a,
    r'''overlay.showPanel(tampil);''',
    r'''overlay.showPanel(tampil);
tentukanSusulan(lagi && halaman >= MAKS_HALAMAN);
if (!dihentikan) getar();''',
    "showPanel(tampil)")

a = ganti(a,
    r'''  @Override
  public void onDestroy() {''',
    r'''  // ---- Pemindaian banyak soal: progres, getar, nomor terlewat, susulan ----
  private String teksStop() {
    return "■ STOP · hal. " + totalHal + " · " + sudah.size() + " soal";
  }

  private void perbaruiStop() {
    if (tombolStop != null) tombolStop.setText(teksStop());
  }

  @SuppressWarnings("deprecation")
  private void getar() {
    try {
      android.os.Vibrator v = (android.os.Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
      if (v == null || !v.hasVibrator()) return;
      long[] pola = { 0, 180, 120, 180 };
      if (Build.VERSION.SDK_INT >= 26) v.vibrate(android.os.VibrationEffect.createWaveform(pola, -1));
      else v.vibrate(pola, -1);
    } catch (Exception e) { }
  }

  // Ketukan berikutnya boleh menambah ke hasil ini kalau ada nomor terlewat atau batas halaman tercapai.
  private void tentukanSusulan(boolean batasTercapai) {
    bisaSusulan = batasTercapai || !JawabanFormatter.nomorHilang(semua.toString()).isEmpty();
  }

  // Pindai susulan yang tidak menemukan soal baru: tampilkan hasil yang ada dengan catatan.
  private void susulanKosong() {
    busy = false;
    overlay.setBubbleVisible(true);
    runSusulan = false;
    tentukanSusulan(false);
    overlay.showPanel(urutkan(semua.toString()) + "\n\n(Nomor yang dicari tidak terlihat di layar ini.)");
    getar();
  }

  // Konteks untuk layar pertama sebuah putaran. Pada pindai susulan hanya nomor yang terlewat yang dijawab.
  private String konteksAwal(String noInfo, String kt) {
    if (!runSusulan) return noInfo;
    java.util.List<Integer> h = JawabanFormatter.nomorHilang(semua.toString());
    if (!h.isEmpty()) {
      StringBuilder n = new StringBuilder();
      for (int i = 0; i < h.size() && i < 30; i++) { if (i > 0) n.append(", "); n.append(h.get(i)); }
      return "Ini pindai susulan. Jawab HANYA soal bernomor " + n + " kalau soalnya terlihat utuh di layar ini. Soal lain sudah dijawab sebelumnya, jangan ditulis lagi. Kalau tidak ada satu pun nomor itu di layar, balas HANYA [TANPA_SOAL]. ATURAN KHUSUS SUSULAN, mengalahkan aturan lain: jangan pernah menulis tag [LANJUT]. ";
    }
    return "Ini lanjutan dari pemindaian sebelumnya. Soal yang sudah dijawab sebelumnya (jangan dijawab ulang): " + kt + " Jawab hanya soal baru yang belum ada di situ, termasuk soal yang tadi terpotong dan sekarang sudah terlihat utuh. " + noInfo;
  }

  private static class Blok {
    int no; String teks;
    Blok(int n, String t) { no = n; teks = t; }
  }

  // Setelah pindai susulan, susun ulang blok jawaban menurut nomor soal.
  private String urutkan(String s) {
    if (!adaSusulan) return s;
    java.util.regex.Matcher m = POLA_BLOK.matcher(s);
    java.util.List<Integer> mulai = new java.util.ArrayList<>();
    java.util.List<Integer> nomor = new java.util.ArrayList<>();
    while (m.find()) {
      mulai.add(m.start());
      int n;
      try { n = Integer.parseInt(m.group(1)); } catch (Exception e) { n = Integer.MAX_VALUE; }
      nomor.add(n);
    }
    if (mulai.size() < 2) return s;
    java.util.List<Blok> b = new java.util.ArrayList<>();
    for (int i = 0; i < mulai.size(); i++) {
      int akhir = i + 1 < mulai.size() ? mulai.get(i + 1) : s.length();
      b.add(new Blok(nomor.get(i), s.substring(mulai.get(i), akhir).trim()));
    }
    java.util.Collections.sort(b, new java.util.Comparator<Blok>() {
      @Override public int compare(Blok x, Blok y) { return Integer.compare(x.no, y.no); }
    });
    StringBuilder o = new StringBuilder(s.substring(0, mulai.get(0)).trim());
    for (Blok x : b) { if (o.length() > 0) o.append("\n\n"); o.append(x.teks); }
    return o.toString();
  }

  @Override
  public void onDestroy() {''',
    "awal onDestroy")

# =====================================================================
# AndroidManifest.xml: izin getar
# =====================================================================
izin = '<uses-permission android:name="android.permission.VIBRATE" />'
mf_baru = None
if os.path.exists(MF):
    mf = baca(MF)
    if "android.permission.VIBRATE" not in mf:
        mf_baru, n = re.subn(r"(?m)^([ \t]*)(<application\b)", lambda m: m.group(1) + izin + "\n" + m.group(1) + m.group(2), mf, count=1)
        if n != 1:
            mf_baru = None
            print("PERHATIAN: tag <application> tidak ditemukan di %s. Tambahkan sendiri:\n  %s" % (MF, izin))
else:
    print("PERHATIAN: %s tidak ditemukan. Pastikan AndroidManifest.xml punya:\n  %s" % (MF, izin))

# cadangan dulu, baru tulis
for p, t in ((AS, a), (OC, o), (JF, j), (GV, g)):
    tulis(p + ".bak3", baca(p))
    tulis(p, t)
if mf_baru is not None:
    tulis(MF + ".bak3", baca(MF))
    tulis(MF, mf_baru)
    print("Izin VIBRATE ditambahkan ke AndroidManifest.xml.")

print("Selesai. Cadangan: AssistService.java.bak3, OverlayController.java.bak3, JawabanFormatter.java.bak3, GeminiVisionClient.java.bak3")
print("Tinggal commit, push, tunggu build, pasang APK.")
