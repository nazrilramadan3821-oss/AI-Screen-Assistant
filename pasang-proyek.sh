#!/usr/bin/env bash
# Memasang: pratinjau kode web (jendela mengambang), preset Mode Programmer, dan impor proyek (ZIP/berkas).
# Semua kode ada di dalam skrip ini. Skrip MENIMPA FloatingWindowService.java, FloatingBridge.java,
# dan niko-zip.js dengan versi baru (versi lama adalah buatan sebelumnya, bukan milikmu).
# Pemakaian:  bash pasang-proyek.sh <folder-repo>      (contoh: bash pasang-proyek.sh .)
set -e
REPO="${1:-.}"
[ -d "$REPO" ] || { echo "Folder repo tidak ditemukan: $REPO"; exit 1; }
command -v python3 >/dev/null 2>&1 || { echo "Butuh python3."; exit 1; }

cari() {
  find "$REPO" \( -name .git -o -name build -o -name 'backup*' -o -name '.gradle' \) -prune -o \
       -path "$1" -type f -print | head -n1
}
MAIN="$(cari '*/src/main/java/*/MainActivity.java')"
INDEX="$(cari '*/src/main/assets/index.html')"
MANIFEST="$(cari '*/src/main/AndroidManifest.xml')"
[ -n "$MAIN" ]     || { echo "MainActivity.java (di src/main/java) tidak ditemukan di $REPO"; exit 1; }
[ -n "$INDEX" ]    || { echo "assets/index.html (di src/main/assets) tidak ditemukan"; exit 1; }
[ -n "$MANIFEST" ] || { echo "AndroidManifest.xml (di src/main) tidak ditemukan"; exit 1; }
JAVADIR="$(dirname "$MAIN")"; ASSETDIR="$(dirname "$INDEX")"
echo "MainActivity : $MAIN"
echo "index.html   : $INDEX"
echo "Manifest     : $MANIFEST"

cat > "$JAVADIR/FloatingWindowService.java" <<'FILE_0'
package com.nazril.asisten;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.provider.Settings;
import android.util.DisplayMetrics;
import android.view.ContextThemeWrapper;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.ViewGroup;
import android.view.ViewOutlineProvider;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Jendela mengambang berisi halaman web (WhatsApp Web, Telegram Web, dsb.).
 *
 * Setiap jendela punya: bilah judul yang bisa diseret, tombol kembali / kecilkan / perbesar / tutup,
 * pegangan di pojok kanan bawah untuk mengubah ukuran, dan bisa dibuka beberapa sekaligus.
 * Kalau dikecilkan, jendela berubah jadi gelembung bulat; halamannya tetap hidup di latar belakang.
 *
 * Butuh izin SYSTEM_ALERT_WINDOW (sudah ada di aplikasi ini).
 * WebView di sini TIDAK diberi addJavascriptInterface: halaman web luar tidak boleh bisa
 * memanggil fungsi native aplikasi.
 */
public class FloatingWindowService extends Service {

    public static final String ACTION_BUKA = "com.nazril.asisten.JENDELA_BUKA";
    public static final String ACTION_TUTUP_SEMUA = "com.nazril.asisten.JENDELA_TUTUP_SEMUA";
    public static final String EXTRA_URL = "url";
    public static final String EXTRA_JUDUL = "judul";
    public static final String EXTRA_DESKTOP = "desktop";

    /** Jumlah jendela yang sedang terbuka (dibaca oleh FloatingBridge). */
    public static volatile int jumlahAktif = 0;

    /** Aksi pratinjau HTML. HTML-nya dititip lewat field statik (Intent terbatas ukurannya). */
    public static final String ACTION_BUKA_HTML = "com.nazril.asisten.JENDELA_BUKA_HTML";
    public static volatile String htmlTertunda;
    /** Galat JavaScript dari jendela pratinjau (maks 30), dibaca lewat FloatingBridge.galatPratinjau(). */
    public static final List<String> galatPratinjau = Collections.synchronizedList(new ArrayList<String>());

    private static final String CHANNEL = "jendela_mengambang";
    private static final int NOTIF_ID = 4107;
    private static final int MAKS_JENDELA = 4;

