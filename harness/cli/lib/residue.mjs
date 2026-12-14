// Compare a requested game with the starter variants recorded by ga.json.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { canonicalLocale, wordSegments } from './presentation.mjs';

// An untouched template retains almost all its copy. See the shipped-game calibration in residue.test.mjs.
export const MAX_TEMPLATE_STRING_SHARE = 0.5;

const RULE_SOURCE = 'game/data/rules.json';
const LIVE_RULES = 'game/rules.js';
const KNOWLEDGE = 'design/knowledge.json';
const ENV_CARD = 'env-card.md';
const ownDomain = (manifest) => manifest.domain ?? manifest.subject;
const same = (a, b) => typeof a === 'string' && typeof b === 'string' && a.trim().toLowerCase() === b.trim().toLowerCase();
const meaningful = (value) => /[\p{L}\p{N}]{2}/u.test(value.replace(/\{[^}]*\}/g, ''));
const pointerPart = (part) => part.replaceAll('~', '~0').replaceAll('/', '~1');

function copyFields(value, file, pointer = '', fields = []) {
  if (typeof value === 'string' && meaningful(value)) fields.push({ file, pointer, value: value.trim() });
  else if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) copyFields(child, file, `${pointer}/${pointerPart(key)}`, fields);
  }
  return fields;
}

function localeFields(manifest, read, problems) {
  const fields = [];
  if (!manifest.i18n) return fields;
  const dir = manifest.i18n.dir ?? 'game/i18n';
  if (typeof dir !== 'string' || !dir.split('/').every((part) => part && part !== '.' && part !== '..' && !/[\\:\0]/.test(part))) {
    problems.push('ga.json#/i18n/dir must identify a package-relative directory');
    return fields;
  }
  for (const locale of manifest.i18n.locales ?? []) {
    const tag = canonicalLocale(locale);
    if (!tag) continue; // Manifest validation reports invalid locale identifiers.
    const file = `${dir}/${locale}.json`;
    try {
      const source = read(file);
      if (source === undefined) continue; // The i18n suite owns missing-table and locale parity checks.
      const table = JSON.parse(source);
      if (!table || typeof table !== 'object' || Array.isArray(table)) {
        problems.push(`${file} must contain a JSON object`);
      } else fields.push(...copyFields(table, file).map((entry) => ({ ...entry, locale: tag })));
    } catch (error) {
      problems.push(`${file}: ${error instanceof SyntaxError ? 'invalid locale JSON' : error.message}`);
    }
  }
  return fields;
}

function fileReader(root) {
  const cache = new Map();
  return (relative) => {
    if (!cache.has(relative)) {
      let value;
      try { value = readFileSync(path.join(root, relative), 'utf8'); }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
      cache.set(relative, value);
    }
    return cache.get(relative);
  };
}

const copyValues = (fields) => new Set(fields.map(({ value }) => value));
const intersection = (part, whole) => [...whole].filter((item) => part.has(item));
const share = (count, total) => total ? count / total : 0;

function unchangedJson(current, starter) {
  if (current === undefined || starter === undefined) return false;
  try { return isDeepStrictEqual(JSON.parse(current), JSON.parse(starter)); }
  catch { return current === starter; }
}

function compareThemes(manifest, themes, read, mine) {
  const myStrings = copyValues(mine);
  const myActions = new Set(Object.keys(manifest.env?.actionSpace ?? {}));
  return themes.map(({ theme, files }) => {
    const template = JSON.parse(files['ga.json']);
    const starterFields = localeFields(template, (file) => files[file], []);
    const theirs = copyValues(starterFields);
    const actions = new Set(Object.keys(template.env?.actionSpace ?? {}));
    const locales = [...new Set(mine.map(({ locale }) => locale))].map((locale) => {
      const current = mine.filter((entry) => entry.locale === locale);
      const starter = copyValues(starterFields.filter((entry) => entry.locale === locale));
      return { locale, file: current[0].file,
        stringShare: share(intersection(copyValues(current), starter).length, starter.size),
        pointers: current.filter(({ value }) => starter.has(value)).map(({ pointer }) => pointer) };
    });
    return {
      theme, sameDomain: same(ownDomain(manifest), ownDomain(template)), sameGoal: same(manifest.knowledgeGoal, template.knowledgeGoal),
      stringShare: share(intersection(myStrings, theirs).length, theirs.size),
      strings: theirs.size,
      copy: mine.filter(({ value }) => theirs.has(value)).map(({ file, pointer }) => ({ file, pointer })),
      locales,
      actionShare: share(intersection(myActions, actions).length, actions.size), actions: actions.size,
      sameKnowledge: unchangedJson(read(KNOWLEDGE), files[KNOWLEDGE]),
      sameEnvCard: files[ENV_CARD] !== undefined && read(ENV_CARD) === files[ENV_CARD],
      sameSampleRules: unchangedJson(read(RULE_SOURCE), files[RULE_SOURCE]),
      sameLiveRules: files[LIVE_RULES] !== undefined && read(LIVE_RULES) === files[LIVE_RULES],
    };
  });
}

/** Measure surviving starter copy and rules for each template variant. */
export function measureResidue(root, manifest, themes) {
  const read = fileReader(root);
  return compareThemes(manifest, themes, read, localeFields(manifest, read, []));
}

