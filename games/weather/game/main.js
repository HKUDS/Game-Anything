// View for Tomorrow's Sky. Everything is drawn from rule state every frame: the live sky for
// the hour being shown, the valley town under that light, the station mast with its vane and
// hoisted flag, the instruments and the cast. Actions are the flags on the station line.
(async function () {
  const t = await window.GAI18n;
  const R = window.GAME_RULES;
  const K = window.GAKernel(R);
  const { CATS, OWNER } = R.meta;
  const params = new URLSearchParams(location.search);
  const FAST = params.has('fast');
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const LANG = document.documentElement.lang;
  const A = window.SkyAudio;
  const $ = (id) => document.getElementById(id);
  const canvas = $('stage'), g = canvas.getContext('2d');
  // Canvas typography reads the project's type tokens (design/palette.json properties).
  const token = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  // Each canvas role is a font shorthand token at a base size; layout scaling is a canvas transform.
  const FONTS = { label: token('--canvas-label'), bold: token('--canvas-bold'), stamp: token('--canvas-stamp') };
  const BASE = Object.fromEntries(Object.entries(FONTS).map(([k, f]) => [k, Number((f.match(/(\d+(?:\.\d+)?)px/) || [0, 20])[1])]));
  function txt(str, x, y, px, role, stroke = 0) {
    const k = px / BASE[role];
    g.save(); g.translate(x, y); g.scale(k, k); g.font = FONTS[role];
    if (stroke) { g.lineWidth = stroke / k; g.strokeText(str, 0, 0); }
    else g.fillText(str, 0, 0);
    g.restore();
  }
  const worldEl = $('world'), hot = $('hotspots'), bubbles = $('bubbles'), hudActions = $('hud-actions');

  K.api.reset(Number(params.get('seed')) || 1);
  // A language switch reloads the page; the run in progress travels in this tab's session storage.
  let resume = null;
  try { resume = JSON.parse(sessionStorage.getItem('weather.switch') || 'null'); sessionStorage.removeItem('weather.switch'); } catch { resume = null; }
  // Ready only after the art has loaded and the first frame has laid out the scene and its controls.
  window.__GA_READY__ = false;
  window.__GA__ = K.api;

  // ---------- art ----------
  const NAMES = ['landscape', 'station', 'grass-a', 'grass-b', 'cu-a', 'cu-b', 'cu-c', 'cg', 'cb', 'ci-a', 'ci-b', 'ci-c', 'ac', 'sc', 'ns',
    'yun-look', 'yun-think', 'yun-point', 'yun-cheer', 'yun-soaked', 'yun-shock', 'gu-smug', 'gu-grump', 'gu-shock',
    'bao-happy', 'bao-wet', 'mei-happy', 'mei-wet', 'lin-happy', 'lin-wet', 'doudou-happy', 'doudou-wet'];
  const IMG = {};
  await Promise.all(NAMES.map((n) => new Promise((ok) => {
    const im = new Image(); im.onload = ok; im.onerror = ok; im.src = `assets/art/${n}.png`; IMG[n] = im;
  })));

  // ---------- palette (five roles) ----------
  const P = { sky: '#5da9e9', cream: '#fff6e6', shade: '#9aa6d6', meadow: '#7cbf5b', sun: '#f5c042', terra: '#d96f48', ink: '#2e3352' };
  const FLAG = {
    sun: { cloth: '#f5c042', dark: '#d9952a', mark: '#fff6e6' },
    cloud: { cloth: '#e6e9f2', dark: '#aab3cc', mark: '#7d88a8' },
    rain: { cloth: '#3d7fd1', dark: '#285a9e', mark: '#fff6e6' },
    storm: { cloth: '#3a3f8f', dark: '#262a63', mark: '#f5c042' },
    fog: { cloth: '#c9b8e8', dark: '#9a86c4', mark: '#fff6e6' },
    warmer: { cloth: '#d96f48', dark: '#a84b2c', mark: '#fff6e6' },
    cooler: { cloth: '#4fb0c6', dark: '#2f7f94', mark: '#fff6e6' },
  };

  // ---------- layout ----------
  const L = {};
  function layout() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    const W = innerWidth, H = innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    canvas.style.width = `${W}px`; canvas.style.height = `${H}px`;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const tall = H > W * 1.1;
    Object.assign(L, { W, H, tall, u: Math.min(W / 1280, H / 800) });
    const landTop = tall ? H * 0.47 : H * 0.45;
    let ls = (H - landTop) / (887 * 0.67);
    if (1774 * ls < W) ls = W / 1774;
    L.land = { s: ls, w: 1774 * ls, h: 887 * ls, x: W / 2 - 1774 * ls * 0.5, y: H - 887 * ls };
    L.horizon = L.land.y + 887 * ls * 0.4;
    const hs = tall ? H * 0.66 : H * 0.7, ws = hs * 827 / 987;
    L.flagW = tall ? Math.min(54, W * 0.136) : Math.max(70, 96 * L.u);
    L.flagH = L.flagW * 0.78;
    // The vane sweeps both ways, as do the flag, pennant and windsock.
    const mastClearance = Math.max(1.05 * L.flagW + 13, 88 * hs / 987 + 14);
    const compactDrop = tall && W <= 350 ? 20 : 0;
    L.station = { x: tall ? W - mastClearance - ws * 0.638 : W - ws - 0.02 * W, y: H - hs * 0.97 + compactDrop, w: ws, h: hs };
    L.mast = { x: L.station.x + ws * 0.638, top: L.station.y + hs * 0.03, foot: L.station.y + hs * 0.6 };
    // The flag line runs from the mast to a post on the left, across the valley.
    const lineY = L.mast.top + hs * 0.06 - compactDrop;
    L.line = { x0: tall ? 9 : W * 0.3, y0: lineY + (tall ? 8 : 26), x1: tall ? W + 1 : L.mast.x - 4, y1: lineY, sag: tall ? 12 : 26 };
    const feet = H - (tall ? 6 : 14);
    L.cast = {
      yun: { x: tall ? W * 0.64 : L.station.x + ws * 0.02, foot: feet, h: H * (tall ? (W <= 350 ? 0.22 : 0.25) : 0.42) },
      gu: { x: tall ? W * 0.14 : W * 0.33, foot: feet - (tall ? 4 : 6), h: tall ? H * 0.16 : H * 0.26 },
      npc: { x: tall ? W * 0.38 : W * 0.47, foot: feet - (tall ? 2 : 4), h: tall ? H * 0.16 : H * 0.25 },
    };
    L.inst = tall ? { x: 10, y: H * 0.13, r: Math.min(40, W * 0.104) } : { x: W * 0.02, y: H * 0.47, r: 80 * L.u };
    Object.assign(L.inst, { w: L.inst.r * 3.6, h: L.inst.r * (tall ? 2.95 : 3.3) });
    L.tele = tall ? { y: H * 0.075 + 4, w: (W - 30) / 2, h: 40 } : { y: 70, w: 236 * L.u + 30, h: 56 * L.u + 8 };
    L.teleBase = L.tele.y; L.instBase = L.inst.y;
    document.querySelector('#coach [data-ga-goal]').textContent = t(tall && W <= 350 ? 'goal.compact' : 'goal');
    fitTop();
  }
  // The telegraph cards (and on phones the instrument board under them) start below the HUD band,
  // whatever its height in this language, so the title and meter are never covered.
  function fitTop() {
    if (!L.tele) return;
    let bottom = 0;
    for (const el of document.querySelectorAll('.band.top > *')) bottom = Math.max(bottom, el.getBoundingClientRect().bottom);
    L.tele.y = Math.max(L.teleBase, bottom + 3 + (L.tall ? 6 : 10));
    if (L.tall) L.inst.y = Math.max(L.instBase, L.tele.y + L.tele.h + 6);
    const slip = $('feedback');
    slip.style.top = `${L.tall ? L.inst.y : L.tele.y}px`;
    slip.style.setProperty('--slip-left', `${L.inst.x + L.inst.w + 4}px`);
  }

  // ---------- small helpers ----------
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mix = (a, b, k) => a + (b - a) * k;
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mixc = (c1, c2, k) => { const a = hex(c1), b = hex(c2); return `rgb(${a.map((v, i) => Math.round(mix(v, b[i], k))).join(',')})`; };
  const hash = (...xs) => { let h = 2166136261; for (const x of xs) { h ^= x; h = Math.imul(h, 16777619); } return ((h >>> 0) % 100000) / 100000; };
  function drawSprite(name, cx, foot, h, flip = false, alpha = 1, bright = 1) {
    const im = IMG[name]; if (!im || !im.width) return null;
    const w = h * im.width / im.height, src = dimmed(name, bright);
    g.save(); g.globalAlpha *= alpha; g.translate(cx, foot); if (flip) g.scale(-1, 1);
    g.drawImage(src, -w / 2, -h, w, h); g.restore();
    return { w, h };
  }

  // ---------- view clock ----------
  // gh: global hour being shown. At rest it is 18:00 of the current day (the forecast deadline).
  const V = { gh: 24 + 18, target: 24 + 18, seq: null, shake: 0, flash: 0, bolts: [], drops: [], stamp: null, confetti: [], pres: {}, hoisted: null };
  const restHour = () => 24 * K.S.day + 18;

  // ---------- sky ----------
  const SKY = [ // hour, top, horizon (clear sky)
    [0, '#151c42', '#2b3266'], [5, '#1f2a5c', '#5a5a8c'], [6.5, '#6f8fd0', '#f4b483'], [9, '#3f93e3', '#a8d6f4'],
    [15, '#3a8fe0', '#b4dcf5'], [17, '#4a86d2', '#f3c58e'], [18, '#4f6cbd', '#f59a62'], [19, '#33407e', '#c7667a'], [20.5, '#1a2150', '#3a3c72'], [24, '#151c42', '#2b3266'],
  ];
  function skyColors(h) {
    for (let i = 1; i < SKY.length; i++) if (h <= SKY[i][0]) {
      const [h0, t0, b0] = SKY[i - 1], [h1, t1, b1] = SKY[i]; const k = (h - h0) / (h1 - h0);
      return [mixc(t0, t1, k), mixc(b0, b1, k), k];
    }
    return [SKY[0][1], SKY[0][2]];
  }
  const daylight = (h) => clamp(Math.sin(Math.PI * (h - 5.5) / 14), 0, 1);
  function currentWx() { return R.wx(K.S, Math.round(V.gh)); }
  const pendingReveal = () => V.seq?.kind === 'reveal' && !V.seq.fired ? V.seq.rec : null;
  function ease(key, target, k) { const v = V.pres[key] ?? target; const n = FAST || REDUCED ? target : v + (target - v) * k; V.pres[key] = n; return n; }
  // Effects randomness is seeded from the game seed so the same play looks the same every time.
  let fxs = K.S.seed >>> 0;
  const fx = () => { fxs = (fxs + 0x6d2b79f5) >>> 0; let x = fxs; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };

  function drawSky(now, w) {
    const { W, H } = L, h = ((V.gh % 24) + 24) % 24;
    const hz = L.horizon;
    let [top, bot] = skyColors(h);
    const ov = ease('ov', w.cover >= 7 ? (w.pr === 'thunder' ? 1 : w.cl.includes('Ns') || w.pr === 'rain' ? 0.85 : w.cl.includes('As') ? 0.6 : 0.35) : w.cover >= 5 ? 0.15 : 0, 0.05);
    const dl = daylight(h);
    const grey = w.pr === 'thunder' ? ['#3c4160', '#5d6280'] : ['#8a93ab', '#b9bfcd'];
    const gr = g.createLinearGradient(0, 0, 0, hz);
    gr.addColorStop(0, ov > 0 ? blend(top, mixc(grey[0], '#141a3a', 1 - dl), ov) : top);
    gr.addColorStop(1, ov > 0 ? blend(bot, mixc(grey[1], '#262c55', 1 - dl), ov) : bot);
    // Fill to the bottom: the landscape has see-through gaps below the horizon that must show sky, not stale pixels.
    g.fillStyle = gr; g.fillRect(0, 0, W, Math.min(H, Math.max(hz + 40, L.land.y + L.land.h * 0.52)));
    // stars at night
    if (dl < 0.3) {
      g.fillStyle = `rgba(255,246,230,${(0.3 - dl) * 2.6 * (1 - ov)})`;
      for (let i = 0; i < 70; i++) { const x = hash(i, 7) * W, y = hash(i, 9) * hz * 0.8; g.fillRect(x, y, 1.6, 1.6); }
    }
    // sun or moon
    const sunUp = h >= 5.6 && h <= 18.6;
    const sk = (h - 6) / 12;
    const sx = W * (0.9 - 0.8 * sk), sy = hz - Math.sin(Math.PI * clamp(sk, 0, 1)) * hz * 0.78 + 10;
    L.sun = { x: sx, y: sy, up: sunUp };
    if (sunUp) {
      const veil = ease('veil', w.cl.includes('As') || w.cl.includes('Ns') ? 1 : w.cl.includes('Cs') ? 0.45 : 0, 0.05);
      const thick = w.cover >= 8 && (w.cl.includes('Ns') || w.cl.includes('Cb') || w.cl.includes('St'));
      const r = 26 * L.u + 10;
      const evening = clamp((h - 16) / 2.5, 0, 1);
      if (!thick) {
        const glow = g.createRadialGradient(sx, sy, r * 0.5, sx, sy, r * 5);
        glow.addColorStop(0, `rgba(255,${Math.round(236 - 80 * evening)},${Math.round(190 - 110 * evening)},${0.55 * (1 - veil * 0.6)})`);
        glow.addColorStop(1, 'rgba(255,220,170,0)');
        g.fillStyle = glow; g.fillRect(sx - r * 5, sy - r * 5, r * 10, r * 10);
        g.fillStyle = veil > 0.7 ? `rgba(255,250,235,${0.55})` : mixc('#fff7dc', '#ff9a52', evening);
        g.beginPath(); g.arc(sx, sy, veil > 0.7 ? r * 0.8 : r, 0, Math.PI * 2); g.fill();
      }
      // 22° halo in a cirrostratus veil
      const halo = ease('halo', w.halo ? 1 : 0, 0.04);
      if (halo > 0.02) {
        g.save(); g.globalAlpha = halo * 0.85;
        for (const [dr, col, lw] of [[0, 'rgba(255,255,255,0.85)', 5], [-5, 'rgba(240,150,110,0.6)', 3], [6, 'rgba(150,180,255,0.55)', 3]]) {
          g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.arc(sx, sy, r * 4.2 + dr, 0, Math.PI * 2); g.stroke();
        }
        g.restore();
      }
    } else if (dl < 0.2) {
      const mx = W * 0.2, my = hz * 0.25;
      g.fillStyle = `rgba(255,246,220,${0.9 * (1 - ov)})`; g.beginPath(); g.arc(mx, my, 16, 0, Math.PI * 2); g.fill();
      g.fillStyle = blend(top, top, 0); g.beginPath(); g.arc(mx + 7, my - 4, 14, 0, Math.PI * 2); g.fill();
    }
    drawClouds(now, w, dl, h);
  }
  function blend(c1, c2, k) {
    const toArr = (c) => c.startsWith('#') ? hex(c) : c.match(/\d+/g).map(Number);
    const a = toArr(c1), b = toArr(c2);
    return `rgb(${a.map((v, i) => Math.round(mix(v, b[i], k))).join(',')})`;
  }

  // Cloud instances: fixed per day and genus, drifting with the wind. Presence eases in and out.
  // Cloud light: a multiply tint per hour (white by day, peach at dusk, indigo at night, slate in rain).
  function lightFilter(dl, h, dark) {
    const ev = clamp((h - 16.3) / 2.2, 0, 1) * (h < 20 ? 1 : 0) + clamp((7.5 - h) / 2, 0, 1) * (h > 4 ? 1 : 0);
    let c = mixc('#ffffff', '#ffb894', ev * 0.9);
    c = blend(c, '#4c5488', 1 - dl);
    c = blend(c, '#7d849c', dark * 0.7);
    const q = c.match(/\d+/g).map((v) => Math.min(255, Math.round(v / 12) * 12));
    return { tint: `rgb(${q.join(',')})`, key: q.join('.') };
  }
  // Tinted copies per sprite live in a small ring of reused canvases: a new light key repaints the
  // oldest copy instead of allocating a fresh canvas and context.
  const tintRings = new Map(), lastTint = new Map();
  let tintBudget = 1, frameNo = 0;
  function tinted(name, lf) {
    const ring = tintRings.get(name) || [];
    tintRings.set(name, ring);
    const hit = ring.find((e) => e.key === lf.key);
    if (hit) { lastTint.set(name, hit.c); return hit.c; }
    if (tintBudget <= 0 && lastTint.has(name)) return lastTint.get(name);
    tintBudget--;
    const im = IMG[name];
    let e = ring.length >= 16 ? ring.shift() : null;
    if (!e) { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; e = { c, x: c.getContext('2d') }; }
    const { c, x } = e;
    x.globalCompositeOperation = 'copy'; x.drawImage(im, 0, 0);
    x.globalCompositeOperation = 'multiply'; x.fillStyle = lf.tint; x.fillRect(0, 0, c.width, c.height);
    x.globalCompositeOperation = 'destination-in'; x.drawImage(im, 0, 0);
    e.key = lf.key; ring.push(e); lastTint.set(name, c);
    return c;
  }
  // Night dimming as a cached multiply tint: ctx.filter re-rasterises every frame and halves the frame rate.
  function dimmed(name, bright, cool = 0) {
    const v = Math.min(255, Math.round(255 * bright / 12) * 12);
    if (v >= 252) return IMG[name];
    const b = Math.min(255, v + Math.round(cool * (255 - v) / 12) * 12);
    return tinted(name, { tint: `rgb(${v},${v},${b})`, key: `${v}.${v}.${b}` });
  }
  function cloudSprite(name, x, y, w, alpha, lf, flip = false) {
    const im = IMG[name]; if (!im || !im.width || alpha <= 0.01) return;
    const hgt = w * im.height / im.width, src = lf.key === '252.252.252' ? im : tinted(name, lf);
    g.save(); g.globalAlpha = alpha;
    if (flip) { g.translate(x + w, y); g.scale(-1, 1); g.drawImage(src, 0, 0, w, hgt); } else g.drawImage(src, x, y, w, hgt);
    g.restore();
  }
  function drawClouds(now, w, dl, h) {
    const { W } = L, hz = L.horizon, day = K.S.day;
    const has = (gname) => w.cl.includes(gname) ? 1 : 0;
    const pres = (gname, k = 0.035) => ease(`c-${gname}`, has(gname), k);
    const dark = ease('dark', w.pr === 'thunder' ? 1 : w.pr === 'rain' ? 0.6 : w.cl.includes('Ns') ? 0.4 : 0, 0.04);
    const lf = lightFilter(dl, h, dark);
    const windDir = Math.sin((w.wd * 45 + 180) * Math.PI / 180); // + = blowing toward east (right)
    const tsec = now / 1000;
    const drift = (speed, i, span) => (((hash(day, i, 3) * span + tsec * speed) % span) + span) % span;
    // high clouds (always drift east with the westerlies aloft)
    const ci = pres('Ci');
    for (let i = 0; i < 5; i++) {
      const x = drift(6, i + 10, W + 500) - 300, y = hz * (0.08 + 0.32 * hash(day, i, 11));
      cloudSprite(['ci-a', 'ci-b', 'ci-c'][i % 3], x, y, (180 + 160 * hash(i, 5)) * L.u + 60, ci * 0.9, lf, i % 2 === 1);
    }
    const cs = pres('Cs');
    if (cs > 0.01) {
      const v = g.createLinearGradient(0, 0, 0, hz);
      v.addColorStop(0, `rgba(236,240,250,${0.45 * cs})`); v.addColorStop(1, `rgba(236,240,250,${0.25 * cs})`);
      g.fillStyle = v; g.fillRect(0, 0, W, hz + 30);
      for (let i = 0; i < 3; i++) cloudSprite('ac', drift(5, i + 20, W + 800) - 600, hz * (0.12 + 0.2 * i), 700 * L.u + 120, cs * 0.25, lf);
    }
    const as = pres('As');
    if (as > 0.01) {
      const v = g.createLinearGradient(0, 0, 0, hz);
      v.addColorStop(0, `rgba(150,160,185,${0.75 * as})`); v.addColorStop(1, `rgba(185,190,205,${0.7 * as})`);
      g.fillStyle = v; g.fillRect(0, 0, W, hz + 30);
      for (let i = 0; i < 4; i++) cloudSprite('sc', drift(8, i + 30, W + 700) - 500, hz * (0.1 + 0.18 * i), 520 * L.u + 120, as * 0.3, lf);
    }
    const ns = pres('Ns');
    if (ns > 0.01) {
      g.fillStyle = `rgba(92,99,125,${0.78 * ns})`; g.fillRect(0, 0, W, hz + 30);
      for (let i = 0; i < 6; i++) cloudSprite('ns', drift(14 * windDir + 4, i + 40, W + 900) - 700, hz * (0.02 + 0.13 * i), 800 * L.u + 260, ns * 0.95, lf, i % 2 === 0);
    }
    const sc = pres('Sc');
    for (let i = 0; i < 6; i++) cloudSprite('sc', drift(10 * windDir + 3, i + 50, W + 600) - 400, hz * (0.35 + 0.1 * (i % 4)), (360 + 120 * hash(i, 2)) * L.u + 80, sc * 0.95, lf, i % 2 === 0);
    // cumulus family
    const cu = pres('Cu');
    const nCu = Math.max(2, Math.min(7, w.cover * 1.4));
    for (let i = 0; i < 7; i++) {
      const vis = clamp(nCu - i, 0, 1) * cu;
      const x = drift(9 * windDir + 4, i + 60, W + 500) - 260, y = hz * (0.32 + 0.4 * hash(day, i, 61));
      cloudSprite(['cu-a', 'cu-b', 'cu-c'][i % 3], x, y, (150 + 130 * hash(i, 61)) * L.u + 50, vis, lf, i % 2 === 1);
    }
    const cg = pres('Cg', 0.02);
    for (let i = 0; i < 2; i++) {
      const wdt = (300 + 80 * i) * L.u + 60;
      cloudSprite('cg', W * (0.12 + 0.48 * i) + Math.sin(tsec / 9 + i) * 10, hz - wdt * 1.0 + 30, wdt, cg, lf, i === 1);
    }
    const cb = pres('Cb', 0.02);
    if (cb > 0.01) {
      const over = w.pr === 'thunder';
      const wdt = over ? L.W * 1.25 : 520 * L.u + 120;
      const x = over ? -L.W * 0.12 : L.W * 0.04, y = over ? -hz * 0.15 : hz - wdt * 0.585 + 20;
      cloudSprite('cb', x, y, wdt, cb, lf);
      L.cbBase = { x: x + wdt * 0.55, y: y + wdt * 0.585 * 0.8 };
    } else L.cbBase = null;
    // rain shield darkness and fog
    if (dark > 0.02) { g.fillStyle = `rgba(40,46,70,${0.32 * dark})`; g.fillRect(0, 0, W, hz + 30); }
  }

  // ---------- land, light and weather on the ground ----------
  const landBuf = document.createElement('canvas'), lb = landBuf.getContext('2d');
  // The landscape scaled once and cropped to its visible, non-empty rows, so a relight is three 1:1 passes.
  const landBase = document.createElement('canvas'), lbase = landBase.getContext('2d');
  function baseLand() {
    if (!IMG.landscape?.naturalWidth) return;
    const { land, W, H } = L, x0 = Math.max(0, Math.floor(land.x)), x1 = Math.min(W, Math.ceil(land.x + land.w));
    const y0 = Math.max(0, Math.floor(land.y)), y1 = Math.min(H, Math.ceil(land.y + land.h)), key = `${x0},${y0},${x1},${y1}`;
    if (landBase.key === key) return;
    landBase.width = x1 - x0; landBase.height = y1 - y0;
    lbase.drawImage(IMG.landscape, land.x - x0, land.y - y0, land.w, land.h);
    // Find the first painted row on a throwaway CPU canvas; the base itself stays GPU-resident.
    const scan = document.createElement('canvas'); scan.width = landBase.width; scan.height = landBase.height;
    const sx = scan.getContext('2d', { willReadFrequently: true }); sx.drawImage(landBase, 0, 0);
    const a = sx.getImageData(0, 0, scan.width, scan.height).data;
    let top = 0;
    find: for (; top < landBase.height; top++) for (let i = top * landBase.width * 4 + 3, e = i + landBase.width * 4; i < e; i += 4) if (a[i]) break find;
    landBase.key = key; landBase.at = { x: x0, y: y0 + top, w: x1 - x0, h: Math.max(1, y1 - y0 - top), top };
    landBuf.width = landBase.at.w; landBuf.height = landBase.at.h; landBuf.key = null;
  }
  function drawLand(w) {
    const h = ((V.gh % 24) + 24) % 24, dl = daylight(h);
    const dark = V.pres.dark || 0, ov = V.pres.ov || 0;
    const ev = clamp((h - 16.5) / 2, 0, 1) * (h < 20 ? 1 : 0);
    const r = Math.round(mix(mix(255, 120, ov * 0.6), 70, 1 - dl)), gg = Math.round(mix(mix(255 - ev * 70, 128, ov * 0.6), 78, 1 - dl)), b = Math.round(mix(mix(255 - ev * 140, 150, ov * 0.5), 130, 1 - dl));
    // Rebuild the lit landscape only when its quantised light changes (not every frame).
    const q = (v) => Math.round(clamp(v, 0, 255) / 10) * 10;
    baseLand();
    if (!landBase.at) return;
    const key = `${q(r - dark * 60)},${q(gg - dark * 55)},${q(b - dark * 30)}`, at = landBase.at;
    if (landBuf.key !== key && (REDUCED || !landBuf.key || frameNo - (landBuf.frame || 0) >= 4)) {
      landBuf.key = key; landBuf.frame = frameNo;
      lb.globalCompositeOperation = 'copy'; lb.drawImage(landBase, 0, at.top, at.w, at.h, 0, 0, at.w, at.h);
      lb.globalCompositeOperation = 'multiply'; lb.fillStyle = `rgb(${key})`; lb.fillRect(0, 0, at.w, at.h);
      lb.globalCompositeOperation = 'destination-in'; lb.drawImage(landBase, 0, at.top, at.w, at.h, 0, 0, at.w, at.h);
    }
    g.drawImage(landBuf, at.x, at.y);
    // fog in the valley
    const fog = ease('fog', w.pr === 'fog' ? 1 : 0, 0.03);
    if (fog > 0.01) {
      const fg = g.createLinearGradient(0, L.horizon - 80, 0, L.H);
      fg.addColorStop(0, `rgba(236,238,244,${0.95 * fog})`); fg.addColorStop(0.6, `rgba(236,238,244,${0.8 * fog})`); fg.addColorStop(1, `rgba(236,238,244,${0.35 * fog})`);
      g.fillStyle = fg; g.fillRect(0, L.horizon - 140, L.W, L.H);
      g.fillStyle = `rgba(230,233,240,${0.6 * fog})`; g.fillRect(0, 0, L.W, L.horizon);
    }
  }
  function drawRain(now, w) {
    const rain = ease('rain', w.pr === 'rain' ? 1 : w.pr === 'thunder' ? 1.4 : 0, 0.06);
    if (rain < 0.02 || REDUCED) return;
    const { W, H } = L, n = Math.round(160 * rain);
    const lean = Math.sin((w.wd * 45 + 180) * Math.PI / 180) * 0.35 * (w.bf / 4);
    g.strokeStyle = `rgba(214,226,255,${0.55})`; g.lineWidth = 1.4; g.beginPath();
    for (let i = 0; i < n; i++) {
      const sp = 900 + 400 * hash(i, 1), len = 18 + 10 * hash(i, 2);
      const y = ((hash(i, 3) * H + now / 1000 * sp) % (H + 40)) - 20, x = ((hash(i, 4) * (W + 200) + y * lean) % (W + 200)) - 100;
      g.moveTo(x, y); g.lineTo(x + lean * len, y + len);
    }
    g.stroke();
  }
  function drawLightning(now, w) {
    if (w.pr !== 'thunder' || FAST || REDUCED) { V.flash = 0; V.bolts = []; return; }
    if (fx() < 0.012) {
      V.flash = 1; A.thunder();
      const sx = L.cbBase ? L.cbBase.x + (fx() - 0.5) * L.W * 0.4 : L.W * fx();
      const pts = [[sx, L.cbBase ? L.cbBase.y : 0]]; let y = pts[0][1], x = sx;
      while (y < L.horizon + 40) { y += 20 + fx() * 40; x += (fx() - 0.5) * 60; pts.push([x, y]); }
      V.bolts = [{ pts, life: 1 }];
    }
    if (V.flash > 0.01) { g.fillStyle = `rgba(235,240,255,${V.flash * 0.45})`; g.fillRect(0, 0, L.W, L.H); V.flash *= 0.86; }
    for (const b of V.bolts) {
      g.strokeStyle = `rgba(255,250,210,${b.life})`; g.lineWidth = 3.5; g.beginPath();
      b.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
      g.strokeStyle = `rgba(245,192,66,${b.life * 0.7})`; g.lineWidth = 8; g.globalAlpha = 0.25; g.stroke(); g.globalAlpha = 1;
      b.life *= 0.85;
    }
  }

  // ---------- station, mast, vane, windsock, flags ----------
  function drawStation(now, w) {
    const st = L.station, dl = daylight(((V.gh % 24) + 24) % 24);
    g.drawImage(dimmed('station', mix(0.5, 1, dl), 0.3), st.x, st.y, st.w, st.h);
    // wind vane with cardinal arms at the mast top
    const { x, top } = L.mast, s = st.h / 987;
    const theta = (w.wd * 45) * Math.PI / 180;      // direction the wind comes FROM
    const vy = top - 34 * s;
    g.save(); g.translate(x, vy);
    g.strokeStyle = P.ink; g.lineWidth = 2.4 * s + 1; g.fillStyle = '#c99a3a';
    // cardinal arms (N into the scene, E right, S toward us, W left)
    const arm = 64 * s;
    const pj = (a, r) => [Math.sin(a) * r, -Math.cos(a) * r * 0.32];
    const vanePx = Math.round(18 * s + 8); g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const [lab, a] of [['N', 0], ['E', Math.PI / 2], ['S', Math.PI], ['W', -Math.PI / 2]]) {
      const [ax, ay] = pj(a, arm); g.beginPath(); g.moveTo(0, 14 * s); g.lineTo(ax, ay + 14 * s); g.stroke();
      g.strokeStyle = dl < 0.25 ? P.ink : P.cream;
      txt(lab, ax * 1.28, ay * 1.28 + 14 * s, vanePx, 'label', 2);
      g.fillStyle = dl < 0.25 ? P.cream : P.ink;
      txt(lab, ax * 1.28, ay * 1.28 + 14 * s, vanePx, 'label');
      g.strokeStyle = P.ink;
    }
    // rotating arrow: the head points into the wind
    const wob = w.bf ? Math.sin(now / 300) * 0.06 * (w.bf / 3) : 0;
    const [hx, hy] = pj(theta + wob, 70 * s), [tx, ty] = pj(theta + wob + Math.PI, 58 * s);
    g.lineWidth = 4 * s + 1.5; g.strokeStyle = P.ink; g.beginPath(); g.moveTo(tx, ty - 10 * s); g.lineTo(hx, hy - 10 * s); g.stroke();
    g.fillStyle = P.terra; g.beginPath();
    const ang = Math.atan2(hy - ty, hx - tx);
    g.moveTo(hx + Math.cos(ang) * 14 * s, hy - 10 * s + Math.sin(ang) * 14 * s);
    g.lineTo(hx + Math.cos(ang + 2.5) * 16 * s, hy - 10 * s + Math.sin(ang + 2.5) * 16 * s);
    g.lineTo(hx + Math.cos(ang - 2.5) * 16 * s, hy - 10 * s + Math.sin(ang - 2.5) * 16 * s);
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle = P.sun; g.beginPath(); g.moveTo(tx, ty - 10 * s); g.lineTo(tx + Math.cos(ang + 1.9) * 22 * s, ty - 10 * s + Math.sin(ang + 1.9) * 22 * s);
    g.lineTo(tx + Math.cos(ang - 1.9) * 22 * s, ty - 10 * s + Math.sin(ang - 1.9) * 22 * s); g.closePath(); g.fill(); g.stroke();
    g.restore();
    // windsock on a bracket below: streams downwind, fills with the wind
    const sockY = top + 120 * s, len = (50 + 30 * clamp(w.bf / 5, 0, 1)) * s + 20;
    const down = -Math.sin(theta);           // + = streams to the right
    const droop = 1 - clamp(w.bf / 4, 0, 1);
    g.save(); g.translate(x, sockY);
    const flap = Math.sin(now / (160 - w.bf * 15)) * 3 * s;
    const dx = (Math.abs(down) < 0.25 ? 0.4 : down) * len * (1 - droop * 0.6), dy = len * droop * 0.9 + flap;
    for (let k = 0; k < 5; k++) {
      const a0 = k / 5, a1 = (k + 1) / 5, r0 = mix(13, 6, a0) * s + 3, r1 = mix(13, 6, a1) * s + 3;
      g.fillStyle = k % 2 ? '#fff6e6' : P.terra; g.strokeStyle = P.ink; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(dx * a0, dy * a0 - r0); g.lineTo(dx * a1, dy * a1 - r1); g.lineTo(dx * a1, dy * a1 + r1); g.lineTo(dx * a0, dy * a0 + r0); g.closePath(); g.fill(); g.stroke();
    }
    g.restore();
    // anemometer cups spin with wind force
    const ay = top + 62 * s, spin = now / 1000 * (w.bf * 2.2);
    g.save(); g.translate(x, ay); g.strokeStyle = P.ink; g.lineWidth = 2;
    for (let k = 0; k < 3; k++) {
      const a = spin + k * 2.094, ex = Math.cos(a) * 26 * s, ey = Math.sin(a) * 8 * s;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(ex, ey); g.stroke();
      g.fillStyle = '#c99a3a'; g.beginPath(); g.arc(ex, ey, 6 * s + 1.5, 0, Math.PI * 2); g.fill(); g.stroke();
    }
    g.restore();
    // the hoisted forecast
    const hoist = V.hoisted;
    if (hoist) {
      const k = hoist.k = Math.min(1, hoist.k + (FAST || REDUCED ? 1 : 0.04));
      const y = mix(L.mast.foot, top + 170 * s, k);
      if (hoist.cat) drawCloth(hoist.cat, x + 3, y, L.flagW * 1.05, L.flagH * 1.05, now, w, down || 1);
      if (hoist.temp && hoist.temp !== 'same') drawPennant(hoist.temp, x + 3, hoist.cat ? y + L.flagH * 1.2 : mix(L.mast.foot, top + 170 * s + L.flagH * 1.2, k), L.flagW * 0.9, now, down || 1);
    }
  }
  // A flag hanging from (x, y): cloth waves in the wind.
  function drawCloth(cat, x, y, w, h, now, wxs, dirx = 1, hanging = false) {
    const c = FLAG[cat], amp = hanging ? 3 : 4 + (wxs?.bf || 1) * 1.2, ph = now / (hanging ? 600 : 260);
    const sgn = dirx >= 0 ? 1 : -1;
    g.save(); g.translate(x, y); if (sgn < 0 && !hanging) g.scale(-1, 1);
    const N = 10, pts = [];
    for (let i = 0; i <= N; i++) { const u = i / N; pts.push([u * w, Math.sin(ph + u * 4) * amp * u]); }
    g.beginPath(); g.moveTo(0, 0);
    pts.forEach(([px, py]) => g.lineTo(px, py));
    for (let i = N; i >= 0; i--) { const [px, py] = pts[i]; g.lineTo(px, py + h); }
    g.closePath();
    g.fillStyle = c.cloth; g.strokeStyle = P.ink; g.lineWidth = 2.2; g.fill();
    g.save(); g.clip();
    g.fillStyle = c.dark; for (let i = 0; i < N; i++) if (Math.cos(ph + (i / N) * 4) < -0.2) g.fillRect(pts[i][0], -20, w / N + 1, h + 40);
    g.restore(); g.stroke();
    // emblem
    g.translate(w * 0.5, h * 0.5 + Math.sin(ph + 2) * amp * 0.5);
    if (sgn < 0 && !hanging) g.scale(-1, 1);
    emblem(cat, Math.min(w, h) * 0.32, c.mark);
    g.restore();
  }
  function emblem(cat, r, col) {
    g.fillStyle = col; g.strokeStyle = col; g.lineWidth = Math.max(2, r * 0.16); g.lineCap = 'round';
    if (cat === 'sun') {
      g.beginPath(); g.arc(0, 0, r * 0.55, 0, Math.PI * 2); g.fill();
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.beginPath(); g.moveTo(Math.cos(a) * r * 0.75, Math.sin(a) * r * 0.75); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); g.stroke(); }
    } else if (cat === 'cloud' || cat === 'rain' || cat === 'storm') {
      const cy = cat === 'cloud' ? 0 : -r * 0.25;
      g.beginPath(); g.arc(-r * 0.4, cy + r * 0.1, r * 0.38, 0, Math.PI * 2); g.arc(r * 0.05, cy - r * 0.2, r * 0.5, 0, Math.PI * 2); g.arc(r * 0.5, cy + r * 0.12, r * 0.35, 0, Math.PI * 2); g.fill();
      g.fillRect(-r * 0.75, cy + r * 0.1, r * 1.5, r * 0.36);
      if (cat === 'rain') for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(i * r * 0.45, r * 0.55); g.lineTo(i * r * 0.45 - r * 0.12, r * 0.95); g.stroke(); }
      if (cat === 'storm') { g.beginPath(); g.moveTo(r * 0.1, r * 0.35); g.lineTo(-r * 0.2, r * 0.75); g.lineTo(r * 0.08, r * 0.72); g.lineTo(-r * 0.12, r * 1.1); g.lineTo(r * 0.35, r * 0.6); g.lineTo(r * 0.08, r * 0.62); g.lineTo(r * 0.3, r * 0.35); g.closePath(); g.fill(); }
    } else if (cat === 'fog') {
      for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(-r * 0.85 + (i === 0 ? r * 0.2 : 0), i * r * 0.42); g.lineTo(r * 0.85 - (i === 1 ? r * 0.3 : 0), i * r * 0.42); g.stroke(); }
    } else if (cat === 'warmer' || cat === 'cooler') {
      const up = cat === 'warmer' ? -1 : 1;
      g.beginPath(); g.moveTo(0, up * r * 0.8); g.lineTo(-r * 0.6, up * r * 0.1); g.lineTo(r * 0.6, up * r * 0.1); g.closePath(); g.fill();
      g.fillRect(-r * 0.2, up > 0 ? -r * 0.6 : r * 0.1 - 0.01, r * 0.4, r * 0.5);
    }
  }
  function drawPennant(temp, x, y, w, now, dirx = 1) {
    const c = FLAG[temp], sgn = dirx >= 0 ? 1 : -1, h = w * 0.62, wav = Math.sin(now / 240) * 4;
    g.save(); g.translate(x, y); if (sgn < 0) g.scale(-1, 1);
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(w * 0.5, wav, w, h / 2 + wav); g.quadraticCurveTo(w * 0.5, h + wav, 0, h); g.closePath();
    g.fillStyle = c.cloth; g.strokeStyle = P.ink; g.lineWidth = 2.2; g.fill(); g.stroke();
    g.translate(w * 0.32, h / 2); if (sgn < 0) g.scale(-1, 1); emblem(temp, h * 0.38, c.mark);
    g.restore();
  }
  // Points along the flag line (a sagging rope).
  function linePoint(u) {
    const { x0, y0, x1, y1, sag } = L.line;
    return [mix(x0, x1, u), mix(y0, y1, u) + Math.sin(Math.PI * u) * sag];
  }
  function lineSlots() {
    const ids = K.api.status() === 'playing' ? K.api.legalActions().filter((a) => !a.idle).map((a) => a.id) : [];
    const n = ids.length;
    return ids.map((id, i) => {
      // On narrow screens spread the five labels across the usable line, with room at the ends.
      const start = L.tall ? (n === 2 ? 0.13 : 0.08) : 0.08;
      const end = L.tall ? (n === 2 ? 0.67 : 0.89) : 0.88;
      const u = n === 1 ? 0.5 : mix(start, end, i / (n - 1));
      const [x, y] = linePoint(u);
      return { id, x, y, u };
    });
  }
  function drawLine(now, w) {
    const { x0, y0 } = L.line;
    // post
    g.fillStyle = '#8a5a35'; g.strokeStyle = P.ink; g.lineWidth = 2;
    g.fillRect(x0 - 5, y0 - 8, 10, L.H - y0); g.strokeRect(x0 - 5, y0 - 8, 10, L.H - y0);
    g.strokeStyle = '#6b4a2e'; g.lineWidth = 2.2; g.beginPath();
    for (let i = 0; i <= 24; i++) { const [x, y] = linePoint(i / 24); i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
    const sel = V.hover;
    for (const s of lineSlots()) {
      const cat = s.id.replace(/^fly-|^temp-/, '');
      const lift = sel === s.id ? -6 : 0;
      const fw = L.flagW, fh = L.flagH;
      g.fillStyle = '#c99a3a'; g.fillRect(s.x - 3, s.y - 4, 6, 8);
      if (s.id.startsWith('fly-')) drawCloth(cat, s.x - fw / 2, s.y + 2 + lift, fw, fh, now + s.u * 900, w, 1, true);
      else drawPennant(cat, s.x - fw * 0.4, s.y + 2 + lift, fw * 0.95, now, 1);
      if (V.coach && !FAST) {
        const pulse = 0.5 + 0.5 * Math.sin(now / 220);
        g.strokeStyle = `rgba(245,192,66,${0.5 + 0.5 * pulse})`; g.lineWidth = 4; g.strokeRect(s.x - fw / 2 - 6, s.y - 4 + lift, fw + 12, fh + 14);
      }
    }
  }

  // ---------- instruments: barometer (with set hand), barograph, hygrometer ----------
  function drawInstruments(w) {
    const { x, y, r, w: bw, h: bh } = L.inst, S = K.S;
    const gh = Math.round(V.gh);
    const p = R.pressure(S, gh), p06 = R.pressure(S, 24 * Math.floor(gh / 24) + 6);
    const cx = x + r * 1.05, cy = y + r * 1.1;
    // wooden backing board on its post
    g.fillStyle = '#7a4a2a'; g.strokeStyle = P.ink; g.lineWidth = 2;
    g.fillRect(x + bw * 0.45, y + bh - 4, r * 0.22, L.H - y - bh); g.strokeRect(x + bw * 0.45, y + bh - 4, r * 0.22, L.H - y - bh);
    g.fillStyle = '#a8693f'; g.strokeStyle = P.ink; g.lineWidth = 2.5;
    roundRect(x - r * 0.1, y, bw, bh, 10); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.12)'; roundRect(x - r * 0.1 + 6, y + 6, bw - 12, 10, 4); g.fill();
    // barometer face
    g.fillStyle = '#c99a3a'; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#fff6e6'; g.beginPath(); g.arc(cx, cy, r * 0.86, 0, Math.PI * 2); g.fill(); g.stroke();
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, P0 = 965, P1 = 1045;
    const ang = (pp) => a0 + (a1 - a0) * clamp((pp - P0) / (P1 - P0), 0, 1);
    g.lineWidth = 1.2;
    for (let pp = 970; pp <= 1040; pp += 5) {
      const a = ang(pp), r0 = r * (pp % 10 ? 0.76 : 0.71);
      g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r * 0.84, cy + Math.sin(a) * r * 0.84); g.stroke();
    }
    g.fillStyle = P.ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    const dialLabels = [[975, 'storm', -0.46, 0.13], [992, 'rain', -0.48, -0.34], [1007, 'cloud', 0, -0.6], [1022, 'sun', 0.48, -0.34], [1036, 'dry', 0.52, 0.13]];
    for (const [pp, kind, mx, my] of dialLabels) {
      const a = ang(pp), compact = L.tall;
      const key = compact && (kind === 'storm' || kind === 'cloud' || kind === 'dry') ? `dial.compact.${kind}` : `dial.${kind}`;
      txt(t(key), cx + (compact ? mx : Math.cos(a) * 0.55) * r,
        cy + (compact ? my : Math.sin(a) * 0.55) * r, compact ? 8 : Math.max(8, r * 0.13), 'label');
    }
    // set hand: where the needle stood at 6:00
    const hand = (pp, col, wdt, len) => { const a = ang(pp); g.strokeStyle = col; g.lineWidth = wdt; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx - Math.cos(a) * r * 0.12, cy - Math.sin(a) * r * 0.12); g.lineTo(cx + Math.cos(a) * r * len, cy + Math.sin(a) * r * len); g.stroke(); };
    hand(p06, '#c99a3a', Math.max(2.5, r * 0.05), 0.8);
    hand(p, P.ink, Math.max(2, r * 0.04), 0.78);
    g.fillStyle = P.ink; g.beginPath(); g.arc(cx, cy, r * 0.07, 0, Math.PI * 2); g.fill();
    txt(`${Math.round(p)} hPa`, cx, cy + r * 0.42, Math.max(10, r * 0.17), 'bold');
    const dp = Math.round((p - p06) * 10) / 10;
    // barograph strip: last 24 h
    const gx = cx + r * 1.15, gy = y + r * 0.2, gw = bw - (gx - x) - r * 0.18, gh2 = r * (L.tall ? 0.74 : 1);
    g.fillStyle = '#fbf3de'; roundRect(gx, gy, gw, gh2, 5); g.fill(); g.stroke();
    g.strokeStyle = 'rgba(46,51,82,0.18)'; g.lineWidth = 1;
    for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(gx, gy + gh2 * i / 4); g.lineTo(gx + gw, gy + gh2 * i / 4); g.stroke(); }
    const pts = []; for (let k = 24; k >= 0; k -= 1) pts.push(R.pressure(S, gh - k));
    const lo = Math.min(...pts) - 1.5, hi = Math.max(...pts) + 1.5, span = Math.max(8, hi - lo), mid = (lo + hi) / 2;
    g.strokeStyle = '#7a2fa0'; g.lineWidth = 2; g.beginPath();
    pts.forEach((v, i) => { const px = gx + 4 + (gw - 8) * i / 24, py = gy + gh2 / 2 - (v - mid) / span * (gh2 - 8); i ? g.lineTo(px, py) : g.moveTo(px, py); });
    g.stroke();
    // hygrometer
    const hx = gx + gw * 0.5, hr = Math.min(gw * 0.36, r * 0.55), hy = gy + gh2 + hr + r * 0.18;
    g.fillStyle = '#c99a3a'; g.strokeStyle = P.ink; g.lineWidth = 2; g.beginPath(); g.arc(hx, hy, hr, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#fff6e6'; g.beginPath(); g.arc(hx, hy, hr * 0.82, 0, Math.PI * 2); g.fill();
    const ha = Math.PI * 0.8 + Math.PI * 1.4 * (w.rh / 100);
    g.fillStyle = '#9ad0ef'; g.beginPath(); g.moveTo(hx, hy); g.arc(hx, hy, hr * 0.8, Math.PI * 0.8 + Math.PI * 1.4 * 0.9, Math.PI * 2.2); g.closePath(); g.fill();
    g.strokeStyle = '#285a9e'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + Math.cos(ha) * hr * 0.75, hy + Math.sin(ha) * hr * 0.75); g.stroke();
    g.fillStyle = P.ink;
    txt(`${w.temp}°C`, hx, hy + hr * 0.42, Math.max(9, r * 0.15), 'bold');
    // Separate, two-line readouts keep long signed deltas and 100% humidity in their columns.
    const left = x + 2, cut = gx - 3, right = x - r * 0.1 + bw - 5;
    const readoutH = Math.max(24, r * 0.53), readoutY = y + bh - readoutH - 5;
    const dpText = `${dp > 0 ? '+' : dp < 0 ? '−' : ''}${Math.abs(dp).toFixed(1)} hPa`;
    drawReadout(left, cut - 2, t('baro.since'), dpText, dp <= -1.5 ? '#ffdfd2' : dp >= 1.5 ? '#e3f6d2' : P.cream);
    drawReadout(cut + 2, right, t('hygro.label'), `${w.rh}%`, P.cream);
    function drawReadout(x0, x1, label, value, color) {
      g.fillStyle = color; g.strokeStyle = P.ink; g.lineWidth = 1.5;
      roundRect(x0, readoutY, x1 - x0, readoutH, 5); g.fill(); g.stroke();
      g.fillStyle = P.ink;
      txt(label, (x0 + x1) / 2, readoutY + readoutH * 0.28, Math.max(9, r * 0.16), 'label');
      txt(value, (x0 + x1) / 2, readoutY + readoutH * 0.72, Math.max(10, r * 0.2), 'bold');
    }
  }
  function roundRect(x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  // ---------- telegraph tags at the horizons ----------
  function drawTelegraph() {
    const S = K.S, day = Math.floor(V.gh / 24);
    if (!telegraphVisible()) return;
    const tel = R.telegraph(S, day);
    const tw = L.tele.w, th = L.tele.h, y = L.tele.y;
    for (const [side, cat] of [['west', tel.west], ['east', tel.east]]) {
      const x = side === 'west' ? 10 : L.W - tw - 10;
      g.save();
      g.fillStyle = cat === 'none' ? 'rgba(220,222,230,0.92)' : 'rgba(255,246,230,0.95)'; g.strokeStyle = P.ink; g.lineWidth = 2;
      roundRect(x, y, tw, th, 8); g.fill(); g.stroke();
      g.fillStyle = P.ink; g.textAlign = 'left'; g.textBaseline = 'middle';
      const place = L.tall && L.W <= 350 ? `tele.compact.${side}` : `tele.${side}`;
      txt(t(place), x + 10, y + th * 0.3, L.tall ? 11 : Math.round(14 * L.u + 3), 'bold');
      txt(cat === 'none' ? t('tele.down') : `${t('tele.today')}: ${t(`cat.${cat}`)}`, x + 10, y + th * 0.72, L.tall ? 11 : Math.round(13 * L.u + 3), 'label');
      if (cat !== 'none') {
        const c = FLAG[cat]; g.save(); g.translate(x + tw - th * 0.55, y + th * 0.5);
        g.fillStyle = c.cloth; g.beginPath(); g.arc(0, 0, th * 0.38, 0, Math.PI * 2); g.fill(); g.stroke();
        emblem(cat, th * 0.26, c.mark); g.restore();
      }
      // arrow showing the westerlies' direction of travel
      if (side === 'west' && cat !== 'none' && !L.tall) {
        g.strokeStyle = P.ink; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x + tw + 6, y + th / 2); g.lineTo(x + tw + 34, y + th / 2); g.stroke();
        g.beginPath(); g.moveTo(x + tw + 34, y + th / 2 - 6); g.lineTo(x + tw + 42, y + th / 2); g.lineTo(x + tw + 34, y + th / 2 + 6); g.fill();
      }
      g.restore();
    }
  }
  function telegraphVisible() { return V.gh % 24 >= 12; }

  // ---------- cast ----------
  const cast = {
    yun: { id: 'yun', role: 'player', state: 'idle', revision: 0, action: null, sprite: 'yun-look', bob: 0 },
    gu: { id: 'gu', role: 'npc', state: 'idle', revision: 0, action: null, sprite: 'gu-smug', bob: 0 },
    npc: { id: 'bao', role: 'npc', state: 'idle', revision: 0, action: null, sprite: 'bao-happy', bob: 0 },
  };
  const POSE = { yun: { idle: 'yun-look', work: 'yun-point', react: 'yun-think', celebrate: 'yun-cheer', fail: 'yun-soaked', shock: 'yun-shock' } };
  function cue(key, state, sprite, action) {
    const a = cast[key];
    a.state = state; a.sprite = sprite; a.action = action ?? a.action; a.revision += 1; a.bounce = REDUCED ? 0 : 1;
  }
  function npcFor(day) { const kind = K.S.ev[Math.min(day, K.S.ev.length - 1)].kind; return { kind, who: OWNER[kind] }; }
  function syncNpc(day, mood) {
    const { who } = npcFor(day);
    cast.npc.id = who;
    if (mood) return;
    cast.npc.sprite = `${who}-happy`;
  }
  function drawCast(now) {
    L.heads = {};
    const order = ['gu', 'npc', 'yun'];
    for (const key of order) {
      const a = cast[key], spot = L.cast[key];
      a.bounce = (a.bounce || 0) * 0.9;
      const breathe = REDUCED ? 0 : Math.sin(now / 700 + key.length) * 0.008;
      const h = spot.h * (1 + breathe + a.bounce * 0.05);
      // contact shadow
      g.fillStyle = 'rgba(30,40,60,0.28)'; g.beginPath(); g.ellipse(spot.x, spot.foot - 2, spot.h * 0.2, spot.h * 0.035, 0, 0, Math.PI * 2); g.fill();
      const dim = daylight(((V.gh % 24) + 24) % 24);
      const hop = a.state === 'celebrate' ? Math.abs(Math.sin(now / 160)) * spot.h * 0.04 : 0;
      const shake = a.state === 'fail' || a.state === 'react' && key !== 'yun' ? Math.sin(now / 40) * a.bounce * 6 : 0;
      const d = drawSprite(a.sprite, spot.x + shake, spot.foot - hop, h, key === 'gu' ? false : key === 'npc', 1, mix(0.6, 1, dim));
      if (d) L.heads[key] = { x: spot.x + shake, y: spot.foot - hop - h * 0.98, h, width: d.w };
    }
  }
  // Foreground grass that sways with the wind.
  function drawGrass(now, w) {
    const sway = (REDUCED ? 0 : Math.sin(now / (500 - w.bf * 50))) * (0.02 + w.bf * 0.012);
    const items = L.tall ? [['grass-a', L.W * 0.9, L.H + 8, L.H * 0.1], ['grass-b', L.W * 0.05, L.H + 6, L.H * 0.06]]
      : [['grass-a', L.W * 0.27, L.H + 10, L.H * 0.17], ['grass-b', L.W * 0.53, L.H + 6, L.H * 0.1], ['grass-a', L.W * 0.985, L.H + 10, L.H * 0.15]];
    for (const [n, x, y, h] of items) {
      const im = IMG[n]; if (!im.width) continue;
      const wd = h * im.width / im.height;
      g.save(); g.translate(x, y); g.transform(1, 0, sway * (w.wd >= 4 && w.wd <= 6 ? 1 : -1), 1, 0, 0);
      g.drawImage(im, -wd / 2, -h, wd, h); g.restore();
    }
  }

  // ---------- big moments: stamp, confetti, shake ----------
  function drawStamp(now) {
    const s = V.stamp; if (!s) return;
    s.age += 16;
    const k = REDUCED ? 1 : clamp(s.age / 260, 0, 1), sc = mix(1.32, 1, 1 - (1 - k) ** 3), al = s.age > 2200 ? clamp(1 - (s.age - 2200) / 500, 0, 1) : 1;
    if (al <= 0) { V.stamp = null; return; }
    const x = L.W * (L.tall ? (L.W <= 350 ? 0.37 : 0.41) : 0.5);
    const terminalCompact = L.tall && L.W <= 350 && K.api.status() !== 'playing';
    const y = L.tall ? L.H * (terminalCompact ? 0.58 : 0.62) : Math.max(L.H * 0.32, feedback.getBoundingClientRect().bottom + 54);
    g.save(); g.globalAlpha = al; g.translate(x, y); g.rotate(-0.08); g.scale(sc, sc);
    const fs = Math.round((L.tall ? (L.W <= 350 ? 34 : 40) : 66) * Math.max(0.8, L.u));
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeStyle = P.ink; g.lineJoin = 'round';
    txt(s.text, 0, 0, fs, 'stamp', fs * 0.16);
    g.fillStyle = s.good ? P.sun : s.close ? '#c9b8e8' : '#ef6b4f'; txt(s.text, 0, 0, fs, 'stamp');
    const sub = Math.round(fs * 0.42);
    txt(s.sub, 0, fs * 0.78, sub, 'bold', fs * 0.08); g.fillStyle = '#fff6e6'; txt(s.sub, 0, fs * 0.78, sub, 'bold');
    g.restore();
  }
  function drawConfetti() {
    for (const c of V.confetti) {
      c.x += c.vx; c.y += c.vy; c.vy += 0.18; c.r += c.vr; c.life -= 0.012;
      g.save(); g.globalAlpha = clamp(c.life, 0, 1); g.translate(c.x, c.y); g.rotate(c.r);
      g.fillStyle = c.col; g.fillRect(-7, -4, 14, 9); g.restore();
    }
    V.confetti = V.confetti.filter((c) => c.life > 0 && c.y < L.H + 20);
  }
  function burst(x, y, cols) {
    if (REDUCED || FAST) return;
    for (let i = 0; i < 60; i++) V.confetti.push({ x, y, vx: (fx() - 0.5) * 12, vy: -fx() * 10 - 3, r: fx() * 6, vr: (fx() - 0.5) * 0.3, life: 1.6, col: cols[i % cols.length] });
  }
  function drawEndingSky(now) {
    if (K.api.status() === 'won' && !pendingReveal()) {
      // Thin golden rays behind the clouds' edge: celebratory without washing out the sky.
      const cx = L.W * 0.5, cy = L.H * 0.12;
      g.save(); g.globalCompositeOperation = 'soft-light'; g.translate(cx, cy); g.rotate(now / 6000);
      g.fillStyle = 'rgba(255,214,120,0.32)';
      for (let i = 0; i < 12; i++) { g.rotate(Math.PI / 6); g.beginPath(); g.moveTo(0, 0); g.lineTo(L.W * 0.7, -22); g.lineTo(L.W * 0.7, 22); g.closePath(); g.fill(); }
      g.restore();
    }
  }

  // ---------- frame ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(64, now - last); last = now;
    tintBudget = REDUCED ? Infinity : 1; frameNo++;
    stepSequence(dt);
    if (V.seq == null && Math.abs(V.gh - V.target) > 0.001) V.gh += (V.target - V.gh) * (FAST || REDUCED ? 1 : 0.08);
    // Reduced motion: ambient motion (drift, flutter, sway) holds still; changes arrive as cuts.
    now = REDUCED ? 0 : now;
    const w = currentWx();
    A.weather(w.bf, w.pr);
    g.save();
    if (V.shake > 0.3 && !REDUCED) { g.translate((fx() - 0.5) * V.shake, (fx() - 0.5) * V.shake); V.shake *= 0.88; }
    drawSky(now, w);
    drawEndingSky(now);
    drawLand(w);
    g.restore();
    drawConfetti();
    drawStation(now, w);
    drawLine(now, w);
    drawInstruments(w);
    drawCast(now);
    drawGrass(now, w);
    drawRain(now, w);
    drawLightning(now, w);
    drawStamp(now);
    drawTelegraph();
    placeHotspots();
    placeCoach();
    placeBubbles();
    publishLife();
    window.__GA_READY__ = true;
    requestAnimationFrame(frame);
  }

  // ---------- sequences (opening time-lapse, reveal) ----------
  function playOpening() {
    if (FAST || REDUCED) { V.seq = null; V.gh = V.target = restHour(); return; }
    const d = K.S.day;
    V.seq = { kind: 'open', t: 0, dur: 3200, from: 24 * d + 7, to: 24 * d + 18 };
    V.gh = V.seq.from;
  }
  function playReveal(rec) {
    const d = K.S.day;
    if (FAST) { V.seq = null; V.gh = V.target = restHour(); verdict(rec, true); afterReveal(); return; }
    // Hold on the weather that decided the call, even if it passed before the midday shot.
    const phenomenon = { fog: 'fog', rain: 'rain', storm: 'thunder' }[rec.act];
    const hour = phenomenon
      ? [12, 11, 13, 10, 14, 9, 15, 8, 16, 7, 17, 6, 18].find((h) => R.wx(K.S, 24 * d + h).pr === phenomenon) ?? 12
      : 12;
    V.seq = { kind: 'reveal', t: 0, dur: 8200, from: 24 * (d - 1) + 18, to: 24 * d + 18, impact: (hour + 6) / 24, rec, fired: false };
    V.gh = V.seq.from;
  }
  function stepSequence(dt) {
    const s = V.seq; if (!s) return;
    s.t += dt;
    const k = clamp(s.t / s.dur, 0, 1);
    if (s.kind === 'reveal') {
      // night passes quickly, the day itself slower, with a pause at the verdict
      const kk = REDUCED ? (k < 0.55 ? 0.3 : s.impact)
        : k < 0.18 ? k / 0.18 * 0.45
        : k < 0.55 ? mix(0.45, s.impact, (k - 0.18) / 0.37)
        : k < 0.76 ? s.impact : mix(s.impact, 1, (k - 0.76) / 0.24);
      V.gh = mix(s.from, s.to, kk);
      if (!s.fired && k >= 0.55) { s.fired = true; verdict(s.rec, false); }
      if (!s.answered && k >= 0.77) {
        s.answered = true;
        const rec = s.rec;
        say('gu', rec.grandpa === rec.act && rec.ds <= 0 ? 'line.gu.miss' : 'line.gu.hit', {}, { kind: 'bark', to: 'yun', ms: 1800 });
      }
    } else V.gh = mix(s.from, s.to, 1 - (1 - k) ** 2);
    if (k >= 1) { V.seq = null; V.gh = V.target = restHour(); if (s.kind === 'reveal') afterReveal(); }
  }
  function skip() {
    if (!V.seq) return;
    const s = V.seq;
    if (s.kind === 'reveal' && K.api.status() !== 'playing' && s.rec.day === K.S.day) {
      // Skip the night on request, then give the final weather and cast their own beat.
      s.t = Math.max(s.t, s.dur * 0.55);
      return;
    }
    V.seq = null; V.gh = V.target = restHour();
    if (s.kind === 'reveal') { if (!s.fired) verdict(s.rec, true); afterReveal(); }
  }
  const feedback = $('feedback');
  function showForecast(rec) {
    delete feedback.dataset.gaConfirmed;
    const d = K.S.sea.tmax[rec.day] - K.S.sea.tmax[rec.day - 1];
    const change = `${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d)}°C`;
    const cat = t(`cat.${rec.act}`);
    const temp = (v) => t(v === 'same' ? 'result.same' : `temp.${v}`);
    const skyRight = rec.fc === rec.act, tempRight = rec.temp === rec.tact;
    $('feedback-sky').textContent = t(skyRight ? 'result.flagRight' : 'result.flagWrong', { pick: t(`cat.${rec.fc}`), actual: cat });
    $('feedback-temp').textContent = t(tempRight ? 'result.tempRight' : 'result.tempWrong', { pick: temp(rec.temp), actual: temp(rec.tact), d: change });
    const why = rec.why === 'K2' ? (R.klass(rec.act) === 'wet' ? 'K2fall' : 'K2rise') : rec.why;
    $('feedback-why').textContent = t(why && why !== 'none' ? `result.why.${why}` : `result.observed.${rec.act}`, { cat });
    feedback.hidden = false;
  }
  function verdict(rec, quiet) {
    clearSpeech();
    showForecast(rec);
    const good = rec.ds > 0, close = rec.ds >= -1 && rec.ds <= 0;
    const delta = rec.delta;
    if (!quiet) V.stamp = { text: t(rec.halved ? 'result.blown' : good ? 'result.hit' : close ? 'result.close' : 'result.miss'), sub: t(rec.halved ? 'result.halved' : 'result.delta', { d: `${delta >= 0 ? '+' : ''}${delta}` }), good, close, age: 0 };
    const wetMiss = !good && (rec.act === 'rain' || rec.act === 'storm');
    cue('yun', good ? 'celebrate' : 'fail', good ? 'yun-cheer' : wetMiss ? 'yun-soaked' : 'yun-shock');
    const who = cast.npc.id;
    cue('npc', good || close ? 'celebrate' : 'fail', `${who}-${good || close ? 'happy' : 'wet'}`);
    const guRight = rec.grandpa === rec.act;
    cue('gu', guRight && !good ? 'celebrate' : good && !guRight ? 'react' : 'fail', guRight && !good ? 'gu-smug' : good && !guRight ? 'gu-shock' : 'gu-grump');
    if (!quiet) {
      if (good) { A.hit(); burst(L.W / 2, L.H * 0.3, [FLAG.sun.cloth, FLAG[rec.fc].cloth, '#fff6e6', FLAG.cooler.cloth]); }
      else { A.miss(); V.shake = 18; }
      const reaction = good && rec.temp === rec.tact ? 'react.good' : good || close ? 'react.close' : 'react.bad';
      say('npc', reaction, {}, { kind: 'bark', to: 'yun', ms: 1740 });
    }
    renderHud();
  }
  function afterReveal() {
    if (!FAST || K.api.status() !== 'playing') V.hoisted = null;
    clearSpeech();
    if (K.api.status() === 'playing') {
      const day = K.S.day;
      talkTimers.push(setTimeout(() => {
        if (V.seq || K.S.day !== day || K.S.stage !== 'temp') return;
        cue('yun', 'idle', 'yun-look'); cue('gu', 'idle', 'gu-smug');
        syncNpc(day + 1); cast.npc.revision++; cast.npc.state = 'idle';
        dayTalk();
      }, FAST ? 0 : 2400));
    } else {
      V.stamp = null;
    }
    renderAll();
  }

  // ---------- dialogue bubbles anchored to speakers ----------
  const lines = [];
  let lineId = 0;
  function clearSpeech() {
    talkTimers.forEach(clearTimeout);
    talkTimers = [];
    for (const l of lines) l.el.remove();
    lines.length = 0;
  }
  function say(key, textKey, vars = {}, { kind = 'bark', to = null, exchange = null, ms = 3000, confirmed = null } = {}) {
    if (FAST) return;
    for (const l of lines) if (l.key === key) l.until = 0;
    const el = document.createElement('div');
    el.className = `bubble ${key === 'yun' ? 'player' : ''}`;
    const id = `l${++lineId}`;
    el.dataset.gaLifeSpeech = id;
    el.dataset.speaker = cast[key].id;
    if (to) el.dataset.recipient = cast[to].id;
    el.dataset.kind = kind;
    if (exchange) el.dataset.exchange = exchange;
    if (confirmed) el.dataset.gaConfirmed = confirmed;
    const img = document.createElement('canvas'); img.className = 'portrait'; img.width = img.height = 72;
    const face = IMG[cast[key].sprite];
    if (face?.width) img.getContext('2d').drawImage(face, 0, 0, face.width, face.width, 0, 0, 72, 72);
    const span = document.createElement('span'); span.dataset.gaLifeLine = ''; span.textContent = t(textKey, vars);
    el.append(img, span);
    bubbles.append(el);
    lines.push({ key, el, until: REDUCED && V.seq?.kind !== 'reveal' ? Infinity : performance.now() + ms });
  }
  function placeBubbles() {
    if (!lines.length) return;
    const now = performance.now(), gap = 12, edge = 8;
    const occupied = [...document.querySelectorAll('.band.top > *, .band.bottom button, #hotspots button, #coach, #prompt, #feedback, #ending .card')]
      .filter((el) => el.offsetWidth).map((el) => el.getBoundingClientRect());
    const box = (left, top, width, height) => ({ left, top, right: left + width, bottom: top + height });
    const { x, y, w, h, r } = L.inst;
    occupied.push(box(x - r * 0.1, y, w, h));
    const mast = L.mast;
    occupied.push(box(mast.x - 88 * L.station.h / 987 - 8, mast.top - 64 * L.station.h / 987, 176 * L.station.h / 987 + 16, 70 * L.station.h / 987));
    if (telegraphVisible()) {
      const { y, w, h } = L.tele;
      occupied.push(box(10, y, w, h), box(L.W - w - 10, y, w, h));
    }
    for (const head of Object.values(L.heads)) occupied.push(box(head.x - head.width * 0.32, head.y, head.width * 0.64, head.h));
    // Work up from each speaker's head. Only use a row where the portrait and text both fit.
    for (let i = lines.length - 1; i >= 0; i--) {
      const l = lines[i];
      if (now > l.until) { l.el.remove(); lines.splice(i, 1); continue; }
      const head = L.heads?.[l.key];
      if (!head) { l.el.classList.remove('on'); continue; }
      const bw = l.el.offsetWidth, bh = l.el.offsetHeight;
      const wantedX = clamp(head.x - bw / 2, edge, L.W - bw - edge), wantedY = head.y - bh - gap;
      let best = null;
      for (const y of [wantedY, ...occupied.map((b) => b.top - bh - gap)]) {
        if (y < edge || y > wantedY) continue;
        const row = occupied.filter((b) => y + bh + gap > b.top && y < b.bottom + gap);
        for (const x of [wantedX, ...row.flatMap((b) => [b.left - bw - gap, b.right + gap])]) {
          if (x < edge || x + bw > L.W - edge || row.some((b) => x + bw + gap > b.left && x < b.right + gap)) continue;
          const cost = Math.hypot((x - wantedX) * 0.85, y - wantedY);
          if (!best || cost < best.cost) best = { x, y, cost };
        }
      }
      if (!best) { l.el.classList.remove('on'); continue; }
      const { x, y } = best;
      const anchored = head.x >= x && head.x <= x + bw && wantedY - y < 32;
      l.el.classList.toggle('stacked', !anchored);
      l.el.style.left = `${x}px`; l.el.style.top = `${y}px`;
      l.el.style.setProperty('--tail', `${clamp(head.x - (x + bw / 2), 16 - bw / 2, bw / 2 - 16)}px`);
      l.el.classList.add('on');
      occupied.push(box(x, y, bw, bh));
    }
  }
  let talkTimers = [];
  function dayTalk(withYun = false) {
    talkTimers.forEach(clearTimeout); talkTimers = [];
    if (FAST || K.api.status() !== 'playing') return;
    const S = K.S, ev = S.ev[S.day + 1], day = S.day;
    const ex = `day${S.day}-${lineId}`;
    // Reduced motion: the exchange appears at once as one cut instead of lines popping in over seconds.
    const later = (ms, f) => (REDUCED ? f() : talkTimers.push(setTimeout(() => { if (K.S.day === day && K.api.status() === 'playing') f(); }, ms)));
    say('npc', `plan.${ev.kind}`, {}, { kind: 'exchange', to: 'gu', exchange: ex, ms: 2300 });
    later(2200, () => say('gu', 'line.gu.call', { cat: t(`cat.${R.grandpaCall(K.S)}`) }, { kind: 'exchange', to: 'npc', exchange: ex, ms: 2600 }));
    if (withYun) later(4700, () => say('yun', 'line.yun.start', {}, { kind: 'bark', ms: 6000 }));
    if (!REDUCED) later(withYun ? 7000 : 4800, () => say('npc', 'reply.gu', {}, { kind: 'exchange', to: 'gu', exchange: ex, ms: 2600 }));
  }

  // ---------- witness for the life gate ----------
  function publishLife() {
    const rect = worldEl.getBoundingClientRect();
    const actors = [];
    for (const key of ['yun', 'gu', 'npc']) {
      const a = cast[key], hd = L.heads?.[key];
      if (!hd) continue;
      actors.push({ id: a.id, role: a.role, x: hd.x - rect.left, y: hd.y - rect.top, height: hd.h, state: a.state, revision: a.revision, action: a.action });
    }
    const o = { x: L.cast.yun.x - rect.left, y: L.cast.yun.foot - rect.top };
    window.__GA_LIFE_FRAME__ = { actors, depth: { mode: 'layered', origin: o, across: { x: o.x + 40, y: o.y }, away: { x: o.x + 12, y: o.y - 30 }, raised: { x: o.x, y: o.y - 40 } } };
  }
  window.__GA_LIFE__ = () => window.__GA_LIFE_FRAME__ || null;

  // ---------- actions: flags on the line ----------
  function pennantStakes(temp) {
    const big = K.S.ev[K.S.day + 1].big ? 2 : 1;
    const tmp = ['warmer', 'same', 'cooler'].map((x) => R.tempScore(temp, x));
    return [Math.min(...tmp) * big, Math.max(...tmp) * big];
  }
  function stakes(cat, temp) {
    // Exact trust change for every possible tomorrow, including the halving after a blown call.
    const S = K.S, big = S.ev[S.day + 1].big ? 2 : 1;
    const temps = temp ? [temp] : ['warmer', 'same', 'cooler'];
    const out = [];
    for (const act of CATS) for (const tp of temps) for (const tact of ['warmer', 'same', 'cooler']) {
      let v = Math.max(0, Math.min(60, S.trust + (R.skyScore(cat, act) + R.tempScore(tp, tact)) * big));
      if (R.klass(cat) !== R.klass(act) && !R.meta.TIERS[K.S.tier].practice) v = Math.floor(v / 2);
      out.push(v - S.trust);
    }
    return [Math.min(...out), Math.max(...out)];
  }
  let hotKey = '';
  function placeHotspots() {
    const slots = lineSlots();
    const key = `${K.S.day}|${K.S.stage}|${K.api.status()}|${L.W}x${L.H}|${slots.map((s) => s.id).join(',')}`;
    if (key !== hotKey) {
      hotKey = key; hot.innerHTML = '';
      for (const s of slots) {
        const b = document.createElement('button');
        b.className = 'flag-hit'; b.dataset.gaAction = s.id;
        const isFly = s.id.startsWith('fly-');
        const cat = s.id.replace(/^fly-|^temp-/, '');
        const [lo, hi] = isFly ? stakes(cat, K.S.ptemp || 'same') : pennantStakes(cat);
        const fmt = (v) => (v > 0 ? `+${v}` : `${v}`);
        b.innerHTML = `<span class="name">${t(isFly ? `cat.${cat}` : `temp.${cat}`)}</span>`
          + `<span class="pv" data-ga-preview><span data-ga-delta="trust" data-ga-value="${lo}..${hi}">${fmt(lo)}..${fmt(hi)}</span></span>`
          + (isFly ? '' : `<span class="lim" data-ga-limit="1/1">${t('act.limit')}</span>`);
        b.setAttribute('aria-label', t(isFly ? `cat.${cat}` : `temp.${cat}`));
        b.addEventListener('pointerenter', () => setHover(s.id));
        b.addEventListener('pointerleave', () => setHover(null));
        hot.append(b);
      }
    }
    const slotById = new Map(slots.map((s) => [s.id, s]));
    for (const b of hot.children) {
      const s = slotById.get(b.dataset.gaAction); if (!s) continue;
      const { x, y, w, h } = hitBox(s);
      b.style.left = `${x}px`; b.style.top = `${y}px`; b.style.width = `${w}px`; b.style.height = `${h}px`;
    }
    setHover(V.hover);
  }
  function hitBox(s) { const w = L.tall ? Math.max(44, L.flagW + 1) : L.flagW + 4, h = L.flagH + (L.tall ? 44 : 50); return { x: s.x - w / 2, y: s.y - 4, w, h }; }
  // Hover follows the pointer's last position, so a flag rebuilt under a resting pointer is lit
  // in the same frame instead of whenever the browser next re-hit-tests the layout.
  const ptr = { x: -1, y: -1 };
  window.addEventListener('pointermove', (e) => { ptr.x = e.clientX; ptr.y = e.clientY; }, { passive: true });
  function hoverFromPointer() {
    const r = worldEl.getBoundingClientRect(), px = ptr.x - r.left, py = ptr.y - r.top;
    const s = lineSlots().find((q) => { const b = hitBox(q); return px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h; });
    setHover(s?.id ?? null);
  }
  function setHover(id) {
    V.hover = id;
    for (const b of hot.children) b.classList.toggle('hot', b.dataset.gaAction === id);
  }
  // First-day coaching: the goal card, then one prompt beside the action to take next.
  const promptEl = $('prompt'), coachEl = $('coach');
  function placeCoach() {
    const S = K.S, on = K.api.status() === 'playing' && S.day === 1 && !S.history.length;
    coachEl.hidden = !on;
    if (on) {
      coachEl.classList.toggle('tall', L.tall);
      coachEl.style.top = `${L.tall ? L.inst.y + 4 : L.tele.y}px`;
      coachEl.style.left = L.tall ? `${L.inst.x + L.inst.w + 4}px` : '';
    }
    let id = null;
    if (on && S.stage === 'temp') id = 'temp-warmer';
    else if (on) { const flags = lineSlots().filter((x) => x.id.startsWith('fly-')); id = flags[Math.floor(flags.length / 2)]?.id; }
    const btn = id && hot.querySelector(`[data-ga-action="${id}"]`);
    if (!btn) { promptEl.hidden = true; delete promptEl.dataset.gaPrompt; return; }
    if (promptEl.dataset.gaPrompt !== id) { promptEl.dataset.gaPrompt = id; promptEl.textContent = t(S.stage === 'temp' ? 'coach.first' : 'coach.next'); }
    promptEl.hidden = false;
    const r = btn.getBoundingClientRect(), pw = promptEl.offsetWidth, ph = promptEl.offsetHeight;
    const cx = r.left + r.width / 2, left = clamp(cx - pw / 2, 6, L.W - pw - 6);
    promptEl.style.left = `${left}px`; promptEl.style.top = `${L.tall ? r.bottom + 12 : r.top - ph - 12}px`;
    promptEl.style.setProperty('--tail', `${cx - (left + pw / 2)}px`);
  }
  function renderActions() {
    hudActions.innerHTML = '';
    if (K.api.status() !== 'playing') return;
    const idle = K.api.legalActions().find((a) => a.idle);
    const b = document.createElement('button');
    b.className = 'chip idle'; b.dataset.gaAction = idle.id;
    b.textContent = t(K.S.stage === 'sky' ? 'act.same' : 'temp.same');
    if (K.S.stage === 'temp') b.dataset.gaLimit = '1/1';
    hudActions.append(b);
  }
  const times = $('times');
  function renderTimes() {
    times.innerHTML = '';
    if (K.api.status() !== 'playing') return;
    const lab = document.createElement('span'); lab.className = 'tl'; lab.textContent = t('time.label'); times.append(lab);
    for (const hh of [8, 13, 18]) {
      const b = document.createElement('button'); b.className = 'chip time'; b.textContent = t(`time.${hh}`);
      b.dataset.hour = hh;
      b.addEventListener('click', (e) => { e.stopPropagation(); skip(); V.target = 24 * K.S.day + hh; for (const x of times.querySelectorAll('button')) x.classList.toggle('on', x === b); });
      if (hh === 18) b.classList.add('on');
      times.append(b);
    }
  }

  // ---------- HUD ----------
  function renderHud() {
    requestAnimationFrame(fitTop);
    const S = K.S, st = K.api.status();
    // The environment resolves immediately. The displayed day and trust follow the visible result.
    const pending = pendingReveal();
    const day = pending ? pending.day - 1 : S.day;
    const trust = pending ? pending.trust - pending.delta : S.trust;
    $('day').textContent = t('hud.day', { day: Math.min(day, S.days), days: S.days });
    $('trust-label').textContent = t('hud.trust');
    const fullTrust = `${trust} · ${t('hud.target', { target: S.target })}`;
    $('trust-num').textContent = L.tall && L.W <= 350 ? `${trust}/${S.target}` : fullTrust;
    $('trust-num').title = fullTrust;
    $('trust-fill').style.width = `${(trust / 60) * 100}%`;
    $('trust-goal').style.left = `${(S.target / 60) * 100}%`;
    const m = $('meter');
    m.dataset.gaDue = String(S.days + 1); m.dataset.gaTarget = String(S.target);
    const danger = trust <= 3 || (day === S.days && trust < S.target);
    const caution = !danger && trust < S.target && day >= S.days - 2;
    m.dataset.gaLevel = !pending && st !== 'playing' ? (st === 'lost' ? 'danger' : 'ok') : danger ? 'danger' : caution ? 'caution' : 'ok';
    $('trust-warn').textContent = m.dataset.gaLevel === 'ok' ? '' : trust <= 3 ? `⚠ ${t(L.tall && L.W <= 350 ? 'hud.trustLow' : 'hud.trustWarn')}` : `⚠ ${t('hud.targetWarn')}`;
    $('sound').textContent = L.tall ? (A.muted ? '🔇' : '🔊') : t(A.muted ? 'sound.off' : 'sound.on');
    $('sound').setAttribute('aria-label', t(A.muted ? 'sound.off' : 'sound.on'));
    const langEl = $('lang'); langEl.textContent = t('lang');
    const u = new URL(location.href); u.searchParams.set('lang', { en: 'zh-CN', 'zh-CN': 'vi', vi: 'en' }[LANG]); langEl.href = u.toString();
    // ending card
    const end = $('ending');
    if (st === 'playing' || V.seq?.kind === 'reveal') { end.hidden = true; return; }
    end.hidden = false; end.className = `ending ${st}`;
    $('end-title').textContent = t(st === 'won' ? 'end.won' : 'end.lost');
    $('end-cause').textContent = st === 'lost' ? (S.trust <= 0 ? `${t('hud.trust')}: ${t('end.fired')}` : `${t('hud.trust')}: ${t('end.short', { target: S.target })}`) : '';
    $('end-cause').hidden = st !== 'lost';
    $('end-score').textContent = t('end.score', { y: S.hits, g: S.gHits, n: S.history.length });
    const strip = $('end-strip'); strip.innerHTML = '';
    for (const h of S.history) {
      const li = document.createElement('li'); li.className = h.fc === h.act ? 'hit' : 'miss';
      li.title = `${t(`cat.${h.fc}`)} → ${t(`cat.${h.act}`)}`;
      li.innerHTML = `<i class="f ${h.fc}"></i><i class="f ${h.act}"></i>`;
      strip.append(li);
    }
    $('again').textContent = t('end.again');
  }
  function renderAll() { renderHud(); renderActions(); renderTimes(); hotKey = ''; }

  // ---------- input ----------
  // Build the audio graph while idle; the first gesture only resumes it (no stall on the first tap).
  setTimeout(() => A.start(), 600);
  document.body.addEventListener('pointerdown', () => { A.start(); A.resume(); }, { once: true });
  document.body.addEventListener('click', (e) => {
    const el = e.target.closest('[data-ga-action]');
    if (el) { K.api.step(el.getAttribute('data-ga-action')); return; }
    if (!e.target.closest('button, a') && V.seq) skip();
  });
  $('lang').addEventListener('click', () => {
    try { sessionStorage.setItem('weather.switch', JSON.stringify({ snapshot: K.api.snapshot(), revealing: V.seq?.kind === 'reveal' })); } catch { /* storage off: the switch starts a new run */ }
  });
  $('sound').addEventListener('click', (e) => { e.stopPropagation(); A.start(); A.resume(); A.toggle(); renderHud(); });
  $('again').addEventListener('click', (e) => { e.stopPropagation(); K.api.reset((K.S.seed % 100000) + 1); });
  addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'Escape') skip();
    const n = Number(e.key);
    if (n >= 1 && n <= 5) { const ids = K.api.legalActions().filter((a) => !a.idle); if (ids[n - 1]) K.api.step(ids[n - 1].id); }
  });

  // ---------- rule events → view ----------
  K.on((ev, act) => {
    if (ev === 'reset' || ev === 'restore') {
      if (ev === 'reset') fxs = K.S.seed >>> 0;
      clearSpeech();
      V.stamp = null; V.confetti = []; V.hoisted = null;
      cue('yun', 'idle', 'yun-look', null); cue('gu', 'idle', 'gu-smug', null);
      syncNpc(K.S.day + 1); cue('npc', 'idle', cast.npc.sprite, null);
      V.coach = K.S.day === 1;
      if (K.S.stage === 'sky') V.hoisted = { cat: null, k: 1, temp: K.S.ptemp };
      V.target = restHour();
      if (ev === 'reset') { playOpening(); dayTalk(true); }
      else {
        V.seq = null; V.gh = V.target;
        const rec = K.S.history.at(-1);
        if (rec && K.api.status() !== 'playing') { syncNpc(K.S.day); verdict(rec, true); }
        else if (rec) showForecast(rec);
      }
      renderAll();
      if (!K.S.history.length) feedback.hidden = true;
      delete feedback.dataset.gaConfirmed;
      return;
    }
    // a step: respond at once, then stage the consequences
    if (V.seq && V.seq.kind === 'reveal') skip();
    hoverFromPointer();
    V.coach = false;
    const e = K.S.events[0];
    if (e?.kind === 'pennant') {
      V.seq = null; V.gh = V.target = restHour();
      V.hoisted = { cat: null, k: 0, temp: e.temp };
      cue('yun', 'work', 'yun-think', act.id);
      cue('gu', 'react', 'gu-smug', act.id);
      A.snap();
      say('yun', act.idle ? 'confirm.steady' : 'confirm.pennant', { temp: t(`temp.${e.temp}`) }, { kind: 'bark', ms: 2600, confirmed: act.id });
    } else if (e?.kind === 'reveal') {
      clearSpeech();
      V.hoisted = { cat: e.fc, k: 0, temp: e.temp };
      cue('yun', 'work', e.lazy ? 'yun-think' : 'yun-point', act.id);
      cue('npc', 'react', `${npcFor(K.S.day).who}-happy`, act.id);
      A.hoist();
      if (e.lazy) say('yun', 'line.yun.same', {}, { kind: 'bark', ms: 2000 });
      feedback.dataset.gaConfirmed = act.id;
      $('feedback-sky').textContent = t('confirm.flag', { cat: t(`cat.${e.fc}`) });
      $('feedback-temp').textContent = '';
      $('feedback-why').textContent = '';
      feedback.hidden = false;
      syncNpc(K.S.day, true);
      playReveal(e);
    }
    renderAll();
  });

  // ---------- go ----------
  addEventListener('resize', () => { layout(); renderHud(); hotKey = ''; });
  layout();
  syncNpc(K.S.day + 1);
  cast.npc.sprite = `${cast.npc.id}-happy`;
  V.coach = true;
  renderAll();
  if (resume) {
    K.api.restore(resume.snapshot || resume);
    const rec = K.S.history.at(-1);
    if (resume.revealing && rec) {
      clearSpeech();
      V.hoisted = { cat: rec.fc, k: 0, temp: rec.temp };
      syncNpc(rec.day);
      cue('yun', 'work', 'yun-point');
      $('feedback-sky').textContent = t('confirm.flag', { cat: t(`cat.${rec.fc}`) });
      $('feedback-temp').textContent = '';
      $('feedback-why').textContent = '';
      playReveal(rec);
      renderAll();
    }
  }
  else { playOpening(); dayTalk(true); }
  requestAnimationFrame(frame);
})();
