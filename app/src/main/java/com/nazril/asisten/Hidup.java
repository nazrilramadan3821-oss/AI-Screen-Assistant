package com.nazril.asisten;

import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;

/**
 * Kehidupan tambahan di latar: warga, hewan, burung, kupu-kupu, dst.
 * Digambar di antara latar dan tokoh utama, ikut bergeser (parallax) saat tokoh berjalan.
 * g = garis tanah, hb = batas bawah header, scroll = jarak latar bergeser (px).
 */
final class Hidup {
  private Hidup() {}

  private static final Paint P = new Paint(Paint.ANTI_ALIAS_FLAG);
  private static final Path PA = new Path();
  private static final RectF R = new RectF();

  private static final int KULIT1 = 0xFFE5B07A;
  private static final int KULIT2 = 0xFFC68642;
  private static final int KULIT3 = 0xFFF3C9A0;

  // ------------------------------------------------------------------ pintu masuk

  static void gambar(Canvas c, float VW, float g, float hb, String bg, float gt, float scroll) {
    if (bg == null) return;
    switch (bg) {
      case "hutan":
      case "padang":
        hutan(c, VW, g, hb, gt, scroll, false);
        break;
      case "hutan_senja":
        hutan(c, VW, g, hb, gt, scroll, true);
        break;
      case "hutan_malam":
        malam(c, VW, g, hb, gt, scroll);
        break;
      case "sungai":
        sungai(c, VW, g, hb, gt, scroll);
        break;
      case "desa":
        desa(c, VW, g, hb, gt, scroll);
        break;
      case "halaman":
        halaman(c, VW, g, hb, gt, scroll);
        break;
      case "taman":
        taman(c, VW, g, hb, gt, scroll);
        break;
      default:
        break;
    }
  }

  // ------------------------------------------------------------------ susunan per latar

  private static void hutan(Canvas c, float VW, float g, float hb, float gt, float scroll, boolean senja) {
    langit(c, VW, hb, gt, scroll, senja ? 4 : 3, senja ? 0xFF3B1F14 : 0xFF1F2937);
    if (!senja) kupu(c, VW, g, gt, scroll, 3, 0.9f);
    tupai(c, wx(VW, VW * 0.12f, 14f, gt, scroll, 0.95f), g + 24f, 1.1f, 1f, gt, 0.5f);
    kelinci(c, wx(VW, VW * 0.60f, -10f, gt, scroll, 0.95f), g + 30f, 1.1f, -1f, gt, 1.7f);
  }

  private static void malam(Canvas c, float VW, float g, float hb, float gt, float scroll) {
    for (int i = 0; i < 3; i++) {
      float x = wx(VW, i * 380f + 100f, 70f + i * 12f, gt, scroll, 0.08f);
      float y = hb + 120f + i * 85f + (float) Math.sin(gt * 1.1f + i) * 22f;
      kelelawar(c, x, y, 1.3f, gt, i * 2.1f);
    }
    burungHantu(c, wx(VW, VW * 0.18f, 0f, gt, scroll, 0.55f), g - 215f, 1.3f, gt);
    burungHantu(c, wx(VW, VW * 0.78f, 0f, gt, scroll, 0.55f), g - 260f, 1.0f, gt + 1.7f);
    kelinci(c, wx(VW, VW * 0.45f, -8f, gt, scroll, 0.95f), g + 30f, 1.1f, -1f, gt, 0.9f);
  }

  private static void sungai(Canvas c, float VW, float g, float hb, float gt, float scroll) {
    langit(c, VW, hb, gt, scroll, 2, 0xFF1F2937);
    kupu(c, VW, g, gt, scroll, 2, 0.9f);
    for (int i = 0; i < 3; i++) {
      float vx = -24f + 8f * i;
      bebek(c, wx(VW, VW * (0.08f + 0.34f * i), vx, gt, scroll, 0.8f), g - 98f + i * 18f, 1.2f,
          vx < 0 ? -1f : 1f, gt, i * 1.4f);
    }
    ikan(c, wx(VW, VW * 0.30f, 0f, gt, scroll, 0.8f), g - 62f, 1.2f, gt, 0f);
    ikan(c, wx(VW, VW * 0.75f, 0f, gt, scroll, 0.8f), g - 80f, 1.0f, gt, 2.2f);
  }

