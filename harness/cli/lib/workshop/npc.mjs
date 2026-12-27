// Reactive trees restart from the root each tick. A running move consumes the turn.
const key = (p) => p.join(',');
const same = (a, b) => key(a) === key(b);
const need = (v, s) => {
  if (!v) throw Error(s);
};
const id = (s) => typeof s === 'string' && /^[\w-]+$/.test(s);
const record = (v) => v && typeof v === 'object' && !Array.isArray(v);
const flags = (v) => record(v) && Object.entries(v).every(([k, b]) => id(k) && typeof b === 'boolean');
function matches(facts, when = {}) {
  return Object.entries(when).every(([k, b]) => Object.hasOwn(facts, k) && facts[k] === b);
}
function validate(node, depth = 0) {
  need(record(node) && depth < 48 && Object.keys(node).length === 1, 'Invalid behavior');
  const [[op, arg]] = Object.entries(node);
  if (op === 'selector' || op === 'sequence') {
    need(Array.isArray(arg) && arg.length, 'Empty behavior');
    arg.forEach((n) => validate(n, depth + 1));
  } else
    need(
      (op === 'wait' && arg === true) ||
        (op === 'when' && flags(arg)) ||
        (op === 'set' && flags(arg)) ||
        (op === 'move' && ['goal', 'home'].includes(arg)),
      'Unknown behavior ' + op,
    );
}
function route(start, end, free) {
  const queue = [start],
    parent = new Map([[key(start), null]]);
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i];
    if (same(p, end)) {
      const path = [];
      for (let a = p; a; a = parent.get(key(a))) path.push(a);
      return path.reverse();
    }
    const [x, y] = p;
    for (const next of [
      [x + 1, y],
      [x, y + 1],
      [x - 1, y],
      [x, y - 1],
    ]) {
      if (!parent.has(key(next)) && free(next)) {
        parent.set(key(next), p);
        queue.push(next);
      }
    }
  }
  return [];
}
function check(world, state) {
  const { grid, actors, trees = {}, story = [] } = world;
  need(
    Array.isArray(grid) &&
      grid.length &&
      grid.every((r) => typeof r === 'string' && /^[.#]+$/.test(r) && r.length === grid[0].length),
    'Invalid grid',
  );
  const open = (p) =>
    Array.isArray(p) && p.length === 2 && p.every(Number.isInteger) && grid[p[1]]?.[p[0]] === '.';
  const ids = new Set(),
    groups = new Set(),
    cells = new Set();
  need(
    Array.isArray(actors) && Array.isArray(state.actors) && state.actors.length === actors.length,
    'Bad actor count',
  );
  for (const tree of Object.values(trees)) validate(tree);
  actors.forEach((a, i) => {
    const saved = state.actors[i];
    need(
      id(a.id) && !ids.has(a.id) && open(a.at) && open(a.goal) && Object.hasOwn(trees, a.tree),
      'Bad actor or tree',
    );
    need(
      saved.id === a.id && open(saved.at) && open(saved.goal) && !cells.has(key(saved.at)),
      'Invalid saved actor',
    );
    ids.add(a.id);
    cells.add(key(saved.at));
    if (a.group) {
      need(id(a.group), 'Bad group');
      groups.add(a.group);
    }
  });
  need(Number.isSafeInteger(state.tick) && state.tick >= 0 && flags(state.facts), 'Bad clock or flags');
  need(
    Array.isArray(state.blocked) && state.blocked.every((p) => open(p) && !cells.has(key(p))),
    'Obstacle overlaps actor or wall',
  );
  const cues = new Set();
  for (const s of story) {
    need(
      id(s.id) &&
        !cues.has(s.id) &&
        (!s.group || groups.has(s.group)) &&
        flags(s.when ?? {}) &&
        flags(s.set ?? {}) &&
        typeof s.cue === 'string',
      'Invalid story beat',
    );
    cues.add(s.id);
  }
  need(Array.isArray(state.fired) && state.fired.every((c) => cues.has(c)), 'Unknown saved cue');
  return { open, cells };
}
export function start(world) {
  const state = structuredClone({
    tick: 0,
    actors: world.actors.map(({ id, at, goal }) => ({ id, at, goal })),
    blocked: [],
    facts: world.facts ?? {},
    fired: [],
  });
  check(world, state);
  return state;
}
export function step(world, previous, frame = {}) {
  const state = structuredClone(previous);
  need(record(frame) && flags(frame.facts ?? {}) && record(frame.goals ?? {}), 'Invalid frame');
  if (frame.blocked !== undefined) state.blocked = structuredClone(frame.blocked);
  state.facts = { ...state.facts, ...frame.facts };
  for (const { group, anchor, offsets } of frame.orders ?? []) {
    const members = state.actors.filter((_, i) => world.actors[i].group === group);
    const pair = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isSafeInteger);
    need(
      id(group) &&
        members.length &&
        pair(anchor) &&
        Array.isArray(offsets) &&
        offsets.length === members.length &&
        offsets.every(pair) &&
        new Set(offsets.map(key)).size === members.length,
      'Invalid formation',
    );
    members.forEach((a, i) => {
      a.goal = anchor.map((v, j) => v + offsets[i][j]);
    });
  }
  for (const [name, goal] of Object.entries(frame.goals ?? {})) {
    const a = state.actors.find((a) => a.id === name);
    need(a, 'Unknown goal owner');
    a.goal = structuredClone(goal);
  }
  const { open, cells } = check(world, state);
  const blocked = new Set(state.blocked.map(key));
  const free = (p) => open(p) && !blocked.has(key(p));
  const decisions = [],
    cues = [];
  const { actors } = state;
  for (let j = 0; j < actors.length; j++) {
    // Rotate first claim. Vacated cells can be used, occupied destinations cannot be swapped.
    const i = (j + state.tick) % actors.length,
      a = actors[i],
      spec = world.actors[i],
      trace = [];
    function visit(node) {
      const [[op, arg]] = Object.entries(node);
      let status = 'success';
      if (op === 'selector' || op === 'sequence') {
        for (const child of arg) {
          status = visit(child);
          if (status !== (op === 'selector' ? 'failure' : 'success')) break;
        }
      } else if (op === 'move') {
        const target = arg === 'goal' ? a.goal : spec.at;
        const path = route(a.at, target, (p) => free(p) && !cells.has(key(p)));
        if (!path.length) {
          status = 'failure';
          trace.push({ reason: route(a.at, target, free).length ? 'occupied' : 'unreachable' });
        } else if (path.length > 1) {
          trace.push({ path });
          cells.delete(key(a.at));
          a.at = path[1];
          cells.add(key(a.at));
          status = 'running';
        }
      } else if (op === 'set') state.facts = { ...state.facts, ...arg };
      else if (op === 'when' && !matches(state.facts, arg)) status = 'failure';
      trace.push({ op, status });
      return status;
    }
    const status = visit(world.trees[spec.tree]);
    decisions.push({ id: a.id, status, at: a.at, trace });
  }
  for (const beat of world.story ?? []) {
    if (state.fired.includes(beat.id) || !matches(state.facts, beat.when)) continue;
    if (beat.group && !actors.every((a, i) => world.actors[i].group !== beat.group || same(a.at, a.goal)))
      continue;
    state.fired.push(beat.id);
    state.facts = { ...state.facts, ...beat.set };
    cues.push({ id: beat.id, cue: beat.cue });
  }
  state.tick++;
  return { state, decisions, cues };
}
export function run({ world, frames, initial = start(world) }) {
  check(world, initial);
  let state = initial;
  const trace = frames.map((frame) => {
    const result = step(world, state, frame);
    state = result.state;
    return { tick: state.tick, decisions: result.decisions, cues: result.cues, facts: state.facts };
  });
  return { schema: 'ga.npc/1', world, initial, frames, trace, state };
}
import { gameCommand } from './controller.mjs';
export { choose, playGame, replayGame, compareGames } from './controller.mjs';
export function execute(action, input, dir, packet, trusted, informed) {
  if (
    ['play', 'replay'].includes(action) &&
    ['ga.browser-controller/1', 'ga.browser-session/1'].includes(input.schema)
  )
    return import('./browser-games.mjs').then(({ browserCommand }) =>
      browserCommand(action, input, dir, trusted, informed),
    );
  if (action === 'compare' || action === 'play' || (action === 'replay' && input.schema === 'ga.session/1'))
    return gameCommand(action, input, dir, trusted, informed, packet);
  const result = run(input);
  if (action === 'run') return result;
  need(input.schema === result.schema && input.trace?.length === result.trace.length, 'Invalid recording');
  const first = result.trace.findIndex((item, i) => JSON.stringify(item) !== JSON.stringify(input.trace[i]));
  need(first < 0, 'Diverged at tick ' + result.trace[first]?.tick);
  need(JSON.stringify(input.state) === JSON.stringify(result.state), 'Diverged at final save');
  return { verified: true, ticks: result.trace.length, state: result.state };
}
