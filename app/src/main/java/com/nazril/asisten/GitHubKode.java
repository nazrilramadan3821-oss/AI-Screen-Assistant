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
                if (p < 0) {   // AI sering meleset di spasi atau indentasi: coba cocokkan per baris tanpa memedulikan spasi
                    String lenggang = cocokLonggar(hasil, cari, ganti);
                    if (lenggang == null) throw new Exception("Bagian yang mau diganti AI tidak ditemukan di file");
                    hasil = lenggang;
                    jumlah++;
                    continue;
                }
                if (hasil.indexOf(cari, p + 1) >= 0) throw new Exception("Bagian yang mau diganti AI muncul lebih dari sekali");
                hasil = hasil.substring(0, p) + ganti + hasil.substring(p + cari.length());
            }
            jumlah++;
        }
        if (jumlah == 0) throw new Exception("AI tidak memberi usulan perubahan:\n" + jawaban);
        return hasil;
    }

    private static String rapat(String x) { return x.trim().replaceAll("\\s+", " "); }

    /** Cocok per baris tanpa memedulikan spasi/indentasi; harus tepat satu tempat. null = tidak ketemu atau ambigu. */
    static String cocokLonggar(String isi, String cari, String ganti) {
        String[] L = isi.split("\n", -1), C = cari.split("\n", -1);
        int a = 0, z = C.length;
        while (a < z && C[a].trim().isEmpty()) a++;
        while (z > a && C[z - 1].trim().isEmpty()) z--;
        int n = z - a;
        if (n <= 0) return null;
        int ketemu = -1;
        for (int i = 0; i + n <= L.length; i++) {
            boolean cocok = true;
            for (int j = 0; j < n && cocok; j++) cocok = rapat(L[i + j]).equals(rapat(C[a + j]));
            if (cocok) { if (ketemu >= 0) return null; ketemu = i; }
        }
        if (ketemu < 0) return null;
        String lead = L[ketemu].substring(0, L[ketemu].length() - L[ketemu].replaceAll("^\\s+", "").length());
        if (!lead.isEmpty() && C[a].equals(C[a].replaceAll("^\\s+", ""))) {   // AI membuang indentasi: pasang lagi
            StringBuilder g = new StringBuilder();
            String[] gl = ganti.split("\n", -1);
            for (int i = 0; i < gl.length; i++) g.append(i > 0 ? "\n" : "").append(gl[i].isEmpty() ? "" : lead + gl[i]);
            ganti = g.toString();
        }
        StringBuilder o = new StringBuilder();
        for (int i = 0; i < ketemu; i++) o.append(L[i]).append('\n');
        o.append(ganti);
        for (int i = ketemu + n; i < L.length; i++) o.append('\n').append(L[i]);
        return o.toString();
    }

    private static final Pattern TEKS = Pattern.compile(
        ".*\\.(java|kt|kts|js|mjs|ts|jsx|tsx|html|htm|xhtml|svg|vue|svelte|css|scss|py|md|txt|xml|json|gradle|toml|yml|yaml|dart|php|c|h|cpp|go|rs|sh)$");
    private static final Pattern RAHASIA = Pattern.compile(
        "(^|/)(\\.|node_modules/|build/|dist/|vendor/)|\\.(gradle|kts|sh)$|(^|/)package\\.json$|secret|credential|password|token|keystore|google-services|service-?account|package-lock|\\.min\\.");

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

    /** File kecil dikembalikan utuh. File besar: hanya baris di sekitar kata kunci. null = tidak ada bagian yang cocok. */
    static String potong(String isi, List<String> kunci, int maks) {
        if (isi.length() <= maks) return isi;
        String[] b = isi.split("\n", -1);
        boolean[] ambil = new boolean[b.length];
        int total = 0;
        for (String k : kunci) {
            String q = k.toLowerCase(java.util.Locale.ROOT);
            if (q.length() < 3) continue;
            for (int i = 0; i < b.length; i++) {
                if (!b[i].toLowerCase(java.util.Locale.ROOT).contains(q)) continue;
                int a = Math.max(0, i - 25), z = Math.min(b.length - 1, i + 25), tambah = 0;
                for (int x = a; x <= z; x++) if (!ambil[x]) tambah += b[x].length() + 1;
                if (total + tambah > maks - 600) continue;
                for (int x = a; x <= z; x++) ambil[x] = true;
                total += tambah;
            }
        }
        if (total == 0) return null;
        StringBuilder o = new StringBuilder();
        boolean jeda = false;
        for (int i = 0; i < b.length; i++) {
            if (ambil[i]) { o.append(b[i]).append('\n'); jeda = false; }
            else if (!jeda) { if (o.length() < maks - 40) o.append("... (baris lain tidak ditampilkan) ...\n"); jeda = true; }
        }
        return o.length() > maks ? null : o.toString();
    }

    static List<String> kataKunci(String teks) {
        List<String> o = new ArrayList<>();
        for (String s : teks.split("[\\s,;`\"']+")) if (s.length() >= 3 && s.length() <= 60 && !o.contains(s) && o.size() < 12) o.add(s);
        return o;
    }

    /** Baris log build yang paling berguna: baris error dan sekitarnya, kalau tidak ada: ekornya. */
    static String ringkasLog(String log, int maks) {
        String[] b = log.split("\n");
        StringBuilder o = new StringBuilder();
        int sampai = -1;
        Pattern p = Pattern.compile("(?i)error[: ]|error\\]|exception|failed|what went wrong|^.*e: ");
        for (int i = 0; i < b.length && o.length() < maks; i++) {
            if (!p.matcher(b[i]).find()) continue;
            for (int x = Math.max(sampai + 1, i - 2); x <= Math.min(b.length - 1, i + 6); x++) { o.append(b[x]).append('\n'); sampai = x; }
        }
        if (o.length() == 0) return log.substring(Math.max(0, log.length() - maks));
        return o.substring(0, Math.min(o.length(), maks));
    }

    /** Ringkas log menjadi sekitar 150 baris di sekitar error atau FAILED. */
    static String ringkasLog150(String log) {
        if (log == null || log.isEmpty()) return "Log tidak tersedia.";
        String[] b = log.split("\\n");
        if (b.length <= 150) return log;
        int pusat = -1;
        Pattern p = Pattern.compile("(?i)(error|failed|exception|what went wrong)");
        for (int i = 0; i < b.length; i++) {
            if (p.matcher(b[i]).find()) { pusat = i; break; }
        }
        if (pusat < 0) pusat = b.length - 75;
        int mulai = Math.max(0, pusat - 75);
        int selesai = Math.min(b.length, mulai + 150);
        if (selesai - mulai < 150) mulai = Math.max(0, selesai - 150);
        StringBuilder o = new StringBuilder();
        if (mulai > 0) o.append("... baris ").append(mulai + 1).append(" sampai ").append(selesai).append(" ...\n");
        for (int i = mulai; i < selesai; i++) o.append(b[i]).append('\n');
        return o.toString();
    }

    /** File baru yang diusulkan AI lewat baris "BARU: jalur". Ditolak kalau sudah ada atau bukan file kode yang aman. */
    static List<String> fileBaru(String jawaban, java.util.Collection<String> sudahAda, int maks) {
        List<String> o = new ArrayList<>();
        for (String baris : jawaban.split("\n")) {
            Matcher m = Pattern.compile("^\\s*(?:(?:[-*]|\\d+[.)])\\s*)?BARU:\\s*`?([^`\\s]+)`?\\s*$").matcher(baris);
            if (!m.matches()) continue;
            String p = m.group(1);
            if (bolehOtomatis(p) && !sudahAda.contains(p) && !o.contains(p) && o.size() < maks) o.add(p);
        }
        return o;
    }

    static boolean jalurAman(String p) {
        if (p == null || p.isEmpty() || p.startsWith("/") || p.endsWith("/") || p.contains("\\")) return false;
        for (String s : p.split("/", -1)) if (s.isEmpty() || s.equals(".") || s.equals("..")) return false;
        return true;
    }
}