  private static void desa(Canvas c, float VW, float g, float hb, float gt, float scroll) {
    langit(c, VW, hb, gt, scroll, 3, 0xFF1F2937);
    kupu(c, VW, g, gt, scroll, 3, 0.9f);

    // sawah: kerbau dan petani mencangkul (cukup besar supaya jelas terlihat)
    ternak(c, wx(VW, VW * 0.34f, 6f, gt, scroll, 0.85f), g - 18f, 1.35f, 1f, gt, 0.3f, 2);
    petani(c, wx(VW, VW * 0.10f, 0f, gt, scroll, 0.85f), g + 8f, 1.5f, gt, 0f);
    petani(c, wx(VW, VW * 0.66f, 0f, gt, scroll, 0.85f), g + 4f, 1.35f, gt, 1.5f);

    // warga berjalan di jalan tanah
    orang(c, wx(VW, VW * 0.05f, 42f, gt, scroll, 1.0f), g + 26f, 0.85f, 1f, gt, 0.0f, 1.0f,
        0xFFEC4899, 0xFF7C3AED, 0xFF4B2E83, KULIT3, 2, 1);          // ibu berkerudung membawa keranjang
    orang(c, wx(VW, VW * 0.85f, -34f, gt, scroll, 1.0f), g + 30f, 0.85f, -1f, gt, 2.0f, 0.9f,
        0xFF16A34A, 0xFF475569, 0xFF1F2937, KULIT1, 1, 2);          // bapak bercaping membawa cangkul
    orang(c, wx(VW, VW * 0.45f, 58f, gt, scroll, 1.0f), g + 24f, 0.55f, 1f, gt, 1.0f, 1.3f,
        0xFFFACC15, 0xFF2563EB, 0xFF111827, KULIT2, 0, 0);          // anak berlari
    orang(c, wx(VW, VW * 0.52f, 64f, gt, scroll, 1.0f), g + 22f, 0.52f, 1f, gt, 2.4f, 1.3f,
        0xFFEF4444, 0xFF0F766E, 0xFF111827, KULIT1, 0, 0);

    // hewan ternak di halaman
    int[] ay = {0xFFB45309, 0xFFF3F4F6, 0xFF7C2D12};
    for (int i = 0; i < 3; i++) {
      float vx = (i % 2 == 0) ? 5f : -5f;
      ayam(c, wx(VW, VW * (0.15f + 0.30f * i), vx, gt, scroll, 1.0f), g + 22f + i * 4f, 0.85f,
          vx < 0 ? -1f : 1f, gt, i * 1.9f, ay[i]);
    }
    ternak(c, wx(VW, VW * 0.70f, -8f, gt, scroll, 1.0f), g + 30f, 0.75f, -1f, gt, 1.1f, 0);
  }

  private static void halaman(Canvas c, float VW, float g, float hb, float gt, float scroll) {
    langit(c, VW, hb, gt, scroll, 2, 0xFF1F2937);
    kupu(c, VW, g, gt, scroll, 2, 0.9f);
    int[] ay = {0xFFB45309, 0xFFF3F4F6, 0xFF7C2D12};
    for (int i = 0; i < 3; i++) {
      float vx = (i % 2 == 0) ? 6f : -6f;
      ayam(c, wx(VW, VW * (0.12f + 0.32f * i), vx, gt, scroll, 1.0f), g + 22f + i * 5f, 0.95f,
          vx < 0 ? -1f : 1f, gt, i * 1.9f, ay[i]);
    }
  }

