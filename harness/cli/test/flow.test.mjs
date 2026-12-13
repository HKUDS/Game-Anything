import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { networkInterfaces, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { playableIdentity } from '../lib/blind.mjs';
import { serve } from '../lib/runtime.mjs';
import { runtimeDigest } from '../lib/preview-runtime.mjs';
import { evidenceSet, packageDigest, suiteApplicability, verificationDigest, verificationPlan, verificationStatus } from '../lib/registry.mjs';
import { QUICK_CHECK, STAGES, artProblems, conceptProblems, findProjects, flowStatus, handoverReview, kickoffProblems, newProject, pickProblems, recordDelivery, sliceProblems, sameTopic, styleProblems, templateGate, tryClassroomEntry, verificationDisclosure, verifyDeliveryLink, verifyProblems } from '../lib/flow.mjs';

const GA = fileURLToPath(new URL('../ga.mjs', import.meta.url));
const REQUEST = '帮我做一个关于冒泡排序的一个游戏';
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

test('full disclosure retains manual accessibility gaps alongside measured results', () => {
  const manual = (status) => ({ a11y: { status: 'PASS', details: { manual: { checks: [
    { id: 'captions', status },
    { id: 'canvas-equivalents', status: 'NOT_APPLICABLE' },
  ] } } } });
  const disclose = (suites) => verificationDisclosure(suites, () => 'should not rerun manual checks', 'en');
  const observed = disclose(manual('PENDING'));
  assert.match(observed, /a11y \(PENDING\).*captions/);
  assert.doesNotMatch(observed, /canvas-equivalents|should not rerun manual checks/);
  assert.doesNotMatch(disclose(manual('PASS')), /a11y \(PENDING\)/);
});
function write(root, file, value) {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  if (file === 'design/concept-scores.json' && !Object.hasOwn(value, 'conceptDigest')) {
    value = { ...value, conceptDigest: sha(readFileSync(path.join(root, 'design/concept.md'))) };
  }
  writeFileSync(path.join(root, file), typeof value === 'string' ? value : JSON.stringify(value));
}
const read = (root, file) => JSON.parse(readFileSync(path.join(root, file), 'utf8'));
const run = (...args) => spawnSync(process.execPath, [GA, ...args], { encoding: 'utf8' });
const quotes = ['the yard master at night', 'the car leaves at dawn', 'swap two neighbours on the track',
  'chalked numbers on each car', 'the signal turns green', 'sodium lamps over wet ballast', 'a wrong swap costs a minute',
  'the last car couples'];
const conceptMd = `# Concepts\n\n${quotes.join('. ')}. To wait, hold the cars until daylight.\n`;
const motionPlan = `| Scene | Target | Before | After | Reduced equivalent |
| --- | --- | --- | --- | --- |
| decision | Coupling | Cars apart | Cars lock together | Joined silhouettes |
| mistake | Buffer | Three cars rolling | Buffer blocks the extra car | Fixed stop mark |
| ending | Signal | Exit closed | Exit opens or stays shut | Persistent exit state |
`;

const passing = (id) => ({
  id, title: id, scores: [2, 2, 2, 2, 2, 2, 1, 2], evidence: quotes, reviewer: 'fresh agent',
  choiceRationale: { options: [
    { move: quotes[2], consequence: quotes[4] },
    { move: 'hold the cars until daylight', consequence: quotes[6] },
  ], payoff: quotes[7], why: 'Swap while the cars are free, or wait until visibility is better.' },
  card: { role: 'night yard master', decision: 'which neighbours to swap before the car leaves', firstScreenshot: 'a rail yard under lamps', best10s: 'the last car couples as the signal turns green',
    opening: { device: 'desktop', object: 'the coupled cars', cue: 'chalk numbers on the cars', choice: 'choose which pair to uncouple' } },
});
const scores = {
  calibration: { design: 'click adjacent pairs; a marker shows the next pair', scores: [1, 0, 0, 0, 1, 0, 0, 0] },
  concepts: [passing('yard'), passing('bath'), { ...passing('menu'), scores: [2, 1, 2, 2, 1, 1, 1, 1] }],
  recommended: 'yard',
};
const bible = {
  title: 'Night Yard', about: 'shunting a night train on one track before it leaves',
  source: 'Freight yards at night: sodium lamps, chalked car numbers, enamel switch signs and wet ballast.',
  medium: 'gouache on black toned paper, opaque strokes with dry-brush edges',
  shape: 'heavy boxy cars, lean railway workers in long coats', line: 'no outline; edges come from value change',
  shading: 'two flat values per surface with a soft painted gradient in the lit side', texture: 'paper tooth showing through thin strokes',
  light: { key: 'sodium orange lamps from above right, night', rim: 'cold blue rim from the signal lights' },
  palette: { ballast: '#1d2226', sodium: '#e8912f', rust: '#7a3a25', enamel: '#2f6d8c', chalk: '#d9d4c7', signal: '#4fb36b' },
  camera: 'three-quarter view from the signal box, 35 mm, horizon at two thirds', detail: 'the coupling and the workers\' hands lit, far tracks a silhouette',
  avoid: ['daylight', 'pastel colours', 'outlined cartoon people'],
};

function project({ current = false } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'ga-flow-'));
  const root = newProject(path.join(dir, 'bubble'), REQUEST, { lang: current ? 'en' : 'zh-CN' });
  if (!current) write(root, 'production/flow.json', { ...read(root, 'production/flow.json'), version: 5 });
  return root;
}

const chosen = { focus: 'why bubble sort needs passes', audience: 'adults', primaryDevice: 'desktop', deliveryMode: 'self', length: '5 minutes', look: 'night gouache' };
const alternatives = { focus: 'swap order', audience: 'teenagers', primaryDevice: 'phone', deliveryMode: 'offline-file', length: '10 minutes', look: 'daylight ink' };
const optionMap = Object.entries(chosen).flatMap(([field, value]) => [
  { field, label: 'A', value, rendered: `${field} A) ${value}`, recommended: true },
  { field, label: 'B', value: alternatives[field], rendered: `${field} B) ${alternatives[field]}` },
  ...(field === 'deliveryMode' ? [{ field, label: 'C', value: 'classroom-link', rendered: `${field} C) classroom-link` }] : []),
]);
const kickoff = { question: optionMap.map(({ rendered }) => rendered).join('\n'), answer: '你定',
  chosen: { ...chosen, musts: [], deliveryTarget: { devices: ['desktop'], network: 'unknown', browserFloor: 'unknown' } },
  assumed: Object.keys(chosen), optionMap };
const pickOptions = scores.concepts.slice(0, 2).map(({ id, title, card }, index) => ({
  label: index ? 'B' : 'A', concept: id, rendered: `${index ? 'B' : 'A'}) ${title}. ${card.opening.object}. ${card.opening.cue}. ${card.opening.choice}.`,
  cardDigest: sha(JSON.stringify({ id, title, card }, null, 2) + '\n'),
}));
const pickRecord = (concept, answer) => ({ question: pickOptions.map(({ rendered }) => rendered).join(' '), answer, concept,
  cardDigest: pickOptions.find((row) => row.concept === concept)?.cardDigest, optionMap: pickOptions });

const requirements = { version: 1, frozen: true, userWords: `${REQUEST}\n你定`, requirements: [{ id: 'R1', text: 'adults, 5 minutes', source: 'user', quote: '你定', check: { kind: 'play' } }] };
const decision = (stage, verdict, note) => ({ stage, source: 'x', revision: 'r', verdict, note, at: '2026-12-10T00:00:00Z' });
const legacy = (root) => write(root, 'production/flow.json', { ...read(root, 'production/flow.json'), version: 1 });
const anim = { cases: [{ id: 'first', seed: 1, prefix: [], action: 'start' }] };
const source = { id: 'yard-spec', publisher: 'Yard rules author', version: '2', scope: 'public',
  file: 'design/yard-spec.md', summary: 'Acceptance for an adjacent swap' };
const passage = { sourceId: source.id, revision: source.version, section: 'Adjacent swap', lines: [2, 2],
  quote: 'Swap an adjacent pair only when the left value is greater than the right value.' };
const cardKnowledge = { claim: passage.quote, passage, shape: 'ordering-constraint',
  normal: { situation: 'Cars numbered 9 then 2', outcome: 'The switch lets the cars change places' },
  contrast: { kind: 'boundary', situation: 'Cars numbered 2 then 2', outcome: 'The switch blocks that swap' },
  consequence: 'The signal turns green only when the switch accepts the pair',
  fit: 'The numbers on the cars expose the ordering test before a move.' };
const independent = { builder: 'yard author', reviewer: 'independent rules reviewer', verdict: 'supports',
  reason: 'The left value must be strictly larger, so equality blocks the second swap.' };
const expectedDigest = (result) => result.match(/record digest ([a-f0-9]{64}) after review/u)?.[1];
const agentTask = {
  capability: 'adjacent-ordering', task: 'Choose adjacent swaps that order the whole train within the move limit.',
  publicInputs: 'The numbers printed on every car and the remaining switch changes.',
  legalActions: 'Switch two neighboring cars or commit the train to the outbound line.',
  shortcut: 'Repeat the same first switch whenever the opening two cars look alike.',
  caseFamilies: [
    { id: 'one-inversion', case: 'Two cars in reverse order near the exit need a single switch.' },
    { id: 'rear-inversions', case: 'The front is sorted, but several rear cars compete for limited switches.' },
  ],
  terminalWitness: 'The departure verifier checks the whole sequence and the remaining switch budget.',
};

