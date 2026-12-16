package com.nazril.asisten;

import com.nazril.asisten.Toon3D.Ctx;
import com.nazril.asisten.Toon3D.Frame;
import com.nazril.asisten.Toon3D.Grup;
import com.nazril.asisten.Toon3D.Poly;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Pustaka alat peraga 3D low-poly untuk mesin Toon3D. Murni Java (bisa diuji di komputer), tanpa berkas model:
 * tiap objek disusun dari balok dan tabung. Titik asal objek = tengah alasnya, satuan meter.
 */
public final class Props3D {
  private Props3D() {}

  /** Satu bagian objek. warna < 0 berarti memakai warna utama objek (bisa diganti pengguna). */
  static final class Bag {
    boolean tabung;
    float x, y, z, sx, sy, sz;
    int warna;
  }

  public static final class Model {
    public final String id, nama, kategori, kata;
    public final int warna;
    final List<Bag> bag = new ArrayList<>();
    Model(String id, String nama, String kategori, String kata, int warna) {
      this.id = id; this.nama = nama; this.kategori = kategori; this.kata = kata; this.warna = warna;
    }
    Model b(float x, float y, float z, float sx, float sy, float sz, int w) { return tambah(false, x, y, z, sx, sy, sz, w); }
    /** Tabung tegak: diameter d, tinggi t. */
    Model t(float x, float y, float z, float d, float t, int w) { return tambah(true, x, y, z, d, t, d, w); }
    private Model tambah(boolean tb, float x, float y, float z, float sx, float sy, float sz, int w) {
      Bag g = new Bag();
      g.tabung = tb; g.x = x; g.y = y; g.z = z; g.sx = sx; g.sy = sy; g.sz = sz; g.warna = w;
      bag.add(g);
      return this;
    }
  }

  static final int U = -1;   // warna utama
  public static final String[] KATEGORI = {"Semua", "Makanan", "Perabotan", "Elektronik", "Kendaraan", "Sehari-hari", "Bangunan"};
  static final Map<String, Model> SEMUA = new LinkedHashMap<>();

  private static Model m(String id, String nama, String kat, String kata, int warna) {
    Model x = new Model(id, nama, kat, kata, warna);
    SEMUA.put(id, x);
    return x;
  }

