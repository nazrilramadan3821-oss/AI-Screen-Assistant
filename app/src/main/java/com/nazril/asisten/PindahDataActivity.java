package com.nazril.asisten;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.webkit.ValueCallback;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONTokener;

/** Menyalin simpanan game EPICREST ke aplikasi EPICREST. Hanya untuk aplikasi dengan tanda tangan yang sama, dan pemain ditanya dulu. */
public class PindahDataActivity extends Activity {
    private WebView web;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        String pemanggil = getCallingPackage();
        if (!"com.nazril.epicrest".equals(pemanggil)
                || getPackageManager().checkSignatures(getPackageName(), pemanggil) != PackageManager.SIGNATURE_MATCH) { finish(); return; }
        new AlertDialog.Builder(this).setTitle("Salin data EPICREST?")
                .setMessage("Aplikasi EPICREST meminta salinan data mainmu.")
                .setPositiveButton("Salin", new DialogInterface.OnClickListener() { public void onClick(DialogInterface d, int w) { salin(); } })
                .setNegativeButton("Batal", new DialogInterface.OnClickListener() { public void onClick(DialogInterface d, int w) { finish(); } })
                .setOnCancelListener(new DialogInterface.OnCancelListener() { public void onCancel(DialogInterface d) { finish(); } })
                .show();
    }

    private void salin() {
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView v, String url) {
                v.evaluateJavascript("(function(){var o={},i,k;for(i=0;i<localStorage.length;i++){k=localStorage.key(i);if(/^(niko-rpg-|epicrest-|niko-ramuan)/.test(k))o[k]=localStorage.getItem(k);}return JSON.stringify(o);})()",
                        new ValueCallback<String>() { public void onReceiveValue(String hasil) { kirim(hasil); } });
            }
        });
        // asal halaman sama dengan tempat game dimainkan, jadi localStorage-nya sama
        web.loadDataWithBaseURL("https://game.niko-komunitas.invalid/", "<!doctype html><title>pindah</title>", "text/html", "utf-8", null);
    }

    private void kirim(String hasil) {
        try {
            String data = (String) new JSONTokener(hasil).nextValue();
            if (data.length() > 400000) throw new IllegalStateException("data terlalu besar");
            setResult(RESULT_OK, new Intent().putExtra("data", data));
        } catch (Exception e) {
            Toast.makeText(this, "Data gagal disalin: " + e.getMessage(), Toast.LENGTH_LONG).show();
        }
        finish();
    }

    @Override protected void onDestroy() {
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }
}
