import { sculpt, pi, tau, sin, cos, sqrt } from '../atelier/sculpt.mjs';
export function createOrbit(T) {
  const {
    root: p,
    group,
    mesh,
    mat,
    ball,
    box,
    cyl,
    rod,
    ring,
    tube,
    lathe,
    finish,
    gold,
    brass,
    ink,
    ivory,
  } = sculpt(T);
  const blue = mat(0x204b85, 0.54, 0.3),
    stone = 0x614359,
    light = mat(0xffbc51, 0, 0.4, { emissive: 0xe9881c });
  const island = group(p, 0, 1.72, 0);
  cyl(island, stone, 0, -0.41, 0, 2.06, 0.73, 1.36, 12);
  cyl(island, 0x508064, 0, -0.06, 0, 2.08, 0.2, 2.05, 12);
  for (let i = 0; i < 30; i++) {
    const a = i * 2.4,
      r = 1.76 * sqrt(i / 30),
      h = 1.45 - r * 0.58 + 0.15 * cos(i * 5);
    cyl(
      island,
      [0x765565, stone, 0x463654, 0x795964][i % 4],
      r * sin(a),
      -0.2 - h * 0.46,
      r * cos(a),
      0.48,
      h,
      0.09,
      5,
    );
  }
  for (let j = 0; j < 10; j++) {
    const a = 1.2 + j * 0.42,
      h = 0.49 + 0.54 * (0.5 + 0.5 * sin(j * 7));
    for (let k = 0; k < 3; k++)
      cyl(
        island,
        [0x164555, 0x286363, 0x579077][k],
        1.67 * sin(a),
        h * (0.35 + k * 0.23),
        1.67 * cos(a),
        0.016,
        h * 0.66,
        h * (0.32 - k * 0.04),
        7,
      );
  }
  const tower = group(island, 0, 0.06, 0);
  cyl(tower, ivory, 0, 0.65, 0, 1.07, 1.3, 1.17);
  for (const y of [0.07, 0.26, 1.19, 1.36]) cyl(tower, y === 1.19 ? gold : blue, 0, y, 0, 1.22, 0.115);
  for (let i = 0; i < 12; i++) {
    const frame = group(tower);
    frame.rotation.y = (i * pi) / 6;
    box(frame, brass, 0, 0.74, 1.114, 0.35, 0.77, 0.08, 0.04);
    box(frame, light, 0, 0.74, 1.16, 0.26, 0.67, 0.04);
    for (const h of [0.61, 0.85]) box(frame, ink, 0, h, 1.19, 0.31, 0.024, 0.022);
    box(frame, ink, 0, 0.75, 1.2, 0.024, 0.69, 0.024);
  }
  const dome = group(tower, 0, 1.42, 0);
  ball(dome, blue, 0, 0, 0, 1.19, 1.18, 1.19, 56);
  for (let i = 0; i < 14; i++) {
    const a = (i * tau) / 14;
    tube(
      dome,
      gold,
      Array.from({ length: 13 }, (_, j) => [
        1.19 * sin(a) * cos((j * pi) / 24),
        1.18 * sin((j * pi) / 24),
        1.19 * cos(a) * cos((j * pi) / 24),
      ]),
      0.021,
    );
  }
  for (const y of [0, 0.18, 1.1]) ring(dome, gold, 0, y, 0, sqrt(1.42 - y * y), 0.049);
  const scope = group(dome, 0, 0.35, 0.32);
  scope.rotation.set(-0.51, 1.04, 0, 'YXZ');
  for (const [z, r, l, c] of [
    [0.96, 0.31, 1.8, ink],
    [1.45, 0.324, 0.86, brass],
    [0.84, 0.36, 0.11, gold],
    [1.09, 0.36, 0.09, gold],
    [1.91, 0.405, 0.33, blue],
    [2.08, 0.42, 0.06, gold],
    [2.12, 0.36, 0.03, 0x57bace],
  ])
    cyl(scope, c, 0, 0, z, r, l).rotation.x = pi / 2;
  for (let i = 0; i < 12; i++)
    box(island, ivory, 0.23 * sin(i * 0.6), 0.05, 1.25 + i * 0.067, 0.46, 0.085, 0.058);
  const orbit = group(island, 0, 1.03, 0);
  orbit.rotation.z = 0.39;
  ring(orbit, gold, 0, 0, 0, 2.68, 0.015);
  const planets = group(orbit);
  ball(planets, 0xe45131, -2.68, 0, 0, 0.327);
  ring(planets, gold, -2.68, 0, 0, 0.48, 0.04).rotation.x = 1.21;
  ball(planets, 0x57eeee, 2.68, 0, 0, 0.15);
  for (let j = 0; j < 22; j++) {
    const a = j * 2.4,
      r = 2.3 + 0.6 * sin(4 * j);
    const star = group(island, r * cos(a), 1.29 + 1.65 * sin(j * 7), r * sin(a));
    ball(star, light, 0, 0, 0, 0.032, 0.117, 0.032, 8);
    ball(star, light, 0, 0, 0, 0.093, 0.029, 0.029, 8);
  }
  return finish((t) => {
    island.position.y = 1.72 + 0.08 * sin(t);
    planets.rotation.y = t * 0.26;
    dome.rotation.y = 0.32 * sin(t * 0.48);
  });
}
