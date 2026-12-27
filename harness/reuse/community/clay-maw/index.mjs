import { sculpt } from '../atelier/sculpt.mjs';
import { sheet, pi, tau, sin, cos, random, clamp, hypot, floor } from '../printroom/stage.mjs';
export function createMaw(T, { seed = 47 } = {}) {
  const { root, group, mesh, mat, ball, rod, tube, ring, finish } = sculpt(T),
    r = random(seed);
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-5, 5, 3, -3, 0.1, 30);
  scene.add(root);
  camera.position.set(0, 0, 14);
  scene.background = new T.Color(0xf7baae);
  const grain = sheet(256, 256);
  for (let i = 0; i < 24000; i++) {
    grain.fillStyle = 'rgba(64,31,72,' + r() * 0.37 + ')';
    grain.fillRect(r() * 256, r() * 256, 1.35, 1.2);
  }
  const bump = new T.CanvasTexture(grain.canvas);
  bump.wrapS = bump.wrapT = T.RepeatWrapping;
  bump.repeat.set(3, 2);
  const clay = (color) => mat(color, 0, 0.93, { bumpMap: bump, bumpScale: 0.023 });
  const violet = clay(0x7d50be),
    lilac = clay(0xbc8cf1),
    pink = clay(0xff6181),
    mango = clay(0xffb335),
    cream = clay(0xfff1d2),
    black = clay(0x281632),
    mint = clay(0x51c8ae);
  const light = new T.DirectionalLight(0xffebc7, 2.15);
  light.position.set(-4, 6, 6);
  scene.add(light, new T.HemisphereLight(0xffeeed, 0xffadc3, 1.63));
  const rim = new T.DirectionalLight(0xffdf95, 1.87);
  rim.position.set(4, 3, -5);
  scene.add(rim);
  function lump(p, c, x, y, z, w, h, d) {
    const geo = new T.SphereGeometry(1, 56, 40),
      pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const a = pos.getX(i),
        b = pos.getY(i),
        q = pos.getZ(i);
      const s = 1 + 0.025 * cos(7 * a + 3 * b) * sin(6 * b + q) + 0.007 * sin(q * 27 + b * 4);
      pos.setXYZ(i, w * a * s, h * b * s, d * q * s);
    }
    geo.computeVertexNormals();
    return mesh(p, geo, c, x, y, z);
  }
  for (let j = 0; j < 4; j++)
    ball(
      root,
      mat(0x7d2548, 0, 1, { transparent: true, opacity: 0.104 }),
      0,
      -2.47,
      0.02 * j,
      2.14 - j * 0.27,
      0.34 - j * 0.054,
      0.02,
    );
  const body = group(root, 0, -0.63, 0);
  lump(body, violet, 0, 0, 0, 1.65, 1.63, 1.08);
  const eyes = [];
  for (const s of [-1, 1]) {
    lump(root, violet, s * 1.08, -2.14, 0.4, 0.72, 0.39, 0.64);
    for (let i = 0; i < 3; i++) ball(root, lilac, s * (0.81 + i * 0.27), -2.17, 1, 0.131, 0.146, 0.128);
    tube(
      body,
      violet,
      [
        [s * 1.19, -0.17, 0],
        [s * 1.73, -0.41, 0.2],
        [s * 2, -0.87, 0.4],
      ],
      0.27,
    );
    lump(body, lilac, s * 2, -0.9, 0.48, 0.38, 0.36, 0.31);
    for (let j = 0; j < 3; j++) ball(body, lilac, s * (1.85 + j * 0.16), -0.68, 0.72, 0.108, 0.158, 0.11);
    const antenna = tube(
      body,
      mango,
      [
        [s * 0.87, 1.06, 0],
        [s * 1.37, 1.45, 0],
        [s * 1.45, 1.84, 0],
      ],
      0.087,
    );
    lump(body, pink, s * 1.45, 1.84, 0, 0.24, 0.245, 0.21);
    lump(body, lilac, s * 0.65, 0.83, 0.68, 0.69, 0.74, 0.51);
    lump(body, cream, s * 0.65, 0.86, 0.87, 0.594, 0.647, 0.54);
    const pupil = group(body, s * 0.65, 0.86, 1.38);
    eyes.push([pupil, s]);
    ball(pupil, black, 0, 0, 0, 0.276, 0.342, 0.103);
    ball(pupil, cream, -0.091, 0.118, 0.095, 0.084);
    ball(body, pink, s * 1.21, 0.12, 0.81, 0.249, 0.126, 0.094);
    for (let j = 0; j < 4; j++)
      ball(body, mango, s * (1.32 + 0.12 * sin(j * 4)), -0.32 - j * 0.124, 0.695, 0.059);
  }
  const mouth = group(body, 0, -0.44, 1.02);
  lump(mouth, black, 0, 0, 0, 1.025, 0.696, 0.204);
  for (let j = 0; j < 5; j++)
    ball(mouth, cream, (j - 2) * 0.331, 0.49 - 0.072 * (j - 2) ** 2, 0.161, 0.146, 0.193, 0.125);
  ball(mouth, pink, 0, -0.38, 0.178, 0.675, 0.265, 0.103);
  for (let j = 0; j < 5; j++)
    ball(body, mango, (j - 2) * 0.201, 1.47 + 0.19 * cos(j - 2), 0.19, 0.167, 0.31, 0.19);
  const sweets = [];
  for (let j = 0; j < 8; j++) {
    const candy = group(root);
    sweets.push(candy);
    const flavor = [mint, pink, mango][j % 3];
    ring(candy, flavor, 0, 0, 0, 0.232, 0.115, true);
    for (let k = 0; k < 12; k++)
      ball(
        candy,
        k % 2 ? cream : mango,
        0.24 * sin((k * pi) / 6),
        0.24 * cos((k * pi) / 6),
        0.109,
        0.032,
        0.056,
        0.022,
        8,
      ).rotation.z = k;
  }
  const tongue = Array.from({ length: 28 }, () => ball(root, pink, 0, 0, 2, 0.127));
  let time = 0,
    reach = 9,
    X = 0,
    Y = 0,
    eaten = 0,
    target = null;
  function input(type, x, y) {
    if (!['action', 'down'].includes(type) || reach < 0.78) return;
    X = x / 120 - 5;
    Y = 3 - y / 120;
    target = sweets.find((c) => c.visible && hypot(c.position.x - X, c.position.y - Y) < 0.55);
    if (type === 'action')
      target = sweets
        .filter((c) => c.visible)
        .sort((a, b) => a.position.lengthSq() - b.position.lengthSq())[0];
    if (target) {
      X = target.position.x;
      Y = target.position.y;
    } else if (type === 'action') return;
    reach = 0;
  }
  function update(dt, t) {
    time = floor(t * 10) / 10;
    reach += dt;
    const u = floor(reach * 10) / 10,
      v = clamp(u / 0.3) * clamp((0.84 - u) / 0.4);
    const bob = 0.054 * sin(time * 4);
    body.scale.set(1 - bob, 1 + bob, 1);
    body.rotation.z = -X * 0.057 * v;
    mouth.scale.y = 0.8 + 0.56 * v;
    for (const [eye, s] of eyes) {
      eye.position.x = s * 0.65 + 0.115 * sin(time) + 0.041 * X * v;
      eye.position.y = 1 + Y * 0.049 * v;
      eye.scale.y = sin(time * 3) > 0.984 ? 0.1 : 1;
    }
    sweets.forEach((c, i) => {
      const s = i % 2 ? 1 : -1,
        j = floor(i / 2);
      if (c === target) return;
      c.position.set(
        s * (3.69 - j * 0.76 + 0.21 * sin(time * 2 + i)),
        0.01 + j * 0.74 + 0.23 * cos(i + time * 3),
        1,
      );
      c.rotation.y = 0.55 * sin(time * 2 + i);
      c.rotation.z = time + i;
      if (!c.visible && time >= c.userData.respawn) c.visible = true;
    });
    tongue.forEach((m, i) => {
      const q = (i / 27) * v;
      m.visible = v > 0;
      m.position.set(X * q, -1.28 + (Y + 1.28) * q + 0.46 * sin(q * pi), 2.02 + 0.01 * i);
      m.scale.setScalar(0.123 + 0.053 * sin(q * pi) + 0.082 * (i === 27 ? 1 : 0));
    });
    if (target && u >= 0.3) target.position.copy(tongue.at(-1).position).z = 2.55;
    if (target && u >= 0.8) {
      target.visible = false;
      target.userData.respawn = time + 2;
      target = null;
      eaten++;
    }
    return '吞下 ' + eaten + ' 颗　·　10 格 / 秒';
  }
  const model = finish();
  return {
    scene,
    camera,
    input,
    update,
    frameRate: 10,
    get eaten() {
      return eaten;
    },
    render(r) {
      r.render(scene, camera);
    },
    dispose() {
      bump.dispose();
      model.dispose();
    },
  };
}
