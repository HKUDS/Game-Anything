import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { initGame } from '../lib/init.mjs';
import { installReuse, loadReuseCatalog } from '../lib/reuse.mjs';
import { choiceHint } from '../lib/player.mjs';
import { repeatedChoiceOrder } from '../../core/input-failure.mjs';
import { idleComponentReason, observeReuse, reuseFeedback } from '../lib/reuse-observe.mjs';
import { sha256 } from '../lib/reuse-files.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const read = (file) => JSON.parse(readFileSync(file, 'utf8'));

async function consumer(t, invoke) {
  const temporary = mkdtempSync(path.join(os.tmpdir(), 'ga-reuse-observe-'));
  t.after(() => rmSync(temporary, { recursive: true, force: true }));
  const directory = path.join(temporary, 'consumer-probe');
  initGame(repo, directory, { from: path.join(repo, 'games/objection'), id: 'consumer-probe', title: 'Consumer Probe' }, () => {});
  const original = read(path.join(directory, 'ga.json'));
  // Keep real source attribution, but make this a small consumer probe rather
  // than presenting a browser transport test as a complete new game.
  rmSync(path.join(directory, 'game'), { recursive: true });
  mkdirSync(path.join(directory, 'game'));
  writeFileSync(path.join(directory, 'ga.json'), JSON.stringify({
    id: 'consumer-probe', title: 'Consumer Probe', genre: 'interaction probe', entry: 'game/index.html',
    version: '0.1.0', license: original.license, derivedFrom: original.derivedFrom,
    viewport: { width: 640, height: 360 }, claims: { knowledge: false, agents: false, audio: false },
  }));
  await installReuse(directory, ['garden-transfer'], await loadReuseCatalog());
  writeFileSync(path.join(directory, 'game/index.html'), `<!doctype html><html><head>
    <meta charset="utf-8"><link rel="icon" href="data:,"><title>Consumer Probe</title>
    <style>body{font:24px sans-serif;background:#f5efe4;color:#342d27;padding:30px}button{font:inherit;padding:16px}</style>
    </head><body><h1>Component consumer probe</h1><p id="amount">6 / 0 / 0</p>
    <button id="advance">${invoke ? 'Transfer to second container' : 'Click without calling the component'}</button>
    <p id="count">0 interactions</p><script type="module" src="./main.js"></script></body></html>`);
  writeFileSync(path.join(directory, 'game/main.js'), `
    import { create } from './reuse/garden-transfer/index.mjs';
    let amount = [6, 0, 0], interactions = 0;
    document.querySelector('#advance').addEventListener('click', () => {
      interactions++;
      ${invoke ? 'amount = create({}).step([6, 4, 2], amount, [2, 2, 2], 0, 1).amount;' : ''}
      document.querySelector('#amount').textContent = amount.join(' / ');
      document.querySelector('#count').textContent = interactions + ' interactions';
    });
    window.__GA__ = { version: 1, state: () => ({ amount: [...amount], interactions }) };
  `);
  const scenario = path.join(temporary, 'scenario.json');
  writeFileSync(scenario, JSON.stringify({ version: 1, cases: [{
    id: invoke ? 'actual-transfer' : 'unrelated-control', seed: 1,
    events: [{ kind: 'click', target: '#advance' }],
    expect: { source: 'state', path: [invoke ? 'amount' : 'interactions'],
      equals: invoke ? [2, 4, 0] : 1, changes: true },
  }] }));
  return { directory, scenario };
}

test('a loaded component without a call is not credited as input execution in a real browser', { timeout: 60000 }, async (t) => {
  const { directory, scenario } = await consumer(t, false);
  const observed = await observeReuse(directory, scenario);
  assert.equal(observed.status, 'PASS');
  const row = observed.cases[0];
  assert.equal(row.initialization.find(({ id }) => id === 'garden-transfer').loaded, true);
  assert.deepEqual(row.inputExecution.find(({ id }) => id === 'garden-transfer')?.calls ?? [], []);
  assert.equal(row.events[0].kind, 'click');
  const feedback = reuseFeedback(directory);
  assert.equal(feedback.evidenceStatus, 'current-local-observation');
  assert.equal(feedback.starter.id, 'objection');
  assert.equal(feedback.modules[0].game, 'garden');
  assert.equal(feedback.modules[0].executedDuringInput, false);
  assert.equal(feedback.modules[0].effectiveContribution, 'unverified');
});

