#!/usr/bin/env python3
# Pemasang Fitur 1 & 2 untuk AI-Screen-Assistant (NIKO)
#   Fitur 2: jawaban AI di chat tampil rapi (markdown, tabel, kode + tombol Salin, daftar,
#            rumus jadi simbol biasa, efek muncul bertahap, titik-titik saat menunggu)
#   Fitur 1: pengisi jawaban V3 (checkbox, pencocokan fleksibel, retry/timeout, cek ulang hitungan)
#
# Cara pakai (di folder proyek):  python3 pasang_fitur_1_2.py
# Aman dijalankan ulang. File asli dicadangkan di folder .niko-backup/
import os, sys, base64, zlib, shutil

ROOT = sys.argv[1] if len(sys.argv) > 1 else "."
SKIP = ("/build/", "/.git/", "/node_modules/", "/.gradle/", "/.idea/", "/.niko-backup/")

BLOB = {
    "niko-markdown.js": """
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
""",
    "auto-solver.js": """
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
68z//wPaT7Aa
""",
    "ui.js": """
eNptVM2O2zYQvucpJlqgkbBr7jpAA0Rau2iDAN02aYp40VOBghZHNmua1JKUfzbre3vONe/Rex4l
T5IhJcuuNz7I1HDmm29mvlFaNbr00mhIM/jwBKA02nmYwAjWUguzZr/d/Prur8m7N3+8fl/Qvawg
fTqBhwcQpmyWqD2boX+tMBx/2t6INNFyYQaNTLIMLPrG6qLHnZoNIfeRpUXusQtOEyFXSRacyY1J
QZ491t7q/FYhK527xY0PDrVxMvDPK7lBUVg5m/t8+LzeFFPjvVnmL6/ofD+gYnCTv4y/wlPwgCs5
03kM6OGl1mh/vn37BkZkAXh2TZxgLoVADTH3KFlL4ef58xcBd8k3gznGnN9freaFWaGtlFnnvPGm
mPJyMbOm0SI/Gw6HRWmUsflZVVVFzYWQepYPryJTK9AOLBeyca3piKHCyifjZ3DeMZo2VJcGKUZt
d5xRK0zGv1OFXMJ38Atf8+n1Zes2hkf+lVQqASEdnyoU4xsn2xCu+6BDstpiX/dcehy4mpeYk3mw
trxOxteXdKYn9Wn8KJWpUSfjoKADdGh1L4CpEVvGa3ITr+ZSiZSGkB3kckcTdjAax9ncNWi3E1RY
emNTd+RmmiCFuzQhKkl2AaHC1nB2qJjssVPHF23rIlJvi5wzZnSpZLkgb1oMYvAheESBsk4OI3h6
YipgVzwhrMtL+PLpI5ErzQIe4Mu//8BSWllDWuICRKOajMw/gOWz5gK8FJysUtIgHiBtX2NsRlj9
fk65lS6tL0C2iwqg0IPnNPUivobNrBl1pCLiPmuvwop0mXII2RvF9QymSFdpAudQM648/Yf+HDFJ
WkxUDjvgJfflHMUBl2xVc3+/JfjkUOMF7GtMIA8Xnz4mGeGTd6NpO2QlUcSQz/8RDdUsKWFPLMa0
A+mSH6r4X2c6fu33BVJJGYYhTcKgq0q7NVo69h3ahdHEiR8Nl7utLvcjjpATZtGhT7Mi6ojtF4Wc
vW2w6CBOzTGWhMjC5r4y2pO8A+23uKytcegYYx1pb7ddLgBaPEmfWxZB067wva7rFSFMGKl6JXF9
euskr+m+XjHi6dGmdSjiMCimUM/8fB/0DW6TgBDHnceuRUTqIQjSWtvHVYcSzH/qzrTkdRrlmLG/
jdRpuOnJnTatpTkawVXrsYMyEIQUScffYIVsic7xGXV6FwMe9bviJIw40fCI+R5v6ynw+SgUcEsC
3Fc7CX1TP0aduDBugttloctfAeBbOV4=
""",
}


def isi(nama):
    return zlib.decompress(base64.b64decode("".join(BLOB[nama].split()))).decode("utf-8")


def semua_file():
    for d, ds, fs in os.walk(ROOT):
        p = "/" + os.path.relpath(d, ROOT).replace("\\", "/") + "/"
        if any(s in p for s in SKIP):
            continue
        for f in fs:
            yield os.path.join(d, f)