function sourceProject(t) {
  const root = project({ current: true });
  t.after(() => rmSync(path.dirname(root), { recursive: true, force: true }));
  const firstFields = { domainObject: 'numbered railway cars', focus: chosen.focus, learningEvidence: 'rules-only' };
  const map = Object.entries(firstFields).flatMap(([field, value]) => {
    const other = { domainObject: 'parcel labels', focus: alternatives.focus, learningEvidence: 'assess-learning' }[field];
    return [{ field, label: 'A', value, rendered: `${field} A) ${value}`, recommended: true },
      { field, label: 'B', value: other, rendered: `${field} B) ${other}` }];
  }).concat(optionMap.filter(({ field }) => field !== 'focus'));
  const kickoffV6 = { ...kickoff, chosen: { ...kickoff.chosen, ...firstFields }, question: map.map(({ rendered }) => rendered).join('\n'),
    optionMap: map, assumed: [...new Set([...Object.keys(firstFields), ...kickoff.assumed])] };
  const contract = { ...requirements, ruleSources: [source] };
  write(root, 'requirements.json', contract);
  write(root, source.file, `Adjacent swap\n${passage.quote}\n`);
  write(root, 'design/kickoff.json', kickoffV6);
  write(root, 'design/concept.md', conceptMd);
  const reviewed = { ...scores, concepts: scores.concepts.map((concept) => ({ ...concept,
    card: { ...concept.card, knowledge: cardKnowledge, agent: agentTask }, sourceReview: { ...independent } })) };
  write(root, 'design/concept-scores.json', reviewed);
  const pending = conceptProblems(root);
  reviewed.concepts.slice(0, 2).forEach((concept, index) => {
    concept.sourceReview.digest = expectedDigest(pending[index]);
    assert.match(concept.sourceReview.digest, /^[a-f0-9]{64}$/u);
  });
  write(root, 'design/concept-scores.json', reviewed);
  return { root, kickoffV6, contract, reviewed };
}

test('kickoff accepts both choices about a learning claim and records the judgement and object', (t) => {
  const { root, kickoffV6, contract } = sourceProject(t);
  assert.equal(read(root, 'production/flow.json').version, 7);
  assert.deepEqual(kickoffProblems(root), []);
  const answer = 'A A B';
  write(root, 'requirements.json', { ...contract, userWords: `${REQUEST}\n${answer}`,
    learningClaim: 'Players identify a legal adjacent swap on a new board.',
    requirements: [{ ...contract.requirements[0], text: 'Assess whether players can judge an adjacent swap.', quote: answer }] });
  write(root, 'design/kickoff.json', { ...kickoffV6, answer, assumed: kickoffV6.assumed.slice(3),
    chosen: { ...kickoffV6.chosen, learningEvidence: 'assess-learning' } });
  assert.deepEqual(kickoffProblems(root), []);
});

test('kickoff refuses a missing object or unrequested learning claim without restarting the interview', (t) => {
  const { root, kickoffV6, contract } = sourceProject(t);
  write(root, 'requirements.json', { ...contract, learningClaim: 'Players identify a legal adjacent swap on a new board.' });
  assert.match(kickoffProblems(root).join(), /only if the kickoff requests a learning assessment/);
  write(root, 'design/kickoff.json', { ...kickoffV6, chosen: { ...kickoffV6.chosen, domainObject: '' } });
  const resume = run('next', root);
  assert.match(resume.stdout, /chosen.domainObject/);
  assert.match(resume.stdout, /Use the kickoff message already recorded/);
  assert.doesNotMatch(resume.stdout, /Identify the object or situation the player will work with/);
});

test('ga next accepts a source-reviewed pair and shows the chosen knowledge fit', (t) => {
  const { root, reviewed } = sourceProject(t);
  const next = () => run('next', root);
  const good = next();
  assert.equal(good.status, 0, good.stderr);
  assert.match(good.stdout, /Step 3\/9: Let the person choose the concept/);
  t.diagnostic(good.stdout.match(/^Step .*$/m)[0]);
  const pass = reviewed.concepts.slice(0, 2);
  const options = pass.map(({ id, title, card }, index) => {
    const label = 'AB'[index];
    const { normal, contrast, consequence } = card.knowledge;
    return { label, concept: id, rendered: `${label}) ${title}. ${Object.values(card.opening).join('. ')}. ${normal.situation}. ${normal.outcome}. ${contrast.situation}. ${contrast.outcome}. ${consequence}. ${card.agent.task}`,
      cardDigest: sha(JSON.stringify({ id, title, card }, null, 2) + '\n') };
  });
  const recordPick = (optionMap) => write(root, 'design/concept-pick.json', { ...pickRecord('yard', 'A'),
    question: optionMap.map(({ rendered }) => rendered).join('\n'), optionMap, cardDigest: optionMap[0].cardDigest });
  recordPick([{ ...options[0], rendered: options[0].rendered.replace(cardKnowledge.contrast.outcome, '') }, options[1]]);
  assert.match(next().stdout, /show both cases and the visible consequence/);
  recordPick([{ ...options[0], rendered: options[0].rendered.replace(agentTask.task, '') }, options[1]]);
  assert.match(next().stdout, /show the agent task on card A/);
  recordPick(options);
  write(root, 'design/art-bible.json', bible);
  write(root, 'design/art-route.json', { route: 'gen', why: 'host image tool', tried: [] });
  write(root, 'design/animation.md', motionPlan);
  const fit = next();
  assert.match(fit.stdout, /Step 5\/9: Add the template/);
  assert.match(fit.stdout, /Knowledge shape · ordering-constraint/);
  assert.ok(fit.stdout.includes(cardKnowledge.fit));
  t.diagnostic(fit.stdout.match(/^Step .*$/m)[0]);
  t.diagnostic(fit.stdout.match(/^Knowledge shape .*$/m)[0]);
  const manifest = { ...read(root, 'ga.json'), template: 'card-duel', entry: 'game/index.html',
    env: { tasks: { scenarios: ['trials'], splits: { train: {}, heldout: {} } } } };
  write(root, 'ga.json', manifest);
  write(root, manifest.entry, '<!doctype html><title>Route</title>');
  write(root, 'production/adoption.json', { version: 1, game: manifest.id, entry: manifest.entry });
  write(root, 'design/levels.json', { structure: { id: 'card-duel' } });
  write(root, 'design/knowledge.json', { slots: { K1: { shape: 'threshold', claim: 'Switch release changes the rail.' } } });
  write(root, 'tools/replay.mjs', 'export {};');
  const adoption = next().stdout;
  const plan = read(root, 'design/art-plan.json');
  assert.equal(plan.concept, 'yard');
  assert.match(adoption, /ga art plan/);
  write(root, 'design/art-plan.json', { ...plan, title: 'Edited by the artist' });
  assert.equal(next().status, 0);
  assert.equal(read(root, 'design/art-plan.json').title, 'Edited by the artist');
  assert.match(adoption, /Slot bindings \(inherited\).*K1/);
  assert.match(adoption, /Sample cases · \S/);
  assert.match(adoption, /Tools · tools\/replay\.mjs/);
});

test('ga next blocks a concept with missing contrast or source review of earlier bytes', (t) => {
  const { root, reviewed } = sourceProject(t);
  const [first, ...rest] = reviewed.concepts;
  write(root, 'design/concept-scores.json', { ...reviewed, concepts: [{ ...first, card: { ...first.card,
    knowledge: { ...cardKnowledge, contrast: undefined } } }, ...rest] });
  const bad = run('next', root);
  assert.equal(bad.status, 0, bad.stderr);
  assert.match(bad.stdout, /Step 2\/9: Design the experience/);
  assert.match(bad.stdout, /normal and boundary or misconception examples/);
  t.diagnostic(bad.stdout.match(/^Step .*$/m)[0]);
  t.diagnostic(bad.stdout.match(/^  ✗ .*card\.knowledge needs.*$/m)[0]);
  write(root, 'design/concept-scores.json', reviewed);
  write(root, source.file, `Changed heading\n${passage.quote}\n`);
  assert.match(run('next', root).stdout, /source review must match these current inputs/);
});