test('real input records component calls and visible state, while stale builds or screenshots lose execution evidence', { timeout: 60000 }, async (t) => {
  const { directory, scenario } = await consumer(t, true);
  const observed = await observeReuse(directory, scenario);
  assert.equal(observed.status, 'PASS');
  const row = observed.cases[0];
  assert.equal(row.status, 'PASS');
  assert.deepEqual(row.before, [6, 0, 0]);
  assert.deepEqual(row.after, [2, 4, 0]);
  assert.ok(row.inputExecution.find(({ id }) => id === 'garden-transfer').calls
    .some((call) => call.function === 'step' && call.count > 0));
  assert.equal(row.screenshots.length, 2);
  assert.notEqual(row.screenshots[0].sha256, row.screenshots[1].sha256);
  for (const shot of row.screenshots) {
    const bytes = readFileSync(path.join(directory, shot.path));
    assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(sha256(bytes), shot.sha256);
  }
  const feedback = reuseFeedback(directory);
  assert.equal(feedback.evidenceStatus, 'current-local-observation');
  assert.equal(feedback.modules[0].executedDuringInput, true);
  assert.equal(feedback.modules[0].effectiveContribution, 'unverified');

  const evidenceDir = path.join(path.dirname(directory), 'release-evidence');
  cpSync(path.join(directory, 'qa'), path.join(evidenceDir, 'qa'), { recursive: true });
  assert.equal(reuseFeedback(directory, { evidenceDir }).modules[0].executedDuringInput, true);
  writeFileSync(path.join(evidenceDir, row.screenshots[0].path), 'changed external release image');
  assert.equal(reuseFeedback(directory, { evidenceDir }).evidenceStatus, 'stale-or-incomplete');
  assert.equal(reuseFeedback(directory).evidenceStatus, 'current-local-observation');

  const shot = path.join(directory, row.screenshots[0].path), screenshot = readFileSync(shot);
  writeFileSync(shot, Buffer.concat([screenshot, Buffer.from('changed')]));
  const staleImage = reuseFeedback(directory);
  assert.equal(staleImage.evidenceStatus, 'stale-or-incomplete');
  assert.equal(staleImage.modules[0].executedDuringInput, false);
  assert.deepEqual(staleImage.modules[0].calls, []);
  assert.equal(staleImage.modules[0].effectiveContribution, 'unverified');
  writeFileSync(shot, screenshot);
  assert.equal(reuseFeedback(directory).evidenceStatus, 'current-local-observation');

  const main = path.join(directory, 'game/main.js');
  writeFileSync(main, readFileSync(main, 'utf8') + '\n// A different playable build.\n');
  const staleBuild = reuseFeedback(directory);
  assert.equal(staleBuild.evidenceStatus, 'stale-or-incomplete');
  assert.equal(staleBuild.modules[0].executedDuringInput, false);
  assert.deepEqual(staleBuild.modules[0].calls, []);
  assert.equal(staleBuild.modules[0].effectiveContribution, 'unverified');
});

test('a single function called on a pre-created component is retained after initialization', { timeout: 60000 }, async (t) => {
  const { directory, scenario } = await consumer(t, false);
  await installReuse(directory, ['sorter-sequence'], await loadReuseCatalog());
  writeFileSync(path.join(directory, 'game/main.js'), `
    import { create } from './reuse/sorter-sequence/index.mjs';
    const sorter = create();
    let interactions = 0;
    document.querySelector('#advance').onclick = () => {
      interactions = sorter.inversions([2, 1]);
      document.querySelector('#count').textContent = String(interactions);
    };
    window.__GA__ = { version: 1, state: () => ({ interactions }) };
  `);
  const observed = await observeReuse(directory, scenario);
  assert.equal(observed.status, 'PASS');
  const item = observed.cases[0].inputExecution.find(row => row.id === 'sorter-sequence');
  assert.deepEqual(item.calls.map(call => [call.function, call.count]), [['inversions', 1]]);
  assert.equal(item.calls[0].sha256, item.calls[0].scriptSha256);
});

