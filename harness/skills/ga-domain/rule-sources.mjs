import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { packageBytes, playableIdentity } from '../../cli/lib/blind.mjs';
import { runtimeDigest } from '../../cli/lib/preview-runtime.mjs';

const text = (value) => typeof value === 'string' && !!value.trim();
const slug = (value) => text(value) && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
const filePath = (value) => text(value) && value.split('/').every((part) =>
  part && part !== '.' && part !== '..' && !/[\\:\0]/u.test(part));
const webUrl = (value) => {
  try {
    const url = new URL(value);
    return text(value) && ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
};
const isoDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
};
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const normalized = (value) => value.replace(/\s+/gu, ' ').trim();
const identity = (value) => text(value) && normalized(value.normalize('NFKC')).toLowerCase();
export const SOURCE_REVIEW = 'qa/source-review.json';

// ga next reads synchronously. Match the package reader's regular-file and no-links policy.
function sourceBytes(root, relative) {
  const parts = relative.split('/');
  root = realpathSync(root);
  for (const part of parts.slice(0, -1)) {
    root = path.join(root, part);
    if (!lstatSync(root).isDirectory()) throw new Error('Expected a source directory');
  }
  const file = path.join(root, parts.at(-1));
  if (realpathSync(file) !== file) throw new Error('Expected a regular source file');
  const fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    if (!fstatSync(fd).isFile()) throw new Error('Expected a regular source file');
    return readFileSync(fd);
  } finally { closeSync(fd); }
}

export function inspectSourcePassage(root, contract, passage, options = {}) {
  const declarations = ruleSourceProblems(contract, options);
  if (declarations.length) return { problem: declarations[0] };
  const { sourceId, revision, section, lines, quote, snapshot } = passage ?? {};
  const source = contract?.ruleSources?.find(({ id }) => id === sourceId);
  if (!source) return { problem: 'passage.sourceId must name a registered source' };
  if (revision !== (source.version ?? source.date)) return { problem: 'passage.revision must match the registered version or date' };
  if (!text(section) || !Array.isArray(lines) || lines.length !== 2 ||
      !lines.every(Number.isSafeInteger) || lines[0] < 1 || lines[1] < lines[0] || !text(quote)) {
    return { problem: 'passage needs a section, one-based inclusive [first, last] lines and an exact quote' };
  }
  const file = source.file ?? snapshot;
  if (!filePath(file) || (source.file !== undefined && snapshot !== undefined) ||
      (source.url && !file.startsWith('design/sources/')) ||
      (source.scope === 'private' && file.split('/')[0] === (options.playable ?? 'game'))) {
    return { problem: 'use the registered file or a readable URL snapshot under design/sources/; keep private material outside play' };
  }
  let bytes, content;
  try {
    bytes = sourceBytes(root, file);
    content = new TextDecoder('utf-8', { fatal: true }).decode(bytes).split(/\r\n?|\n/u);
    if (content.at(-1) === '') content.pop();
  } catch { return { problem: 'passage needs readable UTF-8 source material in a regular package file' }; }
  if (lines[1] > content.length || content.slice(lines[0] - 1, lines[1]).join('\n') !== quote.replace(/\r\n?/gu, '\n')) {
    return { problem: 'passage.quote does not match the source text at those lines' };
  }
  return { source, digest: sha(JSON.stringify([source, passage, sha(bytes)])) };
}

export function sourceReviewProblem(subject, review) {
  const builder = identity(review?.builder), reviewer = identity(review?.reviewer);
  const refresh = `record digest ${subject} after review`;
  if (!builder || !reviewer || builder === reviewer || /^(?:self|me|author|same|builder|你自己|本人|自己|作者)$/u.test(reviewer)) {
    return `name the builder and a separate source reviewer, then ${refresh}`;
  }
  if (review.digest !== subject) return `the source review must match these current inputs; ${refresh}`;
  if (review.verdict !== 'supports' || !text(review.reason)) return 'the reviewer must explain how the passage supports the claim and its boundary';
}

export function inspectBuildSourceReview(root, contract, knowledge, review, current, options = {}) {
  const { buildDigest, runtimeDigest } = current;
  if (review?.version !== 1 || review.buildDigest !== buildDigest || review.runtimeDigest !== runtimeDigest) {
    return { problem: `the independent source review in ${SOURCE_REVIEW} must name the current playable build and runtime` };
  }
  const rules = (Array.isArray(knowledge?.rules) ? knowledge.rules : []).filter((rule) => rule &&
    (['deciding', 'fixed'].includes(rule.role) || (rule.role === undefined && rule.kind === 'skill')));
  const rows = review.rules;
  if (!rules.length || !Array.isArray(rows) || rows.length !== rules.length || new Set(rows.map((row) => row?.ruleId)).size !== rows.length) {
    return { problem: `${SOURCE_REVIEW} needs one independently reviewed passage for every deciding or fixed rule` };
  }
  const passages = [];
  for (const rule of rules) {
    const row = rows.find((row) => row?.ruleId === rule.id);
    if (!row?.passage || row.passage.sourceId !== rule.sourceId || row.passage.section !== rule.section) {
      return { problem: `${rule.id}: the reviewed passage must match the rule's sourceId and section` };
    }
    const evidence = inspectSourcePassage(root, contract, row.passage, options);
    if (evidence.problem) return { problem: `${rule.id}: ${evidence.problem}` };
    const digest = sha(JSON.stringify([buildDigest, runtimeDigest, rule, evidence.digest]));
    const problem = sourceReviewProblem(digest, row.review);
    if (problem) return { problem: `${rule.id}: ${problem}` };
    passages.push({ ruleId: rule.id, scope: evidence.source.scope, boundary: rule.boundary,
      ...(evidence.source.scope === 'public' && { publisher: evidence.source.publisher, revision: row.passage.revision,
        section: row.passage.section, boundaryNote: rule.boundaryNote }) });
  }
  return { passages };
}

