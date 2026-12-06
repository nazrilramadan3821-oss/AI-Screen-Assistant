package com.nazril.asisten;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.VideoView;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Date;
import java.util.Locale;
import java.util.List;

/**
 * Layar pembuat Video 2D. Pengaturan dikelompokkan dalam bagian yang bisa dibuka/ditutup,
 * dan pilihan terakhir diingat otomatis.
 */
public class Video2DMakerActivity extends Activity {

    private static final int REQ_FOTO = 77;

    private File lastVideo = null;
    private String bgPath = null;
    private TextView status;
    private ImageView pratinjauView;
    private EditText input;
    private LinearLayout daftarBox;
    private boolean sedangRender = false;
    private ProgressBar bar;
    private VideoView videoView;

    // ---- daftar pilihan (nama tampilan + nilai)
    private static final String[] N_UKURAN = {"9:16 (vertikal)", "4:5 (hampir persegi)", "16:9 (horizontal)", "1:1 (persegi)"};
    private static final String[] ASPEK = {"9:16", "4:5", "16:9", "1:1"};
    private static final String[] N_SUARA = {"otomatis", "pria", "wanita", "ceria", "berat"};
    private static final String[] VOICE = {"auto", "pria", "wanita", "ceria", "berat"};
    private static final String[] N_RES = {"480p", "720p", "1080p"};
    private static final int[] RES = {480, 720, 1080};
    private static final String[] N_FPS = {"24 fps", "30 fps", "60 fps"};
    private static final int[] FPSV = {24, 30, 60};
    private static final String[] KUAL = {"Low", "Medium", "High", "Ultra"};
    private static final String[] N_NYALA = {"NYALA", "MATI"};
    private static final String[] N_VOLM = {"pelan", "sedang", "keras"};
    private static final float[] MVOL = {0.05f, 0.09f, 0.12f};
    private static final String[] N_HOST = {"pria", "wanita", "robot"};
    private static final String[] HOST = {"pria", "wanita", "robot"};
    private static final String[] N_KOSTUM = {"otomatis", "kasual", "merah", "hijau", "kuning", "ungu", "oranye", "petani", "nelayan",
            "dokter", "koki", "guru", "pilot", "polisi", "pekerja", "pendaki", "pelukis", "penyihir", "raja", "pengusaha", "ustaz"};
    private static final String[] N_DUR = {"otomatis", "30 detik", "1 menit", "2 menit", "5 menit"};
    private static final int[] DUR = {0, 30, 60, 120, 300};
    private static final String[] N_BGMODE = {"otomatis (dari kalimat)", "satu tema", "warna polos", "foto sendiri"};