  private static void taman(Canvas c, float VW, float g, float hb, float gt, float scroll) {
    langit(c, VW, hb, gt, scroll, 3, 0xFF1F2937);
    kupu(c, VW, g, gt, scroll, 3, 0.9f);
    orang(c, wx(VW, VW * 0.08f, 36f, gt, scroll, 1.0f), g + 28f, 0.62f, 1f, gt, 0.0f, 0.9f,
        0xFF0EA5E9, 0xFF334155, 0xFF3B2A20, KULIT1, 0, 0);
    orang(c, wx(VW, VW * 0.15f, 36f, gt, scroll, 1.0f), g + 24f, 0.40f, 1f, gt, 1.2f, 0.9f,
        0xFFF472B6, 0xFF7C3AED, 0xFF111827, KULIT3, 0, 0);
    orang(c, wx(VW, VW * 0.80f, -30f, gt, scroll, 1.0f), g + 30f, 0.62f, -1f, gt, 2.2f, 0.8f,
        0xFFF59E0B, 0xFF1E293B, 0xFF4B2E83, KULIT3, 2, 0);
  }

  // ------------------------------------------------------------------ kelompok

  private static void langit(Canvas c, float VW, float hb, float gt, float scroll, int n, int col) {
    for (int i = 0; i < n; i++) {
      float x = wx(VW, i * 330f + 40f, 55f + i * 9f, gt, scroll, 0.08f);
      float y = hb + 110f + i * 75f + (float) Math.sin(gt * 0.9f + i) * 18f;
      burung(c, x, y, 1.3f + (i % 2) * 0.25f, gt, i * 1.7f, col);
    }
  }

  private static void kupu(Canvas c, float VW, float g, float gt, float scroll, int n, float k) {
    int[] w = {0xFFFB923C, 0xFFF472B6, 0xFFFACC15, 0xFF60A5FA};
    for (int i = 0; i < n; i++) {
      float x = wx(VW, i * 290f + 80f, 18f + i * 6f, gt, scroll, k) + (float) Math.sin(gt * 1.3f + i * 2f) * 40f;
      float y = g - 70f - i * 38f + (float) Math.sin(gt * 2.1f + i) * 26f;
      kupuSatu(c, x, y, 1.8f, gt, i * 1.3f, w[i % 4]);
    }
  }

  // ------------------------------------------------------------------ manusia

  /** Warga berjalan. topi: 0 tanpa, 1 caping, 2 kerudung. bawa: 0 tanpa, 1 keranjang, 2 cangkul. spd: 0 = berdiri. */
  private static void orang(Canvas c, float x, float y, float sc, float dir, float gt, float ph, float spd,
                            int shirt, int pants, int hair, int skin, int topi, int bawa) {
    c.save();
    c.translate(x, y);
    c.scale(sc * dir, sc);
    float amp = Math.min(1f, spd);
    float sw = (float) Math.sin(gt * 7f * spd + ph) * 18f * amp;
    float bob = -Math.abs((float) Math.sin(gt * 7f * spd + ph)) * 3f * amp;
    oval(c, 0, 2, 34, 6, 0x33000000);
    ln(c, -7, -44, -7 + sw * 0.6f, -4, 10, pants);
    ln(c, 7, -44, 7 - sw * 0.6f, -4, 10, pants);
    oval(c, -5 + sw * 0.6f, -2, 9, 5, 0xFF1F2937);
    oval(c, 9 - sw * 0.6f, -2, 9, 5, 0xFF1F2937);
    c.translate(0, bob);
    ln(c, -13, -86, -13 - sw * 0.4f, -58, 8, shirt);
    dot(c, -13 - sw * 0.4f, -55, 5, skin);
    rr(c, -16, -94, 16, -40, 10, shirt);
    if (topi == 2) {
      dot(c, -2, -109, 18, hair);
      dot(c, 4, -108, 12, skin);
    } else {
      dot(c, 0, -108, 15, skin);
      oval(c, -1, -117, 15, 9, hair);
    }
    dot(c, 7, -108, 2, 0xFF111111);
    if (topi == 1) tri(c, -30, -113, 0, -141, 30, -113, 0xFFD4A24C);
    ln(c, 13, -86, 16 + sw * 0.4f, -58, 8, shirt);
    dot(c, 16 + sw * 0.4f, -55, 5, skin);
    if (bawa == 1) {
      rr(c, 8, -62, 34, -40, 6, 0xFFB45309);
      ln(c, 12, -62, 21, -76, 3, 0xFF92400E);
      ln(c, 30, -62, 21, -76, 3, 0xFF92400E);
      dot(c, 16, -66, 4, 0xFFEF4444);
      dot(c, 26, -66, 4, 0xFFFACC15);
    } else if (bawa == 2) {
      ln(c, 16, -56, 30, -126, 4, 0xFF8B5A2B);
      rr(c, 22, -132, 42, -124, 2, 0xFF6B7280);
    }
    c.restore();
  }

