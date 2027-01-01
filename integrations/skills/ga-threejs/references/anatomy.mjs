// Procedural locomotion-driven silhouettes. All dimensions are local units;
// root is the ground anchor, facing +Z. No assets or shared kit resources owned.
export function anatomy(T, kit, opts = {}) {
  if (!kit?.scene?.isObject3D) throw new TypeError('anatomy requires kit.scene');
  const build = opts.build ?? 'runner', at = opts.at ?? [0, -1.64, 0], size = opts.size ?? 1;
  if (!['runner', 'glider', 'crawler'].includes(build)) throw new TypeError('Unknown anatomy build');
  if (!Array.isArray(at) || at.length !== 3 || !at.every(Number.isFinite) || !Number.isFinite(size) || size <= 0)
    throw new TypeError('Use finite at:[x,y,z] and positive size');
  const p = { length: 1, width: 1, leg: 1, head: 1, span: 1, ...opts.proportions };
  if (Object.values(p).some(n => !Number.isFinite(n) || n < .6 || n > 1.6)) throw new TypeError('Proportions must be in [0.6,1.6]');
  for (const c of [opts.coat, opts.trim, opts.accent]) if (c !== undefined &&
    !(Number.isInteger(c) && c >= 0 && c <= 0xffffff) && !(typeof c === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(c)))
    throw new TypeError('Colors must be RGB hex numbers or #RGB/#RRGGBB');
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const geometries = new Set(), materials = new Set(), eyes = [], lids = [], limbs = [], fins = [];
  const root = new T.Group(); root.name = opts.name ?? build; root.position.set(...at); root.scale.setScalar(size);
  const body = new T.Group(); root.add(body);
  let disposed = false, age = 10, side = 1;
  function mat(color, roughness = .48, metalness = 0) {
    const m = new T.MeshStandardMaterial({ color, roughness, metalness }); materials.add(m); return m;
  }
  const coat = mat(opts.coat ?? (build === 'runner' ? 0xd48b4e : build === 'glider' ? 0x436f89 : 0xb95c49));
  const trim = mat(opts.trim ?? 0xffe4b4, .65), accent = mat(opts.accent ?? 0x347f78, .36);
  const shade = mat(new T.Color(coat.color).multiplyScalar(.58), .55), dark = mat(0x202c35, .24);
  const white = mat(0xfff9e5, .34), glint = mat(0xffffff, .15), blush = mat(0xe78c78, .66);
  const membrane = mat(new T.Color(coat.color).lerp(trim.color, .28), .72); membrane.side = T.DoubleSide;
  function mesh(parent, geometry, material, pos = [0, 0, 0], scale) {
    geometries.add(geometry); const m = new T.Mesh(geometry, material); m.position.set(...pos);
    if (scale) m.scale.set(...scale); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  }
  const sphere = new T.SphereGeometry(.5, 24, 16);
  function oval(parent, material, pos, scale) { return mesh(parent, sphere, material, pos, scale); }
  function group(parent, pos, name) { const g = new T.Group(); g.position.set(...pos); g.name = name ?? ''; parent.add(g); return g; }
  function tube(parent, material, points, radius) {
    return mesh(parent, new T.TubeGeometry(new T.CatmullRomCurve3(points.map(a => V(...a))), 24, radius, 8, false), material);
  }
  function rod(parent, material, a, b, radius) {
    const delta = V(...b).sub(V(...a));
    const m = mesh(parent, new T.CylinderGeometry(radius * .76, radius, delta.length(), 12), material);
    m.position.copy(V(...a).lerp(V(...b), .5)); m.quaternion.setFromUnitVectors(V(0, 1, 0), delta.normalize()); return m;
  }
  // A continuous cross-section loft, unlike an arrangement of body ellipsoids.
  // Ring entries: [z, centreY, halfWidth, halfHeight]. End rings close to points.
  function loft(parent, material, rings) {
    const vertices = [], indices = [], segments = 32;
    const smooth = [];
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < 5; j++) {
      const u = j / 5, a = rings[Math.max(0, i - 1)], b = rings[i], c = rings[i + 1], d = rings[Math.min(rings.length - 1, i + 2)];
      smooth.push(b.map((v, axis) => {
        const n = .5 * ((2 * v) + (-a[axis] + c[axis]) * u + (2 * a[axis] - 5 * v + 4 * c[axis] - d[axis]) * u * u + (-a[axis] + 3 * v - 3 * c[axis] + d[axis]) * u * u * u);
        return axis > 1 ? Math.max(0, n) : n;
      }));
    }
    smooth.push(rings.at(-1));
    for (const [z, y, w, h] of smooth) for (let j = 0; j <= segments; j++) {
      const a = j / segments * Math.PI * 2; vertices.push(Math.cos(a) * w, y + Math.sin(a) * h, z);
    }
    for (let i = 0; i < smooth.length - 1; i++) for (let j = 0; j < segments; j++) {
      const a = i * (segments + 1) + j, b = a + segments + 1; indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    g.setIndex(indices); g.computeVertexNormals();
    const normals = g.getAttribute('normal');
    for (let i = 0; i < smooth.length; i++) {
      const first = i * (segments + 1), last = first + segments;
      const n = V().fromBufferAttribute(normals, first).add(V().fromBufferAttribute(normals, last)).normalize();
      normals.setXYZ(first, n.x, n.y, n.z); normals.setXYZ(last, n.x, n.y, n.z);
    }
    return mesh(parent, g, material);
  }
  const level = Math.max(build === 'runner' ? .78 : build === 'glider' ? .55 : .5,
    (build === 'runner' ? 1.25 : build === 'glider' ? .83 : .55) * p.leg);
  body.position.y = level;
  let head;
  if (build === 'runner') {
    loft(body, coat, [[-1.35, .12, 0, 0], [-1.12, .18, .31, .35], [-.7, .15, .45, .5],
      [0, .13, .37, .43], [.55, .24, .38, .52], [.88, .39, .26, .44], [1.03, .45, 0, 0]]
      .map(([z, y, w, h]) => [z * p.length, y, w * p.width, h]));
    loft(body, trim, [[-.95, -.12, 0, 0], [-.5, -.1, .31 * p.width, .31], [.4, -.02, .3 * p.width, .34], [.82, .12, 0, 0]].map(([z,y,w,h]) => [z*p.length,y,w,h]));
    head = group(body, [0, .7, .84 * p.length], 'head');
    loft(head, coat, [[-.38, .05, 0, 0], [-.2, .15, .34, .39], [.15, .1, .36, .35], [.55, -.05, .26, .23], [.75, -.07, 0, 0]]);
    oval(head, trim, [0, -.08, .49], [.49, .32, .56]); oval(head, dark, [0, .01, .73], [.27, .15, .14]);
    for (const s of [-1, 1]) {
      const ear = group(head, [s * .25, .39, -.06]); ear.rotation.z = -s * .25;
      loft(ear, coat, [[-.15, .05, 0, 0], [-.07, .29, .16, .39], [.04, .27, .12, .33], [.09, .04, 0, 0]]);
      oval(ear, blush, [0, .31, .09], [.15, .49, .045]); fins.push({ node: ear, rest: ear.rotation.z, sign: s, kind: 'ear' });
    }
    const tail = group(body, [0, .24, -1.1 * p.length], 'tail');
    loft(tail, coat, [[-.98, .55, 0, 0], [-.74, .45, .1, .13], [-.4, .2, .17, .19], [0, 0, .18, .18], [.1, 0, 0, 0]]);
    oval(tail, trim, [0, .49, -.82], [.2, .23, .32]); fins.push({ node: tail, rest: 0, sign: 1, kind: 'tail' });
    // Haunch/front socket positions follow torso proportions; four digitigrade legs.
    for (const z of [-.83, .58]) for (const s of [-1, 1]) addLeg(s, z * p.length, s * .31 * p.width, s * .48 * p.width, z < 0 ? -.3 : .32, .13, 'runner');
  } else if (build === 'glider') {
    loft(body, coat, [[-1.2, .03, 0, 0], [-.85, .08, .19, .22], [-.25, .13, .38 * p.width, .35], [.4, .22, .43 * p.width, .43], [.8, .27, 0, 0]].map(([z,y,w,h]) => [z*p.length,y,w,h]));
    loft(body, trim, [[-.7, -.06, 0, 0], [-.2, -.03, .28 * p.width, .26], [.46, .07, .32 * p.width, .29], [.65, .1, 0, 0]].map(([z,y,w,h]) => [z*p.length,y,w,h]));
    head = group(body, [0, .41, .66 * p.length], 'head');
    oval(head, coat, [0, .02, 0], [.85, .67, .74]);
    loft(head, accent, [[.18, -.08, 0, 0], [.32, -.06, .23, .12], [.63, -.11, .13, .08], [.78, -.13, 0, 0]]);
    for (const s of [-1, 1]) {
      const wing = group(body, [s * .3 * p.width, .2, .12], `${s < 0 ? 'left' : 'right'}-wing`);
      // Three load-bearing fingers define a scalloped aerodynamic membrane.
      const boundary = [[0, 0, .28], [.65, .28, .18], [1.45, .4, -.08], [2.25, .22, -.66],
        [1.62, .07, -.63], [1.36, -.02, -1.08], [1.04, .04, -.82], [.62, -.07, -1.24], [.3, -.04, -.72], [0, -.08, -.7]];
      const pts = boundary.map(([x, y, z]) => [s * x * p.span, y, z * p.length * 1.4]);
      const positions = [s * .65 * p.span, .13, -.38 * p.length, ...pts.flat()], indices = [];
      for (let i = 0; i < pts.length; i++) indices.push(0, i + 1, (i + 1) % pts.length + 1);
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3)); geo.setIndex(indices); geo.computeVertexNormals(); mesh(wing, geo, membrane);
      const elbow = pts[1], wrist = pts[2]; rod(wing, coat, [0, 0, .28], elbow, .12); rod(wing, coat, elbow, wrist, .09);
      oval(wing, accent, wrist, [.19, .19, .19]);
      for (const index of [3, 5, 7]) tube(wing, accent, [wrist, [s * (index === 3 ? 1.85 : index === 5 ? 1.38 : .94) * p.span, .13, -.5 * p.length], pts[index]], .035);
      tube(wing, shade, [...pts, pts[0]], .021); fins.push({ node: wing, rest: 0, sign: s, kind: 'wing' });
      addLeg(s, -.35 * p.length, s * .22 * p.width, s * .43 * p.width, .05, .085, 'glider');
    }
    for (const s of [-1, 0, 1]) {
      const feather = group(body, [s * .12, .08, -.89], 'tail-vane'); feather.rotation.y = s * .2;
      loft(feather, s ? accent : coat, [[-.85, -.04, 0, 0], [-.62, -.01, .19, .035], [-.2, .02, .15, .055], [.06, 0, 0, 0]]);
      fins.push({ node: feather, rest: 0, sign: s || 1, kind: 'tail' });
    }
  } else {
    // Interlocking plates progressively taper the abdomen, separated by dark joints.
    for (let i = 0; i < 5; i++) {
      const z = (.65 - i * .43) * p.length, w = (.62 - i * .065) * p.width;
      const segment = group(body, [0, -.035 * i, z], `carapace-${i}`);
      loft(segment, i % 2 ? shade : coat, [[-.29 * p.length, 0, 0, 0], [-.21 * p.length, .02, w * .9, .27],
        [0, .07, w, .35], [.21 * p.length, .03, w * .91, .29], [.28 * p.length, 0, 0, 0]]);
      tube(segment, accent, [[-w * .88, .16, .1], [-w * .6, .32, .13], [0, .42, .13], [w * .6, .32, .13], [w * .88, .16, .1]], .026);
      oval(segment, trim, [0, .42, .04], [.12, .065, .2]);
    }
    head = group(body, [0, .02, .96 * p.length], 'head'); oval(head, coat, [0, 0, .02], [1.04 * p.width, .56, .69]);
    oval(head, trim, [0, -.13, .27], [.65, .22, .33]);
    for (const s of [-1, 1]) {
      const feeler = group(head, [s * .32 * p.width, .16, .21], 'feeler');
      tube(feeler, shade, [[0, 0, 0], [s * .17, .39, .1], [s * .32, .53, .33]], .027);
      oval(feeler, accent, [s * .32, .53, .33], [.13, .13, .13]); fins.push({ node: feeler, rest: 0, sign: s, kind: 'ear' });
      // Separate jaw pincers read as mouthparts rather than humanoid arms.
      const jaw = group(head, [s * .4 * p.width, -.12, .29], 'mandible');
      tube(jaw, accent, [[0, 0, 0], [s * .23, -.02, .16], [s * .11, .02, .42]], .075);
      tube(jaw, trim, [[s * .11, .02, .42], [s * .06, .04, .45], [-s * .04, .06, .36]], .035);
      fins.push({ node: jaw, rest: 0, sign: s, kind: 'jaw' });
      for (const z of [-.85, -.12, .58]) addLeg(s, z * p.length, s * .43 * p.width, s * 1.06 * p.width, z * .23, .085, 'crawler');
    }
  }
  head.scale.setScalar(p.head);
  const eyeY = build === 'crawler' ? .22 : .15, eyeZ = build === 'runner' ? .54 : build === 'glider' ? .36 : .34;
  const eyeX = build === 'crawler' ? .3 * p.width : build === 'runner' ? .235 : .25;
  const eyeR = build === 'runner' ? .19 : .21;
  for (const s of [-1, 1]) {
    const socket = group(head, [s * eyeX, eyeY, eyeZ], 'eye'); socket.rotation.y = s * .22;
    if (build === 'crawler') rod(head, shade, [s * eyeX, .04, .05], [s * eyeX, eyeY, eyeZ], .09);
    oval(socket, trim, [0, 0, -.025], [eyeR * 2.1, eyeR * 2.2, eyeR * 1.3]);
    const lid = group(socket, [0, 0, .04]);
    oval(lid, white, [0, 0, 0], [eyeR * 1.75, eyeR * 1.85, eyeR]);
    const iris = oval(lid, dark, [-s * .018, 0, eyeR * .39], [eyeR * 1.16, eyeR * 1.35, eyeR * .67]);
    oval(lid, glint, [-.035, .052, eyeR * .7], [.066, .073, .03]);
    oval(lid, glint, [.036, -.025, eyeR * .71], [.024, .026, .016]);
    const brow = tube(socket, shade, [[-.12, .155, .045], [0, .18, .065], [.12, .155, .045]], .021);
    oval(socket, blush, [s * .055, -.165, .035], [.17, .075, .07]);
    eyes.push(iris); lids.push({ lid, brow, s });
  }
  const mouthPoints = build === 'runner' ? [[-.13,-.14,.65],[0,-.18,.7],[.13,-.14,.65]] :
    build === 'glider' ? [[-.14,-.12,.42],[0,-.15,.65],[.14,-.12,.42]] :
    [[-.13,-.16,.43],[0,-.19,.44],[.13,-.16,.43]];
  const mouth = tube(head, dark, mouthPoints, .018);

  function addLeg(sign, z, hipX, footX, fore, radius, kind) {
    const hip = [hipX, kind === 'runner' ? -.06 : -.12, z];
    const foot = [footX, .08, z + fore], bend = kind === 'crawler' ? [sign, .4, 0] : [0, .2, kind === 'runner' && z < 0 ? 1 : -1];
    const origin = V(...hip).add(V(0, level, 0)), target = V(...foot).add(V(0, .1, 0)), rest = origin.distanceTo(target);
    const lengths = [rest * .61, rest * .61];
    const links = lengths.map(l => mesh(root, new T.CapsuleGeometry(radius * .85, Math.max(.01, l - radius * 1.1), 6, 16), coat));
    const sockets = [0, 1].map(() => oval(root, kind === 'crawler' ? accent : coat, [0, 0, 0], [radius * 2.05, radius * 2.05, radius * 2.05]));
    const paw = group(root, foot, 'foot');
    oval(paw, kind === 'crawler' ? accent : shade, [0, .09, 0], [radius * 1.8, .2, radius * 1.8]);
    oval(paw, kind === 'crawler' ? accent : shade, [0, 0, .06], [radius * 2.6, .16, .32]);
    for (const dx of [-1, 0, 1]) oval(paw, trim, [dx * radius * .6, -.01, .19], [.045, .065, .11]);
    limbs.push({ hip, foot, bend, lengths, links, sockets, paw, sign, index: limbs.length });
  }
  function poseLeg(limb, lift, stride) {
    const { hip, foot, bend, lengths: [a, b], links, sockets, paw } = limb;
    const origin = V(...hip).add(body.position), end = V(...foot); end.y += lift + .1; end.z += stride;
    const dir = end.clone().sub(origin), d = Math.max(1e-7, Math.min(a + b, dir.length())); dir.normalize();
    const normal = V(...bend).addScaledVector(dir, -V(...bend).dot(dir)).normalize();
    const x = (a * a - b * b + d * d) / (2 * d), knee = origin.clone().addScaledVector(dir, x).addScaledVector(normal, Math.sqrt(Math.max(0, a * a - x * x)));
    const actual = origin.clone().addScaledVector(dir, d), points = [origin, knee, actual];
    for (let i = 0; i < 2; i++) { links[i].position.copy(points[i]).lerp(points[i + 1], .5); links[i].quaternion.setFromUnitVectors(V(0, 1, 0), points[i + 1].clone().sub(points[i]).normalize()); sockets[i].position.copy(points[i]); }
    paw.position.copy(actual).add(V(0, -.1, 0));
  }
  const api = { root, head, eyes, body, feet: limbs.map(l => l.paw),
    act(value = 1) {
      if (disposed) return false;
      if (!Number.isFinite(value)) throw new TypeError('act side must be finite');
      side = Math.sign(value); age = 0; head.rotation.z = -.035 * side; return true;
    },
    tick(t, dt, outcome) {
      if (disposed) return;
      if (!Number.isFinite(t) || !Number.isFinite(dt) || dt < 0) throw new TypeError('tick requires finite t and nonnegative dt');
      age += dt;
      const pulse = age < .7 ? Math.sin(Math.PI * age / .7) : 0;
      const mood = outcome === 'won' ? 1 : outcome === 'lost' ? -1 : 0;
      const breath = Math.sin(t * 2.3) * .018;
      body.position.y = level + breath - pulse * .04;
      head.rotation.set(-mood * .09 + pulse * .05, side * pulse * .12, -side * pulse * .08);
      const blink = 1 - .94 * Math.max(0, 1 - Math.abs((t % 4.7) - 4.2) / .09);
      for (const { lid, brow, s } of lids) { lid.scale.y = blink * (mood < 0 ? .72 : 1); brow.rotation.z = -s * mood * .18; }
      mouth.scale.y = mood < 0 ? .88 : 1;
      for (const { node, rest, sign, kind } of fins) {
        if (kind === 'wing') node.rotation.z = sign * (.045 * Math.sin(t * 1.7) + pulse * (side === 0 || side === sign ? .35 : .08));
        else if (kind === 'tail') node.rotation.y = sign * (.06 * Math.sin(t * 2) + pulse * side * .2);
        else if (kind === 'jaw') node.rotation.y = sign * (.04 + pulse * .3);
        else node.rotation.z = rest + sign * (.025 * Math.sin(t * 2.1) + pulse * .16);
      }
      for (const limb of limbs) {
        // Only the requested side takes a small step; other feet remain planted.
        const active = side === 0 || (build === 'crawler' ? (limb.index % 2 === (side < 0 ? 0 : 1)) : side === limb.sign);
        const step = active ? pulse : 0;
        poseLeg(limb, step * (build === 'runner' ? .13 : .055), step * (build === 'crawler' ? .08 : .1));
      }
    },
    reset() {
      if (disposed) return false;
      // Re-evaluate the complete neutral pose now, without waiting for a frame.
      // Only managed articulation changes; the author's root transform survives.
      age = 10; side = 1;
      api.tick(0, 0, 'playing');
      return true;
    },
    dispose() {
      if (disposed) return; disposed = true; root.removeFromParent();
      for (const g of geometries) g.dispose(); for (const m of materials) m.dispose();
    }
  };
  root.userData.anatomy = { build, proportions: { ...p }, facing: '+Z', ground: 'root-local y=0', feet: limbs.length };
  kit.scene.add(root); api.tick(0, 0); return api;
}
