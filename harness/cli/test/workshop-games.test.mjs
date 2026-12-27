import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { loadEnv } from '../lib/env.mjs';
import { execute as knowledge } from '../lib/workshop/knowledge.mjs';
import { execute as team } from '../lib/workshop/collab.mjs';
import { execute as ops } from '../lib/workshop/liveops.mjs';
import { serve } from '../lib/workshop/backend.mjs';
import { client } from '../lib/workshop/client.mjs';
import { choose, playGame, replayGame, execute as npc } from '../lib/workshop/npc.mjs';

const titles = {
  weather: ['Check the evening clouds before raising a flag.', '升旗前先看看傍晚的云层。'],
  bridge: ['Brace each panel before you test the truck.', '先给每一格加上斜撑，再发车试桥。'],
  glider: ['Climb in rising air. Bring the glider home before dusk.', '借上升气流爬高，在日落前飞回机场。'],
  sorter: ['Save enough charge for the last truck.', '为最后一车留足电量。'],
  traffic: ['Time the lights to keep the morning queues moving.', '调整绿灯时长，让早高峰的车队动起来。'],
};
const read = (p) => JSON.parse(fs.readFileSync(p));
const write = (p, obj) => fs.writeFileSync(p, JSON.stringify(obj, null, 2) + '\n');
const copy = (src, dst) => {
  fs.mkdirSync(dst);
  for (const p of ['ga.json', 'game', 'LICENSE'])
    fs.cpSync(path.join(src, p), path.join(dst, p), { recursive: true });
};

function handoff(id, src, root) {
  const a = root + '/writer',
    b = root + '/developer';
  copy(src, a);
  copy(src, b);
  const assets = team('manifest', {}, a);
  const base = team('snapshot', assets, a);
  const en = 'game/i18n/en.json',
    zh = 'game/i18n/zh-CN.json';
  const change = (dir, file, subtitle) => write(dir + '/' + file, { ...read(dir + '/' + file), subtitle });
  const first = team('build', assets, b);
  const subtitles = titles[id] ?? [
    read(a + '/' + en).subtitle + ' · Playtest',
    read(b + '/' + zh).subtitle + ' · 试玩',
  ];
  change(a, en, subtitles[0]);
  const packet = team('send', assets, a, base);
  change(b, zh, subtitles[1]);
  assert.deepEqual(team('check', assets, b, packet).conflicts, []);
  assert.deepEqual(team('apply', assets, b, packet).written, [en]);
  const built = team('build', assets, b);
  assert.deepEqual(built.rebuilt.sort(), [read(src + 'ga.json').entry, en, zh].sort());
  for (const [i, p] of [en, zh].entries())
    assert.equal(read(built.directory + '/' + p).subtitle, subtitles[i]);
  change(b, en, 'Manual edit');
  assert.throws(() => team('undo', assets, b, packet), /Conflict/);
  assert.equal(read(b + '/' + en).subtitle, 'Manual edit');
  fs.writeFileSync(b + '/' + en, '{');
  assert.throws(() => team('build', assets, b), /Invalid JSON/);
  assert.equal(read(b + '/.ga-workspace/latest.json').release, built.release);
  fs.copyFileSync(a + '/' + en, b + '/' + en);
  const recovered = team('build', assets, b);
  assert.equal(recovered.rebuilt.length, 0);
  write(root + '/manifest.json', assets);
  return {
    directory: recovered.directory,
    total: first.rebuilt.length,
    rebuilt: built.rebuilt,
    reused: built.reused.length,
  };
}
test('illegal advisor suggestions fall through without selecting hidden actions', () => {
  const tree = { selector: [{ advisor: true }, { idle: true }] };
  assert.equal(choose(tree, { legal: [{ id: 'wait', idle: true }] }, 'unlisted').action, 'wait');
  assert.throws(() => choose(tree, { legal: [] }, 'unlisted'), /No legal/);
});

// The optional sweep runs only reviewed project rules. Never dynamically import a discovered agent.
const extra =
  process.env.GA_WORKSHOP_SWEEP === '1'
    ? [
        'circuits',
        'ecology',
        'genetics',
        'hanzi',
        'harmony',
        'monetary',
        'objection',
        'orbit',
        'os-clinic',
        'pharma',
        'reaction',
        'triage',
        'wreck-it',
      ]
    : [];
