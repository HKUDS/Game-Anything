import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkContent, serveEditor } from '../lib/editor/index.mjs';
import { openBrowser } from '../../core/runtime.mjs';

const fixture = new URL('./fixtures/editor-yard/', import.meta.url);
const levels = 'design/levels.json';
const city = 'game/data/content.json';
const strategy = 'game/data/content/strategy.json';
const runtimeInput = 'game/data/rules.json';
const bundle = 'game/compiled.mjs';
const compiler = 'compile.mjs';
const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));

async function start(t, options, prepare) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ga-editor-test-'));
  await cp(fixture, root, { recursive: true });
  t.after(() => rm(root, { recursive: true, force: true }));
  await prepare?.(root);
  const editor = await serveEditor(root, options);
  t.after(() => editor.close());
  const get = () => fetch(editor.base + '/api/workspace').then((response) => response.json());
  const read = (id) => readFile(path.join(root, id), 'utf8');
  async function post(route, draft, origin = editor.base) {
    const response = await fetch(editor.base + '/api/' + route, {
      method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify(draft),
    });
    return { status: response.status, result: await response.json() };
  }
  const state = await get();
  const document = (id) => state.documents.find((doc) => doc.id === id);
  return { root, editor, state, document, get, post, read };
}

const change = (doc, edit) => {
  const data = JSON.parse(doc.text);
  edit(data);
  return { id: doc.id, revision: doc.revision, text: JSON.stringify(data, null, 2) + '\n' };
};

test('editor loads and validates levels and content packs with the same check as agents', async (t) => {
  const { root, state, document, post, read } = await start(t);
  assert.deepEqual(state.documents.map(({ id }) => id), [levels, city, strategy]);
  const initialReport = await checkContent(root);
  assert.equal(initialReport.ok, true);
  assert.equal(initialReport.scope, 'document-validation');
  assert.deepEqual(initialReport.files.map(({ id, problems }) => ({ id, problems })),
    [levels, city, strategy].map((id) => ({ id, problems: [] })));
  assert.equal(initialReport.files[0].scope, 'design-only');

  const invalidLevels = change(document(levels), (data) => {
    data.beats[0].intendedDifficulty = 6;
    data.mortalityCohorts = [];
  });
  const initialLevels = await read(levels);
  const blocked = await post('save', invalidLevels);
  assert.equal(blocked.status, 422);
  assert.match(blocked.result.problems.join('\n'), /cannot combine turnPressure and mortalityCohorts/);
  assert.match(blocked.result.problems.join('\n'), /intendedDifficulty must be ≤ 5/);
  assert.equal(await read(levels), initialLevels);
  const unmeasurable = await post('difficulty', invalidLevels);
  assert.equal(unmeasurable.status, 422);
  assert.match(unmeasurable.result.error, /Fix level validation errors/);

  const dangling = change(document(city), (data) => { data.hazards[0].tiles = ['unknown']; });
  assert.match((await post('inspect', dangling)).result.problems.join('\n'), /references unknown terrainTiles ID unknown/);

  const invalidCity = change(document(city), (data) => {
    data.policies.push({ ...data.policies[0], id: 'costly', cost: data.policies[0].cost + 1 });
    data.terrainTiles.push({ ...data.terrainTiles[0], id: 'island', x: 99 });
  });
  const inspected = await post('inspect', invalidCity);
  assert.equal(inspected.status, 200);
  assert.equal(inspected.result.ok, false);
  for (const expected of [/island is unreachable/, /costly is dominated by levee/]) {
    assert.match(inspected.result.problems.join('\n'), expected);
  }

  const invalidStrategy = change(document(strategy), (data) => {
    data.techs.find((row) => row.id === 'weights').requires = ['provincial-office'];
  });
  const cyclic = await post('inspect', invalidStrategy);
  assert.match(cyclic.result.problems.join('\n'), /dependency cycle/);

  await writeFile(path.join(root, city), invalidCity.text);
  const checked = await checkContent(root);
  assert.equal(checked.ok, false);
  assert.deepEqual(checked.files.find(({ id }) => id === city).problems, inspected.result.problems);
});

