// Local modelling primitives. Y is up. Coordinates and radii are in model units.
export const pi = Math.PI,
  tau = pi * 2,
  { sin, cos, sqrt } = Math;
export function sculpt(T) {
  const root = new T.Group(),
    cache = new Map(),
    V = T.Vector3;
  function mat(color, metalness = 0, roughness = 0.57, extra = {}) {
    return new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide, ...extra });
  }
  function put(p, m, x, y, z) {
    p.add(m);
    m.position.set(x, y, z);
    return m;
  }
  const group = (p, x = 0, y = 0, z = 0) => put(p, new T.Group(), x, y, z);
  function mesh(p, g, c, x = 0, y = 0, z = 0) {
    if (!c.isMaterial) {
      if (!cache.has(c)) cache.set(c, mat(c));
      c = cache.get(c);
    }
    const m = new T.Mesh(g, c);
    m.receiveShadow = !c.transparent;
    m.castShadow = !c.transparent;
    return put(p, m, x, y, z);
  }
  function ball(p, c, x, y, z, w, h = w, d = w, n = 24) {
    const key = 'unit-sphere-' + n;
    if (!cache.has(key)) cache.set(key, new T.SphereGeometry(1, n, Math.max(8, n / 2)));
    const m = mesh(p, cache.get(key), c, x, y, z);
    m.scale.set(w, h, d);
    return m;
  }
  function box(p, c, x, y, z, w, h, d, r = 0.028) {
    r = Math.min(w * 0.44, h * 0.44, d * 0.44, r);
    if (!r) return mesh(p, new T.BoxGeometry(w, h, d), c, x, y, z);
    const a = w / 2 - r,
      b = h / 2 - r,
      s = new T.Shape();
    s.moveTo(-a, -b);
    s.lineTo(a, -b);
    s.lineTo(a, b);
    s.lineTo(-a, b);
    s.closePath();
    const g = new T.ExtrudeGeometry(s, {
      depth: d - 2 * r,
      bevelSize: r,
      bevelThickness: r,
      bevelSegments: 3,
    });
    g.center();
    return mesh(p, g, c, x, y, z);
  }
  function cyl(p, c, x, y, z, r, h, b = r, n = 40) {
    return mesh(p, new T.CylinderGeometry(r, b, h, n), c, x, y, z);
  }
  function rod(p, c, a, b, r, s = r, n = 12) {
    const v = new V(...a),
      u = new V(...b),
      center = v.clone().lerp(u, 0.5);
    const m = cyl(p, c, ...center.toArray(), s, v.distanceTo(u), r, n);
    m.quaternion.setFromUnitVectors(new V(0, 1, 0), u.sub(v).normalize());
    return m;
  }
  function ring(p, c, x, y, z, r, t, vertical = false) {
    const m = mesh(p, new T.TorusGeometry(r, t, 8, 56), c, x, y, z);
    if (!vertical) m.rotation.x = pi / 2;
    return m;
  }
  function tube(p, c, points, r, closed = false) {
    const path = new T.CatmullRomCurve3(
      points.map((q) => new V(...q)),
      closed,
    );
    return mesh(p, new T.TubeGeometry(path, Math.max(16, points.length * 3), r, 8, closed), c);
  }
  const lathe = (p, c, x, y, z, list, n = 56) =>
    mesh(
      p,
      new T.LatheGeometry(
        list.map((q) => new T.Vector2(...q)),
        n,
      ),
      c,
      x,
      y,
      z,
    );
  function surface(p, c, nu, nv, fn) {
    const xyz = [],
      uv = [],
      ids = [],
      colors = [];
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const u = i / nu,
          v = j / nv,
          [x, y, z, k] = fn(u, v);
        xyz.push(x, y, z);
        uv.push(u, v);
        if (k !== undefined) colors.push(...new T.Color(k).toArray());
        const a = j * (nu + 1) + i,
          b = a + nu + 1;
        if (i < nu && j < nv) ids.push(a, a + 1, b, b, a + 1, b + 1);
      }
    const g = new T.BufferGeometry();
    for (const [name, arr, n] of [
      ['position', xyz, 3],
      ['uv', uv, 2],
      ['color', colors, 3],
    ])
      if (arr.length) g.setAttribute(name, new T.Float32BufferAttribute(arr, n));
    g.setIndex(ids);
    g.computeVertexNormals();
    return mesh(p, g, c);
  }
  function leaf(p, c, x, y, z, l, w, bend, az, tilt = 0) {
    const m = surface(p, c, 8, 14, (u, v) => [
      (u - 0.5) * w * sin(pi * v) ** 0.74,
      l * v,
      bend * v * v + 0.13 * w * Math.abs(u - 0.5) * sin(pi * v),
    ]);
    m.position.set(x, y, z);
    m.rotation.set(tilt, az, 0, 'YXZ');
    return m;
  }
  function finish(update = () => {}) {
    return {
      object: root,
      update,
      dispose() {
        const resources = new Set();
        root.traverse((m) => {
          if (m.isMesh) {
            resources.add(m.geometry);
            resources.add(m.material);
            if (m.material.map) resources.add(m.material.map);
          }
        });
        for (const item of resources) item.dispose();
        root.removeFromParent();
      },
    };
  }
  const gold = mat(0xe8a650, 0.77, 0.29),
    brass = mat(0x995330, 0.69, 0.35),
    ink = mat(0x202032, 0.27, 0.32),
    ivory = mat(0xffe6af, 0.12, 0.45);
  return {
    root,
    group,
    mesh,
    mat,
    ball,
    box,
    cyl,
    rod,
    ring,
    tube,
    lathe,
    surface,
    leaf,
    finish,
    gold,
    brass,
    ink,
    ivory,
  };
}
