import * as THREE from './assets/three/three.module.js';
import settings from './art-settings.js';
import { bindLook, newLook, profile, sampleEvent, sceneEvent } from './art-look.js';
export { makeAudio, overlay } from './art-look.js';

// One renderer serves every balance theme. art.site picks the dressing (yard or stage);
// the theme ships its own crew sheet in assets/art/cast.webp (rows = people, columns =
// idle, cheer, wince, brace).
const { config } = window.GAME_RULES;
const { art } = settings;
const stage = art.site === 'stage';
const scene = new THREE.Scene();
const look = bindLook(newLook(THREE, scene));
let partId = 0;
const camera = new THREE.OrthographicCamera();
const deck = new THREE.Group();
const block = new THREE.BoxGeometry(1, 1, 1);
const vector = new THREE.Vector3();
const materials = new Map();
const crates = [];
const lamps = [];
const crew = [];
const BITS = 36;
const dummy = new THREE.Object3D();
const tint = new THREE.Color();
const lights = [];
// Where the camera stands relative to its target; faces are drawn in order of their distance along it.
const DESK_VIEW = new THREE.Vector3(-1.66, 9.8, 18);
const PHONE_VIEW = new THREE.Vector3(-1.2, 14, 14);
const TOWARD_CAMERA = DESK_VIEW.clone().add(PHONE_VIEW).normalize();
let renderer, palette, counter, layout, bubble, level, glow, cast, canvasLayer, bits, hemisphere;
let witness = { actors: [], subjects: [] };
let painted;
let lastResult, feedback;
const base = new THREE.Vector3();

function finish(color, extra = {}) {
  const key = color + JSON.stringify(extra);
  if (!materials.has(key)) materials.set(key, look.surface({ role: 'fixture', recipe: true, color, baked: true, properties: extra }).material);
  return materials.get(key);
}

function mesh(geometry, color, x, y, z, width, height, depth, parent = scene, extra, form) {
  const method = parent === deck ? 'link' : form === 'cargo' ? 'entity' : geometry === block ? 'tile' : 'background';
  const role = { link: 'beam', entity: 'cargo', tile: 'deck', background: 'landmark' }[method];
  return look[method]({ id: 'part-' + partId++, role, geometry, material: finish(color, extra),
    at: [x, y, z], size: [width, height, depth], parent, form });
}

const box = (...dimensions) => mesh(block, ...dimensions);
const hash = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

function blob(x, z, width, depth, opacity = .18) {
  const key = 'blob' + opacity;
  if (!materials.has(key)) materials.set(key, veil(palette.ink, opacity));
  const decal = new THREE.Mesh(new THREE.CircleGeometry(1, 24), materials.get(key));
  decal.position.set(x, .025, z);
  decal.scale.set(width, depth, 1);
  decal.rotation.x = -Math.PI / 2;
  scene.add(decal);
}

// Software-rendered frames (no GPU) pay for every pixel's shader and every draw call. Everything that never
// changes colour is baked once: Lambert light from the scene's own lights is evaluated per face, exactly as
// three.js computes it, into vertex colours, and the faces are merged into one unlit mesh per moving part.
// Moving parts keep the light they had where they were built.
function shade(material, normal, out) {
  const w = .5 * normal.y + .5;
  let r = hemisphere.ground.r + (hemisphere.sky.r - hemisphere.ground.r) * w;
  let g = hemisphere.ground.g + (hemisphere.sky.g - hemisphere.ground.g) * w;
  let b = hemisphere.ground.b + (hemisphere.sky.b - hemisphere.ground.b) * w;
  for (const { direction, color } of lights) {
    const d = Math.max(0, normal.dot(direction));
    r += d * color.r; g += d * color.g; b += d * color.b;
  }
  const { color, emissive, emissiveIntensity } = material;
  return out.setRGB(color.r * r / Math.PI + emissive.r * emissiveIntensity,
    color.g * g / Math.PI + emissive.g * emissiveIntensity, color.b * b / Math.PI + emissive.b * emissiveIntensity);
}

// Baked colours are stored already encoded for the screen, so a pixel costs one interpolated colour:
// no light loop and no per-pixel sRGB conversion, which software rasterisers pay for dearly.
const unlit = new THREE.ShaderMaterial({
  vertexShader: 'attribute vec3 tone0; varying vec3 tone; void main() { tone = tone0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'varying vec3 tone; void main() { gl_FragColor = vec4(tone, 1.0); }',
});

// A see-through layer of one colour (a cast shadow, a light beam), also encoded for the screen up front.
function veil(color, opacity) {
  return new THREE.ShaderMaterial({
    uniforms: { tone: { value: new THREE.Color(color).convertLinearToSRGB() }, alpha: { value: opacity } },
    vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 tone; uniform float alpha; void main() { gl_FragColor = vec4(tone, alpha); }',
    transparent: true,
    depthWrite: false,
  });
}