    // WhatsApp Web menolak browser seluler, jadi mode desktop memakai UA Chrome desktop.
    private static final String UA_DESKTOP =
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) "
                    + "Chrome/131.0.0.0 Safari/537.36";

    // Warna selaras dengan tema gelap aplikasi (--panel, --raise, --mut, --blue).
    private static final int C_BG = 0xFF0D1322;
    private static final int C_BAR = 0xFF141C33;
    private static final int C_GARIS = 0xFF334155;
    private static final int C_TEKS = 0xFFE9EDFB;
    private static final int C_REDUP = 0xFF7F89AA;
    private static final int C_AKSEN = 0xFF3B82F6;
    private static final int[] C_BUBBLE = {0xFF3B82F6, 0xFF7C5CFF, 0xFF10B981, 0xFFF59E0B};

    private final List<J> daftar = new ArrayList<>();
    private WindowManager wm;
    private Context ui;
    private int idUrut = 0;

    /** Status satu jendela. */
    private final class J {
        final int id;
        final String url, judul;
        final boolean desktop;
        LinearLayout root;
        WebView web;
        WindowManager.LayoutParams lp;
        TextView bubble;
        WindowManager.LayoutParams blp;
        boolean kecil, penuh, rootTerpasang, bubbleTerpasang, punyaFokus;
        Rect simpan;

        J(int id, String url, String judul, boolean desktop) {
            this.id = id;
            this.url = url;
            this.judul = judul;
            this.desktop = desktop;
        }
    }

    // ------------------------------------------------------------------ API statis

    /** Buka (atau pulihkan) satu jendela web mengambang. url harus http/https. */
    public static void buka(Context c, String url, String judul, boolean desktop) {
        Intent i = new Intent(c, FloatingWindowService.class)
                .setAction(ACTION_BUKA)
                .putExtra(EXTRA_URL, url)
                .putExtra(EXTRA_JUDUL, judul)
                .putExtra(EXTRA_DESKTOP, desktop);
        mulai(c, i);
    }

    /** Buka HTML sebagai pratinjau. Jendela ini TIDAK punya jembatan JS ke aplikasi. */
    public static void bukaHtml(Context c, String html, String judul) {
        htmlTertunda = html;
        mulai(c, new Intent(c, FloatingWindowService.class)
                .setAction(ACTION_BUKA_HTML)
                .putExtra(EXTRA_JUDUL, judul));
    }

    public static void tutupSemua(Context c) {
        // Tidak perlu startForegroundService kalau layanan memang tidak jalan.
        if (jumlahAktif <= 0) return;
        c.startService(new Intent(c, FloatingWindowService.class).setAction(ACTION_TUTUP_SEMUA));
    }

    /** Hanya http/https yang diterima. Mengembalikan null kalau tidak valid. */
    public static String bersihkanUrl(String u) {
        if (u == null) return null;
        u = u.trim();
        if (u.isEmpty() || u.length() > 2000) return null;
        if (!u.contains("://")) u = "https://" + u;
        Uri p = Uri.parse(u);
        String s = p.getScheme();
        if (s == null || !(s.equalsIgnoreCase("https") || s.equalsIgnoreCase("http"))) return null;
        if (p.getHost() == null || p.getHost().isEmpty()) return null;
        return u;
    }

    private static void mulai(Context c, Intent i) {
        if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i);
        else c.startService(i);
    }

    // ------------------------------------------------------------------ siklus layanan

    @Override
    public void onCreate() {
        super.onCreate();
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        ui = new ContextThemeWrapper(this, android.R.style.Theme_DeviceDefault);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        // Wajib dipanggil segera setelah startForegroundService().
        mulaiForeground();

        if (intent == null) {
            berhentiKalauKosong();
            return START_NOT_STICKY;
        }
        String aksi = intent.getAction();
        if (ACTION_TUTUP_SEMUA.equals(aksi)) {
            tutupSemuaJendela();
            stopSelf();
            return START_NOT_STICKY;
        }
        if (ACTION_BUKA.equals(aksi)) {
            if (!Settings.canDrawOverlays(this)) {
                toast("Izin \"Tampil di atas aplikasi lain\" belum diberikan.");
            } else {
                String url = bersihkanUrl(intent.getStringExtra(EXTRA_URL));
                if (url == null) {
                    toast("Alamat tidak valid.");
                } else {
                    String judul = intent.getStringExtra(EXTRA_JUDUL);
                    if (judul == null || judul.trim().isEmpty()) judul = Uri.parse(url).getHost();
                    try {
                        bukaJendela(url, judul, intent.getBooleanExtra(EXTRA_DESKTOP, false), null);
                    } catch (Exception e) {
                        toast("Gagal membuka jendela: " + e.getMessage());
                    }
                }
            }
        }
        if (ACTION_BUKA_HTML.equals(aksi)) {
            String html = htmlTertunda;
            htmlTertunda = null;
            if (!Settings.canDrawOverlays(this)) {
                toast("Izin \"Tampil di atas aplikasi lain\" belum diberikan.");
            } else if (html != null) {
                String judul = intent.getStringExtra(EXTRA_JUDUL);
                try {
                    bukaJendela("html:" + (idUrut + 1), judul == null ? "Pratinjau" : judul, false, html);
                } catch (Exception e) {
                    toast("Gagal membuka pratinjau: " + e.getMessage());
                }
            }
        }
        berhentiKalauKosong();
        return START_NOT_STICKY;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        // Layar diputar: pastikan semua jendela masih terlihat.
        for (J j : daftar) {
            if (j.rootTerpasang) {
                if (j.penuh) isiPenuh(j);
                jepit(j.lp, j.root);
                ubah(j.root, j.lp);
            }
            if (j.bubbleTerpasang) {
                jepit(j.blp, j.bubble);
                ubah(j.bubble, j.blp);
            }
        }
    }

    @Override
    public void onDestroy() {
        tutupSemuaJendela();
        super.onDestroy();
    }

    private void mulaiForeground() {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm != null) {
            nm.createNotificationChannel(new NotificationChannel(
                    CHANNEL, "Jendela mengambang", NotificationManager.IMPORTANCE_LOW));
        }
        PendingIntent tutup = PendingIntent.getService(this, 0,
                new Intent(this, FloatingWindowService.class).setAction(ACTION_TUTUP_SEMUA),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(this, CHANNEL)
                : new Notification.Builder(this);
        b.setSmallIcon(android.R.drawable.ic_menu_view)
                .setContentTitle("Jendela mengambang aktif")
                .setContentText("Ketuk untuk menutup semua jendela")
                .setContentIntent(tutup)
                .setOngoing(true);
        Notification n = b.build();
        if (Build.VERSION.SDK_INT >= 34) {
            // Manifest harus mendeklarasikan foregroundServiceType="specialUse".
            startForeground(NOTIF_ID, n, android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(NOTIF_ID, n);
        }
    }

    private void berhentiKalauKosong() {
        if (daftar.isEmpty()) {
            jumlahAktif = 0;
            stopSelf();
        }
    }

    // ------------------------------------------------------------------ membuat jendela

    private void bukaJendela(final String url, String judul, boolean desktop, final String html) {
        if (html != null) {
            // Hanya satu pratinjau pada satu waktu: yang lama diganti.
            for (J lama : new ArrayList<>(daftar)) {
                if (lama.url.startsWith("html:")) bersihkanJendela(lama);
            }
        }
        for (J j : daftar) {
            if (j.url.equals(url)) { // sudah terbuka: cukup dimunculkan
                if (j.kecil) pulihkan(j);
                else toast("Jendela ini sudah terbuka.");
                return;
            }
        }
        if (daftar.size() >= MAKS_JENDELA) {
            toast("Maksimal " + MAKS_JENDELA + " jendela. Tutup salah satu dulu.");
            return;
        }

        final J j = new J(++idUrut, url, judul, desktop);
        DisplayMetrics dm = getResources().getDisplayMetrics();
        int n = daftar.size();

        // --- kerangka
        j.root = new LinearLayout(ui) {
            @Override
            public boolean dispatchTouchEvent(MotionEvent e) {
                int a = e.getActionMasked();
                // Sentuh di dalam: jendela boleh menerima keyboard. Sentuh di luar: lepas fokus
                // supaya aplikasi di belakang tetap bisa dipakai.
                if (a == MotionEvent.ACTION_OUTSIDE) aturFokus(j, false);
                else if (a == MotionEvent.ACTION_DOWN) aturFokus(j, true);
                return super.dispatchTouchEvent(e);
            }

            @Override
            public boolean dispatchKeyEvent(KeyEvent e) {
                if (e.getKeyCode() == KeyEvent.KEYCODE_BACK && j.web != null && j.web.canGoBack()) {
                    if (e.getAction() == KeyEvent.ACTION_UP) j.web.goBack();
                    return true;
                }
                return super.dispatchKeyEvent(e);
            }
        };
        j.root.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(C_BG);
        bg.setCornerRadius(dp(14));
        bg.setStroke(dp(1), C_GARIS);
        j.root.setBackground(bg);
        j.root.setClipToOutline(true);
        j.root.setOutlineProvider(ViewOutlineProvider.BACKGROUND);
        j.root.setElevation(dp(8));

        // --- bilah judul
        LinearLayout bar = new LinearLayout(ui);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(C_BAR);
        j.root.addView(bar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(40)));

        TextView kembali = tombol("‹", 22);
        TextView tJudul = new TextView(ui);
        tJudul.setText(judul);
        tJudul.setTextColor(C_TEKS);
        tJudul.setTextSize(14);
        tJudul.setTypeface(Typeface.DEFAULT_BOLD);
        tJudul.setSingleLine(true);
        tJudul.setEllipsize(android.text.TextUtils.TruncateAt.END);
        tJudul.setGravity(Gravity.CENTER_VERTICAL);
        TextView kecilkan = tombol("—", 16);
        TextView besar = tombol("▢", 16);
        TextView tutup = tombol("✕", 16);
        bar.addView(kembali, new LinearLayout.LayoutParams(dp(40), ViewGroup.LayoutParams.MATCH_PARENT));
        bar.addView(tJudul, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f));
        bar.addView(kecilkan, new LinearLayout.LayoutParams(dp(40), ViewGroup.LayoutParams.MATCH_PARENT));
        bar.addView(besar, new LinearLayout.LayoutParams(dp(40), ViewGroup.LayoutParams.MATCH_PARENT));
        bar.addView(tutup, new LinearLayout.LayoutParams(dp(40), ViewGroup.LayoutParams.MATCH_PARENT));

        // --- isi: WebView + progres + pegangan ubah ukuran
        FrameLayout isi = new FrameLayout(ui);
        j.root.addView(isi, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        j.web = new WebView(ui);
        isi.addView(j.web, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        final ProgressBar progres = new ProgressBar(ui, null, android.R.attr.progressBarStyleHorizontal);
        progres.setMax(100);
        progres.setProgressTintList(ColorStateList.valueOf(C_AKSEN));
        isi.addView(progres, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(3), Gravity.TOP));

        TextView pegangan = new TextView(ui);
        pegangan.setText("◢");
        pegangan.setTextColor(C_REDUP);
        pegangan.setTextSize(16);
        pegangan.setGravity(Gravity.BOTTOM | Gravity.END);
        pegangan.setPadding(0, 0, dp(6), dp(2));
        isi.addView(pegangan, new FrameLayout.LayoutParams(dp(36), dp(36), Gravity.BOTTOM | Gravity.END));

        aturWebView(j, progres);

        // --- posisi dan ukuran awal (bertingkat supaya jendela baru tidak menumpuk persis)
        j.lp = new WindowManager.LayoutParams(
                Math.min(dm.widthPixels - dp(24), dp(340)),
                Math.min((int) (dm.heightPixels * 0.6f), dp(480)),
                jenisWindow(),
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                        | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                        | WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH
                        | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                        | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
                PixelFormat.TRANSLUCENT);
        j.lp.gravity = Gravity.TOP | Gravity.START;
        j.lp.x = dp(12) + n * dp(24);
        j.lp.y = tinggiStatusBar() + dp(48) + n * dp(24);
        j.lp.softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_PAN
                | WindowManager.LayoutParams.SOFT_INPUT_STATE_UNCHANGED;
        jepit(j.lp, null);

        // --- interaksi
        bar.setOnTouchListener(penyeret(j.root, j.lp, null));
        pegangan.setOnTouchListener(pengubahUkuran(j));
        kembali.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { if (j.web.canGoBack()) j.web.goBack(); }
        });
        kecilkan.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { kecilkan(j); }
        });
        besar.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { alihPenuh(j); }
        });
        tutup.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { tutupJendela(j); }
        });

        wm.addView(j.root, j.lp);
        j.rootTerpasang = true;
        daftar.add(j);
        jumlahAktif = daftar.size();
        if (html != null) {
            galatPratinjau.clear();
            // Basis https tak bisa dijangkau (.invalid): sumber daya lokal sudah disisipkan di HTML.
            j.web.loadDataWithBaseURL("https://pratinjau.invalid/", html, "text/html", "UTF-8", null);
        } else {
            j.web.loadUrl(url);
        }
    }

    @SuppressWarnings("SetJavaScriptEnabled")
    private void aturWebView(final J j, final ProgressBar progres) {
        WebSettings s = j.web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setSupportZoom(true);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportMultipleWindows(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        String ua = j.desktop ? UA_DESKTOP : s.getUserAgentString().replace("; wv", "");
        s.setUserAgentString(ua);

        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);
        cm.setAcceptThirdPartyCookies(j.web, true);

        j.web.setBackgroundColor(Color.WHITE);
        j.web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                String sk = r.getUrl().getScheme();
                // true = diblokir. Skema selain http/https (intent:, tg:, file:, dst.) tidak diikuti.
                return !("http".equalsIgnoreCase(sk) || "https".equalsIgnoreCase(sk));
            }
        });
        j.web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage cm) {
                if (j.url.startsWith("html:")
                        && cm.messageLevel() == ConsoleMessage.MessageLevel.ERROR
                        && galatPratinjau.size() < 30) {
                    galatPratinjau.add(cm.message() + " (baris " + cm.lineNumber() + ")");
                }
                return true;
            }

            @Override
            public void onProgressChanged(WebView v, int p) {
                progres.setProgress(p);
                progres.setVisibility(p >= 100 ? View.GONE : View.VISIBLE);
            }
        });
        // Sengaja TIDAK ada addJavascriptInterface di sini.
    }

    // ------------------------------------------------------------------ kecil / penuh / tutup

    private void kecilkan(J j) {
        if (j.kecil || !j.rootTerpasang) return;
        j.kecil = true;
        aturFokus(j, false);

        int ukuran = dp(52);
        j.bubble = new TextView(ui);
        String s = j.judul == null || j.judul.isEmpty() ? "?" : j.judul.substring(0, 1).toUpperCase();
        j.bubble.setText(s);
        j.bubble.setTextColor(Color.WHITE);
        j.bubble.setTextSize(20);
        j.bubble.setTypeface(Typeface.DEFAULT_BOLD);
        j.bubble.setGravity(Gravity.CENTER);
        GradientDrawable oval = new GradientDrawable();
        oval.setShape(GradientDrawable.OVAL);
        oval.setColor(C_BUBBLE[j.id % C_BUBBLE.length]);
        oval.setStroke(dp(2), Color.WHITE);
        j.bubble.setBackground(oval);
        j.bubble.setElevation(dp(6));

        j.blp = new WindowManager.LayoutParams(ukuran, ukuran, jenisWindow(),
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                        | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                        | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT);
        j.blp.gravity = Gravity.TOP | Gravity.START;
        j.blp.x = j.lp.x;
        j.blp.y = j.lp.y;
        jepit(j.blp, null);
        final J jj = j;
        j.bubble.setOnTouchListener(penyeret(j.bubble, j.blp, new Runnable() {
            @Override public void run() { pulihkan(jj); }
        }));

        lepas(j.root);
        j.rootTerpasang = false;
        wm.addView(j.bubble, j.blp);
        j.bubbleTerpasang = true;
    }

    private void pulihkan(J j) {
        if (!j.kecil) return;
        j.kecil = false;
        if (j.bubbleTerpasang) {
            // Jendela muncul di dekat tempat gelembung berada.
            j.lp.x = j.blp.x;
            j.lp.y = j.blp.y;
            lepas(j.bubble);
            j.bubbleTerpasang = false;
        }
        jepit(j.lp, null);
        wm.addView(j.root, j.lp); // ditambahkan ulang = naik ke paling depan
        j.rootTerpasang = true;
    }

    private void alihPenuh(J j) {
        if (!j.rootTerpasang) return;
        if (!j.penuh) {
            j.simpan = new Rect(j.lp.x, j.lp.y, j.lp.x + j.lp.width, j.lp.y + j.lp.height);
            j.penuh = true;
            isiPenuh(j);
        } else {
            j.penuh = false;
            if (j.simpan != null) {
                j.lp.x = j.simpan.left;
                j.lp.y = j.simpan.top;
                j.lp.width = j.simpan.width();
                j.lp.height = j.simpan.height();
            }
        }
        ubah(j.root, j.lp);
    }

    private void isiPenuh(J j) {
        DisplayMetrics dm = getResources().getDisplayMetrics();
        int sb = tinggiStatusBar();
        j.lp.x = 0;
        j.lp.y = sb;
        j.lp.width = dm.widthPixels;
        j.lp.height = dm.heightPixels - sb;
    }

    private void bersihkanJendela(J j) {
        lepas(j.root);
        lepas(j.bubble);
        j.rootTerpasang = false;
        j.bubbleTerpasang = false;
        if (j.web != null) {
            try {
                j.web.stopLoading();
                j.web.loadUrl("about:blank");
                ((ViewGroup) j.web.getParent()).removeView(j.web);
                j.web.destroy();
            } catch (Exception ignored) {
            }
            j.web = null;
        }
        daftar.remove(j);
        jumlahAktif = daftar.size();
    }

    private void tutupJendela(J j) {
        bersihkanJendela(j);
        berhentiKalauKosong();
    }

    private void tutupSemuaJendela() {
        for (J j : new ArrayList<>(daftar)) bersihkanJendela(j);
    }

    // ------------------------------------------------------------------ sentuhan

    /** Menyeret view. Kalau ada onTap dan jari nyaris tidak bergerak, onTap dijalankan. */
    private View.OnTouchListener penyeret(final View target, final WindowManager.LayoutParams lp,
                                          final Runnable onTap) {
        final int slop = ViewConfiguration.get(ui).getScaledTouchSlop();
        return new View.OnTouchListener() {
            float awalX, awalY;
            int posX, posY;
            boolean bergerak;

            @Override
            public boolean onTouch(View v, MotionEvent e) {
                switch (e.getActionMasked()) {
                    case MotionEvent.ACTION_DOWN:
                        awalX = e.getRawX();
                        awalY = e.getRawY();
                        posX = lp.x;
                        posY = lp.y;
                        bergerak = false;
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        float dx = e.getRawX() - awalX, dy = e.getRawY() - awalY;
                        if (!bergerak && Math.hypot(dx, dy) < slop) return true;
                        bergerak = true;
                        lp.x = posX + (int) dx;
                        lp.y = posY + (int) dy;
                        jepit(lp, target);
                        ubah(target, lp);
                        return true;
                    case MotionEvent.ACTION_UP:
                        if (!bergerak && onTap != null) onTap.run();
                        return true;
                    default:
                        return false;
                }
            }
        };
    }

    private View.OnTouchListener pengubahUkuran(final J j) {
        return new View.OnTouchListener() {
            float awalX, awalY;
            int w0, h0;

            @Override
            public boolean onTouch(View v, MotionEvent e) {
                DisplayMetrics dm = getResources().getDisplayMetrics();
                switch (e.getActionMasked()) {
                    case MotionEvent.ACTION_DOWN:
                        awalX = e.getRawX();
                        awalY = e.getRawY();
                        w0 = j.lp.width;
                        h0 = j.lp.height;
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        int w = w0 + (int) (e.getRawX() - awalX);
                        int h = h0 + (int) (e.getRawY() - awalY);
                        j.lp.width = Math.max(dp(220), Math.min(w, dm.widthPixels));
                        j.lp.height = Math.max(dp(260), Math.min(h, dm.heightPixels));
                        j.penuh = false;
                        ubah(j.root, j.lp);
                        return true;
                    default:
                        return true;
                }
            }
        };
    }

    // ------------------------------------------------------------------ util

    private void aturFokus(J j, boolean ya) {
        if (!j.rootTerpasang || j.punyaFokus == ya) return;
        j.punyaFokus = ya;
        if (ya) j.lp.flags &= ~WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE;
        else j.lp.flags |= WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE;
        ubah(j.root, j.lp);
    }

    /** Menjaga agar bilah judul tetap terlihat dan bisa diraih. */
    private void jepit(WindowManager.LayoutParams lp, View v) {
        DisplayMetrics dm = getResources().getDisplayMetrics();
        int lebar = lp.width > 0 ? lp.width : (v != null ? v.getWidth() : dp(52));
        int sisi = dp(60);
        lp.x = Math.max(sisi - lebar, Math.min(lp.x, dm.widthPixels - sisi));
        lp.y = Math.max(tinggiStatusBar(), Math.min(lp.y, dm.heightPixels - dp(40)));
    }

    private void ubah(View v, WindowManager.LayoutParams lp) {
        try {
            wm.updateViewLayout(v, lp);
        } catch (Exception ignored) {
        }
    }

    private void lepas(View v) {
        if (v == null) return;
        try {
            wm.removeViewImmediate(v);
        } catch (Exception ignored) {
        }
    }

    private TextView tombol(String teks, float sp) {
        TextView t = new TextView(ui);
        t.setText(teks);
        t.setTextColor(C_TEKS);
        t.setTextSize(sp);
        t.setGravity(Gravity.CENTER);
        t.setClickable(true);
        return t;
    }

    private int jenisWindow() {
        return Build.VERSION.SDK_INT >= 26
                ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                : WindowManager.LayoutParams.TYPE_PHONE;
    }

    private int tinggiStatusBar() {
        int id = getResources().getIdentifier("status_bar_height", "dimen", "android");
        return id > 0 ? getResources().getDimensionPixelSize(id) : dp(24);
    }

    private int dp(float v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private void toast(String s) {
        Toast.makeText(this, s, Toast.LENGTH_SHORT).show();
    }
}
FILE_0

