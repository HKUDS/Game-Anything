// Scheduling probes never run with browser automation’s virtual clock.
import { setTimeout as delay } from 'node:timers/promises';
import { isDeepStrictEqual } from 'node:util';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { isCafe, startCafe, cafePoint, checkCafeHit, touchGesture } from './renovation-input.mjs';
import sharp from 'sharp';
import { BROWSER_READY_MS, RESULT_PRESENTATION_MS, gameReady, pressStart } from '../../core/runtime.mjs';

const SAMPLE_MS = [32, 64, 96, 160, 224, 304, 600, 1008];
const TIMING_MS = 900;
const BUDGET = { p95Ms: 22, maxGapMs: 100, minFrames: 24 };
const PIXEL_DELTA = 18;
const MIN_DENSITY = .5;
const TARGET_BUDGET_MS = SAMPLE_MS[2];

const result = (status, summary, details = {}) => ({ status, summary, details });

export function animPlanProblem(plan) {
  if (plan === undefined) return 'missing anim.cases plan (see ga-animation)';
  if (!Array.isArray(plan?.cases) || !plan.cases.length) return 'anim.cases must be a nonempty array';
  const ids = new Set();
  for (const row of plan.cases) {
    if (typeof row?.id !== 'string' || !row.id || ids.has(row.id) ||
      typeof row.action !== 'string' || !row.action || !Number.isSafeInteger(row.seed) ||
      !Array.isArray(row.prefix) || row.prefix.some((id) => typeof id !== 'string' || !id)) {
      return 'each case needs a unique id, an integer seed, a prefix array and an action id';
    }
    if (row.terminal !== undefined && !['won', 'lost'].includes(row.terminal)) return 'anim.cases terminal must be won or lost';
    if (row.target !== undefined) {
      const { selector, region } = row.target ?? {};
      if (typeof selector !== 'string' || !selector.trim() ||
        (region !== undefined && (!Array.isArray(region) || region.length !== 4 ||
          !region.every(Number.isFinite) || region[0] < 0 || region[1] < 0 ||
          region[2] <= 0 || region[3] <= 0 || region[0] + region[2] > 1 || region[1] + region[3] > 1))) {
        return `anim case "${row.id}" needs target.selector and an optional normalized [x, y, width, height] region`;
      }
      if (row.terminal ? row.nextAction !== undefined : typeof row.nextAction !== 'string' || !row.nextAction.trim()) {
        return `anim case "${row.id}" needs nextAction for a playing beat only`;
      }
    } else if (row.nextAction !== undefined) {
      return `anim case "${row.id}" needs a target for nextAction`;
    }
    ids.add(row.id);
  }
  return null;
}

async function openPage(context, url, virtual) {
  const page = await context.newPage();
  if (virtual) {
    const start = Date.UTC(2026, 0, 1);
    await page.clock.install({ time: start });
    await page.clock.pauseAt(start + 60_000);
  }
  const response = await page.goto(url, { waitUntil: 'load', timeout: 8000 });
  if (!response?.ok()) throw new Error(`entry returned HTTP ${response?.status() ?? 0}`);
  if (virtual) {
    // CSS motion follows the compositor clock. Keep only virtual-clock motion
    // in the paired captures, and preserve the hit targets for the real click.
    await page.addStyleTag({ content: `
      *, *::before, *::after, *::marker { animation: none !important; transition: none !important; }
      [data-ga-hud], [data-ga-meter] { opacity: 0 !important; }
      [data-ga-world] *, [data-ga-world] *::before, [data-ga-world] *::after {
        -webkit-text-fill-color: transparent !important; text-shadow: none !important;
      }
      [data-ga-world] svg text { visibility: hidden !important; }
    ` });
    await page.clock.fastForward(3200);
    const deadline = performance.now() + BROWSER_READY_MS;
    // Asset fetch and decode run on wall time while presentation time is paused.
    while (!await page.evaluate(gameReady)) {
      if (performance.now() >= deadline) throw new Error('Game API did not start under the visual probe');
      await delay(50);
      await page.clock.runFor(32);
    }
  } else {
    await page.waitForFunction(gameReady, null, { polling: 50, timeout: BROWSER_READY_MS });
  }
  return page;
}

const advance = (page, ms, virtual) => virtual ? page.clock.runFor(ms) : page.waitForTimeout(ms);

async function actionPoint(page, id, terminal, label = 'action') {
  return page.evaluate(({ id, terminal, label }) => {
    const G = window.__GA__;
    const legal = G.legalActions().find((a) => a.id === id);
    if (!legal || G.status() !== 'playing') throw new Error(`${label} "${id}" is unavailable`);
    if (legal.idle && !terminal) throw new Error(`${label} "${id}" is idle; give terminal: "won" or "lost" only if its live click triggers that ending`);
    const target = [...document.querySelectorAll('[data-ga-action]')].find((el) => {
      if (el.dataset.gaAction !== id || el.matches(':disabled, [aria-disabled="true"]')) return false;
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    });
    if (!target) throw new Error(`${label === 'action' ? 'no clickable target for' : label} "${id}"${label === 'action' ? '' : ' is not clickable'}`);
    const r = target.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2,
      actionKey: JSON.stringify([G.phase?.() ?? null, id]) };
  }, { id, terminal, label });
}

