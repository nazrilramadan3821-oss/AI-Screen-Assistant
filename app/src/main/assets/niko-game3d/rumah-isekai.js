// 10 model rumah bergaya dunia isekai (rangka kayu, atap genteng, jerami, menara, kastil kecil, dll.)
// Dibuat dari kotak/silinder/kerucut dengan tekstur kanvas buatan sendiri, lalu digabung per bahan supaya ringan.
// window.RumahIsekai = { daftar: [{ id, ikon, nama, harga, ket, w, d, kotak:[[x0,z0,x1,z1,tinggi]...], buat() -> THREE.Group }] }
(function () {
  var T = window.THREE; if (!T) return;
  var cacheTex = {}, cacheMat = {};

  function kanvas(w, h, gambar) { var c = document.createElement('canvas'); c.width = w; c.height = h; gambar(c.getContext('2d'), w, h); return c; }
  function acak(s) { return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
  function tekstur(jenis, warna) {
    var key = jenis + warna; if (cacheTex[key]) return cacheTex[key];
    var c = new T.Color(warna), gelap = '#' + c.clone().multiplyScalar(0.62).getHexString(), terang = '#' + c.clone().lerp(new T.Color(0xffffff), 0.22).getHexString(), dasar = '#' + c.getHexString(), r = acak(7 + jenis.length * 13);
    var cv = kanvas(128, 128, function (x, w, h) {
      x.fillStyle = dasar; x.fillRect(0, 0, w, h);
      var i, j;
      if (jenis === 'genteng') {   // sisik genteng
        for (j = 0; j < 8; j++) for (i = -1; i < 8; i++) { var ox = (j % 2) * 8 + i * 16; x.fillStyle = (i + j) % 3 === 0 ? terang : dasar; x.beginPath(); x.arc(ox + 8, j * 16 - 2, 10, 0, Math.PI); x.fill(); x.strokeStyle = gelap; x.lineWidth = 2; x.stroke(); }
      } else if (jenis === 'batu') {   // susunan batu
        x.strokeStyle = gelap; x.lineWidth = 3;
        for (j = 0; j < 8; j++) { x.beginPath(); x.moveTo(0, j * 16); x.lineTo(w, j * 16); x.stroke(); for (i = 0; i < 4; i++) { var bx = (i * 32 + (j % 2) * 16) % w; x.beginPath(); x.moveTo(bx, j * 16); x.lineTo(bx, j * 16 + 16); x.stroke(); x.fillStyle = r() > 0.5 ? terang : dasar; x.globalAlpha = 0.35; x.fillRect(bx + 2, j * 16 + 2, 26, 12); x.globalAlpha = 1; } }
      } else if (jenis === 'kayu') {   // papan tegak
        for (i = 0; i < 8; i++) { x.fillStyle = i % 2 ? dasar : terang; x.globalAlpha = 0.5; x.fillRect(i * 16, 0, 16, h); x.globalAlpha = 1; x.strokeStyle = gelap; x.lineWidth = 2; x.beginPath(); x.moveTo(i * 16, 0); x.lineTo(i * 16, h); x.stroke(); }
        x.strokeStyle = gelap; x.globalAlpha = 0.3; x.lineWidth = 1; for (i = 0; i < 26; i++) { var gx = r() * w; x.beginPath(); x.moveTo(gx, r() * h); x.lineTo(gx + 2, r() * h); x.stroke(); } x.globalAlpha = 1;
      } else if (jenis === 'jerami') {   // atap jerami
        for (i = 0; i < 420; i++) { x.strokeStyle = r() > 0.5 ? gelap : terang; x.globalAlpha = 0.55; x.lineWidth = 2; var sx = r() * w, sy = r() * h; x.beginPath(); x.moveTo(sx, sy); x.lineTo(sx + 3, sy + 14); x.stroke(); } x.globalAlpha = 1;
        x.strokeStyle = gelap; x.lineWidth = 2; for (j = 1; j < 4; j++) { x.beginPath(); x.moveTo(0, j * 32); x.lineTo(w, j * 32); x.stroke(); }
      } else if (jenis === 'belang') {   // kanopi bergaris
        for (i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#ffffff' : dasar; x.fillRect(i * 16, 0, 16, h); }
      } else {   // plester bernoda
        for (i = 0; i < 260; i++) { x.fillStyle = r() > 0.5 ? terang : gelap; x.globalAlpha = 0.09; x.fillRect(r() * w, r() * h, 3 + r() * 6, 3 + r() * 6); } x.globalAlpha = 1;
      }
    });
    var t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; cacheTex[key] = t; return t;
  }
  function bahan(warna, jenis, nyala) {
    var key = warna + '|' + (jenis || '') + '|' + (nyala || ''); if (cacheMat[key]) return cacheMat[key];
    var o = { color: jenis ? 0xffffff : warna }; if (jenis) o.map = tekstur(jenis, warna); if (nyala) { o.emissive = new T.Color(nyala); o.emissiveIntensity = 0.9; }
    var m = new T.MeshLambertMaterial(o); cacheMat[key] = m; return m;
  }
  // UV kotak dibuat per meter supaya tekstur tidak melar
  function skalaUV(g, w, h, d) {
    var uv = g.attributes.uv, f = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]], i, k;
    for (i = 0; i < 6; i++) for (k = 0; k < 4; k++) { var n = i * 4 + k; uv.setXY(n, uv.getX(n) * f[i][0], uv.getY(n) * f[i][1]); }
    return g;
  }
  function kotak(g, w, h, d, x, y, z, warna, jenis, nyala) {
    var m = new T.Mesh(skalaUV(new T.BoxGeometry(w, h, d), w, h, d), bahan(warna, jenis, nyala)); m.position.set(x, y + h / 2, z); g.add(m); return m;
  }
  function silinder(g, rA, rB, h, x, y, z, warna, jenis, seg, nyala) {
    var geo = new T.CylinderGeometry(rA, rB, h, seg || 16); var uv = geo.attributes.uv, i; for (i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.PI * 2 * Math.max(rA, rB), uv.getY(i) * h);
    var m = new T.Mesh(geo, bahan(warna, jenis, nyala)); m.position.set(x, y + h / 2, z); g.add(m); return m;
  }
  function kerucut(g, r, h, x, y, z, warna, jenis, seg, putar) {
    var geo = new T.ConeGeometry(r, h, seg || 16); var uv = geo.attributes.uv, i; for (i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.PI * 2 * r, uv.getY(i) * h * 1.2);
    var m = new T.Mesh(geo, bahan(warna, jenis)); m.position.set(x, y + h / 2, z); if (putar) m.rotation.y = putar; g.add(m); return m;
  }
  function sub(g, x, y, z, rot) { var s = new T.Group(); s.position.set(x, y, z); s.rotation.y = rot || 0; g.add(s); return s; }

  // atap pelana: bubungan sepanjang sumbu x, lebar bentang sepanjang z
  function atapPelana(g, o) {
    var s = sub(g, o.x || 0, o.y, o.z || 0, o.rot), w = o.w, d = o.d, rh = o.rh, ov = o.ov == null ? 0.45 : o.ov, ovx = o.ovx == null ? 0.35 : o.ovx, half = d / 2 + ov, L = Math.hypot(half, rh) + 0.05, a = Math.atan2(rh, half), tebal = o.tebal || 0.16, tex = o.tex || 'genteng';
    [1, -1].forEach(function (sg) {
      var p = new T.Mesh(skalaUV(new T.BoxGeometry(w + ovx * 2, tebal, L), w + ovx * 2, tebal, L), bahan(o.warna, tex)); p.position.set(0, rh / 2 - 0.04, sg * half / 2); p.rotation.x = sg * a; s.add(p);
    });
    var sh = new T.Shape(); sh.moveTo(-d / 2, 0); sh.lineTo(d / 2, 0); sh.lineTo(0, rh - 0.02); sh.lineTo(-d / 2, 0);
    [1, -1].forEach(function (sg) { var geo = new T.ExtrudeGeometry(sh, { depth: 0.2, bevelEnabled: false }); var m = new T.Mesh(geo, bahan(o.dinding || 0xeadcb8, o.texDinding || 'plester')); m.rotation.y = Math.PI / 2; m.position.set(sg * (w / 2 - 0.1) + (sg > 0 ? 0 : 0), 0, 0); s.add(m); });
    var bub = new T.Mesh(new T.BoxGeometry(w + ovx * 2 + 0.1, 0.14, 0.26), bahan(o.bubungan || 0x3b2a1a)); bub.position.set(0, rh - 0.02, 0); s.add(bub);
    return s;
  }
  // rangka kayu pada dinding (tampak depan dan belakang di sumbu z, kiri kanan di sumbu x)
  function rangka(g, w, h, d, x, y, z, warnaKayu, jumlahX) {
    var t = 0.14, i, n = jumlahX || Math.max(2, Math.round(w / 1.6));
    [-1, 1].forEach(function (sg) {
      var zz = z + sg * (d / 2 + 0.02);
      for (i = 0; i <= n; i++) kotak(g, t, h, 0.1, x - w / 2 + (w * i) / n, y, zz, warnaKayu);
      kotak(g, w + t, t, 0.12, x, y, zz, warnaKayu); kotak(g, w + t, t, 0.12, x, y + h - t, zz, warnaKayu); kotak(g, w + t, t, 0.12, x, y + h * 0.5, zz, warnaKayu);
    });
    [-1, 1].forEach(function (sg) { var xx = x + sg * (w / 2 + 0.02); kotak(g, 0.1, h, t, xx, y, z - d / 2, warnaKayu); kotak(g, 0.1, h, t, xx, y, z + d / 2, warnaKayu); kotak(g, 0.12, t, d, xx, y, z, warnaKayu); kotak(g, 0.12, t, d, xx, y + h - t, z, warnaKayu); });
  }
  function jendela(g, x, y, z, rot, lebar, tinggi, o) {
    o = o || {}; var s = sub(g, x, y, z, rot), kayu = o.kayu || 0x5e3b22;
    kotak(s, lebar + 0.2, tinggi + 0.2, 0.1, 0, 0, 0.02, kayu); kotak(s, lebar, tinggi, 0.08, 0, 0.1, 0.06, 0x7fb6e6, null, 0x1a3d66);
    kotak(s, 0.06, tinggi, 0.1, 0, 0.1, 0.09, kayu); kotak(s, lebar, 0.06, 0.1, 0, 0.1 + tinggi / 2, 0.09, kayu);
    if (o.daun !== false) { kotak(s, lebar * 0.45, tinggi + 0.1, 0.06, -(lebar / 2 + lebar * 0.24), 0.05, 0.05, o.warnaDaun || 0x2f5d8a, 'kayu'); kotak(s, lebar * 0.45, tinggi + 0.1, 0.06, lebar / 2 + lebar * 0.24, 0.05, 0.05, o.warnaDaun || 0x2f5d8a, 'kayu'); }
    if (o.bunga !== false) { kotak(s, lebar + 0.3, 0.22, 0.3, 0, -0.18, 0.2, 0x6b4325, 'kayu'); [-0.3, -0.1, 0.1, 0.3].forEach(function (bx, i) { kotak(s, 0.14, 0.14, 0.14, bx * lebar / 0.6 * 0.5, 0.04, 0.2, [0xf472b6, 0xfacc15, 0xf87171, 0xc084fc][i]); kotak(s, 0.2, 0.1, 0.2, bx * lebar / 0.6 * 0.5, -0.02, 0.2, 0x3f8f3a); }); }
    return s;
  }
  function pintu(g, x, y, z, rot, lebar, tinggi, o) {
    o = o || {}; var s = sub(g, x, y, z, rot);
    kotak(s, lebar + 0.3, tinggi + 0.15, 0.12, 0, 0, 0.02, o.kusen || 0x4a2c16); kotak(s, lebar, tinggi, 0.1, 0, 0, 0.07, o.warna || 0x7a4a26, 'kayu');
    if (o.lengkung) { var m = new T.Mesh(new T.CylinderGeometry(lebar / 2, lebar / 2, 0.1, 14, 1, false, 0, Math.PI), bahan(o.warna || 0x7a4a26, 'kayu')); m.rotation.x = Math.PI / 2; m.rotation.z = Math.PI / 2 * 0; m.position.set(0, tinggi, 0.07); s.add(m); }
    kotak(s, 0.08, 0.08, 0.06, lebar * 0.3, tinggi * 0.45, 0.14, 0xfacc15); kotak(s, 0.06, tinggi, 0.12, 0, 0, 0.09, 0x4a2c16);
    return s;
  }
  function lentera(g, x, y, z) { var s = sub(g, x, y, z); kotak(s, 0.16, 0.05, 0.16, 0, 0.3, 0, 0x2a2a2a); kotak(s, 0.12, 0.22, 0.12, 0, 0.08, 0, 0xffd27a, null, 0xffa43a); kotak(s, 0.16, 0.05, 0.16, 0, 0.02, 0, 0x2a2a2a); kotak(s, 0.02, 0.4, 0.02, 0, 0.32, 0, 0x2a2a2a); return s; }
  function tong(g, x, y, z) { silinder(g, 0.28, 0.3, 0.7, x, y, z, 0x7a4a26, 'kayu', 12); silinder(g, 0.31, 0.31, 0.05, x, y + 0.2, z, 0x3a3a3a, null, 12); silinder(g, 0.31, 0.31, 0.05, x, y + 0.5, z, 0x3a3a3a, null, 12); }
  function peti(g, x, y, z, buah) { kotak(g, 0.7, 0.4, 0.5, x, y, z, 0x8b5a2b, 'kayu'); if (buah) for (var i = 0; i < 4; i++) kotak(g, 0.16, 0.16, 0.16, x - 0.24 + i * 0.16, y + 0.4, z + (i % 2) * 0.1 - 0.05, [0xef4444, 0xf59e0b, 0x84cc16, 0xef4444][i]); }
  function pagar(g, x0, z0, x1, z1, tinggi) {
    var dx = x1 - x0, dz = z1 - z0, pj = Math.hypot(dx, dz), n = Math.max(1, Math.round(pj / 1.2)), a = Math.atan2(-dz, dx), tg = tinggi || 0.8, i;
    for (i = 0; i <= n; i++) kotak(g, 0.12, tg, 0.12, x0 + dx * i / n, 0, z0 + dz * i / n, 0x6b4325, 'kayu');
    [0.3, 0.6].forEach(function (yy) { var r = kotak(g, pj, 0.08, 0.06, (x0 + x1) / 2, yy, (z0 + z1) / 2, 0x7a4a26, 'kayu'); r.rotation.y = a; });
  }
  function tangga(g, x, z, lebar, jml, rot, warna, jenis) {
    var s = sub(g, x, 0, z, rot), i; for (i = 0; i < jml; i++) kotak(s, lebar, 0.18, 0.4, 0, i * 0.18, i * 0.4, warna || 0xb4b0a6, jenis || 'batu'); return s;
  }
  function cerobong(g, x, y, z, tinggi) { kotak(g, 0.8, tinggi, 0.8, x, y, z, 0x9a9a92, 'batu'); kotak(g, 1.0, 0.18, 1.0, x, y + tinggi, z, 0x7a7a74, 'batu'); }
  function kanopi(g, x, y, z, lebar, dalam, warna, rot) {
    var s = sub(g, x, y, z, rot), p = new T.Mesh(skalaUV(new T.BoxGeometry(lebar, 0.08, dalam), lebar, 0.08, dalam), bahan(warna, 'belang')); p.rotation.x = 0.28; s.add(p);
    kotak(s, lebar, 0.18, 0.06, 0, -0.18, dalam / 2 - 0.05, warna, 'belang'); return s;
  }
  function papanTulisan(teks, lat, w, h, warna) {
    var key = 'papan' + teks + lat; if (!cacheTex[key]) {
      var cv = kanvas(256, 128, function (x, ww, hh) { x.fillStyle = warna || '#7a4a26'; x.fillRect(0, 0, ww, hh); x.strokeStyle = '#3b2210'; x.lineWidth = 10; x.strokeRect(5, 5, ww - 10, hh - 10); x.fillStyle = '#ffe9a8'; x.font = 'bold 66px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(teks, ww / 2, hh / 2 + 4); if (lat === 'ramuan') { x.clearRect(0, 0, 0, 0); } });
      cacheTex[key] = new T.CanvasTexture(cv);
    }
    return new T.Mesh(new T.BoxGeometry(w, h, 0.1), new T.MeshLambertMaterial({ map: cacheTex[key] }));
  }
  function papanRamuan(w, h) {
    if (!cacheTex.ramuan) cacheTex.ramuan = new T.CanvasTexture(kanvas(128, 128, function (x, ww, hh) { x.fillStyle = '#7a4a26'; x.fillRect(0, 0, ww, hh); x.strokeStyle = '#3b2210'; x.lineWidth = 8; x.strokeRect(4, 4, ww - 8, hh - 8); x.fillStyle = '#c084fc'; x.beginPath(); x.arc(64, 78, 30, 0, Math.PI * 2); x.fill(); x.fillStyle = '#e9d5ff'; x.fillRect(54, 22, 20, 30); x.fillStyle = '#f5f3ff'; x.beginPath(); x.arc(52, 70, 8, 0, Math.PI * 2); x.fill(); }));
    return new T.Mesh(new T.BoxGeometry(w, h, 0.1), new T.MeshLambertMaterial({ map: cacheTex.ramuan }));
  }
  function bendera(g, x, y, z, warna) { kotak(g, 0.06, 1.9, 0.06, x, y, z, 0x4a2c16); kotak(g, 0.5, 0.9, 0.04, x + 0.28, y + 0.9, z, warna); }
  function pohon(g, x, z, tinggi, warna) { silinder(g, 0.18, 0.26, tinggi * 0.5, x, 0, z, 0x6b4325, 'kayu', 8); [[0, 0.55, 0, 1.2], [0.6, 0.45, 0.2, 0.9], [-0.5, 0.5, -0.3, 0.9]].forEach(function (q) { var m = new T.Mesh(new T.IcosahedronGeometry(q[3] * tinggi * 0.35, 0), bahan(warna || 0x4c9a3a)); m.position.set(x + q[0] * tinggi * 0.3, tinggi * (0.45 + q[1] * 0.4), z + q[2] * tinggi * 0.3); g.add(m); }); }

  // ----- gabung semua mesh menjadi satu per bahan -----
  function gabung(g) {
    g.updateMatrixWorld(true); var per = {}, root = new T.Group();
    g.traverse(function (o) {
      if (!o.isMesh) return; var geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); geo.applyMatrix4(o.matrixWorld);
      if (!geo.attributes.uv) { var u = new Float32Array(geo.attributes.position.count * 2); geo.setAttribute('uv', new T.BufferAttribute(u, 2)); }
      var k = o.material.uuid; (per[k] = per[k] || { m: o.material, g: [] }).g.push(geo);
    });
    Object.keys(per).forEach(function (k) {
      var l = per[k].g, n = 0, i; l.forEach(function (q) { n += q.attributes.position.count; });
      var p = new Float32Array(n * 3), nr = new Float32Array(n * 3), uv = new Float32Array(n * 2), o = 0;
      l.forEach(function (q) { p.set(q.attributes.position.array, o * 3); nr.set(q.attributes.normal.array, o * 3); uv.set(q.attributes.uv.array, o * 2); o += q.attributes.position.count; q.dispose(); });
      var geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(p, 3)); geo.setAttribute('normal', new T.BufferAttribute(nr, 3)); geo.setAttribute('uv', new T.BufferAttribute(uv, 2)); geo.computeBoundingSphere();
      var m = new T.Mesh(geo, per[k].m); root.add(m);
    });
    return root;
  }

  var CRM = 0xeadcb8, KYU = 0x5e3b22;

  var M = {
    desa: function (g) {   // 1. rumah pedesaan
      kotak(g, 6, 0.5, 4.4, 0, 0, 0, 0x8a8a82, 'batu'); kotak(g, 5.8, 2.3, 4.2, 0, 0.5, 0, CRM, 'plester'); rangka(g, 5.8, 2.3, 4.2, 0, 0.5, 0, KYU);
      atapPelana(g, { y: 2.8, w: 5.8, d: 4.2, rh: 1.8, ov: 0.55, warna: 0xb83a2e });
      cerobong(g, 1.7, 3.0, -1.0, 2.2);
      atapPelana(g, { x: 0, y: 3.8, z: 1.2, w: 1.5, d: 1.5, rh: 0.8, ov: 0.2, ovx: 0.2, rot: Math.PI / 2, warna: 0xb83a2e }); kotak(g, 1.0, 0.7, 0.8, 0, 3.4, 1.9, CRM, 'plester'); jendela(g, 0, 3.55, 2.34, 0, 0.5, 0.4, { daun: false, bunga: false });
      pintu(g, 1.0, 0.5, 2.15, 0, 0.9, 1.8, {}); jendela(g, -1.6, 1.4, 2.15, 0, 0.8, 0.8); jendela(g, 2.3, 1.4, -0.3, Math.PI / 2, 0.8, 0.8, {}); jendela(g, -1.6, 1.4, -2.15, Math.PI, 0.8, 0.8);
      kotak(g, 2.6, 0.12, 1.6, -1.9, 0.5, 3.1, 0x8b5a2b, 'kayu'); [-3.0, -0.8].forEach(function (px) { kotak(g, 0.16, 2.0, 0.16, px, 0.5, 3.8, KYU, 'kayu'); });
      var p = new T.Mesh(skalaUV(new T.BoxGeometry(3.0, 0.14, 2.0), 3, 0.14, 2), bahan(0xb83a2e, 'genteng')); p.position.set(-1.9, 2.75, 3.0); p.rotation.x = 0.28; g.add(p);
      tangga(g, -1.9, 3.9, 1.6, 2, 0, 0xb4b0a6); lentera(g, -0.8, 1.7, 3.85); lentera(g, 0.2, 1.8, 2.3);
      pagar(g, -3.4, 4.9, 3.2, 4.9); pagar(g, 3.2, 4.9, 3.2, 3.0); tong(g, 3.5, 0, 1.8); peti(g, -3.4, 0.5, 2.4, 1);
    },
    batu: function (g) {   // 2. rumah batu klasik
      kotak(g, 5.6, 2.6, 4.4, 0, 0, 0, 0x9a9a92, 'batu'); kotak(g, 5.8, 0.18, 4.6, 0, 0, 0, 0x7a7a74, 'batu');
      atapPelana(g, { y: 2.6, w: 5.6, d: 4.4, rh: 1.9, ov: 0.5, warna: 0x2f4a8a, dinding: 0x9a9a92, texDinding: 'batu' });
      cerobong(g, -1.9, 3.0, 0.8, 2.6);
      pintu(g, 0, 0.18, 2.22, 0, 1.0, 1.7, { lengkung: true, kusen: 0x5a5a54 }); tangga(g, 0, 2.7, 1.8, 2, 0, 0xb4b0a6);
      jendela(g, -1.9, 1.1, 2.22, 0, 0.8, 0.9); jendela(g, 1.9, 1.1, 2.22, 0, 0.8, 0.9); jendela(g, 2.82, 1.1, 0.4, Math.PI / 2, 0.8, 0.9); jendela(g, -2.82, 1.1, -0.4, -Math.PI / 2, 0.8, 0.9);
      lentera(g, -0.9, 1.7, 2.3); lentera(g, 0.9, 1.7, 2.3); pagar(g, -3.2, 3.7, -1.2, 3.7); pagar(g, 1.2, 3.7, 3.2, 3.7); tong(g, 3.3, 0, 1.5); tong(g, -3.2, 0, 2.2);
      [[-2.4, 3.3], [2.6, 3.3]].forEach(function (q) { kotak(g, 0.5, 0.25, 0.4, q[0], 0, q[1], 0x6b4325, 'kayu'); kotak(g, 0.34, 0.2, 0.26, q[0], 0.25, q[1], 0xf472b6); });
    },
    keluarga: function (g) {   // 3. rumah keluarga medieval (2 lantai)
      kotak(g, 5.4, 0.5, 4.4, 0, 0, 0, 0x8a8a82, 'batu'); kotak(g, 5.2, 2.1, 4.2, 0, 0.5, 0, CRM, 'plester'); rangka(g, 5.2, 2.1, 4.2, 0, 0.5, 0, KYU);
      kotak(g, 5.7, 0.2, 4.7, 0, 2.6, 0, KYU, 'kayu'); kotak(g, 5.6, 2.1, 4.6, 0, 2.8, 0, CRM, 'plester'); rangka(g, 5.6, 2.1, 4.6, 0, 2.8, 0, KYU);
      atapPelana(g, { y: 4.9, w: 5.6, d: 4.6, rh: 1.9, ov: 0.5, warna: 0xb83a2e }); cerobong(g, 1.8, 5.1, -1.0, 2.0);
      atapPelana(g, { y: 5.9, z: 1.4, w: 1.4, d: 1.4, rh: 0.7, ov: 0.2, ovx: 0.2, rot: Math.PI / 2, warna: 0xb83a2e }); kotak(g, 1.0, 0.6, 0.8, 0, 5.4, 2.1, CRM, 'plester');
      pintu(g, -1.2, 0.5, 2.1, 0, 0.9, 1.8, { lengkung: true }); jendela(g, 1.2, 1.3, 2.1, 0, 0.8, 0.8); jendela(g, -1.6, 3.5, 2.35, 0, 0.7, 0.9); jendela(g, 1.7, 3.5, 2.35, 0, 0.7, 0.9);
      kotak(g, 3.0, 0.14, 1.1, 0.1, 2.6, 2.7, 0x8b5a2b, 'kayu'); pagar(g, -1.4, 3.25, 1.6, 3.25, 0.9); pagar(g, -1.4, 3.25, -1.4, 2.4, 0.9); pagar(g, 1.6, 3.25, 1.6, 2.4, 0.9);
      tangga(g, 3.5, -1.4, 0.9, 8, Math.PI, 0x8b5a2b, 'kayu'); kotak(g, 0.9, 0.16, 0.9, 3.5, 1.44, -0.9, 0x8b5a2b, 'kayu'); bendera(g, 2.9, 0.5, 2.4, 0x2f5d8a);
      pagar(g, -3.5, 3.9, 3.5, 3.9); tong(g, -3.0, 0, 2.7); peti(g, 3.2, 0.5, 2.8, 1); lentera(g, 0.2, 1.9, 2.3);
    },
    penginapan: function (g) {   // 4. penginapan
      kotak(g, 8, 0.5, 5.2, 0, 0, 0, 0x8a8a82, 'batu'); kotak(g, 7.8, 2.2, 5.0, 0, 0.5, 0, CRM, 'plester'); rangka(g, 7.8, 2.2, 5.0, 0, 0.5, 0, KYU, 5);
      kotak(g, 8.2, 0.2, 5.4, 0, 2.7, 0, KYU, 'kayu'); kotak(g, 7.8, 2.0, 5.0, 0, 2.9, 0, CRM, 'plester'); rangka(g, 7.8, 2.0, 5.0, 0, 2.9, 0, KYU, 5);
      atapPelana(g, { y: 4.9, w: 7.8, d: 5.0, rh: 2.0, ov: 0.5, warna: 0x2f4a8a }); cerobong(g, 2.6, 5.2, -1.2, 2.2);
      atapPelana(g, { y: 4.9, z: 2.5, w: 3.0, d: 2.4, rh: 1.3, ov: 0.3, ovx: 0.3, rot: Math.PI / 2, warna: 0x2f4a8a }); kotak(g, 2.2, 2.0, 0.3, 0, 2.9, 2.55, CRM, 'plester');
      var pn = papanTulisan('INN', '', 1.7, 0.85); pn.position.set(0, 3.0, 3.1); g.add(pn);
      pintu(g, 0, 0.5, 2.52, 0, 1.2, 1.9, { lengkung: true }); jendela(g, -2.4, 1.4, 2.52, 0, 0.9, 0.9); jendela(g, 2.4, 1.4, 2.52, 0, 0.9, 0.9); jendela(g, -3.0, 3.7, 2.52, 0, 0.8, 0.9); jendela(g, 3.0, 3.7, 2.52, 0, 0.8, 0.9); jendela(g, 0, 3.7, 2.7, 0, 0.8, 0.9, { daun: false });
      var p = new T.Mesh(skalaUV(new T.BoxGeometry(8.4, 0.14, 1.6), 8.4, 0.14, 1.6), bahan(0x2f4a8a, 'genteng')); p.position.set(0, 2.65, 3.2); p.rotation.x = 0.25; g.add(p);
      [-3.8, -1.4, 1.4, 3.8].forEach(function (px) { kotak(g, 0.18, 2.2, 0.18, px, 0.5, 3.9, KYU, 'kayu'); });
      tangga(g, 0, 4.2, 2.4, 3, 0, 0xb4b0a6); lentera(g, -1.4, 1.8, 3.95); lentera(g, 1.4, 1.8, 3.95); tong(g, -3.6, 0, 3.3); tong(g, 3.6, 0, 3.3); tong(g, 4.4, 0, 1.0); peti(g, -4.4, 0.5, 1.0, 1);
      kotak(g, 1.2, 0.14, 0.9, 4.6, 2.9, 1.5, 0x8b5a2b, 'kayu'); bendera(g, -4.3, 0.5, 3.4, 0x2f5d8a);
    },
    toko: function (g) {   // 5. toko ramuan
      kotak(g, 5.6, 0.4, 4.6, 0, 0, 0, 0x8a8a82, 'batu'); kotak(g, 5.4, 2.4, 4.4, 0, 0.4, 0, CRM, 'plester'); rangka(g, 5.4, 2.4, 4.4, 0, 0.4, 0, KYU);
      atapPelana(g, { y: 2.8, w: 5.4, d: 4.4, rh: 1.9, ov: 0.5, warna: 0xb83a2e }); cerobong(g, -1.9, 3.0, -1.0, 2.2);
      atapPelana(g, { y: 3.6, z: 1.5, w: 2.4, d: 1.8, rh: 1.1, ov: 0.25, ovx: 0.25, rot: Math.PI / 2, warna: 0xb83a2e }); kotak(g, 1.6, 1.0, 0.4, 0, 3.0, 2.0, CRM, 'plester');
      var pr = papanRamuan(1.2, 1.2); pr.position.set(0, 3.5, 2.5); g.add(pr);
      pintu(g, 1.2, 0.4, 2.22, 0, 1.0, 1.8, {}); jendela(g, -1.6, 1.3, 2.22, 0, 1.0, 0.9, { bunga: false, daun: false }); jendela(g, 2.72, 1.5, -0.2, Math.PI / 2, 0.8, 0.8); jendela(g, -2.72, 1.5, -0.2, -Math.PI / 2, 0.8, 0.8);
      kanopi(g, 0, 2.6, 2.7, 5.0, 1.5, 0x2f6fb0, 0); [-2.3, 2.3].forEach(function (px) { kotak(g, 0.14, 2.3, 0.14, px, 0.4, 3.4, KYU, 'kayu'); });
      peti(g, -1.8, 0.4, 3.0, 1); peti(g, -1.0, 0.4, 3.1, 1); kotak(g, 1.2, 0.8, 0.7, 2.0, 0.4, 3.0, 0x7a4a26, 'kayu'); tong(g, -2.9, 0, 3.0); tong(g, 3.0, 0, 3.2);
      [0xa855f7, 0x3b82f6, 0xef4444].forEach(function (cb, i) { silinder(g, 0.09, 0.09, 0.24, 1.6 + i * 0.35, 1.2, 3.0, cb, null, 8, cb); });
      lentera(g, -0.1, 1.9, 2.3); tangga(g, 1.2, 2.5, 1.2, 2, 0, 0xb4b0a6); pagar(g, -3.2, 4.4, 3.2, 4.4);
    },
    kastil: function (g) {   // 6. rumah mewah (kastil kecil)
      kotak(g, 7.0, 0.35, 5.6, 0, 0, 0, 0xcfc9bd, 'batu'); kotak(g, 6.2, 3.6, 4.8, 0, 0.35, 0, 0xe6e0d2, 'batu'); kotak(g, 6.4, 0.2, 5.0, 0, 3.8, 0, 0xcfc9bd, 'batu');
      [[-3.2, -2.5], [3.2, -2.5], [-3.2, 2.5], [3.2, 2.5]].forEach(function (q) { silinder(g, 0.95, 1.0, 6.0, q[0], 0, q[1], 0xe6e0d2, 'batu', 14); silinder(g, 1.1, 1.1, 0.18, q[0], 4.9, q[1], 0xcfc9bd, 'batu', 14); kerucut(g, 1.35, 2.6, q[0], 6.0, q[1], 0x2f4a8a, 'genteng', 14); jendela(g, q[0], 3.3, q[1] + (q[1] > 0 ? 0.95 : -0.95), q[1] > 0 ? 0 : Math.PI, 0.5, 0.8, { daun: false, bunga: false }); });
      atapPelana(g, { y: 4.0, w: 6.2, d: 4.8, rh: 2.2, ov: 0.3, ovx: 0.2, warna: 0x2f4a8a, dinding: 0xe6e0d2, texDinding: 'batu' });
      atapPelana(g, { y: 4.0, z: 2.0, w: 2.8, d: 2.2, rh: 2.0, ov: 0.1, ovx: 0.1, rot: Math.PI / 2, warna: 0x2f4a8a }); kotak(g, 2.4, 2.0, 0.3, 0, 4.0, 2.45, 0xe6e0d2, 'batu');
      pintu(g, 0, 0.35, 2.42, 0, 1.3, 2.1, { lengkung: true, kusen: 0xcfc9bd }); jendela(g, -1.7, 1.6, 2.42, 0, 0.7, 1.2, { daun: false, bunga: false }); jendela(g, 1.7, 1.6, 2.42, 0, 0.7, 1.2, { daun: false, bunga: false }); jendela(g, 0, 3.0, 2.62, 0, 0.8, 0.9, { daun: false, bunga: false });
      jendela(g, -1.7, 3.0, 2.42, 0, 0.6, 0.8, { daun: false, bunga: false }); jendela(g, 1.7, 3.0, 2.42, 0, 0.6, 0.8, { daun: false, bunga: false });
      tangga(g, 0, 2.9, 2.6, 3, 0, 0xcfc9bd); bendera(g, -1.6, 0.35, 2.8, 0x2f5d8a); bendera(g, 1.2, 0.35, 2.8, 0x2f5d8a);
      silinder(g, 1.0, 1.1, 0.35, 0, 0, 5.2, 0xcfc9bd, 'batu', 20); silinder(g, 0.85, 0.85, 0.3, 0, 0.1, 5.2, 0x5fb4e8, null, 20, 0x1a5f8a); silinder(g, 0.16, 0.2, 0.9, 0, 0.35, 5.2, 0xcfc9bd, 'batu', 10);
      var x; for (x = -3.5; x <= 3.5; x += 0.7) { if (Math.abs(x) < 1.0) continue; kotak(g, 0.2, 0.9, 0.2, x, 0.35, 6.0, 0xe6e0d2, 'batu'); } kotak(g, 2.6, 0.12, 0.2, -2.3, 1.1, 6.0, 0xcfc9bd, 'batu'); kotak(g, 2.6, 0.12, 0.2, 2.3, 1.1, 6.0, 0xcfc9bd, 'batu');
    },
    tani: function (g) {   // 7. rumah pertanian beratap jerami
      kotak(g, 5.8, 0.4, 4.6, 0, 0, 0, 0x8a8a82, 'batu'); kotak(g, 5.6, 2.2, 4.4, 0, 0.4, 0, CRM, 'plester'); rangka(g, 5.6, 2.2, 4.4, 0, 0.4, 0, KYU);
      atapPelana(g, { y: 2.6, w: 5.6, d: 4.4, rh: 2.3, ov: 1.1, ovx: 0.6, tebal: 0.3, tex: 'jerami', warna: 0xa8802e, bubungan: 0x7a5a20 }); cerobong(g, 1.8, 3.0, -0.8, 2.8);
      pintu(g, 0.9, 0.4, 2.22, 0, 0.9, 1.8, {}); jendela(g, -1.6, 1.3, 2.22, 0, 0.8, 0.8); jendela(g, 2.82, 1.4, 0, Math.PI / 2, 0.8, 0.8); jendela(g, -1.6, 1.4, -2.22, Math.PI, 0.8, 0.8);
      kotak(g, 5.6, 0.14, 1.7, 0, 0.4, 3.1, 0x8b5a2b, 'kayu'); [-2.7, -0.9, 0.9, 2.7].forEach(function (px) { kotak(g, 0.18, 2.1, 0.18, px, 0.4, 3.8, KYU, 'kayu'); });
      tangga(g, 0, 4.0, 1.8, 2, 0, 0x8b5a2b, 'kayu'); lentera(g, -0.9, 1.9, 3.8);
      [[-3.8, 1.8], [-4.4, 2.6], [-3.6, 3.0]].forEach(function (q) { var m = silinder(g, 0.4, 0.4, 0.7, q[0], 0, q[1], 0xb8923a, 'jerami', 12); m.rotation.z = Math.PI / 2; m.position.y = 0.4; });
      kotak(g, 1.6, 0.14, 0.9, 3.9, 0.5, 2.6, 0x8b5a2b, 'kayu'); [-0.65, 0.65].forEach(function (wx) { var r = silinder(g, 0.4, 0.4, 0.08, 3.9 + wx, 0.1, 3.1, 0x6b4325, 'kayu', 14); r.rotation.x = Math.PI / 2; r.position.y = 0.45; });
      pagar(g, -4.6, 4.6, 4.6, 4.6); pagar(g, 4.6, 4.6, 4.6, 1.6); pagar(g, -4.6, 4.6, -4.6, 1.2); tong(g, 3.0, 0, 3.6);
    },
    jepang: function (g) {   // 8. rumah jepang tradisional
      kotak(g, 6.6, 0.5, 5.2, 0, 0, 0, 0x8a8a82, 'batu'); kotak(g, 5.6, 2.2, 4.2, 0, 0.5, 0, 0xf2ead8, 'plester'); rangka(g, 5.6, 2.2, 4.2, 0, 0.5, 0, 0x3a2a22, 6);
      kerucut(g, 4.75, 1.3, 0, 2.7, 0, 0x2a3552, 'genteng', 4, Math.PI / 4); kotak(g, 4.3, 0.12, 3.5, 0, 4.0, 0, 0x3a2a22); kotak(g, 3.6, 1.6, 2.8, 0, 4.0, 0, 0xf2ead8, 'plester'); rangka(g, 3.6, 1.6, 2.8, 0, 4.0, 0, 0x3a2a22, 4);
      kerucut(g, 3.55, 1.5, 0, 5.6, 0, 0x2a3552, 'genteng', 4, Math.PI / 4); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) { var m = new T.Mesh(new T.ConeGeometry(0.28, 0.8, 4), bahan(0x2a3552)); m.position.set(q[0] * 3.3, 3.1, q[1] * 3.3); m.rotation.z = -q[0] * 0.5; m.rotation.x = q[1] * 0.5; g.add(m); });
      pintu(g, 0, 0.5, 2.12, 0, 1.4, 1.8, { warna: 0xb08968 }); jendela(g, -1.9, 1.5, 2.12, 0, 0.9, 0.9, { daun: false, bunga: false, kayu: 0x3a2a22 }); jendela(g, 1.9, 1.5, 2.12, 0, 0.9, 0.9, { daun: false, bunga: false, kayu: 0x3a2a22 }); jendela(g, 0, 4.6, 1.42, 0, 0.9, 0.7, { daun: false, bunga: false, kayu: 0x3a2a22 });
      kotak(g, 6.0, 0.14, 1.2, 0, 0.5, 2.8, 0x8b5a2b, 'kayu'); [-2.8, 2.8].forEach(function (px) { kotak(g, 0.16, 1.6, 0.16, px, 0.5, 3.3, 0x3a2a22, 'kayu'); }); tangga(g, 0, 3.6, 2.2, 3, 0, 0xb4b0a6);
      lentera(g, -1.3, 1.8, 3.3); lentera(g, 1.3, 1.8, 3.3); var l2 = sub(g, 2.6, 0, 4.2); silinder(l2, 0.28, 0.28, 0.5, 0, 1.4, 0, 0xdc2626, null, 10, 0xb91c1c); kotak(l2, 0.04, 1.4, 0.04, 0, 0, 0, 0x2a2a2a);
      pohon(g, -4.4, 2.2, 3.2, 0xf9a8d4); kotak(g, 1.2, 0.3, 0.9, -3.6, 0, 4.0, 0x9a9a92, 'batu'); pagar(g, -3.0, 4.9, 3.0, 4.9, 0.6);
    },
    menara: function (g) {   // 9. rumah menara
      silinder(g, 2.35, 2.45, 0.5, 0, 0, 0, 0x8a8a82, 'batu', 20); silinder(g, 2.1, 2.2, 4.6, 0, 0.5, 0, 0xcfc4a8, 'batu', 20);
      kerucut(g, 3.1, 0.9, 0, 3.0, 0, 0x2f4a8a, 'genteng', 20); silinder(g, 2.6, 2.6, 0.18, 0, 5.1, 0, 0x7a4a26, 'kayu', 20);
      var i; for (i = 0; i < 16; i++) { var a = i / 16 * Math.PI * 2; kotak(g, 0.1, 0.8, 0.1, Math.sin(a) * 2.55, 5.28, Math.cos(a) * 2.55, 0x7a4a26, 'kayu'); }
      silinder(g, 2.58, 2.58, 0.08, 0, 6.05, 0, 0x6b4325, 'kayu', 20); silinder(g, 1.7, 1.8, 1.5, 0, 5.28, 0, 0xcfc4a8, 'batu', 18); kerucut(g, 2.3, 2.6, 0, 6.8, 0, 0x2f4a8a, 'genteng', 18);
      pintu(g, 0, 0.5, 2.0, 0, 1.0, 1.8, { lengkung: true }); tangga(g, 0, 2.5, 1.8, 3, 0, 0xb4b0a6);
      [0.9, -0.9].forEach(function (a, k) { jendela(g, Math.sin(a + 0.4) * 2.05, 2.4, Math.cos(a + 0.4) * 2.05, a + 0.4, 0.6, 0.9, { bunga: false }); }); jendela(g, 0, 2.4, -2.1, Math.PI, 0.6, 0.9, { bunga: false });
      jendela(g, 0, 5.9, 1.75, 0, 0.6, 0.9, { bunga: false }); jendela(g, 1.7, 5.9, 0, Math.PI / 2, 0.6, 0.9, { bunga: false }); jendela(g, -1.7, 5.9, 0, -Math.PI / 2, 0.6, 0.9, { bunga: false });
      bendera(g, 2.9, 0.5, 2.2, 0x2f5d8a); lentera(g, -0.9, 1.7, 2.15); lentera(g, 0.9, 1.7, 2.15); pagar(g, -3.2, 3.6, 3.2, 3.6); pagar(g, 3.2, 3.6, 3.2, 1.8); pagar(g, -3.2, 3.6, -3.2, 1.8); tong(g, 3.5, 0, 0.5);
    },
    magis: function (g) {   // 10. rumah magis ungu
      kotak(g, 5.4, 0.35, 4.6, 0, 0, 0, 0xcfc9bd, 'batu'); kotak(g, 5.0, 2.6, 4.2, 0, 0.35, 0, 0xe6dfd0, 'batu');
      atapPelana(g, { y: 2.95, w: 5.0, d: 4.2, rh: 2.4, ov: 0.45, warna: 0x6d3fb0, dinding: 0xe6dfd0, texDinding: 'batu' });
      atapPelana(g, { y: 2.95, z: 0.6, w: 4.0, d: 3.2, rh: 3.2, ov: 0.2, ovx: 0.3, rot: Math.PI / 2, warna: 0x7c4cc4 }); kotak(g, 3.2, 2.0, 0.3, 0, 2.95, 2.0, 0xe6dfd0, 'batu');
      [[-2.6, -1.8, 4.5], [2.6, -1.8, 5.5]].forEach(function (q) { silinder(g, 0.65, 0.7, q[2], q[0], 0, q[1], 0xe6dfd0, 'batu', 12); kerucut(g, 0.9, 2.2, q[0], q[2], q[1], 0x7c4cc4, 'genteng', 12); var s = new T.Mesh(new T.OctahedronGeometry(0.16), new T.MeshLambertMaterial({ color: 0xc084fc, emissive: 0x9333ea, emissiveIntensity: 1 })); s.position.set(q[0], q[2] + 2.5, q[1]); g.add(s); });
      pintu(g, 0, 0.35, 2.22, 0, 1.2, 2.0, { lengkung: true, warna: 0x5b2a86, kusen: 0xcfc9bd }); jendela(g, -1.8, 1.4, 2.22, 0, 0.7, 1.1, { daun: false, bunga: false }); jendela(g, 1.8, 1.4, 2.22, 0, 0.7, 1.1, { daun: false, bunga: false });
      var gl = new T.Mesh(new T.BoxGeometry(0.9, 1.5, 0.1), new T.MeshLambertMaterial({ color: 0xc084fc, emissive: 0x9333ea, emissiveIntensity: 1.1 })); gl.position.set(0, 4.3, 2.18); g.add(gl);
      tangga(g, 0, 2.7, 2.2, 3, 0, 0xcfc9bd); [[-3.2, 3.6], [3.2, 3.6]].forEach(function (q) { kotak(g, 0.7, 0.9, 0.7, q[0], 0, q[1], 0xcfc9bd, 'batu'); var c = new T.Mesh(new T.OctahedronGeometry(0.4), new T.MeshLambertMaterial({ color: 0xc084fc, emissive: 0x9333ea, emissiveIntensity: 1 })); c.scale.y = 1.6; c.position.set(q[0], 1.6, q[1]); g.add(c); });
      lentera(g, -1.0, 1.9, 2.3); lentera(g, 1.0, 1.9, 2.3); pagar(g, -3.4, 4.6, -1.6, 4.6, 0.6); pagar(g, 1.6, 4.6, 3.4, 4.6, 0.6);
    }
  };

  var DAFTAR = [
    ['desa', '🏡', 'Rumah Pedesaan', 9000, 'Rumah rangka kayu dengan teras, cerobong batu, dan pagar bunga.', 6.2, 5.2, 6.0, 4.4],
    ['batu', '🪨', 'Rumah Batu Klasik', 11000, 'Rumah batu beratap biru dengan pintu lengkung dan pot bunga.', 5.8, 4.6, 5.6, 4.4],
    ['keluarga', '🏘', 'Rumah Keluarga Medieval', 20000, 'Dua lantai dengan balkon, tangga luar, dan jendela atap.', 5.8, 5.0, 5.6, 4.6],
    ['penginapan', '🍺', 'Penginapan (Inn)', 34000, 'Penginapan lebar dengan papan INN, teras beratap, dan balkon.', 8.4, 5.6, 8.0, 5.2],
    ['toko', '⚗', 'Toko Ramuan', 15000, 'Toko beratap merah dengan kanopi biru-putih dan papan ramuan.', 5.8, 4.8, 5.6, 4.6],
    ['kastil', '🏰', 'Rumah Mewah (Kastil Kecil)', 60000, 'Empat menara, atap biru, air mancur, dan bendera kerajaan.', 7.6, 6.4, 7.2, 5.8],
    ['tani', '🌾', 'Rumah Pertanian', 8000, 'Atap jerami besar, jerami gulung, gerobak, dan pagar kebun.', 6.4, 5.0, 5.8, 4.6],
    ['jepang', '⛩', 'Rumah Jepang Tradisional', 26000, 'Dua tingkat atap melengkung, lentera merah, dan sakura.', 7.0, 5.6, 6.6, 5.2],
    ['menara', '🗼', 'Rumah Menara', 28000, 'Menara batu dua balkon kayu dengan atap kerucut biru.', 5.4, 5.4, 4.8, 4.8],
    ['magis', '🔮', 'Rumah Magis', 38000, 'Atap ungu menjulang, menara kristal, jendela bercahaya.', 6.0, 5.2, 5.6, 4.6]
  ];
  var hasil = DAFTAR.map(function (q) {
    var id = q[0], w = q[5], d = q[6], bw = q[7], bd = q[8], cache = null;
    var ke = id === 'menara' ? [-2.4, -2.4, 2.4, 2.4, 7] : id === 'penginapan' ? [-4, -2.6, 4, 2.6, 5] : [-bw / 2, -bd / 2, bw / 2, bd / 2, 4];
    return { id: id, ikon: q[1], nama: q[2], harga: q[3], ket: q[4], w: w, d: d, kotak: [ke], buat: function () { var g = new T.Group(); M[id](g); var r = gabung(g); return r; } };
  });
  window.RumahIsekai = { daftar: hasil };
})();