test('play.steps observes UI-only input, rejects pre-existing text and expires on route edits', async t => {
  const { directory, scenario } = await consumer(t, true);
  const manifestFile = path.join(directory, 'ga.json');
  const manifest = read(manifestFile);
  manifest.play = { mode: 'open', steps: [
    { click: '#advance', expect: '2 / 4 / 0', alsoVisible: ['1 interactions'] }, { key: 'Enter', expect: '2 interactions' },
  ] };
  const main = path.join(directory, 'game/main.js');
  // A phone layout can hide an earlier log with the same text as a live verdict.
  const entry = path.join(directory, manifest.entry);
  writeFileSync(entry, readFileSync(entry, 'utf8').replace('<body>', '<body><div style="opacity:0">2 / 4 / 0</div><div hidden>6 / 0 / 0</div>'));
  // Like basic player verification, play.steps uses the game's default case.
  writeFileSync(main, "if (location.search) throw Error('unexpected route override');\n" +
    readFileSync(main, 'utf8').split('window.__GA__ =')[0]);
  writeFileSync(manifestFile, JSON.stringify(manifest));
  writeFileSync(scenario, JSON.stringify({ version: 1, route: 'play' }));
  const observed = await observeReuse(directory, scenario);
  assert.equal(observed.status, 'PASS', observed.cases[0].failure);
  assert.equal(observed.cases[0].events.length, 2);
  assert.equal(reuseFeedback(directory).modules[0].executedDuringInput, true);
  const reportPath = path.join(directory, 'qa/reuse/observation.json');
  assert.match(observed.cases[0].screenshots[1].path, /step-0.png$/);
  observed.cases[0].screenshots.splice(1, 1);
  writeFileSync(reportPath, JSON.stringify(observed));
  assert.equal(reuseFeedback(directory).evidenceStatus, 'stale-or-incomplete');
  manifest.play.steps[0].alsoVisible = ['0 interactions'];
  writeFileSync(manifestFile, JSON.stringify(manifest));
  const wrong = await observeReuse(directory, '@play');
  assert.equal(wrong.status, 'FAIL');
  assert.match(wrong.cases[0].failure, /Missing accompanying visible text/);
  assert.equal(reuseFeedback(directory).observation.cases[0].incompletePlayerRoute, true);
  delete manifest.play.steps[0].alsoVisible;
  manifest.play.steps[0].expect = '2 / 4';
  writeFileSync(manifestFile, JSON.stringify(manifest));
  const mismatch = await observeReuse(directory, scenario);
  assert.equal(mismatch.status, 'FAIL');
  assert.match(mismatch.cases[0].failure, /play\.steps\[0\] expected exact visible text/);
  assert.match(mismatch.cases[0].failure, /Visible partial match: "2 \/ 4 \/ 0"/);
  const feedback = reuseFeedback(directory);
  assert.equal(feedback.modules[0].executedDuringInput, true);
  assert.equal(feedback.observation.cases[0].incompletePlayerRoute, true);
  manifest.play.steps[0].expect = '6 / 0 / 0';
  writeFileSync(manifestFile, JSON.stringify(manifest));
  assert.equal(reuseFeedback(directory).evidenceStatus, 'stale-or-incomplete');
  const failed = await observeReuse(directory, scenario);
  assert.equal(failed.status, 'FAIL');
  assert.match(failed.cases[0].failure, /already visible/);
  assert.equal(reuseFeedback(directory).modules[0].executedDuringInput, false);
});

