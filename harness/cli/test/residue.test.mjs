import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { materializeTemplate, templates, templateThemeFiles } from '../../../modes/guided/templates/build.mjs';
import { MAX_TEMPLATE_STRING_SHARE, measureResidue, templateResidue, topicMatch } from '../lib/residue.mjs';
import { loadPackage } from '../../core/runtime.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const ZH_REQUEST = '帮我做一个关于冒泡排序的一个游戏';
const EN_REQUEST = 'Make me a game about bubble sort';

async function template(t) {
  const workspace = await mkdtemp(path.join(tmpdir(), 'ga-residue-'));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  const dir = materializeTemplate('logic-puzzle', path.join(workspace, 'game'), { id: 'bubble-game', title: 'Bubble Sort' });
  const edit = async (file, change) => {
    const full = path.join(dir, file);
    const value = JSON.parse(await readFile(full, 'utf8'));
    await writeFile(full, JSON.stringify(change(value) ?? value, null, 2));
  };
  const rewriteText = (prefix) => Promise.all(['en', 'zh-CN'].map((locale) => edit(`game/i18n/${locale}.json`, (table) =>
    Object.fromEntries(Object.keys(table).map((key) => [key, `${prefix[locale]} ${key}`])))));
  const newCard = () => writeFile(path.join(dir, 'env-card.md'), '# Bubble sort\n\nEach action swaps one adjacent pair.\n');
  const newDocs = async () => {
    await edit('design/knowledge.json', (k) => ({ ...k, note: 'bubble sort rules: adjacent swaps, passes until no swap' }));
    await newCard();
  };
  const newRules = async () => {
    await newDocs();
    await edit('game/data/rules.json', (config) => { config.handmade[0].limit++; });
    execFileSync(process.execPath, ['build-rules.mjs'], { cwd: dir });
  };
  return { dir, edit, rewriteText, newRules, newDocs, check: () => templateResidue(loadPackage(dir)) };
}

test('an untouched template with no request is the template itself', async (t) => {
  const { dir, check } = await template(t);
  assert.equal(JSON.parse(readFileSync(path.join(dir, 'ga.json'), 'utf8')).template, 'logic-puzzle');
  const residue = await check();
  assert.equal(residue.applicable, false);
  assert.deepEqual(residue.problems, []);
});

test('polish requests do not replace the original topic in the residue check', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'ga-polish-residue-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const manifest = { template: 'logic-puzzle', domain: 'equilibrium', knowledgeGoal: 'predict reversible reactions' };
  const polish = '[polish round 1]\nShorten the timer';
  const audit = (userWords) => templateResidue({ root, manifest, requirements: { userWords } });
  assert.equal((await audit(polish)).applicable, false);
  assert.deepEqual((await audit(`Make a game about equilibrium\n\n${polish}`)).problems, []);
  const mismatch = await audit(`Make a game about photosynthesis\n\n${polish}`);
  assert.deepEqual(mismatch.problems, []);
  assert.deepEqual(mismatch.details.topic.terms, ['photosynthesis']);
  assert.ok(mismatch.details.topic.hint);
});

