package com.nazril.asisten;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;

/** Pelokalan selektif untuk label sistem di terminal; nilai keluaran asli tetap disimpan tanpa perubahan. */
final class TerminalBahasa {
    private TerminalBahasa() {}

    static boolean perintahInformasi(String perintah) {
        String p = namaPerintah(perintah);
        return "df".equals(p) || "free".equals(p) || "uname".equals(p)
            || "top".equals(p) || "ps".equals(p) || "du".equals(p);
    }

    static String tampilkan(String perintah, String stdout, String stderr) {
        String out = stdout == null ? "" : stdout;
        String err = stderr == null ? "" : stderr;
        String p = namaPerintah(perintah);
        if ("df".equals(p)) out = tabelDf(out);
        else if ("free".equals(p)) out = tabelFree(out);
        else if ("uname".equals(p) && !out.isEmpty()) out = "Informasi sistem:\n" + out;
        else if ("du".equals(p) && !out.isEmpty()) out = "Ukuran penggunaan disk dan jalur:\n" + out;
        else if ("ps".equals(p) && !out.isEmpty()) {
            out = "Keterangan kolom: PID = ID proses, USER = Pengguna, PPID = ID proses induk, "
                + "VSZ = Ukuran memori virtual, RSS = Memori fisik, S = Status, NAME/COMMAND = Nama proses.\n" + out;
        } else if ("top".equals(p) && !out.isEmpty()) {
            out = "Keterangan kolom: Tasks = Proses, %Cpu(s) = Penggunaan CPU, Mem = Memori, "
                + "Swap = Memori tukar, PID = ID proses, USER = Pengguna, VIRT = Memori virtual, "
                + "RES = Memori fisik, COMMAND = Nama perintah.\n"
                + out;
        }
        String gabung = out;
        if (!err.isEmpty()) {
            if (!gabung.isEmpty() && !gabung.endsWith("\n")) gabung += "\n";
            gabung += jelaskanGalat(err);
        }
        return gabung;
    }

    static String catatanGalat(String teks) {
        if (teks == null || teks.isEmpty()) return "";
        StringBuilder hasil = new StringBuilder();
        for (String baris : teks.split("\\n", -1)) {
            String keterangan = keteranganGalat(baris);
            if (keterangan != null) hasil.append("  [").append(keterangan).append("]\n");
        }
        return hasil.toString();
    }

    private static String namaPerintah(String perintah) {
        if (perintah == null) return "";
        String t = perintah.trim();
        if (t.isEmpty()) return "";
        String n = t.split("\\s+", 2)[0];
        int garis = n.lastIndexOf('/');
        if (garis >= 0) n = n.substring(garis + 1);
        return n.toLowerCase(Locale.ROOT);
    }

    private static String tabelDf(String teks) {
        String[] baris = teks.split("\\n", -1);
        int judul = -1;
        for (int i = 0; i < baris.length; i++) {
            if (!baris[i].trim().isEmpty()) { judul = i; break; }
        }
        if (judul < 0) return teks;
        String[] kepala = baris[judul].trim().split("\\s+");
        if (kepala.length < 6 || !"filesystem".equalsIgnoreCase(kepala[0])) {
            return "Kolom df: Sistem berkas, Ukuran, Digunakan, Tersedia, Penggunaan (%), Titik pemasangan.\n" + teks;
        }
        List<String> kolom = new ArrayList<>(Arrays.asList(kepala));
        if (kolom.size() >= 2 && "mounted".equalsIgnoreCase(kolom.get(kolom.size() - 2))
            && "on".equalsIgnoreCase(kolom.get(kolom.size() - 1))) {
            kolom.remove(kolom.size() - 1);
            kolom.set(kolom.size() - 1, "Mounted on");
        }
        if (kolom.size() != 6) return teks;
        String[] terjemahan = {"Sistem berkas", "Ukuran", "Digunakan", "Tersedia", "Penggunaan (%)", "Titik pemasangan"};
        List<String[]> isi = new ArrayList<>();
        for (int i = judul + 1; i < baris.length; i++) {
            if (baris[i].trim().isEmpty()) continue;
            String[] sel = baris[i].trim().split("\\s+");
            if (sel.length != 6) return "Kolom df: Sistem berkas, Ukuran, Digunakan, Tersedia, Penggunaan (%), Titik pemasangan.\n" + teks;
            isi.add(sel);
        }
        int[] lebar = new int[6];
        for (int i = 0; i < 6; i++) lebar[i] = terjemahan[i].length();
        for (String[] row : isi) for (int i = 0; i < 6; i++) lebar[i] = Math.max(lebar[i], row[i].length());
        StringBuilder hasil = new StringBuilder();
        for (int i = 0; i < judul; i++) hasil.append(baris[i]).append('\n');
        hasil.append(formatBaris(terjemahan, lebar, false)).append('\n');
        for (String[] row : isi) hasil.append(formatBaris(row, lebar, true)).append('\n');
        if (baris.length > 0 && !baris[baris.length - 1].isEmpty() && hasil.length() > 0) hasil.setLength(hasil.length() - 1);
        return hasil.toString();
    }