test('an agent-supported concept needs two concrete task families', (t) => {
  const { root, reviewed } = sourceProject(t);
  assert.deepEqual(conceptProblems(root), []);
  // The vetoed concept does not need a new source review, so this isolates the agent gate.
  const card = reviewed.concepts[2].card;
  card.agent = { ...agentTask, caseFamilies: [agentTask.caseFamilies[0]] };
  write(root, 'design/concept-scores.json', reviewed);
  assert.match(run('next', root).stdout, /card\.agent: .*two distinct case families/);
  write(root, 'ga.json', { ...read(root, 'ga.json'), claims: { agents: false } });
  assert.deepEqual(conceptProblems(root), []);
});
function shotFixture(root, buildDigest) {
  const dir = 'qa/shots/00000000-0000-0000-0000-000000000000';
  const shots = ['path-000.png', 'path-008.png', 'path-016.png'].map((file) => `${dir}/${file}`);
  for (const shot of shots) write(root, shot, 'fixture');
  write(root, `${dir}/path.json`, { buildDigest, runtimeDigest: runtimeDigest(read(root, 'ga.json')),
    status: 'won', frames: Object.fromEntries(shots.map((shot) => [shot, sha('fixture')])) });
  return shots;
}
function verifyFixture(root, { scope = 'full', at = '2020-01-01T00:00:00Z', overrides = {} } = {}) {
  const manifest = read(root, 'ga.json');
  const { digest: buildDigest } = playableIdentity(root, manifest);
  const plan = verificationPlan(manifest);
  const suites = Object.fromEntries((scope === 'full' ? plan.names : QUICK_CHECK).map((id) =>
    [id, suiteApplicability(manifest, id) ?? { status: 'PASS', summary: 'test fixture', details: id === 'input' ? { target: 'move' } : {} }]));
  Object.assign(suites, overrides);
  return { version: 1, scope, profile: 'default', game: manifest.id, gameVersion: manifest.version, at,
    digest: verificationDigest(root), buildDigest, runtimeDigest: runtimeDigest(manifest),
    evidenceSet: evidenceSet(plan, buildDigest), status: verificationStatus(suites), suites };
}

/** A project whose ask, concept, pick and art steps pass. */
function readyForTemplate() {
  const root = project();
  write(root, 'design/kickoff.json', kickoff);
  write(root, 'requirements.json', requirements);
  write(root, 'design/concept.md', conceptMd);
  write(root, 'design/concept-scores.json', scores);
  write(root, 'design/concept-pick.json', pickRecord('bath', 'B'));
  write(root, 'design/art-bible.json', bible);
  write(root, 'design/art-route.json', { route: 'gen', why: 'host image tool', tried: [] });
  write(root, 'design/animation.md', motionPlan);
  return root;
}

test('ga start keeps the request word for word and points at the one question', () => {
  const root = project();
  assert.equal(JSON.parse(readFileSync(path.join(root, 'requirements.json'), 'utf8')).userWords, REQUEST);
  const status = flowStatus(root);
  assert.equal(status.current.id, 'ask');
  assert.equal(status.lang, 'zh-CN');
});

test('existing stage history moves into a generated flow record without invalidating its verification digest', () => {
  const root = project({ current: true });
  const file = path.join(root, 'production/flow.json');
  const old = { round: 1, stage: 'ask', at: new Date().toISOString(), reason: 'previous note' };
  write(root, 'qa/sessions/flow-timeline.json', [old]);
  const before = packageDigest(root);
  const status = flowStatus(root);
  const flow = JSON.parse(readFileSync(file, 'utf8'));
  assert.deepEqual(flow.timeline, status.timeline);
  assert.deepEqual(flow.timeline[0], old);
  assert.equal(packageDigest(root), before);
});

test('stage history does not hide a changed flow request from verification', () => {
  const root = project({ current: true });
  flowStatus(root);
  const file = path.join(root, 'production/flow.json');
  const before = packageDigest(root);
  const flow = JSON.parse(readFileSync(file, 'utf8'));
  write(root, 'production/flow.json', { ...flow, request: 'Changed request' });
  assert.notEqual(packageDigest(root), before);
});

test('the one question comes first, records every answer and freezes the requirements', () => {
  const root = project();
  write(root, 'design/kickoff.json', kickoff);
  assert.ok(kickoffProblems(root).some((p) => p.startsWith('requirements.json')));
  write(root, 'requirements.json', requirements);
  assert.deepEqual(kickoffProblems(root), []);
  assert.equal(flowStatus(root).current.id, 'concept');
  const before = flowStatus(root).timeline;
  assert.equal(before.at(-1).stage, 'concept');
  assert.match(before.at(-1).reason, /concept.md is missing/);
  assert.ok(before.at(-1).elapsedMs >= 0);
  assert.deepEqual(flowStatus(root).timeline, before);
  write(root, 'design/kickoff.json', { ...kickoff, answer: 'invented reply absent from the contract' });
  assert.match(kickoffProblems(root).join('\n'), /append the exact kickoff reply/);
  const { musts, ...partial } = kickoff.chosen;
  write(root, 'design/kickoff.json', { ...kickoff, chosen: { ...partial, focus: '' } });
  const problems = kickoffProblems(root);
  assert.ok(problems.some((p) => p.startsWith('chosen.focus')));
  assert.ok(problems.some((p) => p.startsWith('chosen.musts')));
  write(root, 'requirements.json', { ...requirements, userWords: REQUEST + '\nB', requirements: [{ ...requirements.requirements[0], quote: 'B' }] });
  write(root, 'design/kickoff.json', { ...kickoff, answer: 'B' });
  assert.match(kickoffProblems(root).join('\n'), /focus does not match reply B/);
});

test('the kickoff accepts a classroom choice from the same device question and requires its target details', (t) => {
  const root = project();
  t.after(() => rmSync(path.dirname(root), { recursive: true, force: true }));
  const answer = 'A A A B A A';
  const k = { ...kickoff, answer, assumed: [], chosen: { ...kickoff.chosen, deliveryMode: 'offline-file',
    deliveryTarget: { devices: ['desktop'], network: 'No school Internet', browserFloor: 'Chromium 115' } } };
  write(root, 'design/kickoff.json', k);
  write(root, 'requirements.json', { ...requirements, userWords: `${REQUEST}\n${answer}`,
    requirements: [{ ...requirements.requirements[0], quote: answer, text: 'Open the offline file on school desktops.' }] });
  assert.deepEqual(kickoffProblems(root), []);
  write(root, 'design/kickoff.json', { ...k, chosen: { ...k.chosen, deliveryMode: 'classroom-link' } });
  assert.match(kickoffProblems(root).join('\n'), /deliveryMode does not match reply B/);
  write(root, 'design/kickoff.json', { ...k, chosen: { ...k.chosen, deliveryTarget: { devices: ['phone'] } } });
  assert.match(kickoffProblems(root).join('\n'), /chosen.deliveryTarget.*school network.*lowest browser/);
});

test('the design step needs a failing calibration, a separate reviewer and two passing concepts', () => {
  const root = project();
  write(root, 'design/kickoff.json', kickoff);
  write(root, 'design/concept.md', conceptMd);
  write(root, 'design/concept-scores.json', scores);
  assert.deepEqual(conceptProblems(root), []);
  // A stepper that scores itself well means the scoring is too generous.
  write(root, 'design/concept-scores.json', { ...scores, calibration: { ...scores.calibration, scores: [2, 2, 2, 2, 2, 2, 2, 2] } });
  assert.ok(conceptProblems(root).some((p) => p.includes('too generous')));
  // The author cannot be the reviewer.
  write(root, 'design/concept-scores.json', { ...scores, concepts: [{ ...passing('yard'), reviewer: 'self' }, passing('bath')] });
  assert.ok(conceptProblems(root).some((p) => p.includes('separate reviewer')));
  // One passing concept leaves the person nothing to choose.
  write(root, 'design/concept-scores.json', { ...scores, concepts: [passing('yard'), scores.concepts[2]] });
  assert.ok(conceptProblems(root).some((p) => p.startsWith('only one concept passes')));
  // "Real decisions" below 2 fails however high the total.
  const shallow = { ...passing('yard'), scores: [2, 2, 1, 2, 2, 2, 2, 2] };
  write(root, 'design/concept-scores.json', { ...scores, concepts: [shallow, { ...shallow, id: 'bath' }] });
  assert.ok(conceptProblems(root).some((p) => p.startsWith('no concept passes')));
  // Evidence quoted from nowhere does not count.
  write(root, 'design/concept-scores.json', { ...scores, concepts: scores.concepts.map((c) => ({ ...c, evidence: quotes.map((q) => `${q} (invented)`) })) });
  assert.ok(conceptProblems(root).some((p) => p.includes('word for word from design/concept.md')));
  write(root, 'design/concept-scores.json', scores);
  write(root, 'design/concept.md', conceptMd + '\nThe player now chooses a different route.');
  assert.match(conceptProblems(root).join('\n'), /review the current design/);
  const forced = 'One button has a gold border and every other button is disabled.';
  write(root, 'design/concept.md', `${conceptMd}\n${forced}\n`);
  const stepper = passing('yard');
  stepper.evidence = stepper.evidence.map((quote, i) => i === 2 ? forced : quote);
  write(root, 'design/concept-scores.json', { ...scores, concepts: [stepper, ...scores.concepts.slice(1)] });
  assert.match(conceptProblems(root).join('\n'), /decision quote describes a forced move/);
  const equivalent = passing('yard');
  equivalent.choiceRationale.options[1].consequence = equivalent.choiceRationale.options[0].consequence;
  write(root, 'design/concept-scores.json', { ...scores, concepts: [equivalent, ...scores.concepts.slice(1)] });
  assert.match(conceptProblems(root).join('\n'), /distinct observable consequence/);
});

