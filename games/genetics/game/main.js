// What Will Bloom — the view. Draws the glasshouse from state every frame; every player action is a
// DOM control carrying data-ga-action that calls the same kernel step() the agents use.
(async function () {
  const I = await window.GAI18n;
  const t = (k, v) => I.t(k, v);
  const R = window.GAME_RULES, H = R.helpers;
  const K = window.GAKernel(R);
  const api = K.api;
  const params = new URLSearchParams(location.search);
  const FAST = params.has('fast');
  const RM = matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => FAST || RM.matches;
  let seed = Number(params.get('seed')) || 1;
  api.reset(seed);
  window.__GA__ = api;

  const $ = (id) => document.getElementById(id);
  const canvas = $('stage'), g = canvas.getContext('2d');
  const overlay = $('overlay'), hud = $('hud'), card = $('card'), endEl = $('end');
  const S = () => K.S;

  // ---------------------------------------------------------------- assets
  const IMG = {};
  const names = ['bg-wide.jpg', 'bg-tall.jpg', 'bench.png', 'pot-a.png', 'pot-b.png', 'pot-c.png', 'tag.png', 'bee.png',
    'brush.png', 'seal.png', 'packet.png', 'sprout-1.png', 'sprout-2.png',
    ...[0, 1, 2].flatMap((c) => [`flower-${c}-plain.png`, `flower-${c}-frilly.png`]),
    ...['hazel', 'florist', 'boy', 'twins', 'merchant'].flatMap((n) => [0, 1, 2].map((k) => `${n}-${k}.png`))];
  const ready = Promise.all(names.map((n) => new Promise((res) => {
    const im = new Image();
    im.onload = () => { IMG[n.replace(/\.\w+$/, '')] = im; res(); };
    im.onerror = res;
    im.src = `assets/${n}`;
  })));
  const img = (n) => IMG[n];

  // ---------------------------------------------------------------- audio (synthesised, starts on first gesture)
  let AC = null;
  const audio = () => {
    if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { AC = null; } }
    return AC;
  };
  function tone(freq, dur = 0.25, type = 'sine', vol = 0.08, delay = 0) {
    const a = AC; if (!a || a.state !== 'running') return;
    const o = a.createOscillator(), v = a.createGain();
    o.type = type; o.frequency.value = freq;
    const t0 = a.currentTime + delay;
    v.gain.setValueAtTime(0, t0); v.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    v.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    o.connect(v).connect(a.destination); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  const SFX = {
    pick: () => { tone(660, 0.18, 'triangle', 0.06); tone(990, 0.2, 'sine', 0.03, 0.05); },
    buzz: () => { const a = AC; if (!a || a.state !== 'running') return; const o = a.createOscillator(), v = a.createGain(), l = a.createOscillator(), lg = a.createGain();
      o.type = 'sawtooth'; o.frequency.value = 180; l.frequency.value = 23; lg.gain.value = 18; l.connect(lg).connect(o.frequency);
      const t0 = a.currentTime; v.gain.setValueAtTime(0.0001, t0); v.gain.linearRampToValueAtTime(0.025, t0 + 0.1); v.gain.linearRampToValueAtTime(0.0001, t0 + 0.9);
      o.connect(v).connect(a.destination); o.start(); l.start(); o.stop(t0 + 1); l.stop(t0 + 1); },
    bloom: (i, good) => tone([523, 587, 659, 784, 880][i % 5] * (good ? 2 : 1), good ? 0.6 : 0.35, 'sine', good ? 0.08 : 0.05, 0.9 + i * 0.22),
    yay: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.5, 'triangle', 0.06, i * 0.09)),
    no: () => { tone(220, 0.35, 'square', 0.03); tone(165, 0.45, 'square', 0.03, 0.12); },
    soft: () => tone(330, 0.2, 'sine', 0.04),
    page: () => tone(140, 0.12, 'triangle', 0.03),
  };

  // ---------------------------------------------------------------- layout (world units → screen)
  const LAND = {
    w: 1600, h: 900, tall: 300, potW: 100,
    benches: [{ x: 800, y: 776, w: 1300 }],
    pot: (i) => ({ x: 800 + [-55, 55, -165, 165, -275, 275, -385, 385, -495, 495][i] * 1.08, y: 766 }),
    cust: { x: 150, y: 905, h: 540 }, hazel: { x: 1455, y: 910, h: 600 },
    card: { x: 545, y: 66, w: 510, h: 230 },
  };
  const PORT = {
    w: 900, h: 1900, tall: 330, potW: 128,
    benches: [{ x: 450, y: 1322, w: 890 }, { x: 450, y: 1762, w: 890 }],
    pot: (i) => ({ x: 450 - 340 + (i % 5) * 170, y: i < 5 ? 1310 : 1750 }),
    cust: { x: 205, y: 1010, h: 430 }, hazel: { x: 700, y: 1010, h: 440 },
    card: { x: 30, y: 150, w: 840, h: 236 },
  };
  const cam = { W: 0, H: 0, s: 1, ox: 0, oy: 0, L: LAND, dpr: 1 };
  function resize() {
    cam.dpr = Math.min(2, window.devicePixelRatio || 1);
    cam.W = innerWidth; cam.H = innerHeight;
    canvas.width = Math.round(cam.W * cam.dpr); canvas.height = Math.round(cam.H * cam.dpr);
    canvas.style.width = `${cam.W}px`; canvas.style.height = `${cam.H}px`;
    cam.L = cam.W / cam.H < 0.9 ? PORT : LAND;
    const L = cam.L;
    cam.s = Math.min(cam.W / L.w, cam.H / L.h);
    cam.ox = (cam.W - L.w * cam.s) / 2;
    cam.oy = cam.L === PORT ? Math.min((cam.H - L.h * cam.s) * 0.35, 40) : (cam.H - L.h * cam.s) / 2;
    document.body.classList.toggle('portrait', cam.L === PORT);
    paper = null;
  }
  const sx = (x) => cam.ox + x * cam.s, sy = (y) => cam.oy + y * cam.s;

  // ---------------------------------------------------------------- paper grain (made once per size)
  let paper = null;
  function makePaper() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const p = c.getContext('2d');
    let r = 12345; const rnd = () => ((r = (r * 1103515245 + 12345) >>> 0) / 4294967296);
    const d = p.createImageData(256, 256);
    for (let i = 0; i < d.data.length; i += 4) {
      const v = 200 + rnd() * 55;
      d.data[i] = v; d.data[i + 1] = v * 0.97; d.data[i + 2] = v * 0.9; d.data[i + 3] = 255;
    }
    p.putImageData(d, 0, 0);
    p.globalAlpha = 0.25; p.strokeStyle = '#8a7356';
    for (let k = 0; k < 40; k++) { p.beginPath(); const x = rnd() * 256, y = rnd() * 256; p.moveTo(x, y); p.quadraticCurveTo(x + rnd() * 20, y + rnd() * 10, x + rnd() * 30 - 15, y + rnd() * 30); p.stroke(); }
    const v = document.createElement('canvas'); v.width = Math.ceil(cam.W); v.height = Math.ceil(cam.H);
    const q = v.getContext('2d');
    const grd = q.createRadialGradient(cam.W / 2, cam.H * 0.45, Math.min(cam.W, cam.H) * 0.3, cam.W / 2, cam.H * 0.5, Math.max(cam.W, cam.H) * 0.75);
    grd.addColorStop(0, 'rgba(255,240,210,0)'); grd.addColorStop(1, 'rgba(92,70,40,0.28)');
    q.fillStyle = grd; q.fillRect(0, 0, v.width, v.height);
    paper = { tile: g.createPattern(c, 'repeat'), vignette: v };
  }

  // ---------------------------------------------------------------- view state
  const plantFx = new Map();   // plant id -> { born, from }
  const fx = [];               // transient effects
  const motes = Array.from({ length: 26 }, (_, i) => ({ x: (i * 397) % 1600, y: 120 + ((i * 211) % 600), p: i * 1.7 }));
  let scene = { who: S().order.who, mood: 0, moodUntil: 0, hazel: 0, hazelUntil: 0, swapAt: 0, nextWho: null };
  let tut = { last: null };
  let prevPots = clonePots();
  let ghosts = [];
  let say = { key: `say.${S().order.id}.hello`, at: 0 };
  let think = { key: `think.${S().order.id}`, at: 0 };
  let endShownAt = 0;
  let pending = null;          // greeting of the next customer, shown on the frame clock after the swap
  function clonePots() { return S().pots.map((p) => (p ? { ...p, g: [...p.g] } : null)); }
  const now = () => performance.now();

  function onStep({ act, events, pots, lost }) {
    const T = now();
    // reduced motion: a pose lasts until the next action instead of running out on a timer
    if (still()) { scene.mood = 0; scene.hazel = 0; }
    tut.last = act ? act.id : null;
    const s = { pots, lost };
    for (const e of events) {
      if (e.kind === 'pick') { SFX.pick(); fx.push({ kind: 'pick', at: e.at, t0: T }); }
      if (e.kind === 'drop') { SFX.soft(); fx.push({ kind: 'drop', at: e.at, t0: T }); }
      if (e.kind === 'compost') {
        SFX.page(); const p = prevPots[e.at];
        if (p) ghosts.push({ plant: p, at: e.at, t0: T, kind: 'compost' });
      }
      if (e.kind === 'cross') {
        SFX.buzz();
        fx.push({ kind: 'bee', a: e.a, b: e.b, t0: T });
        e.kids.forEach((k, i) => {
          const p = s.pots[k];
          plantFx.set(p.id, { born: T + 900 + i * 220, good: e.wanted.includes(k) });
          SFX.bloom(i, e.wanted.includes(k));
          if (e.wanted.includes(k)) fx.push({ kind: 'sparkle', at: k, t0: T + 900 + i * 220 + 700 });
        });
        think = { key: e.wanted.length ? 'think.look' : 'think.grow', at: T };
        scene.hazel = e.wanted.length ? 1 : 0; scene.hazelUntil = T + 2600;
      }
      if (e.kind === 'wait' || e.kind === 'dusk') { SFX.page(); fx.push({ kind: 'week', t0: T }); think = { key: 'think.wait', at: T }; }
      if (e.kind === 'reject') {
        SFX.no();
        const p = prevPots[e.at];
        fx.push({ kind: 'reject', at: e.at, t0: T, plant: p, sown: e.sown });
        scene.mood = 2; scene.moodUntil = T + 2400; scene.hazel = 2; scene.hazelUntil = T + 2400;
        say = { key: e.why === 'line' ? 'say.line' : 'say.wrong', at: T };
        if (e.sown) fx.push({ kind: 'growout', t0: T, sown: e.sown, plant: p });
      }
      if (e.kind === 'accept') {
        SFX.yay();
        const p = prevPots[e.at];
        ghosts.push({ plant: p, at: e.at, t0: T, kind: 'deliver' });
        if (e.sown) fx.push({ kind: 'growout', t0: T, sown: e.sown, plant: p });
        fx.push({ kind: 'confetti', t0: T });
        scene.mood = 1; scene.moodUntil = T + 2600; scene.hazel = 1; scene.hazelUntil = T + 2600;
        say = { key: 'say.thanks', at: T };
      }
      if (e.kind === 'late') { SFX.no(); scene.mood = 2; scene.moodUntil = T + 1e9; scene.hazel = 2; scene.hazelUntil = T + 1e9; say = { key: 'say.late', at: T }; }
      if (e.kind === 'restock') think = { key: 'think.restock', at: T };
      if (e.kind === 'arrive') {
        const delay = still() ? 0 : 1700;
        scene.swapAt = T + delay; scene.nextWho = e.who;
        // the old customer's plants leave with them; the new cuttings pop in after the swap
        prevPots.forEach((p, i) => { if (p) ghosts.push({ plant: p, at: i, t0: T + delay * 0.5, kind: 'fade' }); });
        s.pots.forEach((p) => { if (p) plantFx.set(p.id, { born: T + delay + 200, pop: true }); });
        pending = { at: T + delay, order: e.order };
      }
    }
    if (s.lost) { scene.mood = 2; scene.moodUntil = T + 1e9; scene.hazel = 2; scene.hazelUntil = T + 1e9; }
    prevPots = pots;
  }
  // Kernel events are queued and drawn once per task: an agent planning ahead steps and restores the
  // state thousands of times inside one call, and only what is left at the end is shown and heard.
  let queued = [], scheduled = false;
  function flush() {
    scheduled = false;
    const q = queued; queued = [];
    for (const x of q) onStep(x);
    layout();
  }
  K.on((ev, act) => {
    if (!scheduled) { scheduled = true; queueMicrotask(flush); }
    if (ev === 'step') queued.push({ act, events: JSON.parse(JSON.stringify(S().events)), pots: clonePots(), lost: S().lost });
    else {
      queued = [];
      plantFx.clear(); fx.length = 0; ghosts = []; pending = null; prevPots = clonePots(); tut.last = null;
      scene = { who: S().order.who, mood: 0, moodUntil: 0, hazel: 0, hazelUntil: 0, swapAt: 0, nextWho: null };
      say = { key: `say.${S().order.id}.hello`, at: 0 }; think = { key: `think.${S().order.id}`, at: 0 };
      endShownAt = 0;
    }
  });

  // ---------------------------------------------------------------- drawing helpers
  const ease = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
  function drawSprite(name, x, y, h, { anchor = 'bottom', alpha = 1, flip = false, rot = 0, sw } = {}) {
    const im = img(name); if (!im) return;
    const w = sw ?? (h * im.width / im.height);
    g.save(); g.globalAlpha *= alpha; g.translate(x, y); if (rot) g.rotate(rot); if (flip) g.scale(-1, 1);
    const oy = anchor === 'bottom' ? -h : anchor === 'center' ? -h / 2 : 0;
    g.drawImage(im, -w / 2, oy, w, h); g.restore();
  }
  function plantHeight(p) { return cam.L.tall * (H.phen(p.g).t ? 1 : 0.6); }
  function drawPlant(p, i, T, { alpha = 1, lift = 0, sink = 0, shake = 0 } = {}) {
    const L = cam.L, pos = L.pot(i);
    const pw = L.potW, ph = pw * 0.97;
    const f = plantFx.get(p.id);
    if (f && !still() && T < f.born) return;
    let grow = 1;
    if (f && !still()) grow = ease((T - f.born) / (f.pop ? 450 : 900));
    if (f && still()) grow = 1;
    const ph2 = H.phen(p.g);
    const name = `flower-${ph2.c}-${ph2.f ? 'plain' : 'frilly'}`;
    const im = img(name);
    const sway = still() ? 0 : Math.sin(T / 1400 + i * 1.3) * 0.022 + shake * Math.sin(T / 40) * 0.08;
    const rimY = pos.y - ph * 0.82 - lift + sink;
    g.save(); g.globalAlpha *= alpha;
    // the spike rises out of the pot as it grows; short plants show only the top of the spike
    if (im && grow > 0.02) {
      const full = L.tall * 1.12;
      const frac = ph2.t ? 1 : 0.6;
      const srcH = im.height * frac;
      const h = full * frac * (f && !f.pop ? Math.max(0.05, grow) : (0.6 + 0.4 * grow));
      const w = full * im.width / im.height * (f && !f.pop ? 0.4 + 0.6 * grow : 1);
      g.save(); g.translate(pos.x, rimY + pw * 0.12); g.rotate(sway);
      if (f && !f.pop && grow < 0.45 && img('sprout-2')) {
        const k = grow / 0.45; drawSprite(k < 0.5 ? 'sprout-1' : 'sprout-2', 0, 0, pw * (0.4 + 0.5 * k));
      } else g.drawImage(im, 0, 0, im.width, srcH, -w / 2, -h, w, h);
      g.restore();
    }
    drawSprite(['pot-a', 'pot-b', 'pot-c'][p.id % 3], pos.x, pos.y - lift + sink, ph, { sw: pw });
    g.restore();
  }
  function headTop(p) { return cam.L.pot(p).y - cam.L.potW * 0.8 - cam.L.tall * 1.12 * (H.phen(S().pots[p]?.g || [1, 1, 1, 1, 1, 1]).t ? 1 : 0.6); }

  function drawCharacters(T) {
    const L = cam.L;
    if (scene.swapAt && T >= scene.swapAt) { scene.who = scene.nextWho; scene.swapAt = 0; scene.mood = 0; }
    const leaving = scene.swapAt && T < scene.swapAt && T > scene.swapAt - 700;
    const mood = still() || T < scene.moodUntil ? scene.mood : 0;
    const slide = scene.swapAt ? ease((T - (scene.swapAt - 700)) / 700) : 0;
    const bob = still() ? 0 : Math.sin(T / 900) * 4;
    const cx = L.cust.x - (leaving ? slide * 400 : 0);
    const arrive = !scene.swapAt && !still() ? 0 : 0;
    void arrive;
    g.save(); g.globalAlpha = leaving ? 1 - slide : 1;
    shadow(cx, L.cust.y - 8, L.cust.h * 0.32);
    const hop = mood === 1 && !still() ? Math.abs(Math.sin(T / 160)) * 14 : 0;
    drawSprite(`${scene.who}-${mood}`, cx, L.cust.y + bob - hop, L.cust.h * (scene.who === 'boy' ? 0.92 : 1));
    g.restore();
    const hm = still() || T < scene.hazelUntil ? scene.hazel : 0;
    shadow(L.hazel.x, L.hazel.y - 8, L.hazel.h * 0.3);
    const hh = hm === 1 && !still() ? Math.abs(Math.sin(T / 150)) * 16 : 0;
    drawSprite(`hazel-${hm}`, L.hazel.x, L.hazel.y - bob * 0.6 - hh, L.hazel.h, { flip: cam.L === LAND });
  }
  function shadow(x, y, r) {
    g.save(); g.fillStyle = 'rgba(70,52,30,0.22)'; g.beginPath(); g.ellipse(x, y, r, r * 0.12, 0, 0, Math.PI * 2); g.fill(); g.restore();
  }

  function drawBackground(T) {
    const port = cam.L === PORT;
    const im = img(port ? 'bg-tall' : 'bg-wide');
    g.fillStyle = '#efe4cc'; g.fillRect(0, 0, cam.W, cam.H);
    if (im) {
      const s = Math.max(cam.W / im.width, cam.H / im.height);
      g.drawImage(im, (cam.W - im.width * s) / 2, (cam.H - im.height * s) / 2, im.width * s, im.height * s);
    }
    if (!still()) {   // drifting light and pollen motes
      g.save(); g.globalCompositeOperation = 'screen';
      const a = 0.08 + 0.05 * Math.sin(T / 2300);
      const grd = g.createLinearGradient(0, 0, cam.W * 0.6, cam.H);
      grd.addColorStop(0, `rgba(255,226,160,${a})`); grd.addColorStop(1, 'rgba(255,226,160,0)');
      g.fillStyle = grd; g.fillRect(0, 0, cam.W, cam.H); g.restore();
    }
  }
  function drawMotes(T) {
    if (still()) return;
    g.save(); g.fillStyle = 'rgba(255,236,170,0.85)';
    for (const m of motes) {
      const x = sx((m.x + T * 0.012 + Math.sin(T / 1700 + m.p) * 30) % 1600 * (cam.L.w / 1600));
      const y = sy(m.y * (cam.L.h / 900) + Math.sin(T / 1100 + m.p) * 18);
      g.globalAlpha = 0.35 + 0.35 * Math.sin(T / 600 + m.p);
      g.beginPath(); g.arc(x, y, 2.2 * Math.max(0.6, cam.s * 1.4), 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }

  function drawFx(T) {
    const L = cam.L;
    for (let i = fx.length - 1; i >= 0; i--) {
      const e = fx[i], k = (T - e.t0);
      if (k < 0) continue;
      if (e.kind === 'pick' || e.kind === 'drop') {
        if (k > 1300) { fx.splice(i, 1); continue; }
        if (still()) continue;
        const pos = L.pot(e.at);
        g.save(); g.globalAlpha = 1 - k / 1300; g.strokeStyle = e.kind === 'pick' ? '#e0a83c' : '#8a7356'; g.lineWidth = 4;
        g.beginPath(); g.ellipse(pos.x, pos.y - 30, 40 + k / 10, 12 + k / 40, 0, 0, Math.PI * 2); g.stroke(); g.restore();
        for (let j = 0; j < 7; j++) {
          const a = j / 7 * Math.PI * 2 + k / 500;
          g.save(); g.globalAlpha = 1 - k / 1300; g.fillStyle = e.kind === 'pick' ? '#f2c94c' : '#b79a6a';
          g.beginPath(); g.arc(pos.x + Math.cos(a) * (30 + k / 14), pos.y - 160 - k / 9 + Math.sin(a) * 30, 5, 0, Math.PI * 2); g.fill(); g.restore();
        }
      }
      if (e.kind === 'bee') {
        if (k > 1400) { fx.splice(i, 1); continue; }
        if (still()) continue;
        const a = L.pot(e.a), b = L.pot(e.b);
        const u = ease(k / 950);
        const self = e.a === e.b;
        const ax = a.x, ay = a.y - L.tall * 0.8, bx = b.x, by = b.y - L.tall * 0.8;
        const x = self ? ax + Math.cos(u * Math.PI * 4) * 60 : ax + (bx - ax) * u;
        const y = self ? ay + Math.sin(u * Math.PI * 4) * 40 - 20 : ay + (by - ay) * u - Math.sin(u * Math.PI) * 160;
        for (let j = 1; j < 14; j++) {  // pollen trail
          const v = Math.max(0, u - j * 0.03);
          const tx = self ? ax + Math.cos(v * Math.PI * 4) * 60 : ax + (bx - ax) * v;
          const ty = self ? ay + Math.sin(v * Math.PI * 4) * 40 - 20 : ay + (by - ay) * v - Math.sin(v * Math.PI) * 160;
          g.save(); g.globalAlpha = 0.7 * (1 - j / 14); g.fillStyle = '#f2c94c'; g.beginPath(); g.arc(tx, ty, 6 - j * 0.3, 0, Math.PI * 2); g.fill(); g.restore();
        }
        drawSprite('bee', x, y + Math.sin(T / 30) * 3, 70, { anchor: 'center', flip: bx < ax, rot: Math.sin(T / 60) * 0.1 });
      }
      if (e.kind === 'sparkle') {
        if (k > 1600) { fx.splice(i, 1); continue; }
        if (still()) continue;
        const pos = L.pot(e.at); const r = 30 + k / 8;
        g.save(); g.globalAlpha = 1 - k / 1600; g.strokeStyle = '#f5d36b'; g.lineWidth = 3;
        for (let j = 0; j < 10; j++) { const a = j / 10 * Math.PI * 2; g.beginPath(); g.moveTo(pos.x + Math.cos(a) * r * 0.6, pos.y - 200 + Math.sin(a) * r * 0.6); g.lineTo(pos.x + Math.cos(a) * r, pos.y - 200 + Math.sin(a) * r); g.stroke(); }
        g.restore();
      }
      if (e.kind === 'week') {
        if (k > 1100) { fx.splice(i, 1); continue; }
        if (still()) continue;
        g.save(); g.globalAlpha = 0.35 * Math.sin(Math.PI * k / 1100); g.fillStyle = '#3b4a6b'; g.fillRect(0, 0, L.w, L.h); g.restore();
        drawSprite('bee', L.w * (0.2 + k / 1500), L.h * 0.3 + Math.sin(k / 90) * 20, 60, { anchor: 'center' });
      }
      if (e.kind === 'reject') {
        if (k > 1600) { fx.splice(i, 1); continue; }
        if (still()) continue;
        const pos = L.pot(e.at);
        g.save(); g.globalAlpha = 1 - k / 1600; g.strokeStyle = '#a3313b'; g.lineWidth = 9; g.lineCap = 'round';
        const r = 36 + Math.sin(k / 60) * 4, cx = pos.x + Math.sin(k / 45) * 8, cy = pos.y - L.tall * 0.55;
        g.beginPath(); g.moveTo(cx - r, cy - r); g.lineTo(cx + r, cy + r); g.moveTo(cx + r, cy - r); g.lineTo(cx - r, cy + r); g.stroke(); g.restore();
      }
      if (e.kind === 'confetti') {
        if (k > 2400) { fx.splice(i, 1); continue; }
        if (still()) continue;
        for (let j = 0; j < 36; j++) {
          const a = (j * 137.5) * Math.PI / 180, sp = 0.25 + (j % 7) * 0.05;
          const x = L.cust.x + 60 + Math.cos(a) * k * sp, y = L.cust.y - L.cust.h * 0.7 + Math.sin(a) * k * sp * 0.6 + (k * k) / 9000;
          g.save(); g.globalAlpha = 1 - k / 2400; g.fillStyle = ['#e592a2', '#b3343f', '#f7f0de', '#f2c94c', '#6b8f55'][j % 5];
          g.translate(x, y); g.rotate(k / 200 + j); g.beginPath(); g.ellipse(0, 0, 9, 5, 0, 0, Math.PI * 2); g.fill(); g.restore();
        }
      }
      if (e.kind === 'growout') {
        if (k > 3600) { fx.splice(i, 1); continue; }
        const n = e.sown.length, pw = Math.min(70, (L.w * 0.6) / n);
        const x0 = L === LAND ? 470 : 80, y0 = L === LAND ? 430 : 820;
        g.save(); g.globalAlpha = still() ? 1 : Math.min(1, (3600 - k) / 500);
        g.fillStyle = 'rgba(247,240,222,0.86)'; g.strokeStyle = '#4b3a2b'; g.lineWidth = 2;
        roundRect(x0 - 20, y0 - 190, n * pw + 40, 220, 18); g.fill(); g.stroke();
        e.sown.forEach((ok, j) => {
          const u = still() ? 1 : ease((k - j * 120) / 400);
          if (u <= 0) return;
          const c = H.phen(e.plant.g).c, fr = H.phen(e.plant.g).f ? 'plain' : 'frilly';
          const im = img(`flower-${c}-${fr}`); if (!im) return;
          const tall = ok ? 1 : 0.55, hh = 150 * tall * u, ww = 150 * im.width / im.height;
          g.drawImage(im, 0, 0, im.width, im.height * tall, x0 + j * pw + pw / 2 - ww / 2, y0 - hh, ww, hh);
          if (!ok && u >= 1) { g.strokeStyle = '#a3313b'; g.lineWidth = 4; g.beginPath(); g.arc(x0 + j * pw + pw / 2, y0 - hh / 2, 26, 0, Math.PI * 2); g.stroke(); }
        });
        g.restore();
      }
    }
  }
  function roundRect(x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }

  function drawWorld(T) {
    const L = cam.L, s = S();
    g.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
    drawBackground(T);
    g.save(); g.translate(cam.ox, cam.oy); g.scale(cam.s, cam.s);
    drawCharacters(T);
    for (const b of L.benches) {
      const im = img('bench'); if (im) { const h = b.w * im.height / im.width; g.drawImage(im, b.x - b.w / 2, b.y - h * 0.42, b.w, h); }
    }
    // selection halo
    if (s.sel >= 0 && s.pots[s.sel]) {
      const pos = L.pot(s.sel);
      const pulse = still() ? 1 : 1 + Math.sin(T / 260) * 0.08;
      const grd = g.createRadialGradient(pos.x, pos.y - L.tall * 0.55, 10, pos.x, pos.y - L.tall * 0.55, L.tall * 0.62 * pulse);
      grd.addColorStop(0, 'rgba(255,224,140,0.75)'); grd.addColorStop(1, 'rgba(255,224,140,0)');
      g.fillStyle = grd; g.fillRect(pos.x - L.tall, pos.y - L.tall * 1.3, L.tall * 2, L.tall * 1.4);
      g.strokeStyle = '#d9a032'; g.lineWidth = 5; g.beginPath(); g.ellipse(pos.x, pos.y - 4, L.potW * 0.62, L.potW * 0.16, 0, 0, Math.PI * 2); g.stroke();
    }
    // empty pot outlines so the bench reads as ten places
    s.pots.forEach((p, i) => {
      if (p) return;
      const pos = L.pot(i);
      g.save(); g.globalAlpha = 0.35; g.strokeStyle = '#6b5a40'; g.setLineDash([6, 6]); g.lineWidth = 2;
      g.beginPath(); g.ellipse(pos.x, pos.y - 6, L.potW * 0.4, L.potW * 0.1, 0, 0, Math.PI * 2); g.stroke(); g.restore();
    });
    const bouncing = s.sel;
    s.pots.forEach((p, i) => {
      if (!p) return;
      const lift = i === bouncing ? (still() ? 10 : 10 + Math.abs(Math.sin(T / 300)) * 8) : 0;
      drawPlant(p, i, T, { lift });
    });
    ghosts = ghosts.filter((gh) => {
      const k = T - gh.t0;
      if (still() || k > 1200) return false;
      if (k < 0) { drawPlant(gh.plant, gh.at, T); return true; }
      if (gh.kind === 'compost') drawPlant(gh.plant, gh.at, T, { alpha: 1 - k / 1200, sink: k / 8, shake: 1 });
      else if (gh.kind === 'deliver') drawPlant(gh.plant, gh.at, T, { alpha: 1 - k / 1200, lift: k / 3 });
      else drawPlant(gh.plant, gh.at, T, { alpha: 1 - k / 1200 });
      return true;
    });
    if (s.sel >= 0 && s.pots[s.sel]) {
      const pos = L.pot(s.sel);
      drawSprite('brush', pos.x + 56, pos.y - L.tall * 0.95 + (still() ? 0 : Math.sin(T / 300) * 8), 80, { anchor: 'center', rot: -0.6 });
    }
    drawFx(T);
    if (!still()) {  // an idle bee wandering the glasshouse
      const bx = L.w * 0.5 + Math.sin(T / 3100) * L.w * 0.32, by = L.h * 0.22 + Math.sin(T / 1300) * 40;
      drawSprite('bee', bx, by, 48, { anchor: 'center', flip: Math.cos(T / 3100) < 0, rot: Math.sin(T / 70) * 0.08 });
    }
    drawEnding(T);
    g.restore();
    drawMotes(T);
    if (!paper) makePaper();
    g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.16; g.fillStyle = paper.tile; g.fillRect(0, 0, cam.W, cam.H); g.restore();
    g.drawImage(paper.vignette, 0, 0, cam.W, cam.H);
  }
  function drawEnding(T) {
    const st = api.status();
    if (st === 'playing') return;
    if (!endShownAt) endShownAt = T;
    const k = still() ? 1 : ease((T - endShownAt) / 900);
    const L = cam.L;
    if (st === 'won') {
      g.save(); g.globalAlpha = 0.8 * k; g.fillStyle = '#f4ead2'; g.fillRect(-L.w, -L.h, L.w * 3, L.h * 3);
      const grd = g.createRadialGradient(L.w / 2, L.h * 0.6, 20, L.w / 2, L.h * 0.6, L.w * 0.6);
      grd.addColorStop(0, 'rgba(255,236,170,0.9)'); grd.addColorStop(1, 'rgba(255,236,170,0)');
      g.fillStyle = grd; g.fillRect(0, 0, L.w, L.h); g.restore();
      const row = ['florist', 'boy', 'twins', 'merchant', 'hazel'];
      row.forEach((w, i) => {
        const x = L === LAND ? 360 + i * 220 : 110 + i * 170, y = L === LAND ? 905 : 1500;
        const hop = still() ? 0 : Math.abs(Math.sin(T / 220 + i)) * 12;
        drawSprite(`${w}-1`, x, y - hop, (L === LAND ? (w === 'hazel' ? 470 : 400) : (w === 'hazel' ? 420 : 360)) * k);
      });
      if (!still()) for (let j = 0; j < 40; j++) {
        const x = (j * 211 + T * 0.05 * (1 + j % 3)) % L.w, y = (j * 97 + T * 0.09 * (1 + j % 4)) % L.h;
        g.save(); g.fillStyle = ['#e592a2', '#b3343f', '#f7f0de', '#f2c94c'][j % 4]; g.translate(x, y); g.rotate(T / 300 + j);
        g.beginPath(); g.ellipse(0, 0, 10, 5, 0, 0, Math.PI * 2); g.fill(); g.restore();
      }
    } else {
      g.save(); g.globalAlpha = 0.5 * k; g.fillStyle = '#4a4a52'; g.fillRect(0, 0, L.w, L.h); g.restore();
      g.save(); g.globalAlpha = 0.55 * k; g.strokeStyle = '#6d7a8c'; g.lineWidth = 3;
      for (let j = 0; j < 60; j++) {   // rain on the glass
        const x = (j * 131) % L.w, y = ((j * 71) + (still() ? 0 : T * 0.6)) % L.h;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x - 8, y + 34); g.stroke();
      }
      g.restore();
    }
  }

  // ---------------------------------------------------------------- DOM: hotspots, menus, notes, prompts
  const phenoWords = (code) => {
    const c = Math.floor(code / 4), f = (code & 2) ? 0 : 1, tt = (code & 1) ? 0 : 1;
    return t('pheno', { c: t(`c${c}`), f: t(`f${f}`), t: t(`t${tt}`) });
  };
  const plantName = (p) => (p.name ? t(`name.${p.name}`) : t('name.bred', { n: p.id }));
  function notes(p) {
    const out = [];
    if (p.src === 'pure') out.push(t('note.pure'));
    if (p.src === 'heir') out.push(t('note.heir'));
    if (p.src === 'market') out.push(t('note.market'));
    if (p.par) out.push(t('note.parents', { a: phenoWords(p.par[0]), b: phenoWords(p.par[1]) }));
    if (p.src !== 'pure') {
      if (p.kT === 2) out.push(t('note.carryT'));
      if (p.kF === 2) out.push(t('note.carryF'));
      if (p.kT === 6 && p.tT < H.TESTED) out.push(t('note.mayT'));
      if (p.kF === 6 && p.tF < H.TESTED) out.push(t('note.mayF'));
      if (p.kT === 6 && p.tT >= H.TESTED) out.push(t('note.testedT', { n: p.tT }));
      if (p.kF === 6 && p.tF >= H.TESTED) out.push(t('note.testedF', { n: p.tF }));
      if (p.kT === 4 && p.par) out.push(t('note.trueT'));
    }
    return out.slice(0, 4);
  }
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  // left-to-right rank of a pot slot; neighbours alternate parity, so alternate tags drop to a second row
  function slotRank(i) {
    const L = cam.L, xs = Array.from({ length: S().pots.length }, (_, k) => L.pot(k).x);
    return xs.filter((x) => x < xs[i]).length;
  }
  // final pass: no text panel may sit on another; later panels in the list step down below earlier ones
  function settle() {
    const q = (sel) => overlay.querySelector(sel);
    const hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0;
    const order = [q('.speech'), q('.think'), q('.menu'), q('.note'), q('.confirm'), q('.prompt')].filter(Boolean);
    const fixed = [q('.menu'), q('.prompt')];   // these stay pinned to their plant / button
    for (let i = 0; i < order.length; i++) {
      const e = order[i];
      if (fixed.includes(e)) continue;
      for (let pass = 0; pass < 6; pass++) {
        const r = e.getBoundingClientRect();
        const block = order.find((o, j) => o !== e && (j < i || fixed.includes(o)) && hit(r, o.getBoundingClientRect()));
        if (!block) break;
        e.style.top = `${Math.round(block.getBoundingClientRect().bottom + 6)}px`;
      }
    }
  }
  function place(e, x, y) { e.style.left = `${Math.round(x)}px`; e.style.top = `${Math.round(y)}px`; }

  function tutorial(s, legal) {
    // Guidance for the first order only: one prompt at the next action, confirmation of the last one.
    if (s.oi !== 0 || s.order.due != null || api.status() !== 'playing') return null;
    const bred = s.pots.map((p, i) => (p && p.src === 'bred' ? i : -1)).filter((i) => i >= 0);
    const ids = new Set(legal.map((a) => a.id));
    if (!bred.length && s.sel < 0) {
      const first = s.pots.findIndex(Boolean);
      return first < 0 ? null : { prompt: `pick-${first}`, text: t('tut.pickName', { name: plantName(s.pots[first]) }) };
    }
    if (!bred.length && s.sel >= 0) {
      const other = s.pots.findIndex((p, i) => p && i !== s.sel);
      if (other < 0) return null;
      return { confirmed: tut.last, ctext: t('tut.picked', { name: plantName(s.pots[s.sel]) }),
        prompt: ids.has(`cross-${other}`) ? `cross-${other}` : null, text: t('tut.cross', { name: plantName(s.pots[other]) }) };
    }
    const pink = s.pots.findIndex((p) => p && H.phen(p.g).c === 1);
    if (s.sel < 0 && pink >= 0) return { confirmed: tut.last && tut.last.startsWith('cross') ? tut.last : null, ctext: t('tut.crossed'), prompt: `pick-${pink}`, text: t('tut.pickPink') };
    if (s.sel >= 0 && H.phen(s.pots[s.sel].g).c === 1) return { prompt: 'deliver', text: t('tut.deliver') };
    return null;
  }

  function layout() {
    const s = S(), L = cam.L;
    const legal = api.legalActions();
    const byAt = new Map();
    for (const a of legal) if (a.type === 'pick' || a.type === 'cross') byAt.set(a.at, a);
    overlay.replaceChildren();
    const tip = tutorial(s, legal);
    renderHud(s, legal);
    renderCard(s);
    const floor = L === PORT ? card.getBoundingClientRect().bottom + 8 : 50;
    const potScreen = (i) => ({ x: sx(L.pot(i).x), y: sy(L.pot(i).y) });
    const ended = api.status() !== 'playing';
    card.hidden = ended;
    s.pots.forEach((p, i) => {
      if (!p || ended) return;
      const a = byAt.get(i);
      const c = potScreen(i);
      const top = sy(L.pot(i).y - L.potW * 0.8 - plantHeight(p) * 1.12);
      const w = L.potW * 1.15 * cam.s;
      const b = el('button', 'spot');
      b.style.left = `${c.x - w / 2}px`; b.style.top = `${top}px`; b.style.width = `${w}px`; b.style.height = `${c.y - top + 4}px`;
      const label = el('span', 'tag' + (s.sel === i ? ' on' : '') + (a?.type === 'cross' ? ' cross' : '') + (L === LAND && slotRank(i) % 2 ? ' low' : ''), plantName(p));
      b.append(label);
      b.setAttribute('aria-label', t('a11y.pot', { name: plantName(p), pheno: phenoWords(H.code(p.g)) }));
      if (a) b.dataset.gaAction = a.id;
      else if (s.sel === i) b.dataset.gaAction = 'drop';
      else b.disabled = true;
      if (H.matches(s, p) && api.status() === 'playing') b.classList.add('wanted');
      overlay.append(b);
      // badges under the name: what the label already proves
      const badges = el('span', 'badges');
      if (p.src === 'pure' || (p.kT === 4 && p.kF !== 6) || p.tT >= H.TESTED) badges.append(el('i', 'b-seal'));
      if (p.kT === 2 || p.kF === 2) badges.append(el('i', 'b-carry'));
      if ((p.kT === 6 && p.tT < H.TESTED) || p.kF === 6) badges.append(el('i', 'b-maybe'));
      if (badges.childElementCount) label.append(badges);
    });
    // menu around the picked plant
    if (s.sel >= 0 && s.pots[s.sel] && api.status() === 'playing') {
      const p = s.pots[s.sel];
      const c = potScreen(s.sel);
      const menu = el('div', 'menu');
      for (const id of ['self', 'deliver', 'compost', 'drop']) {
        if (!legal.some((a) => a.id === id)) continue;
        const b = el('button', `act act-${id}`, t(`act.${id}`));
        b.dataset.gaAction = id;
        menu.append(b);
      }
      overlay.append(menu);
      const top = sy(L.pot(s.sel).y - L.potW * 0.8 - plantHeight(p) * 1.12) - 8;
      const mw = menu.offsetWidth, mh = menu.offsetHeight;
      // wide screens: the tools sit on the floor under the name tag; tall screens: above the plant
      const tagEl = overlay.querySelector('.spot .tag.on');
      const note = el('div', 'note');
      note.append(el('b', null, `${plantName(p)} · ${phenoWords(H.code(p.g))}`));
      for (const n of notes(p)) note.append(el('span', null, n));
      overlay.append(note);
      const nw = note.offsetWidth;
      const right = c.x + L.potW * cam.s * 0.7;
      const nx = right + nw < cam.W - 6 ? right : c.x - L.potW * cam.s * 0.7 - nw;
      if (L === PORT) place(note, 6, floor);   // tall screens: the facts take the talk band under the order card
      else place(note, Math.max(6, nx), Math.max(48, Math.min(cam.H - note.offsetHeight - 70, top + 10)));
      const my = L === LAND && tagEl ? Math.max(...[...overlay.querySelectorAll('.spot .tag')].map((t) => t.getBoundingClientRect().bottom)) + 8
        : Math.max(note.getBoundingClientRect().bottom + 6, top - mh);
      const wr = $('wait').getBoundingClientRect();   // keep clear of the wait button in the corner
      const maxX = !$('wait').hidden && my + mh > wr.top ? wr.left - mw - 8 : cam.W - mw - 6;
      place(menu, Math.max(6, Math.min(maxX, c.x - mw / 2)), my);
    }
    // tutorial prompt and confirmation
    if (tip?.prompt) {
      const target = overlay.querySelector(`[data-ga-action="${tip.prompt}"]`);
      if (target) {
        const r = target.getBoundingClientRect();
        const pr = el('div', 'prompt', tip.text);
        pr.dataset.gaPrompt = tip.prompt;
        overlay.append(pr);
        const pw = pr.offsetWidth, phh = pr.offsetHeight;
        const below = target.classList.contains('act');
        const px = Math.max(6, Math.min(cam.W - pw - 6, r.left + r.width / 2 - pw / 2));
        const py = below ? target.parentElement.getBoundingClientRect().bottom + 10 : Math.max(50, r.top + r.height * 0.42 - phh);
        if (below && py + phh > cam.H - 6) {   // no room under the tools: stand beside them
          const mr = target.parentElement.getBoundingClientRect();
          place(pr, mr.right + 10 + pw < cam.W - 6 ? mr.right + 10 : Math.max(6, mr.left - pw - 10), r.top);
        } else place(pr, px, py);
      }
    }
    if (tip?.confirmed) {
      const cf = el('div', 'confirm', tip.ctext);
      cf.dataset.gaConfirmed = tip.confirmed;
      overlay.append(cf);
      const hz = { x: sx(L.hazel.x), y: sy(L.hazel.y - L.hazel.h) };
      if (L === PORT) place(cf, cam.W - cf.offsetWidth - 6, floor);
      else place(cf, Math.max(6, Math.min(cam.W - cf.offsetWidth - 6, hz.x - cf.offsetWidth * 0.8)), Math.max(floor, hz.y - cf.offsetHeight - 4));
    }
    // speech: customer says, Hazel thinks (no thought while a confirmation shows)
    const talk = !(L === PORT && s.sel >= 0);
    if (talk && !ended) {
      const sp = el('div', 'speech', t(say.key));
      overlay.append(sp);
      const cx = sx(L.cust.x - L.cust.h * 0.25), cy = sy(L.cust.y - L.cust.h * 1.02);
      place(sp, L === PORT ? 6 : Math.max(6, Math.min(cam.W - sp.offsetWidth - 6, cx)), Math.max(floor, cy - sp.offsetHeight));
    }
    if (talk && !tip?.confirmed && api.status() === 'playing') {
      const th = el('div', 'think', t(think.key));
      overlay.append(th);
      const hx = sx(L.hazel.x), hy = sy(L.hazel.y - L.hazel.h);
      place(th, L === PORT ? cam.W - th.offsetWidth - 6 : Math.max(6, Math.min(cam.W - th.offsetWidth - 6, hx - th.offsetWidth * 0.75)), Math.max(floor, hy - th.offsetHeight + 6));
    }
    settle();
    renderEnd(s);
  }

  function renderCard(s) {
    const L = cam.L, w = s.order.want;
    card.replaceChildren();
    place(card, sx(L.card.x), L === PORT ? Math.max(sy(L.card.y), hud.getBoundingClientRect().bottom + 6) : sy(L.card.y));
    card.style.width = `${L.card.w * cam.s}px`;
    const head = el('div', 'card-head');
    head.append(el('span', 'who', t(`who.${s.order.who}`)), el('span', 'cnt', t('hud.order', { i: Math.min(s.oi + 1, s.plan.length), n: s.plan.length })));
    const body = el('div', 'card-body');
    const pic = el('div', 'pic');
    const c = w.c < 0 ? 1 : w.c, fr = w.f === 0 ? 'frilly' : 'plain';
    const im = el('img'); im.src = `assets/flower-${c}-${fr}.png`; im.alt = '';
    if (w.t === 0) pic.classList.add('short');
    if (w.c < 0) pic.classList.add('anycol');
    pic.append(im);
    const chips = el('div', 'chips');
    chips.append(el('span', 'chip', w.c < 0 ? `${t('want.any')} · ${t('c2')}/${t('c1')}/${t('c0')}` : t(`want.c${w.c}`)));
    if (w.f >= 0) chips.append(el('span', 'chip', t(`want.f${w.f}`)));
    if (w.t >= 0) chips.append(el('span', 'chip', t(`want.t${w.t}`)));
    if (s.order.line) chips.append(el('span', 'chip line', t('want.line')));
    const goal = el('p', 'goal', t(`goal.${s.order.id}`, { colour: w.c >= 0 ? t(`want.c${w.c}`) : '' }));
    goal.dataset.gaGoal = s.order.id;
    const info = el('div', 'info');
    info.append(chips, goal);
    body.append(pic, info);
    card.append(head, body);
  }
  function renderHud(s, legal) {
    const due = s.order.due == null ? t('hud.noRush') : (s.order.due - s.week + 1 <= 1 ? t('hud.dueOne') : t('hud.due', { n: s.order.due - s.week + 1 }));
    $('week').textContent = t('hud.week', { week: s.week });
    $('due').textContent = due;
    $('due').classList.toggle('urgent', s.order.due != null && s.order.due - s.week < 2);
    const left = s.strikesMax - s.strikes;
    $('strikes').textContent = t('hud.strikes', { n: left });
    $('strikes').classList.toggle('hidden', !s.order.strikes);
    const wait = $('wait');
    wait.textContent = t('wait');
    const idle = legal.find((a) => a.idle);
    wait.hidden = !idle;
    if (idle) wait.dataset.gaAction = idle.id;
    $('lang').textContent = I.lang === 'en' ? '中文' : 'EN';   // each language names itself
    $('title').textContent = t('title'); $('subtitle').textContent = t('subtitle');
    document.title = t('title');
  }
  function renderEnd(s) {
    const st = api.status();
    endEl.hidden = st === 'playing';
    if (st === 'playing') return;
    endEl.replaceChildren();
    const who = t(`who.${s.order.who}`);
    endEl.append(el('h2', null, st === 'won' ? t('end.won') : t('end.lost')));
    endEl.append(el('p', null, st === 'won' ? t('end.wonSub') : t(`end.${s.lost}`, { who })));
    endEl.append(el('p', 'stats', t('end.stats', { filled: s.filled, n: s.plan.length, weeks: s.week - 1 })));
    const again = el('button', 'again', t('end.again'));
    again.setAttribute('data-ga-ui', 'restart');
    again.addEventListener('click', () => { seed = (seed % 100000) + 1; api.reset(seed); const u = new URL(location.href); u.searchParams.set('seed', seed); history.replaceState(null, '', u); });
    endEl.append(again);
    endEl.classList.toggle('won', st === 'won');
    // keep the card clear of the status pills (they wrap to two or three rows on phones)
    endEl.style.top = `${Math.round(Math.max(hud.getBoundingClientRect().bottom + 12, innerHeight * 0.14))}px`;
  }

  // ---------------------------------------------------------------- input
  document.body.addEventListener('click', (e) => {
    const a = audio(); if (a && a.state === 'suspended') a.resume();
    const id = e.target.closest('[data-ga-action]')?.getAttribute('data-ga-action');
    if (id) api.step(id);
  });
  $('lang').addEventListener('click', (e) => { e.stopPropagation(); I.set({ en: 'zh-CN', 'zh-CN': 'vi', vi: 'en' }[I.lang]); layout(); });

  function frame(T) {
    if (pending && T >= pending.at) { say = { key: `say.${pending.order}.hello`, at: T }; think = { key: `think.${pending.order}`, at: T }; pending = null; layout(); }
    drawWorld(T);
    // the tutorial prompt bobs on the frame clock (not a CSS animation) so it stays in step with the canvas
    const pr = overlay.querySelector('.prompt');
    if (pr) pr.style.transform = RM.matches ? '' : `translateY(${(-2.5 + 2.5 * Math.cos(T / 1200 * 2 * Math.PI)).toFixed(2)}px)`;
    requestAnimationFrame(frame);
  }
  addEventListener('resize', () => { resize(); layout(); });
  resize();
  layout();
  requestAnimationFrame(frame);
  ready.then(() => layout());
})();
