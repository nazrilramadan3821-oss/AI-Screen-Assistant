// Tempel DI DALAM kelas jembatan WebView kamu (yang sudah punya @JavascriptInterface
// seperti bukaTautan / akun). Tidak butuh izin tambahan di AndroidManifest.
//
// Import yang dibutuhkan di atas file:
//   import android.content.Intent;
//   import android.provider.CalendarContract;
//   import android.webkit.JavascriptInterface;
//   import android.widget.Toast;

@JavascriptInterface
public void buatPengingat(final String judul, final long mulai) {
    // "context" = Context/Activity/Service yang dipakai kelas ini. Ganti kalau namanya lain.
    Intent i = new Intent(Intent.ACTION_INSERT)
            .setData(CalendarContract.Events.CONTENT_URI)
            .putExtra(CalendarContract.Events.TITLE, judul)
            .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, mulai)
            .putExtra(CalendarContract.EXTRA_EVENT_END_TIME, mulai + 60L * 60 * 1000)
            .putExtra(CalendarContract.Events.HAS_ALARM, 1)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); // wajib kalau dipanggil dari Service
    try {
        context.startActivity(i);
    } catch (Exception e) {
        Toast.makeText(context, "Aplikasi kalender tidak ditemukan", Toast.LENGTH_SHORT).show();
    }
}
