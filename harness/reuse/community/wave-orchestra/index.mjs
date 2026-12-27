import {
  sheet,
  plate,
  pi,
  tau,
  sin,
  cos,
  random,
  clamp,
  hypot,
  path,
  disk,
  text,
} from '../printroom/stage.mjs';
const colors = ['#fa847e', '#ffa448', '#ffe7a7', '#98f3e6', '#a39afc', '#df87f9'];
const pitch = [146.83, 220, 293.66, 369.99, 440, 554.37];
// A stereo instrument bus. The audio clock schedules every note independently of drawing.
export function voices(ctx) {
  const bus = ctx.createGain(),
    out = ctx.createDynamicsCompressor(),
    tap = ctx.createDelay(),
    feedback = ctx.createGain(),
    tone = ctx.createBiquadFilter();
  tap.delayTime.value = 0.375;
  feedback.gain.value = 0.23;
  tone.frequency.value = 3100;
  bus.gain.value = 0.41;
  bus.connect(out);
  bus.connect(tap).connect(tone).connect(feedback);
  feedback.connect(tap);
  feedback.connect(out);
  out.connect(ctx.destination);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  out.connect(analyser);
  function play(track, start, bright = 0.5) {
    const pan = ctx.createStereoPanner();
    pan.pan.value = (track - 2.5) * 0.24;
    pan.connect(bus);
    const low = track < 2;
    for (const [ratio, amount, span] of low
      ? [
          [1, 0.31, 1.14],
          [2, 0.092, 0.87],
          [3, 0.028, 0.49],
        ]
      : [
          [1, 0.245, 1.23],
          [2.005, 0.111, 0.68],
          [3.98, 0.058, 0.34],
          [6.11, 0.042, 0.13],
        ]) {
      const o = ctx.createOscillator(),
        env = ctx.createGain(),
        vib = ctx.createOscillator(),
        depth = ctx.createGain();
      o.type = low ? 'triangle' : 'sine';
      o.frequency.value = pitch[track] * ratio;
      vib.frequency.value = 4.5 + 0.07 * track;
      depth.gain.value = low ? 1.6 : 0.48;
      vib.connect(depth).connect(o.detune);
      o.connect(env).connect(pan);
      env.gain.setValueAtTime(0, start);
      env.gain.linearRampToValueAtTime(
        amount * (ratio > 1 ? 0.18 + bright : 1),
        start + (low ? 0.064 : 0.006),
      );
      env.gain.exponentialRampToValueAtTime(0.0001, start + span);
      for (const node of [vib, o]) {
        node.start(start);
        node.stop(start + span + 0.02);
      }
    }
  }
  return {
    play,
    analyser,
    dispose() {
      for (const n of [feedback, tap, out, bus, analyser, tone]) n.disconnect();
    },
  };
}
export function createOrchestra(T) {
  const g = sheet(),
    stage = plate(T, g),
    r = random(76),
    stars = Array.from({ length: 570 }, () => [r() * 1200, r() * 720, 0.3 + r() * 0.96]);
  const pattern = [0x0101, 0x1010, 0x0249, 0x4110, 0x1422, 0x8084];
  let playing = false,
    ctx,
    instrument,
    next = 0,
    step = 0,
    notes = 0,
    bright = 0.46;
  const wave = new Uint8Array(512),
    levels = Array(6).fill(0);
  function input(type, x, y) {
    if (type === 'action') {
      if (!ctx) {
        ctx = new AudioContext();
        instrument = voices(ctx);
      }
      playing = !playing;
      if (playing) {
        ctx.resume();
        next = ctx.currentTime + 0.028;
      } else ctx.suspend();
    }
    if (type === 'down') {
      const row = Math.round((hypot(x - 600, y - 360) - 153) / 31);
      if (row < 0 || row > 5) return;
      const slot = (Math.round((Math.atan2(x - 600, 360 - y) * 16) / tau) + 16) % 16;
      pattern[row] ^= 1 << slot;
      levels[row] = 1;
      if (playing) instrument.play(row, ctx.currentTime, bright);
    }
    if (type === 'drag') bright = clamp(x / 1200);
  }
  function update(dt, t) {
    if (playing) {
      const now = ctx.currentTime;
      if (next < now - 0.4) next = now + 0.015;
      while (next < now + 0.11) {
        for (let j = 0; j < 6; j++)
          if (pattern[j] & (1 << (step % 16))) {
            instrument.play(j, next, bright);
            levels[j] = 1;
            notes++;
          }
        step++;
        next += 0.1875;
      }
      instrument.analyser.getByteTimeDomainData(wave);
    }
    const grad = g.createRadialGradient(600, 360, 20, 600, 360, 690);
    grad.addColorStop(0, '#481b58');
    grad.addColorStop(0.55, '#19172f');
    grad.addColorStop(1, '#090c19');
    g.fillStyle = grad;
    g.fillRect(0, 0, 1200, 720);
    for (const [x, y, s] of stars) disk(g, x, y, s, '#d5baef8a');
    const playhead = playing ? ((step - (next - ctx.currentTime) / 0.1875) * tau) / 16 : t * 0.16;
    g.save();
    g.translate(600, 360);
    g.globalCompositeOperation = 'lighter';
    for (let row = 0; row < 6; row++) {
      levels[row] *= Math.exp(-4.2 * dt);
      const c = colors[row],
        radius = 153 + row * 31;
      for (let j = 0; j < 16; j++) {
        const a = (j * tau) / 16;
        g.beginPath();
        g.arc(0, 0, radius, a + 0.026, a + tau / 16 - 0.026);
        g.lineWidth = 1.25;
        g.strokeStyle = c + '5a';
        g.stroke();
        const x = radius * sin(a),
          y = -radius * cos(a);
        if (pattern[row] & (1 << j)) {
          const power = levels[row];
          g.shadowBlur = 14 + 12 * power;
          g.shadowColor = c;
          disk(g, x, y, 7 + power * 4, c);
          disk(g, x, y, 3, '#fff');
          g.shadowBlur = 0;
        } else disk(g, x, y, 2.3, c + '89');
      }
      for (let k = 0; k < 10; k++) {
        g.beginPath();
        for (let i = -300; i <= 300; i += 2) {
          const u = i / 300,
            a = pi * u * 2,
            rad = radius + (0.4 + levels[row]) * 17 * sin(a * 4 + t + k * 0.12);
          const x = rad * 1.85 * u,
            y =
              48 * sin(a + row * 0.34 + t * 0.5) +
              96 * sin(2 * a + row * 0.76 + k * 0.05) * cos(u * 4 + t * 0.2) +
              levels[row] * 38 * cos(a * 6);
          g.lineTo(x, y);
        }
        g.lineWidth = 0.8;
        g.strokeStyle = c + '2e';
        g.stroke();
      }
    }
    for (let k = 0; k < 9; k++) {
      const shape = [];
      for (let i = 0; i < 512; i++) {
        const a = (i / 512) * tau,
          d = playing ? (wave[i] - 128) / 128 : 0.24 * sin(a * 5 + t);
        const r = 79 + 35 * d + 9 * sin(3 * a + t + k * 0.11) + k * 3;
        shape.push([r * cos(a), r * sin(a)]);
      }
      path(g, shape, null, colors[k % 6] + '94', 1.1);
    }
    path(
      g,
      [
        [129 * sin(playhead), -129 * cos(playhead)],
        [332 * sin(playhead), -332 * cos(playhead)],
      ],
      null,
      '#fffde3',
      2,
    );
    g.restore();
    text(g, 'ORBIT', 50, 77, 'italic 54px Georgia', '#ffddca');
    text(g, 'POLYPHONY   •   06', 54, 109, '14px monospace', '#f59dcf');
    for (let i = 0; i < 6; i++) {
      const y = 523 + i * 25;
      g.fillStyle = colors[i];
      g.fillRect(53, y, 18 + levels[i] * 112, 3);
      text(g, ['D3', 'A3', 'D4', 'F♯4', 'A4', 'C♯5'][i], 185, y + 6, '14px monospace', colors[i]);
    }
    text(g, playing ? 'LIVE / 80 BPM' : 'READY / 80 BPM', 1153, 664, '18px monospace', '#9af2df', 'right');
    return (
      (playing ? '演奏中' : '已暂停') + '　·　音符 ' + notes + '　·　亮度 ' + Math.round(bright * 100) + '%'
    );
  }
  return {
    ...stage,
    input,
    update,
    get notes() {
      return notes;
    },
    get pattern() {
      return [...pattern];
    },
    dispose() {
      instrument?.dispose();
      ctx?.close();
      stage.dispose();
    },
  };
}
