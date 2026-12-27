export function create({THREE,scene:host,camera,renderer:hostRenderer}){
 const stageRoot=new THREE.Group(),saved=camera.clone(),background=host.background;
 const {enabled,type,autoUpdate,needsUpdate}=hostRenderer.shadowMap,space=hostRenderer.outputColorSpace;
 const gl=hostRenderer.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info');
 const lowDetail=/swiftshader|llvmpipe|software/i.test(debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):'');
 function capture(lens){camera.copy(lens);camera.updateMatrixWorld()}
 function release(root){const geometries=new Set(),materials=new Set(),textures=new Set();root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});root.removeFromParent();for(const x of textures)x.dispose();for(const x of geometries)x.dispose();for(const x of materials)x.dispose();root.clear();}
 const W = 1440;
const H = 900;
function createCourt(stage) {
  // Software rasterisers (SwiftShader, llvmpipe) draw every pixel on the CPU: they get the same full-resolution
  // frame without multisampling or cast shadows, so the courtroom stays interactive.
  const software = lowDetail;
  // ...and rounder parts drawn with half the segments, which halves the triangles it has to transform.
  const lod = (segments) => software ? Math.max(4, Math.round(segments / 2)) : segments;
  const renderer = hostRenderer;
  ;
  ;
  renderer.shadowMap.enabled = !software;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // The room is still and people only bob: refresh the sun's shadow map on every third frame.
  renderer.shadowMap.autoUpdate = false;
  let shadowTick = 0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  ;

  const scene = stageRoot;
  scene.background = new THREE.Color('#f6e7cc');
  const camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 200);
  // Landscape keeps the authored 16:10 framing and widens the vertical field for taller screens.
  // Portrait phones get a steeper, closer camera so the courtroom fills the tall frame.
  const LANDSCAPE = { cam: new THREE.Vector3(5.5, 20.5, 22), look: new THREE.Vector3(-0.9, 0, -1.0), fov: 30 };
  const PORTRAIT = { cam: new THREE.Vector3(1.6, 25, 16), look: new THREE.Vector3(-0.6, 0, 1.4), fov: 30 };
  const CAM = new THREE.Vector3(), LOOK = new THREE.Vector3();
  let baseFov = 30;
  function view(width, height, pixelRatio, portrait) {
    const shot = portrait ? PORTRAIT : LANDSCAPE;
    CAM.copy(shot.cam); LOOK.copy(shot.look);
    const aspect = width / height, authored = W / H;
    const tan = Math.tan(THREE.MathUtils.degToRad(shot.fov / 2));
    // Keep the authored horizontal extent when the screen is narrower than the shot was framed for.
    const target = portrait ? 0.9 : authored;
    baseFov = aspect < target ? THREE.MathUtils.radToDeg(2 * Math.atan(tan * target / aspect)) : shot.fov;
    camera.aspect = aspect; camera.fov = baseFov; camera.updateProjectionMatrix();
    camera.position.copy(CAM); camera.lookAt(LOOK);
    ;
    ;
  }
  camera.position.copy(CAM.copy(LANDSCAPE.cam)); camera.lookAt(LOOK.copy(LANDSCAPE.look));

  const C = {
    ink: '#1d2747', wood: '#c9864e', woodDark: '#9a5d33', woodLight: '#e2a96b', wall: '#f4e2c1', wainscot: '#7fb5a9',
    tileA: '#f7e5c4', tileB: '#efcfa1', brass: '#e9b949', paper: '#fffdf6', glass: '#bfe3f2',
    skinA: '#ffd7b5', skinB: '#e9b48a', skinC: '#b97a52', tomato: '#e8483a', navy: '#2f3f73', mustard: '#f5c33b', plant: '#5aa65a',
  };
  const ramp = new THREE.DataTexture(new Uint8Array([120, 120, 120, 255, 205, 205, 205, 255, 255, 255, 255, 255]), 3, 1);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
  const matCache = new Map();
  const toon = (color) => { if (!matCache.has(color)) matCache.set(color, new THREE.MeshToonMaterial({ color, gradientMap: ramp })); return matCache.get(color); };
  const outlineMat = new THREE.MeshBasicMaterial({ color: C.ink, side: THREE.BackSide });

  function mesh(geo, color, { outline = 0.04, cast = true, receive = true } = {}) {
    const m = new THREE.Mesh(geo, toon(color));
    m.castShadow = cast; m.receiveShadow = receive;
    if (outline) {
      const o = new THREE.Mesh(geo, outlineMat);
      if (geo.type === 'BoxGeometry') { const p = geo.parameters, t = 0.045; o.scale.set(1 + t / p.width * 2, 1 + t / p.height * 2, 1 + t / p.depth * 2); }
      else o.scale.setScalar(1 + outline);
      m.add(o);
    }
    return m;
  }
  function box(w, h, d, color, x, y, z, opt) { const m = mesh(new THREE.BoxGeometry(w, h, d), color, opt); m.position.set(x, y + h / 2, z); scene.add(m); return m; }

  // Batching: the room and each character's rigid parts are built from hundreds of primitives. Rigid parts that
  // never move relative to `root` are merged into one vertex-coloured toon mesh per shadow setting plus one ink
  // outline mesh, which cuts the frame from ~1300 draw calls to a few hundred with the same pixels.
  const bakedToon = new THREE.MeshToonMaterial({ color: '#ffffff', vertexColors: true, gradientMap: ramp });
  const rel = new THREE.Matrix4(), inv = new THREE.Matrix4();
  function merged(parts, colored) {
    let vertices = 0, indices = 0;
    for (const { geo } of parts) { vertices += geo.attributes.position.count; indices += geo.index ? geo.index.count : geo.attributes.position.count; }
    const position = new Float32Array(vertices * 3), normal = new Float32Array(vertices * 3), index = new Uint32Array(indices);
    const color = colored ? new Float32Array(vertices * 3) : null;
    let v = 0, i = 0;
    for (const { geo, rgb } of parts) {
      const n = geo.attributes.position.count;
      position.set(geo.attributes.position.array, v * 3); normal.set(geo.attributes.normal.array, v * 3);
      if (color) for (let k = 0; k < n; k++) color.set(rgb, (v + k) * 3);
      if (geo.index) for (const x of geo.index.array) index[i++] = x + v;
      else for (let k = 0; k < n; k++) index[i++] = v + k;
      v += n;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(position, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    if (color) out.setAttribute('color', new THREE.BufferAttribute(color, 3));
    out.setIndex(new THREE.BufferAttribute(index, 1));
    out.computeBoundingSphere();
    return out;
  }
  function bake(root, skip = new Set()) {
    root.updateMatrixWorld(true);
    inv.copy(root.matrixWorld).invert();
    const lit = { cast: [], still: [] }, ink = [], used = [];
    (function walk(node) {
      if (skip.has(node)) return;
      if (node.isMesh && node.visible && (node.material === outlineMat || (node.material.isMeshToonMaterial && !node.material.map && node.material !== bakedToon))) {
        rel.multiplyMatrices(inv, node.matrixWorld);
        const geo = node.geometry.clone().applyMatrix4(rel);
        if (node.material === outlineMat) ink.push({ geo });
        else (node.castShadow ? lit.cast : lit.still).push({ geo, rgb: [node.material.color.r, node.material.color.g, node.material.color.b] });
        used.push(node);
      }
      for (const child of node.children) walk(child);
    })(root);
    for (const node of used) node.removeFromParent();
    for (const [key, parts] of Object.entries(lit)) {
      if (!parts.length) continue;
      const m = new THREE.Mesh(merged(parts, true), bakedToon);
      m.castShadow = key === 'cast'; m.receiveShadow = true; root.add(m);
    }
    if (ink.length) root.add(new THREE.Mesh(merged(ink, false), outlineMat));
  }

  // lights
  const hemi = new THREE.HemisphereLight('#fff4dc', '#c9a27a', 1.7);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff1d6', 2.4);
  sun.position.set(-6, 14, 9); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 12, bottom: -12, near: 1, far: 40 });
  sun.shadow.bias = -0.0008; sun.shadow.radius = 4; scene.add(sun);

  // room
  const ROOM_W = 17, ROOM_D = 15, BACK = -7, LEFT = -8.5;
  {
    const cv = document.createElement('canvas'); cv.width = cv.height = 512;
    const g = cv.getContext('2d'); const n = 8, s = 512 / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = (i + j) % 2 ? C.tileA : C.tileB; g.fillRect(i * s, j * s, s, s); }
    g.strokeStyle = 'rgba(160,110,60,.25)'; g.lineWidth = 3;
    for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, 512); g.stroke(); g.beginPath(); g.moveTo(0, i * s); g.lineTo(512, i * s); g.stroke(); }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(ROOM_W / 4, ROOM_D / 4);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W + 6, ROOM_D + 6), new THREE.MeshToonMaterial({ map: tex, gradientMap: ramp }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(0.5, 0, 0); floor.receiveShadow = true; scene.add(floor);
  }
  box(ROOM_W + 4, 6.5, 0.4, C.wall, 0.5, 0, BACK - 0.2, { outline: 0, cast: false });
  box(0.4, 6.5, ROOM_D + 4, C.wall, LEFT - 0.2, 0, 0.5, { outline: 0, cast: false });
  box(ROOM_W + 4, 1.6, 0.2, C.wainscot, 0.5, 0, BACK + 0.02, { outline: 0 });
  box(0.2, 1.6, ROOM_D + 4, C.wainscot, LEFT + 0.02, 0, 0.5, { outline: 0 });
  box(ROOM_W + 4, 0.15, 0.3, C.woodDark, 0.5, 1.6, BACK + 0.05, { outline: 0 });
  box(0.3, 0.15, ROOM_D + 4, C.woodDark, LEFT + 0.05, 1.6, 0.5, { outline: 0 });
  const windowGlass = [], sunShafts = [];
  for (const x of [-5.2, 5.6]) {
    box(2.2, 3.0, 0.12, C.woodDark, x, 2.3, BACK + 0.1, { outline: 0.03 });
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 2.7), new THREE.MeshBasicMaterial({ color: C.glass })); glass.position.set(x, 3.8, BACK + 0.18); scene.add(glass); windowGlass.push(glass);
    const cloud = new THREE.Mesh(new THREE.CircleGeometry(0.35, lod(20)), new THREE.MeshBasicMaterial({ color: '#ffffff' })); cloud.position.set(x - 0.3, 4.4, BACK + 0.19); cloud.scale.x = 1.8; scene.add(cloud);
    box(0.08, 2.7, 0.06, C.woodDark, x, 2.45, BACK + 0.2, { outline: 0 });
    box(1.9, 0.08, 0.06, C.woodDark, x, 3.75, BACK + 0.2, { outline: 0 });
    const shaft = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 4.5), new THREE.MeshBasicMaterial({ color: '#fff6d8', transparent: true, opacity: 0.35 }));
    shaft.rotation.x = -Math.PI / 2; shaft.rotation.z = 0.35; shaft.position.set(x + 0.9, 0.012, BACK + 3.2); scene.add(shaft); sunShafts.push(shaft);
  }
  { // emblem
    const disc = mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.12, lod(40)), C.brass, { outline: 0.05 }); disc.rotation.x = Math.PI / 2; disc.position.set(0, 4.75, BACK + 0.15); scene.add(disc);
    const inner = mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.14, lod(40)), C.navy, { outline: 0 }); inner.rotation.x = Math.PI / 2; inner.position.set(0, 4.75, BACK + 0.18); scene.add(inner);
    box(0.06, 0.7, 0.06, C.brass, 0, 4.42, BACK + 0.27, { outline: 0 }); box(0.8, 0.05, 0.06, C.brass, 0, 4.98, BACK + 0.27, { outline: 0 });
    for (const sx of [-0.38, 0.38]) { const pan = mesh(new THREE.CylinderGeometry(0.16, 0.08, 0.06, lod(16)), C.brass, { outline: 0 }); pan.position.set(sx, 4.72, BACK + 0.3); scene.add(pan); }
  }
  { // wall clock
    const face = mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.1, lod(36)), C.paper, { outline: 0.08 }); face.rotation.z = Math.PI / 2; face.position.set(LEFT + 0.1, 4.2, -3.2); scene.add(face);
    box(0.06, 0.4, 0.06, C.ink, LEFT + 0.18, 4.15, -3.2, { outline: 0 }); box(0.06, 0.06, 0.48, C.ink, LEFT + 0.18, 4.17, -3.0, { outline: 0 });
  }
  const cols = ['#e8483a', '#2a8c86', '#f5c33b', '#2f3f73', '#f08c7e', '#7fb5a9', '#fffdf6'];
  for (const x of [-2.9, 3.1]) {
    box(2.0, 3.2, 0.6, C.woodDark, x, 0, BACK + 0.35);
    for (let r = 0; r < 3; r++) {
      let cx = x - 0.85;
      while (cx < x + 0.8) {
        const w = 0.12 + ((cx * 13.7 + r * 3) % 1 + 1) % 1 * 0.12, h = 0.55 + ((cx * 7.1 + r) % 1 + 1) % 1 * 0.25;
        box(w, h, 0.42, cols[Math.floor(((cx * 31 + r * 5) % 7 + 7) % 7)], cx + w / 2, 0.25 + r * 1.0, BACK + 0.4, { outline: 0.02, cast: false });
        cx += w + 0.02;
      }
    }
  }
  // judge bench
  box(6.2, 0.35, 2.4, C.woodDark, 0, 0, -5.3); box(5.4, 1.85, 0.9, C.wood, 0, 0.35, -4.45); box(5.6, 0.18, 1.1, C.woodLight, 0, 2.2, -4.45);
  box(1.6, 0.9, 0.08, C.navy, 0, 0.9, -3.97, { outline: 0.03 }); box(1.1, 0.22, 0.12, C.brass, 0, 2.38, -4.0); box(0.9, 0.08, 0.5, C.woodDark, -1.4, 2.38, -4.4);
  const gavel = new THREE.Group();
  { const head = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.42, lod(16)), C.woodDark); head.rotation.z = Math.PI / 2;
    const handle = mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.6, lod(8)), C.woodLight); handle.rotation.x = Math.PI / 2; handle.position.z = 0.3;
    gavel.add(head, handle); gavel.position.set(-1.4, 2.6, -4.45); scene.add(gavel); }
  box(0.6, 0.04, 0.45, C.paper, 1.3, 2.38, -4.5, { outline: 0.03 }); box(0.55, 0.04, 0.4, '#fff3c8', 1.4, 2.42, -4.45, { outline: 0.03 });
  { const stem = mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.6, lod(8)), C.brass); stem.position.set(2.3, 2.68, -4.6); scene.add(stem);
    const shade = mesh(new THREE.ConeGeometry(0.28, 0.3, lod(16), 1, true), '#2a8c86'); shade.position.set(2.3, 3.0, -4.6); scene.add(shade); }
  // witness stand beside the bench (viewer's right), turned toward the jury box across the well
  const WX = 4.2, WZ = -3.2;
  box(2.2, 0.3, 1.9, C.woodDark, WX, 0, WZ); box(2.1, 1.15, 0.18, C.wood, WX, 0.3, WZ + 0.85);
  box(0.18, 1.15, 1.7, C.wood, WX - 1.0, 0.3, WZ); box(0.18, 1.15, 1.7, C.wood, WX + 1.0, 0.3, WZ);
  box(2.3, 0.12, 0.3, C.woodLight, WX, 1.45, WZ + 0.85);
  { const s = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.5, lod(6)), C.ink, { outline: 0 }); s.position.set(WX - 0.5, 1.8, WZ + 0.8); s.rotation.x = -0.4; scene.add(s);
    const h = mesh(new THREE.SphereGeometry(0.08, lod(10), lod(8)), '#3a3a3a'); h.position.set(WX - 0.5, 2.02, WZ + 0.9); scene.add(h); }
  box(1.6, 0.95, 0.8, C.wood, -2.2, 0, -3.1); box(0.6, 0.16, 0.4, '#3b4466', -2.2, 0.95, -3.1);
  function table(x, z, w = 3.2) { box(w, 0.12, 1.3, C.woodLight, x, 1.05, z); for (const dx of [-w / 2 + 0.2, w / 2 - 0.2]) for (const dz of [-0.5, 0.5]) box(0.14, 1.05, 0.14, C.woodDark, x + dx, 0, z + dz, { outline: 0.02 }); }
  table(-3.4, -0.1); table(2.5, -0.1);
  function chair(x, z) { box(0.7, 0.1, 0.65, C.woodDark, x, 0.6, z); box(0.7, 0.8, 0.1, C.wood, x, 0.7, z + 0.32); for (const dx of [-0.28, 0.28]) box(0.08, 0.6, 0.08, C.woodDark, x + dx, 0, z, { outline: 0.02 }); }
  for (const x of [-4.3, -2.6, 1.6, 3.4]) chair(x, 0.95);
  function fileStack(x, z, n, c = ['#f5c33b', '#e8483a', '#7fb5a9']) { for (let i = 0; i < n; i++) box(0.62, 0.09, 0.46, c[i % c.length], x + (i % 2) * 0.04, 1.17 + i * 0.1, z + (i % 3) * 0.02, { outline: 0.03 }); }
  fileStack(-4.5, -0.2, 4, ['#2f3f73', '#fffdf6', '#2a8c86']); fileStack(1.3, -0.1, 3);
  box(0.5, 0.03, 0.36, C.paper, 2.3, 1.17, 0.1, { outline: 0.03 }); box(0.5, 0.03, 0.36, '#fff3c8', 2.8, 1.17, -0.2, { outline: 0.03 });
  for (const x of [-2.4, 3.6]) { const c = mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.4, lod(14)), '#cfeaf5', { outline: 0.06 }); c.position.set(x, 1.37, -0.3); scene.add(c); }
  { const lec = new THREE.Group(); const col = mesh(new THREE.BoxGeometry(0.8, 1.25, 0.55), C.wood); col.position.y = 0.62; lec.add(col);
    const top = mesh(new THREE.BoxGeometry(0.95, 0.08, 0.7), C.woodLight); top.position.set(0, 1.32, 0); top.rotation.x = 0.25; lec.add(top);
    const pad = mesh(new THREE.BoxGeometry(0.5, 0.03, 0.4), C.paper, { outline: 0.03 }); pad.position.set(0, 1.38, 0); pad.rotation.x = 0.25; lec.add(pad);
    lec.position.set(-0.6, 0, -1.75); lec.rotation.y = Math.atan2(WX + 0.6, WZ + 1.75) + Math.PI; scene.add(lec); }
  box(2.6, 0.3, 5.0, C.woodDark, -7.0, 0, -0.2); box(0.18, 1.1, 5.0, C.wood, -5.65, 0.3, -0.2); box(2.6, 1.1, 0.18, C.wood, -7.0, 0.3, 2.3); box(0.3, 0.1, 5.2, C.woodLight, -5.65, 1.4, -0.2);
  box(12.5, 0.14, 0.18, C.woodLight, 1.4, 1.15, 2.4);
  for (let x = -4.6; x <= 7.6; x += 0.6) { if (Math.abs(x - 0.4) < 0.7) continue; const b = mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.15, lod(8)), C.woodDark, { outline: 0.06 }); b.position.set(x, 0.58, 2.4); scene.add(b); }
  for (const z of [3.8, 5.5]) for (const x of [-2.2, 3.6]) { box(4.2, 0.12, 0.7, C.woodDark, x, 0.55, z); box(4.2, 0.7, 0.12, C.wood, x, 0.6, z + 0.38); for (const dx of [-1.9, 1.9]) box(0.14, 0.55, 0.6, C.woodDark, x + dx, 0, z, { outline: 0.02 }); }
  function plant(x, z, s = 1) {
    const pot = mesh(new THREE.CylinderGeometry(0.32 * s, 0.24 * s, 0.55 * s, lod(14)), C.tomato); pot.position.set(x, 0.28 * s, z); scene.add(pot);
    for (let i = 0; i < 5; i++) { const leaf = mesh(new THREE.SphereGeometry(0.32 * s, lod(12), lod(10)), i % 2 ? C.plant : '#79bf5e', { outline: 0.05 }); leaf.position.set(x + Math.sin(i * 1.3) * 0.22 * s, (0.75 + (i % 3) * 0.25) * s, z + Math.cos(i * 1.3) * 0.22 * s); leaf.scale.y = 1.2; scene.add(leaf); }
  }
  plant(-7.6, -6.2, 1.2); plant(7.9, -6.2, 1.2); plant(-7.6, 2.9, 1.0);
  // press bench + live camera behind the bar (gallery side), cabinets
  box(2.6, 0.12, 0.7, C.woodDark, 7.3, 0.55, 3.8); box(2.6, 0.7, 0.12, C.wood, 7.3, 0.6, 4.18);
  for (const dx of [-1.1, 1.1]) box(0.14, 0.55, 0.6, C.woodDark, 7.3 + dx, 0, 3.8, { outline: 0.02 });
  const recLight = new THREE.Mesh(new THREE.SphereGeometry(0.07, lod(10), lod(8)), new THREE.MeshBasicMaterial({ color: '#ff3b30' }));
  { const cam = new THREE.Group();
    for (const a of [0, 2.1, 4.2]) { const leg = mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.7, lod(6)), C.ink, { outline: 0 }); leg.position.set(Math.sin(a) * 0.3, 0.8, Math.cos(a) * 0.3); leg.rotation.set(Math.cos(a) * 0.18, 0, -Math.sin(a) * 0.18); cam.add(leg); }
    const bodyC = mesh(new THREE.BoxGeometry(0.45, 0.4, 0.75), '#2b2b3a', { outline: 0.08 }); bodyC.position.y = 1.85; cam.add(bodyC);
    const lens = mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.3, lod(14)), '#3b4466', { outline: 0.08 }); lens.rotation.x = Math.PI / 2; lens.position.set(0, 1.85, -0.5); cam.add(lens);
    recLight.position.set(0.15, 2.1, 0.1); cam.add(recLight); cam.position.set(8.2, 0, 5.6); cam.rotation.y = 0.35; scene.add(cam); }
  for (let i = 0; i < 3; i++) box(0.9, 2.2, 0.7, i % 2 ? '#7fb5a9' : '#5f9e93', 6.3 + i * 0.95, 0, -6.4);
  for (let i = 0; i < 3; i++) for (let r = 0; r < 3; r++) box(0.5, 0.08, 0.05, C.brass, 6.3 + i * 0.95, 0.5 + r * 0.6, -6.03, { outline: 0 });
  // player ring
  const PX = 1.6, PZ = 0.85;
  { const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.95, lod(40)), new THREE.MeshBasicMaterial({ color: C.mustard })); ring.rotation.x = -Math.PI / 2; ring.position.set(PX, 0.02, PZ); scene.add(ring);
    const ringO = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.02, lod(40)), new THREE.MeshBasicMaterial({ color: C.ink })); ringO.rotation.x = -Math.PI / 2; ringO.position.set(PX, 0.021, PZ); scene.add(ringO); }

  bake(scene, new Set([gavel]));

  // ---------- characters ----------
  const people = {};
  const all = [];
  function person(id, { x, z, ry = 0, skin = C.skinA, outfit = C.navy, hair = '#3b2a20', hairStyle = 'short', scale = 1, seated = 0, glasses = false,
    sweat = false, tie = null, robe = false, face = {}, tagY = 2.95, accessory = null }) {
    const g = new THREE.Group();
    const body = mesh(new THREE.CapsuleGeometry(0.42, robe ? 0.75 : 0.55, lod(6), lod(14)), outfit); body.position.y = 0.95; g.add(body);
    if (tie) { const t = mesh(new THREE.BoxGeometry(0.12, 0.42, 0.05), tie, { outline: 0.06 }); t.position.set(0, 1.12, 0.41); g.add(t);
      const col = mesh(new THREE.BoxGeometry(0.42, 0.12, 0.08), '#ffffff', { outline: 0.05 }); col.position.set(0, 1.38, 0.33); g.add(col); }
    if (!seated) for (const sx of [-0.18, 0.18]) { const leg = mesh(new THREE.CapsuleGeometry(0.13, 0.28, lod(4), lod(8)), C.ink, { outline: 0 }); leg.position.set(sx, 0.3, 0); g.add(leg); }
    const head = mesh(new THREE.SphereGeometry(0.62, lod(28), lod(22)), skin, { outline: 0.045 }); head.position.y = 2.0; g.add(head);
    const hg = new THREE.Group(); hg.position.y = 2.0; g.add(hg);
    const cap = (th, rx, col = hair) => { const h = mesh(new THREE.SphereGeometry(0.66, lod(24), lod(16), 0, Math.PI * 2, 0, Math.PI * th), col, { outline: 0.04 }); h.rotation.x = rx; hg.add(h); };
    if (hairStyle === 'short') cap(0.45, -0.25);
    if (hairStyle === 'bun') { cap(0.42, -0.12); const b = mesh(new THREE.SphereGeometry(0.27, lod(14), lod(12)), hair); b.position.set(0, 0.55, -0.35); hg.add(b); }
    if (hairStyle === 'bob') { const h = mesh(new THREE.SphereGeometry(0.7, lod(24), lod(16), 0, Math.PI * 2, 0, Math.PI * 0.55), hair, { outline: 0.04 }); h.rotation.x = -0.4; hg.add(h); }
    if (hairStyle === 'bald') { const h = mesh(new THREE.TorusGeometry(0.5, 0.13, lod(8), lod(20), Math.PI * 1.3), '#e8e8e8', { outline: 0.05 }); h.rotation.set(Math.PI / 2, 0, Math.PI * 0.85); h.position.y = 0.05; hg.add(h); }
    if (hairStyle === 'cap') { cap(0.45, -0.2, '#e8483a'); const v = mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.06, lod(18), 1, false, 0, Math.PI), '#e8483a'); v.position.set(0, 0.2, 0.42); v.rotation.y = Math.PI / 2; hg.add(v); }
    if (hairStyle === 'curls') {
      cap(0.53, -0.15);
      for (let i = 0; i < 7; i++) {
        const curl = mesh(new THREE.SphereGeometry(0.25, lod(12), lod(10)), hair);
        curl.position.set(Math.cos(i * Math.PI * 2 / 7) * 0.41, 0.43 + (i % 2) * 0.11, Math.sin(i * Math.PI * 2 / 7) * 0.39);
        hg.add(curl);
      }
    }
    if (accessory === 'scarf') {
      const collar = mesh(new THREE.TorusGeometry(0.35, 0.11, lod(8), lod(18)), '#df9862');
      collar.rotation.x = Math.PI / 2; collar.position.y = 1.46; g.add(collar);
      const fold = mesh(new THREE.BoxGeometry(0.23, 0.34, 0.08), '#df9862', { outline: 0 });
      fold.rotation.z = -0.25; fold.position.set(0.17, 1.27, 0.36); g.add(fold);
    }
    if (accessory === 'radio') {
      const radio = mesh(new THREE.BoxGeometry(0.14, 0.21, 0.08), C.ink, { outline: 0 });
      radio.position.set(-0.29, 1.37, 0.37); g.add(radio);
      const aerial = mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.22, lod(6)), C.ink, { outline: 0 });
      aerial.position.set(-0.32, 1.55, 0.37); g.add(aerial);
    }
    if (accessory === 'badge') {
      const badge = mesh(new THREE.BoxGeometry(0.19, 0.24, 0.06), C.glass, { outline: 0 });
      badge.position.set(0.19, 1.22, 0.38); g.add(badge);
    }
    const fg = new THREE.Group(); fg.position.set(0, 2.0, 0.56); g.add(fg);
    const brows = [];
    for (const sx of [-0.2, 0.2]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.075, lod(10), lod(8)), toon(C.ink)); e.position.set(sx, 0.05, 0.03); e.scale.y = 1.35; fg.add(e);
      const br = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.04), toon(C.ink)); br.position.set(sx, 0.25, 0.0); br.userData.side = Math.sign(sx); fg.add(br); brows.push(br);
    }
    const mouths = {
      flat: new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.04), toon(C.ink)),
      smile: new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, lod(6), lod(12), Math.PI), toon(C.ink)),
      open: new THREE.Mesh(new THREE.SphereGeometry(0.1, lod(10), lod(8)), toon('#8c2f2a')),
    };
    mouths.smile.rotation.z = Math.PI; mouths.open.scale.set(1.3, 0.9, 0.5);
    for (const m of Object.values(mouths)) { m.position.set(0, -0.2, 0); fg.add(m); }
    for (const sx of [-0.33, 0.33]) { const ch = new THREE.Mesh(new THREE.CircleGeometry(0.08, lod(12)), new THREE.MeshBasicMaterial({ color: '#f59a8a', transparent: true, opacity: 0.6 })); ch.position.set(sx, -0.08, 0.02); fg.add(ch); }
    if (glasses) for (const sx of [-0.2, 0.2]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.025, lod(6), lod(18)), toon(C.ink)); r.position.set(sx, 0.05, 0.06); fg.add(r); }
    let drop = null;
    if (sweat) { drop = mesh(new THREE.SphereGeometry(0.1, lod(10), lod(8)), '#9fd8f2', { outline: 0.1 }); drop.scale.y = 1.5; drop.position.set(0.55, 2.35, 0.3); g.add(drop); }
    const arms = [];
    for (const side of [-1, 1]) {
      const arm = new THREE.Group(); arm.position.set(side * 0.48, 1.42, 0.05);
      const a = mesh(new THREE.CapsuleGeometry(0.12, 0.42, lod(4), lod(8)), outfit, { outline: 0.06 }); a.position.y = -0.3; arm.add(a);
      const hand = mesh(new THREE.SphereGeometry(0.12, lod(10), lod(8)), skin, { outline: 0.06 }); hand.position.y = -0.6; arm.add(hand);
      arm.rotation.z = side * 0.3; g.add(arm); arms.push(arm);
    }
    for (const arm of arms) bake(arm);
    bake(g, new Set([...arms, ...brows, ...Object.values(mouths), drop].filter(Boolean)));
    g.position.set(x, seated, z); g.rotation.y = ry; g.scale.setScalar(scale); scene.add(g);
    // Idle bobbing phases are spread by index, not Math.random, so two loads of the same seed draw the same frame.
    const p = { id, g, base: seated, phase: (all.length * 2.399) % (Math.PI * 2), brows, mouths, arms, drop, tagY: tagY * scale + seated,
      top: 2.66 * scale, pose: 'idle', bounce: 0, sweatOn: !!sweat, talk: 0, mouth: 'flat', look: { skin, outfit, hair, hairStyle, glasses } };
    p.setFace = ({ brows: b = 0, mouth = 'flat' } = {}) => { p.mouth = mouth; for (const br of brows) br.rotation.z = -br.userData.side * b; for (const [k, m] of Object.entries(mouths)) m.visible = k === mouth; };
    p.setPose = (pose) => { p.pose = pose; };
    p.setFace(face);
    people[id] = p; all.push(p);
    return p;
  }

  person('judge', { x: 0, z: -5.0, outfit: '#2b2b3a', skin: C.skinB, hairStyle: 'bald', robe: true, glasses: true, seated: 0.35, scale: 1.12, face: { brows: 0.1 }, tagY: 3.05 });
  person('clerk', { x: WX, z: WZ - 0.2, ry: -0.75, outfit: '#7fb5a9', skin: C.skinA, hairStyle: 'cap', sweat: true, seated: 0.3, scale: 1.25, face: { brows: -0.3, mouth: 'flat' } });
  person('coworker', { x: WX, z: WZ - 0.2, ry: -0.75, outfit: '#f08c7e', skin: C.skinC, hair: '#2a1a12', hairStyle: 'bob', seated: 0.3, scale: 1.25, face: { brows: -0.1 } });
  person('manager', { x: WX, z: WZ - 0.2, ry: -0.75, outfit: '#f5c33b', skin: C.skinB, hair: '#e8e8e8', hairStyle: 'short', glasses: true, tie: '#2a8c86', seated: 0.3, scale: 1.25, face: { brows: 0.1 } });
  const stand = { x: WX, z: WZ - 0.2, ry: -0.75, seated: 0.3, scale: 1.25 };
  person('registrar', { ...stand, outfit: '#53777e', skin: C.skinA, hair: '#3b2a20', hairStyle: 'bun', glasses: true, accessory: 'scarf' });
  person('dispatcher', { ...stand, outfit: '#ba643e', skin: C.skinC, hair: '#201d2c', hairStyle: 'curls', accessory: 'radio' });
  person('custodian', { ...stand, outfit: '#79715b', skin: C.skinB, hairStyle: 'bald', glasses: true, tie: '#a13e46' });
  person('analyst', { ...stand, outfit: '#6d5890', skin: C.skinA, hair: '#302537', hairStyle: 'bob', accessory: 'badge' });
  person('prosecutor', { x: -1.4, z: -1.3, ry: 1.9, outfit: '#c0392b', skin: C.skinA, hair: '#1b1b2a', hairStyle: 'bun', tie: '#1d2747', face: { brows: 0.2, mouth: 'smile' } });
  person('player', { x: PX, z: PZ, ry: 2.75, outfit: C.navy, skin: C.skinB, hair: '#4a2c1c', hairStyle: 'short', tie: C.mustard, face: { brows: -0.1 } });
  person('defendant', { x: 3.4, z: 0.95, ry: 2.9, seated: 0.3, outfit: '#d9c7a3', skin: C.skinC, hair: '#20140c', hairStyle: 'short', scale: 0.92, face: { brows: -0.3 } });
  person('nora', { x: 3.4, z: 0.95, ry: 2.9, seated: 0.3, outfit: '#3e9381', skin: C.skinB, hair: '#34252c', hairStyle: 'bun', scale: 0.92, face: { brows: -0.3 } });
  person('stenographer', { x: -2.2, z: -3.75, ry: 0.5, outfit: '#5a6aa8', skin: C.skinA, hair: '#5a3a28', hairStyle: 'bob', glasses: true, seated: 0.1, scale: 0.85 });
  person('bailiff', { x: 6.4, z: -4.3, ry: -0.6, outfit: '#2f3f73', skin: C.skinB, hairStyle: 'cap', scale: 0.98 });
  person('reporter1', { x: 6.7, z: 3.75, ry: Math.PI, outfit: '#f08c7e', skin: C.skinA, hair: '#3b2a20', hairStyle: 'bob', seated: 0.15, scale: 0.9, face: { mouth: 'smile' } });
  person('reporter2', { x: 7.9, z: 3.75, ry: Math.PI, outfit: '#5a6aa8', skin: C.skinC, hair: '#1b1b2a', hairStyle: 'short', glasses: true, seated: 0.15, scale: 0.9 });
  const jurorLooks = [['#f5c33b', C.skinA, '#3b2a20', 'short'], ['#e8483a', C.skinB, '#1b1b2a', 'bob'], ['#7fb5a9', C.skinC, '#20140c', 'short'],
    ['#f08c7e', C.skinA, '#8a5a3a', 'bun'], ['#2f3f73', C.skinB, '#e8e8e8', 'bald'], ['#79bf5e', C.skinA, '#3b2a20', 'cap']];
  const jurors = jurorLooks.map(([o, s, h, hs], i) => person('juror' + i, { x: -7.6 + Math.floor(i / 3) * 1.25, z: -1.8 + (i % 3) * 1.45, ry: Math.PI / 2 - 0.3,
    outfit: o, skin: s, hair: h, hairStyle: hs, seated: 0.3 + Math.floor(i / 3) * 0.25, scale: 0.82 }));
  const spec = [[-3.4, 3.75, '#f5c33b', 'bob'], [-2.0, 3.75, '#2a8c86', 'short'], [-0.8, 3.75, '#e8483a', 'cap'], [2.6, 3.75, '#7a6bb0', 'bun'],
    [4.0, 3.75, '#f08c7e', 'short'], [5.3, 3.75, '#2f3f73', 'bob'], [-2.8, 5.45, '#79bf5e', 'short'], [3.2, 5.45, '#f5c33b', 'bald'], [4.6, 5.45, '#e8483a', 'bob']];
  const gallery = spec.map(([x, z, o, hs], i) => person('spec' + i, { x, z, ry: Math.PI + (x > 1 ? 0.25 : -0.15), outfit: o, skin: [C.skinA, C.skinB, C.skinC][i % 3],
    hair: ['#3b2a20', '#1b1b2a', '#8a5a3a'][i % 3], hairStyle: hs, seated: 0.15, scale: 0.88 }));
  const witnesses = ['clerk', 'coworker', 'manager', 'registrar', 'dispatcher', 'custodian', 'analyst'];
  for (const id of witnesses.slice(1)) people[id].g.visible = false;
  people.nora.g.visible = false;

  // sparkles for a sustained objection
  const sparkles = [];
  for (let i = 0; i < 14; i++) { const s = mesh(new THREE.OctahedronGeometry(0.16), i % 2 ? C.mustard : '#ffffff', { outline: 0.15 }); s.visible = false; scene.add(s); sparkles.push(s); }

  // ---------- verdict staging ----------
  // An acquittal floods the room with warm light and paper confetti. A loss dims the court to dusk,
  // pins the defendant under a cold spotlight and walks the bailiff over.
  const confetti = [];
  { const geo = new THREE.PlaneGeometry(0.3, 0.18);
    const colours = [C.mustard, C.tomato, '#7fb5a9', '#ffffff', '#6fb7e8', '#f08c7e'];
    for (let i = 0; i < 120; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: colours[i % colours.length], side: THREE.DoubleSide }));
      const seedX = Math.sin(i * 12.9898) * 43758.5453, seedZ = Math.sin(i * 78.233) * 12345.678;
      m.userData = { x: -6 + (seedX - Math.floor(seedX)) * 14, z: -5 + (seedZ - Math.floor(seedZ)) * 10, off: i * 0.37, spin: 1 + (i % 5) * 0.6 };
      m.visible = false; scene.add(m); confetti.push(m);
    }
  }
  const spot = new THREE.SpotLight('#cfe0ff', 0, 14, 0.32, 0.5, 1);
  spot.visible = false; spot.position.set(3.4, 9, 2.6); spot.target.position.set(3.4, 0, 0.95); scene.add(spot, spot.target);
  const light = { hemi: hemi.intensity, sun: sun.intensity, sky: hemi.color.clone(), ground: hemi.groundColor.clone(), sunColor: sun.color.clone(), bg: scene.background.clone() };
  const dusk = { sky: new THREE.Color('#5d6b8f'), ground: new THREE.Color('#3c3550'), sun: new THREE.Color('#8fa3d6'), bg: new THREE.Color('#2b3350') };
  const gold = { sky: new THREE.Color('#fff0c2'), sun: new THREE.Color('#ffe2a0') };
  let verdictMode = null, verdictT = 0;
  const bailiffHome = new THREE.Vector3();
  function stageVerdict(mode) {
    verdictMode = mode; verdictT = 0;
    const bailiff = people.bailiff.g;
    if (!bailiffHome.lengthSq()) bailiffHome.copy(bailiff.position);
    hemi.intensity = light.hemi; sun.intensity = light.sun;
    hemi.color.copy(light.sky); hemi.groundColor.copy(light.ground); sun.color.copy(light.sunColor); scene.background.copy(light.bg);
    spot.intensity = 0; spot.visible = false;
    for (const g of windowGlass) g.material.color.set(mode === 'loss' ? '#45507a' : C.glass);
    for (const sh of sunShafts) sh.material.opacity = mode === 'loss' ? 0 : mode === 'acquit' ? 0.6 : 0.35;
    bailiff.position.copy(bailiffHome); bailiff.rotation.y = -0.6;
    if (mode === 'acquit') {
      hemi.intensity = 2.1; sun.intensity = 2.8; hemi.color.copy(gold.sky); sun.color.copy(gold.sun);
    } else if (mode === 'loss') {
      hemi.intensity = 0.75; sun.intensity = 0.6;
      hemi.color.copy(dusk.sky); hemi.groundColor.copy(dusk.ground); sun.color.copy(dusk.sun); scene.background.copy(dusk.bg);
      spot.intensity = 60; spot.visible = true;
    }
    for (const c of confetti) c.visible = mode === 'acquit';
  }
  function updateVerdict(t, dt, reducedMotion) {
    if (!verdictMode) return;
    verdictT += dt;
    if (verdictMode === 'acquit') {
      for (const c of confetti) {
        const { x, z, off, spin } = c.userData;
        const fall = reducedMotion ? off % 5 : (t * 1.6 + off) % 5;
        c.position.set(x + (reducedMotion ? 0 : Math.sin(t * spin + off) * 0.3), 6.2 - fall * 1.2, z);
        c.rotation.set(reducedMotion ? off : t * spin * 2 + off, reducedMotion ? off * 2 : t * spin + off, 0);
      }
      // The gallery and jury keep jumping to their feet.
      if (!reducedMotion) for (const p of [...gallery, ...jurors]) if (p.bounce <= 0 && Math.random() < dt * 1.2) p.bounce = 1;
    } else if (verdictMode === 'loss') {
      const bailiff = people.bailiff.g;
      const goal = new THREE.Vector3(4.6, bailiffHome.y, 1.5);
      const k = reducedMotion ? 1 : Math.min(1, verdictT / 1.4);
      bailiff.position.lerpVectors(bailiffHome, goal, k * k * (3 - 2 * k));
      bailiff.rotation.y = -0.6 + k * (Math.PI - 0.2);
    }
  }

  // ---------- animation state ----------
  let punch = 0, shake = 0, gavelT = 0, sparkleT = 0, closeT = 0;
  const v = new THREE.Vector3();
  function anchor(p, extra = 0) {
    p.g.getWorldPosition(v); v.y = p.tagY + extra + (p.g.position.y - p.base); v.project(camera);
    return [v.x * 0.5 + 0.5, -v.y * 0.5 + 0.5];
  }
  const project = (x, y, z) => { v.set(x, y, z).project(camera); return [v.x * 0.5 + 0.5, -v.y * 0.5 + 0.5]; };
  // Screen span of a character, normalised to the canvas: x at the head, the head top and the feet.
  function figure(p) {
    p.g.getWorldPosition(v);
    const { x, z } = v, y = p.g.position.y;
    const [hx, top] = project(x, y + p.top, z);
    const [, feet] = project(x, y, z);
    return { x: hx, top, feet };
  }
  // Where a standing character meets the floor: the soles of the feet and the floor point under them.
  function stance(p) {
    p.g.getWorldPosition(v);
    const { x, z } = v, y = p.g.position.y, s = p.g.scale.y;
    return { head: project(x, y + p.top, z), feet: project(x, y + 0.03 * s, z), floor: project(x, 0, z), standing: p.base === 0 };
  }
  // Floor axes through the centre of the well, for a perspective witness of the room's depth.
  const depth = () => ({ origin: project(0, 0, 0), across: project(3, 0, 0), away: project(0, 0, -3), raised: project(0, 3, 0) });
  function update(t, dt, reducedMotion = false) {
    for (const p of all) {
      p.bounce = Math.max(0, p.bounce - dt * 3);
      p.g.position.y = p.base + (reducedMotion ? 0 : Math.abs(Math.sin(t * 2.2 + p.phase)) * 0.04 + Math.sin(p.bounce * Math.PI) * 0.35);
      const [l, r] = p.arms;
      const wave = reducedMotion ? 0 : Math.sin(t * 12) * 0.2;
      if (!reducedMotion) p.talk = Math.max(0, p.talk - dt);
      if (p.pose === 'point') { r.rotation.set(-1.5, 0, -0.1); l.rotation.set(0, 0, -0.3); }
      else if (p.pose === 'cheer') { r.rotation.set(0, 0, 2.6 + wave); l.rotation.set(0, 0, -2.6 - wave); }
      else if (p.pose === 'slump') { r.rotation.set(0.3, 0, 0.1); l.rotation.set(0.3, 0, -0.1); }
      else { r.rotation.set(0, 0, 0.3); l.rotation.set(0, 0, -0.3); }
      // A speaker talks with the mouth and the free hand; reduced motion holds one open-mouthed, raised-hand frame.
      if (p.talk > 0) {
        const open = reducedMotion || Math.floor(t * 9) % 2 === 0;
        for (const [k, m] of Object.entries(p.mouths)) m.visible = k === (open ? 'open' : 'flat');
        const hand = p.pose === 'point' ? l : r;
        hand.rotation.set(-0.9 - (reducedMotion ? 0.3 : Math.abs(Math.sin(t * 7)) * 0.6), 0, hand === r ? -0.2 : 0.2);
        if (!reducedMotion) p.g.position.y += Math.abs(Math.sin(t * 9)) * 0.06;
      } else if (p.talked) {
        for (const [k, m] of Object.entries(p.mouths)) m.visible = k === p.mouth;
      }
      p.talked = p.talk > 0;
      if (p.drop) { p.drop.visible = p.sweatOn; p.drop.position.y = 2.35 - (t * 0.6 % 1) * 0.4; }
    }
    recLight.visible = Math.floor(t * 2) % 2 === 0;
    updateVerdict(t, dt, reducedMotion);
    // Reduced motion keeps every effect still: the gavel rests, sparkles stay hidden.
    gavelT = reducedMotion ? 0 : Math.max(0, gavelT - dt * 3); gavel.rotation.x = -Math.sin(gavelT * Math.PI) * 1.0;
    sparkleT = reducedMotion ? 0 : Math.max(0, sparkleT - dt * 0.8);
    sparkles.forEach((s, i) => { s.visible = sparkleT > 0; const a = i / 14 * Math.PI * 2 + t; const r = 1.2 + (1 - sparkleT) * 1.2;
      s.position.set(PX + Math.cos(a) * r, 2.4 + Math.sin(a) * r * 0.7, PZ); s.rotation.y = t * 4; });
    punch = Math.max(0, punch - dt * 2.5); shake = Math.max(0, shake - dt * 3);
    const k = reducedMotion ? 0 : punch * punch;
    closeT = Math.max(0, closeT - dt);
    if (closeT > 0) { // reverse shot from the bench side: the courtroom sees the lawyer stand up and shout
      camera.fov = 40; camera.updateProjectionMatrix();
      camera.position.set(1.2, 4.2, -4.1); // from the bench, beside the judge: the court looks at you
      camera.lookAt(PX + 0.4, 1.5, PZ);
      if (shadowTick++ % 3 === 0) renderer.shadowMap.needsUpdate = true;
      capture(camera); camera.fov = baseFov; camera.updateProjectionMatrix(); return;
    }
    camera.position.copy(CAM).lerp(new THREE.Vector3(PX + 2, 9, PZ + 8), k * 0.25);
    if (!reducedMotion) {
      camera.position.x += (Math.random() - 0.5) * shake * 0.5; camera.position.y += (Math.random() - 0.5) * shake * 0.5;
    }
    camera.lookAt(LOOK);
    if (shadowTick++ % 3 === 0) renderer.shadowMap.needsUpdate = true;
    capture(camera);
  }
  return {
    people, jurors, gallery, update, anchor, figure, stance, depth, renderer, view,
    verdict: stageVerdict,
    talk(p, sec = 1.4) { for (const other of all) other.talk = 0; p.talk = sec; },
    punch() { punch = 1; }, closeup(sec = 1.1) { closeT = sec; }, isClose() { return closeT > 0; }, shake(a = 1) { shake = a; }, gavel() { gavelT = 1; }, sparkle() { sparkleT = 1; },
    setWitness(id) { for (const w of witnesses) people[w].g.visible = id === w; },
    setDefendant(index) { people.defendant.g.visible = index === 0; people.nora.g.visible = index === 1; },
  };
}
 const court=createCourt(),size=new THREE.Vector2();
 host.add(stageRoot);host.background=stageRoot.background;
 const lookup=role=>Object.hasOwn(court.people,role)?court.people[role]:null;
 let last=0;
 function follow(t,dt=Math.max(0,t-last)){
  hostRenderer.getSize(size);
  court.view(size.x,size.y,1,size.x<=720&&size.y>size.x);
  court.update(t,dt);last=t;
 }
 function anchor(role='player'){
  const p=lookup(role);
  if(!p)throw Error('Unknown court role');
  return new THREE.Vector3(p.g.position.x,p.base,p.g.position.z);
 }
 function subject(visible,role='player'){
  const p=lookup(role);if(!p)throw Error('Unknown court role');
  p.g.visible=!!visible;
 }
 function act(role,pose='idle',seconds=0){
  const p=lookup(role);if(!p)throw Error('Unknown court role');
  p.setPose(pose);if(seconds>0)court.talk(p,seconds);
 }
 function mood(mode){court.verdict(mode==='warm'?'acquit':mode==='dusk'?'loss':null)}
 function dispose(){
  host.background=background;camera.copy(saved);camera.updateMatrixWorld();
  Object.assign(hostRenderer.shadowMap,{enabled,type,autoUpdate,needsUpdate});
  hostRenderer.outputColorSpace=space;
  stageRoot.traverse(o=>o.shadow?.dispose());release(stageRoot);
 }
 return {root:stageRoot,follow,anchor,subject,act,mood,closeup:court.closeup,punch:court.punch,gavel:court.gavel,dispose};
}