// Merges the meshes under root (skipping live parts and their subtrees) into root-local meshes:
// opaque Lambert faces become one vertex-coloured unlit mesh, anything else merges per material.
function bake(root) {
  root.updateMatrixWorld(true);
  const local = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const relative = new THREE.Matrix4();
  const groups = new Map();
  const statics = [];
  root.traverse((node) => {
    if (!node.isMesh || node.userData.merged) return;
    for (let up = node; up && up !== root; up = up.parent) if (up.userData.live) return;
    statics.push(node);
  });
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const faces = [];
  for (const node of statics) {
    const { material } = node;
    const geometry = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone();
    if (material.isMeshLambertMaterial && !material.transparent) {
      // The kit's Lambert faces are flat shaded, so each face takes the light of its world-space face normal.
      const world = geometry.attributes.position.clone().applyMatrix4(node.matrixWorld);
      geometry.applyMatrix4(relative.multiplyMatrices(local, node.matrixWorld));
      const position = geometry.attributes.position;
      for (let i = 0; i < world.count; i += 3) {
        a.fromBufferAttribute(world, i);
        b.fromBufferAttribute(world, i + 1);
        c.fromBufferAttribute(world, i + 2);
        const near = (a.x + b.x + c.x) * TOWARD_CAMERA.x + (a.y + b.y + c.y) * TOWARD_CAMERA.y + (a.z + b.z + c.z) * TOWARD_CAMERA.z;
        shade(material, c.sub(b).cross(a.sub(b)).normalize(), tint);
        if (profile.ramp) {
          const value = Math.max(tint.r, tint.g, tint.b, .001);
          tint.multiplyScalar((value < .28 ? .24 : value < .58 ? .51 : .87) / value);
        }
        tint.setRGB(Math.min(1, tint.r), Math.min(1, tint.g), Math.min(1, tint.b)).convertLinearToSRGB();
        const corners = [];
        for (let k = i; k < i + 3; k++) corners.push(position.getX(k), position.getY(k), position.getZ(k));
        faces.push({ near, corners, tone: [tint.r, tint.g, tint.b] });
      }
      geometry.dispose();
    } else {
      geometry.applyMatrix4(relative.multiplyMatrices(local, node.matrixWorld));
      if (!groups.has(material.uuid)) groups.set(material.uuid, { material, parts: [] });
      groups.get(material.uuid).parts.push(geometry);
    }
    if (node.userData.lookId) look.remove(node.userData.lookId);
    else node.removeFromParent();
  }
  const add = (geometry, material) => {
    const model = new THREE.Mesh(geometry, material);
    model.userData.merged = true;
    model.matrixAutoUpdate = false;
    root.add(model);
  };
  if (faces.length) {
    // Nearest faces first: the depth test then turns away most hidden pixels before they are shaded,
    // instead of painting the ground, then the shed over it, then the crates over that.
    faces.sort((p, q) => q.near - p.near);
    const positions = new Float32Array(faces.length * 9), tones = new Float32Array(faces.length * 9);
    faces.forEach(({ corners, tone }, f) => {
      positions.set(corners, f * 9);
      for (let k = 0; k < 3; k++) tones.set(tone, f * 9 + k * 3);
    });
    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    merged.setAttribute('tone0', new THREE.BufferAttribute(tones, 3));
    add(merged, unlit);
  }
  for (const { material, parts } of groups.values()) {
    const merged = new THREE.BufferGeometry();
    const total = parts.reduce((sum, part) => sum + part.attributes.position.array.length, 0);
    const array = new Float32Array(total);
    let offset = 0;
    for (const part of parts) { array.set(part.attributes.position.array, offset); offset += part.attributes.position.array.length; part.dispose(); }
    merged.setAttribute('position', new THREE.BufferAttribute(array, 3));
    add(merged, material);
  }
}