const FILLER_EN = new Set(('a an the and or of for to in on about with into from by me my our your i we you it this that game games '
  + 'make made build create design please want would like help using use play player players learn learning teach about '
  + 'domain concept cite text texts source sources simple small fun kind some something where which what ga-start').split(' '));
const FILLER_CJK = new Set('帮忙 帮我 给我 请你 请 我想 想要 我要 做一个 做个 做一款 制作 设计 开发 一个 一款 一下 关于 有关 游戏 玩法 学习 可以 能够 让我 教我'.split(' '));
const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const cjkWords = (text) => wordSegments(text, 'zh').filter((word) =>
  cjk.test(word) && [...word].length >= 2 && !FILLER_CJK.has(word));
const latinWords = (text) => (text.toLowerCase().match(/[a-z][a-z-]{3,}/g) ?? []).filter((word) => !FILLER_EN.has(word));
const stem = (word) => word.slice(0, 5);

/** Compare topic words as a wording hint. Requirement evidence establishes play and visual fit. */
export function topicMatch(request, declared) {
  const words = cjk.test(declared) ? cjkWords(request) : [];
  const declaredCjk = new Set(words.length ? cjkWords(declared) : []);
  const declaredStems = new Set(latinWords(declared).map(stem));
  const latin = declaredStems.size ? latinWords(request) : [];
  const terms = [...new Set([...words, ...latin])];
  const matched = terms.filter((word) => declaredCjk.has(word) || declaredStems.has(stem(word)));
  return { judged: terms.length > 0, terms, matched };
}

const field = ({ file, pointer }) => `${file}#${pointer}`;

/** Report measured starter residue independently of the request's wording. */
export async function templateResidue(pkg) {
  const { manifest } = pkg;
  const family = manifest.template;
  const words = pkg.requirements?.userWords;
  const request = typeof words === 'string' ? words.split(/(?:^|\n\n)\[polish round \d+\]\n/, 1)[0] : words;
  if (typeof family !== 'string') return { applicable: false, problems: [], details: { reason: 'not built from a genre template' } };
  if (typeof request !== 'string' || !request.trim()) {
    return { applicable: false, problems: [], details: { reason: 'no request in requirements.userWords' } };
  }
  const { templateThemeFiles } = await import('../../../modes/guided/templates/build.mjs');
  const problems = [];
  const themes = templateThemeFiles(family);
  const read = fileReader(pkg.root);
  const mine = localeFields(manifest, read, problems);
  const rows = compareThemes(manifest, themes, read, mine);
  const domainField = manifest.domain == null ? '/subject' : '/domain';
  for (const [key, location, action] of [
    ['sameDomain', `ga.json#${domainField}`, 'name this game’s domain'],
    ['sameGoal', 'ga.json#/knowledgeGoal', 'state what the player should learn'],
    ['sameKnowledge', KNOWLEDGE, 'document this game’s deciding rules and their sources'],
    ['sameEnvCard', ENV_CARD, 'describe this game’s topic, actions and observations'],
    ['sameSampleRules', RULE_SOURCE, 'replace the starter’s sample rules with the required rules'],
    ['sameLiveRules', LIVE_RULES, 'implement the required rules and rebuild if the file is generated'],
  ]) {
    const matched = rows.filter((row) => row[key]).map(({ theme }) => theme);
    if (matched.length) problems.push(`${location} is unchanged from the ${family} starter (${matched.join(', ')}): ${action}`);
  }
  const worst = rows.reduce((top, row) => (row.stringShare > (top?.stringShare ?? -1) ? row : top), null);
  if (worst && worst.stringShare >= MAX_TEMPLATE_STRING_SHARE) {
    const examples = worst.copy.slice(0, 4).map(field).join(', ');
    problems.push(`${Math.round(worst.stringShare * 100)}% of the ${family} template's on-screen text is unchanged (${worst.theme}): ${examples}`);
  } else {
    const flagged = new Map();
    for (const { theme, locales } of rows) {
      for (const locale of locales) {
        if (locale.stringShare >= MAX_TEMPLATE_STRING_SHARE &&
          locale.stringShare > (flagged.get(locale.locale)?.stringShare ?? 0)) flagged.set(locale.locale, { ...locale, theme });
      }
    }
    for (const { file, stringShare, pointers, theme } of flagged.values()) {
      const examples = pointers.slice(0, 4).map((pointer) => field({ file, pointer })).join(', ');
      problems.push(`${Math.round(stringShare * 100)}% of the ${family} starter copy for ${file} is unchanged (${theme}): ${examples}`);
    }
  }

  const declarations = [
    { file: 'ga.json', pointer: domainField, value: ownDomain(manifest) ?? '' },
    { file: 'ga.json', pointer: '/knowledgeGoal', value: manifest.knowledgeGoal ?? '' },
  ];
  if (cjk.test(request)) declarations.push(...mine.filter(({ value }) => cjk.test(value)));
  const topic = topicMatch(request, declarations.map(({ value }) => value).join(' '));
  const matches = declarations.flatMap((declaration) => {
    const { matched } = topicMatch(request, declaration.value);
    return matched.length ? [{ field: field(declaration), terms: matched }] : [];
  });
  const hint = topic.judged && !topic.matched.length
    ? 'Review the original request against the play and visual requirement evidence.'
    : null;
  return { applicable: true, problems, details: { template: family, themes: rows,
    topic: { ...topic, request: 'requirements.json#/userWords', matches, hint } } };
}
