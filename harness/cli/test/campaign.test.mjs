import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { projectHost } from '../lib/project/index.mjs';
import { writeBundle } from '../lib/project/production/common.mjs';
import { engineInventory } from '../lib/doctor-engines.mjs';

const host = projectHost();
const sample = (key) =>
  JSON.parse(
    fs.readFileSync(new URL('../lib/project/production/examples/' + key + '.json', import.meta.url)),
  );
const script = (key) => fileURLToPath(new URL('production/' + key + '.gd', import.meta.url));
const generate = (input) => host.invoke('narrative', 'campaign', input);
const godot = engineInventory({ godotOnly: true }).godot?.bin;

test('campaign authoring rejects inconsistent bindings before writing a save', () => {
  const input = sample('campaign');
  assert.deepEqual(generate(input), generate(sample('campaign')));
  assert.throws(() => generate({ ...input, stages: input.stages.slice(1) }), /Missing stage dock/);
  assert.throws(() => generate({ ...input, regions: ['Harbour', 'Orchard'] }), /Unknown region Highland/);
  assert.throws(
    () => generate({ ...input, effects: [...input.effects, input.effects[0]] }),
    /Duplicate effect target/,
  );
  const [buy] = input.purchases;
  assert.throws(
    () => generate({ ...input, purchases: [{ ...buy, key: 'crew' }] }),
    /Duplicate transaction key/,
  );
  assert.throws(
    () => generate({ ...input, purchases: [{ ...buy, requires: ['typo'] }] }),
    /Unknown reward typo/,
  );
  assert.throws(() => generate({ ...input, purchases: [] }), /Unknown effect trigger sail/);
});

function copyClips(story) {
  const clips = new URL(
    '../../../integrations/skills/ga-audio/packs/assets/impact-sounds/Audio/',
    import.meta.url,
  );
  for (const [name, file] of [
    ['zh/line', 'impactWood_light_001'],
    ['en/line', 'impactMetal_light_001'],
    ['bell', 'impactBell_heavy_004'],
  ]) {
    const dest = path.join(story, name + '.ogg');
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(new URL(file + '.ogg', clips), dest);
  }
}

function voiceRecipe() {
  const recipe = sample('campaign');
  // Existing CC0 impact clips distinguish the two language routes in a headless test.
  recipe.quest.voices = recipe.quest.sounds.map(({ event }) => ({
    event,
    zh: event === 'thanks' ? 'mute' : 'zh/line.ogg',
    en: 'en/line.ogg',
  }));
  for (const sound of recipe.quest.sounds) if (sound.clip !== 'mute') sound.clip = 'bell.ogg';
  return recipe;
}

test('voice sheets require explicit silence and both languages per event', () => {
  const { quest } = voiceRecipe();
  const compile = (voices) => host.invoke('narrative', 'quest', { ...quest, voices });
  const [first, ...rest] = quest.voices;
  assert.throws(() => compile(rest), /Missing voice bell/);
  assert.throws(() => compile([...quest.voices, first]), /Duplicate voice event/);
  assert.throws(() => compile([...quest.voices, { ...first, event: 'absent' }]), /Orphan voice/);
  assert.throws(() => compile([{ event: first.event, en: 'mute' }, ...rest]), /Missing zh/);
  for (const en of ['../other.ogg', 'res://shared.wav', 'tone', 'en/../voice.wav', 'bad.mp3'])
    assert.throws(() => compile([{ ...first, en }, ...rest]), /Invalid/);
  assert.deepEqual(read(compile(quest.voices), 'voices.json'), quest.voices);
  assert.deepEqual(read(generate(voiceRecipe()), 'voices.json'), quest.voices);
});

