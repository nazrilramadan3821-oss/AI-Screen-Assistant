package com.nazril.nikoadmin;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.Editable;
import android.text.InputType;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Admin Niko: setujui atau blokir pengguna dari HP.
 * Memakai API yang sama dengan halaman /admin di server (X-Admin-Key).
 * Kunci admin hanya disimpan di HP ini (tidak ada di dalam APK).
 */
public class AdminActivity extends Activity {

  private static final String SERVER = "https://niko-gemini.nazril-niko.workers.dev";
  private static final long MUAT_ULANG_MS = 30000;

  private static final int LATAR = Color.parseColor("#12151A");
  private static final int KARTU = Color.parseColor("#1B2027");
  private static final int TEKS = Color.parseColor("#E8ECF0");
  private static final int REDUP = Color.parseColor("#98A3AE");
  private static final int AKSEN = Color.parseColor("#7F9CF5");
  private static final int HIJAU = Color.parseColor("#3BA55D");
  private static final int MERAH = Color.parseColor("#F97066");
  private static final int KUNING = Color.parseColor("#F5B942");

  private final ExecutorService pool = Executors.newSingleThreadExecutor();
  private final Handler ui = new Handler(Looper.getMainLooper());
  private SharedPreferences pref;

  private LinearLayout panelMasuk, panelIsi, daftar;
  private EditText kolomKunci, kolomCari;
  private TextView galat, ringkas, info;
  private Button tombolMasuk;

  private String kunci = "";
  private final List<JSONObject> semua = new ArrayList<>();
  private boolean masuk = false;
  private boolean memuat = false;

