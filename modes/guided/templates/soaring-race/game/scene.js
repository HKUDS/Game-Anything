import * as THREE from './assets/three/three.module.js';
import art from './art-settings.js';
import { bindLook, newLook, profile, sampleEvent, sceneEvent } from './art-look.js';

const X = 0.32;
const Y = 0.75;
const Z = 0.85;
const TAU = Math.PI * 2;
const lerp = THREE.MathUtils.lerp;
const limit = THREE.MathUtils.clamp;
const fraction = (n) => n - Math.floor(n);
const hash = (index, salt) => fraction(Math.sin(index * 39.47 + (salt + art.seed) * 71.29) * 42371.831);
const paletteRoles = ['sky', 'surface', 'ink', 'accent', 'on-accent', 'danger', 'success', 'mid', 'night', 'ground'];
const terrainDressing = {
  kiln: { width: 430, elevation: 360, density: 51 },
  glasshouse: { width: 480, elevation: 300, density: 62 },
  snow: { width: 580, elevation: 610, density: 30 },
};
const tailShape = {
  forked: { root: -8, tip: -28, span: 73, tail: [ -15, 15 ] },
  straight: { root: -14, tip: -9, span: 81, tail: [ 0 ] },
  swept: { root: -10, tip: -47, span: 61, tail: [ -11, 11 ] },
};

function shape(points, depth) {
  const path = new THREE.Shape();
  points.forEach(([x, y], i) => i ? path.lineTo(x, y) : path.moveTo(x, y));
  path.closePath();
  const geometry = new THREE.ExtrudeGeometry(path, { depth, bevelEnabled: false });
  geometry.rotateX(Math.PI / 2);
  return geometry;
}

function wing(look, id, color, trim, ink, version) {
  const g = new THREE.Group();
  const { root, tip, span, tail } = tailShape[version];
  let part = 0;
  const mesh = (geometry, paint) => look.entity({ id: id + '-' + part++, role: 'wing', geometry, color: paint, parent: g });
  if (profile.model === 'block') {
    const block = (at, size, paint) => look.entity({ id: id + '-' + part++, role: 'wing', form: 'box', at, size, color: paint, parent: g });
    block([-7, 0, 0], [96, 12, 13], color);
    block([43, 0, 0], [16, 9, 10], trim);
    block([16, 7, 0], [26, 6, 10], ink);
    for (const side of [-1, 1]) {
      block([2, 0, side * 21], [33, 5, 44], color);
      block([-10, 0, side * 47], [26, 4, 28], color);
      block([-19, 0, side * 67], [20, 4, 16], trim);
      block([-51, 5, side * 14], [22, 8, 20], trim);
    }
    block([-56, 12, 0], [13, 18, 8], color);
    g.rotation.order = 'YXZ';
    return g;
  }
  const sides = profile.model === 'facet' ? 5 : 9;
  const hull = mesh(new THREE.CylinderGeometry(6.5, 2, 90, sides), color);
  hull.rotation.z = -Math.PI / 2;
  hull.position.x = -9;
  const nose = mesh(new THREE.ConeGeometry(6.5, 23, sides), trim);
  nose.rotation.z = -Math.PI / 2;
  nose.position.x = 44;
  const cockpit = mesh(new THREE.IcosahedronGeometry(8, profile.model === 'facet' ? 0 : 1), ink);
  cockpit.scale.set(2.6, 1, 0.72);
  cockpit.position.set(17, 5, 0);
  const foil = (spanOffset, a, b) => shape([[a + 27, 0], [a - 12, 0], [b - 8, spanOffset], [b + 8, spanOffset]], 3);
  for (const side of [-1, 1]) {
    const plane = mesh(foil(span, root, tip), color);
    plane.scale.z = side;
    const stripe = mesh(foil(18, tip + 1, tip), trim);
    stripe.position.set(0, 0.6, side * (span - 17));
    stripe.scale.z = side;
    stripe.scale.x = 0.55;
    stripe.position.x = tip * 0.45;
  }
  const stabilizer = mesh(shape([[-37, -23], [-56, -18], [-60, 18], [-39, 23]], 2.6), trim);
  stabilizer.position.y = 3;
  for (const z of tail) {
    const fin = mesh(shape([[0, 0], [-23, 0], [-22, 19], [-12, 15]], 3), trim);
    fin.rotation.x = -Math.PI / 2;
    fin.position.set(-36, 3, z);
  }
  g.rotation.order = 'YXZ';
  return g;
}

