// Diorama kit: a lit, toy-like 3D set with an expressive cast, built from primitives (no model files).
// One call gives the stage; rooms, yards, props and people are added by name. Moves happen on things
// in the scene: pick() turns a click into the id of the person or prop under it.
//
//   import { createDiorama } from './diorama/diorama.js';
//   const d = createDiorama(document.querySelector('#stage'), { look: 'toon' });
//   d.room({ w: 14, d: 10, windows: [-4, 4] });
//   d.prop('counter', { x: 0, z: -2, id: 'counter' });
//   const baker = d.person('baker', { x: -2, z: 0, outfit: '#e8483a', hairStyle: 'bun', apron: '#fffdf6' });
//   d.bake();
//   requestAnimationFrame(function loop(ms) { d.update(ms / 1000); requestAnimationFrame(loop); });
//
// The page maps `three` with an import map, as the 3D engine template does.
import * as THREE from 'three';
import { LOOKS, PALETTE } from './looks.js';
import { addCast } from './cast.js';
import { addProps } from './props.js';
import { addLayout, SLOTS, AUDIT } from './layout.js';
import { createPost } from './post.js';

export { LOOKS, PALETTE, SLOTS, AUDIT };

const SHOTS = {
  landscape: { cam: [1.2, 11, 14.5], look: [0, 0.4, -1.4], fov: 32 },
  portrait: { auto: true, fov: 40, cam: [0, 24, 13], look: [0, 0, 0.2] },
};

/**
 * Creates a diorama stage inside `host` and returns the kit API.
 *
 * Args:
 *   host: Element that receives the canvas (prepended).
 *   options.look: 'toon' | 'lowpoly' | 'clay' | 'voxel'.
 *   options.palette: Colour overrides for PALETTE keys.
 *   options.shots: { landscape, portrait } camera framings: cam and look points, fov in degrees.
 *   options.width, options.height: Authored frame size; the canvas fills the host by CSS.
 */
