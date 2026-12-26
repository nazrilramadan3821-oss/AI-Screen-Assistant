// Naga rank SS: model blok 4 elemen (api, bumi, air, petir) dan gerakannya, diambil dari rancangan "Epicrest - 4 Elemental Dragons".
(function () {
'use strict';
const hash3 = (x, y, z) => {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123;
  return n - Math.floor(n);
};
function pw(pts, x) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 0; i < pts.length - 1; i++)
    if (x <= pts[i + 1][0]) {
      const t = (x - pts[i][0]) / (pts[i + 1][0] - pts[i][0]);
      return pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t;
    }
  return pts[pts.length - 1][1];
}

const ELEMENT_PALETTES = {
  fire: {
    scale: ['#3a0d05', '#7a1f0a', '#c73e0a', '#ff7a1a'],
    belly: ['#ffdd00', '#ff9900', '#ffcc33'],
    horn:  ['#4a2a1a', '#7a4a2a', '#ffcc66'],
    claw:  '#ffcc88', tooth: '#fff4dd',
    mem:   ['#4a0d08', '#8a1a0a', '#c73a1a'],
    bone:  ['#3a1a0a', '#5a2a1a'],
    eye:   '#ffaa00', eyeCore: '#ffffaa',
    spike: '#ffaa33',
    emissive: 0xff3300, emissiveI: 0.15,
    glowColor: 0xff7a1a,
    particleColor: 0xff7a1a, particleGravity: 3.5, particleOpacity: 0.95,
    particleSize: 32, particleCount: 260, particleSpread: 32,
    projColor: 0xff7a1a, projSize: 35, projKind: 'fire',
    flashColor: 0xffcc00
  },
  earth: {
    scale: ['#2a2416', '#4a3d22', '#6b5a30', '#8f7a42'],
    belly: ['#8a7a4a', '#a8924a', '#c9b060'],
    horn:  ['#3a3520', '#5a5030', '#a89050'],
    claw:  '#d4c080', tooth: '#f0e8d0',
    mem:   ['#2a2010', '#4a3820', '#6a5030'],
    bone:  ['#2a2416', '#3a3020'],
    eye:   '#88ff00', eyeCore: '#ddffaa',
    spike: '#a8c040',
    emissive: 0x224400, emissiveI: 0.10,
    glowColor: 0x88ff00,
    particleColor: 0x8a7a4a, particleGravity: -7.5, particleOpacity: 0.75,
    particleSize: 26, particleCount: 200, particleSpread: 34,
    projColor: 0x8a7a4a, projSize: 45, projKind: 'rock',
    flashColor: 0x8a7a4a
  },
  water: {
    scale: ['#0a1a2a', '#123a5a', '#1a6a9a', '#3aa0cc'],
    belly: ['#a0e0ff', '#60c0e0', '#c0f0ff'],
    horn:  ['#1a3a5a', '#2a5a7a', '#88ddff'],
    claw:  '#aae0ff', tooth: '#ffffff',
    mem:   ['#0a1a3a', '#1a3a6a', '#2a5a9a'],
    bone:  ['#0a1a2a', '#1a2a4a'],
    eye:   '#00eeff', eyeCore: '#ccffff',
    spike: '#44ccff',
    emissive: 0x0044aa, emissiveI: 0.14,
    glowColor: 0x00ccff,
    particleColor: 0x44ccff, particleGravity: 0.4, particleOpacity: 0.7,
    particleSize: 22, particleCount: 220, particleSpread: 34,
    projColor: 0x44ccff, projSize: 32, projKind: 'water',
    flashColor: 0x88ddff
  },
  lightning: {
    scale: ['#1a0a2a', '#3a1a5a', '#5a2a9a', '#8a5ad0'],
    belly: ['#e0d0ff', '#c0a0ff', '#ffffdd'],
    horn:  ['#2a1a4a', '#5a3a8a', '#ffffcc'],
    claw:  '#ffffaa', tooth: '#ffffff',
    mem:   ['#1a0a3a', '#3a1a6a', '#5a2aaa'],
    bone:  ['#1a0a3a', '#2a1a5a'],
    eye:   '#ffffff', eyeCore: '#ffffcc',
    spike: '#ffffff',
    emissive: 0x4422aa, emissiveI: 0.20,
    glowColor: 0xaa88ff,
    particleColor: 0xffee66, particleGravity: 0, particleOpacity: 1.0,
    particleSize: 18, particleCount: 320, particleSpread: 36,
    projColor: 0xffee66, projSize: 30, projKind: 'lightning',
    flashColor: 0xffee66
  }
};
class VoxelSet {
  constructor() { this.m = new Map(); }
  static k(x, y, z) { return x + ',' + y + ',' + z; }
  has(x, y, z) { return this.m.has(VoxelSet.k(x, y, z)); }
  set(x, y, z, c) {
    x = Math.round(x); y = Math.round(y); z = Math.round(z);
    this.m.set(VoxelSet.k(x, y, z), c);
  }
  add(x, y, z, c) {
    x = Math.round(x); y = Math.round(y); z = Math.round(z);
    if (!this.m.has(VoxelSet.k(x, y, z))) this.m.set(VoxelSet.k(x, y, z), c);
  }
  box(x0, y0, z0, x1, y1, z1, fn) {
    if (x0 > x1) [x0, x1] = [x1, x0];
    if (y0 > y1) [y0, y1] = [y1, y0];
    if (z0 > z1) [z0, z1] = [z1, z0];
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++)
        for (let z = z0; z <= z1; z++) {
          const c = typeof fn === 'function' ? fn(x, y, z) : fn;
          if (c) this.set(x, y, z, c);
        }
  }
  ellipsoid(cx, cy, cz, rx, ry, rz, fn) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++)
      for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
        for (let z = Math.floor(cz - rz); z <= Math.ceil(cz + rz); z++) {
          const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2;
          if (d <= 1) {
            const c = typeof fn === 'function' ? fn(x, y, z, d) : fn;
            if (c) this.set(x, y, z, c);
          }
        }
  }
  line(x0, y0, z0, x1, y1, z1, r0, r1, fn) {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    const len = Math.hypot(dx, dy, dz);
    const steps = Math.max(2, Math.ceil(len * 2.5));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = x0 + dx * t, cy = y0 + dy * t, cz = z0 + dz * t;
      const r = r0 + (r1 - r0) * t;
      const R = Math.ceil(r);
      for (let x = -R; x <= R; x++)
        for (let y = -R; y <= R; y++)
          for (let z = -R; z <= R; z++)
            if (x * x + y * y + z * z <= r * r + 0.05) {
              const px = Math.round(cx) + x, py = Math.round(cy) + y, pz = Math.round(cz) + z;
              if (!this.has(px, py, pz)) {
                const c = typeof fn === 'function' ? fn(px, py, pz, t) : fn;
                if (c) this.set(px, py, pz, c);
              }
            }
    }
  }
  cull() {
    const keep = new Map();
    for (const [k, c] of this.m) {
      const p = k.split(',');
      const x = +p[0], y = +p[1], z = +p[2];
      if (!(this.has(x + 1, y, z) && this.has(x - 1, y, z) &&
            this.has(x, y + 1, z) && this.has(x, y - 1, z) &&
            this.has(x, y, z + 1) && this.has(x, y, z - 1))) keep.set(k, c);
    }
    this.m = keep;
    return this;
  }
  get size() { return this.m.size; }
}

