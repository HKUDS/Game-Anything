import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { anim, targetCueEvidence } from '../lib/anim.mjs';
import { feel } from '../lib/ux.mjs';
import { loadPackage, openBrowser, serve } from '../../core/runtime.mjs';

const harnessDir = fileURLToPath(new URL('../../', import.meta.url));
const fixture = path.join(harnessDir, 'cli/test/fixtures/anim-good');
const target = { selector: '#target' };
const lower = { id: 'lower', seed: 7, prefix: [], action: 'lower', target, nextAction: 'raise' };
const win = { id: 'win', seed: 7, prefix: ['lower'], action: 'raise', target, terminal: 'won' };
const loss = { ...win, id: 'loss', seed: 8, terminal: 'lost' };

let browser;
before(async () => { browser = await openBrowser(); });
after(async () => { await browser?.close(); });

async function run(t, variant, action, cases = [lower, win, loss]) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ga-target-cue-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await cp(fixture, root, { recursive: true });
  await cp(path.join(harnessDir, '../modes/guided/skills/ga-animation/kit'), path.join(root, 'game/animation'), { recursive: true });
  await cp(path.join(harnessDir, '../modes/guided/skills/ga-build/kit/life'), path.join(root, 'game/life'), { recursive: true });
  const html = path.join(root, 'game/index.html');
  await writeFile(html, (await readFile(html, 'utf8'))
    .replace('</style>', `
      #target, #remote, #prompt, #hidden-hud { position: absolute; top: 16px; width: 96px; height: 72px; }
      #target, #prompt, #hidden-hud { left: 16px; }
      #hidden-hud { opacity: 0; }
      #remote { right: 16px; }
      #target, #remote { background: #143c43; }
      #target[data-state="1"], #remote[data-state="1"] { background: #c78827; }
      #target[data-state="2"], #remote[data-state="2"] { background: #32ae8a; }
      #target[data-state="3"], #remote[data-state="3"] { background: #b74828; }
      #prompt { background: #eaca60; text-align: center; }
      .pulse { animation: pulse .52s ease-out; }
      @keyframes pulse { from { box-shadow: inset 0 0 0 32px #fff; } to { box-shadow: inset 0 0 0 0 #fff; } }
      @media (prefers-reduced-motion: reduce) {
        .pulse:not(.keeps-running) { animation: none; }
        .hidden-alternate[data-state] { opacity: 0; }
        #raise-blocker { position: absolute; inset: 45% 40% 20%; }
      }
      </style>`)
    .replace('</main>', `
      <div id="target" class="${variant === 'hidden' ? 'hidden-alternate' : ''}"></div>
      <div id="remote"></div><div id="prompt" data-ga-prompt="raise" data-ga-feedback hidden>New prompt</div>
      <div id="hidden-hud" data-ga-hud>Unpainted HUD</div>
      ${variant === 'blocked' ? '<div id="raise-blocker" hidden></div>' : ''}
      </main>`));
  const js = path.join(root, 'game/scene.js');
  await writeFile(js, (await readFile(js, 'utf8'))
    .replace("status: () => turn < turnLimit ? 'playing' : 'won'",
      "progress: () => turn / turnLimit,\n  status: () => turn < turnLimit ? 'playing' : seed === 8 ? 'lost' : 'won'")
    .replace('  turn++;', `
      turn++;
      const choice = ${JSON.stringify(variant)};
      const cue = document.querySelector(choice === 'remote' ? '#remote' : '#target');
      if (choice === 'prompt') document.querySelector('#prompt').hidden = false;
      else if (choice === 'late') setTimeout(() => { cue.dataset.state = '1'; }, 220);
      else if (choice !== 'absent') {
        cue.dataset.state = turn === 2 && seed === 8 ? '3' : String(turn);
        cue.classList.remove('pulse');
        void cue.offsetWidth;
        cue.classList.add('pulse');
        if (choice === 'toggle' && !reduced()) cue.classList.add('keeps-running');
      }
      if (choice === 'blocked') document.querySelector('#raise-blocker').hidden = false;`)
    .replace('  random = seed;', `
      random = seed;
      for (const id of ['target', 'remote']) {
        const cue = document.getElementById(id);
        delete cue.dataset.state;
        cue.classList.remove('pulse', 'keeps-running');
      }
      document.querySelector('#prompt').hidden = true;
      const blocker = document.querySelector('#raise-blocker');
      if (blocker) blocker.hidden = true;`));
  const genManifest = path.join(root, 'ga.json');
  const manifest = JSON.parse(await readFile(genManifest, 'utf8'));
  manifest.anim.cases = cases;
  manifest.platforms = ['desktop'];
  await writeFile(genManifest, JSON.stringify(manifest));
  const pkg = loadPackage(root);
  const server = await serve(root);
  try {
    return await action({ pkg, browser, base: server.base, shotsDir: pkg.path('qa', 'shots'),
      progress: (message) => t.diagnostic(message) });
  } finally {
    await server.close();
  }
}

