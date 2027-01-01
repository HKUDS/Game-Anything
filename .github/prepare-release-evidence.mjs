// Stage declared release inputs outside the game/site. This is not release admission.
import { createHash } from 'node:crypto';
import { constants, closeSync, fstatSync, lstatSync, mkdirSync, openSync, readFileSync,
  realpathSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { detachedEvidenceDigest, registryShapeProblems } from '../harness/cli/lib/registry.mjs';

const repository = fileURLToPath(new URL('../', import.meta.url));
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const digest = (value) => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);
const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function relativePath(value) {
  if (typeof value !== 'string' || !value.split('/').every((part) =>
    part && part !== '.' && part !== '..' && !/[\\:\0]/.test(part))) {
    throw new Error(`Expected a relative file path: ${JSON.stringify(value)}`);
  }
  return value;
}

function regularFile(root, relative) {
  const parts = relativePath(relative).split('/');
  let file = root;
  for (let i = 0; i < parts.length; i++) {
    file = path.join(file, parts[i]);
    const stat = lstatSync(file);
    if (i === parts.length - 1 ? !stat.isFile() : !stat.isDirectory()) {
      throw new Error(`${relative}: expected regular files/directories, without symlinks`);
    }
  }
  const fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    if (!fstatSync(fd).isFile()) throw new Error(`${relative}: expected a regular file`);
    return readFileSync(fd);
  } finally { closeSync(fd); }
}

function readJson(root, relative) {
  try { return JSON.parse(regularFile(root, relative).toString('utf8')); }
  catch (error) { throw new Error(`${relative}: ${error.message}`); }
}

function fileShape(row) {
  if (!object(row) || !/^[a-f0-9]{64}$/.test(row.sha256) ||
      !Number.isSafeInteger(row.bytes) || row.bytes < 0) {
    throw new Error('Each evidence file needs a fixed sha256 and byte count');
  }
  relativePath(row.path);
}

function checkBytes(bytes, row) {
  if (bytes.length !== row.bytes || sha256(bytes) !== row.sha256) {
    throw new Error(`${row.path}: evidence byte count or sha256 changed`);
  }
  return bytes;
}

function referenceUrl(row) {
  let url;
  try { url = new URL(row.url); } catch { throw new Error(`${row.path}: expected an HTTPS reference URL`); }
  if (url.protocol !== 'https:' || url.username || url.password || url.hash) {
    throw new Error(`${row.path}: reference URL must use HTTPS without credentials or fragments`);
  }
  if (row.steamApp !== undefined && (typeof row.steamApp !== 'string' || !/^\d+$/.test(row.steamApp) ||
      url.origin !== 'https://shared.akamai.steamstatic.com' ||
      !url.pathname.startsWith(`/store_item_assets/steam/apps/${row.steamApp}/`) ||
      row.path !== `design/refs/${row.steamApp}.jpg`)) {
    throw new Error(`${row.path}: unexpected Steam reference source`);
  }
  return url;
}

async function referenceBytes(row, fetchImpl) {
  const url = referenceUrl(row);
  const response = await fetchImpl(url.href, {
    redirect: 'manual', credentials: 'omit', referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(20_000),
  });
  if (response.redirected || (response.status >= 300 && response.status < 400) ||
      (response.url && response.url !== url.href)) {
    await response.body?.cancel();
    throw new Error(`${row.path}: reference redirects are not allowed`);
  }
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`${row.path}: reference HTTP ${response.status}`);
  }
  const chunks = [];
  let size = 0;
  if (response.body) for await (const chunk of response.body) {
    const bytes = Buffer.from(chunk);
    size += bytes.length;
    if (size > row.bytes) throw new Error(`${row.path}: reference exceeds its declared byte count`);
    chunks.push(bytes);
  }
  return checkBytes(Buffer.concat(chunks, size), row);
}

