package com.nazril.asisten;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.RadialGradient;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaCodecList;
import android.media.MediaFormat;
import android.media.ExifInterface;
import android.media.MediaMuxer;
import android.net.Uri;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.text.Spannable;
import android.text.SpannableString;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.text.Layout;
import android.text.style.ForegroundColorSpan;
import android.view.Surface;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Random;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * Pembuat video 2D: menggambar tiap frame dengan Canvas (karakter robot kotak, latar bertekstur,
 * properti seperti HP/buku/lampu), lalu meng-encode ke MP4 (H.264 + AAC narasi TTS).
 * Resolusi 480p-2160p, rasio 1:1 / 16:9 / 9:16 / 4:5, FPS 24/30/60, durasi sampai 10 menit.
 */
public class Video2D {

  /** Pengaturan render: resolusi (sisi pendek), rasio, kualitas, FPS, durasi. */
  public static class Settings {
    public int shortSide = 720;          // 480, 720, 1080, 1440, 2160
    public String aspect = "9:16";       // 1:1, 16:9, 9:16, 4:5
    public String quality = "Medium";    // Low, Medium, High, Ultra
    public int fps = 30;                 // 24, 30, 60
    public int durSec = 0;               // 0 = otomatis (mengikuti narasi), selain itu durasi minimal total
    public String host = "pria";         // pembawa cerita: robot | pria | wanita (manusia berjalan kiri-kanan)
    public String voice = "auto";        // suara narator: auto | pria | wanita | ceria | berat | normal
    public boolean ambience = true;      // suara latar tipis (burung, jangkrik, angin, dst.)
    public boolean musik = true;         // musik latar tipis buatan kode (pad lembut + denting kotak musik)
    public float musikVol = 0.09f;       // kekerasan musik latar (0..0.12)
    public float ambVol = 0.05f;         // kekerasan suara latar (0..1), kecil supaya narasi tetap jelas

    // ---- latar belakang (dipilih pengguna lewat tombol Ganti Latar)
    public String bgMode = "auto";       // auto = AI memilih per adegan | tema = satu tema untuk semua adegan | gambar = foto sendiri | warna = warna polos
    public String bgTema = "hutan";      // dipakai jika bgMode == "tema" (lihat VideoScriptAi.BGS)
    public int bgWarna = 0xFF1E3A8A;     // dipakai jika bgMode == "warna"
    public String bgPath = null;         // berkas gambar latar (salinan di penyimpanan aplikasi)
    public float bgZoom = 1f;            // 1..3 (1 = pas menutupi layar)
    public float bgX = 0f, bgY = 0f;     // geser -1..1 (berlaku bila gambar lebih besar dari layar setelah zoom)
    // ---- subtitle (kartu teks) dan volume narasi; nilai bawaan = tampilan lama, jadi UI lama tetap jalan
    public float narVol = 1f;            // kekerasan narasi (0..2,5); musik dan suara latar punya pengaturan sendiri di atas
    public float subUkuran = 1f;         // skala ukuran teks subtitle (0,6..1,6); teks otomatis mengecil bila tidak muat di kartu
    public int subWarna = 0;             // 0 = otomatis; selain itu warna teks 0xRRGGBB
    public boolean subTepi = false;      // garis tepi teks supaya terbaca di latar apa pun
    public String subFont = "tebal";     // tebal | normal | serif | mono
    public String labelIsi = "auto";     // label adegan isi di atas layar: auto (CERITA bila video menceritakan satu tokoh, selain itu MATERI) | teks bebas

    // ---- gaya cerita seri (video cerita bersambung: label "BAGIAN 1/3", judul besar emas, tampilan sinematik)
    public String gaya = "standar";      // standar = tampilan lama | seri = gaya cerita seri
    public String judul = "";            // judul besar di awal video (kosong = dibuat otomatis dari kalimat pertama)
    public int seriBagian = 0;           // nomor bagian video ini (1..seriTotal); 0 = cerita lengkap dalam satu video
    public int seriTotal = 0;            // jumlah seluruh bagian seri; bila seriBagian < seriTotal, akhir video memberi petunjuk "LANJUT KE BAGIAN n"
    public String seriNama = "";         // nama seri (teks kecil di bawah judul), mis. "Kemeja Wawancara"

    public int w() { return dim(true); }
    public int h() { return dim(false); }
    private int dim(boolean wd) {
      String[] a = aspect.split(":");
      double aw = Double.parseDouble(a[0]), ah = Double.parseDouble(a[1]);
      double w, h;
      if (aw >= ah) { h = shortSide; w = shortSide * aw / ah; } else { w = shortSide; h = shortSide * ah / aw; }
      return ((int) Math.round(wd ? w : h)) & ~1;
    }
    public int bitrate() {
      double bpp = "Low".equals(quality) ? 0.05 : "High".equals(quality) ? 0.14 : "Ultra".equals(quality) ? 0.22 : 0.09;
      return (int) Math.min(60_000_000L, Math.max(500_000L, (long) (w() * (double) h() * fps * bpp)));
    }
    public String label() { return shortSide + "p " + aspect + " " + fps + "fps " + quality; }
  }

  public interface Callback {
    void onProgress(int pct, String msg);
  }

  private static final int SR = 44100;
  private static final String AVC = "video/avc";

  // ============================================================ dukungan perangkat

  private static MediaCodecInfo findEncoder() {
    for (MediaCodecInfo ci : new MediaCodecList(MediaCodecList.REGULAR_CODECS).getCodecInfos()) {
      if (!ci.isEncoder()) continue;
      for (String t : ci.getSupportedTypes()) if (AVC.equalsIgnoreCase(t)) return ci;
    }
    return null;
  }

  /** true jika encoder H.264 di HP ini sanggup menghasilkan ukuran + fps tersebut. */
  public static boolean isSupported(int w, int h, int fps) {
    try {
      MediaCodecInfo ci = findEncoder();
      if (ci == null) return false;
      MediaCodecInfo.VideoCapabilities vc = ci.getCapabilitiesForType(AVC).getVideoCapabilities();
      return vc.isSizeSupported(w, h) && vc.areSizeAndRateSupported(w, h, fps);
    } catch (Throwable t) {
      return false;
    }
  }

  // ============================================================ latar pilihan pengguna

  /** Sisi terpanjang gambar latar yang disimpan/dipakai render (cukup untuk 1080p + zoom). */
  public static final int LATAR_MAX = 2560;

  /**
   * Mengganti bg tiap adegan sesuai pilihan pengguna (Settings.bgMode).
   * "kustom" = gambar atau warna polos buatan pengguna, digambar oleh Painter.drawKustom
   * sebagai lapisan paling bawah (sebelum tokoh, properti, teks).
   */
  /** Hewan pendamping hanya muncul kalau teks adegan menyebut hewannya; selain itu "none". */
  static String chrNama(VideoScriptAi.Scene sc) {
    String t = sc == null || sc.text == null ? "" : sc.text.toLowerCase(java.util.Locale.ROOT);
    if (java.util.regex.Pattern.compile("\\bburung hantu\\b").matcher(t).find()) return "hantu";
    String[][] daftar = {{"rusa", "rusa"}, {"kelinci", "kelinci"}, {"tupai", "tupai"}, {"beruang", "beruang"},
        {"kucing", "kucing"}, {"anjing", "anjing"}, {"ayam", "ayam"}, {"kambing", "kambing"}, {"(?:sapi|kerbau)", "sapi"},
        {"(?:bebek|itik)", "bebek"}, {"burung", "burung"}, {"gajah", "gajah"}, {"singa", "singa"}};
    for (String[] d : daftar) {
      if (java.util.regex.Pattern.compile("\\b" + d[0] + "\\b").matcher(t).find()) return d[1];
    }
    return "none";
  }


  // ============================================================ PERPUSTAKAAN PROPERTI BERBASIS KATA
  /*
   * CARA MENAMBAH BENDA BARU (cukup 1 atau 2 langkah):
   *  1) Tambah SATU baris di PROP_KATA: {"kata1|kata2|frasa", "kunci"}.
   *     Kalau benda itu belum ada gambarnya, pakai kunci "label:Nama" -> otomatis tampil sebagai
   *     lencana berlabel (ikon + nama), jadi tidak pernah kosong dan tidak perlu menggambar dulu.
   *  2) (Opsional) Supaya gambarnya bagus, tambah satu "case" baru di Painter.drawProp2 dengan kunci yang sama.
   * Urutan baris tidak penting: yang dipilih adalah benda yang disebut PALING AWAL di kalimat adegan.
   * Kalau tidak ada kata yang cocok, ilustrasi bawaan AI (HP, buku, lampu, dst.) dipakai seperti biasa.
   */
  static final String[][] PROP_KATA = {
      // musik
      {"gitar|gitaris|ukulele", "guitar"},
      {"piano|keyboard musik|organ", "piano"},
      {"drum|genderang|drummer", "drum"},
      {"mikrofon|mic|bernyanyi|menyanyi|menyanyikan|nyanyian|karaoke|podcast|siaran", "mic"},
      {"musik|lagu|nada|melodi|bersenandung", "music"},
      // olahraga & penghargaan
      {"bola|sepak bola|sepakbola|basket|futsal", "ball"},
      {"piala|juara|kejuaraan|trofi|kemenangan|memenangkan", "trophy"},
      // sehari-hari
      {"kopi|teh|secangkir|cangkir", "coffee"},
      {"kue|tart|ulang tahun", "cake"},
      {"hadiah|kado|bingkisan", "gift"},
      {"mobil|kendaraan|taksi", "car"},
      {"sepeda|bersepeda", "bike"},
      {"rumah|pondok|gubuk|pulang kampung", "house"},
      {"kamera|memotret|selfie|fotografer", "camera"},
      {"laptop|komputer|pemrograman|coding|ngoding", "laptop"},
      {"kunci|anak kunci", "key"},
      {"gembok|digembok|terkunci", "lock"},
      {"jam dinding|jam tangan|arloji|alarm|tepat waktu", "clock"},
      {"uang|koin|gaji|duit|rupiah|tabungan|menabung|harga", "money"},
      {"payung|berteduh", "umbrella"},
      {"roket|antariksa|meluncur ke angkasa", "rocket"},
      {"matahari|mentari|terik", "sun"},
      {"rembulan|bulan purnama|bulan sabit", "moon"},
      {"bunga|mawar|kembang", "flower"},
      {"api unggun|kebakaran|menyala|membakar|bara", "fire"},
      {"tetes air|setetes|embun", "drop"},
      {"bendera|merah putih|upacara", "flag"},
      {"kaca pembesar|menyelidik|meneliti|penelitian|investigasi|detektif", "magnifier"},
      {"pesawat|terbang ke|bandara", "plane"},
      {"pizza|makanan|memasak|lapar", "food"},
      // benda tambahan (semua sudah punya gambar di drawProp2); benda baru tanpa gambar cukup pakai "label:Nama"
      {"gunting", "gunting"},
      {"palu", "palu"},
      {"sepatu", "sepatu"},
      {"topi", "topi"},
      {"tas|ransel", "tas"},
      {"kursi", "kursi"},
      {"meja", "meja"},
      {"pensil|pulpen", "pensil"},
      {"kacamata", "kacamata"},
      {"tenda", "tenda"},
      {"perahu|kapal", "perahu"},
      {"kereta", "kereta"},
      {"jaket|baju|pakaian", "baju"},
      {"surat|amplop", "surat"},
      {"peta", "peta"},
      {"senter|lampu senter", "senter"},
      {"tongkat", "tongkat"},
      {"keranjang", "keranjang"},
      {"ember", "ember"},
      {"sapu", "sapu"},
      {"pisau|golok", "pisau"},
      {"cangkul|sekop", "cangkul"},
      {"jaring|pancing", "pancing"},
      {"obat|vitamin", "obat"},
      {"cincin|kalung|perhiasan", "perhiasan"},
      {"mahkota", "mahkota"},
      {"pedang|perisai", "pedang"},
      {"permen|cokelat|es krim", "camilan"},
      {"televisi|tv", "tv"},
      {"radio", "radio"},
      {"papan tulis", "papan"},
      {"telur", "telur"},
      {"roti", "roti"},
      {"buah|apel|mangga|pisang", "buah"},
  };
  private static java.util.regex.Pattern[] propPola = null;

  /** Properti yang cocok dengan kalimat adegan (benda yang disebut paling awal), atau null kalau tidak ada. */
  static String propDari(VideoScriptAi.Scene sc) {
    if (sc == null || sc.text == null) return null;
    if (propPola == null) {
      java.util.regex.Pattern[] pl = new java.util.regex.Pattern[PROP_KATA.length];
      for (int i = 0; i < pl.length; i++) {
        pl[i] = java.util.regex.Pattern.compile("(?<![\\p{L}\\p{N}])(" + PROP_KATA[i][0] + ")(?![\\p{L}\\p{N}])");
      }
      propPola = pl;
    }
    String t = sc.text.toLowerCase(Locale.ROOT);
    int best = Integer.MAX_VALUE;
    String hasil = null;
    for (int i = 0; i < propPola.length; i++) {
      java.util.regex.Matcher mt = propPola[i].matcher(t);
      if (mt.find() && mt.start() < best) { best = mt.start(); hasil = PROP_KATA[i][1]; }
    }
    return hasil;
  }

  /** Dipanggil sekali sebelum render: benda yang disebut di dialog menggantikan ilustrasi pilihan AI. */
  static void terapkanProp(List<VideoScriptAi.Scene> scenes) {
    for (VideoScriptAi.Scene s : scenes) {
      String k = propDari(s);
      if (k != null) s.visual = k;
    }
  }


  // ============================================================ LATAR OTOMATIS DARI DIALOG
  /** Kunci latar tambahan yang digambar Painter.drawLokasi (tidak ada di daftar VideoScriptAi). */
  static final String[][] LOKASI_KATA = {
      // latar tambahan (digambar di lokasiIsi); baris di atas menang kalau kata pemicunya sama-sama muncul
      {"taman bermain|ayunan|perosotan|jungkat-jungkit|jungkat jungkit", "taman_bermain"},
      {"peternakan|lumbung|kandang ayam|kandang sapi|ternak|peternak|domba|kambing|sapi", "peternakan"},
      {"bioskop|menonton film|nonton film|layar lebar|layar bioskop", "bioskop"},
      {"bengkel|montir|servis motor|mengelas|las besi|tambal ban", "bengkel"},
      {"pabrik|cerobong|industri|perakitan|konveyor|mesin produksi", "pabrik"},
      {"berlayar|dek kapal|kapal pesiar|di atas kapal|nakhoda|nahkoda|pelayaran", "kapal"},
      {"mercusuar|menara suar|menara api", "mercusuar"},
      {"hutan lebat|rimbun|belantara|rimba raya|hutan rimba", "hutan_lebat"},
      {"hutan hujan|hutan tropis|rimba tropis|hutan basah|lembap", "hutan_hujan"},
      {"pohon tinggi|pohon-pohon tinggi|pohon raksasa|pohon menjulang|menjulang tinggi|pohon besar", "hutan_tinggi"},
      {"sawah|petani|padi|ladang|bercocok tanam|pematang", "sawah"},
      {"danau|telaga|memancing", "danau"},
      {"pasar|pedagang|berbelanja|warung|jajanan", "pasar"},
      {"taman|bangku taman|piknik|air mancur", "taman"},
      {"gua|goa|terowongan|stalaktit|tambang", "gua"},
      {"hutan ajaib|hutan sihir|hutan peri|jamur raksasa|jamur ajaib", "hutan_ajaib"},
      {"dunia fantasi|negeri awan|negeri ajaib|dunia sihir|penyihir|sihir|peri|naga|ajaib", "fantasi"},
      {"bandara|landasan pacu|terminal|pilot|pramugari|pesawat mendarat", "bandara"},
      {"stasiun|kereta api|rel kereta|peron|masinis", "stasiun"},
      {"kantor|rapat|karyawan|atasan|meja kerja|rekan kerja", "kantor"},
      {"restoran|kafe|kedai|pelayan|makan malam|koki", "restoran"},
      {"toko|swalayan|minimarket|supermarket|kasir|belanja", "toko"},
      {"laboratorium|ilmuwan|eksperimen|percobaan|reaksi kimia|tabung reaksi", "laboratorium"},
      {"kolam renang|berenang|renang", "kolam_renang"},
      {"lapangan|stadion|pertandingan|turnamen|bermain bola|suporter", "lapangan"},
      {"panggung|konser|penonton|pertunjukan|festival|bernyanyi di depan", "panggung"},
      {"kebun binatang|kandang|singa|gajah|jerapah", "kebun_binatang"},
      {"masjid|gereja|pura|vihara|kuil|tempat ibadah|salat|sholat|beribadah", "ibadah"},
      {"bawah laut|menyelam|terumbu karang|ikan paus|dasar laut|samudra", "bawah_laut"},
      {"air terjun|curug|tebing", "air_terjun"},
      {"gunung berapi|lava|letusan|kawah|vulkanik", "gunung_api"},
      {"rawa|buaya|lumpur|payau|mangrove", "rawa"},
      {"savana|padang rumput|safari|zebra", "savana"},
      {"pelabuhan|dermaga|kapal laut|nelayan|kontainer", "pelabuhan"},
      {"berkemah|perkemahan|kemah|tenda", "perkemahan"},
      {"jembatan|menyeberang|sungai deras", "jembatan"},
      {"kota|gedung|perkotaan|jalan raya|metropolitan|macet", "kota"},
      {"sekolah|guru|murid|siswa|kampus|upacara bendera", "sekolah"},
      // kunci latar lama (VideoScriptAi) yang sebelumnya hanya muncul kalau AI memilihnya; sekarang bisa dipicu kata di dialog
      {"kelas|ruang kelas|papan tulis", "kelas"},
      {"kamar|tempat tidur|bangun tidur|kasur", "kamar"},
      {"dapur|kompor|memasak di", "dapur"},
      {"ruang tamu|sofa|ruang keluarga", "ruang_tamu"},
      {"perpustakaan|rak buku|buku-buku", "perpustakaan"},
      {"klinik|dokter|rumah sakit|pasien|periksa kesehatan|memeriksakan", "klinik"},
      {"halaman|pekarangan|teras", "halaman"},
      {"trotoar|persimpangan|zebra cross", "jalan"},
      {"desa|kampung|pedesaan|jalan setapak|jalan desa", "desa"},   // jalan setapak = jalan desa, bukan jalan kota
      {"sungai|aliran sungai|tepi sungai", "sungai"},
      {"padang hijau|padang bunga|padang terbuka", "padang"},
      {"pulau|pulau terpencil|terdampar", "pulau"},
      {"pantai|laut|ombak|pasir putih|berselancar", "pantai"},
      {"gunung|pendakian|mendaki|puncak gunung", "gunung"},
      {"gurun|padang pasir|unta|oasis", "gurun"},
      {"luar angkasa|antariksa|planet|galaksi|astronot|bulan purnama", "angkasa"},
      {"istana|kerajaan|raja|ratu|putri|pangeran|kastil", "istana"},
      {"salju|bersalju|musim dingin|kutub", "salju"},
      {"hujan|badai|gerimis|petir", "hujan"},
  };
  /** Latar luar ruangan yang aman dipakai untuk memutar latar (anti-bosan). */
  static final String[] ROTASI = {"hutan_hujan", "hutan_tinggi", "hutan_lebat", "sawah", "danau", "taman", "gunung", "pantai", "savana", "air_terjun", "perkemahan", "jembatan", "peternakan", "taman_bermain", "mercusuar"};
  /** Latar adegan luar ruangan milik VideoScriptAi.ADEGAN yang ikut bergeser saat tokoh berjalan (desa sudah bergeser sendiri). */
  static boolean adeganLuar(String bg) {
    return "halaman".equals(bg) || "ladang".equals(bg) || "jalan".equals(bg) || "taman".equals(bg)
        || "pasar".equals(bg) || "pantai".equals(bg) || "angkasa".equals(bg);
  }
  static boolean adaLokasi(String bg) {
    if (bg == null || VideoScriptAi.ADEGAN.contains(bg) || VideoScriptAi.FOREST.contains(bg)) return false;   // kunci yang sudah punya gambar lama tidak ditimpa
    for (String[] l : LOKASI_KATA) if (l[1].equals(bg)) return true;
    return false;
  }
  private static java.util.regex.Pattern[] lokPola = null;

  /** Hanya di mode latar "auto": kalau dialog menyebut tempat, latar adegan mengikuti. Pilihan pengguna tidak disentuh. */

  // ============================================================ WAKTU (malam / senja / pagi) DARI DIALOG
  /** 0 = tidak disebut, 1 = malam, 2 = senja, 3 = pagi. Sapaan ("selamat malam") tidak dihitung. */
  private static final java.util.HashMap<String, Integer> WAKTU_CACHE = new java.util.HashMap<>();
  static int waktuDari(String text) {
    if (text == null) return 0;
    synchronized (WAKTU_CACHE) {
      Integer cached = WAKTU_CACHE.get(text);
      if (cached != null) return cached;
    }
    int r = hitungWaktu(text);
    synchronized (WAKTU_CACHE) { if (WAKTU_CACHE.size() > 200) WAKTU_CACHE.clear(); WAKTU_CACHE.put(text, r); }
    return r;
  }
  private static int hitungWaktu(String text) {
    String t = text.toLowerCase(Locale.ROOT).replaceAll("selamat (pagi|siang|sore|malam)", " ");
    String[] pola = {"malam|tengah malam|gelap gulita|bulan purnama|bintang-bintang|larut",
        "senja|sore|matahari terbenam|petang|magrib|maghrib",
        "pagi|fajar|subuh|matahari terbit|sunrise"};
    int best = Integer.MAX_VALUE, hasil = 0;
    for (int i = 0; i < pola.length; i++) {
      java.util.regex.Matcher mt = java.util.regex.Pattern.compile("(?<![\\p{L}\\p{N}])(" + pola[i] + ")(?![\\p{L}\\p{N}])").matcher(t);
      if (mt.find() && mt.start() < best) { best = mt.start(); hasil = i + 1; }
    }
    return hasil;
  }
  static boolean latarDalam(String bg) {
    return "kamar".equals(bg) || "dapur".equals(bg) || "ruang_tamu".equals(bg) || "kelas".equals(bg) || "perpustakaan".equals(bg)
        || "klinik".equals(bg) || "kantor".equals(bg) || "restoran".equals(bg) || "toko".equals(bg) || "laboratorium".equals(bg)
        || "bioskop".equals(bg) || "bengkel".equals(bg);
  }
  /** Latar yang sudah punya suasana waktunya sendiri: tidak diberi lapisan waktu. */
  static boolean tanpaWaktu(String bg) {
    return bg == null || "kustom".equals(bg) || "pulau".equals(bg) || "angkasa".equals(bg) || "gua".equals(bg) || "panggung".equals(bg)
        || "bioskop".equals(bg) || "hutan_ajaib".equals(bg) || "gunung_api".equals(bg) || "bawah_laut".equals(bg) || "perkemahan".equals(bg) || "fantasi".equals(bg)
        || VideoScriptAi.FOREST.contains(bg);
  }


  /** True kalau naskah menceritakan satu tokoh bernama (nama berhuruf kapital muncul di tengah kalimat pada banyak adegan). */
  static boolean ceritaTokoh(List<VideoScriptAi.Scene> sc) {
    if (sc == null || sc.size() < 4) return false;
    java.util.HashMap<String, Integer> hit = new java.util.HashMap<>();
    for (VideoScriptAi.Scene s : sc) {
      if (s == null || s.text == null) continue;
      java.util.HashSet<String> ada = new java.util.HashSet<>();
      String[] w = s.text.trim().split("\\s+");
      for (int i = 1; i < w.length; i++) {
        String x = w[i].replaceAll("[^\\p{L}]", "");
        if (x.length() < 3 || !Character.isUpperCase(x.charAt(0))) continue;
        if (w[i - 1].matches(".*[.!?]$")) continue;     // awal kalimat: belum tentu nama
        ada.add(x);
      }
      for (String x : ada) { Integer v = hit.get(x); hit.put(x, v == null ? 1 : v + 1); }
    }
    for (Integer v : hit.values()) if (v >= 3 && v * 100 >= sc.size() * 30) return true;
    return false;
  }

  // ============================================================ TOKOH PENDAMPING MANUSIA DARI DIALOG
  /*
   * Kalau dialog menyebut orang (ibu, ayah, guru, petani, ...), tokoh itu digambar di samping tokoh utama,
   * saling berhadapan. Tiap baris: {kata pemicu, "pria"/"wanita", rambut, baju, celana/rok, aksesori, skala tubuh}.
   * Aksesori: celemek, caping, kacamata, jas, mahkota, toque, atau null. Tambah baris baru untuk orang lain.
   */
  static final Object[][] NPC_TABLE = {
      {"ibu|bunda|mama|emak|mamak", "wanita", 0xFF3B2A20, 0xFFF97316, 0xFF0EA5E9, "celemek", 1.0f},
      {"ayah|bapak|papa|abah", "pria", 0xFF1F2937, 0xFF15803D, 0xFF1E293B, null, 1.0f},
      {"kakek", "pria", 0xFFE5E7EB, 0xFF78716C, 0xFF44403C, null, 0.95f},
      {"nenek", "wanita", 0xFFE5E7EB, 0xFF8B5CF6, 0xFF475569, null, 0.92f},
      {"guru|ustaz|dosen", "wanita", 0xFF3B2A20, 0xFF0D9488, 0xFF334155, "kacamata", 1.0f},
      {"petani", "pria", 0xFF1F2937, 0xFF92400E, 0xFF57534E, "caping", 1.0f},
      {"nelayan", "pria", 0xFF1F2937, 0xFF0EA5E9, 0xFF1E3A8A, "caping", 1.0f},
      {"dokter|perawat", "wanita", 0xFF3B2A20, 0xFFFFFFFF, 0xFF0F766E, "jas", 1.0f},
      {"ilmuwan|peneliti", "pria", 0xFF1F2937, 0xFFFFFFFF, 0xFF334155, "jas", 1.0f},
      {"koki|juru masak", "pria", 0xFF1F2937, 0xFFFFFFFF, 0xFF334155, "toque", 1.0f},
      {"pedagang|penjual|pelayan|kasir", "pria", 0xFF1F2937, 0xFFDC2626, 0xFF1E293B, "celemek", 1.0f},
      {"raja|pangeran", "pria", 0xFF1F2937, 0xFF7C2D12, 0xFF1E1B4B, "mahkota", 1.0f},
      {"ratu|putri", "wanita", 0xFF3B2A20, 0xFFDB2777, 0xFF7C3AED, "mahkota", 1.0f},
      {"adik|anak kecil|anak-anak|anak", "pria", 0xFF1F2937, 0xFFFACC15, 0xFF2563EB, null, 0.66f},
      {"teman|sahabat|kawan", "wanita", 0xFF3B2A20, 0xFF8B5CF6, 0xFF0EA5E9, null, 1.0f},
      // keluarga
      {"kakak|abang|mas", "pria", 0xFF1F2937, 0xFF0EA5E9, 0xFF334155, null, 1.0f},
      {"tante|bibi|bude|budhe", "wanita", 0xFF3B2A20, 0xFFEC4899, 0xFF0F766E, null, 1.0f},
      {"paman|om|pakde", "pria", 0xFF1F2937, 0xFFA16207, 0xFF1E293B, null, 1.0f},
      {"bayi|cucu", "wanita", 0xFF3B2A20, 0xFFFDA4AF, 0xFFFDA4AF, null, 0.45f},
      {"tetangga|warga", "pria", 0xFF1F2937, 0xFF16A34A, 0xFF44403C, null, 1.0f},
      // sekolah dan kantor
      {"murid|siswa|pelajar", "pria", 0xFF1F2937, 0xFFFFFFFF, 0xFFDC2626, null, 0.8f},
      {"pustakawan", "wanita", 0xFF3B2A20, 0xFF7C3AED, 0xFF475569, "kacamata", 1.0f},
      {"bos|atasan|direktur|manajer", "pria", 0xFF1F2937, 0xFF1E3A8A, 0xFF0F172A, "dasi,kacamata", 1.0f},
      {"karyawan|pegawai|rekan kerja|sekretaris", "wanita", 0xFF3B2A20, 0xFF0EA5E9, 0xFF334155, "dasi", 1.0f},
      // profesi
      {"polisi|satpam", "pria", 0xFF1F2937, 0xFF2563EB, 0xFF1E293B, "topi_polisi", 1.0f},
      {"tentara|prajurit|serdadu", "pria", 0xFF1F2937, 0xFF4D7C0F, 0xFF3F6212, "helm", 1.0f},
      {"pilot|kapten", "pria", 0xFF1F2937, 0xFFFFFFFF, 0xFF1E3A8A, "topi_polisi,dasi", 1.0f},
      {"pramugari", "wanita", 0xFF3B2A20, 0xFF1D4ED8, 0xFF1E3A8A, "dasi", 1.0f},
      {"tukang|pekerja|kuli|montir|buruh", "pria", 0xFF1F2937, 0xFFF97316, 0xFF44403C, "helm,rompi", 1.0f},
      {"kurir|pengantar|sopir|supir", "pria", 0xFF1F2937, 0xFFF97316, 0xFF1E293B, "rompi", 1.0f},
      {"pelukis|seniman", "pria", 0xFF1F2937, 0xFF0D9488, 0xFF57534E, "baret", 1.0f},
      {"penyanyi|musisi|artis|bintang tamu", "wanita", 0xFF3B2A20, 0xFFA855F7, 0xFFDB2777, null, 1.0f},
      {"atlet|pemain|pelatih|wasit|suporter", "pria", 0xFF1F2937, 0xFFEF4444, 0xFFFFFFFF, null, 1.0f},
      {"ustaz|kiai|kyai|imam|ulama", "pria", 0xFFE5E7EB, 0xFFF8FAFC, 0xFFF8FAFC, "peci,janggut", 1.0f},
      {"pendaki|petualang|penjelajah", "pria", 0xFF1F2937, 0xFFEA580C, 0xFF57534E, null, 1.0f},
      // dongeng
      {"penyihir|tukang sihir|nenek sihir", "wanita", 0xFF1F2937, 0xFF6D28D9, 0xFF4C1D95, "topi_penyihir", 1.0f},
      {"peri", "wanita", 0xFFFDE68A, 0xFFF9A8D4, 0xFFC4B5FD, null, 0.7f},
      {"pahlawan|jagoan|ksatria", "pria", 0xFF1F2937, 0xFFEF4444, 0xFF1D4ED8, null, 1.0f},
      {"pencuri|penjahat|perampok", "pria", 0xFF111827, 0xFF1F2937, 0xFF111827, null, 1.0f},
      {"kakek tua|orang tua bijak|tetua", "pria", 0xFFE5E7EB, 0xFF92400E, 0xFF44403C, "janggut", 0.95f},
      // tambahan
      {"astronot", "pria", 0xFF1F2937, 0xFFF8FAFC, 0xFFE2E8F0, "astronot", 1.0f},
      {"nahkoda|nakhoda|pelaut|awak kapal", "pria", 0xFF1F2937, 0xFFFFFFFF, 0xFF1E3A8A, "topi_pelaut", 1.0f},
      {"bajak laut|perompak", "pria", 0xFF111827, 0xFF7F1D1D, 0xFF111827, "bajak", 1.0f},
      {"koboi|gembala|peternak", "pria", 0xFF1F2937, 0xFFB91C1C, 0xFF1E3A8A, "topi_koboi", 1.0f},
      {"badut", "pria", 0xFFF97316, 0xFFFACC15, 0xFFEF4444, "badut", 1.0f},
      {"pesulap", "pria", 0xFF111827, 0xFF111827, 0xFF111827, "topi_penyihir,dasi", 1.0f},
      {"pengantin", "wanita", 0xFF3B2A20, 0xFFFFFFFF, 0xFFF8FAFC, null, 1.0f},
      {"penari", "wanita", 0xFF3B2A20, 0xFFF43F5E, 0xFFFACC15, null, 1.0f},
      {"wartawan|reporter|jurnalis|fotografer", "pria", 0xFF1F2937, 0xFF475569, 0xFF1E293B, null, 1.0f},
      {"hakim|pengacara|jaksa", "pria", 0xFF111827, 0xFF111827, 0xFF111827, "dasi", 1.0f},
      {"pemadam", "pria", 0xFF1F2937, 0xFFDC2626, 0xFF1F2937, "helm", 1.0f},
      {"bidan", "wanita", 0xFF3B2A20, 0xFFF9A8D4, 0xFFF9A8D4, null, 1.0f},
      {"berhijab|berjilbab|muslimah|santriwati", "wanita", 0xFF3B2A20, 0xFF0EA5E9, 0xFF334155, "kerudung", 1.0f},
      {"tukang kebun|penjaga kebun", "pria", 0xFF1F2937, 0xFF16A34A, 0xFF44403C, "caping", 1.0f},
      {"remaja|pemuda|pemudi", "pria", 0xFF1F2937, 0xFF06B6D4, 0xFF1E293B, null, 0.9f},
      {"petugas|penjaga", "pria", 0xFF1F2937, 0xFF0EA5E9, 0xFF1E293B, "topi_polisi", 1.0f},
      {"tabib|dukun|resi|pertapa", "pria", 0xFFE5E7EB, 0xFFFFFFFF, 0xFFE2E8F0, "janggut", 0.95f},
  };
  private static java.util.regex.Pattern[] npcPola = null;
  private static final java.util.HashMap<String, Object[]> NPC_CACHE = new java.util.HashMap<>();
  private static final Object[] NPC_TIDAK_ADA = new Object[0];

  /** Tokoh pendamping yang disebut paling awal di kalimat adegan, atau null. */
  static Object[] npcDari(String text) {
    if (text == null) return null;
    Object[] hit;
    synchronized (NPC_CACHE) { hit = NPC_CACHE.get(text); }
    if (hit == null) {
      if (npcPola == null) {
        java.util.regex.Pattern[] pl = new java.util.regex.Pattern[NPC_TABLE.length];
        for (int i = 0; i < pl.length; i++)
          pl[i] = java.util.regex.Pattern.compile("(?<![\\p{L}\\p{N}])(" + NPC_TABLE[i][0] + ")(nya)?(?![\\p{L}\\p{N}])");
        npcPola = pl;
      }
      String t = text.toLowerCase(Locale.ROOT);
      int best = Integer.MAX_VALUE; hit = NPC_TIDAK_ADA;
      for (int i = 0; i < npcPola.length; i++) {
        java.util.regex.Matcher mt = npcPola[i].matcher(t);
        if (mt.find() && mt.start() < best) { best = mt.start(); hit = NPC_TABLE[i]; }
      }
      synchronized (NPC_CACHE) { if (NPC_CACHE.size() > 200) NPC_CACHE.clear(); NPC_CACHE.put(text, hit); }
    }
    return hit == NPC_TIDAK_ADA ? null : hit;
  }

  static void terapkanLokasi(List<VideoScriptAi.Scene> scenes, Settings st) {
    String mode = st.bgMode == null ? "auto" : st.bgMode;
    if (!"auto".equals(mode)) return;
    if (lokPola == null) {
      java.util.regex.Pattern[] pl = new java.util.regex.Pattern[LOKASI_KATA.length];
      for (int i = 0; i < pl.length; i++) pl[i] = java.util.regex.Pattern.compile("(?<![\\p{L}\\p{N}])(" + LOKASI_KATA[i][0] + ")(?![\\p{L}\\p{N}])");
      lokPola = pl;
    }
    boolean[] kunci = new boolean[scenes.size()];
    for (int idx = 0; idx < scenes.size(); idx++) {
      VideoScriptAi.Scene s = scenes.get(idx);
      if (s == null || s.text == null || "kustom".equals(s.bg)) continue;   // "pulau" boleh diganti: AI sering memakainya untuk semua adegan
      String t = s.text.toLowerCase(Locale.ROOT);
      int best = Integer.MAX_VALUE; String hasil = null;
      for (int i = 0; i < lokPola.length; i++) {
        java.util.regex.Matcher mt = lokPola[i].matcher(t);
        if (mt.find() && mt.start() < best) { best = mt.start(); hasil = LOKASI_KATA[i][1]; }
      }
      if (hasil != null) { s.bg = hasil; kunci[idx] = true; }
      else if (!VideoScriptAi.FOREST.contains(s.bg) && java.util.regex.Pattern.compile("(?<![\\p{L}\\p{N}])hutan(?![\\p{L}\\p{N}])").matcher(t).find()) {
        s.bg = "hutan"; kunci[idx] = true;     // hutan biasa: digambar oleh latar hutan yang sudah ada
      }
    }
    for (VideoScriptAi.Scene s : scenes) {      // "hutan" + malam/senja -> varian hutan lama yang sudah ada
      if (s == null || !"hutan".equals(s.bg)) continue;
      int w = waktuDari(s.text);
      if (w == 1 && VideoScriptAi.FOREST.contains("hutan_malam")) s.bg = "hutan_malam";
      else if (w == 2 && VideoScriptAi.FOREST.contains("hutan_senja")) s.bg = "hutan_senja";
    }
    variasiLatar(scenes, kunci);
  }

  /**
   * Anti-bosan (mode auto): latar yang sama tidak dipakai lebih dari 2 adegan berturut-turut.
   * Adegan yang tempatnya disebut jelas di dialog tidak diubah. Adegan yang perlu diganti pindah ke
   * latar luar ruangan lain (varian hutan: siang/senja/malam/sungai/padang, atau latar baru) yang paling lama
   * tidak dipakai dan beda dari adegan sebelum dan sesudahnya. Deterministik, jadi pratinjau = hasil render.
   * Latar dalam ruangan (adegan rumah dll.) tidak diputar karena biasanya memang sesuai ceritanya.
   */
  static void variasiLatar(List<VideoScriptAi.Scene> scenes, boolean[] kunci) {
    java.util.ArrayList<String> kolam = new java.util.ArrayList<>(VideoScriptAi.FOREST);
    java.util.Collections.addAll(kolam, ROTASI);
    int n = scenes.size();
    int[] terakhir = new int[kolam.size()];
    java.util.Arrays.fill(terakhir, -100);
    for (int i = 0; i < n; i++) {
      VideoScriptAi.Scene s = scenes.get(i);
      if (s == null || s.bg == null || "kustom".equals(s.bg)) continue;
      boolean luar = kolam.contains(s.bg) || "pulau".equals(s.bg);
      boolean bosan = i >= 2 && s.bg.equals(scenes.get(i - 1).bg) && s.bg.equals(scenes.get(i - 2).bg);
      if (bosan && luar && !kunci[i]) {
        String sblm = scenes.get(i - 1).bg;
        String ssdh = i + 1 < n && scenes.get(i + 1) != null ? scenes.get(i + 1).bg : null;
        int pilih = -1;
        for (int k = 0; k < kolam.size(); k++) {
          String kb = kolam.get(k);
          if (kb.equals(sblm) || kb.equals(ssdh)) continue;
          if (pilih < 0 || terakhir[k] < terakhir[pilih]) pilih = k;
        }
        if (pilih >= 0) s.bg = kolam.get(pilih);
      }
      int ki = kolam.indexOf(s.bg);
      if (ki >= 0) terakhir[ki] = i;
    }
  }

  static void terapkanLatar(List<VideoScriptAi.Scene> scenes, Settings st) {
    String mode = st.bgMode == null ? "auto" : st.bgMode;
    String bg = null;
    if ("gambar".equals(mode) || "warna".equals(mode)) bg = "kustom";
    else if ("tema".equals(mode) && st.bgTema != null && VideoScriptAi.BGS.contains(st.bgTema)) bg = st.bgTema;
    if (bg == null) return;
    for (VideoScriptAi.Scene s : scenes) s.bg = bg;
  }

  /**
   * Menyalin gambar yang dipilih dari galeri ke penyimpanan aplikasi (files/latar_kustom.jpg),
   * diperkecil dan diputar sesuai EXIF. Tidak butuh izin baca galeri karena memakai Uri dari pemilih sistem.
   */
  public static File simpanLatar(Context ctx, Uri uri) throws Exception {
    File dir = ctx.getFilesDir();
    File raw = new File(dir, "latar_raw.tmp");
    try {
      try (InputStream is = ctx.getContentResolver().openInputStream(uri);
           OutputStream os = new FileOutputStream(raw)) {
        if (is == null) throw new Exception("Gambar tidak bisa dibuka");
        byte[] buf = new byte[65536];
        int n;
        while ((n = is.read(buf)) > 0) os.write(buf, 0, n);
      } catch (SecurityException e) {
        throw new Exception("Izin membaca gambar ditolak. Coba pilih lagi lewat pemilih foto.");
      }
      Bitmap b = decodeScaled(raw.getAbsolutePath(), LATAR_MAX);
      if (b == null) throw new Exception("Format gambar tidak didukung. Pakai JPG, PNG, atau WebP.");
      if (b.hasAlpha()) {                       // PNG transparan -> alas putih (MP4 tidak mendukung transparan)
        Bitmap flat = Bitmap.createBitmap(b.getWidth(), b.getHeight(), Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(flat);
        cv.drawColor(0xFFFFFFFF);
        cv.drawBitmap(b, 0, 0, null);
        b.recycle();
        b = flat;
      }
      File out = new File(dir, "latar_kustom.jpg");
      try (OutputStream os = new FileOutputStream(out)) {
        if (!b.compress(Bitmap.CompressFormat.JPEG, 92, os)) throw new Exception("Gagal menyimpan gambar latar");
      }
      b.recycle();
      return out;
    } catch (OutOfMemoryError e) {
      throw new Exception("Memori HP tidak cukup untuk gambar ini. Pilih gambar yang lebih kecil.");
    } finally {
      raw.delete();
    }
  }

  /** Membaca gambar dengan ukuran terbatas (sisi terpanjang <= maxSide) dan memutarnya sesuai EXIF. null jika gagal. */
  public static Bitmap decodeScaled(String path, int maxSide) {
    BitmapFactory.Options o = new BitmapFactory.Options();
    o.inJustDecodeBounds = true;
    BitmapFactory.decodeFile(path, o);
    if (o.outWidth <= 0 || o.outHeight <= 0) return null;
    int ss = 1;
    while (Math.max(o.outWidth, o.outHeight) / (ss * 2) >= maxSide) ss *= 2;
    BitmapFactory.Options d = new BitmapFactory.Options();
    d.inSampleSize = ss;
    Bitmap b = BitmapFactory.decodeFile(path, d);
    if (b == null) return null;
    Matrix mx = new Matrix();
    try {
      int ori = new ExifInterface(path).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
      switch (ori) {
        case ExifInterface.ORIENTATION_ROTATE_90: mx.postRotate(90); break;
        case ExifInterface.ORIENTATION_ROTATE_180: mx.postRotate(180); break;
        case ExifInterface.ORIENTATION_ROTATE_270: mx.postRotate(270); break;
        case ExifInterface.ORIENTATION_FLIP_HORIZONTAL: mx.postScale(-1, 1); break;
        case ExifInterface.ORIENTATION_FLIP_VERTICAL: mx.postScale(1, -1); break;
        case ExifInterface.ORIENTATION_TRANSPOSE: mx.postRotate(90); mx.postScale(-1, 1); break;
        case ExifInterface.ORIENTATION_TRANSVERSE: mx.postRotate(270); mx.postScale(-1, 1); break;
        default: break;
      }
    } catch (Throwable ignored) {}
    float k = Math.min(1f, maxSide / (float) Math.max(b.getWidth(), b.getHeight()));
    mx.postScale(k, k);
    if (mx.isIdentity()) return b;
    Bitmap r2 = Bitmap.createBitmap(b, 0, 0, b.getWidth(), b.getHeight(), mx, true);
    if (r2 != b) b.recycle();
    return r2;
  }

  /**
   * Satu frame contoh (latar + tokoh + properti + kartu teks) untuk pratinjau langsung.
   * Memakai Painter yang sama dengan render MP4, jadi yang terlihat di pratinjau = hasil video.
   * latar = gambar kecil untuk mode "gambar" (boleh null di mode lain).
   */
  public static Bitmap pratinjau(Settings st, Bitmap latar, int lebarPx) {
    int W = Math.max(64, lebarPx);
    int H = Math.max(64, Math.round(W * (float) st.h() / st.w()));
    Bitmap bmp = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
    Canvas c = new Canvas(bmp);
    float vw, vh;
    if (W >= H) { vh = 1080f; vw = 1080f * W / H; } else { vw = 1080f; vh = 1080f * H / W; }
    c.scale(W / vw, H / vh);
    VideoScriptAi.Scene s = new VideoScriptAi.Scene();
    s.text = "Pratinjau latar belakang";
    s.kind = "isi";
    s.visual = "star";
    s.bg = "hutan";                         // contoh untuk mode otomatis
    List<VideoScriptAi.Scene> satu = new ArrayList<>();
    satu.add(s);
    terapkanLatar(satu, st);
    Painter pt = new Painter();
    pt.setLatar(st, latar);
    pt.drawFrame(c, vw, vh, s, 0, 1, 1.5f, 6f, 1f, 2f, st.host);
    return bmp;
  }

  // ============================================================ video seri

  /**
   * Membagi daftar adegan menjadi beberapa bagian untuk video seri ("BAGIAN 1/3", "BAGIAN 2/3", ...).
   * Pemakaian: st.gaya = "seri"; untuk tiap bagian i: st.seriBagian = i + 1; st.seriTotal = bagian.size(); lalu render(...).
   */
  public static List<List<VideoScriptAi.Scene>> bagiSeri(List<VideoScriptAi.Scene> scenes, int jumlah) {
    List<List<VideoScriptAi.Scene>> out = new ArrayList<>();
    if (scenes == null || scenes.isEmpty()) return out;
    int n = scenes.size(), b = Math.max(1, Math.min(jumlah, n));
    int base = n / b, extra = n % b, pos = 0;
    for (int i = 0; i < b; i++) {
      int cnt = base + (i < extra ? 1 : 0);
      out.add(new ArrayList<>(scenes.subList(pos, pos + cnt)));
      pos += cnt;
    }
    return out;
  }

  // ============================================================ render utama

  /** Blocking. Panggil dari thread latar. Mengembalikan durasi total (detik). */
  public static float render(Context ctx, List<VideoScriptAi.Scene> scenes, Settings st,
                             boolean narasi, File out, Callback cb) throws Exception {
    if (scenes == null || scenes.isEmpty()) throw new IllegalArgumentException("Daftar adegan kosong: tidak ada yang bisa dirender.");
    final int n = scenes.size();
    final float[] nat = new float[n];   // durasi alami (mengikuti panjang narasi/teks)
    final float[] dur = new float[n];   // durasi akhir tiap scene
    final short[][] pcm = new short[n][];

    // ---- 0. latar pilihan pengguna menggantikan latar pilihan AI (Settings.bgMode)
    terapkanLatar(scenes, st);
    terapkanLokasi(scenes, st);           // tempat yang disebut di dialog -> latar yang sesuai (mode auto saja)
    terapkanProp(scenes);                 // benda yang disebut di dialog -> ilustrasinya (gitar, bola, dst.)

    // ---- 1. narasi TTS -> PCM 44.1kHz mono (0-20%)
    if (narasi) {
      cb.onProgress(1, "Menyiapkan suara narasi...");
      synthAll(ctx, scenes, pcm, st, cb);
    }
    float natTotal = 0;
    for (int i = 0; i < n; i++) {
      String tx = scenes.get(i).text;
      if (pcm[i] != null && pcm[i].length > 0) {
        nat[i] = Math.max(2.8f, pcm[i].length / (float) SR + 0.8f);
      } else {
        nat[i] = Math.min(7f, Math.max(3f, 1.8f + tx.length() * 0.055f));
      }
      natTotal += nat[i];
    }
    // durasi target: scene dipanjangkan proporsional (tidak pernah dipendekkan agar narasi tidak terpotong)
    float k = st.durSec > natTotal ? st.durSec / natTotal : 1f;
    float totalSec = 0;
    final float[] start = new float[n];
    for (int i = 0; i < n; i++) { dur[i] = nat[i] * k; start[i] = totalSec; totalSec += dur[i]; }

    // ---- 2. audio AAC (20-30%): narasi + suara latar tipis
    List<Chunk> audio = null;
    MediaFormat audioFormat = null;
    boolean anyVoice = false;
    for (short[] p : pcm) if (p != null && p.length > 0) anyVoice = true;
    boolean anyAmb = false;
    if (st.ambience) for (VideoScriptAi.Scene sc : scenes) if (!Amb.pilih(sc).isEmpty()) anyAmb = true;
    if (anyVoice || anyAmb || st.musik) {
      cb.onProgress(20, "Memproses audio...");
      int total = (int) (totalSec * SR) + SR / 10;
      for (int i = 0; i < n; i++) {
        if (pcm[i] == null) continue;
        total = Math.max(total, (int) (start[i] * SR) + SR / 10 + pcm[i].length);
      }
      short[] mix = new short[total];
      if (anyAmb || st.musik) {
        float[] amb = anyAmb ? Amb.mix(scenes, start, dur, total, Math.min(st.ambVol, 0.05f)) : new float[total];
        if (st.musik) Musik.tambah(amb, Math.min(st.musikVol, 0.12f), suasanaSendu(scenes));
        // suara latar mengecil saat narator bicara (jeda 0,2 detik di awal dan akhir)
        for (int i = 0; i < n; i++) {
          if (pcm[i] == null) continue;
          int da = (int) (start[i] * SR) + SR / 10, db = Math.min(total, da + pcm[i].length);
          int fd = SR / 5;
          for (int j = Math.max(0, da - fd); j < Math.min(total, db + fd); j++) {
            float w = j < da ? 1f - (da - j) / (float) fd : (j > db ? 1f - (j - db) / (float) fd : 1f);
            amb[j] *= 1f - 0.55f * w;
          }
        }
        for (int j = 0; j < total; j++) mix[j] = clip16((int) (amb[j] * 32767f));
      }
      final float nv = Math.max(0f, Math.min(2.5f, st.narVol));
      for (int i = 0; i < n; i++) {
        if (pcm[i] == null) continue;
        int off = (int) (start[i] * SR) + SR / 10;
        for (int j = 0; j < pcm[i].length && off + j < total; j++) mix[off + j] = clip16(mix[off + j] + (int) (pcm[i][j] * nv));
        pcm[i] = null;
      }
      normalkan(mix, nv);   // naikkan kenyaringan ke level yang nyaman di speaker HP (dengan limiter)
      // fade audio: masuk 0,3 detik di awal, keluar 1 detik di akhir
      int fi = Math.min(total, (int) (0.3f * SR)), fo = Math.min(total, SR);
      for (int j = 0; j < fi; j++) mix[j] = (short) (mix[j] * (j / (float) fi));
      for (int j = 0; j < fo; j++) mix[total - 1 - j] = (short) (mix[total - 1 - j] * (j / (float) fo));
      AudioResult ar = encodeAudio(mix);
      audio = ar.chunks;
      audioFormat = ar.format;
    }

    // ---- 3. video (30-98%)
    encodeVideo(scenes, nat, dur, start, totalSec, st, audio, audioFormat, out, cb);
    cb.onProgress(100, "Selesai");
    return totalSec;
  }

  /** True kalau cerita lebih banyak malam / sedih: musik latar memakai akor yang lebih tenang. */
  private static boolean suasanaSendu(List<VideoScriptAi.Scene> sc) {
    int n = 0;
    for (VideoScriptAi.Scene s : sc) if ("hutan_malam".equals(s.bg) || "sedih".equals(s.expr)) n++;
    return n * 2 > sc.size();
  }

  private static short clip16(int v) { return (short) Math.max(-32768, Math.min(32767, v)); }

  /**
   * Menaikkan kenyaringan campuran (narasi + suara latar + musik) ke level yang nyaman di speaker HP, lalu menahan
   * puncak dengan limiter lembut supaya tidak pecah. Hanya menaikkan (tidak pernah menurunkan) dan ikut skala narVol;
   * perbandingan narasi : suara latar : musik tidak berubah.
   */
  static void normalkan(short[] mix, float nv) {
    int n = mix.length, win = SR / 10;
    double sum = 0; long cnt = 0;
    for (int a = 0; a + win <= n; a += win) {
      double s = 0;
      for (int j = a; j < a + win; j++) { double v = mix[j] / 32768.0; s += v * v; }
      if (Math.sqrt(s / win) > 0.01) { sum += s; cnt += win; }      // abaikan bagian yang hampir senyap
    }
    if (cnt == 0) return;
    double rms = Math.sqrt(sum / cnt);
    double target = 0.13 * Math.max(0.3f, Math.min(1.5f, nv));      // sekitar -17,7 dBFS
    float g = (float) Math.max(1.0, Math.min(2.4, target / rms));
    if (g < 1.05f) return;
    final float ceil = 0.93f * 32767f;
    final float rel = 1f - (float) Math.exp(-1.0 / (0.15 * SR));    // limiter melepas pelan (sekitar 150 ms)
    float env = 1f;
    for (int j = 0; j < n; j++) {
      float y = mix[j] * g;
      float need = Math.abs(y) > ceil ? ceil / Math.abs(y) : 1f;
      if (need < env) env += (need - env) * 0.6f; else env += (1f - env) * rel;
      mix[j] = clip16(Math.round(y * Math.min(env, need)));
    }
  }

  // ============================================================ TTS

  private static void synthAll(Context ctx, List<VideoScriptAi.Scene> scenes, short[][] pcm, Settings st, Callback cb) throws Exception {
    final CountDownLatch ready = new CountDownLatch(1);
    final boolean[] ok = {false};
    final TextToSpeech[] holder = new TextToSpeech[1];
    holder[0] = new TextToSpeech(ctx.getApplicationContext(), status -> {
      ok[0] = status == TextToSpeech.SUCCESS;
      ready.countDown();
    });
    try {
      if (!ready.await(10, TimeUnit.SECONDS) || !ok[0]) return;   // tanpa suara
      TextToSpeech tts = holder[0];
      tts.setLanguage(new Locale("id", "ID"));
      terapkanSuara(tts, st);
      final float serak = kadarSerak(st);
      final float[] dasar = dasarSuara(gayaSuara(st));
      final CountDownLatch[] done = new CountDownLatch[1];
      tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
        @Override public void onStart(String id) {}
        @Override public void onDone(String id) { if (done[0] != null) done[0].countDown(); }
        @Override public void onError(String id) { if (done[0] != null) done[0].countDown(); }
      });
      for (int i = 0; i < scenes.size(); i++) {
        File f = new File(ctx.getCacheDir(), "tts_" + i + ".wav");
        if (f.exists()) f.delete();
        done[0] = new CountDownLatch(1);
        float[] pro = prosodi(scenes.get(i), i, scenes.size());
        tts.setPitch(dasar[0] * pro[0]);
        tts.setSpeechRate(dasar[1] * pro[1]);
        int r = tts.synthesizeToFile(scenes.get(i).text, new Bundle(), f, "s" + i);
        if (r == TextToSpeech.SUCCESS) {
          done[0].await(30, TimeUnit.SECONDS);
          try { pcm[i] = wavTo44k(f); } catch (Exception e) { pcm[i] = null; }
          if (serak > 0f && pcm[i] != null) pcm[i] = seraki(pcm[i], serak);
        }
        f.delete();
        cb.onProgress(1 + (int) (18f * (i + 1) / scenes.size()), "Membuat suara narasi " + (i + 1) + "/" + scenes.size());
      }
    } finally {
      try { holder[0].shutdown(); } catch (Throwable ignored) {}
    }
  }

  /** Gaya suara narator: auto mengikuti pembawa (pria -> suara pria, wanita -> suara wanita, robot -> normal). */
  static String gayaSuara(Settings st) {
    String v = st.voice == null ? "auto" : st.voice;
    if ("auto".equals(v)) return "pria".equals(st.host) ? "pria" : "wanita".equals(st.host) ? "wanita" : "normal";
    return v;
  }

  /** Nada dan kecepatan dasar tiap gaya suara: {pitch, rate}. */
  static float[] dasarSuara(String v) {
    float pitch = 1f, rate = 1f;
    switch (v) {
      case "pria":   pitch = 0.92f; rate = 0.97f; break;   // pitch di bawah ~0.85 membuat TTS pecah/serak
      case "serak":  pitch = 0.88f; rate = 0.95f; break;
      case "wanita": pitch = 1.05f; rate = 1.00f; break;
      case "ceria":  pitch = 1.20f; rate = 1.06f; break;
      case "berat":  pitch = 0.86f; rate = 0.94f; break;
      default: break;
    }
    return new float[]{pitch, rate};
  }

  /** Variasi kecil nada/kecepatan per adegan (tanya, seru, sedih, semangat, pembuka, penutup); tetap dekat 1 supaya TTS tidak pecah. */
  static float[] prosodi(VideoScriptAi.Scene s, int i, int n) {
    float pitch = 1f, rate = 1f;
    String t = s == null || s.text == null ? "" : s.text.trim();
    String ex = Painter.exprDari(s);
    if (t.endsWith("?")) pitch *= 1.04f;
    if (t.endsWith("!")) { rate *= 1.03f; pitch *= 1.02f; }
    if ("semangat".equals(ex) || "kaget".equals(ex)) { rate *= 1.04f; pitch *= 1.03f; }
    else if ("sedih".equals(ex) || "lelah".equals(ex) || "ngantuk".equals(ex)) { rate *= 0.93f; pitch *= 0.98f; }
    else if ("takut".equals(ex)) rate *= 0.96f;
    if (s != null && "pembuka".equals(s.kind)) { rate *= 1.02f; pitch *= 1.02f; }
    if (s != null && "penutup".equals(s.kind)) rate *= 0.96f;
    return new float[]{Math.max(0.97f, Math.min(1.07f, pitch)), Math.max(0.90f, Math.min(1.07f, rate))};
  }

  private static void terapkanSuara(TextToSpeech tts, Settings st) {
    String v = gayaSuara(st);
    float[] pr0 = dasarSuara(v);
    float pitch = pr0[0], rate = pr0[1];
    tts.setPitch(pitch);
    tts.setSpeechRate(rate);
    // Kalau HP punya lebih dari satu suara Indonesia, pria/berat memakai suara kedua, yang lain suara pertama.
    try {
      List<Voice> idv = new ArrayList<>();
      if (tts.getVoices() != null) {
        for (Voice vo : tts.getVoices()) {
          String lg = vo.getLocale().getLanguage();
          if ("id".equals(lg) || "in".equals(lg)) idv.add(vo);
        }
      }
      if (idv.isEmpty()) return;
      // buang suara yang belum terpasang, utamakan kualitas tertinggi, lalu urut nama supaya pilihan stabil
      List<Voice> terpasang = new ArrayList<>();
      for (Voice vo : idv) {
        if (vo.getFeatures() == null || !vo.getFeatures().contains("notInstalled")) terpasang.add(vo);
      }
      if (!terpasang.isEmpty()) idv = terpasang;
      Collections.sort(idv, new Comparator<Voice>() {
        @Override public int compare(Voice a, Voice b) {
          if (a.getQuality() != b.getQuality()) return b.getQuality() - a.getQuality();
          return a.getName().compareTo(b.getName());
        }
      });
      boolean lelaki = "pria".equals(v) || "berat".equals(v) || "serak".equals(v);
      tts.setVoice(idv.get(lelaki && idv.size() > 1 ? 1 : 0));
    } catch (Throwable ignored) {}
  }

  /** Seberapa serak suara narator: pria/berat agak serak, gaya "serak" lebih serak, lainnya normal. */
  static float kadarSerak(Settings st) {
    String v = gayaSuara(st);
    return "serak".equals(v) ? 1f : 0f;     // hanya gaya "serak" (tidak ada di menu); pria/berat kini jernih
  }

  /** Membuat suara agak serak: sedikit desis napas (mengikuti keras-lemah suara), distorsi lembut, dan getaran amplitudo halus. */
  private static short[] seraki(short[] in, float kadar) {
    if (in == null || in.length == 0) return in;
    float[] y = new float[in.length];
    Random rnd = new Random(7);
    float env = 0f, prevN = 0f, peakIn = 0f, peakOut = 0f;
    double ph = 0, dph = 2 * Math.PI * 62.0 / SR;
    for (int i = 0; i < in.length; i++) {
      float x = in[i] / 32768f;
      float a = Math.abs(x);
      peakIn = Math.max(peakIn, a);
      env += (a - env) * (a > env ? 0.02f : 0.0015f);
      float n = rnd.nextFloat() * 2f - 1f;
      float hf = n - prevN * 0.6f;                         // desis (frekuensi tinggi)
      prevN = n;
      float v = x + hf * env * (0.30f * kadar);
      v = (float) Math.tanh(v * (1f + 1.4f * kadar));      // distorsi lembut -> terdengar kasar
      v *= 1f - 0.16f * kadar * (0.5f + 0.5f * (float) Math.sin(ph));
      ph += dph;
      y[i] = v;
      peakOut = Math.max(peakOut, Math.abs(v));
    }
    float g = peakOut > 0.001f ? peakIn / peakOut : 1f;    // keras suara tetap seperti aslinya
    short[] o = new short[in.length];
    for (int i = 0; i < in.length; i++) o[i] = clip16((int) (y[i] * g * 32767f));
    return o;
  }

  private static short[] wavTo44k(File f) throws Exception {
    byte[] b;
    try (FileInputStream in = new FileInputStream(f)) {
      ByteArrayOutputStream bo = new ByteArrayOutputStream();
      byte[] buf = new byte[8192];
      int r;
      while ((r = in.read(buf)) > 0) bo.write(buf, 0, r);
      b = bo.toByteArray();
    }
    if (b.length < 44) return null;
    int pos = 12, ch = 1, sr = 22050, bits = 16, dataOff = -1, dataLen = 0;
    while (pos + 8 <= b.length) {
      String id = new String(b, pos, 4, "US-ASCII");
      int len = le32(b, pos + 4);
      if (id.equals("fmt ")) {
        ch = le16(b, pos + 10);
        sr = le32(b, pos + 12);
        bits = le16(b, pos + 22);
      } else if (id.equals("data")) {
        dataOff = pos + 8;
        dataLen = (len <= 0 || len > b.length - dataOff) ? b.length - dataOff : len;
        break;
      }
      pos += 8 + Math.max(len, 0) + (len & 1);
    }
    if (dataOff < 0 || bits != 16 || ch < 1 || sr < 8000) return null;
    int frames = dataLen / (2 * ch);
    if (frames < 10) return null;
    short[] mono = new short[frames];
    for (int i = 0; i < frames; i++) mono[i] = (short) le16(b, dataOff + i * 2 * ch);
    int outN = (int) ((long) frames * SR / sr);
    short[] o = new short[outN];
    for (int i = 0; i < outN; i++) {
      double p = (double) i * sr / SR;
      int i0 = (int) p;
      double fr = p - i0;
      int s0 = mono[Math.min(i0, frames - 1)];
      int s1 = mono[Math.min(i0 + 1, frames - 1)];
      o[i] = (short) (s0 + (s1 - s0) * fr);
    }
    return o;
  }

  private static int le16(byte[] b, int p) { return (b[p] & 0xFF) | (b[p + 1] << 8); }   // bertanda untuk sampel
  private static int le32(byte[] b, int p) {
    return (b[p] & 0xFF) | ((b[p + 1] & 0xFF) << 8) | ((b[p + 2] & 0xFF) << 16) | ((b[p + 3] & 0xFF) << 24);
  }

  // ============================================================ audio encoder

  private static class Chunk {
    byte[] data; long pts; int flags;
    Chunk(byte[] d, long p, int f) { data = d; pts = p; flags = f; }
  }
  private static class AudioResult {
    List<Chunk> chunks = new ArrayList<>();
    MediaFormat format;
  }

  private static AudioResult encodeAudio(short[] pcm) throws Exception {
    MediaFormat f = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, SR, 1);
    f.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC);
    f.setInteger(MediaFormat.KEY_BIT_RATE, 96000);
    f.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16384);
    MediaCodec ac = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC);
    AudioResult res = new AudioResult();
    try {
      ac.configure(f, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
      ac.start();
      int pos = 0;
      boolean inDone = false, outDone = false;
      MediaCodec.BufferInfo bi = new MediaCodec.BufferInfo();
      while (!outDone) {
        if (!inDone) {
          int ii = ac.dequeueInputBuffer(10000);
          if (ii >= 0) {
            ByteBuffer ib = ac.getInputBuffer(ii);
            ib.clear();
            int len = Math.min(ib.capacity() / 2, pcm.length - pos);
            long pts = (long) pos * 1_000_000L / SR;
            if (len <= 0) {
              ac.queueInputBuffer(ii, 0, 0, pts, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
              inDone = true;
            } else {
              ib.order(java.nio.ByteOrder.LITTLE_ENDIAN).asShortBuffer().put(pcm, pos, len);
              ac.queueInputBuffer(ii, 0, len * 2, pts, 0);
              pos += len;
            }
          }
        }
        int oi = ac.dequeueOutputBuffer(bi, 10000);
        if (oi == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
          res.format = ac.getOutputFormat();
        } else if (oi >= 0) {
          if ((bi.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0) bi.size = 0;
          if (bi.size > 0) {
            ByteBuffer ob = ac.getOutputBuffer(oi);
            byte[] d = new byte[bi.size];
            ob.position(bi.offset);
            ob.limit(bi.offset + bi.size);
            ob.get(d);
            res.chunks.add(new Chunk(d, bi.presentationTimeUs, bi.flags & ~MediaCodec.BUFFER_FLAG_END_OF_STREAM));
          }
          ac.releaseOutputBuffer(oi, false);
          if ((bi.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) outDone = true;
        }
      }
    } finally {
      try { ac.stop(); } catch (Throwable ignored) {}
      ac.release();
    }
    if (res.format == null) throw new Exception("Encoder audio gagal");
    return res;
  }

  // ============================================================ video encoder

  private static void encodeVideo(List<VideoScriptAi.Scene> scenes, float[] nat, float[] dur, float[] start, float totalSec,
                                  Settings q, List<Chunk> audio, MediaFormat audioFormat,
                                  File out, Callback cb) throws Exception {
    final int FPS = q.fps;
    final int W = q.w(), H = q.h();
    MediaFormat vf = MediaFormat.createVideoFormat(AVC, W, H);
    int br = q.bitrate();
    try {
      MediaCodecInfo ci = findEncoder();
      if (ci != null) {
        br = ci.getCapabilitiesForType(AVC).getVideoCapabilities().getBitrateRange().clamp(br);
      }
    } catch (Throwable ignored) {}
    vf.setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface);
    vf.setInteger(MediaFormat.KEY_BIT_RATE, br);
    vf.setInteger(MediaFormat.KEY_FRAME_RATE, FPS);
    vf.setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 1);

    MediaCodec enc = MediaCodec.createEncoderByType(AVC);
    Surface surface = null;
    MediaMuxer muxer = null;
    boolean muxStarted = false;
    Bitmap latarBmp = null;
    try {
      try {
        enc.configure(vf, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
      } catch (Exception e) {
        throw new Exception("HP ini tidak mendukung " + q.label() + ". Pilih resolusi atau FPS yang lebih rendah.");
      }
      surface = enc.createInputSurface();
      enc.start();
      if (out.exists()) out.delete();
      muxer = new MediaMuxer(out.getAbsolutePath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);

      Painter pt = new Painter();
      if ("gambar".equals(q.bgMode)) {
        try {
          latarBmp = q.bgPath == null ? null : decodeScaled(q.bgPath, LATAR_MAX);
        } catch (OutOfMemoryError e) {
          throw new Exception("Memori HP tidak cukup untuk memuat gambar latar. Pilih gambar yang lebih kecil.");
        }
        if (latarBmp == null) throw new Exception("Gambar latar tidak bisa dibaca. Pilih ulang lewat tombol Ganti Latar.");
      }
      pt.setLatar(q, latarBmp);
      pt.setJalan(scenes, dur);
      int totalFrames = Math.round(totalSec * FPS);
      MediaCodec.BufferInfo bi = new MediaCodec.BufferInfo();
      State st2 = new State();
      float vw, vh;   // kanvas virtual: sisi pendek selalu 1080
      if (W >= H) { vh = 1080f; vw = 1080f * W / H; } else { vw = 1080f; vh = 1080f * H / W; }
      float sx = W / vw, sy = H / vh;
      int sceneIdx = 0;

      for (int f = 0; f < totalFrames; f++) {
        float t = f / (float) FPS;
        while (sceneIdx < scenes.size() - 1 && t >= start[sceneIdx] + dur[sceneIdx]) sceneIdx++;
        float ts = t - start[sceneIdx];

        Canvas c = surface.lockHardwareCanvas();
        try {
          c.save();
          c.scale(sx, sy);
          pt.drawFrame(c, vw, vh, scenes.get(sceneIdx), sceneIdx, scenes.size(), ts, dur[sceneIdx], nat[sceneIdx], t, q.host);
          c.restore();
        } finally {
          surface.unlockCanvasAndPost(c);
        }
        muxer = drain(enc, bi, muxer, st2, audio, audioFormat, false, FPS);
        if (f % 15 == 0) cb.onProgress(30 + (int) (68f * f / totalFrames),
            "Membuat video " + q.label() + "... " + (30 + (int) (68f * f / totalFrames)) + "%");
      }
      enc.signalEndOfInputStream();
      muxer = drain(enc, bi, muxer, st2, audio, audioFormat, true, FPS);
      muxStarted = st2.started;
    } finally {
      try { enc.stop(); } catch (Throwable ignored) {}
      enc.release();
      if (surface != null) surface.release();
      if (latarBmp != null) latarBmp.recycle();
      if (muxer != null) {
        try { if (muxStarted) muxer.stop(); } catch (Throwable ignored) {}
        muxer.release();
      }
    }
  }

  private static class State {
    boolean started;
    int vTrack = -1, aTrack = -1;
    long frameCount;
  }

  private static MediaMuxer drain(MediaCodec enc, MediaCodec.BufferInfo bi, MediaMuxer mux, State st,
                                  List<Chunk> audio, MediaFormat audioFormat, boolean end, int FPS) {
    while (true) {
      int oi = enc.dequeueOutputBuffer(bi, end ? 10000 : 0);
      if (oi == MediaCodec.INFO_TRY_AGAIN_LATER) {
        if (!end) return mux;
        continue;
      }
      if (oi == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
        st.vTrack = mux.addTrack(enc.getOutputFormat());
        if (audio != null && audioFormat != null) st.aTrack = mux.addTrack(audioFormat);
        mux.start();
        st.started = true;
        if (st.aTrack >= 0) {
          MediaCodec.BufferInfo ab = new MediaCodec.BufferInfo();
          for (Chunk ch : audio) {
            ab.set(0, ch.data.length, ch.pts, ch.flags);
            mux.writeSampleData(st.aTrack, ByteBuffer.wrap(ch.data), ab);
          }
        }
        continue;
      }
      if (oi < 0) continue;
      ByteBuffer ob = enc.getOutputBuffer(oi);
      if ((bi.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0) bi.size = 0;
      if (bi.size > 0 && st.started) {
        ob.position(bi.offset);
        ob.limit(bi.offset + bi.size);
        // timestamp dari penghitung frame, supaya durasi tepat walau render lebih cepat dari real-time
        bi.presentationTimeUs = st.frameCount * 1_000_000L / FPS;
        st.frameCount++;
        mux.writeSampleData(st.vTrack, ob, bi);
      }
      enc.releaseOutputBuffer(oi, false);
      if ((bi.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) return mux;
    }
  }

  // ============================================================ penggambar frame (virtual 1080x1920)

  private static class Painter {
    final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    final Paint tex = new Paint();
    final TextPaint tp = new TextPaint(Paint.ANTI_ALIAS_FLAG);
    final RectF r = new RectF();
    final Path path = new Path();
    final Matrix m = new Matrix();
    final BitmapShader texShader;
    final Typeface bold = Typeface.create(Typeface.DEFAULT, Typeface.BOLD);

    // palet: {atas, bawah, aksen}
    final int[][] PAL = {
        {0xFF1E3A8A, 0xFF3B82F6, 0xFFFBBF24},   // biru
        {0xFF4C1D95, 0xFF8B5CF6, 0xFF34D399},   // ungu
        {0xFF064E3B, 0xFF10B981, 0xFFFDE047},   // hijau
        {0xFF9A3412, 0xFFFB923C, 0xFF60A5FA},   // oranye
        {0xFF134E4A, 0xFF2DD4BF, 0xFFF472B6}    // teal
    };

    int textColor = 0xFF0F172A;
    float scroll = 0f;          // jarak latar bergeser (px): dunia bergerak ke kiri saat tokoh berjalan
    boolean walkMode = false;   // true: tokoh berjalan di tempat, latar yang bergeser
    float walkV = 1f;           // 1 = berjalan penuh, 0 = berhenti
    float restV = 0f;           // 1 = tokoh tidak berjalan (diam / duduk / melambai)
    String aksiV = "jalan";     // aksi tokoh manusia pada scene ini: jalan | diam | duduk | lambai
    boolean dudukDalam = false;  // true: duduk di kursi (adegan dalam ruangan), false: duduk di batang pohon
    String pegangKey = null;     // benda yang dipegang tangan tokoh manusia (null = tangan kosong)
    float pegangPe = 1f;         // 0..1: benda muncul dengan membesar
    int pegangAcc = 0xFFFBBF24;
    boolean pegangMode = false;  // true saat benda digambar di tangan (payung tidak menampilkan hujan sendiri)

    /**
     * Benda yang dipegang tangan tokoh manusia (bukan melayang):
     * {kunci benda, titik genggam x, y (di gambar benda), skala, putar (derajat), tujuan tangan x, y (di badan), 1 = dibalik}.
     * Benda yang tidak ada di tabel ini tetap melayang di samping tokoh seperti biasa.
     */
    static final Object[][] PEGANG = {
        {"phone",     0f,   150f, 0.42f,  -6f, 214f, -338f, 0},
        {"book",      0f,   115f, 0.36f, -10f, 210f, -318f, 0},
        {"camera",    0f,    95f, 0.36f,   0f, 212f, -322f, 0},
        {"key",     -95f,     0f, 0.56f, -90f, 214f, -340f, 0},
        {"coffee",  -10f,   100f, 0.40f,   0f, 212f, -322f, 0},
        {"cake",      0f,   112f, 0.32f,   0f, 212f, -312f, 0},
        {"gift",      0f,   130f, 0.36f,   0f, 212f, -318f, 0},
        {"flower",    0f,   150f, 0.46f,   6f, 214f, -318f, 0},
        {"umbrella",  0f,    60f, 0.78f, -14f, 150f, -575f, 0},
        {"guitar",    0f,  -120f, 0.52f,  60f, 196f, -320f, 0},
        {"flag",    -92f,   120f, 0.50f,   0f, 205f, -300f, 0},
        {"magnifier", 120f, 120f, 0.45f,   0f, 214f, -338f, 1},
        {"trophy",    0f,    70f, 0.38f,   0f, 212f, -330f, 0},
        {"mic",       0f,    70f, 0.50f, -12f, 212f, -352f, 0},
        {"senter",    0f,    70f, 0.42f,  55f, 212f, -330f, 0},
        {"peta",      0f,   100f, 0.36f,  -8f, 210f, -318f, 0},
        {"tongkat",   0f,    30f, 0.95f,   0f, 205f, -300f, 0},
        {"keranjang", 0f,  -190f, 0.38f,   0f, 190f, -300f, 0},
        {"ember",     0f,  -196f, 0.38f,   0f, 190f, -290f, 0},
        {"pensil",    0f,    40f, 0.55f,  32f, 214f, -340f, 0},
        {"surat",     0f,    80f, 0.42f,  -8f, 210f, -322f, 0},
        {"obat",      0f,   100f, 0.42f,   0f, 212f, -322f, 0},
        {"telur",     0f,    90f, 0.50f,   0f, 212f, -322f, 0},
        {"roti",      0f,    70f, 0.38f,   0f, 212f, -318f, 0},
        {"buah",      0f,    90f, 0.38f,   0f, 212f, -318f, 0},
        {"palu",      0f,   110f, 0.42f,   0f, 212f, -322f, 0},
        {"sapu",      0f,   -20f, 0.55f,   0f, 205f, -300f, 0},
        {"pisau",     0f,   110f, 0.40f,   0f, 212f, -322f, 0},
        {"cangkul",   0f,   -20f, 0.55f,   0f, 205f, -300f, 0},
        {"pancing",  -60f,   70f, 0.50f,   0f, 205f, -310f, 0},
        {"gunting",   0f,   100f, 0.42f,   0f, 212f, -322f, 0},
        {"camilan",   0f,    80f, 0.36f,   0f, 212f, -312f, 0},
    };

    static Object[] pegangDari(String v) {
        if (v == null) return null;
        for (Object[] o : PEGANG) if (o[0].equals(v)) return o;
        return null;
    }

    float[] pegangLengan(Object[] pg) { return ikLengan((Float) pg[5], (Float) pg[6]); }

    /** Titik tujuan tangan untuk gerak bercerita (badan, satuan px): menjelaskan, menyajikan, ide, dada, menunjuk. */
    static final float[][] GESTUR = {
        {236f, -352f}, {212f, -298f}, {196f, -472f}, {120f, -338f}, {252f, -398f}, {206f, -330f}, {176f, -440f},
    };

    /** Tangan bergerak antar gestur tiap ±1,9 detik (halus), dengan sedikit getaran, supaya tokoh tidak monoton. */
    float[] gerakTangan(float t) {
      int n = GESTUR.length;
      float u = t / 1.9f + camVar * 1.37f;
      int k = (int) Math.floor(u);
      float f = u - k;
      float[] a = GESTUR[((k % n) + n) % n], b = GESTUR[(((k + 1) % n) + n) % n];
      float s = clamp((f - 0.72f) / 0.28f);
      s = s * s * (3f - 2f * s);
      float gx = a[0] + (b[0] - a[0]) * s + (float) Math.sin(t * 5f) * 7f;
      float gy = a[1] + (b[1] - a[1]) * s + (float) Math.cos(t * 4.3f) * 6f;
      return ikLengan(gx, gy);
    }

    /** Dua tulang (lengan atas 106, lengan bawah 108) menjangkau tujuan tangan: {putar lengan atas, putar siku, tangan x, tangan y}. */
    float[] ikLengan(float gx, float gy) {
      final float sx = 58f, sy = -395f, L1 = 106f, L2 = 108f;
      float dx = gx - sx, dy = gy - sy;
      float d = Math.max(0.001f, (float) Math.sqrt(dx * dx + dy * dy));
      float dd = Math.max(Math.abs(L1 - L2) + 2f, Math.min(L1 + L2 - 2f, d));
      float hx = sx + dx / d * dd, hy = sy + dy / d * dd;
      double cosA = (L1 * L1 + dd * dd - L2 * L2) / (2.0 * L1 * dd);
      double alpha = Math.acos(Math.max(-1.0, Math.min(1.0, cosA)));
      double psi1 = Math.atan2(dy, dx) + alpha;                       // siku menekuk ke bawah
      float ex = sx + (float) Math.cos(psi1) * L1, ey = sy + (float) Math.sin(psi1) * L1;
      double psi2 = Math.atan2(hy - ey, hx - ex);
      return new float[]{(float) Math.toDegrees(psi1) - 90f, (float) Math.toDegrees(psi2 - psi1), hx, hy};
    }

    // profil kecepatan jalan per scene: kecepatan awal, tujuan, dan jarak (detik jalan) sampai awal scene
    float[] wv0 = null, wvt = null, wd0 = null;
    static final float W_RAMP = 0.45f;

    private static java.util.regex.Pattern[] exprPola = null;
    private static final String[][] EXPR_KATA = {
        {"takut", "gelap gulita|menakutkan|seram|angker|bayangan|gemetar|ketakutan|suara aneh"},
        {"kaget", "tiba-tiba|terkejut|kaget|ternyata|mengejutkan|astaga|wah"},
        {"lelah", "lelah|capek|letih|kelelahan|terik|kepanasan|payah"},
        {"sedih", "sedih|menangis|kehilangan|merindukan|kecewa|duka"},
        {"bingung", "bingung|tersesat|entah|tidak tahu|membingungkan"},
        {"mikir", "berpikir|memikirkan|teka-teki|bertanya-tanya|merenung|menimbang"},
        {"semangat", "semangat|berhasil|juara|menang|akhirnya|bahagia|gembira|puncak|hore|mencapai"},
        {"ngantuk", "mengantuk|tertidur|terlelap|menguap"},
    };
    private static final java.util.HashMap<String, String> EXPR_CACHE = new java.util.HashMap<>();

    /** Ekspresi wajah: pilihan AI dipakai bila bukan "senang"; kalau tidak, ditebak dari kata di kalimat (takut, kaget, lelah, dst.). */
    static String exprDari(VideoScriptAi.Scene s) {
      String e = s == null || s.expr == null ? "" : s.expr;
      if (!e.isEmpty() && !"senang".equals(e) && !"none".equals(e)) return e;
      String t = s == null || s.text == null ? "" : s.text.toLowerCase(Locale.ROOT);
      synchronized (EXPR_CACHE) {
        String hit = EXPR_CACHE.get(t);
        if (hit != null) return hit;
        if (exprPola == null) {
          java.util.regex.Pattern[] pl = new java.util.regex.Pattern[EXPR_KATA.length];
          for (int i = 0; i < pl.length; i++) pl[i] = java.util.regex.Pattern.compile("(?<![\\p{L}\\p{N}])(" + EXPR_KATA[i][1] + ")(?![\\p{L}\\p{N}])");
          exprPola = pl;
        }
        String hasil = "senang";
        for (int i = 0; i < exprPola.length; i++) if (exprPola[i].matcher(t).find()) { hasil = EXPR_KATA[i][0]; break; }
        if (EXPR_CACHE.size() > 300) EXPR_CACHE.clear();
        EXPR_CACHE.put(t, hasil);
        return hasil;
      }
    }

    /** True kalau kalimat scene menyebut tokoh berhenti / beristirahat / duduk, jadi tokoh tidak boleh berjalan. */
    static boolean diam(VideoScriptAi.Scene s) {
      if (s == null) return false;
      String l = s.text == null ? "" : s.text.toLowerCase(Locale.ROOT);
      if (l.contains("tanpa berhenti") || l.contains("tidak berhenti") || l.contains("tak berhenti")
          || l.contains("tak henti") || l.contains("tidak henti") || l.contains("terus berjalan")) return false;
      if ("zzz".equals(s.fx) || "ngantuk".equals(s.expr)) return true;
      String[] k = {"berhenti", "terhenti", "istirahat", "rehat", "melepas lelah", "melepaskan lelah",
          "duduk", "bersantai", "singgah", "mematung", "terdiam", "berdiam", "tertidur", "terlelap",
          "bersandar", "termenung", "menunggu", "bermalam"};
      for (String w : k) if (l.contains(w)) return true;
      return false;
    }

    /**
     * Aksi tokoh manusia: pilihan AI (kolom aksi) dipakai bila bukan "jalan"; kalau kalimat jelas menyebut
     * berhenti / istirahat, itu menang atas "jalan"; kalau AI tidak mengisi, ditebak dari kata kunci.
     */
    static String aksiDari(VideoScriptAi.Scene s) {
      if (s == null) return "jalan";
      String a = s.aksi == null ? "" : s.aksi;
      if ("duduk".equals(a) || "diam".equals(a) || "lambai".equals(a)) return a;
      String l = s.text == null ? "" : s.text.toLowerCase(Locale.ROOT);
      if (diam(s)) {
        String[] dudukKata = {"istirahat", "rehat", "melepas lelah", "melepaskan lelah", "duduk", "bersantai",
            "bersandar", "bermalam", "tertidur", "terlelap"};
        for (String w : dudukKata) if (l.contains(w)) return "duduk";
        if ("zzz".equals(s.fx) || "ngantuk".equals(s.expr)) return "duduk";
        return "diam";
      }
      if ("pembuka".equals(s.kind) || "penutup".equals(s.kind)) {
        String[] salam = {"halo", "hai ", "hai,", "hai!", "selamat datang", "sampai jumpa", "sampai bertemu",
            "selamat tinggal", "dadah", "terima kasih"};
        for (String w : salam) if (l.contains(w)) return "lambai";
      }
      return "jalan";
    }

    /** Hitung profil jalan seluruh video (dipanggil sekali sebelum menggambar frame). */
    void setJalan(List<VideoScriptAi.Scene> sc, float[] dur) {
      int n = sc.size();
      ceritaMode = ceritaTokoh(sc);
      wv0 = new float[n]; wvt = new float[n]; wd0 = new float[n];
      float v = 1f, d = 0f;
      for (int i = 0; i < n; i++) {
        wv0[i] = v;
        wvt[i] = "jalan".equals(aksiDari(sc.get(i))) ? 1f : 0f;
        wd0[i] = d;
        d = jalanDetik(i, dur[i]);
        v = wvt[i];
      }
    }

    /** Jarak jalan kumulatif (dalam detik jalan penuh) pada detik ts di scene i. */
    float jalanDetik(int i, float ts) {
      float v0 = wv0[i], vt = wvt[i], rp = W_RAMP, dd;
      if (ts < rp) {
        float q = ts / rp;
        dd = v0 * ts + (vt - v0) * rp * (q * q * q - 0.5f * q * q * q * q);
      } else {
        dd = v0 * rp + 0.5f * (vt - v0) * rp + vt * (ts - rp);
      }
      return wd0[i] + dd;
    }

    /** Kecepatan jalan (0..1) pada detik ts di scene i: melambat halus saat harus berhenti, mulai lagi halus. */
    float jalanKecepatan(int i, float ts) {
      float v0 = wv0[i], vt = wvt[i];
      if (ts >= W_RAMP) return vt;
      float q = ts / W_RAMP;
      return v0 + (vt - v0) * q * q * (3f - 2f * q);
    }
    String cacheText = null;
    int cacheVis = -1;
    int cacheW = -1;
    StaticLayout cacheLayout = null;

    Painter() {
      Bitmap tile = Bitmap.createBitmap(72, 72, Bitmap.Config.ARGB_8888);
      Canvas tc = new Canvas(tile);
      Paint d = new Paint(Paint.ANTI_ALIAS_FLAG);
      d.setColor(0x26FFFFFF);
      tc.drawCircle(18, 18, 6, d);
      tc.drawRect(48, 48, 58, 58, d);
      d.setColor(0x14FFFFFF);
      tc.drawRect(0, 35, 72, 37, d);
      texShader = new BitmapShader(tile, Shader.TileMode.REPEAT, Shader.TileMode.REPEAT);
      tex.setShader(texShader);
      tp.setTypeface(bold);
    }

    // ---- latar kustom (gambar / warna polos pilihan pengguna)
    Bitmap latarBmp = null;
    String latarMode = "auto";
    int latarWarna = 0xFF1E3A8A;
    float latarZoom = 1f, latarX = 0f, latarY = 0f;
    final Paint bmpPaint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);

    float subUkuran = 1f; int subWarna = 0; boolean subTepi = false; Typeface subFace = null;
    float cacheSz = 0f;

    // ---- gaya cerita seri
    boolean gayaSeri = false, capTengah = false;
    String judulSeri = "", seriNm = "";
    int seriB = 0, seriT = 0;
    static final float JUDUL_DUR = 3.4f;     // lama kartu judul tampil di awal video (detik)
    static final int EMAS = 0xFFFACC15;

    String labelPilih = "auto";
    boolean ceritaMode = false;
    float cardMax = 450f;
    String cthText = null; float cthW = -1f, cthMax = -1f, cthMin = -1f, cthRes = 0f;

    /** Tinggi kartu subtitle mengikuti panjang teks (minimal 330) supaya panggung dan tokoh bisa lebih besar. */
    float cardTinggi(String text, float width, float maxH, float minPref) {
      float minH = Math.min(minPref, maxH);
      if (text == null || text.isEmpty()) return minH;
      if (text.equals(cthText) && width == cthW && maxH == cthMax && minPref == cthMin) return cthRes;
      int len = text.length();
      tp.setTypeface(subFace != null ? subFace : bold);
      float sz = (len > 70 ? 50 : 58) * (maxH < 400 ? 0.8f : 1f) * subUkuran;
      SpannableString sp = new SpannableString(text);
      StaticLayout lay;
      while (true) {
        tp.setTextSize(sz);
        lay = StaticLayout.Builder.obtain(sp, 0, len, tp, (int) width)
            .setAlignment(Layout.Alignment.ALIGN_NORMAL).setLineSpacing(0, 1.12f).build();
        if (lay.getHeight() <= maxH - 50 || sz <= 24f) break;
        sz *= 0.93f;
      }
      float h = Math.max(minH, Math.min(maxH, lay.getHeight() + 130f));
      tp.setTypeface(bold);
      cthText = text; cthW = width; cthMax = maxH; cthMin = minPref; cthRes = h;
      return h;
    }

    void setSub(Settings st) {
      labelPilih = st.labelIsi == null || st.labelIsi.trim().isEmpty() ? "auto" : st.labelIsi.trim();
      gayaSeri = "seri".equals(st.gaya);
      judulSeri = st.judul == null ? "" : st.judul.trim();
      seriNm = st.seriNama == null ? "" : st.seriNama.trim();
      seriT = Math.max(0, st.seriTotal);
      seriB = seriT > 0 ? Math.max(0, Math.min(seriT, st.seriBagian)) : 0;
      subUkuran = Math.max(0.6f, Math.min(1.6f, st.subUkuran));
      subWarna = st.subWarna == 0 ? 0 : (st.subWarna | 0xFF000000);
      subTepi = st.subTepi;
      String f = st.subFont == null ? "tebal" : st.subFont;
      if ("normal".equals(f)) subFace = Typeface.DEFAULT;
      else if ("serif".equals(f)) subFace = Typeface.create(Typeface.SERIF, Typeface.BOLD);
      else if ("mono".equals(f)) subFace = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD);
      else subFace = bold;
    }

    void setLatar(Settings st, Bitmap bmp) {
      setSub(st);
      latarMode = st.bgMode == null ? "auto" : st.bgMode;
      latarWarna = st.bgWarna | 0xFF000000;
      latarZoom = Math.max(1f, Math.min(3f, st.bgZoom));
      latarX = Math.max(-1f, Math.min(1f, st.bgX));
      latarY = Math.max(-1f, Math.min(1f, st.bgY));
      latarBmp = bmp;
    }

    /** Lapisan PALING BAWAH: gambar pengguna (menutupi layar, bisa di-zoom dan digeser) atau warna polos. */
    void drawKustom(Canvas c, float VW, float VH) {
      Bitmap b = latarBmp;
      if ("gambar".equals(latarMode) && b != null && !b.isRecycled()) {
        float bw = b.getWidth(), bh = b.getHeight();
        float sc = Math.max(VW / bw, VH / bh) * latarZoom;
        float dw = bw * sc, dh = bh * sc;
        float cx = VW / 2f + latarX * Math.max(0f, (dw - VW) / 2f);
        float cy = VH / 2f + latarY * Math.max(0f, (dh - VH) / 2f);
        m.reset();
        m.setScale(sc, sc);
        m.postTranslate(cx - dw / 2f, cy - dh / 2f);
        c.drawBitmap(b, m, bmpPaint);
      } else {
        p.setStyle(Paint.Style.FILL);
        p.setColor("warna".equals(latarMode) ? latarWarna : 0xFF1E3A8A);
        c.drawRect(0, 0, VW, VH, p);
      }
    }

    // ---------------------------------------------------------------- gaya cerita seri

    /** Judul otomatis: beberapa kata pertama kalimat pertama, huruf besar. */
    static String judulOtomatis(String text) {
      if (text == null) return "";
      String t = text.trim();
      int cut = t.length();
      for (int i = 0; i < t.length(); i++) {
        char ch = t.charAt(i);
        if (ch == '.' || ch == ',' || ch == '!' || ch == '?' || ch == ':' || ch == ';' || ch == '\n') { cut = i; break; }
      }
      String[] w = t.substring(0, cut).trim().split("\\s+");
      StringBuilder sb = new StringBuilder();
      for (int i = 0; i < w.length && i < 6; i++) {
        if (sb.length() + w[i].length() > 34 && sb.length() > 0) break;
        if (sb.length() > 0) sb.append(' ');
        sb.append(w[i]);
      }
      return sb.toString().toUpperCase(Locale.ROOT);
    }

    /** Lapisan sinematik: bayangan atas-bawah supaya teks terbaca, vinyet gelap di tepi, dan sapuan warna hangat. */
    void gradeSeri(Canvas c, float VW, float VH) {
      p.setStyle(Paint.Style.FILL);
      p.setShader(new LinearGradient(0, 0, 0, VH, new int[]{0x70000000, 0x00000000, 0x00000000, 0xAA000000},
          new float[]{0f, 0.26f, 0.5f, 1f}, Shader.TileMode.CLAMP));
      c.drawRect(0, 0, VW, VH, p);
      p.setShader(new RadialGradient(VW / 2f, VH * 0.46f, Math.max(VW, VH) * 0.78f, new int[]{0x00000000, 0x00000000, 0x90000000},
          new float[]{0f, 0.55f, 1f}, Shader.TileMode.CLAMP));
      c.drawRect(0, 0, VW, VH, p);
      p.setShader(null);
      p.setColor(0x1AFF9A3C);
      c.drawRect(0, 0, VW, VH, p);
    }

    /** Label di atas layar: "BAGIAN 2/3" (gelap, tulisan emas) atau "CERITA LENGKAP" (emas, tulisan gelap). */
    void chipSeri(Canvas c, float VW, float hb, boolean tall) {
      boolean bagian = seriB > 0 && seriT > 0;
      String t = bagian ? "BAGIAN " + seriB + "/" + seriT : "CERITA LENGKAP";
      tp.setTypeface(bold);
      tp.setTextSize(tall ? 36 : 30);
      float h = tall ? 66 : 54, w = tp.measureText(t) + 64;
      float x = VW / 2f - w / 2f, y = hb - h - 10f;
      rr(c, x, y, x + w, y + h, h / 2f, bagian ? 0xEE111111 : EMAS);
      tp.setColor(bagian ? EMAS : 0xFF1F1300);
      c.drawText(t, x + 32, y + h * 0.69f, tp);
    }

    /** Kartu judul besar: baris pertama putih, baris kedua emas, garis tepi gelap; muncul membesar lalu memudar. */
    void judulKartu(Canvas c, float VW, float VH, String jd, float u) {
      if (jd == null || jd.isEmpty()) return;
      float inA = clamp(u / 0.35f), outA = 1f - clamp((u - (JUDUL_DUR - 0.5f)) / 0.5f);
      float al = Math.min(inA, outA);
      if (al <= 0.01f) return;
      String[] w = jd.trim().split("\\s+");
      int n = w.length, k = n == 1 ? 0 : (n + 1) / 2;
      StringBuilder a = new StringBuilder(), b = new StringBuilder();
      for (int i = 0; i < n; i++) {
        StringBuilder t = i < k ? a : b;
        if (t.length() > 0) t.append(' ');
        t.append(w[i]);
      }
      String l1 = a.toString(), l2 = b.toString();
      tp.setTypeface(bold);
      float maxW = VW * 0.86f, sz = VH > VW ? 112f : 84f;
      while (sz > 26f) {
        tp.setTextSize(sz);
        if (Math.max(tp.measureText(l1), tp.measureText(l2)) <= maxW) break;
        sz *= 0.94f;
      }
      float lh = sz * 1.1f;
      int lines = (l1.isEmpty() ? 0 : 1) + (l2.isEmpty() ? 0 : 1);
      float sc = 0.78f + 0.22f * pop(u / 0.5f);
      int aa = (int) (al * 255);
      c.save();
      c.translate(VW / 2f, VH * 0.40f);
      c.scale(sc, sc);
      float y = -(lines - 1) * lh / 2f;
      for (int li = 0; li < 2; li++) {
        String ln = li == 0 ? l1 : l2;
        if (ln.isEmpty()) continue;
        tp.setTextSize(sz);
        float x = -tp.measureText(ln) / 2f, by = y + sz * 0.35f;
        tp.setStyle(Paint.Style.STROKE);
        tp.setStrokeJoin(Paint.Join.ROUND);
        tp.setStrokeWidth(sz * 0.2f);
        tp.setColor((aa << 24) | 0x111111);
        c.drawText(ln, x, by, tp);
        tp.setStyle(Paint.Style.FILL);
        tp.setColor((aa << 24) | (li == 1 || lines == 1 ? (EMAS & 0xFFFFFF) : 0xFFFFFF));
        c.drawText(ln, x, by, tp);
        y += lh;
      }
      if (!seriNm.isEmpty()) {
        tp.setTextSize(sz * 0.34f);
        tp.setStyle(Paint.Style.STROKE);
        tp.setStrokeJoin(Paint.Join.ROUND);
        tp.setStrokeWidth(sz * 0.07f);
        tp.setColor((aa << 24) | 0x111111);
        float x = -tp.measureText(seriNm) / 2f, by = y - lh * 0.25f + sz * 0.3f;
        c.drawText(seriNm, x, by, tp);
        tp.setStyle(Paint.Style.FILL);
        tp.setColor(((int) (al * 230) << 24) | 0xE5E7EB);
        c.drawText(seriNm, x, by, tp);
      }
      c.restore();
      tp.setStyle(Paint.Style.FILL);
    }

    /** Petunjuk di akhir video bila seri masih berlanjut: "LANJUT KE BAGIAN n". */
    void lanjutSeri(Canvas c, float VW, float VH, float u) {
      String t = "LANJUT KE BAGIAN " + (seriB + 1);
      float sc = pop(u / 0.45f);
      if (sc <= 0.01f) return;
      tp.setTypeface(bold);
      tp.setTextSize(VH > VW ? 46 : 38);
      float w = tp.measureText(t) + 90, h = VH > VW ? 92 : 76;
      c.save();
      c.translate(VW / 2f, VH * 0.34f);
      c.scale(sc, sc);
      rr(c, -w / 2f, -h / 2f, w / 2f, h / 2f, h / 2f, EMAS);
      tp.setColor(0xFF1F1300);
      c.drawText(t, -w / 2f + 45, h * 0.18f, tp);
      c.restore();
    }

    static float clamp(float x) { return x < 0 ? 0 : (x > 1 ? 1 : x); }
    static float pop(float x) {            // easeOutBack
      x = clamp(x);
      float c1 = 1.70158f, c3 = c1 + 1f;
      float y = x - 1f;
      return 1f + c3 * y * y * y + c1 * y * y;
    }

    void rr(Canvas c, float l, float t, float rt, float b, float rad, int col) {
      p.setStyle(Paint.Style.FILL);
      p.setColor(col);
      r.set(l, t, rt, b);
      c.drawRoundRect(r, rad, rad, p);
    }

    void drawFrame(Canvas c, float VW, float VH, VideoScriptAi.Scene s, int idx, int total, float ts, float dur, float nat, float gt, String host) {
      camVar = Math.max(0, idx);
      int pi = Math.max(0, VideoScriptAi.BGS.indexOf(s.bg));
      boolean aerial = "pulau".equals(s.bg);            // pulau terpencil: pandangan dari atas
      int fk = VideoScriptAi.FOREST.indexOf(s.bg);
      boolean adegan = VideoScriptAi.ADEGAN.contains(s.bg);
      boolean lok = adaLokasi(s.bg);
      boolean hutan = fk >= 0;
      int[] pal = (hutan || aerial || adegan || lok) ? PAL[0] : PAL[pi];
      int accent = (aerial || adegan || lok) ? 0xFFFBBF24 : hutan ? F_ACC[fk] : pal[2];
      textColor = adegan ? 0xFFFFFFFF : 0xFF0F172A;

      // ---- mode jalan: tokoh berjalan di tempat, latar bergeser (parallax). Di adegan penutup melambat lalu berhenti.
      boolean humanHost = "pria".equals(host) || "wanita".equals(host);
      walkMode = humanHost && !aerial && (hutan || lok || "desa".equals(s.bg) || adeganLuar(s.bg));
      float wExtra = 0f, wFak = 1f;
      if (walkMode && "penutup".equals(s.kind)) {
        float u = ts - Math.max(dur - 3f, 0f), kk = 2.5f;
        if (u > 0f) {
          if (u < kk) {
            float q = u / kk;
            wExtra = kk * (q * q * q - 0.5f * q * q * q * q);
            wFak = 1f - q * q * (3f - 2f * q);
          } else {
            wExtra = kk * 0.5f + (u - kk);
            wFak = 0f;
          }
        }
      }
      float wSpd = wFak, wSec = gt - wExtra;
      if (wvt != null && idx >= 0 && idx < wvt.length) {
        wSpd = jalanKecepatan(idx, ts) * wFak;
        wSec = jalanDetik(idx, ts) - wvt[idx] * wExtra;
      }
      walkV = wSpd;
      String ak = humanHost ? aksiDari(s) : "jalan";
      // adegan penutup: setelah berhenti berjalan, tokoh melambai pamit
      if (humanHost && "jalan".equals(ak) && "penutup".equals(s.kind) && idx == total - 1 && (!walkMode || walkV < 0.05f)) ak = "lambai";
      aksiV = ak;
      restV = "jalan".equals(ak) ? 0f : 1f;
      scroll = walkMode ? 150f * Math.max(0f, wSec) : 0f;

      // tata letak adaptif (dihitung dulu karena latar hutan butuh garis tanah)
      boolean tall = VH >= VW * 1.2f;
      float hb = tall ? 250 : 180;                     // batas bawah header
      cardMax = Math.min(450f, VH * 0.30f);
      float cardH = cardTinggi(s.text, VW - 70 - 70 - 120, cardMax, tall ? 330f : 230f);   // kartu mengikuti panjang teks
      float cardTop = VH - cardH - (tall ? 110 : 60);
      float stageH = cardTop - hb;
      float rs = Math.min(tall ? 1.2f : 1f, stageH / 700f);              // tokoh lebih besar di layar tegak
      float ps = Math.min(1f, stageH / 480f);

      float icx = VW / 2f, icy = hb + stageH * 0.5f, iR = Math.min(VW * 0.40f, stageH * 0.46f);
      kamera(c, VW, VH, ts, dur, gt);                  // zoom + geser pelan (gaya sinematik); HUD dan teks tidak ikut
      if ("kustom".equals(s.bg)) {
        drawKustom(c, VW, VH);
      } else if (aerial) {
        drawPulau(c, VW, VH, icx, icy, iR, hb, gt);
      } else if (lok) {
        drawLokasi(c, VW, VH, s.bg, cardTop - 85, hb, gt);
      } else if (adegan) {
        float shA = adeganLuar(s.bg) ? fmod(scroll * 0.8f, VW) : 0f;
        if (shA < 0.5f) drawAdegan(c, VW, VH, s.bg, cardTop - 85, hb, gt);
        else for (int tI = 0; tI < 2; tI++) { c.save(); c.translate(-shA + tI * VW, 0); drawAdegan(c, VW, VH, s.bg, cardTop - 85, hb, gt); c.restore(); }
      } else if (hutan) {
        drawForest(c, VW, VH, fk, cardTop - 85, hb, gt);
      } else {
        // ---- latar gradasi + tekstur
        p.setShader(new LinearGradient(0, 0, 0, VH, pal[0], pal[1], Shader.TileMode.CLAMP));
        p.setStyle(Paint.Style.FILL);
        c.drawRect(0, 0, VW, VH, p);
        p.setShader(null);
        m.setTranslate(gt * 14f, gt * 22f);
        texShader.setLocalMatrix(m);
        c.drawRect(0, 0, VW, VH, tex);

        // kotak melayang
        for (int i = 0; i < 9; i++) {
          float sp = 30 + (i * 37) % 50;
          float x = (i * 173 + 60) % (VW - 40);
          float y = VH - 20 - ((gt * sp + i * 230) % (VH + 80));
          float sz = 36 + (i * 29) % 60;
          c.save();
          c.translate(x, y);
          c.rotate(gt * (20 + i * 7));
          rr(c, -sz / 2, -sz / 2, sz / 2, sz / 2, 10, 0x22FFFFFF);
          c.restore();
        }
      }

      // ---- kehidupan di latar: warga, hewan, burung, kupu-kupu (ikut bergeser saat tokoh berjalan)
      { int wk = waktuDari(s.text); if (wk != 0 && !tanpaWaktu(s.bg)) waktuOverlay(c, VW, VH, wk, latarDalam(s.bg), cardTop - 85, hb, gt); }
      if (!aerial && !lok && !"kustom".equals(s.bg)) Hidup.gambar(c, VW, cardTop - 85, hb, s.bg, gt, scroll);
      c.restore();

      // ---- HUD: titik progres + label jenis scene (gaya seri memakai label bagian + kartu judul di bawah)
      if (!gayaSeri) {
      float dotGap = Math.min(44f, (VW - 140f) / Math.max(1, total - 1));
      float x0 = VW / 2 - (total - 1) * dotGap / 2f;
      for (int i = 0; i < total; i++) {
        p.setColor(i == idx ? accent : (i < idx ? 0xFFFFFFFF : 0x55FFFFFF));
        c.drawCircle(x0 + i * dotGap, hb - 140, i == idx ? 14 : 10, p);
      }
      String label = "pembuka".equals(s.kind) ? "PEMBUKA" : "contoh".equals(s.kind) ? "CONTOH"
          : "penutup".equals(s.kind) ? "PENUTUP"
          : "auto".equals(labelPilih) ? (ceritaMode ? "CERITA" : "MATERI") : labelPilih.toUpperCase(Locale.ROOT);
      tp.setColor(0xFF0F172A);
      tp.setTextSize(40);
      float lw = tp.measureText(label) + 70;
      float lx = VW / 2 - lw / 2;
      rr(c, lx, hb - 80, lx + lw, hb - 4, 38, accent);
      c.drawText(label, lx + 35, hb - 27, tp);
      }

      // ---- panggung: pembawa (robot atau manusia yang berjalan kiri-kanan) + tokoh pendamping + properti
      float fxX = VW * 0.5f, fxY = hb + stageH * 0.12f;
      kamera(c, VW, VH, ts, dur, gt);
      if (aerial) {
        drawAerialStage(c, VW, icx, icy, iR, hb, s, host, gt, ts, nat, enter0(ts), accent, ps);
      } else {
      boolean hasProp = !"none".equals(s.visual);
      boolean human = "pria".equals(host) || "wanita".equals(host);
      Object[] npc = human ? npcDari(s.text) : null;                       // tokoh manusia yang disebut di dialog
      boolean hasChr = chrNama(s) != null && !"none".equals(chrNama(s)) && npc == null;
      boolean compact = hasChr || human;
      boolean pegang = hasChr && hasProp && !"rusa".equals(chrNama(s));   // pendamping memegang ilustrasi (rusa: tetap melayang)
      boolean tanganNpc = human && hasProp && !hasChr && npc != null && pegangDari(s.visual) != null;   // pendamping menyodorkan benda ke tokoh utama
      boolean tangan = human && hasProp && !hasChr && npc == null && !"lambai".equals(aksiV) && pegangDari(s.visual) != null;   // tokoh manusia memegang bendanya sendiri (saat melambai, benda melayang lagi)
      float enter = (ts - 0.05f) / 0.55f;
      boolean speaking = ts < nat - 0.6f;               // mulut bergerak hanya selama narasi
      if (human) {
        boolean duo = hasChr || npc != null;
        float lo = VW * (duo ? 0.20f : 0.22f), hi = VW * (duo ? 0.52f : 0.78f);
        float cx = (lo + hi) / 2f, amp = (hi - lo) / 2f, w = 0.55f;
        float hx, v, face;
        if (walkMode) {
          hx = cx;                 // tokoh di tengah jalur, dunia yang bergeser
          v = walkV;
          face = 1f;               // menghadap kanan
        } else if (restV > 0.5f) {
          hx = cx;                 // sedang berhenti / istirahat: diam di tempat
          v = 0f;
          face = 1f;
        } else {
          hx = cx + amp * (float) Math.sin(w * gt);
          v = (float) Math.cos(w * gt);              // kecepatan: + ke kanan, - ke kiri
          face = clamp(v * 2f + 0.5f) * 2f - 1f;     // berbalik halus di ujung jalur
        }
        c.save();
        c.translate(0, cardTop - 50);
        c.scale(rs, rs);
        dudukDalam = latarDalam(s.bg);
        pegangKey = tangan ? s.visual : null;
        pegangPe = pop((ts - 0.45f) / 0.5f);
        pegangAcc = accent;
        drawHuman(c, hx / rs, gt, enter, speaking, "wanita".equals(host), accent, face, v, exprDari(s));
        pegangKey = null;
        fxX = hx; fxY = cardTop - 50 - 640 * rs;
        c.restore();
      } else {
        float robotX = hasChr ? VW * (hasProp ? (tall ? 0.26f : 0.24f) : (tall ? 0.30f : 0.28f))
            : hasProp ? VW * (tall ? 0.33f : 0.30f) : VW / 2;
        c.save();
        c.translate(robotX, cardTop - 50);
        c.scale(rs, rs);
        drawRobot(c, 0, 0, gt, enter, s.mood, speaking, accent);
        c.restore();
      }
      if (npc != null) {
        float sk = (Float) npc[6];
        boolean sW = walkMode; float sWV = walkV, sR = restV; String sA = aksiV;
        walkMode = false; walkV = 0f; restV = 1f; aksiV = "berdiri";           // pendamping berdiri di tempat, menghadap tokoh utama
        ovHair = (Integer) npc[2]; ovShirt = (Integer) npc[3]; ovPants = (Integer) npc[4]; npcAks = (String) npc[5];
        c.save();
        c.translate(0, cardTop - 50);
        c.scale(rs * sk, rs * sk);
        pegangKey = tanganNpc ? s.visual : null;
        pegangPe = pop((ts - 0.7f) / 0.5f);
        pegangAcc = accent;
        drawHuman(c, VW * (tall ? 0.78f : 0.76f) / (rs * sk), gt, (ts - 0.25f) / 0.55f, false, "wanita".equals(npc[1]), accent, -1f, 0f, "senang");
        pegangKey = null;
        c.restore();
        ovHair = 0; ovShirt = 0; ovPants = 0; npcAks = null;
        walkMode = sW; walkV = sWV; restV = sR; aksiV = sA;
      }
      if (hasChr) {
        c.save();
        c.translate(VW * (tall ? 0.78f : 0.76f), cardTop - 50);
        c.scale(rs, rs);
        drawChar(c, chrNama(s), gt, (ts - 0.25f) / 0.55f, speaking);
        if (pegang) drawPegang(c, chrNama(s), s.visual, gt, accent, pop((ts - 0.45f) / 0.5f));
        c.restore();
      }
      if (hasProp && !pegang && !tangan && !tanganNpc) {
        float pe = pop((ts - 0.35f) / 0.5f) * ps * (compact ? 0.7f : 1f);
        float py = compact ? hb + stageH * 0.30f + (float) Math.sin(gt * 2.2f) * 12
            : hb + stageH * 0.48f + (float) Math.sin(gt * 2.2f) * 16;
        float px = compact ? VW * (tall ? 0.56f : ((human && npc == null && !hasChr) ? 0.68f : 0.52f)) : VW * (tall ? 0.73f : 0.70f);
        c.save();
        c.translate(px, py);
        c.scale(pe, pe);
        drawProp(c, s.visual, gt, accent);
        c.restore();
      }
      }

      // ---- teks efek suara (gerah..., WUSSS!, HAH!, dst.)
      if (s.fx != null && !"none".equals(s.fx)) drawFx(c, s.fx, fxX, Math.max(fxY, hb + 80f), ts, gt);
      c.restore();

      // ---- percikan kilau melayang; di penutup / bintang / centang berubah jadi konfeti
      kilau(c, VW, hb, cardTop, gt, accent, "penutup".equals(s.kind) || "star".equals(s.visual) || "check".equals(s.visual));

      // ---- kartu teks (mengetik per kata)
      if (gayaSeri) {
        gradeSeri(c, VW, VH);
        chipSeri(c, VW, hb, tall);
        if (idx == 0) judulKartu(c, VW, VH, judulSeri.isEmpty() ? judulOtomatis(s.text) : judulSeri, ts - 0.25f);
        if (seriB > 0 && seriB < seriT && idx == total - 1 && ts > dur - 2.8f) lanjutSeri(c, VW, VH, ts - (dur - 2.8f));
        boolean sTepi = subTepi; int sWarna = textColor;      // teks putih bergaris tepi tanpa kartu putih
        subTepi = true; textColor = 0xFFFFFFFF; capTengah = true;
        drawText(c, s.text, ts, nat, VW - 70 - 70 - 120, cardTop, cardH);
        subTepi = sTepi; textColor = sWarna; capTengah = false;
      } else {
        rr(c, 70, cardTop, VW - 70, cardTop + cardH, 56, adegan ? 0xD92B2140 : 0xF2FFFFFF);
        rr(c, 70, cardTop, 106, cardTop + cardH, 18, accent);
        drawText(c, s.text, ts, nat, VW - 70 - 70 - 120, cardTop, cardH);
      }

      // ---- tulisan kecil di akhir video
      if (idx == total - 1 && ts > dur - 2.6f) {
        float wa = clamp((ts - (dur - 2.6f)) / 0.5f);
        String wm = "Dibuat dengan AI Screen Assistant";
        tp.setTextSize(tall ? 34 : 26);
        tp.setColor(((int) (wa * 235) << 24) | 0xFFFFFF);
        tp.setShadowLayer(6, 0, 2, ((int) (wa * 160) << 24));
        c.drawText(wm, (VW - tp.measureText(wm)) / 2f, VH - (tall ? 44 : 20), tp);
        tp.clearShadowLayer();
      }

      // ---- transisi: tirai geser antar scene; fade hitam hanya di awal dan akhir video
      float fade = idx == 0 ? 1f - clamp(ts / 0.3f) : 0f;
      float fo = idx == total - 1 ? clamp((ts - (dur - 0.25f)) / 0.25f) : 0f;
      float a = Math.max(fade, fo);
      if (a > 0) {
        p.setStyle(Paint.Style.FILL);
        p.setColor(((int) (a * 255) << 24) | 0x000000);
        c.drawRect(0, 0, VW, VH, p);
      }
      if (idx < total - 1) tirai(c, VW, VH, clamp((ts - (dur - 0.35f)) / 0.35f), false, accent, (idx + 1) % 3);
      if (idx > 0) tirai(c, VW, VH, clamp(ts / 0.4f), true, accent, idx % 3);
    }

    /** Zoom pelan + geser halus. Pemanggil wajib c.restore(). */
    int camVar = 0;   // nomor adegan: menentukan gaya kamera (zoom masuk, zoom keluar, geser) supaya tiap adegan terasa beda

    void kamera(Canvas c, float VW, float VH, float ts, float dur, float gt) {
      float q = clamp(ts / Math.max(dur, 0.5f));
      int mv = camVar % 4;
      float z, pxk = 0f, pyk = VH / 2f;
      if (mv == 0) z = 1.02f + 0.035f * q;
      else if (mv == 1) z = 1.055f - 0.035f * q;
      else if (mv == 2) { z = 1.045f; pxk = (q - 0.5f) * VW * 0.03f * (((camVar / 4) % 2 == 0) ? 1f : -1f); }
      else { z = 1.03f + 0.085f * q; pyk = VH * 0.56f; }   // mendekat pelan ke tokoh (close-up)
      if (gayaSeri) { z = 1f + (z - 1f) * 2f; if (mv == 3) pyk = VH * 0.5f; }   // gaya seri: gerak kamera lebih terasa
      c.save();
      c.scale(z, z, VW / 2f, pyk);
      c.translate(pxk + (float) Math.sin(gt * 0.35f) * VW * 0.006f, (float) Math.cos(gt * 0.28f) * VH * 0.003f);
    }

    static float frac(float x) { return x - (float) Math.floor(x); }

    /** Percikan kilau yang naik pelan; kalau pesta = true: konfeti berwarna yang jatuh. */
    void kilau(Canvas c, float VW, float hb, float cardTop, float gt, int accent, boolean pesta) {
      final int[] warna = {0xFFFBBF24, 0xFFF472B6, 0xFF60A5FA, 0xFF34D399, 0xFFFFFFFF};
      float H = cardTop - hb;
      int n = pesta ? 26 : 12;
      for (int i = 0; i < n; i++) {
        float x = VW * (0.05f + 0.90f * frac(i * 0.6180339f));
        float v = pesta ? 0.10f + 0.08f * frac(i * 0.31f) : 0.035f + 0.03f * frac(i * 0.47f);
        float u = frac(gt * v + frac(i * 0.7548776f));
        if (pesta) {
          float y = hb + u * H;
          c.save();
          c.translate(x + (float) Math.sin(gt * 2f + i) * 24f, y);
          c.rotate(gt * 160f + i * 40f);
          rr(c, -9, -5, 9, 5, 2, warna[i % warna.length]);
          c.restore();
        } else {
          float y = cardTop - u * H;
          float tw = 0.35f + 0.65f * Math.abs((float) Math.sin(gt * 2.1f + i * 1.7f));
          int a = (int) (tw * 190f * Math.min(1f, Math.min(u, 1f - u) * 6f));
          float r = 4f + 5f * frac(i * 0.83f);
          int col = (a << 24) | 0xFFFFFF;
          dot(c, x + (float) Math.sin(gt + i) * 18f, y, r, col);
          line(c, x + (float) Math.sin(gt + i) * 18f - r * 2.2f, y, x + (float) Math.sin(gt + i) * 18f + r * 2.2f, y, 2f, col);
        }
      }
    }

    /** Pendamping memegang ilustrasi adegan di depan dadanya; untuk HP, satu tangan mengetuk layar. */
    void drawPegang(Canvas c, String chr, String v, float t, int accent, float pe) {
      if (pe <= 0.02f) return;
      float ax, ay, sc;
      int pawCol;
      switch (chr) {
        case "tupai":   ax = -90f; ay = -150f; sc = 0.30f; pawCol = 0xFFD97706; break;
        case "hantu":   ax = 0f;   ay = -125f; sc = 0.30f; pawCol = 0xFF8B5E34; break;
        case "beruang": ax = 0f;   ay = -125f; sc = 0.36f; pawCol = 0xFF8B5A2B; break;
        case "kucing":  ax = -50f; ay = -135f; sc = 0.27f; pawCol = 0xFFF59E0B; break;
        case "anjing":  ax = -50f; ay = -140f; sc = 0.28f; pawCol = 0xFFB45309; break;
        case "ayam":    ax = -30f; ay = -150f; sc = 0.26f; pawCol = 0xFFFFFFFF; break;
        case "kambing": ax = -40f; ay = -150f; sc = 0.28f; pawCol = 0xFFF1F5F9; break;
        case "sapi":    ax = -50f; ay = -160f; sc = 0.32f; pawCol = 0xFFFFFFFF; break;
        case "bebek":   ax = -25f; ay = -100f; sc = 0.24f; pawCol = 0xFFFDE047; break;
        case "burung":  ax = -25f; ay = -130f; sc = 0.24f; pawCol = 0xFF38BDF8; break;
        case "gajah":   ax = -40f; ay = -200f; sc = 0.38f; pawCol = 0xFF94A3B8; break;
        case "singa":   ax = -45f; ay = -140f; sc = 0.28f; pawCol = 0xFFF59E0B; break;
        default:        ax = -22f; ay = -108f; sc = 0.27f; pawCol = 0xFFFFFFFF; break;   // kelinci
      }
      if ("book".equals(v) || "article".equals(v)) sc *= 0.75f;
      float bob = (float) Math.sin(t * 2.2f) * 4f;
      float k = sc * pe;
      c.save();
      c.translate(ax, ay + bob);
      c.scale(k, k);
      drawProp(c, v, t, accent);
      c.restore();
      float hw = ("book".equals(v) ? 190f : 115f) * k;
      float py = ay + bob + 120f * k;
      dot(c, ax - hw * 0.92f, py, 14f, 0x55000000);
      dot(c, ax - hw * 0.92f, py - 2f, 12f, pawCol);
      if ("phone".equals(v)) {                             // jari mengetuk layar
        float tx = ax + (28f + 34f * (float) Math.sin(t * 1.7f)) * k * 2.2f;
        float ty = ay + bob + (20f + 70f * Math.abs((float) Math.sin(t * 2.6f))) * k * 2.2f;
        dot(c, tx, ty, 14f, 0x55000000);
        dot(c, tx, ty - 2f, 12f, pawCol);
      } else {
        dot(c, ax + hw * 0.92f, py, 14f, 0x55000000);
        dot(c, ax + hw * 0.92f, py - 2f, 12f, pawCol);
      }
    }

    void poli(Canvas c, float x1, float y1, float x2, float y2, float x3, float y3, float x4, float y4, int col) {
      path.reset();
      path.moveTo(x1, y1); path.lineTo(x2, y2); path.lineTo(x3, y3); path.lineTo(x4, y4);
      path.close();
      p.setStyle(Paint.Style.FILL);
      p.setColor(col);
      c.drawPath(path, p);
    }

    /**
     * Tirai miring dengan garis aksen. keluar=false: menutup layar dari kanan (prog 0..1, akhir scene).
     * keluar=true: layar terbuka ke kiri (prog 0..1, awal scene berikutnya, mulai dari tertutup penuh).
     */
    void tirai(Canvas c, float VW, float VH, float prog, boolean keluar, int accent, int gaya) {
      float k = 140f, bw = 55f;
      int cn = 0xFF0F172A, ca = accent | 0xFF000000;
      if (gaya == 1) {   // iris: lingkaran gelap menutup / membuka dari tengah layar
        float maxR = (float) Math.sqrt(VW * VW + VH * VH) / 2f + 60f;
        if (!keluar) {
          if (prog <= 0f) return;
          float rad = maxR * prog;
          p.setStyle(Paint.Style.FILL);
          p.setColor(ca); c.drawCircle(VW / 2f, VH / 2f, rad + 34f, p);
          p.setColor(cn); c.drawCircle(VW / 2f, VH / 2f, rad, p);
        } else {
          if (prog >= 1f) return;
          float rad = maxR * prog, w = maxR * 2f;
          p.setStyle(Paint.Style.STROKE);
          p.setStrokeWidth(34f); p.setColor(ca); c.drawCircle(VW / 2f, VH / 2f, rad + 17f, p);
          p.setStrokeWidth(w); p.setColor(cn); c.drawCircle(VW / 2f, VH / 2f, rad + 34f + w / 2f, p);
          p.setStyle(Paint.Style.FILL);
        }
        return;
      }
      if (gaya == 2) {   // pita mendatar: tiap pita menutup / membuka dari kiri dengan jeda
        int nb = 6; float bh = VH / nb;
        for (int i = 0; i < nb; i++) {
          float f = clamp(prog * 1.7f - i * 0.12f);
          float y1 = i * bh, y2 = (i + 1) * bh + 1f;
          if (!keluar) {
            if (f <= 0f) continue;
            float x1 = VW * f + (f < 1f ? 0f : 40f);
            rr(c, -40, y1, x1, y2, 0, ca);
            rr(c, -40, y1, x1 - 30f, y2, 0, cn);
          } else {
            if (f >= 1f) continue;
            float x0 = VW * f;
            rr(c, x0, y1, VW + 40, y2, 0, ca);
            rr(c, x0 + 30f, y1, VW + 40, y2, 0, cn);
          }
        }
        return;
      }
      if (!keluar) {
        if (prog <= 0f) return;
        float xl = (VW + 2 * k) * (1f - prog) - k;
        poli(c, xl + k - bw, 0, VW + 300, 0, VW + 300, VH, xl - k - bw, VH, ca);
        poli(c, xl + k, 0, VW + 300, 0, VW + 300, VH, xl - k, VH, cn);
      } else {
        if (prog >= 1f) return;
        float xr = VW + k - (VW + 2 * k) * prog;
        poli(c, -300, 0, xr + k + bw, 0, xr - k + bw, VH, -300, VH, ca);
        poli(c, -300, 0, xr + k, 0, xr - k, VH, -300, VH, cn);
      }
    }

    static float bobotHuruf(char ch) {
      if (ch == ',' || ch == ';' || ch == ':') return 6f;
      if (ch == '.' || ch == '!' || ch == '?') return 9f;
      if (Character.isWhitespace(ch)) return 0.5f;
      return 1f;
    }

    void drawText(Canvas c, String text, float ts, float nat, float width, float top, float cardH) {
      int len = text.length();
      if (len == 0) return;
      float revealT = Math.max(1.0f, nat * 0.85f - 0.8f);   // selesai kira-kira bersamaan dengan narasi
      float fr = clamp((ts - 0.3f) / revealT);
      int vis;
      if (fr >= 1f) vis = len;
      else {   // kata muncul sesuai tempo bicara: koma dan titik memberi jeda
        float tot = 0f;
        for (int i = 0; i < len; i++) tot += bobotHuruf(text.charAt(i));
        float target = tot * fr, acc = 0f;
        vis = 0;
        while (vis < len && acc + bobotHuruf(text.charAt(vis)) <= target) { acc += bobotHuruf(text.charAt(vis)); vis++; }
      }
      if (vis > 0 && vis < len) { while (vis < len && !Character.isWhitespace(text.charAt(vis))) vis++; }
      if (vis >= len) vis = len;
      int col = subWarna != 0 ? subWarna : textColor;
      tp.setTypeface(subFace != null ? subFace : bold);
      if (cacheLayout == null || !text.equals(cacheText) || vis != cacheVis || cacheW != (int) width) {
        cacheW = (int) width;
        float sz = (len > 70 ? 50 : 58) * (cardMax < 400 ? 0.8f : 1f) * subUkuran;
        SpannableString sp = new SpannableString(text);
        // kata yang belum dibacakan tampil pudar (bukan hilang), jadi kartu tidak terlihat kosong di awal adegan
        if (vis < len) sp.setSpan(new ForegroundColorSpan(subTepi ? 0x00000000 : ((col & 0x00FFFFFF) | 0x47000000)), vis, len, Spannable.SPAN_EXCLUSIVE_EXCLUSIVE);
        StaticLayout lay;
        while (true) {          // mengecil otomatis sampai teks muat di kartu (tidak keluar kartu)
          tp.setTextSize(sz);
          lay = StaticLayout.Builder.obtain(sp, 0, len, tp, (int) width)
              .setAlignment((capTengah ? Layout.Alignment.ALIGN_CENTER : Layout.Alignment.ALIGN_NORMAL)).setLineSpacing(0, 1.12f).build();
          if (lay.getHeight() <= cardMax - 50 || sz <= 24f) break;
          sz *= 0.93f;
        }
        cacheLayout = lay;
        cacheSz = sz;
        cacheText = text;
        cacheVis = vis;
      }
      tp.setTextSize(cacheSz);
      float h = cacheLayout.getHeight();
      c.save();
      c.translate(capTengah ? 130f : 140f, top + (cardH - h) / 2f);
      if (subTepi) {
        boolean terang = ((col >> 16) & 255) + ((col >> 8) & 255) + (col & 255) > 380;
        tp.setStyle(Paint.Style.STROKE);
        tp.setStrokeJoin(Paint.Join.ROUND);
        tp.setStrokeWidth(Math.max(4f, cacheSz * 0.14f));
        tp.setColor(terang ? 0xFF0F172A : 0xFFFFFFFF);
        cacheLayout.draw(c);
        tp.setStyle(Paint.Style.FILL);
      }
      tp.setColor(col);
      cacheLayout.draw(c);
      c.restore();
      tp.setTypeface(bold);
    }

    // -------------------------------------------------- 12 latar adegan bergaya kartun cerita
    static float fmod(float a, float b) { return ((a % b) + b) % b; }
    static float wrapX(float v, float period, float margin) { return fmod(v + margin, period) - margin; }

    void lg(Canvas c, float x1, float y1, float x2, float y2, int c1, int c2) {
      p.setStyle(Paint.Style.FILL);
      p.setShader(new LinearGradient(0, y1, 0, y2, c1, c2, Shader.TileMode.CLAMP));
      c.drawRect(x1, y1, x2, y2, p);
      p.setShader(null);
    }

    void cloud(Canvas c, float x, float y, float s, int col) {
      oval(c, x, y, 95 * s, 34 * s, col);
      oval(c, x - 52 * s, y + 8 * s, 62 * s, 26 * s, col);
      oval(c, x + 58 * s, y + 8 * s, 66 * s, 26 * s, col);
    }

    /** Dinding + lantai ruangan. */
    void interior(Canvas c, float VW, float VH, float gY, int w1, int w2, int f1, int f2) {
      lg(c, 0, 0, VW, gY, w1, w2);
      lg(c, 0, gY, VW, VH, f1, f2);
      rr(c, 0, gY - 14, VW, gY + 4, 0, shade(f1, 0.8f));
      for (int i = 0; i < 14; i++) {
        float bx = VW / 2f + (i - 7) * (VW / 6f), tx = VW / 2f + (i - 7) * (VW / 2.2f);
        line(c, bx, gY + 4, tx, VH, 3, 0x22000000);
      }
    }

    void windowAt(Canvas c, float x, float y, float w, float h, int curtain, float gt) {
      rr(c, x - 12, y - 12, x + w + 12, y + h + 12, 10, 0xFFFFFFFF);
      lg(c, x, y, x + w, y + h, 0xFF7DD3FC, 0xFFE0F2FE);
      dot(c, x + w * 0.7f, y + h * 0.3f, 60, 0x55FFF176);
      dot(c, x + w * 0.7f, y + h * 0.3f, 32, 0xFFFFF176);
      cloud(c, x + w * 0.3f + (float) Math.sin(gt * 0.3f) * 14, y + h * 0.25f, 0.5f, 0xCCFFFFFF);
      float sw = (float) Math.sin(gt * 2f) * 6;
      line(c, x + w * 0.05f, y + h * 0.95f, x + w * 0.5f + sw, y + h * 0.62f, 8, 0xFF16A34A);
      oval(c, x + w * 0.45f + sw, y + h * 0.62f, 34, 14, 0xFF22C55E);
      rr(c, x + w / 2 - 5, y, x + w / 2 + 5, y + h, 0, 0xFFFFFFFF);
      rr(c, x, y + h / 2 - 5, x + w, y + h / 2 + 5, 0, 0xFFFFFFFF);
      rr(c, x - 64, y - 30, x + 26, y + h + 70, 12, curtain);
      rr(c, x + w - 26, y - 30, x + w + 64, y + h + 70, 12, curtain);
    }

    void wallClock(Canvas c, float x, float y, float rad, float gt) {
      dot(c, x, y, rad + 8, 0xFF334155);
      dot(c, x, y, rad, 0xFFFFFFFF);
      line(c, x, y, x, y - rad * 0.65f, 5, 0xFF334155);
      float a = (float) Math.toRadians(gt * 20 - 90);
      line(c, x, y, x + (float) Math.cos(a) * rad * 0.8f, y + (float) Math.sin(a) * rad * 0.8f, 3, 0xFFEF4444);
    }

    void flower(Canvas c, float x, float baseY, float h, int col, float gt, int i) {
      float sw = (float) Math.sin(gt * 1.6f + i) * 5;
      line(c, x, baseY, x + sw, baseY - h, 5, 0xFF16A34A);
      oval(c, x + sw - 14, baseY - h * 0.4f, 16, 7, 0xFF22C55E);
      for (int k = 0; k < 5; k++) {
        double a = k * Math.PI * 2 / 5;
        dot(c, x + sw + (float) Math.cos(a) * 13, baseY - h + (float) Math.sin(a) * 13, 10, col);
      }
      dot(c, x + sw, baseY - h, 8, 0xFFFDE047);
    }

    void butterfly(Canvas c, float x, float y, float gt, int col) {
      float fl = Math.abs((float) Math.sin(gt * 12)) * 0.8f + 0.2f;
      oval(c, x - 10, y, 12 * fl, 16, col);
      oval(c, x + 10, y, 12 * fl, 16, col);
      rr(c, x - 2, y - 10, x + 2, y + 10, 2, 0xFF1F2937);
    }

    void bgTree(Canvas c, float x, float gY, float h, float gt, int i, boolean mango) {
      float sw = (float) Math.sin(gt * 1.1f + i) * 6;
      rr(c, x - 26, gY - h, x + 26, gY + 6, 8, 0xFF8B5A2B);
      dot(c, x - 90 + sw, gY - h - 20, 100, 0xFF16A34A);
      dot(c, x + 90 + sw, gY - h - 20, 100, 0xFF16A34A);
      dot(c, x + sw, gY - h - 90, 115, 0xFF22C55E);
      if (mango) for (int k = 0; k < 6; k++) oval(c, x - 110 + k * 44 + sw, gY - h - 40 - (k % 3) * 48, 14, 19, 0xFFF59E0B);
    }

    void drawAdegan(Canvas c, float VW, float VH, String key, float gY, float hb, float gt) {
      p.setStyle(Paint.Style.FILL);
      switch (key) {
        case "kamar": {
          interior(c, VW, VH, gY, 0xFFE0D2BC, 0xFFCDBBA0, 0xFFB98B5E, 0xFF9C7048);
          windowAt(c, VW * 0.30f, hb + 20, 240, 270, 0xFFF9A8D4, gt);
          rr(c, VW * 0.02f, gY - 400, VW * 0.02f + 200, gY + 6, 8, 0xFF8D5B3A);
          rr(c, VW * 0.02f - 10, gY - 420, VW * 0.02f + 210, gY - 396, 6, 0xFF70462A);
          line(c, VW * 0.02f + 100, gY - 380, VW * 0.02f + 100, gY, 4, 0xFF5E3A22);
          dot(c, VW * 0.02f + 84, gY - 200, 7, 0xFFFDE68A);
          dot(c, VW * 0.02f + 116, gY - 200, 7, 0xFFFDE68A);
          rr(c, VW * 0.44f, gY - 360, VW * 0.98f, gY - 60, 28, 0xFFA16C3A);
          rr(c, VW * 0.455f, gY - 340, VW * 0.965f, gY - 80, 22, 0xFFB98050);
          rr(c, VW * 0.43f, gY - 200, VW * 0.99f, gY + 14, 16, 0xFF5B8DEF);
          for (int i = 0; i < 6; i++) line(c, VW * 0.47f + i * 70, gY - 170, VW * 0.47f + i * 70 - 14, gY - 20, 6, 0x33FFFFFF);
          rr(c, VW * 0.46f, gY - 262, VW * 0.68f, gY - 186, 30, 0xFFFFFFFF);
          rr(c, VW * 0.43f, gY - 200, VW * 0.99f, gY - 160, 16, 0xFF4A78D8);
          wallClock(c, VW * 0.88f, hb + 90, 50, gt);
          rr(c, VW * 0.06f, hb + 40, VW * 0.06f + 120, hb + 130, 6, 0xFF6B7280);
          rr(c, VW * 0.06f + 8, hb + 48, VW * 0.06f + 112, hb + 122, 4, 0xFFA7C4A0);
          break;
        }
        case "dapur": {
          interior(c, VW, VH, gY, 0xFFBFE3DF, 0xFFA7D1CC, 0xFFD6C5A0, 0xFFB9A57C);
          for (float x = 0; x < VW; x += 70) line(c, x, hb, x, gY, 2, 0x33FFFFFF);
          for (float y = hb; y < gY; y += 70) line(c, 0, y, VW, y, 2, 0x33FFFFFF);
          for (int i = 0; i < 3; i++) {
            float lx = VW * (0.2f + i * 0.3f);
            line(c, lx, hb, lx, hb + 100, 4, 0xFF94A3B8);
            oval(c, lx, hb + 112, 46, 28, 0xFF64748B);
            dot(c, lx, hb + 136, 12, 0xAAFDE047);
          }
          rr(c, 0, gY - 300, VW, gY + 6, 0, 0xFFA86F3C);
          for (int i = 0; i < 6; i++) {
            float x0 = i * VW / 6f;
            rr(c, x0 + 14, gY - 270, x0 + VW / 6f - 14, gY - 20, 8, 0xFF8D5B2E);
            dot(c, x0 + VW / 6f - 40, gY - 150, 7, 0xFFFDE68A);
          }
          rr(c, 0, gY - 318, VW, gY - 292, 0, 0xFFE5E7EB);
          oval(c, VW * 0.14f, gY - 332, 78, 24, 0xFFFFFFFF);
          for (int i = 0; i < 4; i++) dot(c, VW * 0.14f - 36 + i * 24, gY - 346, 14, i % 2 == 0 ? 0xFFEF4444 : 0xFFF59E0B);
          oval(c, VW * 0.36f, gY - 326, 90, 18, 0xFFF1F5F9);
          rr(c, VW * 0.34f, gY - 360, VW * 0.38f, gY - 330, 8, 0xFFD97706);
          rr(c, VW * 0.60f, gY - 362, VW * 0.60f + 54, gY - 320, 8, 0xFFF1F5F9);
          rr(c, VW * 0.72f, gY - 400, VW * 0.72f + 150, gY - 322, 10, 0xFF475569);
          rr(c, VW * 0.72f - 10, gY - 416, VW * 0.72f + 160, gY - 396, 8, 0xFF334155);
          for (int i = 0; i < 3; i++) {
            float sx2 = VW * 0.72f + 40 + i * 36, sy2 = gY - 420 - fmod(gt * 40 + i * 30, 90);
            dot(c, sx2, sy2, 12 + i * 2, ((int) (90 - fmod(gt * 40 + i * 30, 90)) << 24) | 0x00FFFFFF);
          }
          break;
        }
        case "ruang_tamu": {
          interior(c, VW, VH, gY, 0xFFC7D2E3, 0xFFB4C2D8, 0xFFC8A982, 0xFFA98B62);
          rr(c, VW * 0.08f, gY - 340, VW * 0.64f, gY - 170, 50, 0xFF5B7BA0);
          rr(c, VW * 0.07f, gY - 260, VW * 0.65f, gY + 8, 40, 0xFF6D8FB5);
          rr(c, VW * 0.04f, gY - 250, VW * 0.12f, gY, 30, 0xFF5B7BA0);
          rr(c, VW * 0.60f, gY - 250, VW * 0.68f, gY, 30, 0xFF5B7BA0);
          rr(c, VW * 0.15f, gY - 300, VW * 0.27f, gY - 190, 24, 0xFFFCA5A5);
          rr(c, VW * 0.42f, gY - 300, VW * 0.54f, gY - 190, 24, 0xFFFDE68A);
          rr(c, VW * 0.72f, hb + 40, VW * 0.72f + 200, hb + 220, 10, 0xFFFFFFFF);
          rr(c, VW * 0.72f + 14, hb + 54, VW * 0.72f + 186, hb + 206, 6, 0xFF93C5FD);
          dot(c, VW * 0.72f + 100, hb + 140, 30, 0xFFFDE047);
          line(c, VW * 0.9f, gY - 320, VW * 0.9f, gY, 8, 0xFF94A3B8);
          tri(c, VW * 0.9f - 54, gY - 320, VW * 0.9f + 54, gY - 320, VW * 0.9f, gY - 410, 0xFFFDE68A);
          dot(c, VW * 0.9f, gY - 330, 120, 0x18FDE047);
          rr(c, VW * 0.71f, gY - 90, VW * 0.71f + 70, gY, 10, 0xFFB45309);
          oval(c, VW * 0.71f + 35, gY - 150, 50, 24, 0xFF22C55E);
          oval(c, VW * 0.71f + 5, gY - 120, 26, 14, 0xFF16A34A);
          break;
        }
        case "kelas": {
          interior(c, VW, VH, gY, 0xFFF1E6C8, 0xFFE6D8B0, 0xFFC9A978, 0xFFA98B5A);
          rr(c, VW * 0.10f, hb + 30, VW * 0.90f, hb + 360, 12, 0xFF8D5B2E);
          rr(c, VW * 0.10f + 14, hb + 44, VW * 0.90f - 14, hb + 346, 8, 0xFF2F6B4F);
          line(c, VW * 0.16f, hb + 110, VW * 0.5f, hb + 100, 6, 0x88FFFFFF);
          line(c, VW * 0.16f, hb + 170, VW * 0.62f, hb + 176, 6, 0x88FFFFFF);
          line(c, VW * 0.16f, hb + 230, VW * 0.40f, hb + 226, 6, 0x88FDE047);
          rr(c, VW * 0.10f, hb + 360, VW * 0.90f, hb + 378, 4, 0xFF70462A);
          wallClock(c, VW * 0.92f, hb + 440 > gY - 120 ? gY - 160 : hb + 440, 40, gt);
          for (int d = 0; d < 2; d++) {
            float dx = VW * (d == 0 ? 0.04f : 0.64f);
            rr(c, dx, gY - 170, dx + 300, gY - 140, 6, 0xFFB07A3F);
            rr(c, dx + 24, gY - 140, dx + 36, gY + 4, 3, 0xFF70462A);
            rr(c, dx + 264, gY - 140, dx + 276, gY + 4, 3, 0xFF70462A);
            rr(c, dx + 30, gY - 320 + 120, dx + 70, gY - 170, 8, 0xFF9A6A38);
          }
          break;
        }
        case "perpustakaan": {
          interior(c, VW, VH, gY, 0xFF5B4030, 0xFF4A3326, 0xFF7A5230, 0xFF5E3F24);
          float rh = Math.max(80f, (gY - hb - 60) / 3f);
          int[] bc = {0xFFEF4444, 0xFF3B82F6, 0xFFF59E0B, 0xFF22C55E, 0xFF8B5CF6, 0xFFEC4899, 0xFF14B8A6};
          for (int row = 0; row < 3; row++) {
            float y0 = hb + 20 + row * rh;
            for (int i = 0; i * 26 < VW + 26; i++) {
              float bw = 18 + (i * 7 + row * 3) % 12, bh = rh * (0.55f + ((i * 37 + row * 11) % 40) / 100f);
              rr(c, i * 26, y0 + rh - bh, i * 26 + bw, y0 + rh, 3, bc[(i + row * 2) % bc.length]);
            }
            rr(c, 0, y0 + rh, VW, y0 + rh + 14, 0, 0xFF3B2718);
          }
          dot(c, VW * 0.5f, hb + 10, 280, 0x1EFDE047);
          break;
        }
        case "klinik": {
          interior(c, VW, VH, gY, 0xFFE6F4F1, 0xFFD4ECE8, 0xFFCBD5E1, 0xFFAFBBCC);
          rr(c, VW * 0.10f, hb + 30, VW * 0.10f + 170, hb + 200, 18, 0xFFFFFFFF);
          rr(c, VW * 0.10f + 62, hb + 56, VW * 0.10f + 108, hb + 174, 6, 0xFFEF4444);
          rr(c, VW * 0.10f + 26, hb + 92, VW * 0.10f + 144, hb + 138, 6, 0xFFEF4444);
          for (int i = 0; i < 6; i++) rr(c, VW * 0.32f + i * 34, hb, VW * 0.32f + i * 34 + 22, gY - 120, 0, 0x55A7F3D0);
          rr(c, VW * 0.46f, gY - 190, VW * 0.99f, gY + 6, 14, 0xFFFFFFFF);
          rr(c, VW * 0.46f, gY - 190, VW * 0.99f, gY - 150, 14, 0xFF93C5FD);
          rr(c, VW * 0.48f, gY - 250, VW * 0.64f, gY - 180, 28, 0xFFF1F5F9);
          line(c, VW * 0.41f, gY - 400, VW * 0.41f, gY, 6, 0xFF94A3B8);
          rr(c, VW * 0.41f - 20, gY - 400, VW * 0.41f + 20, gY - 310, 10, 0xFFBAE6FD);
          dot(c, VW * 0.41f, gY - 290 + fmod(gt * 30, 40), 5, 0xFF38BDF8);
          // tambahan: jam dinding dan lemari obat berisi botol, supaya klinik tidak terlihat kosong
          wallClock(c, VW * 0.86f, hb + 100, 46, gt);
          float lx = VW * 0.02f;
          rr(c, lx, gY - 380, lx + 200, gY + 6, 12, 0xFFF8FAFC);
          rr(c, lx, gY - 380, lx + 200, gY - 350, 12, 0xFF93C5FD);
          for (int i = 0; i < 3; i++) {
            float ry = gY - 300 + i * 100;
            for (int j = 0; j < 4; j++) {
              int bc = (i + j) % 3 == 0 ? 0xFFEF4444 : (i + j) % 3 == 1 ? 0xFF22C55E : 0xFF3B82F6;
              rr(c, lx + 24 + j * 40, ry + 20, lx + 50 + j * 40, ry + 70, 5, bc);
              rr(c, lx + 29 + j * 40, ry + 8, lx + 45 + j * 40, ry + 22, 3, 0xFFFFFFFF);
            }
            rr(c, lx + 12, ry + 70, lx + 188, ry + 80, 3, 0xFFCBD5E1);
          }
          line(c, lx + 100, gY - 350, lx + 100, gY, 4, 0xFFCBD5E1);
          break;
        }
        case "halaman": {
          lg(c, 0, 0, VW, gY, 0xFF7DD3FC, 0xFFE0F2FE);
          dot(c, VW * 0.82f, hb + 90, 130, 0x33FFF176);
          dot(c, VW * 0.82f, hb + 90, 70, 0xFFFFF176);
          for (int i = 0; i < 3; i++) cloud(c, fmod(gt * 14 + i * 430, VW + 300) - 150, hb + 40 + i * 80, 1f, 0xCCFFFFFF);
          lg(c, 0, gY - 100, VW, VH, 0xFF86EFAC, 0xFF22C55E);
          for (float x = -10; x < VW; x += 54) {
            rr(c, x, gY - 160, x + 34, gY + 10, 8, 0xFFFFFFFF);
            tri(c, x, gY - 160, x + 34, gY - 160, x + 17, gY - 192, 0xFFFFFFFF);
          }
          rr(c, 0, gY - 120, VW, gY - 98, 0, 0xFFF1F5F9);
          rr(c, 0, gY - 50, VW, gY - 28, 0, 0xFFF1F5F9);
          bgTree(c, VW * 0.16f, gY - 10, 330, gt, 1, true);
          int[] fc = {0xFFF472B6, 0xFFFACC15, 0xFFFB7185, 0xFFFFFFFF, 0xFFC084FC};
          for (int i = 0; i < 11; i++) flower(c, (i * 109 + 70) % (VW - 40) + 20, gY + 46, 90 + (i * 31) % 70, fc[i % 5], gt, i);
          butterfly(c, fmod(gt * 60, VW + 100) - 50, hb + 300 + (float) Math.sin(gt * 2) * 40, gt, 0xFFFB923C);
          butterfly(c, VW - fmod(gt * 45, VW + 100) + 50, hb + 420 + (float) Math.sin(gt * 2.6f) * 30, gt, 0xFFA78BFA);
          for (int i = 0; i < 9; i++) {
            float px2 = fmod(i * 131 + gt * (20 + i * 2), VW + 60) - 30, py2 = fmod(i * 177 + gt * (50 + i * 4), gY - hb) + hb;
            c.save(); c.translate(px2, py2); c.rotate(gt * 80 + i * 30); oval(c, 0, 0, 12, 6, 0xCCF9A8D4); c.restore();
          }
          break;
        }
        case "ladang": {
          lg(c, 0, 0, VW, gY, 0xFFE9D8A6, 0xFFF6E7C1);
          dot(c, VW * 0.78f, hb + 100, 170, 0x33FDBA74);
          dot(c, VW * 0.78f, hb + 100, 100, 0xFFFB923C);
          path.reset(); path.moveTo(0, gY - 40);
          for (float x = 0; x <= VW + 40; x += 40) path.lineTo(x, gY - 150 - 50 * (float) Math.sin(x * 0.005f + 2));
          path.lineTo(VW + 40, gY - 40); path.close();
          p.setStyle(Paint.Style.FILL); p.setColor(0xFFC9A66B); c.drawPath(path, p);
          for (float x = -10; x < VW; x += 54) {
            rr(c, x, gY - 140, x + 30, gY + 8, 6, 0xFFD6BC8A);
            tri(c, x, gY - 140, x + 30, gY - 140, x + 15, gY - 168, 0xFFD6BC8A);
          }
          rr(c, 0, gY - 100, VW, gY - 82, 0, 0xFFC4A874);
          lg(c, 0, gY - 30, VW, VH, 0xFFC8A061, 0xFF9A7440);
          for (int i = 0; i < 10; i++) {
            float cx2 = (i * 211 + 40) % VW, cy2 = gY - 10 + (i * 29) % 70;
            line(c, cx2, cy2, cx2 + 40, cy2 + 14, 4, 0x558B6B3A);
            line(c, cx2 + 40, cy2 + 14, cx2 + 70, cy2 + 4, 4, 0x558B6B3A);
          }
          rr(c, VW * 0.18f - 20, gY - 340, VW * 0.18f + 20, gY + 8, 8, 0xFF6B4A2B);
          line(c, VW * 0.18f, gY - 260, VW * 0.18f - 110, gY - 360, 12, 0xFF6B4A2B);
          line(c, VW * 0.18f, gY - 300, VW * 0.18f + 100, gY - 400, 12, 0xFF6B4A2B);
          line(c, VW * 0.18f - 70, gY - 320, VW * 0.18f - 120, gY - 300, 7, 0xFF6B4A2B);
          for (int i = 0; i < 5; i++) {
            float x = VW * (0.45f + i * 0.1f);
            line(c, x, gY + 40, x + 14, gY - 40, 5, 0xFF8B6B3A);
            oval(c, x + 24, gY - 36, 22, 8, 0xFFA16207);
          }
          for (int i = 0; i < 6; i++) {
            float y = gY - 40 + i * 12;
            line(c, 0, y + (float) Math.sin(gt * 3 + i) * 3, VW, y + (float) Math.sin(gt * 3 + i + 1) * 3, 3, 0x14FFFFFF);
          }
          break;
        }
        case "jalan": {
          lg(c, 0, 0, VW, gY, 0xFF93C5FD, 0xFFE0F2FE);
          int[] bcol = {0xFF94A3B8, 0xFFCBD5E1, 0xFFA8B5C8, 0xFFE2D9C5, 0xFF9AA9BE};
          for (int i = 0; i < 8; i++) {
            float bx = i * (VW / 7f) - 20, bh = 220 + (i * 67) % 200, bw = VW / 7f - 8;
            rr(c, bx, gY - 60 - bh, bx + bw, gY - 60, 0, bcol[i % 5]);
            for (int wy = 0; wy < bh - 40; wy += 54) for (int wx = 0; wx + 40 < bw; wx += 48)
              rr(c, bx + 14 + wx, gY - 60 - bh + 20 + wy, bx + 38 + wx, gY - 60 - bh + 50 + wy, 3, ((wx / 48 + wy / 54 + i) % 3 == 0) ? 0xFFFDE68A : 0xFF7DA2C9);
          }
          rr(c, 0, gY - 60, VW, gY, 0, 0xFF4B5563);
          for (float x = -fmod(gt * 120, 120); x < VW; x += 120) rr(c, x, gY - 32, x + 60, gY - 26, 2, 0xFFFDE047);
          float carx = fmod(gt * 160, VW + 500) - 250;
          rr(c, carx, gY - 92, carx + 150, gY - 44, 14, 0xFFEF4444);
          rr(c, carx + 36, gY - 124, carx + 112, gY - 84, 12, 0xFFFCA5A5);
          dot(c, carx + 34, gY - 42, 16, 0xFF111827); dot(c, carx + 116, gY - 42, 16, 0xFF111827);
          lg(c, 0, gY, VW, VH, 0xFFD1D5DB, 0xFFB6BDC8);
          for (float x = 0; x < VW; x += 140) line(c, x, gY, x - 30, VH, 3, 0x22000000);
          line(c, VW * 0.9f, gY - 330, VW * 0.9f, gY + 4, 10, 0xFF475569);
          rr(c, VW * 0.9f - 50, gY - 346, VW * 0.9f + 20, gY - 316, 10, 0xFF475569);
          dot(c, VW * 0.9f - 30, gY - 304, 16, 0xFFFDE68A);
          break;
        }
        case "taman": {
          lg(c, 0, 0, VW, gY, 0xFF7DD3FC, 0xFFE0F2FE);
          for (int i = 0; i < 2; i++) cloud(c, fmod(gt * 12 + i * 600, VW + 300) - 150, hb + 50 + i * 90, 1f, 0xCCFFFFFF);
          rr(c, 0, gY - 120, VW, gY, 0, 0xFF4ADE80);
          bgTree(c, VW * 0.12f, gY - 10, 300, gt, 0, false);
          bgTree(c, VW * 0.5f, gY - 10, 250, gt, 2, false);
          bgTree(c, VW * 0.88f, gY - 10, 320, gt, 4, false);
          lg(c, 0, gY, VW, VH, 0xFFEBDDBA, 0xFFD7C497);
          rr(c, VW * 0.28f, gY - 130, VW * 0.28f + 280, gY - 100, 8, 0xFF8B5A2B);
          rr(c, VW * 0.28f, gY - 190, VW * 0.28f + 280, gY - 150, 8, 0xFFA16C3A);
          rr(c, VW * 0.28f + 24, gY - 100, VW * 0.28f + 40, gY - 14, 4, 0xFF334155);
          rr(c, VW * 0.28f + 240, gY - 100, VW * 0.28f + 256, gY - 14, 4, 0xFF334155);
          int[] fc2 = {0xFFF472B6, 0xFFFACC15, 0xFFFB7185, 0xFFC084FC};
          for (int i = 0; i < 8; i++) flower(c, (i * 143 + 60) % (VW - 40) + 20, gY - 16, 50 + (i * 23) % 40, fc2[i % 4], gt, i);
          butterfly(c, fmod(gt * 55, VW + 100) - 50, hb + 320 + (float) Math.sin(gt * 2) * 40, gt, 0xFFFB923C);
          for (int i = 0; i < 2; i++) {
            float bx = fmod(gt * (80 + i * 30) + i * 300, VW + 200) - 100, by = hb + 140 + i * 70 + (float) Math.sin(gt * 3 + i) * 12;
            line(c, bx - 16, by, bx, by + 8 * (float) Math.sin(gt * 10), 4, 0xFF334155);
            line(c, bx, by + 8 * (float) Math.sin(gt * 10), bx + 16, by, 4, 0xFF334155);
          }
          break;
        }
        case "pasar": {
          interior(c, VW, VH, gY, 0xFFFDE9B0, 0xFFF9D977, 0xFFD6C7A7, 0xFFB5A583);
          for (int i = 0; i < 10; i++) {
            float x0 = i * VW / 10f;
            rr(c, x0, hb, x0 + VW / 10f, hb + 110, 0, i % 2 == 0 ? 0xFFEF4444 : 0xFFFFFFFF);
            oval(c, x0 + VW / 20f, hb + 110, VW / 20f, 24, i % 2 == 0 ? 0xFFEF4444 : 0xFFFFFFFF);
          }
          for (int s2 = 0; s2 < 2; s2++) {
            float x0 = VW * (s2 == 0 ? 0.03f : 0.56f);
            rr(c, x0, gY - 190, x0 + VW * 0.4f, gY - 150, 8, 0xFF8B5A2B);
            rr(c, x0 + 20, gY - 150, x0 + 40, gY + 4, 4, 0xFF6B4423);
            rr(c, x0 + VW * 0.4f - 40, gY - 150, x0 + VW * 0.4f - 20, gY + 4, 4, 0xFF6B4423);
            int[] fr = {0xFFEF4444, 0xFFF59E0B, 0xFF22C55E, 0xFFA855F7};
            for (int k = 0; k < 3; k++) {
              float cx2 = x0 + 40 + k * (VW * 0.4f - 80) / 3f;
              rr(c, cx2, gY - 250, cx2 + (VW * 0.4f - 80) / 3f - 14, gY - 190, 8, 0xFFB45309);
              for (int j = 0; j < 5; j++) dot(c, cx2 + 18 + j * 18, gY - 262 + (j % 2) * 8, 15, fr[(k + s2 * 2 + j) % 4]);
            }
          }
          for (int i = 0; i < 4; i++) {
            float lx = VW * (0.2f + i * 0.2f);
            line(c, lx, hb + 130, lx, hb + 190 + (float) Math.sin(gt * 2 + i) * 6, 3, 0xFF78350F);
            dot(c, lx, hb + 210 + (float) Math.sin(gt * 2 + i) * 6, 22, 0xFFEF4444);
          }
          break;
        }
        case "pantai": {
          lg(c, 0, 0, VW, gY - 120, 0xFF38BDF8, 0xFFBAE6FD);
          dot(c, VW * 0.8f, hb + 80, 130, 0x33FFF176);
          dot(c, VW * 0.8f, hb + 80, 70, 0xFFFFF176);
          cloud(c, fmod(gt * 12, VW + 300) - 150, hb + 50, 1f, 0xCCFFFFFF);
          lg(c, 0, gY - 240, VW, gY - 40, 0xFF0EA5E9, 0xFF38BDF8);
          for (int i = 0; i < 9; i++) {
            float wx = fmod(i * 230 + gt * 30, VW + 200) - 100, wy = gY - 220 + (i % 4) * 40;
            line(c, wx, wy, wx + 90, wy, 5, 0x66FFFFFF);
          }
          lg(c, 0, gY - 50, VW, VH, 0xFFFDE68A, 0xFFF5D18B);
          for (float x = 0; x <= VW; x += 30) dot(c, x, gY - 50 + (float) Math.sin(x * 0.03f + gt * 2) * 8, 22, 0xAAFFFFFF);
          path.reset(); path.moveTo(VW * 0.12f, gY + 20); path.quadTo(VW * 0.1f, gY - 200, VW * 0.19f, gY - 380);
          p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(34); p.setStrokeCap(Paint.Cap.ROUND); p.setColor(0xFF8B5A2B);
          c.drawPath(path, p); p.setStyle(Paint.Style.FILL);
          for (int k = 0; k < 6; k++) {
            c.save(); c.translate(VW * 0.19f, gY - 380); c.rotate(-80 + k * 32 + (float) Math.sin(gt * 1.5f + k) * 4);
            oval(c, 80, 0, 90, 18, k % 2 == 0 ? 0xFF16A34A : 0xFF22C55E);
            c.restore();
          }
          float ux = VW * 0.82f;
          line(c, ux, gY - 260, ux, gY + 10, 8, 0xFF78350F);
          for (int k = 0; k < 6; k++) {
            p.setColor(k % 2 == 0 ? 0xFFEF4444 : 0xFFFFFFFF);
            r.set(ux - 130, gY - 330, ux + 130, gY - 190);
            c.drawArc(r, 180 + k * 30, 30, true, p);
          }
          dot(c, VW * 0.5f, gY + 14, 10, 0xFFFDA4AF);
          dot(c, VW * 0.56f, gY + 26, 8, 0xFFFBCFE8);
          for (int i = 0; i < 2; i++) {
            float bx = fmod(gt * (70 + i * 30) + i * 400, VW + 200) - 100, by = hb + 140 + i * 80;
            line(c, bx - 18, by, bx, by + 9 * (float) Math.sin(gt * 9), 4, 0xFFFFFFFF);
            line(c, bx, by + 9 * (float) Math.sin(gt * 9), bx + 18, by, 4, 0xFFFFFFFF);
          }
          break;
        }
        case "desa": {
          lg(c, 0, 0, VW, gY - 110, 0xFF60A5FA, 0xFFFEF3C7);
          dot(c, VW * 0.18f, hb + 90, 120, 0x33FFF176);
          dot(c, VW * 0.18f, hb + 90, 64, 0xFFFFF176);
          for (int i = 0; i < 2; i++) cloud(c, fmod(gt * 10 + i * 560, VW + 300) - 150, hb + 60 + i * 80, 1f, 0xDDFFFFFF);
          tri(c, VW * 0.05f, gY - 110, VW * 0.30f, gY - 400, VW * 0.58f, gY - 110, 0xFF7C9CC4);
          tri(c, VW * 0.40f, gY - 110, VW * 0.68f, gY - 340, VW * 0.98f, gY - 110, 0xFF8EAED3);
          oval(c, VW * 0.25f, gY - 90, VW * 0.5f, 80, 0xFF6FBF73);
          oval(c, VW * 0.80f, gY - 80, VW * 0.5f, 70, 0xFF5DAE62);
          lg(c, 0, gY - 130, VW, gY, 0xFFA3D977, 0xFF6BAF3A);
          for (int i = 0; i < 5; i++) {
            float yy = gY - 118 + i * 24;
            line(c, 0, yy, VW, yy, 4, 0x3322863A);
            for (float x = -fmod(scroll + gt * 6 + i * 31, 40); x < VW; x += 40)
              line(c, x, yy + 12, x + 6, yy + 2 + (float) Math.sin(gt * 3 + x) * 3, 3, 0x6622863A);
          }
          float hx = wrapX(VW * 0.70f - scroll * 0.5f, VW + 700f, 350f);
          rr(c, hx, gY - 230, hx + 220, gY - 100, 6, 0xFFE9D8B4);
          tri(c, hx - 24, gY - 226, hx + 110, gY - 330, hx + 244, gY - 226, 0xFFB45309);
          rr(c, hx + 28, gY - 190, hx + 88, gY - 130, 6, 0xFF7DD3FC);
          rr(c, hx + 128, gY - 190, hx + 190, gY - 100, 6, 0xFF8B5A2B);
          float[] kx = {wrapX(VW * 0.10f - scroll * 0.5f, VW + 500f, 250f), wrapX(VW * 0.55f - scroll * 0.5f, VW + 500f, 250f)};
          for (int i = 0; i < 2; i++) {
            line(c, kx[i], gY - 20, kx[i] + 20, gY - 300, 18, 0xFF8B5A2B);
            palmTop(c, kx[i] + 20, gY - 310, 90, gt, i);
          }
          lg(c, 0, gY, VW, VH, 0xFFD9C08C, 0xFFB8985F);
          for (int i = 0; i < 7; i++) oval(c, wrapX((i * 191 + 80) - scroll, VW + 80f, 40f), gY + 40 + (i * 53) % 200, 22 + i % 3 * 8, 8, 0x22000000);
          int[] fcd = {0xFFF472B6, 0xFFFACC15, 0xFFFB7185};
          for (int i = 0; i < 5; i++) flower(c, wrapX((i * 233 + 40) % (VW - 40) + 20 - scroll, VW + 80f, 40f), gY + 6, 46 + (i * 17) % 30, fcd[i % 3], gt, i);
          for (int i = 0; i < 2; i++) {
            float bx = fmod(gt * (80 + i * 30) + i * 300, VW + 200) - 100, by = hb + 140 + i * 70 + (float) Math.sin(gt * 3 + i) * 12;
            line(c, bx - 16, by, bx, by + 8 * (float) Math.sin(gt * 10), 4, 0xFF334155);
            line(c, bx, by + 8 * (float) Math.sin(gt * 10), bx + 16, by, 4, 0xFF334155);
          }
          break;
        }
        case "angkasa": {
          lg(c, 0, 0, VW, gY, 0xFF04050E, 0xFF1E1B4B);
          dot(c, VW * 0.22f, hb + 260, 280, 0x1FA855F7);
          dot(c, VW * 0.86f, hb + 560, 320, 0x1F38BDF8);
          float zona = Math.max(200f, gY - hb + 150);
          for (int i = 0; i < 70; i++) {
            float sx = (i * 277 + 31) % VW, sy = hb - 150 + (i * 491) % zona;
            float tw = 0.35f + 0.65f * Math.abs((float) Math.sin(gt * (1.2f + (i % 5) * 0.4f) + i));
            dot(c, sx, sy, 1.5f + (i % 3), ((int) (255 * tw) << 24) | 0x00FFFFFF);
          }
          float ss = fmod(gt * 0.35f, 1f);
          if (ss < 0.35f) {
            float k = ss / 0.35f, sx0 = VW * (1.05f - k * 0.9f), sy0 = hb + 40 + k * 260;
            int fade = (int) (255 * (1f - k)) << 24;
            line(c, sx0, sy0, sx0 + 170, sy0 - 62, 5, fade | 0x00FFFFFF);
            dot(c, sx0, sy0, 7, fade | 0x00FFFFFF);
          }
          float px = VW * 0.76f, py = hb + 250;
          p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(14); p.setStrokeCap(Paint.Cap.ROUND); p.setColor(0xDDFDE68A);
          r.set(px - 230, py - 52, px + 230, py + 52);
          c.drawArc(r, 180, 180, false, p);
          p.setStyle(Paint.Style.FILL);
          dot(c, px, py, 118, 0xFFF59E0B);
          oval(c, px, py - 40, 100, 14, 0x33B45309);
          oval(c, px, py + 10, 106, 16, 0x33B45309);
          oval(c, px, py + 60, 80, 12, 0x33B45309);
          p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(14); p.setStrokeCap(Paint.Cap.ROUND); p.setColor(0xDDFDE68A);
          c.drawArc(r, 0, 180, false, p);
          p.setStyle(Paint.Style.FILL);
          dot(c, VW * 0.14f, hb + 470, 64, 0xFFCBD5E1);
          dot(c, VW * 0.12f, hb + 450, 12, 0x55475569);
          dot(c, VW * 0.165f, hb + 490, 9, 0x55475569);
          float rk = fmod(gt * 90, VW + 400) - 200, ry = hb + 420 - rk * 0.12f;
          c.save();
          c.translate(rk, ry);
          c.rotate(-8);
          oval(c, -60, 0, 50 + (float) Math.sin(gt * 30) * 10, 14, 0xCCFB923C);
          rr(c, -40, -22, 56, 22, 20, 0xFFE5E7EB);
          tri(c, 56, -22, 98, 0, 56, 22, 0xFFEF4444);
          dot(c, 14, 0, 11, 0xFF38BDF8);
          tri(c, -40, -22, -62, -44, -14, -22, 0xFFEF4444);
          tri(c, -40, 22, -62, 44, -14, 22, 0xFFEF4444);
          c.restore();
          lg(c, 0, gY, VW, VH, 0xFF9CA3AF, 0xFF6B7280);
          oval(c, VW * 0.2f, gY + 4, VW * 0.45f, 46, 0xFFA8AFBA);
          oval(c, VW * 0.85f, gY + 10, VW * 0.4f, 40, 0xFFA8AFBA);
          for (int i = 0; i < 6; i++) {
            float cx2 = (i * 211 + 90) % VW, cy2 = gY + 50 + (i * 67) % 220;
            oval(c, cx2, cy2, 46 + i % 3 * 14, 14 + i % 3 * 4, 0x33111827);
            oval(c, cx2 - 6, cy2 - 4, 40 + i % 3 * 12, 10 + i % 3 * 3, 0x22FFFFFF);
          }
          break;
        }
        default: break;
      }
      // debu / serbuk halus melayang (seperti contoh)
      float span = Math.max(100f, gY - hb);
      for (int i = 0; i < 16; i++) {
        float x = fmod(i * 97 + gt * (6 + i % 4), VW);
        float y = hb + fmod(i * 181 - gt * (9 + i % 5), span);
        float tw = 0.5f + 0.5f * (float) Math.sin(gt * 2 + i);
        dot(c, x, y, 3 + i % 3, ((int) (40 + 60 * tw) << 24) | 0x00FFFFFF);
      }
    }

    // -------------------------------------------------- 12 teks efek suara
    final String[][] FX = {{"gerah", "gerah..."}, {"brrr", "brrr..."}, {"wuss", "WUSSS!"}, {"hah", "HAH!"},
        {"terik", "terik..."}, {"duar", "DUAR!"}, {"tok", "tok tok!"}, {"zzz", "zzz..."},
        {"ting", "TING!"}, {"hmm", "hmm..."}, {"uhuk", "uhuk!"}, {"wow", "WOW!"}};
    final int[] FX_COL = {0xFFFDE047, 0xFF93C5FD, 0xFFFFFFFF, 0xFFFDBA74, 0xFFFDE047, 0xFFFB7185,
        0xFFFCD34D, 0xFFC4B5FD, 0xFFFDE047, 0xFFE2E8F0, 0xFFFCA5A5, 0xFFFDE047};

    void drawFx(Canvas c, String key, float x, float y, float ts, float gt) {
      int idx = -1;
      for (int i = 0; i < FX.length; i++) if (FX[i][0].equals(key)) idx = i;
      if (idx < 0) return;
      float a0 = ts - 0.45f;
      if (a0 < 0 || a0 > 3.2f) return;
      float sc = pop(a0 / 0.3f) * (1f - clamp((a0 - 2.7f) / 0.5f));
      if (sc <= 0.01f) return;
      c.save();
      c.translate(x, y + (float) Math.sin(gt * 5) * 5);
      c.rotate(-8 + (float) Math.sin(gt * 4) * 3);
      c.scale(sc, sc);
      tp.setTextSize(78);
      String tx = FX[idx][1];
      float w = tp.measureText(tx);
      tp.setStyle(Paint.Style.STROKE);
      tp.setStrokeWidth(14);
      tp.setStrokeJoin(Paint.Join.ROUND);
      tp.setColor(0xFF1E1B4B);
      c.drawText(tx, -w / 2, 0, tp);
      tp.setStyle(Paint.Style.FILL);
      tp.setColor(FX_COL[idx]);
      c.drawText(tx, -w / 2, 0, tp);
      c.restore();
    }

    // -------------------------------------------------- 12 ekspresi wajah manusia
    void faceExpr(Canvas c, float t, String ex, boolean speaking, int skin, int hair, int dark, int lip) {
      float blink = (t % 3.5f) < 0.12f ? 0.2f : 1f;
      float x1 = 14, x2 = 46, ey = -498;
      boolean arcEyes = "malu".equals(ex) || ("senang".equals(ex) && (t % 4.6f) > 3.9f);   // senang: mata terbuka, sesekali menyipit tersenyum
      boolean lineEyes = "ngantuk".equals(ex);
      boolean wide = "kaget".equals(ex) || "takut".equals(ex);
      boolean lidded = "lelah".equals(ex) || "kepanasan".equals(ex);
      for (int k = 0; k < 2; k++) {
        float x = k == 0 ? x1 : x2;
        if (arcEyes) {
          p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(5); p.setStrokeCap(Paint.Cap.ROUND); p.setColor(dark);
          r.set(x - 9, ey - 6, x + 9, ey + 10);
          c.drawArc(r, 200, 140, false, p);
          p.setStyle(Paint.Style.FILL);
        } else if (lineEyes) {
          line(c, x - 8, ey + 3, x + 8, ey + 3, 5, dark);
        } else if (wide) {
          dot(c, x, ey, 14, dark);
          dot(c, x, ey, 12, 0xFFFFFFFF);
          dot(c, x + 1, ey + 1, "kaget".equals(ex) ? 4 : 3, dark);
        } else if (lidded) {
          oval(c, x, ey + 4, 8, 5 * blink + 1, dark);
          line(c, x - 9, ey - 1, x + 9, ey - 1, 4, shade(skin, 0.7f));
        } else if ("mikir".equals(ex)) {
          oval(c, x + 4, ey - 4, 7, 9 * blink + 1, dark);
        } else if ("marah".equals(ex)) {
          oval(c, x, ey + 2, 7, 6 * blink + 1, dark);
        } else {
          oval(c, x, ey, 7, 9 * blink + 1, dark);
          if (blink > 0.5f) dot(c, x + 2.5f, ey - 3.5f, 2.4f, 0xFFFFFFFF);
        }
      }
      // alis
      float[] b;   // x1a,y1a,x1b,y1b, x2a,y2a,x2b,y2b
      switch (ex) {
        case "sedih": b = new float[]{4, -514, 26, -525, 36, -525, 58, -514}; break;
        case "marah": b = new float[]{4, -528, 26, -513, 36, -513, 58, -528}; break;
        case "kaget": case "takut": b = new float[]{4, -532, 26, -537, 36, -537, 58, -532}; break;
        case "bingung": b = new float[]{4, -516, 26, -516, 36, -538, 58, -528}; break;
        case "mikir": b = new float[]{4, -536, 26, -530, 36, -520, 58, -520}; break;
        case "lelah": case "kepanasan": b = new float[]{4, -512, 26, -514, 36, -514, 58, -512}; break;
        case "semangat": b = new float[]{4, -526, 26, -531, 36, -531, 58, -526}; break;
        default: b = new float[]{4, -518, 26, -522, 36, -522, 58, -518}; break;
      }
      line(c, b[0], b[1], b[2], b[3], "marah".equals(ex) ? 7 : 5, hair);
      line(c, b[4], b[5], b[6], b[7], "marah".equals(ex) ? 7 : 5, hair);
      dot(c, 60, -484, 6, shade(skin, 0.88f));
      // pipi
      int blush = "malu".equals(ex) ? 0x88F472B6 : "marah".equals(ex) || "kepanasan".equals(ex) ? 0x66EF4444 : 0x44F472B6;
      dot(c, 22, -468, "malu".equals(ex) ? 15 : 11, blush);
      // mulut
      if (speaking) {
        float open = 4 + 16 * Math.abs((float) Math.sin(t * 13f));
        oval(c, 38, -456, 14, open / 2f + 2f, lip);
      } else {
        p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(5); p.setStrokeCap(Paint.Cap.ROUND); p.setStrokeJoin(Paint.Join.ROUND); p.setColor(lip);
        switch (ex) {
          case "sedih": case "marah":
            r.set(24, -462, 54, -444); c.drawArc(r, 200, 140, false, p); break;
          case "takut": case "bingung":
            path.reset(); path.moveTo(24, -456);
            for (int i = 1; i <= 5; i++) path.lineTo(24 + i * 6, -456 + (i % 2 == 1 ? -5 : 0));
            c.drawPath(path, p); break;
          case "malu":
            r.set(28, -466, 50, -452); c.drawArc(r, 20, 140, false, p); break;
          case "lelah":
            c.drawLine(26, -456, 50, -456, p); break;
          case "mikir":
            c.drawLine(30, -456, 52, -460, p); break;
          default:
            r.set(22, -474, 56, -446); c.drawArc(r, 20, 140, false, p); break;
        }
        p.setStyle(Paint.Style.FILL);
        if ("kaget".equals(ex)) oval(c, 38, -456, 8, 12, lip);
        if ("kepanasan".equals(ex)) oval(c, 38, -456, 12, 9, lip);
        if ("ngantuk".equals(ex)) oval(c, 38, -456, 6, 7, lip);
        if ("semangat".equals(ex)) { oval(c, 38, -458, 16, 11, lip); oval(c, 38, -462, 12, 4, 0xFFFFFFFF); }
      }
      // pelengkap: keringat, air mata, tanda tanya, Z, titik pikiran, kilau
      if ("takut".equals(ex) || "kepanasan".equals(ex) || "lelah".equals(ex) || "bingung".equals(ex)) {
        float dy = (float) Math.sin(t * 3) * 3;
        tri(c, 70, -540 + dy, 62, -520 + dy, 78, -520 + dy, 0xFF7DD3FC);
        dot(c, 70, -516 + dy, 8, 0xFF7DD3FC);
      }
      if ("sedih".equals(ex)) dot(c, 20, -482 + fmod(t * 40, 30), 5, 0xFF7DD3FC);
      tp.setStyle(Paint.Style.FILL);
      if ("bingung".equals(ex)) { tp.setColor(0xFFFDE047); tp.setTextSize(54); c.drawText("?", 76, -560 + (float) Math.sin(t * 4) * 4, tp); }
      if ("ngantuk".equals(ex)) { tp.setColor(0xFFC4B5FD); tp.setTextSize(48); c.drawText("Z", 76, -550 - fmod(t * 20, 20), tp); }
      if ("mikir".equals(ex)) for (int i = 0; i < 3; i++) dot(c, 80 + i * 22, -560 - i * 14, 6 + i * 3, 0xCCFFFFFF);
      if ("semangat".equals(ex)) for (int i = 0; i < 3; i++) {
        float tw = 0.5f + 0.5f * (float) Math.sin(t * 6 + i * 2);
        dot(c, 70 + i * 16, -560 + (i % 2) * 22, 3 + tw * 4, 0xFFFDE047);
      }
    }

    // -------------------------------------------------- pulau terpencil (pandangan dari atas / foto udara)
    static float enter0(float ts) { return (ts - 0.05f) / 0.55f; }

    /** Bentuk pulau tak beraturan (satuan: jari-jari referensi 330). */
    void blobPath(float r0, float wob, float ph) {
      path.reset();
      for (int d = 0; d <= 360; d += 6) {
        double a = Math.toRadians(d);
        float rad = r0 * (1f + 0.12f * (float) Math.sin(3 * a + 1) + 0.07f * (float) Math.sin(5 * a + 2) + 0.04f * (float) Math.sin(7 * a))
            + wob * (float) Math.sin(12 * a + ph);
        float x = rad * (float) Math.cos(a), y = rad * 0.94f * (float) Math.sin(a);
        if (d == 0) path.moveTo(x, y); else path.lineTo(x, y);
      }
      path.close();
    }

    void blob(Canvas c, float r0, int col) {
      blobPath(r0, 0, 0);
      p.setStyle(Paint.Style.FILL);
      p.setColor(col);
      c.drawPath(path, p);
    }

    void palmTop(Canvas c, float x, float y, float size, float t, int idx) {
      c.save();
      c.translate(x, y);
      oval(c, 8, 10, size * 1.05f, size * 0.95f, 0x33000000);
      c.rotate((float) Math.sin(t * 1.2f + idx) * 6f + idx * 17);
      for (int k = 0; k < 8; k++) {
        c.save();
        c.rotate(k * 45f);
        oval(c, size * 0.55f, 0, size * 0.58f, size * 0.14f, (k % 2 == 0) ? 0xFF1B7F3A : 0xFF22A04B);
        line(c, size * 0.1f, 0, size * 1.05f, 0, 3, 0xFF16692F);
        c.restore();
      }
      dot(c, 0, 0, size * 0.16f, 0xFF7C4A21);
      dot(c, 4, -3, size * 0.07f, 0xFFA16207);
      c.restore();
    }

    void drawPulau(Canvas c, float VW, float VH, float icx, float icy, float R, float hb, float gt) {
      float sc = R / 330f;
      // laut: makin jauh dari pulau makin dalam
      float rad = Math.max(VW, VH) * 0.75f;
      float f1 = Math.min(0.35f, R * 1.35f / rad);
      float f2 = Math.min(0.7f, f1 + 0.22f);
      p.setStyle(Paint.Style.FILL);
      p.setShader(new RadialGradient(icx, icy, rad, new int[]{0xFF67E8F9, 0xFF2BC4E0, 0xFF0A7BB8, 0xFF04365F},
          new float[]{0f, f1, f2, 1f}, Shader.TileMode.CLAMP));
      c.drawRect(0, 0, VW, VH, p);
      p.setShader(null);

      // riak ombak di permukaan laut
      for (int i = 0; i < 46; i++) {
        float x = ((i * 137.5f + gt * (16 + (i % 5) * 3)) % (VW + 80)) - 40;
        float y = (i * 251.3f) % VH;
        float len = 30 + (i % 4) * 14;
        int al = (int) (40 + 40 * Math.sin(gt * 1.5f + i));
        line(c, x, y, x + len, y + (i % 3 - 1) * 3, 4, (al << 24) | 0x00FFFFFF);
      }

      c.save();
      c.translate(icx, icy);
      c.scale(sc, sc);
      // buih ombak di tepi pulau
      for (int j = 0; j < 3; j++) {
        float rr0 = 330f * (1.2f + 0.06f * j + 0.025f * (float) Math.sin(gt * 1.5f + j));
        blobPath(rr0, 6f, gt * 2f + j);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(7);
        p.setColor(((0x66 - j * 0x1C) << 24) | 0x00FFFFFF);
        c.drawPath(path, p);
      }
      p.setStyle(Paint.Style.FILL);
      blob(c, 330f * 1.2f, 0x6638D9E8);        // laguna dangkal
      blob(c, 330f * 1.0f, 0xFFF5DEB3);        // pantai berpasir
      blob(c, 330f * 0.84f, 0xFF4CAF50);       // rumput
      blob(c, 330f * 0.62f, 0xFF2E8B3E);       // hutan kecil
      blob(c, 330f * 0.30f, 0xFF6FBF5A);       // bukit
      oval(c, -60, 40, 52, 30, 0xFF38BDF8);    // kolam air tawar
      oval(c, -66, 34, 34, 16, 0x66FFFFFF);
      float[][] pm = {{25, .66f}, {95, .62f}, {150, .70f}, {205, .64f}, {255, .70f}, {330, .62f}};
      for (int i = 0; i < pm.length; i++) {
        double a = Math.toRadians(pm[i][0]);
        palmTop(c, (float) Math.cos(a) * 330f * pm[i][1], (float) Math.sin(a) * 330f * pm[i][1] * 0.94f, 52, gt, i);
      }
      // gubuk
      c.save();
      c.translate(-125, -100);
      oval(c, 6, 8, 62, 52, 0x33000000);
      rr(c, -56, -44, 56, 44, 8, 0xFFB45309);
      rr(c, -56, -44, 56, 0, 8, 0xFFD97706);
      rr(c, -56, -4, 56, 4, 2, 0xFF92400E);
      c.restore();
      // api unggun
      c.translate(10, -5);
      for (int k = 0; k < 8; k++) {
        double a = k * Math.PI / 4;
        dot(c, (float) Math.cos(a) * 24, (float) Math.sin(a) * 24, 7, 0xFF78716C);
      }
      float fl = 14 + (float) Math.sin(gt * 14) * 3;
      dot(c, 0, 0, fl + 6, 0x55FB923C);
      dot(c, 0, 0, fl, 0xFFF97316);
      dot(c, 0, 0, fl * 0.5f, 0xFFFDE047);
      c.restore();

      // perahu kecil mengitari pulau jauh di laut
      float ba = gt * 0.18f;
      float bx = icx + (float) Math.cos(ba) * R * 1.65f, by = icy + (float) Math.sin(ba) * R * 1.45f;
      c.save();
      c.translate(bx, by);
      c.rotate((float) Math.toDegrees(ba) + 90);
      for (int k = 1; k < 5; k++) oval(c, 0, k * 22, 8 + k * 3, 5 + k * 2, ((0x55 - k * 0x10) << 24) | 0x00FFFFFF);
      oval(c, 0, 0, 14 * sc + 8, 26 * sc + 12, 0xFF92400E);
      rr(c, -3, -12, 3, 12, 2, 0xFFFFFFFF);
      c.restore();

      // bayangan awan yang melintas
      for (int i = 0; i < 3; i++) {
        float x = ((gt * 18 + i * 520) % (VW + 700)) - 350;
        float y = hb + 80 + i * 330 % Math.max(1f, VH - hb - 200);
        oval(c, x, y, 230, 95, 0x1F000000);
        oval(c, x + 120, y + 30, 150, 70, 0x1F000000);
      }

      // kompas
      float kx = VW - 120, ky = hb + 100;
      p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(5); p.setColor(0x99FFFFFF);
      c.drawCircle(kx, ky, 52, p);
      p.setStyle(Paint.Style.FILL);
      tri(c, kx - 14, ky, kx + 14, ky, kx, ky - 48, 0xFFEF4444);
      tri(c, kx - 14, ky, kx + 14, ky, kx, ky + 48, 0xFFFFFFFF);
    }

    void drawAerialStage(Canvas c, float VW, float icx, float icy, float R, float hb,
                         VideoScriptAi.Scene s, String host, float gt, float ts, float nat, float enter,
                         int accent, float ps) {
      float sc = R / 330f;
      boolean speaking = ts < nat - 0.6f;
      boolean human = "pria".equals(host) || "wanita".equals(host);
      boolean hasChr = chrNama(s) != null && !"none".equals(chrNama(s));
      float en = pop(enter);

      c.save();
      c.translate(icx, icy);
      c.scale(sc, sc);
      if (human) {
        float w = 0.55f;
        float hx = 180f * (float) Math.sin(w * gt);
        float v = (float) Math.cos(w * gt);
        float face = clamp(v * 2f + 0.5f) * 2f - 1f;
        drawTopHuman(c, hx, 125, gt, en, speaking, "wanita".equals(host), accent, face, v);
      } else {
        drawTopRobot(c, -60, 125, gt, en, speaking, accent);
      }
      if (hasChr) {
        c.save();
        c.translate(150, -70);
        drawTopChar(c, chrNama(s), gt, pop((ts - 0.25f) / 0.55f));
        c.restore();
      }
      c.restore();

      if (!"none".equals(s.visual)) {   // properti: lencana kecil di pojok kiri atas laut
        float pe = pop((ts - 0.35f) / 0.5f) * ps * 0.42f;
        float px = VW * 0.16f, py = hb + 105;
        dot(c, px, py, 92 * Math.min(1f, pe * 2.4f), 0x44FFFFFF);
        c.save();
        c.translate(px, py);
        c.scale(pe, pe);
        drawProp(c, s.visual, gt, accent);
        c.restore();
      }
    }

    void drawTopHuman(Canvas c, float x, float y, float t, float en, boolean speaking, boolean wanita, int accent, float face, float v) {
      if (en <= 0.01f) return;
      float k = pop(en);
      int skin = wanita ? 0xFFF3C9A0 : 0xFFE5B07A;
      int hair = wanita ? 0xFF5B3A29 : 0xFF1F2937;
      int shirt = wanita ? 0xFFEC4899 : 0xFF3B82F6;
      float amp = Math.min(1f, Math.abs(v) * 2.5f);
      float st = (float) Math.sin(x * 0.06f) * 22f * amp;
      if (Math.abs(face) < 0.08f) face = face < 0 ? -0.08f : 0.08f;
      c.save();
      c.translate(x, y);
      c.scale(k, k);
      oval(c, 4, 8, 46, 56, 0x40000000);
      c.scale(face, 1f);
      oval(c, st, -16, 22, 11, 0xFF111827);      // kaki
      oval(c, -st, 16, 22, 11, 0xFF111827);
      oval(c, -st * 0.8f, -50, 20, 10, shirt);   // lengan belakang
      dot(c, -st * 0.8f + 18, -50, 8, skin);
      oval(c, 0, 0, 26, 46, shirt);              // bahu dan badan
      if (wanita) oval(c, -4, 0, 12, 40, 0x33FFFFFF); else rr(c, -4, -6, 4, 6, 2, accent);
      if (speaking) {                            // tangan menjelaskan ke depan
        float g = (float) Math.sin(t * 5f) * 10f;
        oval(c, 24 + g, 52, 26, 10, shirt);
        dot(c, 46 + g, 52, 9, skin);
      } else {
        oval(c, st * 0.8f, 50, 20, 10, shirt);
        dot(c, st * 0.8f + 18, 50, 8, skin);
      }
      if (wanita) oval(c, -14, 0, 36, 24, hair);   // rambut panjang
      dot(c, 16, 0, 25, skin);                     // kepala
      dot(c, 14, -25, 7, skin);
      dot(c, 14, 25, 7, skin);
      dot(c, 11, 0, 23, hair);
      dot(c, 40, 0, 5, skin);                      // hidung
      c.restore();
      if (speaking) {                              // gelembung bicara
        for (int i = 0; i < 3; i++) {
          float pu = 0.5f + 0.5f * (float) Math.sin(t * 7f - i * 0.9f);
          dot(c, x + (i - 1) * 24, y - 100 - pu * 8, 7 + pu * 2, 0xCCFFFFFF);
        }
      }
    }

    void drawTopRobot(Canvas c, float x, float y, float t, float en, boolean speaking, int accent) {
      if (en <= 0.01f) return;
      float k = pop(en);
      c.save();
      c.translate(x, y + (float) Math.sin(t * 3f) * 4f);
      c.scale(k, k);
      oval(c, 6, 10, 56, 56, 0x40000000);
      rr(c, -14, -64, 14, -40, 8, 0xFFCBD5E1);
      rr(c, -14, 40, 14, 64, 8, 0xFFCBD5E1);
      rr(c, -44, -44, 44, 44, 16, 0xFFF1F5F9);
      rr(c, -32, -32, 32, 32, 12, 0xFF0F172A);
      rr(c, 6, -20, 26, 20, 8, 0xFF22D3EE);
      dot(c, -12, 0, 8 + (float) Math.sin(t * 6f) * 2f, accent);
      if (speaking) for (int i = 0; i < 3; i++) {
        float pu = 0.5f + 0.5f * (float) Math.sin(t * 7f - i * 0.9f);
        dot(c, (i - 1) * 24, -90 - pu * 8, 7, 0xCCFFFFFF);
      }
      c.restore();
    }

    /** Tokoh pendamping dilihat dari atas, menghadap kiri. */
    void drawTopChar(Canvas c, String name, float t, float en) {
      float k = pop(en);
      if (k <= 0.01f) return;
      c.save();
      c.scale(k, k);
      oval(c, 4, 8, 70, 46, 0x38000000);
      float sw = (float) Math.sin(t * 3f);
      switch (name) {
        case "rusa":
          for (int i = 0; i < 4; i++) dot(c, (i < 2 ? -34 : 34), (i % 2 == 0 ? -30 : 30), 8, 0xFF8A5528);
          oval(c, 0, 0, 62, 30, 0xFFB9783F);
          for (int i = 0; i < 5; i++) dot(c, -30 + i * 15, (i % 2 == 0 ? -8 : 8), 5, 0xFFFDE8C8);
          dot(c, 64, 0, 9, 0xFFFDE8C8);
          oval(c, -72, 0, 26, 18, 0xFFB9783F);
          dot(c, -96, 0, 6, 0xFF2B1B10);
          for (int sg = -1; sg <= 1; sg += 2) {
            line(c, -70, sg * 12, -92, sg * 46, 6, 0xFF6B4423);
            line(c, -84, sg * 34, -64, sg * 52, 5, 0xFF6B4423);
            line(c, -90, sg * 44, -112, sg * 54, 5, 0xFF6B4423);
          }
          break;
        case "hantu": {
          float fp = (float) Math.sin(t * 4f) * 7f;
          oval(c, 4, -54, 24, 52 + fp, 0xFF6B4423);
          oval(c, 4, 54, 24, 52 + fp, 0xFF6B4423);
          oval(c, 44, 0, 28, 14, 0xFF6B4423);
          oval(c, 0, 0, 38, 32, 0xFF8B5E34);
          oval(c, 6, 0, 22, 20, 0xFFF5DEB3);
          dot(c, -36, 0, 22, 0xFF8B5E34);
          dot(c, -44, -9, 8, 0xFFFFFFFF); dot(c, -44, 9, 8, 0xFFFFFFFF);
          dot(c, -47, -9, 4, 0xFF111827); dot(c, -47, 9, 4, 0xFF111827);
          tri(c, -56, -5, -56, 5, -70, 0, 0xFFF97316);
          break;
        }
        case "kelinci":
          oval(c, 0, 0, 50, 32, 0xFFFFFFFF);
          dot(c, 54, 0, 14, 0xFFFFFFFF);
          oval(c, -52, 0, 24, 21, 0xFFFFFFFF);
          oval(c, -26, -14 + sw * 2, 30, 8, 0xFFFFFFFF);
          oval(c, -26, 14 - sw * 2, 30, 8, 0xFFFFFFFF);
          oval(c, -26, -14 + sw * 2, 20, 4, 0xFFFDA4AF);
          oval(c, -26, 14 - sw * 2, 20, 4, 0xFFFDA4AF);
          dot(c, -74, 0, 5, 0xFFF472B6);
          dot(c, -62, -9, 3, 0xFF1F2937); dot(c, -62, 9, 3, 0xFF1F2937);
          break;
        case "tupai":
          oval(c, 62, -sw * 12, 56, 26, 0xFFB45309);
          oval(c, 62, -sw * 12, 38, 12, 0xFFF59E0B);
          oval(c, 0, 0, 40, 24, 0xFFD97706);
          dot(c, -44, 0, 19, 0xFFD97706);
          dot(c, -38, -16, 8, 0xFFD97706); dot(c, -38, 16, 8, 0xFFD97706);
          dot(c, -62, 0, 5, 0xFF1F2937);
          dot(c, -52, -8, 3, 0xFF1F2937); dot(c, -52, 8, 3, 0xFF1F2937);
          oval(c, -26, 0, 12, 9, 0xFFA16207);
          break;
        case "beruang":
          oval(c, 0, 0, 58, 48, 0xFF8B5A2B);
          dot(c, -30, -48, 15, 0xFF8B5A2B); dot(c, -30, 48, 15, 0xFF8B5A2B);
          dot(c, 30, -48, 15, 0xFF8B5A2B); dot(c, 30, 48, 15, 0xFF8B5A2B);
          dot(c, -58, 0, 29, 0xFF8B5A2B);
          dot(c, -50, -26, 11, 0xFF8B5A2B); dot(c, -50, 26, 11, 0xFF8B5A2B);
          dot(c, -50, -26, 5, 0xFFD2A679); dot(c, -50, 26, 5, 0xFFD2A679);
          oval(c, -82, 0, 14, 11, 0xFFD2A679);
          dot(c, -92, 0, 4, 0xFF1F2937);
          dot(c, -72, -10, 3, 0xFF1F2937); dot(c, -72, 10, 3, 0xFF1F2937);
          break;
        case "kucing":
          kurva(c, 40, 0, 70, -10 + sw * 6f, 64, -34, 9, 0xFFD97706);
          oval(c, 0, 0, 46, 26, 0xFFF59E0B); dot(c, -48, 0, 20, 0xFFF59E0B);
          tri(c, -58, -14, -52, -36, -42, -16, 0xFFF59E0B); tri(c, -58, 14, -52, 36, -42, 16, 0xFFF59E0B);
          dot(c, -62, -6, 3, 0xFF1F2937); dot(c, -62, 6, 3, 0xFF1F2937); dot(c, -68, 0, 3, 0xFFFDA4AF);
          break;
        case "anjing":
          kurva(c, 46, 0, 78, -12 + sw * 10f, 70, -34, 8, 0xFF7C2D12);
          oval(c, 0, 0, 50, 26, 0xFFB45309); dot(c, -52, 0, 22, 0xFFB45309);
          oval(c, -46, -22, 10, 16, 0xFF7C2D12); oval(c, -46, 22, 10, 16, 0xFF7C2D12);
          oval(c, -76, 0, 16, 11, 0xFFFDE8C8); dot(c, -88, 0, 4, 0xFF1F2937);
          break;
        case "ayam":
          tri(c, 34, -12, 76, 0, 34, 12, 0xFFDC2626);
          oval(c, 0, 0, 36, 28, 0xFFFFFFFF); dot(c, -40, 0, 15, 0xFFFFFFFF);
          tri(c, -52, -5, -52, 5, -68, 0, 0xFFF59E0B); dot(c, -42, -12, 5, 0xFFEF4444); dot(c, -46, 0, 3, 0xFF1F2937);
          break;
        case "kambing":
          oval(c, 0, 0, 48, 24, 0xFFF1F5F9); oval(c, -52, 0, 20, 15, 0xFFF1F5F9);
          line(c, -50, -10, -60, -26, 4, 0xFF78716C); line(c, -50, 10, -60, 26, 4, 0xFF78716C);
          oval(c, -72, 0, 10, 8, 0xFFCBD5E1); dot(c, -80, 0, 3, 0xFF1F2937);
          break;
        case "sapi":
          oval(c, 0, 0, 60, 32, 0xFFFFFFFF);
          oval(c, -12, -8, 16, 12, 0xFF1F2937); oval(c, 18, 10, 14, 10, 0xFF1F2937);
          oval(c, -66, 0, 24, 20, 0xFFFFFFFF); oval(c, -84, 0, 12, 10, 0xFFFDA4AF);
          tri(c, -62, -18, -54, -18, -58, -34, 0xFFFEF3C7); tri(c, -62, 18, -54, 18, -58, 34, 0xFFFEF3C7);
          break;
        case "bebek":
          tri(c, 34, -8, 62, 0, 34, 8, 0xFFFACC15);
          oval(c, 0, 0, 36, 26, 0xFFFDE047); dot(c, -40, 0, 15, 0xFFFDE047);
          oval(c, -58, 0, 12, 7, 0xFFF97316); dot(c, -44, -6, 3, 0xFF1F2937);
          break;
        case "burung":
          poli(c, 26, -6, 66, -10, 66, 10, 26, 6, 0xFF0284C7);
          oval(c, 0, 0, 32, 22, 0xFF38BDF8); dot(c, -34, 0, 14, 0xFF38BDF8);
          oval(c, 2, -24 - sw * 4f, 16, 24, 0xFF0EA5E9); oval(c, 2, 24 + sw * 4f, 16, 24, 0xFF0EA5E9);
          tri(c, -44, -3, -44, 3, -62, 0, 0xFFF59E0B); dot(c, -38, -5, 3, 0xFF1F2937);
          break;
        case "gajah":
          oval(c, 0, 0, 60, 38, 0xFF94A3B8); dot(c, -62, 0, 30, 0xFF94A3B8);
          oval(c, -52, -36, 18, 24, 0xFF64748B); oval(c, -52, 36, 18, 24, 0xFF64748B);
          kurva(c, -88, 0, -122, sw * 8f, -112, 26, 14, 0xFF94A3B8);
          dot(c, -74, -10, 3, 0xFF1F2937); dot(c, -74, 10, 3, 0xFF1F2937);
          break;
        case "singa":
          kurva(c, 44, 0, 78, -8 + sw * 6f, 72, -28, 7, 0xFFF59E0B); dot(c, 72, -30, 8, 0xFF92400E);
          oval(c, 0, 0, 46, 26, 0xFFF59E0B);
          dot(c, -52, 0, 32, 0xFF92400E); dot(c, -54, 0, 20, 0xFFFBBF24);
          dot(c, -62, -7, 3, 0xFF1F2937); dot(c, -62, 7, 3, 0xFF1F2937); dot(c, -70, 0, 4, 0xFF1F2937);
          break;
        default: break;
      }
      c.restore();
    }

    // -------------------------------------------------- latar hutan
    // urutan sama dengan VideoScriptAi.BGS setelah 5 latar polos: hutan, hutan_senja, hutan_malam, sungai, padang
    final int[] F_ACC = {0xFFFDE047, 0xFFFBBF24, 0xFF67E8F9, 0xFFFDE047, 0xFFF9A8D4};
    final int[][] F_SKY = {
        {0xFF38BDF8, 0xFFD9F99D}, {0xFF9A3412, 0xFFFDBA74}, {0xFF0B1026, 0xFF1E3A5F},
        {0xFF38BDF8, 0xFFE0F2FE}, {0xFF60A5FA, 0xFFFEF9C3}};
    final int[][] F_TREE = {      // lapis jauh, tengah, dekat
        {0xFF4D9A6B, 0xFF2F7D4F, 0xFF14532D}, {0xFF8A5A44, 0xFF5B3A33, 0xFF2E1F2B},
        {0xFF16324F, 0xFF0F2540, 0xFF081428}, {0xFF5BAE7E, 0xFF3A8F5F, 0xFF1F6B45},
        {0xFF86C27A, 0xFF5FA55A, 0xFF3E8745}};
    final int[][] F_GROUND = {
        {0xFF3FA55B, 0xFF166534}, {0xFF4D7C3A, 0xFF1F3D1C}, {0xFF14532D, 0xFF052E16},
        {0xFF4CAF6A, 0xFF1B6B3A}, {0xFF8BC34A, 0xFF4D8F2F}};

    static int shade(int col, float f) {
      int a = col >>> 24;
      int rr_ = Math.min(255, (int) (((col >> 16) & 255) * f));
      int gg = Math.min(255, (int) (((col >> 8) & 255) * f));
      int bb = Math.min(255, (int) ((col & 255) * f));
      return (a << 24) | (rr_ << 16) | (gg << 8) | bb;
    }

    void oval(Canvas c, float cx, float cy, float rx, float ry, int col) {
      p.setStyle(Paint.Style.FILL);
      p.setColor(col);
      r.set(cx - rx, cy - ry, cx + rx, cy + ry);
      c.drawOval(r, p);
    }

    void dot(Canvas c, float cx, float cy, float rad, int col) {
      p.setStyle(Paint.Style.FILL);
      p.setColor(col);
      c.drawCircle(cx, cy, rad, p);
    }

    void line(Canvas c, float x1, float y1, float x2, float y2, float w, int col) {
      p.setStyle(Paint.Style.STROKE);
      p.setStrokeWidth(w);
      p.setStrokeCap(Paint.Cap.ROUND);
      p.setColor(col);
      c.drawLine(x1, y1, x2, y2, p);
      p.setStyle(Paint.Style.FILL);
    }

    void tri(Canvas c, float x1, float y1, float x2, float y2, float x3, float y3, int col) {
      path.reset();
      path.moveTo(x1, y1);
      path.lineTo(x2, y2);
      path.lineTo(x3, y3);
      path.close();
      p.setStyle(Paint.Style.FILL);
      p.setColor(col);
      c.drawPath(path, p);
    }

    void drawForest(Canvas c, float VW, float VH, int k, float groundY, float hb, float gt) {
      p.setStyle(Paint.Style.FILL);
      p.setShader(new LinearGradient(0, 0, 0, groundY, F_SKY[k][0], F_SKY[k][1], Shader.TileMode.CLAMP));
      c.drawRect(0, 0, VW, VH, p);
      p.setShader(null);

      float sx = VW * 0.78f, sy = hb + (groundY - hb) * 0.22f;
      if (k == 2) {   // malam: bintang + bulan sabit
        for (int i = 0; i < 28; i++) {
          float x = (i * 197 + 40) % VW, y = (i * 83) % (groundY * 0.55f);
          float tw = 0.5f + 0.5f * (float) Math.sin(gt * 2 + i);
          dot(c, x, y, 3 + (i % 3), ((int) (110 + 120 * tw) << 24) | 0x00FFFFFF);
        }
        dot(c, sx, sy, 150, 0x22FFF7D6);
        dot(c, sx, sy, 78, 0xFFFFF7D6);
        dot(c, sx + 32, sy - 14, 66, 0xFF10264A);
      } else {
        boolean sore = k == 1;
        dot(c, sx, sy, 170 + (float) Math.sin(gt * 2) * 10, sore ? 0x33FFB347 : 0x33FFF3A0);
        dot(c, sx, sy, 84, sore ? 0xFFFFB347 : 0xFFFFF176);
        for (int i = 0; i < 5; i++) {   // sinar matahari tipis
          c.save();
          c.translate(sx, sy);
          c.rotate(gt * 5 + i * 28 - 56);
          tri(c, 0, 0, -46, 1500, 46, 1500, 0x12FFFFFF);
          c.restore();
        }
        for (int i = 0; i < 3; i++) {   // awan
          float x = ((gt * 14 + i * 430) % (VW + 300)) - 150, y = hb + 30 + i * 80;
          oval(c, x, y, 95, 34, 0x88FFFFFF);
          oval(c, x - 52, y + 8, 62, 26, 0x88FFFFFF);
          oval(c, x + 58, y + 8, 66, 26, 0x88FFFFFF);
        }
      }

      // bukit jauh
      path.reset();
      path.moveTo(0, groundY);
      for (float x = 0; x <= VW + 40; x += 40) {
        float xs = x + scroll * 0.1f;
        float y = groundY - 170 - 60 * (float) Math.sin(xs * 0.004f + 1) - 35 * (float) Math.sin(xs * 0.011f);
        path.lineTo(x, y);
      }
      path.lineTo(VW + 40, groundY);
      path.close();
      p.setColor(shade(F_TREE[k][0], 1.12f));
      c.drawPath(path, p);

      drawTrees(c, VW, groundY, 0, F_TREE[k][0], gt, k == 2);
      drawTrees(c, VW, groundY, 1, F_TREE[k][1], gt, k == 2);

      if (k == 3) {   // sungai mengalir di belakang tokoh
        p.setShader(new LinearGradient(0, groundY - 130, 0, groundY - 40, 0xFF7DD3FC, 0xFF0EA5E9, Shader.TileMode.CLAMP));
        c.drawRect(0, groundY - 130, VW, groundY - 40, p);
        p.setShader(null);
        for (int i = 0; i < 12; i++) {
          float x = ((gt * 70 + i * 170) % (VW + 200)) - 100, y = groundY - 118 + (i % 4) * 19;
          line(c, x, y, x + 60 + (i % 3) * 14, y, 5, 0x77FFFFFF);
        }
      }

      drawTrees(c, VW, groundY, 2, F_TREE[k][2], gt, k == 2);

      // tanah + rumput
      p.setShader(new LinearGradient(0, groundY, 0, VH, F_GROUND[k][0], F_GROUND[k][1], Shader.TileMode.CLAMP));
      c.drawRect(0, groundY, VW, VH, p);
      p.setShader(null);
      int blade = shade(F_GROUND[k][0], 1.18f);
      int wj0 = (int) (scroll / 36f);
      float woff = scroll - wj0 * 36f;
      for (int i = 0; i * 36 < VW + 72; i++) {
        int wj = i + wj0;
        float x = i * 36 - woff, sw = (float) Math.sin(gt * 2 + wj * 0.7f) * 5;
        tri(c, x, groundY + 8, x + 10 + sw, groundY - 26 - (wj % 3) * 9, x + 20, groundY + 8, blade);
        if (wj % 7 == 3) {
          dot(c, x + 8, groundY + 26, 8, (wj % 2 == 0) ? 0xFFF9A8D4 : 0xFFFDE047);
          dot(c, x + 8, groundY + 26, 3, 0xFFFFFFFF);
        }
      }

      if (k == 2) {   // kunang-kunang
        for (int i = 0; i < 14; i++) {
          float x = (i * 173) % VW + 40 * (float) Math.sin(gt * 0.8f + i);
          float y = groundY - 110 - (i * 97) % 450 + 30 * (float) Math.sin(gt * 1.1f + i * 2);
          float pulse = 0.5f + 0.5f * (float) Math.sin(gt * 3 + i * 1.7f);
          dot(c, x, y, 16, ((int) (30 + 50 * pulse) << 24) | 0x00FFF59D);
          dot(c, x, y, 5, ((int) (110 + 145 * pulse) << 24) | 0x00FFF59D);
        }
      } else {        // daun berguguran
        int lc = k == 1 ? 0xCCF59E0B : 0xCC86EFAC;
        for (int i = 0; i < 8; i++) {
          float x = ((i * 211 + gt * (25 + i * 3)) % (VW + 100)) - 50;
          float y = (gt * (60 + i * 7) + i * 260) % (groundY * 0.9f);
          c.save();
          c.translate(x, y);
          c.rotate(gt * 90 + i * 40);
          oval(c, 0, 0, 15, 7, lc);
          c.restore();
        }
      }
    }

    void drawTrees(Canvas c, float VW, float groundY, int layer, int col, float gt, boolean malam) {
      int n = layer == 2 ? 4 : 7 + layer;
      for (int i = 0; i < n; i++) {
        float x;
        if (layer == 2) x = i == 0 ? 30 : i == 1 ? 190 : i == 2 ? VW - 190 : VW - 30;
        else x = (i + 0.5f) * VW / n + ((i * 131 + layer * 57) % 60 - 30);
        if (layer < 2) x = wrapX(x - scroll * (layer == 0 ? 0.25f : 0.55f), VW + 520f, 260f);
        float h = layer == 0 ? 280 + (i * 37) % 70 : layer == 1 ? 400 + (i * 53) % 110 : 640 + (i * 41) % 120;
        float tw = 20 + layer * 14;
        float sway = (float) Math.sin(gt * 1.1f + i * 1.3f) * (4 + layer * 3);
        rr(c, x - tw / 2, groundY - h, x + tw / 2, groundY + 4, 6, shade(col, 0.62f));
        float top = groundY - h;
        if ((i + layer) % 2 == 0) {      // pohon pinus: segitiga bertingkat
          for (int t = 0; t < 3; t++) {
            float w = (150 + layer * 55) * (1f - t * 0.22f);
            float y0 = top + 40 + t * (h * 0.17f);
            tri(c, x - w / 2 + sway * (t + 1) * 0.3f, y0 + h * 0.26f, x + w / 2 + sway * (t + 1) * 0.3f, y0 + h * 0.26f,
                x + sway, y0 - h * 0.1f, col);
          }
        } else {                          // pohon bulat: tiga gumpalan daun
          float rad = 80 + layer * 36;
          dot(c, x - rad * 0.6f + sway, top + rad * 0.55f, rad * 0.78f, col);
          dot(c, x + rad * 0.6f + sway, top + rad * 0.55f, rad * 0.78f, col);
          dot(c, x + sway, top - rad * 0.2f, rad * 0.9f, shade(col, 1.08f));
        }
        if (malam && layer == 1 && i % 3 == 0) {   // mata kecil di balik pohon (suasana malam)
          dot(c, x - 10, groundY - h * 0.45f, 4, 0xCCFDE047);
          dot(c, x + 10, groundY - h * 0.45f, 4, 0xCCFDE047);
        }
      }
    }

    // -------------------------------------------------- tokoh pendamping (menghadap kiri ke arah robot)
    void drawChar(Canvas c, String name, float t, float enter, boolean speaking) {
      float s = pop(enter);
      if (s <= 0.01f) return;
      c.save();
      c.scale(s, s);
      oval(c, 0, 4, 140, 17, 0x44000000);
      float sp = speaking ? 1.7f : 1f;
      if (speaking) c.translate(0, -Math.abs((float) Math.sin(t * 5.5f)) * 7f);   // memantul kecil saat bicara
      switch (name) {
        case "rusa": drawRusa(c, t, sp); break;
        case "hantu": drawHantu(c, t, sp); break;
        case "kelinci": drawKelinci(c, t, sp); break;
        case "tupai": drawTupai(c, t, sp); break;
        case "beruang": drawBeruang(c, t, sp); break;
        case "kucing": drawKucing(c, t, sp); break;
        case "anjing": drawAnjing(c, t, sp); break;
        case "ayam": drawAyam(c, t, sp); break;
        case "kambing": drawKambing(c, t, sp); break;
        case "sapi": drawSapi(c, t, sp); break;
        case "bebek": drawBebek(c, t, sp); break;
        case "burung": drawBurung(c, t, sp); break;
        case "gajah": drawGajah(c, t, sp); break;
        case "singa": drawSinga(c, t, sp); break;
        default: break;
      }
      c.restore();
    }

    // -------------------------------------------------- tokoh pendamping (lebih detail: bayangan, kilau, pipi, mulut bicara)

    /** Garis lengkung (untuk senyum, bulu, belang). */
    void kurva(Canvas c, float x1, float y1, float cx, float cy, float x2, float y2, float w, int col) {
      path.reset();
      path.moveTo(x1, y1);
      path.quadTo(cx, cy, x2, y2);
      p.setStyle(Paint.Style.STROKE);
      p.setStrokeWidth(w);
      p.setStrokeCap(Paint.Cap.ROUND);
      p.setColor(col);
      c.drawPath(path, p);
      p.setStyle(Paint.Style.FILL);
    }

    /** Mata bulat berkilau. ry kecil = sedang berkedip. */
    void mataKilau(Canvas c, float x, float y, float rx, float ry, int ink) {
      oval(c, x, y, rx, ry, ink);
      if (ry > rx * 0.55f) {
        dot(c, x + rx * 0.30f, y - ry * 0.35f, rx * 0.36f, 0xFFFFFFFF);
        dot(c, x - rx * 0.35f, y + ry * 0.35f, rx * 0.18f, 0xCCFFFFFF);
      }
    }

    /** 0..1: seberapa terbuka mulut saat tokoh bicara. */
    float bukaMulut(float t, float sp) {
      return sp > 1.2f ? 0.35f + 0.65f * Math.abs((float) Math.sin(t * 9f)) : 0f;
    }

    void drawRusa(Canvas c, float t, float sp) {
      int brown = 0xFFB9783F, dark = 0xFF8A5528, cream = 0xFFFDE8C8, horn = 0xFF6B4423, ink = 0xFF1F2937, hoof = 0xFF3F2A1A;
      float mo = bukaMulut(t, sp);
      float bob = (float) Math.sin(t * 2.2f * sp) * 4f;
      for (float lx : new float[]{-92, -52, 62, 102}) rr(c, lx - 12, -150, lx + 12, 0, 8, dark);
      for (float lx : new float[]{-92, -52, 62, 102}) rr(c, lx - 14, -14, lx + 14, 2, 6, hoof);
      oval(c, 14, -184 + bob, 125, 62, dark);
      oval(c, 10, -192 + bob, 125, 62, brown);
      oval(c, 8, -166 + bob, 100, 26, 0xFFE9B97A);
      oval(c, -30, -222 + bob, 60, 16, 0x24FFFFFF);
      for (int i = 0; i < 6; i++) dot(c, -60 + i * 32, -205 + (i % 2) * 28 + bob, 7, cream);
      for (int i = 0; i < 4; i++) dot(c, -44 + i * 34, -178 + (i % 2) * 10 + bob, 5, 0x88FDE8C8);
      oval(c, 140, -218 + (float) Math.sin(t * 5) * 4, 16, 22, cream);
      line(c, -92, -205 + bob, -140, -292 + bob, 56, dark);
      line(c, -92, -205 + bob, -140, -292 + bob, 52, brown);
      line(c, -104, -225 + bob, -130, -272 + bob, 22, 0x44FDE8C8);
      c.save();
      c.translate(0, bob);
      c.rotate((float) Math.sin(t * 1.6f) * 3, -150, -300);
      line(c, -150, -345, -142, -425, 9, horn);
      line(c, -144, -398, -178, -425, 8, horn);
      line(c, -147, -372, -180, -388, 8, horn);
      line(c, -142, -425, -146, -446, 7, horn);
      line(c, -122, -345, -108, -420, 9, horn);
      line(c, -111, -398, -80, -420, 8, horn);
      line(c, -108, -420, -104, -442, 7, horn);
      oval(c, -128, -338, 14, 30, dark);
      oval(c, -128, -336, 7, 20, 0xFFFDA4AF);
      oval(c, -162, -310, 54, 42, brown);
      oval(c, -176, -330, 26, 12, 0x24FFFFFF);
      oval(c, -150, -344, 14, 32, brown);
      oval(c, -150, -342, 7, 20, 0xFFFDA4AF);
      oval(c, -208, -295, 34, 25, cream);
      oval(c, -184, -298, 14, 9, 0x55F87171);
      dot(c, -236, -297, 9, 0xFF2B1B10);
      dot(c, -239, -300, 3, 0x88FFFFFF);
      float bl = (t % 3.2f) < 0.12f ? 2f : 9f;
      mataKilau(c, -174, -322, 8, bl, ink);
      if (mo > 0.05f) {
        oval(c, -214, -280, 13, 3f + 9f * mo, 0xFF7F1D1D);
      } else {
        kurva(c, -232, -284, -216, -272, -196, -286, 4, ink);
      }
      c.restore();
    }

    void drawHantu(Canvas c, float t, float sp) {
      int brown = 0xFF8B5E34, dark = 0xFF6B4423, cream = 0xFFF5DEB3, ring = 0xFFFBBF24, ink = 0xFF111827;
      float mo = bukaMulut(t, sp);
      rr(c, -150, -32, 150, -6, 12, 0xFF6B4423);
      rr(c, -150, -32, 150, -24, 10, 0x22FFFFFF);
      rr(c, -44, -44, -22, -22, 6, 0xFFF59E0B);
      rr(c, 22, -44, 44, -22, 6, 0xFFF59E0B);
      for (int i = 0; i < 3; i++) {
        line(c, -42 + i * 9, -26, -42 + i * 9, -12, 4, 0xFFB45309);
        line(c, 24 + i * 9, -26, 24 + i * 9, -12, 4, 0xFFB45309);
      }
      float tilt = (float) Math.sin(t * 1.4f * sp) * 4f;
      c.save();
      c.rotate(tilt, 0, -40);
      oval(c, 5, -164, 100, 122, dark);
      oval(c, 0, -170, 100, 122, brown);
      oval(c, -42, -232, 42, 28, 0x22FFFFFF);
      oval(c, 0, -150, 68, 90, cream);
      for (int r = 0; r < 4; r++) {
        int cols = (r % 2 == 0) ? 3 : 2;
        for (int k = 0; k < cols; k++) {
          float fx = cols == 3 ? -38 + k * 38 : -19 + k * 38;
          float fy = -206 + r * 32;
          kurva(c, fx - 14, fy, fx, fy + 14, fx + 14, fy, 5, 0xFFD2B07A);
        }
      }
      float flap = (float) Math.sin(t * 3f * sp) * 5f;
      c.save(); c.translate(-98, -235); c.rotate(10 + flap); oval(c, 0, 62, 30, 86, dark); oval(c, -6, 50, 16, 62, 0x22FFFFFF); c.restore();
      c.save(); c.translate(98, -235); c.rotate(-10 - flap); oval(c, 0, 62, 30, 86, dark); oval(c, 6, 50, 16, 62, 0x22FFFFFF); c.restore();
      tri(c, -82, -268, -34, -276, -86, -332, dark);
      tri(c, 82, -268, 34, -276, 86, -332, dark);
      tri(c, -74, -274, -44, -278, -80, -318, 0xFFA97B4E);
      tri(c, 74, -274, 44, -278, 80, -318, 0xFFA97B4E);
      oval(c, -46, -245, 58, 56, 0xFFFDE9B8);
      oval(c, 46, -245, 58, 56, 0xFFFDE9B8);
      float blink = (t % 3.6f) < 0.14f ? 0.1f : 1f;
      dot(c, -46, -245, 48, ring);
      dot(c, 46, -245, 48, ring);
      oval(c, -46, -245, 40, 40 * blink + 1, 0xFFFFFFFF);
      oval(c, 46, -245, 40, 40 * blink + 1, 0xFFFFFFFF);
      oval(c, -52, -245, 17, 17 * blink + 1, ink);
      oval(c, 40, -245, 17, 17 * blink + 1, ink);
      if (blink > 0.5f) {
        dot(c, -46, -251, 6, 0xFFFFFFFF);
        dot(c, 46, -251, 6, 0xFFFFFFFF);
      }
      line(c, -92, -288, -28, -280, 8, dark);
      line(c, 92, -288, 28, -280, 8, dark);
      oval(c, -76, -212, 15, 9, 0x55F87171);
      oval(c, 76, -212, 15, 9, 0x55F87171);
      float oy = 10f * mo;
      tri(c, -15, -242, 15, -242, 0, -214, 0xFFF97316);
      tri(c, -11, -224 + oy, 11, -224 + oy, 0, -206 + oy, 0xFFEA580C);
      c.restore();
    }

    void drawKelinci(Canvas c, float t, float sp) {
      int white = 0xFFFFFFFF, grey = 0xFFE2E8F0, shadow = 0xFFCBD5E1, pink = 0xFFFDA4AF, ink = 0xFF1F2937;
      float mo = bukaMulut(t, sp);
      float hop = -Math.abs((float) Math.sin(t * 3.4f * sp)) * 34f;
      c.save();
      c.translate(0, hop);
      dot(c, 120, -96, 24, shadow);
      dot(c, 118, -100, 22, white);
      oval(c, 24, -112, 96, 86, shadow);
      oval(c, 20, -118, 96, 86, white);
      oval(c, 30, -150, 54, 22, 0x10000000);
      oval(c, 62, -80, 56, 50, grey);
      oval(c, 62, -88, 38, 28, 0x40FFFFFF);
      oval(c, -62, -62, 28, 18, white);
      oval(c, -30, -58, 28, 18, white);
      for (int i = 0; i < 2; i++) {
        line(c, -74 + i * 32, -60, -74 + i * 32, -50, 2, shadow);
        line(c, -62 + i * 32, -60, -62 + i * 32, -50, 2, shadow);
      }
      float w = (float) Math.sin(t * 2.2f) * 6f;
      c.save(); c.translate(-80, -280); c.rotate(-12 + w); oval(c, 0, -52, 21, 84, shadow); oval(c, 0, -54, 19, 82, white); oval(c, 0, -50, 10, 62, pink); c.restore();
      c.save(); c.translate(-42, -284); c.rotate(10 - w); oval(c, 0, -52, 21, 84, shadow); oval(c, 0, -54, 19, 82, white); oval(c, 0, -50, 10, 62, pink); c.restore();
      oval(c, -58, -222, 64, 56, shadow);
      oval(c, -62, -228, 64, 56, white);
      oval(c, -100, -208, 18, 12, 0x66FDA4AF);
      float bl = (t % 3.0f) < 0.12f ? 2f : 9f;
      mataKilau(c, -88, -240, 9, bl, ink);
      line(c, -108, -256, -84, -262, 3, 0xFF94A3B8);
      dot(c, -124, -226, 8, 0xFFF472B6);
      for (int i = 0; i < 3; i++) line(c, -122, -222 + i * 8, -160, -232 + i * 12, 2.5f, 0xFF94A3B8);
      if (mo > 0.05f) {
        oval(c, -116, -206, 10, 3f + 8f * mo, 0xFF7F1D1D);
      } else {
        rr(c, -119, -212, -107, -196, 3, shadow);
        rr(c, -118, -212, -108, -198, 3, white);
        kurva(c, -126, -218, -118, -206, -108, -218, 3, ink);
      }
      tri(c, -105, -85, -105, -50, -166, -68, 0xFFF97316);
      line(c, -120, -76, -120, -62, 3, 0xFFC2410C);
      line(c, -138, -72, -138, -64, 3, 0xFFC2410C);
      line(c, -166, -68, -186, -78, 7, 0xFF22C55E);
      line(c, -166, -68, -188, -58, 7, 0xFF22C55E);
      line(c, -166, -68, -192, -68, 6, 0xFF16A34A);
      c.restore();
    }

    void drawKucing(Canvas c, float t, float sp) {
      int fur = 0xFFF59E0B, dk = 0xFFD97706, lt = 0xFFFEF3C7, ink = 0xFF1F2937, pink = 0xFFFDA4AF;
      float mo = bukaMulut(t, sp);
      float sw = (float) Math.sin(t * 2.5f * sp);
      kurva(c, 92, -96, 150, -110 + sw * 14f, 142, -214 + sw * 20f, 18, dk);
      rr(c, -34, -70, -6, 0, 10, dk);
      rr(c, 60, -70, 88, 0, 10, dk);
      oval(c, 24, -98, 84, 54, fur);
      for (int i = 0; i < 3; i++) line(c, 4 + i * 28f, -146, 14 + i * 28f, -118, 7, dk);
      rr(c, -20, -70, 8, 0, 10, fur);
      rr(c, 40, -70, 68, 0, 10, fur);
      dot(c, -72, -158, 50, fur);
      tri(c, -112, -176, -104, -232, -74, -190, fur);
      tri(c, -74, -194, -42, -232, -34, -176, fur);
      tri(c, -104, -184, -102, -218, -82, -193, pink);
      oval(c, -86, -140, 22, 15, lt);
      float bl = (t % 3.2f) < 0.12f ? 2f : 8f;
      mataKilau(c, -88, -166, 8, bl, ink);
      mataKilau(c, -54, -166, 8, bl, ink);
      dot(c, -108, -150, 5, pink);
      if (mo > 0.05f) oval(c, -102, -134, 8, 3f + 7f * mo, 0xFF7F1D1D);
      else kurva(c, -112, -138, -102, -128, -92, -138, 3, ink);
      for (int i = -1; i <= 1; i++) line(c, -112, -148 + i * 7, -152, -156 + i * 14, 2.5f, 0xFF94A3B8);
    }

    void drawAnjing(Canvas c, float t, float sp) {
      int fur = 0xFFB45309, dk = 0xFF7C2D12, lt = 0xFFFDE8C8, ink = 0xFF1F2937, pink = 0xFFFDA4AF;
      float mo = bukaMulut(t, sp);
      float wag = (float) Math.sin(t * 8f * sp) * 16f;
      kurva(c, 100, -120, 150, -150 + wag, 140 + wag * 0.5f, -204, 14, dk);
      rr(c, -40, -74, -10, 0, 10, dk);
      rr(c, 64, -74, 94, 0, 10, dk);
      oval(c, 26, -108, 90, 52, fur);
      oval(c, 6, -92, 40, 26, lt);
      rr(c, -22, -74, 8, 0, 10, fur);
      rr(c, 42, -74, 72, 0, 10, fur);
      oval(c, -84, -168, 46, 42, fur);
      oval(c, -62, -176, 16, 38, dk);
      oval(c, -128, -154, 30, 20, lt);
      dot(c, -154, -160, 8, ink);
      float bl = (t % 3.4f) < 0.12f ? 2f : 8f;
      mataKilau(c, -96, -180, 8, bl, ink);
      line(c, -112, -196, -90, -200, 3, dk);
      if (mo > 0.05f) { oval(c, -130, -138, 22, 3f + 9f * mo, 0xFF7F1D1D); oval(c, -130, -134 + 6f * mo, 9, 12, pink); }
      else kurva(c, -150, -146, -132, -138, -108, -146, 3, ink);
    }

    void drawAyam(Canvas c, float t, float sp) {
      int wh = 0xFFFFFFFF, gr = 0xFFE2E8F0, red = 0xFFEF4444, orn = 0xFFF59E0B, ink = 0xFF1F2937;
      float mo = bukaMulut(t, sp);
      float peck = Math.max(0f, (float) Math.sin(t * 3.2f * sp)) * 14f;
      line(c, -6, -64, -10, 0, 6, orn); line(c, 22, -64, 26, 0, 6, orn);
      line(c, -10, 0, -30, 0, 6, orn); line(c, 26, 0, 6, 0, 6, orn);
      tri(c, 52, -112, 138, -190, 84, -84, 0xFF2563EB);
      tri(c, 52, -124, 112, -230, 74, -100, 0xFFDC2626);
      tri(c, 56, -118, 126, -216, 80, -90, 0xFF16A34A);
      oval(c, 0, -112, 66, 56, wh);
      oval(c, 14, -108, 40, 28, gr);
      float hx = -58 - peck * 0.6f, hy = -192 + peck;
      oval(c, -40, -150, 22, 40, wh);
      dot(c, hx, hy, 30, wh);
      for (int i = 0; i < 3; i++) dot(c, hx - 8 + i * 9f, hy - 32 - (i == 1 ? 6 : 0), 9, red);
      tri(c, hx - 26, hy - 4 - 5f * mo, hx - 26, hy + 8 + 5f * mo, hx - 56, hy + 2, orn);
      dot(c, hx - 22, hy + 24, 8, red);
      dot(c, hx - 12, hy - 8, 5, ink);
    }

    void drawKambing(Canvas c, float t, float sp) {
      int wh = 0xFFF1F5F9, gr = 0xFFCBD5E1, ink = 0xFF1F2937, pink = 0xFFFDA4AF, horn = 0xFF78716C;
      float mo = bukaMulut(t, sp);
      tri(c, 92, -150, 118, -176, 100, -126, wh);
      rr(c, -50, -88, -30, 0, 6, gr); rr(c, 56, -88, 76, 0, 6, gr);
      rr(c, -22, -88, -2, 0, 6, wh); rr(c, 28, -88, 48, 0, 6, wh);
      for (int i = 0; i < 4; i++) { float x = i < 2 ? -50 + i * 28f : 56 + (i - 2) * -28f; rr(c, x, -10, x + 20, 0, 3, ink); }
      oval(c, 14, -126, 86, 46, wh);
      oval(c, -52, -170, 28, 44, wh);
      oval(c, -90, -192, 34, 28, wh);
      oval(c, -120, -182, 18, 14, gr);
      kurva(c, -80, -214, -66, -264, -32, -250, 8, horn);
      kurva(c, -94, -214, -92, -258, -62, -264, 8, horn);
      oval(c, -62, -198, 22, 9, gr);
      tri(c, -112, -168, -94, -164, -104, -128, wh);
      float bl = (t % 3.6f) < 0.12f ? 2f : 6f;
      mataKilau(c, -98, -198, 6, bl, ink);
      dot(c, -132, -184, 4, pink);
      if (mo > 0.05f) oval(c, -122, -166, 8, 2f + 6f * mo, 0xFF7F1D1D);
      else kurva(c, -132, -170, -122, -162, -112, -170, 3, ink);
    }

    void drawSapi(Canvas c, float t, float sp) {
      int wh = 0xFFFFFFFF, gr = 0xFFE2E8F0, ink = 0xFF1F2937, pink = 0xFFFDA4AF;
      float mo = bukaMulut(t, sp);
      float sw = (float) Math.sin(t * 2.2f);
      rr(c, -40, -90, -12, 0, 8, gr); rr(c, 70, -90, 98, 0, 8, gr);
      rr(c, -70, -90, -42, 0, 8, wh); rr(c, 40, -90, 68, 0, 8, wh);
      line(c, 112, -170, 132 + sw * 8f, -90, 6, gr); dot(c, 132 + sw * 8f, -84, 10, ink);
      oval(c, 10, -138, 106, 62, wh);
      oval(c, -30, -150, 34, 26, ink); oval(c, 50, -120, 30, 24, ink); oval(c, 80, -164, 22, 18, ink);
      oval(c, 52, -80, 22, 14, pink);
      oval(c, -112, -176, 42, 38, wh);
      oval(c, -78, -198, 24, 10, ink);
      tri(c, -120, -208, -104, -208, -112, -240, 0xFFFEF3C7);
      oval(c, -146, -160, 26, 20, pink);
      dot(c, -154, -162, 3, ink); dot(c, -140, -162, 3, ink);
      float bl = (t % 3.5f) < 0.12f ? 2f : 7f;
      mataKilau(c, -118, -184, 7, bl, ink);
      if (mo > 0.05f) oval(c, -146, -146, 14, 2f + 7f * mo, 0xFF7F1D1D);
    }

    void drawBebek(Canvas c, float t, float sp) {
      int yl = 0xFFFDE047, dk = 0xFFFACC15, orn = 0xFFF97316, ink = 0xFF1F2937;
      float mo = bukaMulut(t, sp);
      c.save(); c.rotate((float) Math.sin(t * 6f * sp) * 3f);
      line(c, -8, -34, -8, 0, 6, orn); line(c, 20, -34, 20, 0, 6, orn);
      line(c, -8, 0, -26, 0, 6, orn); line(c, 20, 0, 2, 0, 6, orn);
      tri(c, 52, -70, 92, -104, 54, -92, dk);
      oval(c, 0, -72, 62, 42, yl);
      oval(c, 8, -70, 32, 18, dk);
      dot(c, -52, -132, 28, yl);
      oval(c, -50, -104, 16, 24, yl);
      oval(c, -86, -124 + 4f * mo, 20, 8 + 5f * mo, orn);
      dot(c, -60, -140, 5, ink);
      c.restore();
    }

    void drawBurung(Canvas c, float t, float sp) {
      int bl_ = 0xFF38BDF8, dk = 0xFF0EA5E9, orn = 0xFFF59E0B, ink = 0xFF1F2937;
      float mo = bukaMulut(t, sp);
      float fl = (float) Math.sin(t * 9f * sp);
      line(c, -90, -8, 100, -12, 10, 0xFF78350F);
      line(c, -6, -66, -6, -10, 4, orn); line(c, 14, -66, 14, -10, 4, orn);
      poli(c, 38, -110, 96, -92, 96, -84, 38, -90, 0xFF0284C7);
      oval(c, 0, -100, 44, 36, bl_);
      oval(c, -4, -84, 26, 18, 0xFFE0F2FE);
      oval(c, 10, -100 - fl * 4f, 30, 16 + fl * 4f, dk);
      dot(c, -40, -128, 24, bl_);
      tri(c, -60, -132 - 4f * mo, -60, -122 + 4f * mo, -88, -127, orn);
      dot(c, -46, -134, 5, ink);
      dot(c, -47, -135, 1.6f, 0xFFFFFFFF);
    }

    void drawGajah(Canvas c, float t, float sp) {
      int gy = 0xFF94A3B8, dk = 0xFF64748B, ink = 0xFF1F2937;
      float sw = (float) Math.sin(t * 2f * sp);
      rr(c, -10, -120, 28, 0, 12, dk); rr(c, 128, -120, 166, 0, 12, dk);
      line(c, 150, -200, 166, -140, 5, dk);
      oval(c, 30, -190, 120, 88, gy);
      rr(c, -60, -120, -18, 0, 12, gy); rr(c, 80, -120, 122, 0, 12, gy);
      dot(c, -120, -230, 60, gy);
      kurva(c, -170, -220, -196, -120 + sw * 14f, -150, -56, 26, gy);
      kurva(c, -150, -200, -178, -182, -170, -158, 8, 0xFFFEF3C7);
      oval(c, -84, -232, 38, 58 + sw * 4f, dk);
      oval(c, -86, -232, 24, 42 + sw * 3f, 0xFFFDA4AF);
      float bl = (t % 3.8f) < 0.12f ? 2f : 7f;
      mataKilau(c, -134, -246, 7, bl, ink);
    }

    void drawSinga(Canvas c, float t, float sp) {
      int fur = 0xFFF59E0B, mane = 0xFF92400E, face = 0xFFFBBF24, ink = 0xFF1F2937, pink = 0xFFFDA4AF;
      float mo = bukaMulut(t, sp);
      float sw = (float) Math.sin(t * 2.4f * sp);
      kurva(c, 118, -128, 164, -150 + sw * 14f, 152, -200, 10, fur);
      dot(c, 152, -206, 14, mane);
      rr(c, -40, -78, -10, 0, 10, 0xFFD97706);
      rr(c, 66, -78, 96, 0, 10, 0xFFD97706);
      oval(c, 30, -118, 92, 50, fur);
      rr(c, -22, -78, 8, 0, 10, fur);
      rr(c, 44, -78, 74, 0, 10, fur);
      dot(c, -90, -170, 66, mane);
      dot(c, -92, -166, 44, face);
      dot(c, -124, -216, 16, mane); dot(c, -62, -222, 16, mane);
      oval(c, -122, -150, 20, 14, 0xFFFDE68A);
      tri(c, -136, -164, -118, -164, -127, -152, ink);
      float bl = (t % 3.3f) < 0.12f ? 2f : 7f;
      mataKilau(c, -108, -184, 7, bl, ink);
      mataKilau(c, -76, -184, 7, bl, ink);
      if (mo > 0.05f) oval(c, -118, -136, 10, 2f + 8f * mo, 0xFF7F1D1D);
      else kurva(c, -130, -142, -120, -134, -108, -142, 3, ink);
    }

    void drawTupai(Canvas c, float t, float sp) {
      int orange = 0xFFD97706, tail = 0xFFB45309, cream = 0xFFFDE68A, ink = 0xFF1F2937, dark = 0xFF92400E;
      float mo = bukaMulut(t, sp);
      c.save();
      c.translate(70, -90);
      c.rotate(-14 + (float) Math.sin(t * 2f * sp) * 8f);
      oval(c, 52, -150, 62, 138, tail);
      oval(c, 52, -150, 36, 106, 0xFFF59E0B);
      oval(c, 40, -190, 14, 66, 0x55FFF3C4);
      for (int i = 0; i < 4; i++) kurva(c, 16, -92 - i * 38, 52, -80 - i * 38, 88, -92 - i * 38, 6, 0x55713F12);
      c.restore();
      oval(c, 4, -122, 72, 92, dark);
      oval(c, 0, -128, 72, 92, orange);
      oval(c, 20, -176, 30, 40, 0x22FFFFFF);
      oval(c, -26, -122, 42, 68, cream);
      oval(c, -30, -14, 42, 18, tail);
      oval(c, 40, -14, 42, 18, tail);
      for (int i = 0; i < 3; i++) line(c, -60 + i * 10, -14, -60 + i * 10, -6, 2.5f, dark);
      float bob = (float) Math.sin(t * 2.6f * sp) * 4f;
      c.save();
      c.translate(0, bob);
      dot(c, -66, -302, 19, orange); dot(c, -66, -302, 10, 0xFFFDA4AF);
      dot(c, -18, -304, 19, orange); dot(c, -18, -304, 10, 0xFFFDA4AF);
      line(c, -66, -318, -70, -342, 5, tail);
      line(c, -18, -320, -14, -344, 5, tail);
      dot(c, -38, -246, 56, dark);
      dot(c, -42, -250, 56, orange);
      oval(c, -60, -280, 24, 12, 0x24FFFFFF);
      oval(c, -72, -236, 34, 26, cream);
      oval(c, -28, -232, 14, 9, 0x55F87171);
      float bl = (t % 3.3f) < 0.12f ? 2f : 10f;
      mataKilau(c, -62, -262, 10, bl, ink);
      line(c, -78, -280, -50, -278, 4, dark);
      dot(c, -98, -244, 8, ink);
      dot(c, -100, -247, 2.5f, 0x99FFFFFF);
      for (int i = 0; i < 2; i++) line(c, -94, -238 + i * 8, -130, -246 + i * 14, 2.5f, 0x99713F12);
      if (mo > 0.05f) {
        oval(c, -84, -224, 12, 3f + 9f * mo, 0xFF7F1D1D);
      } else {
        kurva(c, -92, -228, -82, -218, -68, -230, 4, ink);
        rr(c, -86, -226, -78, -214, 2, 0xFFFFFFFF);
      }
      c.restore();
      dot(c, -100, -158, 9, orange);
      dot(c, -68, -158, 9, orange);
      oval(c, -84, -148, 24, 28, 0xFFA16207);
      oval(c, -90, -156, 6, 10, 0x33FFFFFF);
      oval(c, -84, -170, 25, 13, 0xFF713F12);
      for (int i = 0; i < 4; i++) line(c, -102 + i * 12, -174, -100 + i * 12, -164, 2, 0xFF5B3010);
      line(c, -84, -182, -84, -196, 5, 0xFF713F12);
    }

    void drawBeruang(Canvas c, float t, float sp) {
      int brown = 0xFF8B5A2B, dark = 0xFF6B4220, light = 0xFFD9AE7E, belly = 0xFFEBC896, ink = 0xFF1F2937;
      float mo = bukaMulut(t, sp);
      float bob = (float) Math.sin(t * 2.4f * sp) * 5f;
      oval(c, -62, -34, 52, 38, dark);
      oval(c, 62, -34, 52, 38, dark);
      oval(c, -62, -38, 50, 34, brown);
      oval(c, 62, -38, 50, 34, brown);
      oval(c, -62, -24, 28, 18, light);
      oval(c, 62, -24, 28, 18, light);
      for (int i = -1; i <= 1; i++) {
        dot(c, -62 + i * 22, -56, 8, light);
        dot(c, 62 + i * 22, -56, 8, light);
      }
      oval(c, 5, -164 + bob, 118, 140, dark);
      oval(c, 0, -170 + bob, 118, 140, brown);
      oval(c, -42, -236 + bob, 48, 56, 0x20FFFFFF);
      oval(c, 0, -142 + bob, 76, 98, belly);
      for (int i = 0; i < 3; i++) kurva(c, -26, -176 + i * 30 + bob, 0, -162 + i * 30 + bob, 26, -176 + i * 30 + bob, 5, 0x22A0652A);
      c.save(); c.translate(-108, -250 + bob); c.rotate(12);
      oval(c, 0, 70, 32, 72, dark);
      oval(c, 0, 68, 30, 70, brown);
      dot(c, 0, 134, 28, brown); dot(c, 0, 140, 16, light);
      c.restore();
      c.save(); c.translate(108, -250 + bob); c.rotate(-130 + (float) Math.sin(t * 6f) * 18f);
      oval(c, 0, 70, 32, 72, dark);
      oval(c, 0, 68, 30, 70, brown);
      dot(c, 0, 134, 28, brown); dot(c, 0, 140, 16, light);
      for (int i = -1; i <= 1; i++) dot(c, i * 14, 156, 5, 0xFFF5E6D0);
      c.restore();
      c.save();
      c.translate(0, bob);
      dot(c, -76, -410, 32, dark); dot(c, -76, -408, 30, brown); dot(c, -76, -406, 17, 0xFFC98A63);
      dot(c, 76, -410, 32, dark); dot(c, 76, -408, 30, brown); dot(c, 76, -406, 17, 0xFFC98A63);
      dot(c, 4, -326, 90, dark);
      dot(c, 0, -330, 90, brown);
      oval(c, -30, -386, 36, 18, 0x22FFFFFF);
      oval(c, -62, -314, 17, 11, 0x55F87171);
      oval(c, 62, -314, 17, 11, 0x55F87171);
      oval(c, 0, -306, 46, 34, light);
      oval(c, 0, -322, 19, 13, ink);
      oval(c, -6, -326, 6, 3, 0x88FFFFFF);
      line(c, 0, -312, 0, -300, 5, ink);
      if (mo > 0.05f) {
        float h = 4f + 15f * mo;
        oval(c, 0, -290, 21, h, 0xFF7F1D1D);
        oval(c, 0, -290 + h * 0.55f, 11, h * 0.45f, 0xFFF87171);
      } else {
        kurva(c, -22, -298, -11, -282, 0, -300, 5, ink);
        kurva(c, 0, -300, 11, -282, 22, -298, 5, ink);
      }
      float bl = (t % 3.4f) < 0.12f ? 2f : 11f;
      mataKilau(c, -36, -348, 10, bl, ink);
      mataKilau(c, 36, -348, 10, bl, ink);
      line(c, -52, -374, -24, -370, 5, dark);
      line(c, 52, -374, 24, -370, 5, dark);
      c.restore();
    }

    // -------------------------------------------------- manusia pembawa cerita (berjalan kiri-kanan)
    /** x: posisi tengah badan (sudah dibagi skala), face: -1 menghadap kiri .. 1 menghadap kanan, v: arah gerak. */
    boolean ak(String k) { return npcAks != null && ("," + npcAks + ",").contains("," + k + ","); }
    int ovHair = 0, ovShirt = 0, ovPants = 0;   // diisi saat menggambar tokoh pendamping (0 = warna bawaan)
    String npcAks = null;

    void drawHuman(Canvas c, float x, float t, float enter, boolean speaking, boolean wanita, int accent, float face, float v, String expr) {
      float s = pop(enter);
      if (s <= 0.01f) return;
      int skin = wanita ? 0xFFF3C9A0 : 0xFFE5B07A;
      int hair = wanita ? 0xFF5B3A29 : 0xFF1F2937;
      int shirt = wanita ? 0xFFEC4899 : 0xFF3B82F6;
      int pants = wanita ? 0xFF7C3AED : 0xFF334155;
      int dark = 0xFF1F2937, lip = 0xFF7F1D1D;
      if (ovHair != 0) hair = ovHair;
      if (ovShirt != 0) shirt = ovShirt;
      if (ovPants != 0) pants = ovPants;
      boolean rest = restV > 0.5f;
      boolean duduk = rest && "duduk".equals(aksiV);
      boolean lambai = rest && "lambai".equals(aksiV);
      float amp = Math.min(1f, Math.abs(v) * 2.5f);
      float stride = walkMode ? t * 7f : x * 0.045f;
      float sw = (float) Math.sin(stride) * 26f * amp;
      float bounce = -Math.abs((float) Math.sin(stride)) * 10f * amp + (rest ? (float) Math.sin(t * 2.4f) * 4f : 0f);
      if (Math.abs(face) < 0.08f) face = face < 0 ? -0.08f : 0.08f;

      c.save();
      c.translate(x, 0);
      c.scale(s, s);
      oval(c, 0, 4, 115, 16, 0x44000000);
      c.translate(0, bounce);
      c.scale(face, 1f);

      if (duduk) {
        if (dudukDalam) {   // di dalam ruangan: kursi kayu, bukan batang pohon
          rr(c, -108, -330, -84, -14, 10, 0xFF7C4A21);                    // sandaran (di belakang punggung)
          rr(c, -108, -300, -84, -272, 6, 0xFF6B3E1B);
          rr(c, -108, -236, -84, -208, 6, 0xFF6B3E1B);
          rr(c, -100, -96, -76, -4, 6, 0xFF6B3E1B);                       // kaki kursi
          rr(c, 62, -96, 86, -4, 6, 0xFF8A5A2B);
          rr(c, -100, -60, 86, -48, 4, 0xFF7C4A21);
          rr(c, -108, -122, 96, -92, 12, 0xFFB9783F);                     // dudukan
          rr(c, -100, -128, 88, -106, 10, 0xFFD39A5E);                    // bantal
        } else {            // di luar ruangan: batang pohon tumbang sebagai tempat duduk
          rr(c, -105, -104, 105, -4, 34, 0xFF6B4220);
          rr(c, -105, -104, 105, -74, 30, 0xFF8B5A2B);
          oval(c, 105, -54, 20, 50, 0xFFD9AE7E);
          oval(c, 105, -54, 11, 30, 0xFFB9783F);
        }
        c.translate(0, 85f);   // badan turun ke atas tempat duduk
      }

      // lengan belakang
      c.save(); c.translate(-58, -395); c.rotate(-sw * 0.9f);
      rr(c, -15, 0, 15, 160, 14, shade(shirt, 0.8f)); dot(c, 0, 166, 19, skin);
      c.restore();
      // kaki
      if (duduk) {
        for (int k = 0; k < 2; k++) {
          int pc = (k == 0 && !wanita) ? shade(pants, 0.8f) : pants;
          c.save(); c.translate(12 + k * 20, -205); c.rotate(-90f);
          if (wanita) rr(c, -13, 0, 13, 110, 10, skin); else rr(c, -18, 0, 18, 110, 10, pc);
          c.translate(0, 110); c.rotate(90f);
          if (wanita) { rr(c, -13, 0, 13, 120, 10, skin); rr(c, -16, 106, 42, 126, 10, 0xFFE11D48); }
          else { rr(c, -18, 0, 18, 120, 10, pc); rr(c, -20, 106, 44, 126, 10, 0xFF111827); }
          c.restore();
        }
      } else {
        for (int k = 0; k < 2; k++) {
          float sgn = k == 0 ? 1f : -1f;
          c.save(); c.translate(sgn * 24, -205); c.rotate(sgn * sw);
          if (wanita) { rr(c, -13, 0, 13, 200, 10, skin); rr(c, -16, 186, 42, 210, 10, 0xFFE11D48); }
          else { rr(c, -18, 0, 18, 200, 10, pants); rr(c, -20, 186, 44, 210, 10, 0xFF111827); }
          c.restore();
        }
      }
      if (wanita) {   // rok
        path.reset();
        path.moveTo(-66, -255); path.lineTo(66, -255); path.lineTo(104, -150); path.lineTo(-104, -150); path.close();
        p.setStyle(Paint.Style.FILL); p.setColor(pants); c.drawPath(path, p);
      }
      // badan
      rr(c, -64, -425, 64, wanita ? -240 : -195, 36, shirt);
      if (wanita) {
        rr(c, -64, -262, 64, -240, 8, accent);
      } else {
        tri(c, -24, -425, 24, -425, 0, -386, 0xFFFFFFFF);
        rr(c, -8, -392, 8, -300, 5, accent);
      }
      if (ak("celemek")) { rr(c, -46, -372, 46, wanita ? -262 : -215, 18, 0xFFFFFFFF); rr(c, -46, -372, 46, -352, 8, 0xFFE2E8F0); }
      if (ak("dasi")) { tri(c, -14, -424, 14, -424, 0, -300, 0xFFDC2626); rr(c, -10, -428, 10, -406, 4, 0xFFB91C1C); }
      if (ak("rompi")) { rr(c, -64, -425, -26, -215, 18, 0xFFF97316); rr(c, 26, -425, 64, -215, 18, 0xFFF97316); rr(c, -64, -330, 64, -312, 0, 0xFFFDE047); }
      if (ak("jas")) {
        rr(c, -64, -425, 64, wanita ? -150 : -100, 34, 0xFFFFFFFF); rr(c, -3, -425, 3, wanita ? -150 : -100, 0, 0xFFE2E8F0);
        busur(c, -32, -432, 32, -330, 0, 180, 6, 0xFF0F766E);
      }
      // lengan depan: melambai, menunjuk/menjelaskan saat bicara, atau mengayun saat berjalan
      Object[] pg = (pegangKey != null && !lambai) ? pegangDari(pegangKey) : null;
      float[] ikh = pg != null ? pegangLengan(pg) : null;
      c.save(); c.translate(58, -395);
      if (ikh != null) {          // memegang benda: lengan menekuk menjangkau titik genggam
        c.rotate(ikh[0]);
        rr(c, -15, 0, 15, 112, 14, shirt);
        c.translate(0, 106);
        c.rotate(ikh[1]);
        rr(c, -14, 0, 14, 102, 12, shirt);
      } else if (lambai) {
        c.rotate(-155f + (float) Math.sin(t * 7f) * 22f);
        rr(c, -15, 0, 15, 160, 14, shirt);
        dot(c, 0, 168, 21, skin);
      } else if (speaking && !rest) {   // bercerita: tangan berpindah-pindah gestur
        float[] gk = gerakTangan(t);
        c.rotate(gk[0]);
        rr(c, -15, 0, 15, 112, 14, shirt);
        c.translate(0, 106);
        c.rotate(gk[1]);
        rr(c, -14, 0, 14, 102, 12, shirt);
        dot(c, 0, 108, 19, skin);
      } else {
        c.rotate(sw * 0.9f + (rest ? (speaking ? -16f + (float) Math.sin(t * 3f) * 7f : (float) Math.sin(t * 1.8f) * 3f) : 0f));
        rr(c, -15, 0, 15, 160, 14, shirt);
        dot(c, 0, 166, 19, skin);
      }
      c.restore();
      // leher + kepala
      rr(c, -15, -448, 15, -415, 6, skin);
      float hb = (float) Math.sin(t * 2.4f) * 3f;
      c.save();
      c.translate(0, hb);
      c.rotate(speaking ? (float) Math.sin(t * 2.6f) * 2.6f : (float) Math.sin(t * 1.1f) * 1.1f, 0f, -440f);   // mengangguk halus
      if (wanita) oval(c, -30, -470, 58, 104, hair);
      dot(c, 0, -492, 64, skin);
      dot(c, -58, -488, 12, skin);
      oval(c, -4, -540, 68, 34, hair);
      rr(c, -66, -548, -42, -470, 12, hair);
      if (wanita) dot(c, -34, -552, 9, accent);
      faceExpr(c, t, expr == null ? "senang" : expr, speaking, skin, hair, dark, lip);
      if (ak("caping")) { oval(c, 0, -548, 118, 22, 0xFFD6A55C); tri(c, -72, -550, 72, -550, 0, -652, 0xFFE8B96A); rr(c, -72, -558, 72, -546, 4, 0xFFB45309); }
      else if (ak("kacamata")) { ring(c, -26, -494, 19, 5, 0xFF1F2937); ring(c, 26, -494, 19, 5, 0xFF1F2937); line(c, -8, -494, 8, -494, 4, 0xFF1F2937); }
      else if (ak("mahkota")) {
        rr(c, -52, -578, 52, -550, 4, 0xFFFBBF24);
        tri(c, -52, -578, -22, -578, -37, -622, 0xFFFBBF24); tri(c, -16, -578, 16, -578, 0, -632, 0xFFFBBF24); tri(c, 22, -578, 52, -578, 37, -622, 0xFFFBBF24);
        dot(c, 0, -564, 7, 0xFFEF4444);
      }
      else if (ak("peci")) { rr(c, -58, -566, 58, -534, 10, 0xFF111827); }
      else if (ak("helm")) { oval(c, 0, -548, 74, 46, 0xFFFACC15); rr(c, -82, -556, 82, -540, 6, 0xFFF59E0B); }
      else if (ak("topi_polisi")) { rr(c, -64, -580, 64, -548, 8, 0xFF1E3A8A); rr(c, -62, -556, 96, -540, 5, 0xFF0F172A); dot(c, 0, -566, 8, 0xFFFBBF24); }
      else if (ak("topi_penyihir")) { oval(c, 0, -548, 100, 18, 0xFF6D28D9); tri(c, -62, -552, 62, -552, 14, -700, 0xFF7C3AED); dot(c, 6, -610, 8, 0xFFFDE047); }
      else if (ak("baret")) { oval(c, -6, -556, 76, 26, 0xFFDC2626); dot(c, -6, -584, 7, 0xFFDC2626); }
      else if (ak("toque")) { rr(c, -58, -648, 58, -552, 28, 0xFFFFFFFF); rr(c, -62, -566, 62, -546, 6, 0xFFF1F5F9); }
      else if (ak("topi_pelaut")) { oval(c, 0, -556, 66, 26, 0xFFFFFFFF); rr(c, -68, -560, 68, -546, 6, 0xFF1E3A8A); }
      else if (ak("bajak")) { rr(c, -68, -570, 68, -540, 10, 0xFFDC2626); tri(c, 64, -566, 118, -548, 70, -536, 0xFFDC2626); dot(c, -26, -494, 17, 0xFF111827); line(c, -66, -530, -12, -506, 4, 0xFF111827); }
      else if (ak("astronot")) { ring(c, 0, -492, 92, 12, 0xFFE2E8F0); dot(c, 0, -492, 92, 0x2238BDF8); rr(c, -84, -422, 84, -402, 10, 0xFFE2E8F0); }
      else if (ak("badut")) { dot(c, -66, -536, 26, 0xFFF97316); dot(c, 66, -536, 26, 0xFFF97316); dot(c, 0, -574, 26, 0xFFF97316); dot(c, 0, -474, 12, 0xFFEF4444); }
      else if (ak("kerudung")) { rr(c, -84, -566, -56, -420, 14, accent); rr(c, 56, -566, 84, -420, 14, accent); oval(c, 0, -556, 88, 38, accent); rr(c, -80, -432, 80, -392, 16, accent); oval(c, 0, -410, 96, 28, accent); }
      else if (ak("topi_koboi")) { oval(c, 0, -552, 112, 20, 0xFF92400E); rr(c, -56, -612, 56, -552, 16, 0xFFB45309); rr(c, -56, -566, 56, -554, 0, 0xFF78350F); }
      if (ak("janggut")) { oval(c, 0, -440, 46, 36, 0xFFE5E7EB); }
      c.restore();
      if (ikh != null) {          // benda di tangan: digambar di atas lengan, lalu telapak tangan menggenggamnya
        float sc = (Float) pg[3] * Math.max(0.02f, Math.min(1.15f, pegangPe));
        float gxp = (Float) pg[1], gyp = (Float) pg[2];
        c.save();
        c.translate(ikh[2], ikh[3]);
        c.rotate((Float) pg[4]);
        c.scale(((Integer) pg[7]) == 1 ? -sc : sc, sc);
        c.translate(-gxp, -gyp);
        pegangMode = true;
        drawProp(c, pegangKey, t, pegangAcc);
        pegangMode = false;
        c.restore();
        dot(c, ikh[2], ikh[3], 21f, shade(skin, 0.82f));
        dot(c, ikh[2] + 1f, ikh[3] - 1f, 19f, skin);
      }
      c.restore();
    }

    // -------------------------------------------------- karakter robot kotak
    void drawRobot(Canvas c, float cx, float baseY, float t, float enter, String mood, boolean speaking, int accent) {
      float s = pop(enter);
      if (s <= 0.01f) return;
      c.save();
      c.translate(cx, baseY);
      c.scale(s, s);
      // bayangan
      p.setColor(0x44000000);
      r.set(-150, -14, 150, 26);
      c.drawOval(r, p);
      float bounce = -Math.abs((float) Math.sin(t * 3.2f)) * 16f;
      c.translate(0, bounce);

      // kaki
      rr(c, -95, -70, -35, 0, 14, 0xFF334155);
      rr(c, 35, -70, 95, 0, 14, 0xFF334155);
      rr(c, -105, -22, -25, 4, 10, accent);
      rr(c, 25, -22, 105, 4, 10, accent);
      // badan
      rr(c, -125, -340, 125, -55, 40, 0xFFF1F5F9);
      rr(c, -78, -295, 78, -175, 22, 0xFF0F172A);
      for (int i = 0; i < 3; i++) {
        boolean on = ((int) (t * 2 + i) % 3) == 0;
        p.setColor(on ? accent : 0xFF475569);
        c.drawRect(-52 + i * 40, -262, -24 + i * 40, -234, p);
      }
      rr(c, -52, -215, 52, -197, 9, 0xFF475569);
      // lengan kiri
      c.save();
      c.translate(-135, -300);
      c.rotate(14 + (float) Math.sin(t * 2) * 4);
      rr(c, -20, 0, 20, 140, 18, 0xFFCBD5E1);
      rr(c, -28, 128, 28, 176, 16, accent);
      c.restore();
      // lengan kanan melambai
      c.save();
      c.translate(135, -300);
      boolean wave = "happy".equals(mood) || "wow".equals(mood);
      c.rotate(wave ? -150 + (float) Math.sin(t * 7) * 22 : -20);
      rr(c, -20, 0, 20, 140, 18, 0xFFCBD5E1);
      rr(c, -28, 128, 28, 176, 16, accent);
      c.restore();

      // kepala
      float hb = (float) Math.sin(t * 2.4f) * 6f;
      c.save();
      c.translate(0, -340 + hb);
      if ("think".equals(mood)) c.rotate((float) Math.sin(t * 1.5f) * 4f);
      // antena
      p.setColor(0xFF94A3B8);
      c.drawRect(-5, -290, 5, -230, p);
      p.setColor(accent);
      c.drawCircle(0, -300, 17 + (float) Math.sin(t * 6) * 4, p);
      // telinga
      rr(c, -178, -150, -146, -70, 12, accent);
      rr(c, 146, -150, 178, -70, 12, accent);
      // kepala + layar wajah
      rr(c, -150, -235, 150, 0, 48, 0xFFF8FAFC);
      rr(c, -118, -198, 118, -34, 30, 0xFF0F172A);
      drawFace(c, t, mood, speaking);
      c.restore();
      c.restore();
    }

    void drawFace(Canvas c, float t, String mood, boolean speaking) {
      int cy = 0xFF22D3EE;
      float blink = (t % 3.4f) < 0.12f ? 0.12f : 1f;
      p.setColor(cy);
      p.setStyle(Paint.Style.FILL);
      if ("wow".equals(mood)) {
        c.drawCircle(-52, -128, 26 * blink + 2, p);
        c.drawCircle(52, -128, 26 * blink + 2, p);
      } else if ("think".equals(mood)) {
        rr(c, -78, -148, -30, -148 + 40 * blink, 8, cy);
        rr(c, 30, -140, 70, -140 + 28 * blink, 8, cy);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(8);
        p.setStrokeCap(Paint.Cap.ROUND);
        c.drawLine(24, -170, 76, -182, p);
        p.setStyle(Paint.Style.FILL);
      } else {   // happy: mata kotak
        rr(c, -76, -150, -32, -150 + 44 * blink, 10, cy);
        rr(c, 32, -150, 76, -150 + 44 * blink, 10, cy);
      }
      // mulut
      if (speaking) {
        float open = 8 + 28 * Math.abs((float) Math.sin(t * 13f));
        rr(c, -34, -78, 34, -78 + open, 12, cy);
      } else {
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(9);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setColor(cy);
        r.set(-34, -92, 34, -52);
        c.drawArc(r, 20, 140, false, p);
        p.setStyle(Paint.Style.FILL);
      }
    }

    // -------------------------------------------------- properti
    void drawProp(Canvas c, String v, float t, int accent) {
      switch (v) {
        case "phone": {
          rr(c, -115, -210, 115, 210, 38, 0xFF0F172A);
          rr(c, -96, -176, 96, 176, 20, 0xFFE0F2FE);
          rr(c, -96, -176, 96, -120, 20, accent);
          for (int i = 0; i < 5; i++) rr(c, -74, -90 + i * 54, 74 - (i % 2) * 36, -70 + i * 54, 10, 0xFF94A3B8);
          float y = -176 + (t * 120f) % 340f;
          rr(c, -96, y, 96, y + 12, 6, (accent & 0x00FFFFFF) | 0x99000000);
          p.setColor(0xFF334155);
          c.drawCircle(0, -193, 6, p);
          break;
        }
        case "book": {
          c.save(); c.rotate(-4);
          rr(c, -190, -120, 0, 130, 14, 0xFFFFFFFF);
          rr(c, 0, -120, 190, 130, 14, 0xFFFEF3C7);
          p.setColor(0xFF475569);
          c.drawRect(-4, -120, 4, 130, p);
          for (int i = 0; i < 5; i++) {
            rr(c, -160, -80 + i * 38, -30, -68 + i * 38, 6, 0xFFCBD5E1);
            rr(c, 30, -80 + i * 38, 160 - (i % 2) * 40, -68 + i * 38, 6, 0xFFD6C28A);
          }
          rr(c, 120, -120, 150, -50, 4, accent);
          c.restore();
          c.save(); c.translate(150, 120); c.rotate(-40 + (float) Math.sin(t * 5) * 5);
          rr(c, -10, -110, 10, 60, 4, 0xFFFBBF24);
          rr(c, -10, -130, 10, -110, 4, 0xFFF472B6);
          path.reset(); path.moveTo(-10, 60); path.lineTo(10, 60); path.lineTo(0, 86); path.close();
          p.setColor(0xFF334155); c.drawPath(path, p);
          c.restore();
          break;
        }
        case "question": {
          p.setColor(0x33FFFFFF);
          c.drawCircle(0, 0, 170, p);
          p.setColor(accent);
          p.setTypeface(bold);
          p.setTextAlign(Paint.Align.CENTER);
          p.setTextSize(330 + (float) Math.sin(t * 4) * 14);
          c.drawText("?", 0, 115, p);
          p.setTextAlign(Paint.Align.LEFT);
          break;
        }
        case "article": {
          rr(c, -160, -210, 160, 210, 20, 0xFFFFFFFF);
          rr(c, -125, -170, 40, -140, 8, accent);
          rr(c, -125, -110, 125, -20, 10, 0xFFBAE6FD);
          int hl = (int) (t * 2.5f) % 6;
          for (int i = 0; i < 6; i++) {
            float y = 10 + i * 30;
            if (i == hl) rr(c, -130, y - 4, 130 - (i % 3) * 30, y + 20, 6, 0x88FDE047);
            rr(c, -125, y, 125 - (i % 3) * 30, y + 14, 6, 0xFF94A3B8);
          }
          break;
        }
        case "bulb": {
          float g = 170 + (float) Math.sin(t * 4) * 12;
          p.setColor(0x33FDE047);
          c.drawCircle(0, -40, g, p);
          p.setColor(0xFFFDE047);
          c.drawCircle(0, -40, 110, p);
          rr(c, -52, 50, 52, 120, 16, 0xFF94A3B8);
          rr(c, -40, 124, 40, 150, 12, 0xFF64748B);
          p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(10); p.setStrokeCap(Paint.Cap.ROUND);
          p.setColor(0xFFFDE68A);
          for (int i = 0; i < 8; i++) {
            c.save(); c.rotate(i * 45 + t * 25); c.drawLine(0, -170, 0, -205, p); c.restore();
          }
          p.setStyle(Paint.Style.FILL);
          break;
        }
        case "star": {
          float sc = 1f + (float) Math.sin(t * 4) * 0.08f;
          c.save(); c.rotate(t * 25); c.scale(sc, sc);
          path.reset();
          for (int i = 0; i < 10; i++) {
            double ang = Math.PI * i / 5 - Math.PI / 2;
            float rad = (i % 2 == 0) ? 170 : 72;
            float x = (float) Math.cos(ang) * rad, y = (float) Math.sin(ang) * rad;
            if (i == 0) path.moveTo(x, y); else path.lineTo(x, y);
          }
          path.close();
          p.setStyle(Paint.Style.FILL); p.setColor(accent);
          c.drawPath(path, p);
          c.restore();
          break;
        }
        case "check": {
          p.setColor(0xFF22C55E);
          c.drawCircle(0, 0, 150, p);
          float q = clamp(t * 1.4f % 2f);
          p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(30); p.setStrokeCap(Paint.Cap.ROUND);
          p.setStrokeJoin(Paint.Join.ROUND); p.setColor(0xFFFFFFFF);
          path.reset(); path.moveTo(-62, 4);
          if (q < 0.4f) { float k = q / 0.4f; path.lineTo(-62 + 47 * k, 4 + 46 * k); }
          else { float k = (q - 0.4f) / 0.6f; path.lineTo(-15, 50); path.lineTo(-15 + 85 * k, 50 - 95 * k); }
          c.drawPath(path, p);
          p.setStyle(Paint.Style.FILL);
          break;
        }
        case "heart": {
          float sc = 1f + (float) Math.sin(t * 6) * 0.09f;
          c.save(); c.scale(sc, sc);
          path.reset();
          path.moveTo(0, 100);
          path.cubicTo(-190, -20, -100, -150, 0, -55);
          path.cubicTo(100, -150, 190, -20, 0, 100);
          p.setStyle(Paint.Style.FILL); p.setColor(0xFFF43F5E);
          c.drawPath(path, p);
          c.restore();
          break;
        }
        case "chat": {
          rr(c, -190, -170, 60, -30, 36, 0xFFFFFFFF);
          path.reset(); path.moveTo(-150, -32); path.lineTo(-170, 20); path.lineTo(-100, -32); path.close();
          p.setColor(0xFFFFFFFF); c.drawPath(path, p);
          for (int i = 0; i < 3; i++) {
            p.setColor(0xFF64748B);
            c.drawCircle(-110 + i * 50, -100 - Math.max(0f, (float) Math.sin(t * 6 - i)) * 14, 12, p);
          }
          rr(c, -60, 20, 190, 160, 36, accent);
          path.reset(); path.moveTo(150, 158); path.lineTo(176, 206); path.lineTo(100, 158); path.close();
          p.setColor(accent); c.drawPath(path, p);
          rr(c, -20, 62, 150, 78, 8, 0x99FFFFFF);
          rr(c, -20, 100, 100, 116, 8, 0x99FFFFFF);
          break;
        }
        default: drawProp2(c, v, t, accent); break;
      }
    }

    // ---------------------------------------------------------------- LATAR TAMBAHAN (dipilih otomatis dari kata di dialog)

    void bintangKecil(Canvas c, float x, float y, float rad, int col) {
      path.reset();
      for (int i = 0; i < 8; i++) {
        double a = Math.PI * i / 4 - Math.PI / 2;
        float rd = (i % 2 == 0) ? rad : rad * 0.28f;
        float px = x + (float) Math.cos(a) * rd, py = y + (float) Math.sin(a) * rd;
        if (i == 0) path.moveTo(px, py); else path.lineTo(px, py);
      }
      path.close();
      p.setStyle(Paint.Style.FILL); p.setColor(col); c.drawPath(path, p);
    }

    void pinus(Canvas c, float x, float gY, float h, int col, int snow) {
      rr(c, x - 10, gY - h * 0.2f, x + 10, gY + 4, 3, 0xFF78350F);
      for (int k = 0; k < 3; k++) {
        float yb = gY - h * 0.15f - k * h * 0.27f, w = h * (0.34f - k * 0.07f);
        tri(c, x - w, yb, x + w, yb, x, yb - h * 0.42f, col);
        if (snow != 0) tri(c, x - w * 0.5f, yb - h * 0.2f, x + w * 0.5f, yb - h * 0.2f, x, yb - h * 0.42f, snow);
      }
    }

    /** Lapisan suasana waktu di atas latar (di bawah tokoh): malam gelap + bintang + bulan, senja jingga, pagi lembut. */
    void waktuOverlay(Canvas c, float VW, float VH, int w, boolean dalam, float gY, float hb, float gt) {
      p.setStyle(Paint.Style.FILL);
      if (w == 1) {
        lg(c, 0, 0, VW, VH, dalam ? 0x88071033 : 0xB0060B2E, dalam ? 0x660F172A : 0x8A0F1A3C);
        if (!dalam) {
          for (int i = 0; i < 36; i++) {
            float tw = 0.5f + 0.5f * (float) Math.sin(gt * 2.5f + i);
            dot(c, (i * 97f) % VW, 30 + (i * 53f) % Math.max(60f, gY * 0.6f), 1.5f + tw * 2.5f, ((int) (90 + 160 * tw) << 24) | 0xFFFFFF);
          }
          dot(c, VW * 0.82f, hb + 70, 70, 0x22FEF3C7); dot(c, VW * 0.82f, hb + 70, 44, 0xFFFEF3C7);
        }
      } else if (w == 2) {
        lg(c, 0, 0, VW, VH, dalam ? 0x44F97316 : 0x66F97316, dalam ? 0x22DB2777 : 0x33DB2777);
        if (!dalam) dot(c, VW * 0.2f, gY - 70, 80, 0x55FDE68A);
      } else if (w == 3) {
        lg(c, 0, 0, VW, VH, 0x33FBCFE8, 0x22FEF3C7);
      }
    }

    /** Latar tambahan bergerak: saat tokoh berjalan (scroll > 0) seluruh dunia ikut bergeser ke kiri dan menyambung mulus. */
    void drawLokasi(Canvas c, float VW, float VH, String key, float gY, float hb, float gt) {
      float sh = fmod(scroll * 0.8f, VW);
      if (sh < 0.5f) { lokasiIsi(c, VW, VH, key, gY, hb, gt); return; }
      for (int tI = 0; tI < 2; tI++) {
        c.save();
        c.translate(-sh + tI * VW, 0);
        lokasiIsi(c, VW, VH, key, gY, hb, gt);
        c.restore();
      }
    }

    void lokasiIsi(Canvas c, float VW, float VH, String key, float gY, float hb, float gt) {
      switch (key) {
        case "kota": {
          lg(c, 0, 0, VW, gY, 0xFF3B82F6, 0xFFBFDBFE);
          for (int i = 0; i < 3; i++) cloud(c, wrapX(i * 420 + gt * 18, VW + 300, 150), hb + 40 + i * 70, 1f, 0xAAFFFFFF);
          for (int layer = 0; layer < 2; layer++) {
            float off = fmod(gt * (layer == 0 ? 6f : 14f), 140f);
            for (int i = -1; i < VW / 130 + 2; i++) {
              float x = i * 130 - off;
              int k = i + 50 + layer * 7;
              float w = 100 + (k * 37) % 50, h = (layer == 0 ? 220 : 280) + (k * 71) % 300;
              int col = layer == 0 ? 0xFF64748B : 0xFF475569;
              rr(c, x, gY - h, x + w, gY, 4, col);
              for (int wy = 0; wy < (int) (h / 46) - 1; wy++) for (int wx = 0; wx < 3; wx++) {
                boolean on = ((k * 7 + wy * 5 + wx * 3 + (int) (gt * 0.3f)) % 4) != 0;
                rr(c, x + 14 + wx * (w - 28) / 3f, gY - h + 20 + wy * 46, x + 14 + wx * (w - 28) / 3f + 18, gY - h + 20 + wy * 46 + 24, 3, on ? 0xFFFDE68A : 0xFF334155);
              }
            }
          }
          rr(c, 0, gY - 12, VW, gY + 14, 0, 0xFF94A3B8);
          lg(c, 0, gY + 14, VW, VH, 0xFF334155, 0xFF1E293B);
          for (int k = 0; k < 9; k++) { float x = wrapX(k * 170 - gt * 160, VW + 170, 90); rr(c, x, gY + 52, x + 90, gY + 62, 5, 0xFFFDE047); }
          float cx = wrapX(gt * 140, VW + 500, 250);
          rr(c, cx - 110, gY + 72, cx + 110, gY + 132, 26, 0xFFEF4444);
          rr(c, cx - 60, gY + 36, cx + 50, gY + 80, 16, 0xFFDC2626);
          dot(c, cx - 62, gY + 134, 22, 0xFF0F172A); dot(c, cx + 62, gY + 134, 22, 0xFF0F172A);
          break;
        }
        case "sekolah": {
          lg(c, 0, 0, VW, gY, 0xFF60A5FA, 0xFFE0F2FE);
          cloud(c, wrapX(gt * 20, VW + 300, 150), hb + 50, 1f, 0xCCFFFFFF);
          lg(c, 0, gY - 20, VW, VH, 0xFF4ADE80, 0xFF16A34A);
          float L = VW * 0.08f, R = VW * 0.92f;
          rr(c, L, gY - 340, R, gY, 6, 0xFFFDE68A);
          rr(c, L - 20, gY - 372, R + 20, gY - 332, 8, 0xFFB91C1C);
          for (int i = 0; i < 5; i++) {
            float x = L + 40 + i * (R - L - 80) / 5f;
            if (i == 2) continue;
            rr(c, x, gY - 270, x + 90, gY - 170, 6, 0xFFBAE6FD);
            line(c, x + 45, gY - 270, x + 45, gY - 170, 5, 0xFFFFFFFF);
          }
          float dx = (L + R) / 2f;
          rr(c, dx - 55, gY - 180, dx + 55, gY, 8, 0xFF92400E);
          rr(c, dx - 90, gY - 330, dx + 90, gY - 290, 10, 0xFF1E3A8A);
          line(c, R - 30, gY - 372, R - 30, gY - 520, 8, 0xFF94A3B8);
          for (int i = 0; i <= 12; i++) {
            float w = (float) Math.sin(gt * 4 - i * 0.5f) * 5f;
            rr(c, R - 30 + i * 6, gY - 520 + w, R - 24 + i * 6, gY - 490 + w, 0, 0xFFDC2626);
            rr(c, R - 30 + i * 6, gY - 505 + w, R - 24 + i * 6, gY - 490 + w, 0, 0xFFFFFFFF);
          }
          break;
        }
        case "gunung": {
          lg(c, 0, 0, VW, gY, 0xFF3B82F6, 0xFFE0F2FE);
          dot(c, VW * 0.2f, hb + 100, 60, 0xFFFDE68A);
          cloud(c, wrapX(gt * 16, VW + 300, 150), hb + 70, 1.1f, 0xCCFFFFFF);
          tri(c, -100, gY, VW * 0.38f, gY - 560, VW * 0.8f, gY, 0xFF64748B);
          tri(c, VW * 0.38f - 90, gY - 436, VW * 0.38f, gY - 560, VW * 0.38f + 90, gY - 436, 0xFFFFFFFF);
          tri(c, VW * 0.35f, gY, VW * 0.75f, gY - 470, VW * 1.2f, gY, 0xFF475569);
          tri(c, VW * 0.75f - 80, gY - 370, VW * 0.75f, gY - 470, VW * 0.75f + 80, gY - 370, 0xFFFFFFFF);
          lg(c, 0, gY - 90, VW, VH, 0xFF22C55E, 0xFF15803D);
          for (int i = 0; i < 7; i++) pinus(c, i * VW / 6f + 20, gY - 5 + (i % 2) * 20, 170 + (i * 31) % 70, 0xFF166534, 0);
          break;
        }
        case "gurun": {
          lg(c, 0, 0, VW, gY, 0xFF7DD3FC, 0xFFFEF3C7);
          dot(c, VW * 0.72f, hb + 110, 110, 0x55FDE047);
          dot(c, VW * 0.72f, hb + 110, 80, 0xFFFDE047);
          float dr = (float) Math.sin(gt * 0.3f) * 30f;
          path.reset(); path.moveTo(-50, gY); path.cubicTo(VW * 0.2f, gY - 200, VW * 0.45f, gY - 20, VW * 0.65f, gY - 150);
          path.cubicTo(VW * 0.85f, gY - 250, VW * 1.1f, gY - 60, VW + 50, gY - 120 + dr * 0.2f); path.lineTo(VW + 50, gY + 10); path.lineTo(-50, gY + 10); path.close();
          p.setStyle(Paint.Style.FILL); p.setColor(0xFFFBBF24); c.drawPath(path, p);
          lg(c, 0, gY - 20, VW, VH, 0xFFF59E0B, 0xFFD97706);
          for (int k = 0; k < 3; k++) { float y = gY - 140 - k * 40; kurva(c, 80 + k * 300, y, 180 + k * 300, y - 10 + (float) Math.sin(gt * 3 + k) * 6, 290 + k * 300, y, 5, 0x33FFFFFF); }
          float cxk = VW * 0.82f;
          rr(c, cxk - 18, gY - 200, cxk + 18, gY + 6, 16, 0xFF16A34A);
          rr(c, cxk - 70, gY - 140, cxk - 40, gY - 70, 14, 0xFF16A34A); rr(c, cxk - 70, gY - 90, cxk - 14, gY - 66, 12, 0xFF16A34A);
          rr(c, cxk + 40, gY - 170, cxk + 68, gY - 100, 14, 0xFF16A34A); rr(c, cxk + 14, gY - 124, cxk + 68, gY - 100, 12, 0xFF16A34A);
          break;
        }
        case "istana": {
          lg(c, 0, 0, VW, gY, 0xFFA78BFA, 0xFFFDE68A);
          cloud(c, wrapX(gt * 18, VW + 300, 150), hb + 50, 1f, 0xCCFFFFFF);
          lg(c, 0, gY - 20, VW, VH, 0xFF4ADE80, 0xFF15803D);
          float mx = VW / 2f;
          int st1 = 0xFFE2E8F0, rf = 0xFFDC2626;
          rr(c, mx - 150, gY - 430, mx + 150, gY, 4, st1);
          for (int sd = -1; sd <= 1; sd += 2) {
            float tx = mx + sd * 230;
            rr(c, tx - 55, gY - 470, tx + 55, gY, 4, 0xFFCBD5E1);
            tri(c, tx - 75, gY - 470, tx + 75, gY - 470, tx, gY - 640, rf);
            rr(c, tx - 12, gY - 360, tx + 12, gY - 290, 12, 0xFF1E3A8A);
          }
          tri(c, mx - 175, gY - 430, mx + 175, gY - 430, mx, gY - 620, rf);
          line(c, mx, gY - 620, mx, gY - 700, 6, 0xFF475569);
          for (int i = 0; i <= 10; i++) { float w = (float) Math.sin(gt * 5 - i * 0.6f) * 5f; rr(c, mx + i * 5, gY - 700 + w, mx + i * 5 + 6, gY - 664 + w, 0, 0xFFFBBF24); }
          rr(c, mx - 60, gY - 200, mx + 60, gY, 60, 0xFF78350F);
          rr(c, mx - 18, gY - 340, mx + 18, gY - 270, 18, 0xFF1E3A8A);
          for (int i = 0; i < 6; i++) rr(c, mx - 150 + i * 56, gY - 450, mx - 126 + i * 56, gY - 428, 2, st1);
          break;
        }
        case "salju": {
          lg(c, 0, 0, VW, gY, 0xFF94A3B8, 0xFFE2E8F0);
          for (int i = 0; i < 2; i++) cloud(c, wrapX(i * 520 + gt * 14, VW + 300, 150), hb + 40 + i * 80, 1.2f, 0xCCF8FAFC);
          tri(c, -60, gY, VW * 0.3f, gY - 330, VW * 0.65f, gY, 0xFFCBD5E1);
          tri(c, VW * 0.4f, gY, VW * 0.75f, gY - 280, VW * 1.15f, gY, 0xFFB6C2D1);
          lg(c, 0, gY - 30, VW, VH, 0xFFFFFFFF, 0xFFE0F2FE);
          for (int i = 0; i < 6; i++) pinus(c, i * VW / 5f + 30, gY + 5 + (i % 2) * 18, 190 + (i * 29) % 60, 0xFF166534, 0xFFFFFFFF);
          float sx = VW * 0.14f;
          dot(c, sx, gY - 40, 62, 0xFFFFFFFF); dot(c, sx, gY - 120, 46, 0xFFFFFFFF);
          dot(c, sx - 14, gY - 128, 5, 0xFF0F172A); dot(c, sx + 14, gY - 128, 5, 0xFF0F172A);
          tri(c, sx, gY - 118, sx + 34, gY - 112, sx, gY - 108, 0xFFF97316);
          for (int i = 0; i < 60; i++) {
            float x = (i * 97.3f + (float) Math.sin(gt + i) * 24f) % VW, y = fmod(i * 61f + gt * (60 + (i % 5) * 25), gY + 120f) - 40f;
            dot(c, x < 0 ? x + VW : x, y, 3 + (i % 3) * 2, 0xEEFFFFFF);
          }
          break;
        }
        case "hujan": {
          float fl = fmod(gt, 7f) < 0.12f ? 0.5f : 0f;
          lg(c, 0, 0, VW, gY, 0xFF334155, 0xFF64748B);
          for (int i = 0; i < 3; i++) cloud(c, wrapX(i * 420 + gt * 30, VW + 400, 200), hb + 20 + i * 50, 1.5f, 0xFF1E293B);
          lg(c, 0, gY - 15, VW, VH, 0xFF1E3A8A, 0xFF0F172A);
          for (int i = 0; i < 5; i++) { float x = i * VW / 4f; rr(c, x - 12, gY - 230, x + 12, gY, 4, 0xFF0F172A); dot(c, x, gY - 250, 90, 0xFF14532D); }
          for (int i = 0; i < 70; i++) {
            float x = (i * 83.7f + gt * 40) % (VW + 100) - 20, y = fmod(i * 47f + gt * 900f, gY + 60f);
            line(c, x, y, x - 10, y + 36, 4, 0x88BAE6FD);
          }
          for (int k = 0; k < 4; k++) { float q = frac(gt * 1.2f + k * 0.25f); ring(c, 150 + k * 260, gY + 50 + (k % 2) * 30, 10 + q * 50, 3, ((int) ((1f - q) * 140) << 24) | 0xBAE6FD); }
          if (fl > 0f) { p.setStyle(Paint.Style.FILL); p.setColor(((int) (fl * 255) << 24) | 0xFFFFFF); c.drawRect(0, 0, VW, VH, p); }
          break;
        }
        case "hutan_tinggi": {
          lg(c, 0, 0, VW, VH, 0xFF14532D, 0xFF052E16);
          for (int i = 0; i < 5; i++) {
            float x = VW * (0.08f + i * 0.2f) + (float) Math.sin(gt * 0.4f + i) * 30f;
            poli(c, x, 0, x + 80, 0, x - 60, gY, x - 220, gY, 0x1FFDE68A);
          }
          for (int i = 0; i < 8; i++) { float x = VW * (i + 0.5f) / 8f, w = 36 + (i * 13) % 18; rr(c, x - w / 2, 0, x + w / 2, gY, 0, 0xFF1F3D2B); }
          for (int i = 0; i < 5; i++) {
            float x = VW * (i * 0.21f + 0.06f), w = 70 + (i * 29) % 40;
            rr(c, x - w / 2, -10, x + w / 2, gY + 8, 10, i % 2 == 0 ? 0xFF5B3A1E : 0xFF4A2F18);
            for (int k = 0; k < 5; k++) line(c, x - w / 2 + 10 + k * (w - 20) / 4f, 10, x - w / 2 + 14 + k * (w - 20) / 4f, gY - 10, 3, 0x33000000);
            tri(c, x - w, gY + 8, x - w / 2, gY - 70, x - w / 2, gY + 8, i % 2 == 0 ? 0xFF5B3A1E : 0xFF4A2F18);
            tri(c, x + w, gY + 8, x + w / 2, gY - 70, x + w / 2, gY + 8, i % 2 == 0 ? 0xFF5B3A1E : 0xFF4A2F18);
          }
          for (int i = 0; i < 9; i++) dot(c, VW * i / 8f + (float) Math.sin(gt * 0.8f + i) * 12f, 0, 120, 0xFF166534);
          lg(c, 0, gY - 20, VW, VH, 0xFF166534, 0xFF052E16);
          for (int i = 0; i < 14; i++) {
            float x = (i * 83f) % VW, dir = (i % 2 == 0) ? 1 : -1, sw = (float) Math.sin(gt * 1.5f + i) * 6f;
            for (int k = 0; k < 4; k++) kurva(c, x, gY + 6 + (i % 3) * 20, x + dir * (30 + k * 24) + sw, gY - 50 - k * 6, x + dir * (70 + k * 30), gY - 6 + k * 8, 6, 0xFF22C55E);
          }
          oval(c, VW / 2f + (float) Math.sin(gt * 0.3f) * 60f, gY - 20, VW * 0.5f, 46, 0x22FFFFFF);
          for (int i = 0; i < 16; i++) dot(c, (i * 71f + gt * 12f) % VW, gY - 40 - ((i * 53) % 300) + (float) Math.sin(gt + i) * 16f, 3, 0x88FDE68A);
          break;
        }
        case "hutan_lebat": {
          lg(c, 0, 0, VW, gY, 0xFF166534, 0xFF14532D);
          for (int i = 0; i < 7; i++) bgTree(c, VW * i / 6f + 20, gY - 60, 300, gt, i, false);
          p.setStyle(Paint.Style.FILL); p.setColor(0x66064E3B); c.drawRect(0, 0, VW, gY, p);
          for (int i = 0; i < 5; i++) bgTree(c, VW * (i + 0.5f) / 5f, gY - 20, 360, gt, i + 3, false);
          for (int i = 0; i < 8; i++) {
            float x = VW * i / 7f + 30, sw = (float) Math.sin(gt * 0.9f + i) * 20f;
            kurva(c, x, 0, x + sw, gY * 0.4f, x + 10 + sw * 0.5f, gY * 0.72f, 6, 0xFF365314);
          }
          lg(c, 0, gY - 10, VW, VH, 0xFF14532D, 0xFF052E16);
          for (int i = 0; i < 10; i++) dot(c, VW * i / 9f + (float) Math.sin(gt + i) * 4f, gY + 8 + (i % 3) * 14, 70 + (i * 17) % 30, i % 2 == 0 ? 0xFF15803D : 0xFF166534);
          for (int i = 0; i < 14; i++) {
            float a = 0.5f + 0.5f * (float) Math.sin(gt * 2f + i);
            float fx = (i * 97f + (float) Math.sin(gt * 0.6f + i) * 40f) % VW, fy = gY - 60 - (i * 61) % 260;
            dot(c, fx, fy, 14, ((int) (a * 60) << 24) | 0xFDE047);
            dot(c, fx, fy, 4, ((int) (120 + a * 135) << 24) | 0xFDE047);
          }
          oval(c, VW / 2f, gY - 30, VW * 0.55f, 40, 0x2AFFFFFF);
          break;
        }
        case "hutan_hujan": {
          lg(c, 0, 0, VW, gY, 0xFF475569, 0xFF64748B);
          for (int i = 0; i < 7; i++) bgTree(c, VW * i / 6f + 20, gY - 50, 280, gt, i, false);
          p.setStyle(Paint.Style.FILL); p.setColor(0x88334155); c.drawRect(0, 0, VW, gY, p);
          for (int i = 0; i < 6; i++) {
            float x = VW * (i + 0.5f) / 6f, sw = (float) Math.sin(gt * 1.2f + i) * 5f;
            c.save(); c.translate(x, gY + 10); c.rotate((i % 2 == 0 ? -18 : 18) + sw);
            oval(c, 0, -120, 46, 130, i % 2 == 0 ? 0xFF15803D : 0xFF166534);
            line(c, 0, 0, 0, -240, 4, 0xFF14532D);
            c.restore();
          }
          lg(c, 0, gY - 10, VW, VH, 0xFF14532D, 0xFF022C22);
          oval(c, VW / 2f, gY - 20, VW * 0.6f, 50, 0x33E2E8F0);
          for (int i = 0; i < 80; i++) {
            float x = (i * 61.3f + gt * 60f) % VW, y = fmod(i * 53f + gt * 1000f, gY + 80f);
            line(c, x, y, x - 8, y + 34, 3, 0x77BAE6FD);
          }
          for (int k = 0; k < 5; k++) { float q = frac(gt * 1.3f + k * 0.2f); ring(c, 120 + k * 210, gY + 40 + (k % 2) * 36, 8 + q * 46, 3, ((int) ((1f - q) * 150) << 24) | 0xBAE6FD); }
          break;
        }
        case "sawah": {
          lg(c, 0, 0, VW, gY - 150, 0xFF38BDF8, 0xFFFEF9C3);
          cloud(c, wrapX(gt * 18, VW + 300, 150), hb + 50, 1f, 0xCCFFFFFF);
          tri(c, VW * 0.05f, gY - 150, VW * 0.32f, gY - 430, VW * 0.62f, gY - 150, 0xFF6B8E8A);
          tri(c, VW * 0.45f, gY - 150, VW * 0.75f, gY - 360, VW * 0.98f, gY - 150, 0xFF557570);
          lg(c, 0, gY - 160, VW, VH, 0xFF84CC16, 0xFF3F6212);
          for (int k = 0; k < 6; k++) { float y = gY - 140 + k * 40; rr(c, 0, y, VW, y + 26, 0, k % 2 == 0 ? 0xFF65A30D : 0xFF84CC16); rr(c, 0, y + 26, VW, y + 31, 0, 0x66BAE6FD); }
          for (int i = 0; i < 28; i++) { float x = (i * 89f) % VW, y = gY - 120 + (i * 41) % 140; line(c, x, y, x - 6 + (float) Math.sin(gt * 2 + i) * 5f, y - 22, 3, 0xFFA3E635); }
          float hx = VW * 0.68f;
          rr(c, hx, gY - 215, hx + 110, gY - 135, 4, 0xFF92400E);
          tri(c, hx - 20, gY - 215, hx + 130, gY - 215, hx + 55, gY - 285, 0xFFFDE68A);
          line(c, VW * 0.15f, gY + 10, VW * 0.15f + 20, gY - 230, 16, 0xFF92400E);
          for (int k = 0; k < 6; k++) { float a = -150 + k * 60 + (float) Math.sin(gt * 1.2f) * 5f; kurva(c, VW * 0.15f + 20, gY - 230, VW * 0.15f + 20 + (float) Math.cos(Math.toRadians(a)) * 70, gY - 270, VW * 0.15f + 20 + (float) Math.cos(Math.toRadians(a)) * 130, gY - 200 + (float) Math.sin(Math.toRadians(a)) * 50, 12, 0xFF16A34A); }
          for (int i = 0; i < 3; i++) { float bx = wrapX(gt * 80 + i * 300, VW + 200, 100), by = hb + 120 + i * 40; kurva(c, bx - 20, by, bx - 10, by - 12 - (float) Math.sin(gt * 8 + i) * 6f, bx, by, 4, 0xFF334155); kurva(c, bx, by, bx + 10, by - 12 - (float) Math.sin(gt * 8 + i) * 6f, bx + 20, by, 4, 0xFF334155); }
          break;
        }
        case "danau": {
          lg(c, 0, 0, VW, gY - 200, 0xFF38BDF8, 0xFFFEF3C7);
          dot(c, VW * 0.7f, hb + 110, 70, 0xFFFDE047);
          tri(c, VW * 0.05f, gY - 200, VW * 0.3f, gY - 440, VW * 0.6f, gY - 200, 0xFF64748B);
          tri(c, VW * 0.4f, gY - 200, VW * 0.72f, gY - 380, VW * 0.98f, gY - 200, 0xFF475569);
          lg(c, 0, gY - 205, VW, gY - 20, 0xFF0EA5E9, 0xFF0369A1);
          for (int k = 0; k < 6; k++) rr(c, VW * 0.7f - 40 + (float) Math.sin(gt * 2 + k) * 8f, gY - 190 + k * 28, VW * 0.7f + 40 + (float) Math.sin(gt * 2 + k) * 8f, gY - 182 + k * 28, 4, 0x55FDE047);
          for (int i = 0; i < 18; i++) { float x = (i * 77f) % VW, y = gY - 190 + (i * 29) % 160; kurva(c, x - 30, y, x, y - 6 + (float) Math.sin(gt * 2 + i) * 4f, x + 30, y, 4, 0x55FFFFFF); }
          float bx = wrapX(gt * 30, VW + 300, 150), by = gY - 100 + (float) Math.sin(gt * 2f) * 6f;
          poli(c, bx - 80, by, bx + 80, by, bx + 55, by + 36, bx - 55, by + 36, 0xFF92400E);
          line(c, bx, by, bx, by - 110, 6, 0xFF475569);
          tri(c, bx + 6, by - 106, bx + 6, by - 12, bx + 80, by - 12, 0xFFFFFFFF);
          lg(c, 0, gY - 20, VW, VH, 0xFF84CC16, 0xFF3F6212);
          for (int i = 0; i < 12; i++) { float x = (i * 97f) % VW; line(c, x, gY + 20, x + (float) Math.sin(gt * 1.5f + i) * 8f, gY - 50, 5, 0xFF4D7C0F); }
          break;
        }
        case "gua": {
          lg(c, 0, 0, VW, VH, 0xFF1C1917, 0xFF292524);
          for (int i = 0; i < 10; i++) { float x = VW * i / 9f, h = 100 + (i * 53) % 160; tri(c, x - 32, 0, x + 32, 0, x, h, 0xFF44403C); }
          lg(c, 0, gY - 20, VW, VH, 0xFF57534E, 0xFF292524);
          for (int i = 0; i < 7; i++) { float x = VW * (i + 0.5f) / 7f, h = 70 + (i * 41) % 110; tri(c, x - 36, gY - 8, x + 36, gY - 8, x, gY - 8 - h, 0xFF44403C); }
          for (int i = 0; i < 5; i++) {
            float x = VW * (0.1f + i * 0.2f), y = gY - 4 - (i * 37) % 40, a = 0.6f + 0.4f * (float) Math.sin(gt * 2 + i);
            dot(c, x, y - 30, 50, ((int) (a * 50) << 24) | 0x22D3EE);
            tri(c, x - 14, y, x + 14, y, x, y - 70 - (i * 13) % 30, 0xFF22D3EE);
          }
          float tx = VW * 0.5f, fl = 1f + (float) Math.sin(gt * 12f) * 0.15f;
          dot(c, tx, gY - 150, 300 * fl, 0x14FDBA74); dot(c, tx, gY - 150, 190 * fl, 0x1CFDBA74);
          rr(c, tx - 7, gY - 140, tx + 7, gY, 3, 0xFF78350F);
          oval(c, tx, gY - 165, 16 * fl, 30 * fl, 0xFFF97316); oval(c, tx, gY - 160, 8, 18 * fl, 0xFFFDE047);
          float q = frac(gt * 0.8f);
          dot(c, VW * 0.25f, 120 + q * (gY - 140), 5, 0xAA7DD3FC);
          break;
        }
        case "bandara": {
          lg(c, 0, 0, VW, gY, 0xFF38BDF8, 0xFFE0F2FE);
          dot(c, VW * 0.82f, hb + 90, 55, 0xFFFDE047);
          rr(c, 0, gY - 270, VW * 0.5f, gY - 40, 6, 0xFFE2E8F0);
          for (int i = 0; i < 6; i++) rr(c, 20 + i * VW * 0.08f, gY - 240, 20 + i * VW * 0.08f + 60, gY - 120, 4, 0xFF7DD3FC);
          rr(c, VW * 0.6f, gY - 430, VW * 0.65f, gY - 40, 4, 0xFFCBD5E1);
          rr(c, VW * 0.575f, gY - 490, VW * 0.675f, gY - 430, 14, 0xFF38BDF8);
          lg(c, 0, gY - 40, VW, VH, 0xFF475569, 0xFF334155);
          for (int i = 0; i < 9; i++) { float x = wrapX(i * 170 - gt * 140, VW + 170, 90); rr(c, x, gY + 50, x + 90, gY + 60, 5, 0xFFFFFFFF); }
          float px = wrapX(gt * 90, VW + 500, 250), py = hb + 130 + (float) Math.sin(gt) * 6f;
          tri(c, px - 100, py - 8, px - 150, py - 70, px - 60, py - 6, 0xFFEF4444);
          oval(c, px, py, 120, 26, 0xFFFFFFFF); dot(c, px + 108, py + 2, 22, 0xFFFFFFFF);
          tri(c, px - 10, py + 6, px - 60, py + 70, px + 20, py + 6, 0xFFCBD5E1);
          for (int i = 0; i < 5; i++) dot(c, px - 50 + i * 26, py - 4, 6, 0xFF38BDF8);
          break;
        }
        case "stasiun": {
          lg(c, 0, 0, VW, gY, 0xFF7DD3FC, 0xFFE0F2FE);
          cloud(c, wrapX(gt * 16, VW + 300, 150), hb + 60, 1f, 0xCCFFFFFF);
          for (int i = 0; i < 3; i++) {
            float x = wrapX(i * 330 + gt * 40, VW + 330, 30);
            rr(c, x, gY - 260, x + 300, gY - 90, 22, i % 2 == 0 ? 0xFF1D4ED8 : 0xFF2563EB);
            rr(c, x, gY - 190, x + 300, gY - 175, 0, 0xFFFBBF24);
            for (int k = 0; k < 3; k++) rr(c, x + 24 + k * 90, gY - 238, x + 90 + k * 90, gY - 205, 8, 0xFFBAE6FD);
          }
          lg(c, 0, gY - 90, VW, gY - 30, 0xFF57534E, 0xFF44403C);
          for (int i = 0; i < 40; i++) line(c, (i * 27f) % VW, gY - 90, (i * 27f) % VW, gY - 40, 3, 0x44000000);
          rr(c, 0, gY - 30, VW, VH, 0, 0xFF9CA3AF);
          rr(c, 0, gY - 30, VW, gY - 14, 0, 0xFFFBBF24);
          rr(c, 0, gY - 440, VW, gY - 400, 0, 0xFF475569);
          for (int i = 0; i < 4; i++) rr(c, VW * (i + 0.5f) / 4f - 12, gY - 400, VW * (i + 0.5f) / 4f + 12, gY - 30, 3, 0xFF64748B);
          wallClock(c, VW * 0.5f, gY - 350, 36, gt);
          break;
        }
        case "kantor": {
          interior(c, VW, VH, gY, 0xFFE2E8F0, 0xFFCBD5E1, 0xFF94A3B8, 0xFF64748B);
          for (int i = 0; i < 2; i++) windowAt(c, VW * (0.12f + i * 0.5f), gY - 380, VW * 0.26f, 220, 0xFF94A3B8, gt);
          wallClock(c, VW * 0.5f, gY - 340, 40, gt);
          for (int i = 0; i < 2; i++) {
            float x = VW * (0.06f + i * 0.5f);
            rr(c, x, gY - 90, x + 340, gY - 70, 6, 0xFF92400E); rr(c, x + 20, gY - 70, x + 40, gY + 20, 0, 0xFF78350F); rr(c, x + 300, gY - 70, x + 320, gY + 20, 0, 0xFF78350F);
            rr(c, x + 120, gY - 200, x + 250, gY - 110, 8, 0xFF1F2937); rr(c, x + 128, gY - 192, x + 242, gY - 118, 4, 0xFF38BDF8);
            rr(c, x + 180, gY - 110, x + 190, gY - 90, 0, 0xFF475569);
          }
          rr(c, VW * 0.46f, gY - 90, VW * 0.54f, gY - 20, 8, 0xFF9A3412); oval(c, VW * 0.5f, gY - 130, 50, 52, 0xFF16A34A);
          break;
        }
        case "restoran": {
          interior(c, VW, VH, gY, 0xFFFDE68A, 0xFFFCD34D, 0xFF92400E, 0xFF78350F);
          for (int i = 0; i < 4; i++) {
            float x = VW * (i + 0.5f) / 4f, sw = (float) Math.sin(gt * 1.5f + i) * 3f;
            line(c, x, 0, x + sw, gY - 330, 4, 0xFF57534E);
            oval(c, x + sw, gY - 320, 54, 34, 0xFFDC2626); dot(c, x + sw, gY - 290, 26, 0x66FDE047);
          }
          for (int i = 0; i < 3; i++) {
            float x = VW * (i + 0.5f) / 3f;
            oval(c, x, gY - 40, 120, 26, 0xFFFFFFFF); rr(c, x - 10, gY - 40, x + 10, gY + 50, 0, 0xFF78350F);
            dot(c, x - 40, gY - 56, 24, 0xFFFEF3C7); dot(c, x + 40, gY - 56, 24, 0xFFFEF3C7);
            float st = frac(gt * 0.6f + i * 0.3f); kurva(c, x, gY - 80, x + 14, gY - 110 - st * 40, x, gY - 140 - st * 40, 6, ((int) ((1f - st) * 150) << 24) | 0xFFFFFF);
          }
          break;
        }
        case "toko": {
          interior(c, VW, VH, gY, 0xFFF1F5F9, 0xFFE2E8F0, 0xFFCBD5E1, 0xFF94A3B8);
          rr(c, VW * 0.1f, hb + 20, VW * 0.9f, hb + 110, 16, 0xFFEF4444);
          for (int row = 0; row < 3; row++) {
            float y = gY - 330 + row * 100;
            rr(c, 20, y + 60, VW - 20, y + 72, 0, 0xFF64748B);
            for (int i = 0; i < 16; i++) rr(c, 40 + i * VW / 16.5f, y + 14, 40 + i * VW / 16.5f + 40, y + 60, 6, new int[]{0xFFF59E0B, 0xFF22C55E, 0xFF3B82F6, 0xFFEC4899, 0xFFEF4444}[(i + row) % 5]);
          }
          rr(c, VW * 0.6f, gY - 90, VW * 0.95f, gY + 30, 10, 0xFF92400E); rr(c, VW * 0.66f, gY - 150, VW * 0.76f, gY - 90, 6, 0xFF1F2937);
          break;
        }
        case "laboratorium": {
          interior(c, VW, VH, gY, 0xFFE0F2FE, 0xFFBAE6FD, 0xFFCBD5E1, 0xFF94A3B8);
          rr(c, 0, gY - 100, VW, gY - 70, 0, 0xFF334155);
          for (int i = 0; i < 4; i++) {
            float x = VW * (i + 0.5f) / 4f; int col = new int[]{0xFF22C55E, 0xFFEF4444, 0xFF3B82F6, 0xFFA855F7}[i];
            tri(c, x - 40, gY - 100, x + 40, gY - 100, x, gY - 210, 0x88FFFFFF);
            tri(c, x - 36, gY - 100, x + 36, gY - 100, x, gY - 170, col);
            rr(c, x - 10, gY - 250, x + 10, gY - 205, 0, 0x88FFFFFF);
            float q = frac(gt * 0.7f + i * 0.25f); dot(c, x + (float) Math.sin(gt * 3 + i) * 8f, gY - 160 - q * 60, 5, ((int) ((1f - q) * 200) << 24) | 0xFFFFFF);
          }
          for (int r_ = 0; r_ < 2; r_++) rr(c, 40, gY - 420 + r_ * 90, VW - 40, gY - 410 + r_ * 90, 0, 0xFF94A3B8);
          for (int i = 0; i < 10; i++) rr(c, 50 + i * VW / 10.4f, gY - 470 + (i % 2) * 90, 50 + i * VW / 10.4f + 36, gY - 412 + (i % 2) * 90, 6, new int[]{0xFF0EA5E9, 0xFFF59E0B, 0xFF22C55E}[i % 3]);
          break;
        }
        case "kolam_renang": {
          lg(c, 0, 0, VW, gY - 150, 0xFF38BDF8, 0xFFFEF9C3);
          dot(c, VW * 0.8f, hb + 90, 60, 0xFFFDE047);
          rr(c, 0, gY - 330, VW * 0.4f, gY - 150, 6, 0xFFFDE68A);
          for (int i = 0; i < 3; i++) rr(c, VW * 0.06f + i * VW * 0.11f, gY - 290, VW * 0.06f + i * VW * 0.11f + 60, gY - 200, 4, 0xFF7DD3FC);
          lg(c, 0, gY - 160, VW, gY - 20, 0xFF22D3EE, 0xFF0891B2);
          for (int k = 0; k < 4; k++) { float y = gY - 140 + k * 34; for (int i = 0; i < 14; i++) { float x = i * VW / 13f; dot(c, x, y, 7, 0xFFFFFFFF); } }
          for (int i = 0; i < 20; i++) { float x = (i * 63f) % VW, y = gY - 150 + (i * 31) % 120; kurva(c, x - 26, y, x, y - 6 + (float) Math.sin(gt * 2.5f + i) * 5f, x + 26, y, 4, 0x77FFFFFF); }
          rr(c, 0, gY - 24, VW, VH, 0, 0xFFF1F5F9);
          for (int i = 0; i < 20; i++) line(c, i * VW / 19f, gY - 24, i * VW / 19f, VH, 3, 0x22000000);
          float rx = VW * 0.6f + (float) Math.sin(gt * 1.2f) * 30f;
          ring(c, rx, gY - 80, 40, 18, 0xFFEF4444); ring(c, rx, gY - 80, 40, 6, 0xFFFFFFFF);
          break;
        }
        case "lapangan": {
          lg(c, 0, 0, VW, gY - 130, 0xFF60A5FA, 0xFFE0F2FE);
          rr(c, 0, gY - 330, VW, gY - 130, 0, 0xFF475569);
          for (int row = 0; row < 3; row++) for (int i = 0; i < 26; i++) {
            float bob = Math.max(0f, (float) Math.sin(gt * 4f + i * 1.3f + row)) * 6f;
            dot(c, 20 + i * VW / 25f, gY - 300 + row * 52 - bob, 14, new int[]{0xFFEF4444, 0xFFFACC15, 0xFF3B82F6, 0xFFFFFFFF}[(i * 3 + row) % 4]);
          }
          for (int i = 0; i < 2; i++) { float x = VW * (0.15f + i * 0.7f); line(c, x, gY - 130, x, gY - 520, 10, 0xFF94A3B8); rr(c, x - 50, gY - 560, x + 50, gY - 510, 6, 0xFFFDE047); }
          for (int k = 0; k < 8; k++) rr(c, k * VW / 8f, gY - 130, (k + 1) * VW / 8f, VH, 0, k % 2 == 0 ? 0xFF22C55E : 0xFF16A34A);
          rr(c, 0, gY - 6, VW, gY + 6, 0, 0xFFFFFFFF);
          ring(c, VW / 2f, gY + 70, 80, 6, 0xFFFFFFFF);
          rr(c, VW * 0.82f, gY - 190, VW * 0.84f, gY - 20, 0, 0xFFFFFFFF); rr(c, VW * 0.82f, gY - 190, VW * 0.97f, gY - 176, 0, 0xFFFFFFFF); rr(c, VW * 0.95f, gY - 190, VW * 0.97f, gY - 20, 0, 0xFFFFFFFF);
          break;
        }
        case "panggung": {
          lg(c, 0, 0, VW, VH, 0xFF1E1B4B, 0xFF0F172A);
          for (int i = 0; i < 5; i++) {
            float x = VW * (i + 0.5f) / 5f, sw = (float) Math.sin(gt * 1.5f + i * 1.7f) * 140f;
            int col = new int[]{0x33F472B6, 0x3338BDF8, 0x33FDE047, 0x3334D399, 0x33A78BFA}[i];
            poli(c, x - 10, 0, x + 10, 0, x + sw + 90, gY, x + sw - 90, gY, col);
          }
          rr(c, 0, gY - 30, VW, gY + 40, 0, 0xFF78350F);
          rr(c, 0, gY - 330, 70, gY - 30, 0, 0xFF7F1D1D); rr(c, VW - 70, gY - 330, VW, gY - 30, 0, 0xFF7F1D1D);
          for (int i = 0; i < 2; i++) { float x = i == 0 ? 90 : VW - 190; rr(c, x, gY - 190, x + 100, gY - 30, 8, 0xFF1F2937); dot(c, x + 50, gY - 120, 34, 0xFF374151); }
          for (int i = 0; i < 16; i++) { float x = i * VW / 15f, bob = Math.abs((float) Math.sin(gt * 4f + i)) * 14f; dot(c, x, VH - 40 - bob, 44, 0xFF0F172A); }
          for (int i = 0; i < 24; i++) dot(c, (i * 47f) % VW, 40 + (i * 29) % 160, 4, ((int) ((0.5f + 0.5f * (float) Math.sin(gt * 3 + i)) * 200) << 24) | 0xFFFFFF);
          break;
        }
        case "kebun_binatang": {
          lg(c, 0, 0, VW, gY, 0xFF60A5FA, 0xFFE0F2FE);
          cloud(c, wrapX(gt * 16, VW + 300, 150), hb + 60, 1f, 0xCCFFFFFF);
          lg(c, 0, gY - 20, VW, VH, 0xFF4ADE80, 0xFF15803D);
          bgTree(c, VW * 0.9f, gY, 260, gt, 3, false);
          float gx = VW * 0.3f, sw = (float) Math.sin(gt * 1.2f) * 12f;
          line(c, gx, gY - 40, gx + 40 + sw, gY - 330, 34, 0xFFF59E0B); oval(c, gx + 56 + sw, gY - 340, 44, 26, 0xFFF59E0B);
          oval(c, gx - 20, gY - 90, 100, 56, 0xFFF59E0B); for (int i = 0; i < 4; i++) rr(c, gx - 90 + i * 40, gY - 60, gx - 76 + i * 40, gY + 6, 0, 0xFFD97706);
          for (int i = 0; i < 6; i++) dot(c, gx - 70 + i * 24, gY - 100 + (i % 2) * 20, 12, 0xFF92400E);
          float ex = VW * 0.62f;
          oval(c, ex, gY - 100, 110, 80, 0xFF94A3B8); dot(c, ex + 110, gY - 130, 52, 0xFF94A3B8);
          line(c, ex + 150, gY - 120, ex + 150 + (float) Math.sin(gt * 2f) * 14f, gY - 20, 18, 0xFF94A3B8);
          oval(c, ex + 90, gY - 140, 34, 48, 0xFFCBD5E1);
          for (int i = 0; i < 4; i++) rr(c, ex - 70 + i * 50, gY - 40, ex - 40 + i * 50, gY + 6, 0, 0xFF64748B);
          for (int i = 0; i < 16; i++) { float x = i * VW / 15f; rr(c, x - 4, gY - 70, x + 4, gY + 30, 0, 0xFF78350F); }
          rr(c, 0, gY - 55, VW, gY - 45, 0, 0xFF78350F); rr(c, 0, gY - 15, VW, gY - 5, 0, 0xFF78350F);
          break;
        }
        case "ibadah": {
          lg(c, 0, 0, VW, gY, 0xFF38BDF8, 0xFFFEF3C7);
          dot(c, VW * 0.15f, hb + 90, 50, 0xFFFDE047);
          float mx = VW * 0.45f;
          rr(c, mx - 230, gY - 240, mx + 230, gY, 6, 0xFFF8FAFC);
          path.reset(); path.addCircle(mx, gY - 240, 150, Path.Direction.CW);
          p.setStyle(Paint.Style.FILL); p.setColor(0xFF16A34A); c.drawPath(path, p);
          rr(c, mx - 230, gY - 245, mx + 230, gY - 235, 0, 0xFFF8FAFC);
          rr(c, mx - 8, gY - 440, mx + 8, gY - 380, 0, 0xFFFBBF24);
          busur(c, mx - 18, gY - 470, mx + 12, gY - 440, 60, 240, 5, 0xFFFBBF24);
          for (int sd = -1; sd <= 1; sd += 2) {
            float tx = mx + sd * 300;
            rr(c, tx - 28, gY - 480, tx + 28, gY, 4, 0xFFF1F5F9);
            tri(c, tx - 36, gY - 480, tx + 36, gY - 480, tx, gY - 570, 0xFF16A34A);
            rr(c, tx - 8, gY - 400, tx + 8, gY - 350, 8, 0xFF1E3A8A);
          }
          for (int i = 0; i < 3; i++) rr(c, mx - 150 + i * 105, gY - 150, mx - 80 + i * 105, gY, 35, 0xFF1E3A8A);
          lg(c, 0, gY, VW, VH, 0xFFE7E5E4, 0xFFD6D3D1);
          for (int i = 0; i < 3; i++) { float bx = wrapX(gt * 70 + i * 360, VW + 200, 100), by = hb + 130 + i * 50; kurva(c, bx - 18, by, bx - 8, by - 12 - (float) Math.sin(gt * 8 + i) * 6f, bx, by, 4, 0xFFFFFFFF); kurva(c, bx, by, bx + 8, by - 12 - (float) Math.sin(gt * 8 + i) * 6f, bx + 18, by, 4, 0xFFFFFFFF); }
          break;
        }
        case "bawah_laut": {
          lg(c, 0, 0, VW, VH, 0xFF0EA5E9, 0xFF082F49);
          for (int i = 0; i < 5; i++) { float x = VW * (i + 0.3f) / 5f + (float) Math.sin(gt * 0.5f + i) * 30f; poli(c, x, 0, x + 50, 0, x - 20, gY, x - 120, gY, 0x1FFFFFFF); }
          lg(c, 0, gY - 10, VW, VH, 0xFFFDE68A, 0xFFB45309);
          int[] cc = {0xFFFB7185, 0xFFF97316, 0xFFA855F7, 0xFFFACC15};
          for (int i = 0; i < 9; i++) {
            float x = VW * (i + 0.5f) / 9f, sw = (float) Math.sin(gt * 1.5f + i) * 6f;
            for (int k = 0; k < 3; k++) kurva(c, x, gY + 6, x + (k - 1) * 40 + sw, gY - 50, x + (k - 1) * 60 + sw, gY - 100 - (i * 17) % 60, 10, cc[i % 4]);
            kurva(c, x + 30, gY + 20, x + 20 + sw * 2, gY - 80, x + 34 + sw * 3, gY - 190, 8, 0xFF16A34A);
          }
          for (int i = 0; i < 6; i++) {
            float fx = wrapX(i * 260 + gt * (50 + i * 12) * (i % 2 == 0 ? 1 : -1), VW + 200, 100), fy = hb + 100 + (i * 83) % (gY - hb - 200);
            float dir = i % 2 == 0 ? 1 : -1;
            oval(c, fx, fy, 38, 20, cc[i % 4]); tri(c, fx - dir * 30, fy, fx - dir * 62, fy - 20, fx - dir * 62, fy + 20, cc[i % 4]); dot(c, fx + dir * 20, fy - 4, 4, 0xFF0F172A);
          }
          for (int i = 0; i < 20; i++) { float q = frac(gt * 0.3f + i * 0.13f); dot(c, (i * 83f) % VW + (float) Math.sin(gt * 2 + i) * 10f, gY - q * gY, 4 + (i % 3) * 3, 0x66FFFFFF); }
          break;
        }
        case "air_terjun": {
          lg(c, 0, 0, VW, gY, 0xFF38BDF8, 0xFFE0F2FE);
          rr(c, 0, hb + 40, VW, gY - 60, 0, 0xFF57534E);
          for (int i = 0; i < 6; i++) rr(c, i * VW / 6f, hb + 40, i * VW / 6f + 30, gY - 60, 0, 0x22000000);
          for (int i = 0; i < 9; i++) dot(c, VW * i / 8f, hb + 40, 80, 0xFF16A34A);
          float wx = VW * 0.5f;
          rr(c, wx - 110, hb + 40, wx + 110, gY - 60, 0, 0xFFF1F5F9);
          for (int i = 0; i < 12; i++) { float x = wx - 100 + i * 17, y = hb + 40 + fmod(gt * 420f + i * 97f, gY - hb - 100); line(c, x, y, x, y + 70, 6, 0xAAFFFFFF); }
          for (int i = 0; i < 4; i++) oval(c, wx + (float) Math.sin(gt + i * 1.6f) * 60f, gY - 60, 130 + i * 20, 40, 0x44FFFFFF);
          busur(c, wx - 380, gY - 460, wx + 380, gY + 100, 200, 140, 14, 0x55F87171); busur(c, wx - 350, gY - 430, wx + 350, gY + 70, 200, 140, 14, 0x55FACC15);
          lg(c, 0, gY - 50, VW, VH, 0xFF22D3EE, 0xFF0E7490);
          for (int i = 0; i < 5; i++) oval(c, VW * i / 4f, gY + 4 + (i % 2) * 10, 70 + (i * 13) % 30, 36, 0xFF64748B);
          break;
        }
        case "gunung_api": {
          lg(c, 0, 0, VW, gY, 0xFF7F1D1D, 0xFFF97316);
          for (int i = 0; i < 40; i++) { float q = frac(gt * 0.15f + i * 0.0617f); dot(c, (VW * 0.5f + (float) Math.sin(i * 2.1f) * 200f * q + (float) Math.sin(gt + i) * 20f), hb + 260 - q * 300, 14 + q * 40, ((int) ((1f - q) * 120) << 24) | 0x57534E); }
          tri(c, -50, gY, VW * 0.5f, gY - 470, VW * 1.05f, gY, 0xFF44403C);
          poli(c, VW * 0.5f - 80, gY - 450, VW * 0.5f + 80, gY - 450, VW * 0.5f + 44, gY - 400, VW * 0.5f - 44, gY - 400, 0xFFFB923C);
          for (int k = 0; k < 3; k++) kurva(c, VW * 0.5f, gY - 430, VW * 0.5f + (k - 1) * 90, gY - 250, VW * 0.5f + (k - 1) * 200, gY - 20, 12, 0xFFEF4444);
          for (int i = 0; i < 14; i++) { float q = frac(gt * 0.5f + i * 0.071f); dot(c, VW * 0.5f + (float) Math.sin(i * 3.3f) * 120f * q, gY - 440 - q * 240, 4, ((int) ((1f - q) * 255) << 24) | 0xFDE047); }
          lg(c, 0, gY - 20, VW, VH, 0xFF292524, 0xFF1C1917);
          for (int i = 0; i < 6; i++) kurva(c, i * VW / 5f, gY + 20, i * VW / 5f + 60, gY + 6 + (i % 2) * 14, i * VW / 5f + 130, gY + 40, 6, 0xFFF97316);
          break;
        }
        case "rawa": {
          lg(c, 0, 0, VW, gY, 0xFF3F6212, 0xFFBEF264);
          for (int i = 0; i < 8; i++) { float x = VW * (i + 0.5f) / 8f; for (int k = 0; k < 4; k++) line(c, x, gY - 200, x + (k - 1.5f) * 40, gY, 6, 0xFF3F2A14); dot(c, x, gY - 230, 70, 0xFF14532D); }
          oval(c, VW / 2f, gY - 60, VW * 0.6f, 56, 0x44F1F5F9);
          lg(c, 0, gY - 20, VW, VH, 0xFF365314, 0xFF1A2E05);
          for (int i = 0; i < 8; i++) { float x = i * VW / 7.4f + (float) Math.sin(gt * 0.6f + i) * 10f, y = gY + 30 + (i % 3) * 36; oval(c, x, y, 52, 16, 0xFF4D7C0F); dot(c, x + 12, y - 6, 6, 0xFFF9A8D4); }
          float lx = wrapX(gt * 20, VW + 400, 200);
          rr(c, lx - 130, gY + 12, lx + 130, gY + 40, 14, 0xFF4B5320); dot(c, lx + 100, gY + 10, 5, 0xFFFDE047); dot(c, lx + 118, gY + 10, 5, 0xFFFDE047);
          for (int i = 0; i < 10; i++) { float a = 0.5f + 0.5f * (float) Math.sin(gt * 2 + i); dot(c, (i * 101f + (float) Math.sin(gt * 0.5f + i) * 40f) % VW, gY - 40 - (i * 37) % 200, 4, ((int) (a * 255) << 24) | 0xFDE047); }
          break;
        }
        case "savana": {
          lg(c, 0, 0, VW, gY, 0xFFFB923C, 0xFFFEF3C7);
          dot(c, VW * 0.25f, gY - 150, 130, 0x44FDE047); dot(c, VW * 0.25f, gY - 150, 90, 0xFFFDE047);
          lg(c, 0, gY - 30, VW, VH, 0xFFCA8A04, 0xFF854D0E);
          float ax = VW * 0.72f;
          line(c, ax, gY, ax - 10, gY - 190, 20, 0xFF57534E); line(c, ax - 10, gY - 120, ax + 60, gY - 200, 12, 0xFF57534E);
          oval(c, ax, gY - 220, 190, 42, 0xFF3F6212); oval(c, ax + 30, gY - 250, 140, 30, 0xFF4D7C0F);
          for (int i = 0; i < 4; i++) {
            float zx = wrapX(i * 200 + gt * 25, VW + 200, 100), zy = gY + 20 + (i % 2) * 30;
            oval(c, zx, zy, 50, 28, 0xFFF8FAFC); dot(c, zx + 50, zy - 22, 16, 0xFFF8FAFC);
            for (int k = 0; k < 4; k++) line(c, zx - 30 + k * 18, zy - 20, zx - 24 + k * 18, zy + 20, 5, 0xFF0F172A);
            for (int k = 0; k < 4; k++) line(c, zx - 30 + k * 20, zy + 14, zx - 30 + k * 20, zy + 46 + (float) Math.sin(gt * 6 + k) * 3f, 5, 0xFF0F172A);
          }
          for (int i = 0; i < 26; i++) { float x = (i * 73f) % VW; line(c, x, gY + 30 + (i % 4) * 30, x + (float) Math.sin(gt * 2 + i) * 6f, gY - 10 + (i % 4) * 30, 3, 0xFFFACC15); }
          break;
        }
        case "pelabuhan": {
          lg(c, 0, 0, VW, gY - 200, 0xFF38BDF8, 0xFFE0F2FE);
          cloud(c, wrapX(gt * 14, VW + 300, 150), hb + 50, 1f, 0xCCFFFFFF);
          lg(c, 0, gY - 205, VW, gY - 20, 0xFF0EA5E9, 0xFF0369A1);
          float sx = VW * 0.25f, bob = (float) Math.sin(gt * 1.2f) * 6f;
          poli(c, sx - 260, gY - 160 + bob, sx + 260, gY - 160 + bob, sx + 200, gY - 90 + bob, sx - 200, gY - 90 + bob, 0xFF1E3A8A);
          rr(c, sx - 120, gY - 250 + bob, sx + 60, gY - 160 + bob, 6, 0xFFF8FAFC); rr(c, sx + 80, gY - 210 + bob, sx + 160, gY - 160 + bob, 4, 0xFFEF4444);
          for (int i = 0; i < 4; i++) rr(c, sx - 100 + i * 40, gY - 235 + bob, sx - 76 + i * 40, gY - 210 + bob, 3, 0xFF38BDF8);
          for (int i = 0; i < 12; i++) kurva(c, (i * 97f) % VW - 30, gY - 150 + (i * 29) % 120, (i * 97f) % VW, gY - 156 + (i * 29) % 120 + (float) Math.sin(gt * 2 + i) * 4f, (i * 97f) % VW + 30, gY - 150 + (i * 29) % 120, 4, 0x55FFFFFF);
          rr(c, 0, gY - 30, VW, VH, 0, 0xFF92400E);
          for (int i = 0; i < 28; i++) rr(c, i * VW / 27f, gY - 30, i * VW / 27f + 4, VH, 0, 0x33000000);
          int[] kc = {0xFFEF4444, 0xFF3B82F6, 0xFFF59E0B, 0xFF22C55E};
          for (int i = 0; i < 3; i++) { rr(c, VW * (0.62f + i * 0.12f), gY - 110, VW * (0.62f + i * 0.12f) + 120, gY - 30, 3, kc[i % 4]); }
          rr(c, VW * 0.66f, gY - 190, VW * 0.66f + 120, gY - 110, 3, kc[3]);
          for (int i = 0; i < 3; i++) { float cx = wrapX(gt * 90 + i * 330, VW + 200, 100), cy = hb + 120 + i * 40; kurva(c, cx - 20, cy, cx - 10, cy - 14 - (float) Math.sin(gt * 8 + i) * 6f, cx, cy, 4, 0xFFFFFFFF); kurva(c, cx, cy, cx + 10, cy - 14 - (float) Math.sin(gt * 8 + i) * 6f, cx + 20, cy, 4, 0xFFFFFFFF); }
          break;
        }
        case "fantasi": {
          lg(c, 0, 0, VW, VH, 0xFF6D28D9, 0xFFF9A8D4);
          int[] rc = {0xFFEF4444, 0xFFF97316, 0xFFFACC15, 0xFF22C55E, 0xFF3B82F6, 0xFF8B5CF6};
          for (int k = 0; k < 6; k++) busur(c, VW * 0.1f - k * 14, gY - 520 - k * 14, VW * 0.9f + k * 14, gY + 200 + k * 14, 190, 160, 14, (rc[k] & 0x00FFFFFF) | 0x99000000);
          for (int i = 0; i < 3; i++) {
            float ix = VW * (0.2f + i * 0.3f), iy = hb + 160 + i * 70 + (float) Math.sin(gt * 1.2f + i * 2f) * 16f;
            tri(c, ix - 100, iy, ix + 100, iy, ix, iy + 130, 0xFF78350F);
            oval(c, ix, iy, 110, 26, 0xFF4ADE80);
            tri(c, ix - 30, iy - 10, ix + 30, iy - 10, ix, iy - 90, i % 2 == 0 ? 0xFFEF4444 : 0xFF3B82F6);
          }
          for (int i = 0; i < 4; i++) cloud(c, wrapX(i * 300 + gt * 24, VW + 300, 150), gY - 20 + (i % 2) * 40, 1.3f, 0xEEFFFFFF);
          lg(c, 0, gY + 10, VW, VH, 0xFFF5D0FE, 0xFFE9D5FF);
          for (int i = 0; i < 22; i++) { float tw = 0.5f + 0.5f * (float) Math.sin(gt * 3 + i); bintangKecil(c, (i * 83f) % VW, 40 + (i * 61) % (int) (gY - 40), 10 + 14 * tw, ((int) (150 + 100 * tw) << 24) | 0xFFFFFF); }
          break;
        }
        case "hutan_ajaib": {
          lg(c, 0, 0, VW, VH, 0xFF1E1B4B, 0xFF134E4A);
          for (int i = 0; i < 6; i++) { float x = VW * (i + 0.5f) / 6f; rr(c, x - 24, 0, x + 24, gY, 0, 0xFF1C1033); }
          lg(c, 0, gY - 10, VW, VH, 0xFF14532D, 0xFF042F2E);
          int[] mc = {0xFFEC4899, 0xFF38BDF8, 0xFFA855F7, 0xFFFACC15};
          for (int i = 0; i < 6; i++) {
            float x = VW * (i + 0.5f) / 6f + ((i % 2) * 50), h = 150 + (i * 47) % 140, pu = 0.7f + 0.3f * (float) Math.sin(gt * 2 + i);
            dot(c, x, gY - h, 120, ((int) (pu * 40) << 24) | (mc[i % 4] & 0xFFFFFF));
            rr(c, x - 20, gY - h, x + 20, gY + 6, 8, 0xFFF1F5F9);
            oval(c, x, gY - h, 100, 52, mc[i % 4]);
            for (int k = 0; k < 4; k++) dot(c, x - 54 + k * 36, gY - h - 8 - (k % 2) * 14, 9, 0xAAFFFFFF);
          }
          for (int i = 0; i < 20; i++) { float a = 0.5f + 0.5f * (float) Math.sin(gt * 2f + i); float fx = (i * 89f + (float) Math.sin(gt * 0.7f + i) * 50f) % VW, fy = gY - 40 - (i * 53) % 340; dot(c, fx, fy, 12, ((int) (a * 60) << 24) | 0x22D3EE); dot(c, fx, fy, 4, ((int) (120 + a * 135) << 24) | 0xA5F3FC); }
          oval(c, VW / 2f, gY - 20, VW * 0.5f, 40, 0x22C4B5FD);
          break;
        }
        case "perkemahan": {
          lg(c, 0, 0, VW, gY, 0xFF1E3A8A, 0xFFFB923C);
          for (int i = 0; i < 40; i++) { float tw = 0.5f + 0.5f * (float) Math.sin(gt * 2 + i); dot(c, (i * 97f) % VW, (i * 43f) % (gY * 0.55f), 2 + tw * 2, ((int) (80 + 150 * tw) << 24) | 0xFFFFFF); }
          tri(c, -60, gY, VW * 0.3f, gY - 330, VW * 0.7f, gY, 0xFF1E293B); tri(c, VW * 0.4f, gY, VW * 0.78f, gY - 260, VW * 1.1f, gY, 0xFF0F172A);
          lg(c, 0, gY - 10, VW, VH, 0xFF14532D, 0xFF052E16);
          for (int i = 0; i < 5; i++) pinus(c, VW * i / 4f + 20, gY + (i % 2) * 14, 230 + (i * 31) % 60, 0xFF14532D, 0);
          float tx = VW * 0.25f;
          tri(c, tx - 150, gY + 20, tx + 150, gY + 20, tx, gY - 200, 0xFFF59E0B); tri(c, tx - 40, gY + 20, tx + 40, gY + 20, tx, gY - 90, 0xFF78350F);
          float fx = VW * 0.7f, fl = 1f + (float) Math.sin(gt * 11f) * 0.12f;
          dot(c, fx, gY - 40, 220 * fl, 0x18FDBA74);
          line(c, fx - 60, gY + 36, fx + 60, gY + 20, 18, 0xFF78350F); line(c, fx + 60, gY + 36, fx - 60, gY + 20, 18, 0xFF92400E);
          oval(c, fx, gY - 20, 40 * fl, 70 * fl, 0xFFF97316); oval(c, fx, gY - 10, 22, 44 * fl, 0xFFFDE047);
          for (int i = 0; i < 8; i++) { float q = frac(gt * 0.6f + i * 0.125f); dot(c, fx + (float) Math.sin(i * 2.7f + gt) * 30f * q, gY - 60 - q * 240, 3, ((int) ((1f - q) * 255) << 24) | 0xFDE047); }
          break;
        }
        case "jembatan": {
          lg(c, 0, 0, VW, gY - 150, 0xFF60A5FA, 0xFFE0F2FE);
          cloud(c, wrapX(gt * 16, VW + 300, 150), hb + 60, 1f, 0xCCFFFFFF);
          lg(c, 0, gY - 150, VW, VH, 0xFF38BDF8, 0xFF0369A1);
          for (int i = 0; i < 14; i++) { float x = (i * 79f) % VW, y = gY - 120 + (i * 31) % 150; kurva(c, x - 30, y, x, y - 6 + (float) Math.sin(gt * 2 + i) * 4f, x + 30, y, 4, 0x55FFFFFF); }
          for (int i = 0; i < 2; i++) { float x = VW * (0.2f + i * 0.6f); rr(c, x - 22, gY - 520, x + 22, gY - 20, 4, 0xFFDC2626); kurva(c, x, gY - 510, VW * 0.5f, gY - 150, VW * 0.5f + (i == 0 ? 1 : -1) * VW * 0.5f, gY - 330, 8, 0xFFDC2626); }
          for (int i = 0; i < 18; i++) { float x = VW * 0.05f + i * VW * 0.052f; line(c, x, gY - 100 - 80 * (float) Math.sin(Math.PI * i / 17.0), x, gY - 32, 3, 0xFF94A3B8); }
          rr(c, 0, gY - 36, VW, gY + 10, 0, 0xFF475569); rr(c, 0, gY - 36, VW, gY - 28, 0, 0xFFFBBF24);
          break;
        }
        case "peternakan": {
          lg(c, 0, 0, VW, gY, 0xFF60A5FA, 0xFFE0F2FE);
          cloud(c, wrapX(gt * 18, VW + 300, 150), hb + 50, 1f, 0xCCFFFFFF);
          lg(c, 0, gY - 30, VW, VH, 0xFF86EFAC, 0xFF15803D);
          float bx = VW * 0.06f;
          rr(c, bx, gY - 300, bx + 380, gY, 6, 0xFFB91C1C);
          tri(c, bx - 24, gY - 296, bx + 404, gY - 296, bx + 190, gY - 430, 0xFF7F1D1D);
          rr(c, bx + 150, gY - 385, bx + 230, gY - 330, 4, 0xFFFEF3C7);
          rr(c, bx + 120, gY - 190, bx + 260, gY, 4, 0xFFFEF3C7);
          line(c, bx + 120, gY - 190, bx + 260, gY, 6, 0xFFB91C1C);
          line(c, bx + 260, gY - 190, bx + 120, gY, 6, 0xFFB91C1C);
          rr(c, bx + 410, gY - 380, bx + 490, gY, 6, 0xFF94A3B8);
          oval(c, bx + 450, gY - 380, 40, 26, 0xFFCBD5E1);
          float fx0 = VW * 0.46f;
          line(c, fx0, gY - 78, fx0 + 11 * 80f + 14, gY - 78, 8, 0xFFFEF3C7);
          line(c, fx0, gY - 40, fx0 + 11 * 80f + 14, gY - 40, 8, 0xFFFEF3C7);
          for (int i = 0; i < 12; i++) rr(c, fx0 + i * 80f, gY - 100, fx0 + i * 80f + 14, gY + 14, 3, 0xFFFEF3C7);
          for (int i = 0; i < 3; i++) { float hx = VW * 0.62f + i * 130f; oval(c, hx, gY - 24, 46, 30, 0xFFFACC15); line(c, hx - 30, gY - 24, hx + 30, gY - 24, 3, 0xFFCA8A04); }
          break;
        }
        case "taman_bermain": {
          lg(c, 0, 0, VW, gY, 0xFF60A5FA, 0xFFE0F2FE);
          cloud(c, wrapX(gt * 20, VW + 300, 150), hb + 50, 1f, 0xCCFFFFFF);
          lg(c, 0, gY - 20, VW, VH, 0xFF4ADE80, 0xFF16A34A);
          float sx = VW * 0.2f, top = gY - 340;
          line(c, sx - 120, top, sx - 170, gY + 6, 12, 0xFFEF4444);
          line(c, sx - 120, top, sx - 70, gY + 6, 12, 0xFFEF4444);
          line(c, sx + 120, top, sx + 70, gY + 6, 12, 0xFFEF4444);
          line(c, sx + 120, top, sx + 170, gY + 6, 12, 0xFFEF4444);
          line(c, sx - 130, top, sx + 130, top, 14, 0xFFB91C1C);
          float sa = (float) Math.sin(gt * 2f) * 0.35f;
          float dx = (float) Math.sin(sa) * 240f, ey = top + (float) Math.cos(sa) * 240f;
          line(c, sx - 30, top, sx - 30 + dx, ey, 4, 0xFF475569);
          line(c, sx + 30, top, sx + 30 + dx, ey, 4, 0xFF475569);
          rr(c, sx - 45 + dx, ey, sx + 45 + dx, ey + 14, 6, 0xFFFACC15);
          float lx = VW * 0.62f;
          for (int i = 0; i < 5; i++) line(c, lx - 30 + i * 8f, gY - i * 50f, lx + 10 + i * 8f, gY - i * 50f, 7, 0xFFF59E0B);
          line(c, lx - 30, gY, lx + 10, gY - 250, 8, 0xFFF59E0B);
          line(c, lx + 10, gY, lx + 50, gY - 250, 8, 0xFFF59E0B);
          rr(c, lx - 10, gY - 272, lx + 80, gY - 250, 4, 0xFFF59E0B);
          poli(c, lx + 40, gY - 252, lx + 84, gY - 252, lx + 340, gY - 8, lx + 262, gY - 8, 0xFF38BDF8);
          float by = gY - 30 - Math.abs((float) Math.sin(gt * 3f)) * 120f;
          dot(c, VW * 0.45f, by, 26, 0xFFEF4444);
          break;
        }
        case "bioskop": {
          lg(c, 0, 0, VW, VH, 0xFF1E1B4B, 0xFF0F0A2E);
          rr(c, 0, 0, VW * 0.1f, gY - 160, 0, 0xFF991B1B);
          rr(c, VW * 0.9f, 0, VW, gY - 160, 0, 0xFF991B1B);
          rr(c, VW * 0.1f, gY - 540, VW * 0.9f, gY - 230, 10, 0xFFF1F5F9);
          int[] cols = {0xFF38BDF8, 0xFFF472B6, 0xFFFDE047, 0xFF4ADE80};
          rr(c, VW * 0.11f, gY - 530, VW * 0.89f, gY - 240, 6, cols[(int) (gt * 0.7f) % 4]);
          dot(c, VW * (0.3f + 0.4f * frac(gt * 0.15f)), gY - 400, 60, 0x88FFFFFF);
          tri(c, VW * 0.5f - 40, 0, VW * 0.1f, gY - 230, VW * 0.9f, gY - 230, 0x14FFFFFF);
          lg(c, 0, gY - 160, VW, VH, 0xFF4C0519, 0xFF1C0A0F);
          for (int row = 0; row < 2; row++) for (int i = 0; i < 7; i++) {
            float x = VW * (0.08f + i * 0.14f) + row * 40f, y = gY - 70 + row * 60f;
            if ((i * 3 + row) % 3 != 0) { dot(c, x + 40, y - 14, 22, 0xFF0F0A1E); oval(c, x + 40, y + 20, 36, 26, 0xFF0F0A1E); }
            rr(c, x, y + 10, x + 80, y + 90, 16, 0xFF7F1D1D);
          }
          break;
        }
        case "bengkel": {
          interior(c, VW, VH, gY, 0xFF94A3B8, 0xFF64748B, 0xFF57534E, 0xFF44403C);
          rr(c, VW * 0.06f, gY - 420, VW * 0.5f, gY - 200, 8, 0xFFA16207);
          for (int i = 0; i < 6; i++) {
            float x = VW * 0.09f + i * 70f, yy = gY - 300 + (i % 3) * 20f;
            line(c, x, gY - 400, x, yy, 10, i % 2 == 0 ? 0xFFE2E8F0 : 0xFFEF4444);
            dot(c, x, yy + 10, 14, 0xFF475569);
          }
          rr(c, VW * 0.58f, gY - 160, VW * 0.94f, gY - 10, 10, 0xFFDC2626);
          for (int i = 0; i < 3; i++) rr(c, VW * 0.6f, gY - 148 + i * 46f, VW * 0.92f, gY - 112 + i * 46f, 6, 0xFFB91C1C);
          oval(c, VW * 0.12f, gY - 20, 60, 24, 0xFF111827); oval(c, VW * 0.12f, gY - 44, 60, 24, 0xFF1F2937);
          float lw = (float) Math.sin(gt * 1.4f) * 18f;
          line(c, VW * 0.5f, 0, VW * 0.5f + lw, gY - 500, 4, 0xFF334155);
          tri(c, VW * 0.5f + lw - 50, gY - 460, VW * 0.5f + lw + 50, gY - 460, VW * 0.5f + lw, gY - 520, 0xFFFACC15);
          dot(c, VW * 0.5f + lw, gY - 440, 60, 0x22FDE047);
          for (int i = 0; i < 8; i++) { float q = frac(gt * 1.2f + i * 0.125f); dot(c, VW * 0.78f + (float) Math.sin(i * 2.1f) * 40f * q, gY - 200 - q * 60f + q * q * 120f, 3, 0xFFFDE047); }
          break;
        }
        case "pabrik": {
          lg(c, 0, 0, VW, gY, 0xFF94A3B8, 0xFFE2E8F0);
          for (int i = 0; i < 2; i++) {
            float x = VW * (0.18f + i * 0.2f);
            rr(c, x - 36, gY - 560, x + 36, gY - 180, 4, 0xFF7C2D12);
            rr(c, x - 36, gY - 560, x + 36, gY - 536, 0, 0xFFDC2626);
            for (int k = 0; k < 4; k++) { float q = frac(gt * 0.25f + k * 0.25f + i * 0.13f); dot(c, x + q * 90f, gY - 570 - q * 220f, 30 + q * 40f, ((int) ((1f - q) * 140) << 24) | 0xD1D5DB); }
          }
          rr(c, VW * 0.05f, gY - 240, VW * 0.95f, gY, 4, 0xFF64748B);
          for (int i = 0; i < 5; i++) { float x = VW * 0.05f + i * (VW * 0.9f / 5f); tri(c, x, gY - 240, x + VW * 0.9f / 5f, gY - 240, x, gY - 310, 0xFF475569); }
          for (int i = 0; i < 6; i++) rr(c, VW * 0.09f + i * VW * 0.14f, gY - 200, VW * 0.09f + i * VW * 0.14f + 70, gY - 150, 4, 0xFFFDE68A);
          lg(c, 0, gY, VW, VH, 0xFF475569, 0xFF334155);
          rr(c, 0, gY + 20, VW, gY + 50, 0, 0xFF1F2937);
          for (int i = 0; i < 6; i++) { float x = wrapX(gt * 120f + i * 220f, VW + 220f, 110f); rr(c, x, gY - 14, x + 80, gY + 20, 6, 0xFFD97706); line(c, x + 40, gY - 14, x + 40, gY + 20, 4, 0xFFB45309); }
          break;
        }
        case "kapal": {
          lg(c, 0, 0, VW, gY - 220, 0xFF38BDF8, 0xFFE0F2FE);
          cloud(c, wrapX(gt * 16, VW + 300, 150), hb + 60, 1f, 0xCCFFFFFF);
          dot(c, VW * 0.8f, hb + 100, 54, 0xFFFDE047);
          lg(c, 0, gY - 220, VW, gY, 0xFF0EA5E9, 0xFF075985);
          for (int i = 0; i < 12; i++) { float x = wrapX(i * 130f - gt * 30f, VW + 200f, 100f); float y = gY - 190 + (i * 37) % 170; kurva(c, x - 30, y, x, y - 8 + (float) Math.sin(gt * 2f + i) * 5f, x + 30, y, 5, 0x88FFFFFF); }
          rr(c, 0, gY - 30, VW, VH, 0, 0xFF92400E);
          for (int i = 0; i < 12; i++) line(c, i * (VW / 11f), gY - 30, i * (VW / 11f), VH, 3, 0x33000000);
          line(c, 0, gY - 150, VW, gY - 150, 12, 0xFFF8FAFC);
          for (int i = 0; i < 9; i++) line(c, VW * i / 8f, gY - 150, VW * i / 8f, gY - 30, 8, 0xFFF8FAFC);
          ring(c, VW * 0.85f, gY - 90, 44, 18, 0xFFEF4444);
          break;
        }
        case "mercusuar": {
          lg(c, 0, 0, VW, gY - 180, 0xFF3B82F6, 0xFFBFDBFE);
          cloud(c, wrapX(gt * 16, VW + 300, 150), hb + 60, 1f, 0xCCFFFFFF);
          lg(c, 0, gY - 180, VW, VH, 0xFF0EA5E9, 0xFF0C4A6E);
          for (int i = 0; i < 10; i++) { float x = wrapX(i * 150f - gt * 25f, VW + 200f, 100f); float y = gY - 150 + (i * 41) % 130; kurva(c, x - 30, y, x, y - 8 + (float) Math.sin(gt * 2f + i) * 5f, x + 30, y, 5, 0x88FFFFFF); }
          float lx = VW * 0.72f;
          oval(c, lx, gY - 40, 230, 70, 0xFF78716C);
          oval(c, lx, gY - 60, 190, 46, 0xFF57534E);
          poli(c, lx - 62, gY - 60, lx + 62, gY - 60, lx + 42, gY - 560, lx - 42, gY - 560, 0xFFF8FAFC);
          poli(c, lx - 57.6f, gY - 180, lx + 57.6f, gY - 180, lx + 53.2f, gY - 280, lx - 53.2f, gY - 280, 0xFFDC2626);
          poli(c, lx - 49.6f, gY - 380, lx + 49.6f, gY - 380, lx + 45.6f, gY - 480, lx - 45.6f, gY - 480, 0xFFDC2626);
          rr(c, lx - 56, gY - 580, lx + 56, gY - 558, 4, 0xFF334155);
          rr(c, lx - 38, gY - 640, lx + 38, gY - 580, 6, 0xFFFDE047);
          tri(c, lx - 52, gY - 640, lx + 52, gY - 640, lx, gY - 700, 0xFFDC2626);
          dot(c, lx, gY - 610, 70, 0x33FDE047);
          c.save(); c.translate(lx, gY - 610); c.rotate((float) Math.sin(gt * 0.9f) * 12f);
          tri(c, 0, 0, -VW, -90, -VW, 90, 0x33FDE047);
          tri(c, 0, 0, VW, -90, VW, 90, 0x22FDE047);
          c.restore();
          break;
        }
        default: break;
      }
    }

    // ---------------------------------------------------------------- properti tambahan (dipilih dari kata di dialog)

    void ring(Canvas c, float cx, float cy, float rad, float w, int col) {
      p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(w); p.setColor(col);
      c.drawCircle(cx, cy, rad, p);
      p.setStyle(Paint.Style.FILL);
    }

    void busur(Canvas c, float l, float tp_, float rt, float b, float start, float sweep, float w, int col) {
      p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(w); p.setStrokeCap(Paint.Cap.ROUND); p.setColor(col);
      r.set(l, tp_, rt, b);
      c.drawArc(r, start, sweep, false, p);
      p.setStyle(Paint.Style.FILL);
    }

    /** Not balok kecil yang melayang naik (dipakai gitar, piano, musik, dst.). */
    void notaKecil(Canvas c, float x, float y, float s, int col) {
      dot(c, x, y, 13 * s, col);
      line(c, x + 11 * s, y, x + 11 * s, y - 46 * s, 5 * s, col);
      line(c, x + 11 * s, y - 46 * s, x + 30 * s, y - 32 * s, 6 * s, col);
    }

    void notaMelayang(Canvas c, float t, float x0, float y0, int col) {
      for (int i = 0; i < 3; i++) {
        float ph = frac(t * 0.45f + i / 3f);
        float a = ph < 0.15f ? ph / 0.15f : (1f - ph) / 0.85f;
        int cc = (col & 0x00FFFFFF) | ((int) (clamp(a) * 230) << 24);
        notaKecil(c, x0 + i * 38 + (float) Math.sin(t * 2 + i * 2) * 14, y0 - ph * 230, 0.9f, cc);
      }
    }

    void drawProp2(Canvas c, String v, float t, int accent) {
      final int DK = 0xFF0F172A, WH = 0xFFFFFFFF;
      if (v == null) return;
      switch (v) {
        case "guitar": {
          c.save(); c.rotate(-22 + (float) Math.sin(t * 3f) * 3f);
          rr(c, -14, -250, 14, 20, 4, 0xFF78350F);
          rr(c, -22, -292, 22, -244, 8, 0xFF451A03);
          for (int i = 0; i < 3; i++) { dot(c, -34, -278 + i * 16, 6, 0xFFE5E7EB); dot(c, 34, -278 + i * 16, 6, 0xFFE5E7EB); }
          oval(c, 0, -5, 62, 58, 0xFFB45309);
          oval(c, 0, 82, 92, 84, 0xFFB45309);
          oval(c, 0, 82, 76, 68, 0xFFD97706);
          for (int j = 0; j < 5; j++) line(c, -14, -210 + j * 42, 14, -210 + j * 42, 3, 0xFFD1D5DB);
          dot(c, 0, 50, 30, 0xFF1F1209);
          rr(c, -46, 114, 46, 128, 5, 0xFF451A03);
          float vib = (float) Math.sin(t * 38f) * 5f * (0.5f + 0.5f * (float) Math.sin(t * 2f));
          for (int i = 0; i < 4; i++) {
            float x = -9 + i * 6f;
            kurva(c, x, -245, x + vib * (i % 2 == 0 ? 1 : -1), -60, x, 120, 2.5f, 0xFFE5E7EB);
          }
          c.restore();
          notaMelayang(c, t, 90, -60, accent);
          break;
        }
        case "piano": {
          rr(c, -200, -140, 200, -50, 16, 0xFF1F2937);
          rr(c, -200, -60, 200, 130, 14, WH);
          int on = (int) (t * 4f) % 7;
          for (int i = 0; i < 7; i++) {
            float x = -200 + i * (400f / 7f);
            if (i == on) rr(c, x + 2, -60, x + 400f / 7f - 2, 130, 6, 0xFFBAE6FD);
            line(c, x, -60, x, 130, 3, 0xFF94A3B8);
          }
          for (int i = 0; i < 6; i++) if (i != 2) {
            float x = -200 + (i + 1) * (400f / 7f);
            rr(c, x - 17, -60, x + 17, 62, 6, DK);
          }
          notaMelayang(c, t, -60, -150, accent);
          break;
        }
        case "drum": {
          float h1 = Math.max(0f, (float) Math.sin(t * 9f)), h2 = Math.max(0f, (float) Math.sin(t * 9f + 3.1f));
          rr(c, -120, -10, 120, 130, 16, 0xFFEF4444);
          for (int i = 0; i < 5; i++) line(c, -90 + i * 45, -4, -70 + i * 45, 124, 5, 0xFFFCA5A5);
          oval(c, 0, -10, 120, 34, 0xFFFEF3C7);
          oval(c, 0, 130, 120, 14, 0x33000000);
          line(c, -150, -170 + h1 * 80, -45, -20, 14, 0xFFD6A55C);
          line(c, 150, -170 + h2 * 80, 45, -20, 14, 0xFFD6A55C);
          if (h1 > 0.8f || h2 > 0.8f) dot(c, 0, -20, 22, 0x66FFFFFF);
          break;
        }
        case "mic": {
          rr(c, -20, -20, 20, 150, 12, DK);
          rr(c, -60, 150, 60, 170, 10, 0xFF475569);
          dot(c, 0, -95, 62, 0xFF94A3B8);
          dot(c, 0, -95, 52, 0xFF64748B);
          for (int i = -2; i <= 2; i++) line(c, i * 18, -135, i * 18, -55, 4, 0xFF94A3B8);
          for (int k = 0; k < 3; k++) {
            float ph = frac(t * 0.9f + k / 3f);
            int al = (int) ((1f - ph) * 190);
            busur(c, -(80 + ph * 90), -95 - (80 + ph * 90), 80 + ph * 90, -95 + (80 + ph * 90), -40, 80, 8, (accent & 0x00FFFFFF) | (al << 24));
            busur(c, -(80 + ph * 90), -95 - (80 + ph * 90), 80 + ph * 90, -95 + (80 + ph * 90), 140, 80, 8, (accent & 0x00FFFFFF) | (al << 24));
          }
          break;
        }
        case "music": {
          float bob = (float) Math.sin(t * 3f) * 10f;
          c.save(); c.translate(0, bob);
          p.setStyle(Paint.Style.FILL);
          dot(c, -70, 80, 44, accent);
          dot(c, 70, 50, 44, accent);
          rr(c, -32, -120, -18, 80, 4, accent);
          rr(c, 108, -150, 122, 50, 4, accent);
          tri(c, -32, -120, 122, -150, 122, -100, accent);
          tri(c, -32, -120, -32, -70, 122, -100, accent);
          c.restore();
          break;
        }
        case "ball": {
          float b = Math.abs((float) Math.sin(t * 4f));
          oval(c, 0, 150, 110 - b * 30, 16, 0x33000000);
          c.save(); c.translate(0, -b * 90f); c.rotate(t * 90f);
          dot(c, 0, 0, 130, WH);
          ring(c, 0, 0, 130, 8, DK);
          path.reset();
          for (int i = 0; i < 5; i++) {
            double a = Math.PI * 2 * i / 5 - Math.PI / 2;
            float x = (float) Math.cos(a) * 46, y = (float) Math.sin(a) * 46;
            if (i == 0) path.moveTo(x, y); else path.lineTo(x, y);
          }
          path.close();
          p.setStyle(Paint.Style.FILL); p.setColor(DK); c.drawPath(path, p);
          for (int i = 0; i < 5; i++) {
            double a = Math.PI * 2 * i / 5 - Math.PI / 2;
            line(c, (float) Math.cos(a) * 46, (float) Math.sin(a) * 46, (float) Math.cos(a) * 100, (float) Math.sin(a) * 100, 8, DK);
            dot(c, (float) Math.cos(a) * 112, (float) Math.sin(a) * 112, 20, DK);
          }
          c.restore();
          break;
        }
        case "trophy": {
          float sh = 1f + (float) Math.sin(t * 4f) * 0.03f;
          c.save(); c.scale(sh, sh);
          busur(c, -170, -130, -50, -10, 90, 180, 16, 0xFFF59E0B);
          busur(c, 50, -130, 170, -10, -90, 180, 16, 0xFFF59E0B);
          path.reset();
          path.moveTo(-105, -170); path.lineTo(105, -170);
          path.cubicTo(105, -30, 45, 20, 0, 20);
          path.cubicTo(-45, 20, -105, -30, -105, -170);
          path.close();
          p.setStyle(Paint.Style.FILL); p.setColor(0xFFFBBF24); c.drawPath(path, p);
          rr(c, -80, -160, -55, -50, 10, 0x66FFFFFF);
          rr(c, -16, 20, 16, 90, 4, 0xFFD97706);
          rr(c, -75, 90, 75, 135, 12, 0xFF92400E);
          path.reset();
          for (int i = 0; i < 10; i++) {
            double a = Math.PI * i / 5 - Math.PI / 2;
            float rad = (i % 2 == 0) ? 40 : 17;
            float x = (float) Math.cos(a) * rad, y = -90 + (float) Math.sin(a) * rad;
            if (i == 0) path.moveTo(x, y); else path.lineTo(x, y);
          }
          path.close();
          p.setColor(WH); c.drawPath(path, p);
          c.restore();
          break;
        }
        case "coffee": {
          for (int i = 0; i < 3; i++) {
            float ph = frac(t * 0.6f + i / 3f);
            int al = (int) ((1f - ph) * 170);
            kurva(c, -40 + i * 40, -70 - ph * 90, -40 + i * 40 + 22 * (float) Math.sin(t * 3 + i), -105 - ph * 90, -40 + i * 40, -140 - ph * 90, 10, 0x00FFFFFF | (al << 24));
          }
          rr(c, -95, -60, 75, 110, 30, WH);
          oval(c, -10, -58, 85, 16, 0xFF92400E);
          busur(c, 30, -30, 130, 70, -90, 180, 16, WH);
          oval(c, -10, 118, 140, 20, 0xFFE2E8F0);
          break;
        }
        case "cake": {
          oval(c, 0, 118, 170, 24, 0xFFE2E8F0);
          rr(c, -135, 20, 135, 115, 16, 0xFFF9A8D4);
          rr(c, -135, 20, 135, 48, 14, WH);
          rr(c, -100, -50, 100, 28, 14, 0xFFFDE68A);
          rr(c, -100, -50, 100, -28, 12, WH);
          for (int i = 0; i < 3; i++) {
            float x = -55 + i * 55;
            rr(c, x - 7, -115, x + 7, -48, 3, i == 1 ? 0xFF60A5FA : 0xFFF472B6);
            float f = 1f + (float) Math.sin(t * 9 + i * 2) * 0.18f;
            oval(c, x, -130, 9 * f, 17 * f, 0xFFFB923C);
            oval(c, x, -127, 5, 10 * f, 0xFFFDE047);
          }
          for (int i = 0; i < 5; i++) dot(c, -90 + i * 45, 80, 8, accent);
          break;
        }
        case "gift": {
          float j = Math.max(0f, (float) Math.sin(t * 3f)) * 16f;
          rr(c, -125, -30, 125, 135, 12, accent);
          rr(c, -18, -30, 18, 135, 0, WH);
          c.save(); c.translate(0, -j);
          rr(c, -140, -85, 140, -30, 12, shade(accent, 0.85f));
          rr(c, -18, -85, 18, -30, 0, WH);
          oval(c, -42, -108, 42, 26, WH);
          oval(c, 42, -108, 42, 26, WH);
          dot(c, 0, -100, 16, 0xFFE2E8F0);
          c.restore();
          break;
        }
        case "car": {
          float bump = (float) Math.sin(t * 14f) * 2.5f;
          c.save(); c.translate(0, bump);
          poli(c, -120, -15, -75, -100, 80, -100, 130, -15, 0xFFDC2626);
          rr(c, -200, -20, 200, 85, 30, 0xFFEF4444);
          poli(c, -100, -25, -66, -88, -4, -88, -4, -25, 0xFFBAE6FD);
          poli(c, 6, -25, 6, -88, 72, -88, 108, -25, 0xFFBAE6FD);
          rr(c, 170, 5, 200, 30, 8, 0xFFFDE047);
          rr(c, -200, 15, -180, 38, 6, 0xFFFCA5A5);
          c.restore();
          for (int w = 0; w < 2; w++) {
            float x = w == 0 ? -110 : 110;
            c.save(); c.translate(x, 88 + bump); c.rotate(t * 420f);
            dot(c, 0, 0, 46, DK);
            dot(c, 0, 0, 24, 0xFF94A3B8);
            for (int k = 0; k < 4; k++) { c.rotate(90); line(c, 0, 0, 0, 20, 6, DK); }
            c.restore();
          }
          break;
        }
        case "bike": {
          float bob = (float) Math.sin(t * 5f) * 4f;
          c.save(); c.translate(0, bob);
          for (int w = 0; w < 2; w++) {
            float x = w == 0 ? -115 : 115;
            ring(c, x, 55, 82, 12, DK);
            c.save(); c.translate(x, 55); c.rotate(t * 200f);
            for (int k = 0; k < 6; k++) { c.rotate(60); line(c, 0, 0, 0, 78, 3, 0xFF94A3B8); }
            c.restore();
          }
          int fr = accent;
          line(c, -115, 55, -8, 55, 11, fr);
          line(c, -115, 55, -50, -55, 11, fr);
          line(c, -8, 55, -50, -55, 11, fr);
          line(c, -50, -55, 68, -50, 11, fr);
          line(c, -8, 55, 68, -50, 11, fr);
          line(c, 68, -50, 115, 55, 11, fr);
          line(c, 68, -50, 58, -98, 10, DK);
          line(c, 38, -100, 92, -100, 10, DK);
          rr(c, -76, -78, -26, -64, 6, DK);
          c.save(); c.translate(-8, 55); c.rotate(t * 200f);
          line(c, 0, -34, 0, 34, 8, DK);
          c.restore();
          c.restore();
          break;
        }
        case "house": {
          for (int i = 0; i < 3; i++) {
            float ph = frac(t * 0.4f + i / 3f);
            dot(c, 78 + ph * 26 + (float) Math.sin(t * 2 + i) * 8, -160 - ph * 100, 14 + ph * 16, ((int) ((1f - ph) * 130) << 24) | 0xFFFFFF);
          }
          rr(c, 60, -135, 96, -50, 4, 0xFF9A3412);
          rr(c, -135, -20, 135, 140, 6, 0xFFFDE68A);
          tri(c, -175, -20, 0, -150, 175, -20, 0xFFB91C1C);
          rr(c, -32, 45, 32, 140, 6, 0xFF92400E);
          dot(c, 18, 95, 5, 0xFFFBBF24);
          rr(c, 60, 10, 112, 62, 4, 0xFFBAE6FD);
          line(c, 86, 10, 86, 62, 4, WH); line(c, 60, 36, 112, 36, 4, WH);
          rr(c, -112, 10, -60, 62, 4, 0xFFBAE6FD);
          line(c, -86, 10, -86, 62, 4, WH); line(c, -112, 36, -60, 36, 4, WH);
          break;
        }
        case "camera": {
          rr(c, -150, -75, 150, 105, 26, 0xFF334155);
          rr(c, -70, -112, 40, -70, 10, 0xFF475569);
          rr(c, -140, -55, -90, -40, 6, 0xFF94A3B8);
          rr(c, 90, -60, 130, -38, 6, 0xFFFDE047);
          dot(c, 0, 15, 66, DK);
          dot(c, 0, 15, 50, 0xFF1E3A8A);
          dot(c, 0, 15, 26, 0xFF0F172A);
          dot(c, -18, -4, 13, 0x88FFFFFF);
          float f = clamp(1f - frac(t * 0.5f) * 5f);
          if (f > 0f) dot(c, 110, -49, 150 * f, ((int) (f * 190) << 24) | 0xFFFFFF);
          break;
        }
        case "laptop": {
          rr(c, -150, -135, 150, 55, 16, 0xFF334155);
          rr(c, -132, -118, 132, 38, 6, 0xFF0F172A);
          for (int i = 0; i < 5; i++) {
            float w = 60 + ((i * 53) % 110);
            rr(c, -112 + (i % 2) * 26, -100 + i * 26, -112 + (i % 2) * 26 + w, -88 + i * 26, 5, i % 2 == 0 ? accent : 0xFF38BDF8);
          }
          if (((int) (t * 2f)) % 2 == 0) rr(c, 60, 10, 74, 28, 2, WH);
          rr(c, -205, 55, 205, 95, 14, 0xFF94A3B8);
          rr(c, -40, 55, 40, 68, 6, 0xFF64748B);
          break;
        }
        case "key": {
          c.save(); c.rotate(-18 + (float) Math.sin(t * 3f) * 6f);
          ring(c, -95, 0, 62, 26, 0xFFFBBF24);
          rr(c, -40, -13, 175, 13, 8, 0xFFFBBF24);
          rr(c, 110, 8, 130, 52, 4, 0xFFFBBF24);
          rr(c, 146, 8, 166, 40, 4, 0xFFFBBF24);
          dot(c, -95, 0, 14, 0x22000000);
          c.restore();
          break;
        }
        case "lock": {
          float op = Math.max(0f, (float) Math.sin(t * 2f)) * 22f;
          busur(c, -68, -175 - op, 68, -15 - op, 180, 180, 28, 0xFF94A3B8);
          rr(c, -105, -35, 105, 135, 24, 0xFFFBBF24);
          dot(c, 0, 38, 24, DK);
          rr(c, -8, 40, 8, 98, 4, DK);
          break;
        }
        case "clock": {
          dot(c, 0, 0, 155, 0xFF334155);
          dot(c, 0, 0, 138, WH);
          for (int i = 0; i < 12; i++) { c.save(); c.rotate(i * 30); rr(c, -5, -128, 5, i % 3 == 0 ? -100 : -112, 3, DK); c.restore(); }
          c.save(); c.rotate(t * 20f); line(c, 0, 0, 0, -70, 12, DK); c.restore();
          c.save(); c.rotate(t * 240f); line(c, 0, 0, 0, -105, 8, DK); c.restore();
          c.save(); c.rotate(t * 1440f); line(c, 0, 18, 0, -112, 3, 0xFFEF4444); c.restore();
          dot(c, 0, 0, 10, 0xFFEF4444);
          break;
        }
        case "money": {
          for (int i = 0; i < 3; i++) oval(c, 0, 110 - i * 16, 100, 26, i % 2 == 0 ? 0xFFF59E0B : 0xFFFBBF24);
          float sx = Math.max(0.12f, Math.abs((float) Math.cos(t * 3f)));
          c.save(); c.translate(0, -20 + (float) Math.sin(t * 3f) * 8f); c.scale(sx, 1f);
          dot(c, 0, 0, 120, 0xFFF59E0B);
          dot(c, 0, 0, 100, 0xFFFCD34D);
          p.setTypeface(bold); p.setTextAlign(Paint.Align.CENTER); p.setTextSize(96); p.setColor(0xFF92400E);
          c.drawText("Rp", 0, 32, p);
          p.setTextAlign(Paint.Align.LEFT);
          c.restore();
          break;
        }
        case "umbrella": {
          if (!pegangMode) for (int i = 0; i < 6; i++) {
            float ph = frac(t * 1.1f + i * 0.17f);
            float x = -170 + i * 68;
            line(c, x, -230 + ph * 440, x - 8, -208 + ph * 440, 6, 0xFF7DD3FC);
          }
          c.save(); c.rotate((float) Math.sin(t * 1.5f) * 4f);
          line(c, 0, 0, 0, 140, 12, DK);
          p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(14); p.setStrokeCap(Paint.Cap.ROUND); p.setColor(DK);
          path.reset(); path.moveTo(0, 140); path.quadTo(0, 190, -42, 182); c.drawPath(path, p);
          p.setStyle(Paint.Style.FILL);
          path.reset();
          path.moveTo(-175, 10); path.cubicTo(-175, -190, 175, -190, 175, 10);
          path.quadTo(131, -30, 88, 10); path.quadTo(44, -30, 0, 10);
          path.quadTo(-44, -30, -88, 10); path.quadTo(-131, -30, -175, 10);
          path.close();
          p.setColor(accent); c.drawPath(path, p);
          tri(c, 0, -135, -88, 4, 0, 4, shade(accent, 0.75f));
          tri(c, 0, -135, 88, 4, 0, 4, shade(accent, 0.75f));
          c.restore();
          break;
        }
        case "rocket": {
          float sh = (float) Math.sin(t * 30f) * 3f;
          c.save(); c.translate(sh, (float) Math.sin(t * 3f) * 10f); c.rotate(12);
          float fl = 1f + (float) Math.sin(t * 25f) * 0.25f;
          tri(c, -34, 95, 34, 95, 0, 95 + 105 * fl, 0xFFF97316);
          tri(c, -18, 95, 18, 95, 0, 95 + 62 * fl, 0xFFFDE047);
          tri(c, -55, 30, -125, 125, -52, 95, 0xFFEF4444);
          tri(c, 55, 30, 125, 125, 52, 95, 0xFFEF4444);
          path.reset();
          path.moveTo(0, -195); path.cubicTo(95, -115, 72, 60, 52, 98);
          path.lineTo(-52, 98); path.cubicTo(-72, 60, -95, -115, 0, -195); path.close();
          p.setStyle(Paint.Style.FILL); p.setColor(WH); c.drawPath(path, p);
          path.reset();
          path.moveTo(0, -195); path.cubicTo(45, -160, 62, -130, 66, -105);
          path.lineTo(-66, -105); path.cubicTo(-62, -130, -45, -160, 0, -195); path.close();
          p.setColor(0xFFEF4444); c.drawPath(path, p);
          dot(c, 0, -50, 32, 0xFF475569);
          dot(c, 0, -50, 24, 0xFF38BDF8);
          c.restore();
          break;
        }
        case "sun": {
          c.save(); c.rotate(t * 20f);
          for (int i = 0; i < 12; i++) { c.rotate(30); line(c, 0, -135, 0, -178 - (i % 2) * 18, 14, 0xFFFDE047); }
          c.restore();
          dot(c, 0, 0, 108, 0xFFFBBF24);
          dot(c, 0, 0, 90, 0xFFFDE047);
          break;
        }
        case "moon": {
          Path a = new Path(); a.addCircle(0, 0, 125, Path.Direction.CW);
          Path b = new Path(); b.addCircle(60, -28, 105, Path.Direction.CW);
          a.op(b, Path.Op.DIFFERENCE);
          p.setStyle(Paint.Style.FILL); p.setColor(0xFFFEF3C7); c.drawPath(a, p);
          for (int i = 0; i < 4; i++) {
            float tw = 0.5f + 0.5f * (float) Math.sin(t * 3 + i * 1.7f);
            dot(c, 70 + (i * 47) % 100, -120 + (i * 71) % 220, 5 + 7 * tw, 0xFFFFFFFF);
          }
          break;
        }
        case "flower": {
          c.save(); c.rotate((float) Math.sin(t * 2f) * 4f);
          line(c, 0, 20, 0, 190, 14, 0xFF16A34A);
          oval(c, 40, 120, 40, 16, 0xFF22C55E);
          oval(c, -40, 90, 40, 16, 0xFF22C55E);
          for (int i = 0; i < 8; i++) { c.save(); c.translate(0, -50); c.rotate(i * 45); oval(c, 0, -62, 30, 52, i % 2 == 0 ? 0xFFF472B6 : 0xFFFB7185); c.restore(); }
          dot(c, 0, -50, 36, 0xFFFBBF24);
          dot(c, 0, -50, 20, 0xFFD97706);
          c.restore();
          break;
        }
        case "fire": {
          line(c, -110, 150, 110, 125, 24, 0xFF78350F);
          line(c, 110, 150, -110, 125, 24, 0xFF92400E);
          float f1 = 1f + (float) Math.sin(t * 11f) * 0.08f, f2 = 1f + (float) Math.sin(t * 15f + 1f) * 0.1f;
          int[] cols = {0xFFEF4444, 0xFFF97316, 0xFFFDE047};
          float[] sz = {1f, 0.72f, 0.42f};
          for (int k = 0; k < 3; k++) {
            float s = sz[k];
            path.reset();
            path.moveTo(0, -190 * s * f1 + 110 * (1 - s));
            path.cubicTo(70 * s, -90 * s, 105 * s * f2, 20 * s, 85 * s, 90);
            path.cubicTo(60 * s, 140, -60 * s, 140, -85 * s, 90);
            path.cubicTo(-105 * s * f2, 20 * s, -70 * s, -90 * s, 0, -190 * s * f1 + 110 * (1 - s));
            path.close();
            p.setStyle(Paint.Style.FILL); p.setColor(cols[k]); c.drawPath(path, p);
          }
          break;
        }
        case "drop": {
          float ph = frac(t * 0.7f);
          for (int k = 0; k < 2; k++) {
            float q = frac(t * 0.7f + k * 0.5f);
            ring(c, 0, 150, 30 + q * 120, 5, ((int) ((1f - q) * 160) << 24) | 0x38BDF8);
          }
          float sq = 1f + (float) Math.sin(t * 4f) * 0.04f;
          c.save(); c.scale(1f / sq, sq);
          path.reset();
          path.moveTo(0, -175);
          path.cubicTo(40, -95, 110, -35, 110, 35);
          path.cubicTo(110, 105, 60, 145, 0, 145);
          path.cubicTo(-60, 145, -110, 105, -110, 35);
          path.cubicTo(-110, -35, -40, -95, 0, -175);
          path.close();
          p.setStyle(Paint.Style.FILL); p.setColor(0xFF38BDF8); c.drawPath(path, p);
          busur(c, -78, -10, 78, 110, 120, 70, 12, 0x88FFFFFF);
          c.restore();
          break;
        }
        case "flag": {
          rr(c, -100, -195, -84, 195, 8, 0xFF94A3B8);
          dot(c, -92, -200, 14, 0xFFFBBF24);
          int N = 14; float W = 230;
          for (int half = 0; half < 2; half++) {
            path.reset();
            for (int i = 0; i <= N; i++) {
              float x = -84 + W * i / N, w = (float) Math.sin(t * 4f - i * 0.55f) * 11f * (i / (float) N);
              float y = -185 + half * 90 + w;
              if (i == 0) path.moveTo(x, y); else path.lineTo(x, y);
            }
            for (int i = N; i >= 0; i--) {
              float x = -84 + W * i / N, w = (float) Math.sin(t * 4f - i * 0.55f) * 11f * (i / (float) N);
              path.lineTo(x, -185 + (half + 1) * 90 + w);
            }
            path.close();
            p.setStyle(Paint.Style.FILL); p.setColor(half == 0 ? 0xFFDC2626 : 0xFFFFFFFF); c.drawPath(path, p);
          }
          break;
        }
        case "magnifier": {
          c.save(); c.translate((float) Math.sin(t * 1.6f) * 22f, (float) Math.cos(t * 1.3f) * 14f);
          line(c, 45, 45, 150, 150, 38, 0xFF78350F);
          dot(c, -30, -30, 98, 0x55BAE6FD);
          ring(c, -30, -30, 98, 24, 0xFF475569);
          busur(c, -108, -108, 48, 48, 200, 60, 10, 0xAAFFFFFF);
          c.restore();
          break;
        }
        case "plane": {
          for (int i = 0; i < 3; i++) {
            float x = -260 + fmod(t * 160f + i * 140f, 420f);
            line(c, x, -110 + i * 110, x + 70, -110 + i * 110, 10, 0x55FFFFFF);
          }
          c.save(); c.rotate(-8 + (float) Math.sin(t * 2f) * 3f); c.translate(0, (float) Math.sin(t * 2.5f) * 12f);
          tri(c, -10, -8, -60, -95, 50, -8, 0xFFE2E8F0);
          tri(c, -125, -10, -195, -95, -85, -6, 0xFFEF4444);
          oval(c, 0, 0, 175, 38, WH);
          dot(c, 155, 4, 30, WH);
          rr(c, -150, 12, 165, 20, 4, accent);
          for (int i = 0; i < 6; i++) dot(c, -75 + i * 34, -6, 9, 0xFF38BDF8);
          tri(c, -20, 10, -95, 115, 35, 10, 0xFFCBD5E1);
          c.restore();
          break;
        }
        case "food": {
          for (int i = 0; i < 3; i++) {
            float ph = frac(t * 0.6f + i / 3f);
            kurva(c, -60 + i * 60, -120 - ph * 70, -60 + i * 60 + 18 * (float) Math.sin(t * 3 + i), -150 - ph * 70, -60 + i * 60, -180 - ph * 70, 9, ((int) ((1f - ph) * 150) << 24) | 0xFFFFFF);
          }
          oval(c, 0, 140, 175, 26, 0xFFE2E8F0);
          tri(c, -135, -95, 135, -95, 0, 150, 0xFFFBBF24);
          rr(c, -145, -125, 145, -92, 16, 0xFFD97706);
          dot(c, -45, -35, 24, 0xFFDC2626);
          dot(c, 40, -45, 24, 0xFFDC2626);
          dot(c, -5, 40, 22, 0xFFDC2626);
          dot(c, 0, -75, 9, 0xFF16A34A);
          break;
        }
        case "senter": {
          float fl = 0.85f + 0.15f * (float) Math.sin(t * 9f);
          poli(c, -34, -104, 34, -104, 170, -430, -170, -430, ((int) (fl * 85f) << 24) | 0xFDE047);
          poli(c, -22, -104, 22, -104, 80, -330, -80, -330, ((int) (fl * 102f) << 24) | 0xFFF59D);
          rr(c, -26, -60, 26, 150, 10, 0xFF334155);
          rr(c, -26, 40, 26, 62, 0, 0xFF1E293B);
          rr(c, -46, -104, 46, -52, 8, 0xFF64748B);
          dot(c, 0, -104, 34, 0xFFFEF9C3);
          break;
        }
        case "peta": {
          rr(c, -150, -105, 150, 105, 10, 0xFFFDE7B0);
          rr(c, -150, -105, -50, 105, 10, 0xFFF8D98E);
          rr(c, 50, -105, 150, 105, 10, 0xFFF8D98E);
          rr(c, -118, -70, -66, -20, 14, 0xFF86EFAC);
          rr(c, 74, 20, 126, 68, 14, 0xFF93C5FD);
          p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(8); p.setStrokeCap(Paint.Cap.ROUND); p.setColor(0xFFDC2626);
          path.reset(); path.moveTo(-92, 50); path.quadTo(-30, -60, 20, 10); path.quadTo(60, 60, 92, -42); c.drawPath(path, p);
          p.setStyle(Paint.Style.FILL);
          line(c, 80, -66, 104, -42, 9, 0xFFDC2626); line(c, 104, -66, 80, -42, 9, 0xFFDC2626);
          break;
        }
        case "tongkat": {
          line(c, 0, -6, 0, 330, 16, 0xFF92400E);
          line(c, 4, -6, 4, 330, 5, 0xFFB45309);
          dot(c, 0, -14, 22, 0xFFB45309);
          dot(c, 0, 332, 9, 0xFF451A03);
          break;
        }
        case "keranjang": {
          dot(c, -44, -34, 30, 0xFFEF4444); dot(c, 8, -44, 30, 0xFF22C55E); dot(c, 54, -30, 28, 0xFFF59E0B);
          path.reset(); path.moveTo(-125, -16); path.lineTo(125, -16); path.lineTo(92, 112); path.lineTo(-92, 112); path.close();
          p.setStyle(Paint.Style.FILL); p.setColor(0xFFD97706); c.drawPath(path, p);
          for (int i = 0; i < 4; i++) line(c, -112 + i * 6, 8 + i * 28, 112 - i * 6, 8 + i * 28, 6, 0xFFFBBF24);
          rr(c, -130, -26, 130, -4, 8, 0xFFB45309);
          busur(c, -112, -190, 112, 30, 180, 180, 12, 0xFFB45309);
          break;
        }
        case "ember": {
          path.reset(); path.moveTo(-92, -64); path.lineTo(92, -64); path.lineTo(70, 112); path.lineTo(-70, 112); path.close();
          p.setStyle(Paint.Style.FILL); p.setColor(0xFF64748B); c.drawPath(path, p);
          rr(c, -100, -82, 100, -58, 8, 0xFF94A3B8);
          oval(c, 0, -64, 86, 13, 0xFF38BDF8);
          rr(c, -40, -20, 40, 0, 4, 0x33FFFFFF);
          busur(c, -92, -196, 92, -28, 180, 180, 10, 0xFF475569);
          break;
        }
        case "roti": {
          for (int i = 0; i < 2; i++) {
            float ph = frac(t * 0.6f + i * 0.5f);
            kurva(c, -30 + i * 60, -70 - ph * 60, -30 + i * 60 + 14 * (float) Math.sin(t * 3 + i), -96 - ph * 60, -30 + i * 60, -120 - ph * 60, 8, ((int) ((1f - ph) * 150) << 24) | 0xFFFFFF);
          }
          rr(c, -135, -50, 135, 75, 52, 0xFFD97706);
          rr(c, -125, -50, 125, 5, 40, 0xFFF59E0B);
          for (int i = 0; i < 3; i++) line(c, -70 + i * 70, -34, -40 + i * 70, 4, 9, 0xFFFDE68A);
          break;
        }
        case "buah": {
          dot(c, -62, 22, 72, 0xFFEF4444);
          dot(c, -80, 6, 18, 0x66FFFFFF);
          line(c, -62, -46, -56, -78, 9, 0xFF78350F);
          oval(c, -36, -70, 30, 13, 0xFF22C55E);
          dot(c, 70, 30, 62, 0xFFF59E0B);
          dot(c, 52, 14, 14, 0x66FFFFFF);
          dot(c, 70, -34, 8, 0xFF16A34A);
          break;
        }
        case "pensil": {
          rr(c, -15, -150, 15, 95, 4, 0xFFFBBF24);
          rr(c, -15, -150, -2, 95, 4, 0xFFF59E0B);
          rr(c, -15, -182, 15, -150, 6, 0xFFF472B6);
          rr(c, -15, -158, 15, -146, 0, 0xFF94A3B8);
          tri(c, -15, 95, 15, 95, 0, 150, 0xFFFDE68A);
          tri(c, -5, 130, 5, 130, 0, 150, 0xFF334155);
          break;
        }
        case "surat": {
          rr(c, -130, -85, 130, 85, 10, WH);
          tri(c, -130, -85, 130, -85, 0, 12, 0xFFE2E8F0);
          line(c, -130, 85, -30, -2, 5, 0xFFE2E8F0); line(c, 130, 85, 30, -2, 5, 0xFFE2E8F0);
          dot(c, 0, 10, 20, 0xFFEF4444);
          break;
        }
        case "obat": {
          rr(c, -45, -66, 45, 112, 16, 0xFFF59E0B);
          rr(c, -36, -112, 36, -64, 8, WH);
          rr(c, -45, -4, 45, 64, 4, WH);
          rr(c, -7, 8, 7, 52, 2, 0xFFEF4444); rr(c, -21, 23, 21, 37, 2, 0xFFEF4444);
          break;
        }
        case "telur": {
          oval(c, -34, 6, 62, 82, 0xFFFFF1E0);
          oval(c, 54, 30, 58, 76, 0xFFFDE7C8);
          oval(c, -52, -12, 14, 26, 0x66FFFFFF);
          break;
        }
        case "gunting": {
          float a = 10f + (float) Math.sin(t * 4f) * 8f;
          for (int s = -1; s <= 1; s += 2) {
            c.save(); c.rotate(s * a);
            tri(c, -13, 0, 13, 0, 0, -178, s < 0 ? 0xFFCBD5E1 : 0xFFE2E8F0);
            line(c, 0, -6, 0, -170, 3, 0x99FFFFFF);
            rr(c, -9, 0, 9, 62, 4, 0xFF94A3B8);
            ring(c, 0, 100, 36, 14, 0xFFEF4444);
            c.restore();
          }
          dot(c, 0, 0, 13, 0xFF475569);
          dot(c, 0, 0, 5, 0xFFE2E8F0);
          break;
        }
        case "palu": {
          c.save(); c.translate(0, 120); c.rotate(-28f + (float) Math.sin(t * 5f) * 18f); c.translate(0, -120);
          rr(c, -14, -70, 14, 150, 6, 0xFFB45309);
          rr(c, -14, -70, -2, 150, 6, 0xFF92400E);
          rr(c, -85, -120, 85, -52, 10, 0xFF64748B);
          rr(c, -85, -120, 85, -100, 10, 0xFF94A3B8);
          rr(c, -85, -120, -60, -52, 8, 0xFF475569);
          c.restore();
          break;
        }
        case "sepatu": {
          float bob = (float) Math.sin(t * 3f) * 5f;
          c.save(); c.translate(0, bob);
          rr(c, -125, -70, 0, 72, 18, 0xFFEF4444);
          oval(c, 55, 38, 82, 42, 0xFFEF4444);
          rr(c, -125, -84, -10, -52, 10, 0xFF7F1D1D);
          rr(c, -135, 62, 150, 98, 16, 0xFFF8FAFC);
          rr(c, -135, 62, 150, 72, 4, 0xFFE2E8F0);
          for (int i = 0; i < 3; i++) line(c, -4 + i * 30f, -8 + i * 12f, 24 + i * 30f, -26 + i * 12f, 8, 0xFFF8FAFC);
          kurva(c, -90, 30, -40, 0, 20, 36, 8, 0xFFFCA5A5);
          c.restore();
          break;
        }
        case "topi": {
          float bob = (float) Math.sin(t * 3f) * 6f;
          c.save(); c.translate(0, bob);
          dot(c, 0, 0, 100, 0xFF2563EB);
          rr(c, -112, 46, 112, 74, 12, 0xFF1E40AF);
          oval(c, 62, 76, 100, 20, 0xFF1D4ED8);
          dot(c, 0, -100, 12, 0xFF1E3A8A);
          line(c, 0, -90, 0, 40, 4, 0x331E3A8A);
          kurva(c, -70, -40, -50, -75, -10, -88, 8, 0x66FFFFFF);
          c.restore();
          break;
        }
        case "tas": {
          busur(c, -42, -158, 42, -86, 180, 180, 14, 0xFF92400E);
          rr(c, -92, -112, 92, 112, 42, 0xFFF59E0B);
          rr(c, -92, -112, 92, -18, 42, 0xFFD97706);
          rr(c, -62, 22, 62, 96, 18, 0xFFFBBF24);
          line(c, -62, 48, 62, 48, 5, 0xFF92400E);
          dot(c, 0, 48, 8, 0xFF92400E);
          rr(c, -110, -40, -88, 70, 8, 0xFF92400E);
          rr(c, 88, -40, 110, 70, 8, 0xFF92400E);
          break;
        }
        case "kursi": {
          rr(c, -85, 28, -62, 145, 6, 0xFF78350F);
          rr(c, 62, 28, 85, 145, 6, 0xFF78350F);
          rr(c, -82, -172, 82, -22, 14, 0xFFB45309);
          rr(c, -62, -154, 62, -40, 8, 0xFFD97706);
          rr(c, -102, -12, 102, 30, 10, 0xFF92400E);
          oval(c, 0, 150, 110, 10, 0x33000000);
          break;
        }
        case "meja": {
          oval(c, 0, 148, 160, 12, 0x33000000);
          rr(c, -128, 8, -102, 142, 6, 0xFF78350F);
          rr(c, 102, 8, 128, 142, 6, 0xFF78350F);
          rr(c, -128, 8, 128, 34, 4, 0xFF92400E);
          rr(c, -152, -44, 152, -6, 10, 0xFFB45309);
          rr(c, -152, -10, 152, 10, 6, 0xFF92400E);
          rr(c, -140, -44, 140, -34, 8, 0xFFD97706);
          break;
        }
        case "kacamata": {
          float sh = frac(t * 0.5f);
          dot(c, -68, 0, 52, 0x3393C5FD);
          dot(c, 68, 0, 52, 0x3393C5FD);
          ring(c, -68, 0, 52, 12, DK);
          ring(c, 68, 0, 52, 12, DK);
          kurva(c, -17, -8, 0, -26, 17, -8, 10, DK);
          line(c, -120, -6, -155, -22, 9, DK);
          line(c, 120, -6, 155, -22, 9, DK);
          float gx = -100 + sh * 60f;
          if (sh < 0.6f) line(c, gx, -26, gx + 22, -44, 6, 0xAAFFFFFF);
          break;
        }
        case "tenda": {
          oval(c, 0, 116, 175, 16, 0xFF16A34A);
          tri(c, -150, 112, 150, 112, 0, -108, 0xFFF97316);
          tri(c, -150, 112, 0, -108, -40, 112, 0xFFEA580C);
          tri(c, -52, 112, 52, 112, 0, -30, 0xFF7C2D12);
          line(c, 0, -30, -52, 112, 4, 0xFFFDBA74);
          line(c, 0, -30, 52, 112, 4, 0xFFFDBA74);
          line(c, 0, -108, 0, -158, 8, 0xFF78350F);
          float w = (float) Math.sin(t * 6f) * 8f;
          tri(c, 0, -158, 56, -144 + w, 0, -128, 0xFFEF4444);
          break;
        }
        case "perahu": {
          float rock = (float) Math.sin(t * 2f) * 4f;
          c.save(); c.rotate(rock);
          line(c, 0, 24, 0, -160, 8, 0xFF78350F);
          tri(c, 10, -150, 10, 8, 125, 8, WH);
          tri(c, -10, -118, -10, 8, -90, 8, 0xFFFDE68A);
          poli(c, -155, 22, 155, 22, 108, 92, -108, 92, 0xFF92400E);
          rr(c, -155, 22, 155, 38, 4, 0xFFB45309);
          dot(c, -40, 62, 9, 0xFFFDE68A); dot(c, 0, 62, 9, 0xFFFDE68A); dot(c, 40, 62, 9, 0xFFFDE68A);
          c.restore();
          for (int i = 0; i < 4; i++) {
            float x = -170 + i * 100f + (float) Math.sin(t * 2f + i) * 10f;
            kurva(c, x, 104, x + 25, 84, x + 50, 104, 8, 0xAA38BDF8);
          }
          break;
        }
        case "kereta": {
          line(c, -125, 146, 125, 146, 8, 0xFF94A3B8);
          for (int i = -2; i <= 2; i++) line(c, i * 55f - 14, 132, i * 55f + 14, 160, 6, 0xFF78350F);
          dot(c, 0, -134, 11, 0xFFFDE047);
          rr(c, -92, -122, 92, 104, 32, 0xFF2563EB);
          rr(c, -66, -98, 66, -20, 14, 0xFFBAE6FD);
          line(c, 0, -98, 0, -20, 5, 0xFF2563EB);
          rr(c, -92, 8, 92, 30, 0, 0xFFFBBF24);
          float gl = 0.55f + 0.45f * (float) Math.sin(t * 4f);
          int gc = ((int) (gl * 90) << 24) | 0x00FEF08A;
          dot(c, -50, 62, 30, gc); dot(c, 50, 62, 30, gc);
          dot(c, -50, 62, 14, 0xFFFDE047); dot(c, 50, 62, 14, 0xFFFDE047);
          rr(c, -72, 88, 72, 112, 6, DK);
          break;
        }
        case "baju": {
          float bob = (float) Math.sin(t * 3f) * 5f;
          c.save(); c.translate(0, bob);
          poli(c, -66, -84, -148, -22, -118, 28, -66, -22, 0xFF22C55E);
          poli(c, 66, -84, 148, -22, 118, 28, 66, -22, 0xFF22C55E);
          rr(c, -68, -84, 68, 112, 10, 0xFF22C55E);
          oval(c, 0, -84, 30, 17, 0xFF15803D);
          rr(c, 18, -22, 56, 24, 4, 0xFF16A34A);
          rr(c, -68, 84, 68, 112, 6, 0xFF16A34A);
          c.restore();
          break;
        }
        case "sapu": {
          c.save(); c.translate(0, 150); c.rotate(-16f + (float) Math.sin(t * 3f) * 10f); c.translate(0, -150);
          rr(c, -9, -170, 9, 70, 4, 0xFFB45309);
          poli(c, -28, 62, 28, 62, 62, 160, -62, 160, 0xFFEAB308);
          for (int i = 0; i < 6; i++) line(c, -22 + i * 9f, 80, -50 + i * 20f, 158, 4, 0xFFCA8A04);
          rr(c, -32, 50, 32, 74, 6, 0xFF92400E);
          c.restore();
          break;
        }
        case "pisau": {
          c.save(); c.rotate(12f + (float) Math.sin(t * 3f) * 4f);
          tri(c, -20, -170, 22, 36, -20, 36, 0xFFE2E8F0);
          line(c, -11, -110, -11, 30, 5, 0xCCFFFFFF);
          rr(c, -28, 36, 28, 56, 5, 0xFF475569);
          rr(c, -18, 56, 18, 160, 10, 0xFF78350F);
          dot(c, 0, 90, 4, 0xFFFBBF24); dot(c, 0, 125, 4, 0xFFFBBF24);
          c.restore();
          break;
        }
        case "cangkul": {
          c.save(); c.translate(0, 130); c.rotate(-14f + (float) Math.sin(t * 3.5f) * 12f); c.translate(0, -130);
          rr(c, -8, -170, 8, 135, 4, 0xFFB45309);
          rr(c, -13, 92, 13, 150, 4, 0xFF475569);
          poli(c, -90, 112, 8, 100, 8, 142, -90, 168, 0xFF64748B);
          line(c, -88, 118, -88, 164, 5, 0xFF94A3B8);
          c.restore();
          break;
        }
        case "pancing": {
          float bob = (float) Math.sin(t * 3f) * 6f;
          kurva(c, -125, 150, -20, -70, 125, -158, 9, 0xFF92400E);
          dot(c, -82, 86, 17, DK);
          dot(c, -82, 86, 7, 0xFF94A3B8);
          line(c, 125, -158, 135, 20 + bob, 2.5f, 0xFFE5E7EB);
          dot(c, 135, 34 + bob, 13, 0xFFEF4444);
          dot(c, 135, 40 + bob, 13, WH);
          busur(c, 124, 62 + bob, 146, 88 + bob, 0, 180, 4, 0xFF94A3B8);
          oval(c, 135, 82, 70, 11, 0x663B82F6);
          break;
        }
        case "perhiasan": {
          ring(c, 0, 44, 70, 24, 0xFFFBBF24);
          ring(c, 0, 44, 70, 8, 0xFFFDE68A);
          poli(c, -30, -84, 30, -84, 46, -48, -46, -48, 0xFF38BDF8);
          tri(c, -46, -48, 46, -48, 0, -6, 0xFF0EA5E9);
          line(c, -30, -84, -8, -48, 3, 0x88FFFFFF);
          float sp = 0.5f + 0.5f * (float) Math.sin(t * 5f);
          bintangKecil(c, 60, -90, 20 * sp + 6, 0xFFFDE68A);
          bintangKecil(c, -70, -50, 14 * (1f - sp) + 5, 0xFFFFFFFF);
          break;
        }
        case "mahkota": {
          float bob = (float) Math.sin(t * 3f) * 6f;
          c.save(); c.translate(0, bob);
          tri(c, -112, 64, -112, -72, -38, 64, 0xFFFBBF24);
          tri(c, -62, 64, 0, -102, 62, 64, 0xFFFBBF24);
          tri(c, 38, 64, 112, -72, 112, 64, 0xFFFBBF24);
          rr(c, -112, 14, 112, 90, 8, 0xFFFBBF24);
          rr(c, -112, 66, 112, 90, 8, 0xFFD97706);
          dot(c, -112, -80, 13, 0xFFEF4444); dot(c, 0, -110, 14, 0xFF38BDF8); dot(c, 112, -80, 13, 0xFFEF4444);
          dot(c, -56, 46, 11, 0xFFEF4444); dot(c, 0, 46, 13, 0xFF38BDF8); dot(c, 56, 46, 11, 0xFFEF4444);
          c.restore();
          break;
        }
        case "pedang": {
          c.save(); c.translate(-72, 30);
          rr(c, -62, -62, 62, 36, 18, 0xFF2563EB);
          tri(c, -62, 22, 62, 22, 0, 118, 0xFF2563EB);
          rr(c, -62, -62, 62, -42, 18, 0xFF3B82F6);
          line(c, 0, -48, 0, 78, 9, 0xFFFBBF24);
          line(c, -38, -8, 38, -8, 9, 0xFFFBBF24);
          c.restore();
          c.save(); c.translate(72, 6); c.rotate(14f + (float) Math.sin(t * 3f) * 4f);
          tri(c, -13, -190, 13, -190, 0, -232, 0xFFE2E8F0);
          rr(c, -13, -192, 13, 40, 4, 0xFFE2E8F0);
          line(c, -4, -180, -4, 30, 4, 0xCCFFFFFF);
          rr(c, -56, 40, 56, 58, 6, 0xFFFBBF24);
          rr(c, -9, 58, 9, 124, 4, 0xFF78350F);
          dot(c, 0, 134, 14, 0xFFFBBF24);
          c.restore();
          break;
        }
        case "camilan": {
          float bob = (float) Math.sin(t * 3f) * 5f;
          c.save(); c.translate(0, bob);
          tri(c, -56, 4, 56, 4, 0, 172, 0xFFFBBF24);
          for (int i = -1; i <= 1; i++) {
            line(c, i * 24f - 30, 14, i * 24f + 10, 100, 3, 0xFFD97706);
            line(c, i * 24f + 30, 14, i * 24f - 10, 100, 3, 0xFFD97706);
          }
          dot(c, 0, -22, 64, 0xFFF472B6);
          oval(c, -40, 2, 20, 26, 0xFFF472B6);
          oval(c, 40, 2, 20, 26, 0xFFF472B6);
          dot(c, 0, -76, 50, 0xFF93C5FD);
          dot(c, -20, -92, 12, 0x66FFFFFF);
          dot(c, 0, -130, 13, 0xFFEF4444);
          line(c, 0, -142, 10, -160, 4, 0xFF16A34A);
          c.restore();
          break;
        }
        case "tv": {
          line(c, 0, -102, -52, -166, 6, 0xFF94A3B8);
          line(c, 0, -102, 52, -166, 6, 0xFF94A3B8);
          rr(c, -62, 90, 62, 110, 6, 0xFF374151);
          rr(c, -144, -102, 144, 92, 18, 0xFF1F2937);
          rr(c, -122, -82, 122, 72, 10, 0xFF0F172A);
          int[] bar = {0xFFEF4444, 0xFFF59E0B, 0xFFFDE047, 0xFF22C55E, 0xFF3B82F6, 0xFF8B5CF6};
          int sh = (int) (t * 3f) % 6;
          for (int i = 0; i < 6; i++) rr(c, -122 + i * 40.67f, -82, -122 + (i + 1) * 40.67f, 72, 0, bar[(i + sh) % 6]);
          float sy = -82 + frac(t * 0.6f) * 142f;
          rr(c, -122, sy, 122, sy + 12, 0, 0x44FFFFFF);
          dot(c, 126, 82, 5, 0xFFEF4444);
          break;
        }
        case "radio": {
          line(c, 100, -72, 62, -172, 6, 0xFF94A3B8);
          rr(c, -132, -72, 132, 102, 20, 0xFFB45309);
          rr(c, -112, -52, -10, 82, 12, 0xFF451A03);
          for (int i = 0; i < 5; i++) line(c, -100, -34 + i * 24f, -22, -34 + i * 24f, 4, 0xFF78350F);
          rr(c, 20, -52, 116, -10, 6, 0xFFFEF3C7);
          float nx = 28 + (0.5f + 0.5f * (float) Math.sin(t * 1.2f)) * 80f;
          line(c, nx, -50, nx, -12, 4, 0xFFEF4444);
          dot(c, 50, 44, 24, DK); dot(c, 96, 44, 24, DK);
          line(c, 50, 44, 50, 28, 4, 0xFFE5E7EB); line(c, 96, 44, 108, 32, 4, 0xFFE5E7EB);
          notaMelayang(c, t, -40, -80, accent);
          break;
        }
        case "papan": {
          rr(c, -152, -112, 152, 102, 12, 0xFF92400E);
          rr(c, -136, -96, 136, 84, 6, 0xFF14532D);
          line(c, -100, -56, 70, -56, 6, 0xCCFFFFFF);
          line(c, -100, -16, -100 + 170f * frac(t * 0.3f), -16, 6, 0xCCFFFFFF);
          line(c, -100, 24, -20, 24, 6, 0x99FFFFFF);
          bintangKecil(c, 100, 36, 16, 0xFFFDE68A);
          rr(c, -104, 88, 104, 100, 4, 0xFF78350F);
          rr(c, 40, 78, 72, 88, 3, WH);
          break;
        }
        default: {
          // lencana berlabel: dipakai untuk benda yang belum ada gambarnya ("label:Nama" atau kunci apa pun)
          String lb = v;
          if (lb.startsWith("label:")) lb = lb.substring(6);
          if (lb.isEmpty() || "none".equals(lb)) break;
          lb = lb.substring(0, 1).toUpperCase(Locale.ROOT) + lb.substring(1);
          float bob = (float) Math.sin(t * 3f) * 8f;
          c.save(); c.translate(0, bob);
          rr(c, -160, -160, 160, 160, 52, accent);
          rr(c, -160, -160, 160, -60, 52, 0x33FFFFFF);
          dot(c, 0, -30, 88, 0x66FFFFFF);
          p.setTypeface(bold); p.setTextAlign(Paint.Align.CENTER);
          p.setColor(0xFF0F172A); p.setTextSize(130);
          c.drawText(lb.substring(0, 1), 0, 14, p);
          float ts_ = 56;
          p.setTextSize(ts_);
          while (p.measureText(lb) > 270 && ts_ > 24) { ts_ -= 3; p.setTextSize(ts_); }
          c.drawText(lb, 0, 122, p);
          p.setTextAlign(Paint.Align.LEFT);
          c.restore();
          break;
        }
      }
      p.setStyle(Paint.Style.FILL);
    }
  }

  // ============================================================ musik latar tipis (dibuat lewat kode)

  /**
   * Musik latar sangat tipis: pad lembut (3 nada akor + bas) dan denting seperti kotak musik,
   * 4 akor berulang pada 72 bpm. Ikut mengecil saat narator bicara (lihat render).
   */
  static class Musik {
    static final float[] TAB = new float[4096];
    static {
      for (int i = 0; i < TAB.length; i++) TAB[i] = (float) Math.sin(2 * Math.PI * i / TAB.length);
    }
    static float sin(double cycles) {
      return TAB[(int) ((cycles - Math.floor(cycles)) * 4096) & 4095];
    }

    static void tambah(float[] b, float vol, boolean sendu) {
      final double[][] ceria = {{261.63, 329.63, 392.00}, {196.00, 246.94, 293.66}, {220.00, 261.63, 329.63}, {174.61, 220.00, 261.63}};
      final double[][] tenang = {{220.00, 261.63, 329.63}, {174.61, 220.00, 261.63}, {261.63, 329.63, 392.00}, {196.00, 246.94, 293.66}};
      final double[][] ak = sendu ? tenang : ceria;
      final int[] pola = {0, 1, 2, 1, 2, 1, 2, 1};
      final int clen = (int) (3.3333f * SR);      // satu akor = 4 ketukan
      final int att = (int) (0.9f * SR);          // pangkal dan ujung akor saling menyatu
      final int nlen = clen / 8;                  // satu denting tiap setengah ketuk
      final int total = b.length;
      for (int ci = 0; ; ci++) {
        int cs = ci * clen;
        if (cs >= total) break;
        double[] f = ak[ci % ak.length];
        int a = Math.max(0, cs - att), e = Math.min(total, cs + clen + att);
        for (int n = a; n < e; n++) {
          int l = n - cs;
          float env = l < 0 ? (l + att) / (float) att : (l > clen ? 1f - (l - clen) / (float) att : 1f);
          env = env * env * (3f - 2f * env);
          double tt = n / (double) SR;
          float pad = (sin(f[0] * tt) + sin(f[1] * tt) + sin(f[2] * tt)) * 0.33f + sin(f[0] * 0.5 * tt) * 0.25f;
          float v = pad * env * 0.6f;
          if (l >= 0 && l < clen) {
            int k = l / nlen;
            float u = (l % nlen) / (float) SR;
            double fr = f[pola[k % pola.length]] * 2.0;
            float benv = (float) Math.exp(-u * 5.0) * Math.min(1f, u * 80f);
            v += (sin(fr * tt) + 0.3f * sin(fr * 2.0 * tt)) * benv * 0.5f;
          }
          float g = Math.min(1f, n / (float) SR) * Math.min(1f, (total - n) / (1.5f * SR));
          b[n] += v * vol * g;
        }
      }
    }
  }

  // ============================================================ suara latar tipis (dibuat lewat kode)

  /**
   * 7 suara latar sintetis: kicau, jangkrik, angin, sungai, daun, hantu, katak.
   * Tiap scene memilih 1-3 suara (dari AI atau otomatis mengikuti latar), dicampur sangat tipis
   * di bawah narasi, dan disambung antar scene dengan crossfade supaya tidak terputus.
   */
  static class Amb {
    static List<String> pilih(VideoScriptAi.Scene s) {
      List<String> o = new ArrayList<>(s.sfx);
      String bg = s.bg == null ? "" : s.bg;
      if (o.isEmpty()) {
        switch (bg) {
          case "hutan": o.add("kicau"); o.add("angin"); o.add("daun"); break;
          case "hutan_senja": o.add("kicau"); o.add("jangkrik"); o.add("angin"); break;
          case "hutan_malam": o.add("jangkrik"); o.add("hantu"); o.add("katak"); o.add("angin"); break;
          case "sungai": o.add("sungai"); o.add("kicau"); o.add("katak"); break;
          case "padang": o.add("angin"); o.add("kicau"); o.add("daun"); break;
          case "pulau": o.add("ombak"); o.add("camar"); o.add("angin"); break;
          case "halaman": o.add("kicau"); o.add("angin"); break;
          case "taman": o.add("kicau"); o.add("daun"); break;
          case "ladang": o.add("angin"); break;
          case "pantai": o.add("ombak"); o.add("camar"); break;
          case "jalan": o.add("angin"); break;
          case "desa": o.add("kicau"); o.add("angin"); o.add("daun"); break;
          default: break;
        }
      }
      boolean hutan = VideoScriptAi.FOREST.contains(bg);
      if (hutan && "hantu".equals(chrNama(s)) && !o.contains("hantu")) o.add("hantu");
      return o;
    }

    static float[] mix(List<VideoScriptAi.Scene> sc, float[] start, float[] dur, int total, float vol) {
      float[] out = new float[total];
      final float X = 0.3f;                       // setengah lebar crossfade (detik)
      int n = sc.size();
      for (int i = 0; i < n; i++) {
        List<String> names = pilih(sc.get(i));
        if (names.isEmpty()) continue;
        int a = Math.max(0, (int) ((start[i] - X) * SR));
        int b = Math.min(total, (int) ((start[i] + dur[i] + X) * SR));
        int len = b - a;
        if (len <= 0) continue;
        float[] buf = new float[len];
        Random r = new Random(1000L + i * 7919L + names.hashCode());
        for (String nm : names) {
          switch (nm) {
            case "kicau": kicau(buf, r); break;
            case "jangkrik": jangkrik(buf, r); break;
            case "angin": angin(buf, r); break;
            case "sungai": sungai(buf, r); break;
            case "daun": daun(buf, r); break;
            case "hantu": hantu(buf, r); break;
            case "katak": katak(buf, r); break;
            case "ombak": ombak(buf, r); break;
            case "camar": camar(buf, r); break;
            default: break;
          }
        }
        int up = (i == 0) ? SR / 10 : (int) (2 * X * SR);
        int dn = (i == n - 1) ? (int) (0.4f * SR) : (int) (2 * X * SR);
        for (int k = 0; k < len; k++) {
          float g = vol;
          if (k < up) g *= k / (float) up;
          if (k > len - dn) g *= (len - k) / (float) dn;
          out[a + k] += buf[k] * g;
        }
      }
      return out;
    }

    static void chirp(float[] b, int pos, int d, float fa, float fb, float amp) {
      double ph = 0;
      for (int k = 0; k < d; k++) {
        int idx = pos + k;
        if (idx >= b.length) return;
        if (idx < 0) continue;
        float u = k / (float) d;
        float f = fa + (fb - fa) * u + 60f * (float) Math.sin(u * 40);
        ph += 2 * Math.PI * f / SR;
        float env = (float) Math.sin(Math.PI * u);
        env *= env;
        b[idx] += amp * env * (float) (Math.sin(ph) + 0.25 * Math.sin(2 * ph));
      }
    }

    /** Burung berkicau: rangkaian nada pendek naik-turun dengan jeda acak. */
    static void kicau(float[] b, Random r) {
      int pos = (int) (r.nextFloat() * 0.8f * SR);
      while (pos < b.length) {
        int nsyl = 2 + r.nextInt(4);
        float f0 = 2400 + r.nextFloat() * 2000;
        int p2 = pos;
        for (int k = 0; k < nsyl; k++) {
          int d = (int) ((0.05f + r.nextFloat() * 0.07f) * SR);
          float fa = f0 * (0.9f + r.nextFloat() * 0.4f);
          float fb = fa * (r.nextBoolean() ? 1.35f : 0.7f);
          chirp(b, p2, d, fa, fb, 0.55f);
          p2 += d + (int) ((0.03f + r.nextFloat() * 0.05f) * SR);
        }
        pos = p2 + (int) ((1.0f + r.nextFloat() * 2.2f) * SR);
      }
    }

    /** Jangkrik: dua suara bernada tinggi, berdenyut tiga kali per siklus. */
    static void jangkrik(float[] b, Random r) {
      float[] fr = {4300f + r.nextInt(300), 5000f + r.nextInt(300)};
      float[] cyc = {0.52f, 0.71f};
      double[] ph = new double[2];
      for (int i = 0; i < b.length; i++) {
        float t = i / (float) SR;
        for (int c = 0; c < 2; c++) {
          float u = (t + c * 0.17f) % cyc[c];
          float e = 0;
          for (int k = 0; k < 4; k++) {
            float w = u - k * 0.055f;
            if (w >= 0 && w < 0.032f) e = (float) Math.sin(Math.PI * w / 0.032f);
          }
          if (e > 0) {
            ph[c] += 2 * Math.PI * fr[c] / SR;
            b[i] += 0.22f * e * (float) Math.sin(ph[c]);
          }
        }
      }
    }

    /** Angin: derau yang disaring rendah, naik-turun pelan. */
    static void angin(float[] b, Random r) {
      float l1 = 0, l2 = 0;
      float p1 = r.nextFloat() * 6.28f, p2 = r.nextFloat() * 6.28f;
      for (int i = 0; i < b.length; i++) {
        float n = r.nextFloat() * 2 - 1;
        l1 += 0.045f * (n - l1);
        l2 += 0.06f * (l1 - l2);
        float t = i / (float) SR;
        float g = 0.35f + 0.65f * (0.5f + 0.5f * (float) Math.sin(2 * Math.PI * 0.13 * t + p1))
            * (0.6f + 0.4f * (float) Math.sin(2 * Math.PI * 0.047 * t + p2));
        b[i] += l2 * g * 7f;
      }
    }

    /** Aliran sungai: derau pita menengah + gelembung kecil. */
    static void sungai(float[] b, Random r) {
      float a = 0, c2 = 0, m = 0.6f, mt = 0.6f;
      for (int i = 0; i < b.length; i++) {
        float n = r.nextFloat() * 2 - 1;
        a += 0.22f * (n - a);
        c2 += 0.015f * (a - c2);
        if (i % 2205 == 0) mt = 0.5f + r.nextFloat() * 0.5f;
        m += 0.002f * (mt - m);
        b[i] += (a - c2) * m * 0.7f;
      }
      int pos = r.nextInt(SR / 4);
      while (pos < b.length) {
        chirp(b, pos, (int) ((0.025f + r.nextFloat() * 0.03f) * SR), 500 + r.nextInt(500), 1200 + r.nextInt(900), 0.18f);
        pos += (int) ((0.12f + r.nextFloat() * 0.5f) * SR);
      }
    }

    /** Gemerisik daun: letupan derau tinggi yang singkat. */
    static void daun(float[] b, Random r) {
      int pos = (int) (r.nextFloat() * SR);
      while (pos < b.length) {
        int d = (int) ((0.12f + r.nextFloat() * 0.35f) * SR);
        float amp = 0.25f + r.nextFloat() * 0.4f;
        float lp = 0;
        for (int k = 0; k < d && pos + k < b.length; k++) {
          float u = k / (float) d;
          float env = (float) Math.sin(Math.PI * u);
          env *= env;
          float n = r.nextFloat() * 2 - 1;
          lp += 0.3f * (n - lp);
          float hp = n - lp;
          float cr = r.nextFloat() < 0.08f ? hp * 2.2f : hp * 0.6f;
          b[pos + k] += cr * env * amp;
        }
        pos += d + (int) ((0.2f + r.nextFloat() * 1.4f) * SR);
      }
    }

    static void nada(float[] b, int pos, int d, float f, float amp) {
      double ph = 0;
      for (int k = 0; k < d; k++) {
        int idx = pos + k;
        if (idx >= b.length) return;
        float u = k / (float) d;
        float env = Math.min(1f, u * 12f) * Math.min(1f, (1 - u) * 5f);
        ph += 2 * Math.PI * f * (1f - 0.04f * u) / SR;
        b[idx] += amp * env * (float) (Math.sin(ph) + 0.2 * Math.sin(2 * ph));
      }
    }

    /** Burung hantu: "hu - hu - huuu" bernada rendah, jarang-jarang. */
    static void hantu(float[] b, Random r) {
      int pos = (int) ((1.0f + r.nextFloat() * 2f) * SR);
      float f = 380f + r.nextInt(60);
      float[] dd = {0.22f, 0.22f, 0.55f};
      float[] gap = {0.14f, 0.2f, 0f};
      while (pos < b.length) {
        int p = pos;
        for (int k = 0; k < 3; k++) {
          nada(b, p, (int) (dd[k] * SR), f * (k == 2 ? 0.93f : 1f), 0.5f);
          p += (int) ((dd[k] + gap[k]) * SR);
        }
        pos = p + (int) ((3.5f + r.nextFloat() * 4f) * SR);
      }
    }

    /** Ombak: derau laut yang naik-turun pelan seperti gelombang datang. */
    static void ombak(float[] b, Random r) {
      float l1 = 0, l2 = 0, ph = r.nextFloat() * 6.28f;
      for (int i = 0; i < b.length; i++) {
        float n = r.nextFloat() * 2 - 1;
        l1 += 0.12f * (n - l1);
        l2 += 0.05f * (l1 - l2);
        float t = i / (float) SR;
        float sw = 0.5f + 0.5f * (float) Math.sin(2 * Math.PI * 0.11 * t + ph);
        float g = 0.15f + 0.85f * sw * sw;
        b[i] += (l2 * 6f + (l1 - l2) * 1.2f) * g;
      }
    }

    /** Camar: dua teriakan melengking yang menurun, jarang-jarang. */
    static void camar(float[] b, Random r) {
      int pos = (int) ((1.5f + r.nextFloat() * 3f) * SR);
      while (pos < b.length) {
        float f = 1400f + r.nextInt(300);
        int d1 = (int) (0.34f * SR), d2 = (int) (0.26f * SR);
        chirp(b, pos, d1, f, f * 0.68f, 0.38f);
        chirp(b, pos + d1 + (int) (0.08f * SR), d2, f * 0.92f, f * 0.6f, 0.34f);
        pos += d1 + d2 + (int) ((4f + r.nextFloat() * 5f) * SR);
      }
    }

    /** Katak: "krok krok" nada rendah yang bergetar cepat. */
    static void katak(float[] b, Random r) {
      int pos = (int) ((0.5f + r.nextFloat() * 2f) * SR);
      while (pos < b.length) {
        int reps = 2 + r.nextInt(3);
        float f = 180f + r.nextInt(90);
        int p = pos;
        for (int k = 0; k < reps; k++) {
          int d = (int) (0.16f * SR);
          double ph = 0;
          for (int j = 0; j < d; j++) {
            int idx = p + j;
            if (idx >= b.length) break;
            float u = j / (float) d;
            ph += 2 * Math.PI * (f * (1f + 0.25f * u)) / SR;
            float am = 0.5f + 0.5f * (float) Math.sin(2 * Math.PI * 38 * j / SR);
            float env = (float) Math.sin(Math.PI * u);
            b[idx] += 0.4f * env * am * (float) Math.sin(ph);
          }
          p += d + (int) (0.07f * SR);
        }
        pos = p + (int) ((2f + r.nextFloat() * 4f) * SR);
      }
    }
  }
}
