import { nativePack } from '../_shared/look/three/pack.mjs';

export default nativePack('voxel-workshop', {
  forms: { cargo: 'block', vehicle: 'block', ornament: 'block', round: 'block' },
  world: { sky: '#e4ceaf', fill: '#fff0d5', shade: '#483138', key: '#ffe6c4', fillPower: 1.65, keyPower: 2.4 },
  effect: 'particles',
  model: 'block',
});