let geo = null;
function toMesh(vset, material) {
  if (!geo) geo = new THREE.BoxGeometry(1, 1, 1);
  const mesh = new THREE.InstancedMesh(geo, material, vset.size), d = new THREE.Object3D(), c = new THREE.Color();
  let i = 0;
  for (const [k, w] of vset.m) {
    const p = k.split(',');
    d.position.set(+p[0], +p[1], +p[2]); d.updateMatrix();
    mesh.setMatrixAt(i, d.matrix); mesh.setColorAt(i, c.set(w)); i++;
  }
  mesh.frustumCulled = false;
  return mesh;
}

function makeColorFns(pal) {
  function scaleColor(x, y, z, bellyT = 0) {
    const h = hash3(x, y, z);
    const h2 = hash3(x + 11.3, y - 7.1, z + 3.7);
    if (bellyT > 0 && h2 < bellyT)
      return h < 0.40 ? pal.belly[0] : h < 0.78 ? pal.belly[1] : pal.belly[2];
    return h < 0.28 ? pal.scale[0] : h < 0.55 ? pal.scale[1] : h < 0.82 ? pal.scale[2] : pal.scale[3];
  }
  function membraneColor(x, sp) {
    const h = hash3(x * 3.1, sp * 1.7, 5.5);
    return h < 0.38 ? pal.mem[0] : h < 0.74 ? pal.mem[1] : pal.mem[2];
  }
  return { scaleColor, membraneColor };
}

