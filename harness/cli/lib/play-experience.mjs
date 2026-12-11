// Review judgments and their browser evidence are evaluated together. The three
// moments retain their own verdicts even when the attempt is incomplete.
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { packageBytes, packageJSON, playableIdentity } from './blind.mjs';
import { platformViewport } from './presentation.mjs';
import { runtimeDigest } from './preview-runtime.mjs';

export const PLAY_EXPERIENCE_REPORT = 'qa/play-experience.json';
export const PLAY_EXPERIENCE_VERSION = 3;
export const PLAY_EXPERIENCE_MOMENTS = ['opening', 'middle', 'ending'];
export const experienceHash = (value) => createHash('sha256').update(value).digest('hex');
const text = (value) => typeof value === 'string' && Boolean(value.trim());
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const inconclusive = (reason) => ({ status: 'NOT_RUN', reason });
const fail = (reason) => ({ status: 'FAIL', reason });
const pass = (reason) => ({ status: 'PASS', reason });
const setupControls = ['start', 'pause', 'resume', 'retry', 'restart', 'reset'];
const gestureKinds = ['tap', 'key', 'type', 'drag', 'scroll', 'wait'];
const activeInputs = (events) => events.filter(({ input }) => !['wait', 'scroll'].includes(input.kind));
const playMoves = (events) => activeInputs(events).filter(({ control }) => !setupControls.includes(control));
const changed = (event) => !same(event?.before, event?.after);
export const localExperienceFrame = /^frames\/[\w-]+\.png$/;
const importedExperienceFrame = /^qa\/experience\/review-[\w-]+\/frames\/[\w-]+\.png$/;
const sceneImages = ['before', 'after', 'beforeHidden', 'afterHidden'];
export function experienceFrames({ routes, fork, opening, review } = {}, { allScene = false } = {}) {
  const { a, b } = routes ?? {};
  const images = (event) => sceneImages.map((key) => event?.scene?.[key]);
  const scene = allScene ? [a, b].flatMap((route) => (route?.inputs ?? []).flatMap(images))
    : [...PLAY_EXPERIENCE_MOMENTS, 'endingAlternate'].flatMap((moment) => {
      const { route, step, outcomeStep = step } = review?.scene?.[moment] ?? {};
      if (!['a', 'b'].includes(route)) return [];
      const events = routes?.[route]?.inputs;
      return [...new Set([step, outcomeStep])].flatMap((index) => Number.isSafeInteger(index)
        ? images(events?.[index]) : []);
    });
  return [...new Set([a?.start, opening?.frame, a?.effect, a?.end, a?.end?.sceneHidden, a?.retry?.frame, b?.start,
    b?.fork, b?.effect, b?.end, b?.end?.sceneHidden, b?.retry?.frame, fork?.frame, ...scene])]
    .filter(Boolean);
}

const gameObservation = (frame) => [frame?.source, frame?.state, frame?.status];

export function experienceIdentity(pkg) {
  const build = playableIdentity(pkg.root, pkg.manifest);
  return { buildDigest: build.digest, runtimeDigest: runtimeDigest(pkg.manifest), entry: build.entry,
    endingMode: pkg.manifest.notext?.endings ?? 'win-loss' };
}

export function experienceDelta(before, after, key = '') {
  if (same(before, after)) return [];
  if (before && after && typeof before === 'object' && typeof after === 'object' &&
      Array.isArray(before) === Array.isArray(after)) {
    return [...new Set([...Object.keys(before), ...Object.keys(after)])].flatMap((name) =>
      experienceDelta(before[name], after[name], key + '/' + name.replaceAll('~', '~0').replaceAll('/', '~1')));
  }
  return [{ path: key, ...(before !== undefined && { before }), ...(after !== undefined && { after }) }];
}

function touches(row, pointer) {
  return row.path === pointer || row.path.startsWith(pointer + '/') || pointer.startsWith(row.path + '/');
}

function verdict(review, keys) {
  if (!review || !text(review.reason) || !keys.every((key) => review[key] === true || review[key] === false)) {
    return inconclusive('reviewer observation missing or ambiguous');
  }
  if (keys.some((key) => review[key] === false)) return fail(review.reason);
  return pass(review.reason);
}