test('Native next separates a passing play route from an idle selected component and expires changed evidence', async t => {
  const { directory } = await consumer(t, false);
  const manifest = read(path.join(directory, 'ga.json'));
  manifest.play = { mode: 'open', steps: [
    { click: '#advance', expect: '1 interactions' }, { key: 'Enter', expect: '2 interactions' },
  ] };
  writeFileSync(path.join(directory, 'ga.json'), JSON.stringify(manifest));
  mkdirSync(path.join(directory, 'production'), { recursive: true });
  writeFileSync(path.join(directory, 'production/flow.json'), JSON.stringify({
    version: 9, creationMode: 'native', request: 'Water transfer', lang: 'en', created: new Date().toISOString(),
  }));
  const cli = (cmd, ...options) => execFileSync(process.execPath,
    [path.join(repo, 'harness/cli/ga.mjs'), cmd, directory, ...options], {
      encoding: 'utf8', env: { ...process.env, GA_REUSE_CATALOG: path.join(repo, 'harness/reuse/index.json') },
    });
  const next = () => JSON.parse(cli('next', '--json')).reusePlayback;
  assert.deepEqual(next(), { pending: ['garden-transfer'] });
  assert.match(cli('next'), /--observe @play/);
  assert.match(cli('reuse', '--observe', '@play'), /garden-transfer: no calls observed during input/);
  const entry = 'game/reuse/garden-transfer/index.mjs';
  assert.deepEqual(next(), { result: 'PASS', called: [], unobserved: ['garden-transfer'],
    idle: [{ id: 'garden-transfer', reason: 'loaded', entry }] });
  assert.match(cli('next'), /Loaded. Check the event handler/);
  const file = path.join(directory, 'game/main.js');
  const code = readFileSync(file, 'utf8');
  writeFileSync(file, code + '\ncreate({});');
  assert.match(cli('reuse', '--observe', '@play'), /initialization-only/);
  assert.match(cli('next'), /Called only at initialization/);
  writeFileSync(file, code.replace(/import .*?;/, ''));
  assert.match(cli('reuse', '--observe', '@play'), /no-script/);
  assert.deepEqual(next().idle, [{ id: 'garden-transfer', reason: 'no-script', entry }]);
  assert.match(cli('next'), /No script seen/);
  // A delayed import runs between the input and the UI acknowledgement.
  const delayed = code.replace(/import .*?;/, '').replace(
    "document.querySelector('#count').textContent = interactions + ' interactions';",
    `setTimeout(async () => {
      const module = await import('./reuse/garden-transfer/index.mjs');
      module.create({});
      document.querySelector('#count').textContent = interactions + ' interactions';
    }, 300);`);
  writeFileSync(file, delayed);
  assert.match(cli('reuse', '--observe', '@play'), /no calls observed during input \(loaded\)/);
  assert.deepEqual(next().idle, [{ id: 'garden-transfer', reason: 'loaded', entry }]);
  const reportFile = path.join(directory, 'qa/reuse/observation.json');
  const changed = read(reportFile);
  changed.cases[0].inputExecution[0].revision = '0'.repeat(64);
  writeFileSync(reportFile, JSON.stringify(changed));
  assert.deepEqual(next(), { result: 'PASS', called: [], invalid: ['garden-transfer'], idle: [], unobserved: [] });
  assert.match(cli('next'), /Call records inconsistent.*garden-transfer/);
  manifest.play.steps[0].expect = 'edited';
  writeFileSync(path.join(directory, 'ga.json'), JSON.stringify(manifest));
  assert.deepEqual(next(), { pending: ['garden-transfer'] });
  writeFileSync(path.join(directory, 'game/reuse/garden-transfer/index.mjs'), 'modified');
  assert.deepEqual(next(), { damaged: ['garden-transfer'] });
});

test('UI cases start fresh, capture accompanying text before retry and report contradictory outcomes', async t => {
  const { directory, scenario } = await consumer(t, true);
  const main = path.join(directory, 'game/main.js');
  writeFileSync(main, "if (location.search) throw Error('unexpected route override');\n" +
    readFileSync(main, 'utf8').split('window.__GA__ =')[0]);
  // The verdict can appear in the log before the summary panel renders.
  writeFileSync(main, readFileSync(main, 'utf8') + `
    document.querySelector('#advance').addEventListener('click', () => {
      setTimeout(() => {
        const line = document.createElement('p');
        line.textContent = 'Transfer complete';
        document.body.append(line);
      }, 250);
    });
  `);
  const step = { click: '#advance', expect: '2 / 4 / 0', alsoVisible: ['1 interactions', 'Transfer complete'] };
  const write = cases => writeFileSync(scenario, JSON.stringify({ version: 1, route: 'ui', cases }));
  const pass = { id: 'move', steps: [step, { key: 'Enter', expect: '2 interactions' }] };
  for (const invalid of [{ ...step, key: 'Enter' }, { ...step, alsoVisible: [''] }, { ...step, alsoVisble: ['lost'] }]) {
    write([{ id: 'invalid', steps: [invalid] }]);
    await assert.rejects(observeReuse(directory, scenario), /UI observation/);
  }
  write([pass, pass]);
  await assert.rejects(observeReuse(directory, scenario), /UI observation/);
  write([pass, { id: 'inconsistent', steps: [{ ...step, alsoVisible: ['0 interactions'] }] }]);
  const report = await observeReuse(directory, scenario);
  assert.equal(report.status, 'FAIL');
  const [first, second] = report.cases;
  assert.equal(first.status, 'PASS');
  assert.equal(first.events.length, 2);
  assert.match(first.screenshots[1].path, /step-0\.png$/);
  assert.ok(first.inputExecution[0].calls.length);
  assert.equal(second.status, 'FAIL');
  assert.match(second.failure, /inconsistent.steps\[0\].*Missing accompanying visible text "0 interactions"/);
  assert.equal(reuseFeedback(directory).observation.cases[1].incompletePlayerRoute, true);
  writeFileSync(path.join(directory, first.screenshots[1].path), 'changed');
  assert.equal(reuseFeedback(directory).evidenceStatus, 'stale-or-incomplete');
});