function buildDragon(element) {
  const pal = ELEMENT_PALETTES[element];
  const { scaleColor, membraneColor } = makeColorFns(pal);

  const dragon = new THREE.Group();
  
  const bodyPivot = new THREE.Group();
  dragon.add(bodyPivot);

  const matBody = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: new THREE.Color(pal.emissive), emissiveIntensity: pal.emissiveI });
  const matEye = new THREE.MeshBasicMaterial({ color: 0xffffff });
  matBody.fog = false; matEye.fog = false;   // raksasa: tetap terlihat dari jauh

  const rig = { dragon, bodyPivot, neck: [], tail: [], legs: [], wings: [], pal, element };

  /* TORSO */
  const torsoProfile = [[-11, 3.2], [-7, 4.1], [-2, 4.9], [2, 5.2], [7, 4.8], [11, 3.6]];
  {
    const v = new VoxelSet();
    for (let x = -11; x <= 11; x++) {
      const r = pw(torsoProfile, x), ry = r, rz = r * 0.86;
      for (let y = -6; y <= 6; y++)
        for (let z = -6; z <= 6; z++)
          if ((y / ry) ** 2 + (z / rz) ** 2 <= 1)
            v.set(x, y, z, scaleColor(x, y, z, y < -ry * 0.48 ? 0.95 : 0));
    }
    for (let x = -10; x <= 10; x += 3) {
      const top = Math.round(pw(torsoProfile, x));
      const h = 2 + Math.round(hash3(x, 0, 0) * 2);
      for (let k = 1; k <= h; k++)
        v.set(x, top + k, 0, k === h ? pal.spike : pal.scale[3]);
    }
    v.cull();
    bodyPivot.add(toMesh(v, matBody));
  }

  /* LEHER */
  const NECK_N = 4, NECK_LEN = 5;
  const neckRadii = [3.2, 2.95, 2.7, 2.45, 2.2];
  {
    let parent = new THREE.Group();
    parent.position.set(10, 1.2, 0);
    bodyPivot.add(parent);
    for (let i = 0; i < NECK_N; i++) {
      const g = new THREE.Group();
      g.position.x = i === 0 ? 0 : NECK_LEN;
      parent.add(g);
      const v = new VoxelSet();
      const r0 = neckRadii[i], r1 = neckRadii[i + 1];
      for (let x = 0; x <= NECK_LEN; x++) {
        const r = r0 + (r1 - r0) * (x / NECK_LEN);
        const ry = r, rz = r * 0.88;
        for (let y = -5; y <= 5; y++)
          for (let z = -5; z <= 5; z++)
            if ((y / ry) ** 2 + (z / rz) ** 2 <= 1)
              v.set(x, y, z, scaleColor(x + i * 7, y, z, y < -ry * 0.48 ? 0.9 : 0));
      }
      const topR = Math.round(r1);
      v.set(2, topR + 1, 0, pal.scale[3]);
      v.set(2, topR + 2, 0, pal.spike);
      v.set(4, topR + 1, 0, pal.scale[3]);
      v.cull();
      g.add(toMesh(v, matBody));
      rig.neck.push(g);
      parent = g;
    }
  }

  /* KEPALA */
  const headG = new THREE.Group();
  headG.position.x = NECK_LEN;
  rig.neck[NECK_N - 1].add(headG);
  rig.head = headG;

  const headProfile = [[0, 0.0, 3.0, 4.0], [4, 0.4, 3.5, 4.5], [8, 0.1, 2.7, 3.5],
    [11, -0.3, 2.3, 2.9], [13, -0.5, 1.9, 2.5]];
  {
    const v = new VoxelSet();
    for (let x = 0; x <= 13; x++) {
      let cy = 0, ry = 3, rz = 4;
      for (let i = 0; i < headProfile.length - 1; i++) {
        const a = headProfile[i], b = headProfile[i + 1];
        if (x >= a[0] && x <= b[0]) {
          const t = (x - a[0]) / (b[0] - a[0] || 1);
          cy = a[1] + (b[1] - a[1]) * t;
          ry = a[2] + (b[2] - a[2]) * t;
          rz = a[3] + (b[3] - a[3]) * t;
          break;
        }
      }
      for (let y = 0; y <= 8; y++)
        for (let z = -6; z <= 6; z++)
          if (((y - cy) / ry) ** 2 + (z / rz) ** 2 <= 1)
            v.set(x, y, z, scaleColor(x + 40, y, z, 0));
    }
    for (let x = 3; x <= 7; x++)
      for (let z = 2; z <= 4; z++) {
        v.set(x, 4, z, pal.scale[3]); v.set(x, 4, -z, pal.scale[3]);
        v.set(x, 5, z, pal.scale[2]); v.set(x, 5, -z, pal.scale[2]);
      }
    for (const s of [1, -1]) {
      v.line(2, 4, s * 3, -5, 9, s * 4.5, 1.6, 0.5, (px, py, pz, t) =>
        t > 0.82 ? pal.horn[2] : (t > 0.4 ? pal.horn[1] : pal.horn[0]));
      v.line(0, 3.5, s * 3.5, -4, 5.5, s * 5.5, 1.0, 0.35, () => pal.horn[0]);
      v.line(6, 1, s * 3.5, 9, 0, s * 4.6, 0.8, 0.3, () => pal.horn[0]);
    }
    for (const x of [7, 9, 11, 13])
      for (const z of [-2, 2]) {
        v.set(x, -1, z, pal.tooth);
        if (x === 9 || x === 13) v.set(x, -2, z, pal.tooth);
      }
    v.cull();
    headG.add(toMesh(v, matBody));
  }

  /* RAHANG */
  const jawG = new THREE.Group();
  jawG.position.set(2, 0, 0);
  headG.add(jawG);
  rig.jaw = jawG;
  {
    const v = new VoxelSet();
    for (let x = -1; x <= 10; x++) {
      const t = (x + 1) / 11, rz = 3.4 - t * 1.1;
      for (let y = -5; y <= -2; y++)
        for (let z = -4; z <= 4; z++)
          if (Math.abs(z) <= rz && !(y === -2 && Math.abs(z) > rz - 0.6))
            v.set(x, y, z, scaleColor(x + 60, y, z, 0.35));
    }
    for (const x of [4, 6, 8, 10])
      for (const z of [-2, 2]) v.set(x, -1, z, pal.tooth);
    for (let x = 2; x <= 8; x++)
      for (let z = -1; z <= 1; z++) v.set(x, -2, z, pal.mem[0]);
    v.cull();
    jawG.add(toMesh(v, matBody));
  }

  /* MATA */
  {
    const v = new VoxelSet();
    for (const s of [1, -1]) {
      for (let x = 4; x <= 6; x++)
        for (let y = 1; y <= 3; y++) {
          const h = hash3(x, y, s * 9);
          v.set(x, y, s * 4, h < 0.25 ? pal.eyeCore : pal.eye);
        }
      v.set(5, 2, s * 5, pal.eyeCore);
    }
    const eyeMesh = toMesh(v, matEye);
    eyeMesh.castShadow = false; eyeMesh.receiveShadow = false;
    headG.add(eyeMesh);
  }

  /* EKOR */
  const TAIL_N = 6, TAIL_LEN = 5;
  const tailRadii = [3.0, 2.6, 2.2, 1.8, 1.4, 1.05, 0.75];
  {
    let parent = new THREE.Group();
    parent.position.set(-10, 1.0, 0);
    bodyPivot.add(parent);
    for (let i = 0; i < TAIL_N; i++) {
      const g = new THREE.Group();
      g.position.x = i === 0 ? 0 : -TAIL_LEN;
      parent.add(g);
      const v = new VoxelSet();
      const r0 = tailRadii[i], r1 = tailRadii[i + 1];
      for (let x = 0; x >= -TAIL_LEN; x--) {
        const t = -x / TAIL_LEN;
        const r = r0 + (r1 - r0) * t;
        const ry = r, rz = r * 0.88;
        for (let y = -4; y <= 4; y++)
          for (let z = -4; z <= 4; z++)
            if ((y / ry) ** 2 + (z / rz) ** 2 <= 1)
              v.set(x, y, z, scaleColor(x + i * 13, y, z, y < -ry * 0.5 ? 0.9 : 0));
      }
      const topR = Math.round(r1);
      if (i < TAIL_N - 1) {
        v.set(-2, topR + 1, 0, pal.scale[3]);
        v.set(-2, topR + 2, 0, pal.spike);
      }
      v.cull();
      g.add(toMesh(v, matBody));
      rig.tail.push(g);
      parent = g;
    }
    const fin = new VoxelSet();
    for (let x = 0; x >= -11; x--) {
      const t = -x / 11, h = Math.round(1 + Math.sin(t * Math.PI) * 5.5);
      for (let y = -h; y <= h; y++)
        for (let z = -1; z <= 1; z++)
          if (Math.abs(z) === 1 && Math.abs(y) > h - 1) continue;
          else fin.set(x, y, z, scaleColor(x + 90, y, z, 0));
    }
    fin.cull();
    parent.add(toMesh(fin, matBody));
  }

  /* KAKI */
  const legDefs = [
    { x: 8,  y: -2.5, z:  3.2, phase: 0 },
    { x: 8,  y: -2.5, z: -3.2, phase: Math.PI },
    { x: -8, y: -2.5, z:  3.2, phase: Math.PI },
    { x: -8, y: -2.5, z: -3.2, phase: 0 }
  ];
  for (let i = 0; i < 4; i++) {
    const d = legDefs[i];
    const root = new THREE.Group(); root.position.set(d.x, d.y, d.z); bodyPivot.add(root);
    const upper = new THREE.Group(); root.add(upper);
    const lower = new THREE.Group(); lower.position.y = -5; upper.add(lower);
    const foot = new THREE.Group(); foot.position.y = -5; lower.add(foot);

    const uv = new VoxelSet();
    uv.ellipsoid(0, -0.6, 0, 2.2, 2.3, 2.1, (x, y, z) => scaleColor(x, y, z, 0));
    uv.line(0, -1, 0, 0, -5, 0, 1.9, 1.5, (x, y, z) => scaleColor(x + 3, y, z, 0));
    uv.cull(); upper.add(toMesh(uv, matBody));

    const lv = new VoxelSet();
    lv.line(0, 0, 0, 0, -5, 0, 1.45, 1.1, (x, y, z) => scaleColor(x + 7, y, z, 0));
    lv.cull(); lower.add(toMesh(lv, matBody));

    const fv = new VoxelSet();
    fv.box(-1, -2, -2, 3, 0, 2, (x, y, z) => scaleColor(x + 9, y, z, 0.55));
    for (const cz of [-2, 0, 2])
      fv.line(3, -1, cz, 6, -2, cz, 0.7, 0.35, () => pal.claw);
    fv.cull(); foot.add(toMesh(fv, matBody));

    rig.legs.push({ root, upper, lower, foot, phase: d.phase });
  }

  /* SAYAP */
  const W_LEAD  = [[0, 8], [10, 6], [20, 3], [30, 0], [40, -3], [48, -7]];
  const W_TRAIL = [[0, -6], [10, -11], [20, -15], [30, -17], [40, -14], [48, -9]];
  const leadX  = sp => pw(W_LEAD, sp);
  const trailX = sp => pw(W_TRAIL, sp);

  function buildWingSection(s0, s1, pivotX, pivotZ, side, withFingers) {
    const v = new VoxelSet();
    for (let sp = Math.ceil(s0); sp <= Math.floor(s1); sp++) {
      const xl = Math.round(leadX(sp)), xt = Math.round(trailX(sp));
      for (let x = xt; x <= xl; x++)
        v.set(x - pivotX, 0, side * sp - pivotZ, membraneColor(x, sp));
    }
    for (let sp = Math.ceil(s0); sp <= Math.floor(s1); sp++) {
      const wx = Math.round(leadX(sp)) - pivotX;
      const wz = side * sp - pivotZ;
      v.set(wx, 0, wz, pal.bone[1]); v.set(wx, 1, wz, pal.bone[0]);
      v.set(wx, -1, wz, pal.bone[0]); v.set(wx - 1, 0, wz, pal.bone[0]);
    }
    if (withFingers)
      for (const [sp, x] of [[46, -4], [44, -9], [40, -14]]) {
        const tx = x - pivotX, tz = side * sp - pivotZ;
        v.line(0, 0, 0, tx, 0, tz, 1.0, 0.6, (px, py, pz) => py === 0 ? pal.bone[1] : pal.bone[0]);
      }
    return v;
  }
  function buildWing(side) {
    const root = new THREE.Group();
    root.position.set(6, 3.0, side * 3.2);
    bodyPivot.add(root);
    const p1x = leadX(18), p1z = side * 18;
    const p2x = leadX(34), p2z = side * 34;

    const v0 = buildWingSection(0, 18, 0, 0, side, false);
    v0.line(0, 0, 0, Math.round(p1x), 0, p1z, 1.5, 1.1, (px, py, pz) => py === 0 ? pal.bone[1] : pal.bone[0]);
    v0.cull(); root.add(toMesh(v0, matBody));

    const mid = new THREE.Group();
    mid.position.set(p1x, 0, p1z); root.add(mid);
    const v1 = buildWingSection(18, 34, Math.round(p1x), p1z, side, true);
    v1.cull(); mid.add(toMesh(v1, matBody));

    const tip = new THREE.Group();
    tip.position.set(p2x - p1x, 0, p2z - p1z); mid.add(tip);
    const v2 = buildWingSection(34, 48, Math.round(p2x), p2z, side, true);
    v2.line(0, 0, 0, -6, 2, side * 3, 0.9, 0.3, () => pal.claw);
    v2.cull(); tip.add(toMesh(v2, matBody));

    return { root, mid, tip, side };
  }
  rig.wings.push(buildWing(1));
  rig.wings.push(buildWing(-1));

  rig.glow = { intensity: 0 };

  return rig;
}

