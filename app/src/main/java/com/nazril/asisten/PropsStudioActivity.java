package com.nazril.asisten;

import android.app.Activity;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.widget.EditText;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.SeekBar;
import android.widget.TextView;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.List;

/**
 * 3D Props Studio: cari objek, lihat dalam 3D (geser untuk memutar), atur ukuran/posisi/rotasi/warna,
 * lalu taruh di adegan. Daftar objek tersimpan di perangkat dan dipakai template Animasi 3D di Studio Video.
 */
public class PropsStudioActivity extends Activity {

  private static final int BG = 0xFF0A0F2C, PANEL = 0xFF141B4D, CHIP = 0xFF1B2250, AKSEN = 0xFF6C5CFF, TXT = 0xFFFFFFFF, SUB = 0xFFA9C4FF;
  private static final int[] WARNA = {-1, 0x22242A, 0xF2F2EE, 0xC0392B, 0x2E5FD0, 0x3E9B5B, 0xF2C318, 0xF08C1E, 0x7A3FA0, 0xE870A6, 0x9B6B3E};

  public static String tersimpan(Context c) {
    return c.getSharedPreferences("props_studio", MODE_PRIVATE).getString("objek", "");
  }

  private List<Props3D.Taruh> objek;
  private int terpilih = -1;                  // indeks di `objek`, -1 = sedang menyiapkan objek baru
  private Props3D.Taruh kerja = new Props3D.Taruh();
  private String kategori = "Semua";
  private Lihat lihat;
  private LinearLayout daftarPustaka, daftarAdegan;
  private EditText cari, teksBuat;
  private TextView nama;
  private SeekBar sSkala, sX, sZ, sRot;
  private boolean mengisi;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().setStatusBarColor(BG);
    objek = Props3D.baca(tersimpan(this));
    kerja.id = "seblak";

    LinearLayout root = new LinearLayout(this);
    root.setOrientation(LinearLayout.VERTICAL);
    root.setBackgroundColor(BG);
    root.setPadding(dp(14), dp(28), dp(14), 0);
    root.addView(teks("3D Props Studio", 24, TXT));
    nama = teks("", 13, SUB);
    root.addView(nama);
    lihat = new Lihat(this);
    root.addView(lihat, new LinearLayout.LayoutParams(-1, dp(240)));

    ScrollView sv = new ScrollView(this);
    LinearLayout isi = new LinearLayout(this);
    isi.setOrientation(LinearLayout.VERTICAL);
    isi.setPadding(0, dp(6), 0, dp(40));
    sv.addView(isi);
    root.addView(sv, new LinearLayout.LayoutParams(-1, 0, 1f));
    setContentView(root);

    isi.addView(teks("Buat dari teks", 15, TXT));
    teksBuat = kotak("contoh: smartphone berwarna hitam");
    isi.addView(teksBuat);
    isi.addView(tombol("Cari model yang cocok", AKSEN, v -> {
      String t = teksBuat.getText().toString();
      Props3D.Model m = Props3D.dariTeks(t);
      if (m == null) { toast("Belum ada model itu di pustaka (" + Props3D.daftar().size() + " objek)."); return; }
      terpilih = -1;
      kerja = new Props3D.Taruh();
      kerja.id = m.id;
      kerja.warna = Props3D.warnaDariTeks(t);
      segarkan();
    }));

    isi.addView(teks("Pustaka", 15, TXT));
    cari = kotak("Cari objek...");
    cari.addTextChangedListener(new TextWatcher() {
      public void beforeTextChanged(CharSequence s, int a, int b2, int c) {}
      public void onTextChanged(CharSequence s, int a, int b2, int c) { isiPustaka(); }
      public void afterTextChanged(Editable e) {}
    });
    isi.addView(cari);
    LinearLayout kat = baris(isi);
    final List<TextView> chipKat = new ArrayList<>();
    for (final String k : Props3D.KATEGORI) {
      TextView c = chip(k, k.equals(kategori) ? AKSEN : CHIP);
      c.setOnClickListener(v -> {
        kategori = k;
        for (TextView x : chipKat) x.setBackground(bulat(x == v ? AKSEN : CHIP));
        isiPustaka();
      });
      chipKat.add(c);
      tambah(kat, c);
    }
    daftarPustaka = baris(isi);

