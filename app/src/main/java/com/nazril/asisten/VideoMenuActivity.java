package com.nazril.asisten;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/** Menu pilihan jenis video: Video 2D, Video AI, Video AI 3D, dan Video 3D Orang Lidi. */
public class VideoMenuActivity extends Activity {
  private static final int BG = 0xFF0A0F2C, PANEL = 0xFF141B4D, TXT = 0xFFFFFFFF, SUB = 0xFFA9C4FF;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().setStatusBarColor(BG);
    ScrollView sv = new ScrollView(this);
    sv.setBackgroundColor(BG);
    LinearLayout root = new LinearLayout(this);
    root.setOrientation(LinearLayout.VERTICAL);
    root.setPadding(dp(16), dp(32), dp(16), dp(40));
    sv.addView(root);
    setContentView(sv);

    root.addView(teks("Buat Video", 28, true, TXT));
    TextView s = teks("Pilih jenis video yang mau dibuat.", 14, false, SUB);
    s.setPadding(0, dp(6), 0, dp(10));
    root.addView(s);

    kartu(root, "Video 2D",
        "Animasi 2D kartun datar dengan tokoh, latar, narasi suara, musik, dan subtitel. Cocok untuk cerita anak dan penjelasan. Tanpa kredit gambar.",
        v -> bukaKelas("com.nazril.asisten.Video2DMakerActivity", "Video 2D"));
    kartu(root, "Video AI",
        "Gambar nyata per adegan dibuat AI sesuai cerita, lengkap dengan narasi berekspresi, subtitel, dan musik. Bisa sunting naskah dan ulangi gambar.",
        v -> startActivity(new Intent(this, VideoAiActivity.class)));
    kartu(root, "Video AI 3D",
        "Sama seperti Video AI, tetapi gambarnya bergaya 3D (render realistis, diorama, atau tanah liat).",
        v -> startActivity(new Intent(this, VideoAiActivity.class).putExtra("gaya", "render3d")));
    kartu(root, "Video 3D Orang Lidi",
        "Animasi aksi orang lidi 3D (duel, tebasan, tendangan) dengan kamera sinematik. Tanpa kredit gambar.",
        v -> bukaOrangLidi());
  }

  /** Dibuka lewat nama kelas supaya menu tetap bisa dikompilasi walau Video3DActivity belum ada di proyek. */
  private void bukaOrangLidi() {
    try {
      startActivity(new Intent(this, Class.forName("com.nazril.asisten.Video3DActivity")));
    } catch (ClassNotFoundException e) {
      android.widget.Toast.makeText(this, "Video 3D Orang Lidi belum tersedia di versi ini.", android.widget.Toast.LENGTH_LONG).show();
    } catch (Throwable e) {
      android.widget.Toast.makeText(this, "Gagal membuka: " + e, android.widget.Toast.LENGTH_LONG).show();
    }
  }

  /** Dibuka lewat nama kelas supaya menu tetap bisa dikompilasi walau layarnya belum ada di proyek. */
  private void bukaKelas(String nama, String label) {
    try {
      startActivity(new Intent(this, Class.forName(nama)));
    } catch (ClassNotFoundException e) {
      android.widget.Toast.makeText(this, label + " belum tersedia di versi ini.", android.widget.Toast.LENGTH_LONG).show();
    } catch (Throwable e) {
      android.widget.Toast.makeText(this, "Gagal membuka: " + e, android.widget.Toast.LENGTH_LONG).show();
    }
  }

  private void kartu(LinearLayout root, String judul, String isi, View.OnClickListener l) {
    LinearLayout k = new LinearLayout(this);
    k.setOrientation(LinearLayout.VERTICAL);
    GradientDrawable g = new GradientDrawable();
    g.setColor(PANEL);
    g.setCornerRadius(dp(4));
    k.setBackground(g);
    k.setPadding(dp(18), dp(18), dp(18), dp(18));
    k.addView(teks(judul, 20, true, TXT));
    TextView d = teks(isi, 13, false, SUB);
    d.setPadding(0, dp(6), 0, 0);
    k.addView(d);
    k.setOnClickListener(l);
    LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2);
    p.topMargin = dp(14);
    root.addView(k, p);
  }

  private TextView teks(String s, int sp, boolean bold, int c) {
    TextView t = new TextView(this);
    t.setText(s); t.setTextSize(sp); t.setTextColor(c);
    if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
    t.setGravity(Gravity.START);
    return t;
  }

  private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }
}
