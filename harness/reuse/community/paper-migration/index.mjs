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
// Folded triangular facets hinge along the back. Each bird steers from its local neighbours.
export function createFlock(T, { count = 33, seed = 677 } = {}) {
  const bg = sheet(),
    deck = plate(T, bg),
    r = random(seed);
  wash(bg, '#91bbcb', '#fff1cd');
  disk(bg, 871, 203, 128, '#f47853');
  for (let j = 0; j < 11; j++) {
    const y = 211 + j * 11;
    bg.fillStyle = '#ffe5c97a';
    bg.fillRect(732, y, 280, 1 + j * 0.4);
  }
  for (let i = 0; i < 6; i++) {
    const pts = [[0, 720]];
    for (let j = 0; j <= 120; j++) {
      const y = 449 + i * 44 + 60 * sin(j * 0.078 + i * 2) + 32 * cos(j * 0.14 - i * 3) + r() * 14;
      pts.push([j * 10, y]);
    }
    pts.push([1200, 720]);
    path(bg, pts, ['#f4e3c6', '#e5c4a3', '#caa596', '#987b7e', '#584f69', '#393857'][i]);
  }
  for (let j = 0; j < 14000; j++) disk(bg, r() * 1200, r() * 720, r() * 1.31, '#745a3c12', 0.44);
  text(bg, '南　渡', 72, 101, 'bold 52px serif', '#273344');
  text(bg, 'AUTUMN    /    FLIGHT STUDY', 76, 142, '15px monospace', '#31495b');
  const material = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, flatShading: true });
  const sky = deck.scene;
  sky.add(new T.HemisphereLight(0xfffff8, 0xd8a4a4, 1.75));
  const light = new T.DirectionalLight(0xffead1, 2);
  light.position.set(-3, 6, 4);
  sky.add(light);
  const geometry = new T.BufferGeometry(),
    xyz = new Float32Array(3 * 3 * 18 * count),
    color = new Float32Array(xyz.length);
  const xyzAttr = new T.BufferAttribute(xyz, 3);
  geometry.setAttribute('position', xyzAttr);
  geometry.setAttribute('color', new T.BufferAttribute(color, 3));
  const batch = new T.Mesh(geometry, material);
  batch.frustumCulled = false;
  sky.add(batch);
  deck.object.position.z = -1;
  const birds = Array.from({ length: count }, (_, i) => ({
    x: i === 0 ? 0 : (r() - 0.5) * 9.4,
    y: i === 0 ? 0 : (r() - 0.5) * 4.83,
    z: i === 0 ? 3 : r() * 1.83,
    vx: r() + 0.74,
    vy: r() - 0.45,
    size: i === 0 ? 1.35 : 0.144 + r() * 0.28,
  }));
  const colors = [0xfaf6e5, 0xe5dbcb, 0xf2ab8e, 0xcb4121, 0x18455c, 0x373249, 0xd56242, 0xffcd7d].map((n) =>
    new T.Color(n).toArray(),
  );
  let x = 1.15,
    y = 0.35,
    formation = 0,
    index = 0;
  function input(type, u, v) {
    if (type === 'action' || type === 'down') {
      formation = 1 - formation;
    }
    if (type === 'down' || type === 'drag') {
      x = (u - 600) / 120;
      y = (360 - v) / 120;
    }
  }
  function fold(b, i, t) {
    const flap = 0.57 + 0.77 * sin(t * (i ? 4.2 : 3.4) + i * 1.76),
      heading = Math.atan2(b.vy, b.vx),
      tilt = 0.56;
    const front = b.vx < 0 ? -1 : 1;
    const rot = clamp(front === 1 ? heading : Math.atan2(b.vy, -b.vx), -0.52, 0.52);
    function pt(a, h, w) {
      const v = h * cos(tilt) + w * sin(tilt);
      return [
        b.x + front * b.size * (a * cos(rot) - v * sin(rot)),
        b.y + b.size * (a * sin(rot) + v * cos(rot)),
        b.z + b.size * (w * cos(tilt) - h * sin(tilt)),
      ];
    }
    function face(a, b, c, k) {
      for (const p of [a, b, c]) {
        xyz.set(p, index);
        color.set(colors[k], index);
        index += 3;
      }
    }
    for (const s of [-1, 1]) {
      const A = pt(-0.74, 0, 0),
        B = pt(0.48, 0.1, 0),
        C = pt(-0.02, -0.245, s * 0.128),
        back = pt(-0.24, 0.25, 0);
      const D = pt(0.89, 0.68, s * 0.008),
        E = pt(1.03, 0.586, 0),
        F = pt(1.42, 0.51, 0);
      const W = pt(-0.475, 1.16 * sin(flap), s * 1.32 * cos(flap)),
        mid = pt(-0.42, 0.41 * sin(flap), s * 0.71 * cos(flap));
      const tail = pt(-1.38, 0.451, s * 0.075);
      const base = i === 0 ? 3 : i % 3 ? 0 : 4;
      face(A, B, C, base);
      face(A, back, B, i ? 1 : 6);
      face(A, tail, C, i ? 4 : 3);
      face(B, D, C, base);
      face(D, E, B, i ? 1 : 3);
      face(D, E, F, 5);
      face(A, W, mid, i ? 1 : 6);
      face(mid, W, B, s > 0 ? base : i ? 2 : 7);
      face(A, mid, B, s > 0 ? base : i ? 1 : 6);
    }
  }
  function update(dt, t) {
    index = 0;
    const lead = birds[0];
    const changes = birds.map((b, i) => {
      if (!i) return [1.8 * (x - b.x) + 0.38 * cos(t), 1.8 * (y - b.y) + 0.31 * sin(t)];
      let dx = 0,
        dy = 0,
        n = 0;
      for (const q of birds) {
        if (q === b) continue;
        const X = q.x - b.x,
          Y = q.y - b.y,
          d = hypot(X, Y);
        if (d < 1.48) {
          n++;
          const push = d < 0.67 ? -1.68 / (d * d + 0.04) : 0.34;
          dx += X * push + 0.43 * q.vx;
          dy += Y * push + 0.43 * q.vy;
        }
      }
      const a = i * 2.4 + t * 0.68,
        l = 1.15 + 1.65 * Math.sqrt(i / count);
      const tx = formation ? lead.x + cos(a) * l : lead.x - 1.2 - (i % 8) * 0.48;
      const ty = formation ? lead.y + sin(a) * l * 0.72 : lead.y + (i % 2 ? 1 : -1) * (0.16 + 0.25 * (i % 8));
      return [(tx - b.x) * 0.64 + dx / (n || 1), (ty - b.y) * 0.81 + dy / (n || 1)];
    });
    birds.forEach((b, i) => {
      const f = 1 - Math.exp(-(i ? 2.6 : 4.2) * dt);
      b.vx += (changes[i][0] - b.vx) * f;
      b.vy += (changes[i][1] - b.vy) * f;
      b.x = clamp(b.x + b.vx * dt, -4.72, 4.72);
      b.y = clamp(b.y + b.vy * dt, -2.7, 2.74);
      fold(b, i, t);
    });
    xyzAttr.needsUpdate = true;
    geometry.attributes.color.needsUpdate = true;
    return (formation ? '环绕' : '雁阵') + '　·　' + count + ' 羽';
  }
  return {
    ...deck,
    input,
    update,
    get formation() {
      return formation;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      deck.dispose();
    },
  };
}
