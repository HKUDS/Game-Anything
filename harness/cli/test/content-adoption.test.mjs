import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync,
  realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { boundAdoptionProblem } from '../lib/init.mjs';
import { loadPackage, openBrowser, openGame, serve } from '../../core/runtime.mjs';
import { caseText, guidedOptions, sourceEvidence } from './fixtures/guided-rule-card.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const realCli = path.join(repo, 'harness/cli/ga.mjs');
const template = 'modes/guided/templates/card-duel';
const structurePath = 'integrations/skills/ga-game-design/structures/card-duel.json';
const structureBytes = readFileSync(path.join(repo, structurePath));
const { version } = JSON.parse(structureBytes);
const sha = (data) => createHash('sha256').update(data).digest('hex');
const structure = { id: 'card-duel', version, sha256: sha(structureBytes) };
const read = (root, file) => JSON.parse(readFileSync(path.join(root, file), 'utf8'));
const write = (root, file, value) => {
  const destination = path.join(root, file);
  mkdirSync(path.dirname(destination), { recursive: true });
  writeFileSync(destination, typeof value === 'string' ? value : JSON.stringify(value));
};
const run = (cli, ...args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', timeout: 60000 });
const receipt = 'production/adoption.json';
const contentFile = 'design/subject.json';
const quotes = ['The rival sets the pace', 'The reading moves toward a target', 'Two values compete for the socket',
  'The card changes the recorded total', 'The lock lights the table', 'The meter sits above the card',
  'A narrow miss settles both seats', 'A retry deals a fresh choice'];
const wait = 'Hold the card until the next draw';
const concept = `# Concepts\n\n${quotes.join('. ')}. ${wait}.\n`;

let scratch, fixtureCli;
before(() => {
  scratch = mkdtempSync(path.join(tmpdir(), 'ga-adopt-test-'));
  const mirror = path.join(scratch, 'checkout');
  cpSync(path.join(repo, 'harness'), path.join(mirror, 'harness'), { recursive: true });
  cpSync(path.join(repo, 'modes'), path.join(mirror, 'modes'), { recursive: true });
  cpSync(path.join(repo, 'integrations'), path.join(mirror, 'integrations'), { recursive: true });
  cpSync(path.join(repo, 'package.json'), path.join(mirror, 'package.json'));
  symlinkSync(realpathSync(path.join(repo, 'node_modules')), path.join(mirror, 'node_modules'), 'junction');
  symlinkSync(path.join(repo, 'gamehub'), path.join(mirror, 'gamehub'), 'junction');
  const manifest = read(mirror, `${template}/template.json`);
  write(mirror, `${template}/template.json`, { ...manifest, materializer: { module: './fixture.mjs', export: 'fixtureFiles' },
    contentBinding: { version: 1, roles: ['socket'], slots: {
      K1: { operators: ['sum'], units: ['Ω', 'u²'] }, K2: { operators: ['reciprocal-sum'], units: ['Ω', 'u²'] },
      K3: { operators: ['divide-by-count'], units: ['Ω', 'u²'] }, K4: { operators: ['scoped-zero'], units: ['Ω', 'u²'] },
    } } });
  cpSync(fileURLToPath(new URL('./fixtures/content-adopt-materializer.mjs', import.meta.url)), path.join(mirror, template, 'fixture.mjs'));
  fixtureCli = path.join(mirror, 'harness/cli/ga.mjs');
});
after(() => { if (scratch && !process.env.GA_KEEP_ADOPT_FIXTURES) rmSync(scratch, { recursive: true, force: true }); });

function binding(second = false) {
  const label = second ? { en: 'Variance', 'zh-CN': '方差' } : { en: 'Resistance', 'zh-CN': '电阻' };
  const unit = second ? 'u²' : 'Ω';
  return { version: 1, structure, domain: label.en, knowledgeGoal: `Choose the contribution that matches ${label.en.toLowerCase()}.`,
    roles: { socket: { noun: label, visual: { symbol: second ? 'estimate' : 'circuit' } } },
    slots: {
      K1: { operator: 'sum', unit, parameters: { inputs: [second ? 7 : 6, 3], reducer: 'sum' } },
      K2: { operator: 'reciprocal-sum', unit, parameters: { inputs: [6, 3], reducer: 'reciprocal sum', domain: 'positive readings' } },
      K3: { operator: 'divide-by-count', unit, parameters: { repeatedValue: 8, count: 4, reducer: 'divide by count' } },
      K4: { operator: 'scoped-zero', unit, parameters: { specialInput: 0, scope: 'selected socket', output: 0 } },
    } };
}

function draft(label, authored = binding(), lang = 'en') {
  const root = path.join(scratch, label, 'test-duel');
  const request = `Make a card game about readings ${label}.`;
  const start = run(fixtureCli, 'start', root, request, '--lang', lang, '--again');
  assert.equal(start.status, 0, start.stderr);
  write(root, 'ga.json', { ...read(root, 'ga.json'), title: 'XXX' });
  const evidence = sourceEvidence('Add the card reading to the socket total.', 'Socket addition', {
    shape: 'additive-combination', normal: { situation: 'A 6 card and a 3 card', outcome: 'The meter reads 9' },
    contrast: { kind: 'misconception', situation: 'Keep only the 6 card', outcome: 'The meter reads 6' },
    consequence: 'The displayed socket total changes when a card is placed', fit: 'The two contributions determine the reading.' });
  write(root, evidence.source.file, evidence.material);
  write(root, 'requirements.json', { version: 1, frozen: true, ruleSources: [evidence.source], userWords: `${request}\nyou decide`,
    requirements: [{ id: 'R1', text: request, source: 'user', quote: request, check: { kind: 'play' } }] });
  const chosen = { domainObject: 'cards and sockets', focus: 'readings', learningEvidence: 'rules-only', audience: 'adults',
    primaryDevice: 'desktop', deliveryMode: 'self', length: '5 minutes', look: 'cozy pixel' };
  const alternative = { domainObject: 'analog meters', focus: 'tolerances', learningEvidence: 'assess-learning', audience: 'teenagers',
    primaryDevice: 'phone', deliveryMode: 'offline-file', length: '10 minutes', look: 'ink' };
  const optionMap = guidedOptions(chosen, alternative);
  write(root, 'design/kickoff.json', { question: optionMap.map(({ rendered }) => rendered).join('\n'), answer: 'you decide',
    chosen: { ...chosen, musts: [], deliveryTarget: { devices: ['desktop'], network: 'unknown', browserFloor: 'unknown' } },
    assumed: Object.keys(chosen), optionMap });
  write(root, 'design/concept.md', concept);
  const concepts = ['duel', 'race', 'sort'].map((id) => ({ id, scores: [2, 2, 2, 2, 2, 2, 1, 2],
    evidence: quotes, reviewer: 'fresh reviewer',
    choiceRationale: { options: [{ move: quotes[2], consequence: quotes[3] }, { move: wait, consequence: quotes[6] }],
      payoff: quotes[4], why: 'Place a card to move the total or wait when the options would miss the target.' },
    card: { role: 'player', decision: 'pick between placements',
      firstScreenshot: 'shared table', best10s: 'a precise lock',
      opening: { device: 'desktop', object: 'the socket', cue: 'the meter reading', choice: 'choose where to place the card' },
      agent: {
        capability: 'reading-control',
        task: 'Play cards into sockets until the displayed total matches the target.',
        publicInputs: 'The visible readings on each card, the current sum and the target.',
        legalActions: 'Place a card in a socket, hold a card or lock the current reading.',
        shortcut: 'Always place the largest card even when it overshoots the target.',
        caseFamilies: [
          { id: 'single-fit', case: 'A small card completes the target exactly.' },
          { id: 'combined-fit', case: 'Two cards must be combined before their total can be locked.' },
        ],
        terminalWitness: 'The settled result records the total and whether the lock matched the target.',
      },
      knowledge: evidence.knowledge } }));
  for (const card of concepts) card.sourceReview = evidence.review(sha(concept), card);
  write(root, 'design/concept-scores.json', { conceptDigest: sha(concept), recommended: 'duel', concepts,
    calibration: { design: 'A menu chooses an answer.', scores: [1, 0, 0, 0, 1, 0, 0, 0] } });
  const picks = concepts.map(({ id, card }, index) => ({
    concept: id, label: 'ABC'[index],
    rendered: `${'ABC'[index]}) ${id}. ${card.opening.object}. ${card.opening.cue}. ${card.opening.choice}. ${caseText(card.knowledge)}. ${card.agent.task}`,
    cardDigest: sha(JSON.stringify({ id, card }, null, 2) + '\n'),
  }));
  write(root, 'design/concept-pick.json', { question: picks.map(({ rendered }) => rendered).join('\n'), answer: 'A', concept: 'duel',
    cardDigest: picks[0].cardDigest, optionMap: picks });
  write(root, 'design/art-bible.json', { title: 'XXX', about: 'comparing two readings on a table',
    source: 'Meter work tables pair cut paper and dials so readings stay legible at a glance.', medium: 'gouache on ground paper', shape: 'rounded cards and circular dials',
    line: 'soft ink contour', shading: 'two flat values', texture: 'paper tooth', light: { key: 'warm overhead lamp', rim: 'cool fill' },
    palette: { table: '#1d2226', paper: '#d9d4c7', ink: '#1d2d38', alert: '#e8912f', light: '#d5e2f3' },
    camera: 'top down on both seats', detail: 'the marked socket',
    avoid: ['flat dials', 'decorative icons'] });
  write(root, 'design/art-route.json', { route: 'gen', why: 'host image tool', tried: [] });
  write(root, 'design/animation.md', `| Scene | Target | Before | After | Reduced equivalent |
| --- | --- | --- | --- | --- |
| decision | Socket | Card in hand | Card in socket | Highlight socket |
| mistake | Meter | Reading idle | Reading changes | Change value |
| ending | Result | Empty | Win or loss | Report outcome |
`);
  write(root, contentFile, authored);
  return root;
}

const adopt = (root, pack = 'cozy-pixel', file = contentFile) => run(fixtureCli, 'init', root, '--adopt', '--id', 'test-duel',
  '--title', 'XXX', '--template', 'card-duel', '--pack', pack, '--content', file);

test('one public adoption binds two topics to one template and pack and plays the compiled rule', async () => {
  const root = draft('resistance');
  const other = draft('variance', binding(true), 'zh-CN');
  const secondSource = 'game/data/authored-input.json';
  write(other, secondSource, read(other, contentFile));
  rmSync(path.join(other, contentFile));
  for (const [project, locale, file] of [[root, 'en', contentFile], [other, 'zh-CN', secondSource]]) {
    const before = readFileSync(path.join(project, 'requirements.json'));
    const result = adopt(project, 'cozy-pixel', file);
    assert.equal(result.status, 0, result.stderr || result.error?.message);
    assert.match(result.stdout, /created/);
    const manifest = read(project, 'ga.json');
    assert.equal(manifest.templateStyle.pack, 'cozy-pixel');
    assert.equal(manifest.i18n.default, locale);
    assert.equal(manifest.contentBindingVersion, 1);
    assert.deepEqual(readFileSync(path.join(project, 'requirements.json')), before);
    assert.deepEqual(read(project, receipt).structure, structure);
    const { id, card } = read(project, 'design/concept-scores.json').concepts[0];
    assert.deepEqual(read(project, receipt).concept, { id, digest: sha(concept),
      cardDigest: sha(JSON.stringify({ id, card }, null, 2) + '\n') });
    assert.equal(read(project, receipt).content.sha256, sha(readFileSync(path.join(project, file))));
    const stages = JSON.parse(run(fixtureCli, 'next', project, '--json').stdout);
    assert.equal(stages.flowVersion, 9);
    assert.equal(stages.current, 'verify');
    assert.equal(existsSync(path.join(project, 'production/checkpoints.json')), false);
    assert.match(adopt(project, 'cozy-pixel', file).stdout, /already adopted/);
  }

  const browser = await openBrowser();
  try {
    for (const [project, locale, target, status, copy] of [[root, 'en', 9, 'won', 'Resistance 9 Ω'],
        [other, 'zh-CN', 10, 'lost', '方差 10 u²']]) {
      assert.equal(read(project, 'game/data/content-binding.json').slots.K1.result, target);
      const server = await serve(project);
      try {
        const game = await openGame(browser, loadPackage(project), server.base, { start: false, injectAgent: false });
        assert.equal(game.apiReady, true, game.readinessError);
        assert.equal(await game.page.locator('html').getAttribute('lang'), locale);
        assert.equal(await game.page.locator('#target').textContent(), copy);
        await game.page.locator('#nine').click();
        assert.equal(await game.page.evaluate(() => window.__GA__.status()), status);
        await game.context.close();
      } finally { await server.close(); }
    }
  } finally { await browser.close(); }
  rmSync(path.join(root, receipt));
  assert.match(boundAdoptionProblem(root, read(root, 'ga.json'), undefined, {}), /cannot read the adopted content/);
});

test('explicit content adoption requires frozen original requirements and the actual selected card', () => {
  for (const [label, damage, expected] of [
    ['unfrozen', root => write(root, 'requirements.json', { ...read(root, 'requirements.json'), frozen: false }), /freeze requirements/],
    ['unpicked', root => rmSync(path.join(root, 'design/concept-pick.json')), /pick step is not done/],
    ['unreviewed-art', root => rmSync(path.join(root, 'design/art-route.json')), /art step is not done/],
  ]) {
    const root = draft(label);
    damage(root);
    const before = readFileSync(path.join(root, 'ga.json'));
    const result = adopt(root);
    assert.equal(result.status, 2, result.stderr);
    assert.match(result.stderr, expected);
    assert.deepEqual(readFileSync(path.join(root, 'ga.json')), before);
    assert.equal(existsSync(path.join(root, 'game')), false);
    assert.equal(existsSync(path.join(root, receipt)), false);
  }
});

test('bad slot, shape, unit, role, pack, entry, and escaped JSON publish nothing', () => {
  const cases = [
    ['missing', (b) => delete b.slots.K1.parameters.inputs, /K1.inputs: expected array/],
    ['unknown-operator', (b) => { b.slots.K1.operator = 'launch'; }, /K1.*unsupported operator/],
    ['wrong-shape', (b) => { b.slots.K1.operator = 'divide-by-count'; }, /K1.*additive-combination/],
    ['bad-values', (b) => { b.slots.K2.parameters.inputs = [6, 0]; }, /K2.*invalid inputs/],
    ['bad-unit', (b) => { b.slots.K2.unit = 'meters'; }, /K2.*incompatible unit/],
    ['role', (b) => { b.roles.rival = b.roles.socket; }, /unsupported role rival/],
    ['role-locale', (b) => delete b.roles.socket.noun['zh-CN'], /socket.*missing copy for locale zh-CN/],
    ['blank', (b) => { b.domain = 'Blank opening'; }, /blank.*browser entry/],
    ['entry-locale', (b) => { b.domain = 'Wrong opening locale'; }, /browser entry must open in en/],
    ['phase', (b) => { b.domain = 'Unscheduled phase'; }, /pinned phases and scheduled slots/],
    ['rule-evidence', (b) => { b.domain = 'Missing rule evidence'; }, /one design\/knowledge.json rule for each bound slot/],
    ['output-pack', (b) => { b.domain = 'Different pack'; }, /materializer must emit pack cozy-pixel/],
    ['structure', (b) => { b.structure = { ...structure, sha256: '0'.repeat(64) }; }, /structure is incompatible/],
    ['pack', () => {}, /card-duel looks:.*cozy-pixel/, 'clay-diorama'],
    ['outside', () => {}, /package-relative JSON path/, 'cozy-pixel', '../subject.json'],
  ];
  for (const [label, damage, message, pack, file] of cases) {
    const authored = binding();
    damage(authored);
    const root = draft(label, authored);
    const before = readFileSync(path.join(root, 'ga.json'));
    const beforeFiles = readdirSync(root).sort();
    const timingFile = path.join(root, 'production/flow.json');
    const beforeTiming = readFileSync(timingFile);
    const result = adopt(root, pack, file);
    assert.equal(result.status, 2, `${label}: ${result.stderr}`);
    assert.match(result.stderr, message);
    assert.deepEqual(readFileSync(path.join(root, 'ga.json')), before);
    assert.deepEqual(readdirSync(root).sort(), beforeFiles);
    assert.deepEqual(readFileSync(timingFile), beforeTiming);
    assert.equal(existsSync(path.join(root, receipt)), false);
  }
});

test('adoption resumes an interrupted attempt and preserves files outside its journal', () => {
  const root = draft('recovery');
  const lock = path.join(root, '.ga-adopt.lock');
  const dead = spawnSync(process.execPath, ['-e', '']);
  const directory = path.join(root, 'game');
  mkdirSync(directory);
  write(lock, 'game-package/game/index.html', 'unfinished package');
  linkSync(path.join(lock, 'game-package/game/index.html'), path.join(directory, 'index.html'));
  const ownership = (name, directory) => {
    const { dev, ino } = lstatSync(path.join(root, name));
    return { name, directory, dev, ino };
  };
  write(root, 'design/notes.md', 'keep these author notes');
  write(lock, 'journal.json', { version: 1, pid: dead.pid,
    files: [ownership('game', true), ownership('game/index.html', false)] });
  const result = adopt(root);
  assert.equal(result.status, 0, result.stderr || result.error?.message);
  assert.equal(readFileSync(path.join(root, 'design/notes.md'), 'utf8'), 'keep these author notes');
  assert.ok(existsSync(path.join(root, receipt)));
  assert.equal(existsSync(lock), false);
});

test('public init accepts a Card Duel knowledge file and the current ink-and-paper pack', () => {
  const knowledge = path.join(repo, template, 'design/pooling.json');
  const root = path.join(scratch, 'knowledge-cli');
  const result = run(realCli, 'init', root, '--template', 'card-duel', '--pack', 'ink-and-paper', '--knowledge', knowledge);
  assert.equal(result.status, 0, result.stderr);
  assert.match(read(root, 'ga.json').domain, /Pooling/);
  assert.deepEqual(read(root, 'game/data/knowledge-input.json'), JSON.parse(readFileSync(knowledge)));
  assert.match(run(path.join(root, 'build-rules.mjs'), '--check').stdout, /match authored inputs/);

  const guided = draft('knowledge-adopt');
  const guidedArgs = ['init', guided, '--adopt', '--id', 'test-duel', '--title', 'XXX', '--template', 'card-duel', '--pack', 'ink-and-paper', '--knowledge'];
  const invalidFile = path.join(scratch, 'bad-knowledge.json');
  const invalid = JSON.parse(readFileSync(knowledge));
  delete invalid.slots.K4;
  write(scratch, 'bad-knowledge.json', invalid);
  const denied = run(realCli, ...guidedArgs, invalidFile);
  assert.equal(denied.status, 2, denied.stderr);
  assert.match(denied.stderr, /K4 operator/);
  assert.equal(existsSync(path.join(guided, 'game')), false);
  const adopted = run(realCli, ...guidedArgs, knowledge);
  assert.equal(adopted.status, 0, adopted.stderr);
  assert.match(read(guided, 'ga.json').domain, /Pooling/);

  const styled = path.join(scratch, 'styled-cli');
  const built = run(realCli, 'init', styled, '--id', 'styled', '--title', 'Socket table', '--template', 'card-duel', '--pack', 'ink-and-paper');
  assert.equal(built.status, 0, built.stderr);
  assert.equal(read(styled, 'ga.json').templateStyle.pack, 'ink-and-paper');
  assert.equal(read(styled, 'ga.json').contentBindingVersion, undefined);
});
