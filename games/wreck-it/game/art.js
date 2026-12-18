import * as T from './vendor/three.js'
import { H, D, W, L } from './physics.js'
export const V = (...a) => new T.Vector3(...a)
const pi = Math.PI
const cream = 0xfff1cb,
  white = 0xfff9e8,
  dark = 0x273640,
  brass = 0xffb844,
  timber = 0xc4783f,
  red = 0xf05530,
  green = 0x3a8963
let seed
function rand() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 4294967296
}
export function group(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  parent?.add(g)
  g.position.set(x, y, z)
  return g
}
const materials = new Map(),
  geometries = new Map()
function mat(color) {
  if (typeof color === 'object') return color
  if (!materials.has(color)) materials.set(color, new T.MeshStandardMaterial({ color, roughness: 0.78 }))
  return materials.get(color)
}
function geo(key, create) {
  if (!geometries.has(key)) geometries.set(key, create())
  return geometries.get(key)
}
function shape(parent, geometry, c, x, y, z) {
  const mesh = new T.Mesh(geometry, mat(c))
  mesh.position.set(x, y, z)
  parent.add(mesh)
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}
function box(g, c, w, h, d, x = 0, y = 0, z = 0, r = 0.025) {
  const geom = geo([w, h, d, r].join(), () =>
    r ? new T.RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d),
  )
  return shape(g, geom, c, x, y, z)
}
function ball(g, c, w, h, d, x, y, z, facets = false) {
  const b = shape(
    g,
    geo('ball' + facets, () =>
      facets ? new T.IcosahedronGeometry(1, 1) : new T.SphereGeometry(1, 16, 11),
    ),
    c,
    x,
    y,
    z,
  )
  b.scale.set(w, h, d)
  return b
}
function cyl(g, c, r, h, x, y, z, b = r, n = 28) {
  return shape(
    g,
    geo('c' + [r, h, b, n], () => new T.CylinderGeometry(r, b, h, n)),
    c,
    x,
    y,
    z,
  )
}
function tor(g, c, r, t, x, y, z) {
  return shape(
    g,
    geo('t' + [r, t], () => new T.TorusGeometry(r, t, 10, 36)),
    c,
    x,
    y,
    z,
  )
}
function stick(g, c, r, a, b) {
  const v = V(...b).sub(V(...a)),
    p = v
      .clone()
      .multiplyScalar(0.5)
      .add(V(...a))
  const m = cyl(g, c, r, v.length(), p.x, p.y, p.z, r, 9)
  m.quaternion.setFromUnitVectors(V(0, 1, 0), v.normalize())
}
// Bake per-part transforms into a single vertex-coloured mesh for each rigid body.
const painted = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.79 })
function bake(root) {
  const pos = [],
    norm = [],
    cols = [],
    indices = [],
    nodes = [],
    v = V()
  root.updateWorldMatrix(true, true)
  const inverse = root.matrixWorld.clone().invert()
  root.traverse((o) => {
    if (!o.isMesh || o.material.map || o.material.transparent) return
    nodes.push(o)
    const matrix = inverse.clone().multiply(o.matrixWorld),
      geom = o.geometry,
      c = o.material.color
    const { position, normal } = geom.attributes,
      offset = pos.length / 3
    for (let j = 0; j < position.count; j++) {
      v.fromBufferAttribute(position, j).applyMatrix4(matrix)
      pos.push(v.x, v.y, v.z)
      v.fromBufferAttribute(normal, j).transformDirection(matrix)
      norm.push(v.x, v.y, v.z)
      cols.push(c.r, c.g, c.b)
    }
    const index = geom.index
    for (let j = 0; j < (index?.count ?? position.count); j++)
      indices.push(offset + (index ? index.getX(j) : j))
  })
  nodes.forEach((o) => o.removeFromParent())
  const geom = new T.BufferGeometry()
  for (const [key, data] of [
    ['position', pos],
    ['normal', norm],
    ['color', cols],
  ])
    geom.setAttribute(key, new T.Float32BufferAttribute(data, 3))
  geom.setIndex(indices)
  geom.userData.baked = true
  return shape(root, geom, painted, 0, 0, 0)
}
function texture(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
const shade = new T.MeshBasicMaterial({
  map: texture(128, 128, (ctx) => {
    const a = ctx.createRadialGradient(64, 64, 3, 64, 64, 64)
    a.addColorStop(0, '#30190394')
    a.addColorStop(0.52, '#30190348')
    a.addColorStop(1, '#30190300')
    ctx.fillStyle = a
    ctx.fillRect(0, 0, 128, 128)
  }),
  transparent: true,
  depthWrite: false,
})
function plane(g, c, w, h, x, y, z) {
  const m = shape(
    g,
    geo('p' + [w, h], () => new T.PlaneGeometry(w, h)),
    c,
    x,
    y,
    z,
  )
  m.castShadow = m.receiveShadow = false
  return m
}
function ao(g, x, y, z, w, d) {
  const p = plane(g, shade, w, d, x, y + 0.009, z)
  p.rotation.x = -pi / 2
  return p
}
function label(g, text, w, h, x, y, z, color = '#fffbdf') {
  const key = text + color
  if (!materials.has(key)) {
    const map = texture(768, 192, (ctx, W, H) => {
      ctx.font = '1000 154px Arial, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = color
      ctx.fillText(text, W / 2, H * 0.56, W - 16)
    })
    materials.set(key, new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }))
  }
  return plane(g, materials.get(key), w, h, x, y, z)
}
function leaves(g, x, y, z, s = 1) {
  for (let k = 0; k < 10; k++) {
    const a = k * 2.4,
      v = 0.14 + rand() * 0.17
    const leaf = ball(
      g,
      [0x287055, 0x529e59, 0x93ba46, 0x7bab36][k % 4],
      0.105 * s,
      v * s,
      0.09 * s,
      x + Math.cos(a) * 0.17 * s,
      y + v * 0.61 * s,
      z + Math.sin(a) * 0.17 * s,
      true,
    )
    leaf.rotation.z = -Math.cos(a) * 0.99
    leaf.rotation.x = Math.sin(a) * 0.99
  }
}
function tree(g, x, z, h) {
  ao(g, x, 0.002, z, 1.6, 1.6)
  cyl(g, 0xd78a5c, 0.5, 0.46, x, 0.23, z, 0.39)
  cyl(g, 0xf1ad75, 0.53, 0.13, x, 0.43, z)
  cyl(g, 0x634435, 0.45, 0.03, x, 0.51, z)
  stick(g, 0x724529, 0.107, [x, 0.5, z], [x, h, z])
  for (let j = 0; j < 6; j++) {
    const a = j * 2.4
    stick(
      g,
      0x724529,
      0.06,
      [x, h - 0.86, z],
      [x + 0.53 * Math.cos(a), h - 0.08, z + 0.53 * Math.sin(a)],
    )
  }
  for (let j = 0; j < 17; j++) {
    const a = j * 2.4,
      b = j / 17,
      r = 0.62 * Math.sin(pi * (0.22 + b * 0.78))
    const s = 0.39 + rand() * 0.26
    const l = ball(
      g,
      [0x34775a, 0x47954f, 0x6ca346, 0x84b441, 0xa6c64a][Math.floor(b * 4 + rand() * 1.05)],
      s,
      s * 1.08,
      s,
      x + r * Math.cos(a),
      h - 0.22 + 1.25 * b,
      z + r * Math.sin(a),
      true,
    )
    l.rotation.y = a
  }
  leaves(g, x, 0.51, z, 1.25)
}
function base(g, s, side = null) {
  const ground = group(g, 0, 0.42, 0)
  const first = side === 1 ? 5 : side === 0 ? 3 : 0,
    last = side === -1 ? 3 : side === 0 ? 5 : 8
  const depth = ((last - first) * 8.7) / 8,
    z = ((last + first - 8) * 8.7) / 16
  box(ground, 0xad6140, 10.29, 0.66, depth - 0.1, 0, -0.51, z, 0.16)
  box(ground, 0xda9159, 10.4, 0.42, depth, 0, -0.43, z, 0.13)
  box(ground, 0xffcc81, 10.41, 0.06, depth + 0.01, 0, -0.3, z)
  box(ground, 0xe2caaa, 10.4, 0.24, depth, 0, -0.14, z, 0.09)
  for (let i = 0; i < 10; i++)
    for (let j = first; j < last; j++) {
      box(
        ground,
        [0xf7e5c8, 0xf2dbbd, 0xfbe8ca][Math.floor(rand() * 3)],
        1.025,
        0.075,
        1.068,
        (i - 4.5) * 1.038,
        -0.038,
        (j - 3.5) * 1.083,
        0.018,
      )
    }
  const p = group(ground, 0, 0, -0.34)
  for (const [l, back, r, edge] of s.ground.rects) {
    const b = Math.max(back, z - depth / 2 + 0.34),
      t = Math.min(edge, z + depth / 2 + 0.34)
    if (t - b < 0.001) continue
    box(p, 0xc48657, r - l, 0.07, t - b, (l + r) / 2, 0.005, (b + t) / 2)
    const count = Math.ceil((t - b) / 0.35),
      step = (t - b) / count
    for (let j = 0; j < count; j++)
      box(
        p,
        j % 3 ? 0xf5c891 : 0xe8b982,
        r - l,
        0.044,
        step - 0.009,
        (l + r) / 2,
        0.044,
        b + (j + 0.5) * step,
        0.008,
      )
  }
  if (side === null) street(p)
  else
    for (const x of side === 1
      ? [-3.91, 4.56, 3.93, 3.04, -4.86]
      : side === -1
        ? [-4.25, 4.18]
        : [-4.26, 4.36])
      street(p, { x })
  if (side === null || side === 1) markings(p, s)
}
function street(p, i) {
  if (!i || i.x === -4.25) tree(p, -4.25, -1.45, 2.14)
  if (!i || i.x === 4.18) tree(p, 4.18, -2.43, 2.84)
  for (let x of [-4.26, 4.36]) {
    if (i && i.x !== x) continue
    box(p, 0xd9734b, 0.84, 0.46, 1.96, x, 0.23, 0.56, 0.08)
    box(p, 0xffaa72, 0.9, 0.115, 2.03, x, 0.46, 0.56)
    for (let j = 0; j < 5; j++) leaves(p, x, 0.51, j * 0.38 - 0.19, 1.28)
  }
  // Pavement sign, lamp and miniature kerb.
  if (!i || i.x === -3.91) {
    const board = group(p, -3.91, 0, 3.34)
    board.rotation.y = 0.27
    for (let j of [-1, 1]) box(board, timber, 0.94, 1.29, 0.085, 0, 0.66, j * 0.2).rotation.x = -j * 0.34
    const face = group(board, 0, 0.66, 0.26)
    face.rotation.x = -0.34
    box(face, 0x21423d, 0.78, 1.09, 0.04)
    label(face, 'OPEN', 0.72, 0.21, 0, 0.24, 0.024)
    for (let j = 0; j < 3; j++)
      box(face, cream, 0.46 - j * 0.065, 0.023, 0.026, 0, -j * 0.134 - 0.04, 0.021, 0)
    ao(p, -3.91, 0, 3.34, 1.9, 1.6)
  }
  if (!i || i.x === 4.56) {
    const lamp = group(p, 4.56, 0, 2.43)
    cyl(lamp, dark, 0.215, 0.23, 0, 0.13, 0, 0.26)
    cyl(lamp, dark, 0.059, 3.02, 0, 1.54, 0, 0.085)
    cyl(lamp, brass, 0.113, 0.09, 0, 2.96, 0)
    ball(lamp, 0xffe79a, 0.29, 0.36, 0.29, 0, 3.34, 0)
    cyl(lamp, dark, 0.13, 0.25, 0, 3.68, 0, 0.39)
    ball(lamp, dark, 0.08, 0.12, 0.08, 0, 3.84, 0)
    ao(p, 4.56, 0, 2.43, 1, 1)
  }
  for (let [x, z] of [
    [3.93, 3.97],
    [3.04, 4.07],
    [-4.86, 2.1],
  ]) {
    if (i && i.x !== x) continue
    ao(p, x, 0, z, 0.91, 0.91)
    box(p, red, 0.45, 0.08, 0.45, x, 0.04, z)
    cyl(p, red, 0.052, 0.52, x, 0.33, z, 0.2)
    cyl(p, white, 0.103, 0.11, x, 0.38, z, 0.135)
  }
}
function markings(p, s, tile) {
  const within = (x, z) =>
    !tile || (Math.abs(x - tile.x) < tile.w / 2 && Math.abs(z - tile.z) < tile.l / 2)
  for (let k = 0; k < 18; k++)
    if (within((k - 8.5) * 0.57, 4.53))
      box(p, k % 2 ? white : s.accent, 0.565, 0.12, 0.235, (k - 8.5) * 0.57, 0.05, 4.53, 0.02)
  for (const [x, z] of s.ground.posts)
    if (z > 1.8 && within(x, 2.8))
      for (let j = 0; j < 2; j++)
        box(p, s.accent, 0.44, 0.016, 0.09, x, 0.02, 2.76 + j * 0.168, 0.006).rotation.y = 0.0
}

