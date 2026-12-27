// Green Wave, MIT. Source sections are marked with their original line numbers.
export function createTown({THREE, seed=20261202, palette={}, flow=1, cycle=60, share=55, offsets=[0,16,16], warmup=12}={}) {
  const scene=new THREE.Group(), GW={L:8,forecast:()=>[0,0,0,0]};
  const view={simT:0,jam:0};
  const s={period:4,junctions:[0,1,2].map(()=>({open:true}))};
  function configure({cycle=s.cycle,share=s.junctions[0].share,offsets=s.junctions.map(j=>j.offset),flow=s.flow}) {
    if(!Number.isFinite(cycle)||cycle<20||cycle>180||!Number.isFinite(share)||share<10||share>90||
      !Number.isFinite(flow)||flow<0||flow>2||!Array.isArray(offsets)||offsets.length!==3||!offsets.every(Number.isFinite))
      throw RangeError('cycle 20–180, share 10–90, flow 0–2, three offsets');
    s.cycle=cycle;s.flow=flow;
    s.junctions.forEach((j,k)=>Object.assign(j,{share,offset:offsets[k],flows:[1850,1400,710,580].map(x=>x*flow)}));
  }
  configure({cycle,share,offsets,flow});
  if(!Number.isFinite(warmup)||warmup<0||warmup>60)throw RangeError('warmup 0–60');
const JX = [-30, 0, 32];
const MAIN_HALF = 3.4;
const CROSS_HALF = 1.8;
const WALK_MAIN = 4.9;
const WALK_CROSS = 3.3;
const STOP = 0.6;
const ALPHA = 0.4;        // toy cars per real vehicle
const TAU = 6;            // simulated seconds per real second on the street
const VMAX = 11;
const CAR_LEN = 1.5;
const MIN_GAP = 0.55;
const HEADWAY = 0.62;
const X_MIN = -58, X_MAX = 60, Z_MAX = 34;

const PALETTE = {
  sky: 0xf4dcbc, haze: 0xf1d6b4, grass: 0x8fbf6a, grassDark: 0x79a85a, road: 0x6f6a72, roadDark: 0x625d66,
  walk: 0xe9dcc3, curb: 0xd8c7a7, line: 0xf6ecd2, zebra: 0xf3ead6,
  brick: 0xc8664a, brickDark: 0xa9533d, cream: 0xf3e3c3, peach: 0xf0b48a, teal: 0x2f8f8a, mustard: 0xe9b53b,
  roofRed: 0xd2573e, roofTeal: 0x3d8f88, roofSlate: 0x5d6f86, wood: 0xa8754a, leaf: 0x5aa35a, leafLight: 0x7cc06a,
  trunk: 0x8a5a3a, glass: 0x3e5c72, pole: 0x4a4e58, signalBox: 0x343a44,
  red: 0xff4a36, amber: 0xffb02e, green: 0x3fe07a,
};
const CAR_COLORS = [0xe0573f, 0xf3e3c3, 0x2f8f8a, 0xe9b53b, 0x6aa7c9, 0xf08a6c, 0x8cc9a3, 0x3b4f7a, 0xd94f6a, 0xf6f0e2];

// ---------- deterministic decoration RNG (not the game seed) ----------
let viewRand = decoRng(1);
const R = () => viewRand();
function decoRng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// ---------- voxel batches ----------
class Voxels {
  constructor(capacity, { shadows = true, emissive = false } = {}) {
    this.geo = new THREE.BoxGeometry(1, 1, 1);
    this.mat = emissive ? new THREE.MeshBasicMaterial({ toneMapped: false }) : new THREE.MeshLambertMaterial();
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, capacity);
    this.mesh.castShadow = shadows;
    this.mesh.receiveShadow = true;
    this.mesh.count = 0;
    this.m = new THREE.Matrix4();
    this.c = new THREE.Color();
  }
  add(x, y, z, sx, sy, sz, color) {
    const i = this.mesh.count++;
    this.m.makeScale(sx, sy, sz).setPosition(x, y + sy / 2, z);
    this.mesh.setMatrixAt(i, this.m);
    this.mesh.setColorAt(i, this.c.set(color));
    return i;
  }
  done() { this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; }
}
  Object.assign(PALETTE,palette);
  viewRand=decoRng(seed*97+13);