test('editor applies the current level schema to both legacy and declared full campaigns', async (t) => {
  const { document, post } = await start(t);
  const healthy = change(document(levels), (data) => {
    data.sessionMinutes = 17;
    data.structure = { id: 'city-builder', version: 1, sha256: 'a'.repeat(64) };
    while (data.beats.length < 8) {
      data.beats.push({ ...data.beats.at(-1), id: 'beat-' + data.beats.length });
    }
  });
  const valid = await post('inspect', healthy);
  assert.equal(valid.result.ok, true, valid.result.problems.join('\n'));

  const bad = change(healthy, (data) => {
    data.sessionMinutes = 14;
    data.beats.push(...Array.from({ length: 5 }, (_, i) => ({ ...data.beats.at(-1), id: 'extra-' + i })));
    data.structure.sha256 = 'no digest';
    data.structure.unexpected = true;
  });
  const invalid = await post('inspect', bad);
  assert.equal(invalid.result.ok, false);
  for (const expected of [/sessionMinutes must be ≥ 15/, /beats allows at most 12/, /sha256 must match/, /unexpected is not allowed/]) {
    assert.match(invalid.result.problems.join('\n'), expected);
  }
});

async function prepareRuntime(root, { declared = true } = {}) {
  const put = (id, text) => writeFile(path.join(root, id), text);
  const manifest = JSON.parse(await readFile(path.join(root, 'ga.json'), 'utf8'));
  manifest.title = 'XXX';
  manifest.editor = { contentPacks: [] };
  if (declared) {
    manifest.editor.runtimeContent = {
      inputs: [runtimeInput], compiler, artifacts: [bundle],
      witness: { action: 'haul', feedback: 'output', seed: 1000 },
    };
  }
  await put('ga.json', JSON.stringify(manifest, null, 2) + '\n');
  await put(runtimeInput, '{"gain":2}\n');
  await put(compiler, `import fs from 'node:fs';
const input = new URL('./${runtimeInput}', import.meta.url);
const output = new URL('./${bundle}', import.meta.url);
const { gain } = JSON.parse(fs.readFileSync(input, 'utf8'));
if (!Number.isSafeInteger(gain) || gain < 1) throw new Error('gain must be a positive integer');
const expected = 'export const gain = ' + gain + ';\\n';
if (process.argv.includes('--check')) {
  if (fs.readFileSync(output, 'utf8') !== expected) throw new Error('compiled.mjs differs from authored gain');
} else fs.writeFileSync(output, expected);
`);
  await put('game/index.html', `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>XXX</title><style>
  html { background: #f5ebd9; color: #292517; font: 16px system-ui, sans-serif; }
  main { padding: 16px; } button { font: inherit; padding: 6px 12px; } output { margin-inline-start: 10px; }
</style><main data-ga-world>
<h1>XXX</h1><button data-ga-action="haul">Haul</button><output>Reserve 0</output>
</main><script type="module" src="./runtime.mjs"></script></html>
`);
  await put('game/runtime.mjs', `import { gain } from './compiled.mjs';
const zh = new URLSearchParams(location.search).get('lang') === 'zh-CN';
document.documentElement.lang = zh ? 'zh-CN' : 'en';
const choice = document.querySelector('button');
const output = document.querySelector('output');
const label = zh ? '储备 ' : 'Reserve ';
choice.textContent = zh ? '运货' : 'Haul';
output.textContent = label + '0';
let reserve = 0;
window.__GA__ = { state: () => ({ reserve }) };
choice.onclick = () => {
  reserve += gain;
  const delivered = reserve >= 8 ? (zh ? '货物已送达 · ' : 'Cargo delivered · ') : '';
  output.textContent = delivered + label + reserve;
};
`);
  await put(bundle, 'export const gain = 2;\n');
}

function contentCLI(root) {
  const result = spawnSync(process.execPath, [cli, 'content', 'check', root, '--json'], { encoding: 'utf8' });
  assert.ifError(result.error);
  assert.doesNotThrow(() => JSON.parse(result.stdout), result.stderr);
  return { status: result.status, report: JSON.parse(result.stdout) };
}

