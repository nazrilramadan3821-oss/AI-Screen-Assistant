package com.nazril.asisten;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.widget.Toast;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/** Ikon "EPICREST" di layar HP: merakit game dari aset aplikasi lalu langsung membukanya. */
public class EpicrestActivity extends Activity {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        try {
            String html = aset("niko-game3d/index.html");
            // script luar diganti isinya; three.js tetap lewat tag aslinya (disajikan MainkanGameActivity dari aset)
            for (String n : new String[]{"game-config.js", "naga-ss.js", "ui-epicrest.js", "niko-rpg.js"}) {
                String js = aset(n.equals("game-config.js") ? "epicrest-config.js" : "niko-game3d/" + n);
                html = html.replace("<script src=\"" + n + "\"></script>", "<script>" + js.replace("</script", "<\\/script") + "</script>");
            }
            String nama = "main-epicrest.html";
            try (FileOutputStream f = new FileOutputStream(new File(getCacheDir(), nama))) { f.write(html.getBytes(StandardCharsets.UTF_8)); }
            startActivity(new Intent(this, MainkanGameActivity.class)
                    .putExtra(MainkanGameActivity.EXTRA_BERKAS, nama)
                    .putExtra(MainkanGameActivity.EXTRA_JUDUL, "EPICREST")
                    .putExtra(MainkanGameActivity.EXTRA_POLOS, true));
        } catch (IOException e) {
            Toast.makeText(this, "EPICREST gagal dibuka: " + e.getMessage(), Toast.LENGTH_LONG).show();
        }
        finish();
    }

    private String aset(String jalur) throws IOException {
        try (InputStream in = getAssets().open(jalur)) {
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] buf = new byte[65536];
            int n;
            while ((n = in.read(buf)) > 0) o.write(buf, 0, n);
            return new String(o.toByteArray(), StandardCharsets.UTF_8);
        }
    }
}