test(
  'Godot checks campaign audio, checkpoint integrity and conflicting branch reloads',
  { skip: !godot },
  (t) => {
    const base = fs.mkdtempSync(path.resolve(process.env.GA_TEST_DIR || os.tmpdir(), 'ga-journey-'));
    if (!process.env.GA_TEST_DIR) t.after(() => fs.rmSync(base, { recursive: true, force: true }));
    else console.log(base);
    const project = path.join(base, 'game');
    const home = path.join(base, 'home');
    fs.mkdirSync(project);
    fs.mkdirSync(home);
    fs.writeFileSync(
      path.join(project, 'project.godot'),
      'config_version=5\n[application]\nconfig/name="' + path.basename(base) + '"\n',
    );
    const story = path.join(project, 'story');
    writeBundle(story, generate(voiceRecipe()));
    copyClips(story);
    function run(file, ...args) {
      const result = spawnSync(
        godot,
        [
          '--headless',
          '--fixed-fps',
          '60',
          '--path',
          project,
          '--script',
          file,
          '--quit-after',
          '6200',
          '--',
          ...args,
        ],
        {
          encoding: 'utf8',
          timeout: 60000,
          env: { ...process.env, HOME: home, XDG_DATA_HOME: home, APPDATA: home },
        },
      );
      const log = result.stdout + result.stderr;
      assert.equal(result.status, 0, log.slice(-1200));
      assert.doesNotMatch(log, /ERROR:|leaked|crash/);
      return log;
    }
    const imported = spawnSync(godot, ['--headless', '--path', project, '--import'], {
      encoding: 'utf8',
      timeout: 60000,
      env: { ...process.env, HOME: home, XDG_DATA_HOME: home, APPDATA: home },
    });
    assert.equal(imported.status, 0, imported.stdout + imported.stderr);
    assert.doesNotMatch(imported.stdout + imported.stderr, /ERROR:/);
    const report = JSON.parse(run('story/check_audio.gd').match(/^AUDIO_CHECK (.+)$/m)[1]);
    assert.deepEqual(report.failures, []);
    assert.equal(report.checks.length, 12);
    assert.equal(report.checks.filter((row) => row.status === 'muted').length, 2);
    assert.ok(report.checks.filter((row) => row.status === 'ready').every((row) => row.seconds > 0));
    assert.match(run(script('checkpoint_probe'), 'integrity'), /CHECKPOINT_OK/);
    assert.match(run(script('campaign_conflict')), /CONFLICT_RELOAD_OK/);
  },
);

function loopQuest() {
  const q = sample('narrative');
  const [dock, rescue, pursue] = q.nodes;
  dock.exit = 'pursue';
  rescue.next = ['dock'];
  pursue.next = ['dock', 'rescue'];
  pursue.exit = 'rescue';
  return q;
}

test('local loop exits must lead to an ending for each reachable flag set', () => {
  const quest = (q) => host.invoke('narrative', 'quest', q);
  const q = loopQuest();
  assert.throws(() => quest(q), /No reachable ending from dock:arrived/);
  const [dock, rescue, pursue] = q.nodes;
  q.nodes.push({ ...rescue, id: 'end', next: [], requires: ['crew'] });
  dock.next.push('end');
  const table = JSON.parse(quest(q).files.find((f) => f.name === 'routes.json').content);
  assert.deepEqual(
    table.routes.filter((r) => r.node === 'dock').map((r) => [r.next, r.steps]),
    [
      ['rescue', 3],
      ['end', 1],
    ],
  );
  // The intro can bypass the loop with crew. Entering without it strands the player.
  rescue.reward = 'token';
  q.nodes.push(
    { ...pursue, id: 'intro', reward: 'start', requires: [], exit: 'none', next: ['dock', 'helper'] },
    { ...rescue, id: 'helper', reward: 'crew', requires: [], next: ['dock'] },
  );
  q.start = 'intro';
  assert.throws(() => quest(q), /No reachable ending from dock:arrived/);
});

