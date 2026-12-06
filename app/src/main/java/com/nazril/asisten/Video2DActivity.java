package com.nazril.asisten;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.os.Bundle;
import android.widget.Toast;

/**
 * Pintu masuk lama untuk tombol Video. Meneruskan ke menu pilihan video.
 * Kalau layar tujuan belum didaftarkan di AndroidManifest.xml, tampil pesan yang menyebut nama layarnya
 * (bukan crash).
 */
public class Video2DActivity extends Activity {
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    try {
      startActivity(new Intent(this, VideoMenuActivity.class));
    } catch (ActivityNotFoundException e) {
      Toast.makeText(this, "VideoMenuActivity belum ada di AndroidManifest.xml", Toast.LENGTH_LONG).show();
    } catch (Throwable e) {
      Toast.makeText(this, "Gagal membuka menu: " + e, Toast.LENGTH_LONG).show();
    }
    finish();
  }
}
