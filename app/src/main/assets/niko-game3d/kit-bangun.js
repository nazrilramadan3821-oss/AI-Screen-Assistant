/* Kit bangunan NOVATRIX (dipakai apa adanya dari kit buatan pemilik game) - dipasang untuk fitur bangun rumah.
   Bahan diganti Lambert supaya ringan di HP. Bagian bawah file menambah API: NovaKit.daftar, NovaKit.buat(nama). */
(function () {
  'use strict';
  function LM(o) { var p = {}; for (var k in o) if (k !== 'roughness' && k !== 'metalness') p[k] = o[k]; if (p.emissive) { p.emissiveIntensity = Math.min(1, (p.emissiveIntensity || 1) * 0.55); } return new THREE.MeshLambertMaterial(p); }
/* ================================================================
   MATERIALS — warna sesuai standar fantasi NOVATRIX
   ================================================================ */
const M = {
  wood_light:   LM({ color: 0x9b7a4d, roughness: 0.85 }),
  wood_dark:    LM({ color: 0x4a3525, roughness: 0.90 }),
  wood_old:     LM({ color: 0x6b5040, roughness: 0.95 }),
  stone_gray:   LM({ color: 0x8a8880, roughness: 0.95 }),
  stone_dark:   LM({ color: 0x5a5850, roughness: 0.95 }),
  stone_sand:   LM({ color: 0xc8b690, roughness: 0.90 }),
  brick_red:    LM({ color: 0x9b4a32, roughness: 0.95 }),
  marble_white: LM({ color: 0xe8e4d8, roughness: 0.35 }),
  iron_dark:    LM({ color: 0x2a2a2e, roughness: 0.50, metalness: 0.8 }),
  iron_light:   LM({ color: 0x555560, roughness: 0.40, metalness: 0.85 }),
  glass:        LM({ color: 0xa8c8e0, roughness: 0.08, metalness: 0.05, transparent: true, opacity: 0.55 }),
  roof_red:     LM({ color: 0x8b3a2a, roughness: 0.90 }),
  roof_slate:   LM({ color: 0x4a4a52, roughness: 0.85 }),
  thatch:       LM({ color: 0xc4a860, roughness: 1.00 }),
  glow_orange:  LM({ color: 0xffaa55, emissive: 0xff6633, emissiveIntensity: 1.8, roughness: 0.30 }),
  glow_blue:    LM({ color: 0x6688ff, emissive: 0x4466ff, emissiveIntensity: 1.8, roughness: 0.30 }),
  fabric_red:   LM({ color: 0xa8382c, roughness: 0.95 }),
  fabric_blue:  LM({ color: 0x2c4a7a, roughness: 0.95 }),
  foliage:      LM({ color: 0x4a7a2a, roughness: 0.95 }),
};

/* ================================================================
   HELPERS
   ================================================================ */
const COMPONENTS = [];
const CATEGORIES = {};

/** Box dengan origin bottom-center (y = 0 di dasar) */
function box(w, h, d, mat, x=0, y=0, z=0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(0, h/2, 0);
  const m = new THREE.Mesh(g, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Cylinder dengan origin bottom-center */
function cyl(rt, rb, h, seg, mat, x=0, y=0, z=0) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  g.translate(0, h/2, 0);
  const m = new THREE.Mesh(g, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

/** Snap point — empty Object3D */
function snap(x, y, z, name='snap') {
  const o = new THREE.Object3D();
  o.position.set(x, y, z);
  o.name = name;
  return o;
}

/** Buat komponen; args bisa berupa Mesh atau fungsi(g) */
function comp(name, category, ...args) {
  const g = new THREE.Group();
  g.name = name;
  g.userData.category = category;
  args.forEach(arg => {
    if (arg instanceof THREE.Object3D) g.add(arg);
    else if (typeof arg === 'function') arg(g);
  });
  COMPONENTS.push(g);
  (CATEGORIES[category] ||= []).push(g);
  return g;
}

/** Helper: wall dengan opening (pintu/jendela) */
function wallWithOpening(w, h, t, mat, holeW, holeH, holeY) {
  const parts = [];
  const holeTop = holeY + holeH/2;
  const holeBot = holeY - holeH/2;
  if (holeBot > 0) parts.push(box(w, holeBot, t, mat));
  if (holeTop < h) parts.push(box(w, h - holeTop, t, mat, 0, holeTop, 0));
  const sideW = (w - holeW) / 2;
  if (sideW > 0) {
    parts.push(box(sideW, holeH, t, mat, -holeW/2 - sideW/2, holeBot, 0));
    parts.push(box(sideW, holeH, t, mat,  holeW/2 + sideW/2, holeBot, 0));
  }
  return parts;
}

/** Helper: tangga lurus */
function buildStairs(g, width, depth, height, steps, mat) {
  const stepH = height / steps;
  const stepD = depth / steps;
  for (let i = 0; i < steps; i++) {
    g.add(box(width, stepH, stepD, mat, 0, i*stepH, -depth/2 + stepD/2 + i*stepD));
  }
}

/* ================================================================
   A. FOUNDATIONS (20)
   ================================================================ */
[[1,1,'1x1'],[2,1,'2x1'],[2,2,'2x2'],[3,3,'3x3'],[4,4,'4x4']].forEach(([w,d,n]) =>
  comp(`Foundation_Stone_${n}`, 'foundation', g => {
    g.add(box(w, 0.3, d, M.stone_gray));
    g.add(snap(0, 0.3, 0, 'snap_top'));
  }));
[[1,1,'1x1'],[2,1,'2x1']].forEach(([w,d,n]) =>
  comp(`Foundation_Wood_${n}`, 'foundation', g => g.add(box(w, 0.3, d, M.wood_dark))));
comp('Foundation_Brick_1x1', 'foundation', g => g.add(box(1, 0.3, 1, M.brick_red)));
comp('Foundation_Round', 'foundation', g => g.add(cyl(1, 1, 0.3, 16, M.stone_gray)));
comp('Foundation_Octagonal', 'foundation', g => g.add(cyl(1, 1, 0.3, 8, M.stone_gray)));
comp('Foundation_High_Slope', 'foundation', g => {
  g.add(box(1, 1.2, 1, M.stone_gray));
  g.add(box(1, 0.3, 1, M.stone_gray, 0, 1.2, 0));
});
comp('Foundation_Corner_Inner', 'foundation', g => g.add(box(1, 0.3, 1, M.stone_gray)));
comp('Foundation_Corner_Outer', 'foundation', g => {
  g.add(box(1, 0.3, 1, M.stone_gray));
  g.add(box(0.4, 0.3, 0.4, M.stone_gray, 0.3, 0, 0.3));
});
comp('Foundation_Steps', 'foundation', g => {
  g.add(box(1.5, 0.15, 0.5, M.stone_gray, 0, 0, 0.9));
  g.add(box(1.5, 0.15, 0.5, M.stone_gray, 0, 0.15, 0.5));
  g.add(box(1.5, 0.30, 1.0, M.stone_gray, 0, 0, -0.2));
});
comp('Foundation_Tower_Round', 'foundation', g => g.add(cyl(1.5, 1.5, 0.4, 16, M.stone_gray)));
comp('Foundation_Balcony', 'foundation', g => g.add(box(1, 0.15, 1, M.stone_gray)));
comp('Foundation_Bridge', 'foundation', g => g.add(box(3, 0.3, 1, M.stone_dark)));
comp('Foundation_Terrace', 'foundation', g => g.add(box(2, 0.15, 2, M.stone_sand)));
comp('Foundation_Porch', 'foundation', g => g.add(box(1.5, 0.15, 1, M.wood_light)));
comp('Foundation_Basement', 'foundation', g => g.add(box(1, 0.3, 1, M.stone_dark)));

/* ================================================================
   B. PILLARS (13)
   ================================================================ */
[['Wood_Round', M.wood_dark, 'r', 0.15, 2],
 ['Wood_Square', M.wood_dark, 's', 0.25, 2],
 ['Stone', M.stone_gray, 's', 0.30, 2],
 ['Brick', M.brick_red, 's', 0.30, 2],
 ['Iron', M.iron_dark, 'r', 0.12, 2]].forEach(([n, mat, shape, r, h]) =>
  comp(`Pillar_${n}`, 'pillar', g =>
    g.add(shape === 'r' ? cyl(r, r, h, 12, mat) : box(r*2, h, r*2, mat))));

comp('Pillar_Wood_Carved', 'pillar', g => {
  g.add(cyl(0.18, 0.18, 0.2, 12, M.wood_dark));
  g.add(cyl(0.15, 0.15, 1.6, 12, M.wood_dark, 0, 0.2, 0));
  g.add(cyl(0.18, 0.18, 0.2, 12, M.wood_dark, 0, 1.8, 0));
});
comp('Pillar_Marble', 'pillar', g => {
  g.add(cyl(0.2, 0.2, 2, 12, M.marble_white));
  g.add(box(0.45, 0.15, 0.45, M.marble_white));
  g.add(box(0.45, 0.15, 0.45, M.marble_white, 0, 1.85, 0));
});
comp('Pillar_Support_Diagonal', 'pillar', g => {
  g.add(box(0.15, 2, 0.15, M.wood_dark));
  const brace = box(0.15, 1.5, 0.15, M.wood_dark);
  brace.position.set(0.4, 0.75, 0);
  brace.rotation.z = Math.PI / 4;
  g.add(brace);
});
comp('Pillar_Short', 'pillar', g => g.add(box(0.25, 1, 0.25, M.wood_dark)));
comp('Pillar_Tall', 'pillar', g => g.add(box(0.25, 3, 0.25, M.wood_dark)));
comp('Pillar_Corner', 'pillar', g => {
  g.add(box(0.3, 2, 0.3, M.stone_gray));
  g.add(box(0.4, 0.2, 0.4, M.stone_dark, 0, 2, 0));
});
comp('Pillar_Castle', 'pillar', g => {
  g.add(cyl(0.35, 0.35, 2.5, 12, M.stone_dark));
  g.add(cyl(0.4, 0.4, 0.15, 12, M.stone_dark, 0, 2.5, 0));
});
comp('Pillar_Temple', 'pillar', g => {
  g.add(cyl(0.22, 0.22, 2.5, 16, M.marble_white));
  g.add(box(0.5, 0.15, 0.5, M.marble_white));
  g.add(box(0.5, 0.15, 0.5, M.marble_white, 0, 2.5, 0));
});
comp('Pillar_Balcony', 'pillar', g => {
  g.add(box(0.15, 1.5, 0.15, M.wood_dark));
  g.add(cyl(0.1, 0.1, 0.15, 8, M.wood_dark, 0, 1.5, 0));
});

/* ================================================================
   C. BEAMS (13)
   ================================================================ */
[['1m', 1],['2m', 2],['3m', 3]].forEach(([n, l]) =>
  comp(`Beam_Horizontal_${n}`, 'beam', g => g.add(box(l, 0.15, 0.15, M.wood_dark))));
comp('Beam_Vertical', 'beam', g => g.add(box(0.15, 1, 0.15, M.wood_dark)));
comp('Beam_Corner_90', 'beam', g => {
  g.add(box(1, 0.15, 0.15, M.wood_dark, 0.5, 0, 0));
  g.add(box(0.15, 0.15, 1, M.wood_dark, 0, 0, 0.5));
});
comp('Beam_T_Junction', 'beam', g => {
  g.add(box(2, 0.15, 0.15, M.wood_dark));
  g.add(box(0.15, 0.15, 1, M.wood_dark, 0, 0, 0.5));
});
comp('Beam_Cross', 'beam', g => {
  g.add(box(2, 0.15, 0.15, M.wood_dark));
  g.add(box(0.15, 0.15, 2, M.wood_dark));
});
comp('Beam_Diagonal', 'beam', g => {
  const b = box(1.5, 0.15, 0.15, M.wood_dark);
  b.rotation.z = Math.PI / 4;
  g.add(b);
});
comp('Beam_Roof_Truss', 'beam', g => {
  g.add(box(2, 0.15, 0.15, M.wood_dark));
  g.add(box(0.15, 0.9, 0.15, M.wood_dark, 0, 0.15, 0));
  const d1 = box(0.9, 0.12, 0.12, M.wood_dark);
  d1.position.set(-0.55, 0.55, 0); d1.rotation.z = -Math.PI/4; g.add(d1);
  const d2 = box(0.9, 0.12, 0.12, M.wood_dark);
  d2.position.set( 0.55, 0.55, 0); d2.rotation.z =  Math.PI/4; g.add(d2);
});
comp('Beam_Balcony_Support', 'beam', g => g.add(box(1.5, 0.15, 0.15, M.wood_dark)));
comp('Frame_Triangular', 'beam', g => {
  g.add(box(2, 0.15, 0.15, M.wood_dark));
  const d1 = box(1.2, 0.12, 0.12, M.wood_dark);
  d1.position.set(-0.5, 0.6, 0); d1.rotation.z = -Math.PI/3; g.add(d1);
  const d2 = box(1.2, 0.12, 0.12, M.wood_dark);
  d2.position.set( 0.5, 0.6, 0); d2.rotation.z =  Math.PI/3; g.add(d2);
});
comp('Frame_Tower', 'beam', g => {
  g.add(box(0.15, 3, 0.15, M.wood_dark, -0.5, 0, -0.5));
  g.add(box(0.15, 3, 0.15, M.wood_dark,  0.5, 0, -0.5));
  g.add(box(0.15, 3, 0.15, M.wood_dark, -0.5, 0,  0.5));
  g.add(box(0.15, 3, 0.15, M.wood_dark,  0.5, 0,  0.5));
  g.add(box(1.1, 0.15, 0.15, M.wood_dark, 0, 1.5, -0.5));
  g.add(box(1.1, 0.15, 0.15, M.wood_dark, 0, 1.5,  0.5));
});
comp('Plate_Metal', 'beam', g => {
  g.add(box(0.4, 0.4, 0.05, M.iron_dark));
  g.add(box(0.1, 0.1, 0.1, M.iron_dark,  0.15, 0.15, 0.05));
  g.add(box(0.1, 0.1, 0.1, M.iron_dark, -0.15, 0.15, 0.05));
});

/* ================================================================
   D. FLOORS (20)
   ================================================================ */
[[1,1,'1x1'],[2,1,'2x1'],[2,2,'2x2']].forEach(([w,d,n]) => {
  comp(`Floor_Wood_${n}`, 'floor', g => g.add(box(w, 0.15, d, M.wood_light)));
  comp(`Floor_Stone_${n}`, 'floor', g => g.add(box(w, 0.15, d, M.stone_gray)));
});
comp('Floor_Brick_1x1', 'floor', g => g.add(box(1, 0.15, 1, M.brick_red)));
comp('Floor_Marble_1x1', 'floor', g => g.add(box(1, 0.15, 1, M.marble_white)));
comp('Floor_Tile_1x1', 'floor', g => {
  g.add(box(0.5, 0.12, 0.5, M.stone_sand, -0.25, 0, -0.25));
  g.add(box(0.5, 0.12, 0.5, M.stone_gray,  0.25, 0, -0.25));
  g.add(box(0.5, 0.12, 0.5, M.stone_gray, -0.25, 0,  0.25));
  g.add(box(0.5, 0.12, 0.5, M.stone_sand,  0.25, 0,  0.25));
});
comp('Floor_Plank_2x1', 'floor', g => {
  for (let i = 0; i < 4; i++)
    g.add(box(0.4, 0.15, 1, i%2 ? M.wood_dark : M.wood_light, -0.6 + i*0.4, 0, 0));
});
comp('Floor_Patterned', 'floor', g => {
  g.add(box(1, 0.15, 1, M.stone_dark));
  g.add(box(0.6, 0.02, 0.6, M.marble_white, 0, 0.15, 0));
});
comp('Floor_Balcony', 'floor', g => g.add(box(1, 0.15, 1, M.wood_dark)));
comp('Floor_Attic', 'floor', g => g.add(box(1, 0.12, 1, M.wood_dark)));
comp('Floor_Floor2', 'floor', g => g.add(box(1, 0.2, 1, M.wood_light)));
comp('Platform_Round', 'floor', g => g.add(cyl(1, 1, 0.15, 16, M.stone_gray)));
comp('Platform_Octagonal', 'floor', g => g.add(cyl(1, 1, 0.15, 8, M.stone_gray)));
comp('Platform_Stepped', 'floor', g => {
  g.add(box(2, 0.15, 2, M.stone_gray));
  g.add(box(1.5, 0.15, 1.5, M.stone_gray, 0, 0.15, 0));
  g.add(box(1, 0.15, 1, M.stone_gray, 0, 0.3, 0));
});
comp('Floor_Stage', 'floor', g => {
  g.add(box(2, 0.4, 2, M.wood_dark));
  g.add(box(2.2, 0.1, 2.2, M.wood_light, 0, 0.4, 0));
});
comp('Floor_Bridge', 'floor', g => {
  g.add(box(3, 0.15, 1, M.wood_dark));
  g.add(box(0.1, 0.3, 1, M.wood_dark, -1, 0.15, 0));
  g.add(box(0.1, 0.3, 1, M.wood_dark,  1, 0.15, 0));
});
comp('Floor_Dock', 'floor', g => {
  g.add(box(2, 0.15, 1, M.wood_old));
  g.add(cyl(0.08, 0.08, 1, 8, M.wood_dark, -0.8, -1, 0.4));
  g.add(cyl(0.08, 0.08, 1, 8, M.wood_dark,  0.8, -1, 0.4));
});
comp('Floor_Warehouse', 'floor', g => g.add(box(2, 0.3, 2, M.stone_gray)));
comp('Floor_Basement', 'floor', g => g.add(box(2, 0.15, 2, M.stone_dark)));

/* ================================================================
   E. WALLS (22)
   ================================================================ */
[['Wood', M.wood_dark], ['Stone', M.stone_gray], ['Brick', M.brick_red],
 ['Rough_Stone', M.stone_dark], ['Castle', M.stone_dark], ['Marble', M.marble_white],
 ['Plaster', M.stone_sand], ['Bamboo', M.thatch]].forEach(([n, mat]) =>
  comp(`Wall_${n}`, 'wall', g => g.add(box(1, 2, 0.2, mat))));

comp('Wall_Horizontal_Planks', 'wall', g => {
  for (let i = 0; i < 5; i++)
    g.add(box(1, 0.35, 0.15, i%2 ? M.wood_old : M.wood_dark, 0, i*0.4, 0));
});
comp('Wall_Vertical_Planks', 'wall', g => {
  for (let i = 0; i < 5; i++)
    g.add(box(0.15, 2, 0.15, i%2 ? M.wood_old : M.wood_dark, -0.4 + i*0.2, 0, 0));
});
comp('Wall_HalfHeight', 'wall', g => g.add(box(1, 1, 0.2, M.wood_dark)));
comp('Wall_Short', 'wall', g => g.add(box(1, 1.5, 0.2, M.wood_dark)));
comp('Wall_Tall', 'wall', g => g.add(box(1, 3, 0.2, M.wood_dark)));
comp('Wall_Corner_Inner', 'wall', g => {
  g.add(box(1, 2, 0.2, M.wood_dark));
  g.add(box(0.2, 2, 1, M.wood_dark, 0.4, 0, 0.4));
});
comp('Wall_Corner_Outer', 'wall', g => {
  g.add(box(1, 2, 0.2, M.wood_dark));
  g.add(box(0.2, 2, 0.8, M.wood_dark, 0.4, 0, -0.3));
});
comp('Wall_Window', 'wall', g =>
  wallWithOpening(1, 2, 0.2, M.wood_dark, 0.6, 0.7, 1.2).forEach(p => g.add(p)));
comp('Wall_Door', 'wall', g =>
  wallWithOpening(1, 2, 0.2, M.wood_dark, 0.8, 1.9, 0.95).forEach(p => g.add(p)));
comp('Wall_Interior_Thin', 'wall', g => g.add(box(1, 2, 0.1, M.wood_light)));
comp('Wall_Defensive', 'wall', g => {
  g.add(box(1, 3, 0.4, M.stone_dark));
  g.add(box(0.2, 0.4, 0.4, M.stone_dark, -0.4, 3, 0));
  g.add(box(0.2, 0.4, 0.4, M.stone_dark,  0.4, 3, 0));
});
comp('Wall_Basement', 'wall', g => g.add(box(1, 2, 0.3, M.stone_dark)));
comp('Wall_Balcony_Support', 'wall', g => {
  g.add(box(1, 2, 0.2, M.wood_dark));
  g.add(box(0.2, 0.4, 0.2, M.wood_dark, 0.4, 0.8, 0.2));
});
comp('Wall_Curved_Section', 'wall', g => {
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI/4 - Math.PI/8;
    const seg = box(0.25, 2, 0.2, M.stone_gray);
    seg.position.set(Math.sin(angle)*1, 0, Math.cos(angle)*1);
    seg.rotation.y = -angle;
    g.add(seg);
  }
});

/* ================================================================
   F. DOORS & GATES (16)
   ================================================================ */
comp('Door_Wood_Small', 'door', g => {
  g.add(box(0.7, 1.8, 0.08, M.wood_dark));
  g.add(box(0.06, 0.06, 0.1, M.iron_dark, 0.25, 1, 0));
});
comp('Door_Wood_Large', 'door', g => {
  g.add(box(1, 2, 0.08, M.wood_dark));
  g.add(box(0.08, 0.08, 0.1, M.iron_dark, 0.35, 1.1, 0));
});
comp('Door_Double', 'door', g => {
  g.add(box(0.5, 2, 0.08, M.wood_dark, -0.25, 0, 0));
  g.add(box(0.5, 2, 0.08, M.wood_dark,  0.25, 0, 0));
  g.add(box(0.05, 0.05, 0.1, M.iron_dark, -0.1, 1, 0));
  g.add(box(0.05, 0.05, 0.1, M.iron_dark,  0.1, 1, 0));
});
comp('Door_Sliding', 'door', g => g.add(box(1, 2, 0.08, M.wood_dark)));
comp('Door_Iron', 'door', g => {
  g.add(box(1, 2, 0.08, M.iron_dark));
  g.add(box(0.1, 0.1, 0.1, M.iron_light, 0.35, 1, 0));
});
comp('Door_Stone', 'door', g => {
  g.add(box(1, 2, 0.1, M.stone_gray));
  g.add(box(0.3, 0.05, 0.15, M.iron_dark, 0, 1.2, 0));
});
comp('Door_Castle', 'door', g => {
  g.add(box(1.2, 2.2, 0.15, M.wood_old));
  g.add(box(0.15, 0.15, 0.15, M.iron_dark, -0.4, 1.4, 0));
  g.add(box(0.15, 0.15, 0.15, M.iron_dark,  0.4, 1.4, 0));
  g.add(box(0.05, 0.5, 0.2, M.iron_dark, -0.4, 0.9, 0));
  g.add(box(0.05, 0.5, 0.2, M.iron_dark,  0.4, 0.9, 0));
});
comp('Door_Inn', 'door', g => {
  g.add(box(0.9, 2, 0.08, M.wood_dark));
  g.add(box(0.2, 0.3, 0.05, M.fabric_red, 0, 1.3, 0.05));
});
comp('Door_Shop', 'door', g => {
  g.add(box(0.8, 2, 0.08, M.wood_light));
  g.add(box(0.6, 0.8, 0.08, M.glass, 0, 0.8, 0));
});
comp('Door_Basement', 'door', g => g.add(box(0.9, 1.5, 0.15, M.stone_dark)));
comp('Door_Secret', 'door', g => {
  g.add(box(1, 2, 0.15, M.stone_gray));
  g.add(box(0.9, 1.9, 0.02, M.stone_gray, 0, 0.05, 0.08));
});
comp('Door_Frame_Small', 'door', g => {
  g.add(box(0.1, 1.9, 0.2, M.wood_dark, -0.35, 0, 0));
  g.add(box(0.1, 1.9, 0.2, M.wood_dark,  0.35, 0, 0));
  g.add(box(0.8, 0.1, 0.2, M.wood_dark, 0, 1.9, 0));
});
comp('Door_Frame_Large', 'door', g => {
  g.add(box(0.15, 2.1, 0.25, M.wood_dark, -0.45, 0, 0));
  g.add(box(0.15, 2.1, 0.25, M.wood_dark,  0.45, 0, 0));
  g.add(box(1.05, 0.15, 0.25, M.wood_dark, 0, 2.1, 0));
});
comp('Gate_Village', 'door', g => {
  g.add(box(2, 2, 0.1, M.wood_old));
  for (let i = 0; i < 5; i++)
    g.add(box(0.08, 2, 0.12, M.wood_dark, -0.8 + i*0.4, 0, 0.05));
});
comp('Gate_Castle', 'door', g => {
  g.add(box(2.5, 3, 0.2, M.iron_dark));
  g.add(box(0.2, 3, 0.3, M.stone_dark, -1.2, 0, 0));
  g.add(box(0.2, 3, 0.3, M.stone_dark,  1.2, 0, 0));
  g.add(box(2.6, 0.2, 0.3, M.stone_dark, 0, 3, 0));
});
comp('Gate_Arch', 'door', g => {
  g.add(box(0.2, 2.5, 0.3, M.stone_gray, -1, 0, 0));
  g.add(box(0.2, 2.5, 0.3, M.stone_gray,  1, 0, 0));
  g.add(box(2.2, 0.4, 0.3, M.stone_gray, 0, 2.5, 0));
});

/* ================================================================
   G. WINDOWS (15)
   ================================================================ */
comp('Window_Small_Square', 'window', g => {
  g.add(box(0.5, 0.5, 0.06, M.glass));
  g.add(box(0.55, 0.08, 0.1, M.wood_dark, 0, -0.05, 0));
  g.add(box(0.55, 0.08, 0.1, M.wood_dark, 0, 0.5, 0));
  g.add(box(0.08, 0.55, 0.1, M.wood_dark, -0.275, 0, 0));
  g.add(box(0.08, 0.55, 0.1, M.wood_dark,  0.275, 0, 0));
});
comp('Window_Large_Square', 'window', g => {
  g.add(box(0.8, 0.8, 0.06, M.glass));
  g.add(box(0.85, 0.1, 0.1, M.wood_dark, 0, -0.05, 0));
  g.add(box(0.85, 0.1, 0.1, M.wood_dark, 0, 0.8, 0));
  g.add(box(0.1, 0.85, 0.1, M.wood_dark, -0.425, 0, 0));
  g.add(box(0.1, 0.85, 0.1, M.wood_dark,  0.425, 0, 0));
});
comp('Window_Rectangular', 'window', g => {
  g.add(box(1, 0.6, 0.06, M.glass));
  g.add(box(1.05, 0.08, 0.1, M.wood_dark, 0, -0.05, 0));
  g.add(box(1.05, 0.08, 0.1, M.wood_dark, 0, 0.6, 0));
  g.add(box(0.08, 0.65, 0.1, M.wood_dark, -0.525, 0, 0));
  g.add(box(0.08, 0.65, 0.1, M.wood_dark,  0.525, 0, 0));
});
comp('Window_Round', 'window', g => {
  g.add(cyl(0.4, 0.4, 0.06, 16, M.glass));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 8, 16), M.wood_dark);
  ring.rotation.x = Math.PI/2; ring.position.y = 0.3; g.add(ring);
});
comp('Window_Arched', 'window', g => {
  g.add(box(0.6, 0.9, 0.06, M.glass));
  g.add(box(0.65, 0.08, 0.1, M.wood_dark, 0, -0.05, 0));
  g.add(box(0.08, 0.95, 0.1, M.wood_dark, -0.325, 0, 0));
  g.add(box(0.08, 0.95, 0.1, M.wood_dark,  0.325, 0, 0));
  g.add(box(0.7, 0.15, 0.1, M.wood_dark, 0, 0.9, 0));
});
comp('Window_Glass', 'window', g => g.add(box(0.8, 0.8, 0.04, M.glass)));
comp('Window_Stained_Glass', 'window', g => {
  g.add(box(0.4, 0.4, 0.05, M.glass, -0.2, 0.4, 0));
  g.add(box(0.4, 0.4, 0.05, LM({color:0xa8382c, transparent:true, opacity:0.7}), 0.2, 0.4, 0));
  g.add(box(0.4, 0.4, 0.05, LM({color:0x2c4a7a, transparent:true, opacity:0.7}), -0.2, 0, 0));
  g.add(box(0.4, 0.4, 0.05, M.glass, 0.2, 0, 0));
  g.add(box(0.85, 0.08, 0.1, M.wood_dark, 0, -0.05, 0));
  g.add(box(0.85, 0.08, 0.1, M.wood_dark, 0, 0.8, 0));
  g.add(box(0.08, 0.85, 0.1, M.wood_dark, -0.425, 0, 0));
  g.add(box(0.08, 0.85, 0.1, M.wood_dark,  0.425, 0, 0));
  g.add(box(0.08, 0.8, 0.1, M.wood_dark, 0, 0, 0));
});
comp('Window_Shutters', 'window', g => {
  g.add(box(0.5, 0.6, 0.06, M.glass));
  g.add(box(0.25, 0.6, 0.08, M.wood_dark, -0.4, 0, 0.05));
  g.add(box(0.25, 0.6, 0.08, M.wood_dark,  0.4, 0, 0.05));
});
comp('Window_Iron_Barred', 'window', g => {
  g.add(box(0.8, 0.8, 0.05, M.glass));
  for (let i = 0; i < 4; i++)
    g.add(box(0.04, 0.85, 0.06, M.iron_dark, -0.3 + i*0.2, 0, 0.03));
  g.add(box(0.85, 0.08, 0.1, M.stone_dark, 0, -0.05, 0));
  g.add(box(0.85, 0.08, 0.1, M.stone_dark, 0, 0.8, 0));
});
comp('Window_Castle', 'window', g => {
  g.add(box(0.4, 0.8, 0.1, M.glass));
  g.add(box(0.5, 0.1, 0.15, M.stone_dark, 0, -0.05, 0));
  g.add(box(0.5, 0.1, 0.15, M.stone_dark, 0, 0.8, 0));
  g.add(box(0.1, 0.9, 0.15, M.stone_dark, -0.2, 0, 0));
  g.add(box(0.1, 0.9, 0.15, M.stone_dark,  0.2, 0, 0));
});
comp('Window_Attic', 'window', g => {
  g.add(box(0.6, 0.6, 0.06, M.glass));
  const top = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.3, 3), M.wood_dark);
  top.position.y = 0.7; g.add(top);
});
comp('Window_Tower', 'window', g => {
  g.add(box(0.5, 1, 0.08, M.glass));
  g.add(box(0.55, 0.1, 0.12, M.wood_dark, 0, -0.05, 0));
  g.add(box(0.55, 0.1, 0.12, M.wood_dark, 0, 1, 0));
  g.add(box(0.1, 1.05, 0.12, M.wood_dark, -0.275, 0, 0));
  g.add(box(0.1, 1.05, 0.12, M.wood_dark,  0.275, 0, 0));
});
comp('Window_Frame', 'window', g => {
  g.add(box(0.1, 0.85, 0.15, M.wood_dark, -0.425, 0, 0));
  g.add(box(0.1, 0.85, 0.15, M.wood_dark,  0.425, 0, 0));
  g.add(box(0.95, 0.1, 0.15, M.wood_dark, 0, -0.05, 0));
  g.add(box(0.95, 0.1, 0.15, M.wood_dark, 0, 0.85, 0));
});
comp('Window_Sill', 'window', g => g.add(box(1, 0.1, 0.25, M.stone_gray)));

