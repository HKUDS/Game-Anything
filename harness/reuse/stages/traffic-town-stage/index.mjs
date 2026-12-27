export function create({THREE,scene:host,camera,renderer}){
 const scene=new THREE.Group(),saved=camera.clone(),{background,fog}=host;
 const {autoUpdate,enabled,type,needsUpdate}=renderer.shadowMap;
 const lowQuality=false,look='morning';
 host.add(scene);Object.assign(camera,{fov:26,near:1,far:600});
 function release(root){const geometries=new Set(),materials=new Set(),textures=new Set();root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});root.removeFromParent();for(const x of textures)x.dispose();for(const x of geometries)x.dispose();for(const x of materials)x.dispose();root.clear();}
 
const vertex = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const band = `
uniform float focus; uniform float band;
float lens(float y) { return smoothstep(band, band + 0.3, abs(y - focus)); }`;

const blur = `
uniform sampler2D tDiffuse; uniform vec2 dir; uniform vec2 texel; uniform float amount;
varying vec2 vUv;
${band}
void main() {
  float r = amount * (0.35 + lens(vUv.y));
  vec4 sum = vec4(0.0); float wsum = 0.0;
  for (int i = -5; i <= 5; i++) {
    float f = float(i);
    float w = exp(-f * f / 12.0);
    sum += texture2D(tDiffuse, vUv + dir * texel * f * r) * w;
    wsum += w;
  }
  gl_FragColor = sum / wsum;
}`;

