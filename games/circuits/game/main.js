// View for Light the Town. The world is drawn from state every frame; the rules never wait for it.
// Actions are buttons placed on things in the world (sockets on each street, fuses in the cabinet)
// and they call the same step() the agents use.
(async function () {
  const I = await window.GAI18n;
  const t = I.t;
  const R = window.GAME_RULES;
  const C = R.calc;
  const K = window.GAKernel(R);
  const params = new URLSearchParams(location.search);
  const FAST = params.has('fast');
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const S = () => K.S;
  const SND = window.GASound;

  const canvas = document.getElementById('stage');
  let g = canvas.getContext('2d');
  const hotspots = document.getElementById('hotspots');
  const bubbles = document.getElementById('bubbles');
  const hudActions = document.getElementById('hud-actions');
  const coach = document.getElementById('coach');
  const ceremony = document.getElementById('ceremony');
  const result = document.getElementById('result');
  const css = getComputedStyle(document.documentElement);
  const role = (name) => css.getPropertyValue(`--ga-${name}`).trim();
  const P = {};
  for (const r of ['sky', 'surface', 'ink', 'accent', 'on-accent', 'danger', 'success', 'mid', 'night', 'ground']) P[r] = role(r);
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const A = (name, a) => { const [r, gg, b] = rgb(P[name]); return `rgba(${r},${gg},${b},${a})`; };
  const LINE_ROLE = { a: 'accent', b: 'mid', c: 'success' };
  const WHO = { house: 'grandma', noodle: 'chef', karaoke: 'singer', arcade: 'gamer', bakery: 'baker', laundry: 'washer', teahouse: 'tealady' };

  // ---- Images (generated art, see assets/manifest.json) ----------------------------------
  const IMG = {};
  const imgList = ['bg-wide.jpg', 'bg-tall.jpg', ...Object.keys(WHO).map((k) => `b-${k}.webp`),
    ...['player', ...Object.values(WHO)].flatMap((w) => ['happy', 'wait', 'angry'].map((m) => `c-${w}-${m}.webp`))];
  for (const f of imgList) {
    const im = new Image();
    im.src = `assets/gen/${f}`;
    IMG[f.replace(/\.(webp|jpg)$/, '')] = im;
  }
  // Time-driven shimmer; still under prefers-reduced-motion.
  const wave = (now, period, phase = 0) => (REDUCED ? 0 : Math.sin(now / period + phase));
  const ready = (im) => im && im.complete && im.naturalWidth > 0;
  // Filters are slow per frame on software canvases: bake each image x filter once.
  const baked = new Map();
  function tinted(im, filter) {
    if (!filter || filter === 'none') return im;
    const key = `${im.src}|${filter}`;
    if (!baked.has(key)) {
      const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
      const x = c.getContext('2d'); x.filter = filter; x.drawImage(im, 0, 0);
      baked.set(key, c);
    }
    return baked.get(key);
  }

  // ---- Camera and world geometry -----------------------------------------------------------
  const cam = { s: 1, ox: 0, oy: 0, W: 0, H: 0, shake: 0, flash: 0, flashRole: 'ink' };
  let G = null;
  function geometry(portrait) {
    if (!portrait) {
      return { portrait, w: 1600, h: 900, cab: { x: 24, y: 62, w: 200, h: 800 },
        rows: [228, 450, 672].map((y) => ({ wire: y, ground: y + 174 })), x0: 330, x1: 1585, slot: 192, bh: 166,
        player: { x: 118, y: 914, h: 196 }, wait: { x: 640, y: 198, h: 128 } };
    }
    return { portrait, w: 700, h: 1480, cab: { x: 14, y: 246, w: 672, h: 196 },
      rows: [640, 875, 1110].map((y) => ({ wire: y, ground: y + 148 })), x0: 66, x1: 690, slot: 156, bh: 128,
      player: { x: 64, y: 1478, h: 150 }, wait: { x: 92, y: 598, h: 112 } };
  }
  function resize() {
    cam.W = innerWidth; cam.H = innerHeight;
    // Preserve the screen density on phones. Bound the two drawing buffers
    // on large displays to the pixel count of a 4K frame each.
    const dpr = Math.min(window.devicePixelRatio || 1, Math.sqrt(3840 * 2160 / (cam.W * cam.H)));
    canvas.width = Math.round(cam.W * dpr); canvas.height = Math.round(cam.H * dpr);
    G = geometry(cam.W / cam.H < 0.85);
    cam.s = Math.min(cam.W / G.w, cam.H / G.h);
    cam.ox = (cam.W - G.w * cam.s) / 2;
    cam.oy = (cam.H - G.h * cam.s) / 2;
    if (!G.portrait) cam.oy = Math.max(cam.oy, Math.min(40, cam.H - G.h * cam.s));
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const toScreen = (x, y) => ({ x: cam.ox + x * cam.s, y: cam.oy + y * cam.s });

  // Where each line runs and where each element stands, from state.
  function lineIndex(id) { return { a: 0, b: 1, c: 2 }[id]; }
  function wireStart(li) {
    const row = G.rows[li];
    return G.portrait ? { x: G.x0 - 34, y: row.wire } : { x: G.cab.x + G.cab.w, y: row.wire };
  }
  function slotsFor(line) {
    const flat = [];
    line.branches.forEach((branch, bi) => branch.forEach((id, k) => flat.push({ id, bi, k })));
    const n = flat.length + 1;
    const slot = Math.min(G.slot, (G.x1 - G.x0) / Math.max(n, 1));
    return { flat, slot, at: (i) => G.x0 + slot * (i + 0.5) };
  }
  function places() {
    const out = {};
    for (const line of S().lines) {
      const li = lineIndex(line.id);
      const { flat, slot, at } = slotsFor(line);
      flat.forEach((f, i) => { out[f.id] = { x: at(i), ground: G.rows[li].ground, line: line.id, li, bi: f.bi, k: f.k, slot }; });
      out[`socket-${line.id}`] = { x: at(flat.length), ground: G.rows[li].ground, line: line.id, li, slot };
    }
    return out;
  }

  // ---- Tweens and effects ------------------------------------------------------------------
  const shown = new Map();
  const ease = (key, target, k = 0.16) => {
    const v = shown.has(key) ? shown.get(key) : target;
    const n = FAST || REDUCED ? target : v + (target - v) * k;
    shown.set(key, n); return n;
  };
  const born = new Map();   // element id -> time placed (pop-in)
  const fx = [];            // particles and flashes
  const barks = [];         // {at, text, bad, until}
  let hitstop = 0;
  let lastNow = 0;
  let playerMood = 'wait', playerMoodUntil = 0;
  const residentMood = new Map(); // id -> {mood, until}

  function spark(x, y, n, colorRole, speed = 260, life = 0.7) {
    if (FAST || REDUCED) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random());
      fx.push({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, life, age: 0, role: colorRole });
    }
  }
  function smoke(x, y, n) {
    if (FAST || REDUCED) return;
    for (let i = 0; i < n; i++) fx.push({ kind: 'smoke', x: x + (Math.random() - 0.5) * 30, y, vx: (Math.random() - 0.5) * 20, vy: -30 - Math.random() * 30, life: 2.2, age: Math.random() * 0.4 });
  }
  function flame(x, y, n) {
    if (FAST || REDUCED) return;
    for (let i = 0; i < n; i++) fx.push({ kind: 'flame', x: x + (Math.random() - 0.5) * 60, y, vx: (Math.random() - 0.5) * 30, vy: -60 - Math.random() * 80, life: 1 + Math.random(), age: 0 });
  }
  function ring(x, y, colorRole) {
    if (FAST || REDUCED) return;
    fx.push({ kind: 'ring', x, y, vx: 0, vy: 0, life: 0.5, age: 0, role: colorRole });
  }
  function bark(at, text, bad, ms = 2200) { barks.push({ at, text, bad, until: window.GAPlayTime() + (FAST ? 0 : ms) }); }

  // ---- Drawing -----------------------------------------------------------------------------
  function drawBackdrop(now, still) {
    const im = G.portrait ? IMG['bg-tall'] : IMG['bg-wide'];
    g.fillStyle = P.night; g.fillRect(0, 0, cam.W, cam.H);
    if (ready(im)) {
      // Cover the whole screen; the horizon sits just above the first street.
      const s = Math.max(cam.W / im.naturalWidth, cam.H / im.naturalHeight);
      const w = im.naturalWidth * s, h = im.naturalHeight * s;
      g.drawImage(im, (cam.W - w) / 2, Math.min(0, (cam.H - h) / 2), w, h);
      g.save(); g.globalCompositeOperation = 'lighter';
      const glow = g.createLinearGradient(0, cam.H * 0.15, 0, cam.H * 0.6);
      glow.addColorStop(0, A('mid', 0)); glow.addColorStop(0.6, A('mid', 0.10)); glow.addColorStop(1, A('success', 0.06));
      g.fillStyle = glow; g.fillRect(0, 0, cam.W, cam.H);
      g.restore();
    } else {
      const grd = g.createLinearGradient(0, 0, 0, cam.H);
      grd.addColorStop(0, P.night); grd.addColorStop(1, P.sky);
      g.fillStyle = grd; g.fillRect(0, 0, cam.W, cam.H);
    }
  }
  function drawStars(now) {
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 40; i++) {
      const x = ((i * 397) % 1000) / 1000 * cam.W, y = ((i * 211) % 1000) / 1000 * cam.H * 0.35;
      const a = 0.25 + 0.25 * wave(now, 700, i * 1.7);
      g.fillStyle = A('ink', a); g.fillRect(x, y, 2, 2);
    }
    g.restore();
  }

  // Deterministic scenery: dark houses up the slope behind each street, lamps and shrubs.
  const DECOR_KINDS = Object.keys(WHO);
  // The rest of town glows up the slope behind each street (already on the city supply),
  // behind a hedge so the plots on the street stay the player's to light.
  function decor(li, now) {
    const row = G.rows[li];
    const n = G.portrait ? 6 : 9;
    const base = row.ground - 70;
    for (let i = 0; i < n; i++) {
      const kind = DECOR_KINDS[(i * 3 + li * 5) % DECOR_KINDS.length];
      const im = IMG[`b-${kind}`];
      if (!ready(im)) continue;
      const h = G.bh * (0.34 + 0.05 * ((i + li) % 3));
      const w = h * im.naturalWidth / im.naturalHeight;
      const x = G.x0 - 60 + ((i + 0.5) / n) * (G.x1 - G.x0 + 80) + ((i * 37 + li * 53) % 36) - 18;
      g.save(); g.globalCompositeOperation = 'lighter';
      const halo = g.createRadialGradient(x, base - h * 0.45, 4, x, base - h * 0.45, h * 0.95);
      const warm = ['success', 'mid', 'success', 'accent'][(i + li) % 4];
      halo.addColorStop(0, A(warm, 0.22)); halo.addColorStop(1, A(warm, 0));
      g.fillStyle = halo; g.fillRect(x - h, base - h * 1.4, h * 2, h * 1.9);
      g.restore();
      g.save(); g.globalAlpha = 0.85;
      g.drawImage(tinted(im, 'brightness(0.62) saturate(0.85)'), x - w / 2, base - h, w, h);
      g.restore();
    }
    // hedge line with a soft neon rim
    g.fillStyle = P.night;
    const left = G.portrait ? 0 : G.cab.x + G.cab.w - 10;
    g.beginPath(); g.moveTo(left, base + 20);
    for (let x = left; x <= G.w + 400; x += 26) g.arc(x + 13, base + 8, 15, Math.PI, 0);
    g.lineTo(G.w + 400, base + 20); g.closePath(); g.fill();
    g.strokeStyle = A('ground', 0.9); g.lineWidth = 2;
    g.beginPath(); for (let x = left; x <= G.w + 400; x += 26) { g.moveTo(x, base + 8); g.arc(x + 13, base + 8, 15, Math.PI, 0); } g.stroke();
    g.fillStyle = A('night', 0.55); g.fillRect(left, base + 20, G.w + 400 - left, row.ground - base - 28);
  }
  // Street lamps on every pole: warm pools of light on the pavement (static, cached with the scenery).
  function poleXs() {
    const xs = [];
    for (let x = G.x0 - 20; x <= G.x1 + 10; x += G.portrait ? 270 : 320) xs.push(x);
    return xs;
  }
  function lampPools(li) {
    const row = G.rows[li];
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const x of poleXs()) {
      const lx = x + 30, ly = row.wire + 30;
      const grd = g.createRadialGradient(lx, row.ground, 6, lx, row.ground, 150);
      grd.addColorStop(0, A('success', 0.30)); grd.addColorStop(1, A('success', 0));
      g.fillStyle = grd; g.fillRect(lx - 150, row.ground - 110, 300, 140);
      const cone = g.createLinearGradient(0, ly, 0, row.ground);
      cone.addColorStop(0, A('success', 0.16)); cone.addColorStop(1, A('success', 0.02));
      g.fillStyle = cone; g.beginPath(); g.moveTo(lx - 6, ly); g.lineTo(lx + 6, ly); g.lineTo(lx + 70, row.ground); g.lineTo(lx - 70, row.ground); g.closePath(); g.fill();
    }
    g.restore();
  }
  // Backdrop and terrace bodies do not change during play: render them once per resize.
  let scenery = null;
  function sceneryLayer(now) {
    const dpr = canvas.width / cam.W;
    const want = `${canvas.width}x${canvas.height}|${imgList.filter((f) => ready(IMG[f.replace(/\.(webp|jpg)$/, '')])).length}`;
    if (!scenery || scenery.key !== want) {
      const c = scenery?.key ? scenery.canvas : document.createElement('canvas');
      c.width = canvas.width; c.height = canvas.height;
      const main = g; const x = c.getContext('2d');
      g = x; g.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawBackdrop(0, true);
      g.save(); g.translate(cam.ox, cam.oy); g.scale(cam.s, cam.s);
      for (let li = 0; li < 3; li++) terraceBody(li, 0);
      g.restore();
      g = main;
      scenery = { key: want, canvas: c };
    }
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(scenery.canvas, 0, 0); g.restore();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function terraceBody(li, now) {
    const row = G.rows[li];
    const left = G.portrait ? 0 : G.cab.x + G.cab.w - 10;
    const right = G.w + 400;
    const top = li === 0 ? row.ground - 120 : G.rows[li - 1].ground + 58;
    const hill = g.createLinearGradient(0, top, 0, row.ground);
    hill.addColorStop(0, A('night', 0.0)); hill.addColorStop(1, A('night', 0.55));
    g.fillStyle = hill; g.fillRect(left - 400, top, right - left + 800, row.ground - top);
    decor(li, now);
    const grd = g.createLinearGradient(0, row.ground - 8, 0, row.ground + 14);
    grd.addColorStop(0, P.surface); grd.addColorStop(1, P.ground);
    g.fillStyle = grd; g.fillRect(left, row.ground - 8, right - left, 22);
    const wallTop = row.ground + 14, wallH = 44;
    g.fillStyle = P.night; g.fillRect(left, wallTop, right - left, wallH);
    for (let r = 0; r < 3; r++) {
      const y = wallTop + 2 + r * 14;
      for (let x = left + (r % 2) * 26; x < right; x += 52) {
        g.fillStyle = A('ground', 0.55 + 0.25 * (((x / 52) + r) % 2));
        g.fillRect(x + 2, y, 48, 11);
      }
    }
    lampPools(li);
  }
  function terrace(li, now) {
    const row = G.rows[li];
    const left = G.portrait ? 0 : G.cab.x + G.cab.w - 10;
    const right = G.w + 400;
    const line = S().lines[li];
    const role = LINE_ROLE[['a', 'b', 'c'][li]];
    const live = line && line.open && !line.blown;
    // neon kerb along the street edge, in the colour of the line that feeds it (fake glow: wide faint + thin bright)
    g.save(); g.globalCompositeOperation = 'lighter';
    if (live) { g.strokeStyle = A(role, 0.18); g.lineWidth = 12; g.beginPath(); g.moveTo(left, row.ground + 13); g.lineTo(right, row.ground + 13); g.stroke(); }
    g.strokeStyle = A(role, live ? 0.85 : 0.25); g.lineWidth = 3;
    g.beginPath(); g.moveTo(left, row.ground + 13); g.lineTo(right, row.ground + 13); g.stroke();
    g.restore();
  }

  function catenary(x1, y1, x2, y2, sag) {
    g.moveTo(x1, y1);
    g.quadraticCurveTo((x1 + x2) / 2, Math.max(y1, y2) + sag, x2, y2);
  }

  function lineState(line) {
    const over = line.amps > line.fuse + 1e-9;
    const load = Math.min(1.4, line.amps / line.fuse);
    return { over, load, live: line.open && !line.blown };
  }

  // Festival bulbs strung under each street's wire: they burn while the line is live, black out
  // when its fuse blows, and flicker when it runs over its rating.
  function bunting(line, row, poles, now) {
    const st = lineState(line);
    const y0 = row.wire + 58, sag = 18;
    const colours = ['success', 'mid', 'accent'];
    g.save(); g.globalCompositeOperation = st.live ? 'lighter' : 'source-over';
    g.strokeStyle = A('ground', 0.9); g.lineWidth = 1.5;
    g.beginPath();
    for (let i = 0; i < poles.length - 1; i++) catenary(poles[i] + 5, y0, poles[i + 1] - 5, y0, sag);
    g.stroke();
    let n = 0;
    for (let i = 0; i < poles.length - 1; i++) {
      const x1 = poles[i] + 5, x2 = poles[i + 1] - 5;
      for (let x = x1 + 18; x < x2 - 10; x += 30, n++) {
        const u = (x - x1) / (x2 - x1);
        const y = y0 + sag * 2 * u * (1 - u) + 6;
        const role = colours[n % 3];
        const on = st.live && !(st.over && wave(now, 60, n) > 0.3);
        if (on) {
          const k = 0.75 + 0.25 * wave(now, 400, n * 0.7);
          g.fillStyle = A(role, 0.22 * k); g.beginPath(); g.arc(x, y, 11, 0, Math.PI * 2); g.fill();
          g.fillStyle = A(role, 0.95 * k);
        } else g.fillStyle = A('ground', 1);
        g.beginPath(); g.ellipse(x, y, 4.5, 6, 0, 0, Math.PI * 2); g.fill();
      }
    }
    g.restore();
  }
  function drawLine(line, now, P2) {
    const li = lineIndex(line.id);
    const row = G.rows[li];
    const start = wireStart(li);
    const role = LINE_ROLE[line.id];
    const st = lineState(line);
    const end = G.x1 + 10;
    const poles = [];
    for (let x = G.x0 - 20; x <= end; x += G.portrait ? 270 : 320) poles.push(x);
    // poles
    for (const x of poles) {
      g.fillStyle = P.night;
      g.fillRect(x - 5, row.wire - 14, 10, row.ground - row.wire + 14);
      g.fillStyle = P.ground;
      g.fillRect(x - 22, row.wire - 16, 44, 7);
      // street lamp arm and bulb (city supply, always on)
      g.strokeStyle = P.ground; g.lineWidth = 4;
      g.beginPath(); g.moveTo(x, row.wire + 22); g.quadraticCurveTo(x + 22, row.wire + 14, x + 30, row.wire + 26); g.stroke();
      g.save(); g.globalCompositeOperation = 'lighter';
      g.fillStyle = A('success', 0.25); g.beginPath(); g.arc(x + 30, row.wire + 31, 14, 0, Math.PI * 2); g.fill();
      g.fillStyle = A('success', 0.95); g.beginPath(); g.arc(x + 30, row.wire + 31, 5, 0, Math.PI * 2); g.fill();
      g.restore();
    }
    bunting(line, row, poles, now);
    if (!line.open) {
      g.save(); g.setLineDash([10, 12]); g.strokeStyle = A('ink', 0.25); g.lineWidth = 3;
      g.beginPath(); g.moveTo(start.x, start.y); g.lineTo(end, row.wire); g.stroke(); g.restore();
      return;
    }
    // the wire: a glowing tube whose brightness follows the current it carries
    const flick = st.over ? 0.55 + 0.45 * wave(now, 45) : 1;
    const glowRole = st.over ? 'danger' : role;
    const k = st.live ? (0.55 + 0.45 * Math.min(1, st.load)) * flick : 0.12;
    const pts = [start.x, ...poles.filter((x) => x > start.x + 10), end];
    g.save();
    g.lineCap = 'round';
    g.strokeStyle = P.night; g.lineWidth = 7;
    g.beginPath();
    for (let i = 0; i < pts.length - 1; i++) catenary(pts[i], row.wire, pts[i + 1], row.wire, 16);
    g.stroke();
    g.globalCompositeOperation = 'lighter';
    // glow as stacked strokes (cheap everywhere), then the bright core
    g.beginPath();
    for (let i = 0; i < pts.length - 1; i++) catenary(pts[i], row.wire, pts[i + 1], row.wire, 16);
    if (st.live) {
      g.strokeStyle = A(glowRole, 0.10 * k); g.lineWidth = 10 + 26 * k; g.stroke();
      g.strokeStyle = A(glowRole, 0.22 * k); g.lineWidth = 6 + 10 * k; g.stroke();
    }
    g.strokeStyle = st.live ? A(glowRole, k) : A('ink', 0.18); g.lineWidth = 3 + 3 * k;
    g.stroke();
    g.restore();
    // drop wires to each branch, chained shops linked roof to roof
    for (const branch of line.branches) {
      const first = P2[branch[0]];
      if (!first) continue;
      const top = first.ground - G.bh * 0.92;
      const els = branch.map((id) => S().els[id]);
      const lit = els.every((e) => e.glow === 'lit');
      const dropRole = !st.live ? 'ink' : els.some((e) => e.glow === 'burn') ? 'danger' : role;
      const a = !st.live ? 0.15 : lit ? 0.85 : 0.45;
      const grow = ease(`drop-${branch[0]}`, 1, 0.12);
      g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
      g.strokeStyle = A(dropRole, a); g.lineWidth = 3;
      g.beginPath(); g.moveTo(first.x, row.wire + 12); g.lineTo(first.x, row.wire + 12 + (top - row.wire - 12) * grow); g.stroke();
      for (let i = 1; i < branch.length; i++) {
        const a1 = P2[branch[i - 1]], b1 = P2[branch[i]];
        if (!a1 || !b1) continue;
        g.setLineDash([12, 8]); g.lineDashOffset = REDUCED ? 0 : -now / 40;
        g.beginPath(); g.moveTo(a1.x + 10, top + 6); g.quadraticCurveTo((a1.x + b1.x) / 2, top - 40, b1.x - 10, top + 6); g.stroke();
        g.setLineDash([]);
      }
      g.restore();
    }
    // current: bright beads running from the cabinet; faster and denser with more amps
    if (st.live && line.amps > 0) {
      const n = Math.min(26, Math.ceil(line.amps * 0.9));
      const speed = 60 + line.amps * 9;
      const len = end - start.x;
      g.save(); g.globalCompositeOperation = 'lighter';
      g.fillStyle = A(st.over ? 'danger' : 'ink', 0.9);
      for (let i = 0; i < n; i++) {
        const x = start.x + (((REDUCED ? 0 : now) / 1000 * speed + (i * len) / n) % len);
        const seg = pts.findIndex((p, j) => j < pts.length - 1 && x >= p && x <= pts[j + 1]);
        let y = row.wire;
        if (seg >= 0) { const u = (x - pts[seg]) / (pts[seg + 1] - pts[seg]); y += 16 * 2 * u * (1 - u); }
        g.globalAlpha = 0.25; g.beginPath(); g.arc(x, y, 8, 0, Math.PI * 2); g.fill();
        g.globalAlpha = 1; g.beginPath(); g.arc(x, y, 3.2, 0, Math.PI * 2); g.fill();
      }
      g.restore();
    }
  }

  function filterFor(glow) {
    if (glow === 'lit' || glow === 'burn') return 'none';
    if (glow === 'dim') return 'brightness(0.55) saturate(0.75)';
    return 'brightness(0.3) saturate(0.35)';
  }

  function drawBuilding(e, p, now) {
    const im = IMG[`b-${e.kind}`];
    const age = born.has(e.id) ? (now - born.get(e.id)) / 380 : 9;
    const pop = FAST || REDUCED ? 1 : age < 1 ? 1 + 0.18 * Math.sin(age * Math.PI) : 1;
    const h = G.bh * pop * Math.min(1, p.slot / G.slot * 1.05);
    const w = ready(im) ? h * im.naturalWidth / im.naturalHeight : h;
    const lit = e.glow === 'lit';
    // pool of warm light on the street
    if (lit) {
      g.save(); g.globalCompositeOperation = 'lighter';
      const grd = g.createRadialGradient(p.x, p.ground, 4, p.x, p.ground, w * 1.1);
      grd.addColorStop(0, A('success', 0.45)); grd.addColorStop(1, A('success', 0));
      g.fillStyle = grd; g.fillRect(p.x - w * 1.2, p.ground - h * 0.7, w * 2.4, h * 1.0);
      const back = g.createRadialGradient(p.x, p.ground - h * 0.5, 6, p.x, p.ground - h * 0.5, h * 0.95);
      back.addColorStop(0, A('success', 0.28)); back.addColorStop(0.6, A('mid', 0.08)); back.addColorStop(1, A('mid', 0));
      g.fillStyle = back; g.fillRect(p.x - h, p.ground - h * 1.5, h * 2, h * 1.6);
      g.restore();
    }
    if (ready(im)) {
      g.save();
      if (e.glow === 'dim') g.globalAlpha = 0.95 + 0.05 * wave(now, 90, p.x);
      g.drawImage(tinted(im, filterFor(e.glow)), p.x - w / 2, p.ground - h + 4, w, h);
      g.restore();
    }
    // upcoming appliance: a small amber bolt over the roof that pulses while it runs
    const st = S();
    if (e.app && st.tick < e.app.to) {
      const on = st.tick >= e.app.from;
      const bx = p.x + w * 0.36, by = p.ground - h - 6;
      g.save(); g.globalCompositeOperation = 'lighter';
      g.fillStyle = A(on ? 'danger' : 'success', on ? 0.6 + 0.4 * wave(now, 120) : 0.75);
     
      g.beginPath(); g.moveTo(bx + 4, by - 16); g.lineTo(bx - 7, by + 2); g.lineTo(bx, by + 2); g.lineTo(bx - 4, by + 16);
      g.lineTo(bx + 8, by - 3); g.lineTo(bx + 1, by - 3); g.closePath(); g.fill();
      g.restore();
    }
    return { w, h };
  }

  function residentMoodFor(e, now) {
    const m = residentMood.get(e.id);
    if (m && m.until > now) return m.mood;
    if (e.status === 'waiting') return 'wait';
    return e.glow === 'lit' ? 'happy' : e.glow === 'burn' ? 'happy' : 'angry';
  }
  function drawResident(e, x, ground, h, now, mood) {
    const im = IMG[`c-${WHO[e.kind]}-${mood || residentMoodFor(e, now)}`];
    if (!ready(im)) return;
    const w = h * im.naturalWidth / im.naturalHeight;
    const bob = FAST || REDUCED ? 0 : wave(now, 380, x) * 2.5;
    const dark = e.status === 'on' && e.glow !== 'lit' && e.glow !== 'burn';
    g.save();
    g.drawImage(tinted(im, dark ? 'brightness(0.75)' : 'none'), x - w / 2, ground - h + 10 + bob, w, h);
    g.restore();
    if (dark && mood !== 'wait') {
      // candle glow in the dark
      g.save(); g.globalCompositeOperation = 'lighter';
      const grd = g.createRadialGradient(x + w * 0.3, ground - h * 0.45, 2, x + w * 0.3, ground - h * 0.45, h * 0.5);
      grd.addColorStop(0, A('success', 0.3 + 0.08 * wave(now, 70))); grd.addColorStop(1, A('success', 0));
      g.fillStyle = grd; g.fillRect(x - h, ground - h * 1.2, h * 2, h * 1.4);
      g.restore();
    }
  }

  function drawLantern(e, p, now) {
    const n = e.lantern.n;
    const w = Math.min(p.slot * 0.92, G.slot * 0.95), x0 = p.x - w / 2, x1 = p.x + w / 2, top = p.ground - G.bh * 0.78;
    g.fillStyle = P.night;
    g.fillRect(x0 - 4, top - 10, 8, p.ground - top + 10); g.fillRect(x1 - 4, top - 10, 8, p.ground - top + 10);
    g.strokeStyle = A('ink', 0.5); g.lineWidth = 2;
    g.beginPath(); catenary(x0, top, x1, top, 34); g.stroke();
    const glow = e.status === 'burnt' ? 'dark' : e.glow;
    for (let i = 0; i < n; i++) {
      const u = (i + 1) / (n + 1);
      const x = x0 + (x1 - x0) * u, y = top + 34 * 2 * u * (1 - u) * 1 + 16;
      const role = i % 2 ? 'mid' : 'success';
      const swing = FAST || REDUCED ? 0 : wave(now, 500, i) * 2;
      g.save();
      if (glow === 'lit' || glow === 'burn') {
        g.globalCompositeOperation = 'lighter';
        const flare = glow === 'burn' ? 1.5 + 0.5 * wave(now, 30) : 1;
        g.fillStyle = A(glow === 'burn' ? 'danger' : role, 0.22);
        g.beginPath(); g.ellipse(x + swing, y, 13 + 14 * flare, 16 + 14 * flare, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = A(glow === 'burn' ? 'danger' : role, 0.95);
      } else if (glow === 'dim') {
        g.fillStyle = A(role, 0.35);
      } else g.fillStyle = A('ground', 1);
      g.beginPath(); g.ellipse(x + swing, y, 13, 16, 0, 0, Math.PI * 2); g.fill();
      g.restore();
      g.fillStyle = P.night; g.fillRect(x + swing - 6, y - 19, 12, 5); g.fillRect(x + swing - 6, y + 14, 12, 5);
    }
    if (e.status === 'burnt' && Math.random() < 0.05) smoke(p.x, top + 10, 1);
  }

  function drawSocket(line, p, now, prompted) {
    const st = S();
    if (!st.pending.length || !line.open) return;
    const h = G.bh * 0.82, w = Math.min(p.slot * 0.8, G.slot * 0.75);
    const role = LINE_ROLE[line.id];
    const pulse = FAST || REDUCED ? 1 : 0.6 + 0.4 * wave(now, 260);
    g.save(); g.globalCompositeOperation = 'lighter';
    g.setLineDash([10, 8]); g.lineDashOffset = REDUCED ? 0 : -now / 50;
    g.strokeStyle = A(role, 0.55 + 0.4 * pulse * (prompted ? 1 : 0.6)); g.lineWidth = prompted ? 4 : 3;
   
    g.beginPath();
    g.moveTo(p.x - w / 2, p.ground - 4); g.lineTo(p.x - w / 2, p.ground - h * 0.62); g.lineTo(p.x, p.ground - h);
    g.lineTo(p.x + w / 2, p.ground - h * 0.62); g.lineTo(p.x + w / 2, p.ground - 4);
    g.stroke();
    const lw = g.lineWidth; g.strokeStyle = A(role, 0.14 * pulse); g.lineWidth = lw + 10; g.stroke();
    g.restore();
  }

  function drawCabinet(now) {
    const c = G.cab, st = S();
    g.save();
    // body
    g.fillStyle = P.night;
    roundRect(c.x - 6, c.y - 6, c.w + 12, c.h + 12, 18); g.fill();
    const grd = g.createLinearGradient(c.x, c.y, c.x + c.w, c.y + c.h);
    grd.addColorStop(0, P.surface); grd.addColorStop(1, P.ground);
    g.fillStyle = grd; roundRect(c.x, c.y, c.w, c.h, 14); g.fill();
    g.strokeStyle = A('accent', 0.6); g.lineWidth = 2;
    roundRect(c.x, c.y, c.w, c.h, 14); g.stroke();
    g.strokeStyle = A('accent', 0.14); g.lineWidth = 12; g.stroke();
    g.restore();
    // rivets
    g.fillStyle = A('ink', 0.35);
    for (const [x, y] of [[c.x + 12, c.y + 12], [c.x + c.w - 12, c.y + 12], [c.x + 12, c.y + c.h - 12], [c.x + c.w - 12, c.y + c.h - 12]]) {
      g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill();
    }
    // main switch and emblem at the head of the cabinet
    const ex = G.portrait ? c.x + c.w - 0 : c.x + c.w / 2, ey = G.portrait ? c.y + 40 : c.y + 70;
    if (!G.portrait) {
      const frac = Math.min(1, st.totalAmps / st.main);
      g.save(); g.globalCompositeOperation = 'lighter';
      g.fillStyle = A(frac > 0.85 ? 'danger' : 'accent', 0.85);
      g.beginPath(); g.moveTo(ex + 8, ey - 34); g.lineTo(ex - 18, ey + 4); g.lineTo(ex - 2, ey + 4); g.lineTo(ex - 10, ey + 34);
      g.lineTo(ex + 20, ey - 6); g.lineTo(ex + 4, ey - 6); g.closePath(); g.fill();
      g.restore();
    }
    // fuse holders, one per line, each feeding its street
    for (const line of st.lines) {
      const li = lineIndex(line.id);
      const f = fusePos(li);
      const role = LINE_ROLE[line.id];
      g.save();
      g.fillStyle = P.night; roundRect(f.x - 46, f.y - 20, 92, 40, 10); g.fill();
      // glass cartridge
      g.fillStyle = A('ink', line.open ? 0.18 : 0.06); roundRect(f.x - 30, f.y - 11, 60, 22, 8); g.fill();
      g.fillStyle = P.ground; g.fillRect(f.x - 38, f.y - 13, 10, 26); g.fillRect(f.x + 28, f.y - 13, 10, 26);
      if (line.open && !line.blown) {
        const st2 = lineState(line);
        g.globalCompositeOperation = 'lighter';
        g.strokeStyle = A(st2.over ? 'danger' : role, 0.9); g.lineWidth = line.fuse >= 30 ? 5 : line.fuse >= 20 ? 3.5 : 2.2;
       
        g.beginPath(); g.moveTo(f.x - 26, f.y);
        for (let i = 1; i <= 8; i++) g.lineTo(f.x - 26 + i * 6.5, f.y + (i % 2 ? -4 : 4));
        g.stroke();
        g.strokeStyle = A(st2.over ? 'danger' : role, 0.2); g.lineWidth += 8; g.stroke();
      } else if (line.blown) {
        g.fillStyle = A('night', 0.85); roundRect(f.x - 30, f.y - 11, 60, 22, 8); g.fill();
        g.strokeStyle = A('danger', 0.6 + 0.4 * wave(now, 160)); g.lineWidth = 2;
        g.beginPath(); g.moveTo(f.x - 26, f.y); g.lineTo(f.x - 6, f.y + 3); g.moveTo(f.x + 6, f.y - 3); g.lineTo(f.x + 26, f.y); g.stroke();
        if (Math.random() < 0.04) smoke(f.x, f.y - 10, 1);
      }
      g.restore();
      // feeder from the cabinet to the street (portrait runs down the left side)
      if (G.portrait) {
        const ws = wireStart(li);
        g.save(); g.strokeStyle = line.open && !line.blown ? A(role, 0.7) : A('ink', 0.2); g.lineWidth = 3;
        g.globalCompositeOperation = 'lighter';
        g.beginPath(); g.moveTo(f.x, f.y + 20); g.lineTo(f.x, c.y + c.h + 14 + li * 8); g.lineTo(ws.x - 10 + li * 8, c.y + c.h + 14 + li * 8);
        g.lineTo(ws.x - 10 + li * 8, ws.y); g.lineTo(ws.x, ws.y); g.stroke(); g.restore();
      }
    }
  }
  function fusePos(li) {
    const c = G.cab;
    if (G.portrait) return { x: c.x + 112 + li * 224, y: c.y + 42 };
    return { x: c.x + c.w / 2, y: G.rows[li].wire };
  }
  function roundRect(x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }

  function drawPlayer(now) {
    const st = S();
    let mood = playerMoodUntil > now ? playerMood : 'wait';
    if (st.status === 'won') mood = 'happy';
    if (st.status === 'lost') mood = 'angry';
    const im = IMG[`c-player-${mood}`];
    if (!ready(im)) return;
    const h = G.player.h, w = h * im.naturalWidth / im.naturalHeight;
    const bob = FAST || REDUCED ? 0 : wave(now, 420) * 3;
    g.drawImage(im, G.player.x - w / 2, G.player.y - h + bob, w, h);
  }

  function drawWaiting(now) {
    const st = S();
    if (!st.pending.length) return;
    const e = st.els[st.pending[0]];
    const p = G.wait;
    // a soft spotlight where the customer stands
    g.save(); g.globalCompositeOperation = 'lighter';
    const grd = g.createRadialGradient(p.x, p.y - p.h * 0.4, 4, p.x, p.y - p.h * 0.4, p.h);
    grd.addColorStop(0, A('mid', 0.28)); grd.addColorStop(1, A('mid', 0));
    g.fillStyle = grd; g.fillRect(p.x - p.h, p.y - p.h * 1.4, p.h * 2, p.h * 1.6);
    g.restore();
    if (e.kind === 'lantern') {
      drawLantern({ ...e, glow: 'dim', status: 'waiting' }, { x: p.x, ground: p.y, slot: G.slot }, now);
    } else {
      const im = IMG[`b-${e.kind}`];
      if (ready(im)) {
        const h = p.h * 0.95, w = h * im.naturalWidth / im.naturalHeight;
        g.save(); g.globalAlpha = 0.55;
        g.drawImage(tinted(im, 'brightness(0.6)'), p.x - w * 0.95, p.y - h, w, h);
        g.restore();
      }
      drawResident(e, p.x + p.h * 0.1, p.y, p.h * 0.9, now, 'wait');
    }
  }

  function drawFx(dt) {
    g.save();
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i];
      f.age += dt;
      if (f.age > f.life) { fx.splice(i, 1); continue; }
      f.x += f.vx * dt; f.y += f.vy * dt;
      const k = 1 - f.age / f.life;
      if (f.kind === 'spark') {
        f.vy += 500 * dt;
        g.globalCompositeOperation = 'lighter';
        g.strokeStyle = A(f.role, k); g.lineWidth = 2.5;
        g.beginPath(); g.moveTo(f.x, f.y); g.lineTo(f.x - f.vx * 0.03, f.y - f.vy * 0.03); g.stroke();
      } else if (f.kind === 'ring') {
        g.globalCompositeOperation = 'lighter';
        g.strokeStyle = A(f.role, 0.9 * k); g.lineWidth = 3 + 5 * k;
        g.beginPath(); g.arc(f.x, f.y, 14 + 70 * (1 - k), 0, Math.PI * 2); g.stroke();
      } else if (f.kind === 'smoke') {
        g.globalCompositeOperation = 'source-over';
        g.fillStyle = A('surface', 0.35 * k);
        g.beginPath(); g.arc(f.x, f.y, 10 + 22 * (1 - k), 0, Math.PI * 2); g.fill();
      } else if (f.kind === 'flame') {
        g.globalCompositeOperation = 'lighter';
        g.fillStyle = A('danger', 0.25 * k);
        g.beginPath(); g.arc(f.x, f.y, 14 + 22 * k, 0, Math.PI * 2); g.fill();
        g.fillStyle = A(k > 0.5 ? 'success' : 'danger', 0.8 * k);
        g.beginPath(); g.arc(f.x, f.y, 6 + 14 * k, 0, Math.PI * 2); g.fill();
      }
    }
    g.restore();
  }

  function drawEnding(now) {
    const st = S();
    if (st.status === 'playing') return;
    if (st.status === 'won') {
      // fireworks over the lit town
      if (!FAST && Math.random() < 0.06) {
        const x = 200 + Math.random() * (G.w - 400), y = 80 + Math.random() * 200;
        spark(x, y, 40, ['accent', 'mid', 'success'][Math.floor(Math.random() * 3)], 320, 1.3);
      }
      g.save(); g.globalCompositeOperation = 'lighter';
      const grd = g.createRadialGradient(G.w / 2, G.h * 0.4, 10, G.w / 2, G.h * 0.4, G.w * 0.6);
      grd.addColorStop(0, A('success', 0.18)); grd.addColorStop(1, A('success', 0));
      g.fillStyle = grd; g.fillRect(-400, -400, G.w + 800, G.h + 800);
      g.restore();
    } else {
      g.fillStyle = A('night', 0.55); g.fillRect(-400, -400, G.w + 800, G.h + 800);
      if (st.cause === 'fire' && st.fire) {
        const li = lineIndex(st.fire.line);
        if (!FAST && Math.random() < 0.7) flame(G.x0 + Math.random() * (G.x1 - G.x0), G.rows[li].wire, 2);
      }
    }
  }

  function frame(now) {
    const gap = now - (lastNow || now);
    const dt = Math.min(0.05, gap / 1000);
    lastNow = now;
    const st = S();
    if (!G) resize();
    sceneryLayer(now);
    drawStars(now);
    g.save();
    let sx = 0, sy = 0;
    if (cam.shake > 0 && !REDUCED) { sx = (Math.random() - 0.5) * cam.shake; sy = (Math.random() - 0.5) * cam.shake; cam.shake *= 0.88; if (cam.shake < 0.5) cam.shake = 0; }
    g.translate(cam.ox + sx, cam.oy + sy); g.scale(cam.s, cam.s);
    if (dirty) { dirty = false; layout(); }
    const P2 = places();
    for (let li = 0; li < 3; li++) terrace(li, now);
    for (const line of st.lines) drawLine(line, now, P2);
    // shops and residents on each street, back row first
    for (const line of st.lines) {
      for (const branch of line.branches) for (const id of branch) {
        const e = st.els[id], p = P2[id];
        if (!p) continue;
        if (e.lantern) drawLantern(e, p, now);
        else {
          const { w } = drawBuilding(e, p, now);
          drawResident(e, p.x + w * 0.3, p.ground + 12, G.bh * 0.58, now);
        }
      }
      const sock = P2[`socket-${line.id}`];
      if (sock) drawSocket(line, sock, now, promptKey() === `hang-${line.id}`);
    }
    drawCabinet(now);
    drawWaiting(now);
    drawPlayer(now);
    drawFx(hitstop > now ? 0 : dt);
    drawEnding(now);
    g.restore();
    drawAmpChips(P2);
    if (cam.flash > 0) {
      g.fillStyle = A(cam.flashRole, Math.min(0.7, cam.flash)); g.fillRect(0, 0, cam.W, cam.H);
      cam.flash -= dt * 2.5;
    }
    placeBubbles(now, P2);
    if (SND) SND.humLevel(st.totalAmps / Math.max(1, st.main));
    requestAnimationFrame(frame);
  }

  // ---- Why a fuse blew: Kirchhoff's current law, load by load --------------------------------
  // A line's amps are the sum of what each load on it pulls. When a line is over its fuse (before a
  // run) or has just blown, every load on it shows its own amps on the street wall below it, the
  // meter shows their sum against the fuse, and the coach names the load that tipped it.
  // Pure view maths from the same Ohm's-law helpers the rules use.
  const blowNotes = new Map();   // line id -> {amps, fuse, tick, heater, then}; then is the town as it was at the bang
  let tripNote = null;           // {amps, max, tick, heater}
  let freshBlows = [];           // lines that blew in the half hour that just ran
  const low = (s) => (I.lang === 'en' ? s.toLowerCase() : s);
  const GAP = () => (I.lang === 'en' ? ' ' : '');   // sentences: spaced in English, run on in Chinese
  // Each term: {at: element id it is drawn under, label, amps, isNew}
  function lineTerms(st, line, tick, heater = {}) {
    const terms = [];
    const on = (e) => e.app && tick >= e.app.from && tick < e.app.to;
    for (const branch of line.branches) {
      const els = branch.map((id) => st.els[id]);
      if (els.length === 1 && !els[0].lantern) {
        const e = els[0];
        const placedNow = e.arrived === tick;
        terms.push({ at: e.id, label: t(`names.${e.kind}`), amps: C.V / e.R, isNew: placedNow });
        if (on(e)) terms.push({ at: e.id, label: low(t(`apps.${e.app.name}`)), amps: C.V / e.app.R, isNew: e.app.from === tick || placedNow });
        if (heater[e.id]) terms.push({ at: e.id, label: t('trip.heater', { name: t(`names.${e.kind}`) }), amps: heater[e.id], isNew: true });
        continue;
      }
      // a chain (or a lantern string) is one path: its amps are 120 V over the sum of its ohms
      const extra = {};
      for (const e of els) if (heater[e.id]) extra[e.id] = C.V / heater[e.id];
      const amps = C.lineCalc(st, { ...line, branches: [branch] }, tick, extra).amps;
      if (!amps) continue;
      const label = els.length === 1 ? t('names.lantern') : t('trip.chain', { names: els.map((e) => t(`names.${e.kind}`)).join(t('trip.and')) });
      terms.push({ at: branch[0], label, amps, isNew: els.some((e) => e.arrived === tick || (on(e) && e.app.from === tick) || heater[e.id]) });
    }
    return terms;
  }
  const termText = (x) => t('trip.term', { label: x.label, amps: fmt(x.amps) });
  // The load that tipped the line over: the one new load whose amps alone made the difference,
  // else every load that is new this half hour, else none (the line was already over).
  function whyText(terms, total, limit) {
    const fresh = terms.filter((x) => x.isNew).sort((a, b) => b.amps - a.amps);
    if (fresh.length && total - fresh[0].amps <= limit + 1e-9) return t('trip.culprit', { what: termText(fresh[0]) });
    if (fresh.length) return t('trip.fresh', { list: fresh.map(termText).join(t('trip.list')) });
    return t('trip.already');
  }
  function heaterOf(st) {
    const heater = {};
    for (const ev of st.events) if (ev.kind === 'surprise') heater[ev.at] = (heater[ev.at] || 0) + ev.amps;
    return heater;
  }
  // Called after a run: remember each bang of the half hour that just ran.
  function noteTick(st) {
    const tick = Math.max(0, st.tick - 1);
    const heater = heaterOf(st);
    tripNote = null; freshBlows = [];
    for (const ev of st.events) {
      if (ev.kind === 'blow') {
        freshBlows.push(ev.line);
        blowNotes.set(ev.line, { amps: ev.amps, fuse: st.lines.find((l) => l.id === ev.line).fuse, tick, heater, then: K.api.state() });
      } else if (ev.kind === 'trip') tripNote = { amps: ev.amps, max: st.main, tick, heater };
    }
  }
  // The loads that blew the line. Loads hung on it since then had no part in it.
  const blowTerms = (id, n) => lineTerms(n.then, n.then.lines.find((l) => l.id === id), n.tick, n.heater);
  function blowText(id, first) {
    const n = blowNotes.get(id);
    const terms = blowTerms(id, n);
    const head = t('trip.blew', { line: t(`line.${id}`), amps: fmt(n.amps), fuse: n.fuse });
    return [first ? t('trip.bang') : '', head, whyText(terms, n.amps, n.fuse)].filter(Boolean).join(GAP());
  }
  function tripText() {
    const st = S();
    const parts = st.lines.filter((l) => l.open && !l.blown).map((l) => ({
      label: t(`line.${l.id}`), amps: lineTerms(st, l, tripNote.tick, tripNote.heater).reduce((a, x) => a + x.amps, 0) })).filter((x) => x.amps > 0);
    return t('trip.town', { sum: parts.map(termText).join(' + '), amps: fmt(tripNote.amps), max: tripNote.max });
  }
  // Lines already over their fuse at this half hour, before the clock moves.
  const overLines = (st) => st.lines.filter((l) => l.open && !l.blown && l.amps > l.fuse + 1e-9);
  function overText(st) {
    const warnings = [];
    for (const l of st.lines) {
      if (!l.open || l.blown) continue;
      const line = t(`line.${l.id}`), amps = fmt(l.amps);
      if (l.fuse > l.max && l.amps > l.max + 1e-9) warnings.push(t('trip.fireRisk', { line, amps, max: l.max }));
      else if (l.amps > l.fuse + 1e-9) warnings.push(t('trip.over', { line, amps, fuse: l.fuse }));
    }
    return warnings;
  }
  // Amp chips on the street wall under each load of a line that is over or has just blown.
  const BODY = parseFloat(css.getPropertyValue('--ga-type-body'));
  const FONT = css.getPropertyValue('--ga-font').trim();
  function drawAmpChips(P2) {
    const st = S();
    if (st.status !== 'playing') return;
    const shown = [];
    for (const line of overLines(st)) shown.push({ line, terms: lineTerms(st, line, Math.min(st.tick, st.T - 1)) });
    for (const [id, n] of blowNotes) {
      const line = st.lines.find((l) => l.id === id);
      if (line && line.blown) shown.push({ line, terms: blowTerms(id, n) });
    }
    if (!shown.length) return;
    g.save();
    g.font = `600 ${BODY}px ${FONT}`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const { line, terms } of shown) {
      const by = new Map();
      for (const x of terms) by.set(x.at, { amps: (by.get(x.at)?.amps || 0) + x.amps, isNew: by.get(x.at)?.isNew || x.isNew });
      for (const [id, v] of by) {
        const p = P2[id];
        if (!p) continue;
        const c = toScreen(p.x, p.ground + 36);
        const text = t('line.chip', { amps: fmt(v.amps) });
        const w = g.measureText(text).width + BODY, h = BODY * 1.5;
        g.fillStyle = P.night; roundRect(c.x - w / 2, c.y - h / 2, w, h, h / 2); g.fill();
        g.strokeStyle = v.isNew ? P.danger : P[LINE_ROLE[line.id]]; g.lineWidth = 2; g.stroke();
        g.fillStyle = v.isNew ? P.danger : P.ink; g.fillText(text, c.x, c.y + 1);
      }
    }
    g.restore();
  }

  // ---- Tutorial: which action is prompted now -------------------------------------------
  let tutorial = 'first';          // first -> second -> run -> done
  let confirmed = null;            // {key, text, at}
  function promptKey() {
    const st = S();
    if (st.status !== 'playing') return null;
    if (tutorial === 'first' && st.tick === 0 && st.pending.length === 2) return 'hang-a';
    if (tutorial === 'second' && st.tick === 0 && st.pending.length === 1) return 'hang-b';
    if (tutorial === 'run' && st.tick === 0 && !st.pending.length) return 'run';
    return null;
  }

  // ---- DOM layer: hotspots, labels, bubbles ---------------------------------------------
  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function place(node, x, y, w, h) {
    node.style.left = `${Math.round(x)}px`; node.style.top = `${Math.round(y)}px`;
    if (w !== undefined) { node.style.width = `${Math.round(w)}px`; node.style.height = `${Math.round(h)}px`; }
  }
  // Floating labels are centred on their anchor; nudge them back inside the viewport.
  function clamp(node) {
    const r = node.getBoundingClientRect(), pad = 6;
    let dx = 0;
    if (r.left < pad) dx = pad - r.left;
    else if (r.right > cam.W - pad) dx = cam.W - pad - r.right;
    if (dx) node.style.left = `${Math.round(parseFloat(node.style.left) + dx)}px`;
  }
  let layoutCount = 0;           // bumps on every layout so barks re-check what they might cover
  // Phones have no free room beside a freshly lit shop, so the confirmation of the step just done
  // rides on top of the next prompt in one plate instead of a second bubble beside it.
  function withConfirm(pr) {
    if (!G.portrait || !confirmed || confirmed.until <= window.GAPlayTime()) return;
    const c = el('span', 'prompt-done', confirmed.text);
    c.dataset.gaConfirmed = confirmed.key;
    pr.append(c);
  }
  // Project only the immediate wiring change. The clock and hidden loads stay put.
  function wiringPreview(button, st, action, li) {
    const trial = K.api.snapshot();
    R.apply(trial, action);
    const line = trial.lines[li];
    const tag = button.querySelector('.tag');
    const preview = el('span', 'preview');
    preview.dataset.gaPreview = '';
    if (action.type === 'swap') {
      preview.textContent = (line.fuse > line.max ? '⚠ ' : '') + line.fuse + 'A';
    } else {
      // A blown line can still take a new load without changing the town total.
      // Mending it reconnects its existing load, changing only the total.
      const change = line.amps - st.lines[li].amps;
      const total = trial.totalAmps - st.totalAmps;
      const amps = fmt(change || total);
      let reading = el('span', '', (Number(amps) > 0 ? '+' : '') + amps + 'A');
      for (const key of [change && `lines.${li}.amps`, total && 'totalAmps'].filter(Boolean)) {
        const delta = el('span');
        delta.dataset.gaDelta = key;
        delta.dataset.gaValue = amps;
        delta.append(reading);
        reading = delta;
      }
      preview.append(reading);
    }
    const wiring = action.type === 'hang' || action.type === 'chain';
    const remaining = wiring ? st.pending.length : action.type === 'mend' ? 1
      : C.FUSES.length - 1 - C.FUSES.indexOf(st.lines[li].fuse);
    const capacity = wiring ? Object.values(st.els).filter((e) => e.arrived === st.tick).length : remaining;
    const limit = el('span', 'limit', remaining + '/' + capacity);
    limit.dataset.gaLimit = limit.textContent;
    tag.replaceChildren(el('span', 'verb', tag.textContent));
    tag.append(preview, limit);
  }
  const TOUCH = 44, TOUCH_GAP = 8; // CSS px, whatever the scene's scale
  function layout() {
    const st = S();
    const P2 = places();
    const focused = document.activeElement?.dataset.gaAction;
    hotspots.replaceChildren(); hudActions.replaceChildren();
    layoutCount++;
    const legal = K.api.legalActions();
    const pk = promptKey();
    let runPrompt = false;
    for (const a of legal) {
      const [verb, lid] = a.id.split('-');
      if (a.idle) {
        const b = el('button', 'ga-button run');
        b.dataset.primary = '';
        b.setAttribute('data-ga-action', a.id);
        b.type = 'button';
        b.textContent = st.tick >= st.T - 1 ? t('act.end') : t('act.run', { clock: C.clock(st.tick + 1) });
        hudActions.appendChild(b);
        if (pk === 'run') runPrompt = true;
        continue;
      }
      const b = el('button', 'hotspot');
      b.type = 'button';
      b.setAttribute('data-ga-action', a.id);
      b.setAttribute('data-ga-world-object', a.id);
      if (verb === 'hang' || verb === 'chain') {
        const sp = P2[`socket-${lid}`];
        const w = Math.max(TOUCH, Math.min(sp.slot, G.slot) * 0.8 * cam.s);
        const h = G.bh * 0.82 * cam.s;
        const c = toScreen(sp.x, sp.ground);
        // On a phone Chain sits right above Hang, each a full touch target with a gap between them;
        // the pair ends at the wire, below the customer's card.
        const split = G.portrait && legal.some((x) => x.id === `chain-${lid}`);
        const hh = split ? Math.max(TOUCH, h * 0.56) : Math.max(TOUCH, h);
        if (verb === 'hang') {
          place(b, c.x - w / 2, c.y - hh, w, hh);
          b.append(el('span', 'tag socket-tag', t('act.hang')));
        } else {
          b.classList.add('small');
          const ch = split ? Math.max(TOUCH, h * 0.44 - TOUCH_GAP) : Math.max(TOUCH, 34 * cam.s);
          // A short landscape screen has no height for both between two wires, so there Chain sits
          // to the left, on the shop it would hang from.
          const pitch = (G.rows[1].ground - G.rows[0].ground) * cam.s;
          if (hh + ch + 2 * TOUCH_GAP > pitch) {
            place(b, Math.round(c.x - w / 2) - TOUCH_GAP - TOUCH, c.y - hh, TOUCH, hh);
            b.classList.add('beside');
          } else place(b, c.x - w / 2, c.y - hh - TOUCH_GAP - ch, w, ch);
          b.append(el('span', 'tag socket-tag chain', t('act.chain')));
        }
        if (pk === a.id) {
          // The prompt sits beside the socket's Hang label (centred in its dashed slot) and points
          // straight at it; label and slot are one button, so wherever the arrow lands is clickable.
          const pr = el('div', 'prompt side');
          withConfirm(pr);
          const line = el('span', 'prompt-line', pk === 'hang-a' ? t('tut.first') : t('tut.second', { name: t(`names.${st.els[st.pending[0]].kind}`) }));
          line.dataset.gaPrompt = a.id;
          pr.append(line);
          const left = c.x + w / 2 + 14;
          place(pr, left, c.y - hh / 2);
          hotspots.appendChild(pr);
          // wrap inside the screen: only geometry goes inline (width), never kit styling
          const room = Math.round(cam.W - left - 8);
          if (pr.getBoundingClientRect().width > room) pr.style.width = `${room}px`;
        }
      } else {
        const li = lineIndex(lid);
        const f = toScreen(fusePos(li).x, fusePos(li).y);
        // the fuse shrinks with the scene on a phone; its button stays a full touch target
        const w = 100 * Math.max(cam.s, 0.55), h = TOUCH * Math.max(cam.s, 1);
        place(b, f.x - w / 2, f.y - h / 2, w, h);
        b.classList.add('small');
        if (!G.portrait) b.classList.add('below');
        b.append(el('span', `tag fuse-tag ${verb}`, t(`act.${verb}`)));
      }
      wiringPreview(b, st, a, lineIndex(lid));
      hotspots.appendChild(b);
      // a label wider than its slot at the screen edge slides back inside the screen
      const tag = b.querySelector('.tag');
      if (tag) {
        const r = tag.getBoundingClientRect(), pad = 4;
        const dx = r.right > cam.W - pad ? cam.W - pad - r.right : r.left < pad ? pad - r.left : 0;
        if (dx) tag.style.left = `${Math.round(b.getBoundingClientRect().width / 2 + dx)}px`;
      }
    }
    if (runPrompt) {
      const r = hudActions.querySelector('[data-ga-action="run"]').getBoundingClientRect();
      const pr = el('div', 'prompt');
      withConfirm(pr);
      const line = el('span', 'prompt-line', t('tut.run'));
      line.dataset.gaPrompt = 'run';
      pr.append(line);
      place(pr, r.left + r.width / 2, r.top - 14);
      hotspots.appendChild(pr); clamp(pr);
    }
    // line meters beside each fuse
    for (const line of st.lines) {
      const li = lineIndex(line.id);
      const f = fusePos(li);
      const pos = G.portrait ? toScreen(f.x, f.y + 38) : toScreen(f.x, f.y - 26);
      const m = el('div', `meter-tag ${line.id}`);
      m.dataset.gaMeter = `lines.${li}.amps`;
      m.dataset.gaMin = '0';
      m.dataset.gaMax = line.fuse;
      if (line.amps > line.fuse + 1e-9) m.classList.add('over');
      if (line.blown) m.classList.add('blown');
      if (line.fuse > line.max) m.classList.add('unsafe');
      m.append(el('span', '', t(`line.${line.id}`)));
      if (!line.blown) blowNotes.delete(line.id);
      const note = line.blown && blowNotes.get(line.id);
      if (note) m.append(el('span', 'blew', t('line.blewAt')));
      m.append(el('span', 'amps', note ? t('line.meter', { amps: fmt(note.amps), fuse: note.fuse })
        : line.open ? t('line.meter', { amps: fmt(line.amps), fuse: line.fuse }) : t('line.closed', { clock: C.clock(line.opens) })));
      if (line.open && !G.portrait && !note) m.append(el('span', 'wire', t('line.wire', { max: line.max })));
      place(m, pos.x, pos.y);
      if (!G.portrait) m.classList.add('above');
      hotspots.appendChild(m);
    }
    // the waiting customer's request
    if (st.pending.length) {
      const e = st.els[st.pending[0]];
      const card = el('div', 'bubble customer ga-dialogue');
      card.append(el('p', 'c-name', t('card.wants', { name: cap(t(`names.${e.kind}`)) })));
      if (e.lantern) card.append(el('p', 'c-ohms', t('card.lantern', { n: e.lantern.n, vr: e.lantern.vr, ohms: e.lantern.r })));
      else {
        card.append(el('p', 'c-ohms', t('card.ohms', { ohms: e.R })));
        card.append(el('p', 'c-extra', t('card.app', { app: t(`apps.${e.app.name}`), ohms: e.app.R, from: C.clock(e.app.from), to: C.clock(e.app.to) })));
      }
      const p = toScreen(G.wait.x + G.wait.h * 0.62, G.wait.y - G.wait.h * 0.55);
      place(card, p.x, p.y);
      hotspots.appendChild(card); clamp(card);
      // never under the title block or HUD plates
      const r = card.getBoundingClientRect();
      const under = [...document.querySelectorAll('#brand:not([hidden]) > *, #hud > .ga-hud, #lang')].map((n) => n.getBoundingClientRect())
        .filter((q) => q.width && r.left < q.right && q.left < r.right && r.top < q.bottom && q.top < r.bottom);
      if (under.length) card.style.top = `${Math.round(parseFloat(card.style.top) + Math.max(...under.map((q) => q.bottom - r.top)) + 6)}px`;
    }
    updateHud();
    if (focused) focusAction(pk || focused);
  }
  function focusAction(id) {
    const next = id && document.querySelector(`[data-ga-action="${id}"]`);
    (next || hotspots.querySelector('button') || hudActions.querySelector('button') || document.getElementById('again')).focus({ preventScroll: true });
  }
  addEventListener('ga:run-state', () => {
    if (document.documentElement.dataset.gaState === 'playing' &&
        (document.activeElement === document.body || document.activeElement.closest('#result'))) focusAction(promptKey());
  });
  const fmt = (x) => (Math.round(x * 10) / 10).toString();
  const cap = (s) => (I.lang === 'en' ? s.charAt(0).toUpperCase() + s.slice(1) : s);

  function updateHud() {
    const st = S();
    document.getElementById('clockText').textContent = st.status === 'won' ? '24:00' : C.clock(st.tick);
    const ticks = document.getElementById('ticks');
    ticks.replaceChildren(...Array.from({ length: st.T }, (_, i) => { const n = el('i'); if (i < st.tick) n.className = 'done'; return n; }));
    const mood = Math.max(0, st.patience);
    document.getElementById('moodFill').style.width = `${Math.round(100 * mood / st.patienceMax)}%`;
    document.getElementById('moodText').textContent = `${mood} / ${st.patienceMax}`;
    const town = document.getElementById('town');
    town.textContent = t('hud.main', { amps: fmt(st.totalAmps), max: st.main });
    town.classList.toggle('over', st.totalAmps > st.main * 0.85);
    town.dataset.gaMax = st.main;
    const gauge = document.getElementById('mood');
    const risk = st.lines.some((line) => line.open && !line.blown && line.fuse > line.max);
    const danger = risk || mood <= st.patienceMax * 0.35 || C.knownTick(st).status === 'lost';
    gauge.dataset.gaMax = st.patienceMax;
    gauge.dataset.gaLevel = danger ? 'danger' : 'ok';
    gauge.querySelector('[data-ga-warning]').hidden = !danger;
    gauge.classList.toggle('low', danger);
    document.getElementById('lang').textContent = I.otherName();
    const mute = document.getElementById('mute');
    mute.textContent = t(SND?.muted ? 'sound.unmute' : 'sound.mute');
    mute.setAttribute('aria-pressed', String(!!SND?.muted));
    // the title block yields room once play is under way on small screens
    document.getElementById('brand').hidden = st.tick > 0 && cam.W < 700;
    coach.textContent = coachText();
    coach.className = 'ga-dialogue coach';
    coach.style.width = '';
    if (G.portrait) place(coach, toScreen(G.player.x + 50, 0).x, cam.H - 64);
    else place(coach, toScreen(G.player.x + 78, 0).x, cam.H - 10);
    // A long coach line would reach up over the bottom street's labels: drop it into the corner
    // beside the Run button instead, narrower and lower.
    const tags = [...hotspots.querySelectorAll('.hotspot .tag')].map((n) => n.getBoundingClientRect());
    const hits = () => { const r = coach.getBoundingClientRect(); return tags.some((q) => r.left < q.right && q.left < r.right && r.top < q.bottom && q.top < r.bottom); };
    const runBtn = hudActions.querySelector('button');
    if (coach.textContent && hits() && runBtn) {
      const left = parseFloat(coach.style.left);
      const room = Math.round(runBtn.getBoundingClientRect().left - left - 8);
      if (coach.getBoundingClientRect().width > room) coach.style.width = `${room}px`;
      coach.style.top = `${Math.round(cam.H - 8)}px`;
    }
    showResult();
  }
  function coachText() {
    const st = S();
    if (promptKey()) return st.coach === 'start' ? t('coach.start') : '';
    if (st.status !== 'playing') return '';   // the result card says it; nothing sits under it
    const key = st.coach === 'placed' && tutorial === 'done' ? (st.pending.length ? 'request' : 'quiet') : st.coach;
    const out = [];
    const blows = key === 'blew' ? freshBlows.filter((id) => blowNotes.has(id)) : [];
    if (blows.length) out.push(...blows.map((id, i) => blowText(id, i === 0)));
    else if (key === 'trip' && tripNote) out.push(tripText());
    else if (!(key === 'quiet' && st.status === 'playing' && overText(st).length)) out.push(t(`coach.${key}`));
    if (st.status === 'playing') out.push(...overText(st));
    return out.join('\n');
  }

  function placeBubbles(now, P2) {
    const st = S();
    const keep = [];
    for (const b of barks) if (b.until > now) keep.push(b);
    barks.length = 0; barks.push(...keep);
    const nodes = [];
    for (const b of barks) {
      const p = P2[b.at];
      if (!p) continue;
      const s = toScreen(p.x, p.ground - G.bh * (G.portrait ? 0.35 : 1) - 18);
      const n = el('div', `bubble bark ga-dialogue${b.bad ? ' bad' : ''}`, b.text);
      place(n, s.x, s.y);
      nodes.push(n);
    }
    if (!G.portrait && confirmed && st.els[confirmed.at] && P2[confirmed.at] && confirmed.until > now) {
      const p = P2[confirmed.at];
      const s = toScreen(p.x, p.ground - G.bh * (G.portrait ? 0.35 : 1) - 24);
      const n = el('div', 'bubble confirm ga-dialogue', confirmed.text);
      n.dataset.gaConfirmed = confirmed.key;
      place(n, s.x, s.y);
      nodes.push(n);
    }
    const sig = `${layoutCount}|${nodes.map((n) => n.textContent + n.style.left + n.style.top).join('|')}`;
    if (sig !== placeBubbles.sig) {
      bubbles.replaceChildren(...nodes); nodes.forEach(clamp); placeBubbles.sig = sig;
      // a bark never overprints another bark, the customer's card, a prompt or an action label:
      // try its own spot, then step up and down until it is clear
      const fixed = [...hotspots.querySelectorAll('.bubble.customer, .prompt, .hotspot .tag, .meter-tag')].map((o) => o.getBoundingClientRect());
      const done = [];
      const clear = (r) => ![...fixed, ...done].some((q) => r.left < q.right && q.left < r.right && r.top < q.bottom && q.top < r.bottom);
      for (const n of nodes) {
        const top = parseFloat(n.style.top), r0 = n.getBoundingClientRect(), step = (r0.height + 4) / 2;
        let spot = null;
        for (const k of [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5, -6, 6]) {
          const r = { left: r0.left, right: r0.right, top: r0.top + k * step, bottom: r0.bottom + k * step };
          if (r.top < 0 || r.bottom > cam.H) continue;
          if (clear(r)) { spot = k; break; }
        }
        // no free spot nearby: drop this bark (the coach line and the meters carry the news)
        if (spot === null && !n.dataset.gaConfirmed) { n.remove(); continue; }
        spot = spot ?? 0;
        n.style.top = `${Math.round(top + spot * step)}px`;
        done.push(n.getBoundingClientRect());
      }
    }
  }

  function showResult() {
    const st = S();
    bubbles.hidden = st.status !== 'playing';
    if (st.status === 'playing') { result.hidden = true; return; }
    result.hidden = false;
    result.classList.toggle('lost', st.status === 'lost');
    document.getElementById('resTitle').textContent = st.status === 'won' ? t('res.won') : st.cause === 'fire' ? t('res.fire') : t('res.lost');
    document.getElementById('resLine').textContent = t(`coach.${st.status === 'won' ? 'won' : st.cause === 'fire' ? 'fire' : 'lost'}`);
    document.getElementById('resStats').replaceChildren(
      el('li', '', t('res.lit', { n: st.litTicks })), el('li', '', t('res.blows', { n: st.blows })),
      el('li', '', t('res.mood', { n: Math.max(0, st.patience) })));
  }

  // ---- Input -> step, then stage the consequences ----------------------------------------
  function act(id) {
    const st = S();
    const before = { pending: st.pending.slice(), tick: st.tick };
    const pk = promptKey();
    if (!K.api.step(id)) return;
    dirty = false;
    const now = window.GAPlayTime();
    const after = S();
    const [verb, lid] = id.split('-');
    if (verb === 'hang' || verb === 'chain') {
      const eid = before.pending[0];
      born.set(eid, now);
      shown.set(`drop-${after.lines.find((l) => l.id === lid).branches.find((b) => b.includes(eid))[0]}`, 0);
      SND?.play(verb === 'chain' ? 'chain' : 'place', 'stage');
      const e = after.els[eid];
      const p = places()[eid];
      if (p) spark(p.x, G.rows[p.li].wire, 10, LINE_ROLE[lid], 160, 0.5);
      if (pk === 'hang-a' && id === 'hang-a') {
        confirmed = { key: 'hang-a', at: eid, text: t('tut.firstDone'), until: now + (FAST ? 60000 : 60000) };
        tutorial = 'second';
      } else if (pk === 'hang-b' && id === 'hang-b') {
        confirmed = { key: 'hang-b', at: eid, text: t('tut.secondDone'), until: now + 5000 };
        tutorial = 'run';
      } else {
        if (tutorial !== 'done' && tutorial !== 'run') tutorial = 'done';
        if (e.glow === 'lit') bark(eid, t('bark.lit'), false, 1400);
        else if (e.glow === 'dim') bark(eid, t('bark.dim'), true);
        else if (e.glow === 'burn') bark(eid, t('bark.burn'), true);
      }
      if (e.glow === 'dim' && verb === 'chain') {
        const branch = after.lines.find((l) => l.id === lid).branches.find((b) => b.includes(eid));
        for (const other of branch) if (other !== eid) bark(other, t('bark.dim'), true);
      }
    } else if (verb === 'swap') {
      if (SND) SND.swap();
      const f = fusePos(lineIndex(lid));
      const line = after.lines.find((l) => l.id === lid);
      const role = line.fuse > line.max ? 'danger' : 'success';
      ring(f.x, f.y, role);
      spark(f.x, f.y, 14, role, 180, 0.5);
    } else if (verb === 'mend') {
      if (SND) SND.swap();
      const f = fusePos(lineIndex(lid));
      ring(f.x, f.y, LINE_ROLE[lid]);
      spark(f.x, f.y, 18, LINE_ROLE[lid], 200, 0.6);
    } else {
      tutorial = 'done'; confirmed = null;
      stageTick(after, now);
    }
    layout();
  }

  function stageTick(st, now) {
    if (st.status !== 'playing') SND?.play(st.status === 'won' ? 'win' : 'lose', 'resTitle');
    else if (st.events.some(e => e.kind === 'declined')) SND?.play('decline', 'mood');
    else SND?.tick();
    const P2 = places();
    let delay = 0;
    const later = (ms, fn) => { if (FAST) fn(); else setTimeout(fn, ms); };
    for (const ev of st.events) {
      if (ev.kind === 'surprise') {
        later(delay, () => { bark(ev.at, t('bark.surprise'), true, 1800); const p = P2[ev.at]; if (p) spark(p.x, p.ground - G.bh, 16, 'success', 200, 0.6); });
        delay += 500;
      } else if (ev.kind === 'burnout') {
        later(delay, () => { if (SND) SND.pop(); const p = P2[ev.at]; if (p) { spark(p.x, p.ground - G.bh * 0.6, 30, 'danger', 260, 0.7); smoke(p.x, p.ground - G.bh * 0.7, 8); } bark(ev.at, t('bark.burn'), true); });
        delay += 400;
      } else if (ev.kind === 'blow') {
        later(delay, () => {
          if (SND) SND.blow();
          hitstop = window.GAPlayTime() + 140; cam.shake = 18; cam.flash = 0.55; cam.flashRole = 'ink';
          const f = fusePos(lineIndex(ev.line));
          spark(f.x, f.y, 50, 'success', 380, 0.9); smoke(f.x, f.y - 10, 10);
          playerMood = 'angry'; playerMoodUntil = window.GAPlayTime() + 2200;
          const line = S().lines.find((l) => l.id === ev.line);
          for (const b of line.branches) for (const id of b) { residentMood.set(id, { mood: 'angry', until: window.GAPlayTime() + 2600 }); }
          if (line.branches[0]) bark(line.branches[0][0], t('bark.dark'), true, 2400);
          ceremonyShow('BANG!');
        });
        delay += 700;
      } else if (ev.kind === 'trip') {
        later(delay, () => { if (SND) SND.trip(); cam.shake = 24; cam.flash = 0.8; cam.flashRole = 'night'; ceremonyShow('BANG!'); });
        delay += 700;
      } else if (ev.kind === 'fire') {
        later(delay, () => {
          if (SND) SND.fire();
          cam.shake = 26; cam.flash = 0.7; cam.flashRole = 'danger';
          const li = lineIndex(ev.line);
          for (let x = G.x0; x < G.x1; x += 120) flame(x, G.rows[li].wire, 4);
        });
      } else if (ev.kind === 'declined') {
        // the turned-away customer leaves; the mood bar drops
      } else if (ev.kind === 'tick') {
        later(delay, () => {
          let i = 0;
          for (const line of S().lines) for (const b of line.branches) for (const id of b) {
            const e = S().els[id];
            if (e.glow === 'lit') { if (SND && i < 6) SND.lit(i); i++; }
          }
        });
      }
    }
    if (st.status === 'won') later(delay + 300, () => { playerMood = 'happy'; playerMoodUntil = Infinity; for (let i = 0; i < 6; i++) spark(200 + Math.random() * (G.w - 400), 100 + Math.random() * 200, 30, ['accent', 'mid', 'success'][i % 3], 300, 1.2); });
    if (st.status === 'playing' && st.events.some((e) => e.kind === 'tick' && e.dark === 0) && !st.events.some((e) => ['blow', 'trip'].includes(e.kind))) {
      playerMood = 'happy'; playerMoodUntil = now + 1200;
    }
  }
  function ceremonyShow(text) {
    if (FAST) return;
    ceremony.textContent = text;
    ceremony.classList.remove('go'); void ceremony.offsetWidth; ceremony.classList.add('go');
  }

  document.body.addEventListener('click', (e) => {
    const target = e.target.closest('[data-ga-action]');
    if (target) { act(target.getAttribute('data-ga-action')); return; }
  });
  document.addEventListener('click', (event) => {
    if (event.target.closest('[data-ga-ui="start"]')) SND?.start();
  }, true);
  document.getElementById('mute').addEventListener('click', () => { SND?.toggle(); layout(); });
  document.getElementById('lang').addEventListener('click', () => { I.set(I.lang === 'en' ? 'zh-CN' : 'en'); layout(); });
  document.getElementById('again').addEventListener('click', () => restart(S().seed));
  document.getElementById('newNight').addEventListener('click', () => restart((S().seed % 100000) + 1));
  function restart(seed) {
    K.api.reset(seed);
    SND?.play('retry', 'clockText');
    tutorial = 'done'; confirmed = null; born.clear(); residentMood.clear(); barks.length = 0;
    blowNotes.clear(); tripNote = null; freshBlows = [];
    playerMoodUntil = 0;
    layout();
  }

  // Keep the DOM layer in step with API-driven changes (agents, restore) as well as clicks.
  // Agents step thousands of times inside one task; the DOM catches up on the next frame.
  let dirty = false;
  K.on((ev, a) => {
    if (ev === 'step' && a && a.idle) noteTick(S());
    if (ev === 'reset') tutorial = 'first';
    if (ev === 'reset' || ev === 'restore') { born.clear(); confirmed = null; blowNotes.clear(); tripNote = null; freshBlows = []; }
    dirty = true;
  });

  // Decode every sprite and bake its dimmed variants up front so no click pays for a first decode.
  await Promise.all(Object.values(IMG).map((im) => im.decode().catch(() => {})));
  for (const [name, im] of Object.entries(IMG)) {
    if (!ready(im)) continue;
    if (name.startsWith('b-')) for (const f of ['dim', 'dark']) tinted(im, filterFor(f));
    if (name.startsWith('b-')) { tinted(im, 'brightness(0.6)'); tinted(im, 'brightness(0.22) saturate(0.35)'); }
    if (name.startsWith('c-')) tinted(im, 'brightness(0.75)');
  }
  resize();
  K.api.reset(Number(params.get('seed')) || 1);
  window.__GA__ = K.api;
  // listen for resizes only once a game exists (sprites decode before the first reset)
  addEventListener('resize', () => { resize(); layout(); });
  layout();
  requestAnimationFrame(frame);
})();