/* ================================================================
   H. STAIRS (12)
   ================================================================ */
comp('Stairs_Wood_Short', 'stairs', g => buildStairs(g, 1, 1, 0.5, 3, M.wood_dark));
comp('Stairs_Wood_Long',  'stairs', g => buildStairs(g, 1, 2, 1, 4, M.wood_dark));
comp('Stairs_Stone',      'stairs', g => buildStairs(g, 1.2, 2, 1, 4, M.stone_gray));
comp('Stairs_Marble',     'stairs', g => buildStairs(g, 1.2, 2, 1, 4, M.marble_white));
comp('Stairs_Wide',       'stairs', g => buildStairs(g, 2, 2, 1, 4, M.wood_dark));
comp('Stairs_Narrow',     'stairs', g => buildStairs(g, 0.6, 2, 1, 4, M.wood_dark));
comp('Stairs_Floor2',     'stairs', g => buildStairs(g, 2, 2.5, 2, 8, M.wood_dark));
comp('Stairs_Attic',      'stairs', g => buildStairs(g, 0.8, 2, 1.5, 6, M.wood_dark));
comp('Stairs_Spiral', 'stairs', g => {
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const step = box(0.4, 0.15, 0.4, M.wood_dark);
    step.position.set(Math.cos(a)*0.6, i*0.15, Math.sin(a)*0.6);
    step.rotation.y = a;
    g.add(step);
  }
  g.add(cyl(0.1, 0.1, 2, 8, M.wood_dark));
});
comp('Stairs_Railing', 'stairs', g => {
  for (let i = 0; i < 5; i++)
    g.add(box(0.08, 1, 0.08, M.wood_dark, 0, 0, -1 + i*0.5));
  g.add(box(0.08, 0.08, 2, M.wood_dark, 0, 1, 0));
});
comp('Stairs_Landing',     'stairs', g => g.add(box(2, 0.15, 2, M.wood_dark)));
comp('Stairs_Step_Single', 'stairs', g => g.add(box(1, 0.2, 0.4, M.wood_dark)));

