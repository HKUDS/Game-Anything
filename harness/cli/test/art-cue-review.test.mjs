import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { captureObjectReview, judgeObjectReview, judgePackReview, runCueReview, validateCueScenes } from '../lib/artchecks.mjs';
import { detectTier } from '../lib/art-tiers.mjs';
import { loadPackage, openBrowser, serve } from '../../core/runtime.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const packs = ['cozy-pixel', 'ink-and-paper', 'bold-comic'];
const scene = {
  id: 'opening', seed: 1, prefix: [], action: 'flip', expect: 'playing',
  width: 390, height: 844, view: 'phone', locale: 'en', settleMs: 50,
  choices: ['The gate opened', 'The gate closed'], changed: 'The gate opened',
};
const terminal = {
  ...scene, id: 'result', prefix: ['flip'], expect: 'won', changed: 'The gate closed',
  overlays: [{ phase: 'end', method: 'hint', role: 'gate', state: 'closed' }],
};

async function fixture(root, pack, appearance) {
  const dir = path.join(root, appearance);
  const game = path.join(dir, 'game');
  await mkdir(game, { recursive: true });
  await writeFile(path.join(dir, 'ga.json'), JSON.stringify({
    id: 'gate-diagram', title: 'XXX', template: 'gate-diagram', genre: 'puzzle',
    entry: 'game/index.html', version: '1', claims: { knowledge: false }, templateStyle: { pack },
  }));
  await writeFile(path.join(game, 'rules.js'), `
    let n = 0;
    export const rules = {
      version: 1, state: () => ({ n }), status: () => n === 2 ? 'won' : 'playing',
      legalActions: () => n === 2 ? [] : [{ id: 'flip' }],
      reset: () => { n = 0; }, step: () => { n++; },
    };
  `);
  const treatment = {
    'cozy-pixel': 'border:8px solid #432414;background:#e8c795',
    'ink-and-paper': 'border:2px dotted #38231c;border-radius:9px;background:#f3e3cc',
    'bold-comic': 'border:5px double #111;border-radius:25px;background:#fadb63',
    recolor: 'border:8px solid #161b31;background:#d8e3fe',
  }[appearance] ?? 'border:8px solid #432414;background:#e8c795';
  await writeFile(path.join(game, 'index.html'), `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>body {margin:0;background:#fff;color:#181512} #flip {position:absolute;left:50px;top:90px;width:100px;height:80px;
box-sizing:border-box; ${treatment}} [hidden] {display:none} #cue {position:absolute;left:66px;top:114px;width:64px;
height:32px;pointer-events:none;background:#f5eee0;color:#181512;font: bold 15px system-ui;text-align:center}
#cue[data-look-state=open] {background:#26392d;color:#fff}
#cue[data-look-state=closed] {background:#701a20;color:#fff}
#cover {position:absolute;left:50px;top:90px;width:100px;height:80px;background:#eee}</style>
<button id="flip" data-ga-action="flip" aria-label="Flip gate"></button>
<output id="cue" data-look="hint" data-look-role="gate"></output><b id="turn"></b>
${appearance === 'covered' ? '<div id="cover"></div>' : ''}
<script type="module">
import { rules } from './rules.js';
const cue = document.querySelector('#cue');
const generic = ${appearance === 'generic'}, missing = ${appearance === 'missing-state'};
function draw() {
  const { n } = rules.state();
  document.querySelector('#turn').textContent = n;
  cue.dataset.lookState = generic ? 'still' : ['ready', 'open', 'closed'][n];
  cue.textContent = generic ? 'Gate' : ['Ready', 'Open', 'Closed'][n];
  cue.hidden = missing && n === 2;
}
window.__GA__ = { ...rules, reset() { rules.reset(); draw(); }, step() { rules.step(); draw(); } };
document.querySelector('#flip').onclick = () => window.__GA__.step();
draw();
</script></html>`);
  return dir;
}

const response = (trial, overrides = {}) => ({
  pack: trial.pack, changed: trial.scenario.changed, cueVisible: true, contrastReadable: true,
  notes: 'Fixture ballot for the rendered gate state', ...overrides,
});
const ballotsFor = (receipt, answer) => ({
  reviewDigest: receipt.reviewDigest, reviewer: 'test-reader',
  responses: Object.fromEntries(receipt.trials.map((trial) => [trial.id, answer(trial)])),
});

test('scene plans can demand the draw state shipped by the duel renderer', () => {
  assert.doesNotThrow(() => validateCueScenes([{ ...terminal, expect: 'draw' }]));
});

test('scene plans reject a fabricated terminal status', () => {
  assert.throws(() => validateCueScenes([{ ...terminal, expect: 'complete' }]), /expected status/);
});

test('live matched crops preserve a lean diagram in reduced motion and expose generic and covered targets', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ga-cues-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const browser = await openBrowser();
  t.after(() => browser.close());
  const cases = [
    { appearance: 'cozy-pixel', outcome: 'PASS', readable: true },
    { appearance: 'generic', outcome: 'FAIL', readable: false },
    { appearance: 'covered', outcome: 'FAIL', readable: false },
  ];
  for (const { appearance, outcome, readable } of cases) {
    const pkg = loadPackage(await fixture(root, packs[0], appearance));
    const server = await serve(pkg.root);
    const board = path.join(root, appearance + '-board');
    let receipt;
    try {
      receipt = await captureObjectReview({ pkg, browser, base: server.base, board,
        scenarios: [scene, { ...scene, id: 'reduced', motion: 'reduce' }] });
    } finally { await server.close(); }
    const votes = ballotsFor(receipt, (trial) => response(trial, readable ? {} : { changed: 'unclear', cueVisible: false }));
    assert.equal((await judgeObjectReview({ pkg, board, receipt, ballots: votes, builder: 'test-builder' })).status, outcome);
    for (const trial of receipt.trials) {
      if (appearance === 'covered') {
        assert.match(trial.error, /covered, or unreachable/);
        assert.ok(trial.diagnostic?.file);
        continue;
      }
      const { start, contact, end } = trial.images;
      assert.equal(start.crop.sha256 === end.crop.sha256, !readable, appearance);
      assert.equal(contact.crop.sha256, end.crop.sha256);
      const crop = await sharp(path.join(board, start.crop.file)).metadata();
      assert.equal(crop.width, trial.region.width);
      assert.equal(crop.height, trial.region.height);
      const html = await readFile(path.join(board, 'index.html'), 'utf8');
      assert.ok(html.includes(start.frame.file) && html.includes(end.crop.file));
    }
  }
});