async function probes(ctx) {
  const rows = [];
  for (const scenario of ctx.pkg.manifest.anim.cases) rows.push(await targetCueEvidence(ctx, scenario));
  return rows;
}

test('CSS cue passes real compositor replay with reduced, live toggle, next input and named endings', async (t) => {
  const result = await run(t, 'good', (ctx) => anim({ ...ctx, fullVerification: true }));
  assert.equal(result.status, 'PASS', result.summary);
  const rows = result.details.evidence.map(({ targetEvidence }) => targetEvidence);
  for (const row of rows) {
    assert.deepEqual(row.problems, [], JSON.stringify(row));
    assert.ok(row.firstChangeMs >= 0 && row.firstChangeMs <= 96);
    assert.ok(row.browserMs > 0);
    assert.equal(JSON.parse(await readFile(row.replayPath, 'utf8')).case.id, row.id);
    t.diagnostic(`${row.id} outcome ${row.outcome}; first target change ${row.firstChangeMs.toFixed(1)} ms; live setting changed at ${row.modes['live setting change'].switchedMs.toFixed(1)} ms`);
  }
  assert.deepEqual(rows.map(({ outcome }) => outcome), ['playing', 'won', 'lost']);
  assert.equal(rows[0].nextAction, 'raise');
});

test('no cue, remote cue and unrelated prompt cannot satisfy the declared target', async (t) => {
  for (const variant of ['absent', 'remote', 'prompt']) {
    const [row] = await run(t, variant, probes, [lower]);
    assert.match(row.problems.join(' '), /no accepted target change by 96 ms/, JSON.stringify(row));
  }
});

test('a visible cue delivered after the input deadline still fails both timing checks', async (t) => {
  await run(t, 'late', async (ctx) => {
    for (const budgetMs of [96, 100]) {
      const row = await targetCueEvidence(ctx, lower, { budgetMs, acknowledgementOnly: budgetMs === 100 });
      assert.deepEqual(row.problems, [`no accepted target change by ${budgetMs} ms`]);
      assert.ok(row.modes.normal.rows.some(({ ms, cue }) => ms > budgetMs && cue > 0));
    }
  }, [lower]);
});

test('replay rejects the wrong terminal outcome and an unavailable legal prefix', async (t) => {
  const rows = await run(t, 'good', probes, [
    { ...win, terminal: 'lost' }, { ...win, prefix: ['raise'] },
    { ...win, synchronousPrefix: true, prefix: ['lower', 'lower'] },
  ]);
  assert.match(rows[0].problems.join(' '), /expected "lost".*got "won"/);
  assert.match(rows[1].problems.join(' '), /prefix action "raise" is unavailable/);
  assert.match(rows[2].problems.join(' '), /prefix action "lower" is unavailable/);
});

test('the reduced alternative must remain visible, allow another input, and work after a live toggle', async (t) => {
  for (const [variant, diagnostic] of [
    ['hidden', /reduced.*target.*visible/i],
    ['blocked', /reduced.*next action.*raise.*clickable/i],
    ['toggle', /live setting change.*keeps moving/i],
  ]) {
    const [row] = await run(t, variant, probes, [lower]);
    assert.match(row.problems.join(' '), diagnostic, JSON.stringify(row));
  }
});

test('full animation verification requires both named results where the game supports them', async (t) => {
  const outcome = await run(t, 'good', (ctx) => anim({ ...ctx, fullVerification: true }), [lower, win]);
  assert.equal(outcome.status, 'FAIL');
  assert.match(outcome.summary, /missing.*named.*lost/i);
  const contradiction = await run(t, 'good', (ctx) => {
    ctx.pkg.manifest.ux = { loss: 'none' };
    return anim({ ...ctx, fullVerification: true });
  });
  assert.match(contradiction.summary, /named "lost" target contradicts ux.loss: none/);
});

test('U18 cannot count unrelated visible prompts as a selected world response', async (t) => {
  const selectedFeel = (ctx) => feel(ctx);
  assert.equal((await run(t, 'good', selectedFeel, [lower])).status, 'PASS');
  const { id, seed, prefix, action } = lower;
  const legacy = await run(t, 'prompt', selectedFeel, [{ id, seed, prefix, action }]);
  assert.equal(legacy.status, 'PASS', legacy.summary);
  const bad = await run(t, 'prompt', selectedFeel, [lower]);
  assert.equal(bad.status, 'FAIL');
  assert.match(bad.summary, /target change/);
  t.diagnostic(`prompt-only fixture: legacy U18 ${legacy.status}, selected U18 ${bad.status}`);
});