/* ================================================================
   I. ROOFS (16)
   ================================================================ */
comp('Roof_Single_Slope', 'roof', g => {
  const r = box(1, 0.15, 1.5, M.roof_red);
  r.rotation.x = -0.3; g.add(r);
});
comp('Roof_Gable', 'roof', g => {
  const l = box(1.1, 0.15, 1, M.roof_red);
  l.position.set(-0.35, 0.4, 0); l.rotation.z = -Math.PI/4; g.add(l);
  const r = box(1.1, 0.15, 1, M.roof_red);
  r.position.set( 0.35, 0.4, 0); r.rotation.z =  Math.PI/4; g.add(r);
});
comp('Roof_Flat', 'roof', g => g.add(box(1, 0.15, 1, M.roof_slate)));
comp('Roof_Hip', 'roof', g => {
  const t = new THREE.Mesh(new THREE.ConeGeometry(1.4, 1, 4), M.roof_red);
  t.rotation.y = Math.PI/4; t.position.y = 0.5; g.add(t);
});
comp('Roof_Pyramid', 'roof', g => {
  const t = new THREE.Mesh(new THREE.ConeGeometry(1.4, 1.5, 4), M.roof_red);
  t.rotation.y = Math.PI/4; t.position.y = 0.75; g.add(t);
});
comp('Roof_Cone', 'roof', g => {
  const c = new THREE.Mesh(new THREE.ConeGeometry(1, 2, 12), M.roof_slate);
  c.position.y = 1; g.add(c);
});
comp('Roof_Dome', 'roof', g => {
  const d = new THREE.Mesh(
    new THREE.SphereGeometry(1, 16, 8, 0, Math.PI*2, 0, Math.PI/2), M.roof_slate);
  g.add(d);
});
comp('Roof_Triangle', 'roof', g => {
  const c = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 1, 3), M.roof_red);
  c.rotation.z = Math.PI/2; c.position.y = 0.5; g.add(c);
});
comp('Roof_Small', 'roof', g => {
  const t = new THREE.Mesh(new THREE.ConeGeometry(0.7, 0.5, 4), M.roof_red);
  t.rotation.y = Math.PI/4; t.position.y = 0.25; g.add(t);
});
comp('Roof_Castle', 'roof', g => {
  const t = new THREE.Mesh(new THREE.ConeGeometry(1, 1.5, 8), M.roof_slate);
  t.position.y = 0.75; g.add(t);
});
comp('Roof_Red_Tile', 'roof', g => g.add(box(1, 0.15, 1, M.roof_red)));
comp('Roof_Slate',    'roof', g => g.add(box(1, 0.15, 1, M.roof_slate)));
comp('Roof_Thatch',   'roof', g => g.add(box(1, 0.2, 1, M.thatch)));
comp('Roof_Ridge',    'roof', g => g.add(box(1, 0.2, 0.2, M.roof_red)));
comp('Roof_Ridge_End','roof', g => g.add(box(0.3, 0.25, 0.25, M.roof_red)));
comp('Roof_Ornament', 'roof', g => {
  g.add(box(0.3, 0.5, 0.3, M.iron_dark));
  const s = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.3, 4), M.iron_dark);
  s.position.y = 0.65; g.add(s);
});