test('requirements are asked only at the start; later steps ask for choices and approvals', () => {
  const later = STAGES.filter((stage) => stage.id !== 'ask').flatMap((stage) => stage.steps).join('\n');
  assert.doesNotMatch(later, /who plays|how long|must have|must avoid/i);
  for (const id of ['pick', 'style', 'slice', 'deliver']) {
    assert.match(STAGES.find((stage) => stage.id === id).steps.join('\n'), /person/, id);
  }
});

test('distinct short Chinese quotes pass and a bare keyword still fails the rubric evidence check', () => {
  const root = project();
  write(root, 'design/kickoff.json', kickoff);
  const evidence = ['夜班调车员站在旧铁轨旁', '黎明前要把货车排出场', '先排哪两节由你决定', '车号标在车厢侧板上',
    '转辙后信号灯立刻变绿', '昏黄路灯照着潮湿道床', '接错车厢就会耽误发车', '末班货车连上最后一节'];
  write(root, 'design/concept.md', [...evidence, '货车'].join('\n'));
  const withQuotes = scores.concepts.map((concept) => ({ ...concept, evidence, choiceRationale: { options: [
    { move: evidence[2], consequence: evidence[4] }, { move: evidence[1], consequence: evidence[6] },
  ], payoff: evidence[7], why: '按位置和时间权衡。' } }));
  write(root, 'design/concept-scores.json', { ...scores, concepts: withQuotes });
  assert.deepEqual(conceptProblems(root), []);
  write(root, 'design/concept-scores.json', { ...scores,
    concepts: [{ ...withQuotes[0], evidence: ['货车', ...evidence.slice(1)] }, ...withQuotes.slice(1)] });
  assert.match(conceptProblems(root).join('\n'), /8 Chinese reading units/);
});

test('an open look is ready for approval only after its licensed asset is in the package', () => {
  const root = readyForTemplate();
  legacy(root);
  write(root, 'design/art-route.json', { route: 'open', family: 'yard' });
  write(root, 'production/checkpoints.json', { decisions: [decision('target', 'approve', 'looks right')] });
  assert.match(styleProblems(root).join('\n'), /import the named open family/);
  const asset = 'family/yard/car.png';
  write(root, 'game/assets/manifest.json', { assets: [{ path: asset, source: { kind: 'reuse', license: 'CC0-1.0' } }] });
  assert.match(styleProblems(root).join('\n'), /import the named open family/);
  write(root, `game/assets/${asset}`, 'fixture');
  assert.deepEqual(styleProblems(root), []);
});

test('the person picks a passing concept', () => {
  const root = readyForTemplate();
  write(root, 'design/concept-pick.json', pickRecord('menu', 'C'));
  assert.ok(pickProblems(root).some((p) => p.startsWith('concept must')));
  write(root, 'design/concept-pick.json', pickRecord('bath', 'B'));
  assert.deepEqual(pickProblems(root), []);
  write(root, 'design/concept-pick.json', pickRecord('bath', '你定'));
  assert.match(pickProblems(root).join('\n'), /delegated concept pick/);
  write(root, 'design/concept-pick.json', pickRecord('yard', '你定'));
  assert.deepEqual(pickProblems(root), []);
  write(root, 'design/concept-pick.json', pickRecord('yard', 'B'));
  assert.match(pickProblems(root).join('\n'), /does not match the option shown/);
  const changed = { ...scores, concepts: scores.concepts.map((item) => item.id === 'yard'
    ? { ...item, card: { ...item.card, best10s: 'the last car waits below the gate' } } : item) };
  write(root, 'design/concept-scores.json', changed);
  write(root, 'design/concept-pick.json', pickRecord('yard', 'A'));
  assert.match(pickProblems(root)[0], /refresh review for this revision: card A \(yard\)/);
});

test('code-drawn art needs every better route ruled out and recorded attempts', () => {
  const root = project();
  write(root, 'design/animation.md', motionPlan);
  write(root, 'design/art-bible.json', bible);
  write(root, 'design/art-route.json', { route: 'open', why: 'image: family T1', tried: ['gen', 'local'], family: 'kenney-tiny-town' });
  // A named family with no recorded run is only a claim.
  assert.ok(artProblems(root).some((p) => p.includes('no successful ga art family run')));
  write(root, 'design/art-family.json', { attempts: [{ id: 'kenney-tiny-town', ok: false }] });
  assert.ok(artProblems(root).some((p) => p.includes('no successful ga art family run')));
  write(root, 'design/art-family.json', { attempts: [{ id: 'kenney-tiny-town', ok: true, files: 120 }] });
  assert.deepEqual(artProblems(root), []);
  write(root, 'design/art-route.json', { route: 'code', why: 'no key', tried: ['gen'] });
  assert.ok(artProblems(root).some((p) => p.includes('local, open')));
  write(root, 'design/art-route.json', { route: 'code', why: 'no key', tried: ['gen', 'local', 'open'], triedNotes: 'No open train sprites fit.' });
  rmSync(path.join(root, 'design/art-family.json'));
  const problems = artProblems(root);
  assert.ok(problems.some((p) => p.includes('open-family attempt')));
  assert.ok(problems.some((p) => p.includes('open-asset search')));
  write(root, 'design/art-family.json', { attempts: [{ id: 'kenney-tiny-town', ok: false, error: 'offline' }] });
  write(root, 'design/art-search.json', { query: 'train sprites', results: [] });
  assert.match(artProblems(root).join('\n'), /recorded open-asset search/);
  write(root, 'design/art-search.json', { query: 'train sprites', at: new Date().toISOString(), results: [] });
  assert.deepEqual(artProblems(root), []);
});

test('a template cannot be added before the kickoff, design, pick and art steps pass', () => {
  const root = project();
  assert.throws(() => templateGate(root), /ask step is not done/);
  const r = spawnSync(process.execPath, [GA, 'init', root, '--adopt', '--id', 'bubble', '--title', 'bubble', '--template', 'logic-puzzle'], { encoding: 'utf8' });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /run ga next/);
  const ready = readyForTemplate();
  rmSync(path.join(ready, 'design/animation.md'));
  assert.throws(() => templateGate(ready), /art step is not done.*animation\.md/s);
  write(ready, 'design/animation.md', motionPlan.replace('Fixed stop mark', ''));
  assert.throws(() => templateGate(ready), /mistake row/);
  write(ready, 'design/animation.md', motionPlan);
  assert.doesNotThrow(() => templateGate(ready));
  assert.equal(flowStatus(ready).current.id, 'template');
  write(ready, 'ga.json', { ...read(ready, 'ga.json'), entry: 'game/index.html' });
  write(ready, 'game/index.html', '<main>Click next</main>');
  assert.equal(flowStatus(ready).current.id, 'template', 'a static page is not an adopted starter');
});

test('the style is approved by the person, and a revise keeps the step open with their words', () => {
  const root = project();
  assert.ok(styleProblems(root).some((p) => p.includes('has not reviewed the style')));
  write(root, 'production/checkpoints.json', { version: 1, game: 'bubble', decisions: [decision('target', 'revise', 'too dark')] });
  assert.ok(styleProblems(root).some((p) => p.includes('too dark')));
  write(root, 'production/checkpoints.json', { version: 1, game: 'bubble', decisions: [decision('target', 'revise', 'too dark'), decision('target', 'approve', '好')] });
  assert.match(styleProblems(root).join('\n'), /needs the in-engine first move/);
  legacy(root);
  assert.deepEqual(styleProblems(root), []);
});

test('a legacy picked concept needs re-review without rewriting owner approvals', (t) => {
  const root = readyForTemplate();
  t.after(() => rmSync(path.dirname(root), { recursive: true, force: true }));
  legacy(root);
  const review = 'design/concept-scores.json';
  writeFileSync(path.join(root, review), JSON.stringify(scores));
  const manifest = { id: 'bubble', title: 'Bubble', version: '0.1.0', entry: 'game/index.html' };
  write(root, 'ga.json', manifest);
  write(root, manifest.entry, '<!doctype html><title>Bubble</title>');
  write(root, 'production/adoption.json', { version: 1, game: manifest.id, entry: manifest.entry });
  const checkpoints = { decisions: [decision('target', 'approve', 'looks right')] };
  write(root, 'production/checkpoints.json', checkpoints);
  assert.match(conceptProblems(root).join('\n'), /conceptDigest/);
  assert.throws(() => templateGate(root), /conceptDigest/);
  assert.deepEqual(read(root, review), scores);
  assert.equal(flowStatus(root).current.id, 'concept');
  write(root, review, scores);
  assert.equal(flowStatus(root).current.id, 'slice');
  assert.deepEqual(read(root, 'production/checkpoints.json'), checkpoints);
  write(root, 'design/concept.md', `${conceptMd}\nA later unreviewed rewrite.`);
  assert.equal(flowStatus(root).current.id, 'concept');
  assert.equal(read(root, review).conceptDigest, sha(conceptMd));
});

test('new and invalid legacy reviews cannot backfill a missing digest', (t) => {
  const root = readyForTemplate();
  t.after(() => rmSync(path.dirname(root), { recursive: true, force: true }));
  const review = 'design/concept-scores.json';
  writeFileSync(path.join(root, review), JSON.stringify(scores));
  assert.equal(flowStatus(root).current.id, 'concept');
  legacy(root);
  write(root, 'design/concept.md', conceptMd.replace(quotes[0], 'a different scene'));
  assert.match(flowStatus(root).stages[1].problems.join('\n'), /not found/);
  assert.equal(read(root, review).conceptDigest, undefined);
});

