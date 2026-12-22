package com.nazril.asisten;

import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

/**
 * Tombol Quick Settings "Scan layar": tarik panel notifikasi, ketuk tombolnya, dan aplikasi
 * langsung memulai pindai layar. Memakai jalur yang sama dengan pintasan ikon (extra aksi_cepat = layar),
 * jadi tidak ada logika pindai baru di sini.
 */
public class ScanTileService extends TileService {

    @Override
    public void onStartListening() {
        super.onStartListening();
        Tile t = getQsTile();
        if (t == null) return;
        t.setState(Tile.STATE_INACTIVE);
        t.updateTile();
    }

    @Override
    public void onClick() {
        super.onClick();
        Intent i = new Intent(this, MainActivity.class);
        i.setAction(Intent.ACTION_VIEW);
        i.putExtra("aksi_cepat", "layar");
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        try {
            if (Build.VERSION.SDK_INT >= 34) {
                // Android 14+: startActivityAndCollapse(Intent) tidak dipakai lagi, harus lewat PendingIntent.
                PendingIntent pi = PendingIntent.getActivity(this, 0, i,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                startActivityAndCollapse(pi);
            } else {
                startActivityAndCollapse(i);
            }
        } catch (Exception e) {
            // Kalau gagal dibuka dari panel, biarkan saja: pengguna masih bisa membuka aplikasi dari ikon.
        }
    }
}
