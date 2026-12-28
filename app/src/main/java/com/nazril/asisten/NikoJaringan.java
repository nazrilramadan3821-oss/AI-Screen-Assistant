package com.nazril.asisten;

import android.app.Application;
import android.content.Context;
import android.net.ConnectivityManager;
import android.net.LinkProperties;
import android.net.Network;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import androidx.webkit.ProxyConfig;
import androidx.webkit.ProxyController;
import androidx.webkit.WebViewFeature;

import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Proxy;
import java.net.ProxySelector;
import java.net.Socket;
import java.net.SocketAddress;
import java.net.URI;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.Executor;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;

/**
 * Menangani DNS operator yang memblokir workers.dev.
 * Saat dibuka dan tiap jaringan berganti, aplikasi mengetes DNS bawaan HP. Kalau gagal tetapi
 * jalur DoH bisa, host milik sendiri (Java dan WebView) dialihkan lewat NikoProxy yang mencari
 * IP lewat DoH. Kalau DNS normal, tidak ada yang berubah.
 */
final class NikoJaringan {
    private static final String TAG = "NikoJaringan";
    private static final String HOST_CEK = "niko-gemini.nazril-niko.workers.dev";
    private static final String PREF = "niko_jaringan";
    private static final String KUNCI = "dns_bermasalah";

    private static final NikoProxy PROXY = new NikoProxy();
    private static final ScheduledExecutorService JADWAL = Executors.newSingleThreadScheduledExecutor(r -> {
        Thread t = new Thread(r, "niko-jaringan");
        t.setDaemon(true);
        return t;
    });

    private static volatile boolean aktif;
    private static volatile int port;
    private static ScheduledFuture<?> tertunda;
    private static Application app;
    private static boolean sudahMulai;

    private NikoJaringan() {}

    static int portProxy() { return port; }

    static synchronized void mulai(Application a) {
        if (sudahMulai) return;
        sudahMulai = true;
        app = a;
        try {
            port = PROXY.start();
        } catch (Throwable t) {
            Log.w(TAG, "Proxy lokal gagal dijalankan", t);
            return;
        }
        pasangSelector();
        aktif = a.getSharedPreferences(PREF, Context.MODE_PRIVATE).getBoolean(KUNCI, false);
        if (aktif) terapkanWebView(true);
        daftarPantau(a);
        jadwalkanPeriksa(0);
    }

    private static void pasangSelector() {
        final ProxySelector lama = ProxySelector.getDefault();
        ProxySelector.setDefault(new ProxySelector() {
            @Override
            public List<Proxy> select(URI uri) {
                try {
                    if (aktif && port > 0 && uri != null && "https".equalsIgnoreCase(uri.getScheme())
                            && NikoDns.milikSendiri(uri.getHost())) {
                        List<Proxy> p = new ArrayList<>();
                        p.add(new Proxy(Proxy.Type.HTTP, new InetSocketAddress(
                                InetAddress.getByAddress(new byte[]{127, 0, 0, 1}), port)));
                        p.add(Proxy.NO_PROXY);
                        return p;
                    }
                } catch (Throwable ignored) {}
                if (lama != null) return lama.select(uri);
                return Collections.singletonList(Proxy.NO_PROXY);
            }

            @Override
            public void connectFailed(URI uri, SocketAddress sa, IOException ioe) {
                if (lama != null) lama.connectFailed(uri, sa, ioe);
            }
        });
    }

    private static void daftarPantau(Application a) {
        try {
            ConnectivityManager cm = (ConnectivityManager) a.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return;
            cm.registerDefaultNetworkCallback(new ConnectivityManager.NetworkCallback() {
                @Override public void onAvailable(Network n) { jadwalkanPeriksa(1500); }
                @Override public void onLinkPropertiesChanged(Network n, LinkProperties lp) { jadwalkanPeriksa(1500); }
            });
        } catch (Throwable t) {
            Log.w(TAG, "Pantau jaringan tidak aktif", t);
        }
    }

