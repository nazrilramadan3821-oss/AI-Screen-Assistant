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
