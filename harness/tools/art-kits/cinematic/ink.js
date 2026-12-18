// A painted backdrop and moving figures share a 1600 x 900 composition.
// Cache the dry brush work at display resolution, including on low-power devices.
const ink = '#1b2423', ivory = '#fff9df', gold = '#e6b559';
const { sin, cos, PI } = Math;

function random(seed) {
  return () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
}

function paint(g, color, path) {
  g.fillStyle = color;
  g.fill(new Path2D(path));
}

function dab(g, color, x, y, rx, ry, a = 0) {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, a, 0, PI * 2);
  g.fill();
}

function grade(g, y, end, ...colors) {
  const gradient = g.createLinearGradient(0, y, 0, end);
  colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
  return gradient;
}

// A rough ridgeline with vertical pools of diluted pigment, fading into the river.
function ridge(g, rng, profile, shade, mist) {
  const edge = [];
  function split(x, y, a, b, depth) {
    if (!depth) return edge.push([x, y]);
    const mid = (x + a) / 2;
    const top = (y + b) / 2 + (rng() - 0.48) * (a - x) ** 0.74;
    split(x, y, mid, top, depth - 1);
    split(mid, top, a, b, depth - 1);
  }
  for (let i = 1; i < profile.length; i++) split(...profile[i - 1], ...profile[i], 7);
  g.beginPath();
  g.moveTo(-2400, 2200);
  for (const [x, y] of edge) g.lineTo(x, y);
  g.lineTo(4000, 2200);
  g.closePath();
  g.save();
  g.clip();
  g.fillStyle = grade(g, mist - 290, mist, shade, '#f3e6cb');
  g.fill();
  for (const [x, y] of edge) {
    const h = Math.max(3, mist - y);
    const d = rng() * h;
    const angle = 0.17 * sin(x / 66) + 0.06 * sin(x / 9);
    g.globalAlpha = 0.03 + rng() * 0.09;
    dab(g, shade, x + d * 0.07, y + d * 0.36, 3 + rng() * 22, d * 0.49, angle);
    g.globalAlpha = 0.04 + rng() * 0.07;
    dab(g, ivory, x - 2, y + d * 0.45, 0.2 + rng() ** 3 * 16, d * 0.35, angle);
    for (let j = 0; j < 3; j++) {
      const v = rng() * h * 0.8;
      g.globalAlpha = (1 - v / h) * 0.23;
      dab(g, shade, x + rng() * 18, y + v, 0.4 + rng() * 3, rng() * 9, angle);
    }
  }
  g.restore();
  for (const [x, y] of edge) {
    if (rng() < 0.5) dab(g, shade, x, y, rng() * 3, rng() * 5);
  }
}

// Flat, wind-combed pine boughs, each ending in broken fans of needles.
function spray(g, rng, x, y, span, shade) {
  g.save();
  g.translate(x, y);
  g.scale(span / 100, span / 100);
  paint(g, shade, 'M-70 35 Q-27 12 -21 15 L0 -5 L-11 12 L88 -1 Q45 2 8 14 Q-25 17 -70 43Z');
  for (let i = 0; i < 38; i++) {
    const a = rng() * 184 - 82, b = 0.0027 * a * a - a * 0.09 + rng() * 24 - 22;
    dab(g, shade, a, b, 15 + rng() * 18, rng() * 9 + 4, -0.07);
    g.strokeStyle = shade;
    g.lineWidth = 1.35;
    g.beginPath();
    for (let k = 0; k < 23; k++) {
      const angle = rng() * 3.4 - 3.1;
      g.moveTo(a, b);
      g.lineTo(a + 13 + 26 * cos(angle), b + rng() * 23 * sin(angle));
    }
    g.stroke();
  }
  g.restore();
}

