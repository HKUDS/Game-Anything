// Build-time only: read an explicitly trusted checkout's reviewed capability
// store. The output is inert metadata and unchanged, independently copyable code.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { constants, copyFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { moduleTree } from '../harness/cli/lib/reuse-files.mjs';

export { moduleTree };

export const REVIEW_FILES = [
  'gamehub/resources/code-to-anything-reviewed.json',
  'gamehub/resources/code-to-anything-scenes/approved.json',
  'gamehub/resources/code-to-anything-scenes/proofs.json',
  'gamehub/resources/community-reviewed.json',
].sort();

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const stat = (file) => lstatSync(file, { throwIfNoEntry: false });
const json = (value) => JSON.stringify(value, null, 2) + '\n';
const privatePath = /(?:\/Users\/|\/home\/|\/private\/|\/tmp\/|file:\/\/|\.ga-(?:tmp|capabilities)(?:\/|\\))/;

function relativeFile(value) {
  if (typeof value !== 'string' || !value || /[\\:\x00-\x1f]/.test(value) ||
      path.posix.isAbsolute(value) || value.split('/').some((part) => !part || part === '.' || part === '..')) {
    throw new Error('Expected a portable package-relative path');
  }
  return value;
}

function regularFile(root, name) {
  let current = root;
  for (const part of relativeFile(name).split('/')) {
    current = path.join(current, part);
    if (stat(current)?.isSymbolicLink()) throw new Error('Symbolic links are not bundle inputs');
  }
  if (!stat(current)?.isFile()) throw new Error('Missing regular bundle input: ' + name);
  return current;
}

export function reviewSnapshot(source) {
  const files = REVIEW_FILES.map((name) => ({ path: name,
    sha256: sha(readFileSync(regularFile(source, name))) }));
  const manifest = { version: 1, files };
  return { manifest, digest: sha(JSON.stringify(manifest)) };
}

function git(source, args) {
  const result = spawnSync('git', ['-C', source, ...args], { encoding: 'utf8' });
  if (result.status !== 0) throw new Error('Cannot inspect trusted source Git state');
  return result.stdout.trim();
}

function sourceCommit(source) {
  if (realpathSync(git(source, ['rev-parse', '--show-toplevel'])) !== source ||
      git(source, ['status', '--porcelain', '--untracked-files=no'])) {
    throw new Error('Use the root of a trusted checkout without tracked modifications');
  }
  const commit = git(source, ['rev-parse', 'HEAD']);
  if (!/^[a-f0-9]{40}$/.test(commit)) throw new Error('Invalid source commit');
  return commit;
}

function checkMetadata(module) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(module.id ?? '') || module.verified !== true || module.testOnly === true ||
      !['MIT', 'MIT AND CC0-1.0'].includes(module.license) || !/^[a-f0-9]{64}$/.test(module.revision ?? '') ||
      !Array.isArray(module.sources) || !module.sources.length ||
      !module.description || !module.api) throw new Error('Missing reviewed identity, API, sources or MIT permission');
  const parts = relativeFile(module.entry).split('/');
  if (parts.length !== 3 || parts[1] !== module.id) throw new Error('Expected a self-contained capability package entry');
  for (const source of module.sources) {
    relativeFile(source.path);
    const lines = source.lines ?? [source.line, source.endLine];
    // The original A ledger inherits the repository MIT grant; binary inputs
    // use [0, 0]. Preserve these approved shapes instead of rewriting them.
    const license = source.license ?? (source.path.startsWith('games/') && !module.workId ? 'MIT' : undefined);
    if (!['MIT', 'CC0-1.0'].includes(license) || !/^[a-f0-9]{64}$/.test(source.sha256 ?? '') ||
        !Array.isArray(lines) || lines.length !== 2 || !lines.every(Number.isSafeInteger) ||
        lines[0] < 0 || lines[1] < lines[0]) {
      throw new Error('Missing source digest, span or reviewed permission');
    }
  }
  if (privatePath.test(JSON.stringify(module))) throw new Error('Private paths are not public capability metadata');
}

function copyPackage(source, destination) {
  mkdirSync(destination);
  for (const name of readdirSync(source)) {
    const from = path.join(source, name), to = path.join(destination, name), entry = stat(from);
    if (entry?.isDirectory()) copyPackage(from, to);
    else if (entry?.isFile()) {
      const bytes = readFileSync(from);
      if (privatePath.test(bytes.toString())) throw new Error('Private paths are not capability package files');
      copyFileSync(from, to, constants.COPYFILE_EXCL);
    } else throw new Error('A capability package must contain regular files, without links');
  }
}

