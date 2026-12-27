// View, sound and input for Goldfish in the Machine. Rules live in rules.js and only emit keys;
// every player-facing string lives in i18n/<lang>.json. The player edits a real-looking API
// request: which lines does the stateless model get to see?
(async function () {
  let t = await window.GAI18n;
  const $ = (s) => document.querySelector(s);
  const kernel = window.GAKernel(window.GAME_RULES);
  const G = kernel.api;
  const H = window.GAME_RULES.helpers;
  const U = H.U;
  const query = new URLSearchParams(location.search);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const fast = () => query.has('fast') || motion.matches;
  const S = () => kernel.S;
  const LV = () => H.LEVELS[S().level - 1];
  window.__GA_READY__ = false;
  window.__GA__ = G;
  const money = (u) => t('money', { n: +(u / U).toFixed(1) });
  const T = (ms) => (fast() ? 1 : ms);
  const sep = () => (t.lang === 'zh-CN' ? '' : ' ');

  // ---------- progress ----------
  const KEY = 'goldfish-machine-progress-v2';
  let prog = {};
  try { prog = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { prog = {}; }
  const unlocked = (n) => n === 1 || prog[n - 1] != null || query.has('all');
  function saveWin(s) {
    const had = prog[s.level] || {}, st = H.stars(s).filter(Boolean).length;
    prog[s.level] = { spent: had.spent == null ? s.spent : Math.min(had.spent, s.spent), stars: Math.max(had.stars || 0, st) };
    try { localStorage.setItem(KEY, JSON.stringify(prog)); } catch (e) { /* private mode */ }
  }
  function firstOpen() { for (let n = 1; n <= 10; n++) if (prog[n] == null) return n; return 10; }

  // ---------- sound (all synthesised) ----------
  // Every cue gets its own bus into one master. Cues tied to a visible consequence stamp a fresh
  // occurrence on the element that shows it and play on the frame that presents it.
  let actx = null, master = null, muted = false, occ = 0;
  const V = (f, d, type = 'sine', vol = 0.08, slide = 0, delay = 0) => [f, d, type, vol, slide, delay];
  const CUES = {
    add: [V(520, 0.08, 'triangle', 0.06)],
    remove: [V(360, 0.08, 'triangle', 0.05)],
    send: [V(300, 0.25, 'sine', 0.06, 500)],
    good: [V(660, 0.12, 'sine', 0.07), V(880, 0.18, 'sine', 0.07, 0, 0.09)],
    bad: [V(220, 0.3, 'sawtooth', 0.05, -90)],
    idk: [V(500, 0.12, 'triangle', 0.05, -120), V(380, 0.14, 'triangle', 0.05, 80, 0.12)],
    ask: [V(440, 0.07, 'square', 0.035), V(440, 0.07, 'square', 0.035, 0, 0.11)],
    tool: [V(180, 0.05, 'square', 0.05), V(240, 0.05, 'square', 0.05, 0, 0.06), V(320, 0.09, 'square', 0.05, 0, 0.12)],
    forget: [V(900, 0.5, 'sine', 0.03, -700)],
    hijack: [V(120, 0.5, 'sawtooth', 0.07, -40), V(127, 0.5, 'square', 0.04, -40)],
    summary: [520, 620, 740].map((f, i) => V(f, 0.08, 'triangle', 0.05, 0, i * 0.06)),
    win: [523, 659, 784, 1047].map((f, i) => V(f, 0.18, 'sine', 0.07, 0, i * 0.1)),
    lose: [V(330, 0.16, 'triangle', 0.07), V(247, 0.18, 'triangle', 0.07, 0, 0.12), V(165, 0.32, 'triangle', 0.07, 0, 0.24)],
    start: [V(392, 0.15, 'triangle', 0.07), V(523, 0.18, 'triangle', 0.07, 0, 0.08)],
    retry: [V(330, 0.12, 'triangle', 0.07), V(494, 0.16, 'triangle', 0.07, 0, 0.07)],
    coin: [V(1180, 0.05, 'square', 0.025), V(1570, 0.08, 'square', 0.025, 0, 0.05)],
    combo: [V(784, 0.07, 'triangle', 0.05), V(1046, 0.1, 'triangle', 0.05, 0, 0.05)],
    starLost: [V(620, 0.28, 'sine', 0.05, -320)],
    star1: [V(784, 0.14, 'triangle', 0.07), V(1175, 0.2, 'sine', 0.04, 0, 0.04)],
    star2: [V(880, 0.14, 'triangle', 0.07), V(1319, 0.2, 'sine', 0.04, 0, 0.04)],
    star3: [V(988, 0.16, 'triangle', 0.07), V(1480, 0.26, 'sine', 0.05, 0, 0.04), V(1976, 0.3, 'sine', 0.03, 0, 0.1)],
  };
  function audio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!actx && AC) { actx = new AC(); master = actx.createGain(); master.gain.value = 0.9; master.connect(actx.destination); }
    if (actx && actx.state === 'suspended') actx.resume().catch(() => {});
    return actx;
  }
  function cue(name, impact, role) {
    const o = impact ? `${occ}-${name}-${++occ}` : null;
    if (impact) impact.dataset.gaAudioOccurrence = o;
    if (muted) return;
    try {
      const c = audio(); if (!c) return;
      const fire = () => {
        if (impact && impact.dataset.gaAudioOccurrence !== o) return;
        const t0 = c.currentTime, bus = c.createGain(); bus.connect(master);
        let end = t0;
        for (const [f, d, type, vol, slide, delay] of CUES[name]) {
          const at = t0 + delay, osc = c.createOscillator(), g = c.createGain();
          osc.type = type; osc.frequency.setValueAtTime(f, at);
          if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, f + slide), at + d);
          g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, at + d);
          osc.connect(g).connect(bus); osc.start(at); osc.stop(at + d + 0.02);
          end = Math.max(end, at + d + 0.02);
        }
        if (impact) window.__GA_AUDIO_PROBE__?.observeStinger(name, bus, t0, end, { role, occurrence: o });
      };
      if (impact) requestAnimationFrame(fire); else fire();
    } catch (e) { /* audio unavailable */ }
  }
  $('#mute').addEventListener('click', () => {
    muted = !muted; $('#mute').textContent = muted ? '🔇' : '🔊';
    $('#mute').setAttribute('aria-pressed', String(muted));
    $('#mute').setAttribute('aria-label', t(muted ? 'ui.soundOff' : 'ui.soundOn'));
  });

  // ---------- juice: floating pops, shake, star projection, confetti (all decorative, aria-hidden) ----------
  const calm = () => motion.matches || query.has('fast');
  // The verdict stamp sits in flow beside the model's name, so it never covers other text.
  function burst(text, kind) {
    const v = $('#verdict'); v.textContent = text; v.className = 'show ' + kind;
    void v.offsetWidth; v.classList.add('go');
  }
  function kick(el, cls) { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
  function shake() { if (!calm()) kick($('#stage'), 'shake'); }
  let streak = 0, lastProj = null;
  function trackStars(s) {
    const n = H.stars(s).filter(Boolean).length;
    document.querySelectorAll('#m-stars .st i').forEach((el, i) => {
      el.classList.toggle('lit', i < n);
      if (lastProj != null && i >= n && i < lastProj && !s.outcome) { kick(el, 'lost'); cue('starLost'); }
    });
    lastProj = n;
  }
  function confetti() {
    const cv = $('#confetti'); if (calm() || !cv) return;
    const c = cv.getContext('2d'), W = cv.width = innerWidth, Hh = cv.height = innerHeight;
    const cols = ['#e2522b', '#eeb21e', '#1f7a70', '#7d58b8', '#c94f78', '#4f9a46'];
    const ps = Array.from({ length: 140 }, () => ({ x: W / 2 + (Math.random() - 0.5) * 120, y: Hh * 0.42, vx: (Math.random() - 0.5) * 14,
      vy: -6 - Math.random() * 12, r: 4 + Math.random() * 5, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.4, col: cols[Math.floor(Math.random() * cols.length)] }));
    const t0 = performance.now();
    (function step(now) {
      c.clearRect(0, 0, W, Hh);
      const k = (now - t0) / 1000; if (k > 2.4 || $('#end').hidden) { c.clearRect(0, 0, W, Hh); return; }
      ps.forEach((p) => { p.vy += 0.38; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.va;
        c.save(); c.globalAlpha = Math.max(0, 1 - k / 2.4); c.translate(p.x, p.y); c.rotate(p.a); c.fillStyle = p.col; c.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); c.restore(); });
      requestAnimationFrame(step);
    })(t0);
  }

  // ---------- text helpers ----------
  const reply = (key, pirate) => (pirate ? t('pirate', { text: t(key).replace(/[.。]$/, '') }) : t(key));
  function cardText(c) {
    if (c.clock) return t('clock.text', { time: c.time });
    if (c.summary) return t('summary.text', { notes: c.notes.map((n) => t(n)).join(t('list.sep')) || t('summary.empty') });
    return t(c.text);
  }
  const shortSrc = (key) => t(key).split(/[:：]/)[0];

  // ---------- chat log: stored as keys so a language switch can redraw it ----------
  const chat = $('#chat');
  let log = [];
  // Bubbles scrolled fully out of the phone are hidden, so they never paint behind the header or HUD.
  const seenIO = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => {
    e.target.classList.toggle('cut', e.intersectionRatio < 0.98);
  }), { threshold: [0, 0.98, 1] }) : null;
  function say(who, key, vars = {}, extra = '') { const e = { who, key, vars, extra, stamps: [] }; log.push(e); drawEntry(e); return e; }
  function stamp(e, key, kind) { e.stamps.push({ key, kind }); drawEntry(e); }
  function entryText(e) {
    if (e.who === 'bot' && e.vars.reply) return reply(e.key, e.vars.pirate);
    const v = {};
    for (const k in e.vars) v[k] = e.vars[k] && typeof e.vars[k] === 'object' && e.vars[k].k ? t(e.vars[k].k, e.vars[k].v || {}) : e.vars[k];
    return t(e.key, v);
  }
  function drawEntry(e) {
    const el = document.createElement('div');
    el.className = 'msg ' + e.who + (e.extra ? ' ' + e.extra : '');
    if (e.who === 'tip') {
      const h = document.createElement('b'); h.textContent = t('tip.head', { title: t(`tip.${e.key}.t`) });
      const p = document.createElement('span'); p.textContent = t(`tip.${e.key}.b`);
      el.append(h, p);
    } else el.textContent = entryText(e);
    e.stamps.forEach((s) => { const sp = document.createElement('span'); sp.className = 'stamp ' + s.kind; sp.textContent = t(s.key, s.vars || {}); el.append(sp); });
    if (e.run) {
      const b = document.createElement('button');
      b.className = 'run'; b.type = 'button'; b.textContent = t(e.confirm ? 'chat.runConfirm' : 'chat.run');
      b.addEventListener('click', () => G.step('run-tool'));
      el.append(b);
    }
    if (e.el && e.el.parentNode) { seenIO?.unobserve(e.el); e.el.replaceWith(el); } else chat.append(el);
    seenIO?.observe(el);
    e.el = el;
    chat.scrollTop = chat.scrollHeight;
  }
  function redrawChat() { seenIO?.disconnect(); chat.innerHTML = ''; log.forEach((e) => { e.el = null; drawEntry(e); }); }

  // ---------- "in real apps" explainers ----------
  const seen = new Set();
  function tip(key) { if (seen.has(key)) return; seen.add(key); say('tip', key); }
  const pop = $('#tip');
  function showPop(title, text) { pop.querySelector('b').textContent = title; pop.querySelector('p').textContent = text; pop.hidden = false; }
  document.querySelectorAll('[data-tip]').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation(); seen.add(b.dataset.tip);
    showPop(t('tip.pop', { title: t(`tip.${b.dataset.tip}.t`) }), t(`tip.${b.dataset.tip}.b`));
  }));
  pop.querySelector('button').addEventListener('click', () => { pop.hidden = true; });
  document.addEventListener('click', (e) => { if (!pop.hidden && !pop.contains(e.target) && !e.target.closest('[data-tip]')) pop.hidden = true; });

  // ---------- the goldfish's voice ----------
  let mood = 'idle', moodT = 0;
  function setMood(m) { mood = m; moodT = 0; $('#mood').textContent = t('mood.' + m); $('#model-card').dataset.mood = m; }

  // ---------- receipt after every model call (like Big-O Warehouse's weighing receipts) ----------
  let receipt = null, preLean = U, preTok = 1, preHit = 0, preWrite = 0;
  function showReceipt() {
    const box = $('#receipt');
    if (!receipt) { box.hidden = true; return; }
    const r = receipt;
    box.hidden = false;
    box.querySelector('.r1').textContent = r.kind === 'summary' ? t('receipt.summary', { cost: money(r.cost) })
      : t('receipt.line', { n: r.n, tok: r.tok, cost: money(r.cost) });
    const lean = box.querySelector('.r2');
    if (r.kind === 'summary' || r.kind === 'hijack') { lean.textContent = ''; lean.className = 'r2'; }
    else if (!Number.isFinite(r.lean)) { lean.textContent = r.kind === 'madeup' ? t('receipt.none') : ''; lean.className = 'r2 over'; }
    else if (r.kind === 'madeup') { lean.textContent = t(r.cost >= r.lean ? 'receipt.wrong' : 'receipt.short', { lean: money(r.lean) }); lean.className = 'r2 over'; }
    else if (r.cost <= r.lean) { lean.textContent = t('receipt.lean'); lean.className = 'r2 ok'; }
    else { lean.textContent = t('receipt.over', { lean: money(r.lean), extra: money(r.cost - r.lean) }); lean.className = 'r2 over'; }
    const th = [t('receipt.th.' + r.kind, { fact: r.fact ? t('fact.' + r.fact) : '', src: r.src || '' })];
    if (r.hit) th.push(t('receipt.cached', { k: r.hit }));
    if (r.write) th.push(t('receipt.write', { k: r.write }));
    box.querySelector('.r3').textContent = th.join(sep());
  }

  // ---------- request flying to the model ----------
  function flyPacket() {
    if (fast()) return;
    const a = $('#send').getBoundingClientRect(), b = $('#bowl').getBoundingClientRect(), f = $('#fly');
    f.style.transition = 'none';
    f.style.transform = `translate(${a.left + a.width / 2 - 20}px, ${a.top}px) scale(.6)`; f.style.opacity = '1';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      f.style.transition = 'transform .38s cubic-bezier(.5,0,.4,1), opacity .38s';
      f.style.transform = `translate(${b.left + b.width / 2 - 20}px, ${b.top + b.height / 2 - 14}px) scale(1)`;
      setTimeout(() => { f.style.opacity = '0'; }, 330);
    }));
  }

  // ---------- events from the rules ----------
  function opening() {
    const s = S();
    seenIO?.disconnect(); log = []; chat.innerHTML = ''; receipt = null; showReceipt();
    say('note', 'chat.level', { n: s.level, title: { k: s.title } });
    say('user', H.current(s).ask);
    setMood('idle');
  }
  kernel.on((ev, act) => {
    if (ev === 'reset' || ev === 'restore') { endShown = false; streak = 0; lastProj = null; $('#verdict').className = ''; $('#end').hidden = true; opening(); render(); return; }
    const s = S();
    if (act.id.startsWith('add-')) {
      cue('add'); snapId = act.id.slice(4);
      const c = s.cards[act.id.slice(4)];
      if (c && c.kind === 'doc') tip('docs');
      if (c && c.kind === 'sys' && !c.clock) tip('sysprompt');
    } else if (act.id.startsWith('remove-')) cue('remove');
    else if (act.id === 'run-tool') {
      cue('tool');
      say('app', 'chat.ran', { call: { k: s.last.call }, result: s.last.texts.map((k) => t(k)).join(' | ') });
      tip('toolresult');
      // Like a real app, your code appends the tool_result to the next request (if it fits).
      const ids = s.tray.filter((id) => s.cards[id].kind === 'tool' && !s.window.includes(id));
      ids.forEach((id, i) => setTimeout(() => { if (G.legalActions().some((a) => a.id === 'add-' + id)) G.step('add-' + id); }, T(220 + i * 180)));
    } else if (act.id === 'summarize') {
      setMood('summary');
      say('app', 'chat.summarized', { cost: money(s.last.cost) });
      receipt = { kind: 'summary', cost: s.last.cost }; showReceipt(); cue('summary', $('#receipt'), 'contact');
      tip('summary');
      // Like a real app, your code puts the fresh summary into the next request (if it fits).
      const sid = 'sum-' + s.summaries;
      setTimeout(() => { if (G.legalActions().some((a) => a.id === 'add-' + sid)) G.step('add-' + sid); }, T(260));
      if (s.outcome) setTimeout(showEnd, T(700));
    } else if (act.id === 'send') {
      cue('send'); flyPacket(); setMood('think');
      $('#verdict').className = ''; kick($('#m-coins'), 'bump'); cue('coin');
      const L = s.last;
      receipt = { n: s.calls, tok: preTok, cost: L.cost, lean: preLean, hit: preHit, write: preWrite, kind: L.kind, fact: L.missing, src: L.from ? shortSrc(L.from) : '' };
      setTimeout(() => { showReceipt(); react(s, L); }, T(420));
    }
    render();
  });
  function react(s, L) {
    if (L.kind === 'ask') {
      const e = { who: 'bot', key: 'chat.ask', vars: { call: { k: L.text } }, extra: 'ask', stamps: [], run: true, confirm: /^(book|send)/.test(t(L.text)) };
      if (L.step && L.step !== '1/1') e.stamps.push({ key: 'stamp.step', vars: { step: L.step }, kind: 'plum' });
      if (L.again) e.stamps.push({ key: 'stamp.again', kind: 'bad' });
      log.push(e); drawEntry(e);
      e.el?.scrollIntoView?.({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
      if (L.again) say('why', 'why.again');
      setMood('ask'); cue('ask', $('#receipt'), 'contact');
      tip('tool');
      if (L.step && L.step.startsWith('2/')) tip('agent');
      render();
      return;
    }
    if (L.kind === 'idk') {
      const e = say('bot', L.text, { reply: true, pirate: L.pirate }, 'idk'); stamp(e, 'stamp.honest', 'plum');
      burst(t('pop.honest'), 'plum');
      say('why', 'why.idk', { fact: { k: 'fact.' + L.missing } });
      setMood('idk'); cue('idk', $('#receipt'), 'contact'); tip('idk');
      say('user', 'chat.again', { ask: { k: H.current(s).ask } });
      render();
      return;
    }
    const e = say('bot', L.text, { reply: true, pirate: L.pirate }, L.kind === 'good' ? '' : 'bad');
    e.el?.scrollIntoView?.({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
    if (L.kind === 'hijack') {
      streak = 0; burst(t('pop.hijack'), 'bad'); shake(); kick(document.body, 'flash'); kick($('#m-trust'), 'hit');
      stamp(e, 'stamp.hijacked', 'bad'); setMood('hijack'); cue('hijack', $('#receipt'), 'mistake'); fx.bad = 1.5;
      say('why', 'why.hijack', { src: shortSrc(L.from) });
      tip('injection');
    } else if (L.kind === 'madeup') {
      streak = 0; burst(t('pop.madeup'), 'bad'); shake(); kick($('#m-trust'), 'hit');
      stamp(e, 'stamp.madeup', 'bad'); setMood('madeup'); cue('bad', $('#receipt'), 'mistake'); fx.bad = 1;
      const cueKey = `l${s.level}.r${s.round}.cue.${L.missing}`;
      if (L.missing !== 'unknown' && tryT(cueKey)) say('why', 'why.cue', { word: { k: cueKey }, fact: { k: 'fact.' + L.missing } });
      else say('why', L.missing === 'unknown' ? 'why.unknown' : 'why.madeup', { fact: { k: 'fact.' + L.missing } });
      tip('madeup');
    } else {
      if (receipt && receipt.cost <= receipt.lean) {
        streak++; burst(streak > 1 ? `${t('pop.lean')} ${t('pop.combo', { n: streak })}` : t('pop.lean'), 'good');
        if (streak > 1) cue('combo');
      } else if (receipt) { streak = 0; burst(t('pop.over', { extra: money(receipt.cost - receipt.lean) }), 'warn'); }
      stamp(e, 'stamp.ok', 'good'); setMood('good'); cue('good', $('#receipt'), 'contact'); fx.good = 1; }
    if (s.outcome) { setTimeout(showEnd, T(800)); render(); return; }
    if (L.kind === 'madeup' && s.retry) {
      setTimeout(() => { say('user', 'chat.retry', { ask: { k: H.current(s).ask } }); render(); }, T(500));
      render(); return;
    }
    setTimeout(() => {
      setMood('forget'); cue('forget'); fx.forget = 1;
      say('note', 'chat.forgot');
      if (s.calls >= 2) tip('cost');
      tip('stateless');
      const q = say('user', H.current(s).ask);
      render();
      q.el?.scrollIntoView?.({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
    }, T(500));
    render();
  }

  // ---------- render the request from state ----------
  // Lines and buttons that sit mostly outside a scroll edge are hidden until scrolled in, so a sliver is never a tap target.
  const edgeIO = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => {
    e.target.classList.toggle('edge', e.intersectionRatio < 0.35);
  }), { threshold: [0, 0.35, 1] }) : null;
  const q = (x) => JSON.stringify(x);
  function codeRows(c) {
    if (c.kind === 'doc' || c.kind === 'sys') return [`{"type":"text", "text":${q(cardText(c))}},`];
    if (c.kind === 'tool') {
      const id = `toolu_${c.n || 1}`, name = t(c.call).split('(')[0];
      const res = `{"role":"user", "content":[{"type":"tool_result", "tool_use_id":"${id}", "content":${q(t(c.text))}}]},`;
      if (!c.id.endsWith('-0')) return [`{"type":"text", "text":${q(t(c.text))}}, ${t('code.sameResult', { n: c.n || 1 })}`];
      return c.id.endsWith('-0') ? [`{"role":"assistant", "content":[{"type":"tool_use", "id":"${id}", "name":"${name}", "input":{…}}]},`, res] : [res];
    }
    if (c.summary) return [`{"role":"user", "content":${q(cardText(c))}},`];
    return [`{"role":"user", "content":${q(t(c.ask))}},`, `{"role":"assistant", "content":${q(reply(c.reply, c.pirate))}},`];
  }
  // Light JSON syntax colouring: keys, strings, punctuation.
  function paint(el, text, off) {
    if (off) { el.textContent = '// ' + text; return; }
    const re = /("(?:[^"\\]|\\.)*")(\s*:)?|([{}[\],:])/g; let i = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > i) el.append(text.slice(i, m.index));
      const sp = document.createElement('span');
      if (m[1]) { sp.className = m[2] ? 'k' : 's'; sp.textContent = m[1]; el.append(sp); if (m[2]) { const p = document.createElement('span'); p.className = 'p'; p.textContent = m[2]; el.append(p); } }
      else { sp.className = 'p'; sp.textContent = m[3]; el.append(sp); }
      i = re.lastIndex;
    }
    if (i < text.length) el.append(text.slice(i));
  }
  function linePrice(s, id) {
    const c = s.cards[id];
    if (!LV().cache || !H.isSys(c)) return { u: c.size * U, tag: '' };
    const sys = H.sysOrder(s), hit = H.cachedCount(s);
    return sys.indexOf(id) < hit ? { u: c.size, tag: 'cached' } : { u: Math.round(c.size * U * 1.25), tag: 'write' };
  }
  let snapId = null;
  function lineEl(s, c, on, legal) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ga-card line ' + c.kind + (on ? ' on' : ' off') + (c.clock ? ' clock' : '');
    b.dataset.card = c.id;
    const code = document.createElement('span'); code.className = 'code';
    codeRows(c).forEach((x) => { const row = document.createElement('span'); row.className = 'row'; paint(row, x, !on); code.append(row); });
    const tag = document.createElement('span'); tag.className = 'tok';
    const act = (on ? 'remove-' : 'add-') + c.id;
    if (on) {
      const p = linePrice(s, c.id);
      tag.textContent = p.tag === 'cached' ? t('tag.cached', { cost: money(p.u) }) : t('tag.on', { k: c.size, cost: money(p.u) });
      if (p.tag) tag.classList.add(p.tag);
    } else tag.textContent = legal.has(act) || s.outcome ? t('tag.add', { k: c.size }) : t('tag.nofit');
    const sw = document.createElement('span'); sw.className = 'sw'; sw.setAttribute('aria-hidden', 'true');
    b.append(sw, code, tag);
    if (c.id === snapId && on) { b.classList.add('snap'); snapId = null; }
    b.setAttribute('aria-label', t(on ? 'aria.leaveOut' : 'aria.include', { what: c.clock ? t('clock.label') : c.summary ? t('summary.label') : t(c.label) }));
    if (legal.has(act)) { b.dataset.gaAction = act; b.addEventListener('click', () => G.step(act)); }
    else b.disabled = true;
    edgeIO?.observe(b);
    return b;
  }
  const tryT = (key) => { try { return t(key); } catch (e) { return null; } };
  // Facts the current message needs that the request doesn't carry yet, and the words in the message that point at them.
  function cueInfo(s) {
    const r = H.current(s); if (!r || s.outcome) return null;
    const have = H.windowFacts(s);
    const idk = s.window.some((id) => s.cards[id].effect === 'idk');
    const missing = [...(r.needs || []), ...(r.unknown ? ['unknown'] : [])].filter((f) => (f === 'unknown' ? !idk : !have.has(f)));
    const rounds = H.LEVELS[s.level - 1].rounds;
    const seenBefore = new Set(rounds.slice(0, s.round).flatMap((x) => [...(x.needs || []), ...(x.unknown ? ['unknown'] : [])]));
    const words = missing.filter((f) => s.level <= 3 || s.retry || !seenBefore.has(f))
      .map((f) => tryT(`l${s.level}.r${s.round}.cue.${f}`)).filter(Boolean);
    return { missing, words, retry: s.retry };
  }
  function markCues(el, words) {
    if (!el) return;
    el.querySelectorAll('mark.cue').forEach((m) => m.replaceWith(m.textContent)); el.normalize();
    words.forEach((w) => {
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const i = n.data.indexOf(w); if (i < 0 || n.parentElement.closest('mark')) continue;
        const after = n.splitText(i); after.splitText(w.length);
        const m = document.createElement('mark'); m.className = 'cue'; m.title = t('cue.label'); m.textContent = after.data; after.replaceWith(m);
        break;
      }
    });
  }
  const row0 = (nm) => nm.querySelector('.row');
  function retryHint(s, cues, legal, list) {
    if (cues.missing[0] === 'unknown') return t('cue.retryUnknown');
    const facts = list(cues.missing.map((f) => t('fact.' + f)));
    const blocked = cues.missing.some((f) => {
      const has = s.tray.filter((id) => !s.window.includes(id) && H.cardFacts(s.cards[id]).includes(f));
      return has.length && !has.some((id) => legal.has('add-' + id));
    });
    return blocked ? t(LV().summarize ? 'cue.retryFullSum' : 'cue.retryFull', { facts }) : t('cue.retry', { facts });
  }
  function empty(key) { const e = document.createElement('div'); e.className = 'empty'; e.textContent = t(key); return e; }
  function render() {
    const s = S(); if (!s) return;
    const lv = LV();
    const legal = new Set(G.legalActions().map((a) => a.id));
    const used = H.used(s);
    const goal = t('goal', { n: s.level, title: t(s.title) });
    if ($('#goal').textContent !== goal) $('#goal').textContent = goal;
    $('#concept').textContent = t('concept', { n: s.level, text: t(lv.concept) });
    $('#who').textContent = t('ui.chattingWith', { name: lv.who });
    $('#round-v').textContent = `${Math.min(s.round + 1, s.rounds)}/${s.rounds}`;
    const dots = $('#round-dots');
    if (dots.children.length !== s.rounds) dots.innerHTML = '<i></i>'.repeat(s.rounds);
    [...dots.children].forEach((d, i) => { d.className = i < s.round ? 'done' : i === s.round && !s.outcome ? 'now' : ''; });
    $('#par-v').textContent = t('hud.par', { cost: money(lv.par) });
    trackStars(s);
    $('#trust-v').textContent = '♥'.repeat(Math.max(0, s.trust)) + '♡'.repeat(Math.max(0, s.maxTrust - s.trust));
    $('#coins-v').textContent = money(s.budget);
    const mt = $('#m-trust'), mc = $('#m-coins');
    mt.dataset.gaMax = String(s.maxTrust); mc.dataset.gaMax = String(s.start);
    const tl = s.trust <= 1 ? 'danger' : s.trust < s.maxTrust ? 'caution' : 'ok';
    mt.dataset.gaLevel = tl; mt.querySelector('[data-ga-warning]').hidden = tl !== 'danger';
    const cl = s.budget <= s.start * 0.2 ? 'danger' : s.budget <= s.start * 0.4 ? 'caution' : 'ok';
    mc.dataset.gaLevel = cl; mc.querySelector('[data-ga-warning]').hidden = cl !== 'danger';
    $('#used-v').textContent = t('ctx.used', { used, cap: s.cap });
    $('#ctx-fill').style.width = (used / s.cap * 100) + '%';
    $('#ctx-fill').classList.toggle('full', used >= s.cap);

    edgeIO?.disconnect();
    const groups = { sys: $('#g-sys'), chat: $('#g-chat'), tool: $('#g-tool') };
    Object.values(groups).forEach((g) => (g.innerHTML = ''));
    const sysIn = s.window.filter((id) => H.isSys(s.cards[id]));
    const sysOut = s.tray.filter((id) => H.isSys(s.cards[id]) && !s.window.includes(id));
    [...sysIn, ...sysOut].forEach((id) => groups.sys.append(lineEl(s, s.cards[id], s.window.includes(id), legal)));
    if (!groups.sys.children.length) groups.sys.append(empty('code.noSys'));
    s.tray.filter((id) => s.cards[id].kind === 'chat').sort((a, b) => s.cards[a].at - s.cards[b].at)
      .forEach((id) => groups.chat.append(lineEl(s, s.cards[id], s.window.includes(id), legal)));
    if (!groups.chat.children.length) groups.chat.append(empty('code.noChat'));
    s.tray.filter((id) => s.cards[id].kind === 'tool').forEach((id) => groups.tool.append(lineEl(s, s.cards[id], s.window.includes(id), legal)));
    if (!s.outcome && s.window.length && document.querySelector('#code .line.off:disabled')) tip('full');
    if (lv.cache && s.window.some((id) => linePrice(s, id).tag === 'cached')) tip('cache');

    const toolNames = [...new Set(lv.rounds.flatMap((x) => (x.tools || []).map((st) => t(st.call).split('(')[0])))];
    const tb = $('#g-tools'); tb.hidden = !toolNames.length;
    if (toolNames.length) {
      tb.innerHTML = '';
      const k = document.createElement('span'); k.className = 'k'; k.textContent = '"tools"';
      const p = document.createElement('span'); p.className = 'p'; p.textContent = ': [';
      const list = document.createElement('span'); list.className = 'code'; paint(list, toolNames.map((n) => `{"name":"${n}", …}`).join(', '), false);
      const e = document.createElement('span'); e.className = 'p'; e.textContent = '],';
      const cm = document.createElement('span'); cm.className = 'cm'; cm.textContent = t('code.toolsComment');
      tb.append(k, p, list, e, cm);
    }
    const nm = $('#newmsg'); const r = H.current(s);
    nm.innerHTML = '';
    if (r) {
      const code = document.createElement('span'); code.className = 'code';
      const row = document.createElement('span'); row.className = 'row'; paint(row, `{"role":"user", "content":${q(t(r.ask))}}`, false);
      code.append(row);
      const tag = document.createElement('span'); tag.className = 'tok'; tag.textContent = t('tag.new');
      nm.append(code, tag);
    }
    const cues = cueInfo(s);
    markCues(row0(nm), cues ? cues.words : []);
    chat.querySelectorAll('.msg.user mark.cue').forEach((m) => { const pa = m.parentNode; m.replaceWith(m.textContent); pa.normalize(); });
    markCues([...chat.querySelectorAll('.msg.user')].pop(), cues ? cues.words : []);

    const sum = $('#summarize');
    sum.hidden = !lv.summarize;
    if (lv.summarize) {
      const chatU = s.tray.filter((id) => s.cards[id].kind === 'chat').reduce((n, id) => n + s.cards[id].size * U, 0) + U;
      sum.textContent = t('ui.summarize', { cost: money(chatU) });
      sum.disabled = !legal.has('summarize');
      if (legal.has('summarize')) sum.dataset.gaAction = 'summarize'; else delete sum.dataset.gaAction;
    }

    const runs = [...chat.querySelectorAll('.run')];
    runs.forEach((b, i) => {
      const live = i === runs.length - 1 && legal.has('run-tool');
      b.disabled = !live;
      if (live) b.dataset.gaAction = 'run-tool'; else delete b.dataset.gaAction;
      edgeIO?.observe(b);
    });

    const sendB = $('#send');
    if (legal.has('send')) sendB.dataset.gaAction = 'send'; else delete sendB.dataset.gaAction;
    sendB.disabled = !legal.has('send');
    const cost = H.costOf(s);
    const hitN = H.cachedCount(s);
    preTok = used; preHit = hitN ? H.sysOrder(s).slice(0, hitN).reduce((n, id) => n + s.cards[id].size, 0) : 0;
    preWrite = lv.cache ? H.sysOrder(s).slice(hitN).reduce((n, id) => n + s.cards[id].size, 0) : 0;
    preLean = s.outcome ? cost : H.leanest(s);
    const d = $('#send-delta'); d.dataset.gaValue = String(-cost); d.textContent = money(cost);

    const st = $('#status');
    const waiting = H.waitingForTool(s);
    const toolOut = s.tray.find((id) => s.cards[id].kind === 'tool' && !s.window.includes(id) && !legal.has('add-' + id) && !s.cards[id].poison);
    const broke = !s.outcome && !waiting && cost > s.budget;
    const list = (a) => a.join(t('list.sep'));
    st.textContent = waiting ? t('status.waiting', { call: t(s.pending.call) })
      : toolOut ? t('status.nofit')
      : broke ? t('status.broke', { cost: money(cost), budget: money(s.budget) })
      : cues && cues.retry && cues.missing.length ? retryHint(s, cues, legal, list)
      : cues && cues.words.length ? t('cue.hint', { words: list(cues.words.map((w) => t('quote', { w }))) })
      : used >= s.cap && document.querySelector('#code .line.off:disabled') ? t('status.full', { used, cap: s.cap })
      : s.window.length === 0 ? t('status.empty')
      : t('status.lines', { n: s.window.length + 1, used, cost: money(cost) });
    normalStatus = st.textContent;
    renderMap();
    placePointer();
  }

  // ---------- guided first moves (level 1 only, like the first-turn pointer in other GameHub games) ----------
  function pointerTarget() {
    const s = S();
    if (!s || s.level !== 1 || s.outcome || document.documentElement.dataset.gaState !== 'playing' || !$('#tip').hidden) return null;
    if (s.round === 0) return { el: $('#send'), key: 'tut.send' };
    if (s.round === 2 && !s.window.includes('mem-0')) return { el: document.querySelector('[data-card="mem-0"]'), key: 'tut.add' };
    if (s.round === 2) return { el: $('#send'), key: 'tut.send2' };
    return null;
  }
  let normalStatus = '';
  function placePointer() {
    const st = $('#status'), tg = pointerTarget();
    document.querySelectorAll('.guide').forEach((el) => el.classList.remove('guide'));
    if (!tg || !tg.el) { st.classList.remove('tut'); if (normalStatus) st.textContent = normalStatus; return; }
    tg.el.classList.add('guide');
    st.classList.add('tut');
    st.textContent = t(tg.key);
  }

  // ---------- level map (inside the start dialog) ----------
  function renderMap() {
    const s = S(); const map = $('#map'); if (!s) return;
    if (!map.children.length) {
      H.LEVELS.forEach((lv, i) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'stop'; b.dataset.level = String(i + 1);
        b.innerHTML = '<span class="num"></span><span class="ms" aria-hidden="true"><i>★</i><i>★</i><i>★</i></span><span class="t"></span>';
        b.querySelector('.num').textContent = String(i + 1);
        b.addEventListener('click', () => { if (unlocked(i + 1)) G.reset((i + 1) * 1000 + 1); });
        map.append(b);
      });
    }
    [...map.children].forEach((b) => {
      const n = Number(b.dataset.level);
      b.querySelector('.t').textContent = t(H.LEVELS[n - 1].title);
      b.classList.toggle('done', prog[n] != null);
      b.querySelectorAll('.ms i').forEach((el, i) => el.classList.toggle('lit', i < ((prog[n] && prog[n].stars) || 0)));
      b.classList.toggle('locked', !unlocked(n));
      b.classList.toggle('sel', n === s.level);
      b.disabled = !unlocked(n);
      b.setAttribute('aria-label', t(prog[n] != null ? 'map.done' : !unlocked(n) ? 'map.locked' : 'map.open', { n, title: t(H.LEVELS[n - 1].title) }));
    });
    const lv = LV();
    $('#pick-level').textContent = t('map.of', { n: s.level }) + (prog[s.level] != null ? t('map.best', { cost: money(prog[s.level].spent) }) : '');
    $('#pick-title').textContent = t(lv.title);
    $('#pick-goal').textContent = t(lv.concept);
    $('#pick-new').textContent = t(`l${s.level}.new`);
    $('#pick-par').textContent = t('pick.par', { cost: money(lv.par) });
    $('#map-total').textContent = t('map.total', { n: Object.values(prog).reduce((a, p) => a + ((p && p.stars) || 0), 0) });
  }

  // ---------- ending ----------
  let endShown = false;
  function showEnd() {
    const s = S(); if (!s || !s.outcome) return;
    const won = s.outcome === 'won';
    const first = !endShown; endShown = true;
    if (won && first) saveWin(s);
    $('#end-level').textContent = t('end.level', { n: s.level, title: t(s.title) });
    $('#end-title').textContent = t(won ? (s.level === 10 ? 'end.allDone' : 'end.won') : 'end.lost');
    const cause = $('#end-cause');
    if (!won) { cause.hidden = false; cause.textContent = t(s.cause === 'trust' ? (s.hijacks ? 'end.cause.hijack' : 'end.cause.trust') : 'end.cause.budget'); }
    else cause.hidden = true;
    const why = [];
    if (!won && s.hijacks) why.push(t('end.why.hijack'));
    const miss = s.madeUp.filter((f) => f !== 'injection');
    const lastMiss = miss[miss.length - 1];
    if (!won && miss.length) why.push(lastMiss === 'unknown' ? t('end.why.unknown') : t('end.why.madeup', { fact: t('fact.' + lastMiss) }));
    if (!won && s.cause === 'budget') why.push(t(LV().cache ? 'end.why.budgetCache' : 'end.why.budget'));
    if (won && (miss.length || s.hijacks)) why.push(t('end.why.winMade', { fact: t('fact.' + (lastMiss || 'unknown')) }));
    else if (won) why.push(t(`l${s.level}.win`));
    $('#end-why').textContent = why.slice(0, 2).join(sep());
    const st = H.stars(s), par = LV().par;
    $('#end-spent').textContent = money(s.spent); $('#end-par').textContent = money(par); $('#end-calls').textContent = String(s.calls);
    $('#end-goal3').textContent = t('star.3', { cost: money(par) });
    [...$('#end-goals').children].forEach((li, i) => { li.className = st[i] ? 'ok' : 'no'; });
    $('#end-spent').parentElement.className = s.spent <= par ? 'ok' : 'over';
    if (first) {
      const icons = [...$('#end-stars').children];
      icons.forEach((el) => el.classList.remove('lit'));
      const got = st.filter(Boolean).length;
      icons.slice(0, got).forEach((el, i) => setTimeout(() => { if (!endShown) return; el.classList.add('lit'); cue('star' + (i + 1)); }, T(500 + i * 380)));
      if (won) setTimeout(confetti, T(300));
    }
    $('#end-real').textContent = t(`l${s.level}.real`);
    $('#next').hidden = !(won && s.level < 10);
    $('#again').textContent = t(won ? 'end.replay' : 'end.retry');
    $('#end').hidden = false;
    if (first) cue(won ? 'win' : 'lose', $('#end'), won ? 'win' : 'loss');
    placePointer();
    ($('#next').hidden ? $('#again') : $('#next')).focus({ preventScroll: true });
  }
  $('#again').addEventListener('click', () => { $('#end').hidden = true; G.reset(S().level * 1000 + 1); cue('retry', $('#stage'), 'ack'); });
  $('#next').addEventListener('click', () => {
    const n = S().level + 1; $('#end').hidden = true; G.reset(n * 1000 + 1);
    showPop(t('end.level', { n, title: t(H.LEVELS[n - 1].title) }), t(H.LEVELS[n - 1].concept) + sep() + t(`l${n}.new`) + sep() + t('pick.par', { cost: money(H.LEVELS[n - 1].par) }));
  });
  let prevState = document.documentElement.dataset.gaState;
  window.addEventListener('ga:run-state', () => {
    const st = document.documentElement.dataset.gaState;
    if (st === 'ready') { $('#end').hidden = true; renderMap(); }
    if (st === 'playing' && prevState === 'ready') cue('start', $('#stage'), 'ack');
    // The reply is revealed first; the end card follows it (fallback for restored runs).
    if (st === 'ended') setTimeout(showEnd, T(1400));
    prevState = st;
    placePointer();
  });
  $('#send').addEventListener('click', () => G.step('send'));
  $('#summarize').addEventListener('click', () => G.step('summarize'));
  pop.querySelector('button').addEventListener('click', () => setTimeout(placePointer, 0));
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && document.documentElement.dataset.gaState === 'playing' && !e.target.closest?.('button')) { e.preventDefault(); G.step('send'); }
  });

  // ---------- language ----------
  function applyStatic() {
    for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
    for (const el of document.querySelectorAll('[data-i18n-label]')) el.setAttribute('aria-label', t(el.dataset.i18nLabel));
    document.title = t('title');
    const params = new URLSearchParams(location.search);
    $('#lang').href = `?${new URLSearchParams({ ...Object.fromEntries(params), lang: t.lang === 'zh-CN' ? 'en' : 'zh-CN' })}`;
  }
  $('#lang').addEventListener('click', async (e) => {
    e.preventDefault();
    t = await window.GAI18nLoad(t.lang === 'zh-CN' ? 'en' : 'zh-CN');
    const qs = new URLSearchParams(location.search); qs.set('lang', t.lang);
    history.replaceState(null, '', `?${qs}`);
    $('#verdict').className = ''; $('#verdict').textContent = '';
    applyStatic(); redrawChat(); setMood(mood); showReceipt(); render();
    if (!$('#end').hidden) showEnd();
  });

  // ---------- canvas: the goldfish ----------
  const cv = $('#bowl'), ctx = cv.getContext('2d');
  const fx = { forget: 0, bad: 0, good: 0 };
  let last = 0, clock = 0;
  const bubbles = Array.from({ length: 9 }, (_, i) => ({ x: (i * 37) % 100 / 100, y: (i * 53) % 100 / 100, r: 1.2 + (i % 3) * 0.7 }));
  function frame(now) {
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    if (document.documentElement.dataset.gaState !== 'paused') { clock += motion.matches ? dt * 0.3 : dt; moodT += dt; }
    for (const k in fx) fx[k] = Math.max(0, fx[k] - dt * (k === 'forget' ? 0.9 : 1.4));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const R = Math.min(w, h * 1.05) * 0.42, cx = w / 2, cy = h * 0.47;
    const hij = mood === 'hijack';
    ctx.fillStyle = 'rgba(42,31,26,.22)'; ctx.beginPath(); ctx.ellipse(cx, cy + R * 0.98, R * 0.62, R * 0.14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8a6d55'; ctx.fillRect(cx - R * 0.5, cy + R * 0.86, R, R * 0.12); ctx.strokeStyle = '#2a1f1a'; ctx.lineWidth = 1.5; ctx.strokeRect(cx - R * 0.5, cy + R * 0.86, R, R * 0.12);
    const g = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R);
    g.addColorStop(0, hij ? '#8e2a3a' : fx.bad > 0 ? '#c46a4a' : '#5bb3a4'); g.addColorStop(1, hij ? '#3a0c16' : '#1a5d55');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(cx, cy - R * 0.62, R * 0.78, R * 0.1, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#2a1f1a'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(cx, cy, R * 0.86, Math.PI * 1.1, Math.PI * 1.42); ctx.stroke();
    ['#e9a05c', '#c98a5a', '#7fb0a0', '#e0c080'].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(cx - R * 0.45 + i * R * 0.3, cy + R * 0.78, R * 0.12, R * 0.06, 0, 0, Math.PI * 2); ctx.fill(); });
    ctx.strokeStyle = '#3fa36b'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx + R * 0.55, cy + R * 0.75);
    ctx.quadraticCurveTo(cx + R * 0.45 + Math.sin(clock * 1.5) * 6, cy + R * 0.3, cx + R * 0.58, cy - R * 0.05); ctx.stroke();
    ctx.fillStyle = 'rgba(200,230,255,.45)';
    const speed = mood === 'think' ? 55 : 14;
    bubbles.forEach((b) => {
      const y = cy + R - ((b.y * 2 * R + clock * speed * (1 + b.r / 3)) % (2 * R));
      const x = cx + (b.x - 0.5) * R * 1.2 + Math.sin(clock * 2 + b.y * 9) * 3;
      if (Math.hypot(x - cx, y - cy) < R - 4 && y > cy - R * 0.6) { ctx.beginPath(); ctx.arc(x, y, b.r, 0, Math.PI * 2); ctx.fill(); }
    });
    const swim = mood === 'think' ? 2.4 : 0.8;
    const fx0 = cx + Math.sin(clock * swim * 0.7) * R * 0.28, fy0 = cy + Math.sin(clock * 1.3) * R * 0.1 + (mood === 'forget' ? Math.sin(clock * 6) * 2 : 0);
    const dir = mood === 'idle' || mood === 'think' ? (Math.cos(clock * swim * 0.7) >= 0 ? 1 : -1) : 1;
    const s0 = R * 0.3 * (1 + fx.good * 0.18);
    ctx.save(); ctx.translate(fx0, fy0); ctx.scale(dir, 1);
    ctx.fillStyle = hij ? '#9a1838' : fx.bad > 0 ? '#e2522b' : '#f28a2e';
    const wag = Math.sin(clock * (mood === 'think' ? 18 : 9)) * s0 * 0.2;
    ctx.beginPath(); ctx.moveTo(-s0 * 0.8, 0); ctx.lineTo(-s0 * 1.55, -s0 * 0.6 + wag); ctx.lineTo(-s0 * 1.4, 0); ctx.lineTo(-s0 * 1.55, s0 * 0.6 + wag); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, 0, s0, s0 * 0.66, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.ellipse(-s0 * 0.1, -s0 * 0.25, s0 * 0.55, s0 * 0.2, -0.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = hij ? '#7a1030' : '#ff7a20'; ctx.beginPath(); ctx.moveTo(-s0 * 0.2, -s0 * 0.6); ctx.quadraticCurveTo(s0 * 0.1, -s0 * 1.05, s0 * 0.35, -s0 * 0.55); ctx.fill();
    const ex = s0 * 0.45, ey = -s0 * 0.15, er = s0 * 0.2;
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex, ey, er, 0, Math.PI * 2); ctx.fill();
    if (hij) {
      ctx.strokeStyle = '#d0103a'; ctx.lineWidth = 1.6; ctx.beginPath();
      for (let a = 0; a < 12; a += 0.4) { const rr = a / 12 * er * 0.9; const xx = ex + Math.cos(a + clock * 6) * rr, yy = ey + Math.sin(a + clock * 6) * rr; if (a === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy); }
      ctx.stroke();
    } else {
      const look = mood === 'madeup' ? Math.sin(clock * 5) * er * 0.4 : mood === 'idk' || mood === 'forget' ? 0 : er * 0.15;
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(ex + look, ey + (mood === 'idk' ? -er * 0.3 : 0), er * 0.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex + look + er * 0.15, ey - er * 0.2, er * 0.15, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = '#7a2a10'; ctx.lineWidth = 1.6; ctx.beginPath();
    if (mood === 'good' || mood === 'summary') ctx.arc(s0 * 0.7, s0 * 0.12, s0 * 0.14, 0.1, Math.PI - 0.6);
    else if (mood === 'madeup') { ctx.moveTo(s0 * 0.6, s0 * 0.22); ctx.lineTo(s0 * 0.85, s0 * 0.18); }
    else if (hij) ctx.arc(s0 * 0.72, s0 * 0.14, s0 * 0.14, 0, Math.PI);
    else ctx.arc(s0 * 0.78, s0 * 0.2, s0 * 0.07, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    if (mood === 'madeup' && moodT < 3) {
      ctx.fillStyle = '#9fd8ff'; const sy = fy0 - s0 * 0.9 + (moodT * 8) % 10;
      ctx.beginPath(); ctx.moveTo(fx0 + s0 * 0.2, sy - 6); ctx.quadraticCurveTo(fx0 + s0 * 0.2 + 5, sy + 2, fx0 + s0 * 0.2, sy + 4); ctx.quadraticCurveTo(fx0 + s0 * 0.2 - 5, sy + 2, fx0 + s0 * 0.2, sy - 6); ctx.fill();
    }
    const label = { think: '…', forget: '?', ask: '🛠', idk: '🤷', hijack: '😈', madeup: '!', summary: '📝', good: '✓' }[mood];
    if (label && moodT < (mood === 'think' ? 9 : 4)) {
      const bx = cx + R * 0.58, by = cy - R * 0.72, br = R * 0.26;
      ctx.fillStyle = '#fffaf0'; ctx.strokeStyle = '#2a1f1a'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(bx - br * 0.9, by + br * 1.0, br * 0.22, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = mood === 'good' ? '#1f7a70' : '#2a1f1a'; ctx.font = `bold ${Math.round(br * 1.05)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, bx, by + 1);
    }
    requestAnimationFrame(frame);
  }

  // ---------- boot ----------
  applyStatic();
  const startLevel = Math.min(10, Math.max(1, Number(query.get('level')) || firstOpen()));
  G.reset(startLevel * 1000 + 1);
  render();
  requestAnimationFrame((ts) => { frame(ts); window.__GA_READY__ = true; });
  window.addEventListener('resize', render);
})();
