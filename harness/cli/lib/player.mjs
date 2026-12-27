import { CompanionTextError, LockedViewportError, checkPlayerText, hasPlayerText, playFailure, playerClick, repeatedChoiceOrder, validCompanions, validStroke } from '../../core/input-failure.mjs';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { imageStats, BROWSER_READY_MS } from '../../core/runtime.mjs';
import { gamePlatforms, platformViewport } from './presentation.mjs';

// The status label can update outside a re-rendered panel. Capture the
// visible panel after its entrance, without advancing the clock or disabling
// animations. Snapshot current fades so recurring effects cannot extend the wait.
async function waitForPaint(page, locator) {
  if (locator) await locator.waitFor({ state: 'visible' });
  const fades = await page.evaluateHandle(budget => document.getAnimations().filter(animation => {
    const effect = animation.effect;
    if (animation.playState !== 'running' || !effect?.target?.getBoundingClientRect ||
        effect.getTiming().iterations !== 1 || effect.getComputedTiming().endTime >= budget) return false;
    const frames = effect.getKeyframes();
    if (frames[0]?.opacity !== '0' || !(Number(frames.at(-1)?.opacity) > 0)) return false;
    const rect = effect.target.getBoundingClientRect();
    return rect.bottom > 0 && rect.right > 0 && rect.top < innerHeight && rect.left < innerWidth;
  }), BROWSER_READY_MS);
  try {
    await page.waitForFunction(animations =>
      !animations.some(a => a.playState === 'running' && a.effect?.target?.isConnected),
    fades, { timeout: BROWSER_READY_MS });
  } finally { await fades.dispose(); }
}

export function replayOrder(manifest, previous) {
  const platforms = [...gamePlatforms(manifest)];
  const player = previous?.suites?.player;
  if (previous?.scope === 'subset' && previous.game === manifest.id && player?.status === 'FAIL') {
    const profiles = player.details?.profiles;
    const failed = Array.isArray(profiles) && profiles.at(-1)?.platform;
    const index = platforms.indexOf(failed);
    if (index > 0) platforms.unshift(...platforms.splice(index, 1));
  }
  return platforms;
}

