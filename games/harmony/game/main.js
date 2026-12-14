// Street Band — view. Draws the street corner, the band and the crowd from state every frame,
// places chord pads (DOM buttons over canvas-printed pads), keeps the song clock in live play and
// stages every rule outcome (clash, retrogression, parallels, cadences) on the faces in the world.
(async function () {
  const params = new URLSearchParams(location.search);
  const FAST = params.get('fast') === '1';
  const SEED = Number(params.get('seed')) || 1;
  const tables = {};
  const loadTable = async (lang) => (tables[lang] ??= await fetch(`i18n/${lang}.json`).then((r) => r.json()));
  let lang = params.get('lang') === 'zh-CN' || params.get('lang') === 'th' ? params.get('lang') : 'en';
  // th falls back to the English table for any key th.json does not have yet.
  if (lang === 'th') tables.th = { ...(await loadTable('en')), ...(await fetch('i18n/th.json').then((r) => r.json())) };
  await loadTable(lang);
  const t = (key, vars = {}) => {
    const s = tables[lang][key];
    if (s === undefined) throw new Error(`Missing ${lang} translation: ${key}`);
    return s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));
  };

  const R = window.GAME_RULES;
  const K = window.GAKernel(R);
  K.api.reset(SEED);
  const live = () => !FAST && !window.__GA_AGENTS__;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  // Reduced motion: every response is a static change made at once, and nothing keeps moving.
  const still = () => reduce.matches;

  // ---------------------------------------------------------------- palette & helpers
  // Every colour and canvas type size comes from the project tokens (design/palette.json ->
  // tokens.css). Alpha is applied to a token, never to a new hue.
  const css = getComputedStyle(document.documentElement);
  const tok = (prop) => { const value = css.getPropertyValue(prop).trim(); if (!value) console.error(`missing style token ${prop}`); return value; };
  const PAL = new Map();
  const col = (name) => { if (!PAL.has(name)) PAL.set(name, tok(`--c-${name}`)); return PAL.get(name); };
  const rgba = (name, a) => { const n = parseInt(col(name).slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  const INK = Object.fromEntries(['paper', 'paper-hi', 'ticket', 'pink', 'blue', 'yellow', 'dark', 'violet', 'green', 'coral'].map((name) => [name, col(name)]));
  const FONT_PRINT = tok('--font-print');
  const FONT_PRINT_CJK = tok('--font-print-cjk');
  const TYPE_QUEUED = parseFloat(css.getPropertyValue('--type-queued'));
  const TYPE_PAST_CHORD = parseFloat(css.getPropertyValue('--type-past-chord'));
  const TYPE_PAST_STAR = parseFloat(css.getPropertyValue('--type-past-star'));
  const TYPE_FLAG = parseFloat(css.getPropertyValue('--type-flag'));
  const TYPE_FLAG_REST = parseFloat(css.getPropertyValue('--type-flag-rest'));
  const TYPE_SYLLABLE = parseFloat(css.getPropertyValue('--type-syllable'));
  const TYPE_SYLLABLE_REST = parseFloat(css.getPropertyValue('--type-syllable-rest'));
  const TYPE_LETTER = parseFloat(css.getPropertyValue('--type-letter'));
  const TYPE_LETTER_REST = parseFloat(css.getPropertyValue('--type-letter-rest'));
  const TYPE_PAD_NOTES = parseFloat(css.getPropertyValue('--type-pad-notes'));
  const TYPE_PAD_NOTES_TALL = parseFloat(css.getPropertyValue('--type-pad-notes-tall'));
  const TYPE_STAMP = parseFloat(css.getPropertyValue('--type-stamp'));
  const FN_INK = { T: INK.blue, PD: INK.yellow, D: INK.pink };
  const FN_TEXT = { T: INK.paper, PD: INK.dark, D: INK.dark };
  const NAMES = { I: 'I', I6: 'I⁶', ii: 'ii', ii6: 'ii⁶', iii: 'iii', IV: 'IV', V: 'V', V6: 'V⁶', V7: 'V⁷', vi: 'vi', viio6: 'vii°⁶' };
  // Language switch shows the other language in its own script (endonym), as language pickers do.
  const ENDONYM = { en: 'EN', 'zh-CN': '中文' };
  const ORDER = { T: ['I', 'I6', 'iii', 'vi'], PD: ['ii', 'ii6', 'IV'], D: ['V', 'V6', 'V7', 'viio6'] };
  const LETTERS = { 0: 'C D E F G A B', 7: 'G A B C D E F♯', 5: 'F G A B♭ C D E', 2: 'D E F♯ G A B C♯' };
  const mod7 = (n) => ((n % 7) + 7) % 7;
  const S = () => K.S;
  const keyOf = (bar) => (bar ? S().songs[bar.song].key : 0);
  const letter = (deg, key) => LETTERS[key].split(' ')[mod7(deg)];
  const noteName = (p, key) => `${t(`note.${mod7(p)}`)}`;
  const chordLetters = (id, key) => R.tones(id).map((d) => letter(d, key));
  const lerp = (a, b, k) => a + (b - a) * k;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  // Presentation randomness is seeded per staged bar, so replays and paired captures match.
  let vseed = 1;
  const vrand = () => { vseed = (vseed + 0x6d2b79f5) >>> 0; let x = vseed; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  const ease = (k) => 1 - Math.pow(1 - clamp(k, 0, 1), 3);

  // ---------------------------------------------------------------- DOM
  const html = document.documentElement;
  html.lang = lang;
  html.dataset.gaTurn = 'bar';
  // One chord per bar: every pad press closes the bar (each pad carries a printed 1/1 tag).
  html.dataset.gaTurnBudget = '1';
  const canvas = document.getElementById('stage');
  const g = canvas.getContext('2d');
  const street = document.getElementById('street');
  const streetG = street.getContext('2d');
  const lampEl = document.getElementById('lamp');
  const padLayer = document.getElementById('pads');
  const bubbleEl = document.getElementById('bubble');
  const feedback = document.getElementById('feedback');
  const hypeEl = document.getElementById('hype');
  const tipsEl = document.getElementById('tips');
  let tipsBottom = -1, padsLaidOut = false;
  const songEl = document.getElementById('song');
  const muteBtn = document.getElementById('mute');
  const langBtn = document.getElementById('lang');
  const resultEl = document.getElementById('result');
  const cardEl = document.getElementById('card');
  const promptEl = document.getElementById('prompt');
  const confirmEl = document.getElementById('confirm');
  const audio = window.BandAudio.create();
  // Build the audio graph when a pointer first moves over the page, so the first tap only resumes
  // it. Never at load: pages driven only through the API (agents, tests) never create a context.
  addEventListener('pointermove', () => audio.prepare(), { once: true, passive: true });

  // ---------------------------------------------------------------- art
  const frames = await fetch('assets/art/frames.json').then((r) => r.json());
  const img = {};
  await Promise.all(Object.keys(frames).map((name) => new Promise((res) => {
    const im = new Image();
    im.onload = () => { img[name] = im; res(); };
    im.onerror = () => res();
    im.src = `assets/art/${name}.webp`;
  })));
  try { await document.fonts.load(`${TYPE_QUEUED}px ${FONT_PRINT}`); } catch (e) { /* font optional */ }
  // Halftone dot patterns per ink (cached tiles).
  const patterns = {};
  function halftone(color, size = 6, r = 1.6) {
    const k = `${color}${size}${r}`;
    if (patterns[k]) return patterns[k];
    const c = document.createElement('canvas'); c.width = c.height = size * 2;
    const x = c.getContext('2d'); x.fillStyle = color;
    for (const [px, py] of [[size / 2, size / 2], [size * 1.5, size * 1.5]]) { x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill(); }
    return (patterns[k] = g.createPattern(c, 'repeat'));
  }

  // ---------------------------------------------------------------- layout
  const L = {};
  function layout() {
    const dpr = Math.min(3, devicePixelRatio || 1);
    const W = innerWidth, H = innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    street.width = canvas.width; street.height = canvas.height; bgKey = '';
    // The speaker portrait in the bubble is drawn at device resolution too (44 CSS px).
    const face = bubbleEl.querySelector('canvas'), facePx = Math.round(44 * dpr);
    if (face.width !== facePx) { face.width = face.height = facePx; lastBubble = null; }
    canvas.style.width = `${W}px`; canvas.style.height = `${H}px`;
    street.style.width = `${W}px`; street.style.height = `${H}px`;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const portrait = W / H < 0.8;
    html.dataset.layout = portrait ? (H < 700 ? 'phone-short' : 'phone') : 'wide';
    Object.assign(L, { W, H, dpr, portrait });
    const bg = portrait ? img['bg-tall'] : img['bg-wide'];
    L.bg = bg;
    const bw = bg ? bg.width : 1664, bh = bg ? bg.height : 936;
    const stageY = portrait ? 0.805 : 0.655, stageL = portrait ? 0.19 : 0.235, stageR = portrait ? 0.8 : 0.745;
    // Pads tray.
    const pal = palette();
    if (portrait) {
      const rows = Math.max(...Object.values(ORDER).map((ids) => ids.filter((id) => pal.includes(id)).length), 1) + (Object.values(ORDER)[1].filter((id) => pal.includes(id)).length >= Math.max(...Object.values(ORDER).map((ids) => ids.filter((id) => pal.includes(id)).length)) ? 1 : 0);
      // Short phones (e.g. 320x568) get tighter pads so the band stays below the HUD stickers.
      const short = H < 700;
      L.padH = short ? 44 : 50; L.padGap = short ? 4 : 8;
      L.trayH = rows * (L.padH + L.padGap) + 14;
    } else {
      L.padH = clamp(H * 0.12, 70, 100); L.padGap = 10;
      L.trayH = L.padH + 26;
    }
    L.trayTop = H - L.trayH;
    L.ribbonTop = portrait ? 38 : 6;
    L.ribbonW = portrait ? W : W - clamp(W * 0.2, 200, 300);
    L.ribbonH = portrait ? (H < 620 ? 76 : clamp(H * 0.15, H < 700 ? 84 : 112, 140)) : clamp(H * 0.2, 120, 170);
    // Background placement: stage feet line just above the crowd row, which sits on the tray.
    let s, ox, oy;
    if (portrait) {
      s = Math.max(W / bw * 1.3, (H - L.trayH) / bh * 0.9);
      const target = L.trayTop - H * (H < 620 ? 0.05 : 0.085);
      ox = W / 2 - ((stageL + stageR) / 2) * bw * s;
      oy = Math.min(0, target - stageY * bh * s);
    } else {
      s = Math.max(W / bw, H / bh);
      const target = L.trayTop - H * 0.12;
      ox = clamp(W / 2 - ((stageL + stageR) / 2) * bw * s, W - bw * s, 0);
      oy = clamp(target - stageY * bh * s, H - bh * s, 0);
    }
    Object.assign(L, { s, ox, oy, bw, bh });
    const bx = (f) => ox + f * bw * s, by = (f) => oy + f * bh * s;
    L.stageY = by(stageY); L.stageL = bx(stageL); L.stageR = bx(stageR);
    L.case = portrait ? { x: bx(0.665), y: by(0.905) } : { x: bx(0.68), y: by(0.8) };
    L.lamp = portrait ? { x: bx(0.25), y: by(0.52) } : { x: bx(0.29), y: by(0.13) };
    const stageW = L.stageR - L.stageL;
    // Very short phones (320x568) shrink the band so the heads clear the HUD stickers.
    L.charH = portrait ? (H < 620 ? clamp(H * 0.17, 92, 110) : clamp(H * 0.22, H < 700 ? 110 : 130, 220)) : clamp(stageW * 0.4, 150, 330);
    const span = portrait ? [W * 0.13, W * 0.87] : [L.stageL + stageW * 0.08, L.stageR - stageW * 0.06];
    const xs = [0.02, 0.36, 0.66, 0.98].map((k) => lerp(span[0], span[1], k));
    L.band = {
      // On a phone the drummer is drawn a little larger: his head then sits near the sax player's,
      // so his wide speech bubble hangs above that face instead of across it.
      pip: { x: xs[0], y: L.stageY - L.charH * 0.04, h: L.charH * (portrait ? 0.88 : 0.74), z: 0 },
      lou: { x: xs[3], y: L.stageY - L.charH * 0.03, h: L.charH * 0.98, z: 0 },
      otis: { x: xs[1], y: L.stageY + L.charH * 0.02, h: L.charH * 1.02, z: 1 },
      mina: { x: xs[2], y: L.stageY + L.charH * 0.04, h: L.charH * 0.96, z: 1 },
    };
    L.fanH = portrait ? L.charH * 0.78 : L.charH * 0.8;
    L.fanY = L.trayTop + L.fanH * (portrait ? 0.42 : 0.5);
    L.fanX = portrait ? [0.07, 0.24, 0.42, 0.6, 0.78, 0.94].map((k) => k * W) : [0.06, 0.19, 0.33, 0.67, 0.81, 0.94].map((k) => k * W);
    placePads();
    placeHud();
  }

  // ---------------------------------------------------------------- pads
  const padState = new Map(); // id -> {x,y,w,h,press}
  let lastPadIds = '';
  // The section's chords; after the last bar the final section keeps the layout still.
  function palette() { const st = S(); return R.PALETTES[(st.bars[st.bar] || st.bars[st.bars.length - 1]).sec]; }
  function placePads() {
    const acts = K.api.legalActions();
    const pal = acts.filter((a) => a.id !== 'vamp').map((a) => a.chord);
    const rects = [];
    const { W, H } = L;
    if (L.portrait) {
      const colW = (W - 4 * 8) / 3;
      ['T', 'PD', 'D'].forEach((fn, c) => {
        const ids = ORDER[fn].filter((id) => pal.includes(id));
        ids.forEach((id, r) => rects.push({ id: `play-${id}`, chord: id, fn, x: 8 + c * (colW + 8), y: L.trayTop + 8 + r * (L.padH + L.padGap), w: colW, h: L.padH }));
        if (fn === 'PD') rects.push({ id: 'vamp', fn: 'hold', x: 8 + c * (colW + 8), y: L.trayTop + 8 + ids.length * (L.padH + L.padGap), w: colW, h: L.padH });
      });
      if (!acts.length) rects.length = 0;
    } else {
      const ids = ['T', 'PD', 'D'].flatMap((fn) => ORDER[fn].filter((id) => pal.includes(id)).map((id) => ({ id, fn })));
      const groups = 3;
      const n = ids.length + 1;
      const w = Math.min(124, (W - 40 - (n - 1) * L.padGap - groups * 18) / n);
      const total = n * w + (n - 1) * L.padGap + groups * 18;
      let x = (W - total) / 2;
      let lastFn = null;
      for (const { id, fn } of ids) {
        if (lastFn && fn !== lastFn) x += 18;
        rects.push({ id: `play-${id}`, chord: id, fn, x, y: H - L.padH - 14, w, h: L.padH });
        x += w + L.padGap; lastFn = fn;
      }
      x += 18;
      if (acts.length) rects.push({ id: 'vamp', fn: 'hold', x, y: H - L.padH - 14, w, h: L.padH });
    }
    const sig = rects.map((r) => `${r.id}@${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.w)}`).join('|') + lang;
    L.pads = rects;
    if (sig === lastPadIds) return;
    lastPadIds = sig;
    padLayer.replaceChildren();
    const keyList = '1234567890-='.split('');
    rects.forEach((r, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = "pad"; b.setAttribute("data-ga-world-object", "");
      b.dataset.gaAction = r.id;
      b.setAttribute('aria-keyshortcuts', r.id === 'vamp' ? 'Space' : keyList[i] || '');
      const label = r.id === 'vamp' ? t('pad.vampLabel') : t('pad.label', { chord: NAMES[r.chord], notes: chordLetters(r.chord, keyOf(curBar())).join(' '), fn: t(`fn.${r.fn}`) });
      b.setAttribute('aria-label', label);
      // What a press can do this bar: the crowd and tips ranges on the meters, and one chord per bar.
      b.setAttribute('aria-describedby', 'stake-hype stake-tips');
      const limit = document.createElement('span');
      limit.className = 'pad-limit'; limit.dataset.gaLimit = '1/1'; limit.textContent = '1/1';
      limit.title = t('pad.limit');
      b.append(limit);
      Object.assign(b.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
      // The printed numeral is live text laid over the canvas pad (the pad body, notes and
      // halftone stay in the canvas print).
      const mark = document.createElement('span');
      // The numeral size is a type token per layout (html[data-layout]); vamp has its own size.
      mark.className = `pad-mark fn-${r.fn}${r.id === 'vamp' ? ' vamp' : ''}`; mark.setAttribute('aria-hidden', 'true');
      mark.dataset.gaLabelFor = r.id;
      mark.textContent = r.id === 'vamp' ? t('pad.vamp') : NAMES[r.chord];
      const cy = r.id === 'vamp' ? 0.42 : L.portrait ? 0.5 : 0.36;
      const cx = r.id !== 'vamp' && L.portrait ? 0.27 : 0.5;
      Object.assign(mark.style, { left: `${r.x + r.w * cx}px`, top: `${r.y + r.h * cy}px` });
      padLayer.append(b, mark);
      // Pads of the first layout are simply there; chords that join later grow in.
      if (!padState.has(r.id)) padState.set(r.id, { press: 0, born: padsLaidOut ? performance.now() : -Infinity });
      padState.get(r.id).mark = mark;
    });
    padsLaidOut = true;
  }

  // ---------------------------------------------------------------- HUD (DOM meters over the ribbon)
  function placeHud() {
    const { W, portrait } = L;
    hypeEl.style.left = portrait ? '10px' : `${W * 0.018}px`;
    hypeEl.style.top = `${L.ribbonTop + L.ribbonH + 2}px`;
    tipsEl.style.right = portrait ? '10px' : `${W * 0.018}px`;
    tipsEl.style.top = `${L.ribbonTop + L.ribbonH + 2}px`;
    // Desktop: the empty start of the lead sheet; phone: the open sky under the meters.
    const spot = portrait
      ? { left: 16, top: L.ribbonTop + L.ribbonH + 66, width: W - 32 }
      : (() => {
        // Up to the left edge of the "now" ticket on the lead sheet (same geometry as drawRibbon).
        const rw = L.ribbonW, cw = clamp(rw * 0.2, 160, 250);
        const ticketLeft = rw - 2 * (cw * 0.72 + 14) - 16 - cw / 2 - 10 - cw / 2;
        return { left: 18, top: L.ribbonTop + 4, width: clamp(ticketLeft - 34, 300, 480) };
      })();
    // Shrink-wrap to the words so the paper plate carries no empty margin.
    // (CSS width: fit-content between a numeric left and right caps the plate at spot.width.)
    for (const el of [cardEl, confirmEl]) Object.assign(el.style, { left: `${spot.left}px`, right: `${W - spot.left - spot.width}px`, top: `${spot.top}px` });
    // Desktop: the tick sticker hangs from the right edge; its max width is in style.css.
    if (!portrait) Object.assign(confirmEl.style, { left: '', right: `${W * 0.018}px`, top: `${L.ribbonTop + L.ribbonH + 96}px` });
    Object.assign(feedback.style, { left: '', right: portrait ? '10px' : `${W * 0.018}px`, top: `${L.ribbonTop + L.ribbonH + 50}px` });
    tipsBottom = -1;
    placeUnderTips();
  }
  // Phone: the tips chip wraps to two lines as the count grows, so the feedback chip follows its
  // measured bottom and the confirm sticker sits one row lower again.
  function placeUnderTips() {
    if (!L.portrait) return;
    // Very short phones put the tick under the crowd meter, so it follows that plate too.
    const tb = tipsEl.offsetTop + tipsEl.offsetHeight, hb = hypeEl.offsetTop + hypeEl.offsetHeight;
    const bottom = L.H < 620 ? Math.max(tb, hb) : tb;
    if (`${tb},${hb}` === tipsBottom) return;
    tipsBottom = `${tb},${hb}`;
    // Very short phones: the tick goes under the crowd meter, clear of the bass player's face.
    if (L.H < 620) Object.assign(feedback.style, { right: '', left: '10px', top: `${hb + 6}px` });
    else Object.assign(feedback.style, { left: '', top: `${bottom + 6}px` });
    confirmEl.style.top = `${bottom + 36}px`;
  }
  const shown = { hype: 0, tips: 0 };
  // The stakes of the bar being chosen: the least and most each meter can move over every chord on
  // offer (played out on a copy of the state). The same range sits behind every pad, so it shows
  // what is at stake without telling which chord fits.
  const stakeTools = { rand: () => 0, int: (lo) => lo, pick: (arr) => arr[0], chance: () => false };
  const signed = (n) => (n < 0 ? `−${-n}` : `+${n}`);
  function renderStakes() {
    const st = S();
    const plays = st.over ? [] : K.api.legalActions().filter((a) => !a.idle);
    for (const key of ['hype', 'tips']) {
      const chip = document.getElementById(`stake-${key}`), claim = chip.querySelector('[data-ga-delta]');
      chip.hidden = !plays.length;
      if (!plays.length) continue;
      const deltas = plays.map((a) => { const c = structuredClone(st); R.apply(c, a, stakeTools); return c[key] - st[key]; });
      const lo = Math.min(...deltas), hi = Math.max(...deltas);
      claim.dataset.gaValue = lo === hi ? String(lo) : `${lo}..${hi}`;
      claim.textContent = lo === hi ? signed(lo) : `${signed(lo)}…${signed(hi)}`;
      chip.title = t('hud.stake', { range: claim.textContent });
      chip.querySelector('.stake-label').textContent = t('hud.stakeLabel');
    }
  }
  function renderHud() {
    renderStakes();
    const st = S();
    const hype = shown.hype;
    hypeEl.querySelector('[data-ga-meter-label]').textContent = t('hud.crowd');
    hypeEl.querySelector('.val').textContent = `${hype}/10`;
    // Danger when one more faulty bar can empty the crowd here; never while the warm-up floor holds.
    const pat = R.patience(st, (curBar() || st.bars[st.bars.length - 1]).sec);
    // A won set has no crowd left to lose: no warning on the victory screen.
    const level = st.over === 'won' ? 'ok' : pat.floor ? (st.hype <= 2 ? 'caution' : 'ok') : st.hype <= pat.cap ? 'danger' : st.hype <= pat.cap + 2 ? 'caution' : 'ok';
    hypeEl.dataset.gaLevel = level;
    const warn = hypeEl.querySelector('[data-ga-warning]');
    warn.hidden = level === 'ok';
    warn.textContent = level === 'ok' ? '' : `⚠ ${t('hud.warn')}`;
    hypeEl.querySelector('.dots').replaceChildren(...Array.from({ length: 10 }, (_, i) => { const d = document.createElement('i'); if (i < hype) d.className = 'on'; return d; }));
    tipsEl.querySelector('[data-ga-meter-label]').textContent = t('hud.tips');
    tipsEl.querySelector('.val').textContent = `${shown.tips}`;
    tipsEl.querySelector('.goal').textContent = t('hud.goal', { target: st.target });
    tipsEl.dataset.gaMax = String(Math.max(st.target * 3, 100));
    // The set is a deadline: the tips must reach the goal by the last bar. Danger when even perfect
    // play after this bar cannot close the gap (this bar decides it, or the goal is gone); caution
    // when the goal needs over 85% of everything the remaining bars can pay.
    const due = st.bars.length, need = st.target - st.tips;
    const reach = R.maxTipsLeft(st), reachAfter = R.maxTipsLeft(st, st.bar + 1);
    tipsEl.dataset.gaDue = String(due); tipsEl.dataset.gaTarget = String(st.target);
    tipsEl.querySelector('.due').textContent = t('hud.bar', { bar: Math.min(st.bar + 1, due), total: due });
    const tipsLevel = need > 0 && need > reachAfter ? 'danger' : need > 0 && need > 0.85 * reach ? 'caution' : 'ok';
    tipsEl.dataset.gaLevel = tipsLevel;
    const tipsWarn = tipsEl.querySelector('[data-ga-warning]');
    tipsWarn.hidden = tipsLevel === 'ok';
    tipsWarn.textContent = tipsLevel === 'ok' ? '' : `⚠ ${t('hud.tipsWarn')}`;
    placeUnderTips();
    const bar = curBar() || st.bars[st.bars.length - 1];
    // Wrap only between the " · " parts, never inside a song or section name.
    const songText = t('hud.song', { n: bar.song + 1, of: st.songs.length, name: st.songs.length > 1 ? t(`song.${bar.song}`) : t(`sec.${bar.sec}`) }) + ` · ${t(`sec.${bar.sec}`)}`;
    if (songEl.textContent !== songText) {
      songEl.replaceChildren(...songText.split(' · ').flatMap((part, i) => {
        const span = document.createElement('span'); span.className = 'part'; span.textContent = part;
        return i ? [document.createTextNode(' · '), span] : [span];
      }));
    }
    muteBtn.textContent = audio.muted ? '🔇' : '🔊';
    muteBtn.setAttribute('aria-label', audio.muted ? t('hud.unmute') : t('hud.mute'));
    langBtn.textContent = ENDONYM[lang === 'en' ? 'zh-CN' : 'en'];
    langBtn.setAttribute('aria-label', t('hud.langLabel'));
    document.title = t('title');
    canvas.setAttribute('aria-label', t('a11y.world'));
    renderGuide();
  }

  // ---------------------------------------------------------------- first-phrase guide
  // Title card and goal before the first chord; one prompt at the pad that fits the sung note
  // through the first phrase of the first song, then the player is on their own.
  function hintChord() {
    const st = S();
    let best = null;
    const dfs = (i, c, score, first) => {
      const b = st.bars[i];
      if (!b || i >= st.bar + R.LOOKAHEAD || (i > st.bar && b.first)) {
        if (first && (!best || score > best.score)) best = { score, id: first };
        return;
      }
      for (const id of R.PALETTES[b.sec]) {
        const res = R.judge({ prev: c.prev, prevSop: c.prevSop, prevBass: c.prevBass, sop: b.sop, role: b.encore ? 'end!' : b.role, encore: b.encore, extUsed: c.extUsed }, id);
        if (res.faults.length) continue;
        const bonus = (res.cadence === 'pac' ? 3 : res.cadence === 'half' ? 2 : 0) + (i === st.bar && id !== c.prev ? 0.5 : 0);
        dfs(i + 1, { prev: id, prevSop: b.sop, prevBass: res.bass, extUsed: c.extUsed }, score + 1 + bonus, first ?? id);
      }
    };
    dfs(st.bar, { prev: st.prev, prevSop: st.prevSop, prevBass: st.prevBass, extUsed: st.extUsed }, 0, null);
    return best && best.id;
  }
  function renderGuide() {
    const st = S();
    const bar = curBar();
    const opening = st.bar === 0 && !st.played.length && !st.over;
    cardEl.hidden = !opening;
    if (opening) {
      cardEl.querySelector('[data-ga-copy="title"]').textContent = t('title');
      cardEl.querySelector('[data-ga-copy="subtitle"]').textContent = t('subtitle');
      cardEl.querySelector('[data-ga-goal]').textContent = t('guide.goal', { target: st.target });
    }
    const guiding = !st.over && bar && bar.song === 0 && st.bar < 4;
    const first = st.played[0];
    const confirmed = guiding && first && first.bar === 0 && !first.vamp && /^I6?$/.test(first.chord) && !first.faults.length;
    confirmEl.hidden = !confirmed;
    if (confirmed) {
      confirmEl.dataset.gaConfirmed = 'play-I';
      confirmEl.textContent = t('guide.confirm');
    }
    const id = guiding ? (opening ? 'I' : hintChord()) : null;
    const pad = id && (L.pads || []).find((r) => r.id === `play-${id}`);
    promptEl.hidden = !pad;
    if (!pad) { delete promptEl.dataset.gaPrompt; delete promptEl.dataset.gaLabelFor; return; }
    const note = `${noteName(bar.sop, keyOf(bar))} (${letter(bar.sop, keyOf(bar))})`;
    promptEl.dataset.gaPrompt = pad.id;
    promptEl.dataset.gaLabelFor = pad.id;
    promptEl.textContent = opening ? t('guide.first', { note }) : t('guide.next', { note, chord: NAMES[id] });
    const w = promptEl.offsetWidth, h = promptEl.offsetHeight;
    const x = clamp(pad.x + pad.w / 2 - w / 2, 6, L.W - w - 6);
    promptEl.style.left = `${x}px`;
    promptEl.style.top = `${pad.y - h - 10}px`;
    promptEl.style.setProperty('--tail', `${pad.x + pad.w / 2 - x}px`);
  }

  // ---------------------------------------------------------------- cast & life witness
  const SPR = { mina: ['mina-play', 'mina-joy', 'mina-wince'], otis: ['otis-play', 'otis-joy', 'otis-glare'], pip: ['pip-play', 'pip-joy', 'pip-fumble'], lou: ['lou-play', 'lou-joy', 'lou-confused'] };
  const POSE_STATE = { idle: 'idle', play: 'work', joy: 'celebrate', bad: 'fail', press: 'work' };
  const cast = {};
  for (const id of ['pip', 'lou', 'otis', 'mina']) cast[id] = { id, role: id === 'mina' ? 'player' : 'npc', pose: 'idle', revision: 0, action: null, until: 0, kick: 0 };
  const fans = Array.from({ length: 6 }, (_, i) => ({ id: `fan${i}`, role: 'npc', pose: 'idle', revision: 0, action: null, until: 0, here: 0, want: 0, kick: 0, mirror: i < 3 }));
  function pose(actor, p, ms, action) {
    const a = actor;
    a.pose = p; a.revision += 1; a.action = action ?? a.action; a.until = ms ? performance.now() + ms : 0; a.kick = performance.now();
  }
  let witness = null;
  window.__GA_LIFE__ = () => witness;

  // ---------------------------------------------------------------- dialogue bubble
  const dialogue = { active: null, queue: [], serial: 0, remaining: 0 };
  function say(lines, { replace = false } = {}) {
    if (!lines.length || (dialogue.active && !replace)) return;
    const ex = ++dialogue.serial;
    const kind = lines.length === 1 ? 'bark' : 'exchange';
    const rows = lines.map((l) => ({ ...l, exchange: ex, kind }));
    // An exchange whose reply is still waiting is never cut: a bark is dropped, and another
    // exchange waits its turn behind the reply.
    if (dialogue.active?.kind === 'exchange' && dialogue.queue.length) {
      if (kind === 'exchange' && dialogue.queue.length + rows.length <= 3) dialogue.queue.push(...rows);
      return;
    }
    dialogue.queue = rows;
    nextLine();
  }
  function nextLine() {
    const l = dialogue.queue.shift();
    dialogue.active = l ? { ...l, id: ++dialogue.serial } : null;
    dialogue.remaining = l ? (l.duration ?? (FAST ? 900 : 2400)) : 0;
  }
  bubbleEl.querySelector('button').addEventListener('click', () => { dialogue.queue = []; dialogue.active = null; });
  let lastBubble = null;
  function drawBubble(heads) {
    const line = dialogue.active;
    const anchor = line && heads[line.speaker];
    // A very short phone has no room for both the title card and a bubble: the prompt sticker
    // carries the opening hint there until the card goes.
    if (!line || !anchor || !resultEl.hidden || (L.H < 620 && !cardEl.hidden)) { bubbleEl.hidden = true; return; }
    bubbleEl.hidden = false;
    if (line.id !== lastBubble) {
      lastBubble = line.id;
      bubbleEl.querySelector('[data-ga-life-line]').textContent = t(line.key, line.vars);
      Object.assign(bubbleEl.dataset, { gaLifeSpeech: line.id, speaker: line.speaker, recipient: line.to ?? '', kind: line.kind, exchange: line.exchange });
      paintPortrait(bubbleEl.querySelector('canvas'), line.speaker);
      bubbleEl.className = `bubble who-${line.speaker}`;
    }
    const half = bubbleEl.offsetWidth / 2 + 6;
    const x = clamp(anchor.x, half, L.W - half);
    bubbleEl.style.left = `${x}px`;
    // The bubble and its tail hang clear above the speaker's head.
    bubbleEl.style.top = `${anchor.y - 16}px`;
    bubbleEl.style.setProperty('--tail', `${anchor.x - x}px`);
    // Any phone where the placed bubble would still land on the title card (e.g. 360x640): the
    // prompt sticker carries the hint there too, until the card goes (measured before paint).
    if (!cardEl.hidden) {
      const a = bubbleEl.getBoundingClientRect(), b = cardEl.getBoundingClientRect();
      if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) bubbleEl.hidden = true;
    }
  }
  function paintPortrait(c, who) {
    const x = c.getContext('2d');
    x.clearRect(0, 0, c.width, c.height);
    x.fillStyle = who === 'mina' ? INK.yellow : who === 'otis' ? INK.pink : who === 'pip' ? INK.blue : INK.coral;
    x.beginPath(); x.arc(c.width / 2, c.height / 2, c.width / 2, 0, Math.PI * 2); x.fill();
    const im = img[SPR[who][0]];
    if (!im) return;
    x.save(); x.beginPath(); x.arc(c.width / 2, c.height / 2, c.width / 2 - 2, 0, Math.PI * 2); x.clip();
    const fx = { mina: [0.25, 0.0, 0.5], otis: [0.12, 0.0, 0.5], pip: [0.15, 0.04, 0.45], lou: [0.12, 0.08, 0.45] }[who];
    const sw = im.width * fx[2];
    x.drawImage(im, im.width * fx[0], im.height * fx[1], sw, sw, 0, 0, c.width, c.height);
    x.restore();
  }

  // ---------------------------------------------------------------- effects
  const fx = { parts: [], shake: 0, punch: 0, burst: 0, burstInk: INK.pink, splat: 0, stamp: null, freezeUntil: 0, night: 0, flash: 0 };
  function particles(kind, x, y, n) {
    if (still()) return;
    for (let i = 0; i < n; i++) {
      const a = vrand() * Math.PI * 2, v = 2 + vrand() * 6;
      fx.parts.push({ kind, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (kind === 'coin' ? 7 : 3), life: 1, col: [INK.pink, INK.yellow, INK.blue, INK.paper][i % 4], r: 3 + vrand() * 5, rot: vrand() * 6 });
    }
  }
  function coinArc(n, from) {
    if (still()) return;
    for (let i = 0; i < Math.min(n, 10); i++) fx.parts.push({ kind: 'arc', t0: performance.now() + i * 70, x0: from.x + (vrand() - 0.5) * 40, y0: from.y, x1: L.case.x + (vrand() - 0.5) * 50, y1: L.case.y, life: 1 });
  }
  function stamp(text, ink) { fx.stamp = { text, ink, t0: performance.now() }; }

  // ---------------------------------------------------------------- reacting to outcomes
  let presented = 0; // number of played bars already staged
  const groove = { t0: 0, beatMs: 750, running: false };
  function present(entry, events, { sound = true, when } = {}) {
    const st = S();
    const bar = st.bars[entry.bar] || st.bars[st.bars.length - 1];
    const key = keyOf(bar);
    const song = st.songs[bar.song];
    const tempo = song.tempo;
    groove.beatMs = 60000 / tempo;
    if (sound && audio.ready()) {
      const at = when ?? audio.now() + 0.03;
      const res = entry;
      audio.playBar(at, { chordPcs: R.tones(entry.chord).map((d) => window.BandAudio.MAJ[d]), bassStep: res.bass, sopStep: entry.sop, key, tempo, cadence: entry.cadence, vamp: entry.vamp, first: false });
    }
    vseed = (entry.bar * 9973 + presented * 131 + 7) >>> 0;
    if (dialogue.active?.key === 'coach.first') { dialogue.active = null; dialogue.queue = []; }
    if (still()) { fx.splat = 0; fx.stamp = null; }
    const ev = events.find((e) => e.kind === 'groove' || e.kind === 'clash' || e.kind === 'vamp');
    const act = entry.vamp ? 'vamp' : `play-${entry.chord}`;
    shown.hype = st.hype; shown.tips = st.tips;
    const minaHead = headOf('mina');
    if (ev && ev.kind === 'clash') {
      const f = ev.faults;
      pose(cast.mina, 'bad', 1300, act);
      pose(cast.otis, 'bad', 1300, act);
      if (f.includes('K5')) pose(cast.lou, 'bad', 1500, act);
      if (f.includes('K3') || f.includes('K4') || f.includes('K7')) pose(cast.pip, 'bad', 1500, act);
      fx.shake = reduce.matches ? 0 : 14; fx.splat = 1; fx.freezeUntil = performance.now() + 110;
      for (const fan of fans) if (fan.here > 0.5) pose(fan, 'bad', 1600, act);
      stamp(f.includes('K1') ? '✕' : '?!', INK.pink);
      if (audio.ready()) { audio.sour(when); audio.boo(when); }
      const prevChord = st.played[st.played.length - 2]?.chord ?? 'I';
      const k = f.includes('K1') ? 'fault.K1' : f.includes('K5') ? 'fault.K5' : f.includes('K7') ? (bar.encore ? 'fault.K7encore' : 'fault.K7') : f.includes('K3') ? 'fault.K3' : f.includes('K4') ? 'fault.K4' : f.includes('K6') ? 'fault.K6' : (bar.role === 'open' ? 'fault.K2open' : 'fault.K2');
      const speaker = f.includes('K5') ? 'lou' : f.includes('K3') || f.includes('K4') || f.includes('K7') ? 'pip' : 'otis';
      const interval = (() => { const p = (entry.sop - entry.bass) % 7; return ((p % 7) + 7) % 7 === 0 ? 'octave' : 'fifth'; })();
      say([{ speaker, to: 'mina', key: k, vars: { note: `${noteName(entry.sop, key)} (${letter(entry.sop, key)})`, chord: NAMES[entry.chord], prev: NAMES[prevChord], interval: t(`interval.${interval}`) } }], { replace: true });
      feedback.textContent = '✕';
    } else if (ev && ev.kind === 'vamp') {
      pose(cast.mina, 'bad', 700, act);
      pose(cast.otis, 'bad', 900, act);
      say([{ speaker: 'otis', to: 'mina', key: 'good.vamp' }], { replace: true });
      feedback.textContent = '…';
    } else if (ev) {
      pose(cast.mina, 'joy', 520, act);
      pose(cast.lou, 'joy', 420, act);
      coinArc(ev.tips, minaHead || { x: L.W / 2, y: L.H / 2 });
      if (audio.ready() && ev.tips) setTimeout(() => audio.coins(ev.tips), 260);
      feedback.textContent = '✓';
      for (const fan of fans) if (fan.here > 0.5 && vrand() < 0.5) pose(fan, 'joy', 700, act);
    }
    const cad = events.find((e) => ['pac', 'half', 'deceptive'].includes(e.kind));
    if (cad) {
      if (cad.kind === 'pac') {
        for (const a of Object.values(cast)) pose(a, 'joy', 1800, act);
        for (const fan of fans) pose(fan, 'joy', 2200, act);
        fx.burst = 1; fx.burstInk = INK.pink; fx.punch = 1; fx.freezeUntil = performance.now() + 120; fx.flash = 1;
        particles('confetti', L.band.mina.x, L.stageY - L.charH * 0.6, 60);
        stamp('★', INK.yellow);
        if (audio.ready()) audio.cheer(1.2, when);
        say([{ speaker: 'otis', to: 'pip', key: 'ex.pac.a', duration: 1500 }, { speaker: 'pip', to: 'otis', key: 'ex.pac.b', duration: 1500 }], { replace: true });
      } else if (cad.kind === 'half') {
        pose(cast.otis, 'joy', 1200, act);
        fx.burst = 0.6; fx.burstInk = INK.yellow;
        stamp('?', INK.yellow);
        say([{ speaker: 'otis', to: 'mina', key: 'good.half' }], { replace: true });
        if (audio.ready()) audio.cheer(0.4, when);
      } else {
        pose(cast.lou, 'joy', 1500, act); pose(cast.otis, 'joy', 1500, act);
        fx.burst = 0.8; fx.burstInk = INK.blue;
        stamp('↺', INK.blue);
        for (const fan of fans) pose(fan, 'joy', 1800, act);
        say([{ speaker: 'otis', to: 'mina', key: cad.encore ? 'good.encore' : 'good.deceptive' }], { replace: true });
        if (audio.ready()) audio.cheer(cad.encore ? 1 : 0.5, when);
      }
    } else if (ev && ev.kind === 'groove' && !dialogue.active && vrand() < 0.25) {
      say([{ speaker: ['otis', 'lou', 'pip'][Math.floor(vrand() * 3)], to: 'mina', key: `good.groove.${Math.floor(vrand() * 3)}`, duration: 1100 }]);
    }
    if (events.some((e) => e.kind === 'unlock')) {
      const sec = events.find((e) => e.kind === 'unlock').sec;
      const fresh = R.PALETTES[sec].filter((id) => !R.PALETTES[bar.sec].includes(id)).map((id) => NAMES[id]).join(' ');
      const lines = fresh ? [{ speaker: 'otis', to: 'lou', key: 'ex.unlock.a', vars: { chords: fresh }, duration: 2000 }, { speaker: 'lou', to: 'otis', key: 'ex.unlock.b', duration: 1500 }] : [];
      // The crowd's patience changes with the section: say what one faulty bar now costs.
      if (!S().mercy) lines.push({ speaker: 'pip', to: 'otis', key: `ex.patience.${sec}`, vars: { cap: R.patience(S(), sec).cap }, duration: 2200 });
      if (lines.length) say(lines, { replace: true });
      for (const p of padState.values()) p.born = performance.now();
    }
    if (events.some((e) => e.kind === 'newSong')) {
      say([{ speaker: 'otis', to: 'lou', key: 'ex.song.a', duration: 1700 }, { speaker: 'lou', to: 'otis', key: 'ex.song.b', duration: 1500 }], { replace: true });
    }
    if (events.some((e) => e.kind === 'won')) {
      for (const a of Object.values(cast)) pose(a, 'joy', 0, act);
      for (const fan of fans) pose(fan, 'joy', 0, act);
      fx.burst = 1; particles('confetti', L.W / 2, L.H * 0.3, 120);
      if (audio.ready()) { audio.sting('won'); audio.cheer(2); }
    }
    if (events.some((e) => e.kind === 'lost')) {
      for (const a of Object.values(cast)) pose(a, 'bad', 0, act);
      for (const fan of fans) pose(fan, 'bad', 0, act);
      if (audio.ready()) audio.sting('lost');
    }
    presented += 1;
    renderHud();
  }
  function headOf(id) { return heads[id]; }

  // ---------------------------------------------------------------- song clock (live play only)
  let queued = null, queuedHype = null, queuedTips = null;
  const clock = { running: false, waiting: true, next: 0, lock: false };
  let ownStep = false;
  function curBar() { return S().bars[S().bar]; }
  function barMs(bar) { return (4 * 60000) / S().songs[(bar || curBar() || S().bars[S().bars.length - 1]).song].tempo; }
  function commit(id) {
    if (K.api.status() !== 'playing') return;
    if (!K.api.legalActions().some((a) => a.id === id)) return;
    audio.unlock();
    if (!live()) { K.api.step(id); return; }
    if (clock.lock) return;
    const bar = curBar();
    ownStep = true;
    const before = { hype: S().hype, tips: S().tips };
    K.api.step(id);
    ownStep = false;
    const entry = S().played[S().played.length - 1];
    const events = S().events.slice();
    const nowMs = performance.now();
    if (clock.waiting) {
      // First chord of a song: the band comes in now.
      clock.waiting = false; clock.running = true;
      queued = null;
      const lead = still() ? 0 : 120;
      if (lead) setTimeout(() => present(entry, events), lead);
      else present(entry, events);
      clock.next = nowMs + lead + barMs(bar);
      if (audio.ready()) { /* immediate */ }
      afterBar();
    } else {
      queued = { entry, events, bar };
      queuedHype = before.hype; queuedTips = before.tips;
      clock.lock = true;
    }
  }
  function afterBar() {
    const nb = curBar();
    if (K.api.status() !== 'playing') { clock.running = false; return; }
    if (nb && nb.first && S().played.length) { clock.running = false; clock.waiting = true; }
  }
  function tickClock(nowMs) {
    if (!live() || !clock.running || document.hidden) return;
    if (nowMs < clock.next - 60) return;
    const at = audio.ready() ? audio.now() + Math.max(0, (clock.next - nowMs) / 1000) : undefined;
    const due = clock.next;
    let item = queued;
    if (!item) {
      ownStep = true; K.api.step('vamp'); ownStep = false;
      item = { entry: S().played[S().played.length - 1], events: S().events.slice() };
    }
    queued = null; queuedHype = null; queuedTips = null;
    clock.lock = false;
    clock.next = due + barMs(item.entry && S().bars[item.entry.bar]);
    const delay = Math.max(0, due - nowMs);
    setTimeout(() => present(item.entry, item.events, { when: at }), delay);
    afterBar();
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && clock.running) clock.next = Math.max(clock.next, performance.now() + 400); });

  // Steps that did not come from the song clock (agents, tests, fast mode) are staged at once.
  K.on((ev, act) => {
    if (ev !== 'step') {
      presented = 0; queued = null; clock.running = false; clock.waiting = true; clock.lock = false;
      dialogue.queue = []; dialogue.active = null;
      fx.parts = []; fx.burst = 0; fx.stamp = null;
      shown.hype = S().hype; shown.tips = S().tips;
      for (const a of [...Object.values(cast), ...fans]) { a.pose = 'idle'; a.revision += 1; a.until = 0; }
      resultEl.hidden = true; delete html.dataset.ended; feedback.textContent = '';
      lastPadIds = ''; placePads(); renderHud();
      if (ev === 'reset' && S().bar === 0) say([{ speaker: 'otis', to: 'mina', key: 'coach.first', vars: { note: `${noteName(S().bars[0].sop, keyOf(S().bars[0]))} (${letter(S().bars[0].sop, keyOf(S().bars[0]))})` }, duration: Infinity }], { replace: true });
      return;
    }
    // Immediate acknowledgement on the player's character for every accepted action.
    pose(cast.mina, 'press', 260, act.id);
    const p = padState.get(act.id); if (p) p.press = performance.now();
    if (audio.ready()) { audio.tick(); if (act.chord) audio.preview(R.tones(act.chord).map((d) => window.BandAudio.MAJ[d]), keyOf(S().bars[S().played[S().played.length - 1].bar])); }
    feedback.textContent = act.id === 'vamp' ? '…' : NAMES[act.chord];
    placePads();
    renderStakes();
    renderGuide();
    if (!ownStep) present(S().played[S().played.length - 1], S().events.slice());
    if (S().over) {
      if (live() && ownStep) setTimeout(showResult, Math.max(0, clock.next - performance.now()) + 600);
      else showResult();
    }
    if (!ownStep) { queued = null; clock.running = false; clock.waiting = true; clock.lock = false; }
  });

  function showResult() {
    const st = S();
    if (!st.over) return;
    resultEl.hidden = false;
    // The end card is the last word: no speech bubble left over or tucked under it.
    dialogue.queue = []; dialogue.active = null;
    // On a phone the card takes the emptied lead sheet's place (CSS; a very short phone uses the
    // emptied pad tray instead); the HUD plates step aside since the card repeats the tips and cause.
    html.dataset.ended = st.over;
    resultEl.dataset.outcome = st.over;
    resultEl.querySelector('h2').textContent = t(st.over === 'won' ? 'result.won' : 'result.lost');
    resultEl.querySelector('.stats').textContent = t('result.stats', { tips: st.tips, pac: st.counts.pac, best: st.best });
    const cause = resultEl.querySelector('[data-ga-cause]');
    cause.hidden = st.over === 'won';
    cause.dataset.gaCause = st.over === 'won' ? '' : st.hype <= 0 ? 'hype' : 'tips';
    cause.textContent = st.over === 'won' ? '' : st.hype <= 0 ? `${t('hud.crowd')}: ${t('cause.hype')}` : `${t('hud.tips')}: ${t('cause.tips', { tips: st.tips, target: st.target })}`;
    resultEl.querySelector('button').textContent = t('result.replay');
    shown.hype = st.hype; shown.tips = st.tips; renderHud();
  }
  resultEl.querySelector('button').addEventListener('click', () => { audio.unlock(); K.api.reset((S().seed % 100000) + 1); });

  // ---------------------------------------------------------------- input
  padLayer.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ga-action]');
    if (b) commit(b.dataset.gaAction);
  });
  window.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
    // A focused pad keeps the shortcuts (clicking a pad leaves focus on it); other buttons get the key.
    if ((e.key === ' ' || e.key === 'Enter') && document.activeElement?.closest('button') && !padLayer.contains(document.activeElement)) return;
    const k = e.code === 'Space' ? 'Space' : e.key;
    const b = [...padLayer.querySelectorAll('[data-ga-action]')].find((x) => x.getAttribute('aria-keyshortcuts') === k);
    if (!b) return;
    e.preventDefault();
    commit(b.dataset.gaAction);
  });
  muteBtn.addEventListener('click', () => { audio.unlock(); audio.setMuted(!audio.muted); renderHud(); });
  langBtn.addEventListener('click', async () => {
    const next = lang === 'en' ? 'zh-CN' : 'en';
    await loadTable(next);
    lang = next;
    html.lang = lang;
    const u = new URL(location.href); u.searchParams.set('lang', lang); history.replaceState(null, '', u);
    lastPadIds = ''; lastBubble = null; placePads(); renderHud();
    if (!resultEl.hidden) showResult();
  });

  // ---------------------------------------------------------------- drawing
  const heads = {};
  function drawSprite(name, x, y, h, { flip = false, sx = 1, sy = 1, rot = 0, alpha = 1 } = {}) {
    const im = img[name];
    if (!im) return null;
    const w = (h * im.width) / im.height;
    g.save(); g.globalAlpha = alpha; g.translate(x, y); g.rotate(rot); g.scale(flip ? -sx : sx, sy);
    g.drawImage(im, -w / 2, -h, w, h);
    g.restore();
    return { w, h };
  }
  function shadow(x, y, w) {
    g.save(); g.fillStyle = halftone(rgba('dark', 0.55), 5, 1.5); g.beginPath(); g.ellipse(x, y, w, w * 0.18, 0, 0, Math.PI * 2); g.fill(); g.restore();
  }
  function beatPhase(now) {
    if (still()) return 0.6;
    if (clock.running) { const ms = barMs(); const into = ms - (clock.next - now); return (into / (ms / 4)) % 1; }
    // Free-running groove keyed to the page clock alone, so two pages at the same time agree.
    return ((now - groove.t0) / groove.beatMs) % 1;
  }
  // Staging witness: where each band member is painted, in page pixels. The root is the stage spot
  // the feet are anchored to; while a cheer lifts the feet off the boards there is no contact.
  const painted = {};
  window.__GA_ART_STAGE__ = () => {
    const box = canvas.getBoundingClientRect(), subjects = [];
    for (const id of ['pip', 'lou', 'otis', 'mina']) {
      const p = painted[id], head = heads[id];
      if (!p || !head) continue;
      const ground = { x: box.x + p.x, y: box.y + p.ground };
      subjects.push({ id, kind: 'actor', layer: canvas, height: p.h, root: ground,
        bounds: { x: box.x + p.x - p.w / 2, y: box.y + p.foot - p.h, width: p.w, height: p.h },
        face: { x: box.x + head.x - head.h * 0.14, y: box.y + head.y, width: head.h * 0.28, height: head.h * 0.25 },
        contact: p.lift > 0.5 ? null : { point: { x: ground.x, y: box.y + p.foot }, surface: ground } });
    }
    return { scene: 'corner', subjects };
  };
  function drawBand(now) {
    const ph = beatPhase(now);
    const playing = presented > 0;
    // The band grooves while a set is on; at the final card it holds its last pose.
    const groove = playing && !S().over;
    const order = ['pip', 'lou', 'otis', 'mina'];
    // One player grooves at a time (the spotlight passes every two seconds); the rest hold still
    // until their own bar kicks them, so a big phone band does not shimmer edge to edge.
    const lead = order[Math.floor(now / 2000) % order.length];
    for (const id of order) {
      const bounce = groove && id === lead && !reduce.matches ? Math.pow(1 - ph, 3) : 0;
      const a = cast[id], spot = L.band[id];
      if (a.until && now > a.until && !still()) { a.pose = playing ? 'play' : 'idle'; a.until = 0; a.revision += 1; }
      const set = SPR[id];
      const name = a.pose === 'joy' ? set[1] : a.pose === 'bad' ? set[2] : set[0];
      const kick = still() ? 0 : clamp(1 - (now - a.kick) / 220, 0, 1);
      const sq = 1 + 0.035 * bounce + 0.06 * kick;
      const sway = still() || !groove || id !== lead ? 0 : Math.sin(now / 380 + spot.x) * 0.012;
      shadow(spot.x, spot.y - 2, L.charH * 0.28);
      const lift = a.pose === 'joy' ? 10 * kick : 0;
      const dims = drawSprite(name, spot.x, spot.y - lift, spot.h, { sx: 1 / Math.sqrt(sq), sy: sq, rot: sway });
      if (dims) {
        heads[id] = { x: spot.x, y: spot.y - lift - spot.h * sq + spot.h * 0.02, h: spot.h };
        painted[id] = { x: spot.x, foot: spot.y - lift, ground: spot.y, w: dims.w / Math.sqrt(sq), h: spot.h * sq, lift };
      }
    }
  }
  function drawFans(now) {
    const st = S();
    const hype = shown.hype;
    const want = st.over === 'lost' ? 0 : clamp(Math.round(hype * 0.6) + (presented ? 1 : 2), 1, 6);
    const order = [2, 3, 1, 4, 0, 5];
    fans.forEach((f, i) => { f.want = order.indexOf(i) < want ? 1 : 0; f.here = lerp(f.here, f.want, FAST || still() || !presented ? 1 : 0.04); });
    const mood = hype >= 6 ? 'joy' : hype <= 3 ? 'bad' : 'idle';
    fans.forEach((f, i) => {
      if (f.here < 0.02) return;
      if (f.until && now > f.until && !still()) { f.pose = mood === 'idle' ? 'idle' : mood; f.until = 0; f.revision += 1; }
      if (!f.until && f.pose !== mood && presented) { f.pose = mood; f.revision += 1; }
      const off = (1 - f.here) * (i < 3 ? -L.W * 0.3 : L.W * 0.3);
      const x = L.fanX[i] + off;
      const cheer = f.pose === 'joy';
      // Fans jump only while reacting to a bar; otherwise one fan at a time sways, so the crowd
      // reads as alive without the whole sidewalk shimmering.
      // The jump is a short burst right after the bar lands; the cheering pose itself stays.
      const reacting = f.until && now < f.until && now - f.kick < 600;
      const turn = (now / 1400) % 6;
      const bob = still() ? 0 : reacting && cheer ? Math.abs(Math.sin(now / 160 + i)) * 10
        : Math.floor(turn) === order.indexOf(i) ? Math.sin(Math.PI * (turn % 1)) * 4 : 0;
      const name = `fan${i}-${f.pose === 'bad' || (!cheer && hype <= 4) ? 'bored' : 'cheer'}`;
      drawSprite(name, x, L.fanY - bob, L.fanH, { flip: i >= 3, alpha: clamp(f.here * 1.4, 0, 1) });
      heads[f.id] = { x, y: L.fanY - bob - L.fanH, h: L.fanH, visible: f.here > 0.5 };
    });
  }
  // Layers. #street holds the scaled street picture and the lamp's resting glow, painted once per
  // layout. #lamp holds the same street around the lamp with the glow at its beat peak, painted
  // once; its opacity --level (0..1) is the beat's breath. The screen glow is linear in its alpha,
  // so fading the peak copy over the resting one gives exactly the breathing glow, with plain
  // alpha blending. #stage is cleared every frame and paints only what moves. Frames that shake the whole picture (hits) or multiply over it (the night after a lost
  // gig) repaint the street and glow into #stage, exactly as the single canvas did.
  const GLOW_REST = 0.18, GLOW_BEAT = 0.04;
  let bgCache = null, bgKey = '', lampLevel = '';
  function glowAt(c, alpha) {
    const rr = L.charH * 2.2;
    const glow = c.createRadialGradient(L.lamp.x, L.lamp.y, 10, L.lamp.x, L.lamp.y, rr);
    glow.addColorStop(0, rgba('yellow', alpha)); glow.addColorStop(1, rgba('yellow', 0));
    c.fillStyle = glow; c.fillRect(L.lamp.x - rr, L.lamp.y - rr, rr * 2, rr * 2);
  }
  function bakeBackground() {
    const { W, H, dpr } = L;
    const key = `${W}x${H}@${dpr}:${L.bg ? L.bg.width : 0}:${L.ox},${L.oy},${L.s}:${L.lamp.x},${L.lamp.y},${L.charH}`;
    if (bgCache && key === bgKey) return;
    bgKey = key;
    bgCache = bgCache || document.createElement('canvas');
    bgCache.width = Math.round(W * dpr); bgCache.height = Math.round(H * dpr);
    const c = bgCache.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = INK.paper; c.fillRect(0, 0, W, H);
    if (L.bg) {
      c.drawImage(L.bg, L.ox, L.oy, L.bw * L.s, L.bh * L.s);
      const bottom = L.oy + L.bh * L.s;
      if (bottom < H) {
        // Extend the sidewalk below the picture: printed paving with halftone.
        c.drawImage(L.bg, 0, L.bh * 0.955, L.bw, L.bh * 0.045, L.ox, bottom - 1, L.bw * L.s, H - bottom + 2);
        c.fillStyle = halftone(rgba('violet', 0.35), 7, 2); c.fillRect(0, bottom, W, H - bottom);
      }
    }
    // The street layer: picture plus the resting lamp glow.
    streetG.setTransform(1, 0, 0, 1, 0, 0); streetG.clearRect(0, 0, street.width, street.height);
    streetG.drawImage(bgCache, 0, 0);
    streetG.setTransform(dpr, 0, 0, dpr, 0, 0);
    streetG.save(); streetG.globalCompositeOperation = 'screen'; glowAt(streetG, GLOW_REST); streetG.restore();
    // The breath layer: the glow square clipped to the screen, in device pixels aligned with the
    // street: the picture plus the glow at its peak.
    const rr = L.charH * 2.2;
    const X0 = clamp(Math.floor((L.lamp.x - rr) * dpr), 0, street.width), Y0 = clamp(Math.floor((L.lamp.y - rr) * dpr), 0, street.height);
    const X1 = clamp(Math.ceil((L.lamp.x + rr) * dpr), 0, street.width), Y1 = clamp(Math.ceil((L.lamp.y + rr) * dpr), 0, street.height);
    const lw = Math.max(1, X1 - X0), lh = Math.max(1, Y1 - Y0);
    Object.assign(lampEl.style, { left: `${X0 / dpr}px`, top: `${Y0 / dpr}px`, width: `${lw / dpr}px`, height: `${lh / dpr}px` });
    lampEl.width = lw; lampEl.height = lh;
    L.lampBox = { x: X0 / dpr, y: Y0 / dpr, w: lw / dpr, h: lh / dpr };
    const lg = lampEl.getContext('2d');
    lg.setTransform(1, 0, 0, 1, 0, 0); lg.clearRect(0, 0, lw, lh);
    lg.drawImage(bgCache, X0, Y0, lw, lh, 0, 0, lw, lh);
    lg.setTransform(dpr, 0, 0, dpr, -X0, -Y0);
    lg.save(); lg.globalCompositeOperation = 'screen'; glowAt(lg, GLOW_REST + GLOW_BEAT); lg.restore();
  }
  function drawBackground(now, opaque) {
    const { W, H } = L;
    bakeBackground();
    // Lamp glow breathes with the beat; the street darkens when the crowd is gone.
    const breath = presented ? GLOW_BEAT * Math.pow(1 - beatPhase(now), 2) : 0;
    const level = (breath / GLOW_BEAT).toFixed(3);
    if (level !== lampLevel) { lampEl.style.setProperty('--level', level); lampLevel = level; }
    if (opaque) {
      g.drawImage(bgCache, 0, 0, W, H);
      g.save(); g.globalCompositeOperation = 'screen'; glowAt(g, GLOW_REST + breath); g.restore();
      return;
    }
    if (fx.splat > 0.02) {
      // The clash splat multiplies onto the street (drawSplat), so it gets a 1:1 copy of the street
      // (and the breath, as the page shows it) under it to print on.
      const d = L.dpr, R = L.charH * 0.39 + 8, x = L.band.mina.x, y = L.stageY - L.charH * 0.75;
      const sx = clamp(Math.floor((x - R) * d), 0, street.width), sy = clamp(Math.floor((y - R) * d), 0, street.height);
      const sw = clamp(Math.ceil((x + R) * d), 0, street.width) - sx, sh = clamp(Math.ceil((y + R) * d), 0, street.height) - sy;
      if (sw > 0 && sh > 0) {
        g.drawImage(street, sx, sy, sw, sh, sx / d, sy / d, sw / d, sh / d);
        if (breath > 0) {
          const b = L.lampBox;
          g.save(); g.beginPath(); g.rect(sx / d, sy / d, sw / d, sh / d); g.clip();
          g.globalAlpha = breath / GLOW_BEAT; g.drawImage(lampEl, b.x, b.y, b.w, b.h); g.restore();
        }
      }
    }
  }
  function drawBurst(now) {
    if (still()) fx.burst = 0;
    if (fx.burst <= 0.03) { fx.burst = 0; fx.burstAt = 0; return; }
    const cx = (L.stageL + L.stageR) / 2, cy = L.stageY - L.charH * 0.55;
    // A still sunburst behind the band that fades: no spinning rays repainting half the screen.
    g.save(); g.globalAlpha = clamp(fx.burst, 0, 1) * 0.9; g.translate(cx, cy);
    const R1 = L.charH * 1.05;
    for (let i = 0; i < 18; i++) {
      g.rotate((Math.PI * 2) / 18);
      g.fillStyle = i % 2 ? fx.burstInk : INK.yellow;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(R1 * 1.2, -R1 * 0.12); g.lineTo(R1 * 1.2, R1 * 0.12); g.closePath(); g.fill();
    }
    g.fillStyle = halftone(rgba('paper', 0.8), 8, 2.6); g.beginPath(); g.arc(0, 0, R1 * 0.9, 0, Math.PI * 2); g.fill();
    g.restore();
    // Fade on the clock (gone ~0.5 s after the hit); a won set keeps its 0.5 glow still.
    const held = S().over === 'won' ? 0.5 : 0;
    fx.burst = Math.max(held, fx.burst * Math.pow(0.86, Math.min(100, now - (fx.burstAt || now)) / 16.7));
    fx.burstAt = now;
  }
  function drawParticles(now) {
    fx.parts = fx.parts.filter((p) => p.life > 0);
    for (const p of fx.parts) {
      if (p.kind === 'arc') {
        const k = (now - p.t0) / 600;
        if (k < 0) continue;
        if (k >= 1) { p.life = 0; continue; }
        const x = lerp(p.x0, p.x1, k), y = lerp(p.y0, p.y1, k) - Math.sin(k * Math.PI) * L.charH * 0.6;
        g.fillStyle = INK.yellow; g.strokeStyle = INK.dark; g.lineWidth = 2;
        g.beginPath(); g.ellipse(x, y, 8, 8 * Math.abs(Math.cos(k * 12)) + 1.5, 0, 0, Math.PI * 2); g.fill(); g.stroke();
        continue;
      }
      // Life runs on the clock (about 0.65 s), so a slow frame rate never stretches the pop.
      p.t0 ??= now;
      p.x += p.vx; p.y += p.vy; p.vy += 0.25; p.vx *= 0.99; p.life = 1 - (now - p.t0) / 650; p.rot += 0.1;
      g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.globalAlpha = clamp(p.life * 1.5, 0, 1);
      g.fillStyle = p.col; g.fillRect(-p.r, -p.r * 0.5, p.r * 2, p.r);
      g.restore();
    }
  }
  function drawSplat() {
    if (fx.splat <= 0.02) return;
    const x = L.band.mina.x, y = L.stageY - L.charH * 0.75;
    g.save(); g.globalAlpha = fx.splat;
    for (const [dx, col] of [[-5, INK.blue], [4, INK.pink]]) {
      g.fillStyle = col; g.beginPath();
      for (let i = 0; i <= 14; i++) { const a = (i / 14) * Math.PI * 2, r = L.charH * (0.22 + 0.08 * Math.sin(i * 2.7)) * (1.3 - fx.splat * 0.3); g.lineTo(x + dx + Math.cos(a) * r, y + Math.sin(a) * r * 0.8); }
      g.closePath(); g.globalCompositeOperation = 'multiply'; g.fill();
    }
    g.restore();
    if (!still()) fx.splat *= 0.94;
  }

  // Lead sheet ribbon: past chords (stamped), the bar to decide now, and the next two.
  function drawRibbon(now) {
    const st = S();
    const { portrait } = L;
    const W = L.ribbonW;
    const top = L.ribbonTop, h = L.ribbonH - 10;
    g.save();
    // torn paper strip
    g.fillStyle = INK.paper;
    g.beginPath(); g.moveTo(0, top);
    for (let x = 0; x <= W; x += 18) g.lineTo(x, top + (x % 36 ? 2 : -1));
    for (let x = W; x >= 0; x -= 14) g.lineTo(x, top + h + ((x / 14) % 2 ? 5 : -2));
    g.closePath(); g.fill();
    g.fillStyle = halftone(rgba('pink', 0.18), 6, 1.4); g.fill();
    g.strokeStyle = INK.dark; g.lineWidth = 2.5; g.stroke();
    // staff lines across the strip
    g.strokeStyle = rgba('dark', 0.25); g.lineWidth = 1;
    for (let i = 0; i < 5; i++) { const y = top + h * 0.35 + i * h * 0.09; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    const cur = st.bars[st.bar];
    const cw = portrait ? W * 0.31 : clamp(W * 0.2, 160, 250);
    const cx = portrait ? W * 0.18 : W - 2 * (cw * 0.72 + 14) - 16 - cw / 2 - 10;
    const tickets = [];
    for (let i = 0; i < 3; i++) {
      const b = st.bars[st.bar + i];
      if (!b) break;
      const w = i === 0 ? cw : cw * 0.72;
      const x = i === 0 ? cx - w / 2 : (portrait ? cx + cw / 2 + 8 + (i - 1) * (cw * 0.72 + 8) : cx + cw / 2 + 16 + (i - 1) * (cw * 0.72 + 14));
      tickets.push({ b, x, w, i });
    }
    // past chords (desktop only)
    if (!portrait) {
      const past = st.played.slice(-4);
      let x = cx - cw / 2 - 16;
      for (let j = past.length - 1; j >= 0; j--) {
        const p = past[j];
        const w = cw * 0.5; x -= w + 10;
        if (x < 6) break;
        const fn = R.CHORDS[p.chord].fn;
        g.save(); g.globalAlpha = 0.85;
        g.fillStyle = INK.dark; g.fillRect(x + 4, top + h * 0.28 + 4, w, h * 0.5);
        g.fillStyle = p.faults.length ? INK.paper : FN_INK[fn]; g.fillRect(x, top + h * 0.28, w, h * 0.5);
        g.fillStyle = p.faults.length ? INK.pink : FN_TEXT[fn];
        g.font = `${Math.round(TYPE_PAST_CHORD * h)}px ${FONT_PRINT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(NAMES[p.chord], x + w / 2, top + h * 0.53);
        if (p.faults.length) { g.strokeStyle = INK.pink; g.lineWidth = 4; g.beginPath(); g.moveTo(x + 6, top + h * 0.32); g.lineTo(x + w - 6, top + h * 0.74); g.stroke(); }
        if (p.cadence) { g.fillStyle = INK.yellow; g.font = `${Math.round(TYPE_PAST_STAR * h)}px ${FONT_PRINT}`; g.fillText('★', x + w - 10, top + h * 0.3); }
        g.restore();
      }
    }
    for (const tk of tickets) drawTicket(tk, top, h, now);
    // queued chord riding on the current bar's left edge
    if (queued && live()) {
      const fn = R.CHORDS[queued.entry.chord].fn;
      const x = cx - cw / 2 + 14, y = top + h * 0.78;
      g.fillStyle = FN_INK[fn]; g.strokeStyle = INK.dark; g.lineWidth = 2;
      g.beginPath(); g.arc(x + 4, y + 12, 18, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = FN_TEXT[fn]; g.font = `${TYPE_QUEUED}px ${FONT_PRINT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(NAMES[queued.entry.chord], x + 4, y + 13);
    }
    g.restore();
    return cur;
  }
  function drawTicket({ b, x, w, i }, top, h, now) {
    const key = keyOf(b);
    const y = top + h * 0.12, hh = h * 0.8;
    const focus = i === 0;
    const pulse = focus && presented ? Math.pow(1 - beatPhase(now), 4) * 4 : 0;
    g.save();
    g.translate(0, -pulse);
    g.fillStyle = INK.dark; g.fillRect(x + 5, y + 5, w, hh);
    g.fillStyle = focus ? INK['paper-hi'] : INK.ticket; g.fillRect(x, y, w, hh);
    g.strokeStyle = INK.dark; g.lineWidth = focus ? 3 : 2; g.strokeRect(x, y, w, hh);
    // role flag
    const role = b.encore ? 'encore' : b.role;
    const flag = t(`role.${role}`);
    if (flag) {
      const col = role === 'end' ? INK.blue : role === 'half' ? INK.yellow : role === 'encore' ? INK.pink : role === 'pre' ? INK.coral : INK.green;
      if (focus) g.font = `${Math.round(TYPE_FLAG * hh)}px ${FONT_PRINT_CJK}`;
      else g.font = `${Math.round(TYPE_FLAG_REST * hh)}px ${FONT_PRINT_CJK}`;
      const fw = g.measureText(flag).width + 14;
      g.fillStyle = col; g.fillRect(x + 6, y - hh * 0.1, fw, hh * 0.24);
      g.fillStyle = role === 'half' ? INK.dark : INK.paper; g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillText(flag, x + 13, y + hh * 0.02);
    }
    // note head on a mini staff position + syllable and letter
    const deg = mod7(b.sop);
    const syl = t(`note.${deg}`), let_ = letter(b.sop, key);
    g.fillStyle = INK.dark; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    if (focus) g.font = `${Math.round(TYPE_SYLLABLE * hh)}px ${FONT_PRINT_CJK}`;
    else g.font = `${Math.round(TYPE_SYLLABLE_REST * hh)}px ${FONT_PRINT_CJK}`;
    g.fillText(syl, x + w * 0.42, y + hh * 0.78);
    if (focus) g.font = `${Math.round(TYPE_LETTER * hh)}px ${FONT_PRINT}`;
    else g.font = `${Math.round(TYPE_LETTER_REST * hh)}px ${FONT_PRINT}`;
    g.fillStyle = INK.pink; g.fillText(let_, x + w * 0.8, y + hh * 0.5);
    // note head
    const ny = y + hh * (0.9 - (b.sop / 9) * 0.5);
    g.fillStyle = INK.blue; g.beginPath(); g.ellipse(x + w * 0.8, ny + hh * 0.18, hh * 0.08, hh * 0.06, -0.4, 0, Math.PI * 2); g.fill();
    g.strokeStyle = INK.blue; g.lineWidth = 2; g.beginPath(); g.moveTo(x + w * 0.8 + hh * 0.075, ny + hh * 0.17); g.lineTo(x + w * 0.8 + hh * 0.075, ny - hh * 0.1); g.stroke();
    // countdown ring: beats left before this bar's downbeat (live only)
    if (focus && clock.running && live() && !still()) {
      const ms = barMs(), left = clamp((clock.next - now) / ms, 0, 1);
      g.strokeStyle = left < 0.3 ? INK.pink : INK.blue; g.lineWidth = 5;
      g.beginPath(); g.arc(x + w - 4, y + 4, 13, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2); g.stroke();
    }
    g.restore();
  }
  function drawPads(now) {
    const st = S();
    const cur = st.bars[st.bar];
    const key = keyOf(cur);
    const melodyLetter = cur ? letter(cur.sop, key) : null;
    // tray
    if (L.pads && L.pads.length) {
      g.save();
      const top = L.pads.reduce((m, r) => Math.min(m, r.y), L.H) - 10;
      g.fillStyle = rgba('dark', 0.55); g.fillRect(0, top, L.W, L.H - top);
      g.fillStyle = halftone(rgba('pink', 0.35), 6, 1.6); g.fillRect(0, top, L.W, L.H - top);
      g.restore();
    }
    for (const r of L.pads || []) {
      const ps = padState.get(r.id) || { press: 0, born: 0 };
      const press = still() ? 0 : clamp(1 - (now - ps.press) / 180, 0, 1);
      const born = still() ? 1 : ease((now - ps.born) / 380);
      const locked = clock.lock && live();
      const chosen = locked && queued && (queued.entry.vamp ? r.id === 'vamp' : r.chord === queued.entry.chord);
      const off = 5 * (1 - press);
      if (ps.mark) {
        const shift = `translate(-50%, -50%) translate(${(5 - off).toFixed(1)}px, ${(5 - off).toFixed(1)}px) scale(${lerp(0.6, 1, born).toFixed(3)})`;
        const dim = locked && !chosen;
        if (ps.shift !== shift) { ps.mark.style.transform = shift; ps.shift = shift; }
        if (ps.dim !== dim) { ps.mark.classList.toggle('dim', dim); ps.dim = dim; }
      }
      g.save();
      g.globalAlpha = locked && !chosen ? 0.72 : 1;
      g.translate(r.x + r.w / 2, r.y + r.h / 2); g.scale(lerp(0.6, 1, born), lerp(0.6, 1, born)); g.translate(-(r.x + r.w / 2), -(r.y + r.h / 2));
      const ink = r.fn === 'hold' ? INK.paper : FN_INK[r.fn];
      g.fillStyle = INK.dark; g.fillRect(r.x + 5, r.y + 5, r.w, r.h);
      g.fillStyle = ink; g.fillRect(r.x + 5 - off, r.y + 5 - off, r.w, r.h);
      g.fillStyle = halftone(r.fn === 'PD' ? rgba('coral', 0.55) : rgba('dark', 0.28), 6, 1.5);
      g.fillRect(r.x + 5 - off, r.y + 5 - off + r.h * 0.55, r.w, r.h * 0.45);
      // misregistered outline
      g.strokeStyle = r.fn === 'D' ? INK.blue : INK.pink; g.lineWidth = 2;
      g.strokeRect(r.x + 7 - off, r.y + 3 - off, r.w, r.h);
      g.strokeStyle = INK.dark; g.lineWidth = 2.5; g.strokeRect(r.x + 5 - off, r.y + 5 - off, r.w, r.h);
      const tx = r.x + 5 - off, ty = r.y + 5 - off;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      if (r.id === 'vamp') {
        g.fillStyle = INK.dark;
        g.font = `${Math.round(TYPE_PAD_NOTES * r.h)}px ${FONT_PRINT}`; g.fillText('⟲', tx + r.w / 2, ty + r.h * 0.78);
      } else {
        const notes = chordLetters(r.chord, key);
        if (L.portrait) g.font = `${Math.round(TYPE_PAD_NOTES_TALL * r.h)}px ${FONT_PRINT}`;
        else g.font = `${Math.round(TYPE_PAD_NOTES * r.h)}px ${FONT_PRINT}`;
        const fs = parseFloat(g.font);
        const gap = fs * 1.15;
        const startX = (L.portrait ? tx + r.w * 0.72 : tx + r.w / 2) - ((notes.length - 1) * gap) / 2;
        const ny = L.portrait ? ty + r.h * 0.36 : ty + r.h * 0.76;
        notes.forEach((n, i) => {
          const hit = n === melodyLetter;
          if (hit) { g.fillStyle = r.fn === 'T' ? INK.yellow : INK.blue; g.beginPath(); g.arc(startX + i * gap, ny, fs * 0.62, 0, Math.PI * 2); g.fill(); }
          g.fillStyle = hit ? (r.fn === 'T' ? INK.dark : INK.paper) : FN_TEXT[r.fn];
          g.fillText(n, startX + i * gap, ny + 1);
        });
      }
      if (chosen) {
        g.strokeStyle = INK.paper; g.lineWidth = 4; g.setLineDash([6, 5]);
        g.strokeRect(tx - 5, ty - 5, r.w + 10, r.h + 10); g.setLineDash([]);
      }
      g.restore();
    }
  }
  function drawStamp(now) {
    if (!fx.stamp) return;
    const k = still() ? 0.5 : (now - fx.stamp.t0) / 700;
    if (k > 1) { fx.stamp = null; return; }
    const s = k < 0.2 ? lerp(2.2, 1, k / 0.2) : 1;
    g.save(); g.globalAlpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
    g.translate(L.band.mina.x, L.stageY - L.charH * 1.15); g.rotate(-0.12); g.scale(s, s);
    g.font = `${Math.round(TYPE_STAMP * L.charH)}px ${FONT_PRINT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = INK.dark; g.fillText(fx.stamp.text, 5, 5);
    g.fillStyle = fx.stamp.ink; g.fillText(fx.stamp.text, 0, 0);
    g.restore();
  }
  function drawEnding() {
    const st = S();
    if (!st.over) return;
    if (st.over === 'won') {
      fx.burst = Math.max(fx.burst, 0.5);
      if (vrand() < 0.12 && !reduce.matches) particles('confetti', vrand() * L.W, -10, 2);
    } else {
      fx.night = still() ? 1 : lerp(fx.night, 1, 0.14);
      g.save(); g.globalCompositeOperation = 'multiply'; g.fillStyle = rgba('blue', 0.55 * fx.night); g.fillRect(0, 0, L.W, L.H); g.restore();
      // One cached pattern faded with globalAlpha: a colour keyed on the fading value would add a
      // new pattern canvas to the cache every frame.
      g.save(); g.globalAlpha = fx.night; g.fillStyle = halftone(rgba('dark', 0.5), 6, 2.2); g.fillRect(0, 0, L.W, L.H); g.restore();
    }
  }

  let lastNow = performance.now();
  function frame(now) {
    const dt = Math.min(100, now - lastNow); lastNow = now;
    if (still()) { fx.shake = 0; fx.punch = 0; fx.flash = 0; }
    const clockState = clock.waiting ? 'waiting' : clock.lock ? 'locked' : 'open';
    if (html.dataset.bandClock !== clockState) html.dataset.bandClock = clockState;
    tickClock(now);
    if (dialogue.active) { dialogue.remaining -= dt; if (dialogue.remaining <= 0) nextLine(); }
    if (S().over !== 'lost') fx.night = lerp(fx.night, 0, 0.05);
    g.save();
    // Hits decay on the clock, not per frame: a slow frame rate never drags a whole-screen move
    // out past ~0.3 s.
    const f60 = dt / 16.7;
    const shake = fx.shake > 0.3 ? (vrand() - 0.5) * fx.shake : 0; fx.shake = fx.shake > 0.3 ? fx.shake * Math.pow(0.82, f60) : 0;
    const punch = 1 + 0.035 * fx.punch; fx.punch = fx.punch > 0.02 ? fx.punch * Math.pow(0.8, f60) : 0;
    // Hits and the lost night paint over the whole picture, so those frames repaint the street here.
    const opaque = !!(shake || fx.punch || S().over === 'lost');
    if (!opaque) g.clearRect(0, 0, L.W, L.H);
    // Only transform while a hit is landing, so the resting street is drawn pixel-for-pixel.
    if (shake || fx.punch) {
      const pcx = (L.stageL + L.stageR) / 2, pcy = L.stageY;
      g.translate(pcx + shake, pcy); g.scale(punch, punch); g.translate(-pcx, -pcy);
    }
    drawBackground(now, opaque);
    drawBurst(now);
    drawBand(now);
    drawSplat();
    drawFans(now);
    g.restore();
    drawParticles(now);
    drawEnding();
    drawRibbon(now);
    drawPads(now);
    drawStamp(now);
    if (fx.flash > 0.02) { g.fillStyle = rgba('paper-hi', fx.flash * 0.35); g.fillRect(0, 0, L.W, L.H); fx.flash *= Math.pow(0.8, f60); }
    drawBubble(heads);
    // life witness: what was painted this frame
    const actors = [];
    for (const a of Object.values(cast)) { const h = heads[a.id]; if (h) actors.push({ id: a.id, role: a.role, state: POSE_STATE[a.pose] || 'idle', revision: a.revision, action: a.action, x: h.x, y: h.y, height: h.h }); }
    for (const f of fans) { const h = heads[f.id]; if (h && h.visible) actors.push({ id: f.id, role: 'npc', state: POSE_STATE[f.pose] || 'idle', revision: f.revision, action: f.action, x: h.x, y: h.y, height: h.h }); }
    const o = { x: (L.stageL + L.stageR) / 2, y: L.stageY };
    witness = { actors, depth: { mode: 'layered', origin: o, across: { x: o.x + 100, y: o.y }, away: { x: o.x, y: o.y + 60 }, raised: { x: o.x, y: o.y - 100 } } };
    requestAnimationFrame(frame);
  }

  addEventListener('resize', () => { layout(); renderHud(); });
  layout();
  shown.hype = S().hype; shown.tips = S().tips;
  renderHud();
  say([{ speaker: 'otis', to: 'mina', key: 'coach.first', vars: { note: `${noteName(S().bars[0].sop, keyOf(S().bars[0]))} (${letter(S().bars[0].sop, keyOf(S().bars[0]))})` }, duration: Infinity }]);
  requestAnimationFrame((now) => { frame(now); window.__GA__ = K.api; });
  // Re-layout when the palette changes (new section) or the game resets.
  let palSig = palette().join();
  K.on(() => { const sig = palette().join(); if (sig !== palSig) { palSig = sig; layout(); renderHud(); } });
})();
