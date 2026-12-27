import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ args: ['--use-mock-keychain'] });
try {
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:28760/');
  const { pcm, peak, rms, events } = await page.evaluate(async () => {
    const T = await import('./part-three/three.module.js');
    const audio = await import('./part-wave-orchestra/reuse/community/wave-orchestra/index.mjs');
    const piece = audio.createOrchestra(T);
    const ctx = new OfflineAudioContext(2, 44100 * 5, 44100);
    const player = audio.voices(ctx);
    let events = 0;
    for (let i = 0; i < 16; i++)
      piece.pattern.forEach((mask, j) => {
        if (mask & (1 << i)) {
          player.play(j, i * 0.1875, 0.46);
          events++;
        }
      });
    const wave = await ctx.startRendering();
    const channels = [wave.getChannelData(0), wave.getChannelData(1)];
    const samples = new Int16Array(wave.length * 2);
    let peak = 0,
      power = 0;
    for (let i = 0; i < samples.length; i++) {
      const value = channels[i % 2][i >> 1];
      peak = Math.max(peak, Math.abs(value));
      power += value * value;
      samples[i] = Math.round(value * 32767);
    }
    let pcm = '';
    const bytes = new Uint8Array(samples.buffer);
    for (let i = 0; i < bytes.length; i += 4096) pcm += String.fromCharCode(...bytes.subarray(i, i + 4096));
    piece.dispose();
    player.dispose();
    return { pcm: btoa(pcm), peak, rms: Math.sqrt(power / samples.length), events };
  });
  assert.ok(peak < 1 && rms > 0.001);
  const bytes = Buffer.from(pcm, 'base64'),
    head = Buffer.alloc(44);
  head.write('RIFF');
  head.writeUInt32LE(bytes.length + 36, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(2, 22);
  head.writeUInt32LE(44100, 24);
  head.writeUInt32LE(176400, 28);
  head.writeUInt16LE(4, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(bytes.length, 40);
  writeFileSync('orbit.wav', Buffer.concat([head, bytes]));
  console.log({ events, peak, rms });
} finally {
  await browser.close();
}
