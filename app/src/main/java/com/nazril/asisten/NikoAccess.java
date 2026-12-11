package com.nazril.asisten;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.content.Intent;
import android.graphics.Path;
import android.view.accessibility.AccessibilityEvent;

public class NikoAccess extends AccessibilityService {
    public static NikoAccess inst;

    @Override protected void onServiceConnected() { inst = this; }
    @Override public void onAccessibilityEvent(AccessibilityEvent e) {}
    @Override public void onInterrupt() {}
    @Override public boolean onUnbind(Intent i) { inst = null; return super.onUnbind(i); }

    public static volatile int kodeGagal = 0;

  public static final int KODE_PRIVASI = -99;

  public static String artiKode(int c) {
    if (c == KODE_PRIVASI) return "aplikasi ini dilindungi Mode Privasi";
    if (c == android.accessibilityservice.AccessibilityService.ERROR_TAKE_SCREENSHOT_NO_ACCESSIBILITY_ACCESS) return "izin aksesibilitas NIKO belum aktif";
    if (c == android.accessibilityservice.AccessibilityService.ERROR_TAKE_SCREENSHOT_INTERVAL_TIME_SHORT) return "jeda antar-screenshot terlalu rapat";
    if (c == android.accessibilityservice.AccessibilityService.ERROR_TAKE_SCREENSHOT_SECURE_WINDOW) return "aplikasi yang terbuka melindungi layarnya";
    if (c == android.accessibilityservice.AccessibilityService.ERROR_TAKE_SCREENSHOT_INVALID_WINDOW) return "jendela tidak valid";
    if (c == android.accessibilityservice.AccessibilityService.ERROR_TAKE_SCREENSHOT_INVALID_DISPLAY) return "layar tidak valid";
    return "galat sistem Android";
  }

  public String paketAktif() {
    try {
      android.view.accessibility.AccessibilityNodeInfo r = getRootInActiveWindow();
      String s = "";
      if (r != null) {
        if (r.getPackageName() != null) s = r.getPackageName().toString().toLowerCase();
        r.recycle();
      }
      return s;
    } catch (Exception e) { return ""; }
  }

  public boolean apakahUjian() {
    String p = paketAktif();
    String[] kunci = {"exambro", "safeexam"};
    for (String k : kunci) if (p.contains(k)) return true;
    return false;
  }

  public void ambilLayar(final java.util.function.Consumer<android.graphics.Bitmap> ok, final Runnable gagal) {
kodeGagal = 0;
if (PrivacyMode.diblokir(this, paketAktif())) { kodeGagal = KODE_PRIVASI; gagal.run(); return; }
if (android.os.Build.VERSION.SDK_INT < 30) { gagal.run(); return; }
try {
takeScreenshot(android.view.Display.DEFAULT_DISPLAY, getMainExecutor(), new AccessibilityService.TakeScreenshotCallback() {
@Override public void onSuccess(AccessibilityService.ScreenshotResult res) {
try {
android.graphics.Bitmap hw = android.graphics.Bitmap.wrapHardwareBuffer(res.getHardwareBuffer(), res.getColorSpace());
android.graphics.Bitmap b = hw.copy(android.graphics.Bitmap.Config.ARGB_8888, false);
hw.recycle(); res.getHardwareBuffer().close();
if (b == null) { gagal.run(); return; } ok.accept(b);
} catch (Exception e) { gagal.run(); }
}
@Override public void onFailure(int code) { kodeGagal = code; gagal.run(); }
});
} catch (Exception e) { gagal.run(); }
}
public void swipe(float x1, float y1, float x2, float y2, long ms) {
        Path p = new Path();
        p.moveTo(x1, y1);
        p.lineTo(x2, y2);
        dispatchGesture(new GestureDescription.Builder()
                .addStroke(new GestureDescription.StrokeDescription(p, 0, ms)).build(), null, null);
    }

    public void tap(float x, float y) {
        Path p = new Path();
        p.moveTo(x, y);
        dispatchGesture(new GestureDescription.Builder()
                .addStroke(new GestureDescription.StrokeDescription(p, 0, 60)).build(), null, null);
    }

    public void gulirNiko(boolean turun) {
        try {
            android.util.DisplayMetrics dm = getResources().getDisplayMetrics();
            float x = dm.widthPixels * 0.5f;
            float y1 = dm.heightPixels * (turun ? 0.75f : 0.30f);
            float y2 = dm.heightPixels * (turun ? 0.30f : 0.75f);
            android.graphics.Path p = new android.graphics.Path();
            p.moveTo(x, y1);
            p.lineTo(x, y2);
            dispatchGesture(new android.accessibilityservice.GestureDescription.Builder()
                .addStroke(new android.accessibilityservice.GestureDescription.StrokeDescription(p, 0, 280))
                .build(), null, null);
        } catch (Exception e) { }
    }
}
