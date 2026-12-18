import { loops } from './assets/loops.js'

// The offline build inlines the same recordings used by the development server.
const embedded = typeof __GAME_AUDIO__ === 'undefined' ? {} : __GAME_AUDIO__
const cache = new Map()
export function recording(ctx, name) {
  if (!cache.has(name)) {
    const load = fetch(embedded[name] || './assets/' + name)
      .then((response) => {
        if (!response.ok) throw Error('Cannot load ' + name)
        return response.arrayBuffer()
      })
      .then((bytes) => ctx.decodeAudioData(bytes))
      .catch((error) => {
        cache.delete(name)
        throw error
      })
    cache.set(name, load)
  }
  return cache.get(name)
}

const prepared = new WeakSet()
export async function musicTrack(ctx, mode) {
  const [name, seconds] = loops[mode]
  const buffer = await recording(ctx, name + '.mp3')
  // Both ends contain 200 ms of wrapped music. Blend corresponding samples
  // inside this margin, independent of MP3 priming and decoder padding.
  const rate = buffer.sampleRate
  const start = Math.round(0.25 * rate)
  const end = start + Math.round(seconds * rate)
  const fade = Math.round(0.09 * rate)
  if (!prepared.has(buffer)) {
    for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
      const samples = buffer.getChannelData(ch)
      for (let j = 0; j < fade; j++) {
        const a = 0.5 - 0.5 * Math.cos((Math.PI * j) / fade)
        samples[end - fade + j] = samples[end - fade + j] * (1 - a) + samples[start - fade + j] * a
      }
    }
    prepared.add(buffer)
  }
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.loop = true
  source.loopStart = start / rate
  source.loopEnd = end / rate
  return source
}
