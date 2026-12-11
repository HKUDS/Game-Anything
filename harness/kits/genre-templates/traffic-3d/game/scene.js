import * as THREE from './assets/three/three.module.js';
import { bindLook, newLook, profile, sampleEvent, sceneEvent } from './art-look.js';

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const modulo = (n, m) => ((n % m) + m) % m;
const mix = (a, b, t) => a + (b - a) * t;
const roadWidth = 4.6;
const roadEdge = 17.8;
const feederEdge = 7.5;
const cube = new THREE.BoxGeometry();
const drum = new THREE.CylinderGeometry(.5, .5, 1, 12);
const dome = new THREE.CylinderGeometry(.2, .5, 1, 12);
const lampShape = new THREE.IcosahedronGeometry(.5, 0);
const roof = new THREE.CylinderGeometry(1, 1, 1, 3, 1, false, Math.PI / 2);
roof.rotateZ(Math.PI / 2);
const stripe = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

function shadowMap() {
  const size = 64;
  const pixels = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const x = (i % size + .5) / size * 2 - 1;
    const y = (Math.floor(i / size) + .5) / size * 2 - 1;
    pixels[4 * i + 3] = Math.round(170 * Math.max(0, 1 - x * x - y * y) ** 2);
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createYard(canvas, art, timing) {
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'low-power' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const look = bindLook(newLook(THREE, scene));
  const lightStyle = look.background({ role: 'world', recipe: true });
  if (art.native) {
    const palette = (role) => getComputedStyle(canvas).getPropertyValue('--ga-' + role).trim();
    art = { ...art, sky: lightStyle.sky, road: palette('ink'), deck: palette('surface'),
      ground: palette('ground'), edge: palette('night'), trim: palette('on-accent'),
      building: palette('mid'), awning: palette('accent'), cargo: palette('mid'),
      landmark: { rounded: 'kilns', facet: 'glasshouses', graphic: 'pavilions', block: 'workshops' }[profile.model] };
  }
  renderer.setClearColor(art.sky);
  const camera = new THREE.OrthographicCamera(-20, 20, 12, -12, .1, 180);
  const sun = new THREE.DirectionalLight(art.native ? lightStyle.key : art.sun, art.native ? lightStyle.keyPower : 2.05);
  sun.position.set(-11, 24, 9);
  scene.add(sun, new THREE.HemisphereLight(art.native ? lightStyle.fill : art.fill, art.edge, art.native ? lightStyle.fillPower : 2.0));
  const material = (color, unlit = false) =>
    look.entity({ role: 'vehicle', color, unlit, recipe: true }).material;
  const shadow = shadowMap();
  const shadows = new THREE.MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false, opacity: .7 });
  const parent = new THREE.Group();
  scene.add(parent);
  const batch = new Map();
  const transform = new THREE.Object3D();
  const v = new THREE.Vector3();
  function pose(x, y, z, sx, sy, sz, ry = 0) {
    transform.position.set(x, y, z);
    transform.scale.set(sx, sy, sz);
    transform.rotation.y = ry;
    transform.updateMatrix();
    return transform.matrix;
  }
  function instance(shape, mat, x, y, z, sx, sy, sz, ry = 0) {
    const shared = mat === shadows ? shadows : material(0xffffff, mat.isMeshBasicMaterial);
    const key = shape.id + '/' + shared.id;
    if (!batch.has(key)) batch.set(key, { shape, shared, pieces: [] });
    batch.get(key).pieces.push({ matrix: pose(x, y, z, sx, sy, sz, ry).clone(), color: mat.color });
  }
  const box = (color, x, y, z, w, h, d, ry = 0) => {
    const method = y < 0.1 ? 'tile' : 'background';
    const materialRecipe = look[method]({ role: method === 'tile' ? 'deck' : 'landmark', color, recipe: true });
    instance(cube, materialRecipe.material, x, y, z, w, h, d, ry);
  };
  const cylinder = (color, x, y, z, w, h, d = w, shape = drum) => instance(shape, material(color), x, y, z, w, h, d);
  const mark = (color, x, z, w, d) => instance(stripe, look.link({ role: 'track', color, unlit: true, recipe: true }).material, x, .049, z, w, 1, d);
  const shade = (x, y, z, w, d) => instance(stripe, shadows, x, y, z, w, 1, d);

  const linkTotal = timing.junctions.reduce((total, j) => total + j.link, 0);
  const middle = clamp(21 * timing.junctions[1].link / linkTotal, 7.5, 13.5);
  const xs = [-10.5, -10.5 + middle, 10.5];
  const signalOn = [art.main, art.cross];
  const signalOff = new THREE.Color(art.lamp).multiplyScalar(.8);
  const light = new THREE.Color();
  const trackWarnings = new THREE.Color(art.lamp);
  const layout = { width: 0, height: 0, dpr: 0, phone: false };
  const stores = timing.junctions.map((j, k) => j.blocks.map((_, i) => timing.storage(k, i)));
  shade(1.1, -2.45, 1.3, 47, 27);
  box(art.edge, 0, -1.86, .1, 36.6, .95, 16.9);
  box(art.deck, 0, -1.27, 0, 37.4, .32, 17.7);
  box(art.ground, 0, -.62, 0, 37.1, 1.22, 17.4);
  box(art.edge, 0, -.74, 8.76, 37, .12, .18);
  box(art.trim, 0, -.38, 8.76, 37, .10, .12);
  box(art.road, 0, .016, 0, roadEdge * 2, .06, roadWidth);
  mark(art.deck, 0, -roadWidth / 2, roadEdge * 2, .10);
  mark(art.deck, 0, roadWidth / 2, roadEdge * 2, .10);
  for (let x = -16.9; x < 17; x += 1.42) {
    if (xs.every((center) => Math.abs(x - center) > 2.2)) mark(art.deck, x, 0, .58, .062);
  }
  for (const [k, x] of xs.entries()) {
    box(art.road, x, .015, 0, 3.9, .057, feederEdge * 2);
    for (const side of [-1, 1]) {
      for (const edge of [-1, 1]) mark(art.deck, x + edge * 1.96, side * 4.92, .08, 5.23);
      for (let z = 3.3; z < 7.4; z += 1.06) mark(art.deck, x, side * z, .062, .51);
      mark(art.deck, x - side * 1.02, side * 2.63, 1.65, .16);
      mark(art.deck, x + side * 2.38, side * .91, .16, 1.36);
    }
    // Each light has a visible post, block base and housing.
    box(art.edge, x + 2.50, .18, 2.8, .76, .38, .76);
    box(art.trim, x + 2.50, .84, 2.8, .15, 1.49, .15);
    box(art.edge, x + 2.50, 1.61, 2.8, .76, .63, .32);
    box(art.deck, x + 2.50, 1.94, 2.8, .88, .10, .43);
    shade(x + 2.68, .051, 2.96, 1.48, 1.30);
    mark(art.trim, x + 2.60, feederEdge + .33, 1.2, .32);
    if (k < 2) {
      const mid = (x + xs[k + 1]) / 2;
      box(art.deck, mid, .16, -5.72, Math.min(6.3, xs[k + 1] - x - 3.3), .34, 5);
      shade(mid + .2, .35, -5.65, 7, 5.8);
    }
  }

  function kiln(x, z, size) {
    cylinder(art.edge, x, .3, z, size * 1.65, .44);
    cylinder(art.building, x, 1.07, z, size * 1.55, 1.35);
    cylinder(art.cargo, x, 1.95, z, size * 1.58, .55, undefined, dome);
    cylinder(art.building, x, 2.74, z, size * .52, 1.35);
    cylinder(art.deck, x, 3.35, z, size * .66, .15);
    cylinder(art.road, x, 3.46, z, size * .42, .09);
    box(art.edge, x, .70, z + size * .77, size * .59, .70, .13);
    box(art.trim, x, 1.08, z + size * .78, size * .73, .10, .18);
    box(art.lamp, x, .7, z + size * .84, size * .35, .29, .07);
  }
  function greenhouse(x, z, size) {
    box(art.edge, x, .25, z, size * 1.6, .23, 3.23);
    box(art.building, x, .88, z, size * 1.55, 1.15, 3.16);
    box(art.trim, x, .32, z + 1.61, size * 1.59, .16, .10);
    box(art.awning, x, .82, z + 1.62, size * .40, .96, .10);
    instance(roof, material(art.building), x, 1.68, z, size * 1.56, .59, 1.91);
    for (const i of [-.68, -.34, 0, .34, .68]) {
      box(art.deck, x + size * i, .92, z + 1.61, .055, 1.16, .06);
      instance(roof, material(art.deck), x + size * i, 1.70, z, .055, .61, 1.96);
    }
  }
  function pavilion(x, z, size) {
    box(art.edge, x, .29, z, size * 1.6, .25, 3.45);
    for (const dx of [-.64, .64]) for (const dz of [-1.35, 1.35]) {
      box(art.awning, x + dx * size, 1.13, z + dz, .13, 1.68, .13);
    }
    box(art.building, x, 1.95, z, size * 1.62, .31, 3.1);
    instance(roof, material(art.awning), x, 2.32, z, size * 1.68, .79, 1.93);
    for (const dx of [-.55, 0, .55]) {
      box(art.trim, x + dx * size, 1.87, z + 1.58, .23, .38, .17);
      cylinder(art.cargo, x + dx * size, 1.53, z + 1.58, .32, .33, .32, lampShape);
    }
  }
  function workshop(x, z, size) {
    box(art.edge, x, .28, z, size * 1.65, .4, size * 1.5);
    for (let tier = 0; tier < 3; tier++) {
      box(tier === 2 ? art.trim : art.building, x - tier * .18, .78 + tier * .58, z,
        size * (1.6 - tier * .29), .6, size * (1.4 - tier * .22));
    }
    box(art.road, x, .78, z + size * .71, size * .53, .59, .08);
  }
  const landmark = { kilns: kiln, glasshouses: greenhouse, pavilions: pavilion, workshops: workshop }[art.landmark];
  // Each landmark breathes: kiln smoke, glasshouse vent steam or pavilion incense rises from its top.
  const ventHeight = { kilns: 3.5, glasshouses: 2.05, pavilions: 2.75, workshops: 2.44 }[art.landmark];
  const vents = [];
  for (let k = 0; k < 2; k++) {
    const x = (xs[k] + xs[k + 1]) / 2;
    const width = xs[k + 1] - xs[k];
    landmark(x - Math.min(1.5, width * .12), -5.64, Math.min(2.4, width * .25));
    vents.push([x - Math.min(1.5, width * .12), -5.64]);
    box(art.awning, x + Math.min(2.4, width * .23), .37, -3.18, 1.26, .74, .91);
    box(art.deck, x + Math.min(2.4, width * .23), .79, -3.18, 1.32, .12, .98);
  }
  landmark(-15.3, -5.58, 1.56);
  landmark(15.31, -5.53, 1.48);
  vents.push([-15.3, -5.58], [15.31, -5.53]);

  for (const [k, x] of xs.entries()) {
    const bx = x + (k === 2 ? -3.8 : 4.0);
    box(art.edge, bx, .26, 6.3, 1.66, .55, 1.42);
    box(art.awning, bx, .60, 6.3, 1.52, .21, 1.30);
    box(art.trim, bx, .77, 6.3, 1.30, .14, 1.08);
    for (let i = 0; i < 3; i++) box(art.edge, bx - .5 + i * .5, .62, 7.01, .13, .23, .04);
    const bollards = k === 2 ? 4 : 3;
    for (let i = 0; i < bollards; i++) {
      cylinder(art.edge, bx - 1.4 + i * .58, .26, 8.03, .13, .52);
      cylinder(art.trim, bx - 1.4 + i * .58, .54, 8.03, .17, .09);
    }
  }

  let staticInstances = 0;
  for (const { shape, shared, pieces } of batch.values()) {
    const mesh = new THREE.InstancedMesh(shape, shared, pieces.length);
    pieces.forEach(({ matrix, color }, i) => {
      mesh.setMatrixAt(i, matrix);
      if (shared !== shadows) mesh.setColorAt(i, color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    parent.add(mesh);
    staticInstances += pieces.length;
  }
  const pool = (method, role, id, geometry, color, capacity, form, unlit) =>
    look[method]({ role, id, geometry, color, capacity, form, unlit });
  const bodies = pool('entity', 'vehicle', 'vehicle-pool', cube, 0xffffff, 160, 'vehicle');
  const crates = pool('entity', 'cargo', 'cargo-pool', art.vehicle === 'float' ? lampShape : cube, 0xffffff, 160, 'cargo');
  const ribbons = pool('link', 'track', 'ribbon-pool', stripe, 0xffffff, 12, undefined, true);
  const signals = pool('hint', 'signal', 'signal-pool', lampShape, 0xffffff, 6, undefined, true);
  const punches = pool('effect', 'contact', 'warning-pool', stripe, 0xffffff, 12, undefined, true);
  const wheels = pool('entity', 'vehicle', 'wheel-pool', cube, art.road, 160);
  const cargoTint = new THREE.Color(art.cargo);
  const crewTint = new THREE.Color(art.deck);
  const liveColors = signalOn.map((value) => new THREE.Color(value));
  const idleTint = new THREE.Color(art.edge);
  const puffs = pool('effect', 'plume', 'vent-pool', lampShape, 0xffffff, vents.length * 4, 'ornament');
  const puffTint = new THREE.Color(art.deck);
  const puffFar = new THREE.Color(art.sky);
  const sootTint = new THREE.Color(art.edge);
  // The dispatch lectern stands on the table in front of the diorama: a cycle dial whose hand sweeps
  // once per cycle and the release lever. resize() moves it to suit the camera.
  const desk = new THREE.Group();
  let deskParts = 0;
  const deskPart = (geometry, color, x, y, z, w, h, d, holder = desk) => {
    return look.meter({ role: 'dial', id: 'desk-' + deskParts++, geometry, color, parent: holder,
      at: [x, y, z], size: [w, h, d], form: geometry === drum ? 'round' : 'fixture' });
  };
  const deskShadow = new THREE.Mesh(stripe, shadows);
  deskShadow.position.set(.3, .02, .3);
  deskShadow.scale.set(5.2, 1, 3.6);
  desk.add(deskShadow);
  deskPart(cube, art.edge, 0, .9, 0, 3.4, 1.8, 2.2);
  deskPart(cube, art.trim, 0, 1.24, 1.11, 3.42, .12, .04);
  deskPart(cube, art.deck, 0, 1.85, 0, 3.6, .1, 2.4);
  deskPart(drum, art.edge, -.5, 1.98, 0, 1.7, .18);
  const dialPlate = deskPart(drum, art.deck, -.5, 2.08, 0, 1.5, .05);
  const dialTicks = new THREE.InstancedMesh(cube, material(art.road), 12);
  for (let i = 0; i < dialTicks.count; i++) {
    const a = i / 12 * Math.PI * 2;
    dialTicks.setMatrixAt(i, pose(-.5 + Math.sin(a) * .64, 2.12, -Math.cos(a) * .64, .07, .03,
      i % 3 ? .1 : .22, -a));
  }
  desk.add(dialTicks);
  const dialHand = deskPart(cube, art.lamp, -.5, 2.14, 0, .09, .05, .62);
  deskPart(cube, art.edge, 1.15, 2.05, 0, .46, .3, .8);
  const lever = new THREE.Group();
  lever.position.set(1.15, 2.15, 0);
  desk.add(lever);
  deskPart(cube, art.trim, 0, .42, 0, .1, .84, .1, lever);
  deskPart(lampShape, art.lamp, 0, .88, 0, .32, .32, .32, lever);
  scene.add(desk);

  // Yard marshals: one per gate, on the near kerb beside its signal post. Each answers the moves
  // made at its gate; the exit marshal also minds the dispatch dial, and all three wave a release.
  const skin = material(art.deck);
  const jacket = material(art.awning);
  const band = material(art.trim);
  const trousers = material(art.road);
  const capCloth = material(art.lamp);
  const headShape = new THREE.IcosahedronGeometry(.5, 1);
  const flagColors = { main: new THREE.Color(art.main), cross: new THREE.Color(art.cross), plain: new THREE.Color(art.trim) };
  const marshalTall = 1.78;
  const marshals = xs.map((x, k) => {
    const at = { x: x + 3.3, z: 3.5 };
    const group = new THREE.Group();
    group.position.set(at.x, 0, at.z);
    let parts = 0;
    const part = (geometry, mat, px, py, pz, sx, sy, sz, holder = group) => {
      return look.entity({ role: 'actor', id: 'marshal-' + k + '-' + parts++, geometry, material: mat, parent: holder,
        at: [px, py, pz], size: [sx, sy, sz], form: geometry === headShape ? 'ornament' : undefined });
    };
    part(cube, trousers, -.12, .31, 0, .18, .62, .22);
    part(cube, trousers, .12, .31, 0, .18, .62, .22);
    const body = new THREE.Group();
    body.position.y = .62;
    group.add(body);
    part(cube, jacket, 0, .33, 0, .54, .66, .32, body);
    part(cube, band, 0, .22, 0, .56, .1, .34, body);
    part(headShape, skin, 0, .88, 0, .44, .46, .44, body);
    part(drum, capCloth, 0, 1.1, 0, .46, .12, .46, body);
    part(drum, capCloth, 0, 1.06, .16, .34, .04, .34, body);
    const flag = new THREE.MeshLambertMaterial({ color: art.main, flatShading: true });
    const arms = [-1, 1].map((side) => {
      const arm = new THREE.Group();
      arm.position.set(side * .34, .6, 0);
      body.add(arm);
      part(cube, jacket, 0, -.24, 0, .14, .52, .16, arm);
      part(headShape, skin, 0, -.52, 0, .15, .15, .15, arm);
      if (side > 0) {
        part(cube, trousers, 0, -.66, 0, .04, .62, .04, arm);
        part(cube, flag, .19, -.86, 0, .36, .24, .03, arm);
      }
      return arm;
    });
    const blot = new THREE.Mesh(stripe, shadows);
    blot.position.set(at.x + .12, .052, at.z + .1);
    blot.scale.set(1.2, 1, .9);
    scene.add(group, blot);
    return { id: 'marshal-' + k, k, at, group, body, arms, flag, state: 'idle', action: null };
  });
  let revision = 0;
  let witness = { actors: [], subjects: [], depth: null };
  const reactMs = 1300;
  function answers(marshal, id) {
    if (!id) return false;
    if (id === 'run') return true;
    if (id.startsWith('cycle')) return marshal.k === 2;
    return id.endsWith('-' + marshal.k);
  }
  function poseMarshal(m, t, age, moving, status, events) {
    const id = action?.id;
    const fresh = answers(m, id) && (!moving || age >= 0 && age < reactMs);
    const ended = status !== 'playing';
    let state = ended ? status === 'won' ? 'celebrate' : 'fail' : fresh ? 'work' : 'idle';
    if (!ended && fresh && id === 'run') state = events.includes('spillback') || events.includes('gridlock') ? 'fail'
      : events.includes('green-wave') ? 'celebrate' : 'react';
    const u = moving ? clamp(age / reactMs, 0, 1) : .35;
    const wave = moving ? Math.sin(t * 9 + m.k) : 0;
    const breathe = moving ? Math.sin(t * 2.1 + m.k * 1.7) : 0;
    let left = .14 + breathe * .04, right = .14 - breathe * .04, lean = 0, turn = moving ? Math.sin(t * .9 + m.k) * .12 : 0;
    if (state === 'work') {
      right = 2.55 + wave * .38 * (1 - u * .6);
      left = .3;
      turn = 0;
    } else if (state === 'react') {
      right = 2.7 - 1.5 * Math.min(1, u * 2.2);
      left = .25 + .3 * Math.sin(u * Math.PI);
      lean = .12 * Math.sin(u * Math.PI);
    } else if (state === 'celebrate') {
      right = 2.7 + wave * .3;
      left = 2.7 - wave * .3;
    } else if (state === 'fail') {
      right = 2.95;
      left = 2.95;
      lean = .26;
      turn = 0;
    }
    const kind = id?.startsWith('main') || id === 'run' ? 'main' : id?.startsWith('cross') ? 'cross' : 'plain';
    m.flag.color.copy(flagColors[ended ? status === 'won' ? 'main' : 'plain' : fresh ? kind : 'main']);
    m.arms[0].rotation.z = -left;
    m.arms[1].rotation.z = right;
    m.body.rotation.x = lean;
    m.body.rotation.y = turn;
    m.group.rotation.y = layout.facing ?? 0;
    m.state = state;
    m.action = state === 'idle' ? null : ended ? id ?? null : id;
  }
  let latest, view, action, seenAction = null;
  let clockStart = 0;
  let drawCalls = 0;

  function project(x, y, z) {
    v.set(x, y, z).project(camera);
    return { x: (v.x + 1) * .5 * layout.width, y: (1 - v.y) * .5 * layout.height };
  }

  // Points the camera at the yard with the given half-height and pins the yard centre to (ax, ay).
  function aim(span, eye, ax, ay) {
    const { width, height } = layout;
    const aspect = width / height;
    camera.left = -span * aspect;
    camera.right = span * aspect;
    camera.bottom = -span;
    camera.top = span;
    camera.position.set(...eye);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const anchor = project(0, 0, 0);
    const right = v.set(1, 0, 0).applyQuaternion(camera.quaternion).clone();
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    camera.position.addScaledVector(right, -(ax - anchor.x) * 2 * span / height)
      .addScaledVector(up, (ay - anchor.y) * 2 * span / height);
    camera.updateMatrixWorld();
  }
  const yardCorners = [];
  for (const x of [-18.7, 18.7]) for (const z of [-8.9, 8.9]) yardCorners.push([x, -2.3, z], [x, 4.6, z]);

  // inset: screen space (CSS px) the HUD keeps for itself, so the yard is framed in what is left.
  function resize(width, height, devicePixelRatio, inset = {}) {
    const phone = width < 680;
    const short = !phone && height < 520;
    const aspect = width / height;
    // The faceted yard needs fewer pixels than the text and controls layered over it.
    const dpr = Math.min(devicePixelRatio || 1, phone ? 1.25 : 1.5, Math.sqrt(720_000 / (width * height)));
    const key = [inset.top, inset.bottom, inset.left].join();
    const resized = width !== layout.width || height !== layout.height || dpr !== layout.dpr;
    if (!resized && key === layout.key) return layout;
    Object.assign(layout, { width, height, dpr, phone, short, key });
    if (resized) renderer.setDrawingBufferSize(width, height, dpr);
    const { top = 0, bottom = 0, left = 0 } = inset;
    // Desktop looks across the yard from the front; a phone looks down the line from the exit end,
    // so the three gates stack down the screen with their kerbs on the left.
    // A short screen faces the yard square on, so the three gates get the most width between them.
    const eye = phone ? [30, 32, 5] : short ? [3, 31, 35] : [10, 31, 35];
    if (phone) {
      // Keep the first gate's sign below the header, and the last gate's pads and marshal above the dispatch post.
      let span = Math.max(19, 9.6 / aspect);
      const exit = marshals[2].at;
      const band = () => [project(xs[0] + 2.5, 2.25, 2.8).y - 84,
        Math.max(project(xs[2] + .4, 0, -5.4).y + 56, project(exit.x, 0, exit.z).y + 12)];
      aim(span, eye, width * .5, height * .56);
      const room = height - bottom - top - 16;
      let [first, last] = band();
      if (last - first > room) {
        span *= Math.min(1.25, (last - first) / room);
        aim(span, eye, width * .5, height * .56);
        [first, last] = band();
      }
      const shift = Math.max(top + 8 - first, Math.min(0, height - bottom - 8 - last));
      aim(span, eye, width * .5, height * .56 + shift);
    } else if (short) {
      // A short landscape screen frames the whole yard beside the HUD column.
      const box = { left: left + 8, top: top + 4, right: width - 8, bottom: height - 20 };
      const extent = () => {
        const points = yardCorners.map(([x, y, z]) => project(x, y, z));
        const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
        return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
      };
      aim(10, eye, width / 2, height / 2);
      let e = extent();
      const span = 10 * Math.max((e.x1 - e.x0) / (box.right - box.left), (e.y1 - e.y0) / (box.bottom - box.top));
      aim(span, eye, width / 2, height / 2);
      e = extent();
      aim(span, eye, width / 2 + (box.left + box.right - e.x0 - e.x1) / 2, height / 2 + (box.top + box.bottom - e.y0 - e.y1) / 2);
    } else {
      aim(Math.max(12.4, 23.5 / aspect), eye, width * .54, height * .545);
    }
    if (phone) desk.position.set(19.6, -2.45, 1.2);
    else desk.position.set(-5.5, -2.45, 12.6);
    // On a short screen the dial and lever sit in the HUD column instead.
    desk.visible = !short;
    desk.rotation.y = Math.atan2(eye[0], eye[2]);
    layout.facing = Math.atan2(eye[0], eye[2]);
    return layout;
  }

  let feedback;
  function sync(s, observation, effect) {
    latest = s;
    view = observation;
    if (effect && effect !== seenAction) {
      revision++;
      const gate = Number(effect.id.at(-1));
      const kind = s.status !== 'playing' ? 'terminal-payoff' : effect.id === 'run' ? 'transfer' : 'state-change';
      feedback = sceneEvent('signal-' + revision, kind, 'signal', xs[gate] ?? xs[2], 1.65, 3, s.status);
    }
    if (!effect) feedback = null;
    seenAction = effect;
    action = effect;
  }

  function publish() {
    const point = (x, y, z) => project(x, y, z);
    const actors = [], subjects = [];
    for (const m of marshals) {
      const feet = point(m.at.x, 0, m.at.z);
      const top = point(m.at.x, marshalTall, m.at.z);
      const head = point(m.at.x, .62 + .88, m.at.z);
      const height = feet.y - top.y;
      const width = height * .5;
      const face = height * .15;
      subjects.push({ id: m.id, kind: 'actor', layer: canvas, height,
        bounds: { x: feet.x - width / 2, y: top.y, width, height },
        face: { x: head.x - face, y: head.y - face, width: face * 2, height: face * 2 },
        root: { x: feet.x, y: feet.y, z: m.at.z }, contact: { point: feet, surface: point(m.at.x, 0, m.at.z) } });
      actors.push({ id: m.id, role: 'npc', x: feet.x, y: top.y, height, revision, state: m.state, action: m.action });
    }
    const depth = { mode: 'orthographic', origin: point(0, 0, 0), across: point(4, 0, 0), away: point(0, 0, -4), raised: point(0, 4, 0) };
    witness = { actors, subjects, depth };
  }

  function paletteFor(i, phase, count) {
    if (i % 3 === 0) return crewTint;
    return i % 2 === 0 && count > 3 ? cargoTint : liveColors[phase];
  }

  function paintCar(x, z, along, palette, ordinal) {
    const yaw = along ? 0 : Math.PI / 2;
    const index = bodies.count++;
    const wagon = art.vehicle === 'float';
    const tug = art.vehicle === 'tug';
    bodies.setMatrixAt(index, pose(x, .185, z, wagon ? .82 : .66, .27, .38, yaw));
    bodies.setColorAt(index, palette);
    wheels.setMatrixAt(index, pose(x, .078, z, .66, .13, .43, yaw));
    crates.setMatrixAt(index, pose(x, wagon ? .42 : .38, z,
      wagon ? .44 : tug ? .44 : .36, wagon ? .43 : .21, .30, yaw));
    crates.setColorAt(index, ordinal % 2 ? crewTint : cargoTint);
  }

  function frame(now, moving) {
    if (!latest) return;
    bodies.count = crates.count = signals.count = ribbons.count = punches.count = wheels.count = 0;
    const age = action && moving ? now - action.time : 1000;
    const cue = feedback && sampleEvent(feedback, moving ? age : 0, !moving);
    const pulse = cue ? (moving && cue.treatment !== 'held-pose'
      ? Math.sin(Math.PI * Math.sqrt(cue.phase)) : .48) : 0;
    const active = latest.status === 'playing';
    const convoy = action?.id === 'run' && latest.events.includes('green-wave') && age >= 0 && age < 950;
    const tick = moving && active ? (now - clockStart) / 3800 * 60 / latest.cycle : .29;
    for (const [k, j] of view.junctions.entries()) {
      const x = xs[k];
      const phaseAt = modulo(tick - j.offset / latest.cycle, 1);
      const mainGreen = (latest.cycle - timing.lost) * j.share / 100;
      const seconds = phaseAt * latest.cycle;
      const green = seconds < mainGreen ? 0 :
        seconds >= mainGreen + timing.lost / 2 && seconds < latest.cycle - timing.lost / 2 ? 1 : -1;
      const flashes = cue?.at.x === x && action?.id.endsWith('-' + k) && pulse > 0;
      for (let i = 0; i < 2; i++) {
        const index = signals.count++;
        light.copy(latest.status === 'won' ? liveColors[0] : latest.status === 'lost' ? trackWarnings
          : j.open ? i === green ? liveColors[i] : signalOff : idleTint);
        const swell = flashes ? 1 + pulse * .64 : 1;
        signals.setMatrixAt(index, pose(x + 2.31 + i * .38, 1.65, 3, .29 * swell, .35 * swell, .23 * swell));
        signals.setColorAt(index, light);
      }
      if (!j.open) continue;
      const lanes = [
        Math.min(x - (xs[k - 1] ?? -roadEdge) - 2.6, 6.4),
        Math.min((xs[k + 1] ?? roadEdge) - x - 2.6, 6.4),
        feederEdge - 2.55, feederEdge - 2.55,
      ];
      for (let i = 0; i < 4; i++) {
        const along = i < 2;
        const from = i % 2 === 0 ? -1 : 1;
        const phase = along ? 0 : 1;
        const fill = j.peaks[i] / stores[k][i];
        const reach = Math.max(1.05, lanes[i]);
        const band = clamp(fill * reach, .04, reach);
        const ribbonIndex = ribbons.count++;
        const hasPulse = flashes && (action.id.startsWith(phase ? 'cross' : 'main') || action.id.startsWith('early') || action.id.startsWith('late'));
        const alpha = hasPulse ? pulse * .30 : 0;
        light.copy(fill > 1 ? trackWarnings : liveColors[phase]);
        if (fill < .08) light.lerp(idleTint, .46 - alpha);
        ribbons.setMatrixAt(ribbonIndex, along ? pose(x + from * (2.48 + band / 2), .065, from * 2.06, band, 1, .16 + alpha)
          : pose(x - from * 1.7, .065, from * (2.65 + band / 2), .16 + alpha, 1, band));
        ribbons.setColorAt(ribbonIndex, light);
        if (fill > .8) {
          const caution = punches.count++;
          punches.setMatrixAt(caution, along ? pose(x + from * (2.50 + reach), .067, from * 1.12, .18, 1, 1.78)
            : pose(x - from * .88, .067, from * (2.65 + reach), 1.72, 1, .18));
          punches.setColorAt(caution, fill > 1 ? trackWarnings : liveColors[phase]);
        }
        const volume = Math.max(j.flows[i], j.forecast[i]);
        const count = Math.min(9, Math.ceil(volume / (along ? 330 : 210) + fill * 4));
        const pass = moving && (green === phase || convoy && along && i === 0);
        const released = convoy && i === 0 ? Math.max(0, age - k * 105) / 175 : 0;
        const jitter = moving ? Math.sin(tick * 6.283 + k + i) * .12 : 0;
        const continuous = pass ? modulo(tick + i * .16 + k * .09, 1) * .55 : 0;
        for (let n = 0; n < count; n++) {
          const laneIndex = n % (timing.lanes[i] > 1 ? 2 : 1);
          const strip = Math.min(3, Math.floor(n / (timing.lanes[i] > 1 ? 2 : 1)));
          const distance = Math.max(2.84, 2.97 + strip * Math.min(.96, reach / 4)) - (released || continuous);
          const spread = timing.lanes[i] > 1 ? .68 + laneIndex * .67 : 1.05;
          const carX = along ? x + from * distance : x - from * spread;
          const carZ = along ? from * spread : from * (distance + jitter);
          paintCar(carX, carZ, along, paletteFor(n, phase, count), n);
        }
      }
    }
    crates.count = wheels.count = bodies.count;
    // Landmark vents: puffs rise and thin out; a shut yard turns them to soot.
    const t = moving ? (now - clockStart) / 1000 : 0;
    puffs.count = 0;
    for (const [n, [vx, vz]] of vents.entries()) {
      for (let i = 0; i < 4; i++) {
        const p = modulo(t / 3.4 + i / 4 + n * .17, 1);
        const size = (.42 + p * .9) * (1 - p ** 3);
        const index = puffs.count++;
        puffs.setMatrixAt(index, pose(vx + p * 1.1 + Math.sin(p * 5 + n) * .18, ventHeight + .2 + p * 2.9, vz + p * .35,
          size, size * .82, size));
        light.copy(latest.status === 'lost' ? sootTint : puffTint).lerp(puffFar, p * .55);
        puffs.setColorAt(index, light);
      }
    }
    // Dispatch dial: the hand sweeps once per cycle; a cycle edit bumps the plate.
    const dialBump = action?.id.startsWith('cycle') && pulse > 0 ? pulse : 0;
    const sweep = (moving && active ? tick : latest.cycle / timing.cycle.max) * Math.PI * 2;
    dialHand.position.set(-.5 + Math.sin(sweep) * .3, 2.14, -Math.cos(sweep) * .3);
    dialHand.rotation.y = -sweep;
    dialPlate.scale.set(1.5 + dialBump * .5, .05 + dialBump * .25, 1.5 + dialBump * .5);
    const pull = action?.id === 'run' ? moving ? Math.sin(Math.PI * clamp(age / 700, 0, 1)) : .6 : 0;
    lever.rotation.z = .35 - pull * .9;
    for (const m of marshals) poseMarshal(m, t, age, moving, latest.status, latest.events ?? []);
    for (const mesh of [signals, bodies, crates, wheels, ribbons, punches, puffs]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    renderer.render(scene, camera);
    drawCalls = renderer.info.render.calls;
    publish();
  }
  window.__GA_LIFE__ = () => ({ actors: witness.actors, depth: witness.depth });
  window.__GA_ART_STAGE__ = () => ({ scene: art.landmark + '-yard', subjects: witness.subjects });
  return {
    resize, sync, frame, project,
    // Signal cycles and idle motion count from the start of the run, so replays look the same.
    rebase: (now) => { clockStart = now; },
    gate: (k) => ({ x: xs[k], post: project(xs[k] + 2.5, 2.25, 2.8), marshal: project(marshals[k].at.x, marshalTall, marshals[k].at.z) }),
    dispatch: () => ({ dial: project(desk.position.x, desk.position.y + 2.1, desk.position.z),
      base: project(desk.position.x, desk.position.y, desk.position.z) }),
    stats: () => ({ drawCalls,
      instances: staticInstances + signals.count + bodies.count + crates.count + wheels.count + ribbons.count + punches.count + puffs.count,
      textureBytes: 64 * 64 * 4 + (profile.ramp?.length ?? 0) }),
  };
}
