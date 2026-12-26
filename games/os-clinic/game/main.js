// Clinic Scheduler (门诊调度室) — Interactive View, Hotspots, PCB Inspector, Audio & Cast Witness.
(async function () {
  // Position controls only after their final font metrics are available.
  const [I] = await Promise.all([
    window.GAI18n,
    document.fonts.load('16px Silkscreen').catch(() => []),
  ]);
  const t = (key, vars) => I.t(key, vars);
  // Prepare the result fonts and locale data before the last turn. The first
  // history timestamp and fallback glyph lookup otherwise block the dialog paint.
  function prepareResult() {
    const lang = I.lang;
    const stamp = new Intl.DateTimeFormat(lang, { dateStyle: 'short', timeStyle: 'short' }).format(Date.now());
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = 'bold 18px ui-monospace, monospace';
    ctx.measureText('✓×');
    for (const font of ['bold 22px', '600 12px', '12px', '16px']) {
      ctx.font = font + ' "Silkscreen", "PingFang SC", "Noto Sans CJK SC", system-ui, sans-serif';
      ctx.measureText(t('end.won') + t('end.lost') + stamp);
    }
  }
  prepareResult();
  const R = window.GAME_RULES;
  const params = new URLSearchParams(location.search);
  const tier = Number(params.get('tier'));
  const difficulty = [1, 2, 3, 4].includes(tier) ? tier : 1;
  // Let Escape dismiss the open notes before the kernel interprets it as Pause.
  addEventListener('keydown', event => {
    if (['Escape', 'r', 'R'].includes(event.key) && document.getElementById('notes').matches(':popover-open')) {
      event.stopImmediatePropagation();
    }
  }, true);
  const K = window.GAKernel({ ...R, init: (seed, tools) => R.init(seed, tools, difficulty) });
  const A = window.ClinicArt;

  const FAST = params.has('fast');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => motion.matches;
  const playNow = () => (window.GAPlayTime ? window.GAPlayTime() : performance.now());
  const $ = (id) => document.getElementById(id);

  const canvas = $('stage');
  const sign = $('queue-sign');
  const g = canvas.getContext('2d', { alpha: false });
  const hotspotsEl = $('hotspots');
  const bubblesEl = $('bubbles');
  const hudActionsEl = $('hud-actions');
  const feedbackEl = $('feedback-bar');
  const titlebarEl = $('titlebar');
  const pcbCardEl = $('pcb-card');
  const pcbToggleEl = $('pcb-toggle');
  const pcbTitleEl = $('pcb-title');
  const pcbBadgeEl = $('pcb-badge');
  const pcbGridEl = $('pcb-grid');
  const endEl = $('end');
  const notes = $('notes');

  // Crisp non-text SVG icons using cozy-pixel pack colors
  const ICONS = {
    admit: '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="2" width="10" height="12" fill="#f9ce9e" stroke="#38243a" stroke-width="2"/><rect x="5" y="1" width="4" height="3" fill="#ae4f43"/><rect x="10" y="9" width="5" height="2" fill="#35614e"/><rect x="11.5" y="7.5" width="2" height="5" fill="#35614e"/></svg>',
    'admit-susp': '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="2" width="9" height="11" fill="#f9ce9e" stroke="#38243a" stroke-width="2"/><rect x="4" y="1" width="4" height="3" fill="#8b4860"/><polygon points="12,14 9,10 11,10 11,5 13,5 13,10 15,10" fill="#ae4f43" stroke="#38243a" stroke-width="1"/></svg>',
    'dispatch-0': '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="2" width="12" height="12" fill="#f9ce9e" stroke="#38243a" stroke-width="2"/><rect x="7" y="4" width="2" height="8" fill="#38243a"/><rect x="5" y="5" width="2" height="2" fill="#38243a"/></svg>',
    'dispatch-1': '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="2" width="12" height="12" fill="#ffffff" stroke="#38243a" stroke-width="2"/><rect x="5" y="4" width="6" height="2" fill="#38243a"/><rect x="9" y="6" width="2" height="2" fill="#38243a"/><rect x="5" y="8" width="6" height="2" fill="#38243a"/><rect x="5" y="10" width="6" height="2" fill="#38243a"/></svg>',
    preempt: '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><polygon points="9,1 3,9 8,9 7,15 13,7 8,7" fill="#f9ce9e" stroke="#38243a" stroke-width="1.5"/></svg>',
    'suspend-blocked': '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="2" width="4" height="9" fill="#35614e" stroke="#38243a" stroke-width="1.5"/><polygon points="11,14 7,9 10,9 10,3 12,3 12,9 15,9" fill="#f9ce9e" stroke="#38243a" stroke-width="1"/></svg>',
    'suspend-ready': '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="3" width="5" height="7" fill="#f9ce9e" stroke="#38243a" stroke-width="1.5"/><polygon points="11,14 7,9 10,9 10,3 12,3 12,9 15,9" fill="#ae4f43" stroke="#38243a" stroke-width="1"/></svg>',
    'activate-ready': '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><polygon points="8,2 3,8 6,8 6,14 10,14 10,8 13,8" fill="#ffffff" stroke="#38243a" stroke-width="1.5"/></svg>',
    'activate-blocked': '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><polygon points="8,2 3,8 6,8 6,14 10,14 10,8 13,8" fill="#d48764" stroke="#38243a" stroke-width="1.5"/></svg>',
    tick: '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><polygon points="2,3 8,8 2,13" fill="#38243a"/><polygon points="8,3 14,8 8,13" fill="#ae4f43"/></svg>',
  };

  // Audio (cozy-pixel contact.ogg + subtle synth cues)
  let sfxOn = true;
  let audioCtx = null;
  const tapAudio = new Audio('assets/style-cozy-pixel/contact.ogg');
  tapAudio.volume = 0.45;

  let master = null;
  let occurrenceId = 0;
  function playCue(kind, impact) {
    const occurrence = String(++occurrenceId);
    impact.dataset.gaAudioOccurrence = occurrence;
    if (!sfxOn || FAST) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!audioCtx && AC) {
        audioCtx = new AC();
        master = audioCtx.createGain();
        master.connect(audioCtx.destination);
        audioCtx.createMediaElementSource(tapAudio).connect(master);
      }
      if (audioCtx?.state === 'suspended') audioCtx.resume().catch(() => {});
      // Play on the frame presenting this action, including the end dialog.
      requestAnimationFrame(() => {
        if (impact.dataset.gaAudioOccurrence === occurrence) sound(kind, occurrence);
      });
    } catch { /* audio device unavailable */ }
  }

  function sound(kind, occurrence) {
    if (!sfxOn) return;
    try {
      tapAudio.currentTime = 0;
      tapAudio.play().catch(() => {});
      if (!audioCtx) return;
      const t0 = audioCtx.currentTime;
      const bus = audioCtx.createGain();
      bus.connect(master);
      let end = t0;
      const tone = (freq, dur, delay = 0, type = 'triangle', vol = 0.07) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, t0 + delay);
        gain.gain.setValueAtTime(vol, t0 + delay);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + delay + dur);
        osc.connect(gain);
        gain.connect(bus);
        end = Math.max(end, t0 + delay + dur);
        osc.start(t0 + delay);
        osc.stop(t0 + delay + dur);
      };
      if (kind === 'start') { tone(392, 0.15); tone(523, 0.18, 0.08); }
      else if (kind === 'retry') { tone(330, 0.12); tone(494, 0.16, 0.07); }
      else if (kind === 'lost') { tone(330, 0.16); tone(247, 0.18, 0.12); tone(165, 0.3, 0.24); }
      else if (kind === 'good') { tone(523, 0.08); tone(659, 0.11, 0.05); }
      else if (kind === 'parallel') { tone(587, 0.08); tone(784, 0.09, 0.04); tone(987, 0.11, 0.09); }
      else if (kind === 'swap') { tone(440, 0.08); tone(330, 0.09, 0.05); }
      else if (kind === 'wake') { tone(659, 0.08); tone(880, 0.12, 0.06); }
      else if (kind === 'warn') { tone(240, 0.14, 0, 'sawtooth', 0.05); tone(180, 0.15, 0.09, 'sawtooth', 0.05); }
      else if (kind === 'won') { tone(523, 0.11); tone(659, 0.11, 0.09); tone(784, 0.12, 0.18); tone(1046, 0.22, 0.27); }
      window.__GA_AUDIO_PROBE__?.observeStinger(kind, bus, t0, end, { role: kind, occurrence });
    } catch { /* ignore headless audio restrictions */ }
  }

  // Camera & Native DPR Canvas (satisfies A1 on phone DPR=3 while cached backdrop keeps feel < 25ms)
  let L = A.getLayout(false);
  const cam = { s: 1, ox: 0, oy: 0, W: 1280, H: 800, dpr: 1 };
  const toScreen = (x, y) => ({ x: cam.ox + x * cam.s, y: cam.oy + y * cam.s });
  const toWorld = (sx, sy) => ({ x: (sx - cam.ox) / cam.s, y: (sy - cam.oy) / cam.s });

  function resize() {
    cam.dpr = Math.min(3, window.devicePixelRatio || 1);
    cam.W = innerWidth;
    cam.H = innerHeight;
    L = A.getLayout(cam.W < 700);
    canvas.width = Math.round(cam.W * cam.dpr);
    canvas.height = Math.round(cam.H * cam.dpr);
    canvas.style.width = `${cam.W}px`;
    canvas.style.height = `${cam.H}px`;
    cam.s = Math.min(cam.W / L.W, cam.H / L.H);
    cam.ox = (cam.W - L.W * cam.s) / 2;
    cam.oy = (cam.H - L.H * cam.s) / 2;
    // Mount the ticket display on the entrance, in the same world coordinates as the gate.
    const gate = toScreen(L.gate.x + L.gate.w - 62, L.gate.y + 7);
    Object.assign(sign.style, {
      left: gate.x + 'px', top: gate.y + 'px', transform: 'scale(' + cam.s + ')',
    });
    syncActors(true);
    renderUI();
    renderFrame(playNow());
  }

  // Actors & Smooth Transitions
  const actors = new Map();
  let selectedPatientId = null;
  let effects = [];
  let episodeStartMs = playNow();
  let lastTrTime = -1e9;
  let lastActionTime = -1e9;
  let lastActionId = null;
  let actionRev = 0;
  let lastFeedbackKey = '';
  let lastFeedbackVars = {};
  let lastFeedbackTone = '';
  let latestLife = null;

  function slotFor(S, p) {
    if (p.st === 'future') return null;
    if (p.st === 'running') return p.room === 1 ? L.slots.room1 : L.slots.room0;
    if (p.st === 'done') return L.slots.done;
    if (p.st === 'left') return L.slots.left;
    const same = S.patients.filter((q) => q.st === p.st);
    const idx = Math.max(0, same.findIndex((q) => q.id === p.id));
    const arr = L.slots[p.st] || L.slots.job;
    return arr[Math.min(idx, arr.length - 1)];
  }

  function syncActors(snap) {
    const S = K.S;
    if (!S) return;
    const ended = K.api.status() !== 'playing';
    for (const p of S.patients) {
      const target = slotFor(S, p);
      if (!target) { actors.delete(p.id); continue; }
      let a = actors.get(p.id);
      if (p.st === 'done' || p.st === 'left') {
        if (ended || snap || !a || a.exiting) { actors.delete(p.id); continue; }
        a.exiting = true;
        a.tx = a.x + (p.st === 'done' ? 32 : -32);
        a.ty = a.y;
        continue;
      }
      if (!a) {
        a = { id: p.id, sx: target[0], sy: target[1], x: target[0], y: target[1], tx: target[0], ty: target[1], midX: null, midY: null, creating: false, t0: 0, dur: 0, facing: 1, walking: false, fade: 1, exiting: false, prevSt: p.st };
        actors.set(p.id, a);
      } else {
        const wasJob = a.prevSt === 'job';
        const justCreated = wasJob && (p.st === 'ready' || p.st === 'susp-ready');
        a.x = a.tx;
        a.y = a.ty;
        a.sx = a.x;
        a.sy = a.y;
        a.tx = target[0];
        a.ty = target[1];
        // Leave room for the next patient's registration button on narrow screens.
        a.midX = (!snap && justCreated) ? (L.phone ? 118 : 468) : null;
        a.midY = (!snap && justCreated) ? (L.phone ? 216 : 214) : null;
        a.creating = !snap && justCreated;
        // Cross the hall between the two action buttons, keeping the face
        // visible while the patient walks from the waiting area to a doctor.
        a.returning = !snap && a.prevSt === 'susp-ready' && p.st === 'ready';
        a.crossHall = a.returning || (!snap && L.phone && a.prevSt === 'ready' && p.st === 'running');
        a.t0 = playNow();
        a.dur = snap ? 0 : (justCreated ? 340 : 280);
        a.exiting = false;
        a.fade = 1;
        a.prevSt = p.st;
        if (snap) { a.x = a.tx; a.y = a.ty; a.walking = false; a.creating = false; a.midX = null; a.midY = null; }
      }
    }
  }

  function stepActors(now, dt) {
    const instant = still();
    for (const [id, a] of actors.entries()) {
      if (instant) {
        a.x = a.tx; a.y = a.ty; a.walking = false; a.creating = false; a.midX = null; a.midY = null;
        if (a.exiting) { a.fade = 0; actors.delete(id); }
        continue;
      }
      if (a.dur > 0) {
        const u = Math.min(1, Math.max(0, (now - a.t0) / a.dur));
        let dx, dy;
        if (a.crossHall) {
          const aisle = L.phone ? L.W / 2 : L.hall.x + 54;
          const endY = a.returning ? a.ty : L.room0.y + 52;
          const k = Math.min(1, u * 3);
          const l = Math.min(1, Math.max(0, (u - 1 / 3) * 3));
          const m = Math.max(0, (u - 2 / 3) * 3);
          dx = u < 1 / 3 ? aisle - a.sx : a.tx - aisle;
          dy = a.ty - a.sy;
          a.x = a.sx + (aisle - a.sx) * k + (a.tx - aisle) * m;
          a.y = a.sy + (endY - a.sy) * l + (a.ty - endY) * m;
        } else if (a.midX !== null && a.midY !== null) {
          if (u < 0.45) {
            const k = u / 0.45;
            dx = a.midX - a.sx; dy = a.midY - a.sy;
            a.x = a.sx + dx * k;
            a.y = a.sy + dy * k;
            a.creating = true;
          } else {
            const k = (u - 0.45) / 0.55;
            dx = a.tx - a.midX; dy = a.ty - a.midY;
            a.x = a.midX + dx * k;
            a.y = a.midY + dy * k;
            a.creating = false;
          }
        } else {
          dx = a.tx - a.sx; dy = a.ty - a.sy;
          a.x = a.sx + dx * u;
          a.y = a.sy + dy * u;
          a.creating = false;
        }
        a.walking = u < 1 && Math.hypot(dx, dy) > 2;
        if (Math.abs(dx) > 1) a.facing = dx >= 0 ? 1 : -1;
        if (u >= 1) { a.dur = 0; a.creating = false; a.midX = null; a.midY = null; }
      } else {
        a.x = a.tx; a.y = a.ty; a.walking = false; a.creating = false;
      }
      if (a.exiting) {
        a.fade -= dt / 280;
        if (a.fade <= 0) actors.delete(id);
      }
    }
  }

  // ---- Dialogue Bubbles (strict life.mjs contract: exchange + bark + portrait + head anchor) ----
  function pickDialogue(S, now) {
    const elapsed = still() ? 0 : (now - episodeStartMs);
    const res = R.residentCount(S);
    const hasSuspReady = S.patients.some((p) => p.st === 'susp-ready');
    const hasBlocked = S.patients.some((p) => p.st === 'blocked');
    const legalIds = new Set(K.api.legalActions().map((a) => a.id));

    // Reciprocal NPC exchange (nurse <-> doc0) during opening, followed by a bark!
    if (S.turn === 0) {
      if (elapsed < 1050) {
        return { id: 'open-ex-1', speaker: 'nurse', recipient: 'doc0', kind: 'exchange', exchange: 'shift-open', text: t('bark.nurseOpen') };
      }
      if (elapsed < 2100) {
        return { id: 'open-ex-2', speaker: 'doc0', recipient: 'nurse', kind: 'exchange', exchange: 'shift-open', text: t('bark.docReply') };
      }
      return { id: 'open-bark-1', speaker: 'nurse', recipient: '', kind: 'bark', exchange: '', text: t('bark.admitDone') };
    }
    if (S.turn === 1) {
      return { id: 'turn1-bark', speaker: 'doc0', recipient: '', kind: 'bark', exchange: '', text: t('bark.docReply') };
    }
    if (legalIds.has('preempt')) {
      return { id: `bark-preempt-${S.turn}`, speaker: 'nurse', recipient: '', kind: 'bark', exchange: '', text: t('bark.preempt') };
    }
    if (hasSuspReady) {
      return { id: `bark-susp-${S.turn}`, speaker: 'nurse', recipient: '', kind: 'bark', exchange: '', text: t('bark.suspReady') };
    }
    if (res >= S.memCap && hasBlocked && S.patients.some((p) => p.st === 'job')) {
      return { id: `bark-mem-${S.turn}`, speaker: 'nurse', recipient: '', kind: 'bark', exchange: '', text: t('bark.memFull') };
    }
    if (S.cpus === 2 && S.events.some((e) => e.kind === 'beat')) {
      return { id: `bark-doc2-${S.turn}`, speaker: 'doc1', recipient: '', kind: 'bark', exchange: '', text: t('bark.doc2Join') };
    }
    return null;
  }

  let lastBubbleId = '';
  function updateDialogueBubble(S, now, headPosMap) {
    if (K.api.status() !== 'playing') {
      if (lastBubbleId) { bubblesEl.innerHTML = ''; lastBubbleId = ''; }
      return;
    }
    const line = pickDialogue(S, now);
    if (!line || !headPosMap.has(line.speaker)) {
      if (lastBubbleId) { bubblesEl.innerHTML = ''; lastBubbleId = ''; }
      return;
    }
    const head = headPosMap.get(line.speaker);
    if (line.id !== lastBubbleId) {
      lastBubbleId = line.id;
      const b = document.createElement('div');
      b.className = 'bubble ga-dialogue';
      b.setAttribute('aria-live', 'polite');
      b.dataset.gaLifeSpeech = line.id;
      b.dataset.speaker = line.speaker;
      if (line.recipient) b.dataset.recipient = line.recipient;
      b.dataset.kind = line.kind;
      if (line.exchange) b.dataset.exchange = line.exchange;

      const pc = document.createElement('canvas');
      pc.className = 'portrait';
      pc.width = 32;
      pc.height = 32;
      A.drawPortrait(pc, line.speaker);

      const wrap = document.createElement('div');
      wrap.className = 'btext';
      const who = document.createElement('b');
      who.textContent = t(`staff.${line.speaker}`);
      const msg = document.createElement('span');
      msg.dataset.gaLifeLine = '';
      msg.textContent = line.text;
      wrap.append(who, msg);
      b.append(pc, wrap);
      bubblesEl.replaceChildren(b);
    }
    const b = bubblesEl.firstElementChild;
    if (b) {
      const bw = b.offsetWidth || 200;
      const half = Math.ceil(bw / 2) + 8;
      // Keep nurse clear of gate walk-ins, Admit button & top tools; keep doc0/doc1 clear of nearby hotspots!
      const offsetX = line.speaker === 'nurse' ? (L.phone ? 24 : 112) : (L.phone ? 24 : 18);
      const clampedX = Math.max(half, Math.min(cam.W - half, head.x + offsetX));
      const tail = Math.round(head.x - clampedX);
      b.style.left = `${Math.round(clampedX)}px`;
      b.style.top = `${Math.round(head.y - 6)}px`;
      b.style.setProperty('--tail', `${tail}px`);
    }
  }

  // ---- PCB Inspector Card -----------------------------------------------------------------------
  let boardInfo = null;

  function workload(p) {
    return t(p.workTotal > 3 ? 'board.complex' : p.needLab ? 'board.labCase' : 'board.simple');
  }

  function updateBoard(S) {
    const present = S.patients.filter((p) => !['future', 'done', 'left'].includes(p.st));
    const front = (state) => R.sortForService(present.filter((p) => p.st === state))[0];
    const selected = S.patients.find((q) => q.id === selectedPatientId && q.st !== 'future');
    const p = selected ||
      present.find((q) => q.id === S.lastTransition?.id) ||
      front('ready') || front('job') || front('susp-ready') || front('running') || present[0];
    boardInfo = null;
    if (p) {
      const name = t(`name.${p.nameIdx}`);
      const who = p.pid ? `#${p.pid} ${name}` : name;
      const category = p.urgent ? t('board.urgent') + ' · ' + workload(p) : workload(p);
      let next;
      if (p.st === 'done' || p.st === 'left') next = t(`state.${p.st}`);
      else if (p.st === 'job') next = t('board.register');
      else if (p.st === 'susp-ready') next = t('board.activate');
      else if (p.labRem > 0) next = t('board.testing', { n: p.labRem });
      else if (p.st === 'ready') next = t(p.labDone ? 'board.return' : p.prog ? 'board.resume' : 'board.consult');
      else next = t(p.needLab && !p.labDone ? 'board.order' : 'board.finish', { room: p.room + 1 });
      const remaining = p.st === 'left' || p.st === 'done' ? '' : t('board.work', { n: R.workRem(p) });
      boardInfo = { who, category, remaining, next, pinned: selected?.st };
    }
    const labels = [t('desc')];
    if (p) labels.push(boardInfo.who, t(`state.${p.st}`), boardInfo.category, boardInfo.remaining, boardInfo.next);
    canvas.setAttribute('aria-label', labels.filter(Boolean).join(' · '));
  }

  function expandChart(open) {
    pcbGridEl.hidden = !open;
    pcbToggleEl.setAttribute('aria-expanded', String(open));
    pcbTitleEl.textContent = t(open ? 'pcb.hide' : 'pcb.details');
  }

  function renderPcbCard() {
    const S = K.S;
    if (K.api.status() !== 'playing') selectedPatientId = null;
    if (S) updateBoard(S);
    if (selectedPatientId === null || !S) { pcbCardEl.hidden = true; return; }
    const p = S.patients.find((q) => q.id === selectedPatientId);
    if (!p || p.st === 'future') {
      selectedPatientId = null;
      pcbCardEl.hidden = true;
      return;
    }
    pcbCardEl.hidden = false;
    expandChart(!pcbGridEl.hidden);
    pcbBadgeEl.textContent = p.pid ? `#${p.pid}` : t(`name.${p.nameIdx}`);
    pcbBadgeEl.className = 'pcb-badge' + (p.urgent ? ' urgent' : '');

    const inMem = p.st === 'ready' || p.st === 'running' || p.st === 'blocked';
    const labStr = !p.needLab ? t('pcb.labNone') : p.labDone ? t('pcb.labDone') :
      p.labRem > 0 ? t('pcb.labWait', { n: p.labRem }) : t('pcb.pending');
    const rows = [
      [p.pid ? t('pcb.title') : t('pcb.jobTitle'), t(`name.${p.nameIdx}`)],
      [t('pcb.lifecycle'), p.pcbFreed ? t('confirm.done', { pid: p.pid }) : p.pid ? t('pcb.lifeAlloc', { pid: p.pid }) : t('pcb.lifeNone')],
      [t('pcb.state'), t(`state.${p.st}`)],
      [t('pcb.workload'), workload(p)],
      [t('pcb.prog'), `${p.prog} / ${p.workTotal}${p.wasPreempted ? ` (${t('pcb.preempted')})` : ''}`],
      [t('pcb.lab'), labStr],
      [t('pcb.patience'), `${p.patience} / ${p.maxPatience}`],
      [t('pcb.seat'), inMem ? t('pcb.memIn') : t('pcb.memOut')],
    ];
    pcbGridEl.innerHTML = '';
    for (const [k, v] of rows) {
      const dt = document.createElement('dt'); dt.textContent = k;
      const dd = document.createElement('dd'); dd.textContent = v;
      pcbGridEl.append(dt, dd);
    }
  }

  // ---- HUD, Hotspots & End Dialog ---------------------------------------------------------------
  function showNotes(list, S) {
    list.replaceChildren();
    if (!S.lessons.length) list.textContent = t('notes.empty');
    for (const { key, tick, pid } of [...S.lessons].reverse()) {
      const [title, clinic, computer] = window.ClinicLessons[key][I.lang];
      const card = document.createElement('article');
      const heading = document.createElement('h3');
      heading.textContent = t('hud.tick', { tick }) + (pid ? ' · #' + pid : '') + ' · ' + title;
      card.append(heading);
      for (const [label, text] of [['notes.clinic', clinic], ['notes.computer', computer]]) {
        const row = document.createElement('p');
        const tag = document.createElement('strong');
        tag.textContent = t(label);
        row.append(tag, ' ', text);
        card.append(row);
      }
      list.append(card);
    }
  }

  function choosePrompt(S, legalSet) {
    if (S.pcbCreated === 0 && legalSet.has('admit')) return { id: 'admit', text: t('prompt.admit') };
    if (S.pcbCreated === 1 && S.good === 0 && legalSet.has('dispatch-0')) return { id: 'dispatch-0', text: t('prompt.dispatch') };
    const urgent = S.patients.find(p => p.urgent && p.patience === S.urgentWait &&
      ['ready', 'job', 'susp-ready'].includes(p.st));
    if (urgent) {
      const options = urgent.st === 'ready' ? ['dispatch-0', 'dispatch-1', 'preempt']
        : [urgent.st === 'job' ? 'admit' : 'activate-ready', 'suspend-blocked', 'suspend-ready'];
      const id = options.find(option => legalSet.has(option));
      if (id) return { id, text: t('prompt.deadline', { n: urgent.patience, action: t('act.' + id) }) };
    }
    if (legalSet.has('preempt')) return { id: 'preempt', text: t('prompt.preempt') };
    const res = R.residentCount(S);
    if (res >= S.memCap && legalSet.has('suspend-blocked') && S.patients.some((p) => p.st === 'job' || p.st === 'susp-ready')) {
      return { id: 'suspend-blocked', text: t('prompt.suspend') };
    }
    if (legalSet.has('activate-ready')) return { id: 'activate-ready', text: t('prompt.activate') };
    if (S.cpus === 2 && S.parallelTicks === 0 && legalSet.has('dispatch-1') && S.rooms[0] !== -1) {
      return { id: 'dispatch-1', text: t('prompt.parallel') };
    }
    if (S.good === 0 && S.patients.some(p => p.st === 'blocked')) {
      if (legalSet.has('dispatch-0')) return { id: 'dispatch-0', text: t('prompt.labRoom') };
      if (legalSet.has('admit')) return { id: 'admit', text: t('prompt.labAdmit') };
    }
    if (S.pcbCreated === 1 && S.rooms[0] !== -1 && legalSet.has('admit')) {
      return { id: 'admit', text: t('prompt.busy') };
    }
    if (S.difficulty === 1) {
      for (const id of ['dispatch-0', 'dispatch-1', 'admit']) {
        if (legalSet.has(id)) return { id, text: t(id === 'admit' ? 'prompt.check' : 'prompt.room') };
      }
    }
    return null;
  }

  const BTN_CLASS = {
    admit: 'primary',
    'admit-susp': 'subtle',
    'dispatch-0': 'good',
    'dispatch-1': 'good',
    preempt: 'warn',
    'suspend-blocked': 'primary',
    'suspend-ready': 'subtle',
    'activate-ready': 'good',
    'activate-blocked': 'subtle',
  };

  function focusNextAction() {
    const target = hotspotsEl.querySelector('[data-ga-prompt]') ||
      hotspotsEl.querySelector('button') || hudActionsEl.querySelector('button');
    target?.focus({ preventScroll: true });
  }

  function renderUI() {
    const S = K.S;
    if (!S) return;
    const st = K.api.status();
    const res = R.residentCount(S);

    sign.dataset.state = st === 'playing' ? (S.pcbCreated ? 'open' : 'start') : st;
    sign.textContent = st === 'won' ? '✓' : st === 'lost' ? '×' : S.pcbCreated ? '#' + (S.nextPid - 1) : '—';

    // Show explicit visible title, subtitle & goal banner on opening frame (turn 0)
    titlebarEl.hidden = !(st === 'playing' && S.turn === 0);

    $('hud-beat').textContent = t(`beat.${S.beat}`);
    $('hud-tick').textContent = t('hud.tick', { tick: S.tick });
    const cpuEl = $('hud-cpu');
    cpuEl.textContent = S.cpus >= 2 ? t('hud.cpu2') : t('hud.cpu1');
    cpuEl.className = 'chip cpu' + (S.rooms[0] !== -1 && S.rooms[1] !== -1 ? ' parallel' : '');

    const memEl = $('hud-mem');
    memEl.dataset.gaMax = String(S.memCap);
    memEl.textContent = res >= S.memCap ? t('hud.memFull', { res, cap: S.memCap }) : t('hud.mem', { res, cap: S.memCap });
    memEl.dataset.gaLevel = res >= S.memCap ? 'danger' : (res >= S.memCap - 1 ? 'warn' : 'ok');

    $('hud-cured').textContent = t('hud.cured', { good: S.good, total: S.total });

    const strikesEl = $('hud-strikes');
    strikesEl.dataset.gaMax = String(S.maxBad);
    strikesEl.dataset.gaThreshold = String(S.maxBad);
    // A single tick can exhaust several patients' patience simultaneously.
    const atRisk = S.patients.filter((p) => p.patience <= 1 &&
      (p.st === 'job' || p.st === 'ready' || p.st === 'susp-ready')).length;
    const deadline = $('urgent-wait');
    deadline.hidden = S.urgentWait === null || st !== 'playing';
    deadline.dataset.gaLevel = S.urgentWait === 1 ? 'danger' : 'ok';
    $('urgent-warning').hidden = S.urgentWait !== 1;
    $('urgent-steps').textContent = S.urgentWait ?? '';
    const strikeLevel = S.urgentWait === 1 || S.strikes + Math.max(1, atRisk) >= S.maxBad ? 'danger' : 'ok';
    strikesEl.dataset.gaLevel = strikeLevel;
    $('strike-warn').hidden = strikeLevel === 'ok';
    const pipsEl = $('strike-pips');
    pipsEl.innerHTML = '';
    for (let i = 0; i < S.maxBad; i++) {
      const pip = document.createElement('span');
      pip.className = 'pip' + (i < S.strikes ? ' hit' : '');
      pipsEl.append(pip);
    }

    $('review-label').textContent = t(S.lessons.at(-1)?.tick === S.tick ? 'notes.new' : 'notes.open', { n: S.lessons.length });
    const review = $('review');
    review.hidden = st !== 'playing';
    review.dataset.state = st !== 'playing' ? st : lastFeedbackTone === 'warn' ? 'walkout'
      : lastActionId === 'admit' ? 'checked-in' : 'open';
    if (notes.matches(':popover-open')) showNotes($('notes-list'), S);
    feedbackEl.className = 'feedback-bar' + (lastFeedbackTone ? ` ${lastFeedbackTone}` : '');
    feedbackEl.textContent = lastFeedbackKey ? t(lastFeedbackKey, lastFeedbackVars) : '';
    if (lastActionId && S.turn > 0) feedbackEl.dataset.gaConfirmed = lastActionId;
    else delete feedbackEl.dataset.gaConfirmed;

    // Rebuilding the action list removes the focused button from the DOM.
    const focusedAction = document.activeElement.closest('[data-ga-action]:focus-visible');
    hotspotsEl.innerHTML = '';
    hudActionsEl.innerHTML = '';
    const legal = K.api.legalActions();
    const legalSet = new Set(legal.map((a) => a.id));
    const prompt = st === 'playing' ? choosePrompt(S, legalSet) : null;

    if (st === 'playing') {
      const placed = [];
      const buttons = [];
      let promptSpec = null;
      for (const a of legal) {
        if (a.id === 'tick') {
          const tb = document.createElement('button');
          tb.type = 'button';
          tb.className = 'tick-btn ga-button';
          if (!prompt && (legal.length === 1 || S.difficulty === 1)) feedbackEl.textContent = t('prompt.wait');
          tb.dataset.gaAction = 'tick';
          tb.setAttribute('aria-keyshortcuts', 'W Space');
          tb.innerHTML = `${ICONS.tick}<span>${t('act.tick')}</span>`;
          hudActionsEl.append(tb);
          continue;
        }
        const anchor = L.hotspots[a.id];
        if (!anchor) continue;
        const pos = toScreen(anchor.x, anchor.y);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `hotspot-btn ga-button${prompt?.id === a.id ? ' hot' : ''}`;
        if (BTN_CLASS[a.id] === 'primary' || BTN_CLASS[a.id] === 'warn') btn.setAttribute('data-primary', '');
        btn.dataset.gaAction = a.id;
        btn.dataset.gaWorldObject = a.id;
        if (prompt?.id === a.id) btn.dataset.gaPrompt = a.id;
        const dv = R.preview(S, a.id);
        const memTxt = dv.mem > 0 ? `+${dv.mem}` : String(dv.mem);
        const badHtml = dv.strikes !== 0
          ? `<span class="dv-bad" data-ga-delta="strikes" data-ga-value="${dv.strikes}">!${dv.strikes > 0 ? `+${dv.strikes}` : dv.strikes}</span>`
          : '';
        const imp = dv.strikes > 0 ? 'high' : (dv.mem !== 0 ? 'medium' : 'low');
        const previewHtml = `<span class="act-delta" data-ga-preview data-ga-impact="${imp}"><span class="dv-mem" data-ga-delta="mem" data-ga-value="${dv.mem}">${memTxt}</span>${badHtml}</span>`;
        btn.innerHTML = `${ICONS[a.id] || ''}<span>${t(`act.${a.id}`)}</span>${previewHtml}`;
        btn.style.left = '0px';
        btn.style.top = '0px';
        hotspotsEl.append(btn);
        buttons.push({ btn, a, pos });
      }
      // Read dimensions in one layout pass before positioning the controls.
      for (const { btn, a, pos } of buttons) {
        const w = btn.offsetWidth;
        const h = btn.offsetHeight;
        const hw = Math.ceil(w / 2) + 4;
        const hh = Math.ceil(h / 2) + 4;
        const lane = L.phone && a.id.startsWith('suspend-')
          ? cam.W * (a.id === 'suspend-ready' ? 0.22 : 0.78) : pos.x;
        const cx = Math.max(hw, Math.min(cam.W - hw, lane));
        const cy = Math.max(58 + hh, Math.min(cam.H - 58 - hh, pos.y));
        const rec = { id: a.id, btn, cx, cy, w, h, hw, hh };
        placed.push(rec);
        if (prompt?.id === a.id) promptSpec = { rec, text: prompt.text };
      }

      // Guarantee >= 12px touch clearance between any two hotspot buttons across all aspect ratios (U7)
      const MIN_GAP = 12;
      for (let pass = 0; pass < 4; pass++) {
        for (let i = 0; i < placed.length; i++) {
          for (let j = i + 1; j < placed.length; j++) {
            const u = placed[i], v = placed[j];
            const ox = (u.hw + v.hw - 8 + MIN_GAP) - Math.abs(u.cx - v.cx);
            const oy = (u.hh + v.hh - 8 + MIN_GAP) - Math.abs(u.cy - v.cy);
            if (ox > 0 && oy > 0) {
              if (ox <= oy) {
                const push = Math.ceil(ox / 2) + 1;
                if (u.cx <= v.cx) { u.cx -= push; v.cx += push; }
                else { u.cx += push; v.cx -= push; }
              } else {
                const push = Math.ceil(oy / 2) + 1;
                if (u.cy <= v.cy) { u.cy -= push; v.cy += push; }
                else { u.cy += push; v.cy -= push; }
              }
              u.cx = Math.max(u.hw, Math.min(cam.W - u.hw, u.cx));
              v.cx = Math.max(v.hw, Math.min(cam.W - v.hw, v.cx));
              u.cy = Math.max(58 + u.hh, Math.min(cam.H - 58 - u.hh, u.cy));
              v.cy = Math.max(58 + v.hh, Math.min(cam.H - 58 - v.hh, v.cy));
            }
          }
        }
      }
      for (const rec of placed) {
        rec.btn.style.left = `${Math.round(rec.cx - rec.w / 2)}px`;
        rec.btn.style.top = `${Math.round(rec.cy - rec.h / 2)}px`;
      }
      if (promptSpec) {
        const { rec, text } = promptSpec;
        const pill = document.createElement('div');
        pill.className = 'prompt-pill';
        pill.textContent = text;
        hotspotsEl.append(pill);
        const phw = Math.ceil(pill.offsetWidth / 2) + 8;
        const phh = pill.offsetHeight || 28;
        const below = rec.id === 'admit' || rec.id === 'dispatch-0' || rec.id === 'dispatch-1' || rec.cy < 220;
        let py = below
          ? Math.min(cam.H - 60 - phh, rec.cy + rec.hh + 2)
          : Math.max(60, rec.cy - rec.hh - phh - 4);
        if (L.phone) {
          py = Math.max(52, toScreen(0, L.gate.y).y - phh - 10);
        }
        pill.style.left = `${Math.round(L.phone ? cam.W / 2 : Math.max(phw, Math.min(cam.W - phw, rec.cx)))}px`;
        pill.style.top = `${Math.round(py)}px`;
      }
    }

    // Keep notes in the active accessibility tree when the result dialog is modal.
    const notesHost = st === 'playing' ? document.body : endEl.querySelector('.end-panel');
    if (notes.parentElement !== notesHost) notesHost.append(notes);
    if (st === 'playing') {
      endEl.hidden = true;
    } else {
      if (notes.matches(':popover-open')) notes.hidePopover();
      endEl.hidden = false;
      $('e-next').hidden = st !== 'won';
      $('e-next').textContent = t(S.difficulty < 4 ? 'end.advance' : 'end.next', { n: S.difficulty + 1 });
      $('e-title').textContent = t(st === 'won' ? 'end.won' : 'end.lost');
      const causeEl = $('e-cause');
      if (st === 'lost') {
        causeEl.hidden = false;
        causeEl.textContent = R.missedUrgent(S) ? t('end.causeUrgent') : S.bad >= S.maxBad
          ? t('end.causeHarm', { bad: S.bad, maxBad: S.maxBad })
          : t('end.causeTime');
      } else {
        causeEl.hidden = true;
      }
      $('e-stats').textContent = t('end.stats', {
        good: S.good, total: S.total, par: S.parallelTicks, swaps: S.swaps, preempts: S.preempts,
        created: S.pcbCreated || 0, freed: S.pcbFreed || 0,
      });
    }

    renderPcbCard();
    if (focusedAction && st === 'playing') focusNextAction();
  }

  function onStep(act) {
    const S = K.S;
    if (!pcbGridEl.hidden) expandChart(false);
    const now = playNow();
    lastActionTime = now;
    lastActionId = act?.id || null;
    actionRev += 1;
    if (S.lastTransition) lastTrTime = now;

    lastFeedbackTone = 'good';
    const evs = S.events || [];
    const beatEv = evs.find((e) => e.kind === 'beat');
    const walkEv = evs.find((e) => e.kind === 'walkout');
    const suspWakeEv = evs.find((e) => e.kind === 'susp-wake');
    const parEv = evs.find((e) => e.kind === 'parallel');
    const doneEv = evs.find((e) => e.kind === 'done');
    const consult = evs.find((e) => e.kind === 'dispatch' && S.patients[e.id].st === 'running' &&
      S.patients[e.id].needLab && !S.patients[e.id].labDone);

    let cue = 'good';
    if (walkEv) {
      lastFeedbackKey = 'confirm.walkout';
      lastFeedbackVars = {};
      lastFeedbackTone = 'warn';
      cue = 'warn';
    } else if (beatEv) {
      lastFeedbackKey = `confirm.beat.${beatEv.beat}`;
      lastFeedbackVars = {};
      cue = 'parallel';
    } else if (consult) {
      lastFeedbackKey = 'confirm.consult';
      lastFeedbackVars = { pid: consult.pid };
    } else if (suspWakeEv) {
      lastFeedbackKey = 'confirm.susp-wake';
      lastFeedbackVars = { pid: suspWakeEv.pid };
      cue = 'wake';
    } else if (S.lastTransition && Object.hasOwn({
      admit: 1, 'admit-susp': 1, dispatch: 1, preempt: 1, 'suspend-blocked': 1, 'suspend-ready': 1,
      'activate-ready': 1, 'activate-blocked': 1, 'io-block': 1, 'io-wake': 1, done: 1,
    }, S.lastTransition.kind)) {
      lastFeedbackKey = `confirm.${S.lastTransition.kind}`;
      lastFeedbackVars = { pid: S.lastTransition.pid || '' };
      cue = parEv ? 'parallel' : (act?.id?.startsWith('suspend') ? 'swap' : 'good');
    } else if (doneEv) {
      lastFeedbackKey = 'confirm.done';
      lastFeedbackVars = { pid: doneEv.pid };
    } else {
      lastFeedbackKey = 'hud.tick';
      lastFeedbackVars = { tick: S.tick };
    }

    const outcome = K.api.status();
    if (outcome === 'playing') playCue(cue, walkEv ? $('hud-strikes') : feedbackEl);
    else playCue(outcome, $('e-title'));

    if (!still()) {
      const spot = (act && L.hotspots[act.id]) || L.staff.chief;
      const pal = A.PAL;
      if (spot) effects.push({ kind: 'burst', x: spot.x, y: spot.y - 20, t0: now, dur: 520, col: pal.accent });
      if (act?.id === 'admit' || act?.id === 'admit-susp') {
        effects.push({ kind: 'pcb-alloc', x: L.staff.nurse.x - (L.phone ? 26 : 30), y: L.staff.nurse.y - 24, t0: now, dur: 560 });
      }
      for (const ev of evs) {
        if (ev.kind === 'pcb-free') {
          const fromPos = ev.room === 1 ? L.slots.room1 : L.slots.room0;
          effects.push({
            kind: 'pcb-free',
            x1: fromPos[0], y1: fromPos[1] - 24,
            x2: L.reg.x + (L.phone ? 60 : 60), y2: L.reg.y + (L.phone ? 54 : 124),
            t0: now, dur: 560,
          });
        }
      }
      if (act?.id === 'suspend-blocked' || act?.id === 'suspend-ready' || act?.id === 'admit-susp') {
        effects.push({ kind: 'arrow', x1: L.lab.x + 80, y1: L.lab.y + L.lab.h - 20, x2: L.suspBlocked.x + 120, y2: L.suspBlocked.y + 80, t0: now, dur: 520, col: pal.surface });
      } else if (act?.id === 'activate-ready' || act?.id === 'activate-blocked') {
        effects.push({ kind: 'arrow', x1: L.suspReady.x + 120, y1: L.suspReady.y + 60, x2: L.hall.x + 120, y2: L.hall.y + L.hall.h - 40, t0: now, dur: 520, col: pal.onAccent });
      }
      if (effects.length > 16) effects = effects.slice(-16);
    }

    syncActors(false);
    renderUI();
    // The frame loop paints the new scene once, after the controls update.
  }

  // ---- Main Render Pipeline ---------------------------------------------------------------------
  let prevNow = playNow();

  function renderFrame(now) {
    const dt = Math.min(60, Math.max(0, now - prevNow));
    prevNow = now;
    const S = K.S;
    if (!S) return;

    const isStill = still();
    const animNow = isStill ? 0 : Math.max(0, now - episodeStartMs);
    stepActors(now, dt);
    const pal = A.PAL;

    g.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
    g.imageSmoothingEnabled = false;
    g.fillStyle = pal.sky;
    g.fillRect(0, 0, cam.W, cam.H);

    g.save();
    g.translate(Math.round(cam.ox), Math.round(cam.oy));
    g.scale(cam.s, cam.s);

    const bg = A.ensureBackdrop(L, S, t, I.lang, cam.dpr);
    g.drawImage(bg, 0, 0, L.W, L.H);

    const lastTrAge = isStill ? 9999 : (now - lastTrTime);
    A.drawDynamicScene(g, L, S, t, animNow, lastTrAge, isStill, boardInfo);

    const st = K.api.status();
    const won = st === 'won';
    const actAge = isStill ? 9999 : (now - lastActionTime);
    const scaleChar = L.phone ? 0.82 : 1.0;

    // Draw Staff: Chief (player), Nurse He (npc), Dr. Lin (npc), Dr. Zhou (npc)
    const chiefPos = L.staff.chief;
    A.drawPerson(g, {
      x: chiefPos.x, y: chiefPos.y, role: 'chief', skin: 0, hair: 1, coat: 0,
      walking: actAge < 360, time: animNow, facing: 1, cheer: won, s: scaleChar,
    });
    const nursePos = L.staff.nurse;
    A.drawPerson(g, {
      x: nursePos.x, y: nursePos.y, role: 'nurse', skin: 0, hair: 0, coat: 0,
      walking: actAge < 360 && lastActionId === 'admit', time: animNow, facing: -1, cheer: won, s: scaleChar,
    });
    const doc0Pos = L.staff.doc0;
    A.drawPerson(g, {
      x: doc0Pos.x, y: doc0Pos.y, role: 'doc', skin: 1, hair: 0, coat: 0,
      walking: S.rooms[0] !== -1 && actAge < 420, time: animNow, facing: 1, cheer: won, s: scaleChar,
    });
    if (S.cpus >= 2) {
      const doc1Pos = L.staff.doc1;
      A.drawPerson(g, {
        x: doc1Pos.x, y: doc1Pos.y, role: 'doc', skin: 0, hair: 2, coat: 0,
        walking: S.rooms[1] !== -1 && actAge < 420, time: animNow, facing: 1, cheer: won, s: scaleChar,
      });
    }

    // Draw Patients sorted by Y
    const visiblePatients = [];
    for (const a of actors.values()) {
      const p = S.patients[a.id];
      if (p) visiblePatients.push({ a, p });
    }
    visiblePatients.sort((u, v) => u.a.y - v.a.y);

    for (const { a, p } of visiblePatients) {
      g.save();
      g.globalAlpha = Math.max(0, Math.min(1, a.fade));
      const waiting = p.st === 'job' || p.st === 'ready' || p.st === 'susp-ready';
      A.drawPerson(g, {
        x: a.x, y: a.y, role: 'patient',
        skin: p.skin, hair: p.hair, coat: p.coat, urgent: p.urgent,
        hasPcb: p.pid !== null && !a.creating, pid: a.creating ? null : p.pid,
        labDone: p.labDone, labRem: (p.st === 'blocked' || p.st === 'susp-blocked') ? p.labRem : 0,
        prog: p.prog, workTotal: p.workTotal,
        patience: waiting ? p.patience : null, maxPatience: p.maxPatience,
        wasPreempted: p.wasPreempted,
        walking: a.walking, time: animNow, facing: a.facing,
        selected: selectedPatientId === p.id, cheer: won, s: scaleChar,
      });
      g.restore();
    }

    if (!isStill) A.drawEffects(g, effects, now);
    A.drawEnding(g, L, st, animNow);
    g.restore();

    // Publish __GA_LIFE__() with exact orthographic depth & projected head positions
    const proj = (wx, wy) => toScreen(wx, wy);
    const castActors = [
      { id: 'chief', role: 'player', x: chiefPos.x, y: chiefPos.y, state: actAge < 360 ? 'work' : (won ? 'celebrate' : 'idle'), rev: actionRev, action: actAge < 420 ? lastActionId : null },
      { id: 'nurse', role: 'npc', x: nursePos.x, y: nursePos.y, state: actAge < 360 && lastActionId === 'admit' ? 'work' : (won ? 'celebrate' : 'idle'), rev: actionRev, action: actAge < 420 && lastActionId === 'admit' ? 'admit' : null },
      { id: 'doc0', role: 'npc', x: doc0Pos.x, y: doc0Pos.y, state: S.rooms[0] !== -1 ? 'work' : (won ? 'celebrate' : 'idle'), rev: actionRev, action: S.rooms[0] !== -1 ? 'dispatch-0' : null },
    ];
    if (S.cpus >= 2) {
      castActors.push({ id: 'doc1', role: 'npc', x: L.staff.doc1.x, y: L.staff.doc1.y, state: S.rooms[1] !== -1 ? 'work' : (won ? 'celebrate' : 'idle'), rev: actionRev, action: S.rooms[1] !== -1 ? 'dispatch-1' : null });
    }
    for (const { a, p } of visiblePatients) {
      castActors.push({
        id: `p-${p.id}`, role: 'npc', x: a.x, y: a.y,
        state: a.walking ? 'walk' : (p.st === 'running' ? 'work' : 'idle'),
        rev: S.turn, action: null,
      });
    }

    const headPosMap = new Map();
    const projectedActors = castActors.map((c) => {
      const sp = proj(c.x, c.y - 46 * scaleChar);
      headPosMap.set(c.id, sp);
      return {
        id: c.id,
        role: c.role,
        x: sp.x,
        y: sp.y,
        height: 52 * scaleChar * cam.s,
        state: c.state,
        revision: c.rev,
        action: c.action,
      };
    });

    latestLife = {
      depth: {
        mode: 'orthographic',
        origin: proj(0, 0),
        across: proj(48, 0),
        away: proj(0, 48),
        raised: proj(0, -48),
      },
      actors: projectedActors,
    };

    updateDialogueBubble(S, now, headPosMap);
  }

  function frameLoop(now) {
    // Keep full-speed movement, but avoid repainting all tiles at 60 Hz while idle.
    if (now - lastActionTime < 1100 || now - prevNow >= 48) renderFrame(now);
    requestAnimationFrame(frameLoop);
  }

  window.__GA_LIFE__ = () => latestLife;

  // ---- Input & Controls -------------------------------------------------------------------------
  addEventListener('ga:run-state', () => {
    const state = document.documentElement.dataset.gaState;
    if (state === 'ended') $('e-retry').focus({ preventScroll: true });
    if (state === 'playing' && (document.activeElement === document.body || endEl.contains(document.activeElement))) focusNextAction();
  });

  // Give immediate press feedback at the desk. A release outside the
  // button cancels it without consuming a turn or issuing a ticket.
  document.body.addEventListener('pointerdown', event => {
    if (event.isPrimary && event.button === 0 && event.target.closest('[data-ga-action]')) {
      sign.classList.add('pressed');
    }
  });
  for (const type of ['pointerup', 'pointercancel', 'blur']) {
    window.addEventListener(type, () => sign.classList.remove('pressed'));
  }
  document.body.addEventListener('click', (e) => {
    const actBtn = e.target.closest('[data-ga-action]');
    if (actBtn) { K.api.step(actBtn.dataset.gaAction); return; }
    if (e.target.closest('[data-ga-restart]')) { K.api.reset(K.S.seed || 1); playCue('retry', $('hud-tick')); return; }
    if (e.target.closest('#e-next') && K.api.status() === 'won') {
      const next = new URL(location.href);
      next.searchParams.set('tier', Math.min(4, K.S.difficulty + 1));
      next.searchParams.set('seed', K.S.seed + 1);
      location.assign(next);
      return;
    }
    if (e.target.closest('#pcb-toggle')) { expandChart(pcbGridEl.hidden); return; }
    if (e.target.closest('#pcb-close')) {
      selectedPatientId = null;
      expandChart(false);
      renderPcbCard();
      if (e.detail === 0) focusNextAction();
    }
  });

  canvas.addEventListener('click', (e) => {
    if (document.documentElement.dataset.gaState !== 'playing') return;
    const w = toWorld(e.clientX, e.clientY);
    let best = null, bestD = L.phone ? 23 : 28;
    for (const a of actors.values()) {
      if (a.exiting) continue;
      // Include the visible PCB badge above a patient's head in the hit area.
      const top = a.y - (K.S.patients[a.id].pid ? 70 : 46) * (L.phone ? 0.82 : 1);
      const d = Math.hypot(w.x - a.x, w.y - Math.max(top, Math.min(a.y, w.y)));
      if (d < bestD) { bestD = d; best = a.id; }
    }
    selectedPatientId = best === selectedPatientId ? null : best;
    expandChart(false);
    renderPcbCard();
    renderFrame(playNow());
  });

  notes.addEventListener('beforetoggle', e => {
    if (e.newState === 'closed') $('notes-list').replaceChildren();
    if (e.newState === 'open') {
      showNotes($('notes-list'), K.S);
    }
  });
  notes.addEventListener('toggle', () => {
    if (notes.matches(':popover-open')) notes.scrollTop = 0;
  });

  $('snd').addEventListener('click', (e) => {
    sfxOn = !sfxOn;
    tapAudio.muted = !sfxOn;
    if (!sfxOn) tapAudio.pause();
    if (master) master.gain.value = sfxOn ? 1 : 0;
    e.currentTarget.setAttribute('aria-pressed', String(sfxOn));
  });

  $('lang').addEventListener('click', () => {
    const order = I.supported;
    I.setLang(order[(order.indexOf(I.lang) + 1) % order.length]);
  });

  addEventListener('keydown', (e) => {
    if (document.documentElement.dataset.gaState !== 'playing' || notes.matches(':popover-open')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === ' ' && e.target.closest('button')) return;
    const legal = K.api.legalActions();
    const keyMap = {
      '1': legal.some((a) => a.id === 'admit-susp') ? 'admit-susp' : 'admit',
      '2': 'dispatch-0', '3': 'dispatch-1',
      'p': 'preempt', 's': 'suspend-blocked', 'a': 'activate-ready',
      'w': 'tick', ' ': 'tick',
    };
    const actId = keyMap[e.key.toLowerCase()];
    if (actId && legal.some((a) => a.id === actId)) {
      e.preventDefault();
      K.api.step(actId);
    }
  });

  K.on((ev, act) => {
    if (ev === 'reset' || ev === 'restore') {
      if (notes.matches(':popover-open')) notes.hidePopover();
      actors.clear();
      effects = [];
      selectedPatientId = null;
      lastFeedbackKey = '';
      lastActionId = null;
      lastTrTime = -1e9;
      lastBubbleId = '';
      episodeStartMs = playNow();
      syncActors(true);
      renderUI();
      renderFrame(playNow());
    } else if (ev === 'step') {
      onStep(act);
    }
  });

  I.onChange(() => {
    prepareResult();
    lastBubbleId = '';
    renderUI();
    renderFrame(playNow());
  });

  addEventListener('resize', resize);
  K.api.reset(Number(params.get('seed')) || 1);
  window.__GA__ = K.api;
  // The generated kernel supplies Chinese and English defaults. Bind the
  // clinic's translations after it updates the controls on a locale change.
  function localizeControls() {
    const resume = document.querySelector('[data-ga-ui="resume"]');
    const menu = resume.closest('[role="dialog"]');
    document.querySelector('[data-ga-start-instruction]').textContent = t('ui.first');
    document.querySelector('[data-ga-ui="start"]').textContent = t('ui.start');
    $('pause').textContent = t('ui.pause');
    menu.querySelector('h2').textContent = t('ui.paused');
    menu.setAttribute('aria-label', t('ui.paused'));
    resume.textContent = t('ui.resume');
    for (const button of document.querySelectorAll('[data-ga-ui="reset"]')) {
      button.textContent = t(menu.contains(button) ? 'ui.reset' : 'ui.endReset');
    }
  }
  localizeControls();
  I.onChange(() => queueMicrotask(localizeControls));

  // History is rebuilt on each result, including changes from other tabs.
  const historyList = document.querySelector('[data-ga-history]');
  if (historyList) {
    const localizeHistory = () => {
      // The kernel has already rendered the English and Chinese rows.
      if (I.lang !== 'pl') return;
      document.querySelector('[data-ga-history-label]').textContent = t('history.title');
      const date = new Intl.DateTimeFormat(I.lang, { dateStyle: 'short', timeStyle: 'short' });
      for (const row of historyList.children) {
        row.querySelector('.rh-outcome').textContent = t('history.' + row.dataset.outcome);
        const time = row.querySelector('time');
        time.textContent = date.format(new Date(time.dateTime));
      }
    };
    new MutationObserver(localizeHistory).observe(historyList, { childList: true });
    localizeHistory();
  }

  // Keep the first-visit explanation in the existing start dialog. It never
  // takes a scheduling turn or interrupts a retry.
  const start = document.querySelector('[data-ga-ui="start"]');
  if (start) {
    const note = document.createElement('div');
    note.id = 'clinic-intro';
    for (const key of ['intro.age', 'intro.tick', 'intro.priority', 'intro.select']) {
      const line = document.createElement('p');
      line.dataset.i18n = key;
      line.textContent = t(key);
      note.append(line);
    }
    const tierLine = document.createElement('strong');
    tierLine.textContent = t('intro.tier', { n: difficulty });
    note.prepend(tierLine);
    I.onChange(() => { tierLine.textContent = t('intro.tier', { n: difficulty }); });
    start.addEventListener('click', () => playCue('start', $('hud-tick')));
    start.before(note);
    start.setAttribute('aria-describedby', note.id);
    start.addEventListener('click', () => {
      note.remove();
      start.removeAttribute('aria-describedby');
    }, { once: true });
  }
  resize();
  requestAnimationFrame(frameLoop);
})();
