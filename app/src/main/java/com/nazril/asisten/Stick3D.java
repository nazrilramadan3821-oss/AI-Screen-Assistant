package com.nazril.asisten;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Inti animasi stickman 3D (TANPA Android, hanya Java murni, jadi bisa diuji di komputer).
 * Teks adegan -> Shot (aksi, kamera) -> Frame (daftar garis/lingkaran 2D hasil proyeksi perspektif).
 * Video3D menggambar Frame itu ke Canvas lalu meng-encode ke MP4.
 *
 * Dunia: x = kanan, y = atas, z = ke arah kamera. Satuan meter, tinggi tokoh sekitar 1,8 m.
 *
 * CARA MENAMBAH AKSI BARU:
 *  1) Tambah satu baris di AKSI_KATA ({"kata|kata", "kunci"}).
 *  2) Tambah satu "case" di poseAksi() yang mengisi sudut sendi (lihat contoh tendang / pukul).
 *  3) (Opsional) isi hitWaktu() bila aksi itu mengenai lawan.
 *
 * Aksi yang tersedia: diam, jalan, lari, lompat, salto, tebas, tikam, tendang, tendang_putar, pukul, jatuh.
 * Lawan dapat "diam" (kena serangan lalu roboh/terpental), "jatuh", atau "tangkis" (menahan pedang: adu pedang + percikan).
 * Tema latar (otomatis dari kata di kalimat): abu, malam, senja, salju.
 */
public final class Stick3D {
  private Stick3D() {}

  // ============================================================ vektor kecil
  static final class V {
    final float x, y, z;
    V(float x, float y, float z) { this.x = x; this.y = y; this.z = z; }
    V add(V o) { return new V(x + o.x, y + o.y, z + o.z); }
    V sub(V o) { return new V(x - o.x, y - o.y, z - o.z); }
    V mul(float k) { return new V(x * k, y * k, z * k); }
    float dot(V o) { return x * o.x + y * o.y + z * o.z; }
    V cross(V o) { return new V(y * o.z - z * o.y, z * o.x - x * o.z, x * o.y - y * o.x); }
    float len() { return (float) Math.sqrt(x * x + y * y + z * z); }
    V norm() { float l = len(); return l < 1e-6f ? new V(0, 0, 1) : mul(1f / l); }
    static V lerp(V a, V b, float t) { return a.add(b.sub(a).mul(t)); }
  }

  // ============================================================ keluaran: primitif 2D
  public static final int LINE = 0, DISC = 1, ELLIPSE = 2;

  public static final class Prim {
    public int type;
    public float x1, y1, x2, y2;   // LINE: dua ujung | DISC: (x1,y1) pusat | ELLIPSE: (x1,y1) pusat, (x2,y2) = radius x,y
    public float w;                // LINE: tebal | DISC: radius
    public int color;              // ARGB
    float depth;                   // untuk pengurutan (besar = jauh)
  }

  public static final class Frame {
    public float horizon;                       // y layar garis cakrawala
    public float flash;                         // 0..1 lapisan putih saat benturan
    public float dark;                          // 0..1 lapisan gelap tipis (vignette ringan)
    public float tiltDeg;                       // kemiringan kamera (derajat) untuk dramatis
    public int skyTop = 0xFFE2E2E2, skyBot = 0xFFAEAEAE;   // gradasi langit (atas -> cakrawala)
    public int gndTop = 0xFF9E9E9E, gndBot = 0xFF303030;   // gradasi tanah (cakrawala -> bawah layar)
    public final List<Prim> prims = new ArrayList<>();   // sudah terurut dari yang jauh ke dekat
  }

  // ============================================================ shot / naskah
  public static class Shot {
    public String text = "";
    public float dur = 3f;            // detik
    public String aksiA = "diam";     // diam | jalan | lari | lompat | salto | tebas | tikam | tendang | tendang_putar | pukul | jatuh
    public String aksiB = null;       // lawan (null = tidak ada): diam | jatuh | tangkis
    public boolean pedang = false;
    public boolean slowmo = false;
    public String kamera = "auto";    // auto | samping | orbit | rendah | dekat | atas | ikut | bahu | miring
    public String tema = "abu";       // abu | malam | senja | salju
    public boolean sfx = true;
  }

  /** {kata yang dicari (regex alternatif), kunci aksi}; yang disebut PALING AWAL di kalimat menang. */
  static final String[][] AKSI_KATA = {
      {"tikam|menikam|tikaman|tusuk|menusuk|tusukan", "tikam"},
      {"tendang putar|tendangan putar|tendangan berputar|menendang berputar|tendang berputar", "tendang_putar"},
      {"salto|jungkir balik|akrobat|backflip|berputar di udara", "salto"},
      {"tebas|menebas|tebasan|katana|pedang|memotong|membelah|menyabet|menghunus", "tebas"},
      {"tendang|menendang|tendangan", "tendang"},
      {"pukul|memukul|pukulan|tinju|menonjok|menghantam", "pukul"},
      {"lompat|melompat|loncat|meloncat|terbang|melayang", "lompat"},
      {"lari|berlari|mengejar|kabur|sprint", "lari"},
      {"jalan|berjalan|melangkah|menghampiri|mendekat|berjalan", "jalan"},
      {"jatuh|tumbang|roboh|terkapar|kalah|tewas|mati", "jatuh"},
  };
  static final Pattern[] AKSI_POLA = new Pattern[AKSI_KATA.length];
  static {
    for (int i = 0; i < AKSI_KATA.length; i++) {
      AKSI_POLA[i] = Pattern.compile("(?<![\\p{L}\\p{N}])(" + AKSI_KATA[i][0] + ")(?![\\p{L}\\p{N}])");
    }
  }
  static final Pattern LAWAN = Pattern.compile("(?<![\\p{L}\\p{N}])(lawan\\p{L}*|musuh\\p{L}*|duel|bertarung|pertarungan|melawan|menyerang|serang|petarung|penjahat|vs)(?![\\p{L}\\p{N}])");
  static final Pattern PEDANG = Pattern.compile("(?<![\\p{L}\\p{N}])(pedang|katana|samurai|tebas|menebas|tebasan|menghunus|bilah|ninja|tikam|menikam|tusuk|menusuk|beradu)(?![\\p{L}\\p{N}])");
  static final Pattern TANGKIS = Pattern.compile("(?<![\\p{L}\\p{N}])(tangkis|menangkis|menahan|beradu|adu|berbenturan|bentrok)(?![\\p{L}\\p{N}])");
  static final Pattern T_MALAM = Pattern.compile("(?<![\\p{L}\\p{N}])(malam|gelap|bulan|bintang)(?![\\p{L}\\p{N}])");
  static final Pattern T_SENJA = Pattern.compile("(?<![\\p{L}\\p{N}])(senja|sore|petang|matahari terbenam|membara)(?![\\p{L}\\p{N}])");
  static final Pattern T_SALJU = Pattern.compile("(?<![\\p{L}\\p{N}])(salju|bersalju|musim dingin|es)(?![\\p{L}\\p{N}])");