cat > "$JAVADIR/FloatingBridge.java" <<'FILE_1'
package com.nazril.asisten;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.webkit.JavascriptInterface;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.Collator;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

/**
 * Jembatan JS ke fitur jendela mengambang. Didaftarkan di MainActivity sebagai "Jendela":
 *
 *     webView.addJavascriptInterface(new FloatingBridge(this), "Jendela");
 *
 * Semua metode dipanggil dari thread JavaBridge, jadi pekerjaan UI dipindah ke thread utama.
 */
public class FloatingBridge {

    private final Context ctx;
    private final Handler utama = new Handler(Looper.getMainLooper());

    public FloatingBridge(Context c) {
        this.ctx = c.getApplicationContext();
    }

    /** JSON: {"overlay":bool,"freeform":bool,"sdk":int,"jumlah":int} */
    @JavascriptInterface
    public String status() {
        try {
            JSONObject o = new JSONObject();
            o.put("overlay", Settings.canDrawOverlays(ctx));
            o.put("freeform", FloatingAppLauncher.freeformDidukung(ctx));
            o.put("sdk", Build.VERSION.SDK_INT);
            o.put("jumlah", FloatingWindowService.jumlahAktif);
            return o.toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    /** Membuka layar pengaturan "Tampil di atas aplikasi lain" untuk aplikasi ini. */
    @JavascriptInterface
    public void mintaIzinOverlay() {
        utama.post(new Runnable() {
            @Override
            public void run() {
                Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:" + ctx.getPackageName()))
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try {
                    ctx.startActivity(i);
                } catch (Exception ignored) {
                }
            }
        });
    }

    /**
     * Buka halaman web sebagai jendela mengambang.
     * @return "ok", "izin" (izin overlay belum ada), atau "url" (alamat tidak valid)
     */
    @JavascriptInterface
    public String bukaWeb(String url, String judul, boolean desktop) {
        final String bersih = FloatingWindowService.bersihkanUrl(url);
        if (bersih == null) return "url";
        if (!Settings.canDrawOverlays(ctx)) return "izin";
        final String j = judul;
        final boolean d = desktop;
        utama.post(new Runnable() {
            @Override
            public void run() {
                FloatingWindowService.buka(ctx, bersih, j, d);
            }
        });
        return "ok";
    }

    /**
     * Pratinjau HTML di jendela mengambang yang tidak punya jembatan JS (aman untuk kode dari AI).
     * @return "ok", "izin", atau "besar" (lebih dari 1,5 juta karakter)
     */
    @JavascriptInterface
    public String bukaHtml(String html, String judul) {
        if (html == null || html.isEmpty() || html.length() > 1500000) return "besar";
        if (!Settings.canDrawOverlays(ctx)) return "izin";
        final String h = html;
        final String j = (judul == null || judul.trim().isEmpty()) ? "Pratinjau" : judul;
        utama.post(new Runnable() {
            @Override
            public void run() {
                FloatingWindowService.bukaHtml(ctx, h, j);
            }
        });
        return "ok";
    }

    /** JSON array berisi galat JavaScript yang tercatat di jendela pratinjau terakhir. */
    @JavascriptInterface
    public String galatPratinjau() {
        JSONArray arr = new JSONArray();
        synchronized (FloatingWindowService.galatPratinjau) {
            for (String g : FloatingWindowService.galatPratinjau) arr.put(g);
        }
        return arr.toString();
    }

    /** JSON: [{"p":"com.whatsapp","n":"WhatsApp"}, ...] aplikasi dengan layar peluncur, terurut nama. */
    @JavascriptInterface
    public String daftarAplikasi() {
        try {
            PackageManager pm = ctx.getPackageManager();
            Intent q = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
            List<ResolveInfo> hasil = pm.queryIntentActivities(q, 0);
            final List<String[]> baris = new ArrayList<>();
            java.util.Set<String> sudah = new java.util.HashSet<>();
            for (ResolveInfo r : hasil) {
                String p = r.activityInfo.packageName;
                if (p.equals(ctx.getPackageName()) || !sudah.add(p)) continue;
                baris.add(new String[]{p, String.valueOf(r.loadLabel(pm))});
            }
            final Collator col = Collator.getInstance(Locale.getDefault());
            Collections.sort(baris, new Comparator<String[]>() {
                @Override
                public int compare(String[] a, String[] b) {
                    return col.compare(a[1], b[1]);
                }
            });
            JSONArray arr = new JSONArray();
            for (String[] b : baris) {
                arr.put(new JSONObject().put("p", b[0]).put("n", b[1]));
            }
            return arr.toString();
        } catch (Exception e) {
            return "[]";
        }
    }

    /**
     * Buka aplikasi terpasang. Mengembalikan "mengambang", "penuh", atau "gagal"
     * (lihat FloatingAppLauncher).
     */
    @JavascriptInterface
    public String bukaAplikasi(String paket) {
        return FloatingAppLauncher.buka(ctx, paket);
    }

    @JavascriptInterface
    public void tutupSemua() {
        utama.post(new Runnable() {
            @Override
            public void run() {
                FloatingWindowService.tutupSemua(ctx);
            }
        });
    }
}
FILE_1

cat > "$JAVADIR/BerkasBridge.java" <<'FILE_2'
package com.nazril.asisten;

import android.content.Context;
import android.content.Intent;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.lang.ref.WeakReference;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Jembatan JS untuk memilih berkas (ZIP proyek atau berkas kode) dan menyerahkan isinya ke halaman.
 * Didaftarkan di MainActivity sebagai "Berkas":
 *
 *     webView.addJavascriptInterface(new BerkasBridge(MainActivity.this, webView), "Berkas");
 *
 * Alurnya: JS memanggil pilih() -> BerkasPilihActivity membuka pemilih sistem -> isi berkas
 * disimpan di memori -> JS diberi tahu lewat window.nikoBerkasSiap(json) -> JS mengambil isinya
 * per potongan lewat potong() lalu memanggil lepas().
 */
public class BerkasBridge {

    static final int MAKS_BERKAS = 5 * 1024 * 1024;   // per berkas
    static final int MAKS_TOTAL = 15 * 1024 * 1024;   // sekali pilih
    private static final int POTONG = 192 * 1024;

    private static final Map<String, byte[]> ISI = new ConcurrentHashMap<>();
    private static volatile WeakReference<WebView> web = new WeakReference<>(null);

    private final Context ctx;

    public BerkasBridge(Context c, WebView w) {
        this.ctx = c;
        web = new WeakReference<>(w);
    }

    /** Membuka pemilih berkas. Hasilnya datang lewat window.nikoBerkasSiap(json). */
    @JavascriptInterface
    public void pilih() {
        try {
            ctx.startActivity(new Intent(ctx, BerkasPilihActivity.class)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception e) {
            beritahu(null, "Tidak bisa membuka pemilih berkas.");
        }
    }

    /** Potongan ke-indeks (192 KB mentah) dalam Base64; string kosong kalau sudah habis. */
    @JavascriptInterface
    public String potong(String id, int indeks) {
        byte[] d = ISI.get(id);
        if (d == null || indeks < 0) return "";
        long dari = (long) indeks * POTONG;
        if (dari >= d.length) return "";
        int mulai = (int) dari;
        int panjang = Math.min(POTONG, d.length - mulai);
        return Base64.encodeToString(d, mulai, panjang, Base64.NO_WRAP);
    }

    @JavascriptInterface
    public void lepas(String id) {
        ISI.remove(id);
    }

    // ---------------------------------------------------------------- dipakai BerkasPilihActivity

    static String simpan(byte[] data) {
        String id = java.util.UUID.randomUUID().toString();
        ISI.put(id, data);
        return id;
    }

    /** Kirim daftar berkas (id, nama, ukuran) ke halaman. berkas boleh null kalau hanya ada pesan. */
    static void beritahu(List<String[]> berkas, String pesan) {
        try {
            JSONArray arr = new JSONArray();
            if (berkas != null) {
                for (String[] b : berkas) {
                    arr.put(new JSONObject().put("id", b[0]).put("nama", b[1]).put("ukuran", Long.parseLong(b[2])));
                }
            }
            final String json = new JSONObject().put("berkas", arr).put("pesan", pesan == null ? "" : pesan).toString();
            final WebView w = web.get();
            if (w == null) return;
            // JSON adalah literal JS yang sah; disisipkan sebagai argumen fungsi.
            w.post(new Runnable() {
                @Override
                public void run() {
                    w.evaluateJavascript("window.nikoBerkasSiap&&window.nikoBerkasSiap(" + JSONObject.quote(json) + ")", null);
                }
            });
        } catch (Exception ignored) {
        }
    }
}
FILE_2

cat > "$JAVADIR/BerkasPilihActivity.java" <<'FILE_3'
package com.nazril.asisten;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * Activity transparan yang hanya membuka pemilih berkas sistem (ACTION_OPEN_DOCUMENT), membaca isi
 * berkas yang dipilih, lalu menyerahkannya ke BerkasBridge. Dideklarasikan di manifest dengan tema
 * Translucent. Tidak butuh izin penyimpanan karena memakai Storage Access Framework.
 */
public class BerkasPilihActivity extends Activity {

    private static final int REQ = 7101;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (b != null) return; // dipulihkan sistem: tunggu hasil yang sudah berjalan
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType("*/*")
                .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        try {
            startActivityForResult(i, REQ);
        } catch (Exception e) {
            BerkasBridge.beritahu(null, "Tidak ada pemilih berkas di perangkat ini.");
            finish();
        }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        final List<Uri> daftar = new ArrayList<>();
        if (res == RESULT_OK && data != null) {
            ClipData cd = data.getClipData();
            if (cd != null) {
                for (int k = 0; k < cd.getItemCount(); k++) daftar.add(cd.getItemAt(k).getUri());
            } else if (data.getData() != null) {
                daftar.add(data.getData());
            }
        }
        if (daftar.isEmpty()) {
            BerkasBridge.beritahu(null, "");
            finish();
            return;
        }
        // Dibaca di thread terpisah, tapi Activity tetap hidup sampai selesai
        // supaya izin baca sementara pada Uri tidak hilang.
        new Thread(new Runnable() {
            @Override
            public void run() {
                List<String[]> hasil = new ArrayList<>();
                StringBuilder pesan = new StringBuilder();
                long total = 0;
                for (Uri u : daftar) {
                    String nama = namaBerkas(u);
                    try {
                        byte[] isi = baca(u);
                        if (isi == null) {
                            pesan.append(nama).append(": lebih dari 5 MB, dilewati. ");
                            continue;
                        }
                        total += isi.length;
                        if (total > BerkasBridge.MAKS_TOTAL) {
                            pesan.append(nama).append(": total melebihi 15 MB, dilewati. ");
                            continue;
                        }
                        hasil.add(new String[]{BerkasBridge.simpan(isi), nama, String.valueOf(isi.length)});
                    } catch (Exception e) {
                        pesan.append(nama).append(": gagal dibaca. ");
                    }
                }
                BerkasBridge.beritahu(hasil, pesan.toString().trim());
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        finish();
                    }
                });
            }
        }).start();
    }

    private String namaBerkas(Uri u) {
        try (Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst() && c.getString(0) != null) return c.getString(0);
        } catch (Exception ignored) {
        }
        String s = u.getLastPathSegment();
        return s == null ? "berkas" : s;
    }

    /** null kalau melebihi batas per berkas. */
    private byte[] baca(Uri u) throws Exception {
        try (InputStream in = getContentResolver().openInputStream(u)) {
            if (in == null) throw new java.io.IOException("stream null");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[64 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                if (out.size() > BerkasBridge.MAKS_BERKAS) return null;
            }
            return out.toByteArray();
        }
    }
}
FILE_3