function paving(g, i, s) {
  const { x, z, w, l } = i
  box(g, 0xad6140, w - 0.015, 0.64, l - 0.015, 0, -0.098, 0, 0.04)
  box(g, 0xda9159, w, 0.42, l, 0, -0.01, 0, 0.035)
  box(g, 0xffcc81, w, 0.055, l, 0, 0.12, 0)
  box(g, 0xe2caaa, w, 0.24, l, 0, 0.28, 0, 0.028)
  for (const a of [-1, 1])
    for (const b of [-1, 1])
      box(
        g,
        [0xf7e5c8, 0xf2dbbd, 0xfbe8ca][Math.floor(rand() * 3)],
        w / 2 - 0.013,
        0.075,
        l / 2 - 0.013,
        (a * w) / 4,
        0.382,
        (b * l) / 4,
        0.018,
      )
  const p = group(g, -x, 0.42, -z)
  markings(p, s, i)
  i.onWood = s.ground.rects.some(([a, b, c, d]) => x >= a && x <= c && z >= b && z <= d)
  for (const [left, back, right, front] of s.ground.rects) {
    const a = Math.max(left, x - w / 2),
      b = Math.max(back, z - l / 2),
      c = Math.min(right, x + w / 2),
      d = Math.min(front, z + l / 2)
    if (c - a < 0.01 || d - b < 0.01) continue
    box(p, 0xc48657, c - a, 0.07, d - b, (a + c) / 2, 0.005, (b + d) / 2)
    const n = Math.ceil((d - b) / 0.35),
      step = (d - b) / n
    for (let j = 0; j < n; j++)
      box(
        p,
        j % 3 ? 0xf5c891 : 0xe8b982,
        c - a - 0.008,
        0.044,
        step - 0.009,
        (a + c) / 2,
        0.044,
        b + (j + 0.5) * step,
        0.007,
      )
  }
}
function post(g) {
  box(g, 0xf5b766, 0.509, H - 0.06, 0.509, 0, 0, 0, 0.039)
  for (let k = 0; k < 4; k++) {
    const side = group(g)
    side.rotation.y = (k * pi) / 2
    for (let j = 0; j < 7; j++) {
      const h = 0.13 + rand() * 0.79
      box(
        side,
        j % 2 ? 0xe7a359 : 0xffcb7f,
        0.009 + rand() * 0.014,
        h,
        0.003,
        (j - 3) * 0.061,
        (rand() - 0.5) * (1.98 - h),
        0.255,
        0,
      )
    }
    for (const d of [-1, 1])
      for (const u of [-1, 1])
        cyl(side, 0xf1ae55, 0.031, 0.016, u * 0.156, d * 1.087, 0.279, 0.031, 8).rotation.x = pi / 2
  }
  for (let d of [-1, 1]) {
    box(g, 0x6a4140, 0.531, 0.18, 0.531, 0, d * 1.117, 0)
    box(g, 0xba6d37, 0.55, 0.115, 0.55, 0, d * 1.041, 0, 0.016)
    box(g, 0xffdb92, 0.528, 0.044, 0.528, 0, d * 0.961, 0, 0.012)
  }
  ao(g, 0, -H / 2 + 0.072, 0, 1.18, 1.18)
}
// Deep eaves, bronze fascia and planted balconies follow the actual slab edges.
function crownTrim(g, i, s) {
  for (const { vertical, k, lo, hi, sign } of i.deck.edges) {
    const len = hi - lo
    const at = group(g, vertical ? k : (hi + lo) / 2, 0, vertical ? (hi + lo) / 2 : k)
    if (vertical) at.rotation.y = -pi / 2
    box(at, 0x123f46, len, 0.115, 0.13, 0, -0.137, 0, 0.009)
    box(at, brass, len, 0.036, 0.143, 0, -0.075, 0, 0.006)
    if (vertical || sign < 0 || k < 1.6 || i.f === s.floors - 1) continue
    if (len < 1.15 || (i.f === 2 && len < 1.5)) continue
    const bed = group(at, 0, 0.29, -0.04)
    const span = Math.min(len - 0.21, 1.62)
    box(bed, 0xbc6245, span, 0.25, 0.29, 0, 0, 0, 0.036)
    box(bed, 0xffcf8d, span + 0.06, 0.055, 0.325, 0, 0.095, 0, 0.01)
    for (let j = 0; j < 8; j++) {
      const u = (span * (j - 3.5)) / 8
      ball(
        bed,
        [0x487f55, 0x88af47, 0x639949][j % 3],
        0.139,
        0.09 + 0.09 * rand(),
        0.14,
        u,
        0.18,
        0,
        true,
      )
      if (j % 3 === 0) ball(bed, j === 0 ? red : brass, 0.055, 0.055, 0.055, u, 0.27, 0.097, true)
    }
  }
  if (i.f === 0) {
    for (const dir of [-1, 1]) {
      const awning = group(g, dir * 1.52, -0.3, 2.32)
      for (let j = 0; j < 9; j++) {
        const x = (j - 4) * 0.292
        const c = j % 2 ? 0xffedc2 : 0x167576
        box(awning, c, 0.294, 0.073, 0.74, x, 0, 0.09, 0.012).rotation.x = 0.29
        box(awning, c, 0.294, 0.17, 0.069, x, -0.17, 0.44, 0.018)
      }
    }
  }
  if (i.f === s.floors - 1) {
    for (const dir of [-1, 1]) {
      const mast = group(g, dir * 2.41, 0.218, -2.13)
      cyl(mast, 0x274449, 0.049, 1.62, 0, 0.81, 0)
      ball(mast, brass, 0.094, 0.094, 0.094, 0, 1.66, 0)
      for (let j = 0; j < 3; j++)
        box(mast, j === 1 ? cream : 0xdf5734, 0.78, 0.15, 0.064, -dir * 0.4, 1.48 - j * 0.15, 0)
    }
  }
}
function plank(g, s, [l, b, r, t]) {
  const x = (l + r) / 2,
    z = (b + t) / 2,
    w = r - l,
    d = t - b
  box(g, s.color, w, D, d, x, 0, z, 0.044)
  box(g, cream, w + 0.006, 0.1, d + 0.006, x, 0.13, z, 0.014)
  box(g, 0xffdaa0, w, 0.06, d, x, 0.19, z, 0.01)
  box(g, 0xffdfab, w - 0.12, 0.034, d - 0.12, x, -0.212, z, 0.009)
  const count = Math.ceil(d / 0.38)
  for (let j = 1; j < count; j++) {
    const at = b + (j * d) / count
    box(g, 0xecba86, w - 0.09, 0.01, 0.013, x, 0.221, at, 0)
    box(g, 0xdba76b, w - 0.13, 0.012, 0.014, x, -0.232, at, 0)
  }
  const n = Math.ceil(w / 2.5)
  for (let j = 0; j < n; j++) {
    const at = l + ((j + 0.5) * w) / n
    box(g, 0x8f563b, 0.123, 0.092, d - 0.17, at, -0.26, z, 0.013)
    box(g, 0xbb7c48, 0.135, 0.021, d - 0.16, at, -0.309, z, 0.006)
  }
}
function deck(g, i, s) {
  if (s.sign === 'APEX') crownTrim(g, i, s)
  const roof = i.f === s.floors - 1
  if (!i.tiles) for (const rect of i.deck.rects) plank(g, s, rect)
  if (!['CAFÉ', 'MILL', 'CLUB', 'LAB'].includes(s.sign)) {
    for (const { vertical, k, lo, hi, sign } of i.deck.edges) {
      const edge = group(
        g,
        vertical ? k - sign * 0.065 : (hi + lo) / 2,
        0,
        vertical ? (hi + lo) / 2 : k - sign * 0.065,
      )
      edge.rotation.y = vertical ? pi / 2 : 0
      const len = hi - lo
      box(edge, s.color, len, 0.14, 0.114, 0, 0.278, 0, 0.017)
      if (!roof && !vertical && sign > 0 && k > 2 && s.sign !== 'PORT') continue
      const h = roof ? 0.54 : 0.828,
        n = Math.max(1, Math.ceil(len / 0.68))
      box(edge, roof ? brass : s.color, len, 0.065, 0.085, 0, h, 0, 0.012)
      for (let j = 0; j <= n; j++)
        cyl(
          edge,
          s.color,
          0.028,
          h - 0.27,
          (j / n - 0.5) * (len - 0.06),
          0.27 + (h - 0.27) / 2,
          0,
          0.028,
          8,
        )
    }
    if (roof) {
      const [x, w] = {
        BOOKS: [-1.48, 3.14],
        HOTEL: [1.42, 3.04],
        PORT: [0, 2.89],
        ART: [-2.35, 2.15],
        SKY: [0.82, 2.64],
        APEX: [0, 2.98],
      }[s.sign]
      const sign = group(g, x, 0.24, 2.46)
      box(sign, s.color, w, 0.85, 0.22, 0, 0, 0, 0.085)
      box(sign, brass, w - 0.11, 0.731, 0.021, 0, 0, 0.111, 0.008)
      box(sign, s.color, w - 0.18, 0.664, 0.024, 0, 0, 0.132, 0.009)
      label(sign, s.sign, w - 0.37, 0.579, 0, 0, 0.147)
      if (s.sign === 'BOOKS') {
        for (let j = 0; j < 10; j++) {
          const c = j % 2 ? cream : s.accent
          box(g, c, 0.371, 0.084, 0.69, -3.26 + j * 0.37, -0.24, 2.7, 0.014).rotation.x = 0.32
          box(g, c, 0.371, 0.187, 0.089, -3.26 + j * 0.37, -0.43, 3, 0.028)
        }
      }
      if (s.sign === 'ART') {
        const art = group(g, 2.25, 0.21, 1.32)
        box(art, s.color, 1.33, 0.25, 0.92, 0, 0.115, 0)
        tor(art, brass, 0.615, 0.119, 0, 0.838, 0).rotation.y = 0.47
        ball(art, red, 0.36, 0.36, 0.36, 0.12, 0.77, 0.075, true)
      }
      if (s.sign === 'PORT') {
        for (const dir of [-1, 1]) {
          const mast = group(g, dir * 3.24, 0.218, -1.84)
          cyl(mast, dark, 0.048, 1.65, 0, 0.82, 0)
          for (let j = 0; j < 3; j++)
            box(mast, j === 1 ? white : s.accent, 0.84, 0.18, 0.068, -dir * 0.44, 1.49 - j * 0.17, 0)
        }
      }
    }
    return
  }
  if (roof) {
    for (let j of [-1, 1]) {
      box(g, s.color, W, 0.22, 0.16, 0, 0.31, j * 2.341)
      box(g, s.color, 0.16, 0.22, L, j * 3.52, 0.31, 0)
    }
    const sign = group(g, 0, 0.29, 2.47)
    box(sign, s.color, 3.34, 0.97, 0.25, 0, 0, 0, 0.11)
    box(sign, brass, 3.19, 0.83, 0.024, 0, 0, 0.13, 0.01)
    box(sign, s.color, 3.115, 0.756, 0.026, 0, 0, 0.145, 0.01)
    label(sign, s.sign, 2.59, 0.67, 0, 0, 0.162)
    for (let j = 0; j < 4; j++)
      for (let a of [-1, 1]) ball(g, 0xffda69, 0.064, 0.064, 0.064, a * (1.94 + j * 0.42), 0.045, 2.44)
    if (s.sign === 'CLUB') {
      // Keep the trophy lane and all nine target posts unobstructed.
      for (const d of [-1, 1]) {
        cyl(g, brass, 0.038, 1.42, d * 3.16, 0.93, -1.77)
        for (let j = 0; j < 3; j++)
          box(
            g,
            [s.accent, cream, s.color][j],
            0.878,
            0.177,
            0.047,
            d * 2.709,
            1.51 - 0.173 * j,
            -1.77,
            0.006,
          )
        ball(g, brass, 0.079, 0.079, 0.079, d * 3.16, 1.674, -1.77)
      }
    }
    if (s.sign === 'MILL') {
      for (let j of [-1, 1]) {
        const stack = group(g, j * 2.93, 0.22, -1.85)
        cyl(stack, dark, 0.28, 0.19, 0, 0.11, 0, 0.37)
        for (let n = 0; n < 6; n++)
          cyl(stack, n % 2 ? red : white, 0.217, 0.276, 0, 0.314 + n * 0.274, 0, 0.217)
        cyl(stack, dark, 0.263, 0.119, 0, 1.88, 0)
        cyl(stack, 0x111923, 0.17, 0.015, 0, 1.946, 0)
      }
    }
    if (!['CAFÉ', 'BOOKS'].includes(s.sign)) {
      for (const k of [-1, 1]) {
        for (let n = 0; n < 7; n++) {
          box(
            g,
            n % 2 ? s.accent : cream,
            0.258,
            0.195,
            0.082,
            k * (1.87 + n * 0.255),
            -0.093,
            2.455,
            0.009,
          )
        }
      }
    } else
      for (let j = 0; j < 19; j++) {
        const x = (j - 9) * 0.38,
          c = j % 2 ? white : s.accent
        box(g, c, 0.384, 0.091, 0.87, x, -0.24, 2.79, 0.019).rotation.x = 0.37
        box(g, c, 0.382, 0.216, 0.086, x, -0.47, 3.183, 0.041)
        cyl(g, c, 0.19, 0.09, x, -0.515, 3.18, 0.19, 18).rotation.x = pi / 2
      }
  } else {
    for (let k of [-1, 1]) {
      for (let j of [0, 1, 2, 3, 4]) cyl(g, s.color, 0.034, 0.68, k * 3.53, 0.56, -2.22 + j * 1.1)
      box(g, s.color, 0.093, 0.076, 4.53, k * 3.53, 0.9, 0)
      box(g, s.color, 2.8, 0.07, 0.085, k * 1.68, 0.83, 2.319)
      for (let j of [0.32, 1.01, 1.72, 2.42, 3.06]) cyl(g, s.color, 0.032, 0.61, k * j, 0.52, 2.32)
    }
    if (!i.f)
      for (let k of [-1, 1]) {
        for (let j = 0; j < 8; j++) {
          const x = k * (0.28 + j * 0.36),
            y = -0.25 - 0.24 * Math.sin((j / 7) * pi)
          if (j)
            stick(
              g,
              dark,
              0.015,
              [x - 0.36 * k, -0.25 - 0.24 * Math.sin(((j - 1) / 7) * pi), 2.36],
              [x, y, 2.36],
            )
          ball(g, 0xffdc74, 0.075, 0.098, 0.075, x, y - 0.073, 2.36)
        }
      }
  }
}
// Models are built around the existing rigid body centre. The feet align to
// the floor, and counter tops stay level with the separately simulated mugs.
function furnishing(g, i, s) {
  const {
    w,
    h,
    l,
    decor: { style },
  } = i
  const brown = 0x844931,
    aqua = 0x2fa89d,
    blue = 0x305888,
    gold = 0xffac21,
    jade = 0x28805a
  const accent = [s.accent, aqua, 0xdd583b, blue][(i.id + i.room) % 4]
  const base = -h / 2
  if (i.kind === 'mug') {
    if (style === 'pencils') {
      cyl(g, blue, 0.076, 0.114, 0, -0.043, 0, 0.064)
      for (let j = -2; j <= 2; j++) {
        const pencil = group(g, j * 0.023, 0.049, 0)
        pencil.rotation.z = -j * 0.11
        cyl(pencil, [gold, red, green, white, aqua][j + 2], 0.01, 0.091, 0, 0, 0, 0.01, 6)
        cyl(pencil, 0xe0b67f, 0.001, 0.023, 0, 0.057, 0, 0.01, 6)
      }
    } else if (style === 'succulent') {
      cyl(g, 0xc75b42, 0.081, 0.091, 0, -0.057, 0, 0.056)
      cyl(g, cream, 0.087, 0.022, 0, -0.012, 0)
      leaves(g, 0, 0, 0, 0.32)
    } else if (style === 'tea') {
      cyl(g, 0xf6a229, 0.081, 0.182, 0, -0.011, 0, 0.067)
      cyl(g, white, 0.085, 0.019, 0, 0.073, 0)
      cyl(g, 0xffef52, 0.044, 0.021, 0.043, 0.074, 0.043).rotation.x = 1.57
    } else {
      ball(g, 0x67c5ba, 0.081, 0.075, 0.081, 0, -0.027, 0)
      cyl(g, 0x348f94, 0.037, 0.083, 0, 0.06, 0)
      cyl(g, cream, 0.046, 0.019, 0, 0.096, 0)
    }
    return
  }
  if (i.kind === 'lamp') {
    cyl(g, dark, 0.017, 0.22, 0, 0.128, 0)
    if (style === 'lantern') {
      ball(g, 0xffae58, 0.198, 0.159, 0.198, 0, -0.016, 0)
      for (const y of [-0.124, -0.07, -0.016, 0.038, 0.092])
        cyl(g, 0xffde88, Math.sqrt(0.04 - (y + 0.016) ** 2 * 1.54), 0.013, 0, y, 0)
      for (const y of [-0.175, 0.142]) cyl(g, brown, 0.082, 0.04, 0, y, 0)
    } else if (style === 'orb') {
      ball(g, 0xffefac, 0.132, 0.132, 0.132, 0, 0, 0)
      tor(g, brass, 0.213, 0.02, 0, 0, 0).rotation.set(1.17, 0, 0.3)
      tor(g, brass, 0.19, 0.014, 0, 0, 0).rotation.y = 0.65
    } else {
      cyl(g, dark, 0.069, 0.116, 0, 0.071, 0)
      cyl(g, s.color, 0.096, 0.134, 0, -0.027, 0, 0.247)
      cyl(g, brass, 0.254, 0.021, 0, -0.096, 0)
      ball(g, cream, 0.121, 0.084, 0.121, 0, -0.102, 0)
    }
    return
  }
  ao(g, 0, base + 0.014, 0, w * 1.7, l * 1.7)
  if (style === 'flowerbox') {
    box(g, s.color, 1.63, 0.33, 0.65, 0, base + 0.165, 0, 0.05)
    box(g, cream, 1.66, 0.08, 0.692, 0, base + 0.31, 0, 0.02)
    for (let j = -2; j <= 2; j++) {
      const x = j * 0.304
      ball(g, green, 0.216, 0.142, 0.239, x, 0.018, 0, true)
      for (const dir of [-1, 1]) {
        const y = 0.175 + 0.053 * Math.cos(j * 7 + dir)
        const flower = group(g, x + 0.069 * dir, y, dir * 0.138)
        const color = [0xf34d30, white, gold, 0xff86a4][(j + 4 + i.room + dir) % 4]
        for (let k = 0; k < 5; k++)
          ball(
            flower,
            color,
            0.057,
            0.05,
            0.055,
            0.073 * Math.cos(k * 1.257),
            0.073 * Math.sin(k * 1.257),
            0,
            true,
          )
        ball(flower, gold, 0.047, 0.047, 0.058, 0, 0, 0.025 * dir, true)
      }
    }
    return
  }
  if (style === 'globe' || style === 'sculpture') {
    cyl(g, brown, 0.288, 0.085, 0, base + 0.044, 0)
    cyl(g, brass, 0.054, 0.318, 0, -0.317, 0, 0.079)
    if (style === 'globe') {
      const globe = group(g, 0, 0.156, 0)
      globe.rotation.z = -0.35
      tor(globe, brass, 0.342, 0.019, 0, 0, 0)
      ball(globe, 0x398ec1, 0.291, 0.291, 0.291, 0, 0, 0)
      for (let j = 0; j < 8; j++) {
        const a = j * 2.4,
          lat = 0.93 * Math.sin(j * 1.55)
        const island = group(globe)
        island.rotation.set(-lat, a, 0, 'YXZ')
        ball(island, 0x96c95d, 0.108, 0.122, 0.045, 0, 0, 0.27, true)
        ball(island, 0xbdde83, 0.086, 0.068, 0.038, 0.061, 0.082, 0.259, true)
      }
    } else {
      box(g, s.color, 0.5, 0.289, 0.45, 0, -0.323, 0, 0.018)
      tor(g, brass, 0.277, 0.059, 0, 0.144, 0).rotation.y = 0.39
      ball(g, red, 0.165, 0.165, 0.165, -0.089, 0.088, 0.061, true)
      ball(g, blue, 0.075, 0.075, 0.075, 0.12, 0.288, 0.056, true)
    }
    return
  }
  if (i.kind === 'pot') {
    const glaze = style === 'orange' ? 0xefe2b0 : style === 'sunflower' ? blue : 0xd65e45
    cyl(g, glaze, 0.286, 0.341, 0, base + 0.17, 0, 0.198)
    cyl(g, cream, 0.301, 0.068, 0, -0.223, 0)
    cyl(g, brown, 0.267, 0.024, 0, -0.18, 0)
    if (style === 'orange') {
      cyl(g, brown, 0.045, 0.43, 0, 0.027, 0, 0.072)
      for (let j = 0; j < 6; j++) {
        const a = j * 2.4
        ball(
          g,
          j % 2 ? jade : 0x67a63c,
          0.22,
          0.197,
          0.22,
          0.134 * Math.cos(a),
          0.224 + 0.108 * Math.sin(j * 1.59),
          0.127 * Math.sin(a),
          true,
        )
      }
      for (let j = 0; j < 10; j++) {
        const a = j * 2.4
        ball(
          g,
          0xff8318,
          0.073,
          0.078,
          0.073,
          Math.cos(a) * 0.293,
          0.219 + 0.156 * Math.sin(j * 1.43),
          Math.sin(a) * 0.293,
        )
      }
    } else if (style === 'cactus') {
      for (const dir of [-1, 0, 1]) {
        const x = dir * 0.218,
          y = dir === 0 ? 0.121 : dir === 1 ? 0.038 : -0.004
        if (dir) stick(g, jade, 0.084, [0, -0.1, 0], [x, y - 0.064, 0])
        const r = dir ? 0.092 : 0.138
        ball(g, jade, r, dir ? 0.172 : 0.34, r, x, y, 0)
        for (const d of [-1, 1])
          ball(g, 0x8dbb55, 0.023, dir ? 0.125 : 0.262, 0.025, x + d * r * 0.5, y, r * 0.83, true)
      }
      for (let j = 0; j < 6; j++)
        ball(g, 0xff567d, 0.047, 0.064, 0.043, 0.059 * Math.cos(j), 0.45, 0.059 * Math.sin(j), true)
      ball(g, gold, 0.04, 0.043, 0.038, 0, 0.495, 0)
    } else {
      for (let j = -1; j <= 1; j++) {
        const x = j * 0.214,
          y = j === 0 ? 0.346 : 0.152 + 0.043 * j
        stick(g, jade, 0.019, [0, -0.211, 0], [x, y, 0])
        ball(g, green, 0.063, 0.131, 0.045, x - 0.066, y - 0.185, 0, true).rotation.z = 0.82
        const flower = group(g, x, y, 0)
        flower.rotation.y = 0.32 + j * 0.36
        for (let k = 0; k < 9; k++) {
          const a = (k * 2 * pi) / 9
          ball(
            flower,
            k % 2 ? gold : 0xffd532,
            0.048,
            0.085,
            0.032,
            0.088 * Math.sin(a),
            0.088 * Math.cos(a),
            0,
            true,
          ).rotation.z = -a
        }
        ball(flower, brown, 0.077, 0.077, 0.045, 0, 0, 0)
      }
    }
    return
  }
  if (i.kind === 'stool') {
    if (style === 'pouf') {
      box(g, brown, 0.475, 0.137, 0.475, 0, -0.26, 0)
      box(g, accent, 0.566, 0.386, 0.566, 0, -0.035, 0, 0.082)
      box(g, cream, 0.586, 0.049, 0.586, 0, 0.134, 0, 0.018)
      box(g, accent, 0.6, 0.182, 0.6, 0, 0.238, 0, 0.075)
      for (const d of [-1, 1])
        for (const k of [-1, 1]) ball(g, cream, 0.024, 0.011, 0.024, d * 0.115, 0.328, k * 0.115, true)
    } else {
      const spool = style === 'spool'
      cyl(g, brown, 0.297, 0.064, 0, -0.292, 0)
      cyl(g, spool ? dark : timber, 0.211, 0.527, 0, 0, 0, spool ? 0.211 : 0.262)
      for (let j = 0; j < 7; j++)
        cyl(
          g,
          spool ? 0x347978 : 0xf1ba6c,
          spool ? 0.228 : 0.267 - 0.007 * j,
          0.048,
          0,
          -0.225 + j * 0.072,
          0,
        )
      cyl(g, spool ? timber : cream, 0.299, 0.082, 0, 0.284, 0)
      if (spool) cyl(g, brown, 0.065, 0.018, 0, 0.323, 0)
    }
    return
  }
  if (i.kind === 'table') {
    if (style === 'bistro') {
      cyl(g, s.color, 0.331, 0.056, 0, base + 0.04, 0, 0.389)
      cyl(g, brass, 0.06, 0.92, 0, -0.02, 0, 0.105)
      cyl(g, s.color, 0.246, 0.109, 0, 0.391, 0, 0.152)
      for (let j = 0; j < 16; j++)
        cyl(g, brass, 0.093, 0.081, 0.405 * Math.sin((j * pi) / 8), 0.46, 0.405 * Math.cos((j * pi) / 8))
      cyl(g, cream, 0.445, 0.079, 0, 0.5, 0)
    } else {
      for (const x of [-0.38, 0.38])
        for (const z of [-0.38, 0.38]) stick(g, brown, 0.044, [x, base, z], [x * 0.84, 0.448, z * 0.84])
      box(g, timber, 0.985, 0.119, 0.984, 0, 0.468, 0)
      if (style === 'chess') {
        for (let j = 0; j < 8; j++)
          for (let k = 0; k < 8; k++)
            box(
              g,
              (j + k) % 2 ? dark : cream,
              0.111,
              0.019,
              0.111,
              (k - 3.5) * 0.11,
              0.53,
              (j - 3.5) * 0.11,
              0,
            )
        for (const dir of [-1, 1])
          for (let j = 0; j < 5; j++) {
            const x = (j - 2.5) * 0.11,
              z = (j % 2 ? 2.5 : 3.5) * 0.11 * dir,
              c = dir > 0 ? white : 0x673326
            cyl(g, c, 0.019, 0.068, x, 0.574, z, 0.042, 8)
            ball(g, c, 0.032, 0.032, 0.032, x, 0.618, z, true)
          }
      } else {
        box(g, blue, 0.846, 0.013, 0.694, 0, 0.533, 0, 0)
        for (let j = -1; j < 2; j++) {
          box(g, cream, 0.665, 0.004, 0.012, 0, 0.541, j * 0.212, 0)
          box(g, cream, 0.013, 0.004, 0.428, j * 0.327, 0.541, 0, 0)
        }
        cyl(g, cream, 0.061, 0.875, 0, 0.584, -0.377).rotation.z = pi / 2
      }
    }
    return
  }
  if (style === 'crate') {
    box(g, 0xb7753c, 1.48, 1.22, 1.38)
    for (const d of [-1, 1]) {
      box(g, 0xe4a05b, 0.152, 1.31, 1.475, d * 0.668, 0, 0)
      box(g, 0xf3b867, 1.57, 0.132, 1.468, 0, d * 0.578, 0)
      box(g, 0xedac64, 1.48, 0.16, 0.052, 0, 0, d * 0.709).rotation.z = d * 0.659
      box(g, 0x856142, 0.056, 1.29, 1.479, d * 0.444, 0, 0, 0.009)
    }
    return
  }
  const big = i.kind === 'case'
  const depth = big ? 1.39 : 0.831
  const inset = style === 'aquarium' ? 0.19 : style === 'pastry' ? 0.13 : 0
  const front = depth / 2 - inset
  const casing =
    style === 'radio' || style === 'television' ? brown : style === 'drawers' ? red : s.color
  box(g, casing, w - 0.05, h - 0.07, depth - inset, 0, -0.025, -inset / 2, 0.052)
  if (inset) {
    box(g, casing, w - 0.05, 0.113, depth, 0, -h / 2 + 0.061, 0, 0.019)
    for (const d of [-1, 1])
      box(g, casing, 0.068, h - 0.103, depth, d * (w / 2 - 0.062), -0.015, 0, 0.018)
  }
  box(g, 0xffcf83, w, 0.069, depth + 0.038, 0, h / 2 - 0.034, 0, 0.014)
  if (style === 'catalog' || style === 'drawers') {
    const cols = big ? 1 : 4,
      rows = big ? 4 : 3
    for (let x = 0; x < cols; x++)
      for (let y = 0; y < rows; y++) {
        const a = (w - 0.19) / cols,
          b = (h - 0.229) / rows,
          dx = a * (x - (cols - 1) / 2),
          dy = b * (y - (rows - 1) / 2)
        box(g, big ? 0xc63927 : timber, a - 0.026, b - 0.026, 0.034, dx, dy, front, 0.007)
        box(g, big ? dark : brass, big ? 1.11 : 0.158, 0.057, 0.061, dx, dy, front + 0.019, 0.009)
        if (!big) box(g, cream, 0.117, 0.039, 0.013, dx, dy, front + 0.052, 0.002)
      }
  } else if (style === 'television' || style === 'radio') {
    if (big) {
      box(g, dark, 1.05, 0.93, 0.111, -0.147, 0, front, 0.047)
      box(g, 0x93cec6, 0.92, 0.803, 0.142, -0.147, 0, front, 0.065)
      for (let j = 0; j < 5; j++)
        box(
          g,
          [cream, gold, aqua, red, blue][j],
          0.142,
          0.462,
          0.012,
          (j - 2) * 0.142 - 0.147,
          0.03,
          front + 0.073,
          0.004,
        )
      for (const d of [-1, 1])
        cyl(g, brass, 0.083, 0.1, 0.518, d * 0.165 + 0.082, front).rotation.x = pi / 2
    } else {
      for (const d of [-1, 1]) {
        cyl(g, dark, 0.396, 0.075, d * 0.51, -0.04, front).rotation.x = pi / 2
        cyl(g, 0x42525b, 0.283, 0.085, d * 0.51, -0.04, front).rotation.x = pi / 2
        cyl(g, brass, 0.11, 0.091, d * 0.51, -0.04, front).rotation.x = pi / 2
      }
      box(g, cream, 0.42, 0.093, 0.048, 0, 0.426, front, 0.012)
    }
  } else if (style === 'aquarium') {
    box(g, 0x42c3ca, w - 0.18, h - 0.261, 0.052, 0, 0, front)
    for (let j = 0; j < 14; j++)
      ball(g, j % 2 ? cream : brass, 0.079, 0.058, 0.053, (j - 6.5) * 0.124, -0.399, front + 0.025, true)
    for (let j = -1; j <= 1; j++) {
      const dx = 0.475 * j,
        dy = 0.122 * Math.cos(3 * j) + 0.066
      ball(g, j ? 0xff7541 : gold, 0.164, 0.093, 0.041, dx, dy, front + 0.055, true)
      ball(g, 0xffbf56, 0.081, 0.107, 0.035, dx - 0.159, dy, front + 0.049, true)
      ball(g, dark, 0.022, 0.022, 0.012, dx + 0.094, dy + 0.02, front + 0.09)
      for (let k = 1; k <= 3; k++)
        ball(
          g,
          white,
          0.019,
          0.019,
          0.013,
          dx + 0.169 + 0.022 * (k % 2),
          dy + k * 0.061,
          front + 0.037,
          true,
        )
    }
    for (const x of [-0.72, 0.68]) leaves(g, x, -0.388, front, 0.61)
  } else if (style === 'pastry') {
    box(g, brown, w - 0.191, h - 0.245, 0.033, 0, 0, front)
    for (const y of [-0.36, 0.04]) {
      box(g, cream, w - 0.145, 0.052, 0.153, 0, y, front)
      for (let j = -2; j <= 2; j++) {
        const x = j * 0.327
        cyl(g, 0xe99446, 0.128, 0.128, x, y + 0.09, front, 0.096)
        ball(g, j % 2 ? white : 0xffc1ba, 0.122, 0.081, 0.108, x, y + 0.164, front)
        ball(g, red, 0.044, 0.047, 0.041, x, y + 0.235, front, true)
      }
    }
  }
}
function prop(g, i, s) {
  if (i.decor) return furnishing(g, i, s)
  if (i.kind === 'lamp') {
    cyl(g, dark, 0.019, 0.18, 0, 0.158, 0)
    ball(g, 0xffdc79, 0.123, 0.099, 0.123, 0, -0.083, 0)
    cyl(g, brass, 0.075, 0.145, 0, 0.015, 0, 0.256)
    return
  }
  const { kind, w, h, l } = i
  ao(g, 0, -h / 2 + 0.017, 0, w * 1.85, l * 1.8)
  switch (kind) {
    case 'crate':
      box(g, 0xd88a42, 0.88, 0.88, 0.88, 0, 0, 0, 0.034)
      for (const k of [-1, 1]) {
        box(g, dark, 0.09, 0.93, 0.93, k * 0.29, 0, 0, 0.013)
        box(g, brass, 0.69, 0.08, 0.925, 0, k * 0.34, 0, 0.01)
        box(g, brass, 0.925, 0.08, 0.89, 0, k * 0.34, 0, 0.01)
      }
      box(g, cream, 0.36, 0.32, 0.94, 0, 0, 0, 0.01)
      label(g, '+6', 0.31, 0.21, 0, 0, 0.474, '#402a1e')
      break
    case 'mug':
      cyl(g, white, 0.097, 0.196, 0, 0, 0, 0.075)
      cyl(g, 0x603b2f, 0.084, 0.012, 0, 0.096, 0)
      tor(g, cream, 0.049, 0.013, 0.094, 0.006, 0)
      break
    case 'book':
      box(g, cream, 0.466, 0.119, 0.351)
      for (const y of [-0.06, 0.06]) box(g, red, 0.5, 0.02, 0.37, 0, y, 0, 0.006)
      box(g, red, 0.498, 0.138, 0.036, 0, 0, 0.177)
      break
    case 'trophy':
      box(g, dark, 1.1, 0.22, 0.89, 0, -0.54, 0, 0.06)
      box(g, brass, 0.68, 0.13, 0.025, 0, -0.54, 0.451)
      cyl(g, brass, 0.14, 0.31, 0, -0.305, 0, 0.31)
      cyl(g, 0xffaf19, 0.56, 0.71, 0, 0.198, 0, 0.23)
      tor(g, 0xffd444, 0.539, 0.051, 0, 0.549, 0).rotation.x = pi / 2
      cyl(g, 0xcd7115, 0.487, 0.012, 0, 0.552, 0)
      for (let k of [-1, 1]) tor(g, brass, 0.241, 0.066, k * 0.527, 0.257, 0)
      box(g, cream, 0.074, 0.303, 0.039, 0, 0.249, 0.438).rotation.x = 0.435
      break
    case 'stack':
      for (let j = 0; j < 4; j++) {
        const book = group(g, 0, -0.49 + j * 0.327, 0)
        book.rotation.y = [0.04, -0.19, -0.02, 0.17][j]
        const cover = [s.color, s.accent, green, red][j]
        box(book, cream, 1.405, 0.238, 1.13)
        for (let k of [-1, 1]) box(book, cover, 1.55, 0.055, 1.22, 0, k * 0.132, 0)
        box(book, cover, 1.55, 0.32, 0.16, 0, 0, 0.532, 0.07)
        for (let k of [-1, 1]) box(book, brass, 0.047, 0.25, 0.022, k * 0.605, 0, 0.61)
        box(book, white, 0.631, 0.05, 0.023, 0, 0, 0.61)
      }
      break
    case 'case':
    case 'toolbox':
      box(g, dark, 0.64, 0.273, 0.19, 0, 0.53, 0, 0.056)
      box(g, s.accent, 1.56, 1.058, 1.18, 0, -0.119, 0, 0.123)
      box(g, dark, 1.573, 0.094, 1.187, 0, 0.041, 0, 0.04)
      for (let k of [-1, 1]) {
        box(g, kind === 'case' ? timber : dark, 0.156, 1.071, 1.201, k * 0.502, -0.115, 0, 0.053)
        box(g, brass, 0.18, 0.183, 0.044, k * 0.502, 0.042, 0.609)
      }
      box(g, white, 0.49, 0.226, 0.024, 0, -0.213, 0.592)
      label(g, kind === 'case' ? '301' : 'LAB', 0.43, 0.158, 0, -0.21, 0.609, '#2e403e')
      break
    case 'cup':
      cyl(g, white, 0.82, 0.12, 0, -0.57, 0, 0.66)
      cyl(g, s.accent, 0.735, 1.04, 0, 0.01, 0, 0.52)
      tor(g, s.accent, 0.34, 0.1, 0.74, 0.05, 0)
      tor(g, white, 0.713, 0.06, 0, 0.536, 0).rotation.x = pi / 2
      cyl(g, 0x683922, 0.676, 0.039, 0, 0.512, 0)
      for (let j of [-1, 1])
        ball(g, white, 0.16, 0.025, 0.29, j * 0.119, 0.543, 0).rotation.y = -j * 0.56
      for (let j of [-1, 1]) {
        const heart = group(g, j * 0.089, 0.067, 0.648)
        heart.rotation.x = 0.184
        ball(heart, white, 0.102, 0.199, 0.023, 0, 0, 0).rotation.z = -j * 0.61
      }
      break
    case 'vent':
      box(g, 0xb8d7cb, w, h, l, 0, 0, 0, 0.11)
      box(g, s.color, 1.62, 0.11, 1.48, 0, 0.49, 0)
      cyl(g, dark, 0.486, 0.055, 0, 0.574, 0)
      for (let j = 0; j < 6; j++)
        box(g, 0x778c87, 0.15, 0.035, 0.851, 0, 0.61, 0).rotation.y = (j * pi) / 6
      cyl(g, cream, 0.151, 0.074, 0, 0.63, 0)
      for (let j = 0; j < 6; j++) box(g, 0x527f7c, 1.15, 0.058, 0.056, 0, 0.26 - 0.129 * j, 0.702)
      break
    case 'tank':
      cyl(g, 0x528dda, 0.72, 1.14, 0, 0, 0)
      for (let j of [-1, 1]) cyl(g, white, 0.74, 0.074, 0, j * 0.39, 0)
      cyl(g, dark, 0.25, 0.14, 0, 0.605, 0)
      break
    case 'planter':
    case 'pot':
      box(g, 0xd7643e, w, 0.55, l, 0, -h / 2 + 0.275, 0, 0.08)
      box(g, 0xf79058, w + 0.045, 0.13, l + 0.045, 0, -h / 2 + 0.5, 0)
      for (let x = -w / 2 + 0.32; x < w / 2; x += 0.43)
        leaves(g, x, -h / 2 + 0.535, 0, kind === 'pot' ? 1.52 : 1.05)
      break
    case 'books':
    case 'bar':
      box(g, s.color, w, h, l)
      box(g, 0xfac28a, w + 0.08, 0.13, l + 0.08, 0, h / 2, 0)
      if (kind === 'bar') {
        for (let j = -5; j <= 5; j++) box(g, 0x61b39b, 0.055, 0.93, 0.024, j * 0.17, 0, 0.44)
      } else
        for (let k of [-1, 1])
          for (let j = 0; j < 11; j++)
            box(
              g,
              [red, white, brass, 0x547793][j % 4],
              0.147,
              0.32 + rand() * 0.14,
              0.18,
              -0.831 + j * 0.166,
              k * 0.24,
              0.44,
            )
      break
    case 'stool':
    case 'table':
      for (let k of [-1, 1])
        for (let j of [-1, 1])
          stick(
            g,
            dark,
            0.043,
            [k * w * 0.26, -h / 2, j * w * 0.26],
            [k * w * 0.17, h / 2 - 0.05, j * w * 0.17],
          )
      cyl(g, kind === 'table' ? cream : s.accent, w / 2, 0.14, 0, h / 2 - 0.07, 0)
  }
}
// Match the timber shopfronts. Both faces share the same course pattern.
// Only the building, size and position affect the finish, never the wall's role.
const masonry = {
  clay: [0xe49563, 0xe78756, 0xe48658, 0xd9724b, 0xf09c65],
  biscuit: [0xffd599, 0xf8bf83, 0xffcf8e, 0xf8c98f, 0xf3b775],
  cream: [0xffe5b6, 0xffd8a3, 0xffe2b3, 0xffebc3, 0xf8ce96],
}
function shopWall(g, w, h, s, i) {
  const palette =
    {
      CAFÉ: masonry.clay,
      MILL: masonry.clay,
      PORT: masonry.clay,
      BOOKS: masonry.biscuit,
      LAB: masonry.biscuit,
      ART: masonry.biscuit,
    }[s.sign] || masonry.cream
  // Extend the finish into the post reveals so no daylight shows at the joint.
  const span = w + 0.13
  const sill = -h / 2 + 0.735,
    low = sill + 0.038,
    high = h / 2 - 0.122
  const courses = 6,
    rise = (high - low) / courses
  const run = span / Math.max(1, Math.round(span / 0.61))
  box(g, 0xffe6bd, span, h, 0.25, 0, 0, 0, 0.012)
  // A running bond with a half brick at each return on alternating courses.
  seed = Math.round((i.x + 4) * 571 + (i.z + 3) * 1013) + i.f * 1597
  for (let row = 0; row < courses; row++) {
    const start = row % 2 ? -0.5 : 0
    for (let j = start; j * run < span - 0.001; j++) {
      const left = Math.max(j * run, 0),
        right = Math.min(span, (j + 1) * run)
      const tone = palette[Math.floor(rand() * palette.length)]
      box(
        g,
        tone,
        right - left - 0.021,
        rise - 0.023,
        0.278 + 0.003 * Math.floor(rand() * 3),
        (left + right - span) / 2,
        low + (row + 0.5) * rise,
        0,
        0.018,
      )
    }
  }
  // Panelled dado and a cap in the same colours as the window frames.
  box(g, s.color, span, 0.72, 0.293, 0, -h / 2 + 0.36, 0, 0.01)
  const panels = Math.max(1, Math.round(span / 0.62))
  const width = span / panels
  for (let j = 0; j < panels; j++) {
    const x = (j + 0.5) * width - span / 2
    box(g, 0x332f2a, width - 0.074, 0.455, 0.301, x, -h / 2 + 0.368, 0, 0.012)
    box(g, s.color, width - 0.107, 0.422, 0.312, x, -h / 2 + 0.368, 0, 0.014)
  }
  box(g, 0x67432d, span, 0.088, 0.321, 0, -h / 2 + 0.044, 0, 0.008)
  box(g, 0xf6b35f, span, 0.037, 0.326, 0, sill - 0.063, 0, 0.007)
  box(g, cream, span, 0.094, 0.345, 0, sill, 0, 0.012)
  box(g, s.color, span, 0.115, 0.308, 0, h / 2 - 0.0575, 0, 0.01)
  box(g, 0xffcb77, span, 0.033, 0.319, 0, high, 0, 0.006)
}
function facade(root, i, s) {
  const g = group(root),
    w = i.side ? i.l : i.w,
    h = i.h
  if (i.side) g.rotation.y = pi / 2
  if (i.disguised) {
    shopWall(g, w, h, s, i)
  } else if (i.kind === 'brick') {
    box(g, 0xffd3aa, w - 0.018, h - 0.025, 0.265)
    for (let row = 0; row < 8; row++) {
      const step = w / (i.side ? 2 : 4),
        offset = row % 2 ? step / 2 : 0
      for (let a = -w / 2 - offset; a < w / 2 - 0.012; a += step) {
        const left = Math.max(a, -w / 2),
          right = Math.min(w / 2, a + step)
        const clay = [0xc65332, 0xe57a49, 0xdc6238, 0xcf6245, 0xdf7144][Math.floor(rand() * 5)]
        box(
          g,
          clay,
          right - left - 0.027,
          h / 8 - 0.028,
          0.337,
          (right + left) / 2,
          ((row - 3.5) * h) / 8,
          0,
          0.019,
        )
      }
    }
    for (let top of [-1, 1]) box(g, 0xfac18b, w, 0.083, 0.366, 0, top * (h / 2 - 0.047), 0, 0.01)
  } else if (i.kind === 'partition') {
    // Warm plaster above painted wainscot, with matching trim on both sides.
    box(g, 0xffe6bb, w, h, 0.154, 0, 0, 0, 0.009)
    box(g, 0xb87347, w, 0.65, 0.175, 0, -h / 2 + 0.325, 0, 0.008)
    const panels = Math.max(1, Math.round(w / 0.55))
    for (let j = 0; j < panels; j++)
      box(
        g,
        0xe8ad70,
        w / panels - 0.035,
        0.48,
        0.184,
        w * ((j + 0.5) / panels - 0.5),
        -h / 2 + 0.35,
        0,
        0.014,
      )
    box(g, s.color, w, 0.116, 0.199, 0, -h / 2 + 0.058, 0, 0.01)
    box(g, 0x955432, w, 0.074, 0.209, 0, -h / 2 + 0.67, 0, 0.009)
    box(g, s.color, w, 0.105, 0.199, 0, h / 2 - 0.052, 0, 0.008)
    for (const dir of [-1, 1])
      box(g, 0xecbe88, 0.052, h - 0.79, 0.176, dir * (w / 2 - 0.026), 0.302, 0, 0.007)
  } else {
    // The frame reaches the soffit. Keep the clearance in the original
    // collision proxy so the glazing cannot prop up a slab.
    const sill = -0.36,
      head = H - h / 2,
      low = sill + 0.04,
      high = head - 0.124
    const glassHeight = high - low,
      glassY = (high + low) / 2
    box(g, s.color, w, 0.727, 0.173, 0, -h / 2 + 0.364, 0)
    for (let j = 0; j < (i.side ? 5 : 9); j++) {
      box(g, 0x142f39, 0.017, 0.53, 0.19, ((j - (i.side ? 2 : 4)) * w) / (i.side ? 5 : 9), -0.71, 0, 0)
    }
    box(g, cream, w, 0.094, 0.263, 0, sill, 0)
    box(g, s.color, w, 0.128, 0.232, 0, head - 0.064, 0)
    const panes = w < 1.25 ? 1 : i.side ? 2 : 3
    for (let j = 0; j <= panes; j++)
      box(
        g,
        s.color,
        0.072,
        glassHeight + 0.032,
        0.154,
        (w - 0.072) * (j / panes - 0.5),
        glassY,
        0,
        0.011,
      )
    box(g, s.color, w, 0.068, 0.145, 0, 0.667, 0)
    const key = 'glasstint'
    if (!materials.has(key))
      materials.set(
        key,
        new T.MeshStandardMaterial({
          color: 0x83dbdf,
          roughness: 0.21,
          transparent: true,
          opacity: 0.43,
          depthWrite: false,
        }),
      )
    const pane = box(g, materials.get(key), w - 0.06, glassHeight, 0.04, 0, glassY, 0, 0)
    pane.castShadow = false
    for (let j = 0; j < panes; j++) {
      for (const k of [-1, 1]) {
        box(
          g,
          0xfff8de,
          0.034,
          k === 1 ? 0.214 : 0.43,
          0.053,
          w * ((j + 0.5) / panes - 0.5) + k * 0.083,
          0.165,
          0,
          0.009,
        ).rotation.z = -0.48
      }
    }
  }
}
export function makeItem(i, s) {
  seed = i.id + 751
  const g = group()
  if (i.tile) {
    if (i.f < 0) paving(g, i, s)
    else plank(g, s, [-i.w / 2, -i.l / 2, i.w / 2, i.l / 2])
  } else if (i.kind === 'street') street(group(g, -i.x, -i.y, -i.z), i)
  else if (i.kind === 'trim') deck(group(g, 0, -0.27, -2.4), s.parents[i.f], s)
  else if (i.kind === 'base') base(g, s, s.survival ? 0 : null)
  else if (i.wall) facade(g, i, s)
  else if (i.kind === 'splinter') {
    const c = [0xc37138, 0xf4b461, 0xffce86, 0xe59748][i.id % 4]
    box(g, c, i.w, i.h * 0.86, i.l, 0, 0, 0, 0.012)
    for (const k of [-1, 1]) {
      box(g, c, 0.074, 0.19, 0.122, k * 0.043, k * 0.245, 0.014, 0.006).rotation.z = k * 0.13
      box(g, 0xffdc98, 0.013, 0.288, 0.008, k * 0.041, 0.056, 0.096, 0)
    }
  } else if (i.kind === 'scrap') box(g, white, i.w, i.h, i.l, 0, 0, 0, 0.005)
  else if (i.kind === 'chip')
    box(g, [0xe3734d, cream, s.color, 0xd65836][i.id % 4], i.w, i.h, i.l, 0, 0, 0, 0.022)
  else if (i.kind === 'post') post(g)
  else if (i.kind === 'deck') deck(g, i, s)
  else prop(g, i, s)
  const skin = bake(g)
  if (i.kind === 'base' && s.survival) {
    g.userData.strips = {}
    for (const side of [-1, 1]) {
      const strip = group(g)
      base(strip, s, side)
      bake(strip)
      g.userData.strips[side] = strip
    }
  }
  g.traverse((o) => {
    if (o.material === shade) o.userData.shade = true
  })
  if (i.kind === 'post' || i.wall || i.prop || i.kind === 'scrap') skin.material = painted.clone()
  g.userData.skin = skin
  return g
}
export function dispose(root) {
  root.traverse((o) => {
    if (o.geometry?.userData.baked) o.geometry.dispose()
    o.userData.faint?.dispose()
    if (o.material?.vertexColors && o.material !== painted && o.material !== o.userData.faint)
      o.material.dispose()
  })
  root.removeFromParent()
}
function buildHammer(hammer) {
  cyl(hammer, 0xbb6931, 0.046, 0.93, 0, 0.236, 0, 0.051)
  cyl(hammer, dark, 0.058, 0.411, 0, -0.03, 0)
  for (const y of [-0.21, -0.14, -0.07, 0, 0.07, 0.14]) cyl(hammer, 0x596064, 0.06, 0.018, 0, y, 0)
  cyl(hammer, brass, 0.068, 0.067, 0, 0.396, 0)
  box(hammer, 0x34434c, 0.305, 0.274, 0.571, 0, 0.59, 0, 0.044)
  box(hammer, 0xe89a21, 0.33, 0.303, 0.148, 0, 0.59, 0, 0.025)
  for (const k of [-1, 1]) {
    box(hammer, 0x8c9ea2, 0.319, 0.298, 0.116, 0, 0.59, k * 0.287, 0.027)
    box(hammer, 0xd9e4df, 0.27, 0.242, 0.014, 0, 0.59, k * 0.345, 0.006)
    cyl(hammer, dark, 0.038, 0.018, 0.165 * k, 0.59, 0, 0.038, 10).rotation.z = pi / 2
  }
  bake(hammer)
  const standard = hammer.children.slice()
  const mega = group(hammer)
  cyl(mega, 0xc56721, 0.094, 2.46, 0, 1.16, 0)
  cyl(mega, 0x14504c, 0.104, 0.88, 0, 0.14, 0)
  for (const y of [-0.3, 0.54, 1.59]) cyl(mega, brass, 0.135, 0.09, 0, y, 0)
  cyl(mega, 0x0b554e, 0.22, 0.28, 0, 1.74, 0, 0.14)
  box(mega, 0x147b70, 1.12, 1.2, 2.22, 0, 2.38, 0, 0.16)
  for (const k of [-1, 1]) {
    box(mega, dark, 1.21, 1.25, 0.34, 0, 2.38, k * 0.94, 0.07)
    box(mega, 0xcde2db, 1.26, 1.33, 0.21, 0, 2.38, k * 1.12, 0.07)
    box(mega, 0x63797d, 1.06, 1.1, 0.09, 0, 2.38, k * 1.23, 0.04)
    box(mega, 0xffb11b, 1.24, 1.34, 0.23, 0, 2.38, k * 0.8, 0.05)
    box(mega, 0xffe481, 1.26, 1.36, 0.05, 0, 2.38, k * 0.88, 0.02)
    for (const [x, r, c] of [[0.64, 0.31, 0xb45b1d], [0.69, 0.24, 0xffed94], [0.74, 0.13, brass]]) {
      cyl(mega, c, r, 0.08, k * x, 2.38, 0, r, 8).rotation.z = pi / 2
    }
  }
  box(mega, 0xffb826, 1.21, 1.32, 0.42, 0, 2.38, 0, 0.08)
  bake(mega)
  // Reinforced collars leave the original striking plane and grip in place.
  const armor = group(mega)
  for (const k of [-1, 1]) {
    box(armor, 0xdb4920, 1.29, 1.39, 0.42, 0, 2.38, k * 0.52, 0.07)
    box(armor, 0xffb422, 1.34, 1.44, 0.13, 0, 2.38, k * 0.39, 0.035)
    box(armor, 0xffca39, 1.36, 1.46, 0.16, 0, 2.38, k * 1.1, 0.04)
    for (const [x, r, c] of [[0.7, 0.39, 0x105652], [0.76, 0.31, 0xffca39], [0.81, 0.2, 0xfff2ae]]) {
      cyl(armor, c, r, 0.08, k * x, 2.38, 0, r, 8).rotation.z = pi / 2
    }
  }
  bake(armor)
  return { standard, mega, armor }
}
// Both gloves follow grip points on the shaft. The shoulders stay on the torso.
function hammerRig(body, skinTone, hammerFace) {
  const rig = group(body),
    hammer = group(rig)
  const { standard, mega, armor } = buildHammer(hammer)
  // The centre of the lower striking face, including the steel end plate.
  mega.add(hammerFace)
  hammerFace.position.set(0, 2.38, 1.275)
  const limbs = [-1, 1].map((k) => {
    const upper = cyl(rig, red, 0.106, 1, 0, 0, 0, 0.12)
    const elbow = ball(rig, skinTone, 0.097, 0.097, 0.097, 0, 0, 0)
    const forearm = cyl(rig, skinTone, 0.085, 1, 0, 0, 0, 0.095)
    const grip = group(hammer, 0, k * 0.119 + 0.012, 0)
    ball(grip, cream, 0.127, 0.112, 0.118, 0, 0, 0)
    ball(grip, white, 0.071, 0.067, 0.078, -k * 0.066, 0.044, -0.046)
    return { k, upper, elbow, forearm, grip }
  })
  const up = V(0, 1, 0)
  function link(mesh, a, b) {
    const line = b.clone().sub(a)
    mesh.position.copy(a).lerp(b, 0.5)
    mesh.scale.y = line.length()
    mesh.quaternion.setFromUnitVectors(up, line.normalize())
  }
  return (pose) => {
    rig.visible = !!pose
    if (!pose) return
    const { lift: l, recoil: r } = pose
    hammer.position.set(
      0.072 + 0.37 * l + 0.075 * r,
      0.624 + 0.68 * l + 0.078 * r + pose.adjust * 0.58,
      0.486 - 0.34 * l - 0.124 * r,
    )
    hammer.rotation.set(0.514 - 0.89 * l - 0.27 * r - pose.adjust * 0.49, 0.1 * l, -0.01 - 0.31 * l)
    mega.visible = !!pose.mega
    for (const mesh of standard) mesh.visible = !pose.mega
    if (pose.mega) {
      armor.visible = !!pose.giant
      mega.scale.setScalar(pose.size ?? 1)
      hammer.rotation.set(pi / 2 - 0.27 - 2.2 * l - 0.14 * r, 0, -0.15 * l)
      hammer.position.x = 0.1 - 0.25 * l
      hammer.position.y += 0.24 * l
      hammer.position.z += 0.3 * l
      if (pose.carry) {
        hammer.position.set(-0.21, 0.61, 0.38)
        hammer.rotation.set(0.35, 0, 0.69 + 0.05 * l)
      }
    }
    for (const { k, grip, elbow, upper, forearm } of limbs) {
      const shoulder = V(k * 0.304, 0.767, 0)
      const hand = grip.position.clone().applyQuaternion(hammer.quaternion).add(hammer.position)
      const mid = elbow.position.copy(shoulder).lerp(hand, 0.48)
      mid.x += k * (0.116 + 0.078 * l)
      mid.y -= 0.12 - 0.15 * l
      mid.z -= 0.12 * l
      link(upper, shoulder, mid)
      link(forearm, mid, hand)
    }
  }
}
// A layered fracture decal stays in the part's local space through settling and replay.
function fractureMaterial(kind, count) {
  const key = 'fracture-' + kind + count
  if (materials.has(key)) return materials.get(key)
  const map = texture(384, 384, (ctx) => {
    ctx.translate(192, 192)
    ctx.lineJoin = 'round'
    const glass = kind === 'window'
    const stroke = (points, weight) => {
      ctx.beginPath()
      for (const [x, y] of points) ctx.lineTo(x, y)
      ctx.strokeStyle = glass ? '#e2ffff' : '#ffcf89'
      ctx.lineWidth = weight + 3
      ctx.stroke()
      ctx.strokeStyle = glass ? '#214655' : '#46251f'
      ctx.lineWidth = weight
      ctx.stroke()
    }
    const n = glass ? 9 : 3 + count * 2
    for (let j = 0; j < n; j++) {
      const a = j * 2.4 + 0.34,
        len = 118 + 42 * Math.sin(j * 13.7)
      const pt = (d, o) => [Math.cos(a) * d - Math.sin(a) * o, Math.sin(a) * d + Math.cos(a) * o]
      const joint = pt(0.51 * len, -9)
      stroke([[0, 0], pt(0.34 * len, 10), joint], glass ? 6 : 14)
      stroke([joint, pt(0.69 * len, 6), pt(0.74 * len, -5), pt(len, -9)], glass ? 3 : 7)
      if (j % 2 === 0) stroke([joint, pt(0.58 * len, -33), pt(0.78 * len, -46)], 4)
    }
    ctx.fillStyle = glass ? '#fffde2' : '#392122'
    ctx.beginPath()
    ctx.ellipse(0, 0, 22, 19, 0.35, 0, pi * 2)
    ctx.fill()
  })
  const material = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
  materials.set(key, material)
  return material
}
export function setDamage(part, i, marks) {
  if (part.userData.marks === marks) return
  part.userData.marks = marks
  part.userData.scars?.removeFromParent()
  if (!marks?.length) return
  const scars = (part.userData.scars = group(part))
  if (i.tile) {
    const width = Math.min(1.05, i.w * 0.92, i.l * 0.92)
    for (const sign of [-1, 1]) {
      const extra = i.f < 0 ? (i.onWood ? 0.069 : 0.004) : sign > 0 ? 0.019 : 0.032
      const scar = plane(
        scars,
        fractureMaterial('wall', marks.length),
        width,
        width,
        0,
        sign * (i.h / 2 + extra),
        0,
      )
      scar.rotation.x = (-sign * pi) / 2
    }
    return
  }
  const spots = []
  for (const mark of marks) {
    const existing = spots.find(
      (m) => m.side === mark.side && m.face === mark.face && Math.abs(m.offset - mark.offset) < 0.22,
    )
    if (existing) existing.count++
    else spots.push({ ...mark, count: 1 })
  }
  for (const { side, face, offset, count } of spots) {
    const w = i.wall || i.prop ? Math.min(side ? i.l : i.w, 0.72 + count * 0.18) : 0.49
    const h = i.prop ? Math.min(0.82, i.h) : i.wall ? w : 0.7 + count * 0.24
    const limit = ((side ? i.l : i.w) - w) / 2
    const shift = Math.max(-limit, Math.min(limit, offset))
    const depth =
      face * (i.disguised ? 0.144 : i.kind === 'window' ? 0.087 : (side ? i.w : i.l) / 2 + 0.006)
    const mark = plane(
      scars,
      fractureMaterial(i.disguised ? 'wall' : i.kind, count),
      w,
      h,
      side ? depth : shift,
      i.prop ? 0.14 : 1.065 - i.h / 2,
      side ? shift : depth,
    )
    mark.rotation.y = side ? (face * pi) / 2 : face > 0 ? 0 : pi
    mark.renderOrder = 1
  }
}

