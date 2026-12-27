import {
  sheet,
  plate,
  random,
  clamp,
  cos,
  sin,
  round,
  floor,
  wash,
  path,
  disk,
  text,
} from '../printroom/stage.mjs';
export function createExpress(T, { seed = 27 } = {}) {
  const g = sheet(400, 240),
    stage = plate(T, g, { pixel: true }),
    rand = random(seed);
  const neon = ['#72fafa', '#fd7978', '#ffd978', '#f36ec3'],
    night = '#141335';
  function rect(c, x, y, w, h, k) {
    c.fillStyle = k;
    c.fillRect(round(x), round(y), w, h);
  }
  function city(i) {
    const c = sheet(800, 240),
      tone = ['#be6087', '#743b79', '#352560', night][i];
    for (let x = 0; x < 800;) {
      const w = 12 + floor(rand() * 30),
        y = floor(52 + rand() * 90 + i * 8);
      rect(c, x, y, w, 202 - y, tone);
      rect(c, x + 2, y - 4, w * 0.56, 6, tone);
      rect(c, x + 4, y - 22, 1, 22, tone);
      rect(c, x + 4, y - 23, 1, 2, '#ffd4ac');
      rect(c, x, y, 2, 192 - y, '#ff929866');
      for (let a = 3; a < w - 2; a += 5)
        for (let b = y + 4; b < 190; b += 5)
          if (rand() < 0.58) rect(c, x + a, b, 3, 2, rand() < 0.28 ? neon[floor(rand() * 4)] : '#fa82a050');
      if (i > 1 && rand() < 0.64) {
        const k = neon[floor(rand() * 4)];
        rect(c, x + w - 8, y + 4, 10, 38, k);
        rect(c, x + w - 7, y + 5, 8, 36, night);
        for (let j = 0; j < 4; j++)
          text(
            c,
            ['夜市電台', '月光商店', '星際旅館', '零時出口'][floor(x / 54) % 4][j],
            x + w - 3,
            y + 13 + 8 * j,
            '8px monospace',
            k,
            'center',
          );
      }
      x += w + floor(rand() * 4);
    }
    return c.canvas;
  }
  const layers = [0, 1, 2, 3].map(city);
  let distance = 0,
    gas = 0,
    braking = false,
    v = 37,
    passed = 0,
    stops = 0,
    served = false;
  function input(type, x) {
    if (type === 'action') {
      gas = 2.6;
      braking = false;
    }
    if (type === 'down' || type === 'drag') {
      braking = x < 600;
      gas = braking ? 0 : 1;
    }
    if (type === 'up') braking = false;
  }
  function update(dt, t) {
    gas = Math.max(0, gas - dt);
    v += ((braking ? 0 : gas > 0 ? 136 : 37) - v) * (1 - Math.exp(-dt * 3));
    distance += dt * v;
    const d = distance % 500;
    if (floor(distance / 500) > passed) {
      passed++;
      served = false;
    }
    if (!served && v < 6 && Math.abs(d - 300) < 36) {
      served = true;
      stops++;
    }
    wash(g, '#38205d', '#ff8a76', 146);
    disk(g, 291, 77, 48, '#ffe4a3');
    for (let i = 0; i < 9; i++) rect(g, 240, 81 + i * 5, 105, 1 + floor(i / 4), '#fa8b75');
    for (let i = 0; i < 22; i++)
      rect(g, (61 * i - distance * 0.06) % 450, 24 + ((i * 53) % 57), 6 + 17 * (i % 4), 1, '#ffd58e66');
    layers.forEach((m, i) => {
      let x = -floor((distance * [0.05, 0.13, 0.25, 0.45][i]) % 800);
      g.drawImage(m, x, 0);
      g.drawImage(m, x + 800, 0);
    });
    for (let j = 0; j < 5; j++) {
      const x = round(j * 138 - ((distance * 0.62) % 138) - 82);
      rect(g, x, 77, 3, 98, night);
      rect(g, x - 7, 84, 16, 2, night);
      for (let i = 0; i < 138; i++) rect(g, x + i, 84 + 11 * sin((i / 138) * 3.14), 1, 1, night);
    }
    rect(g, 0, 164, 400, 14, '#211737');
    for (let j = 0; j < 40; j++) rect(g, j * 13 - floor(distance % 13), 165, 9, 2, '#cc5068');
    const station = 500 - d;
    rect(g, station - 38, 158, 76, 5, served ? '#ffee8a' : '#7bfff2');
    rect(g, station, 110, 2, 51, night);
    rect(g, station - 18, 103, 39, 12, '#4bf5ef');
    text(g, 'STOP', station, 112, 'bold 9px monospace', night, 'center');
    const car = sheetCache;
    g.drawImage(car, 0, 133 + round(sin(t * 17) * 0.42));
    // Ripple the skyline and train one reflected scanline at a time.
    for (let i = 0; i < 62; i++) {
      const x = round(sin(i * 3 + t * 4) * (1 + i * 0.081) + sin(i * 0.53 + t) * 2);
      g.drawImage(g.canvas, 0, 174 - i * 2, 400, 1, x, 178 + i, 400, 1);
      rect(g, 0, 178 + i, 400, 1, i % 3 ? '#27195394' : '#0b0e36bf');
    }
    for (let i = 0; i < 7; i++) {
      const x = floor(i * 93 - ((distance * 1.55) % 93));
      rect(g, x, 183, 6, 61, night);
      rect(g, x - 2, 181, 10, 2, '#c05283');
    }
    rect(g, 0, 191, 400, 3, night);
    rect(g, 0, 220, 400, 20, night);
    for (let i = 0; i < 125; i++) {
      const x = ((i * 61 + 5000 - ((distance * 2) % 440)) % 440) - 12,
        y = (i * 83 + t * 104) % 214;
      path(
        g,
        [
          [x, y],
          [x + v * 0.032, y - 3],
        ],
        null,
        '#cdfaff59',
        0.55,
      );
    }
    if (v > 45) {
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = clamp((v - 45) / 95);
      for (let i = 0; i < 35; i++) {
        const x = 400 - ((distance * 2 + i * 213) % 540),
          y = ((i * 41) % 160) + 46;
        rect(g, x, y, 8 + (i % 9) * 9, 1, neon[i % 4] + '77');
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    }
    text(g, 'NIGHT LINE   07', 10, 18, 'bold 12px monospace', '#fff8d7');
    text(
      g,
      braking ? 'BRAKE' : gas > 0 ? 'TURBO' : 'LOCAL',
      389,
      18,
      'bold 10px monospace',
      '#9affff',
      'right',
    );
    text(
      g,
      '◀ HOLD BRAKE       ' + String(round(v)).padStart(3, '0') + ' KM/H       POWER ▶',
      200,
      233,
      'bold 10px monospace',
      '#ffdfa6',
      'center',
    );
    return (
      (served ? '已停靠' : Math.abs(d - 300) < 36 ? '站台区域' : '距站台 ' + round((800 - d) % 500) + ' m') +
      '　·　停靠 ' +
      stops
    );
  }
  const c = sheet(400, 34);
  for (let j = -1; j <= 2; j++) {
    const x = j * 101 - 4;
    rect(c, x, 4, 98, 25, '#ffbc92');
    rect(c, x + 4, 2, 79, 3, '#e95055');
    rect(c, x, 7, 98, 13, '#491d4e');
    rect(c, x, 21, 98, 4, '#ed3656');
    for (let k = 0; k < 8; k++) {
      const X = x + 4 + 11 * k;
      rect(c, X, 9, 9, 9, k % 3 ? '#ffdd7e' : '#ffcda5');
      if (k % 2) {
        rect(c, X + 2, 12, 3, 4, night);
        rect(c, X + 1, 15, 6, 3, night);
      }
    }
    for (let k = 0; k < 2; k++) {
      rect(c, x + 9 + 61 * k, 29, 19, 4, night);
      rect(c, x + 19 + k * 53, 7, 1, 21, night);
    }
  }
  path(
    c,
    [
      [296, 4],
      [320, 4],
      [346, 19],
      [350, 26],
      [344, 29],
      [296, 29],
    ],
    '#ffd19b',
  );
  path(
    c,
    [
      [306, 7],
      [323, 7],
      [341, 18],
      [309, 18],
    ],
    '#321d42',
  );
  rect(c, 296, 21, 52, 4, '#ee3551');
  rect(c, 342, 20, 7, 3, '#faffe2');
  const sheetCache = c.canvas;
  return {
    ...stage,
    input,
    update,
    get speed() {
      return v;
    },
    get stops() {
      return stops;
    },
  };
}