// No submission scripts are imported by the verifier. Replay actual UI events
// twice, with a separate idle control, on every advertised input surface.
export async function player({ browser, base, pkg, shotsDir, playerRetry }) {
  const { manifest: m } = pkg;
  const { mode, steps } = m.play ?? {};
  const profiles = [];
  const result = (status, summary) => ({ status, summary, details: { mode, profiles } });
  if (m.play !== undefined && (!['open', 'finite'].includes(mode) || !Array.isArray(steps) ||
      steps.length < (mode === 'finite' ? 3 : 2) || steps.length > 32 ||
      steps.some(s => !s || typeof s.expect !== 'string' || !s.expect.trim() ||
        [s.key, s.click].filter(x => typeof x === 'string' && x.trim()).length !== 1))) {
    return result('FAIL', 'play needs open or finite mode and a sequence of input and visible results');
  }
  if (steps?.some(step=>!validStroke(step))) return result('FAIL','A stroke needs a visible click surface and 1–24 normalized points');
  if (steps?.some(step => !validCompanions(step.alsoVisible))) {
    return result('FAIL', 'play.steps alsoVisible needs 1–8 nonblank exact texts');
  }
  mkdirSync(shotsDir, { recursive: true });
  for (const platform of replayOrder(m, playerRetry)) {
    const errors = [];
    const profile = { platform, errors, runs: [] };
    profiles.push(profile);
    const viewport = platformViewport(m, platform);
    const touch = platform !== 'desktop';
    async function open() {
      const page = await browser.newPage({ viewport, hasTouch: touch, serviceWorkers: 'block' });
      page.setDefaultTimeout(BROWSER_READY_MS);
      page.on('pageerror', e => errors.push(e.message));
      page.on('response', r => { if (r.status() >= 400) errors.push('HTTP ' + r.status() + ' ' + r.url()); });
      await page.route('**/*', route => new URL(route.request().url()).origin === base
        ? route.continue() : route.abort());
      const response = await page.goto(base + '/' + m.entry.split('/').map(encodeURIComponent).join('/'));
      if (!response?.ok()) throw new Error('entry HTTP ' + response?.status());
      await waitForPaint(page);
      return page;
    }
    const stats = async (page, label) => imageStats(browser, await page.screenshot({
      path: path.join(shotsDir, 'player-' + platform + '-' + label + '.png'),
    }));
    const idle = await open();
    try {
      profile.start = await stats(idle, 'opening');
      if (errors.length || profile.start.variance < 40 || profile.start.colors < 12) {
        return result('FAIL', errors[0] ?? 'Opening frame looks blank on ' + platform);
      }
      if (!steps) continue;
      for (let run = 0; run < 2; run++) {
        const page = await open();
        const observations = [];
        const choices = [];
        profile.runs.push(observations);
        try {
          let before = await stats(page, run + '-start');
          for (const [i, step] of steps.entries()) {
            const visible = p => p.getByText(step.expect, { exact: true }).filter({ visible: true }).first();
            if (await hasPlayerText(page, step.expect)) return result('FAIL', 'Expected change already visible before input ' + i);
            if (typeof step.key === 'string' && step.key.trim()) {
              if (touch) return result('PENDING', 'A touch route needs manual play review');
              await page.keyboard.press(step.key);
            } else {
              choices.push({ choice: await playerClick(page, step.click, { touch, stroke:step.stroke, observeChoice: true }) });
            }
            await waitForPaint(page, visible(page));
            await checkPlayerText(page, step, BROWSER_READY_MS);
            const after = await stats(page, run + '-' + i);
            const restart = mode === 'finite' && i === steps.length - 1;
            const context = platform + ' run ' + (run + 1) + ' play.steps[' + i + '] ';
            if (before.hash === after.hash) return result('FAIL', context +
              'No distinct input response: identical screenshots before and after input');
            const onOpening = await hasPlayerText(idle, step.expect);
            if (!restart && onOpening) return result('FAIL', context +
              'No distinct input response: expected text also appeared without input');
            if (restart && !onOpening) return result('FAIL', context + 'Retry did not restore opening state');
            if (errors.length) return result('FAIL', errors[0]);
            observations.push({ step: i, observed: step.expect, hash: after.hash,
              ...(step.stroke && {stroke:step.stroke}), ...(step.alsoVisible && { alsoVisible: step.alsoVisible }) });
            before = after;
          }
          const repeated = repeatedChoiceOrder(choices);
          if (repeated.length) (profile.repeatedChoices ??= []).push({ run: run + 1, groups: repeated });
        } catch (error) {
          const i = observations.length;
          const step = steps[i];
          if (error instanceof CompanionTextError) {
            return result('FAIL', `${platform} run ${run + 1} play.steps[${i}] ${error.message}`);
          }
          if (!step || (error?.name !== 'TimeoutError' && !(error instanceof LockedViewportError))) throw error;
          const describe = value => JSON.stringify(value).slice(0, 180);
          const action = step.key?.trim?.() ? 'key ' + describe(step.key) : 'click ' + describe(step.click);
          return result('FAIL', `${platform} run ${run + 1} play.steps[${i}] ${action}, expected exact visible text ${describe(step.expect)}: ${await playFailure(page, step, error)}`);
        } finally { await page.close(); }
      }
    } finally { await idle.close(); }
  }
  return steps ? result('PASS', 'Repeated visible input transitions on each declared platform' + choiceHint(profiles))
    : result('PENDING', 'Opening checked. Verify the interactions and add play steps before admission.');
}

export function choiceHint(profiles) {
  const total = profiles.reduce((n, p) => n + p.runs.length, 0);
  const hits = profiles.reduce((n, p) => n + (p.repeatedChoices?.length ?? 0), 0);
  return hits ? `. In ${hits}/${total} replays at least one button group repeated the same positions across 3+ option sets. Check whether blind picks can win.` : '';
}

export async function agent({ browser, pkg, base }) {
  const { openGame } = await import('../../core/runtime.mjs');
  const game = await openGame(browser, pkg, base);
  try {
    if (!game.agentReady) throw new Error(game.readinessError || 'Agent unavailable');
    const episodes = await game.page.evaluate(() => [7, 11, 23].map(seed => {
      const episode = window.__GA_AGENTS__.episode('random', seed, { maxSteps: 16, keepTrace: true });
      return { seed, steps: episode.trace.length, error: episode.error, invalid: episode.nonfinite.length };
    }));
    const ok = !game.errors.length && episodes.every(row => row.steps > 0 && !row.error && !row.invalid);
    return { status: ok ? 'PASS' : 'FAIL', summary: 'Browser agent transitions over three seeds',
      details: { episodes, errors: game.errors } };
  } finally { await game.context.close(); }
}

export { inspectActions } from './experience/actions.mjs';