    private static synchronized void jadwalkanPeriksa(long tundaMs) {
        if (tertunda != null) tertunda.cancel(false);
        tertunda = JADWAL.schedule(NikoJaringan::periksa, tundaMs, TimeUnit.MILLISECONDS);
    }

    private static void periksa() {
        try {
            boolean ok = tlsOk(HOST_CEK, null);
            if (!ok) {
                try { Thread.sleep(1000); } catch (InterruptedException ignored) {}
                ok = tlsOk(HOST_CEK, null);
            }
            if (ok) {
                setAktif(false);
                return;
            }
            // DNS bawaan gagal. Cek jalur DoH supaya beda dengan HP yang memang offline.
            NikoDns.lupakan(HOST_CEK);
            List<InetAddress> d = NikoDns.doh(HOST_CEK);
            boolean dohOk = false;
            for (int i = 0; i < d.size() && i < 3 && !dohOk; i++) dohOk = tlsOk(HOST_CEK, d.get(i));
            if (dohOk) setAktif(true);
        } catch (Throwable t) {
            Log.w(TAG, "Pengecekan jaringan gagal", t);
        }
    }

    /** Handshake TLS ke host. ip == null berarti pakai DNS bawaan HP. */
    private static boolean tlsOk(String host, InetAddress ip) {
        try (Socket mentah = new Socket()) {
            InetSocketAddress tujuan = ip == null ? new InetSocketAddress(host, 443) : new InetSocketAddress(ip, 443);
            if (tujuan.isUnresolved()) return false;
            mentah.connect(tujuan, 4000);
            mentah.setSoTimeout(4000);
            SSLSocketFactory f = (SSLSocketFactory) SSLSocketFactory.getDefault();
            try (SSLSocket s = (SSLSocket) f.createSocket(mentah, host, 443, true)) {
                s.startHandshake();
                return HttpsURLConnection.getDefaultHostnameVerifier().verify(host, s.getSession());
            }
        } catch (Exception e) {
            return false;
        }
    }

    private static synchronized void setAktif(boolean b) {
        boolean berubah = aktif != b;
        aktif = b;
        app.getSharedPreferences(PREF, Context.MODE_PRIVATE).edit().putBoolean(KUNCI, b).apply();
        if (!berubah) return;
        Log.i(TAG, b ? "DNS operator bermasalah, jalur DoH lokal aktif" : "DNS normal, jalur biasa");
        terapkanWebView(b);
    }

    private static void terapkanWebView(final boolean nyala) {
        new Handler(Looper.getMainLooper()).post(() -> {
            try {
                if (!WebViewFeature.isFeatureSupported(WebViewFeature.PROXY_OVERRIDE)) return;
                Executor langsung = Runnable::run;
                if (nyala) {
                    ProxyConfig.Builder pb = new ProxyConfig.Builder();
                    if (WebViewFeature.isFeatureSupported(WebViewFeature.PROXY_OVERRIDE_REVERSE_BYPASS)) {
                        // WebSocket (wss, dipakai mabar) mengabaikan aturan MATCH_HTTPS kalau ada aturan
                        // "semua skema", jadi proxy dibuat untuk semua skema tetapi hanya untuk host sendiri.
                        pb.addProxyRule("http://127.0.0.1:" + port).addDirect()
                                .addBypassRule("*.workers.dev")
                                .addBypassRule("*.pages.dev")
                                .setReverseBypassEnabled(true);
                    } else {
                        pb.addProxyRule("http://127.0.0.1:" + port, ProxyConfig.MATCH_HTTPS).addDirect();
                    }
                    ProxyConfig cfg = pb.build();
                    ProxyController.getInstance().setProxyOverride(cfg, langsung, () -> {});
                } else {
                    ProxyController.getInstance().clearProxyOverride(langsung, () -> {});
                }
            } catch (Throwable t) {
                Log.w(TAG, "Proxy WebView gagal diatur", t);
            }
        });
    }
}