// The sky is one screen-filling quad on the far plane, drawn after the opaque set so it only fills what
// they leave uncovered: its rows are already sRGB, blended top to bottom as a canvas gradient would be,
// so it needs no texture and no colour conversion per pixel.
function sky(top, bottom) {
  const rows = 16;
  const positions = [], colors = [], index = [];
  const from = new THREE.Color().setStyle(top, THREE.NoColorSpace), to = new THREE.Color().setStyle(bottom, THREE.NoColorSpace);
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    tint.copy(from).lerp(to, t);
    for (const x of [-1, 1]) { positions.push(x, 1 - 2 * t, 0); colors.push(tint.r, tint.g, tint.b); }
    if (i) index.push(2 * i - 2, 2 * i, 2 * i - 1, 2 * i - 1, 2 * i, 2 * i + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('tone0', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(index);
  const material = new THREE.ShaderMaterial({
    vertexShader: 'attribute vec3 tone0; varying vec3 tone; void main() { tone = tone0; gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: 'varying vec3 tone; void main() { gl_FragColor = vec4(tone, 1.0); }',
    depthWrite: false,
  });
  const backdrop = new THREE.Mesh(geometry, material);
  backdrop.frustumCulled = false;
  backdrop.renderOrder = 1;
  backdrop.userData.merged = true;
  scene.add(backdrop);
}

function tree(x, z, scale, color) {
  const crown = new THREE.IcosahedronGeometry(1, 0);
  blob(x + .4, z + .3, .9 * scale, .5 * scale);
  box(palette.night, x, .67 * scale, z, .23 * scale, 1.26 * scale, .2 * scale);
  mesh(crown, color, x, 1.45 * scale, z, .86 * scale, .98 * scale, .85 * scale);
  mesh(crown, art.crownShade ?? palette.mid, x - .45 * scale, 1.2 * scale, z + .2, .52 * scale, .6 * scale, .55 * scale, scene, undefined, 'ornament');
}

function container(x, z, color, rot = 0, y = .65) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = rot;
  box(color, 0, 0, 0, 3.2, 1.3, 1.3, group);
  for (let k = -1.4; k <= 1.41; k += .35) box(color, k, 0, .66, .1, 1.2, .05, group);
  box(palette.night, 1.62, 0, 0, .04, 1.2, 1.2, group);
  scene.add(group);
}

function truck(x, z, color) {
  blob(x - 1.2, z + .3, 3, .9);
  box(color, x, .75, z, 1.3, 1.1, 1.3);
  box(palette.surface, x + .25, 1.0, z + .66, .7, .38, .03);
  box(art.rail, x - 2.4, .95, z, 3.4, 1.5, 1.35);
  for (const dx of [.2, -1.4, -3.3]) {
    mesh(new THREE.CylinderGeometry(.28, .28, .2, 10), palette.night, x + dx, .28, z + .7, 1, 1, 1).rotation.x = Math.PI / 2;
  }
}

function yard() {
  box(art.ground ?? palette.ground, 0, -.05, 0, 160, .1, 160);
  box(art.apron ?? '#cbbf9c', .6, .005, .2, 18, .02, 9);
  for (let x = -8; x <= 9; x += 1.2) box(palette.surface, x, .02, 4.45, .6, .01, .1);
  // Keep the background behind the span clear of the sockets and their projected labels.
  blob(-.4, -4.9, 6.6, .9);
  if (profile.model === 'rounded') {
    const kiln = new THREE.CylinderGeometry(.64, .8, 1, 12);
    for (const [x, height] of [[-5.4, 3.1], [-2.3, 3.8], [.8, 3.35], [3.9, 2.7]]) {
      mesh(kiln, art.wall ?? palette.mid, x, height / 2, -6.6, 1.8, height, 1.8);
      mesh(kiln, art.roof, x, height, -6.6, 1.4, .45, 1.4);
      box(palette.night, x, .86, -5.34, 1.05, 1.35, .08, scene, undefined, 'cargo');
      box(art.rail, x, 1.55, -5.26, 1.25, .21, .25, scene, undefined, 'cargo');
      mesh(kiln, palette.night, x + .35, height + .55, -6.9, .45, .85, .45);
    }
  } else if (profile.model === 'block') {
    for (const [x, floors] of [[-5.4, 4], [-2.45, 3], [.5, 5], [3.45, 4]]) {
      for (let tier = 0; tier < floors; tier++) {
        const inset = tier * .16;
        box(tier % 2 ? art.roof : palette.mid, x, .47 + tier * .79, -6.5,
          2.85 - inset, .79, 3.05 - inset);
        box(tier ? art.rail : palette.night, x, .47 + tier * .79, -4.96 - inset / 2,
          tier ? .47 : 1.65, .43, .08);
      }
    }
  } else {
    box(art.wall ?? '#e9d7b0', -1, 1.9, -6.6, 12, 3.8, 3);
    box(art.roof, -1, 4.0, -6.6, 12.6, .35, 3.5);
    for (const x of [-5.2, -2.4, .4, 3.2]) {
      box(palette.night, x, 1.25, -5.08, 2.1, 2.5, .05);
      for (let y = .3; y < 2.4; y += .28) box(art.rail, x, y, -5.04, 2, .06, .03);
      if (profile.model === 'graphic') {
        for (const side of [-1, 1]) {
          box(palette.ink, x + side * 1.1, 1.25, -5.03, .14, 2.55, .08);
          box(palette.surface, x + side * .69, 2.84, -5.02, .41, .38, .08);
        }
      }
    }
    box(palette.night, -1, 3.3, -5.05, 4, .5, .05);
  }
  // Container stacks and a gantry crane frame.
  container(-9.6, -3.8, art.load);
  container(-9.6, -3.8, art.counter, 0, 1.95);
  container(-9.4, -1.6, art.roof);
  container(9.8, -4.6, art.counter, .1);
  container(10.2, -2.6, art.load, -.05);
  container(10.2, -2.6, '#d9ae6d', .02, 1.95);
  for (const x of [6.2, 13]) for (const z of [-7.2, -3.6]) box(art.crane ?? '#e2b33c', x, 3, z, .28, 6, .28);
  box(art.crane ?? '#e2b33c', 9.6, 6, -5.4, 7.4, .4, .4);
  box(art.crane ?? '#e2b33c', 9.6, 6, -5.4, .4, .4, 4);
  box(palette.night, 8, 5.4, -5.4, .9, .6, .9);
  truck(-9.8, 7.4, art.counter);
  // Hills, trees, fence and lamp posts all the way to the edge of the frame.
  for (let i = 0; i < 9; i++) {
    const hill = mesh(new THREE.IcosahedronGeometry(1, 0), art.hill ?? '#9db47a', -26 + i * 7, -.5, -26 - hash(i) * 6,
      6 + hash(i + 3) * 4, 3 + hash(i + 5) * 3, 3);
  }
  const trees = [[-12.5, -7], [-13, -2], [-12.6, 3.5], [-11, 7.5], [13.5, 1.5], [12.6, 5.8], [14.3, -7.6], [-6.6, -9.8],
    [4.5, -9.6], [1, -10.4], [-14.5, 8], [7.5, 9.6], [-3, 10.5], [16, 6], [-16, -5]];
  trees.forEach(([x, z], i) => tree(x, z, .9 + hash(i) * .5, i % 3 ? art.crown : art.crownShade ?? palette.mid));
  for (let x = -14; x <= 14; x += 1.4) box(palette.night, x, .5, -11.5, .08, 1, .08);
  box(palette.night, 0, .85, -11.5, 28, .05, .05);
  for (const [x, z] of [[-11.5, 1.2], [12.2, -.6]]) {
    box(palette.night, x, 2.2, z, .12, 4.4, .12);
    box(palette.surface, x + .3, 4.35, z, .7, .14, .3, scene, { emissive: '#ffd27a', emissiveIntensity: .6 });
  }
  for (const [x, z] of [[-9.4, .4], [-9, 1.4], [10.6, 1.2]]) {
    mesh(new THREE.CylinderGeometry(.35, .35, .9, 10), art.roof, x, .45, z, 1, 1, 1);
  }
  box(art.rail, 6.6, .12, 3.3, 1.6, .24, 1.2);
  box(art.load, 6.6, .55, 3.3, .9, .62, .8);
}

function theatre() {
  box(art.floor ?? '#8d5a3b', 0, -.05, 0, 160, .1, 160);
  for (let x = -16; x <= 16; x += .8) box(art.floorLine ?? '#6f432c', x, .003, 0, .03, .01, 40);
  box(art.wall ?? '#2e2440', 0, 6, -9, 60, 12, .5);
  // Proscenium curtains: rows of soft folds.
  const fold = new THREE.CylinderGeometry(.32, .38, 1, 7);
  for (const side of [-1, 1]) {
    for (let k = 0; k < 9; k++) {
      const x = side * (9.4 + k * .55);
      mesh(fold, art.roof, x, 4.5, -3.6 + (k % 2) * .2, 1, 9, 1);
    }
  }
  box(art.roof, 0, 7.7, -3.4, 30, 2, .5);
  for (let k = 0; k < 10; k++) mesh(fold, art.roof, -13.5 + k * 3, 7.4, -3.1, 1.2, 2.4, .6);
  box(art.rail, 0, 8.9, -3.2, 34, .5, .6);
  // Fly bars with hanging lanterns and a painted backdrop flat.
  box(art.crown, -1, 3.2, -8.5, 16, 5.6, .2);
  for (let k = 0; k < 6; k++) {
    const hill = mesh(new THREE.IcosahedronGeometry(1, 0), art.counter, -8 + k * 3.2, 1.2, -8.3, 2.4, 1.4 + hash(k) * .8, .3);
  }
  mesh(new THREE.SphereGeometry(1, 12, 8), '#ffe6a8', 4.5, 4.8, -8.3, .9, .9, .2, scene, { emissive: '#ffd27a', emissiveIntensity: .7 });
  for (const x of [-6.1, 6.9]) {
    box(palette.night, x, 3.4, -3.8, .21, 6.8, .21);
    box(art.roof, x, .54, -3.68, 1.12, 1.05, .82);
  }
  box(palette.night, .4, 6.6, -3.8, 13.5, .20, .22);
  const beam = veil('#fff1c4', .1);
  for (const x of [-4.7, -1.8, 1.1, 4, 6]) {
    mesh(new THREE.CylinderGeometry(.23, .32, .55, 8), art.rail, x, 6.2, -3.70, 1, 1, 1);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.3, 6, 10, 1, true), beam);
    cone.position.set(x, 3.1, -2.2);
    cone.rotation.x = -.35;
    scene.add(cone);
  }
  // Sandbags, a rope rail and the front row of seats.
  for (let k = 0; k < 6; k++) mesh(new THREE.SphereGeometry(.4, 8, 6), '#c9a26b', -9.2 + (k % 3) * .55, .3 + Math.floor(k / 3) * .4, 2 + (k % 2) * .2, 1, .7, 1);
  for (let x = -12; x <= 12; x += 1.5) {
    box(art.roof, x, .55, 8.6, 1.2, 1.1, .5);
    box(art.roof, x, 1.25, 8.95, 1.2, .9, .15);
  }
}

