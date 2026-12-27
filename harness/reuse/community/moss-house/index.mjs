import { sculpt, pi, tau, sin, cos, sqrt } from '../atelier/sculpt.mjs';
export function createCottage(T) {
  const {
    root: p,
    group,
    mat,
    ball,
    box,
    cyl,
    rod,
    ring,
    tube,
    lathe,
    leaf,
    finish,
    gold,
    brass,
    ink,
    ivory,
  } = sculpt(T);
  const bark = 0x683022,
    cap = mat(0xbd2916, 0.06, 0.39),
    window = mat(0xffb329, 0, 0.4, { emissive: 0xf67a1c });
  lathe(p, 0x713823, 0, 0, 0, [
    [0, 0],
    [1.62, 0],
    [1.82, 0.18],
    [2.15, 0.39],
    [2.13, 0.54],
    [0, 0.55],
  ]);
  ball(p, 0x728531, 0, 0.5, 0, 2.27, 0.32, 2.27);
  for (let j = 0; j < 45; j++) {
    const a = j * 2.4,
      r = 1.45 + 0.57 * sin(4 * j),
      x = r * sin(a),
      z = r * cos(a);
    if (z > 0.4 && Math.abs(x) < 0.66) continue;
    ball(p, [0x869d34, 0x4d7727, 0x37592a][j % 3], x, 0.66, z, 0.29, 0.23, 0.31, 12);
    for (let k = 0; k < 4; k++)
      leaf(p, k % 2 ? 0x608524 : 0x99ac37, x, 0.74, z, 0.53, 0.17, 0.19, (k * pi) / 2 + j, 0.2);
    if (j % 2)
      for (let k = 0; k < 5; k++)
        ball(
          p,
          j % 3 ? 0xffdea1 : 0xff9532,
          x + 0.075 * sin(k * 1.26),
          1 + 0.074 * cos(k * 1.26),
          z,
          0.064,
          0.065,
          0.045,
          10,
        );
  }
  function mushroom(parent) {
    lathe(parent, ivory, 0, 0, 0, [
      [0, 0],
      [1.02, 0],
      [1.1, 0.18],
      [0.95, 0.56],
      [0.87, 1.48],
      [1.02, 1.97],
      [0.5, 2.2],
      [0, 2.2],
    ]);
    const hat = group(parent, 0, 1.88, 0);
    hat.rotation.z = -0.11;
    const profile = [
      [0, 1.66],
      [0.21, 1.65],
      [0.44, 1.6],
      [0.7, 1.49],
      [0.94, 1.33],
      [1.24, 1.05],
      [1.51, 0.72],
      [1.72, 0.43],
      [1.78, 0.27],
      [1.74, 0.14],
      [1.67, 0.1],
      [1.32, 0.15],
      [0, 0.22],
    ];
    lathe(hat, cap, 0, 0, 0, profile);
    ball(hat, 0xffbb76, 0, 0.135, 0, 1.68, 0.157, 1.68);
    for (let j = 0; j < 42; j++) {
      const a = (j * tau) / 42;
      rod(
        hat,
        ivory,
        [0.89 * sin(a), 0.06, 0.89 * cos(a)],
        [1.65 * sin(a), 0.14, 1.65 * cos(a)],
        0.035,
        0.016,
      );
    }
    for (let j = 0; j < 26; j++) {
      const a = j * 2.4,
        r = 0.13 + 1.55 * sqrt(j / 26),
        h = 1.66 - 0.414 * r * r;
      const dot = group(hat, r * sin(a), h, r * cos(a));
      dot.rotation.order = 'YXZ';
      dot.rotation.y = a;
      dot.rotation.x = Math.atan(0.828 * r);
      const w = 0.095 + 0.091 * (1 + cos(5 * j)) * 0.5;
      ball(dot, ivory, 0, 0, 0, w, 0.052, w);
    }
  }
  const home = group(p, 0, 0.71, 0);
  mushroom(home);
  for (const s of [-1, 1]) {
    const small = group(p, 1.54 * s, 0.69, 0.72);
    small.scale.setScalar(s < 0 ? 0.34 : 0.23);
    small.rotation.z = -0.18 * s;
    mushroom(small);
    const w = group(home);
    w.rotation.y = s * 1.14;
    ball(w, bark, 0, 1.08, 0.89, 0.389, 0.392, 0.12);
    ball(w, window, 0, 1.08, 0.96, 0.3, 0.3, 0.081);
    ring(w, gold, 0, 1.08, 1.014, 0.31, 0.023, true);
    for (const r of [0, pi / 2]) box(w, bark, 0, 1.08, 1.05, 0.54, 0.045, 0.04).rotation.z = r;
  }
  ball(home, bark, 0, 0.63, 0.95, 0.572, 0.842, 0.208);
  for (let i = -3; i <= 3; i++) {
    const h = 0.65 + sqrt(0.48 ** 2 - (i * 0.13) ** 2) * 1.41;
    box(home, i % 2 ? 0x236e63 : 0x1d584c, i * 0.129, h * 0.5, 1.122, 0.128, h, 0.084);
  }
  ball(home, gold, 0.26, 0.56, 1.23, 0.08);
  ring(home, gold, 0, 0.94, 1.178, 0.179, 0.023, true);
  ball(home, window, 0, 0.94, 1.172, 0.164, 0.164, 0.03);
  for (let j = 0; j < 4; j++)
    ball(p, 0xc2a483, 0.087 * cos(j * 3), 0.817 - j * 0.069, 1.29 + j * 0.283, 0.41, 0.077, 0.207);
  cyl(home, bark, -0.93, 3, -0.26, 0.191, 1.03, 0.23);
  cyl(home, brass, -0.93, 3.56, -0.26, 0.252, 0.14);
  const sparks = Array.from({ length: 18 }, (_, i) =>
    ball(p, window, 2 * sin(i * 5), 1 + 0.78 * sin(i * 3), 2 * cos(i * 5), 0.036),
  );
  return finish((t) =>
    sparks.forEach((m, i) => {
      m.position.y = 1.46 + 0.73 * cos(i * 2 + t);
      m.scale.setScalar(0.024 + 0.015 * cos(i + t * 3));
    }),
  );
}