  /** Petani mencangkul sambil membungkuk. */
  private static void petani(Canvas c, float x, float y, float sc, float gt, float ph) {
    c.save();
    c.translate(x, y);
    c.scale(sc, sc);
    oval(c, 0, 2, 34, 6, 0x33000000);
    ln(c, -7, -44, -9, -4, 10, 0xFF475569);
    ln(c, 7, -44, 9, -4, 10, 0xFF475569);
    oval(c, -8, -2, 9, 5, 0xFF1F2937);
    oval(c, 10, -2, 9, 5, 0xFF1F2937);
    float ang = 28f + 20f * (float) Math.sin(gt * 3f + ph);
    c.translate(0, -44);
    c.rotate(ang);
    rr(c, -14, -52, 14, 0, 10, 0xFF16A34A);
    dot(c, 0, -68, 15, KULIT1);
    dot(c, -13, -66, 4, shade(KULIT1));
    dot(c, 7, -69, 2.4f, 0xFF111111);
    dot(c, 10, -62, 3, 0x55F87171);
    ln(c, 4, -61, 11, -60, 2, 0xFF7C2D12);
    tri(c, -34, -73, 0, -105, 34, -73, 0xFFD4A24C);
    ln(c, -34, -73, 34, -73, 4, 0xFFB8862F);
    ln(c, 10, -42, 40, -10, 7, 0xFF16A34A);
    ln(c, 34, -26, 58, 12, 5, 0xFF8B5A2B);
    rr(c, 52, 8, 68, 17, 2, 0xFF6B7280);
    c.restore();
  }

  // ------------------------------------------------------------------ hewan darat

  private static void ayam(Canvas c, float x, float y, float sc, float dir, float gt, float ph, int col) {
    c.save();
    c.translate(x, y);
    c.scale(sc * dir, sc);
    float peck = Math.max(0f, (float) Math.sin(gt * 4f + ph));
    oval(c, 0, 2, 22, 4, 0x33000000);
    ln(c, -4, -16, -4, -2, 3, 0xFFF59E0B);
    ln(c, 5, -16, 5, -2, 3, 0xFFF59E0B);
    tri(c, -14, -30, -30, -46, -12, -18, col);
    oval(c, 0, -24, 17, 13, col);
    float hx = 14f + peck * 8f;
    float hy = -42f + peck * 16f;
    ln(c, 10, -30, hx - 2, hy + 4, 8, col);
    dot(c, hx, hy, 8, col);
    tri(c, hx + 6, hy - 2, hx + 16, hy + 2, hx + 6, hy + 4, 0xFFF59E0B);
    tri(c, hx - 4, hy - 8, hx, hy - 15, hx + 4, hy - 8, 0xFFDC2626);
    dot(c, hx + 2, hy - 2, 1.8f, 0xFF111111);
    c.restore();
  }