    private static String tabelFree(String teks) {
        String[] baris = teks.split("\\n", -1);
        int kepala = -1;
        for (int i = 0; i < baris.length; i++) {
            String l = baris[i].toLowerCase(Locale.ROOT);
            if (l.contains("total") && l.contains("used") && l.contains("free")) { kepala = i; break; }
        }
        if (kepala < 0) return teks;
        String[] kolom = baris[kepala].trim().split("\\s{2,}");
        if (kolom.length < 3) return teks;
        String[] terjemahan = new String[kolom.length + 1];
        terjemahan[0] = "";
        for (int i = 0; i < kolom.length; i++) terjemahan[i + 1] = terjemahkanFree(kolom[i]);
        List<String[]> isi = new ArrayList<>();
        for (int i = kepala + 1; i < baris.length; i++) {
            String row = baris[i].trim();
            if (!(row.startsWith("Mem:") || row.startsWith("Swap:"))) break;
            String[] cells = row.split("\\s{2,}");
            if (cells.length > terjemahan.length) return teks;
            cells = Arrays.copyOf(cells, terjemahan.length);
            for (int j = 0; j < cells.length; j++) if (cells[j] == null) cells[j] = "";
            if ("Mem:".equals(cells[0])) cells[0] = "Memori:";
            else if ("Swap:".equals(cells[0])) cells[0] = "Tukar:";
            isi.add(cells);
        }
        if (isi.isEmpty()) return teks;
        int[] lebar = new int[terjemahan.length];
        for (int i = 0; i < lebar.length; i++) lebar[i] = terjemahan[i].length();
        for (String[] row : isi) for (int i = 0; i < lebar.length; i++) lebar[i] = Math.max(lebar[i], row[i].length());
        StringBuilder hasil = new StringBuilder();
        for (int i = 0; i < kepala; i++) hasil.append(baris[i]).append('\n');
        hasil.append(formatBaris(terjemahan, lebar, false)).append('\n');
        int selesai = kepala + 1;
        for (String[] row : isi) { hasil.append(formatBaris(row, lebar, true)).append('\n'); selesai++; }
        for (int i = selesai; i < baris.length; i++) hasil.append(baris[i]).append('\n');
        if (baris.length > 0 && !baris[baris.length - 1].isEmpty() && hasil.length() > 0) hasil.setLength(hasil.length() - 1);
        return hasil.toString();
    }

    private static String terjemahkanFree(String kolom) {
        switch (kolom.toLowerCase(Locale.ROOT)) {
            case "total": return "Total";
            case "used": return "Digunakan";
            case "free": return "Bebas";
            case "shared": return "Berbagi";
            case "buff/cache": return "Penyangga/cache";
            case "available": return "Tersedia";
            default: return kolom;
        }
    }

    private static String formatBaris(String[] sel, int[] lebar, boolean nilai) {
        StringBuilder hasil = new StringBuilder();
        for (int i = 0; i < sel.length; i++) {
            if (i > 0) hasil.append("  ");
            boolean kanan = nilai && i > 0 && i < sel.length - 1;
            String nilaiKolom = sel[i];
            for (int spasi = nilaiKolom.length(); spasi < lebar[i]; spasi++) {
                if (kanan) hasil.append(' ');
                else nilaiKolom += " ";
            }
            hasil.append(nilaiKolom);
        }
        return hasil.toString();
    }

    private static String jelaskanGalat(String teks) {
        String[] baris = teks.split("\\n", -1);
        StringBuilder hasil = new StringBuilder();
        for (int i = 0; i < baris.length; i++) {
            String barisIni = baris[i];
            String keterangan = keteranganGalat(barisIni);
            hasil.append(barisIni);
            if (i < baris.length - 1) hasil.append('\n');
            if (keterangan != null) hasil.append("  [").append(keterangan).append("]\n");
        }
        return hasil.toString();
    }

    private static String keteranganGalat(String baris) {
        String rendah = baris.toLowerCase(Locale.ROOT);
        if (rendah.contains("permission denied") || rendah.contains("permission denial")) return "Izin ditolak";
        if (rendah.contains("command not found")) return "Perintah tidak ditemukan";
        if (rendah.contains("no such file or directory")) return "File atau folder tidak ditemukan";
        return null;
    }
}
