import { createHash } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadPackage } from '../../../../core/runtime.mjs';

const source = (name) => new URL(name, import.meta.url);
const readJSON = async (url) => JSON.parse(await readFile(url));

export async function fixture({ root, fill = 'first', mode = 'healthy' } = {}) {
  root ??= await mkdtemp(path.join(os.tmpdir(), 'ga-bound-campaign-'));
  await mkdir(path.join(root, 'game'), { recursive: true });
  await mkdir(path.join(root, 'design'), { recursive: true });
  const structureBytes = await readFile(source('../../../../../modes/guided/skills/ga-game-design/structures/card-duel.json'));
  const { levels, template: id, version, targetMinutes, examples } = JSON.parse(structureBytes);
  const binding = { id, version, sha256: createHash('sha256').update(structureBytes).digest('hex') };
  const firstDecision = fill === 'first' || mode === 'renamed';
  const base = firstDecision ? 10 : 40;
  const seed = 1000;
  const topic = examples[fill === 'first' ? 0 : 1];
  const beats = levels.map((level, index) => ({
    id: level.id, kind: index === 9 ? 'climax' : level.rest.active ? 'rest' : index < 4 ? 'teach' : 'practise',
    intendedDifficulty: Math.min(5, Math.floor(index / 2) + 1), rules: level.rules.map(({ id }) => id),
    newConcepts: [level.newElement.description], goal: level.objective, minutes: level.minutes,
  }));
  const authored = { version: 1, sessionMinutes: targetMinutes, structure: binding, beats,
    turnPressure: { turnPath: ['turn'], pressurePath: ['pressure'], checkpoints: [
      { turn: 0, intendedDifficulty: 1 }, { turn: 7, intendedDifficulty: 3 }, { turn: 15, intendedDifficulty: 5 },
    ] } };
  const route = { seed, actions: [], cases: [], elements: {} };
  for (const [index, { id: phase, rules, newElement, rest }] of levels.entries()) {
    if (mode === 'skip' && index === 5) continue;
    const at = route.actions.length;
    const lower = index < 6;
    const suffix = firstDecision ? '' : '-alt';
    const correct = (lower ? 'low' : 'high') + suffix;
    const misread = (lower ? 'high' : 'low') + suffix;
    for (const { id } of rules) {
      if (mode === 'missing' && phase === 'l04' && id === 'K4') continue;
      route.cases.push({ phase, id, at, length: 1,
        misread: [misread], control: ['wait'], accept: { path: ['accepted'], equals: true },
        effectPath: ['readout'], conditionPath: ['condition'], flip: { key: 'contribution', value: base - 1 } });
    }
    route.elements[phase] = { id: newElement.id, slot: newElement.slots[0], conditionPath: ['condition'],
      present: base + index, effectPath: ['readout'] };
    route.actions.push(correct);
    if (rest.active) {
      Object.assign(route.elements[phase], { restAt: route.actions.length, restPath: ['recovery'] });
      route.actions.push('wait');
    }
    route.actions.push('commit');
    if (mode === 'early' && index === 4) break;
  }
  if (mode === 'duplicate') authored.beats[1].id = authored.beats[0].id;
  if (mode === 'stale') authored.structure = { ...binding, sha256: '0'.repeat(64) };
  if (mode === 'wrong-order') [authored.beats[1], authored.beats[2]] = [authored.beats[2], authored.beats[1]];
  if (mode === 'short-plan') authored.sessionMinutes = 3;
  if (mode === 'unbound') {
    delete authored.structure;
    authored.sessionMinutes = 3;
  }
  if (mode === 'element') route.elements.l05.present = base;
  if (mode === 'rest-label') route.elements.l03.restPath = ['inspections'];
  const witness = { version: 1, structure: binding, routes: [route],
    estimate: { model: 'fixed action-time control', secondsPerAction: 44 } };
  const manifest = {
    id: 'bound-campaign-fixture', title: 'XXX', version: '1.0.0', genre: 'campaign fixture',
    knowledgeGoal: 'Match a target under a changed condition.', entry: 'game/index.html',
    i18n: { locales: ['en'], default: 'en' }, platforms: ['desktop', 'phone'],
    ux: { consequences: 'reaction', numericMeters: false, turnLimits: false, loss: 'event' },
    playtest: { maxSteps: 45, rollouts: 1, rolloutDepth: 6 },
    env: { version: 1, actionSpace: Object.fromEntries(['low', 'high', 'low-alt', 'high-alt', 'inspect', 'commit', 'wait', 'shortcut'].map((id) => [id, {}])),
      observationSpace: { type: 'object', properties: { condition: { type: 'integer' } } },
      capabilities: [{ id: 'match-condition' }],
      tasks: { difficulties: [1], defaultDifficulty: 1,
        splits: { train: { from: 1000, to: 1099 }, heldout: { from: 2000, to: 2099 } } } },
  };
  const file = (...parts) => path.join(root, ...parts);
  await copyFile(source('index.html'), file('game', 'index.html'));
  await copyFile(source('../env-market/game/ga-kernel.js'), file('game', 'ga-kernel.js'));
  await writeFile(file('game', 'rules.js'), 'const STRUCTURE_FIXTURE = ' + JSON.stringify({ levels, fill, mode, witness, base }) +
    ';\n' + await readFile(source('rules.js'), 'utf8'));
  await writeFile(file('ga.json'), JSON.stringify(manifest));
  await writeFile(file('design', 'levels.json'), JSON.stringify(authored));
  await writeFile(file('design', 'knowledge.json'), JSON.stringify({ topic: topic.topic,
    rules: Object.entries(topic.slots).map(([id, { claim }]) =>
      ({ id, kind: 'skill', statement: mode === 'wrong-claim' && id === 'K4' ? 'The boundary never matters.' : claim,
        misconception: 'Use the previous condition.' })) }));
  return loadPackage(root);
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  console.log((await fixture({ root: process.argv[2], fill: process.argv[3] })).root);
}
