package com.nazril.asisten;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

/**
 * Pengganti layar "Buat Video 2D" (kartun) yang lama. Semua pintu masuk lama (tombol Video di aplikasi,
 * Android.bukaVideo) tetap memanggil kelas ini, tetapi langsung diteruskan ke layar Buat Video AI.
 * Manifest tidak perlu diubah untuk kelas ini.
 */
public class Video2DActivity extends Activity {
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    startActivity(new Intent(this, VideoAiActivity.class));
    finish();
  }
}
