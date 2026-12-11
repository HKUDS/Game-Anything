import { role } from '../index.mjs';

const roles = {
  background: ['world', 'landmark', 'sky'],
  entity: ['actor', 'vehicle', 'cargo', 'wing'],
  tile: ['ground', 'deck', 'terrain'],
  link: ['track', 'beam', 'seam'],
  surface: ['mast', 'plate', 'fixture'],
  meter: ['instrument', 'dial'],
  hint: ['control', 'cue', 'signal', 'anchor'],
  effect: ['plume', 'contact', 'rejected-action', 'transfer', 'state-change', 'terminal-payoff'],
};
const states = ['idle', 'active', 'disabled', 'focused', 'warning', 'won', 'lost'];

function rounded(THREE) {
  const geometry = new THREE.BoxGeometry(1, 1, 1, 2, 2, 2);
  const positions = geometry.getAttribute('position');
  const point = new THREE.Vector3();
  const edge = new THREE.Vector3();
  for (let i = 0; i < positions.count; i++) {
    point.fromBufferAttribute(positions, i);
    edge.copy(point).clampScalar(-.4, .4);
    point.sub(edge).normalize().multiplyScalar(.1).add(edge);
    positions.setXYZ(i, point.x, point.y, point.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function nativePack(id, profile) {
  const paint = (look, THREE, d) => {
    if (d.role === 'world') return profile.world;
    let geometry = d.geometry;
    const shape = profile.forms[d.form];
    if (shape === 'soft') geometry = look.geometry(shape, () => rounded(THREE));
    if (shape === 'block') geometry = look.geometry(shape, () => new THREE.BoxGeometry());
    if (shape === 'facet') geometry = look.geometry(shape, () => new THREE.IcosahedronGeometry(.58, 0));
    if (shape === 'drum') geometry = look.geometry(shape, () => new THREE.CylinderGeometry(.5, .5, 1, 8));
    if (!geometry && d.form === 'box') geometry = look.geometry('box', () => new THREE.BoxGeometry());
    const material = d.material ?? (d.color !== undefined
      ? look.material(JSON.stringify([d.color, d.unlit, d.baked, d.properties]), () => {
        const options = { color: d.color, ...d.properties };
        if (d.unlit) return new THREE.MeshBasicMaterial(options);
        if (profile.ramp && !d.baked) {
          const gradientMap = look.material('toon-ramp', () => {
            const ramp = new THREE.DataTexture(new Uint8Array(profile.ramp), profile.ramp.length, 1, THREE.RedFormat);
            ramp.needsUpdate = true;
            return ramp;
          });
          return new THREE.MeshToonMaterial({ ...options, gradientMap });
        }
        return new THREE.MeshLambertMaterial({ flatShading: !profile.smooth || d.baked === true, ...options });
      }) : undefined);
    return { geometry, material };
  };
  return {
    id,
    profile,
    presentation: { default: { treatment: profile.effect } },
    ...Object.fromEntries(Object.entries(roles).map(([method, names]) =>
      [method, { fallback: paint, roles: Object.fromEntries(names.map((name) => [name, role(paint, states)])) }])),
  };
}