/* ================================================================
   J. BALCONY / FENCE / TERRACE (14)
   ================================================================ */
comp('Balcony_Wood', 'balcony_fence', g => {
  g.add(box(1, 0.15, 1, M.wood_dark));
  for (let i = 0; i < 4; i++)
    g.add(box(0.08, 0.9, 0.08, M.wood_dark, -0.45 + i*0.3, 0.15, -0.45));
  g.add(box(1, 0.08, 0.08, M.wood_dark, 0, 1.05, -0.45));
});
comp('Balcony_Stone', 'balcony_fence', g => {
  g.add(box(1, 0.15, 1, M.stone_gray));
  for (let i = 0; i < 5; i++)
    g.add(box(0.15, 0.5, 0.15, M.stone_gray, -0.4 + i*0.2, 0.15, -0.45));
  g.add(box(1, 0.1, 0.15, M.stone_gray, 0, 0.65, -0.45));
});
comp('Balcony_Small', 'balcony_fence', g => {
  g.add(box(0.8, 0.12, 0.5, M.wood_dark));
  g.add(box(0.8, 0.08, 0.08, M.wood_dark, 0, 0.7, -0.21));
});
comp('Balcony_Large', 'balcony_fence', g => {
  g.add(box(2, 0.15, 1, M.wood_dark));
  for (let i = 0; i < 6; i++)
    g.add(box(0.08, 0.9, 0.08, M.wood_dark, -0.9 + i*0.36, 0.15, -0.45));
  g.add(box(2, 0.08, 0.08, M.wood_dark, 0, 1.05, -0.45));
});
comp('Fence_Wood', 'balcony_fence', g => {
  for (let i = 0; i < 4; i++)
    g.add(box(0.06, 0.8, 0.06, M.wood_dark, -0.45 + i*0.3, 0, 0));
  g.add(box(1, 0.08, 0.08, M.wood_dark, 0, 0.5, 0));
  g.add(box(1, 0.08, 0.08, M.wood_dark, 0, 0.75, 0));
});
comp('Fence_Iron', 'balcony_fence', g => {
  for (let i = 0; i < 6; i++)
    g.add(box(0.04, 1, 0.04, M.iron_dark, -0.45 + i*0.18, 0, 0));
  g.add(box(1, 0.06, 0.06, M.iron_dark, 0, 0.5, 0));
  g.add(box(1, 0.06, 0.06, M.iron_dark, 0, 0.9, 0));
});
comp('Fence_Stone', 'balcony_fence', g => {
  g.add(box(1, 0.8, 0.2, M.stone_gray));
  g.add(box(1, 0.1, 0.3, M.stone_dark, 0, 0.8, 0));
});
comp('Railing_Post', 'balcony_fence', g => {
  g.add(box(0.1, 1, 0.1, M.wood_dark));
  g.add(box(0.15, 0.1, 0.15, M.wood_dark, 0, 1, 0));
});
comp('Terrace_Stone', 'balcony_fence', g => {
  g.add(box(2, 0.15, 2, M.stone_sand));
  g.add(box(2, 0.3, 0.15, M.stone_sand, 0, 0.15, -1));
  g.add(box(2, 0.3, 0.15, M.stone_sand, 0, 0.15,  1));
});
comp('Pergola', 'balcony_fence', g => {
  g.add(box(0.15, 2, 0.15, M.wood_dark, -0.85, 0, -0.85));
  g.add(box(0.15, 2, 0.15, M.wood_dark,  0.85, 0, -0.85));
  g.add(box(0.15, 2, 0.15, M.wood_dark, -0.85, 0,  0.85));
  g.add(box(0.15, 2, 0.15, M.wood_dark,  0.85, 0,  0.85));
  g.add(box(2, 0.1, 0.15, M.wood_dark, 0, 2, -0.85));
  g.add(box(2, 0.1, 0.15, M.wood_dark, 0, 2,  0.85));
  for (let i = 0; i < 5; i++)
    g.add(box(0.1, 0.08, 2, M.wood_dark, -0.8 + i*0.4, 2.1, 0));
});
comp('Canopy', 'balcony_fence', g => {
  g.add(box(2, 0.1, 2, M.fabric_red, 0, 2, 0));
  g.add(box(0.15, 2, 0.15, M.wood_dark, -0.85, 0, -0.85));
  g.add(box(0.15, 2, 0.15, M.wood_dark,  0.85, 0, -0.85));
  g.add(box(0.15, 2, 0.15, M.wood_dark, -0.85, 0,  0.85));
  g.add(box(0.15, 2, 0.15, M.wood_dark,  0.85, 0,  0.85));
});
comp('Porch', 'balcony_fence', g => {
  g.add(box(1.5, 0.15, 1, M.wood_light));
  g.add(box(0.15, 2, 0.15, M.wood_dark, -0.65, 0.15, -0.4));
  g.add(box(0.15, 2, 0.15, M.wood_dark,  0.65, 0.15, -0.4));
  g.add(box(1.8, 0.1, 1.3, M.roof_red, 0, 2.15, 0.2));
});
comp('Deck_Wood', 'balcony_fence', g => {
  g.add(box(2, 0.15, 2, M.wood_light));
  for (let i = 0; i < 4; i++)
    g.add(box(2, 0.02, 0.02, M.wood_dark, 0, 0.15, -0.7 + i*0.45));
});

