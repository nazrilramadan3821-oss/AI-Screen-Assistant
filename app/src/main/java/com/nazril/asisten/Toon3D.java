package com.nazril.asisten;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Mesin animasi 3D tokoh blok (gaya mainan). Murni Java tanpa Android supaya bisa diuji di komputer.
 *
 * Alur: Naskah (tokoh + adegan) -> Dunia.bangun() menghitung posisi, gerakan, dan kamera tiap adegan ->
 * Dunia.frame(t) menghasilkan daftar poligon 2D yang sudah diproyeksikan dan diurutkan -> penggambar
 * (Canvas Android atau Java2D) tinggal mengisi poligon itu.
 *
 * Koordinat: sumbu y ke atas, tokoh menghadap +z saat yaw 0, kamera standar berada di +z menatap ke -z.
 */
public final class Toon3D {
  private Toon3D() {}

  // ======================================================================== data masukan

  public static class Rupa {
    public String nama = "";
    public boolean pria = true;
    public int kulit = 0xF0C9A0, rambut = 0x2B1D14, baju = 0x4F8CFF, celana = 0x2F3A55, sepatu = 0x222222;
    public String gaya = "pendek";   // pendek | panjang | kuncir | topi | botak | jilbab | poni | keriting
    public boolean kacamata = false;
    public float tinggi = 1f, lebar = 1f;
    public int topi = 0xC0392B;
  }

  public static class Adegan {
    public String tokoh = "";        // pembicara; kosong = narator
    public String narasi = "";
    public String lokasi = "warung";
    public String papan = "";        // tulisan papan nama di lokasi (opsional)
    public List<String> hadir = new ArrayList<>();   // nama tokoh yang tampil; kosong = sama seperti adegan sebelumnya
    public String shot = "medium";   // wide | medium | close | two | ots | follow | low | high
    public String emosi = "netral";  // netral senang sedih marah kaget tertawa menangis takut bingung
    public String aksi = "bicara";   // bicara jalan lari lompat duduk berdiri tunjuk lambai angkat_bahu + interaksi (lihat Interaksi3D)
    public String benda = "";        // id alat peraga (Props3D) untuk aksi interaksi; kosong = bawaan aksi
    public float start, dur;
    public float[] env;              // kekerasan suara 30 per detik (0..1), null = tebak dari panjang kalimat
  }

  public static class Naskah {
    public final List<Rupa> cast = new ArrayList<>();
    public final List<Adegan> adegan = new ArrayList<>();
    public float rasio = 9f / 16f;   // lebar / tinggi layar
    public final List<Props3D.Taruh> dekor = new ArrayList<>();   // objek dari 3D Props Studio, tampil di semua adegan
  }

  // ======================================================================== keluaran

  public static final class Poly {
    public float[] x, y;
    public int n, isi, garis;
    public float alpha = 1f;
    public String teks;              // bila ada: tulisan di tengah poligon (papan)
    public int warnaTeks = 0xFFFFFF;
    public float tebalGaris;
  }

  public static final class Grup {
    float kedalaman;
    public final List<Poly> poly = new ArrayList<>();
  }

  public static final class Frame {
    public int langitAtas, langitBawah;
    public final List<Poly> latar = new ArrayList<>();
    public final List<Grup> grup = new ArrayList<>();
    public int W, H;
  }

  // ======================================================================== matematika

  static float[] ident() { return new float[]{1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0}; }