function scoreOpening(a, opening, review, frame) {
  if (!frame(a.start) || (opening?.frame && (!frame(opening.frame) || opening.frame.atMs > opening.atMs)) ||
      !text(opening?.actionable) || !text(opening?.intent) || !Number.isFinite(opening.atMs) ||
      opening.atMs < a.start.atMs || (a.inputs.length && opening.atMs > a.inputs[0].atMs)) {
    return inconclusive('record what looks actionable before the first input');
  }
  const result = verdict(review, ['purposeful', 'readable']);
  if (result.status !== 'PASS') return result;
  const move = a.inputs[review.move];
  if (!Number.isInteger(review.move) || !move || !playMoves([move]).length || !changed(move) ||
      !a.inputs.slice(0, review.move).every(({ after }) => after.status === 'playing' || after.status === null)) {
    return inconclusive('a purposeful move needs observed normal input and a change during play');
  }
  return result;
}

function scoreMiddle(a, b, fork, review, frame) {
  const prefix = a.inputs.slice(0, fork?.prefix);
  if (!Number.isInteger(fork?.prefix) || !frame(fork.frame) || !playMoves(prefix).some(changed) ||
      prefix.at(-1).after.status === 'won' || prefix.at(-1).after.status === 'lost' ||
      !Number.isFinite(fork.atMs) || fork.frame.atMs > fork.atMs) return inconclusive('middle needs a reached prefix and two predictions before input');
  if (review?.twoOptions === false && text(review.reason)) return fail(review.reason);
  if (!Array.isArray(fork.options) || fork.options.length !== 2 ||
      !fork.options.every((option) => text(option?.option) && text(option?.prediction)) ||
      fork.options[0].option.trim() === fork.options[1].option.trim()) {
    return inconclusive('record two distinct options and predictions before acting');
  }
  if (!b || !frame(b.fork) || b.fork.atMs < fork.atMs ||
      !same(gameObservation(fork.frame.view), gameObservation(b.fork.view)) ||
      !same(prefix.map(({ input }) => input), b.inputs.slice(0, fork.prefix).map(({ input }) => input))) {
    return inconclusive('alternate route did not reproduce the reached prefix');
  }
  const leftEffect = a.inputs.slice(fork.prefix, a.effect?.inputs);
  const rightEffect = b.inputs.slice(fork.prefix, b.effect?.inputs);
  if (![a, b].every((route) => frame(route.effect) && Number.isInteger(route.effect.inputs) &&
      route.effect.inputs > fork.prefix && route.effect.inputs <= route.inputs.length &&
      route.effect.atMs >= route.inputs[route.effect.inputs - 1].completedAtMs)) {
    return inconclusive('record both effects after the played options');
  }
  // A visible choice can have a shared setup gesture, such as picking up the same
  // piece before placing it on one of two boards. Match the actual point of choice.
  const choice = leftEffect.findIndex((event, index) => rightEffect[index] && !same(event.input, rightEffect[index].input));
  const left = leftEffect[choice];
  const right = rightEffect[choice];
  const liveChoice = (event) => playMoves([event]).length || (event.input.kind === 'wait' && changed(event));
  if (!left || !right || leftEffect[0].atMs < fork.atMs || rightEffect[0].atMs < b.fork.atMs ||
      !liveChoice(left) || !liveChoice(right) || !same(gameObservation(left.before), gameObservation(right.before)) ||
      !same(gameObservation(leftEffect[0].before), gameObservation(fork.frame.view)) ||
      !same(gameObservation(rightEffect[0].before), gameObservation(b.fork.view))) {
    return inconclusive('both options need distinct live inputs whose choice starts in the matched state');
  }
  const result = verdict(review, ['twoOptions', 'consequential', 'readable']);
  if (result.status !== 'PASS') return result;
  if (!text(review.affected) || !text(review.observed) || !Array.isArray(review.paths) || !review.paths.length ||
      !review.paths.every((key) => typeof key === 'string' && key.startsWith('/'))) {
    return inconclusive('cite the affected entity, relation or opportunity');
  }
  if (!same(leftEffect.slice(choice + 1).map(({ input }) => input), rightEffect.slice(choice + 1).map(({ input }) => input)) &&
      !text(review.followUpReason)) return inconclusive('explain why the same follow-up inputs were unavailable');
  const contrast = experienceDelta(a.effect.view.state, b.effect.view.state);
  if (!review.paths.some((key) => contrast.some((row) => touches(row, key)))) {
    return fail('the cited consequence does not differ between the two live routes');
  }
  return result;
}