async function prepare(page, scenario, virtual, cafe, touch) {
  if (cafe) await startCafe(page);
  await page.evaluate((seed) => window.__GA__.reset(seed), scenario.seed);
  if (await pressStart(page)) await advance(page, 32, virtual);
  const seen = [];
  // Only batch synchronous turn-based setup. Each intermediate phase and
  // legal choice still contributes to coverage, including the last position.
  const batches = scenario.synchronousPrefix === true ? [scenario.prefix] : scenario.prefix.map(id => [id]);
  for (const batch of [...batches.filter(ids => ids.length), [null]]) {
    const keys = await page.evaluate((ids) => {
      const G = window.__GA__;
      const keys = new Set();
      for (const id of ids) {
        if (G.status() !== 'playing') throw new Error('replay left playing status');
        const phase = G.phase?.() ?? null;
        const legal = G.legalActions();
        for (const move of legal) if (!move.idle) keys.add(JSON.stringify([phase, move.id]));
        if (id !== null) {
          const action = legal.find(a => a.id === id);
          if (!action || G.step(action) === false) throw new Error(`prefix action "${id}" is unavailable`);
        }
      }
      return [...keys];
    }, batch);
    seen.push(...keys);
    await advance(page, batch[0] === null ? 160 : 1008, virtual);
  }
  const action = cafe ? await cafePoint(page, scenario.action, ms => advance(page, ms, virtual), touch) : await actionPoint(page, scenario.action, scenario.terminal);
  return { seen, ...action };
}

async function worldClip(page) {
  return page.evaluate(() => {
    const world = document.querySelector('[data-ga-world]');
    if (!world) throw new Error('missing [data-ga-world]');
    const r = world.getBoundingClientRect();
    const x = Math.max(0, Math.ceil(r.left));
    const y = Math.max(0, Math.ceil(r.top));
    const width = Math.min(innerWidth, Math.floor(r.right)) - x;
    const height = Math.min(innerHeight, Math.floor(r.bottom)) - y;
    if (width <= 0 || height <= 0) throw new Error('world is offscreen');
    return { x, y, width, height };
  });
}

async function capture(page, clip) {
  return (await page.screenshot({ clip, scale: 'css', timeout: 8000 })).toString('base64');
}

async function synchronize(a, q) {
  const pages = [a, q];
  const ticks = await Promise.all(pages.map((page) => page.evaluate(() => performance.now())));
  const next = (Math.ceil(Math.max(...ticks) / 16) + 1) * 16;
  for (const [index, page] of pages.entries()) {
    await page.clock.fastForward(next - ticks[index]);
    await page.clock.setSystemTime(Date.UTC(2026, 0, 1) + next);
  }
}

// A blank page decodes real compositor output. Signed per-channel subtraction removes
// quiet motion and tells a one-time scene change apart from a changing action effect.
async function pixelEvidence(decoder, frames) {
  return decoder.evaluate(async ({ frames, threshold }) => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    async function decode(source) {
      const img = new Image();
      img.src = 'data:image/png;base64,' + source;
      await img.decode();
      if (canvas.width !== img.width || canvas.height !== img.height) {
        canvas.width = img.width;
        canvas.height = img.height;
      }
      ctx.drawImage(img, 0, 0);
      return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    }
    const [beforeA, beforeQ] = await Promise.all(frames[0].pair.map(decode));
    let previousQuiet = beforeQ;
    const previous = new Int16Array(beforeA.length);
    let mismatch = 0;
    for (let i = 0; i < previous.length; i += 4) {
      const maximum = Math.max(Math.abs(beforeA[i] - beforeQ[i]),
        Math.abs(beforeA[i + 1] - beforeQ[i + 1]), Math.abs(beforeA[i + 2] - beforeQ[i + 2]));
      if (maximum >= threshold) mismatch++;
    }
    const rows = [];
    for (const { ms, pair } of frames.slice(1)) {
      const [acted, quiet] = await Promise.all(pair.map(decode));
      let cue = 0, motion = 0, idleMotion = 0;
      for (let i = 0; i < previous.length; i += 4) {
        let cueDelta = 0, motionDelta = 0;
        let idleDelta = 0;
        for (let c = 0; c < 3; c++) {
          const j = i + c;
          const value = acted[j] - quiet[j] - (beforeA[j] - beforeQ[j]);
          cueDelta = Math.max(cueDelta, Math.abs(value));
          motionDelta = Math.max(motionDelta, Math.abs(value - previous[j]));
          idleDelta = Math.max(idleDelta, Math.abs(quiet[j] - previousQuiet[j]));
          previous[j] = value;
        }
        if (cueDelta >= threshold) cue++;
        if (motionDelta >= threshold) motion++;
        if (idleDelta >= threshold) idleMotion++;
      }
      previousQuiet = quiet;
      rows.push({ ms, cue, motion, idleMotion });
    }
    return { mismatch, rows, pixels: previous.length / 4 };
  }, { frames, threshold: PIXEL_DELTA });
}