function pine(g, rng) {
  paint(g, ink, 'M-100 870 Q50 703 220 648 L295 589 Q331 552 236 527 L153 491 Q90 459 137 386 L290 309 L323 262 L307 186 L338 227 L348 250 L413 194 L470 186 L519 119 L548 98 L514 156 L555 145 L640 92 L575 153 L497 174 L473 202 L426 211 L352 289 Q315 343 224 403 Q187 446 300 461 L375 499 Q463 548 359 644 L320 715 L482 764 L257 761 L89 890Z');
  paint(g, ink, 'M162 456 L42 387 L-100 392 L-10 349 L76 363 L103 338 L86 372 L180 410Z M292 484 Q399 437 440 381 L441 330 L468 362 L551 298 L611 300 L659 268 L729 263 L786 220 L741 277 L672 283 L624 315 L559 320 L506 358 L555 356 L606 337 L569 364 L495 376 L413 468 L335 503Z M352 272 L243 225 L214 181 L181 145 L234 173 L259 210 L346 246Z');
  paint(g, '#48514c', 'M87 743 Q318 635 326 562 Q353 519 202 487 Q300 497 350 538 L349 581 L321 619 L271 651 L297 617Z M144 442 Q128 401 294 330 L201 391 L168 432 L176 456Z');
  paint(g, gold, 'M290 486 Q414 506 361 594 Q400 515 290 486 M188 427 L222 400 L192 436 L206 448Z M455 405 L503 354 L558 315 L513 351Z');
  for (const [x, y, r] of [[56,330,146],[237,157,94],[389,119,80],[546,79,126],[673,102,96],[749,236,113],[606,254,83],[612,329,53],[409,353,61],[86,477,61]]) {
    spray(g, rng, x, y, r, ink);
  }
  paint(g, '#151d1e', 'M-2400 587 L42 651 L107 702 L264 677 L326 694 L482 666 L525 686 L506 743 L445 772 L482 842 L574 909 L610 980 L760 2000 H-2400Z');
  for (let i = 0; i < 540; i++) {
    const x = rng() * 520;
    const y = 685 + rng() ** 2 * 153 + sin(x / 45) * 13;
    dab(g, rng() < 0.88 ? '#28302b' : '#767357', x, y, rng() * 23, rng() * 3, -0.3);
  }
  spray(g, rng, 344, 671, 61, ink);
  spray(g, rng, 108, 641, 143, ink);
}

function backdrop(g, fine) {
  const rng = random(4398);
  g.fillStyle = grade(g, -180, 940, '#c5b996', '#f5e8cb', '#f8efd9', '#b6b699');
  g.fillRect(-2400, -2000, 6400, 4400);
  dab(g, grade(g, 75, 657, '#b53124', '#e45032', '#f88a4d'), 1020, 363, 288, 288);
  for (let i = 0; i < 720; i++) {
    const a = rng() * PI * 2;
    dab(g, '#ad2c2044', 1020 + cos(a) * 288, 363 + sin(a) * 288, rng() * 6, 1.4, a + PI / 2);
  }
  for (let i = 0; i < 62; i++) {
    const y = rng() * 500 + 108;
    const x = (i % 2 ? 1320 : 660) + rng() * 200 - 100;
    dab(g, '#fff5dc44', x, y, rng() ** 2 * 280, rng() * 3, -0.025);
  }
  ridge(g, rng, [[-2000,460],[281,396],[365,515],[581,431],[796,612],[1000,582],[1080,551],[1146,603],[1332,381],[1426,410],[1650,243],[3800,200]], '#a79e88', 692);
  ridge(g, rng, [[-2100,180],[149,200],[363,560],[503,490],[580,547],[659,565],[787,690],[1101,763],[1220,640],[1307,592],[1422,461],[1499,537],[1598,374],[3720,370]], '#667168', 783);
  ridge(g, rng, [[-2100,625],[221,611],[456,592],[578,633],[681,724],[823,766],[952,854],[1152,753],[1278,722],[1392,603],[1470,579],[1723,475],[3508,515]], '#374b46', 908);
  for (let i = 0; i < 88; i++) {
    const x = 1060 + rng() * 580, y = 797 - (x - 1060) * 0.47 + rng() * 88;
    const s = rng() ** 2 * 36 + 4;
    dab(g, '#24333099', x, y, 0.75, s);
    for (let j = 0; j < 6; j++) dab(g, '#263330ad', x, y - s + j * s * 0.23, s * (0.08 + j * 0.075), 2, -0.12);
  }
  ridge(g, rng, [[-2300,1195],[400,1049],[872,940],[1153,843],[1331,780],[1497,666],[1676,626],[3321,301]], '#243632', 1240);
  pine(g, rng);
  for (let i = 0; i < (fine ? 9500 : 2600); i++) {
    dab(g, i % 4 ? '#422e1712' : '#fff9e131', rng() * 2350 - 380, rng() * 1850 - 445, rng() * 5, 0.8, rng() * 2);
  }
}

// Primary feathers fan out as the wing opens. The wrist trails the shoulder on each beat.
function wing(g, phase, far) {
  g.save();
  const up = sin(phase), bend = 34 * cos(phase);
  g.translate(far ? 20 : -7, far ? -6 : 0);
  g.transform(far ? 0.73 : 1, 0, far ? -0.39 : 0.24, up * (far ? 0.92 : 1) + (far ? 0.12 : -0.14), 0, 0);
  const tip = -148 + bend;
  for (let i = 0; i < 11; i++) {
    const x = tip + i * 12 + 3 * sin(i * 2), y = -138 - i * 12 + i * i * 0.57 + 2 * cos(i * 2.2);
    paint(g, i % 2 ? '#1e2c30' : '#303939', 'M-27 -88 Q' + x + ' ' + (y + 58) + ' ' + (x - 50) + ' ' + y + ' Q' + x + ' ' + (y + 7) + ' 9 -99Z');
  }
  paint(g, far ? '#c1bba6' : ivory, 'M-26 2 Q-46 -40 -113 -130 Q-80 -115 -87 -142 Q-62 -131 -69 -148 Q-40 -136 -46 -157 Q-13 -137 -2 -132 Q30 -106 22 -35 L30 0Z');
  for (let i = 0; i < 8; i++) {
    dab(g, far ? '#aba797' : '#e2dcc5', -15 - 6 * i, -76 - i * 4, 2, 34, -0.47);
  }
  g.restore();
}