  /** tipe: 0 kambing, 1 sapi, 2 kerbau. */
  private static void ternak(Canvas c, float x, float y, float sc, float dir, float gt, float ph, int tipe) {
    int badan = tipe == 0 ? 0xFFF3F4F6 : tipe == 1 ? 0xFFFFFFFF : 0xFF5B5B66;
    int kaki = tipe == 0 ? 0xFFD1D5DB : tipe == 1 ? 0xFFE5E7EB : 0xFF3F3F4A;
    float pj = tipe == 2 ? 44f : 36f;
    float tg = tipe == 2 ? 62f : 54f;
    c.save();
    c.translate(x, y);
    c.scale(sc * dir, sc);
    float sw = (float) Math.sin(gt * 3f + ph) * 7f;
    oval(c, 0, 2, pj + 10, 7, 0x33000000);
    ln(c, -pj + 10, -tg * 0.45f, -pj + 10 + sw, -2, 8, kaki);
    ln(c, -pj + 24, -tg * 0.45f, -pj + 24 - sw, -2, 8, kaki);
    ln(c, pj - 24, -tg * 0.45f, pj - 24 + sw, -2, 8, kaki);
    ln(c, pj - 10, -tg * 0.45f, pj - 10 - sw, -2, 8, kaki);
    rr(c, -pj, -tg, pj, -tg * 0.38f, 16, badan);
    if (tipe == 1) {
      oval(c, -12, -tg * 0.7f, 12, 9, 0xFF1F2937);
      oval(c, 14, -tg * 0.55f, 9, 7, 0xFF1F2937);
    }
    float hxp = pj + 6f;
    float hyp = -tg * 0.85f + (float) Math.sin(gt * 2f + ph) * 2f;
    ln(c, pj - 8, -tg * 0.8f, hxp, hyp, 14, badan);
    oval(c, hxp + 6, hyp + 2, 15, 11, badan);
    oval(c, hxp + 16, hyp + 6, 6, 5, tipe == 0 ? 0xFFE5E7EB : 0xFFF9A8D4);
    dot(c, hxp + 6, hyp - 2, 2, 0xFF111111);
    if (tipe == 0) {
      ln(c, hxp, hyp - 8, hxp - 6, hyp - 22, 4, 0xFF9CA3AF);
      tri(c, hxp + 8, hyp + 10, hxp + 14, hyp + 10, hxp + 11, hyp + 22, 0xFFE5E7EB);
    } else if (tipe == 2) {
      ln(c, hxp - 2, hyp - 8, hxp - 16, hyp - 20, 5, 0xFF9CA3AF);
      ln(c, hxp + 8, hyp - 8, hxp + 20, hyp - 20, 5, 0xFF9CA3AF);
    } else {
      ln(c, hxp, hyp - 8, hxp - 6, hyp - 16, 4, 0xFFE5E7EB);
      ln(c, hxp + 10, hyp - 8, hxp + 14, hyp - 16, 4, 0xFFE5E7EB);
    }
    ln(c, -pj, -tg * 0.8f, -pj - 12, -tg * 0.5f + sw, 4, kaki);
    c.restore();
  }

  private static void tupai(Canvas c, float x, float y, float sc, float dir, float gt, float ph) {
    float hop = -Math.abs((float) Math.sin(gt * 6f + ph)) * 8f;
    c.save();
    c.translate(x, y + hop);
    c.scale(sc * dir, sc);
    oval(c, 0, 2 - hop, 18, 4, 0x33000000);
    float tw = (float) Math.sin(gt * 4f + ph) * 4f;
    oval(c, -16 + tw, -30, 9, 18, 0xFFA16207);
    oval(c, 0, -14, 14, 10, 0xFFB45309);
    dot(c, 14, -22, 8, 0xFFB45309);
    tri(c, 10, -28, 13, -38, 17, -28, 0xFF92400E);
    dot(c, 17, -23, 1.8f, 0xFF111111);
    oval(c, 12, -9, 5, 3, 0xFF92400E);
    c.restore();
  }

