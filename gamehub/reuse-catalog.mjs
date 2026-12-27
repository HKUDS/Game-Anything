import { catalogFeedback } from './reuse-feedback.mjs';
import { expedition } from './capabilities/expedition.mjs';
import { sourceGuide } from '../harness/cli/lib/capabilities/guide.mjs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  readdirSync, realpathSync, renameSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { init, parse } from 'es-module-lexer';
import { playableIdentity } from '../harness/cli/lib/blind.mjs';
import { isPackageBodyPath } from '../harness/cli/lib/package-layout.mjs';
import { licenseProblems } from '../harness/cli/lib/registry.mjs';
import { moduleTree, regularFile } from '../harness/cli/lib/reuse-files.mjs';
import { checkManifest, OPEN_ASSET_LICENSE } from '../harness/tools/assets.mjs';
import { inspectCapability, legacyCapability } from '../harness/cli/lib/capabilities/index.mjs';
import { inspectStarter } from '../harness/cli/lib/starter-card.mjs';

const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const validPath = (relative) => typeof relative === 'string' && relative.split('/').every((part) =>
  part && part !== '.' && part !== '..' && !/[\\:\x00-\x1f\x7f]/.test(part));
const bodyExcluded = /^(?:requirements\.json|env-card\.md|run-card\.md|runcard\.md|qa(?:\/|$)|production(?:\/|$)|store(?:\/|$)|offline(?:\/|$)|design\/art-(?:bible|search|route)\.json)$/;
const epoch = new Date('1980-01-01T00:00:00.000Z');
// Feedback is part of the pinned payload. Rebinding an existing snapshot
// must never silently legitimize changes to the supply or its archives.
export function bindCatalogFeedback({schemaVersion, revision, ...payload}, feedback) {
  const digest = () => 'sha256:' + hash(JSON.stringify(payload));
  if ((schemaVersion !== undefined || revision !== undefined) &&
      (schemaVersion !== 1 || digest() !== revision)) throw Error('Catalog revision mismatch');
  if (feedback) payload.feedback = catalogFeedback(feedback);
  return { ...payload, schemaVersion: 1, revision: digest() };
}

