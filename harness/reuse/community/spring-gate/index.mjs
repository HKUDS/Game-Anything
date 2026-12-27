import { sculpt, pi, tau, sin, cos, sqrt } from '../atelier/sculpt.mjs';
export function createShrine(T) {
  const {
    root: p,
    group,
    mat,
    mesh,
    ball,
    box,
    cyl,
    rod,
    ring,
    tube,
    surface,
    finish,
    gold,
    brass,
    ink,
    ivory,
  } = sculpt(T);
  const vermilion = 0xd62f12,
    rock = 0x56516a,
    wood = 0x472134;
  const pond = mat(0x1d9c9f, 0.28, 0.23);
  cyl(p, ink, 0, 0.18, 0, 2.54, 0.29, 2.31, 56);
  cyl(p, gold, 0, 0.082, 0, 2.37, 0.06);
  cyl(p, pond, 0, 0.33, 0, 2.47, 0.09, 2.47, 64);
  function stone(x, y, z, w, h, d, c) {
    const m = mesh(p, new T.DodecahedronGeometry(1), c, x, y, z);
    m.scale.set(w, h, d);
    m.rotation.y = x * y;
    return m;
  }
  for (let i = 0; i < 29; i++) {
    const x = 1.92 * sin(i * 2.4),
      z = -0.38 + 0.85 * cos(i * 1.75),
      h = 1.24 + 0.21 * sin(i * 17);
    stone(x, 0.89 - (Math.abs(x) < 0.94 ? 0.36 : 0), z, 0.55, h, 0.61, [rock, 0x3b354d, 0x716378][i % 3]);
    stone(
      x,
      0.92 + h * 0.81 - (Math.abs(x) < 0.94 ? 0.36 : 0),
      z,
      0.56,
      0.24,
      0.62,
      i % 2 ? 0x647934 : 0x818238,
    );
  }
  for (const s of [-1, 1])
    for (let j = 0; j < 6; j++) {
      const x = s * (0.96 + 0.55 * cos(j)),
        z = 1.2 + 0.51 * sin(j);
      stone(x, 0.34, z, 0.34, 0.29, 0.41, rock);
      stone(x, 0.51, z, 0.31, 0.16, 0.39, 0x738030);
    }
  const falls = group(p);
  for (let i = -9; i <= 9; i++) {
    const x = i * 0.066;
    tube(
      falls,
      [0x8ffbfa, 0x68d2e3, 0xbffffb, 0x4fb9cd][(i + 9) % 4],
      [
        [x, 2.06, -0.5],
        [x, 2.04, 0.33],
        [x, 1.94, 0.79],
        [x, 1.63, 0.95],
        [x, 0.38, 1.12 + 0.07 * sin(i)],
      ],
      0.062 + 0.012 * cos(i),
    );
  }
  const streams = [];
  for (let i = 0; i < 20; i++)
    streams.push(ball(falls, 0xe7ffff, 0.54 * sin(i * 4), 0, 1.1, 0.013, 0.107, 0.016, 8));
  const foam = [];
  for (let j = 0; j < 34; j++)
    foam.push(ball(p, 0xdffff7, 0.61 * sin(j * 4), 0.43, 1.16 + 0.21 * cos(j * 2), 0.14, 0.11, 0.16, 10));
  for (let i = 0; i < 4; i++) {
    const m = ring(p, 0x9eeacf, 0, 0.386, 1.16, 0.44 + 0.197 * i, 0.012);
    m.scale.y = 0.65;
  }
  const gate = group(p, 0, 2.05, 0);
  for (const s of [-1, 1]) {
    const leg = group(gate, s * 0.95, 0, 0);
    leg.rotation.z = s * 0.056;
    cyl(leg, vermilion, 0, 0.92, 0, 0.121, 2.04, 0.148);
    for (const [y, r, h, c] of [
      [0.06, 0.235, 0.3, rock],
      [0.26, 0.167, 0.44, ink],
      [0.51, 0.171, 0.049, gold],
      [1.98, 0.18, 0.11, ink],
    ])
      cyl(leg, c, 0, y, 0, r, h);
    const beacon = group(gate, s * 1.36, -0.11, 0.26);
    cyl(beacon, ink, 0, 0.32, 0, 0.081, 0.67, 0.128, 6);
    cyl(beacon, ink, 0, 0.64, 0, 0.238, 0.066, 0.232, 6);
    cyl(beacon, 0xffb026, 0, 0.803, 0, 0.145, 0.28, 0.145, 6);
    cyl(beacon, ink, 0, 1, 0, 0.037, 0.19, 0.313, 6);
    ball(beacon, gold, 0, 1.14, 0, 0.063);
  }
  box(gate, vermilion, 0, 1.48, 0, 2.74, 0.149, 0.15);
  for (const [y, c, w, h] of [
    [1.98, vermilion, 1.53, 0.15],
    [2.13, ink, 1.79, 0.17],
  ]) {
    for (let i = -21; i <= 21; i++) {
      const x = (w * i) / 21;
      box(gate, c, x, y + 0.16 * (x / w) ** 4, 0, w / 20, h, 0.37, 0.008);
    }
  }
  box(gate, gold, 0, 1.73, 0.113, 0.363, 0.55, 0.11);
  box(gate, ink, 0, 1.73, 0.176, 0.304, 0.474, 0.04);
  tube(
    gate,
    0xe9b95c,
    [
      [-0.9, 1.41, 0],
      [0, 1.16, 0],
      [0.9, 1.41, 0],
    ],
    0.033,
  );
  for (let i = -2; i <= 2; i++)
    box(gate, ivory, i * 0.27, 1.021 + 0.021 * i * i, 0.01, 0.082, 0.24, 0.031).rotation.z = 0.26;
  // Windswept cherry branches and small clusters of blossoms.
  for (const s of [-1, 1]) {
    const tree = group(p, s * 1.64, 1.71, -0.57);
    tree.scale.setScalar(s < 0 ? 1.03 : 0.68);
    for (let j = 0; j < 8; j++) {
      const a = j * 2.4,
        x = s * 0.27 + 0.65 * sin(a),
        y = 1.48 + 0.78 * (j / 7),
        z = 0.65 * cos(a);
      const start = [0, 0, 0],
        joint = [s * 0.26, 0.97, 0],
        fork = [x * 0.62, y * 0.74, z * 0.48];
      if (!j) rod(tree, wood, start, joint, 0.196, 0.106);
      rod(tree, wood, joint, fork, 0.088, 0.052);
      rod(tree, wood, fork, [x, y, z], 0.062, 0.021);
      for (let k = 0; k < 9; k++) {
        const r = k * 0.046;
        const flower = mesh(
          tree,
          new T.IcosahedronGeometry(1),
          [0xf86d8f, 0xff91a7, 0xffbacb, 0xffdae1][k % 4],
          x + r * sin(k * 2.4),
          y + 0.131 * sin(j * k),
          z + r * cos(k * 2.4),
        );
        flower.scale.set(0.268, 0.215, 0.26);
      }
    }
  }
  const petals = Array.from({ length: 46 }, (_, j) =>
    ball(p, j % 2 ? 0xffccd9 : 0xf56697, 0, 0, 0, 0.052, 0.015, 0.031, 8),
  );
  return finish((t) => {
    streams.forEach((m, i) => {
      const q = (t * 1.28 + i * 0.618) % 1;
      m.position.y = 1.65 - 1.18 * q;
      m.position.z = 1.035 + 0.184 * q + 0.044 * sin(i);
    });
    petals.forEach((m, j) => {
      m.position.set(
        1.87 * sin(j) + 0.31 * cos(t + j),
        0.39 + ((j * 0.71 + 3.6 - ((t * 0.51) % 3.6)) % 3.6),
        1.61 * cos(j * 6),
      );
      m.rotation.z = j + t * 2;
    });
    foam.forEach((m, i) => (m.position.y = 0.455 + 0.071 * cos(6 * t + i)));
  });
}
