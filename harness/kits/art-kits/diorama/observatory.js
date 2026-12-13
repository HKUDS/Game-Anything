// Miniature astronomical instruments. All parts use the host look, shadow and bake pipeline.
export const SKY_PROPS = ['observatory', 'telescope', 'orrery'];

export function skyBuilders({ THREE, geo, part, C }, live) {
  const tau = Math.PI * 2;
  function place(parent, geometry, color, x, y, z, outline = 0) {
    const m = part(geometry, color, { outline });
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }
  function pivot(parent, x, y, z) {
    const node = new THREE.Group();
    node.position.set(x, y, z);
    parent.add(node);
    return node;
  }
  const band = (g, r, h, y, color) => place(g, geo.cylinder(r, r, h, 32), color, 0, y, 0);
  function barrel(g, color) {
    place(g, geo.cylinder(0.28, 0.19, 1.75, 24), color, 0, 0, 0);
    for (const [r, h, y, paint] of [
      [0.21, 0.1, -0.85, C.brass], [0.105, 0.35, -1.05, C.ink], [0.135, 0.07, -1.23, C.brass],
      [0.25, 0.14, -0.25, C.brass], [0.27, 0.05, 0.4, C.brass], [0.34, 0.3, 0.9, C.brass],
      [0.31, 0.035, 1.055, C.ink], [0.25, 0.04, 1.07, '#2a8598'],
    ]) band(g, r, h, y, paint);
    place(g, geo.sphere(0.07, 8, 6), C.paper, 0.09, 1.09, 0.1).scale.y = 0.2;
  }
  return {
    observatory(g, { color = '#247b83' }) {
      band(g, 1.82, 0.32, 0.16, C.navy);
      band(g, 1.7, 2.25, 1.42, '#fae1b6');
      band(g, 1.76, 0.09, 0.41, C.brass);
      band(g, 1.84, 0.23, 2.54, C.navy);
      band(g, 1.89, 0.09, 2.68, C.brass);
      for (let i = 0; i < 12; i++) {
        const wall = pivot(g, 0, 0, 0);
        wall.rotation.y = i * tau / 12;
        if (i % 2) {
          place(wall, geo.box(0.13, 2, 0.14), C.wood, 0, 1.44, 1.66);
        } else if (i) {
          place(wall, geo.cylinder(0.37, 0.37, 0.13, 18), C.navy, 0, 1.54, 1.69).rotation.x = tau / 4;
          place(wall, geo.cylinder(0.3, 0.3, 0.1, 18), '#ffda70', 0, 1.54, 1.74).rotation.x = tau / 4;
          for (const turn of [0, tau / 4]) place(wall, geo.box(0.055, 0.63, 0.04), C.woodDark, 0, 1.54, 1.8).rotation.z = turn;
        }
      }
      place(g, geo.box(1.04, 1.67, 0.18), C.navy, 0, 1.11, 1.68);
      for (const side of [-1, 1]) {
        place(g, geo.box(0.41, 1.49, 0.1), color, side * 0.22, 1.1, 1.78);
        place(g, geo.sphere(0.063, 8, 6), C.brass, side * 0.1, 1.03, 1.87);
      }
      place(g, geo.box(1.37, 0.18, 0.48), C.woodDark, 0, 1.96, 1.82);
      for (let i = 0; i < 2; i++) place(g, geo.box(1.62 - i * 0.19, 0.16, 0.48), C.stone, 0, 0.08 + i * 0.16, 2.21 - i * 0.33);
      const dome = pivot(g, 0, 2.72, 0);
      place(dome, geo.sphere(1.76, 36, 12, 0, tau, 0, tau / 4), color, 0, 0, 0);
      for (let i = 0; i < 6; i++) {
        place(dome, geo.torus(1.76, 0.035, 5, 24, Math.PI), C.brass, 0, 0, 0).rotation.y = i * tau / 12;
      }
      band(dome, 0.22, 0.16, 1.77, C.brass);
      const lens = pivot(dome, 0, 0, 0);
      lens.rotation.set(1.04, 0, 0, 'YXZ');
      const tube = pivot(lens, 0, 1.74, 0);
      tube.scale.setScalar(1.45);
      barrel(tube, C.navy);
      return 4.8;
    },
    telescope(g, { color = C.navy }) {
      for (let i = 0; i < 3; i++) {
        const leg = pivot(g, 0, 0, 0);
        leg.rotation.y = i * tau / 3 + Math.PI;
        place(leg, geo.box(0.16, 1.66, 0.16), C.woodDark, 0, 0.84, 0.38).rotation.x = -0.43;
        place(leg, geo.box(0.2, 0.16, 0.2), C.brass, 0, 0.08, 0.73);
      }
      band(g, 0.39, 0.08, 0.93, C.brass);
      band(g, 0.23, 0.16, 1.57, C.brass);
      band(g, 0.12, 0.39, 1.79, C.ink);
      const tube = pivot(g, 0, 2, 0);
      tube.rotation.x = 1.02;
      barrel(tube, color);
      return 2.9;
    },
    orrery(g, { color = C.navy }) {
      band(g, 0.76, 0.16, 0.08, C.woodDark);
      band(g, 0.65, 0.09, 0.2, C.brass);
      place(g, geo.cylinder(0.28, 0.43, 0.55), color, 0, 0.51, 0);
      band(g, 0.56, 0.11, 0.83, C.brass);
      band(g, 0.08, 0.8, 1.22, C.wood);
      place(g, geo.sphere(0.34), '#ffad35', 0, 1.63, 0);
      for (const [r, size, y, paint, speed] of [[0.65, 0.12, 1.46, C.accent, 0.85], [1, 0.21, 1.3, '#31a8ad', -0.35]]) {
        place(g, geo.torus(r, 0.024, 5, 36), C.brass, 0, y, 0).rotation.x = tau / 4;
        const arm = pivot(g, 0, y, 0);
        arm.userData.live = true;
        place(arm, geo.box(r, 0.046, 0.046), C.brass, r / 2, 0, 0);
        place(arm, geo.sphere(size, 16, 12), paint, r, 0, 0);
        if (r === 1) place(arm, geo.torus(0.31, 0.028), C.paper, r, 0, 0).rotation.x = 1.1;
        live.push({ kind: 'orbit', mesh: arm, speed, phase: r === 1 ? 0.4 : 3.8 });
      }
      return 1.97;
    },
  };
}
