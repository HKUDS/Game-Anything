import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { packageBytes, playableIdentity } from '../cli/lib/blind.mjs';

export const AUDIO_ROUTE = 'qa/audio-route.json';
const pythonRoot = fileURLToPath(new URL('../py/', import.meta.url));
const probeDir = new URL('../../modes/guided/skills/ga-audio/probe/', import.meta.url);

// Use the same PCM decoder, BS.1770 meter, and thresholds as the standalone probe.
const meterCode = `
import json, math, sys
from ga_harness.audio._browser import decode
from ga_harness.audio.audio_check import (AUDIBLE_DB, SILENT_DB, UNLOCK_MS, LEVEL_MS,
    CEREMONY_LEAD_MS, CEREMONY_LAG_MS, LUFS_WINDOW, PEAK_CEILING)
from ga_harness.audio.loudness import RATE, measure

captured = json.load(sys.stdin)
mix = None
if len(captured) == 1 and captured[0]["sampleRate"] == RATE:
    channels = decode(captured[0]["channels"])
    mix = measure(channels)
    mix["seconds"] = channels.shape[1] / RATE
    mix = {k: v if math.isfinite(v) else None for k, v in mix.items()}
print(json.dumps(dict(mix=mix, audible=AUDIBLE_DB, silent=SILENT_DB, unlock=UNLOCK_MS,
    level=LEVEL_MS, lead=CEREMONY_LEAD_MS, lag=CEREMONY_LAG_MS,
    lufs=LUFS_WINDOW, ceiling=PEAK_CEILING)))
`;

const musicCode = `
import json, sys
from ga_harness.audio.audio_check import check_audio
args = json.load(sys.stdin)
report = check_audio(args["root"], ceremony_plan=args["ceremonies"], music_plan=args["music"])
print(json.dumps(report["checks"]["A9.music"]))
`;

function meter(capture, code = meterCode) {
  return new Promise((resolve, reject) => {
    const name = process.env.GA_PYTHON || 'python3';
    const python = spawn(name, ['-B', '-c', code], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true,
      env: { ...process.env, PYTHONPATH: [pythonRoot, process.env.PYTHONPATH].filter(Boolean).join(path.delimiter) },
      timeout: code === musicCode ? 120000 : 45000,
    });
    let stdout = '', stderr = '';
    python.stdout.on('data', chunk => { stdout += chunk; });
    python.stderr.on('data', chunk => { stderr += chunk; });
    python.on('error', reject);
    python.stdin.on('error', error => { if (error.code !== 'EPIPE') reject(error); });
    python.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(stderr.trim().split('\n').at(-1) || `Audio meter exited with ${code}`));
        return;
      }
      try { resolve(JSON.parse(stdout)); } catch (error) { reject(error); }
    });
    python.stdin.end(JSON.stringify(capture));
  });
}

const text = value => typeof value === 'string' && !!value.trim();
const statuses = new Map([
  ['start', 'playing'], ['enable', 'playing'], ['success', 'playing'], ['costly', 'playing'],
  ['win', 'won'], ['loss', 'lost'], ['retry', 'playing'],
]);