export { box, cyl, bake, ball, tor, stick, easeAt, progressAt }
// Check baked geometry after posing, including the rounded corners of boots and tools.
function floorGap(node) {
  node.updateWorldMatrix(true, true)
  let gap = Infinity
  node.traverseVisible((part) => {
    if (!part.isMesh) return
    const m = part.matrixWorld.elements
    const p = part.geometry.attributes.position.array
    for (let i = 0; i < p.length; i += 3)
      gap = Math.min(gap, m[1] * p[i] + m[5] * p[i + 1] + m[9] * p[i + 2] + m[13])
  })
  return gap
}
const progressAt = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)))
function easeAt(t, a, b) {
  const u = progressAt(t, a, b)
  return u * u * (3 - 2 * u)
}
// Expressions are swapped only for the short performances. The usual face stays the default.
function facialActing(head) {
  const faces = new Map()
  const ink = 0x42282a
  function create(name) {
    const g = group(head)
    const happy = ['laugh', 'wink', 'smile'].includes(name)
    const sad = name === 'regret'
    // Keep the same tiny oval eyes as the playing model. Short rounded arcs
    // replace them just for a blink, a wink or a closed-eye smile.
    function curve(x, y, width, bend, r) {
      for (let i = 0; i <= 8; i++) {
        const u = i / 4 - 1
        ball(g, ink, r, r, r, x + width * u, y + bend * (1 - u * u), 0.341)
      }
    }
    for (const side of [-1, 1]) {
      const x = 0.122 * side
      if (name === 'calm') {
        ball(g, dark, 0.036, 0.061, 0.029, x, 0.036, 0.338)
      } else if (name === 'laugh' || (name === 'wink' && side === 1)) {
        curve(x, 0.02, 0.043, 0.033, 0.014)
      } else if (name === 'blink') {
        curve(x, 0.039, 0.04, -0.014, 0.013)
      } else {
        const px = x + (name === 'left' ? -0.019 : name === 'right' ? 0.019 : 0)
        const py = sad ? 0.018 : 0.038
        ball(g, ink, 0.035, sad ? 0.045 : 0.056, 0.019, px, py, 0.338)
        ball(g, white, 0.01, 0.011, 0.005, px - 0.009, py + 0.018, 0.356)
        if (sad) stick(g, ink, 0.01, [x - side * 0.027, 0.113, 0.338], [x + side * 0.022, 0.09, 0.338])
      }
    }
    if (name === 'calm') box(g, 0x653425, 0.089, 0.024, 0.018, 0, -0.079, 0.338, 0.008)
    else if (happy) curve(0, -0.054, 0.061, -0.037, 0.014)
    else if (name === 'surprise') ball(g, ink, 0.026, 0.029, 0.012, 0, -0.078, 0.338)
    else curve(0, -0.083, 0.039, sad ? 0.018 : -0.006, 0.012)
    bake(g)
    return g
  }
  let current
  return (name='calm') => {
    if (current===name) return
    if (current) faces.get(current).visible=false
    if (!faces.has(name)) faces.set(name,create(name))
    faces.get(name).visible=true
    current=name
  }
}

