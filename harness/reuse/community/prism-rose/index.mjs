import {
  sheet,
  plate,
  sin,
  cos,
  pi,
  tau,
  random,
  abs,
  hypot,
  path,
  disk,
  text,
} from '../printroom/stage.mjs';
// The ray visits forward-facing intersections in ascending distance, including revisits.
export function trace(mirrors) {
  let x = 56,
    y = 510,
    dx = 1,
    dy = 0;
  const points = [[x, y]],
    seen = new Set();
  for (let j = 0; j < 48; j++) {
    let dist = Math.min(
        dx ? (dx > 0 ? 1144 - x : x - 56) : Infinity,
        dy ? (dy > 0 ? 662 - y : y - 58) : Infinity,
      ),
      hit = -1;
    mirrors.forEach(([u, v], i) => {
      const d = (u - x) * dx + (v - y) * dy;
      if (d > 0 && d < dist && abs((u - x) * dy - (v - y) * dx) < 0.01) {
        hit = i;
        dist = d;
      }
    });
    x += dist * dx;
    y += dist * dy;
    points.push([x, y]);
    const key = hit + ':' + dx + ':' + dy;
    if (hit === -1 || seen.has(key)) break;
    seen.add(key);
    const sign = mirrors[hit][2];
    [dx, dy] = [sign * dy, sign * dx];
  }
  return { points, lit: x === 1144 && y === 211 };
}
export function createPrism(T) {
  const g = sheet(),
    bg = sheet(),
    stage = plate(T, g),
    rand = random(931);
  const lead = '#120d27',
    gold = '#f8c76a';
  bg.fillStyle = lead;
  bg.fillRect(0, 0, 1200, 720);
  const gems = ['#33286a', '#27639c', '#34378b', '#127785', '#902953', '#cf4239', '#ed8b37', '#944698'];
  function jewel(points, c) {
    path(bg, points, c, lead, 5);
    path(bg, points.slice(0, 2), null, '#ffd89d99', 1.5);
  }
  for (let j = -1; j < 10; j++)
    for (let i = 0; i <= 15; i++) {
      const x = 80 * i,
        y = j * 80;
      for (let h = 0; h < 4; h++) {
        const a = h * pi * 0.5,
          b = a + pi * 0.5;
        jewel(
          [
            [x, y],
            [x + cos(a) * 40, y + sin(a) * 40],
            [x + cos(a + 0.785) * 56, y + sin(a + 0.785) * 56],
            [x + cos(b) * 40, y + sin(b) * 40],
          ],
          gems[Math.floor(rand() * 4)],
        );
      }
    }
  bg.fillStyle = '#11093895';
  bg.fillRect(0, 0, 1200, 720);
  function rose(x, y, s) {
    bg.save();
    bg.translate(x, y);
    bg.scale(s, s);
    const point = (r, a) => [r * cos(a), r * sin(a)];
    for (let j = 0; j < 16; j++) {
      const a = (j * pi) / 8,
        k = pi / 8,
        b = a + k * 0.5;
      for (let h = 0; h < 5; h++) {
        const r = h * 59 + 28;
        jewel(
          [point(r, a), point(r + 51, b), point(r, b + k * 0.5), point(r - 18, b)],
          gems[(h * 3 + (j % 2) * 4) % 8],
        );
        jewel(
          [point(r, a), point(r + 51, b), point(r + 59, a), point(r + 51, a - k * 0.5)],
          gems[[2, 6, 1, 7, 4][h]],
        );
      }
      const cx = 213 * cos(b),
        cy = 213 * sin(b);
      disk(bg, cx, cy, 27, lead, 14, b);
      disk(bg, cx, cy, 22, gold, 9, b);
      disk(bg, cx, cy, 16, '#dc472d', 6, b);
    }
    for (const radius of [32, 150, 296, 309, 318]) {
      bg.beginPath();
      bg.arc(0, 0, radius, 0, tau);
      bg.lineWidth = 10;
      bg.strokeStyle = lead;
      bg.stroke();
      bg.lineWidth = 2;
      bg.strokeStyle = gold;
      bg.stroke();
    }
    for (let j = 0; j < 80; j++) disk(bg, ...point(305, (j * tau) / 80), 3, gold);
    bg.restore();
  }
  rose(600, 360, 1);
  rose(0, 360, 0.65);
  rose(1200, 360, 0.65);
  for (let j = 0; j < 29000; j++) disk(bg, rand() * 1200, rand() * 720, rand() * 2, '#fff4c916', 0.7);
  for (let i = 0; i < 4; i++) {
    bg.strokeStyle = i % 2 ? gold : lead;
    bg.lineWidth = i % 2 ? 2 : 7;
    bg.strokeRect(21 + 6 * i, 21 + 6 * i, 1158 - 12 * i, 678 - 12 * i);
  }
  const mirrors = [
    [277, 510, -1],
    [277, 211, -1],
    [600, 211, 1],
    [600, 510, -1],
    [924, 510, -1],
    [924, 211, -1],
  ];
  let beam = trace(mirrors),
    moves = 0;
  function input(type, x, y) {
    if (type !== 'action' && type !== 'down') return;
    const i = type === 'action' ? 3 : mirrors.findIndex(([a, b]) => hypot(x - a, y - b) < 61);
    if (i === -1) return;
    moves++;
    mirrors[i][2] *= -1;
    beam = trace(mirrors);
  }
  function update(dt, t) {
    g.drawImage(bg.canvas, 0, 0);
    for (const [x, y, s] of mirrors) {
      disk(g, x, y, 53, lead);
      disk(g, x, y, 47, gold);
      disk(g, x, y, 44, '#202046');
      g.save();
      g.translate(x, y);
      g.rotate((s * pi) / 4);
      g.fillStyle = '#8ff7fb';
      g.fillRect(-42, -5, 84, 10);
      g.fillStyle = 'white';
      g.fillRect(-39, -5, 78, 3);
      g.restore();
    }
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (const [c, w] of [
      ['#fe313340', 27],
      ['#fc793f85', 14],
      ['#fff3a7', 5],
    ])
      path(g, beam.points, null, c, w);
    g.setLineDash([4, 43]);
    g.lineDashOffset = -t * 54;
    path(g, beam.points, null, '#fff3a7', 10);
    g.restore();
    for (const [x, y, on] of [
      [56, 510, true],
      [1144, 211, beam.lit],
    ]) {
      disk(g, x, y, 46, lead);
      disk(g, x, y, 41, gold);
      disk(g, x, y, 37, on ? '#ffc42b' : '#291134');
      const star = Array.from({ length: 16 }, (_, j) => {
        const r = j % 2 ? 10 : 34;
        return [x + r * cos((j * pi) / 8), y + r * sin((j * pi) / 8)];
      });
      path(g, star, on ? '#fffde8' : gold);
    }
    if (beam.lit) {
      g.fillStyle = '#ffbc2933';
      g.fillRect(0, 0, 1200, 720);
    }
    return (beam.lit ? '星门已开启' : '光路未接通') + '　·　转镜 ' + moves;
  }
  return {
    ...stage,
    input,
    update,
    get lit() {
      return beam.lit;
    },
    get route() {
      return beam.points.map((p) => p.slice());
    },
  };
}