test('content check validates declared runtime inputs and rejects a stale bundle without rebuilding', async (t) => {
  const { root, read, get, state } = await start(t, {}, (dir) => prepareRuntime(dir));
  const fresh = contentCLI(root);
  assert.equal(fresh.status, 0);
  assert.deepEqual(state.runtimeCheck.problems, []);
  assert.deepEqual(fresh.report.files.map(({ id, scope }) => [id, scope]), [
    [levels, 'design-only'], [runtimeInput, 'runtime'], [compiler + ' --check', 'runtime-check'],
  ]);
  const oldBundle = await read(bundle);
  await writeFile(path.join(root, runtimeInput), '{"gain":4}\n');
  const stale = contentCLI(root);
  assert.equal(stale.status, 1);
  assert.match(stale.report.files.at(-1).problems.join('\n'), /compiled.mjs differs from authored gain/);
  assert.deepEqual((await get()).runtimeCheck, stale.report.files.at(-1));
  assert.equal(await read(bundle), oldBundle);

  await writeFile(path.join(root, compiler), "import fs from 'node:fs'; fs.writeFileSync('game/compiled.mjs', 'rewritten');");
  const writer = contentCLI(root);
  assert.equal(writer.status, 1);
  assert.match(writer.report.files.at(-1).problems.join('\n'), /Access to this API has been restricted|Permission denied/);
  assert.equal(await read(bundle), oldBundle);
});

test('undeclared rules have a reason and legacy plan-only verification still succeeds', async (t) => {
  const { root, post, document } = await start(t, {}, (dir) => prepareRuntime(dir, { declared: false }));
  const legacy = contentCLI(root);
  assert.equal(legacy.status, 0);
  assert.equal(legacy.report.scope, 'design-only');
  assert.equal(legacy.report.files[0].scope, 'design-only');
  assert.equal(legacy.report.files[1].scope, 'unsupported');
  assert.match(legacy.report.files[1].reason, /Declare this file/);
  assert.equal((await post('save', change(document(runtimeInput), (data) => { data.gain = 5; }))).status, 422);
});

test('a generated JSON artifact stays read-only when also listed as a legacy content pack', async (t) => {
  const { post, document } = await start(t, {}, async (dir) => {
    await prepareRuntime(dir);
    const file = path.join(dir, 'ga.json');
    const manifest = JSON.parse(await readFile(file, 'utf8'));
    manifest.editor.contentPacks.push(city);
    manifest.editor.runtimeContent.artifacts.push(city);
    await writeFile(file, JSON.stringify(manifest));
  });
  assert.equal(document(city).scope, 'unsupported');
  assert.match(document(city).reason, /Edit the authored input/);
  assert.equal((await post('save', { ...document(city), text: document(city).text + '\n' })).status, 422);
});

