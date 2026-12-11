package com.nazril.asisten;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/**
 * Pembuat ZIP murni Java (tanpa kelas Android) supaya mudah diuji.
 * Teks dari AI tidak boleh dipercaya: jalur file dibersihkan agar tidak bisa keluar dari
 * folder tujuan saat ZIP diekstrak ("zip slip"), dan jumlah/ukuran dibatasi.
 */
final class ZipUtil {

    static final int MAKS_FILE = 200;
    static final long MAKS_BYTE = 8L * 1024 * 1024;
    private static final int MAKS_JALUR = 200;

    private ZipUtil() {
    }

    /** Mengembalikan jalur relatif yang aman ("src/Main.java"), atau null kalau tidak valid. */
    static String bersihkanJalur(String p) {
        if (p == null) return null;
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < p.length(); i++) {
            char c = p.charAt(i);
            if (c < 0x20 || c == 0x7f) continue;      // buang karakter kontrol
            if (c == '\\') c = '/';
            if ("<>:\"|?*".indexOf(c) >= 0) c = '_';   // karakter terlarang di Windows
            b.append(c);
        }
        String[] bagian = b.toString().trim().split("/");
        StringBuilder out = new StringBuilder();
        for (String s : bagian) {
            s = s.trim();
            if (s.isEmpty() || s.equals(".")) continue;
            if (s.equals("..")) return null;           // menolak, bukan memperbaiki
            if (out.length() > 0) out.append('/');
            out.append(s);
        }
        if (out.length() == 0 || out.length() > MAKS_JALUR) return null;
        return out.toString();
    }

    /** Nama berkas ZIP yang aman; selalu berakhiran .zip. */
    static String bersihkanNamaZip(String n) {
        String dasar = n == null ? "" : n.trim();
        if (dasar.toLowerCase().endsWith(".zip")) dasar = dasar.substring(0, dasar.length() - 4);
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < dasar.length() && b.length() < 60; i++) {
            char c = dasar.charAt(i);
            if (Character.isLetterOrDigit(c) || c == ' ' || c == '.' || c == '_' || c == '-') b.append(c);
        }
        String hasil = b.toString().trim();
        while (hasil.startsWith(".")) hasil = hasil.substring(1);
        if (hasil.isEmpty()) hasil = "proyek";
        return hasil + ".zip";
    }

    /**
     * @param berkas daftar pasangan {jalur, isi}. Jalur yang sama dua kali: yang terakhir dipakai.
     * @throws IllegalArgumentException kalau kosong, terlalu banyak, terlalu besar, atau jalur tidak valid
     */
    static byte[] buat(List<String[]> berkas) throws IOException {
        Map<String, byte[]> peta = new LinkedHashMap<>();
        long total = 0;
        for (String[] f : berkas) {
            String jalur = bersihkanJalur(f[0]);
            if (jalur == null) throw new IllegalArgumentException("Jalur file tidak valid: " + f[0]);
            byte[] isi = (f[1] == null ? "" : f[1]).getBytes(StandardCharsets.UTF_8);
            peta.remove(jalur);
            peta.put(jalur, isi);
        }
        if (peta.isEmpty()) throw new IllegalArgumentException("Tidak ada file untuk disimpan.");
        if (peta.size() > MAKS_FILE) throw new IllegalArgumentException("Terlalu banyak file (maks " + MAKS_FILE + ").");
        for (byte[] b : peta.values()) total += b.length;
        if (total > MAKS_BYTE) throw new IllegalArgumentException("Ukuran total melebihi 8 MB.");

        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        ZipOutputStream zos = new ZipOutputStream(bos, StandardCharsets.UTF_8);
        try {
            for (Map.Entry<String, byte[]> e : peta.entrySet()) {
                ZipEntry ze = new ZipEntry(e.getKey());
                zos.putNextEntry(ze);
                zos.write(e.getValue());
                zos.closeEntry();
            }
        } finally {
            zos.close();
        }
        return bos.toByteArray();
    }
}