const motionMinimum = (pixels) => Math.max(24, Math.ceil(pixels * .00005));

// The same compositor and pixel budget can witness idle life in a scene without actors.
export async function idleMotionEvidence(page, decoder) {
  const clip = await page.locator('[data-ga-world]').count() ? await worldClip(page) : undefined;
  const initial = await capture(page, clip);
  const frames = [{ ms: 0, pair: [initial, initial] }];
  let previous = 0;
  for (const ms of SAMPLE_MS) {
    await page.waitForTimeout(ms - previous);
    const image = await capture(page, clip);
    frames.push({ ms, pair: [image, image] });
    previous = ms;
  }
  const { rows, pixels } = await pixelEvidence(decoder, frames);
  const minimum = motionMinimum(pixels);
  const density = rows.filter(({ idleMotion }) => idleMotion >= minimum).length / rows.length;
  return { pass: density >= MIN_DENSITY, density, minimum, minDensity: MIN_DENSITY, samples: rows };
}

// Motion evidence always ends at 1008 ms. A physics outcome may settle later.
// Advance both paused clocks together, without adding input or motion samples.
export async function waitForOutcome(pages, expected, elapsed) {
  for (;;) {
    const [status, control] = await Promise.all(pages.map(page => page.evaluate(() => window.__GA__.status())));
    if (control !== 'playing' || (status !== 'playing' && status !== expected) ||
        (status === 'playing' && elapsed >= RESULT_PRESENTATION_MS)) {
      throw new Error(`live click must trigger "${expected}" while the no-input run stays playing (got "${status}", control "${control}" at ${elapsed} ms)`);
    }
    if (status === expected) return elapsed;
    const step = Math.min(32, RESULT_PRESENTATION_MS - elapsed);
    await Promise.all(pages.map(page => page.clock.runFor(step)));
    elapsed += step;
  }
}

async function visual(ctx, decoder, url, scenario, reducedMotion) {
  const options = { viewport: ctx.pkg.viewport, reducedMotion, deviceScaleFactor: 1 };
  const acted = await ctx.browser.newContext(options);
  let quiet;
  try {
    quiet = await ctx.browser.newContext(options);
    const pages = await Promise.all([acted, quiet].map((context) => openPage(context, url, true)));
    const [a, q] = pages;
    await synchronize(a, q);
    // These contexts have independent paused clocks. Finish both sides at each
    // sample time before comparing pixels. The live timing trial stays serial.
    const [{ x, y, actionKey, seen, partId }, control] = await Promise.all(pages.map((page) => prepare(page, scenario, true, isCafe(ctx.pkg, scenario))));
    if (control.x !== x || control.y !== y) throw new Error('unmatched action and control positions');
    const [clip, controlClip] = await Promise.all(pages.map(worldClip));
    if (!isDeepStrictEqual(clip, controlClip)) throw new Error('unmatched world bounds');
    await Promise.all(pages.map(async (page) => {
      await page.mouse.move(x, y);
      await page.clock.runFor(32);
    }));
    const capturePair = () => Promise.all(pages.map((page) => capture(page, clip)));
    const frames = [{ ms: 0, pair: await capturePair() }];
    if (partId !== undefined) await a.mouse.down();
    else await a.mouse.click(x, y);
    let elapsed = 0;
    for (const ms of SAMPLE_MS) {
      await Promise.all(pages.map((page) => page.clock.runFor(ms - elapsed)));
      frames.push({ ms, pair: await capturePair() });
      elapsed = ms;
    }
    if (partId !== undefined) { await a.mouse.up(); await checkCafeHit(a, { partId }); }
    const outcomeCheckMs = scenario.terminal ? await waitForOutcome(pages, scenario.terminal, elapsed) : null;
    const ending = await a.evaluate(() => {
      const G = window.__GA__;
      const phase = G.phase?.() ?? null;
      const actions = G.status() === 'playing' ? G.legalActions().filter((a) => !a.idle) : [];
      return { status: G.status(), state: G.snapshot(), keys: actions.map((a) => JSON.stringify([phase, a.id])) };
    });
    return { outcomeCheckMs, actionKey, seen: [...seen, ...ending.keys], state: ending.state, ...(await pixelEvidence(decoder, frames)) };
  } finally {
    await quiet?.close();
    await acted.close();
  }
}

