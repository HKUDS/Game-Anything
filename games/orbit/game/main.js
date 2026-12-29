// Space Courier — view. Draws the orbit plane from state every frame, offers the legal burns on a
// console that floats over the scene, previews each burn's new orbit and fuel cost, and stages
// the crew (Pip, Comet the cat, the station dispatchers) in portholes painted into the world.
(async function () {
  const t = await window.GAI18n;
  const RU = window.GAME_RULES, C = RU.consts, M = RU.mech;
  const K = window.GAKernel(RU);
  const params = new URLSearchParams(location.search);
  const FAST = params.has('fast');
  const LANG = document.documentElement.lang;
  const TAU = Math.PI * 2;
  // Inks and the label face come from tokens.css (generated from design/palette.json), never literals.
  const rootStyle = getComputedStyle(document.documentElement);
  const token = (name) => rootStyle.getPropertyValue(name).trim();
  const ink = (name) => token(`--c-${name}`);
  const INK = ink('ink'), PAPER = ink('paper'), HOT = ink('hot'), WARM = ink('warm'), COOL = ink('cool');
  const DEEP_RED = ink('deep-red'), PORTHOLE = ink('porthole'), PAPER_SHADE = ink('paper-shade'), MEET = ink('meet');
  // The same ink at a given opacity, for washes and overlays.
  const alpha = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  const LABEL_FACE = `${token('--weight-bold')} {size}px ${token('--font-family')}`;
  const ST_COLOR = { juniper: COOL, mustard: WARM, halo: PAPER, beacon: HOT };
  const DISPATCH = { juniper: 'gus', mustard: 'marisol', halo: 'ade', beacon: 'nanabo' };
  const $ = (id) => document.getElementById(id);
  const canvas = $('stage'), g = canvas.getContext('2d');
  const now = () => performance.now();
  // Reduced motion: no shake, flash, sparks, tweens or ambient loops; every change lands in one frame.
  const RM = matchMedia('(prefers-reduced-motion: reduce)');
  let REDUCED = RM.matches;
  RM.addEventListener?.('change', (e) => { REDUCED = e.matches; });
  let amb = 0;   // clock for ambient loops (frozen under reduced motion)

  // ---------- art ----------
  const IMG = {};
  for (const n of ['space.jpg', 'planet.webp', 'tug.webp', 'st-juniper.webp', 'st-mustard.webp', 'st-halo.webp', 'st-beacon.webp',
    'pip-calm.webp', 'pip-work.webp', 'pip-cheer.webp', 'pip-panic.webp', 'comet-calm.webp', 'comet-alert.webp', 'comet-happy.webp',
    'comet-startle.webp', 'gus-talk.webp', 'gus-cheer.webp', 'marisol-talk.webp', 'marisol-cheer.webp', 'ade-talk.webp',
    'ade-cheer.webp', 'nanabo-talk.webp', 'nanabo-cheer.webp']) {
    const im = new Image();
    im.src = `assets/art/${n}`;
    IMG[n.replace(/\.\w+$/, '')] = im;
  }
  const ok = (im) => im && im.complete && im.naturalWidth > 0;
  // Screen-print grain: a small noise tile multiplied over the whole frame.
  const grain = document.createElement('canvas');
  grain.width = grain.height = 160;
  {
    const c = grain.getContext('2d'), d = c.createImageData(160, 160);
    let s = 7;
    for (let i = 0; i < d.data.length; i += 4) {
      s = (s * 1103515245 + 12345) >>> 0;
      const v = 200 + ((s >>> 16) % 56);
      d.data[i] = v; d.data[i + 1] = v - 6; d.data[i + 2] = v - 18; d.data[i + 3] = 255;
    }
    c.putImageData(d, 0, 0);
  }
  let grainPattern = null;

  // ---------- sound (WebAudio, synthesized) ----------
  // The context is built while the page is idle (building it can stall a frame), and resumed by the first input.
  let AC = null;
  if (!FAST) (window.requestIdleCallback || setTimeout)(() => { try { AC = new AudioContext(); } catch { /* no audio */ } });
  function beep(f, ms, type = 'triangle', vol = 0.06, slide = 0) {
    if (FAST || !AC) return;
    try {
      if (AC.state === 'suspended') AC.resume();
      const o = AC.createOscillator(), v = AC.createGain();
      o.type = type; o.frequency.value = f;
      if (slide) o.frequency.linearRampToValueAtTime(f + slide, AC.currentTime + ms / 1000);
      v.gain.value = vol; v.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + ms / 1000);
      o.connect(v).connect(AC.destination); o.start(); o.stop(AC.currentTime + ms / 1000);
    } catch { /* audio is optional */ }
  }

  // ---------- layout ----------
  let W = 0, H = 0, DPR = 1, phone = false;
  const view = { cx: 0, cy: 0, k: 0.03, tilt: 0.66, top: 0, bottom: 0 };
  const ports = { cockpit: { x: 0, y: 0, r: 0 }, from: { x: 0, y: 0, r: 0 }, to: { x: 0, y: 0, r: 0 } };
  function resize() {
    DPR = Math.min(3, window.devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    phone = W < 700;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    canvas.style.width = `${W}px`; canvas.style.height = `${H}px`;
    grainPattern = null;
    view.tilt = W > H ? 0.66 : 0.92;
    layoutDom();
  }
  // Portholes and the free band for the orbit view follow the HUD and console as they change size.
  function measure() {
    view.top = $('hud').getBoundingClientRect().bottom;
    view.bottom = $('console').getBoundingClientRect().top;
    const pr = phone ? Math.min(62, H * 0.075) : Math.min(110, H * 0.15);
    if (phone) {
      ports.cockpit = { x: pr + 10, y: view.bottom - pr - 14, r: pr };
      ports.from = { x: W - pr * 2.35, y: view.bottom - pr * 0.8 - 14, r: pr * 0.8 };
      ports.to = { x: W - pr * 0.8 - 10, y: view.bottom - pr * 0.8 - 14, r: pr * 0.8 };
      view.bottom -= pr * 1.2;
    } else {
      ports.cockpit = { x: pr + 22, y: H - pr - 22, r: pr };
      ports.from = { x: W - pr * 2.6, y: H - pr * 0.72 - 24, r: pr * 0.72 };
      ports.to = { x: W - pr * 0.85 - 22, y: H - pr * 0.85 - 22, r: pr * 0.85 };
    }
  }
  function fitRadius(S) {
    const L = S.legs[S.leg];
    const a = M.stationOf(S, L.from).r, b = M.stationOf(S, L.to).r;
    const el = M.elements(S.tug);
    const ra = el.eps < 0 ? Math.min(el.ra, C.R_MAX) : C.R_MAX;
    return Math.max(a, b, ra, ghostRa || 0) * 1.1;
  }
  let ghostRa = 0;
  function camera(S, snap) {
    measure();
    const R = fitRadius(S);
    const availH = Math.max(120, view.bottom - view.top);
    const k = Math.min((W / 2 - 14) / R, (availH / 2 - 8) / Math.max(R * view.tilt, C.R_EARTH * 1.06));
    // Zoom eases on the wall clock (about 0.2 s to settle) and snaps once the change is sub-pixel.
    const tNow = now(), dt = Math.min(250, tNow - (view.at || tNow));
    view.at = tNow;
    const eased = view.k + (k - view.k) * (1 - Math.exp(-dt / 60));
    view.k = snap || FAST || REDUCED || !view.k || Math.abs(eased - k) / k < 0.002 ? k : eased;
    view.cx = W / 2;
    view.cy = view.top + availH / 2;
  }
  const proj = (x, y) => ({ x: view.cx + x * view.k, y: view.cy - y * view.k * view.tilt });

  // ---------- orbit geometry ----------
  function orbitPath(el) {
    const pts = [];
    if (el.eps >= 0) return pts;
    const w = el.e < 1e-9 ? 0 : Math.atan2(el.ey, el.ex), p = el.a * (1 - el.e * el.e);
    for (let i = 0; i <= 160; i++) {
      const nu = (i / 160) * TAU, r = p / (1 + el.e * Math.cos(nu));
      pts.push(proj(r * Math.cos(nu + w), r * Math.sin(nu + w)));
    }
    return pts;
  }
  function stroke(pts, color, width, dash, alpha = 1, offset = 0) {
    if (!pts.length) return;
    g.save(); g.globalAlpha = alpha; g.setLineDash(dash || []); g.lineDashOffset = offset;
    g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
    g.strokeStyle = color; g.lineWidth = width; g.stroke(); g.restore();
  }
  function ring(r, color, width, dash, alpha, offset = 0) {
    const pts = [];
    for (let i = 0; i <= 120; i++) pts.push(proj(r * Math.cos((i / 120) * TAU), r * Math.sin((i / 120) * TAU)));
    stroke(pts, color, width, dash, alpha, offset);
  }
  function apsides(el) {
    const w = el.e < 1e-9 ? 0 : Math.atan2(el.ey, el.ex);
    return { peri: { x: el.rp * Math.cos(w), y: el.rp * Math.sin(w) }, apo: { x: -el.ra * Math.cos(w), y: -el.ra * Math.sin(w) } };
  }

  // ---------- crew (life) ----------
  const actors = {
    pip: { id: 'pip', role: 'player', state: 'idle', rev: 0, action: null, until: 0, hx: 0, hy: 0, h: 0 },
    comet: { id: 'comet', role: 'npc', state: 'idle', rev: 0, action: null, until: 0, hx: 0, hy: 0, h: 0 },
    from: { id: 'from', role: 'npc', state: 'idle', rev: 0, action: null, until: 0, hx: 0, hy: 0, h: 0 },
    to: { id: 'to', role: 'npc', state: 'idle', rev: 0, action: null, until: 0, hx: 0, hy: 0, h: 0 },
  };
  function pose(a, state, action, ms = 700) {
    a.state = state; a.action = action; a.rev += 1; a.until = ms && !REDUCED ? now() + ms : Infinity;
  }
  const spriteFor = {
    pip: { idle: 'pip-calm', walk: 'pip-calm', work: 'pip-work', react: 'pip-calm', celebrate: 'pip-cheer', fail: 'pip-panic' },
    comet: { idle: 'comet-calm', walk: 'comet-calm', work: 'comet-alert', react: 'comet-alert', celebrate: 'comet-happy', fail: 'comet-startle' },
  };
  function dispatcherSprite(which, a) {
    const S = K.S, L = S.legs[S.leg];
    const who = DISPATCH[which === 'from' ? L.from : L.to];
    return IMG[`${who}-${a.state === 'celebrate' || a.state === 'react' ? 'cheer' : 'talk'}`];
  }

  // Speech: bubbles anchored to the speaker's head, each with the speaker's portrait.
  const lines = [];
  let lineSeq = 0;
  // Crew talk only while the run is live: once it ends nothing new is queued and every pending or
  // showing line is dropped, so no speech sits under (or over) the result card.
  function say(speaker, text, { kind = 'bark', to = '', exchange = '', delay = 0, ms = 2400 } = {}) {
    if (K.api.status() !== 'playing') return;
    if (kind === 'bark' && lines.some((l) => l.speaker === speaker && l.until > now())) return;
    const at = now() + delay;
    lines.push({ id: `s${++lineSeq}`, speaker, to, kind, exchange, text, at, until: at + ms, el: null });
  }
  function portraitSrc(id) {
    if (id === 'pip') return 'assets/art/pip-calm.webp';
    if (id === 'comet') return 'assets/art/comet-calm.webp';
    const S = K.S, L = S.legs[S.leg];
    return `assets/art/${DISPATCH[id === 'from' ? L.from : L.to]}-talk.webp`;
  }
  // Fit a text box to its longest line (wrapped text otherwise leaves the box padded with empty paper).
  function shrinkWrap(el, centered) {
    const range = document.createRange(), walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let lo = Infinity, hi = -Infinity, widest = 0;
    while (walker.nextNode()) {
      const n = walker.currentNode;
      if (!n.textContent.trim() || n.parentElement.closest('[hidden]')) continue;
      range.selectNodeContents(n);
      for (const b of range.getClientRects()) { lo = Math.min(lo, b.left); hi = Math.max(hi, b.right); widest = Math.max(widest, b.width); }
    }
    for (const m of el.querySelectorAll('img')) { const b = m.getBoundingClientRect(); if (b.width) { lo = Math.min(lo, b.left); hi = Math.max(hi, b.right); widest = Math.max(widest, b.width); } }
    if (!(hi > lo)) return;
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    const padL = parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth), padR = parseFloat(cs.paddingRight) + parseFloat(cs.borderRightWidth);
    el.style.width = `${Math.ceil((centered ? widest : hi - (r.left + padL)) + padL + padR + 2)}px`;
  }
  function renderBubbles() {
    const host = $('bubbles'), tNow = now(), placed = [];
    if (K.api.status() !== 'playing') {
      for (const l of lines) l.el?.remove();
      lines.length = 0;
      return;
    }
    for (let i = lines.length - 1; i >= 0; i--) {
      const l = lines[i];
      if (tNow > l.until) { l.el?.remove(); lines.splice(i, 1); continue; }
      if (tNow < l.at) continue;
      const a = actors[l.speaker];
      if (!l.el) {
        l.el = document.createElement('div');
        l.el.className = `bubble ${l.kind}`;
        Object.assign(l.el.dataset, { gaLifeSpeech: l.id, speaker: l.speaker, recipient: l.to, kind: l.kind, exchange: l.exchange });
        const img = new Image(); img.src = portraitSrc(l.speaker); img.alt = '';
        const span = document.createElement('span'); span.setAttribute('data-ga-life-line', ''); span.textContent = l.text;
        l.el.append(img, span);
        host.append(l.el);
        shrinkWrap(l.el, false);
        l.w = l.el.offsetWidth; l.h = l.el.offsetHeight;
      }
      // A bubble sits on its speaker's head with the tail on the speaker. If it would cover another
      // character's face it slides sideways (the tail stays put); a newer bubble on top of it retires it.
      const w = l.w, h = l.h;
      let left = Math.max(6, Math.min(W - w - 6, a.hx - w / 2));
      let top = a.hy - 12 - h;
      const fits = (x) => a.hx >= x + 14 && a.hx <= x + w - 14 && x >= 6 && x + w <= W - 6;
      // Keep clear of every other character's face and of every canvas label. Try the spot over the
      // speaker, then each spot just beside a blocker (the tail stays on the speaker); if none is
      // clear, lift the bubble above the labels it would sit on (faces are never lifted onto).
      const faces = Object.values(actors).filter((o) => o !== a && o.h)
        .map((o) => ({ l: o.hx - o.h * 0.16, r: o.hx + o.h * 0.16, t: o.hy - 2, b: o.hy + o.h * 0.3 }));
      const blockers = [...faces, ...labelRects];
      const clear = (x, y) => !blockers.some((b) => hits({ l: x, t: y, r: x + w, b: y + h + 12 }, b, 2));
      const xs = [left];
      for (const b of blockers) xs.push(a.hx >= (b.l + b.r) / 2 ? b.r + 4 : b.l - 4 - w, b.r + 4, b.l - 4 - w);
      const x = xs.find((cx) => (cx === left || fits(cx)) && clear(cx, top));
      if (x !== undefined) left = x;
      else {
        for (const lb of labelRects) if (hits({ l: left, t: top, r: left + w, b: top + h + 12 }, lb, 2)) top = Math.min(top, lb.t - 14 - h);
        if (faces.some((f) => hits({ l: left, t: top, r: left + w, b: top + h + 12 }, f, 2))) {
          // Nowhere clear of the faces: fall back to the first face-free spot beside the speaker.
          const fx2 = xs.find((cx) => fits(cx) && !faces.some((f) => hits({ l: cx, t: top, r: cx + w, b: top + h + 12 }, f, 2)));
          if (fx2 !== undefined) left = fx2;
        }
      }
      // A newer line that overlaps an older one retires it, so every line stays on its speaker's head.
      if (placed.some((o) => left < o.left + o.w + 4 && left + w + 4 > o.left && top < o.top + o.h + 14 && top + h + 14 > o.top)) {
        l.el.remove(); lines.splice(i, 1); continue;
      }
      placed.push({ left, top, w, h });
      const grow = REDUCED ? 1 : Math.min(1, 0.3 + (tNow - l.at) / 250);
      l.el.style.left = `${left}px`;
      l.el.style.top = `${top}px`;
      l.el.style.transform = grow < 1 ? `scale(${(0.6 + 0.4 * grow).toFixed(3)})` : '';
      l.el.style.setProperty('--tail', `${Math.round(a.hx - (left + w / 2))}px`);
    }
  }

  // ---------- effects ----------
  const fx = [];
  // Shake and flash run on the wall clock (not per frame) so a slow frame rate cannot stretch a
  // 0.3 s jolt into seconds of whole-screen motion. Shake moves the world layer, never the backdrop.
  const SHAKE_MS = 300, FLASH_MS = 300;
  let shake = 0, shakeAt = 0, flash = 0, flashAt = 0, lastBurn = null;
  function jolt(px, light = 0) {
    if (FAST || REDUCED) return;
    shake = px; shakeAt = now();
    if (light) { flash = light; flashAt = shakeAt; }
  }
  function burst(x, y, color, n = 18, speed = 3) {
    if (FAST || REDUCED) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, s = speed * (0.4 + Math.random());
      fx.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, color, r: 2 + Math.random() * 3 });
    }
  }
  const trail = [];

  // ---------- drawing ----------
  function drawBackdrop() {
    if (ok(IMG.space)) {
      const s = Math.max(W / IMG.space.naturalWidth, H / IMG.space.naturalHeight);
      const iw = IMG.space.naturalWidth * s, ih = IMG.space.naturalHeight * s;
      g.drawImage(IMG.space, (W - iw) / 2, (H - ih) / 2, iw, ih);
    } else { g.fillStyle = INK; g.fillRect(0, 0, W, H); }
  }
  function drawPlanet() {
    const r = C.R_EARTH * view.k;
    // Entry interface: the thin shell of air the low point must stay above.
    g.save();
    g.beginPath(); g.arc(view.cx, view.cy, C.R_ATM * view.k + 3, 0, TAU);
    g.fillStyle = alpha(HOT, 0.18); g.fill();
    g.setLineDash([4, 5]); g.strokeStyle = HOT; g.lineWidth = 1.5; g.stroke();
    g.restore();
    if (ok(IMG.planet)) g.drawImage(IMG.planet, view.cx - r * 1.02, view.cy - r * 1.02, r * 2.04, r * 2.04);
    else { g.fillStyle = COOL; g.beginPath(); g.arc(view.cx, view.cy, r, 0, TAU); g.fill(); }
    // Dim the face so the orbit lines read over it.
    g.fillStyle = alpha(INK, 0.38); g.beginPath(); g.arc(view.cx, view.cy, r, 0, TAU); g.fill();
  }
  function sprite(im, x, y, h, flip = false, rot = 0, alpha = 1) {
    if (!ok(im)) return;
    const w = (h * im.naturalWidth) / im.naturalHeight;
    g.save(); g.globalAlpha = alpha; g.translate(x, y); g.rotate(rot); if (flip) g.scale(-1, 1);
    g.drawImage(im, -w / 2, -h / 2, w, h); g.restore();
  }
  // Canvas labels use the token face at the body size rule (1.8% of the viewport height, at least 12 px).
  const labelFont = () => LABEL_FACE.replace('{size}', String(Math.max(12, Math.round(H * 0.018))));
  // Canvas labels drawn this frame (CSS px); speech bubbles and the coach keep clear of them.
  const labelRects = [];
  function labelBox(text, x, y) {
    g.save(); g.font = labelFont();
    const w = g.measureText(text).width + 10, h = Math.max(16, H * 0.026);
    g.restore();
    const l = Math.max(4, Math.min(W - w - 4, x - w / 2));
    return { l, t: y - h / 2, r: l + w, b: y + h / 2 };
  }
  const hits = (a, b, pad = 0) => a.l < b.r + pad && a.r + pad > b.l && a.t < b.b + pad && a.b + pad > b.t;
  // The coach strip as a rect, while it shows (it is placed on each step, labels move every frame).
  function coachRect() {
    const box = $('coach');
    if (box.hidden) return null;
    const r = box.getBoundingClientRect();
    return r.width ? { l: r.left, t: r.top, r: r.right, b: r.bottom + 12 } : null;   // + the tail
  }
  // Labels are queued and drawn last (over the tug and station sprites). y is the preferred centre;
  // alts are fallback centres (e.g. the other side of the marker) tried when the preferred spot would
  // sit under the coach strip or on a label already placed.
  const pendingLabels = [];
  function label(text, x, y, bg, fg = INK, alts = []) { pendingLabels.push({ text, x, y, bg, fg, alts }); }
  function flushLabels() {
    const coachBox = coachRect();
    const blocked = (box) => (coachBox && hits(box, coachBox)) || labelRects.some((o) => hits(box, o, 2));
    for (const { text, x, y, bg, fg, alts } of pendingLabels) {
      let box = labelBox(text, x, y);
      for (const ay of alts) {
        if (!blocked(box)) break;
        const alt = labelBox(text, x, ay);
        if (!blocked(alt)) box = alt;
      }
      labelRects.push(box);
      g.save();
      g.font = labelFont();
      g.fillStyle = bg; g.fillRect(box.l, box.t, box.r - box.l, box.b - box.t);
      g.fillStyle = fg; g.textBaseline = 'middle'; g.fillText(text, box.l + 5, (box.t + box.b) / 2 + 1);
      g.restore();
    }
    pendingLabels.length = 0;
  }
  let hoverId = null;
  function drawScene(tNow) {
    const S = K.S, L = S.legs[S.leg], tg = M.target(S);
    const status = K.api.status();
    const el = M.elements(S.tug);
    // Station rings.
    const seen = new Set();
    for (const st of S.st) {
      if (seen.has(st.r)) continue;
      seen.add(st.r);
      const isTarget = st.r === tg.r;
      ring(st.r, isTarget ? WARM : PAPER, isTarget ? 2 : 1, isTarget ? [10, 8] : [2, 6], isTarget ? 0.9 : 0.45, isTarget ? amb / 45 : 0);
    }
    drawPlanet();
    // Phase window: where the target must be when you leave a circular orbit for a different ring.
    if (el.e < 0.004 && Math.abs(tg.r - el.r) > C.CAP && status === 'playing') {
      const me = Math.atan2(S.tug.y, S.tug.x), lead = M.leadNeeded(el.r, tg.r), tol = (0.9 * C.CAP) / tg.r;
      const pts = [];
      for (let i = 0; i <= 20; i++) {
        const a = me + lead - tol * 2 + (i / 20) * tol * 4;
        pts.push(proj(tg.r * Math.cos(a), tg.r * Math.sin(a)));
      }
      const open = M.windowWait(S, { r: el.r, a0: Math.atan2(S.tug.y, S.tug.x) - Math.sqrt(C.MU / el.r ** 3) * S.t }, tg) < C.TICK;
      stroke(pts, COOL, 12, [], open ? 0.85 + 0.15 * Math.sin(amb / 150) : 0.45);
    }
    // The tug's orbit: ink under paper, like a two-colour print.
    const path = orbitPath(el);
    stroke(path, INK, 6, [], 0.9);
    stroke(path, PAPER, 2.5, [], 1);
    if (el.eps < 0 && el.e > 0.004) {
      const ap = apsides(el), hi = proj(ap.apo.x, ap.apo.y), lo = proj(ap.peri.x, ap.peri.y);
      const danger = el.rp < C.R_ATM;
      g.fillStyle = danger ? HOT : WARM; g.beginPath(); g.arc(lo.x, lo.y, danger ? 7 + 2 * Math.sin(amb / 90) : 5, 0, TAU); g.fill();
      g.fillStyle = PAPER; g.beginPath(); g.arc(hi.x, hi.y, 5, 0, TAU); g.fill();
      label(t('tag.high', { alt: Math.round(el.ra - C.R_EARTH) }), hi.x, hi.y - 16, PAPER, INK, [hi.y + 16]);
      label(t('tag.low', { alt: Math.round(el.rp - C.R_EARTH) }), lo.x, lo.y + 16, danger ? DEEP_RED : WARM, danger ? PAPER : INK, [lo.y - 16]);
    }
    // Ghost: the orbit a hovered burn would make, and where the target will be at closest approach.
    ghostRa = 0;
    const hovered = hoverId && K.api.legalActions().find((a) => a.id === hoverId && a.id.startsWith('burn-'));
    let meet = null;
    if (hovered && status === 'playing') {
      const [, dir, size] = hovered.id.split('-');
      const p = M.burned(S.tug, dir, Number(size) / 1000), gel = M.elements(p);
      ghostRa = gel.eps < 0 ? gel.ra : 0;
      stroke(orbitPath(gel), HOT, 3, [9, 7], 0.95);
      meet = M.predictMin(S, p, S.t, 48);
    } else if (status === 'playing' && el.eps < 0 && (Math.abs(el.ra - tg.r) < C.CAP * 1.5 || Math.abs(el.rp - tg.r) < C.CAP * 1.5)) {
      meet = M.predictMin(S, S.tug, S.t, 48);
    }
    if (meet && meet.d < 1e8) {
      const ts = M.stationAt(tg, meet.t), sp = proj(ts.x, ts.y);
      const pt = M.propagate(hovered ? M.burned(S.tug, hovered.id.split('-')[1], Number(hovered.id.split('-')[2]) / 1000) : S.tug, meet.t - S.t);
      const tp = proj(pt.x, pt.y);
      g.save(); g.setLineDash([3, 4]); g.strokeStyle = meet.d <= C.CAP ? COOL : HOT; g.lineWidth = 2;
      g.beginPath(); g.moveTo(sp.x, sp.y); g.lineTo(tp.x, tp.y); g.stroke(); g.restore();
      sprite(IMG[`st-${tg.id}`], sp.x, sp.y, Math.max(26, H * 0.045), false, 0, 0.45);
      g.fillStyle = HOT; g.beginPath(); g.arc(tp.x, tp.y, 4, 0, TAU); g.fill();
      label(meet.d <= C.CAP ? t('ghost.meet') : t('ghost.gap', { d: Math.round(meet.d) }), sp.x, sp.y - Math.max(26, H * 0.045) * 0.75,
        meet.d <= C.CAP ? MEET : WARM, INK, [sp.y + Math.max(26, H * 0.045) * 0.75]);
    }
    // Stations.
    const sz = Math.max(34, Math.min(90, Math.min(W, H) * 0.085));
    for (const st of S.st) {
      if (S.mode === 'task' && !S.legs.some((l) => l.to === st.id || l.from === st.id)) continue;
      const p = M.stationAt(st, S.t), s = proj(p.x, p.y);
      const isT = st.id === tg.id;
      if (isT && status === 'playing') {
        g.save(); g.strokeStyle = WARM; g.lineWidth = 2; g.setLineDash([5, 5]); g.lineDashOffset = -amb / 40;
        g.beginPath(); g.ellipse(s.x, s.y, C.CAP * view.k + 6, C.CAP * view.k * view.tilt + 6, 0, 0, TAU); g.stroke(); g.restore();
      }
      const L = S.legs[S.leg];
      const role = isT ? 1.1 : st.id === L.from ? 0.8 : 0.55;
      sprite(IMG[`st-${st.id}`], s.x, s.y, sz * role, false, 0, isT ? 1 : 0.7);
      if (isT && status === 'playing') label(t(`st.${st.id}`), s.x, s.y + sz * 0.7, WARM, INK, [s.y - sz * 0.7]);
    }
    // Trail and tug.
    const tp = proj(S.tug.x, S.tug.y);
    if (REDUCED) trail.length = 0; else trail.push({ ...tp, t: tNow });
    while (trail.length && tNow - trail[0].t > 2500) trail.shift();
    for (const d of trail) { g.globalAlpha = 0.5 * (1 - (tNow - d.t) / 2500); g.fillStyle = WARM; g.fillRect(d.x - 1.5, d.y - 1.5, 3, 3); }
    g.globalAlpha = 1;
    const vel = proj(S.tug.x + S.tug.vx * 60, S.tug.y + S.tug.vy * 60);
    const flip = vel.x < tp.x;
    const ang = Math.max(-0.5, Math.min(0.5, Math.atan2(vel.y - tp.y, Math.abs(vel.x - tp.x) + 1e-6))) * (flip ? -1 : 1);
    if (lastBurn && !REDUCED && tNow - lastBurn.t < 600) {
      const back = lastBurn.dir === 'pro' ? -1 : 1, f = 1 - (tNow - lastBurn.t) / 600;
      const dx = (vel.x - tp.x), dy = (vel.y - tp.y), n = Math.hypot(dx, dy) || 1;
      g.fillStyle = HOT; g.globalAlpha = f;
      g.beginPath(); g.arc(tp.x + (back * dx / n) * 22, tp.y + (back * dy / n) * 22, 10 * f + 4, 0, TAU); g.fill();
      g.fillStyle = WARM; g.beginPath(); g.arc(tp.x + (back * dx / n) * 16, tp.y + (back * dy / n) * 16, 6 * f + 2, 0, TAU); g.fill();
      g.globalAlpha = 1;
    }
    if (status !== 'lost' || K.S.cause !== 'alt') sprite(IMG.tug, tp.x, tp.y + Math.sin(amb / 300) * 1.5, Math.max(36, Math.min(W, H) * 0.08), flip, ang);
    return { tug: tp };
  }
  function drawPort(p, fill) {
    g.save();
    g.beginPath(); g.arc(p.x, p.y, p.r + 6, 0, TAU); g.fillStyle = INK; g.fill();
    g.beginPath(); g.arc(p.x, p.y, p.r + 3, 0, TAU); g.fillStyle = WARM; g.fill();
    g.beginPath(); g.arc(p.x, p.y, p.r, 0, TAU); g.fillStyle = fill; g.fill();
    g.clip();
  }
  function drawCrew(tNow) {
    const S = K.S;
    for (const a of Object.values(actors)) {
      if (a.until < tNow && K.api.status() === 'playing') { if (a.state !== 'idle') { a.state = 'idle'; a.rev += 1; } a.until = Infinity; }
    }
    // Cockpit: Pip at the stick, Comet on the console.
    const c = ports.cockpit;
    drawPort(c, PORTHOLE);
    g.fillStyle = alpha(PAPER, 0.12); g.fillRect(c.x - c.r, c.y + c.r * 0.45, c.r * 2, c.r);
    const pa = actors.pip, ca = actors.comet;
    // Idle crew breathe (a slow 1.5 px rise and fall) so the cabin is alive between orders.
    const breathe = (off) => Math.sin(amb / 650 + off) * 1.5;
    const ph = c.r * 1.45, hop = pa.state === 'react' ? -Math.abs(Math.sin(amb / 80)) * 6 : pa.state === 'celebrate' ? -Math.abs(Math.sin(amb / 120)) * 10 : breathe(0);
    const shakeP = pa.state === 'fail' ? Math.sin(amb / 30) * 3 : 0;
    sprite(IMG[spriteFor.pip[pa.state]], c.x - c.r * 0.22 + shakeP, c.y + c.r * 0.28 + hop, ph);
    const chh = c.r * 0.8, sway = ca.state === 'walk' ? Math.sin(amb / 90) * 4 : 0;
    sprite(IMG[spriteFor.comet[ca.state]], c.x + c.r * 0.55 + sway, c.y + c.r * 0.55, chh);
    g.restore();
    pa.hx = c.x - c.r * 0.22; pa.hy = c.y + c.r * 0.28 - ph / 2; pa.h = ph;
    ca.hx = c.x + c.r * 0.55; ca.hy = c.y + c.r * 0.55 - chh / 2; ca.h = chh;
    // Radio portholes: the dispatcher you left and the one you are flying to.
    for (const which of ['from', 'to']) {
      const p = ports[which], a = actors[which];
      const L = S.legs[S.leg], id = which === 'from' ? L.from : L.to;
      drawPort(p, ST_COLOR[id] === PAPER ? PAPER_SHADE : ST_COLOR[id]);
      const h = p.r * 1.5, bob = a.state !== 'idle' ? Math.sin(amb / 100) * 2 : breathe(which === 'from' ? 2 : 4);
      sprite(dispatcherSprite(which, a), p.x, p.y + p.r * 0.32 + bob, h);
      g.restore();
      a.hx = p.x; a.hy = p.y + p.r * 0.32 - h / 2; a.h = h;
      // The station tag sits under the porthole, or over it when the coach strip covers that spot.
      if (which === 'to') label(t(`st.${id}`), p.x, p.y + p.r + 2, WARM, INK, [p.y - p.r - 2]);
    }
  }
  function drawEnding(tNow) {
    const st = K.api.status();
    if (st === 'playing') return;
    if (st === 'won') {
      // Sunburst: warm rays from the planet, paper stars.
      g.save(); g.translate(view.cx, view.cy);
      for (let i = 0; i < 16; i++) {
        g.fillStyle = i % 2 ? alpha(WARM, 0.55) : alpha(HOT, 0.35);
        g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, Math.max(W, H), (i / 16) * TAU, ((i + 0.5) / 16) * TAU); g.fill();
      }
      g.restore();
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU + amb / 1500, r = Math.min(W, H) * 0.34;
        g.fillStyle = PAPER; g.save(); g.translate(view.cx + Math.cos(a) * r, view.cy + Math.sin(a) * r * 0.7); g.rotate(a);
        g.fillRect(-7, -7, 14, 14); g.restore();
      }
    } else {
      g.fillStyle = alpha(INK, 0.72); g.fillRect(0, 0, W, H);
      g.save(); g.globalAlpha = 0.5; g.fillStyle = DEEP_RED; g.translate((amb / 400) % (W / 8), 0);
      for (let i = -5; i < 14; i++) { g.beginPath(); g.moveTo(i * W / 8, 0); g.lineTo(i * W / 8 + W / 16, 0); g.lineTo(i * W / 8 + W / 16 - H, H); g.lineTo(i * W / 8 - H, H); g.fill(); }
      g.restore();
    }
  }
  let painted = false;
  function frame() {
    const tNow = now();
    amb = REDUCED ? 0 : tNow;
    if (REDUCED) { shake = 0; flash = 0; fx.length = 0; }
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    camera(K.S, false);
    labelRects.length = 0;
    let sx = 0, sy = 0;
    const jolted = tNow - shakeAt;
    if (shake > 0 && jolted < SHAKE_MS) {
      const amp = shake * (1 - jolted / SHAKE_MS);
      sx = (Math.random() - 0.5) * amp; sy = (Math.random() - 0.5) * amp;
    } else shake = 0;
    drawBackdrop();
    g.save(); g.translate(sx, sy);
    drawScene(tNow);
    flushLabels();
    for (let i = fx.length - 1; i >= 0; i--) {
      const p = fx[i]; p.x += p.vx; p.y += p.vy; p.life -= 0.03;
      if (p.life <= 0) { fx.splice(i, 1); continue; }
      g.globalAlpha = p.life; g.fillStyle = p.color; g.beginPath(); g.arc(p.x, p.y, p.r, 0, TAU); g.fill();
    }
    g.globalAlpha = 1;
    drawEnding(tNow);
    g.restore();
    drawCrew(tNow);
    flushLabels();
    const lit = flash * (1 - (tNow - flashAt) / FLASH_MS);
    if (lit > 0) { g.fillStyle = alpha(PAPER, lit); g.fillRect(0, 0, W, H); } else flash = 0;
    grainPattern ??= g.createPattern(grain, 'repeat');
    g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.35; g.fillStyle = grainPattern; g.fillRect(0, 0, W, H); g.restore();
    renderBubbles();
    // Pulses are driven from the frame clock (not CSS keyframes) so they freeze under reduced motion.
    // Five ring steps over a 0.9 s breath (0.5–4.5 px); none under reduced motion, where it holds at 4 px.
    const beat = String(Math.min(4, Math.floor((2 + 2 * Math.sin((tNow / 900) * TAU)) + 0.5)));
    for (const b of buttons.values()) {
      if (b.classList.contains('cue') && !REDUCED) b.dataset.beat = beat; else delete b.dataset.beat;
    }
    const blink = !REDUCED && Math.floor(tNow / 250) % 2 === 1;
    for (const m of document.querySelectorAll('.meter')) m.classList.toggle('blink', blink && m.dataset.gaLevel === 'danger');
    painted = true;
    requestAnimationFrame(frame);
  }

  // ---------- console (actions) ----------
  const BURNS = C.BURNS;
  const ICON = {
    pro: '<svg class="ico" data-icon="speed-up" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2 18 16H2z"/></svg>',
    retro: '<svg class="ico" data-icon="slow-down" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 18 2 4h16z"/></svg>',
    coast: '<svg class="ico" data-icon="coast" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 10a7 7 0 1 1 7 7" fill="none" stroke="currentColor" stroke-width="3"/><path d="M6 17H11v-5z"/></svg>',
    warp: '<svg class="ico" data-icon="warp" viewBox="0 0 20 20" aria-hidden="true"><path d="M2 3l8 7-8 7zM10 3l8 7-8 7z"/></svg>',
    dock: '<svg class="ico" data-icon="dock" viewBox="0 0 20 20" aria-hidden="true"><path d="M2 8h6V4l6 6-6 6v-4H2z"/><rect x="15" y="3" width="3" height="14"/></svg>',
  };
  const buttons = new Map();
  function makeButton(id, host, html) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = `act ${id.split('-').slice(0, 2).join(' ')}`;
    b.setAttribute('data-ga-action', id);
    b.innerHTML = html;
    host.append(b);
    buttons.set(id, b);
  }
  for (const dir of ['pro', 'retro']) {
    for (const v of BURNS) {
      makeButton(`burn-${dir}-${v}`, $(`r-${dir}`),
        `${ICON[dir]}<b class="num">${v}</b><span class="pv" data-ga-preview></span><span class="lim"></span>`);
    }
  }
  makeButton('coast', $('r-time'), `${ICON.coast}<b class="num" data-k="btn.coast"></b><span class="pv" data-ga-preview></span>`);
  makeButton('warp', $('r-time'), `${ICON.warp}<b class="num" data-k="btn.warp"></b><span class="pv sub" data-k="btn.warp.sub"></span>`);
  makeButton('dock', $('r-time'), `${ICON.dock}<b class="num" data-k="btn.dock"></b><span class="pv" data-ga-preview></span>`);

  // Previews come from running the rules on a copy of the state: what you see is what happens.
  function simulate(act) {
    const sim = JSON.parse(JSON.stringify(K.S));
    RU.apply(sim, act);
    sim.turn += 1;
    return sim;
  }
  const sign = (d) => (d > 0 ? `+${d}` : d < 0 ? `−${-d}` : '0');
  function claim(key, d, fmt) {
    return `<span data-ga-delta="${key}" data-ga-value="${d}">${t(fmt, { d: sign(d) })}</span>`;
  }
  function affordable(S, dv, fuel) {
    let f = fuel, n = 0;
    const m0 = C.DRY + S.cargo;
    while (n < 99) {
      const cost = (m0 + f) * (1 - Math.exp(-dv / 1000 / C.VE));
      if (cost > f) break;
      f -= cost; n++;
    }
    return n;
  }
  function updateConsole() {
    const S = K.S, legal = new Map(K.api.legalActions().map((a) => [a.id, a])), playing = K.api.status() === 'playing';
    const L = S.legs[S.leg];
    $('g-retro').hidden = L.lock === 'pro';
    for (const [id, b] of buttons) {
      const act = legal.get(id);
      b.disabled = !act;
      b.classList.toggle('idle', !!act?.idle);
      for (const k of b.querySelectorAll('[data-k]')) k.textContent = t(k.dataset.k);
      if (id === 'warp') b.hidden = L.lock === 'pro';
      const pv = b.querySelector('[data-ga-preview]');
      if (!pv) continue;
      if (!act || !playing) {
        pv.innerHTML = id === 'coast' ? t('btn.coast.sub') : id === 'dock' ? '' : '';
        const lim = b.querySelector('.lim'); if (lim) { lim.textContent = ''; lim.removeAttribute('data-ga-limit'); }
        continue;
      }
      const sim = simulate(act);
      const parts = [];
      const dFuel = Math.round(sim.fuel - S.fuel), dAlt = sim.alt - S.alt, dDone = sim.done - S.done;
      if (dFuel) parts.push(claim('fuel', dFuel, 'prev.fuel'));
      if (Math.abs(dAlt) >= 100) parts.push(claim('alt', dAlt, 'prev.alt'));
      if (dDone) parts.push(claim('done', dDone, 'prev.done'));
      if (id === 'coast') parts.unshift(`<span>${t('btn.coast.sub')}</span>`);
      pv.innerHTML = parts.join(' ');
      const lim = b.querySelector('.lim');
      if (lim) {
        const dv = Number(id.split('-')[2]);
        const n = affordable(S, dv, S.fuel), max = Math.max(n, affordable(S, dv, S.fuel0));
        lim.setAttribute('data-ga-limit', `${n}/${max}`);
        lim.textContent = t('prev.left', { n });
      }
    }
  }

  // ---------- HUD ----------
  function setMeter(id, value, level, warn) {
    const m = $(id);
    m.querySelector('.v').textContent = value;
    m.dataset.gaLevel = level;
    const w = m.querySelector('.warn');
    if (w) { w.textContent = warn || ''; w.hidden = !warn; }
  }
  function updateHud() {
    const S = K.S, L = S.legs[S.leg], el = M.elements(S.tug);
    $('legno').textContent = t('goal.leg', { n: Math.min(S.leg + 1, S.legs.length), total: S.legs.length });
    $('goal').textContent = t('goal', { cargo: S.cargo, to: t(`st.${L.to}`) });
    $('l-fuel').textContent = t('meter.fuel');
    $('l-alt').textContent = t('meter.alt');
    $('l-due').textContent = t('meter.due');
    const fuel = $('m-fuel');
    fuel.dataset.gaMax = String(Math.max(1, Math.round(S.fuel0)));
    fuel.querySelector('.bar i').style.width = `${Math.max(0, Math.min(100, (100 * S.fuel) / Math.max(1, S.fuel0)))}%`;
    setMeter('m-fuel', t('meter.fuel.value', { fuel: Math.round(S.fuel) }), S.fuel < 0.15 * S.fuel0 ? 'caution' : 'ok');
    const low = el.eps < 0 ? Math.round(el.rp - C.R_EARTH) : 0;
    const altLevel = el.rp < C.R_ATM ? 'danger' : el.rp < C.R_ATM + 250 ? 'caution' : 'ok';
    setMeter('m-alt', t('meter.alt.value', { alt: S.alt, low }), altLevel,
      altLevel === 'danger' ? t('meter.alt.warn') : altLevel === 'caution' ? t('meter.alt.caution') : '');
    const due = $('m-due');
    due.dataset.gaMax = String(S.legs.length);
    const target = S.done + 1;
    if (S.dl) {
      Object.assign(due.dataset, { gaDeadline: 'min', gaDue: String(S.due), gaTarget: String(target) });
      const left = S.due - S.min;
      const level = left <= 10 ? 'danger' : left <= 30 ? 'caution' : 'ok';
      setMeter('m-due', t('meter.due.value', { target, due: S.due, done: S.done, legs: S.legs.length }), level,
        level !== 'ok' ? t('meter.due.warn', { left }) : '');
    } else {
      for (const k of ['gaDeadline', 'gaDue', 'gaTarget']) delete due.dataset[k];
      setMeter('m-due', t('meter.due.none', { target, done: S.done, legs: S.legs.length }), 'ok');
    }
    $('clock').textContent = t('clock', { min: S.min });
  }

  // ---------- coach ----------
  function coach() {
    const S = K.S, L = S.legs[S.leg], el = M.elements(S.tug), legal = new Set(K.api.legalActions().map((a) => a.id));
    const status = K.api.status();
    let confirm = null, prompt = null;
    if (status === 'playing') {
      const tg = M.target(S), bp = M.burnPoint(S);
      if (legal.has('dock')) prompt = ['dock', t('coach.dock')];
      else if (S.leg === 0 && S.mode === 'campaign') {
        const used = S.dvUsed;
        if (used === 0) prompt = ['burn-pro-200', t('coach.first')];
        else if (used === 200 && bp === 'peri') {
          confirm = ['burn-pro-200', t('coach.first.ok', { ra: Math.round(el.ra - C.R_EARTH) })];
          prompt = ['burn-pro-50', t('coach.second')];
        } else if (used === 250 && bp === 'peri') {
          confirm = ['burn-pro-50', t('coach.second.ok')];
          prompt = ['coast', t('coach.coast')];
        } else if (bp === 'apo' && Math.abs(el.rp - tg.r) > C.CAP) prompt = ['burn-pro-200', t('coach.top')];
        else if (!bp) prompt = ['coast', t('coach.coast')];
      } else if (el.e < 0.004 && Math.abs(tg.r - el.r) > C.CAP) {
        const wait = Math.round(M.windowWait(S, { r: el.r, a0: Math.atan2(S.tug.y, S.tug.x) - Math.sqrt(C.MU / el.r ** 3) * S.t }, tg) / 60);
        if (wait >= 1) prompt = [legal.has('warp') && wait > 10 ? 'warp' : 'coast', t('coach.wait', { m: wait })];
        else prompt = [tg.r > el.r ? 'burn-pro-200' : 'burn-retro-200', t('coach.go', { to: t(`st.${tg.id}`) })];
      } else if (el.e < 0.004 && Math.abs(tg.r - el.r) <= C.CAP && S.fuel === S.fuel0) prompt = ['burn-retro-200', t('coach.catch')];
      else if (!bp) prompt = [legal.has('warp') ? 'warp' : 'coast', t('coach.ride')];
    }
    const cEl = $('confirm'), pEl = $('prompt'), box = $('coach');
    if (confirm) { cEl.setAttribute('data-ga-confirmed', confirm[0]); cEl.textContent = confirm[1]; cEl.hidden = false; }
    else { cEl.removeAttribute('data-ga-confirmed'); cEl.textContent = ''; cEl.hidden = true; }
    const target = prompt && buttons.get(prompt[0]);
    if (prompt && target && !target.disabled && !target.hidden) {
      pEl.setAttribute('data-ga-prompt', prompt[0]); pEl.textContent = prompt[1]; pEl.hidden = false;
      box.hidden = false;
      for (const b of buttons.values()) b.classList.toggle('cue', b === target);
      const r = target.getBoundingClientRect();
      box.style.width = `${Math.min(W - 16, phone ? 300 : 360)}px`;
      box.style.left = '8px';
      shrinkWrap(box, false);
      const bw = box.offsetWidth, bx = Math.max(8, Math.min(W - bw - 8, r.left + r.width / 2 - bw / 2));
      box.style.left = `${bx}px`;
      box.style.bottom = `${H - $('console').getBoundingClientRect().top + 10}px`;   // above the whole console: covers no button; canvas labels move clear of it
      box.style.setProperty('--tail', `${Math.round(r.left + r.width / 2 - bx)}px`);
    } else {
      pEl.removeAttribute('data-ga-prompt'); pEl.textContent = ''; pEl.hidden = true;
      for (const b of buttons.values()) b.classList.remove('cue');
      box.hidden = !confirm;
      if (confirm) {
        box.style.width = `${Math.min(W - 16, 360)}px`; shrinkWrap(box, false);
        box.style.bottom = `${H - $('console').getBoundingClientRect().top + 10}px`; box.style.left = `${Math.max(8, W / 2 - 180)}px`;
      }
    }
  }

  // ---------- result ----------
  function updateResult() {
    const S = K.S, st = K.api.status(), res = $('result'), cause = $('cause');
    if (st === 'playing') { res.hidden = true; cause.hidden = true; cause.removeAttribute('data-ga-cause'); return; }
    if (st === 'lost') {
      const key = S.cause === 'reentry' ? 'alt' : S.cause === 'late' ? 'done' : 'shift';
      cause.setAttribute('data-ga-cause', key);
      cause.textContent = t(`cause.${key}`, { to: t(`st.${S.legs[S.leg].to}`) });
      cause.hidden = false;
      $('r-lesson').textContent = t(key === 'alt' ? 'end.lesson.alt' : 'end.lesson.done');
    } else {
      cause.hidden = true; cause.removeAttribute('data-ga-cause');
      $('r-lesson').textContent = t('end.lesson.won');
    }
    $('r-title').textContent = t(st === 'won' ? 'end.won' : 'end.lost');
    $('r-stats').textContent = t('end.stats', { done: S.done, legs: S.legs.length, saved: Math.round(S.saved), dv: S.dvUsed, min: S.min });
    res.classList.toggle('won', st === 'won');
    const show = () => {
      if (K.api.status() === 'playing') return;
      res.hidden = false;
      const card = res.querySelector('.card');
      card.style.width = '';
      shrinkWrap(card, true);
    };
    if (FAST) show(); else setTimeout(show, 1400);
  }

  function layoutDom() {
    const S = K.S;
    if (!S) return;
    $('plate').hidden = !(S.turn === 0 || K.api.status() !== 'playing');
    updateHud();
    updateConsole();
    coach();
    updateResult();
  }

  // ---------- events → crew, speech, juice ----------
  function legStart(S) {
    const L = S.legs[S.leg];
    const to = t(`st.${L.to}`), ex = `leg${S.leg}-${S.turn}`;
    actors.from.rev += 1; actors.to.rev += 1;
    say('from', t('say.exchange.a', { pilot: t('pilot'), cargo: S.cargo, to }), { kind: 'exchange', to: 'to', exchange: ex, ms: 1900 });
    say('to', t('say.exchange.b', { to }), { kind: 'exchange', to: 'from', exchange: ex, delay: 1900, ms: 2600 });
    const extra = { catchup: 'catch', descent: 'window', heavy: 'heavy' }[L.id];
    if (extra && S.mode === 'campaign') {
      const ex2 = `${ex}-tip`;
      const tg = M.target(S), me = Math.atan2(S.tug.y, S.tug.x);
      const ahead = Math.round((((M.stationAt(tg, S.t).ang - me) % TAU + TAU) % TAU) * 180 / Math.PI);
      const lead = Math.round(((M.leadNeeded(M.stationOf(S, L.from).r, tg.r) % TAU + TAU) % TAU) * 180 / Math.PI);
      say('to', t(`say.${extra}.a`, { ahead, lead }), { kind: 'exchange', to: 'from', exchange: ex2, delay: 4600, ms: 3000 });
      say('from', t(`say.${extra}.b`), { kind: 'exchange', to: 'to', exchange: ex2, delay: 7600, ms: 2600 });
    }
  }
  let wasOpen = false;
  K.on((ev, act) => {
    const S = K.S;
    if (ev === 'reset' || ev === 'restore') {
      for (const l of lines) l.el?.remove();
      lines.length = 0; trail.length = 0; fx.length = 0;
      for (const a of Object.values(actors)) { a.state = 'idle'; a.until = Infinity; a.rev += 1; }
      if (ev === 'reset') legStart(S);
      camera(S, true);
      layoutDom();
      return;
    }
    const id = act.id;
    const tp = proj(S.tug.x, S.tug.y);
    if (REDUCED) for (const a of Object.values(actors)) if (a.state !== 'idle') { a.state = 'idle'; a.rev += 1; }
    for (const e of S.ev) {
      if (e.kind === 'burn') {
        lastBurn = { dir: e.dir, t: now() };
        jolt(e.dv >= 200 ? 7 : e.dv >= 50 ? 4 : 2);
        burst(tp.x, tp.y, e.dir === 'pro' ? HOT : COOL, e.dv / 10 + 6, 2 + e.dv / 80);
        beep(e.dir === 'pro' ? 160 : 120, 220 + e.dv, 'sawtooth', 0.05, e.dir === 'pro' ? 220 : -60);
        pose(actors.pip, 'work', id);
        pose(actors.comet, 'react', id);
        if (e.rp < C.R_ATM) { say('pip', t('bark.low')); pose(actors.comet, 'fail', id, 900); }
        else say(e.dv >= 200 ? 'pip' : 'comet', e.dv >= 200 ? t(e.dir === 'pro' ? 'bark.burn.pro' : 'bark.burn.retro') : t('bark.cat.alert'));
      } else if (e.kind === 'dock') {
        jolt(5, 0.5); burst(tp.x, tp.y, WARM, 40, 4);
        beep(523, 160); setTimeout(() => beep(659, 160), 120); setTimeout(() => beep(784, 260), 240);
        pose(actors.pip, 'celebrate', id, 1200); pose(actors.comet, 'celebrate', id, 1200);
        say('pip', t('bark.dock'));
        if (e.leg + 1 < S.legs.length) legStart(S);
      } else if (e.kind === 'lost') {
        jolt(14, 0.3); burst(tp.x, tp.y, HOT, 50, 5);
        beep(90, 700, 'sawtooth', 0.08, -60);
        pose(actors.pip, 'fail', id, 0); pose(actors.comet, 'fail', id, 0);
      } else if (e.kind === 'won') {
        pose(actors.pip, 'celebrate', id, 0); pose(actors.comet, 'celebrate', id, 0);
        pose(actors.to, 'celebrate', id, 0); pose(actors.from, 'celebrate', id, 0);
      }
    }
    if (!S.ev.some((e) => e.kind !== 'leg')) {
      // Coasting: Pip works the time lever, Comet prowls.
      pose(actors.pip, 'work', id, 500);
      pose(actors.comet, 'walk', id, 500);
      if (id === 'warp') beep(300, 120, 'sine', 0.03, 200); else beep(420, 50, 'sine', 0.02);
      const el = M.elements(S.tug), tg = M.target(S);
      const open = el.e < 0.004 && Math.abs(tg.r - el.r) > C.CAP && M.windowWait(S, { r: el.r, a0: Math.atan2(S.tug.y, S.tug.x) - Math.sqrt(C.MU / el.r ** 3) * S.t }, tg) < C.TICK;
      if (open && !wasOpen) { say('comet', t('bark.window')); pose(actors.to, 'react', id, 900); }
      wasOpen = open;
      if (S.dl && S.due - S.min <= 10) say('pip', t('bark.late'));
    }
    layoutDom();
  });

  // ---------- input ----------
  let holdTimer = null;
  const stopHold = () => { clearTimeout(holdTimer); holdTimer = null; };
  // Holding Coast or Warp repeats it, and stops at the next decision: a burn point, docking reach or an ending.
  function decisionReached(before) {
    const S = K.S;
    if (K.api.status() !== 'playing') return true;
    if (K.api.legalActions().some((a) => a.id === 'dock')) return true;
    const bp = M.burnPoint(S);
    if (bp && bp !== 'round' && bp !== before) return true;
    const el = M.elements(S.tug), tg = M.target(S);
    if (el.e < 0.004 && Math.abs(tg.r - el.r) > C.CAP &&
      M.windowWait(S, { r: el.r, a0: Math.atan2(S.tug.y, S.tug.x) - Math.sqrt(C.MU / el.r ** 3) * S.t }, tg) < C.TICK * 2) return true;
    return false;
  }
  function press(id, hold) {
    stopHold();
    if (!K.api.step(id)) return;
    if (!hold || (id !== 'coast' && id !== 'warp')) return;
    const tick = () => {
      const before = M.burnPoint(K.S);
      if (!K.api.step(id) || decisionReached(before)) { stopHold(); return; }
      holdTimer = setTimeout(tick, id === 'warp' ? 140 : 70);
    };
    holdTimer = setTimeout(tick, 380);
  }
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-ga-action]');
    if (!b || b.disabled) return;
    e.preventDefault();
    press(b.dataset.gaAction, true);
  });
  for (const ev of ['pointerup', 'pointercancel', 'blur']) addEventListener(ev, stopHold);
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ga-action]');
    if (b && !b.disabled && e.detail === 0) press(b.dataset.gaAction, false);   // keyboard activation
  });
  document.addEventListener('pointerover', (e) => { const b = e.target.closest?.('[data-ga-action]'); hoverId = b ? b.dataset.gaAction : null; });
  document.addEventListener('focusin', (e) => { const b = e.target.closest?.('[data-ga-action]'); if (b) hoverId = b.dataset.gaAction; });
  addEventListener('keydown', (e) => {
    if (e.repeat && e.key !== ' ') return;
    const map = { ' ': 'coast', w: 'warp', d: 'dock', 1: 'burn-pro-200', 2: 'burn-pro-50', 3: 'burn-pro-10', 4: 'burn-retro-200', 5: 'burn-retro-50', 6: 'burn-retro-10' };
    const id = map[e.key];
    if (id && K.api.legalActions().some((a) => a.id === id)) { e.preventDefault(); press(id, false); }
  });
  $('replay').addEventListener('click', () => { K.api.reset((K.S.seed % 100000) + 1); });
  $('lang').textContent = t('lang');
  $('lang').setAttribute('aria-label', t('lang.label'));
  $('lang').addEventListener('click', () => {
    try { sessionStorage.setItem('orbit.switch', JSON.stringify(K.api.snapshot())); } catch { /* storage off: the switch starts a new run */ }
    const q = new URLSearchParams(location.search);
    q.set('lang', { en: 'zh-CN', 'zh-CN': 'vi', vi: 'en' }[LANG]);
    q.set('seed', String(K.S.seed));
    location.search = q.toString();
  });
  $('replay').textContent = t('end.replay');
  $('t-title').textContent = t('title');
  $('t-sub').textContent = t('subtitle');
  $('gl-pro').textContent = `${t('group.pro')} · ${t('unit.ms')}`;
  $('gl-retro').textContent = `${t('group.retro')} · ${t('unit.ms')}`;

  window.__GA_LIFE__ = () => {
    if (!painted) return null;
    const o = proj(0, 0), x = proj(1000, 0), y = proj(0, 1000);
    return {
      actors: Object.values(actors).map((a) => ({ id: a.id, role: a.role, x: a.hx, y: a.hy, height: a.h, state: a.state, revision: a.rev, action: a.action })),
      depth: { mode: 'orthographic', origin: o, across: x, away: y, raised: { x: o.x, y: o.y - 1000 * view.k } },
    };
  };

  addEventListener('resize', () => { resize(); camera(K.S, true); });
  K.api.reset(Number(params.get('seed')) || 1);
  try {
    const resume = sessionStorage.getItem('orbit.switch');
    if (resume) { sessionStorage.removeItem('orbit.switch'); K.api.restore(JSON.parse(resume)); }
  } catch { /* storage blocked */ }
  window.__GA__ = K.api;
  resize();
  camera(K.S, true);
  layoutDom();
  requestAnimationFrame(frame);
})();