test('the first playable is scored by a separate reviewer before the person plays it', () => {
  const root = project();
  write(root, 'design/concept.md', conceptMd);
  write(root, 'design/concept-scores.json', scores);
  write(root, 'design/concept-pick.json', { question: 'q', answer: 'A', concept: 'yard' });
  for (const shot of ['a.png', 'b.png', 'c.png']) write(root, `qa/${shot}`, 'png');
  write(root, 'design/slice-scores.json', { scores: passing('yard').scores, evidence: quotes, shots: ['qa/a.png', 'qa/b.png', 'qa/c.png'], reviewer: 'me' });
  assert.ok(sliceProblems(root).some((p) => p.includes('separate reviewer')));
  write(root, 'design/slice-scores.json', { scores: passing('yard').scores, evidence: quotes, shots: ['qa/a.png', 'qa/b.png', 'qa/c.png'], reviewer: 'fresh agent' });
  // Without a playable build there is no quick check yet, so the person is not asked to play.
  assert.ok(sliceProblems(root).every((p) => !p.includes('has not reviewed')));
  // Scores belong to one build, and a first playable may lose at most one point per dimension.
  write(root, 'ga.json', { id: 'g', title: 'g', version: '0.1.0', entry: 'game/index.html', anim });
  write(root, 'game/index.html', '<!doctype html><title>g</title>');
  const slice = (extra) => write(root, 'design/slice-scores.json', { scores: passing('yard').scores, evidence: quotes, shots: ['qa/a.png', 'qa/b.png', 'qa/c.png'], reviewer: 'fresh agent',
    runtimeDigest: runtimeDigest(read(root, 'ga.json')), ...extra });
  slice({});
  assert.ok(sliceProblems(root).some((p) => p.includes('"buildDigest"')));
  slice({ buildDigest: 'sha256:old' });
  assert.ok(sliceProblems(root).some((p) => p.includes('"buildDigest"')));
  const { digest } = playableIdentity(root, JSON.parse(readFileSync(path.join(root, 'ga.json'), 'utf8')));
  const currentShots = shotFixture(root, digest);
  slice({ buildDigest: digest, shots: currentShots });
  assert.ok(!sliceProblems(root).some((p) => p.includes('"buildDigest"')));
  assert.ok(!sliceProblems(root).some((p) => p.includes('unchanged frames')));
  const currentManifest = read(root, 'ga.json');
  write(root, 'ga.json', { ...currentManifest, title: 'A changed runtime' });
  assert.match(sliceProblems(root).join('\n'), /re-review the current runtime/);
  assert.match(sliceProblems(root).join('\n'), /unchanged frames/);
  write(root, 'ga.json', currentManifest);
  write(root, currentShots[1], 'different pixels');
  assert.match(sliceProblems(root).join('\n'), /unchanged frames/);
  shotFixture(root, digest);
  // One point down on a dimension is allowed; two is not.
  slice({ buildDigest: digest, shots: currentShots, scores: [2, 2, 2, 2, 1, 2, 1, 2] });
  assert.ok(!sliceProblems(root).some((p) => p.includes('lost more than a point')));
  slice({ buildDigest: digest, shots: currentShots, scores: [2, 2, 2, 2, 0, 2, 1, 2] });
  assert.ok(sliceProblems(root).some((p) => p.includes('no zero') || p.includes('lost more than a point')));
  slice({ evidence: Array(8).fill('fine') });
  assert.ok(sliceProblems(root).some((p) => p.includes('at least a phrase')));
  slice({ evidence: Array(8).fill('the same quoted line here') });
  assert.ok(sliceProblems(root).some((p) => p.includes('its own evidence line')));
  // A phone must keeps phone among the platforms the checks run on.
  write(root, 'requirements.json', { version: 1, frozen: true, userWords: 'must work on a phone', requirements: [{ id: 'R1', text: 'works on a phone', source: 'user', quote: 'must work on a phone', check: { kind: 'play' } }] });
  write(root, 'ga.json', { id: 'g', title: 'g', version: '0.1.0', platforms: ['desktop'] });
  assert.ok(sliceProblems(root).some((p) => p.includes('platforms leaves out "phone"')));
  write(root, 'ga.json', { id: 'g', title: 'g', version: '0.1.0', platforms: ['desktop', 'phone'] });
  assert.ok(!sliceProblems(root).some((p) => p.includes('platforms leaves out')));
  write(root, 'requirements.json', { ...requirements, requirements: [{ id: 'R1', text: 'works on an iPad', source: 'user', quote: '你定', check: { kind: 'play' } }] });
  assert.match(sliceProblems(root).join('\n'), /leaves out "tablet"/);
  write(root, 'ga.json', { id: 'g', title: 'g', version: '0.1.0', platforms: ['desktop', 'tablet'] });
  assert.doesNotMatch(sliceProblems(root).join('\n'), /leaves out "tablet"/);
});

test('the verify step refuses a report with failing suites', () => {
  const root = project();
  write(root, 'ga.json', { ...read(root, 'ga.json'), entry: 'game/index.html' });
  write(root, 'game/index.html', '<main>Ready</main>');
  const healthy = verifyFixture(root);
  write(root, 'qa/verification.json', healthy);
  assert.deepEqual(verifyProblems(root), []);
  write(root, 'qa/verification.json', { ...healthy, status: 'FAIL' });
  assert.match(verifyProblems(root).join('\n'), /inconsistent overall status/);
  write(root, 'qa/verification.json', { ...healthy, suites: {}, status: 'FAIL' });
  assert.match(verifyProblems(root).join('\n'), /missing valid results/);
  write(root, 'qa/verification.json', { status: 'FAIL', buildDigest: 'x', suites: {
    launch: { status: 'PASS', summary: 'ok' }, art: { status: 'FAIL', summary: 'A9' }, blind: { status: 'NOT_RUN', summary: '' } } });
  const problems = verifyProblems(root);
  assert.ok(problems.some((p) => /failing checks: art\b/.test(p)), problems.join('\n'));
  assert.ok(!problems.some((p) => /checks that did not run:.*blind/.test(p)));
  // A check that did not run blocks, unless it waits for a person, a model host or ga trust.
  write(root, 'qa/verification.json', { status: 'PASS', buildDigest: 'x', suites: {
    launch: { status: 'PASS' }, ux: { status: 'NOT_RUN', summary: 'U3 no preview' }, firstlook: { status: 'NOT_RUN' }, mastery: { status: 'NOT_RUN' } } });
  const notRun = verifyProblems(root);
  assert.ok(notRun.some((p) => /did not run: ux$|did not run: ux;/.test(p)), notRun.join('\n'));
  assert.ok(!notRun.some((p) => /checks that did not run:.*(?:firstlook|mastery)/.test(p)));
});

test('handover discloses current source support, rule replays and the scope of human learning separately', (t) => {
  const { root, contract } = sourceProject(t);
  const manifest = { ...read(root, 'ga.json'), entry: 'game/index.html' };
  write(root, 'ga.json', manifest);
  write(root, manifest.entry, '<main>Switch the adjacent cars.</main>');
  write(root, 'design/knowledge.json', { rules: [{ id: 'K1', role: 'deciding', kind: 'skill',
    statement: cardKnowledge.claim, sourceId: source.id, section: passage.section,
    boundary: 'simplified', boundaryNote: 'The model treats cars as numeric values and omits physical coupling limits.' }] });
  const { digest: buildDigest } = playableIdentity(root, manifest);
  const identity = { buildDigest };
  const fixture = { status: 'PASS', summary: 'Unit test result', details: { rules: [{ id: 'K1', ok: true }],
    ruleEvidence: { status: 'PASS', details: { identity, rows: [{ pass: true }, { pass: true }] } } } };
  const full = (groundTruth = fixture) => verifyFixture(root, { overrides: { groundTruth } });
  const handover = (report = full()) => handoverReview(root, { version: 1 }, report).knowledge;
  assert.equal(handover().sourceSupport, 'pending');
  assert.equal(handover().learning.status, 'not-claimed');
  assert.deepEqual(handover().rules, { status: 'PASS', cases: 2, policyComparison: true });
  const receipt = { version: 1, buildDigest, runtimeDigest: runtimeDigest(manifest), rules: [{ ruleId: 'K1', passage, review: { ...independent } }] };
  write(root, 'qa/source-review.json', receipt);
  receipt.rules[0].review.digest = expectedDigest(handover().sourceProblem);
  write(root, 'qa/source-review.json', receipt);
  const reviewed = handover();
  assert.equal(reviewed.sourceSupport, 'reviewed');
  assert.match(reviewed.sources[0].boundaryNote, /omits physical coupling/);
  assert.doesNotMatch(JSON.stringify(reviewed), /Swap an adjacent pair/);
  write(root, 'qa/source-review.json', { ...receipt, buildDigest: 'sha256:old' });
  assert.equal(handover().sourceSupport, 'pending');
  assert.match(handover().sourceProblem, /current playable build and runtime/);
  write(root, 'qa/source-review.json', receipt);
  write(root, 'requirements.json', { ...contract, learningClaim: 'Better comparison of unseen adjacent cases.' });
  assert.equal(handover().learning.status, 'pending');
  const measured = { ...fixture, details: { ...fixture.details, evidence: { status: 'PASS', details: { identity, origin: 'human',
    attempts: Array(5).fill({}), ablation: { pairs: [{}, {}] }, transfer: { correct: true } } } } };
  const tested = full(measured);
  assert.deepEqual(handover(tested).learning, { status: 'measured', attempts: 5, ablationPairs: 2 });
  assert.match(verificationDisclosure(tested.suites, () => 'ga verify', 'en'), /learning outside the recorded assessment/);
  const synthetic = structuredClone(measured);
  synthetic.details.evidence.details.origin = 'synthetic';
  assert.equal(handover(full(synthetic)).learning.status, 'pending');
  write(root, source.file, `Changed source\n${passage.quote}\n`);
  assert.equal(handover(tested).sourceSupport, 'pending');
  assert.equal(handover(tested).learning.status, 'pending');
  assert.equal(handover(tested).rules.status, 'NOT_RUN');
});

