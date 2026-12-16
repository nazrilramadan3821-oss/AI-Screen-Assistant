package com.nazril.asisten;

import static com.nazril.asisten.Toon3D.*;

/**
 * Interaksi tokoh dengan alat peraga: target tangan dihitung per waktu, lalu sudut bahu dan siku dicari dengan IK dua tulang.
 * Semua koordinat "lokal" di sini relatif tokoh: asal di lantai di bawah pinggul, +z = arah hadap, -x = sisi tangan kanan.
 */
final class Interaksi3D {
  private Interaksi3D() {}

  static boolean adalah(String aksi) {
    switch (aksi) {
      case "makan": case "minum": case "ketik": case "ambil": case "letakkan": case "pindah": case "bawa": case "buka_pintu": return true;
      default: return false;
    }
  }

  static String bendaBawaan(String aksi) {
    switch (aksi) {
      case "makan": return "seblak";
      case "minum": return "es_teh";
      case "ketik": return "hp";
      case "buka_pintu": return "pintu";
      default: return "buku";
    }
  }

  static boolean perluMeja(String aksi, String benda) {
    switch (aksi) {
      case "makan": case "minum": case "ambil": case "letakkan": case "pindah": return true;
      case "ketik": return "laptop".equals(benda) || "komputer".equals(benda);
      default: return false;
    }
  }

  static boolean duduk(String aksi, String benda) {
    return "makan".equals(aksi) || "minum".equals(aksi) || ("ketik".equals(aksi) && perluMeja(aksi, benda));
  }

  static final float MEJA_Z = 0.62f;       // jarak pusat meja di depan tokoh
  static float tinggiMeja(boolean duduk) { return duduk ? 0.63f : 0.78f; }