/* ================================================================
   K. CHIMNEYS (6)
   ================================================================ */
comp('Chimney_Stone', 'chimney', g => g.add(box(0.5, 1.5, 0.5, M.stone_gray)));
comp('Chimney_Brick', 'chimney', g => g.add(box(0.5, 1.5, 0.5, M.brick_red)));
comp('Chimney_Metal', 'chimney', g => g.add(cyl(0.15, 0.15, 1.5, 8, M.iron_dark)));
comp('Chimney_Tall',  'chimney', g => g.add(box(0.5, 2.5, 0.5, M.stone_gray)));
comp('Chimney_Short', 'chimney', g => g.add(box(0.5, 1, 0.5, M.stone_gray)));
comp('Chimney_Top', 'chimney', g => {
  g.add(box(0.6, 0.15, 0.6, M.stone_dark));
  g.add(box(0.4, 0.15, 0.4, M.stone_dark, 0, 0.15, 0));
});

/* ================================================================
   L. EXTERIOR DECO (13)
   ================================================================ */
comp('Lamp_Wall', 'exterior_deco', g => {
  g.add(box(0.08, 0.3, 0.1, M.iron_dark));
  g.add(box(0.2, 0.3, 0.2, M.glow_orange, 0, 0.05, 0.15));
});
comp('Lamp_Hanging', 'exterior_deco', g => {
  g.add(cyl(0.05, 0.05, 0.4, 6, M.iron_dark));
  g.add(cyl(0.15, 0.15, 0.3, 8, M.glow_orange, 0, 0.4, 0));
  g.add(cyl(0.2, 0.15, 0.15, 8, M.iron_dark, 0, 0.7, 0));
});
comp('Torch_Holder', 'exterior_deco', g => {
  g.add(box(0.05, 0.3, 0.3, M.iron_dark));
  g.add(box(0.08, 0.6, 0.08, M.wood_dark, 0, 0.3, 0.3));
  g.add(cyl(0.1, 0.05, 0.2, 8, M.glow_orange, 0, 0.9, 0.3));
});
comp('Lamp_Street', 'exterior_deco', g => {
  g.add(cyl(0.08, 0.08, 3, 8, M.iron_dark));
  g.add(box(0.4, 0.05, 0.05, M.iron_dark, 0.2, 3, 0));
  g.add(box(0.2, 0.3, 0.2, M.glow_orange, 0.4, 2.7, 0));
});
comp('Sign_Post', 'exterior_deco', g => {
  g.add(box(0.08, 2, 0.08, M.wood_dark));
  g.add(box(0.6, 0.3, 0.06, M.wood_light, 0, 1.5, 0));
});
comp('Sign_Shop', 'exterior_deco', g => {
  g.add(box(0.8, 0.5, 0.06, M.wood_light));
  g.add(box(0.85, 0.08, 0.1, M.wood_dark, 0, -0.04, 0));
  g.add(box(0.85, 0.08, 0.1, M.wood_dark, 0, 0.5, 0));
  g.add(box(0.3, 0.06, 0.1, M.iron_dark, 0, 0.55, 0));
});
comp('Flower_Pot', 'exterior_deco', g => {
  g.add(cyl(0.25, 0.2, 0.3, 8, M.stone_dark));
  g.add(cyl(0.2, 0.15, 0.2, 8, M.foliage, 0, 0.3, 0));
});
comp('Window_Box', 'exterior_deco', g => {
  g.add(box(0.8, 0.25, 0.2, M.wood_dark));
  const colors = [0xa8382c, 0xe8c840, 0xa8c8e0, 0xe890a8];
  for (let i = 0; i < 4; i++) {
    const mat = LM({ color: colors[i], roughness: 0.95 });
    g.add(cyl(0.1, 0.08, 0.15, 6, mat, -0.3 + i*0.2, 0.25, 0));
  }
});
comp('Statue_Small', 'exterior_deco', g => {
  g.add(box(0.4, 0.3, 0.4, M.stone_gray));
  g.add(cyl(0.15, 0.15, 0.6, 8, M.stone_gray, 0, 0.3, 0));
  g.add(box(0.3, 0.3, 0.3, M.stone_gray, 0, 0.9, 0));
});
comp('Banner', 'exterior_deco', g => {
  g.add(box(0.06, 2, 0.06, M.wood_dark));
  g.add(box(0.4, 1, 0.02, M.fabric_red, 0.23, 1, 0));
});
comp('Flag_Pole', 'exterior_deco', g => {
  g.add(cyl(0.06, 0.06, 3, 8, M.wood_dark));
  g.add(box(0.8, 0.5, 0.02, M.fabric_blue, 0.43, 2.5, 0));
});
comp('Pipe_Water', 'exterior_deco', g => {
  g.add(cyl(0.06, 0.06, 1, 8, M.iron_dark));
  const h = cyl(0.06, 0.06, 0.3, 8, M.iron_dark);
  h.rotation.z = Math.PI/2;
  h.position.set(0.65, 0.5, 0);
  g.add(h);
});
comp('Well', 'exterior_deco', g => {
  g.add(cyl(0.6, 0.6, 0.8, 12, M.stone_gray));
  g.add(cyl(0.5, 0.5, 0.1, 12, M.stone_dark, 0, 0.8, 0));
  g.add(box(0.15, 2, 0.15, M.wood_dark, -0.5, 0, 0));
  g.add(box(0.15, 2, 0.15, M.wood_dark,  0.5, 0, 0));
  g.add(box(1.2, 0.1, 0.3, M.wood_dark, 0, 2, 0));
});

