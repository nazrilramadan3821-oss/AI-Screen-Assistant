package com.nazril.asisten;

import java.io.FileNotFoundException;
import java.io.IOException;
import java.net.ConnectException;
import java.net.SocketTimeoutException;
import java.net.UnknownHostException;
import javax.net.ssl.SSLException;

/** Mengubah pesan galat berbahasa Inggris (dari Android, Java, GitHub, server) menjadi bahasa Indonesia yang jelas. */
final class Pesan {
    private Pesan() {}

    /** Pesan Indonesia untuk sebuah galat. Pesan yang sudah berbahasa Indonesia dibiarkan apa adanya. */
    static String indo(Throwable e) {
        if (e == null) return "Terjadi kesalahan yang tidak diketahui.";
        if (e instanceof UnknownHostException) return "Tidak bisa terhubung ke internet atau alamat server tidak ditemukan. Periksa koneksimu.";
        if (e instanceof SocketTimeoutException) return "Server terlalu lama menjawab. Coba lagi sebentar lagi.";
        if (e instanceof ConnectException) return "Tidak bisa tersambung ke server. Periksa koneksi internetmu.";
        if (e instanceof SSLException) return "Sambungan aman gagal dibuat. Periksa tanggal dan jam di HP, atau koneksimu.";
        if (e instanceof FileNotFoundException) return "File atau folder tidak ditemukan.";
        if (e instanceof SecurityException) return "Izin ditolak oleh sistem Android.";
        if (e instanceof OutOfMemoryError) return "Memori HP tidak cukup untuk pekerjaan ini.";
        String m = e.getMessage();
        if (m == null || m.trim().isEmpty()) return e instanceof IOException ? "Gagal membaca atau menulis data." : "Terjadi kesalahan yang tidak diketahui.";
        return indo(m);
    }

    /** Menerjemahkan potongan pesan Inggris yang umum. Pesan lain dikembalikan tanpa diubah. */
    static String indo(String m) {
        if (m == null) return "";
        String l = m.toLowerCase();
        if (l.contains("unable to resolve host") || l.contains("no address associated")) return "Tidak bisa terhubung ke internet. Periksa koneksimu.";
        if (l.contains("timeout") || l.contains("timed out")) return "Waktu habis. Server terlalu lama menjawab, coba lagi.";
        if (l.contains("connection refused") || l.contains("failed to connect")) return "Sambungan ke server ditolak atau gagal.";
        if (l.contains("connection reset") || l.contains("unexpected end of stream") || l.contains("software caused connection abort")) return "Sambungan terputus di tengah jalan. Coba lagi.";
        if (l.contains("permission denied") || l.contains("eacces")) return "Izin ditolak. Aplikasi tidak boleh mengakses ini.";
        if (l.contains("no such file") || l.contains("enoent")) return "File atau folder tidak ditemukan.";
        if (l.contains("no space left") || l.contains("enospc")) return "Penyimpanan HP penuh.";
        if (l.contains("read-only file system") || l.contains("erofs")) return "Lokasi ini hanya bisa dibaca, tidak bisa ditulis.";
        if (l.contains("file exists") || l.contains("eexist")) return "File atau folder dengan nama itu sudah ada.";
        if (l.contains("is a directory") || l.contains("eisdir")) return "Ini folder, bukan file.";
        if (l.contains("not a directory") || l.contains("enotdir")) return "Ini file, bukan folder.";
        if (l.contains("bad credentials")) return "Token GitHub salah atau sudah kedaluwarsa.";
        if (l.contains("validation failed")) return "GitHub menolak data yang dikirim (data tidak sah atau sudah ada).";
        if (l.contains("not found")) return "Tidak ditemukan.";
        if (l.contains("rate limit")) return "Batas permintaan tercapai. Tunggu beberapa menit lalu coba lagi.";
        if (l.contains("resource not accessible")) return "Token tidak punya izin yang cukup untuk langkah ini.";
        if (l.contains("already exists")) return "Sudah ada.";
        if (l.contains("invalid") && l.contains("json")) return "Jawaban server tidak bisa dibaca (format tidak sah).";
        if (l.contains("unauthorized")) return "Tidak diizinkan. Masuk atau periksa kunci aksesnya.";
        if (l.contains("forbidden")) return "Akses dilarang.";
        if (l.contains("internal server error") || l.contains("bad gateway") || l.contains("service unavailable")) return "Server sedang bermasalah. Coba lagi nanti.";
        return m;
    }
}