    // ---- ide cerita siap pakai (tombol "Isi contoh" bergantian) dan prompt untuk AI lain
    private static final String[] CONTOH = {
        "Pagi itu Budi berjalan ke hutan sambil membawa keranjang.\n"
            + "Ibu berkata, \"Budi, hati-hati ya di hutan.\"\n"
            + "Budi kaget karena tiba-tiba seekor kelinci melompat di depannya.\n"
            + "Budi memotret kelinci itu dengan kamera dan tertawa gembira.\n"
            + "Malam tiba, Budi lelah lalu duduk istirahat di dekat api unggun.\n"
            + "Terima kasih sudah menonton, sampai jumpa.",
        "Pagi ini Dina berangkat ke sekolah bersama ayah.\n"
            + "Guru berkata, \"Hari ini kita belajar menjaga kebersihan.\"\n"
            + "Dina bingung lalu bertanya, \"Bagaimana caranya, Bu?\"\n"
            + "Guru menjawab, \"Buang sampah pada tempatnya, Nak.\"\n"
            + "Dina semangat dan berjanji menjaga sekolahnya.\n"
            + "Terima kasih sudah menonton, sampai jumpa.",
        "Rudi adalah nelayan muda yang bermimpi menjadi juara.\n"
            + "Setiap pagi Rudi memancing di danau dengan sabar.\n"
            + "Teman-temannya bertanya, \"Kenapa kamu tidak menyerah?\"\n"
            + "Rudi tersenyum dan menjawab, \"Karena usaha tidak pernah mengkhianati hasil.\"\n"
            + "Akhirnya Rudi berhasil dan memenangkan piala kejuaraan.\n"
            + "Terima kasih sudah menonton, sampai jumpa."
    };
    private int contohKe = 0;
    private static final String PROMPT_AI =
        "Buatkan naskah video pendek berbahasa Indonesia tentang [TOPIK]. Aturan: 6 sampai 10 baris, "
        + "satu baris satu adegan, tiap baris maksimal 2 kalimat pendek. Baris pertama berisi sapaan pembuka "
        + "(misalnya: Halo semuanya...), baris terakhir berisi penutup (misalnya: Terima kasih sudah menonton, sampai jumpa). "
        + "Tulis nama tokoh utama dengan huruf kapital. Sebut tempat (hutan, sawah, pasar, pantai, gunung, sekolah, dapur, kota, danau, desa), "
        + "waktu (pagi, sore, malam), dan benda (kopi, gitar, kamera, peta, payung, kue, bola) dengan jelas di kalimat, "
        + "karena gambar dibuat otomatis dari kata-kata itu. Kalau ada tokoh lain, sebut perannya (ibu, ayah, guru, petani, dokter, teman) "
        + "dan tulis ucapannya dengan tanda kutip, contoh: Ibu berkata, \"Hati-hati ya.\" "
        + "Tunjukkan perasaan lewat kata seperti kaget, bingung, takut, lelah, sedih, gembira. "
        + "Jangan pakai nomor, tanda |, atau penjelasan tambahan. Keluarkan hanya barisnya saja.";
    private static final String[] BGMODE = {"auto", "tema", "warna", "gambar"};
    private static final String[] TEMA = {"otomatis", "hutan", "hutan_senja", "hutan_malam", "sungai", "padang", "taman", "kota", "malam", "kamar"};
    private static final String[] N_WARNA = {"biru", "hijau", "merah", "ungu", "hitam", "oranye"};
    private static final int[] WARNA = {0xFF1E3A8A, 0xFF166534, 0xFF991B1B, 0xFF5B21B6, 0xFF0B0B0B, 0xFFC2410C};
    private static final String[] N_ZOOM = {"1x", "1,5x", "2x", "3x"};
    private static final float[] ZOOM = {1f, 1.5f, 2f, 3f};
    private static final String[] N_SUBUK = {"kecil", "normal", "besar", "sangat besar"};
    private static final float[] SUBUK = {0.8f, 1f, 1.3f, 1.6f};
    private static final String[] N_SUBWARNA = {"otomatis", "putih", "kuning", "cyan"};
    private static final int[] SUBWARNA = {0, 0xFFFFFF, 0xFFEB3B, 0x00E5FF};
    private static final String[] SUBFONT = {"tebal", "normal", "serif", "mono"};
    private static final String[] N_NARVOL = {"pelan", "normal", "keras", "sangat keras"};
    private static final float[] NARVOL = {0.6f, 1f, 1.5f, 2f};
    private static final String[] N_AMBVOL = {"sangat pelan", "pelan", "sedang", "keras"};
    private static final float[] AMBVOL = {0.02f, 0.05f, 0.10f, 0.20f};
    private static final String[] LABEL = {"auto", "MATERI", "CERITA", "INFO"};
    private static final String[] N_LABEL = {"otomatis", "MATERI", "CERITA", "INFO"};

    // indeks opt[]
    private static final int O_UKURAN = 0, O_SUARA = 1, O_RES = 2, O_FPS = 3, O_KUAL = 4, O_MUSIK = 5,
            O_MUSVOL = 6, O_AMB = 7, O_HOST = 8, O_DUR = 9, O_BGMODE = 10, O_TEMA = 11, O_WARNA = 12,
            O_ZOOM = 13, O_SUBUK = 14, O_SUBWARNA = 15, O_SUBTEPI = 16, O_SUBFONT = 17, O_NARVOL = 18,
            O_AMBVOL = 19, O_LABEL = 20, O_CERITA = 21, O_KOSTUM = 22;
    private final int[] opt = {0, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 1, 0, 0, 0};

    // ============================================================ bantu UI

