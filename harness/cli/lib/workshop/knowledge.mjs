import { projectCards, gameRecipe } from './game-recipes.mjs';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

// Keep diagnosis separate from acceptance. The latter still needs an in-project witness.
const lessons = {
  'room-management-balance':
    'A legal sequence can still time out. Replay the same queue and insert a wrong station before the first ticket. The final service does not leave another opportunity for rework.',
  'tower-defense-balance':
    'A budget based on sticker price misses site surcharges. Place first and account for grants only after the wave, before testing the upgrade.',
  'grid-tactics-prototype':
    'A route to the current screen position may be illegal during exposure. Reserve both screen tiles and recheck the sightlines after both moves.',
  'branching-story-production':
    'A save containing only the current scene can fire a reward again. Persist the decision flags and the set of fired beat IDs together.',
  'platformer-playtest':
    'A late input just off the edge can use coyote time while a jump just before landing needs buffering. Separate those frame histories before tuning either window.',
  'production-chain-playtest':
    'A pair of individually feasible deliveries can compete for the same gate. Reproduce the mixed-grade order with identical pickup capacity.',
  'racing-playtest':
    'A lap aggregate can hide losses concentrated on one surface. Compare the sector split at the same entry speed, then replay a change to braking.',
  'tower-defense-release':
    'A cached consumer can survive a rule edit. Include transitive inputs in build fingerprints and keep the old release until the new inputs validate.',
  'godot-traversal':
    'A wider visual mesh alone leaves the character on a narrow collider. Verify an actual crossing and compare the hand-placed light after reload.',
};

