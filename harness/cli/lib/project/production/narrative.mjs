import { plugin, obj, list, id, int, str, check, unique, json, template } from './common.mjs';

const lines = list(obj({ event: id, subtitle: str }), 1);
const questFields = {
  version: int(1),
  start: id,
  nodes: list(
    obj({
      id,
      event: id,
      material: id,
      requires: list(id),
      reward: id,
      amount: int(),
      next: list(id),
      exit: id,
    }),
    1,
    1000,
  ),
  zh: lines,
  en: lines,
  sounds: list(obj({ event: id, material: id, hz: int(0, 20000), clip: str })),
  aliases: list(obj({ old: id, current: id })),
};
function compileQuest(input) {
  const { nodes, start, aliases, sounds, zh, en, version } = input;
  const ids = new Set(nodes.map((n) => n.id));
  const rewards = new Map();
  for (const n of nodes) {
    check(!rewards.has(n.reward) || rewards.get(n.reward) === n.amount, 'Inconsistent reward ' + n.reward);
    rewards.set(n.reward, n.amount);
  }
  const events = new Set(nodes.map((n) => n.event));
  unique(
    nodes.map((n) => n.id),
    'node',
  );
  unique(
    aliases.map((a) => a.old),
    'alias',
  );
  check(ids.has(start), 'Missing start ' + start);
  for (const a of aliases) check(!ids.has(a.old) && ids.has(a.current), 'Invalid alias ' + a.old);
  for (const [language, rows] of Object.entries({ zh, en, sounds })) {
    unique(
      rows.map((r) => r.event),
      language,
    );
    for (const r of rows) check(events.has(r.event), 'Orphan ' + language + ' ' + r.event);
    for (const e of events)
      check(
        rows.some((r) => r.event === e),
        'Missing ' + language + ' ' + e,
      );
  }
  if (input.voices) {
    unique(
      input.voices.map((row) => row.event),
      'voice event',
    );
    const voiced = new Set(input.voices.map((row) => row.event));
    for (const event of voiced) check(events.has(event), 'Orphan voice ' + event);
    for (const event of events) check(voiced.has(event), 'Missing voice ' + event);
  }
  for (const sound of sounds)
    check(
      /^(mute|tone|[A-Za-z0-9_-]+\.(wav|ogg))$/.test(sound.clip) && (sound.clip !== 'tone' || sound.hz > 0),
      'Invalid sound ' + sound.event,
    );
  const graph = new Map(nodes.map((n) => [n.id, n]));
  for (const n of nodes) {
    check(sounds.find((s) => s.event === n.event).material === n.material, 'Wrong material ' + n.event);
    for (const flag of n.requires) check(rewards.has(flag), 'Unknown prerequisite ' + flag + ' at ' + n.id);
    unique(n.next, n.id + ' choice');
    for (const target of n.next) check(ids.has(target), 'Missing target ' + n.id + ' -> ' + target);
    if (n.exit !== 'none') check(n.next.includes(n.exit), 'Invalid exit ' + n.id);
  }
  check(graph.get(start).requires.length === 0, 'Start requires unavailable flags');
  const reached = new Set();
  function visit(key, stack) {
    if (stack.includes(key)) {
      const cycle = stack.slice(stack.indexOf(key));
      check(
        cycle.some((k) => graph.get(k).exit !== 'none' && !cycle.includes(graph.get(k).exit)),
        'Loop needs exit ' + key,
      );
    }
    if (reached.has(key)) return;
    reached.add(key);
    for (const target of graph.get(key).next) visit(target, [...stack, key]);
  }
  visit(start, []);
  for (const n of nodes) check(reached.has(n.id), 'Orphan node ' + n.id);
  // Track acquired effects on each branch separately. A flag earned only on a
  // mutually exclusive path must not make a dead end appear playable.
  const relevant = new Set(nodes.flatMap((n) => n.requires));
  const states = new Map(),
    pending = [],
    playable = new Set(),
    endings = [];
  function discover(key, prior) {
    const flags = new Set(prior);
    const { reward } = graph.get(key);
    if (relevant.has(reward)) flags.add(reward);
    const signature = key + ':' + [...flags].sort().join(',');
    if (!states.has(signature)) {
      const state = { key, flags, parents: [] };
      states.set(signature, state);
      check(states.size < 50000, 'Quest state budget exceeded', 7);
      pending.push(state);
    }
    return states.get(signature);
  }
  discover(start, []);
  while (pending.length) {
    const state = pending.pop();
    const { key, flags } = state,
      node = graph.get(key);
    playable.add(key);
    const choices = node.next.filter((k) => graph.get(k).requires.every((flag) => flags.has(flag)));
    check(!node.next.length || choices.length, 'Locked choices at ' + key);
    check(node.exit === 'none' || choices.includes(node.exit), 'Locked exit at ' + key);
    for (const target of choices) discover(target, flags).parents.push(state);
    if (!choices.length) {
      state.steps = 0;
      state.next = null;
      endings.push(state);
    }
  }
  for (const n of nodes) check(playable.has(n.id), 'Unreachable prerequisites at ' + n.id);
  // Declared exits can lead back into the same trap. Walk backwards from
  // actual endings so every reachable state has a finite completion route.
  for (let i = 0; i < endings.length; i++) {
    const current = endings[i];
    for (const parent of current.parents) {
      if (parent.steps !== undefined) continue;
      parent.steps = current.steps + 1;
      parent.next = current.key;
      endings.push(parent);
    }
  }
  const routes = Array.from(states, ([signature, state]) => {
    check(state.steps !== undefined, 'No reachable ending from ' + signature);
    return { node: state.key, flags: [...state.flags].sort(), next: state.next, steps: state.steps };
  });
  return {
    assets: {
      'routes.json': json({ relevant: [...relevant].sort(), routes }),
      'quest.json': json({ version, start, nodes, aliases, ...(input.voices ? { voiced: true } : {}) }),
      'zh.json': json(zh),
      'en.json': json(en),
      ...(input.voices ? { 'voices.json': json(input.voices) } : {}),
      'check_audio.gd': template('check_audio.gd'),
      'sounds.json': json(sounds),
      'quest.gd': template('quest.gd'),
    },
  };
}