export function ruleSourceProblems(contract, { knowledge, publicRelease = false, playable = 'game' } = {}) {
  const problems = [];
  const rows = contract?.ruleSources;
  const sources = new Set();
  if (rows !== undefined && !Array.isArray(rows)) return ['ruleSources must be an array'];
  if (contract?.learningClaim !== undefined && !text(contract.learningClaim)) {
    problems.push('learningClaim must name the improvement the game claims');
  }
  for (const [index, source] of (rows ?? []).entries()) {
    const label = `ruleSources[${index}]`;
    const { id, publisher, url, file, version, date, summary, scope } = source ?? {};
    if (!slug(id) || sources.has(id)) problems.push(`${label} needs a unique slug ID`);
    else sources.add(id);
    if (![publisher, summary].every(text) || (!text(version) && !isoDate(date)) ||
        (version !== undefined && !text(version)) || (date !== undefined && !isoDate(date))) {
      problems.push(`${label} needs a publisher, summary and version or valid date`);
    }
    if ((url === undefined) === (file === undefined) ||
        (url !== undefined && !webUrl(url)) || (file !== undefined && !filePath(file))) {
      problems.push(`${label} needs one HTTP(S) URL or package-relative file`);
    }
    if (!['public', 'private'].includes(scope)) problems.push(`${label} needs a public or private scope`);
    if (scope === 'private' && (publicRelease || (filePath(file) && file.split('/')[0] === playable))) {
      problems.push(`${label} is private and cannot be distributed`);
    }
  }
  if (knowledge !== undefined && !Array.isArray(knowledge?.rules)) return [...problems, 'knowledge.rules must be an array'];
  for (const [index, rule] of (knowledge?.rules ?? []).entries()) {
    const { source, sourceId, section } = rule ?? {};
    if (sourceId === undefined && section === undefined && text(source) && rows === undefined) continue;
    if (!sources.has(sourceId)) {
      problems.push(`design/knowledge.json#/rules/${index}/sourceId needs a registered sourceId in requirements.json#/ruleSources`);
    }
    if (!text(section)) problems.push(`design/knowledge.json#/rules/${index}/section is required`);
  }
  return problems;
}

export async function checkRuleSources(root, contract, options) {
  const problems = ruleSourceProblems(contract, options);
  if (problems.length) return problems;
  for (const [index, { file }] of (contract?.ruleSources ?? []).entries()) {
    if (file === undefined) continue;
    const bytes = await packageBytes(root, file).catch(() => null);
    if (!bytes?.length) problems.push(`requirements.json#/ruleSources/${index}/file needs a readable, nonempty package file: ${file}`);
  }
  return problems;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [directory, flag] = process.argv.slice(2);
  if (!directory || (flag !== undefined && flag !== '--public')) {
    console.error('Usage: node harness/skills/ga-domain/rule-sources.mjs <package> [--public]');
    process.exitCode = 2;
  } else {
    try {
      const root = path.resolve(directory);
      const json = async (name) => JSON.parse(await packageBytes(root, name));
      const manifest = await json('ga.json');
      const contract = await json('requirements.json'), knowledge = await json('design/knowledge.json');
      const options = { knowledge, playable: manifest.entry.split('/')[0], publicRelease: flag === '--public' };
      const problems = await checkRuleSources(root, contract, options);
      const reviewPath = path.join(root, SOURCE_REVIEW);
      if (!problems.length && lstatSync(reviewPath, { throwIfNoEntry: false })) {
        const review = await json(SOURCE_REVIEW);
        const { problem } = inspectBuildSourceReview(root, contract, knowledge, review, {
          buildDigest: playableIdentity(root, manifest).digest, runtimeDigest: runtimeDigest(manifest),
        }, options);
        if (problem) problems.push(problem);
        else console.log('Current-build independent source review recorded.');
      } else if (!problems.length) console.log('Independent source support remains unverified.');
      for (const problem of problems) console.error(problem);
      process.exitCode = problems.length ? 1 : 0;
      if (!problems.length) console.log('Rule source declarations pass');
    } catch (error) {
      console.error(error.message);
      process.exitCode = 2;
    }
  }
}
