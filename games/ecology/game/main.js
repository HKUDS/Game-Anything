// Ten Winters — view glue: HUD, action tags on world objects, speech, coach, endings and the life witness.
// Rules decide everything; this file only reads state and calls the same step() the agents use.
(async function () {
  const T = await window.GAI18n;
  const t = (key, vars) => T.t(key, vars);
  const R = window.GAME_RULES;
  const K = window.GAKernel(R);
  const params = new URLSearchParams(location.search);
  const FAST = params.has('fast');
  const base = new URL('.', document.currentScript?.src || location.href).href;
  const $ = (id) => document.getElementById(id);
  const canvas = $('stage'), hotspots = $('hotspots'), bubbles = $('bubbles'), coach = $('coach');
  // Fonts first: tags, bubbles and the canvas legend are measured and drawn with the display face.
  const fontWait = Promise.all([document.fonts.load('600 16px Fraunces'), document.fonts.ready]).catch(() => {});
  const images = await window.GAScene.loadImages(base);
  await Promise.race([fontWait, new Promise((done) => setTimeout(done, 4000))]);
  const scene = window.GAScene.create(canvas, images, t);
  const audio = window.GAAudio;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  // ---- view-only state (never read by rules) ----
  const view = { poses: { warden: 'idle', mira: 'idle', boone: 'idle' }, poseAt: {}, rev: { warden: 0, mira: 0, boone: 0 },
    act: { warden: null, mira: null, boone: null }, touched: null, painted: {}, speechId: 0, lastSeed: 1 };
  const POSE_MS = 1500;
  function cue(id, pose, action) {
    view.poses[id] = pose; view.poseAt[id] = window.GAPlayTime(); view.rev[id] += 1; view.act[id] = action;
  }

  const ICON = { 'cull-deer': 'deer-leap', 'cull-wolf': 'wolf-trot', 'release-wolf': 'crate-open', 'feed-deer': 'haybale', 'restore-meadow': 'saplings' };
  const OBJECT = { 'cull-deer': 'herd', 'cull-wolf': 'pack', 'release-wolf': 'crate', 'feed-deer': 'barn', 'restore-meadow': 'saplings' };
  const METERS = [['deer', 14, 30], ['wolves', 1, 3], ['meadow', 24, 34]];

  const S = () => K.S;
  const total = () => S().years * 2;
  function projection() {
    if (K.api.status() !== 'playing') return null;
    return R.season(S());
  }

  // ---- HUD ----
  function hud() {
    const s = S();
    // After the last season the calendar stays on the final autumn it just played.
    const shown = Math.min(s.clock, total() - 1);
    $('year').textContent = t('year', { year: Math.floor(shown / 2) + 1 });
    $('season').textContent = t(shown % 2 ? 'season.autumn' : 'season.spring');
    const w = s.weather[shown];
    $('forecast').textContent = t(w.dry ? 'forecast.dry' : w.snow ? `forecast.snow${w.snow}` : w.grow >= 1.1 ? 'forecast.lush' : 'forecast.mild');
    const next = projection();
    for (const [key, floor, watch] of METERS) {
      const el = $(`m-${key}`);
      el.querySelector('.val').textContent = String(s[key]);
      const after = next ? next[key] : s[key];
      const level = next && after <= floor ? 'danger' : next && (after <= watch || s[key] <= watch) ? 'caution' : 'ok';
      el.dataset.gaLevel = level;
      const warn = el.querySelector('.warn');
      warn.hidden = level === 'ok';
      warn.title = level === 'danger' ? t(`warn.${key}`) : t('warn.watch');
    }
    $('m-deer').querySelector('.feeds').textContent = t('meter.feeds', { n: R.deerCap(s.meadow) });
    $('days').innerHTML = `<span>${t('days')}</span> ${'<i></i>'.repeat(s.ap)}${'<i class="spent"></i>'.repeat(Math.max(0, 2 - s.ap))}`;
    $('mute').textContent = t(audio.on ? 'sound.on' : 'sound.off');
    $('goal').hidden = s.clock >= 2 && K.api.status() === 'playing';
    $('goal').style.top = `${Math.ceil($('hud').getBoundingClientRect().bottom) + 4}px`;
  }

  // ---- action tags on world objects ----
  function tagAnchor(id, L) {
    const u = L.u;
    if (id === 'cull-deer') return { x: L.herd.x - L.herd.rx * 0.35, y: L.herd.y - L.herd.ry - 92 * u };
    if (id === 'cull-wolf') return { x: L.pack.x, y: L.pack.y - (L.wide ? 92 : 80) * u };
    if (id === 'release-wolf') return { x: L.crate.x, y: L.crate.y - 105 * u };
    if (id === 'feed-deer') return { x: L.barn.x, y: L.barn.y - 170 * u };
    if (id === 'restore-meadow') return { x: L.saplings.x, y: L.saplings.y - 112 * u };
    return { x: L.W / 2, y: L.H / 2 };
  }
  function preview(id) {
    const d = R.effect(S(), id);
    const parts = Object.entries(d).filter(([, n]) => n).map(([key, n]) =>
      `<b data-ga-delta="${key}" data-ga-value="${n}" class="${n < 0 ? 'minus' : ''}">${n < 0 ? '−' : '+'}${Math.abs(n)}</b>` +
      ` <span class="unit">${t(`meter.${key}`)}</span>`);
    if (id === 'feed-deer') parts.push(`<span class="unit">${t('act.hay')}</span>`);
    return parts.join(' ');
  }
  // Icons are baked once to small canvases, so updates never rescale full sprites.
  const THUMB_CANVAS = {};
  function thumbCanvas(name) {
    if (THUMB_CANVAS[name]) return THUMB_CANVAS[name];
    const s = images[name], c = document.createElement('canvas');
    c.width = c.height = 120; // sharp at 3x pixel density for the largest icon size
    if (s) {
      const k = Math.min(120 / s.w, 120 / s.h);
      c.getContext('2d').drawImage(s.img, s.pad, s.pad, s.w, s.h, (120 - s.w * k) / 2, (120 - s.h * k) / 2, s.w * k, s.h * k);
    }
    return (THUMB_CANVAS[name] = c);
  }
  // HUD meter icons are canvas copies of the sprites (no inline background images).
  for (const [cls, name] of [['deer', 'deer-stand'], ['wolf', 'wolf-howl'], ['grass', 'saplings']]) {
    for (const el of document.querySelectorAll(`i.ico-${cls}`)) {
      const c = copyCanvas(thumbCanvas(name), `ico ico-${cls}`);
      c.dataset.icon = el.dataset.icon;
      el.replaceWith(c);
    }
  }

  // Tags are kept and updated in place (rebuilding the button under the pointer stalls the next frame).
  function tags() {
    const L = scene.layout();
    const playing = K.api.status() === 'playing';
    const legal = playing ? K.api.legalActions() : [];
    const keep = new Set(legal.map((a) => a.id));
    for (const el of [...hotspots.children, ...$('dock').children]) if (!keep.has(el.dataset.gaAction)) el.remove();
    for (const a of legal) {
      const parent = a.idle ? $('dock') : hotspots;
      let b = parent.querySelector(`[data-ga-action="${a.id}"]`);
      if (!b) {
        b = document.createElement('button');
        b.type = 'button';
        b.dataset.gaAction = a.id;
        if (!a.idle) { b.className = 'tag'; b.dataset.gaWorldObject = OBJECT[a.id]; }
        parent.append(b);
      }
      b.classList.remove('pressed');
      let html;
      if (a.idle) {
        const next = projection();
        html = `<span>${t('act.end-season')}</span><small>${t('act.next')}: ${t('meter.deer')} ${next.deer} · ${t('meter.wolves')} ${next.wolves} · ${t('meter.meadow')} ${next.meadow}</small>`;
      } else {
        html = `<i class="ico"></i>` +
          `<span class="label">${t(`act.${a.id}`)}</span>` +
          `<span class="meta"><span data-ga-preview>${preview(a.id)}</span><span class="limit" data-ga-limit="1/1">1/1</span></span>`;
        const at = tagAnchor(a.id, L);
        b.style.left = `${at.x}px`; b.style.top = `${at.y}px`;
      }
      if (b.gaHtml !== html) {
        b.innerHTML = html; b.gaHtml = html;
        b.querySelector('.ico')?.replaceWith(copyCanvas(thumbCanvas(ICON[a.id]), 'ico'));
      }
    }
    if (playing) fit();
  }
  // Keep every tag on screen, clear of the band, the dock and each other.
  function fit() {
    const band = $('hud').getBoundingClientRect().bottom + 6;
    const goal = $('goal').hidden ? null : $('goal').getBoundingClientRect();
    const dock = $('dock').getBoundingClientRect();
    const placed = [];
    // Hard obstacles (other controls, the goal note, the ribbon) are never covered; soft ones (speech room,
    // live bubbles, the cast) are avoided when the valley has room and given up before two controls touch.
    const hard = [], cast = [], faces = [], blockers = [...bubbles.querySelectorAll('.bubble')].map((el) => el.getBoundingClientRect());
    if (goal) hard.push(goal);
    if (dock.width) hard.push({ left: dock.left - 4, right: dock.right + 4, top: dock.top - 4, bottom: dock.bottom + 4 });
    // The census ribbon is painted on the canvas, so it is not a DOM box; keep tags off it too.
    if (ribbonShown()) {
      const c = scene.layout().chart;
      hard.push({ left: c.x - c.w / 2, right: c.x + c.w / 2, top: c.y - c.h / 2 - 4, bottom: c.y + c.h / 2 + 4 });
    }
    // Above each cast member's head is kept for their speech, so a tag never sits where a bubble will appear.
    const L = scene.layout(), talk = Math.min(innerWidth * 0.46, 280);
    for (const id of ['warden', 'mira', 'boone']) {
      const head = L[id].y - scene.castHeight(id);
      const x = Math.max(talk / 2 + 8, Math.min(innerWidth - talk / 2 - 8, L[id].x));
      blockers.push({ left: x - talk / 2, right: x + talk / 2, top: head - 62, bottom: head + 4 });
      const h = scene.castHeight(id);
      // The figure and its face as painted (standing height, so a hop does not move them): the same boxes the
      // art stage reports. Before the first paint, the layout's estimate stands in.
      const p = view.painted[id];
      const fx = p ? p.x : L[id].x, fy = p ? p.y + (p.hop || 0) : head, fh = p ? p.h : h, fw = p ? p.w : h * 0.56;
      cast.push({ left: fx - fw / 2, right: fx + fw / 2, top: fy, bottom: fy + fh });
      faces.push({ left: fx - fh * 0.14 - 4, right: fx + fh * 0.14 + 4, top: fy - 4, bottom: fy + fh * 0.25 + 4 });
    }
    // Each tag stays at its anchor when that spot is clear; otherwise it takes the best-ranked spot on widening
    // rings around the anchor, or anywhere in the valley when no ring has a clear spot.
    const area = (o, l, r, t, b) => Math.max(0, Math.min(r, o.right) - Math.max(l, o.left)) * Math.max(0, Math.min(b, o.bottom) - Math.max(t, o.top));
    const STEPS = [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]];
    for (const el of hotspots.querySelectorAll('.tag')) {
      const r = el.getBoundingClientRect();
      const x0 = parseFloat(el.style.left), y0 = parseFloat(el.style.top);
      const cx = (x) => Math.max(r.width / 2 + 10, Math.min(innerWidth - r.width / 2 - 10, x));
      const cy = (y) => Math.max(band + r.height / 2, Math.min(innerHeight - r.height / 2 - 10, y));
      const overlap = (x, y, boxes) => boxes.reduce((sum, o) =>
        sum + area(o, x - r.width / 2 - 6, x + r.width / 2 + 6, y - r.height / 2 - 6, y + r.height / 2 + 6), 0);
      // One ranking for every candidate. In order: never lie on another control, keep faces clear, keep the
      // cast clear, keep the full margin between controls, keep the speech room clear, stay near the anchor.
      const firm = [...placed, ...hard];
      // Placed controls reserve 4px. Reserve another 5px here so fractional
      // positions still leave at least 8px between touch targets.
      const touch = (x, y) => firm.reduce((sum, o) => sum + area(o, x - r.width / 2 - 5, x + r.width / 2 + 5, y - r.height / 2 - 5, y + r.height / 2 + 5), 0);
      const score = (x, y) => [touch(x, y), overlap(x, y, faces), overlap(x, y, cast), overlap(x, y, firm), overlap(x, y, blockers), Math.hypot(x - x0, y - y0)];
      const better = (a, b) => a.reduce((d, v, k) => d || v - b[k], 0) < 0;
      const clear = (s) => s.slice(0, 5).every((v) => v === 0);
      let best = null, top = null;
      const consider = (x, y) => { const s = score(x, y); if (!top || better(s, top)) { top = s; best = { x, y }; } };
      // Widening rings around the anchor first; the first ring with a completely clear spot ends the search.
      for (let ring = 0; ring <= 14 && !(top && clear(top)); ring++) {
        for (const [dx, dy] of ring ? STEPS : [[0, 0]]) consider(cx(x0 + dx * ring * 22), cy(y0 + dy * ring * 16));
      }
      // No clear spot near the anchor: scan the whole valley with the same ranking.
      if (!clear(top)) {
        for (let y = cy(-Infinity); y <= cy(Infinity); y += 8) {
          for (let x = cx(-Infinity); x <= cx(Infinity); x += 11) consider(x, y);
        }
      }
      el.style.left = `${best.x}px`; el.style.top = `${best.y}px`;
      placed.push({ left: best.x - r.width / 2 - 4, right: best.x + r.width / 2 + 4, top: best.y - r.height / 2 - 4, bottom: best.y + r.height / 2 + 4 });
    }
  }

  // ---- speech ----
  const slots = new Map();
  function say(speaker, to, key, kind, exchange, ms) {
    slots.set(speaker, { speaker, to, text: t(key), key, kind, exchange, until: window.GAPlayTime() + ms, id: `l${++view.speechId}` });
  }
  const PORTRAIT = { warden: 'warden-calm', mira: 'mira-explain', boone: 'boone-cross' };
  // Small head crops baked once, so a new bubble never decodes a full-size sprite on the click frame.
  const FACE = {};
  for (const [who, name] of Object.entries(PORTRAIT)) {
    const s = images[name];
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    if (s) c.getContext('2d').drawImage(s.img, s.pad, s.pad + s.h * 0.01, s.w, s.w, 0, 0, 128, 128);
    FACE[who] = c;
  }
  // Copies are drawn synchronously, so a new bubble or tag never waits on an image decode.
  function copyCanvas(src, cls) {
    const c = document.createElement('canvas');
    c.width = src.width; c.height = src.height;
    c.getContext('2d').drawImage(src, 0, 0);
    if (cls) c.className = cls;
    c.setAttribute('aria-hidden', 'true');
    return c;
  }
  function speech(now) {
    for (const [k, line] of slots) if (line.until < now) slots.delete(k);
    const have = new Set();
    // Action tags are placed first (fit), so words never sit on a control; bubbles stack around them.
    // Bubbles stack around action tags when there is sky to spare; tags also paint above bubbles, so a control is never hidden.
    const tagBoxes = [...hotspots.querySelectorAll('.tag')].map((el) => el.getBoundingClientRect());
    const placed = [];
    // While the end card is open it is an obstacle too: a bubble moves beside it, or hides when its speaker stands behind it.
    const card = $('ending').hidden ? null : $('ending').querySelector('.card')?.getBoundingClientRect();
    const order = ['warden', 'mira', 'boone'];
    for (const line of [...slots.values()].sort((a, b) => order.indexOf(a.speaker) - order.indexOf(b.speaker))) {
      const head = view.painted[line.speaker];
      if (!head) continue;
      have.add(line.id);
      let el = bubbles.querySelector(`[data-ga-life-speech="${line.id}"]`);
      if (!el) {
        el = document.createElement('div');
        el.className = `bubble ${line.speaker}`;
        el.setAttribute('aria-live', 'polite');
        Object.assign(el.dataset, { gaLifeSpeech: line.id, speaker: line.speaker, recipient: line.to, kind: line.kind });
        if (line.exchange) el.dataset.exchange = line.exchange;
        el.innerHTML = '<span data-ga-life-line></span>';
        el.prepend(copyCanvas(FACE[line.speaker], 'face'));
        bubbles.append(el);
      }
      el.hidden = false; // measured visible every frame; hidden again below only if it would sit under the end card
      const text = el.querySelector('[data-ga-life-line]');
      if (text.textContent !== t(line.key) || el.gaWidth !== innerWidth) {
        text.textContent = t(line.key);
        el.style.width = '';
        el.gaWidth = innerWidth; el.gaRoom = '';
      }
      // A bubble stays clear of the other cast members' faces: it narrows to the room beside them,
      // and only when that room is too small does it rise above them.
      const room = (top, bottom) => {
        let lo = 8, hi = innerWidth - 8, lift = 0;
        for (const [id, p] of Object.entries(view.painted)) {
          if (id === line.speaker || !p) continue;
          const at = p.y + (p.hop || 0); // standing head height, so a hop does not reflow the bubble
          const face = { left: p.x - p.h * 0.16 - 6, right: p.x + p.h * 0.16 + 6, top: at - 16, bottom: at + p.h * 0.27 + 6 };
          if (face.bottom < top || face.top > bottom) continue;
          if (p.x > head.x) hi = Math.min(hi, face.left); else lo = Math.max(lo, face.right);
          lift = Math.max(lift, bottom - face.top);
        }
        if (card && card.top < bottom && card.bottom > top) {
          if (head.x >= card.right) lo = Math.max(lo, card.right + 8);
          else if (head.x <= card.left) hi = Math.min(hi, card.left - 8);
        }
        return { lo, hi, lift };
      };
      let y = head.y - 4;
      let r = room(y - el.offsetHeight, y);
      const want = r.hi - r.lo < el.offsetWidth - 1 ? (r.hi - r.lo >= 132 ? `${Math.floor(r.hi - r.lo)}px` : 'lift') : el.gaRoom;
      if (want !== el.gaRoom) {
        el.style.width = want === 'lift' ? '' : want;
        el.gaRoom = want;
      }
      r = room(y - el.offsetHeight, y);
      if (el.gaRoom === 'lift' || r.hi - r.lo < el.offsetWidth - 1) {
        y -= r.lift;
        r = { lo: 8, hi: innerWidth - 8 };
      }
      const ceiling = Math.max($('hud').getBoundingClientRect().bottom, $('goal').hidden ? 0 : $('goal').getBoundingClientRect().bottom) + 6;
      const w = el.offsetWidth, bh = el.offsetHeight;
      const cx = Math.max(r.lo + w / 2, Math.min(r.hi - w / 2, head.x));
      // Then it stacks above anything already placed instead of covering its words; if that would run into
      // the band or the goal note, it skips the tags (which paint on top) and only clears other bubbles.
      const stack = (from, boxes) => {
        let at = from;
        for (let k = 0; k <= boxes.length; k++) {
          const o = boxes.find((q) => cx - w / 2 < q.right + 4 && cx + w / 2 > q.left - 4 && at - bh < q.bottom + 4 && at > q.top - 4);
          if (!o) break;
          at = o.top - 6;
        }
        return at;
      };
      const clear = stack(y, [...tagBoxes, ...placed]);
      y = clear - bh >= ceiling ? clear : Math.max(stack(y, placed), ceiling + bh);
      const under = card && cx - w / 2 < card.right && cx + w / 2 > card.left && y - bh < card.bottom && y > card.top;
      el.hidden = !!under;
      if (under) continue;
      placed.push({ left: cx - w / 2, right: cx + w / 2, top: y - bh, bottom: y });
      el.style.left = `${cx}px`;
      el.style.top = `${y}px`;
      el.style.setProperty('--tail', `${Math.max(-w / 2 + 14, Math.min(w / 2 - 14, head.x - cx))}px`);
    }
    for (const el of bubbles.querySelectorAll('.bubble')) if (!have.has(el.dataset.gaLifeSpeech)) el.remove();
  }

  // ---- first-minute coach ----
  function coachUpdate() {
    coach.replaceChildren();
    const s = S();
    if (s.clock !== 0 || K.api.status() !== 'playing' || !view.fresh) return;
    const pin = (attr, key, id, text) => {
      const target = hotspots.querySelector(`[data-ga-action="${id}"]`) || $('dock').querySelector(`[data-ga-action="${id}"]`);
      let r = target?.getBoundingClientRect();
      if (!r && id === 'goal' && !$('goal').hidden) r = $('goal').getBoundingClientRect();
      if (!r) return null;
      const el = document.createElement('p');
      el.className = `coach${attr === 'gaConfirmed' ? ' done' : ''}`;
      el.dataset[attr] = key;
      el.textContent = text;
      coach.append(el);
      // Below its target if there is room, else above; and never on top of another action tag.
      const w = el.offsetWidth, h = el.offsetHeight;
      const x = Math.max(w / 2 + 8, Math.min(innerWidth - w / 2 - 8, r.left + r.width / 2));
      const others = [...hotspots.querySelectorAll('.tag'), ...coach.querySelectorAll('.coach')]
        .filter((o) => o !== el).map((o) => o.getBoundingClientRect());
      const hits = (cx, top) => others.some((o) => cx - w / 2 < o.right + 4 && cx + w / 2 > o.left - 4 && top < o.bottom + 4 && top + h > o.top - 4);
      const floor = Math.max($('hud').getBoundingClientRect().bottom, $('goal').hidden ? 0 : $('goal').getBoundingClientRect().bottom) + 4;
      const below = r.bottom + 8;
      // Nearest free spot: just below or above the target, or under another tag, at the anchor or against either edge.
      const tops = [below, r.top - 8 - h, ...others.map((o) => o.bottom + 8)]
        .filter((at) => at >= floor && at + h < innerHeight - 70).sort((a, b) => Math.abs(a - below) - Math.abs(b - below));
      const xs = [x, w / 2 + 8, innerWidth - w / 2 - 8];
      let spot = null;
      for (const at of tops) { const cx = xs.find((c) => !hits(c, at)); if (cx !== undefined) { spot = [cx, at]; break; } }
      const [left, top] = spot ?? [x, tops[0] ?? below];
      el.style.left = `${left}px`;
      el.style.top = `${top}px`;
      return el;
    };
    const used = s.used;
    if (!used.includes('cull-deer') && s.ap > 0) { pin('gaPrompt', 'cull-deer', 'cull-deer', t('prompt.cull-deer')); return; }
    if (used.includes('cull-deer')) pin('gaConfirmed', 'cull-deer', 'cull-deer', t('confirmed.cull-deer', { n: view.firstCull })) ||
      pin('gaConfirmed', 'cull-deer', 'goal', t('confirmed.cull-deer', { n: view.firstCull }));
    if (s.ap > 0 && !used.includes('restore-meadow') && hotspots.querySelector('[data-ga-action="restore-meadow"]')) pin('gaPrompt', 'restore-meadow', 'restore-meadow', t('prompt.restore-meadow'));
    else pin('gaPrompt', 'end-season', 'end-season', t('prompt.end-season'));
  }

  // ---- ending ----
  function ending() {
    const st = K.api.status(), s = S();
    const box = $('ending');
    if (st === 'playing') { box.hidden = true; return; }
    box.hidden = false;
    box.className = st;
    $('end-title').textContent = t(st === 'won' ? 'end.won' : 'end.lost');
    const cause = $('end-cause');
    cause.hidden = st !== 'lost';
    cause.dataset.gaCause = s.cause || '';
    cause.textContent = st === 'lost' ? t(`cause.${s.cause}`) : '';
    $('end-lasted').textContent = t('end.lasted', { n: s.clock, total: total() });
    chart($('end-chart'), s);
  }
  function chart(c, s) {
    // Drawn in 560 × 200 layout units on a backing store at the screen's pixel density.
    const W = 560, H = 200, pad = 18, d = Math.min(3, window.devicePixelRatio || 1);
    if (c.width !== Math.round(W * d)) { c.width = Math.round(W * d); c.height = Math.round(H * d); }
    const g = c.getContext('2d');
    g.setTransform(d, 0, 0, d, 0, 0);
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#f6eedd'; g.fillRect(0, 0, W, H);
    const top = Math.max(120, ...s.history.map(([d, w]) => Math.max(d, w * 10)));
    const n = total();
    const px = (i) => pad + ((W - pad * 2) * i) / n, py = (v) => H - pad - ((H - pad * 2) * v) / top;
    g.strokeStyle = 'rgba(70,60,40,.2)';
    for (let i = 0; i <= n; i += 2) { g.beginPath(); g.moveTo(px(i), pad); g.lineTo(px(i), H - pad); g.stroke(); }
    for (const [k, color, scale] of [[2, '#6f8f5a', 1.5], [0, '#c7834b', 1], [1, '#4f5a68', 10]]) {
      g.strokeStyle = color; g.lineWidth = k === 2 ? 2 : 4; g.setLineDash(k === 2 ? [6, 5] : []);
      g.beginPath();
      s.history.forEach((row, i) => (i ? g.lineTo(px(i), py(row[k] * scale)) : g.moveTo(px(i), py(row[k] * scale))));
      g.stroke();
    }
    g.setLineDash([]);
  }

  // ---- view model for the renderer ----
  // The census ribbon never sits under the top band, and waits until the goal note is put away whenever they
  // would share the sky (always on a portrait screen; on a short landscape screen when the note reaches over it).
  function ribbonShown() {
    const L = scene.layout(), c = L.chart;
    const over = (el) => { const g = el.getBoundingClientRect();
      return g.bottom + 4 > c.y - c.h / 2 && g.top < c.y + c.h / 2 && g.right > c.x - c.w / 2 && g.left < c.x + c.w / 2; };
    if ([...$('hud').children].some(over)) return false;
    if ($('goal').hidden) return true;
    return L.wide && !over($('goal'));
  }
  function model() {
    const s = S(), last = s.last;
    return {
      deer: s.deer, wolves: s.wolves, meadow: s.meadow, forage: s.forage, meadowCap: s.meadow * R.P.perMeadow,
      meadowFeeds: R.deerCap(s.meadow), history: s.history, total: total(),
      autumn: s.season === 1, snow: s.weather[Math.min(s.clock, total() - 1)].snow,
      starvedShare: last && s.deer ? last.starved / Math.max(1, s.deer + last.starved) : 0,
      hungry: !!(last && last.wolfLost > last.pups && last.wolfLost >= 2), howl: !!(last && last.pups > 0) || s.used.includes('release-wolf'),
      crateOpen: s.used.includes('release-wolf'), hay: s.fed > 0, ending: K.api.status() === 'playing' ? null : K.api.status(),
      poses: view.poses, poseAt: view.poseAt, touched: reduced.matches ? view.touched : null, fast: FAST,
      ribbon: ribbonShown(),
    };
  }

  // ---- reacting to steps (from clicks, agents and gates alike) ----
  function focusAction() {
    const next = coach.querySelector('[data-ga-prompt]')?.dataset.gaPrompt;
    const target = next && document.querySelector(`[data-ga-action="${next}"]`);
    (target || hotspots.querySelector('button') || $('dock').querySelector('button') || $('again')).focus({ preventScroll: true });
  }
  function refresh() {
    const focused = document.activeElement;
    hud(); tags(); coachUpdate(); ending();
    if (focused?.dataset.gaAction && !focused.isConnected) focusAction();
  }
  addEventListener('ga:run-state', () => {
    if (document.documentElement.dataset.gaState === 'playing' &&
        (document.activeElement === document.body || document.activeElement === $('again'))) focusAction();
  });
  K.on((ev, act) => {
    if (ev === 'reset' || ev === 'restore') {
      slots.clear(); bubbles.replaceChildren();
      for (const id of ['warden', 'mira', 'boone']) { view.poses[id] = 'idle'; view.act[id] = null; }
      view.touched = null;
      view.fresh = ev === 'reset';
      view.firstCull = null;
      refresh();
      return;
    }
    if (ev !== 'step') return;
    const s = S();
    view.touched = OBJECT[act.id] || null;
    if (!act.idle) {
      if (act.id === 'cull-deer' && s.clock === 0 && view.firstCull == null) view.firstCull = s.history.at(-1)[0] - s.deer;
      cue('warden', 'work', act.id);
      say('warden', OBJECT[act.id], `warden.${act.id}`, 'bark', null, 2400);
      const fxName = { 'cull-deer': 'cull', 'cull-wolf': 'wolfout', 'release-wolf': 'release', 'feed-deer': 'hay', 'restore-meadow': 'seed' }[act.id];
      if (!FAST) {
        scene.spawn(fxName);
        const meter = { cull: 'deer', wolfout: 'wolves', release: 'wolves', hay: 'deer', seed: 'meadow' };
        audio.play(fxName === 'wolfout' ? 'cull' : fxName, $('m-' + meter[fxName]));
      }
    } else {
      const st = K.api.status();
      cue('warden', st === 'won' ? 'celebrate' : st === 'lost' ? 'fail' : 'react', act.id);
      const line = s.line.startsWith('lost-') || s.line === 'won' ? s.line : s.line;
      const tense = /warn|lost/.test(line);
      cue('boone', tense ? 'react' : 'work', act.id);
      cue('mira', tense ? 'react' : 'work', act.id);
      const ex = `x${s.clock}`;
      say('boone', 'mira', `talk.${line}.a`, 'exchange', ex, 5200);
      say('mira', 'boone', `talk.${line}.b`, 'exchange', ex, 5200);
      slots.delete('warden');
      if (!FAST) {
        scene.spawn('season');
        if (s.last?.kills > 0) scene.spawn('hunt');
        if (st === 'lost') scene.spawn('collapse');
        if (st === 'playing') audio.play('season');
        else audio.play(st === 'won' ? 'win' : 'lose', $('end-title'));
        if (st === 'playing' && s.last?.pups > 0) setTimeout(() => audio.play('howl'), 500);
        const next = projection();
        if (next && METERS.some(([key, floor]) => next[key] <= floor)) setTimeout(() => audio.play('danger'), 700);
        $('dock').classList.remove('go');
      }
      view.fresh = view.fresh && s.clock === 0;
    }
    refresh();
  });

  // ---- input ----
  // The start panel handles its own click before it reaches the body.
  document.addEventListener('click', (e) => {
    if (!FAST && e.target.closest('[data-ga-ui="start"]')) {
      audio.unlock();
      audio.play('paper', $('m-deer'));
    }
  }, true);
  document.body.addEventListener('click', (e) => {
    audio.unlock();
    const el = e.target.closest('[data-ga-action]');
    if (el) {
      el.classList.add('pressed');
      K.api.step(el.dataset.gaAction);
      return;
    }
    if (e.target.closest('#again')) { view.lastSeed += 1; view.firstCull = null; K.api.reset(view.lastSeed); if (!FAST) audio.play('retry', $('m-deer')); }
    if (e.target.closest('#locale')) { T.set({ en: 'zh-CN', 'zh-CN': 'vi', vi: 'en' }[T.lang]); slots.forEach((line) => { line.text = t(line.key); }); refresh(); }
    if (e.target.closest('#mute')) { audio.toggle(); hud(); }
  });
  addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'Enter') {
      if (document.activeElement?.closest('button')) return;
      const idle = K.api.legalActions().find((a) => a.idle);
      if (idle) { e.preventDefault(); K.api.step(idle.id); }
    }
  });

  // ---- life witness: the painted cast, its poses and the projection basis ----
  window.__GA_LIFE__ = () => {
    const actors = [];
    for (const id of ['warden', 'mira', 'boone']) {
      const p = view.painted[id];
      if (!p) continue;
      actors.push({ id, role: id === 'warden' ? 'player' : 'npc', state: view.poses[id], revision: view.rev[id],
        height: p.h, x: p.x, y: p.y, action: view.act[id] });
    }
    return actors.length ? { actors, depth: scene.depthBasis() } : null;
  };
  // Staging witness: where each painted cast member stands, in page pixels. The root is the ground spot the
  // renderer anchors the feet to; during a hop the feet leave the ground, so there is no contact to report.
  window.__GA_ART_STAGE__ = () => {
    const box = canvas.getBoundingClientRect(), L = scene.layout(), subjects = [];
    for (const id of ['warden', 'mira', 'boone']) {
      const p = view.painted[id];
      if (!p || !L) continue;
      const ground = { x: box.x + L[id].x, y: box.y + L[id].y };
      subjects.push({ id, kind: 'actor', layer: canvas, height: p.h, root: ground,
        bounds: { x: box.x + p.x - p.w / 2, y: box.y + p.y, width: p.w, height: p.h },
        face: { x: box.x + p.x - p.h * 0.14, y: box.y + p.y, width: p.h * 0.28, height: p.h * 0.25 },
        contact: p.hop > 0.5 ? null : { point: { x: ground.x, y: box.y + p.y + p.h }, surface: ground } });
    }
    return { scene: 'valley', subjects };
  };

  // ---- frame loop ----
  function resize() {
    scene.resize(innerWidth, innerHeight);
    refresh();
  }
  function frame(now) {
    for (const id of ['warden', 'mira', 'boone']) {
      // Under reduced motion a pose holds until the next step, so nothing changes on a timer.
      if (!reduced.matches && view.poses[id] !== 'idle' && K.api.status() === 'playing' && now - (view.poseAt[id] || 0) > POSE_MS) view.poses[id] = 'idle';
    }
    view.painted = scene.draw(model(), now);
    speech(now);
    requestAnimationFrame(frame);
  }
  addEventListener('resize', resize);
  scene.resize(innerWidth, innerHeight);
  view.lastSeed = Number(params.get('seed')) || 1;
  window.__GA__ = K.api;
  K.api.reset(view.lastSeed);
  view.painted = scene.draw(model(), window.GAPlayTime());
  refresh();
  requestAnimationFrame(frame);
})();