test('missing coverage, unmatched versions and script URLs alone cannot establish a loaded component', () => {
  const source = { id: 'probe', revision: 'a' };
  const sample = { ...source, loaded: false, calls: [] };
  const route = { status: 'PASS', initialization: [sample], inputExecution: [sample], scriptCoverage: [sample] };

  const reason = change => idleComponentReason([{ ...route, ...change }], source);
  assert.equal(reason({ status: 'FAIL' }), 'unverified');
  assert.equal(reason({ scriptCoverage: undefined }), 'unverified');
  assert.equal(reason({ initialization: undefined }), 'unverified');
  assert.equal(reason({ initialization: [{ ...sample, loaded: true, retained: false }] }), 'unverified');
  assert.equal(reason({ initialization: [{ ...sample, loaded: true }] }), 'unverified');
  assert.equal(reason({ initialization: [{ ...sample, revision: 'b', calls: [{ count: 1 }] }] }), 'unverified');
  assert.equal(reason({ inputExecution: [{ ...sample, loaded: true, retained: true }] }), 'loaded');
});

test('Native next preserves custom failures without selected components or a manifest route', async t => {
  const { directory, scenario } = await consumer(t, false);
  rmSync(path.join(directory, 'game/reuse'), { recursive: true });
  const main = path.join(directory, 'game/main.js');
  writeFileSync(main, readFileSync(main, 'utf8').replace(/import .*?;/, ''));
  mkdirSync(path.join(directory, 'production'), { recursive: true });
  writeFileSync(path.join(directory, 'production/flow.json'), JSON.stringify({
    version: 9, creationMode: 'native', request: 'Inspect the outcome', lang: 'en', created: new Date().toISOString(),
  }));
  const next = (...args) => execFileSync(process.execPath, [path.join(repo, 'harness/cli/ga.mjs'), 'next', directory, ...args],
    { encoding: 'utf8', env: { ...process.env, GA_REUSE_CATALOG: path.join(repo, 'harness/reuse/index.json') } });
  const check = expect => {
    writeFileSync(scenario, JSON.stringify({ version: 1, route: 'ui',
      cases: [{ id: 'fork', steps: [{ click: '#advance', expect }] }] }));
    return observeReuse(directory, scenario);
  };
  const report = await check('0 interactions');
  assert.equal(report.status, 'FAIL');
  const playback = JSON.parse(next('--json')).reusePlayback;
  assert.equal(playback.route, 'ui');
  assert.equal(playback.failures[0].id, 'fork');
  const output = next();
  assert.match(output, /fork\.steps\[0\].*already visible/);
  assert.match(output, /original scenario JSON/);
  assert.doesNotMatch(output, /--observe @play/);
  assert.equal((await check('1 interactions')).status, 'PASS');
  assert.match(next(), /Observed route PASS/);
  writeFileSync(main, readFileSync(main, 'utf8') + '\n// changed');
  assert.equal(JSON.parse(next('--json')).reusePlayback, undefined);
});