function makeLanes() {
  const lanes = [];
  const mainLane = (dir, z, li) => ({ kind: 'main', dir, approach: dir === 1 ? 0 : 1, li, lanes: 2,
    pos: (u) => [dir * u, z], heading: dir === 1 ? 0 : Math.PI, start: dir === 1 ? X_MIN : -X_MAX, end: dir === 1 ? X_MAX : -X_MIN,
    stops: JX.map((x, k) => ({ k, u: dir === 1 ? x - CROSS_HALF - STOP : -(x + CROSS_HALF + STOP) })).sort((a, b) => a.u - b.u),
    cars: [], spawnAcc: R() });
  lanes.push(mainLane(1, 0.85, 0), mainLane(1, 2.55, 1), mainLane(-1, -0.85, 0), mainLane(-1, -2.55, 1));
  JX.forEach((x, k) => {
    lanes.push({ kind: 'cross', k, dir: -1, approach: 2, li: 0, lanes: 1, pos: (u) => [x + 0.9, -u], heading: Math.PI / 2,
      start: -Z_MAX, end: Z_MAX, stops: [{ k, u: -(MAIN_HALF + STOP) }], cars: [], spawnAcc: R() });
    lanes.push({ kind: 'cross', k, dir: 1, approach: 3, li: 0, lanes: 1, pos: (u) => [x - 0.9, u], heading: -Math.PI / 2,
      start: -Z_MAX, end: Z_MAX, stops: [{ k, u: -(MAIN_HALF + STOP) }], cars: [], spawnAcc: R() });
  });
  return lanes;
}

