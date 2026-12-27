import { sculpt, pi, tau, sin, cos } from '../atelier/sculpt.mjs';
export function createRamen(T) {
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
    leaf,
    finish,
    gold,
    brass,
    ink,
    ivory,
  } = sculpt(T);
  const red = 0xbf3321,
    cedar = 0x9a4222,
    wood = 0xd78346,
    beam = 0x592725,
    tile = 0x234451,
    cream = 0xffe7b8,
    glow = mat(0xffad45, 0, 0.45, { emissive: 0xe65613 });
  function sign(parent, word, x, y, z, w, h, bg, fg) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const g = canvas.getContext('2d');
    g.fillStyle = bg;
    g.fillRect(0, 0, 512, 512);
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '900 400px serif';
    g.fillText(word, 256, 268);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    mesh(parent, new T.PlaneGeometry(w, h), mat(0xffffff, 0, 0.9, { map }), x, y, z);
  }
  // Raised timber platform and slatted back wall.
  box(p, beam, 0, 0.13, 0, 4.5, 0.26, 3.22, 0.11);
  for (let i = -7; i <= 7; i++) box(p, i % 2 ? cedar : 0xab512b, i * 0.29, 0.31, 0, 0.28, 0.13, 3.08);
  box(p, beam, 0, 1.57, -1.09, 3.8, 2.38, 0.08);
  for (let i = -8; i <= 8; i++) box(p, i % 2 ? wood : 0xc56b35, i * 0.214, 1.55, -1, 0.2, 2.3, 0.075);
  for (const s of [-1, 1]) {
    for (const z of [-1, 0.61]) {
      box(p, beam, 1.84 * s, 1.6, z, 0.16, 2.52, 0.15);
      box(p, gold, 1.84 * s, 0.53, z, 0.18, 0.22, 0.18);
    }
    for (let j = 0; j < 9; j++) box(p, cedar, 1.84 * s, 1.13, -0.89 + j * 0.17, 0.07, 1.46, 0.14);
    for (const y of [0.52, 1.83, 2.64]) box(p, beam, s * 1.84, y, -0.21, 0.16, 0.14, 1.76);
  }
  for (const y of [1.35, 2.13]) {
    box(p, beam, 0, y, -0.8, 3.55, 0.085, 0.39);
    for (let j = 0; j < 12; j++) {
      const x = (j - 5.5) * 0.28;
      lathe(
        p,
        [0x205056, ivory, red, 0x527566][j % 4],
        x,
        y + 0.04,
        -0.76,
        [
          [0, 0],
          [0.084, 0],
          [0.092, 0.23],
          [0.045, 0.28],
          [0.043, 0.39],
          [0, 0.39],
        ],
        16,
      );
      cyl(p, gold, x, y + 0.42, -0.76, 0.05, 0.04);
      cyl(p, cream, x, y + 0.17, -0.76, 0.094, 0.09);
    }
  }
  box(p, beam, 0, 0.81, 0.37, 3.62, 0.91, 0.45);
  for (let j = -8; j <= 8; j++) box(p, cedar, j * 0.205, 0.86, 0.621, 0.17, 0.85, 0.06);
  box(p, wood, 0, 1.32, 0.51, 4.1, 0.16, 1.02, 0.055);
  for (const x of [-1.18, 0, 1.18]) {
    cyl(p, beam, x, 0.67, 1.32, 0.09, 0.59, 0.145);
    cyl(p, brass, x, 0.42, 1.32, 0.25, 0.06);
    ring(p, gold, x, 0.59, 1.32, 0.18, 0.018);
    cyl(p, beam, x, 0.93, 1.32, 0.3, 0.08);
    ball(p, red, x, 0.99, 1.32, 0.302, 0.091, 0.302);
    lathe(p, ivory, x, 1.4, 0.62, [
      [0, 0],
      [0.11, 0],
      [0.12, 0.05],
      [0.202, 0.11],
      [0.25, 0.23],
      [0.24, 0.245],
      [0.22, 0.21],
      [0, 0.15],
    ]);
    ring(p, red, x, 1.59, 0.62, 0.237, 0.012);
    cyl(p, 0xaa4220, x, 1.61, 0.62, 0.22, 0.015);
    for (let j = 0; j < 4; j++) ring(p, 0xfec756, x - 0.036, 1.624, 0.62, 0.04 * j + 0.02, 0.009);
    ball(p, cream, x + 0.08, 1.64, 0.65, 0.095, 0.03, 0.07);
    ball(p, 0xf58419, x + 0.08, 1.665, 0.65, 0.049, 0.021, 0.041);
    for (let j = 0; j < 2; j++)
      rod(p, beam, [x - 0.31, 1.665, 0.47 + j * 0.055], [x + 0.29, 1.68, 0.62 + j * 0.07], 0.013, 0.019);
  }
  // Curved tile roof, ridge caps and cloth curtains.
  for (const s of [-1, 1]) {
    const wing = group(p, 0, 3.14, -0.16);
    wing.rotation.x = s * 0.29;
    box(wing, beam, 0, -0.07, s * 0.737, 4.6, 0.15, 1.54);
    for (let j = -12; j <= 12; j++) {
      const x = j * 0.183;
      rod(wing, j % 2 ? tile : 0x2e5661, [x, 0, 0], [x, 0, s * 1.5], 0.115, 0.115, 16);
      ball(wing, 0x122b3d, x, 0, s * 1.51, 0.092, 0.092, 0.025);
      ball(wing, brass, x, 0, s * 1.536, 0.039, 0.039, 0.014);
    }
  }
  rod(p, tile, [-2.39, 3.2, -0.16], [2.39, 3.2, -0.16], 0.14);
  const flaps = [];
  for (let i = -1; i <= 1; i++) {
    const flap = group(p, 0.61 * i, 2.72, 0.93);
    flaps.push(flap);
    box(flap, red, 0, -0.34, 0, 0.586, 0.72, 0.048);
    sign(flap, '拉麺屋'[i + 1], 0, -0.34, 0.026, 0.53, 0.55, '#bf3321', '#ffedbd');
    box(flap, cream, 0, -0.647, 0.027, 0.56, 0.012, 0.008);
  }
  for (const s of [-1, 1]) {
    const x = 1.58 * s;
    rod(p, ink, [x, 2.28, 1], [x, 2.85, 1], 0.024);
    ball(p, glow, x, 2.2, 1, 0.27, 0.4, 0.27);
    for (let j = -4; j <= 4; j++)
      ring(p, red, x, 2.2 + j * 0.076, 1, 0.268 * Math.sqrt(1 - (j * 0.19) ** 2), 0.011);
    for (const h of [1.82, 2.58]) cyl(p, ink, x, h, 1, 0.136, 0.06);
    const light = new T.PointLight(0xff7718, 1.6, 2.3);
    light.position.set(x, 2, 1.25);
    p.add(light);
  }
  for (let j = 0; j < 6; j++) {
    const x = (j - 2.5) * 0.32;
    box(p, ivory, x, 2.25, -0.42, 0.29, 0.57, 0.04);
    sign(p, '醤油塩味噌麺'[j], x, 2.29, -0.394, 0.27, 0.32, '#ffe6af', '#442727');
  }
  const mist = mat(0xfff9e0, 0, 1, { transparent: true, opacity: 0.24, depthWrite: false });
  const steam = [];
  for (const x of [-1.18, 0, 1.18])
    for (const s of [-1, 1]) {
      const curl = group(p, x + 0.07 * s, 1.67, 0.61);
      steam.push(curl);
      tube(
        curl,
        mist,
        [
          [0, 0, 0],
          [s * 0.04, 0.12, 0],
          [-s * 0.04, 0.25, 0.03],
          [s * 0.055, 0.4, 0],
        ],
        0.013,
      );
    }
  lathe(p, 0x315659, 1.91, 0.38, 1.23, [
    [0, 0],
    [0.16, 0],
    [0.22, 0.36],
    [0.245, 0.37],
    [0.245, 0.42],
    [0, 0.42],
  ]);
  for (let i = 0; i < 21; i++)
    leaf(
      p,
      [0x4d7738, 0x839736, 0x245649][i % 3],
      1.91,
      0.77,
      1.23,
      0.35 + 0.028 * i,
      0.18,
      0.19,
      i * 2.4,
      0.9 - i * 0.04,
    );
  return finish((t) => {
    flaps.forEach((m, i) => (m.rotation.x = -0.08 + 0.075 * sin(2 * t + i)));
    steam.forEach((m, i) => {
      m.rotation.y = t * 2 + i;
      m.scale.y = 0.77 + 0.21 * sin(3 * t + i);
    });
  });
}
