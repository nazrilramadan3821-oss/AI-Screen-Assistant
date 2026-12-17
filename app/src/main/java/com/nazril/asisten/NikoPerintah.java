package com.nazril.asisten;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Mengenali perintah tindakan dari kalimat pengguna. Logika murni; null = pertanyaan biasa untuk AI. */
final class NikoPerintah {
    enum Jenis { PROYEK, GITHUB, CARI_PROYEK, SITUS, APLIKASI }

    final Jenis jenis;
    final String nilai;

    private NikoPerintah(Jenis j, String n) { jenis = j; nilai = n; }

    private static final Pattern AWALAN = Pattern.compile("^(?:(?:hai|hey|halo)\\s+)?(?:(?:niko|nico)[,\\s]+)?(?:tolong\\s+|coba\\s+)?");
    private static final Pattern GITHUB = Pattern.compile("^(?:buka|lihat)\\s+(?:github|repo|repositori|repository)(?:\\s+(?:saya|ku))?$");
    private static final Pattern CARI = Pattern.compile("^(?:cari|buka)\\s+(?:proyek|projek|repo)\\s+(.+)$");
    private static final Pattern FILE = Pattern.compile("^(?:baca|buka|edit)\\s+file\\s+(?:di|dari)\\s+(?:repo\\s+|github\\s+)?(.+)$");
    private static final Pattern DOMAIN = Pattern.compile("^buka\\s+(?:situs\\s+|web\\s+|website\\s+)?((?:https://)?(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\\.)+[a-z]{2,}(?:/\\S*)?)$", Pattern.CASE_INSENSITIVE);
    private static final Pattern APP = Pattern.compile("^buka(?:kan)?\\s+(aplikasi\\s+|app\\s+|apk\\s+)(.+)$");

    static NikoPerintah baca(String teks) {
        if (teks == null || teks.length() > 200 || teks.contains("\n")) return null;
        String asli = teks.trim().replaceAll("[.!]+$", "");
        Matcher a = AWALAN.matcher(asli.toLowerCase(Locale.ROOT));
        if (a.find()) asli = asli.substring(a.end());
        String t = asli.toLowerCase(Locale.ROOT).replace(" titik ", ".");
        Matcher m;
        if (t.matches("^(?:buat|bikin|buka)\\s+(?:proyek|projek)(?:\\s+baru)?$")) return new NikoPerintah(Jenis.PROYEK, "");
        if (GITHUB.matcher(t).matches()) return new NikoPerintah(Jenis.GITHUB, "");
        if ((m = FILE.matcher(t)).matches()) return new NikoPerintah(Jenis.CARI_PROYEK, m.group(1));
        if ((m = CARI.matcher(t)).matches()) return new NikoPerintah(Jenis.CARI_PROYEK, m.group(1));
        if ((m = DOMAIN.matcher(asli.replace(" titik ", "."))).matches()) {
            String u = m.group(1);
            return new NikoPerintah(Jenis.SITUS, u.toLowerCase(Locale.ROOT).startsWith("https://") ? "https://" + u.substring(8) : "https://" + u);
        }
        if ((m = APP.matcher(t)).matches()) return new NikoPerintah(Jenis.APLIKASI, m.group(2).trim());
        return null;
    }
}