    private void simpanPilihan() {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < opt.length; i++) {
            if (i > 0) sb.append(',');
            sb.append(opt[i]);
        }
        getSharedPreferences("video2d", MODE_PRIVATE).edit().putString("opt", sb.toString()).apply();
    }

    private void muatPilihan() {
        try {
            String s = getSharedPreferences("video2d", MODE_PRIVATE).getString("opt", "");
            if (s != null && !s.isEmpty()) {
                String[] a = s.split(",");
                for (int i = 0; i < a.length && i < opt.length; i++) {
                    int v = Integer.parseInt(a[i].trim());
                    if (v >= 0) opt[i] = v;
                }
            }
        } catch (Throwable ignore) {
        }
        File f = new File(getFilesDir(), "latar.jpg");
        if (f.exists()) bgPath = f.getAbsolutePath();
    }

    // ---- gaya tampilan
    private static final int C_BG = 0xFF0A0E2A, C_KARTU = 0xFF141B4D, C_TEKS = 0xFFE2E8F0,
            C_REDUP = 0xFF9FB4FF, C_AKSEN = 0xFF6C5CFF, C_HIJAU = 0xFF10B981, C_CHIP = 0xFF1A2150;

    private int dp(int v) {
        return (int) (v * getResources().getDisplayMetrics().density + 0.5f);
    }

    private GradientDrawable kotak(int warna, int radiusDp, int tepiWarna, int tepiDp) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(warna);
        g.setCornerRadius(dp(radiusDp));
        if (tepiDp > 0) g.setStroke(dp(tepiDp), tepiWarna);
        return g;
    }

    private void aktif(View v, boolean on) {
        v.setEnabled(on);
        v.setAlpha(on ? 1f : 0.4f);
    }

    private Button aksi(String teks, int warna) {
        Button b = new Button(this);
        b.setText(teks);
        b.setAllCaps(false);
        b.setTextColor(Color.WHITE);
        b.setTextSize(16);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setBackground(kotak(warna, 14, 0, 0));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(52));
        lp.topMargin = dp(10);
        b.setLayoutParams(lp);
        return b;
    }

    private LinearLayout kartu(LinearLayout root) {
        LinearLayout k = new LinearLayout(this);
        k.setOrientation(LinearLayout.VERTICAL);
        k.setBackground(kotak(C_KARTU, 16, 0, 0));
        k.setPadding(dp(14), dp(12), dp(14), dp(12));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(12);
        k.setLayoutParams(lp);
        root.addView(k);
        return k;
    }

    private TextView teks(String t, int warna, int ukuran, boolean tebal) {
        TextView v = new TextView(this);
        v.setText(t);
        v.setTextColor(warna);
        v.setTextSize(ukuran);
        if (tebal) v.setTypeface(Typeface.DEFAULT_BOLD);
        return v;
    }

    /** Judul + deretan pilihan (chip). Chip terpilih berwarna ungu, seperti layar Video 3D. */
    private void pilihan(LinearLayout wadah, final String judul, final String[] nama, final int i) {
        if (opt[i] >= nama.length) opt[i] = 0;
        TextView t = teks(judul, Color.WHITE, 16, true);
        LinearLayout.LayoutParams lpT = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lpT.topMargin = dp(22);
        lpT.bottomMargin = dp(10);
        wadah.addView(t, lpT);

        android.widget.HorizontalScrollView hs = new android.widget.HorizontalScrollView(this);
        hs.setHorizontalScrollBarEnabled(false);
        final LinearLayout baris = new LinearLayout(this);
        baris.setOrientation(LinearLayout.HORIZONTAL);
        hs.addView(baris);
        final TextView[] chip = new TextView[nama.length];
        for (int k = 0; k < nama.length; k++) {
            final int kk = k;
            TextView c = teks(nama[k], Color.WHITE, 14, true);
            c.setGravity(Gravity.CENTER);
            c.setPadding(dp(18), dp(16), dp(18), dp(16));
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            lp.rightMargin = dp(8);
            c.setOnClickListener(x -> {
                opt[i] = kk;
                for (int m = 0; m < chip.length; m++) gayaChip(chip[m], m == opt[i]);
                simpanPilihan();
            });
            chip[k] = c;
            baris.addView(c, lp);
        }
        for (int m = 0; m < chip.length; m++) gayaChip(chip[m], m == opt[i]);
        wadah.addView(hs);
    }

    private void gayaChip(TextView c, boolean pilih) {
        c.setBackground(kotak(pilih ? C_AKSEN : C_CHIP, 6, 0, 0));
        c.setTextColor(pilih ? Color.WHITE : 0xFFB8C2E8);
    }

    /** Tidak ada lagi bagian lipat: semua pengaturan tampil berurutan. */
    private LinearLayout bagian(LinearLayout root, final String judul) {
        return root;
    }

    private Video2D.Settings bangun() {
        Video2D.Settings st = new Video2D.Settings();
        st.shortSide = RES[Math.min(opt[O_RES], RES.length - 1)];
        st.fps = FPSV[Math.min(opt[O_FPS], FPSV.length - 1)];
        st.quality = KUAL[Math.min(opt[O_KUAL], KUAL.length - 1)];
        st.aspect = ASPEK[Math.min(opt[O_UKURAN], ASPEK.length - 1)];
        st.voice = VOICE[Math.min(opt[O_SUARA], VOICE.length - 1)];
        st.host = HOST[Math.min(opt[O_HOST], HOST.length - 1)];
        st.durSec = DUR[Math.min(opt[O_DUR], DUR.length - 1)];
        st.musik = opt[O_MUSIK] == 0;
        st.musikVol = MVOL[Math.min(opt[O_MUSVOL], MVOL.length - 1)];
        st.ambience = opt[O_AMB] == 0;
        st.ambVol = AMBVOL[Math.min(opt[O_AMBVOL], AMBVOL.length - 1)];
        st.narVol = NARVOL[Math.min(opt[O_NARVOL], NARVOL.length - 1)];
        st.bgMode = BGMODE[Math.min(opt[O_BGMODE], BGMODE.length - 1)];
        st.bgTema = TEMA[Math.min(opt[O_TEMA], TEMA.length - 1)];
        st.bgWarna = WARNA[Math.min(opt[O_WARNA], WARNA.length - 1)];
        st.bgPath = bgPath;
        st.bgZoom = ZOOM[Math.min(opt[O_ZOOM], ZOOM.length - 1)];
        st.subUkuran = SUBUK[Math.min(opt[O_SUBUK], SUBUK.length - 1)];
        st.subWarna = SUBWARNA[Math.min(opt[O_SUBWARNA], SUBWARNA.length - 1)];
        st.subTepi = opt[O_SUBTEPI] == 0;
        st.subFont = SUBFONT[Math.min(opt[O_SUBFONT], SUBFONT.length - 1)];
        st.labelIsi = LABEL[Math.min(opt[O_LABEL], LABEL.length - 1)];
        String ko = N_KOSTUM[Math.min(opt[O_KOSTUM], N_KOSTUM.length - 1)];
        st.kostum = "otomatis".equals(ko) ? "auto" : ko;
        return st;
    }

    private Bitmap muatLatarKecil() {
        try {
            if (bgPath == null) return null;
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inSampleSize = 4;
            return BitmapFactory.decodeFile(bgPath, o);
        } catch (Throwable e) {
            return null;
        }
    }

    // ============================================================ layar

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        muatPilihan();

        final ScrollView sv = new ScrollView(this);
        sv.setBackgroundColor(C_BG);
        final LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(C_BG);
        root.setPadding(dp(16), dp(20), dp(16), dp(28));
        sv.addView(root);

        LinearLayout kepala = new LinearLayout(this);
        kepala.setOrientation(LinearLayout.HORIZONTAL);
        kepala.setGravity(Gravity.CENTER_VERTICAL);
        kepala.addView(teks("Pembuat Video 2D", Color.WHITE, 26, true),
                new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        final TextView btnKeluar = teks("Keluar", Color.WHITE, 14, true);
        btnKeluar.setGravity(Gravity.CENTER);
        btnKeluar.setPadding(dp(16), dp(10), dp(16), dp(10));
        btnKeluar.setBackground(kotak(0xFFB91C1C, 8, 0, 0));
        btnKeluar.setOnClickListener(x -> keluar());
        kepala.addView(btnKeluar);
        root.addView(kepala);
        root.addView(teks("Tulis cerita, atur gaya, jadi video.", C_REDUP, 14, false));

        // ---- kartu: cerita
        LinearLayout kCerita = kartu(root);
        kCerita.addView(teks("Cerita", Color.WHITE, 16, true));
        input = new EditText(this);
        input.setHint("Satu baris = satu adegan. Contoh:\nsungai | Budi berjalan ke sungai.");
        input.setTextColor(Color.WHITE);
        input.setHintTextColor(C_REDUP);
        input.setTextSize(15);
        input.setMinLines(6);
        input.setMaxLines(10);
        input.setVerticalScrollBarEnabled(true);
        input.setGravity(Gravity.TOP);
        input.setBackground(kotak(C_BG, 12, 0xFF334155, 1));
        input.setPadding(dp(12), dp(10), dp(12), dp(10));
        LinearLayout.LayoutParams lpIn = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lpIn.topMargin = dp(8);
        kCerita.addView(input, lpIn);

        final TextView hitung = teks("0 adegan", C_REDUP, 13, false);
        hitung.setPadding(0, dp(6), 0, 0);
        kCerita.addView(hitung);
        input.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void onTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void afterTextChanged(Editable e) {
                int n = 0;
                for (String t : e.toString().split("\n")) if (!t.trim().isEmpty()) n++;
                hitung.setText(Math.min(n, 30) + " adegan" + (n > 30 ? " (maks. 30, sisanya diabaikan)" : ""));
                getSharedPreferences("video2d", MODE_PRIVATE).edit().putString("draf", e.toString()).apply();   // draf tersimpan otomatis
            }
        });
        input.setText(getSharedPreferences("video2d", MODE_PRIVATE).getString("draf", ""));

        final LinearLayout barisTeks = new LinearLayout(this);
        barisTeks.setOrientation(LinearLayout.HORIZONTAL);
        final Button btnContoh = aksi("Isi contoh", 0xFF334155);
        btnContoh.setOnClickListener(x -> {
            input.setText(CONTOH[contohKe % CONTOH.length]);
            contohKe++;
        });
        final Button btnBersih = aksi("Hapus teks", 0xFF334155);
        btnBersih.setOnClickListener(x -> input.setText(""));
        LinearLayout.LayoutParams lpA = new LinearLayout.LayoutParams(0, dp(46), 1f);
        lpA.rightMargin = dp(6);
        LinearLayout.LayoutParams lpB = new LinearLayout.LayoutParams(0, dp(46), 1f);
        lpB.leftMargin = dp(6);
        barisTeks.addView(btnContoh, lpA);
        barisTeks.addView(btnBersih, lpB);
        kCerita.addView(barisTeks);

        final Button btnPrompt = aksi("Salin prompt untuk AI (ChatGPT/Claude)", 0xFF334155);
        btnPrompt.setOnClickListener(x -> {
            try {
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                cm.setPrimaryClip(ClipData.newPlainText("prompt", PROMPT_AI));
                status.setText("Prompt tersalin. Tempel ke ChatGPT/Claude, ganti [TOPIK], lalu tempel hasilnya di kolom Cerita.");
            } catch (Throwable e) {
                status.setText("Gagal menyalin prompt: " + e);
            }
        });
        kCerita.addView(btnPrompt);

        final CheckBox suara = new CheckBox(this);
        suara.setText("Suara narasi");
        suara.setTextColor(C_TEKS);
        suara.setChecked(true);
        kCerita.addView(suara);

        // ---- bagian pengaturan
        LinearLayout bVideo = bagian(root, "Video: ukuran, resolusi, durasi");
        pilihan(bVideo, "Ukuran", N_UKURAN, O_UKURAN);
        pilihan(bVideo, "Resolusi", N_RES, O_RES);
        pilihan(bVideo, "FPS", N_FPS, O_FPS);
        pilihan(bVideo, "Kualitas", KUAL, O_KUAL);
        pilihan(bVideo, "Durasi minimal", N_DUR, O_DUR);
        pilihan(bVideo, "Mode cerita (tokoh berjalan)", N_NYALA, O_CERITA);

        LinearLayout bSuara = bagian(root, "Suara: narator, musik, suara latar");
        pilihan(bSuara, "Pembawa cerita", N_HOST, O_HOST);
        pilihan(bSuara, "Kostum tokoh", N_KOSTUM, O_KOSTUM);
        pilihan(bSuara, "Suara narator", N_SUARA, O_SUARA);
        pilihan(bSuara, "Volume narasi", N_NARVOL, O_NARVOL);
        pilihan(bSuara, "Musik latar", N_NYALA, O_MUSIK);
        pilihan(bSuara, "Volume musik", N_VOLM, O_MUSVOL);
        pilihan(bSuara, "Suara latar", N_NYALA, O_AMB);
        pilihan(bSuara, "Volume suara latar", N_AMBVOL, O_AMBVOL);

        LinearLayout bLatar = bagian(root, "Latar belakang");
        pilihan(bLatar, "Mode latar", N_BGMODE, O_BGMODE);
        pilihan(bLatar, "Tema", TEMA, O_TEMA);
        pilihan(bLatar, "Warna polos", N_WARNA, O_WARNA);
        pilihan(bLatar, "Zoom foto", N_ZOOM, O_ZOOM);
        final Button btnFoto = aksi("Pilih foto latar", 0xFF334155);
        btnFoto.setOnClickListener(x -> {
            try {
                Intent it = new Intent(Intent.ACTION_GET_CONTENT);
                it.setType("image/*");
                startActivityForResult(Intent.createChooser(it, "Pilih foto latar"), REQ_FOTO);
            } catch (Throwable e) {
                status.setText("Tidak bisa membuka pilihan foto: " + e);
            }
        });
        bLatar.addView(btnFoto);

        LinearLayout bSub = bagian(root, "Subtitle dan label");
        pilihan(bSub, "Ukuran teks", N_SUBUK, O_SUBUK);
        pilihan(bSub, "Warna teks", N_SUBWARNA, O_SUBWARNA);
        pilihan(bSub, "Garis tepi teks", N_NYALA, O_SUBTEPI);
        pilihan(bSub, "Font", SUBFONT, O_SUBFONT);
        pilihan(bSub, "Label adegan", N_LABEL, O_LABEL);

        // ---- aksi
        final Button btnPrat = aksi("Pratinjau tampilan", 0xFF334155);
        root.addView(btnPrat);
        pratinjauView = new ImageView(this);
        pratinjauView.setScaleType(ImageView.ScaleType.FIT_CENTER);
        pratinjauView.setVisibility(View.GONE);
        LinearLayout.LayoutParams lpP = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(260));
        lpP.topMargin = dp(10);
        root.addView(pratinjauView, lpP);

        final Button tombol = aksi("Buat Video 2D", C_AKSEN);
        root.addView(tombol);
        final Button btnSave = aksi("Simpan ke Galeri", C_HIJAU);
        aktif(btnSave, false);
        root.addView(btnSave);

        // ---- status dan kemajuan
        LinearLayout kStatus = kartu(root);
        bar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        bar.setMax(100);
        bar.setProgress(0);
        bar.setVisibility(View.GONE);
        kStatus.addView(bar);
        status = teks("Satu baris = satu adegan (maks. 30). Latar, benda, tokoh, dan ekspresi dipilih otomatis dari isi kalimat. "
                + "Tulis ucapan tokoh dengan tanda kutip supaya kamera mendekat dan namanya muncul. "
                + "Mau tema tetap? Awali baris dengan tema lalu tanda |, contoh: sungai | teks.", 0xFFBFDBFE, 14, false);
        kStatus.addView(status);

        final VideoView video = new VideoView(this);
        videoView = video;
        video.setVisibility(View.GONE);
        LinearLayout.LayoutParams lpV = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(360));
        lpV.topMargin = dp(12);
        root.addView(video, lpV);

        // ---- daftar video yang sudah dibuat (untuk diunduh nanti)
        LinearLayout kDaftar = kartu(root);
        kDaftar.addView(teks("Video saya", Color.WHITE, 16, true));
        kDaftar.addView(teks("Video yang dibuat tersimpan di sini. Ketuk Unduh untuk memindahkan ke Galeri.",
                C_REDUP, 13, false));
        daftarBox = new LinearLayout(this);
        daftarBox.setOrientation(LinearLayout.VERTICAL);
        kDaftar.addView(daftarBox);

        setContentView(sv);
        refreshDaftar();

        btnPrat.setOnClickListener(x -> {
            final Video2D.Settings st = bangun();
            status.setText("Membuat pratinjau...");
            new Thread(() -> {
                try {
                    Bitmap latar = "gambar".equals(st.bgMode) ? muatLatarKecil() : null;
                    final Bitmap bmp = Video2D.pratinjau(st, latar, 360);
                    runOnUiThread(() -> {
                        pratinjauView.setImageBitmap(bmp);
                        pratinjauView.setVisibility(View.VISIBLE);
                        status.setText("Pratinjau: " + st.label());
                    });
                } catch (Throwable e) {
                    runOnUiThread(() -> status.setText("Pratinjau gagal: " + e));
                }
            }).start();
        });

        btnSave.setOnClickListener(x -> {
            if (lastVideo != null) unduh(lastVideo);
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

            final Video2D.Settings st = bangun();
            if ("gambar".equals(st.bgMode) && bgPath == null) {
                status.setText("Mode foto sendiri dipilih, tapi foto belum dipilih. Buka bagian Latar belakang.");
                return;
            }
            if (!Video2D.isSupported(st.w(), st.h(), st.fps)) {
                status.setText("HP tidak mendukung " + st.label() + ". Turunkan resolusi atau FPS.");
                return;
            }

            sedangRender = true;
            aktif(tombol, false);
            aktif(btnSave, false);
            bar.setProgress(0);
            bar.setVisibility(View.VISIBLE);
            status.setText("Membuat video (" + st.label() + ")... 0%\nJangan tutup aplikasi.");
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

            File dir = getExternalFilesDir(Environment.DIRECTORY_MOVIES);
            if (dir == null) dir = getFilesDir();
            final File hasil = new File(dir, "video2d_" + System.currentTimeMillis() + ".mp4");
            final boolean narasi = suara.isChecked();
            final boolean cerita = opt[O_CERITA] == 0;
            final long t0 = System.currentTimeMillis();

            new Thread(() -> {
                try {
                    // mode cerita: satu latar untuk semua adegan (tidak berpindah-pindah),
                    // adegan pertama = pembuka, terakhir = penutup (tokoh melambai pamit)
                    String temaTetap = null;
                    if (cerita) {
                        String dasar = TEMA[Math.min(opt[O_TEMA], TEMA.length - 1)];
                        temaTetap = "otomatis".equals(dasar) ? null : dasar;   // otomatis: latar mengikuti isi kalimat
                        for (String baris : adegan) {
                            int q = baris.indexOf('|');
                            if (q > 0) { temaTetap = baris.substring(0, q).trim(); break; }
                        }
                        if ("auto".equals(st.bgMode) && temaTetap != null) {
                            st.bgMode = "tema";
                            st.bgTema = temaTetap;
                        }
                    }
                    List<VideoScriptAi.Scene> scenes = new ArrayList<>();
                    int urut = 0;
                    for (String baris : adegan) {
                        String tema = "hutan";
                        String teks = baris;
                        int p = baris.indexOf('|');
                        if (p > 0) {
                            tema = baris.substring(0, p).trim();
                            teks = baris.substring(p + 1).trim();
                        }
                        if (temaTetap != null) tema = temaTetap;
                        VideoScriptAi.Scene sc = new VideoScriptAi.Scene();
                        sc.text = teks;
                        sc.kind = "isi";
                        if (cerita && adegan.size() > 1) {
                            if (urut == 0) sc.kind = "pembuka";
                            else if (urut == adegan.size() - 1) sc.kind = "penutup";
                        }
                        sc.visual = "star";
                        sc.bg = tema;
                        scenes.add(sc);
                        urut++;
                    }
                    Video2D.render(getApplicationContext(), scenes, st, narasi, hasil,
                            (persen, pesan) -> runOnUiThread(() -> {
                                bar.setProgress(persen);
                                status.setText("Membuat video... " + persen + "% " + pesan);
                            }));
                    final long detik = (System.currentTimeMillis() - t0) / 1000;
                    final long ukuranKb = hasil.length() / 1024;
                    runOnUiThread(() -> {
                        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                        sedangRender = false;
                        lastVideo = hasil;
                        refreshDaftar();
                        bar.setProgress(100);
                        aktif(tombol, true);
                        aktif(btnSave, true);
                        video.setVisibility(View.VISIBLE);
                        status.setText("Selesai dalam " + detik + " detik, ukuran " + ukuranKb
                                + " KB.\nKetuk Simpan ke Galeri.");
                        video.setVideoURI(Uri.fromFile(hasil));
                        video.setOnPreparedListener(mp -> mp.setLooping(true));
                        video.start();
                    });
                } catch (Throwable e) {
                    runOnUiThread(() -> {
                        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                        bar.setVisibility(View.GONE);
                        sedangRender = false;
                        aktif(tombol, true);
                        status.setText("Gagal: " + e);
                    });
                }
            }).start();
        });
    }

    // ============================================================ foto latar

    // ============================================================ daftar video, unduh, keluar

    private File folderVideo() {
        File dir = getExternalFilesDir(Environment.DIRECTORY_MOVIES);
        return dir == null ? getFilesDir() : dir;
    }

    /** Simpan ke Galeri; kalau berhasil, kolom cerita dikosongkan. */
    private void unduh(File f) {
        String hasil = simpanKeGaleri(f);
        status.setText(hasil);
        if (hasil.startsWith("Tersimpan") && input != null) input.setText("");
    }

    private void refreshDaftar() {
        if (daftarBox == null) return;
        daftarBox.removeAllViews();
        File[] semua = folderVideo().listFiles();
        List<File> ada = new ArrayList<>();
        if (semua != null) {
            for (File f : semua) {
                if (f.getName().startsWith("video2d_") && f.getName().endsWith(".mp4")) ada.add(f);
            }
        }
        if (ada.isEmpty()) {
            TextView kosong = teks("Belum ada video.", C_REDUP, 14, false);
            kosong.setPadding(0, dp(10), 0, 0);
            daftarBox.addView(kosong);
            return;
        }
        Collections.sort(ada, (a, b) -> Long.compare(b.lastModified(), a.lastModified()));
        SimpleDateFormat fmt = new SimpleDateFormat("dd MMM yyyy HH:mm", new Locale("id", "ID"));
        for (final File f : ada) {
            LinearLayout baris = new LinearLayout(this);
            baris.setOrientation(LinearLayout.VERTICAL);
            baris.setBackground(kotak(C_CHIP, 10, 0, 0));
            baris.setPadding(dp(12), dp(10), dp(12), dp(10));
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            lp.topMargin = dp(10);
            baris.setLayoutParams(lp);

            long mb10 = f.length() * 10 / (1024 * 1024);
            baris.addView(teks(fmt.format(new Date(f.lastModified())) + "  |  "
                    + (mb10 / 10) + "," + (mb10 % 10) + " MB", Color.WHITE, 14, true));

            LinearLayout tb = new LinearLayout(this);
            tb.setOrientation(LinearLayout.HORIZONTAL);
            tb.setPadding(0, dp(8), 0, 0);
            tb.addView(kecil("Putar", C_AKSEN, x -> {
                videoView.setVisibility(View.VISIBLE);
                videoView.setVideoURI(Uri.fromFile(f));
                videoView.setOnPreparedListener(mp -> mp.setLooping(true));
                videoView.start();
            }));
            tb.addView(kecil("Unduh", C_HIJAU, x -> unduh(f)));
            tb.addView(kecil("Hapus", 0xFFB91C1C, x -> {
                if (f.delete()) {
                    if (f.equals(lastVideo)) lastVideo = null;
                    refreshDaftar();
                    status.setText("Video dihapus.");
                } else {
                    status.setText("Gagal menghapus video.");
                }
            }));
            baris.addView(tb);
            daftarBox.addView(baris);
        }
    }

    private TextView kecil(String t, int warna, View.OnClickListener aksi) {
        TextView b = teks(t, Color.WHITE, 14, true);
        b.setGravity(Gravity.CENTER);
        b.setPadding(dp(16), dp(10), dp(16), dp(10));
        b.setBackground(kotak(warna, 8, 0, 0));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        lp.rightMargin = dp(8);
        b.setLayoutParams(lp);
        b.setOnClickListener(aksi);
        return b;
    }

    /** Menu keluar: kosongkan kolom cerita lalu tutup layar. */
    private void keluar() {
        if (sedangRender) {
            status.setText("Video masih dibuat. Tunggu sampai selesai, baru keluar.");
            return;
        }
        if (input != null) input.setText("");
        finish();
    }

    @Override
    public void onBackPressed() {
        if (sedangRender) {
            status.setText("Video masih dibuat. Tunggu sampai selesai, baru keluar.");
            return;
        }
        if (input != null) input.setText("");
        super.onBackPressed();
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req != REQ_FOTO || res != RESULT_OK || data == null || data.getData() == null) return;
        try {
            File tujuan = new File(getFilesDir(), "latar.jpg");
            InputStream in = getContentResolver().openInputStream(data.getData());
            FileOutputStream out = new FileOutputStream(tujuan);
            byte[] buf = new byte[65536];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            in.close();
            out.close();
            bgPath = tujuan.getAbsolutePath();
            opt[O_BGMODE] = 3;
            simpanPilihan();
            status.setText("Foto latar tersimpan. Mode latar diubah ke foto sendiri.");
        } catch (Throwable e) {
            status.setText("Gagal membaca foto: " + e);
        }
    }

    // ============================================================ simpan ke galeri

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