const P = {
  bodyY: 0, bodyPitch: 0, bodyRoll: 0, bodyYaw: 0, rootY: 0,
  neckZ: [0,0,0,0], neckY: [0,0,0,0], neckX: [0,0,0,0],
  headZ: 0, headY: 0, headX: 0, jaw: 0,
  tailZ: [0,0,0,0,0,0], tailY: [0,0,0,0,0,0],
  wingFlap: 0, wingFold: 1.2, wingSweep: 0,
  legU: [0,0,0,0], legL: [0,0,0,0], legF: [0,0,0,0],
  glow: 0
};
const NECK_BASE = 0.15, WING_FOLD_REST = 1.22;

function resetPose() {
  P.bodyY = 0; P.bodyPitch = 0; P.bodyRoll = 0; P.bodyYaw = 0; P.rootY = 0;
  for (let i = 0; i < 4; i++) { P.neckZ[i] = NECK_BASE; P.neckY[i] = 0; P.neckX[i] = 0; }
  P.headZ = -0.55; P.headY = 0; P.headX = 0; P.jaw = -0.02;
  for (let i = 0; i < 6; i++) { P.tailZ[i] = 0.06; P.tailY[i] = 0; }
  P.wingFlap = 0.12; P.wingFold = WING_FOLD_REST; P.wingSweep = 0;
  for (let i = 0; i < 4; i++) { P.legU[i] = 0; P.legL[i] = -0.12; P.legF[i] = 0.12; }
  P.glow = 0;
}