test('a request on a topic already started resumes it, wherever the project sits nearby', () => {
  assert.ok(sameTopic('use ga-start to make a game about the water cycle', 'use ga-start to make a game about the water cycle, for my class'));
  assert.ok(sameTopic('用 ga-start 帮我做一个关于二分查找的游戏', '用 ga-start 帮我做一个关于二分查找的游戏，给初二学生'));
  assert.ok(!sameTopic('use ga-start to make a game about the water cycle', 'use ga-start to make a game about photosynthesis'));
  assert.ok(!sameTopic('用 ga-start 帮我做一个关于牛顿第二定律的游戏', '用 ga-start 帮我做一个关于牛顿第一定律的游戏'));
  const base = mkdtempSync(path.join(tmpdir(), 'ga-find-'));
  const deep = path.join(base, 'a', 'b', 'wc');
  newProject(deep, 'make a game about the water cycle');
  assert.deepEqual(findProjects(base), [deep]);
  assert.deepEqual(findProjects(path.join(deep, 'design')), [deep]);
  const again = spawnSync(process.execPath, [GA, 'start', 'wc2', 'make a game about the water cycle for my class'], { cwd: base, encoding: 'utf8' });
  assert.notEqual(again.status, 0);
  assert.match(again.stderr, /already started in a\/b\/wc .*run ga next a\/b\/wc/);
  const second = spawnSync(process.execPath, [GA, 'start', 'wc2', 'make a game about the water cycle for my class', '--again'], { cwd: base, encoding: 'utf8' });
  assert.equal(second.status, 0, second.stderr);
});

test('ga start and ga next from the command line, including a resumed session', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'ga-flow-cli-'));
  const r = spawnSync(process.execPath, [GA, 'start', 'bubble', REQUEST], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /步骤 1\/9: 一次确认所有需求/);
  assert.match(r.stdout, /完成后运行 npx --no-install ga next bubble/);
  assert.doesNotMatch(r.stdout, /<dir>/);
  // The same sentence again, in a new session with another folder name, resumes instead of starting over.
  const again = spawnSync(process.execPath, [GA, 'start', 'bubble-sort', REQUEST], { cwd: dir, encoding: 'utf8' });
  assert.notEqual(again.status, 0);
  assert.match(again.stderr, /already started in bubble .*: run ga next bubble/);
  // Inside the project, its own name still works.
  const inside = spawnSync(process.execPath, [GA, 'next', 'bubble'], { cwd: path.join(dir, 'bubble'), encoding: 'utf8' });
  assert.equal(inside.status, 0, inside.stderr);
});

test('full verify writes one Not verified block with pending suites, reasons and runnable commands', (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'ga-disclosure-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  cpSync(new URL('./fixtures/toy', import.meta.url), root, { recursive: true });
  const req = read(root, 'requirements.json');
  req.requirements[0].check = { kind: 'play' };
  write(root, 'requirements.json', req);
  const verify = (...args) => spawnSync(process.execPath, [GA, 'verify', root, ...args], {
    encoding: 'utf8', env: { ...process.env, GA_BROWSER_ENGINE: 'unavailable-test-browser' },
  });
  const full = verify('--details');
  assert.equal(full.status, 1, full.stderr);
  const report = read(root, 'qa/verification.json');
  assert.equal(Object.keys(report).at(-1), 'notVerified');
  assert.ok(full.stdout.endsWith(`${report.notVerified}\n`), full.stdout);
  assert.match(report.notVerified, /^Not verified\n/);
  assert.equal(report.suites.spec.status, 'PENDING');
  assert.ok(Object.values(report.suites).some(({ status }) => status === 'NOT_RUN'));
  const displayed = [...report.notVerified.matchAll(/^- (\w+) \((NOT_RUN|PENDING|NOT_APPLICABLE)\)/gm)].map((match) => match[1]);
  assert.deepEqual(displayed, Object.keys(report.suites).filter((id) => id === 'audio' ||
    ['NOT_RUN', 'PENDING'].includes(report.suites[id].status)));
  for (const id of displayed) assert.ok(report.notVerified.includes(`- ${id} (${report.suites[id].status}) — ${report.suites[id].summary}\n  Run: npx --no-install ga verify `));
  assert.match(report.notVerified, /real players’ learning, long play sessions, and devices .*ga\.json\.$/);
  const subset = verify('--only', 'spec', '--json');
  assert.equal(subset.status, 0, subset.stderr);
  const partial = JSON.parse(subset.stdout);
  assert.equal(partial.suites.spec.status, 'PENDING');
  assert.equal(partial.notVerified, undefined);
  assert.deepEqual(read(root, 'qa/verification.json'), report);
});

test('a standalone game gets one polish question and resumes on the frozen reply', (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'ga-polish-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  cpSync(new URL('./fixtures/toy', import.meta.url), root, { recursive: true });
  const original = read(root, 'requirements.json');
  const request = '用 ga-start 帮我把这个游戏打磨一下';
  const started = run('start', root, request);
  assert.equal(started.status, 0, started.stderr);
  assert.match(started.stdout, /第 1 轮打磨/);
  assert.match(started.stdout, /步骤 1\/4: 确认本轮修改/);
  assert.match(started.stdout, /一条带推荐的问题/);
  assert.doesNotMatch(started.stdout, /kickoff|concept cards|approve the style/i);
  assert.equal(read(root, 'production/flow.json').mode, 'polish');
  const contract = read(root, 'requirements.json');
  assert.ok(contract.userWords.startsWith(original.userWords) && contract.userWords.endsWith(request));
  assert.equal(contract.frozen, false);
  assert.deepEqual(contract.requirements, original.requirements);

  const question = 'A. 放大第一步提示（推荐） B. 缩短第一关';
  write(root, 'design/polish-1.json', { question });
  assert.match(run('next', root).stdout, /已记录的问题/);
  assert.equal(run('start', root, request).status, 0, 'retry does not create another round');
  assert.deepEqual(read(root, 'requirements.json'), contract);
  write(root, 'design/polish-1.json', { question, answer: '你定', chosen: '放大第一步提示', requirementId: 'R2' });
  write(root, 'requirements.json', { ...contract, frozen: true, userWords: `${contract.userWords}\n你定`,
    requirements: [...contract.requirements, { id: 'R2', source: 'user', text: '放大第一步提示', assumed: true, check: { kind: 'visual' } }] });
  assert.match(run('next', root).stdout, /步骤 2\/4: 制作首个可玩版本并试玩/);
  assert.equal(existsSync(path.join(root, 'design/kickoff.json')), false);
  assert.equal(existsSync(path.join(root, 'design/concept-pick.json')), false);
});