  private static void kelinci(Canvas c, float x, float y, float sc, float dir, float gt, float ph) {
    float hop = -Math.abs((float) Math.sin(gt * 3f + ph)) * 12f;
    c.save();
    c.translate(x, y + hop);
    c.scale(sc * dir, sc);
    oval(c, 0, 2 - hop, 20, 4, 0x33000000);
    oval(c, 0, -16, 18, 13, 0xFFF3F4F6);
    dot(c, -18, -18, 6, 0xFFFFFFFF);
    dot(c, 18, -26, 10, 0xFFF3F4F6);
    oval(c, 16, -46, 4, 14, 0xFFF3F4F6);
    oval(c, 25, -44, 4, 13, 0xFFF3F4F6);
    oval(c, 16, -46, 2, 10, 0xFFFBCFE8);
    dot(c, 22, -27, 2, 0xFF111111);
    dot(c, 27, -23, 2, 0xFFF9A8D4);
    c.restore();
  }

  // ------------------------------------------------------------------ air

  private static void bebek(Canvas c, float x, float y, float sc, float dir, float gt, float ph) {
    float bob = (float) Math.sin(gt * 2f + ph) * 2f;
    c.save();
    c.translate(x, y + bob);
    c.scale(sc * dir, sc);
    oval(c, 0, 3, 32, 5, 0x66FFFFFF);
    oval(c, 0, -8, 22, 12, 0xFFF3E9D2);
    oval(c, -6, -10, 12, 7, 0xFFD6C6A0);
    ln(c, 14, -14, 18, -24, 8, 0xFF15803D);
    dot(c, 19, -26, 9, 0xFF15803D);
    tri(c, 25, -27, 34, -24, 25, -21, 0xFFF59E0B);
    dot(c, 21, -29, 1.8f, 0xFF111111);
    c.restore();
  }

  /** Ikan melompat dari air setiap 5 detik. */
  private static void ikan(Canvas c, float x, float y, float sc, float gt, float ph) {
    float u = ((gt + ph) % 5f);
    if (u > 1f) return;
    float yy = -(float) Math.sin(u * Math.PI) * 70f;
    float rot = (float) Math.cos(u * Math.PI) * -40f;
    c.save();
    c.translate(x + (u - 0.5f) * 70f, y + yy);
    c.rotate(rot);
    c.scale(sc, sc);
    oval(c, 0, 0, 16, 8, 0xFFFB923C);
    tri(c, -14, 0, -26, -9, -26, 9, 0xFFEA580C);
    dot(c, 8, -2, 1.8f, 0xFF111111);
    c.restore();
    if (u < 0.25f || u > 0.8f) {
      float sx = x + ((u < 0.25f) ? -35f : 35f);
      dot(c, sx - 8, y - 6, 3, 0xAAFFFFFF);
      dot(c, sx + 8, y - 12, 2.5f, 0xAAFFFFFF);
      dot(c, sx, y - 18, 2, 0xAAFFFFFF);
    }
  }

  // ------------------------------------------------------------------ udara

  private static void burung(Canvas c, float x, float y, float sc, float gt, float ph, int col) {
    float w = (float) Math.sin(gt * 9f + ph) * 9f;
    c.save();
    c.translate(x, y);
    c.scale(sc, sc);
    ln(c, -18, -w, 0, 4, 3.5f, col);
    ln(c, 0, 4, 18, -w, 3.5f, col);
    dot(c, 0, 4, 3.5f, col);
    c.restore();
  }

  private static void kelelawar(Canvas c, float x, float y, float sc, float gt, float ph) {
    float w = (float) Math.sin(gt * 11f + ph) * 12f;
    c.save();
    c.translate(x, y);
    c.scale(sc, sc);
    int col = 0xFF111827;
    tri(c, -4, -2, -36, -14 + w, -24, 8, col);
    tri(c, 4, -2, 36, -14 + w, 24, 8, col);
    oval(c, 0, 0, 8, 10, col);
    tri(c, -6, -8, -3, -16, 0, -8, col);
    tri(c, 0, -8, 3, -16, 6, -8, col);
    dot(c, -3, -3, 1.4f, 0xFFFDE047);
    dot(c, 3, -3, 1.4f, 0xFFFDE047);
    c.restore();
  }