function poseIdle(t) {
  resetPose();
  P.bodyY = Math.sin(t * 1.1) * 0.55;
  P.bodyPitch = Math.sin(t * 1.1 + 0.6) * 0.012;
  for (let i = 0; i < 4; i++) {
    P.neckZ[i] = NECK_BASE + Math.sin(t * 0.85 + i * 0.45) * 0.035;
    P.neckY[i] = Math.sin(t * 0.6 + i * 0.5) * 0.055;
  }
  P.headZ = -0.55 + Math.sin(t * 1.0) * 0.05;
  P.headY = Math.sin(t * 0.42) * 0.18;
  P.jaw = -0.02 + Math.sin(t * 0.9) * 0.02;
  for (let i = 0; i < 6; i++) {
    P.tailY[i] = Math.sin(t * 1.35 - i * 0.55) * 0.13;
    P.tailZ[i] = 0.06 + Math.sin(t * 0.8 - i * 0.45) * 0.045;
  }
  P.wingFold = WING_FOLD_REST + Math.sin(t * 1.1) * 0.03;
  P.wingFlap = 0.12 + Math.sin(t * 1.1) * 0.03;
  P.glow = 0.25;
}

function poseWalk(t) {
  resetPose();
  const p = t * 2.3;
  P.bodyY = Math.sin(p * 2) * 0.65;
  P.bodyPitch = Math.sin(p * 2 + 0.8) * 0.022;
  P.bodyRoll = Math.sin(p) * 0.03;
  P.bodyYaw = Math.sin(p) * 0.02;
  for (let i = 0; i < 4; i++) {
    const ph = p + (i % 2 ? Math.PI : 0);
    const s = Math.sin(ph);
    P.legU[i] = 0.34 * s;
    const lift = Math.max(0, Math.sin(ph + 1.15));
    P.legL[i] = -0.14 - 0.52 * lift;
    P.legF[i] = -(P.legU[i] + P.legL[i]) * 0.85;
  }
  for (let i = 0; i < 4; i++) {
    P.neckZ[i] = NECK_BASE + 0.02 + Math.sin(p * 2 + i * 0.35) * 0.04;
    P.neckY[i] = Math.sin(p + i * 0.4) * 0.05;
  }
  P.headZ = -0.55 + Math.sin(p * 2 + 0.7) * 0.05;
  P.headY = Math.sin(p * 0.5) * 0.14;
  for (let i = 0; i < 6; i++) {
    P.tailY[i] = Math.sin(p * 1.1 - i * 0.6) * 0.16;
    P.tailZ[i] = 0.06 + Math.sin(p * 0.9 - i * 0.5) * 0.05;
  }
  P.wingFold = WING_FOLD_REST;
  P.wingFlap = 0.14 + Math.sin(p * 2) * 0.04;
  P.glow = 0.25;
}