    isi.addView(teks("Ukuran", 13, SUB));
    sSkala = geser(isi, 280, v -> kerja.skala = 0.2f + v / 100f);
    isi.addView(teks("Posisi kiri - kanan", 13, SUB));
    sX = geser(isi, 90, v -> kerja.x = v / 10f - 4.5f);
    isi.addView(teks("Posisi belakang - depan", 13, SUB));
    sZ = geser(isi, 48, v -> kerja.z = v / 10f - 3f);
    isi.addView(teks("Rotasi 0 - 360°", 13, SUB));
    sRot = geser(isi, 360, v -> kerja.rot = v);

    isi.addView(teks("Warna", 13, SUB));
    LinearLayout wr = baris(isi);
    for (final int w : WARNA) {
      TextView c = chip(w < 0 ? "Asli" : "      ", w < 0 ? CHIP : 0xFF000000 | w);
      c.setOnClickListener(v -> { kerja.warna = w; simpan(); lihat.invalidate(); });
      tambah(wr, c);
    }

    isi.addView(tombol("Tambahkan ke adegan", AKSEN, v -> {
      Props3D.Taruh t = kerja.salin();
      t.x = kerja.x;
      objek.add(t);
      terpilih = objek.size() - 1;
      kerja = t;
      simpan();
      segarkan();
      toast("Ditambahkan. Akan tampil di video Animasi 3D berikutnya.");
    }));

