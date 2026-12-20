package com.nazril.asisten;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Mengubah permintaan berbahasa Indonesia menjadi SATU perintah shell lewat AI.
 * AI tidak pernah menjalankan apa pun: hasilnya hanya usulan, dan pengguna harus mengetuk "Jalankan" sendiri.
 */
final class PerintahAi {
    private PerintahAi() {}

    static final int MAKS_PERMINTAAN = 500;
    static final int MAKS_PERINTAH = 300;

    static final class Usulan {
        final String perintah, penjelasan;
        final boolean berbahaya;
        Usulan(String perintah, String penjelasan, boolean berbahaya) {
            this.perintah = perintah; this.penjelasan = penjelasan; this.berbahaya = berbahaya;
        }
    }

    /** Prompt untuk AI. */
    static String prompt(String permintaan, boolean termux, String terakhir, String galatTerakhir) {
        StringBuilder b = new StringBuilder();
        b.append("Kamu pemandu terminal untuk pemula yang berbicara bahasa Indonesia. Ubah permintaan pengguna menjadi TEPAT SATU perintah shell (bash) yang aman.\n");
        b.append(termux
            ? "Lingkungan: Termux di Android (pakai 'pkg install', bukan apt/sudo; tanpa root; folder rumah ~; penyimpanan HP di ~/storage setelah termux-setup-storage).\n"
            : "Lingkungan: shell terbatas milik aplikasi di Android, hanya folder aplikasi yang bisa diakses; tidak ada pkg/apt dan tidak ada root. Pakai perintah dasar (ls, cat, mkdir, cp, mv, echo, pwd).\n");
        b.append("Aturan:\n- Jangan menyarankan perintah yang menghapus banyak data, memformat, memakai sudo/root, atau mengunduh lalu langsung menjalankan skrip (curl atau wget ke sh). Kalau permintaan memang berbahaya, jelaskan alasannya di PENJELASAN dan isi PERINTAH dengan: -\n");
        b.append("- Satu baris saja. Boleh memakai && untuk menyambung langkah yang saling bergantung.\n");
        b.append("- Jangan membuat perintah yang meminta masukan interaktif; tambahkan -y bila perlu.\n");
        b.append("- Kalau pengguna menulis 'jalankan perintah ini: X', pakai X apa adanya jika aman.\n\n");
        b.append("Balas HANYA dengan dua baris persis berformat ini (tanpa tanda kutip belakang atau markdown):\n");
        b.append("PERINTAH: <satu perintah>\nPENJELASAN: <satu atau dua kalimat bahasa Indonesia sederhana: apa yang dilakukan perintah itu>\n\n");
        b.append("Permintaan pengguna: ").append(permintaan.trim()).append('\n');
        if (terakhir != null && !terakhir.isEmpty()) b.append("Perintah terakhir di terminal: ").append(terakhir).append('\n');
        if (galatTerakhir != null && !galatTerakhir.isEmpty()) {
            String g = galatTerakhir.length() > 600 ? galatTerakhir.substring(0, 600) : galatTerakhir;
            b.append("Galat terakhir di terminal:\n").append(g).append('\n');
        }
        return b.toString();
    }

    private static final Pattern P_PERINTAH = Pattern.compile("(?m)^\\s*PERINTAH:\\s*(.+?)\\s*$");
    private static final Pattern P_JELAS = Pattern.compile("(?ms)^\\s*PENJELASAN:\\s*(.+?)\\s*$");

    /** Membaca balasan AI. Mengembalikan null kalau formatnya tidak bisa dipercaya. */
    static Usulan baca(String balasan) {
        if (balasan == null) return null;
        Matcher m = P_PERINTAH.matcher(balasan);
        if (!m.find()) return null;
        String cmd = m.group(1).trim().replaceAll("^`+|`+$", "").trim();
        Matcher j = P_JELAS.matcher(balasan);
        String jelas = j.find() ? j.group(1).trim().replaceAll("\\s+", " ") : "";
        if (cmd.equals("-") || cmd.isEmpty()) return new Usulan("", jelas.isEmpty() ? "AI tidak menyarankan perintah untuk permintaan ini." : jelas, false);
        if (cmd.length() > MAKS_PERINTAH || cmd.indexOf('\n') >= 0 || cmd.indexOf('\r') >= 0) return null;
        return new Usulan(cmd, jelas, berbahaya(cmd));
    }

    private static final Pattern[] BAHAYA = {
        Pattern.compile("(^|[;&|]\\s*)(sudo|su)\\b"),
        Pattern.compile("\\brm\\s+(-[a-zA-Z]*[rf][a-zA-Z]*\\s+)+(/|~|\\$HOME|\\*|\\.\\s|\\.$)"),
        Pattern.compile("\\brm\\s+-[a-zA-Z]*r[a-zA-Z]*\\b"),
        Pattern.compile("\\b(dd|mkfs[.\\w]*|fdisk|shred|wipefs)\\b"),
        Pattern.compile(">\\s*/dev/(sd|mmcblk|block|null\\s*;\\s*rm)"),
        Pattern.compile(":\\s*\\(\\s*\\)\\s*\\{"),
        Pattern.compile("\\b(curl|wget)\\b[^|;]*\\|\\s*(sh|bash|su)\\b"),
        Pattern.compile("\\bchmod\\s+(-R\\s+)?[0-7]*777\\b"),
        Pattern.compile("\\b(chown|chmod)\\s+-R\\s+\\S+\\s+/(\\s|$)"),
        Pattern.compile("\\b(reboot|shutdown|poweroff|halt)\\b"),
        Pattern.compile("\\bpkill\\s+-9\\b|\\bkillall\\b"),
    };

    /** True kalau perintah bisa merusak data atau sistem. Pengguna diberi peringatan merah tambahan. */
    static boolean berbahaya(String cmd) {
        if (cmd == null) return false;
        for (Pattern p : BAHAYA) if (p.matcher(cmd).find()) return true;
        return false;
    }

    private static final Pattern P_JALANKAN = Pattern.compile("(?is)^\\s*jalankan(?:\\s+perintah)?(?:\\s+ini)?\\s*:\\s*(.+)$");

    /** "jalankan perintah ini: ls -la" menjadi "ls -la". Teks lain dikembalikan apa adanya. */
    static String bukaAwalan(String teks) {
        if (teks == null) return "";
        Matcher m = P_JALANKAN.matcher(teks);
        return m.matches() ? m.group(1).trim() : teks.trim();
    }
}
