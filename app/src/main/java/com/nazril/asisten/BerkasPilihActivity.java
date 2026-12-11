package com.nazril.asisten;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * Activity transparan yang hanya membuka pemilih berkas sistem (ACTION_OPEN_DOCUMENT), membaca isi
 * berkas yang dipilih, lalu menyerahkannya ke BerkasBridge. Dideklarasikan di manifest dengan tema
 * Translucent. Tidak butuh izin penyimpanan karena memakai Storage Access Framework.
 */
public class BerkasPilihActivity extends Activity {

    private static final int REQ = 7101;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (b != null) return; // dipulihkan sistem: tunggu hasil yang sudah berjalan
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType("*/*")
                .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        try {
            startActivityForResult(i, REQ);
        } catch (Exception e) {
            BerkasBridge.beritahu(null, "Tidak ada pemilih berkas di perangkat ini.");
            finish();
        }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        final List<Uri> daftar = new ArrayList<>();
        if (res == RESULT_OK && data != null) {
            ClipData cd = data.getClipData();
            if (cd != null) {
                for (int k = 0; k < cd.getItemCount(); k++) daftar.add(cd.getItemAt(k).getUri());
            } else if (data.getData() != null) {
                daftar.add(data.getData());
            }
        }
        if (daftar.isEmpty()) {
            BerkasBridge.beritahu(null, "");
            finish();
            return;
        }
        // Dibaca di thread terpisah, tapi Activity tetap hidup sampai selesai
        // supaya izin baca sementara pada Uri tidak hilang.
        new Thread(new Runnable() {
            @Override
            public void run() {
                List<String[]> hasil = new ArrayList<>();
                StringBuilder pesan = new StringBuilder();
                long total = 0;
                for (Uri u : daftar) {
                    String nama = namaBerkas(u);
                    try {
                        byte[] isi = baca(u);
                        if (isi == null) {
                            pesan.append(nama).append(": lebih dari 5 MB, dilewati. ");
                            continue;
                        }
                        total += isi.length;
                        if (total > BerkasBridge.MAKS_TOTAL) {
                            pesan.append(nama).append(": total melebihi 15 MB, dilewati. ");
                            continue;
                        }
                        hasil.add(new String[]{BerkasBridge.simpan(isi), nama, String.valueOf(isi.length)});
                    } catch (Exception e) {
                        pesan.append(nama).append(": gagal dibaca. ");
                    }
                }
                BerkasBridge.beritahu(hasil, pesan.toString().trim());
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        finish();
                    }
                });
            }
        }).start();
    }

    private String namaBerkas(Uri u) {
        try (Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst() && c.getString(0) != null) return c.getString(0);
        } catch (Exception ignored) {
        }
        String s = u.getLastPathSegment();
        return s == null ? "berkas" : s;
    }

    /** null kalau melebihi batas per berkas. */
    private byte[] baca(Uri u) throws Exception {
        try (InputStream in = getContentResolver().openInputStream(u)) {
            if (in == null) throw new java.io.IOException("stream null");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[64 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                if (out.size() > BerkasBridge.MAKS_BERKAS) return null;
            }
            return out.toByteArray();
        }
    }
}