    isi.addView(teks("Objek di adegan (ketuk untuk mengedit)", 15, TXT));
    daftarAdegan = new LinearLayout(this);
    daftarAdegan.setOrientation(LinearLayout.VERTICAL);
    isi.addView(daftarAdegan);
    segarkan();
  }

  private void simpan() {
    getSharedPreferences("props_studio", MODE_PRIVATE).edit().putString("objek", Props3D.tulis(objek)).apply();
  }

  private void segarkan() {
    mengisi = true;
    sSkala.setProgress(Math.round((kerja.skala - 0.2f) * 100));
    sX.setProgress(Math.round((kerja.x + 4.5f) * 10));
    sZ.setProgress(Math.round((kerja.z + 3f) * 10));
    sRot.setProgress(Math.round(kerja.rot));
    mengisi = false;
    nama.setText(Props3D.cari(kerja.id).nama + (terpilih < 0 ? "  •  objek baru" : "  •  objek #" + (terpilih + 1) + " di adegan") + "  •  geser untuk memutar");
    isiPustaka();
    daftarAdegan.removeAllViews();
    for (int i = 0; i < objek.size(); i++) {
      final int idx = i;
      LinearLayout r = new LinearLayout(this);
      TextView n = chip((i + 1) + ". " + Props3D.cari(objek.get(i).id).nama, i == terpilih ? AKSEN : PANEL);
      n.setOnClickListener(v -> { terpilih = idx; kerja = objek.get(idx); segarkan(); });
      r.addView(n, new LinearLayout.LayoutParams(0, -2, 1f));
      TextView d = chip("Duplikat", CHIP);
      d.setOnClickListener(v -> { objek.add(objek.get(idx).salin()); simpan(); segarkan(); });
      r.addView(d);
      TextView h = chip("Hapus", 0xFF8B2C3A);
      h.setOnClickListener(v -> {
        Props3D.Taruh buang = objek.remove(idx);
        if (kerja == buang) { kerja = buang.salin(); }
        terpilih = objek.indexOf(kerja);
        simpan();
        segarkan();
      });
      r.addView(h);
      LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2);
      p.topMargin = dp(6);
      daftarAdegan.addView(r, p);
    }
    lihat.invalidate();
  }

  private void isiPustaka() {
    if (daftarPustaka == null) return;
    daftarPustaka.removeAllViews();
    String q = cari.getText().toString().trim().toLowerCase();
    for (final Props3D.Model m : Props3D.daftar()) {
      if (!"Semua".equals(kategori) && !m.kategori.equals(kategori)) continue;
      if (!q.isEmpty() && !m.nama.toLowerCase().contains(q) && !m.kata.contains(q)) continue;
      TextView c = chip(m.nama, m.id.equals(kerja.id) ? AKSEN : PANEL);
      c.setOnClickListener(v -> {
        terpilih = -1;
        kerja = new Props3D.Taruh();
        kerja.id = m.id;
        segarkan();
      });
      tambah(daftarPustaka, c);
    }
    if (daftarPustaka.getChildCount() == 0) daftarPustaka.addView(teks("Tidak ditemukan", 13, SUB));
  }

  /** Pratinjau 3D: geser jari untuk memutar objek 360 derajat. */
  private class Lihat extends View {
    float yaw = 0.7f, pitch = 0.45f, lx, ly;
    final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    final Path path = new Path();
    Lihat(Context c) { super(c); }

    @Override public boolean onTouchEvent(MotionEvent e) {
      if (e.getAction() == MotionEvent.ACTION_DOWN) { getParent().requestDisallowInterceptTouchEvent(true); }
      else if (e.getAction() == MotionEvent.ACTION_MOVE) {
        yaw -= (e.getX() - lx) * 0.012f;
        pitch = Math.max(-0.2f, Math.min(1.4f, pitch + (e.getY() - ly) * 0.008f));
        invalidate();
      }
      lx = e.getX(); ly = e.getY();
      return true;
    }

    @Override protected void onDraw(Canvas c) {
      int W = getWidth(), H = getHeight();
      if (W == 0 || H == 0) return;
      Toon3D.Frame f = Props3D.pratinjau(Props3D.cari(kerja.id), kerja.warna, yaw + (float) Math.toRadians(kerja.rot), pitch, W, H);
      p.setStyle(Paint.Style.FILL);
      p.setShader(new LinearGradient(0, 0, 0, H, 0xFF000000 | f.langitAtas, 0xFF000000 | f.langitBawah, Shader.TileMode.CLAMP));
      c.drawRect(0, 0, W, H, p);
      p.setShader(null);
      for (Toon3D.Grup g : f.grup) for (Toon3D.Poly q : g.poly) {
        path.reset();
        path.moveTo(q.x[0], q.y[0]);
        for (int i = 1; i < q.n; i++) path.lineTo(q.x[i], q.y[i]);
        path.close();
        p.setStyle(Paint.Style.FILL);
        p.setColor(0xFF000000 | q.isi);
        c.drawPath(path, p);
        if (q.garis >= 0) {
          p.setStyle(Paint.Style.STROKE);
          p.setStrokeWidth(q.tebalGaris);
          p.setColor(0xFF000000 | q.garis);
          c.drawPath(path, p);
        }
      }
    }
  }

  private interface Nilai { void set(int v); }

  private SeekBar geser(LinearLayout induk, int maks, final Nilai n) {
    SeekBar s = new SeekBar(this);
    s.setMax(maks);
    s.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
      public void onProgressChanged(SeekBar sb, int v, boolean user) {
        if (mengisi || !user) return;
        n.set(v);
        lihat.invalidate();
      }
      public void onStartTrackingTouch(SeekBar sb) {}
      public void onStopTrackingTouch(SeekBar sb) { simpan(); }
    });
    LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, dp(40));
    induk.addView(s, p);
    return s;
  }

  private LinearLayout baris(LinearLayout induk) {
    HorizontalScrollView hs = new HorizontalScrollView(this);
    hs.setHorizontalScrollBarEnabled(false);
    LinearLayout b = new LinearLayout(this);
    b.setPadding(0, dp(6), 0, dp(6));
    hs.addView(b);
    induk.addView(hs);
    return b;
  }

  private void tambah(LinearLayout b, View v) {
    LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-2, -2);
    p.rightMargin = dp(6);
    b.addView(v, p);
  }

  private GradientDrawable bulat(int warna) {
    GradientDrawable g = new GradientDrawable();
    g.setColor(warna);
    g.setCornerRadius(dp(16));
    g.setStroke(dp(1), 0x33FFFFFF);
    return g;
  }

  private TextView chip(String s, int warna) {
    TextView t = teks(s, 13, TXT);
    t.setPadding(dp(14), dp(10), dp(14), dp(10));
    t.setBackground(bulat(warna));
    return t;
  }

  private TextView tombol(String s, int warna, View.OnClickListener l) {
    TextView t = chip(s, warna);
    t.setGravity(Gravity.CENTER);
    t.setOnClickListener(l);
    LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, dp(48));
    p.topMargin = dp(8); p.bottomMargin = dp(14);
    t.setLayoutParams(p);
    return t;
  }

  private EditText kotak(String petunjuk) {
    EditText e = new EditText(this);
    e.setHint(petunjuk);
    e.setSingleLine(true);
    e.setHintTextColor(0xFF7B86B8);
    e.setTextColor(TXT);
    e.setTextSize(15);
    e.setBackground(bulat(PANEL));
    e.setPadding(dp(12), dp(10), dp(12), dp(10));
    return e;
  }

  private TextView teks(String s, int sp, int warna) {
    TextView t = new TextView(this);
    t.setText(s);
    t.setTextSize(sp);
    t.setTextColor(warna);
    t.setTypeface(Typeface.DEFAULT_BOLD);
    return t;
  }

  private void toast(String s) { Toast.makeText(this, s, Toast.LENGTH_SHORT).show(); }
  private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }
}