for (const id of [...Object.keys(titles), ...extra])
  test(
    id + ' production handoff, game actions, cloud resume, telemetry and team rewards',
    { timeout: 90000 },
    async (t) => {
      const keep = process.env.GA_WORKSHOP_RESULTS;
      const root = keep ? path.resolve(keep, id) : fs.mkdtempSync(path.join(os.tmpdir(), 'ga-field-'));
      if (keep) fs.mkdirSync(root, { mode: 0o700 });
      else t.after(() => fs.rmSync(root, { recursive: true, force: true }));
      const src = fileURLToPath(new URL('../../../games/' + id + '/', import.meta.url));
      const build = handoff(id, src, root);
      const [card] = knowledge('find', { type: read(src + 'ga.json').genre, stage: 'playtest' }, src);
      assert.equal(card.id, id + '-session');
      write(root + '/recipe.json', card);
      const policy = !titles[id]
        ? {}
        : await import(new URL('../../../games/' + id + '/agents/informed.mjs', import.meta.url));
      const env = await loadEnv(build.directory);
      t.after(() => env.close());
      const original = await loadEnv(src);
      t.after(() => original.close());
      assert.deepEqual(env.identity, original.identity);
      const db = root + '/private';
      const at = '2026-12-25T16:00:00Z';
      const server = await serve(db, {
        catalog: (user) => ops('active', { at, segment: user === 'player' ? 'entrants' : 'spectators' }, db),
      });
      t.after(() => server.close());
      const credentials = { user: 'player', password: randomUUID() };
      const a = client(server.url),
        b = client(server.url);
      await a.call('register', credentials);
      await b.call('login', credentials);
      const rounds = [],
        seeds = keep && policy.act ? [400000, 400001, 400002, 400003, 400004] : [400001];
      for (const seed of seeds) {
        const profile = knowledge('recipe', { id: card.id, seed }, build.directory);
        const variant = profile.tree;
        const options = {
          advisor: policy.act,
          at: '2026-12-25T13:00:00Z',
          id: id + '-' + seed,
          user: 'player-' + seed,
        };
        policy.reset?.();
        const control = policy.act
          ? playGame(original, { ...profile, tree: { advisor: true } }, options)
          : null;
        policy.reset?.();
        const complete = playGame(env, profile, options);
        assert.ok(complete.verdict);
        policy.reset?.();
        const checkpoint = playGame(env, profile, {
          ...options,
          pauseAt: Math.max(1, Math.floor(complete.trace.length / 2)),
        });
        const slot = id + '-' + seed;
        assert.equal(checkpoint.schema, 'ga.checkpoint/1');
        await a.call('save', { slot, base: 0, data: checkpoint });
        await assert.rejects(b.call('save', { slot, base: 0, data: checkpoint }), /conflict/);
        const { data } = await b.call('load', { slot });
        policy.reset?.();
        const resumed = playGame(original, profile, { resume: data, advisor: policy.act });
        assert.deepEqual(resumed, complete);
        assert.equal(replayGame(env, JSON.parse(JSON.stringify(resumed))).verified, true);
        const board = id + '-' + seed;
        const leaders = await b.call('submit', { board, score: resumed.verdict.score });
        assert.equal(leaders.entries[0].best, resumed.verdict.score);
        const added = ops('ingest', resumed, db);
        assert.equal(added.added, resumed.events.length);
        assert.equal(ops('ingest', resumed, db).duplicates, added.added);
        if (seed === 400001) {
          write(root + '/controller.json', profile);
          write(root + '/session.json', resumed);
          await assert.rejects(npc('play', profile, src), /trusted-package/);
          const solo = playGame(env, profile);
          assert.equal(replayGame(env, solo).decisions, solo.trace.length);
          const partial = playGame(env, profile, { pauseAt: 1 });
          const mixed = playGame(original, profile, { resume: partial, advisor: policy.act });
          assert.equal(replayGame(env, mixed).decisions, mixed.trace.length);
          const wrongTask = structuredClone(partial);
          wrongTask.snapshot.task.seed++;
          assert.throws(() => playGame(env, profile, { resume: wrongTask }), /task mismatch/);
          const edited = knowledge('recipe', { id: card.id, seed }, build.directory);
          edited.tree.selector.at(-2).action = 'edited';
          assert.deepEqual(knowledge('recipe', { id: card.id, seed }, build.directory), profile);
          assert.notEqual(profile.tree.selector.at(-2).action, 'edited');
          const altered = structuredClone(resumed);
          altered.trace[1].hash = 'changed';
          assert.throws(() => replayGame(env, altered), /decision 2/);
          assert.throws(
            () => playGame(env, { ...profile, tree: variant.selector[0] }, { resume: data }),
            /changed/,
          );
        }
        rounds.push({
          seed,
          control: control?.verdict,
          result: resumed.verdict,
          decisions: resumed.trace.length,
          treeActions: resumed.trace.filter((row) => row.source !== 'advisor').length,
          changes: policy.act && resumed.trace.filter((row) => row.action !== row.suggested).length,
          events: added.added,
          resume: data.trace.length,
        });
      }
      const session = read(root + '/session.json');
      const analytics = ops('report', { ...session, asOf: '2027-01-10T00:00:00Z' }, db);
      const funnel = analytics.segments[0].funnel;
      assert.equal(funnel[0].count, seeds.length);
      const rewards = await challenge({ db, at, session, a, b, teammate: client(server.url) });
      const browser =
        process.env.GA_WORKSHOP_BROWSER === '1' && titles[id]
          ? await verifyRelease(build.directory, session)
          : undefined;
      const summary = { id, build, rounds, analytics, rewards, browser };
      write(root + '/result.json', summary);
      assert.equal(funnel.at(-1).count, rounds.filter((r) => r.result.success).length);
    },
  );

