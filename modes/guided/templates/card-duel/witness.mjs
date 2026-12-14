import { runInNewContext } from 'node:vm';
import { createDuel } from './game/duel.mjs';
import { chooseAction } from './game/policy.mjs';

const flips = {
  K1: { key: 'reducer', value: 'reciprocal sum' },
  K2: { key: 'reducer', value: 'sum' },
  K3: { key: 'reducer', value: 'keep common value' },
};
const cardId = (slot) => 'card-' + slot;
const target = ['target'];
const work = ['benches', '0', 'work'];
const scoringHands = {
  l01: { K1: 'add' },
  l02: { K1: 'upper', K2: 'lower' },
  l03: { K2: 'lower', K3: 'repeat' },
  l04: { K3: 'repeat', K4: 'scope' },
  l05: { K4: 'scope', K1: 'down-up', K2: 'down-up' },
  l06: { K3: 'groups', K4: 'groups' },
  l07: { K1: 'hand' },
  l08: { K2: 'pair' },
  l09: { K3: 'mixed' },
  l10: { K4: 'final' },
};
const get = (state, path) => path.reduce((node, key) => node?.[key], state);

function playCampaign(api, config, seed, reverseGroups) {
  api.reset(seed);
  const actions = [], trace = [];
  function step(id) {
    const state = api.snapshot();
    if (!api.step(id)) throw new Error('Unavailable campaign move ' + id);
    trace.push(state);
    actions.push(id);
  }

  for (const beat of config.beats) {
    for (const [heat, pattern] of beat.heats.entries()) {
      if (pattern === 'groups') {
        const first = cardId(api.state().benches[0].hand.findIndex(({ rule }) => rule === (reverseGroups ? 'K4' : 'K3')));
        if (!heat) {
          step(first);
          step('undo');
        }
        step(first);
      }
      const round = api.state().round;
      while (api.status() === 'playing' && api.state().round === round) {
        step(chooseAction(config, { observation: api.env.observe('player'), legal: api.env.legal('player') }));
      }
    }
  }
  if (api.status() !== 'won') throw new Error('Campaign did not win seed ' + seed);
  trace.push(api.snapshot());
  return { seed, actions, trace };
}

function slotCase(api, run, beat, level, rule, earlier, fork, config) {
  const { actions, trace } = run;
  const pattern = scoringHands[beat.id][rule.id];
  for (const [at, state] of trace.entries()) {
    if (state.level !== level || state.reveal || state.benches[0].placed.length ||
        beat.heats[state.heat] !== pattern || fork !== undefined && at !== fork) continue;
    if (beat.id === 'l07' && state.benches[0].hand.length !== 4) continue;
    if (beat.id === 'l10' && state.heat !== beat.heats.length - 1) continue;
    const lockAt = actions.indexOf('lock', at);
    const correct = actions.slice(at, lockAt + 1);
    // Skip a preview loop and keep the choices that directly produce the locked reading.
    if (correct.length < 2 || correct.slice(0, -1).some((id) => !id.startsWith('card-'))) continue;
    const record = ['record', String(state.round)];
    const accept = { path: [...record, 'errors', '0'], equals: 0 };
    const effectPath = [...record, 'readings', '0'];
    const scored = trace[lockAt + 1];
    if (get(scored, accept.path) !== accept.equals) continue;
    const prior = earlier.filter(({ id }) => id === rule.id).reverse();
    const comparison = rule.stage === 'practise' || rule.stage === 'transfer';
    if (comparison && !prior.some(({ at }) => trace[at].target !== state.target)) continue;
    api.restore(state);
    const choices = api.legalActions();
    const correctAction = choices.find(({ id }) => id === correct[0]);
    if (!correctAction || !api.actionTags(correctAction).includes(rule.id + ':follow')) continue;
    if (beat.id === 'l10' && correctAction.type !== 'K4') continue;
    for (const wrong of choices) {
      if (!wrong.id.startsWith('card-') || !api.actionTags(wrong).includes(rule.id + ':violate')) continue;
      if (beat.id === 'l10' && wrong.type !== 'K4') continue;
      const previous = prior.find(({ at }) => trace[at].target !== state.target &&
        (rule.stage !== 'transfer' || actions[at] === wrong.id));
      if (comparison && !previous) continue;
      return {
        phase: beat.id, id: rule.id, at, length: correct.length, misread: [wrong.id, 'lock'],
        control: ['lock'], accept, effectPath, conditionPath: target,
        ...(comparison && { from: previous.phase }),
        flip: rule.id === 'K3' && pattern === 'mixed' && config.slots.K3.parameters.reducer === 'divide by independent count'
          ? { key: 'reducer', value: 'divide by count' }
          : flips[rule.id] ?? { key: 'output', value: state.target + 4 },
      };
    }
  }
  throw new Error('No paired card choice for ' + beat.id + '/' + rule.id + ' on seed ' + run.seed);
}

