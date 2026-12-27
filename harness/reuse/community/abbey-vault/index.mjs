import { sculpt } from '../atelier/sculpt.mjs';
import { sheet, pi, tau, sin, cos, random, clamp, hypot, path, disk, text } from '../printroom/stage.mjs';
// Pointed lancets and diagonal ribs share a spring line. Each bay spans four metres.
export function createAbbey(T, { bays = 6 } = {}) {
  const { root, group, mesh, mat, ball, box, cyl, rod, tube, ring, finish } = sculpt(T);
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(66, 5 / 3, 0.1, 85),
    r = random(582);
  scene.background = new T.Color(0x1c234a);
  scene.fog = new T.FogExp2(0x43345c, 0.028);
  scene.add(root, new T.HemisphereLight(0xacc2fe, 0xe19f8c, 1.6));
  const light = new T.DirectionalLight(0xffcc93, 1.82);
  light.position.set(-3, 7, -6);
  scene.add(light);
  const stone = mat(0x66576d),
    trim = mat(0xad876d),
    mid = mat(0x453652),
    bronze = mat(0x985929),
    navy = mat(0x181930);
  const glow = (c) => new T.MeshBasicMaterial({ color: c, side: T.DoubleSide, fog: false });
  const fire = glow(0xffce6b),
    sky = glow(0x76c9fb),
    rose = glow(0xf37888);
  const end = -bays * 4,
    roof = group(root, 0, 5.5, 0);
  function arch(parent, a, b, height, w, c) {
    const points = [];
    for (let j = 0; j <= 16; j++) {
      const u = j / 16,
        side = u > 0.5 ? 1 : -1,
        k = Math.abs(2 * u - 1);
      const f = 0.5 + side * 0.5 * (1 - (1 - k) ** 1.78);
      points.push([a[0] + (b[0] - a[0]) * f, a[1] + height * (1 - k), a[2] + (b[2] - a[2]) * f]);
    }
    tube(parent, c, points, w);
  }
  for (let j = 0; j <= bays; j++) {
    const z = -4 * j;
    for (const s of [-1, 1]) {
      const x = s * 3.92;
      cyl(root, stone, x, 2.74, z, 0.44, 5.48, 0.56, 12);
      for (let k = 0; k < 7; k++)
        cyl(
          root,
          k % 3 ? mid : trim,
          x + 0.455 * sin((k * tau) / 7),
          2.71,
          z + 0.455 * cos((k * tau) / 7),
          0.115,
          5.42,
          0.14,
          8,
        );
      for (const [y, w, h, c] of [
        [0.2, 0.91, 0.4, mid],
        [0.52, 0.746, 0.25, trim],
        [0.75, 0.642, 0.19, stone],
        [4.94, 0.62, 0.13, trim],
        [5.23, 0.71, 0.38, stone],
        [5.46, 0.82, 0.12, trim],
      ])
        cyl(root, c, x, y, z, w, h, w, 8);
      if (j === bays) continue;
      const next = z - 4;
      arch(roof, [x, 0, z], [x, 0, next], 2.84, 0.21, trim);
      arch(roof, [x, 0, z], [-x, 0, next], 5.45, 0.144, trim);
      box(root, navy, x + s * 1.4, 5.6, z - 2, 0.15, 11.2, 4, 0);
      for (let k = 0; k < 3; k++) {
        const Z = z - 1.05 - 0.95 * k;
        const slit = group(root, s * 5.16, 0, Z);
        slit.rotation.y = (-s * pi) / 2;
        box(slit, k === 1 ? rose : sky, 0, 3.57, 0, 0.73, 5.66, 0.06, 0);
        arch(slit, [-0.43, 6.39, 0], [0.43, 6.39, 0], 1.16, 0.065, trim);
        for (let m = 0; m < 8; m++) {
          const y = 1.06 + m * 0.69;
          box(slit, mid, 0, y, 0.06, 0.75, 0.052, 0.058, 0);
          box(slit, m % 2 ? fire : rose, 0, y + 0.3, 0.059, 0.29, 0.29, 0.038, 0).rotation.z = pi / 4;
        }
      }
      for (let k = 0; k < 3; k++) {
        const x = s * (2.73 + 0.21 * k),
          h = 0.47 + 0.18 * sin(k + j);
        cyl(root, bronze, x, h * 0.5, z, 0.074, h);
        ball(root, fire, x, h + 0.088, z, 0.061, 0.166, 0.061, 10);
      }
    }
    arch(roof, [-3.92, 0, z], [3.92, 0, z], 5.45, 0.205, stone);
    arch(roof, [-3.65, 0, z], [3.65, 0, z], 5.19, 0.052, fire);
    if (j < bays) {
      ball(roof, bronze, 0, 5.39, z - 2, 0.33, 0.19, 0.33, 12);
      rod(roof, trim, [0, 5.43, z], [0, 5.43, z - 4], 0.09);
    }
  }
  box(root, mid, 0, -0.145, end / 2, 12, 0.27, -end + 12, 0);
  for (let i = 0; i < 2 * bays + 4; i++) {
    const z = 4 - 2 * i;
    box(root, 0x922636, 0, 0.006, z, 2.53, 0.024, 1.99, 0);
    for (const s of [-1, 1]) {
      box(root, trim, s * 1.09, 0.024, z, 0.063, 0.014, 2, 0);
      box(root, 0xd28c51, s * 1.13, 0.036, z, 0.186, 0.017, 0.186, 0).rotation.y = pi / 4;
      box(root, i % 2 ? mid : stone, s * 2.2, 0.004, z, 1.8, 0.019, 1.96, 0);
    }
  }
  const wall = group(root, 0, 0, end - 0.53);
  box(wall, navy, 0, 5.54, -0.38, 12, 11.4, 0.32, 0);
  const window = group(wall, 0, 5.85, 0);
  for (let i = 0; i < 16; i++) {
    const a = (tau * i) / 16;
    const p = group(window);
    p.rotation.z = a;
    ball(p, i % 2 ? sky : rose, 0, 1.76, 0, 0.289, 0.984, 0.076);
    ball(p, i % 2 ? rose : fire, 0, 2.32, 0.061, 0.106, 0.25, 0.082, 12);
    rod(p, bronze, [0, 0, 0.16], [0, 2.87, 0.16], 0.026);
    ring(p, trim, 0, 1.63, 0.16, 0.82, 0.035, true);
  }
  for (const rad of [0.68, 0.89, 2.85, 3.02]) ring(window, fire, 0, 0, 0.125, rad, 0.045, true);
  ball(window, fire, 0, 0, 0.19, 0.54, 0.54, 0.13);
  for (let k = 0; k < 4; k++)
    box(wall, stone, 0, 0.11 + k * 0.22, 2.6 - 0.45 * k, 5 - k * 0.29, 0.22, 4 - k * 0.36, 0);
  for (let j = 0; j < 2; j++) {
    const lamp = new T.PointLight(0xff8446, 21, 8);
    lamp.position.set(0, 3, -5 - j * 10);
    scene.add(lamp);
  }
  const dust = new T.BufferGeometry();
  dust.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      Array.from({ length: 720 }, () => [(r() - 0.5) * 8, r() * 8, -r() * 24]).flat(),
      3,
    ),
  );
  const motes = new T.Points(dust, new T.PointsMaterial({ size: 0.039, color: 0xffdd98 }));
  scene.add(motes);
  let bay = 0,
    aim = 0,
    height = 1,
    progress = 0;
  function input(type, x, y) {
    if (type === 'action') bay = (bay + 1) % Math.max(1, bays - 1);
    if (['down', 'drag'].includes(type)) {
      aim = (x / 1200 - 0.5) * 7.8;
      height = clamp(1.5 - y / 720, 0.44, 1.42);
    }
  }
  function update(dt, t) {
    progress += (bay - progress) * (1 - Math.exp(-dt * 4));
    roof.scale.y += (height - roof.scale.y) * (1 - Math.exp(-dt * 6));
    camera.position.set(0.28 * sin(t * 0.39), 2.28, 2 - progress * 4);
    camera.lookAt(aim, 4.48, camera.position.z - 10);
    window.rotation.z = t * 0.022;
    motes.position.y = 0.21 * sin(t);
    return (
      '中殿 ' + (bay + 1) + ' / ' + (bays - 1) + '　·　拱顶 ' + (5.5 + 5.45 * roof.scale.y).toFixed(1) + ' m'
    );
  }
  const model = finish();
  return {
    scene,
    camera,
    input,
    update,
    get bay() {
      return bay;
    },
    render(renderer) {
      renderer.render(scene, camera);
    },
    dispose() {
      model.dispose();
      dust.dispose();
      motes.material.dispose();
    },
  };
}
