// Material looks for the diorama kit. Each look sets shading, outlines, segment density and the geometry
// used for rounded parts, so the same set and cast read as cel-shaded toy, faceted low-poly, soft clay or voxel.

export const PALETTE = {
  ink: '#1d2747', sky: '#f6e7cc', skyLight: '#fff4dc', groundLight: '#c9a27a', sun: '#fff1d6',
  wall: '#f4e2c1', trim: '#7fb5a9', floorA: '#f7e5c4', floorB: '#efcfa1',
  wood: '#c9864e', woodDark: '#9a5d33', woodLight: '#e2a96b', brass: '#e9b949', paper: '#fffdf6', glass: '#bfe3f2',
  skinA: '#ffd7b5', skinB: '#e9b48a', skinC: '#b97a52', accent: '#e8483a', accent2: '#f5c33b', navy: '#2f3f73',
  skyTop: '#9fcbea', leaf: '#5aa65a', leafLight: '#79bf5e', grass: '#9fcf72', grassDark: '#7db35a', path: '#e8d3a6', stone: '#b9b2a6',
};

/** A box with bevelled edges: corners pulled onto spheres of radius r, normals following the bevel. */
export function roundedBox(THREE, w, h, d, r = Math.min(0.06, Math.min(w, h, d) * 0.18)) {
  const g = new THREE.BoxGeometry(w, h, d, 3, 3, 3);
  if (r <= 0.002) return g;
  const pos = g.attributes.position, nor = g.attributes.normal, p = new THREE.Vector3(), q = new THREE.Vector3();
  const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
  // Move the inner rows of each face next to the edge so the bevel is narrow and the faces stay flat.
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    p.set(Math.abs(p.x) < w / 2 - 1e-4 ? Math.sign(p.x) * (w / 2 - r) * (Math.abs(p.x) > 1e-4 ? 1 : 0) : p.x,
      Math.abs(p.y) < h / 2 - 1e-4 ? Math.sign(p.y) * (h / 2 - r) * (Math.abs(p.y) > 1e-4 ? 1 : 0) : p.y,
      Math.abs(p.z) < d / 2 - 1e-4 ? Math.sign(p.z) * (d / 2 - r) * (Math.abs(p.z) > 1e-4 ? 1 : 0) : p.z);
    q.set(Math.max(-hx, Math.min(hx, p.x)), Math.max(-hy, Math.min(hy, p.y)), Math.max(-hz, Math.min(hz, p.z)));
    const n = p.clone().sub(q);
    if (n.lengthSq() > 1e-10) { n.normalize(); p.copy(q).addScaledVector(n, r); nor.setXYZ(i, n.x, n.y, n.z); }
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

const round = (THREE, lod) => ({
  box: (w, h, d) => roundedBox(THREE, w, h, d),
  sphere: (r, w = 24, h = 18, ...rest) => new THREE.SphereGeometry(r, lod(w), lod(h), ...rest),
  capsule: (r, len, cap = 6, radial = 14) => new THREE.CapsuleGeometry(r, len, lod(cap), lod(radial)),
  cylinder: (rt, rb, h, radial = 16, ...rest) => new THREE.CylinderGeometry(rt, rb, h, lod(radial), ...rest),
  cone: (r, h, radial = 16, ...rest) => new THREE.ConeGeometry(r, h, lod(radial), ...rest),
  torus: (r, tube, radial = 8, tubular = 18, arc) => new THREE.TorusGeometry(r, tube, lod(radial), lod(tubular), arc),
});

// Voxel swaps every rounded part for a box of the same extent.
const voxel = (THREE, lod) => {
  const base = { ...round(THREE, lod), box: (w, h, d) => new THREE.BoxGeometry(w, h, d) };
  const cube = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  return {
    ...base,
    sphere: (r, w, h, phiStart, phiLength, thetaStart, thetaLength) => thetaLength && thetaLength < Math.PI * 0.7
      ? cube(r * 2.02, r * 0.9, r * 2.02).translate(0, r * 0.62, 0) : cube(r * 1.8, r * 1.8, r * 1.8),
    capsule: (r, len) => cube(r * 2, len + r * 2, r * 2),
    cylinder: (rt, rb, h) => cube(Math.max(rt, rb) * 1.9, h, Math.max(rt, rb) * 1.9),
    cone: (r, h) => cube(r * 1.5, h, r * 1.5),
  };
};

export const LOOKS = {
  // Cel bands with ink outlines: the courtroom look.
  toon: { shading: 'toon', ramp: [120, 205, 255], outline: 0.045, segments: 1, minSegments: 4, hemi: 1.7, sun: 2.4,
    palette: {}, geometry: round },
  // Faceted flat-shaded forms, no outlines, cooler sun.
  lowpoly: { shading: 'standard', flat: true, roughness: 0.92, outline: 0, segments: 0.32, minSegments: 3, hemi: 1.5, sun: 2.6,
    palette: { sky: '#e9efe6', skyLight: '#f5fbff', groundLight: '#b59a7c' }, geometry: round },
  // Smooth matte forms that step at 12 fps like stop motion.
  clay: { shading: 'standard', flat: false, roughness: 1, outline: 0, segments: 1.4, minSegments: 6, hemi: 1.45, sun: 2.2, boil: 12,
    palette: { sky: '#f3e3d3', skyLight: '#fff1e2', groundLight: '#c79a82', ink: '#3b2b2b' }, geometry: round },
  // Every rounded part becomes a block.
  voxel: { shading: 'standard', flat: true, roughness: 0.85, outline: 0, segments: 0.25, minSegments: 3, hemi: 1.6, sun: 2.4,
    palette: { sky: '#dcecf5', skyLight: '#f4fbff', groundLight: '#a99070' }, geometry: voxel },
};