export function createDiorama(host, { look = 'toon', palette = {}, shots = {}, width = 1440, height = 900 } = {}) {
  const L = LOOKS[look] ?? LOOKS.toon;
  const C = { ...PALETTE, ...L.palette, ...palette };
  const software = (() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    const name = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '';
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return /swiftshader|llvmpipe|software/i.test(name) && new URLSearchParams(location.search).get('quality') !== 'full';
  })();
  const lod = (segments) => Math.max(L.minSegments, Math.round(segments * L.segments * (software ? 0.5 : 1)));

  const renderer = new THREE.WebGLRenderer({ antialias: !software, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.shadowMap.enabled = !software;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.dataset.gaWorld = '';
  host.prepend(renderer.domElement);
  let shadowTick = 0;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(C.sky);
  scene.fog = new THREE.Fog(C.sky, 24, 75);
  const camera = new THREE.PerspectiveCamera(30, width / height, 0.1, 200);
  // Gradient sky dome (horizon to zenith with a sun glow); it also lights standard materials through an environment map.
  const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(C.skyTop) }, bottom: { value: new THREE.Color(C.sky) }, glow: { value: new THREE.Color(C.sun) }, sunDir: { value: new THREE.Vector3(-0.35, 0.55, -0.75).normalize() } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }',
    fragmentShader: `uniform vec3 top; uniform vec3 bottom; uniform vec3 glow; uniform vec3 sunDir; varying vec3 vDir;
      void main() { float h = clamp(vDir.y * 2.2, 0.0, 1.0); vec3 c = mix(bottom, top, pow(h, 0.8));
        c += glow * pow(max(dot(normalize(vDir), sunDir), 0.0), 24.0) * 0.6; gl_FragColor = vec4(c, 1.0); }` });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 16), skyMat);
  sky.userData.live = true; sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky);
  if (!software) {
    const pmrem = new THREE.PMREMGenerator(renderer), envScene = new THREE.Scene();
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), skyMat));
    scene.environment = pmrem.fromScene(envScene, 0.04).texture; scene.environmentIntensity = 0.45;
    pmrem.dispose();
  }
  const post = createPost(renderer, scene, camera, { software });
  const framing = { landscape: { ...SHOTS.landscape, ...shots.landscape }, portrait: { ...SHOTS.portrait, ...shots.portrait } };
  /** Portrait: aim at the people and named props and pull back just enough to fit them across the narrow screen. */
  function fitSubjects(fov, aspect) {
    const tanV = Math.tan(THREE.MathUtils.degToRad(fov / 2)), tanH = tanV * aspect;
    const fit = (list) => {
      const b = new THREE.Box3();
      for (const i of list) b.union(i.person ? new THREE.Box3().setFromObject(i.person.g) : i.box);
      const halfW = (b.max.x - b.min.x) / 2 + 0.8, halfD = (b.max.z - b.min.z) / 2 + 0.8;
      return { c: b.getCenter(new THREE.Vector3()), dist: Math.max(halfW / tanH, (halfD * 0.75 + 1.6) / tanV) + 1 };
    };
    // Everything named (people and props the player acts on) stays in frame; the audit flags a set that
    // is too wide for a phone, so the game can move things closer instead of losing them off screen.
    const { c, dist } = fit(kit.layoutItems.filter((i) => i.id || i.person));
    LOOK.set(c.x, 0.9, c.z); CAM.copy(LOOK).add(new THREE.Vector3(0, 0.78, 0.63).multiplyScalar(dist));
  }
  /** Changes the default framings; a set's own default (force false) never overrides shots the game passed in. */
  function frame(next, force = true) {
    for (const k of ['landscape', 'portrait']) if (next[k] && (force || !shots[k])) framing[k] = { ...framing[k], ...next[k] };
    view();
  }
  const CAM = new THREE.Vector3(), LOOK = new THREE.Vector3();
  let baseFov = 30;
  function view(w = host.clientWidth || width, h = host.clientHeight || height, pixelRatio = Math.min(3, devicePixelRatio || 1),
    portrait = h > w) {
    const shot = portrait ? framing.portrait : framing.landscape;
    CAM.fromArray(shot.cam); LOOK.fromArray(shot.look);
    if (portrait && shot.auto && kit.layoutItems?.some((i) => i.id || i.person)) fitSubjects(shot.fov, w / h);
    const aspect = w / h, target = portrait ? (shot.auto ? aspect : 0.9) : width / height;
    const tan = Math.tan(THREE.MathUtils.degToRad(shot.fov / 2));
    baseFov = aspect < target ? THREE.MathUtils.radToDeg(2 * Math.atan(tan * target / aspect)) : shot.fov;
    camera.aspect = aspect; camera.fov = baseFov; camera.updateProjectionMatrix();
    camera.position.copy(CAM); camera.lookAt(LOOK);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(Math.round(w), Math.round(h), false);
    post.resize(Math.round(w), Math.round(h), Math.min(2, pixelRatio));
    renderer.shadowMap.needsUpdate = true;
  }

  // ---------- materials ----------
  const ramp = new THREE.DataTexture(new Uint8Array((L.ramp ?? [255]).flatMap((v) => [v, v, v, 255])), (L.ramp ?? [255]).length, 1);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
  const cache = new Map();
  const material = (color, vertexColors = false) => {
    const key = color + (vertexColors ? ':v' : '');
    if (!cache.has(key)) {
      const base = { color: vertexColors ? '#ffffff' : color, vertexColors };
      cache.set(key, L.shading === 'toon' ? new THREE.MeshToonMaterial({ ...base, gradientMap: ramp })
        : new THREE.MeshStandardMaterial({ ...base, flatShading: L.flat, roughness: L.roughness, metalness: 0 }));
    }
    return cache.get(key);
  };
  const inkMat = new THREE.MeshBasicMaterial({ color: C.ink, side: THREE.BackSide });
  const geo = L.geometry(THREE, lod);

  /** A shaded mesh with the look's outline. Options: outline (scale), cast, receive. */
  function part(geometry, color, { outline = L.outline, cast = true, receive = true } = {}) {
    const m = new THREE.Mesh(geometry, material(color));
    m.castShadow = cast; m.receiveShadow = receive;
    if (outline) {
      const o = new THREE.Mesh(geometry, inkMat);
      if (geometry.type === 'BoxGeometry') {
        const p = geometry.parameters, t = outline * 1.1;
        o.scale.set(1 + t / p.width * 2, 1 + t / p.height * 2, 1 + t / p.depth * 2);
      } else o.scale.setScalar(1 + outline);
      m.add(o);
    }
    return m;
  }
  /** A box whose base sits at y, added to `parent` (the scene by default). */
  function box(w, h, d, color, x, y, z, { parent = scene, ...opt } = {}) {
    const m = part(geo.box(w, h, d), color, opt);
    m.position.set(x, y + h / 2, z);
    parent.add(m);
    return m;
  }

  // ---------- floating motes: sunlit dust by day, glowing fireflies at dusk and night (bloom catches them) ----------
  const motes = (() => {
    const n = software ? 40 : 180, seed = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) seed.set([Math.sin(i * 12.9898) * 0.5 + 0.5, Math.sin(i * 78.233) * 0.5 + 0.5, Math.sin(i * 39.425) * 0.5 + 0.5, Math.sin(i * 4.1414) * 0.5 + 0.5], i * 4);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { time: { value: 0 }, color: { value: new THREE.Color('#fff2c8') }, bright: { value: 0.5 }, size: { value: 7 }, box: { value: new THREE.Vector4(-11, 11, -8, 8) } },
      vertexShader: `attribute vec4 seed; uniform float time; uniform float size; uniform vec4 box; varying float vFade;
        void main() { vec3 p = vec3(mix(box.x, box.y, seed.x), 0.4 + seed.y * 4.5, mix(box.z, box.w, seed.z));
          p += vec3(sin(time * 0.3 + seed.w * 20.0), sin(time * 0.5 + seed.x * 17.0) * 0.6, cos(time * 0.25 + seed.y * 13.0)) * 0.9;
          vFade = 0.5 + 0.5 * sin(time * (1.0 + seed.w * 2.0) + seed.z * 30.0);
          vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = size * (0.6 + seed.w) * 20.0 / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 color; uniform float bright; varying float vFade;
        void main() { float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(color * bright * vFade * a, a); }` });
    const pts = new THREE.Points(g, mat); pts.userData.live = true; pts.frustumCulled = false; scene.add(pts);
    return {
      mode(name) {
        const fly = name === 'fireflies';
        mat.uniforms.color.value.set(fly ? '#d8ff7a' : '#fff2c8'); mat.uniforms.bright.value = fly ? 3.2 : 0.45; mat.uniforms.size.value = fly ? 6 : 5;
      },
      area(x0, x1, z0, z1) { mat.uniforms.box.value.set(x0, x1, z0, z1); },
      update(t, reduced) { mat.uniforms.time.value = reduced ? 0 : t; },
    };
  })();

  // ---------- lights and mood ----------
  const hemi = new THREE.HemisphereLight(C.skyLight, C.groundLight, L.hemi);
  const sun = new THREE.DirectionalLight(C.sun, L.sun);
  sun.position.set(-6, 14, 9); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 14, bottom: -14, near: 1, far: 44 });
  sun.shadow.bias = -0.0008; sun.shadow.radius = 4;
  scene.add(hemi, sun);
  const spot = new THREE.SpotLight('#cfe0ff', 0, 16, 0.34, 0.5, 1);
  spot.visible = false; scene.add(spot, spot.target);
  const day = { hemi: hemi.intensity, sun: sun.intensity, sky: hemi.color.clone(), ground: hemi.groundColor.clone(),
    sunColor: sun.color.clone(), bg: scene.background.clone(), top: new THREE.Color(C.skyTop), post: { ...post.settings, gain: post.settings.gain.clone() } };
  // Each mood sets lights, sky, fog and the grade (exposure, bloom threshold, colour gain).
  const MOODS = {
    gold: { hemi: 1.25, sun: 1.17, sky: '#fff0c2', sunColor: '#ffe2a0', bg: '#ffe0b0', top: '#f7b98a', gain: [1.07, 1.0, 0.9], bloom: 0.6 },
    dusk: { hemi: 0.45, sun: 0.25, sky: '#5d6b8f', ground: '#3c3550', sunColor: '#8fa3d6', bg: '#e39a7d', top: '#2b3350',
      gain: [0.95, 0.95, 1.08], bloom: 0.9, threshold: 0.65, motes: 'fireflies' },
    night: { hemi: 0.3, sun: 0.12, sky: '#3a4a7a', ground: '#1e2236', sunColor: '#a8b8ff', bg: '#26305a', top: '#0b1022',
      gain: [0.9, 0.95, 1.12], bloom: 1.1, threshold: 0.5, exposure: 1.25, motes: 'fireflies' },
  };
  const glowing = [];
  /** Sets the lighting mood: 'day', 'gold', 'dusk' or 'night'. Dusk and night can pin a spotlight on a target. */
  function mood(name = 'day', { spotOn } = {}) {
    const m = MOODS[name] ?? {};
    hemi.intensity = day.hemi * (m.hemi ?? 1); sun.intensity = day.sun * (m.sun ?? 1);
    hemi.color.set(m.sky ?? day.sky); hemi.groundColor.set(m.ground ?? day.ground);
    sun.color.set(m.sunColor ?? day.sunColor); scene.background.set(m.bg ?? day.bg);
    skyMat.uniforms.bottom.value.set(m.bg ?? day.bg); skyMat.uniforms.top.value.set(m.top ?? day.top); skyMat.uniforms.glow.value.set(m.sunColor ?? day.sunColor);
    scene.fog.color.set(m.bg ?? day.bg);
    Object.assign(post.settings, { bloom: m.bloom ?? day.post.bloom, threshold: m.threshold ?? day.post.threshold, exposure: m.exposure ?? day.post.exposure });
    post.settings.gain.set(...(m.gain ?? day.post.gain.toArray()));
    motes.mode(m.motes ?? 'dust');
    for (const g of glowing) g.material.opacity = name === 'night' || name === 'dusk' ? 0.9 : 0.25;
    spot.visible = Boolean(spotOn); spot.intensity = spotOn ? 60 : 0;
    if (spotOn) { const v = positionOf(spotOn); spot.position.set(v.x, 9, v.z + 1.6); spot.target.position.copy(v); }
    renderer.shadowMap.needsUpdate = true;
  }

  // ---------- picking ----------
  const pickables = new Map();
  const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2();
  /** Registers an object so pick() can return `id` for a click on it. */
  function pickable(id, object) { object.userData.pick = id; pickables.set(id, object); return object; }
  /** Returns the id of the registered person or prop under a client point, or null. */
  function pick(clientX, clientY) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set((clientX - r.left) / r.width * 2 - 1, -(clientY - r.top) / r.height * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    for (const hit of raycaster.intersectObjects([...pickables.values()].filter((o) => o.visible), true)) {
      for (let o = hit.object; o; o = o.parent) if (o.userData.pick) return o.userData.pick;
    }
    return null;
  }
  const marker = new THREE.Group();
  {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.8, 40), new THREE.MeshBasicMaterial({ color: C.accent2, transparent: true }));
    const edge = new THREE.Mesh(new THREE.RingGeometry(0.8, 0.88, 40), new THREE.MeshBasicMaterial({ color: C.ink }));
    for (const r of [ring, edge]) { r.rotation.x = -Math.PI / 2; marker.add(r); }
    marker.position.y = 0.03; marker.visible = false; scene.add(marker);
  }
  let marked = null;
  /** Rings the floor under a person or prop (hover or selection); pass null to clear. */
  function highlight(id) {
    marked = id && pickables.get(id) ? id : null;
    marker.visible = Boolean(marked);
    if (marked) { const v = positionOf(marked); marker.position.set(v.x, 0.03, v.z); const s = pickables.get(marked).userData.ring ?? 1; marker.scale.setScalar(s); }
  }

  // ---------- baking (static set merged into a few meshes) ----------
  const baked = material('#ffffff', true);
  function merged(parts, colored) {
    let vertices = 0, indices = 0;
    for (const { g } of parts) { vertices += g.attributes.position.count; indices += g.index ? g.index.count : g.attributes.position.count; }
    const position = new Float32Array(vertices * 3), normal = new Float32Array(vertices * 3), index = new Uint32Array(indices);
    const color = colored ? new Float32Array(vertices * 3) : null;
    let v = 0, i = 0;
    for (const { g, rgb } of parts) {
      const n = g.attributes.position.count;
      position.set(g.attributes.position.array, v * 3); normal.set(g.attributes.normal.array, v * 3);
      if (color) for (let k = 0; k < n; k++) color.set(rgb, (v + k) * 3);
      if (g.index) for (const x of g.index.array) index[i++] = x + v;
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
  /** Merges rigid, untextured parts under `root` (except `skip` subtrees) into few draw calls. */
  function bake(root = scene, skip = new Set()) {
    root.updateMatrixWorld(true);
    const inv = root.matrixWorld.clone().invert(), rel = new THREE.Matrix4();
    const lit = { cast: [], still: [] }, ink = [], used = [];
    (function walk(node) {
      if (skip.has(node) || node.userData.live) return;
      if (node !== root && node.userData.pick) { bake(node); return; }
      const ownMaterial = node.isMesh && node.visible && (node.material === inkMat ||
        (!node.material.map && !node.material.transparent && node.material !== baked && [...cache.values()].includes(node.material)));
      if (ownMaterial) {
        rel.multiplyMatrices(inv, node.matrixWorld);
        const g = node.geometry.clone().applyMatrix4(rel);
        if (g.attributes.uv) g.deleteAttribute('uv');
        if (node.material === inkMat) ink.push({ g });
        else (node.castShadow ? lit.cast : lit.still).push({ g, rgb: node.material.color.toArray() });
        used.push(node);
      }
      for (const child of [...node.children]) walk(child);
    })(root);
    for (const node of used) {
      const kids = node.children.filter((c) => !used.includes(c));
      node.removeFromParent();
      for (const kid of kids) { root.attach(kid); }
    }
    for (const [key, parts] of Object.entries(lit)) {
      if (!parts.length) continue;
      const m = new THREE.Mesh(merged(parts, true), baked);
      m.castShadow = key === 'cast'; m.receiveShadow = true; root.add(m);
    }
    if (ink.length) root.add(new THREE.Mesh(merged(ink, false), inkMat));
    renderer.shadowMap.needsUpdate = true;
  }

  // ---------- effects ----------
  const confetti = [];
  {
    const g = new THREE.PlaneGeometry(0.3, 0.18);
    const colours = [C.accent2, C.accent, '#7fb5a9', '#ffffff', '#6fb7e8', '#f08c7e'];
    for (let i = 0; i < 120; i++) {
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: colours[i % colours.length], side: THREE.DoubleSide }));
      const sx = Math.sin(i * 12.9898) * 43758.5453, sz = Math.sin(i * 78.233) * 12345.678;
      m.userData = { live: true, x: -7 + (sx - Math.floor(sx)) * 14, z: -5 + (sz - Math.floor(sz)) * 10, off: i * 0.37, spin: 1 + (i % 5) * 0.6 };
      m.visible = false; scene.add(m); confetti.push(m);
    }
  }
  const sparkles = [];
  for (let i = 0; i < 14; i++) {
    const s = part(new THREE.OctahedronGeometry(0.16), i % 2 ? C.accent2 : '#ffffff', { outline: L.outline ? 0.15 : 0 });
    s.userData.live = true; s.visible = false; scene.add(s); sparkles.push(s);
  }
  let punchT = 0, shakeT = 0, sparkleT = 0, sparkleAt = new THREE.Vector3(), party = false;

  // ---------- anchors ----------
  const v = new THREE.Vector3();
  const project = (x, y, z) => { v.set(x, y, z).project(camera); return [v.x * 0.5 + 0.5, -v.y * 0.5 + 0.5]; };
  function positionOf(target) {
    const o = typeof target === 'string' ? (cast.people[target]?.g ?? pickables.get(target)) : target.g ?? target;
    return o.getWorldPosition(new THREE.Vector3());
  }

  const kit = {
    THREE, C, look, scene, camera, renderer, software, post, lod, geo, pickables, part, box, material, pickable, pick, highlight, bake, mood, view, frame,
    project, positionOf,
    /** Normalised screen point above a person (for speech) or a prop. */
    anchor(target, extra = 0) {
      const p = typeof target === 'string' ? cast.people[target] : target;
      if (p?.g) { const w = positionOf(p); return project(w.x, p.tagY + extra + (p.g.position.y - p.base), w.z); }
      const w = positionOf(target); const top = (pickables.get(target)?.userData.height ?? 1.5) + extra;
      return project(w.x, w.y + top, w.z);
    },
    /** Camera push toward a point for a beat; shake rattles the frame. */
    punch(at) { punchT = 1; if (at) kit.punchAt = positionOf(at); },
    shake(amount = 1) { shakeT = amount; },
    sparkle(at) { sparkleT = 1; sparkleAt = positionOf(at); },
    celebrate(on = true) { party = on; for (const c of confetti) c.visible = on; },
  };
  Object.assign(kit, addLayout(kit));
  const cast = addCast(kit, L);
  const props = addProps(kit, L);
  Object.assign(kit, cast, props);
  const setStage = kit.setStage;
  kit.setStage = (st) => { setStage(st); motes.area(st.x0, st.x1, st.z0, st.z1); };
  /** Merges the static set; grass and other scattered decor are placed first, clear of everything registered. */
  kit.bake = (...args) => { props.finish(); return bake(...args); };
  /** Adds a person (see cast.js). With `slot` ('behind:counter', 'front:counter', 'beside:oven', 'floor'...) the kit picks the spot. */
  kit.person = function person(id, o = {}) {
    let { slot, ...rest } = o;
    if (slot) {
      const probe = new THREE.Mesh(geo.box(0.84 * (rest.scale ?? 1), 2.6, 0.84 * (rest.scale ?? 1)));
      probe.geometry.translate(0, 1.3, 0); probe.userData.person = true;
      const s = kit.spot(slot, probe, { ry: rest.ry });
      rest = { ...rest, x: s.x, z: s.z, ry: s.ry };
    }
    const p = cast.person(id, rest);
    kit.register({ id, kind: 'person', person: p });
    return p;
  };

  /** Advances people, props and effects to time t (seconds) and draws a frame. */
  kit.update = function update(t, dt = 1 / 60, reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches) {
    dt = Math.max(0, dt);
    cast.animate(t, dt, reducedMotion);
    props.animate(t, dt, reducedMotion);
    for (const c of confetti) {
      if (!c.visible) continue;
      const { x, z, off, spin } = c.userData;
      const fall = reducedMotion ? off % 5 : (t * 1.6 + off) % 5;
      c.position.set(x + (reducedMotion ? 0 : Math.sin(t * spin + off) * 0.3), 6.2 - fall * 1.2, z);
      c.rotation.set(reducedMotion ? off : t * spin * 2 + off, reducedMotion ? off * 2 : t * spin + off, 0);
    }
    if (party && !reducedMotion) for (const p of cast.crowd()) if (p.bounce <= 0 && Math.random() < dt * 1.2) p.bounce = 1;
    sparkleT = reducedMotion ? 0 : Math.max(0, sparkleT - dt * 0.8);
    sparkles.forEach((s, i) => {
      s.visible = sparkleT > 0;
      const a = i / 14 * Math.PI * 2 + t, r = 1.2 + (1 - sparkleT) * 1.2;
      s.position.set(sparkleAt.x + Math.cos(a) * r, 2.4 + Math.sin(a) * r * 0.7, sparkleAt.z); s.rotation.y = t * 4;
    });
    if (marker.visible && !reducedMotion) marker.children[0].material.opacity = 0.7 + Math.sin(t * 5) * 0.3;
    punchT = Math.max(0, punchT - dt * 2.5); shakeT = Math.max(0, shakeT - dt * 3);
    const k = reducedMotion ? 0 : punchT * punchT;
    camera.position.copy(CAM);
    if (k && kit.punchAt) camera.position.lerp(new THREE.Vector3(kit.punchAt.x + 2, 8, kit.punchAt.z + 7), k * 0.25);
    if (!reducedMotion && shakeT) {
      camera.position.x += (Math.random() - 0.5) * shakeT * 0.5; camera.position.y += (Math.random() - 0.5) * shakeT * 0.5;
    }
    camera.lookAt(LOOK);
    if (shadowTick++ % 3 === 0) renderer.shadowMap.needsUpdate = true;
    motes.update(t, reducedMotion);
    post.render(t);
  };

  view(width, height, 1, false);
  return kit;
}
