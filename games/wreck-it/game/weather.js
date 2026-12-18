import * as T from './vendor/three.js'
import { pitch } from './physics.js'

// Use a single draw call for the gusts or dust. Time is sampled from the
// physics frame so slow-motion replays show the same weather.
export function weather(scene) {
  const geom = new T.BufferGeometry()
  const vertices = new T.Float32BufferAttribute(new Float32Array(100 * 6 * 3), 3)
  geom.setAttribute('position', vertices)
  const indices = []
  for (let k = 0; k < 100; k++) {
    const start = 6 * k
    for (let j = 0; j < 4; j++) {
      const a = start + j,
        b = start + ((j + 1) % 4)
      indices.push(a, b, start + 4, b, a, start + 5)
    }
  }
  geom.setIndex(indices)
  const cloud = new T.Mesh(
    geom,
    new T.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  )
  cloud.frustumCulled = false
  cloud.visible = false
  scene.add(cloud)
  function draw(model, frame) {
    const { wave, settlement } = frame || model
    cloud.visible = wave?.round >= 2
    if (!cloud.visible) return
    const wind = wave.round === 2
    const count = wind ? 90 : 100
    cloud.material.color.setHex(wind ? 0xffffff : 0xa56133)
    cloud.material.opacity = wind ? 0.88 : 0.78 * Math.max(0, Math.min(1, (3.6 - wave.t) * 1.8))
    geom.setDrawRange(0, count * 24)
    const h = model.site.floors * pitch + 3
    const t = wave.t
    for (let i = 0; i < count; i++) {
      const a = i * 17.71
      const age = (i * 0.731 + t * 1.5) % 1
      const x = wind
        ? ((a + t * (11 + Math.cos(i) * 2)) % 17) - 8.5
        : (a % 10.4) - 5.2 + 0.2 * age * Math.sin(a)
      const z = wind
        ? ((i * 9.89) % 12) - 6
        : 0.34 + model.sinkSide * (1.09 + age * (0.6 + 0.48 * Math.cos(i)))
      const y = wind
        ? h - ((i * 2.17 + t * 0.52) % h)
        : 0.05 - settlement + age * (1 - age) * (2 + Math.sin(i))
      const size = wind ? 0.024 : (0.09 + 0.05 * Math.cos(a)) * (1 - age)
      const w = wind ? 0.62 + 0.25 * Math.sin(i) : size
      vertices.setXYZ(i * 6, x - w, y, z)
      vertices.setXYZ(i * 6 + 1, x, y + size, z)
      vertices.setXYZ(i * 6 + 2, x + w, y, z)
      vertices.setXYZ(i * 6 + 3, x, y - size, z)
      vertices.setXYZ(i * 6 + 4, x, y, z - size)
      vertices.setXYZ(i * 6 + 5, x, y, z + size)
    }
    vertices.needsUpdate = true
  }
  return { draw }
}