function validateRoute(route) {
  const { version, mode, scenes, mute, loudness } = route ?? {};
  if (version !== 1 || !['quiet', 'opt-in', 'on-start'].includes(mode) || !Array.isArray(scenes) || !scenes.length ||
      (mute !== undefined && !text(mute)) || (loudness !== undefined && typeof loudness !== 'boolean') ||
      (loudness && mode === 'quiet')) {
    throw new Error('expected version 1, mode quiet|opt-in|on-start, and scenes');
  }
  const covered = new Set();
  const cues = new Map();
  for (const [index, scene] of scenes.entries()) {
    const where = `scene ${index + 1}`;
    const steps = scene?.steps;
    if (!Number.isSafeInteger(scene?.seed) || !Array.isArray(steps) || steps.length < 3) {
      throw new Error(`${where} needs an integer seed and ordered steps`);
    }
    const events = steps.flatMap(step => step?.event === undefined ? [] : [step.event]);
    const terminal = events.filter(event => event === 'win' || event === 'loss');
    if (steps[0]?.event !== 'start' || steps.at(-1)?.event !== 'retry' || terminal.length !== 1 ||
        events.at(-2) !== terminal[0] || events.filter(event => event === 'start' || event === 'retry').length !== 2 ||
        (mode === 'opt-in' ? steps[1]?.event !== 'enable' || events.filter(event => event === 'enable').length !== 1
          : events.includes('enable'))) {
      throw new Error(`${where} needs Start, optional Enable for opt-in, one ending, then Retry`);
    }
    for (const [stepIndex, step] of steps.entries()) {
      const location = `${where}, step ${stepIndex + 1}`;
      if (!text(step?.selector) || (step.waitMs !== undefined &&
          (!Number.isSafeInteger(step.waitMs) || step.waitMs < 0))) {
        throw new Error(`${location} needs a CSS selector and optional nonnegative integer waitMs`);
      }
      if (step.event === undefined) continue;
      if (!statuses.has(step.event) || !text(step.impact)) {
        throw new Error(`${location} needs a known event and visible impact selector`);
      }
      if (step.deferred !== undefined &&
          (!['win', 'loss'].includes(step.event) || typeof step.deferred !== 'boolean')) {
        throw new Error(`${location} may only declare deferred settlement on win or loss`);
      }
      if (mode !== 'quiet' && (mode !== 'opt-in' || step.event !== 'start')) {
        if (!text(step.role) || !text(step.cue)) throw new Error(`${location} needs a role and cue ID`);
        if (['success', 'costly', 'win', 'loss'].includes(step.event)) {
          if (!cues.has(step.event)) cues.set(step.event, new Set());
          cues.get(step.event).add(step.cue);
        }
      }
      covered.add(step.event);
    }
  }
  if (!['success', 'costly', 'win', 'loss'].every(event => covered.has(event))) {
    throw new Error('cover a success, a costly move, a win, and a loss across the scenes');
  }
  const distinct = [...cues.values()].flatMap(ids => [...ids]);
  if (new Set(distinct).size !== distinct.length) {
    throw new Error('success, costly move, win, and loss need distinct cue IDs');
  }
  return route;
}

function peak(levels, start = -Infinity, end = Infinity) {
  return levels.reduce((db, [time, level]) => time >= start && time <= end ? Math.max(db, level) : db, -200);
}

function checkEvent(step, evidence, quiet, thresholds, seen) {
  const { reveal, click, status, cues, levels, media } = evidence;
  const { audible, silent, level, lead, lag } = thresholds;
  const row = { event: step.event, selector: step.selector, clickMs: click, ...(reveal && { reveal }),
    status, failures: [] };
  if (click === null) row.failures.push('missing-trusted-click');
  if (step.event === undefined && !quiet) return row;
  if (step.event !== undefined) {
    const expected = statuses.get(step.event);
    const revealStatus = step.deferred ? 'playing' : expected;
    if ((status !== expected && (!step.deferred || status !== 'playing')) ||
        (reveal && reveal.status !== revealStatus)) row.failures.push('unexpected-status');
    if (!reveal) row.failures.push('missing-visible-impact');
    else if (seen.has(reveal.id)) row.failures.push('stale-occurrence');
    if (reveal) seen.add(reveal.id);
  }
  if (quiet) {
    row.masterPeakDBFS = peak(levels, click ?? undefined);
    if (row.masterPeakDBFS > silent || media.some(item => !item.muted && item.volume > 0)) {
      row.failures.push('audible-while-quiet');
    }
  } else if (reveal) {
    const start = reveal.at - lead, end = reveal.at + lag;
    const observed = cues.filter(cue => cue.role === step.role && cue.occurrence === reveal.id);
    const cue = observed.find(cue => cue.id === step.cue);
    row.cue = { id: step.cue, role: step.role, observed };
    row.masterPeakDBFS = peak(levels, start, end + level);
    if (!cue) row.failures.push(observed.length ? 'wrong-cue' : 'missing-matched-cue');
    if (observed.length > 1) row.failures.push('duplicate-cue');
    if (cue && !(cue.scheduledAt >= start && cue.scheduledAt <= end)) row.failures.push('cue-out-of-sync');
    if (cue && (cue.peakDb <= audible || cue.audibleAt === null || cue.audibleAt > end + level)) {
      row.failures.push('silent-cue');
    }
    if (row.masterPeakDBFS <= audible) row.failures.push('silent-output');
  }
  return row;
}

