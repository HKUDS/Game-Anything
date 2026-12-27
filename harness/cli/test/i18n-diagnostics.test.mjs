import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { localizationDiagnostics, pseudoLocaleTable, tableProblems } from '../lib/i18n.mjs';
import { i18n } from './i18n-fixture.mjs';

function tables(t, translations, glossary) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'ga-locale-tables-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const i18n = { locales: Object.keys(translations), default: 'en', dir: 'strings' };
  mkdirSync(path.join(root, 'strings'));
  for (const [lang, table] of Object.entries(translations)) {
    writeFileSync(path.join(root, 'strings', `${lang}.json`), JSON.stringify(table));
  }
  if (glossary) {
    i18n.glossary = 'glossary.json';
    writeFileSync(path.join(root, i18n.glossary), JSON.stringify(glossary));
  }
  return { root, manifest: { i18n }, path: (...parts) => path.join(root, ...parts) };
}

test('pseudo-locale expands strings without changing the table shape or runtime tokens', () => {
  const base = JSON.parse('{"entries":[{"line":"<b>{name}</b> caught {{fish.count}} &amp; ran."}, "{amount}", "12 + 4", 42, true, null], "__proto__":"Prototype"}');
  const pseudo = pseudoLocaleTable(base);
  assert.deepEqual(Object.keys(pseudo), Object.keys(base));
  assert.match(pseudo.entries[0].line, /^⟦<b>\{name\}<\/b> çáüghtː+ \{\{fish.count\}\} &amp; ráñː+\.⟧$/u);
  assert.ok(pseudo.entries[0].line.length > base.entries[0].line.length);
  assert.deepEqual(pseudo.entries.slice(1), base.entries.slice(1));
  assert.match(pseudo.__proto__, /^⟦/u);
  assert.equal(base.__proto__, 'Prototype');
});

test('pseudo-locale preserves angle brackets inside quoted HTML attributes', () => {
  for (const tag of ['<span title="x > y" class="hint">', "<span title='x < y' class='hint'>"]) {
    assert.equal(pseudoLocaleTable(`${tag}Go {count}</span>`), `⟦${tag}Gôː {count}</span>⟧`);
  }
});

test('untranslated diagnostics find same-key copies and Latin-only Chinese copy, with narrow shared exceptions', (t) => {
  const pkg = tables(t, {
    en: { caption: ['Reel it in', 'Shop now'], model: 'ZX-90 Pro', numbers: '100', value: '{score}' },
    'zh-CN': { caption: [' Ｒｅｅｌ   it in ', 'Still in English'], model: 'ZX-90 Pro', numbers: '100', value: '{score}' },
    fr: { caption: ['Ramenez la ligne', 'Shop now'], model: 'R90 Pro', numbers: '100', value: '{score}' },
  }, { shared: { '/model': { locales: ['en', 'zh-CN'], reason: 'Manufacturer model name' } } });
  assert.deepEqual(tableProblems(pkg), []);
  assert.deepEqual(localizationDiagnostics(pkg).untranslated, [
    { kind: 'identical', key: '/caption/0', locales: ['en', 'zh-CN'] },
    { kind: 'identical', key: '/caption/1', locales: ['en', 'fr'] },
    { kind: 'latin-only', key: '/caption/0', locales: ['zh-CN'] },
    { kind: 'latin-only', key: '/caption/1', locales: ['zh-CN'] },
  ]);
});