// Flecks of coloured paper with a quick initial kick, air drag and a tumbling descent.
export function paperBurst(parent) {
  const papers = group(parent)
  const colors=[0xffae0e,0xeb562e,0x1fa892,0xffdf68,0x55accf]
  const bits = Array.from({length:34},(_,i)=>{
    const bit=box(papers,colors[i%5],.068,.131,.012,0,0,0,0)
    bit.castShadow=false
    return bit
  })
  papers.visible=false
  return (age,x=0,y=0,z=0,amount=1) => {
    papers.visible = age>=0 && age<1.24
    if(!papers.visible) return
    papers.position.set(x,y,z)
    for (const [i,bit] of bits.entries()){
      const t=age-(i%6)*.009
      const side=i%2?1:-1
      const u=(1-Math.exp(-3.5*t))/3.5
      const spread=(1.5+(i*17%21)/4)*side*amount
      bit.position.set(u*spread+.05*Math.sin(t*22+i),u*(3.4+(i*13%23)/5)*amount-2.65*t*t,-.16+Math.sin(2.4*i)*u*1.2)
      bit.rotation.set(12*t+i,17*t+2*i,side*(5*t+i))
      bit.visible=t>0 && y+bit.position.y>.085
      bit.scale.setScalar(Math.min(1,Math.max(0,(1.19-t)*4)))
    }
  }
}