test('browser tests the compiled draft in isolation and saves exactly the tested source revision', async (t) => {
  const browser = await openBrowser();
  t.after(() => browser.close());
  const { root, editor, state, document, post, read } = await start(t, { browser }, (dir) => prepareRuntime(dir));
  const edit = change(document(runtimeInput), (data) => { data.gain = 4; });
  const original = await read(runtimeInput);
  assert.equal((await post('save', edit)).status, 422);

  const evidence = process.env.GA_EDITOR_EVIDENCE_DIR;
  if (evidence) await mkdir(evidence, { recursive: true });
  let page;
  for (const [device, viewport] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]]) {
    for (const lang of ['en', 'zh-CN']) {
      const current = await browser.newPage({ viewport, hasTouch: device === 'phone', isMobile: device === 'phone' });
      await current.goto(editor.base + '/?lang=' + lang);
      await current.getByRole('button', { name: 'rules.json', exact: true }).click();
      await current.frameLocator('#world').locator('h1').waitFor();
      assert.equal(await current.evaluate(() => document.documentElement.scrollWidth === innerWidth), true);
      if (evidence) {
        await current.getByText(lang === 'en' ? 'You can play this build here.' : '可以在此试玩当前版本。').waitFor();
        await current.screenshot({ path: path.join(evidence, device + '-' + lang + '-opening.png') });
      }
      if (device === 'desktop' && lang === 'en') page = current;
      else await current.close();
    }
  }
  await page.locator('#document-text').fill(edit.text);
  const [response] = await Promise.all([
    page.waitForResponse((result) => result.url().includes('/api/test-draft'), { timeout: 30_000 }),
    page.getByRole('button', { name: 'Test draft' }).click(),
  ]);
  const tested = await response.json();
  assert.equal(response.status(), 200, JSON.stringify(tested));
  assert.deepEqual(tested.evidence, { action: 'haul', before: 'Reserve 2', after: 'Reserve 4' });
  assert.notEqual(new URL(tested.previewUrl).origin, new URL(state.previewUrl).origin);
  assert.notEqual(new URL(tested.previewUrl).origin, editor.base);
  assert.equal((await fetch(new URL('../ga.json', tested.previewUrl))).status, 404);
  const world = page.frameLocator('#world');
  await page.getByText('Playing your draft').waitFor();
  await world.getByRole('button', { name: 'Haul' }).click();
  assert.equal(await world.locator('output').innerText(), 'Reserve 4');
  if (evidence) await page.screenshot({ path: path.join(evidence, 'desktop-en-mid-play.png') });
  await world.getByRole('button', { name: 'Haul' }).click();
  assert.equal(await world.locator('output').innerText(), 'Cargo delivered · Reserve 8');
  if (evidence) await page.screenshot({ path: path.join(evidence, 'desktop-en-result.png') });
  assert.equal(await read(runtimeInput), original);
  assert.equal((await post('save', { ...edit, text: edit.text + '\n' })).status, 422);

  const baseJS = await read('game/runtime.mjs');
  await writeFile(path.join(root, 'game/runtime.mjs'), baseJS + '\n');
  assert.equal((await post('save', edit)).status, 409);
  await writeFile(path.join(root, 'game/runtime.mjs'), baseJS);
  await page.getByRole('button', { name: 'Review changes' }).click();
  const [saveResponse] = await Promise.all([
    page.waitForResponse((result) => result.url().includes('/api/save')),
    page.getByRole('button', { name: 'Save file' }).click(),
  ]);
  assert.equal(saveResponse.status(), 200);
  assert.equal((await saveResponse.json()).revision, createHash('sha256').update(edit.text).digest('hex'));
  assert.equal(await read(runtimeInput), edit.text);
  assert.equal(await read(bundle), 'export const gain = 2;\n');
  assert.equal(contentCLI(root).status, 1);
  const rebuilt = spawnSync(process.execPath, [path.join(root, compiler)], { encoding: 'utf8' });
  assert.equal(rebuilt.status, 0, rebuilt.stderr);
  assert.equal(contentCLI(root).status, 0);
  await page.getByRole('button', { name: 'Reload game' }).click();
  await world.getByRole('button', { name: 'Haul' }).click();
  assert.equal(await world.locator('output').innerText(), 'Reserve 4');
});

test('a live choice that changes state but ignores the compiled draft earns no save receipt', async (t) => {
  const { root, document, post, read } = await start(t, {}, async (dir) => {
    await prepareRuntime(dir);
    const runtime = path.join(dir, 'game/runtime.mjs');
    await writeFile(runtime, (await readFile(runtime, 'utf8')).replace('reserve += gain', 'reserve += 2'));
  });
  assert.equal(contentCLI(root).status, 0);
  const edit = change(document(runtimeInput), (data) => { data.gain = 5; });
  const tested = await post('test-draft', edit);
  assert.equal(tested.status, 422);
  assert.match(tested.result.problems.join('\n'), /same visible rule effect/);
  assert.equal(tested.result.previewUrl, undefined);
  assert.equal((await post('save', edit)).status, 422);
  assert.equal(await read(runtimeInput), '{"gain":2}\n');
});

test('a paint-only response to the declared choice fails the draft state check', async (t) => {
  const { document, post } = await start(t, {}, async (dir) => {
    await prepareRuntime(dir);
    const runtime = path.join(dir, 'game/runtime.mjs');
    const source = await readFile(runtime, 'utf8');
    await writeFile(runtime, source.replace('state: () => ({ reserve })', 'state: () => ({ gain })'));
  });
  const edit = change(document(runtimeInput), (data) => { data.gain = 5; });
  const tested = await post('test-draft', edit);
  assert.equal(tested.status, 422);
  assert.match(tested.result.problems.join('\n'), /Choice "haul" did not change game state/);
  assert.equal((await post('save', edit)).status, 422);
});

