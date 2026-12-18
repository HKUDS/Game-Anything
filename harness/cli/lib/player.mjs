import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { imageStats, BROWSER_READY_MS } from '../../core/runtime.mjs';
import { gamePlatforms, platformViewport } from './presentation.mjs';

// No submission scripts are imported by the verifier. Replay actual UI events
// twice, with a separate idle control, on every advertised input surface.
export async function player({ browser, base, pkg, shotsDir }) {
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
  mkdirSync(shotsDir, { recursive: true });
  for (const platform of gamePlatforms(m)) {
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
        profile.runs.push(observations);
        try {
          let before = await stats(page, run + '-start');
          for (const [i, step] of steps.entries()) {
            const visible = p => p.getByText(step.expect, { exact: true }).first();
            if (await visible(page).isVisible()) return result('FAIL', 'Expected change already visible before input ' + i);
            if (typeof step.key === 'string' && step.key.trim()) {
              if (touch) return result('PENDING', 'A touch route needs manual play review');
              await page.keyboard.press(step.key);
            } else {
              const target = page.locator(step.click);
              if (touch) await target.tap();
              else await target.click();
            }
            await visible(page).waitFor({ state: 'visible' });
            const after = await stats(page, run + '-' + i);
            const restart = mode === 'finite' && i === steps.length - 1;
            if (before.hash === after.hash || (!restart && await visible(idle).isVisible())) {
              return result('FAIL', 'No distinct input response at step ' + i);
            }
            if (restart && !(await visible(idle).isVisible())) return result('FAIL', 'Retry did not restore opening state');
            if (errors.length) return result('FAIL', errors[0]);
            observations.push({ step: i, observed: step.expect, hash: after.hash });
            before = after;
          }
        } finally { await page.close(); }
      }
    } finally { await idle.close(); }
  }
  return steps ? result('PASS', 'Repeated visible input transitions on each declared platform')
    : result('PENDING', 'Opening checked. Verify the interactions and add play steps before admission.');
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