function crane(g, x, y, scale, phase, bank) {
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  g.rotate(bank);
  wing(g, phase + 0.17, true);
  paint(g, ink, 'M-42 3 L-178 18 L-212 15 L-174 14 L-64 0 L-199 3 L-209 1 L-46 -4Z');
  paint(g, '#1c2526', 'M16 -9 C67 -24 88 -5 132 -27 Q142 -36 157 -27 L203 -26 L155 -22 Q145 -14 135 -19 C83 8 63 -1 22 11Z');
  dab(g, ivory, 143, -26, 11, 4.6, -0.05);
  dab(g, '#ba301d', 143, -30, 10, 2.8);
  dab(g, ink, 148, -26, 1.6, 1.6);
  paint(g, ivory, 'M-94 -7 Q-50 -8 -20 -14 Q21 -19 55 -8 Q36 12 1 15 Q-34 16 -64 2 L-110 5 L-72 -3Z');
  paint(g, '#c9c3af', 'M-72 -1 Q8 15 53 -7 Q5 35 -72 -1');
  wing(g, phase, false);
  g.restore();
}

export function createInk(canvas, { quality = 'high' } = {}) {
  const g = canvas.getContext('2d');
  const layer = document.createElement('canvas');
  let key;
  const rng = random(884);
  const flakes = Array.from({ length: quality === 'high' ? 182 : 78 }, () => [rng(), rng(), rng()]);
  function render(seconds, { exposure = 1, distance = 14, view = 'wide', effect = true, pointer = [0, 0] } = {}) {
    const { width: w, height: h } = canvas;
    const zoom = view === 'close' ? 1.24 : view === 'high' ? 0.9 : 1;
    const scale = Math.max(w / 2260, Math.min(w / 1010, h / 900)) * zoom * 14 / distance;
    const cx = (w / h < 1.1 ? 822 : 800) + (view === 'close' ? 104 : 0);
    const cy = view === 'high' ? 525 : 442;
    const next = [w, h, distance, view].join('/');
    if (next !== key) {
      layer.width = w;
      layer.height = h;
      const b = layer.getContext('2d');
      b.fillStyle = '#c5b996';
      b.fillRect(0, 0, w, h);
      b.setTransform(scale, 0, 0, scale, w / 2 - scale * cx, h / 2 - scale * cy);
      backdrop(b, quality === 'high');
      key = next;
    }
    g.save();
    g.drawImage(layer, 0, 0);
    g.setTransform(scale, 0, 0, scale, w / 2 - scale * cx, h / 2 - scale * cy);
    const t = seconds;
    for (const [x, y, s, offset] of [[610,507,0.19,1],[706,448,0.28,4],[785,543,0.37,5.5],[1295,255,0.32,1],[1397,201,0.19,3],[1004,397,0.89,1.4]]) {
      crane(g, x + sin(t * 0.46 + offset) * 24 + 23 * pointer[0], y + cos(t * 0.84 + offset) * 17 + 17 * pointer[1], s, t * 2.3 + offset, -0.17);
    }
    if (effect) {
      // Needles shed from the overhanging branches in gusts.
      for (let i = 0; i < 22; i++) {
        const age = (i * 0.617 + t / 7) % 1;
        const x = 126 + 101 * (i % 6) + age * 460 + 26 * sin(t * 1.6 + i);
        const y = 122 + (i % 3) * 91 + age * 416 + 26 * cos(t * 1.4 + i);
        g.globalAlpha = 0.77 * sin(PI * age);
        dab(g, ink, x, y, 4 + 4 * sin(i), 1, 0.5 * sin(t * 4 + i) + 0.32);
      }
      g.globalAlpha = 1;
      for (const [u, v, z] of flakes) {
        const x = ((u * 2600 + t * (34 + z * 100)) % 2600) - 470;
        const y = v * 1300 - 115 + sin(t * 1.4 + v * 25) * (17 + 47 * z);
        g.save();
        g.translate(x, y);
        g.rotate(t * z + u * 30);
        g.fillStyle = z > 0.38 ? gold : '#a0481d';
        g.fillRect(0, 0, (2 + 7 * z) * cos(t + v * 17), 1 + 2 * z);
        g.restore();
      }
    }
    if (exposure !== 1) {
      g.resetTransform();
      g.globalAlpha = Math.min(1, Math.abs(exposure - 1) * 0.6);
      g.fillStyle = exposure > 1 ? '#ffefd2' : '#111a1b';
      g.fillRect(0, 0, w, h);
    }
    g.restore();
  }
  return { render, dispose() { layer.width = layer.height = 0; key = undefined; } };
}
