package com.nazril.nikoadmin;

import android.content.Context;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.widget.Button;
import android.widget.EditText;
import android.widget.TextView;

/** Warna dan potongan tampilan bergaya neon biru gelap. */
final class Tema {
  private Tema() {}

  static final int BG1 = Color.parseColor("#040A1C");
  static final int BG2 = Color.parseColor("#0A1636");
  static final int KARTU = Color.parseColor("#0D1A3E");
  static final int GARIS = Color.parseColor("#1E3F95");
  static final int AKSEN = Color.parseColor("#2F6BFF");
  static final int TEKS = Color.parseColor("#EAF0FF");
  static final int REDUP = Color.parseColor("#8FA3CC");
  static final int HIJAU = Color.parseColor("#16A34A");
  static final int HIJAU_T = Color.parseColor("#34D399");
  static final int MERAH = Color.parseColor("#DC2626");
  static final int MERAH_T = Color.parseColor("#F87171");
  static final int KUNING = Color.parseColor("#F5B942");
  static final int UNGU = Color.parseColor("#8B5CF6");

  static int dp(Context c, int v) {
    return (int) (v * c.getResources().getDisplayMetrics().density + 0.5f);
  }

  static GradientDrawable kotak(Context c, int isi, int radius, int garis) {
    GradientDrawable g = new GradientDrawable();
    g.setColor(isi);
    g.setCornerRadius(dp(c, radius));
    if (garis != 0) g.setStroke(dp(c, 1), garis);
    return g;
  }

  static GradientDrawable lingkaran(int isi) {
    GradientDrawable g = new GradientDrawable();
    g.setShape(GradientDrawable.OVAL);
    g.setColor(isi);
    return g;
  }

  static GradientDrawable latar() {
    return new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, new int[]{BG1, BG2});
  }

  static TextView teks(Context c, String t, int sp, int warna, boolean tebal) {
    TextView v = new TextView(c);
    v.setText(t);
    v.setTextSize(sp);
    v.setTextColor(warna);
    if (tebal) v.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
    return v;
  }

  static Button tombol(Context c, String t, int warna) {
    Button b = new Button(c);
    b.setText(t);
    b.setAllCaps(false);
    b.setTextColor(Color.WHITE);
    b.setTextSize(14);
    b.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
    b.setBackground(kotak(c, warna, 8, 0));
    b.setMinHeight(0);
    b.setMinimumHeight(dp(c, 40));
    b.setPadding(dp(c, 12), 0, dp(c, 12), 0);
    return b;
  }

  static EditText kolom(Context c, String petunjuk) {
    EditText e = new EditText(c);
    e.setHint(petunjuk);
    e.setHintTextColor(REDUP);
    e.setTextColor(TEKS);
    e.setSingleLine(true);
    e.setTextSize(15);
    e.setBackground(kotak(c, KARTU, 10, GARIS));
    e.setPadding(dp(c, 12), dp(c, 10), dp(c, 12), dp(c, 10));
    return e;
  }

  static TextView chip(Context c, String t, int warnaTeks, int warnaLatar) {
    TextView v = teks(c, t, 11, warnaTeks, true);
    v.setGravity(Gravity.CENTER);
    v.setBackground(kotak(c, warnaLatar, 20, 0));
    v.setPadding(dp(c, 10), dp(c, 3), dp(c, 10), dp(c, 3));
    return v;
  }
}
