package com.nazril.asisten;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.webkit.WebView;
import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.auth.api.signin.GoogleSignInOptions;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.tasks.Tasks;
import com.google.firebase.auth.AuthCredential;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;
import com.google.firebase.auth.GoogleAuthProvider;
import com.google.firebase.firestore.DocumentSnapshot;
import com.google.firebase.firestore.FirebaseFirestore;
import com.google.firebase.firestore.SetOptions;
import java.lang.ref.WeakReference;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import org.json.JSONObject;

public class NikoLogin {
  static final int RC = 9101;
  private static final String[] KUNCI = { "nama", "ukuran", "jeda", "riwayat_bola" };
  private static WeakReference<WebView> halaman;
  private static SharedPreferences.OnSharedPreferenceChangeListener pantau;
  private static boolean menerapkan = false;

  private static void js(final String kode) {
    final WebView v = halaman == null ? null : halaman.get();
    if (v == null) return;
    v.post(new Runnable() { public void run() { try { v.evaluateJavascript(kode, null); } catch (Exception e) { } } });
  }

  private static void lapor(String pesan) { js("nikoLoginError(" + JSONObject.quote(pesan) + ")"); }

  private static GoogleSignInOptions opsi(Activity a) {
    int id = a.getResources().getIdentifier("default_web_client_id", "string", a.getPackageName());
    if (id == 0) return null;
    return new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
      .requestIdToken(a.getString(id)).requestEmail().build();
  }

  public static String akun(Context c, WebView w) {
    halaman = new WeakReference<WebView>(w);
    try { gantiData(c); pasang(c); return info(c); } catch (Throwable e) { return "{\"masuk\":false}"; }
  }

  static String info(Context c) {
    try {
      JSONObject o = new JSONObject();
      FirebaseUser u = FirebaseAuth.getInstance().getCurrentUser();
      if (u == null) { o.put("masuk", false); return o.toString(); }
      o.put("masuk", true);
      o.put("nama", u.getDisplayName() == null ? "" : u.getDisplayName());
      o.put("email", u.getEmail() == null ? "" : u.getEmail());
      o.put("foto", u.getPhotoUrl() == null ? "" : u.getPhotoUrl().toString());
      SharedPreferences sp = c.getApplicationContext().getSharedPreferences("p", Context.MODE_PRIVATE);
      JSONObject p = new JSONObject();
      for (String k : new String[]{ "nama", "ukuran", "jeda" }) p.put(k, sp.getString(k, ""));
      o.put("pref", p);
      return o.toString();
    } catch (Throwable e) { return "{\"masuk\":false}"; }
  }

  // Token login untuk server. Jangan dipanggil dari thread utama.
  public static String token() {
    try {
      FirebaseUser u = FirebaseAuth.getInstance().getCurrentUser();
      if (u == null) return "";
      String t = Tasks.await(u.getIdToken(false), 15, TimeUnit.SECONDS).getToken();
      return t == null ? "" : t;
    } catch (Exception e) { return ""; }
  }

  public static void mulai(final Activity a, WebView w) {
    halaman = new WeakReference<WebView>(w);
    a.runOnUiThread(new Runnable() { public void run() {
      try {
        GoogleSignInOptions o = opsi(a);
        if (o == null) { lapor("Konfigurasi Google belum ada di aplikasi ini."); return; }
        a.startActivityForResult(GoogleSignIn.getClient(a, o).getSignInIntent(), RC);
      } catch (Throwable e) { lapor("Gagal memulai login: " + Pesan.indo(e)); }
    }});
  }