  private static float[] campur3(float[] a, float[] b, float k) {
    return new float[]{lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)};
  }

  /** Invers matriks kaku (rotasi + geser). */
  static float[] invers(float[] m) {
    float[] o = {m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8], 0, 0, 0};
    float[] t = apR(o, m[9], m[10], m[11]);
    o[9] = -t[0]; o[10] = -t[1]; o[11] = -t[2];
    return o;
  }

  static float[] bingkaiBadan(Dimensi d, float[] p) {
    float dropL = d.paha * c(p[LL_P]) + d.betis * c(p[LL_P] - p[LL_K]);
    float dropR = d.paha * c(p[LR_P]) + d.betis * c(p[LR_P] - p[LR_K]);
    float py = Math.max(dropL, dropR) + p[HIP_Y];
    float[] hips = mul(tr(p[HIP_X], py, 0), rz(p[ROLL] * 0.5f));
    return mul(mul(hips, mul(rx(p[LEAN]), ry(p[TWIST]))), rz(p[ROLL] * 0.5f));
  }

  /** IK: isi sudut lengan di pose p supaya telapak mencapai target (lokal tokoh). kanan = tangan kanan. */
  static void jangkau(Dimensi d, float[] p, boolean kanan, float[] target) {
    int sisi = kanan ? -1 : 1;
    float[] inv = invers(bingkaiBadan(d, p));
    float[] q = ap(inv, target[0], target[1], target[2]);
    float tx = q[0] - sisi * (d.torsoB / 2 + d.lenganW * 0.5f), ty = q[1] - (d.torsoT - 0.07f * d.k), tz = q[2];
    float A = d.lenganA - 0.03f * d.k, B = d.lenganB + 0.02f * d.k;
    float D = (float) Math.sqrt(tx * tx + ty * ty + tz * tz);
    float Dk = klem(D, Math.abs(A - B) + 0.02f, A + B - 0.001f);
    if (D > 1e-5f) { float s = Dk / D; tx *= s; ty *= s; tz *= s; }
    float e = (float) Math.acos(klem((Dk * Dk - A * A - B * B) / (2 * A * B), -1f, 1f));
    float hy = -A - B * c(e), hz = B * s(e);
    float rho = (float) Math.sqrt(tx * tx + ty * ty);
    float r1 = (float) Math.atan2(tx, -ty), r2 = (float) Math.atan2(-tx, ty);
    float r, yy;
    if (Math.abs(r1) <= Math.abs(r2)) { r = r1; yy = -rho; } else { r = r2; yy = rho; }
    float pitch = (float) (Math.atan2(hz, hy) - Math.atan2(tz, yy));
    while (pitch > Math.PI) pitch -= TAU;
    while (pitch < -Math.PI) pitch += TAU;
    int o = kanan ? AR_P : AL_P;
    p[o] = pitch; p[o + 1] = r / sisi; p[o + 2] = e;
  }

  /** Posisi telapak (lokal tokoh) untuk sebuah pose. */
  static float[] telapak(Dimensi d, float[] p, boolean kanan) {
    int sisi = kanan ? -1 : 1, o = kanan ? AR_P : AL_P;
    float[] bahu = mul(bingkaiBadan(d, p), mul(tr(sisi * (d.torsoB / 2 + d.lenganW * 0.5f), d.torsoT - 0.07f * d.k, 0), mul(rz(sisi * p[o + 1]), rx(-p[o]))));
    float[] sk = mul(bahu, mul(tr(0, -d.lenganA + 0.03f * d.k, 0), rx(-p[o + 2])));
    return ap(sk, 0, -d.lenganB - 0.02f * d.k, 0);
  }

  static float[] mulut(Dimensi d, float[] p) {
    float hy = d.kepalaT / 2 + 0.02f * d.k;
    float[] kepala = mul(mul(bingkaiBadan(d, p), tr(0, d.torsoT + 0.02f * d.k, 0)), mul(ry(p[H_YAW]), mul(rx(p[H_PITCH]), rz(p[H_ROLL]))));
    return ap(kepala, 0, hy - d.kepalaT * 0.28f, d.kepalaD / 2 + 0.035f);
  }

  /** Hasil satu saat interaksi. */
  static final class Saat {
    float[] benda;          // posisi alas benda utama (lokal tokoh)
    float bendaTilt;        // miring ke arah wajah (rad)
    float[] alat;           // posisi sendok/garpu (lokal), null = tidak ada
    String alatId;
    boolean suapan;         // ada makanan di ujung sendok
    float kunyah;           // 0..1 bukaan mulut karena mengunyah
    float pintu;            // sudut buka pintu (rad)
  }

  /**
   * Ubah pose p (lengan, kepala, condong) sesuai interaksi pada waktu tl (detik sejak adegan mulai) dan kembalikan posisi benda.
   * lanjut = benda sudah disiapkan di adegan sebelumnya (tidak mengulang gerak mengambil).
   */
  static Saat hitung(String aksi, String benda, Dimensi d, float[] p, float tl, float dur, boolean lanjut, boolean aktif) {
    Saat s = new Saat();
    boolean dd = duduk(aksi, benda);
    float top = tinggiMeja(dd);
    float z0 = MEJA_Z - 0.17f * d.k;
    float[] diMeja = {0f, top, z0};
    float t = lanjut ? tl + 0.8f : tl;
    switch (aksi) {
      case "makan": {
        boolean genggam = "burger".equals(benda) || "pizza".equals(benda) || "buah".equals(benda);
        s.benda = diMeja;
        s.alatId = genggam ? null : ("mie_ayam".equals(benda) ? "garpu" : "sendok");
        float[] diam = {-0.27f * d.k, top + 0.03f, z0 - 0.08f};
        if (!genggam) s.alat = diam.clone();
        if (!aktif) break;
        p[LEAN] = 0.10f;
        float ambil = hal(t / 0.7f);
        float[] awal = telapak(d, p, true);
        float[] tangan = campur3(awal, diam, ambil);
        if (t > 0.7f) {
          float u = ((t - 0.7f) % 2.6f) / 2.6f;
          float[] celup = {-0.08f, top + 0.14f, z0};
          float[] m = mulut(d, p);
          float[] suap = {m[0] - 0.02f, m[1] - 0.02f, m[2] + 0.06f};
          if (u < 0.22f) tangan = campur3(diam, celup, hal(u / 0.22f));
          else if (u < 0.34f) { tangan = celup.clone(); tangan[1] -= 0.035f * s((float) Math.PI * (u - 0.22f) / 0.12f); }
          else if (u < 0.56f) tangan = campur3(celup, suap, hal((u - 0.34f) / 0.22f));
          else if (u < 0.66f) tangan = suap;
          else tangan = campur3(suap, diam, hal((u - 0.66f) / 0.34f));
          s.suapan = u >= 0.30f && u < 0.61f;
          if (u >= 0.53f && u < 0.61f) s.kunyah = 0.9f;
          else if (u >= 0.61f) s.kunyah = 0.45f * Math.abs(s(TAU * 2.2f * t));
          p[H_PITCH] += 0.16f * (u < 0.56f ? hal(u / 0.3f) : 1f - hal((u - 0.6f) / 0.3f));
        }
        jangkau(d, p, true, tangan);
        float[] nyata = telapak(d, p, true);
        if (genggam) { if (t > 0.7f) s.benda = new float[]{nyata[0], nyata[1] - 0.04f, nyata[2]}; }
        else if (t > 0.7f) s.alat = nyata;
        break;
      }
      case "minum": {
        float[] tempatnya = {-0.24f * d.k, top, z0 - 0.05f};
        s.benda = tempatnya;
        if (!aktif) break;
        float[] pegang = {tempatnya[0], top + 0.10f, tempatnya[2]};
        float[] m = mulut(d, p);
        float[] bibir = {m[0] - 0.02f, m[1] - 0.10f, m[2] + 0.07f};
        float[] tangan;
        float u = t % 4.2f, k = 0f;
        if (u < 0.7f) tangan = campur3(telapak(d, p, true), pegang, hal(u / 0.7f));
        else if (u < 1.5f) { k = hal((u - 0.7f) / 0.8f); tangan = campur3(pegang, bibir, k); }
        else if (u < 2.7f) { k = 1f; tangan = bibir; s.bendaTilt = -0.55f * s((float) Math.PI * (u - 1.5f) / 1.2f); p[H_PITCH] -= 0.18f * s((float) Math.PI * (u - 1.5f) / 1.2f); }
        else if (u < 3.6f) { k = 1f - hal((u - 2.7f) / 0.9f); tangan = campur3(pegang, bibir, k); }
        else tangan = pegang;
        jangkau(d, p, true, tangan);
        if (u >= 0.7f && u < 3.6f) { float[] n = telapak(d, p, true); s.benda = new float[]{n[0], n[1] - 0.10f, n[2]}; }
        break;
      }
      case "ketik": {
        if (perluMeja(aksi, benda)) {
          s.benda = new float[]{0f, top, z0};
          if (!aktif) break;
          p[LEAN] = 0.12f; p[H_PITCH] += 0.18f;
          float j1 = 0.018f * Math.max(0f, s(TAU * 4.3f * t)), j2 = 0.018f * Math.max(0f, s(TAU * 3.7f * t + 2f));
          jangkau(d, p, true, new float[]{-0.11f, top + 0.07f + j1, z0 - 0.04f});
          jangkau(d, p, false, new float[]{0.11f, top + 0.07f + j2, z0 - 0.04f});
        } else {
          float[] dasar = bingkaiBadan(d, p);
          float[] pos = ap(dasar, 0, d.torsoT * 0.62f, d.torsoD / 2 + 0.22f);
          if (aktif) {
            p[H_PITCH] += 0.30f;
            float j = 0.012f * s(TAU * 4f * t);
            jangkau(d, p, true, new float[]{pos[0] - 0.07f, pos[1] + 0.03f + j, pos[2]});
            jangkau(d, p, false, new float[]{pos[0] + 0.07f, pos[1] + 0.03f - j, pos[2]});
          }
          s.benda = pos;
          s.bendaTilt = -0.35f;
        }
        break;
      }
      case "ambil": case "letakkan": case "pindah": {
        float[] kiri = {-0.28f, top, z0}, kanan = {0.02f, top, z0};
        float[] angkat = {-0.24f, top + 0.33f, z0 - 0.10f};
        float total = Math.max(2.4f, Math.min(4f, dur));
        float u = tl / total;
        float[] awalT = telapak(d, p, true);
        float grip = 0.06f;
        if (!aktif) { s.benda = "ambil".equals(aksi) ? kiri : kanan; break; }
        float[] tangan, b;
        if ("ambil".equals(aksi)) {
          float[] g = {kiri[0], top + grip, kiri[2]};
          if (u < 0.35f) { tangan = campur3(awalT, g, hal(u / 0.35f)); b = kiri; }
          else { tangan = campur3(g, angkat, hal((u - 0.35f) / 0.35f)); b = null; }
        } else if ("letakkan".equals(aksi)) {
          float[] g = {kanan[0] - 0.10f, top + grip, kanan[2]};
          if (u < 0.6f) { tangan = campur3(angkat, g, hal(u / 0.6f)); b = null; }
          else { tangan = campur3(g, awalT, hal((u - 0.6f) / 0.35f)); b = new float[]{g[0], top, g[2]}; }
        } else {
          float[] g1 = {kiri[0], top + grip, kiri[2]}, g2 = {kanan[0], top + grip, kanan[2]};
          if (u < 0.25f) { tangan = campur3(awalT, g1, hal(u / 0.25f)); b = kiri; }
          else if (u < 0.75f) { float k = hal((u - 0.25f) / 0.5f); tangan = campur3(g1, g2, k); tangan[1] += 0.24f * s((float) Math.PI * k); b = null; }
          else { tangan = campur3(g2, awalT, hal((u - 0.75f) / 0.25f)); b = kanan; }
        }
        jangkau(d, p, true, tangan);
        if (b == null) { float[] n = telapak(d, p, true); s.benda = new float[]{n[0], n[1] - grip, n[2]}; }
        else s.benda = b;
        break;
      }
      case "bawa": {
        float[] dasar = bingkaiBadan(d, p);
        float[] pos = ap(dasar, 0, d.torsoT * 0.38f, d.torsoD / 2 + 0.24f);
        if (aktif) {
          jangkau(d, p, true, new float[]{pos[0] - 0.17f, pos[1] + 0.04f, pos[2]});
          jangkau(d, p, false, new float[]{pos[0] + 0.17f, pos[1] + 0.04f, pos[2]});
        }
        s.benda = pos;
        break;
      }
      case "buka_pintu": {
        float buka = aktif ? hal((t - 0.8f) / 1.2f) : (lanjut ? 1f : 0f);
        s.pintu = 1.35f * buka;
        s.benda = new float[]{0, 0, 0.72f};
        if (!aktif) break;
        float[] gagang = ap(engselPintu(s.pintu), 0.78f, 0.98f, 0.06f);
        float raih = hal(t / 0.8f) * (1f - hal((t - 2.0f) / 0.6f));
        jangkau(d, p, true, campur3(telapak(d, p, true), gagang, raih));
        break;
      }
      default: break;
    }
    return s;
  }

  /** Matriks daun pintu (lokal tokoh): engsel di sisi kanan tokoh, membuka menjauhi tokoh. */
  static float[] engselPintu(float sudut) {
    return mul(tr(-0.62f, 0, 0.72f), ry(-sudut));
  }

  /** Skala benda saat dipakai (agar pas dengan tangan dan meja tokoh mainan). */
  static float skalaPakai(String aksi, Props3D.Model m) {
    if ("bawa".equals(aksi)) {
      float maks = 0;
      for (Props3D.Bag g : m.bag) maks = Math.max(maks, Math.max(Math.abs(g.x) * 2 + g.sx, Math.max(g.y + g.sy / 2, Math.abs(g.z) * 2 + g.sz)));
      return Math.min(1f, 0.42f / maks);
    }
    return 1f;
  }

  /** Gambar meja, benda, dan alat makan untuk satu tokoh. akar = matriks dunia tokoh. */
  static void gambar(Ctx cx, float[] akar, Dimensi d, String aksi, String benda, Saat s) {
    Props3D.Model m = Props3D.cari(benda);
    if (m == null || s == null || s.benda == null) return;
    if ("buka_pintu".equals(aksi)) {
      float[] eng = mul(akar, engselPintu(s.pintu));
      balok(cx, eng, 0.45f, 1.0f, 0, 0.90f, 2.0f, 0.06f, m.warna, 0f);
      balok(cx, eng, 0.78f, 0.98f, -0.055f, 0.07f, 0.07f, 0.06f, 0xD8C27A, -0.01f);
      return;
    }
    if (perluMeja(aksi, benda)) {
      boolean dd = duduk(aksi, benda);
      float top = tinggiMeja(dd);
      float[] mm = mul(akar, tr(0, 0, MEJA_Z));
      balok(cx, mm, 0, top - 0.025f, 0, 0.95f, 0.05f, 0.56f, 0x9B6B3E, 0.04f);
      for (int ix = -1; ix <= 1; ix += 2)
        for (int iz = -1; iz <= 1; iz += 2)
          balok(cx, mm, ix * 0.42f, (top - 0.05f) / 2, iz * 0.23f, 0.06f, top - 0.05f, 0.06f, 0x7A5230, 0.06f);
      if (dd) balok(cx, akar, 0, 0.17f, -0.06f, 0.44f, 0.34f, 0.40f, 0x2F6FB3, 0.05f);
    }
    float[] bm = mul(akar, mul(tr(s.benda[0], s.benda[1], s.benda[2]), rx(s.bendaTilt)));
    if ("ketik".equals(aksi) && "laptop".equals(benda)) bm = mul(akar, tr(s.benda[0], s.benda[1], s.benda[2]));
    Props3D.gambar(cx, m, bm, skalaPakai(aksi, m), -1, -0.06f);
    if (s.alat != null && s.alatId != null) {
      float[] am = mul(akar, tr(s.alat[0], s.alat[1], s.alat[2]));
      Props3D.gambar(cx, Props3D.cari(s.alatId), am, 1f, -1, -0.12f);
      if (s.suapan) balok(cx, am, 0, 0.045f, 0.055f, 0.07f, 0.04f, 0.07f, "mie_ayam".equals(benda) ? 0xEBC65E : 0xD9432B, -0.13f);
    }
  }
}