  static float[] mul(float[] a, float[] b) {
    float[] o = new float[12];
    for (int i = 0; i < 3; i++) {
      for (int j = 0; j < 3; j++) o[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
      o[9 + i] = a[i * 3] * b[9] + a[i * 3 + 1] * b[10] + a[i * 3 + 2] * b[11] + a[9 + i];
    }
    return o;
  }

  static float[] tr(float x, float y, float z) { float[] m = ident(); m[9] = x; m[10] = y; m[11] = z; return m; }
  static float[] rx(float a) { float c = (float) Math.cos(a), s = (float) Math.sin(a); return new float[]{1, 0, 0, 0, c, -s, 0, s, c, 0, 0, 0}; }
  static float[] ry(float a) { float c = (float) Math.cos(a), s = (float) Math.sin(a); return new float[]{c, 0, s, 0, 1, 0, -s, 0, c, 0, 0, 0}; }
  static float[] rz(float a) { float c = (float) Math.cos(a), s = (float) Math.sin(a); return new float[]{c, -s, 0, s, c, 0, 0, 0, 1, 0, 0, 0}; }

  static float[] ap(float[] m, float x, float y, float z) {
    return new float[]{m[0] * x + m[1] * y + m[2] * z + m[9], m[3] * x + m[4] * y + m[5] * z + m[10], m[6] * x + m[7] * y + m[8] * z + m[11]};
  }

  static float[] apR(float[] m, float x, float y, float z) {
    return new float[]{m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z};
  }

  static float klem(float v, float a, float b) { return v < a ? a : v > b ? b : v; }
  static float lerp(float a, float b, float t) { return a + (b - a) * t; }
  static float hal(float t) { t = klem(t, 0f, 1f); return t * t * (3f - 2f * t); }
  static float sudutLerp(float a, float b, float t) {
    float d = b - a;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return a + d * t;
  }

  static int gelap(int c, float k) {
    int r = (int) (((c >> 16) & 255) * k), g = (int) (((c >> 8) & 255) * k), b = (int) ((c & 255) * k);
    return (Math.min(255, r) << 16) | (Math.min(255, g) << 8) | Math.min(255, b);
  }

  static int campur(int a, int b, float t) {
    int r = (int) lerp((a >> 16) & 255, (b >> 16) & 255, t), g = (int) lerp((a >> 8) & 255, (b >> 8) & 255, t), bl = (int) lerp(a & 255, b & 255, t);
    return (r << 16) | (g << 8) | bl;
  }

  // ======================================================================== kamera dan konteks gambar

  static final class Cam {
    float px, py, pz, fx, fy, fz, rx, ry, rz, ux, uy, uz, fokus;
    int W, H;

    void atur(float[] pos, float[] sasaran, float fovDeg, int W, int H) {
      this.W = W; this.H = H;
      px = pos[0]; py = pos[1]; pz = pos[2];
      float dx = sasaran[0] - px, dy = sasaran[1] - py, dz = sasaran[2] - pz;
      float l = (float) Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (l < 1e-4f) { dz = -1; l = 1; }
      fx = dx / l; fy = dy / l; fz = dz / l;
      // right = f x up(0,1,0)
      rx = -fz; ry = 0; rz = fx;
      float rl = (float) Math.sqrt(rx * rx + rz * rz);
      if (rl < 1e-4f) { rx = 1; rz = 0; rl = 1; }
      rx /= rl; rz /= rl;
      // up = r x f
      ux = ry * fz - rz * fy; uy = rz * fx - rx * fz; uz = rx * fy - ry * fx;
      fokus = (H / 2f) / (float) Math.tan(Math.toRadians(fovDeg) / 2.0);
    }

    float[] kameraRuang(float x, float y, float z) {
      float dx = x - px, dy = y - py, dz = z - pz;
      return new float[]{dx * rx + dy * ry + dz * rz, dx * ux + dy * uy + dz * uz, dx * fx + dy * fy + dz * fz};
    }
  }

  static final float[] CAHAYA = norm(new float[]{-0.45f, 0.85f, 0.55f});

  static float[] norm(float[] v) {
    float l = (float) Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
    return l < 1e-6f ? v : new float[]{v[0] / l, v[1] / l, v[2] / l};
  }

  /** Konteks pembangun geometri: kamera + keluaran. */
  static final class Ctx {
    final Cam cam;
    final Frame fr;
    Grup g;
    float garisTebal;

    Ctx(Cam c, Frame f) { cam = c; fr = f; garisTebal = Math.max(1f, Math.min(f.W, f.H) * 0.0022f); }

    /** Mulai grup baru (satu balok) dengan kedalaman = jarak pusat di sumbu pandang. */
    Grup grup(float[] pusatDunia, float bias) {
      Grup n = new Grup();
      n.kedalaman = cam.kameraRuang(pusatDunia[0], pusatDunia[1], pusatDunia[2])[2] + bias;
      fr.grup.add(n);
      g = n;
      return n;
    }

    /** Proyeksikan poligon dunia (titik-titik 3D) ke layar dengan pemotongan bidang dekat. Mengembalikan null jika tak terlihat. */
    Poly proyeksi(float[][] titik, int isi, int garis, float alpha) {
      int n = titik.length;
      float[][] k = new float[n][];
      for (int i = 0; i < n; i++) k[i] = cam.kameraRuang(titik[i][0], titik[i][1], titik[i][2]);
      final float NEAR = 0.12f;
      List<float[]> out = new ArrayList<>();
      for (int i = 0; i < n; i++) {
        float[] a = k[i], b = k[(i + 1) % n];
        boolean ad = a[2] >= NEAR, bd = b[2] >= NEAR;
        if (ad) out.add(a);
        if (ad != bd) {
          float t = (NEAR - a[2]) / (b[2] - a[2]);
          out.add(new float[]{a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR});
        }
      }
      if (out.size() < 3) return null;
      Poly p = new Poly();
      p.n = out.size();
      p.x = new float[p.n]; p.y = new float[p.n];
      for (int i = 0; i < p.n; i++) {
        float[] v = out.get(i);
        p.x[i] = cam.W / 2f + v[0] / v[2] * cam.fokus;
        p.y[i] = cam.H / 2f - v[1] / v[2] * cam.fokus;
      }
      p.isi = isi; p.garis = garis; p.alpha = alpha; p.tebalGaris = garisTebal;
      return p;
    }
  }

  // sisi balok: indeks sudut + normal lokal
  private static final int[][] SISI = {
      {4, 5, 6, 7},   // +z depan
      {1, 0, 3, 2},   // -z belakang
      {5, 1, 2, 6},   // +x
      {0, 4, 7, 3},   // -x
      {7, 6, 2, 3},   // +y atas
      {0, 1, 5, 4},   // -y bawah
  };
  private static final float[][] NORMAL = {{0, 0, 1}, {0, 0, -1}, {1, 0, 0}, {-1, 0, 0}, {0, 1, 0}, {0, -1, 0}};

  /** Gambar satu balok: pusat (cx,cy,cz) dalam bingkai m, ukuran (sx,sy,sz). Mengembalikan grup untuk menambah dekal. */
  static Grup balok(Ctx cx, float[] m, float ox, float oy, float oz, float sx, float sy, float sz, int warna, float bias) {
    float[] pusat = ap(m, ox, oy, oz);
    Grup g = cx.grup(pusat, bias);
    float hx = sx / 2, hy = sy / 2, hz = sz / 2;
    float[][] sd = new float[8][];
    float[][] lok = {{-hx, -hy, -hz}, {hx, -hy, -hz}, {hx, hy, -hz}, {-hx, hy, -hz}, {-hx, -hy, hz}, {hx, -hy, hz}, {hx, hy, hz}, {-hx, hy, hz}};
    for (int i = 0; i < 8; i++) sd[i] = ap(m, ox + lok[i][0], oy + lok[i][1], oz + lok[i][2]);
    for (int f = 0; f < 6; f++) {
      float[] nw = apR(m, NORMAL[f][0], NORMAL[f][1], NORMAL[f][2]);
      float fcx = 0, fcy = 0, fcz = 0;
      for (int k : SISI[f]) { fcx += sd[k][0]; fcy += sd[k][1]; fcz += sd[k][2]; }
      fcx /= 4; fcy /= 4; fcz /= 4;
      float vx = cx.cam.px - fcx, vy = cx.cam.py - fcy, vz = cx.cam.pz - fcz;
      if (nw[0] * vx + nw[1] * vy + nw[2] * vz <= 0) continue;     // sisi membelakangi kamera
      float d = Math.max(0f, nw[0] * CAHAYA[0] + nw[1] * CAHAYA[1] + nw[2] * CAHAYA[2]);
      float terang = 0.60f + 0.40f * d;
      if (nw[1] < -0.5f) terang = 0.5f;
      int isi = gelap(warna, terang);
      Poly p = cx.proyeksi(new float[][]{sd[SISI[f][0]], sd[SISI[f][1]], sd[SISI[f][2]], sd[SISI[f][3]]}, isi, gelap(warna, 0.55f), 1f);
      if (p != null) g.poly.add(p);
    }
    return g;
  }

  // ======================================================================== palet warna

  static final Map<String, Integer> WARNA = new HashMap<>();
  static {
    WARNA.put("merah", 0xC0392B); WARNA.put("red", 0xC0392B); WARNA.put("biru", 0x3B6BD6); WARNA.put("blue", 0x3B6BD6);
    WARNA.put("hijau", 0x3E9B5B); WARNA.put("green", 0x3E9B5B); WARNA.put("kuning", 0xE8B923); WARNA.put("yellow", 0xE8B923);
    WARNA.put("putih", 0xEDEAE4); WARNA.put("white", 0xEDEAE4); WARNA.put("hitam", 0x24262B); WARNA.put("black", 0x24262B);
    WARNA.put("oranye", 0xE07B2E); WARNA.put("orange", 0xE07B2E); WARNA.put("ungu", 0x7B4FC4); WARNA.put("purple", 0x7B4FC4);
    WARNA.put("pink", 0xE67AA4); WARNA.put("merahmuda", 0xE67AA4); WARNA.put("abu", 0x8A8F98); WARNA.put("gray", 0x8A8F98); WARNA.put("grey", 0x8A8F98);
    WARNA.put("cokelat", 0x7A5230); WARNA.put("coklat", 0x7A5230); WARNA.put("brown", 0x7A5230); WARNA.put("navy", 0x1F2F5C); WARNA.put("biru tua", 0x1F2F5C);
    WARNA.put("tosca", 0x2AA5A0); WARNA.put("teal", 0x2AA5A0); WARNA.put("krem", 0xE3D3B0); WARNA.put("cream", 0xE3D3B0); WARNA.put("beige", 0xE3D3B0);
    WARNA.put("pirang", 0xD9B04A); WARNA.put("blonde", 0xD9B04A); WARNA.put("jingga", 0xE07B2E); WARNA.put("maroon", 0x7A2230);
  }

  static int warna(String s, int def) {
    if (s == null) return def;
    String k = s.trim().toLowerCase(Locale.ROOT);
    if (k.isEmpty()) return def;
    Integer v = WARNA.get(k);
    if (v != null) return v;
    for (Map.Entry<String, Integer> e : WARNA.entrySet()) if (k.contains(e.getKey())) return e.getValue();
    if (k.matches("#?[0-9a-f]{6}")) { try { return Integer.parseInt(k.replace("#", ""), 16); } catch (Exception ignore) {} }
    return def;
  }

  static int warnaKulit(String s, int def) {
    if (s == null) return def;
    String k = s.toLowerCase(Locale.ROOT);
    if (k.contains("dark") || k.contains("gelap") || k.contains("hitam")) return 0x6B4430;
    if (k.contains("brown") || k.contains("sawo") || k.contains("cokelat") || k.contains("coklat")) return 0xA9714B;
    if (k.contains("tan") || k.contains("kuning langsat") || k.contains("langsat")) return 0xD9A877;
    if (k.contains("pale") || k.contains("putih") || k.contains("light") || k.contains("terang")) return 0xF3D3B5;
    return def;
  }

  // ======================================================================== pose tokoh

  // indeks sendi
  static final int HIP_Y = 0, HIP_X = 1, LEAN = 2, TWIST = 3, ROLL = 4, H_PITCH = 5, H_YAW = 6, H_ROLL = 7,
      AL_P = 8, AL_R = 9, AL_E = 10, AR_P = 11, AR_R = 12, AR_E = 13, LL_P = 14, LL_K = 15, LR_P = 16, LR_K = 17, BAWA = 18, NSENDI = 19;

  static float s(float v) { return (float) Math.sin(v); }
  static float c(float v) { return (float) Math.cos(v); }
  static final float TAU = (float) (Math.PI * 2);

  /** Pose dasar sebuah keadaan. t = waktu sejak keadaan dimulai, fase = fase langkah. */
  static float[] pose(String st, float t, float fase, float kerja) {
    float[] p = new float[NSENDI];
    // posisi istirahat: lengan sedikit menjauh dari badan
    p[AL_P] = 0.05f; p[AR_P] = 0.05f; p[AL_R] = 0.10f; p[AR_R] = 0.10f; p[AL_E] = 0.18f; p[AR_E] = 0.18f;
    float napas = s(TAU * 0.28f * t + kerja);
    p[HIP_Y] = 0.008f * napas;
    p[LEAN] = 0.012f * napas;
    p[H_PITCH] = 0.015f * s(TAU * 0.28f * t + kerja + 0.8f);
    switch (st) {
      case "jalan": case "lari": {
        boolean lari = "lari".equals(st);
        float amp = lari ? 0.95f : 0.55f, sw = lari ? 1.0f : 0.5f;
        float sn = s(fase), cs = c(fase);
        p[LL_P] = amp * sn; p[LR_P] = -amp * sn;
        p[LL_K] = (lari ? 1.25f : 0.55f) * Math.max(0f, cs) + (lari ? 0.25f : 0.06f);
        p[LR_K] = (lari ? 1.25f : 0.55f) * Math.max(0f, -cs) + (lari ? 0.25f : 0.06f);
        p[AL_P] = -sw * sn; p[AR_P] = sw * sn;
        p[AL_E] = lari ? 1.4f : 0.35f; p[AR_E] = lari ? 1.4f : 0.35f;
        p[AL_R] = 0.08f; p[AR_R] = 0.08f;
        p[HIP_Y] = (lari ? 0.06f : 0.025f) * c(2 * fase);
        p[LEAN] = lari ? 0.28f : 0.07f;
        p[TWIST] = (lari ? 0.18f : 0.10f) * sn;
        p[HIP_X] = (lari ? 0.03f : 0.02f) * sn;
        p[ROLL] = 0.03f * sn;
        p[H_PITCH] = lari ? -0.12f : -0.03f;
        break;
      }
      case "lompat": {
        float u = t / 0.95f;
        if (u < 0.22f) {                       // jongkok
          float k = hal(u / 0.22f);
          p[LL_P] = p[LR_P] = 0.55f * k; p[LL_K] = p[LR_K] = 1.0f * k; p[LEAN] = 0.25f * k;
          p[AL_P] = p[AR_P] = -0.7f * k; p[AL_E] = p[AR_E] = 0.4f;
        } else if (u < 0.78f) {                // melayang
          float v = (u - 0.22f) / 0.56f;
          p[HIP_Y] = 0.62f * 4f * v * (1f - v);
          float naik = 1f - hal(Math.abs(v - 0.5f) * 2f) * 0.0f;
          p[AL_P] = p[AR_P] = 2.7f; p[AL_R] = p[AR_R] = 0.35f; p[AL_E] = p[AR_E] = 0.15f;
          p[LL_P] = 0.25f; p[LR_P] = -0.15f; p[LL_K] = 0.6f; p[LR_K] = 0.8f;
          p[LEAN] = -0.08f * naik; p[H_PITCH] = -0.12f;
        } else {                               // mendarat
          float k = 1f - hal((u - 0.78f) / 0.22f);
          p[LL_P] = p[LR_P] = 0.5f * k; p[LL_K] = p[LR_K] = 0.9f * k; p[LEAN] = 0.2f * k;
          p[AL_P] = p[AR_P] = 0.6f * k; p[AL_E] = p[AR_E] = 0.3f;
        }
        break;
      }
      case "duduk": {
        p[LL_P] = p[LR_P] = 1.5f; p[LL_K] = p[LR_K] = 1.5f;
        p[LEAN] = 0.04f + 0.01f * napas;
        p[AL_P] = p[AR_P] = 0.85f; p[AL_E] = p[AR_E] = 0.95f; p[AL_R] = p[AR_R] = 0.12f;
        break;
      }
      case "tertawa": {
        float g = s(TAU * 7f * t);
        p[LEAN] = -0.12f + 0.07f * g; p[H_PITCH] = -0.30f + 0.08f * g;
        p[HIP_Y] = 0.025f * Math.abs(g);
        p[AL_P] = p[AR_P] = 0.55f; p[AL_E] = p[AR_E] = 1.5f; p[AL_R] = p[AR_R] = 0.25f;
        p[ROLL] = 0.04f * s(TAU * 3.5f * t);
        break;
      }
      case "menangis": {
        float g = s(TAU * 3.6f * t);
        p[LEAN] = 0.16f + 0.03f * g; p[H_PITCH] = 0.42f + 0.05f * g;
        p[AL_P] = p[AR_P] = 2.35f - 0.06f * g; p[AL_E] = p[AR_E] = 2.1f; p[AL_R] = p[AR_R] = 0.05f;
        p[HIP_Y] = 0.012f * Math.abs(g);
        p[TWIST] = 0.03f * g;
        break;
      }
      case "kaget": {
        float k = hal(t / 0.14f), pegas = s(TAU * 3f * t) * (float) Math.exp(-4f * t);
        p[HIP_Y] = 0.07f * (1f - hal(t / 0.3f)) + 0.01f * pegas;
        p[LEAN] = -0.20f * k; p[H_PITCH] = -0.15f * k;
        p[AL_P] = p[AR_P] = 1.0f * k; p[AL_R] = p[AR_R] = 0.85f * k; p[AL_E] = p[AR_E] = 0.35f;
        p[LL_P] = 0.1f * k; p[LR_P] = -0.2f * k;
        break;
      }
      case "marah": {
        float g = s(TAU * 9f * t);
        p[LEAN] = 0.12f; p[H_PITCH] = 0.12f + 0.02f * g;
        p[AL_P] = p[AR_P] = 0.45f; p[AL_E] = p[AR_E] = 1.75f; p[AL_R] = p[AR_R] = 0.25f;
        p[LL_P] = 0.16f * Math.max(0f, s(TAU * 1.6f * t)); p[LR_P] = 0.16f * Math.max(0f, -s(TAU * 1.6f * t));
        p[H_ROLL] = 0.03f * g;
        p[HIP_Y] = -0.01f;
        break;
      }
      case "tunjuk": {
        float k = hal(t / 0.25f);
        p[AR_P] = lerp(0.05f, 1.55f, k); p[AR_E] = lerp(0.18f, 0.05f, k); p[AR_R] = 0.1f;
        p[LEAN] += 0.05f * k; p[TWIST] = -0.12f * k;
        break;
      }
      case "lambai": {
        float k = hal(t / 0.25f);
        p[AR_P] = lerp(0.05f, 2.6f, k); p[AR_R] = lerp(0.1f, 0.55f, k) + 0.25f * k * s(TAU * 2.6f * t);
        p[AR_E] = lerp(0.18f, 0.55f, k) + 0.3f * k * s(TAU * 2.6f * t + 1.2f);
        p[H_ROLL] = 0.05f * k;
        break;
      }
      case "makan": {
        float u = (t % 1.7f) / 1.7f, k = 0.5f - 0.5f * c(TAU * u);       // 0 = di mangkuk, 1 = di mulut
        p[AR_P] = lerp(0.75f, 1.95f, k); p[AR_E] = lerp(0.85f, 2.25f, k); p[AR_R] = 0.1f;
        p[AL_P] = 1.0f; p[AL_E] = 1.5f; p[AL_R] = 0.1f;
        p[H_PITCH] = lerp(0.14f, 0.02f, k); p[LEAN] = 0.07f;
        p[BAWA] = 5f;
        break;
      }
      case "minum": {
        float u = (t % 3.2f) / 3.2f, k = hal(u / 0.25f) * (1f - hal((u - 0.7f) / 0.25f));
        p[AR_P] = lerp(0.4f, 2.0f, k); p[AR_E] = lerp(0.5f, 2.3f, k); p[AR_R] = 0.1f;
        p[H_PITCH] = -0.28f * k; p[LEAN] = -0.05f * k;
        p[BAWA] = 2f;
        break;
      }
      case "garuk": {
        float k = hal(t / 0.3f);
        p[AR_P] = lerp(0.05f, 2.75f, k); p[AR_E] = lerp(0.18f, 2.2f, k); p[AR_R] = lerp(0.1f, 0.35f, k) + 0.12f * k * s(TAU * 3.4f * t);
        p[H_ROLL] = 0.12f * k; p[H_PITCH] = -0.05f * k;
        break;
      }
      case "tepuk": {
        float g = s(TAU * 4f * t);
        p[AL_P] = p[AR_P] = 1.5f; p[AL_E] = p[AR_E] = 1.5f;
        p[AL_R] = 0.04f + 0.17f * g; p[AR_R] = 0.04f + 0.17f * g;
        p[LEAN] = 0.02f; p[HIP_Y] = 0.012f * Math.abs(g);
        p[H_PITCH] = -0.05f;
        break;
      }
      case "kipas": {
        float k = hal(t / 0.2f), g = s(TAU * 5f * t);
        p[AR_P] = lerp(0.05f, 2.05f, k); p[AR_E] = lerp(0.18f, 1.9f, k); p[AR_R] = 0.25f * k + 0.3f * k * g;
        p[AL_P] = 0.9f * k; p[AL_E] = 1.5f * k;
        p[LEAN] = -0.05f * k; p[H_PITCH] = -0.12f * k + 0.03f * g;
        p[HIP_Y] = 0.01f * Math.abs(g);
        break;
      }
      case "pegang_perut": {
        float k = hal(t / 0.25f), g = s(TAU * 5f * t);
        p[AL_P] = p[AR_P] = 0.95f * k; p[AL_E] = p[AR_E] = 1.9f * k; p[AL_R] = p[AR_R] = 0.1f;
        p[LEAN] = 0.24f * k + 0.02f * g * k; p[H_PITCH] = 0.15f * k;
        break;
      }
      case "masak": {
        p[AR_P] = 1.25f + 0.18f * s(TAU * 1.1f * t); p[AR_E] = 0.9f; p[AR_R] = 0.1f + 0.28f * c(TAU * 1.1f * t);
        p[AL_P] = 0.6f; p[AL_E] = 1.0f;
        p[LEAN] = 0.14f; p[H_PITCH] = 0.18f;
        break;
      }
      case "angkat_bahu": {
        float k = hal(t / 0.2f) * (1f - 0.25f * hal((t - 1f) / 0.3f));
        p[AL_P] = p[AR_P] = 0.45f * k; p[AL_E] = p[AR_E] = 1.1f * k; p[AL_R] = p[AR_R] = 0.55f * k;
        p[HIP_Y] = 0.012f * k; p[H_ROLL] = 0.10f * k; p[H_PITCH] = -0.05f * k;
        break;
      }
      default: {  // idle: berpindah tumpuan, melirik, tangan bergeser pelan
        p[HIP_X] = 0.014f * s(TAU * 0.2f * t + kerja);
        p[ROLL] = 0.025f * s(TAU * 0.16f * t + kerja * 2f);
        p[LL_P] = 0.05f * Math.max(0f, s(TAU * 0.16f * t + kerja * 2f)); p[LR_P] = 0.05f * Math.max(0f, -s(TAU * 0.16f * t + kerja * 2f));
        p[H_YAW] = 0.10f * s(TAU * 0.13f * t + kerja);
        p[AL_P] += 0.08f * s(TAU * 0.21f * t + kerja); p[AR_P] += 0.08f * s(TAU * 0.19f * t + kerja + 1f);
      }
    }
    return p;
  }

  /** Keadaan gabungan "bawah+atas": kaki dan badan dari yang pertama, lengan dan kepala dari yang kedua (mis. duduk+makan). */
  static float[] poseGabung(String st, float t, float fase, float kerja) {
    int i = st.indexOf('+');
    if (i < 0) return pose(st, t, fase, kerja);
    float[] a = pose(st.substring(0, i), t, fase, kerja), b = pose(st.substring(i + 1), t, fase, kerja);
    for (int j = AL_P; j <= AR_E; j++) a[j] = b[j];
    a[H_PITCH] = b[H_PITCH]; a[H_ROLL] = b[H_ROLL]; a[BAWA] = b[BAWA];
    a[LEAN] = a[LEAN] + b[LEAN] * 0.6f;
    return a;
  }

  static float[] campurPose(float[] a, float[] b, float k) {
    float[] o = new float[NSENDI];
    for (int i = 0; i < NSENDI; i++) o[i] = lerp(a[i], b[i], k);
    o[BAWA] = b[BAWA];
    return o;
  }

  /** Selisih pose untuk satu gaya isyarat bicara. a = kekerasan suara 0..1. */
  static float[] gayaIsyarat(int gaya, float t, float a, float kerja) {
    float[] d = new float[NSENDI];
    float ayun = s(TAU * 1.9f * t + kerja * 2f);
    switch (gaya) {
      case 0:   // tangan kanan menekankan
        d[AR_P] = a * (0.55f + 0.45f * ayun); d[AR_E] = a * (0.65f + 0.35f * s(TAU * 2.3f * t)); d[AR_R] = a * 0.18f;
        d[AL_P] = a * 0.2f; d[AL_E] = a * 0.4f;
        break;
      case 1:   // dua telapak terbuka
        d[AR_P] = a * 0.8f + 0.2f * ayun * a; d[AL_P] = a * 0.8f - 0.2f * ayun * a;
        d[AR_E] = 0.9f * a + 0.3f; d[AL_E] = 0.9f * a + 0.3f; d[AR_R] = 0.35f * a; d[AL_R] = 0.35f * a;
        break;
      case 2:   // tangan kiri menebas, kanan di pinggang
        d[AR_P] = -0.15f; d[AR_E] = 1.5f; d[AR_R] = 0.5f;
        d[AL_P] = a * (0.6f + 0.5f * ayun); d[AL_E] = a * 0.9f + 0.2f; d[AL_R] = a * 0.2f;
        d[TWIST] = 0.08f * ayun * a;
        break;
      case 3:   // kedua tangan bergantian
        d[AR_P] = a * (0.5f + 0.5f * s(TAU * 1.6f * t)); d[AL_P] = a * (0.5f - 0.5f * s(TAU * 1.6f * t));
        d[AR_E] = a * 0.8f + 0.2f; d[AL_E] = a * 0.8f + 0.2f;
        break;
      default:  // mengangkat bahu kecil dan menoleh
        d[AR_P] = 0.3f * a; d[AL_P] = 0.3f * a; d[AR_E] = 1.0f * a; d[AL_E] = 1.0f * a; d[AR_R] = 0.5f * a; d[AL_R] = 0.5f * a;
        d[H_ROLL] = 0.08f * ayun; d[H_YAW] = 0.15f * s(TAU * 0.6f * t + kerja);
    }
    return d;
  }

  /** Tambahan gerak saat bicara: isyarat tangan berganti gaya tiap ±1,7 detik, anggukan pada kata bertekanan. */
  static void tambahBicara(float[] p, float t, float e, float turun, boolean duduk, float kerja) {
    if (e <= 0.02f && turun <= 0f) return;
    float seg = t / 1.7f + kerja * 1.3f;
    int i0 = (int) Math.floor(seg);
    float f = seg - i0;
    int g0 = Math.floorMod(i0 * 7 + (int) (kerja * 3), 5), g1 = Math.floorMod((i0 + 1) * 7 + (int) (kerja * 3), 5);
    float[] d0 = gayaIsyarat(g0, t, e, kerja), d1 = gayaIsyarat(g1, t, e, kerja);
    float w = hal((f - 0.82f) / 0.18f);
    for (int j = 0; j < NSENDI; j++) p[j] += lerp(d0[j], d1[j], w);
    p[H_PITCH] += 0.05f * e * s(TAU * 3.1f * t) + 0.10f * turun;
    p[H_ROLL] += 0.03f * s(TAU * 0.9f * t + kerja);
    p[H_YAW] += 0.05f * s(TAU * 0.7f * t + kerja);
    p[LEAN] += 0.03f * e;
    if (duduk) { p[AR_P] = Math.min(p[AR_P], 1.5f); p[AL_P] = Math.min(p[AL_P], 1.5f); }
  }

  // ======================================================================== pembangun tokoh

  static final class Dimensi {
    float k, kepalaB, kepalaT, kepalaD, torsoB, torsoT, torsoD, paha, betis, lenganA, lenganB, lenganW, kakiW, pinggul;
    Dimensi(Rupa r) {
      k = 0.95f * r.tinggi;
      float anak = r.tinggi < 0.85f ? 1.2f : 1f;     // tokoh kecil berkepala lebih besar
      float L = r.lebar;
      kepalaB = 0.46f * k * anak; kepalaT = 0.44f * k * anak; kepalaD = 0.42f * k * anak;
      torsoB = 0.50f * k * L; torsoT = 0.62f * k; torsoD = 0.28f * k * L;
      paha = 0.40f * k; betis = 0.40f * k;
      lenganA = 0.34f * k; lenganB = 0.32f * k; lenganW = 0.125f * k * (0.5f + 0.5f * L);
      kakiW = 0.175f * k * (0.5f + 0.5f * L);
      pinggul = 0.12f * k * L;
    }
    float tinggiBadan() { return paha + betis + torsoT + 0.04f * k + kepalaT; }
  }

  static final class KeadaanWajah {
    String emosi = "netral";
    float buka;        // 0..1 bukaan mulut
    float lebarMulut = 1f;
    float kedip;       // 0..1
    float waktu;       // detik (untuk air mata)
    boolean bicara;
  }

  /** Gambar seluruh tokoh. Mengembalikan posisi tinggi kepala untuk kamera bila perlu. */
  static void gambarTokoh(Ctx cx, Rupa r, float x, float z, float yaw, float[] p, KeadaanWajah wj, float yDasar) {
    Dimensi d = new Dimensi(r);
    // tinggi pinggul agar kaki terendah menyentuh lantai
    float dropL = d.paha * c(p[LL_P]) + d.betis * c(p[LL_P] - p[LL_K]);
    float dropR = d.paha * c(p[LR_P]) + d.betis * c(p[LR_P] - p[LR_K]);
    float pinggulY = Math.max(dropL, dropR) + p[HIP_Y] + yDasar;

    float[] akar = mul(tr(x, 0, z), ry(yaw));
    float[] hips = mul(akar, mul(tr(p[HIP_X], pinggulY, 0), rz(p[ROLL] * 0.5f)));
    // ---- bayangan di lantai
    {
      Poly sh = bayangan(cx, x, z, 0.36f * d.k * r.lebar + 0.1f, 0.24f * d.k + 0.06f, Math.max(0f, 1f - (pinggulY - Math.max(dropL, dropR) - yDasar) * 1.2f) * 0.35f + 0.1f);
      if (sh != null) cx.fr.latar.add(sh);
    }
    // ---- kaki
    kaki(cx, r, d, hips, +1, p[LL_P], p[LL_K]);
    kaki(cx, r, d, hips, -1, p[LR_P], p[LR_K]);
    // ---- badan
    float[] badan = mul(hips, mul(rx(p[LEAN]), ry(p[TWIST])));
    float[] badan2 = mul(badan, rz(p[ROLL] * 0.5f));
    balok(cx, badan2, 0, d.torsoT / 2, 0, d.torsoB, d.torsoT, d.torsoD, r.baju, 0f);
    // sabuk/celana pinggang
    balok(cx, badan2, 0, 0.04f * d.k, 0, d.torsoB * 1.01f, 0.08f * d.k, d.torsoD * 1.01f, r.celana, 0.0005f);
    // ---- lengan
    float[] skL = lengan(cx, r, d, badan2, +1, p[AL_P], p[AL_R], p[AL_E]);
    float[] skR = lengan(cx, r, d, badan2, -1, p[AR_P], p[AR_R], p[AR_E]);
    int bw = (int) p[BAWA];
    float tangan = -d.lenganB - 0.07f * d.k;
    if ((bw & 1) != 0) {          // sendok
      balok(cx, skR, 0, tangan, 0.05f * d.k, 0.03f * d.k, 0.03f * d.k, 0.17f * d.k, 0xC9CCD1, 0.006f);
      balok(cx, skR, 0, tangan, 0.15f * d.k, 0.075f * d.k, 0.03f * d.k, 0.07f * d.k, 0xE0E3E8, 0.007f);
    }
    if ((bw & 2) != 0) {          // gelas
      balok(cx, skR, 0, tangan + 0.03f * d.k, 0.02f * d.k, 0.10f * d.k, 0.17f * d.k, 0.10f * d.k, 0x9CD3EC, 0.006f);
      balok(cx, skR, 0, tangan + 0.10f * d.k, 0.02f * d.k, 0.085f * d.k, 0.03f * d.k, 0.085f * d.k, 0x4A9BC4, 0.0065f);
    }
    if ((bw & 4) != 0) {          // mangkuk seblak di tangan kiri
      balok(cx, skL, 0, tangan + 0.01f * d.k, 0.08f * d.k, 0.26f * d.k, 0.10f * d.k, 0.26f * d.k, 0xEDE6D3, 0.006f);
      balok(cx, skL, 0, tangan + 0.065f * d.k, 0.08f * d.k, 0.23f * d.k, 0.02f * d.k, 0.23f * d.k, 0xC8431F, 0.0065f);
    }
    // ---- kepala
    float[] leher = mul(badan2, tr(0, d.torsoT + 0.02f * d.k, 0));
    balok(cx, leher, 0, 0.0f, 0, 0.14f * d.k, 0.06f * d.k, 0.14f * d.k, gelap(r.kulit, 0.92f), 0.002f);
    float[] kepala = mul(leher, mul(ry(p[H_YAW]), mul(rx(p[H_PITCH]), rz(p[H_ROLL]))));
    float hy = d.kepalaT / 2 + 0.02f * d.k;
    Grup gk = balok(cx, kepala, 0, hy, 0, d.kepalaB, d.kepalaT, d.kepalaD, r.kulit, 0f);
    wajah(cx, gk, r, d, kepala, hy, wj);
    rambut(cx, r, d, kepala, hy);
  }

  static Poly bayangan(Ctx cx, float x, float z, float rx, float rz, float gelapAlpha) {
    int n = 18;
    float[][] t = new float[n][];
    for (int i = 0; i < n; i++) {
      float a = TAU * i / n;
      t[i] = new float[]{x + rx * c(a), 0.004f, z + rz * s(a)};
    }
    return cx.proyeksi(t, 0x1A1A24, -1, klem(gelapAlpha, 0.1f, 0.4f));
  }

  static void kaki(Ctx cx, Rupa r, Dimensi d, float[] hips, int sisi, float pitch, float lutut) {
    float[] paha = mul(hips, mul(tr(sisi * d.pinggul, 0, 0), rx(-pitch)));
    balok(cx, paha, 0, -d.paha / 2, 0, d.kakiW, d.paha, d.kakiW * 1.05f, r.celana, 0f);
    float[] betis = mul(paha, mul(tr(0, -d.paha, 0), rx(lutut)));
    balok(cx, betis, 0, -d.betis / 2 + 0.03f * d.k, 0, d.kakiW * 0.92f, d.betis - 0.06f * d.k, d.kakiW * 0.95f, gelap(r.celana, 0.93f), 0.001f);
    // sepatu
    balok(cx, betis, 0, -d.betis + 0.03f * d.k, 0.04f * d.k, d.kakiW * 1.05f, 0.09f * d.k, d.kakiW * 1.7f, r.sepatu, 0.002f);
  }

  static float[] lengan(Ctx cx, Rupa r, Dimensi d, float[] badan, int sisi, float pitch, float roll, float siku) {
    float[] bahu = mul(badan, mul(tr(sisi * (d.torsoB / 2 + d.lenganW * 0.5f), d.torsoT - 0.07f * d.k, 0), mul(rz(sisi * roll), rx(-pitch))));
    balok(cx, bahu, 0, -d.lenganA / 2 + 0.03f * d.k, 0, d.lenganW, d.lenganA, d.lenganW, r.baju, 0.001f);
    float[] sk = mul(bahu, mul(tr(0, -d.lenganA + 0.03f * d.k, 0), rx(-siku)));
    balok(cx, sk, 0, -d.lenganB / 2, 0, d.lenganW * 0.9f, d.lenganB, d.lenganW * 0.9f, r.kulit, 0.002f);
    balok(cx, sk, 0, -d.lenganB - 0.02f * d.k, 0, d.lenganW * 1.1f, 0.09f * d.k, d.lenganW * 1.1f, r.kulit, 0.003f);
    return sk;
  }

  // ---------------------------------------------------------------- rambut
  static void rambut(Ctx cx, Rupa r, Dimensi d, float[] kepala, float hy) {
    float atas = hy + d.kepalaT / 2, B = d.kepalaB, T = d.kepalaT, D = d.kepalaD, k = d.k;
    int rb = r.rambut;
    switch (r.gaya) {
      case "botak": return;
      case "topi": {
        balok(cx, kepala, 0, atas + 0.04f * k, 0, B * 1.08f, 0.12f * k, D * 1.08f, r.topi, 0.01f);
        balok(cx, kepala, 0, atas - 0.01f * k, D * 0.62f, B * 0.9f, 0.04f * k, D * 0.45f, gelap(r.topi, 0.85f), 0.011f);
        balok(cx, kepala, 0, hy + 0.05f * k, -D * 0.46f, B * 0.98f, T * 0.55f, 0.06f * k, rb, -0.01f);
        return;
      }
      case "panjang": {
        balok(cx, kepala, 0, atas + 0.045f * k, 0, B * 1.08f, 0.13f * k, D * 1.08f, rb, 0.01f);
        balok(cx, kepala, 0, hy - 0.10f * k, -D * 0.5f, B * 1.08f, T * 1.25f, 0.10f * k, rb, -0.01f);
        balok(cx, kepala, B * 0.53f, hy - 0.02f * k, -0.02f * k, 0.06f * k, T * 0.92f, D * 0.9f, rb, 0.008f);
        balok(cx, kepala, -B * 0.53f, hy - 0.02f * k, -0.02f * k, 0.06f * k, T * 0.92f, D * 0.9f, rb, 0.008f);
        balok(cx, kepala, 0, atas - 0.02f * k, D * 0.5f, B * 1.02f, 0.09f * k, 0.05f * k, rb, 0.012f);
        return;
      }
      case "kuncir": {
        balok(cx, kepala, 0, atas + 0.045f * k, 0, B * 1.08f, 0.13f * k, D * 1.08f, rb, 0.01f);
        balok(cx, kepala, 0, hy + 0.02f * k, -D * 0.5f, B * 1.04f, T * 0.8f, 0.08f * k, rb, -0.01f);
        balok(cx, kepala, 0, hy + 0.06f * k, -D * 0.5f - 0.1f * k, 0.12f * k, 0.30f * k, 0.12f * k, rb, -0.02f);
        balok(cx, kepala, 0, atas - 0.02f * k, D * 0.5f, B * 1.02f, 0.09f * k, 0.05f * k, rb, 0.012f);
        return;
      }
      case "jilbab": {
        int jb = campur(rb, 0xB04A6B, 0.0f);
        balok(cx, kepala, 0, atas + 0.05f * k, 0, B * 1.16f, 0.14f * k, D * 1.14f, jb, 0.01f);
        balok(cx, kepala, 0, hy - 0.06f * k, -D * 0.5f, B * 1.16f, T * 1.3f, 0.10f * k, jb, -0.01f);
        balok(cx, kepala, B * 0.55f, hy - 0.04f * k, 0, 0.08f * k, T * 1.05f, D * 1.12f, jb, 0.008f);
        balok(cx, kepala, -B * 0.55f, hy - 0.04f * k, 0, 0.08f * k, T * 1.05f, D * 1.12f, jb, 0.008f);
        balok(cx, kepala, 0, atas - 0.01f * k, D * 0.52f, B * 1.04f, 0.07f * k, 0.05f * k, jb, 0.012f);
        balok(cx, kepala, 0, hy - T * 0.55f, D * 0.1f, B * 1.14f, 0.10f * k, D * 1.1f, jb, 0.006f);
        return;
      }
      case "keriting": {
        balok(cx, kepala, 0, atas + 0.08f * k, 0, B * 1.25f, 0.20f * k, D * 1.25f, rb, 0.01f);
        balok(cx, kepala, 0, hy + 0.10f * k, -D * 0.4f, B * 1.2f, T * 0.7f, 0.18f * k, rb, -0.01f);
        balok(cx, kepala, B * 0.58f, hy + 0.12f * k, 0, 0.1f * k, T * 0.5f, D * 0.9f, rb, 0.008f);
        balok(cx, kepala, -B * 0.58f, hy + 0.12f * k, 0, 0.1f * k, T * 0.5f, D * 0.9f, rb, 0.008f);
        return;
      }
      case "poni": {
        balok(cx, kepala, 0, atas + 0.045f * k, 0, B * 1.08f, 0.13f * k, D * 1.08f, rb, 0.01f);
        balok(cx, kepala, 0, hy + 0.02f * k, -D * 0.5f, B * 1.04f, T * 0.8f, 0.08f * k, rb, -0.01f);
        balok(cx, kepala, 0, atas - 0.04f * k, D * 0.52f, B * 1.04f, 0.15f * k, 0.05f * k, rb, 0.012f);
        return;
      }
      default: {  // pendek
        balok(cx, kepala, 0, atas + 0.045f * k, 0, B * 1.08f, 0.13f * k, D * 1.08f, rb, 0.01f);
        balok(cx, kepala, 0, hy + 0.04f * k, -D * 0.5f, B * 1.04f, T * 0.75f, 0.07f * k, rb, -0.01f);
        balok(cx, kepala, B * 0.53f, hy + 0.10f * k, -0.02f * k, 0.05f * k, T * 0.55f, D * 0.85f, rb, 0.008f);
        balok(cx, kepala, -B * 0.53f, hy + 0.10f * k, -0.02f * k, 0.05f * k, T * 0.55f, D * 0.85f, rb, 0.008f);
        balok(cx, kepala, 0, atas - 0.01f * k, D * 0.52f, B * 1.02f, 0.07f * k, 0.05f * k, rb, 0.012f);
      }
    }
  }

  // ---------------------------------------------------------------- wajah
  /** Titik-titik datar pada bidang depan kepala (koordinat lokal x,y; pusat bidang di tengah kepala). */
  static void dekal(Ctx cx, Grup g, float[] kepala, float hy, float zDepan, float[] xy, int isi, float alpha) {
    int n = xy.length / 2;
    float[][] t = new float[n][];
    for (int i = 0; i < n; i++) t[i] = ap(kepala, xy[i * 2], hy + xy[i * 2 + 1], zDepan);
    Poly p = cx.proyeksi(t, isi, -1, alpha);
    if (p != null) g.poly.add(p);
  }

  static float[] elips(float cxl, float cyl, float rx, float ry, int n) {
    float[] o = new float[n * 2];
    for (int i = 0; i < n; i++) { float a = TAU * i / n; o[i * 2] = cxl + rx * c(a); o[i * 2 + 1] = cyl + ry * s(a); }
    return o;
  }

  /** Garis tebal sepanjang kurva (titik tengah) menjadi poligon. */
  static float[] pita(float[] tengah, float tebal) {
    int n = tengah.length / 2;
    float[] o = new float[n * 4];
    for (int i = 0; i < n; i++) {
      float x0 = tengah[Math.max(0, i - 1) * 2], y0 = tengah[Math.max(0, i - 1) * 2 + 1];
      float x1 = tengah[Math.min(n - 1, i + 1) * 2], y1 = tengah[Math.min(n - 1, i + 1) * 2 + 1];
      float dx = x1 - x0, dy = y1 - y0, l = (float) Math.sqrt(dx * dx + dy * dy);
      if (l < 1e-6f) { dx = 1; dy = 0; l = 1; }
      float nx = -dy / l * tebal / 2, ny = dx / l * tebal / 2;
      o[i * 2] = tengah[i * 2] + nx; o[i * 2 + 1] = tengah[i * 2 + 1] + ny;
      o[(2 * n - 1 - i) * 2] = tengah[i * 2] - nx; o[(2 * n - 1 - i) * 2 + 1] = tengah[i * 2 + 1] - ny;
    }
    return o;
  }

  static void wajah(Ctx cx, Grup g, Rupa r, Dimensi d, float[] kepala, float hy, KeadaanWajah w) {
    // wajah hanya digambar bila sisi depan kepala menghadap kamera
    float zf = d.kepalaD / 2 + 0.003f * d.k;
    float[] pusatDepan = ap(kepala, 0, hy, zf);
    float[] nd = apR(kepala, 0, 0, 1);
    if (nd[0] * (cx.cam.px - pusatDepan[0]) + nd[1] * (cx.cam.py - pusatDepan[1]) + nd[2] * (cx.cam.pz - pusatDepan[2]) <= 0) return;
    float B = d.kepalaB, T = d.kepalaT, k = d.k;
    String em = w.emosi;
    boolean senang = em.equals("senang") || em.equals("tertawa");
    float ex = B * 0.25f, ey = T * 0.04f;
    float mata = 1f - klem(w.kedip, 0f, 1f) * 0.92f;
    int hitam = 0x1B1B22;
    // ---- pipi merona
    if (senang) {
      dekal(cx, g, kepala, hy, zf - 0.001f, elips(-B * 0.33f, -T * 0.10f, B * 0.09f, T * 0.05f, 10), 0xFF7A8A, 0.45f);
      dekal(cx, g, kepala, hy, zf - 0.001f, elips(B * 0.33f, -T * 0.10f, B * 0.09f, T * 0.05f, 10), 0xFF7A8A, 0.45f);
    }
    // ---- mata
    for (int sd = -1; sd <= 1; sd += 2) {
      float x = sd * ex;
      if (senang && w.kedip < 0.5f) {                        // mata tertutup melengkung (^ ^)
        float[] kurva = new float[16];
        for (int i = 0; i < 8; i++) { float u = i / 7f * 2f - 1f; kurva[i * 2] = x + u * B * 0.085f; kurva[i * 2 + 1] = ey - T * 0.035f + (1f - u * u) * T * 0.07f; }
        dekal(cx, g, kepala, hy, zf, pita(kurva, T * 0.04f), hitam, 1f);
      } else if (em.equals("kaget") || em.equals("takut")) {
        dekal(cx, g, kepala, hy, zf, elips(x, ey, B * 0.075f, T * 0.105f * mata + 0.004f, 14), 0xFFFFFF, 1f);
        dekal(cx, g, kepala, hy, zf + 0.0005f, elips(x, ey, B * 0.032f, T * 0.05f * mata + 0.003f, 10), hitam, 1f);
      } else {
        float tinggi = T * 0.105f * mata + 0.006f;
        if (em.equals("marah")) tinggi *= 0.72f;
        if (em.equals("menangis") || em.equals("sedih")) tinggi *= 0.85f;
        dekal(cx, g, kepala, hy, zf, elips(x, ey, B * 0.042f, tinggi / 2, 12), hitam, 1f);
        if (mata > 0.5f) dekal(cx, g, kepala, hy, zf + 0.0005f, elips(x + B * 0.012f, ey + tinggi * 0.18f, B * 0.014f, T * 0.016f, 8), 0xFFFFFF, 1f);
      }
      // ---- alis
      float yb = ey + T * 0.15f, naik = 0f, miring = 0f;     // miring > 0: ujung dalam lebih tinggi
      switch (em) {
        case "marah": miring = -0.045f * T * 4f; naik = -0.01f; break;
        case "sedih": case "menangis": miring = 0.04f * T * 4f; naik = 0.01f; break;
        case "takut": miring = 0.03f * T * 4f; naik = 0.04f; break;
        case "kaget": naik = 0.055f * T * 3f; break;
        case "bingung": if (sd > 0) { naik = 0.04f * T * 2.5f; } else { miring = -0.02f * T * 4f; } break;
        case "senang": case "tertawa": naik = 0.02f; break;
        default: break;
      }
      float luar = x + sd * B * 0.09f, dalam = x - sd * B * 0.09f;
      float[] alis = {luar, yb + naik, (luar + dalam) / 2, yb + naik + miring * 0.5f + (em.equals("kaget") ? T * 0.015f : 0f), dalam, yb + naik + miring};
      dekal(cx, g, kepala, hy, zf, pita(alis, T * 0.03f), gelap(r.rambut, 0.7f), 1f);
      // ---- kacamata
      if (r.kacamata) {
        float rw = B * 0.115f, rh = T * 0.14f;
        float[] luarE = elips(x, ey, rw, rh, 16), dlmE = elips(x, ey, rw * 0.82f, rh * 0.8f, 16);
        float[] cin = new float[luarE.length];
        System.arraycopy(luarE, 0, cin, 0, luarE.length);
        dekal(cx, g, kepala, hy, zf + 0.001f, pitaCincin(luarE, rw * 0.18f), 0x2A2A30, 1f);
        dekal(cx, g, kepala, hy, zf + 0.0008f, dlmE, 0xCFE8FF, 0.25f);
      }
    }
    if (r.kacamata) dekal(cx, g, kepala, hy, zf + 0.001f, new float[]{-ex + B * 0.1f, ey + T * 0.02f, ex - B * 0.1f, ey + T * 0.02f, ex - B * 0.1f, ey - T * 0.005f, -ex + B * 0.1f, ey - T * 0.005f}, 0x2A2A30, 1f);
    // ---- mulut
    float my = -T * 0.20f, mw = B * 0.17f * w.lebarMulut;
    float buka = klem(w.buka, 0f, 1f);
    float lengkung = 0f;
    switch (em) {
      case "senang": lengkung = 0.9f; break;
      case "tertawa": lengkung = 1f; buka = Math.max(buka, 0.75f); break;
      case "sedih": lengkung = -0.9f; break;
      case "menangis": lengkung = -1f; buka = Math.max(buka, 0.35f); break;
      case "marah": lengkung = -0.5f; break;
      case "takut": lengkung = -0.4f; break;
      case "kaget": buka = Math.max(buka, 0.7f); break;
      case "bingung": lengkung = -0.15f; break;
      default: lengkung = 0.12f;
    }
    if (buka < 0.1f) {
      int n = 9;
      float[] kurva = new float[n * 2];
      for (int i = 0; i < n; i++) { float u = i / (float) (n - 1) * 2f - 1f; kurva[i * 2] = u * mw; kurva[i * 2 + 1] = my + lengkung * T * 0.06f * u * u - lengkung * T * 0.015f; }
      dekal(cx, g, kepala, hy, zf, pita(kurva, T * 0.032f), 0x4A2323, 1f);
    } else {
      float tinggiM = T * (0.035f + 0.17f * buka);
      float[] bentuk;
      if (em.equals("tertawa") || em.equals("senang")) {            // bentuk "D": atas datar, bawah melengkung
        int n = 12;
        bentuk = new float[(n + 1) * 2];
        for (int i = 0; i <= n; i++) {
          float a = (float) Math.PI * i / n;
          bentuk[i * 2] = mw * c(a); bentuk[i * 2 + 1] = my + T * 0.01f - tinggiM * s(a);
        }
      } else if (em.equals("kaget")) {
        bentuk = elips(0, my - T * 0.01f, mw * 0.5f, tinggiM * 0.62f, 14);
      } else {
        bentuk = elips(0, my, mw * (em.equals("menangis") ? 0.78f : 0.9f), tinggiM * 0.5f, 14);
      }
      dekal(cx, g, kepala, hy, zf, bentuk, 0x3A1517, 1f);
      if (buka > 0.35f) {                                          // lidah
        float[] lidah = elips(0, my - tinggiM * 0.32f, mw * 0.42f, tinggiM * 0.22f, 10);
        dekal(cx, g, kepala, hy, zf + 0.0006f, lidah, 0xE0707E, 1f);
      }
    }
    // ---- air mata
    if (em.equals("menangis")) {
      for (int sd = -1; sd <= 1; sd += 2) {
        float x = sd * ex;
        for (int j = 0; j < 2; j++) {
          float u = ((w.waktu * 0.55f + j * 0.5f + (sd > 0 ? 0.2f : 0f)) % 1f);
          float yy = ey - T * 0.06f - u * T * 0.28f;
          dekal(cx, g, kepala, hy, zf + 0.0007f, elips(x + sd * B * 0.02f, yy, B * 0.028f, T * 0.04f, 8), 0x8FD3FF, 1f - 0.6f * u);
        }
        dekal(cx, g, kepala, hy, zf + 0.0006f, new float[]{x - B * 0.05f, ey - T * 0.05f, x + B * 0.05f, ey - T * 0.05f, x + B * 0.05f, ey - T * 0.30f, x - B * 0.05f, ey - T * 0.30f}, 0x8FD3FF, 0.0f);
      }
    }
  }

  static float[] pitaCincin(float[] elips, float tebal) {
    int n = elips.length / 2;
    float[] o = new float[n * 4 + 4];
    float cxm = 0, cym = 0;
    for (int i = 0; i < n; i++) { cxm += elips[i * 2]; cym += elips[i * 2 + 1]; }
    cxm /= n; cym /= n;
    // cincin = lingkar luar lalu lingkar dalam balik arah; dihubungkan melalui satu titik (cukup untuk tampilan datar)
    int idx = 0;
    for (int i = 0; i <= n; i++) { int j = i % n; o[idx++] = elips[j * 2]; o[idx++] = elips[j * 2 + 1]; }
    for (int i = n; i >= 0; i--) { int j = i % n; o[idx++] = cxm + (elips[j * 2] - cxm) * 0.78f; o[idx++] = cym + (elips[j * 2 + 1] - cym) * 0.78f; }
    return java.util.Arrays.copyOf(o, idx);
  }

  // ======================================================================== lokasi (set)

  static final class Prop {
    float cx, cy, cz, sx, sy, sz, ry, vx, rentang;
    int warna;
    String teks;
    int warnaTeks;
    Prop(float cx, float cy, float cz, float sx, float sy, float sz, int w) { this.cx = cx; this.cy = cy; this.cz = cz; this.sx = sx; this.sy = sy; this.sz = sz; this.warna = w; }
  }

  /** Figuran: orang latar yang hidup sendiri (makan, ngobrol, memasak, lewat). */
  static final class Fig {
    float x, z, yaw, kec;
    String tipe;
    Rupa rupa;
  }

  static final int[] BAJU_ACAK = {0xC0392B, 0x2E86C1, 0x3E9B5B, 0xE0A526, 0x8E5BC4, 0xE07B2E, 0x2AA5A0, 0xD6537F, 0xECE7D8, 0x4C566A};
  static final int[] CELANA_ACAK = {0x2F3A55, 0x24262B, 0x6B5B45, 0x4A5A7A, 0x7A5230, 0x3C4B3C};
  static final int[] RAMBUT_ACAK = {0x1B1410, 0x2B1D14, 0x3B2A1E, 0x8A8F98, 0x5A3A22, 0x111111};
  static final int[] KULIT_ACAK = {0xF0C9A0, 0xD9A877, 0xA9714B, 0x6B4430, 0xE9BE92};
  static final String[] GAYA_ACAK = {"pendek", "panjang", "kuncir", "topi", "pendek", "jilbab", "poni", "keriting"};

  static Rupa rupaAcak(int n) {
    Rupa r = new Rupa();
    int h = Math.abs(n * 2654435761L > 0 ? (int) (n * 2654435761L >> 7) : n * 31 + 7);
    r.nama = "fig" + n;
    r.baju = BAJU_ACAK[h % BAJU_ACAK.length];
    r.celana = CELANA_ACAK[(h / 3) % CELANA_ACAK.length];
    r.rambut = RAMBUT_ACAK[(h / 5) % RAMBUT_ACAK.length];
    r.kulit = KULIT_ACAK[(h / 7) % KULIT_ACAK.length];
    r.gaya = GAYA_ACAK[(h / 11) % GAYA_ACAK.length];
    r.kacamata = (h / 13) % 4 == 0;
    r.tinggi = 0.92f + ((h / 17) % 5) * 0.045f;
    r.lebar = 0.9f + ((h / 19) % 4) * 0.12f;
    r.topi = BAJU_ACAK[(h / 23) % BAJU_ACAK.length];
    return r;
  }

  static final class Tempat {
    String id;
    int langitAtas, langitBawah, lantai1, lantai2;
    boolean dalamRuang;
    final List<Prop> prop = new ArrayList<>();
    final List<float[]> kursi = new ArrayList<>();    // x, z, yaw
    final List<Fig> fig = new ArrayList<>();
    float lebarMaks = 4.3f, belakang = -3f;
    int nFig = 0;

    Tempat tambah(float cx, float cy, float cz, float sx, float sy, float sz, int w) { prop.add(new Prop(cx, cy, cz, sx, sy, sz, w)); return this; }
    Tempat papan(float cx, float cy, float cz, float sx, float sy, float sz, int w, String t, int wt) {
      Prop p = new Prop(cx, cy, cz, sx, sy, sz, w); p.teks = t; p.warnaTeks = wt; prop.add(p); return this;
    }
    Tempat bergerak(float cx, float cy, float cz, float sx, float sy, float sz, int w, float vx, float rentang) {
      Prop p = new Prop(cx, cy, cz, sx, sy, sz, w); p.vx = vx; p.rentang = rentang; prop.add(p); return this;
    }
    Tempat pohon(float x, float z, float tinggi) {
      tambah(x, tinggi * 0.25f, z, 0.22f, tinggi * 0.5f, 0.22f, 0x7A5230);
      tambah(x, tinggi * 0.62f, z, tinggi * 0.62f, tinggi * 0.32f, tinggi * 0.62f, 0x3E8E50);
      tambah(x, tinggi * 0.88f, z, tinggi * 0.4f, tinggi * 0.26f, tinggi * 0.4f, 0x4BA05E);
      return this;
    }
    Tempat semak(float x, float z, float lebar) { tambah(x, 0.22f, z, lebar, 0.44f, lebar * 0.7f, 0x3E8E50); tambah(x + lebar * 0.2f, 0.4f, z, lebar * 0.6f, 0.3f, lebar * 0.5f, 0x4BA05E); return this; }
    Tempat tiang(float x, float z, float tinggi, int w) { return tambah(x, tinggi / 2, z, 0.1f, tinggi, 0.1f, w); }
    Tempat lampuJalan(float x, float z) { tiang(x, z, 2.6f, 0x44474F); tambah(x + 0.25f, 2.65f, z, 0.6f, 0.12f, 0.2f, 0x44474F); tambah(x + 0.5f, 2.57f, z, 0.2f, 0.08f, 0.16f, 0xFFE27A); return this; }
    /** Bangku/dingklik: tampil sebagai balok dan (bila utama) bisa diduduki tokoh cerita. */
    Tempat bangku(float x, float z, float yaw, boolean utama, int w) {
      Prop p = new Prop(x, 0.2f, z, 0.46f, 0.4f, 0.46f, w); p.ry = yaw; prop.add(p);
      if (utama) kursi.add(new float[]{x, z, yaw});
      return this;
    }
    Tempat meja(float x, float z, float lebar, float dalam, int w) {
      tambah(x, 0.72f, z, lebar, 0.07f, dalam, w);
      for (int i = -1; i <= 1; i += 2) for (int j = -1; j <= 1; j += 2) tambah(x + i * (lebar / 2 - 0.07f), 0.36f, z + j * (dalam / 2 - 0.07f), 0.07f, 0.72f, 0.07f, gelap(w, 0.7f));
      return this;
    }
    Tempat mangkuk(float x, float y, float z) { tambah(x, y + 0.05f, z, 0.26f, 0.1f, 0.26f, 0xEDE6D3); tambah(x, y + 0.105f, z, 0.23f, 0.02f, 0.23f, 0xC8431F); tambah(x + 0.04f, y + 0.12f, z, 0.08f, 0.03f, 0.08f, 0xE8C26B); return this; }
    Tempat gelas(float x, float y, float z, int w) { return tambah(x, y + 0.08f, z, 0.1f, 0.16f, 0.1f, w); }
    Tempat rakBarang(float x, float y, float z, int kolom, int baris, float lebarRak) {
      int[] w = {0xC0392B, 0xE0A526, 0x2E86C1, 0x3E9B5B, 0xD6537F, 0xECE7D8};
      for (int r = 0; r < baris; r++) {
        tambah(x, y + r * 0.42f, z, lebarRak, 0.04f, 0.28f, 0x8B5A2B);
        for (int c = 0; c < kolom; c++) tambah(x - lebarRak / 2 + 0.2f + c * (lebarRak - 0.3f) / Math.max(1, kolom - 1), y + r * 0.42f + 0.14f, z, 0.17f, 0.24f, 0.14f, w[(c + r * 2) % w.length]);
      }
      return this;
    }
    Tempat tanaman(float x, float z, float tinggi) { tambah(x, 0.16f, z, 0.3f, 0.32f, 0.3f, 0xB8643C); tambah(x, 0.32f + tinggi * 0.35f, z, 0.34f, tinggi * 0.7f, 0.34f, 0x3E8E50); return this; }
    Tempat orang(String tipe, float x, float z, float yaw, float kec) {
      Fig f = new Fig(); f.tipe = tipe; f.x = x; f.z = z; f.yaw = yaw; f.kec = kec; f.rupa = rupaAcak(id.hashCode() + 17 * (++nFig)); fig.add(f); return this;
    }
  }

  static Tempat tempat(String id, String papanTeks) {
    Tempat t = new Tempat();
    t.id = id;
    String pt = papanTeks == null ? "" : papanTeks.trim();
    switch (id) {
      case "kampus": {
        t.langitAtas = 0x8EC5E8; t.langitBawah = 0xDDEFF7; t.lantai1 = 0xB9B7AE; t.lantai2 = 0xAEACA2;
        t.tambah(0, 0.01f, 0.6f, 10f, 0.02f, 0.9f, 0xC7C4B8);
        t.tambah(0, 1.8f, -4.2f, 11f, 3.6f, 0.8f, 0xD8C8A8);
        t.tambah(-5.6f, 2.6f, -5.0f, 3f, 5.2f, 1.2f, 0xCFC2A6);
        for (int i = -3; i <= 3; i++) { t.tambah(i * 1.4f, 2.4f, -3.76f, 0.7f, 0.8f, 0.06f, 0x6FA3C9); t.tambah(i * 1.4f, 1.2f, -3.76f, 0.7f, 0.8f, 0.06f, 0x6FA3C9); }
        t.tambah(0, 0.6f, -3.74f, 1.3f, 1.2f, 0.08f, 0x7B5A3A);
        t.papan(0, 3.2f, -3.74f, 3.6f, 0.5f, 0.08f, 0x234A8C, pt.isEmpty() ? "KAMPUS" : pt, 0xFFFFFF);
        t.tiang(-1.2f, -3.2f, 3.4f, 0xAAAAAA); t.tambah(-0.7f, 3.0f, -3.2f, 0.9f, 0.55f, 0.04f, 0xC0392B); t.tambah(-0.7f, 2.45f, -3.2f, 0.9f, 0.55f, 0.04f, 0xECE7D8);
        t.pohon(-3.4f, -1.8f, 2.6f); t.pohon(3.5f, -2.0f, 2.9f); t.pohon(-3.8f, 1.5f, 2.2f); t.pohon(4.4f, 1.6f, 2.4f);
        t.semak(-2.4f, -2.7f, 1.0f); t.semak(2.4f, -2.8f, 1.1f); t.semak(0, -3.0f, 0.9f);
        t.bangku(-1.9f, -1.4f, 0f, true, 0x9C7A55); t.bangku(1.9f, -1.4f, 0f, true, 0x9C7A55);
        t.tambah(-1.9f, 0.22f, -1.4f, 1.5f, 0.44f, 0.45f, 0x9C7A55); t.tambah(1.9f, 0.22f, -1.4f, 1.5f, 0.44f, 0.45f, 0x9C7A55);
        t.tambah(-1.9f, 0.62f, -1.7f, 1.5f, 0.4f, 0.08f, 0x8C6A45); t.tambah(1.9f, 0.62f, -1.7f, 1.5f, 0.4f, 0.08f, 0x8C6A45);
        t.tambah(-0.3f, 0.12f, -1.5f, 0.34f, 0.24f, 0.2f, 0xC0392B);         // tas
        t.tambah(3.8f, 0.5f, -0.4f, 0.18f, 1.0f, 0.5f, 0x2E86C1); t.tambah(3.8f, 0.2f, -0.2f, 0.18f, 0.06f, 0.5f, 0x24262B);   // sepeda
        t.lampuJalan(-3.9f, -1.2f); t.lampuJalan(4.1f, -1.6f);
        t.papan(2.8f, 1.5f, -3.7f, 1.4f, 1.0f, 0.06f, 0xF4E8C8, "INFO", 0x234A8C);
        t.orang("jalan", -3f, -2.9f, 0f, 0.7f).orang("jalan", 4f, -3.0f, 0f, 0.55f).orang("ngobrol", -3.2f, -2.2f, 0.9f, 0f).orang("ngobrol", -2.5f, -2.2f, -0.9f, 0f).orang("jalan", 0f, -3.2f, 0f, 0.9f);
        t.lebarMaks = 4.5f;
        break;
      }
      case "rumah": {
        t.dalamRuang = true; t.langitAtas = 0xE9DCC6; t.langitBawah = 0xE9DCC6; t.lantai1 = 0xB98F62; t.lantai2 = 0xAD8458;
        t.tambah(0, 1.5f, -3.2f, 11f, 3f, 0.2f, 0xEBDDC5);
        t.tambah(-4.6f, 1.5f, 0f, 0.2f, 3f, 7f, 0xE5D6BC); t.tambah(4.6f, 1.5f, 0f, 0.2f, 3f, 7f, 0xE5D6BC);
        t.tambah(0, 0.01f, -1.6f, 4.6f, 0.02f, 3.0f, 0xB05A4A);                       // karpet
        t.tambah(0, 0.2f, -2.5f, 3.2f, 0.4f, 1.1f, 0x6B8FB5); t.tambah(0, 0.7f, -2.95f, 3.2f, 0.7f, 0.3f, 0x5D7FA3);
        t.tambah(-1.7f, 0.5f, -2.5f, 0.3f, 0.5f, 1.1f, 0x5D7FA3); t.tambah(1.7f, 0.5f, -2.5f, 0.3f, 0.5f, 1.1f, 0x5D7FA3);
        t.tambah(-0.7f, 0.35f, -2.35f, 0.5f, 0.3f, 0.2f, 0xE0A526); t.tambah(0.7f, 0.35f, -2.35f, 0.5f, 0.3f, 0.2f, 0xD6537F);
        t.meja(0, -1.0f, 1.6f, 0.8f, 0x8B5E3C); t.mangkuk(-0.3f, 0.76f, -1.0f); t.gelas(0.4f, 0.76f, -1.0f, 0x9CD3EC);
        t.tambah(3.2f, 0.45f, -2.9f, 1.5f, 0.9f, 0.4f, 0x4A3A2C); t.tambah(3.2f, 1.2f, -2.9f, 1.3f, 0.75f, 0.1f, 0x1B1F2A);
        t.tambah(-3.4f, 1.9f, -3.05f, 1.2f, 0.9f, 0.06f, 0xC9A66B); t.tambah(-3.4f, 1.9f, -3.0f, 1.0f, 0.7f, 0.06f, 0x8FB7D1);
        t.tambah(-3.7f, 1.0f, -3.05f, 0.5f, 2.0f, 0.12f, 0xA33B3B); t.tambah(-3.1f, 1.0f, -3.05f, 0.5f, 2.0f, 0.12f, 0xA33B3B);   // tirai
        t.rakBarang(1.9f, 0.9f, -3.0f, 4, 3, 1.4f);
        t.tanaman(-3.6f, -2.0f, 1.0f); t.tanaman(4.0f, -1.2f, 0.8f);
        t.tiang(-2.8f, -0.6f, 1.5f, 0x6B4E32); t.tambah(-2.8f, 1.6f, -0.6f, 0.5f, 0.35f, 0.5f, 0xF5E6A8);    // lampu berdiri
        t.papan(2.0f, 2.3f, -3.1f, 0.6f, 0.6f, 0.05f, 0xECE7D8, "12", 0x24262B);
        t.bangku(-0.7f, -2.45f, 0f, true, 0x6B8FB5); t.bangku(0.7f, -2.45f, 0f, true, 0x6B8FB5);
        t.lebarMaks = 4.2f;
        break;
      }
      case "sekolah": {
        t.dalamRuang = true; t.langitAtas = 0xEEE6D2; t.langitBawah = 0xEEE6D2; t.lantai1 = 0xC9B58A; t.lantai2 = 0xBEA97D;
        t.tambah(0, 1.5f, -3.4f, 11f, 3f, 0.2f, 0xF1EBD9);
        t.tambah(-4.6f, 1.5f, 0f, 0.2f, 3f, 7f, 0xEAE3CF); t.tambah(4.6f, 1.5f, 0f, 0.2f, 3f, 7f, 0xEAE3CF);
        t.papan(0, 1.7f, -3.25f, 3.6f, 1.3f, 0.08f, 0x2F5B45, pt.isEmpty() ? "KELAS" : pt, 0xF1F1E6);
        t.tambah(0, 0.06f, -2.7f, 4.0f, 0.12f, 0.9f, 0xB9936A);
        t.tambah(-0.8f, 0.78f, -2.9f, 1.4f, 0.06f, 0.7f, 0x8C6A45); t.tambah(-0.8f, 0.38f, -2.9f, 1.3f, 0.76f, 0.6f, 0x7A5A3A);   // meja guru
        t.tambah(3.5f, 2.2f, -3.2f, 0.9f, 0.6f, 0.06f, 0xCC3B3B); t.papan(-3.4f, 2.0f, -3.25f, 1.3f, 0.9f, 0.05f, 0xF4E8C8, "PETA", 0x3E6B4B);
        t.papan(3.3f, 1.4f, -3.25f, 0.8f, 0.8f, 0.05f, 0xECE7D8, "JAM", 0x24262B);
        t.tiang(-4.2f, -3.0f, 2.8f, 0xAAAAAA); t.tambah(-4.0f, 2.6f, -3.0f, 0.5f, 0.32f, 0.04f, 0xC0392B); t.tambah(-4.0f, 2.28f, -3.0f, 0.5f, 0.32f, 0.04f, 0xECE7D8);
        t.rakBarang(3.8f, 0.5f, -3.0f, 3, 3, 1.3f);
        for (int i = -1; i <= 1; i += 2) { t.tambah(i * 2.4f, 0.65f, -0.6f, 1.2f, 0.07f, 0.7f, 0xC59C6A); t.tambah(i * 2.4f, 0.32f, -0.6f, 1.0f, 0.64f, 0.05f, 0x8C6A45); t.bangku(i * 2.4f, 0.05f, 0f, true, 0x4D6B9A); }
        for (int i = -1; i <= 1; i++) { t.tambah(i * 1.5f, 0.6f, -1.6f, 1.0f, 0.06f, 0.6f, 0xC59C6A); t.tambah(i * 1.5f, 0.3f, -1.6f, 0.9f, 0.6f, 0.05f, 0x8C6A45); t.bangku(i * 1.5f, -1.1f, 0f, false, 0x4D6B9A); }
        t.orang("duduk_ngobrol", -1.5f, -1.1f, 0f, 0f).orang("duduk", 0f, -1.1f, 0f, 0f).orang("duduk_ngobrol", 1.5f, -1.1f, 0f, 0f);
        t.lebarMaks = 4.2f;
        break;
      }
      case "kantor": {
        t.dalamRuang = true; t.langitAtas = 0xE3E7EA; t.langitBawah = 0xE3E7EA; t.lantai1 = 0x8B9097; t.lantai2 = 0x82878E;
        t.tambah(0, 1.5f, -3.3f, 11f, 3f, 0.2f, 0xD9DEE2);
        t.tambah(-4.6f, 1.5f, 0f, 0.2f, 3f, 7f, 0xD3D9DD); t.tambah(4.6f, 1.5f, 0f, 0.2f, 3f, 7f, 0xD3D9DD);
        t.tambah(0, 1.9f, -3.15f, 4f, 1.6f, 0.06f, 0x9FC6E3);
        t.tambah(0, 0.7f, -2.2f, 3.4f, 0.08f, 1.0f, 0x8A5F3C); t.tambah(-1.5f, 0.35f, -2.2f, 0.1f, 0.7f, 0.9f, 0x6E4A2C); t.tambah(1.5f, 0.35f, -2.2f, 0.1f, 0.7f, 0.9f, 0x6E4A2C);
        t.tambah(-0.8f, 1.0f, -2.3f, 0.8f, 0.5f, 0.06f, 0x22262E); t.tambah(0.8f, 1.0f, -2.3f, 0.8f, 0.5f, 0.06f, 0x22262E);
        t.tambah(0, 0.78f, -2.0f, 0.5f, 0.04f, 0.2f, 0x24262B); t.gelas(1.4f, 0.74f, -2.1f, 0xE0A526);
        t.tambah(3.5f, 0.4f, -2.6f, 0.5f, 0.8f, 0.5f, 0x4E7A4B); t.tambah(-3.5f, 0.5f, -2.6f, 0.9f, 1.0f, 0.5f, 0x9AA0A8);
        t.papan(-3.3f, 2.3f, -3.15f, 1.6f, 0.4f, 0.06f, 0x2B3A5C, pt.isEmpty() ? "KANTOR" : pt, 0xFFFFFF);
        t.papan(3.0f, 1.9f, -3.15f, 1.6f, 1.0f, 0.05f, 0xF5F5F0, "RAPAT", 0x2B3A5C);
        t.tambah(3.9f, 0.55f, -1.0f, 0.4f, 1.1f, 0.4f, 0x9FC6E3); t.tambah(3.9f, 1.2f, -1.0f, 0.3f, 0.3f, 0.3f, 0xCFE8FF);     // dispenser
        t.tanaman(-4.0f, -1.2f, 1.1f); t.tanaman(4.0f, -2.6f, 0.9f);
        t.tambah(-3.0f, 0.4f, -1.0f, 1.2f, 0.8f, 0.6f, 0x8A5F3C); t.tambah(-3.0f, 0.95f, -1.0f, 0.6f, 0.3f, 0.06f, 0x22262E);
        t.bangku(-0.8f, -1.3f, 0f, true, 0x3A3F4A); t.bangku(0.8f, -1.3f, 0f, true, 0x3A3F4A);
        t.orang("duduk", -3.0f, -1.7f, 0f, 0f).orang("ngobrol", 3.0f, -1.7f, -0.6f, 0f).orang("ngobrol", 3.7f, -1.7f, 0.6f, 0f);
        t.lebarMaks = 4.2f;
        break;
      }
      case "pasar": {
        t.langitAtas = 0x9DCDE8; t.langitBawah = 0xE6EFEA; t.lantai1 = 0xA39A89; t.lantai2 = 0x9A917F;
        t.tambah(0, 1.6f, -4.3f, 11f, 3.2f, 0.6f, 0xCDBF9E);
        int[] tenda = {0xC0392B, 0x2E86C1, 0xE0A526, 0x3E9B5B};
        for (int i = 0; i < 4; i++) {
          float x = -3.6f + i * 2.4f;
          t.tambah(x, 0.45f, -3.0f, 1.8f, 0.9f, 0.9f, 0x9A7449);
          t.tambah(x, 2.4f, -3.0f, 2.1f, 0.12f, 1.4f, tenda[i]);
          t.tambah(x - 0.95f, 1.2f, -3.45f, 0.07f, 2.4f, 0.07f, 0x6B4E32); t.tambah(x + 0.95f, 1.2f, -3.45f, 0.07f, 2.4f, 0.07f, 0x6B4E32);
          t.tambah(x - 0.4f, 1.0f, -3.0f, 0.5f, 0.25f, 0.5f, i % 2 == 0 ? 0xD9842B : 0x6FAE4B);
          t.tambah(x + 0.4f, 1.0f, -3.0f, 0.5f, 0.25f, 0.5f, i % 2 == 0 ? 0xC0392B : 0xE9D26A);
          t.tambah(x, 0.12f, -2.4f, 0.7f, 0.24f, 0.4f, 0xB58B55);           // peti
          t.tambah(x + 0.6f, 0.9f, -2.5f, 0.3f, 0.18f, 0.3f, 0xE0A526);
        }
        t.papan(0, 3.0f, -3.9f, 3.4f, 0.5f, 0.08f, 0x8A3B2B, pt.isEmpty() ? "PASAR" : pt, 0xFFF1C9);
        t.tambah(3.3f, 0.2f, 0.4f, 0.9f, 0.4f, 0.9f, 0x9A7449); t.tambah(3.3f, 0.5f, 0.4f, 0.7f, 0.2f, 0.7f, 0xD9842B);
        t.tambah(-3.4f, 0.2f, 0.6f, 0.9f, 0.4f, 0.9f, 0x9A7449); t.tambah(-3.4f, 0.5f, 0.6f, 0.7f, 0.2f, 0.7f, 0x6FAE4B);
        t.tambah(-4.3f, 0.5f, -1.2f, 0.3f, 1.0f, 0.5f, 0x24262B); t.tambah(-4.3f, 0.9f, -1.1f, 1.0f, 0.2f, 0.4f, 0xC0392B);        // motor
        t.papan(-1.2f, 1.7f, -2.5f, 1.0f, 0.4f, 0.05f, 0xF4E8C8, "BUAH", 0xC0392B); t.papan(1.2f, 1.7f, -2.5f, 1.0f, 0.4f, 0.05f, 0xF4E8C8, "SAYUR", 0x3E9B5B);
        t.orang("ngobrol", -3.6f, -3.9f, 0f, 0f).orang("ngobrol", 1.2f, -3.9f, 0f, 0f).orang("jalan", -4f, -2.1f, 0f, 0.7f).orang("jalan", 4f, -2.2f, 0f, 0.6f).orang("jalan", 0f, -1.9f, 0f, 0.8f);
        t.lebarMaks = 4.6f;
        break;
      }
      case "taman": {
        t.langitAtas = 0x86C1EA; t.langitBawah = 0xDDEFF7; t.lantai1 = 0x7FB36A; t.lantai2 = 0x76AA61;
        t.tambah(0, 0.012f, 0.3f, 2.2f, 0.024f, 9f, 0xD4C7A4);
        t.pohon(-3.6f, -2.4f, 3.2f); t.pohon(3.8f, -2.8f, 3.6f); t.pohon(-2.4f, -3.4f, 2.8f); t.pohon(2.5f, -3.5f, 3.0f); t.pohon(4.2f, 1.2f, 2.6f); t.pohon(-4.3f, 0.8f, 2.9f);
        t.semak(-1.6f, -2.2f, 1.1f); t.semak(1.8f, -2.4f, 1.2f); t.semak(3.2f, -0.6f, 0.9f);
        for (int i = 0; i < 6; i++) t.tambah(-4.0f + i * 1.6f, 0.15f, -1.7f + (i % 2) * 0.3f, 0.18f, 0.3f, 0.18f, i % 2 == 0 ? 0xE0507A : 0xF2C94C);   // bunga
        t.bangku(-2.4f, -0.9f, 0f, true, 0x9C7A55); t.tambah(-2.4f, 0.2f, -0.9f, 1.5f, 0.4f, 0.5f, 0x9C7A55); t.tambah(-2.4f, 0.55f, -1.15f, 1.5f, 0.4f, 0.1f, 0x9C7A55);
        t.bangku(2.5f, -0.9f, 0f, true, 0x9C7A55); t.tambah(2.5f, 0.2f, -0.9f, 1.5f, 0.4f, 0.5f, 0x9C7A55); t.tambah(2.5f, 0.55f, -1.15f, 1.5f, 0.4f, 0.1f, 0x9C7A55);
        t.tambah(0, 0.18f, -3.0f, 1.8f, 0.36f, 1.8f, 0xB8B6AE); t.tambah(0, 0.42f, -3.0f, 1.0f, 0.2f, 1.0f, 0x8FC7E8); t.tambah(0, 0.9f, -3.0f, 0.25f, 0.8f, 0.25f, 0xB8B6AE);
        t.lampuJalan(-3.1f, -1.6f); t.lampuJalan(3.4f, -1.8f);
        t.tambah(3.9f, 0.45f, 0.5f, 0.8f, 0.9f, 0.6f, 0xD6537F); t.tambah(3.9f, 1.1f, 0.5f, 1.1f, 0.12f, 0.9f, 0xECE7D8);   // gerobak jajan
        t.papan(3.9f, 1.35f, 0.5f, 0.9f, 0.3f, 0.06f, 0xC0392B, "BAKSO", 0xFFFFFF);
        t.tambah(-4.2f, 0.7f, 0.4f, 0.1f, 1.4f, 1.6f, 0x2E86C1); t.tambah(-4.2f, 1.4f, 0.4f, 0.1f, 0.1f, 1.8f, 0xC0392B);   // ayunan/perosotan sederhana
        t.orang("jalan", -4f, -2.9f, 0f, 0.6f).orang("lari", 4f, -2.7f, 0f, 1.7f).orang("jalan", 4f, -3.2f, 0f, 0.5f).orang("ngobrol", 3.6f, 1.0f, -2.2f, 0f);
        t.lebarMaks = 4.8f;
        break;
      }
      case "jalan": {
        t.langitAtas = 0x86B8DD; t.langitBawah = 0xDDE6EA; t.lantai1 = 0x8D9096; t.lantai2 = 0x84878D;
        t.tambah(0, 0.01f, -1.2f, 18f, 0.02f, 2.6f, 0x4A4D55);
        for (int i = -6; i <= 6; i++) t.tambah(i * 1.4f, 0.025f, -1.2f, 0.7f, 0.01f, 0.08f, 0xF2F2E6);
        t.tambah(0, 0.04f, -3.3f, 18f, 0.08f, 1.2f, 0xB7B2A5);
        int[] gedung = {0xC9A88C, 0x9FB4C7, 0xD6C88B, 0xB59AB8, 0xA7C4A0};
        int[] atap = {0xC0392B, 0x2E86C1, 0xE0A526, 0x3E9B5B, 0x8E5BC4};
        String[] toko = {"TOKO ABC", "APOTEK", "BAKERY", "KOPI", "WARNET"};
        for (int i = 0; i < 5; i++) {
          float x = -4.8f + i * 2.4f, h = 3.2f + (i % 3) * 1.3f;
          t.tambah(x, h / 2, -5.4f, 2.3f, h, 1.2f, gedung[i]);
          t.tambah(x, 2.3f, -4.7f, 2.2f, 0.1f, 0.7f, atap[i]);
          t.papan(x, 2.75f, -4.76f, 1.9f, 0.4f, 0.06f, atap[i], toko[i], 0xFFFFFF);
          for (int j = 1; j < (int) (h / 1.1f); j++) { t.tambah(x - 0.5f, 2.6f + j * 0.9f, -4.78f, 0.5f, 0.5f, 0.05f, 0x7FA9CC); t.tambah(x + 0.5f, 2.6f + j * 0.9f, -4.78f, 0.5f, 0.5f, 0.05f, 0x7FA9CC); }
          t.tambah(x, 0.9f, -4.76f, 0.9f, 1.8f, 0.06f, 0x7B5A3A);
        }
        t.tambah(-8f, 2.8f, -5.4f, 2.3f, 5.6f, 1.2f, 0xB59AB8); t.tambah(8f, 2.8f, -5.4f, 2.3f, 5.6f, 1.2f, 0xA7C4A0);
        t.bergerak(-8f, 0.4f, -1.5f, 1.9f, 0.5f, 0.9f, 0xC0392B, 1.1f, 10f); t.bergerak(-8f, 0.85f, -1.5f, 1.0f, 0.4f, 0.8f, 0x8FB7D1, 1.1f, 10f);
        t.bergerak(6f, 0.4f, -0.9f, 1.7f, 0.5f, 0.9f, 0xE0A526, -1.5f, 10f); t.bergerak(6f, 0.85f, -0.9f, 0.9f, 0.4f, 0.8f, 0xCFE8FF, -1.5f, 10f);
        t.lampuJalan(-3.8f, -2.8f); t.lampuJalan(3.8f, -2.8f); t.pohon(-1.5f, -3.0f, 2.2f); t.pohon(1.6f, -3.1f, 2.4f);
        t.tambah(2.2f, 0.2f, -2.5f, 0.3f, 0.4f, 0.3f, 0xE07B2E);       // kerucut
        t.papan(-1.2f, 3.9f, -4.7f, 2.2f, 0.45f, 0.06f, 0x234A8C, pt.isEmpty() ? "JALAN RAYA" : pt, 0xFFFFFF);
        t.bangku(-3.0f, -2.3f, 0f, false, 0x9C7A55); t.tambah(-3.0f, 0.2f, -2.3f, 1.4f, 0.4f, 0.45f, 0x9C7A55);
        t.orang("jalan", -4f, -3.0f, 0f, 0.8f).orang("jalan", 4f, -3.2f, 0f, 0.6f).orang("jalan", 0f, -3.4f, 0f, 1.0f).orang("lari", -4f, -3.6f, 0f, 1.8f);
        t.lebarMaks = 5.0f;
        break;
      }
      default: {   // warung (semi terbuka di sisi kanan)
        t.dalamRuang = false; t.langitAtas = 0x9CCBE8; t.langitBawah = 0xE3EEF0; t.lantai1 = 0xB39A78; t.lantai2 = 0xA88E6C;
        t.tambah(0, 1.6f, -3.3f, 9.6f, 3.2f, 0.2f, 0xD9B88F);
        t.tambah(-4.7f, 1.6f, 0f, 0.2f, 3.2f, 7.5f, 0xCFAE83);
        t.tambah(9.2f, 0.012f, -0.4f, 9f, 0.024f, 9f, 0x7FB36A);                  // halaman depan di luar warung
        t.tambah(8.5f, 2.6f, -6.5f, 3f, 5.2f, 1.2f, 0xC9A88C); t.tambah(12f, 2.2f, -6.5f, 3f, 4.4f, 1.2f, 0x9FB4C7);
        t.pohon(6.0f, -2.2f, 3.4f); t.pohon(8.2f, -0.6f, 3.0f); t.pohon(6.8f, 1.8f, 2.6f);
        t.tambah(5.7f, 0.5f, 0.4f, 0.3f, 1.0f, 0.5f, 0x24262B); t.tambah(5.7f, 0.95f, 0.5f, 1.1f, 0.22f, 0.4f, 0x2E86C1);        // motor
        t.lampuJalan(5.2f, -1.4f);
        // meja kasir / dapur
        t.tambah(0, 0.5f, -2.2f, 3.6f, 1.0f, 0.8f, 0x8B5A2B); t.tambah(0, 1.03f, -2.2f, 3.8f, 0.07f, 0.95f, 0xC89B63);
        t.tambah(-1.3f, 1.33f, -2.2f, 0.62f, 0.5f, 0.62f, 0x9A9AA3); t.tambah(-1.3f, 1.62f, -2.2f, 0.68f, 0.06f, 0.68f, 0x7E7E88);
        t.tambah(-0.45f, 1.28f, -2.2f, 0.5f, 0.4f, 0.5f, 0x8D8D92); t.tambah(-0.45f, 1.5f, -2.2f, 0.56f, 0.05f, 0.56f, 0x74747C);
        t.mangkuk(0.3f, 1.06f, -2.0f); t.mangkuk(0.75f, 1.06f, -2.0f);
        t.tambah(1.25f, 1.2f, -2.2f, 0.55f, 0.3f, 0.45f, 0xE8C26B); t.tambah(1.25f, 1.5f, -2.2f, 0.55f, 0.3f, 0.45f, 0xEFD07F); t.tambah(1.65f, 1.18f, -2.2f, 0.28f, 0.26f, 0.28f, 0xC0392B);
        t.tambah(1.0f, 1.18f, -1.9f, 0.1f, 0.2f, 0.1f, 0xC0392B); t.tambah(1.15f, 1.18f, -1.9f, 0.1f, 0.2f, 0.1f, 0x3E9B5B);     // botol saus
        t.tambah(1.6f, 1.14f, -1.95f, 0.3f, 0.12f, 0.24f, 0x24262B);                                                            // kasir
        t.papan(0, 2.55f, -3.1f, 3.4f, 0.75f, 0.1f, 0xB8312B, pt.isEmpty() ? "WARUNG MAKAN" : pt, 0xFFE9A8);
        // atap / kanopi dan tiangnya
        t.tambah(0, 3.05f, -1.8f, 7.6f, 0.1f, 3.0f, 0x2E7D6B);
        for (int i = -4; i <= 4; i++) if (i % 2 == 0) t.tambah(i * 0.85f, 3.04f, -0.3f, 0.85f, 0.12f, 0.1f, 0xEDE7D2);
        t.tiang(-3.9f, -0.3f, 3.0f, 0x6B4E32); t.tiang(3.9f, -0.3f, 3.0f, 0x6B4E32);
        for (int i = -2; i <= 2; i++) { t.tambah(i * 1.4f, 2.9f, -1.0f, 0.02f, 0.2f, 0.02f, 0x24262B); t.tambah(i * 1.4f, 2.72f, -1.0f, 0.13f, 0.18f, 0.13f, 0xFFE27A); }   // lampu gantung
        t.papan(-3.0f, 1.8f, -3.15f, 1.3f, 1.4f, 0.06f, 0xF4E8C8, "MENU", 0x5A3A22);
        t.papan(-3.0f, 2.35f, -3.1f, 1.0f, 0.3f, 0.06f, 0xF4E8C8, "ES TEH 3K", 0x2E86C1);
        t.rakBarang(2.6f, 1.6f, -3.1f, 5, 2, 1.5f);
        t.tambah(3.9f, 0.9f, -2.9f, 0.8f, 1.8f, 0.7f, 0xE8EEF2); t.tambah(3.55f, 1.2f, -2.52f, 0.05f, 0.5f, 0.05f, 0x8A8F98);     // kulkas
        t.tanaman(-4.2f, -2.6f, 1.0f); t.tambah(4.1f, 0.3f, -1.3f, 0.4f, 0.6f, 0.4f, 0x2F6FB3);                                 // tong sampah
        // meja pelanggan di kiri dan kanan, lengkap dengan seblaknya
        t.meja(-3.2f, -1.4f, 1.0f, 0.8f, 0xB77B42); t.mangkuk(-3.45f, 0.76f, -1.4f); t.mangkuk(-2.95f, 0.76f, -1.4f); t.gelas(-3.2f, 0.76f, -1.15f, 0x9CD3EC);
        t.bangku(-4.0f, -1.4f, (float) (Math.PI / 2), true, 0x2F6FB3); t.bangku(-2.4f, -1.4f, (float) (-Math.PI / 2), true, 0x2F6FB3);
        t.meja(3.2f, -1.4f, 1.0f, 0.8f, 0xB77B42); t.mangkuk(2.95f, 0.76f, -1.4f); t.mangkuk(3.45f, 0.76f, -1.4f); t.gelas(3.2f, 0.76f, -1.65f, 0xE0A526);
        t.bangku(2.4f, -1.4f, (float) (Math.PI / 2), false, 0xC0392B); t.bangku(4.0f, -1.4f, (float) (-Math.PI / 2), false, 0xC0392B);
        t.orang("masak", -1.3f, -2.95f, 0f, 0f).orang("ngobrol", 0.9f, -2.95f, 0f, 0f);
        t.orang("makan", 2.4f, -1.4f, (float) (Math.PI / 2), 0f).orang("makan", 4.0f, -1.4f, (float) (-Math.PI / 2), 0f);
        t.orang("jalan", 7f, -2.6f, 0f, 0.7f);
        t.lebarMaks = 4.4f;
      }
    }
    return t;
  }

  // ======================================================================== dunia

  /** Keadaan satu tokoh dalam satu adegan. */
  static final class Seg {
    boolean hadir;
    float x0, z0, x1, z1, yaw0, yaw1;
    float gerakMulai = 0.15f, gerakDur = 0f;
    String keadaan = "idle", sebelumnya = "idle";
    float fase0, fase1;
    boolean duduk, bicara;
    String emosi = "netral";
    boolean isyaratBicara;
    int kursi = -1;
    String inter = "", benda = "";   // interaksi alat peraga yang berlaku di adegan ini
    boolean interAktif, interLanjut; // aktif = tangan bergerak; lanjut = sudah disiapkan adegan sebelumnya
  }

  public static final class Dunia {
    final Naskah ns;
    final Seg[][] seg;          // [adegan][tokoh]
    final Tempat[] tempatAdegan;
    final float[] pusatX;       // pusat kelompok per adegan
    final int N, M;
    float total;
    int W, H;

    public Dunia(Naskah n) {
      ns = n; N = n.adegan.size(); M = n.cast.size();
      seg = new Seg[N][M];
      tempatAdegan = new Tempat[N];
      pusatX = new float[N];
      bangun();
    }

    public float durasi() { return total; }

    int cari(String nama) {
      if (nama == null) return -1;
      for (int i = 0; i < M; i++) if (ns.cast.get(i).nama.equalsIgnoreCase(nama.trim())) return i;
      return -1;
    }

    static String norAksi(String a) {
      String k = a == null ? "" : a.trim().toLowerCase(Locale.ROOT);
      switch (k) {
        case "jalan": case "berjalan": case "walk": return "jalan";
        case "lari": case "berlari": case "run": return "lari";
        case "lompat": case "melompat": case "jump": return "lompat";
        case "duduk": case "sit": return "duduk";
        case "berdiri": case "stand": return "berdiri";
        case "tunjuk": case "menunjuk": return "tunjuk";
        case "lambai": case "melambai": case "wave": return "lambai";
        case "angkat_bahu": case "bahu": case "shrug": return "angkat_bahu";
        case "makan": case "eat": return "makan";
        case "minum": case "drink": return "minum";
        case "garuk": case "garuk_kepala": return "garuk";
        case "tepuk": case "bertepuk": case "tepuk_tangan": return "tepuk";
        case "kipas": case "kepedasan": return "kipas";
        case "pegang_perut": case "perut": return "pegang_perut";
        default: return Interaksi3D.adalah(k) ? k : "bicara";
      }
    }

    static String norEmosi(String e) {
      String k = e == null ? "" : e.trim().toLowerCase(Locale.ROOT);
      String[] ok = {"senang", "sedih", "marah", "kaget", "tertawa", "menangis", "takut", "bingung"};
      for (String o : ok) if (k.equals(o) || k.startsWith(o)) return o;
      if (k.contains("happy") || k.contains("gembira")) return "senang";
      if (k.contains("sad")) return "sedih";
      if (k.contains("angry") || k.contains("kesal")) return "marah";
      if (k.contains("surpris") || k.contains("terkejut")) return "kaget";
      if (k.contains("laugh")) return "tertawa";
      if (k.contains("cry")) return "menangis";
      if (k.contains("fear") || k.contains("scared")) return "takut";
      return "netral";
    }

    private void bangun() {
      float spasi = ns.rasio < 0.8f ? 1.25f : 1.6f;
      float[] px = new float[M], pz = new float[M], yaw = new float[M], fase = new float[M];
      boolean[] duduk = new boolean[M];
      int[] kursiDipakai = new int[M];
      String[] keadaanTerakhir = new String[M];
      java.util.Arrays.fill(keadaanTerakhir, "idle");
      java.util.Arrays.fill(kursiDipakai, -1);
      String[] interT = new String[M], bendaT = new String[M];
      java.util.Arrays.fill(interT, "");
      java.util.Arrays.fill(bendaT, "");
      List<Integer> hadirSkrg = new ArrayList<>();
      String lokasiSkrg = "";
      Tempat tp = null;
      float t0 = 0;
      for (int i = 0; i < N; i++) {
        Adegan a = ns.adegan.get(i);
        String lok = a.lokasi == null || a.lokasi.isEmpty() ? (lokasiSkrg.isEmpty() ? "warung" : lokasiSkrg) : a.lokasi.toLowerCase(Locale.ROOT);
        // kumpulkan hadir adegan ini
        List<Integer> hd = new ArrayList<>();
        for (String nm : a.hadir) { int k = cari(nm); if (k >= 0 && !hd.contains(k)) hd.add(k); }
        int pembicara = cari(a.tokoh);
        if (hd.isEmpty()) hd.addAll(hadirSkrg);
        if (pembicara >= 0 && !hd.contains(pembicara)) hd.add(pembicara);
        if (hd.isEmpty()) for (int k = 0; k < Math.min(M, 2); k++) hd.add(k);
        Collections.sort(hd);
        boolean baru = !lok.equals(lokasiSkrg);
        if (baru) {
          tp = tempat(lok, a.papan);
          lokasiSkrg = lok;
          // gabungkan semua yang hadir selama lokasi ini
          List<Integer> uni = new ArrayList<>(hd);
          for (int j = i + 1; j < N; j++) {
            Adegan b = ns.adegan.get(j);
            String lb = b.lokasi == null || b.lokasi.isEmpty() ? lok : b.lokasi.toLowerCase(Locale.ROOT);
            if (!lb.equals(lok)) break;
            for (String nm : b.hadir) { int k = cari(nm); if (k >= 0 && !uni.contains(k)) uni.add(k); }
            int pb = cari(b.tokoh);
            if (pb >= 0 && !uni.contains(pb)) uni.add(pb);
          }
          Collections.sort(uni);
          int nu = uni.size();
          for (int q = 0; q < nu; q++) {
            int k = uni.get(q);
            float ux = (q - (nu - 1) / 2f) * spasi;
            px[k] = ux; pz[k] = -0.12f * (ux / spasi) * (ux / spasi) * 0.5f;
            yaw[k] = (float) Math.atan2(-ux * 0.35f, 2.2f);
            duduk[k] = false; kursiDipakai[k] = -1; keadaanTerakhir[k] = "idle"; interT[k] = ""; bendaT[k] = "";
          }
        }
        tempatAdegan[i] = tp;
        hadirSkrg = hd;
        float dur = Math.max(0.5f, a.dur);

        // fokus percakapan
        for (int k = 0; k < M; k++) seg[i][k] = new Seg();
        for (int k : hd) {
          Seg sg = seg[i][k];
          sg.hadir = true;
          sg.x0 = px[k]; sg.z0 = pz[k]; sg.yaw0 = yaw[k]; sg.fase0 = fase[k];
          sg.duduk = duduk[k]; sg.kursi = kursiDipakai[k];
          sg.sebelumnya = keadaanTerakhir[k];
        }
        String aksi = norAksi(a.aksi);
        String emosiPembicara = norEmosi(a.emosi);
        for (int k : hd) {
          Seg sg = seg[i][k];
          boolean pb = k == pembicara;
          sg.bicara = pb;
          // reaksi pendengar
          if (pb) sg.emosi = emosiPembicara;
          else {
            switch (emosiPembicara) {
              case "tertawa": sg.emosi = (k + i) % 2 == 0 ? "tertawa" : "senang"; break;
              case "senang": sg.emosi = "senang"; break;
              case "sedih": case "menangis": sg.emosi = "sedih"; break;
              case "marah": sg.emosi = (k + i) % 3 == 0 ? "takut" : "kaget"; break;
              case "kaget": case "takut": sg.emosi = "kaget"; break;
              case "bingung": sg.emosi = "bingung"; break;
              default: sg.emosi = "netral";
            }
          }
          // keadaan
          String ks = "idle";
          if (pb) {
            switch (aksi) {
              case "jalan": case "lari": case "lompat": case "tunjuk": case "lambai": case "angkat_bahu":
              case "makan": case "minum": case "garuk": case "tepuk": case "kipas": case "pegang_perut": ks = aksi; break;
              case "duduk": ks = "duduk"; break;
              case "berdiri": ks = "idle"; break;
              default:
                switch (sg.emosi) {
                  case "tertawa": ks = "tertawa"; break;
                  case "menangis": ks = "menangis"; break;
                  case "kaget": ks = "kaget"; break;
                  case "marah": ks = "marah"; break;
                  default: ks = "idle";
                }
            }
          } else {
            switch (sg.emosi) {
              case "tertawa": ks = "tertawa"; break;
              case "kaget": ks = "kaget"; break;
              case "bingung": ks = (k + i) % 2 == 0 ? "garuk" : "idle"; break;
              case "senang": ks = (k + i) % 3 == 0 ? "tepuk" : "idle"; break;
              default: ks = "idle";
            }
            if (emosiPembicara.equals("menangis") || emosiPembicara.equals("sedih")) ks = "idle";
            if (aksi.equals("makan") || aksi.equals("minum")) ks = (k + i) % 2 == 0 ? aksi : "idle";
          }
          // duduk / berdiri
          if (pb && "duduk".equals(aksi) && !tp.kursi.isEmpty()) {
            int pilih = -1;
            for (int q = 0; q < tp.kursi.size() && pilih < 0; q++) {
              boolean dipakai = false;
              for (int o = 0; o < M; o++) if (o != k && seg[i][o].hadir && seg[i][o].duduk && seg[i][o].kursi == q) dipakai = true;
              if (!dipakai) pilih = q;
            }
            if (pilih >= 0) { sg.duduk = true; sg.kursi = pilih; sg.x0 = tp.kursi.get(pilih)[0]; sg.z0 = tp.kursi.get(pilih)[1]; sg.yaw0 = tp.kursi.get(pilih)[2]; }
          } else if (pb && !"bicara".equals(aksi) && !"duduk".equals(aksi) && sg.duduk) {
            sg.duduk = false; sg.kursi = -1;
          }
          boolean gestur = ks.equals("makan") || ks.equals("minum") || ks.equals("garuk") || ks.equals("tepuk") || ks.equals("kipas") || ks.equals("pegang_perut") || ks.equals("tunjuk") || ks.equals("lambai") || ks.equals("angkat_bahu");
          if (sg.duduk && gestur) ks = "duduk+" + ks;
          else if (sg.duduk && !ks.equals("tertawa") && !ks.equals("kaget") && !ks.equals("menangis") && !ks.equals("marah")) ks = "duduk";
          if (sg.duduk && (ks.equals("jalan") || ks.equals("lari") || ks.equals("lompat"))) ks = "idle";
          sg.keadaan = ks;
        }
        // interaksi alat peraga: menetap di adegan berikutnya sampai tokoh melakukan gerakan lain
        for (int k : hd) {
          Seg sg = seg[i][k];
          if (k == pembicara && Interaksi3D.adalah(aksi)) {
            String b = a.benda != null && Props3D.cari(a.benda) != null ? a.benda : Interaksi3D.bendaBawaan(aksi);
            if ("buka_pintu".equals(aksi)) b = "pintu";
            sg.interLanjut = aksi.equals(interT[k]) && b.equals(bendaT[k]);
            interT[k] = aksi; bendaT[k] = b;
            sg.interAktif = true;
          } else if (k == pembicara && !"bicara".equals(aksi)) {
            interT[k] = ""; bendaT[k] = "";
          } else if (!interT[k].isEmpty()) {
            sg.interLanjut = true;
            String it = interT[k];
            sg.interAktif = it.equals("makan") || it.equals("ketik") || it.equals("bawa");
            if (it.equals("ambil")) { interT[k] = "bawa"; it = "bawa"; sg.interAktif = true; }
            if (it.equals("letakkan") || it.equals("pindah") || it.equals("minum")) sg.interAktif = false;
          }
          sg.inter = interT[k]; sg.benda = bendaT[k];
          if (!sg.inter.isEmpty()) {
            sg.duduk = Interaksi3D.duduk(sg.inter, sg.benda);
            sg.kursi = -1;
            sg.keadaan = sg.duduk ? "duduk" : ("bawa".equals(sg.inter) && k == pembicara && "bawa".equals(aksi) ? "jalan" : "idle");
          }
        }
        // gerak berpindah
        for (int k : hd) {
          Seg sg = seg[i][k];
          sg.x1 = sg.x0; sg.z1 = sg.z0;
          if (k == pembicara && (sg.keadaan.equals("jalan") || sg.keadaan.equals("lari")) && !sg.duduk) {
            float kec = sg.keadaan.equals("lari") ? 2.9f : 1.25f;
            // tujuan: dekati lawan bicara terdekat bila jauh, kalau tidak berjalan menyamping
            float tx, tz;
            float terd = 1e9f; int lawan = -1;
            for (int o : hd) if (o != k) { float dd = (float) Math.hypot(seg[i][o].x0 - sg.x0, seg[i][o].z0 - sg.z0); if (dd < terd) { terd = dd; lawan = o; } }
            if (lawan >= 0 && terd > 1.7f) {
              float dx = seg[i][lawan].x0 - sg.x0, dz = seg[i][lawan].z0 - sg.z0, l = (float) Math.hypot(dx, dz);
              float jarak = Math.min(l - 1.2f, kec * dur * 0.8f);
              tx = sg.x0 + dx / l * jarak; tz = sg.z0 + dz / l * jarak;
            } else {
              float arah = sg.x0 > 0 ? -1f : 1f;
              if (sg.keadaan.equals("lari")) { tx = sg.x0 + arah * Math.min(2.4f, kec * dur * 0.8f); tz = sg.z0 + 0.3f; }
              else { tx = sg.x0 + arah * Math.min(1.8f, kec * dur * 0.8f); tz = sg.z0 + 0.5f; }
            }
            float lim = tp.lebarMaks;
            tx = klem(tx, -lim, lim); tz = klem(tz, -2.0f, 1.8f);
            sg.x1 = tx; sg.z1 = tz;
            float jarakGerak = (float) Math.hypot(tx - sg.x0, tz - sg.z0);
            sg.gerakDur = Math.max(0.3f, Math.min(dur * 0.9f, jarakGerak / kec));
            float stride = sg.keadaan.equals("lari") ? 1.9f : 1.15f;
            sg.fase1 = sg.fase0 + jarakGerak / stride * TAU;
          } else {
            sg.fase1 = sg.fase0;
          }
        }
        // arah hadap
        for (int k : hd) {
          Seg sg = seg[i][k];
          float fx, fz;
          if (sg.gerakDur > 0f) { fx = sg.x1 - sg.x0; fz = sg.z1 - sg.z0; sg.yaw1 = (float) Math.atan2(fx, fz); }
          else if ("buka_pintu".equals(sg.inter)) { sg.yaw1 = 1.25f; sg.yaw0 = sg.yaw1; }   // menyamping, supaya daun pintu tidak menutupi tokoh
          else if (!sg.inter.isEmpty() && !"bawa".equals(sg.inter)) { sg.yaw1 = klem(sg.x0 * -0.12f, -0.35f, 0.35f); sg.yaw0 = sg.yaw1; }
          else if (sg.duduk) sg.yaw1 = sg.yaw0;
          else {
            int fokus = -1;
            if (k == pembicara) {
              float terd = 1e9f;
              for (int o : hd) if (o != k) { float dd = (float) Math.hypot(seg[i][o].x1 - sg.x0, seg[i][o].z1 - sg.z0); if (dd < terd) { terd = dd; fokus = o; } }
            } else fokus = pembicara;
            if (fokus >= 0 && fokus != k) sg.yaw1 = (float) Math.atan2(seg[i][fokus].x1 - sg.x1, seg[i][fokus].z1 - sg.z1);
            else sg.yaw1 = sg.yaw0;
            // jangan membelakangi kamera: batasi supaya wajah tetap terlihat sebagian
            sg.yaw1 = klem(sg.yaw1, -1.9f, 1.9f);
          }
        }
        // simpan keadaan akhir
        for (int k : hd) {
          Seg sg = seg[i][k];
          px[k] = sg.x1; pz[k] = sg.z1; yaw[k] = sg.yaw1; fase[k] = sg.fase1;
          duduk[k] = sg.duduk; kursiDipakai[k] = sg.kursi; keadaanTerakhir[k] = sg.keadaan;
        }
        float cxm = 0; int nn = 0;
        for (int k : hd) { cxm += seg[i][k].x0; nn++; }
        pusatX[i] = nn > 0 ? cxm / nn : 0;
        t0 += dur;
      }
      total = t0;
    }

    int adeganDi(float t) {
      int lo = 0;
      for (int i = 0; i < N; i++) { if (t >= ns.adegan.get(i).start) lo = i; else break; }
      return lo;
    }

    // ---------------------------------------------------------------- keadaan tokoh pada waktu t
    float[] posisi(int i, int k, float tl) {
      Seg sg = seg[i][k];
      float u = 0f;
      if (sg.gerakDur > 0f) u = klem((tl - sg.gerakMulai) / sg.gerakDur, 0f, 1f);
      float x = lerp(sg.x0, sg.x1, u), z = lerp(sg.z0, sg.z1, u);
      float turn = hal(tl / 0.35f);
      if (sg.gerakDur > 0f) turn = hal(tl / 0.2f);
      float yw = sudutLerp(sg.yaw0, sg.yaw1, turn);
      float fase = lerp(sg.fase0, sg.fase1, u);
      return new float[]{x, z, yw, fase, u};
    }

    float envDi(Adegan a, float tl) {
      if (a.env != null && a.env.length > 0) {
        float f = tl * 30f;
        int i0 = (int) f;
        if (i0 < 0) return 0f;
        if (i0 >= a.env.length) return 0f;
        float e0 = a.env[i0], e1 = i0 + 1 < a.env.length ? a.env[i0 + 1] : e0;
        return lerp(e0, e1, f - i0);
      }
      float panjang = Math.min(a.dur - 0.2f, 0.4f + a.narasi.length() * 0.065f);
      if (tl > panjang || tl < 0.1f) return 0f;
      return 0.35f + 0.35f * Math.abs(s(tl * 9.3f)) + 0.2f * s(tl * 4.1f);
    }

    // ---------------------------------------------------------------- frame
    public Frame frame(float t, int W, int H) {
      this.W = W; this.H = H;
      int i = adeganDi(t);
      Adegan a = ns.adegan.get(i);
      float tl = Math.max(0f, t - a.start);
      Frame fr = new Frame();
      fr.W = W; fr.H = H;
      Tempat tp = tempatAdegan[i];
      fr.langitAtas = tp.langitAtas; fr.langitBawah = tp.langitBawah;

      // posisi semua tokoh hadir
      float[][] ps = new float[M][];
      for (int k = 0; k < M; k++) if (seg[i][k].hadir) ps[k] = posisi(i, k, tl);

      Cam cam = kamera(i, a, tl, ps, W, H);
      Ctx cx = new Ctx(cam, fr);
      lantai(cx, tp);
      for (Prop p : tp.prop) gambarProp(cx, p, t);
      for (Props3D.Taruh d : ns.dekor) {
        Props3D.Model mo = Props3D.cari(d.id);
        if (mo != null) Props3D.gambar(cx, mo, mul(tr(d.x, 0, d.z), ry((float) Math.toRadians(d.rot))), d.skala, d.warna, 0f);
      }

      int pembicara = cari(a.tokoh);
      float e = envDi(a, tl);
      float ePrev = envDi(a, Math.max(0f, tl - 0.12f));
      for (int k = 0; k < M; k++) {
        Seg sg = seg[i][k];
        if (!sg.hadir) continue;
        float[] ph = ps[k];
        float kerja = k * 1.7f;
        // pose: gabungan keadaan sebelumnya (transisi 0,3 dtk) dan sekarang
        float[] pNow = poseGabung(sg.keadaan, tl, ph[3], kerja);
        if (tl < 0.3f && !sg.sebelumnya.equals(sg.keadaan)) {
          float[] pOld = poseGabung(sg.sebelumnya, 1.0f, sg.fase0, kerja);
          pNow = campurPose(pOld, pNow, hal(tl / 0.3f));
        }
        boolean bicara = k == pembicara;
        KeadaanWajah wj = new KeadaanWajah();
        wj.emosi = sg.emosi;
        wj.waktu = t;
        wj.bicara = bicara;
        if (bicara) {
          float turun = Math.max(0f, e - ePrev) * 3f;   // anggukan pada kata bertekanan
          if ((sg.inter.isEmpty() || !sg.interAktif) && (sg.keadaan.equals("idle") || sg.keadaan.equals("duduk") || sg.keadaan.equals("jalan") || sg.keadaan.equals("tunjuk"))) tambahBicara(pNow, tl, e, klem(turun, 0f, 1f), sg.duduk, kerja);
          wj.buka = klem(e * 1.25f, 0f, 1f);
          wj.lebarMulut = 0.75f + 0.45f * (0.5f + 0.5f * s(tl * 21f + k));
        } else {
          // pendengar mengangguk pelan
          pNow[H_PITCH] += 0.05f * Math.max(0f, s(TAU * 0.45f * tl + kerja * 3f)) * (a.narasi.isEmpty() ? 0f : 1f);
          if (sg.emosi.equals("tertawa")) wj.buka = 0.7f;
        }
        // kepala menoleh ke pembicara bila duduk
        if (sg.duduk && pembicara >= 0 && pembicara != k && ps[pembicara] != null) {
          float menuju = (float) Math.atan2(ps[pembicara][0] - ph[0], ps[pembicara][1] - ph[1]) - ph[2];
          while (menuju > Math.PI) menuju -= TAU; while (menuju < -Math.PI) menuju += TAU;
          pNow[H_YAW] += klem(menuju, -0.8f, 0.8f);
        }
        // kedip
        float siklus = 3.2f + (k % 3) * 0.7f, tk = (t + k * 1.3f) % siklus;
        wj.kedip = tk < 0.13f ? s((float) Math.PI * tk / 0.13f) : 0f;
        if (!sg.inter.isEmpty()) {
          Dimensi dim = new Dimensi(ns.cast.get(k));
          Interaksi3D.Saat saat = Interaksi3D.hitung(sg.inter, sg.benda, dim, pNow, tl, a.dur, sg.interLanjut, sg.interAktif);
          if (saat.kunyah > 0f) wj.buka = bicara ? Math.max(wj.buka, saat.kunyah) : saat.kunyah;
          Interaksi3D.gambar(cx, mul(tr(ph[0], 0, ph[1]), ry(ph[2])), dim, sg.inter, sg.benda, saat);
        }
        gambarTokoh(cx, ns.cast.get(k), ph[0], ph[1], ph[2], pNow, wj, 0f);
      }
      // figuran: orang latar yang hidup sendiri
      for (int q = 0; q < tp.fig.size(); q++) gambarFig(cx, tp, tp.fig.get(q), q, t);
      // urutkan dari jauh ke dekat
      Collections.sort(fr.grup, new Comparator<Grup>() {
        public int compare(Grup p, Grup q) { return Float.compare(q.kedalaman, p.kedalaman); }
      });
      return fr;
    }

    void gambarFig(Ctx cx, Tempat tp, Fig f, int q, float t) {
      float kerja = q * 2.3f + 0.7f;
      float x = f.x, z = f.z, yaw = f.yaw, fase = 0f;
      String st;
      float e = 0f;
      KeadaanWajah wj = new KeadaanWajah();
      wj.emosi = "netral"; wj.waktu = t;
      switch (f.tipe) {
        case "jalan": case "lari": {
          float R = tp.lebarMaks + 4.5f, arah = (q % 2 == 0) ? 1f : -1f;
          float jarak = f.kec * t + q * 3.1f;
          x = ((f.x + arah * jarak + R) % (2 * R) + 2 * R) % (2 * R) - R;
          yaw = arah > 0 ? (float) (Math.PI / 2) : (float) (-Math.PI / 2);
          fase = jarak * TAU / ("lari".equals(f.tipe) ? 1.9f : 1.15f);
          st = f.tipe;
          break;
        }
        case "makan": st = "duduk+makan"; wj.emosi = (int) (t / 4f + q) % 3 == 0 ? "senang" : "netral"; break;
        case "masak": st = "masak"; break;
        case "duduk": st = "duduk"; break;
        case "duduk_ngobrol": st = "duduk"; break;
        case "ngobrol": st = "idle"; break;
        default: st = "idle";
      }
      float[] p = poseGabung(st, t + q * 0.9f, fase, kerja);
      if (f.tipe.equals("ngobrol") || f.tipe.equals("duduk_ngobrol")) {
        e = klem(0.55f * s(t * 0.9f + q * 3f) + 0.25f * s(t * 5.3f + q) + 0.15f, 0f, 1f);
        tambahBicara(p, t, e, 0f, f.tipe.startsWith("duduk"), kerja);
        wj.buka = e; wj.emosi = e > 0.3f && (int) (t / 5f + q) % 4 == 0 ? "senang" : "netral";
      }
      if (f.tipe.equals("masak")) { wj.emosi = "senang"; }
      float tk = (t + q * 1.7f) % 3.6f;
      wj.kedip = tk < 0.13f ? s((float) Math.PI * tk / 0.13f) : 0f;
      gambarTokoh(cx, f.rupa, x, z, yaw, p, wj, 0f);
    }

    /** Daftar kejadian bersuara untuk efek suara: {waktu, jenis}. 0 langkah, 1 mendarat, 2 kaget, 3 potongan kamera, 4 tepuk, 5 melompat. */
    public List<float[]> kejadian() {
      List<float[]> out = new ArrayList<>();
      for (int i = 0; i < N; i++) {
        Adegan a = ns.adegan.get(i);
        if (i > 0) out.add(new float[]{a.start, 3});
        for (int k = 0; k < M; k++) {
          Seg sg = seg[i][k];
          if (!sg.hadir) continue;
          String ks = sg.keadaan.contains("+") ? sg.keadaan.substring(sg.keadaan.indexOf('+') + 1) : sg.keadaan;
          if (ks.equals("jalan") || ks.equals("lari")) {
            if (sg.gerakDur > 0f) {
              float dari = sg.fase0, ke = sg.fase1;
              int n0 = (int) Math.ceil((dari - Math.PI / 2) / Math.PI), n1 = (int) Math.floor((ke - Math.PI / 2) / Math.PI);
              for (int n = n0; n <= n1; n++) {
                float fz = (float) (Math.PI / 2 + n * Math.PI);
                float u = (fz - dari) / Math.max(1e-4f, ke - dari);
                float tt = a.start + sg.gerakMulai + u * sg.gerakDur;
                if (tt < a.start + a.dur) out.add(new float[]{tt, 0});
              }
            }
          } else if (ks.equals("lompat")) {
            out.add(new float[]{a.start + 0.2f, 5});
            out.add(new float[]{a.start + 0.74f, 1});
          } else if (ks.equals("kaget")) {
            out.add(new float[]{a.start + 0.05f, 2});
          } else if (ks.equals("tepuk")) {
            for (int c = 0; c < 8 && 0.3f + c * 0.25f < a.dur; c++) out.add(new float[]{a.start + 0.3f + c * 0.25f, 4});
          }
        }
      }
      return out;
    }

    // ---------------------------------------------------------------- kamera
    Cam kamera(int i, Adegan a, float tl, float[][] ps, int W, int H) {
      Cam cam = new Cam();
      Tempat tp = tempatAdegan[i];
      int pembicara = cari(a.tokoh);
      // pusat kelompok pada saat ini
      float cxg = 0, czg = 0, mnx = 1e9f, mxx = -1e9f; int n = 0;
      for (int k = 0; k < M; k++) if (ps[k] != null) { cxg += ps[k][0]; czg += ps[k][1]; mnx = Math.min(mnx, ps[k][0]); mxx = Math.max(mxx, ps[k][0]); n++; }
      if (n == 0) { cxg = 0; czg = 0; mnx = mxx = 0; n = 1; }
      cxg /= n; czg /= n;
      float asp = (float) W / H;
      float prog = klem(tl / Math.max(0.5f, a.dur), 0f, 1f);
      float sway = 0.02f * s(tl * 1.3f + i), bob = 0.012f * s(tl * 1.9f + i * 2f);
      String sh = a.shot == null ? "medium" : a.shot.toLowerCase(Locale.ROOT);
      float arah = (i % 2 == 0) ? 1f : -1f;
      int lawan = -1;
      if (pembicara >= 0 && ps[pembicara] != null) {
        float terd = 1e9f;
        for (int k = 0; k < M; k++) if (k != pembicara && ps[k] != null) { float d = (float) Math.hypot(ps[k][0] - ps[pembicara][0], ps[k][1] - ps[pembicara][1]); if (d < terd) { terd = d; lawan = k; } }
      }
      boolean bergerak = pembicara >= 0 && seg[i][pembicara].gerakDur > 0f;
      if (pembicara < 0 && !sh.equals("wide")) sh = "wide";
      if (bergerak && (sh.equals("close") || sh.equals("ots"))) sh = "follow";
      if (pembicara >= 0 && seg[i][pembicara].interAktif && !bergerak && (sh.equals("close") || sh.equals("low") || sh.equals("ots"))) sh = "medium";
      if (pembicara >= 0 && "buka_pintu".equals(seg[i][pembicara].inter)) sh = "two";   // kamera dari samping: tokoh dan pintu terlihat
      float[] pos, tgt; float fov;
      switch (sh) {
        case "wide": {
          fov = 52f;
          float lebar = Math.max(2.2f, mxx - mnx + 1.7f);
          float tanV = (float) Math.tan(Math.toRadians(fov / 2));
          float jarakLebar = (lebar / 2f) / (tanV * asp);
          float jarakTinggi = 2.1f / (2f * tanV);
          float D = Math.max(Math.max(jarakLebar, jarakTinggi), 3.2f) * (1.06f - 0.10f * prog);
          D = Math.min(D, 9.5f);
          float yaw = (0.22f + 0.16f * prog) * arah;
          pos = new float[]{cxg + D * s(yaw) + sway, 1.45f + 0.15f * prog + bob, czg + D * c(yaw)};
          tgt = new float[]{cxg, 0.95f, czg};
          break;
        }
        case "two": {
          fov = 44f;
          float lebar = Math.max(1.8f, mxx - mnx + 1.6f);
          float tanV = (float) Math.tan(Math.toRadians(fov / 2));
          float D = Math.max((lebar / 2f) / (tanV * asp), 3.4f) * (1.0f - 0.08f * prog);
          D = Math.min(D, 7.5f);
          float yaw = 0.3f * arah;
          pos = new float[]{cxg + D * s(yaw) + sway, 1.25f + bob, czg + D * c(yaw)};
          tgt = new float[]{cxg, 1.0f, czg};
          break;
        }
        case "close": {
          fov = 36f;
          float[] p = ps[pembicara];
          float D = 2.1f * (1.0f - 0.10f * prog);
          float yw = p[2] + 0.42f * arah;
          pos = new float[]{p[0] + D * s(yw) + sway, 1.52f + bob, p[1] + D * c(yw)};
          tgt = new float[]{p[0], 1.52f - 0.02f, p[1]};
          if (seg[i][pembicara].duduk) { pos[1] -= 0.45f; tgt[1] -= 0.45f; }
          break;
        }
        case "ots": {
          fov = 40f;
          float[] p = ps[pembicara];
          float[] q = lawan >= 0 ? ps[lawan] : new float[]{p[0] + 1, p[1] - 0.5f, 0};
          float dx = p[0] - q[0], dz = p[1] - q[1], l = (float) Math.hypot(dx, dz);
          if (l < 0.01f) { dx = 0; dz = -1; l = 1; }
          dx /= l; dz /= l;
          float px = -dz * 0.4f * arah, pz = dx * 0.4f * arah;
          pos = new float[]{q[0] - dx * 1.9f + px * 1.5f + sway, 1.6f + bob, q[1] - dz * 1.9f + pz * 1.5f};
          tgt = new float[]{p[0], 1.42f, p[1]};
          break;
        }
        case "follow": {
          fov = 46f;
          float[] p = ps[pembicara];
          float yw = p[2] + 0.75f * arah;
          float D = 4.4f;
          pos = new float[]{p[0] + D * s(yw), 1.35f + bob, p[1] + D * c(yw)};
          float ahead = 0.3f;
          tgt = new float[]{p[0] + ahead * s(p[2]), 1.0f, p[1] + ahead * c(p[2])};
          break;
        }
        case "low": {
          fov = 48f;
          float[] p = ps[pembicara];
          float D = 3.4f;
          float yw = p[2] + 0.35f * arah;
          pos = new float[]{p[0] + D * s(yw), 0.35f, p[1] + D * c(yw)};
          tgt = new float[]{p[0], 1.45f, p[1]};
          break;
        }
        case "high": {
          fov = 50f;
          pos = new float[]{cxg + 0.8f * arah, 4.3f, czg + 4.2f};
          tgt = new float[]{cxg, 0.5f, czg};
          break;
        }
        default: {   // medium
          fov = 46f;
          float[] p = ps[pembicara];
          float D = 3.7f * (1.0f - 0.10f * prog);
          float yw = p[2] + (0.5f + 0.18f * prog) * arah;
          pos = new float[]{p[0] + D * s(yw) + sway, 1.28f + bob, p[1] + D * c(yw)};
          float tx = p[0], tz = p[1];
          if (lawan >= 0) { tx = lerp(p[0], ps[lawan][0], 0.22f); tz = lerp(p[1], ps[lawan][1], 0.22f); }
          tgt = new float[]{tx, 1.12f, tz};
          if (seg[i][pembicara].duduk) { pos[1] -= 0.35f; tgt[1] -= 0.35f; }
        }
      }
      // jaga kamera tetap di dalam ruangan
      float lim = tp.lebarMaks + 1.8f;
      pos[0] = klem(pos[0], -lim, lim);
      pos[2] = klem(pos[2], -2.5f, 11f);
      pos[1] = klem(pos[1], 0.2f, 4.2f);
      cam.atur(pos, tgt, fov, W, H);
      return cam;
    }

    // ---------------------------------------------------------------- lantai dan latar
    void lantai(Ctx cx, Tempat tp) {
      float L = 14f, zb = -4.4f, zf = 12f;
      // lantai dipetak-petak supaya terasa perspektifnya
      int nx = 14;
      float ub = (L * 2) / nx;
      for (int ix = 0; ix < nx; ix++) {
        for (int iz = 0; iz < 16; iz++) {
          float x0 = -L + ix * ub, z0 = zb + iz * ((zf - zb) / 16f), x1 = x0 + ub, z1 = z0 + (zf - zb) / 16f;
          int col = ((ix + iz) & 1) == 0 ? tp.lantai1 : tp.lantai2;
          Poly p = cx.proyeksi(new float[][]{{x0, 0, z0}, {x1, 0, z0}, {x1, 0, z1}, {x0, 0, z1}}, col, -1, 1f);
          if (p != null) cx.fr.latar.add(p);
        }
      }
    }

    void gambarProp(Ctx cx, Prop p, float t) {
      float px = p.cx;
      if (p.vx != 0f) { float R = p.rentang; px = ((p.cx + p.vx * t + R) % (2 * R) + 2 * R) % (2 * R) - R; }
      float[] m = mul(tr(px, p.cy, p.cz), ry(p.ry));
      Grup g = balok(cx, m, 0, 0, 0, p.sx, p.sy, p.sz, p.warna, 0f);
      if (p.teks != null) {
        float hz = p.sz / 2 + 0.003f, hx = p.sx / 2 * 0.92f, hy = p.sy / 2 * 0.85f;
        float[] nd = apR(m, 0, 0, 1);
        float[] pusat = ap(m, 0, 0, hz);
        if (nd[0] * (cx.cam.px - pusat[0]) + nd[1] * (cx.cam.py - pusat[1]) + nd[2] * (cx.cam.pz - pusat[2]) > 0) {
          Poly q = cx.proyeksi(new float[][]{ap(m, -hx, hy, hz), ap(m, hx, hy, hz), ap(m, hx, -hy, hz), ap(m, -hx, -hy, hz)}, p.warna, -1, 0f);
          if (q != null) { q.teks = p.teks; q.warnaTeks = p.warnaTeks; g.poly.add(q); }
        }
      }
      // benda latar (dinding, gedung, bangunan jauh) digambar lebih dulu, urut sesuai penulisan
      if (p.sx >= 9f || p.sz >= 6f || p.cz <= -3.0f) { cx.fr.latar.addAll(g.poly); cx.fr.grup.remove(g); }
    }
  }
}