/* ================================================================
   M. INTERIOR DECO (9)
   ================================================================ */
comp('Partition', 'interior_deco', g => g.add(box(1, 1.5, 0.08, M.wood_light)));
comp('Wall_Panel', 'interior_deco', g => {
  g.add(box(0.8, 1.5, 0.05, M.wood_dark));
  g.add(box(0.85, 0.08, 0.08, M.wood_dark, 0, -0.04, 0));
  g.add(box(0.85, 0.08, 0.08, M.wood_dark, 0, 1.5, 0));
  g.add(box(0.08, 1.6, 0.08, M.wood_dark, -0.42, 0, 0));
  g.add(box(0.08, 1.6, 0.08, M.wood_dark,  0.42, 0, 0));
});
comp('Fireplace', 'interior_deco', g => {
  g.add(box(1, 1, 0.4, M.stone_gray));
  g.add(box(0.6, 0.5, 0.3, M.iron_dark, 0, 0.2, 0.15));
  g.add(box(0.5, 0.15, 0.05, M.glow_orange, 0, 0.3, 0.3));
  g.add(box(1.1, 0.15, 0.5, M.wood_dark, 0, 1, 0));
});
comp('Bookshelf', 'interior_deco', g => {
  g.add(box(1, 2, 0.3, M.wood_dark));
  for (let i = 0; i < 4; i++)
    g.add(box(0.9, 0.05, 0.25, M.wood_light, 0, 0.4 + i*0.45, 0));
  const colors = [0xa8382c, 0x2c4a7a, 0x4a7a2a, 0xe8c840];
  for (let i = 0; i < 8; i++) {
    const mat = LM({ color: colors[i % 4], roughness: 0.9 });
    g.add(box(0.08, 0.3, 0.2, mat, -0.35 + i*0.1, 0.4 + Math.floor(i/4)*0.45, 0));
  }
});
comp('Shelf', 'interior_deco', g => {
  g.add(box(1, 0.1, 0.25, M.wood_dark));
  g.add(box(0.1, 0.3, 0.25, M.wood_dark, -0.45, -0.3, 0));
  g.add(box(0.1, 0.3, 0.25, M.wood_dark,  0.45, -0.3, 0));
});
comp('Carpet', 'interior_deco', g => {
  g.add(box(2, 0.02, 1.5, M.fabric_red));
  g.add(box(1.5, 0.03, 1, M.fabric_blue, 0, 0.01, 0));
});
comp('Lamp_Ceiling', 'interior_deco', g => {
  g.add(cyl(0.05, 0.05, 0.3, 6, M.iron_dark));
  g.add(cyl(0.25, 0.15, 0.2, 12, M.glow_orange, 0, 0.3, 0));
});
comp('Ceiling_Beam', 'interior_deco', g => g.add(box(2, 0.2, 0.2, M.wood_dark)));
comp('Secret_Panel', 'interior_deco', g => {
  g.add(box(1, 2, 0.15, M.stone_gray));
  g.add(box(0.8, 1.8, 0.02, M.stone_gray, 0, 0.1, 0.08));
});

/* ================================================================
   N. FANTASY SPECIAL (10)
   ================================================================ */