// The additional replay uses the browser's real compositor and trusted input. The
// virtual-clock motion and frame-budget probes keep their independent criteria.
function armTarget({ target, id, control }) {
  const found = document.querySelectorAll(target.selector);
  if (found.length !== 1) throw new Error('target selector must identify exactly one element before input');
  const node = found[0];
  const screen = (r) => {
    const { offsetLeft, offsetTop, scale } = visualViewport;
    return { x: (r.x - offsetLeft) * scale, y: (r.y - offsetTop) * scale, w: r.width * scale, h: r.height * scale };
  };
  function visible(el) {
    if (!el?.isConnected || getComputedStyle(el).visibility !== 'visible') return false;
    for (let item = el; item; item = item.parentElement) {
      const style = getComputedStyle(item);
      if (Number(style.opacity) <= .05 || style.contentVisibility === 'hidden') return false;
    }
    return true;
  }
  function targetRect(el) {
    if (!visible(el)) return null;
    const r = screen(el.getBoundingClientRect());
    const [x, y, w, h] = target.region ?? [0, 0, 1, 1];
    const left = Math.ceil(r.x + r.w * x), top = Math.ceil(r.y + r.h * y);
    const right = Math.floor(r.x + r.w * (x + w)), bottom = Math.floor(r.y + r.h * (y + h));
    const viewportWidth = Math.round(visualViewport.width * visualViewport.scale);
    const viewportHeight = Math.round(visualViewport.height * visualViewport.scale);
    if (left < 0 || top < 0 || right > viewportWidth || bottom > viewportHeight || right <= left || bottom <= top) return null;
    return { left, top, width: right - left, height: bottom - top };
  }
  const clip = targetRect(node);
  if (!clip) throw new Error('target region must be visible and inside the viewport');
  const overlays = new Map();
  function sampleOverlays() {
    for (const el of document.querySelectorAll('[data-ga-prompt], [data-ga-goal], [data-ga-hud], [data-ga-meter], [data-ga-ui]')) {
      if (!visible(el)) continue;
      const r = screen(el.getBoundingClientRect());
      const l = Math.max(clip.left, Math.floor(r.x)), t = Math.max(clip.top, Math.floor(r.y));
      const right = Math.min(clip.left + clip.width, Math.ceil(r.x + r.w));
      const bottom = Math.min(clip.top + clip.height, Math.ceil(r.y + r.h));
      if (right > l && bottom > t) {
        const rect = [l - clip.left, t - clip.top, right - clip.left, bottom - clip.top];
        overlays.set(rect.join(','), rect);
      }
    }
  }
  let raf;
  function frame() {
    sampleOverlays();
    raf = requestAnimationFrame(frame);
  }
  frame();
  const now = () => performance.timeOrigin + performance.now();
  const events = { start: null, switched: null };
  const record = (event) => {
    if (events.start === null && event.isTrusted && (control ? event.target.matches(control) : event.target.closest?.('[data-ga-action]')?.dataset.gaAction === id)) {
      events.start = performance.timeOrigin + event.timeStamp;
    }
  };
  document.addEventListener('pointerdown', record, true);
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  const toggle = (event) => { if (event.matches) events.switched = performance.timeOrigin + event.timeStamp; };
  preference.addEventListener('change', toggle);
  window.__GA_ANIM_TARGET__ = {
    startQuiet: () => { events.start = now(); },
    events: () => ({ ...events, now: now() }),
    finish: () => {
      cancelAnimationFrame(raf);
      sampleOverlays();
      document.removeEventListener('pointerdown', record, true);
      preference.removeEventListener('change', toggle);
      const G = window.__GA__;
      const nodes = document.querySelectorAll(target.selector);
      return { ...events, overlays: [...overlays.values()], visible: nodes.length === 1 && !!targetRect(nodes[0]),
        status: G.status(), snapshot: G.snapshot() };
    },
  };
  return { clip, snapshot: window.__GA__.snapshot() };
}

async function compositor(page, context) {
  const frames = [];
  // Chromium delivers timestamps for the painted frames, including CSS and WebGL.
  // Other engines keep the same deadline and sampling floor, with screenshot
  // completion used as a conservative observation time.
  if (context.browser()?.browserType().name() !== 'chromium') {
    let recording = true;
    return {
      frames,
      async record() {
        while (recording) {
          const image = await page.screenshot({ scale: 'css', timeout: 8000 });
          const { now } = await page.evaluate(() => window.__GA_ANIM_TARGET__.events());
          frames.push({ at: now, image });
        }
      },
      async stop() { recording = false; },
      source: 'viewport screenshot',
    };
  }
  const cdp = await context.newCDPSession(page);
  cdp.on('Page.screencastFrame', ({ data, sessionId, metadata }) => {
    if (metadata.timestamp !== undefined) frames.push({ at: metadata.timestamp * 1000, image: Buffer.from(data, 'base64') });
    void cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  // startScreencast acknowledges setup before the first PNG is delivered.
  // Establish the stream before the baseline so encoding that initial frame
  // cannot occupy the input window. Timing still starts at trusted pointerdown.
  const ready = new Promise(resolve => cdp.once('Page.screencastFrame', resolve));
  await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 });
  await Promise.race([ready, delay(2000, null, { ref: false })]);
  if (!frames.length) throw new Error('no timestamped compositor frame before input');
  return {
    frames,
    async stop() {
      await cdp.send('Page.stopScreencast');
      await cdp.detach();
    },
    source: 'compositor frame',
  };
}