function regularTree(root, select = () => true) {
  const files = [];
  function walk(relative = '') {
    for (const item of readdirSync(path.join(root, relative), { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
      const name = relative ? relative + '/' + item.name : item.name;
      if (!validPath(name)) throw new Error(`unsafe package path: ${name}`);
      if (!select(name, item.isDirectory())) continue;
      if (item.isDirectory()) walk(name);
      else if (item.isFile()) files.push(name);
      else throw new Error(`links and special files are not reusable: ${name}`);
    }
  }
  if (!lstatSync(root).isDirectory()) throw new Error('source must be a real directory');
  walk();
  return files;
}

export function starterBodyFiles(packageDir, manifest) {
  const files = regularTree(packageDir, (relative, directory) => {
    if (bodyExcluded.test(relative) || /(?:^|\/)(?:\.[^/]+|node_modules|__pycache__|tools|target)(?:\/|$)/.test(relative)) return false;
    return directory ? ['game', 'agents', 'design'].includes(relative.split('/')[0])
      : isPackageBodyPath(relative, manifest);
  });
  if (!validPath(manifest.entry) || !files.includes(manifest.entry)) throw new Error('entry is not a regular playable body file');
  if (!files.includes('ga.json')) throw new Error('missing regular ga.json');
  if (!validPath(manifest.license?.file) || !files.includes(manifest.license.file) ||
      !readFileSync(path.join(packageDir, manifest.license.file), 'utf8').trim()) {
    throw new Error('code license must be preserved as a nonempty body file');
  }
  return files.sort();
}

function permissionProblems(packageDir, manifest, files) {
  const problems = licenseProblems(manifest.license);
  if (problems.length) return problems;
  // Check the ledger only after the tree has refused symlinks; checkManifest walks asset files.
  const pkg = { root: packageDir, manifest, path: (...parts) => path.join(packageDir, ...parts) };
  problems.push(...checkManifest(pkg).problems);
  const ledgerFile = path.join(packageDir, 'game/assets/manifest.json');
  if (existsSync(ledgerFile)) {
    const ledger = read(ledgerFile);
    if (!Array.isArray(ledger.assets)) return [...problems, 'asset ledger needs an assets array'];
    for (const asset of ledger.assets) {
      const source = asset.source ?? {};
      if (source.license === 'own' && ['made', 'code', 'generated'].includes(source.kind)) continue;
      if (!OPEN_ASSET_LICENSE.test(source.license ?? '') || source.scope === 'private') {
        problems.push(`${asset.path}: asset license does not permit public adaptation`);
      }
    }
  }
  if (files.some((name) => name.startsWith('game/assets/') && name !== 'game/assets/manifest.json') &&
      !files.includes('game/assets/manifest.json')) problems.push('asset ledger is not in the reusable body');
  return problems;
}

function sourceRecord(manifest, registration, buildDigest) {
  const contributors = manifest.contributors ?? registration?.contributors;
  const author = typeof manifest.author === 'string' ? manifest.author
    : Array.isArray(contributors) ? contributors.map((row) => row.name).filter(Boolean).join(', ') || null : null;
  return { id: manifest.id, version: manifest.version, buildDigest, license: manifest.license, author,
    ...(contributors && { contributors }),
    ...(manifest.original !== undefined || registration?.original !== undefined
      ? { original: manifest.original ?? registration.original } : {}),
    ...(manifest.derivedFrom && { derivedFrom: manifest.derivedFrom }) };
}

function stageFiles(source, destination, files) {
  for (const relative of files) {
    if (/(^|\/)(?:\.env(?:\..*)?|\.npmrc|credentials\.json|id_rsa|[^/]+\.(?:pem|key|p12))$/i.test(relative)) {
      throw Error('Sensitive file excluded from supply');
    }
    const output = path.join(destination, relative);
    mkdirSync(path.dirname(output), { recursive: true });
    copyFileSync(path.join(source, relative), output);
    chmodSync(output, 0o644);
    utimesSync(output, epoch, epoch);
  }
}

function starterCard(game, out, scratch) {
  const { manifest, packageDir, registration } = game;
  if (!idPattern.test(manifest?.id ?? '')) throw new Error('invalid source game ID');
  const root = realpathSync(packageDir);
  if (!isDeepStrictEqual(read(path.join(root, 'ga.json')), manifest)) throw new Error('approved manifest changed before reuse packaging');
  regularTree(path.join(root, 'game'));
  const files = starterBodyFiles(root, manifest);
  const problems = permissionProblems(root, manifest, files);
  if (problems.length) throw new Error(problems.join('; '));
  const original = playableIdentity(root, manifest).digest;
  const staged = path.join(scratch, manifest.id);
  mkdirSync(staged);
  stageFiles(root, staged, files);
  if (playableIdentity(staged, manifest).digest !== original) throw new Error('reusable body omits files from the playable build');
  const archive = path.join(scratch, manifest.id + '.zip');
  // Sorted literal names, fixed file modes/times, and no platform-specific extra fields.
  zipFiles(staged, archive, files);
  if (playableIdentity(root, read(path.join(root, 'ga.json'))).digest !== original ||
      !isDeepStrictEqual(read(path.join(root, 'ga.json')), manifest)) throw new Error('source game changed during reuse packaging');
  const bytes = readFileSync(archive);
  const relative = `starters/${manifest.id}.zip`;
  mkdirSync(path.join(out, 'starters'), { recursive: true });
  renameSync(archive, path.join(out, relative));
  const look = manifest.look ?? {};
  const inspected = inspectStarter(staged);
  const localized = [...new Set([game.card?.titles, game.card?.domain, game.card?.pitch]
    .flatMap(field => [field?.['zh-CN'], field?.en]).filter(text => typeof text === 'string' && text.trim()))];
  return { id: manifest.id, labels: {
    ...(localized.length && { localized }),
    mechanic: manifest.genre, engine: manifest.engine ?? 'plain', dimension: look.dimension ?? null,
    view: look.camera ?? manifest.catalogue?.layout ?? null, palette: look.palette ?? [],
  }, description: manifest.tagline ?? manifest.pitch ?? manifest.knowledgeGoal ?? manifest.genre,
  guide: sourceGuide(staged, inspected), fileMap: inspected.fileMap, apiClues: inspected.apiClues, declared: inspected.declared, findings: inspected.findings,
  source: sourceRecord(manifest, registration, original), archive: { url: relative, sha256: hash(bytes), bytes: bytes.length } };
}

async function moduleFiles(root, entry) {
  if (!validPath(entry) || !entry.includes('/')) throw new Error('module entry must be inside its own package directory');
  const relative = path.posix.dirname(entry);
  if (relative.split('/')[0] === 'starters') throw new Error('module package conflicts with starter archives');
  regularFile(root, entry);
  const files = regularTree(path.join(root, relative));
  if (!files.includes(path.posix.basename(entry))) throw new Error('module entry is not a regular package file');
  await init;
  const reachable = new Set();
  function visit(file) {
    if (reachable.has(file)) return;
    reachable.add(file);
    if (!/\.[cm]?js$/i.test(file)) return;
    const text = readFileSync(path.join(root, file), 'utf8');
    const [imports] = parse(text);
    for (const dependency of imports) {
      if (dependency.type === 'import-meta') continue; // import.meta is not a dependency.
      if (!dependency.specifier || !/^\.\.?\//.test(dependency.specifier)) throw new Error(`${file}: module has a non-local import`);
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), dependency.specifier));
      if (!target.startsWith(relative + '/') || !files.includes(target.slice(relative.length + 1))) {
        throw new Error(`${file}: import leaves its reviewed package or is missing: ${dependency.specifier}`);
      }
      visit(target);
    }
  }
  // Archived originals preserve provenance and the approved tree revision;
  // only code reachable from the actual entry needs runnable dependencies.
  visit(entry);
  return files.map((name) => path.posix.join(relative, name));
}