function scoreEnding(a, b, review, frame, endingMode) {
  if (![a, b].every((route) => frame(route?.end) && route.end.view.status !== 'playing' && Number.isInteger(route.end.inputs) &&
      route.end.inputs > 0 && route.end.inputs <= route.inputs.length &&
      route.end.atMs >= route.inputs[route.end.inputs - 1].completedAtMs)) {
    return inconclusive('record both reachable endings and the routes that produced them');
  }
  const statuses = [a.end.view.status, b.end.view.status];
  if (endingMode !== 'single' && statuses.some((status) => status !== null) &&
      !(statuses.includes('won') && statuses.includes('lost'))) {
    return inconclusive('this build needs a success and an intended failure');
  }
  const result = verdict(review, ['causesReadable', 'payoff', 'meaningfullyDifferent']);
  if (result.status !== 'PASS') return result;
  const endings = [review.a, review.b];
  if (![a, b].every((route, i) => {
    const observed = endings[i];
    const status = route.end.view.status;
    return ['won', 'lost', 'draw', 'terminal'].includes(observed?.outcome) && text(observed.cause) && text(observed.cue) &&
      (status === null || status === observed.outcome || (status === 'draw' && observed.outcome === 'terminal'));
  })) return inconclusive('give each actual outcome, its cause and the cue the player saw or heard');
  if (endings[0].cause.trim() === endings[1].cause.trim() ||
      (same(gameObservation(a.end.view), gameObservation(b.end.view)) && a.end.sha256 === b.end.sha256)) {
    return fail('the paired endings do not show distinct causes and consequences');
  }
  if (new Set(endings.map(({ outcome }) => outcome)).size === 1 &&
      !text(review.terminalDifference)) return inconclusive('describe the meaningful difference between these terminal states');
  return result;
}

function recordedInputs(route) {
  return Array.isArray(route?.inputs) && route.inputs.every((event, index) =>
    gestureKinds.includes(event?.input?.kind) && Number.isSafeInteger(event.atMs) && Number.isSafeInteger(event.completedAtMs) &&
    event.atMs >= (route.inputs[index - 1]?.completedAtMs ?? route.start?.atMs ?? 0) && event.completedAtMs >= event.atMs &&
    event.before && event.after && same(event.delta, experienceDelta(event.before.state, event.after.state)));
}