export const narrative = plugin('narrative', 'quest', questFields, compileQuest);
Object.assign(
  narrative.operations,
  plugin(
    'narrative',
    'campaign',
    {
      id,
      quest: obj(questFields),
      regions: list(id, 1, 128),
      labels: list(obj({ key: id, zh: str, en: str })),
      stages: list(obj({ node: id, region: id, unit: id }), 1, 1000),
      purchases: list(
        obj({ key: id, region: id, unit: id, sink: id, amount: int(1), requires: list(id) }),
        0,
        1000,
      ),
      effects: list(obj({ key: id, region: id, target: id, visible: int(0, 1) }), 0, 1000),
    },
    compileCampaign,
  ).operations,
);
const campaignInput = narrative.operations.campaign.input;
const voiceClip = { type: 'string', pattern: '^(mute|([A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+\\.(wav|ogg))$' };
questFields.voices = list(obj({ event: id, zh: voiceClip, en: voiceClip }), 1, 1000);
campaignInput.properties.amountHistory = list(obj({ key: id, through: int(1), amount: int() }), 0, 10000);

const amountTake = { amount: int(), zh: voiceClip, en: voiceClip };
campaignInput.properties.amountVoices = list(
  obj({ event: id, key: id, takes: list(obj(amountTake), 1, 256) }),
  1,
  1000,
);

// A recorded number must follow the same transaction as both subtitles.
// Keep the ordinary slots silent so a missing take cannot announce another rate.
function bindAmounts(quest, rules, groups, assets) {
  const voices = new Map((quest.voices ?? []).map((row) => [row.event, row]));
  const manifest = {};
  unique(
    groups.map((g) => g.event),
    'amount voice event',
  );
  for (const { event, key, takes } of groups) {
    const entry = voices.get(event);
    check(entry && entry.zh === 'mute' && entry.en === 'mute', 'Reserve muted voice slots for ' + event);
    for (const language of ['zh', 'en']) {
      const line = quest[language].find((r) => r.event === event);
      const tokens = [...line.subtitle.matchAll(/\{amount:([^}]*)\}/g)].map((m) => m[1]);
      check(
        tokens.length && tokens.every((k) => k === key),
        'Expected only amount ' + key + ' at ' + event + '/' + language,
      );
    }
    unique(
      takes.map((t) => t.amount),
      'voice amount at ' + event,
    );
    const current = rules.purchases.find((r) => r.key === key) ?? quest.nodes.find((n) => n.reward === key);
    const amounts = new Set([
      current.amount,
      ...(rules.amountHistory ?? []).filter((r) => r.key === key).map((r) => r.amount),
    ]);
    for (const amount of amounts)
      check(
        takes.some((t) => t.amount === amount),
        'Missing voice take ' + event + ' at ' + amount,
      );
    for (const take of takes)
      check(amounts.has(take.amount), 'Unused voice amount ' + event + ' at ' + take.amount);
    manifest[event] = { key, amounts: [...amounts] };
    voices.set(event, { event, key, takes });
  }
  assets['voices.json'] = json([...voices.values()]);
  assets['quest.json'] = json({ ...JSON.parse(assets['quest.json']), amountVoices: manifest });
}