function planEvidence(root) {
  const registry = readJson(root, 'registry.json');
  const problems = registryShapeProblems(registry);
  if (problems.length) throw new Error(problems.join('\n'));
  const index = readJson(root, 'gamehub/evidence/index.json');
  if (index?.version !== 1 || !Array.isArray(index.games)) throw new Error('Expected release evidence index version 1');
  const entries = new Map(registry.games.map((entry) => [entry.id, entry]));
  const seen = new Set();
  const plan = [];
  for (const game of index.games) {
    if (!object(game) || typeof game.id !== 'string' || seen.has(game.id)) throw new Error('Duplicate or invalid evidence game ID');
    seen.add(game.id);
    const entry = entries.get(game.id);
    if (!entry) throw new Error(`${game.id}: evidence source has no current registry listing`);
    if (!digest(game.packageDigest) || !digest(game.buildDigest) || entry.digest !== game.packageDigest) {
      throw new Error(`${game.id}: evidence package digest does not match the current registry listing`);
    }
    if (!Array.isArray(game.files) || !Array.isArray(game.references)) throw new Error(`${game.id}: expected files and references arrays`);
    const destinations = new Set();
    const files = game.files.map((row) => {
      fileShape(row);
      const bytes = checkBytes(regularFile(root, row.source), row);
      return { ...row, data: bytes };
    });
    for (const row of [...files, ...game.references]) {
      fileShape(row);
      if (destinations.has(row.path)) throw new Error(`${game.id}: duplicate evidence destination ${row.path}`);
      destinations.add(row.path);
    }
    for (const destination of destinations) {
      const parts = destination.split('/');
      parts.pop();
      while (parts.length) {
        if (destinations.has(parts.join('/'))) throw new Error(`${game.id}: evidence destination collides with a directory`);
        parts.pop();
      }
    }
    for (const reference of game.references) referenceUrl(reference);
    const reportFile = files.find((row) => row.path === entry.verification.report);
    if (!reportFile) throw new Error(`${game.id}: declare the registry verification report as a local evidence file`);
    const report = JSON.parse(reportFile.data.toString('utf8'));
    if (report.game !== game.id || report.gameVersion !== entry.version ||
        report.digest !== game.packageDigest || report.buildDigest !== game.buildDigest) {
      throw new Error(`${game.id}: verification report identity is stale or differs from the evidence index`);
    }
    if (report.evidenceDigest !== undefined && !digest(report.evidenceDigest)) throw new Error(`${game.id}: invalid evidenceDigest`);
    plan.push({ ...game, files, report });
  }
  for (const id of entries.keys()) if (!seen.has(id)) {
    throw new Error(`${id}: missing release evidence descriptor in gamehub/evidence/index.json; add the pinned inputs for this registry listing`);
  }
  // Standalone launch routes are inputs for a fresh measurement. They never
  // provide a report, trust decision, or a community registry listing.
  const routes = new Map();
  for (const row of index.launchAudio ?? []) {
    const id = row?.id;
    if (!['circuits', 'ecology'].includes(id) || entries.has(id) || routes.has(id)) {
      throw new Error('Unexpected or duplicate launch audio ID');
    }
    const file = {path:'qa/audio-route.json', sha256:row.sha256, bytes:row.bytes};
    fileShape(file);
    const bytes = regularFile(root, 'gamehub/evidence/' + id + '/' + file.path);
    routes.set(id, checkBytes(bytes, file));
  }
  return {plan, routes};
}

/** Copy only pinned inputs. Call registryAdmission separately for actual release approval. */
export async function prepareReleaseEvidence(out, { root = repository, fetchImpl = globalThis.fetch } = {}) {
  root = realpathSync(root);
  const requested = path.resolve(out);
  const output = path.join(realpathSync(path.dirname(requested)), path.basename(requested));
  if (lstatSync(output, { throwIfNoEntry: false })) throw new Error('Release evidence output must be unused');
  for (const directory of [path.join(root, 'games'), path.join(root, 'gamehub/evidence')]) {
    const relative = path.relative(directory, output);
    if (relative === '' || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative))) {
      throw new Error('Release evidence output must be outside game packages and evidence sources');
    }
  }
  const {plan, routes} = planEvidence(root);
  mkdirSync(output);
  try {
    for (const [id, bytes] of routes) {
      const qa = path.join(output, id, 'qa');
      mkdirSync(qa, {recursive:true});
      writeFileSync(path.join(qa, 'audio-route.json'), bytes, {flag:'wx'});
    }
    for (const game of plan) {
      const destination = path.join(output, game.id);
      mkdirSync(destination);
      const write = (row, bytes) => {
        const file = path.join(destination, row.path);
        mkdirSync(path.dirname(file), { recursive: true });
        writeFileSync(file, bytes, { flag: 'wx' });
      };
      for (const row of game.files) write(row, row.data);
      for (const row of game.references) write(row, await referenceBytes(row, fetchImpl));
      if (game.report.evidenceDigest !== undefined && detachedEvidenceDigest(destination) !== game.report.evidenceDigest) {
        throw new Error(`${game.id}: staged evidence does not match verification evidenceDigest`);
      }
    }
  } catch (error) {
    rmSync(output, { recursive: true, force: true });
    throw error;
  }
  return { root: output, games: plan.length, files: routes.size + plan.reduce((n, game) => n + game.files.length + game.references.length, 0) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [out, root, ...extra] = process.argv.slice(2);
    if (!out || extra.length) throw new Error('Usage: node .github/prepare-release-evidence.mjs <unused-output-root> [registry-root]');
    console.log(JSON.stringify(await prepareReleaseEvidence(out, { root })));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