/** The guided owner gate consumes the same imported independent review ticket. */
export function handoffExperienceProblems(root, manifest, digest, device) {
  const refresh = (reason) => [`refresh review for this revision: ${reason}`];
  try {
    const file = readFileSync(path.join(root, PLAY_EXPERIENCE_REPORT));
    const receipt = JSON.parse(file);
    const { routes, opening, fork, review } = receipt;
    if (receipt.buildDigest !== digest || receipt.runtimeDigest !== runtimeDigest(manifest)) {
      return refresh('the independent review uses an older build or runtime');
    }
    if (!text(receipt.sessionId) || receipt.profile?.device !== device ||
        !text(review?.reviewer) || review.blind !== true || !['human', 'agent'].includes(review.source) ||
        !text(receipt.builder) || review.reviewer.trim().toLowerCase() === receipt.builder.trim().toLowerCase()) {
      return refresh(`finish one independent review ticket on the declared ${device} profile`);
    }
    const profile = platformViewport(manifest, device);
    const url = new URL(receipt.entryURL);
    if (!['http:', 'https:'].includes(url.protocol) || url.searchParams.has('fast') ||
        url.pathname !== '/' + manifest.entry.split('/').map(encodeURIComponent).join('/') ||
        url.searchParams.get('lang') !== receipt.profile.locale || receipt.profile.touch !== (device !== 'desktop') ||
        !Object.entries(profile).every(([key, value]) => receipt.profile[key] === value)) {
      return refresh('open the normal frozen entry on the declared viewport and orientation');
    }
    const { a, b } = routes ?? {};
    if (!recordedInputs(a) || !recordedInputs(b)) return refresh('record live inputs on both branches');
    const frame = (value) => {
      if (!importedExperienceFrame.test(value?.file ?? '') || !['game', 'dom'].includes(value.view?.source)) return false;
      const file = path.join(root, value.file);
      return lstatSync(file, { throwIfNoEntry: false })?.isFile() &&
        experienceHash(readFileSync(file)) === value.sha256;
    };
    const openingVerdict = scoreOpening(a, opening, review.opening, frame);
    if (openingVerdict.status !== 'PASS') return refresh(openingVerdict.reason);
    const move = a.inputs[review.opening.move].input;
    if (device !== 'desktop' && !['tap', 'drag'].includes(move.kind)) return refresh('play the first purposeful move with touch');
    const middleVerdict = scoreMiddle(a, b, fork, review.middle, frame);
    if (middleVerdict.status !== 'PASS') return refresh(middleVerdict.reason);
    const { route, option, observation } = review.middle.unguided ?? {};
    if (!['a', 'b'].includes(route) || option !== fork.options[route === 'a' ? 0 : 1].option || !text(observation)) {
      return refresh('identify the played option you chose without an indicated next move, and what led you to it');
    }
    const endingVerdict = scoreEnding(a, b, review.ending, frame, 'win-loss');
    if (endingVerdict.status !== 'PASS') return refresh(endingVerdict.reason);
    if (!['won', 'lost'].every((status) => [a, b].some((route) => route.end.view.status === status))) {
      return refresh('record an observed win and loss');
    }
    if (![a, b].some(({ retry, end }) => {
      const event = retry?.event;
      return frame(retry?.frame) && ['tap', 'drag', 'key'].includes(event?.input?.kind) &&
        event.atMs >= end.atMs && retry.frame.atMs >= event.completedAtMs &&
        event.before?.status === end.view.status && event.after?.status === 'playing' &&
        same(gameObservation(event.after), gameObservation(retry.frame.view)) &&
        ['retry', 'restart', 'reset'].includes(event.control);
    })) return refresh('record a physical Retry from a result back into play');
    return [];
  } catch (error) {
    return refresh(error.code === 'ENOENT' ? 'run and import a fresh independent play experience session' : error.message);
  }
}

function timingRecorded({ samples, routes, review }) {
  const a = routes.a;
  if (!Array.isArray(samples) || !samples.every((sample) => Number.isFinite(sample?.atMs))) return false;
  const firstEnding = Number.isFinite(a.firstEndingAtMs) ? a.firstEndingAtMs : Infinity;
  return [60_000, 300_000].every((target) => samples.some((sample) => {
    const at = Math.min(target, firstEnding);
    return sample.targetMs === target && sample.atMs >= at && sample.atMs <= at + 2000 &&
      sample.ending === (firstEnding <= target) &&
      sample.inputCount === activeInputs(a.inputs.filter(({ atMs }) => atMs <= sample.atMs)).length &&
      sample.state && Number.isInteger(sample.inputCount);
  })) && ['yes', 'no', 'unclear'].includes(review?.retry?.answer) && text(review.retry.reason) &&
    (review.retry.answer !== 'yes' || text(review.retry.approach)) && text(review.activity);
}

async function frameBytes(root, profile, frame) {
  try {
    if (!text(frame?.file) || (!localExperienceFrame.test(frame.file) && !importedExperienceFrame.test(frame.file)) ||
        !Number.isFinite(frame.atMs) || frame.atMs < 0) return null;
    const bytes = await packageBytes(root, frame.file);
    if (experienceHash(bytes) !== frame.sha256) return null;
    const { format, width, height } = await sharp(bytes).metadata();
    return format === 'png' && width === profile.width && height === profile.height ? bytes : null;
  } catch { return null; }
}

function sceneLayoutValid(layout, { width, height }) {
  return ['panelDominated', 'wordedMenu'].every((key) => typeof layout?.[key] === 'boolean') &&
    ['world', 'hud', 'panels'].every((key) => Array.isArray(layout[key]) &&
      layout[key].every((r) => r && ['x', 'y', 'width', 'height'].every((side) => Number.isSafeInteger(r[side])) &&
        r.x >= 0 && r.y >= 0 && r.width > 0 && r.height > 0 && r.x + r.width <= width && r.y + r.height <= height));
}

function paintMask(mask, width, boxes, value) {
  for (const box of boxes) for (let row = box.y; row < box.y + box.height; row++) {
    const start = row * width + box.x;
    mask.fill(value, start, start + box.width);
  }
}