async function targetRun(ctx, scenario, profile, { mode, quiet = false, toggle, windowMs }) {
  const { width, height, phone } = profile;
  const context = await ctx.browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1,
    reducedMotion: mode === 'reduced' ? 'reduce' : 'no-preference', hasTouch: Boolean(phone) });
  try {
    const page = await openPage(context, caseUrl(ctx, scenario), false);
    const cafe = isCafe(ctx.pkg, scenario);
    const touch = cafe && phone ? await touchGesture(page) : null;
    const point = await prepare(page, scenario, false, cafe, touch);
    const click = ({ x, y }) => phone ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
    if (!phone) {
      await page.mouse.move(point.x, point.y);
      await page.waitForTimeout(32);
    }
    const before = await page.evaluate(armTarget, { target: scenario.target, id: scenario.action, control: point.control });
    const stream = await compositor(page, context);
    let baseline;
    let after;
    let still;
    let recording;
    let captureError;
    try {
      baseline = await page.screenshot({ scale: 'css', timeout: 8000 });
      if (quiet) await page.evaluate(() => window.__GA_ANIM_TARGET__.startQuiet());
      else if (point.partId !== undefined && touch) await touch.start(point.x, point.y);
      else if (point.partId !== undefined) await page.mouse.down();
      else await click(point);
      const { start, now } = await page.evaluate(() => window.__GA_ANIM_TARGET__.events());
      if (start === null) throw new Error('trusted input did not reach the sampled action');
      recording = stream.record?.().catch((error) => { captureError = error; });
      if (toggle !== undefined) {
        await page.waitForTimeout(Math.max(0, toggle - (now - start)));
        await page.emulateMedia({ reducedMotion: 'reduce' });
      }
      const elapsed = await page.evaluate(() => {
        const { now, start } = window.__GA_ANIM_TARGET__.events();
        return now - start;
      });
      await page.waitForTimeout(Math.max(0, windowMs - elapsed));
      still = await page.screenshot({ scale: 'css', timeout: 8000 });
      after = await page.evaluate(() => window.__GA_ANIM_TARGET__.finish());
    } finally {
      await stream.stop();
      await recording;
    }
    if (captureError) throw captureError;
    const frames = stream.frames.filter(({ at }) => at >= after.start)
      .map(({ at, image }) => ({ ms: at - after.start, image })).sort((a, b) => a.ms - b.ms);
    if (quiet && after.status !== 'playing') throw new Error(`no-input run must stay playing (got "${after.status}")`);
    if (!quiet) {
      if (point.partId !== undefined) {
        if (touch) await touch.end();
        else await page.mouse.up();
        await checkCafeHit(page, point);
      }
      const expected = scenario.terminal ?? 'playing';
      if (after.status !== expected) throw new Error(`expected "${expected}" from the live replay, got "${after.status}"`);
      if (!after.visible) throw new Error(`${mode} target region must remain visible after the live action`);
      if (toggle !== undefined && after.switched === null) throw new Error('live setting change did not reach the page');
    }
    let next;
    if (!quiet && mode !== 'normal' && scenario.nextAction) {
      const nextPoint = point.control ? await cafePoint(page, scenario.nextAction) : await actionPoint(page, scenario.nextAction, undefined, 'next action')
        .catch((error) => { throw new Error(`${mode} replay: ${error.message.split('\\n')[0]}`); });
      await click(nextPoint);
      await page.waitForTimeout(32);
      next = await page.evaluate(() => window.__GA__.snapshot());
      if (isDeepStrictEqual(next, after.snapshot)) throw new Error(`${mode} next action "${scenario.nextAction}" made no rules progress`);
    }
    return { point, before, after, baseline, still, frames, next, source: stream.source };
  } finally {
    await context.close();
  }
}

function caseUrl(ctx, scenario) {
  const query = new URLSearchParams({ seed: String(scenario.seed) });
  return `${ctx.base}/${ctx.pkg.manifest.entry.split('/').map(encodeURIComponent).join('/')}?${query}`;
}

async function targetPixels(acted, quiet, budgetMs) {
  const { clip } = acted.before;
  if (!isDeepStrictEqual(clip, quiet.before.clip) || acted.point.x !== quiet.point.x || acted.point.y !== quiet.point.y ||
    !isDeepStrictEqual(acted.before.snapshot, quiet.before.snapshot)) throw new Error('unmatched target replay baselines');
  const { width, height } = clip;
  const minimum = motionMinimum(width * height);
  const include = new Uint8Array(width * height).fill(1);
  for (const [left, top, right, bottom] of [...acted.after.overlays, ...quiet.after.overlays]) {
    for (let y = top; y < bottom; y++) include.fill(0, y * width + left, y * width + right);
  }
  const decoded = new Map();
  const decode = (image) => {
    if (!decoded.has(image)) decoded.set(image, sharp(image).extract(clip).removeAlpha().toColourspace('srgb').raw().toBuffer());
    return decoded.get(image);
  };
  const [a0, q0] = await Promise.all([decode(acted.baseline), decode(quiet.baseline)]);
  const baselineDelta = difference(a0, q0, include);
  const switchedMs = acted.after.switched === null ? null : acted.after.switched - acted.after.start;
  const timepoints = new Set(acted.frames.filter(({ ms }) => ms <= budgetMs).map(({ ms }) => ms));
  for (const ms of SAMPLE_MS) timepoints.add(ms);
  // During a preference change, look beyond the same 32 ms allowance
  // already used for reduced-mode acknowledgement and settling.
  const switchedBaseline = switchedMs === null ? null :
    acted.frames.find(({ ms }) => ms >= switchedMs + SAMPLE_MS[0])?.ms ?? switchedMs + SAMPLE_MS[0];
  if (switchedBaseline !== null) timepoints.add(switchedBaseline);
  const frameAt = (take, ms) => take.frames.findLast((frame) => frame.ms <= ms)?.image ?? take.baseline;
  const rows = [];
  let firstChangeMs = null, previous;
  for (const ms of [...timepoints].sort((a, b) => a - b)) {
    const [a, q] = await Promise.all([decode(frameAt(acted, ms)), decode(frameAt(quiet, ms))]);
    const delta = difference(a, q, include, baselineDelta);
    // The no-input side must stay below the same floor in this region during
    // acknowledgement. Unmatched real-time ambient phases are inconclusive.
    const cue = countPixels(delta, include);
    const actedCue = countPixels(difference(a, a0, include), include);
    const quietCue = countPixels(difference(q, q0, include), include);
    const motion = previous ? countPixels(delta, include, previous) : 0;
    rows.push({ ms, cue, actedCue, quietCue, motion });
    if (firstChangeMs === null && ms <= budgetMs && cue >= minimum && actedCue >= minimum && quietCue < minimum) firstChangeMs = ms;
    previous = delta;
  }
  const [a, q] = await Promise.all([decode(acted.still), decode(quiet.still)]);
  const settled = difference(a, q, include, baselineDelta);
  return { firstChangeMs, switchedMs, switchedBaseline, minimum, rows, settled, include, clip,
    settledCue: countPixels(settled, include) };
}

