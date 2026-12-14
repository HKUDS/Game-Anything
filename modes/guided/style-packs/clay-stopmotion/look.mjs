import { nativePack } from '../_shared/look/three/pack.mjs';

export default nativePack('clay-stopmotion', {
  forms: { cargo: 'soft', vehicle: 'soft', fixture: 'soft', round: 'drum' },
  smooth: true,
  world: { sky: '#c9ae95', fill: '#ffe5be', shade: '#584555', key: '#ffe1ad', fillPower: 1.7, keyPower: 2.1 },
  effect: 'held-pose',
  model: 'rounded',
});
