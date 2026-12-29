// Twelve Months at the Bank view. The rules live in rules.js; this file only draws state and forwards input.
// The press hall is a generated mid-century illustration plate; the city outside, the chalkboard
// chart, the rate balloons drifting to town (the policy lag) and the cast are drawn every frame.
(async function () {
  let t = await window.GAI18n;
  let lang = document.documentElement.lang;
  const R = window.GAME_RULES;
  const K = window.GAKernel(R);
  const G = K.api;
  const params = new URLSearchParams(location.search);
  const FAST = params.has('fast');
  const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (id) => document.getElementById(id);
  const canvas = $('stage'), g = canvas.getContext('2d', { alpha: false });
  const controls = $('controls'), feedback = $('feedback'), bubbleEl = $('bubble');
  // Every colour comes from the style pack's ink roles (style-pack/tokens.css), mixed and faded here.
  const css = getComputedStyle(document.documentElement);
  const rgb = (role) => { const h = css.getPropertyValue(`--ga-${role}`).trim(); return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); };
  const tone = (role, a = 1, mixRole = null, k = 0) => {
    let c = rgb(role);
    if (mixRole) { const m = rgb(mixRole); c = c.map((v, i) => Math.round(v + (m[i] - v) * k)); }
    return `rgba(${c.join(',')},${a})`;
  };
  const FONT = css.getPropertyValue('--ga-font').trim();
  const TYPE_TAG = parseFloat(css.getPropertyValue('--type-tag')), TYPE_CHART = parseFloat(css.getPropertyValue('--type-chart'));
  const TYPE_BOARD = parseFloat(css.getPropertyValue('--type-board'));
  const GAP_SM = parseFloat(css.getPropertyValue('--ga-space-sm')), GAP_MD = parseFloat(css.getPropertyValue('--ga-space-md'));
  const TYPE_BOARD_MIN = parseFloat(css.getPropertyValue('--type-board-min'));
  const INK = tone('ink'), PAPER = tone('surface'), RED = tone('accent'), MUSTARD = tone('sky'), TEAL = tone('success'), CHALK = tone('surface');
  const HUE = {
    portrait: tone('surface', 1, 'ground', 0.25), oil: tone('sky', 1, 'accent', 0.45), cloud: tone('mid'), smoke: tone('mid', 0.55),
    dots: tone('mid', 1, 'ink', 0.3), skin: tone('surface', 1, 'ground', 0.5), inkSoft: tone('ink', 0.35), shine: tone('on-accent', 0.7),
    chalkWash: tone('surface', 0.12), chalkLine: tone('surface', 0.6), chalkRate: tone('accent', 1, 'surface', 0.4),
    chalkJobs: tone('sky', 1, 'surface', 0.2), chalkFaint: tone('surface', 0.8), mic: tone('ink', 1, 'mid', 0.3), micShine: tone('surface', 0.5),
    deck: tone('ground', 0.28, 'ink', 0.6), deckEdge: tone('ink', 0.5), shadow: tone('night', 0.25), glow: tone('sky', 0.45, 'surface', 0.5),
    glow0: tone('sky', 0, 'surface', 0.5), gloom: tone('danger', 0.35, 'night', 0.5), ground: tone('ground'), board: tone('success', 1, 'night', 0.15),
    chalkBand: tone('surface', 0.14),
  };
  // Cosmetic randomness (smoke puffs, confetti, shake) comes from a view-only seeded generator,
  // reseeded on every reset, so the same run always paints the same frames.
  let viewSeed = 1;
  const rnd = () => { viewSeed = (viewSeed + 0x6d2b79f5) | 0; let x = Math.imul(viewSeed ^ (viewSeed >>> 15), 1 | viewSeed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  const MOVE_SLOTS = ['cut-50', 'cut-25', 'hold', 'hike-25', 'hike-50'];
  const SAY_SLOTS = ['say-ease', 'say-steady', 'say-tighten'];

  // ---- publish the rules API first; art can arrive later --------------------------------------
  const seed0 = Number(params.get('seed')) || 1;
  G.reset(seed0);
  window.__GA__ = G;
  window.__GA_READY__ = false; // art still loading; set true once every pose is decoded and scaled

  // ---- images -------------------------------------------------------------------------------
  const SPRITES = ['chair-calm', 'chair-announce', 'chair-alarm', 'chair-win', 'chair-think', 'hawk-stern', 'hawk-shout', 'hawk-smug',
    'dove-plead', 'dove-happy', 'cam-aim', 'cam-flash', 'cam-shock', 'wire-write', 'wire-ask', 'wire-gasp', 'radio-listen', 'radio-ask', 'radio-laugh'];
  const IMG = {};
  const load = (name, src) => new Promise((res) => { const im = new Image(); im.onload = () => { IMG[name] = im; res(); }; im.onerror = res; im.src = src; });
  const ready = Promise.all([load('hall', 'assets/art/hall.jpg'), ...SPRITES.map((n) => load(n, `assets/art/${n}.png`))]);

  // ---- camera -------------------------------------------------------------------------------
  const PLATE = { w: 1920, h: 1080 };
  const cam = { s: 1, ox: 0, oy: 0, W: 0, H: 0, phone: false, dpr: 1 };
  function resize() {
    cam.dpr = Math.min(2, window.devicePixelRatio || 1);
    cam.W = innerWidth; cam.H = innerHeight;
    canvas.width = Math.round(cam.W * cam.dpr); canvas.height = Math.round(cam.H * cam.dpr);
    cam.phone = cam.W / cam.H < 0.8;
    if (cam.phone) {
      cam.s = cam.W / 900;
      cam.ox = -510 * cam.s;
      cam.oy = 165;
    } else {
      cam.s = Math.max(cam.W / PLATE.w, cam.H / PLATE.h);
      cam.ox = Math.max(cam.W - PLATE.w * cam.s, Math.min(0, (cam.W - PLATE.w * cam.s) * 0.15)); // keep the chalkboard in view
      cam.oy = (cam.H - PLATE.h * cam.s) / 2;
    }
    document.body.classList.toggle('phone', cam.phone);
  }
  const sx = (x) => cam.ox + x * cam.s, sy = (y) => cam.oy + y * cam.s;

  // ---- cast (view-side acting) --------------------------------------------------------------
  // Desktop places everyone on the plate. Phone puts the press in the lower deck.
  const CAST = {
    chair: { role: 'player', idle: 'chair-calm', at: [960, 215], scale: 0.9 },
    hawk: { role: 'npc', idle: 'hawk-stern', at: [662, 318], scale: 0.85 },
    dove: { role: 'npc', idle: 'dove-plead', at: [1262, 352], scale: 0.86 },
    cam: { role: 'npc', idle: 'cam-aim', at: [215, 1080], scale: 0.86, bottom: true },
    radio: { role: 'npc', idle: 'radio-listen', at: [520, 1080], scale: 0.8, bottom: true },
    wire: { role: 'npc', idle: 'wire-write', at: [1710, 1080], scale: 0.92, bottom: true },
  };
  const actors = {};
  function resetCast() {
    for (const [id, c] of Object.entries(CAST)) {
      actors[id] = { id, role: c.role, state: 'idle', pose: c.idle, revision: (actors[id]?.revision ?? 0) + 1, action: null, until: 0, t0: performance.now() };
    }
  }
  function cue(id, state, pose, action, ms = 1700) {
    const a = actors[id];
    // reduced motion: the reaction pose holds still until the next decision instead of timing out mid-glance
    Object.assign(a, { state, pose, action, revision: a.revision + 1, until: CALM && !FAST ? 0 : performance.now() + (FAST ? 0 : ms), t0: performance.now() });
  }
  function idlePose(id) {
    const S = K.S;
    const danger = S.headline >= 5.5 || S.unemp >= 6.5 || S.cred <= 30;
    if (id === 'chair') return G.status() === 'won' ? 'chair-win' : G.status() === 'lost' ? 'chair-alarm' : danger ? 'chair-alarm' : S.stage === 'press' ? 'chair-think' : 'chair-calm';
    if (id === 'hawk') return S.lines.hawk === 'hawk.angry' || S.lines.hawk === 'hawk.hike' ? 'hawk-shout' : 'hawk-stern';
    if (id === 'dove') return G.status() === 'won' ? 'dove-happy' : 'dove-plead';
    if (id === 'wire') return S.stage === 'press' ? 'wire-ask' : 'wire-write';
    if (id === 'radio') return G.status() === 'won' ? 'radio-laugh' : 'radio-listen';
    return CAST[id].idle;
  }
  // Screen placement of an actor: head top, centre x, drawn height.
  function place(id) {
    const c = CAST[id], a = actors[id];
    const im = IMG[a.pose] || IMG[c.idle];
    const base = IMG[c.idle];
    if (!im || !base) return null;
    let s = c.scale * cam.s, x = sx(c.at[0]), yTop;
    if (cam.phone && c.bottom) {
      // phone: two reporters stand small at the front of the visible hall; the radio man sits out
      const spot = { cam: 640, wire: 1300 }[id];
      if (!spot) return null;
      s = 0.5 * cam.s; x = sx(spot);
      const bottom = sy(1080);
      return { x, yTop: bottom - base.height * s, s, h: base.height * s, im, bottom };
    }
    if (c.bottom) { yTop = sy(c.at[1]) - base.height * s; return { x, yTop, s, h: base.height * s, im, bottom: sy(c.at[1]) }; }
    yTop = sy(c.at[1]);
    return { x, yTop, s, h: base.height * s, im, bottom: yTop + base.height * s };
  }

  // Decode and pre-scale every pose for the current camera, so the first reaction to a click
  // does not stall its frame on a lazy image decode.
  function warmSprites() {
    for (const [id, c] of Object.entries(CAST)) {
      const s = cam.phone && c.bottom ? 0.5 * cam.s : c.scale * cam.s;
      for (const name of SPRITES) if (name.startsWith(`${id}-`) && IMG[name]) scaledSprite(IMG[name], s);
    }
    hallLayer();
  }

  // ---- dialogue -----------------------------------------------------------------------------
  const talk = { queue: [], active: null, left: 0, serial: 0, exchange: 0 };
  function say(lines) {
    if (FAST || !lines.length) return;
    const ex = ++talk.exchange;
    const kind = lines.length > 1 ? 'exchange' : 'bark';
    talk.queue = lines.map((l) => ({ ...l, kind, exchange: ex }));
    nextLine();
  }
  function nextLine() {
    const l = talk.queue.shift();
    talk.active = l ? { ...l, id: ++talk.serial } : null;
    talk.left = l ? (l.ms || 2600) : 0;
    talk.drawn = null;
  }
  bubbleEl.querySelector('.skip').addEventListener('click', () => { talk.queue = []; talk.active = null; bubbleEl.hidden = true; });
  function drawBubble() {
    const l = talk.active;
    const p = l && place(l.speaker);
    if (!l || !p) { bubbleEl.hidden = true; return; }
    let y = p.yTop + (l.speaker === 'cam' && cam.phone ? 0 : 6);
    if (y < 40 || p.x < 15 || p.x > cam.W - 15) { bubbleEl.hidden = true; return; }
    bubbleEl.hidden = false;
    if (talk.drawn !== l.id) {
      bubbleEl.querySelector('[data-ga-life-line]').textContent = t(l.key);
      portrait(bubbleEl.querySelector('canvas'), l.speaker);
      Object.assign(bubbleEl.dataset, { gaLifeSpeech: String(l.id), speaker: l.speaker, recipient: l.to || '', kind: l.kind, exchange: String(l.exchange) });
      talk.drawn = l.id;
    }
    // phone: the gauge strip and the feedback line ride above the deck; a speaker below them talks from just above
    // that band (tail still toward the speaker) instead of covering the numbers
    if (cam.phone) {
      const band = [$('gauges'), feedback].filter((el) => el.childElementCount).map((el) => el.getBoundingClientRect().top);
      y = Math.min(y, ...band.map((top) => top - GAP_MD));
    }
    // never let a line slide under the masthead, the news strip or a landing rate stamp: skip drawing it rather than
    // float it off its speaker
    if (y - bubbleEl.offsetHeight - 14 < headroom(true)) { bubbleEl.hidden = true; return; }
    const half = bubbleEl.offsetWidth / 2 + 6;
    // keep clear of the gauge column when the bubble rises beside it (the tail still points at the speaker)
    const hud = $('gauges').getBoundingClientRect();
    const right = !cam.phone && y - bubbleEl.offsetHeight < hud.bottom ? Math.min(cam.W, hud.left - 8) : cam.W;
    const x = Math.max(half, Math.min(right - half, p.x));
    const spot = `${Math.round(x)},${Math.round(y)},${Math.round(p.x - x)}`;
    if (bubbleEl.dataset.spot === spot) return; // only touch layout when the bubble actually moves
    bubbleEl.dataset.spot = spot;
    bubbleEl.style.left = `${Math.round(x)}px`;
    bubbleEl.style.top = `${Math.round(y)}px`;
    bubbleEl.style.setProperty('--tail', `${Math.round(p.x - x)}px`);
  }
  function portrait(cv, who) {
    const im = IMG[CAST[who].idle];
    const c = cv.getContext('2d');
    c.fillStyle = HUE.portrait; c.fillRect(0, 0, cv.width, cv.height);
    if (!im) return;
    const w = im.width * 0.62, x0 = (im.width - w) / 2 + (who === 'cam' ? im.width * 0.12 : 0);
    const y0 = who === 'cam' ? im.height * 0.08 : 0;
    c.drawImage(im, x0, y0, w, w, 0, 0, cv.width, cv.height);
  }

  // ---- drawing helpers ------------------------------------------------------------------------
  // A halftone disc is rasterised once per size, ink and zoom, then stamped: smoke and balloons
  // need thousands of dots a frame, and one arc per dot costs more than the rest of the frame.
  function halftoneDisc(x, y, r, color, density = 0.5) {
    const k = g.getTransform().a, rr = Math.max(1, Math.round(r));
    const key = `ht|${rr}|${color}|${density}|${k.toFixed(3)}`;
    let c = cache.spr.get(key);
    if (!c) {
      c = document.createElement('canvas');
      c.width = c.height = Math.ceil(2 * rr * k) + 2;
      const h = c.getContext('2d');
      h.scale(k, k); h.fillStyle = color;
      const step = Math.max(3, rr / 6);
      h.beginPath();
      for (let yy = -rr; yy < rr; yy += step) for (let xx = -rr; xx < rr; xx += step) {
        if (xx * xx + yy * yy > rr * rr) continue;
        const d = Math.hypot(xx + rr * 0.4, yy + rr * 0.4) / (2 * rr);
        const dot = step * 0.5 * Math.min(1, d * 1.4 * density + 0.15);
        h.moveTo(rr + xx + dot, rr + yy); h.arc(rr + xx, rr + yy, dot, 0, Math.PI * 2);
      }
      h.fill();
      if (cache.spr.size > 240) cache.spr.clear();
      cache.spr.set(key, c);
    }
    g.drawImage(c, x - rr, y - rr, c.width / k, c.height / k);
  }
  const lerp = (a, b, k) => a + (b - a) * k;
  const shown = new Map();
  const ease = (key, target, k = 0.12) => {
    const v = shown.has(key) ? shown.get(key) : target;
    const n = FAST || CALM ? target : v + (target - v) * k;
    shown.set(key, n); return n;
  };
  // Raster caches: the hall plate and each sprite are resampled once per camera size, then copied
  // pixel for pixel every frame (resampling full-size art every frame halves the frame rate).
  const cache = { hall: null, key: '', spr: new Map() };
  function scaledSprite(im, s) {
    const w = Math.max(1, Math.round(im.width * s * cam.dpr)), h = Math.max(1, Math.round(im.height * s * cam.dpr));
    const key = `${im.src}|${w}x${h}`;
    let c = cache.spr.get(key);
    if (!c) {
      c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, w, h);
      if (cache.spr.size > 240) cache.spr.clear();
      cache.spr.set(key, c);
    }
    return c;
  }
  const sprite = (im, cx, top, s, { flip = false, squash = 1, rot = 0 } = {}) => {
    const w = im.width * s, h = im.height * s;
    g.save(); g.translate(cx, top + h); g.rotate(rot); g.scale(flip ? -1 : 1, squash);
    g.drawImage(scaledSprite(im, s), -w / 2, -h, w, h); g.restore();
  };
  function hallLayer() {
    const key = `${canvas.width}x${canvas.height}:${cam.s}:${cam.ox}:${cam.oy}:${cam.phone}:${!!IMG.hall}`;
    if (cache.key === key) return cache.hall;
    const c = cache.hall || document.createElement('canvas');
    c.width = canvas.width; c.height = canvas.height;
    const x = c.getContext('2d');
    x.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0); x.imageSmoothingQuality = 'high';
    x.fillStyle = HUE.ground; x.fillRect(0, 0, cam.W, cam.H);
    if (IMG.hall) { x.drawImage(IMG.hall, cam.ox, cam.oy, PLATE.w * cam.s, PLATE.h * cam.s); if (cam.phone) drawLowerDeck(x); }
    cache.hall = c; cache.key = key;
    return c;
  }
  // Redraw a rectangle of the plate (given in plate coordinates) over whatever was drawn there.
  function plateCrop(px, py, pw, ph) {
    const d = cam.dpr, x = sx(px), y = sy(py), w = pw * cam.s, h = ph * cam.s;
    g.drawImage(hallLayer(), x * d, y * d, w * d, h * d, x, y, w, h);
  }

  // ---- the city through the window -------------------------------------------------------------
  const puffs = [];
  function drawCity(now, S) {
    const gap = ease('gap', S.gap, 0.05), energy = ease('energy', S.energy, 0.05), unemp = ease('unemp', S.unemp, 0.05);
    g.save(); g.translate(cam.ox, cam.oy); g.scale(cam.s, cam.s);
    // oil shock: the sky over town goes amber
    if (energy > 0.3) { g.globalAlpha = Math.min(0.32, energy * 0.12); g.fillStyle = HUE.oil; g.fillRect(405, 20, 1495, 470); g.globalAlpha = 1; }
    // credit crunch: grey storm over town when demand slumps
    if (gap < -0.6) {
      g.globalAlpha = Math.min(0.45, (-gap - 0.6) * 0.3); g.fillStyle = HUE.cloud;
      for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(700 + i * 260 + (CALM ? 0 : Math.sin(now / 3000 + i) * 20), 120 + (i % 2) * 30, 150, 46, 0, 0, Math.PI * 2); g.fill(); }
      g.globalAlpha = 1;
    }
    // chimney smoke: output above potential = thick smoke, slump = cold chimneys
    const rate = Math.max(0.05, 0.55 + gap * 0.35);
    if (!CALM && rnd() < rate * 0.5) {
      const c = [[455, 238], [502, 238], [580, 292]][Math.floor(rnd() * 3)];
      puffs.push({ x: c[0], y: c[1], born: now, r: 9 + rnd() * 6 });
    }
    g.fillStyle = HUE.smoke;
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i], age = (now - p.born) / 3200;
      if (age > 1) { puffs.splice(i, 1); continue; }
      const x = p.x + age * 130, y = p.y - age * 120;
      g.globalAlpha = 0.65 * (1 - age);
      halftoneDisc(x, y, p.r * (1 + age * 1.6), HUE.dots, 0.9);
    }
    g.globalAlpha = 1;
    // the jobs queue at the factory gate
    const queue = Math.max(0, Math.round((unemp - 3.6) * 3));
    for (let i = 0; i < Math.min(18, queue); i++) {
      const x = 430 + i * 14, y = 488 + (CALM ? 0 : Math.sin(now / 400 + i) * 0.6);
      g.fillStyle = i % 3 === 0 ? RED : i % 3 === 1 ? TEAL : INK;
      g.fillRect(x - 3, y - 14, 7, 12); g.beginPath(); g.arc(x, y - 18, 4, 0, Math.PI * 2); g.fillStyle = HUE.skin; g.fill();
    }
    // shoppers at the department store when demand runs hot
    const shoppers = Math.max(0, Math.round((gap + 0.3) * 6));
    for (let i = 0; i < Math.min(16, shoppers); i++) {
      const x = 900 + ((i * 37 + (CALM ? i * 21 : now / 40)) % 330), y = 494;
      g.fillStyle = [RED, MUSTARD, TEAL, INK][i % 4];
      g.fillRect(x - 3, y - 13, 6, 11); g.beginPath(); g.arc(x, y - 17, 3.5, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }

  // ---- rate balloons: the policy lag made visible -------------------------------------------
  // A decision floats from the podium to town; it lands two to three meetings later.
  const ROUTE = [[1075, 255], [900, 205], [720, 210], [560, 255], [470, 380]];
  function routeAt(k) {
    const i = Math.max(0, Math.min(ROUTE.length - 2, Math.floor(k)));
    const f = Math.max(0, Math.min(1, k - i));
    return [lerp(ROUTE[i][0], ROUTE[i + 1][0], f), lerp(ROUTE[i][1], ROUTE[i + 1][1], f)];
  }
  const bursts = [];
  function drawBalloons(now, S) {
    g.save(); g.translate(cam.ox, cam.oy); g.scale(cam.s, cam.s);
    // dotted flight path
    g.setLineDash([3, 12]); g.lineWidth = 4; g.strokeStyle = HUE.inkSoft; g.lineCap = 'round';
    g.beginPath(); ROUTE.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); g.setLineDash([]);
    for (const p of S.pipe) {
      const age = (S.month - p.month) + (S.stage === 'press' ? 0 : 0) - (S.stage === 'press' && p.month === S.month ? 0 : 0);
      const key = `b${p.month}`;
      const k = ease(key, Math.min(4, 0.6 + age * 1.15), 0.06);
      if (k >= 3.9) continue;
      const [x, y] = routeAt(k);
      const bob = CALM ? 0 : Math.sin(now / 600 + p.month) * 6;
      const col = p.d > 0 ? RED : p.d < 0 ? TEAL : MUSTARD;
      const r = p.d === 0 ? 22 : 30 + Math.abs(p.d) * 24;
      // string and tag
      g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y + bob + r); g.lineTo(x + 4, y + bob + r + 34); g.stroke();
      g.fillStyle = PAPER; g.strokeStyle = INK; g.lineWidth = 2.5;
      g.beginPath(); g.rect(x - 24, y + bob + r + 32, 50, 28); g.fill(); g.stroke();
      g.fillStyle = INK; g.font = `${TYPE_TAG}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(p.d > 0 ? `+${fmtQ(p.d)}` : p.d < 0 ? `−${fmtQ(-p.d)}` : '=', x + 1, y + bob + r + 47);
      // balloon body with halftone shade
      g.fillStyle = col; g.beginPath(); g.ellipse(x, y + bob, r * 0.9, r, 0, 0, Math.PI * 2); g.fill();
      halftoneDisc(x + r * 0.25, y + bob + r * 0.2, r * 0.8, HUE.inkSoft, 0.8);
      g.lineWidth = 3; g.strokeStyle = INK; g.beginPath(); g.ellipse(x, y + bob, r * 0.9, r, 0, 0, Math.PI * 2); g.stroke();
      g.fillStyle = HUE.shine; g.beginPath(); g.ellipse(x - r * 0.35, y + bob - r * 0.4, r * 0.18, r * 0.28, -0.5, 0, Math.PI * 2); g.fill();
    }
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i], age = (now - b.born) / 900;
      if (age > 1) { bursts.splice(i, 1); continue; }
      g.strokeStyle = b.col; g.lineWidth = 6 * (1 - age);
      for (let j = 0; j < 12; j++) {
        const a = (j / 12) * Math.PI * 2, r0 = 20 + age * 90, r1 = r0 + 30;
        g.beginPath(); g.moveTo(b.x + Math.cos(a) * r0, b.y + Math.sin(a) * r0); g.lineTo(b.x + Math.cos(a) * r1, b.y + Math.sin(a) * r1); g.stroke();
      }
    }
    g.restore();
  }
  const fmtQ = (v) => ({ 0.25: '¼', 0.5: '½', 0.75: '¾' }[v] || String(v));

  // ---- chalkboard chart (desktop: on the wall board) -------------------------------------------
  const BOARD = [[25, 105], [318, 190], [312, 520], [25, 535]];
  function quad(u, v) {
    const top = [lerp(BOARD[0][0], BOARD[1][0], u), lerp(BOARD[0][1], BOARD[1][1], u)];
    const bot = [lerp(BOARD[3][0], BOARD[2][0], u), lerp(BOARD[3][1], BOARD[2][1], u)];
    return [sx(lerp(top[0], bot[0], v)), sy(lerp(top[1], bot[1], v))];
  }
  function drawBoard(now, S) {
    if (cam.phone) return;
    const H = S.history, n = S.months;
    const U = (m) => 0.08 + 0.86 * (m / n), V = (val) => 0.92 - 0.6 * Math.max(0, Math.min(8, val)) / 8;
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    // target band 1–3%
    g.fillStyle = HUE.chalkWash; g.beginPath();
    [[U(0), V(3)], [U(n), V(3)], [U(n), V(1)], [U(0), V(1)]].forEach(([u, v], i) => { const [x, y] = quad(u, v); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.fill();
    g.setLineDash([6, 8]); g.strokeStyle = HUE.chalkLine; g.lineWidth = 2;
    g.beginPath(); { const [a, b] = quad(U(0), V(2)); g.moveTo(a, b); const [c, d] = quad(U(n), V(2)); g.lineTo(c, d); } g.stroke(); g.setLineDash([]);
    const line = (key, color, w, step) => {
      g.strokeStyle = color; g.lineWidth = Math.max(2, w * cam.s * 1.5); g.beginPath();
      H.forEach((h, i) => {
        const [x, y] = quad(U(h.month), V(h[key]));
        if (!i) g.moveTo(x, y); else if (step) { const [px] = quad(U(H[i - 1].month), V(H[i - 1][key])); const [, py] = quad(U(H[i - 1].month), V(H[i - 1][key])); g.lineTo(x, py); g.lineTo(x, y); void px; } else g.lineTo(x, y);
      });
      g.stroke();
      const last = H[H.length - 1];
      const [x, y] = quad(U(last.month), V(last[key]));
      g.fillStyle = color; g.beginPath(); g.arc(x, y, 5 * cam.s * 1.4, 0, Math.PI * 2); g.fill();
    };
    line('rate', HUE.chalkRate, 3, true);
    line('unemployment', HUE.chalkJobs, 3.5);
    line('headline', CHALK, 4.5);
    // chalk legend
    const boardType = Math.max(TYPE_BOARD_MIN, Math.round(TYPE_BOARD * cam.s));
    const label = (txt, color, u, v) => { const [x, y] = quad(u, v); g.fillStyle = color; g.font = `${boardType}px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(txt, x, y); };
    const last = H[H.length - 1];
    label(`${t('chart.prices')} ${last.headline.toFixed(1)}%`, CHALK, 0.1, 0.1);
    label(`${t('chart.jobs')} ${last.unemployment.toFixed(1)}%`, HUE.chalkJobs, 0.1, 0.18);
    label(`${t('chart.rate')} ${last.rate.toFixed(2)}%`, HUE.chalkRate, 0.1, 0.26);
    label('2%', HUE.chalkFaint, 0.86, V(2) - 0.03);
    g.restore();
  }

  // ---- the cast -----------------------------------------------------------------------------
  function drawCast(now) {
    const hall = IMG.hall;
    const life = [];
    const order = ['hawk', 'dove', 'chair'];
    for (const id of order) drawActor(id, now, life);
    if (hall) {
      // the dais front hides the board members' laps; the podium hides the chair's
      if (!cam.phone || true) {
        plateCrop(75, 688, 1770, 200);
        plateCrop(822, 576, 276, 318);
        // the microphones stand on the podium in front of her
        g.strokeStyle = INK; g.lineWidth = Math.max(2, 7 * cam.s); g.lineCap = 'round';
        for (const [mx, my] of [[915, 528], [960, 505], [1005, 528]]) {
          g.beginPath(); g.moveTo(sx(mx), sy(my)); g.lineTo(sx(960), sy(578)); g.stroke();
          g.fillStyle = HUE.mic; g.beginPath(); g.ellipse(sx(mx), sy(my) - 12 * cam.s, 13 * cam.s, 20 * cam.s, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = HUE.micShine; g.fillRect(sx(mx) - 9 * cam.s, sy(my) - 22 * cam.s, 18 * cam.s, 3 * cam.s);
        }
      }
    }
    for (const id of ['cam', 'radio', 'wire']) drawActor(id, now, life);
    return life;
  }
  function drawLowerDeck(x) {
    const hall = IMG.hall; if (!hall) return;
    if (sy(0) > 0) x.drawImage(hall, -cam.ox / cam.s, 0, cam.W / cam.s, 40, 0, 0, cam.W, sy(0)); // ceiling strip above the plate
    const top = sy(1080);
    const h = cam.H - top;
    if (h <= 0) return;
    x.drawImage(hall, 0, 880, 1920, 200, 0, top, cam.W, h);
    x.fillStyle = HUE.deck; x.fillRect(0, top, cam.W, h);
    x.fillStyle = HUE.deckEdge; x.fillRect(0, top, cam.W, 4);
  }
  function drawActor(id, now, life) {
    const a = actors[id];
    if (a.until && now > a.until) { a.state = 'idle'; a.action = null; a.until = 0; a.pose = idlePose(id); a.revision += 1; }
    if (a.state === 'idle') { const p = idlePose(id); if (p !== a.pose) { a.pose = p; a.revision += 1; } }
    const p = place(id);
    if (!p) return;
    const since = (now - a.t0) / 1000;
    let squash = 1, rot = 0, dy = 0;
    if (!CALM) {
      squash = 1 + Math.sin(now / 700 + id.length) * 0.008;
      if (a.state !== 'idle' && since < 0.35) { const k = since / 0.35; squash = 1 + Math.sin(k * Math.PI) * 0.06; dy = -Math.sin(k * Math.PI) * 10 * cam.s; }
      if (a.state === 'fail') rot = Math.sin(now / 60) * 0.015;
    }
    // the pose sprite shares the idle sprite's waist line
    const im = p.im, s = p.s;
    const top = p.bottom - im.height * s + dy;
    // contact shadow for the press in the foreground
    if (CAST[id].bottom) { g.fillStyle = HUE.shadow; g.beginPath(); g.ellipse(p.x, p.bottom - 4, im.width * s * 0.4, 10 * cam.s, 0, 0, Math.PI * 2); g.fill(); }
    sprite(im, p.x, top, s, { squash, rot });
    life.push({ id, role: a.role, state: a.state, revision: a.revision, action: a.action, x: p.x, y: p.yTop, height: p.h });
  }

  // ---- endings staged in the world ------------------------------------------------------------
  const confetti = [];
  function drawEnding(now) {
    const st = G.status();
    if (st === 'playing') return;
    if (st === 'won') {
      if (!CALM && confetti.length < 140) confetti.push({ x: rnd() * cam.W, y: -20, v: 1 + rnd() * 2, c: [RED, MUSTARD, TEAL, PAPER][Math.floor(rnd() * 4)], r: rnd() * 6 });
      const grd = g.createRadialGradient(cam.W / 2, cam.H * 0.35, 10, cam.W / 2, cam.H * 0.35, cam.W * 0.7);
      grd.addColorStop(0, HUE.glow); grd.addColorStop(1, HUE.glow0);
      g.fillStyle = grd; g.fillRect(0, 0, cam.W, cam.H);
    } else {
      g.fillStyle = HUE.gloom; g.fillRect(0, 0, cam.W, cam.H);
      if (!CALM && confetti.length < 60) confetti.push({ x: rnd() * cam.W, y: -20, v: 0.6 + rnd(), c: PAPER, r: rnd() * 6, paper: true });
    }
    for (const c of confetti) {
      c.y += c.v * (FAST ? 0 : 3); c.r += 0.05;
      if (c.y > cam.H) c.y = -20;
      g.save(); g.translate(c.x + Math.sin(c.r) * 10, c.y); g.rotate(c.r);
      g.fillStyle = c.c; g.strokeStyle = INK; g.lineWidth = 1.5;
      if (c.paper) { g.fillRect(-14, -10, 28, 20); g.strokeRect(-14, -10, 28, 20); } else g.fillRect(-5, -3, 10, 6);
      g.restore();
    }
  }

  // ---- frame ----------------------------------------------------------------------------------
  const witness = { frame: null };
  window.__GA_LIFE__ = () => witness.frame;
  let shake = 0, last = performance.now();
  function frame(now) {
    const dt = now - last; last = now;
    const S = K.S;
    g.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
    if (shake > 0 && !CALM) { g.fillStyle = HUE.ground; g.fillRect(0, 0, cam.W, cam.H); g.translate((rnd() - 0.5) * shake, (rnd() - 0.5) * shake); shake *= 0.86; if (shake < 0.4) shake = 0; }
    g.drawImage(hallLayer(), 0, 0, cam.W, cam.H);
    drawCity(now, S);
    drawBoard(now, S);
    drawBalloons(now, S);
    const life = drawCast(now);
    drawEnding(now);
    witness.frame = { actors: life, depth: {
      mode: 'layered', origin: { x: sx(960), y: sy(1000) }, across: { x: sx(1060), y: sy(1000) },
      away: { x: sx(960), y: sy(900) }, raised: { x: sx(960), y: sy(900) - 10 } } };
    if (talk.active && !FAST) { talk.left -= dt; if (talk.left <= 0) nextLine(); }
    drawBubble();
    // the first-time prompt bobs on the frame clock (a CSS loop would run on its own timeline)
    if (!CALM) {
      const lift = Math.round((1 - Math.cos((now / 1200) * Math.PI * 2)) * 3);
      for (const el of controls.querySelectorAll('.prompt')) {
        const tf = `translate(-50%, -100%) translateY(${-lift}px)`;
        if (el.style.transform !== tf) el.style.transform = tf;
      }
    }
    requestAnimationFrame(frame);
  }

  // ---- HUD and controls (DOM) -------------------------------------------------------------------
  const pct = (v) => (Math.round(v * 10) / 10).toFixed(1);
  function setMeter(el, value, text, frac, level) {
    el.querySelector('.val').textContent = text;
    const bar = el.querySelector('.bar s'); if (bar) bar.style.width = `${Math.max(0, Math.min(100, frac * 100))}%`;
    if (level) el.setAttribute('data-ga-level', level);
  }
  function hud() {
    const S = K.S;
    $('goal').textContent = t('goal', { months: S.months });
    $('meeting').textContent = t('hud.meeting', { month: Math.min(S.month, S.months), months: S.months });
    $('phase').textContent = t(`phase.${G.phase()}`);
    setMeter($('g-infl'), S.headline, `${pct(S.headline)}%`, S.headline / 10, S.headline >= 7 ? 'danger' : S.headline >= 5.5 ? 'caution' : 'ok');
    $('g-infl').querySelector('.bar u').style.left = '20%';
    setMeter($('g-jobs'), S.unemp, `${pct(S.unemp)}%`, S.unemp / 10, S.unemp >= 7.5 ? 'danger' : S.unemp >= 6.5 ? 'caution' : 'ok');
    setMeter($('g-trust'), S.cred, `${Math.round(S.cred)}`, S.cred / 100, S.cred <= 15 ? 'danger' : S.cred <= 30 ? 'caution' : 'ok');
    setMeter($('g-rate'), S.rate, `${S.rate.toFixed(2)}%`, 0);
    $('sound').textContent = t(window.GAAudio?.on === false ? 'sound.off' : 'sound.on');
    const other = { en: 'zh-CN', 'zh-CN': 'vi', vi: 'en' }[lang];
    $('lang').href = `?lang=${other}`;
    document.body.classList.toggle('later', S.month > 1 || S.stage !== 'decide');
  }

  let firstDone = false;
  function buildControls() {
    const S = K.S;
    controls.innerHTML = '';
    // game over: the empty deck still re-places, so the phone gauge strip drops to the bottom edge, clear of the front page
    if (G.status() !== 'playing') { placeControls(); return; }
    const legal = G.legalActions();
    const ids = new Set(legal.map((a) => a.id));
    if (S.stage === 'decide') {
      for (const id of MOVE_SLOTS) {
        if (!ids.has(id)) continue;
        const d = R.MOVES[id];
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `ga-button stamp ${d > 0 ? 'hike' : d < 0 ? 'cut' : 'hold'}`;
        if (d > 0) b.dataset.primary = '';
        b.dataset.gaAction = id;
        b.dataset.slot = MOVE_SLOTS.indexOf(id);
        const next = (S.rate + d).toFixed(2);
        let trust = '';
        if (S.promise && ((S.promise === 'tighten' && d < 0) || (S.promise === 'ease' && d > 0))) trust = '−15';
        else if (S.promise === 'steady' && Math.abs(d) >= 0.5) trust = '−6';
        else if (S.promise && ((S.promise === 'tighten' && d > 0) || (S.promise === 'ease' && d < 0) || (S.promise === 'steady' && d === 0))) trust = '+4';
        b.innerHTML = `<span class="big"></span><span class="pre" data-ga-preview></span>${trust ? '<span class="cred"></span>' : ''}`;
        b.querySelector('.big').textContent = t(`move.${id}`);
        b.querySelector('.pre').textContent = t('move.preview', { rate: next });
        if (trust) b.querySelector('.cred').textContent = t('move.trust', { delta: trust });
        b.setAttribute('aria-label', `${t(`move.${id}`)} ${t('move.preview', { rate: next })}`);
        controls.appendChild(b);
      }
      if (!firstDone && S.month === 1) {
        const p = document.createElement('div');
        p.className = 'prompt'; p.dataset.gaPrompt = 'hike-25'; p.dataset.for = 'hike-25';
        p.textContent = t('prompt.first');
        controls.appendChild(p);
      }
    } else {
      for (const id of [...SAY_SLOTS, 'no-comment']) {
        if (!ids.has(id)) continue;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `ga-button quote ${id}${id === 'no-comment' ? ' mute' : ''}`;
        b.dataset.gaAction = id;
        b.innerHTML = `<span class="big"></span>${id === 'no-comment' ? '' : '<span class="pre" data-ga-preview></span>'}`;
        b.querySelector('.big').textContent = t(`say.${id}`);
        if (id !== 'no-comment') b.querySelector('.pre').textContent = t(`say.preview.${id}`);
        controls.appendChild(b);
      }
      if (S.month === 1 && firstAct === 'hike-25') {
        const p = document.createElement('div');
        p.className = 'prompt'; p.dataset.gaPrompt = 'say-tighten'; p.dataset.for = 'say-tighten';
        p.textContent = t('prompt.press');
        controls.appendChild(p);
      }
    }
    placeControls();
  }
  function placeControls() {
    const phone = cam.phone;
    const kids = [...controls.children];
    const promptFor = (id) => kids.find((el) => el.classList.contains('prompt') && el.dataset.for === id);
    let deckTop = cam.H;
    if (phone) {
      // Phone: a bottom deck stacked upward; the gauges and feedback ride on top of it.
      const stamps = kids.filter((el) => el.classList.contains('stamp')).sort((a, b) => a.dataset.slot - b.dataset.slot);
      // Fewer stamps spread out and grow; when five narrow stamps carry trust lines they become
      // upright rectangular stamps, which hold three lines that a narrow disc cannot.
      const n = stamps.length;
      const gap = n >= 5 ? cam.W / 5.1 : Math.min(130, (cam.W - 24) / Math.max(1, n));
      const r = Math.min(48, gap / 2 - 3);
      const tall = stamps.some((el) => el.querySelector('.cred')) && 2 * r < 84 ? 1.6 : 1;
      const h = 2 * r * tall;
      stamps.forEach((el, k) => {
        el.classList.toggle('slip', tall > 1);
        Object.assign(el.style, { left: `${cam.W / 2 + (k - (n - 1) / 2) * gap - r}px`, top: `${cam.H - 10 - h}px`, width: `${2 * r}px`, height: `${h}px` });
      });
      if (stamps.length) deckTop = cam.H - 10 - h - (stamps.some((el) => promptFor(el.dataset.gaAction)) ? 46 : 0);
      const order = [...SAY_SLOTS, 'no-comment'].map((id) => kids.find((el) => el.dataset.gaAction === id)).filter(Boolean).reverse();
      let bottom = cam.H - 8;
      for (const el of order) {
        const mute = el.dataset.gaAction === 'no-comment';
        Object.assign(el.style, { width: mute ? 'auto' : `${cam.W - 24}px` });
        const h = el.offsetHeight;
        Object.assign(el.style, { left: "12px", top: `${bottom - h}px` });
        bottom -= h + 8 + (promptFor(el.dataset.gaAction) ? 40 : 0);
      }
      if (order.length) deckTop = Math.min(deckTop, bottom);
      const gauges = $('gauges');
      gauges.style.bottom = `${cam.H - deckTop + 6}px`;
      feedback.style.bottom = `${cam.H - deckTop + 14 + gauges.offsetHeight}px`;
    } else {
      $('gauges').style.bottom = '';
      feedback.style.bottom = '';
      // Lay the deck out on the plate, then lift it as a whole if it would run into the feedback
      // strip (two lines reserved, so the deck does not jump when a line arrives or wraps).
      const spots = [];
      for (const el of kids) {
        if (el.classList.contains('stamp')) {
          const i = Number(el.dataset.slot);
          const r = Math.max(48, 76 * cam.s);
          Object.assign(el.style, { width: `${2 * r}px`, height: `${2 * r}px` });
          spots.push([el, sx(960 + (i - 2) * 172) - r, sy(942) - r, 2 * r]);
        } else if (el.classList.contains('quote')) {
          const id = el.dataset.gaAction;
          const i = SAY_SLOTS.indexOf(id);
          if (id === 'no-comment') Object.assign(el.style, { width: 'auto' });
          else Object.assign(el.style, { width: `${Math.max(220, 325 * cam.s)}px` });
          const [cx, cy] = id === 'no-comment' ? [sx(960), sy(838)] : [sx(960 + (i - 1) * 345), sy(945)];
          spots.push([el, cx - el.offsetWidth / 2, cy - el.offsetHeight / 2, el.offsetHeight]);
        }
      }
      const fs = getComputedStyle(feedback);
      const px = (k) => parseFloat(fs[k]) || 0;
      const reserve = 2 * px('lineHeight') + px('paddingTop') + px('paddingBottom') + px('borderTopWidth') + px('borderBottomWidth');
      const deckBottom = Math.max(0, ...spots.map(([, , top, h]) => top + h));
      const lift = Math.min(0, cam.H - 10 - reserve - 10 - deckBottom);
      for (const [el, left, top] of spots) Object.assign(el.style, { left: `${left}px`, top: `${top + lift}px` });
    }
    for (const el of kids) {
      if (!el.classList.contains('prompt')) continue;
      const target = controls.querySelector(`[data-ga-action="${el.dataset.for}"]`);
      if (!target) continue;
      const r = target.getBoundingClientRect();
      const w = el.offsetWidth;
      const x = Math.max(w / 2 + 8, Math.min(cam.W - w / 2 - 8, r.left + r.width / 2));
      Object.assign(el.style, { left: `${x}px`, top: `${r.top - 12}px` });
    }
  }

  // ---- feedback, news, ceremonies --------------------------------------------------------------
  let firstAct = null;
  // The toast keeps how to build its line, so a language switch can build it again.
  let feedbackLine = null;
  function setFeedback(render, confirmKey) {
    feedbackLine = render ? [render, confirmKey] : null;
    feedback.innerHTML = '';
    if (!render) return;
    const span = document.createElement('span');
    span.textContent = render();
    if (confirmKey) { span.className = 'confirmed'; span.dataset.gaConfirmed = confirmKey; }
    feedback.appendChild(span);
  }
  function news(key) {
    const el = $('news');
    if (!key || key === 'quiet' || FAST) { el.classList.remove('show'); return; }
    $('news-text').textContent = t(`news.${key}`);
    // hang the strip just under the masthead, whose height depends on the locale and the title's wrap
    el.style.top = `${Math.round($('masthead').getBoundingClientRect().bottom + GAP_SM)}px`;
    el.classList.add('show');
    clearTimeout(news.timer);
    news.timer = setTimeout(() => el.classList.remove('show'), 4200);
    window.GAAudio?.play('type');
  }
  // Lowest edge of the furniture hung from the top of the screen: the masthead, the news strip while it shows and,
  // when asked, the rate stamp while it lands.
  function headroom(withStamp) {
    const news = $('news'), stamp = $('stamp');
    const edges = [$('masthead').getBoundingClientRect().bottom];
    if (news.classList.contains('show')) edges.push(news.getBoundingClientRect().bottom);
    if (withStamp && stamp.getAnimations().some((a) => a.playState === 'running')) edges.push(stamp.getBoundingClientRect().bottom);
    return Math.max(...edges);
  }
  function stampFx(d) {
    if (FAST) return;
    const el = $('stamp');
    // land below the masthead and the news strip (a two-line phone nameplate pushes both down)
    el.style.top = `${Math.round(Math.max(cam.H * 0.34, headroom(false) + GAP_SM + el.offsetHeight / 2))}px`;
    el.className = d > 0 ? 'hike' : d < 0 ? 'cut' : 'hold';
    el.textContent = d > 0 ? `+${fmtQ(d)}` : d < 0 ? `−${fmtQ(-d)}` : t('move.hold');
    void el.offsetWidth; el.classList.add('go');
    shake = Math.abs(d) >= 0.5 ? 18 : Math.abs(d) > 0 ? 9 : 3;
    window.GAAudio?.play(d === 0 ? 'hold' : 'stamp', Math.abs(d) >= 0.5);
    if (d !== 0) flash();
  }
  function flash() {
    if (FAST) return;
    const el = $('flash'); el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
    window.GAAudio?.play('flash');
  }

  function onStep(act) {
    const S = K.S;
    if (CALM) resetCast();
    const ev = S.events || [];
    const kinds = new Set(ev.map((e) => e.kind));
    if (act.id in R.MOVES) {
      const d = R.MOVES[act.id];
      if (!firstAct) firstAct = act.id;
      cue('chair', 'work', 'chair-announce', act.id);
      cue('cam', 'work', 'cam-flash', act.id, 900);
      if (d > 0) { cue('hawk', 'celebrate', 'hawk-smug', act.id); cue('dove', 'react', 'dove-plead', act.id); }
      else if (d < 0) { cue('dove', 'celebrate', 'dove-happy', act.id); cue('hawk', 'react', 'hawk-shout', act.id); }
      else cue('hawk', 'react', 'hawk-stern', act.id, 900);
      if (kinds.has('broken')) { cue('wire', 'react', 'wire-gasp', act.id); cue('radio', 'react', 'radio-ask', act.id); window.GAAudio?.play('gasp'); }
      stampFx(d);
      const rate = S.rate.toFixed(2);
      const line = () => {
        let text = t(d > 0 ? 'fb.hike' : d < 0 ? 'fb.cut' : 'fb.hold', { rate });
        if (kinds.has('broken')) text += ` ${t('fb.broken')}`;
        else if (kinds.has('surprise')) text += ` ${t('fb.surprise')}`;
        else if (kinds.has('kept')) text += ` ${t('fb.kept')}`;
        return text;
      };
      if (S.month === 1 && act.id === 'hike-25' && !firstDone) setFeedback(() => t('confirm.hike-25', { rate }), 'hike-25');
      else setFeedback(line);
      firstDone = true;
      const asker = ['wire', 'radio', 'cam'][S.month % 3];
      say([{ speaker: asker, to: 'chair', key: S.lines.press, ms: 3200 }]);
    } else {
      cue('chair', act.id === 'no-comment' ? 'react' : 'work', act.id === 'no-comment' ? 'chair-think' : 'chair-announce', act.id);
      cue('cam', 'work', 'cam-flash', act.id, 900);
      cue('wire', 'work', 'wire-write', act.id, 1200);
      if (act.id !== 'no-comment') flash();
      for (const e of ev) if (e.kind === 'month') news(e.news);
      if (G.status() === 'playing') {
        setFeedback(() => `${t('fb.month')} ${t('fb.said')}`);
        say([{ speaker: 'hawk', to: 'dove', key: S.lines.hawk }, { speaker: 'dove', to: 'hawk', key: S.lines.dove }]);
      }
      // a balloon that has drifted its full course lands in town this month
      for (const p of S.pipe) if (S.month - p.month === 3 && p.d !== 0 && !CALM) bursts.push({ x: 470, y: 380, born: performance.now(), col: p.d > 0 ? RED : TEAL });
    }
    if (G.status() !== 'playing') ending();
  }

  function ending() {
    const S = K.S, won = G.status() === 'won';
    if (won) { cue('chair', 'celebrate', 'chair-win', null, 99999); cue('dove', 'celebrate', 'dove-happy', null, 99999); cue('radio', 'celebrate', 'radio-laugh', null, 99999); window.GAAudio?.play('win'); }
    else { cue('chair', 'fail', 'chair-alarm', null, 99999); cue('hawk', 'react', 'hawk-shout', null, 99999); cue('cam', 'react', 'cam-shock', null, 99999); cue('wire', 'react', 'wire-gasp', null, 99999); window.GAAudio?.play('lose'); }
    setFeedback('');
    talk.queue = []; talk.active = null;
    const box = $('result');
    box.classList.toggle('won', won);
    $('result-head').textContent = t(won ? 'end.won' : 'end.lost');
    const o = S.outlook || {};
    $('result-cause').textContent = t(`end.cause.${S.cause}`, { infl: pct(S.headline), u: pct(S.unemp), cred: Math.round(S.cred), fin: pct(o.headline ?? S.headline), fu: pct(o.unemployment ?? S.unemp) });
    $('result-kept').textContent = t('end.kept', { kept: S.kept, broken: S.broken });
    $('result-tip').textContent = t(won ? 'end.tip.landing' : 'end.tip.lost');
    drawResultChart();
    setTimeout(() => { if (G.status() !== 'playing') box.hidden = false; }, FAST ? 0 : 1600);
  }
  function drawResultChart() {
    const cv = $('result-chart'), c = cv.getContext('2d'), H = K.S.history, n = K.S.months;
    c.fillStyle = HUE.board; c.fillRect(0, 0, cv.width, cv.height);
    const X = (m) => 30 + (m / n) * (cv.width - 60), Y = (v) => cv.height - 20 - (Math.max(-0.5, Math.min(9, v)) / 9) * (cv.height - 40);
    c.fillStyle = HUE.chalkBand; c.fillRect(X(0), Y(3), X(n) - X(0), Y(1) - Y(3));
    for (const [key, col, w] of [['rate', HUE.chalkRate, 3], ['unemployment', HUE.chalkJobs, 3], ['headline', CHALK, 5]]) {
      c.strokeStyle = col; c.lineWidth = w; c.lineJoin = 'round'; c.beginPath();
      H.forEach((h, i) => (i ? c.lineTo(X(h.month), Y(h[key])) : c.moveTo(X(h.month), Y(h[key])))); c.stroke();
    }
    c.font = `${TYPE_CHART}px ${FONT}`; c.fillStyle = CHALK; c.fillText(t('chart.prices'), 36, 24);
    c.fillStyle = HUE.chalkJobs; c.fillText(t('chart.jobs'), 150, 24); c.fillStyle = HUE.chalkRate; c.fillText(t('chart.rate'), 260, 24);
  }

  // ---- input ------------------------------------------------------------------------------------
  document.body.addEventListener('click', (e) => {
    const el = e.target.closest('[data-ga-action]');
    if (!el) return;
    window.GAAudio?.unlock();
    G.step(el.getAttribute('data-ga-action'));
  });
  $('again').addEventListener('click', () => { G.reset((K.S.seed % 100000) + 1); });
  $('sound').addEventListener('click', () => { window.GAAudio?.toggle(); hud(); });
  $('lang').addEventListener('click', async (e) => {
    e.preventDefault();
    const next = { en: 'zh-CN', 'zh-CN': 'vi', vi: 'en' }[lang];
    const table = await fetch(`i18n/${next}.json`).then((r) => r.json());
    t = (key, vars = {}) => (Object.hasOwn(table, key) ? table[key] : key).replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));
    lang = next; document.documentElement.lang = next;
    const u = new URL(location.href); u.searchParams.set('lang', next); history.replaceState(null, '', u);
    for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
    if (feedbackLine) setFeedback(...feedbackLine);
    talk.drawn = null; hud(); buildControls();
    if (G.status() !== 'playing') ending();
  });
  addEventListener('keydown', (e) => {
    if (G.status() !== 'playing') return;
    const keys = K.S.stage === 'decide' ? { 1: 'cut-50', 2: 'cut-25', 3: 'hold', 4: 'hike-25', 5: 'hike-50' } : { 1: 'say-ease', 2: 'say-steady', 3: 'say-tighten', 4: 'no-comment' };
    const id = keys[e.key];
    if (id && G.legalActions().some((a) => a.id === id)) G.step(id);
  });

  K.on((ev, act) => {
    if (ev === 'step') onStep(act);
    if (ev === 'reset' || ev === 'restore') {
      resetCast(); talk.queue = []; talk.active = null; confetti.length = 0; puffs.length = 0; bursts.length = 0; shown.clear(); shake = 0; firstAct = null; viewSeed = K.S.seed | 0;
      $('result').hidden = true; setFeedback('');
      if (ev === 'reset' && K.S.month === 1) { firstDone = false; }
      if (G.status() !== 'playing') ending();
      else if (ev === 'reset') say([{ speaker: 'hawk', to: 'dove', key: K.S.lines.hawk }, { speaker: 'dove', to: 'hawk', key: K.S.lines.dove }]);
    }
    hud(); buildControls();
  });

  addEventListener('resize', () => { resize(); placeControls(); warmSprites(); });
  document.fonts?.ready.then(() => placeControls());
  resize();
  resetCast();
  hud(); buildControls();
  say([{ speaker: 'hawk', to: 'dove', key: K.S.lines.hawk }, { speaker: 'dove', to: 'hawk', key: K.S.lines.dove }]);
  requestAnimationFrame(frame);
  await ready;
  await Promise.all(Object.values(IMG).map((im) => im.decode().catch(() => {})));
  warmSprites();
  window.__GA_READY__ = true;
})();