test('glossary validates declared keys, inflections, word boundaries and forbidden forms', (t) => {
  const pkg = tables(t, {
    en: { 'gear/name~': ['Floats', 'Floating free', 'Float or bobber'], caption: 'No term needed here' },
    'zh-CN': { 'gear/name~': ['浮漂', '盯住浮漂', '鱼漂'], caption: '不用术语' },
  }, { terms: { float: {
    keys: ['/gear~1name~0/0', '/gear~1name~0/1', '/gear~1name~0/2', '/missing'],
    locales: { en: { preferred: 'float', variants: ['floats'], avoid: ['bobber'] }, 'zh-CN': { preferred: '浮漂', avoid: ['鱼漂'] } },
  } } });
  const { glossary } = localizationDiagnostics(pkg);
  assert.equal(glossary.findings.length, 5);
  assert.ok(glossary.findings.some(({ lang, key }) => lang === 'en' && key === '/gear~1name~0/1'));
  assert.ok(glossary.findings.some(({ lang, message }) => lang === 'en' && message.includes('Found “bobber”')));
  assert.ok(glossary.findings.some(({ lang, message }) => lang === 'zh-CN' && message.includes('Found “鱼漂”')));
  assert.equal(glossary.findings.filter(({ key }) => key === '/missing').length, 2);
  assert.deepEqual(tableProblems(pkg), []);
  pkg.manifest.i18n.glossary = '../glossary.json';
  assert.match(localizationDiagnostics(pkg).glossary.findings[0].message, /package-relative/);
});

test('reading hints use distinct locale measures and leave short labels ungraded', (t) => {
  const pkg = tables(t, {
    en: { short: 'Reel in', long: 'Uncharacteristically '.repeat(26), token: '{a.b}' },
    'zh-CN': { short: '收线', long: '先把手头这批货放上架，再看看冷柜里还剩多少牛奶。'.repeat(2).replace('。', '，'), token: '{a.b}' },
    fr: { short: 'Ramenez', long: 'Les poissons sont ici.', token: '{a.b}' },
  });
  const { reading } = localizationDiagnostics(pkg);
  assert.deepEqual(reading.en.findings.map(({ key }) => key), ['/long']);
  assert.equal(reading.en.longest, 26);
  assert.ok(reading.en.maxScore > 9);
  assert.deepEqual(reading['zh-CN'].findings.map(({ key }) => key), ['/long']);
  assert.ok(reading['zh-CN'].longest > 40);
  assert.match(reading['zh-CN'].metric, /Han characters/);
  assert.equal(reading.fr.longest, 4);
  assert.equal(reading.fr.metric, null);
  assert.equal(reading.fr.maxScore, null);
});