  /** Satu kalimat -> satu Shot. */
  public static Shot dariKalimat(String kal) {
    Shot s = new Shot();
    s.text = kal == null ? "" : kal.trim();
    String t = s.text.toLowerCase(Locale.ROOT);
    int best = Integer.MAX_VALUE;
    String aksi = "diam";
    for (int i = 0; i < AKSI_POLA.length; i++) {
      java.util.regex.Matcher m = AKSI_POLA[i].matcher(t);
      if (m.find() && m.start() < best) { best = m.start(); aksi = AKSI_KATA[i][1]; }
    }
    boolean duel = LAWAN.matcher(t).find();
    s.pedang = PEDANG.matcher(t).find() || aksi.equals("tebas") || aksi.equals("tikam");
    s.slowmo = t.contains("lambat") || t.contains("slow") || t.contains("slowmo");
    boolean serang = aksi.equals("tebas") || aksi.equals("tikam") || aksi.equals("tendang") || aksi.equals("tendang_putar") || aksi.equals("pukul");
    if (aksi.equals("jatuh") && duel) { s.aksiA = "diam"; s.aksiB = "jatuh"; }
    else { s.aksiA = aksi; s.aksiB = duel || serang ? "diam" : null; }
    if (s.pedang && TANGKIS.matcher(t).find() && (aksi.equals("diam") || aksi.equals("tebas") || aksi.equals("tikam"))) {
      s.aksiA = aksi.equals("tikam") ? "tikam" : "tebas";   // dua pedang beradu: A menyerang, B menahan
      s.aksiB = "tangkis";
    }
    if (T_MALAM.matcher(t).find()) s.tema = "malam";
    else if (T_SENJA.matcher(t).find()) s.tema = "senja";
    else if (T_SALJU.matcher(t).find()) s.tema = "salju";
    if (t.contains("dari atas") || t.contains("udara") || t.contains("burung")) s.kamera = "atas";
    else if (t.contains("dekat") || t.contains("close") || t.contains("wajah") || t.contains("mata")) s.kamera = "dekat";
    else if (t.contains("berputar") || t.contains("mengelilingi") || t.contains("orbit") || t.contains("360")) s.kamera = "orbit";
    else if (t.contains("rendah") || t.contains("dari bawah") || t.contains("menjulang")) s.kamera = "rendah";
    else if (t.contains("dari belakang") || t.contains("bahu")) s.kamera = "bahu";
    else if (t.contains("miring") || t.contains("dramatis")) s.kamera = "miring";
    if (s.aksiA.equals("salto") && s.kamera.equals("atas")) s.kamera = "samping";
    float base = 2.3f + s.text.length() * 0.03f;
    float need = minDurasi(s);
    s.dur = Math.max(need, Math.min(6f, Math.max(2.6f, base)));
    return s;
  }

  /** Teks panjang -> daftar Shot (dipecah per kalimat/baris). */
  public static List<Shot> dariTeks(String naskah) {
    List<Shot> out = new ArrayList<>();
    if (naskah == null) return out;
    for (String k : naskah.split("(?<=[.!?])\\s+|\\n+")) {
      if (k.trim().length() < 2) continue;
      out.add(dariKalimat(k));
    }
    return out;
  }

  /** Durasi minimum shot supaya seluruh aksi (termasuk benturan) sempat tampil. */
  static float minDurasi(Shot s) {
    float k = s.slowmo ? 1f / 0.6f : 1f;
    switch (s.aksiA) {
      case "tebas": return 2.4f * k;
      case "tendang": return 1.9f * k;
      case "pukul": return 1.7f * k;
      case "lompat": return 1.8f;
      case "tikam": return 1.9f * k;
      case "tendang_putar": return 2.2f * k;
      case "salto": return 2.0f;
      case "jatuh": return 2.2f;
      default: return 2.5f;
    }
  }

  /** Detik (dalam waktu aksi, sebelum slow-motion) saat serangan A mengenai sasaran; -1 bila tidak ada. */
  static float hitWaktu(String aksi) {
    switch (aksi) {
      case "tebas": return 1.02f;
      case "tendang": return 0.72f;
      case "pukul": return 0.58f;
      case "tikam": return 0.64f;
      case "tendang_putar": return 0.86f;
      default: return -1f;
    }
  }

  // ============================================================ pose (sudut sendi)
  static final class Pose {
    float hipH = 0.92f;              // tinggi pinggul
    float lean = 0.04f;              // condong badan (+ = ke depan)
    float twist = 0f;                // putaran badan atas
    float fw = 0f, up = 0f;          // geser maju / naik (m)
    boolean grounded = true;         // kaki dipaksa menapak
    float[] aR = {0.15f, 0.15f, 0.25f};   // lengan kanan: {ayun, buka, tekuk siku}
    float[] aL = {0.15f, 0.15f, 0.25f};
    float[] lR = {0.1f, 0.1f, 0.15f};     // kaki kanan: {ayun, buka, tekuk lutut}
    float[] lL = {-0.1f, 0.1f, 0.15f};
    float bladeP = 0f;               // tambahan sudut bilah relatif lengan bawah
    float yawAdd = 0f;               // putaran seluruh badan (rad), untuk tendangan putar
    float flip = 0f;                 // putaran badan ke depan (+) / ke belakang (-) di sekitar pinggul (rad), untuk salto
  }