test('same-scene pack gate counts identification, refuses missing overlays and binds ballots and owner review to current captures', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ga-packs-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const candidates = await Promise.all(packs.map(async (pack) => ({ pack, root: await fixture(root, pack, pack) })));
  candidates.push({ pack: 'recolor-only', control: 'recolor', original: packs[0], root: await fixture(root, 'recolor-only', 'recolor') },
    { pack: packs[0], control: 'missing-state', original: packs[0], root: await fixture(root, packs[0], 'missing-state') });
  const groups = [{ template: 'gate-diagram', candidates, ruleFiles: ['game/rules.js'], scenarios: [scene, terminal] }];
  const board = path.join(root, 'blind');
  const planFile = path.join(root, 'plan.json');
  const receiptFile = path.join(root, 'receipt.json');
  const builder = 'test-builder';
  await writeFile(planFile, JSON.stringify({ mode: 'pack', groups, board, receipt: receiptFile, builder }));
  const capture = await runCueReview({ repo, planFile });
  assert.equal(capture.status, 'NOT_RUN');
  const receipt = JSON.parse(await readFile(receiptFile, 'utf8'));
  assert.equal(receipt.trials.filter(({ error }) => error).length, 0, JSON.stringify(receipt.trials.filter(({ error }) => error)));
  const blind = await readFile(path.join(board, 'index.html'), 'utf8');
  assert.doesNotMatch(blind, /missing-state|gate-diagram/);
  const ownerBoard = await readFile(capture.ownerBoard, 'utf8');
  assert.match(ownerBoard, /gate-diagram.*opening/s);
  assert.doesNotMatch(ownerBoard, /recolor-only/);
  assert.ok(receipt.trials.some((row) => row.control === 'missing-state' && row.missingOverlays.length));
  const decide = (ballots, owner) => judgePackReview({ repo, groups, board, receipt, ballots, owner, builder });
  const correct = (trial) => response(trial, trial.control === 'recolor' ? { pack: packs[0] } : {});
  const votes = ballotsFor(receipt, correct);
  const owner = { reviewer: 'test-owner', reviewDigest: receipt.reviewDigest, approve: true, notes: 'Fixture comparison' };
  assert.equal((await decide(votes)).status, 'NOT_RUN');
  const ballotsFile = path.join(root, 'ballots.json');
  const ownerFile = path.join(root, 'owner.json');
  await writeFile(ballotsFile, JSON.stringify(votes));
  await writeFile(ownerFile, JSON.stringify(owner));
  const pass = await runCueReview({ repo, planFile, ballotsFile, ownerFile });
  assert.equal(pass.status, 'PASS', JSON.stringify(pass));
  assert.equal(pass.details.correct, 6);
  assert.deepEqual(pass.details.controls, { recolor: true, missingState: true });
  const bad = ballotsFor(receipt, (trial) => trial.pack === packs[1] ? response(trial, { pack: packs[0] }) : correct(trial));
  assert.equal((await decide(bad, owner)).status, 'FAIL');
  const miscalibrated = ballotsFor(receipt, response);
  assert.equal((await decide(miscalibrated, owner)).details.controls.recolor, false);
  const lowContrast = ballotsFor(receipt, (trial) => trial.pack === packs[2]
    ? response(trial, { contrastReadable: false }) : correct(trial));
  assert.equal((await decide(lowContrast, owner)).status, 'FAIL');
  await writeFile(path.join(candidates[0].root, 'game', 'rules.js'), '// updated\n');
  assert.match((await decide(votes, owner)).summary, /changed/);
});

test('host tool availability can be declared alongside a configured CLI image provider', async () => {
  const probes = { fetch: async () => { throw new Error('offline'); }, which: () => null, platform: 'linux', arch: 'x64' };
  const { facts, ready, notes } = await detectTier({
    GA_HOST_IMAGE_TOOL: 'image_tool', GA_LOCAL_IMAGE_CMD: 'generator {out}',
  }, probes);
  assert.deepEqual([facts.hostImage.status, facts.hostImage.tool, ready.image], ['available', 'image_tool', 'local']);
  assert.match(notes[0], /host image tool: image_tool/);
});

test('a CLI generator and a malformed host declaration grant no host capability', async () => {
  const probes = { fetch: async () => { throw new Error('offline'); }, which: () => null, platform: 'linux', arch: 'x64' };
  const env = { GA_LOCAL_IMAGE_CMD: 'generator {out}' };
  assert.equal((await detectTier(env, probes)).facts.hostImage.status, 'unknown');
  const invalid = await detectTier({ ...env, GA_HOST_IMAGE_TOOL: 'bad command' }, probes);
  assert.equal(invalid.facts.hostImage.status, 'unknown');
  assert.equal(invalid.ready.image, 'local');
});
