import { sculpt, pi, tau, sin, cos, sqrt } from '../atelier/sculpt.mjs';
export function createLiner(T) {
  const {
    root,
    group,
    mat,
    ball,
    box,
    cyl,
    rod,
    ring,
    tube,
    surface,
    leaf,
    finish,
    gold,
    brass,
    ink,
    ivory,
  } = sculpt(T);
  const p = group(root, 0, 3.25, 0),
    red = 0xbc3f23,
    blue = 0x195572;
  const shape = (u, v) => {
    const a = v * tau,
      r = sin(pi * u) ** 0.43 * (1.63 - 1.54 * u) + 0.13 * u;
    return [-2.56 + 4.96 * u, r * cos(a) + 0.43 * u ** 4, r * 0.94 * sin(a)];
  };
  surface(p, mat(0xffffff, 0, 0.65, { vertexColors: true }), 112, 100, (u, v) => {
    const k = cos(v * tau),
      stripe = k < -0.38 + 0.095 * sin(9 * u);
    return [
      ...shape(u, v),
      stripe ? ((Math.abs(v - 0.5) * 50) % 1 < 0.21 ? 0xcd955d : 0xffe7b5) : k > 0.64 ? 0x328e9d : blue,
    ];
  });
  for (const u of [0.18, 0.39, 0.64, 0.81])
    tube(
      p,
      gold,
      Array.from({ length: 50 }, (_, i) => shape(u, i / 50)),
      0.027,
      true,
    );
  const fins = [];
  // Moored mailbags and cross braces under the gondola.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x = -0.93 + i * 0.41;
      ball(p, 0xb2642d, x, -2.05, 0.24 * s, 0.106, 0.174, 0.091);
      ring(p, gold, x, -1.97, 0.24 * s, 0.086, 0.013);
    }
    rod(p, gold, [-1.08, -1.47, 0.35 * s], [0.43, -0.92, 0.59 * s], 0.012);
    rod(p, gold, [0.43, -1.47, 0.35 * s], [-1.08, -0.92, 0.59 * s], 0.012);
  }
  for (const s of [-1, 1]) {
    const z = s * 0.955;
    ball(p, ink, -1.82, 0.04, z, 0.122, 0.133, 0.104);
    ball(p, ivory, -1.866, 0.09, z + s * 0.09, 0.038);
    tube(
      p,
      ink,
      Array.from({ length: 17 }, (_, i) => {
        const u = 0.005 + i * 0.009,
          v = (0.5 - 0.158 * (i / 16) ** 0.43) * s;
        return shape(u, v);
      }),
      0.025,
    );
    for (let i = 0; i < 5; i++) {
      const x = -1.13 + i * 0.545,
        [, y, d] = shape((x + 2.56) / 4.96, 0.21 * s);
      ring(p, gold, x, y, d, 0.13, 0.028, true);
      ball(p, ink, x, y, d, 0.126, 0.126, 0.035);
      ball(p, ivory, x - 0.039, y + 0.033, d + s * 0.034, 0.023);
    }
    const fin = group(p, -0.58, -0.33, s * 0.87);
    fins.push([fin, s]);
    surface(fin, blue, 20, 24, (u, v) => [
      v * 0.94 + (u - 0.5) * 0.79 * sin(pi * v) ** 0.5,
      -0.49 * sin(v * 2.25) + 0.14 * sin(pi * u),
      s * 1.19 * v,
    ]);
    tube(
      fin,
      gold,
      Array.from({ length: 24 }, (_, j) => {
        const v = j / 23;
        return [v * 0.94 - 0.395 * sin(pi * v) ** 0.5, -0.49 * sin(v * 2.25), s * 1.19 * v];
      }),
      0.022,
    );
    const tail = group(p, 2.24, 0.4, 0);
    leaf(tail, blue, 0, 0, 0, 1.1, 0.63, 0.26, pi / 2, -s * 0.97).rotation.set(
      0.94 * s,
      0.61 * s,
      -1.22,
      'ZXY',
    );
    for (const x of [-1.05, 0.46]) rod(p, brass, [x, -0.5, 0.59 * s], [x, -1.73, 0.31 * s], 0.023);
    for (let j = 0; j < 6; j++) ball(p, 0xfbe7be, -1.03 + j * 0.275, -1.74, 0.34 * s, 0.065);
  }
  box(p, brass, -0.31, -1.75, 0, 1.87, 0.53, 0.67, 0.12);
  box(p, red, -0.31, -1.49, 0, 2.03, 0.135, 0.82, 0.062);
  box(p, gold, -0.31, -1.96, 0, 1.76, 0.083, 0.68);
  const prop = group(p, 0.81, -1.75, 0);
  rod(prop, brass, [-0.24, 0, 0], [0.06, 0, 0], 0.055);
  for (let i = 0; i < 3; i++) {
    const blade = group(prop);
    blade.rotation.x = (i * tau) / 3;
    ball(blade, red, 0, 0.26, 0, 0.045, 0.28, 0.102);
  }
  for (let i = 0; i < 3; i++) {
    const x = -0.78 + i * 0.53;
    rod(p, brass, [x, 0.84, 0], [x, 1.94, 0], 0.025);
    surface(p, i === 1 ? ivory : red, 14, 6, (u, v) => [
      x + u * 0.48,
      1.91 - 0.29 * v * (1 - u) + 0.05 * sin(u * 6),
      0.07 * sin(u * 5),
    ]);
  }
  return finish((t) => {
    prop.rotation.x = t * 7;
    p.position.y = 3.25 + 0.12 * sin(t);
    p.rotation.z = 0.035 * sin(t);
    for (const [f, s] of fins) f.rotation.x = 0.23 * s * sin(2 * t);
  });
}
