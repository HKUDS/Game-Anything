import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import sharp from 'sharp';
import { captureArtPlay, greyboxMotionProblems, openCheckpoint, recordCheckpoint } from '../lib/checkpoint.mjs';
import { loadPackage, openBrowser, serve } from '../../core/runtime.mjs';

const scenePlan = `| Scene | Target | Visible before | Visible after | Reduced equivalent |
| --- | --- | --- | --- | --- |
| decision | Gate | Slats down | Gate raises | Slats held up |
| mistake | Gate | Slats down | Stop mark on the slats | Fixed stop mark |
| ending | Gate and channel | Water behind the gate | Water clears or backs up | Water and gate hold their terminal positions |
`;
const move = (id, key, equals) => ({
  id, events: [{ kind: 'key', key }], expect: { source: 'state', path: ['position'], equals },
});
const release = { ...move('release', 'ArrowUp', 'open'), expect: { source: 'state', path: ['position'], changes: true } };
const blocked = move('blocked', 'ArrowDown', 'shut');
const success = move('clear', 'Enter', 'clear');
const failure = move('flood', 'End', 'flood');

async function fixture(t, { changeReducedRules = false, silentRejection = false } = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ga-greybox-motion-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const write = async (relative, value) => {
    const file = path.join(root, relative);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value));
  };
  const manifest = { id: 'sluice', title: 'XXX', version: '0.1.0', genre: 'puzzle',
    entry: 'game/Water gate.html', claims: { knowledge: false }, platforms: ['desktop'],
    i18n: { locales: ['en', 'zh-CN'], default: 'en' } };
  await write('ga.json', manifest);
  await write('production/flow.json', { version: 3, lang: 'en' });
  await write('design/animation.md', scenePlan);
  await write('design/art-play.json', { version: 1, seed: 17, firstMove: { desktop: release },
    outcomes: { platform: 'desktop', locale: 'en', success, failure },
    motion: { reject: blocked } });
  await write(manifest.entry, `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1">
  <style>body { background:#efe8db; color:#274239; font:24px system-ui; }
  main { width:60%; margin:2rem auto; } #gate { padding:4rem; background:#be9769; }
  .open #gate { background:#7fae91; }
  @media (prefers-reduced-motion:reduce) { .open #gate { background:#b2c98a; } }</style>
  <main><h1>Sluice</h1><div id="gate">Shut</div></main><script>
    const params = new URLSearchParams(location.search);
    document.documentElement.lang = params.get('lang') || 'en';
    let position = 'shut';
    window.__GA__ = { version: 1, state: () => ({ position }),
      status: () => position === 'clear' ? 'won' : position === 'flood' ? 'lost' : 'playing' };
    window.addEventListener('keydown', ({ key, isTrusted }) => {
      if (!isTrusted || params.get('seed') !== '17') return;
      if (key === 'ArrowUp') {
        position = ${changeReducedRules} && matchMedia('(prefers-reduced-motion:reduce)').matches ? 'diverted' : 'open';
        document.body.className = 'open';
        gate.textContent = 'Open';
      }
      if (key === 'ArrowDown' && !${silentRejection}) gate.textContent = 'Shut · obstruction';
      if (key === 'Enter') { position = 'clear'; gate.textContent = 'Water cleared'; history.replaceState(null, '', '#result'); }
      if (key === 'End') { position = 'flood'; gate.textContent = 'Water backed up'; }
    });
  </script></html>`);
  const browser = await openBrowser();
  const server = await serve(root);
  let art;
  try {
    const [capture] = await captureArtPlay({ pkg: loadPackage(root), browser, base: server.base });
    art = { capture, ...JSON.parse(await readFile(path.join(root, capture))) };
  } finally { await Promise.all([browser.close(), server.close()]); }
  await write('design/slice-scores.json', { reviewer: 'Fixture observer', artReview: { capture: art.capture,
    object: { shot: art.firstMove[0].contact, what: 'Wooden gate' },
    success: { shot: art.results.success.shot, because: 'Water cleared the channel' },
    failure: { shot: art.results.failure.shot, because: 'Water backed up behind the closed slats' } } });
  return { root, write, manifest, art };
}

test('guided greybox drives the exact player link and binds one motion capture to the owner verdict', async (t) => {
  const { root, write, manifest, art } = await fixture(t);
  const approve = (revision) => recordCheckpoint(root, 'greybox', { revision, verdict: 'approve', note: 'Fixture approval' });
  await assert.rejects(approve('a'.repeat(64)), /missing motion evidence/);
  const planPath = 'design/art-play.json';
  const plan = JSON.parse(await readFile(path.join(root, planPath)));
  const motionPlan = { ...plan, motion: { ...plan.motion, accept: { ...release, id: 'lift-gate' } } };
  await write(planPath, { ...motionPlan, firstMove: { desktop: { ...release, id: 'changed-style-witness' } } });
  await assert.rejects(openCheckpoint(root, 'greybox'), /art capture is for an older plan or route/);
  await write(planPath, motionPlan);
  const review = await openCheckpoint(root, 'greybox');
  t.after(review.close);
  const html = await fetch(review.url).then((res) => res.text());
  const english = html.match(/href="([^"]+)" lang="en"/u)[1].replaceAll('&amp;', '&');
  const motion = JSON.parse(await readFile(path.join(root, review.motionCapture)));
  assert.equal(motion.url, new URL(english, review.url).href);
  assert.equal(new URL(motion.url).searchParams.get('seed'), '17');
  assert.equal(motion.artCapture, art.capture);
  assert.equal(motion.cases.noInput.after, 'shut');
  assert.equal(motion.cases.reject.after, 'shut');
  assert.notEqual(motion.frames['no-input.png'], motion.frames['reject.png']);
  assert.equal(motion.cases.accept.after, motion.cases.reduced.after);
  assert.notEqual(motion.frames['accept.png'], motion.frames['reduced.png']);
  assert.equal(motion.cases.win.status, 'won');
  assert.equal(motion.cases.loss.status, 'lost');
  for (const name of ['win.webp', 'loss.webp']) {
    const { pages } = await sharp(path.join(root, path.dirname(review.motionCapture), name)).metadata();
    assert.ok(pages >= 2);
  }
  const { decision } = await approve(review.revision);
  assert.equal(decision.motionCapture, review.motionCapture);
  assert.deepEqual(greyboxMotionProblems(root, manifest, decision), []);
  await write('design/animation.md', scenePlan.replace('Slats held up', 'Slats held above the marked line'));
  await assert.rejects(approve(review.revision), /review revision differs/);
  assert.match(greyboxMotionProblems(root, manifest, decision)[0], /older build or motion review/);
  await write('design/animation.md', scenePlan);
  await write(path.join(path.dirname(review.motionCapture), 'reduced.png'), 'tampered');
  await assert.rejects(approve(review.revision), /motion frame reduced\.png is missing or changed/);
});

test('the same accepted input changing its outcome under reduced motion blocks the greybox', async (t) => {
  const { root } = await fixture(t, { changeReducedRules: true });
  await assert.rejects(openCheckpoint(root, 'greybox'), /release: reduced motion did not reach the same accepted state/);
  await assert.rejects(readFile(path.join(root, 'production/checkpoints.json')), { code: 'ENOENT' });
});

test('an unchanged rejection state without a visible response blocks the greybox', async (t) => {
  const { root } = await fixture(t, { silentRejection: true });
  await assert.rejects(openCheckpoint(root, 'greybox'), /blocked: the rejection did not paint a different frame/);
});
