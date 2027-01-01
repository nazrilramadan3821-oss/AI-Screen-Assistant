# PROJECT_MAP.md (game 3D EPICREST)

Peta ini khusus game. Peta aplikasi Android secara umum ada di `docs/PROJECT_MAP.md`.
Dibuat dari pemeriksaan repository pada 29 Desember 2026 (aplikasi versi 1.81).

## Ringkasan
- Nama game: EPICREST (RPG aksi 3D, sudut pandang orang ketiga), bagian dari aplikasi AI Secen Asisten.
- Teknologi: JavaScript gaya ES5, three.js r128, HTML, dijalankan di WebView Android. Tanpa bundler.
- Preview: buka `app/src/main/assets/niko-game3d/index.html` di browser (three.js diambil dari CDN).
- Build aplikasi: `.github/workflows/release.yml` (dijalankan manual, `workflow_dispatch`). Naikkan `versionCode` dan `versionName` di `app/build.gradle` dulu.
- Salinan game yang dibagikan: repo terpisah `game-pahlawan-277`. Salin `niko-rpg.js` (dan `ui-epicrest.js` bila berubah); jangan timpa `index.html` dan `game-config.js` di sana. Tombol "Perbarui game EPICREST" membangun APK dari repo ini, jadi perubahan game harus masuk ke sana.
- APK game yang dibagikan dibuat dari Galeri di aplikasi: `ApkGame.java` + `assets/apk-templat/`.

## Entry point
- HTML utama: `app/src/main/assets/niko-game3d/index.html` (CSS menyatu di sini).
- Urutan skrip: three.js, `game-config.js`, `naga-ss.js`, `ui-epicrest.js`, `niko-rpg.js`.
- Mesin: `niko-rpg.js` (satu berkas sekitar 14 ribu baris; bagian-bagiannya ditandai komentar `// ---------- ... ----------`).
- Aplikasi membaca aset ini dari `MainActivity.java` (`niko-game3d/`); game dimainkan lewat `MainkanGameActivity.java`.

## Sistem game (cari komentar bagian di `niko-rpg.js`)
- Pemain dan kontrol: `aksi pemain`, `kontrol`, `animasi pemain`, `rig: siku dan lutut`.
- Kamera: di dalam fungsi `perbarui(dt)`.
- Dunia: `dunia tanpa batas`, `kepulauan`, `danau`, `rawa`, `desa & kerajaan`, `DUNGEON`, `guild petualang`.
- Monster dan AI: `fauna tiap bioma`, `bentuk monster`, `OTAK MONSTER BESAR`, `jurus bos`, `Naga rank SS`; ukuran di `perbesarTipe`.
- Pertarungan dan skill: `skill karakter`, `efek & suara skill`, `KOLOSIUM` (PvP).
- Barang: `barang`, `tempa senjata`, `jatuhan perlengkapan`, `pecahan barang langka`, `tampilan tas dan toko`.
- Hewan: `telur naga & naga tunggangan`, `hewan naik level`.
- Cuaca dan kegiatan: `KEHIDUPAN` (cuaca, bulan merah, memancing, masak, rumah), `siang & malam`.
- Audio: `suara`, `suara monster & musik latar` (dibuat dengan WebAudio; berkas hanya `suara/naga-es.mp3` dan `suara/naga-2.mp3`).
- UI: `HUD`, `ui-epicrest.js` (gambar menu), `peta mini`, `mode sinematik`.
- Simpanan: `localStorage` berawalan `niko-rpg-`; lihat `simpan progres`, `simpanan per permainan`, `kode simpanan`.
- Multiplayer: bagian `mabar` (tuan rumah menjalankan monster), `on mic` (WebRTC); server di `niko-gemini/src/ruang.js` dan `ruang-inti.js` (Durable Object `Ruang`).

## Aset
- Model 3D dan animasi: dibuat lewat kode (kotak/voxel three.js). Tidak ada berkas GLB/GLTF di folder game.
- Tekstur: dibuat lewat canvas di kode.
- Audio: dua berkas MP3 di `suara/`, sisanya WebAudio.

## Pemeriksaan
- Cek sintaks: `node --check app/src/main/assets/niko-game3d/niko-rpg.js`
- Hasil terakhir (29 Des 2026): `game-config.js`, `naga-ss.js`, `niko-rpg.js`, `ui-epicrest.js` lolos.
- Belum ada lint atau tes otomatis untuk game di repository. Uji tampilan dilakukan manual di browser headless (Playwright).
- Batasan: pesan server mabar maksimal 6000 karakter, `t` maksimal 12 karakter.

## Catatan perubahan
- 29 Des 2026: peta dibuat saat memasang skill `game-programmer`.