function compileCampaign(input) {
  const { quest, amountVoices, ...rules } = input;
  const { assets } = compileQuest(quest);
  const stages = new Map(rules.stages.map((s) => [s.node, s]));
  unique(rules.regions, 'region');
  unique(
    rules.labels.map((r) => r.key),
    'label',
  );
  unique(
    rules.stages.map((s) => s.node),
    'stage',
  );
  unique(
    rules.effects.map((e) => e.region + '/' + e.target),
    'effect target',
  );
  const rewards = new Map();
  for (const n of quest.nodes) {
    const stage = stages.get(n.id);
    check(stage, 'Missing stage ' + n.id);
    check(n.id !== 'player', 'Reserved ledger endpoint player');
    check(!rewards.has(n.reward) || rewards.get(n.reward) === stage.unit, 'Conflicting unit ' + n.reward);
    rewards.set(n.reward, stage.unit);
  }
  check(stages.size === quest.nodes.length, 'Unknown campaign node');
  const keys = new Set([...rewards.keys(), ...rules.purchases.map((p) => p.key)]);
  unique([...rewards.keys(), ...rules.purchases.map((p) => p.key)], 'transaction key');
  const last = new Map();
  for (const row of rules.amountHistory ?? []) {
    check(keys.has(row.key), 'Unknown historical key ' + row.key);
    check(
      row.through > (last.get(row.key) ?? 0) && row.through < quest.version,
      'Invalid historical version for ' + row.key,
    );
    check(rewards.has(row.key) || row.amount > 0, 'Invalid historical price for ' + row.key);
    last.set(row.key, row.through);
  }
  for (const entry of [...rules.stages, ...rules.purchases, ...rules.effects])
    check(rules.regions.includes(entry.region), 'Unknown region ' + entry.region);
  for (const p of rules.purchases) {
    check(p.sink !== 'player', 'Invalid purchase sink ' + p.key);
    for (const flag of p.requires) check(rewards.has(flag), 'Unknown reward ' + flag + ' for ' + p.key);
  }
  for (const e of rules.effects) check(keys.has(e.key), 'Unknown effect trigger ' + e.key);
  for (const line of [...quest.zh, ...quest.en]) {
    const rest = line.subtitle.replace(/\{amount:([^}]*)\}/g, (_, key) => {
      check(keys.has(key), 'Unknown subtitle amount ' + key + ' at ' + line.event);
      return '';
    });
    check(!rest.includes('{amount:'), 'Incomplete subtitle amount at ' + line.event);
  }
  if (amountVoices) bindAmounts(quest, rules, amountVoices, assets);
  return {
    assets: {
      ...assets,
      'campaign.json': json(rules),
      'campaign.gd': template('campaign.gd'),
      'checkpoint.gd': template('checkpoint.gd'),
      'recover-slot.mjs': template('recover-slot.mjs'),
      'journey.gd': template('journey.gd'),
      'journey.tscn': template('journey.tscn'),
    },
  };
}

// Keep committed rewards and debits at their original rates across upgrades.
Object.assign(
  narrative.operations,
  plugin(
    'narrative',
    'reprice',
    {
      campaign: campaignInput,
      version: int(2),
      edits: list(obj({ key: id, from: int(), to: int() }), 1, 2000),
    },
    ({ campaign, version, edits, voiceTakes = [] }) => {
      compileCampaign(campaign);
      check(version > campaign.quest.version, 'Increase the quest version');
      unique(
        edits.map((e) => e.key),
        'amount change',
      );
      const recipe = structuredClone(campaign);
      recipe.quest.version = version;
      recipe.amountHistory ??= [];
      check(recipe.amountHistory.length + edits.length <= 10000, 'Too many historical amounts');
      const changes = edits.map(({ key, from, to }) => {
        const reward = recipe.quest.nodes.filter((n) => n.reward === key);
        const targets = reward.length ? reward : recipe.purchases.filter((p) => p.key === key);
        check(targets.length, 'Unknown transaction ' + key);
        check(
          targets.every((t) => t.amount === from),
          'Stale amount for ' + key,
        );
        check(from !== to && (reward.length || to > 0), 'Invalid new amount for ' + key);
        for (const target of targets) target.amount = to;
        recipe.amountHistory.push({ key, through: version - 1, amount: from });
        return {
          key,
          from,
          to,
          delta: reward.length ? to - from : from - to,
          nodes: reward.map((n) => n.id),
        };
      });
      for (const { event, ...take } of voiceTakes) {
        const group = recipe.amountVoices?.find((g) => g.event === event);
        check(
          group && edits.some((e) => e.key === group.key && e.to === take.amount),
          'Unexpected voice take ' + event + ' at ' + take.amount,
        );
        check(group.takes.length < 256, 'Too many voice takes for ' + event);
        group.takes.push(take);
      }
      const { assets } = compileCampaign(recipe);
      return {
        assets: {
          ...assets,
          'recipe.json': json(recipe),
          'previous.json': json(campaign),
          'changes.json': json({ previousVersion: campaign.quest.version, version, changes }),
        },
      };
    },
  ).operations,
);
narrative.operations.reprice.input.properties.voiceTakes = list(obj({ event: id, ...amountTake }), 1, 1000);