function poseRoar(t) {
  resetPose();
  const k = Math.min(1, t / 0.55);
  const back = Math.min(1, t / 1.1);
  const shake = Math.sin(t * 34) * 0.012;
  P.bodyY = -0.5 * k;
  P.bodyPitch = -0.10 * k;
  P.bodyRoll = shake;
  for (let i = 0; i < 4; i++) {
    P.neckZ[i] = NECK_BASE * (1 + 0.45 * back) + (i === 0 ? 0.10 * back : 0);
    P.neckY[i] = Math.sin(t * 3 + i) * 0.02;
  }
  P.headZ = -0.55 - 0.30 * k + shake;
  P.headY = Math.sin(t * 2) * 0.05;
  P.headX = 0.06 * k;
  const open = 0.95 * Math.min(1, t / 0.35) * (t < 2.3 ? 1 : Math.max(0, 1 - (t - 2.3) / 0.8));
  P.jaw = -0.03 - open;
  P.wingFold = WING_FOLD_REST * (1 - 0.92 * k);
  P.wingFlap = 0.12 - 0.42 * k;
  P.wingSweep = -0.10 * k;
  for (let i = 0; i < 6; i++) {
    P.tailY[i] = Math.sin(t * 5 - i * 0.6) * 0.10;
    P.tailZ[i] = 0.10 + Math.sin(t * 3 - i * 0.5) * 0.06;
  }
  P.glow = 1.0 * Math.min(1, t / 0.5);
}

