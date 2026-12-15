import { openGame, openPackageFile } from '../../core/runtime.mjs';
import { idleMotionEvidence } from './anim.mjs';
import { gamePlatforms, platformViewport } from './presentation.mjs';

const MAX_ACTIONS = 12;
const RESPONSE_MS = 300;
const OPENING_MS = 3600;
const STEP_MS = 430;
const LOAD_MS = 8000;

function sampleIndices(trace) {
  const picks = new Set(trace.slice(0, 4).map((_, i) => i));
  const actions = new Set(trace.slice(0, 4));
  for (let i = 4; i < trace.length; i++) {
    if (picks.size >= MAX_ACTIONS - 3) break;
    if (!actions.has(trace[i])) {
      picks.add(i);
      actions.add(trace[i]);
    }
  }
  for (const fraction of [.4, .7, 1]) picks.add(Math.floor((trace.length - 1) * fraction));
  for (let i = 0; picks.size < MAX_ACTIONS && i < trace.length; i++) picks.add(i);
  return [...picks].sort((a, b) => a - b);
}

// Runs in the browser. Read the latest actual paint on successive animation frames.
async function watch({ trace, picks, responseMs, openingMs, stepMs, seed, dialogueSampleStartMs }) {
  const G = window.__GA__;
  const poses = new Set(['idle', 'walk', 'work', 'react', 'celebrate', 'fail']);
  const cast = new Map();
  const speech = new Map();
  const depthModes = new Set();
  let largestCast = 0;

  function contains(rect, { x, y }) {
    return x >= rect.left && y >= rect.top && x <= rect.right && y <= rect.bottom;
  }

  function hasDepth(depth) {
    const { mode, origin: o, across: x, away: y, raised: z } = depth ?? {};
    if (!['isometric', 'layered', 'orthographic', 'perspective'].includes(mode)) return false;
    if (![o, x, y, z].every((p) => Number.isFinite(p?.x) && Number.isFinite(p?.y))) return false;
    const area = Math.abs((x.x - o.x) * (y.y - o.y) - (x.y - o.y) * (y.x - o.x));
    return area >= 12 && o.y - z.y >= 3;
  }

  function shown(element) {
    if (!element) return false;
    const r = element.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && element.checkVisibility({
      checkOpacity: true, checkVisibilityCSS: true,
    });
  }

  function frame() {
    const world = [...document.querySelectorAll('[data-ga-world]')].find(shown);
    const sample = window.__GA_LIFE__();
    if (!world || !sample) return [];
    const worldRect = world.getBoundingClientRect();
    const visible = new Map();
    for (const a of sample.actors ?? []) {
      if (typeof a.id !== 'string' || !a.id || !['player', 'npc'].includes(a.role) || !poses.has(a.state)
        || !Number.isInteger(a.revision) || a.height < 8 || !Number.isFinite(a.height)) continue;
      const center = { x: a.x + worldRect.left, y: a.y + a.height / 2 + worldRect.top };
      if (!contains(worldRect, center) || center.x < 0 || center.y < 0
        || center.x >= innerWidth || center.y >= innerHeight) continue;
      visible.set(a.id, a);
      cast.set(a.id, a.role);
    }
    largestCast = Math.max(largestCast, visible.size);
    if (hasDepth(sample.depth)) depthModes.add(sample.depth.mode);

    for (const bubble of document.querySelectorAll('[data-ga-life-speech]')) {
      const { gaLifeSpeech: id, speaker, recipient, kind, exchange } = bubble.dataset;
      if (!id || speech.has(id) || !['bark', 'exchange'].includes(kind)
        || !shown(bubble) || !shown(bubble.querySelector('canvas, img'))) continue;
      const actor = visible.get(speaker);
      const line = bubble.querySelector('[data-ga-life-line]');
      if (!actor || !shown(line) || !line.textContent.trim()) continue;
      const box = bubble.getBoundingClientRect();
      const tail = Number.parseFloat(bubble.style.getPropertyValue('--tail')) || 0;
      if (Math.abs(actor.y + worldRect.top - box.bottom) > 24
        || Math.abs(actor.x + worldRect.left - (box.left + box.width / 2 + tail)) > 14) continue;
      speech.set(id, { speaker, recipient, kind, exchange });
    }
    return [...visible.values()];
  }

  const observe = async (ms, each) => {
    const start = performance.now();
    let elapsed;
    do {
      await new Promise((resolve) => requestAnimationFrame(() => resolve()));
      elapsed = performance.now() - start;
      each?.(frame(), elapsed);
      if (!each) frame();
    } while (elapsed < ms);
  };

  G.reset(seed);
  await observe(openingMs);
  const actions = [];
  let at = 0;
  for (const index of picks) {
    const gap = at < index;
    while (at < index) {
      if (G.step(trace[at++]) === false) throw new Error('informed trace did not replay');
    }
    if (gap) await observe(100);
    const id = trace[at++];
    const before = frame();
    if (G.step(id) === false) throw new Error(`sampled action "${id}" was rejected`);
    const revisions = new Map(before.map((a) => [a.id, a.revision]));
    const states = new Map(before.map((a) => [a.id, a.state]));
    const changed = new Set();
    const reactions = new Map();
    await observe(stepMs, (actors, elapsed) => {
      for (const a of actors) {
        if (a.action !== id || a.revision <= (revisions.get(a.id) ?? -1) || a.state === 'idle') continue;
        if (states.has(a.id) && states.get(a.id) !== a.state) changed.add(a.id);
        if (!reactions.has(a.id)) reactions.set(a.id, Math.round(elapsed));
      }
    });
    actions.push({ index, id, stateChanges: [...changed],
      reactions: [...reactions].map(([actor, ms]) => ({ actor, ms, prompt: ms <= responseMs })) });
  }

  if (dialogueSampleStartMs !== undefined) {
    G.reset(seed);
    await new Promise((resolve) => setTimeout(resolve, dialogueSampleStartMs));
    await observe(openingMs);
  }
  const lines = [...speech.values()];
  const npcInteractions = new Set();
  const playerInteractions = new Set();
  for (const line of lines) {
    if (line.kind !== 'exchange' || !line.exchange || line.speaker === line.recipient) continue;
    const roles = [cast.get(line.speaker), cast.get(line.recipient)];
    if (!roles.every(Boolean)) continue;
    const answered = lines.some((reply) => reply.exchange === line.exchange && reply.kind === 'exchange'
      && reply.speaker === line.recipient && reply.recipient === line.speaker);
    if (answered) (roles.every((role) => role === 'npc') ? npcInteractions : playerInteractions).add(line.exchange);
  }
  return { cast: [...cast].map(([id, role]) => ({ id, role })), largestCast, lines, actions,
    depthModes: [...depthModes], npcInteractions: npcInteractions.size, playerInteractions: playerInteractions.size };
}

