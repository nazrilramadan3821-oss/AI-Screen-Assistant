# Arsitektur EPICREST (AI Screen Assistant / NIKO)

Dokumen ini peta kerja. Nomor baris `niko-rpg.js` berubah setiap ada commit: cari dengan judul bagian `// ---------- ...` (`grep -n "^  // ----------" niko-rpg.js`). Peta repo yang lebih luas: `docs/STRUKTUR-REPO.md` dan `docs/PROJECT_MAP.md`.

## 1. Gambaran

| Lapisan | Teknologi | Lokasi |
|---|---|---|
| Aplikasi Android (asisten NIKO + peluncur game) | Java, WebView, Gradle | `app/src/main/java/com/nazril/asisten/`, UI web di `app/src/main/assets/` |
| Game EPICREST (RPG 3D) | HTML + JavaScript, Three.js r128, satu file besar | `app/src/main/assets/niko-game3d/` |
| Server (login, kredit, galeri, mabar) | Cloudflare Worker `niko-gemini` + Durable Object | `niko-gemini/` |
| APK admin | modul Gradle | `admin/` |
| Versi iPhone (IPA tanpa tanda tangan) | Swift WKWebView, workflow macOS | branch `ios-epicrest` (`ios/`, `.github/workflows/ios.yml`) |

## 2. Struktur folder penting

```
app/build.gradle                     versionCode/versionName (naikkan tiap rilis)
app/src/main/java/.../MainkanGameActivity.java   membuka game di WebView
app/src/main/java/.../ApkGame.java, PasangApk.java, apk-templat/   ekspor game jadi APK sendiri
app/src/main/java/.../GitHubActivity.java        BERKAS_3D = daftar file game yang disalin ke repo pengguna
app/src/main/assets/niko-game3d/
  index.html        memuat three.min.js (CDN) lalu game-config, naga-ss, ui-epicrest, niko-rpg (urutan penting)
  game-config.js    window.GAME_CONFIG: tema, musuh dasar, skin, misi (data, bukan logika)
  naga-ss.js        model/animasi 4 naga rank SS
  ui-epicrest.js    tambalan UI kecil (saat ini hampir kosong)
  niko-rpg.js       seluruh mesin game (IIFE, ~16 ribu baris)
  suara/            mp3 naga; suara lain dibuat lewat WebAudio
app/src/main/assets/three.min.js     salinan lokal Three.js (dipakai APK/IPA agar offline)
niko-gemini/src/    index.js (router), ruang.js + ruang-inti.js (mabar/DO), dunia-monster.js (monster & bos server utama),
                    kredit.js, galeri.js, admin.js, auth.js, pasar.js, undangan.js
.github/workflows/  build-apk.yml (push -> APK debug), deploy-server.yml (manual, deploy Worker), release.yml, bantu-gabung.yml
```

## 3. Alur startup game

1. `MainkanGameActivity` memuat `niko-game3d/index.html` di WebView.
2. `index.html` memuat Three.js, `game-config.js`, `naga-ss.js`, `ui-epicrest.js`, `niko-rpg.js`.
3. `niko-rpg.js` membuat renderer/scene/kamera, tekstur, model, lalu menampilkan judul (`status = 'JUDUL'`).
4. Tombol Mulai -> bagian "alur permainan": simpanan per permainan (localStorage), `perbaruiDunia` membuat chunk, loop `requestAnimationFrame` memanggil `perbarui(dt)`.

## 4. Sistem di dalam `niko-rpg.js` (per bagian, dicari lewat judulnya)

