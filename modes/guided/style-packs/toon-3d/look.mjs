import { nativePack } from '../_shared/look/three/pack.mjs';

export default nativePack('toon-3d', {
  forms: { ornament: 'facet' },
  world: { sky: '#aaa6d7', fill: '#fff1c4', shade: '#443756', key: '#ffdfab', fillPower: 1.8, keyPower: 2.4 },
  ramp: [65, 142, 238],
  effect: 'stamp',
  model: 'graphic',
});