async function sceneFacts(scene, profile, verified) {
  const { width, height } = profile;
  const { layoutBefore: before, layoutAfter: after } = scene;
  const mask = new Uint8Array(width * height);
  paintMask(mask, width, [...before.world, ...after.world], 1);
  paintMask(mask, width, [...before.hud, ...after.hud, ...before.panels, ...after.panels], 0);
  const share = (boxes) => {
    const area = new Uint8Array(mask.length);
    paintMask(area, width, boxes, 1);
    return area.reduce((sum, cell) => sum + cell, 0) / area.length;
  };
  const [left, right] = await Promise.all([scene.beforeHidden, scene.afterHidden].map((frame) =>
    sharp(verified.get(frame)).toColourspace('srgb').ensureAlpha().raw().toBuffer()));
  let pixels = 0, changed = 0;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    pixels++;
    const p = i * 4;
    if ([0, 1, 2].some((channel) => Math.abs(left[p + channel] - right[p + channel]) >= 18)) changed++;
  }
  // Match notext's visible-response floor, scoped to this input's masked scene.
  return { hit: scene.hit, panelDominated: before.panelDominated, wordedMenu: before.wordedMenu,
    worldShare: [share(before.world), share(after.world)], hudShare: [share(before.hud), share(after.hud)],
    pixels, changed, minimum: Math.max(24, Math.ceil(pixels * 0.00005)) };
}

async function scoreScene(moment, receipt, profile, verified, claim = receipt.review.scene?.[moment]) {
  const { route, step, outcomeStep = step, landing, change, outcome } = claim ?? {};
  if (!['a', 'b'].includes(route) || !Number.isSafeInteger(step) || !Number.isSafeInteger(outcomeStep) ||
      (moment !== 'ending' && outcomeStep !== step) ||
      outcomeStep < step || !['object', 'panel'].includes(landing?.kind) ||
      !['object', 'readouts', 'none'].includes(change?.kind) || typeof outcome?.readable !== 'boolean' ||
      ![landing, change, outcome].every(({ answer }) => text(answer)) || (change.kind === 'object' && !text(change.object))) {
    return inconclusive('answer all three scene questions with the played route and input step');
  }
  const trace = receipt.routes[route];
  const action = trace?.inputs[step], cue = trace?.inputs[outcomeStep];
  const validScene = (index) => {
    const event = trace?.inputs[index];
    const scene = event?.scene;
    const previous = trace?.inputs[index - 1];
    const next = trace?.inputs[index + 1];
    return scene && ['object', 'panel', 'world-key', 'unknown'].includes(scene.hit) &&
      sceneLayoutValid(scene.layoutBefore, profile) && sceneLayoutValid(scene.layoutAfter, profile) &&
      sceneImages.every((key) => verified.has(scene[key])) &&
      scene.before.atMs >= (previous?.completedAtMs ?? trace.start?.atMs ?? 0) &&
      scene.before.atMs <= scene.beforeHidden.atMs && scene.beforeHidden.atMs <= event.atMs &&
      event.completedAtMs <= scene.after.atMs && scene.after.atMs <= scene.afterHidden.atMs &&
      (!next || scene.afterHidden.atMs <= next.atMs);
  };
  const fork = receipt.fork?.prefix;
  if (!action || !cue || !playMoves([action]).length || !validScene(step) || !validScene(outcomeStep) ||
      (moment === 'opening' && (route !== 'a' || step !== receipt.review.opening?.move ||
        !verified.has(receipt.opening?.frame) || (Number.isInteger(fork) && step >= fork))) ||
      (moment === 'middle' && (!Number.isSafeInteger(fork) || step < fork || !verified.has(trace.effect) ||
        !Number.isSafeInteger(trace.effect.inputs) ||
        outcomeStep >= trace.effect.inputs)) ||
      (moment === 'ending' && (!verified.has(trace.end) || !trace.end.view || trace.end.view.status === 'playing' ||
        (receipt.version === PLAY_EXPERIENCE_VERSION && !trace.end.sceneHidden) ||
        (trace.end.sceneHidden && (!verified.has(trace.end.sceneHidden) || trace.end.sceneHidden.atMs < trace.end.atMs)) ||
        outcomeStep !== trace.end.inputs - 1 ||
        playMoves(trace.inputs.slice(step + 1, trace.end.inputs)).length > 0))) {
    return inconclusive('cite verified frames around the opening move, fork effect or final move of this moment');
  }
  const facts = await sceneFacts(action.scene, profile, verified);
  const withFacts = (result) => ({ ...result, evidence: { route, step, outcomeStep, ...facts } });
  if (change.kind === 'object' && facts.changed < facts.minimum)
    return withFacts(fail('invalid scene change claim: the cited input has no measured scene delta'));
  if (landing.kind === 'panel' || facts.hit === 'panel') return withFacts(fail('the cited move lands on a panel or control bank'));
  if (change.kind !== 'object') return withFacts(fail('the cited move has no visible object consequence'));
  if (!outcome.readable) return withFacts(fail('the outcome could not be read from the HUD-hidden scene'));
  return withFacts(pass('the move, visible object change and HUD-hidden outcome are witnessed'));
}

