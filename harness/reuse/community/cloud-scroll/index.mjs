import {
  sheet,
  plate,
  pi,
  sin,
  cos,
  abs,
  random,
  clamp,
  path,
  disk,
  text,
  wash,
} from '../printroom/stage.mjs';
// Fractal ridgelines with graded washes, dry brush hatching and recursive pines.
export function createScroll(T, { seed = 128 } = {}) {
  const g = sheet(),
    stage = plate(T, g),
    rand = random(seed),
    ink = '#1b302d';
  function pine(c, x, y, h) {
    c.save();
    c.translate(x, y);
    c.scale(h / 100, h / 100);
    function branch(x, y, a, l, n) {
      const X = x + l * sin(a),
        Y = y - l * cos(a);
      path(
        c,
        [
          [x - 1 * n, y],
          [X, Y],
          [x + n, y + 1],
        ],
        ink,
      );
      if (n > 1) {
        branch(X, Y, a + 0.38 * (rand() - 0.5), l * 0.78, n - 1);
        for (const s of [-1, 1]) branch(X, Y, a + s * (0.71 + rand() * 0.45), l * 0.52, n - 1);
      } else
        for (let i = 0; i < 14; i++)
          disk(c, X + (rand() - 0.5) * 22, Y - rand() * 6, rand() * 5 + 0.2, ink, rand() * 2 + 0.4);
    }
    branch(0, 0, -0.21, 31, 5);
    c.restore();
  }
  function ridge(i) {
    const c = sheet(2580, 720),
      line = new Float32Array(2581);
    function split(a, b, y, z, h) {
      if (b - a <= 1) {
        line[a] = y;
        line[b] = z;
        return;
      }
      const m = (a + b) >> 1,
        v = (y + z) * 0.5 + (rand() - 0.5) * h;
      split(a, m, y, v, h * 0.61);
      split(m, b, v, z, h * 0.61);
    }
    for (let k = 0; k < 6; k++) {
      const alt = (x) => 200 + 52 * i + 86 * sin(x * 2.15 - i) + 27 * cos(x * 4.4);
      split(430 * k, 430 * k + 430, alt(k), alt(k + 1), 218);
    }
    const color = ['#7b9290', '#536f6c', '#34534e', '#193734'][i];
    const wash = c.createLinearGradient(0, 160, 0, 545 + i * 15);
    wash.addColorStop(0, color);
    wash.addColorStop(0.55, color);
    wash.addColorStop(1, '#f2eddb00');
    const top = Array.from(line, (h, x) => [x, h]);
    path(c, [...top, [2580, 670], [0, 670]], wash);
    path(c, top, null, color, 1.45);
    for (let j = 0; j < 5600; j++) {
      const x = (rand() * 2579) | 0,
        y = line[x],
        l = rand() ** 2 * 106;
      c.globalAlpha = rand() * 0.21;
      path(
        c,
        [
          [x, y],
          [x - 3, y + l * 0.36],
          [x - l * 0.38, y + l],
          [x + rand() * 4, y + 3],
        ],
        rand() < 0.43 ? '#fff3ce' : ink,
      );
      if (rand() < 0.35) disk(c, x, y - 2, 1 + rand() * 4, ink, rand() * 5);
    }
    c.globalAlpha = 1;
    if (i > 1)
      for (let k = 0; k < 85; k++) {
        const x = (rand() * 2575) | 0;
        pine(c, x, line[x] + 3, (6 + rand() * 42) * (i - 1) * 0.68);
      }
    return c.canvas;
  }
  const layers = [0, 1, 2, 3].map(ridge),
    paper = sheet();
  wash(paper, '#e9dfc5', '#faf4de');
  disk(paper, 802, 164, 78, '#c04931');
  for (let j = 0; j < 39000; j++)
    disk(paper, rand() * 1200, rand() * 720, rand() * 1.3, '#73582916', rand() * 0.7);
  const grain = sheet();
  for (let j = 0; j < 21000; j++) disk(grain, rand() * 1200, rand() * 720, rand() * 1.5, '#573d2110', 0.54);
  const bank = sheet(2580, 720);
  for (let j = 0; j < 14; j++) {
    const x = 210 * j,
      y = 663 + 46 * sin(j * 2.65);
    if ([1, 2, 4, 7, 8].includes(j)) continue;
    for (let k = 0; k < 8; k++)
      disk(bank, x + rand() * 96, y + rand() * 12, 60 * rand() + 20, ink, 15 * rand() + 5);
    for (let k = 0; k < 3; k++) pine(bank, x + rand() * 87, y, 70 + rand() * 154);
  }
  function tower(c, x, y) {
    for (let i = 0; i < 6; i++) {
      const w = 50 - 5 * i,
        h = y - i * 24;
      c.fillStyle = ink;
      c.fillRect(x - w * 0.49, h - 21, w * 0.98, 25);
      for (let k = -1; k <= 1; k++) {
        c.fillStyle = '#efcc8a';
        c.fillRect(x + k * w * 0.29 - 2, h - 10, 4, 8);
      }
      path(
        c,
        [
          [x - w, h - 21],
          [x - w * 0.82, h - 15],
          [x, h - 32],
          [x + w * 0.82, h - 15],
          [x + w, h - 21],
          [x + w * 0.87, h - 10],
          [x, h - 13],
          [x - w * 0.87, h - 10],
        ],
        ink,
      );
    }
    path(
      c,
      [
        [x, y - 143],
        [x, y - 180],
      ],
      null,
      ink,
      2,
    );
  }
  tower(bank, 1058, 696);
  tower(bank, 1940, 616);
  let scroll = 0,
    target = 0,
    start = 0,
    offset = 0,
    wind = 0,
    visited = 1;
  function input(type, x) {
    if (type === 'down') {
      start = x;
      offset = scroll;
    }
    if (type === 'drag') target = clamp(offset + start - x, 0, 1350);
    if (type === 'action') target = (target + 590) % 1350;
    if (type === 'up' || type === 'action') wind = 1;
  }
  function update(dt, t) {
    scroll += (target - scroll) * (1 - Math.exp(-dt * 5));
    wind *= Math.exp(-dt * 1.25);
    g.drawImage(paper.canvas, 0, 0);
    layers.forEach((m, i) => {
      g.globalAlpha = 0.36 + i * 0.16;
      g.drawImage(m, -scroll * (0.13 + i * 0.19), 0);
    });
    g.globalAlpha = 1;
    for (let i = 0; i < 168; i++) {
      const x = ((i * 331 + 0.9 * scroll + sin(i + t * 0.67) * 13) % 1320) - 62,
        y = 473 + ((i * 53) % 221);
      path(
        g,
        [
          [x, y],
          [x + 12 + (i % 13) * 6, y],
        ],
        null,
        '#3a655749',
        0.86,
      );
    }
    const bx = 412 + 65 * sin(0.29 * t);
    path(
      g,
      [
        [bx - 60, 548],
        [bx + 53, 548],
        [bx + 65, 540],
        [bx + 44, 555],
        [bx - 43, 555],
      ],
      ink,
    );
    disk(g, bx, 528, 4, ink);
    path(
      g,
      [
        [bx - 7, 548],
        [bx, 526],
        [bx + 8, 548],
      ],
      '#9b3120',
    );
    path(
      g,
      [
        [bx - 17, 557],
        [bx + 21, 511],
      ],
      null,
      ink,
      1.6,
    );
    for (let i = 0; i < 13; i++) {
      const x = 588 + 17 * i + sin(t * 0.42 + i) * 10 - scroll * 0.21,
        y = 146 + abs(i - 6) * 9 + sin(i * 17) * 14 - wind * 58;
      const k = sin(t * 3.1 + i) * 7;
      path(
        g,
        [
          [x - 11, y - k],
          [x - 4, y - 3],
          [x, y],
          [x + 4, y - 3],
          [x + 11, y - k],
          [x, y + 3],
        ],
        ink,
      );
    }
    g.drawImage(bank.canvas, -scroll, 0);
    g.drawImage(grain.canvas, 0, 0);
    for (let i = 0; i < 4; i++) text(g, '江上有山'[i], 68, 77 + i * 48, 'bold 42px serif', ink, 'center');
    g.fillStyle = '#af3927';
    g.fillRect(53, 245, 30, 34);
    text(g, '隐', 68, 271, '23px serif', '#ffefd2', 'center');
    visited |= 1 << Math.min(2, Math.floor(scroll / 450));
    return (
      '展开 ' +
      Math.round(scroll / 13.5) +
      '%　·　寻访 ' +
      visited.toString(2).replaceAll('0', '').length +
      ' / 3'
    );
  }
  return {
    ...stage,
    input,
    update,
    get visited() {
      return visited;
    },
  };
}