export function worker() {
  const root = group(),
    body = group(root),
    head = group(body, 0, 0.99, 0),
    arms = [],
    legs = []
  const navy = 0x233959,
    skin = 0xffba7c,
    yellow = 0xffb309
  const shadow = ao(root, 0, 0, 0, 1.3, 0.76)
  box(body, navy, 0.53, 0.51, 0.39, 0, 0.56, 0, 0.13)
  box(body, red, 0.58, 0.29, 0.42, 0, 0.706, 0, 0.09)
  box(body, yellow, 0.6, 0.076, 0.432, 0, 0.64, 0)
  box(body, navy, 0.365, 0.289, 0.085, 0, 0.619, 0.21, 0.038)
  box(body, 0x965339, 0.46, 0.419, 0.22, 0, 0.6, -0.269, 0.044)
  box(body, 0xff9626, 0.51, 0.13, 0.25, 0, 0.75, -0.286)
  box(head, 0x51312a, 0.637, 0.57, 0.56, 0, 0.085, 0, 0.18)
  box(head, skin, 0.606, 0.476, 0.526, 0, 0.041, 0.074, 0.156)
  for (const k of [-1, 1]) {
    ball(head, skin, 0.079, 0.112, 0.09, k * 0.307, 0.026, 0.048)
    ball(head, 0xf28b60, 0.052, 0.024, 0.014, k * 0.193, -0.044, 0.312)
  }
  ball(head, yellow, 0.411, 0.345, 0.375, 0, 0.234, 0.02)
  cyl(head, yellow, 0.426, 0.092, 0, 0.237, 0.061, 0.46)
  box(head, 0xffca18, 0.106, 0.209, 0.694, 0, 0.434, 0.027, 0.062)
  box(head, white, 0.17, 0.158, 0.036, 0, 0.369, 0.362)
  box(head, green, 0.12, 0.039, 0.02, 0, 0.369, 0.388)
  box(head, green, 0.039, 0.12, 0.02, 0, 0.369, 0.388)
  bake(head)
  const expression = facialActing(head)
  expression()
  for (const k of [-1, 1]) {
    const leg = group(body, k * 0.15, 0.367, 0)
    box(leg, navy, 0.206, 0.238, 0.23, 0, -0.091, 0, 0.048)
    box(leg, 0x452e28, 0.24, 0.156, 0.346, 0, -0.279, 0.034, 0.053)
    bake(leg)
    legs.push(leg)
    const arm = group(body, k * 0.317, 0.767, 0)
    cyl(arm, red, 0.124, 0.234, 0, -0.075, 0)
    cyl(arm, skin, 0.088, 0.17, 0, -0.217, 0)
    ball(arm, cream, 0.128, 0.134, 0.126, 0, -0.338, 0)
    bake(arm)
    arms.push(arm)
  }
  const hammerFace = new T.Object3D()
  const swing = hammerRig(body, skin, hammerFace)
  swing(null)
  root.position.set(-1.55, 0.013, 3.65)
  let yaw = 0.38,
    dist = 0
  function move(dt, t, x, z, face, action, manual = false, pose = null, carry = false) {
    if (celebrating && action !== 'celebrate') {
      expression()
      ribbons?.(-1)
      celebrating=false
    }
    body.rotation.z = 0
    const dx = x - root.position.x,
      dz = z - root.position.z,
      d = Math.hypot(dx, dz),
      run = d > (manual ? 0.0001 : 0.047)
    const speed = action === 'panic' ? 6.9 : 4.75
    if (run) {
      const step = manual ? d : Math.min(d, speed * dt)
      root.position.x += (dx / d) * step
      root.position.z += (dz / d) * step
      dist += step * 4.45
    }
    const aim = run && !pose && action !== 'return' ? Math.atan2(dx, dz) : face
    if (pose) yaw = face
    yaw += Math.atan2(Math.sin(aim - yaw), Math.cos(aim - yaw)) * Math.min(1, dt * 15)
    root.rotation.y = yaw
    const stride = run ? Math.sin(dist) : 0,
      win = action === 'win',
      panic = action === 'panic',
      work = action === 'work'
    body.position.y = run
      ? Math.abs(stride) * 0.109
      : win
        ? Math.abs(Math.sin(t * 8)) * 0.28
        : 0.016 * Math.sin(t * 4)
    shadow.visible = !pose?.mega
    head.rotation.x = panic
      ? -0.35
      : work
        ? -0.38 + 0.09 * Math.sin(t * 11)
        : -0.094 + 0.057 * Math.sin(t * 3)
    head.rotation.y = run ? 0 : 0.22 * Math.sin(t * 2)
    body.rotation.x = run ? 0.185 : work ? -0.155 : 0
    swing(carry ? {
      mega: true, giant: carry.giant, size: carry.giant ? 0.69 : 0.49, lift: 0.62 + 0.014 * Math.sin(4 * t),
      adjust: 0, recoil: 0, carry: true,
    } : pose)
    if (pose) {
      const { lift: l, recoil: r } = pose
      body.position.y = -0.036 + 0.075 * l + 0.032 * r
      body.rotation.x = 0.1 - 0.225 * l - 0.07 * r - pose.adjust * 0.37
      body.rotation.y = -0.08 + 0.38 * l
      head.rotation.x = 0.08 - 0.32 * l
      if (pose.mega) {
        const compression = pose.compress || 0
        body.rotation.x = 0.27 - 0.51 * l - 0.13 * r + 0.19 * compression
        body.rotation.y = -0.08 + 0.61 * l
        body.position.y -= 0.14 * compression
        head.rotation.x = -0.11 + 0.35 * l + 0.16 * compression
      }
      head.rotation.y = -body.rotation.y
    } else body.rotation.y = 0
    for (let j = 0; j < 2; j++) {
      const k = j * 2 - 1
      arms[j].visible = !pose && !carry
      legs[j].rotation.z = pose ? k * 0.21 : 0
      legs[j].rotation.x = pose ? -body.rotation.x + k * 0.23 : stride * k * 0.91
      if (pose?.mega) {
        legs[j].rotation.x += (pose.tuck || 0) * (0.45 + 0.75 * k) + k * (pose.compress || 0) * 0.58
      }
      arms[j].rotation.x = -stride * k * 0.82
      arms[j].rotation.z =
        k *
        (panic || win
          ? 2.46 + 0.28 * Math.sin(t * 18)
          : 0.18 + (!run && j && Math.sin(t * 1.54) > 0.84 ? 1.9 + 0.31 * Math.cos(t * 19) : 0))
    }
  }
  function plantFeet(height = 0) {
    body.position.y += root.position.y + height - Math.min(...legs.map(floorGap))
  }
  let ribbons, celebrating = false
  function celebrate(dt, time, face, reduced) {
    move(dt, time, root.position.x, root.position.z, face, 'celebrate')
    celebrating = true
    // Wind up, punch the air with one fist, then land in a two-arm victory pose.
    const ease = (a, b) => easeAt(time, a, b)
    const flight = reduced ? 0 : progressAt(time, 0.56, 1.04)
    const jump = 4 * flight * (1 - flight)
    const load = reduced ? 0 : ease(0.37, 0.5) - ease(0.5, 0.56)
    const landing = reduced ? 0 : ease(1.02, 1.09) - ease(1.09, 1.23)
    const crouch = load + landing
    const punch = reduced ? 1 : ease(0.5, 0.66)
    const salute = reduced ? 1 : ease(0.93, 1.22)
    if (!reduced) {
      ribbons ??= paperBurst(root)
      ribbons(time-.73,0,1.27,-.67,1.32)
    }
    expression(reduced ? 'laugh' : time<.39?'surprise':time<.56?'blink':time<1.04?'laugh':time<1.13?'blink':'wink')
    body.position.y = 0.65 * jump - 0.105 * crouch
    body.rotation.x = 0.33 * crouch - 0.09 * jump
    const kick = ease(.57,.72) - ease(.88,1.03)
    const flourish = reduced?0:ease(1.13,1.26)
    body.rotation.z = 0.27 * jump - 0.16*flourish
    body.rotation.y = -0.33*kick + 0.24*flourish
    head.rotation.x = -0.14 - 0.21 * jump - 0.15 * crouch
    head.rotation.y = -0.13 * jump
    arms[0].rotation.z = -0.2 - 1.03 * punch - 1.1 * salute + 1.57*flourish
    arms[1].rotation.z = 0.2 + 2.28 * punch - 0.15 * salute
    for (let j = 0; j < 2; j++) {
      const side = j * 2 - 1
      arms[j].rotation.x = 0.58 * load + 0.25 * jump
      legs[j].rotation.x = -0.86 * crouch + side * 0.84 * jump
      legs[j].rotation.z = side * (0.89 * kick + 0.18 * salute)
    }
    plantFeet(0.78 * jump)
  }
  function runAway(time, distance) {
    const ease = (a, b) => easeAt(time, a, b)
    const startle = ease(0, 0.14) - ease(0.19, 0.32)
    const load = ease(0.19, 0.435) - ease(0.435, 0.61)
    const flick = ease(0.45, 0.685) - ease(0.68, 0.85)
    const turn = ease(0.625, 0.785)
    const run = Math.max(0, time - 0.7)
    const step = Math.sin(48 * run)
    const lean = ease(0.66, 0.78) - 0.51 * ease(0.8, 0.95)
    const travel = dash(time, distance)
    expression(time < 0.23 ? 'surprise' : time < 0.47 ? 'left' : time < 0.56 ? 'blink' : time < 0.87 ? 'left' : 'smile')
    root.position.set(0.46 + 0.19 * load - 0.13 * flick + travel, 0, 0)
    root.rotation.y = 0.1 + 0.29 * load - 0.27 * flick + 1.47 * turn
    body.rotation.set(-0.12 * startle + 0.32 * turn + 0.49 * lean + 0.27 * load, 0, 0.21 * flick - 0.12 * load)
    head.rotation.set(
      -0.14 - 0.21 * startle - 0.21 * turn - 0.28 * lean + 0.16 * load - 0.2 * flick,
      0.28 * startle - 0.63 * load - 0.36 * flick - 0.39 * lean,
      -0.13 * flick,
    )
    arms[0].rotation.set(-0.4 * (1 - turn) - step - 0.66 * load, 0, -0.98 + 0.35 * load - 1.13 * flick + 0.69 * turn)
    arms[1].rotation.set(step, 0, 0.31 + 1.25 * startle + 0.96 * load + 0.6 * flick)
    for (let j = 0; j < 2; j++)
      legs[j].rotation.set((j ? -1 : 1) * 1.04 * step - 0.35 * turn - 0.46 * load - 0.32 * lean, 0, (j ? 1 : -1) * (0.13 + 0.25 * load))
    plantFeet(0.17 * startle + 0.31 * flick + 0.086 * Math.abs(step) + 0.12 * (ease(0.77, 0.85) - ease(0.85, 0.96)))
    return arms[0].localToWorld(V(0, -0.338, 0))
  }
  return { root, move, hammerFace, celebrate, runAway, plantFeet, expression, joints: { head, body, arms, legs } }
}