test('Godot follows completion routes through a loop and language switch', { skip: !godot }, (t) => {
  const base = fs.mkdtempSync(path.resolve(process.env.GA_TEST_DIR || os.tmpdir(), 'ga-route-'));
  if (!process.env.GA_TEST_DIR) t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const q = loopQuest();
  q.nodes.push({ ...q.nodes[1], id: 'end', next: [], requires: ['crew'] });
  q.nodes[0].next.push('end');
  writeBundle(path.join(base, 'story'), host.invoke('narrative', 'quest', q));
  fs.writeFileSync(path.join(base, 'project.godot'), 'config_version=5\n');
  const result = spawnSync(
    godot,
    ['--headless', '--path', base, '--script', script('route_probe'), '--quit-after', '20'],
    { encoding: 'utf8', timeout: 30000, env: { ...process.env, HOME: base } },
  );
  const log = result.stdout + result.stderr;
  assert.equal(result.status, 0, log);
  assert.doesNotMatch(log, /ERROR:/);
  assert.match(log, /ROUTE_OK/);
});

const read = (bundle, name) => JSON.parse(bundle.files.find((f) => f.name === name).content);
const reprice = (campaign, version, edits) =>
  host.invoke('narrative', 'reprice', { campaign, version, edits });
const rates = [
  { key: 'reserve', from: 4, to: 8 },
  { key: 'crew', from: 2, to: 4 },
  { key: 'sail', from: 6, to: 7 },
];

test('campaign repricing requires stable transaction keys, expected prices and ordered history', () => {
  const recipe = sample('campaign');
  assert.throws(() => reprice(recipe, 2, rates), /Increase the quest version/);
  assert.throws(() => reprice(recipe, 3, [...rates, rates[0]]), /Duplicate amount change/);
  assert.throws(() => reprice(recipe, 3, [{ key: 'sail', from: 5, to: 7 }]), /Stale amount/);
  assert.throws(() => reprice(recipe, 3, [{ key: 'unknown', from: 5, to: 7 }]), /Unknown transaction/);
  assert.throws(() => reprice(recipe, 3, [{ key: 'sail', from: 6, to: 0 }]), /Invalid new amount/);
  for (const subtitle of ['{amount:unknown}', '{amount:sail']) {
    const invalid = structuredClone(recipe);
    invalid.quest.en[0].subtitle = subtitle;
    assert.throws(() => generate(invalid), /subtitle amount/);
  }
  const h = { key: 'sail', through: 1, amount: 5 };
  assert.throws(() => generate({ ...recipe, amountHistory: [h, h] }), /Invalid historical version/);
  assert.throws(
    () => generate({ ...recipe, amountHistory: [{ ...h, amount: 0 }] }),
    /Invalid historical price/,
  );
  const out = reprice(recipe, 3, rates);
  assert.deepEqual(read(out, 'previous.json'), sample('campaign'));
  assert.deepEqual(
    read(out, 'changes.json').changes.map((c) => c.delta),
    [4, 2, -1],
  );
  const rebuilt = generate(read(out, 'recipe.json'));
  assert.deepEqual(rebuilt.files, out.files.slice(0, rebuilt.files.length));
});