function poseTailSwipe(t) {
  resetPose();
  const p = t * 3.2;
  const swing = Math.sin(p) * Math.min(1, t / 0.6);
  P.bodyYaw = -swing * 0.13;
  P.bodyRoll = swing * 0.05;
  P.bodyY = Math.sin(p * 2) * 0.35;
  for (let i = 0; i < 6; i++) {
    const lag = i * 0.42;
    P.tailY[i] = Math.sin(p - lag) * (0.30 + i * 0.075) * Math.min(1, t / 0.7);
    P.tailZ[i] = 0.06 + Math.sin(p * 0.7 - lag) * 0.05;
  }
  for (let i = 0; i < 4; i++) {
    P.neckY[i] = -swing * 0.10; P.neckZ[i] = NECK_BASE + 0.03;
  }
  P.headY = -swing * 0.28; P.headZ = -0.55;
  P.jaw = -0.25 * Math.abs(swing);
  P.wingFold = WING_FOLD_REST * (0.55 + 0.25 * Math.abs(swing));
  P.wingFlap = 0.05 + 0.18 * Math.abs(swing);
  P.glow = 0.5;
}

function poseFly(t) {
  resetPose();
  const p = t * 2.05;
  const flap = Math.sin(p);
  P.rootY = 12 + Math.sin(p * 0.5) * 2.2;
  P.bodyY = Math.sin(p) * 0.8;
  P.bodyPitch = -0.06 + Math.sin(p) * 0.035;
  P.bodyRoll = Math.sin(p * 0.5) * 0.05;
  P.wingFold = 0.05;
  P.wingFlap = -0.10 + 0.62 * flap;
  P.wingSweep = Math.sin(p) * 0.07;
  for (let i = 0; i < 4; i++) {
    P.legU[i] = -0.72 + (i < 2 ? 0.08 : -0.10);
    P.legL[i] = -1.00; P.legF[i] = 0.55;
  }
  for (let i = 0; i < 4; i++) {
    P.neckZ[i] = 0.10 + Math.sin(p - i * 0.4) * 0.035;
    P.neckY[i] = Math.sin(p * 0.5 + i * 0.3) * 0.04;
  }
  P.headZ = -0.42 + Math.sin(p - 1) * 0.05;
  P.headY = Math.sin(p * 0.5) * 0.10;
  P.jaw = -0.10 + Math.sin(p * 0.7) * 0.06;
  for (let i = 0; i < 6; i++) {
    P.tailZ[i] = 0.05 + Math.sin(p - i * 0.45) * 0.075;
    P.tailY[i] = Math.sin(p * 0.6 - i * 0.4) * 0.10;
  }
  P.glow = 0.6;
}