// Accelerate out of the throw, then keep a fast, even sprint.
function dash(time, distance) {
  const run = Math.max(0, time - 0.74)
  return distance * (run < 0.12 ? run * run / 0.24 : run - 0.06) / 0.275
}

// A separate actor keeps the player's position, equipped tool and current swing untouched.
export function escapeShot(scene) {
  const actor = worker()
  scene.add(actor.root)
  const pivot = group(scene)
  // Each footfall sheds a puff. The first kick throws a larger cloud
  // backwards, the rest unroll close to the ground behind his heels.
  const trail = group(scene)
  const dust = Array.from({ length: 7 }, (_, i) => {
    const puff = group(trail)
    for (const [x, y, r] of [[-0.61, 0.57, 0.55], [0, 0.83, 0.83], [0.66, 0.49, 0.49], [-0.2, 0.43, 0.43]]) {
      const cloud = ball(puff, i % 2 ? 0xffe5b6 : 0xffefd4, r, r, r, x, y, y < 0.45 ? 0.58 : 0, true)
      cloud.castShadow = false
    }
    ball(puff, 0xffe8b9, 0.21, 0.21, 0.21, -1.62, 1.17, 0, true).castShadow = false
    return puff
  })
  const hammer = group(pivot)
  const { standard, mega, armor } = buildHammer(hammer)
  const release = 0.58
  // The wrist rolls forward through release. Positive rotation tips the
  // head into the fall, with the handle trailing on the right.
  const gravity = 13.1
  const angle = 0.89
  const spin = 1.53
  function wrist(t) {
    const u = progressAt(t, 0.43, release)
    const reach = 1.19 - angle
    return 0.74 + 0.45 * easeAt(t, 0.2, 0.43)
      - reach * u * u * (3 - 2 * u) + spin * (release - 0.43) * u * u * (u - 1)
  }
  const hand = actor.runAway(release, 0)
  const speed = hand.clone().sub(actor.runAway(release - 0.001, 0)).multiplyScalar(1000)
  const center = V()
  let trajectory
  // Solve contact once per tool, using the bottom of the actual bevel. The
  // result is independent of frame rate, pause/resume and viewport size.
  function launch(scale, offset) {
    const start = V(-offset * Math.sin(angle), offset * Math.cos(angle), 0).add(hand)
    // Redirect the forward component of the wrist flick into the plane
    // of the throw. Preserve the arm pose and start at the exact grip.
    const drive = Math.abs(speed.z)
    const vx = speed.x - 0.22 * drive - spin * offset * Math.cos(angle)
    const vy = speed.y + 0.54 * drive - spin * offset * Math.sin(angle)
    const height = (t) => start.y + t * (vy - gravity * t / 2)
    let low = 0, high = 1.4
    for (let i = 0; i < 15; i++) {
      const t = (low + high) / 2
      pivot.rotation.z = angle + spin * t
      pivot.position.set(0, height(t), 0)
      if (floorGap(pivot) > 0) low = t
      else high = t
    }
    const hit = high
    const rebound = (gravity * hit - vy) * 0.17
    const duration = 2 * rebound / gravity
    return { scale, start, vx, height, hit, rebound, duration }
  }
  return (time, width, equipped, giant, reduced) => {
    const distance = width * 0.44 + 0.19
    const grip = actor.runAway(time, distance)
    for (const [i, puff] of dust.entries()) {
      const birth = 0.759 + i * 0.047
      const u = (time - birth) / (0.64 - 0.035 * i)
      puff.visible = !reduced && u >= 0 && u < 1
      if (!puff.visible) continue
      const scale = (0.49 - i * 0.049) * (1 - (1 - u) ** 5) * (1 - easeAt(u, 0.34, 1))
      const push = (1 - (1 - u) ** 3) * (i === 0 ? 0.64 : 0.28)
      puff.position.set(0.19 + dash(birth, distance) - push, u * u * (i % 2 ? 0.27 : 0.55), -0.23)
      puff.scale.set(scale * (1.68 - u), scale, scale)
      puff.rotation.y = 0.64 * u * (i % 2 ? 1 : -1)
    }
    for (const mesh of standard) mesh.visible = !equipped
    mega.visible = equipped
    armor.visible = giant
    const scale = equipped ? (giant ? 0.46 : 0.35) : 1
    // Estimate the mass distribution of the dense head and lighter shaft.
    const offset = equipped ? 2.18 * scale : 0.53
    hammer.scale.setScalar(scale)
    hammer.position.y = -offset
    hammer.rotation.y = 0.54
    if (time < release) {
      const a = wrist(time)
      pivot.rotation.z = a
      pivot.position.copy(center.set(-offset * Math.sin(a), offset * Math.cos(a), 0).add(grip))
      return
    }
    if (trajectory?.scale !== scale) trajectory = launch(scale, offset)
    const { start, vx, height, hit, rebound, duration } = trajectory
    const t = time - release
    pivot.position.copy(start)
    pivot.position.x += vx * Math.min(t, hit)
    if (t < hit) {
      pivot.rotation.z = angle + spin * t
      pivot.position.y = height(t)
      return
    }
    // A short, lossy bounce off the leading edge reverses the spin. Then
    // the handle rocks down and the head settles on its flat side.
    const age = t - hit
    const up = Math.min(age, duration)
    const tip = angle + spin * hit - pi / 2
    const settle = Math.max(0, age - duration)
    pivot.rotation.z = pi / 2 + tip * (1 - up / duration)
      - 0.11 * Math.sin(Math.min(pi, 24 * settle)) * Math.exp(-10 * settle)
    pivot.position.x += vx * (0.28 * up + 0.012 * (1 - Math.exp(-14 * settle)))
    pivot.position.y = 0
    pivot.position.y = up * (rebound - gravity * up / 2) - floorGap(pivot)
  }
}
// Private materials keep the particle pool independent of building finishes.
export function particle(g, index) {
  const powder = index % 4 === 3
  const geometry = powder
    ? geo('dust', () => new T.IcosahedronGeometry(0.105, 0))
    : geo('chip', () => new T.BoxGeometry(0.095, 0.14, 0.09))
  const mesh = shape(
    g,
    geometry,
    new T.MeshStandardMaterial({
      roughness: 1,
      transparent: powder,
      depthWrite: !powder,
    }),
    0,
    0,
    0,
  )
  mesh.userData.powder = powder
  mesh.castShadow = !powder
  return mesh
}
export function platform() {
  const g = group()
  box(g, dark, 1.1, 0.12, 0.93)
  for (let j = 0; j < 7; j++)
    box(g, j % 2 ? dark : brass, 0.15, 0.09, 0.95, (j - 3) * 0.155, 0.02, 0, 0.005)
  bake(g)
  return g
}