// Signal aspect for approach group ('main' or 'cross') at junction k, at visual time t (simulated seconds).
function aspect(s, k, group, t) {
  const J = s.junctions[k];
  if (!J.open) return group === 'main' ? 'green' : 'red';
  const C = s.cycle;
  const gA = (C - GW.L) * J.share / 100;
  const gB = (C - GW.L) * (1 - J.share / 100);
  let O = 0;
  for (let i = 1; i <= k; i++) O += s.junctions[i].open ? s.junctions[i].offset : 0;
  const tk = (((t - O) % C) + C) % C;
  if (group === 'main') return tk < gA ? 'green' : tk < gA + 3 ? 'amber' : 'red';
  const b = tk - gA - 4;
  return b >= 0 && b < gB ? 'green' : b >= gB && b < gB + 3 ? 'amber' : 'red';
}
  // ---------- static town ----------
  const rand = decoRng(seed);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const vox = new Voxels(16000);
  const flat = new Voxels(4000, { shadows: false });
  scene.add(vox.mesh, flat.mesh);
  // board and ground
  flat.add(0, -1.2, 0, 320, 1, 240, PALETTE.grassDark);
  flat.add(1, -0.2, 0, X_MAX - X_MIN + 14, 0.2, Z_MAX * 2 + 14, PALETTE.grass);
  // Main street, sidewalks, lane marks
  flat.add(1, 0, 0, X_MAX - X_MIN + 14, 0.06, MAIN_HALF * 2, PALETTE.road);
  for (const s of [-1, 1]) {
    flat.add(1, 0, s * (MAIN_HALF + 0.75), X_MAX - X_MIN + 14, 0.16, 1.5, PALETTE.walk);
    flat.add(1, 0, s * (MAIN_HALF + 0.05), X_MAX - X_MIN + 14, 0.18, 0.1, PALETTE.curb);
  }
  JX.forEach((x) => {
    flat.add(x, 0.01, 0, CROSS_HALF * 2, 0.06, Z_MAX * 2 + 14, PALETTE.road);
    for (const s of [-1, 1]) flat.add(x + s * (CROSS_HALF + 0.75), 0, 0, 1.5, 0.16, Z_MAX * 2 + 14, PALETTE.walk);
  });
  // re-pave the junction boxes over the sidewalks
  JX.forEach((x) => flat.add(x, 0.02, 0, CROSS_HALF * 2 + 3, 0.18, MAIN_HALF * 2, PALETTE.roadDark));
  for (let x = X_MIN - 6; x < X_MAX + 6; x += 2.4) {
    if (JX.some((j) => Math.abs(x - j) < CROSS_HALF + 4.2)) continue;
    flat.add(x, 0.07, 0, 1.3, 0.02, 0.16, PALETTE.line);
    flat.add(x, 0.07, 1.7, 0.9, 0.02, 0.1, PALETTE.line);
    flat.add(x, 0.07, -1.7, 0.9, 0.02, 0.1, PALETTE.line);
  }
  JX.forEach((x) => {
    for (let z = -Z_MAX - 6; z < Z_MAX + 6; z += 2.4) if (Math.abs(z) > MAIN_HALF + 4.2) flat.add(x, 0.08, z, 0.14, 0.02, 1.2, PALETTE.line);
    // zebra crossings and stop bars
    for (let i = -3; i <= 3; i++) {
      flat.add(x - CROSS_HALF - 1.3, 0.08, i * 0.95, 1.2, 0.02, 0.5, PALETTE.zebra);
      flat.add(x + CROSS_HALF + 1.3, 0.08, i * 0.95, 1.2, 0.02, 0.5, PALETTE.zebra);
    }
    for (let i = -1; i <= 1; i++) {
      flat.add(x + i * 1.1, 0.08, MAIN_HALF + 1.3, 0.55, 0.02, 1.2, PALETTE.zebra);
      flat.add(x + i * 1.1, 0.08, -MAIN_HALF - 1.3, 0.55, 0.02, 1.2, PALETTE.zebra);
    }
  });

  // buildings in the eight blocks
  const xs = [[X_MIN - 10, JX[0] - WALK_CROSS], [JX[0] + WALK_CROSS, JX[1] - WALK_CROSS], [JX[1] + WALK_CROSS, JX[2] - WALK_CROSS], [JX[2] + WALK_CROSS, X_MAX + 10]];
  const zs = [[-Z_MAX - 10, -WALK_MAIN], [WALK_MAIN, Z_MAX + 10]];
  const reserved = [];
  const reserve = (x0, x1, z0, z1) => reserved.push([x0, x1, z0, z1]);
  const free = (x0, x1, z0, z1) => !reserved.some(([a, b, c, d]) => x0 < b && x1 > a && z0 < d && z1 > c);
  // landmarks
  const tower = { x: JX[0] + 9, z: -12 };
  reserve(JX[0] + 3.4, JX[0] + 17, -22, -5);
  reserve(JX[1] + 4, JX[1] + 24, -22, -5);   // school
  reserve(JX[2] + 4, JX[2] + 22, -24, -5);   // station
  reserve(JX[0] - 9, JX[0] - 3.3, -10, -5);   // coffee plaza
  reserve(JX[0] + 3.3, JX[0] + 9, 5, 10);      // controller corner

  function house(x, z, w, d, h, front) {
    const wall = pick([PALETTE.cream, PALETTE.peach, 0xf6d7a7, 0xe9c9a4, 0xd9e3d0, 0xf2c6b8]);
    const roof = pick([PALETTE.roofRed, PALETTE.roofTeal, PALETTE.roofSlate, 0xc77a3a]);
    vox.add(x, 0, z, w, h, d, wall);
    vox.add(x, 0, z, w + 0.1, 0.5, d + 0.1, PALETTE.brickDark);
    // stepped voxel roof along x
    const steps = Math.max(2, Math.floor(d / 1.1));
    for (let i = 0; i < steps; i++) {
      const dd = d + 0.4 - i * (d / steps) * 1.0;
      if (dd <= 0.3) break;
      vox.add(x, h + i * 0.45, z, w + 0.4, 0.45, dd, roof);
    }
    // windows on the street face
    const fz = z + front * (d / 2 + 0.03);
    for (let wx = -w / 2 + 0.9; wx <= w / 2 - 0.6; wx += 1.3) {
      for (let wy = 1.2; wy < h - 0.6; wy += 1.5) vox.add(x + wx, wy, fz, 0.7, 0.8, 0.08, PALETTE.glass);
    }
    vox.add(x + (rand() - 0.5) * (w - 1.6), 0, fz + front * 0.02, 0.8, 1.3, 0.1, PALETTE.wood);
  }
  function shop(x, z, w, d, h, front) {
    const wall = pick([PALETTE.brick, 0xb8705a, PALETTE.cream, 0xe2b27a]);
    const awn = pick([PALETTE.teal, PALETTE.mustard, PALETTE.roofRed, 0x6aa7c9]);
    vox.add(x, 0, z, w, h, d, wall);
    vox.add(x, h, z, w + 0.2, 0.35, d + 0.2, PALETTE.brickDark);
    const fz = z + front * (d / 2 + 0.03);
    vox.add(x, 0.3, fz, w - 0.8, 1.5, 0.08, PALETTE.glass);
    for (let i = 0; i < Math.floor(w / 0.9); i++) {
      vox.add(x - w / 2 + 0.45 + i * 0.9, 2.0, fz + front * 0.45, 0.9, 0.3, 0.9, i % 2 ? awn : PALETTE.cream);
    }
    for (let wx = -w / 2 + 0.9; wx <= w / 2 - 0.6; wx += 1.4) {
      for (let wy = 3.0; wy < h - 0.6; wy += 1.5) vox.add(x + wx, wy, fz, 0.7, 0.8, 0.08, PALETTE.glass);
    }
  }
  function tree(x, z, s = 1) {
    vox.add(x, 0, z, 0.35 * s, 1.3 * s, 0.35 * s, PALETTE.trunk);
    vox.add(x, 1.1 * s, z, 1.7 * s, 1.3 * s, 1.7 * s, rand() < 0.5 ? PALETTE.leaf : PALETTE.leafLight);
    vox.add(x, 2.3 * s, z, 1.1 * s, 0.7 * s, 1.1 * s, PALETTE.leafLight);
  }
  // street-front rows
  for (const [x0, x1] of xs) for (const [z0, z1] of zs) {
    const front = z0 < 0 ? 1 : -1;
    const zFront = front === 1 ? z1 - 0.4 : z0 + 0.4;
    for (let row = 0; row < 3; row++) {
      let x = x0 + 0.5;
      while (x < x1 - 2) {
        const w = 3 + Math.floor(rand() * 3) * 1.2;
        const d = 3.6 + rand() * 1.6;
        const zc = zFront - front * (d / 2 + row * 7.5);
        if (x + w > x1 - 0.4) break;
        if (free(x, x + w, zc - d / 2, zc + d / 2) && Math.abs(zc) < Z_MAX + 6) {
          const h = row === 0 ? 3.2 + rand() * 3.4 : 2.6 + rand() * 2.2;
          (row === 0 && rand() < 0.55 ? shop : house)(x + w / 2, zc, w, d, h, front);
          reserve(x, x + w, zc - d / 2, zc + d / 2);
        }
        x += w + 0.4 + rand() * 1.2;
      }
    }
    for (let i = 0; i < 16; i++) {
      const tx = x0 + rand() * (x1 - x0), tz = z0 + rand() * (z1 - z0);
      if (free(tx - 1, tx + 1, tz - 1, tz + 1) && Math.abs(tz) > WALK_MAIN + 1) { tree(tx, tz, 0.8 + rand() * 0.5); reserve(tx - 1, tx + 1, tz - 1, tz + 1); }
    }
  }
  // street trees and lamps on Main sidewalks
  for (let x = X_MIN; x < X_MAX; x += 6.5) {
    if (JX.some((j) => Math.abs(x - j) < 6)) continue;
    for (const s of [-1, 1]) {
      if (((x / 6.5) | 0) % 2) tree(x, s * (MAIN_HALF + 0.9), 0.7);
      else { vox.add(x, 0, s * (MAIN_HALF + 0.9), 0.14, 2.6, 0.14, PALETTE.pole); vox.add(x, 2.6, s * (MAIN_HALF + 0.75), 0.4, 0.2, 0.5, PALETTE.cream); }
    }
  }
  // city hall + clock tower (the master cycle clock)
  vox.add(JX[0] + 10, 0, -14, 12, 4.4, 9, PALETTE.cream);
  vox.add(JX[0] + 10, 4.4, -14, 12.6, 0.5, 9.6, PALETTE.brickDark);
  for (let i = 0; i < 5; i++) vox.add(JX[0] + 5.5 + i * 2.2, 0, -9.4, 0.6, 4.2, 0.6, 0xf8eedb);
  vox.add(JX[0] + 10, 0, -9.3, 2.0, 2.4, 0.2, PALETTE.wood);
  vox.add(tower.x, 0, tower.z, 3.2, 10.5, 3.2, 0xe9cfa2);
  vox.add(tower.x, 10.5, tower.z, 3.6, 0.5, 3.6, PALETTE.brickDark);
  vox.add(tower.x, 11, tower.z, 2.6, 1.2, 2.6, 0xe9cfa2);
  for (let i = 0; i < 4; i++) vox.add(tower.x, 12.2 + i * 0.5, tower.z, 2.8 - i * 0.7, 0.5, 2.8 - i * 0.7, PALETTE.roofTeal);
  vox.add(tower.x, 8.2, tower.z + 1.62, 2.4, 2.4, 0.1, 0xfff6e2);
  // school (Elm)
  vox.add(JX[1] + 13, 0, -14, 16, 5, 8, PALETTE.brick);
  vox.add(JX[1] + 13, 5, -14, 16.6, 0.6, 8.6, PALETTE.cream);
  for (let i = 0; i < 6; i++) vox.add(JX[1] + 6.5 + i * 2.6, 1.6, -9.95, 1.3, 1.6, 0.1, PALETTE.glass);
  vox.add(JX[1] + 13, 5.6, -14, 3, 2, 3, PALETTE.brick); vox.add(JX[1] + 13, 7.6, -14, 3.4, 0.5, 3.4, PALETTE.roofRed);
  vox.add(JX[1] + 21, 0, -8.5, 0.15, 7, 0.15, PALETTE.pole); vox.add(JX[1] + 21.8, 5.8, -8.5, 1.5, 1, 0.08, PALETTE.roofRed);
  for (let i = 0; i < 9; i++) flat.add(JX[1] + 6 + i * 2, 0.02, -19.5, 1.8, 0.05, 3, i % 2 ? 0xd9b48c : 0xcfa77e);
  // station (Pine) and the rail line
  vox.add(JX[2] + 13, 0, -15, 14, 4.4, 7, 0xd9e3d0);
  for (let i = 0; i < 6; i++) vox.add(JX[2] + 13 + (i - 2.5) * 2.4, 4.4, -15, 2.4, 0.5 + (i % 2) * 0.4, 7.6, PALETTE.roofTeal);
  vox.add(JX[2] + 13, 4.8, -11.3, 3, 1.6, 0.3, 0xfff6e2);
  flat.add(12, 0.05, -24.5, X_MAX - X_MIN + 30, 0.12, 3, 0x9b8f86);
  for (let x = X_MIN - 8; x < X_MAX + 20; x += 1.4) flat.add(x, 0.18, -24.5, 0.35, 0.08, 2.6, PALETTE.wood);
  flat.add(12, 0.28, -25.3, X_MAX - X_MIN + 30, 0.1, 0.15, 0x8b8f98);
  flat.add(12, 0.28, -23.7, X_MAX - X_MIN + 30, 0.1, 0.15, 0x8b8f98);
  vox.add(JX[2] + 13, 0, -21.6, 16, 0.8, 2, PALETTE.curb);
  // coffee plaza
  vox.add(JX[0] - 6, 0, -7.4, 2.4, 1.1, 1.2, PALETTE.roofRed);
  vox.add(JX[0] - 6, 1.1, -7.4, 2.6, 0.2, 1.4, PALETTE.cream);
  vox.add(JX[0] - 6, 1.3, -7.4, 0.12, 1.2, 0.12, PALETTE.pole);
  for (let i = 0; i < 4; i++) vox.add(JX[0] - 6 + (i - 1.5) * 0.7, 2.4, -7.4, 0.7, 0.3, 1.8, i % 2 ? PALETTE.cream : PALETTE.roofRed);
  tree(JX[0] - 8, -6.4, 0.8);
  // controller cabinet
  vox.add(JX[0] + 5.2, 0, 6.6, 1.2, 1.6, 0.8, 0x7b8a6a);
  vox.add(JX[0] + 5.2, 1.6, 6.6, 1.3, 0.12, 0.9, 0x5e6b52);
  // taxi stand sign
  vox.add(JX[0] - 5.2, 0, 5.5, 0.12, 2.2, 0.12, PALETTE.pole); vox.add(JX[0] - 5.2, 2.2, 5.5, 0.9, 0.5, 0.1, PALETTE.mustard);
  vox.done(); flat.done();
  // ---------- signals ----------
  const signals = [];
  const lampGeo = new THREE.BoxGeometry(0.34, 0.34, 0.12);
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
  })();
  JX.forEach((x, k) => {
    // one head per approach, on the near-right corner, facing the approaching cars
    const heads = [
      { group: 'main', px: x - CROSS_HALF - 1.0, pz: MAIN_HALF + 0.9, rot: -Math.PI / 2 },  // EB
      { group: 'main', px: x + CROSS_HALF + 1.0, pz: -MAIN_HALF - 0.9, rot: Math.PI / 2 }, // WB
      { group: 'cross', px: x + CROSS_HALF + 0.9, pz: MAIN_HALF + 1.0, rot: 0 },          // NB
      { group: 'cross', px: x - CROSS_HALF - 0.9, pz: -MAIN_HALF - 1.0, rot: Math.PI },   // SB
    ];
    for (const h of heads) {
      const g = new THREE.Group();
      g.position.set(h.px, 0, h.pz);
      g.rotation.y = h.rot;
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.2, 0.18), new THREE.MeshLambertMaterial({ color: PALETTE.pole }));
      pole.position.y = 1.6; pole.castShadow = true; g.add(pole);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.2, 0.36), new THREE.MeshLambertMaterial({ color: PALETTE.signalBox }));
      box.position.set(0, 3.5, 0); box.castShadow = true; g.add(box);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.3), new THREE.MeshLambertMaterial({ color: PALETTE.signalBox }));
      const lamps = ['red', 'amber', 'green'].map((col, i) => {
        const m = new THREE.Mesh(lampGeo, new THREE.MeshBasicMaterial({ color: 0x2a2a30 }));
        m.position.set(0, 3.88 - i * 0.38, 0.2); g.add(m);
        const v2 = visor.clone(); v2.position.set(0, 4.06 - i * 0.38, 0.32); g.add(v2);
        return m;
      });
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.scale.set(2.2, 2.2, 1); g.add(glow);
      scene.add(g);
      signals.push({ k, group: h.group, lamps, glow, g });
    }
  });
  // ---------- cars (instanced parts) ----------
  const MAXCARS = 220;
  const partDefs = [
    { name: 'body', size: [1, 1, 1], color: 'body' },
    { name: 'cabin', size: [1, 1, 1], color: 'cabin' },
    { name: 'glass', size: [1, 1, 1], color: 0x35506a },
    { name: 'wheel', size: [1, 1, 1], color: 0x2e2b30 },
    { name: 'light', size: [1, 1, 1], color: 0xfff1c8 },
    { name: 'brake', size: [1, 1, 1], color: 0xff4a36 },
  ];
  const carParts = {};
  for (const p of partDefs) {
    const mat = p.name === 'brake' || p.name === 'light' ? new THREE.MeshBasicMaterial({ color: p.color, toneMapped: false })
      : new THREE.MeshLambertMaterial({ color: typeof p.color === 'number' ? p.color : 0xffffff });
    const count = p.name === 'wheel' ? MAXCARS * 4 : ['light', 'brake', 'cabin'].includes(p.name) ? MAXCARS * 2 : MAXCARS;
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, count);
    mesh.castShadow = p.name === 'body' || p.name === 'cabin';
    mesh.receiveShadow = p.name === 'body';
    mesh.count = 0;
    mesh.frustumCulled = false;
    scene.add(mesh);
    carParts[p.name] = mesh;
  }
  const local = (x, y, z, sx, sy, sz) => new THREE.Matrix4().makeScale(sx, sy, sz).setPosition(x, y, z);
  const SHAPES = {
    car: { len: 1.5, body: local(0, 0.42, 0, 1.5, 0.48, 0.86), cabin: local(-0.12, 0.86, 0, 0.82, 0.42, 0.76), glass: local(-0.1, 0.88, 0, 0.86, 0.26, 0.8),
      wheels: [[0.48, 0.42], [-0.48, 0.42], [0.48, -0.42], [-0.48, -0.42]].map(([a, b]) => local(a, 0.2, b, 0.36, 0.36, 0.16)),
      lights: [local(0.76, 0.5, 0.28, 0.06, 0.12, 0.18), local(0.76, 0.5, -0.28, 0.06, 0.12, 0.18)],
      brakes: [local(-0.76, 0.5, 0.3, 0.06, 0.12, 0.16), local(-0.76, 0.5, -0.3, 0.06, 0.12, 0.16)] },
    bus: { len: 3.1, body: local(0, 0.75, 0, 3.1, 1.1, 0.96), cabin: local(0, 1.36, 0, 3.0, 0.14, 0.9), glass: local(0.05, 1.0, 0, 2.9, 0.34, 1.0),
      wheels: [[1.0, 0.47], [-1.0, 0.47], [1.0, -0.47], [-1.0, -0.47]].map(([a, b]) => local(a, 0.22, b, 0.42, 0.42, 0.14)),
      lights: [local(1.56, 0.5, 0.3, 0.06, 0.14, 0.2), local(1.56, 0.5, -0.3, 0.06, 0.14, 0.2)],
      brakes: [local(-1.56, 0.5, 0.32, 0.06, 0.14, 0.18), local(-1.56, 0.5, -0.32, 0.06, 0.14, 0.18)] },
    taxi: null,
  };
  SHAPES.taxi = { ...SHAPES.car, cabin: local(-0.12, 0.86, 0, 0.82, 0.42, 0.76), sign: local(-0.12, 1.14, 0, 0.36, 0.16, 0.5) };
  const lanes = makeLanes();
  let carSerial = 0;
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpC = new THREE.Color(), yAxis = new THREE.Vector3(0, 1, 0), tmpV = new THREE.Vector3(1, 1, 1);
  const tmpP = new THREE.Vector3();

  function newCar(lane, u, school) {
    const r = R();
    const kind = school && r < 0.22 ? 'bus' : r < 0.12 ? 'taxi' : r < 0.04 ? 'bus' : 'car';
    const color = kind === 'bus' ? 0xf2b630 : kind === 'taxi' ? 0xe9b53b : CAR_COLORS[(carSerial * 7 + Math.floor(r * 50)) % CAR_COLORS.length];
    return { id: ++carSerial, kind, len: SHAPES[kind].len, u, v: VMAX * 0.8, color, cabin: kind === 'bus' ? 0xf6f0e2 : 0xf6f0e2, honk: 0, braking: false };
  }
  function laneDemand(s, lane) {
    if (lane.kind === 'main') {
      const k = lane.dir === 1 ? 0 : s.junctions.map((j) => j.open).lastIndexOf(true);
      const f = s.junctions[k].flows[lane.approach] || GW.forecast(s, k, s.period)[lane.approach];
      return f / lane.lanes;
    }
    const J = s.junctions[lane.k];
    if (!J.open) return 0;
    return J.flows[lane.approach] || GW.forecast(s, lane.k, s.period)[lane.approach];
  }

  function stepTraffic(s, dt, simDt) {
    const school = s.period >= 3 && s.period <= 6;
    for (const lane of lanes) {
      // arrivals at the lane entry
      const rate = laneDemand(s, lane) / 3600 * simDt * ALPHA;
      lane.spawnAcc += rate * (0.6 + R() * 0.8);
      if (lane.spawnAcc >= 1) {
        const tail = lane.cars[lane.cars.length - 1];
        if ((!tail || tail.u - tail.len - lane.start > 2.2) && lane.cars.length < 40) {
          lane.cars.push(newCar(lane, lane.start, school && lane.kind === 'cross' && lane.k === 1));
          lane.spawnAcc -= 1;
        } else lane.spawnAcc = Math.min(lane.spawnAcc, 3);
      }
      // car following and signals
      for (let i = 0; i < lane.cars.length; i++) {
        const car = lane.cars[i];
        const lead = lane.cars[i - 1];
        let want = VMAX;
        if (lead) want = Math.min(want, Math.max(0, (lead.u - lead.len / 2 - (car.u + car.len / 2) - MIN_GAP) / HEADWAY));
        const stop = lane.stops.find((st) => st.u >= car.u + car.len / 2 - 0.05);
        car.braking = false;
        if (stop) {
          const group = lane.kind === 'main' ? 'main' : 'cross';
          const asp = aspect(s, stop.k, group, view.simT);
          const dist = stop.u - (car.u + car.len / 2);
          if (asp !== 'green' && !(asp === 'amber' && dist < car.v * 0.25)) {
            want = Math.min(want, Math.max(0, dist * 2.4));
            if (dist < 0.08) want = 0;
            car.braking = dist < 6;
          }
        }
        car.v = want < car.v ? want : Math.min(want, car.v + 16 * dt);
        car.u += car.v * dt;
        if (car.v < 0.3 && car.honk <= 0 && R() < 0.0008 * (1 + view.jam * 30)) car.honk = 1.2;
        car.honk -= dt;
      }
      while (lane.cars.length && lane.cars[0].u > lane.end) lane.cars.shift();
    }
  }
  function drawCars() {
    const counts = { body: 0, cabin: 0, glass: 0, wheel: 0, light: 0, brake: 0 };
    const put = (name, m, color) => {
      const mesh = carParts[name];
      const i = counts[name]++;
      if (i >= mesh.instanceMatrix.count) return;
      mesh.setMatrixAt(i, m);
      if (color !== undefined) mesh.setColorAt(i, tmpC.set(color));
    };
    let n = 0;
    for (const lane of lanes) for (const car of lane.cars) {
      if (n++ >= MAXCARS) break;
      const [x, z] = lane.pos(car.u);
      tmpQ.setFromAxisAngle(yAxis, lane.heading);
      const base = tmpM.compose(tmpP.set(x, car.honk > 0 ? Math.abs(Math.sin(car.honk * 25)) * 0.12 : 0, z), tmpQ, tmpV);
      const S = SHAPES[car.kind];
      const w = new THREE.Matrix4();
      put('body', w.multiplyMatrices(base, S.body), car.color);
      put('cabin', w.multiplyMatrices(base, S.sign ? S.sign : S.cabin), S.sign ? 0xf6f0e2 : car.kind === 'bus' ? 0xf6f0e2 : car.color);
      if (S.sign) put('cabin', w.multiplyMatrices(base, S.cabin), car.color);
      put('glass', w.multiplyMatrices(base, S.glass));
      for (const wm of S.wheels) put('wheel', w.multiplyMatrices(base, wm));
      for (const lm of S.lights) put('light', w.multiplyMatrices(base, lm));
      if (car.braking || car.v < 0.5) for (const bm of S.brakes) put('brake', w.multiplyMatrices(base, bm));
    }
    for (const [name, mesh] of Object.entries(carParts)) {
      mesh.count = Math.min(counts[name], mesh.instanceMatrix.count);
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
  let dead=false;
  function update(seconds){
    if(dead || !Number.isFinite(seconds)||seconds<0||seconds>60)throw RangeError('disposed or invalid seconds');
    const steps=Math.ceil(seconds*60);
    for(let i=0;i<steps;i++){
      const dt=seconds/steps;
      view.simT+=dt*TAU;
      stepTraffic(s,dt,dt*TAU);
    }
      drawCars();

      // signals
      for (const sig of signals) {
        const asp = aspect(s, sig.k, sig.group, view.simT);
        const cols = { red: PALETTE.red, amber: PALETTE.amber, green: PALETTE.green };
        sig.lamps.forEach((m, i) => m.material.color.set(['red', 'amber', 'green'][i] === asp ? cols[asp] : 0x3a3a40));
        sig.glow.position.set(0, asp === 'red' ? 3.88 : asp === 'amber' ? 3.5 : 3.12, 0.4);
        sig.glow.material.color.set(cols[asp]);
        sig.glow.material.opacity = s.junctions[sig.k].open ? 0.9 : 0.25;
      }
  }
  function snapshot(){
    return {time:view.simT,lights:JX.map((x,i)=>aspect(s,i,'main',view.simT)),
      blocks:vox.mesh.count+flat.mesh.count,vehicles:lanes.flatMap(lane=>lane.cars.map(c=>{
        const [x,z]=lane.pos(c.u);
        return {id:c.id,kind:c.kind,x,z,speed:c.v,braking:c.braking,heading:lane.heading};
      }))};
  }
  function dispose(){
    if(dead)return;
    dead=true;
    scene.removeFromParent();
    const owned=new Set([glowTex]);
    scene.traverse(o=>{
      if(o.isInstancedMesh)owned.add(o);
      if(o.geometry&&!o.isSprite)owned.add(o.geometry);
      if(o.material)owned.add(o.material);
    });
    for(const resource of owned)resource.dispose();
    scene.clear();
  }
  update(warmup);
  return {object:scene,configure,update,snapshot,dispose};
}
