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
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.VideoView;

import java.io.File;
import java.io.FileInputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

public class Video2DMakerActivity extends Activity {

    private File lastVideo = null;

    // ---- pilihan (urutan sama dengan indeks opt[])
    private static final String[] N_UKURAN = {"9:16 (vertikal)", "4:5 (hampir persegi)", "16:9 (horizontal)"};
    private static final String[] ASPEK = {"9:16", "4:5", "16:9"};
    private static final String[] N_SUARA = {"otomatis", "pria", "wanita", "ceria", "berat"};
    private static final String[] VOICE = {"auto", "pria", "wanita", "ceria", "berat"};
    private static final String[] N_RES = {"480p", "720p", "1080p"};
    private static final int[] RES = {480, 720, 1080};
    private static final String[] N_FPS = {"24", "30", "60"};
    private static final int[] FPSV = {24, 30, 60};
    private static final String[] KUAL = {"Low", "Medium", "High", "Ultra"};
    private static final String[] N_NYALA = {"NYALA", "MATI"};
    private static final String[] N_VOL = {"pelan", "sedang", "keras"};
    private static final float[] MVOL = {0.05f, 0.09f, 0.12f};

    // opt: 0 ukuran, 1 suara, 2 resolusi, 3 fps, 4 kualitas, 5 musik, 6 volume musik, 7 suara latar
    private final int[] opt = {0, 0, 1, 1, 1, 0, 1, 0};

    private Button pilihan(LinearLayout root, final String judul, final String[] nama, final int i) {
        final Button b = new Button(this);
        b.setText(judul + ": " + nama[opt[i]] + " - ketuk untuk ganti");
        b.setOnClickListener(x -> {
            opt[i] = (opt[i] + 1) % nama.length;
            b.setText(judul + ": " + nama[opt[i]] + " - ketuk untuk ganti");
        });
        root.addView(b);
        return b;
    }

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);

        final ScrollView sv = new ScrollView(this);
        final LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#0B1020"));
        root.setPadding(32, 32, 32, 32);
        sv.addView(root);

        final TextView judul = new TextView(this);
        judul.setText("Pembuat Video 2D");
        judul.setTextColor(Color.WHITE);
        judul.setTextSize(22);
        root.addView(judul);

        final EditText input = new EditText(this);
        input.setHint("Tulis satu baris per adegan...");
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

        pilihan(root, "Ukuran", N_UKURAN, 0);
        pilihan(root, "Suara", N_SUARA, 1);
        pilihan(root, "Resolusi", N_RES, 2);
        pilihan(root, "FPS", N_FPS, 3);
        pilihan(root, "Kualitas", KUAL, 4);
        pilihan(root, "Musik latar", N_NYALA, 5);
        pilihan(root, "Volume musik", N_VOL, 6);
        pilihan(root, "Suara latar", N_NYALA, 7);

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
        final int tinggi = (int) (320 * getResources().getDisplayMetrics().density);
        root.addView(video, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, tinggi));

        setContentView(sv);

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

            final Video2D.Settings st = new Video2D.Settings();
            st.shortSide = RES[opt[2]];
            st.fps = FPSV[opt[3]];
            st.quality = KUAL[opt[4]];
            st.aspect = ASPEK[opt[0]];
            st.voice = VOICE[opt[1]];
            st.musik = opt[5] == 0;
            st.musikVol = MVOL[opt[6]];
            st.ambience = opt[7] == 0;

            if (!Video2D.isSupported(st.w(), st.h(), st.fps)) {
                status.setText("HP tidak mendukung " + st.label() + ". Turunkan resolusi atau FPS.");
                return;
            }

            tombol.setEnabled(false);
            btnSave.setEnabled(false);
            status.setText("Membuat video... 0%");

            File dir = getExternalFilesDir(Environment.DIRECTORY_MOVIES);
            if (dir == null) dir = getFilesDir();
            final File hasil = new File(dir, "video2d_" + System.currentTimeMillis() + ".mp4");
            final boolean narasi = suara.isChecked();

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
                    Video2D.render(getApplicationContext(), scenes, st, narasi, hasil,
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
