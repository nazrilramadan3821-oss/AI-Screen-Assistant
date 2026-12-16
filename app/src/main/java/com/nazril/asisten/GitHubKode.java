package com.nazril.asisten;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Logika murni (tanpa Android) untuk editor GitHub: diff baris dan penerapan usulan AI. */
final class GitHubKode {
    private GitHubKode() {}

    /** Diff per baris: "- " dihapus, "+ " ditambah, "  " konteks. Kosong kalau sama. */
    static String diff(String lama, String baru) {
        if (lama.equals(baru)) return "";
        String[] a = lama.split("\n", -1), b = baru.split("\n", -1);
        int awal = 0;
        while (awal < a.length && awal < b.length && a[awal].equals(b[awal])) awal++;
        int ea = a.length, eb = b.length;
        while (ea > awal && eb > awal && a[ea - 1].equals(b[eb - 1])) { ea--; eb--; }
        int n = ea - awal, m = eb - awal;
        List<String> isi = new ArrayList<>();
        if ((long) n * m > 2_000_000L) {
            for (int i = awal; i < ea; i++) isi.add("- " + a[i]);
            for (int j = awal; j < eb; j++) isi.add("+ " + b[j]);
        } else {
            int[][] l = new int[n + 1][m + 1];
            for (int i = n - 1; i >= 0; i--)
                for (int j = m - 1; j >= 0; j--)
                    l[i][j] = a[awal + i].equals(b[awal + j]) ? l[i + 1][j + 1] + 1 : Math.max(l[i + 1][j], l[i][j + 1]);
            int i = 0, j = 0;
            while (i < n || j < m) {
                if (i < n && j < m && a[awal + i].equals(b[awal + j])) { isi.add("  " + a[awal + i]); i++; j++; }
                else if (j < m && (i == n || l[i][j + 1] > l[i + 1][j])) isi.add("+ " + b[awal + j++]);
                else isi.add("- " + a[awal + i++]);
            }
        }
        List<String> semua = new ArrayList<>();
        for (int k = Math.max(0, awal - 3); k < awal; k++) semua.add("  " + a[k]);
        semua.addAll(isi);
        for (int k = ea; k < Math.min(a.length, ea + 3); k++) semua.add("  " + a[k]);
        StringBuilder o = new StringBuilder("@@ mulai baris " + (Math.max(0, awal - 3) + 1) + " @@\n");
        for (int k = 0; k < semua.size(); k++) {
            boolean dekat = false;
            for (int d = Math.max(0, k - 3); d <= Math.min(semua.size() - 1, k + 3) && !dekat; d++) dekat = !semua.get(d).startsWith("  ");
            if (dekat) o.append(semua.get(k)).append('\n');
            else if (o.length() < 5 || !o.substring(o.length() - 4).equals("...\n")) o.append("...\n");
        }
        return o.toString();
    }

    private static final Pattern BLOK = Pattern.compile(
        "<<<<<<< CARI\\n(.*?)\\n?=======\\n(.*?)\\n?>>>>>>> GANTI", Pattern.DOTALL);

    /** Menerapkan blok CARI/GANTI dari AI. Semua blok harus cocok tepat satu kali, kalau tidak: dibatalkan. */
    static String terapkan(String isi, String jawaban) throws Exception {
        Matcher m = BLOK.matcher(jawaban.replace("\r\n", "\n"));
        String hasil = isi;
        int jumlah = 0;
        while (m.find()) {
            String cari = m.group(1), ganti = m.group(2);
            if (cari.isEmpty()) {
                if (!hasil.isEmpty()) throw new Exception("AI memberi blok CARI kosong");
                hasil = ganti;
            } else {
                int p = hasil.indexOf(cari);
                if (p < 0) throw new Exception("Bagian yang mau diganti AI tidak ditemukan di file");
                if (hasil.indexOf(cari, p + 1) >= 0) throw new Exception("Bagian yang mau diganti AI muncul lebih dari sekali");
                hasil = hasil.substring(0, p) + ganti + hasil.substring(p + cari.length());
            }
            jumlah++;
        }
        if (jumlah == 0) throw new Exception("AI tidak memberi usulan perubahan:\n" + jawaban);
        return hasil;
    }

    private static final Pattern TEKS = Pattern.compile(
        ".*\\.(java|kt|kts|js|mjs|ts|jsx|tsx|html|htm|css|scss|py|md|txt|xml|json|gradle|toml|yml|yaml|dart|php|c|h|cpp|go|rs|sh)$");
    private static final Pattern RAHASIA = Pattern.compile(
        "(^|/)(\\.|node_modules/|build/|dist/|vendor/)|secret|credential|password|token|keystore|google-services|service-?account|package-lock|\\.min\\.");

    /** File yang boleh dipilih mode otomatis: teks/kode biasa, bukan file rahasia, hasil build, atau file tersembunyi (.env, .github). */
    static boolean bolehOtomatis(String p) {
        if (!jalurAman(p)) return false;
        String t = p.toLowerCase(java.util.Locale.ROOT);
        return TEKS.matcher(t).matches() && !RAHASIA.matcher(t).find();
    }

    /** Jalur pilihan AI, hanya yang benar-benar ada di daftar, tanpa duplikat, paling banyak maks. */
    static List<String> pilihan(String jawaban, java.util.Collection<String> ada, int maks) {
        List<String> o = new ArrayList<>();
        for (String baris : jawaban.split("\n")) {
            String p = baris.trim().replaceAll("^(?:[-*]|\\d+[.)])\\s*", "").replace("`", "").trim();
            if (ada.contains(p) && !o.contains(p) && o.size() < maks) o.add(p);
        }
        return o;
    }

    static boolean jalurAman(String p) {
        if (p == null || p.isEmpty() || p.startsWith("/") || p.endsWith("/") || p.contains("\\")) return false;
        for (String s : p.split("/", -1)) if (s.isEmpty() || s.equals(".") || s.equals("..")) return false;
        return true;
    }
}