// Runs in the stock entry. The plan supplies moves; the game API supplies all evidence.
async function replayDecisions({ plan, strings, maxSteps }) {
  const G = window.__GA__;
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const json = JSON.stringify;
  const equal = (a, b) => json(a) === json(b);
  const id = (value) => typeof value === 'string' && value.trim().length > 0;
  const moveList = (moves) => Array.isArray(moves) && moves.length <= maxSteps && moves.every(id);
  const legal = () => G.legalActions().map(({ id }) => id).sort();
  const state = () => {
    const { turn, lifeDecisions } = G.state();
    assert(Number.isSafeInteger(turn) && turn >= 0 && Array.isArray(lifeDecisions?.events),
      'shared state needs turn and lifeDecisions.events');
    const { events, intent, outcomeKey } = lifeDecisions;
    return { turn, events, intent, outcomeKey };
  };
  const paint = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const text = (value) => value.replace(/\s+/gu, ' ').trim();
  const cue = (kind) => [...document.querySelectorAll(`[data-ga-decision-${kind}]`)].filter((node) => {
    const box = node.getBoundingClientRect();
    return box.width > 0 && box.height > 0 && box.left < innerWidth && box.right > 0 &&
      box.top < innerHeight && box.bottom > 0 && node.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  }).map((node) => ({ key: node.getAttribute(`data-ga-decision-${kind}`),
    actor: node.getAttribute('data-ga-actor'), text: text(node.innerText) }));
  const shows = (cues, key, actor) => id(key) && Object.hasOwn(strings, key) && id(strings[key]) &&
    cues.some((row) => row.key === key && (actor === undefined || row.actor === actor) && row.text === text(strings[key]));
  const publicFrame = async () => {
    await paint();
    const intent = state().intent ?? null;
    const cues = cue('intent');
    assert(intent === null ? cues.length === 0 : id(intent.actor) && cues.length === 1 && shows(cues, intent.key, intent.actor),
      'visible character intent must match the public actor and localized key in shared state');
    return { intent, cues, legal: legal(), phase: G.phase(), status: G.status() };
  };
  const step = async (move) => {
    const before = state();
    const options = legal();
    assert(options.includes(move) && G.step(move) !== false, `decision route cannot play "${move}" in ${G.phase()}`);
    const after = state();
    assert(after.turn > before.turn && equal(after.events.slice(0, before.events.length), before.events),
      `decision journal was rewritten or the shared turn did not advance after "${move}"`);
    const events = after.events.slice(before.events.length);
    for (const event of events) {
      const { type, actor, subject, at, due, action, key } = event ?? {};
      assert(id(actor) && id(subject) && at === after.turn, `invalid decision event after "${move}"`);
      if (type === 'promise') {
        assert(Number.isSafeInteger(due) && due > at, 'promise needs a future deadline');
      } else if (type === 'block') {
        const promise = after.events.slice(0, before.events.length).findLast((row) =>
          row.type === 'promise' && row.actor === actor && row.subject === subject);
        assert(promise && (at >= promise.due || (options.includes(action) && !legal().includes(action))),
          'block must reach the promise deadline or remove a previously legal action');
        assert(id(action) && Number.isSafeInteger(due) && due > at && G.status() === 'playing',
          'recoverable block needs a recorded action, ongoing play and a future re-choice turn');
        await paint();
        assert(shows(cue('block'), key), 'blocked promise needs a visible localized reason');
      } else {
        const block = before.events.findLast((row) => row.type === 'block' && row.actor === actor && row.subject === subject);
        assert(type === 'rechoice' && block?.due === at && action === move && action !== block.action &&
          !before.events.some((row) => row.type === 'rechoice' && row.actor === actor && row.subject === subject && row.at >= block.at),
        `re-choice must be accepted on the turn declared by its block, got "${move}" on turn ${at}`);
      }
    }
    return events;
  };
  const restore = (saved) => {
    G.restore(JSON.parse(saved));
    assert(json(G.snapshot()) === saved, 'decision snapshot did not restore exactly');
  };

  const { seed, setup = [], forks, privateFact } = plan;
  assert(Number.isSafeInteger(seed) && seed > 0 && seed <= 0xffffffff && moveList(setup) &&
    Array.isArray(forks) && forks.length === 2 && forks.every((fork) => fork &&
      moveList(fork.approach) && fork.approach.length && moveList(fork.resolve) && fork.resolve.length &&
      setup.length + fork.approach.length + fork.resolve.length <= maxSteps),
  'life.decisions needs a seed and two nonempty approach/resolve traces within the playtest horizon');
  assert(forks[0].approach[0] !== forks[1].approach[0], 'scene forks must start with different choices');
  assert(forks[0].resolve.at(-1) !== forks[1].resolve.at(-1), 'scene forks must declare different handoffs');
  G.reset(seed);
  for (const move of setup) await step(move);
  const opening = await publicFrame();
  const shared = json(G.snapshot());
  const initialEventCount = state().events.length;
  assert(opening.intent && id(opening.phase) && opening.status === 'playing' &&
    forks.every(({ approach }) => opening.legal.includes(approach[0])),
    'both scene forks need to be reachable from one playing state with visible intent');

  if (privateFact !== undefined) {
    const { path, alternate } = privateFact ?? {};
    assert(Array.isArray(path) && path.length && path.every((part) => id(part) &&
      !['__proto__', 'prototype', 'constructor'].includes(part)) &&
      !['lifeDecisions', 'turn', 'seed', '_rng'].includes(path[0]), 'privateFact needs a path to a private rule variable');
    const variant = JSON.parse(shared);
    let parent = variant;
    for (const part of path.slice(0, -1)) parent = parent && Object.hasOwn(parent, part) ? parent[part] : null;
    const field = path.at(-1);
    const original = parent && Object.hasOwn(parent, field) ? parent[field] : undefined;
    assert(['string', 'boolean', 'number'].includes(typeof original) && typeof original === typeof alternate && original !== alternate,
      'privateFact needs a different value of the same scalar type');
    parent[field] = alternate;
    const swapped = json(variant);
    for (const { approach: [first] } of forks) {
      restore(shared);
      const events = await step(first);
      const response = await publicFrame();
      restore(swapped);
      assert(equal(await publicFrame(), opening) && equal(await step(first), events) && equal(await publicFrame(), response),
        'private fact changed the public cue, legal choices or first decision before it was revealed');
    }
  }

  const results = [];
  for (const [index, { approach, resolve }] of forks.entries()) {
    restore(shared);
    const events = [];
    for (const move of approach) events.push(...await step(move));
    const handoff = resolve.at(-1);
    const other = forks[1 - index].resolve.at(-1);
    const checkpoint = await publicFrame();
    const promise = events.findLast((row) => row.type === 'promise' && row.actor === checkpoint.intent?.actor);
    assert(promise && id(checkpoint.phase) && checkpoint.legal.includes(handoff) && !checkpoint.legal.includes(other),
      `fork ${index + 1} needs a public promise and an exclusive legal handoff "${handoff}"`);
    const saved = json(G.snapshot());
    assert(G.step(other) === false && json(G.snapshot()) === saved, `wrong handoff "${other}" changed shared state`);
    let blockedSave;
    const finish = async (from, saveBlock = false) => {
      for (let i = from; i < resolve.length; i++) {
        const added = await step(resolve[i]);
        if (saveBlock && added.some(({ type }) => type === 'block')) {
          blockedSave = { after: i + 1, snapshot: json(G.snapshot()) };
        }
      }
      await paint();
      const { outcomeKey, events } = state();
      const status = G.status();
      assert(['won', 'lost', 'draw'].includes(status) && legal().length === 0 && shows(cue('outcome'), outcomeKey),
        `fork ${index + 1} needs a terminal state and a visible localized recap from shared rules`);
      return { status, outcomeKey, events: events.slice(initialEventCount) };
    };
    const ending = await finish(0, true);
    const final = json(G.snapshot());
    restore(saved);
    assert(equal(await finish(0), ending) && json(G.snapshot()) === final,
      `fork ${index + 1} changed outcome after save and replay`);
    if (blockedSave) {
      restore(blockedSave.snapshot);
      assert(equal(await finish(blockedSave.after), ending) && json(G.snapshot()) === final,
        `fork ${index + 1} changed outcome after restoring its blocked promise`);
    }
    results.push({ approach, resolve, handoff, scene: checkpoint.phase, legal: checkpoint.legal,
      intent: checkpoint.intent, promise, ...ending });
  }
  assert(results[0].scene === results[1].scene && results[0].promise.subject === results[1].promise.subject,
    'compare both legal handoffs in the same scene for the same promise subject');
  assert(results.some(({ events, promise, handoff }) => events.some(({ type, actor, subject, action, at }) =>
    type === 'rechoice' && actor === promise.actor && subject === promise.subject && action === handoff && at > promise.at)),
    'one fork must replay a blocked promise and a timed re-choice');
  const endings = results.map(({ outcomeKey }) => outcomeKey);
  assert(endings[0] !== endings[1] && text(strings[endings[0]]) !== text(strings[endings[1]]),
    'different choices need different outcome keys and visible recaps');
  return { seed, setup, opening, forks: results, privateFactChecked: privateFact !== undefined };
}