test(
  'separate Godot processes preserve settled rewards and purchases through two upgrades',
  { skip: !godot },
  (t) => {
    const root = fs.mkdtempSync(path.join(process.env.GA_TEST_DIR || os.tmpdir(), 'ga-prices-'));
    if (!process.env.GA_TEST_DIR) t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    else console.log(root);
    fs.writeFileSync(path.join(root, 'project.godot'), 'config_version=5\n');
    const v2 = sample('campaign'),
      v3 = reprice(v2, 3, rates);
    const v4 = reprice(read(v3, 'recipe.json'), 4, [
      { key: 'reserve', from: 8, to: 1 },
      { key: 'crew', from: 4, to: 2 },
      { key: 'sail', from: 7, to: 8 },
    ]);
    for (const [dir, bundle] of [
      ['v2', generate(v2)],
      ['v3', v3],
      ['v4', v4],
      ['again', generate(read(v4, 'recipe.json'))],
    ]) {
      writeBundle(path.join(root, dir), bundle);
      const r = spawnSync(
        godot,
        ['--headless', '--path', root, '--script', script('reprice'), '--quit-after', '20', '--', dir],
        {
          encoding: 'utf8',
          timeout: 30000,
          env: { ...process.env, HOME: root, XDG_DATA_HOME: root, APPDATA: root },
        },
      );
      const log = r.stdout + r.stderr;
      assert.equal(r.status, 0, log);
      assert.doesNotMatch(log, /ERROR:|leaked/);
      assert.ok(log.includes('PRICE_OK ' + dir), log);
      if (dir !== 'again') continue;
      const captures = [...log.matchAll(/^RATES (.+)$/gm)].map((m) => JSON.parse(m[1]));
      assert.deepEqual(
        captures.map((c) => c.ledger.map((r) => r.amount)),
        [
          [4, 2, 0, 6],
          [4, 4, 0, 8],
        ],
      );
      const reports = captures.map((c) => read(host.invoke('economy', 'replay', c), 'audit.json'));
      const audits = reports.map((r) => r.before);
      assert.deepEqual(
        reports.map((r) => r.after.closing['Crossing/charge']),
        [-5, -5],
      );
      for (const report of reports) {
        assert.deepEqual(report.after.firstShortages, [
          {
            cell: '/ledger/3/amount',
            route: 'Crossing',
            unit: 'charge',
            time: 9,
            sink: 'ferry',
            shortage: 5,
          },
        ]);
        assert.deepEqual(report.after.trace[1].affordable, []);
      }
      assert.deepEqual(
        audits.map((a) => a.closing['Crossing/charge']),
        [0, 0],
      );
      assert.deepEqual(
        audits.map((a) => a.trace[1].affordable),
        [[], ['Dash']],
      );
    }
  },
);

test(
  'Godot audits edited audio tables and releases interrupted streams without losing quest progress',
  { skip: !godot },
  (t) => {
    const base = fs.mkdtempSync(path.join(process.env.GA_TEST_DIR || os.tmpdir(), 'ga-voice-'));
    if (!process.env.GA_TEST_DIR) t.after(() => fs.rmSync(base, { recursive: true, force: true }));
    else console.log(base);
    const story = path.join(base, 'story');
    const input = voiceRecipe().quest;
    fs.writeFileSync(path.join(base, 'project.godot'), 'config_version=5\n');
    writeBundle(story, host.invoke('narrative', 'quest', input));
    copyClips(story);
    const run = (code, ...args) => {
      const r = spawnSync(godot, ['--headless', '--path', base, ...args], {
        encoding: 'utf8',
        timeout: 60000,
        env: { ...process.env, HOME: base, XDG_DATA_HOME: base, APPDATA: base },
      });
      const log = r.stdout + r.stderr;
      assert.equal(r.status, code, log.slice(-1300));
      assert.doesNotMatch(log, /ERROR:|leaked/);
      return log;
    };
    const check = (code) =>
      JSON.parse(
        run(code, '--script', 'story/check_audio.gd', '--quit-after', '60').match(/^AUDIO_CHECK (.+)$/m)[1],
      );
    run(0, '--import');
    const write = (name, data) => fs.writeFileSync(path.join(story, name + '.json'), JSON.stringify(data));
    const voices = structuredClone(input.voices);
    voices.find((v) => v.event === 'motor').en = 'en/absent.ogg';
    write('voices', voices);
    assert.match(run(0, '--script', script('voice_routes'), '--quit-after', '600'), /VOICE_OK 30/);
    write('en', input.en.slice(1));
    write(
      'sounds',
      input.sounds.map((s) => (s.event === 'thanks' ? { ...s, material: 'steel' } : s)),
    );
    assert.deepEqual(check(4).failures.sort(), [
      'missing subtitle bell/en',
      'motor/en missing:en/absent.ogg',
      'wrong or missing material thanks',
    ]);
    for (const name of ['en', 'sounds', 'voices']) write(name, input[name]);
    assert.deepEqual(check(0).failures, []);
    const importer = path.join(story, 'zh/line.ogg.import');
    const original = fs.readFileSync(importer, 'utf8');
    const changed = Math.floor(fs.statSync(importer).mtimeMs / 1000) + 2;
    fs.writeFileSync(importer, original.replace('loop=false', 'loop=true'));
    assert.ok(check(4).failures.includes('bell/zh reimport:zh/line.ogg'));
    fs.utimesSync(importer, changed, changed);
    run(0, '--import');
    assert.ok(check(4).failures.includes('bell/zh loop:zh/line.ogg'));
    fs.writeFileSync(importer, original);
    assert.ok(check(4).failures.includes('bell/zh reimport:zh/line.ogg'));
    // Godot caches source timestamps in seconds, including rapid edits in CI.
    fs.utimesSync(importer, changed + 2, changed + 2);
    run(0, '--import');
    assert.deepEqual(check(0).failures, []);
  },
);