const composite = `
uniform sampler2D tSharp; uniform sampler2D tBlur; uniform float sat; uniform vec3 warm; uniform float flash;
varying vec2 vUv;
${band}
void main() {
  vec3 sharp = texture2D(tSharp, vUv).rgb;
  vec3 soft = texture2D(tBlur, vUv).rgb;
  vec3 c = mix(sharp, soft, lens(vUv.y));
  c = pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, sat);
  c = (c - 0.5) * 1.06 + 0.5;
  vec2 q = vUv - 0.5;
  float v = smoothstep(0.85, 0.25, length(q * vec2(1.0, 1.15)));
  c = mix(c * warm, c, v);
  c = mix(c, vec3(1.0, 0.96, 0.86), flash);
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

function makeTiltShift(renderer, { samples = 4 } = {}) {
  const size = new THREE.Vector2();
  const options = { type: THREE.HalfFloatType };
  const sharp = new THREE.WebGLRenderTarget(4, 4, { ...options, samples });
  const halfA = new THREE.WebGLRenderTarget(4, 4, options);
  const halfB = new THREE.WebGLRenderTarget(4, 4, options);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  const holder = new THREE.Scene();
  holder.add(quad);
  const lensUniforms = () => ({ focus: { value: 0.45 }, band: { value: 0.16 } });
  const blurMaterial = (dir) => new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: blur, depthTest: false,
    uniforms: { tDiffuse: { value: null }, dir: { value: new THREE.Vector2(...dir) }, texel: { value: new THREE.Vector2() },
      amount: { value: 1.4 }, ...lensUniforms() } });
  const passH = blurMaterial([1, 0]);
  const passV = blurMaterial([0, 1]);
  const passC = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: composite, depthTest: false,
    uniforms: { tSharp: { value: null }, tBlur: { value: null }, sat: { value: 1.16 },
      warm: { value: new THREE.Vector3(0.86, 0.78, 0.74) }, flash: { value: 0 }, ...lensUniforms() } });
  const all = [passH, passV, passC];

  function pass(material, target) {
    quad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(holder, camera);
  }

  return {
    dispose(){for(const x of [sharp,halfA,halfB,quad.geometry,...all])x.dispose()},
    set({ focus, band: width, amount, flash }) {
      for (const m of all) {
        if (focus !== undefined) m.uniforms.focus.value = focus;
        if (width !== undefined) m.uniforms.band.value = width;
      }
      if (amount !== undefined) { passH.uniforms.amount.value = amount; passV.uniforms.amount.value = amount; }
      if (flash !== undefined) passC.uniforms.flash.value = flash;
    },
    render(world, view) {
      renderer.getDrawingBufferSize(size);
      if (sharp.width !== size.x || sharp.height !== size.y) {
        sharp.setSize(size.x, size.y);
        halfA.setSize(Math.ceil(size.x / 2), Math.ceil(size.y / 2));
        halfB.setSize(Math.ceil(size.x / 2), Math.ceil(size.y / 2));
      }
      const scale = Math.max(1, size.y / 900);
      for (const m of [passH, passV]) m.uniforms.texel.value.set(scale / halfA.width, scale / halfA.height);
      renderer.setRenderTarget(sharp);
      renderer.render(world, view);
      passH.uniforms.tDiffuse.value = sharp.texture;
      pass(passH, halfA);
      passV.uniforms.tDiffuse.value = halfA.texture;
      pass(passV, halfB);
      passC.uniforms.tSharp.value = sharp.texture;
      passC.uniforms.tBlur.value = halfB.texture;
      pass(passC, null);
    },
  };
}
 const JX = [-30, 0, 32];
const MAIN_HALF = 3.4;
const CROSS_HALF = 1.8;
const WALK_MAIN = 4.9;
const WALK_CROSS = 3.3;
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

// ---------- voxel people ----------
function voxelPerson({ shirt, pants, skin = 0xf2c9a0, hair = 0x3a2a22, hat = null, vest = null, scale = 1 }) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const lam = (c) => new THREE.MeshLambertMaterial({ color: c });
  const box = (parent, w, h, d, c, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam(c));
    m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m;
  };
  const legL = new THREE.Group(); legL.position.set(-0.17, 0.72, 0); body.add(legL);
  const legR = new THREE.Group(); legR.position.set(0.17, 0.72, 0); body.add(legR);
  box(legL, 0.28, 0.72, 0.3, pants, 0, -0.36, 0); box(legR, 0.28, 0.72, 0.3, pants, 0, -0.36, 0);
  box(legL, 0.3, 0.14, 0.38, 0x4a3a32, 0, -0.68, 0.04); box(legR, 0.3, 0.14, 0.38, 0x4a3a32, 0, -0.68, 0.04);
  const torso = box(body, 0.7, 0.72, 0.42, shirt, 0, 1.08, 0);
  if (vest) box(body, 0.74, 0.5, 0.46, vest, 0, 1.12, 0);
  void torso;
  const armL = new THREE.Group(); armL.position.set(-0.47, 1.38, 0); body.add(armL);
  const armR = new THREE.Group(); armR.position.set(0.47, 1.38, 0); body.add(armR);
  box(armL, 0.22, 0.64, 0.26, vest || shirt, 0, -0.3, 0); box(armR, 0.22, 0.64, 0.26, vest || shirt, 0, -0.3, 0);
  box(armL, 0.2, 0.16, 0.22, skin, 0, -0.66, 0); box(armR, 0.2, 0.16, 0.22, skin, 0, -0.66, 0);
  const head = new THREE.Group(); head.position.set(0, 1.46, 0); body.add(head);
  box(head, 0.62, 0.58, 0.56, skin, 0, 0.3, 0);
  box(head, 0.66, 0.2, 0.6, hair, 0, 0.62, -0.02);
  box(head, 0.66, 0.36, 0.14, hair, 0, 0.44, -0.24);
  if (hat) { box(head, 0.7, 0.18, 0.66, hat, 0, 0.74, 0); box(head, 0.7, 0.06, 0.3, hat, 0, 0.66, 0.4); }
  const eyeMat = lam(0x2b2420);
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.13, 0.04), eyeMat); eyeL.position.set(-0.14, 0.36, 0.29); head.add(eyeL);
  const eyeR = eyeL.clone(); eyeR.position.x = 0.14; head.add(eyeR);
  const browL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.04), eyeMat); browL.position.set(-0.14, 0.47, 0.29); head.add(browL);
  const browR = browL.clone(); browR.position.x = 0.14; head.add(browR);
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.04), lam(0x8a3b32)); mouth.position.set(0, 0.17, 0.29); head.add(mouth);
  const cheekMat = lam(0xf0a48a);
  const cheekL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.03), cheekMat); cheekL.position.set(-0.22, 0.24, 0.29); head.add(cheekL);
  const cheekR = cheekL.clone(); cheekR.position.x = 0.22; head.add(cheekR);
  root.scale.setScalar(scale);
  const parts = { body, legL, legR, armL, armR, head, mouth, browL, browR };
  return { root, parts, height: 2.25 * scale };
}

function posePerson(p, state, age, t, reduced) {
  const { body, legL, legR, armL, armR, head, mouth, browL, browR } = p.parts;
  const k = reduced ? 0 : 1;
  const breathe = Math.sin(t * 2.2) * 0.02 * k;
  body.position.y = breathe; body.rotation.set(0, 0, 0);
  legL.rotation.x = legR.rotation.x = 0;
  armL.rotation.set(0, 0, 0.08); armR.rotation.set(0, 0, -0.08);
  head.rotation.set(Math.sin(t * 0.9) * 0.04 * k, Math.sin(t * 0.6) * 0.12 * k, 0);
  mouth.scale.set(1, 1, 1); mouth.position.y = 0.17;
  browL.rotation.z = 0; browR.rotation.z = 0; browL.position.y = browR.position.y = 0.47;
  const a = age / 1000;
  if (state === 'walk') {
    const s = Math.sin(t * 9) * 0.6 * k;
    legL.rotation.x = s; legR.rotation.x = -s; armL.rotation.x = -s * 0.8; armR.rotation.x = s * 0.8;
    body.position.y = Math.abs(Math.sin(t * 9)) * 0.05 * k;
  } else if (state === 'work') {
    armR.rotation.x = -1.2 + Math.sin(t * 14) * 0.35 * k; armL.rotation.x = -0.9 + Math.cos(t * 14) * 0.3 * k;
    head.rotation.x = 0.25; mouth.scale.set(0.7, 1, 1);
    browL.rotation.z = -0.25; browR.rotation.z = 0.25;
  } else if (state === 'react') {
    body.position.y = Math.max(0, Math.sin(Math.min(1, a / 0.35) * Math.PI)) * 0.35 * k;
    armL.rotation.z = 2.3; armR.rotation.z = -2.3; armL.rotation.x = armR.rotation.x = Math.sin(t * 20) * 0.3 * k;
    mouth.scale.set(1.1, 3.2, 1); mouth.position.y = 0.14;
    browL.position.y = browR.position.y = 0.52; browL.rotation.z = 0.35; browR.rotation.z = -0.35;
  } else if (state === 'celebrate') {
    body.position.y = Math.abs(Math.sin(t * 8)) * 0.4 * k;
    armL.rotation.z = 2.7; armR.rotation.z = -2.7;
    mouth.scale.set(1.5, 2.6, 1); mouth.position.y = 0.15;
    browL.position.y = browR.position.y = 0.53;
  } else if (state === 'fail') {
    body.rotation.x = 0.25; head.rotation.x = 0.5; armL.rotation.z = 0.25; armR.rotation.z = -0.25;
    mouth.scale.set(1.2, 1, 1); browL.rotation.z = 0.4; browR.rotation.z = -0.4;
  }
}
   const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const software = /swiftshader|llvmpipe|software/i.test(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '');
  const low = lowQuality || software;
   renderer.shadowMap.enabled = !software;
  // The town is static and cars crawl: refresh the sun's shadow map every third frame.
  renderer.shadowMap.autoUpdate = false;
  let shadowTick = 0;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const post = makeTiltShift(renderer, { samples: software ? 0 : 4 });
   scene.background = new THREE.Color(PALETTE.sky);
  scene.fog = new THREE.Fog(PALETTE.haze, 120, 260);
   // light: warm low morning sun from the east, sky fill, warm bounce
  const hemi = new THREE.HemisphereLight(0xcfe2f0, 0xd9b48c, 1.25);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffdcae, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(low ? 1024 : 2048, low ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -75, right: 75, top: 50, bottom: -50, near: 1, far: 260 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  if (look === 'dusk') {
    scene.background.set(0xd9927a); hemi.color.set(0x8a7aa8); hemi.groundColor.set(0x7a5a4a); hemi.intensity = 0.9;
    sun.color.set(0xff9a5a); sun.intensity = 2.0;
  }
  const bounce = new THREE.DirectionalLight(0xffc9a0, 0.35);
  bounce.position.set(-40, 20, -30);
  scene.add(bounce);

  // ---------- static town ----------
  const rand = decoRng(20261202);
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
   const castDefs = [
    { id: 'mira', role: 'player', at: [JX[0] + 6.8, 7.6], look: [JX[0], 2], person: { shirt: 0x3b4f7a, pants: 0x3a4660, vest: 0xf08a3c, hat: 0xf2b630, hair: 0x3a2a22 } },
    { id: 'vendor', role: 'npc', at: [JX[0] - 7.6, -6.4], look: [JX[0] - 4.5, -6.0], person: { shirt: 0xf3e3c3, pants: 0x6a5a4a, hat: 0xd2573e, hair: 0x5a3a28, skin: 0xe8b48c } },
    { id: 'taxi', role: 'npc', at: [JX[0] - 4.6, -6.0], look: [JX[0] - 7.6, -6.4], person: { shirt: 0x3b4f7a, pants: 0x2f3442, hat: 0xe9b53b, hair: 0x2b2420, skin: 0xc98e68 } },
    { id: 'guard', role: 'npc', at: [JX[1] + 3.8, -5.8], look: [JX[1], 0], person: { shirt: 0xf2b630, pants: 0x3a4660, vest: 0xf2b630, hair: 0x9a9a9a, skin: 0xf0c8a8 } },
    { id: 'porter', role: 'npc', at: [JX[2] + 6, -6.0], look: [JX[2], 0], person: { shirt: 0x2f8f8a, pants: 0x2f3442, hat: 0x2f8f8a, hair: 0x2b2420, skin: 0xb97a56 } },
  ];
 // Preserve RNG offset of the ten omitted lane generators.
 for(let i=0;i<4+2*JX.length;i++)R();
   // background pedestrians (decorative, not cast)
  const walkers = [];
  for (let i = 0; i < 14; i++) {
    const p = voxelPerson({ shirt: CAR_COLORS[i % CAR_COLORS.length], pants: 0x3a4660, hair: [0x3a2a22, 0x5a3a28, 0x9a6a3a][i % 3], scale: 0.62 });
    scene.add(p.root);
    const side = i % 2 ? 1 : -1;
    walkers.push({ p, x: X_MIN + R() * (X_MAX - X_MIN), z: side * (MAIN_HALF + 1.2 + R() * 0.6), dir: R() < 0.5 ? 1 : -1, speed: 1.1 + R() * 0.6 });
  }
   // ---------- camera framing ----------
  const view = { t: 0, simT: 0, lapse: 0, shake: 0, flash: 0, sunHour: 7, frame: { x0: JX[0] - 20, x1: JX[0] + 20 }, cur: null, portrait: false };
  function framing(s) {
    const open = s.junctions.map((j, k) => (j.open ? k : -1)).filter((k) => k >= 0);
    const last = open[open.length - 1];
    return { x0: JX[0] - (last === 0 ? 15 : 12), x1: JX[last] + (last === 0 ? 15 : 11), z0: last === 0 ? -13 : -10, z1: last === 0 ? 11 : 9 };
  }
  function placeCamera(f, aspect) {
    view.portrait = aspect < 0.9;
    const cx = (f.x0 + f.x1) / 2, cz = (f.z0 + f.z1) / 2;
    const yaw = view.portrait ? -1.05 : -0.18;      // portrait: Main runs bottom-left → top-right
    const pitch = view.portrait ? 0.9 : 0.86;
    const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const target = new THREE.Vector3(cx, 0, cz + (view.portrait ? 1 : 2));
    const corners = [];
    for (const x of [f.x0, f.x1]) for (const z of [f.z0, f.z1]) corners.push(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, 4, z));
    camera.aspect = aspect; camera.updateProjectionMatrix();
    let lo = 20, hi = 400;
    const top = view.portrait ? 0.62 : 0.7, bottom = view.portrait ? -0.62 : -0.62, side = 0.94;
    for (let i = 0; i < 22; i++) {
      const d = (lo + hi) / 2;
      camera.position.copy(target).addScaledVector(dir, d);
      camera.lookAt(target);
      camera.updateMatrixWorld();
      const ok = corners.every((c) => { const p = c.clone().project(camera); return p.x > -side && p.x < side && p.y < top && p.y > bottom; });
      if (ok) hi = d; else lo = d;
    }
    return { pos: target.clone().addScaledVector(dir, hi), target };
  }
  // Camera moves and the sun's climb are timed tweens that finish well inside a second, so the town is calm
  // again before the next look (an exponential glide was still drifting the whole frame seconds later).
  let camGoal = null, camNow = null, camFrom = null, camT0 = 0, sunFrom = 7, sunGoal = 7, sunT0 = 0;
  const smooth = (p) => { const q = Math.min(1, Math.max(0, p)); return q * q * (3 - 2 * q); };
 host.background=scene.background;host.fog=scene.fog;
 const anchor=i=>new THREE.Vector3(JX[i],.21,0);
 const sockets=castDefs.map(({id,at:[x,z]})=>({id,position:new THREE.Vector3(x,.16,z)}));
 function subject(visible=true){for(const w of walkers)w.p.root.visible=visible}
 function follow(time,{extent=0,hour=7,snap=false}={}){
  const dt=Math.min(.05,Math.max(0,time-view.t)),animate=!snap,ease=animate,aspectNow=camera.aspect;
  const s={junctions:JX.map((_,i)=>({open:i<=Math.max(0,extent)}))};
  view.t=time;
        if (hour !== sunGoal) { sunFrom = view.sunHour; sunGoal = hour; sunT0 = view.t; }
      if (!ease) sunFrom = sunGoal;
      view.sunHour = sunFrom + (sunGoal - sunFrom) * smooth((view.t - sunT0) / 0.5);
      const elev = 0.32 + (view.sunHour - 7) * 0.22;
      if (look === 'plain') sun.position.set(10, 120, 20);
      else if (look === 'dusk') sun.position.set(-80, 18, 30);
      else sun.position.set(70 * Math.cos(elev) + 10, 90 * Math.sin(elev) + 10, 35);
      sun.target.position.set(0, 0, 0);
  const t0=view.t;
        for (const w of walkers) {
        if (animate) { w.x += w.dir * w.speed * dt; if (w.x > X_MAX) w.x = X_MIN; if (w.x < X_MIN) w.x = X_MAX; }
        w.p.root.position.set(w.x, 0.16, w.z);
        w.p.root.rotation.y = w.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        posePerson(w.p, 'walk', 0, t0 + w.x, !animate);
      }
        const f = framing(s);
      const key = `${f.x0},${f.x1},${aspectNow.toFixed(3)}`;
      if (!camGoal || camGoal.key !== key) {
        camGoal = { key, ...placeCamera(f, aspectNow) };
        camFrom = camNow && { pos: camNow.pos.clone(), target: camNow.target.clone() }; camT0 = view.t;
      }
      if (!camNow || !animate || !camFrom) camNow = { pos: camGoal.pos.clone(), target: camGoal.target.clone() };
      else {
        const e = smooth((view.t - camT0) / 0.6);
        camNow.pos.lerpVectors(camFrom.pos, camGoal.pos, e);
        camNow.target.lerpVectors(camFrom.target, camGoal.target, e);
        if (e >= 1) camFrom = null;
      }
      camera.aspect = aspectNow; camera.updateProjectionMatrix();
      camera.position.copy(camNow.pos);
        camera.lookAt(camNow.target);
      camera.updateMatrixWorld();
      view.flash = Math.max(0, view.flash - dt * 0.9);
      // focus band on the newest junction
      const fp = camNow.target.clone().setY(0).project(camera);
      const dist = camera.position.distanceTo(camNow.target);
      scene.fog.near = dist * 1.05; scene.fog.far = dist * 2.6;
      if (look === 'dusk') scene.fog.color.set(0xd9927a);
      post.set({ focus: 0.5 + fp.y * 0.5 - 0.03, band: 0.2, amount: low ? 0.8 : 1.3, flash: animate ? view.flash : 0 });
      if (!animate || shadowTick++ % 3 === 0) renderer.shadowMap.needsUpdate = true;
 }
 follow(0,{snap:true});
 return {root:scene,follow,subject,anchor,sockets,renderFrame(){post.render(host,camera)},dispose(){
  post.dispose();sun.shadow.dispose();vox.mesh.dispose();flat.mesh.dispose();release(scene);
  host.background=background;host.fog=fog;camera.copy(saved);
  Object.assign(renderer.shadowMap,{autoUpdate,enabled,type,needsUpdate});
 }};
}