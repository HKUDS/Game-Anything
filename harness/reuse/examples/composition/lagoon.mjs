// A removable reef school, alpine scenery and bridge sound on the host's clock.
// Use the repository's MIT modules with their bundled licenses. No autonomous loop.
import { create as school } from '../../b/reef-fish-school/index.mjs';
import { create as score } from '../../music/bridge-chip-score/index.mjs';
import { alpineTerrain } from '../../generators/expedition/terrain.mjs';
import { relief } from '../../generators/expedition/world.mjs';
import { dispatch } from '../../generators/expedition/queue.mjs';

export function lagoon({ THREE, scene, audioContext }) {
  const { mountains, trees } = alpineTerrain(THREE, false);
  trees.dispose();
  mountains.computeVertexNormals();
  const material = relief(THREE);
  const bank = new THREE.Mesh(mountains, material);
  bank.position.y = -8;
  scene.add(bank);
  const queue = dispatch('rescue');
  let fish = school({ THREE, scene });
  const sound = score({ audio: audioContext });
  let disposed = false;
  function removeSchool() {
    fish?.dispose();
    fish = null;
  }
  return {
    update(seconds) {
      if (disposed) return;
      fish?.update(seconds);
      bank.position.y = -8 + .15 * Math.sin(seconds);
    },
    allocate(seconds) {
      if (disposed) throw Error('Disposed lagoon');
      const state = queue.step(seconds);
      material.uniforms.sunlight.value = state.success ? 1 : .2;
      sound.play(state.success ? 'coin' : 'deny');
      return state;
    },
    removeSchool,
    dispose() {
      if (disposed) return;
      disposed = true;
      removeSchool();
      sound.dispose();
      scene.remove(bank);
      mountains.dispose();
      material.dispose();
    },
  };
}
