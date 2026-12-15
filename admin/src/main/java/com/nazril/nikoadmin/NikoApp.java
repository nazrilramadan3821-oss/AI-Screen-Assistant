package com.nazril.nikoadmin;

import android.app.Application;
import android.util.Log;

public class NikoApp extends Application {
    @Override
    public void onCreate() {
        super.onCreate();
        try {
            NikoJaringan.mulai(this);
        } catch (Throwable t) {
            Log.w("NikoApp", "Jalur cadangan DNS gagal dipasang", t);
        }
    }
}