cat > "$ASSETDIR/niko-zip.js" <<'FILE_4'
/* Mode Programmer -> berkas ZIP.
 * 1) Menambah aturan format ke prompt Mode Programmer: tiap file ditulis sebagai blok kode
 *    dengan baris "File: jalur/nama.ext" tepat di atasnya.
 * 2) Setelah jawaban datang, kalau ada blok seperti itu, tampil tombol "Simpan ZIP"
 *    (lalu "Bagikan") di bawah gelembung jawaban. Memakai objek Zip dari ZipBridge.
 * Dipasang tanpa mengubah kirim(): membungkus window.mintaJawaban dan window.__awalan
 * setelah halaman selesai dimuat. */
(function(){
  var ATURAN='[ATURAN KHUSUS MODE PROGRAMMER, mengalahkan aturan "tanpa simbol markdown" yang lain. '
    +'Setiap file kode ditulis PERSIS dengan penanda berikut, tanpa tiga backtick:\n'
    +'=== FILE: jalur/nama.ext ===\n(isi file lengkap, apa adanya, jangan dipotong dengan "...")\n=== END FILE ===\n'
    +'Jalur relatif, tanpa awalan / dan tanpa ... Satu penanda untuk satu file. Penjelasan singkat boleh ditulis di luar penanda. '
    +'Aplikasi akan menampilkan kodenya rapi dan menawarkan tombol Simpan ZIP.] ';
  var MAKS=200;

  // "File: x" / "**File: x**" / "Berkas: `x`", lalu blok berpagar ``` atau ~~~ di baris berikutnya
  var RE=/^[ \t>*#_-]*(?:File|Berkas|Nama file|Filename)[ \t]*:[ \t*_`]*([^\n`*]+?)[ \t*_`]*[ \t]*\n+[ \t]*(`{3,}|~{3,})[^\n]*\n([\s\S]*?)\n[ \t]*\2[ \t]*(?=\n|$)/gmi;

  // === FILE: x === ... === END FILE ===   ->   "File: x" + blok berpagar (ditampilkan rapi oleh NikoMD)
  var RE_PENANDA=/^[ \t]*={3,}[ \t]*(?:FILE|BERKAS)[ \t]*:[ \t]*([^\n=]+?)[ \t]*={3,}[ \t]*\n([\s\S]*?)\n?[ \t]*={3,}[ \t]*(?:END|AKHIR)[ \t]*(?:FILE|BERKAS)?[ \t]*={3,}[ \t]*(?=\n|$)/gmi;
  function ekstensi(p){var m=/\.([A-Za-z0-9]{1,6})$/.exec(p);return m?m[1].toLowerCase():'';}
  function ubahPenanda(teks){
    return teks.replace(RE_PENANDA,function(m,p,isi){
      var pagar='```';while(isi.indexOf(pagar)>=0)pagar+='`';
      return 'File: '+p.trim()+'\n'+pagar+ekstensi(p)+'\n'+isi.replace(/\s+$/,'')+'\n'+pagar;
    });
  }
  // Cadangan: blok kode berpagar tanpa nama file -> kode-1.java, kode-2.py, ... (blok perintah shell dilewati)
  var EKS={java:'java',python:'py',py:'py',javascript:'js',js:'js',typescript:'ts',ts:'ts',html:'html',css:'css',json:'json',kotlin:'kt',kt:'kt',c:'c',cpp:'cpp','c++':'cpp',csharp:'cs',cs:'cs',go:'go',rust:'rs',php:'php',ruby:'rb',swift:'swift',sql:'sql',xml:'xml',yaml:'yml',yml:'yml',markdown:'md',md:'md'};
  var LEWATI={bash:1,sh:1,shell:1,console:1,zsh:1,cmd:1,powershell:1,text:1,txt:1,'':1};
  function ambilBlok(teks){
    var r=[],re=/^[ \t]*(`{3,}|~{3,})[ \t]*([A-Za-z0-9+#]*)[^\n]*\n([\s\S]*?)\n[ \t]*\1[ \t]*(?=\n|$)/gm,m,n=0;
    while((m=re.exec(teks))!==null&&r.length<MAKS){
      var lang=m[2].toLowerCase();if(LEWATI[lang])continue;
      n++;r.push({p:'kode-'+n+'.'+(EKS[lang]||'txt'),c:m[3]});
    }
    return r;
  }

  function ambilFile(teks){
    var peta={},urut=[],m;
    RE.lastIndex=0;
    while((m=RE.exec(teks))!==null){
      var p=m[1].trim();
      if(!p)continue;
      if(!(p in peta))urut.push(p);
      peta[p]=m[3];                 // jalur sama dua kali: yang terakhir dipakai
      if(urut.length>=MAKS)break;
    }
    return urut.map(function(p){return {p:p,c:peta[p]};});
  }

  function mk(t,css,txt){var e=document.createElement(t);if(css)e.style.cssText=css;if(txt!=null)e.textContent=txt;return e;}
  var BTN='border:1px solid var(--line,#334155);background:var(--raise,#141c33);color:var(--tx,#e9edfb);border-radius:10px;padding:8px 12px;font:600 13px system-ui;cursor:pointer';

  function tempel(teks){
    var files=ambilFile(teks),cadangan=false;
    if(!files.length){files=ambilBlok(teks);cadangan=true;}
    if(!files.length)return;
    var label=files.length+(cadangan?' blok kode':' file');
    if(typeof window.nikoZipGabung==='function'){
      try{var g=window.nikoZipGabung(files);if(g&&g.files&&g.files.length){files=g.files;label=g.label||label;}}catch(e){}
    }
    var daftar=document.querySelectorAll('.msg.ai');
    var gel=daftar[daftar.length-1];
    if(!gel||gel.querySelector('.nzip-bar'))return;

    var bar=mk('div','display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:10px');
    bar.className='nzip-bar';
    var simpan=mk('button',BTN,'📦 Simpan ZIP ('+label+')');
    var bagi=mk('button',BTN,'Bagikan');bagi.style.display='none';
    var info=mk('span','font-size:12px;color:var(--mut,#7f89aa)');
    var uri='';

    simpan.onclick=function(){
      if(typeof Zip==='undefined'){info.textContent='Fitur ZIP belum terpasang di aplikasi ini.';return;}
      var d=new Date(),z=function(n){return (n<10?'0':'')+n;};
      var nama='proyek-'+d.getFullYear()+z(d.getMonth()+1)+z(d.getDate())+'-'+z(d.getHours())+z(d.getMinutes());
      var h;
      try{h=JSON.parse(Zip.simpan(nama,JSON.stringify(files)));}catch(e){h={ok:false,pesan:'Gagal menyimpan.'};}
      if(h.ok){
        info.textContent='Tersimpan di folder Download: '+h.nama;info.style.color='#34d399';
        uri=h.uri||'';if(uri)bagi.style.display='inline-block';
        try{if(typeof window.nikoZipSelesai==='function')window.nikoZipSelesai(files);}catch(e){}
      }else{
        info.textContent=h.pesan||'Gagal menyimpan.';info.style.color='#f87171';
      }
    };
    bagi.onclick=function(){
      var ok=false;try{ok=Zip.bagikan(uri);}catch(e){}
      if(!ok){info.textContent='Tidak bisa membuka menu bagikan.';info.style.color='#f87171';}
    };
    bar.appendChild(simpan);bar.appendChild(bagi);bar.appendChild(info);
    gel.appendChild(bar);
    try{if(typeof window.nikoZipTambahan==='function')window.nikoZipTambahan(bar,files,function(t,w){info.textContent=t;info.style.color=w||'var(--mut,#7f89aa)';});}catch(e){}
    var chat=document.getElementById('chat');if(chat)chat.scrollTop=chat.scrollHeight;
  }

  function modeSekarang(){try{return (typeof mode!=='undefined')?mode:'';}catch(e){return '';}}

  window.addEventListener('load',function(){
    var awalan=window.__awalan;
    if(typeof awalan==='function'){
      window.__awalan=function(){
        var r=awalan.apply(this,arguments);
        return modeSekarang()==='Programmer'?r+ATURAN:r;
      };
    }
    var minta=window.mintaJawaban;
    if(typeof minta==='function'){
      window.mintaJawaban=function(){
        var m=modeSekarang();
        return Promise.resolve(minta.apply(this,arguments)).then(function(t){
          if(m==='Programmer'&&typeof t==='string'){
            try{t=ubahPenanda(t);}catch(e){}
            // Ditunda sedikit: kirim() menggambar jawabannya dulu, baru tombol ditempel.
            var akhir=t;setTimeout(function(){try{tempel(akhir);}catch(e){}},80);
          }
          return t;
        });
      };
    }
  });

  window.nikoZipUji={ambilFile:ambilFile,ubahPenanda:ubahPenanda,ambilBlok:ambilBlok}; // untuk pengujian
})();
FILE_4

cat > "$ASSETDIR/niko-proyek.js" <<'FILE_5'
/* Mode Programmer: preset bahasa, impor proyek (ZIP / berkas), pratinjau web, gabung ke ZIP.
 * Butuh: niko-zip.js (tombol ZIP), objek Jendela (FloatingBridge) dan objek Berkas (BerkasBridge).
 * Semua bagian aman kalau objek native belum ada: tombolnya hanya menampilkan pesan. */
(function(){
  var KUNCI='nikoProyekPreset';
  var BAHASA=[
    ['','Otomatis'],
    ['Java untuk Android','Java (Android)'],
    ['Kotlin untuk Android','Kotlin (Android)'],
    ['Python','Python'],
    ['JavaScript dengan Node.js','JavaScript (Node)'],
    ['web (HTML, CSS, JavaScript). Untuk program kecil jadikan SATU file index.html yang berisi CSS dan JS-nya','Web (HTML/CSS/JS)'],
    ['C atau C++','C / C++'],
    ['PHP','PHP'],
    ['Go','Go']
  ];
  var GAYA=[
    ['','Biasa'],
    ['ringkas: kode secukupnya tanpa komentar yang tidak perlu','Ringkas'],
    ['dengan komentar penjelas yang rapi pada bagian penting','Berkomentar'],
    ['lengkap: komentar, penanganan galat, dan pengecekan input','Lengkap']
  ];
  // Batas supaya prompt tidak membengkak
  var MAKS_BERKAS=150, MAKS_PER=150000, MAKS_TOTAL=250000, MAKS_ZIP_BYTE=20*1024*1024;
  var BINER=/\.(png|jpe?g|gif|webp|bmp|ico|icns|mp3|mp4|m4a|mov|avi|mkv|wav|ogg|zip|jar|aar|apk|aab|so|dex|class|pdf|ttf|otf|woff2?|keystore|jks|bin|exe|dll|o|a|db|sqlite)$/i;
  var FOLDER_ABAIKAN=/(^|\/)(node_modules|\.git|build|\.gradle|\.idea|__pycache__|dist|\.next|venv|\.venv|target|Pods)\//;

  var preset={b:'',g:''};
  try{var tersimpan=JSON.parse(localStorage.getItem(KUNCI)||'{}');if(tersimpan&&typeof tersimpan==='object'){preset.b=tersimpan.b||'';preset.g=tersimpan.g||'';}}catch(e){}
  var proyek=new Map();   // jalur -> isi teks (proyek yang diimpor)
  var dilewati=0;

  function mk(t,css,txt){var e=document.createElement(t);if(css)e.style.cssText=css;if(txt!=null)e.textContent=txt;return e;}
  var BTN='border:1px solid var(--line,#334155);background:var(--raise,#141c33);color:var(--tx,#e9edfb);border-radius:10px;padding:7px 11px;font:600 12px system-ui;cursor:pointer';
  var SEL='border:1px solid var(--line,#334155);background:var(--raise,#141c33);color:var(--tx,#e9edfb);border-radius:10px;padding:6px 8px;font:12px system-ui;max-width:46vw';
  function modeSekarang(){try{return (typeof mode!=='undefined')?mode:'';}catch(e){return '';}}

  // ------------------------------------------------------------------ jalur & penanda

  function bersih(p){
    if(typeof p!=='string')return null;
    var bagian=p.replace(/\\/g,'/').replace(/[\u0000-\u001f]/g,'').split('/'),o=[];
    for(var i=0;i<bagian.length;i++){
      var s=bagian[i].trim();
      if(!s||s==='.')continue;
      if(s==='..')return null;
      o.push(s);
    }
    return o.length?o.join('/'):null;
  }
  function gabungJalur(dir,rel){
    var o=(dir?dir.split('/'):[]).filter(Boolean),b=rel.replace(/^\/+/,'').split('/');
    for(var i=0;i<b.length;i++){
      if(b[i]==='..')o.pop();else if(b[i]&&b[i]!=='.')o.push(b[i]);
    }
    return o.join('/');
  }
  function penanda(files,batas){
    var s='',total=0;
    for(var i=0;i<files.length;i++){
      var blok='=== FILE: '+files[i].p+' ===\n'+files[i].c+'\n=== END FILE ===\n';
      if(batas&&total+blok.length>batas)break;
      s+=blok;total+=blok.length;
    }
    return s;
  }

  // ------------------------------------------------------------------ pembaca ZIP (tanpa pustaka)

  async function bacaZip(u8){
    if(typeof DecompressionStream==='undefined')throw new Error('WebView terlalu lama (butuh pembaruan Android System WebView)');
    var dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength),e=-1;
    for(var i=u8.length-22;i>=Math.max(0,u8.length-22-65535);i--){
      if(dv.getUint32(i,true)===0x06054b50){e=i;break;}
    }
    if(e<0)throw new Error('bukan berkas ZIP yang valid');
    var n=dv.getUint16(e+10,true),off=dv.getUint32(e+16,true);
    if(n===0xffff||off===0xffffffff)throw new Error('ZIP64 tidak didukung');
    var hasil=[],p=off,total=0;
    for(var k=0;k<n;k++){
      if(p+46>u8.length||dv.getUint32(p,true)!==0x02014b50)break;
      var flag=dv.getUint16(p+8,true),met=dv.getUint16(p+10,true),cs=dv.getUint32(p+20,true),us=dv.getUint32(p+24,true);
      var nl=dv.getUint16(p+28,true),el=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),lo=dv.getUint32(p+42,true);
      var nama=new TextDecoder('utf-8').decode(u8.subarray(p+46,p+46+nl));
      p+=46+nl+el+cl;
      if(nama.charAt(nama.length-1)==='/')continue;                 // folder
      if(BINER.test(nama)||FOLDER_ABAIKAN.test(nama)||(flag&1)||us>MAKS_PER*4){hasil.push({p:nama,lewati:true});continue;}
      total+=us;if(total>MAKS_ZIP_BYTE)throw new Error('isi ZIP terlalu besar');
      var ln=dv.getUint16(lo+26,true),le=dv.getUint16(lo+28,true),ds=lo+30+ln+le,data=u8.subarray(ds,ds+cs),isi;
      if(met===0)isi=data;
      else if(met===8){
        isi=new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      }else{hasil.push({p:nama,lewati:true});continue;}
      hasil.push({p:nama,u8:isi});
    }
    return hasil;
  }

  // ------------------------------------------------------------------ menerima berkas dari native

  function base64ke(b64){var bin=atob(b64),a=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);return a;}
  async function ambilBytes(id){
    var bagian=[],total=0;
    for(var i=0;;i++){
      var b64=Berkas.potong(id,i);
      if(!b64)break;
      var a=base64ke(b64);bagian.push(a);total+=a.length;
      if(i%8===7)await new Promise(function(r){setTimeout(r,0);});
    }
    var u8=new Uint8Array(total),pos=0;
    bagian.forEach(function(a){u8.set(a,pos);pos+=a.length;});
    return u8;
  }
  function jumlahKarakter(m){var t=0;m.forEach(function(c){t+=c.length;});return t;}
  function tambahTeks(nama,u8,peta,catat){
    var p=bersih(nama);
    if(!p||BINER.test(p)||FOLDER_ABAIKAN.test(p)){dilewati++;return;}
    var t;
    try{t=new TextDecoder('utf-8',{fatal:true}).decode(u8);}catch(e){dilewati++;return;}
    if(t.indexOf('\u0000')>=0||t.length>MAKS_PER){dilewati++;return;}
    if(!peta.has(p)&&(peta.size>=MAKS_BERKAS||jumlahKarakter(peta)+t.length>MAKS_TOTAL)){catat.batas=true;dilewati++;return;}
    peta.set(p,t);
  }

  window.nikoBerkasSiap=async function(js){
    var o;try{o=JSON.parse(js);}catch(e){return;}
    if(o.pesan)kabar(o.pesan,'#fbbf24');
    if(!o.berkas||!o.berkas.length)return;
    kabar('Membaca berkas…');
    var baru=new Map(proyek),catat={},galat=[];
    dilewati=0;
    for(var i=0;i<o.berkas.length;i++){
      var b=o.berkas[i];
      try{
        var u8=await ambilBytes(b.id);
        if(/\.zip$/i.test(b.nama)){
          var entri=await bacaZip(u8),paths=entri.map(function(x){return x.p;});
          // ZIP dari GitHub biasanya dibungkus satu folder: buang supaya jalurnya bersih
          var akar=paths.length?paths[0].split('/')[0]:'',serupa=paths.length>0&&paths.every(function(p){return p.indexOf('/')>0&&p.split('/')[0]===akar;});
          entri.forEach(function(x){
            if(x.lewati){dilewati++;return;}
            tambahTeks(serupa?x.p.slice(akar.length+1):x.p,x.u8,baru,catat);
          });
        }else{
          tambahTeks(b.nama,u8,baru,catat);
        }
      }catch(e){galat.push(b.nama+': '+(e&&e.message?e.message:'gagal dibaca'));}
      finally{try{Berkas.lepas(b.id);}catch(z){}}
    }
    proyek=baru;
    perbaruiChip();
    var ringkas='Terbaca '+proyek.size+' berkas teks.';
    if(dilewati)ringkas+=' '+dilewati+' dilewati (biner, terlalu besar, atau folder build).';
    if(catat.batas)ringkas+=' Batas jumlah/ukuran tercapai.';
    if(galat.length)ringkas+=' '+galat.join(' ');
    kabar(ringkas,galat.length||catat.batas?'#fbbf24':'#34d399');
  };

  // ------------------------------------------------------------------ strip di tab Programmer

  var strip,info,chip;
  function kabar(t,w){if(info){info.textContent=t;info.style.color=w||'var(--mut,#7f89aa)';}}
  function perbaruiChip(){
    if(!chip)return;
    chip.textContent='';
    if(!proyek.size){chip.style.display='none';return;}
    chip.style.display='inline-flex';
    chip.appendChild(mk('span',null,'📎 '+proyek.size+' berkas terlampir di setiap pesan'));
    var x=mk('button','border:none;background:none;color:#f87171;font:700 14px system-ui;padding:0 0 0 8px;cursor:pointer','✕');
    x.title='Lepas berkas';
    x.onclick=function(){proyek=new Map();dilewati=0;perbaruiChip();kabar('Berkas dilepas.');};
    chip.appendChild(x);
  }
  function pilihan(daftar,nilai,saat){
    var s=mk('select',SEL);
    daftar.forEach(function(d){var o=document.createElement('option');o.value=d[0];o.textContent=d[1];if(d[0]===nilai)o.selected=true;s.appendChild(o);});
    s.onchange=function(){saat(s.value);try{localStorage.setItem(KUNCI,JSON.stringify(preset));}catch(e){}};
    return s;
  }
  function buatStrip(){
    var tab=document.querySelector('button.mode');
    if(!tab||document.getElementById('nproyek'))return;
    strip=mk('div','display:none;flex-wrap:wrap;gap:6px;align-items:center;margin:8px 16px 0');
    strip.id='nproyek';
    strip.appendChild(pilihan(BAHASA,preset.b,function(v){preset.b=v;}));
    strip.appendChild(pilihan(GAYA,preset.g,function(v){preset.g=v;}));
    var btn=mk('button',BTN,'📎 Berkas');
    btn.title='Lampirkan ZIP proyek atau berkas kode';
    btn.onclick=function(){
      if(typeof Berkas==='undefined'){kabar('Pemilih berkas belum terpasang di aplikasi ini.','#f87171');return;}
      try{Berkas.pilih();}catch(e){kabar('Tidak bisa membuka pemilih berkas.','#f87171');}
    };
    strip.appendChild(btn);
    chip=mk('span','display:none;align-items:center;font:12px system-ui;color:var(--tx,#e9edfb);border:1px solid var(--line,#334155);border-radius:10px;padding:6px 10px');
    strip.appendChild(chip);
    info=mk('div','flex-basis:100%;font:12px system-ui;color:var(--mut,#7f89aa);min-height:0');
    strip.appendChild(info);
    tab.parentElement.insertAdjacentElement('afterend',strip);
    perbaruiChip();tampil();
  }
  function tampil(){if(strip)strip.style.display=modeSekarang()==='Programmer'?'flex':'none';}

  // ------------------------------------------------------------------ gabung hasil AI dengan proyek

  window.nikoZipGabung=function(files){
    if(!proyek.size)return null;
    var peta=new Map(proyek),ubah=0;
    files.forEach(function(f){
      var p=bersih(f.p);if(!p)return;
      if(peta.get(p)!==f.c)ubah++;
      peta.set(p,f.c);
    });
    var out=[];peta.forEach(function(c,p){out.push({p:p,c:c});});
    return {files:out,label:ubah+' diubah, '+out.length+' total'};
  };
  // Setelah ZIP tersimpan, proyek kerja ikut diperbarui supaya permintaan berikutnya memakai versi terbaru.
  window.nikoZipSelesai=function(files){
    if(!proyek.size)return;
    var baru=new Map();
    files.forEach(function(f){var p=bersih(f.p);if(p)baru.set(p,f.c);});
    proyek=baru;perbaruiChip();
  };

  // ------------------------------------------------------------------ pratinjau web

  function rakitHtml(files){
    var peta={};
    files.forEach(function(f){var p=bersih(f.p);if(p)peta[p]=f.c;});
    var utama=files.filter(function(f){return /(^|\/)index\.html?$/i.test(f.p);})[0]||files.filter(function(f){return /\.html?$/i.test(f.p);})[0];
    var dir=bersih(utama.p).indexOf('/')>=0?bersih(utama.p).replace(/\/[^\/]*$/,''):'';
    function cari(href){
      if(/^([a-z][a-z0-9+.-]*:)?\/\//i.test(href)||/^data:/i.test(href))return null;
      var q=gabungJalur(dir,href.split('#')[0].split('?')[0]);
      return Object.prototype.hasOwnProperty.call(peta,q)?peta[q]:null;
    }
    var h=utama.c;
    h=h.replace(/<link\b[^>]*>/gi,function(tag){
      if(!/rel=["']?stylesheet/i.test(tag))return tag;
      var m=/href=["']([^"']+)["']/i.exec(tag);if(!m)return tag;
      var c=cari(m[1]);return c==null?tag:'<style>\n'+c.replace(/<\/style/gi,'<\\/style')+'\n</style>';
    });
    h=h.replace(/<script\b([^>]*?)\bsrc=["']([^"']+)["']([^>]*)>\s*<\/script>/gi,function(tag,a,src){
      var c=cari(src);return c==null?tag:'<script>\n'+c.replace(/<\/script/gi,'<\\/script')+'\n<\/script>';
    });
    if(!/name=["']viewport["']/i.test(h)){
      var meta='<meta name="viewport" content="width=device-width,initial-scale=1">';
      h=/<head[^>]*>/i.test(h)?h.replace(/<head[^>]*>/i,function(m){return m+meta;}):meta+h;
    }
    return h;
  }

  window.nikoZipTambahan=function(bar,files,pesan){
    var punyaHtml=files.some(function(f){return /\.html?$/i.test(f.p);});
    if(!punyaHtml)return;
    var jalan=mk('button',BTN,'▶ Jalankan');
    var galat=mk('button',BTN,'🐞 Kirim galat ke AI');
    jalan.onclick=function(){
      if(typeof Jendela==='undefined'){pesan('Fitur pratinjau belum terpasang di aplikasi ini.','#f87171');return;}
      var r;try{r=Jendela.bukaHtml(rakitHtml(files),'Pratinjau');}catch(e){r='gagal';}
      if(r==='ok')pesan('Pratinjau dibuka di jendela mengambang. Kalau ada yang error, tekan 🐞.','#34d399');
      else if(r==='izin')pesan('Izin "Tampil di atas aplikasi lain" belum aktif (Pengaturan → Jendela Mengambang).','#fbbf24');
      else if(r==='besar')pesan('Kodenya terlalu besar untuk pratinjau.','#f87171');
      else pesan('Gagal membuka pratinjau.','#f87171');
    };
    galat.onclick=function(){
      var g=[];try{g=JSON.parse(Jendela.galatPratinjau());}catch(e){}
      if(!g.length){pesan('Belum ada galat tercatat. Jalankan dulu, coba fiturnya di jendela pratinjau, lalu tekan lagi.','#fbbf24');return;}
      if(typeof kirim!=='function'){pesan('Tidak bisa mengirim ke AI dari sini.','#f87171');return;}
      pesan('Galat dikirim ke AI…');
      kirim('Saat dijalankan, kode tadi menghasilkan galat berikut. Tolong perbaiki dan tulis ulang berkas yang berubah:\n'
        +g.join('\n')+'\n\nKode yang dijalankan:\n'+penanda(files,60000));
    };
    bar.insertBefore(galat,bar.children[1]||null);
    bar.insertBefore(jalan,bar.children[1]||null);
  };

  // ------------------------------------------------------------------ prompt: preset + lampiran

  window.addEventListener('load',function(){
    var awalan=window.__awalan;
    if(typeof awalan==='function'){
      window.__awalan=function(){
        var r=awalan.apply(this,arguments);
        if(modeSekarang()!=='Programmer')return r;
        var t='';
        if(preset.b)t+='bahasa atau teknologi yang dipakai: '+preset.b+'. ';
        if(preset.g)t+='gaya kode: '+preset.g+'. ';
        return t?r+'[Preferensi pengguna: '+t+'Ikuti kecuali pengguna meminta yang lain.] ':r;
      };
    }
    var minta=window.mintaJawaban;
    if(typeof minta==='function'){
      window.mintaJawaban=function(){
        var args=Array.prototype.slice.call(arguments);
        if(modeSekarang()==='Programmer'&&proyek.size){
          var daftar=[];proyek.forEach(function(c,p){daftar.push({p:p,c:c});});
          args[0]='[BERKAS PROYEK DARI PENGGUNA ('+daftar.length+' berkas), masing-masing dibatasi penanda === FILE: jalur === dan === END FILE ===. '
            +'Kalau diminta mengubah proyek, tulis ulang HANYA berkas yang berubah dengan penanda yang sama dan isi LENGKAP; berkas yang tidak berubah jangan ditulis ulang.]\n'
            +penanda(daftar)+'[AKHIR BERKAS PROYEK]\n\n'+(args[0]||'');
        }
        return minta.apply(this,args);
      };
    }
    buatStrip();
  });
  // Strip hanya tampil di tab Programmer: periksa setiap kali ada ketukan (mode diganti oleh klik tab)
  document.addEventListener('click',function(){setTimeout(tampil,0);},true);
  window.nikoProyekUji={bacaZip:bacaZip,rakitHtml:rakitHtml,bersih:bersih};
})();
FILE_5

echo "File ditulis: FloatingWindowService, FloatingBridge, BerkasBridge, BerkasPilihActivity, niko-zip.js, niko-proyek.js"

status=0
python3 - "$MAIN" "$INDEX" "$MANIFEST" <<'PY' || status=$?
import re, sys
main, index, manifest = sys.argv[1:4]
gagal = []
def baca(p):  return open(p, encoding='utf-8').read()
def tulis(p, s): open(p, 'w', encoding='utf-8').write(s)

# AndroidManifest.xml: deklarasi activity pemilih berkas
s = baca(manifest)
if 'BerkasPilihActivity' in s:
    print('Manifest: sudah terpasang, dilewati.')
elif '</application>' in s:
    akt = ('    <activity\n'
           '        android:name="com.nazril.asisten.BerkasPilihActivity"\n'
           '        android:exported="false"\n'
           '        android:theme="@android:style/Theme.Translucent.NoTitleBar"\n'
           '        android:configChanges="orientation|screenSize|keyboardHidden|screenLayout" />\n')
    s = s.replace('</application>', akt + '    </application>', 1)
    tulis(manifest, s); print('Manifest: activity BerkasPilihActivity ditambahkan.')
else:
    gagal.append('Manifest: tag </application> tidak ditemukan; tambahkan activity BerkasPilihActivity sendiri (theme Translucent.NoTitleBar, exported=false).')

# MainActivity.java: daftarkan jembatan "Berkas"
s = baca(main)
if 'new BerkasBridge(' in s:
    print('MainActivity: sudah terpasang, dilewati.')
else:
    m = None
    for nama in ('Zip', 'Jendela', 'Android'):
        m = re.search(r'([\w.]+)\s*\.addJavascriptInterface\([^;]*?"%s"\s*\)\s*;' % nama, s)
        if m: break
    if m:
        awal = s.rfind('\n', 0, m.start()) + 1
        indent = re.match(r'[ \t]*', s[awal:]).group(0)
        v = m.group(1)
        baris = '\n%s%s.addJavascriptInterface(new BerkasBridge(MainActivity.this, %s), "Berkas");' % (indent, v, v)
        s = s[:m.end()] + baris + s[m.end():]
        tulis(main, s); print('MainActivity: jembatan "Berkas" ditambahkan (variabel: %s).' % v)
    else:
        gagal.append('MainActivity: tidak menemukan addJavascriptInterface. Tambahkan sendiri:\n'
                     '   webView.addJavascriptInterface(new BerkasBridge(MainActivity.this, webView), "Berkas");')

# index.html: muat niko-proyek.js
s = baca(index)
if 'niko-proyek.js' in s:
    print('index.html: sudah terpasang, dilewati.')
else:
    for tag in ('<script src="niko-zip.js"></script>', '<script src="niko-jendela.js"></script>', '<script src="niko-privasi.js"></script>'):
        if tag in s:
            s = s.replace(tag, tag + '\n<script src="niko-proyek.js"></script>', 1)
            tulis(index, s); print('index.html: script niko-proyek.js ditambahkan.'); break
    else:
        gagal.append('index.html: tambahkan sendiri  <script src="niko-proyek.js"></script>  setelah niko-zip.js.')

if gagal:
    print('\nPERLU DIKERJAKAN MANUAL:')
    for g in gagal: print(' -', g)
    sys.exit(2)
PY

echo
echo "Selesai. Periksa:  cd $REPO && git status && git diff --stat"
echo "Lalu kirim:        git rm -f pasang-proyek.sh 2>/dev/null; git add -A && git commit -m 'Pratinjau, preset, dan impor proyek' && git push"
exit $status
