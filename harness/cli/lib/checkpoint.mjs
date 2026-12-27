// Local owner review for the style and the first playable build.
import { createHash, randomUUID } from 'node:crypto';
import { link, lstat, mkdir, mkdtemp, readdir, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import sharp from 'sharp';
import { artReviewAssets } from '../../tools/assets.mjs';
import { packageJSON, playableIdentity } from './blind.mjs';
import { driveWitness, validWitnessCase, witnessMatches, witnessObservation } from './live-input.mjs';
import { BROWSER_READY_MS, gameEntryURL, openBrowser, openGame, openPackageFile, UsageError } from '../../core/runtime.mjs';
import { declaredLocaleProblems, gamePlatforms, localeConfig, manifestOptionsProblems,
  platformViewport, tabletViewports, PORTFOLIO_LOCALES } from './presentation.mjs';
import { previewRuntime, runtimeDigest as checkpointRuntimeDigest } from './preview-runtime.mjs';
import { describePreview, freezePlayable, openPlayablePreview, playableScope, previewOutput, previewRoute, reviewPath, serveScopedPreview,
  waitForPreviewStop } from './preview-origin.mjs';
import { guidedExperience } from './experience-gate.mjs';

export { checkpointRuntimeDigest };

const ledgerName = 'checkpoints.json';
const stillPath = 'production/evidence/target.png';
const feedbackPath = 'production/evidence/feedback';
const imageLimit = 64 * 1024 * 1024;
// The still last shown for the style review, so the verdict can be recorded without repeating --still.
const shownStill = 'production/evidence/style-still.json';
const targetSetPath = 'production/evidence/target-set.json';
const artIndex = 'qa/shots/art.json';
const artPlan = 'design/art-play.json';
const motionPlan = 'design/animation.md';
const motionRows = ['decision', 'mistake', 'ending'];
const motionFiles = ['no-input.png', 'accept.png', 'reject.png', 'reduced.png',
  'win-before.png', 'win-result.png', 'win-hold.png', 'loss-before.png', 'loss-result.png', 'loss-hold.png', 'win.webp', 'loss.webp'];
const checkpointUsage = 'ga checkpoint <dir> style|greybox';
const copy = {
  target: {
    heading: 'Approve the style', headingZh: '定风格',
    description: 'Does this look fit the game? Can you tell at a glance what you’ll do?',
    descriptionZh: '这个画风适合游戏吗？能一眼看出要做什么吗？',
  },
  greybox: {
    heading: 'Two-minute playtest', headingZh: '两分钟试玩',
    description: 'Play for two minutes or until the first result, whichever comes first. Where did you hesitate?',
    descriptionZh: '试玩两分钟，若提前看到第一次结算就停在结算画面。哪一步让你犹豫了？',
  },
};

const hasText = (value) => typeof value === 'string' && !!value.trim();
const escape = (value) => value.replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const readLocal = (root, name) => JSON.parse(readFileSync(path.join(root, name), 'utf8'));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function reviewViews(root, manifest) {
  const locales = localeConfig(root, manifest).locales;
  return [...new Set(['desktop', ...gamePlatforms(manifest)])].flatMap((platform) =>
    (locales.length ? locales : [null]).map((locale) => ({ platform, locale, ...platformViewport(manifest, platform) })));
}

async function driveReviewMove(page, item, touch, arm) {
  if (!touch) return driveWitness(page, item.events, { arm });
  let devtools;
  const started = performance.now();
  try {
    for (const [index, event] of item.events.entries()) {
      if (event.when) await page.waitForFunction(witnessMatches, { check: event.when }, { timeout: BROWSER_READY_MS });
      const delay = (event.atMs ?? 0) - (performance.now() - started);
      if (delay > 0) await wait(delay);
      if (index === item.events.length - 1) await arm?.();
      if (event.kind === 'click') {
        await page.locator(event.target).first().tap({ timeout: BROWSER_READY_MS,
          ...(event.x !== undefined && { position: { x: event.x, y: event.y } }) });
      } else if (event.kind === 'axis') {
        devtools ??= await page.context().newCDPSession(page);
        const touch = (type, touchPoints) => devtools.send('Input.dispatchTouchEvent', { type, touchPoints });
        await touch('touchStart', [{ x: event.x, y: event.y }]);
        try {
          for (const step of [0.25, 0.5, 0.75, 1]) {
            await touch('touchMove', [{ x: event.x + step * (event.toX - event.x), y: event.y + step * (event.toY - event.y) }]);
          }
        } finally { await touch('touchEnd', []); }
      } else throw new UsageError('a touch review must use a tap or a touch drag');
    }
  } finally { await devtools?.detach(); }
}

async function paintedScene(page, live = false) {
  await page.waitForFunction(() => document.fonts.status === 'loaded', null, { polling: 50, timeout: BROWSER_READY_MS });
  return page.screenshot({ animations: live ? 'allow' : 'disabled', caret: 'hide', timeout: BROWSER_READY_MS });
}

const startControl = '[data-ga-ui="start"]';
const retryControl = '[data-ga-ui="retry"], [data-ga-ui="restart"], #end-reset';
const visibleReading = () => ({
  cues: Array.from(document.querySelectorAll('[data-ga-cue], [role="status"], [aria-live], [data-ga-result]'))
    .filter((element) => element.checkVisibility()).map((element) => element.innerText.trim().slice(0, 200)).filter(Boolean).slice(0, 8),
  lines: document.body.innerText.split('\n').map((line) => line.trim().slice(0, 200)).filter(Boolean).slice(0, 60),
});
const handoffLocation = (view, seed) =>
  `${view.platform} ${view.width}×${view.height} (${view.locale ?? 'default locale'}, seed ${seed ?? 'default'})`;

async function activateVisible(page, selector, touch, label, required) {
  const controls = page.locator(selector);
  const visible = controls.filter({ visible: true }).first();
  if (!await visible.count()) {
    if (required || await page.evaluate(() => document.documentElement.dataset.gaState === 'ready' ||
      window.__GA__?.status() === 'ready' ||
      Array.from(document.querySelectorAll('[data-ga-run-ready], [data-ga-ui="start"]'))
        .some((element) => !element.closest('[hidden]')))) {
      throw new UsageError(`${label} must be visible`);
    }
    return false;
  }
  const options = { timeout: BROWSER_READY_MS };
  if (touch) await visible.tap(options);
  else await visible.click(options);
  return true;
}

async function observeMove(ctx, view, item, { seed, ending, omit, control, motion, reducedMotion, idleMs, reject,
  exported = false, retry = false } = {}) {
  const { pkg, browser, base } = ctx;
  let requests = 0;
  const configureContext = omit && (async (context) => {
    await context.route((url) => url.origin === base && url.pathname === omit.url, async (route) => {
      requests++;
      await route.fulfill({ body: omit.empty, contentType: 'image/png' });
    });
  });
  const hasTouch = view.platform !== 'desktop';
  const entryURL = exported && gameEntryURL(base, pkg.manifest.entry, { seed, lang: view.locale });
  const opened = await openGame(browser, pkg, base, { seed, lang: view.locale, hasTouch, fast: false, reducedMotion,
    viewport: { width: view.width, height: view.height }, injectAgent: false, configureContext,
    ...(exported && { entryURL, start: false, requireGameAPI: Boolean(item) }) });
  const { page, context, errors } = opened;
  let phase = 'opening';
  try {
    if (!opened.apiReady || opened.readinessError || errors.length) throw new UsageError(opened.readinessError || errors[0] || 'game did not paint');
    let start, ready;
    if (exported) {
      if (page.url() !== entryURL) throw new UsageError('game redirected away from the exact exported preview URL');
      ready = await page.screenshot({ caret: 'hide', timeout: BROWSER_READY_MS });
      if (!item) {
        if (errors.length) throw new UsageError(errors[0]);
        return { url: entryURL, attempts: opened.attempts, ready };
      }
      phase = 'physical Start';
      start = await activateVisible(page, startControl, hasTouch, hasTouch ? 'Touch Start' : 'Start', false);
    }
    const locale = await page.evaluate(() => document.documentElement.lang);
    if (view.locale && locale.toLowerCase() !== view.locale.toLowerCase()) {
      throw new UsageError(`${view.platform}: expected ${view.locale} in the painted frame, got ${locale || 'no document language'}`);
    }
    const before = await page.evaluate(witnessObservation, item.expect);
    const openingReading = exported && await page.evaluate(visibleReading);
    if (ending && await page.evaluate(() => ['won', 'lost'].includes(window.__GA__?.status()))) {
      throw new UsageError('the view already shows a terminal result before play');
    }
    const opening = await paintedScene(page, motion);
    if (motion && page.url() !== opened.url) throw new UsageError(`${item.id}: game redirected away from the exact preview URL`);
    if (idleMs !== undefined) {
      await wait(idleMs);
      const contact = await paintedScene(page, true);
      const after = await page.evaluate(witnessObservation, item.expect);
      if (errors.length || page.url() !== opened.url) throw new UsageError(errors[0] || 'the no-input run left the exact preview URL');
      return { before, after, contact };
    }
    let beforeEnd;
    const arm = motion && ending ? async () => {
      if (await page.evaluate(() => ['won', 'lost'].includes(window.__GA__.status()))) {
        throw new UsageError('the deciding input must come before the result');
      }
      beforeEnd = await page.screenshot({ caret: 'hide', timeout: BROWSER_READY_MS });
    } : undefined;
    const started = performance.now();
    phase = ending ? `playing to ${ending}` : `first purposeful action ${item.id}`;
    try { await driveReviewMove(page, item, hasTouch, arm); } catch (error) {
      throw new UsageError(`${view.platform} ${item.id}: ${error.message.split('\n')[0]}`);
    }
    const requireChange = !reject;
    try {
      await page.waitForFunction(witnessMatches, { check: item.expect, previous: before, requireChange }, { timeout: BROWSER_READY_MS });
      if (ending) await page.waitForFunction((status) => window.__GA__.status() === status, ending, { timeout: BROWSER_READY_MS });
    } catch (error) {
      if (reducedMotion === 'reduce') throw new UsageError(`${item.id}: reduced motion did not reach the same accepted state`);
      throw new UsageError(`${item.id}: live input did not ${reject ? 'reach the declared rejection state' : 'change the declared state'}${ending ? ` and reach ${ending}` : ''} · ${error.message.split('\n')[0]}`);
    }
    const elapsedMs = Math.round(performance.now() - started);
    const contact = await paintedScene(page, motion);
    const after = await page.evaluate(witnessObservation, item.expect);
    if (!await page.evaluate(witnessMatches, { check: item.expect, previous: before, requireChange }) ||
        ending && await page.evaluate(() => window.__GA__.status()) !== ending) {
      throw new UsageError(`${item.id}: the declared state did not hold through the captured frame`);
    }
    if (errors.length || sha(opening) === sha(contact)) {
      throw new UsageError(errors[0] || `${item.id}: ${reject ? 'the rejection' : 'the changed state'} did not paint a different frame`);
    }
    if (control && (!same(before, control.before) || !same(after, control.after))) {
      if (reducedMotion === 'reduce') throw new UsageError(`${item.id}: reduced motion did not reach the same accepted state`);
      throw new UsageError(`${item.id}: asset-use comparison needs the same state in each capture`);
    }
    let endFrames;
    if (beforeEnd) {
      const first = performance.now();
      endFrames = [{ image: beforeEnd, at: -200 }, { image: contact, at: 0 }];
      for (const at of [100, 220, 400]) {
        await wait(Math.max(0, at - (performance.now() - first)));
        const image = await page.screenshot({ caret: 'hide', timeout: BROWSER_READY_MS });
        endFrames.push({ image, at: Math.round(performance.now() - first) });
      }
      if (await page.evaluate(() => window.__GA__.status()) !== ending) throw new UsageError(`${item.id}: result did not hold`);
    }
    if (motion && (new URL(page.url()).origin !== new URL(base).origin || errors.length)) {
      throw new UsageError(errors[0] || `${item.id}: action left the frozen preview`);
    }
    let cue;
    if (exported) {
      const reading = await page.evaluate(visibleReading);
      const changedCues = reading.cues.filter((line) => !openingReading.cues.includes(line));
      cue = changedCues.length ? changedCues : reading.lines.filter((line) => !openingReading.lines.includes(line)).slice(0, 8);
    }
    let retryFrame;
    if (retry) {
      phase = 'physical Retry';
      await activateVisible(page, retryControl, hasTouch, 'Retry', true);
      await page.waitForFunction((selector) => window.__GA__?.status() === 'playing' &&
        !Array.from(document.querySelectorAll(selector)).some((control) => control.checkVisibility()),
      retryControl, { timeout: BROWSER_READY_MS });
      retryFrame = await page.screenshot({ caret: 'hide', timeout: BROWSER_READY_MS });
    }
    if (exported && (errors.length || new URL(page.url()).origin !== new URL(entryURL).origin)) {
      throw new UsageError(errors[0] || 'the first action left the frozen preview');
    }
    return { before, after, opening, contact, requests, elapsedMs, endFrames, url: opened.url, attempts: opened.attempts,
      ready, start, cue, retryFrame };
  } catch (error) {
    if (!exported) throw error;
    const attemptLog = !opened.readinessError && opened.attempts.length > 1 ? ` · ${opened.attempts.join('; ')}` : '';
    throw new UsageError(`${handoffLocation(view, seed)} · ${phase}: ${error.message.split('\n')[0]}${attemptLog}`, { cause: error });
  } finally { await context.close(); }
}

// Compare the unchanged repeat and the same state with one source image removed. Merely
// requesting an image, preloading it, or listing it in the ledger has no visible effect.
async function difference(a, b) {
  const [x, y] = await Promise.all([a, b].map((image) => sharp(image).removeAlpha().raw().toBuffer()));
  let pixels = 0;
  for (let i = 0; i < x.length; i += 3) {
    if (x[i] !== y[i] || x[i + 1] !== y[i + 1] || x[i + 2] !== y[i + 2]) pixels++;
  }
  return pixels;
}

const artCaptureId = /^qa\/shots\/art-[a-f0-9-]{36}\/art\.json$/u;
const moveCase = (item) => validWitnessCase(item) && item.expect.source === 'state';
// Motion-only inputs are recorded on the greybox preview and do not affect the art replay.
const artPlanDigest = ({ motion, ...art }) => sha(JSON.stringify(art));

export async function captureArtPlay(ctx) {
  const { pkg } = ctx;
  const { root, manifest } = pkg;
  const buildDigest = playableIdentity(root, manifest).digest;
  const runtimeDigest = checkpointRuntimeDigest(manifest);
  const plan = readLocal(root, artPlan);
  if (plan?.version !== 1 || !Number.isSafeInteger(plan.seed)) throw new UsageError(`${artPlan} needs version 1 and a shared integer seed`);
  const route = existsSync(pkg.path('design', 'art-route.json')) ? readLocal(root, 'design/art-route.json') : undefined;
  const { anchor, bindings } = artReviewAssets(pkg, route);
  const images = [];
  for (const binding of bindings) {
    const info = await sharp(pkg.path('game', 'assets', binding.path)).metadata().catch(() => ({}));
    if (!info.width || !info.height) throw new UsageError(`asset binding ${binding.path} needs a browser image with dimensions`);
    const empty = await sharp({ create: { width: info.width, height: info.height, channels: 4, background: '#0000' } }).png().toBuffer();
    const url = `/game/assets/${binding.path.split('/').map(encodeURIComponent).join('/')}`;
    images.push({ ...binding, empty, url });
  }
  const views = reviewViews(root, manifest);
  const outcomes = plan.outcomes;
  const outcomeView = outcomes && views.find((view) => view.platform === outcomes.platform && view.locale === (outcomes.locale ?? null));
  if (outcomes && (!outcomeView || !moveCase(outcomes.success) || !moveCase(outcomes.failure) ||
      !same(outcomes.success.expect.path, outcomes.failure.expect.path))) {
    throw new UsageError(`${artPlan}: success and failure need the same state path and a declared view`);
  }
  const folder = `qa/shots/art-${randomUUID()}`;
  const capture = `${folder}/art.json`;
  const frames = {};
  const payloads = new Map();
  function save(id, image) {
    const file = `${folder}/${id}.png`;
    frames[file] = sha(image);
    payloads.set(file, image);
    return file;
  }
  const firstMove = [];
  for (const view of views) {
    const item = plan.firstMove?.[view.platform];
    if (!moveCase(item)) throw new UsageError(`${artPlan}: ${view.platform} needs a first move with a player input and state witness`);
    const run = await observeMove(ctx, view, item, plan);
    const repeat = images.length ? await observeMove(ctx, view, item, { seed: plan.seed, control: run }) : undefined;
    const noise = {};
    for (const phase of ['opening', 'contact']) if (repeat) noise[phase] = await difference(run[phase], repeat[phase]);
    const uses = [];
    for (const omit of images) {
      const ablated = await observeMove(ctx, view, item, { seed: plan.seed, omit, control: run });
      for (const phase of omit.at) {
        const pixels = await difference(run[phase], ablated[phase]);
        if (!ablated.requests || pixels <= noise[phase]) {
          throw new UsageError(`${view.platform} ${view.locale ?? ''} ${phase}: ${omit.path} made no measured visible contribution`);
        }
        uses.push({ path: omit.path, phase, pixels, noise: noise[phase] });
      }
    }
    const prefix = `${view.platform}-${view.locale ?? 'default'}`;
    firstMove.push({ ...view, case: item.id, before: run.before, after: run.after, uses,
      opening: save(`${prefix}-opening`, run.opening), contact: save(`${prefix}-contact`, run.contact) });
  }
  const results = {};
  if (outcomeView) {
    for (const [name, ending] of [['success', 'won'], ['failure', 'lost']]) {
      const run = await observeMove(ctx, outcomeView, outcomes[name], { seed: plan.seed, ending });
      results[name] = { case: outcomes[name].id, before: run.before, after: run.after, status: ending,
        shot: save(name, run.contact) };
    }
    if (!same(results.success.before, results.failure.before) || same(results.success.after, results.failure.after) ||
        frames[results.success.shot] === frames[results.failure.shot]) throw new UsageError('success and failure need the same starting state and distinct visible results');
  }
  const current = readLocal(root, 'ga.json');
  if (playableIdentity(root, current).digest !== buildDigest || checkpointRuntimeDigest(current) !== runtimeDigest) {
    throw new UsageError('playable build changed during art capture');
  }
  const record = { version: 1, buildDigest, runtimeDigest, planDigest: artPlanDigest(plan),
    routeDigest: sha(JSON.stringify(route ?? null)), anchor, firstMove, results, frames };
  await mkdir(pkg.path(folder), { recursive: true });
  for (const [file, image] of payloads) await writeFile(pkg.path(file), image);
  await writeFile(pkg.path(capture), `${JSON.stringify(record, null, 2)}\n`);
  const draft = pkg.path(folder, 'latest.json');
  await writeFile(draft, JSON.stringify({ capture }));
  await rename(draft, pkg.path(artIndex));
  return [capture, ...payloads.keys()];
}

function currentArtCapture(root, manifest, capture) {
  if (!capture && !existsSync(path.join(root, artIndex))) {
    throw new UsageError(`missing ${artIndex}: run ga shots <dir> --art`);
  }
  capture ??= readLocal(root, artIndex).capture;
  if (!artCaptureId.test(capture ?? '')) throw new UsageError('invalid art capture ID');
  const record = readLocal(root, capture);
  if (record.version !== 1 || record.buildDigest !== playableIdentity(root, manifest).digest ||
      record.runtimeDigest !== checkpointRuntimeDigest(manifest)) throw new UsageError('art capture is for an older build');
  const route = existsSync(path.join(root, 'design/art-route.json')) ? readLocal(root, 'design/art-route.json') : null;
  if (record.planDigest !== artPlanDigest(readLocal(root, artPlan)) || record.routeDigest !== sha(JSON.stringify(route))) {
    throw new UsageError('art capture is for an older plan or route');
  }
  return { capture, ...record };
}

function checkedArtFrame(root, record, file) {
  if (typeof file !== 'string' || path.posix.dirname(file) !== path.posix.dirname(record.capture) || !/^[\w-]+\.png$/u.test(path.posix.basename(file)) ||
      !lstatSync(path.join(root, file), { throwIfNoEntry: false })?.isFile() || sha(readFileSync(path.join(root, file))) !== record.frames?.[file]) {
    throw new UsageError('art evidence needs unchanged frames from the named capture');
  }
}

export function sliceArtProblems(root, manifest) {
  try {
    const slice = readLocal(root, 'design/slice-scores.json');
    const review = slice.artReview;
    if (!hasText(slice.reviewer) || /^(self|me|author|same)$/iu.test(slice.reviewer.trim()) ||
        !review || !artCaptureId.test(review.capture ?? '') || !hasText(review.object?.what) ||
        !hasText(review.success?.because) || !hasText(review.failure?.because) || same(review.success.because.trim(), review.failure.because.trim())) {
      throw new UsageError('the independent reviewer must identify the live object and explain the seen success and failure in slice-scores.json artReview');
    }
    const record = currentArtCapture(root, manifest, review.capture);
    const object = record.firstMove?.find(({ contact }) => contact === review.object.shot);
    if (!object) throw new UsageError('cite a contact frame showing the live object');
    for (const [name, status] of [['success', 'won'], ['failure', 'lost']]) {
      if (record.results?.[name]?.status !== status || review[name].shot !== record.results[name].shot) {
        throw new UsageError(`cite the ${name} result from the same art capture`);
      }
    }
    if (!same(record.results.success.before, record.results.failure.before) || same(record.results.success.after, record.results.failure.after) ||
        record.frames[review.success.shot] === record.frames[review.failure.shot]) throw new UsageError('show distinct outcomes from the same starting state');
    for (const shot of [review.object.shot, review.success.shot, review.failure.shot]) checkedArtFrame(root, record, shot);
    return [];
  } catch (error) {
    return [`${error.code === 'ENOENT' ? 'missing live art review evidence' : error.message}. Run ga shots <dir> --art with success and failure traces, then record the independent review.`];
  }
}

function motionPlanText(root) {
  const file = path.join(root, motionPlan);
  if (!existsSync(file)) throw new UsageError(`write ${motionPlan} with the decision, mistake and ending rows (see ga-animation)`);
  const text = readFileSync(file, 'utf8');
  const cells = text.split(/\r?\n/u).map((line) => line.trim().split('|').slice(1, -1).map((cell) => cell.trim()));
  for (const name of motionRows) {
    const rows = cells.filter(([id]) => id === name);
    if (rows.length !== 1 || rows[0].length !== 5 || !rows[0].every(hasText)) {
      throw new UsageError(`${motionPlan}: give the ${name} row a target, visible before and after states, and a reduced-motion equivalent`);
    }
  }
  return text;
}

export function motionPlanProblems(root) {
  try { motionPlanText(root); return []; }
  catch (error) { return [error.message]; }
}

function motionInputs(root, manifest) {
  const notes = motionPlanText(root);
  const plan = readLocal(root, artPlan);
  const { outcomes, motion, seed } = plan;
  const view = reviewViews(root, manifest).find(({ platform, locale }) =>
    platform === outcomes?.platform && locale === (outcomes?.locale ?? null));
  const accept = motion?.accept ?? plan.firstMove?.[view?.platform];
  const reject = motion?.reject;
  if (!view || !gamePlatforms(manifest).includes(view.platform) || !Number.isSafeInteger(seed) ||
      !moveCase(accept) || !moveCase(reject) || !moveCase(outcomes.success) || !moveCase(outcomes.failure) ||
      !Object.hasOwn(reject.expect, 'equals') || same(accept.events, reject.events)) {
    throw new UsageError(`${artPlan}: choose one declared outcome view, success and failure traces, and distinct motion accept and reject inputs. The rejection needs an explicit state value.`);
  }
  return { view, seed, accept, reject, outcomes, digest: sha(JSON.stringify([notes, plan])) };
}

const motionFolder = (revision) => `production/evidence/greybox-${revision}`;

function readMotionEvidence(root, revision) {
  if (!/^[a-f0-9]{64}$/u.test(revision ?? '')) throw new UsageError('invalid motion evidence revision');
  const folder = motionFolder(revision);
  const bytes = readFileSync(path.join(root, folder, 'motion.json'));
  const record = JSON.parse(bytes);
  if (sha(bytes) !== revision || record.version !== 1) throw new UsageError('motion evidence changed');
  for (const name of motionFiles) {
    const file = path.join(root, folder, name);
    if (!lstatSync(file, { throwIfNoEntry: false })?.isFile() ||
        sha(readFileSync(file)) !== record.frames?.[name]) throw new UsageError(`motion frame ${name} is missing or changed`);
  }
  if (record.handoff) checkHandoffFrames(root, revision, record.handoff);
  return record;
}

export function greyboxMotionProblems(root, manifest, decision) {
  try {
    const record = readMotionEvidence(root, decision.revision);
    if (record.inputsDigest === motionInputs(root, manifest).digest &&
        record.artCapture === decision.artCapture && record.buildDigest === decision.buildDigest &&
        record.runtimeDigest === decision.runtimeDigest) return [];
  } catch (error) {
    if (error.code !== 'ENOENT') return [`the playable build approval is for an older build or motion review: ${error.message}`];
  }
  return ['the playable build approval is for an older build or motion review: open ga checkpoint <dir> greybox again'];
}

async function captureGreyboxMotion(evidence, base) {
  const { manifest, motion, root } = evidence;
  const { view, seed, accept, reject, outcomes } = motion;
  const browser = await openBrowser(undefined, { manifest });
  const ctx = { browser, base, pkg: { manifest } };
  const normal = { seed, motion: true, exported: true, reducedMotion: 'no-preference' };
  const reduced = { ...normal, reducedMotion: 'reduce' };
  try {
    const accepted = await observeMove(ctx, view, accept, normal);
    const idle = await observeMove(ctx, view, accept, { ...normal, idleMs: accepted.elapsedMs });
    if (!same(accepted.before, idle.before) || same(accepted.after, idle.after) || sha(accepted.contact) === sha(idle.contact)) {
      throw new UsageError(`${accept.id}: the accepted action needs a different state and frame from no input`);
    }
    const rejected = await observeMove(ctx, view, reject, { ...normal, reject: true });
    if ([idle.contact, accepted.contact].some((image) => sha(image) === sha(rejected.contact))) {
      throw new UsageError(`${reject.id}: the rejection needs a visible response distinct from no input and acceptance`);
    }
    const alternate = await observeMove(ctx, view, accept, { ...reduced, control: accepted });
    const win = await observeMove(ctx, view, outcomes.success, { ...normal, ending: 'won', retry: evidence.strictHandoff });
    const loss = await observeMove(ctx, view, outcomes.failure, { ...normal, ending: 'lost' });
    if (!same(win.before, loss.before) || same(win.after, loss.after) || sha(win.contact) === sha(loss.contact)) {
      throw new UsageError('the winning and losing endings must start together and show distinct results');
    }
    const images = [idle.contact, accepted.contact, rejected.contact, alternate.contact,
      win.endFrames[0].image, win.contact, win.endFrames.at(-1).image,
      loss.endFrames[0].image, loss.contact, loss.endFrames.at(-1).image];
    for (const { endFrames } of [win, loss]) {
      const delay = endFrames.map(({ at }, i) => i === endFrames.length - 1 ? 500 : endFrames[i + 1].at - at);
      images.push(await sharp(endFrames.map(({ image }) => image), { join: { animated: true } })
        .webp({ delay, loop: 1, lossless: true }).toBuffer());
    }
    if (win.retryFrame) saveResultWitness(evidence.handoff, evidence.handoffImages, view, outcomes.success, win);
    const observation = ({ before, after, elapsedMs, cue }) => ({ before, after, elapsedMs, cue });
    const record = { version: 1, checkpointDigest: evidence.revision, inputsDigest: motion.digest,
      buildDigest: evidence.buildDigest, runtimeDigest: evidence.runtimeDigest, artCapture: evidence.artCapture,
      handoff: evidence.handoff, url: accepted.url, seed, view, cases: { noInput: observation(idle), accept: observation(accepted), reject: observation(rejected),
        reduced: observation(alternate), win: { ...observation(win), status: 'won' }, loss: { ...observation(loss), status: 'lost' } },
      frames: Object.fromEntries(motionFiles.map((name, i) => [name, sha(images[i])])) };
    const bytes = `${JSON.stringify(record, null, 2)}\n`;
    const revision = sha(bytes);
    const folder = motionFolder(revision);
    await ensureEvidenceDirectory(root, folder);
    await Promise.all(motionFiles.map((name, i) => writeFile(path.join(root, folder, name), images[i])));
    await saveHandoffFrames(root, revision, evidence.handoffImages);
    const capture = `${folder}/motion.json`;
    await writeFile(path.join(root, capture), bytes);
    return { revision, motionCapture: capture };
  } finally { await browser.close(); }
}

async function reviewImage(root, parts, label) {
  const { handle, size } = await openPackageFile(root, parts);
  let image;
  try {
    if (size > imageLimit) throw new UsageError(`${label} exceeds the 64 MiB image limit`);
    const buffer = Buffer.alloc(size + 1);
    let offset = 0;
    while (offset < buffer.length) {
      const { bytesRead } = await handle.read(buffer, offset, buffer.length - offset, offset);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    if (offset !== size) throw new UsageError(`${label} changed while reading`);
    image = buffer.subarray(0, offset);
  } finally {
    await handle.close();
  }
  const info = await sharp(image).metadata().catch(() => ({}));
  if (!['png', 'jpeg', 'webp'].includes(info.format)) {
    throw new UsageError(`${label} must be a PNG, JPEG or WebP image`);
  }
  return { image, ...info };
}

async function stillImage(root, source) {
  const info = await reviewImage(root, source.split('/'), 'style mock-up').catch((error) => {
    if (error.code === 'ENOENT') {
      throw new UsageError(`Style mock-up is missing: ${source} (paths are read from the game folder). Supply --still <image> or --target-set <json>.`);
    }
    throw error;
  });
  if (info.width <= 1 || info.height <= 1) throw new UsageError('style mock-up must show the proposed look; a one-pixel edge cannot be reviewed');
  const visible = await sharp(info.image).flatten({ background: '#f5f1e8' }).toBuffer();
  const { channels } = await sharp(visible).stats();
  if (channels.every(({ min, max }) => min === max)) {
    throw new UsageError(`style mock-up is blank: ${source}`);
  }
  return info;
}

async function feedbackImage(root, source) {
  const file = path.resolve(root, source);
  const relative = path.relative(root, file);
  const label = `feedback screenshot ${source}`;
  try {
    if (!path.isAbsolute(relative) && relative && relative.split(path.sep)[0] !== '..') {
      try { return await reviewImage(root, relative.split(path.sep), label); }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
    const fromCwd = path.resolve(source);
    return await reviewImage(await realpath(path.dirname(fromCwd)), [path.basename(fromCwd)], label);
  } catch (error) {
    if (error.code === 'ENOENT') throw new UsageError(`${label} is missing (looked in the game folder and working directory)`);
    throw error;
  }
}

async function targetSet(root, source, optional, manifest, locales) {
  const entries = await packageJSON(root, source).catch((error) => {
    if (optional && error.code === 'ENOENT') return undefined;
    if (error.code === 'ENOENT') throw new UsageError(`Style target set is missing: ${source}.`);
    throw error;
  });
  const targetViews = gamePlatforms(manifest).flatMap((platform) => {
    const { width, height } = platformViewport(manifest, platform);
    return locales.map((locale) => ({ width, height, locale }));
  });
  const valid = Array.isArray(entries) && entries.length === targetViews.length &&
    new Set(entries.map((entry) => entry?.path)).size === targetViews.length;
  if (entries === undefined) return;
  if (!valid) throw new UsageError(`style review needs ${targetViews.length} distinct image paths`);
  const images = [];
  for (const view of targetViews) {
    const { width, height, locale } = view;
    const entry = entries.find((row) => row?.width === width && row.height === height && row.locale === locale);
    const label = `${width}×${height} · ${locale}`;
    if (!hasText(entry?.path)) throw new UsageError(`style review needs a ${label} image`);
    const info = await stillImage(root, entry.path);
    if (info.width !== width || info.height !== height) {
      throw new UsageError(`${entry.path} must be ${width}×${height} pixels`);
    }
    images.push({ ...view, path: entry.path, label, name: `target-${width}x${height}-${locale}.${info.format}`,
      sha256: createHash('sha256').update(info.image).digest('hex'), image: info.image });
  }
  return images;
}

async function checkpointEvidence(dir, stage, { still, 'target-set': set, 'art-capture': capture, quality = false } = {}) {
  if (!Object.hasOwn(copy, stage)) throw new UsageError(checkpointUsage);
  if (quality && stage !== 'greybox') throw new UsageError('--quality is only for the greybox evidence capture');
  if (still !== undefined && (stage !== 'target' || !hasText(still))) {
    throw new UsageError('--still needs a package-relative image path and is only for the style review');
  }
  if (set !== undefined && (stage !== 'target' || still !== undefined || !hasText(set))) {
    throw new UsageError('--target-set needs a package-relative JSON path and is only for the style review without --still');
  }
  if (capture !== undefined && (stage !== 'target' || !artCaptureId.test(capture))) throw new UsageError('--art-capture needs a ga shots --art ID and is only for style');
  const root = await realpath(dir);
  // A still given relative to the current folder is accepted when it lies inside the package.
  if (hasText(still) && !path.isAbsolute(still) && !existsSync(path.join(root, still))) {
    const fromHere = path.resolve(still);
    const inside = path.relative(root, fromHere);
    if (existsSync(fromHere) && inside && !inside.startsWith('..') && !path.isAbsolute(inside)) still = inside.split(path.sep).join('/');
  }
  if (stage === 'target' && still === undefined && set === undefined && !existsSync(path.join(root, stillPath))) {
    try { still = JSON.parse(readFileSync(path.join(root, shownStill), 'utf8')).still; } catch { still = undefined; }
  }
  const manifest = await packageJSON(root, 'ga.json');
  // A game started with ga start speaks the person's language on its review pages.
  let flow;
  try { flow = JSON.parse(readFileSync(path.join(root, 'production', 'flow.json'), 'utf8')); } catch { flow = undefined; }
  if (flow && flow.version !== 9) throw new UsageError('This flow version is no longer supported. Start a new v9 project.');
  const lang = flow?.lang;
  if (quality && (!flow || flow.creationMode === 'native')) throw new UsageError('--quality needs a guided flow');
  if (![manifest?.id, manifest?.title, manifest?.version].every(hasText)) {
    throw new UsageError('ga.json needs id, title and version for owner review');
  }

  const options = [...manifestOptionsProblems(manifest), ...declaredLocaleProblems(manifest.i18n)];
  if (options.length) throw new UsageError(options[0]);
  const languages = localeConfig(root, manifest);
  const base = [manifest.id, manifest.title, manifest.version, stage];
  const hash = (source) => createHash('sha256').update(JSON.stringify([...base, source]));
  // A concept still can be reviewed before a playable entry has been declared.
  // Declaring an entry or supplying a capture requires the live evidence path.
  const playableReview = stage === 'target' && (capture !== undefined || (flow && manifest.entry !== undefined));
  if (stage === 'greybox' || playableReview) {
    const entry = manifest.entry;
    if (typeof entry !== 'string' || !entry.endsWith('.html')) {
      throw new UsageError('playable review needs an HTML entry inside the playable directory');
    }
    const scope = playableScope(entry);
    const { digest } = playableIdentity(root, manifest);
    const round = flow?.mode === 'polish' ? flow.round : undefined;
    // Supply the public declaration used by the exported game without serving project files.
    const runtimeManifest = previewRuntime(manifest);
    const runtimeDigest = checkpointRuntimeDigest(manifest);
    const strictHandoff = Boolean(flow);
    const kickoff = existsSync(path.join(root, 'design/kickoff.json')) ? readLocal(root, 'design/kickoff.json') : undefined;
    const firstPlay = Boolean(flow) && flow.creationMode !== 'native' && stage === 'greybox' && !quality;
    const runtime = { root, stage, entry, manifest, runtimeManifest, runtimeDigest, languages, scope, lang, firstPlay,
      buildDigest: digest, round, primaryDevice: kickoff?.chosen?.primaryDevice ?? gamePlatforms(manifest)[0], strictHandoff };
    if (playableReview) {
      if (set !== undefined) throw new UsageError('playable style needs the key art and ga shots --art frames');
      const evidence = currentArtCapture(root, manifest, capture);
      const source = still ?? (evidence.anchor && `game/assets/${evidence.anchor}`) ?? stillPath;
      if (evidence.anchor && source !== `game/assets/${evidence.anchor}`) throw new UsageError('show the approved route’s ledger key-art anchor beside the playable frames');
      const { image, format, width, height } = await stillImage(root, source);
      if (Object.values(evidence.frames).includes(sha(image))) throw new UsageError('show the key art alongside the captured playable frames');
      const keyArt = { image, name: `target.${format}`, label: lang === 'zh-CN' ? '主视觉' : 'Key art',
        role: 'key-art', width, height, format, sha256: sha(image) };
      const shots = [];
      const views = [];
      for (const view of reviewViews(root, manifest)) {
        const row = evidence.firstMove?.find((item) => item.platform === view.platform && item.locale === view.locale);
        if (!row || same(row.before, row.after)) throw new UsageError(`capture the live first move on ${view.platform} (${view.locale ?? 'default'})`);
        for (const [phase, en, zh] of [['opening', 'Ready to move', '行动前'], ['contact', 'First move landed', '首次操作后']]) {
          const file = row[phase];
          checkedArtFrame(root, evidence, file);
          const frame = await stillImage(root, file);
          if (frame.width !== view.width || frame.height !== view.height || sha(frame.image) !== evidence.frames[file]) {
            throw new UsageError(`capture ${file} at ${view.width}×${view.height}`);
          }
          const name = path.posix.basename(file);
          const label = `${lang === 'zh-CN' ? `游戏画面 · ${zh}` : `In-game · ${en}`} · ${view.width}×${view.height}${view.locale ? ` · ${view.locale}` : ''}`;
          shots.push({ image: frame.image, name, label, locale: view.locale, phase });
          views.push({ ...view, phase, path: file, sha256: evidence.frames[file] });
        }
      }
      const primary = languages.locales.includes(lang) ? lang : languages.default ?? null;
      const priority = ({ phase, locale }) => (phase === 'contact' ? 0 : 2) + (locale === primary ? 0 : 1);
      const images = [keyArt, ...shots.sort((a, b) => priority(a) - priority(b))];
      const revision = hash(source).update(image).update(digest).update(runtimeDigest).update(evidence.capture).update(JSON.stringify(views)).digest('hex');
      const { image: _bytes, ...keyArtInfo } = keyArt;
      return { ...runtime, source, images, views, keyArt: keyArtInfo, artCapture: evidence.capture, plan: readLocal(root, artPlan), revision };
    }
    const source = entry;
    const revision = hash(source).update(digest).update(runtimeDigest);
    if (round !== undefined) revision.update(`polish round ${round}`);
    if (existsSync(path.join(root, artPlan))) {
      runtime.plan = readLocal(root, artPlan);
      if (runtime.plan.version !== 1 || !Number.isSafeInteger(runtime.plan.seed)) {
        throw new UsageError(`${artPlan}: use version 1 and record an integer seed`);
      }
      revision.update(sha(JSON.stringify(runtime.plan)));
    }
    let review;
    try { review = readLocal(root, 'design/slice-scores.json').artReview; } catch { /* A standalone preview may lack a review. */ }
    if (!firstPlay && flow) {
      const problems = sliceArtProblems(root, manifest);
      if (problems.length) throw new UsageError(problems[0]);
      revision.update(JSON.stringify(review));
      runtime.artCapture = review.capture;
      runtime.motion = motionInputs(root, manifest);
      revision.update(runtime.motion.digest);
    }
    if (flow) {
      const { firstPlayableProblems, greyboxReviewProblems, inspectEnvironment } = await import('./flow.mjs');
      if (firstPlay) {
        const [problem] = firstPlayableProblems(root);
        if (problem) throw new UsageError(problem);
      }
      const environment = !firstPlay ? inspectEnvironment(root, { flow }) : undefined;
      if (environment?.required && environment.problems.length) throw new UsageError(environment.problems[0]);
      if (environment?.required) {
        runtime.environmentDigest = environment.digest;
        revision.update(runtime.environmentDigest);
      }
      const measuredExperience = !firstPlay && await guidedExperience({ pkg: { root, manifest },
        experienceProfile: strictHandoff ? { device: runtime.primaryDevice } : undefined });
      const [problem] = greyboxReviewProblems(root, flow, { checkpoint: true, measuredExperience, environment, quality });
      if (problem) throw new UsageError(problem);
    }
    if (strictHandoff && !firstPlay) {
      runtime.experienceDigest = sha(readFileSync(path.join(root, 'qa/play-experience.json')));
      revision.update(runtime.experienceDigest);
    }
    return { ...runtime, source, revision: revision.digest('hex') };
  }
  if (still === undefined) {
    const source = set ?? targetSetPath;
    const images = await targetSet(root, source, set === undefined, manifest, languages.locales.length ? languages.locales : PORTFOLIO_LOCALES);
    if (images) {
      const views = images.map(({ locale, width, height, path, name, sha256 }) => ({ locale, width, height, path, name, sha256 }));
      return { root, stage, source, manifest, images, views, lang,
        revision: hash(source).update(JSON.stringify(views)).digest('hex') };
    }
  }
  const source = still ?? stillPath;
  const { image, format, width, height } = await stillImage(root, source);
  const label = lang === 'zh-CN' ? '风格样图' : 'Style mock-up';
  return { root, stage, source, manifest, lang, images: [{ image, name: `target.${format}`, label }],
    keyArt: { role: 'mock-up', width, height, format, sha256: sha(image) },
    revision: hash(source).update(image).digest('hex') };
}

function playLocales(evidence) {
  const locales = evidence.languages?.locales.length ? [...evidence.languages.locales] : [undefined];
  const preferred = evidence.lang ?? evidence.languages?.default;
  if (preferred && locales.includes(preferred)) locales.sort((a, b) => (b === preferred) - (a === preferred));
  return locales;
}

const handoffFolder = (revision) => `production/evidence/handoff-${revision}`;
const handoffFile = (revision) => `${handoffFolder(revision)}/handoff.json`;

function checkHandoffFrames(root, revision, handoff) {
  const frames = handoff.views.flatMap(({ frames }) => frames);
  if (handoff.retry) frames.push(handoff.retry);
  if (handoff.result) frames.push(handoff.result);
  for (const { frame, sha256 } of frames) {
    if (!/^(?:view-\d+-(?:ready|opening|contact)|retry|first-result)\.png$/u.test(frame)) throw new UsageError('invalid handoff frame');
    const file = path.join(root, handoffFolder(revision), frame);
    if (!lstatSync(file, { throwIfNoEntry: false })?.isFile() || sha(readFileSync(file)) !== sha256) {
      throw new UsageError(`handoff frame ${frame} is missing or changed`);
    }
  }
}

/** Keep a first-play decision bound to its saved, measured player route. */
export function firstPlayHandoffProblems(root, decision) {
  try {
    const revision = decision?.revision;
    if (!/^[a-f0-9]{64}$/u.test(revision ?? '') || decision.handoffCapture !== handoffFile(revision)) {
      throw new UsageError('missing first-play handoff capture');
    }
    const file = path.join(root, decision.handoffCapture);
    if (!lstatSync(file, { throwIfNoEntry: false })?.isFile()) throw new UsageError('missing handoff record');
    const bytes = readFileSync(file);
    const handoff = JSON.parse(bytes);
    if (sha(bytes) !== revision || handoff.version !== 1 || !handoff.views?.length ||
        !handoff.result || !handoff.retry) throw new UsageError('first-play handoff record is incomplete or changed');
    checkHandoffFrames(root, revision, handoff);
    return [];
  } catch (error) {
    return [`request review for this revision: ${error.message}; reopen ga checkpoint <dir> greybox`];
  }
}

function saveResultWitness(handoff, images, view, item, move) {
  handoff.result = { view, url: move.url, action: item.id, status: 'won', cue: move.cue,
    after: move.after, frame: 'first-result.png', sha256: sha(move.contact) };
  handoff.retry = { view, url: move.url, status: 'playing', sha256: sha(move.retryFrame), frame: 'retry.png' };
  images.set(handoff.result.frame, move.contact);
  images.set(handoff.retry.frame, move.retryFrame);
}

async function saveHandoffFrames(root, revision, images) {
  const folder = path.join(root, handoffFolder(revision));
  await ensureEvidenceDirectory(root, handoffFolder(revision));
  await Promise.all([...images].map(([name, bytes]) => writeFile(path.join(folder, name), bytes)));
}

async function ensureEvidenceDirectory(root, directory) {
  let folder = root;
  for (const segment of directory.split('/')) {
    folder = path.join(folder, segment);
    await mkdir(folder).catch((error) => {
      if (error.code !== 'EEXIST') throw error;
    });
    if (!(await lstat(folder)).isDirectory()) throw new UsageError(`${directory} needs a real evidence directory`);
  }
}

async function checkFrozenRoute(evidence, base, route) {
  const { manifest, seed, plan, primaryDevice } = evidence;
  const load = async (url, phase) => {
    try {
      return await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(BROWSER_READY_MS) });
    } catch (error) {
      const startup = route.kind === 'private' ? 'separate-device preview unavailable' : 'local preview startup';
      throw new UsageError(`${startup} · ${phase} · ${primaryDevice}, seed ${seed ?? 'default'}: ${error.cause?.message ?? error.message}`,
        { cause: error });
    }
  };
  const manifestURL = new URL('/ga.json', base);
  const declaration = await load(manifestURL, 'frozen runtime declaration');
  const exported = declaration.ok && await declaration.json();
  if (!exported || !same(exported, evidence.runtimeManifest) || checkpointRuntimeDigest(exported) !== evidence.runtimeDigest) {
    throw new UsageError(`frozen runtime declaration differs at ${manifestURL.pathname} (HTTP ${declaration.status})`);
  }
  const platforms = gamePlatforms(manifest);
  if (!platforms.includes(primaryDevice)) throw new UsageError(`requested ${primaryDevice} is missing from ga.json platforms`);
  const views = platforms.flatMap((platform) => (platform === 'tablet' ? Object.values(tabletViewports(manifest))
    : [platformViewport(manifest, platform)]).map((viewport) => ({ platform, ...viewport })));
  const browser = await openBrowser(undefined, { manifest });
  const images = new Map();
  const rows = [];
  const handoff = { route, primaryDevice, seed, views: rows };
  try {
    for (const locale of playLocales(evidence)) {
      const url = gameEntryURL(base, manifest.entry, { seed, lang: locale });
      const entry = await load(url, 'frozen entry');
      if (!entry.ok || sha(Buffer.from(await entry.arrayBuffer())) !== evidence.entryDigest) {
        throw new UsageError(`frozen entry differs on ${route.kind} route (HTTP ${entry.status})`);
      }
      for (const view of views) {
        const item = plan?.firstMove?.[view.platform];
        if (plan && !moveCase(item)) throw new UsageError(`${artPlan}: record a physical first move for ${view.platform}`);
        const move = await observeMove({ pkg: { manifest }, browser, base }, { ...view, locale }, item, { seed, exported: true });
        const frames = ['ready', 'opening', 'contact'].filter((key) => move[key]).map((key) => {
          const frame = `view-${rows.length}-${key}.png`;
          images.set(frame, move[key]);
          return { frame, sha256: sha(move[key]) };
        });
        rows.push({ ...view, locale, url, attempts: move.attempts, frames, ...(item && {
          start: move.start, action: item.id, gestures: item.events, cue: move.cue, before: move.before, after: move.after,
          cueFrame: frames.at(-1).frame,
          input: view.platform !== 'desktop' ? 'touch' : item.events.at(-1).kind,
        }) });
      }
    }
    if (evidence.stage === 'greybox' && !evidence.motion && plan?.outcomes) {
      const { platform, locale, success } = plan.outcomes;
      const view = views.find((row) => row.platform === platform);
      if (!view || !playLocales(evidence).includes(locale ?? undefined) || !moveCase(success)) {
        throw new UsageError(`${artPlan}: use a declared result profile, locale and live success route`);
      }
      const resultView = { ...view, locale: locale ?? undefined };
      const move = await observeMove({ pkg: { manifest }, browser, base }, resultView, success,
        { seed, ending: 'won', exported: true, retry: true });
      saveResultWitness(handoff, images, resultView, success, move);
    }
  } finally { await browser.close(); }
  return { evidence: handoff, images };
}

function reviewPage(evidence, route) {
  const { stage, manifest, images, revision } = evidence;
  const words = copy[stage];
  const chinese = evidence.lang === 'zh-CN';
  const locales = playLocales(evidence);
  const links = evidence.scope ? locales.map((lang) => {
    const label = lang === 'zh-CN' ? '简体中文试玩' : lang === 'en' ? 'Play in English' : lang
      ? new Intl.DisplayNames([lang], { type: 'language' }).of(lang) : 'Play the game';
    const seed = evidence.seed;
    const url = gameEntryURL('..', evidence.entry, { seed, lang });
    return `<a href="${escape(url)}"${lang ? ` lang="${lang}"` : ''}>${escape(label)}</a>`;
  }).join('') : '';
  const title = escape(evidence.lang === "zh-CN" && typeof manifest.titleZh === "string" && manifest.titleZh.trim() ? manifest.titleZh : manifest.title);
  const stills = images?.map(({ name, label }) => `<figure>
    ${label ? `<figcaption>${escape(label)}</figcaption>` : ''}
    <a class="still" href="./${name}"><img src="./${name}" alt="${escape(label ?? 'Open the full-size style mock-up / 查看原尺寸的画面样图')}"></a>
  </figure>`).join('');
  return `<!doctype html>
<html lang="${chinese ? 'zh-CN' : 'en'}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${title} | ${chinese ? words.headingZh : words.heading}</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; background: #f5f1e8; color: #282a24; font: 1rem/1.55 system-ui, sans-serif; }
  main { max-width: 76rem; margin: auto; padding: clamp(1rem, 3vw, 2.25rem); }
  header { border-bottom: 3px solid #3f503f; padding-bottom: 0.7rem; }
  h1 { margin: 0; font-size: clamp(1.7rem, 5vw, 3rem); line-height: 1.15; overflow-wrap: anywhere; }
  h2 { margin: 0 0 0.3rem; font-size: 1.15rem; }
  .context { margin: 1rem 0; }
  p { max-width: 65ch; margin: 0.25rem 0; }
  img { display: block; width: 100%; max-height: 66vh; object-fit: contain; background: #dfdacd; }
  nav { display: flex; flex-wrap: wrap; gap: 0.65rem; margin: 1.25rem 0; }
  nav a { color: #fff; background: #3f503f; padding: 0.65em 1em; border-radius: 0.25rem; }
  .still { display: block; }
  .stills { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 23rem), 1fr)); gap: 1rem; }
  figure { margin: 0; }
  a:focus-visible { outline: 3px solid #835423; outline-offset: 3px; }
  footer { margin-top: 1rem; border-top: 1px solid #aaa496; padding-top: 0.7rem; color: #56584d; }
  code { overflow-wrap: anywhere; }
</style>
<main>
  <header><h1>${title}</h1></header>
  <section class="context">
    ${evidence.lang === 'en' ? `<h2>${words.heading}</h2>
    <p>${words.description}</p>` : evidence.lang === 'zh-CN' ? `<h2 lang="zh-CN">${words.headingZh}</h2>
    <p lang="zh-CN">${words.descriptionZh}</p>` : `<h2><span lang="zh-CN">${words.headingZh}</span> / ${words.heading}</h2>
    <p lang="zh-CN">${words.descriptionZh}</p>
    <p>${words.description}</p>`}
  </section>
  ${stills ? `<section class="stills">${stills}</section>` : ''}
  ${links ? `<nav aria-label="${chinese ? '选择试玩语言' : 'Play in your language'}">${links}</nav>` : ''}
  <p>${escape(describePreview(route, evidence.lang))}</p>
  <footer>
    ${evidence.lang === 'en' ? '' : '<p><span lang="zh-CN">请告诉制作者是否可以继续，以及你希望改哪一处。</span></p>'}
    ${evidence.lang === 'zh-CN' ? '' : '<p>Tell the builder whether to continue and what you would change.</p>'}
    <code aria-label="Revision">${revision}</code>
  </footer>
</main>`;
}

export function openProvisionalPreview(root, { buildDigest, runtimeDigest }) {
  if (!buildDigest || !runtimeDigest) throw new UsageError('provisional preview needs the verified build and runtime digests');
  return openPlayablePreview(root, { buildDigest, runtimeDigest, stage: 'provisional' });
}

export async function openCheckpoint(dir, stage, options = {}) {
  const evidence = await checkpointEvidence(dir, stage, options);
  const temp = await mkdtemp(path.join(os.tmpdir(), 'ga-checkpoint-'));
  const pageDir = path.join(temp, 'review');
  const snapshot = path.join(temp, 'play');
  let server, forwarding;
  const close = async () => {
    try { await forwarding?.close?.(); }
    finally {
      try { await server?.close(); }
      finally { await rm(temp, { recursive: true, force: true }); }
    }
  };
  try {
    await mkdir(pageDir);
    if (evidence.images) {
      await Promise.all(evidence.images.map(({ name, image }) => writeFile(path.join(pageDir, name), image)));
    }
    const device = options.device ?? evidence.primaryDevice ?? 'desktop';
    if (evidence.strictHandoff && device !== evidence.primaryDevice) {
      throw new UsageError(`the requested device is ${evidence.primaryDevice} in design/kickoff.json`);
    }
    evidence.primaryDevice = device;
    evidence.seed = evidence.plan?.seed;
    await freezePlayable(evidence, snapshot);
    server = await serveScopedPreview(snapshot, { scope: evidence.scope, reviewDir: pageDir });
    const locale = evidence.scope ? playLocales(evidence)[0] : (evidence.lang ?? 'en');
    const playPath = evidence.scope && gameEntryURL('', evidence.entry, { seed: evidence.seed, lang: locale });
    forwarding = await previewRoute(server, { stage, revision: evidence.revision, device,
      separateDevice: options['separate-device'] === true || device !== 'desktop', reviewPath, ...(playPath && { playPath }) });
    const { origin, route } = forwarding;
    if (evidence.scope) {
      evidence.entryDigest = sha(await readFile(path.join(snapshot, evidence.entry)));
      const handoff = await checkFrozenRoute(evidence, origin, route);
      evidence.handoff = handoff.evidence;
      evidence.handoffImages = handoff.images;
    }
    const motion = evidence.motion && await captureGreyboxMotion(evidence, origin);
    if (motion) Object.assign(evidence, motion);
    if (evidence.handoff && !motion) {
      const receipt = { version: 1, checkpointDigest: evidence.revision, ...evidence.handoff };
      const bytes = `${JSON.stringify(receipt, null, 2)}\n`;
      evidence.revision = sha(bytes);
      await saveHandoffFrames(evidence.root, evidence.revision, evidence.handoffImages);
      evidence.handoffCapture = handoffFile(evidence.revision);
      await writeFile(path.join(evidence.root, evidence.handoffCapture), bytes);
    }
    const html = reviewPage(evidence, route);
    await writeFile(path.join(pageDir, 'index.html'), html);
    if (route.kind === 'private') {
      const response = await fetch(origin + reviewPath, { redirect: 'error', signal: AbortSignal.timeout(BROWSER_READY_MS) });
      if (!response.ok || await response.text() !== html) throw new UsageError(`private review page did not open on its exported route (HTTP ${response.status})`);
    }
    if (options.quality) {
      await ensureEvidenceDirectory(evidence.root, 'qa');
      await writeFile(path.join(evidence.root, 'qa/quality-review.json'), JSON.stringify({ version: 1,
        revision: evidence.revision, buildDigest: evidence.buildDigest, runtimeDigest: evidence.runtimeDigest,
        artCapture: evidence.artCapture, motionCapture: evidence.motionCapture,
        ...(evidence.round !== undefined && { round: evidence.round }), at: new Date().toISOString() }) + '\n');
    }
    if (stage === 'target' && options.still !== undefined) {
      await ensureEvidenceDirectory(evidence.root, 'production/evidence');
      await writeFile(path.join(evidence.root, shownStill), `${JSON.stringify({ still: evidence.source })}\n`);
    }
    return { stage, revision: evidence.revision, source: evidence.source,
      ...previewOutput({ server, ...forwarding, pathname: reviewPath, locale, buildDigest: evidence.buildDigest }),
      ...(playPath && { playUrl: origin + playPath }),
      ...(evidence.artCapture && { artCapture: evidence.artCapture }),
      ...(evidence.motionCapture && { motionCapture: evidence.motionCapture }),
      ...(evidence.handoffCapture && { handoffCapture: evidence.handoffCapture }),
      route, reachability: describePreview(route, evidence.lang),
      ...(evidence.keyArt && { keyArt: evidence.keyArt }),
      ...(evidence.views && { views: evidence.views }), close };
  } catch (error) {
    await close().catch(() => {});
    throw error;
  }
}

export async function recordCheckpoint(dir, stage, { revision, verdict, note, shot = [], ...options } = {}) {
  if (options.quality) throw new UsageError('--quality captures verification evidence and cannot record an owner verdict');
  if (!['approve', 'revise'].includes(verdict) || !hasText(note) || !/^[a-f0-9]{64}$/.test(revision ?? '')) {
    throw new UsageError('record with --revision <review revision> --verdict approve|revise --note <owner’s exact words>');
  }
  if (shot.length && verdict !== 'revise') throw new UsageError('--shot is only for --verdict revise');
  const delegated = /^(?:你定|您定|你决定|你来定|听你的|you decide|up to you)[.!。！\s]*$/iu.test(note.trim());
  const flowFile = path.join(dir, 'production/flow.json');
  if (delegated && existsSync(flowFile)) {
    let kickoff, requirements;
    try { kickoff = readLocal(dir, 'design/kickoff.json'); requirements = readLocal(dir, 'requirements.json'); } catch { /* Missing delegation is not consent. */ }
    const permitted = stage === 'target' ? ['style', 'all'] : ['all'];
    const words = requirements?.userWords;
    const quoted = typeof words === 'string' && hasText(kickoff?.delegationAnswer) &&
      (words.split(/\r?\n/u).includes(kickoff.delegationAnswer) || words.endsWith(`\n${kickoff.delegationAnswer}`));
    if (!permitted.includes(kickoff?.delegation) || !hasText(kickoff.delegationAnswer) ||
        !quoted) {
      throw new UsageError('This checkpoint was not explicitly delegated at kickoff. Record the owner’s actual review, or their explicit delegation scope and exact words in kickoff.delegation/delegationAnswer and requirements.userWords.');
    }
  }
  const evidence = await checkpointEvidence(dir, stage, options);
  let handoff;
  if (evidence.motion) {
    let receipt;
    try { receipt = readMotionEvidence(evidence.root, revision); }
    catch (error) {
      throw new UsageError(error.code === 'ENOENT'
        ? 'missing motion evidence for that revision. Open ga checkpoint <dir> greybox first.'
        : `${error.message}. Open ga checkpoint <dir> greybox again.`);
    }
    if (receipt.checkpointDigest !== evidence.revision) {
      throw new UsageError('review revision differs from the current evidence. Open a new checkpoint first.');
    }
    evidence.motionCapture = `${motionFolder(revision)}/motion.json`;
    handoff = receipt.handoff;
  } else if (evidence.scope) {
    try {
      const bytes = await readFile(path.join(evidence.root, handoffFile(revision)));
      handoff = JSON.parse(bytes);
      if (sha(bytes) !== revision || handoff.checkpointDigest !== evidence.revision) throw new UsageError('stale handoff evidence');
      checkHandoffFrames(evidence.root, revision, handoff);
    } catch (error) {
      throw new UsageError(`review revision differs from the current evidence. Open a new checkpoint first. ${error.code === 'ENOENT' ? '' : error.message}`.trim());
    }
    evidence.handoffCapture = handoffFile(revision);
  } else if (evidence.revision !== revision) {
    throw new UsageError('review revision differs from the current evidence. Open a new checkpoint first.');
  }
  const production = path.join(evidence.root, 'production');
  await mkdir(production, { recursive: true });
  if (!(await lstat(production)).isDirectory()) throw new UsageError('production must be a real directory');
  const report = path.join(production, ledgerName);
  const lock = report + '.lock';
  await mkdir(lock).catch((error) => {
    if (error.code === 'EEXIST') throw new UsageError('another checkpoint write holds production/checkpoints.json.lock');
    throw error;
  });
  const draft = path.join(lock, randomUUID() + '.json');
  const written = [];
  try {
    let ledger = { version: 1, game: evidence.manifest.id, decisions: [] };
    const existing = await lstat(report).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
    });
    if (existing) {
      if (!existing.isFile()) throw new UsageError('production/checkpoints.json must be a regular file');
      ledger = JSON.parse(await readFile(report, 'utf8'));
      if (ledger?.version !== 1 || ledger.game !== evidence.manifest.id || !Array.isArray(ledger.decisions)) {
        throw new UsageError('production/checkpoints.json has an unexpected format or game id');
      }
    }
    const last = ledger.decisions.findLast((item) => item.stage === stage && item.round === evidence.round);
    if (stage === 'greybox' && verdict === 'approve' && last?.verdict === 'revise' && last.buildDigest === evidence.buildDigest &&
        (!last.runtimeDigest || last.runtimeDigest === evidence.runtimeDigest)) {
      throw new UsageError('the owner asked for changes to this build. Make the changes and open a new greybox before approving.');
    }
    let participation;
    const ownerPlay = options['owner-play'];
    const ownerDevice = options['owner-device'];
    if (ownerPlay !== undefined || ownerDevice !== undefined) {
      if (stage !== 'greybox' || !['result', 'two-minutes'].includes(ownerPlay) || delegated ||
          ownerDevice !== undefined && ownerDevice !== handoff?.primaryDevice) {
        throw new UsageError('record real owner play with --owner-play result|two-minutes and the matching --owner-device when played on another device');
      }
      if (!handoff?.views.some((row) => row.platform === handoff.primaryDevice && row.input && !same(row.before, row.after))) {
        throw new UsageError('the frozen player link needs a current physical first-move witness before recording owner play');
      }
      if (!handoff.result || !handoff.retry) throw new UsageError('the frozen player link needs a real result and Retry witness');
      if (handoff.route.separateDevice && (handoff.route.kind !== 'private' || ownerDevice !== handoff.primaryDevice)) {
        throw new UsageError('target-device reachability is pending. Use a private preview and confirm play from the requested device');
      }
      participation = { kind: 'owner-played', stoppedAt: ownerPlay, device: handoff.primaryDevice,
        reachability: handoff.route.separateDevice ? 'owner-confirmed' : 'same-host' };
    } else if (delegated) {
      participation = { kind: 'owner-delegated' };
    } else if (stage === 'greybox' && verdict === 'approve' && evidence.strictHandoff) {
      throw new UsageError('record the owner’s stopping point with --owner-play result|two-minutes, or record their exact delegation');
    }
    const decision = { stage, source: evidence.source, revision, verdict, note, at: new Date().toISOString(),
      ...(evidence.firstPlay && { purpose: 'first-play' }),
      ...(evidence.round !== undefined && { round: evidence.round }),
      ...(evidence.buildDigest && { buildDigest: evidence.buildDigest }),
      ...(evidence.runtimeDigest && { runtimeDigest: evidence.runtimeDigest }),
      ...(evidence.artCapture && { artCapture: evidence.artCapture }),
      ...(evidence.motionCapture && { motionCapture: evidence.motionCapture }),
      ...(evidence.handoffCapture && { handoffCapture: evidence.handoffCapture }),
      ...(participation && { participation }),
      ...(evidence.experienceDigest && { experienceDigest: evidence.experienceDigest }),
      ...(evidence.environmentDigest && { environmentDigest: evidence.environmentDigest }),
      ...(evidence.keyArt && { keyArt: evidence.keyArt }),
      ...(evidence.views && { views: evidence.views }) };
    if (shot.length) {
      for (const dir of ['production/evidence', feedbackPath]) {
        const full = path.join(evidence.root, dir);
        await mkdir(full, { recursive: true });
        if (!(await lstat(full)).isDirectory()) throw new UsageError(`${dir} must be a real directory`);
      }
      const dir = path.join(evidence.root, feedbackPath);
      const revisionImage = new RegExp(`^${revision}-(\\d+)\\.(png|jpeg|webp)$`);
      let index = (await readdir(dir)).reduce((max, name) => {
        const match = revisionImage.exec(name);
        const number = Number(match?.[1]);
        return Number.isSafeInteger(number) ? Math.max(max, number) : max;
      }, 0);
      decision.shots = [];
      for (const source of shot) {
        const { image, format } = await feedbackImage(evidence.root, source);
        const name = `${revision}-${++index}.${format}`;
        const file = path.join(dir, name);
        const pending = path.join(lock, name);
        await writeFile(pending, image, { flag: 'wx', mode: 0o600 });
        await link(pending, file);
        written.push(file);
        decision.shots.push({ path: `${feedbackPath}/${name}`, sha256: createHash('sha256').update(image).digest('hex') });
      }
    }
    ledger.decisions.push(decision);
    await writeFile(draft, JSON.stringify(ledger, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    await rename(draft, report);
    return { report, decision };
  } catch (error) {
    await Promise.all(written.map((file) => rm(file, { force: true })));
    throw error;
  } finally {
    await rm(lock, { recursive: true, force: true });
  }
}

export async function checkpointCommand(dir, stage, args) {
  if (!dir || !stage || args._.length !== 3) throw new UsageError(checkpointUsage);
  // Keep the stored stage and revision hashes compatible with existing reviews.
  const evidenceStage = stage === 'style' ? 'target' : stage;
  const { verdict } = args;
  if (args.shot && verdict !== 'revise') throw new UsageError('--shot is only for --verdict revise');
  if (['revision', 'verdict', 'note'].some((flag) => Object.hasOwn(args, flag))) {
    const result = await recordCheckpoint(dir, evidenceStage, args);
    console.log(args.json ? JSON.stringify(result) : `${verdict} → ${result.report}`);
    return 0;
  }
  const { url, close, ...review } = await openCheckpoint(dir, evidenceStage, args);
  if (args.quality) {
    await close();
    console.log(args.json ? JSON.stringify({ ...review, report: 'qa/quality-review.json' }) : 'Quality and motion evidence: qa/quality-review.json');
    return 0;
  }
  console.log(args.json ? JSON.stringify({ ...review, url }) : [url, `Revision: ${review.revision}`,
    review.reachability, review.access === 'private' && `This device · ${review.localUrl}`,
    review.motionCapture && `Motion evidence: ${review.motionCapture}`,
    review.handoffCapture && `Play evidence: ${review.handoffCapture}`].filter(Boolean).join('\n'));
  await waitForPreviewStop(close);
  return 0;
}
