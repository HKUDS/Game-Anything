import { dt } from './physics.js'

export const waves = [
  { name: '地震', event: '屋顶空投', amplitude: 2.5, seconds: 3.2 },
  { name: '大风', event: '横风过境', amplitude: 0, seconds: 4 },
  { name: '地基沉降', event: '地面连续下陷', amplitude: 0, seconds: 4 },
]
// Start and impact ticks drive both feedback and the kinematic ground.
export const drops = [
  { start: 0, end: 77, fraction: 0.35 },
  { start: 144, end: 257, fraction: 0.65 },
]
export function revealSettlement(m) {
  m.sinkSide ??= Math.random() < 0.5 ? 1 : -1
}
// Work in the accelerating ground frame. All free objects experience the
// same inertial acceleration. The wind adds a separate impulse to each slab.
export function excite(m, round, tick, stage = round) {
  const { seconds, amplitude } = waves[round - 1]
  const t = tick * dt
  const envelope = Math.max(0, Math.min(1, t * 2.8, (seconds - t) * 2.6))
  const a = amplitude * envelope * (round === 1 && stage === 2 ? 1.65 : 1)
  const x = a * (0.8 * Math.sin(10 * t) + 0.27 * Math.sin(24 * t))
  const z = a * (0.72 * Math.sin(8.2 * t + 0.8) + 0.31 * Math.sin(16 * t))
  m.world.gravity = { x, y: -14, z }
  if (round === 1 && tick === 0) m.body(m.delivery).setEnabled(true)
  if (round === 2) {
    const gust =
      (stage === 1 ? 2.6 : 3.6) * (0.8 + 0.45 * Math.sin(4 * t) + 0.24 * Math.sin(9 * t)) * envelope
    for (const d of m.decks)
      m.body(d).applyImpulse({ x: d.m * dt * gust * (1 + d.f * 0.4), y: 0, z: 0 }, true)
  }
  if (round === 3) {
    // Two permanent drops, with a short pause before the larger one.
    revealSettlement(m)
    // Rear support lines and the narrow stepped plan need smaller drops.
    const depth = m.sinkSide < 0 ? 0.13 : m.index === 8 ? 0.16 : 0.25
    let drop = 0
    for (const { start, end, fraction } of drops) {
      const u = Math.min(1, Math.max(0, (tick - start) / (end - start)))
      drop += fraction * u * u * (3 - 2 * u)
    }
    m.settleGround(depth * drop)
  }
  m.wave = { round, t, x, z }
}
export function calm(m) {
  m.world.gravity = { x: 0, y: -14, z: 0 }
  m.wave = null
}
