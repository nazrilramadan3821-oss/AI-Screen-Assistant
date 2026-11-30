package com.nazril.asisten;

import android.app.Activity;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.view.Gravity;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.VideoView;

import java.io.File;
import java.util.ArrayList;
import java.util.List;

public class VideoDemoActivity extends Activity {

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);

        int pad = (int) (16 * getResources().getDisplayMetrics().density);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#070E31"));
        root.setPadding(pad, pad * 3, pad, pad);

        TextView title = new TextView(this);
        title.setText("Tes Buat Video");
        title.setTextColor(Color.WHITE);
        title.setTextSize(22);
        root.addView(title);

        final EditText input = new EditText(this);
        input.setText("Halo! Ini video buatan AI Screen Assistant\n"
                + "Tanya lewat teks, gambar, atau layar\n"
                + "Coba sekarang!");
        input.setHint("Satu baris = satu adegan");
        input.setTextColor(Color.WHITE);
        input.setHintTextColor(Color.parseColor("#8899CC"));
        input.setMinLines(4);
        input.setGravity(Gravity.TOP);
        root.addView(input);

        final Button btn = new Button(this);
        btn.setText("Buat Video");
        root.addView(btn);

        final TextView status = new TextView(this);
        status.setTextColor(Color.parseColor("#AACCFF"));
        status.setText("Satu baris = satu adegan (maks. 8)");
        root.addView(status);

        final VideoView video = new VideoView(this);
        root.addView(video, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));

        setContentView(root);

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
            status.setText("Membuat video... 0%");

            File dir = getExternalFilesDir(Environment.DIRECTORY_MOVIES);
            File out = new File(dir, "video_" + System.currentTimeMillis() + ".mp4");

            VideoMaker.make(scenes, out, new VideoMaker.Callback() {
                @Override
                public void onProgress(int percent) {
                    status.setText("Membuat video... " + percent + "%");
                }

                @Override
                public void onDone(File f) {
                    btn.setEnabled(true);
                    status.setText("Selesai. Tersimpan di:\n" + f.getAbsolutePath());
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
          }