async function scoreEndingScene(receipt, profile, verified, expected) {
  const first = await scoreScene('ending', receipt, profile, verified);
  if (receipt.version === 2) {
    return expected.historicalScene || first.status !== 'PASS' ? first
      : inconclusive('a fresh review needs scene evidence from both endings');
  }
  const alternate = receipt.review.scene?.endingAlternate;
  const primaryRoute = receipt.review.scene?.ending?.route;
  if (!alternate || !['a', 'b'].includes(alternate.route) || alternate.route === primaryRoute) {
    return first.status === 'FAIL' ? first : inconclusive('record the scene on both ending routes');
  }
  const second = await scoreScene('ending', receipt, profile, verified, alternate);
  const branches = { ...(['a', 'b'].includes(primaryRoute) && { [primaryRoute]: first }), [alternate.route]: second };
  const failedBranch = [first, second].find((result) => result.status === 'FAIL');
  if (failedBranch) return { ...failedBranch, branches };
  if (first.status !== 'PASS' || second.status !== 'PASS') {
    return { ...inconclusive('both ending routes need witnessed scene consequences'), branches };
  }
  const { a, b } = receipt.routes;
  const outcomes = [a.end.view.status, b.end.view.status];
  if (expected.endingMode !== 'single' && outcomes.some((status) => status !== null) &&
      !(outcomes.includes('won') && outcomes.includes('lost'))) {
    return { ...inconclusive('the win and the loss both need a readable scene outcome'), branches };
  }
  if (a.end.sceneHidden.sha256 === b.end.sceneHidden.sha256) {
    return { ...fail('both endings show the same HUD-hidden scene'), branches };
  }
  return { ...pass('both ending routes have readable HUD-hidden consequences'), branches };
}

