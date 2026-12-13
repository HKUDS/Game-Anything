import { threeSurface } from '../../textures/textures.js';
import { createDiorama } from '../diorama.js';

const q = new URLSearchParams(location.search);
const sky = q.get('scene') === 'observatory';
const d = createDiorama(document.querySelector('#stage'), {
  look: q.get('look') || (sky ? 'clay' : 'toon'),
  palette: sky ? { grass: '#689798', grassDark: '#486977', leaf: '#27706c', leafLight: '#438879' } : {},
});
for (const link of document.querySelectorAll('nav a[href^="?look"]')) {
  const params = new URLSearchParams(q);
  params.set('look', link.textContent);
  link.search = params;
}
let speaker;
if (sky) {
  d.yard({ w: 18, d: 14, path: false });
  d.frame({ landscape: { cam: [3.6, 6.6, 12], look: [0, 1.91, -0.3], fov: 33 } });
  const T = d.THREE;
  const paving = threeSurface(T, 'stone', { seed: 37, repeat: [3, 3], palette: { base: '#968da5', dark: '#534762', light: '#d1cddd' } });
  const pad = new T.Mesh(new T.CylinderGeometry(1.43, 1.51, 0.12, 48), paving);
  pad.position.set(1.4, 0.035, 1.65);
  pad.receiveShadow = true;
  d.scene.add(pad);
  d.prop('observatory', { id: 'dome', x: -2.35, z: -2.1, ry: -0.28 });
  d.prop('telescope', { id: 'scope', x: 2.52, z: -1.22, ry: 1.23, scale: 1.24 });
  d.prop('orrery', { id: 'planets', y: 0.095, x: 1.4, z: 1.65 });
  for (const [x, z, scale] of [[-5.1,-2.6,1.1], [-4.8,0,0.62], [0,-5,1.1], [1.3,-4.4,0.75], [4.5,-3.6,1.2], [5.7,-2.7,0.7]]) {
    d.prop('pine', { x, z, scale });
  }
  for (const [x, z] of [[-3.5,1.2], [3.5,1], [-0.6,-1.6]]) d.prop('lantern', { x, z, scale: 0.65 });
  for (let i = 0; i < 8; i++) d.prop('flower', { x: -3.6 + i * 0.35, z: 2.3 + Math.sin(i * 2) * 0.33, color: i % 2 ? '#ff9888' : '#ffda70' });
  speaker = d.person('observer', { x: -0.8, z: 0.7, ry: 0.46, outfit: '#2d6175', glasses: true, hat: 'beanie', hairStyle: 'none', face: 'smile' });
  speaker.setPose('point');
} else if (q.get('scene') === 'yard') {
  d.yard({ w: 22, d: 16 });
  d.prop('house', { x: -5, z: -5, id: 'house' });
  d.prop('house', { x: 4.5, z: -6, color: '#e8f0f2', roof: '#2a8c86' });
  d.prop('well', { x: 1, z: -1.5, id: 'well' });
  d.prop('stall', { x: 6, z: 0.5, ry: -0.6, id: 'stall' });
  for (const [x, z, s] of [[-8, -1, 1.1], [-7, 3, 0.9], [9, -4, 1.2]]) d.prop('tree', { x, z, s });
  for (const [x, z] of [[-9, -6], [8.5, 3.5]]) d.prop('pine', { x, z, s: 1.1 });
  d.prop('fence', { x: -4, z: 4, w: 4 });
  for (let i = 0; i < 6; i++) d.prop('flower', { x: -5.5 + i * 0.5, z: 3.3, color: i % 2 ? '#e8483a' : '#f5c33b' });
  d.prop('lantern', { x: 3, z: 2.5 });
  d.prop('cart', { x: -2.5, z: 1.2, ry: 0.4, id: 'cart' });
  d.prop('rock', { x: 2.5, z: -4 }); d.prop('bush', { x: -1, z: -5 });
  speaker = d.person('farmer', { x: 0.5, z: 2, ry: -0.3, outfit: '#3e9381', hat: 'straw', hairStyle: 'none', face: 'smile', pants: '#2f3f73' });
  const kid = d.person('kid', { x: 2.4, z: 1.2, ry: -1.6, outfit: '#f5c33b', hairStyle: 'spiky', hair: '#20140c', scale: 0.75, face: 'happy' });
  d.person('vendor', { x: 6.2, z: 1.6, ry: -0.5, outfit: '#e8483a', hairStyle: 'bun', apron: '#fffdf6', skin: '#b97a52' });
  kid.setPose('wave');
} else {
  d.room({ w: 16, d: 12, floor: 'planks', windows: [-4.5, 4.5] });
  d.prop('oven', { x: -6, z: -4.6, ry: 0.5, id: 'oven' });
  d.prop('counter', { x: 0.5, z: -1.6, w: 5, id: 'counter' });
  d.prop('bread', { x: -0.8, z: -1.6, on: 'counter' }); d.prop('jar', { x: 1.6, z: -1.7, on: 'counter' }); d.prop('cup', { x: 2.4, z: -1.5, on: 'counter' });
  d.prop('shelf', { x: 3.2, z: -5.6, w: 2.4 }); d.prop('shelf', { x: -1.2, z: -5.6, w: 2 });
  d.prop('table', { x: 3.6, z: 2.4, w: 2.4, id: 'table' }); d.prop('chair', { x: 2.6, z: 3.4, ry: Math.PI }); d.prop('chair', { x: 4.6, z: 3.4, ry: Math.PI });
  d.prop('cup', { x: 3.2, z: 2.4, y: 0, on: 'table' }); d.prop('books', { x: 4.2, z: 2.3, on: 'table' });
  d.prop('plant', { x: -7.2, z: 3.2, s: 1.2 }); d.prop('plant', { x: 7.2, z: -5, s: 1.1, pot: '#2a8c86' });
  d.prop('barrel', { x: -6.8, z: -1 }); d.prop('sack', { x: -6, z: -0.3 }); d.prop('crate', { x: -5.6, z: 1.2, ry: 0.3 });
  d.prop('rug', { x: -2.4, z: 2.6, w: 3.4, d: 2.2 });
  d.prop('clock', { x: -7.85, y: 3.4, z: -2.5, ry: Math.PI / 2 });
  speaker = d.person('baker', { x: -0.6, z: -2.9, outfit: '#e8483a', hat: 'chef', hairStyle: 'none', apron: '#fffdf6', face: 'smile', skin: '#e9b48a' });
  const customer = d.person('customer', { x: 0.2, z: 0.6, ry: Math.PI, outfit: '#2f3f73', hairStyle: 'bob', hair: '#5a3a28', accessory: 'bag', face: 'happy' });
  d.person('kid', { x: -1.2, z: 0.9, ry: Math.PI - 0.4, outfit: '#f5c33b', hairStyle: 'curls', hair: '#20140c', scale: 0.72, face: 'shocked' });
  d.person('reader', { x: 4.6, z: 2.0, ry: 0.2, seated: 0.3, outfit: '#7fb5a9', hairStyle: 'bald', glasses: true, face: 'thinking', scale: 0.95 }).setPose('think');
  d.person('helper', { x: -5, z: -3, ry: 0.9, outfit: '#6d5890', hairStyle: 'ponytail', hair: '#302537', face: 'neutral' }).setPose('carry');
  customer.setPose('point');
  d.react('kid', 'shocked', { emote: '!' });
}
d.bake();
if (sky) {
  const mood = q.get('mood') || 'dusk';
  d.mood(mood);
  if (['dusk', 'night'].includes(mood)) {
    const warm = new d.THREE.PointLight('#ffb45f', 9, 8);
    warm.position.set(-2.3, 2.9, 1.5);
    const rim = new d.THREE.PointLight('#adcfff', 21, 11);
    rim.position.set(3.8, 5, 1.8);
    d.scene.add(warm, rim);
  }
} else if (q.get('mood')) d.mood(q.get('mood'));
if (!sky) d.talk(speaker, 1e9);
const say = document.querySelector('#say');
if (sky) say.hidden = true;
const stage = document.querySelector('#stage');
stage.addEventListener('pointermove', (e) => d.highlight(d.pick(e.clientX, e.clientY)));
stage.addEventListener('click', (e) => { const id = d.pick(e.clientX, e.clientY); if (sky && id) d.sparkle(id); if (id && d.people[id]) d.react(id, 'happy', { emote: '♥' }); });
function resize() { d.view(innerWidth, innerHeight, Math.min(2, devicePixelRatio)); }
addEventListener('resize', resize); resize();
let last = null;
requestAnimationFrame(function loop(ms) {
  d.update(ms / 1000, Math.min(0.05, Math.max(0, (ms - (last ?? ms)) / 1000))); last = ms;
  const [x, y] = d.anchor(speaker, 0.2);
  say.style.left = `${x * innerWidth}px`; say.style.top = `${y * innerHeight}px`;
  requestAnimationFrame(loop);
});
window.__diorama = d;