export function createScene(canvas, R) {
  const css = getComputedStyle(document.documentElement);
  const colors = Object.fromEntries(paletteRoles.map((key) => [key, new THREE.Color(css.getPropertyValue('--ga-' + key).trim())]));
  const tint = (a, b, amount) => colors[a].clone().lerp(colors[b], amount);
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, powerPreference: 'low-power' });
  renderer.setClearColor(colors.sky, 0);
  const scene = new THREE.Scene();
  const look = bindLook(newLook(THREE, scene));
  const world = look.background({ role: 'world', recipe: true });
  const camera = new THREE.PerspectiveCamera(44, 1, 5, 14500);
  const stage = canvas.closest('[data-ga-world]') ?? canvas.parentElement;
  const instruments = stage.querySelector('#stats');
  const deck = stage.querySelector('.grips');
  let width = 0;
  let height = 0;
  let instanceCount = 0;
  const fog = new THREE.Fog(colors.sky, 1550, 7560);
  scene.fog = fog;
  const hemisphere = new THREE.HemisphereLight(world.fill, world.shade, world.fillPower);
  const sunlight = new THREE.DirectionalLight(world.key, world.keyPower);
  sunlight.position.set(-480, 740, 300);
  scene.add(hemisphere, sunlight);

  const material = (color, properties) => look.tile({
    role: 'terrain', color, properties, recipe: true, unlit: art.render === 'contour' && !profile.ramp,
  }).material;

  const me = wing(look, 'pilot', colors.surface, colors.accent, colors.ink, art.wing);
  const rival = wing(look, 'rival', tint('surface', 'sky', 0.35), colors.danger, colors.ink, 'straight');
  rival.scale.setScalar(0.76);
  const lineGuide = new THREE.Mesh(new THREE.RingGeometry(31, 36, 48),
    new THREE.MeshBasicMaterial({ color: colors.surface, side: THREE.DoubleSide, forceSinglePass: true,
      transparent: true, opacity: 0.45, depthWrite: false }));
  lineGuide.rotation.x = -Math.PI / 2;
  scene.add(me, rival, lineGuide);

  const sun = new THREE.Mesh(new THREE.CircleGeometry(160, 72),
    new THREE.MeshBasicMaterial({ color: colors['on-accent'], fog: false }));
  scene.add(sun);
  const glyphs = {
    faster: [['accent', 1, 0], ['accent', 1, -18]],
    slower: [['danger', -1, 0], ['danger', -1, -18]],
    steeper: [['success', 1, -18]],
    shallower: [['surface', -1, 9]],
    wait: [['on-accent', 1, 0], ['on-accent', 1, 0]],
  };
  const glyphMeshes = Object.fromEntries(Object.entries(glyphs).map(([id, parts]) => {
    const g = new THREE.Group();
    for (const [color, direction, offset] of parts) {
      // Hold draws two level bars: the trim is set and the wing keeps its line.
      const geometry = id === 'steeper' ? new THREE.RingGeometry(21, 27, 32, 1, 0.5, 5) :
        id === 'wait' ? shape([[-19, -3], [19, -3], [19, 3], [-19, 3]], 1) :
          shape([[0, -11], [12, 0], [0, 11], [10, 11], [22, 0], [10, -11]], 1);
      if (id !== 'steeper') geometry.rotateX(-Math.PI / 2);
      const mark = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: colors[color], side: THREE.DoubleSide }));
      mark.position.x = offset;
      if (id === 'wait') mark.position.y = g.children.length ? -10 : 10;
      mark.scale.x = direction;
      g.add(mark);
    }
    g.visible = false;
    scene.add(g);
    return [id, g];
  }));

  const plume = (isLocal = false) => {
    const group = new THREE.Group();
    const mist = new THREE.MeshBasicMaterial({ color: tint('sky', 'surface', 0.49),
      transparent: true, opacity: 0.15, depthWrite: false });
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.93, 0.28, 1, 12, 1, true), mist);
    if (!isLocal) group.add(column);
    const ringGeometry = new THREE.RingGeometry(0.935, 1, 24);
    ringGeometry.rotateX(-Math.PI / 2);
    const bands = Array.from({ length: isLocal ? 2 : 5 }, () => {
      const ring = new THREE.Mesh(ringGeometry, new THREE.MeshBasicMaterial({
        color: isLocal ? colors['on-accent'] : colors.success,
        transparent: true, depthWrite: false, opacity: 0.4, side: THREE.DoubleSide, forceSinglePass: true,
      }));
      group.add(ring);
      return ring;
    });
    const cap = new THREE.Mesh(new THREE.IcosahedronGeometry(1, art.render === 'cel' ? 0 : 1), material(colors.surface));
    if (!isLocal) group.add(cap);
    group.visible = false;
    scene.add(group);
    return { group, column, bands, cap };
  };
  const columns = Array.from({ length: 8 }, () => plume());
  const localLift = plume(true);
  const course = new THREE.Group();
  let courseLook;
  scene.add(course);
  const scenery = profile.model === 'block' ? 'glasshouse' : art.scenery;
  const terrain = terrainDressing[scenery];

  function landHeight(S, x, z) {
    const dist = Math.abs(z);
    const lateral = Math.pow(Math.min(1.7, dist / (terrain.width * 2.6)), 1.6);
    const roll = Math.sin(x / 783 + z / 2241 + art.seed) * 0.28 +
      Math.cos(x / 2480 - z / 722) * 0.19 + 0.6;
    return (R.ground(S.terrain, x) + terrain.elevation * lateral * roll) * Y;
  }

  function buildTerrain(S) {
    const step = 185;
    const c = terrain.width;
    const edges = [-9 * c, -6 * c, -4 * c, -2.55 * c, -1.4 * c, -c, -0.55 * c, -0.26 * c,
      0, 0.26 * c, 0.62 * c, c, 1.48 * c, 2.15 * c, 3.2 * c, 4.7 * c, 6.5 * c, 9 * c];
    const positions = [], fills = [], seam = [], paths = [];
    const materialColors = [
      tint('ground', 'mid', 0.25), tint('ground', 'night', 0.19), tint('ground', 'surface', 0.35),
      tint('mid', 'ground', 0.28), tint('ground', 'sky', 0.34), tint('ground', 'accent', 0.20),
      tint('ground', 'surface', 0.61), tint('ground', 'night', 0.37),
    ];
    const point = (x, z) => [x * X, landHeight(S, x, z), z * Z];
    const face = (a, b, c, color) => {
      positions.push(...a, ...b, ...c);
      for (let i = 0; i < 3; i++) fills.push(color.r, color.g, color.b);
    };
    for (let x = -2200, i = 0; x < S.goal + 7500; x += step, i++) {
      for (let j = 0; j < edges.length - 1; j++) {
        const a = point(x, edges[j]), b = point(x + step, edges[j]);
        const c = point(x, edges[j + 1]), d = point(x + step, edges[j + 1]);
        const index = Math.floor(hash(Math.floor(i / 3) + j * 19, 13) * materialColors.length);
        const color = materialColors[index];
        face(a, c, b, color);
        face(c, d, b, art.render === 'contour' ? color : materialColors[(index + (i + j) % 2) % materialColors.length]);
        if (art.render === 'contour' && j % 2 === 0) seam.push(...a, ...b);
      }
      const roadZ = -68 + 16 * Math.sin(x / 650);
      const nextZ = -68 + 16 * Math.sin((x + step) / 650);
      for (const [p, q] of [[point(x, roadZ), point(x + step, nextZ)], [point(x, roadZ - 15), point(x + step, nextZ - 15)]]) {
        paths.push(p[0], p[1] + 2, p[2], q[0], q[1] + 2, q[2]);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(fills, 3));
    geometry.computeVertexNormals();
    course.add(new THREE.Mesh(geometry, material(new THREE.Color(1, 1, 1), { vertexColors: true })));
    const lines = (points, color, opacity) => {
      const data = new THREE.BufferGeometry();
      data.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
      course.add(new THREE.LineSegments(data, new THREE.LineBasicMaterial({ color, transparent: true, opacity })));
    };
    lines(paths, colors.surface, 0.58);
    if (seam.length) lines(seam, colors.ink, 0.22);
  }

  function instanced(id, geometry, color, placements) {
    if (!placements.length) { geometry.dispose(); return; }
    const mesh = courseLook.background({ role: 'landmark', id, geometry, color, capacity: placements.length });
    mesh.count = placements.length;
    mesh.frustumCulled = true;
    const pivot = new THREE.Object3D();
    placements.forEach(({ x, y, z, sx, sy, sz, heading }, index) => {
      pivot.position.set(x, y, z);
      pivot.scale.set(sx, sy, sz);
      pivot.rotation.y = heading;
      pivot.updateMatrix();
      mesh.setMatrixAt(index, pivot.matrix);
    });
    mesh.computeBoundingSphere();
    mesh.onBeforeRender = () => { instanceCount += mesh.count; };
  }

  function dress(S) {
    const bases = [], tops = [], needles = [], vents = [];
    const put = (list, x, z, sx, sy, sz, elevation = 0, heading = 0) => {
      list.push({ x: x * X, y: landHeight(S, x, z) + sy / 2 + elevation, z: z * Z, sx, sy, sz, heading });
    };
    for (const [i, source] of S.sources.entries()) {
      if (source.x > S.goal + 3400) break;
      const x = source.x;
      const z = (i % 2 ? -1 : 1) * (122 + hash(i, 11) * 96);
      // Landmark silhouette follows both the art slot and the source category.
      const category = ['village', 'field', 'slope'].indexOf(source.kind);
      if (scenery === 'kiln') {
        for (let j = 0; j < 3; j++) {
          const along = x + j * 120 - 105;
          put(bases, along, z + j * 29, 48 + category * 8, 20, 50);
          put(tops, along, z + j * 29, 58, 16, 56, 19, Math.PI / 4);
        }
        put(vents, x + 70, z - 29, 11, 78 + category * 13, 11);
        put(vents, x - 70, z + 30, 10, 61 + category * 9, 10);
      } else if (scenery === 'glasshouse') {
        for (let j = 0; j < 3; j++) {
          put(bases, x + j * 90 - 87, z + j * 100, 66, 20, 76);
          put(tops, x + j * 90 - 87, z + j * 100, 71, 28 + category * 3, 83, 18, Math.PI / 4);
        }
        put(vents, x + 50, z - 26, 11, 37, 11);
      } else {
        put(needles, x, z, 67, 78 + category * 21, 56, 0, i * 0.8);
        put(needles, x + 165, z + 102, 80, 58, 74, 0, i * 1.1);
        put(tops, x - 95, z - 45, 96, 46, 65, 0, i * 0.4);
      }
    }
    for (let i = 0; i < terrain.density; i++) {
      const x = (S.goal + 4300) * hash(i, 17) - 890;
      const z = (i % 2 ? -1 : 1) * (290 + hash(i, 19) * terrain.width * 1.7);
      const size = 10 + hash(i, 23) * 22;
      put(needles, x, z, size, size * (scenery === 'snow' ? 1.8 : 2.5), size, 0, i);
      if (scenery === 'glasshouse') {
        put(needles, x + 50, z + 29, size * 0.8, size * 2.3, size * 0.8, 0, i);
        put(needles, x + 110, z + 35, size, size * 2.6, size, 0, i);
      }
    }
    instanced('bases', new THREE.BoxGeometry(), tint('surface', 'mid', 0.36), bases);
    instanced('roofs', profile.model === 'block' ? new THREE.BoxGeometry() : new THREE.ConeGeometry(0.68, 1, 4), tint('accent', 'sky', scenery === 'glasshouse' ? 0.58 : 0.16), tops);
    instanced('vents', new THREE.CylinderGeometry(0.7, 1, 1, 7), tint('ink', 'mid', 0.49), vents);
    instanced('trees', profile.model === 'block' ? new THREE.BoxGeometry() : new THREE.ConeGeometry(0.75, 1, scenery === 'snow' ? 5 : 6),
      tint('night', 'mid', 0.30), needles);
  }

  function gate(S) {
    const base = R.ground(S.terrain, S.goal) * Y;
    const gate = new THREE.Group();
    const bar = colors.accent;
    const light = colors.surface;
    let gatePart = 0;
    function block(dims, pos, color) {
      courseLook.hint({ role: 'signal', id: 'gate-' + gatePart++, geometry: new THREE.BoxGeometry(...dims), color,
        parent: gate, at: pos });
    }
    for (const z of [-108, 108]) {
      block([35, 180, 34], [0, 90, z], bar);
      block([43, 25, 41], [0, 161, z], light);
      block([55, 15, 47], [0, 179, z], bar);
    }
    block([32, 22, 251], [0, 174, 0], bar);
    for (let j = -4; j <= 4; j++) block([36, 12, 13], [0, 174, j * 21], j % 2 ? bar : light);
    gate.position.set(S.goal * X, base, 0);
    course.add(gate);
  }

  let stageKey;
  let cloudState;
  let cloudTick = -1;
  let clouds = [];
  const focus = new THREE.Vector3();
  function layout(S) {
    const key = S.seed + ':' + S.day;
    if (stageKey === key) return;
    stageKey = key;
    const resources = new Set();
    course.traverse((child) => {
      if (child.geometry) resources.add(child.geometry);
      if (child.material?.isLineBasicMaterial) resources.add(child.material);
    });
    for (const resource of resources) resource.dispose();
    courseLook?.dispose();
    course.clear();
    courseLook = newLook(THREE, course);
    buildTerrain(S);
    dress(S);
    gate(S);
  }

  function place(obj, state, target, u, isRival = false) {
    const heading = (g) => g.bank ? Math.atan2(-Math.sin(g.th) * Z, Math.cos(g.th) * X) : 0;
    const from = heading(state), to = heading(target);
    const angle = Math.atan2(Math.sin(to - from), Math.cos(to - from));
    obj.position.set(lerp(state.x, target.x, u) * X, lerp(state.h, target.h, u) * Y, lerp(state.z, target.z, u) * Z);
    if (isRival) obj.position.z -= 58;
    obj.rotation.y = -from - angle * u;
    obj.rotation.x = lerp(R.BANKS[state.bank], R.BANKS[target.bank], u) * Math.PI / 180 * 0.72;
    obj.rotation.z = limit((state.v - target.v) * u * 0.002, -0.23, 0.15);
  }

  function paintPlume(view, cloud, S, time) {
    view.group.visible = Boolean(cloud);
    if (!cloud) return;
    const origin = landHeight(S, cloud.x, 0);
    const top = Math.max(origin + 130, S.cloudbase * Y - 48);
    const rise = top - origin;
    const size = 21 + cloud.size * 16;
    view.group.position.set(cloud.x * X, origin, 0);
    view.column.scale.set(size, rise, size * 1.68);
    view.column.position.y = rise / 2;
    view.cap.position.y = rise + 15;
    view.cap.scale.set(size * 1.14, size * 0.25, size * 0.73);
    for (const [index, ring] of view.bands.entries()) {
      const progress = fraction(index / view.bands.length + time * 0.22 + 0.10);
      const spread = size * (0.42 + progress * 0.69);
      ring.position.y = rise * progress;
      ring.scale.set(spread, 1, spread * 1.7);
      ring.material.opacity = (cloud.stage === 'decaying' ? 0.43 : 0.66) * Math.sin(Math.PI * progress);
    }
  }

  let pixelRatio;
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const phone = w < 680;
    const dpr = Math.min(devicePixelRatio || 1, phone ? 1.25 : 1.5, Math.sqrt(720_000 / (w * h)));
    if (w === width && h === height && dpr === pixelRatio) return;
    width = w;
    height = h;
    pixelRatio = dpr;
    renderer.setDrawingBufferSize(width, height, dpr);
    camera.aspect = width / Math.max(1, height);
    camera.fov = phone ? 54 : 44;
    camera.updateProjectionMatrix();
  }

  // Witness of the frame just painted: where the player's wing sits on screen and how it answers
  // the last stick input. Coordinates are CSS pixels inside the world stage.
  const box = new THREE.Box3();
  const corner = new THREE.Vector3();
  const anchor = new THREE.Vector3();
  const poses = { faster: 'work', slower: 'work', steeper: 'react', shallower: 'react', wait: 'walk' };
  let witness = { actors: [], subjects: [] };
  function witnessFrame(S, age, action, revision) {
    const origin = stage.getBoundingClientRect(), frame = canvas.getBoundingClientRect();
    box.setFromObject(me);
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(camera);
      const x = (corner.x + 1) / 2 * frame.width + frame.left - origin.left;
      const y = (1 - corner.y) / 2 * frame.height + frame.top - origin.top;
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
    const height = bottom - top, width = right - left, cx = (left + right) / 2;
    const state = S.status === 'won' ? 'celebrate' : S.status === 'lost' ? 'fail'
      : action && age < 420 ? poses[action] ?? 'react' : 'idle';
    witness = {
      actors: [{ id: 'glider', role: 'player', state, x: cx, y: top, height, revision, action }],
      subjects: [{ id: 'glider', kind: 'actor', layer: canvas, height, contact: null,
        bounds: { x: left + origin.left, y: top + origin.top, width, height },
        face: { x: cx - width * 0.12 + origin.left, y: top + origin.top, width: width * 0.24, height: height * 0.4 },
        root: { x: cx + origin.left, y: bottom + origin.top } }],
    };
  }
  window.__GA_LIFE__ = () => ({ actors: witness.actors });
  window.__GA_ART_STAGE__ = () => ({ scene: art.scenery, subjects: witness.subjects });

  let lastRevision, feedback;
  function draw({ S, prev, age, motion, elapsed, move: action, moveAge, revision = 0 }) {
    layout(S);
    resize();
    const phone = width < 680;
    const u = motion ? limit(age / R.TICK_MS, 0, 1) : 1;
    const t = motion ? elapsed / 1000 : 0;
    place(me, prev, S, u);
    place(rival, prev.rival, S.rival, u, true);
    rival.visible = !['out', 'home'].includes(S.rival.mode);
    const position = me.position;
    if (lastRevision !== revision || !action) {
      lastRevision = revision;
      feedback = action ? sceneEvent('trim-' + revision, 'state-change', 'wing', position.x, position.y, position.z) : null;
    }
    const cue = feedback && sampleEvent(feedback, moveAge, !motion);
    const [dx, dy, dz] = art.camera;
    const active = motion && moveAge < 320 && action;
    if (active && (action === 'faster' || action === 'slower')) me.rotation.z += Math.sin(moveAge / 320 * Math.PI) * (action === 'faster' ? -0.14 : 0.13);
    if (motion && age < 360 && S.events.some(({ k }) => k === 'stall')) me.rotation.z -= 0.22 * Math.sin(age / 360 * Math.PI);
    const rumble = active && action !== 'wait' ? 4.2 * Math.sin(moveAge / 27) * (1 - moveAge / 320) : 0;
    focus.copy(position);
    const end = S.status !== 'playing';
    camera.position.set(position.x + dx * (phone ? 1.08 : 1), Math.max(position.y + dy + rumble, 118),
      position.z + dz * (phone ? 0.74 : 1));
    focus.x += phone ? 105 : 249;
    // On a phone the wing sits below the instruments and above the tutorial line and deck.
    focus.y -= phone ? (height < 670 ? 0 : 50) : 53;
    focus.z -= phone ? 27 : 0;
    camera.lookAt(focus);
    if (camera.view?.enabled) camera.clearViewOffset();
    if (width < 385) {
      // Frame the wing in the strip between the instruments and the deck's two tutorial lines.
      const top = instruments.getBoundingClientRect().bottom;
      const bottom = deck.getBoundingClientRect().top - 88;
      if (bottom > top) {
        camera.updateMatrixWorld();
        const screenY = (1 - anchor.copy(position).project(camera).y) * height / 2;
        const targetY = (top + bottom) / 2 - canvas.getBoundingClientRect().top;
        camera.setViewOffset(width, height, 0, screenY - targetY, width, height);
      }
    }
    sun.position.set(position.x + 5800, position.y + 2180, position.z - 2500);
    sun.quaternion.copy(camera.quaternion);

    if (cloudState !== S || cloudTick !== S.t) {
      cloudState = S;
      cloudTick = S.t;
      // Reuse the fixed plume pool and update which columns it draws on simulation ticks.
      clouds = R.visibleClouds(S).filter(({ dx }) => dx > -650).slice(0, columns.length);
    }
    columns.forEach((column, index) => paintPlume(column, clouds[index], S, t));
    localLift.group.visible = S.netto > 1.2 && !end;
    if (localLift.group.visible) {
      localLift.group.position.copy(position);
      for (const [index, ring] of localLift.bands.entries()) {
        const phase = fraction(t * 0.8 + index * 0.5 + 0.19);
        ring.position.y = -85 + 155 * phase;
        ring.scale.setScalar(61 + 52 * phase);
        ring.material.opacity = 0.63 * Math.sin(phase * Math.PI);
      }
    }
    lineGuide.position.set(position.x, landHeight(S, S.x, S.z) + 3, position.z);
    lineGuide.visible = !end && S.bank > 0;
    for (const [id, mark] of Object.entries(glyphMeshes)) {
      mark.visible = Boolean(cue && moveAge < 320 && action === id);
      if (mark.visible) {
        mark.position.set(position.x + (id === 'slower' ? -74 : id === 'wait' ? 0 : 64), position.y + (id === 'wait' ? 72 : 61), position.z + 3);
        mark.quaternion.copy(camera.quaternion);
        mark.scale.setScalar(1 + (cue.reducedMotion || cue.treatment === 'held-pose' ? .15 : Math.sin(moveAge / 320 * Math.PI) * .21));
      }
    }
    const late = limit((S.t / S.tEnd - 0.63) / 0.37, 0, 1);
    fog.color.copy(tint('sky', 'mid', late * 0.54));
    hemisphere.intensity = world.fillPower - late * 0.70;
    sunlight.intensity = 2.0 - late * 0.66;
    instanceCount = 0;
    renderer.render(scene, camera);
    witnessFrame(S, moveAge, action, revision);
  }

  return { draw, stats: () => ({
    drawCalls: renderer.info.render.calls, instances: instanceCount, textureBytes: profile.ramp?.length ?? 0,
  }) };
}