  static {
    String K = "Makanan";
    m("seblak", "Seblak", K, "seblak", 0xF3F0EA)
        .t(0, .055f, 0, .34f, .11f, U).t(0, .115f, 0, .30f, .02f, 0xC8321E)
        .b(-.07f, .14f, .03f, .09f, .03f, .07f, 0xF6D28B).b(.02f, .145f, -.08f, .08f, .03f, .06f, 0xEFC070)
        .t(.07f, .145f, .04f, .075f, .055f, 0x9B6A55).t(-.03f, .145f, -.04f, .07f, .05f, 0x8D5E4B)
        .b(.01f, .14f, .09f, .10f, .035f, .035f, 0xD9534A).t(.09f, .14f, -.04f, .09f, .03f, 0xFFFDF5).t(.09f, .16f, -.04f, .045f, .02f, 0xF5B71F);
    m("mie_ayam", "Mie ayam", K, "mie ayam|mi ayam|mie|mi", 0xF3F0EA)
        .t(0, .055f, 0, .32f, .11f, U).t(0, .12f, 0, .28f, .03f, 0xEBC65E)
        .b(.04f, .15f, .02f, .10f, .04f, .08f, 0x8B5A2B).b(-.07f, .145f, -.04f, .10f, .03f, .06f, 0x4E9A3D);
    m("bakso", "Bakso", K, "bakso|baso", 0xF3F0EA)
        .t(0, .055f, 0, .32f, .11f, U).t(0, .115f, 0, .28f, .02f, 0xC9A86A)
        .t(-.06f, .15f, .03f, .09f, .07f, 0x8D6253).t(.06f, .15f, .02f, .09f, .07f, 0x9B6E5C).t(0, .15f, -.07f, .09f, .07f, 0x84594B);
    m("nasi_goreng", "Nasi goreng", K, "nasi goreng|nasi", 0xF5F5F2)
        .t(0, .015f, 0, .36f, .03f, U).t(0, .065f, 0, .25f, .07f, 0xC77F2E)
        .t(.01f, .11f, 0, .13f, .025f, 0xFFFDF5).t(.01f, .13f, 0, .06f, .02f, 0xF5B71F);
    m("es_teh", "Es teh", K, "es teh|teh", 0xA8612A)
        .t(0, .085f, 0, .10f, .17f, U).b(-.02f, .18f, 0, .04f, .03f, .04f, 0xDDF3FA).b(.02f, .185f, .02f, .035f, .03f, .035f, 0xCDECF6)
        .b(.015f, .23f, -.01f, .014f, .13f, .014f, 0xE4473B);
    m("kopi", "Kopi", K, "kopi|coffee|cangkir", 0xF3F0EA)
        .t(0, .055f, 0, .11f, .11f, U).t(0, .112f, 0, .095f, .012f, 0x4A2A18).b(.07f, .06f, 0, .035f, .06f, .02f, U);
    m("pizza", "Pizza", K, "pizza|piza", 0xE8B04B)
        .t(0, .015f, 0, .38f, .03f, U).t(0, .038f, 0, .33f, .018f, 0xF1D36B)
        .t(-.08f, .055f, .04f, .06f, .016f, 0xB8322A).t(.07f, .055f, .07f, .06f, .016f, 0xB8322A).t(.02f, .055f, -.09f, .06f, .016f, 0xB8322A);
    m("burger", "Burger", K, "burger|hamburger", 0xD9963F)
        .t(0, .025f, 0, .15f, .05f, U).t(0, .068f, 0, .16f, .035f, 0x5E3423).t(0, .093f, 0, .17f, .015f, 0x55A33C)
        .t(0, .130f, 0, .15f, .06f, U);
    m("buah", "Buah-buahan", K, "buah|apel|jeruk|pisang", 0x9A7449)
        .t(0, .035f, 0, .32f, .07f, U).t(-.07f, .12f, .02f, .11f, .10f, 0xD4352C).t(.07f, .12f, .03f, .11f, .10f, 0xF08C1E)
        .b(0, .11f, -.08f, .22f, .06f, .06f, 0xF2CF3A);

    K = "Perabotan";
    m("meja", "Meja", K, "meja|table", 0x9B6B3E)
        .b(0, .60f, 0, 1.0f, .06f, .6f, U).b(-.45f, .285f, -.25f, .07f, .57f, .07f, U).b(.45f, .285f, -.25f, .07f, .57f, .07f, U)
        .b(-.45f, .285f, .25f, .07f, .57f, .07f, U).b(.45f, .285f, .25f, .07f, .57f, .07f, U);
    m("kursi", "Kursi", K, "kursi|bangku|chair", 0x2F6FB3)
        .b(0, .38f, 0, .46f, .06f, .44f, U).b(0, .68f, -.20f, .46f, .54f, .05f, U)
        .b(-.19f, .175f, -.18f, .05f, .35f, .05f, U).b(.19f, .175f, -.18f, .05f, .35f, .05f, U)
        .b(-.19f, .175f, .18f, .05f, .35f, .05f, U).b(.19f, .175f, .18f, .05f, .35f, .05f, U);
    m("sofa", "Sofa", K, "sofa", 0x6B8FB5)
        .b(0, .21f, 0, 1.8f, .42f, .8f, U).b(0, .65f, -.32f, 1.8f, .50f, .18f, U)
        .b(-.98f, .32f, 0, .18f, .64f, .8f, U).b(.98f, .32f, 0, .18f, .64f, .8f, U);
    m("lemari", "Lemari", K, "lemari", 0x8B5E3C)
        .b(0, .95f, 0, 1.1f, 1.9f, .55f, U).b(0, .95f, .285f, .02f, 1.8f, .02f, 0x3E2718)
        .b(-.08f, 1.0f, .295f, .04f, .16f, .03f, 0xD8C27A).b(.08f, 1.0f, .295f, .04f, .16f, .03f, 0xD8C27A);
    m("kasur", "Tempat tidur", K, "tempat tidur|kasur|ranjang|bed", 0x5B7DB8)
        .b(0, .18f, 0, 1.4f, .36f, 2.0f, 0x7A5230).b(0, .45f, .15f, 1.36f, .18f, 1.66f, U)
        .b(0, .45f, -.80f, 1.36f, .18f, .36f, 0xF5F3EE).b(0, .75f, -1.03f, 1.4f, .80f, .08f, 0x7A5230);
    m("rak_buku", "Rak buku", K, "rak buku|rak", 0x8B5E3C)
        .b(0, .9f, -.14f, 1.0f, 1.8f, .04f, U).b(-.48f, .9f, 0, .04f, 1.8f, .32f, U).b(.48f, .9f, 0, .04f, 1.8f, .32f, U)
        .b(0, .05f, 0, 1.0f, .06f, .32f, U).b(0, .62f, 0, 1.0f, .04f, .32f, U).b(0, 1.2f, 0, 1.0f, .04f, .32f, U).b(0, 1.78f, 0, 1.0f, .04f, .32f, U)
        .b(-.25f, .83f, 0, .36f, .36f, .24f, 0xC0392B).b(.20f, .80f, 0, .42f, .30f, .24f, 0x2E86C1)
        .b(-.15f, 1.40f, 0, .50f, .34f, .24f, 0x3E9B5B).b(.28f, 1.38f, 0, .26f, .30f, .24f, 0xE0A526);
    m("lampu", "Lampu", K, "lampu|lamp", 0xF3D26B)
        .t(0, .02f, 0, .30f, .04f, 0x44474F).t(0, .72f, 0, .04f, 1.38f, 0x44474F).t(0, 1.53f, 0, .40f, .30f, U);

    K = "Elektronik";
    m("hp", "Smartphone", K, "smartphone|hp|ponsel|handphone|telepon", 0x22262E)
        .b(0, .08f, 0, .085f, .16f, .014f, U).b(0, .08f, -.009f, .074f, .142f, .004f, 0x6FC3E8);
    m("laptop", "Laptop", K, "laptop", 0xA9AEB6)
        .b(0, .012f, 0, .34f, .024f, .24f, U).b(0, .027f, .01f, .28f, .006f, .15f, 0x3A3F4A)
        .b(0, .135f, .125f, .34f, .23f, .016f, U).b(0, .135f, .114f, .31f, .20f, .005f, 0x6FC3E8);
    m("komputer", "Komputer", K, "komputer|pc|monitor", 0x2B2F38)
        .b(0, .01f, .1f, .22f, .02f, .16f, U).b(0, .10f, .12f, .04f, .18f, .04f, U)
        .b(0, .32f, .12f, .54f, .33f, .03f, U).b(0, .32f, .102f, .50f, .29f, .006f, 0x6FC3E8)
        .b(0, .012f, -.12f, .38f, .024f, .13f, 0x3A3F4A).b(.42f, .21f, .05f, .18f, .42f, .38f, U);
    m("tv", "Televisi", K, "televisi|tv", 0x1B1F2A)
        .b(0, .22f, 0, 1.2f, .44f, .4f, 0x6E4A2C).b(0, .86f, 0, 1.1f, .66f, .06f, U).b(0, .86f, .035f, 1.03f, .59f, .01f, 0x4E8FB5)
        .b(0, .49f, 0, .30f, .10f, .16f, U);
    m("kamera", "Kamera", K, "kamera|camera", 0x2B2F38)
        .b(0, .055f, 0, .16f, .11f, .07f, U).b(.01f, .055f, .065f, .075f, .075f, .07f, 0x12141A).b(.01f, .055f, .103f, .05f, .05f, .008f, 0x7FB7E0)
        .b(-.05f, .122f, 0, .035f, .024f, .035f, 0xC0392B);
    m("headphone", "Headphone", K, "headphone|headset", 0xC0392B)
        .b(0, .20f, 0, .26f, .03f, .05f, 0x22262E).b(-.13f, .14f, 0, .03f, .14f, .05f, 0x22262E).b(.13f, .14f, 0, .03f, .14f, .05f, 0x22262E)
        .b(-.135f, .055f, 0, .065f, .11f, .10f, U).b(.135f, .055f, 0, .065f, .11f, .10f, U);

    K = "Kendaraan";
    m("mobil", "Mobil", K, "mobil|car", 0xC0392B)
        .b(0, .55f, 0, 3.6f, .60f, 1.6f, U).b(-.15f, 1.12f, 0, 1.9f, .55f, 1.48f, 0x9FC6E3).b(-.15f, 1.43f, 0, 1.95f, .08f, 1.52f, U)
        .b(-1.15f, .30f, .82f, .60f, .60f, .22f, 0x1C1C20).b(1.15f, .30f, .82f, .60f, .60f, .22f, 0x1C1C20)
        .b(-1.15f, .30f, -.82f, .60f, .60f, .22f, 0x1C1C20).b(1.15f, .30f, -.82f, .60f, .60f, .22f, 0x1C1C20)
        .b(1.82f, .66f, .55f, .06f, .14f, .26f, 0xFFF2A0).b(1.82f, .66f, -.55f, .06f, .14f, .26f, 0xFFF2A0);
    m("motor", "Motor", K, "motor|sepeda motor|motorcycle", 0x2E5FD0)
        .b(-.68f, .30f, 0, .60f, .60f, .14f, 0x1C1C20).b(.68f, .30f, 0, .60f, .60f, .14f, 0x1C1C20)
        .b(0, .55f, 0, 1.15f, .28f, .30f, U).b(-.28f, .76f, 0, .66f, .12f, .28f, 0x1C1C20)
        .b(.55f, .86f, 0, .12f, .62f, .16f, U).b(.55f, 1.18f, 0, .10f, .07f, .66f, 0x3A3F4A);
    m("sepeda", "Sepeda", K, "sepeda|bicycle|bike", 0x3E9B5B)
        .b(-.55f, .33f, 0, .66f, .66f, .05f, 0x33363D).b(.55f, .33f, 0, .66f, .66f, .05f, 0x33363D)
        .b(0, .48f, 0, 1.05f, .06f, .07f, U).b(-.22f, .68f, 0, .06f, .46f, .07f, U).b(-.22f, .93f, 0, .26f, .06f, .14f, 0x1C1C20)
        .b(.50f, .72f, 0, .06f, .55f, .07f, U).b(.50f, 1.01f, 0, .07f, .06f, .50f, 0x1C1C20);
    m("bus", "Bus", K, "bus|bis", 0xE8A723)
        .b(0, 1.45f, 0, 6.2f, 2.3f, 2.1f, U).b(0, 1.95f, 0, 5.8f, .75f, 2.16f, 0x9FC6E3)
        .b(-2.0f, .42f, 1.08f, .84f, .84f, .24f, 0x1C1C20).b(2.0f, .42f, 1.08f, .84f, .84f, .24f, 0x1C1C20)
        .b(-2.0f, .42f, -1.08f, .84f, .84f, .24f, 0x1C1C20).b(2.0f, .42f, -1.08f, .84f, .84f, .24f, 0x1C1C20);

    K = "Sehari-hari";
    m("gelas", "Gelas", K, "gelas|glass", 0xBFE3EE).t(0, .075f, 0, .09f, .15f, U).t(0, .152f, 0, .078f, .008f, 0x6FB7D1);
    m("piring", "Piring", K, "piring|plate", 0xF5F5F2).t(0, .012f, 0, .32f, .024f, U).t(0, .027f, 0, .24f, .008f, 0xDDDDD8);
    m("sendok", "Sendok", K, "sendok|spoon", 0xC7CCD4).b(0, .010f, -.055f, .022f, .014f, .16f, U).b(0, .014f, .055f, .055f, .022f, .075f, U);
    m("garpu", "Garpu", K, "garpu|fork", 0xC7CCD4).b(0, .010f, -.055f, .022f, .014f, .16f, U).b(0, .010f, .04f, .055f, .014f, .03f, U)
        .b(-.02f, .010f, .085f, .010f, .012f, .06f, U).b(0, .010f, .085f, .010f, .012f, .06f, U).b(.02f, .010f, .085f, .010f, .012f, .06f, U);
    m("tas", "Tas", K, "tas|ransel|bag", 0x7A3FA0).b(0, .17f, 0, .34f, .34f, .16f, U).b(0, .37f, 0, .16f, .07f, .03f, 0x2B2030).b(0, .11f, .095f, .24f, .15f, .035f, 0x5C2D7A);
    m("buku", "Buku", K, "buku|book", 0x2E86C1).b(0, .025f, 0, .19f, .05f, .26f, U).b(.008f, .025f, 0, .19f, .036f, .245f, 0xF5F3EA);
    m("payung", "Payung", K, "payung|umbrella", 0xE4473B).t(0, .45f, 0, .028f, .90f, 0x44474F)
        .t(0, .93f, 0, .95f, .07f, U).t(0, 1.00f, 0, .66f, .07f, U).t(0, 1.07f, 0, .34f, .07f, U);
    m("botol", "Botol", K, "botol|bottle|minuman", 0x3B9BD6).t(0, .10f, 0, .075f, .20f, U).t(0, .225f, 0, .038f, .05f, U).t(0, .262f, 0, .044f, .026f, 0xF5F5F2);

    K = "Bangunan";
    m("pintu", "Pintu", K, "pintu|door", 0x8B5E3C).b(0, 1.0f, 0, .9f, 2.0f, .06f, U).b(.33f, 1.0f, .055f, .07f, .07f, .06f, 0xD8C27A);
    m("rumah", "Rumah modern", K, "rumah modern|rumah|house", 0xF0EDE5)
        .b(0, 1.4f, 0, 4.6f, 2.8f, 3.2f, U).b(.7f, 3.7f, -.2f, 3.0f, 1.8f, 2.7f, 0x5C6470).b(0, 2.86f, 0, 4.9f, .14f, 3.5f, 0x2E333B)
        .b(.7f, 4.67f, -.2f, 3.3f, .14f, 3.0f, 0x2E333B).b(-1.2f, 1.5f, 1.63f, 1.6f, 1.6f, .06f, 0x8FC7E8)
        .b(1.3f, 1.05f, 1.63f, .95f, 2.1f, .06f, 0x8B5E3C).b(.7f, 3.75f, 1.18f, 2.3f, 1.1f, .06f, 0x8FC7E8);
  }