function cargo(color, z) {
  const group = new THREE.Group();
  group.position.z = z;
  box(color, 0, 0, 0, 1.3, .87, 1.14, group, undefined, 'cargo');
  for (const x of [-.49, .49]) box(palette.ink, x, 0, .004, .105, .89, 1.16, group);
  box(palette.surface, 0, 0, .58, .40, .27, .025, group);
  group.userData.live = true;
  deck.add(group);
  return group;
}

function crewFigure(id, row) {
  const figure = new THREE.Group();
  const arm = new THREE.Group();
  const clay = profile.model === 'rounded';
  const coat = [palette.accent, palette.mid, palette.success][row];
  const skin = ['#bd8062', '#da9e72', '#a66851'][row];
  const section = (holder, part, color, at, size, form) => look.entity({
    role: 'actor', id: id + '-' + part, parent: holder, geometry: block,
    material: finish(color), at, size, form,
  });
  const body = (part, color, at, size) => section(figure, part, color, at, size, clay ? 'cargo' : 'box');
  body('boot-left', palette.ink, [-.14, .10, .035], [.19, .2, .31]);
  body('boot-right', palette.ink, [.14, .10, .035], [.19, .2, .31]);
  body('overalls', coat, [0, .37, 0], [.49, .43, .32]);
  body('vest', palette.surface, [0, .46, .17], [.38, .12, .05]);
  body('face', skin, [0, .72, 0], [.38, .31, .32]);
  body('helmet', row === 0 ? palette['on-accent'] : palette.mid, [0, .91, 0], [.48, .16, .44]);
  body('visor', palette.ink, [0, .83, .06], [.53, .035, .46]);
  for (const s of [-1, 1]) body('eye-' + s, palette.ink, [s * .087, .738, .166], [.04, .038, .017]);
  body('sleeve', coat, [-.29, .42, .02], [.14, .33, .18]);
  arm.position.set(.24, .55, 0);
  arm.userData.live = true;
  figure.add(arm);
  section(arm, 'arm', coat, [0, -.13, 0], [.15, .26, .17], 'cargo');
  section(arm, 'hand', skin, [0, -.28, 0], [.16, .12, .17], 'cargo');
  scene.add(figure);
  bake(figure);
  bake(arm);
  return { sprite: figure, arm };
}