/** Copy a catalog-validated snapshot. This function never imports game code. */
export function writeReviewedBundle({ source, index, modules, commit, reviews }, output) {
  const destination = path.resolve(output);
  if (stat(destination)) throw new Error('Bundle output must be a fresh directory');
  if (!/^[a-f0-9]{40}$/.test(commit) || !Array.isArray(modules) || !modules.length ||
      new Set(modules.map((module) => module.id)).size !== modules.length) throw new Error('Invalid reviewed snapshot');
  const current = reviewSnapshot(source);
  if (current.digest !== reviews.digest || JSON.stringify(current.manifest) !== JSON.stringify(reviews.manifest)) {
    throw new Error('Review ledger changed before bundle creation');
  }
  const base = path.dirname(index), license = readFileSync(regularFile(source, 'LICENSE'));
  for (const module of modules) {
    checkMetadata(module);
    const entry = regularFile(base, module.entry);
    const folder = path.dirname(entry);
    if (moduleTree(folder) !== module.revision) throw new Error('Changed reviewed module: ' + module.id);
    if (!readFileSync(regularFile(folder, 'LICENSE')).equals(license)) {
      throw new Error('Capability permission differs from the reviewed repository MIT grant');
    }
    if (module.license.includes('CC0') && !module.sources.some((source) => source.license === 'CC0-1.0' &&
        sha(readFileSync(regularFile(folder, 'ASSET-LICENSE.txt'))) === source.sha256)) {
      throw new Error('Missing reviewed CC0 asset permission');
    }
  }
  mkdirSync(path.dirname(destination), { recursive: true });
  const staging = mkdtempSync(path.join(path.dirname(destination), '.ga-reuse-bundle-'));
  try {
    for (const module of modules) {
      const relative = path.posix.dirname(module.entry), folder = path.join(staging, relative);
      mkdirSync(path.dirname(folder), { recursive: true });
      copyPackage(path.join(base, relative), folder);
      if (moduleTree(folder) !== module.revision) throw new Error('Capability changed while copying: ' + module.id);
    }
    for (const review of reviews.manifest.files) {
      const bytes = readFileSync(regularFile(source, review.path));
      if (sha(bytes) !== review.sha256 || privatePath.test(bytes.toString())) throw new Error('Review ledger changed or contains a private path');
      const file = path.join(staging, 'reviews', review.path);
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, bytes, { flag: 'wx' });
    }
    writeFileSync(path.join(staging, 'reviews/manifest.json'), json(reviews.manifest), { flag: 'wx' });
    writeFileSync(path.join(staging, 'LICENSE'), license, { flag: 'wx' });
    writeFileSync(path.join(staging, 'index.json'), json({ version: 1,
      source: { commit, reviewDigest: reviews.digest }, modules }), { flag: 'wx' });
    if (stat(destination)) throw new Error('Bundle output already exists');
    renameSync(staging, destination);
  } finally { rmSync(staging, { recursive: true, force: true }); }
  return { modules: modules.length, source: { commit, reviewDigest: reviews.digest } };
}

/** Read only the approved active generation from an explicitly trusted checkout. */
export async function buildReuseBundle({ source: directory, out }) {
  if (!directory || !out) throw new Error('Use --source <trusted checkout> --out <fresh directory>');
  const source = realpathSync(path.resolve(directory)), commit = sourceCommit(source);
  const reviews = reviewSnapshot(source);
  const storeModule = regularFile(source, 'gamehub/resources/capability-store.mjs');
  const { activeLibrary } = await import(pathToFileURL(storeModule));
  const { state, index, modules } = activeLibrary(path.join(source, '.ga-capabilities/live'));
  if (state.testOnly || modules.some((module) => module.testOnly)) throw new Error('Test-only capabilities cannot supply a shipped bundle');
  if (sourceCommit(source) !== commit || reviewSnapshot(source).digest !== reviews.digest) throw new Error('Trusted source changed while reading its catalog');
  const result = writeReviewedBundle({ source, index, modules, commit, reviews }, out);
  // A changed review after copying must not leave a result presented as approved.
  if (sourceCommit(source) !== commit || reviewSnapshot(source).digest !== reviews.digest) {
    rmSync(path.resolve(out), { recursive: true });
    throw new Error('Trusted source changed during bundle creation');
  }
  return result;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { values } = parseArgs({ options: { source: { type: 'string' }, out: { type: 'string' } } });
    console.log(JSON.stringify(await buildReuseBundle(values), null, 2));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
