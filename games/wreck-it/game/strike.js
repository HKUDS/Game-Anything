import { pitch } from './physics.js'
// A swing and its impact share the same fixed-step clock as the simulation.
const standard = { cycle: 40, contact: 28, peak: 17, rapid: false }
const quick = { cycle: 18, contact: 12, peak: 7, rapid: true }
const clamp = (x, l, h) => Math.max(l, Math.min(h, x))
export function planStrike(job, walk, root, rapid = false, sandbox = false) {
  const { i, pos } = job
  const from = walk.active ? walk : root
  const faceX = walk.active
    ? from.x - pos.x
    : i.side || (!i.wall && i.z === 0)
      ? (Math.sign(i.x) || 1) * 2
      : 0
  const faceZ = walk.active ? from.z - pos.z : faceX === 0 ? (Math.sign(i.z) || 1) * 2 : 0
  const { w, l } = i.surface ?? i
  const x = i.tile ? pos.x : pos.x + clamp(faceX, -w / 2, w / 2),
    z = i.tile ? pos.z : pos.z + clamp(faceZ, -l / 2, l / 2)
  const face = Math.atan2(x - pos.x - faceX, z - pos.z - faceZ)
  const nx = Math.sin(face),
    nz = Math.cos(face)
  const reach = 1.09
  const y = sandbox
    ? walk.active
      ? walk.y
      : Math.max(-0.84, pos.y + (i.tile ? i.h / 2 : -i.h / 2) + 0.02)
    : i.room * pitch + (i.room ? 0.026 : 0.045)
  const height = i.tile
    ? pos.y > y + 1
      ? 2.17
      : 0.1
    : i.prop
      ? clamp(pos.y - y + i.h * 0.24, 0.16, 1.98)
      : 1.04
  const start = { x: from.x, y: from.y, z: from.z }
  const end = { x: x - nx * reach, y, z: z - nz * reach }
  const distance = Math.hypot(start.x - end.x, start.z - end.z, start.y - end.y)
  const approach = clamp(Math.ceil(distance * (walk.active ? 17 : 9)), 5, 44)
  return {
    i,
    face,
    start,
    end,
    approach: rapid ? Math.min(7, approach) : approach,
    tempo: rapid ? quick : standard,
    tick: 0,
    height,
    contact: { x, y: i.tile ? pos.y + ((pos.y > y + 1 ? -1 : 1) * i.h) / 2 : y + height, z },
  }
}
// Sandbox windup overlaps the approach. Pose, audio and damage use the same beat.
export function swingBeat(job) {
  return (job.tick - (job.tempo.rapid ? 0 : job.approach)) % job.tempo.cycle
}
export function swingPose(job) {
  const { cycle: cycleTicks, contact: contactTick, peak } = job.tempo
  const beat = Math.max(0, swingBeat(job))
  const ease = (v) => v * v * (3 - 2 * v)
  const lift =
    beat < peak
      ? ease(beat / peak)
      : beat < contactTick
        ? 1 - ((beat - peak) / (contactTick - peak)) ** 2
        : 0
  const recoil =
    beat < contactTick ? 0 : Math.sin((Math.PI * (beat - contactTick)) / (cycleTicks - contactTick))
  const u = clamp(job.tick / job.approach, 0, 1)
  return { lift, recoil, beat, u, adjust: (job.height - 1.04) * (1 - lift) }
}