function difference(acted, quiet, include, baseline) {
  const delta = new Int16Array(acted.length);
  for (let i = 0; i < include.length; i++) {
    if (!include[i]) continue;
    for (let j = i * 3; j < i * 3 + 3; j++) delta[j] = acted[j] - quiet[j] - (baseline?.[j] ?? 0);
  }
  return delta;
}

function countPixels(delta, include, previous) {
  let count = 0;
  for (let i = 0; i < include.length; i++) {
    if (!include[i]) continue;
    for (let j = i * 3; j < i * 3 + 3; j++) {
      if (Math.abs(delta[j] - (previous?.[j] ?? 0)) >= PIXEL_DELTA) {
        count++;
        break;
      }
    }
  }
  return count;
}

function sharedChange(a, b, include) {
  let count = 0;
  for (let i = 0; i < include.length; i++) {
    if (!include[i]) continue;
    for (let j = i * 3; j < i * 3 + 3; j++) {
      if (Math.abs(a[j]) >= PIXEL_DELTA && Math.abs(b[j]) >= PIXEL_DELTA && Math.abs(a[j] - b[j]) < PIXEL_DELTA) {
        count++;
        break;
      }
    }
  }
  return count;
}

function sameTarget(a, b) {
  return isDeepStrictEqual(a.clip, b.clip) && sharedChange(a.settled, b.settled, a.include) >= a.minimum;
}

function caseReplayPath(ctx, suite, scenario, profile, suffix = 'target') {
  const output = ctx.shotsDir ?? ctx.pkg.path('qa', 'shots');
  return path.join(output, suite, `${profile.width}x${profile.height}${profile.phone ? '-touch' : ''}`,
    `${encodeURIComponent(scenario.id)}.${suffix}.replay.json`);
}

