import { playbooks } from './playbooks.mjs';
// Static, reviewed public-view planners from this distribution. Never import a path supplied by a recipe.
import { act as breeder } from '../../../../games/genetics/agents/informed.mjs';
import { act as flight } from '../../../../games/orbit/agents/informed.mjs';
import { ruleAware } from '../../../../games/objection/agents/informed.mjs';
import { plan as coverage } from '../../../../games/pharma/agents/informed.mjs';
import { act as classify } from '../../../../games/triage/agents/informed.mjs';

// Work only with the supplied game tokens. These policies are not real-world recommendations.
function dispatch(o, has, { deadline }) {
  const urgent = o.jobs.some((j) => j.urgent && j.patience <= deadline);
  if (has('preempt')) return 'preempt';
  if (urgent && !o.ready.some((j) => j.urgent) && has('admit')) return 'admit';
  for (const room of ['dispatch-0', 'dispatch-1']) if (has(room)) return room;
  if (o.resident >= o.memCap) {
    if ((o.jobs.length || o.suspReady.length) && has('suspend-blocked')) return 'suspend-blocked';
    if (urgent && !o.blocked.length && has('suspend-ready')) return 'suspend-ready';
  }
  if (has('activate-ready') && (!has('admit') || o.suspReady[0]?.urgent || !urgent)) return 'activate-ready';
  return has('admit') ? 'admit' : 'tick';
}
function grid(o, has, { reserve }) {
  // Project every visible appliance window. A quiet line now may be the first to trip at dusk.
  const byId = new Map(o.elements.map((e) => [e.id, e]));
  const demand = (e, t) => {
    if (e.kind === 'lantern')
      return e.status === 'burnt'
        ? 0
        : (120 / e.ohms) * (e.lamps * e.ratedVolts === 120 ? 1 / e.lamps : e.lamps);
    return (
      120 / e.ohms +
      (e.applianceOhms && t >= e.applianceFrom && t < e.applianceTo ? 120 / e.applianceOhms : 0)
    );
  };
  const times = Array.from({ length: o.ticks - o.tick }, (_, i) => o.tick + i);
  const loads = o.lines.map((l) =>
    times.map((t) => l.branches.flat().reduce((n, id) => n + demand(byId.get(id), t), 0)),
  );
  for (const [i, l] of o.lines.entries()) {
    if (has('mend-' + l.id) && loads[i][0] <= l.fuse) return 'mend-' + l.id;
    if (has('swap-' + l.id) && (l.fuse === 15 ? 20 : 30) <= l.wireMax) return 'swap-' + l.id;
  }
  const e = byId.get(o.pending[0]);
  if (!e) return 'run';
  const verb = e.kind === 'lantern' && e.lamps * e.ratedVolts === 120 ? 'chain-' : 'hang-';
  let best = 'run',
    margin = -Infinity;
  for (const [i, l] of o.lines.entries()) {
    if (l.blown || !has(verb + l.id)) continue;
    const room = Math.min(
      ...times.map((t, k) => {
        const total = loads.reduce((v, a, j) => v + (o.lines[j].blown ? 0 : a[k]), 0);
        return Math.min(l.fuse - loads[i][k], o.main - total) - demand(e, t);
      }),
    );
    // A refusal spends three patience immediately. Keep a surge buffer only while the town can afford one.
    const buffer = o.patience <= 3 * o.pending.length || o.tick >= 7 ? 0 : reserve;
    if (room >= buffer && room > margin) {
      margin = room;
      best = verb + l.id;
    }
  }
  return best;
}
function warden(o, has, { herd, buffer }) {
  const stress = o.forecast.dry ? 0.08 : 0;
  if (has('release-wolf') && o.deer >= (o.wolves + 2) * herd) return 'release-wolf';
  if (has('cull-wolf') && o.wolves * herd * 0.7 > o.deer) return 'cull-wolf';
  if (has('cull-deer') && o.deer > o.meadowFeeds * (1 - buffer - stress)) return 'cull-deer';
  if (has('feed-deer') && o.deer < o.meadowFeeds * 0.5 && o.forecast.snow >= 2) return 'feed-deer';
  if (has('restore-meadow') && o.meadow < 90) return 'restore-meadow';
  return 'end-season';
}
function pots(o, has, { reserve, confirm }, legal) {
  // A partially checked label is evidence, not certainty. Keep testing while a week remains.
  if (o.weeksLeft > 1 && confirm > 4) {
    o = {
      ...o,
      pots: o.pots.map((p) =>
        p.testedHeight >= 4 && p.testedHeight < confirm ? { ...p, testedHeight: 3 } : p,
      ),
    };
  }
  // Free slots in batches. Keep untested non-stock candidates and the tester between attempts.
  if (
    o.want.seedLine &&
    o.want.height === 1 &&
    !o.pots.some(
      (p) =>
        p.occupied && !p.dwarf && p.colour === o.want.colour && (p.heightLabel === 4 || p.testedHeight >= 4),
    )
  ) {
    const spare = o.pots.filter((p) => !p.occupied).length;
    const bin = o.pots.findIndex(
      (p) => p.occupied && !p.stock && (p.dwarf || p.colour !== o.want.colour || p.heightLabel === 2),
    );
    if (spare < reserve && bin >= 0) {
      if (o.selected === bin) return 'compost';
      if (o.selected < 0 && has('pick-' + bin)) return 'pick-' + bin;
    }
  }
  return breeder({ observation: o, legal });
}
const radicals = [
  [/tea/, 'water'],
  [/feeling/, 'heart'],
  [/invite/, 'speech'],
  [/sunny/, 'sun'],
  [/eyeball/, 'eye'],
  [/rice/, 'rice'],
  [/hug|shoulder/, 'hand'],
  [/race/, 'foot'],
  [/firecracker/, 'fire'],
  [/meal/, 'food'],
  [/robe/, 'cloth'],
  [/mum/, 'woman'],
  [/thread|red cloth/, 'silk'],
  [/fragrant|bud/, 'grass'],
];
const compounds = [
  [/rest/, 'person', 'tree'],
  [/bright/, 'sun', 'moon'],
  [/woods/, 'tree', 'tree'],
  [/blazing/, 'fire', 'fire'],
  [/pointed/, 'small', 'big'],
  [/menswear/, 'field', 'power'],
  [/canteen/, 'person', 'fire'],
];
function shop(o, has, { rhymeWeight }) {
  const pair = compounds.find(([pattern]) => pattern.test(o.wantMeaning));
  const a = pair?.[1] ?? radicals.find(([pattern]) => pattern.test(o.wantMeaning))?.[1];
  if (!o.slotA && has('a-' + a)) return 'a-' + a;
  const syllable = (s) => s.normalize('NFD').replace(/\p{M}/gu, '');
  const final = (s) => syllable(s).replace(/^([zcs]h|[^aeiouv])/, '');
  const score = (p) =>
    Number(final(p.sound) === final(o.wantSound)) * rhymeWeight +
    Number(p.sound[0] === o.wantSound[0]) +
    Number(p.sound === o.wantSound);
  // In this stall the shoulder verb and red silk share 工 despite the vowel change.
  const sound =
    pair?.[2] ??
    (/shoulder|red cloth/.test(o.wantMeaning)
      ? 'gong'
      : [...o.rackB].sort((a, b) => score(b) - score(a))[0]?.id);
  return has('b-' + sound) ? 'b-' + sound : has('clear') ? 'clear' : 'wait';
}
function bank(o, has, { feedback, damping }) {
  const gap = 2 * (4.5 - o.unemployment);
  const pipeline = o.pipe.reduce((a, b) => a + b, 0);
  const pressure = o.core - 2 + 0.22 * (o.expectations - o.core) + 0.22 * gap;
  const demand = { boom: 0.3, minister: 0.2, crash: -0.35, oil: -0.2 }[o.news] ?? 0;
  const aim = 4 + feedback * pressure + 0.35 * gap - damping * pipeline + demand;
  const d = aim - o.rate;
  if (o.stage === 'press') return d > 0.24 ? 'say-tighten' : d < -0.24 ? 'say-ease' : 'say-steady';
  if ((d < 0 && o.promise === 'tighten') || (d > 0 && o.promise === 'ease') || Math.abs(d) < 0.125)
    return 'hold';
  const dir = d > 0 ? 'hike-' : 'cut-';
  if (Math.abs(d) > 0.375 && has(dir + '50')) return dir + '50';
  return has(dir + '25') ? dir + '25' : 'hold';
}
function trial(o, has, { readUntilDecision }) {
  if (o.phase === 'ask' && readUntilDecision) return has('pass') ? 'pass' : 'wait';
  const answer = ruleAware(o);
  return has(answer) ? answer : 'wait';
}
function transfer(o, has, { warpMargin }, legal) {
  if (has('dock')) return 'dock';
  const action = flight({ observation: o, legal });
  // Do not skip a final approach or the last available decision window.
  return action === 'warp' && o.deadline - o.time <= warpMargin ? 'coast' : action;
}
function bars(o, has, { lookahead }, legal) {
  const options = coverage(o).filter((x) => has(x.id) && x.gain > 0 && x.urgency <= lookahead);
  const rank = (x) => Number(x.acute) * 10000 - 100 * x.urgency + x.covered;
  return options.sort((a, b) => rank(b) - rank(a))[0]?.id ?? 'wait';
}
function desk(o, has, { inspectAll }, legal) {
  if (inspectAll && has('vitals')) return 'vitals';
  return classify({ observation: o, legal });
}
function balance(o, has, { maxDial }) {
  const live = o.species.filter((s) => s.side !== 'none');
  let weights = live.map((s) => s.coef);
  if (!o.locked) {
    const path = [];
    let total = Infinity;
    function visit(i, sum) {
      if (sum + live.length - i >= total) return;
      if (i === live.length) {
        if (
          live[0].atoms.every(
            (_, k) =>
              live.reduce((n, s, j) => n + (s.side === 'in' ? 1 : -1) * path[j] * s.atoms[k], 0) === 0,
          )
        ) {
          total = sum;
          weights = path.slice();
        }
        return;
      }
      for (let v = 1; v <= maxDial; v++) {
        path[i] = v;
        visit(i + 1, sum + v);
      }
    }
    if (live.length <= 4) visit(0, 0);
    for (const [i, s] of live.entries()) {
      const id = (s.coef < weights[i] ? 'up-' : 'down-') + i;
      if (s.coef !== weights[i] && has(id)) return id;
    }
  }
  const output = weights[live.findIndex((s) => s.ordered)] * o.yield;
  for (const [i, s] of live.entries())
    if (s.side === 'in' && s.poured * output < weights[i] * o.target * 100 && has('pour-' + i))
      return 'pour-' + i;
  return 'fire';
}
function salvage(o, has, { wallBonus }) {
  if (has('finish')) return 'finish';
  const priority = (p) => p.margin + (/window|partition/.test(p.kind) ? wallBonus : 0) + p.floor * 0.02;
  const parts = o.parts.filter(
    (p) => p.goal && o.goals[p.goal - 1].n < o.goals[p.goal - 1].need && has('remove-' + p.id),
  );
  const next = parts.sort((a, b) => priority(b) - priority(a))[0];
  return next ? 'remove-' + next.id : 'wait';
}
// Search the public window only. Reward a clean resolution much more than local tips.
const degrees = { I: 0, I6: 0, ii: 1, ii6: 1, iii: 2, IV: 3, V: 4, V6: 4, V7: 4, vi: 5, viio6: 6 };
function band(o, has, { depth }, legal) {
  const choices = legal.map((x) => x.id.slice(5)).filter((k) => Object.hasOwn(degrees, k));
  const mod = (n) => ((n % 7) + 7) % 7;
  function perfect(s, b) {
    const d = mod(s - b);
    return d === 0 ? 1 : d === 4 && mod(b) !== 6 ? 2 : 0;
  }
  function search(i, prev, bass, extended) {
    if (i >= depth || !(o.melody[i] >= 0)) return { value: 0 };
    const role = o.roles[i],
      note = o.melody[i],
      prior = i ? o.melody[i - 1] : o.prevSop;
    let best = { value: -Infinity };
    for (const k of choices) {
      const root = degrees[k],
        offset = mod(note - root);
      if (![0, 2, 4].includes(offset) && !(k === 'V7' && offset === 6)) continue;
      let low;
      for (let b = -13; b <= -5; b++)
        if (
          mod(b) === mod(root + (k.endsWith('6') ? 2 : 0)) &&
          (low == null || Math.abs(b - bass) < Math.abs(low - bass))
        )
          low = b;
      const dominant = prev === 'V' || prev === 'V7',
        end = ['end', 'end!', 'encore'].includes(role);
      const cadence = dominant && (k === 'I' || (k === 'vi' && !extended));
      const faults = [
        role === 'open' && root !== 0,
        role === 'half' && k !== 'V',
        end && (!cadence || (role !== 'end' && !extended && k !== 'vi')),
        prev === 'V7' && root !== 0 && k !== 'vi',
        prev === 'V6' && !['I', 'V', 'V7'].includes(k),
        prev === 'viio6' && ![0, 6].includes(root),
        [4, 6].includes(degrees[prev]) && [1, 2, 3].includes(root) && role !== 'open',
        [1, 3].includes(degrees[prev]) &&
          [0, 2, 5].includes(root) &&
          role !== 'open' &&
          !(prev === 'IV' && k === 'I'),
        degrees[prev] === 1 && k === 'IV',
        prior >= 0 &&
          perfect(prior, bass) &&
          perfect(prior, bass) === perfect(note, low) &&
          (note - prior) * (low - bass) > 0,
      ].filter(Boolean).length;
      const tail = search(i + 1, k, low, extended || (end && k === 'vi'));
      const value = -100 * faults + (end && k === 'I' ? 6 : 0) + (prev === 'V7' ? 2 : 0) + 0.85 * tail.value;
      if (value > best.value) best = { value, id: 'play-' + k };
    }
    return best;
  }
  return search(0, o.prev, o.prevBass, o.extUsed).id ?? 'vamp';
}
const policies = {
  grid,
  warden,
  pots,
  shop,
  band,
  bank,
  trial,
  transfer,
  dispatch,
  bars,
  balance,
  desk,
  salvage,
};
const defaults = new Map(playbooks.map(({ fallback: [{ policy }] }) => [policy.name, policy.settings]));
export function decide({ name, settings }, view, available) {
  const expected = defaults.get(name);
  if (
    !Object.hasOwn(policies, name) ||
    !settings ||
    !expected ||
    Object.keys(settings).length !== Object.keys(expected).length ||
    !Object.entries(expected).every(([key, value]) =>
      typeof value === 'number' ? Number.isFinite(settings[key]) : typeof settings[key] === 'boolean',
    )
  )
    throw Error('Invalid policy or settings');
  if (
    name === 'balance' &&
    !(Number.isInteger(settings.maxDial) && settings.maxDial >= 1 && settings.maxDial <= 8)
  )
    throw Error('Use maxDial 1..8');
  if (name === 'band' && !(Number.isInteger(settings.depth) && settings.depth >= 1 && settings.depth <= 3))
    throw Error('Use depth 1..3');
  return policies[name](view.observation, (id) => available.has(id), settings, view.legal);
}
