// Sets and props for the diorama kit. room() and yard() lay the ground; prop(kind) places one furnished object.
// Every prop is a group at floor level, facing +z; give it an id to make it pickable.
import { SKY_PROPS, skyBuilders } from './observatory.js';

export const PROP_KINDS = [...SKY_PROPS, 'table', 'desk', 'chair', 'stool', 'bench', 'counter', 'shelf', 'cabinet', 'crate', 'barrel', 'sack',
  'plant', 'tree', 'pine', 'bush', 'rock', 'fence', 'lamp', 'lantern', 'sign', 'rug', 'papers', 'cup', 'jar', 'oven', 'stove',
  'cart', 'bed', 'stall', 'well', 'house', 'flower', 'board', 'clock', 'bread', 'pot', 'anvil', 'mailbox', 'easel', 'books'];

export function addProps(kit, L) {
  const { THREE, scene, part, geo, box, C, lod } = kit;
  const live = [];

  function floorTexture(a, b, n = 8, line = 'rgba(160,110,60,.25)', planks = false) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 512;
    const g = cv.getContext('2d'); const s = 512 / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      g.fillStyle = planks ? ((i * 7 + j * 3) % 5 < 2 ? a : b) : (i + j) % 2 ? a : b;
      if (planks) g.fillRect(0, j * s + (i % 2) * 0, 512, s); else g.fillRect(i * s, j * s, s, s);
    }
    g.strokeStyle = line; g.lineWidth = 3;
    for (let i = 0; i <= n; i++) {
      g.beginPath(); g.moveTo(0, i * s); g.lineTo(512, i * s); g.stroke();
      if (!planks) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, 512); g.stroke(); }
      else for (let k = 0; k < 3; k++) { const x = ((i * 137 + k * 211) % 512); g.beginPath(); g.moveTo(x, i * s); g.lineTo(x, i * s + s); g.stroke(); }
    }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; return tex;
  }
  function floorPlane(w, d, tex, repeat) {
    tex.repeat.set(w / repeat, d / repeat);
    const mat = L.shading === 'toon' ? new THREE.MeshToonMaterial({ map: tex }) : new THREE.MeshStandardMaterial({ map: tex, roughness: L.roughness });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor); return floor;
  }

  /**
   * A cutaway room: floor, back and left walls with a trim band, windows with sun shafts and a hanging lamp.
   * Options: w, d, floor ('tiles' | 'planks'), wall, trim, windows (x positions on the back wall), lamp.
   */
  function room({ w = 16, d = 12, floor = 'tiles', wall = C.wall, trim = C.trim, windows = [-4.5, 4.5], lamp = true } = {}) {
    const back = -d / 2, left = -w / 2;
    const tex = floor === 'planks' ? floorTexture(C.woodLight, '#d99a5e', 10, 'rgba(110,60,30,.35)', true) : floorTexture(C.floorA, C.floorB);
    floorPlane(w + 8, d + 8, tex, 4).position.set(0.5, 0, 0);
    box(w + 4, 6.5, 0.4, wall, 0.5, 0, back - 0.2, { outline: 0, cast: false });
    box(0.4, 6.5, d + 4, wall, left - 0.2, 0, 0.5, { outline: 0, cast: false });
    box(w + 4, 1.6, 0.2, trim, 0.5, 0, back + 0.02, { outline: 0 });
    box(0.2, 1.6, d + 4, trim, left + 0.02, 0, 0.5, { outline: 0 });
    box(w + 4, 0.15, 0.3, C.woodDark, 0.5, 1.6, back + 0.05, { outline: 0 });
    box(0.3, 0.15, d + 4, C.woodDark, left + 0.05, 1.6, 0.5, { outline: 0 });
    for (const x of windows) {
      box(2.2, 3.0, 0.12, C.woodDark, x, 2.3, back + 0.1, { outline: L.outline ? 0.03 : 0 });
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 2.7), new THREE.MeshBasicMaterial({ color: C.glass })); glass.position.set(x, 3.8, back + 0.18); scene.add(glass);
      const cloud = new THREE.Mesh(new THREE.CircleGeometry(0.35, 20), new THREE.MeshBasicMaterial({ color: '#ffffff' })); cloud.position.set(x - 0.3, 4.4, back + 0.19); cloud.scale.x = 1.8; scene.add(cloud);
      box(0.08, 2.7, 0.06, C.woodDark, x, 2.45, back + 0.2, { outline: 0 });
      box(1.9, 0.08, 0.06, C.woodDark, x, 3.75, back + 0.2, { outline: 0 });
      const shaft = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 4.5), new THREE.MeshBasicMaterial({ color: '#fff6d8', transparent: true, opacity: 0.35 }));
      shaft.rotation.x = -Math.PI / 2; shaft.rotation.z = 0.35; shaft.position.set(x + 0.9, 0.012, back + 3.2); scene.add(shaft);
    }
    if (lamp) for (const x of windows.length ? [(windows[0] + windows.at(-1)) / 2] : [0]) {
      const cord = part(geo.cylinder(0.02, 0.02, 2.2, 6), C.ink, { outline: 0 }); cord.position.set(x, 5.4, back + 3); scene.add(cord);
      const shade = part(geo.cone(0.55, 0.45, 18, 1, true), C.accent); shade.position.set(x, 4.2, back + 3); scene.add(shade);
      const bulb = new THREE.Mesh(geo.sphere(0.16, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff3c0' })); bulb.position.set(x, 3.98, back + 3); scene.add(bulb);
    }
    kit.setStage({ kind: 'room', x0: left, x1: w / 2, z0: back, z1: d / 2 });
    return { back, left, w, d };
  }

  // Smooth value noise for terrain and scatter (deterministic, no textures).
  const hash = (x, z) => { const h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return h - Math.floor(h); };
  const noise = (x, z) => {
    const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
    const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const fbm = (x, z) => noise(x, z) * 0.6 + noise(x * 2.1, z * 2.1) * 0.28 + noise(x * 4.3, z * 4.3) * 0.12;
  let grassPlan = null;

  /**
   * An outdoor plot: a flat play area on rolling noise terrain, a winding path, swaying instanced grass,
   * and a soft horizon of hills. Options: w, d, path, grass (tufts per square unit; 0 turns it off).
   */
  function yard({ w = 22, d = 16, path = true, grass = 6 } = {}) {
    kit.setStage({ kind: 'yard', x0: -w / 2, x1: w / 2, z0: -d / 2, z1: d / 2 });
    kit.frame({ landscape: { cam: [0, 13, 19], look: [0, 0.4, -1.6], fov: 34 } }, false);
    const cv = document.createElement('canvas'); cv.width = cv.height = 512;
    const g = cv.getContext('2d');
    g.fillStyle = C.grass; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 900; i++) { const x = (i * 97) % 512, y = (i * 61 + (i >> 3) * 13) % 512; g.fillStyle = i % 3 ? C.grassDark : '#b7dc8a'; g.fillRect(x, y, 2, 5); }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    // Terrain: flat inside the stage (plus a margin), rising into noise hills beyond it.
    const W = w + 60, D = d + 50, ground = new THREE.PlaneGeometry(W, D, kit.software ? 48 : 120, kit.software ? 40 : 100);
    ground.rotateX(-Math.PI / 2);
    const pos = ground.attributes.position;
    const rise = (x, z) => { const ox = Math.max(0, Math.abs(x) - w / 2 - 3), oz = Math.max(0, -z - d / 2 - 4) + Math.max(0, z - d / 2 - 6) * 0.3;
      const k = Math.min(1, Math.hypot(ox, oz) / 12); return k * k * (3 - 2 * k); };
    const height = (x, z) => rise(x, z) * (fbm(x * 0.08, z * 0.08) * 3.2 - 0.4);
    // Low rolling ground: a gentle swell everywhere (cut back to flat where the stage is), plus macro colour drift.
    const tint = new Float32Array(pos.count * 3), light = new THREE.Color('#ffffff'), shade = new THREE.Color('#cfe0b0'), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i); pos.setY(i, height(x, z));
      c.copy(shade).lerp(light, Math.min(1, Math.max(0, fbm(x * 0.12 + 3, z * 0.12) * 1.6 - 0.3))); tint.set([c.r, c.g, c.b], i * 3);
    }
    ground.setAttribute('color', new THREE.BufferAttribute(tint, 3));
    ground.computeVertexNormals();
    const uv = ground.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * W / 6, uv.getY(i) * D / 6);
    const mat = L.shading === 'toon' ? new THREE.MeshToonMaterial({ map: tex, vertexColors: true }) : new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: L.roughness });
    const floor = new THREE.Mesh(ground, mat); floor.receiveShadow = true; scene.add(floor);
    let inPath = () => false;
    if (path) {
      const shape = new THREE.Shape(); shape.moveTo(-1, -d); shape.bezierCurveTo(-3, -2, 3, 1, 0.5, d); shape.lineTo(2.3, d); shape.bezierCurveTo(5, 1, -1, -2, 1, -d); shape.closePath();
      const pg = new THREE.ShapeGeometry(shape, 48), pp = pg.attributes.position;
      for (let i = 0; i < pp.count; i++) pp.setZ(i, height(pp.getX(i), -pp.getY(i)) + 0.015); // drape over the terrain
      pg.computeVertexNormals();
      const p = new THREE.Mesh(pg, kit.material(C.path)); p.rotation.x = -Math.PI / 2; p.receiveShadow = true; scene.add(p);
      // Edging stones along both borders of the path.
      const poly = shape.getPoints(24), rim = new THREE.Group();
      poly.forEach((q, i) => { if (i % 2 || Math.abs(q.y) > d / 2 + 1) return;
        const s = part(geo.sphere(0.13 + hash(i, 9) * 0.08, 7, 5), i % 4 ? C.stone : '#cfc8bb', { outline: 0, cast: false });
        s.scale.y = 0.55; s.position.set(q.x, height(q.x, -q.y) + 0.03, -q.y); rim.add(s); });
      scene.add(rim);
      inPath = (x, z) => { let inside = false; const y = -z;
        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
          const a = poly[i], b = poly[j];
          if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) inside = !inside;
        } return inside; };
    }
    for (let i = 0; i < 7; i++) {
      const hill = part(geo.sphere(6 + (i % 3) * 2, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), i % 2 ? C.grassDark : '#8fc47a', { outline: 0, cast: false });
      hill.position.set(-24 + i * 8, -1.2, -d / 2 - 20 - (i % 2) * 4); hill.scale.y = 0.45; scene.add(hill);
    }
    if (grass > 0) grassPlan = { w, d, density: grass * (kit.software ? 0.25 : 1), inPath, rise };
  }

  /** Scatters the grass tufts clear of the path and every registered prop's footprint (called by bake). */
  function finish() {
    if (!grassPlan) return;
    const { w, d, density, inPath, rise } = grassPlan; grassPlan = null;
    const blade = (h, lean, turn) => { const b = new THREE.PlaneGeometry(0.1, h, 1, 3); b.translate(0, h / 2, 0);
      const p = b.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / h; p.setX(i, p.getX(i) * (1 - y * 0.85) + lean * y * y); }
      b.rotateY(turn); return b; };
    const parts = [blade(0.26, 0.05, 0), blade(0.2, -0.04, 2.1), blade(0.23, 0.04, 4.2), blade(0.17, 0.06, 1.0), blade(0.19, -0.05, 5.3)];
    const tuft = new THREE.BufferGeometry();
    let n = 0; for (const b of parts) n += b.attributes.position.count;
    const position = new Float32Array(n * 3), normal = new Float32Array(n * 3), color = new Float32Array(n * 3), index = [];
    const base = new THREE.Color(C.grassDark), tip = new THREE.Color('#c4e48c');
    let v = 0;
    for (const b of parts) { const p = b.attributes.position;
      for (let i = 0; i < p.count; i++) { position.set([p.getX(i), p.getY(i), p.getZ(i)], (v + i) * 3); normal.set([0, 1, 0], (v + i) * 3);
        const c = base.clone().lerp(tip, Math.min(1, p.getY(i) / 0.3)); color.set([c.r, c.g, c.b], (v + i) * 3); }
      for (const x of b.index.array) index.push(x + v); v += p.count; }
    tuft.setAttribute('position', new THREE.BufferAttribute(position, 3)); tuft.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    tuft.setAttribute('color', new THREE.BufferAttribute(color, 3)); tuft.setIndex(index);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.6 });
    mat.onBeforeCompile = (sh) => { sh.uniforms.time = windTime;
      sh.vertexShader = 'uniform float time;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec2 ip = instanceMatrix[3].xz; float sway = sin(time * 1.6 + ip.x * 0.55 + ip.y * 0.35) + 0.4 * sin(time * 3.1 + ip.x * 1.7);
        transformed.x += sway * 0.07 * position.y * position.y * 8.0; transformed.z += cos(time * 1.2 + ip.x * 0.4) * 0.03 * position.y * 4.0;`); };
    const clear = kit.layoutItems.filter((i) => i.base || i.person).map((i) => (i.person ? new THREE.Box3().setFromObject(i.person.g) : i.base).clone().expandByScalar(0.2));
    const X = w + 16, Z = d + 14, count = Math.round(X * Z * density), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), pt = new THREE.Vector3();
    const mesh = new THREE.InstancedMesh(tuft, mat, count); let k = 0;
    for (let i = 0; i < count; i++) {
      const x = (hash(i, 0.31) - 0.5) * X, z = (hash(i, 0.77) - 0.5) * Z - 2;
      if (rise(x, z) > 0.05 || inPath(x, z) || inPath(x + 0.3, z) || inPath(x - 0.3, z)) continue;
      pt.set(x, 0, z); if (clear.some((b) => pt.x > b.min.x && pt.x < b.max.x && pt.z > b.min.z && pt.z < b.max.z)) continue;
      if (fbm(x * 0.3, z * 0.3) < 0.47) continue; // patchy clumps, not a carpet
      const s = 0.55 + hash(i, 5.5) * 0.6; e.set(0, hash(i, 2.2) * 6.28, 0); q.setFromEuler(e); sc.set(s, s * (0.8 + hash(i, 3.3) * 0.6), s);
      m.compose(pt, q, sc); mesh.setMatrixAt(k++, m);
    }
    mesh.count = k; mesh.instanceMatrix.needsUpdate = true; mesh.receiveShadow = true; mesh.userData.live = true; mesh.frustumCulled = false;
    scene.add(mesh);
  }
  const windTime = { value: 0 };

  const leg4 = (g, w, d, h, color, inset = 0.2, t = 0.14) => { for (const dx of [-w / 2 + inset, w / 2 - inset]) for (const dz of [-d / 2 + inset, d / 2 - inset]) box(t, h, t, color, dx, 0, dz, { parent: g, outline: L.outline ? 0.02 : 0 }); };
  const leaves = (g, x, y, z, r, n = 5, colors = [C.leaf, C.leafLight]) => { for (let i = 0; i < n; i++) { const l = part(geo.sphere(r, 12, 10), colors[i % 2], { outline: L.outline ? 0.05 : 0 }); l.position.set(x + Math.sin(i * 1.3) * r * 0.7, y + (i % 3) * r * 0.75, z + Math.cos(i * 1.3) * r * 0.7); l.scale.y = 1.15; g.add(l); } };
  const coloursFor = (i) => [C.accent, '#2a8c86', C.accent2, C.navy, '#f08c7e', C.trim, C.paper][i % 7];

  const BUILD = {
    ...skyBuilders(kit, live),
    table(g, { w = 3, color = C.woodLight }) { box(w, 0.12, 1.3, color, 0, 1.05, 0, { parent: g }); leg4(g, w, 1.3, 1.05, C.woodDark); return 1.2; },
    desk(g, { color = C.wood }) { box(2.6, 0.12, 1.2, C.woodLight, 0, 1.05, 0, { parent: g }); box(0.8, 1.05, 1.1, color, -0.85, 0, 0, { parent: g }); box(0.12, 1.05, 1.1, color, 1.2, 0, 0, { parent: g });
      box(0.5, 0.08, 0.04, C.brass, -0.85, 0.7, 0.57, { parent: g, outline: 0 }); return 1.2; },
    chair(g, { color = C.wood }) { box(0.7, 0.1, 0.65, C.woodDark, 0, 0.6, 0, { parent: g }); box(0.7, 0.8, 0.1, color, 0, 0.7, -0.32, { parent: g }); leg4(g, 0.7, 0.65, 0.6, C.woodDark, 0.08, 0.08); return 1.5; },
    stool(g, { color = C.wood }) { const s = part(geo.cylinder(0.35, 0.35, 0.12, 16), color); s.position.y = 0.8; g.add(s); for (const a of [0, 2.1, 4.2]) { const l = part(geo.cylinder(0.04, 0.05, 0.8, 6), C.woodDark, { outline: 0 }); l.position.set(Math.sin(a) * 0.24, 0.4, Math.cos(a) * 0.24); g.add(l); } return 0.9; },
    bench(g, { w = 3 }) { box(w, 0.12, 0.7, C.woodDark, 0, 0.55, 0, { parent: g }); box(w, 0.7, 0.12, C.wood, 0, 0.6, -0.38, { parent: g }); for (const dx of [-w / 2 + 0.2, w / 2 - 0.2]) box(0.14, 0.55, 0.6, C.woodDark, dx, 0, 0, { parent: g }); return 1.3; },
    counter(g, { w = 4, color = C.wood, top = C.woodLight }) { box(w, 1.15, 1.0, color, 0, 0, 0, { parent: g }); box(w + 0.2, 0.14, 1.2, top, 0, 1.15, 0, { parent: g });
      for (let i = 0; i < Math.floor(w / 1.1); i++) box(0.7, 0.7, 0.04, C.woodDark, -w / 2 + 0.6 + i * 1.1, 0.2, 0.51, { parent: g, outline: 0 }); return 1.4; },
    shelf(g, { w = 2, h = 3.2, items = true }) {
      box(w, h, 0.1, C.woodDark, 0, 0, -0.28, { parent: g });
      for (const dx of [-w / 2, w / 2]) box(0.12, h, 0.62, C.wood, dx, 0, 0, { parent: g });
      for (const y of [0.05, 1.15, 2.15, h - 0.1]) box(w, 0.1, 0.6, C.wood, 0, y, 0, { parent: g, outline: 0 });
      if (items) for (let r = 0; r < 3; r++) { let cx = -w / 2 + 0.12; while (cx < w / 2 - 0.3) { const bw = 0.12 + ((cx * 13.7 + r * 3) % 1 + 1) % 1 * 0.12, bh = 0.5 + ((cx * 7.1 + r) % 1 + 1) % 1 * 0.3;
        const b = box(bw, bh, 0.42, coloursFor(Math.floor(((cx * 31 + r * 5) % 7 + 7) % 7)), cx + bw / 2, 0.15 + r * 1.0 + (r ? 0.05 : 0), 0.02, { parent: g, outline: L.outline ? 0.02 : 0, cast: false });
        if (((cx * 17 + r) % 1 + 1) % 1 > 0.85) b.rotation.z = 0.18; cx += bw + 0.02; } }
      return h; },
    cabinet(g, { color = C.trim }) { box(0.9, 2.2, 0.7, color, 0, 0, 0, { parent: g }); for (let r = 0; r < 3; r++) box(0.5, 0.08, 0.05, C.brass, 0, 0.5 + r * 0.6, 0.37, { parent: g, outline: 0 }); return 2.3; },
    crate(g, { color = '#c99a5b' }) { box(1, 1, 1, color, 0, 0, 0, { parent: g }); for (const y of [0.1, 0.85]) box(1.04, 0.1, 1.04, C.woodDark, 0, y, 0, { parent: g, outline: 0 }); const d = part(geo.box(0.1, 1.2, 1.04), C.woodDark, { outline: 0 }); d.rotation.z = 0.78; d.position.set(0, 0.5, 0.0); d.scale.set(1, 1, 1.0); g.add(d); return 1.1; },
    barrel(g, { color = '#b0743f' }) { const b = part(geo.cylinder(0.45, 0.45, 1.1, 16), color); b.position.y = 0.55; b.scale.set(1, 1, 1); g.add(b);
      for (const y of [0.25, 0.85]) { const h = part(geo.torus(0.46, 0.04, 6, 18), C.ink, { outline: 0 }); h.rotation.x = Math.PI / 2; h.position.y = y; g.add(h); } return 1.2; },
    sack(g, { color = '#d9c08f' }) { const s = part(geo.sphere(0.45, 14, 12), color); s.position.y = 0.4; s.scale.set(1, 0.95, 0.85); g.add(s); const t = part(geo.cone(0.2, 0.3, 10), color, { outline: 0 }); t.position.y = 0.88; g.add(t); return 1; },
    plant(g, { s = 1, pot = C.accent }) { const p = part(geo.cylinder(0.32 * s, 0.24 * s, 0.55 * s, 14), pot); p.position.y = 0.28 * s; g.add(p); leaves(g, 0, 0.75 * s, 0, 0.32 * s); return 1.6 * s; },
    tree(g, { s = 1 }) { const t = part(geo.cylinder(0.22 * s, 0.32 * s, 1.8 * s, 10), C.woodDark); t.position.y = 0.9 * s; g.add(t); leaves(g, 0, 2.1 * s, 0, 0.9 * s, 6); return 4 * s; },
    pine(g, { s = 1 }) { const t = part(geo.cylinder(0.16 * s, 0.22 * s, 0.9 * s, 8), C.woodDark); t.position.y = 0.45 * s; g.add(t);
      for (let i = 0; i < 3; i++) { const c = part(geo.cone((1.1 - i * 0.28) * s, 1.3 * s, 10), i % 2 ? C.leaf : '#3f8a4f'); c.position.y = (1.3 + i * 0.75) * s; g.add(c); } return 3.6 * s; },
    bush(g, { s = 1 }) { leaves(g, 0, 0.35 * s, 0, 0.45 * s, 4); return 1 * s; },
    flower(g, { color = C.accent }) { const st = part(geo.cylinder(0.03, 0.03, 0.5, 6), C.leaf, { outline: 0 }); st.position.y = 0.25; g.add(st);
      for (let i = 0; i < 5; i++) { const p = part(geo.sphere(0.09, 8, 6), color, { outline: 0 }); p.position.set(Math.cos(i * 1.26) * 0.1, 0.55, Math.sin(i * 1.26) * 0.1); g.add(p); }
      const c = part(geo.sphere(0.07, 8, 6), C.accent2, { outline: 0 }); c.position.y = 0.57; g.add(c); return 0.7; },
    rock(g, { s = 1 }) { const r = part(new THREE.DodecahedronGeometry(0.6 * s, 0), C.stone); r.position.y = 0.35 * s; r.scale.y = 0.7; r.rotation.y = 0.5; g.add(r); return 0.8 * s; },
    fence(g, { w = 4 }) { for (let x = -w / 2; x <= w / 2 + 0.01; x += 0.8) box(0.14, 1.0, 0.14, C.woodLight, x, 0, 0, { parent: g }); for (const y of [0.35, 0.75]) box(w, 0.1, 0.08, C.wood, 0, y, 0, { parent: g }); return 1.1; },
    lamp(g) { const st = part(geo.cylinder(0.05, 0.08, 2.4, 8), C.ink); st.position.y = 1.2; g.add(st); const sh = part(geo.cone(0.4, 0.4, 14, 1, true), C.accent2); sh.position.y = 2.5; g.add(sh);
      const glow = new THREE.Mesh(geo.sphere(0.14, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff3c0' })); glow.position.y = 2.32; g.add(glow); return 2.8; },
    lantern(g) { const post = part(geo.cylinder(0.06, 0.08, 2.2, 8), C.ink); post.position.y = 1.1; g.add(post);
      const l = part(geo.box(0.35, 0.45, 0.35), C.accent2); l.position.y = 2.4; g.add(l); const roof = part(geo.cone(0.32, 0.25, 4), C.ink, { outline: 0 }); roof.position.y = 2.75; roof.rotation.y = Math.PI / 4; g.add(roof); return 2.9; },
    sign(g, { color = C.accent2 }) { const p = part(geo.cylinder(0.06, 0.06, 1.6, 8), C.woodDark); p.position.y = 0.8; g.add(p); box(1.3, 0.6, 0.1, color, 0, 1.4, 0.05, { parent: g }); return 2.1; },
    rug(g, { w = 3, d = 2, color = C.accent }) { const r = new THREE.Mesh(new THREE.PlaneGeometry(w, d), kit.material(color)); r.rotation.x = -Math.PI / 2; r.position.y = 0.012; r.receiveShadow = true; g.add(r);
      const inner = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.4, d - 0.4), kit.material(C.accent2)); inner.rotation.x = -Math.PI / 2; inner.position.y = 0.014; g.add(inner);
      const core = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.6, d - 0.6), kit.material(color)); core.rotation.x = -Math.PI / 2; core.position.y = 0.016; g.add(core); return 0.1; },
    papers(g, { n = 3, y = 0 }) { for (let i = 0; i < n; i++) box(0.62, 0.08, 0.46, [C.paper, '#fff3c8', C.accent2][i % 3], (i % 2) * 0.04, y + i * 0.09, (i % 3) * 0.02, { parent: g, outline: L.outline ? 0.03 : 0 }); return y + n * 0.1; },
    books(g, { y = 0 }) { for (let i = 0; i < 3; i++) { const b = box(0.7 - i * 0.06, 0.16, 0.5, coloursFor(i + 1), 0, y + i * 0.17, 0, { parent: g, outline: L.outline ? 0.03 : 0 }); b.rotation.y = (i - 1) * 0.15; } return y + 0.5; },
    cup(g, { y = 0, color = '#cfeaf5' }) { const c = part(geo.cylinder(0.12, 0.1, 0.25, 12), color, { outline: L.outline ? 0.06 : 0 }); c.position.y = y + 0.125; g.add(c); return y + 0.3; },
    jar(g, { y = 0, color = C.accent2 }) { const j = part(geo.cylinder(0.18, 0.2, 0.4, 12), C.glass, { outline: L.outline ? 0.05 : 0 }); j.position.y = y + 0.2; g.add(j); const l = part(geo.cylinder(0.19, 0.19, 0.08, 12), color, { outline: 0 }); l.position.y = y + 0.44; g.add(l); return y + 0.5; },
    bread(g, { y = 0 }) { for (let i = 0; i < 3; i++) { const b = part(geo.capsule(0.13, 0.3, 4, 10), '#d99a4e', { outline: L.outline ? 0.05 : 0 }); b.rotation.z = Math.PI / 2; b.position.set(0, y + 0.14 + (i === 2 ? 0.2 : 0), (i % 2 - 0.5) * 0.3 * (i < 2 ? 1 : 0)); g.add(b); } return y + 0.5; },
    pot(g, { y = 0, color = C.ink }) { const p = part(geo.cylinder(0.3, 0.26, 0.4, 14), color); p.position.y = y + 0.2; g.add(p); const h = part(geo.box(0.8, 0.05, 0.06), color, { outline: 0 }); h.position.y = y + 0.36; g.add(h); return y + 0.5; },
    oven(g) { box(1.8, 2.0, 1.2, '#c76a45', 0, 0, 0, { parent: g }); const dome = part(geo.sphere(0.9, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), '#c76a45'); dome.position.y = 2.0; dome.scale.z = 0.66; g.add(dome);
      const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.45, 18, 0, Math.PI), new THREE.MeshBasicMaterial({ color: '#ffb347' })); mouth.position.set(0, 0.65, 0.61); g.add(mouth);
      const glow = new THREE.Mesh(new THREE.CircleGeometry(0.3, 14, 0, Math.PI), new THREE.MeshBasicMaterial({ color: '#fff0a0' })); glow.position.set(0, 0.65, 0.62); g.add(glow); mouth.userData.live = true; live.push({ kind: 'flicker', mesh: mouth }); return 2.9; },
    stove(g) { box(1.4, 1.1, 1.0, '#e6e1d6', 0, 0, 0, { parent: g }); for (const dx of [-0.35, 0.35]) { const b = part(geo.cylinder(0.25, 0.25, 0.05, 14), C.ink, { outline: 0 }); b.position.set(dx, 1.13, 0); g.add(b); } return 1.3; },
    cart(g, { color = C.accent }) { box(2, 0.7, 1.2, color, 0, 0.5, 0, { parent: g }); for (const dx of [-0.7, 0.7]) { const w = part(geo.cylinder(0.4, 0.4, 0.12, 14), C.woodDark); w.rotation.x = Math.PI / 2; w.position.set(dx, 0.4, 0.65); g.add(w); } return 1.3; },
    bed(g, { color = C.trim }) { box(1.6, 0.5, 2.6, C.woodDark, 0, 0, 0, { parent: g }); box(1.5, 0.25, 2.4, C.paper, 0, 0.5, 0, { parent: g }); box(1.52, 0.2, 1.6, color, 0, 0.62, 0.45, { parent: g }); box(0.9, 0.2, 0.5, '#ffffff', 0, 0.75, -0.9, { parent: g }); return 1.0; },
    stall(g, { color = C.accent, w = 3 }) { box(w, 1.1, 1.1, C.wood, 0, 0, 0, { parent: g }); for (const dx of [-w / 2 + 0.1, w / 2 - 0.1]) box(0.12, 2.6, 0.12, C.woodDark, dx, 0, -0.45, { parent: g });
      for (let i = 0; i < 6; i++) { const s = part(geo.box(w / 6 + 0.02, 0.08, 1.6), i % 2 ? color : '#fffdf6', { outline: 0 }); s.position.set(-w / 2 + w / 12 + i * w / 6, 2.7, 0.1); s.rotation.x = 0.28; g.add(s); } return 3; },
    well(g) { const r = part(geo.cylinder(0.85, 0.9, 0.9, 16, 1, true), C.stone); r.position.y = 0.45; g.add(r); for (const dx of [-0.8, 0.8]) box(0.12, 1.9, 0.12, C.woodDark, dx, 0.6, 0, { parent: g });
      const roof = part(geo.cone(1.25, 0.7, 4), C.accent); roof.position.y = 2.75; roof.rotation.y = Math.PI / 4; g.add(roof); return 3.1; },
    house(g, { color = C.wall, roof = C.accent, w = 3.4, d = 3 }) { box(w, 2.4, d, color, 0, 0, 0, { parent: g });
      const r = part(geo.cylinder(0.01, d * 0.78, 1.6, 4, 1), roof); r.rotation.y = Math.PI / 4; r.scale.set(w / d * 1.0, 1, 1); r.position.y = 3.2; g.add(r);
      box(0.8, 1.4, 0.08, C.woodDark, 0, 0, d / 2 + 0.02, { parent: g }); for (const dx of [-w / 3, w / 3]) box(0.6, 0.6, 0.06, C.glass, dx, 1.2, d / 2 + 0.02, { parent: g, outline: L.outline ? 0.03 : 0 }); return 4; },
    board(g, { color = '#2f4a3a' }) { box(2.4, 1.5, 0.1, C.woodDark, 0, 1.2, 0, { parent: g }); box(2.2, 1.3, 0.04, color, 0, 1.3, 0.06, { parent: g, outline: 0 }); for (const dx of [-1, 1]) box(0.1, 1.2, 0.1, C.woodDark, dx, 0, 0, { parent: g }); return 2.8; },
    clock(g) { const f = part(geo.cylinder(0.6, 0.6, 0.1, 30), C.paper, { outline: L.outline ? 0.08 : 0 }); f.rotation.x = Math.PI / 2; f.position.y = 0.6; g.add(f);
      const hand = part(geo.box(0.05, 0.45, 0.04), C.ink, { outline: 0 }); hand.position.set(0, 0.6, 0.07); hand.geometry = hand.geometry.clone().translate(0, 0.2, 0); g.add(hand); hand.userData.live = true; live.push({ kind: 'spin', mesh: hand }); return 1.2; },
    anvil(g) { box(0.5, 0.5, 0.4, C.ink, 0, 0, 0, { parent: g }); box(1.1, 0.3, 0.45, '#4a4f5a', 0, 0.5, 0, { parent: g }); return 0.9; },
    mailbox(g) { const p = part(geo.cylinder(0.06, 0.06, 1, 8), C.woodDark); p.position.y = 0.5; g.add(p); box(0.5, 0.4, 0.7, C.accent, 0, 1, 0, { parent: g }); return 1.5; },
    easel(g) { for (const dx of [-0.4, 0.4]) { const l = part(geo.box(0.08, 2.0, 0.08), C.woodLight, { outline: 0 }); l.position.set(dx, 1, 0); l.rotation.z = dx * -0.15; g.add(l); }
      box(1.2, 0.9, 0.05, C.paper, 0, 1.1, 0.08, { parent: g }); box(0.9, 0.5, 0.02, C.trim, 0, 1.3, 0.11, { parent: g, outline: 0 }); return 2.1; },
  };

  /**
   * Places a prop. Give a slot (see layout.js SLOTS: 'back-wall', 'floor', 'on:counter', 'beside:oven'...) and the kit
   * finds a free spot and facing; or give x, z (and ry) by hand. Other options: y (lift, e.g. a wall clock), scale,
   * id (makes it pickable and a slot target), on (a prop id to rest on), and the kind's own options (color, w, n...).
   * Returns the prop's group; group.userData.height is its top.
   */
  function prop(kind, { slot, x = 0, y: lift = 0, z = 0, ry, scale = 1, id, on, ...opts } = {}) {
    const g = new THREE.Group();
    const build = BUILD[kind];
    if (!build) throw new Error(`unknown prop "${kind}"; one of ${PROP_KINDS.join(', ')}`);
    let y = lift;
    if (on) { const base = typeof on === 'string' ? kit.pickables?.get?.(on) : on; y += base?.userData.height ?? 0; }
    const top = build(g, opts) * scale;
    g.scale.setScalar(scale);
    if (slot) { const s = kit.spot(slot, g, { ry }); x = s.x; z = s.z; y += s.y; ry = s.ry; }
    g.userData.height = top + y;
    g.position.set(x, y, z); g.rotation.y = ry ?? 0;
    scene.add(g);
    if (id) { kit.pickable(id, g); g.userData.ring = Math.max(0.7, Math.min(2.2, (opts.w ?? 1.4) * 0.5)) * scale; }
    g.updateMatrixWorld(true);
    const stackedOn = slot?.startsWith('on:') ? slot.slice(3) : on ? String(on) : lift > 0.5 ? 'wall' : null;
    kit.register({ id, kind, obj: g, flat: kind === 'rug', stacked: stackedOn,
      seat: ['chair', 'stool', 'bench'].includes(kind) });
    return g;
  }

  return {
    room, yard, prop, finish, PROP_KINDS,
    animate(t, dt, reduced) {
      windTime.value = reduced ? 0 : t;
      for (const l of live) {
        if (l.kind === 'flicker') l.mesh.material.color.setHSL(0.09, 1, reduced ? 0.62 : 0.6 + Math.sin(t * 13) * 0.04);
        if (l.kind === 'orbit') l.mesh.rotation.y = l.phase + (reduced ? 0 : t * l.speed);
        if (l.kind === 'spin') l.mesh.rotation.z = reduced ? -1 : -t * 0.5;
      }
    },
  };
}