function crewMember(id, row, x, z, side, phone) {
  const texture = cast?.clone();
  let sprite, arm, aspect;
  if (texture) {
    texture.needsUpdate = true;
    texture.repeat.set(1 / 4, 1 / 3);
    sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, alphaTest: .4 }));
    sprite.center.set(.5, 0);
    aspect = (cast.image.width / 4) / (cast.image.height / 3);
    scene.add(sprite);
  } else {
    ({ sprite, arm } = crewFigure(id, row));
    aspect = .83;
  }
  sprite.position.set(x, 0, z);
  const height = 2.9;
  sprite.scale.set(height * aspect, height, arm ? height : 1);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 20), veil(palette.ink, .2));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(x, .03, z);
  shadow.scale.set(.75, .32, 1);
  scene.add(shadow);
  crew.push({ id, sprite, arm, shadow, texture, row, x, z, side, height, aspect, desk: [x, z], phone: phone ?? [x, z] });
}

function pose(member, column, lift, sway, squash) {
  const flip = member.side === 'right' ? column !== 3 : column === 3;
  if (member.texture) {
    member.texture.repeat.x = flip ? -1 / 4 : 1 / 4;
    member.texture.offset.set((column + (flip ? 1 : 0)) / 4, (2 - member.row) / 3);
  } else {
    member.arm.rotation.z = [.16, 2.65, .55, 1.48][column];
    member.sprite.rotation.y = member.side === 'right' ? -.18 : .18;
  }
  member.sprite.position.set(member.x + sway, lift, member.z);
  member.sprite.scale.set(member.height * member.aspect * (2 - squash), member.height * squash, member.arm ? member.height : 1);
}