test('report repeated button order only across distinct option sets in one group', () => {
  const click = (id, slot, group = 'cards') => ({ choice: { group, slot, options: [id, id + '-b', id + '-c'] } });
  const rounds = ['a', 'b', 'c'].flatMap(id => [click(id, 1), click(id, 2), click(id, 1, 'submit')]);
  assert.deepEqual(repeatedChoiceOrder(rounds), [{ rounds: 3, slots: [1, 2] }, { rounds: 3, slots: [1] }]);
  assert.deepEqual(repeatedChoiceOrder(rounds.slice(0, 6)), []);
  assert.deepEqual(repeatedChoiceOrder([click('a', 1), click('b', 1), click('c', 2)]), []);
  assert.deepEqual(repeatedChoiceOrder([click('a', 1), click('b', 1), click('a', 1)]), []);
});

test('button diagnostics count affected replays once even if several groups repeat', () => {
  const clean = { runs: [[], []] };
  const one = { ...clean, repeatedChoices: [{ run: 2, groups: [{}, {}] }] };
  assert.equal(choiceHint([clean]), '');
  assert.match(choiceHint([clean, one]), /1\/4 replays/);
  assert.match(choiceHint([one, one]), /2\/4 replays/);
});

test('unified observation binds trusted input to public state, frames and source bytes', async t => {
  const { directory, scenario } = await consumer(t, true);
  const { observeExperience } = await import('../lib/experience/index.mjs');
  const o = await observeExperience(directory, { scenarioFile: scenario, evidenceDir: path.dirname(scenario) + '/runs' });
  assert.equal(o.result, 'PASS', o.errors.join());
  assert.equal(o.stateChanges[0].inputs[0].target, 'advance');
  assert.deepEqual(o.stateChanges[0].state.amount, [2,4,0]);
  assert.equal(o.resourceCalls[0].id, 'garden-transfer');
  for (const f of [...o.frames, ...o.evidence]) assert.equal(sha256(readFileSync(path.join(o.evidenceRoot, f.path))), f.sha256);
});

test('isolated phone audio intervention preserves another playing branch', async t => {
  const { directory, scenario } = await consumer(t,true);
  const { observeExperience } = await import('../lib/experience/index.mjs');
  const { analyzeContribution } = await import('../lib/feedback/index.mjs');
  await installReuse(directory,['bridge-chip-score'],await loadReuseCatalog());
  const script = path.join(directory,'game/main.js');
  const original = readFileSync(script,'utf8');
  const evidenceDir = path.join(path.dirname(scenario),'runs');
  writeFileSync(scenario,JSON.stringify({version:1,route:'ui',cases:[
    {id:'sound',steps:[{click:'#advance',expect:'1 interactions'}]}]}));
  async function play(muted) {
    writeFileSync(script,`import {create as sound} from './reuse/bridge-chip-score/index.mjs';
      ` + original.replace('interactions++;',`interactions++;
        const audio = new AudioContext(), other = audio.createOscillator();
        other.connect(audio.destination); other.start();
        const fx = sound({audio}); fx.setMuted(${muted}); fx.engine(true);
      `).replace("document.querySelector('#count').textContent = interactions + ' interactions';",
        `// Wait for actual audio rendering, including on slow phone emulation.
        const start = audio.currentTime;
        function showCount() {
          if (audio.currentTime - start < 0.18) return requestAnimationFrame(showCount);
          document.querySelector('#count').textContent = interactions + ' interactions';
        }
        audio.resume().then(showCount);`));
    return observeExperience(directory,{scenarioFile:scenario,platform:'phone',evidenceDir});
  }
  const active = await play(false), control = await play(true);
  for (const o of [active,control]) {
    assert.equal(o.result,'PASS',o.errors.join());
    assert.ok(o.stateChanges[0].inputs.some(e => e.pointer === 'touch'));
    assert.ok(o.audio[1].branches[0] > 0);
  }
  const resource = {...active.sources.modules.find(m => m.id === 'bridge-chip-score'),kind:'module'};
  const c = await analyzeContribution(active,{resource,control,intervention:{...resource,action:'muted',branch:1}});
  assert.equal(c.dimensions.audio,'observed');
  assert.equal(c.dimensions.mechanics,'no-effect');
  for (const e of c.evidence) assert.equal(sha256(readFileSync(path.join(evidenceDir,e.path))),e.sha256);
});

