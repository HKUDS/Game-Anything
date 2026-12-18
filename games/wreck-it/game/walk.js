import { pitch } from './physics.js'
const clamp = (x, a, b) => Math.max(a, Math.min(x, b))
const radius = 0.305
// Resolve short walking steps against the footprint of each obstacle.
// A floor switch uses a clear landing, so it never places the player inside furniture.
export class Walker {
  constructor() {
    this.reset()
  }
  reset() {
    this.active = false
    this.reachScale = 1
    this.surfaceY = null
    this.f = 0
    this.x = -1.55
    this.z = 3.65
    this.yaw = 0
    this.tilt = 0.295
    this.zoom = 1
    this.face = Math.PI
    this.keys = new Set()
    this.pad = { x: 0, y: 0 }
    this.target = null
  }
  clear() {
    this.keys.clear()
    this.pad = { x: 0, y: 0 }
  }
  get y() {
    if (this.surfaceY !== null) return this.surfaceY
    return (
      this.f * pitch +
      (this.f ? 0.026 : Math.abs(this.x) < 3.65 && Math.abs(this.z) < 2.45 ? 0.07 : 0.015)
    )
  }
  objects(m) {
    return m.parts
      .filter(
        (i) =>
          !i.tile &&
          m.body(i).isEnabled() &&
          (m.sandbox && m.wrecked
            ? Math.abs(m.body(i).translation().y - this.y - 1.1) < 1.54
            : i.room === this.f),
      )
      .map((i) => {
        const p = m.body(i).translation()
        const { w, l } = i.surface ?? i
        return { i, x: p.x, z: p.z, w, l }
      })
  }
  correct(m, dx = 0, dz = 0) {
    const blocks = this.objects(m).filter(
      (b) =>
        !['lamp', 'mug', 'book', 'trim'].includes(b.i.kind) && (!m.wrecked || b.i.kind === 'street'),
    )
    if (this.f) {
      for (const { vertical, k, lo, hi } of m.decks[this.f - 1].deck.edges) {
        blocks.push({
          x: vertical ? k : (lo + hi) / 2,
          z: vertical ? (lo + hi) / 2 : k,
          w: vertical ? 0.04 : hi - lo,
          l: vertical ? hi - lo : 0.04,
        })
      }
    }
    if (!this.f && !m.sandbox)
      for (const [x, z, w, l] of [
        [-4.25, -1.45, 1, 1],
        [4.18, -2.43, 1, 1],
        [-4.26, 0.56, 0.86, 2],
        [4.36, 0.56, 0.86, 2],
        [-3.91, 3.34, 0.92, 0.61],
        [4.56, 2.43, 0.44, 0.44],
        [3.53, 4.03, 1.22, 0.41],
      ])
        blocks.push({ x, z, w, l })
    const n = Math.ceil(Math.hypot(dx, dz) / 0.12) || 1
    for (let j = 0; j < n; j++) {
      this.x += dx / n
      this.z += dz / n
      for (let pass = 0; pass < 3; pass++) {
        this.x = clamp(this.x, this.f ? -3.19 : -4.85, this.f ? 3.19 : 4.85)
        this.z = clamp(this.z, this.f ? -2.04 : -3.64, this.f ? 2.04 : 4.17)
        for (const b of blocks) {
          const x = this.x - b.x,
            z = this.z - b.z
          const ex = x - clamp(x, -b.w / 2, b.w / 2),
            ez = z - clamp(z, -b.l / 2, b.l / 2),
            d = Math.hypot(ex, ez)
          if (d >= radius) continue
          if (d > 0.0001) {
            this.x += (ex * (radius - d)) / d
            this.z += (ez * (radius - d)) / d
          } else if (b.w / 2 - Math.abs(x) < b.l / 2 - Math.abs(z))
            this.x = b.x + (Math.sign(x) || 1) * (b.w / 2 + radius)
          else this.z = b.z + (Math.sign(z) || 1) * (b.l / 2 + radius)
        }
      }
    }
  }
  changeFloor(m) {
    this.f = (this.f + 1) % m.site.floors
    const landing = this.f ? m.decks[this.f - 1].deck.landing : [-1.55, 3.65]
    this.x = landing[0]
    this.z = landing[1]
    this.face = Math.PI
    this.yaw = 0
    this.target = null
    this.clear()
    this.correct(m)
  }
  nearby(m) {
    const choices = []
    const objects = this.objects(m)
    for (const b of objects) {
      const dx = clamp(this.x, b.x - b.w / 2, b.x + b.w / 2) - this.x
      const dz = clamp(this.z, b.z - b.l / 2, b.z + b.l / 2) - this.z
      const d = Math.hypot(dx, dz)
      if (d > 1.84 * this.reachScale) continue
      if (
        objects.some((o) => {
          if (o.i.prop || o.i === b.i) return false
          for (let t = 0.1; t < 1; t += 0.09)
            if (Math.abs(this.x + dx * t - o.x) < o.w / 2 && Math.abs(this.z + dz * t - o.z) < o.l / 2)
              return true
          return false
        })
      )
        continue
      const forward = -(dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw)) / Math.max(0.01, d)
      if (forward < -0.12) continue
      choices.push({ i: b.i, weight: d - 0.53 * forward + (b.i.kind === 'lamp' ? 1.3 : 0) })
    }
    if (m.sandbox) {
      for (const i of m.tiles) {
        const body = m.body(i)
        if (!body.isEnabled()) continue
        const p = body.translation()
        const dx = Math.max(0, Math.abs(this.x - p.x) - i.w / 2),
          dz = Math.max(0, Math.abs(this.z - p.z) - i.l / 2)
        const d = Math.hypot(dx, dz)
        if (d > 1.72 * this.reachScale || p.y < this.y - 1.4 || p.y > this.y + 2.83) continue
        choices.push({ i, weight: 4 + d + (p.y > this.y + 1 ? 0.08 : 0) })
      }
    }
    return choices.sort((a, b) => a.weight - b.weight).map((c) => c.i)
  }
  floorHeight(m) {
    for (let f = this.f; f >= 0; f--) {
      const slab = f ? m.decks[f - 1] : m.items[0]
      for (const i of slab.tiles) {
        const b = m.body(i)
        if (!b.isEnabled()) continue
        const p = b.translation()
        if (Math.abs(this.x - p.x) > i.w / 2 + 0.035 || Math.abs(this.z - p.z) > i.l / 2 + 0.035)
          continue
        this.f = f
        return p.y + i.h / 2 + (i.onWood ? 0.07 : 0.026)
      }
    }
    this.f = 0
    return -0.835
  }
  tick(m, dt) {
    if (m.sandbox) this.surfaceY = this.floorHeight(m)
    const down = (...codes) => Number(codes.some((k) => this.keys.has(k)))
    const sx = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft') + this.pad.x
    const sy = down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown') - this.pad.y
    const length = Math.hypot(sx, sy),
      speed = (dt * (down('ShiftLeft', 'ShiftRight') ? 5.3 : 3.16)) / Math.max(1, length)
    if (length > 0.02) {
      const dx = speed * (sx * Math.cos(this.yaw) - sy * Math.sin(this.yaw))
      const dz = -speed * (sy * Math.cos(this.yaw) + sx * Math.sin(this.yaw))
      this.face = Math.atan2(dx, dz)
      this.correct(m, dx, dz)
      this.target = null
    }
    const nearby = this.nearby(m)
    if (!nearby.includes(this.target)) this.target = nearby[0]
    if (!length && this.target) {
      const p = m.sandbox ? m.body(this.target).translation() : this.target
      this.face = Math.atan2(p.x - this.x, p.z - this.z)
    }
  }
}