function decidingFixture(root, { locales = ['zh-CN'], mutation = null, register = true } = {}) {
  const manifestFile = path.join(root, 'ga.json');
  const manifest = JSON.parse(readFileSync(manifestFile));
  manifest.platforms = ['desktop'];
  manifest.i18n = { locales, default: locales[0], glossary: 'game/glossary.json' };
  if (register) manifest.i18n.decidingTerms = ['co2', 'halfRatio'];
  writeFileSync(manifestFile, JSON.stringify(manifest));

  const forms = {
    en: { preferred: 'carbon dioxide', avoid: ['oxygen'], short: ['CO₂'], units: ['ppm'] },
    fr: { preferred: 'dioxyde de carbone', avoid: ['oxygène'], short: ['CO₂'], units: ['ppm'] },
    'zh-CN': { preferred: '二氧化碳', avoid: ['氧气'], short: ['气'], units: ['ppm'] },
  };
  if (mutation === 'unit-case') forms.fr.units = ['mg'];
  const info = {
    en: { intro: 'Carbon dioxide builds up here.', hud: 'Day {day} · Reserve {grain} · Plot {field} · {status}' },
    fr: { intro: 'Le dioxyde de carbone s’accumule ici.', hud: 'Jour {day} · Réserve {grain} · Champ {field} · {status}' },
    'zh-CN': { intro: '这里会积聚二氧化碳。', hud: '第 {day} 天 · 粮 {grain} · 田 {field} · {status}' },
  };
  for (const lang of locales) {
    const file = path.join(root, 'game/i18n', `${lang}.json`);
    const table = lang === 'fr'
      ? { act: { rest: 'Repos', plant: 'Semer', harvest: 'Récolter' }, status: { playing: 'En cours', won: 'Récolte', lost: 'Pénurie' } }
      : JSON.parse(readFileSync(file));
    const { preferred, short, units } = forms[lang];
    writeFileSync(file, JSON.stringify({ ...table, ...info[lang], co2: preferred, short: short[0], half: '½', amount: `{level} ${units[0]}` }));
  }
  writeFileSync(path.join(root, manifest.i18n.glossary), JSON.stringify({ terms: {
    co2: { keys: ['/co2'], replay: { object: 'scrubber', variable: 'level' }, locales: forms },
    halfRatio: { keys: ['/half'], replay: { object: 'split' }, locales: Object.fromEntries(locales.map((lang) => [lang, { preferred: '½' }])) },
  } }));
  const html = path.join(root, manifest.entry);
  const code = readFileSync(html, 'utf8')
    .replace('<script>', '<script type="module">')
    .replace("const LANG = (P.get('lang')||'zh-CN');", `const LANG = P.get('lang') || ${JSON.stringify(locales[0])};`)
    .replace(/^const TABLES = .*;$/mu, 'const TABLES = { [LANG]: await (await fetch(`./i18n/${LANG}.json`)).json() };')
    .replace('<div id="hud"></div>', `<div id="hud"></div>
      <div style="position:absolute;top:90px;left:18px">
        <p id="scrubber" data-ga-term="co2" data-ga-world-object="scrubber"></p>
        <p data-ga-term="halfRatio" data-ga-world-object="split"></p>
        <div id="meter" data-ga-term="co2" role="group">
          <span id="short"></span> <span data-ga-term-value="level"></span>
        </div>
      </div>`)
    .replace("  document.getElementById('acts').innerHTML", `  {
    const variant = ${JSON.stringify(mutation)};
    const scrubber = document.getElementById('scrubber');
    const meter = document.getElementById('meter');
    scrubber.hidden = S.day !== 0;
    scrubber.innerHTML = variant === 'oxygen' ? '这里会积聚氧气。' : T('intro').replace('二氧化碳', '二氧化<em>碳</em>');
    if (variant === 'wrong-object') scrubber.dataset.gaWorldObject = 'fan';
    if (variant === 'disabled') scrubber.setAttribute('aria-disabled', 'true');
    document.querySelector('[data-ga-term="halfRatio"]').textContent = T('half');
    meter.hidden = S.day < 5 || S.day >= 10;
    if (variant !== 'unnamed') meter.setAttribute('aria-label', T('co2'));
    document.getElementById('short').textContent = T('short');
    const level = new Intl.NumberFormat(LANG).format(1234.5 + S.day);
    let amount = T('amount', { level });
    if (LANG === 'fr' && variant === 'no-unit') amount = level;
    if (LANG === 'fr' && variant === 'unit-case' && S.day === 6) amount = amount.replace('mg', 'Mg');
    meter.querySelector('[data-ga-term-value]').textContent = amount;
  }
  document.getElementById('acts').innerHTML`);
  writeFileSync(html, code);
}

test('a standalone locale binds the term to its object before shortening it and keeps the full accessible name', (t) => {
  const report = i18n(t, 'i18n-good', decidingFixture);
  assert.equal(report.status, 'PASS', report.summary);
  const concepts = report.details.decidingTerms.samples['1001/informed/desktop/zh-CN'];
  assert.deepEqual(concepts.co2.introduction, { step: 0, object: 'scrubber', text: '这里会积聚二氧化碳。' });
  assert.equal(concepts.co2.shortForm.step, 5);
  assert.equal(concepts.co2.shortForm.text, '气');
  assert.equal(concepts.co2.shortForm.name, '二氧化碳');
  assert.equal(concepts.halfRatio.introduction.text, '½');
});

