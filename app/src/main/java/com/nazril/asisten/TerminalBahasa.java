package com.nazril.asisten;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Parser presentasi Terminal. Data yang tidak dikenali selalu dikembalikan apa adanya. */
final class TerminalBahasa {
    private static final Pattern KOLOM = Pattern.compile("\\S+");
    private static final Map<String, String> LABEL_MEMORI = peta(
        "MemTotal", "Total Memori",
        "MemFree", "Memori Bebas",
        "MemAvailable", "Memori Tersedia",
        "Buffers", "Penyangga",
        "Cached", "Tembolok",
        "SwapCached", "Tembolok Swap",
        "Active", "Aktif",
        "Inactive", "Tidak Aktif",
        "Active(anon)", "Aktif (Anonim)",
        "Inactive(anon)", "Tidak Aktif (Anonim)",
        "Active(file)", "Aktif (Berkas)",
        "Inactive(file)", "Tidak Aktif (Berkas)",
        "Unevictable", "Tidak Dapat Dilepaskan",
        "Mlocked", "Terkunci",
        "SwapTotal", "Total Swap",
        "SwapFree", "Swap Bebas",
        "Dirty", "Data Kotor",
        "Writeback", "Sedang Ditulis",
        "AnonPages", "Halaman Anonim",
        "Mapped", "Dipetakan",
        "Shmem", "Memori Bersama",
        "Slab", "Memori Slab",
        "SReclaimable", "Slab Dapat Dilepaskan",
        "SUnreclaim", "Slab Tidak Dapat Dilepaskan",
        "KernelStack", "Tumpukan Kernel",
        "PageTables", "Tabel Halaman",
        "CommitLimit", "Batas Komitmen",
        "Committed_AS", "Memori yang Dikomitmen",
        "VmallocTotal", "Total Memori Vmalloc",
        "VmallocUsed", "Memori Vmalloc Digunakan",
        "VmallocChunk", "Blok Vmalloc",
        "HardwareCorrupted", "Memori Perangkat Keras Rusak",
        "HugePages_Total", "Total Huge Pages",
        "HugePages_Free", "Huge Pages Bebas",
        "Hugepagesize", "Ukuran Huge Pages",
        "DirectMap4k", "Pemetaan Langsung 4 KB",
        "DirectMap2M", "Pemetaan Langsung 2 MB",
        "DirectMap1G", "Pemetaan Langsung 1 GB");
    private static final Map<String, String> LABEL_CPU = peta(
        "processor", "Prosesor",
        "architecture", "Arsitektur",
        "cpu architecture", "Arsitektur",
        "cpu cores", "Inti CPU",
        "cpu MHz", "Frekuensi CPU",
        "cpu frequency", "Frekuensi CPU",
        "model name", "Nama Model",
        "hardware", "Perangkat Keras");
    private static final Map<String, String> LABEL_BATERAI = peta(
        "ac powered", "Daya AC",
        "usb powered", "Daya USB",
        "wireless powered", "Pengisian Nirkabel",
        "max charging current", "Arus Pengisian Maksimum",
        "max charging voltage", "Tegangan Pengisian Maksimum",
        "charge counter", "Penghitung Daya",
        "battery level", "Tingkat Baterai",
        "battery health", "Kesehatan Baterai",
        "status", "Status Baterai",
        "health", "Kesehatan Baterai",
        "level", "Tingkat Baterai",
        "temperature", "Suhu",
        "voltage", "Tegangan",
        "technology", "Teknologi",
        "present", "Baterai Terpasang",
        "scale", "Skala");
    private static final Map<String, String> LABEL_DF = peta(
        "filesystem", "Sistem Berkas",
        "size", "Ukuran",
        "1k-blocks", "Ukuran (blok 1 KB)",
        "used", "Digunakan",
        "avail", "Tersedia",
        "available", "Tersedia",
        "use%", "Penggunaan (%)",
        "mounted on", "Titik Pemasangan");
    private static final Map<String, String> LABEL_FREE = peta(
        "total", "Total",
        "used", "Digunakan",
        "free", "Bebas",
        "shared", "Berbagi",
        "buff/cache", "Penyangga/cache",
        "available", "Tersedia");
    private static final Map<String, String> LABEL_PROSES = peta(
        "USER", "PENGGUNA",
        "PID", "ID PROSES",
        "PPID", "ID INDUK",
        "NAME", "NAMA",
        "CMD", "PERINTAH",
        "COMMAND", "PERINTAH",
        "TIME", "WAKTU",
        "TIME+", "WAKTU+",
        "STAT", "STATUS",
        "RSS", "MEMORI RESIDEN",
        "VSZ", "UKURAN MEMORI VIRTUAL",
        "PR", "PRIORITAS",
        "NI", "NILAI NI",
        "VIRT", "MEMORI VIRTUAL",
        "RES", "MEMORI FISIK",
        "SHR", "MEMORI BERSAMA",
        "%CPU", "CPU (%)",
        "%MEM", "MEMORI (%)",
        "S", "STATUS");
    private static final Map<String, String> GALAT = peta(
        "permission denied", "Izin ditolak",
        "access denied", "Akses ditolak",
        "no such file or directory", "File atau folder tidak ditemukan",
        "file not found", "File tidak ditemukan",
        "directory not found", "Folder tidak ditemukan",
        "command not found", "Perintah tidak ditemukan",
        "operation not permitted", "Operasi tidak diizinkan",
        "device or resource busy", "Perangkat atau sumber daya sedang digunakan",
        "connection refused", "Koneksi ditolak",
        "network is unreachable", "Jaringan tidak dapat dijangkau",
        "broken pipe", "Sambungan pipa terputus",
        "input/output error", "Kesalahan masukan/keluaran",
        "invalid argument", "Argumen tidak valid",
        "read-only file system", "Sistem berkas hanya dapat dibaca",
        "not enough space", "Ruang penyimpanan tidak cukup",
        "no space left on device", "Ruang penyimpanan tidak cukup",
        "operation successful", "Operasi berhasil",
        "operation failed", "Operasi gagal",
        "process completed", "Proses selesai",
        "process terminated", "Proses dihentikan",
        "process interrupted", "Proses dihentikan");

