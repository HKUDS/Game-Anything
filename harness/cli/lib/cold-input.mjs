import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { gamePlatforms, orient, platformViewport, tabletViewports, VIEWPORTS } from './presentation.mjs';
import { BROWSER_READY_MS, openGame, RESULT_PRESENTATION_MS } from '../../core/runtime.mjs';
import { setTimeout as wait } from 'node:timers/promises';

export function inputProfiles(pkg) {
  const { manifest } = pkg;
  const platforms = gamePlatforms(manifest);
  const { phone, landscape } = pkg.languages?.viewports ?? {};
  const desktop = platforms.includes('desktop') ? { desktop: pkg.viewport } : {};
  if (!manifest.platforms && !phone && !landscape) return desktop; // Undeclared legacy input keeps its desktop coverage.
  return {
    ...desktop,
    ...(platforms.includes('phone') && {
      phone: phone ? orient(phone, manifest.orientation) : platformViewport(manifest, 'phone'),
      ...(landscape && manifest.orientation !== 'portrait' && manifest.orientation !== 'landscape' && {
        'phone-landscape': landscape === true ? orient(phone ?? VIEWPORTS.phone, 'landscape') : landscape,
      }),
    }),
    ...tabletViewports(manifest),
  };
}

const runControl = (page, name, direct = false) => page.locator(direct
  ? `[data-ga-ui="${name}"]:visible, button#${name}:visible`
  : `[data-ga-ui="${name}"]:visible`).first();
export const actionTarget = (page, id) => page.locator(`[data-ga-action=${JSON.stringify(id)}]:visible`).first();
export const activate = (target, touch, timeout = BROWSER_READY_MS) =>
  touch ? target.tap({ timeout }) : target.click({ timeout });

// Use real touch input without waiting for consecutive animation frames on
// clock-controlled pages or software-rendered native menus.
export async function tapVisibleTarget(page, locator) {
  const point = await locator.evaluate(element => {
    const box = element.getBoundingClientRect();
    const x = box.left + box.width / 2, y = box.top + box.height / 2;
    const hit = document.elementFromPoint(x, y);
    if (element.matches(':disabled') || element.closest('[inert], [aria-disabled="true"]') ||
        !hit || !element.contains(hit)) throw new Error('planned touch target is unavailable');
    return { x, y };
  }, undefined, { timeout: BROWSER_READY_MS });
  await page.touchscreen.tap(point.x, point.y);
  return point;
}

export function observeInput() {
  const api = window.__GA__;
  const feedback = [...document.querySelectorAll(
    '[data-ga-feedback], [data-ga-confirmed], [data-ga-prompt], [data-ga-goal], [data-ga-cause], [role="status"], [role="alert"], [aria-live]')]
    .filter((el) => el.getClientRects().length && getComputedStyle(el).visibility === 'visible')
    .map((el) => (el.getAttribute('aria-label') || el.innerText || '').trim()).filter(Boolean);
  return { state: api.state(), status: api.status?.() ?? null, flow: document.documentElement.dataset.gaState ?? null, feedback };
}

export async function inputFrame(ctx, page, profile, stage, evidence) {
  if (!ctx.shotsDir) return;
  const file = path.join(ctx.shotsDir, `input-${profile}-${stage}.png`);
  mkdirSync(ctx.shotsDir, { recursive: true });
  await page.screenshot({ path: file, scale: 'css', timeout: BROWSER_READY_MS });
  (evidence.frames ??= {})[stage] = file;
}

const flowIs = (page, expected) => page.waitForFunction((expected) =>
  document.documentElement.dataset.gaState === expected,
expected, { polling: 50, timeout: BROWSER_READY_MS }).then((handle) => handle.dispose());

export async function startInput(page, touch, cold) {
  const start = runControl(page, 'start');
  if (cold.opening.flow !== 'ready' && !await start.count()) {
    cold.mode = 'direct';
    if (cold.opening.flow && cold.opening.flow !== 'playing') {
      throw new Error(`fresh entry opened in ${cold.opening.flow}`);
    }
    return;
  }
  cold.mode = 'start';
  if (!await start.count()) throw new Error('ready screen has no visible Start control');
  await activate(start, touch);
  if (cold.opening.flow) await flowIs(page, 'playing');
  cold.started = await page.evaluate(observeInput);
  if (cold.started.status !== null && cold.started.status !== 'playing') throw new Error('Start did not begin play');
}

export async function hasPauseControls(page) {
  if (await page.locator('[data-ga-ui="pause"], [data-ga-ui="resume"]').count()) return true;
  // Direct shells can expose a Pause button and a separate Resume button without the framework.
  return await page.locator('button#pause').count() > 0 && await page.locator('button#resume').count() > 0;
}

