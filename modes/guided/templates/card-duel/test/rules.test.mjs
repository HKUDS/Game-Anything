import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { templatePackage } from '../../../../../harness/cli/test/fixtures/template-package.mjs';
import { cardDuelFiles } from '../materialize.mjs';
import { compileFill } from '../build-rules.mjs';
import { place, grade } from '../rules/calibration.mjs';

const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
const structureRaw = read('../../../../../integrations/skills/ga-game-design/structures/card-duel.json');
const structure = JSON.parse(structureRaw);
const fills = ['knowledge', 'pooling'].map((id) => JSON.parse(read('../design/' + id + '.json')));
const authoredLevels = JSON.parse(read('../design/levels.json'));
const dir = templatePackage('card-duel', after);
const { createDuel } = await import(pathToFileURL(path.join(dir, 'game/duel.mjs')));
const { chooseAction, conditionPolicy } = await import(pathToFileURL(path.join(dir, 'game/policy.mjs')));
const task = { seed: 400013, split: 'heldout', scenario: 'trials', difficulty: 2 };

// Freeze the player pace before running the campaign. Seconds are per visible decision
// or interaction; deal review is counted once per heat, even when the previous heat was a rest.
const seconds = { deal: 4, card: 8, undo: 4, lock: 5, continue: 4 };
const median = (samples) => {
  const sorted = [...samples].sort((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
};

function load(knowledge, theme = 'default', pack) {
  const files = cardDuelFiles(theme, { knowledge, pack });
  const context = vm.createContext({ window: {} });
  vm.runInContext(files['game/ga-kernel.js'] + '\n' + files['game/rules.js'], context);
  const manifest = JSON.parse(files['ga.json']);
  const { window: { GAME_RULES: rules, GAKernel: factory } } = context;
  const identity = { id: manifest.id, version: manifest.version, digest: 'test' };
  const witness = JSON.parse(files['game/structure-witness.json']);
  return { files, rules, witness, ...createDuel(manifest, identity, factory, rules, witness) };
}

function playerMove(api, config, seat = 'player') {
  return chooseAction(config, { observation: api.env.observe(seat), legal: api.env.legal(seat) });
}

function replay(api, config) {
  const times = Array(config.beats.length).fill(0), phases = [], witnessed = [], steps = [];
  let previous = -1;
  while (api.status() === 'playing' && steps.length < 250) {
    const before = api.state();
    const phase = api.phase();
    if (phases.at(-1) !== phase) phases.push(phase);
    if (before.round !== previous) {
      times[before.level] += seconds.deal;
      previous = before.round;
    }
    const move = playerMove(api, config);
    assert.ok(api.step(move), 'legal player move: ' + move);
    const after = api.state();
    steps.push(move);
    times[before.level] += seconds[move.split('-')[0]];
    const played = move.startsWith('card-') ? before.benches[0].hand[Number(move.at(-1))] : null;
    witnessed.push({ phase, move, before, after, played });
  }
  assert.notEqual(api.status(), 'playing', 'informed replay completes');
  return { phases, times, witnessed, steps };
}

test('four slot shapes drive the reducer, including ideal boundaries and local scope', () => {
  for (const [i, fill] of fills.entries()) {
    const { knowledge, config: { slots } } = compileFill(fill, authoredLevels);
    const example = structure.examples[i];
    assert.deepEqual(knowledge.slots, example.slots);
    const card = (rule, inputs, socket = 0, scope) => ({ rule, inputs, socket, scope });
    assert.deepEqual(place(slots, [6], card('K1', [3])), [9]);
    assert.deepEqual(place(slots, [6], card('K2', [3])), [2]);
    assert.deepEqual(place(slots, [[2, 4]], card('K2', [[2, 1]])), [2]);
    assert.equal(place(slots, [0], card('K2', [3])), null);
    assert.deepEqual(place(slots, [6, 7], card('K3', [8, 8, 8, 8])), [2, 7]);
    assert.equal(place(slots, [6], card('K3', [8, 9, 8, 8])), null);
    const { scope } = slots.K4.parameters;
    assert.equal(scope, 'selected-socket');
    assert.deepEqual(place(slots, [6, 7], card('K4', [0], 1, scope)), [6, 0]);
    assert.equal(place(slots, [6, 7], card('K4', [0], 1, 'outside')), null);
    assert.equal(place(slots, [6, 7], card('K4', [0], 1, knowledge.slots.K4.parameters.scope)), null);
    assert.equal(place(slots, [6, 7], card('K4', [0], 2, scope)), null);
    assert.equal(place(slots, [6, 7], card('K4', [1], 1, scope)), null);
    assert.equal(grade(5.5, 5, [.2, .5, 1]), 2);
    assert.equal(grade(6.001, 5, [.2, .5, 1]), 0);
  }
});

test('duplicated estimates leave the variance of the mean unchanged', () => {
  const [circuit, pooling] = fills.map((fill) => compileFill(fill, authoredLevels).config.slots);
  const card = { rule: 'K3', socket: 0, inputs: Array(8).fill(8), copies: 2 };
  assert.deepEqual(place(pooling, [6, 7], card), [2, 7]);
  assert.deepEqual(place(circuit, [6, 7], card), [1, 7]);
  assert.equal(place(pooling, [6, 7], { ...card, copies: 3 }), null);
});

test('the same duplicate card decision needs the target rule', () => {
  const [circuit, pooling] = fills.map((fill) => compileFill(fill, authoredLevels).config.slots);
  const hand = [
    { rule: 'K3', socket: 0, cost: 1, inputs: Array(8).fill([8]), copies: 2 },
    { rule: 'K3', socket: 0, cost: 1, inputs: Array(4).fill([6]), copies: 1 },
  ];
  const legal = [{ id: 'card-0' }, { id: 'card-1' }, { id: 'lock' }];
  for (const [target, native, frozen] of [[1, circuit, pooling], [2, pooling, circuit]]) {
    const view = { legal, observation: { groups: [[6]], hand, work: 1, target, bands: [.1], tried: 0 } };
    assert.equal(chooseAction({ slots: frozen }, view), 'card-1');
    assert.equal(conditionPolicy({ version: 1, slots: native })(view), 'card-0');
  }
});

test('the same opening and target accept the configured operand and reject a changed operand', () => {
  for (const original of fills) {
    const modified = structuredClone(original);
    modified.slots.K1.parameters.inputs[1] += 2;
    const { api } = load(original);
    const { api: variant } = load(modified);
    api.reset(1);
    variant.reset(1);
    const alternate = variant.snapshot();
    alternate.target = api.state().target;
    variant.restore(alternate);
    for (const [duel, fill] of [[api, original], [variant, modified]]) {
      for (const move of ['card-0', 'lock']) assert.ok(duel.step(move));
      const [a, b] = fill.slots.K1.parameters.inputs;
      assert.equal(duel.state().record[0].readings[0], a + b);
    }
    assert.equal(api.state().record[0].points[0], 3);
    assert.ok(variant.state().record[0].points[0] < 3);
  }
});

test('changing a K2 operand changes the matched L02 qualifier and the final verifier', (t) => {
  const authored = structuredClone(fills[1]);
  authored.slots.K2.parameters.inputs[0] += 4;
  const baseline = load(fills[1]);
  const edited = load(authored);
  for (const { api, rules } of [baseline, edited]) {
    api.reset(17);
    while (api.phase() === 'l01') assert.ok(api.step(playerMove(api, rules.config)));
  }
  const original = baseline.api.snapshot();
  const changed = edited.api.snapshot();
  assert.notEqual(changed.target, original.target);
  assert.equal(changed.round, original.round);
  assert.equal(JSON.stringify(changed.record), JSON.stringify(original.record), 'K1 replays agree before K2 is introduced');
  edited.api.restore({ ...changed, target: original.target });
  const move = playerMove(baseline.api, baseline.rules.config);
  assert.ok(move.startsWith('card-'));
  for (const { api, rules } of [baseline, edited]) {
    for (const id of [move, 'lock']) assert.ok(api.step(id));
    replay(api, rules.config);
  }
  const record = ({ api }) => api.state().record[original.round];
  assert.equal(record(baseline).seal, true);
  assert.equal(record(edited).seal, false);
  assert.notEqual(record(edited).readings[0], record(baseline).readings[0]);
  const verify = ({ api }) => api.env.verify('player');
  assert.equal(verify(baseline).success, true);
  assert.equal(verify(edited).success, false);
  assert.ok(verify(baseline).score > verify(edited).score);
  for (const duel of [baseline, edited]) t.diagnostic(JSON.stringify({ reading: record(duel).readings[0],
    target: record(duel).target, heatPoints: record(duel).points[0], seal: record(duel).seal, verify: verify(duel) }));
});

test('every supported look preserves the full structured trajectory of each fill', () => {
  function run(fill, pack) {
    const { api: { env }, rules } = load(fill, 'default', pack);
    const frames = [env.reset(task)];
    while (frames.at(-1).status === 'playing') {
      const view = frames.at(-1);
      const action = chooseAction(rules.config, view);
      frames.push(env.step({ seat: view.seat, action }));
      assert.ok(frames.length < 250, 'a structured duel has a finite horizon');
    }
    return JSON.stringify(frames);
  }
  for (const fill of fills) {
    const baseline = run(fill, 'cozy-pixel');
    for (const pack of ['ink-and-paper', 'bold-comic']) assert.equal(run(fill, pack), baseline);
  }
  const different = structuredClone(fills[1]);
  different.slots.K2.parameters.inputs[0] += 4;
  assert.notEqual(run(different, 'bold-comic'), run(fills[1], 'bold-comic'));
});

test('seeded courses keep the opening public view and change future deals; restores keep the course', () => {
  const { api: { env }, rules } = load(fills[0]);
  const courses = new Set(), deals = new Set();
  const opening = env.reset(task).observation;
  for (let seed = 400013; seed < 400037; seed++) {
    const view = env.reset({ ...task, seed });
    const saved = env.snapshot();
    assert.deepEqual(view.observation, opening);
    courses.add(JSON.stringify(saved.task.spec.course));
    const nextDeal = () => {
      let view = env.restore(saved);
      while (view.observation.heat === 1) {
        view = env.step({ seat: view.seat, action: chooseAction(rules.config, view) });
      }
      return view;
    };
    const next = nextDeal();
    deals.add(next.observation.target);
    assert.deepEqual(nextDeal(), next);
  }
  assert.equal(courses.size, 24);
  assert.ok(deals.size >= 6);
});

test('a practice heat bounds placement and undo cycles without blocking lock', () => {
  const { api, rules } = load(fills[0]);
  api.reset(1);
  while (!api.state().benches[0].hand.some((card) => card?.rule === 'K3') || !api.state().rules.includes('K2')) {
    assert.ok(api.step(playerMove(api, rules.config)));
    assert.ok(api.state().round < 10);
  }
  const card = api.legalActions().find(({ type }) => type === 'K3').id;
  for (let count = 0; count < rules.config.practiceUndos; count++) {
    assert.ok(api.step(card));
    assert.ok(api.step('undo'));
  }
  assert.ok(api.step(card));
  assert.equal(api.legalActions().some(({ id }) => id === 'undo'), false);
  assert.ok(api.step('lock'));
});

test('the entry ladder requires a placement; neither idle seat qualifies at the highest tier', () => {
  const { api: { env } } = load(fills[0]);
  const beginner = env.reset({ ...task, difficulty: 0 });
  assert.ok(beginner.legal.length > 0);
  assert.ok(beginner.legal.every(({ id }) => id.startsWith('card-')));
  let view = env.step({ seat: beginner.seat, action: beginner.legal[0].id });
  assert.ok(view.legal.some(({ id }) => id === 'lock'));
  view = env.reset(task);
  for (let steps = 0; view.status === 'playing'; steps++) {
    const move = view.legal.find(({ idle }) => idle);
    assert.ok(move);
    view = env.step({ seat: view.seat, action: move.id });
    assert.ok(steps < 150);
  }
  assert.deepEqual(Object.values(view.outcomes).map(({ outcome }) => outcome), ['draw', 'draw']);
});

test('rule-conditioned play reads only the explicitly supplied public rule description', () => {
  const { files, rules } = load(fills[0]);
  const description = JSON.parse(files['game/data/rule-description.json']);
  const view = { observation: { groups: [[6]], hand: [{ rule: 'K4', socket: 0, cost: 1, inputs: [[0]], scope: 'selected-socket' }],
    work: 1, target: 0, bands: [.1], tried: 0 },
  legal: [{ id: 'card-0' }, { id: 'lock' }] };
  assert.equal(conditionPolicy(description)(view), 'card-0');
  description.slots.K4.parameters.scope = 'different-scope';
  const conditioned = conditionPolicy(description);
  assert.equal(conditioned(view), 'lock');
  assert.equal(chooseAction(rules.config, view), 'card-0');
});

test('the package builds each K claim, label and linked evidence from its declared operator', () => {
  const ids = new Set();
  for (const fill of fills) {
    const { files } = load(fill);
    const { source, slots, rules, boundaryVersion } = JSON.parse(files['design/knowledge.json']);
    ids.add(source.id);
    assert.deepEqual(JSON.parse(files['requirements.json']).ruleSources, [source]);
    assert.match(files[source.file], new RegExp('Version ' + boundaryVersion + '\\.'));
    for (const rule of rules) {
      assert.equal(rule.statement, slots[rule.id].claim);
      assert.equal(rule.sourceId, source.id);
      assert.ok(files[source.file].includes('## ' + rule.section + '\n\n' + rule.statement + '\n'));
    }
    for (const lang of ['en', 'zh-CN']) {
      const locale = JSON.parse(files[`game/i18n/${lang}.json`]);
      assert.equal(locale.unit, fill.slots.K1.unit);
      assert.equal(locale.K1, JSON.parse(files['design/knowledge.json']).copy[lang].K1);
    }
  }
  assert.equal(ids.size, fills.length);
});

test('the compiler rejects swapped operators, invalid reducers, mixed units and unversioned boundaries', () => {
  for (const original of fills) {
    const reject = (change, diagnostic) => {
      const fill = structuredClone(original);
      change(fill);
      assert.throws(() => compileFill(fill, authoredLevels), diagnostic);
    };
    reject(({ slots }) => { slots.K1.operator = slots.K2.operator; }, /K1 operator/);
    reject(({ slots }) => { slots.K1.parameters.reducer = 'reciprocal sum'; }, /K1 parameters/);
    reject(({ slots }) => { slots.K2.parameters.inputs[0] = 0; }, /K2 parameters/);
    reject(({ slots }) => { slots.K3.unit = 'm'; }, /K3 unit/);
    reject(({ slots }) => { slots.K4.parameters.output = 1; }, /K4 parameters/);
    reject(({ slots }) => { delete slots.K4; }, /K4 operator/);
    reject(({ slots }) => { slots.K4.parameters.socket = 0; }, /K4 parameters/);
    reject((fill) => { fill.boundaryVersion++; }, /K1–K4 model or boundary version/);
  }
});

test('the package compiler checks its public rulebook as well as the executable rules', (t) => {
  const packageDir = templatePackage('card-duel', t.after.bind(t));
  const run = () => spawnSync(process.execPath, [path.join(packageDir, 'build-rules.mjs'), '--check'], { encoding: 'utf8' });
  assert.equal(run().status, 0);
  const rulebook = path.join(packageDir, 'design/rulebook.md');
  writeFileSync(rulebook, readFileSync(rulebook, 'utf8').replace('Version 1', 'Version 2'));
  const stale = run();
  assert.equal(stale.status, 1);
  assert.match(stale.stderr, /design\/rulebook.md differs/);
  const rules = path.join(packageDir, 'game/data/rule-description.json');
  writeFileSync(rules, '{"version":1,"slots":{}}\n');
  assert.match(run().stderr, /game\/data\/rule-description.json differs/);
});

test('grouped K2 transfer scores through the stock facade and restores shipped calibration', () => {
  for (const fill of fills) {
    const { api, witness, files } = load(fill);
    assert.equal(api.structureWitness().fill, JSON.parse(files['design/knowledge.json']).source.id);
    const [route] = witness.routes;
    const probe = route.cases.find(({ id, phase }) => id === 'K2' && phase === 'l08');
    const { at, length, misread, control, flip } = probe;
    const correct = route.actions.slice(at, at + length);
    api.reset(route.seed);
    for (const action of route.actions.slice(0, at)) assert.ok(api.step(action));
    const fork = api.snapshot();
    const card = fork.benches[0].hand[Number(correct[0].at(-1))];
    assert.ok(fork.benches[0].groups[0].length > 1 && card.inputs[0].length > 1);
    const original = api.structureParameters();
    const branch = (moves, changed = false) => {
      api.restore(fork);
      api.setStructureParameter('K2', flip.key, changed ? flip.value : original.K2[flip.key]);
      assert.deepEqual(api.state(), fork);
      for (const id of moves) assert.ok(api.step(id));
      return api.state();
    };
    const settled = (moves, changed) => branch(moves, changed).record.at(-1);
    const match = settled(correct);
    assert.equal(match.errors[0], 0);
    for (const miss of [settled(misread), settled(correct, true)]) {
      assert.ok(miss.errors[0] > 0);
      assert.notEqual(miss.readings[0], match.readings[0]);
    }
    assert.deepEqual(branch(control), branch(control, true));
    api.reset(route.seed);
    assert.deepEqual(api.structureParameters(), original);
  }
});

test('both fills win with the scoped final plan and lose with a legal lock on its own', () => {
  for (const fill of fills) {
    const { api, rules, witness } = load(fill);
    const [{ seed, actions }] = witness.routes;
    api.reset(seed);
    const firstFinal = actions.findIndex((action) => {
      if (api.state().round === rules.config.rounds - 1) return true;
      assert.ok(api.step(action), action);
      return false;
    });
    assert.ok(firstFinal > 0);
    const initial = api.snapshot();
    for (const action of actions.slice(firstFinal)) assert.ok(api.step(action), action);
    assert.equal(api.status(), 'won');
    api.restore(initial);
    for (const action of ['lock', 'continue']) assert.ok(api.step(action), action);
    assert.equal(api.status(), 'lost');
  }
});

test('animation routes cover every non-idle action seen on both campaigns in each fill', () => {
  for (const fill of fills) {
    const { api, files } = load(fill);
    const seen = new Set(), covered = new Set();
    for (const scenario of JSON.parse(files['ga.json']).anim.cases) {
      api.reset(scenario.seed);
      const observe = () => {
        for (const move of api.legalActions()) if (!move.idle) seen.add(api.phase() + '/' + move.id);
      };
      for (const id of scenario.prefix) {
        observe();
        assert.ok(api.step(id), scenario.id + '/' + id);
      }
      observe();
      covered.add(api.phase() + '/' + scenario.action);
      assert.ok(api.step(scenario.action), scenario.id);
      if (api.status() === 'playing') observe();
      assert.equal(api.status(), scenario.terminal ?? 'playing', scenario.id);
      if (scenario.nextAction) {
        assert.ok(api.legalActions().some(({ id, idle }) => id === scenario.nextAction && !idle), scenario.id);
        assert.ok(api.step(scenario.nextAction), scenario.id);
      }
    }
    assert.deepEqual([...seen].filter(key => !covered.has(key)), []);
  }
});

for (const knowledge of fills) {
  test(knowledge.topic + ' reaches all ten witnesses in order and meets the documented pace', () => {
    const { api, files, rules } = load(knowledge);
    const levels = JSON.parse(files['design/levels.json']);
    assert.deepEqual(levels.structure, { id: structure.template, version: structure.version,
      sha256: createHash('sha256').update(structureRaw).digest('hex') });
    const samples = [];
    for (let seed = 400001; seed <= 400024; seed++) {
      api.reset(seed);
      const run = replay(api, rules.config);
      assert.deepEqual(run.phases, structure.levels.map(({ id }) => id));
      assert.equal(api.status(), 'won', 'informed player seed ' + seed + ' ' + JSON.stringify({ marks: api.state().winningMarks, last: api.state().record.at(-1), seals: api.state().benches[0].seals, scores: api.state().benches.map(({score}) => score) }));
      samples.push(run.times);
      const plays = (phase, rule) => run.witnessed.filter((event) => event.phase === phase && event.played?.rule === rule);
      assert.ok(plays('l01', 'K1').some(({ after }) => after.benches[0].reading === after.target));
      assert.ok(plays('l02', 'K2').some(({ before, after }) => after.benches[0].reading < before.benches[0].reading));
      assert.ok(run.witnessed.some(({ phase, move, before, after }) =>
        phase === 'l03' && move === 'undo' && after.benches[0].work > before.benches[0].work));
      assert.ok(plays('l03', 'K3').some(({ played }) => new Set(played.inputs).size === 1));
      assert.ok(plays('l04', 'K4').length > 0);
      assert.ok(plays('l04', 'K4').every(({ before, after, played }) => {
        const other = 1 - played.socket;
        return before.benches[0].groups[other] === after.benches[0].groups[other] &&
          after.benches[0].groups[played.socket] === knowledge.slots.K4.parameters.output;
      }));
      const changed = run.witnessed.find(({ after }) => after.events.includes('target-changed'));
      assert.equal(changed.after.heat, 2);
      assert.notEqual(changed.before.target, changed.after.target);
      assert.equal(changed.after.benches[0].placed.length, 0);
      const turnReveal = run.witnessed.find(({ after }) => after.reveal === 'turn');
      assert.equal(turnReveal.after.benches[0].placed.length, 2);
      assert.deepEqual(new Set(turnReveal.after.benches[0].placed.map(({ card }) => card.rule)), new Set(['K1','K2']));
      assert.ok(run.witnessed.some(({ phase, after }) => phase === 'l06' && after.reveal === 'practice' &&
        after.benches[0].placed.length === 2 && after.record.at(-1).points.every((point) => point === 0)));
      const transfers = plays('l07', 'K1');
      assert.deepEqual(new Set(transfers.map(({ before }) => before.benches[0].hand.length)), new Set([3, 4]));
      assert.ok(plays('l08', 'K2').some(({ played }) => Array.isArray(played.inputs[0])));
      assert.ok(run.witnessed.some(({ phase, move }) => phase === 'l08' && move === 'undo'));
      assert.ok(plays('l09', 'K3').some(({ before, played }) => new Set(played.inputs).size === 1 &&
        before.benches[0].hand.some((card) => card?.rule === 'K3' && new Set(card.inputs).size > 1)));
      const final = run.witnessed.find(({ after }) => after.reveal === 'final');
      assert.equal(final.phase, 'l10');
      assert.ok(final.after.record.at(-1).errors[0] < final.after.record.at(-1).errors[1]);
      assert.ok(plays('l10', 'K4').some(({ before }) => before.benches[0].hand.filter((card) => card?.rule === 'K4').length === 2));
    }
    const totals = samples.map((times) => times.reduce((sum, n) => sum + n, 0));
    const secondsMedian = median(totals);
    console.log(knowledge.topic, JSON.stringify({ seeds: samples.length, wins: samples.length, secondsMedian,
      secondsRange: [Math.min(...totals), Math.max(...totals)], byLevel: levels.beats.map(({ id, tension }, i) => ({
        id, tension, median: median(samples.map((times) => times[i])),
        range: [Math.min(...samples.map((times) => times[i])), Math.max(...samples.map((times) => times[i]))],
      })) }));
    assert.ok(secondsMedian >= 15 * 60 && secondsMedian <= 20 * 60);
  });
}

test('target change, reversible combination and final scope have different legal outcomes', () => {
  const { api, rules } = load(fills[0]);
  api.reset(400013);
  const { witnessed } = replay(api, rules.config);
  function settle(snapshot, moves) {
    api.restore(snapshot);
    for (const move of moves) assert.ok(api.step(move));
    assert.ok(api.step('lock'));
    return api.state().record.at(-1);
  }
  const turn = witnessed.find(({ after }) => after.events.includes('target-changed')).after;
  const turnReveal = witnessed.find(({ after }) => after.reveal === 'turn').after;
  const combination = Array.from(turnReveal.benches[0].placed, ({ slot }) => 'card-' + slot);
  assert.equal(settle(turn, combination).points[0], 3);
  assert.ok(settle(turn, [...combination].reverse()).points[0] < 3);
  assert.ok(settle(turn, []).points[0] < 3);
  for (const move of combination) assert.ok(settle(turn, [move]).points[0] < 3);

  const rest = witnessed.find(({ phase }) => phase === 'l06').before;
  const groups = Array.from(rest.benches[0].hand.entries())
    .filter(([, card]) => card.rule === 'K3' || card.rule === 'K4').map(([slot]) => 'card-' + slot);
  assert.equal(settle(rest, groups).errors[0], 0);
  assert.equal(settle(rest, [...groups].reverse()).errors[0], 0);
  for (const move of groups) assert.ok(settle(rest, [move]).errors[0] > 0);

  const final = witnessed.find(({ before }) => before.round === rules.config.rounds - 1).before;
  const winning = witnessed.find(({ after }) => after.reveal === 'final').after.benches[0].placed;
  const wrongScope = final.benches[0].hand.findIndex((card) =>
    card.rule === 'K4' && card.socket !== winning.find((entry) => entry.card.rule === 'K4').card.socket);
  assert.notEqual(wrongScope, -1);
  const prep = winning.find(({ card }) => card.rule === 'K1').slot;
  const wrong = settle(final, ['card-' + prep, 'card-' + wrongScope]);
  assert.ok(wrong.errors[0] > wrong.errors[1]);
  assert.equal(wrong.seal, false);
});

test('full precision and early locks on nonqualifying two-card heats can both win', (t) => {
  for (const fill of fills) {
    const { api, rules, witness } = load(fill);
    const seed = witness.routes[0].seed;
    api.reset(seed);
    const precise = replay(api, rules.config);
    const exact = api.env.verify('player');
    api.reset(seed);
    let earlyLocks = 0;
    let actions = 0;
    while (api.status() === 'playing') {
      const state = api.state();
      const beat = rules.config.beats[state.level];
      const alternate = beat.id === 'l05' && !state.reveal && state.work > 1 && state.benches[0].placed.length === 1;
      assert.ok(api.step(alternate ? 'lock' : playerMove(api, rules.config)));
      earlyLocks += Number(alternate);
      assert.ok(++actions < 250);
    }
    const shorter = api.env.verify('player');
    assert.equal(exact.success, true);
    assert.equal(shorter.success, true);
    assert.ok(earlyLocks > 0 && actions < precise.steps.length && shorter.score < exact.score);
    t.diagnostic(JSON.stringify({ topic: fill.topic, seed, earlyLocks,
      precision: [precise.steps.length, exact.score], earlyLock: [actions, shorter.score] }));
  }
});

for (const theme of ['default', 'heatline', 'spring-fair']) {
  test(theme + ' keeps seat isolation and deterministic replay after a snapshot', () => {
    const { api, rules, files } = load(fills[0], theme);
    assert.equal(JSON.parse(files['ga.json']).title, 'XXX');
    api.env.reset(task);
    assert.deepEqual(api.env.active(), ['player']);
    assert.deepEqual(api.env.legal('rival'), []);
    assert.equal(api.env.leakCheck().pass, true);
    assert.throws(() => api.env.step({ seat: 'rival', action: 'lock' }));
    assert.throws(() => api.env.step({ seat: 'player', action: 'card-3' }));
    const deal = api.env.step({ seat: 'player', action: 'card-0' });
    assert.equal(deal.rewards.player, .25);
    assert.equal(deal.rewards.rival, 0);
    assert.equal(api.env.leakCheck().pass, true);
    assert.ok(api.step('lock'));
    const saved = api.snapshot();
    const a = replay(api, rules.config);
    const final = api.state();
    api.restore(saved);
    const b = replay(api, rules.config);
    assert.deepEqual(a.steps, b.steps);
    assert.deepEqual(api.state(), final);
    assert.equal(api.state().record.length, 4);
  });
}