export async function mount(canvas, colors) {
  palette = colors;
  // No MSAA: on software GL it doubles the frame cost; flat low-poly faces and phone DPR keep edges clean enough.
  // Keep the last frame in the buffer: the game paints at 30 fps, and a screen read between paints must see it.
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power', preserveDrawingBuffer: true });
  canvasLayer = canvas;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // The sky quad fills every pixel the set leaves uncovered, so only depth needs clearing each frame.
  renderer.autoClearColor = false;
  const world = look.background({ role: 'world', recipe: true });
  sky(world.sky, palette.surface);
  const ambient = new THREE.HemisphereLight(world.fill, world.shade, stage ? 1.1 : world.fillPower);
  scene.add(ambient);
  hemisphere = { sky: ambient.color.clone().multiplyScalar(ambient.intensity), ground: ambient.groundColor.clone().multiplyScalar(ambient.intensity) };
  const sun = new THREE.DirectionalLight(world.key, world.keyPower);
  sun.position.set(-7, 14, 9);
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xbddbe9, .5);
  fill.position.set(8, 4, -6);
  scene.add(fill);
  for (const light of [sun, fill]) lights.push({ direction: light.position.clone().normalize(), color: light.color.clone().multiplyScalar(light.intensity) });
  if (stage) theatre();
  else yard();

  blob(.6, .5, 7.4, 1.5, .22);
  box(palette.ink, 0, .30, 0, 1.9, .57, 1.95);
  mesh(new THREE.CylinderGeometry(.7, 1.02, .82, 6), palette.accent, 0, .86, 0, 1, 1, 1);
  deck.position.y = 1.28;
  scene.add(deck);
  box(palette.night, .12, -.22, 0, 13.8, .32, 1.5, deck);
  box(art.rail, .12, -.02, 0, 14, .12, 1.50, deck);
  for (let x = -6.5; x <= 6.6; x += 1) box(palette.night, x, .05, .76, .05, .03, .02, deck);
  for (const x of config.arms) {
    box(palette.ink, x, .064, 0, 1.43, .055, 1.32, deck);
    box(palette.surface, x, .106, 0, 1.13, .045, .96, deck);
    const lamp = box(palette.mid, x, .12, .58, 1.14, .09, .13, deck);
    lamp.userData.live = true;
    lamps.push(lamp);
  }
  // Spirit level on the beam: the bubble settles centred when the moments match.
  level = box('#d8f0ea', 0, .32, .55, 1.8, .26, .26, deck, { transparent: true, opacity: .75 });
  level.userData.live = true;
  box(palette.ink, -.93, .32, .55, .06, .3, .3, deck);
  box(palette.ink, .93, .32, .55, .06, .3, .3, deck);
  box(palette.ink, -.16, .32, .69, .02, .26, .01, deck);
  box(palette.ink, .16, .32, .69, .02, .26, .01, deck);
  bubble = mesh(new THREE.SphereGeometry(.1, 10, 8), '#f6f3d2', 0, .32, .6, 1.3, 1, 1, deck, { emissive: '#ffffff', emissiveIntensity: .15 });
  bubble.userData.live = true;
  // A glow plate under the level flashes on a balanced landing (an emissive face, no extra light to shade).
  glow = box(palette.success, 0, .2, .78, 2.4, .05, .02, deck, { emissive: palette.success, emissiveIntensity: 0 });
  glow.material = glow.material.clone();
  glow.userData.live = true;
  deck.userData.live = true;
  bake(scene);
  bake(deck);
  for (const z of [-.41, .40]) crates.push(cargo(art.load, z));
  counter = cargo(art.counter, 0);
  for (const group of [...crates, counter]) bake(group);
  // The landing burst is one instanced draw: a box per bit, coloured per instance.
  bits = look.effect({ role: 'contact', id: 'landing-bits', geometry: new THREE.BoxGeometry(.14, .14, .04), color: 0xffffff, unlit: true, capacity: BITS });
  bits.count = BITS;
  bits.visible = false;
  for (let i = 0; i < BITS; i++) bits.setColorAt(i, tint.set(palette.surface));
  if (profile.model === 'facet') {
    cast = await new THREE.TextureLoader().loadAsync('./assets/art/cast.webp').catch(() => null);
    if (cast) cast.colorSpace = THREE.SRGBColorSpace;
  }
  // The two floor crew step into the foreground of the taller phone framing.
  crewMember('spotter', 0, -7.4, 2.6, 'left', stage ? [-4.0, 6.6] : [-4.4, 8.2]);
  crewMember('lead', 1, 4.4, -2.2, 'right');
  crewMember('hand', 2, 7.7, 3.1, 'right', stage ? [4.6, 6.6] : [4.9, 9.2]);
  // Warm every program and texture now, including the hidden landing particles and the
  // lamp and bubble states, so the first landing does not stall on a shader compile.
  for (const color of [palette.success, palette.danger, palette.mid]) finish(color);
  for (const color of ['#c9f2c7', '#f6b8a8', '#f6f3d2']) finish(color, { emissive: '#ffffff', emissiveIntensity: .15 });
  bits.visible = true;
  renderer.compile(scene, camera);
  for (const member of crew) if (member.texture) renderer.initTexture(member.texture);
  // A software rasteriser builds its pipeline on the first real draw, not at compile: draw the
  // particles and every material state once at zero size so the first landing does not pay for it either.
  dummy.scale.setScalar(0);
  dummy.updateMatrix();
  for (let i = 0; i < BITS; i++) bits.setMatrixAt(i, dummy.matrix);
  const warm = new THREE.Group();
  for (const material of materials.values()) {
    const probe = new THREE.Mesh(block, material);
    probe.frustumCulled = false;
    warm.add(probe);
  }
  warm.scale.setScalar(0);
  scene.add(warm);
  renderer.render(scene, camera);
  scene.remove(warm);
  bits.visible = false;
  // Wait for that draw to finish, so the game reports ready only once the pipelines exist.
  window.__GA_PERF__ = () => ({
    drawCalls: renderer.info.render.calls,
    instances: bits.visible ? bits.count : 0,
    textureBytes: cast ? cast.image.width * cast.image.height * 4 : 0,
  });
  const gl = renderer.getContext();
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
}

export function resize(view) {
  layout = view;
  painted = null;
  const aspect = view.width / view.height;
  const width = Math.max(view.phone ? 12.2 : 18.0, aspect * 10.1);
  const height = width / aspect;
  camera.left = -width / 2;
  camera.right = width / 2;
  camera.top = height / 2;
  camera.bottom = -height / 2;
  // Stand the camera well back along its view line: an orthographic frame does not change,
  // but the foreground ground no longer falls behind the near plane on a tall phone frame.
  const center = view.phone ? 1.0 : .16;
  const target = new THREE.Vector3(center, view.phone ? 1.6 : 2.2, view.phone ? -1.4 : 0);
  const offset = view.phone ? PHONE_VIEW.clone() : DESK_VIEW.clone();
  camera.near = .1;
  camera.far = 400;
  camera.position.copy(target).addScaledVector(offset, 3);
  camera.lookAt(target);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  base.copy(camera.position);
  for (const member of crew) {
    [member.x, member.z] = view.phone ? member.phone : member.desk;
    member.sprite.position.set(member.x, member.sprite.position.y, member.z);
    member.shadow.position.set(member.x, .03, member.z);
  }
  // Full device resolution: a scaled-up backing store blurs the faceted edges and the crew sheet.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 3));
  renderer.setSize(view.width, view.height, false);
}

function project(x, y, z) {
  const p = vector.set(x, y, z).project(camera);
  return [(p.x * .5 + .5) * layout.width, (.5 - p.y * .5) * layout.height];
}

