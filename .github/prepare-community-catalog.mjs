// Build a temporary community registry from real basic checks. Never edit publication metadata in the checkout.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { cpSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepareReleaseEvidence } from './prepare-release-evidence.mjs';
import { stageSiblings } from './verify-games.mjs';
import { basicQualityProblems } from '../harness/cli/lib/basic-quality.mjs';
import { playableIdentity } from '../harness/cli/lib/blind.mjs';
import { packageLayoutProblems, releaseEvidenceDirectory } from '../harness/cli/lib/package-layout.mjs';
import { publicationEntry } from '../harness/cli/lib/publication.mjs';
import { checkEntry, checkEntryShape, detachedEvidenceDigest, packageDigest, packageInventory,
  readCatalogConfig, readRegistry, registryShapeProblems } from '../harness/cli/lib/registry.mjs';

const json = file => JSON.parse(readFileSync(file, 'utf8'));
const writeJson = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
const inside = (root, target) => {
  const relative = path.relative(root, target);
  return relative === '' || (!path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..' + path.sep));
};

/** Match ga publish's explicit manifest mapping; never guess authors, rights, publication claims or capabilities. */
export function basicEntry(manifest, relative, digest) {
  return publicationEntry(manifest, { relative, digest, level: 'basic' });
}

/** Missing metadata in an old draft is inspectable; an explicitly requested publication must instead fail. */
export function communityCandidates(root, { registry = readRegistry(root), config = readCatalogConfig(root), publicationPaths = [] } = {}) {
  if (!Array.isArray(publicationPaths) || publicationPaths.some(value => typeof value !== 'string' || !/^games\/[^/\\:\0\r\n]+$/.test(value))) {
    throw new Error('publicationPaths must name single-level games/<directory> paths');
  }
  const requested = new Set(publicationPaths);
  const registeredPaths = new Set(registry.games.filter(row => row.source.kind === 'in-repo').map(row => row.source.path));
  const reservedIds = new Set([...registry.games.map(row => row.id), ...config.firstParty]);
  const withdrawn = new Set(config.withdrawn ?? []);
  const candidates = [], skipped = [], failures = [];
  for (const id of withdrawn) {
    if (reservedIds.has(id)) failures.push({ id, reason: 'Withdrawn games must be removed from registry and firstParty before building' });
  }
  const folder = path.join(root, 'games');
  const stat = lstatSync(folder, { throwIfNoEntry: false });
  if (!stat) return { candidates, skipped, failures: publicationPaths.map(relative => ({ path: relative, reason: 'Requested game directory is missing' })) };
  if (!stat.isDirectory()) throw new Error('games/ must be a real directory, without symlinks');
  for (const directory of readdirSync(folder).sort()) {
    const relative = 'games/' + directory;
    const publicationRequested = requested.has(relative);
    requested.delete(relative);
    if (registeredPaths.has(relative) || config.firstParty.includes(directory)) {
      skipped.push({ path: relative, reason: 'Existing registry or firstParty entry is preserved', publicationRequested });
      continue;
    }
    const dir = path.join(folder, directory);
    const record = { path: relative, publicationRequested };
    try {
      if (!lstatSync(dir).isDirectory()) throw new Error('Game directory must be a real directory, without symlinks');
      const manifestFile = path.join(dir, 'ga.json');
      const manifestStat = lstatSync(manifestFile, { throwIfNoEntry: false });
      if (!manifestStat) {
        (publicationRequested ? failures : skipped).push({ ...record, reason: 'No ga.json; not a complete publication candidate' });
        continue;
      }
      if (!manifestStat.isFile()) throw new Error('ga.json must be a regular file, without symlinks');
      const manifest = json(manifestFile);
      if (withdrawn.has(manifest.id)) {
        skipped.push({ ...record, id: manifest.id, reason: 'Explicitly withdrawn from publication' });
        continue;
      }
      const placeholder = value => typeof value === 'string' && /^xxx$/i.test(value.normalize('NFKC').trim());
      if (Object.hasOwn(manifest, 'material') || [manifest.title, manifest.titleZh].some(placeholder)) {
        skipped.push({ ...record, id: manifest.id, reason: 'Template materials and placeholder titles are not public games' });
        continue;
      }
      const entry = basicEntry(manifest, relative, 'sha256:' + '0'.repeat(64));
      const shape = checkEntryShape(entry);
      if (!shape.ok) {
        (publicationRequested ? failures : skipped).push({ ...record, id: manifest.id,
          reason: 'Incomplete or invalid public metadata: ' + shape.problems.join('; ') });
        continue;
      }
      if (reservedIds.has(entry.id)) throw new Error('Game ID conflicts with an existing registry, firstParty or candidate entry');
      reservedIds.add(entry.id);
      const inventory = packageInventory(dir);
      const layout = packageLayoutProblems(dir, manifest);
      if (layout.length) throw new Error('Public game must contain body files only: ' + layout.join(', '));
      const missing = [entry.entry, entry.cover, entry.license.file].filter(file => !inventory.files.has(file));
      if (missing.length) throw new Error('Missing public package files: ' + missing.join(', '));
      entry.digest = packageDigest(dir, inventory);
      candidates.push({ ...record, id: entry.id, dir, manifest, entry, buildDigest: playableIdentity(dir, manifest).digest });
    } catch (error) {
      failures.push({ ...record, reason: error.message });
    }
  }
  for (const relative of requested) failures.push({ path: relative, publicationRequested: true, reason: 'Requested game directory is missing' });
  return { candidates, skipped, failures };
}

/** The same execution restrictions and mount layout as verify-games ci; all executable verifier code is in the image. */
export function communityDockerArgs({ name, image, stage, siblings, evidenceDir }) {
  return ['run', '--rm', '--name', name, '--network', 'none', '--read-only', '--cap-drop', 'ALL',
    '--security-opt', 'no-new-privileges', '--pids-limit', '768', '--shm-size', '1g',
    '--env', 'GA_COMMUNITY_GAME_HEADERS=1',
    '--tmpfs', '/tmp:exec,size=2g', '--user', `${process.getuid()}:${process.getgid()}`,
    '--mount', `type=bind,source=${siblings},target=/catalog,readonly`,
    '--mount', `type=bind,source=${stage},target=/catalog/games/.candidate,readonly`,
    '--mount', `type=bind,source=${evidenceDir},target=/evidence`, image,
    'node', '.github/verify-games.mjs', 'stamp', '/catalog/games/.candidate', 'basic', '--evidence-dir', '/evidence'];
}

function copyDeclaredEvidence(registry, source, target) {
  for (const entry of registry.games) {
    const from = releaseEvidenceDirectory(source, entry.id), to = releaseEvidenceDirectory(target, entry.id);
    packageInventory(from); // Refuse links/special files before copying even from an explicitly configured root.
    cpSync(from, to, { recursive: true, errorOnExist: true, force: false });
    const report = json(path.join(to, entry.verification.report));
    if (report.game !== entry.id || report.gameVersion !== entry.version || report.digest !== entry.digest ||
        report.evidenceDigest !== undefined && report.evidenceDigest !== detachedEvidenceDigest(to)) {
      throw new Error(`${entry.id}: prepared release evidence identity or digest changed`);
    }
  }
}

/** Recheck current original bytes and the real full report after the isolated worker has finished. */
export function candidateEvidenceProblems(root, candidate, evidenceRoot, since) {
  const dir = candidate.dir, report = json(path.join(evidenceRoot, candidate.id, 'qa/verification.json'));
  const problems = basicQualityProblems(dir, report, { since,
    evidenceRoot: releaseEvidenceDirectory(evidenceRoot, candidate.id) });
  if (packageDigest(dir) !== candidate.entry.digest || playableIdentity(dir, json(path.join(dir, 'ga.json'))).digest !== candidate.buildDigest) {
    problems.push('Game body changed while basic verification was running');
  }
  const checked = checkEntry(candidate.entry, root, { registry: { version: 1, games: [candidate.entry] }, peers: [], evidenceRoot });
  problems.push(...checked.problems);
  return problems;
}

/** Prepare independent evidence and an effective registry; a failure never emits a deployable registry file. */
export async function prepareCommunityCatalog(root, out, options = {}) {
  root = realpathSync(root);
  out = path.resolve(out);
  if (lstatSync(out, { throwIfNoEntry: false })) throw new Error('Community catalog output must be unused');
  const parent = realpathSync(path.dirname(out));
  out = path.join(parent, path.basename(out));
  const originalEvidence = options.evidenceRoot ?? process.env.GA_RELEASE_EVIDENCE_ROOT;
  for (const directory of [path.join(root, 'games'), path.join(root, 'gamehub/evidence'),
    ...(originalEvidence ? [realpathSync(originalEvidence)] : [])]) {
    const physical = lstatSync(directory, { throwIfNoEntry: false }) ? realpathSync(directory) : directory;
    if (inside(physical, out)) throw new Error('Community output must be outside games and existing evidence sources');
  }
  mkdirSync(out);
  const evidenceRoot = path.join(out, 'evidence');
  const result = { registryFile: null, evidenceRoot, added: [], skipped: [], failures: [] };
  try {
    const registry = readRegistry(root), config = readCatalogConfig(root);
    const shape = registryShapeProblems(registry);
    if (shape.length) throw new Error(shape.join('; '));
    if (registry.games.length && !originalEvidence) await prepareReleaseEvidence(evidenceRoot, { root });
    else {
      mkdirSync(evidenceRoot);
      if (registry.games.length) copyDeclaredEvidence(registry, realpathSync(originalEvidence), evidenceRoot);
    }
    const found = communityCandidates(root, { registry, config, publicationPaths: options.publicationPaths ?? [] });
    result.skipped.push(...found.skipped);
    result.failures.push(...found.failures);
    const additions = [];
    const image = options.image ?? process.env.GA_COMMUNITY_VERIFIER_IMAGE ?? 'ga-game-verifier';
    for (const candidate of found.candidates) {
      const work = path.join(out, 'workers', candidate.id);
      const stage = path.join(work, 'package'), siblings = path.join(work, 'catalog');
      const evidenceDir = releaseEvidenceDirectory(evidenceRoot, candidate.id);
      mkdirSync(work, { recursive: true });
      cpSync(candidate.dir, stage, { recursive: true, errorOnExist: true, force: false });
      stageSiblings([], candidate.id, siblings);
      mkdirSync(evidenceDir);
      const name = 'ga-community-' + randomUUID();
      const since = Date.now();
      let verified;
      try {
        const args = communityDockerArgs({ name, image, stage, siblings, evidenceDir });
        verified = spawnSync('docker', args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
          // Docker forwards TERM to container PID 1 and may keep waiting.
          // Stop the client at the deadline so finally can remove this container.
          killSignal: 'SIGKILL', timeout: 10 * 60 * 1000, cwd: fileURLToPath(new URL('../', import.meta.url)) });
        writeFileSync(path.join(work, 'verifier.log'), (verified.stdout ?? '') + (verified.stderr ?? ''));
        writeJson(path.join(work, 'invocation.json'), { image, args, since, status: verified.status, signal: verified.signal,
          packageDigest: candidate.entry.digest, buildDigest: candidate.buildDigest });
        if (verified.error || verified.status !== 0) throw new Error(verified.error?.message ?? `Isolated basic verifier exited ${verified.status ?? verified.signal}; see workers/${candidate.id}/verifier.log`);
        const problems = candidateEvidenceProblems(root, candidate, evidenceRoot, since);
        if (problems.length) throw new Error(problems.join('; '));
        additions.push(candidate.entry);
        result.added.push({ id: candidate.id, path: candidate.path });
      } catch (error) {
        result.failures.push({ id: candidate.id, path: candidate.path, reason: error.message });
      } finally {
        // A timed-out Docker client can leave a daemon-side container; remove only this invocation's unique name.
        spawnSync('docker', ['rm', '--force', name], { stdio: 'ignore', killSignal: 'SIGKILL', timeout: 10_000 });
      }
    }
    if (!result.failures.length) {
      const effective = { ...registry, games: [...registry.games, ...additions] };
      const problems = registryShapeProblems(effective);
      if (problems.length) throw new Error(problems.join('; '));
      const registryFile = path.join(out, 'effective-registry.json');
      writeJson(registryFile, effective);
      result.registryFile = registryFile;
    }
  } catch (error) { result.failures.push({ reason: error.message }); }
  writeJson(path.join(out, 'result.json'), result);
  return result;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [root, out, ...extra] = process.argv.slice(2);
    if (!root || !out || extra.length) throw new Error('Usage: prepare-community-catalog.mjs <registry-root> <unused-output-root>');
    const publicationPaths = process.env.GA_COMMUNITY_PUBLICATION_PATHS ? JSON.parse(process.env.GA_COMMUNITY_PUBLICATION_PATHS) : [];
    const result = await prepareCommunityCatalog(root, out, { publicationPaths });
    console.log(JSON.stringify(result));
    if (result.failures.length) process.exitCode = 1;
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