    private TerminalBahasa() {}

    static boolean perintahInformasi(String perintah) {
        String nama = namaPerintah(perintah);
        return "df".equals(nama) || "free".equals(nama) || "uname".equals(nama)
            || "top".equals(nama) || "ps".equals(nama) || "du".equals(nama)
            || perintahBacaProc(perintah, "meminfo") || perintahBacaProc(perintah, "cpuinfo")
            || perintahBaterai(perintah);
    }

    static String terjemahkanOutput(String perintah, String output) {
        if (output == null || output.isEmpty()) return output == null ? "" : output;
        String nama = namaPerintah(perintah);
        if ("df".equals(nama)) return tabelDf(output);
        if ("free".equals(nama)) return tabelFree(output);
        if ("ps".equals(nama)) return tabelProses(output, false);
        if ("top".equals(nama)) return tabelProses(output, true);
        if ("uname".equals(nama)) return "Informasi sistem:\n" + output;
        if ("du".equals(nama)) return "Ukuran dan jalur (nilai asli):\n" + output;
        if (perintahBacaProc(perintah, "meminfo")) return terjemahkanLabel(output, LABEL_MEMORI, false);
        if (perintahBacaProc(perintah, "cpuinfo")) return terjemahkanLabel(output, LABEL_CPU, true);
        if (perintahBaterai(perintah)) return terjemahkanBaterai(output);
        return output;
    }