test('a delivered flow game starts a concrete polish round with fresh review and verification', async (t) => {
  const root = readyForTemplate();
  legacy(root);
  t.after(() => rmSync(path.dirname(root), { recursive: true, force: true }));
  const manifest = { id: 'bubble', title: 'Bubble', version: '0.1.0', entry: 'game/index.html', anim, claims: { agents: false } };
  write(root, 'ga.json', manifest);
  write(root, manifest.entry, '<!doctype html><title>Bubble</title>');
  const buildDigest = playableIdentity(root, manifest).digest;
  const shots = shotFixture(root, buildDigest);
  const runtime = runtimeDigest(manifest);
  const slice = { scores: passing('yard').scores, evidence: quotes, reviewer: 'independent reviewer', shots, buildDigest, runtimeDigest: runtime };
  const checks = verifyFixture(root, { scope: 'subset' });
  const decisions = [decision('target', 'approve', 'approve style'),
    { ...decision('greybox', 'approve', 'played'), buildDigest, runtimeDigest: runtime }];
  const overrides = { spec: { status: 'PENDING', summary: 'Waiting for reviewer.', details: {} } };
  write(root, 'production/adoption.json', { version: 1, game: 'bubble', entry: manifest.entry });
  write(root, 'design/slice-scores.json', slice);
  write(root, 'qa/subsets/quick/verification.json', checks);
  write(root, 'production/checkpoints.json', { version: 1, decisions });
  const saved = verifyFixture(root, { overrides });
  const disclosure = verificationDisclosure(saved.suites, (id) => `npx --no-install ga verify . --only ${id}`, 'zh-CN');
  write(root, 'qa/verification.json', saved);
  assert.equal(flowStatus(root).current.id, 'verify', 'a legacy report needs a rerun before hand-over');
  write(root, 'qa/verification.json', { ...saved, notVerified: disclosure });
  const handover = run('next', root);
  assert.match(handover.stdout, /步骤 9\/9: 交付可玩版本/);
  assert.match(handover.stdout, /逐字附上报告末尾的验证缺口/);
  assert.match(handover.stdout, /出处支持待独立复核/);
  assert.match(handover.stdout, /本项目未提出真人学习效果主张/);
  assert.ok(handover.stdout.endsWith(`${disclosure}\n`));

  const handoverReceipt = 'qa/sessions/hand-over.json';
  const { deliveryIdentity, handover: { environment } } = JSON.parse(run('next', root, '--json').stdout);
  assert.equal(environment.status, 'NOT_APPLICABLE');
  assert.deepEqual(deliveryIdentity, { buildDigest, disclosureDigest: `sha256:${sha(disclosure)}` });
  const server = await serve(root);
  t.after(() => server.close());
  const sent = { version: 1, ...deliveryIdentity, link: server.base + '/game/index.html',
    route: 'loopback', verifiedAt: new Date().toISOString() };
  write(root, handoverReceipt, { ...sent, buildDigest: 'sha256:older' });
  const stale = run('next', root, '--delivered', handoverReceipt);
  assert.equal(stale.status, 2, stale.stderr);
  assert.match(stale.stderr, /delivery receipt needs.*buildDigest/);
  assert.equal(existsSync(path.join(root, 'qa/sessions/flow-delivery-1.json')), false);
  write(root, handoverReceipt, sent);
  const delivered = await recordDelivery(root, handoverReceipt);
  assert.equal(delivered.current.id, 'delivered');
  assert.equal(delivered.delivery.link, sent.link);
  assert.equal(delivered.delivery.preview.scope, server.base + '/');
  assert.equal(delivered.delivery.preview.runtimeDigest, runtimeDigest(manifest));
  assert.equal(delivered.stages.at(-1).status, 'done');
  assert.deepEqual(JSON.parse(run('next', root, '--delivered', handoverReceipt, '--json').stdout).delivery, delivered.delivery);
  assert.match(run('next', root).stdout, /已交付 http/);
  rmSync(path.join(root, 'qa/verification.json'));
  assert.equal(flowStatus(root).current.id, 'delivered', 'the verified delivery stays terminal after its working report is removed');
  write(root, 'qa/verification.json', { ...saved, notVerified: disclosure });

  const request = '把结算画面的字号放大';
  const started = run('start', root, request, '--json');
  assert.equal(started.status, 0, started.stderr);
  const state = JSON.parse(started.stdout);
  assert.equal(state.mode, 'polish');
  assert.equal(state.round, 2);
  assert.equal(state.current, 'slice');
  assert.match(state.stages[1].problems[0], /score polish round 2/);
  assert.equal(read(root, 'requirements.json').requirements.at(-1).quote, request);
  assert.equal(read(root, 'requirements.json').frozen, true);
  assert.deepEqual(read(root, 'design/kickoff.json'), kickoff);
  assert.deepEqual(read(root, 'design/concept-scores.json'), { ...scores, conceptDigest: sha(conceptMd) });

  write(root, 'design/slice-scores.json', { ...slice, round: 2 });
  assert.match(flowStatus(root).stages[1].problems[0], /no quick check/);
  const at = read(root, 'production/flow.json').startedAt;
  write(root, 'qa/subsets/quick/verification.json', { ...checks, at });
  assert.match(flowStatus(root).stages[1].problems[0], /independent reviewer must identify/);
  write(root, 'production/checkpoints.json', { version: 1, decisions: [...decisions, { ...decisions[1], round: 2, at }] });
  assert.match(flowStatus(root).stages[2].problems[0], /full verification for polish round 2/);
  write(root, 'qa/verification.json', { ...verifyFixture(root, { at, overrides }), notVerified: disclosure });
  const polished = run('next', root);
  assert.match(polished.stdout, /步骤 4\/4: 交付可玩版本/);
  assert.match(polished.stdout, /方向是否合适，以及最想先改什么/);
  assert.ok(polished.stdout.endsWith(`${disclosure}\n`));
  assert.equal(run('start', root, 'Shorten the timer').status, 0);
  assert.equal(read(root, 'production/flow.json').round, 3);
});

test('the delivery check binds the normal reachable link to both runtime and playable bytes', async (t) => {
  const root = readyForTemplate();
  t.after(() => rmSync(path.dirname(root), { recursive: true, force: true }));
  const manifest = { id: 'bubble', title: 'Bubble', version: '1', entry: 'game/index.html' };
  write(root, 'ga.json', manifest);
  write(root, manifest.entry, '<h1>Rail yard</h1><script src="yard.js"></script>');
  write(root, 'game/yard.js', 'document.body.dataset.ready = "yes";');
  const server = await serve(root);
  t.after(server.close);
  const receipt = { link: `${server.base}/${manifest.entry}`, buildDigest: playableIdentity(root, manifest).digest };
  await assert.doesNotReject(verifyDeliveryLink(root, receipt));
  await assert.rejects(verifyDeliveryLink(root, { ...receipt, link: receipt.link + '?fast=1' }), /normal playable entry/);
  const wrong = mkdtempSync(path.join(tmpdir(), 'ga-flow-wrong-routed-'));
  t.after(() => rmSync(wrong, { recursive: true, force: true }));
  cpSync(root, wrong, { recursive: true });
  write(wrong, 'game/yard.js', 'document.body.dataset.ready = "stale";');
  const stale = await serve(wrong);
  t.after(stale.close);
  await assert.rejects(verifyDeliveryLink(root, { ...receipt, link: `${stale.base}/${manifest.entry}` }),
    /different bytes for game\/yard.js/);
});

function classroomProject(t, mode) {
  const root = readyForTemplate();
  legacy(root); // Exercise classroom delivery with the existing v1 approval fixture.
  t.after(() => rmSync(path.dirname(root), { recursive: true, force: true }));
  const manifest = { id: 'bubble', title: 'Bubble', genre: 'Puzzle', version: '0.1.0', entry: 'game/index.html',
    platforms: ['desktop'], i18n: { default: 'en', locales: ['en'] }, claims: { knowledge: false, agents: false }, anim };
  write(root, 'design/kickoff.json', { ...kickoff, chosen: { ...kickoff.chosen, deliveryMode: mode } });
  write(root, 'ga.json', manifest);
  write(root, 'LICENSE', 'Private test fixture distribution terms.');
  write(root, manifest.entry, `<!doctype html><html lang="en"><title>Bubble</title>
    <button id="move">Move</button><button id="finish" disabled>Finish</button>
    <section id="result" hidden>Complete <button id="retry">Retry</button></section>
    <script type="module" src="play.js"></script>`);
  write(root, 'game/play.js', `
    const get = (id) => document.getElementById(id);
    let turn = 0;
    window.__GA__ = { version: 1, state: () => ({ turn }) };
    get('move').onclick = (event) => {
      if (!event.isTrusted) throw new Error('expected browser input');
      turn = 1;
      get('finish').disabled = false;
    };
    get('finish').onclick = () => { turn = 2; get('result').hidden = false; };
    get('retry').onclick = () => { turn = 0; get('result').hidden = true; get('finish').disabled = true; };`);
  const click = (target) => ({ kind: 'click', target });
  write(root, 'qa/offline-route.json', { version: 1, first: [click('#move')], finish: [click('#finish')],
    restart: [click('#retry')], firstState: { source: 'state', path: ['turn'], equals: 1 }, result: { target: '#result', text: 'Complete' } });
  write(root, 'production/adoption.json', { version: 1, game: manifest.id, entry: manifest.entry });
  const decisions = [decision('target', 'approve', 'approve style')];
  const refresh = () => {
    const flow = read(root, 'production/flow.json');
    const { digest: buildDigest } = playableIdentity(root, read(root, 'ga.json'));
    const shots = shotFixture(root, buildDigest);
    const at = new Date().toISOString();
    const runtime = runtimeDigest(read(root, 'ga.json'));
    write(root, 'design/slice-scores.json', { scores: passing('yard').scores, evidence: quotes,
      reviewer: 'independent reviewer', shots, buildDigest, runtimeDigest: runtime, round: flow.round });
    write(root, 'production/checkpoints.json', { version: 1, decisions: [...decisions,
      { ...decision('greybox', 'approve', 'played'), round: flow.round, buildDigest, runtimeDigest: runtime, at }] });
    write(root, 'qa/subsets/quick/verification.json', verifyFixture(root, { scope: 'subset', at }));
    const report = verifyFixture(root, { at });
    write(root, 'qa/verification.json', { ...report, notVerified: verificationDisclosure(report.suites, () => 'ga verify .', 'zh-CN') });
  };
  refresh();
  return { root, manifest, refresh };
}

