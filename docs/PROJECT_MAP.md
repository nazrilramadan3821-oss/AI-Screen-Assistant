# Peta Proyek AI Screen Assistant

## Entry point dan teknologi

- **Aplikasi Android utama:** `app/src/main/java/com/nazril/asisten/`
- **Activity awal:** `SplashActivity` di `app/src/main/AndroidManifest.xml`, dilanjutkan ke `MainActivity`.
- **UI utama:** WebView lokal `app/src/main/assets/index.html` dan skrip pendamping di folder aset.
- **Terminal saat ini:** `TerminalActivity` menjalankan perintah `/system/bin/sh` di folder aplikasi.
- **GitHub:** `GitHubActivity` mengelola token, repo, file, Pull Request, Actions, dan GitHub Pages.
- **Server:** `niko-gemini/` adalah worker untuk autentikasi dan kredit; `image-server/` adalah server Node.js untuk fitur gambar.
- **Bahasa:** Java/Kotlin? Tidak ada sumber Kotlin utama; Gradle Kotlin DSL tidak dipakai. Java Android, JavaScript WebView, HTML/CSS, Node.js/Express, Worker JavaScript, dan Gradle/Groovy.

## Modul dan dependensi penting

- Gradle Android Plugin 8.5.2, `compileSdk` 34, Java 17.
- WebKit AndroidX 1.8.0.
- Firebase Auth/Firestore dan Google Play Services Auth.
- Apache Commons Compress 1.26.1.
- sherpa-onnx AAR dari luar Maven Central; workflow mengunduhnya ke `app/libs/sherpa-onnx.aar`.
- Modul `app/` dan `admin/`, keduanya aplikasi Android.
- Workflow memakai Gradle 8.7 dan JDK 17.

## Fitur yang sudah ada

- AI Chat, Pemecah Soal, Programmer, dan Terjemahan.
- Gambar, video, PDF, ZIP, tulisan, riwayat, pengaturan, tema, suara, kamera, dan teman/robot.
- Terminal dalam aplikasi, Buat proyek, Koneksi, GitHub, dan notifikasi.
- Game komunitas, Galeri game, papan skor, serta pembuatan game melalui GitHub.

## Build

Build APK debug:

```bash
gradle assembleDebug --stacktrace
```

Workflow `.github/workflows/build-apk.yml` memerlukan JDK 17, Gradle 8.7, keystore debug opsional, dan mengunduh AAR sherpa-onnx sebelum build. Android Studio atau Codespaces dapat membuka/menggunakan root Gradle dengan modul `:app` dan `:admin`.