function fareRecipe() {
  const campaign = voiceRecipe();
  Object.assign(
    campaign.quest.voices.find((v) => v.event === 'shore'),
    { zh: 'mute', en: 'mute' },
  );
  campaign.amountVoices = [
    { event: 'shore', key: 'sail', takes: [{ amount: 6, zh: 'zh/line.ogg', en: 'en/line.ogg' }] },
  ];
  return campaign;
}

test('spoken amounts require both subtitle routes and preserve every posted rate', () => {
  const campaign = fareRecipe();
  const next = (voiceTakes) =>
    host.invoke('narrative', 'reprice', { campaign, version: 3, edits: rates, voiceTakes });
  const take = { event: 'shore', amount: 7, zh: 'mute', en: 'bell.ogg' };
  assert.throws(() => reprice(campaign, 3, rates), /Missing voice take shore at 7/);
  assert.throws(() => next([{ ...take, amount: 6 }]), /Unexpected voice take/);
  assert.throws(() => next([take, take]), /Duplicate voice amount/);
  assert.throws(() => next([{ ...take, en: '../line.ogg' }]));
  const v3 = read(next([take]), 'recipe.json');
  assert.deepEqual(read(next([take]), 'previous.json'), campaign);
  assert.equal(campaign.amountVoices[0].takes.length, 1);
  assert.doesNotThrow(() => reprice(v3, 4, [{ key: 'sail', from: 7, to: 6 }]));
  v3.amountVoices[0].takes.shift();
  assert.throws(() => generate(v3), /Missing voice take shore at 6/);
  campaign.quest.zh.find((r) => r.event === 'shore').subtitle = '价格 {amount:crew}';
  assert.throws(() => generate(campaign), /Expected only amount sail/);
});

test(
  'Godot replays paid and unpaid bilingual takes after a price change and a missing recording',
  { skip: !godot },
  (t) => {
    const base = fs.mkdtempSync(path.resolve(process.env.GA_TEST_DIR || os.tmpdir(), 'ga-takes-'));
    if (!process.env.GA_TEST_DIR) t.after(() => fs.rmSync(base, { recursive: true, force: true }));
    else console.log(base);
    const campaign = fareRecipe();
    const upgrade = host.invoke('narrative', 'reprice', {
      campaign,
      version: 3,
      edits: [rates[2]],
      voiceTakes: [{ event: 'shore', amount: 7, zh: 'mute', en: 'bell.ogg' }],
    });
    fs.writeFileSync(path.join(base, 'project.godot'), 'config_version=5\n');
    for (const dir of ['old', 'missing', 'updated']) {
      const target = path.join(base, dir);
      writeBundle(target, dir === 'old' ? generate(campaign) : upgrade);
      copyClips(target);
    }
    const file = path.join(base, 'missing', 'voices.json');
    const rows = read(upgrade, 'voices.json');
    const shore = rows.find((r) => r.event === 'shore');
    shore.takes[0].en = 'absent.ogg';
    fs.writeFileSync(file, JSON.stringify(rows));
    const run = (status, ...args) => {
      const r = spawnSync(godot, ['--headless', '--path', base, ...args], {
        encoding: 'utf8',
        timeout: 60000,
        env: { ...process.env, HOME: base, XDG_DATA_HOME: base, APPDATA: base },
      });
      const log = r.stdout + r.stderr;
      assert.equal(r.status, status, log.slice(-1400));
      assert.doesNotMatch(log, /ERROR:|leaked/);
      return log;
    };
    run(0, '--import');
    for (const dir of ['old', 'missing', 'updated']) {
      const check = run(dir === 'missing' ? 4 : 0, '--script', dir + '/check_audio.gd', '--quit-after', '50');
      const result = JSON.parse(check.match(/^AUDIO_CHECK (.+)$/m)[1]);
      if (dir === 'missing') assert.deepEqual(result.failures, ['shore/en@6 missing:absent.ogg']);
      if (dir === 'updated')
        assert.deepEqual(
          result.checks.filter((c) => c.channel === 'en' && c.event === 'shore').map((c) => c.amount),
          [6, 7],
        );
      const log = run(0, '--script', script('amount_voice'), '--quit-after', '600', '--', dir);
      assert.ok(log.includes('TAKES_OK ' + dir), log);
      if (dir === 'old') continue;
      const audits = [...log.matchAll(/^LEDGER (.+)$/gm)].map((m) =>
        read(host.invoke('economy', 'replay', JSON.parse(m[1])), 'audit.json'),
      );
      assert.deepEqual(
        audits.map((a) => a.before.closing['Crossing/charge']),
        [0, 6],
      );
      assert.deepEqual(
        audits.map((a) => a.after.closing['Crossing/charge']),
        [-1, 6],
      );
    }
    shore.takes.shift();
    fs.writeFileSync(file, JSON.stringify(rows));
    assert.match(run(4, '--script', 'missing/check_audio.gd', '--quit-after', '50'), /invalid amount takes/);
  },
);