export async function targetCueEvidence(ctx, scenario, { profile = ctx.pkg.viewport, acknowledgementOnly = false,
  budgetMs = TARGET_BUDGET_MS, timeoutMs = 350 } = {}) {
  const suite = acknowledgementOnly ? 'feel' : 'anim';
  const replayPath = caseReplayPath(ctx, suite, scenario, profile);
  const output = { id: scenario.id, replayPath, browserMs: 0, problems: [], modes: {} };
  const replay = { suite, case: scenario, profile, entry: ctx.pkg.manifest.entry };
  await mkdir(path.dirname(replayPath), { recursive: true });
  await writeFile(replayPath, JSON.stringify(replay, null, 2));
  ctx.progress?.(`${suite} target case ${scenario.id} started (replay ${replayPath})`);
  async function pair(mode, toggle) {
    const options = { mode, toggle, windowMs: acknowledgementOnly ? timeoutMs : SAMPLE_MS.at(-1) };
    const run = async (quiet) => {
      const start = performance.now();
      try { return await targetRun(ctx, scenario, profile, { ...options, quiet }); }
      finally { output.browserMs += Math.round(performance.now() - start); }
    };
    const acted = await run(false);
    const quiet = await run(true);
    const pixels = await targetPixels(acted, quiet, budgetMs);
    const { firstChangeMs, switchedMs, switchedBaseline, rows, settledCue, minimum, clip } = pixels;
    output.modes[mode] = { firstChangeMs, switchedMs, rows, settledCue, minimum, clip, source: acted.source,
      switchedBaseline, point: { x: acted.point.x, y: acted.point.y }, status: acted.after.status };
    return { status: acted.after.status, snapshot: acted.after.snapshot, next: acted.next, pixels };
  }

  try {
    const normal = await pair('normal');
    output.outcome = normal.status;
    output.firstChangeMs = normal.pixels.firstChangeMs;
    if (output.firstChangeMs === null) output.problems.push(`no accepted target change by ${budgetMs} ms`);
    else if (!acknowledgementOnly) {
      const reduced = await pair('reduced');
      const switched = await pair('live setting change', Math.max(32, output.firstChangeMs));
      const stable = (pixels, after) => pixels.rows.filter(({ ms }) => ms >= after);
      const reducedRows = reduced.pixels.firstChangeMs === null ? [] : stable(reduced.pixels, reduced.pixels.firstChangeMs);
      if (reduced.pixels.firstChangeMs === null || !sameTarget(normal.pixels, reduced.pixels) ||
        reducedRows.some(({ cue }) => cue < reduced.pixels.minimum)) {
        output.problems.push('reduced motion must preserve a readable persistent change on the same target');
      }
      if (reducedRows.slice(1).some(({ motion }) => motion >= reduced.pixels.minimum)) {
        output.problems.push('reduced-motion target keeps moving after its first visible change');
      }
      const switchRows = stable(switched.pixels, switched.pixels.switchedBaseline);
      if (!sameTarget(reduced.pixels, switched.pixels) || switchRows.some(({ cue }) => cue < switched.pixels.minimum)) {
        output.problems.push('live setting change loses the persistent target state');
      }
      if (switchRows.slice(1).some(({ motion }) => motion >= switched.pixels.minimum)) {
        output.problems.push('live setting change: target keeps moving after 32 ms');
      }
      if (!isDeepStrictEqual(normal.snapshot, reduced.snapshot) || !isDeepStrictEqual(reduced.snapshot, switched.snapshot) ||
        !isDeepStrictEqual(reduced.next, switched.next)) {
        output.problems.push('target replay changes the rules snapshot under reduced motion or a live setting change');
      }
      if (scenario.nextAction) output.nextAction = scenario.nextAction;
    }
  } catch (error) {
    output.problems.push(error.message.split('\\n')[0]);
  } finally {
    await writeFile(replayPath, JSON.stringify({ ...replay, evidence: output }, null, 2));
    ctx.progress?.(`${suite} target case ${scenario.id} browser ${output.browserMs} ms (replay ${replayPath})`);
  }
  return output;
}

async function timing(ctx, url, scenario) {
  const context = await ctx.browser.newContext({ viewport: ctx.pkg.viewport, reducedMotion: 'no-preference' });
  try {
    const page = await openPage(context, url, false);
    // Give first-gesture initialization a trusted input, then replay from the same seed.
    // The live sample starts on the second gesture and still includes its entire first frame.
    const warmup = await prepare(page, scenario, false, isCafe(ctx.pkg, scenario));
    await page.mouse.click(warmup.x, warmup.y, { delay: warmup.partId ? TIMING_MS : 0 });
    const { x, y, partId } = await prepare(page, scenario, false, isCafe(ctx.pkg, scenario));
    await page.evaluate((windowMs) => {
      window.__GA_ANIM_TIMING__ = new Promise((resolve) => {
        function measure(event) {
          if (!event.isTrusted) return;
          window.removeEventListener('pointerdown', measure, true);
          const start = event.timeStamp;
          let previous = start;
          const gaps = [];
          function sample() {
            const now = performance.now();
            gaps.push(now - previous);
            previous = now;
            if (now - start >= windowMs) resolve(gaps);
            else requestAnimationFrame(sample);
          }
          requestAnimationFrame(sample);
        }
        window.addEventListener('pointerdown', measure, true);
        setTimeout(() => {
          window.removeEventListener('pointerdown', measure, true);
          resolve([]);
        }, windowMs + 5000);
      });
    }, TIMING_MS);
    await page.mouse.click(x, y, { delay: partId ? TIMING_MS : 0 });
    await checkCafeHit(page, { partId });
    const gaps = await page.evaluate(() => window.__GA_ANIM_TIMING__);
    const sorted = gaps.toSorted((a, b) => a - b);
    return { frames: gaps.length, p95Ms: sorted[Math.ceil(gaps.length * .95) - 1] ?? null, maxGapMs: sorted.at(-1) ?? null };
  } finally {
    await context.close();
  }
}

function withinFrameBudget(perf) {
  return perf.frames >= BUDGET.minFrames && perf.p95Ms <= BUDGET.p95Ms && perf.maxGapMs <= BUDGET.maxGapMs;
}

