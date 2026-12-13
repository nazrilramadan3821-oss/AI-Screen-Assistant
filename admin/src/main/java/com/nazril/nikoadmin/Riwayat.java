package com.nazril.nikoadmin;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** Catatan kegiatan admin yang disimpan di HP ini saja (server belum punya log aktivitas). */
public final class Riwayat {
  private Riwayat() {}

  public static final String BARU = "baru", SETUJU = "setuju", BLOKIR = "blokir";
  private static final int MAKS = 60;

  public static final class Item {
    public final long waktu;
    public final String jenis, email;
    Item(long w, String j, String e) { waktu = w; jenis = j; email = e; }
  }

  private static SharedPreferences pref(Context c) {
    return c.getSharedPreferences("riwayat", Context.MODE_PRIVATE);
  }

  public static synchronized void tambah(Context c, String jenis, String email) {
    try {
      JSONArray lama = new JSONArray(pref(c).getString("daftar", "[]"));
      JSONArray baru = new JSONArray();
      baru.put(new JSONObject().put("t", System.currentTimeMillis()).put("j", jenis).put("e", email));
      for (int i = 0; i < lama.length() && baru.length() < MAKS; i++) baru.put(lama.get(i));
      pref(c).edit().putString("daftar", baru.toString()).apply();
    } catch (Exception ignored) {
    }
  }

  public static synchronized List<Item> semua(Context c) {
    List<Item> out = new ArrayList<>();
    try {
      JSONArray a = new JSONArray(pref(c).getString("daftar", "[]"));
      for (int i = 0; i < a.length(); i++) {
        JSONObject o = a.getJSONObject(i);
        out.add(new Item(o.optLong("t"), o.optString("j"), o.optString("e")));
      }
    } catch (Exception ignored) {
    }
    return out;
  }

  public static synchronized void hapus(Context c) {
    pref(c).edit().remove("daftar").apply();
  }

  public static String lalu(long t) {
    long d = (System.currentTimeMillis() - t) / 1000;
    if (d < 60) return "baru saja";
    if (d < 3600) return (d / 60) + " menit lalu";
    if (d < 86400) return (d / 3600) + " jam lalu";
    return (d / 86400) + " hari lalu";
  }
}