export async function pauseTouch(page, evidence) {
  const before = await page.evaluate(observeInput);
  const direct = before.flow === null;
  const resume = runControl(page, 'resume', direct);
  const { id } = await page.evaluate(() => {
    const legal = window.__GA__.legalActions();
    const targets = [...document.querySelectorAll('[data-ga-action]')].filter((el) =>
      el.getClientRects().length && !el.matches(':disabled') && !el.closest('[inert]'));
    const choices = legal.filter((action) => targets.some((el) => el.dataset.gaAction === action.id));
    return choices.find((action) => !action.idle) ?? choices[0] ?? {};
  });
  if (!id) throw new Error('no playable touch target at the pause position');
  const target = actionTarget(page, id);
  // Arm a reachable world hit before the pause panel covers, removes, or disables it.
  await target.tap({ trial: true, timeout: BROWSER_READY_MS });
  const box = await target.boundingBox();
  if (!box) throw new Error(`world action "${id}" moved before pause`);
  const { width, height } = page.viewportSize();
  const points = [0.5, 0.25, 0.75].flatMap((dx) => [0.5, 0.25, 0.75].map((dy) =>
    ({ x: box.x + box.width * dx, y: box.y + box.height * dy })))
    .filter(({ x, y }) => x >= 0 && y >= 0 && x < width && y < height);
  const pause = evidence.pause = { before, action: id, method: 'touch' };
  await activate(runControl(page, 'pause', direct), true);
  if (before.flow) await flowIs(page, 'paused');
  else await resume.waitFor({ state: 'visible', timeout: BROWSER_READY_MS });
  pause.paused = await page.evaluate(observeInput);
  const hit = await page.evaluate((points) => {
    for (const point of points) {
      const target = document.elementFromPoint(point.x, point.y);
      if (target && !target.closest('[data-ga-ui], button#pause, button#resume, button#reset')) {
        return { ...point, target: target.closest('[data-ga-action]')?.dataset.gaAction ?? target.tagName };
      }
    }
    return null;
  }, points);
  if (!hit) throw new Error(`cannot attempt touch on the paused world position for "${id}"`);
  pause.attempt = hit;
  await page.touchscreen.tap(hit.x, hit.y);
  pause.afterAttempt = await page.evaluate(observeInput);
  await wait(2000);
  pause.held = await page.evaluate(observeInput);
  const frozen = ({ state, status, flow }) => JSON.stringify([state, status, flow]);
  if (![pause.afterAttempt, pause.held].every((step) => frozen(step) === frozen(pause.paused))) {
    throw new Error(`state advanced while paused after touching the position for "${id}"`);
  }
  await activate(resume, true);
  if (before.flow) await flowIs(page, 'playing');
  else await resume.waitFor({ state: 'hidden', timeout: BROWSER_READY_MS });
  pause.resumed = await page.evaluate(observeInput);
  if (pause.resumed.status !== 'playing') throw new Error('Resume did not return to play');
}

// Plan off the player's page. The planned actions are then sent as touches on the live entry.
function planEnding({ snapshot, seed, maxSteps, firstAction, compareStates }) {
  const game = window.__GA__;
  const terminal = () => ['won', 'lost', 'draw'].includes(game.status());
  const stateKey = () => JSON.stringify(game.state());
  const complete = (choose) => {
    const trace = [];
    const states = [];
    while (!terminal() && trace.length < maxSteps) {
      const acts = game.legalActions();
      const action = choose(acts, trace.length);
      if (!action) return null;
      const before = stateKey();
      if (game.step(action) === false) return null;
      const after = stateKey();
      if (before === after) return null;
      trace.push(action.id);
      if (compareStates) states.push(after);
    }
    return terminal() ? { status: game.status(), trace, states } : null;
  };
  const restore = () => {
    if (snapshot !== null) return game.restore(snapshot);
    game.reset(seed);
    if (firstAction) game.step(game.legalActions().find((action) => action.id === firstAction));
  };
  restore();
  const campaign = game.structureWitness?.()?.routes?.find((route) =>
    route.seed === seed && route.actions?.[0] === firstAction);
  const choices = [
    ...(campaign ? [(acts, index) => acts.find((a) => a.id === campaign.actions[index + 1])] : []),
    (acts) => acts.find((action) => action.idle && !action.input),
    (acts) => acts.find((action) => !action.idle) ?? acts[0],
    (acts, step) => acts[(Math.imul(step + 1, 7919) >>> 0) % acts.length],
  ];
  for (const choose of choices) {
    restore();
    const ending = complete(choose);
    if (ending) return ending;
  }
  return null;
}

