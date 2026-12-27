import { sculpt, pi, tau, sin, cos, sqrt } from '../atelier/sculpt.mjs';
export function createMask(T) {
  const { root: p, group, mat, ball, rod, ring, tube, leaf, surface, cyl, finish, gold, ink } = sculpt(T);
  const face = group(p, 0, 2.51, 0),
    red = mat(0xc61724, 0.23, 0.32),
    bone = mat(0xffedd1, 0.11, 0.31);
  const width = (y) => 1.55 * sqrt(Math.max(0, 1 - (y / 1.68) ** 2)) * (1 + 0.19 * y);
  function z(x, y) {
    return (
      0.96 * sqrt(Math.max(0, 1 - (x / (width(y) || 0.01)) ** 2)) * sqrt(Math.max(0, 1 - (y / 1.68) ** 2)) +
      0.74 * Math.exp(-x * x * 4 - 3 * (y + 1) ** 2)
    );
  }
  surface(face, bone, 84, 90, (u, v) => {
    const y = 3.36 * v - 1.68,
      x = (u * 2 - 1) * width(y);
    return [x, y, z(x, y)];
  });
  // Recessed backing and lacquered rim follow the shell silhouette.
  surface(face, ink, 72, 64, (u, v) => {
    const y = 3.36 * v - 1.68,
      x = (u * 2 - 1) * width(y);
    return [x, y, z(x, y) - 0.085];
  });
  for (const s of [-1, 1])
    surface(face, red, 1, 76, (u, v) => {
      const y = 3.36 * v - 1.68,
        x = s * width(y);
      return [x, y, z(x, y) - 0.085 * u];
    });
  const ornaments = [];
  for (const s of [-1, 1]) {
    function ear(c, offset, ratio) {
      surface(face, c, 32, 36, (u, v) => {
        const w = (u * 2 - 1) * (0.63 * (1 - v) ** 0.71) * ratio;
        return [
          s * (1.03 + 0.72 * v * ratio + w),
          0.68 + 1.89 * v * ratio + 0.26 * offset + 0.25 * w,
          0.06 + 0.45 * sin(pi * u) * (1 - v) + offset * 0.075,
        ];
      });
    }
    ear(bone, 0, 1);
    ear(red, 1, 0.84);
    function stroke(points, c, r) {
      tube(
        face,
        c,
        points.map(([x, y]) => [x * s, y, z(x, y) + 0.042]),
        r,
      );
    }
    function brush(c, start, end, arc, thick) {
      surface(face, c, 36, 8, (u, v) => {
        const x = start[0] + (end[0] - start[0]) * u,
          y =
            start[1] + (end[1] - start[1]) * u + arc * sin(pi * u) + (v - 0.5) * thick * sin(pi * u) ** 0.76;
        return [s * x, y, z(x, y) + 0.037 + 0.024 * sin(pi * v)];
      });
    }
    brush(red, [0.16, 0.08], [1.45, 0.54], -0.18, 0.48);
    brush(ink, [0.21, 0.062], [1.42, 0.4], -0.174, 0.26);
    brush(gold, [0.29, 0.03], [1.22, 0.22], -0.1, 0.042);
    brush(red, [0.29, 0.47], [1.24, 0.84], 0.09, 0.12);
    for (let j = 0; j < 3; j++)
      brush(
        j === 1 ? gold : red,
        [0.52, -0.42 - j * 0.21],
        [1.42 - j * 0.14, -0.01 - j * 0.21],
        -0.04,
        0.12 - j * 0.018,
      );
    stroke(
      [
        [0.05, -1.25],
        [0.21, -1.29],
        [0.52, -1.14],
      ],
      red,
      0.039,
    );
    stroke(
      [
        [0.075, 0.63],
        [0.3, 0.94],
        [0.23, 1.22],
        [0.44, 1.45],
      ],
      red,
      0.045,
    );
    for (let j = 0; j < 3; j++) {
      const x = 0.49 + j * 0.111,
        y = 0.96 + j * 0.038;
      ball(face, gold, s * x, y, z(x, y) + 0.035, 0.044);
    }
    const cord = group(face, s * 1.48, 0.1, 0);
    ornaments.push(cord);
    tube(
      cord,
      red,
      [
        [0, 0, 0],
        [s * 0.45, -0.18, 0.05],
        [s * 0.52, -0.6, 0.14],
        [s * 0.44, -1.05, 0.26],
      ],
      0.046,
    );
    const knot = group(cord, s * 0.44, -1.04, 0.26);
    ring(knot, gold, 0, 0.15, 0, 0.165, 0.033, true);
    ball(knot, red, 0, -0.013, 0, 0.161);
    cyl(knot, gold, 0, -0.17, 0, 0.135, 0.17, 0.15);
    for (let i = 0; i < 25; i++) {
      const a = (i * tau) / 25;
      tube(
        knot,
        i % 6 === 0 ? gold : red,
        [
          [0.095 * sin(a), -0.21, 0.095 * cos(a)],
          [0.126 * sin(a), -0.65, 0.126 * cos(a)],
          [0.204 * sin(a) + 0.055 * s, -1.08 + 0.072 * cos(3 * a), 0.204 * cos(a)],
        ],
        0.026,
      );
    }
  }
  ball(face, ink, 0, -1, 1.51, 0.237, 0.139, 0.129);
  for (let j = 0; j < 2; j++) {
    const flower = group(face, -1.27 + j * 0.38, 0.92 + j * 0.272, 0.64);
    flower.scale.setScalar(j ? 0.6 : 1);
    for (let i = 0; i < 10; i++) {
      const f = group(flower);
      f.rotation.z = i * 2.4;
      ball(
        f,
        i < 5 ? red : gold,
        0,
        i < 5 ? 0.26 : 0.13,
        i * 0.014,
        i < 5 ? 0.15 : 0.08,
        i < 5 ? 0.23 : 0.125,
        0.067,
      );
    }
    ball(flower, ink, 0, 0, 0.17, 0.091);
  }
  ball(face, gold, 0, 0.81, z(0, 0.81) + 0.03, 0.101, 0.26, 0.07);
  return finish((t) => ornaments.forEach((m, i) => (m.rotation.z = 0.069 * sin(t * 2 + i))));
}