test('editor reviews and atomically saves an exact draft, rejecting stale or unowned writes', async (t) => {
  const { root, state, document, get, post, read } = await start(t);
  const doc = document(levels);
  const edit = { ...doc, text: doc.text.replace('Supply the suburbs.', 'Supply the breakwater.') };
  const disk = await read(levels);
  const { result: before } = await post('inspect', edit);
  assert.equal(before.ok, true);
  assert.match(before.diff, /^--- a\/design\/levels\.json\n\+\+\+ b\/design\/levels\.json/m);
  assert.match(before.diff, /^-.*Supply the suburbs\./m);
  assert.match(before.diff, /^\+.*Supply the breakwater\./m);
  assert.equal(await read(levels), disk);

  assert.equal((await post('save', edit, new URL(state.previewUrl).origin)).status, 403);
  assert.equal((await post('save', { ...edit, id: 'design/../ga.json' })).status, 404);
  const saved = await post('save', edit);
  assert.equal(saved.status, 200);
  assert.equal(saved.result.diff, before.diff);
  assert.equal(await read(levels), edit.text);
  assert.notEqual(saved.result.revision, doc.revision);
  assert.equal((await post('save', edit)).status, 409);

  const current = (await get()).documents[0];
  await writeFile(path.join(root, levels), current.text + '\n');
  assert.equal((await post('save', { ...current, text: disk })).status, 409);
  assert.equal(await read(levels), current.text + '\n');

  await rm(path.join(root, city));
  await symlink(path.join(root, strategy), path.join(root, city));
  const sibling = await read(strategy);
  const rejected = await post('save', { ...document(city), text: document(city).text + '\n' });
  assert.ok(rejected.status >= 400);
  assert.equal(await read(strategy), sibling);
});

test('browser edits difficulty and places a tile in the running game before diff and save', async (t) => {
  const browser = await openBrowser();
  t.after(() => browser.close());
  const { editor, read } = await start(t, { browser });
  const page = await browser.newPage({ viewport: { width: 1320, height: 960 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(editor.base);
  const getText = (selector) => page.locator(selector).innerText();
  const campaign = page.locator('#tables');
  await campaign.selectOption('checkpoints');
  await page.locator('#records').selectOption('1');
  const band = page.getByRole('spinbutton', { name: 'Difficulty band', exact: true });
  await band.fill('4');
  await band.press('Tab');
  assert.match(await getText('#curve-data'), /Band 4/);

  const levelBefore = await read(levels);
  const [response] = await Promise.all([
    page.waitForResponse((res) => res.url() === editor.base + '/api/difficulty', { timeout: 60_000 }),
    page.getByRole('button', { name: 'Measure draft' }).click(),
  ]);
  const verdict = await response.json();
  assert.equal(response.status(), 200, verdict.error);
  assert.equal(verdict.status, 'PASS', verdict.summary);
  await page.waitForFunction(() => !document.getElementById('measure').disabled);
  assert.match(await getText('#curve-status'), /^PASS/);
  assert.match(await getText('#curve-data'), /30% \(12 entries\)/);
  assert.equal(await read(levels), levelBefore);

  const world = page.frameLocator('#world');
  await world.getByRole('button', { name: 'Haul freight' }).click();
  assert.match(await world.locator('output').innerText(), /Turn 1/);
  await page.getByRole('button', { name: 'content.json', exact: true }).click();
  await campaign.selectOption('terrainTiles');
  await page.getByRole('button', { name: 'Place', exact: true }).click();
  const canvas = world.locator('canvas[data-editor-picking]');
  await canvas.waitFor();
  const { width, height } = await canvas.evaluate((element) => element.getBoundingClientRect().toJSON());
  // Centre of game tile (1, 1), accounting for the CSS-scaled canvas.
  await canvas.click({ position: { x: width * 249 / 600, y: height * 212 / 310 } });
  await page.waitForFunction(() => document.querySelector('#fields input[type=number]').value === '1');
  assert.equal(await page.getByLabel('X', { exact: true }).inputValue(), '1');
  assert.equal(await page.getByLabel('Y', { exact: true }).inputValue(), '1');
  assert.equal(JSON.parse(await read(city)).terrainTiles[0].x, 0);

  await page.getByRole('button', { name: 'Review changes' }).click();
  assert.match(await getText('#diff'), /^\+\s+"x": 1,/m);
  await page.getByRole('button', { name: 'Save file' }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  const saved = JSON.parse(await read(city)).terrainTiles[0];
  assert.deepEqual([saved.x, saved.y], [1, 1]);
  assert.deepEqual(errors, []);
});
