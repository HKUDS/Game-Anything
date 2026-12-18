import { musicTrack, recording } from './groove.js'
import { cues, cueRate } from './assets/cues.js'
import { clips } from './assets/shorts.js'
const backgroundLevel = 0.21
let shortBuffer, shortSource
let ctx, effectsBus, track, requested, sprite
let mode = 0,
  music = true,
  sound = true
const playing = new Set()

// Have the first contact ready even when the first gesture is a quick tap.
if (typeof OfflineAudioContext !== 'undefined') {
  const decoder = new OfflineAudioContext(1, 1, cueRate)
  loadShorts(decoder)
  recording(decoder, 'foley.wav')
    .then((buffer) => {
      sprite = buffer
    })
    .catch((error) => console.warn(error))
}

function fadeOut() {
  if (!track) return
  const now = ctx.currentTime
  track.gain.gain.setTargetAtTime(0, now, 0.052)
  track.source.stop(now + 0.28)
  track = null
}
async function changeTrack() {
  if (!ctx) return
  const target = music && !document.hidden ? mode : null
  if (target === requested) return
  requested = target
  fadeOut()
  if (target === null) return
  try {
    const source = await musicTrack(ctx, target)
    if (requested !== target || track) return
    const gain = ctx.createGain()
    source.connect(gain).connect(ctx.destination)
    gain.gain.value = 0
    gain.gain.setTargetAtTime(shortSource ? 0 : backgroundLevel, ctx.currentTime, 0.13)
    source.start(0, source.loopStart)
    track = { source, gain }
  } catch (error) {
    if (requested === target) requested = undefined
    console.warn(error)
  }
}
function stopEffects() {
  for (const src of playing) src.stop()
  playing.clear()
}
export function mix(nextMode, on) {
  if (mode !== nextMode || !on) stopShort()
  if (mode !== nextMode) stopEffects()
  mode = nextMode
  music = on
  return changeTrack()
}
export function enable(on) {
  if (!window.AudioContext) return
  if (!ctx) {
    ctx = new AudioContext()
    if (!shortBuffer) loadShorts(ctx)
    effectsBus = ctx.createGain()
    effectsBus.gain.value = 0.45
    effectsBus.connect(ctx.destination)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        stopShort()
        stopEffects()
      }
      changeTrack()
    })
  }
  sound = on
  if (!sound) stopEffects()
  if (ctx.state === 'suspended') ctx.resume()
  if (sound && !sprite) {
    recording(ctx, 'foley.wav')
      .then((buffer) => {
        sprite = buffer
      })
      .catch((error) => console.warn(error))
  }
  return changeTrack()
}

function loadShorts(decoder) {
  recording(decoder, 'shorts.wav')
    .then((buffer) => { shortBuffer = buffer })
    .catch((error) => console.warn(error))
}

// Keep the main loop running silently under the miniature score. Let the
// cadence finish over the result card, without blocking the next action.
function restoreLoop() {
  shortSource = null
  track?.gain.gain.setTargetAtTime(backgroundLevel, ctx.currentTime, 0.16)
}
export function stopShort() {
  if (!shortSource) return
  const { src, gain } = shortSource
  src.onended = null
  gain.gain.setTargetAtTime(0, ctx.currentTime, 0.012)
  src.stop(ctx.currentTime + 0.06)
  restoreLoop()
}
export function playShort(name, elapsed) {
  if (!ctx || !shortBuffer || !music || document.hidden || shortSource?.name === name) return
  const [offset, length] = clips[name]
  if (elapsed >= length) return
  stopShort()
  track?.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.036)
  const src = ctx.createBufferSource()
  const gain = ctx.createGain()
  src.buffer = shortBuffer
  gain.gain.value = 0
  gain.gain.setTargetAtTime(name === 'oops' ? 0.25 : 0.29, ctx.currentTime, 0.015)
  src.connect(gain).connect(ctx.destination)
  shortSource = { name, src, gain }
  src.onended = () => { if (shortSource?.src === src) restoreLoop() }
  src.start(0, offset + elapsed, length - elapsed)
}

// A single short, unpitched contact and an optional tail of cracking debris.
const lastVariant = new Map()
export function cue(name, level = 1, delay = 0) {
  if (!ctx || !sprite || !sound || document.hidden) return
  const variants = cues[name]
  let index = Math.floor(Math.random() * variants.length)
  if (index === lastVariant.get(name)) index = (index + 1) % variants.length
  lastVariant.set(name, index)
  const [start, length] = variants[index]
  const src = ctx.createBufferSource()
  src.buffer = sprite
  src.playbackRate.value = 0.94 + Math.random() * 0.12
  const gain = ctx.createGain()
  gain.gain.value = level
  src.connect(gain).connect(effectsBus)
  playing.add(src)
  src.onended = () => playing.delete(src)
  src.start(ctx.currentTime + delay, start / cueRate, length / cueRate)
}
export function knock(kind, broken, heavy = false) {
  const material =
    kind === 'window'
      ? 'glass'
      : kind === 'post'
        ? 'wood'
        : ['wood', 'clay', 'glass', 'metal', 'paper'].includes(kind)
          ? kind
          : 'stone'
  cue(material, broken ? 1.03 : 0.88)
  if (broken) cue(material + 'Break', 0.91, 0.014)
  if (heavy) cue('power', 1.04, 0.009)
}
export function crash(power) {
  cue('crash', power)
}
export function strain(critical, masonry) {
  cue('strain', critical ? 0.83 : masonry ? 0.44 : 0.23, 0.055)
}
