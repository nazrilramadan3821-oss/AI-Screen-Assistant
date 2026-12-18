# Peta isi repo AI Screen Assistant

Dokumen ini hanya catatan. Tidak ada file lain yang diubah atau dihapus.

## Bagian yang dipakai

| Lokasi | Fungsi |
|---|---|
| `app/` | Aplikasi Android utama (`com.nazril.asisten`). Kode Java di `app/src/main/java/com/nazril/asisten`, tampilan web di `app/src/main/assets` |
| `admin/` | Modul APK admin NIKO (persetujuan pengguna) |
| `niko-gemini/` | Server Cloudflare Worker untuk login dan kredit (di-deploy lewat `deploy-server.yml`) |
| `image-server/` | Server gambar |
| `niko-engine/`, `niko-gambar/` | Mesin dan pembuat gambar sisi server/skrip |
| `.github/workflows/` | `build-apk.yml` (build APK tiap push ke main), `deploy-server.yml`, `release.yml` |
| `admin.js` | Dirujuk oleh `niko-gemini/src/index.js` |
| `AI-Screen-Assistant-fixed.zip` | Dirujuk oleh workflow `apply-fixed-zip.yml` |

## Tab Game

- Antarmuka: `app/src/main/assets/niko-alat.js` (fungsi `tabGame`, daftar `IDE_GENRE`).
- Membuat repo dan Pull Request: `GitHubActivity.java` (`buatRepoGame`, `buatRepoGameJalan`).
- Setelah Pull Request digabung, aplikasi memeriksa situs dan menawarkan mengaktifkan GitHub Pages.

## Kandidat file sisa (belum dihapus)

File berikut tidak ditemukan dirujuk oleh file lain di repo. Tidak dihapus, karena belum dipastikan tidak berguna. Pemilik repo yang memutuskan.

- Skrip Python sekali pakai: `kredit.py`, `kredit2.py`, `pasang_robot.py`, `pasang_floating.py`, `pasang_fitur_1_2.py`, `tambah_fitur_scan.py`, `sinkron.py`, `atur_gerak.py`, `gerak_baru.py`, `istirahat.py`, `asisten.py`
- Catatan/log: `error.txt`, `kirim.txt`, `semua_java.txt`, `info_robot.txt`
- `backup_robot/` dan `robot3d_kirim.html`
- `app/src/main/assets/Video2D.java`: salinan lama (3.170 baris) dari `app/src/main/java/com/nazril/asisten/Video2D.java` (5.692 baris)

Sebelum menghapus, jalankan pencarian nama file di repo, dan pastikan build APK tetap berhasil.
