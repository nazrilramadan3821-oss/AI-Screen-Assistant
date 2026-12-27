package com.nazril.asisten;

import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.util.Base64;
import android.view.View;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Pratinjau game dari repo GitHub: memainkan index.html di WebView tertutup (tanpa jembatan ke aplikasi).
 * Kalau ada Pull Request terbuka, yang dimuat adalah versi di cabang Pull Request itu, jadi bisa dicoba sebelum disetujui.
 * Extra: "repo" = "pemilik/nama", opsional "ref" = cabang tertentu.
 */
public class PratinjauGameActivity extends Activity {
    private WebView web;
    private TextView judul;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        LinearLayout akar = new LinearLayout(this);
        akar.setOrientation(LinearLayout.VERTICAL);
        akar.setBackgroundColor(Color.parseColor("#0f172a"));

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setPadding(dp(12), dp(8), dp(12), dp(8));
        judul = new TextView(this);
        judul.setTextColor(Color.WHITE);
        judul.setTextSize(14);
        judul.setText("Memuat game...");
        bar.addView(judul, new LinearLayout.LayoutParams(0, -2, 1f));
        Button tutup = new Button(this);
        tutup.setText("Tutup");
        tutup.setAllCaps(false);
        tutup.setOnClickListener(x -> finish());
        bar.addView(tutup);
        akar.addView(bar);

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        web.setWebViewClient(new WebViewClient());
        web.setVisibility(View.INVISIBLE);
        akar.addView(web, new LinearLayout.LayoutParams(-1, 0, 1f));
        setContentView(akar);

        final String repo = getIntent().getStringExtra("repo");
        final String ref = getIntent().getStringExtra("ref");
        if (repo == null) { judul.setText("Repo tidak diketahui"); return; }
        new Thread(() -> {
            try {
                String cabang = ref;
                String ket = "";
                if (cabang == null) {
                    JSONArray pr = new JSONArray(GitHubAkun.api(this, "GET", "/repos/" + repo + "/pulls?state=open&per_page=1&sort=updated&direction=desc", null));
                    if (pr.length() > 0) {
                        JSONObject p = pr.getJSONObject(0);
                        cabang = p.getJSONObject("head").optString("ref");
                        ket = "Pull Request #" + p.optInt("number") + " (belum disetujui)";
                    }
                }
                String path = "/repos/" + repo + "/contents/index.html" + (cabang == null ? "" : "?ref=" + android.net.Uri.encode(cabang));
                JSONObject f = new JSONObject(GitHubAkun.api(this, "GET", path, null));
                String enc = f.optString("content", "");
                if (enc.isEmpty()) throw new Exception("index.html tidak bisa dimuat (kosong atau lebih dari 100 MB)");
                final String html = new String(Base64.decode(enc, Base64.DEFAULT), "UTF-8");
                final String label = repo.substring(repo.indexOf('/') + 1) + (ket.isEmpty() ? "" : "  -  " + ket);
                runOnUiThread(() -> {
                    judul.setText("Coba: " + label);
                    web.setVisibility(View.VISIBLE);
                    web.loadDataWithBaseURL("https://pratinjau.invalid/", html, "text/html", "UTF-8", null);
                });
            } catch (Exception e) {
                final String m = String.valueOf(e.getMessage());
                runOnUiThread(() -> judul.setText("Gagal memuat: " + m));
            }
        }).start();
    }

    private int dp(int v) { return (int) (v * getResources().getDisplayMetrics().density + 0.5f); }

    @Override protected void onDestroy() {
        if (web != null) { web.stopLoading(); web.destroy(); }
        super.onDestroy();
    }
}
