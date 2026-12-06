import re, os, shutil
B = "app/src/main"
P = B + "/java/com/nazril/asisten"

svc = P + "/FloatingService.java"
if not os.path.exists(svc):
    open(svc, "w").write('''package com.nazril.asisten;

import android.app.Service;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.os.IBinder;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.TextView;
import android.widget.Toast;

public class FloatingService extends Service {
    private WindowManager windowManager;
    private View floatingView;

    @Override
    public void onCreate() {
        super.onCreate();
        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);

        TextView bubble = new TextView(this);
        bubble.setText("AI");
        bubble.setTextColor(Color.WHITE);
        bubble.setTextSize(16);
        bubble.setGravity(Gravity.CENTER);
        bubble.setBackgroundColor(Color.rgb(35, 105, 240));
        bubble.setElevation(12);
        floatingView = bubble;

        WindowManager.LayoutParams params = new WindowManager.LayoutParams(
                120, 120,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
                PixelFormat.TRANSLUCENT);
        params.gravity = Gravity.TOP | Gravity.START;
        params.x = 20;
        params.y = 250;

        bubble.setOnClickListener(v -> Toast.makeText(this,
                "AI Screen Assistant aktif", Toast.LENGTH_SHORT).show());

        try {
            windowManager.addView(floatingView, params);
        } catch (Exception e) {
            stopSelf();
        }
    }

    @Override
    public void onDestroy() {
        if (floatingView != null && windowManager != null) {
            windowManager.removeView(floatingView);
            floatingView = null;
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
''')
    print("FloatingService.java dibuat")

mf = B + "/AndroidManifest.xml"
t = open(mf).read()
if ".FloatingService" not in t:
    t = t.replace("</application>", '    <service android:name=".FloatingService" android:exported="false" />\n</application>', 1)
    open(mf, "w").write(t)
    print("manifest: service ditambah")

ma = P + "/MainActivity.java"
t = open(ma).read()
if "enableFloatingAssistant" in t:
    print("MainActivity: sudah ada, dilewati")
else:
    shutil.copy(ma, "/tmp/MainActivity.java.bak")
    m = '''
    private static final int OVERLAY_PERMISSION_CODE = 1001;

    private void enableFloatingAssistant() {
        if (!android.provider.Settings.canDrawOverlays(this)) {
            Intent intent = new Intent(
                    android.provider.Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    android.net.Uri.parse("package:" + getPackageName()));
            startActivityForResult(intent, OVERLAY_PERMISSION_CODE);
            return;
        }
        startService(new Intent(this, FloatingService.class));
    }
'''
    if "onActivityResult" not in t:
        m += '''
    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == OVERLAY_PERMISSION_CODE
                && android.provider.Settings.canDrawOverlays(this)) {
            enableFloatingAssistant();
        }
    }
'''
    else:
        print("PERINGATAN: MainActivity sudah punya onActivityResult, tidak ditambah")
    i = t.rstrip().rfind("}")
    t = t[:i] + m + "}\n"
    t = re.sub(r"(super\.onCreate\([^)]*\);)", r"\1\n        enableFloatingAssistant(); // FLOATING_TEST", t, count=1)
    if "import android.content.Intent;" not in t:
        t = re.sub(r"(package [^;]+;)", r"\1\nimport android.content.Intent;", t, count=1)
    open(ma, "w").write(t)
    print("MainActivity: selesai")