const retrySelector = '[data-ga-ui="restart"], [data-ga-ui="retry"]';

export async function finishTouch(ctx, page, cold, options, required) {
  const route = { method: 'touch', actions: [] };
  const clocked = Boolean(options.configurePage);
  if (clocked) {
    const now = await page.evaluate(() => Date.now());
    await page.clock.pauseAt(new Date(now + 1000));
  }
  let view = await page.evaluate(observeInput);
  if (view.status === 'playing') {
    const snapshot = await page.evaluate(() => window.__GA__.snapshot?.() ?? null);
    const planner = await openGame(ctx.browser, ctx.pkg, ctx.base, {
      ...options, fast: true, start: false, injectAgent: false, configurePage: undefined,
    });
    let ending;
    try {
      if (!planner.apiReady) {
        if (required) return planner.readinessError ?? 'ending planner could not load the game';
        cold.result = { unverified: planner.readinessError ?? 'ending planner could not load the game' };
        return null;
      }
      ending = await planner.page.evaluate(planEnding, {
        snapshot, seed: options.seed, maxSteps: ctx.pkg.playtest.maxSteps - 1, firstAction: cold.move?.action,
        compareStates: clocked,
      });
      // A direct shell may create its first Retry marker only when the rules report an ending.
      if (!required && (!ending || !await planner.page.locator(retrySelector).count())) {
        cold.result = { unverified: 'no retry control observed in the planned ending' };
        return null;
      }
    } finally { await planner.context.close(); }
    if (!ending) return 'no terminal action trace found from the verified position within the playtest budget';
    cold.result = route;
    route.expected = ending.status;
    for (const [index, id] of ending.trace.entries()) {
      const before = JSON.stringify(view.state);
      route.actions.push(id);
      if (clocked) {
        await tapVisibleTarget(page, actionTarget(page, id));
        await page.clock.runFor(48);
      } else await activate(actionTarget(page, id), true);
      const handle = await page.waitForFunction((before) => JSON.stringify(window.__GA__.state()) !== before,
        before, { polling: 50, timeout: BROWSER_READY_MS });
      await handle.dispose();
      view = await page.evaluate(observeInput);
      if (clocked && JSON.stringify(view.state) !== ending.states[index]) {
        throw new Error(`touch route diverged from the planned state after "${id}" at move ${index + 1}`);
      }
      if (view.status !== 'playing') break;
    }
    if (view.status !== ending.status || route.actions.length !== ending.trace.length) {
      throw new Error(`touch route ended ${view.status} after ${route.actions.length}/${ending.trace.length} actions; expected ${ending.status}`);
    }
  }
  if (clocked) await page.clock.resume();
  cold.result = route;
  if (!['won', 'lost', 'draw'].includes(view.status)) throw new Error('touch route did not reach a game result');
  const retry = page.locator('[data-ga-ui="restart"]:visible, [data-ga-ui="retry"]:visible').first();
  const reset = runControl(page, 'reset');
  const visibleResult = page.locator('[data-ga-ui="restart"]:visible, [data-ga-ui="retry"]:visible, [data-ga-ui="reset"]:visible').first();
  await visibleResult.waitFor({ state: 'visible', timeout: RESULT_PRESENTATION_MS });
  route.beforeRetry = await page.evaluate(observeInput);
  await inputFrame(ctx, page, cold.profile, 'result', cold);
  const hasRetry = await retry.count();
  if (!hasRetry && !view.flow) throw new Error('direct-play result has no visible Retry control');
  route.control = hasRetry ? 'retry' : 'reset';
  await activate(hasRetry ? retry : reset, true);
  const playing = await page.waitForFunction(() => window.__GA__.status() === 'playing',
    null, { polling: 50, timeout: BROWSER_READY_MS }).catch((error) => {
    if (error.name !== 'TimeoutError') throw error;
    throw new Error('Retry did not begin a new round');
  });
  await playing.dispose();
  route.afterRetry = await page.evaluate(observeInput);
  if (route.afterRetry.flow === 'ready') {
    await startInput(page, true, { opening: route.afterRetry });
    route.restarted = await page.evaluate(observeInput);
  }
  if ((route.restarted ?? route.afterRetry).flow && (route.restarted ?? route.afterRetry).flow !== 'playing') {
    throw new Error('Retry did not expose the playing view');
  }
  await inputFrame(ctx, page, cold.profile, 'retry', cold);
  return null;
}