  public static void hasil(final Activity a, int rc, Intent d) {
    if (rc != RC) return;
    try {
      GoogleSignInAccount ak = GoogleSignIn.getSignedInAccountFromIntent(d).getResult(ApiException.class);
      AuthCredential cr = GoogleAuthProvider.getCredential(ak.getIdToken(), null);
      FirebaseAuth.getInstance().signInWithCredential(cr).addOnCompleteListener(t -> {
        if (t.isSuccessful()) gantiData(a);
        if (t.isSuccessful()) sinkron(a, () -> js("nikoLoginUpdate(" + JSONObject.quote(info(a)) + ")"));
        else lapor("Login ke Firebase gagal: " + (t.getException() == null ? "" : Pesan.indo(t.getException())));
      });
    } catch (ApiException e) {
      int s = e.getStatusCode();
      lapor(s == 12501 ? "Login dibatalkan." : s == 10 ? "Konfigurasi tidak cocok (kode 10): cek SHA-1 dan google-services.json." : "Login gagal (kode " + s + ").");
    } catch (Throwable e) { lapor("Login gagal: " + Pesan.indo(e)); }
  }

  public static void keluar(final Activity a, WebView w) {
    halaman = new WeakReference<WebView>(w);
    try { FirebaseAuth.getInstance().signOut(); } catch (Throwable e) { }
    a.runOnUiThread(new Runnable() { public void run() {
      gantiData(a);
      try { GoogleSignInOptions o = opsi(a); if (o != null) GoogleSignIn.getClient(a, o).signOut(); } catch (Throwable e) { }
      js("nikoLoginUpdate(" + JSONObject.quote("{\"masuk\":false}") + ")");
    }});
  }

  // Pasang data milik akun yang sekarang. Pemantau dilepas dulu supaya data akun lain tidak terunggah.
  private static synchronized void gantiData(Context c) {
    if (pantau != null) {
      c.getApplicationContext().getSharedPreferences("p", Context.MODE_PRIVATE).unregisterOnSharedPreferenceChangeListener(pantau);
      pantau = null;
    }
    DataAkun.selaraskan(c);
  }

  private static void sinkron(final Activity a, final Runnable selesai) {
    final FirebaseUser u = FirebaseAuth.getInstance().getCurrentUser();
    final SharedPreferences sp = a.getApplicationContext().getSharedPreferences("p", Context.MODE_PRIVATE);
    if (u == null) { selesai.run(); return; }
    FirebaseFirestore.getInstance().collection("users").document(u.getUid()).get().addOnCompleteListener(t -> {
      try {
        if (t.isSuccessful() && t.getResult() != null && t.getResult().exists()) {
          DocumentSnapshot doc = t.getResult();
          menerapkan = true;
          SharedPreferences.Editor ed = sp.edit();
          for (String k : KUNCI) { String v = doc.getString(k); if (v != null) ed.putString(k, v); }
          ed.apply();
        } else if (t.isSuccessful()) {
          unggah(sp, null);
        } else {
          lapor("Gagal membaca data akun: " + (t.getException() == null ? "" : Pesan.indo(t.getException())));
        }
      } catch (Throwable e) { lapor("Sinkron gagal: " + Pesan.indo(e)); }
      menerapkan = false;
      pasang(a);
      selesai.run();
    });
  }

  private static synchronized void pasang(Context c) {
    if (pantau != null) return;
    SharedPreferences sp = c.getApplicationContext().getSharedPreferences("p", Context.MODE_PRIVATE);
    pantau = (s, k) -> {
      if (menerapkan || k == null) return;
      for (String x : KUNCI) if (x.equals(k)) { unggah(s, k); return; }
    };
    sp.registerOnSharedPreferenceChangeListener(pantau);
  }

  private static void unggah(SharedPreferences sp, String hanya) {
    try {
      FirebaseUser u = FirebaseAuth.getInstance().getCurrentUser();
      if (u == null) return;
      Map<String, Object> m = new HashMap<String, Object>();
      for (String k : KUNCI) {
        if (hanya != null && !hanya.equals(k)) continue;
        String v = sp.getString(k, null);
        if (v != null) m.put(k, v);
      }
      if (m.isEmpty()) return;
      m.put("diubah", System.currentTimeMillis());
      FirebaseFirestore.getInstance().collection("users").document(u.getUid()).set(m, SetOptions.merge());
    } catch (Throwable e) { }
  }
}
