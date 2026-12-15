package com.nazril.asisten;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

/** Pintu lama menu video: sekarang semua jenis video ada di satu layar, Studio Video. */
public class VideoMenuActivity extends Activity {
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    startActivity(new Intent(this, VideoStudioActivity.class));
    finish();
  }
}
