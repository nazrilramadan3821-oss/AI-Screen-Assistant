package com.nazril.asisten;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * "Game saya": daftar repo game-... di akun GitHub pengguna, dengan tombol Main, Coba (pratinjau),
 * Perbaiki dengan AI, Tambah level, Lebih sulit, dan Bagikan.
 * Semua perubahan ke repo tetap lewat GitHubActivity (cabang + Pull Request yang disetujui pengguna).
 */
public class GameSayaActivity extends Activity {
    private LinearLayout isi;
    private TextView status;
    private String pemilik = "";

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        ScrollView s = new ScrollView(this);
        s.setBackgroundColor(Color.parseColor("#0f172a"));
        isi = new LinearLayout(this);
        isi.setOrientation(LinearLayout.VERTICAL);
        isi.setPadding(dp(16), dp(16), dp(16), dp(16));
        s.addView(isi);
        setContentView(s);

        TextView j = new TextView(this);
        j.setText("🎮 Game saya");
        j.setTextSize(24);
        j.setTypeface(Typeface.DEFAULT_BOLD);
        j.setTextColor(Color.WHITE);
        isi.addView(j);
        status = new TextView(this);
        status.setTextSize(14);
        status.setTextColor(Color.parseColor("#cbd5e1"));
        status.setPadding(0, dp(8), 0, dp(8));
        isi.addView(status);