function poseStrike(t) {
  resetPose();
  const dive = Math.min(1, t / 1.1);
  const beat = t > 1.1 && t < 2.3 ? Math.sin((t - 1.1) * 7.5) : 0;
  const slash = t > 2.0 ? Math.min(1, (t - 2.0) / 0.35) : 0;
  const settle = t > 3.4 ? Math.min(1, (t - 3.4) / 1.0) : 0;
  P.rootY = 22 - 16 * dive + Math.sin(t * 5) * 1.4 * (1 - settle);
  P.bodyPitch = -0.30 * dive + 0.42 * slash - 0.1 * settle;
  P.bodyY = Math.sin(t * 5) * 0.8 * (1 - settle);
  P.bodyRoll = Math.sin(t * 3.5) * 0.12 * slash;
  P.wingFold = 0.10 + 0.25 * dive;
  P.wingFlap = -0.35 * dive + 0.95 * beat - 0.45 * slash;
  P.wingSweep = 0.30 * slash;
  for (let i = 0; i < 4; i++) {
    P.legU[i] = -0.72 + 1.05 * slash;
    P.legL[i] = -1.00 + 0.72 * slash;
    P.legF[i] = 0.55 - 0.55 * slash;
  }
  for (let i = 0; i < 4; i++) {
    P.neckZ[i] = 0.16 + 0.16 * dive - 0.14 * slash;
    P.neckY[i] = Math.sin(t * 4 + i) * 0.03 * slash;
  }
  P.headZ = -0.45 - 0.22 * slash + 0.12 * dive;
  P.headY = Math.sin(t * 6) * 0.08 * slash;
  P.jaw = -0.06 - 0.75 * slash * (1 - settle * 0.8);
  for (let i = 0; i < 6; i++) {
    P.tailZ[i] = 0.06 + Math.sin(t * 6 - i * 0.5) * 0.09;
    P.tailY[i] = Math.sin(t * 4 - i * 0.55) * 0.16 * (0.4 + slash);
  }
  P.glow = 0.5 + 0.5 * slash;
}

function applyPoseToRig(rig, dt) {
  const k = 1 - Math.exp(-dt * 5.5);
  const kf = 1 - Math.exp(-dt * 8.0);
  const l = (a, b, f) => a + (b - a) * f;

  rig.dragon.position.y = l(rig.dragon.position.y, P.rootY, k);
  rig.bodyPivot.position.y = l(rig.bodyPivot.position.y, P.bodyY, k);
  rig.bodyPivot.rotation.x = l(rig.bodyPivot.rotation.x, P.bodyPitch, k);
  rig.bodyPivot.rotation.z = l(rig.bodyPivot.rotation.z, P.bodyRoll, k);
  rig.bodyPivot.rotation.y = l(rig.bodyPivot.rotation.y, P.bodyYaw, k);

  for (let i = 0; i < 4; i++) {
    const n = rig.neck[i];
    n.rotation.z = l(n.rotation.z, P.neckZ[i], k);
    n.rotation.y = l(n.rotation.y, P.neckY[i], k);
    n.rotation.x = l(n.rotation.x, P.neckX[i], k);
  }
  rig.head.rotation.z = l(rig.head.rotation.z, P.headZ, k);
  rig.head.rotation.y = l(rig.head.rotation.y, P.headY, k);
  rig.head.rotation.x = l(rig.head.rotation.x, P.headX, k);
  rig.jaw.rotation.z = l(rig.jaw.rotation.z, P.jaw, kf);

  for (let i = 0; i < 6; i++) {
    const t = rig.tail[i];
    t.rotation.z = l(t.rotation.z, P.tailZ[i], k);
    t.rotation.y = l(t.rotation.y, P.tailY[i], k);
  }
  for (let i = 0; i < 4; i++) {
    const lg = rig.legs[i];
    lg.upper.rotation.z = l(lg.upper.rotation.z, P.legU[i], k);
    lg.lower.rotation.z = l(lg.lower.rotation.z, P.legL[i], k);
    lg.foot.rotation.z = l(lg.foot.rotation.z, P.legF[i], k);
  }
  for (const w of rig.wings) {
    const s = w.side;
    w.root.rotation.x = l(w.root.rotation.x, P.wingFlap * s, kf);
    w.root.rotation.y = l(w.root.rotation.y, P.wingSweep * s, kf);
    w.mid.rotation.y = l(w.mid.rotation.y, -P.wingFold * s, kf);
    w.tip.rotation.y = l(w.tip.rotation.y, -P.wingFold * 0.85 * s, kf);
  }
  rig.glow.intensity = l(rig.glow.intensity, 4 + P.glow * 22, kf);
}

const POSE = { diam: poseIdle, jalan: poseWalk, raung: poseRoar, ekor: poseTailSwipe, terbang: poseFly, terjang: poseStrike };
window.NagaSS = {
  buat: function (elemen) {
    const rig = buildDragon(elemen);
    return {
      akar: rig.dragon, warna: rig.pal,
      gerak: function (nama, t, dt) { (POSE[nama] || poseIdle)(t); applyPoseToRig(rig, dt); }
    };
  }
};
})();
