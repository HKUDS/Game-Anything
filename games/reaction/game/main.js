// Not One Atom — view. Draws the workshop from state every frame; every action is a hotspot on a
// thing in the room (jar, dial, lever, stove). Rules never wait for the view: big moments are
// staged afterwards from the events the rules leave in state.
(async function () {
  const t = await window.GAI18n;
  const K = window.GAKernel(window.GAME_RULES);
  const D = window.GAME_RULES.data;
  const params = new URLSearchParams(location.search);
  const FAST = params.has('fast');
  const lang = document.documentElement.lang;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = document.getElementById('stage');
  const g = canvas.getContext('2d');
  const hotspots = document.getElementById('hotspots');
  const labels = document.getElementById('labels');
  const $ = (id) => document.getElementById(id);
  // Every colour and type value comes from the project tokens (design/palette.json -> tokens.css).
  const css = getComputedStyle(document.documentElement);
  const tok = (prop) => {
    const value = css.getPropertyValue(prop).trim();
    if (!value) console.error(`missing style token ${prop}`);
    return value;
  };
  const PAL = new Map();
  const col = (name) => { if (!PAL.has(name)) PAL.set(name, tok(`--c-${name}`)); return PAL.get(name); };
  const rgba = (name, a) => { const n = parseInt(col(name).slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  const tab = (group, keys) => Object.fromEntries(keys.map((k) => [k, col(`${group}-${k}`)]));
  const FONT = tok('--font-ui');
  const WT = { 600: tok('--weight-semibold'), 700: tok('--weight-bold'), 800: tok('--weight-heavy') };
  // Proportional canvas type is specified at a 16px reference length for its scene object.
  const TYPE_REFERENCE = 16;
  const TYPE_FORMULA = parseFloat(css.getPropertyValue('--type-formula'));
  const TYPE_SUBSCRIPT = parseFloat(css.getPropertyValue('--type-formula-subscript'));
  const TYPE_SCROLL_WIDE = parseFloat(css.getPropertyValue('--type-formula-cap-wide'));
  const TYPE_SCROLL_TALL = parseFloat(css.getPropertyValue('--type-formula-cap-tall'));
  const TYPE_DIAL = parseFloat(css.getPropertyValue('--type-dial-number'));
  const TYPE_CHIP_SYMBOL = parseFloat(css.getPropertyValue('--type-chip-symbol'));
  const TYPE_CHIP_COUNT = parseFloat(css.getPropertyValue('--type-chip-count'));
  const TYPE_STOCK = parseFloat(css.getPropertyValue('--type-stock'));
  const TYPE_STOCK_MIN = parseFloat(css.getPropertyValue('--type-stock-min'));
  const TYPE_YIELD = parseFloat(css.getPropertyValue('--type-yield'));
  const TYPE_TARGET = parseFloat(css.getPropertyValue('--type-target'));
  const TYPE_TARGET_MIN = parseFloat(css.getPropertyValue('--type-small'));
  const TYPE_PATIENCE = parseFloat(css.getPropertyValue('--type-patience'));
  const TYPE_PATIENCE_MIN = parseFloat(css.getPropertyValue('--type-compact'));
  const TYPE_STAMP = parseFloat(css.getPropertyValue('--type-stamp'));
  const TYPE_STAMP_MIN = parseFloat(css.getPropertyValue('--type-button'));

  // ---------- art ----------
  const IMG = {};
  const art = ['bg-wide.webp', 'bg-tall.webp', ...['baker', 'smith', 'herb', 'noble'].flatMap((c) => ['wait', 'joy', 'mad'].map((p) => `${c}-${p}.png`)),
    'alch-work.png', 'alch-joy.png', 'alch-boom.png', 'cat-calm.png', 'cat-joy.png', 'cat-fright.png',
    'scale-stand.png', 'scale-beam.png', 'scale-pan.png', 'lever.png', 'bottle.png', 'coins.png'];
  for (const f of art) { const im = new Image(); im.src = `assets/art/${f}`; IMG[f.replace(/\.\w+$/, '')] = im; }
  const ok = (im) => im && im.complete && im.naturalWidth > 0;

  // Atom and reagent colours drawn from the five-role palette.
  const ATOM = tab('atom', ['H', 'O', 'N', 'C', 'Na', 'Mg', 'Al', 'Cl', 'K', 'Fe', 'Zn']);
  const LIQ = tab('reagent', ['H2', 'O2', 'N2', 'Cl2', 'Na', 'Mg', 'Fe', 'Al', 'CH4', 'C3H8', 'C2H6', 'Zn', 'HCl', 'KClO3', 'H2O2']);
  const PROD = tab('product', ['H2O', 'NaCl', 'MgO', 'NH3', 'Fe2O3', 'Al2O3', 'CO2', 'H2', 'O2', 'ZnCl2', 'KCl']);
  const atomsList = (f) => D.EL.flatMap((e) => Array(D.F[f][e] || 0).fill(e));

  // ---------- layout ----------
  const L = {};
  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = innerWidth, H = innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    canvas.style.width = `${W}px`; canvas.style.height = `${H}px`;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const portrait = H > W * 1.1;
    $('world').classList.toggle('tall', portrait);
    const bg = portrait ? { key: 'bg-tall', iw: 1080, ih: 1920, bench: 1205 } : { key: 'bg-wide', iw: 1920, ih: 1080, bench: 735 };
    const s = Math.max(W / bg.iw, H / bg.ih);
    const dx = (W - bg.iw * s) / 2, dy = (H - bg.ih * s) / 2;
    const bench = dy + bg.bench * s;
    const hudH = $('hud').offsetHeight || 56;
    Object.assign(L, { W, H, portrait, bg, s, dx, dy, bench, hudH });
    if (!portrait) {
      const u = Math.min(H, W * 0.62);
      Object.assign(L, {
        scroll: { x: W / 2, y: hudH + 8, w: Math.min(W * 0.46, 680), h: u * 0.18 },
        cust: { x: W * 0.15, base: bench + u * 0.03, h: u * 0.46 },
        alch: { x: W * 0.855, base: bench + u * 0.05, h: u * 0.6 },
        cat: { x: W * 0.95, base: H - u * 0.02, h: u * 0.19 },
        scale: { x: W * 0.31, base: bench + u * 0.035, h: u * 0.34 },
        flask: { x: W * 0.52, y: bench + u * 0.04, r: u * 0.125 },
        jars: [{ x: W * 0.255, base: H - u * 0.045, h: u * 0.2 }, { x: W * 0.355, base: H - u * 0.045, h: u * 0.2 }],
        bottle: { x: W * 0.665, base: H - u * 0.035, h: u * 0.21 },
        lever: { x: W * 0.775, base: bench + u * 0.17, h: u * 0.17 },
        stove: { x: W * 0.5 + (990 - 960) * s, y: dy + 520 * s, r: u * 0.07 },
        gauge: { x: W * 0.615, y: bench - u * 0.09, r: u * 0.045 },
        candle: { x: W * 0.045, base: bench + u * 0.02, h: u * 0.14 },
        coins: { x: W * 0.83, base: H - u * 0.01, h: u * 0.1 },
      });
    } else {
      const u = Math.min(W * 1.9, H);
      Object.assign(L, {
        scroll: { x: W / 2, y: hudH + 6, w: W * 0.96, h: u * 0.13 },
        cust: { x: W * 0.2, base: bench + u * 0.015, h: u * 0.24 },
        alch: { x: W * 0.8, base: bench + u * 0.03, h: u * 0.29 },
        cat: { x: W * 0.9, base: H - u * 0.012, h: u * 0.1 },
        scale: { x: W * 0.5, base: bench - u * 0.01, h: u * 0.17 },
        flask: { x: W * 0.5, y: bench + u * 0.115, r: u * 0.085 },
        jars: [{ x: W * 0.13, base: H - u * 0.055, h: u * 0.125 }, { x: W * 0.3, base: H - u * 0.055, h: u * 0.125 }],
        bottle: { x: W * 0.72, base: H - u * 0.05, h: u * 0.13 },
        lever: { x: W * 0.86, base: bench + u * 0.16, h: u * 0.11 },
        stove: { x: dx + 585 * s, y: dy + 935 * s, r: u * 0.05 },
        gauge: { x: W * 0.27, y: bench + u * 0.06, r: u * 0.032 },
        candle: { x: W * 0.06, base: bench + u * 0.012, h: u * 0.08 },
        coins: { x: W * 0.58, base: H - u * 0.005, h: u * 0.05 },
      });
    }
    L.u = portrait ? Math.min(W * 1.9, H) : Math.min(H, W * 0.62);
    layoutScroll();
  }

  // ---------- formulas on canvas ----------
  function formulaParts(f) { return [...f.matchAll(/([A-Z][a-z]?)(\d*)/g)].map((m) => [m[1], m[2]]); }
  function setFormulaFont(scale, subscript = false) {
    if (subscript) g.font = `${WT[600]} ${TYPE_SUBSCRIPT * scale}px ${FONT}`;
    else g.font = `${WT[600]} ${TYPE_FORMULA * scale}px ${FONT}`;
  }
  function formulaWidth(f, size) {
    const scale = size / TYPE_REFERENCE;
    setFormulaFont(scale);
    let w = 0;
    for (const [el, n] of formulaParts(f)) {
      w += g.measureText(el).width;
      if (n) {
        setFormulaFont(scale, true);
        w += g.measureText(n).width + 1;
        setFormulaFont(scale);
      }
    }
    return w;
  }
  function drawFormula(f, x, y, size, color) {
    const formulaScale = size / TYPE_REFERENCE;
    g.fillStyle = color; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    for (const [el, n] of formulaParts(f)) {
      setFormulaFont(formulaScale); g.fillText(el, x, y); x += g.measureText(el).width;
      if (n) { setFormulaFont(formulaScale, true); g.fillText(n, x + 0.5, y + size * 0.2); x += g.measureText(n).width + 1; }
    }
    return x;
  }
  const sub = (f) => f.replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[d]);

  // ---------- scene state the view shows (old order during a cinematic) ----------
  let show = null;          // state drawn this frame
  let cine = null;          // { kind, t0, dur, prev, ev }
  let cast = {};            // poses and timers
  const fx = [];            // particles
  let shake = 0, flash = 0, hitstop = 0;
  const tween = new Map();
  const ease = (key, target, k = 0.16) => {
    const v = tween.has(key) ? tween.get(key) : target;
    const n = FAST || reduced() ? target : v + (target - v) * k;
    tween.set(key, n); return n;
  };
  // Presentation randomness is reseeded from the rules step, so one replay always draws the same frames.
  let vs = 1;
  const vr = () => { vs = (vs + 0x6D2B79F5) | 0; let x = Math.imul(vs ^ (vs >>> 15), 1 | vs); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  // Reduced motion: oscillations stop and each staged moment shows one held frame of its outcome.
  const HOLD = { deliver: 2100, short: 2100, misfire: 400, walkout: 600 };
  const cel = (now) => (cine ? (reduced() ? HOLD[cine.kind] ?? 0 : now - cine.t0) : 0);

  function layoutScroll() {
    // Measure the equation so dials sit exactly under each coefficient.
    const S = show || K.S; if (!S) return;
    const o = D.cur(S), rx = D.RX[o.rx], sp = D.species(rx);
    const sc = L.scroll;
    let size = L.portrait ? Math.min(TYPE_SCROLL_TALL, sc.w / 15) : Math.min(TYPE_SCROLL_WIDE, sc.h * 0.34);
    const dial = size * 1.25, gap = size * 0.55;
    const pieces = [];
    let w = 0;
    for (let i = 0; i < sp.length; i++) {
      if (i > 0) { const sym = i === rx.in.length ? '→' : '+'; setFormulaFont(size / TYPE_REFERENCE); const sw = g.measureText(sym).width + gap * 2; pieces.push({ sym, w: sw }); w += sw; }
      const fw = formulaWidth(sp[i], size);
      pieces.push({ i, f: sp[i], fw, w: dial + gap * 0.5 + fw }); w += dial + gap * 0.5 + fw;
    }
    const scale = Math.min(1, (sc.w * 0.86) / w);
    size *= scale;
    const cy = sc.y + sc.h * 0.5;
    let x = sc.x - (w * scale) / 2;
    sc.size = size; sc.cy = cy; sc.pieces = [];
    for (const p of pieces) {
      const pw = p.w * scale;
      sc.pieces.push({ ...p, x, pw, dial: dial * scale, fw: (p.fw || 0) * scale });
      x += pw;
    }
  }

  // ---------- drawing helpers ----------
  function drawImg(key, cx, base, h, { flip = false, alpha = 1, rot = 0, sx = 1, sy = 1 } = {}) {
    const im = IMG[key]; if (!ok(im)) return null;
    const w = (h * im.naturalWidth) / im.naturalHeight;
    g.save(); g.globalAlpha *= alpha; g.translate(cx, base); g.rotate(rot); g.scale((flip ? -1 : 1) * sx, sy);
    g.drawImage(im, -w / 2, -h, w, h); g.restore();
    return { w, h };
  }
  function roundRect(x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
  function brass(x, y, r) {
    const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    gr.addColorStop(0, col('dial-hi')); gr.addColorStop(0.55, col('brass-deep')); gr.addColorStop(1, col('dial-lo'));
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = col('dial-rim'); g.lineWidth = Math.max(1, r * 0.08); g.stroke();
  }
  function atom(x, y, r, el) {
    const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.15, x, y, r);
    gr.addColorStop(0, col('atom-glint')); gr.addColorStop(0.35, ATOM[el]); gr.addColorStop(1, shade(ATOM[el], -0.45));
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16), f = (v) => Math.max(0, Math.min(255, Math.round(v + (k < 0 ? v * k : (255 - v) * k))));
    return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  }
  function molecule(f, x, y, r, rot = 0) {
    const atoms = atomsList(f);
    if (atoms.length === 1) { atom(x, y, r * 1.05, atoms[0]); return; }
    // Heaviest atom in the middle, the rest around it.
    const order = atoms.slice().sort((a, b) => D.MASS[b] - D.MASS[a]);
    const centre = order[0], ring = order.slice(1);
    ring.forEach((el, i) => {
      const a = rot + (i / ring.length) * Math.PI * 2;
      const rr = D.MASS[el] < 2 ? r * 0.55 : r * 0.78;
      atom(x + Math.cos(a) * r * 0.85, y + Math.sin(a) * r * 0.85, rr, el);
    });
    atom(x, y, r, centre);
  }
  const hash = (n) => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };

  // ---------- world ----------
  // The room itself is the #world background (CSS, never redrawn). Only the bench top is copied onto
  // the canvas, in front of the characters, from a cache scaled once per resize.
  let benchCache = null;
  function drawBench() {
    const im = IMG[L.bg.key]; if (!ok(im)) return;
    const dpr = canvas.width / L.W, sy = L.bg.bench - 2, sh = L.bg.ih - sy;
    const top = L.dy + sy * L.s, key = `${L.bg.key}:${canvas.width}x${canvas.height}`;
    if (!benchCache || benchCache.key !== key) {
      const c = document.createElement('canvas');
      c.width = canvas.width; c.height = Math.max(1, Math.ceil((L.H - top) * dpr));
      c.getContext('2d').drawImage(im, 0, sy, L.bg.iw, sh, L.dx * dpr, 0, L.bg.iw * L.s * dpr, sh * L.s * dpr);
      benchCache = { key, c, top };
    }
    g.drawImage(benchCache.c, 0, benchCache.top, L.W, benchCache.c.height / dpr);
  }
  function drawStoveGlow(now, S) {
    const st = L.stove;
    const firing = cine && cine.kind !== 'walkout' ? Math.max(0, 1 - Math.abs(cel(now) / 900 - 0.6)) : 0;
    const flick = 0.75 + 0.12 * Math.sin(now / 130) + 0.08 * Math.sin(now / 47) + firing * 0.9 + (cast.stoke > performance.now() ? 0.4 : 0);
    const gr = g.createRadialGradient(st.x, st.y, 0, st.x, st.y, st.r * 4.2);
    gr.addColorStop(0, rgba('fire-glow', 0.32 * flick)); gr.addColorStop(1, rgba('fire-glow-edge', 0));
    g.globalCompositeOperation = 'lighter'; g.fillStyle = gr; g.fillRect(st.x - st.r * 5, st.y - st.r * 5, st.r * 10, st.r * 10);
    g.globalCompositeOperation = 'source-over';
    // Embers are a pure function of time: each rises on its own loop.
    if (!reduced()) {
      g.fillStyle = col('ember');
      for (let i = 0; i < 10; i++) {
        const per = 1400 + 800 * hash(i + 11), tt = now + per * hash(i + 23), ph = (tt % per) / per, cyc = Math.floor(tt / per);
        const ex = st.x + (hash(i * 13 + cyc * 7) - 0.5) * st.r * 1.7 + Math.sin(ph * 6 + i) * st.r * 0.12;
        const ey = st.y - ph * st.r * (2.4 + firing * 2);
        g.globalAlpha = (1 - ph) * 0.9; g.beginPath(); g.arc(ex, ey, 1.4 + 2.2 * hash(i + 5), 0, Math.PI * 2); g.fill();
      }
      g.globalAlpha = 1;
    }
  }

  function drawScroll(S, now) {
    const sc = L.scroll; if (!sc.pieces) return;
    const o = D.cur(S), rx = D.RX[o.rx];
    const x0 = sc.x - sc.w / 2, y0 = sc.y, w = sc.w, h = sc.h;
    // parchment with rolled brass rods
    g.save();
    g.shadowColor = rgba('umber-shadow', .45); g.shadowBlur = 18; g.shadowOffsetY = 6;
    const pg = g.createLinearGradient(0, y0, 0, y0 + h);
    pg.addColorStop(0, col('scroll-hi')); pg.addColorStop(0.5, col('parch-mid')); pg.addColorStop(1, col('scroll-lo'));
    g.fillStyle = pg; roundRect(x0 + 10, y0, w - 20, h, 6); g.fill(); g.restore();
    g.strokeStyle = rgba('walnut', .35); g.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(x0 + 24, y0 + h * (0.12 + i * 0.38)); g.bezierCurveTo(x0 + w * 0.3, y0 + h * (0.1 + i * 0.38), x0 + w * 0.7, y0 + h * (0.16 + i * 0.38), x0 + w - 24, y0 + h * (0.12 + i * 0.38)); g.stroke(); }
    for (const rx0 of [x0 + 2, x0 + w - 18]) {
      const rg = g.createLinearGradient(rx0, 0, rx0 + 16, 0); rg.addColorStop(0, col('bronze')); rg.addColorStop(0.45, col('rod-hi')); rg.addColorStop(1, col('dial-lo'));
      g.fillStyle = rg; roundRect(rx0, y0 - 6, 16, h + 12, 6); g.fill();
    }
    const bal = D.balanced(S);
    for (const p of sc.pieces) {
      if (p.sym) {
        setFormulaFont(sc.size / TYPE_REFERENCE); g.fillStyle = col('ink-warm'); g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(p.sym, p.x + p.pw / 2, sc.cy); continue;
      }
      const dx = p.x + p.dial / 2, r = p.dial * 0.46;
      const bump = ease(`dial${p.i}`, S.coef[p.i]);
      brass(dx, sc.cy, r);
      g.save(); g.translate(dx, sc.cy); g.rotate((bump - S.coef[p.i]) * 0.9);
      g.fillStyle = col('ink'); g.font = `${WT[700]} ${TYPE_DIAL * r / TYPE_REFERENCE}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(String(S.coef[p.i]), 0, r * 0.06); g.restore();
      if (!o.locked) {
        const ar = r * 0.42;
        for (const [dy, up] of [[-r - ar * 1.1, true], [r + ar * 1.1, false]]) {
          g.fillStyle = (up ? S.coef[p.i] < D.MAXC : S.coef[p.i] > 1) ? col('arrow') : rgba('arrow', .3);
          g.beginPath(); const yy = sc.cy + dy;
          if (up) { g.moveTo(dx, yy - ar * 0.7); g.lineTo(dx + ar, yy + ar * 0.5); g.lineTo(dx - ar, yy + ar * 0.5); }
          else { g.moveTo(dx, yy + ar * 0.7); g.lineTo(dx + ar, yy - ar * 0.5); g.lineTo(dx - ar, yy - ar * 0.5); }
          g.fill();
        }
      }
      const isGoal = p.i === rx.goal;
      drawFormula(p.f, p.x + p.dial + (p.pw - p.dial - p.fw) / 2, sc.cy + sc.size * 0.34, sc.size, isGoal ? col('wine') : col('ink-warm'));
      if (isGoal) { g.strokeStyle = rgba('wine', .55); g.lineWidth = 2; g.beginPath(); g.moveTo(p.x + p.dial + 2, sc.cy + sc.size * 0.62); g.lineTo(p.x + p.pw - 2, sc.cy + sc.size * 0.62); g.stroke(); }
    }
    if (o.locked) {
      // wax seal: the house recipe is already balanced
      const sx = x0 + w - 44, sy = y0 + h - 16;
      g.fillStyle = col('wine'); g.beginPath(); g.arc(sx, sy, 14, 0, Math.PI * 2); g.fill();
      g.strokeStyle = col('tick'); g.lineWidth = 2; g.beginPath(); g.moveTo(sx - 6, sy); g.lineTo(sx - 1, sy + 5); g.lineTo(sx + 7, sy - 5); g.stroke();
    } else if (bal) {
      const glow = 0.5 + 0.5 * Math.sin(now / 300);
      g.strokeStyle = rgba('verdigris', 0.45 + glow * 0.4); g.lineWidth = 3; roundRect(x0 + 12, y0 + 2, w - 24, h - 4, 6); g.stroke();
    }
  }

  function tallies(S) {
    const o = D.cur(S), rx = D.RX[o.rx], sp = D.species(rx);
    const left = {}, right = {};
    sp.forEach((f, i) => {
      for (const [e, n] of Object.entries(D.F[f])) {
        const k = n * S.coef[i];
        if (i < rx.in.length) left[e] = (left[e] || 0) + k; else right[e] = (right[e] || 0) + k;
      }
    });
    const els = D.EL.filter((e) => left[e] || right[e]);
    return { left, right, els };
  }
  function drawScale(S, now) {
    const sc = L.scale, { left, right, els } = tallies(S);
    const tilt = D.beamTilt(S);
    const ang = ease('beam', tilt, 0.08) + (reduced() ? 0 : Math.sin(now / 700) * 0.006);
    const st = drawImg('scale-stand', sc.x, sc.base, sc.h);
    if (!st) return;
    const pivot = { x: sc.x, y: sc.base - sc.h * 0.905 };
    const bw = sc.h * 1.15, bh = bw * 137 / 414;
    const half = bw * 0.43;
    const ends = [-1, 1].map((d) => ({ x: pivot.x + Math.cos(ang) * half * d, y: pivot.y + Math.sin(ang) * half * d + bh * 0.28 }));
    // pans hang below the hooks
    const ph = sc.h * 0.62, pw = ph * 288 / 351;
    ends.forEach((e, k) => {
      drawImg('scale-pan', e.x, e.y + ph, ph);
      const side = k === 0 ? left : right, other = k === 0 ? right : left;
      // element tallies sit in the pan
      const chipR = Math.max(9, sc.h * 0.05);
      const n = els.length, span = Math.min(pw * 0.8, n * chipR * 2.4);
      els.forEach((el, j) => {
        const cx = e.x - span / 2 + (j + 0.5) * (span / n), cy = e.y + ph * 0.8;
        atom(cx, cy, chipR, el);
        const match = (side[el] || 0) === (other[el] || 0);
        g.font = `${WT[700]} ${TYPE_CHIP_SYMBOL * chipR / TYPE_REFERENCE}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = ['H', 'Mg', 'Al'].includes(el) ? col('ink-warm') : col('chip-text'); g.fillText(el, cx, cy + 1);
        g.font = `${WT[700]} ${TYPE_CHIP_COUNT * chipR / TYPE_REFERENCE}px ${FONT}`;
        g.lineWidth = 4; g.strokeStyle = rgba('count-outline', .85); const txt = String(side[el] || 0);
        g.strokeText(txt, cx, cy - chipR * 1.75); g.fillStyle = match ? col('mint') : col('rose'); g.fillText(txt, cx, cy - chipR * 1.75);
      });
    });
    g.save(); g.translate(pivot.x, pivot.y); g.rotate(ang);
    const im = IMG['scale-beam']; if (ok(im)) g.drawImage(im, -bw / 2, -bh * 0.52, bw, bh);
    g.restore();
    if (Math.abs(tilt) < 1e-6 && !D.cur(S).locked) {
      const a = 0.35 + 0.25 * Math.sin(now / 260);
      g.fillStyle = rgba('mint', a); g.beginPath(); g.arc(pivot.x, pivot.y, sc.h * 0.06, 0, Math.PI * 2); g.fill();
    }
  }

  function drawJar(i, S, now) {
    const o = D.cur(S), rx = D.RX[o.rx]; if (i >= rx.in.length) return;
    const j = L.jars[i], f = rx.in[i];
    const h = j.h, w = h * 0.66, x0 = j.x - w / 2, y0 = j.base - h;
    const press = cast[`jar${i}`] > now ? 1 - (cast[`jar${i}`] - now) / 260 : 1;
    const lift = Math.sin(Math.min(1, press) * Math.PI) * h * 0.06;
    g.save(); g.translate(0, -lift);
    g.fillStyle = rgba('jar-shadow', .35); g.beginPath(); g.ellipse(j.x, j.base + 2 + lift, w * 0.55, h * 0.05, 0, 0, Math.PI * 2); g.fill();
    // contents
    const full = o.stock[i] ? S.stock[i] / o.stock[i] : 0;
    const lvl = ease(`jar${i}lvl`, full, 0.12);
    const ch = (h * 0.68) * lvl;
    g.save(); roundRect(x0 + w * 0.08, y0 + h * 0.2, w * 0.84, h * 0.76, w * 0.14); g.clip();
    const cg = g.createLinearGradient(x0, 0, x0 + w, 0); cg.addColorStop(0, shade(LIQ[f], -0.25)); cg.addColorStop(0.5, LIQ[f]); cg.addColorStop(1, shade(LIQ[f], -0.35));
    g.fillStyle = cg; g.fillRect(x0, j.base - ch - h * 0.04, w, ch + h);
    for (let k = 0; k < 7; k++) { const px = x0 + w * (0.2 + 0.6 * hash(k + i * 31)), py = j.base - h * 0.06 - ch * hash(k * 7 + i); if (py > j.base - ch - h * 0.04) atom(px, py, w * 0.05, atomsList(f)[0]); }
    g.restore();
    // glass
    g.strokeStyle = rgba('glass-rim', .75); g.lineWidth = Math.max(1.5, w * 0.03);
    roundRect(x0 + w * 0.08, y0 + h * 0.2, w * 0.84, h * 0.76, w * 0.14); g.stroke();
    g.fillStyle = rgba('glass-tint', .12); g.fill();
    g.strokeStyle = rgba('white', .55); g.lineWidth = w * 0.05; g.beginPath(); g.moveTo(x0 + w * 0.2, y0 + h * 0.3); g.lineTo(x0 + w * 0.2, y0 + h * 0.8); g.stroke();
    // cork and brass band
    const cg2 = g.createLinearGradient(0, y0 + h * 0.06, 0, y0 + h * 0.2); cg2.addColorStop(0, col('cork-hi')); cg2.addColorStop(1, col('cork-lo'));
    g.fillStyle = cg2; roundRect(x0 + w * 0.24, y0 + h * 0.06, w * 0.52, h * 0.15, 4); g.fill();
    g.fillStyle = col('brass-deep'); g.fillRect(x0 + w * 0.12, y0 + h * 0.19, w * 0.76, h * 0.04);
    // parchment label with the formula
    const lw = w * 0.8, lh = h * 0.26, ly = y0 + h * 0.46;
    g.fillStyle = col('label'); roundRect(j.x - lw / 2, ly, lw, lh, 4); g.fill();
    g.strokeStyle = rgba('walnut', .6); g.lineWidth = 1; g.stroke();
    const fs = Math.min(lh * 0.62, lw / (f.length * 0.62 + 0.5));
    const fw = formulaWidth(f, fs);
    drawFormula(f, j.x - fw / 2, ly + lh * 0.64, fs, col('ink-warm'));
    // stock left · price, with a small coin instead of a currency sign
    const ps = Math.max(TYPE_STOCK_MIN, TYPE_STOCK * lh / TYPE_REFERENCE), pt = `${S.stock[i]} · ${D.PRICE[f]}`;
    g.font = `${WT[600]} ${ps}px ${FONT}`; g.fillStyle = rgba('ink-warm', .8); g.textAlign = 'center';
    const pw = g.measureText(pt).width, py = ly + lh + lh * 0.42;
    g.fillText(pt, j.x - ps * 0.35, py);
    g.fillStyle = col('coin'); g.beginPath(); g.arc(j.x - ps * 0.35 + pw / 2 + ps * 0.45, py - ps * 0.32, ps * 0.32, 0, Math.PI * 2); g.fill();
    g.strokeStyle = col('bronze'); g.lineWidth = 1; g.stroke();
    g.restore();
  }

  function flaskContents(S) {
    const o = D.cur(S), rx = D.RX[o.rx];
    const mols = [];
    rx.in.forEach((f, i) => { for (let k = 0; k < S.poured[i]; k++) mols.push({ f, id: i * 100 + k }); });
    return mols;
  }
  function drawFlask(S, now) {
    const fl = L.flask, r = fl.r, cx = fl.x, cy = fl.y;
    const shakeF = cine && (cine.kind === 'deliver' || cine.kind === 'short') ? Math.max(0, Math.sin(Math.min(1, cel(now) / 1500) * Math.PI)) : 0;
    const jig = reduced() ? 0 : shakeF * r * 0.03 * Math.sin(now / 25);
    g.save(); g.translate(jig, 0);
    // shadow + stand ring
    g.fillStyle = rgba('flask-shadow', .4); g.beginPath(); g.ellipse(cx, cy + r * 0.98, r * 0.85, r * 0.16, 0, 0, Math.PI * 2); g.fill();
    // glow from the stove behind
    const gw = g.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 1.5);
    gw.addColorStop(0, rgba('flask-glow', 0.18 + shakeF * 0.4)); gw.addColorStop(1, rgba('flask-glow', 0));
    g.fillStyle = gw; g.beginPath(); g.arc(cx, cy, r * 1.5, 0, Math.PI * 2); g.fill();
    const neckW = r * 0.36, neckH = r * 1.05;
    const path = () => {
      g.beginPath();
      const a = Math.asin(neckW / 2 / r);
      g.moveTo(cx - neckW / 2, cy - r * Math.cos(a) - neckH);
      g.lineTo(cx - neckW / 2, cy - r * Math.cos(a));
      g.arc(cx, cy, r, -Math.PI / 2 - a, -Math.PI / 2 + a, true);
      g.lineTo(cx + neckW / 2, cy - r * Math.cos(a) - neckH);
      g.closePath();
    };
    // liquid
    const mols = cine && cine.prev ? flaskContents(cine.prev) : flaskContents(S);
    const prog = cine && (cine.kind === 'deliver' || cine.kind === 'short') ? Math.min(1, cel(now) / 1600) : 0;
    const level = ease('flaskLvl', Math.min(0.9, mols.length / 16) * (1 - Math.max(0, prog - 0.6) * 2.2));
    g.save(); path(); g.clip();
    const gl = g.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r * 1.05);
    gl.addColorStop(0, rgba('glass-hi', .10)); gl.addColorStop(0.75, rgba('glass-mid', .22)); gl.addColorStop(1, rgba('glass-fire', .35));
    g.fillStyle = gl; g.fillRect(cx - r * 1.1, cy - r * 2.4, r * 2.2, r * 3.5);
    if (level > 0.01) {
      const top = cy + r - level * r * 2;
      const lg = g.createLinearGradient(0, top, 0, cy + r);
      const tint = mixColors(mols.map((m) => LIQ[m.f]));
      lg.addColorStop(0, shade(tint, 0.25)); lg.addColorStop(1, shade(tint, -0.3));
      g.fillStyle = lg; g.globalAlpha = 0.78;
      g.beginPath(); g.moveTo(cx - r, top);
      for (let x = -r; x <= r; x += r / 8) g.lineTo(cx + x, top + Math.sin(now / 300 + x / 10) * r * 0.025);
      g.lineTo(cx + r, cy + r * 1.1); g.lineTo(cx - r, cy + r * 1.1); g.fill(); g.globalAlpha = 1;
    }
    // molecules
    const mr = r * 0.12;
    const goal = cine && cine.ev && cine.ev.goalF;
    mols.forEach((m, k) => {
      const a = hash(m.id + 7) * Math.PI * 2, d = Math.sqrt(hash(m.id + 3)) * r * 0.66;
      let x = cx + Math.cos(a) * d, y = cy + r * 0.25 + Math.sin(a) * d * 0.6 + Math.sin(now / 500 + k) * r * 0.03;
      let f = m.f;
      if (prog > 0) {
        const left = cine.ev.leftIds && cine.ev.leftIds.has(m.id);
        if (!left) { const k2 = Math.min(1, prog * 1.6); x += (cx - x) * k2 * 0.7; y += (cy - y) * k2 * 0.7; if (prog > 0.45) f = goal; }
        else if (prog > 0.5) { g.strokeStyle = rgba('alarm', 0.6 + 0.4 * Math.sin(now / 90)); g.lineWidth = 2; g.beginPath(); g.arc(x, y, mr * 1.9, 0, Math.PI * 2); g.stroke(); }
        if (!left && prog > 0.75) return;
      }
      molecule(f, x, y, mr, now / 1500 + k);
    });
    g.restore();
    // glass body
    path();
    g.strokeStyle = rgba('ink', .92); g.lineWidth = Math.max(3, r * 0.045); g.stroke();
    g.strokeStyle = rgba('flask-rim', .85); g.lineWidth = Math.max(1.5, r * 0.02); g.stroke();
    g.strokeStyle = rgba('white', .6); g.lineWidth = r * 0.06; g.lineCap = 'round';
    g.beginPath(); g.arc(cx, cy, r * 0.78, Math.PI * 1.08, Math.PI * 1.38); g.stroke();
    g.beginPath(); g.moveTo(cx - neckW * 0.25, cy - r * 1.05 - neckH * 0.8); g.lineTo(cx - neckW * 0.25, cy - r * 1.05); g.stroke(); g.lineCap = 'butt';
    // rim
    g.fillStyle = col('brass-deep'); roundRect(cx - neckW * 0.62, cy - r * Math.cos(Math.asin(neckW / 2 / r)) - neckH - r * 0.06, neckW * 1.24, r * 0.1, 3); g.fill();
    // brass tripod ring
    g.strokeStyle = col('bronze'); g.lineWidth = r * 0.07; g.beginPath(); g.ellipse(cx, cy + r * 0.86, r * 0.62, r * 0.12, 0, 0, Math.PI); g.stroke();
    g.restore();
    // bubbles
    // Bubbles are a pure function of time too.
    if (!reduced() && (mols.length || shakeF) && level > 0.02) {
      const top = cy + r - level * r * 2, bot = cy + r * 0.85;
      g.strokeStyle = rgba('white', .8); g.lineWidth = 1.2;
      for (let i = 0; i < 6 + Math.round(shakeF * 10); i++) {
        const per = 700 + 700 * hash(i + 41) - shakeF * 300, tt = now + per * hash(i + 3), ph = (tt % per) / per, cyc = Math.floor(tt / per);
        const bx = cx + (hash(i * 17 + cyc * 5) - 0.5) * r * 1.1, by = bot - ph * (bot - top);
        g.globalAlpha = 1 - ph * 0.6; g.beginPath(); g.arc(bx, by, 2 + 3 * hash(i + 9), 0, Math.PI * 2); g.stroke();
      }
      g.globalAlpha = 1;
    }
  }
  function mixColors(list) {
    if (!list.length) return col('flask-empty');
    let r = 0, gg = 0, b = 0;
    for (const h of list) { const n = parseInt(h.slice(1), 16); r += n >> 16; gg += (n >> 8) & 255; b += n & 255; }
    const k = list.length; return `#${[r / k, gg / k, b / k].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
  }

  function drawGauge(S, now) {
    const gg = L.gauge, o = D.cur(cine && cine.prev ? cine.prev : S);
    // pipe from the gauge to the flask neck, behind the dial
    g.strokeStyle = col('pipe'); g.lineWidth = gg.r * 0.22; g.beginPath(); g.moveTo(gg.x - gg.r, gg.y); g.lineTo(L.flask.x + L.flask.r * 0.2, gg.y); g.stroke();
    brass(gg.x, gg.y, gg.r);
    g.fillStyle = col('gauge-face'); g.beginPath(); g.arc(gg.x, gg.y, gg.r * 0.78, 0, Math.PI * 2); g.fill();
    g.strokeStyle = col('wine'); g.lineWidth = gg.r * 0.12; g.beginPath(); g.arc(gg.x, gg.y, gg.r * 0.62, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * o.yield / 100)); g.stroke();
    const a = Math.PI * (0.75 + 1.5 * ease('gauge', o.yield / 100, 0.1)) + (reduced() ? 0 : Math.sin(now / 90) * 0.01);
    g.strokeStyle = col('ink'); g.lineWidth = gg.r * 0.08; g.beginPath(); g.moveTo(gg.x, gg.y); g.lineTo(gg.x + Math.cos(a) * gg.r * 0.66, gg.y + Math.sin(a) * gg.r * 0.66); g.stroke();
    g.fillStyle = col('ink'); g.font = `${WT[700]} ${TYPE_YIELD * gg.r / TYPE_REFERENCE}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = Math.max(3, gg.r * 0.1); g.strokeStyle = col('gauge-face'); g.lineJoin = 'round';
    g.strokeText(`${o.yield}%`, gg.x, gg.y + gg.r * 0.42); g.fillText(`${o.yield}%`, gg.x, gg.y + gg.r * 0.42);
  }

  function drawBottle(S, now) {
    const b = L.bottle;
    const view = cine && cine.prev ? cine.prev : S, o = D.cur(view);
    const fillTo = cine && cine.ev && cine.ev.actual !== undefined ? Math.min(1.15, cine.ev.actual / o.target) * Math.max(0, Math.min(1, (cel(performance.now()) - 1250) / 700)) : 0;
    const lvl = ease('bottle', fillTo, 0.2);
    const bh = b.h, bw = bh * 253 / 378;
    drawImg('bottle', b.x, b.base, bh, { alpha: 0.95 });
    if (lvl > 0.01) {
      const top = b.base - bh * 0.08 - bh * 0.6 * Math.min(1.1, lvl);
      const rxo = D.RX[o.rx], tint = PROD[D.species(rxo)[rxo.goal]] || col('order-default');
      g.save(); g.globalAlpha = 0.82; g.fillStyle = tint;
      roundRect(b.x - bw * 0.34, top, bw * 0.68, b.base - bh * 0.07 - top, 10); g.fill();
      g.globalAlpha = 0.5; g.fillStyle = col('white'); g.fillRect(b.x - bw * 0.34, top, bw * 0.68, 3); g.restore();
    }
    // order line: the target the customer is paying for
    const ly = b.base - bh * 0.08 - bh * 0.6;
    g.strokeStyle = col('wine'); g.lineWidth = 3; g.setLineDash([6, 4]); g.beginPath(); g.moveTo(b.x - bw * 0.46, ly); g.lineTo(b.x + bw * 0.46, ly); g.stroke(); g.setLineDash([]);
    const gf = D.species(D.RX[o.rx])[D.RX[o.rx].goal];
    const targetSize = Math.max(TYPE_TARGET_MIN, TYPE_TARGET * bh / TYPE_REFERENCE), txt = `${o.target}`;
    g.font = `${WT[700]} ${targetSize}px ${FONT}`; const tw = g.measureText(txt).width + 6;
    const fw = formulaWidth(gf, targetSize);
    const lx = b.x - bw * 0.46 - tw - fw - 14;
    g.fillStyle = rgba('parchment', .94); roundRect(lx, ly - targetSize * 0.8, tw + fw + 12, targetSize * 1.6, 5); g.fill();
    g.fillStyle = col('wine'); g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(txt, lx + 5, ly);
    drawFormula(gf, lx + 5 + tw, ly + targetSize * 0.33, targetSize, col('wine'));
  }

  function drawLever(S, now) {
    const lv = L.lever;
    const e = cine ? cel(now) : cast.pull ? now - cast.pull : 1e9;
    const pull = e >= 0 && e < 700 ? Math.sin(e / 700 * Math.PI) : 0;
    const h = lv.h;
    const im = IMG.lever; if (!ok(im)) return;
    const w = h * 318 / 357;
    // plate stays, the handle swings: draw whole sprite rotated around the hub
    g.save(); g.translate(lv.x - w * 0.15, lv.base - h * 0.4); g.rotate(pull * 0.9);
    g.drawImage(im, -w * 0.35, -h * 0.6, w, h); g.restore();
  }

  function drawCandle(S, now) {
    const cd = L.candle, o = D.cur(S);
    const frac = Math.max(0, S.patience) / o.patience;
    const fh = ease('candle', frac, 0.1);
    const h = cd.h, w = h * 0.32, wax = h * 0.15 + h * 0.75 * fh;
    g.fillStyle = col('brass-deep'); g.beginPath(); g.ellipse(cd.x, cd.base, w * 1.3, h * 0.07, 0, 0, Math.PI * 2); g.fill();
    const wg = g.createLinearGradient(cd.x - w / 2, 0, cd.x + w / 2, 0); wg.addColorStop(0, col('candle-lo')); wg.addColorStop(0.5, col('candle-hi')); wg.addColorStop(1, col('candle-edge'));
    g.fillStyle = wg; roundRect(cd.x - w / 2, cd.base - wax, w, wax, 3); g.fill();
    const low = frac < 0.3;
    const fl = 1 + (reduced() ? 0 : Math.sin(now / 70) * 0.12 + Math.sin(now / 23) * 0.05);
    const fy = cd.base - wax;
    const gr = g.createRadialGradient(cd.x, fy - h * 0.1, 0, cd.x, fy - h * 0.1, h * 0.5);
    gr.addColorStop(0, low ? rgba('flame-low-glow', .55) : rgba('flame-glow', .5)); gr.addColorStop(1, rgba('flame-glow-edge', 0));
    g.fillStyle = gr; g.beginPath(); g.arc(cd.x, fy - h * 0.1, h * 0.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = low ? col('flame-low') : col('flame'); g.beginPath(); g.ellipse(cd.x, fy - h * 0.09 * fl, w * 0.28, h * 0.1 * fl, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = col('flame-core'); g.beginPath(); g.ellipse(cd.x, fy - h * 0.07, w * 0.12, h * 0.05, 0, 0, Math.PI * 2); g.fill();
    g.font = `${WT[700]} ${Math.max(TYPE_PATIENCE_MIN, TYPE_PATIENCE * h / TYPE_REFERENCE)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'top';
    g.lineWidth = 4; g.strokeStyle = rgba('count-outline-dark', .8); g.strokeText(String(Math.max(0, S.patience)), cd.x, cd.base + h * 0.06);
    g.fillStyle = low ? col('rose') : col('parchment'); g.fillText(String(Math.max(0, S.patience)), cd.x, cd.base + h * 0.06);
  }

  // ---------- cast ----------
  const POSE = { wait: 'idle', joy: 'celebrate', mad: 'fail', work: 'work', boom: 'fail', calm: 'idle', fright: 'react' };
  function setPose(who, pose, ms) {
    const c = cast[who] || (cast[who] = { pose: 'wait', rev: 0 });
    if (c.pose !== pose) { c.pose = pose; c.rev++; }
    c.until = ms ? performance.now() + ms : 0; c.action = cast.lastAction || null;
  }
  function poseOf(who, rest) {
    const c = cast[who] || (cast[who] = { pose: rest, rev: 0 });
    if (c.until && performance.now() > c.until) { c.pose = rest; c.until = 0; c.rev++; }
    return c.pose;
  }
  const actors = [];
  function drawCustomer(S, now) {
    const view = cine && cine.prev ? cine.prev : S, o = D.cur(view);
    const cu = L.cust;
    let slide = ease('custX', cast.custOut ? -1 : 0, 0.07);
    if (cast.custKey !== o.customer + view.order) { cast.custKey = o.customer + view.order; if (!FAST) tween.set('custX', -1); slide = FAST ? 0 : -1; cast.cust = { pose: 'wait', rev: (cast.cust?.rev || 0) + 1 }; }
    const pose = poseOf('cust', 'wait');
    const key = `${o.customer}-${pose}`;
    const bob = reduced() ? 0 : Math.sin(now / 520) * cu.h * 0.006;
    const x = cu.x + slide * L.W * 0.3;
    const hop = pose === 'joy' && !reduced() ? Math.abs(Math.sin(now / 140)) * cu.h * 0.04 : 0;
    const res = drawImg(key, x, cu.base - bob - hop, cu.h, { sy: 1 + bob / cu.h });
    if (res) actors.push({ id: 'customer', role: 'npc', state: POSE[pose], revision: cast.cust.rev, action: cast.cust.action || null, x, y: cu.base - cu.h, height: cu.h });
    cast.custHead = { x, y: cu.base - cu.h * 0.96 };
  }
  function drawAlchemist(S, now) {
    const a = L.alch;
    const pose = poseOf('alch', 'work');
    const bob = reduced() ? 0 : Math.sin(now / 600 + 1) * a.h * 0.006;
    const jolt = pose === 'boom' && !reduced() ? Math.sin(now / 30) * a.h * 0.006 : 0;
    const res = drawImg(`alch-${pose}`, a.x + jolt, a.base - bob, a.h);
    if (res) actors.push({ id: 'alchemist', role: 'player', state: POSE[pose], revision: cast.alch.rev, action: cast.alch.action || null, x: a.x, y: a.base - a.h, height: a.h });
    cast.alchHead = { x: a.x - a.h * 0.05, y: a.base - a.h * 0.94 };
  }
  function drawCat(S, now) {
    const c = L.cat;
    const pose = poseOf('cat', 'calm');
    const breathe = reduced() ? 0 : Math.sin(now / 900) * 0.015;
    const res = drawImg(`cat-${pose}`, c.x, c.base, c.h * (pose === 'fright' ? 1.05 : 1), { sy: 1 + breathe });
    if (res) actors.push({ id: 'cat', role: 'npc', state: POSE[pose], revision: cast.cat.rev, action: cast.cat.action || null, x: c.x, y: c.base - c.h, height: c.h });
  }
  function drawCoins(S, now) {
    const c = L.coins, k = Math.max(0.4, Math.min(1.6, S.coins / Math.max(1, S.rent) * 1.2));
    drawImg('coins', c.x, c.base, c.h * ease('coinPile', k, 0.08));
  }

  // ---------- particles ----------
  function stepFx(dt) {
    for (let i = fx.length - 1; i >= 0; i--) {
      const p = fx[i];
      p.x += p.vx * dt * 0.06; p.y += p.vy * dt * 0.06; p.life -= dt * (p.decay || 0.0009);
      if (p.k === 'coin') p.vy += dt * 0.012;
      if (p.k === 'smoke') { p.r += dt * 0.05; p.vx *= 0.99; p.vy *= 0.99; }
      if (p.k === 'bubble' && p.y < p.top) p.life = 0;
      if (p.life <= 0) fx.splice(i, 1);
    }
    if (fx.length > 400) fx.splice(0, fx.length - 400);
  }
  function drawFx() {
    for (const p of fx) {
      g.globalAlpha = Math.max(0, Math.min(1, p.life));
      if (p.k === 'ember') { g.fillStyle = col('ember'); g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.fill(); }
      else if (p.k === 'bubble') { g.strokeStyle = rgba('white', .8); g.lineWidth = 1.2; g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.stroke(); }
      else if (p.k === 'smoke') { g.fillStyle = p.c || rgba('smoke', .55); g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.fill(); }
      else if (p.k === 'spark') { g.fillStyle = p.c || col('spark'); g.fillRect(p.x - p.r / 2, p.y - p.r / 2, p.r, p.r); }
      else if (p.k === 'coin') { g.fillStyle = col('coin'); g.beginPath(); g.ellipse(p.x, p.y, p.r, p.r * Math.abs(Math.cos(p.life * 9)), 0, 0, Math.PI * 2); g.fill(); g.strokeStyle = col('bronze'); g.lineWidth = 1; g.stroke(); }
      else if (p.k === 'drop') { molecule(p.f, p.x, p.y, p.r, p.life * 4); }
    }
    g.globalAlpha = 1;
  }
  function burst(kind, x, y, n, opts = {}) {
    if (reduced()) return;
    for (let i = 0; i < n; i++) {
      const a = vr() * Math.PI * 2, sp = (opts.speed || 2) * (0.4 + vr());
      fx.push({ k: kind, x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (opts.up || 0), life: 1, r: (opts.r || 4) * (0.6 + vr()), decay: opts.decay, c: opts.c, f: opts.f });
    }
  }

  // ---------- result stamp drawn in the world ----------
  function drawStamp(now) {
    if (!cine || !cine.stamp) return;
    const el = cel(now), k = (el - cine.stampAt) / 380;
    if (k < 0) return;
    const sc = k < 1 ? 1.6 - 0.6 * Math.min(1, k) : 1, alpha = Math.min(1, k * 2) * Math.max(0, Math.min(1, (cine.dur - el) / 400));
    const x = L.flask.x, y = L.flask.y - L.flask.r * 2.05;
    g.save(); g.globalAlpha = alpha; g.translate(x, y); g.rotate(-0.08); g.scale(sc, sc);
    const good = cine.stampGood, txt = cine.stamp;
    const stampSize = Math.max(TYPE_STAMP_MIN, TYPE_STAMP * L.u / TYPE_REFERENCE);
    g.font = `${WT[800]} ${stampSize}px ${FONT}`; const w = g.measureText(txt).width + stampSize * 1.2;
    g.fillStyle = good ? rgba('toast-good', .92) : rgba('toast-bad', .94);
    roundRect(-w / 2, -stampSize * 0.9, w, stampSize * 1.8, 10); g.fill();
    g.strokeStyle = good ? col('verdigris') : col('wine'); g.lineWidth = 4; g.stroke();
    g.fillStyle = good ? col('verdigris') : col('wine'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 0, 2);
    g.restore();
  }

  // ---------- endings staged in the world ----------
  function drawEnding(now) {
    const st = K.api.status();
    if (st === 'playing' || (cine && performance.now() < cine.t0 + cine.dur)) return;
    if (st === 'won') {
      const gr = g.createRadialGradient(L.W / 2, L.H * 0.45, 10, L.W / 2, L.H * 0.45, L.W * 0.7);
      gr.addColorStop(0, rgba('deliver-glow', .45)); gr.addColorStop(1, rgba('deliver-glow', 0));
      g.fillStyle = gr; g.fillRect(0, 0, L.W, L.H);
      if (!reduced() && vr() < 0.35) fx.push({ k: 'coin', x: vr() * L.W, y: -10, vx: (vr() - 0.5) * 0.5, vy: 1, life: 2, r: 7, decay: 0.0004 });
    } else {
      g.fillStyle = rgba('night', .55); g.fillRect(0, 0, L.W, L.H);
      if (!reduced() && vr() < 0.3) fx.push({ k: 'smoke', x: L.flask.x + (vr() - 0.5) * 40, y: L.flask.y - L.flask.r, vx: (vr() - 0.5) * 0.4, vy: -0.8, life: 1.2, r: 10, decay: 0.0006 });
    }
  }

  // ---------- frame ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(64, now - last); last = now;
    if (hitstop > now && !reduced()) { requestAnimationFrame(frame); return; }
    if (cine && now > cine.t0 + cine.dur) endCine();
    show = cine && cine.prev ? cine.prev : K.S;
    const S = K.S, tn = reduced() ? 0 : now;
    actors.length = 0;
    g.save();
    if (shake > 0 && !reduced()) { g.translate(Math.sin(now / 13) * shake * 0.5, Math.cos(now / 17) * shake * 0.5); shake *= 0.86; if (shake < 0.4) shake = 0; }
    g.clearRect(0, 0, L.W, L.H);
    drawStoveGlow(now, S);
    drawCustomer(S, tn);
    drawAlchemist(S, tn);
    drawBench();
    drawScale(show, tn);
    drawGauge(S, tn);
    drawLever(S, tn);
    drawFlask(show, tn);
    drawCandle(show, tn);
    drawCoins(S, tn);
    for (let i = 0; i < 2; i++) drawJar(i, show, tn);
    drawBottle(S, tn);
    drawCat(S, tn);
    drawScroll(show, tn);
    stepFx(dt); drawFx();
    drawStamp(tn);
    drawEnding(tn);
    g.restore();
    if (flash > 0 && !reduced()) { g.fillStyle = rgba('flash', flash); g.fillRect(0, 0, L.W, L.H); flash = Math.max(0, flash - dt * 0.003); }
    if (dirty && L.W) { dirty = false; render(); showEnd(); }
    witness.publish(actors, { mode: 'layered', origin: { x: L.W / 2, y: L.bench }, across: { x: L.W / 2 + 40, y: L.bench }, away: { x: L.W / 2, y: L.bench - 6 }, raised: { x: L.W / 2, y: L.bench - 40 } });
    placeBubbles(now);
    moveLabels(now);
    requestAnimationFrame(frame);
  }
  // The coach prompt bobs and the confirmation rises on the same clock as the canvas.
  // Labels hang above their anchor (or below it with .below); the bob adds to that offset.
  const lift = (el) => (el.classList.contains('below') ? 'translate(-50%, 0)' : 'translate(-50%, -100%)');
  function moveLabels(now) {
    const pr = labels.querySelector('.prompt');
    if (pr) pr.style.transform = reduced() ? '' : `${lift(pr)} translateY(${(-2.5 - 2.5 * Math.cos(now / 190)).toFixed(1)}px)`;
    const cf = labels.querySelector('.confirm');
    if (cf && confirmMsg) {
      const k = (now - confirmMsg.t0) / (confirmMsg.until - confirmMsg.t0);
      const a = reduced() ? 1 : Math.max(0, Math.min(1, k / 0.12, (1 - k) / 0.2));
      const y = reduced() ? 0 : k < 0.12 ? CONFIRM_SINK * (1 - k / 0.12) : k > 0.8 ? -14 * (k - 0.8) / 0.2 : 0;
      cf.style.setProperty('--level', a.toFixed(3)); cf.style.transform = `${lift(cf)} translateY(${y.toFixed(1)}px)`;
    }
  }
  const witness = (() => { let f = null; return { publish(a, d) { f = { actors: a.slice(), depth: d }; }, read() { return f; } }; })();
  window.__GA_LIFE__ = witness.read;

  // ---------- speech ----------
  const bubbleEl = { npc: $('bubble-npc'), alch: $('bubble-alch') };
  const lines = { npc: null, alch: null };
  let serial = 0;
  function say(who, key, vars = {}, ms = 2600, to = null) {
    const id = ++serial;
    const hold = reduced() ? Infinity : FAST ? ms : ms + Math.min(3000, t(key, fmtVars(vars)).length * 40);
    lines[who] = { id, key, vars, until: performance.now() + hold, to, kind: to ? 'exchange' : 'bark' };
    const el = bubbleEl[who];
    el.querySelector('[data-ga-life-line]').innerHTML = rich(t(key, fmtVars(vars)));
    el.dataset.gaLifeSpeech = String(id); el.dataset.speaker = who === 'npc' ? 'customer' : 'alchemist';
    el.dataset.recipient = to || ''; el.dataset.kind = lines[who].kind; el.dataset.exchange = String(id);
    portrait(el.querySelector('canvas'), who);
    placeBubbles(performance.now()); // shown only once it has a speaker to point at
  }
  function fmtVars(v) { return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typeof x === 'number' ? fmtNum(x) : x])); }
  const fmtNum = (x) => (Math.round(x * 100) / 100).toString();
  const rich = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])).replace(/\b([A-Z][a-z]?\d*(?:[A-Z][a-z]?\d*)*)\b/g, (m) => (/\d/.test(m) && /^[A-Z]/.test(m) ? m.replace(/(\d+)/g, '<sub>$1</sub>') : m));
  function portrait(cv, who) {
    const c2 = cv.getContext('2d'); c2.clearRect(0, 0, 64, 64);
    const S = show || K.S, key = who === 'npc' ? `${D.cur(S).customer}-wait` : 'alch-work';
    const im = IMG[key]; if (!ok(im)) return;
    const w = im.naturalWidth, h = im.naturalHeight, side = Math.min(w, h) * 0.55;
    const sx = who === 'npc' ? w * 0.5 - side / 2 : w * 0.42 - side / 2;
    c2.drawImage(im, sx, h * 0.02, side, side, 0, 0, 64, 64);
  }
  function placeBubbles(now) {
    for (const who of ['npc', 'alch']) {
      const el = bubbleEl[who], ln = lines[who];
      if (!ln || now > ln.until) { el.hidden = true; lines[who] = null; continue; }
      const other = lines[who === 'npc' ? 'alch' : 'npc'];
      if (L.portrait && other && other.id > ln.id && now < other.until) { el.hidden = true; continue; }
      const head = who === 'npc' ? cast.custHead : cast.alchHead; if (!head) { el.hidden = true; continue; }
      el.hidden = false;
      const half = el.offsetWidth / 2 + 8;
      const x = Math.max(half, Math.min(L.W - half, head.x));
      el.style.left = `${x}px`; el.style.top = `${Math.max(L.hudH + el.offsetHeight + 4, head.y)}px`;
      el.style.setProperty('--tail', `${head.x - x}px`);
    }
  }
  for (const who of ['npc', 'alch']) bubbleEl[who].querySelector('.skip').addEventListener('click', () => { lines[who] = null; bubbleEl[who].hidden = true; });

  // ---------- hotspots, prompts, HUD ----------
  const nameOf = (f) => { const k = `name.${f}`; try { return t(k); } catch { return sub(f); } };
  function coach(S) {
    // One prompt: the next useful step, shown while the player is still learning.
    const o = D.cur(S); if (K.api.status() !== 'playing' || cine) return null;
    if (!['teach', 'balance'].includes(o.beat)) return null;
    const rx = D.RX[o.rx];
    if (!D.balanced(S)) return { id: null, key: 'prompt.dial', near: 'scroll' };
    const { need } = D.plan(o);
    let best = -1, frac = 2;
    rx.in.forEach((_, i) => { const fr = S.poured[i] / need[i]; if (S.poured[i] < need[i] && fr < frac) { frac = fr; best = i; } });
    if (best >= 0) return { id: `pour-${best}`, key: 'prompt.pour', vars: { f: sub(rx.in[best]) } };
    return { id: 'fire', key: 'prompt.fire' };
  }
  function anchor(a, S) {
    const o = D.cur(S), [kind, arg] = a.id.split('-'), i = Number(arg);
    if (kind === 'pour') { const j = L.jars[i]; return { x: j.x, y: j.base - j.h * 0.5, w: j.h * 0.7, h: j.h, label: t('label.pour') }; }
    if (kind === 'up' || kind === 'down') {
      const p = L.scroll.pieces?.find((q) => q.i === i); if (!p) return null;
      const r = p.dial * 0.46, dx = p.x + p.dial / 2;
      const yy = L.scroll.cy + (kind === 'up' ? -r * 1.1 : r * 1.1);
      const sz = Math.max(30, r * 1.3);
      return { x: dx, y: yy, w: sz * 1.4, h: sz, label: '' };
    }
    if (kind === 'fire') { const lv = L.lever; return { x: lv.x, y: lv.base - lv.h * 0.5, w: lv.h * 0.95, h: lv.h, label: t('label.fire') }; }
    if (a.idle) { const st = L.stove; return { x: st.x, y: st.y, w: st.r * 2.2, h: st.r * 1.6, label: t('label.wait') }; }
    return null;
  }
  function render() {
    const S = K.S, o = D.cur(S), rx = D.RX[o.rx], sp = D.species(rx);
    layoutScroll();
    labels.replaceChildren();
    const busy = !!cine && !FAST;
    // Hotspots are kept across renders (same element per action), so hover and focus survive a step.
    const keep = new Map([...hotspots.children].map((el) => [el.dataset.gaAction, el]));
    const live = [];
    for (const a of K.api.legalActions()) {
      const p = anchor(a, S); if (!p) continue;
      let b = keep.get(a.id);
      if (!b) { b = document.createElement('button'); b.type = 'button'; b.dataset.gaAction = a.id; }
      b.className = `hotspot ${a.type}`;
      const [kind, arg] = a.id.split('-'), f = sp[Number(arg)];
      b.setAttribute('aria-label', t(`action.${kind === 'pour' ? 'pour' : kind}`, { f: f ? sub(f) : '' }));
      Object.assign(b.style, { left: `${p.x - p.w / 2}px`, top: `${p.y - p.h / 2}px`, width: `${p.w}px`, height: `${p.h}px`, visibility: busy ? 'hidden' : '' });
      const tag = b.querySelector('.tag');
      if (p.label) { const s = tag || b.appendChild(document.createElement('span')); s.className = 'tag'; s.textContent = p.label; } else tag?.remove();
      live.push(b);
    }
    for (const [id, el] of keep) if (!live.includes(el)) { el.remove(); keep.delete(id); }
    live.forEach((b, i) => { if (hotspots.children[i] !== b) hotspots.insertBefore(b, hotspots.children[i] || null); });
    const cc = coach(S);
    if (cc) {
      const el = document.createElement('div');
      el.className = 'prompt'; el.innerHTML = rich(t(cc.key, cc.vars || {}));
      if (cc.id) {
        el.dataset.gaPrompt = cc.id;
        const p = anchor({ id: cc.id, idle: false }, S);
        el.style.left = `${p.x}px`; el.style.top = `${p.y - p.h / 2 - 6}px`; el.classList.add('above');
      } else {
        el.style.left = `${L.scroll.x}px`; el.style.top = `${L.scroll.y + L.scroll.h + 8}px`; el.classList.add('below');
      }
      labels.append(el);
    }
    if (confirmMsg && performance.now() < confirmMsg.until) {
      const el = document.createElement('div');
      el.className = 'confirm'; el.dataset.gaConfirmed = confirmMsg.id; el.innerHTML = rich(confirmMsg.text);
      el.style.left = `${L.flask.x}px`; el.style.top = `${L.flask.y - L.flask.r * 1.25}px`;
      labels.append(el);
      // The note rises over the flask neck, where the stove's label can sit: lift it clear of any room label it
      // would cover, counting the few pixels it sinks while fading in.
      el.style.transform = lift(el);
      const box = el.getBoundingClientRect(), sink = CONFIRM_SINK, gap = parseFloat(tok('--space-6'));
      for (const tag of hotspots.querySelectorAll('.tag')) {
        const r = tag.getBoundingClientRect();
        if (!r.width || box.left >= r.right || box.right <= r.left || box.top >= r.bottom || box.bottom + sink <= r.top) continue;
        el.style.top = `${parseFloat(el.style.top) - (box.bottom + sink - r.top) - gap}px`;
        break;
      }
    }
    // HUD
    const view = show || S, vo = D.cur(view), goalF = sp[rx.goal];
    const gk = vo.yield < 100 ? 'goal.yield' : 'goal.order';
    const vrx = D.RX[vo.rx];
    // One inline run inside the flex plaque, so formula subscripts stay attached to their symbols.
    $('goal').innerHTML = '<span>' + rich(t(gk, { n: vo.target, name: `${nameOf(D.species(vrx)[vrx.goal])} (${D.species(vrx)[vrx.goal]})`, who: t(`who.${vo.customer}`), y: vo.yield })) + '</span>';
    $('goal').title = t('goal.rent', { rent: S.rent });
    $('hud-order').textContent = t('hud.order', { i: Math.min(view.order + 1, view.orders.length), n: view.orders.length });
    $('hud-coins').textContent = t('hud.coins', { n: S.coins });
    $('hud-rent').textContent = t('hud.rent', { n: S.rent });
    const rep = $('hud-rep'); rep.setAttribute('aria-label', t('hud.rep', { n: S.rep }));
    rep.replaceChildren(...[0, 1, 2].map((i) => { const s = document.createElement('i'); if (i >= S.rep) s.className = 'gone'; return s; }));
    void goalF;
    moveLabels(performance.now());
  }
  let confirmMsg = null;
  const CONFIRM_SINK = 10; // px the confirmation starts below its rest spot as it fades in

  // ---------- input ----------
  document.body.addEventListener('click', (e) => {
    const el = e.target.closest('[data-ga-action]');
    if (!el) return;
    SFX.unlock();
    act(el.dataset.gaAction);
  });
  addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'Enter') { if (document.activeElement?.dataset?.gaAction) return; }
    if (e.key === 'f' || e.key === 'F') act('fire');
  });
  function act(id) {
    if (cine && !FAST && performance.now() < cine.t0 + cine.dur) return;
    K.api.step(id);
  }

  // ---------- reactions to rule events ----------
  function react(id, prev) {
    const S = K.S, now = performance.now();
    cast.lastAction = id; confirmMsg = null;
    for (const ev of S.events) {
      if (ev.kind === 'pour') {
        const rx = D.RX[D.cur(prev).rx], f = rx.in[ev.jar], j = L.jars[ev.jar];
        SFX.pour(); if (!reduced()) cast[`jar${ev.jar}`] = now + 260;
        setPose('alch', 'work', 600);
        if (!FAST && !reduced()) fx.push({ k: 'drop', f, x: j.x, y: j.base - j.h, vx: (L.flask.x - j.x) / 40 * 1.0, vy: -2.4, life: 1, r: L.flask.r * 0.09, decay: 0.0016 });
        burst('spark', L.flask.x, L.flask.y - L.flask.r * 1.3, 6, { c: LIQ[f], r: 4, speed: 1.6 });
        confirmMsg = { id, text: t('confirm.pour', { f: sub(f) }), t0: now, until: reduced() ? Infinity : now + 2600 };
        if (!reduced()) setTimeout(render, 2700);
      } else if (ev.kind === 'dial') {
        SFX.dial(id.startsWith('up'));
        const pc = L.scroll.pieces?.find((q) => q.i === ev.dial);
        if (pc) burst('spark', pc.x + pc.dial / 2, L.scroll.cy + (id.startsWith('up') ? -1 : 1) * pc.dial * 0.5, 7, { c: col('brass-hi'), r: 3, speed: 1.6, decay: 0.0018 });
        if (ev.balanced) { SFX.level(); say('alch', 'alch.level', {}, 1800); setPose('cat', 'joy', 1200); burst('spark', L.scale.x, L.scale.base - L.scale.h, 14, { c: col('mint'), r: 4 }); }
      } else if (ev.kind === 'misfire') {
        SFX.lever(); setTimeout(() => SFX.puff(), FAST ? 0 : 160);
        shake = 18; flash = 0.35; hitstop = now + 70;
        setPose('alch', 'boom', 2200); setPose('cat', 'fright', 2200);
        if (!reduced()) for (let i = 0; i < 26; i++) fx.push({ k: 'smoke', x: L.flask.x + (vr() - 0.5) * L.flask.r, y: L.flask.y - L.flask.r * (0.5 + vr()), vx: (vr() - 0.5) * 3, vy: -1 - vr() * 2, life: 1.3, r: 10 + vr() * 20, decay: 0.0007, c: rgba('smoke-dark', .6) });
        say('alch', 'alch.misfire', {}, 2400);
        startCine('misfire', null, ev, 1300);
      } else if (ev.kind === 'dry') {
        SFX.lever(); say('alch', 'alch.dry', {}, 2000);
        if (!reduced()) cast.pull = now;
        burst('smoke', L.flask.x, L.flask.y - L.flask.r * 1.7, 6, { speed: 0.8, up: 0.9, r: 9, decay: 0.0012, c: rgba('misfire-smoke', .5) });
      } else if (ev.kind === 'wait') {
        SFX.stoke(); if (!reduced()) cast.stoke = now + 600; burst('ember', L.stove.x, L.stove.y, 12, { speed: 1.5, up: 1, r: 2 });
      } else if (ev.kind === 'deliver' || ev.kind === 'short' || ev.kind === 'walkout') {
        stageFinish(ev, prev);
      }
    }
    render();
  }
  function stageFinish(ev, prev) {
    const po = D.cur(prev), rx = D.RX[po.rx], goalF = D.species(rx)[rx.goal];
    const c = po.customer;
    if (ev.kind === 'walkout') {
      SFX.sad(); setPose('cust', 'mad', 1800); say('npc', `walk.${c}`, {}, 2200, 'alchemist');
      startCine('walkout', prev, { ...ev, goalF }, 2200, t('result.walkout'), false);
      return;
    }
    // Which molecules stay behind (excess reagent) — drawn with a red ring.
    const leftIds = new Set();
    ev.left.forEach((n, i) => { for (let k = 0; k < Math.round(n); k++) leftIds.add(i * 100 + (prev.poured[i] - 1 - k)); });
    SFX.lever(); flash = 0.25; hitstop = performance.now() + 90; shake = 6; cast.pull = 0;
    setTimeout(() => SFX.roar(), FAST ? 0 : 200);
    const good = ev.kind === 'deliver';
    const stamp = good ? t('result.deliver', { got: fmtNum(ev.actual) }) : t('result.short', { got: fmtNum(ev.actual), n: ev.target });
    startCine(ev.kind, prev, { ...ev, goalF, leftIds }, 3600, stamp, good);
    later(1500, () => {
      if (good) { SFX.chime(); setPose('cust', 'joy', 2400); setPose('alch', 'joy', 2400); setPose('cat', 'joy', 2400); burst('coin', L.cust.x, L.cust.base - L.cust.h * 0.5, 14, { speed: 3, up: 2, r: 7, decay: 0.0011 }); setTimeout(() => SFX.coin(), 250); say('npc', `thanks.${c}`, {}, 2200, 'alchemist'); }
      else { SFX.sad(); setPose('cust', 'mad', 2400); setPose('cat', 'fright', 1600); say('npc', `short.${c}`, { got: ev.actual, n: ev.target }, 2400, 'alchemist'); }
    });
    later(2300, () => {
      const waste = ev.left.reduce((s, n) => s + n, 0);
      if (good && waste > 0.001) {
        const i = ev.left.findIndex((n) => n > 0.001);
        say('alch', 'alch.leftover', { n: fmtNum(waste), f: sub(rx.in[i]) }, 2600, 'customer');
      } else if (good) say('alch', 'alch.clean', {}, 2000, 'customer');
      else say('alch', 'alch.short', {}, 2600, 'customer');
    });
  }
  const timers = [];
  // Under reduced motion staged lines arrive with the action instead of on a timer.
  function later(ms, f) { if (FAST || reduced()) { f(); return; } timers.push(setTimeout(f, ms)); }
  function startCine(kind, prev, ev, dur, stamp, good) {
    if (FAST) { cine = null; return; }
    cine = { kind, prev, ev, t0: performance.now(), dur, stamp, stampGood: good, stampAt: kind === 'walkout' ? 200 : 1350 };
    if (prev) cast.custOut = false;
  }
  function endCine() {
    const kind = cine.kind; cine = null; show = K.S; tween.set('bottle', 0);
    if (['deliver', 'short', 'walkout'].includes(kind) && K.api.status() === 'playing') {
      const o = D.cur(K.S);
      say('npc', `order.${o.customer}`, { n: o.target, name: `${nameOf(D.species(D.RX[o.rx])[D.RX[o.rx].goal])} ${D.species(D.RX[o.rx])[D.RX[o.rx].goal]}` }, 3600, 'alchemist');
      if (o.yield < 100) later(1200, () => say('alch', 'alch.yield', { y: o.yield }, 3200, 'customer'));
      else if (!D.balanced(K.S)) later(1200, () => say('alch', 'alch.balance', {}, 3000, 'customer'));
    }
    render(); showEnd();
  }

  // ---------- ending card ----------
  function showEnd() {
    const st = K.api.status(), end = $('end');
    if (st === 'playing') { end.hidden = true; return; }
    if (cine) return;
    const S = K.S;
    $('end-title').textContent = st === 'won' ? t('end.won') : S.rep <= 0 ? t('end.lostRep') : t('end.lostRent');
    end.dataset.result = st;
    const misfires = S.history.filter((h) => h.result === 'misfire').length;
    const rows = [[t('end.delivered'), `${S.delivered}/${S.orders.length}`], [t('end.coins'), `${S.coins} / ${S.rent}`], [t('end.wasted'), `${fmtNum(S.wasted)} mol`]];
    $('end-stats').replaceChildren(...rows.flatMap(([k, v]) => { const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = v; return [dt, dd]; }));
    void misfires;
    // The end card covers the room: let the last spoken lines finish first, so no bubble is left half under the card.
    // Reduced-motion lines stay up until dismissed; the card closes them when it opens.
    const talking = ['npc', 'alch'].map((w) => lines[w]?.until ?? 0).filter(Number.isFinite);
    const delay = FAST ? 0 : Math.max(900, Math.max(0, ...talking) - performance.now() + 150);
    setTimeout(() => {
      if (K.api.status() === 'playing') return;
      for (const w of ['npc', 'alch']) { lines[w] = null; bubbleEl[w].hidden = true; }
      end.hidden = false;
    }, delay);
    setPose('alch', st === 'won' ? 'joy' : 'boom', 0); setPose('cat', st === 'won' ? 'joy' : 'fright', 0);
  }
  $('again').addEventListener('click', () => { K.api.reset(((K.S.seed || 1) % 99991) + 1); });

  // ---------- HUD buttons ----------
  const mute = $('mute');
  const syncMute = () => { mute.textContent = SFX.muted ? t('sound.off') : t('sound.on'); mute.setAttribute('aria-pressed', String(!SFX.muted)); };
  mute.addEventListener('click', () => { SFX.toggle(); syncMute(); }); syncMute();
  const langBtn = $('lang');
  // The switch names the other language in that language (an endonym), so it is not a translated string.
  const nextLang = { en: 'zh-CN', 'zh-CN': 'vi', vi: 'en' }[lang];
  langBtn.textContent = { en: 'EN', 'zh-CN': '中文', vi: 'VI' }[nextLang];
  langBtn.lang = nextLang;
  langBtn.addEventListener('click', () => {
    try { sessionStorage.setItem('bg-resume', JSON.stringify(K.api.snapshot())); } catch { /* storage blocked */ }
    const q = new URLSearchParams(location.search); q.set('lang', { en: 'zh-CN', 'zh-CN': 'vi', vi: 'en' }[lang]); q.set('seed', String(K.S.seed));
    location.search = q.toString();
  });

  // ---------- lifecycle ----------
  let lastSnap = null, dirty = true;
  function viewReset(ev) {
    cine = null; timers.splice(0).forEach(clearTimeout); fx.length = 0; tween.clear(); confirmMsg = null;
    lines.npc = lines.alch = null; cast = {};
    setPose('alch', 'work'); setPose('cat', 'calm'); cast.cust = { pose: 'wait', rev: 0 };
    $('end').hidden = true;
    if (ev === 'reset' && !FAST) {
      const o = D.cur(K.S);
      later(400, () => {
        say('npc', `order.${o.customer}`, { n: o.target, name: `${nameOf(D.species(D.RX[o.rx])[D.RX[o.rx].goal])} ${D.species(D.RX[o.rx])[D.RX[o.rx].goal]}` }, 4200, 'alchemist');
        later(1400, () => say('alch', 'alch.hello', {}, 3400, 'customer'));
      });
    }
  }
  K.on((ev, a) => {
    dirty = true;
    vs = 0x2545F491 ^ Math.imul((K.S.history?.length || 0) + 1, 0x9E3779B1) ^ Math.imul(K.S.order + 1, 0x85EBCA77) ^ Math.imul(K.S.patience + 7, 0xC2B2AE3D);
    if (FAST) { if (ev !== 'step') { cine = null; confirmMsg = null; } return; }
    if (ev === 'step') { const prev = lastSnap; lastSnap = K.api.snapshot(); if (prev) react(a.id, prev); return; }
    viewReset(ev);
    lastSnap = K.api.snapshot();
  });
  addEventListener('resize', () => { resize(); render(); });
  resize();
  K.api.reset(Number(params.get('seed')) || 1);
  try {
    const resume = sessionStorage.getItem('bg-resume');
    if (resume) { sessionStorage.removeItem('bg-resume'); K.api.restore(JSON.parse(resume)); }
  } catch { /* storage blocked */ }
  window.__GA__ = K.api;
  render(); resize(); render();
  // Fonts and images arrive after the first paint; re-measure once they do.
  document.fonts?.ready.then(() => { resize(); render(); });
  requestAnimationFrame(frame);
})();