  static float sat(float x) { return x < 0 ? 0 : (x > 1 ? 1 : x); }
  static float ease(float x) { x = sat(x); return x * x * (3 - 2 * x); }
  static float lerp(float a, float b, float t) { return a + (b - a) * t; }
  static float[] mix(float[] a, float[] b, float t) {
    return new float[]{lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)};
  }
  static void jongkok(Pose p, float c) {   // turunkan pinggul dan tekuk lutut dengan konsisten
    p.hipH = 0.92f * (float) Math.cos(c);
    p.lR = new float[]{c, 0.14f, 2 * c};
    p.lL = new float[]{c, 0.14f, 2 * c};
  }

  static final float[] GARD_R = {0.9f, 0.05f, 1.2f};   // sikap siaga memegang pedang
  static final float[] GARD_L = {0.95f, -0.12f, 1.1f};

  /** Pose tokoh pada waktu tau (detik sejak aksi dimulai). */
  static Pose poseAksi(String aksi, float tau, boolean pedang) {
    Pose p = new Pose();
    float br = (float) Math.sin(tau * 2.4f);
    p.lean = 0.04f + 0.012f * br;
    if (pedang) { p.aR = GARD_R.clone(); p.aL = GARD_L.clone(); jongkok(p, 0.18f + 0.01f * br); p.lR[0] += 0.35f; p.lL[0] -= 0.3f; }
    switch (aksi) {
      case "jalan": case "lari": {
        boolean run = "lari".equals(aksi);
        float f = run ? 2.9f : 1.7f;              // langkah per detik
        float ph = tau * (float) (2 * Math.PI) * f * 0.5f;
        float amp = run ? 0.95f : 0.5f;
        float sR = (float) Math.sin(ph), sL = -sR;
        float cR = (float) Math.cos(ph), cL = -cR;
        p.lR = new float[]{amp * sR, 0.08f, (run ? 1.3f : 0.7f) * Math.max(0f, cR) + 0.1f};
        p.lL = new float[]{amp * sL, 0.08f, (run ? 1.3f : 0.7f) * Math.max(0f, cL) + 0.1f};
        float aa = run ? 0.9f : 0.45f;
        p.aR = new float[]{-aa * sR, 0.1f, run ? 1.5f : 0.35f};
        p.aL = new float[]{-aa * sL, 0.1f, run ? 1.5f : 0.35f};
        if (pedang) { p.aR = GARD_R.clone(); p.aR[0] = 0.5f - 0.2f * sR; p.aL = new float[]{0.6f, -0.1f, 1.2f}; }
        p.lean = run ? 0.32f : 0.1f;
        p.fw = tau * (run ? 4.2f : 1.3f);
        p.up = (run ? 0.07f : 0.025f) * Math.abs(cR);
        p.hipH -= run ? 0.05f : 0.01f;
        break;
      }
      case "lompat": {
        float c = tau % 1.7f;
        if (c < 0.3f) {                              // jongkok bersiap
          float u = ease(c / 0.3f);
          jongkok(p, 0.62f * u);
          p.aR = new float[]{-0.5f * u, 0.2f, 0.4f}; p.aL = p.aR.clone();
          p.lean = 0.04f + 0.4f * u;
        } else if (c < 0.95f) {                      // melayang
          float u = (c - 0.3f) / 0.65f;
          p.grounded = false;
          p.up = 1.35f * 4f * u * (1f - u);
          p.lean = 0.05f;
          float tuck = (float) Math.sin(Math.PI * u);
          p.lR = new float[]{0.2f + 0.7f * tuck, 0.15f, 0.2f + 1.1f * tuck};
          p.lL = new float[]{-0.1f + 0.5f * tuck, 0.15f, 0.2f + 1.0f * tuck};
          p.aR = new float[]{2.7f * (1f - 0.3f * u), 0.35f, 0.15f}; p.aL = new float[]{2.7f * (1f - 0.3f * u), 0.35f, 0.15f};
        } else if (c < 1.2f) {                       // mendarat
          float u = ease((c - 0.95f) / 0.25f);
          jongkok(p, 0.55f * (1f - u * 0.9f));
          p.aR = new float[]{0.4f, 0.5f, 0.3f}; p.aL = p.aR.clone();
          p.lean = 0.35f * (1f - u);
        } else { /* berdiri */ }
        break;
      }
      case "tebas": {
        p.aR = GARD_R.clone(); p.aL = GARD_L.clone();
        float wind = ease(tau / 0.8f);                    // angkat pedang ke belakang atas
        float strike = ease((tau - 0.8f) / 0.24f);        // tebasan cepat
        float rec = ease((tau - 1.2f) / 0.9f);            // kembali siaga
        float s = strike * (1f - rec);
        float w = wind * (1f - strike) + 0.0f;
        float[] up = {3.05f, 0.25f, 0.35f};
        float[] dn = {0.85f, 0.1f, 0.35f};
        float[] aR = mix(GARD_R, up, wind);
        aR = mix(aR, dn, strike);
        aR = mix(aR, GARD_R, rec);
        p.aR = aR;
        float[] upL = {3.0f, -0.05f, 0.4f}, dnL = {0.95f, -0.1f, 0.4f};
        float[] aL = mix(GARD_L, upL, wind);
        aL = mix(aL, dnL, strike);
        aL = mix(aL, GARD_L, rec);
        p.aL = aL;
        float c = 0.2f + 0.35f * wind * (1f - strike) + 0.55f * strike * (1f - rec) + 0.2f * rec * 0f;
        jongkok(p, Math.max(0.16f, 0.12f + 0.25f * wind * (1f - strike) + 0.5f * strike * (1f - rec)));
        p.lean = lerp(0.05f, -0.28f, wind);
        p.lean = lerp(p.lean, 0.55f, strike);
        p.lean = lerp(p.lean, 0.08f, rec);
        p.twist = lerp(0f, -0.55f, wind);
        p.twist = lerp(p.twist, 0.6f, strike);
        p.twist = lerp(p.twist, 0f, rec);
        p.fw = 0.95f * strike * (1f - 0.35f * rec);
        p.lR[0] += 0.5f * s; p.lL[0] -= 0.4f * s;
        break;
      }
      case "tendang": {
        float wind = ease(tau / 0.5f), st = ease((tau - 0.5f) / 0.22f), rec = ease((tau - 1.0f) / 0.5f);
        float k = st * (1f - rec);
        jongkok(p, 0.14f + 0.12f * wind * (1f - st));
        p.lL = new float[]{0.14f + 0.12f * wind, 0.14f, 0.3f};
        p.lR = new float[]{lerp(0.1f, -0.6f, wind * (1f - st)) + 1.5f * k, 0.1f, lerp(0.15f, 1.3f, wind * (1f - st)) + 0.1f * k};
        p.lean = 0.04f - 0.15f * wind * (1f - st) - 0.3f * k;
        p.aR = new float[]{0.4f + 0.8f * k, 0.5f + 0.4f * k, 0.8f}; p.aL = new float[]{0.7f - 0.5f * k, 0.6f + 0.5f * k, 0.9f};
        p.twist = 0.3f * k;
        p.fw = 0.5f * st * (1f - 0.5f * rec);
        p.up = 0.05f * k;
        break;
      }
      case "pukul": {
        float wind = ease(tau / 0.45f), st = ease((tau - 0.45f) / 0.14f), rec = ease((tau - 0.95f) / 0.5f);
        float k = st * (1f - rec);
        jongkok(p, 0.2f);
        p.lR[0] += 0.4f; p.lL[0] -= 0.35f;
        p.aL = new float[]{1.1f, -0.1f, 1.6f};
        p.aR = mix(new float[]{1.1f, 0.05f, 1.6f}, new float[]{-0.5f, 0.2f, 2.0f}, wind * (1f - st));
        p.aR = mix(p.aR, new float[]{1.55f, 0.02f, 0.05f}, k);
        p.twist = lerp(0f, -0.5f, wind * (1f - st)) + 0.6f * k;
        p.lean = 0.08f + 0.3f * k;
        p.fw = 0.4f * st * (1f - 0.6f * rec);
        break;
      }
      case "tikam": {
        float wind = ease(tau / 0.5f), st = ease((tau - 0.5f) / 0.16f), rec = ease((tau - 0.95f) / 0.7f);
        float k = st * (1f - rec);
        float[] pull = {-0.35f, 0.08f, 1.85f}, thr = {1.5f, 0.02f, 0.0f};
        float[] aR = mix(GARD_R, pull, wind);
        aR = mix(aR, thr, st); aR = mix(aR, GARD_R, rec);
        p.aR = aR;
        float[] pullL = {-0.2f, -0.1f, 1.7f}, thrL = {1.5f, -0.12f, 0.05f};
        float[] aL = mix(GARD_L, pullL, wind);
        aL = mix(aL, thrL, st); aL = mix(aL, GARD_L, rec);
        p.aL = aL;
        jongkok(p, 0.2f + 0.1f * wind * (1f - st) + 0.28f * k);
        p.lean = lerp(0.05f, -0.12f, wind);
        p.lean = lerp(p.lean, 0.38f, st);
        p.lean = lerp(p.lean, 0.08f, rec);
        p.twist = lerp(0f, -0.35f, wind);
        p.twist = lerp(p.twist, 0.25f, st);
        p.twist = lerp(p.twist, 0f, rec);
        p.fw = 1.05f * st * (1f - 0.4f * rec);
        p.lR[0] += 0.55f * k; p.lL[0] -= 0.45f * k;
        break;
      }
      case "tendang_putar": {
        float wind = ease(tau / 0.35f), spin = ease((tau - 0.35f) / 0.5f);
        float ext = ease((tau - 0.72f) / 0.13f), rec = ease((tau - 1.0f) / 0.55f);
        float k = ext * (1f - rec);
        float ready = wind * (1f - spin);
        p.yawAdd = lerp(0f, -0.6f, wind);
        p.yawAdd = lerp(p.yawAdd, 6.2832f, spin);          // satu putaran penuh = menghadap lawan lagi
        jongkok(p, 0.16f + 0.1f * ready);
        p.lL = new float[]{0.2f, 0.14f, 0.35f};
        p.lR = new float[]{0.1f + 0.4f * ready + 1.35f * k, 0.12f, (0.15f + 1.05f * ready) * (1f - k) + 0.05f * k};
        p.aR = new float[]{1.0f, 1.1f, 0.3f};
        p.aL = new float[]{1.0f, 1.1f, 0.3f};
        p.lean = lerp(0.04f, -0.22f, k);
        p.up = 0.06f * k;
        break;
      }
      case "salto": {
        float c = tau;
        if (c < 0.3f) {                              // jongkok bersiap
          float u = ease(c / 0.3f);
          jongkok(p, 0.6f * u);
          p.aR = new float[]{-0.6f * u, 0.2f, 0.3f}; p.aL = p.aR.clone();
          p.lean = 0.04f + 0.2f * u;
        } else if (c < 1.15f) {                      // melayang sambil memutar ke belakang
          float u = (c - 0.3f) / 0.85f;
          float tuck = (float) Math.sin(Math.PI * u);
          p.grounded = false;
          p.up = 1.5f * 4f * u * (1f - u);
          p.flip = -6.2832f * ease(u);
          p.fw = -0.9f * u;
          p.lR = new float[]{0.2f + 1.2f * tuck, 0.15f, 0.2f + 1.5f * tuck};
          p.lL = new float[]{0.1f + 1.2f * tuck, 0.15f, 0.2f + 1.5f * tuck};
          p.aR = new float[]{0.2f + 1.0f * tuck, 0.2f, 0.8f * tuck}; p.aL = p.aR.clone();
          p.lean = 0.05f;
        } else {                                     // mendarat
          float u = ease((c - 1.15f) / 0.25f);
          jongkok(p, 0.5f * (1f - u * 0.85f));
          p.aR = new float[]{0.4f, 0.5f, 0.3f}; p.aL = p.aR.clone();
          p.lean = 0.3f * (1f - u);
          p.fw = -0.9f;
        }
        break;
      }
      case "jatuh": {
        float c = ease((tau - 0.15f) / 0.3f);        // terkena, tersentak
        float d = ease((tau - 0.45f) / 0.65f);       // roboh
        p.aR = mix(new float[]{0.15f, 0.15f, 0.25f}, new float[]{2.2f, 0.9f, 0.3f}, c);
        p.aL = p.aR.clone();
        p.lean = lerp(0.04f, -0.5f, c);
        p.lean = lerp(p.lean, -1.45f, d);
        jongkok(p, 0.2f * d);
        p.lR[0] = 0.5f * d; p.lL[0] = -0.2f * d;
        p.hipH = lerp(0.92f, 0.34f, d);
        p.grounded = false;
        p.up = 0f;
        p.fw = -1.1f * d - 0.25f * c;
        p.hipH = lerp(p.hipH, 0.26f, d);
        break;
      }
      default: break;   // diam
    }
    return p;
  }

  /** Aksi lawan: bereaksi ketika serangan A mengenai di waktu hit. */
  static Pose poseLawan(String aksiB, String aksiA, float tau, boolean pedang) {
    float hit = hitWaktu(aksiA);
    if ("jatuh".equals(aksiB)) return poseAksi("jatuh", tau, pedang);
    if ("tangkis".equals(aksiB)) {                 // menahan pedang: bilah miring ke depan-atas, lalu terdorong sedikit
      Pose p = poseAksi("diam", tau, true);
      float h = hit < 0 ? 0.8f : hit;
      float a = ease((tau - (h - 0.45f)) / 0.4f), r = ease((tau - h) / 0.5f);
      p.aR = mix(GARD_R, new float[]{1.25f, 0.05f, 1.0f}, a);
      p.aR = mix(p.aR, GARD_R, r);
      p.aL = mix(GARD_L, new float[]{1.3f, -0.12f, 0.95f}, a);
      p.aL = mix(p.aL, GARD_L, r);
      float rc = ease((tau - h) / 0.12f) * (1f - r);
      p.fw = -0.3f * rc;
      p.lean = lerp(0.04f, -0.2f, rc);
      return p;
    }
    if (hit < 0 || tau < hit) return poseAksi("diam", tau, pedang);
    float k = tau - hit;
    if ("tebas".equals(aksiA) || "tikam".equals(aksiA) || "tendang_putar".equals(aksiA)) return poseAksi("jatuh", k + 0.15f, pedang);   // kena telak: tersentak lalu roboh
    Pose p = poseAksi("diam", tau, false);
    float e = ease(k / 0.18f), r = ease((k - 0.25f) / 0.6f);
    p.aR = mix(p.aR, new float[]{2.0f, 0.8f, 0.3f}, e * (1f - 0.75f * r));
    p.aL = p.aR.clone();
    p.lean = lerp(0.04f, -0.55f, e * (1f - r * 0.7f));
    p.fw = -0.6f * e * (1f - 0.3f * r);
    p.up = 0.05f * e;
    return p;
  }

  // ============================================================ kerangka (forward kinematics)
  static final int HIP = 0, CHEST = 1, NECK = 2, HEAD = 3, SHR = 4, ELR = 5, HAR = 6, SHL = 7, ELL = 8, HAL = 9,
      HPR = 10, KNR = 11, FTR = 12, HPL = 13, KNL = 14, FTL = 15, SW0 = 16, SW1 = 17, N = 18;
  static final float THIGH = 0.46f, SHIN = 0.46f, UARM = 0.30f, FARM = 0.28f, SPINE = 0.56f, HEADR = 0.13f, BLADE = 1.05f;

  static V limb(V right, V fwd, float side, float pitch, float roll) {
    float cr = (float) Math.cos(roll), sr = (float) Math.sin(roll), cp = (float) Math.cos(pitch), sp = (float) Math.sin(pitch);
    return right.mul(side * sr).add(new V(0, -cr * cp, 0)).add(fwd.mul(cr * sp));
  }

  static V[] kerangka(Pose p, V root, float yaw) {
    V[] j = new V[N];
    yaw += p.yawAdd;
    V right0 = new V((float) Math.cos(yaw), 0, -(float) Math.sin(yaw));
    V fwd0 = new V((float) Math.sin(yaw), 0, (float) Math.cos(yaw));
    float yu = yaw + p.twist;
    V right1 = new V((float) Math.cos(yu), 0, -(float) Math.sin(yu));
    V fwd1 = new V((float) Math.sin(yu), 0, (float) Math.cos(yu));
    V up = new V(0, 1, 0);
    V hip = root.add(fwd0.mul(p.fw)).add(new V(0, p.hipH + p.up, 0));
    j[HIP] = hip;
    V sp = up.mul((float) Math.cos(p.lean)).add(fwd0.mul((float) Math.sin(p.lean))).norm();
    V neck = hip.add(sp.mul(SPINE));
    j[CHEST] = hip.add(sp.mul(SPINE * 0.85f));
    j[NECK] = neck;
    j[HEAD] = neck.add(sp.mul(0.17f)).add(fwd0.mul(0.02f));
    j[SHR] = j[CHEST].add(right1.mul(0.2f));
    j[SHL] = j[CHEST].sub(right1.mul(0.2f));
    j[ELR] = j[SHR].add(limb(right1, fwd1, 1, p.aR[0], p.aR[1]).mul(UARM));
    j[HAR] = j[ELR].add(limb(right1, fwd1, 1, p.aR[0] + p.aR[2], p.aR[1] * 0.5f).mul(FARM));
    j[ELL] = j[SHL].add(limb(right1, fwd1, -1, p.aL[0], p.aL[1]).mul(UARM));
    j[HAL] = j[ELL].add(limb(right1, fwd1, -1, p.aL[0] + p.aL[2], p.aL[1] * 0.5f).mul(FARM));
    j[HPR] = hip.add(right0.mul(0.1f));
    j[HPL] = hip.sub(right0.mul(0.1f));
    j[KNR] = j[HPR].add(limb(right0, fwd0, 1, p.lR[0], p.lR[1]).mul(THIGH));
    j[FTR] = j[KNR].add(limb(right0, fwd0, 1, p.lR[0] - p.lR[2], p.lR[1] * 0.5f).mul(SHIN));
    j[KNL] = j[HPL].add(limb(right0, fwd0, -1, p.lL[0], p.lL[1]).mul(THIGH));
    j[FTL] = j[KNL].add(limb(right0, fwd0, -1, p.lL[0] - p.lL[2], p.lL[1] * 0.5f).mul(SHIN));
    V bd = limb(right1, fwd1, 1, p.aR[0] + p.aR[2] + p.bladeP, p.aR[1] * 0.5f).norm();
    j[SW0] = j[HAR].sub(bd.mul(0.12f));
    j[SW1] = j[HAR].add(bd.mul(BLADE));
    if (Math.abs(p.flip) > 1e-4f) {      // salto: putar semua sendi di sekitar pinggul pada sumbu kanan
      V piv = hip.add(new V(0, 0.05f, 0));
      float cf = (float) Math.cos(p.flip), sf = (float) Math.sin(p.flip);
      for (int i = 0; i < N; i++) {
        V v = j[i].sub(piv);
        j[i] = piv.add(v.mul(cf)).add(right0.cross(v).mul(sf)).add(right0.mul(right0.dot(v) * (1f - cf)));
      }
    }
    if (p.grounded) {
      float low = Math.min(j[FTR].y, j[FTL].y);
      V d = new V(0, -low, 0);
      for (int i = 0; i < N; i++) j[i] = j[i].add(d);
    }
    return j;
  }

  // ============================================================ kamera
  static final class Cam {
    V pos, fwd, right, up;
    float focal, cx, cy, roll;
    void look(V pos, V target, float rollRad, int W, int H, float hfovDeg) {
      this.pos = pos;
      fwd = target.sub(pos).norm();
      V r = fwd.cross(new V(0, 1, 0));
      right = r.len() < 1e-4f ? new V(1, 0, 0) : r.norm();
      up = right.cross(fwd).norm();
      if (Math.abs(rollRad) > 1e-4f) {
        float c = (float) Math.cos(rollRad), s = (float) Math.sin(rollRad);
        V nr = right.mul(c).add(up.mul(s)), nu = up.mul(c).sub(right.mul(s));
        right = nr; up = nu;
      }
      focal = 0.5f * W / (float) Math.tan(Math.toRadians(hfovDeg) / 2);
      cx = W / 2f; cy = H / 2f;
    }
    boolean proj(V p, float[] o) {
      V d = p.sub(pos);
      float z = d.dot(fwd);
      if (z < 0.15f) return false;
      o[0] = cx + focal * d.dot(right) / z;
      o[1] = cy - focal * d.dot(up) / z;
      o[2] = z;
      return true;
    }
  }

  // ============================================================ penyusun frame
  static final int HITAM = 0xFF060606, ABU = 0xFF5E5E5E, PERAK = 0xFFEDEDED, GAGANG = 0xFF161616;

  static final class Aktor { V root; float yaw; Pose pose; V[] j; int warna; boolean pedang; }

  static float rnd(int i) {   // pseudo-acak deterministik 0..1
    int h = i * 374761393 + 668265263;
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) & 0xFFFF) / 65535f;
  }

  /** {langitAtas, langitBawah, tanahAtas, tanahBawah, warnaA, warnaB} menurut tema. */
  static int[] tema(String t) {
    if ("malam".equals(t)) return new int[]{0xFF05070F, 0xFF1B2440, 0xFF222A44, 0xFF05060C, 0xFFF4F4F4, 0xFF8A93B0};
    if ("senja".equals(t)) return new int[]{0xFF3B0D0D, 0xFFF08A4B, 0xFF5A2A1E, 0xFF140808, 0xFF0A0505, 0xFF3A1C1C};
    if ("salju".equals(t)) return new int[]{0xFFF5F8FF, 0xFFC9D6EA, 0xFFE8EEF8, 0xFF8794AD, HITAM, ABU};
    return new int[]{0xFFE2E2E2, 0xFFAEAEAE, 0xFF9E9E9E, 0xFF303030, HITAM, ABU};
  }

  /** Jarak tiap petarung dari titik tengah (m): serangan jarak dekat butuh lawan yang benar-benar terjangkau. */
  static float jarakDuel(String aksi) {
    switch (aksi) {
      case "tebas": return 1.25f;
      case "tikam": return 1.15f;
      case "tendang": return 0.85f;
      case "tendang_putar": return 0.75f;
      case "pukul": return 0.8f;
      default: return 1.7f;
    }
  }

  /** Jendela waktu (detik aksi) saat bayangan gerak (afterimage) tampil; null = tidak ada. */
  static float[] jendelaBayangan(String aksi) {
    switch (aksi) {
      case "tebas": return new float[]{0.78f, 1.3f};
      case "tikam": return new float[]{0.45f, 0.95f};
      case "tendang": return new float[]{0.45f, 0.95f};
      case "tendang_putar": return new float[]{0.3f, 1.1f};
      case "pukul": return new float[]{0.4f, 0.85f};
      case "salto": return new float[]{0.3f, 1.2f};
      case "lompat": return new float[]{0.3f, 1.0f};
      case "lari": return new float[]{0f, 999f};
      default: return null;
    }
  }

  /** Kekuatan garis kecepatan di layar (0..1). */
  static float garisKecepatan(String aksi, float tau) {
    switch (aksi) {
      case "lari": return 1f;
      case "salto": return (tau > 0.3f && tau < 1.2f) ? 0.8f : 0f;
      case "lompat": return (tau > 0.3f && tau < 1.0f) ? 0.6f : 0f;
      case "tebas": return (tau > 0.85f && tau < 1.25f) ? 0.7f : 0f;
      case "tikam": return (tau > 0.5f && tau < 0.85f) ? 0.7f : 0f;
      case "tendang_putar": return (tau > 0.4f && tau < 0.95f) ? 0.7f : 0f;
      default: return 0f;
    }
  }

  /** Bangun satu frame. idx = nomor shot (untuk variasi kamera), t = detik sejak shot dimulai. */
  public static Frame frame(Shot s, int idx, float t, int W, int H) {
    Frame fr = new Frame();
    int[] tc = tema(s.tema);
    fr.skyTop = tc[0]; fr.skyBot = tc[1]; fr.gndTop = tc[2]; fr.gndBot = tc[3];
    float tau = s.slowmo ? t * 0.6f : t;
    String aksi = s.aksiA;
    boolean duel = s.aksiB != null;
    boolean jalan = "jalan".equals(aksi) || "lari".equals(aksi);
    boolean parry = duel && "tangkis".equals(s.aksiB);

    // ---- tokoh
    Aktor A = new Aktor(), B = null;
    A.pedang = s.pedang; A.warna = tc[4];
    float sep = jarakDuel(aksi);
    if (duel) {
      A.root = new V(-sep, 0, 0); A.yaw = (float) Math.PI / 2;
      B = new Aktor(); B.root = new V(sep, 0, 0); B.yaw = -(float) Math.PI / 2; B.warna = tc[5]; B.pedang = s.pedang;
      A.pose = poseAksi(aksi, tau, s.pedang);
      B.pose = poseLawan(s.aksiB, aksi, tau, s.pedang);
      if (jalan) A.pose.fw = Math.min(A.pose.fw, sep * 2f - 1.2f);   // mendekat, berhenti di jarak 1,2 m
    } else {
      A.yaw = jalan ? (float) Math.PI / 2 : 0.55f;
      A.root = jalan ? new V(-2.2f, 0, 0) : new V(0, 0, 0);
      A.pose = poseAksi(aksi, tau, s.pedang);
    }
    A.j = kerangka(A.pose, A.root, A.yaw);
    if (B != null) B.j = kerangka(B.pose, B.root, B.yaw);

    // ---- titik benturan
    float hitT = hitWaktu(aksi);
    float sinceHit = hitT < 0 ? -1f : tau - hitT;
    V impact = null;
    if (hitT >= 0) {
      if (parry) {
        impact = kerangka(poseAksi(aksi, hitT, s.pedang), A.root, A.yaw)[SW1];
      } else if (duel) {
        Pose ph = poseLawan(s.aksiB, aksi, hitT, s.pedang);
        impact = kerangka(ph, B.root, B.yaw)[CHEST];
      } else {
        impact = kerangka(poseAksi(aksi, hitT, s.pedang), A.root, A.yaw)[SW1];
      }
    }

    // ---- kamera
    V mid = duel ? A.j[HIP].add(B.j[HIP]).mul(0.5f) : A.j[HIP];
    mid = new V(mid.x, 1.0f, mid.z);
    String mode = s.kamera;
    if ("auto".equals(mode)) {
      if (jalan && !duel) mode = "ikut";
      else {
        String[] pilih = {"samping", "rendah", "orbit", "dekat", "bahu", "miring", "atas"};
        mode = pilih[Math.abs(idx) % pilih.length];
      }
    }
    if ("bahu".equals(mode) && !duel) mode = "samping";
    float prog = sat(t / Math.max(0.5f, s.dur));
    V camPos, target = mid;
    float hfov = 58f, roll = 0f;
    switch (mode) {
      case "orbit": {
        float a = 0.35f + 1.1f * prog * (idx % 2 == 0 ? 1 : -1);
        float r = duel ? 5.4f : 4.0f;
        camPos = new V(mid.x + r * (float) Math.sin(a), 1.5f, mid.z + r * (float) Math.cos(a));
        break;
      }
      case "rendah":
        camPos = new V(mid.x - 1.2f + 0.8f * prog, 0.25f, duel ? 4.2f : 3.0f);
        target = new V(mid.x, 1.35f, 0);
        hfov = 66f; roll = 0.05f;
        break;
      case "dekat": {
        V foc = A.j[HEAD];
        if (impact != null && sinceHit > -0.5f) foc = V.lerp(A.j[HEAD], impact, 0.5f);
        camPos = new V(foc.x + 1.3f - 0.25f * prog, foc.y + 0.1f, foc.z + 1.7f);
        target = new V(foc.x, foc.y - 0.1f, foc.z);
        hfov = 52f;
        break;
      }
      case "atas":
        camPos = new V(mid.x + 0.6f, 5.6f - 0.8f * prog, 3.6f);
        target = new V(mid.x, 0.5f, 0);
        hfov = 60f;
        break;
      case "ikut":
        camPos = new V(mid.x + 0.2f, 1.2f, 3.9f);
        target = new V(mid.x + 0.6f, 1.0f, 0);
        break;
      case "bahu":   // dari balik bahu petarung A, menatap lawan
        camPos = new V(A.root.x - 1.6f - 0.3f * prog, 1.75f, 0.85f);
        target = new V(mid.x + 0.9f, 1.2f, 0);
        hfov = 52f;
        break;
      case "miring": {   // sudut miring (dutch angle)
        float r = (duel ? 5.6f : 4.0f) - 0.8f * prog;
        camPos = new V(mid.x + 0.6f, 1.0f, r);
        target = new V(mid.x, 1.0f, 0);
        hfov = 62f; roll = 0.28f * (idx % 2 == 0 ? 1 : -1);
        break;
      }
      default: {   // samping dengan dolly masuk pelan
        float r = (duel ? 6.2f : 4.4f) - 0.9f * prog;
        camPos = new V(mid.x + 0.4f, 1.25f, r);
        target = new V(mid.x, 1.0f, 0);
      }
    }
    // getaran saat benturan
    float shake = 0f;
    if (sinceHit >= 0 && sinceHit < 0.5f) shake = (1f - sinceHit / 0.5f);
    if (shake > 0) {
      float a = 0.07f * shake * shake;
      camPos = camPos.add(new V((rnd((int) (t * 60)) - 0.5f) * a, (rnd((int) (t * 60) + 7) - 0.5f) * a, 0));
      roll += (rnd((int) (t * 60) + 3) - 0.5f) * 0.03f * shake;
    }
    // sedikit zoom-in dramatis tepat sebelum benturan
    if (sinceHit > -0.35f && sinceHit < 0.3f) hfov *= 1f - 0.16f * (float) Math.sin(Math.PI * sat((sinceHit + 0.35f) / 0.65f));
    Cam cam = new Cam();
    cam.look(camPos, target, roll, W, H, hfov);
    fr.tiltDeg = (float) Math.toDegrees(roll);

    // ---- cakrawala
    float[] o = new float[3];
    V dirH = new V(cam.fwd.x, 0, cam.fwd.z).norm();
    fr.horizon = cam.proj(cam.pos.add(dirH.mul(400f)), o) ? o[1] : (cam.fwd.y > 0 ? H * 2f : -H);

    List<Prim> list = new ArrayList<>();
    tambahLatar(list, cam, s.tema);

    // ---- bayangan gerak (afterimage) di belakang petarung A
    float[] jw = jendelaBayangan(aksi);
    if (jw != null && tau >= jw[0] && tau <= jw[1] + 0.25f) {
      for (int g = 3; g >= 1; g--) {
        float tg = tau - g * 0.04f;
        if (tg < 0f) continue;
        Aktor G = new Aktor();
        G.root = A.root; G.yaw = A.yaw; G.warna = A.warna; G.pedang = A.pedang;
        G.pose = poseAksi(aksi, tg, s.pedang);
        if (jalan && duel) G.pose.fw = Math.min(G.pose.fw, sep * 2f - 1.2f);
        G.j = kerangka(G.pose, G.root, G.yaw);
        tambahTokoh(list, cam, G, o, 0.36f - 0.1f * (g - 1), true, 0.15f * g);
      }
    }
    tambahTokoh(list, cam, A, o, 1f, false, 0f);
    if (B != null) tambahTokoh(list, cam, B, o, 1f, false, 0f);

    // jejak bilah: ekor ujung pedang dari beberapa waktu ke belakang
    boolean bilahSerang = ("tebas".equals(aksi) || "tikam".equals(aksi)) && hitT >= 0;
    if (bilahSerang && tau > hitT - 0.28f && tau < hitT + 0.45f) {
      V prev = null;
      for (int i = 10; i >= 0; i--) {
        float tt = tau - i * 0.018f;
        if (tt < hitT - 0.3f) continue;
        V tip = kerangka(poseAksi(aksi, tt, true), A.root, A.yaw)[SW1];
        if (prev != null) {
          float[] a = new float[3], b = new float[3];
          if (cam.proj(prev, a) && cam.proj(tip, b)) {
            float fade = 1f - i / 11f;
            float age = sat(1f - Math.max(0f, tau - hitT) / 0.45f);
            Prim p = new Prim();
            p.type = LINE; p.x1 = a[0]; p.y1 = a[1]; p.x2 = b[0]; p.y2 = b[1];
            p.w = Math.max(2f, cam.focal * 0.06f * fade / b[2]);
            p.color = ((int) (230 * fade * age) << 24) | 0xFFFFFF;
            p.depth = b[2] - 0.5f;
            list.add(p);
          }
        }
        prev = tip;
      }
    }
    // debu langkah saat berlari
    if ("lari".equals(aksi) && !duel) {
      float step = 0.345f;
      int cur = (int) (tau / step);
      V fw0 = new V((float) Math.sin(A.yaw), 0, (float) Math.cos(A.yaw)), rt0 = new V((float) Math.cos(A.yaw), 0, -(float) Math.sin(A.yaw));
      for (int k = 0; k < 5; k++) {
        int n = cur - k;
        if (n < 0) continue;
        float age = tau - n * step;
        if (age > 0.7f) continue;
        V base = A.root.add(fw0.mul(4.2f * n * step)).add(rt0.mul(n % 2 == 0 ? 0.1f : -0.1f));
        for (int q = 0; q < 2; q++) {
          float[] a = new float[3];
          V pos = base.add(new V((q == 0 ? -1 : 1) * 0.1f * age * 3f, 0.05f + 0.25f * age, 0.04f * q));
          if (cam.proj(pos, a)) {
            Prim p = new Prim();
            p.type = DISC; p.x1 = a[0]; p.y1 = a[1];
            p.w = cam.focal * (0.05f + 0.14f * age) / a[2];
            p.color = ((int) (150 * (1f - age / 0.7f)) << 24) | 0xE8E8E8;
            p.depth = a[2] + 0.2f;
            list.add(p);
          }
        }
      }
    }
    // serpihan tanah / debu
    if (impact != null && !parry && sinceHit >= 0 && sinceHit < 1.2f) {
      for (int i = 0; i < 16; i++) {
        float vx = (rnd(i) - 0.5f) * 5f, vy = 1.5f + rnd(i + 40) * 3.5f, vz = (rnd(i + 80) - 0.5f) * 3f;
        float k = sinceHit;
        float yy = Math.max(0.02f, 0.2f + vy * k - 4.9f * k * k);
        V pos = new V(impact.x + vx * k * 0.6f, yy, impact.z + vz * k * 0.6f);
        float[] a = new float[3];
        if (cam.proj(pos, a)) {
          Prim p = new Prim();
          p.type = DISC; p.x1 = a[0]; p.y1 = a[1];
          p.w = cam.focal * (0.025f + rnd(i + 120) * 0.04f) / a[2];
          p.color = (i % 3 == 0 ? 0xFF2A2A2A : (i % 3 == 1 ? 0xFF8A8A8A : 0xFFD0D0D0));
          p.depth = a[2];
          list.add(p);
        }
      }
    }
    // garis kecepatan radial + kilatan (serangan mengenai badan)
    if (impact != null && !parry && sinceHit > -0.03f && sinceHit < 0.3f) {
      float[] a = new float[3];
      if (cam.proj(impact, a)) {
        float k = sat((sinceHit + 0.03f) / 0.33f);
        for (int i = 0; i < 22; i++) {
          float ang = (float) (i / 22.0 * Math.PI * 2) + rnd(i) * 0.2f;
          float r0 = cam.focal * (0.12f + 0.5f * k) * (0.6f + rnd(i + 9));
          float r1 = r0 + cam.focal * (0.25f + rnd(i + 5) * 0.4f) * (1f - 0.4f * k);
          Prim p = new Prim();
          p.type = LINE;
          p.x1 = a[0] + (float) Math.cos(ang) * r0; p.y1 = a[1] + (float) Math.sin(ang) * r0;
          p.x2 = a[0] + (float) Math.cos(ang) * r1; p.y2 = a[1] + (float) Math.sin(ang) * r1;
          p.w = 2f + rnd(i + 2) * cam.focal * 0.012f;
          p.color = ((int) (230 * (1f - k)) << 24) | (i % 2 == 0 ? 0xFFFFFF : 0x000000);
          p.depth = -1f;   // paling depan
          list.add(p);
        }
        fr.flash = Math.max(fr.flash, (float) Math.pow(1f - k, 2.0));
      }
    }
    // percikan adu pedang
    if (parry && impact != null && sinceHit > -0.02f && sinceHit < 0.4f) {
      float[] a = new float[3];
      if (cam.proj(impact, a)) {
        float k = sat((sinceHit + 0.02f) / 0.42f);
        for (int i = 0; i < 20; i++) {
          float ang = rnd(i + 11) * 6.2832f;
          float r0 = cam.focal * (0.03f + 0.22f * k) * (0.5f + rnd(i + 3));
          float r1 = r0 + cam.focal * (0.05f + 0.2f * rnd(i + 17)) * (1f - 0.5f * k);
          Prim p = new Prim();
          p.type = LINE;
          p.x1 = a[0] + (float) Math.cos(ang) * r0; p.y1 = a[1] + (float) Math.sin(ang) * r0;
          p.x2 = a[0] + (float) Math.cos(ang) * r1; p.y2 = a[1] + (float) Math.sin(ang) * r1;
          p.w = 2f + rnd(i + 23) * cam.focal * 0.006f;
          p.color = ((int) (255 * (1f - k)) << 24) | (i % 3 == 0 ? 0xFFFFFF : 0xFFD27A);
          p.depth = -1f;
          list.add(p);
        }
        Prim ring = new Prim();
        ring.type = DISC; ring.x1 = a[0]; ring.y1 = a[1];
        ring.w = cam.focal * (0.05f + 0.1f * k) / Math.max(0.5f, a[2]);
        ring.color = ((int) (200 * (1f - k)) << 24) | 0xFFF2C0;
        ring.depth = -1.5f;
        list.add(ring);
        fr.flash = Math.max(fr.flash, 0.45f * (float) Math.pow(1f - k, 2.0));
      }
    }
    // garis kecepatan di layar (searah gerak, ke kiri)
    float sl = garisKecepatan(aksi, tau);
    if (sl > 0.05f) {
      for (int i = 0; i < 16; i++) {
        float y = H * rnd(i + 200);
        float len = W * (0.18f + 0.3f * rnd(i + 230));
        float spd = W * (2.2f + 2f * rnd(i + 260));
        float x = W * 1.4f - ((t * spd + rnd(i + 290) * W * 2f) % (W * 1.8f));
        Prim p = new Prim();
        p.type = LINE; p.x1 = x; p.y1 = y; p.x2 = x + len; p.y2 = y;
        p.w = 1.5f + 3f * rnd(i + 320);
        p.color = ((int) (110 * sl) << 24) | 0xFFFFFF;
        p.depth = -3f;
        list.add(p);
      }
    }
    // potongan adegan: kilatan putih singkat saat pindah shot
    if (idx > 0 && t < 0.12f) fr.flash = Math.max(fr.flash, 0.5f * (1f - t / 0.12f));
    java.util.Collections.sort(list, (x, y) -> Float.compare(y.depth, x.depth));
    fr.prims.addAll(list);
    fr.dark = "malam".equals(s.tema) ? 0.35f : 0.22f;
    return fr;
  }

  static Prim garis(V a, V b, float lebar, int warna, Cam cam, float[] oa, float[] ob) {
    if (!cam.proj(a, oa) || !cam.proj(b, ob)) return null;
    Prim p = new Prim();
    p.type = LINE;
    p.x1 = oa[0]; p.y1 = oa[1]; p.x2 = ob[0]; p.y2 = ob[1];
    p.w = Math.max(2f, cam.focal * lebar / ((oa[2] + ob[2]) * 0.5f));
    p.color = warna;
    p.depth = (oa[2] + ob[2]) * 0.5f;
    return p;
  }

  /** Garis di dunia yang dipotong pada bidang dekat kamera, supaya garis tanah panjang tetap tergambar. */
  static Prim garisDunia(V p0, V p1, float lebar, int warna, Cam cam, float[] oa, float[] ob) {
    final float NEAR = 0.3f;
    float d0 = p0.sub(cam.pos).dot(cam.fwd), d1 = p1.sub(cam.pos).dot(cam.fwd);
    if (d0 < NEAR && d1 < NEAR) return null;
    V a = p0, b = p1;
    if (d0 < NEAR) a = V.lerp(p0, p1, (NEAR - d0) / (d1 - d0));
    else if (d1 < NEAR) b = V.lerp(p1, p0, (NEAR - d1) / (d0 - d1));
    return garis(a, b, lebar, warna, cam, oa, ob);
  }

  /** Latar: garis tanah berperspektif (kesan kedalaman) dan beberapa pilar jauh. */
  static void tambahLatar(List<Prim> out, Cam cam, String tema) {
    float[] a = new float[3], b = new float[3];
    boolean gelap = "malam".equals(tema) || "senja".equals(tema);
    int gc = gelap ? 0x1CFFFFFF : 0x22000000;
    for (int i = -10; i <= 10; i++) {
      Prim p = garisDunia(new V(i * 1.5f, 0, -14f), new V(i * 1.5f, 0, 16f), 0.01f, gc, cam, a, b);
      if (p != null) { p.w = Math.max(1.5f, p.w * 0.5f); p.depth = 900f; out.add(p); }
    }
    for (int k = -9; k <= 10; k++) {
      Prim p = garisDunia(new V(-16f, 0, k * 1.5f), new V(16f, 0, k * 1.5f), 0.01f, gc, cam, a, b);
      if (p != null) { p.w = Math.max(1.5f, p.w * 0.5f); p.depth = 900f; out.add(p); }
    }
    int pil = "malam".equals(tema) ? 0xCC0B0F1A : ("senja".equals(tema) ? 0xCC1A0A0A : 0x99202020);
    float[][] ps = {{-6.5f, -7f}, {7.5f, -9f}, {-11f, -12f}, {12.5f, -13f}};
    for (float[] q : ps) {
      Prim p = garis(new V(q[0], 0, q[1]), new V(q[0], 9f, q[1]), 0.5f, pil, cam, a, b);
      if (p != null) { p.depth = 800f + (-q[1]); out.add(p); }
    }
  }

  static void tambahTokoh(List<Prim> out, Cam cam, Aktor a, float[] tmp) {
    tambahTokoh(out, cam, a, tmp, 1f, false, 0f);
  }

  static int alpha(int col, float k) {
    int al = (int) (((col >>> 24) & 0xFF) * Math.max(0f, Math.min(1f, k)));
    return (al << 24) | (col & 0xFFFFFF);
  }

  /** hantu = true: salinan transparan untuk bayangan gerak (tanpa bayangan tanah). dOff = geser kedalaman. */
  static void tambahTokoh(List<Prim> out, Cam cam, Aktor a, float[] tmp, float al, boolean hantu, float dOff) {
    V[] j = a.j;
    float[] pa = new float[3], pb = new float[3];
    if (!hantu) {   // bayangan di tanah
      V g = new V(j[HIP].x, 0, j[HIP].z);
      float tinggi = Math.max(0f, j[HIP].y - 0.9f);
      float rad = 0.45f + 0.15f * tinggi;
      float[] c = new float[3], e1 = new float[3], e2 = new float[3];
      if (cam.proj(g, c) && cam.proj(g.add(new V(rad, 0, 0)), e1) && cam.proj(g.add(new V(0, 0, rad)), e2)) {
        Prim p = new Prim();
        p.type = ELLIPSE; p.x1 = c[0]; p.y1 = c[1];
        p.x2 = Math.max(Math.abs(e1[0] - c[0]), Math.abs(e2[0] - c[0]));
        p.y2 = Math.max(2f, Math.max(Math.abs(e1[1] - c[1]), Math.abs(e2[1] - c[1])));
        p.color = 0x55000000; p.depth = c[2] + 5f;
        out.add(p);
      }
    }
    int col = alpha(a.warna, al);
    int[][] tulang = {{HIP, CHEST}, {CHEST, NECK}, {SHR, ELR}, {ELR, HAR}, {SHL, ELL}, {ELL, HAL},
        {HPR, KNR}, {KNR, FTR}, {HPL, KNL}, {KNL, FTL}, {SHL, SHR}, {HPL, HPR}};
    for (int[] t : tulang) {
      float w = (t[0] == HIP && t[1] == CHEST) ? 0.115f : (t[0] == SHL || t[0] == HPL ? 0.095f : 0.085f);
      Prim p = garis(j[t[0]], j[t[1]], w, col, cam, pa, pb);
      if (p != null) { p.depth += dOff; out.add(p); }
    }
    // kepala
    if (cam.proj(j[HEAD], pa)) {
      Prim p = new Prim();
      p.type = DISC; p.x1 = pa[0]; p.y1 = pa[1]; p.w = cam.focal * HEADR / pa[2];
      p.color = col; p.depth = pa[2] - 0.05f + dOff;
      out.add(p);
    }
    // pedang
    if (a.pedang) {
      Prim g1 = garis(j[SW0], j[HAR], 0.035f, alpha(GAGANG, al), cam, pa, pb);
      if (g1 != null) { g1.depth += -0.02f + dOff; out.add(g1); }
      Prim bo = garis(j[HAR], j[SW1], 0.046f, alpha(0xFF2A2A2A, al), cam, pa, pb);
      if (bo != null) { bo.depth += -0.025f + dOff; out.add(bo); }
      Prim bl = garis(j[HAR], j[SW1], 0.026f, alpha(PERAK, al), cam, pa, pb);
      if (bl != null) { bl.depth += -0.03f + dOff; out.add(bl); }
      if (!hantu) {
        V d = j[SW1].sub(j[HAR]).norm();
        V gp = j[HAR].add(d.mul(0.02f));
        V side = d.cross(new V(0, 0, 1)).norm();
        Prim tsuba = garis(gp.add(side.mul(0.07f)), gp.sub(side.mul(0.07f)), 0.02f, GAGANG, cam, pa, pb);
        if (tsuba != null) { tsuba.depth -= 0.04f; out.add(tsuba); }
      }
    }
  }
}
