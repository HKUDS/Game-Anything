import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const source = new vm.Script(readFileSync(new URL('../../../games/circuits/game/rules.js', import.meta.url), 'utf8'));
const window = {};
source.runInNewContext({ window });
const rules = window.GAME_RULES;

function town(main) {
  const state = rules.init(1, { rand: () => 0.5 });
  state.main = main;
  state.pending = [];
  state.els = {};
  state.schedule = [];
  state.surprises = [];
  for (const [i, amps] of [12, 18, 25].entries()) {
    const line = state.lines[i];
    Object.assign(line, { open: true, fuse: line.max, branches: [[line.id]] });
    state.els[line.id] = { id: line.id, R: 120 / amps, status: 'on' };
  }
  return state;
}

const run = { id: 'run' };
function checkTrip(state, tag, trip) {
  const before = JSON.stringify(state);
  assert.deepEqual([...rules.tags(state, run)], tag ? [tag] : []);
  assert.equal(JSON.stringify(state), before);
  rules.apply(state, run, { log() {} });
  assert.equal(state.events.some((e) => e.kind === 'trip'), trip);
}

test('the three lines draw 55 A together and trip a 52 A main but not a 55 A main', () => {
  checkTrip(town(52), 'K4:violate', true);
  checkTrip(town(55), 'K4:follow', false);
});

test('the main excludes a locally blown fuse and is never assessed after a fire', () => {
  const blown = town(52);
  blown.lines[2].fuse = 15;
  checkTrip(blown, 'K4:follow', false);
  assert.equal(blown.lines[2].blown, true);
  const fire = town(52);
  fire.lines[0].fuse = 20;
  fire.els.a.R = 6;
  checkTrip(fire, null, false);
  assert.equal(fire.cause, 'fire');
});

test('the decision tag cannot reveal a hidden heater', () => {
  const state = town(55);
  state.surprises.push({ tick: 0, u: 0.9, R: 30 });
  checkTrip(state, 'K4:follow', true);
});