test('legacy installed traffic module reaches R1 system candidates without publishing local lessons', async t => {
  const { directory, scenario } = await consumer(t,false);
  const { observeExperience } = await import('../lib/experience/index.mjs');
  const { analyzeContribution, compareRecommendations } = await import('../lib/feedback/index.mjs');
  const { buildFeedback } = await import('../../../gamehub/feedback/index.mjs');
  const { catalogFeedback } = await import('../../../gamehub/reuse-feedback.mjs');
  const cap = read(path.join(repo,'harness/contracts/examples/catalog.json')).capabilities.find(c => c.kind === 'system');
  const candidate = {...cap,revision:cap.source.revision,matched:['simulation'],compatibility:'compatible'};
  await installReuse(directory,[cap.id],await loadReuseCatalog());
  const script = path.join(directory,'game/main.js');
  const evidenceDir = path.join(path.dirname(scenario),'runs');
  writeFileSync(scenario,JSON.stringify({version:1,route:'ui',cases:[{id:'clear',steps:[
    {click:'#advance',expect:'Cycle finished'}, {click:'#next',expect:'Moved'}]}]}));
  async function run(disabled) {
    writeFileSync(script,`
      import { create } from './reuse/traffic-queues/index.mjs';
      const next = document.createElement('button');
      next.id = 'next'; next.textContent = 'Next'; document.body.append(next);
      let queue = 2;
      window.__GA__ = {state:()=>({queue})};
      const status = document.querySelector('#count');
      next.onclick = () => status.textContent = 'Moved';
      document.querySelector('#advance').onclick = () => {
        if (!${disabled}) queue = create().approach({cycle:90,junctions:[{queues:[queue,0,0]}]},0,0,0,30).q1;
        if (queue > 0) next.style.pointerEvents = 'none';
        status.textContent = 'Cycle finished';
      };
    `);
    return observeExperience(directory,{scenarioFile:scenario,evidenceDir});
  }
  const control = await run(true), active = await run(false);
  assert.equal(control.result,'FAIL');
  assert.equal(active.result,'PASS',active.errors.join());
  const resource = {...active.sources.modules.find(m => m.id === cap.id),kind:'module'};
  const direct = await analyzeContribution(active,{resource:cap});
  assert.ok(direct.executed);
  const data = await buildFeedback({games:[{packageDir:directory,evidenceDir:active.evidenceRoot}],
    observations:[{observation:active,resources:[resource],options:{control,
      intervention:{...resource,action:'disabled',reachabilityFailure:true}}}],
    comparisons:[{before:control,after:active}]});
  assert.deepEqual(data.skipped,[]);
  assert.equal(data.contributions[0].dimensions.interaction,'improved',control.errors.join());
  assert.deepEqual(data.experiences[0].files,['game/main.js']);
  const catalog = catalogFeedback(data);
  assert.deepEqual(catalog.experiences,[]);
  for (const entry of [cap.source.entry,'index.mjs']) {
    const c = {...candidate,source:{...candidate.source,entry}};
    const peers = [{...c,id:'other'},c];
    const local = compareRecommendations('simulation',peers,{...data,context:['desktop','clear']});
    assert.equal(local.restored[0].id,cap.id);
    assert.deepEqual(local.restored[0].feedback.adopted,[active.buildDigest]);
    assert.ok(local.restored[0].feedback.experiences.length);
    assert.equal(compareRecommendations('simulation',peers,catalog).restored[0].id,cap.id);
    for (const change of [{kind:'game'},{kind:'generator'},{revision:'a'.repeat(64)},{source:undefined},
      {source:{...c.source,entry:'other.mjs'}}]) {
      assert.equal(compareRecommendations('simulation',[peers[0],{...c,...change}],data).restored[0].id,'other');
    }
  }
  const {localLessons} = await import('../lib/feedback/local.mjs');
  const pair = path.join(evidenceDir,'pair.json');
  writeFileSync(pair,JSON.stringify({schemaVersion:1,before:control.runId,after:active.runId}));
  const lookup = localLessons(pair,['desktop','clear']);
  assert.equal(lookup(candidate).find(l=>l.dimension==='route').transition.expected,'Moved');
  assert.deepEqual(lookup({...candidate,revision:'b'.repeat(64)}),[]);
  assert.deepEqual(localLessons(pair,['phone','clear'])(candidate),[]);
  writeFileSync(path.join(active.evidenceRoot,active.frames[0].path),'changed');
  assert.throws(()=>localLessons(pair,['desktop','clear']),/Frame digest mismatch/);
});
