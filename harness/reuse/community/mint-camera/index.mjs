import { sculpt, pi, tau, sin, cos } from '../atelier/sculpt.mjs';
export function createCamera(T) {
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
    lathe,
    finish,
    gold,
    brass,
    ink,
  } = sculpt(T);
  const silver = mat(0xe4dac7, 0.7, 0.28),
    mint = mat(0x51ad9d, 0.23, 0.48),
    glass = mat(0x1a2b5a, 0.56, 0.118),
    leather = 0x8a3721;
  box(p, ink, 0, 1.27, 0, 4, 2.54, 1.4, 0.17);
  box(p, mint, 0, 1.17, 0, 4.04, 1.83, 1.44, 0.13);
  for (const [y, h] of [
    [0.145, 0.26],
    [2.32, 0.5],
  ])
    box(p, silver, 0, y, 0, 4.08, h, 1.47, 0.113);
  for (const x of [-1.56, 1.61]) {
    const y = 2.72;
    cyl(p, ink, x, y - 0.13, 0, 0.34, 0.055);
    cyl(p, silver, x, y, 0, 0.312, 0.222);
    for (let j = 0; j < 32; j++)
      cyl(p, silver, x + 0.299 * sin((j * pi) / 16), y, 0.299 * cos((j * pi) / 16), 0.018, 0.182, 0.018, 8);
    cyl(p, x < 0 ? ink : brass, x, y + 0.126, 0, 0.205, 0.033);
    ring(p, gold, x, y + 0.152, 0, 0.18, 0.007);
  }
  box(p, silver, -0.21, 2.58, 0, 1.35, 0.56, 1.32, 0.09);
  for (const x of [-0.38, 1.4, -1.54]) {
    const w = x === -0.38 ? 0.78 : 0.52,
      y = x === -0.38 ? 2.56 : 2.315;
    box(p, ink, x, y, 0.744, w, 0.34, 0.076, 0.034);
    box(p, glass, x, y, 0.785, w - 0.14, 0.251, 0.07);
    box(p, silver, x - 0.13, y + 0.063, 0.825, 0.074, 0.025, 0.01);
  }
  const lens = group(p, -0.18, 1.19, 0.68);
  lens.rotation.x = pi / 2;
  for (const [r, y, h, c] of [
    [0.983, 0.1, 0.239, silver],
    [0.9, 0.238, 0.11, ink],
    [0.85, 0.39, 0.24, brass],
    [0.858, 0.51, 0.085, gold],
    [0.809, 0.74, 0.4, ink],
    [0.829, 0.96, 0.064, silver],
    [0.766, 1.004, 0.082, ink],
  ]) {
    cyl(lens, c, 0, y, 0, r, h, r, 96);
  }
  for (let j = 0; j < 80; j++) {
    const g = group(lens);
    g.rotation.y = (j * tau) / 80;
    box(g, ink, 0, 0.744, 0.805, 0.037, 0.299, 0.043, 0.01);
    box(g, j % 5 ? ink : silver, 0, 0.401, 0.85, 0.018, j % 5 ? 0.087 : 0.165, 0.016, 0);
  }
  for (let i = 0; i < 7; i++) ring(lens, i === 5 ? gold : ink, 0, 1.06, 0, 0.72 - 0.038 * i, 0.019);
  ball(lens, glass, 0, 1.037, 0, 0.506, 0.109, 0.506, 56);
  for (const [x, z, r] of [
    [-0.16, -0.21, 0.083],
    [-0.26, -0.08, 0.035],
    [0.26, 0.18, 0.051],
  ])
    ball(lens, 0x82d7e2, x, 1.138, z, r, 0.013, r);
  for (let i = 0; i < 4; i++)
    box(p, [0xe84624, 0xe89215, 0xf6ce57, 0x16678b][i], 1.39 + i * 0.109, 1.23, 0.726, 0.108, 1.64, 0.019, 0);
  for (const x of [-1.71, 1.71])
    for (const y of [0.14, 2.01]) ball(p, brass, x, y, 0.737, 0.045, 0.045, 0.017);
  for (const s of [-1, 1]) {
    ring(p, brass, s * 2.04, 1.88, 0, 0.133, 0.035, true);
    for (let j = -1; j <= 1; j++)
      tube(
        p,
        leather,
        [
          [s * 2.13, 1.89, 0.05 * j],
          [s * 2.5, 1.5, 0.05 * j],
          [s * 2.3, 0.38, 0.05 * j - 0.54],
          [s * 1.64, 0.113, 0.05 * j - 1.26],
          [0, 0.108, 0.05 * j - 1.82],
        ],
        0.057,
      );
  }
  const flash = group(p, 0.85, 2.58, 0);
  cyl(flash, brass, 0, 0.27, 0, 0.09, 0.54);
  box(flash, ink, 0, 0.61, 0, 1.27, 0.72, 0.6, 0.114);
  box(flash, silver, 0, 0.61, 0.3, 1.24, 0.66, 0.091, 0.062);
  const bulb = mat(0xffe8b4, 0.1, 0.34, { emissive: 0xffce85 });
  for (let i = 0; i < 19; i++) box(flash, bulb, (i - 9) * 0.055, 0.61, 0.364, 0.047, 0.452, 0.055, 0.012);
  const dial = group(p, -1.56, 2.86, 0);
  box(dial, gold, 0, 0, 0.131, 0.029, 0.01, 0.12);
  return finish((t) => {
    dial.rotation.y = t * 0.68;
    bulb.emissiveIntensity = 0.06 + 1.4 * Math.max(0, sin(t * 1.25)) ** 70;
  });
}