test('a template renamed for a request is still the template', async (t) => {
  const { edit, check } = await template(t);
  await edit('requirements.json', (req) => { req.userWords = ZH_REQUEST; });
  const { applicable, problems, details } = await check();
  assert.equal(applicable, true);
  assert.equal(problems.length, 7, problems.join('\n'));
  for (const location of ['ga.json#/domain', 'ga.json#/knowledgeGoal', 'design/knowledge.json', 'env-card.md',
    'game/data/rules.json', 'game/rules.js']) {
    assert.ok(problems.some((problem) => problem.startsWith(location)), location);
  }
  assert.match(problems[6], /% of the logic-puzzle template's on-screen text is unchanged/);
  const variant = details.themes.find(({ theme }) => theme === 'default');
  assert.ok(variant.stringShare > 0.95);
  assert.ok(variant.copy.some(({ file, pointer }) => file === 'game/i18n/zh-CN.json' && pointer === '/goal'));
});

test('unchanged on-screen text alone marks the template, and only that check catches it', async (t) => {
  const { edit, newRules, check } = await template(t);
  await newRules();
  await edit('requirements.json', (req) => { req.userWords = EN_REQUEST; });
  await edit('ga.json', (manifest) => {
    manifest.domain = 'Bubble sort: adjacent swaps of out-of-order pairs';
    manifest.knowledgeGoal = 'Sort a row in the fewest passes by swapping adjacent out-of-order pairs.';
  });
  const { problems, details } = await check();
  assert.equal(problems.length, 1, problems.join('\n'));
  assert.match(problems[0], /on-screen text is unchanged/);
  // Mutation: below the share limit the same package raises nothing.
  const share = Math.max(...details.themes.map(({ stringShare }) => stringShare));
  assert.ok(share >= MAX_TEMPLATE_STRING_SHARE && share > 0.9, String(share));
});

test('a retained majority of Chinese starter copy fails even when the combined share is below the limit', async (t) => {
  const { dir, edit, rewriteText, newRules, check } = await template(t);
  await newRules();
  await edit('requirements.json', (req) => { req.userWords = ZH_REQUEST; });
  await edit('ga.json', (manifest) => {
    manifest.domain = '冒泡排序';
    manifest.knowledgeGoal = '用相邻交换来排序';
  });
  const file = 'game/i18n/zh-CN.json';
  const starter = JSON.parse(await readFile(path.join(dir, file), 'utf8'));
  await rewriteText({ en: 'Bubble sort', 'zh-CN': '冒泡排序' });
  assert.deepEqual((await check()).problems, []);
  const keep = Object.entries(starter).slice(0, Math.ceil(Object.keys(starter).length * 0.7));
  await edit(file, (table) => Object.assign(table, Object.fromEntries(keep)));
  const { problems, details } = await check();
  const base = details.themes.find(({ theme }) => theme === 'default');
  assert.ok(base.stringShare < MAX_TEMPLATE_STRING_SHARE, base.stringShare);
  assert.ok(base.locales.find(({ locale }) => locale === 'zh-CN').stringShare > MAX_TEMPLATE_STRING_SHARE);
  assert.match(problems.join('\n'), /starter copy for game\/i18n\/zh-CN\.json is unchanged.*game\/i18n\/zh-CN\.json#\/goal/);
});

test('rewriting all prose still fails with unchanged authored and playable rules', async (t) => {
  const { edit, rewriteText, newRules, newDocs, check } = await template(t);
  await edit('requirements.json', (req) => { req.userWords = EN_REQUEST; });
  await edit('ga.json', (manifest) => {
    manifest.domain = 'Bubble sort: adjacent swaps of out-of-order pairs';
    manifest.knowledgeGoal = 'Sort a row in the fewest passes by swapping adjacent out-of-order pairs.';
  });
  await rewriteText({ en: 'Bubble sort', 'zh-CN': '冒泡排序' });
  await newDocs();
  const reskin = await check();
  assert.equal(reskin.problems.length, 2, reskin.problems.join('\n'));
  assert.match(reskin.problems[0], /^game\/data\/rules\.json is unchanged/);
  assert.match(reskin.problems[1], /^game\/rules\.js is unchanged/);
  await edit('game/data/rules.json', (config) => { config.handmade[0].limit++; });
  assert.match((await check()).problems.join('\n'), /^game\/rules\.js is unchanged/);
  await newRules();
  assert.deepEqual((await check()).problems, []);
});

test('topic hints work in Chinese and English without deciding fit', async (t) => {
  const { edit, rewriteText, newRules, check } = await template(t);
  await newRules();
  await rewriteText({ en: 'Tide', 'zh-CN': '潮汐' });
  await edit('ga.json', (manifest) => {
    manifest.domain = 'Lunar tide tables';
    manifest.knowledgeGoal = 'Predict high water from the moon phase.';
  });
  for (const request of [ZH_REQUEST, EN_REQUEST]) {
    await edit('requirements.json', (req) => { req.userWords = request; });
    const { problems, details } = await check();
    assert.deepEqual(problems, [], request);
    assert.deepEqual(details.topic.matched, [], request);
    assert.ok(details.topic.hint, request);
  }
  // Healthy: a bubble-sort game declared in English with Chinese on-screen text passes both requests.
  await rewriteText({ en: 'Bubble sort', 'zh-CN': '冒泡排序' });
  await edit('ga.json', (manifest) => {
    manifest.domain = 'Bubble sort: adjacent swaps of out-of-order pairs';
    manifest.knowledgeGoal = 'Sort a row in the fewest passes by swapping adjacent out-of-order pairs.';
  });
  for (const request of [ZH_REQUEST, EN_REQUEST]) {
    await edit('requirements.json', (req) => { req.userWords = request; });
    const { problems, details } = await check();
    assert.deepEqual(problems, [], request);
    assert.equal(details.topic.hint, null);
    if (request === ZH_REQUEST) assert.ok(details.topic.matches.some(({ field }) => field === 'game/i18n/zh-CN.json#/goal'));
  }
});

test('shipped games share little text with any template and declare the topic they were asked for', () => {
  const baselines = templates.map((family) => [family, templateThemeFiles(family)]);
  // These standalone releases have no Guided brief. Keep independent topic
  // expectations so a missing or unrelated learning goal cannot validate itself.
  const releaseTopics = {
    brushwalk: 'brushwork', garden: 'volume', reef: 'pitch', relay: 'Morse', sky: 'crosswind',
  };
  let highest = 0;
  const catalog = JSON.parse(readFileSync(path.join(root, 'gamehub/catalog.config.json'), 'utf8'));
  for (const name of catalog.firstParty) {
    const dir = path.join(root, 'games', name);
    const pkg = loadPackage(dir);
    for (const [family, themes] of baselines) {
      for (const row of measureResidue(dir, pkg.manifest, themes)) {
        assert.ok(!row.sameDomain && !row.sameGoal, `${name} vs ${family}/${row.theme}`);
        highest = Math.max(highest, row.stringShare);
      }
    }
    assert.ok(pkg.manifest.knowledgeGoal?.trim(), name + ': missing learning goal');
    const request = pkg.requirements ? pkg.requirements.userWords : releaseTopics[name];
    assert.ok(request, name + ': missing topic brief');
    const topic = topicMatch(request, `${pkg.manifest.domain} ${pkg.manifest.knowledgeGoal}`);
    assert.ok(topic.judged && topic.matched.length, `${name}: ${topic.terms.join(', ')}`);
  }
  // Healthy maximum 0.12 (orbit against orbital-puzzle); an untouched template keeps over 0.95.
  assert.ok(highest < MAX_TEMPLATE_STRING_SHARE / 2, String(highest));
});