export async function assessPlayExperience(receipt, evidenceRoot, expected) {
  const unavailable = (summary) => {
    const verdicts = Object.fromEntries(PLAY_EXPERIENCE_MOMENTS.map((key) => [key, inconclusive(summary)]));
    return { status: 'NOT_RUN', summary, details: { verdicts, sceneVerdicts: verdicts, sceneStatus: 'NOT_RUN' } };
  };
  const { sessionId, buildDigest, runtimeDigest: runtime, profile, review, routes, fork, opening } = receipt ?? {};
  if (![1, 2, PLAY_EXPERIENCE_VERSION].includes(receipt?.version) || !text(sessionId) || buildDigest !== expected.buildDigest ||
      runtime !== expected.runtimeDigest || (expected.sessionId && sessionId !== expected.sessionId) ||
      (expected.profile && !Object.entries(expected.profile).every(([key, value]) => same(profile?.[key], value)))) {
    return unavailable('missing or stale play experience session, build, runtime or profile');
  }
  let url;
  try { url = new URL(receipt.entryURL); } catch { return unavailable('missing normal entry URL'); }
  const entryPath = expected.entry && '/' + expected.entry.split('/').map(encodeURIComponent).join('/');
  if (!['http:', 'https:'].includes(url.protocol) || url.searchParams.has('fast') ||
      (entryPath && url.pathname !== entryPath) || !Number.isInteger(profile?.width) || profile.width <= 0 ||
      !Number.isInteger(profile?.height) || profile.height <= 0 || !text(profile.locale) ||
      url.searchParams.get('lang') !== profile.locale || !Number.isFinite(profile.dpr) || profile.dpr <= 0 ||
      !['desktop', 'phone', 'tablet'].includes(profile.device) || profile.touch !== (profile.device !== 'desktop') ||
      !text(receipt.startedAt) || !Number.isFinite(Date.parse(receipt.startedAt))) {
    return unavailable('invalid normal entry URL or capture profile');
  }
  if (!text(review?.reviewer) || !['human', 'agent'].includes(review.source) ||
      review.blind !== true || review.reviewer.trim().toLowerCase() === expected.builder?.trim().toLowerCase()) {
    return unavailable('an independent first-time reviewer is required');
  }
  if (!recordedInputs(routes?.a) || (routes.b && !recordedInputs(routes.b))) {
    return unavailable('browser input trace is missing or inconsistent');
  }
  const { a, b } = routes;
  const frames = experienceFrames(receipt);
  const images = await Promise.all(frames.map((frame) => frameBytes(evidenceRoot, profile, frame)));
  const verified = new Map(frames.flatMap((frame, index) => images[index] ? [[frame, images[index]]] : []));
  const frame = (value) => verified.has(value) && ['game', 'dom'].includes(value.view?.source);
  const verdicts = {
    opening: scoreOpening(a, opening, review.opening, frame),
    middle: scoreMiddle(a, b, fork, review.middle, frame),
    ending: scoreEnding(a, b, review.ending, frame, expected.endingMode),
  };
  const sceneVerdicts = Object.fromEntries(await Promise.all(PLAY_EXPERIENCE_MOMENTS.map(async (key) =>
    [key, receipt.version === 1 ? inconclusive('a fresh review with input-linked scene evidence is required')
      : key === 'ending' ? await scoreEndingScene(receipt, profile, verified, expected)
        : await scoreScene(key, receipt, profile, verified)])));
  const sceneFailed = PLAY_EXPERIENCE_MOMENTS.filter((key) => sceneVerdicts[key].status === 'FAIL');
  const scenePending = PLAY_EXPERIENCE_MOMENTS.filter((key) => sceneVerdicts[key].status === 'NOT_RUN');
  const sceneStatus = ['opening', 'ending'].some((key) => sceneVerdicts[key].status === 'FAIL') ? 'FAIL'
    : scenePending.length ? 'NOT_RUN' : 'PASS';
  const timing = timingRecorded(receipt);
  const failed = PLAY_EXPERIENCE_MOMENTS.filter((key) => verdicts[key].status === 'FAIL');
  const pending = PLAY_EXPERIENCE_MOMENTS.filter((key) => verdicts[key].status === 'NOT_RUN');
  if (sceneStatus === 'FAIL') failed.push(...sceneFailed.map((key) => key + ' scene'));
  pending.push(...scenePending.map((key) => key + ' scene'));
  if (!timing) pending.push('play timing or retry answer');
  if (text(review.blocker)) pending.push(review.blocker);
  const status = failed.length ? 'FAIL' : pending.length ? 'NOT_RUN' : 'PASS';
  const middleScene = sceneStatus !== 'FAIL' && sceneVerdicts.middle.status === 'FAIL' &&
    'middle scene failed: ' + sceneVerdicts.middle.reason;
  const summary = [failed.length && 'failed: ' + failed.join(', '), pending.length && 'pending: ' + pending.join(', '), middleScene]
    .filter(Boolean).join('. ') || 'opening, middle and ending passed independently';
  return { status, summary, details: { sessionId, buildDigest, runtimeDigest: runtime, profile, verdicts, sceneVerdicts, sceneStatus, timing } };
}

export async function readPlayExperience(root, file, expected) {
  const capture = await packageJSON(root, file);
  return assessPlayExperience(capture, path.join(root, path.dirname(file)), expected);
}

export async function playExperienceSuite({ pkg, experienceProfile }) {
  try {
    const root = pkg.evidenceRoot ?? pkg.root;
    const record = await packageJSON(root, PLAY_EXPERIENCE_REPORT);
    const expected = { ...experienceIdentity({ ...pkg, manifest: await packageJSON(pkg.root, 'ga.json') }), profile: experienceProfile };
    return await assessPlayExperience(record, root, expected);
  } catch (error) {
    return { status: 'NOT_RUN', summary: error.code === 'ENOENT' ? 'play experience evidence is missing' : error.message, details: {} };
  }
}
