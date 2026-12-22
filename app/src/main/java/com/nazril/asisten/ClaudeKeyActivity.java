package com.nazril.asisten;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Typeface;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

/** Layar kecil untuk mengisi API key Claude dan menyalakan Claude sebagai otak asisten. */
public class ClaudeKeyActivity extends Activity {

  private int dp(int v) {
    return Math.round(v * getResources().getDisplayMetrics().density);
  }

  @Override
  protected void onCreate(Bundle b) {
    super.onCreate(b);
    final SharedPreferences sp = getSharedPreferences(ClaudeVisionClient.PREF, Context.MODE_PRIVATE);

    LinearLayout col = new LinearLayout(this);
    col.setOrientation(LinearLayout.VERTICAL);
    col.setPadding(dp(20), dp(40), dp(20), dp(24));

    TextView judul = new TextView(this);
    judul.setText("Pengaturan Claude");
    judul.setTextSize(22);
    judul.setTypeface(Typeface.DEFAULT_BOLD);
    col.addView(judul);

    TextView info = new TextView(this);
    info.setText("Nyalakan untuk memakai Claude (Anthropic) sebagai otak asisten saat membaca layar. "
      + "Kalau dimatikan, asisten tetap memakai Gemini seperti biasa. "
      + "Key disimpan hanya di HP ini dan dikirim langsung ke api.anthropic.com.");
    info.setPadding(0, dp(8), 0, dp(16));
    col.addView(info);

    final Switch sw = new Switch(this);
    sw.setText("Pakai Claude");
    sw.setChecked(sp.getBoolean(ClaudeVisionClient.K_ON, false));
    col.addView(sw);

    final EditText key = new EditText(this);
    key.setHint("Anthropic API key (sk-ant-...)");
    key.setSingleLine(true);
    key.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
    key.setText(sp.getString(ClaudeVisionClient.K_KEY, ""));
    col.addView(key);

    final EditText model = new EditText(this);
    model.setHint("Model");
    model.setSingleLine(true);
    model.setText(sp.getString(ClaudeVisionClient.K_MODEL, ClaudeVisionClient.MODEL_DEFAULT));
    col.addView(model);

    Button simpan = new Button(this);
    simpan.setText("Simpan");
    LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
      LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
    lp.topMargin = dp(20);
    lp.gravity = Gravity.CENTER_HORIZONTAL;
    simpan.setLayoutParams(lp);
    simpan.setOnClickListener(v -> {
      String k = key.getText().toString().trim();
      boolean nyala = sw.isChecked();
      if (nyala && k.isEmpty()) {
        Toast.makeText(this, "Isi API key dulu.", Toast.LENGTH_SHORT).show();
        return;
      }
      sp.edit()
        .putString(ClaudeVisionClient.K_KEY, k)
        .putString(ClaudeVisionClient.K_MODEL, model.getText().toString().trim())
        .putBoolean(ClaudeVisionClient.K_ON, nyala)
        .apply();
      Toast.makeText(this, nyala ? "Claude aktif." : "Disimpan. Asisten memakai Gemini.", Toast.LENGTH_SHORT).show();
      finish();
    });
    col.addView(simpan);

    ScrollView sv = new ScrollView(this);
    sv.setFillViewport(true);
    sv.addView(col);
    setContentView(sv);
  }
}
