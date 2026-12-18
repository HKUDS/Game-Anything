// Calibration cases for d.audit(): two healthy scenes that must pass, and one broken scene per check that must fail it.
import { createDiorama } from '../diorama.js';

const kase = new URLSearchParams(location.search).get('case') || 'slots';
const d = createDiorama(document.querySelector('#stage'), { look: 'toon' });
const CASES = {
  // Healthy: a bakery composed only with slots.
  slots() {
    d.room({ w: 16, d: 12, floor: 'planks' });
    d.prop('counter', { slot: 'floor', w: 5, id: 'counter' });
    d.prop('oven', { slot: 'corner', id: 'oven' });
    d.prop('shelf', { slot: 'back-wall', w: 2.4 }); d.prop('shelf', { slot: 'back-wall', w: 2 });
    d.prop('table', { slot: 'front', w: 2.4, id: 'table' });
    d.prop('chair', { slot: 'around:table' }); d.prop('chair', { slot: 'around:table' });
    d.prop('barrel', { slot: 'left-wall' }); d.prop('sack', { slot: 'left-wall' }); d.prop('crate', { slot: 'left-wall' });
    d.prop('plant', { slot: 'corner', s: 1.2 }); d.prop('rug', { x: -3, z: 3, w: 3.4, d: 2.2 });
    d.prop('bread', { slot: 'on:counter' }); d.prop('jar', { slot: 'on:counter' }); d.prop('cup', { slot: 'on:table' });
    d.person('baker', { slot: 'behind:counter', outfit: '#e8483a', hat: 'chef', hairStyle: 'none', apron: '#fffdf6', face: 'smile' });
    d.person('customer', { slot: 'front:counter', outfit: '#2f3f73', hairStyle: 'bob', face: 'happy' });
    d.person('helper', { slot: 'beside:oven', outfit: '#6d5890', hairStyle: 'ponytail' });
  },
  // Healthy: the hand-placed gallery village.
  yard() {
    d.yard({ w: 22, d: 16 });
    d.prop('house', { x: -5, z: -5, id: 'house' }); d.prop('house', { x: 4.5, z: -6 });
    d.prop('well', { x: 1, z: -1.5, id: 'well' }); d.prop('stall', { x: 6, z: 0.5, ry: -0.6, id: 'stall' });
    for (const [x, z, s] of [[-8, -1, 1.1], [-7, 3, 0.9], [9, -4, 1.2]]) d.prop('tree', { x, z, s });
    d.prop('fence', { x: -4, z: 4, w: 4 }); d.prop('cart', { x: -2.5, z: 1.2, ry: 0.4, id: 'cart' });
    d.person('farmer', { x: 0.5, z: 2, ry: -0.3, hat: 'straw', hairStyle: 'none' });
    d.person('vendor', { slot: 'beside:stall', hairStyle: 'bun', face: 'smile' });
  },
  overlap() { CASES.slots(); d.prop('crate', { x: 0.5, z: -1.6, id: 'stuck-crate' }); },
  hidden() { CASES.slots(); d.prop('cabinet', { x: 4.2, z: 4.2 }); d.person('shy', { x: 4.2, z: 3.3, scale: 0.7 }); },
  edge() { CASES.slots(); d.person('wanderer', { x: 7.8, z: 5.8 }); },
  bare() { d.room({ w: 16, d: 12 }); d.prop('table', { x: -5, z: -4, id: 'table' }); d.person('alone', { x: -4, z: -3 }); },
  tiny() { CASES.slots(); d.person('mouse', { x: -6, z: -5, scale: 0.25 }); },
};
let error = null;
try { CASES[kase](); } catch (e) { error = e.message; }
d.bake();
d.view(innerWidth, innerHeight, 1);
d.update(0, 0, true);
const result = error ? { ok: false, error } : d.audit();
document.querySelector('#out').textContent = `${kase}: ${JSON.stringify(result, null, 1)}`;
window.__audit = { case: kase, ...result };
window.__diorama = d;
