import { sculpt, pi, tau, sin, cos, sqrt } from '../atelier/sculpt.mjs';
export function createBeetle(T) {
  const { root, group, mat, ball, rod, ring, tube, lathe, mesh, surface, finish, gold, brass, ink, ivory } =
    sculpt(T);
  const p = group(root, 0, 0.86, 0),
    shell = mat(0x017e78, 0.75, 0.19),
    ruby = mat(0x900e33, 0.45, 0.14);
  const iridescent = mat(0xffffff, 0.72, 0.24, { vertexColors: true });
  const wings = [];
  ball(p, ink, 0, 0, 0.5, 1, 0.44, 1.46, 48);
  for (let j = 0; j < 8; j++) ball(p, brass, 0, -0.13, -0.31 + j * 0.27, 0.96 - 0.014 * j * j, 0.34, 0.22);
  ball(p, shell, 0, 0.05, -0.88, 0.87, 0.51, 0.63, 48);
  ball(p, ink, 0, 0.03, -1.43, 0.57, 0.36, 0.49);
  for (const s of [-1, 1]) {
    const wing = group(p, s * 0.025, 0.08, -0.49);
    wings.push([wing, s]);
    function point(u, v) {
      const a = 0.13 + v * (pi - 0.16),
        b = u * pi * 0.56,
        r = sin(a) ** 0.71;
      return [s * r * sin(b), 0.63 * r * cos(b), 1.22 - 1.22 * cos(a)];
    }
    surface(wing, iridescent, 48, 72, (u, v) => {
      const k = 0.51 + 0.25 * cos(7 * v + 2 * u) + 0.03 * cos(u * 86);
      return [...point(u, v), new T.Color().setHSL(k, 0.83, 0.28 + 0.09 * sin(v * pi))];
    });
    for (const u of [0, 0.95])
      tube(
        wing,
        gold,
        Array.from({ length: 38 }, (_, i) => point(u, i / 37)),
        0.029,
      );
    for (let j = 1; j < 12; j++) {
      const u = j / 13;
      tube(
        wing,
        j % 3 === 0 ? gold : shell,
        Array.from({ length: 33 }, (_, i) => point(u, 0.09 + 0.026 * i)),
        0.011,
      );
      for (let i = 0; i < 13; i++) {
        const [x, y, z] = point(u, 0.17 + i * 0.051);
        ball(wing, j % 3 === 1 ? gold : ink, x, y, z, 0.024, 0.018, 0.03, 8);
      }
    }
    for (let j = 0; j < 3; j++) {
      const z = -1 + j * 0.79,
        d = (j - 1) * 1.12;
      const a = [0.61 * s, 0, z],
        b = [1.22 * s, 0.06, z + d * 0.52],
        c = [1.62 * s, -0.53, z + d * 0.93],
        e = [2 * s, -0.8, z + d * 0.77];
      rod(p, brass, a, b, 0.14, 0.09);
      rod(p, ink, b, c, 0.115, 0.06);
      rod(p, gold, c, e, 0.068, 0.022);
      for (const q of [a, b, c]) ball(p, gold, ...q, 0.101);
      tube(p, ink, [e, [2.16 * s, -0.82, z + d * 0.73], [2.22 * s, -0.79, z + d * 0.85]], 0.035);
      for (let k = 1; k <= 4; k++)
        rod(
          p,
          gold,
          [s * (1.22 + 0.08 * k), 0.06 - 0.118 * k, z + d * (0.52 + k * 0.082)],
          [s * (1.39 + 0.08 * k), 0.06 - 0.118 * k, z + d * (0.52 + k * 0.082) - 0.08],
          0.036,
          0.005,
        );
    }
    ball(p, ruby, s * 0.45, 0.16, -1.57, 0.165, 0.161, 0.158);
    tube(
      p,
      gold,
      [
        [s * 0.34, 0, -1.67],
        [s * 0.88, 0.1, -1.98],
        [s * 1.34, 0.27, -2.41],
        [s * 1.55, 0.44, -2.3],
      ],
      0.03,
    );
    ball(p, shell, s * 1.55, 0.44, -2.3, 0.09);
    tube(
      p,
      brass,
      [
        [0.23 * s, 0, -1.6],
        [0.35 * s, 0.05, -2],
        [0.13 * s, 0.1, -2.28],
      ],
      0.085,
    );
    for (let j = 0; j < 3; j++)
      tube(
        p,
        gold,
        [
          [0.07 * s, 0.556, -0.94 + j * 0.09],
          [0.38 * s, 0.5, -0.98 + j * 0.13],
          [0.7 * s, 0.36, -1.18 + j * 0.17],
        ],
        0.016,
      );
  }
  ring(p, gold, 0, 0.57, -0.89, 0.235, 0.038);
  ball(p, ruby, 0, 0.57, -0.89, 0.2, 0.126, 0.2);
  return finish((t) =>
    wings.forEach(([m, s]) => (m.rotation.y = s * (0.045 + 0.19 * (0.5 - 0.5 * cos(t * 1.3)) ** 4))),
  );
}