function inspect(normal, reduced, perf) {
  const minimum = motionMinimum(normal.pixels);
  const density = (key) => normal.rows.filter((row) => row[key] >= minimum).length / normal.rows.length;
  const motionDensity = { idle: density('idleMotion'), action: density('motion') };
  const earlyMotion = normal.rows.slice(1, 3).some(({ motion }) => motion >= minimum);
  const reducedCue = [0, 3].every((i) => reduced.rows[i].cue >= minimum);
  const reducedPeak = Math.max(...reduced.rows.slice(1).map(({ motion }) => motion));
  const problems = [];
  if (normal.mismatch >= minimum || reduced.mismatch >= minimum) problems.push('unmatched baseline pixels');
  if (!earlyMotion) problems.push('no evolving action-driven world motion by 96 ms');
  if (motionDensity.idle < MIN_DENSITY) problems.push('idle world motion is visible in less than half the samples');
  if (motionDensity.action < MIN_DENSITY) problems.push('action-driven world motion is visible in less than half the samples');
  if (!reducedCue) problems.push('reduced-motion cue missing at 32 or 160 ms');
  if (reducedPeak >= minimum) {
    const controlPeak = Math.max(...reduced.rows.slice(1).map(({ idleMotion }) => idleMotion));
    const controlNote = controlPeak >= minimum ? ` (control page changed: ${controlPeak} px)` : '';
    problems.push(`reduced-motion region keeps moving after 32 ms${controlNote}`);
  }
  if (!isDeepStrictEqual(normal.state, reduced.state)) problems.push('motion preference changes the rules snapshot');
  if (!withinFrameBudget(perf)) problems.push('live frame-time budget exceeded');
  return { minimum, motionDensity, reducedPeak, problems };
}

export async function anim(ctx) {
  const { anim: plan, ux, notext } = ctx.pkg.manifest;
  const invalid = animPlanProblem(plan);
  if (invalid) return result('FAIL', invalid);
  if (ctx.fullVerification) {
    const selected = plan.cases.filter(({ target }) => target);
    const endings = new Set(selected.map(({ terminal }) => terminal).filter(Boolean));
    const missing = selected.some(({ terminal }) => !terminal) ? [] : ['playing'];
    if (ux?.loss === 'none' && endings.has('lost')) return result('FAIL', 'named "lost" target contradicts ux.loss: none');
    if (notext?.endings === 'single' && endings.size > 1) return result('FAIL', 'both named endings contradict notext.endings: single');
    if (notext?.endings === 'single' && ux?.loss !== 'none') {
      if (!endings.size) missing.push('named ending');
    } else {
      if (!endings.has('won')) missing.push('named "won"');
      if (ux?.loss !== 'none' && !endings.has('lost')) missing.push('named "lost"');
    }
    if (missing.length) return result('FAIL', `missing declared target beats (full verification): ${missing.join(', ')}`);
  }
  const evidence = [];
  const seen = new Set(), covered = new Set();
  const context = await ctx.browser.newContext();
  try {
    const decoder = await context.newPage();
    for (const scenario of plan.cases) {
      const replayPath = caseReplayPath(ctx, 'anim', scenario, ctx.pkg.viewport, 'motion');
      const replay = { suite: 'anim', case: scenario, profile: ctx.pkg.viewport, entry: ctx.pkg.manifest.entry };
      await mkdir(path.dirname(replayPath), { recursive: true });
      await writeFile(replayPath, JSON.stringify(replay, null, 2));
      ctx.progress?.(`anim case ${scenario.id}: seed ${scenario.seed}, ${scenario.action} (replay ${replayPath})`);
      const start = performance.now();
      const url = caseUrl(ctx, scenario);
      const row = { ...scenario, replayPath };
      try {
        const normal = await visual(ctx, decoder, url, scenario, 'no-preference');
        const reduced = await visual(ctx, decoder, url, scenario, 'reduce');
        const trials = [await timing(ctx, url, scenario)];
        if (!withinFrameBudget(trials[0])) trials.push(await timing(ctx, url, scenario));
        const perf = trials.at(-1);
        normal.seen.forEach((key) => seen.add(key));
        covered.add(normal.actionKey);
        Object.assign(row, { actionKey: JSON.parse(normal.actionKey), perf, timingTrials: trials, normal: normal.rows,
          outcomeCheckMs: [normal.outcomeCheckMs, reduced.outcomeCheckMs],
          reduced: reduced.rows, baseline: [normal.mismatch, reduced.mismatch], ...inspect(normal, reduced, perf) });
      } catch (error) {
        row.problems = [error.message.split('\n')[0]];
      }
      row.browserMs = Math.round(performance.now() - start);
      ctx.progress?.(`anim case ${scenario.id} browser ${row.browserMs} ms (replay ${replayPath})`);
      if (scenario.target) {
        row.targetEvidence = await targetCueEvidence(ctx, scenario);
        row.problems.push(...row.targetEvidence.problems);
      }
      evidence.push(row);
      await writeFile(replayPath, JSON.stringify({ ...replay, evidence: row }, null, 2));
    }
  } finally {
    await context.close();
  }
  const uncovered = [...seen].filter((key) => !covered.has(key)).map(JSON.parse);
  const failed = evidence.filter(({ problems }) => problems.length);
  const details = { evidence, uncovered, budget: BUDGET, timingMs: TIMING_MS,
    timingWarmupGestures: 1, minimumMotionDensity: MIN_DENSITY, sampleMs: SAMPLE_MS };
  if (failed.length || uncovered.length) {
    const reasons = failed.map(({ id, problems }) => `${id}: ${problems.join('; ')}`);
    if (uncovered.length) reasons.push(`uncovered phase and action pairs ${JSON.stringify(uncovered)}`);
    return result('FAIL', reasons.join('; '), details);
  }
  return result('PASS', `${evidence.length} action cases passed motion, reduced-motion and frame-time checks`, details);
}