export function points(view) {
  const controls = Object.fromEntries(config.arms.map((x, i) => {
    const p = project(x, .64, 1.55);
    return ['socket-' + (i + 1), p];
  }));
  controls.wait = [view.width - (view.phone ? 55 : 82), view.height - 54];
  return controls;
}

export function readouts(state) {
  const kinds = state.load.map(({ mass, arm }, i) => {
    const point = project(-arm - .37, 2.75 + i * .53, .30);
    if (layout.phone) {
      point[0] = Math.max(76, point[0]);
      point[1] -= i * 39;
    }
    return { key: 'load', values: { mass, arm }, point };
  });
  return [
    ...kinds,
    { key: 'counter', values: state, point: layout.phone ? [Math.max(78, project(-3.8, .6, 2.35)[0]), project(-3.8, .6, 2.35)[1]]
      : project(-4.8, .6, 2.35) },
    { key: 'margin', values: state,
      point: layout.phone ? [layout.width / 2, project(config.arms[1], .64, 1.55)[1] + 100] : project(0, .06, 4.15) },
  ];
}

export function paint({ state, status, time, age, result, history = [], motion }) {
  // Idle poses only need a lightweight preview cadence. A rule transition or
  // a restored state still paints immediately, including with reduced motion.
  const snap = painted?.state !== state;
  const dt = painted ? time - painted.time : 1 / 30;
  if (!snap && painted.turn === state.turn && dt >= 0 && dt < 1 / 30) return;
  painted = { state, turn: state.turn, time };
  const shown = result && age < 1600;
  const shove = Math.sign(result?.delta || 0);
  const ok = Boolean(result?.ok);
  const slot = config.arms[Number(result?.id.at(-1)) - 1];
  // The weight hangs at the top of its arc for a beat, then drops; the beam answers with a damped swing.
  const hold = 90, drop = 420;
  const travel = THREE.MathUtils.clamp(Math.min(Math.max(0, age - 0) / 218, (720 - age) / 180), 0, 1);
  const landed = !motion || age > drop;
  if (result !== lastResult || snap) {
    lastResult = result;
    feedback = shown && slot != null
      ? sceneEvent('landing-' + state.turn, status !== 'playing' ? 'terminal-payoff' : ok ? 'contact' : 'rejected-action',
        'anchor', slot, 1.6, 0, status)
      : null;
  }
  const since = Math.max(0, age - drop);
  const swing = shown && landed ? (motion ? Math.exp(-since / 260) * Math.cos(since / 85) : 0) : 0;
  const tilt = shown && slot != null && !ok ? shove * .12 * (motion ? 1 - Math.exp(-since / 120) : 1) : 0;
  deck.rotation.z = (status === 'playing' ? tilt : 0) + swing * (ok ? .03 : .06) * (shove || 1) + (motion ? Math.sin(time * 2) * .006 : 0);
  for (const [i, crate] of crates.entries()) {
    const info = state.load[i];
    crate.visible = Boolean(info);
    if (!info) continue;
    const scale = Math.min(1.53, .73 + Math.sqrt(info.mass) * .16);
    crate.position.set(-info.arm, scale * .45 + .10, state.load.length > 1 ? (i ? .41 : -.41) : 0);
    crate.scale.setScalar(scale);
  }
  const arc = slot == null ? 0 : motion ? (age < hold ? 0 : Math.min(1, (age - hold) / (drop - hold))) : 1;
  const shift = slot == null ? 0 : motion ? travel * travel * (3 - 2 * travel) : 1;
  const parked = status === 'playing' ? -4.65 : 3;
  const along = slot == null ? parked : parked + (slot - parked) * Math.min(1, shift * 1.4);
  const height = slot == null ? .55 : .55 + (1 - arc * arc) * 1.6;
  const squash = motion && slot != null && age > drop && age < drop + 140 ? 1 - .22 * Math.sin((age - drop) / 140 * Math.PI) : 1;
  counter.position.set(along, height * squash + (1 - squash) * .2, status === 'playing' ? 1.1 * (1 - shift) : 0);
  const size = Math.min(1.34, .79 + Math.sqrt(state.counter) * .14);
  counter.scale.set(size * (2 - squash), size * squash, size);
  for (const [i, lamp] of lamps.entries()) {
    const marked = config.arms[i] === slot && (!motion || age < 1200);
    lamp.material = finish(marked ? (ok ? palette.success : palette.danger) : palette.mid);
  }
  const lean = shown && slot != null ? THREE.MathUtils.clamp((result.delta || 0) / 12, -1, 1) : 0;
  bubble.position.x = landed ? -lean * .7 : 0;
  bubble.material = finish(shown && landed ? (ok ? '#c9f2c7' : '#f6b8a8') : '#f6f3d2', { emissive: '#ffffff', emissiveIntensity: .15 });
  glow.material.emissiveIntensity = shown && landed && ok ? 1.4 * Math.max(0, 1 - since / 900) : 0;
  // Particles: a fountain of confetti for a level beam, dust for a slam.
  const cue = shown && landed && feedback && sampleEvent(feedback, motion ? since : 0, !motion);
  bits.visible = Boolean(cue);
  if (cue) {
    const movingBits = cue.treatment === 'particles';
    const u = movingBits ? cue.easedPhase : 0;
    let n = 0;
    for (let i = 0; i < (movingBits ? cue.particleCount : 1); i++) {
      const a = hash(i) * Math.PI * 2;
      const speed = ok ? 2 + hash(i + 7) * 3 : 1 + hash(i + 7);
      dummy.position.set(cue.at.x + Math.cos(a) * speed * u * 1.4, cue.at.y + (ok ? 4 : 1.2) * u - 6 * u * u, Math.sin(a) * speed * u);
      dummy.rotation.set(u * 9 + i, u * 7, 0);
      dummy.scale.setScalar(movingBits ? (ok ? 1 : 2.2 * (1 - u)) : 2.5);
      dummy.updateMatrix();
      bits.setMatrixAt(n, dummy.matrix);
      bits.setColorAt(n, tint.set(ok ? [palette.success, art.rail, art.counter, palette.surface][i % 4] : '#d9cdb8'));
      n++;
    }
    bits.count = n;
    bits.instanceMatrix.needsUpdate = true;
    bits.instanceColor.needsUpdate = true;
  }
  // Camera nudge on the landing.
  const kick = motion && shown && landed && since < 360 ? Math.exp(-since / 110) * Math.sin(since / 22) * (ok ? .05 : .16) : 0;
  camera.position.set(base.x + kick, base.y + kick * .6, base.z);
  for (const [k, member] of crew.entries()) {
    let column = 0;
    if (status === 'won') column = 1;
    else if (status === 'lost') column = 2;
    else if (shown && slot != null && landed) column = ok ? 1 : k === 1 ? 3 : 2;
    // The lead points at the weight the moment it swings out; the others hold until it lands.
    else if (shown && slot != null) column = k === 1 ? 3 : 0;
    else if (shown && slot == null) column = 2;
    const t = motion ? time : 0;
    const hop = column === 1 && motion ? Math.abs(Math.sin((age > 0 ? age : time * 1000) / 160 + k)) * .35 : 0;
    const shake = column === 2 && motion ? Math.sin(age / 25 + k) * .04 : 0;
    const breath = column === 0 && motion ? 1 + Math.sin(t * 2.4 + k * 1.7) * .012 : 1;
    pose(member, column, hop, shake, breath);
    member.column = column;
    member.lift = hop;
  }
  renderer.render(scene, camera);
  publish(status === 'playing' ? (shown ? result.id : null) : result?.id ?? null, history.length);
}

