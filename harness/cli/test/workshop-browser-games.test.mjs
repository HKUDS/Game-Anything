import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execute as knowledge } from '../lib/workshop/knowledge.mjs';
import { execute as team } from '../lib/workshop/collab.mjs';
import { execute as npc } from '../lib/workshop/npc.mjs';
import { execute as ops } from '../lib/workshop/liveops.mjs';
import { serve } from '../lib/workshop/backend.mjs';
import { client } from '../lib/workshop/client.mjs';

const results = process.env.GA_BROWSER_GAME_RESULTS;
const checks = {
  garden: (m) => m.optimal && m.levels.length === 4,
  relay: (m) => m.docks === 3 && m.misses === 0,
  sky: (m) => m.feathers === 5 && m.attempts === 5,
  reef: (m) => m.points === 6,
  brushwalk: (m) => m.paintings === 12 && m.status === 'playing',
  'sunset-run': (m) => m.hits === 0 && m.place === 1 && m.sprint.includes('Hits 0'),
};
for (const [id, pass] of Object.entries(checks))
  test(id + ' browser recipe and trust boundary', { timeout: 240000 }, async (t) => {
    const project = fileURLToPath(new URL('../../../games/' + id + '/', import.meta.url));
    const [card] = knowledge('find', { constraint: 'browser' }, project);
    const profile = knowledge('recipe', { id: card.id, seed: 17 }, project);
    assert.equal(profile.project, id);
    await assert.rejects(npc('play', profile, project), /trusted-package/);
    await assert.rejects(npc('play', { ...profile, sourceHashes: {} }, project, null, true), /changed/);
    if (!results) return;
    const root = path.resolve(results, id);
    fs.mkdirSync(root, { mode: 0o700 });
    const save = (file, value) =>
      fs.writeFileSync(path.join(root, file + '.json'), JSON.stringify(value, null, 2), { flag: 'wx' });
    const source = path.join(root, 'source');
    fs.mkdirSync(source);
    for (const name of ['game', 'ga.json', 'LICENSE'])
      if (fs.existsSync(path.join(project, name)))
        fs.cpSync(path.join(project, name), path.join(source, name), { recursive: true });
    const manifest = team('manifest', {}, source);
    const build = team('build', manifest, source);
    assert.equal(team('build', manifest, source).rebuilt.length, 0);
    const recipe = knowledge('recipe', { id: card.id, seed: 17 }, build.directory);
    assert.deepEqual(recipe, profile);
    const descriptor = path.join(source, 'ga.json');
    const edited = JSON.parse(fs.readFileSync(descriptor));
    edited.version += '-edited';
    fs.writeFileSync(descriptor, JSON.stringify(edited));
    await assert.rejects(npc('play', profile, source, null, true), /changed/);
    save('manifest', manifest);
    save('profile', recipe);
    const record = await npc('play', recipe, build.directory, null, true);
    save('record', record);
    assert.ok(record.verdict.success && pass(record.verdict.metrics), JSON.stringify(record.verdict));
    const db = path.join(root, 'private');
    const server = await serve(db);
    t.after(() => server.close());
    const a = client(server.url),
      b = client(server.url);
    const credentials = { user: 'tester', password: randomUUID() };
    await a.call('register', credentials);
    await b.call('login', credentials);
    await a.call('save', { slot: id, base: 0, data: record });
    const { data } = await b.call('load', { slot: id });
    const replay = await npc('replay', data, project, null, true);
    assert.equal(replay.verified, true);
    assert.equal(ops('ingest', data, db).added, data.events.length);
    assert.equal(ops('ingest', data, db).duplicates, data.events.length);
    const report = ops('report', data, db);
    assert.equal(report.segments[0].funnel.at(-1).count, 1);
    save('result', { card, release: build.directory, assets: build.rebuilt.length, replay, report });
  });
