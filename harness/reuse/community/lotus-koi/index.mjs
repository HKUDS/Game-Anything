import { sculpt, pi, tau, sin, cos, sqrt } from '../atelier/sculpt.mjs';
export function createKoi(T) {
  const {
    root: p,
    group,
    mat,
    ball,
    rod,
    ring,
    tube,
    lathe,
    surface,
    leaf,
    finish,
    gold,
    ink,
    ivory,
  } = sculpt(T);
  const jade = mat(0x125769, 0.4, 0.2),
    water = mat(0x116476, 0.29, 0.15);
  lathe(p, jade, 0, 0, 0, [
    [0, 0],
    [1.67, 0],
    [1.71, 0.12],
    [2, 0.14],
    [2.37, 0.3],
    [2.61, 0.59],
    [2.62, 0.72],
    [2.52, 0.74],
    [2.46, 0.52],
    [0, 0.49],
  ]);
  for (const [y, r] of [
    [0.13, 1.73],
    [0.31, 2.38],
    [0.65, 2.62],
    [0.74, 2.56],
  ])
    ring(p, gold, 0, y, 0, r, 0.026);
  for (let i = 0; i < 56; i++)
    ball(p, gold, 2.52 * sin((tau * i) / 56), 0.475, 2.52 * cos((tau * i) / 56), 0.045);
  surface(p, water, 150, 32, (u, v) => [
    2.53 * v * sin(tau * u),
    0.58 + 0.012 * cos(v * 57 + sin(11 * u) * 4),
    2.53 * v * cos(tau * u),
  ]);
  const fins = [];
  const pair = group(p, 0, 0.88, 0);
  for (let i = 0; i < 2; i++) {
    const fish = group(pair);
    fish.rotation.y = i * pi + 0.32;
    const radius = (u) => 1.16 + 0.115 * sin(tau * u);
    function point(u, v) {
      const a = (u - 0.5) * 2.12,
        b = v * tau,
        r = 0.55 * sin(pi * u) ** 0.39 * (1.17 - u);
      const d = radius(u) + r * sin(b);
      return [d * cos(a), r * cos(b) * 0.8 + 0.085 * sin(5 * u), d * sin(a)];
    }
    const colors = i ? [0x1c2634, 0xffb026, 0xffde92] : [0xfcedcf, 0xe53213, 0x312636];
    surface(fish, mat(0xffffff, 0.13, 0.34, { vertexColors: true }), 128, 64, (u, v) => {
      const a =
        cos(22 * u + 2 * sin(tau * v)) +
        sin(44 * u + 2 * cos(3 * tau * v)) * 0.53 +
        sin(v * 28 + u * 31) * 0.32;
      const k = a > 0.47 ? 1 : a < -0.94 && u > 0.3 ? 2 : 0;
      return [...point(u, v), colors[k]];
    });
    for (const s of [-1, 1]) {
      const q = point(0.097, 0.16 * s);
      ball(fish, gold, ...q, 0.077);
      ball(fish, ink, q[0], q[1] + 0.046, q[2], 0.054);
      const a = point(0.28, 0.25 * s);
      surface(fish, colors[0], 12, 14, (u, v) => [
        a[0] + s * 0.36 * v + 0.11 * v * sin(pi * u),
        a[1] + 0.11 * sin(v * pi),
        a[2] + 0.21 * v + v * u * 0.32,
      ]);
      const [x, y, z] = point(1, 0);
      const tail = surface(fish, colors[1], 12, 24, (u, v) => [
        x - 0.68 * v,
        y - 0.05 * v + 0.13 * sin(u * pi),
        z + s * 0.37 * v ** 1.5 + s * 0.28 * sin(v * pi) * u,
      ]);
      const pos = tail.geometry.attributes.position;
      fins.push([pos, pos.array.slice()]);
      const nose = point(0.042, 0.24 * s);
      tube(
        fish,
        colors[0],
        [nose, [nose[0] - 0.2, 0.05, nose[2] - 0.08], [nose[0] - 0.29, 0.12, nose[2] + s * 0.12]],
        0.012,
      );
    }
    surface(fish, colors[1], 24, 4, (u, v) => {
      const [x, y, z] = point(0.36 + u * 0.37, 0);
      return [x - 0.07 * v, y + v * 0.145 * sin(u * pi), z + 0.12 * v];
    });
  }
  for (const s of [-1, 1]) {
    const pad = group(p, 1.56 * s, 0.67, -1.24 * s);
    pad.rotation.y = s * 2;
    surface(pad, 0x43844b, 48, 6, (u, v) => [
      0.57 * v * cos(u * 5.96),
      0.048 * v * v,
      0.57 * v * sin(u * 5.96),
    ]);
    for (let j = 0; j < 9; j++)
      rod(pad, 0xabc968, [0, 0.008, 0], [0.52 * cos(j * 0.7), 0.052, 0.52 * sin(j * 0.7)], 0.009);
    for (let j = 0; j < 18; j++)
      leaf(
        pad,
        [0xf8838d, 0xffc0ba, 0xffdcce][j % 3],
        0,
        0.05,
        0,
        0.39,
        0.24,
        0.1,
        2.4 * j,
        0.21 + 0.063 * j,
      );
    ball(pad, gold, 0, 0.31, 0, 0.12);
  }
  // Keep the noses on the same arc while the tail section flexes laterally.

  return finish((t) => {
    pair.rotation.y = -0.29 * t;
    for (const [pos, base] of fins) {
      for (let i = 0; i < pos.count; i++) {
        const v = Math.floor(i / 13) / 24;
        pos.setZ(i, base[3 * i + 2] + 0.14 * v * v * sin(6 * t - v * 2));
      }
      pos.needsUpdate = true;
    }
  });
}
