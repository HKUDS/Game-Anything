// Lanterns on the Canal 6.0.0, lines 57–77, 80–357, 629. MIT, see LICENSE.
import { createMaterial } from "./material.mjs";
import { point } from "./lighting.mjs";

const profiles = {
  tea: [7.52, 3.98, 5.4],
  inn: [5.3, 4.77, 3.8],
  stall: [5.1, 3.22, 4.18],
  brick: [4.18, 3.54, 4.5],
};
export function createBuilding({
  THREE: T,
  style = "tea",
  width,
  depth,
  seed = 3711,
  roofColor = 0x323b3a,
  lights = true,
}) {
  if (!Object.hasOwn(profiles, style))
    throw new RangeError("Unknown building style");
  const [W, y, D] = profiles[style],
    cx = 0,
    z = 0,
    kind = style;
  const scene = new T.Group();
  scene.scale.set((width ?? W) / W, 1, (depth ?? D) / D);
  const V = (...a) => new T.Vector3(...a),
    C = (c, s = 1) => new T.Color(c).multiplyScalar(s),
    PI = Math.PI;
  const material = (name, color, roughness, kind) =>
    createMaterial({ THREE: T, color, roughness, kind });
  const R = (a = 0, b = 1) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return a + ((b - a) * seed) / 4294967296;
  };
  const plaster = material("Old limewash", 0xc8c5b5, 0.98, "wall"),
    wood = material("Aged cedar", 0x4a3021, 0.86, "wood"),
    roofMat = material("Curved clay tiles", roofColor, 0.9, "tile"),
    stone = material("Granite", 0x898782, 0.52, "stone");
  const iron = new T.MeshStandardMaterial({
      color: 0x33372f,
      roughness: 0.72,
      metalness: 0.24,
    }),
    potMat = material("Earthenware", 0x6c4b35, 0.91, "stone"),
    glass = new T.ShaderMaterial({
      vertexShader: `varying vec2 st;varying float room;
 void main(){st=uv;vec4 p=vec4(position,1.);room=.4;
 #ifdef USE_INSTANCING
 p=instanceMatrix*p;room=fract(sin(dot(instanceMatrix[3].xyz,vec3(12.989,78.233,41.72)))*43758.54);
 #endif
 gl_Position=projectionMatrix*modelViewMatrix*p;}`,
      fragmentShader: `varying vec2 st;varying float room;
 float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
 void main(){
  float pleat=.98+.055*sin(st.x*94.)+.024*sin(st.x*227.);
  float shade=.87+.25*st.y+.08*sin(st.x*4.7+st.y*2.+room*11.);
  float fiber=h(floor(st*vec2(650.,1200.)));
  float drape=1.-smoothstep(.09+room*.1,.17+room*.13,min(st.x,1.-st.x));
  float shelf=1.-.18*(1.-smoothstep(.012,.025,abs(st.y-(.28+room*.2))));
  vec3 col=vec3(.47,.405,.29)*pleat*shade*(.97+.06*fiber)*(.21+room*1.21);
  col*=mix(1.,.71,drape)*shelf;
  float shadowBand=.5+.5*sin(room*44.+st.x*4.8);
  col*=1.-.51*smoothstep(.73,.98,shadowBand)*(1.-smoothstep(.38,.81,st.y));
  col+=vec3(.24,.17,.08)*exp(-16.*length(st-vec2(.21+.57*room,.78)));
  col*=.82+.18*smoothstep(.04,.37,st.y);col*=1.-.09*step(.9,st.y);gl_FragColor=vec4(col,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
 }`,
    });
  const batch = new Map(),
    tmp = new T.Object3D(),
    geoms = {
      box: new T.BoxGeometry(1, 1, 1, 3, 3, 3),
      ball: new T.SphereGeometry(1, 16, 10),
      pole: new T.CylinderGeometry(1, 1, 1, 12),
    };
  {
    const positions = geoms.box.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const p = V().fromBufferAttribute(positions, i),
        q = p.clone().clamp(V(-0.487, -0.487, -0.487), V(0.487, 0.487, 0.487));
      p.sub(q).normalize().multiplyScalar(0.013).add(q);
      positions.setXYZ(i, p.x, p.y, p.z);
    }
    geoms.box.computeVertexNormals();
  }
  function put(kind, x, y, z, sx, sy, sz, m, col = 0xffffff, rot = [0, 0, 0]) {
    const key = kind + m.id;
    if (!batch.has(key)) batch.set(key, { g: geoms[kind], m, a: [] });
    tmp.position.set(x, y, z);
    tmp.scale.set(sx, sy, sz);
    tmp.rotation.set(...rot);
    tmp.updateMatrix();
    batch.get(key).a.push([tmp.matrix.clone(), C(col)]);
  }
  const box = (x, y, z, bx, by, bz, m = wood, col = 0xffffff, rot) =>
    put("box", x, y, z, bx, by, bz, m, col, rot);
  function line(a, b, r, m = wood) {
    const p = V(...a),
      q = V(...b);
    const k = "pole" + m.id;
    if (!batch.has(k)) batch.set(k, { g: geoms.pole, m, a: [] });
    tmp.position.copy(p).add(q).multiplyScalar(0.5);
    tmp.scale.set(r, p.distanceTo(q), r);
    tmp.quaternion.setFromUnitVectors(V(0, 1, 0), q.sub(p).normalize());
    tmp.updateMatrix();
    batch.get(k).a.push([tmp.matrix.clone(), C(0xffffff)]);
  }
  function roof(cx, cz, width, depth, y, height) {
    const vertices = [],
      indices = [];
    // Hollow barrel tile geometry with a small lip at the exposed edge.
    for (let j = 0; j <= 4; j++)
      for (let k = 0; k <= 10; k++) {
        const a = (k / 10 - 0.5) * PI;
        vertices.push(
          0.083 * Math.sin(a),
          0.052 * Math.cos(a) + (j === 0 ? 0.007 : 0),
          (j * 0.34) / 4,
        );
        if (j && k) {
          const p = j * 11 + k;
          indices.push(p - 12, p - 11, p, p - 12, p, p - 1);
        }
      }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    geoms.tile = g;
    for (const side of [-1, 1])
      for (let j = 0; j < Math.ceil(depth / 0.27); j++) {
        const u = j / (depth / 0.27),
          d = Math.max(0, depth - j * 0.27),
          yy = y + height * u ** 1.6,
          slope = (1.6 * height * Math.max(0.01, u) ** 0.6) / depth;
        for (let k = 0; k < Math.ceil(width / 0.17); k++) {
          const x = cx - width / 2 + k * 0.17;
          put(
            "tile",
            x,
            yy,
            cz + side * d,
            1,
            1,
            1,
            roofMat,
            C(0xffffff, R(0.65, 1.27)).getHex(),
            [side * Math.atan(slope), side > 0 ? PI : 0, 0],
          );
        }
      }
    for (let k = 0; k < Math.ceil(width / 0.25); k++)
      put(
        "pole",
        cx - width / 2 + k * 0.25,
        y + height + 0.06,
        cz,
        0.067,
        0.26,
        0.067,
        roofMat,
        0xffffff,
        [0, 0, PI / 2],
      );
    for (const side of [-1, 1]) {
      box(cx, y - 0.085, cz + side * depth, width + 0.12, 0.15, 0.13, wood);
      for (let k = 0; k < width / 0.19; k++)
        line(
          [cx - width / 2 + k * 0.19, y - 0.16, cz + side * depth],
          [cx - width / 2 + k * 0.19, y + 0.03, cz + side * (depth - 0.57)],
          0.033,
          wood,
        );
    }
  }
  const bronze = new T.MeshStandardMaterial({
    color: 0x5c412c,
    metalness: 0.7,
    roughness: 0.39,
  });
  const { sin, cos, abs, sqrt, floor } = Math;
  const brick = material("Grey fired brick", 0xa19882, 0.83, "stone");
  const lime = material("Repointed masonry", 0xb8a88f, 0.99, "masonry");
  const oak = material("Sun faded wood", 0x785026, 0.82, "wood");
  const emitter = (r, g, b) =>
    new T.MeshBasicMaterial({ color: new T.Color(r, g, b) });
  const glow = emitter(7.8, 6.84, 3.86),
    gilt = emitter(0.53, 0.31, 0.083),
    night = emitter(0.006, 0.006, 0.004);
  const screens = [
    emitter(1.09, 0.81, 0.47),
    emitter(0.85, 0.68, 0.33),
    emitter(2.74, 2.19, 1.96),
    glass,
    glass,
    night,
  ];

  function light(x, y, z, c, power, range) {
    if (lights) scene.add(point(T, [x, y, z], c, power, range));
  }
  function lamp(x, y, z, high = false) {
    const d = high ? 0.086 : 0.104;
    put("ball", x, y, z, d * 0.7, d * 1.06, d * 0.69, glow);
    for (let k of [-1, 1])
      put("pole", x, y + k * d * 1.28, z, d * 0.65, 0.042, d * 0.65, iron);
    for (let j = 0; j < 6; j++)
      put(
        "pole",
        x + cos((j * PI) / 3) * d,
        y,
        z + sin((j * PI) / 3) * d,
        0.006,
        d * 2.37,
        0.006,
        iron,
      );
  }
  function lattice(x, z, y, w, h, style, pane) {
    if (pane) box(x, y, z, w, h, 0.046, pane);
    for (const s of [-1, 1]) {
      box(x + s * w * 0.5, y, z + 0.047, 0.071, h + 0.15, 0.123, wood);
      box(x, y + s * h * 0.5, z + 0.042, w + 0.16, 0.091, 0.121, wood);
      box(x + s * (w * 0.5 - 0.082), y, z + 0.063, 0.021, h, 0.046, wood);
    }
    box(x, y - h * 0.5 - 0.089, z + 0.078, w + 0.28, 0.099, 0.246, oak);
    if (style === 0) {
      const s = 0.173;
      for (let j = 0; j <= h / s; j++)
        for (let i = 0; i < w / s; i++) {
          const u = x - w * 0.5 + i * s,
            v = y - h * 0.5 + j * s;
          for (let k of [-1, 1]) {
            const dy = k > 0 ? v : v + s,
              dy2 = k > 0 ? v + s : v;
            if (v + s <= y + h * 0.5 + 0.046 && u + s <= x + w * 0.5 + 0.062)
              line([u, dy, z + 0.06], [u + s, dy2, z + 0.06], 0.011, wood);
          }
        }
    } else {
      for (let i = 1; i < w / 0.119; i++)
        box(x - w * 0.5 + i * 0.119, y, z + 0.081, 0.017, h, 0.026, wood);
      for (let k of [-0.31, 0.12, 0.35])
        box(x, y + k * h, z + 0.084, w, 0.028, 0.023, wood);
    }
  }
  let face = kind === "brick" ? brick : kind === "tea" ? oak : plaster;
  if (kind === "tea") {
    // The door and lit windows open onto a recessed shop.
    box(cx, (y + 0.97) * 0.5, z - D * 0.5 - 1.1, W, y - 0.97, D - 2.2, plaster);
    for (let k of [-1, 1])
      box(
        cx + k * (W * 0.5 - 0.06),
        (y + 0.97) * 0.5,
        z - 1.1,
        0.12,
        y - 0.97,
        2.2,
        plaster,
      );
    box(cx, 1, z - 1.08, W, 0.13, 2.24, wood);
    box(cx, 3.06, z - 1.07, W, 0.13, 2.17, wood);
    box(cx, 2.13, z - 2.13, W - 0.4, 1.81, 0.031, glass);
    for (let k = 0; k < 3; k++) {
      let yc = 1.26 + 0.42 * k;
      box(cx, yc, z - 1.64, W - 0.6, 0.053, 0.38, oak);
      for (let j = -13; j <= 13; j++) {
        const u = cx + 0.246 * j;
        let r = 0.059 + 0.022 * sin(j * 731 + k * 14);
        if (sin(j * 7.1 + k * 2.3) < -0.42) continue;
        put(
          "pole",
          u,
          yc + 0.14,
          z - 1.61,
          r,
          0.22,
          r,
          j % 3 === 0 ? potMat : bronze,
        );
        put("pole", u, yc + 0.26, z - 1.61, r + 0.008, 0.018, r + 0.008, wood);
      }
    }
    box(cx + 0.28, 1.48, z - 0.91, 3.61, 0.87, 0.44, wood);
    box(cx + 0.28, 1.93, z - 0.91, 3.68, 0.061, 0.53, oak);
    for (let j of [-1, 1]) {
      const u = cx + 1.56 * j;
      line([u, 2.69, z - 0.62], [u, 3, z - 0.62], 0.012, iron);
      put("ball", u, 2.61, z - 0.62, 0.118, 0.115, 0.118, glow);
      light(u, 2.49, z - 0.65, j > 0 ? 0xffdb90 : 0xe4f5ff, 2.34, 3.21);
    }
  } else box(cx, (y + 0.97) * 0.5, z - D * 0.5, W, y - 0.97, D, face);
  box(cx, 0.59, z - D * 0.5, W, 1.16, D, stone);
  const ridge = R(0.87, 1.42),
    eave = D * 0.5 + R(0.56, 0.89);
  roof(cx, z - D * 0.5, W + 0.35, eave, y, ridge);
  for (let j = 0; j < 22; j++) {
    const u = (j + 0.5) / 22;
    box(
      cx,
      y - 0.06 + ridge * u ** 1.6,
      z - D * 0.5,
      W,
      (1.03 * ridge) / 22,
      D * (1 - u) + 0.13,
      face,
    );
  }
  for (const k of [-1, 1]) {
    let a = cx + k * (W * 0.5 - 0.082);
    box(a, y * 0.5 + 0.5, z + 0.048, 0.149, y - 0.88, 0.21, wood);
    for (let i = 0; i < 5; i++)
      box(a, 1.12 + 0.139 * i, z + 0.11, 0.23, 0.127, 0.24, stone);
    for (let j = 0; j < 7; j++) {
      let f = j / 7;
      line(
        [a, y + 0.06 + ridge * f ** 1.6, z + 0.76 - eave * f],
        [
          a,
          y + 0.06 + ridge * ((j + 1) / 7) ** 1.6,
          z + 0.76 - (eave * (j + 1)) / 7,
        ],
        0.062,
        roofMat,
      );
    }
  }
  if (face === brick || kind === "tea") {
    for (let j = 0; j < (y - 0.94) / 0.109; j++) {
      for (let k = 0; k < D / 0.269; k++) {
        let b =
          z -
          (k + 0.5) * 0.269 -
          (j % 2) * 0.117 +
          0.021 * sin(j * 51.4) +
          0.002 * cos(k * 1.4);
        box(
          cx - W / 2 - 0.014,
          1.03 + j * 0.109 + 0.005 * sin(k * 0.61 + j * 0.5),
          b,
          R(0.038, 0.058),
          0.103 + 0.004 * sin(k * 71.3 + j),
          0.264,
          lime,
          C(0xfffced, R(0.71, 1.32)).getHex(),
        );
      }
    }
  }
  if (kind === "tea") {
    for (let k = 0; k < W / 0.164; k++) {
      const x = cx - W * 0.5 + 0.082 + k * 0.164;
      const tint = C(0xffffff, R(0.51, 1.09)).getHex(),
        rot = [0, 0, R(-0.002, 0.002)];
      const sep = (W - 0.42) / 5,
        bay = Math.round((x - cx) / sep);
      if (Math.abs(x - cx - bay * sep) < 0.43 && Math.abs(bay) <= 1) {
        if (bay !== 0)
          box(x, 1.22, z + 0.043, 0.159, 0.46, 0.081, oak, tint, rot);
        box(
          x,
          (y + 2.77) / 2,
          z + 0.043,
          0.159,
          y - 2.77,
          0.081,
          oak,
          tint,
          rot,
        );
      } else
        box(
          x,
          y * 0.5 + 0.5,
          z + 0.043,
          0.159,
          y - 0.98,
          0.081,
          oak,
          tint,
          rot,
        );
    }
  }
  if (kind === "tea") {
    // Lime mortar, stepped flashing and a capped downspout at the gable.
    const gx = cx - W * 0.5 - 0.107;
    for (let k = 0; k < 4; k++)
      box(
        gx - 0.02,
        y - 0.44 + 0.075 * k,
        z - D / 2,
        0.132,
        0.072,
        D + 0.24,
        brick,
        0xb4a997,
      );
    put("pole", gx, 2.16, z + 0.08, 0.047, 2.21, 0.047, iron);
    line([gx, 3.25, z + 0.08], [gx, 3.62, z + 0.65], 0.053, iron);
    for (let yy of [1.32, 2.71, 3.23])
      put("pole", gx, yy, z + 0.08, 0.056, 0.042, 0.056, bronze);
  }
  const bays = kind === "tea" ? 5 : kind === "inn" ? 4 : 3;
  const step = (W - 0.42) / bays;
  for (let i = 0; i < bays; i++) {
    const x = cx + (i - (bays - 1) * 0.5) * step;
    box(x - step * 0.48, 1.93, z + 0.118, 0.084, 1.92, 0.128, wood);
    if (kind === "stall") {
      box(x, 1.95, z + 0.116, step - 0.081, 1.88, 0.072, night);
      box(
        x,
        2.16,
        z + 0.179,
        step - 0.29,
        1.37,
        0.027,
        i === 1 ? screens[1] : glass,
      );
      box(x, 1.36, z + 0.42, step, 0.72, 0.63, oak);
      for (let j = 0; j < 3; j++) {
        box(x, 1.71 + 0.31 * j, z + 0.36, step - 0.04, 0.044, 0.36, wood);
        for (let k = 0; k < 6; k++) {
          if (R() < 0.55) continue;
          let a = x + ((k - 2.5) * step) / 7,
            b = 1.76 + 0.31 * j,
            r = R(0.046, 0.093);
          put(
            "ball",
            a,
            b + r,
            z + 0.39,
            r,
            1.16 * r,
            r,
            k % 3 ? potMat : stone,
          );
          put("pole", a, b + r * 2.18, z + 0.39, 0.049, 0.039, 0.049, oak);
        }
      }
      box(x, 2.79, z + 0.41, step - 0.18, 0.031, 0.12, glow);
      for (let k = 0; k < 6; k++)
        box(
          x + ((k - 2.5) * step) / 6,
          2.72,
          z + 0.62,
          step / 6 - 0.015,
          0.34 + 0.046 * sin(k),
          0.036,
          k % 3 === 0 ? oak : wood,
        );
    } else if (i === (kind === "tea" ? 2 : 0)) {
      if (kind !== "tea") box(x, 1.98, z + 0.15, 1.08, 1.93, 0.061, night);
      if (kind !== "tea") box(x, 1.92, z + 0.187, 0.74, 1.8, 0.033, glass);
      for (let k of [-1, 1]) {
        box(x + k * 0.419, 1.96, z + 0.32, 0.408, 1.91, 0.074, wood, 0xffffff, [
          0,
          k * 1.12,
          0,
        ]);
        put(
          "ball",
          x + k * 0.255,
          1.95,
          z + 0.496,
          0.031,
          0.031,
          0.031,
          bronze,
        );
      }
      if (kind === "tea") {
        line([x, 3.4, z + 0.59], [x, 2.87, z + 0.59], 0.006, iron);
        for (let j = 0; j < 6; j++)
          put(
            "pole",
            x,
            2.81 + j * 0.016,
            z + 0.59,
            0.058 - j * 0.007,
            0.017,
            0.058 - j * 0.007,
            oak,
          );
        put("ball", x, 2.785, z + 0.59, 0.032, 0.047, 0.032, glow);
      } else lamp(x, 2.86, z + 0.39);
    } else {
      let width = kind === "tea" ? 0.86 : step * 0.71;
      lattice(
        x,
        z + 0.141,
        2.11,
        width,
        kind === "inn" ? 0.94 : 1.32,
        kind === "tea" && i === 4 ? 1 : i % 2,
        kind === "tea"
          ? i === 0
            ? night
            : i === 4
              ? glass
              : null
          : screens[(i + floor(W)) % 6],
      );
      if (kind !== "tea" && i % 2 === 1)
        box(
          x - 0.55 * width - 0.14,
          2.1,
          z + 0.272,
          width * 0.45,
          1.31,
          0.037,
          wood,
          0xffffff,
          [0, 0.51, 0],
        );
    }
    // Hinged plank shutters, raised panels, weather boards and lintel joinery.
    if (kind === "tea" && i !== 2) {
      const w = 0.86,
        sill = 1.44;
      for (const side of [-1, 1]) {
        const angle = -side * (0.23 + 0.51 * (1 + sin(x * 2.34 + side)));
        const hinge = x + side * (w * 0.5 + 0.047),
          base = z + 0.268;
        function panel(d, v, off, sx, sy, sz, mat, tint = 0xffffff) {
          box(
            hinge + side * d * cos(angle) + off * sin(angle),
            v,
            base - side * d * sin(angle) + off * cos(angle),
            sx,
            sy,
            sz,
            mat,
            tint,
            [0, angle, 0],
          );
        }
        for (let k = 0; k < 4; k++)
          panel(
            0.029 + k * 0.058,
            2.11,
            0.0,
            0.055,
            1.42,
            0.041,
            wood,
            k % 2 ? 0xb4a698 : 0xede3d9,
          );
        for (let a of [1.51, 1.67, 2.55, 2.733]) {
          panel(0.116, a, 0.024, 0.235, 0.056, 0.022, oak);
          panel(0.049, a, 0.041, 0.103, 0.031, 0.016, iron);
          panel(0.019, a, 0.052, 0.018, 0.066, 0.023, bronze);
        }
        for (let a of [1.32, 1.385, 2.89])
          box(x, a, z + 0.226, w + 0.33, 0.029, 0.116, wood);
        box(x + side * 0.39, 1.227, z + 0.23, 0.054, 0.36, 0.079, wood);
      }
      for (let j = 0; j < 7; j++)
        box(
          x,
          2.93 + j * 0.039,
          z + 0.246 - 0.007 * j,
          1.07,
          0.034,
          0.04,
          wood,
          0xc4b690,
          [0.28, 0, 0],
        );
    }
    if (kind === "inn")
      lattice(
        x,
        z + 0.11,
        y - 0.89,
        step * 0.78,
        1.1,
        1,
        i % 3 === 1 ? glass : night,
      );
    line([x, y - 0.37, z + 0.11], [x, y - 0.14, z + 0.64], 0.054);
  }
  // Carved lintels and beams sit in front of the panel seams.
  for (let i = 0; i < Math.floor(W / 0.195); i++) {
    const xx = cx - W * 0.5 + 0.102 + i * 0.195;
    box(
      xx,
      y - 0.178,
      z + 0.453,
      0.071,
      0.11,
      0.76,
      wood,
      0xbcb8b2,
      [0.129, 0, 0],
    );
    if (kind !== "tea")
      put(
        "pole",
        xx,
        y - 0.139,
        z + 0.815,
        0.029,
        0.03,
        0.029,
        wood,
        0x8f826d,
        [PI / 2, 0, 0],
      );
  }
  if (kind === "tea") {
    // Concealed linear lights bounce off the weatherboards.
    for (let i = 0; i < 4; i++) {
      const x = cx + (i - 1.5) * 1.76;
      light(x, y - 0.76, z + 0.97, 0xffb722, [3.96, 4.93, 5.63, 4.18][i], 2.86);
    }
    // Sagging power run concealed below the eave.
    for (let k = 0; k < 3; k++) {
      const at = (f) => [
        cx - W * 0.5 + W * f,
        y - 0.33 - 0.041 * k - 0.136 * abs(sin(f * PI * 3)),
        z + 0.49 + 0.021 * k,
      ];
      for (let j = 0; j < 63; j++)
        line(at(j / 63), at((j + 1) / 63), 0.009, iron);
    }
    for (let b = 0; b < 7; b++)
      box(cx - 3.11 + b * 0.97, y - 0.272, z + 0.344, 0.83, 0.036, 0.04, gilt);
    for (let j = 0; j < 3; j++)
      box(cx, 1.055 + j * 0.123, z + 0.124, W, 0.109, 0.121, wood, 0x9c9286);
    for (let i = 0; i < 7; i++) {
      let a = cx - W * 0.5 + 0.48 + i * 1.06;
      box(a, y - 0.39, z + 0.212, 0.163, 0.219, 0.332, wood);
      box(a, y - 0.33, z + 0.326, 0.391, 0.071, 0.299, oak);
      line([a, y - 0.77, z + 0.103], [a, y - 0.23, z + 0.56], 0.038, wood);
    }
  }
  if (kind === "tea") {
    // A continuous, slightly sagging copper rain channel and a shaded cap.
    for (let i = 0; i < 23; i++) {
      const join = (f) => [
        cx - W * 0.51 + W * 1.02 * f,
        y - 0.128 - 0.041 * sin(PI * f),
        z + 0.823,
      ];
      line(join(i / 23), join((i + 1) / 23), 0.069, iron);
      if (i % 4 === 2) line(join(i / 23), join((i + 0.13) / 23), 0.076, bronze);
    }
    // Flush fascia conceals the roof timbers at the old storefront.
    box(cx, 3.22, z + 0.23, W, 0.49, 0.123, oak, 0xb3a097);
    box(cx, 3.39, z + 0.36, W, 0.056, 0.352, wood);
    box(cx, y - 0.204, z + 0.783, W + 0.11, 0.32, 0.148, wood, 0x756553);
    for (let j = 0; j < 5; j++) {
      const a = cx + step * (j - 2);
      box(a, 3.19, z + 0.305, step - 0.04, 0.39, 0.034, oak, 0xc4b498);
      for (let k of [-1, 1])
        put(
          "ball",
          a + step * 0.43 * k,
          3.31,
          z + 0.329,
          0.012,
          0.012,
          0.008,
          iron,
        );
    }
  }
  box(cx, y - 0.24, z + 0.13, W, 0.187, 0.164, wood);
  box(cx, y - 0.061, z + 0.34, W, 0.082, 0.81, wood);
  if (kind === "inn") box(cx, 3.08, z + 0.33, W, 0.21, 0.88, wood);
  for (const { g, m, a } of batch.values()) {
    const mesh = new T.InstancedMesh(g, m, a.length);
    a.forEach(([mat, c], i) => {
      mesh.setMatrixAt(i, mat);
      mesh.setColorAt(i, c);
    });
    mesh.receiveShadow = true;
    mesh.castShadow = !m.isMeshBasicMaterial;
    scene.add(mesh);
  }
  batch.clear();

  return {
    object: scene,
    dispose() {
      scene.removeFromParent();
      const resources = new Set();
      for (const child of scene.children) {
        if (child.dispose) child.dispose();
        if (child.isMesh) {
          resources.add(child.geometry);
          resources.add(child.material);
        }
      }
      for (const resource of resources) resource.dispose();
    },
  };
}