    static String terjemahkanGalat(String stderr) {
        if (stderr == null || stderr.isEmpty()) return stderr == null ? "" : stderr;
        return jelaskanGalat(stderr);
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

    private static boolean perintahBacaProc(String perintah, String namaBerkas) {
        if (perintah == null) return false;
        String pola = "^\\s*(?:\\S*/)?cat\\s+/proc/" + Pattern.quote(namaBerkas)
            + "(?:\\s*\\|.*)?\\s*$";
        return Pattern.compile(pola, Pattern.CASE_INSENSITIVE).matcher(perintah).matches();
    }

    private static boolean perintahBaterai(String perintah) {
        return perintah != null && Pattern.compile("^\\s*(?:\\S*/)?dumpsys\\s+battery(?:\\s+.*)?\\s*$",
            Pattern.CASE_INSENSITIVE).matcher(perintah).matches();
    }

    private static String tabelDf(String teks) {
        String[] baris = teks.split("\\n", -1);
        int judul = barisPertamaIsi(baris);
        if (judul < 0) return teks;
        String[] kepala = baris[judul].trim().split("\\s+");
        List<String> kolom = new ArrayList<>(Arrays.asList(kepala));
        if (kolom.size() >= 2 && "mounted".equalsIgnoreCase(kolom.get(kolom.size() - 2))
            && "on".equalsIgnoreCase(kolom.get(kolom.size() - 1))) {
            kolom.remove(kolom.size() - 1);
            kolom.set(kolom.size() - 1, "Mounted on");
        }
        if (kolom.size() != 6 || !"filesystem".equalsIgnoreCase(kolom.get(0))) return teks;
        String[] terjemahan = new String[6];
        for (int i = 0; i < kolom.size(); i++) {
            terjemahan[i] = LABEL_DF.get(kolom.get(i).toLowerCase(Locale.ROOT));
            if (terjemahan[i] == null) return teks;
        }
        List<String[]> isi = new ArrayList<>();
        for (int i = judul + 1; i < baris.length; i++) {
            if (baris[i].trim().isEmpty()) continue;
            String[] sel = baris[i].trim().split("\\s+", 6);
            if (sel.length != 6) return teks;
            isi.add(sel);
        }
        int[] lebar = lebarKolom(terjemahan, isi);
        int indeksIsi = 0;
        for (int i = judul; i < baris.length; i++) {
            if (i == judul) baris[i] = formatBaris(terjemahan, lebar, null);
            else if (!baris[i].trim().isEmpty()) {
                boolean[] rataKanan = {false, true, true, true, true, false};
                baris[i] = formatBaris(isi.get(indeksIsi++), lebar, rataKanan);
            }
        }
        return String.join("\n", baris);
    }

    private static String tabelFree(String teks) {
        String[] baris = teks.split("\\n", -1);
        int judul = -1;
        for (int i = 0; i < baris.length; i++) {
            String kecil = baris[i].toLowerCase(Locale.ROOT);
            if (kecil.contains("total") && kecil.contains("used") && kecil.contains("free")) {
                judul = i;
                break;
            }
        }
        if (judul < 0) return teks;
        String[] kepala = baris[judul].trim().split("\\s{2,}");
        if (kepala.length < 3) return teks;
        String[] terjemahan = new String[kepala.length + 1];
        terjemahan[0] = "";
        for (int i = 0; i < kepala.length; i++) {
            terjemahan[i + 1] = LABEL_FREE.get(kepala[i].toLowerCase(Locale.ROOT));
            if (terjemahan[i + 1] == null) return teks;
        }
        List<Integer> indeks = new ArrayList<>();
        List<String[]> isi = new ArrayList<>();
        for (int i = judul + 1; i < baris.length; i++) {
            String row = baris[i].trim();
            if (!(row.startsWith("Mem:") || row.startsWith("Swap:"))) continue;
            String[] sel = row.split("\\s{2,}");
            if (sel.length > terjemahan.length) return teks;
            sel = Arrays.copyOf(sel, terjemahan.length);
            for (int j = 0; j < sel.length; j++) if (sel[j] == null) sel[j] = "";
            if ("Mem:".equals(sel[0])) sel[0] = "Memori:";
            else sel[0] = "Swap:";
            indeks.add(i);
            isi.add(sel);
        }
        if (isi.isEmpty()) return teks;
        int[] lebar = lebarKolom(terjemahan, isi);
        baris[judul] = formatBaris(terjemahan, lebar, null);
        for (int i = 0; i < isi.size(); i++) {
            boolean[] rataKanan = new boolean[lebar.length];
            Arrays.fill(rataKanan, 1, rataKanan.length, true);
            baris[indeks.get(i)] = formatBaris(isi.get(i), lebar, rataKanan);
        }
        return String.join("\n", baris);
    }

    private static String tabelProses(String teks, boolean top) {
        String[] baris = teks.split("\\n", -1);
        int judul = -1;
        List<String> tokenJudul = new ArrayList<>();
        for (int i = 0; i < baris.length; i++) {
            Matcher m = KOLOM.matcher(baris[i]);
            List<String> kata = new ArrayList<>();
            while (m.find()) kata.add(m.group().toUpperCase(Locale.ROOT));
            if (kata.contains("PID") && (kata.contains("USER") || kata.contains("NAME")
                || kata.contains("CMD") || kata.contains("COMMAND"))) {
                judul = i;
                tokenJudul.addAll(kata);
                break;
            }
        }
        if (judul < 0) return teks;
        if (tokenJudul.size() < 2) return teks;
        List<String> kepala = new ArrayList<>();
        for (String token : tokenJudul) {
            kepala.add(LABEL_PROSES.getOrDefault(token.toUpperCase(Locale.ROOT), token));
        }
        List<String[]> isi = new ArrayList<>();
        List<Integer> indeks = new ArrayList<>();
        boolean adaBaris = false;
        for (int i = judul + 1; i < baris.length; i++) {
            if (baris[i].trim().isEmpty()) {
                if (adaBaris) break;
                continue;
            }
            String[] sel = baris[i].trim().split("\\s+", kepala.size());
            if (sel.length != kepala.size()) return teks;
            isi.add(sel);
            indeks.add(i);
            adaBaris = true;
        }
        int[] lebar = lebarKolom(kepala.toArray(new String[0]), isi);
        baris[judul] = formatBaris(kepala.toArray(new String[0]), lebar, null);
        for (int i = 0; i < isi.size(); i++) {
            boolean[] rataKanan = new boolean[lebar.length];
            Arrays.fill(rataKanan, true);
            rataKanan[0] = false;
            baris[indeks.get(i)] = formatBaris(isi.get(i), lebar, rataKanan);
        }
        if (top) terjemahkanRingkasanTop(baris);
        return String.join("\n", baris);
    }

    private static void terjemahkanRingkasanTop(String[] baris) {
        for (int i = 0; i < baris.length; i++) {
            int mulai = 0;
            while (mulai < baris[i].length() && Character.isWhitespace(baris[i].charAt(mulai))) mulai++;
            String awal = baris[i].substring(mulai);
            String awalan = null;
            String ganti = null;
            if (awal.startsWith("Tasks:")) { awalan = "Tasks:"; ganti = "Proses:"; }
            else if (awal.startsWith("%Cpu(s):")) { awalan = "%Cpu(s):"; ganti = "CPU (%):"; }
            else if (awal.startsWith("MiB Mem :")) { awalan = "MiB Mem :"; ganti = "Memori (MiB):"; }
            else if (awal.startsWith("MiB Swap:")) { awalan = "MiB Swap:"; ganti = "Memori Swap (MiB):"; }
            else if (awal.startsWith("KiB Mem :")) { awalan = "KiB Mem :"; ganti = "Memori (KiB):"; }
            else if (awal.startsWith("KiB Swap:")) { awalan = "KiB Swap:"; ganti = "Memori Swap (KiB):"; }
            if (awalan != null) {
                baris[i] = baris[i].substring(0, mulai) + ganti + awal.substring(awalan.length());
            }
        }
    }

    private static String terjemahkanLabel(String teks, Map<String, String> peta, boolean takPekaHuruf) {
        String[] baris = teks.split("\\n", -1);
        for (int i = 0; i < baris.length; i++) {
            int titik = baris[i].indexOf(':');
            if (titik < 0) continue;
            String sebelum = baris[i].substring(0, titik);
            int awalLabel = 0;
            while (awalLabel < sebelum.length() && Character.isWhitespace(sebelum.charAt(awalLabel))) awalLabel++;
            int akhirLabel = sebelum.length();
            while (akhirLabel > awalLabel && Character.isWhitespace(sebelum.charAt(akhirLabel - 1))) akhirLabel--;
            String label = sebelum.substring(awalLabel, akhirLabel);
            String terjemahan = takPekaHuruf
                ? cariPekaHuruf(peta, label.toLowerCase(Locale.ROOT))
                : peta.get(label);
            if (terjemahan != null) {
                baris[i] = sebelum.substring(0, awalLabel) + terjemahan
                    + sebelum.substring(akhirLabel) + baris[i].substring(titik);
            }
        }
        return String.join("\n", baris);
    }

    private static String terjemahkanBaterai(String teks) {
        String[] baris = teks.split("\\n", -1);
        for (int i = 0; i < baris.length; i++) {
            int titik = baris[i].indexOf(':');
            if (titik < 0) continue;
            String sebelum = baris[i].substring(0, titik);
            int awalLabel = 0;
            while (awalLabel < sebelum.length() && Character.isWhitespace(sebelum.charAt(awalLabel))) awalLabel++;
            int akhirLabel = sebelum.length();
            while (akhirLabel > awalLabel && Character.isWhitespace(sebelum.charAt(akhirLabel - 1))) akhirLabel--;
            String label = sebelum.substring(awalLabel, akhirLabel);
            String terjemahan = LABEL_BATERAI.get(label.toLowerCase(Locale.ROOT));
            if (terjemahan == null) continue;
            String sesudah = baris[i].substring(titik);
            String nilai = sesudah.substring(1);
            String bersih = nilai.trim();
            if ("charging".equalsIgnoreCase(bersih)) sesudah = ":" + spasiNilai(nilai) + "Sedang Mengisi" + spasiAkhir(nilai);
            else if ("discharging".equalsIgnoreCase(bersih)) sesudah = ":" + spasiNilai(nilai) + "Sedang Menggunakan Baterai" + spasiAkhir(nilai);
            baris[i] = sebelum.substring(0, awalLabel) + terjemahan + sebelum.substring(akhirLabel) + sesudah;
        }
        return String.join("\n", baris);
    }

    private static String spasiNilai(String nilai) {
        int i = 0;
        while (i < nilai.length() && Character.isWhitespace(nilai.charAt(i))) i++;
        return nilai.substring(0, i);
    }

    private static String spasiAkhir(String nilai) {
        int i = nilai.length();
        while (i > 0 && Character.isWhitespace(nilai.charAt(i - 1))) i--;
        return nilai.substring(i);
    }

    private static String cariPekaHuruf(Map<String, String> peta, String kunciKecil) {
        for (Map.Entry<String, String> entri : peta.entrySet()) {
            if (entri.getKey().toLowerCase(Locale.ROOT).equals(kunciKecil)) return entri.getValue();
        }
        return null;
    }

    private static int barisPertamaIsi(String[] baris) {
        for (int i = 0; i < baris.length; i++) if (!baris[i].trim().isEmpty()) return i;
        return -1;
    }

    private static int[] lebarKolom(String[] kepala, List<String[]> isi) {
        int[] lebar = new int[kepala.length];
        for (int i = 0; i < kepala.length; i++) lebar[i] = kepala[i].length();
        for (String[] row : isi) for (int i = 0; i < lebar.length; i++) lebar[i] = Math.max(lebar[i], row[i].length());
        return lebar;
    }

    private static String formatBaris(String[] sel, int[] lebar, boolean[] rataKanan) {
        StringBuilder hasil = new StringBuilder();
        for (int i = 0; i < sel.length; i++) {
            if (i > 0) hasil.append("  ");
            String nilai = sel[i] == null ? "" : sel[i];
            int tambah = Math.max(0, lebar[i] - nilai.length());
            if (rataKanan != null && rataKanan[i]) {
                for (int j = 0; j < tambah; j++) hasil.append(' ');
                hasil.append(nilai);
            } else {
                hasil.append(nilai);
                for (int j = 0; j < tambah; j++) hasil.append(' ');
            }
        }
        int akhir = hasil.length();
        while (akhir > 0 && hasil.charAt(akhir - 1) == ' ') akhir--;
        return hasil.substring(0, akhir);
    }

    private static String jelaskanGalat(String teks) {
        String[] baris = teks.split("\\n", -1);
        StringBuilder hasil = new StringBuilder();
        for (int i = 0; i < baris.length; i++) {
            String keterangan = keteranganGalat(baris[i]);
            hasil.append(baris[i]);
            if (i < baris.length - 1) hasil.append('\n');
            if (keterangan != null) hasil.append("  [").append(keterangan).append("]\n");
        }
        return hasil.toString();
    }

    private static String keteranganGalat(String baris) {
        String kecil = baris.toLowerCase(Locale.ROOT);
        for (Map.Entry<String, String> entri : GALAT.entrySet()) {
            if (kecil.contains(entri.getKey())) return entri.getValue();
        }
        return null;
    }

    private static Map<String, String> peta(String... pasangan) {
        Map<String, String> hasil = new HashMap<>();
        for (int i = 0; i + 1 < pasangan.length; i += 2) hasil.put(pasangan[i], pasangan[i + 1]);
        return hasil;
    }
}
