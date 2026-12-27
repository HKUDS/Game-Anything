import { browserProfile } from './browser-recipes.mjs';
import { playbooks, diagnostics } from './playbooks.mjs';
import { createHash } from 'node:crypto';
import { gameFiles } from './game-files.mjs';

// Match public observation and action contracts, so a renamed fork keeps its tools.
const rule = (action, ...conditions) => ({ sequence: [...conditions.map((test) => ({ test })), { action }] });
const profiles = [
  ...playbooks,
  {
    actions: ['test', 'slot-2', 'slot-3', 'slot-4'],
    fields: ['site', 'slots', 'daylightLeft'],
    fault: 'premature truck test 提前试车 坍塌',
    method:
      'Complete the opening triangle before committing the first truck. Only touch empty unlocked slots. Compare practice losses against an immediate test.',
    accept:
      'Observe the site index advance after the truck test. Review the terminal truck count separately from the first crossing.',
    branches: [
      ...[2, 3, 4].map((k) => rule('slot-' + k, ['site', 'eq', 0], ['slots.' + k + '.mat', 'eq', 'none'])),
      rule('test', ['site', 'eq', 0]),
    ],
    fallback: ['test'],
    cue: 'crossing',
    condition: ['site', 'gt', 0],
    message: 'First crossing complete. Review the next span before buying material.',
  },
  {
    actions: ['steeper', 'shallower', 'wait', 'faster', 'slower'],
    fields: ['arrival', 'bank', 'target', 'recovering', 'netto', 'vario', 'distance'],
    fault: 'missed finish late landing 滑翔 超时',
    method:
      'Separate time spent circling from the final glide. Leave the turn once arrival margin is positive and compare the distance at sunset.',
    accept:
      'Check remaining distance, stalls and actual finish. Reaching the last kilometre alone is insufficient.',
    branches: [
      rule('wait', ['recovering', 'eq', true]),
      rule('shallower', ['bank', 'gt', 0], ['arrival', 'gt', 0]),
      rule('faster', ['bank', 'eq', 0], ['target', 'lt', 140], ['arrival', 'gt', 120]),
    ],
    fallback: [
      rule('shallower', ['bank', 'gt', 0], ['vario', 'lt', 0.4]),
      rule('steeper', ['bank', 'eq', 0], ['netto', 'gt', 1.1], ['arrival', 'lt', 0]),
      rule('faster', ['bank', 'eq', 0], ['target', 'lt', 120]),
      'wait',
    ],
    cue: 'approach',
    condition: ['distance', 'lt', 1000],
    message: 'Home field ahead. Check height and remaining daylight.',
  },
  {
    actions: ['slot-binary', 'slot-left', 'slot-right', 'sort-insert', 'redraw', 'skip'],
    fields: ['stage', 'truck', 'battery', 'offers', 'keys', 'lateKey'],
    fault: 'late crate drains charge 卡牌 电量',
    method:
      'Walk from the nearest end for late crates outside the shelf range. Use the advisor for interior positions or fall back to binary search. Compare the remaining charge and exact score with the same draw order and the existing search policy.',
    accept: 'Reach a second truck, check delivered count and retain the fractional battery bonus.',
    branches: [
      rule('slot-left', ['stage', 'eq', 'late'], ['lateKey', 'lt', { field: 'keys.0' }]),
      rule('slot-right', ['stage', 'eq', 'late'], ['lateKey', 'gt', { field: 'keys.-1' }]),
      rule('slot-right', ['stage', 'eq', 'late'], ['lateKey', 'eq', { field: 'keys.-1' }]),
    ],
    fallback: [
      'slot-binary',
      'sort-insert',
      'sort-merge',
      'sort-quick',
      'sort-heap',
      'sort-runs',
      'sort-select',
      'sort-bubble',
      'sort-rquick',
      'sort-count',
      'pick-0',
      'skip',
      'redraw',
    ],
    cue: 'delivery',
    condition: ['truck', 'gt', 0],
    message: 'First delivery complete. Check battery before drafting.',
  },
  {
    actions: ['main-0', 'cycle-down', 'run'],
    fields: ['period', 'changes', 'junctions', 'avgDelay'],
    fault: 'traffic spillback queue 交通 拥堵',
    method:
      'Test a small main-street split change in the opening period. Run the same rush under the same demand seed and compare delay and rounds completed.',
    accept: 'Check that a period completes. Inspect average delay and any early gridlock at settlement.',
    branches: [
      rule('main-0', ['period', 'eq', 0], ['junctions.0.share', 'lt', 55], ['changes', 'gt', 0]),
      rule('run', ['changes', 'eq', 0]),
    ],
    fallback: ['run'],
    cue: 'rush',
    condition: ['period', 'gt', 0],
    message: 'First period complete. Inspect cross-street queues before another adjustment.',
  },
];
function inspect(dir) {
  const { raw, manifest: m, regular } = gameFiles(dir),
    env = m.env;
  const actions = Object.keys(env?.actionSpace ?? {});
  if (
    env?.version !== 1 ||
    !env.tasks?.splits?.heldout ||
    (env.seats && env.seats.ids?.length !== 1) ||
    !actions.length ||
    !actions.every(
      (id) =>
        /^[A-Za-z0-9][A-Za-z0-9_.-]{0,72}$/.test(id) && Object.keys(env.actionSpace[id] ?? {}).length === 0,
    )
  )
    return null;
  const profile = profiles.find(
    (p) =>
      p.actions.every((k) => Object.hasOwn(env?.actionSpace ?? {}, k)) &&
      p.fields.every((k) => Object.hasOwn(env?.observationSpace?.properties ?? {}, k)),
  ) ?? {
    fault: 'first run, action coverage, replay drift 首次接入 回放不一致',
    method:
      'Smoke test in manifest order. Move a legal action earlier in the selector, then compare the first changed decision under the same seed.',
    message:
      'A legal sequence can loop. Inspect repeated actions and add observation tests before increasing maxSteps.',
    accept:
      'Replay each state hash, check the terminal verdict or cutoff, and inspect the start and win counts. This generic probe does not optimize score.',
    branches: [],
    fallback: actions,
  };
  const sourceHashes = Object.fromEntries(
    ['ga.json', 'game/ga-kernel.js', 'game/rules.js'].map((p) => [
      p,
      createHash('sha256')
        .update(p === 'ga.json' ? raw : regular(p))
        .digest('hex'),
    ]),
  );
  const policy = profile.fallback[0]?.policy;
  const card = {
    id: m.id + '-session',
    type: typeof m.genre === 'string' ? m.genre : (m.genre?.en ?? m.id),
    stage: 'playtest',
    constraint: 'single seat, public observations, discrete actions',
    fault: profile.fault,
    method: profile.method,
    lesson: policy ? diagnostics[policy.name] : profile.message,
    ...(policy && {
      policy: policy.name,
      parameters: Object.keys(policy.settings),
      compare: 'Use strategy probe with the same task. Compare verified recordings with ga npc compare.',
    }),
    difficulties: [...env.tasks.difficulties],
    scenarios: [...(env.tasks.scenarios ?? [])],
    accept: profile.accept,
    command: 'ga npc play --dir PROJECT --trusted-package --input recipe.json --out session.json',
    advisor: ['agents/informed.mjs', 'agents/warden.mjs'].includes(m.baselines?.informed)
      ? 'Review ' + m.baselines.informed + ' before adding --informed to use the project advisor.'
      : undefined,
    sources: Object.keys(sourceHashes),
    sourceHashes,
  };
  return { m, profile, card };
}
export function projectCards(dir) {
  const result = inspect(dir);
  return result ? [result.card] : [browserProfile(dir)].filter(Boolean);
}
export function gameRecipe(dir, { id, seed, difficulty, scenario, strategy = 'game', split = 'heldout' }) {
  const data = inspect(dir);
  if (!data) {
    const browser = browserProfile(dir, { id, seed });
    if (
      browser &&
      (difficulty !== undefined || scenario !== undefined || split !== 'heldout' || strategy !== 'game')
    )
      throw Error('Browser recipes use seed and editable settings only');
    if (browser) return browser;
  }
  if (!data || data.card.id !== id) throw Error('No matching game profile. Run knowledge find --dir PROJECT');
  const { m, profile: p } = data;
  const tasks = m.env.tasks;
  const range = Object.hasOwn(tasks.splits, split) && tasks.splits[split];
  seed ??= range.from;
  difficulty ??= tasks.defaultDifficulty;
  if (
    (scenario !== undefined && !tasks.scenarios?.includes(scenario)) ||
    !range ||
    !Number.isInteger(seed) ||
    seed < range.from ||
    seed > range.to ||
    !tasks.difficulties.includes(difficulty)
  )
    throw Error('Invalid task split, seed, difficulty or scenario');
  if (!['probe', 'game'].includes(strategy)) throw Error('Expected strategy game or probe');
  const probe = strategy === 'probe';
  const fallback = structuredClone(p.fallback);
  const policy = fallback[0]?.policy;
  if (policy && difficulty === tasks.difficulties.at(-1)) {
    const hardest = { bank: { feedback: 0.5, damping: 0 }, warden: { buffer: 0.16 }, grid: { reserve: 3 } };
    Object.assign(policy.settings, hardest[policy.name]);
  }
  return structuredClone({
    schema: 'ga.controller/1',
    project: m.id,
    task: { seed, split, difficulty, ...(scenario !== undefined && { scenario }) },
    maxSteps: m.playtest?.maxSteps ?? 2000,
    tree: {
      selector: [
        ...(probe ? [] : p.branches),
        { advisor: true },
        ...(probe ? Object.keys(m.env.actionSpace) : fallback).map((f) =>
          typeof f === 'string' ? { action: f } : f,
        ),
        { idle: true },
      ],
    },
    beats: !probe && p.cue ? [{ id: p.cue, test: p.condition, message: p.message }] : [],
    steps: !probe && p.cue ? ['start', p.cue, 'won'] : ['start', 'won'],
  });
}
