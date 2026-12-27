// Polar station crew. Each joint gets a single coloured mesh, including the stitching
// and hardware. Local -Z is forward, so a trailing camera sees the emergency beacon.
export function makeCharacter(T, { coat = 0xff6924, helmet = 0xdce4df, accent = 0x7bfff7 } = {}) {
  const navy = 0x213140, rubber = 0x111a24, steel = 0x61707a, tape = 0xffca75;
  const trim = new T.Color(coat).lerp(new T.Color(0x8d1c18), .55);
  const root = new T.Group();
  function pivot(parent, x, y, z) {
    const node = new T.Group();
    node.position.set(x, y, z);
    parent.add(node);
    return node;
  }
  const hips = pivot(root, 0, .724, 0);
  const torso = pivot(hips, 0, .04, 0);
  const head = pivot(torso, 0, .599, -.033);
  head.scale.set(.89, .91, .92);
  const alloy = 0xaeccd5;
  const shellPaint = new T.MeshPhongMaterial({ vertexColors: true, specular: 0x899cab, shininess: 45 });
  const suit = new T.MeshPhongMaterial({ vertexColors: true, specular: 0x415668, shininess: 18, map: weave(T) });
  const lit = new T.MeshBasicMaterial({ vertexColors: true });
  const power = (x, e) => Math.abs(x) < 1e-8 ? 0 : Math.sign(x) * Math.pow(Math.abs(x), e);

  // Superellipsoids give both puffed fabric and hard moulded corners. Analytic
  // normals keep the low resolution bevels smooth at game scale.
  function batch(parent, material = suit) {
    const positions = [], colors = [], normals = [], indices = [], uv = [];
    const normal = new T.Vector3();
    function pod(color, x, y, z, w, h, d, e = .58, slices = 12, rows = 6, taper = 0) {
      const base = positions.length / 3;
      const paint = new T.Color(color);
      for (let i = 0; i <= rows; ++i) {
        const phi = Math.PI * (i / rows - .5);
        const a = Math.cos(phi), b = Math.sin(phi);
        for (let j = 0; j < slices; ++j) {
          const angle = j * Math.PI * 2 / slices;
          const u = a * Math.sin(angle), v = a * Math.cos(angle);
          const cloth = color === coat || color === trim;
          const fold = cloth ? .028 * Math.sin(15 * b + u * 3) + .018 * Math.sin(8 * b - v * 7) : 0;
          const width = 1 + taper * b + fold;
          const px = x + w * power(u, e) * width, py = y + h * power(b, e), pz = z + d * power(v, e) * width;
          positions.push(px, py, pz);
          uv.push(4 * (px + .59 * pz), 4 * (py + .41 * pz));
          normal.set(power(u, 2 - e) / w, power(b, 2 - e) / h, power(v, 2 - e) / d).normalize();
          normals.push(normal.x, normal.y, normal.z);
          const edge = Math.abs(normal.y);
          const wear = cloth ? .91 + .09 * Math.sin(984 * px + 146 * py) + 2 * fold : 1;
          const shade = material === lit ? 1 : (.92 + .13 * b) * wear;
          const bevel = !cloth && material !== lit && edge > .27 && edge < .91 ? .085 * Math.max(0, normal.y - normal.x) : 0;
          colors.push(paint.r * shade + bevel, paint.g * shade + bevel, paint.b * shade + bevel);
          const k = base + i * slices + j;
          const l = base + i * slices + (j + 1) % slices;
          if (i && i < rows) indices.push(k, l, k + slices);
          if (i < rows - 1) indices.push(l, l + slices, k + slices);
        }
      }
    }
    function finish() {
      const geometry = new T.BufferGeometry();
      for (const [key, values] of [['position', positions], ['normal', normals], ['color', colors]]) {
        geometry.setAttribute(key, new T.Float32BufferAttribute(values, 3));
      }
      geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      geometry.setIndex(indices);
      const part = new T.Mesh(geometry, material);
      parent.add(part);
      return part;
    }
    return { pod, finish };
  }
  // Reinforced pressure helmet. The metal rim overlaps the glass all the way
  // around its aperture, so no thin gap appears as the camera comes around.
  const shell = batch(head, shellPaint);
  shell.pod(rubber, 0, -.035, 0, .146, .13, .158, .88, 24, 12);
  shell.pod(helmet, 0, .006, .012, .149, .155, .165, .82, 24, 16);
  shell.pod(steel, 0, .012, -.067, .15, .131, .142, .8, 24, 12);
  shell.pod(rubber, 0, .012, -.079, .149, .127, .142, .79, 28, 12);
  shell.pod(helmet, 0, -.109, -.099, .13, .034, .074, .72, 20, 8);
  shell.pod(navy, 0, -.114, -.166, .067, .021, .017, .39);
  shell.pod(steel, 0, -.049, .158, .092, .053, .021, .5);
  shell.pod(rubber, 0, -.043, .174, .076, .034, .013, .37);
  shell.pod(navy, 0, .142, -.041, .052, .022, .08, .48);
  shell.pod(steel, 0, .146, -.086, .043, .017, .049, .37);
  const runningLights = batch(head, lit);
  runningLights.pod(accent, 0, -.043, .187, .053, .006, .003, .32);
  runningLights.pod(0xcfffff, 0, .147, -.135, .034, .005, .002, .27);
  for (let k = -2; k <= 2; k++) shell.pod(alloy, k * .021, -.114, -.184, .004, .012, .002, .35, 8, 4);
  for (const side of [-1, 1]) {
    shell.pod(navy, side * .145, .005, .001, .025, .075, .074, .63);
    shell.pod(steel, side * .16, .005, .001, .02, .069, .065, .65);
    shell.pod(coat, side * .176, .005, .001, .009, .059, .053, .68);
    shell.pod(rubber, side * .183, .005, .001, .009, .043, .041, .96);
    shell.pod(steel, side * .191, .005, .001, .006, .03, .028, 1);
    shell.pod(navy, side * .132, -.062, -.057, .019, .045, .026, .48);
    shell.pod(coat, side * .109, .022, .113, .015, .071, .017, .61);
    shell.pod(steel, side * .103, -.022, .135, .018, .017, .02);
    runningLights.pod(accent, side * .196, .01, 0, .002, .004, .018, .34);
  }
  shell.finish();
  runningLights.finish();
  const visor = batch(head, new T.MeshPhongMaterial({
    color: 0x17283c, specular: 0xdcefff, shininess: 100, envMap: nightReflection(T),
    combine: T.MixOperation, reflectivity: .92,
  }));
  visor.pod(navy, 0, .013, -.094, .142, .113, .139, .78, 36, 20);
  visor.finish();

  const jacket = batch(torso);
  jacket.pod(navy, 0, -.033, 0, .159, .091, .113, .73);
  jacket.pod(trim, 0, .167, 0, .145, .176, .109, .58, 20, 16, .11);
  jacket.pod(coat, 0, .291, 0, .182, .134, .126, .68, 24, 16, .09);
  jacket.pod(steel, 0, .397, -.012, .157, .049, .134, .8);
  jacket.pod(rubber, 0, .439, -.018, .139, .055, .133, .82);
  jacket.pod(alloy, 0, .454, -.02, .146, .008, .139, .82);
  jacket.pod(navy, 0, .04, 0, .162, .034, .119, .43);
  jacket.pod(alloy, 0, .04, -.117, .041, .027, .009, .37);
  jacket.pod(navy, 0, .04, -.126, .03, .018, .004, .34);
  jacket.pod(rubber, 0, .223, -.112, .009, .152, .016);
  const beacon = batch(torso, lit);
  for (const side of [-1, 1]) {
    // Sewn webbing and double rows of visible fasteners on each side of the vest.
    jacket.pod(navy, side * .114, .251, -.013, .031, .163, .121, .4);
    jacket.pod(steel, side * .114, .272, -.134, .025, .035, .005, .34);
    jacket.pod(rubber, side * .114, .272, -.139, .018, .022, .004, .34);
    jacket.pod(tape, side * .114, .343, -.131, .019, .01, .005, .34);
    jacket.pod(rubber, side * .141, .028, -.067, .039, .061, .042, .4);
    jacket.pod(steel, side * .141, .06, -.102, .031, .013, .01, .4);
    jacket.pod(steel, side * .125, .251, .172, .04, .156, .053);
    jacket.pod(coat, side * .126, .254, .187, .041, .122, .049);
    for (let k = 0; k < 4; k++) {
      jacket.pod(navy, side * .053, .098 + k * .022, -.108, .039, .006, .007, .39, 8, 4);
      jacket.pod(alloy, side * .136, .12 + k * .027, -.132, .002, .007, .002, .35, 8, 4);
    }
  }
  // Chest controls, radio receiver and the rear life support cartridge.
  jacket.pod(rubber, 0, .279, -.132, .089, .066, .024, .32);
  jacket.pod(steel, 0, .279, -.15, .083, .059, .015, .4);
  jacket.pod(navy, 0, .282, -.165, .076, .05, .004, .33);
  beacon.pod(accent, -.018, .3, -.17, .047, .005, .003, .37);
  for (let i = 0; i < 3; i++) {
    beacon.pod(i === 2 ? tape : accent, .018 * i - .054, .255, -.17, .005, .005, .003, .37);
  }
  jacket.pod(coat, .052, .278, -.17, .014, .024, .006, .35);
  jacket.pod(rubber, 0, .239, .157, .146, .194, .072, .45);
  jacket.pod(helmet, 0, .24, .213, .115, .166, .045, .32);
  jacket.pod(navy, 0, .272, .254, .101, .112, .012, .35);
  jacket.pod(coat, 0, .111, .255, .095, .019, .01, .45);
  jacket.pod(navy, -.14, .436, .163, .008, .118, .009);
  jacket.pod(steel, -.14, .433, .163, .013, .03, .015);
  for (let i = 0; i < 5; ++i) jacket.pod(steel, 0, .182 + .018 * i, .266, .074, .005, .005, .3, 8, 4);
  beacon.pod(accent, 0, .347, .267, .076, .009, .003, .38);
  beacon.pod(tape, 0, .294, .267, .027, .007, .004, .35);
  beacon.pod(tape, 0, .294, .267, .007, .026, .004, .35);
  jacket.finish();
  beacon.finish();

  const limbs = [-1, 1].map(side => {
    const leg = pivot(hips, side * .092, 0, side * .032);
    leg.rotation.z = side * .055;
    leg.rotation.y = -side * .13;
    const pants = batch(leg);
    pants.pod(trim, 0, -.156, 0, .086, .198, .097, .69, 16, 16, .11);
    pants.pod(coat, 0, -.151, 0, .087, .131, .098, .62, 16, 14, .08);
    pants.pod(navy, 0, -.255, 0, .083, .021, .092, .59);
    pants.pod(tape, 0, -.254, 0, .084, .01, .093, .59);
    pants.pod(navy, side * .078, -.15, -.012, .025, .075, .061, .38);
    pants.pod(steel, side * .098, -.102, -.012, .011, .018, .05, .37);
    pants.pod(navy, 0, -.329, 0, .077, .083, .083, .82);
    pants.finish();
    const knee = pivot(leg, 0, -.333, 0);
    const shin = batch(knee);
    shin.pod(trim, 0, -.129, 0, .069, .142, .077, .68, 16, 12, .14);
    shin.pod(rubber, 0, -.008, -.068, .068, .081, .042, .56);
    shin.pod(steel, 0, -.014, -.096, .052, .057, .022, .52);
    shin.pod(navy, 0, -.216, 0, .071, .102, .082);
    shin.pod(steel, 0, -.172, 0, .075, .018, .088);
    shin.pod(steel, 0, -.259, 0, .073, .013, .082);
    shin.pod(navy, 0, -.309, -.032, .079, .063, .134, .53);
    shin.pod(rubber, 0, -.369, -.032, .082, .022, .139, .39);
    shin.pod(steel, 0, -.322, -.149, .068, .026, .026, .53);
    shin.pod(coat, 0, -.32, .098, .042, .012, .006, .4);
    shin.finish();

    const arm = pivot(torso, side * .203, .355, .001);
    const sleeve = batch(arm);
    sleeve.pod(coat, 0, -.098, 0, .076, .166, .087, .76, 16, 16, .12);
    sleeve.pod(navy, side * .007, -.008, 0, .081, .076, .099, .69);
    sleeve.pod(helmet, side * .012, .012, 0, .085, .067, .104, .7);
    sleeve.pod(navy, 0, -.104, 0, .082, .026, .094, .62);
    sleeve.pod(tape, 0, -.104, 0, .084, .012, .096, .62);
    sleeve.pod(coat, side * .094, .011, 0, .009, .036, .049, .43);
    sleeve.pod(helmet, side * .103, .011, 0, .003, .022, .007, .36);
    sleeve.pod(helmet, side * .103, .011, 0, .003, .007, .022, .36);
    sleeve.pod(navy, 0, -.224, 0, .067, .075, .071, .88);
    sleeve.finish();
    const elbow = pivot(arm, 0, -.232, 0);
    const forearm = batch(elbow);
    forearm.pod(coat, 0, -.108, 0, .064, .115, .076, .65, 16, 14, .15);
    forearm.pod(steel, 0, -.039, 0, .071, .017, .081);
    forearm.pod(navy, 0, -.194, 0, .061, .035, .068);
    forearm.pod(alloy, 0, -.209, 0, .062, .009, .069);
    forearm.pod(navy, 0, -.265, 0, .052, .062, .063);
    forearm.pod(steel, -side * .042, -.262, -.048, .022, .033, .021);
    for (let i = 0; i < 4; ++i) forearm.pod(rubber, -.003 * side, -.319, i * .026 - .037,
      .043, .029 - .002 * i, .014, .55, 8, 4);
    forearm.finish();
    arm.rotation.z = side * .088;
    return { leg, knee, arm, elbow, side };
  });
  // Vertex alpha fades the contact shadow at its edge without a texture.
  const disk = new T.CircleGeometry(.38, 28);
  const alpha = [];
  for (let i = 0; i < disk.attributes.position.count; ++i) alpha.push(1, 1, 1, i ? 0 : .66);
  disk.setAttribute('color', new T.Float32BufferAttribute(alpha, 4));
  const shadow = new T.Mesh(disk,
    new T.MeshBasicMaterial({ color: 0x241f36, transparent: true, vertexColors: true, depthWrite: false }));
  shadow.rotation.order = 'YXZ';
  shadow.position.y = .024;
  root.add(shadow);
  function draw({ x, y, z, heading }, { state, age }, { time, dt, snap = false, inclination = 0 }) {
    root.position.set(x, y, z);
    const blend = snap ? 1 : 1 - Math.exp(-20 * dt);
    const delta = -heading - root.rotation.y;
    root.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * blend;
    shadow.rotation.set(-Math.PI / 2 + inclination, -root.rotation.y, 0);
    const gait = state === 'walk' ? Math.sin(time * 17) : 0;
    const emphasis = snap ? 1 : Math.max(0, 1 - age / 500);
    const lean = { work: -.22, react: .18, fail: -.55, celebrate: .15 }[state] ?? 0;
    // Lower the hips as the stance leg extends, keeping its heel near the deck.
    hips.position.y = .724 - .052 * gait * gait;
    torso.position.y = .04 + Math.sin(time * 3) * .009;
    torso.rotation.x = T.MathUtils.lerp(torso.rotation.x, -.12 * Math.abs(gait) + lean * emphasis, blend);
    torso.rotation.y = gait * .087;
    head.rotation.y = T.MathUtils.lerp(head.rotation.y, state === 'react' ? .27 * emphasis : -.07 * gait, blend);
    for (const { leg, knee, arm, elbow, side } of limbs) {
      const reach = state === 'work' ? (side > 0 ? 1.42 : .62) : state === 'celebrate' ? 2.45 : state === 'react' ? .4 : 0;
      knee.rotation.x = T.MathUtils.lerp(knee.rotation.x, -.052 - Math.max(0, -gait * side) * .44, blend);
      elbow.rotation.x = T.MathUtils.lerp(elbow.rotation.x, .29 + side * .086 + .16 * Math.abs(gait) + (state === 'work' ? .28 * emphasis : 0), blend);
      arm.rotation.x = T.MathUtils.lerp(arm.rotation.x, -.085 - .47 * gait * side + reach * emphasis, blend);
      leg.rotation.x = T.MathUtils.lerp(leg.rotation.x, .05 + .43 * gait * side, blend);
    }
  }
  return { root, height: 1.51, draw };
}