// The tally is a deadline meter: balanced loads against the quota, due at the last load.
// It warns once the remaining loads leave little or no room for misses.
export function meter(el, state, tally, labels) {
  const remaining = config.rounds - state.round;
  const needed = state.target - state.good;
  const level = needed <= 0 ? 'ok' : needed >= remaining ? 'danger' : needed >= remaining - 2 ? 'caution' : 'ok';
  const warning = level === 'ok' ? '' : needed > remaining ? labels.missed : needed === remaining ? labels.noSlack : labels.tight;
  Object.assign(el.dataset, { gaMeter: 'good', gaDeadline: 'round', gaDue: String(config.rounds),
    gaTarget: String(state.target), gaLevel: level });
  const name = document.createElement('span');
  name.dataset.gaMeterLabel = '';
  name.textContent = labels.quota;
  const parts = [name, ' ' + tally];
  if (warning) {
    const flag = document.createElement('span');
    flag.dataset.gaWarning = '';
    flag.className = 'quota-warning';
    flag.textContent = warning;
    parts.push(' ', flag);
  }
  el.replaceChildren(...parts);
  // A missed quota is the only way to lose, so the result card's cause names this meter.
  const cause = document.querySelector('#end [data-ga-cause]');
  if (cause) cause.dataset.gaCause = 'good';
}

// Witnesses of the frame just painted: where each crew member stands, how they react and
// which action they answer. Sprites face the camera, so their screen size is world size × scale.
const states = ['idle', 'celebrate', 'fail', 'react'];
function publish(action, revision) {
  const scale = layout.height / (camera.top - camera.bottom);
  const point = (x, y, z) => { const [px, py] = project(x, y, z); return { x: px, y: py }; };
  const actors = [], subjects = [];
  for (const member of crew) {
    const { sprite, column, lift } = member;
    const feet = point(sprite.position.x, lift, member.z);
    const ground = point(member.x, 0, member.z);
    const width = sprite.scale.x * scale, height = sprite.scale.y * scale;
    const bounds = { x: feet.x - width / 2, y: feet.y - height, width, height };
    // The cheer frame is drawn mid-jump, so that pose has no floor contact.
    const contact = column === 1 ? null : { point: feet, surface: ground };
    subjects.push({ id: member.id, kind: 'actor', layer: canvasLayer, bounds, height,
      face: { x: feet.x - width * .2, y: bounds.y + height * .08, width: width * .4, height: height * .26 },
      root: { ...ground, z: member.z }, contact });
    const state = states[column];
    actors.push({ id: member.id, role: 'npc', x: feet.x, y: bounds.y, height, revision, state,
      action: state === 'idle' ? null : action });
  }
  const depth = { mode: 'orthographic', origin: point(0, 0, 0), across: point(1, 0, 0), away: point(0, 0, -1), raised: point(0, 1, 0) };
  witness = { actors, depth, subjects };
}
window.__GA_LIFE__ = () => ({ actors: witness.actors, depth: witness.depth });
window.__GA_ART_STAGE__ = () => ({ scene: art.site ?? 'yard', subjects: witness.subjects });
