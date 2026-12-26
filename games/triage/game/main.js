// Triage: Night Shift — view. The waiting room is drawn from state every frame; people walk between
// the line, the lit chair, the bench and the care-bay doors. The rules never wait for the view.
(async function () {
  const I = await window.GAI18n;
  const t = (key, vars) => I.t(key, vars);
  const R = window.GAME_RULES;
  const K = window.GAKernel(R);
  const A = window.TriageArt;
  const P = A.P;
  const params = new URLSearchParams(location.search);
  const FAST = params.has('fast');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => FAST || motion.matches;
  const $ = (id) => document.getElementById(id);
  const canvas = $('stage');
  const g = canvas.getContext('2d');
  A.use(g);

  // ---- Layouts (base coordinates match the approved opening still) -------------------------------
  const LAYOUTS = {
    desk: {
      W: 1280, H: 800, phone: false, speed: 0.48,
      doors: [882, 192, 242, 307], station: [122, 275, 1.05], nurse: [377, 590, 1.11], counter: [101, 561, 1.23],
      chair: [730, 671, 1.4], line: [[1040, 598, 0.86], [1110, 606, 0.85], [1178, 614, 0.84], [1244, 622, 0.83]], spawnX: 1360,
      bench: [470, 505, 150, 0.9], benchSlots: [[497, 488, 0.5], [545, 486, 0.5], [593, 484, 0.5], [640, 482, 0.5]],
      down: [[520, 716, 0.95], [935, 640, 0.85], [1110, 660, 0.85]],
      board: [1146, 200, 118, true], clock: [560, 250, 24], seats: [1150, 522, 3, 74, 0.62], tag: { dx: 42, dy: 26, w: 175, h: 46 }, say: [-60, -250],
    },
    phone: {
      W: 390, H: 844, phone: true, speed: 0.2,
      doors: [186, 242, 134, 250], station: [34, 337, 0.6], nurse: [68, 663, 0.77], counter: [-111, 633, 0.86],
      chair: [228, 669, 1.06], line: [[334, 508, 0.56], [374, 514, 0.55]], spawnX: 440,
      bench: [22, 520, 110, 0.62], benchSlots: [[40, 508, 0.34], [72, 507, 0.34], [104, 506, 0.34]],
      down: [[150, 575, 0.55], [330, 610, 0.5], [60, 600, 0.5]],
      board: [14, 186, 150, false], clock: null, tag: { dx: -57, dy: 84, w: 146, h: 48 }, say: [0, -250],
    },
  };
  let L = LAYOUTS.desk;
  const cam = { s: 1, ox: 0, oy: 0, W: 0, H: 0, dpr: 1 };
  const toScreen = (x, y) => ({ x: cam.ox + x * cam.s, y: cam.oy + y * cam.s });
  let bg = null; // cached room: architecture + lamp

  function resize() {
    cam.dpr = Math.min(2, window.devicePixelRatio || 1);
    cam.W = innerWidth; cam.H = innerHeight;
    L = innerWidth < 700 ? LAYOUTS.phone : LAYOUTS.desk;
    canvas.width = Math.round(cam.W * cam.dpr); canvas.height = Math.round(cam.H * cam.dpr);
    cam.s = Math.max(cam.W / L.W, cam.H / L.H);
    cam.ox = (cam.W - L.W * cam.s) / 2; cam.oy = (cam.H - L.H * cam.s) / 2;
    bg = document.createElement('canvas');
    bg.width = canvas.width; bg.height = canvas.height;
    const b = bg.getContext('2d');
    A.use(b);
    b.setTransform(cam.dpr * cam.s, 0, 0, cam.dpr * cam.s, cam.dpr * cam.ox, cam.dpr * cam.oy);
    A.architecture(L.W, L.H, L.phone, words(), null, 0);
    A.lamp(L.phone);
    if (L.seats) A.seats(...L.seats);
    A.use(g);
    for (const a of actors.values()) Object.assign(a, place(a.id) || {});
    dirty = true;
  }
  const words = () => ({ lang: I.lang, bays: t('bays'), desk: t('desk'),
    board: { title: t('board.title'), R: t('board.R'), A: t('board.A'), F: t('board.F') } });

  // ---- Helpers on state --------------------------------------------------------------------------
  const S = () => K.S;
  const deskP = () => (S().desk >= 0 ? S().patients[S().desk] : null);
  const legal = () => new Set(K.api.legalActions().map((a) => a.id));
  const caseOf = (p) => R.CASES[p.c];
  const personOf = (p) => {
    const c = caseOf(p);
    return { id: p.id, look: c.look, skin: p.look.skin, hair: p.look.hair, shirt: p.look.shirt, style: p.look.style,
      pale: c.signs.includes('pale'), sweaty: c.signs.includes('sweaty'), band: p.level || 0 };
  };
  const clockText = (tick) => {
    const m = 23 * 60 + Math.max(0, tick) * R.TICK_MIN;
    return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  };
  // Names: the first patient's draw picks the offset; stepping by 5 (coprime with 24) keeps a night's names unique.
  const name = (p) => t(`name.${(K.S.patients[0].name + p.id * 5) % 24}`);

  // ---- Actors ------------------------------------------------------------------------------------
  const actors = new Map();
  const downAt = new Map(); // crashed id -> down spot index
  function place(id) {
    const s = S(), p = s.patients[id];
    const door = { x: L.doors[0] + L.doors[2] / 2, y: L.doors[1] + L.doors[3] - 6, s: L.line[0][2] * 0.92 };
    if (p.st === 'line') {
      const i = s.line.indexOf(id);
      const sl = L.line[Math.min(i, L.line.length - 1)];
      return i < L.line.length ? { tx: sl[0], ty: sl[1], ts: sl[2], pose: 'stand', ta: 1 } : { tx: L.spawnX, ty: sl[1], ts: sl[2], pose: 'stand', ta: 1 };
    }
    if (p.st === 'desk') return { tx: L.chair[0], ty: L.chair[1], ts: L.chair[2] * 0.74, pose: 'seat', ta: 1 };
    if (p.st === 'banded') {
      const order = s.patients.filter((q) => q.st === 'banded').sort((a, b) => a.tTriage - b.tTriage).map((q) => q.id);
      const sl = L.benchSlots[Math.min(order.indexOf(id), L.benchSlots.length - 1)];
      return { tx: sl[0], ty: sl[1], ts: sl[2], pose: 'bench', ta: 1 };
    }
    if (p.st === 'crashed') {
      if (!downAt.has(id)) downAt.set(id, downAt.size % L.down.length);
      const d = L.down[downAt.get(id)];
      return { tx: d[0], ty: d[1], ts: d[2], pose: 'down', ta: 1 };
    }
    if (p.st === 'future') return null;
    return { tx: door.x, ty: door.y, ts: door.s, pose: 'stand', ta: 0, through: true }; // bed, seen, gone
  }
  function syncActors(snap) {
    const s = S();
    for (const p of s.patients) {
      const T = place(p.id);
      let a = actors.get(p.id);
      if (!T) { actors.delete(p.id); continue; }
      if (!a) {
        if (T.through && !snap) continue; // never seen it: it is already behind the doors
        a = { id: p.id, x: T.tx, y: T.ty, s: T.ts, alpha: T.ta, pose: T.pose, facing: 1, walking: false, wait: 0 };
        if (!snap && (p.st === 'line' || p.st === 'desk')) { a.x = L.spawnX; a.y = L.line[0][1]; a.s = L.line[0][2]; a.alpha = 1; }
        if (T.through) a.alpha = 0;
        actors.set(p.id, a);
      }
      Object.assign(a, T);
      if (snap || p.st === 'crashed') { a.x = T.tx; a.y = T.ty; a.s = T.ts; a.alpha = T.ta; a.walking = false; }
    }
  }
  function moveActors(dt, now) {
    const instant = still();
    for (const a of actors.values()) {
      if (instant) { a.x = a.tx; a.y = a.ty; a.s = a.ts; a.alpha = a.ta; a.walking = false; continue; }
      if (now < a.wait) { a.walking = false; continue; }
      const dx = a.tx - a.x, dy = a.ty - a.y, d = Math.hypot(dx, dy);
      const step = L.speed * dt;
      if (d > step) { a.x += dx / d * step; a.y += dy / d * step; a.walking = true; a.facing = dx < 0 ? 1 : -1; }
      else { a.x = a.tx; a.y = a.ty; a.walking = false; }
      a.s += (a.ts - a.s) * Math.min(1, dt / 220);
      if (a.through) a.alpha = Math.max(0, Math.min(a.alpha, d / 60));
      else a.alpha = Math.min(1, a.alpha + dt / 200);
    }
  }

  // ---- Effects -----------------------------------------------------------------------------------
  let fx = [];
  let reach = { t0: -1e9, dur: 700 };
  let shake = -1e9, bump = -1e9, redFlash = -1e9, doorLamp = null, boardFlash = null, doorOpen = 0;
  const addFx = (e) => { fx.push(e); if (fx.length > 24) fx = fx.slice(-24); };
  const wristOf = () => {
    const p = deskP();
    const hand = (A.HANDS[p ? caseOf(p).look : 'sit'] || A.HANDS.sit)[1];
    return [L.chair[0] + hand[0] * L.chair[2], L.chair[1] + hand[1] * L.chair[2]];
  };
  function onStep(act) {
    const s = S(), now = performance.now();
    if (still()) { for (const e of s.events) if (e.kind === 'bed') boardFlash = { zone: e.zone, t: now }; return; }
    const at = (p) => actors.get(p) || { x: L.chair[0], y: L.chair[1], s: L.chair[2] };
    if (act.id === 'assess') { reach = { t0: now, dur: 800 }; addFx({ kind: 'ring', t0: now, dur: 700, x: L.chair[0], y: L.chair[1] - 200 * L.chair[2], r: 70 * L.chair[2] }); }
    if (act.id === 'vitals') {
      reach = { t0: now, dur: 900 };
      const [sx, sy, ss] = L.station;
      addFx({ kind: 'ring', t0: now, dur: 700, x: sx + 70 * ss, y: sy + 50 * ss, r: 80 * ss });
      addFx({ kind: 'cuff', t0: now, dur: 900, from: [sx + 120 * ss, sy + 90 * ss], to: wristOf() });
    }
    if (act.id.startsWith('esi-')) {
      const n = Number(act.id.slice(4));
      const [cx, cy, cs] = L.counter;
      const wrist = wristOf();
      reach = { t0: now, dur: 700 };
      addFx({ kind: 'band', t0: now, dur: 420, n, from: [cx + (150 + n * 17) * cs, cy - 10 * cs], to: wrist });
      addFx({ kind: 'stamp', t0: now + 380, dur: 900, n, x: wrist[0], y: wrist[1] - 60 * L.chair[2] });
      addFx({ kind: 'lines', t0: now + 380, dur: 520, n, x: wrist[0], y: wrist[1] });
      if (s.verdict) addFx({ kind: s.verdict.ok ? 'confetti' : 'miss', t0: now + 420, dur: 1000, n, x: wrist[0], y: wrist[1] - 60 * L.chair[2] });
      bump = now + 380;
      doorLamp = { color: A.BAND[n], t: now };
      const v = s.verdict && actors.get(s.verdict.id);
      if (v) v.wait = now + 420;
    }
    for (const e of s.events) {
      if (e.kind === 'crash') {
        const a = at(e.id);
        shake = now; redFlash = now; alarmAt = now;
        addFx({ kind: 'crash', t0: now, dur: 1700, x: a.x, y: a.y - 120 * a.s, r: 90 * Math.max(0.6, a.s) });
        if (e.where === 'bed' || e.where === 'banded') doorLamp = { color: P.alarm, t: now, alarm: true };
      }
      if (e.kind === 'bed') boardFlash = { zone: e.zone, t: now };
      if (e.kind === 'bounce') addFx({ kind: 'bounce', t0: now, dur: 900, x: L.doors[0] + L.doors[2] / 2, y: L.doors[1] + 40 });
    }
  }
  function drawFx(now) {
    fx = fx.filter((e) => now < e.t0 + e.dur);
    for (const e of fx) {
      const u = Math.max(0, Math.min(1, (now - e.t0) / e.dur));
      if (now < e.t0) continue;
      if (e.kind === 'ring') {
        g.save(); g.globalAlpha = 1 - u;
        A.oval(e.x, e.y, e.r * (0.6 + u), e.r * (0.6 + u) * 0.8, null, P.amber, 5 * (1 - u) + 1);
        for (let k = 0; k < 10; k++) {
          const ang = k / 10 * Math.PI * 2, r0 = e.r * (0.9 + u * 0.9), r1 = r0 + 18 + 14 * (1 - u);
          A.stroke([[e.x + Math.cos(ang) * r0, e.y + Math.sin(ang) * r0 * 0.8], [e.x + Math.cos(ang) * r1, e.y + Math.sin(ang) * r1 * 0.8]], P.ivory, 3);
        }
        g.restore();
      } else if (e.kind === 'cuff') {
        const k = Math.min(1, u * 1.6);
        const [x0, y0] = e.from, [x1, y1] = e.to;
        const mx = x0 + (x1 - x0) * k, my = y0 + (y1 - y0) * k + Math.sin(k * Math.PI) * 60;
        A.path(null, P.ink, 6, (p) => { p.moveTo(x0, y0); p.quadraticCurveTo((x0 + mx) / 2, Math.max(y0, my) + 50, mx, my); });
        A.path(null, '#7d6a8c', 3, (p) => { p.moveTo(x0, y0); p.quadraticCurveTo((x0 + mx) / 2, Math.max(y0, my) + 50, mx, my); });
        A.oval(mx, my, 9, 9, P.jade, P.ink, 2.5);
      } else if (e.kind === 'band') {
        const [x0, y0] = e.from, [x1, y1] = e.to;
        const x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u - Math.sin(u * Math.PI) * 90;
        A.at(x, y, 1, () => { A.rect(-16, -6, 32, 12, A.BAND[e.n], P.ink, 2.5); }, u * 9);
      } else if (e.kind === 'stamp') {
        const r = 46 * Math.min(1, u * 4) * (1 - 0.15 * u);
        g.save(); g.globalAlpha = u > 0.75 ? (1 - u) * 4 : 1;
        A.burst(e.x, e.y, r, A.BAND[e.n], String(e.n), 'en', now, u * 0.4);
        g.restore();
      } else if (e.kind === 'crash') {
        const r = e.r * (u < 0.15 ? u / 0.15 : 1) * (1 + 0.05 * Math.sin(now / 50));
        g.save(); g.globalAlpha = u > 0.8 ? (1 - u) * 5 : 1;
        A.burst(e.x, e.y, r, P.alarm, t('ev.crash'), I.lang, now, u * 0.6);
        g.restore();
      } else if (e.kind === 'lines') {
        g.save(); g.globalAlpha = 1 - u;
        for (let k = 0; k < 14; k++) {
          const ang = k / 14 * Math.PI * 2 + 0.2, r0 = 40 + u * 120, r1 = r0 + 50 * (1 - u) + 10;
          A.stroke([[e.x + Math.cos(ang) * r0, e.y + Math.sin(ang) * r0 * 0.8], [e.x + Math.cos(ang) * r1, e.y + Math.sin(ang) * r1 * 0.8]], k % 2 ? A.BAND[e.n] : P.ivory, 5 * (1 - u) + 1.5);
        }
        g.restore();
      } else if (e.kind === 'confetti') {
        g.save(); g.globalAlpha = u > 0.7 ? (1 - u) / 0.3 : 1;
        for (let k = 0; k < 16; k++) {
          const ang = k / 16 * Math.PI * 2 + (k % 3) * 0.3, sp = 110 + (k % 4) * 40;
          const x = e.x + Math.cos(ang) * sp * u, y = e.y + Math.sin(ang) * sp * u * 0.8 + 160 * u * u;
          if (k % 2) A.oval(x, y, 7, 7, A.BAND[e.n], P.ink, 2);
          else A.at(x, y, 1, () => A.rect(-7, -3, 14, 6, k % 4 ? P.amber : P.ivory, P.ink, 1.5), u * 8 + k);
        }
        g.restore();
      } else if (e.kind === 'miss') {
        const k = Math.min(1, u * 5);
        g.save(); g.globalAlpha = u > 0.7 ? (1 - u) / 0.3 : 1;
        A.at(e.x + 70, e.y - 20, k * 1.1, () => { A.stroke([[-24, -24], [24, 24]], P.ink, 16); A.stroke([[24, -24], [-24, 24]], P.ink, 16); A.stroke([[-24, -24], [24, 24]], P.alarm, 9); A.stroke([[24, -24], [-24, 24]], P.alarm, 9); });
        g.restore();
      } else if (e.kind === 'bounce') {
        g.save(); g.globalAlpha = 1 - u;
        A.burst(e.x, e.y - u * 30, 30, P.amber, '↩', 'en', now);
        g.restore();
      }
    }
  }

  // ---- Waiting room: families on the seats (scenery, not patients) and the mood of the line --------
  const VISITORS = [
    { id: 101, skin: 3, hair: 0, shirt: 3, style: 2, look: 'sit', prop: 'cup' },
    { id: 102, skin: 1, hair: 3, shirt: 4, style: 3, look: 'sit', prop: 'doze' },
    { id: 103, skin: 4, hair: 1, shirt: 5, style: 1, look: 'sit', prop: 'phone' },
  ];
  let alarmAt = -1e9;
  function drawVisitors(s, now, tnow) {
    if (!L.seats) return;
    const [x0, y0, n, gap, sc] = L.seats;
    const alarmed = s.patients.some((p) => p.st === 'crashed') || now - alarmAt < 2500;
    VISITORS.slice(0, n).forEach((v, i) => {
      const x = x0 + i * gap * sc, y = y0 - 12;
      const expr = alarmed ? (i === 1 ? 'gasp' : 'worried') : v.prop === 'doze' ? 'closed' : v.prop === 'phone' ? 'calm' : 'worried';
      A.at(x, y, 0.56, () => {
        A.seated(v, tnow, { noChair: true, expr });
        const [hx, hy] = A.HANDS.sit[1];
        if (v.prop === 'cup') { A.rect(hx - 8, hy - 22, 16, 20, P.ivory, P.ink, 2.5); A.stroke([[hx - 3, hy - 30], [hx - 1, hy - 38]], 'rgba(255,240,196,.7)', 2); }
        if (v.prop === 'phone') { A.rect(hx - 6, hy - 20, 12, 18, P.dark, P.ink, 2); A.rect(hx - 4, hy - 18, 8, 13, alarmed ? P.alarm : '#9fd3e8'); }
        if (v.prop === 'doze' && !alarmed) A.text('z', 40 + Math.sin(tnow / 500) * 4, -230 - (tnow / 40) % 20, A.TYPE.marker, P.ivory, { display: true });
      });
    });
  }
  function lineMood(s, p) {
    if (p.st !== 'line') return {};
    const waited = s.tick - p.arrive;
    return { waited, expr: waited >= 5 ? 'pain' : waited >= 2 ? (A.EXPR[caseOf(p).look] || 'worried') : null, sweat: waited >= 5, sway: waited >= 4 ? 1 : 0 };
  }
  function moodBubble(x, y, waited, tnow) {
    if (waited < 2) return;
    const hot = waited >= 5;
    const bob = Math.sin(tnow / 300) * 3;
    A.oval(x, y + bob, 17, 13, hot ? P.alarm : P.ivory, P.ink, 3);
    A.poly([[x - 6, y + 10 + bob], [x - 12, y + 22 + bob], [x + 2, y + 11 + bob]], hot ? P.alarm : P.ivory, null);
    if (hot) A.text('!', x, y + 8 + bob, A.TYPE.marker, P.ivory, { display: true, align: 'center' });
    else for (let k = -1; k <= 1; k++) A.oval(x + k * 7, y + bob, 2.4, 2.4, P.ink);
  }

  // ---- Frame -------------------------------------------------------------------------------------
  const occupied = (s, z) => s.patients.filter((p) => p.zone === z && p.tBed >= 0 && (p.st === 'bed' || p.st === 'seen')).length;
  function drawWorld(now) {
    const s = S();
    const tnow = still() ? 0 : now;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = P.ink; g.fillRect(0, 0, canvas.width, canvas.height);
    let jx = 0, jy = 0;
    if (!still() && now - shake < 420) { const k = 1 - (now - shake) / 420; jx = Math.sin(now / 17) * 7 * k; jy = Math.cos(now / 23) * 5 * k; }
    else if (!still() && now > bump && now - bump < 220) { const k = 1 - (now - bump) / 220; jy = Math.sin((now - bump) / 22) * 4 * k; }
    g.drawImage(bg, jx * cam.dpr, jy * cam.dpr);
    g.setTransform(cam.dpr * cam.s, 0, 0, cam.dpr * cam.s, cam.dpr * (cam.ox + jx), cam.dpr * (cam.oy + jy));
    const w = words();
    // wall: bed board, clock, vitals station
    const used = { R: occupied(s, 'R'), A: occupied(s, 'A'), F: occupied(s, 'F') };
    const [bx, by, bw, vertical] = L.board;
    A.bedBoard(bx, by, bw, s.beds, used, w, boardFlash, tnow, vertical);
    if (L.clock) A.wallClock(L.clock[0], L.clock[1], L.clock[2], s.tick);
    const d = deskP();
    const vit = d && d.vitals ? { alarm: R.danger(d.vit) } : {};
    A.station(L.station[0], L.station[1], L.station[2], vit, tnow);
    // doors
    const through = [...actors.values()].some((a) => a.through && a.alpha > 0.02);
    doorOpen += ((through ? 1 : 0) - doorOpen) * (still() ? 1 : 0.12);
    let lampColor = null;
    if (doorLamp && (still() ? doorLamp.alarm && now - doorLamp.t < 4000 : now - doorLamp.t < (doorLamp.alarm ? 3000 : 1500))) lampColor = doorLamp.color;
    A.doors(L.doors[0], L.doors[1], L.doors[2], L.doors[3], doorOpen, w, lampColor, tnow);
    // bench for banded patients waiting for a bed
    A.bench(L.bench[0], L.bench[1], L.bench[2], L.bench[3]);
    drawVisitors(s, now, tnow);
    const list = [...actors.values()].filter((a) => a.alpha > 0.02 && a.pose !== 'seat').sort((a, b) => a.y - b.y);
    const draw = (a) => {
      const p = s.patients[a.id];
      const who = personOf(p);
      g.save(); g.globalAlpha = a.alpha;
      if (a.pose === 'down') {
        A.shadow(a.x, a.y, 90 * a.s, 16 * a.s);
        A.at(a.x + 40 * a.s, a.y, a.s, () => A.standing(who, tnow, { collapsed: 1 }));
      } else if (a.pose === 'bench' && !a.walking) {
        A.at(a.x, a.y, a.s, () => A.seated(who, tnow, { noChair: true }));
      } else {
        const m = a.walking ? {} : lineMood(s, p);
        A.shadow(a.x, a.y + 2, 30 * a.s, 7 * a.s);
        A.at(a.x, a.y, a.s, () => A.standing(who, a.walking ? now : tnow, { walk: a.walking ? 1 : 0, facing: a.facing, expr: m.expr, sweat: m.sweat, sway: still() ? 0 : m.sway }));
        if (m.waited !== undefined) moodBubble(a.x + 44 * a.s, a.y - 196 * a.s, m.waited, tnow);
      }
      g.restore();
    };
    for (const a of list.filter((x) => x.y < L.nurse[1] - 40)) draw(a);
    // nurse and counter
    const ru = (now - reach.t0) / reach.dur;
    const rk = still() || ru < 0 || ru > 1 ? 0 : Math.sin(ru * Math.PI);
    A.at(L.nurse[0], L.nurse[1], L.nurse[2], () => A.nurse(tnow, rk));
    A.counter(L.counter[0], L.counter[1], L.counter[2], w);
    // the lit chair
    const seated = [...actors.values()].find((a) => a.pose === 'seat' && !a.walking && a.alpha > 0.5);
    A.shadow(L.chair[0], L.chair[1] + 30 * L.chair[2] * 0.2, 98 * L.chair[2] * 0.85, 16 * L.chair[2]);
    if (seated) A.at(L.chair[0], L.chair[1], L.chair[2], () => A.seated(personOf(s.patients[seated.id]), tnow));
    else A.at(L.chair[0], L.chair[1], L.chair[2], () => A.chair(false));
    for (const a of list.filter((x) => x.y >= L.nurse[1] - 40)) draw(a);
    for (const a of actors.values()) if (a.pose === 'seat' && (a.walking || a !== seated) && a.alpha > 0.02) {
      g.save(); g.globalAlpha = a.alpha;
      A.at(a.x, a.y, a.s, () => A.standing(personOf(s.patients[a.id]), now, { walk: 1, facing: a.facing }));
      g.restore();
    }
    // wrist cue for the opening action
    if (seated && legalNow.has('assess')) wristCue(now, tnow);
    drawFx(now);
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (!still() && now - redFlash < 380) {
      g.save(); g.globalAlpha = 0.28 * (1 - (now - redFlash) / 380); g.fillStyle = P.alarm; g.fillRect(0, 0, canvas.width, canvas.height); g.restore();
    }
    if (K.api.status() === 'lost') { g.save(); g.globalAlpha = 0.35; g.fillStyle = P.plum; g.fillRect(0, 0, canvas.width, canvas.height); g.restore(); }
    // print frame
    g.strokeStyle = P.ink; g.lineWidth = 9 * cam.dpr; g.strokeRect(4.5 * cam.dpr, 4.5 * cam.dpr, canvas.width - 9 * cam.dpr, canvas.height - 9 * cam.dpr);
  }
  function wristCue(now, tnow) {
    const [x, y] = wristOf();
    const T = L.tag, rr = 16;
    const bx = x + T.dx, by = y + T.dy;
    const pulse = 1 + 0.12 * Math.sin(tnow / 260);
    A.oval(x, y, rr * pulse, rr * pulse, 'rgba(255,225,116,.13)', P.ink, 5);
    A.oval(x, y, rr * pulse, rr * pulse, null, P.amber, 2.6);
    const arrow = L.phone ? [[x + 13, y + 10], [x + 43, y + 37], [x + 43, by - 3]] : [[x + rr, y], [x + 32, by - 8], [bx, by + 4]];
    A.stroke(arrow, P.ink, 6.2); A.stroke(arrow, P.amber, 2.2);
    A.stroke([[x + 16, y - 15], [x + 25, y - 22]], P.amber, 2.8);
    A.stroke([[x + 9, y - 20], [x + 13, y - 28]], P.amber, 2.2);
  }

  // ---- DOM ---------------------------------------------------------------------------------------
  const tag = $('tag'), say = $('say'), chart = $('chart'), verdict = $('verdict'), bands = $('bands');
  const bprompt = $('bprompt'), vprompt = $('vprompt'), vbtn = $('vbtn'), waitBtn = $('wait'), endBox = $('end');
  for (let n = 1; n <= 5; n++) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'band ga-button'; b.dataset.gaAction = `esi-${n}`;
    b.setAttribute('aria-keyshortcuts', String(n));
    b.innerHTML = `<span class="n">${n}</span><span class="l"></span>`;
    bands.append(b);
  }
  let legalNow = new Set();
  let dirty = true;
  const coachSeen = new Set();
  let coachFor = -1, coachKey = null;
  let alerts = [], alertAt = -1e9, verdictAt = -1e9, endAt = -1;
  let vpromptUsed = false;

  function why(v) {
    const p = S().patients[v.id], c = caseOf(p);
    const types = [...new Set(c.orders.map((o) => R.ORDER_TYPE[o]).filter(Boolean))];
    let line;
    if (v.by === 'A') line = t('why.A');
    else if (v.by === 'B') line = t('why.B');
    else if (v.by === 'Bpain') line = t('why.Bpain');
    else if (v.by === 'D') line = t('why.D', { n: types.length });
    else if (v.by === 'C3') line = t('why.C3', { n: types.length });
    else line = types.length ? t('why.C1', { kind: t(`kind.${types[0]}`) }) : t('why.C0');
    if (!v.ok && !c.a && !c.b && c.pain >= 7 && v.level < v.truth) line += ` ${t('why.trap')}`;
    return line;
  }
  function pickCoach(p) {
    const c = caseOf(p), n = R.resourceTypes(c.orders);
    const keys = [];
    if (c.a) keys.push('a');
    if (c.b && c.b !== 'pain') keys.push('b');
    if (!c.a && !c.b && c.pain >= 7) keys.push('t');
    if (!c.a && !c.b && n >= 2) keys.push('m');
    if (!c.a && !c.b && n === 0) keys.push('z');
    if (c.orders.some((o) => R.ORDER_TYPE[o] === null)) keys.push('c');
    if (c.orders.filter((o) => R.ORDER_TYPE[o] === 'lab').length >= 2) keys.push('labs');
    if (S().line.length >= 3) keys.push('line');
    return keys.find((k) => !coachSeen.has(k)) || null;
  }
  const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  const show = (el, on) => { if (el.hidden === on) el.hidden = !on; };

  function syncDOM(now) {
    const s = S();
    const st = K.api.status();
    legalNow = legal();
    const d = deskP();
    // HUD (the switch shows the other language's own name)
    setText($('lang'), I.lang === 'en' ? '中文' : 'EN');
    setText($('clock'), clockText(s.tick));
    setText($('waiting-n'), t('hud.waiting', { n: s.line.length + (d ? 1 : 0) }));
    const strikes = $('strikes');
    strikes.dataset.gaMax = String(s.maxHarm); strikes.dataset.gaThreshold = String(s.maxHarm);
    strikes.dataset.gaLevel = s.harm === 0 ? 'ok' : s.harm >= s.maxHarm - 1 ? 'danger' : 'caution';
    const pips = $('pips');
    const pipHTML = Array.from({ length: s.maxHarm }, (_, i) => `<i class="pip${i < s.harm ? ' on' : ''}"></i>`).join('');
    if (pips.innerHTML !== pipHTML) pips.innerHTML = pipHTML;
    // opening tag on the patient
    show(tag, legalNow.has('assess'));
    // chart
    const open = !!d && d.assessed && st === 'playing';
    show(chart, open);
    if (open) {
      const c = caseOf(d);
      setText($('c-quote'), `“${t(`case.${d.c}.say`)}”`);
      setText($('c-name'), name(d));
      setText($('c-age'), `${t('chart.age', { age: d.age })} · ${t('chart.waited', { m: (s.tick - d.arrive) * R.TICK_MIN })}`);
      setText($('c-pain'), t('chart.pain', { n: c.pain }));
      setText($('c-note'), t(`case.${d.c}.note`));
      const items = c.orders.map((o) => `<li>${t(`order.${o}`)}</li>`).join('');
      if ($('c-orders').innerHTML !== items) $('c-orders').innerHTML = items;
      const grid = d.vitals ? [['hr', d.vit.hr, d.vit.hr > R.LIMIT.hr], ['rr', d.vit.rr, d.vit.rr > R.LIMIT.rr],
        ['spo2', `${d.vit.spo2}%`, d.vit.spo2 < R.LIMIT.spo2], ['temp', (d.vit.temp / 10).toFixed(1), false]]
        .map(([k, v, over]) => `<span>${t(`vit.${k}`)}<b class="${over ? 'over' : ''}">${v}</b></span>`).join('')
        : `<span>${t('chart.novitals')}</span>`;
      if ($('vgrid').innerHTML !== grid) $('vgrid').innerHTML = grid;
      show(vbtn, legalNow.has('vitals'));
      setText(vbtn, `${t('act.vitals')} ${t('cost.tick')}`);
      show($('vlimit'), d.vitals);
      if (coachFor !== d.id) { coachFor = d.id; coachKey = pickCoach(d); if (coachKey) coachSeen.add(coachKey); }
      show($('coach'), !!coachKey || alerts.length > 0);
      setText($('coach-line'), [...(now - alertAt < 6000 ? alerts : []), coachKey ? t(`coach.${coachKey}`) : ''].filter(Boolean).join(' '));
      $('coach').classList.toggle('alert', now - alertAt < 6000 && alerts.length > 0);
    }
    // prompts: one at a time
    const first = open && s.triaged === 0 && R.truth(s, d).level === 4;
    const c = d && caseOf(d);
    const needVitals = open && !first && !vpromptUsed && legalNow.has('vitals') && !c.a && !c.b && R.resourceTypes(c.orders) >= 2;
    show(bprompt, first);
    if (first) { bprompt.dataset.gaPrompt = 'esi-4'; setText(bprompt, t('prompt.first')); }
    show(vprompt, needVitals);
    if (needVitals) setText(vprompt, t('prompt.vitals'));
    // bands
    const deciding = [1, 2, 3, 4, 5].every((n) => legalNow.has(`esi-${n}`));
    show(bands, deciding);
    document.body.classList.toggle('deciding', deciding);
    for (const b of bands.querySelectorAll('.band')) {
      setText(b.querySelector('.l'), t(`band.${b.dataset.gaAction.slice(4)}`));
      b.classList.toggle('hint', first && b.dataset.gaAction === 'esi-4');
    }
    show(waitBtn, legalNow.has('wait'));
    setText(waitBtn, t('act.wait'));
    // verdict / alerts (same slot as the chart)
    const v = s.verdict;
    const showVerdict = !open && st === 'playing' && ((v && now - verdictAt < 7000) || (alerts.length && now - alertAt < 6000));
    show(verdict, showVerdict);
    if (showVerdict) {
      const fresh = v && now - verdictAt < 7000;
      verdict.className = `verdict ${fresh ? (v.ok ? 'ok' : 'no') : 'no'}`;
      setText(verdict.querySelector('.head'), fresh ? (v.ok ? t('v.ok', { level: v.level }) : t('v.no', { truth: v.truth })) : '');
      setText(verdict.querySelector('.line'), [fresh ? why(v) : '', ...(now - alertAt < 6000 ? alerts : [])].filter(Boolean).join(' '));
    }
    // end of shift
    if (st !== 'playing') {
      if (endAt < 0) endAt = now + (still() ? 0 : 900);
      if (now >= endAt) showEnd(st);
    } else { endAt = -1; show(endBox, false); }
    if (!dare.hidden) setText($('d-body'), t(rival.score < s.patients.length ? 'dare.body' : 'dare.perfect', { friend: rival.score, total: s.patients.length }));
    dirty = false;
  }
  function crashLine(e) {
    const p = S().patients[e.id];
    return t(`ev.crash.${e.where}`, { name: name(p) });
  }
  // ---- Challenge a friend: a link with this night's seed and the score to beat ----------------------
  const dare = $('dare');
  const target = /^\d{1,3}$/.test(params.get('beat') || '') ? Number(params.get('beat')) : 0;
  let rival = null; // { seed, score } while the challenged night is on
  let dareNote = 'dare.send';
  function openDare() {
    if (target < 1 || target > S().patients.length || !params.has('seed')) return;
    rival = { seed: S().seed, score: target };
    show(dare, true);
    $('d-start').focus();
  }
  function versusLine(s) {
    const key = s.correct > rival.score ? 'dare.won' : s.correct === rival.score ? 'dare.tied' : 'dare.behind';
    return t(key, { you: s.correct, friend: rival.score });
  }
  function dareLink() {
    const url = new URL(location.pathname, location.href);
    url.search = new URLSearchParams({ seed: S().seed, lang: I.lang, beat: S().correct });
    return url.href;
  }
  async function sendDare() {
    const url = dareLink(), text = t('dare.text', { correct: S().correct, total: S().patients.length });
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ text, url }); return; }
      catch (err) { if (err.name === 'AbortError') return; } // closed the share sheet; anything else falls through to copying
    }
    try { await navigator.clipboard.writeText(`${text} ${url}`); dareNote = 'dare.copied'; }
    catch { // no clipboard here (an embedded page, or plain http): show the link, ready to copy
      const box = $('e-link');
      box.value = url; show(box, true); box.focus(); box.select();
    }
    dirty = true;
  }
  let crashLog = [];
  function showEnd(st) {
    const s = S();
    endBox.className = st;
    setText($('e-title'), t(st === 'won' ? 'end.won' : 'end.lost'));
    setText($('e-stats'), t('end.stats', { correct: s.correct, total: s.triaged, harm: s.harm }));
    const versus = $('e-versus'), raced = !!rival && rival.seed === s.seed;
    show(versus, raced);
    if (raced) setText(versus, versusLine(s));
    show($('e-dare'), s.correct > 0);
    setText($('e-dare'), t(dareNote));
    const cause = $('e-cause');
    show(cause, st === 'lost');
    if (st === 'lost') setText(cause, `${t('hud.strikes')} ${s.harm}/${s.maxHarm}: ${crashLog.join(' ')}`);
    const rows = s.patients.filter((p) => p.st !== 'future').map((p) => {
      const tr = R.truth(s, p).level;
      const band = p.level ? `<span class="sw b${p.level}">${p.level}</span>` : '<span class="sw">–</span>';
      const verdictText = p.level ? (p.level === tr ? t('end.rowok', { level: p.level }) : t('end.rowno', { level: p.level, truth: tr })) : '';
      const harm = p.st === 'crashed' ? ` · ${t('end.rowharm')}` : '';
      return `<li>${band}<span class="${p.level && p.level !== tr || harm ? 'bad' : ''}">${name(p)}: ${verdictText}${harm}</span></li>`;
    }).join('');
    if ($('e-rows').innerHTML !== rows) $('e-rows').innerHTML = rows;
    show(endBox, true);
  }

  // ---- Kernel events -----------------------------------------------------------------------------
  K.on((ev, act) => {
    if (ev === 'reset' || ev === 'restore') {
      actors.clear(); downAt.clear(); fx = []; alarmAt = -1e9; alerts = []; crashLog = []; verdictAt = -1e9; alertAt = -1e9; endAt = -1; coachFor = -1; dareNote = 'dare.send'; show($('e-link'), false);
      for (const p of K.S.patients) if (p.st === 'crashed') crashLog.push(name(p));
      syncActors(true);
      dirty = true;
      return;
    }
    const now = performance.now();
    const s = K.S;
    if (act.id.startsWith('esi-')) verdictAt = now;
    const crashes = s.events.filter((e) => e.kind === 'crash');
    if (crashes.length) {
      alerts = crashes.map(crashLine);
      if (s.harm < s.maxHarm) alerts.push(t('ev.harm', { left: s.maxHarm - s.harm }));
      alertAt = now;
      crashLog.push(...crashes.map(crashLine));
    } else if (now - alertAt > 1500) alerts = [];
    if (act.id === 'vitals') vpromptUsed = true;
    if (!FAST) onStep(act);
    syncActors(false);
    dirty = true;
  });

  // ---- Input -------------------------------------------------------------------------------------
  function act(id) {
    if (!legalNow.has(id) && !legal().has(id)) return;
    sound(id);
    K.api.step(id);
    syncDOM(performance.now());
  }
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-ga-action]');
    if (el) act(el.dataset.gaAction);
  });
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || !dare.hidden) return;
    const k = e.key.toLowerCase();
    if (/^[1-5]$/.test(k)) act(`esi-${k}`);
    else if (k === 'v') act('vitals');
    else if (k === 'w') act('wait');
    else if ((k === 'enter' || k === ' ') && legalNow.has('assess')) { e.preventDefault(); act('assess'); }
  });
  $('lang').addEventListener('click', () => { I.set(I.lang === 'en' ? 'zh-CN' : 'en'); resize(); syncDOM(performance.now()); });
  $('d-start').addEventListener('click', () => { show(dare, false); });
  $('e-dare').addEventListener('click', sendDare);
  $('e-retry').addEventListener('click', () => { K.api.reset(K.S.seed); syncDOM(performance.now()); });
  $('e-next').addEventListener('click', () => {
    const seed = (K.S.seed % 1000000) + 1;
    const url = new URL(location.href); url.searchParams.set('seed', String(seed)); url.searchParams.delete('beat'); history.replaceState(null, '', url);
    K.api.reset(seed); syncDOM(performance.now());
  });

  // ---- Sound (synth blips; the band clip uses the pack's contact sound) ---------------------------
  let audio = null, muted = false, clipBuf = null;
  $('snd').addEventListener('click', () => { muted = !muted; $('snd').setAttribute('aria-pressed', String(!muted)); });
  function ctx() {
    if (audio || muted) return audio;
    try {
      audio = new AudioContext();
      fetch(new URL('assets/style-bold-comic/contact.ogg', document.baseURI)).then((r) => r.arrayBuffer())
        .then((b) => audio.decodeAudioData(b)).then((buf) => { clipBuf = buf; }).catch(() => {});
    } catch { audio = null; }
    return audio;
  }
  function tone(f, at, dur, type = 'square', vol = 0.06) {
    const a = audio, o = a.createOscillator(), v = a.createGain();
    o.type = type; o.frequency.value = f;
    v.gain.setValueAtTime(vol, a.currentTime + at); v.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + at + dur);
    o.connect(v).connect(a.destination); o.start(a.currentTime + at); o.stop(a.currentTime + at + dur + 0.02);
  }
  function sound(id) {
    if (muted || !ctx()) return;
    if (id === 'assess') { tone(660, 0, 0.08, 'triangle'); tone(880, 0.07, 0.1, 'triangle'); }
    else if (id === 'vitals') { tone(990, 0, 0.07, 'sine', 0.08); tone(990, 0.25, 0.07, 'sine', 0.08); }
    else if (id === 'wait') tone(330, 0, 0.12, 'triangle', 0.04);
    else if (clipBuf) { const src = audio.createBufferSource(); src.buffer = clipBuf; src.connect(audio.destination); src.start(); }
    else tone(520, 0, 0.09);
    setTimeout(() => {
      if (!audio || muted) return;
      if (K.S.events.some((e) => e.kind === 'crash')) { for (let k = 0; k < 3; k++) { tone(880, k * 0.3, 0.14, 'sawtooth', 0.05); tone(660, k * 0.3 + 0.15, 0.14, 'sawtooth', 0.05); } }
      const st = K.api.status();
      if (st === 'won') [523, 659, 784, 1046].forEach((f, k) => tone(f, k * 0.12, 0.2, 'triangle', 0.06));
    }, 0);
  }

  // ---- Loop --------------------------------------------------------------------------------------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(64, now - last); last = now;
    moveActors(dt, now);
    if (dirty || !tag.hidden || !say.hidden || !verdict.hidden || endAt >= 0) syncDOM(now);
    placeDOM();
    drawWorld(now);
    requestAnimationFrame(frame);
  }
  function placeDOM() {
    const d = deskP();
    if (!tag.hidden) {
      const [x, y] = wristOf(), T = L.tag;
      const a = toScreen(x + T.dx, y + T.dy);
      const w = T.w * cam.s, h = Math.max(44, T.h * cam.s);
      const left = Math.max(8, Math.min(cam.W - w - 8, a.x));
      const top = Math.max(8, Math.min(cam.H - h - 8, a.y));
      Object.assign(tag.style, { left: `${left}px`, top: `${top}px`, width: `${w}px`, height: `${h}px` });
      // the nudge runs on the page clock (not a CSS animation) so it pauses and replays with the game
      const u = (performance.now() % 1600) / 1600;
      const k = (a0, a1, b0, b1) => b0 + (b1 - b0) * (u - a0) / (a1 - a0);
      const [r, sc] = still() || u < 0.7 ? [0, 1] : u < 0.78 ? [k(.7, .78, 0, -2), k(.7, .78, 1, 1.03)]
        : u < 0.86 ? [k(.78, .86, -2, 1.5), k(.78, .86, 1.03, 1)] : [k(.86, 1, 1.5, 0), 1];
      tag.style.transform = r ? `rotate(${r.toFixed(2)}deg) scale(${sc.toFixed(3)})` : '';
    }
    const talk = !L.phone && d && d.assessed && K.api.status() === 'playing';
    show(say, !!talk);
    if (talk) {
      setText(say, t(`case.${d.c}.say`));
      const a = toScreen(L.chair[0] + L.say[0] * L.chair[2] / 1.4, L.chair[1] + L.say[1] * L.chair[2]);
      const half = say.offsetWidth / 2 + 8;
      say.style.left = `${Math.max(half, Math.min(cam.W - half, a.x))}px`;
      say.style.top = `${Math.max(say.offsetHeight + 8, a.y)}px`;
    }
  }

  addEventListener('resize', resize);
  motion.addEventListener?.('change', () => { dirty = true; });
  resize();
  K.api.reset(Number(params.get('seed')) || 1);
  openDare();
  syncDOM(performance.now());
  placeDOM();
  window.__GA__ = K.api;
  requestAnimationFrame(frame);
})();
