// MIT · games/wreck-it/game/art.js · see LICENSE and provenance.json
export function workshop(THREE) {
  // Project a subdivided box onto the rounded edges of its inner core.
  class RoundedBoxGeometry extends THREE.BoxGeometry {
    constructor(w,h,d,segments,r){
      super(w,h,d,3,3,3)
      const {position,normal}=this.attributes
      r=Math.min(r,w/2,h/2,d/2)
      const p=new THREE.Vector3(),n=p.clone()
      for(let i=0;i<position.count;i++){
        p.fromBufferAttribute(position,i)
        n.set(Math.abs(p.x)>w*.4?Math.sign(p.x):0,Math.abs(p.y)>h*.4?Math.sign(p.y):0,Math.abs(p.z)>d*.4?Math.sign(p.z):0).normalize()
        p.set(Math.sign(p.x)*(w/2-r),Math.sign(p.y)*(h/2-r),Math.sign(p.z)*(d/2-r)).addScaledVector(n,r)
        position.setXYZ(i,p.x,p.y,p.z)
        normal.setXYZ(i,n.x,n.y,n.z)
      }
    }
  }
  const T={...THREE,RoundedBoxGeometry}
  const V = (...a) => new T.Vector3(...a)
  const pi = Math.PI
  const cream = 0xfff1cb,
    white = 0xfff9e8,
    dark = 0x273640,
    brass = 0xffb844,
    timber = 0xc4783f,
    red = 0xf05530,
    green = 0x3a8963
  let seed=751
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  function group(parent, x = 0, y = 0, z = 0) {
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

  function dispose(root){
    root.removeFromParent()
    root.traverse(o=>{if(o.geometry?.userData.baked)o.geometry.dispose()})
    for(const resource of [...materials.values(),...geometries.values(),painted,shade.map,shade])resource.dispose()
  }
  return {T,V,pi,cream,white,dark,brass,timber,red,green,rand,group,box,ball,cyl,tor,stick,bake,ao,dispose}
}
