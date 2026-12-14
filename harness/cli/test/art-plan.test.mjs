import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildArtPlan } from '../lib/art-plan.mjs';
import { detectTier } from '../lib/art-tiers.mjs';

const machine = (env = {}, online = false) => detectTier(env, {
  which: () => null, platform: 'linux',
  fetch: async (url) => {
    if (!online || url.endsWith('/system_stats')) throw new Error('offline');
    return new Response(null, { status: 200 });
  },
});

function project(t, musts = []) {
  const root = mkdtempSync(path.join(tmpdir(), 'ga-art-plan-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  function write(file, value) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), JSON.stringify(value));
  }
  write('ga.json', { title: 'Dock', i18n: { default: 'zh-CN' } });
  write('design/kickoff.json', { chosen: { domainObject: 'ships', focus: 'tide', musts } });
  write('design/concept-pick.json', { concept: 'harbour' });
  write('design/concept-scores.json', { concepts: [
    { id: 'rejected', title: 'Discarded' },
    { id: 'harbour', title: 'Spring Tide', card: { firstScreenshot: 'a dry slipway', opening: { object: 'skiff', cue: 'waterline' } },
      choiceRationale: { options: [{ move: 'launch', consequence: 'drift' }, { move: 'wait', consequence: 'float' }] } },
  ] });
  write('design/art-bible.json', { medium: 'ochre pencil', camera: 'port side', palette: { sun: '#ffeebb' } });
  write('design/subject.json', { roles: { cargo: { noun: { en: 'crates', 'zh-CN': '木箱' }, visual: { symbol: 'crate' } } } });
  return { root, write };
}

test('offline diorama plan follows selected concept and bound roles, and never mutates authored data', async (t) => {
  const { root, write } = project(t, ['片头视频', '旁白']);
  write('game/diorama/diorama.js', {});
  write('design/art-plan.json', { edited: true });
  const plan = buildArtPlan(root, await machine());
  assert.equal(plan.engine, 'diorama');
  assert.equal(plan.title, 'Spring Tide');
  assert.equal(plan.look.medium, 'ochre pencil');
  const entries = Object.fromEntries(plan.assets.map((a) => [a.id, a]));
  assert.match(entries.keyart.brief, /dry slipway/);
  assert.match(entries.focus.brief, /skiff.*waterline/);
  assert.equal(entries.focus.kind, 'model');
  assert.match(entries.focus.how, /d.prop/);
  assert.match(entries['role-cargo'].brief, /木箱/);
  assert.match(entries['move-2'].brief, /wait.*float/);
  assert.equal(entries.cutscene.kind, 'video');
  assert.match(entries.voice.fallback, /caption/);
  const seen = new Set();
  for (const row of plan.assets) {
    assert.ok(!seen.has(row.id) && row.dependsOn.every((id) => seen.has(id)));
    assert.ok(row.provider === 'engine' && row.bind && row.fallback && row.how);
    seen.add(row.id);
  }
  assert.equal(readFileSync(path.join(root, 'design/art-plan.json'), 'utf8'), '{"edited":true}');
});

test('2D game with a silent brief uses no video, sound or 3D tasks', async (t) => {
  const { root, write } = project(t, ['silent']);
  write('game/index.html', {});
  const plan = buildArtPlan(root, await machine({}, true));
  assert.deepEqual(Object.keys(plan.options).sort(), ['animation', 'image']);
  assert.equal(plan.assets[0].provider, 'family');
  assert.ok(plan.assets.some((a) => a.id === 'backdrop'));
});

test('honour the chosen art line and expose only configured optional generators, without key material', async (t) => {
  const { root, write } = project(t, ['intro cutscene']);
  write('design/art-route.json', { route: 'gen' });
  write('game/assets/three/three.module.js', {});
  const tier = await machine({ OPENAI_API_KEY: 'private-test-value', MESHY_API_KEY: 'private-test-value' }, true);
  const plan = buildArtPlan(root, tier, { videos: [{ id: 'one', ready: true }, { id: 'two', ready: false }] });
  assert.equal(plan.assets[0].provider, 'openai');
  assert.equal(plan.options.model[0].provider, 'polyhaven');
  assert.ok(plan.options.model.some((r) => r.provider === 'meshy' && r.paid));
  assert.deepEqual(plan.options.video.map((r) => r.provider), ['engine', 'one']);
  assert.doesNotMatch(JSON.stringify(plan), /private-test-value/);
});

test('a corrupt or linked project input is never treated as an empty brief', async (t) => {
  const { root } = project(t);
  const tier = await machine();
  writeFileSync(path.join(root, 'design/art-bible.json'), '{');
  assert.throws(() => buildArtPlan(root, tier), /art-bible.json/);
  rmSync(path.join(root, 'design/art-bible.json'));
  symlinkSync(path.join(root, 'ga.json'), path.join(root, 'design/art-bible.json'));
  assert.throws(() => buildArtPlan(root, tier), /regular package file/);
});

test('configured image, video and critique routes keep approval and offline alternatives', async (t) => {
  const { root, write } = project(t, ['HappyWan']);
  write('design/art-route.json', { route: 'gen' });
  const env = { GEMINI_API_KEY: 'private-example', MINIMAX_API_KEY: 'private-example',
    DASHSCOPE_API_KEY: 'private-example', DASHSCOPE_WORKSPACE_ID: 'workspace' };
  const { videoProviders } = await import('../lib/video-gen.mjs');
  const plan = buildArtPlan(root, await machine(env, true), { videos: videoProviders(env) });
  assert.match(plan.options.image[0].how, /--provider nano-banana-3/);
  assert.ok(plan.options.video.some(o => o.provider === 'happywan' && o.paid));
  assert.equal(plan.options.video[0].provider, 'engine');
  assert.ok(plan.review.some(s => s.includes('minimax-m4')));
  assert.doesNotMatch(JSON.stringify(plan), /private-example/);
});

test('code 3D plans prefer local geometry and expose installed Blender as optional', async t => {
  const { root, write } = project(t);
  write('game/assets/three/three.module.js', {});
  write('game/three/optics.js', {});
  write('design/art-route.json', { route: 'code' });
  const tier = await machine({}, true);
  assert.ok(!buildArtPlan(root, tier).options.model.some(o => o.provider === 'blender'));
  tier.facts.clis.blender = '/test/blender';
  const { options } = buildArtPlan(root, tier);
  assert.equal(options.model[0].provider, 'engine');
  assert.match(options.model[0].how, /turnedProfile/);
  assert.match(options.model.find(o => o.provider === 'blender').how, /ga assets blender/);
});