  private final Runnable otomatis = new Runnable() {
    @Override public void run() {
      if (masuk) muat(false);
      ui.postDelayed(this, MUAT_ULANG_MS);
    }
  };

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    pref = getSharedPreferences("admin", Context.MODE_PRIVATE);
    getWindow().setStatusBarColor(LATAR);
    getWindow().setNavigationBarColor(LATAR);
    setContentView(bangun());
    kunci = pref.getString("kunci", "");
    if (android.os.Build.VERSION.SDK_INT >= 33
        && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED) {
      requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 1);
    }
    if (!kunci.isEmpty()) muat(true);
  }

  @Override protected void onResume() {
    super.onResume();
    ui.removeCallbacks(otomatis);
    if (masuk) muat(false);
    ui.postDelayed(otomatis, MUAT_ULANG_MS);
  }

  @Override protected void onPause() {
    super.onPause();
    ui.removeCallbacks(otomatis);
  }

  @Override protected void onDestroy() {
    super.onDestroy();
    pool.shutdownNow();
  }

  // ------------------------------------------------------------ tampilan

  private int dp(int v) { return (int) (v * getResources().getDisplayMetrics().density + 0.5f); }

  private TextView teks(String t, int ukuran, int warna, boolean tebal) {
    TextView v = new TextView(this);
    v.setText(t);
    v.setTextSize(ukuran);
    v.setTextColor(warna);
    if (tebal) v.setTypeface(v.getTypeface(), android.graphics.Typeface.BOLD);
    return v;
  }

  private GradientDrawable kotak(int warna, int radius) {
    GradientDrawable g = new GradientDrawable();
    g.setColor(warna);
    g.setCornerRadius(dp(radius));
    return g;
  }

  private Button tombol(String t, int warna) {
    Button x = new Button(this);
    x.setText(t);
    x.setAllCaps(false);
    x.setTextColor(Color.WHITE);
    x.setBackground(kotak(warna, 8));
    x.setPadding(dp(14), dp(6), dp(14), dp(6));
    return x;
  }

  private EditText kolom(String petunjuk) {
    EditText e = new EditText(this);
    e.setHint(petunjuk);
    e.setHintTextColor(REDUP);
    e.setTextColor(TEKS);
    e.setSingleLine(true);
    e.setBackground(kotak(KARTU, 8));
    e.setPadding(dp(12), dp(10), dp(12), dp(10));
    return e;
  }

  private View bangun() {
    LinearLayout akar = new LinearLayout(this);
    akar.setOrientation(LinearLayout.VERTICAL);
    akar.setBackgroundColor(LATAR);
    akar.setPadding(dp(16), dp(36), dp(16), dp(12));

    akar.addView(teks("Admin Niko", 22, TEKS, true));

    // --- masuk
    panelMasuk = new LinearLayout(this);
    panelMasuk.setOrientation(LinearLayout.VERTICAL);
    panelMasuk.setPadding(0, dp(16), 0, 0);
    kolomKunci = kolom("Kunci admin");
    kolomKunci.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
    panelMasuk.addView(kolomKunci);
    tombolMasuk = tombol("Masuk", AKSEN);
    LinearLayout.LayoutParams lpm = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
    lpm.topMargin = dp(10);
    panelMasuk.addView(tombolMasuk, lpm);
    galat = teks("", 14, MERAH, false);
    galat.setPadding(0, dp(8), 0, 0);
    panelMasuk.addView(galat);
    akar.addView(panelMasuk);

    tombolMasuk.setOnClickListener(v -> {
      String k = kolomKunci.getText().toString().trim();
      if (k.isEmpty()) { galat.setText("Isi kunci admin dulu."); return; }
      kunci = k;
      muat(true);
    });

    // --- isi
    panelIsi = new LinearLayout(this);
    panelIsi.setOrientation(LinearLayout.VERTICAL);
    panelIsi.setVisibility(View.GONE);

    ringkas = teks("", 15, TEKS, true);
    ringkas.setPadding(0, dp(12), 0, dp(4));
    panelIsi.addView(ringkas);
    info = teks("", 12, REDUP, false);
    panelIsi.addView(info);

    kolomCari = kolom("Cari email");
    kolomCari.addTextChangedListener(new TextWatcher() {
      public void beforeTextChanged(CharSequence s, int a, int b, int c) {}
      public void onTextChanged(CharSequence s, int a, int b, int c) {}
      public void afterTextChanged(Editable e) { gambar(); }
    });
    LinearLayout.LayoutParams lpc = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
    lpc.topMargin = dp(8);
    panelIsi.addView(kolomCari, lpc);

    LinearLayout baris = new LinearLayout(this);
    baris.setOrientation(LinearLayout.HORIZONTAL);
    Button muatUlang = tombol("Muat ulang", AKSEN);
    Button keluar = tombol("Keluar", Color.parseColor("#4A5560"));
    muatUlang.setOnClickListener(v -> muat(true));
    keluar.setOnClickListener(v -> keluarAkun());
    LinearLayout.LayoutParams lpb = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
    lpb.topMargin = dp(8);
    lpb.rightMargin = dp(6);
    baris.addView(muatUlang, lpb);
    LinearLayout.LayoutParams lpk = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
    lpk.topMargin = dp(8);
    baris.addView(keluar, lpk);
    panelIsi.addView(baris);

    ScrollView gulung = new ScrollView(this);
    daftar = new LinearLayout(this);
    daftar.setOrientation(LinearLayout.VERTICAL);
    gulung.addView(daftar);
    LinearLayout.LayoutParams lpg = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
    lpg.topMargin = dp(8);
    panelIsi.addView(gulung, lpg);

    akar.addView(panelIsi, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
    return akar;
  }

  private void gambar() {
    daftar.removeAllViews();
    String q = kolomCari.getText().toString().trim().toLowerCase();
    int menunggu = 0, setuju = 0, blokir = 0, tampil = 0;
    for (JSONObject u : semua) {
      String st = u.optString("status");
      if (st.equals("menunggu")) menunggu++; else if (st.equals("disetujui")) setuju++; else if (st.equals("diblokir")) blokir++;
    }
    ringkas.setText(menunggu + " menunggu  ·  " + setuju + " disetujui  ·  " + blokir + " diblokir");
    for (JSONObject u : semua) {
      if (!q.isEmpty() && !u.optString("email").toLowerCase().contains(q)) continue;
      daftar.addView(kartu(u));
      tampil++;
    }
    if (tampil == 0) {
      TextView k = teks(semua.isEmpty() ? "Belum ada pengguna." : "Tidak ada yang cocok.", 14, REDUP, false);
      k.setPadding(0, dp(16), 0, 0);
      daftar.addView(k);
    }
  }

  private View kartu(final JSONObject u) {
    final String uid = u.optString("uid");
    final String st = u.optString("status");

    LinearLayout k = new LinearLayout(this);
    k.setOrientation(LinearLayout.VERTICAL);
    k.setBackground(kotak(KARTU, 10));
    k.setPadding(dp(12), dp(10), dp(12), dp(10));
    LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
    lp.bottomMargin = dp(8);
    k.setLayoutParams(lp);

    k.addView(teks(u.optString("email", "-"), 15, TEKS, true));
    int warna = st.equals("disetujui") ? HIJAU : st.equals("diblokir") ? MERAH : KUNING;
    TextView s = teks(st.toUpperCase(), 12, warna, true);
    s.setPadding(0, dp(2), 0, dp(2));
    k.addView(s);
    k.addView(teks("Chat " + u.optInt("chat") + "  ·  Gambar " + u.optInt("gambar") + "  ·  Sapaan " + u.optInt("sapaan")
        + "  ·  Layar " + u.optInt("layar") + "\nTerakhir: " + u.optString("terakhir", "-"), 12, REDUP, false));

    LinearLayout aksi = new LinearLayout(this);
    aksi.setOrientation(LinearLayout.HORIZONTAL);
    aksi.setGravity(Gravity.START);
    LinearLayout.LayoutParams la = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
    la.topMargin = dp(8);
    la.rightMargin = dp(8);
    if (!st.equals("disetujui")) {
      Button a = tombol("Setujui", HIJAU);
      a.setOnClickListener(v -> ubah(uid, "disetujui"));
      aksi.addView(a, la);
    }
    if (!st.equals("diblokir")) {
      Button d = tombol("Blokir", MERAH);
      d.setOnClickListener(v -> new AlertDialog.Builder(AdminActivity.this)
          .setMessage("Blokir " + u.optString("email") + "?")
          .setPositiveButton("Blokir", (x, y) -> ubah(uid, "diblokir"))
          .setNegativeButton("Batal", null).show());
      aksi.addView(d, la);
    }
    k.addView(aksi);
    return k;
  }

  // ------------------------------------------------------------ jaringan

  private void muat(final boolean tampilkanGalat) {
    if (memuat) return;
    memuat = true;
    final String k = kunci;
    if (tampilkanGalat) { galat.setText(""); info.setText("Memuat..."); }
    pool.execute(() -> {
      String pesan = null;
      JSONArray users = null;
      boolean kunciSalah = false;
      try {
        HttpURLConnection c = (HttpURLConnection) new URL(SERVER + "/api/admin/users").openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setRequestProperty("X-Admin-Key", k);
        int code = c.getResponseCode();
        if (code == 403) { kunciSalah = true; pesan = "Kunci salah."; }
        else if (code != 200) pesan = "Server error (" + code + ").";
        else users = new JSONObject(baca(c.getInputStream())).optJSONArray("users");
        c.disconnect();
      } catch (Exception e) {
        pesan = "Tidak bisa tersambung ke server. Cek internet atau DNS.";
      }
      final String p = pesan;
      final JSONArray hasil = users;
      final boolean salah = kunciSalah;
      ui.post(() -> {
        memuat = false;
        if (p != null) {
          if (salah) keluarAkun();
          if (tampilkanGalat || salah) galat.setText(p);
          if (masuk) info.setText(p);
          return;
        }
        semua.clear();
        if (hasil != null) for (int i = 0; i < hasil.length(); i++) semua.add(hasil.optJSONObject(i));
        pref.edit().putString("kunci", k).apply();
        masuk = true;
        kolomKunci.setText("");
        panelMasuk.setVisibility(View.GONE);
        panelIsi.setVisibility(View.VISIBLE);
        java.util.Set<String> menunggu = new java.util.HashSet<>();
        for (JSONObject u : semua) if ("menunggu".equals(u.optString("status"))) menunggu.add(u.optString("uid"));
        PeriksaJob.tandaiDilihat(AdminActivity.this, menunggu);
        PeriksaJob.jadwalkan(AdminActivity.this);
        info.setText("Diperbarui " + new java.text.SimpleDateFormat("HH:mm:ss", java.util.Locale.getDefault()).format(new java.util.Date()));
        gambar();
      });
    });
  }

  private void ubah(final String uid, final String status) {
    final String k = kunci;
    pool.execute(() -> {
      boolean ok = false;
      try {
        HttpURLConnection c = (HttpURLConnection) new URL(SERVER + "/api/admin/status").openConnection();
        c.setRequestMethod("POST");
        c.setDoOutput(true);
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setRequestProperty("X-Admin-Key", k);
        c.setRequestProperty("Content-Type", "application/json");
        byte[] b = new JSONObject().put("uid", uid).put("status", status).toString().getBytes("UTF-8");
        try (OutputStream os = c.getOutputStream()) { os.write(b); }
        ok = c.getResponseCode() == 200;
        c.disconnect();
      } catch (Exception ignored) {
      }
      final boolean berhasil = ok;
      ui.post(() -> {
        if (!berhasil) { info.setText("Gagal mengubah status. Coba lagi."); return; }
        for (JSONObject u : semua) {
          if (uid.equals(u.optString("uid"))) { try { u.put("status", status); } catch (Exception ignored) {} }
        }
        gambar();
      });
    });
  }

  private static String baca(InputStream in) throws Exception {
    ByteArrayOutputStream bo = new ByteArrayOutputStream();
    byte[] buf = new byte[4096];
    int n;
    while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
    in.close();
    return bo.toString("UTF-8");
  }

  private void keluarAkun() {
    masuk = false;
    kunci = "";
    pref.edit().remove("kunci").remove("dilihat").apply();
    PeriksaJob.batalkan(this);
    semua.clear();
    panelIsi.setVisibility(View.GONE);
    panelMasuk.setVisibility(View.VISIBLE);
  }
}