async function decisionEvidence(page, pkg, lang, plan) {
  try {
    if (!lang || !plan || typeof plan !== 'object' || Array.isArray(plan)) {
      throw new Error('life.decisions needs a replay plan and a default locale');
    }
    const parts = (pkg.languages.dir ?? 'game/i18n').split('/');
    const { handle } = await openPackageFile(pkg.root, [...parts, `${lang}.json`]);
    let strings;
    try { strings = JSON.parse(await handle.readFile('utf8')); }
    finally { await handle.close(); }
    const evidence = await page.evaluate(replayDecisions, { plan, strings, maxSteps: pkg.playtest.maxSteps });
    return { status: 'PASS', summary: 'Shared rules replayed both character forks and their distinct recaps', ...evidence };
  } catch (error) {
    return { status: 'FAIL', summary: error.message.split('\n')[0].replace(/^page\.evaluate: Error: /, '') };
  }
}

export async function lifeSuite({ pkg, browser, base }) {
  const plan = pkg.manifest.life?.decisions;
  const seed = pkg.manifest.shots?.seeds?.[0] ?? 1000;
  const platform = gamePlatforms(pkg.manifest)[0];
  const viewport = platformViewport(pkg.manifest, platform);
  const lang = pkg.languages.default;
  const game = await openGame(browser, pkg, base, { seed, viewport, lang, fast: false });
  const { page, context, agentReady, readinessError, errors } = game;
  try {
    if (!agentReady) return { status: 'NOT_RUN', summary: readinessError ?? 'browser agent unavailable', details: { errors } };
    const complete = async (activity) => {
      if (plan === undefined || plan === false) return activity;
      await page.bringToFront();
      const decisions = await decisionEvidence(page, pkg, lang, plan);
      return { status: decisions.status === 'PASS' ? activity.status : 'FAIL',
        summary: `${activity.summary}. Character decisions: ${decisions.summary}`,
        details: { ...activity.details, decisions } };
    };
    // Publishing the witness was the existing opt-in for cast-based scenes.
    const legacyCast = await page.evaluate(() => typeof window.__GA_LIFE__ === 'function');
    const castMode = pkg.manifest.life?.cast ?? (legacyCast ? 'ensemble' : 'scene');
    if (castMode === 'scene') {
      const decoder = await context.newPage();
      await page.bringToFront();
      const evidence = await idleMotionEvidence(page, decoder);
      return await complete({ status: evidence.pass ? 'PASS' : 'FAIL',
        summary: evidence.pass ? 'Scene motion is visible during at least half of the idle samples'
          : 'Scene is static during more than half of the idle samples',
        details: { seed, platform, lang, ...evidence, cast: { status: 'NOT_APPLICABLE',
          summary: pkg.manifest.life?.cast === 'scene' ? 'ga.json declares scene motion without character acting'
            : 'Scene motion is the default evidence for games without a declared cast witness' } } });
    }
    const requiredCast = castMode === 'ensemble' ? 2 : 1;
    const dialogue = pkg.manifest.life?.dialogue ?? (castMode === 'ensemble' ? 'npc-exchange' : 'none');
    const depth = pkg.manifest.life?.depth ?? (castMode === 'ensemble' ? 'spatial' : 'flat');
    try {
      await page.waitForFunction(() => typeof window.__GA_LIFE__ === 'function' && window.__GA_LIFE__(),
        null, { timeout: LOAD_MS, polling: 50 });
    } catch (error) {
      if (error.name !== 'TimeoutError') throw error;
      return await complete({ status: 'FAIL', summary: 'no painted cast or depth witness. Publish __GA_LIFE__ from the current painted frame.', details: { seed, errors } });
    }
    const episode = await page.evaluate(([options, s]) =>
      window.__GA_AGENTS__.episode('informed', s, { ...options, keepTrace: true }), [pkg.playtest, seed]);
    if (episode.error || !episode.trace.length) {
      return await complete({ status: 'FAIL', summary: episode.error ?? 'no legal play to sample', details: { seed, errors } });
    }
    const dialogueSampleStartMs = dialogue === 'none' ? undefined : pkg.manifest.life?.dialogueSampleStartMs;
    const sample = await page.evaluate(watch, { trace: episode.trace, picks: sampleIndices(episode.trace),
      responseMs: RESPONSE_MS, openingMs: OPENING_MS, stepMs: STEP_MS, seed, dialogueSampleStartMs });
    const missed = sample.actions.filter((a) => !a.reactions.some((r) => r.prompt));
    const stateChanges = sample.actions.reduce((count, a) => count + a.stateChanges.length, 0);
    const speakers = [...new Set(sample.lines.map((line) => line.speaker))];
    const barks = sample.lines.filter((line) => line.kind === 'bark').length;
    const problems = [];
    if (errors.length) problems.push(errors[0]);
    if (sample.largestCast < requiredCast) problems.push(castMode === 'ensemble'
      ? 'fewer than two visible characters share a frame' : 'no visible character in a sampled frame');
    if (!stateChanges) problems.push('no visible character state changes after sampled actions');
    if (missed.length) problems.push(`${missed.length}/${sample.actions.length} actions had no visible reaction within ${RESPONSE_MS} ms`);
    if (dialogue === 'npc-exchange' && (speakers.length < 2 || !barks)) problems.push('need visible dialogue from at least two speakers and a bark');
    if (dialogue === 'npc-exchange' && !sample.npcInteractions) problems.push('no reciprocal NPC exchange shown');
    if (dialogue === 'barks' && !barks) problems.push('no visible bark anchored to a character');
    if (depth === 'spatial' && !sample.depthModes.length) problems.push('no measurable world depth');
    const checks = {};
    if (dialogue === 'none') checks.dialogue = { status: 'NOT_APPLICABLE', summary: 'Cast configuration has no spoken or written lines' };
    if (depth === 'flat') checks.depth = { status: 'NOT_APPLICABLE', summary: 'Cast configuration uses a flat composition' };
    return await complete({ status: problems.length ? 'FAIL' : 'PASS',
      summary: problems.length ? problems.join('; ')
        : `${sample.cast.length} visible characters, ${sample.actions.length} responsive actions, ${sample.lines.length} lines from ${speakers.length} speakers, ${sample.npcInteractions} NPC exchanges, ${sample.depthModes.join(', ')} depth`,
      details: { seed, platform, lang, ...sample, checks, dialogueSampleStartMs, stateChanges, speakers, barks,
        responseMs: RESPONSE_MS, problems, errors } });
  } finally {
    await context.close();
  }
}