function zipFiles(root, archive, files) {
  execFileSync('zip', ['-X', '-q', '-nw', archive, '--', ...files], {
    cwd: root, env: { ...process.env, TZ: 'UTC', COPYFILE_DISABLE: '1' }, stdio: 'pipe',
  });
}

export async function buildReuseCatalog({ repo, out, games = [], feedback, componentRoot = path.join(repo, 'harness/reuse') }) {
  const destination = path.resolve(out);
  if (existsSync(destination) && readdirSync(destination).length) throw new Error('reuse output must be a new or empty directory');
  mkdirSync(destination, { recursive: true });
  const scratch = mkdtempSync(path.join(path.dirname(destination), '.reuse-'));
  const index = { version: 1, starters: [], modules: [], archives: {}, skipped: [], capabilities: [] };
  const skip = (kind, id, error) => index.skipped.push({ kind, id, reason: error.message });
  try {
    const ids = new Set();
    for (const game of [...games].sort((a, b) => String(a.manifest?.id).localeCompare(String(b.manifest?.id), 'en'))) {
      const id = game.manifest?.id ?? null;
      try {
        if (ids.has(id)) throw new Error('duplicate approved source ID');
        ids.add(id);
        const card = starterCard(game, destination, scratch);
        const capability = legacyCapability(card);
        capability.source.fileDigest = card.fileMap.entry[0].sha256;
        capability.source.licenseDigest = hash(readFileSync(regularFile(path.join(scratch, id), capability.license.file)));
        index.starters.push(card);
        index.capabilities.push(capability);
      } catch (error) { skip('starter', id, error); }
    }
    try {
      const catalogue = read(regularFile(componentRoot, 'index.json'));
      if (catalogue.version !== 1 || !Array.isArray(catalogue.modules)) throw new Error('unsupported reviewed component index');
      if (catalogue.source) index.source = catalogue.source;
      const packagePaths = new Set();
      for (const module of catalogue.modules) {
        try {
          if (!idPattern.test(module.id ?? '') || module.verified !== true || !/^[a-f0-9]{64}$/.test(module.revision ?? '') ||
              !Array.isArray(module.sources) || !module.sources.length) {
            throw new Error('module lacks a reviewed identity, revision or source evidence');
          }
          if (Object.hasOwn(index.archives, module.id)) throw new Error('duplicate reviewed module ID');
          const licenses = typeof module.license === 'string' ? module.license.split(/\s+AND\s+/) : [];
          if (!licenses.length || licenses.some((code) => !OPEN_ASSET_LICENSE.test(code) && licenseProblems({ code, file: 'LICENSE' }).length)) {
            throw new Error('module license does not permit adaptation');
          }
          const files = await moduleFiles(componentRoot, module.entry);
          const relative = path.posix.dirname(module.entry);
          if (packagePaths.has(relative)) throw new Error('duplicate reviewed package directory');
          const folder = path.join(componentRoot, relative);
          if (moduleTree(folder) !== module.revision) throw new Error('reviewed module revision does not match its files');
          if (!lstatSync(path.join(folder, 'LICENSE'), { throwIfNoEntry: false })?.isFile()) throw new Error('missing module LICENSE');
          const staged = path.join(scratch, 'module-' + module.id);
          mkdirSync(staged);
          const inside = files.map((name) => name.slice(relative.length + 1));
          stageFiles(folder, staged, inside);
          if (moduleTree(staged) !== module.revision || moduleTree(folder) !== module.revision) throw new Error('module changed during reuse packaging');
          const archive = path.join(scratch, 'module-' + module.id + '.zip');
          zipFiles(staged, archive, inside);
          const bytes = readFileSync(archive);
          const url = `components/${module.id}.zip`;
          mkdirSync(path.join(destination, 'components'), { recursive: true });
          mkdirSync(path.dirname(path.join(destination, relative)), { recursive: true });
          const archiveInfo = { url, sha256: hash(bytes), bytes: bytes.length };
          const declared = legacyCapability(module, archiveInfo);
          declared.source.fileDigest = hash(readFileSync(regularFile(staged, declared.source.entry)));
          const capability = await inspectCapability({ root: staged, capability: declared });
          renameSync(staged, path.join(destination, relative));
          renameSync(archive, path.join(destination, url));
          packagePaths.add(relative);
          index.modules.push(module);
          index.archives[module.id] = archiveInfo;
          index.capabilities.push(capability);
        } catch (error) { skip('module', module.id ?? null, error); }
      }
    } catch (error) { skip('modules', null, error); }
    // Separate from the reviewed legacy index. Never add built-ins to a custom component source.
    if (path.resolve(componentRoot) === path.resolve(repo, 'harness/reuse') &&
        existsSync(path.join(componentRoot, 'generators/expedition'))) {
      const name = 'generators/expedition';
      const files = await moduleFiles(componentRoot, name + '/index.mjs');
      const inside = files.map(file => file.slice(name.length + 1));
      const staged = mkdtempSync(path.join(scratch, 'expedition-'));
      stageFiles(path.join(componentRoot, name), staged, inside);
      const url = 'capabilities/expedition.zip';
      mkdirSync(path.join(destination, 'capabilities'), { recursive: true });
      const archive = path.join(destination, url);
      zipFiles(staged, archive, inside);
      const bytes = readFileSync(archive);
      index.capabilities.push(...await expedition(staged, { url, sha256: hash(bytes), bytes: bytes.length }));
    }
    const catalog = bindCatalogFeedback(index, feedback);
    writeFileSync(path.join(destination, 'index.json'), JSON.stringify(catalog) + '\n');
    return catalog;
  } finally { rmSync(scratch, { recursive: true, force: true }); }
}

// Optional local detail. The R1 payload and archive layout stay byte-compatible.
export async function readMechanicDetails(catalog, identity, root) {
  const { identityKey, fail } = await import('../harness/cli/lib/capabilities/source-map.mjs');
  const { describeMechanics } = await import('../harness/cli/lib/capabilities/index.mjs');
  const { revision, schemaVersion, ...payload } = catalog;
  if (schemaVersion !== 1 || revision !== 'sha256:' + hash(JSON.stringify(payload))) fail('INVALID_SOURCE', 'Invalid snapshot');
  const key = identityKey(identity);
  const capability = (payload.capabilities ?? []).find(c => c.source?.fileDigest && identityKey({ ...c, catalogRevision: revision }) === key);
  if (!capability) fail('INVALID_SOURCE', 'Wrong version or entry');
  const mechanics = root ? await describeMechanics({ root, capability, catalogRevision: revision }) : [];
  return { capability, mechanics, diagnostics: mechanics.length ? [] : ['No local details, use R1 description'] };
}