// Seeded fabric grain and the narrow bright threads of a double stitch.
function weave(T) {
  const n = 128;
  const data = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const x = i % n, y = Math.floor(i / n);
    const grain = Math.sin(x * 97 + Math.cos(y) * 373 + x * y * 23);
    const line = x % 64;
    const k = (line === 3 || line === 6) && y % 5 < 4 ? 255 :
      line === 4 ? 120 : 220 + grain * 24 + 10 * Math.sin((x + y) * 2.1);
    data.set([k, k, k, 255], i * 4);
  }
  const texture = new T.DataTexture(data, n, n);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = texture.needsUpdate = true;
  return texture;
}

// The flooded deck mirrors a few station windows and blue overhead lamps.
// A cubemap makes the highlights travel across the glass as the head turns.
function nightReflection(T) {
  const n = 64;
  const faces = Array.from({ length: 6 }, (_, face) => {
    const pixels = new Uint8Array(n * n * 4);
    for (let i = 0; i < n * n; ++i) {
      const x = i % n, y = Math.floor(i / n);
      const h = face === 2 ? 0 : face === 3 ? n : y;
      const band = Math.exp(-(((h - 26) / 7) ** 2));
      const index = (x + face * 7) % 22;
      const strip = h > 17 && h < 21 && index < 16;
      const amber = h >= 29 && h < 34 && index < 4;
      const windows = index < 6 && h >= 25 && h < 28;
      const value = strip ? [208, 254, 255] : amber ? [255, 143, 54] : windows ? [83, 202, 252]
        : [5 + 39 * band, 13 + 76 * band, 26 + 106 * band];
      pixels.set([...value, 255], i * 4);
    }
    return new T.DataTexture(pixels, n, n);
  });
  const cube = new T.CubeTexture(faces);
  cube.colorSpace = T.SRGBColorSpace;
  cube.needsUpdate = true;
  return cube;
}
