package com.nazril.asisten;

import android.app.Activity;
import android.content.ContentValues;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.view.Gravity;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.VideoView;

import java.io.File;
import java.io.FileInputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

/** Layar pembuat video animasi 2D (kartun datar). Satu baris = satu adegan. */
public class Video2DMakerActivity extends Activity {

    private File lastVideo;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);

        int pad = (int) (16 * getResources().getDisplayMetrics().density);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#070E31"));
        root.setPadding(pad, pad * 3, pad, pad);

        TextView judul = new TextView(this);
        judul.setText("Video 2D (kartun)");
        judul.setTextColor(Color.WHITE);
        judul.setTextSize(22);
        root.addView(judul);

        final EditText input = new EditText(this);
        input.setText("taman | Halo! Hari ini kita belajar dari mana listrik berasal.\n"
                + "sungai | Pertama, para insinyur mencari sungai yang alirannya deras.\n"
                + "kota | Lalu listrik dialirkan lewat kabel menuju rumah-rumah di kota.\n"
                + "malam | Sekarang lampu menyala. Energi bersih dari air!");
        input.setHint("Satu baris = satu adegan");
        input.setTextColor(Color.WHITE);
        input.setHintTextColor(Color.parseColor("#8899CC"));
        input.setMinLines(5);
        input.setMaxLines(9);
        input.setVerticalScrollBarEnabled(true);
        input.setGravity(Gravity.TOP);
        root.addView(input);

        final CheckBox suara = new CheckBox(this);
        suara.setText("Suara narasi");
        suara.setTextColor(Color.WHITE);
        suara.setChecked(true);
        root.addView(suara);

        final int[][] UKURAN = {{720, 1280}, {720, 1120}, {1280, 720}};
        final String[] NAMA = {"9:16 (vertikal)", "9:14 (vertikal)", "16:9 (horizontal)"};
        final int[] pilih = {0, 0};

        final Button btnFmt = new Button(this);
        btnFmt.setText("Ukuran: " + NAMA[0] + " - ketuk untuk ganti");
        btnFmt.setOnClickListener(x -> {
            pilih[0] = (pilih[0] + 1) % NAMA.length;
            btnFmt.setText("Ukuran: " + NAMA[pilih[0]] + " - ketuk untuk ganti");
        });
        root.addView(btnFmt);

        final Button btnSuara = new Button(this);
        btnSuara.setText("Suara: pilihan 1 - ketuk untuk ganti");
        btnSuara.setOnClickListener(x -> {
            pilih[1] = (pilih[1] + 1) % 5;
            btnSuara.setText("Suara: pilihan " + (pilih[1] + 1) + " - ketuk untuk ganti");
        });
        root.addView(btnSuara);

        final Button tombol = new Button(this);
        tombol.setText("Buat Video 2D");
        root.addView(tombol);

        final Button btnSave = new Button(this);
        btnSave.setText("Simpan ke Galeri");
        btnSave.setEnabled(false);
        root.addView(btnSave);

        final TextView status = new TextView(this);
        status.setTextColor(Color.parseColor("#AACCFF"));
        status.setText("Satu baris = satu adegan (maks. 30). Awali dengan tema lalu tanda |, "
                + "contoh: sungai | teks. Tema: taman, sungai, kota, malam, kamar. "
                + "Tanpa tema, dipilih otomatis dari isi kalimat.");
        root.addView(status);

        final VideoView video = new VideoView(this);
        root.addView(video, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));

        setContentView(root);

        btnSave.setOnClickListener(x -> {
            if (lastVideo != null) status.setText(simpanKeGaleri(lastVideo));
        });

        tombol.setOnClickListener(x -> {
            final List<String> adegan = new ArrayList<>();
            for (String baris : input.getText().toString().split("\n")) {
                String s = baris.trim();
                if (!s.isEmpty() && adegan.size() < 30) adegan.add(s);
            }
            if (adegan.isEmpty()) {
                status.setText("Tulis minimal satu baris teks.");
                return;
            }
            tombol.setEnabled(false);
            btnSave.setEnabled(false);
            status.setText("Membuat video... 0%");

            File dir = getExternalFilesDir(Environment.DIRECTORY_MOVIES);
            if (dir == null) dir = getFilesDir();
            File keluar = new File(dir, "video2d_" + System.currentTimeMillis() + ".mp4");

                    final Video2D.Settings st = new Video2D.Settings();
        st.shortSide = 720;
        final String[] ASPEK = {"9:16", "4:5", "16:9"};
        final String[] SUARA = {"auto", "pria", "wanita", "ceria", "berat"};
        st.aspect = ASPEK[pilih[0]];
        st.voice = SUARA[pilih[1]];
        final File hasil = keluar;

        new Thread(() -> {
            try {
                List<VideoScriptAi.Scene> scenes = new ArrayList<>();
                for (String baris : adegan) {
                    String tema = "hutan";
                    String teks = baris;
                    int p = baris.indexOf('|');
                    if (p > 0) {
                        tema = baris.substring(0, p).trim();
                        teks = baris.substring(p + 1).trim();
                    }
                    VideoScriptAi.Scene sc = new VideoScriptAi.Scene();
                    sc.text = teks;
                    sc.kind = "isi";
                    sc.visual = "star";
                    sc.bg = tema;
                    scenes.add(sc);
                }
                Video2D.render(getApplicationContext(), scenes, st, true, hasil,
                    (persen, pesan) -> runOnUiThread(() ->
                        status.setText("Membuat video... " + persen + "% " + pesan)));
                runOnUiThread(() -> {
                    lastVideo = hasil;
                    tombol.setEnabled(true);
                    btnSave.setEnabled(true);
                    status.setText("Selesai.\nKetuk Simpan ke Galeri.");
                    video.setVideoURI(Uri.fromFile(hasil));
                    video.setOnPreparedListener(mp -> mp.setLooping(true));
                    video.start();
                });
            } catch (Throwable e) {
                runOnUiThread(() -> {
                    tombol.setEnabled(true);
                    status.setText("Gagal: " + e);
                });
            }
        }).start();
        });
            
    }

    private String simpanKeGaleri(File src) {
        try {
            if (Build.VERSION.SDK_INT < 29) {
                return "HP lama, file ada di folder aplikasi:\n" + src.getAbsolutePath();
            }
            ContentValues cv = new ContentValues();
            cv.put(MediaStore.Video.Media.DISPLAY_NAME, src.getName());
            cv.put(MediaStore.Video.Media.MIME_TYPE, "video/mp4");
            cv.put(MediaStore.Video.Media.RELATIVE_PATH, "Movies/AI Asisten");
            cv.put(MediaStore.Video.Media.IS_PENDING, 1);
            Uri uri = getContentResolver().insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, cv);
            if (uri == null) return "Gagal membuat file di galeri";

            OutputStream os = getContentResolver().openOutputStream(uri);
            FileInputStream di = new FileInputStream(src);
            byte[] buf = new byte[65536];
            int n;
            while ((n = di.read(buf)) > 0) os.write(buf, 0, n);
            di.close();
            os.close();

            cv.clear();
            cv.put(MediaStore.Video.Media.IS_PENDING, 0);
            getContentResolver().update(uri, cv, null, null);
            return "Tersimpan di Galeri, album: AI Asisten";
        } catch (Exception e) {
            return "Gagal menyimpan: " + e.getMessage();
        }
    }
}