test('a classroom hand-over sends the real exported file and re-exports for a new round', (t) => {
  const { root, manifest, refresh } = classroomProject(t, 'offline-file');
  const classroomKickoff = read(root, 'design/kickoff.json');
  const { chosen: initialChoice } = classroomKickoff;
  write(root, 'design/kickoff.json', { ...classroomKickoff, chosen: { ...initialChoice,
    deliveryTarget: { ...initialChoice.deliveryTarget, devices: ['desktop', 'tablet'] } } });
  assert.match(sliceProblems(root).join('\n'), /platforms must include the classroom targets tablet/);
  write(root, 'design/kickoff.json', classroomKickoff);
  const before = flowStatus(root);
  assert.equal(before.current.id, 'slice');
  assert.match(before.stages[6].problems.join('\n'), /first move.*--classroom-export zip/);
  const localOnly = 'qa/sessions/sent.json';
  write(root, localOnly, { version: 1, route: 'loopback', link: 'http://127.0.0.1/game/index.html' });
  assert.match(run('next', root, '--delivered', localOnly).stderr, /first move.*--classroom-export zip/);

  const saved = run('next', root, '--classroom-export', 'zip', '--json');
  assert.equal(saved.status, 0, saved.stderr);
  const status = JSON.parse(saved.stdout);
  assert.equal(status.current, 'deliver');
  const { classroom, deliveryIdentity } = status;
  assert.deepEqual(classroom.locales, ['en']);
  assert.equal(classroom.howTo.length, 2);
  assert.equal(classroom.tested.length, 1);
  assert.match(classroom.tested[0].device, /Chromium.*desktop.*1280×800/);
  const artifact = path.join(root, classroom.artifact);
  const receipt = path.join(root, classroom.receiptFile);
  const readyArtifact = readFileSync(artifact);
  const readyReceipt = readFileSync(receipt);
  assert.equal(sha(readyArtifact), deliveryIdentity.artifactSha256);
  assert.equal(JSON.parse(readyReceipt).sha256, deliveryIdentity.artifactSha256);
  const handover = run('next', root).stdout;
  assert.ok(handover.includes(artifact) && handover.includes(receipt));
  assert.match(handover, /语言 en\n实测设备 Chromium/);
  assert.match(handover, /1\. 将整个 ZIP.*\n2\. 在浏览器.*index\.html.*\n实体设备/);

  const fullReport = read(root, 'qa/verification.json');
  write(root, 'qa/verification.json', { ...fullReport, scope: 'subset' });
  assert.equal(flowStatus(root).current.id, 'verify');
  assert.match(verifyProblems(root).join('\n'), /full default-profile ga verify/);
  write(root, 'qa/verification.json', fullReport);

  rmSync(artifact);
  assert.match(verifyProblems(root).join('\n'), /file is missing.*--classroom-export zip/);
  assert.equal(flowStatus(root).current.id, 'verify');
  writeFileSync(artifact, Buffer.concat([readyArtifact, Buffer.from('tampered')]));
  assert.match(verifyProblems(root).join('\n'), /file bytes do not match.*--classroom-export zip/);
  writeFileSync(artifact, readyArtifact);
  rmSync(receipt);
  assert.match(verifyProblems(root).join('\n'), /receipt.*student\.zip\.receipt\.json.*--classroom-export zip/);
  writeFileSync(receipt, readyReceipt);
  write(root, 'ga.json', { ...manifest, orientation: 'landscape' });
  refresh();
  assert.equal(read(root, 'qa/verification.json').buildDigest, deliveryIdentity.buildDigest, 'runtime declarations are outside playableIdentity');
  assert.match(verifyProblems(root).join('\n'), /current delivery entry.*--classroom-export zip/);
  write(root, 'ga.json', manifest);
  refresh();

  const sent = { version: 1, ...deliveryIdentity, route: 'offline-file', verifiedAt: new Date().toISOString() };
  write(root, localOnly, { ...sent, link: 'http://127.0.0.1/game/index.html', route: 'loopback' });
  assert.match(run('next', root, '--delivered', localOnly).stderr, /current offline-file/);
  write(root, localOnly, sent);
  const delivered = run('next', root, '--delivered', localOnly, '--json');
  assert.equal(delivered.status, 0, delivered.stderr);
  assert.equal(JSON.parse(delivered.stdout).delivery.artifact, classroom.artifact);
  assert.deepEqual(read(root, 'qa/sessions/flow-delivery-1.json').classroom, classroom);

  const nextRound = run('start', root, 'Make the result larger');
  assert.equal(nextRound.status, 0, nextRound.stderr);
  write(root, manifest.entry, readFileSync(path.join(root, manifest.entry), 'utf8').replace('<section', '<section style="font-size:32px"'));
  refresh();
  assert.equal(flowStatus(root).current.id, 'slice');
  const nextFile = run('next', root, '--classroom-export', 'html', '--json');
  assert.equal(nextFile.status, 0, nextFile.stderr);
  const revised = JSON.parse(nextFile.stdout);
  assert.equal(revised.current, 'deliver');
  assert.equal(revised.round, 2);
  assert.match(revised.classroom.artifact, /student\.html$/);
  assert.notEqual(revised.deliveryIdentity.buildDigest, deliveryIdentity.buildDigest);
  assert.notEqual(revised.classroom.artifact, classroom.artifact);
  write(root, localOnly, { ...sent, ...revised.deliveryIdentity });
  const resent = run('next', root, '--delivered', localOnly);
  assert.equal(resent.status, 0, resent.stderr);
  assert.equal(read(root, 'qa/sessions/flow-delivery-2.json').artifact, revised.classroom.artifact);
  assert.ok(existsSync(artifact), 'the first round still points to the exact bytes that were sent');
});

test('the classroom link trial rejects same-machine URLs before recording a first move', (t) => {
  const { root } = classroomProject(t, 'classroom-link');
  for (const host of ['127.0.0.1', 'localhost.', '[::1]', '[::ffff:127.0.0.1]']) {
    const attempt = run('next', root, '--classroom-link', `http://${host}/game/index.html`);
    assert.equal(attempt.status, 2);
    assert.match(attempt.stderr, /student-facing HTTP\(S\) entry reachable from the target network/);
  }
  assert.equal(flowStatus(root).current.id, 'slice');
  assert.match(verifyProblems(root).join('\n'), /--classroom-link <student-url>/);
  assert.equal(existsSync(path.join(root, 'qa/sessions/flow-classroom-1.json')), false);
});

test('a reachable classroom link opens and accepts the first real move before hand-over', async (t) => {
  const address = Object.values(networkInterfaces()).flat().find((row) => row.family === 'IPv4' && !row.internal)?.address;
  if (!address) return t.skip('no non-loopback IPv4 interface for the local classroom link fixture');
  const { root, manifest } = classroomProject(t, 'classroom-link');
  const served = new Map([['/ga.json', 'application/json'], [`/${manifest.entry}`, 'text/html'], ['/game/play.js', 'text/javascript']]);
  const server = createServer((request, response) => {
    const url = new URL(request.url, 'http://classroom.invalid');
    if (url.pathname === '/favicon.ico') return response.writeHead(204).end();
    const mime = served.get(url.pathname);
    if (!mime) return response.writeHead(404).end();
    response.writeHead(200, { 'Content-Type': mime });
    response.end(readFileSync(path.join(root, url.pathname)));
  });
  t.after(() => server.close());
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, address, resolve));
  const link = `http://${address}:${server.address().port}/${manifest.entry}`;
  const status = await tryClassroomEntry(root, { link });
  assert.equal(status.current.id, 'deliver');
  assert.equal(status.classroom.link, link);
  assert.deepEqual(status.classroom.locales, ['en']);
  assert.match(status.classroom.tested[0].device, /chromium.*desktop/i);
  const sent = 'qa/sessions/sent.json';
  write(root, sent, { version: 1, ...status.deliveryIdentity, route: 'classroom-link', verifiedAt: new Date().toISOString() });
  assert.equal((await recordDelivery(root, sent)).delivery.link, link);
});

test('a recorded delivery can open a scoped round after a working copy edit', (t) => {
  for (const [request, stage] of [['Make the result text larger', 'slice'], ['Change the visual style', 'style'], ['Add a new mechanic', 'concept']]) {
    const root = readyForTemplate();
    t.after(() => rmSync(path.dirname(root), { recursive: true, force: true }));
    const manifest = { id: 'bubble', title: 'Bubble', version: '0.1.0', entry: 'game/index.html', anim };
    write(root, 'ga.json', manifest);
    write(root, manifest.entry, '<main>The edited working copy</main>');
    const now = new Date().toISOString();
    write(root, 'qa/sessions/flow-delivery-1.json', { version: 1, link: 'http://127.0.0.1:9876/game/index.html', route: 'loopback',
      buildDigest: `sha256:${sha('first package')}`, disclosureDigest: `sha256:${sha('first disclosure')}`, verifiedAt: now, deliveredAt: now });
    const historical = flowStatus(root);
    assert.equal(historical.delivery, undefined);
    assert.deepEqual(historical.historicalDelivery, read(root, 'qa/sessions/flow-delivery-1.json'));
    const started = run('start', root, request, '--json');
    assert.equal(started.status, 0, started.stderr);
    const result = JSON.parse(started.stdout);
    assert.equal(result.current, stage);
    assert.equal(result.request, request);
    assert.equal(result.round, 2);
    assert.deepEqual(result.historicalDelivery, historical.historicalDelivery);
  }
});