        if (GitHubAkun.token(this) == null) {
            status.setText("Belum tersambung ke GitHub. Buka menu GitHub dulu untuk memasukkan token, lalu kembali ke sini.");
            tombol("Buka GitHub", () -> startActivity(new Intent(this, GitHubActivity.class)), isi);
            return;
        }
        muat();
    }

    @Override protected void onRestart() {
        super.onRestart();
        if (GitHubAkun.token(this) != null) muat();
    }

    private int dp(int v) { return (int) (v * getResources().getDisplayMetrics().density + 0.5f); }

    private void muat() {
        while (isi.getChildCount() > 2) isi.removeViewAt(2);
        status.setText("Memuat daftar game...");
        new Thread(() -> {
            try {
                if (pemilik.isEmpty()) pemilik = new JSONObject(GitHubAkun.api(this, "GET", "/user", null)).optString("login");
                JSONArray r = new JSONArray(GitHubAkun.api(this, "GET", "/user/repos?per_page=100&sort=updated&affiliation=owner", null));
                final java.util.List<JSONObject> game = new java.util.ArrayList<>();
                for (int i = 0; i < r.length(); i++) {
                    JSONObject o = r.getJSONObject(i);
                    if (o.optString("name").startsWith("game-")) game.add(o);
                }
                runOnUiThread(() -> tampil(game));
            } catch (Exception e) {
                final String m = String.valueOf(e.getMessage());
                runOnUiThread(() -> {
                    status.setText("Gagal memuat: " + m);
                    tombol("Coba lagi", this::muat, isi);
                });
            }
        }).start();
    }

    private void tampil(java.util.List<JSONObject> game) {
        if (game.isEmpty()) {
            status.setText("Belum ada game. Buka tab Game di Alat, tulis idemu, lalu ketuk \"Buat game langsung di GitHub\". Game yang kamu buat muncul di sini.");
            return;
        }
        status.setText(game.size() + " game. Perubahan apa pun tetap lewat Pull Request yang kamu setujui dulu.");
        for (JSONObject o : game) {
            final String nama = o.optString("name");
            final String lengkap = o.optString("full_name");
            final boolean privat = o.optBoolean("private");
            LinearLayout k = new LinearLayout(this);
            k.setOrientation(LinearLayout.VERTICAL);
            k.setPadding(dp(12), dp(10), dp(12), dp(10));
            GradientDrawable g = new GradientDrawable();
            g.setColor(Color.parseColor("#1e293b"));
            g.setCornerRadius(dp(14));
            g.setStroke(dp(1), Color.parseColor("#334155"));
            k.setBackground(g);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
            lp.topMargin = dp(10);
            isi.addView(k, lp);

            TextView t = new TextView(this);
            t.setText(nama + (privat ? "  🔒 privat" : "  🌐 publik"));
            t.setTextSize(16);
            t.setTypeface(Typeface.DEFAULT_BOLD);
            t.setTextColor(Color.WHITE);
            k.addView(t);

            baris(k, new String[]{"▶ Main", "👁 Coba"}, new Runnable[]{
                () -> main(lengkap, nama, privat),
                () -> startActivity(new Intent(this, PratinjauGameActivity.class).putExtra("repo", lengkap))});
            baris(k, new String[]{"➕ Tambah level", "🔥 Lebih sulit"}, new Runnable[]{
                () -> ubah(nama, "Tambahkan 3 level baru ke game ini setelah level yang ada. Level baru punya nama dan tujuan sendiri, lebih menantang secara bertahap, dan terbuka setelah level sebelumnya selesai. Pertahankan semua yang sudah berfungsi dan simpan kemajuan di localStorage seperti sebelumnya."),
                () -> ubah(nama, "Buat game ini lebih sulit tapi tetap adil: percepat gerak atau kemunculan rintangan secara bertahap, tambah variasi rintangan atau musuh, dan seimbangkan skor. Jangan merusak kontrol dan fitur yang sudah ada. Tulis di README perubahan tingkat kesulitannya.")});
            baris(k, new String[]{"✨ Perbaiki dengan AI", "📤 Bagikan"}, new Runnable[]{
                () -> tanyaPerbaikan(nama),
                () -> bagikan(nama, privat)});
        }
    }

    private void baris(LinearLayout k, String[] label, Runnable[] aksi) {
        LinearLayout r = new LinearLayout(this);
        r.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.topMargin = dp(6);
        k.addView(r, lp);
        for (int i = 0; i < label.length; i++) {
            Button b = new Button(this);
            b.setText(label[i]);
            b.setAllCaps(false);
            b.setTextSize(13);
            b.setTextColor(Color.WHITE);
            GradientDrawable g = new GradientDrawable();
            g.setColor(Color.parseColor("#4338ca"));
            g.setCornerRadius(dp(10));
            b.setBackground(g);
            final Runnable a = aksi[i];
            b.setOnClickListener(x -> a.run());
            LinearLayout.LayoutParams bp = new LinearLayout.LayoutParams(0, dp(44), 1f);
            bp.leftMargin = i == 0 ? 0 : dp(6);
            r.addView(b, bp);
        }
    }

    private void tombol(String t, Runnable r, LinearLayout ke) {
        Button b = new Button(this);
        b.setText(t);
        b.setAllCaps(false);
        b.setOnClickListener(x -> r.run());
        ke.addView(b);
    }

    /** Membuka game lewat GitHub Pages. Pages belum aktif: arahkan ke layar repo, tempat ada tombol aktifkan. */
    private void main(final String lengkap, final String nama, final boolean privat) {
        if (privat) {
            Toast.makeText(this, "Repo privat tidak punya situs publik. Pakai Coba untuk memainkannya di sini.", Toast.LENGTH_LONG).show();
            return;
        }
        status.setText("Memeriksa GitHub Pages...");
        new Thread(() -> {
            String url = null;
            try { url = new JSONObject(GitHubAkun.api(this, "GET", "/repos/" + lengkap + "/pages", null)).optString("html_url", null); }
            catch (Exception ignored) {}
            final String u = url;
            runOnUiThread(() -> {
                status.setText("");
                if (u != null && !u.isEmpty()) startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(u)));
                else new AlertDialog.Builder(this).setTitle("GitHub Pages belum aktif")
                    .setMessage("Game ini belum punya alamat web. Buka repo-nya, lalu ketuk \"Buka situs (versi terbaru)\" untuk mengaktifkan GitHub Pages. Sementara itu kamu bisa memainkannya lewat tombol Coba.")
                    .setPositiveButton("Buka repo", (d, i) -> startActivity(new Intent(this, GitHubActivity.class).putExtra("cari", nama)))
                    .setNegativeButton("Tutup", null).show();
            });
        }).start();
    }

    private void tanyaPerbaikan(final String nama) {
        final EditText e = new EditText(this);
        e.setHint("Contoh: tombol lompat terlalu kecil, tambah musik");
        e.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE);
        e.setMinLines(3);
        new AlertDialog.Builder(this).setTitle("Perbaiki " + nama).setView(e)
            .setPositiveButton("Kirim ke AI", (d, i) -> {
                String t = e.getText().toString().trim();
                if (!t.isEmpty()) ubah(nama, t.length() > 600 ? t.substring(0, 600) : t);
            }).setNegativeButton("Batal", null).show();
    }

    /** Menyerahkan tugas ke alur AI di GitHubActivity: cabang baru + Pull Request, disetujui pengguna. */
    private void ubah(String nama, String tugas) {
        startActivity(new Intent(this, GitHubActivity.class).putExtra("cari", nama).putExtra("tugas", tugas));
    }

    private void bagikan(String nama, boolean privat) {
        if (privat) {
            Toast.makeText(this, "Repo privat tidak bisa dibagikan sebagai game web.", Toast.LENGTH_LONG).show();
            return;
        }
        String url = "https://" + pemilik.toLowerCase() + ".github.io/" + nama + "/";
        Intent i = new Intent(Intent.ACTION_SEND);
        i.setType("text/plain");
        i.putExtra(Intent.EXTRA_TEXT, "Coba game buatanku: " + url);
        startActivity(Intent.createChooser(i, "Bagikan game"));
    }
}
