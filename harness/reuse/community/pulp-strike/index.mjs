import { sheet, plate, tau, sin, cos, random, clamp, path, disk, text } from '../printroom/stage.mjs';
export function createStrike(T) {
  const g = sheet(),
    board = plate(T, g),
    scene = board.scene,
    camera = board.camera;
  const fist = new T.Group(),
    outline = new T.MeshBasicMaterial({ color: 0x150f25, side: T.BackSide });
  scene.add(fist);
  const resources = new Set([outline]);
  function block(x, y, z, w, h, d, c, angle = 0) {
    const r = Math.min(0.1, w * 0.25, h * 0.25, d * 0.25),
      s = new T.Shape(),
      a = w / 2 - r,
      b = h / 2 - r;
    s.moveTo(-a, -b);
    s.lineTo(a, -b);
    s.lineTo(a, b);
    s.lineTo(-a, b);
    s.closePath();
    const geo = new T.ExtrudeGeometry(s, {
      depth: d - 2 * r,
      bevelSize: r,
      bevelThickness: r,
      bevelSegments: 1,
    });
    geo.center();
    const material = new T.ShaderMaterial({
      uniforms: { base: { value: new T.Color(c) } },
      vertexShader: `
 varying vec3 n;
 void main(){n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `
 varying vec3 n;uniform vec3 base;
 void main(){
 float k=dot(normalize(n),normalize(vec3(-.6,.9,.55)));
 vec2 cell=mod(gl_FragCoord.xy,7.)-3.5;
 vec3 shade=k<.03?base*.23:k<.55?base*.71:k<.84?base:mix(base,vec3(1.),.25);
 if(length(cell)<(1.-k)*1.7)shade*=.2;
 gl_FragColor=vec4(shade,1.);
 #include <colorspace_fragment>
 }`,
    });
    const m = new T.Mesh(geo, material),
      edge = new T.Mesh(geo, outline);
    edge.scale.set(1 + 0.05 / w, 1 + 0.05 / h, 1 + 0.05 / d);
    m.add(edge);
    m.position.set(x, y, z);
    m.rotation.z = angle;
    fist.add(m);
    resources.add(geo);
    resources.add(material);
  }
  const red = 0xf32c2c,
    cream = 0xffe7ad,
    dark = 0x303152,
    blue = 0x4985e5;
  block(-1.9, 0, 0, 3.35, 1.18, 1.22, dark);
  for (let j = 0; j < 4; j++) block(-2.82 + j * 0.48, 0, 0, 0.37, 1.46, 1.47, blue, -0.13);
  block(-0.91, 0, 0, 0.41, 1.96, 1.73, cream);
  block(0.04, 0, 0, 1.68, 2.02, 1.62, red);
  for (let i = 0; i < 4; i++) {
    const y = (i - 1.5) * 0.539,
      x = 0.89 - 0.082 * (i - 1.6) ** 2;
    block(x, y, 0.13, 0.98, 0.521, 1.59, red);
    block(x + 0.485, y, 0.14, 0.15, 0.37, 1.26, cream);
    block(x - 0.17, y, 0.962, 0.32, 0.27, 0.086, dark);
  }
  block(0.13, -0.67, 1.04, 1.42, 0.66, 0.62, red, 0.28);
  block(0.72, -0.43, 1.05, 0.59, 0.62, 0.65, red, 0.5);
  for (let i = 0; i < 3; i++) block(-0.52, -0.16 + i * 0.22, 0.84, 0.38, 0.073, 0.06, cream, 0.26);
  let held = false,
    power = 0,
    elapsed = 9,
    x = 840,
    y = 340,
    hits = 0,
    impact = false;
  function input(type, u, v) {
    if (type === 'down') {
      held = true;
      impact = false;
      power = 0.12;
      elapsed = 9;
    }
    if (type === 'drag' || type === 'down') {
      x = u;
      y = v;
    }
    if (type === 'up' || type === 'action') {
      if (type === 'action') {
        x = 851;
        y = 341;
        power = 1;
      }
      elapsed = 0;
      impact = false;
      held = false;
    }
  }
  function update(dt, t) {
    elapsed += dt;
    if (held) power = clamp(power + dt * 0.91);
    const strike =
      elapsed < 0.16 ? (elapsed / 0.16) ** 3 : elapsed < 1.04 ? 1 : clamp(1 - (elapsed - 1.04) * 2.5);
    if (elapsed >= 0.16 && elapsed < 1.5 && !impact) {
      impact = true;
      if (Math.hypot(x - 851, y - 341) < 155 && power > 0.45) hits++;
    }
    const hit = impact && elapsed < 1.21 && Math.hypot(x - 851, y - 341) < 155 && power > 0.45;
    const r = random(31),
      black = '#190f2b';
    g.fillStyle = hit ? '#ffed48' : '#ffbb1a';
    g.fillRect(0, 0, 1200, 720);
    for (let j = 0; j < 720; j += 13)
      for (let i = 0; i < 1200; i += 13)
        disk(g, i + (j % 2) * 6, j, 1.4 + 3 * (0.5 + 0.5 * sin(i * 0.006 + j * 0.004)), '#ff5533');
    for (let i = 0; i < 132; i++) {
      const a = (i * tau) / 132,
        b = 132 + r() * 570;
      path(
        g,
        [
          [851 + cos(a) * b, 341 + sin(a) * b],
          [851 + 1400 * cos(a + 0.01), 341 + 1400 * sin(a + 0.01)],
          [851 + 1400 * cos(a + 0.016 + r() * 0.04), 341 + 1400 * sin(a + 0.016)],
        ],
        i % 3 ? black : '#faf6d7',
      );
    }
    if (!hit) {
      for (let i = 0; i < 6; i++) disk(g, 851, 341, 169 - i * 28, i % 2 ? '#fff1c2' : black);
      disk(g, 851, 341, 34, '#fb2844');
    } else {
      for (let i = 0; i < 38; i++) {
        const a = i * 2.4,
          b = 145 + (elapsed - 0.16) * r() * 530;
        const X = 851 + b * cos(a),
          Y = 341 + b * sin(a);
        path(
          g,
          [
            [X, Y],
            [X + 38 * cos(a), Y + 44 * sin(a)],
            [X - 21, Y + 7],
          ],
          i % 2 ? black : '#ec3134',
          black,
          3,
        );
      }
    }
    g.save();
    g.translate(hit ? 740 : 90, hit ? 152 : 187);
    g.rotate(-0.14);
    g.font = 'italic 1000 134px Impact, sans-serif';
    g.lineJoin = 'round';
    g.lineWidth = 26;
    g.strokeStyle = black;
    g.strokeText(hit ? 'K.O!' : 'POW!', 0, 0);
    g.fillStyle = hit ? '#ff3149' : '#fffcdf';
    g.fillText(hit ? 'K.O!' : 'POW!', 0, 0);
    g.restore();
    g.fillStyle = black;
    g.fillRect(54, 636, 332, 46);
    g.fillStyle = power > 0.45 ? '#58f6ed' : '#ff4b30';
    g.fillRect(63, 645, 314 * (held || strike ? power : 0.03), 28);
    text(g, 'CHARGE   /   ' + hits + ' KO', 64, 627, 'bold 22px monospace', black);
    if (held) {
      g.strokeStyle = black;
      g.lineWidth = 5;
      g.beginPath();
      g.arc(x, y, 25 + power * 18, 0, tau);
      g.stroke();
    }
    fist.position.set(
      -1.55 - Number(held) * power + strike * ((x - 600) / 120 + 0.49),
      -0.39 + strike * ((360 - y) / 120 + 0.39) + 0.045 * sin(t * 3),
      2.1,
    );
    fist.rotation.set(-0.37, 0.3 - strike * 0.62, 0.24 - strike * 0.19 + 0.035 * sin(t * 4));
    fist.scale.setScalar(1.22 + 0.14 * strike);
    return hit ? '命中 × ' + hits : held ? '蓄力 ' + Math.round(power * 100) + '%' : '连击记录 ' + hits;
  }
  return {
    ...board,
    input,
    update,
    get hits() {
      return hits;
    },
    dispose() {
      board.dispose();
      resources.forEach((m) => m.dispose());
    },
  };
}
