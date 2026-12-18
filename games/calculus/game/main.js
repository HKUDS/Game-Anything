// Pencil Line Express — view. Draws the notebook page from rules state every frame, turns pointer
// and keyboard input into kernel actions, and stages the consequences (ink filling under the line,
// the train rolling exactly that far, the tea glass tilting with the slope, stamps and torn tickets).
(async function () {
  const params = new URLSearchParams(location.search);
  const FAST = params.has('fast');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => reduced.matches;           // reduced motion snaps move transitions to their end
  const calm = () => reduced.matches;            // stop idle motion (fast automation keeps the world alive)
  const seed = /^\d+$/.test(params.get('seed') ?? '') ? Number(params.get('seed')) >>> 0 || 1 : 1;
  const tables = {};
  await Promise.all(['en', 'zh-CN'].map(async (code) => {
    const response = await fetch(new URL(`i18n/${code}.json`, document.baseURI));
    tables[code] = await response.json();
  }));
  let lang = params.get('lang') === 'en' ? 'en' : 'zh-CN';
  const t = (key, vars = {}) => String(tables[lang][key] ?? tables.en[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));

  const R = window.GAME_RULES;
  const { DT, BRAKE } = R.consts;
  const M = R.mech;
  const K = window.GAKernel(R);
  const G = K.api;
  const sound = window.GASound;
  // Audio occurrences: the element that shows a consequence carries the same fresh ID that its cue
  // reports, whether or not sound is on.
  const session = Math.random().toString(36).slice(2, 8);
  let occurrences = 0;
  function cue(name, impact, role, options = {}) {
    const occurrence = `${session}/${K.S.turn}/${name}/${++occurrences}`;
    if (impact) impact.dataset.gaAudioOccurrence = occurrence;
    sound.play(name, { ...options, event: { role, occurrence } });
  }
  const $ = (s) => document.querySelector(s);
  const canvas = $('#stage');
  const g = canvas.getContext('2d');
  const nodesEl = $('#nodes');
  const bubbles = $('#bubbles');
  const coach = $('#coach');
  const ui = {
    goal: $('#goal'), clock: $('#clock'), clockMeter: $('#clock-meter'), tickets: $('#tickets'), ticketMeter: $('#ticket-meter'),
    points: $('#points'), pointsMeter: $('#points-meter'), pointsTarget: $('#points-target'), locale: $('#locale'), sound: $('#sound'), pause: $('#pause'), keys: $('#keys'),
    end: $('#end'), endTitle: $('#end-title'), endCause: $('#end-cause'), endLegs: $('#end-legs'), endStamp: $('#end-stamp'), retry: $('#retry'),
  };
  const C = {
    paper: '#fbf7ea', grid: '#cfe3ec', gridStrong: '#9cc8d8', pencil: '#4a4f57', ink: '#2b4c9b', inkFill: 'rgba(91,124,201,0.30)',
    red: '#c2412d', gold: '#c99a2e', highlight: 'rgba(242,214,75,0.55)', green: '#3f7a4f', night: '#26324a', chalk: '#f2d64b',
  };

  // ---- camera ---------------------------------------------------------------------------------
  const WORLD = { w: 1600, h: 900 };
  const cam = { s: 1, ox: 0, oy: 0, W: 0, H: 0 };
  function resize() {
    const dpr = window.devicePixelRatio || 1;
    cam.W = innerWidth; cam.H = innerHeight;
    canvas.width = Math.round(cam.W * dpr); canvas.height = Math.round(cam.H * dpr);
    canvas.style.width = `${cam.W}px`; canvas.style.height = `${cam.H}px`;
    cam.s = Math.min(cam.W / WORLD.w, cam.H / WORLD.h);
    cam.ox = (cam.W - WORLD.w * cam.s) / 2; cam.oy = (cam.H - WORLD.h * cam.s) / 2;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const toScreen = (x, y) => ({ x: cam.ox + x * cam.s, y: cam.oy + y * cam.s });
  const toWorld = (x, y) => ({ x: (x - cam.ox) / cam.s, y: (y - cam.oy) / cam.s });

  // ---- geometry of the chart and track for a leg ------------------------------------------------
  const CH = { x: 170, y: 150, w: 1250, h: 330, vtop: 20 };
  const TR = { x: 260, w: 1260, rail: 770 };
  function chartGeom(L, tNow) {
    const cols = Math.max(Math.ceil((L.due + 12) / DT), Math.ceil(tNow / DT) + 4, 12);
    const cw = CH.w / cols;
    return {
      cols, cw,
      tx: (time) => CH.x + (time / DT) * cw,
      vy: (v) => CH.y + CH.h - (v / CH.vtop) * CH.h,
      vFromY: (y) => (CH.y + CH.h - y) / CH.h * CH.vtop,
    };
  }
  function trackGeom(L) {
    const span = L.mark + L.tol.ok + 60;
    const k = TR.w / span;
    return { k, sx: (m) => TR.x + m * k };
  }

  // ---- pencil helpers -----------------------------------------------------------------------------
  const hash = (a, b) => { const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return x - Math.floor(x); };
  const jit = (x, y, amp = 1.2) => (hash(Math.round(x), Math.round(y)) - 0.5) * 2 * amp;
  function pencilLine(points, width = 2.4, color = C.pencil, amp = 1.1) {
    g.save();
    g.strokeStyle = color; g.lineWidth = width; g.lineCap = 'round'; g.lineJoin = 'round';
    for (let pass = 0; pass < 2; pass += 1) {
      g.globalAlpha = pass ? 0.45 : 0.95;
      g.beginPath();
      points.forEach(([x, y], i) => {
        const px = x + jit(x + pass * 3, y, amp), py = y + jit(y, x + pass * 7, amp);
        if (i) g.lineTo(px, py); else g.moveTo(px, py);
      });
      g.stroke();
    }
    g.restore();
  }
  function text(str, x, y, { size = 18, color = C.pencil, align = 'left', base = 'alphabetic', weight = '600', italic = false } = {}) {
    g.save();
    g.font = `${italic ? 'italic ' : ''}${weight} ${size}px "Trebuchet MS", "Noto Sans CJK SC", "PingFang SC", sans-serif`;
    g.fillStyle = color; g.textAlign = align; g.textBaseline = base;
    g.fillText(str, x, y);
    g.restore();
  }

  // ---- view state -----------------------------------------------------------------------------------
  let ghost = null;             // speed the pencil tip is hovering for the next column
  let keyGhost = null;
  let focusNodes = false;
  let restoringFocus = false;
  let keepFocus = false;        // focus sat on a dot when the last leg ended: return it to the next leg's dots
  let pointerAt = null, restingAt = null;   // last real pointer position; where it rested at the last rebuild   // focus handed back after a rebuild is not a new choice       // after Start, hand keyboard focus to the speed dots          // the same, when the arrow keys put it there (keys start from hold)
  let hoverPreview = null;
  let anim = null;              // rolling segment of the current leg
  let ceremony = null;
  // Only the last column's roll holds the next leg's dots back; the stamp after it can be skipped by a move.
  const rolling = () => Boolean(ceremony?.roll) && now() - ceremony.start < ceremony.roll.dur;          // finished leg being staged before the next leg shows
  let flashes = [];             // red circles and torn tickets
  let drag = null;
  let suppressClick = false;
  let lastCoach = { key: 'coach.start', vars: {}, tone: '' };
  let endShownFor = -1;
  let trainActor = null;
  let lastActionId = null;      // the move the train is acting out, for the life witness
  const now = () => (window.GAPlayTime ? window.GAPlayTime() : performance.now());
  // Idle motion (bob, sway, blink) runs on time since the run started, so two runs started together look alike.
  let ambientEpoch = 0;
  const amb = () => now() - ambientEpoch;
  const playing = () => G.status() === 'playing' && document.documentElement.dataset.gaState !== 'paused';

  // ---- drawing ------------------------------------------------------------------------------------------
  function drawPaper() {
    g.fillStyle = C.paper; g.fillRect(-2000, -2000, 6000, 6000);
    g.strokeStyle = C.grid; g.lineWidth = 1; g.globalAlpha = 0.55;
    g.beginPath();
    for (let x = 0; x <= WORLD.w; x += 25) { g.moveTo(x, 0); g.lineTo(x, WORLD.h); }
    for (let y = 0; y <= WORLD.h; y += 25) { g.moveTo(0, y); g.lineTo(WORLD.w, y); }
    g.stroke(); g.globalAlpha = 1;
    g.strokeStyle = 'rgba(194,65,45,0.45)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(80, 0); g.lineTo(80, WORLD.h); g.stroke();
    for (let y = 40; y < WORLD.h; y += 70) {
      g.fillStyle = '#e9e1cb'; g.beginPath(); g.arc(36, y, 11, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#b8ad92'; g.lineWidth = 1.5; g.stroke();
    }
  }

  function drawChart(L, trace, partial, tNow, finished) {
    const geo = chartGeom(L, tNow);
    // chart paper
    g.fillStyle = 'rgba(255,253,245,0.9)'; g.fillRect(CH.x, CH.y, CH.w, CH.h);
    g.lineWidth = 1;
    for (let c = 0; c <= geo.cols; c += 1) {
      g.strokeStyle = c % 5 === 0 ? C.gridStrong : C.grid;
      g.beginPath(); g.moveTo(geo.tx(c * DT), CH.y); g.lineTo(geo.tx(c * DT), CH.y + CH.h); g.stroke();
    }
    for (let v = 0; v <= CH.vtop; v += 2) {
      g.strokeStyle = v % 10 === 0 ? C.gridStrong : C.grid;
      g.beginPath(); g.moveTo(CH.x, geo.vy(v)); g.lineTo(CH.x + CH.w, geo.vy(v)); g.stroke();
    }
    pencilLine([[CH.x, CH.y - 6], [CH.x, CH.y + CH.h], [CH.x + CH.w + 8, CH.y + CH.h]], 2.2);
    for (let v = 0; v <= CH.vtop; v += 4) text(String(v), CH.x - 12, geo.vy(v) + 6, { size: 16, align: 'right' });
    const step = geo.cols > 30 ? 4 : 2;
    for (let c = 0; c <= geo.cols; c += step) text(String(c * DT), geo.tx(c * DT), CH.y + CH.h + 22, { size: 15, align: 'center' });
    text(t('chart.speed'), CH.x - 8, CH.y - 14, { size: 16, align: 'left', italic: true });
    text(t('chart.time'), CH.x + CH.w, CH.y + CH.h + 44, { size: 16, align: 'right', italic: true });
    text(t('chart.cell'), CH.x + 10, CH.y + 22, { size: 15, color: C.ink, italic: true });
    // timetable and signal lines
    const dueX = geo.tx(L.due);
    g.save(); g.setLineDash([8, 6]); g.strokeStyle = C.red; g.lineWidth = 2;
    g.beginPath(); g.moveTo(dueX, CH.y - 4); g.lineTo(dueX, CH.y + CH.h); g.stroke(); g.restore();
    text(t('chart.due', { due: L.due }), dueX - 6, CH.y - 10, { size: 15, color: C.red, align: 'right' });
    if (L.signal) {
      const cx = geo.tx(L.signal.clear);
      g.save(); g.setLineDash([3, 5]); g.strokeStyle = C.green; g.lineWidth = 2;
      g.beginPath(); g.moveTo(cx, CH.y + 30); g.lineTo(cx, CH.y + CH.h); g.stroke(); g.restore();
      text(t('chart.clear', { clear: L.signal.clear }), cx + 6, CH.y + 44, { size: 14, color: C.green });
    }
    // ink area under the drawn line (and the part of the current segment rolled so far)
    const pts = trace.map((p) => [geo.tx(p.t), geo.vy(p.v)]);
    if (partial) {
      const tau = partial.prog * DT;
      pts.push([geo.tx(partial.t0 + tau), geo.vy(M.speedAt(partial.v0, partial.v1, tau))]);
    }
    if (pts.length > 1) {
      g.save();
      g.beginPath();
      g.moveTo(pts[0][0], geo.vy(0));
      for (const [x, y] of pts) g.lineTo(x, y);
      g.lineTo(pts.at(-1)[0], geo.vy(0)); g.closePath();
      g.fillStyle = C.inkFill; g.fill();
      g.clip();
      g.strokeStyle = 'rgba(43,76,155,0.55)'; g.lineWidth = 1.4;
      g.beginPath();
      for (let d = -CH.h; d < CH.w + CH.h; d += 11) { g.moveTo(CH.x + d, CH.y + CH.h); g.lineTo(CH.x + d + CH.h, CH.y); }
      g.stroke();
      g.restore();
      pencilLine(pts, 3, C.ink, 0.8);
    }
    // the planned (full) current segment while rolling, as a faint pencil guide
    if (partial) {
      const a = [geo.tx(partial.t0), geo.vy(partial.v0)], b = [geo.tx(partial.t0 + DT), geo.vy(partial.v1)];
      g.save(); g.globalAlpha = 0.4; pencilLine([a, b], 2, C.pencil, 0.6); g.restore();
    }
    // ghost of the next column
    const last = trace.at(-1);
    if (!finished && !partial && ghost !== null && last) {
      const a = [geo.tx(last.t), geo.vy(last.v)], b = [geo.tx(last.t + DT), geo.vy(ghost)];
      g.save();
      g.beginPath(); g.moveTo(a[0], geo.vy(0)); g.lineTo(...a); g.lineTo(...b); g.lineTo(b[0], geo.vy(0)); g.closePath();
      g.fillStyle = C.highlight; g.fill();
      g.setLineDash([7, 5]); g.strokeStyle = last.v - ghost > BRAKE ? C.red : C.pencil; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke();
      g.restore();
      const metres = M.area(last.v, ghost);
      text(`+${metres} m`, (a[0] + b[0]) / 2, geo.vy(0) - 10, { size: 16, color: C.ink, align: 'center', weight: '700' });
    }
    // pencil tip at the current node
    if (last && !finished) drawPencil(geo.tx((partial ? partial.t0 + partial.prog * DT : last.t)), geo.vy(partial ? M.speedAt(partial.v0, partial.v1, partial.prog * DT) : last.v));
    return geo;
  }
  function drawPencil(x, y) {
    const bob = 0;   // the pencil holds still between moves; only the train and platform idle
    g.save(); g.translate(x, y + bob); g.rotate(-0.75);
    g.fillStyle = '#f2c14e'; g.fillRect(4, -5, 46, 10);
    g.fillStyle = '#e8b4a0'; g.fillRect(50, -5, 9, 10);
    g.fillStyle = '#f5deb3'; g.beginPath(); g.moveTo(4, -5); g.lineTo(-8, 0); g.lineTo(4, 5); g.closePath(); g.fill();
    g.fillStyle = C.pencil; g.beginPath(); g.moveTo(-3, -1.8); g.lineTo(-8, 0); g.lineTo(-3, 1.8); g.closePath(); g.fill();
    g.restore();
  }

  function drawTrack(L, pos, v, tNow, finished, record) {
    const tg = trackGeom(L);
    const y = TR.rail;
    // background hills and trees, in pencil
    pencilLine([[TR.x - 20, y - 70], [TR.x + 200, y - 120], [TR.x + 420, y - 80], [TR.x + 700, y - 135], [TR.x + 1000, y - 90], [TR.x + 1250, y - 130], [TR.x + TR.w + 30, y - 85]], 1.6, '#9aa0a8', 2);
    // doodled clouds drift slowly and the tree crowns sway: the notebook world idles while you think
    const drift = calm() ? 0 : amb() / 55;
    for (let i = 0; i < 3; i += 1) {
      const span = TR.w + 240;
      const cx = TR.x - 120 + ((i * 520 + 160 + drift * (1 + i * 0.25)) % span), cy = y - 172 + i * 9;
      g.save(); g.strokeStyle = '#a9b6c4'; g.lineWidth = 1.8; g.lineCap = 'round';
      g.beginPath(); g.arc(cx - 22, cy + 4, 14, Math.PI * 0.55, Math.PI * 1.6); g.arc(cx, cy - 6, 19, Math.PI * 1.1, Math.PI * 1.95);
      g.arc(cx + 24, cy + 3, 14, Math.PI * 1.4, Math.PI * 0.45); g.lineTo(cx - 24, cy + 18); g.stroke(); g.restore();
    }
    for (let i = 0; i < 7; i += 1) {
      const tx = TR.x + 90 + i * 205, ty = y - 40;
      const lean = calm() ? 0 : Math.sin(amb() / 650 + i * 1.7) * 3;
      pencilLine([[tx, ty], [tx + lean * 0.3, ty - 26]], 2, '#8a8f96');
      g.save(); g.strokeStyle = '#8a8f96'; g.lineWidth = 1.6; g.beginPath(); g.arc(tx + lean, ty - 38, 14, 0, Math.PI * 2); g.stroke(); g.restore();
    }
    // rails and sleepers
    for (let m = 0; m <= L.mark + L.tol.ok + 50; m += 8) {
      const x = tg.sx(m);
      pencilLine([[x, y + 4], [x, y + 14]], 2, '#8b7f6a', 0.6);
    }
    pencilLine([[TR.x - 10, y], [TR.x + TR.w + 10, y]], 3, C.pencil, 0.6);
    pencilLine([[TR.x - 10, y + 10], [TR.x + TR.w + 10, y + 10]], 2, C.pencil, 0.6);
    for (let m = 0; m <= L.mark + L.tol.ok + 40; m += 40) {
      const x = tg.sx(m);
      pencilLine([[x, y + 18], [x, y + 28]], 1.5);
      if (m % 80 === 0) text(`${m}`, x, y + 46, { size: 14, align: 'center', color: '#6b717a' });
    }
    // speed restriction zone: hatched stretch and a round sign
    if (L.zone) {
      const a = tg.sx(L.zone.from), b = tg.sx(L.zone.to);
      g.save(); g.beginPath(); g.rect(a, y - 6, b - a, 22); g.clip();
      g.strokeStyle = 'rgba(194,65,45,0.6)'; g.lineWidth = 2; g.beginPath();
      for (let d = a - 30; d < b; d += 9) { g.moveTo(d, y + 16); g.lineTo(d + 22, y - 6); }
      g.stroke(); g.restore();
      const inside = pos >= L.zone.from && pos <= L.zone.to;
      pencilLine([[a, y - 4], [a, y - 64]], 2.2);
      g.save(); g.fillStyle = '#fffdf5'; g.strokeStyle = C.red; g.lineWidth = inside ? 5 : 3.5;
      g.beginPath(); g.arc(a, y - 84, 22, 0, Math.PI * 2); g.fill(); g.stroke(); g.restore();
      text(t('track.limit', { limit: L.zone.limit }), a, y - 77, { size: 20, align: 'center', weight: '800', color: C.ink });
    }
    // signal post
    if (L.signal) {
      const x = tg.sx(L.signal.at);
      // A leg that ran the red keeps the lamp red: it shows what the train passed, not the clock after.
      const green = tNow >= L.signal.clear && !record?.spad;
      pencilLine([[x, y - 4], [x, y - 92]], 2.6);
      g.save(); g.fillStyle = C.night; g.fillRect(x - 12, y - 132, 24, 46);
      g.fillStyle = green ? '#57c26a' : '#e2533d';
      g.shadowColor = g.fillStyle; g.shadowBlur = calm() ? 0 : 12;
      g.beginPath(); g.arc(x, green ? y - 100 : y - 119, 8, 0, Math.PI * 2); g.fill();
      g.restore();
      drawKeeper(x + 34, y - 4, green);
    } else {
      drawKeeper(tg.sx(L.mark * 0.45), y - 4, true);
    }
    // destination platform, chalk mark, buffer stop, gold band
    const p0 = tg.sx(L.mark - L.tol.ok), p1 = tg.sx(L.mark + L.tol.ok);
    g.save(); g.fillStyle = '#efe6cc'; g.fillRect(p0, y - 30, p1 - p0, 24); g.restore();
    pencilLine([[p0, y - 6], [p0, y - 30], [p1, y - 30], [p1, y - 6]], 2);
    g.save(); g.fillStyle = 'rgba(201,154,46,0.35)'; g.fillRect(tg.sx(L.mark - L.tol.gold), y - 30, Math.max(3, tg.sx(L.mark + L.tol.gold) - tg.sx(L.mark - L.tol.gold)), 24); g.restore();
    const mx = tg.sx(L.mark);
    pencilLine([[mx - 9, y - 27], [mx + 9, y - 9]], 4, C.chalk, 0.3);
    pencilLine([[mx + 9, y - 27], [mx - 9, y - 9]], 4, C.chalk, 0.3);
    text(t('track.mark'), mx, y - 36, { size: 13, align: 'center', color: '#8a6d1c' });
    const bx = p1 + 6;
    const crashed = record?.overrun;
    const shake = crashed && !calm() ? Math.sin(amb() / 30) * 3 : 0;
    pencilLine([[bx + shake, y - 2], [bx + shake, y - 36], [bx + 16 + shake, y - 36], [bx + 16 + shake, y - 2]], 3, crashed ? C.red : C.pencil);
    if (crashed) scribble(bx + 8, y - 30, 34);
    // start platform
    pencilLine([[tg.sx(0) - 40, y - 30], [tg.sx(0), y - 30], [tg.sx(0), y - 6]], 2);
    // commuters and the platform cat
    const arrivedGood = record && !record.overrun && record.medal !== 'none';
    for (let i = 0; i < 3; i += 1) drawCommuter(p0 + 4 + i * 16, y - 30, arrivedGood);
    drawCat(p1 - 18, y - 30, pos, v, L, arrivedGood && record.medal === 'gold');
    // the train
    drawTrain(tg, pos, v, y);
    // distance to the mark
    if (!finished && G.status() === 'playing') {
      const d = Math.round(L.mark - pos);
      const x = tg.sx(pos);
      const label = d >= 0 ? t('track.toGo', { d }) : t('track.past', { d: -d });
      const lx = Math.max(TR.x + 40, Math.min(TR.x + TR.w - 80, x));
      // paper backing so a drifting cloud never dims the distance
      g.save(); g.font = '700 18px sans-serif'; const lw = g.measureText(label).width + 14; g.restore();
      g.save(); g.fillStyle = 'rgba(251,247,234,0.92)'; g.beginPath(); g.roundRect(lx - lw / 2, y - 167, lw, 24, 6); g.fill(); g.restore();
      text(label, lx, y - 150, { size: 18, align: 'center', color: C.ink, weight: '700' });
      pencilLine([[x, y - 140], [x, y - 120]], 1.5, C.ink);
    }
    return tg;
  }
  function scribble(x, y, r) {
    g.save(); g.strokeStyle = C.red; g.lineWidth = 2; g.beginPath();
    for (let i = 0; i < 26; i += 1) {
      const a = hash(i, 3) * Math.PI * 2, rr = r * (0.4 + hash(i, 9) * 0.6);
      if (i) g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    g.stroke(); g.restore();
  }
  function drawTrain(tg, pos, v, y) {
    const front = tg.sx(pos);
    const len = 150;
    const x0 = front - len;
    const bounce = calm() || v === 0 ? 0 : Math.sin(amb() / 60) * 0.8;
    g.save(); g.translate(0, bounce);
    // two cars
    for (const [cx, w] of [[x0, 70], [x0 + 76, 74]]) {
      g.fillStyle = '#fffdf5'; g.fillRect(cx, y - 52, w, 40);
      g.fillStyle = 'rgba(43,76,155,0.18)'; g.fillRect(cx, y - 30, w, 8);
      pencilLine([[cx, y - 12], [cx, y - 52], [cx + w, y - 52], [cx + w, y - 12], [cx, y - 12]], 2.4, C.ink, 0.7);
      for (let i = 0; i < 3; i += 1) {
        g.save(); g.strokeStyle = C.ink; g.lineWidth = 1.8; g.beginPath(); g.arc(cx + 14 + i * 20, y - 40, 6, 0, Math.PI * 2); g.stroke(); g.restore();
      }
    }
    // cab nose with driver
    pencilLine([[front - 6, y - 52], [front + 6, y - 38], [front + 6, y - 12], [front - 6, y - 12]], 2.4, C.ink, 0.7);
    g.save(); g.strokeStyle = C.pencil; g.lineWidth = 1.6; g.beginPath(); g.arc(front - 12, y - 41, 4, 0, Math.PI * 2); g.stroke(); g.restore();
    g.restore();
    // wheels turn with distance
    const turn = pos / 1.5;
    for (const wx of [x0 + 12, x0 + 56, x0 + 90, x0 + 134]) {
      g.save(); g.translate(wx, y - 7); g.rotate(turn);
      g.strokeStyle = C.pencil; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 7, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.moveTo(-7, 0); g.lineTo(7, 0); g.stroke();
      g.restore();
    }
    if (v > 0 && !calm()) {
      for (let i = 0; i < Math.min(4, Math.ceil(v / 5)); i += 1) pencilLine([[x0 - 10 - i * 4, y - 46 + i * 9], [x0 - 34 - v * 2 - i * 4, y - 46 + i * 9]], 1.4, '#9aa0a8', 0.5);
    }
    const root = toScreen(front - len / 2, y);
    const tl = toScreen(x0, y - 56);
    const br = toScreen(front + 8, y);
    // The cab nose with the driver is the train's face: what the player watches arrive.
    const f0 = toScreen(front - 22, y - 54), f1 = toScreen(front + 8, y - 28);
    trainActor = {
      id: 'train', kind: 'actor', layer: canvas,
      bounds: { x: tl.x, y: tl.y, width: br.x - tl.x, height: br.y - tl.y }, height: br.y - tl.y,
      face: { x: f0.x, y: f0.y, width: f1.x - f0.x, height: f1.y - f0.y },
      root, contact: { point: root, surface: root },
    };
  }
  function drawCommuter(x, y, cheer) {
    const lift = cheer && !calm() ? Math.abs(Math.sin(amb() / 160)) * 6 : 0;
    // Waiting passengers shift their weight a little while the train is away.
    const lean = cheer || calm() ? 0 : Math.sin(amb() / 260 + x * 0.7) * 2.5;
    pencilLine([[x, y], [x + 4, y - 12], [x + 8, y]], 1.6);
    pencilLine([[x + 4, y - 12], [x + 4 + lean, y - 26 - lift]], 1.6);
    pencilLine(cheer ? [[x - 4, y - 34 - lift], [x + 4, y - 22 - lift], [x + 12, y - 34 - lift]] : [[x - 2 + lean, y - 14], [x + 4 + lean, y - 22], [x + 10 + lean, y - 14]], 1.6);
    g.save(); g.strokeStyle = C.pencil; g.lineWidth = 1.6; g.beginPath(); g.arc(x + 4 + lean, y - 31 - lift, 5, 0, Math.PI * 2); g.stroke(); g.restore();
  }
  function drawCat(x, y, pos, v, L, jump) {
    const close = L.mark - pos < 70 && v > 6;
    const blink = !calm() && Math.floor(amb() / 1800) % 5 === 0 && (amb() % 1800) < 140;
    const hop = jump && !calm() ? Math.abs(Math.sin(amb() / 200)) * 10 : 0;
    const squash = close ? 0.55 : 1;
    g.save(); g.translate(x, y - hop); g.scale(1, squash);
    g.strokeStyle = C.pencil; g.lineWidth = 2; g.fillStyle = '#fffdf5';
    g.beginPath(); g.ellipse(0, -10, 12, 10, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.beginPath(); g.arc(0, -26, 8, 0, Math.PI * 2); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(-7, -30); g.lineTo(-5, -38); g.lineTo(-2, -32); g.moveTo(7, -30); g.lineTo(5, -38); g.lineTo(2, -32); g.stroke();
    g.beginPath(); g.moveTo(12, -8); g.quadraticCurveTo(24 + (calm() ? 0 : Math.sin(amb() / 150) * 5), -14 + (calm() ? 0 : Math.sin(amb() / 190) * 7), 20, -26); g.stroke();
    if (!blink) { g.fillStyle = C.pencil; g.fillRect(-4, -28, 2, 2.5); g.fillRect(2, -28, 2, 2.5); }
    g.restore();
  }
  function drawKeeper(x, y, green) {
    const sway = calm() ? 0 : Math.sin(amb() / 520) * 0.25;
    pencilLine([[x - 6, y], [x, y - 18], [x + 6, y]], 1.8);
    pencilLine([[x, y - 18], [x, y - 40]], 1.8);
    g.save(); g.strokeStyle = C.pencil; g.lineWidth = 1.8; g.beginPath(); g.arc(x, y - 47, 6, 0, Math.PI * 2); g.stroke(); g.restore();
    g.save(); g.translate(x, y - 36); g.rotate(-0.6 + sway);
    pencilLine([[0, 0], [16, 0]], 1.8);
    g.fillStyle = green ? 'rgba(87,194,106,0.8)' : 'rgba(242,180,60,0.9)'; g.fillRect(14, -2, 8, 10);
    g.restore();
  }
  // The cab's tea glass tilts with the slope of the line: the acceleration, dv/dt.
  function drawTea(accel, spilt) {
    const x = 1510, y = 300;
    g.save(); g.translate(x, y);
    g.strokeStyle = C.pencil; g.lineWidth = 2; g.fillStyle = 'rgba(255,253,245,0.95)';
    g.beginPath(); g.roundRect(-58, -48, 116, 104, 14); g.fill(); g.stroke();
    const tilt = Math.max(-0.6, Math.min(0.6, -accel * 0.32));
    g.beginPath(); g.moveTo(-20, -22); g.lineTo(-15, 30); g.lineTo(15, 30); g.lineTo(20, -22); g.stroke();
    g.save(); g.beginPath(); g.moveTo(-20, -22); g.lineTo(-15, 30); g.lineTo(15, 30); g.lineTo(20, -22); g.closePath(); g.clip();
    g.translate(0, 2); g.rotate(tilt); g.fillStyle = 'rgba(176,112,52,0.75)'; g.fillRect(-40, -4, 80, 60); g.restore();
    if (spilt) {
      g.fillStyle = 'rgba(176,112,52,0.75)';
      for (let i = 0; i < 4; i += 1) { g.beginPath(); g.ellipse(-30 + i * 18, 40 + (i % 2) * 4, 7, 3, 0, 0, Math.PI * 2); g.fill(); }
    }
    g.restore();
    text(`${accel > 0 ? '+' : ''}${accel.toFixed(accel % 1 ? 1 : 0)} m/s²`, x, y + 76, { size: 15, align: 'center', color: Math.abs(accel) > 1 ? C.red : C.pencil });
  }
  function drawStamp(record, prog) {
    const tg = trackGeom(ceremony.L);
    const x = Math.min(TR.x + TR.w - 120, tg.sx(ceremony.L.mark)), y = TR.rail - 170;
    const s = still() ? 1 : 1 + Math.max(0, 0.6 - prog * 1.4);
    const color = record.medal === 'gold' ? C.gold : record.medal === 'none' ? C.red : record.medal === 'silver' ? '#7d8794' : '#a0673a';
    g.save(); g.translate(x, y); g.rotate(-0.18); g.scale(s, s);
    g.globalAlpha = still() ? 1 : Math.min(1, prog * 3);
    g.strokeStyle = color; g.lineWidth = 5;
    g.beginPath(); g.arc(0, 0, 58, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 49, 0, Math.PI * 2); g.stroke();
    text(t(`medal.${record.medal}`), 0, 8, { size: 26, align: 'center', color, weight: '800' });
    g.restore();
  }
  function drawEnding(status) {
    if (status === 'won') {
      g.save();
      const cx = WORLD.w / 2, cy = 330;
      for (let i = 0; i < 24; i += 1) {
        const a = i / 24 * Math.PI * 2 + (calm() ? 0 : amb() / 4000);
        g.strokeStyle = i % 2 ? 'rgba(201,154,46,0.55)' : 'rgba(242,214,75,0.55)'; g.lineWidth = 10;
        g.beginPath(); g.moveTo(cx + Math.cos(a) * 140, cy + Math.sin(a) * 140); g.lineTo(cx + Math.cos(a) * 420, cy + Math.sin(a) * 420); g.stroke();
      }
      g.restore();
    } else if (status === 'lost') {
      g.save(); g.fillStyle = 'rgba(38,50,74,0.28)'; g.fillRect(-2000, -2000, 6000, 6000); g.restore();
      g.save(); g.strokeStyle = C.red; g.lineWidth = 14; g.lineCap = 'round';
      g.beginPath(); g.moveTo(560, 180); g.lineTo(1040, 520); g.moveTo(1040, 180); g.lineTo(560, 520); g.stroke(); g.restore();
    }
  }
  function drawFlashes() {
    const time = now();
    flashes = flashes.filter((f) => time - f.start < (still() ? 1e12 : 1600) && f.revision === K.S.turn);
    for (const f of flashes) {
      const k = still() ? 1 : Math.min(1, (time - f.start) / 400);
      g.save(); g.strokeStyle = C.red; g.lineWidth = 4; g.globalAlpha = 0.85;
      g.beginPath(); g.ellipse(f.x, f.y, f.r * k, f.r * 0.7 * k, -0.2, 0, Math.PI * 2 * k); g.stroke(); g.restore();
    }
  }

  function frame() {
    const time = now();
    g.save(); g.translate(cam.ox, cam.oy); g.scale(cam.s, cam.s);
    drawPaper();
    const S = K.S;
    const status = G.status();
    if (ceremony && time - ceremony.start > ceremony.dur) ceremony = null;
    // Reduced motion switched on mid-move: show where the move ends, now.
    if (still()) { anim = null; if (ceremony?.roll) ceremony.roll = null; }
    if (anim && (time - anim.start > anim.dur || anim.legIndex !== S.leg)) anim = null;
    let L, trace, pos, v, tNow, partial = null, finished = false, record = null, accel = 0, spilt = false;
    if (ceremony) {
      L = ceremony.L; record = ceremony.record; finished = true;
      const roll = ceremony.roll;
      const prog = roll ? Math.min(1, (time - ceremony.start) / roll.dur) : 1;
      if (roll && prog < 1) {
        partial = { ...roll, prog };
        trace = ceremony.trace.slice(0, -1);
        pos = M.posAt(roll.s0, roll.v0, roll.v1, prog * DT);
        v = M.speedAt(roll.v0, roll.v1, prog * DT);
        if (record.overrun) pos = Math.min(pos, L.mark + L.tol.ok + 6);
      } else {
        trace = ceremony.trace; pos = record.overrun ? L.mark + L.tol.ok + 6 : ceremony.trace.at(-1).s; v = 0;
      }
      tNow = ceremony.trace.at(-1).t;
      accel = roll ? (roll.v1 - roll.v0) / DT : 0;
      spilt = record.spill;
    } else {
      L = S.legs[Math.min(S.leg, S.legs.length - 1)];
      trace = S.trace; tNow = S.t; pos = S.pos; v = S.v;
      if (status !== 'playing' && S.lastLeg) record = S.lastLeg.record;
      if (anim) {
        const prog = Math.min(1, (time - anim.start) / anim.dur);
        partial = { ...anim, prog };
        trace = S.trace.slice(0, -1);
        pos = M.posAt(anim.s0, anim.v0, anim.v1, prog * DT);
        v = M.speedAt(anim.v0, anim.v1, prog * DT);
        tNow = anim.t0 + prog * DT;
      }
      const lastSeg = S.last && S.last.legIndex === S.leg ? S.last : null;
      accel = lastSeg ? (lastSeg.v1 - lastSeg.v0) / DT : 0;
      if (ghost !== null && !anim) accel = (ghost - S.v) / DT;
      spilt = S.flags.spill;
    }
    drawChart(L, trace, partial, tNow, finished);
    drawTrack(L, pos, v, tNow, finished && (!ceremony?.roll || time - ceremony.start >= ceremony.roll.dur), record);
    drawTea(accel, spilt);
    drawFlashes();
    if (ceremony && (!ceremony.roll || time - ceremony.start >= ceremony.roll.dur)) {
      drawStamp(ceremony.record, (time - ceremony.start - (ceremony.roll?.dur ?? 0)) / 900);
    }
    if (!ceremony && status !== 'playing') drawEnding(status);
    g.restore();
    syncOverlay();
    requestAnimationFrame(frame);
  }

  // ---- DOM overlay: nodes for the next column, prompt, HUD, end card ----------------------------------
  let overlayKey = '';
  function syncOverlay() {
    const S = K.S;
    const busy = rolling() || Boolean(anim);
    const key = [S.turn, S.leg, lang, cam.W, cam.H, busy, G.status()].join('|');
    if (key === overlayKey) {
      // Hover and keyboard choice only move the highlight; the buttons stay the same elements.
      for (const b of nodesEl.querySelectorAll('.node')) {
        const on = ghost === Number(b.dataset.gaAction.slice(6));
        if (on !== b.hasAttribute('data-ghost')) b.toggleAttribute('data-ghost', on);
      }
      return;
    }
    overlayKey = key;
    layout();
  }
  // Exact consequences of each reachable node, from a silent rules probe on a snapshot.
  let lastPreview = null;
  function probeAll(acts) {
    const out = new Map();
    const snap = G.snapshot();
    const b0 = K.S;
    const before = { leg: b0.leg, done: b0.done.length, pos: b0.pos, v: b0.v, t: b0.t, points: b0.points, tickets: b0.tickets, fined: b0.flags.speeding };
    const L = b0.legs[Math.min(b0.leg, b0.legs.length - 1)];
    for (const a of acts) {
      let after;
      G.withoutNotifications(() => { G.step(a.id); after = G.state(); G.restore(snap); });
      const sameLeg = after.leg === before.leg && after.done.length === before.done;
      const metres = sameLeg ? after.pos - before.pos : M.area(before.v, a.n);
      const kinds = new Set(after.ev.map((e) => e.kind));
      // Past this point not even the emergency brake stops the train before the platform end.
      const stuck = sameLeg && a.n > 0 && after.pos + M.stopDistance(a.n, M.EMERGENCY) > L.mark + L.tol.ok;
      // Past this point the red signal can no longer be held before its clear time.
      const doomedRed = sameLeg && !after.out && !kinds.has('spad') && M.committedToRed(L, after.t, after.pos, a.n);
      // Each restriction fines once; later columns over the limit still deserve a word.
      const overLimit = !kinds.has('speeding') && before.fined && M.judge(L, before.t, before.pos, before.v, a.n).speeding;
      out.set(a.id, { metres, points: after.points - before.points, tickets: after.tickets - before.tickets,
        torn: after.ev.filter((e) => e.kind === 'ticket').length, refill: !sameLeg && !after.out, kinds, stuck, doomedRed, overLimit,
        lost: after.out === 'lost' && after.cause !== 'stars' });
    }
    return out;
  }
  // The label reads rightwards when it fits before the tea cup, else leftwards when it fits before
  // the page edge; a label that fits neither side shrinks and takes the roomier side.
  function placeLabel(b, x) {
    const right = toScreen(1440, 0).x - x - 8, left = x - 8;
    let w = b.getBoundingClientRect().width;
    if (w > right && w > left) { b.classList.add('compact'); w = b.getBoundingClientRect().width; }
    const flip = w > right && (w <= left || left > right);
    b.classList.toggle('flip', flip);
    b.style.left = `${flip ? x + 11 : x - 11}px`;
  }
  function legalSpeeds() { return G.legalActions().map((a) => ({ ...a, n: Number(a.id.slice(6)) })); }
  function layout() {
    const status = G.status();
    // Probe first: stepping mutates the live state object and restore swaps in a fresh one.
    const preview = status === 'playing' ? probeAll(legalSpeeds()) : null;
    lastPreview = preview;
    const S = K.S;
    const L = S.legs[Math.min(S.leg, S.legs.length - 1)];
    const geo = chartGeom(L, S.t);
    const busy = rolling();
    // Keyboard focus survives the rebuild: it returns to the same speed, or to hold after a move.
    const focused = nodesEl.contains(document.activeElement) ? Number(document.activeElement.dataset.gaAction?.slice(6)) : null;
    // Dots are hidden during a leg-end roll, which drops focus: keep the wish until they show again.
    if (focused !== null || keepFocus) focusNodes = true;
    const wantFocus = focusNodes;
    restingAt = pointerAt;
    nodesEl.replaceChildren();
    if (status === 'playing') {
      const acts = legalSpeeds();
      const x = geo.tx(S.t + DT);
      const unit = (CH.h / CH.vtop) * cam.s;
      const h = Math.max(12, unit * 2 - 2);
      for (const a of acts) {
        const p = toScreen(x, geo.vy(a.n));
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'node';
        b.dataset.gaAction = a.id;
        b.dataset.type = a.type;
        b.dataset.gaWorldObject = 'speed-line';
        b.setAttribute('aria-label', t('tip.speed', { n: a.n }));
        Object.assign(b.style, { left: `${p.x - 11}px`, top: `${p.y - h / 2}px`, height: `${h}px` });
        if (ghost === a.n) b.dataset.ghost = '';
        const r = preview.get(a.id);
        const tip = document.createElement('span');
        tip.className = 'tip';
        tip.dataset.gaPreview = '';
        const metres = document.createElement('span');
        metres.textContent = t('tip.metres', { m: r.metres });
        tip.append(metres);
        if (r.points) {
          const pts = document.createElement('span');
          pts.dataset.gaDelta = 'points';
          pts.dataset.gaValue = String(r.points);
          pts.textContent = ` · ${t('tip.points', { n: r.points })}`;
          tip.append(pts);
        }
        const note = (text, delta) => {
          const s = document.createElement('span');
          s.className = 'bad';
          if (delta !== undefined) { s.dataset.gaDelta = 'tickets'; s.dataset.gaValue = String(delta); }
          s.textContent = ` · ${text}`;
          tip.append(s);
        };
        // What the column itself causes, in words, then its ticket cost.
        for (const kind of ['overrun', 'spad', 'speeding', 'late', 'cancelled']) if (r.kinds.has(kind)) note(t(`tip.${kind}`));
        if (r.overLimit) note(t('tip.overLimit'));
        if (r.stuck) note(t('tip.stuck'));
        if (r.doomedRed) note(t('tip.doomedRed'));
        if (a.type === 'emergency') note(t('tip.spill'));
        if (r.refill) {
          // Arriving hands out the next leg's fresh book: say what is torn first, then the net change.
          if (r.tickets) {
            const s = document.createElement('span');
            if (r.torn) s.className = 'bad';
            s.dataset.gaDelta = 'tickets'; s.dataset.gaValue = String(r.tickets);
            s.textContent = ` · ${t(r.torn ? 'tip.tornBook' : 'tip.newBook', { torn: r.torn, book: S.ticketBook, n: `+${r.tickets}` })}`;
            tip.append(s);
          } else if (r.torn) note(t('tip.tickets', { n: -r.torn }));
        } else if (r.tickets) note(t('tip.tickets', { n: r.tickets }), r.tickets);
        b.append(tip);
        if (busy) b.style.visibility = 'hidden';
        nodesEl.append(b);
        placeLabel(b, p.x);
      }
      if (wantFocus && !busy) {
        const all = [...nodesEl.querySelectorAll('.node')];
        const byN = (n) => all.find((el) => Number(el.dataset.gaAction.slice(6)) === n);
        const target = (focused !== null && byN(focused)) || byN(S.v) || all[0];
        if (target) { restoringFocus = true; target.focus({ preventScroll: true }); restoringFocus = false; focusNodes = false; keepFocus = false; }
      }
      if (S.turn === 0 && !busy) {
        const first = acts.find((a) => a.n === Math.min(L.vmax, 4)) ?? acts.at(-1);
        const el = nodesEl.querySelector(`[data-ga-action="${first.id}"]`);
        if (el) {
          const p = toScreen(x, geo.vy(first.n));
          const prompt = document.createElement('span');
          prompt.className = 'prompt';
          prompt.dataset.gaPrompt = first.id;
          prompt.textContent = t('coach.firstPrompt');
          Object.assign(prompt.style, { left: `${p.x - 4}px`, top: `${p.y - h / 2 - 6}px` });
          nodesEl.append(prompt);
        }
      }
    }
    hud();
    renderEnd();
  }
  function hud() {
    const S = K.S;
    const total = S.legs.length;
    // While a finished leg is staged, the header still describes that leg; the next one follows.
    const staged = ceremony && G.status() === 'playing' ? ceremony.record : null;
    const L = staged ? ceremony.L : S.legs[Math.min(S.leg, S.legs.length - 1)];
    const legNo = staged ? Number(staged.id.slice(4)) : Math.min(S.leg + 1, total);
    const now = staged ? staged.time : S.t;
    ui.goal.textContent = t('goal', { n: legNo, total, from: t(`station.${L.from}`), to: t(`station.${L.to}`), mark: L.mark, due: L.due });
    if (staged) ui.goal.textContent += ` ${t('goal.staged', { medal: t(`medal.${staged.medal}`) })}`;
    else if (S.t > 0 && !S.out && S.leg < total) {
      const d = Math.round(L.mark - S.pos);
      ui.goal.textContent += ` ${d >= 0 ? t('goal.left', { d }) : t('goal.past', { d: -d })}`;
    }
    ui.clock.textContent = t('hud.clockValue', { t: now, due: L.due });
    const level = (staged ? staged.late : S.flags.late) || now > L.due ? 'danger' : now >= L.due - 8 ? 'warn' : 'ok';
    ui.clockMeter.dataset.gaLevel = level;
    const warn = ui.clockMeter.querySelector('.warning');
    warn.hidden = level === 'ok';
    warn.textContent = level === 'danger' ? t('hud.late') : t('hud.soon');
    ui.tickets.textContent = `${S.tickets}`;
    // A red signal within reach is a danger to every ticket on the leg: some next column would
    // make passing it on red unavoidable.
    const Lnow = S.legs[Math.min(S.leg, S.legs.length - 1)];
    const redAhead = G.status() === 'playing' && G.legalActions().some((x) =>
      M.committedToRed(Lnow, S.t + DT, S.pos + M.area(S.v, Number(x.id.slice(6))), Number(x.id.slice(6))) ||
      M.judge(Lnow, S.t, S.pos, S.v, Number(x.id.slice(6))).spad);
    // Any next column that would tear the leg's last ticket is shown before it can happen.
    const lethal = G.status() === 'playing' && [...(lastPreview?.values() ?? [])].some((r) => r.lost);
    Object.assign(ui.ticketMeter.dataset, { gaMax: String(S.ticketBook), gaLevel: S.tickets <= 1 || redAhead || lethal ? 'danger' : 'ok' });
    ui.pointsMeter.dataset.gaMax = String(S.legs.length * 3);
    const tw = ui.ticketMeter.querySelector('[data-ga-warning]');
    tw.hidden = !(S.tickets === 1 || redAhead || lethal);
    tw.textContent = redAhead ? t('hud.redAhead') : S.tickets === 1 ? t('hud.lastTicket') : t('hud.ticketsAtRisk');
    ui.points.textContent = `${S.points}/${S.legs.length * 3}`;
    // Stars are a deadline: the target must be met by the time the last leg is done.
    const need = S.target - S.points, after = S.legs.length - S.legsDone - 1;
    ui.pointsTarget.textContent = t('hud.target', { n: S.target, legs: S.legs.length });
    Object.assign(ui.pointsMeter.dataset, { gaDue: String(S.legs.length), gaTarget: String(S.target),
      gaLevel: need <= 0 ? 'ok' : need > after * 3 ? 'danger' : 'caution' });
    const pw = ui.pointsMeter.querySelector('[data-ga-warning]');
    // While playing, say how many stars this leg itself must earn, or that the target is out of reach.
    pw.hidden = !(G.status() === 'playing' && need > 0 && need > after * 3);
    pw.textContent = need > 3 * (after + 1) ? t('hud.starsLost', { n: need }) : t('hud.starsNeed', { n: need - after * 3 });
    ui.locale.textContent = t('setting.locale');
    ui.sound.textContent = t(sound.enabled ? 'setting.soundOn' : 'setting.soundOff');
    ui.keys.textContent = t('keys');
    for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
    for (const el of document.querySelectorAll('[data-i18n-label]')) el.setAttribute('aria-label', t(el.dataset.i18nLabel));
    document.title = t('title');
    const firstMove = S.turn === 1 && S.leg === 0 && S.last && lastCoach.tone !== 'bad';
    if (firstMove) {
      const m = Math.round(S.pos - S.last.s0);
      coach.textContent = t('coach.confirmed', { m });
      coach.dataset.gaConfirmed = `speed-${S.last.v1}`;
      coach.dataset.tone = 'good';
    } else {
      coach.textContent = t(lastCoach.key, lastCoach.vars);
      delete coach.dataset.gaConfirmed;
      coach.dataset.tone = lastCoach.tone;
    }
  }
  function renderEnd() {
    const S = K.S;
    const status = G.status();
    if (status === 'playing') { ui.end.hidden = true; return; }
    ui.end.hidden = false;
    ui.end.dataset.outcome = status;
    ui.endTitle.textContent = t(status === 'won' ? 'end.won' : S.cause === 'stars' ? 'end.lostStars' : S.cause === 'spad' ? 'end.lostSpad' : 'end.lost');
    ui.endStamp.textContent = t(status === 'won' ? 'end.stampWon' : 'end.stampLost');
    ui.endCause.textContent = status === 'won' ? t('end.wonCause', { points: S.points, target: S.target }) : t(`cause.${S.cause}`, { got: S.points, need: S.target });
    if (status === 'lost') ui.endCause.dataset.gaCause = S.cause === 'stars' ? 'points' : S.cause; else ui.endCause.dataset.gaCause = 'none';
    ui.endLegs.replaceChildren(...S.done.map((r) => {
      const li = document.createElement('li');
      li.textContent = t('end.leg', { from: t(`station.${r.from}`), to: t(`station.${r.to}`), medal: t(`medal.${r.medal}`), e: Math.abs(Math.round(r.error)), time: r.time, due: r.due });
      return li;
    }));
    ui.retry.textContent = t('end.retry');
    if (endShownFor !== S.turn) {
      endShownFor = S.turn;
      cue(status === 'won' ? 'fanfare' : 'lose', ui.end, status === 'won' ? 'win' : 'loss');
    }
  }

  // ---- coaching from state and events -------------------------------------------------------------
  function contextCoach(S) {
    const L = S.legs[Math.min(S.leg, S.legs.length - 1)];
    if (S.turn === 0) return { key: 'coach.start', vars: {}, tone: '' };
    if (L.signal && S.pos <= L.signal.at && S.t < L.signal.clear) {
      if (S.v === 0 && S.pos > 0) return { key: 'coach.hold', vars: {}, tone: '' };
      return { key: 'coach.signal', vars: { at: L.signal.at, clear: L.signal.clear }, tone: '' };
    }
    if (L.zone && S.pos < L.zone.to) return { key: 'coach.zone', vars: { limit: L.zone.limit }, tone: '' };
    if (S.v === 0 && S.pos > 0 && S.pos < L.mark - L.tol.ok) return { key: 'coach.short', vars: { d: Math.round(L.mark - S.pos) }, tone: '' };
    return { key: 'coach.rolling', vars: {}, tone: '' };
  }

  K.on((ev) => {
    const S = K.S;
    const time = now();
    if (ev !== 'step') {
      anim = null; ceremony = null; flashes = []; ghost = null; keyGhost = null; endShownFor = -1;
      lastCoach = contextCoach(S);
      overlayKey = '';
      return;
    }
    const events = S.ev || [];
    const seg = S.last;
    const legEvent = events.find((e) => e.kind === 'leg');
    const rollDur = still() ? 0 : 700;
    if (legEvent) {
      keepFocus = nodesEl.contains(document.activeElement) || keepFocus;
      const done = S.lastLeg;
      ceremony = {
        L: done.leg, trace: done.trace, record: done.record, start: time,
        dur: still() ? 0 : rollDur + (FAST ? 300 : 1300),   // fast automation keeps the roll, shortens the stamp
        // The last column of a finished run is drawn where it ended, so the result card never hides the cause.
        roll: rollDur && G.status() === 'playing' ? { t0: seg.t0, s0: seg.s0, v0: seg.v0, v1: seg.v1, dur: rollDur } : null,
      };
      anim = null;
    } else {
      ceremony = null;   // any move, by click, key or the Game API, ends the previous leg's ceremony
    }
    if (!legEvent && rollDur) {
      anim = { legIndex: S.leg, t0: seg.t0, s0: seg.s0, v0: seg.v0, v1: seg.v1, start: time, dur: rollDur };
    }
    ghost = null; keyGhost = null;
    lastActionId = `speed-${seg.v1}`;
    cue('scratch', coach, 'ack', { speed: seg.v1 });
    if (seg.v1 > 0 || seg.v0 > 0) sound.play('roll', { speed: (seg.v0 + seg.v1) / 2 });
    let coachNext = contextCoach(S);
    const L = (legEvent ? S.lastLeg.leg : S.legs[S.leg]);
    const tg = trackGeom(L);
    let tore = false;   // one tearing sound per column, however many tickets go
    for (const e of events) {
      if (e.kind === 'spill') { cue('splash', null, 'mistake'); coachNext = { key: 'coach.spill', vars: {}, tone: 'bad' }; flashes.push({ x: 1510, y: 300, r: 70, start: time, revision: S.turn }); }
      if (e.kind === 'speeding') { coachNext = { key: 'coach.speeding', vars: { limit: L.zone.limit }, tone: 'bad' }; flashes.push({ x: tg.sx(L.zone.from), y: TR.rail - 84, r: 40, start: time, revision: S.turn }); }
      if (e.kind === 'spad') { coachNext = { key: 'coach.spad', vars: {}, tone: 'bad' }; flashes.push({ x: tg.sx(L.signal.at), y: TR.rail - 110, r: 44, start: time, revision: S.turn }); }
      if (e.kind === 'late') { coachNext = { key: 'coach.late', vars: {}, tone: 'bad' }; }
      if (e.kind === 'overrun') { cue('thud', null, 'mistake'); coachNext = { key: S.leg < S.legs.length && !S.out ? 'coach.overrunNext' : 'coach.overrun', vars: { d: Math.round(e.by + L.tol.ok), book: S.ticketBook }, tone: 'bad' }; }
      if (e.kind === 'cancelled') coachNext = { key: 'coach.cancelled', vars: {}, tone: 'bad' };
      if (e.kind === 'short') coachNext = { key: 'coach.starsShort', vars: { got: e.got, need: e.need }, tone: 'bad' };
      if (e.kind === 'ticket' && !tore) { tore = true; cue('tear', ui.ticketMeter, 'mistake'); }
    }
    // A run that ends on this column keeps the cause it was given above (signal, tickets, stars).
    if (legEvent && G.status() === 'lost') {
      /* keep the event's own line */
    } else if (legEvent && legEvent.record.voided) {
      coachNext = { key: 'coach.voided', vars: { e: Math.abs(Math.round(legEvent.record.error)) }, tone: 'bad' };
      cue('stamp', ui.pointsMeter, 'contact');
    } else if (legEvent && !legEvent.record.overrun && !legEvent.record.cancelled) {
      const r = legEvent.record;
      coachNext = { key: 'coach.arrive', vars: { e: Math.abs(Math.round(r.error)), medal: t(`medal.${r.medal}`) }, tone: r.medal === 'gold' ? 'good' : '' };
      cue(r.medal === 'gold' ? 'bell' : 'stamp', ui.pointsMeter, 'contact');
    }
    if (!legEvent && events.some((e) => e.kind === 'segment') && S.legs[S.leg] && S.t >= S.legs[S.leg].due - 8 && S.t <= S.legs[S.leg].due) cue('tick', null, 'warning');
    lastCoach = coachNext;
    overlayKey = '';
  });

  // ---- input --------------------------------------------------------------------------------------------
  function commit(n) {
    if (!playing()) return false;
    if (ceremony) { ceremony = null; overlayKey = ''; }
    sound.unlock();
    return G.step(`speed-${n}`);
  }
  function nearestLegal(worldY) {
    const S = K.S;
    const L = S.legs[Math.min(S.leg, S.legs.length - 1)];
    const geo = chartGeom(L, S.t);
    const want = geo.vFromY(worldY);
    let best = null;
    for (const a of legalSpeeds()) if (best === null || Math.abs(a.n - want) < Math.abs(best - want)) best = a.n;
    return best;
  }
  // A dot that slides under a resting pointer after a rebuild is not hovered until the pointer moves.
  window.addEventListener('pointermove', (e) => { pointerAt = [e.clientX, e.clientY]; }, true);
  window.addEventListener('pointerdown', (e) => { pointerAt = [e.clientX, e.clientY]; }, true);
  nodesEl.addEventListener('pointerover', (e) => {
    const b = e.target.closest('.node');
    if (restingAt && e.clientX === restingAt[0] && e.clientY === restingAt[1]) return;
    restingAt = null;
    if (b && !drag) { ghost = Number(b.dataset.gaAction.slice(6)); }
  });
  nodesEl.addEventListener('pointerout', (e) => {
    const b = e.target.closest('.node');
    if (b && !drag && !b.contains(e.relatedTarget)) ghost = null;
  });
  nodesEl.addEventListener('focusin', (e) => {
    if (restoringFocus) return;
    const b = e.target.closest('.node');
    if (b) ghost = Number(b.dataset.gaAction.slice(6));
  });
  window.addEventListener('pointerdown', (e) => {
    const b = e.target.closest?.('[data-ga-action]');
    if (b) b.setAttribute('aria-pressed', 'true');
    if (!playing() || ceremony) { if (ceremony) { ceremony = null; overlayKey = ''; } return; }
    const onNode = Boolean(e.target.closest?.('.node'));
    const onStage = e.target === canvas;
    if (!onNode && !onStage) return;
    const w = toWorld(e.clientX, e.clientY);
    const S = K.S;
    const L = S.legs[Math.min(S.leg, S.legs.length - 1)];
    const geo = chartGeom(L, S.t);
    const nearColumn = Math.abs(w.x - geo.tx(S.t + DT)) < Math.max(60, geo.cw) || Math.abs(w.x - geo.tx(S.t)) < 40;
    if (!onNode && !(nearColumn && w.y > CH.y - 20 && w.y < CH.y + CH.h + 20)) return;
    drag = { y0: e.clientY, moved: false };
    ghost = nearestLegal(w.y);
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (Math.abs(e.clientY - drag.y0) > 5) drag.moved = true;
    const w = toWorld(e.clientX, e.clientY);
    const n = nearestLegal(w.y);
    if (n !== null) ghost = n;
  });
  window.addEventListener('pointerup', () => {
    if (!drag) return;
    const moved = drag.moved;
    drag = null;
    if (moved && ghost !== null) { suppressClick = true; commit(ghost); setTimeout(() => { suppressClick = false; }, 0); }
  });
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-ga-restart]')) { G.reset(seed); sound.unlock(); cue('whistle', coach, 'ack'); return; }
    const b = e.target.closest('.node');
    if (!b) return;
    if (suppressClick) { suppressClick = false; return; }
    commit(Number(b.dataset.gaAction.slice(6)));
  });
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!playing()) return;
    const acts = legalSpeeds().map((a) => a.n);
    if (!acts.length) return;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      // A pointer left resting on a dot must not decide where the keys start: they step from hold.
      const onDot = e.target.closest?.('.node');
      const base = onDot ? Number(onDot.dataset.gaAction.slice(6)) : keyGhost !== null && acts.includes(keyGhost) ? keyGhost : K.S.v;
      const i = acts.indexOf(base);
      const j = Math.max(0, Math.min(acts.length - 1, (i < 0 ? 0 : i) + (e.key === 'ArrowUp' ? 1 : -1)));
      ghost = keyGhost = acts[j];
      if (onDot) nodesEl.querySelector(`[data-ga-action="speed-${acts[j]}"]`)?.focus({ preventScroll: true });
      sound.unlock();
    } else if (e.key === 'Enter' || e.key === ' ' || e.code === 'Space') {
      if (e.target.closest?.('button:not(.node)')) return;
      e.preventDefault();
      const dot = e.target.closest?.('.node');
      // Space always holds, as the key hint says; Enter takes the focused dot or the arrow choice.
      const space = e.key === ' ' || e.code === 'Space';
      const pick = space ? K.S.v : dot ? Number(dot.dataset.gaAction.slice(6)) : keyGhost ?? K.S.v;
      if (e.repeat && !acts.includes(pick)) return;
      commit(acts.includes(pick) ? pick : K.S.v);
    }
  });
  ui.locale.addEventListener('click', () => {
    lang = lang === 'en' ? 'zh-CN' : 'en';
    document.documentElement.lang = lang;
    const url = new URL(location.href); url.searchParams.set('lang', lang); history.replaceState(null, '', url);
    overlayKey = '';
    layout();
  });
  ui.sound.addEventListener('click', () => { sound.enabled = !sound.enabled; sound.unlock(); overlayKey = ''; layout(); });
  addEventListener('resize', () => { resize(); overlayKey = ''; });
  reduced.addEventListener?.('change', () => { overlayKey = ''; });

  // ---- boot ---------------------------------------------------------------------------------------------
  document.documentElement.lang = lang;
  resize();
  G.reset(seed);
  // Start (from the kernel's ready panel) unlocks sound and blows the guard's whistle.
  window.addEventListener('click', (e) => {
    if (e.target.closest?.('[data-ga-ui="start"]')) { sound.unlock(); cue('whistle', coach, 'ack'); }
  }, true);
  let lastFlow = document.documentElement.dataset.gaState;
  // When play starts (click, Enter or Space), keyboard focus goes to the speed dots.
  new MutationObserver(() => {
    const state = document.documentElement.dataset.gaState;
    // A fresh start hands focus to the dots; Resume leaves it with the Pause control that opened the pause.
    if (state === 'playing' && lastFlow === 'ready') { ambientEpoch = now(); focusNodes = true; overlayKey = ''; }
    // Resume returns focus to the Pause control that opened the pause, unless the player already put it somewhere.
    if (state === 'playing' && lastFlow === 'paused') {
      requestAnimationFrame(() => {
        const a = document.activeElement;
        if (!a || a === document.body || !a.isConnected) ui.pause.focus({ preventScroll: true });
      });
    }
    lastFlow = state;
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-ga-state'] });
  // Live rule inputs for paired rule replays (design/knowledge.json ruleCases).
  Object.assign(G, { structureParameters: () => R.structureParameters(), setStructureParameter: (slot, key, value) => R.setStructureParameter(slot, key, value) });
  window.__GA__ = G;
  window.__GA_ART_STAGE__ = () => ({ scene: 'notebook-railway', subjects: trainActor ? [trainActor] : [] });
  window.__GA_LIFE__ = () => ({
    actors: trainActor ? [{ id: 'train', role: 'player', x: trainActor.bounds.x + trainActor.bounds.width / 2, y: trainActor.bounds.y,
      height: trainActor.height, action: lastActionId, revision: K.S.turn,
      state: !K.S.last || K.S.last.legIndex !== K.S.leg && !ceremony ? 'idle' : K.S.last.v1 > K.S.last.v0 ? 'accelerate' : K.S.last.v1 < K.S.last.v0 ? 'brake' : K.S.last.v1 > 0 ? 'cruise' : 'idle' }] : [],
  });
  lastCoach = contextCoach(K.S);
  layout();
  requestAnimationFrame(frame);
})();
