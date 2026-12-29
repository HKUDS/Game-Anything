// Piece by Piece — the view. The kernel decides; this file stages it on an ink-wash market street.
// Every frame reads state; ceremonies (brush, seal, blot, walk-out) replay the last step's events.
(async function () {
  const params = new URLSearchParams(location.search);
  const FAST = params.has('fast');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s) => document.querySelector(s);
  const K = window.GAKernel(window.GAME_RULES);
  const R = window.GAME_RULES, D = R.DATA;
  const A = window.GAAudio;

  // ---------- language ----------
  const tables = {};
  await Promise.all(['en', 'zh-CN', 'vi'].map((l) => fetch(`i18n/${l}.json`).then((r) => r.json()).then((j) => { tables[l] = j; })));
  const LANGS = ['en', 'zh-CN', 'vi'];
  const nextLang = () => LANGS[(LANGS.indexOf(lang) + 1) % LANGS.length];
  let lang = LANGS.includes(params.get('lang')) ? params.get('lang')
    : navigator.language?.startsWith('vi') ? 'vi'
    : navigator.language?.startsWith('zh') ? 'zh-CN' : 'en';
  const t = (key, vars = {}) => {
    const s = tables[lang][key];
    if (s === undefined) throw new Error(`Missing ${lang} text: ${key}`);
    return typeof s === 'string' ? s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? '')) : s;
  };
  const gloss = (id) => D.tiles[id][lang === 'zh-CN' ? 'zh' : lang] ?? D.tiles[id].en;
  const charGloss = (c) => D.chars[c][lang === 'zh-CN' ? 'zh' : lang] ?? D.chars[c].en;

  // ---------- art ----------
  const ART = 'assets/art/';
  const WHO = { tea: 1.0, herb: 1.1, cook: 1.0, tailor: 0.94, smith: 1.08, kid: 0.72 };
  const sprite = (who, mood) => `${ART}${who}-${mood}.webp`;
  const preload = [];
  for (const who of Object.keys(WHO)) for (const m of ['idle', 'joy', 'angry']) preload.push(sprite(who, m));
  for (const n of ['hero-write', 'hero-stamp', 'hero-dismay', 'signboard', 'seal', 'inkstone', 'paper', 'blot', 'brushrack', 'street-wide', 'street-tall']) preload.push(`${ART}${n}.webp`);
  // Report ready only once every sprite and font is decoded, so the first frames never pop in art mid-play.
  window.__GA_READY__ = false;
  Promise.race([
    Promise.all([...preload.map((src) => { const i = new Image(); i.src = src; return i.decode().catch(() => {}); }),
      document.fonts ? document.fonts.load('700 20px "Cormorant Garamond"', 'Ink').then(() => document.fonts.ready).catch(() => {}) : null]),
    new Promise((r) => setTimeout(r, 20000)), // safety only: a short race would let one page start before its art decodes
  ]).then(() => { window.__GA_READY__ = true; });

  // Beam anchors for hung signs, in background image fractions (x centre, y centre, width).
  const BEAMS = {
    wide: [[0.165, 0.258, 0.15], [0.345, 0.352, 0.085], [0.725, 0.325, 0.095], [0.915, 0.295, 0.12]],
    tall: [[0.145, 0.43, 0.17], [0.345, 0.472, 0.095], [0.7, 0.45, 0.11], [0.895, 0.437, 0.14]],
  };

  // ---------- layout ----------
  const L = {};
  function layout() {
    const W = innerWidth, H = innerHeight;
    const tall = W / H < 0.9;
    L.W = W; L.H = H; L.tall = tall;
    const iw = tall ? 1080 : 2000, ih = tall ? 1920 : 1125, counterFrac = tall ? 0.752 : 0.745;
    let s, x, y;
    if (tall) {
      s = (W / iw) * 1.12;
      const want = H * 0.5;
      y = want - counterFrac * ih * s;
      x = (W - iw * s) / 2;
    } else {
      s = Math.max(W / iw, H / ih);
      x = (W - iw * s) / 2; y = Math.min(H - ih * s, H * 0.685 - counterFrac * ih * s);
    }
    L.img = { s, x, y, w: iw * s, h: ih * s, src: `${ART}street-${tall ? 'tall' : 'wide'}.webp` };
    L.counterTop = y + counterFrac * ih * s;
    // The street is one image drawn twice: whole behind the actors, and the counter strip in front of them.
    const counterTop = Math.max(0, L.counterTop);
    const bgImg = $('#bg img'), counter = $('#counter'), counterImg = $('#counter img');
    for (const [img, top] of [[bgImg, y], [counterImg, y - counterTop]]) {
      if (img.getAttribute('src') !== L.img.src) img.setAttribute('src', L.img.src);
      Object.assign(img.style, { left: `${x}px`, top: `${top}px`, width: `${L.img.w}px`, height: `${L.img.h}px` });
    }
    counter.style.top = `${counterTop}px`;
    const imgBottom = y + L.img.h;
    $('#woodfill').style.height = `${imgBottom < H ? H - imgBottom + 1 : 0}px`;

    const below = H - L.counterTop;
    if (!tall) {
      const ts = Math.min((below - 44) / 2 - 4, W * 0.072);
      L.tile = { w: ts * 0.9, h: ts };
      const pw = Math.min(W * 0.21, below * 1.35);
      L.paper = { x: W / 2 - pw / 2, y: L.counterTop + below * 0.06, w: pw, h: Math.min(below * 0.9, pw * 0.82) };
      const toolsW = Math.max(L.tile.w * 2.2, 150);
      L.rackA = { x: W * 0.02, y: L.counterTop + 10, w: L.paper.x - W * 0.035, h: below - 16, cols: 4 };
      L.rackB = { x: L.paper.x + pw + W * 0.012, y: L.counterTop + 10, w: W - (L.paper.x + pw + W * 0.012) - toolsW - W * 0.02, h: below - 16, cols: 3 };
      L.tools = { x: W - toolsW - W * 0.012, y: L.counterTop + 10, w: toolsW, h: below - 16, dir: 'column' };
      L.customer = { cx: W * 0.5, base: L.counterTop + H * 0.14, h: H * 0.6 };
      L.queue = [
        { cx: W * 0.21, base: L.counterTop - H * 0.065, h: Math.min(H * 0.21, W * 0.135) },
        { cx: W * 0.33, base: L.counterTop - H * 0.105, h: Math.min(H * 0.18, W * 0.115) },
      ];
    } else {
      const pw = W * 0.5;
      L.paper = { x: W / 2 - pw / 2, y: L.counterTop + 8, w: pw, h: pw * 0.62 };
      L.tools = { x: 6, y: L.counterTop + 8, w: W - 12, h: pw * 0.62, dir: 'split' };
      const rackTop = L.paper.y + L.paper.h + 10;
      const left = H - rackTop - 8;
      L.rackA = { x: 6, y: rackTop, w: W - 12, h: left * 0.62, cols: 4 };
      L.rackB = { x: 6, y: rackTop + left * 0.62 + 6, w: W - 12, h: left * 0.38 - 6, cols: 5 };
      const th = Math.min((L.rackA.h - 30) / 2 - 4, (W - 12) / 4 - 8);
      L.tile = { w: (W - 12) / 4 - 8, h: th };
      L.tileB = { w: (W - 12) / 5 - 6, h: Math.min(L.rackB.h - 26, th) };
      const copyStart = W * (H <= 680 ? 0.36 : 0.46);
      L.customer = { cx: copyStart / 2, base: L.counterTop + 8, h: H * 0.28 };
      document.body.style.setProperty('--phone-copy-start', `${copyStart}px`);
      L.queue = [{ cx: W * 0.24, base: L.counterTop - H * 0.1, h: H * 0.15 }, { cx: W * 0.78, base: L.counterTop - H * 0.13, h: H * 0.12 }];
    }
    const box = (el, b) => Object.assign(el.style, { left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px` });
    box($('#paper'), L.paper); box($('#rackA'), L.rackA); box($('#rackB'), L.rackB); box($('#tools'), L.tools);
    document.body.classList.toggle('tall', tall);
    fx.width = Math.round(W * DPR); fx.height = Math.round(H * DPR);
    fx.style.width = `${W}px`; fx.style.height = `${H}px`;
  }
  const beamAt = (i) => {
    const b = BEAMS[L.tall ? 'tall' : 'wide'][i];
    return { x: L.img.x + b[0] * L.img.w, y: L.img.y + b[1] * L.img.h, w: b[2] * L.img.w };
  };

  // ---------- view state ----------
  const fx = $('#fx'), g = fx.getContext('2d');
  const DPR = Math.min(2, devicePixelRatio || 1);
  const V = {
    started: false, hold: null, mood: 'idle', moodUntil: 0, hero: 'write', heroUntil: 0,
    ruling: null, enterAt: 0, shake: 0, hitstop: 0, particles: [], ripples: [], ember: null, heroSrc: '', lastTick: 0, ended: false,
    tier: Math.max(0, Math.min(3, Number(params.get('tier') ?? 1) | 0)), seed: Number(params.get('seed')) || 1,
    shownSigns: 0, lastLantern: null, eveningTold: false, queueExchange: null,
  };
  const now = () => performance.now();

  // ---------- particles ----------
  // Action effects only (spawned by the player's step); ambient motion is a pure function of time,
  // so two pages at the same clock draw identical frames.
  let seedFx = 1;
  const rnd = () => { seedFx = (seedFx * 1103515245 + 12345) >>> 0; return seedFx / 4294967296; };
  function burst(x, y, n, kind) {
    if (reduceMotion) return;
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, sp = (kind === 'seal' ? 4 : kind === 'coin' ? 3 : 2.4) * (0.4 + rnd());
      V.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (kind === 'coin' ? 3 : 0.6), life: 1,
        decay: 0.012 + rnd() * 0.02, size: (kind === 'ink' ? 3 : 2.2) + rnd() * (kind === 'ink' ? 7 : 4), kind });
    }
  }
  function ripple(x, y, r, color) { if (!reduceMotion) V.ripples.push({ x, y, r, t0: now(), color }); }
  // Particle colours as r,g,b of design/palette.json: ink, seal, ochre, wash.
  const COLORS = { ink: '38,34,31', seal: '181,48,42', coin: '201,162,94', smoke: '140,135,124', petal: '181,48,42', dust: '201,162,94' };
  function drawAmbient(tms) {
    if (reduceMotion) return;
    for (let i = 0; i < 16; i++) {
      const sp = 0.018 + (i % 4) * 0.006;
      const y = ((i * 211 + tms * sp) % (L.H + 60)) - 30;
      const x = ((i * 137.5) % L.W) + Math.sin(tms / 900 + i) * 30 + y * 0.15;
      const petal = i % 3 !== 0;
      g.fillStyle = petal ? 'rgba(181,48,42,0.5)' : 'rgba(201,162,94,0.7)';
      g.beginPath();
      if (petal) g.ellipse(x % L.W, y, 4.2, 2.1, tms / 500 + i, 0, Math.PI * 2); else g.arc(x % L.W, y, 2.2, 0, Math.PI * 2);
      g.fill();
    }
    // incense smoke: a wavering column from the ember
    if (V.ember) {
      for (let k = 0; k < 7; k++) {
        const f = ((tms / 1400 + k / 7) % 1);
        const x = V.ember.x + Math.sin(tms / 260 + k * 1.7) * 6 * f;
        const y = V.ember.y - f * 46;
        g.fillStyle = `rgba(140,135,124,${0.32 * (1 - f)})`;
        g.beginPath(); g.arc(x, y, 2 + f * 7, 0, Math.PI * 2); g.fill();
      }
    }
  }
  function drawParticles(dt, tms) {
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.clearRect(0, 0, L.W, L.H);
    drawAmbient(tms);
    const k = dt / 16.7;
    V.ripples = V.ripples.filter((r) => tms - r.t0 < 950);
    for (const r of V.ripples) {
      const f = Math.max(0, (tms - r.t0) / 950); // rAF time can trail the event's performance.now()
      g.strokeStyle = `rgba(${r.color},${0.55 * (1 - f)})`;
      g.lineWidth = 6 * (1 - f) + 1;
      g.beginPath(); g.ellipse(r.x, r.y, r.r * (0.4 + f), r.r * (0.3 + f * 0.75), 0, 0, Math.PI * 2); g.stroke();
    }
    V.particles = V.particles.filter((p) => (p.life -= p.decay * k) > 0 && p.y < L.H + 20);
    for (const p of V.particles) {
      p.x += p.vx * k; p.y += p.vy * k;
      if (p.kind === 'smoke') { p.size += 0.08 * k; p.vy -= 0.01; } else p.vy += 0.12 * k;
      g.fillStyle = `rgba(${COLORS[p.kind]},${(p.kind === 'smoke' ? 0.3 : 0.85) * Math.min(1, p.life * 1.4)})`;
      g.beginPath(); g.arc(p.x, p.y, p.size, 0, Math.PI * 2); g.fill();
    }
  }

  // ---------- DOM builders ----------
  function tileButton(id, slot, legal, lastPick) {
    const tile = D.tiles[id];
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `tile ${slot}`;
    if (legal) b.setAttribute('data-ga-action', `${slot}-${id}`); else b.disabled = true;
    if (lastPick) b.classList.add('chosen');
    const size = slot === 'b' && L.tileB ? L.tileB : L.tile;
    b.style.width = `${size.w}px`; b.style.height = `${size.h}px`;
    b.innerHTML = `<span class="g" lang="zh-CN">${tile.glyph}</span>${slot === 'b' ? `<span class="s">${tile.sound}</span>` : ''}<span class="m">${gloss(id)}</span>`;
    b.setAttribute('aria-label', t('aria.part', { glyph: tile.glyph, gloss: `${gloss(id)}${slot === 'b' ? ` ${tile.sound}` : ''}` }));
    return b;
  }

  function renderRacks(S) {
    const legal = new Set(K.api.legalActions().map((a) => a.id));
    const playing = K.api.status() === 'playing';
    const r = playing ? R.rack(S) : { a: [], b: [] };
    for (const [slot, el, parts] of [['a', $('#rackA'), r.a], ['b', $('#rackB'), r.b]]) {
      el.querySelector('.rack-label').textContent = t(slot === 'a' ? 'rackA' : 'rackB');
      el.classList.toggle('off', !playing);
      const box = el.querySelector('.tiles');
      const key = `${lang}|${parts.join(',')}|${[...legal].join(',')}|${slot === 'a' ? S.slotA : S.slotB}`;
      if (box.dataset.key === key) continue;
      box.dataset.key = key;
      box.replaceChildren(...parts.map((id) => tileButton(id, slot, legal.has(`${slot}-${id}`), (slot === 'a' ? S.slotA : S.slotB) === id)));
    }
    if (L.tall) {
      const rows = Math.max(1, Math.ceil(r.a.length / 4));
      const labelH = $('#rackA .rack-label').offsetHeight || 18;
      const hA = labelH + 4 + rows * (L.tile.h + 6);
      $('#rackA').style.height = `${hA}px`;
      $('#rackB').style.top = `${L.rackA.y + hA + 4}px`;
    }
    const wash = $('#washBtn'), ink = $('#inkBtn');
    wash.querySelector('.tool-label').textContent = t('clear');
    ink.querySelector('.tool-label').textContent = t('wait');
    wash.disabled = !legal.has('clear');
    ink.disabled = !legal.has('wait');
  }

  function renderPaper(S) {
    const paper = $('#paper');
    const hold = V.hold;
    const a = hold ? hold.ev.a : S.slotA, b = hold ? hold.ev.b : S.slotB;
    paper.querySelector('.slot.a span').textContent = a ? D.tiles[a].glyph : '';
    paper.querySelector('.slot.b span').textContent = b ? D.tiles[b].glyph : '';
    paper.classList.toggle('has-a', !!a); paper.classList.toggle('has-b', !!b);
    const made = paper.querySelector('.made');
    const kind = hold ? hold.ev.kind : '';
    paper.dataset.result = kind;
    if (hold && (kind === 'right' || kind === 'wrong')) {
      made.querySelector('.glyph').textContent = hold.ev.made;
      made.querySelector('.py').textContent = D.chars[hold.ev.made].py;
    }
  }

  function heroImg() { return `${ART}hero-${now() < V.heroUntil ? V.hero : 'write'}.webp`; }

  function bubbleText(S) {
    const hold = V.hold;
    const st = K.api.status();
    if (hold) {
      const ev = hold.ev, who = ev.who;
      if (ev.kind === 'right') return { who, line: t(`joy.${who}`), mood: 'joy' };
      if (ev.kind === 'wrong') return { who, line: t('res.wrong', { made: ev.made, mg: charGloss(ev.made) }), mood: 'angry' };
      if (ev.kind === 'fake') return { who, line: t('res.fake', { a: D.tiles[ev.a].glyph, b: D.tiles[ev.b].glyph }), mood: 'angry' };
      if (ev.kind === 'walkout') return { who, line: t('res.walk'), mood: 'angry' };
    }
    if (st !== 'playing') return null;
    const o = S.orders[S.at];
    return { who: o.who, line: t(`hello.${o.who}`), mood: 'idle' };
  }

  function renderBubble(S) {
    const bubble = $('#bubble');
    const info = bubbleText(S);
    if (!info) { bubble.hidden = true; return; }
    bubble.hidden = false;
    bubble.querySelector('.who').textContent = t(`who.${info.who}`);
    // Phone: the evening tip rides in the customer's own line (no free space for a floating note).
    const eveTip = L.tall && !V.hold && K.api.status() === 'playing' && K.api.phase() === 'evening' && !V.eveningTold;
    mixed(bubble.querySelector('.line'), eveTip ? t('evening.tip') : info.line);
    const showWant = !V.hold || V.hold.ev.kind !== 'right';
    const tgt = V.hold ? D.targets.find((x) => x.c === V.hold.ev.want) : R.target(S);
    const want = bubble.querySelector('.want');
    want.hidden = !showWant || !tgt;
    if (tgt) {
      want.querySelector('.word').textContent = lang === 'zh-CN' ? tgt.word : lang === 'vi' ? (tgt.hintVi ?? tgt.hint) : tgt.hint;
      want.querySelector('.sound').textContent = D.chars[tgt.c].py;
      want.classList.toggle('zh', lang === 'zh-CN');
    }
    bubble.classList.toggle('angry', info.mood === 'angry');
    bubble.classList.toggle('joy', info.mood === 'joy');
  }

  function renderHud(S) {
    const lan = $('#lanterns');
    const max = S.lanternsMax, left = Math.max(0, S.lanterns);
    if (lan.children.length !== max) lan.replaceChildren(...Array.from({ length: max }, () => document.createElement('i')));
    [...lan.children].forEach((el, i) => el.classList.toggle('out', i >= left));
    $('#count').textContent = t('hud.count', { served: S.served, goal: S.goal });
    $('#coins').textContent = t('hud.coins', { coins: S.coins });
    $('#phaseTag').textContent = `${t(`phase.${K.api.phase()}`)} · ${t('hud.next', { n: Math.max(0, S.orders.length - S.at - 1) })}`;
    $('#langBtn').textContent = tables[nextLang()].langName;
    $('#langBtn').lang = nextLang();
    $('#muteBtn').textContent = `${t('mute')} ${A.muted ? '✕' : '♪'}`;
    $('#muteBtn').setAttribute('aria-pressed', String(!A.muted));
  }

  function renderIntro(S) {
    const intro = $('#intro');
    intro.hidden = V.started;
    document.body.classList.toggle('intro', !V.started);
    intro.querySelector('h1').textContent = t('title');
    intro.querySelector('.sub').textContent = t('subtitle');
    intro.querySelector('.goal').textContent = t('goal', { goal: S.goal });
    const tiers = intro.querySelector('.tiers');
    tiers.querySelector('.tier-label').textContent = t('tierLabel');
    tiers.querySelectorAll('button').forEach((b) => b.remove());
    t('tiers').forEach((name, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = name; b.className = i === S.difficulty ? 'on' : '';
      b.addEventListener('click', () => { V.tier = i; newDay(V.seed); });
      tiers.append(b);
    });
  }

  // Glyphs are the subject matter, so they stay visible in every locale; mark them as Chinese for fonts and screen readers.
  function mixed(el, text) {
    if (lang === 'zh-CN') { el.textContent = text; return; }
    el.replaceChildren(...String(text).split(/([\u2e80-\u2fff\u3400-\u9fff]+)/).filter(Boolean).map((run) => {
      if (!/[\u2e80-\u2fff\u3400-\u9fff]/.test(run)) return [document.createTextNode(run)];
      // Each quoted glyph run stays short (at most 4 characters per span).
      return run.match(/[\s\S]{1,4}/g).map((part) => { const g = document.createElement('span'); g.lang = 'zh-CN'; g.textContent = part; return g; });
    }).flat());
  }

  function renderPrompts(S) {
    const box = $('#prompts');
    box.replaceChildren();
    const add = (text, key, attr, anchor) => {
      const p = document.createElement('div');
      p.className = `prompt ${attr === 'data-ga-confirmed' ? 'confirmed' : ''}`;
      p.setAttribute(attr, key);
      mixed(p, text);
      box.append(p);
      const el = anchor && document.querySelector(anchor);
      if (el) {
        const rack = el.closest('.rack');
        if (L.tall) {
          const tiles = rack?.querySelectorAll('.tile');
          if (tiles?.length && tiles.length <= 2) {
            // The teaching racks have room beside the tiles. Keep the paper and tools clear.
            const tile = tiles[tiles.length - 1].getBoundingClientRect();
            const x = tile.right + 12;
            p.style.left = `${x}px`;
            p.style.width = `${L.W - x - 10}px`;
            p.style.top = `${tile.top + (tile.height - p.offsetHeight) / 2}px`;
          } else {
            p.classList.add('scene-prompt');
          }
          return p;
        }
        const r = el.getBoundingClientRect();
        const pw = Math.min(L.W * 0.3, 340);
        p.style.width = `${pw}px`;
        const x = Math.max(6, Math.min(L.W - pw - 6, r.left + r.width / 2 - pw / 2));
        p.style.left = `${x}px`;
        const top = rack ? rack.getBoundingClientRect().top : r.top;
        p.style.top = `${top - p.offsetHeight - 8}px`;
      }
      return p;
    };
    if (K.api.status() !== 'playing' || V.hold) return;
    if (S.at === 0 && S.served === 0) {
      if (!S.slotA && !S.slotB) add(t('tut.a', { g: D.tiles.water.glyph }), 'a-water', 'data-ga-prompt', '[data-ga-action="a-water"]');
      else if (S.slotA && !S.slotB) {
        const c = add(S.slotA === 'water' ? t('tut.done') : t('tut.more'), 'a-water', S.slotA === 'water' ? 'data-ga-confirmed' : 'data-ga-note', L.tall ? '#rackA .tile.chosen' : '#paper');
        const nb = add(t('tut.b', { g: D.tiles.qing.glyph, py: D.tiles.qing.sound }), 'b-qing', 'data-ga-prompt', '[data-ga-action="b-qing"]');
        if (L.tall) return;
        c.style.top = `${L.paper.y - c.offsetHeight - 12}px`;
        c.style.left = `${L.paper.x + L.paper.w / 2 - c.offsetWidth / 2}px`;
        const cr = c.getBoundingClientRect(), nr = nb.getBoundingClientRect();
        if (cr.right > nr.left - 8 && cr.left < nr.right + 8 && cr.bottom > nr.top - 8 && cr.top < nr.bottom + 8) {
          c.style.left = `${Math.max(6, nr.left - c.offsetWidth - 10)}px`;
        }
      }
    } else if (S.orders[S.at].beat === 2 && S.orders[S.at - 1]?.beat !== 2) {
      // Dusk lesson: the first meaning compound is guided part by part.
      const want = R.target(S), py = D.chars[want.c].py;
      if (!S.slotA) add(t('tut.k3a', { py, g: D.tiles[want.a].glyph, gl: gloss(want.a) }), `a-${want.a}`, 'data-ga-prompt', `[data-ga-action="a-${want.a}"]`);
      else if (S.slotA === want.a && !S.slotB) add(t('tut.k3b', { g: D.tiles[want.b].glyph, gl: gloss(want.b) }), `b-${want.b}`, 'data-ga-prompt', `[data-ga-action="b-${want.b}"]`);
    } else if (!L.tall && K.api.phase() === 'evening' && !V.eveningTold) {
      const p = add(t('evening.tip'), 'evening', 'data-ga-note', '#paper');
      const pr = p.getBoundingClientRect();
      let above = L.paper.y;
      for (const el of [$('#ruling'), $('#bubble')]) {
        const r = el.hidden ? null : el.getBoundingClientRect();
        if (r && r.width && r.left < pr.right + 8 && r.right > pr.left - 8) above = Math.min(above, r.top);
      }
      p.style.top = `${Math.max(64, above - p.offsetHeight - 12)}px`;
    }
  }

  function renderRuling() {
    const el = $('#ruling');
    const r = V.ruling;
    if (!r) { el.hidden = true; return; }
    el.className = `ruling ${r.kind}`;
    const ev = r.ev, ta = D.tiles[ev.a], tb = D.tiles[ev.b];
    const lines = [];
    if (ev.kind === 'right' || ev.kind === 'wrong') lines.push(t('res.right', { a: ta.glyph, b: tb.glyph, c: ev.made, py: D.chars[ev.made].py }));
    if (ev.kind === 'right') {
      const tg = D.targets.find((x) => x.c === ev.made);
      lines.push(tg.kind === 'hui-yi' ? t('res.hy', { ag: `${ta.glyph} ${gloss(ev.a)}`, bg: `${tb.glyph} ${gloss(ev.b)}` })
        : t('res.xs', { ag: `${ta.glyph} ${gloss(ev.a)}`, bs: `${tb.glyph} ${tb.sound}` }));
      if (lang === 'zh-CN' && r.sw) lines.push(t('res.sw', { sw: r.sw }));
    }
    if (ev.kind === 'wrong') lines.push(`${ev.made} ${D.chars[ev.made].py} · ${charGloss(ev.made)}`);
    // While the reaction is speaking on phones, the slip only adds information.
    if (!L.tall || !V.hold) {
      if (ev.kind === 'fake') lines.push(t('res.fake', { a: ta.glyph, b: tb.glyph }));
      if (ev.kind === 'walkout') lines.push(t('res.walk'));
    }
    if (ev.kind !== 'right' && !ev.cost && R.LESSONS.has(D.beats[K.S.orders[ev.at].beat].id)) lines.push(t('res.free'));
    el.hidden = lines.length === 0;
    el.replaceChildren(...lines.map((s, i) => { const d = document.createElement('div'); mixed(d, s); if (i === 0) d.className = 'big'; return d; }));
    el.style.left = L.tall ? '' : `${L.paper.x + L.paper.w / 2}px`;
    if (!L.tall) el.style.top = `${L.counterTop - el.offsetHeight - 14}px`;
  }

  function renderSigns(S) {
    const box = $('#signs');
    const signs = S.signs.slice(-4);
    const key = `${signs.map((s) => s.c).join('')}|${L.W}x${L.H}`;
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    box.replaceChildren(...signs.map((s, i) => {
      const b = beamAt(i);
      const el = document.createElement('div');
      el.className = 'sign';
      Object.assign(el.style, { left: `${b.x - b.w / 2}px`, top: `${b.y - b.w * 0.36}px`, width: `${b.w}px`, height: `${b.w * 0.72}px` });
      el.innerHTML = `<span lang="zh-CN">${s.c}</span>`;
      if (i === signs.length - 1 && S.signs.length > V.shownSigns && !FAST) el.classList.add('fresh');
      return el;
    }));
    V.shownSigns = S.signs.length;
  }

  function renderEnd(S) {
    const st = K.api.status();
    const end = $('#end');
    if (st === 'playing') { end.hidden = true; document.body.dataset.end = ''; return; }
    if (V.hold && !FAST) return;
    end.hidden = false;
    document.body.dataset.end = st;
    const perfect = st === 'won' && S.served === S.orders.length;
    $('#endTitle').textContent = st === 'won' ? t(perfect ? 'end.perfect' : 'end.won') : t('end.lost');
    end.querySelector('.stamp').textContent = st === 'won' ? (perfect ? '神' : '好') : '休';
    $('#endServed').textContent = t('end.served', { served: S.served, orders: S.orders.length });
    $('#endCoins').textContent = t('end.coins', { coins: S.coins });
    $('#endLanterns').textContent = t('end.lanterns', { lanterns: Math.max(0, S.lanterns) });
    const street = $('#street');
    street.replaceChildren(...S.orders.map((o, i) => {
      const done = S.signs.find((s) => s.c === o.c);
      const d = document.createElement('span');
      d.className = `mini ${done ? 'ok' : i < S.at ? 'miss' : 'none'}`;
      d.lang = 'zh-CN';
      d.textContent = done || i < S.at ? o.c : '·';
      return d;
    }));
    $('#againBtn').textContent = t('end.again');
    $('#harderBtn').textContent = t('end.harder');
    $('#harderBtn').hidden = S.difficulty >= 3;
    $('#copyBtn').textContent = t('end.copy');
  }

  // ---------- actors (drawn as DOM sprites positioned every frame) ----------
  const custEl = $('#customer'), custImg = custEl.querySelector('img');
  const queueEl = $('#queue'), queueLine = $('#queueLine');
  const QUEUE_LINE_MS = 1100;
  function placeActor(el, img, src, spot, scale, extra = '') {
    if (img.getAttribute('src') !== src) img.setAttribute('src', src);
    const h = spot.h * scale;
    el.style.height = `${h}px`;
    el.style.left = `${spot.cx}px`;
    el.style.top = `${spot.base - h}px`;
    el.style.transform = `translateX(-50%) ${extra}`;
  }
  function renderActors(S, tms) {
    const st = K.api.status();
    const hold = V.hold;
    const who = hold ? hold.ev.who : st === 'playing' ? S.orders[S.at].who : null;
    custEl.hidden = !who;
    if (who) {
      const mood = hold ? (hold.ev.kind === 'right' ? 'joy' : 'angry') : 'idle';
      const breathe = reduceMotion ? 1 : 1 + Math.sin(tms / 520) * 0.008;
      let extra = `scaleY(${breathe})`;
      let opacity = 1;
      if (L.tall && hold && tms > hold.exitAt && !reduceMotion) {
        // Keep the reaction in its lane until the handoff, including the last order.
        opacity = Math.max(0, Math.min(1, (hold.until - tms) / 160));
      } else if (hold && tms > hold.exitAt && !reduceMotion) {
        const k = Math.min(1, (tms - hold.exitAt) / 420);
        const dir = hold.ev.kind === 'right' ? 1 : -1;
        extra += ` translateX(${dir * k * L.W * 0.8}px)`;
      } else if (!hold && tms - V.enterAt < 420 && !FAST && !reduceMotion) {
        // Step up from behind the counter.
        const k = (tms - V.enterAt) / 420;
        extra += ` translateY(${(1 - k) * (1 - k) * L.customer.h * 0.35}px)`;
      }
      if (hold && hold.ev.kind !== 'right' && tms - hold.at < 400 && !reduceMotion) extra += ` rotate(${Math.sin((tms - hold.at) / 30) * 2}deg)`;
      const spot = { ...L.customer };
      if (L.tall && !V.started) {
        const intro = $('#intro');
        spot.h = Math.max(0, Math.min(spot.h, (spot.base - intro.offsetTop - intro.offsetHeight - 8) / WHO[who]));
      }
      custEl.style.opacity = opacity;
      placeActor(custEl, custImg, sprite(who, mood), spot, WHO[who], extra);
    }
    // waiting queue further down the street
    const next = st === 'playing' ? S.orders.slice(S.at + 1, S.at + 3) : [];
    const exchange = V.queueExchange;
    const elapsed = !L.tall && exchange?.at === S.at && next.length === 2 ? tms - exchange.starts : -1;
    const speaker = elapsed >= 0 && elapsed < 2 * QUEUE_LINE_MS ? Math.floor(elapsed / QUEUE_LINE_MS) : -1;
    while (queueEl.children.length < 2) { const d = document.createElement('div'); d.className = 'waiting'; d.append(document.createElement('img')); queueEl.append(d); }
    [...queueEl.children].forEach((d, i) => {
      const o = next[i];
      d.hidden = !o;
      if (!o) return;
      const bob = reduceMotion ? 0 : Math.sin(tms / 400 + i * 2) * 2;
      const turn = speaker !== -1 && i === 1 ? 'scaleX(-1)' : '';
      const nod = i === speaker && !reduceMotion ? Math.sin(Math.PI * (elapsed % QUEUE_LINE_MS) / QUEUE_LINE_MS) * 6 : 0;
      placeActor(d, d.firstChild, sprite(o.who, 'idle'), L.queue[i], WHO[o.who], `translateY(${bob}px) rotate(${i === 0 ? nod : -nod}deg) ${turn}`);
    });
    queueLine.hidden = speaker === -1;
    if (speaker !== -1) {
      const line = t(speaker === 0 ? 'queue.seal' : 'queue.reply');
      if (queueLine.textContent !== line) queueLine.textContent = line;
      const actor = queueEl.children[speaker];
      queueLine.style.left = `${L.queue[speaker].cx}px`;
      queueLine.style.top = `${actor.offsetTop - queueLine.offsetHeight - 10}px`;
    }
  }

  function renderIncense(S) {
    const inc = $('#bubble .incense');
    const frac = K.api.status() === 'playing' ? Math.max(0, S.patience) / S.patienceMax : 0;
    inc.querySelector('i').style.width = `${frac * 100}%`;
    inc.classList.toggle('low', frac <= 0.34);
    const r = inc.getBoundingClientRect();
    V.ember = r.width && !$('#bubble').hidden ? { x: r.left + r.width * frac, y: r.top } : null;
  }

  function placeBubble() {
    const bubble = $('#bubble');
    if (L.tall) {
      placePhoneCopy(bubble);
      return;
    }
    if (bubble.hidden) { tuckSigns(null); return; }
    const r = custEl.getBoundingClientRect();
    const bw = bubble.offsetWidth, bh = bubble.offsetHeight;
    const x = Math.min(L.W - bw - 12, r.left + r.width * 0.82);
    let y = Math.max(L.H * 0.12, r.top + r.height * 0.04);
    const intro = $('#intro');
    if (!intro.hidden) { const ir = intro.getBoundingClientRect(); if (x < ir.right + 8 && x + bw > ir.left - 8) y = Math.max(y, ir.bottom + 10); }
    y = Math.min(y, L.counterTop - bh - 6);
    bubble.style.left = `${x}px`; bubble.style.top = `${y}px`;
    bubble.classList.add('tail-left');
    tuckSigns({ left: x, top: y, right: x + bw, bottom: y + bh });
  }

  function placePhoneCopy(bubble) {
    bubble.classList.add('tail-left');
    bubble.style.left = '';
    const notes = [bubble, $('#prompts .scene-prompt'), $('#ruling')].filter((el) => el && !el.hidden);
    if (!notes.length) { tuckSigns(null); return; }
    const x = notes[0].offsetLeft;
    const gap = 8;
    let top = 0;
    for (const el of [$('#intro'), $('#hud'), $('#phaseTag'), $('#corner')]) {
      if (el.hidden || !el.offsetHeight) continue;
      const r = el.getBoundingClientRect();
      if (r.right > x - gap) top = Math.max(top, r.bottom + gap);
    }
    const actor = custImg.getBoundingClientRect();
    const head = actor.height ? actor.top + actor.height * 0.22 : L.counterTop;
    const height = notes.reduce((sum, el) => sum + el.offsetHeight, gap * (notes.length - 1));
    let y = Math.max(top, Math.min(head - 28, L.counterTop - gap - height));
    for (const el of notes) {
      el.style.top = `${y}px`;
      y += el.offsetHeight + gap;
    }
    if (!bubble.hidden) {
      const r = bubble.getBoundingClientRect();
      const tail = Math.max(9, Math.min(r.height - 23, head - r.top - 7));
      bubble.style.setProperty('--tail-y', `${tail}px`);
      tuckSigns(r);
    } else {
      tuckSigns(null);
    }
  }
  // A hung sign the speech scroll would half-cover is hidden behind it rather than shown clipped.
  function tuckSigns(box) {
    document.querySelectorAll('#signs .sign').forEach((el) => {
      const r = el.getBoundingClientRect();
      el.classList.toggle('under', !!box && r.left < box.right + 4 && r.right > box.left - 4 && r.top < box.bottom + 4 && r.bottom > box.top - 4);
    });
  }

  // ---------- main render ----------
  function render() {
    const S = K.S;
    document.documentElement.lang = lang;
    renderRacks(S); renderPaper(S); renderBubble(S); renderHud(S); renderIntro(S);
    renderSigns(S); renderEnd(S); renderRuling();
    renderActors(S, now());
    if (!L.tall) placeBubble();
    renderPrompts(S);
    if (L.tall) placeBubble();
    renderIncense(S);
    document.title = `${t('title')}`;
    $('#world').setAttribute('aria-label', t('aria.stage'));
  }

  // ---------- ceremonies ----------
  function ceremony(act) {
    const S = K.S;
    const evs = S.events || [];
    if (act && !act.idle && act.slot) {
      A.play('pick');
      const r = $('#paper').querySelector(`.slot.${act.slot}`).getBoundingClientRect();
      burst(r.left + r.width / 2, r.top + r.height / 2, 14, 'ink');
      ripple(r.left + r.width / 2, r.top + r.height / 2, r.width * 0.7, '38,34,31');
      V.ruling = null;
    }
    if (act && act.id === 'clear') {
      A.play('clear'); V.ruling = null;
      const pr = $('#paper').getBoundingClientRect();
      ripple(pr.left + pr.width * 0.3, pr.top + pr.height * 0.45, pr.width * 0.5, '140,135,124');
      ripple(pr.left + pr.width * 0.7, pr.top + pr.height * 0.45, pr.width * 0.5, '140,135,124');
      burst(pr.left + pr.width / 2, pr.top + pr.height / 2, 12, 'smoke');
    }
    if (act && act.idle && V.started) A.play('grind');
    for (const ev of evs) {
      const tms = now();
      const dur = FAST ? 0 : ev.kind === 'right' ? 1500 : 1300;
      V.hold = { ev, at: tms, until: tms + dur, exitAt: K.S.at !== V.prevAt || K.api.status() !== 'playing' ? tms + dur - 420 : Infinity };
      V.ruling = { kind: ev.kind, ev, sw: ev.kind === 'right' ? (window.GAME_RULES.SW || {})[ev.made] : null };
      const pr = $('#paper').getBoundingClientRect();
      const cx = pr.left + pr.width / 2, cy = pr.top + pr.height / 2;
      if (ev.kind === 'right') {
        if (!FAST && S.served === 1) V.queueExchange = { at: S.at, starts: tms + 1080 };
        A.play('brush');
        setTimeout(() => { A.play('stamp'); V.shake = 1; V.hitstop = tms + 520 + 70; burst(cx + pr.width * 0.3, cy + pr.height * 0.25, 26, 'seal'); }, FAST ? 0 : 520);
        setTimeout(() => { A.play('coins'); burst(cx, cy - pr.height * 0.3, 14, 'coin'); }, FAST ? 0 : 760);
        V.hero = 'stamp'; V.heroUntil = tms + 1800;
      } else if (ev.kind === 'wrong') {
        A.play('brush'); setTimeout(() => A.play('wrong'), FAST ? 0 : 450);
        V.hero = 'dismay'; V.heroUntil = tms + 1800; V.shake = 0.5;
      } else if (ev.kind === 'fake') {
        A.play('splat'); burst(cx, cy, 30, 'ink'); V.shake = 0.7;
        V.hero = 'dismay'; V.heroUntil = tms + 1800;
      } else if (ev.kind === 'walkout') {
        A.play('walk'); V.hero = 'dismay'; V.heroUntil = tms + 1500;
      }
      if (ev.cost) {
        const lan = $('#lanterns').children[Math.max(0, S.lanterns)];
        if (lan) { const lr = lan.getBoundingClientRect(); burst(lr.left + lr.width / 2, lr.top, 10, 'smoke'); }
      }
    }
    if (FAST) V.hold = null;
    const st = K.api.status();
    if (st !== 'playing' && !V.ended) {
      V.ended = true;
      setTimeout(() => A.play(st === 'won' ? 'win' : 'lose'), FAST ? 0 : 1300);
    }
    if (K.api.phase() === 'evening' && act && !V.eveningTold && R.target(S) && S.orders[S.at].beat === 3 && evs.length === 0 && !act.idle) V.eveningTold = true;
  }

  // The view follows the last kernel event of each JS task. A search agent's thousands of
  // step/restore calls in one task then cost one render, not a layout pass per call; a player's
  // click is its own task, so it still renders before control returns.
  let pending = null;
  function flush() {
    const { ev, act } = pending; pending = null;
    if (ev === 'reset' || ev === 'restore') {
      V.hold = null; V.ruling = null; V.queueExchange = null;
      V.ended = K.api.status() !== 'playing'; V.enterAt = now(); V.shownSigns = K.S.signs?.length || 0;
    }
    if (ev === 'step') {
      if (!V.started) V.started = true;
      const prevAt = V.prevAt;
      ceremony(act);
      if (K.S.at !== prevAt) V.enterAt = (V.hold ? V.hold.until : now());
    }
    V.prevAt = K.S.at;
    render();
  }
  K.on((ev, act) => {
    if (!pending) queueMicrotask(flush);
    pending = { ev, act };
  });

  // ---------- input ----------
  document.body.addEventListener('click', (e) => {
    A.unlock();
    const el = e.target.closest('[data-ga-action]');
    if (!el) return;
    K.api.step(el.getAttribute('data-ga-action'));
  });
  addEventListener('keydown', (e) => {
    if ((e.key === ' ' || e.key === 'Enter') && document.activeElement?.closest('button')) return;
    if (e.key === ' ') { e.preventDefault(); K.api.step('wait'); }
    if (e.key === 'Backspace' || e.key === 'Escape') K.api.step('clear');
    const n = Number(e.key);
    if (n >= 1 && n <= 9) {
      const tiles = [...document.querySelectorAll('.tile[data-ga-action]')];
      if (tiles[n - 1]) K.api.step(tiles[n - 1].getAttribute('data-ga-action'));
    }
  });
  $('#langBtn').addEventListener('click', () => {
    lang = nextLang();
    const u = new URL(location.href); u.searchParams.set('lang', lang); history.replaceState(null, '', u);
    document.querySelectorAll('.tiles').forEach((b) => { b.dataset.key = ''; });
    render();
  });
  $('#muteBtn').addEventListener('click', () => { A.setMuted(!A.muted); render(); });
  $('#againBtn').addEventListener('click', () => newDay(V.seed + 1));
  $('#harderBtn').addEventListener('click', () => { V.tier = Math.min(3, K.S.difficulty + 1); newDay(V.seed + 1); });
  $('#copyBtn').addEventListener('click', async () => {
    const S = K.S;
    const text = t('share', { served: S.served, orders: S.orders.length, coins: S.coins, signs: S.orders.map((o) => (S.signs.some((s) => s.c === o.c) ? o.c : '□')).join('') });
    try { await navigator.clipboard.writeText(text); $('#copyBtn').textContent = t('end.copied'); } catch { $('#copyBtn').textContent = text; }
  });

  function newDay(seed) {
    V.seed = seed;
    K.api.reset(seed);
    if (V.tier !== 1) { K.def.env.setup(K.S, { spec: { difficulty: V.tier } }); }
    V.started = V.tier !== 1 || seed !== (Number(params.get('seed')) || 1) ? V.started : V.started;
    V.prevAt = K.S.at; V.eveningTold = false;
    render();
  }

  // ---------- frame loop ----------
  let last = now();
  function frame(tms) {
    const dt = Math.min(50, tms - last); last = tms;
    const S = K.S;
    if (V.hold && tms > V.hold.until) { V.hold = null; render(); }
    if (tms < V.hitstop) { requestAnimationFrame(frame); return; }
    renderActors(S, tms);
    if (V.hold || tms - V.enterAt < 500) { placeBubble(); renderIncense(S); }
    const hs = heroImg();
    if (hs !== V.heroSrc) { V.heroSrc = hs; $('#portrait img').src = hs; }
    if (V.shake > 0) {
      const a = reduceMotion ? 0 : V.shake * 8;
      $('#world').style.transform = `translate(${(rnd() - 0.5) * a}px, ${(rnd() - 0.5) * a}px)`;
      V.shake = Math.max(0, V.shake - dt / 260);
      if (!V.shake) $('#world').style.transform = '';
    }
    drawParticles(dt, tms);
    // Idle motion is a pure function of frame time (CSS loops would run on wall time, outside the game clock).
    if (!reduceMotion) {
      document.querySelectorAll('#signs .sign').forEach((el, i) => { el.style.transform = `rotate(${(Math.sin(tms / 1080 + i * 1.3) * 1.2).toFixed(3)}deg)`; });
      document.querySelectorAll('#prompts [data-ga-prompt]').forEach((el) => { el.style.transform = `translateY(${(-2.5 - Math.sin(tms / 380) * 2.5).toFixed(2)}px)`; });
      $('#bubble .incense').style.setProperty('--level', (1.17 + Math.sin(tms / 320) * 0.17).toFixed(3));
    }
    requestAnimationFrame(frame);
  }

  // ---------- boot ----------
  window.GAME_RULES.SW = null;
  fetch('data/lexicon.json').then((r) => r.json()).then((j) => { window.GAME_RULES.SW = j.shuowen; }).catch(() => {});
  addEventListener('resize', () => { layout(); document.querySelectorAll('.tiles').forEach((b) => { b.dataset.key = ''; }); $('#signs').dataset.key = ''; render(); });
  layout();
  K.api.reset(V.seed);
  if (V.tier !== 1) K.def.env.setup(K.S, { spec: { difficulty: V.tier } });
  V.prevAt = K.S.at;
  window.__GA__ = K.api;
  render();
  if (document.fonts) document.fonts.ready.then(() => render());
  requestAnimationFrame(frame);
})();