async function playScene(ctx, probe, route, scene, thresholds, muted = false) {
  const { browser, base, pkg } = ctx;
  const context = await browser.newContext({ viewport: pkg.viewport, serviceWorkers: 'block' });
  try {
    await context.addInitScript({ content: probe });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const entry = pkg.manifest.entry.split('/').map(encodeURIComponent).join('/');
    const response = await page.goto(`${base}/${entry}?seed=${scene.seed}`, { waitUntil: 'domcontentloaded' });
    if (!response?.ok()) return { seed: scene.seed, muted, failures: ['unavailable-entry'], errors };
    const cdp = await context.newCDPSession(page);
    // Playwright evaluate/locator calls can grant activation even before the first real click.
    const query = async (expression) => {
      const { result, exceptionDetails } = await cdp.send('Runtime.evaluate', {
        expression, returnByValue: true, userGesture: false,
      });
      if (exceptionDetails) throw new Error(result.description?.split('\n')[0] || 'audio route observer failed');
      return result.value;
    };
    const driver = (method, args) => query(`__gaAudioRoute.${method}(${JSON.stringify(args ?? null)})`);
    const point = async (selector) => {
      const deadline = performance.now() + 5000;
      do {
        const target = await driver('point', selector);
        if (target) return target;
        await page.waitForTimeout(50);
      } while (performance.now() < deadline);
      return null;
    };
    await page.waitForTimeout(1500);
    if (!muted && route.mode !== 'quiet') await driver('startCapture');
    const result = { seed: scene.seed, muted, failures: [], errors, events: [] };
    const seen = new Set();
    const terminal = scene.steps.find(({ event }) => event === 'win' || event === 'loss');
    let firstGesture, unlock;
    for (const step of scene.steps) {
      if (muted && step === scene.steps[route.mode === 'opt-in' ? 2 : 1]) {
        const control = await point(route.mute ?? '[data-ga-audio="mute"]');
        if (!control || control.tabIndex < 0) {
          result.failures.push('mute-control-not-reachable');
          break;
        }
        await page.mouse.click(control.x, control.y);
        await page.waitForTimeout(100);
      }
      const target = await point(step.selector);
      if (!target) {
        result.events.push({ event: step.event, selector: step.selector, failures: ['missing-click-target'] });
        break;
      }
      if (step.event === 'retry') {
        result.statusBeforeRetry = await query('window.__GA__?.status?.()');
        if (result.statusBeforeRetry !== statuses.get(terminal.event)) {
          result.failures.push('unexpected-status-before-retry');
        }
      }
      const before = await driver('watch', step);
      await page.mouse.click(target.x, target.y);
      const extra = step.event === 'start' || step.event === 'enable' ? thresholds.unlock : 0;
      // Keep sampling through the entire allowed lag and signal window, after any authored delay.
      const observe = step.event ? Math.max(extra, thresholds.lag + thresholds.level) + 50 : 50;
      await page.waitForTimeout((step.waitMs ?? 0) + observe);
      const evidence = await driver('result');
      const quiet = route.mode === 'quiet' || (route.mode === 'opt-in' && step.event === 'start') ||
        (muted && step !== scene.steps[0] && step.event !== 'enable');
      if (step === scene.steps[0]) firstGesture = before;
      if (step.event === (route.mode === 'opt-in' ? 'enable' : 'start')) unlock = evidence.click;
      result.events.push(checkEvent(step, evidence, quiet, thresholds, seen));
    }
    const observed = await query(`(() => {
      const { activationAt, inputs, contexts, levels, media } = __GA_AUDIO_PROBE__;
      return { activationAt, inputs, contexts, levels, media };
    })()`);
    const first = observed.inputs.find(event => event.trusted && event.type === 'pointerdown')?.t;
    const contaminated = first !== undefined && observed.activationAt !== undefined && observed.activationAt < first - 1;
    if (first === undefined || first < firstGesture) result.failures.push('missing-first-gesture');
    const running = observed.contexts.flatMap(ctx => ctx.states.filter(([, state]) => state === 'running').map(([time]) => time));
    result.startup = { firstInputMs: first, unlockInputMs: unlock, runningAtMs: running, contaminated };
    if (first !== undefined && (running.some(time => time < first) ||
        observed.levels.some(([time, db]) => time < first && db > thresholds.silent) ||
        observed.media.some(item => item.t < first && !item.muted && item.volume > 0))) {
      result.failures.push('autoplay-before-gesture');
    }
    if (route.mode !== 'quiet' && !running.some(time => time >= unlock - 1 && time <= unlock + thresholds.unlock)) {
      result.failures.push('audio-did-not-unlock');
    }
    if (!muted && route.mode !== 'quiet') {
      const capture = await driver('capture');
      const { mix } = await meter(capture);
      result.mix = mix;
      result.capturedSampleRates = capture.map(({ sampleRate }) => sampleRate);
      result.uncapturedMedia = observed.media.filter(item => !item.muted && item.volume > 0 && !item.routed);
      if ([mix?.peakDBFS, mix?.dBTP].some(peak => peak != null && peak >= 0)) result.failures.push('clipping');
      if (mix?.dBTP > thresholds.ceiling) result.failures.push('true-peak-ceiling');
    }
    return result;
  } finally { await context.close(); }
}

