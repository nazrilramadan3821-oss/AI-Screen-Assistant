# Game 3D RPG Aksi

Dibuat dengan AI Screen Assistant. Sudut pandang orang ketiga, musuh dengan kecerdasan (patroli, mengejar, menyerang), NPC, misi, level, dan bos.

## Cara main
- Joystick kiri: jalan. Geser layar kanan: putar kamera.
- ⚔ Serang (kombo 3 kali), ⬆ Lompat, 💨 Hindar (kebal sesaat), ✨ Jurus (butuh energi), 💬 Bicara dekat penduduk.
- Di komputer: WASD jalan, J serang, Spasi lompat, Shift hindar, K jurus, E bicara, Q/R putar kamera.
- 🐉 Naga tunggangan: bos naga bisa menjatuhkan telur (tier S 25%, Raja Naga dan Naga Kehampaan 5%). Telur menetas setelah 100 monster dikalahkan dan menunggu 30 menit (S) atau 60 menit (Raja Naga, Kehampaan), lalu tombol 🐉 Naik (di komputer: N). Ketuk 🥚 untuk memilih naga. Tidak berlaku di kota, ruangan dalam, mabar, dan tantangan harian.

## Mengubah game
Edit `game-config.js` (judul, cerita, musuh, tema, misi). Mesinnya ada di `niko-rpg.js`.

## Judul menentukan permainan
- Judul menyebut tempat (gurun, salju, hutan, gua, kastil, rawa): seluruh peta memakai tempat itu.
- Judul memuat "lari", "dikejar", "kejaran", atau "kabur": mode lari (satu jalan, kadang bercabang, penuh rintangan). Atau set `mode: 'lari'` / `mode: 'rpg'` di `game-config.js`.
- Tiap wilayah bioma punya desa berpagar; sebagian punya kerajaan besar atau kastil kecil. Peta mini ada di kanan atas (ketuk untuk memperbesar).