function elementCondition(beat, state, first) {
  if (beat.id === 'l02') return ['benches', '0', 'groups', '1'];
  if (beat.id === 'l03') return ['benches', '0', 'hand', first.at(-1), 'inputs', '1'];
  if (beat.id === 'l04') return ['benches', '0', 'hand', first.at(-1), 'scope'];
  if (beat.id === 'l05') return ['events', String(state.events.indexOf('target-changed'))];
  if (beat.id === 'l08') return ['benches', '0', 'groups', '0', '0'];
  if (beat.id === 'l09') {
    const mixed = state.benches[0].hand.findIndex((card) => card.rule === 'K3' && new Set(card.inputs).size > 1);
    return ['benches', '0', 'hand', String(mixed), 'inputs', '0'];
  }
  if (beat.id === 'l07' || beat.id === 'l10') return ['pressure'];
  return target;
}

function fullWitness(api, config, seed, reverseGroups) {
  const { actions, trace } = playCampaign(api, config, seed, reverseGroups);
  const cases = [], elements = {};
  for (const [level, beat] of config.beats.entries()) {
    let jointFork;
    const probes = [];
    for (const rule of beat.ruleStages) {
      const probe = slotCase(api, { seed, actions, trace }, beat, level, rule, cases,
        rule.stage === 'combine' ? jointFork : undefined, config);
      if (rule.stage === 'combine') jointFork = probe.at;
      cases.push(probe);
      probes.push(probe);
    }
    const { id, slots } = beat.newElement;
    const probe = probes.find(({ id }) => slots.includes(id));
    const conditionPath = elementCondition(beat, trace[probe.at], actions[probe.at]);
    const present = get(trace[probe.at], conditionPath);
    if (present === undefined || trace.slice(0, probe.at).some((state) => state.level !== level && get(state, conditionPath) === present)) {
      throw new Error('New element ' + beat.id + ' is already present on seed ' + seed);
    }
    const restAt = actions.findIndex((id, at) => id === 'undo' && trace[at].level === level);
    elements[beat.id] = { id, slot: probe.id, conditionPath, present, effectPath: probe.effectPath,
      ...(beat.rest.active && { restAt, restPath: work }) };
  }
  return { seed, actions, cases, elements };
}

export function campaignWitness(manifest, knowledge, levels, kernelSource, rulesSource) {
  const window = runInNewContext(kernelSource + '\n' + rulesSource + '\n;window', { window: {} });
  const { GAME_RULES: rules, GAKernel: kernel } = window;
  const { api } = createDuel(manifest, { id: manifest.id, version: manifest.version, digest: 'authoring' }, kernel, rules);
  const routes = [];
  for (const [index, first] of [1000, 400013].entries()) {
    let lastError;
    for (let seed = first; seed < first + 64; seed++) {
      try {
        routes.push(fullWitness(api, rules.config, seed, index === 1));
        break;
      } catch (error) {
        lastError = error;
      }
    }
    if (routes.length !== index + 1) throw lastError;
  }
  return { version: 1, structure: levels.structure, fill: knowledge.source.id, routes };
}

// Replay both endings so every playable slot, including optional undo, has
// a real prefix for its phase. The audio probe clicks these same routes.
export function presentationRoutes(manifest, kernelSource, rulesSource) {
  const { GAME_RULES: rules, GAKernel } = runInNewContext(kernelSource + '\n' + rulesSource + '\n;window', { window: {} });
  const { api } = createDuel(manifest, { id: manifest.id, version: manifest.version, digest: 'presentation' }, GAKernel, rules);
  const covered = new Set();
  for (const { seed, prefix, action, terminal } of manifest.anim.cases.filter(row => row.terminal)) {
    api.reset(seed);
    const moves = [...prefix, action];
    for (const [i, id] of moves.entries()) {
      const phase = api.phase();
      for (const move of api.legalActions()) {
        const key = phase + '-' + move.id;
        if (move.idle || covered.has(key)) continue;
        covered.add(key);
        if (i === 0 && manifest.anim.cases.some(row => !row.prefix.length && row.action === move.id)) continue;
        manifest.anim.cases.push({ id: key, seed, prefix: moves.slice(0, i), synchronousPrefix: true, action: move.id });
      }
      if (!api.step(id)) throw new Error('Unavailable presentation move ' + id);
    }
    if (api.status() !== terminal) throw new Error('Incorrect presentation ending ' + terminal);
  }
}