export async function audio(ctx) {
  const { pkg } = ctx;
  const buildDigest = playableIdentity(pkg.root, pkg.manifest).digest;
  const details = { buildDigest, route: AUDIO_ROUTE, skipped: {} };
  const result = (status, summary) => ({ status, summary, details });
  const root = pkg.evidenceRoot ?? pkg.root;
  let source, route;
  try {
    source = await packageBytes(root, AUDIO_ROUTE);
    details.routeDigest = createHash('sha256').update(source).digest('hex');
    route = validateRoute(JSON.parse(source));
  } catch (error) {
    if (error.code !== 'ENOENT') return result('FAIL', `${AUDIO_ROUTE}: ${error.message}`);
    details.skipped.route = 'No authored audio route; audio was not measured.';
    return result('NOT_RUN',
      `Audio skipped: provide ${AUDIO_ROUTE} for this build.`);
  }
  details.mode = route.mode;
  if (pkg.manifest.audio?.mode && route.mode !== pkg.manifest.audio.mode) {
    return result('FAIL', 'Audio mode differs from the declared ga.json audio.mode.');
  }
  const music = pkg.manifest.audio?.music === true;
  if (music && (route.mode === 'quiet' || !route.loudness)) {
    return result('FAIL', 'Declared music needs an audible route with loudness enabled.');
  }
  let runtime;
  try { runtime = await ctx.startAudioRuntime(); }
  catch (error) {
    if (error.gateStatus !== 'NOT_RUN') throw error;
    details.reason = error.reason;
    details.skipped.browser = error.message;
    return result('NOT_RUN', error.message);
  }
  if (runtime.browser.browserType().name() !== 'chromium') {
    details.skipped.route = 'Browser audio requires Chromium.';
    return result('NOT_RUN', details.skipped.route);
  }
  let thresholds;
  try { thresholds = await meter([]); }
  catch (error) {
    details.skipped.meter = error.message;
    return result('NOT_RUN', `Python audio meter unavailable: ${error.message}. Install the harness Python dependencies or set GA_PYTHON.`);
  }
  const probe = ['audio-probe.js', 'route.js'].map(file => readFileSync(new URL(file, probeDir), 'utf8')).join('\n');
  const routes = details.scenes = [];
  for (const scene of route.scenes) {
    const active = await playScene(runtime, probe, route, scene, thresholds);
    routes.push(active);
    if (route.mode !== 'quiet') routes.push(await playScene(runtime, probe, route, scene, thresholds, true));
  }
  const freshRoute = await packageBytes(root, AUDIO_ROUTE).catch(() => null);
  if (!freshRoute?.equals(source) || playableIdentity(pkg.root, pkg.manifest).digest !== buildDigest) {
    return result('FAIL', 'The playable build or audio route changed during measurement. Run the suite again.');
  }
  if (route.mode === 'quiet') {
    if (!music) details.skipped.music = 'A9 score transitions do not apply to a deliberately quiet route.';
    details.skipped.loudness = 'A7 loudness does not apply to a deliberately quiet route.';
  } else {
    if (!music) details.skipped.music = 'A9 score transitions require the standalone music probe and a score sheet.';
    if (!route.loudness) {
      details.skipped.loudness = 'A7 integrated loudness requires loudness: true and a representative 60 s mix.';
    }
  }
  if (routes.some(row => row.startup?.contaminated)) {
    details.skipped.startup = 'The browser registered activation before the first trusted input.';
    return result('NOT_RUN', details.skipped.startup);
  }
  const failure = routes.find(row => row.failures.length || row.errors.length || row.events?.some(event => event.failures.length));
  if (failure) {
    const events = failure.events?.flatMap(row => row.failures.map(problem => `${row.event ?? row.selector}: ${problem}`)) ?? [];
    return result('FAIL', `Seed ${failure.seed}${failure.muted ? ' muted' : ''}: ${[...failure.failures, ...events, ...failure.errors].join('; ')}`);
  }
  if (route.mode !== 'quiet' && routes.some(row => !row.muted && !row.mix)) {
    details.skipped.peak = 'True peak needs one captured 48 kHz Web Audio master per active scene.';
    return result('NOT_RUN', details.skipped.peak);
  }
  if (routes.some(row => row.uncapturedMedia?.length)) {
    details.skipped.peak = 'Audible media bypassed the Web Audio master. Route it through the shared mixer.';
    return result('NOT_RUN', details.skipped.peak);
  }
  if (route.loudness) {
    const representative = routes.filter(row => row.mix?.seconds >= 60);
    if (!representative.length) {
      details.skipped.loudness = 'No active scene yielded 60 s of representative Web Audio master PCM.';
      return result('NOT_RUN', details.skipped.loudness);
    }
    if (representative.some(({ mix }) => mix.lufs === null || mix.lufs < thresholds.lufs[0] || mix.lufs > thresholds.lufs[1])) {
      return result('FAIL', `A7 integrated loudness is outside ${thresholds.lufs.join(' to ')} LUFS.`);
    }
  }
  if (music) {
    try {
      const sheet = JSON.parse(await packageBytes(pkg.root, 'design/music-cues.json'));
      const ceremonies = JSON.parse(await packageBytes(root, 'qa/ceremonies.json'));
      details.music = await meter({ root: pkg.root, music: sheet, ceremonies }, musicCode);
      if (details.music.status !== 'PASS') {
        return result(details.music.status === 'FAIL' ? 'FAIL' : 'NOT_RUN', 'A9 score transitions need review.');
      }
    } catch (error) {
      return result('NOT_RUN', 'A9 score transitions unavailable. Check design/music-cues.json, qa/ceremonies.json and Python Chromium. ' + error.message);
    }
  }
  return result('PASS', route.mode === 'quiet' ? 'Verified deliberately quiet play through both endings and retry.'
    : 'Verified live cue identity, visible impact, muted replay, and master true peak through both endings and retry.');
}
