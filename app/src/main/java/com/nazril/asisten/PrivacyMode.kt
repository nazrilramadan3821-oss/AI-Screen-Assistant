package com.nazril.asisten

import android.content.Context

/**
 * Mode Privasi: daftar aplikasi yang TIDAK boleh dibaca/ditangkap AI.
 * Cara pakai:
 *  1. Di NikoAccess / AssistService, sebelum membaca layar atau mengirim screenshot:
 *       if (PrivacyMode.diblokir(this, rootInActiveWindow?.packageName?.toString())) return
 *  2. Di jembatan WebView (JavascriptInterface) tambahkan:
 *       @JavascriptInterface fun privasiDaftar() = PrivacyMode.daftarJson(ctx)
 *       @JavascriptInterface fun privasiSet(pkg: String, blok: Boolean) = PrivacyMode.set(ctx, pkg, blok)
 *  3. Di setelan (index.html) panggil Android.privasiDaftar() untuk menampilkan daftar aplikasi.
 */
object PrivacyMode {
    private const val PREF = "niko_privasi"
    private const val KEY = "diblokir"

    // Aplikasi sensitif yang diblokir secara bawaan (bisa diubah pengguna).
    private val BAWAAN = setOf(
        "com.whatsapp", "org.telegram.messenger",
        "com.bca.mobile", "id.co.bri.brimo", "com.bankmandiri.livin",
        "com.android.settings", "com.google.android.apps.authenticator2"
    )

    private fun prefs(c: Context) = c.getSharedPreferences(PREF, Context.MODE_PRIVATE)

    fun semua(c: Context): Set<String> =
        prefs(c).getStringSet(KEY, null)?.toSet() ?: BAWAAN

    fun diblokir(c: Context, pkg: String?): Boolean = pkg != null && pkg in semua(c)

    fun set(c: Context, pkg: String, blok: Boolean) {
        val s = semua(c).toMutableSet()
        if (blok) s.add(pkg) else s.remove(pkg)
        prefs(c).edit().putStringSet(KEY, s).apply()
    }

    fun daftarJson(c: Context): String =
        semua(c).joinToString(prefix = "[", postfix = "]") { "\"" + it.replace("\"", "") + "\"" }
}