  private static void kupuSatu(Canvas c, float x, float y, float sc, float gt, float ph, int col) {
    float f = Math.abs((float) Math.sin(gt * 10f + ph));
    c.save();
    c.translate(x, y);
    c.scale(sc, sc);
    oval(c, -7, -4, 3 + 6 * f, 7, col);
    oval(c, 7, -4, 3 + 6 * f, 7, col);
    oval(c, -5, 4, 2 + 4 * f, 5, shade(col));
    oval(c, 5, 4, 2 + 4 * f, 5, shade(col));
    ln(c, 0, -8, 0, 8, 2.4f, 0xFF3F2A1D);
    c.restore();
  }

  private static void burungHantu(Canvas c, float x, float y, float sc, float gt) {
    c.save();
    c.translate(x, y);
    c.scale(sc, sc);
    ln(c, -44, 2, 44, 0, 8, 0xFF3F2A1D);
    dot(c, -44, -2, 7, 0xFF14532D);
    dot(c, 44, -2, 7, 0xFF14532D);
    oval(c, 0, -30, 18, 28, 0xFF8B5E3C);
    oval(c, 0, -26, 11, 19, 0xFFD6B98C);
    tri(c, -16, -50, -10, -64, -5, -50, 0xFF8B5E3C);
    tri(c, 16, -50, 10, -64, 5, -50, 0xFF8B5E3C);
    boolean kedip = (gt * 0.6f) % 4f < 0.15f;
    if (kedip) {
      ln(c, -14, -42, -2, -42, 3, 0xFF111827);
      ln(c, 2, -42, 14, -42, 3, 0xFF111827);
    } else {
      dot(c, -8, -42, 8, 0xFFFDE68A);
      dot(c, 8, -42, 8, 0xFFFDE68A);
      dot(c, -8, -42, 3, 0xFF111827);
      dot(c, 8, -42, 3, 0xFF111827);
    }
    tri(c, -3, -38, 3, -38, 0, -30, 0xFFF59E0B);
    c.restore();
  }

  // ------------------------------------------------------------------ alat gambar

  private static int shade(int col) {
    int r = Math.min(255, ((col >> 16) & 0xFF) * 3 / 4);
    int g = Math.min(255, ((col >> 8) & 0xFF) * 3 / 4);
    int b = Math.min(255, (col & 0xFF) * 3 / 4);
    return 0xFF000000 | (r << 16) | (g << 8) | b;
  }

  private static float wx(float VW, float x0, float vx, float gt, float scroll, float k) {
    float per = VW + 500f;
    float r = (x0 + vx * gt - scroll * k + 250f) % per;
    if (r < 0) r += per;
    return r - 250f;
  }

  private static void dot(Canvas c, float x, float y, float r, int col) {
    P.setStyle(Paint.Style.FILL);
    P.setColor(col);
    c.drawCircle(x, y, r, P);
  }

  private static void oval(Canvas c, float cx, float cy, float rx, float ry, int col) {
    P.setStyle(Paint.Style.FILL);
    P.setColor(col);
    R.set(cx - rx, cy - ry, cx + rx, cy + ry);
    c.drawOval(R, P);
  }

  private static void rr(Canvas c, float l, float t, float r, float b, float rad, int col) {
    P.setStyle(Paint.Style.FILL);
    P.setColor(col);
    R.set(l, t, r, b);
    c.drawRoundRect(R, rad, rad, P);
  }

  private static void ln(Canvas c, float x1, float y1, float x2, float y2, float w, int col) {
    P.setStyle(Paint.Style.STROKE);
    P.setStrokeCap(Paint.Cap.ROUND);
    P.setStrokeWidth(w);
    P.setColor(col);
    c.drawLine(x1, y1, x2, y2, P);
    P.setStyle(Paint.Style.FILL);
  }

  private static void tri(Canvas c, float x1, float y1, float x2, float y2, float x3, float y3, int col) {
    PA.reset();
    PA.moveTo(x1, y1);
    PA.lineTo(x2, y2);
    PA.lineTo(x3, y3);
    PA.close();
    P.setStyle(Paint.Style.FILL);
    P.setColor(col);
    c.drawPath(PA, P);
  }
}
