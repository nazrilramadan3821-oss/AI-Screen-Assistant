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

public class VideoDemoActivity extends Activity {

    private File lastVideo;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);

        int pad = (int) (16 * getResources().getDisplayMetrics().density);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#070E31"));
        root.setPadding(pad, pad * 3, pad, pad);

        TextView title = new TextView(this);
        title.setText("Tes Buat Video v2");
        title.setTextColor(Color.WHITE);
        title.setTextSize(22);
        root.addView(title);

        final EditText input = new EditText(this);
        input.setText("Halo! Kenalan dengan AI Screen Assistant\n"
                + "Aku robot yang bisa menjawab pertanyaan dari layar HP kamu\n"
                + "Caranya mudah, tanya lewat teks, gambar, atau layar\n"
                + "Contoh: foto soal PR, lalu aku jelaskan jawabannya\n"
                + "Contoh: buka artikel panjang, aku ringkaskan isinya\n"
                + "Yuk coba sekarang!");
        input.setHint("Satu baris = satu adegan");
        input.setTextColor(Color.WHITE);
        input.setHintTextColor(Color.parseColor("#8899CC"));
        input.setMinLines(4);
        input.setMaxLines(7);
        input.setVerticalScrollBarEnabled(true);
        input.setGravity(Gravity.TOP);
        root.addView(input);

        final CheckBox voice = new CheckBox(this);
        voice.setText("Suara narasi");
        voice.setTextColor(Color.WHITE);
        voice.setChecked(true);
        root.addView(voice);

        final Button btn = new Button(this);
        btn.setText("Buat Video");
        root.addView(btn);

        final Button btnSave = new Button(this);
        btnSave.setText("Simpan ke Galeri");
        btnSave.setEnabled(false);
        root.addView(btnSave);
                android.widget.Button btn2d = new android.widget.Button(this);
        btn2d.setText("Video 2D (kartun)");
        btn2d.setOnClickListener(v2d -> startActivity(new android.content.Intent(this, Video2DActivity.class)));
        root.addView(btn2d);

        final TextView status = new TextView(this);
        status.setTextColor(Color.parseColor("#AACCFF"));
        status.setText("Baris 1 = pembuka. Baris diawali \"Contoh\" = contoh. Baris terakhir = penutup. Maks. 8 baris.");
        root.addView(status);

        final VideoView video = new VideoView(this);
        root.addView(video, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));

        setContentView(root);

        btnSave.setOnClickListener(x -> {
            if (lastVideo != null) status.setText(simpanKeGaleri(lastVideo));
        });

        btn.setOnClickListener(x -> {
            final List<String> scenes = new ArrayList<>();
            for (String s : input.getText().toString().split("\n")) {
                s = s.trim();
                if (!s.isEmpty() && scenes.size() < 8) scenes.add(s);
            }
            if (scenes.isEmpty()) {
                status.setText("Tulis minimal satu baris teks.");
                return;
            }
            btn.setEnabled(false);
            btnSave.setEnabled(false);
            status.setText("Membuat video... 0%");

            File dir = getExternalFilesDir(Environment.DIRECTORY_MOVIES);
            File out = new File(dir, "video_" + System.currentTimeMillis() + ".mp4");

            VideoMaker.make(getApplicationContext(), scenes, voice.isChecked(), out, new VideoMaker.Callback() {
                @Override
                public void onProgress(int percent) {
                    status.setText("Membuat video... " + percent + "%");
                }

                @Override
                public void onDone(File f, String note) {
                    lastVideo = f;
                    btn.setEnabled(true);
                    btnSave.setEnabled(true);
                    status.setText("Selesai. " + note + "\nKetuk Simpan ke Galeri untuk menyimpan.");
                    video.setVideoURI(Uri.fromFile(f));
                    video.setOnPreparedListener(mp -> mp.setLooping(true));
                    video.start();
                }

                @Override
                public void onError(String message) {
                    btn.setEnabled(true);
                    status.setText("Gagal: " + message);
                }
            });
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
            FileInputStream in = new FileInputStream(src);
            byte[] buf = new byte[65536];
            int n;
            while ((n = in.read(buf)) > 0) os.write(buf, 0, n);
            in.close();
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
