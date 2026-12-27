import {
  sheet,
  plate,
  pi,
  tau,
  sin,
  cos,
  random,
  clamp,
  hypot,
  path,
  disk,
  text,
  wash,
} from '../printroom/stage.mjs';
export function createDragon(T) {
  const g = sheet(),
    stage = plate(T, g),
    bg = sheet(),
    r = random(33),
    wine = '#64111a',
    dark = '#35101b',
    red = '#b2221d',
    gold = '#ffcf6a';
  const grad = bg.createRadialGradient(600, 330, 50, 600, 330, 670);
  grad.addColorStop(0, '#fff1b0');
  grad.addColorStop(0.75, '#f7a141');
  grad.addColorStop(1, '#c44121');
  bg.fillStyle = grad;
  bg.fillRect(0, 0, 1200, 720);
  for (let i = 0; i < 32000; i++) disk(bg, r() * 1200, r() * 720, r() * 2, '#65152e12', 0.68);
  function border(y) {
    for (let j = 0; j < 60; j++)
      path(
        bg,
        [
          [20 * j, y],
          [20 * j + 10, y - 10],
          [20 * j + 20, y],
          [20 * j + 10, y + 10],
        ],
        wine,
      );
    for (const s of [-1, 1])
      path(
        bg,
        [
          [0, y + s * 15],
          [1200, y + s * 15],
        ],
        null,
        wine,
        4,
      );
  }
  border(29);
  border(691);
  for (let i = 0; i < 16; i++) {
    const x = r() * 1200,
      y = r() * 530 + 92;
    for (let j = 0; j < 3; j++) {
      const X = x + 33 * j,
        Y = y + (j === 1 ? -18 : 0);
      const points = Array.from({ length: 65 }, (_, k) => [
        X + cos(k * 0.21) * k * 0.41,
        Y + sin(k * 0.21) * k * 0.41,
      ]);
      path(bg, points, null, '#bd512f5e', 2.6);
    }
  }
  for (let i = 0; i < 2; i++) {
    const x = i ? 1108 : 91;
    path(
      bg,
      [
        [x, 43],
        [x, 140],
      ],
      null,
      wine,
      4,
    );
    disk(bg, x, 173, 56, red, 74);
    for (let j = -3; j <= 3; j++) disk(bg, x, 173, 3, gold, 64 - 5 * Math.abs(j), j * 0.16);
    for (let j = -3; j <= 3; j++)
      path(
        bg,
        [
          [x + j * 4, 242],
          [x + j * 5, 319],
        ],
        null,
        red,
        3,
      );
    for (const y of [107, 229]) {
      bg.fillStyle = dark;
      bg.fillRect(x - 27, y, 54, 13);
    }
  }
  const joints = Array.from({ length: 32 }, (_, i) => ({ x: 874 - i * 25, y: 345 + 135 * sin(i * 0.28) }));
  let x = 951,
    y = 292,
    turns = 0,
    phase = 0,
    follow = false;
  function input(type, u, v) {
    if (type === 'down' || type === 'drag') {
      x = u;
      y = v;
      follow = true;
    }
    if (type === 'action') {
      x = x > 600 ? 181 : 1000;
      y = 205;
      turns++;
      follow = true;
    }
    if (type === 'up') follow = false;
  }
  function drawHead(a, t) {
    g.save();
    g.translate(a.x, a.y);
    g.rotate(phase);
    if (cos(phase) < 0) g.scale(1, -1);
    for (let k = 0; k < 2; k++) {
      const h = -65 + k * 18;
      path(
        g,
        [
          [-12, h + 37],
          [-105, h - 36],
          [-86, h - 9],
          [-146, h - 16],
          [-82, h + 8],
          [-62, h + 4],
          [-27, h + 45],
        ],
        wine,
        dark,
        3,
      );
    }
    for (let i = 0; i < 9; i++) {
      const a = -pi * 0.57 - i * 0.23;
      path(
        g,
        [
          [-16, 0],
          [-30 + 109 * cos(a), 94 * sin(a)],
          [-45 + 58 * cos(a - 0.38), 52 * sin(a - 0.38)],
        ],
        i % 2 ? red : wine,
        dark,
        2,
      );
    }
    path(
      g,
      [
        [-63, -22],
        [-18, -59],
        [32, -50],
        [48, -22],
        [94, -26],
        [106, -8],
        [87, 7],
        [26, 6],
        [0, 24],
        [-59, 39],
      ],
      red,
      dark,
      6,
    );
    disk(g, 8, -25, 24, gold, 20);
    disk(g, 16, -25, 13, dark);
    disk(g, 21, -30, 5, gold);
    path(
      g,
      [
        [-30, -53],
        [26, -56],
        [48, -34],
        [15, -43],
        [-19, -40],
      ],
      dark,
    );
    disk(g, 85, -15, 6, dark);
    for (let i = 0; i < 4; i++)
      path(
        g,
        [
          [34 + i * 15, 5],
          [43 + i * 15, 17],
          [47 + i * 15, 4],
        ],
        gold,
        wine,
        1.5,
      );
    g.save();
    g.rotate(0.16 + 0.15 * sin(4 * t));
    path(
      g,
      [
        [-40, 13],
        [24, 14],
        [102, 21],
        [80, 40],
        [15, 38],
        [-8, 61],
        [-39, 40],
      ],
      wine,
      dark,
      4,
    );
    g.restore();
    for (let j = 0; j < 2; j++) {
      const s = j ? 1 : -1;
      g.beginPath();
      g.moveTo(90, -12);
      g.bezierCurveTo(177, -33, 108, 94 * s, 6, 99 * s);
      g.bezierCurveTo(-81, 112 * s, -46, 54 * s, -9, 82 * s);
      g.strokeStyle = wine;
      g.lineWidth = 4;
      g.stroke();
    }
    g.restore();
  }
  function update(dt, t) {
    if (!follow) {
      x = 870 + 114 * cos(0.74 * t);
      y = 298 + 134 * sin(t);
    }
    const first = joints[0],
      a = Math.atan2(y - first.y, x - first.x);
    phase += Math.atan2(sin(a - phase), cos(a - phase)) * clamp(dt * 5);
    const l = hypot(x - first.x, y - first.y),
      speed = clamp(l - 139, -32, 315);
    first.x = clamp(first.x + cos(phase) * speed * dt, 75, 1125);
    first.y = clamp(first.y + sin(phase) * speed * dt, 95, 625);
    for (let i = 1; i < joints.length; i++) {
      const m = joints[i],
        n = joints[i - 1],
        A = Math.atan2(m.y - n.y, m.x - n.x);
      m.x = n.x + cos(A) * 31;
      m.y = n.y + sin(A) * 31;
    }
    g.drawImage(bg.canvas, 0, 0);
    for (let i = joints.length - 1; i > 0; i--) {
      const p = joints[i],
        q = joints[i - 1];
      g.save();
      g.translate(p.x, p.y);
      g.rotate(Math.atan2(q.y - p.y, q.x - p.x));
      const scale = 0.33 + 0.8 * sin(((i + 4) * pi) / 36) ** 0.48;
      g.scale(scale, scale);
      const flip = cos(Math.atan2(q.y - p.y, q.x - p.x)) > 0 ? 1 : -1;
      g.scale(1, flip);
      if (i === 6 || i === 21) {
        const leg = sin(t * 3 + i) * 0.45;
        g.save();
        g.rotate(leg);
        path(
          g,
          [
            [-8, 18],
            [-29, 74],
            [12, 97],
            [-2, 134],
            [21, 109],
            [30, 135],
            [39, 87],
            [0, 63],
            [13, 28],
          ],
          wine,
          dark,
          4,
        );
        g.restore();
      }
      path(
        g,
        [
          [-30, -16],
          [-47, -69],
          [9, -35],
          [24, 7],
        ],
        red,
        dark,
        3,
      );
      disk(g, 1, 0, 36, dark, 42);
      disk(g, 2, 0, 32, i % 2 ? wine : red, 38);
      for (let j = 0; j < 10; j++) {
        const a = (j * tau) / 10;
        disk(g, cos(a) * 22, sin(a) * 27, 8, gold, 3, a);
      }
      disk(g, 0, 0, 13, dark);
      disk(g, 0, 0, 7, gold);
      g.restore();
    }
    drawHead(first, t);
    for (let i = 0; i < 15; i++) {
      const a = (i * tau) / 15 + t;
      path(
        g,
        [
          [x, y],
          [x + cos(a) * 55, y + sin(a) * 55],
          [x + cos(a + 0.42) * 32, y + sin(a + 0.42) * 32],
        ],
        red,
      );
    }
    disk(g, x, y, 31, wine);
    disk(g, x, y, 25, gold);
    disk(g, x, y, 17, red);
    disk(g, x - 6, y - 6, 7, '#fff5bd');
    text(g, '灯下游龙', 600, 106, 'bold 38px serif', dark, 'center');
    return '骨节 32　·　追珠距离 ' + Math.round(l);
  }
  return {
    ...stage,
    input,
    update,
    get turns() {
      return turns;
    },
    joints,
  };
}