test('declared glossary errors are hard while an unselected concept stays advisory', (t) => {
  const pkg = tables(t, { en: { lab: 'oxygen' } }, { terms: {
    co2: { keys: ['/lab'], replay: { object: 'scrubber' }, locales: { en: { preferred: 'carbon dioxide', avoid: ['oxygen'] } } },
  } });
  assert.equal(localizationDiagnostics(pkg).glossary.findings[0].hard, undefined);
  pkg.manifest.i18n.decidingTerms = ['co2', 'unregistered'];
  const { findings } = localizationDiagnostics(pkg).glossary;
  assert.ok(findings.some(({ term, hard }) => term === 'unregistered' && hard));
  assert.ok(findings.some(({ term, hard, key }) => term === 'co2' && hard && key === '/lab'));
});

test('a rendering-only forbidden term fails even with healthy tables and the same ending', (t) => {
  const mutation = 'oxygen';
  const prior = i18n(t, 'i18n-good', (root) => decidingFixture(root, { mutation, register: false }));
  const report = i18n(t, 'i18n-good', (root) => decidingFixture(root, { mutation }));
  assert.equal(prior.status, 'PASS', prior.summary);
  assert.equal(report.status, 'FAIL');
  assert.deepEqual(report.details.diagnostics.glossary.findings, []);
  const key = '1001/informed/desktop/zh-CN';
  assert.deepEqual(report.details.samples[key].shots, prior.details.samples[key].shots);
  assert.ok(report.details.decidingTerms.problems.some(({ sample, message, step }) =>
    sample === key && step === 0 && /forbidden form.*氧气/u.test(message)));
});

for (const [mutation, expected] of [
  ['wrong-object', /short form needs an earlier introduction/u],
  ['unnamed', /short form needs .* a full accessible name/u],
  ['disabled', /bound term or value is disabled/u],
]) {
  test(`declaring a deciding term rejects the ${mutation} rendering`, (t) => {
    const report = i18n(t, 'i18n-good', (root) => decidingFixture(root, { mutation }));
    assert.equal(report.status, 'FAIL');
    assert.match(report.details.decidingTerms.problems.map(({ message }) => message).join('\n'), expected);
  });
}

test('shared fraction notation and English and French formatted units render in the real replay', (t) => {
  const locales = ['en', 'fr'];
  const report = i18n(t, 'i18n-good', (root) => decidingFixture(root, { locales }));
  assert.equal(report.status, 'PASS', report.summary);
  for (const lang of locales) {
    const concepts = report.details.decidingTerms.samples[`1001/informed/desktop/${lang}`];
    assert.equal(concepts.halfRatio.introduction.text, '½');
    assert.deepEqual(concepts.co2.quantity,
      { step: 5, text: `${new Intl.NumberFormat(lang).format(1239.5)} ppm` });
  }
});

test('a French replay value missing its unit fails at the step where it is rendered', (t) => {
  const report = i18n(t, 'i18n-good', (root) => decidingFixture(root, { locales: ['fr'], mutation: 'no-unit' }));
  assert.equal(report.status, 'FAIL');
  assert.ok(report.details.decidingTerms.problems.some(({ step, lang, message }) =>
    step === 5 && lang === 'fr' && /variable “level” must render with its unit \(ppm\)/u.test(message)));
});

test('an otherwise healthy quantity fails when a later replay step changes the unit magnitude', (t) => {
  const report = i18n(t, 'i18n-good', (root) => decidingFixture(root, { locales: ['fr'], mutation: 'unit-case' }));
  assert.equal(report.status, 'FAIL');
  assert.deepEqual(report.details.decidingTerms.samples['1001/informed/desktop/fr'].co2.quantity,
    { step: 5, text: `${new Intl.NumberFormat('fr').format(1239.5)} mg` });
  assert.ok(report.details.decidingTerms.problems.some(({ step, lang, message }) =>
    step === 6 && lang === 'fr' && /variable “level” must render with its unit \(mg\)/u.test(message)));
});