test(
  'independent Godot writers publish one branch or payment and recover interrupted staging',
  { skip: !godot },
  async (t) => {
    const base = fs.mkdtempSync(path.join(process.env.GA_TEST_DIR || os.tmpdir(), 'ga-writers-'));
    if (!process.env.GA_TEST_DIR) t.after(() => fs.rmSync(base, { recursive: true, force: true }));
    const project = path.join(base, 'game');
    const home = path.join(base, 'home');
    fs.mkdirSync(project);
    fs.mkdirSync(home);
    fs.writeFileSync(
      path.join(project, 'project.godot'),
      'config_version=5\n[application]\nconfig/name="' + path.basename(base) + '"\n',
    );
    writeBundle(path.join(project, 'story'), generate(sample('campaign')));
    const { exerciseWriters } = await import('./production/campaign_writers.mjs');
    const result = await exerciseWriters(godot, project, home, 32);
    assert.deepEqual(result, { races: 32, slots: 32, crashRecovery: 'released' });
  },
);

test('CLI campaign runs standalone and resumes both routes without charging twice', { skip: !godot }, (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-story-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const env = { ...process.env, HOME: base, XDG_DATA_HOME: base, APPDATA: base };
  fs.writeFileSync(
    path.join(base, 'project.godot'),
    'config_version=5\n[application]\nconfig/name="' + path.basename(base) + '"\n',
  );
  const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));
  const recipe = fileURLToPath(new URL('../lib/project/production/examples/campaign.json', import.meta.url));
  const generated = spawnSync(
    process.execPath,
    [
      cli,
      'project',
      'invoke',
      '--tool',
      'narrative',
      '--operation',
      'campaign',
      '--input',
      recipe,
      '--out',
      path.join(base, 'story'),
      '--json',
    ],
    { encoding: 'utf8', env },
  );
  assert.equal(generated.status, 0, generated.stderr + generated.stdout);
  assert.equal(JSON.parse(generated.stdout).buildDigest, generate(sample('campaign')).buildDigest);
  const result = spawnSync(
    godot,
    ['--headless', '--path', base, '--script', script('journey_probe'), '--quit-after', '100'],
    { encoding: 'utf8', timeout: 15000, env },
  );
  const log = result.stdout + result.stderr;
  assert.equal(result.status, 0, log);
  assert.doesNotMatch(log, /ERROR:|leaked|crash/);
  assert.match(log, /JOURNEY_OK/);
});
