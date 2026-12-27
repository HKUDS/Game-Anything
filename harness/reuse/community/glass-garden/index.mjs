import { sculpt, pi, tau, sin, cos } from '../atelier/sculpt.mjs';
export function createGarden(T) {
  const {
    root: p,
    group,
    mat,
    ball,
    cyl,
    rod,
    ring,
    tube,
    leaf,
    surface,
    finish,
    gold,
    brass,
    ink,
  } = sculpt(T);
  const glass = mat(0x8fede3, 0.21, 0.18, { transparent: true, opacity: 0.125, depthWrite: false });
  const vessel = group(p);
  vessel.rotation.y = 0.19;
  const cross = [
    [1.63, 0.25],
    [2.02, 1.14],
    [1.83, 2.58],
    [0.66, 3.85],
    [0.66, 4.12],
  ];
  function vertex(i, k) {
    const [r, h] = cross[k],
      a = (tau * i) / 8;
    return [r * sin(a), h, r * cos(a)];
  }
  cyl(vessel, brass, 0, 0.226, 0, 1.75, 0.34, 1.61, 8);
  cyl(vessel, gold, 0, 0.12, 0, 1.7, 0.086, 1.7, 8);
  cyl(vessel, 0x693f32, 0, 0.52, 0, 1.83, 0.38, 1.64, 8);
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 5; j++) {
      const a = vertex(i, j),
        b = vertex(i + 1, j);
      ball(vessel, gold, ...a, 0.079);
      rod(vessel, gold, a, b, 0.043);
      if (j === 4) continue;
      const c = vertex(i, j + 1),
        d = vertex(i + 1, j + 1);
      rod(vessel, brass, a, c, 0.046);
      surface(vessel, glass, 1, 1, (u, v) => (v ? (u ? d : c) : u ? b : a));
    }
    rod(vessel, gold, vertex(i, 3), vertex(i + 1, 4), 0.021);
  }
  for (let j = 0; j < 110; j++) {
    const a = j * 2.4,
      r = 1.63 * Math.sqrt(j / 110);
    ball(
      vessel,
      [0xe6bc86, 0x87462c, 0xb77b43, 0x55362e][j % 4],
      r * sin(a),
      0.73,
      r * cos(a),
      0.158,
      0.12,
      0.149,
      10,
    );
  }
  const palette = [
    [0x264d4b, 0x459779, 0x96c37d],
    [0x5a4865, 0xb65f76, 0xffb89d],
    [0x0e5254, 0x479896, 0xaad9ad],
  ];
  for (const [x, y, z, r, k] of [
    [-0.48, 0.96, -0.28, 1.03, 0],
    [0.76, 0.81, 0.55, 0.69, 1],
    [-0.47, 0.81, 0.88, 0.62, 2],
    [0.95, 0.93, -0.59, 0.68, 2],
    [-1.17, 0.86, 0.24, 0.45, 1],
    [0.22, 0.86, 1.24, 0.28, 0],
  ]) {
    const plant = group(p, x, y, z);
    plant.scale.setScalar(r);
    for (let j = 0; j < 28; j++) {
      const a = j * 2.4,
        l = 1.06 - j * 0.029;
      const m = leaf(
        plant,
        palette[k][Math.floor(j / 10)],
        0,
        j * 0.014,
        0,
        l,
        l * 0.61,
        -l * 0.26,
        a,
        1.55 - 0.051 * j,
      );
      m.rotateZ(0.12 * sin(j));
    }
  }
  const flower = group(p, -0.31, 1.1, -0.38);
  for (let j = 0; j < 3; j++) {
    const x = -0.63 + 0.53 * j,
      h = 1.21 + 0.63 * sin(3 * j + 4) ** 2;
    tube(
      flower,
      0x2a7155,
      [
        [0, 0, 0],
        [x * 0.48, h * 0.5, 0.16],
        [x, h, 0],
      ],
      0.028,
    );
    for (let i = 0; i < 12; i++)
      leaf(flower, i % 2 ? 0xff6440 : 0xffb53f, x, h, 0, 0.35, 0.17, 0.033, i * 2.4, 0.18 + i * 0.087);
    for (let i = 0; i < 4; i++)
      leaf(
        flower,
        0x6f9850,
        x * (0.3 + 0.131 * i),
        h * (0.3 + 0.131 * i),
        0.079,
        0.32,
        0.14,
        0.09,
        i * 2.4,
        0.91,
      );
  }
  const bug = group(p, 1.05, 2.45, 0.62);
  ball(bug, ink, 0, 0, 0, 0.039, 0.152, 0.039);
  const wings = [];
  for (const s of [-1, 1]) {
    const f = group(bug);
    wings.push([f, s]);
    for (const [r, y] of [
      [0.166, 0.08],
      [0.116, -0.126],
    ]) {
      ball(f, ink, s * r, y, 0, r, r * 0.93, 0.026);
      ball(f, 0xf78719, s * r, y, 0.022, r * 0.83, r * 0.71, 0.018);
      for (let j = 0; j < 4; j++)
        ball(f, 0xffde98, s * r * (1.1 + 0.45 * sin(j)), y + 0.55 * r * cos(j), 0.037, 0.018);
    }
  }
  return finish((t) => {
    bug.position.y = 2.42 + 0.11 * sin(t * 2);
    for (const [m, s] of wings) m.rotation.y = s * (0.64 + 0.46 * sin(t * 8));
  });
}