comp('Tower_Wizard', 'fantasy', g => {
  g.add(cyl(1.2, 1.2, 2.5, 12, M.stone_gray));
  g.add(cyl(1, 1, 2.5, 12, M.stone_gray, 0, 2.5, 0));
  const cone = new THREE.Mesh(new THREE.ConeGeometry(1.2, 2, 12), M.roof_slate);
  cone.position.y = 6; g.add(cone);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), M.glow_blue);
  orb.position.y = 7; g.add(orb);
});
comp('Tower_Guard', 'fantasy', g => {
  g.add(cyl(1, 1, 4, 12, M.stone_dark));
  for (let i = 0; i < 8; i++) {
    const a = (i/8) * Math.PI * 2;
    g.add(box(0.3, 0.4, 0.3, M.stone_dark, Math.cos(a)*0.9, 4, Math.sin(a)*0.9));
  }
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1.5, 12), M.roof_slate);
  roof.position.y = 5; g.add(roof);
});
comp('Castle_Section', 'fantasy', g => {
  g.add(box(3, 4, 1, M.stone_dark));
  for (let i = 0; i < 5; i++)
    g.add(box(0.4, 0.5, 1, M.stone_dark, -1.2 + i*0.6, 4, 0));
});
comp('Fortress', 'fantasy', g => {
  g.add(box(4, 5, 4, M.stone_dark));
  g.add(cyl(0.5, 0.5, 6, 8, M.stone_dark, -1.8, 0, -1.8));
  g.add(cyl(0.5, 0.5, 6, 8, M.stone_dark,  1.8, 0, -1.8));
  g.add(cyl(0.5, 0.5, 6, 8, M.stone_dark, -1.8, 0,  1.8));
  g.add(cyl(0.5, 0.5, 6, 8, M.stone_dark,  1.8, 0,  1.8));
});
comp('Defensive_Wall', 'fantasy', g => {
  g.add(box(3, 3, 0.5, M.stone_dark));
  for (let i = 0; i < 4; i++)
    g.add(box(0.4, 0.5, 0.5, M.stone_dark, -1.2 + i*0.8, 3, 0));
  g.add(box(3, 0.1, 1, M.wood_dark, 0, 3, 0));
});
comp('Corner_Tower', 'fantasy', g => {
  g.add(cyl(0.8, 0.8, 5, 12, M.stone_dark));
  for (let i = 0; i < 8; i++) {
    const a = (i/8) * Math.PI * 2;
    g.add(box(0.25, 0.4, 0.25, M.stone_dark, Math.cos(a)*0.7, 5, Math.sin(a)*0.7));
  }
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.5, 12), M.roof_slate);
  roof.position.y = 6; g.add(roof);
});
comp('Temple_Pillar_Row', 'fantasy', g => {
  for (let i = 0; i < 4; i++) {
    g.add(cyl(0.2, 0.2, 3, 12, M.marble_white, -1.5 + i, 0, 0));
    g.add(box(0.5, 0.15, 0.5, M.marble_white, -1.5 + i, 0, 0));
    g.add(box(0.5, 0.15, 0.5, M.marble_white, -1.5 + i, 3, 0));
  }
  g.add(box(4, 0.3, 0.5, M.marble_white, 0, 3.15, 0));
});
comp('Guild_Hall', 'fantasy', g => {
  g.add(box(4, 3, 3, M.stone_gray));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.5, 1.5, 4), M.roof_red);
  roof.rotation.y = Math.PI/4; roof.position.y = 3.75; g.add(roof);
  g.add(box(0.8, 0.5, 0.05, M.wood_light, 0, 2, 1.55));
});
comp('Forge', 'fantasy', g => {
  g.add(box(3, 2.5, 3, M.stone_dark));
  g.add(box(0.5, 2, 0.5, M.stone_dark, 1, 2.5, -1));
  g.add(box(1, 1, 0.1, M.glow_orange, 0, 0, 1.55));
  g.add(box(3.2, 0.15, 3.2, M.roof_slate, 0, 2.5, 0));
});
comp('Windmill_Base', 'fantasy', g => {
  g.add(cyl(1.5, 1.8, 4, 8, M.stone_gray));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.6, 1.2, 8), M.roof_red);
  roof.position.y = 4.6; g.add(roof);
});

/* ================================================================
   RUMAH TEMPEL (dari desain generator rumah pemilik game): 2 lantai, tangga, perabot
   userData.padat = menghalangi jalan; userData.lantai = 'atas'/'atap' disembunyikan saat pemain di dalam
   ================================================================ */