const audit = 'ga project invoke --tool economy --operation audit --input recipe.json --out audit';
const simulate = 'ga npc run --input recipe.json --out trace.json';
const report = 'ga liveops report --dir private --input recipe.json';
function card(type, stage, constraint, fault, skill, method, accept, command, source = 'rules/domain.js') {
  return {
    id: type + '-' + stage,
    type,
    stage,
    constraint,
    fault,
    method,
    accept,
    command,
    sources: [
      'integrations/skills/ga-' + skill + '/SKILL.md',
      'modes/guided/templates/' + type + '/' + source,
      'modes/guided/templates/' + type + '/rules/default.json',
    ],
  };
}
export const recipes = [
  {
    id: 'godot-traversal',
    type: 'godot-3d',
    stage: 'production',
    constraint: 'fixed anchors',
    fault: 'narrow collision 桥面 碰撞',
    method:
      'Resize the Harbor deck and collider together. Keep anchors and the hand-placed lamp fixed. Review the plan before applying it.',
    accept: 'Verify the saved scene, run cross-pier headlessly and check lamp-7 before and after revert.',
    command: 'ga world plan PORT --input recipe.json --out plan.json',
    sources: [
      'integrations/skills/ga-project/SKILL.md',
      'harness/cli/lib/project/README.md',
      'harness/cli/lib/project/bridge.json',
    ],
  },
  card(
    'room-management',
    'balance',
    'fixed queue',
    'rush timeout 排队 超时',
    'economy-balance',
    'Time each correct station on the opening tickets. Compare one rework against perfect play before shortening the shift.',
    'Check the first negative time cell and replay the affected ticket. Keep one recoverable mistake.',
    audit,
  ),
  card(
    'tower-defense',
    'balance',
    'integer funds',
    'unaffordable upgrade 塔防 升级',
    'economy-balance',
    'Budget placement including the site surcharge, then the first grant and upgrade. Hold wave composition fixed.',
    'Inspect before and after cash at the upgrade. Reject a fix that makes the first placement impossible.',
    audit,
  ),
  card(
    'grid-tactics',
    'prototype',
    'four neighbors',
    'blocked route 堵路 战术',
    'npc-behavior',
    'Reserve the moving screen and target tiles. Route two units to distinct adjacent firing positions. This tests movement only.',
    'Check occupancy and the rendezvous cue. Separately check shot angles with the game rules.',
    simulate,
    'design/survey-rules.md',
  ),
  card(
    'branching-story',
    'production',
    'one shot',
    'repeated ending 剧情 重复',
    'narrative',
    'Gate the feature ending on credit and permission for an edited restricted work. Save after credit and restore before permission.',
    'No release on credit alone. Exactly one release on permission, including after reload.',
    simulate,
  ),
  card(
    'platformer',
    'playtest',
    'fixed seed',
    'missed jump 跳跃',
    'physics-tuning',
    'Record run, jump, landing and dock as separate signals. Hold seed and tier constant and segment by input device before changing coyote time.',
    'Inspect the first lost step per device. Compare matched seeds and review takeoff frames.',
    report,
  ),
  card(
    'production-chain',
    'playtest',
    'shared gate',
    'late pickup 生产线',
    'simulation',
    'Log accepted actions at the shared gate. Separate single grade and mixed orders to expose changeover cost.',
    'Compare process to ship conversion for both cohorts before expanding storage.',
    report,
  ),
  card(
    'racing',
    'playtest',
    'sector clock',
    'lap abandonment 竞速',
    'playtest-research',
    'Segment laps by tier and condition. Compare sector exits before shortening the time limit.',
    'Find the first sector with lost drivers. Replay the same surface and starting speed.',
    report,
    'rules/model.mjs',
  ),
  card(
    'tower-defense',
    'release',
    'offline',
    'broken asset 依赖',
    'build',
    'Declare the rule file as a dependency of its consumer. Stage a fresh build before exchanging changes.',
    'Edit the rule and inspect rebuilt outputs. Malformed JSON must leave the previous release usable.',
    'ga collab build --dir PROJECT --input recipe.json',
    'template.json',
  ),
];
const funnels = {
  platformer: ['run', 'jump', 'land', 'dock'],
  'production-chain': ['feed', 'process', 'ship'],
  racing: ['start', 'sector', 'lap', 'finish'],
};
export function find(query = {}, dir) {
  for (const k of Object.keys(query))
    if (!['type', 'stage', 'constraint', 'fault', 'text'].includes(k) || typeof query[k] !== 'string')
      throw Error('Invalid filter ' + k);
  return (dir ? projectCards(dir) : recipes.map((r) => ({ ...r, lesson: lessons[r.id] })))
    .filter((r) =>
      Object.entries(query).every(([k, v]) => {
        const target = (k === 'text' ? JSON.stringify(r) : r[k]).toLowerCase();
        return v
          .toLowerCase()
          .trim()
          .split(/\s+/)
          .every((term) => target.includes(term));
      }),
    )
    .map((r) => ({
      ...r,
      sourceHashes:
        r.sourceHashes ??
        Object.fromEntries(
          r.sources.map((file) => [
            file,
            createHash('sha256')
              .update(readFileSync(new URL('../../../../' + file, import.meta.url)))
              .digest('hex'),
          ]),
        ),
    }));
}
export function recipe({ id, rules, tier, segment = 'all' }) {
  const item = recipes.find((r) => r.id === id);
  if (!item) throw Error('Unknown recipe');
  const { type, stage } = item;
  if (type === 'godot-3d')
    return JSON.parse(readFileSync(new URL('../project/bridge.json', import.meta.url)));
  if (stage === 'playtest')
    return { zone: 'UTC', steps: funnels[type], days: [1, 7], segment, origin: 'simulation' };
  if (stage === 'release')
    return {
      assets: [{ path: 'rules/default.json' }, { path: 'rules/domain.js', deps: ['rules/default.json'] }],
    };
  const r =
    rules ??
    JSON.parse(
      readFileSync(
        new URL('../../../../modes/guided/templates/' + type + '/rules/default.json', import.meta.url),
      ),
    );
  tier ??= r.browserTier;
  if (stage === 'balance') {
    const ledger = [];
    function add(key, amount, income = false) {
      if (!Number.isSafeInteger(amount) || amount < 0) throw Error('Check rules and tier');
      ledger.push({
        route: 'opening',
        key,
        time: ledger.length,
        unit: type === 'tower-defense' ? 'coin' : 'time',
        amount,
        source: income ? 'bank' : 'player',
        sink: income ? 'player' : key,
      });
    }
    if (type === 'tower-defense') {
      add('funds', r.funds[tier], true);
      add('place', r.tools[0].price + r.surcharges[0]);
      add('grant', r.grants[0], true);
      add('upgrade', r.tools[0].upgrade);
    } else {
      add('clock', r.limits[tier], true);
      add('rework', r.rework);
      r.recipes
        .slice(0, 3)
        .flat()
        .forEach((v, i) => add('station' + i, r.stationCost[v]));
    }
    return {
      ledger,
      combat: [],
      edits: [
        {
          row: type === 'tower-defense' ? ledger.length : 2,
          amount: type === 'tower-defense' ? Math.max(0, ledger.at(-1).amount - 1) : 0,
        },
      ],
    };
  }
  if (type === 'branching-story')
    return {
      world: {
        grid: ['.'],
        actors: [],
        story: [
          {
            id: 'release',
            when: { credit: true, permission: true },
            set: { released: true },
            cue: 'feature',
          },
        ],
      },
      frames: [{ facts: { credit: true } }, { facts: { permission: true } }, {}],
    };
  const grid = r.opening.map((row) => row.replace(/[:?!*]/g, '#').replace(/[AB^]/g, '.'));
  const locate = (c) => {
    const y = r.opening.findIndex((row) => row.includes(c));
    return [r.opening[y].indexOf(c), y];
  };
  const [x, y] = locate('*');
  const goals = [
    [x - 1, y],
    [x, y + 1],
    [x, y - 1],
    [x + 1, y],
  ].filter(([a, b]) => grid[b]?.[a] === '.');
  if (goals.length < 2) throw Error('Need two free firing positions');
  const actors = ['A', 'B'].map((id, i) => ({
    id,
    at: locate(id),
    goal: goals[i],
    group: 'survey',
    tree: 'advance',
  }));
  return {
    world: {
      grid,
      actors,
      trees: { advance: { selector: [{ move: 'goal' }, { wait: true }] } },
      story: [{ id: 'ready', group: 'survey', cue: 'check rays' }],
    },
    frames: Array.from({ length: 14 }, () => ({})),
  };
}
export function execute(action, input, dir) {
  return action === 'find' ? find(input, dir) : dir ? gameRecipe(dir, input) : recipe(input);
}