def baca(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


def tulis(p, teks):
    with open(p, "w", encoding="utf-8", newline="\n") as f:
        f.write(teks)


def cadangkan(p):
    os.makedirs(os.path.join(ROOT, ".niko-backup"), exist_ok=True)
    tujuan = os.path.join(ROOT, ".niko-backup", os.path.relpath(p, ROOT).replace(os.sep, "__"))
    if not os.path.exists(tujuan):
        shutil.copy2(p, tujuan)


# ---- potongan yang diganti di index.html ----
R_MENUNGGU = (
    "const balasan=tambah('ai','…');",
    "const balasan=tambah('ai','…');if(window.NikoMD){try{NikoMD.menunggu(balasan)}catch(z){}}",
)
R_JAWAB = (
    "balasan.textContent=window.mintaJawaban?await window.mintaJawaban(teks,mode,cfg):'Halaman siap. Sambungkan ke fungsi AI kamu.';",
    "const jw=window.mintaJawaban?await window.mintaJawaban(teks,mode,cfg):'Halaman siap. Sambungkan ke fungsi AI kamu.';"
    "let suara=jw;"
    "if(window.NikoMD&&mode!=='Terjemahan'){try{NikoMD.tampil(balasan,jw);suara=NikoMD.polos(jw)}catch(z){balasan.textContent=jw}}"
    "else{balasan.textContent=jw}",
)
R_SUARA = ("bicara(balasan.textContent)", "bicara(suara)")
TAG = '<script src="niko-markdown.js"></script>\n'


def pasang_html(p):
    t = baca(p)
    if "NikoMD.tampil" in t:
        print("  sudah terpasang :", p)
        return True
    for nama, (lama, _) in (("tampilan menunggu", R_MENUNGGU), ("pengambilan jawaban", R_JAWAB), ("suara", R_SUARA)):
        n = t.count(lama)
        if n != 1:
            print("  GAGAL (%s: ditemukan %d kali, harus 1): %s" % (nama, n, p))
            for i, l in enumerate(t.split("\n"), 1):
                if "balasan.textContent" in l or "tambah('ai'" in l:
                    print("    baris %d: %s" % (i, l.strip()[:230]))
            return False
    for lama, baru in (R_MENUNGGU, R_JAWAB, R_SUARA):
        t = t.replace(lama, baru, 1)
    if "niko-markdown.js" not in t:
        ank = '<script src="niko-gambar.js"></script>'
        if ank in t:
            t = t.replace(ank, TAG + ank, 1)
        elif "</body>" in t:
            i = t.rindex("</body>")
            t = t[:i] + TAG + t[i:]
        else:
            t += "\n" + TAG
    cadangkan(p)
    tulis(p, t)
    tulis(os.path.join(os.path.dirname(p), "niko-markdown.js"), isi("niko-markdown.js"))
    print("  terpasang       :", p)
    return True


def main():
    htmls = []
    for p in semua_file():
        if os.path.basename(p) == "index.html":
            try:
                if "function tambah(peran,teks)" in baca(p):
                    htmls.append(p)
            except Exception:
                pass
    if not htmls:
        print("index.html chat tidak ditemukan. Jalankan dari folder proyek (yang ada folder app/),")
        print("atau: python3 pasang_fitur_1_2.py /path/ke/proyek")
        sys.exit(1)

    print("Fitur 2 (tampilan jawaban AI):")
    ok = all([pasang_html(p) for p in htmls])

    print("Fitur 1 (pengisi jawaban V3):")
    n = 0
    for p in semua_file():
        nama = os.path.basename(p)
        if nama in ("auto-solver.js", "ui.js") and os.path.basename(os.path.dirname(p)) == "niko-engine":
            baru = isi(nama)
            if baca(p) == baru:
                print("  sudah terpasang :", p)
            else:
                cadangkan(p)
                tulis(p, baru)
                print("  diperbarui      :", p)
            n += 1
    if not n:
        print("  folder niko-engine tidak ditemukan, fitur 1 dilewati.")

    print("\nSelesai." if ok else "\nSelesai sebagian: kirim baris yang tercetak di atas ke Claude.")
    print("Langkah berikut: build APK seperti biasa, lalu coba kirim pesan yang jawabannya berdaftar/bertabel.")


main()