  public static List<Model> daftar() { return Collections.unmodifiableList(new ArrayList<>(SEMUA.values())); }
  public static Model cari(String id) { return id == null ? null : SEMUA.get(id.trim().toLowerCase(Locale.ROOT)); }

  /** Cocokkan teks bebas ("buat smartphone berwarna hitam") ke objek pustaka. Frasa terpanjang menang; null = tidak ada. */
  public static Model dariTeks(String teks) {
    if (teks == null) return null;
    String t = " " + teks.toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{N}]+", " ") + " ";
    Model best = null;
    int panjang = 0;
    for (Model x : SEMUA.values())
      for (String k : x.kata.split("\\|"))
        if (k.length() > panjang && t.contains(" " + k + " ")) { best = x; panjang = k.length(); }
    return best;
  }

  static final Object[][] WARNA_KATA = {
      {"hitam", 0x22242A}, {"putih", 0xF2F2EE}, {"merah", 0xC0392B}, {"biru", 0x2E5FD0}, {"hijau", 0x3E9B5B}, {"kuning", 0xF2C318},
      {"oranye", 0xF08C1E}, {"ungu", 0x7A3FA0}, {"pink", 0xE870A6}, {"abu", 0x8B9097}, {"cokelat", 0x7A5230}, {"coklat", 0x7A5230}, {"kayu", 0x9B6B3E}};

  /** Warna yang disebut di teks, atau -1 bila tidak ada. */
  public static int warnaDariTeks(String teks) {
    if (teks == null) return -1;
    String t = " " + teks.toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{N}]+", " ") + " ";
    for (Object[] w : WARNA_KATA) if (t.contains(" " + w[0] + " ")) return (Integer) w[1];
    return -1;
  }

  // ---------------------------------------------------------------- objek yang ditaruh pengguna di adegan

  /** Objek dari 3D Props Studio: posisi lantai (x,z), putaran (derajat), skala, warna (-1 = bawaan). */
  public static final class Taruh {
    public String id;
    public float x, z = -1.6f, rot, skala = 1f;
    public int warna = -1;
    public Taruh() {}
    public Taruh salin() { Taruh t = new Taruh(); t.id = id; t.x = x + .35f; t.z = z; t.rot = rot; t.skala = skala; t.warna = warna; return t; }
  }

  public static String tulis(List<Taruh> l) {
    StringBuilder sb = new StringBuilder();
    for (Taruh t : l) {
      if (sb.length() > 0) sb.append('|');
      sb.append(t.id).append(',').append(t.x).append(',').append(t.z).append(',').append(t.rot).append(',').append(t.skala).append(',').append(t.warna);
    }
    return sb.toString();
  }

  public static List<Taruh> baca(String s) {
    List<Taruh> out = new ArrayList<>();
    if (s == null || s.isEmpty()) return out;
    for (String b : s.split("\\|")) {
      try {
        String[] a = b.split(",");
        Taruh t = new Taruh();
        t.id = a[0]; t.x = Float.parseFloat(a[1]); t.z = Float.parseFloat(a[2]); t.rot = Float.parseFloat(a[3]);
        t.skala = Float.parseFloat(a[4]); t.warna = Integer.parseInt(a[5]);
        if (cari(t.id) != null) out.add(t);
      } catch (RuntimeException ignored) {}
    }
    return out;
  }

  // ---------------------------------------------------------------- penggambar

  /** Gambar objek pada matriks dunia m (asal = tengah alas objek). */
  static void gambar(Ctx cx, Model mo, float[] m, float skala, int warnaUtama, float bias) {
    int utama = warnaUtama >= 0 ? warnaUtama : mo.warna;
    int i = 0;
    for (Bag g : mo.bag) {
      int w = g.warna == U ? utama : g.warna;
      // bagian yang lebih atas digambar belakangan bila jaraknya hampir sama
      float b = bias - 0.002f * (i++);
      if (g.tabung) tabung(cx, m, g.x * skala, g.y * skala, g.z * skala, g.sx * skala, g.sy * skala, w, b);
      else Toon3D.balok(cx, m, g.x * skala, g.y * skala, g.z * skala, g.sx * skala, g.sy * skala, g.sz * skala, w, b);
    }
  }

  static void tabung(Ctx cx, float[] m, float ox, float oy, float oz, float d, float t, int warna, float bias) {
    final int N = 12;
    Grup g = cx.grup(Toon3D.ap(m, ox, oy, oz), bias);
    float r = d / 2, h = t / 2;
    float[][] atas = new float[N][], bawah = new float[N][];
    for (int i = 0; i < N; i++) {
      double a = Math.PI * 2 * i / N;
      float x = ox + r * (float) Math.cos(a), z = oz + r * (float) Math.sin(a);
      atas[i] = Toon3D.ap(m, x, oy + h, z);
      bawah[i] = Toon3D.ap(m, x, oy - h, z);
    }
    for (int i = 0; i < N; i++) {
      double a = Math.PI * 2 * (i + .5) / N;
      float[] n = Toon3D.norm(Toon3D.apR(m, (float) Math.cos(a), 0, (float) Math.sin(a)));
      int j = (i + 1) % N;
      float[] p = atas[i];
      if (n[0] * (cx.cam.px - p[0]) + n[1] * (cx.cam.py - p[1]) + n[2] * (cx.cam.pz - p[2]) <= 0) continue;
      float l = Math.max(0f, n[0] * Toon3D.CAHAYA[0] + n[1] * Toon3D.CAHAYA[1] + n[2] * Toon3D.CAHAYA[2]);
      int c = Toon3D.gelap(warna, .60f + .40f * l);
      Poly q = cx.proyeksi(new float[][]{atas[i], atas[j], bawah[j], bawah[i]}, c, c, 1f);
      if (q != null) g.poly.add(q);
    }
    float[] n = Toon3D.norm(Toon3D.apR(m, 0, 1, 0));
    float[] pa = Toon3D.ap(m, ox, oy + h, oz);
    boolean lihatAtas = n[0] * (cx.cam.px - pa[0]) + n[1] * (cx.cam.py - pa[1]) + n[2] * (cx.cam.pz - pa[2]) > 0;
    float[][] tutup = lihatAtas ? atas : bawah;
    Poly q = cx.proyeksi(tutup, Toon3D.gelap(warna, lihatAtas ? .95f : .5f), Toon3D.gelap(warna, .55f), 1f);
    if (q != null) g.poly.add(q);
  }

  /** Pratinjau satu objek untuk Props Studio: kamera mengorbit objek (yaw, pitch dalam radian). */
  public static Frame pratinjau(Model mo, int warna, float yaw, float pitch, int W, int H) {
    float r = 0.05f, top = 0.05f;
    for (Bag g : mo.bag) {
      r = Math.max(r, Math.max(Math.abs(g.x) + g.sx / 2, Math.abs(g.z) + g.sz / 2));
      top = Math.max(top, g.y + g.sy / 2);
    }
    float D = Math.max(r * 2f, top) * 2.3f * Math.max(1f, H / (float) W);
    Frame fr = new Frame();
    fr.W = W; fr.H = H; fr.langitAtas = 0x1B2250; fr.langitBawah = 0x0E1433;
    Toon3D.Cam cam = new Toon3D.Cam();
    float ty = top / 2;
    cam.atur(new float[]{D * (float) (Math.cos(pitch) * Math.sin(yaw)), ty + D * (float) Math.sin(pitch), D * (float) (Math.cos(pitch) * Math.cos(yaw))},
        new float[]{0, ty, 0}, 38f, W, H);
    Ctx cx = new Ctx(cam, fr);
    gambar(cx, mo, Toon3D.ident(), 1f, warna, 0f);
    Collections.sort(fr.grup, (a, b) -> Float.compare(b.kedalaman, a.kedalaman));
    return fr;
  }
}
