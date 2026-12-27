import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { inspectStarter } from '../../harness/cli/lib/starter-card.mjs';
import { sha256 } from '../../harness/cli/lib/reuse-files.mjs';
import { serve, openBrowser } from '../../harness/core/runtime.mjs';

// Explicit local replay only. Never run contributor code during catalog generation.
export async function captureRoute(game, out, steps, viewport = { width: 1280, height: 720 }) {
  const card = inspectStarter(game);
  const server = await serve(game);
  let browser;
  try {
    browser = await openBrowser();
    const page = await browser.newPage({ viewport, serviceWorkers: 'block' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', r => new URL(r.request().url()).origin === server.base ? r.continue() : r.abort());
    await page.goto(server.base + '/' + card.declared.entry + '?seed=1');
    await page.waitForFunction(() => window.__GA__);
    mkdirSync(out, { recursive: true });
    const frames = [];
    for (const { selector, phase, expected } of [{}, ...steps]) {
      if (selector) await page.locator(selector).click({ timeout: 15000 });
      if (phase) await page.waitForFunction(p => window.__GA__.state().live?.phase === p, phase, { timeout: 15000 });
      if (expected) await page.waitForFunction(fields => Object.entries(fields).every(([key,value]) => window.__GA__.state().live?.[key] === value), expected, { timeout: 15000 });
      const state = await page.evaluate(() => window.__GA__.state().live ?? window.__GA__.status());
      const file = frames.length + '.png';
      const image = await page.screenshot();
      writeFileSync(path.join(out, file), image, { flag: 'wx' });
      frames.push({ file, sha256: sha256(image), selector, state });
    }
    if (errors.length || card.source.buildDigest !== inspectStarter(game).source.buildDigest) throw Error('Replay failed: ' + errors.join(','));
    const record = { id: card.source.id, revision: card.source.buildDigest, viewport, browser: browser.version(), seed: 1, frames };
    writeFileSync(path.join(out, 'route.json'), JSON.stringify(record, null, 2), { flag: 'wx' });
    return record;
  } finally { await browser?.close(); await server.close(); }
}

export function mechanicCard(guide, record) {
  if (record.id !== guide.id || record.revision !== guide.revision || record.frames.length < 2) throw Error('Unmatched replay');
  return { id: guide.id, revision: guide.revision, seed: record.seed, viewport: record.viewport,
    decisions: record.frames.slice(1).map((frame, i) => ({ action: frame.selector,
      observedBefore: record.frames[i].state, result: frame.state, evidence: frame.sha256 })),
    implementationClues: guide.calls, limitations: ['Observed route only. Other choices and causal effects are unverified.'] };
}
