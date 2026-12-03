package com.nazril.asisten;

import android.graphics.Color;
import android.graphics.Typeface;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.text.style.RelativeSizeSpan;
import android.text.style.StyleSpan;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class JawabanFormatter {
    private static final int WARNA_NOMOR = Color.parseColor("#7CC4FF");
    private static final int WARNA_JAWABAN = Color.parseColor("#FFD54F");
    private static final boolean UBAH_KATA_JADI_SIMBOL = true;
    private static final String[] URUTAN = {"pertama","kedua","ketiga","keempat","kelima","keenam","ketujuh","kedelapan","kesembilan","kesepuluh"};
    private static final Pattern POLA_SOAL = Pattern.compile(
        "(?i)soal\\s+(?:nomor\\s*)?(\\d+|pertama|kedua|ketiga|keempat|kelima|keenam|ketujuh|kedelapan|kesembilan|kesepuluh)\\s+jawabannya\\s+(?:([A-E])\\b\\s*[.,:]?|(.{1,150}?)(?:\\.(?=\\s|$)|$))");
    private static final int FLAG = Spanned.SPAN_EXCLUSIVE_EXCLUSIVE;

    private JawabanFormatter() {}

    private static final int WARNA_RAGU = Color.parseColor("#FFA040");
    private static final String NOMOR_SOAL = "(\\d+|pertama|kedua|ketiga|keempat|kelima|keenam|ketujuh|kedelapan|kesembilan|kesepuluh)";
    // Jawaban boleh huruf A-E atau teks pendek sampai titik pertama.
    private static final Pattern POLA_KUNCI = Pattern.compile(
        "(?i)soal\\s+(?:nomor\\s*)?" + NOMOR_SOAL + "\\s+jawabannya\\s+(?:([A-E])\\b\\s*[.,:]?|(.{1,150}?)(?:\\.(?=\\s|$)|$))");
    private static final Pattern POLA_RAGU = Pattern.compile("(?i)\\[\\s*ragu\\s*\\]");

    private static int angka(String s) {
        try { return Integer.parseInt(s.trim()); } catch (Exception e) { return Integer.MAX_VALUE; }
    }

    // Daftar {nomor, jawaban, "1" kalau ragu}, urut menurut nomor soal.
    private static List<String[]> daftarKunci(String teks) {
        List<String[]> hasil = new ArrayList<>();
        Matcher m = POLA_KUNCI.matcher(teks);
        List<Integer> mulai = new ArrayList<>();
        List<String[]> kepala = new ArrayList<>();
        while (m.find()) {
            String jw = m.group(2) != null ? m.group(2).toUpperCase() : (m.group(3) == null ? "" : m.group(3));
            mulai.add(m.start());
            kepala.add(new String[] { nomor(m.group(1)).replaceFirst("^0+(?!$)", ""), jw });
        }
        for (int i = 0; i < kepala.size(); i++) {
            int akhir = i + 1 < mulai.size() ? mulai.get(i + 1) : teks.length();
            boolean ragu = POLA_RAGU.matcher(teks.substring(mulai.get(i), akhir)).find();
            String jw = POLA_RAGU.matcher(kepala.get(i)[1]).replaceAll("").replaceAll("[\\s.,:;]+$", "").trim();
            if (jw.isEmpty()) continue;
            hasil.add(new String[] { kepala.get(i)[0], Character.toUpperCase(jw.charAt(0)) + jw.substring(1), ragu ? "1" : "0" });
        }
        java.util.Collections.sort(hasil, new java.util.Comparator<String[]>() {
            @Override public int compare(String[] x, String[] y) { return Integer.compare(angka(x[0]), angka(y[0])); }
        });
        return hasil;
    }

    private static List<Integer> hilangDari(List<String[]> d) {
        List<Integer> h = new ArrayList<>();
        java.util.TreeSet<Integer> ada = new java.util.TreeSet<>();
        for (String[] x : d) { int n = angka(x[0]); if (n != Integer.MAX_VALUE) ada.add(n); }
        if (ada.size() < 2) return h;
        int lo = ada.first(), hi = ada.last();
        if (hi - lo > 500) return h;
        for (int i = lo; i <= hi; i++) if (!ada.contains(i)) h.add(i);
        return h;
    }

    // Nomor yang melompat di antara nomor terkecil dan terbesar yang sudah terbaca.
    public static List<Integer> nomorHilang(String mentah) {
        if (mentah == null) return new ArrayList<>();
        return hilangDari(daftarKunci(bersihkan(mentah)));
    }

    // Satu baris kunci untuk disalin, misalnya "1 Tegalsari · 2 Halmahera · 22 D · 23 D?". Kosong kalau kurang dari 2 soal.
    public static String kunciTeks(String mentah) {
        if (mentah == null) return "";
        List<String[]> d = daftarKunci(bersihkan(mentah));
        if (d.size() < 2) return "";
        StringBuilder sb = new StringBuilder();
        for (String[] x : d) {
            if (sb.length() > 0) sb.append(" · ");
            sb.append(x[0]).append(' ').append(x[1]);
            if ("1".equals(x[2])) sb.append('?');
        }
        return sb.toString();
    }

    private static String sebutNomor(List<Integer> h) {
        StringBuilder sb = new StringBuilder();
        int n = Math.min(h.size(), 10);
        for (int i = 0; i < n; i++) {
            if (i > 0) sb.append(i == n - 1 && h.size() == n ? " dan " : ", ");
            sb.append(h.get(i));
        }
        if (h.size() > n) sb.append(" dan ").append(h.size() - n).append(" nomor lain");
        return sb.toString();
    }

    private static void tambahCatatanOranye(SpannableStringBuilder out, String t) {
        int s = out.length();
        out.append(t);
        out.setSpan(new StyleSpan(Typeface.BOLD), s, out.length(), FLAG);
        out.setSpan(new ForegroundColorSpan(WARNA_RAGU), s, out.length(), FLAG);
        out.setSpan(new RelativeSizeSpan(0.9f), s, out.length(), FLAG);
        out.append("\n");
    }

    private static void tambahKunci(SpannableStringBuilder out, String teks, boolean petunjuk) {
        List<String[]> d = daftarKunci(teks);
        if (d.size() < 2) return;
        String judul = "Kunci · " + d.size() + " soal";
        int s = out.length();
        out.append(judul);
        out.setSpan(new StyleSpan(Typeface.BOLD), s, out.length(), FLAG);
        out.setSpan(new ForegroundColorSpan(WARNA_NOMOR), s, out.length(), FLAG);
        out.append("\n");
        boolean adaRagu = false;
        for (int i = 0; i < d.size(); i++) {
            String[] x = d.get(i);
            if (i > 0) out.append(" · ");
            int a = out.length();
            out.append(x[0]).append(' ');
            int b = out.length();
            boolean ragu = "1".equals(x[2]);
            out.append(x[1].length() > 24 ? x[1].substring(0, 23) + "…" : x[1]);
            if (ragu) { out.append("?"); adaRagu = true; }
            int e = out.length();
            out.setSpan(new StyleSpan(Typeface.BOLD), a, e, FLAG);
            out.setSpan(new ForegroundColorSpan(WARNA_NOMOR), a, b, FLAG);
            out.setSpan(new ForegroundColorSpan(ragu ? WARNA_RAGU : WARNA_JAWABAN), b, e, FLAG);
        }
        out.append("\n");
        if (adaRagu) tambahCatatanOranye(out, "Oranye dan tanda ? = ragu, cek sendiri.");
        List<Integer> h = hilangDari(d);
        if (!h.isEmpty()) {
            tambahCatatanOranye(out, "⚠ Nomor " + sebutNomor(h) + " belum terbaca."
                + (petunjuk ? " Biarkan panel ini terbuka, geser aplikasi ke soal itu, lalu ketuk bola untuk menambahkannya." : ""));
        }
        out.append("\n");
    }

    public static SpannableStringBuilder format(String mentah) {
        return format(mentah, false);
    }

    // petunjuk = true: peringatan nomor terlewat memuat cara menyusulnya (untuk panel hasil terbaru).
    public static SpannableStringBuilder format(String mentah, boolean petunjuk) {
        SpannableStringBuilder out = new SpannableStringBuilder();
        if (mentah == null) return out;
        String teks = bersihkan(mentah);
        tambahKunci(out, teks, petunjuk);
        Matcher m = POLA_SOAL.matcher(teks);
        int prevEnd = 0;
        String prevNo = null, prevHuruf = null;
        while (m.find()) {
            if (prevNo == null) tambahParagraf(out, teks.substring(0, m.start()));
            else tambahBlok(out, prevNo, prevHuruf, teks.substring(prevEnd, m.start()));
            prevNo = nomor(m.group(1));
            prevHuruf = m.group(2) != null ? m.group(2).toUpperCase() : awalBesar(m.group(3));
            prevEnd = m.end();
        }
        if (prevNo == null) tambahParagraf(out, teks);
        else tambahBlok(out, prevNo, prevHuruf, teks.substring(prevEnd));
        while (out.length() > 0 && out.charAt(out.length() - 1) == '\n')
            out.delete(out.length() - 1, out.length());
        return out;
    }

    private static void tambahBlok(SpannableStringBuilder out, String no, String huruf, String cara) {
        boolean ragu = POLA_RAGU.matcher(huruf + " " + cara).find();
        huruf = POLA_RAGU.matcher(huruf).replaceAll("").trim();
        cara = POLA_RAGU.matcher(cara).replaceAll(" ");
        String bNo = "No. " + no, bJwb = "Jawaban: " + huruf;
        int s = out.length();
        out.append(bNo).append("   ").append(bJwb);
        int e = out.length();
        out.setSpan(new StyleSpan(Typeface.BOLD), s, e, FLAG);
        out.setSpan(new RelativeSizeSpan(1.1f), s, e, FLAG);
        out.setSpan(new ForegroundColorSpan(WARNA_NOMOR), s, s + bNo.length(), FLAG);
        out.setSpan(new ForegroundColorSpan(ragu ? WARNA_RAGU : WARNA_JAWABAN), e - bJwb.length(), e, FLAG);
        out.append("\n");
        if (ragu) tambahCatatanOranye(out, "⚠ ragu, cek sendiri");
        for (String k : pecahKalimat(cara)) out.append("• ").append(rapikanRumus(k)).append("\n");
        out.append("\n");
    }

    private static void tambahParagraf(SpannableStringBuilder out, String isi) {
        List<String> ks = pecahKalimat(isi);
        if (ks.isEmpty()) return;
        for (String k : ks) out.append("• ").append(rapikanRumus(k)).append("\n");
        out.append("\n");
    }

    private static List<String> pecahKalimat(String s) {
        List<String> hasil = new ArrayList<>();
        s = s.replaceAll("^[\\s.,:;]+", "").trim();
        if (s.isEmpty()) return hasil;
        for (String k : s.split("(?<=[.!?])\\s+")) {
            k = k.trim();
            if (k.length() > 1) hasil.add(k);
        }
        return hasil;
    }

    private static String awalBesar(String s) {
        s = s.replaceAll("[\\s.,:;]+$", "").trim();
        return s.isEmpty() ? s : Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }

    private static String nomor(String s) {
        if (s.matches("\\d+")) return s;
        for (int i = 0; i < URUTAN.length; i++)
            if (URUTAN[i].equalsIgnoreCase(s)) return String.valueOf(i + 1);
        return s;
    }

    private static String bersihkan(String s) {
        s = s.replace("\\times", "×").replace("\\cdot", "×").replace("\\div", "÷");
        s = s.replace("\\left", "").replace("\\right", "");
        s = s.replaceAll("\\\\frac\\{([^}]*)\\}\\{([^}]*)\\}", "$1/$2");
        s = s.replace("\\(", "").replace("\\)", "").replace("\\[", "").replace("\\]", "");
        s = s.replace("$", "").replace("**", "").replace("__", "").replace("`", "");
        s = s.replaceAll("(?m)^\\s*#+\\s*", "");
        return s.replaceAll("\\s+", " ").trim();
    }

    private static String rapikanRumus(String s) {
        if (!UBAH_KATA_JADI_SIMBOL) return s;
        s = s.replaceAll("(\\d+)\\s+per\\s+(\\d+)", "$1/$2");
        s = s.replaceAll("(?i)\\s+sama dengan\\s+", " = ");
        s = s.replaceAll("(?i)\\s+(?:dikalikan|dikali|kali)\\s+", " × ");
        s = s.replaceAll("(?i)\\s+(?:ditambahkan|ditambah)\\s+", " + ");
        s = s.replaceAll("(?i)\\s+dikurangi\\s+", " − ");
        s = s.replaceAll("(?i)\\s+dibagi\\s+", " ÷ ");
        return s;
    }
}