- **Data & musuh**: peringkat F-S, fauna per bioma, 10 bos, model voxel (naga, Hydra, Kraken, Leviathan, Sea Serpent, Demon Shark), 20 monster blok. Tubuh monster: `bentuk monster`, otak: `OTAK MONSTER BESAR`, jurus bos: `jurus bos`.
- **Dunia**: `dunia tanpa batas` (chunk `UC=56`, `bangunChunk(cx,cz)`), `kepulauan tak terbatas` (`sdPulau`, `SL=-2.7` permukaan laut), bioma (`biomChunk`), tanah (`buatTanah`), laut (`laut`, `gelombangLaut`, `warnaiLaut`, `buihPantai`), rawa, sarang, dungeon, guild, desa/kerajaan, jalan, peta mini.
- **Pemain**: model karakter, animasi (`animasi pemain`), skill, senjata dan 40+ skin, tempa, status, barang/tas/toko, ramuan.
- **Ekonomi & progres**: quest `PAPAN`, login harian, cek-in, kode simpanan, papan peringkat.
- **Dasar laut & makhluk laut** (`hiasanLaut`, `hidupLaut`): karang, batu, rumput laut melambai per chunk (InstancedMesh, benih sendiri agar dunia darat tidak berubah); ikan, ubur-ubur, pari manta berenang di sekitar pemain.
- **Gerak & serangan monster biasa** (`animMusuh`, `suaveSendi`, `varianSerang`): pose ditulis tiap bingkai lalu dihaluskan per sendi; serangan dipilih acak antara gigit/cakar, terjang pendek, dan bantingan tanah menurut bentuk tubuh (hanya berjalan di tuan rumah mabar atau main sendiri; server utama EPICREST punya logika serangan sendiri di `dunia-monster.js`).
- **Adegan pembuka jurus** (`introSkill`, `introTik`): kamera mendekat ke wajah + garis sinema + nama jurus sebelum Jurus/skill besar keluar.
- **Suasana**: siang-malam, cuaca, bulan merah, genangan, Ultra HD (`gambarFx`: bloom, sinar, ACES).
- **Sosial**: mabar (tuan rumah atau server utama EPICREST, `mabarTerapSn`), tukar barang, suara WebRTC, kolosium PvP, party.
- **Pendukung**: suara (WebAudio), HUD, kontrol sentuh (`pasangTombol`), kamera, mode sinematik, mode lari.

Hubungan utama: `perbarui(dt)` -> waktu/cuaca -> `perbaruiDunia` (chunk masuk/keluar) -> pemain (`renangTik`, animasi) -> monster (otak, jurus) -> efek -> HUD -> `gambarFx` (render). Chunk menambah benda dekor lewat `InstancedMesh` agar ringan (geometri/bahan dipakai ulang lewat cache `geo`/`bahan`; `buangChunk` hanya membuang buffer instance).

## 5. Server & mabar

- Mabar pribadi: satu pemain tuan rumah menjalankan semua musuh; tamu menerima snapshot. Tidak ada pemindahan host (ruang tutup saat host keluar).
- Server utama **EPICREST** (`DUNIA1`, 100 pemain): monster dan bos dijalankan Worker (`dunia-monster.js`), klien hanya menampilkan snapshot. Bos berkeliling, peta menerima `bm`.
- Deploy Worker hanya lewat `deploy-server.yml` atas izin pemilik.

## 6. Aset & dependensi

- Tanpa file model 3D: semua model dirakit dari kotak/silinder/kerucut di kode; tekstur dibuat di `canvas`.
- Tergantung: Three.js r128 (global `THREE`), WebAudio, localStorage, WebSocket (Worker), WebRTC (suara).
- Android: sherpa-onnx (suara), keystore tetap di workflow build.

## 7. Uji cepat (tanpa perangkat)

Playwright + Chromium, Three.js lokal dialihkan ke `**/three.min.js`, argumen `--use-gl=swiftshader --enable-unsafe-swiftshader`. Mulai game: klik `#btn-mulai`, klik layar, tutup popup hadiah. API uji: `window.NikoRPG` (`P()`, `musuh()`, `pindah(x,z)`, `uji`, `kabar`).

## 8. Batas & risiko

- `niko-rpg.js` satu file besar: jangan menaruh komentar `//` di tengah baris kode padat (pernah menelan sisa baris).
- Versi aplikasi diatur manual di `app/build.gradle`; beberapa sesi bisa mengubah file yang sama, selalu `git fetch` dulu.
- Performa HP: pakai `grafik === 'hemat'` untuk menurunkan jumlah dekor.
- Belum diuji di HP sungguhan untuk efek baru (lihat catatan tiap PR).