function rumahTempel(nama, o) {
  comp(nama, 'rumah', g => {
    const W = 7.8, D = 7.6, H1 = 2.9, H2 = 2.7, T = 0.22, Y1 = 0.3, Y2 = Y1 + H1 + T, PW = 2.2, SW = (W - PW) / 2;
    const K = (w, h, d, mat, x, y, z, lantai, padat) => { const m = box(w, h, d, mat, x, y, z); if (lantai) m.userData.lantai = lantai; if (padat) m.userData.padat = true; g.add(m); return m; };
    K(W + 0.4, Y1, D + 0.4, M.stone_gray, 0, 0, 0);
    // lantai 1: dinding dengan celah pintu di depan (-z)
    K(W, H1, T, o.dinding, 0, Y1, D / 2, 0, true); K(T, H1, D, o.dinding, -W / 2, Y1, 0, 0, true); K(T, H1, D, o.dinding, W / 2, Y1, 0, 0, true);
    [-1, 1].forEach(s => { K(SW, H1, T, o.dinding, s * (PW / 2 + SW / 2), Y1, -D / 2, 0, true); K(1.1, 1.1, 0.12, M.glow_orange, s * 2.55, Y1 + 0.95, -D / 2 - 0.08); K(0.18, H1, 0.3, o.kayu, s * (PW / 2 + 0.09), Y1, -D / 2); });
    K(PW, H1 - 2.4, T, o.dinding, 0, Y1 + 2.4, -D / 2);
    // plat lantai 2 berlubang di atas tangga
    K(W - 1.6, T, D, o.kayu, -0.8, Y1 + H1, 0, 'atas'); K(1.6, T, 0.9, o.kayu, W / 2 - 0.8, Y1 + H1, D / 2 - 0.45, 'atas');
    const n = 11, z0 = -D / 2 + 1.2, z1 = D / 2 - 0.9, L = (z1 - z0) / n;
    for (let i = 0; i < n; i++) K(1.3, (i + 1) * (Y2 - Y1) / n, L, o.kayu, W / 2 - 0.85, Y1, z0 + L * (i + 0.5));
    // lantai 2
    K(W, H2, T, o.dinding, 0, Y2, D / 2, 'atas'); K(T, H2, D, o.dinding, -W / 2, Y2, 0, 'atas'); K(T, H2, D, o.dinding, W / 2, Y2, 0, 'atas'); K(W, H2, T, o.dinding, 0, Y2, -D / 2, 'atas');
    [-1, 1].forEach(s => K(1.1, 1.0, 0.12, M.glow_orange, s * 2.2, Y2 + 0.9, -D / 2 - 0.08, 'atas'));
    // atap
    const Y3 = Y2 + H2, naik = 2.2, miring = Math.atan2(naik, D / 2), P2 = Math.hypot(naik, D / 2) + 0.5;
    if (o.limas) { const c = new THREE.ConeGeometry(W * 0.78, naik + 1.4, 4); c.rotateY(Math.PI / 4); const m = new THREE.Mesh(c, o.atap); m.position.set(0, Y3 + (naik + 1.4) / 2, 0); m.userData.lantai = 'atap'; g.add(m); }
    else {
    [-1, 1].forEach(s => { const a = K(W + 0.8, 0.22, P2, o.atap, 0, 0, 0, 'atap'); a.position.set(0, Y3 + naik / 2 - 0.05, s * D / 4); a.rotation.x = s * miring; });
    for (let i = 0; i < 4; i++) [-1, 1].forEach(s => K(T, naik / 4, D * (1 - (i + 0.8) / 4.4), o.dinding, s * W / 2, Y3 + i * naik / 4, 0, 'atap'));
    }
    // perabot khusus
    if (o.sihir) { K(0.9, 0.7, 0.9, M.iron_dark, 2.0, Y1, -2.4); K(0.7, 0.15, 0.7, M.glow_blue, 2.0, Y1 + 0.7, -2.4); K(0.4, 1.6, 1.2, o.kayu, -W / 2 + 0.35, Y1, 1.6); [-0.35, 0, 0.35].forEach(dz => K(0.15, 0.25, 0.15, M.glow_blue, -W / 2 + 0.6, Y1 + 1.2, 1.6 + dz)); K(0.3, 0.7, 0.3, M.glow_blue, 0.2, Y2 + 0.9, 0.6, 'atas'); }
    if (o.tani) { K(2.2, 2.2, 2.8, M.wood_light, W / 2 + 1.25, 0, 1.0, 0, true); K(2.6, 0.25, 3.2, o.atap, W / 2 + 1.25, 2.2, 1.0); K(0.7, 0.8, 0.7, M.wood_dark, -3.1, Y1, -3.0); K(0.8, 0.5, 0.55, M.wood_dark, W / 2 + 1.25, 0, -0.8); }
    if (o.ningrat) { [-1, 1].forEach(s => { K(0.35, Y2 - Y1, 0.35, M.marble_white, s * 3.2, Y1, -D / 2 - 0.4, 0, true); K(0.5, 0.2, 0.5, o.emas, s * 3.2, Y2 - 0.2, -D / 2 - 0.4); }); K(W * 0.6, 0.25, 0.12, o.emas, 0, Y2 - 0.25, -D / 2 - 0.18); K(2.2, 0.05, 3.0, M.fabric_red, 0.6, Y1, -0.6); }
    if (o.nelayan) { K(0.7, 0.75, 0.7, M.wood_dark, 1.6, Y1, -3.0); K(0.12, 1.5, 0.12, M.wood_dark, -3.4, Y1, -0.5); K(0.12, 1.5, 0.12, M.wood_dark, -3.4, Y1, 0.9); K(0.1, 0.1, 1.5, M.wood_dark, -3.4, Y1 + 1.5, 0.2); [-0.2, 0.2, 0.6].forEach(z => K(0.12, 0.45, 0.2, M.iron_light, -3.4, Y1 + 1.0, z)); }
    if (o.buru) { K(0.3, 1.6, 1.3, M.wood_dark, -W / 2 + 0.3, Y1, 1.4); [-0.35, 0.35].forEach(dz => K(0.1, 1.1, 0.1, M.iron_light, -W / 2 + 0.5, Y1 + 0.35, 1.4 + dz)); K(0.85, 0.5, 0.55, M.wood_dark, 1.6, Y1, -3.0); }
    if (o.kota) [-1, 1].forEach(s => { K(0.45, 0.35, 0.45, M.brick_red, s * 1.6, 0, -D / 2 - 0.6); K(0.5, 0.4, 0.5, M.foliage, s * 1.6, 0.35, -D / 2 - 0.6); });
    // perabot lantai 1: ruang tamu, dapur, meja makan
    K(2.4, 0.04, 1.8, o.kain, -1.8, Y1, -1.0); K(1.9, 0.5, 0.85, o.kain, -1.8, Y1, 0.0); K(1.9, 0.8, 0.22, o.kain, -1.8, Y1, 0.45); K(1.0, 0.42, 0.6, o.kayu, -1.8, Y1, -1.2);
    K(0.5, 1.4, 1.3, M.stone_dark, -W / 2 + 0.4, Y1, -2.2); K(0.1, 0.6, 0.7, M.glow_orange, -W / 2 + 0.66, Y1, -2.2);
    K(1.8, 0.88, 0.65, o.kayu, 0.4, Y1, D / 2 - 0.5); K(0.65, 0.9, 0.65, M.iron_dark, 1.7, Y1, D / 2 - 0.5); K(0.9, 1.85, 0.55, o.kayu, -3.0, Y1, D / 2 - 0.45);
    K(1.4, 0.1, 0.85, o.kayu, -0.3, Y1 + 0.66, 1.9); K(0.2, 0.66, 0.2, o.kayu, -0.3, Y1, 1.9); [-1, 1].forEach(s => K(0.42, 0.45, 0.42, o.kayu, -0.3 + s * 0.95, Y1, 1.9));
    // perabot lantai 2: dua kasur, lemari, meja belajar, rak buku
    [[-2.6, 0.9, o.kain], [0.2, -1.8, M.fabric_blue]].forEach(b => { K(1.4, 0.45, 2.0, o.kayu, b[0], Y2, b[1], 'atas'); K(1.34, 0.18, 1.4, b[2], b[0], Y2 + 0.45, b[1] - 0.25, 'atas'); K(1.0, 0.16, 0.4, M.marble_white, b[0], Y2 + 0.45, b[1] + 0.7, 'atas'); });
    K(1.2, 2.0, 0.6, o.kayu, -3.0, Y2, D / 2 - 0.45, 'atas'); K(1.1, 0.75, 0.55, o.kayu, -1.0, Y2, D / 2 - 0.45, 'atas'); K(0.8, 1.8, 0.35, o.kayu, 0.6, Y2, D / 2 - 0.3, 'atas');
    if (o.balkon) { K(W * 0.55, 0.15, 1.3, o.kayu, -1.2, Y2 - 0.15, -D / 2 - 0.75, 'atas'); K(W * 0.55, 0.85, 0.08, o.kayu, -1.2, Y2, -D / 2 - 1.36, 'atas'); }
    if (o.cerobong) K(0.7, 2.6, 0.7, M.stone_dark, W * 0.28, Y3 + 0.3, D * 0.2, 'atap');
    if (o.toko) { K(2.0, 0.95, 0.6, o.kayu, -2.3, Y1, -2.8); K(1.8, 0.55, 0.15, M.glow_orange, 0, Y1 + 2.5, -D / 2 - 0.2); K(0.9, 0.55, 0.55, M.wood_dark, 0.9, Y1, 0.2); }
    // bidang yang bisa diinjak (koordinat lokal)
    g.userData.pijak = [
      { x0: -W / 2 - 0.2, x1: W / 2 + 0.2, z0: -D / 2 - 0.6, z1: D / 2 + 0.2, y: Y1 },
      { x0: W / 2 - 1.55, x1: W / 2, z0: z0 - 0.4, z1: z1, naik: [W / 2 - 0.85, Y1, z0 - 0.4, z1, Y2] },
      { x0: -W / 2, x1: W / 2 - 1.55, z0: -D / 2, z1: D / 2, y: Y2 },
      { x0: W / 2 - 1.6, x1: W / 2, z0: z1, z1: D / 2, y: Y2 }
    ];
    g.userData.y2 = Y2;
  });
}
const putih = LM({ color: 0xe6dfd0 }), biru = LM({ color: 0x2e59b8 }), hijau = LM({ color: 0x33794a });
rumahTempel('Rumah_Kayu', { dinding: putih, kayu: M.wood_light, atap: biru, kain: M.fabric_blue, balkon: true, cerobong: true });
rumahTempel('Rumah_Batu', { dinding: M.stone_gray, kayu: M.wood_dark, atap: M.roof_red, kain: M.fabric_red, cerobong: true });
rumahTempel('Rumah_Pedagang', { dinding: putih, kayu: M.wood_light, atap: hijau, kain: M.fabric_blue, balkon: true, toko: true });
const ungu = LM({ color: 0x6b33ad }), cokelat = LM({ color: 0x6b4226 }), hijauTua = LM({ color: 0x245233 }), emas = LM({ color: 0xd9ad33 }), kainUngu = LM({ color: 0x7a40a6 });
rumahTempel('Rumah_Penyihir', { dinding: M.stone_gray, kayu: M.wood_dark, atap: ungu, kain: kainUngu, limas: true, sihir: true });
rumahTempel('Rumah_Petani', { dinding: putih, kayu: M.wood_light, atap: cokelat, kain: M.fabric_blue, cerobong: true, tani: true });
rumahTempel('Rumah_Bangsawan', { dinding: M.marble_white, kayu: M.wood_light, atap: biru, kain: M.fabric_red, emas: emas, balkon: true, cerobong: true, ningrat: true });
rumahTempel('Pondok_Hijau', { dinding: putih, kayu: M.wood_light, atap: hijau, kain: M.fabric_blue, balkon: true, cerobong: true });
rumahTempel('Rumah_Nelayan', { dinding: M.wood_light, kayu: M.wood_dark, atap: biru, kain: M.fabric_blue, balkon: true, nelayan: true });
rumahTempel('Rumah_Pemburu', { dinding: M.wood_light, kayu: M.wood_dark, atap: hijauTua, kain: M.fabric_red, cerobong: true, buru: true });
rumahTempel('Rumah_Kota_Fantasi', { dinding: putih, kayu: M.wood_dark, atap: biru, kain: M.fabric_blue, cerobong: true, kota: true });

/* ================================================================
   ADD SNAP POINTS to all components (top-center)
   ================================================================ */
COMPONENTS.forEach(c => {
  c.updateMatrixWorld(true);
  const bbox = new THREE.Box3().setFromObject(c);
  const topSnap = snap(0, bbox.max.y, 0, 'snap_top');
  c.add(topSnap);
});

  var cache = {};
  window.NovaKit = {
    daftar: COMPONENTS.map(function (c) { return c.name; }),
    kategori: CATEGORIES,
    // salinan baru komponen (geometri dan bahan dipakai bersama), origin tengah-bawah
    buat: function (nama) { for (var i = 0; i < COMPONENTS.length; i++) if (COMPONENTS[i].name === nama) { var c = COMPONENTS[i].clone(true); c.traverse(function (o) { if (o.name && o.name.indexOf('snap') === 0) o.visible = false; }); return c; } return null; },
    kat: function (nama) { for (var i = 0; i < COMPONENTS.length; i++) if (COMPONENTS[i].name === nama) return COMPONENTS[i].userData.category; return ''; }
  };
})();