// A host-side test campaign for entering a seed challenge. No game rules or verifier scores change.
async function challenge({ db, at, session, a, b, teammate }) {
  const item = session.project + '-badge',
    guild = session.project + '-club';
  const request = session.session.id;
  const change = {
    at,
    base: 0,
    segment: 'entrants',
    basket: [item],
    config: {
      prices: { [item]: 10 },
      activities: [
        {
          id: request,
          segment: 'entrants',
          start: '2026-12-25T23:00:00+08:00',
          end: '2026-12-26T02:00:00+08:00',
          prices: { [item]: 5 },
        },
      ],
    },
  };
  const preview = ops('preview', change, db);
  assert.equal(preview.after.total, 5);
  ops('apply', preview, db);
  await teammate.call('register', { user: 'friend', password: randomUUID() });
  await a.call('found', { guild });
  await a.call('invite', { guild, member: 'friend' });
  const roster = await teammate.call('join', { guild });
  assert.deepEqual(roster.members, ['friend', 'player']);
  assert.equal((await teammate.call('shop')).prices[item], 10);
  const { prices, version } = await b.call('shop');
  const order = { request, version, item, price: prices[item] };
  const receipt = await b.call('buy', order);
  assert.equal(receipt.price, 5);
  const { id } = await a.call('offer', {
    request,
    recipient: 'friend',
    give: { item, qty: 1 },
    want: { item: 'coin', qty: 2 },
  });
  const trade = await teammate.call('accept', { id });
  assert.deepEqual(await teammate.call('accept', { id }), trade);
  const rollback = ops('rollback', ops('preview', { base: version, restore: 0, at }, db), db);
  assert.deepEqual(await a.call('buy', order), receipt);
  await assert.rejects(a.call('buy', { ...order, request: 'new' }), /Refresh/);
  const player = await b.call('inventory'),
    friend = await teammate.call('inventory');
  assert.equal(player.coin, 97);
  assert.equal(friend.coin, 98);
  assert.equal(player[item], 0);
  assert.equal(friend[item], 1);
  const { origin, project } = session;
  const { user, segment } = session.session;
  const events = [{ id: request + '.trade', event: 'trade', user, segment, at }];
  ops('ingest', { project, origin, events }, db);
  const query = { origin, project, asOf: '2026-12-28T00:00:00Z', steps: ['start', 'trade'] };
  const retention = (zone) =>
    ops('report', { ...query, zone }, db).segments[0].cohorts[0].retention[0].returned;
  const returns = { utc: retention('UTC'), shanghai: retention('Asia/Shanghai') };
  assert.deepEqual(returns, { utc: 0, shanghai: 1 });
  return {
    origin,
    roster,
    preview,
    receipt,
    trade,
    rollbackVersion: rollback.version,
    player,
    friend,
    returns,
  };
}

// Exercise the actual bilingual build through the harness, including losing recordings.
async function verifyRelease(dir, { profile, trace, verdict }) {
  const { loadPackage, openBrowser, openGame, serve: host } = await import('../../core/runtime.mjs');
  const pkg = loadPackage(dir);
  const browser = await openBrowser('chromium');
  const checks = [];
  let server;
  try {
    server = await host(dir);
    for (const lang of ['en', 'zh-CN']) {
      const game = await openGame(browser, pkg, server.base, { lang, seed: profile.task.seed });
      try {
        assert.ok(game.agentReady, game.readinessError);
        const subtitle = read(path.join(dir, 'game/i18n', lang + '.json')).subtitle;
        const found = await game.page.locator('[data-i18n="subtitle"]').first().textContent();
        assert.equal(found, subtitle);
        const status = await game.page.evaluate(
          ({ task, trace }) => {
            const api = window.__GA__;
            api.reset(task);
            for (const [i, row] of trace.entries()) {
              if (!api.step(row.action) || window.__GA_AGENTS__.hash(api.state()) !== row.hash)
                throw Error('Browser diverged at decision ' + (i + 1));
            }
            return api.status();
          },
          { task: profile.task, trace },
        );
        assert.equal(status, verdict.outcome);
        assert.deepEqual(game.errors, []);
        checks.push({ lang, subtitle, status, decisions: trace.length });
      } finally {
        await game.context.close();
      }
    }
    return checks;
  } finally {
    await browser.close();
    await server?.close();
  }
}
