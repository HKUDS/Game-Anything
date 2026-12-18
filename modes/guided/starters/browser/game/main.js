// View: a world drawn from state every frame, a camera that fills any screen, hotspots that follow
// world objects, speech bubbles anchored to characters, and a ceremony layer for big moments.
// These mechanics are scaffolding. Stage the selected pack artwork in drawWorld/drawPlot/drawKeeper.
(async function () {
  const t = await window.GAI18n;
  const K = window.GAKernel(window.GAME_RULES);
  const params = new URLSearchParams(location.search);
  const FAST = params.has('fast');
  const canvas = document.getElementById('stage');
  const g = canvas.getContext('2d');
  const css = getComputedStyle(document.documentElement);
  const role = (name) => css.getPropertyValue(`--ga-${name}`).trim();
  const hotspots = document.getElementById('hotspots');
  const bubbles = document.getElementById('bubbles');
  const hudActions = document.getElementById('hud-actions');
  const ceremony = document.getElementById('ceremony');
  const goal = document.getElementById('goal');
  const clock = document.getElementById('clock');
  const meter = document.getElementById('harvest');
  const total = document.getElementById('total');
  const warning = document.getElementById('warning');
  const result = document.getElementById('result');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let keeperFrame;
  let reaction = null;
  let revision = 0;

  // Keep all three plots in frame on narrow screens. The backdrop extends beyond the plots.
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

  // Objects the player can touch, from state. Each has a world position and radius.
  const objects = (S) => [...S.plots.map((p) => ({ ...p, r: 120 })), { ...S.keeper, r: 90 }];

  // Tweens keyed by id: the view eases toward state, the rules never wait for it.
  const shown = new Map();
  const ease = (key, target, k = 0.18) => {
    const v = shown.has(key) ? shown.get(key) : target;
    const n = FAST || reducedMotion.matches ? target : v + (target - v) * k;
    shown.set(key, n); return n;
  };

  function drawWorld(now) {
    g.fillStyle = role('sky'); g.fillRect(0, 0, cam.W, cam.H);           // backdrop beyond the frame
    g.save(); g.translate(cam.ox, cam.oy); g.scale(cam.s, cam.s);
    g.fillStyle = role('sky'); g.fillRect(-400, 0, WORLD.w + 800, 620);  // sky / back wall
    g.fillStyle = role('ground'); g.fillRect(-400, 620, WORLD.w + 800, cam.H / cam.s); // ground
    const S = K.S;
    for (const p of S.plots) drawPlot(p, now);
    drawKeeper(S.keeper, now);
    g.restore();
    drawClouds(now);
    drawEnding();
  }
  function drawClouds(now) {
    g.save();
    g.fillStyle = role('mid');
    g.globalAlpha = 0.24;
    for (let i = 0; i < 3; i++) {
      const drift = reducedMotion.matches ? 0 : Math.sin(now / 930 + 2 * i);
      const x = cam.W * (0.22 + 0.28 * i + 0.06 * drift);
      const y = cam.H * (0.24 + 0.035 * i);
      g.beginPath();
      g.ellipse(x, y, cam.W * 0.12, cam.H * 0.018, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
  // Endings are staged in the world, not as a text box: the player must tell a win from a loss
  // with every word hidden (the notext gate). Graybox: replace with the art bible's ending.
  function drawEnding() {
    const st = K.api.status();
    if (st === 'playing') return;
    if (st === 'won') {
      const grd = g.createRadialGradient(cam.W / 2, cam.H * 0.4, 10, cam.W / 2, cam.H * 0.4, cam.W * 0.7);
      grd.addColorStop(0, role('surface') + 'd9'); grd.addColorStop(1, role('surface') + '00');
      g.fillStyle = grd; g.fillRect(0, 0, cam.W, cam.H);
      g.fillStyle = role('on-accent');
      for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; g.fillRect(cam.W / 2 + Math.cos(a) * cam.H * 0.3 - 8, cam.H * 0.4 + Math.sin(a) * cam.H * 0.3 - 8, 16, 16); }
    } else {
      g.fillStyle = role('night') + '9e'; g.fillRect(0, 0, cam.W, cam.H);
      g.strokeStyle = role('ink'); g.lineWidth = Math.max(8, cam.H * 0.02);
      g.beginPath(); g.moveTo(cam.W * 0.35, cam.H * 0.25); g.lineTo(cam.W * 0.65, cam.H * 0.65);
      g.moveTo(cam.W * 0.65, cam.H * 0.25); g.lineTo(cam.W * 0.35, cam.H * 0.65); g.stroke();
    }
  }
  function drawPlot(p, now) {
    const h = ease(`${p.id}.h`, 30 + p.growth * 60);
    g.fillStyle = role('night'); g.beginPath(); g.ellipse(p.x, p.y + 60, 130, 34, 0, 0, Math.PI * 2); g.fill();
    const sway = reducedMotion.matches ? 0 : Math.sin(now / 500 + p.x) * 3;
    g.fillStyle = role('success'); g.fillRect(p.x - 14, p.y + 50 - h + sway, 28, h);
    if (reaction?.at === p.id) {
      const age = reducedMotion.matches ? 0 : (now - reaction.start) / 600;
      if (age < 1) {
        g.strokeStyle = role('surface'); g.lineWidth = 5;
        g.beginPath(); g.ellipse(p.x, p.y + 55, 110 + 30 * age, 26 + 18 * age, 0, 0, Math.PI * 2); g.stroke();
      }
    }
  }
  function drawKeeper(c, now) {
    const active = reaction && (reducedMotion.matches || now - reaction.start < 650);
    const bob = reducedMotion.matches ? 0 : Math.sin(now / 130) * 5;
    const faceY = c.y - 110 + bob;
    g.fillStyle = role('night'); g.beginPath(); g.ellipse(c.x, c.y + 70, 60, 16, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = active ? role('ink') : role('accent');
    g.fillRect(c.x - 40, faceY + 30, 80, c.y + 70 - (faceY + 30));
    g.beginPath(); g.arc(c.x, faceY, 40, 0, Math.PI * 2); g.fill();
    const bounds = (x, y, w, h) => ({ ...toScreen(x, y), width: w * cam.s, height: h * cam.s });
    const root = toScreen(c.x, c.y + 70);
    const body = bounds(c.x - 40, faceY - 40, 80, c.y + 110 - faceY);
    keeperFrame = {
      actor: { id: c.id, kind: 'actor', layer: canvas, bounds: body, height: body.height,
        face: bounds(c.x - 40, faceY - 40, 80, 80), root, contact: { point: root, surface: root } },
      life: { id: c.id, role: 'player', x: body.x + body.width / 2, y: body.y, height: body.height,
        state: active ? reaction.pose : 'idle', action: active ? reaction.id : undefined, revision },
    };
  }

  // Hotspots: one transparent button per legal action that names a world object, placed on it.
  function layout() {
    const S = K.S;
    const byId = new Map(objects(S).map((o) => [o.id, o]));
    hotspots.innerHTML = ''; hudActions.innerHTML = '';
    for (const a of K.api.legalActions()) {
      const b = document.createElement('button');
      b.setAttribute('data-ga-action', a.id);
      const o = a.at && byId.get(a.at);
      if (o) {
        const c = toScreen(o.x, o.y), r = Math.max(22, o.r * cam.s);
        b.className = 'hotspot';
        b.dataset.gaWorldObject = o.id;
        Object.assign(b.style, { left: `${c.x - r}px`, top: `${c.y - r}px`, width: `${2 * r}px`, height: `${2 * r}px` });
        const tag = document.createElement('span');
        tag.className = 'tag ga-tooltip';
        tag.textContent = t('action.tend');
        if (!S.turn && a.id === 'tend-plot-0') tag.dataset.gaPrompt = a.id;
        b.append(tag);
        const preview = document.createElement('span');
        preview.dataset.gaPreview = '';
        if (o.growth === 2) {
          const delta = document.createElement('span');
          delta.dataset.gaDelta = 'score';
          delta.dataset.gaValue = '1';
          delta.textContent = t('hud.harvestGain');
          preview.append(delta);
        } else preview.textContent = t('hud.growthGain');
        const limit = document.createElement('span');
        limit.dataset.gaLimit = `${S.waterLeft}/${K.def.delivery(S)}`;
        limit.textContent = limit.dataset.gaLimit;
        b.append(preview, limit);
        hotspots.appendChild(b);
      } else {
        b.textContent = t('action.wait'); b.className = 'ga-button'; hudActions.appendChild(b);
      }
    }
    const k = toScreen(S.keeper.x, S.keeper.y - 200);
    const bubble = document.createElement('div');
    bubble.className = 'bubble';
    bubble.textContent = t(S.keeper.line);
    if (S.lastAction) bubble.dataset.gaConfirmed = S.lastAction;
    bubble.style.top = `${k.y}px`;
    bubbles.replaceChildren(bubble);
    const inset = bubble.offsetWidth / 2 + 6;
    bubble.style.left = `${Math.max(inset, Math.min(k.x, cam.W - inset))}px`;
    const status = K.api.status();
    const checkpoint = K.def.quota(S);
    const due = S.missedQuota ? S.day - 1 : checkpoint.day;
    const target = S.missedQuota ? S.missedQuota : checkpoint.target;
    const danger = S.day === due && S.score < target;
    goal.textContent = t(S.turn ? 'goal.next' : 'goal.start', S);
    goal.hidden = status !== 'playing';
    bubble.hidden = status !== 'playing';
    clock.textContent = t('hud.season', { day: Math.min(S.day, due), days: due });
    meter.dataset.gaMax = S.target;
    meter.dataset.gaDue = due + 1;
    meter.dataset.gaTarget = target;
    meter.dataset.gaLevel = danger ? 'danger' : 'ok';
    total.textContent = `${S.score}/${target || S.target}`;
    warning.hidden = !danger;
    result.hidden = status === 'playing';
    result.textContent = status === 'playing' ? '' : t(`ending.${status}`);
    if (status === 'lost') result.dataset.gaCause = 'score';
    else delete result.dataset.gaCause;
    if (status !== 'playing') {
      const retry = document.createElement('button');
      retry.className = 'ga-button';
      retry.setAttribute('data-ga-restart', '');
      retry.setAttribute('data-ga-ui', 'restart');
      retry.textContent = t('action.retry');
      hudActions.replaceChildren(retry);
    }
  }
  // Acknowledge a press at once, before the click lands: the pressed hotspot or button shows it.
  document.body.addEventListener('pointerdown', (e) => e.target.closest('[data-ga-action]')?.setAttribute('aria-pressed', 'true'));
  document.body.addEventListener('click', (e) => {
    const id = e.target.closest('[data-ga-action]')?.getAttribute('data-ga-action');
    if (e.target.closest('[data-ga-restart]')) K.api.reset(Number(params.get('seed')) || 1);
    else if (id) K.api.step(id);
  });

  // Ceremonies: big moments get a staged beat (stamp, zoom, dice roll) in the world, not a pop-up.
  K.on((ev, action) => {
    if (ev !== 'step') reaction = null;
    else {
      revision += 1;
      const status = K.api.status();
      const pose = status === 'won' ? 'celebrate' : status === 'lost' ? 'fail' : action.at ? 'work' : 'react';
      reaction = { id: action.id, at: action.at, pose, start: window.GAPlayTime() };
    }
    layout();
    if (ev !== 'step' || FAST) return;
    for (const e of K.S.events || []) {
      if (e.kind === 'harvest') {
        ceremony.textContent = t('keeper.harvest');
        ceremony.classList.remove('go'); void ceremony.offsetWidth; ceremony.classList.add('go');
      }
    }
  });

  function frame(now) { drawWorld(now); requestAnimationFrame(frame); }
  addEventListener('resize', () => { resize(); layout(); });
  resize();
  K.api.reset(Number(params.get('seed')) || 1);
  window.__GA__ = K.api;
  window.__GA_ART_STAGE__ = () => ({ scene: 'garden', subjects: keeperFrame ? [keeperFrame.actor] : [] });
  window.__GA_LIFE__ = () => ({ actors: keeperFrame ? [keeperFrame.life] : [] });
  layout();
  requestAnimationFrame(frame);
})();
