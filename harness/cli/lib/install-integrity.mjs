import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
// Editable Python installation creates these files; they are not shipped runtime inputs.
const generated = (name) => ['node_modules', '.git', '.ga-tmp', '__pycache__', '.DS_Store'].includes(name) ||
  name.endsWith('.egg-info') || name.endsWith('.pyc');

function location(packageRoot) {
  if (!lstatSync(packageRoot).isDirectory()) return;
  const root = realpathSync(packageRoot);
  if (path.basename(root) !== 'game-anything' || path.basename(path.dirname(root)) !== 'node_modules') return;
  const workspace = path.resolve(root, '../..');
  return { root, workspace, baseline: path.join(workspace, '.ga-tmp', 'install', 'game-anything-integrity.json') };
}

function inventory(root) {
  const files = {};
  function visit(folder, prefix = '') {
    for (const name of readdirSync(folder).sort()) {
      if (generated(name)) continue;
      const relative = prefix + name;
      const file = path.join(folder, name);
      const stat = lstatSync(file);
      if (stat.isDirectory()) visit(file, relative + '/');
      else files[relative] = stat.isFile() ? { kind: 'file', sha256: hash(readFileSync(file)) }
        : { kind: stat.isSymbolicLink() ? 'symlink' : 'other' };
    }
  }
  visit(root);
  return files;
}

function differences(expected, actual) {
  return [...new Set([...Object.keys(expected), ...Object.keys(actual)])].sort().flatMap((file) => {
    const kind = !Object.hasOwn(actual, file) ? 'missing' : !Object.hasOwn(expected, file) ? 'added'
      : actual[file].kind !== 'file' ? 'type_changed' : expected[file] !== actual[file].sha256 ? 'modified' : undefined;
    return kind ? [{ path: file, kind }] : [];
  });
}

const safePath = (file) => typeof file === 'string' && file.split('/').every(part =>
  part && part !== '.' && part !== '..' && !/[\\:\0]/u.test(part));

/** Inspect the local setup record. This is change detection, not a security signature. */
export function inspectInstallIntegrity(packageRoot) {
  let where;
  try { where = location(packageRoot); }
  catch { return { status: 'untracked', changed: [], reason: 'package_unavailable', summary: 'No installed package is available for comparison.' }; }
  if (!where) return { status: 'untracked', changed: [], reason: 'source_or_linked_package', summary: 'Source or linked checkout; no workspace installation baseline applies.' };
  const { root, baseline } = where;
  const unknown = (reason) => ({ status: 'untracked', changed: [], reason, baseline,
    summary: 'No usable setup baseline. Install the intended package through setup before relying on an installation comparison.' });
  let record;
  try {
    if ([path.dirname(path.dirname(baseline)), path.dirname(baseline)].some(folder => !lstatSync(folder).isDirectory())) {
      return unknown('invalid_baseline');
    }
    if (!lstatSync(baseline).isFile()) return unknown('invalid_baseline');
    record = JSON.parse(readFileSync(baseline, 'utf8'));
  } catch (error) { return unknown(error.code === 'ENOENT' ? 'baseline_missing' : 'invalid_baseline'); }
  if (record?.version !== 1 || record.packageRoot !== root || record.package?.name !== 'game-anything' ||
      !/^[a-f0-9]{64}$/u.test(record.archiveSha256 ?? '') || !Number.isFinite(Date.parse(record.recordedAt)) ||
      !record.files || typeof record.files !== 'object' || Array.isArray(record.files) ||
      !Object.hasOwn(record.files, 'package.json') ||
      Object.entries(record.files).some(([file, digest]) => !safePath(file) || !/^[a-f0-9]{64}$/u.test(digest))) {
    return unknown('invalid_baseline');
  }
  let changed;
  try { changed = differences(record.files, inventory(root)); }
  catch (error) {
    changed = [{ path: error.path ? path.relative(root, error.path).split(path.sep).join('/') : '.', kind: 'unreadable' }];
  }
  return { status: changed.length ? 'modified' : 'intact', changed, baseline,
    recordedAt: record.recordedAt, archiveSha256: record.archiveSha256, files: Object.keys(record.files).length,
    summary: changed.length ? 'Installed package differs from the setup archive. Reinstall the intended package; keep the reported changes for review.'
      : 'Installed package matches the setup archive.' };
}

/** Record only an installation that actually matches the archive chosen by setup. */
export function recordInstallIntegrity(packageRoot, { archive }) {
  const where = location(packageRoot);
  if (!where) throw new Error('An installation baseline needs the workspace node_modules/game-anything directory.');
  const archiveSha256 = hash(readFileSync(archive));
  const scratch = mkdtempSync(path.join(os.tmpdir(), 'ga-install-integrity-'));
  try {
    // setup created this archive with npm pack; no package code is executed here.
    const tar = process.platform === 'win32' ? path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
    execFileSync(tar, ['-xzf', archive, '-C', scratch]);
    const extracted = path.join(scratch, 'package');
    const manifest = JSON.parse(readFileSync(path.join(extracted, 'package.json'), 'utf8'));
    if (manifest.name !== 'game-anything') throw new Error('The setup archive is not a Game-Anything package.');
    const entries = inventory(extracted);
    if (Object.values(entries).some(entry => entry.kind !== 'file')) throw new Error('The setup archive contains a non-file runtime entry.');
    const files = Object.fromEntries(Object.entries(entries).map(([file, entry]) => [file, entry.sha256]));
    const changed = differences(files, inventory(where.root));
    if (changed.length) return { status: 'modified', changed, archiveSha256,
      summary: 'Installation does not match the selected setup archive; the existing baseline was kept.' };
    const current = inspectInstallIntegrity(where.root);
    if (current.status === 'intact' && current.archiveSha256 === archiveSha256) return current;
    const directory = path.dirname(where.baseline);
    for (const folder of [path.dirname(directory), directory]) {
      try { mkdirSync(folder); } catch (error) { if (error.code !== 'EEXIST') throw error; }
      if (!lstatSync(folder).isDirectory()) throw new Error('The installation baseline needs a real workspace directory.');
    }
    const record = { version: 1, packageRoot: where.root, package: { name: manifest.name, version: manifest.version },
      archiveSha256, recordedAt: new Date().toISOString(), files };
    // Preserve the prior record on a deliberate setup upgrade; doctor never writes one.
    const prior = lstatSync(where.baseline, { throwIfNoEntry: false });
    if (prior) {
      if (!prior.isFile()) throw new Error('The installation baseline must be a regular file.');
      const previous = readFileSync(where.baseline);
      const history = path.join(directory, `game-anything-integrity-${hash(previous)}.json`);
      if (!lstatSync(history, { throwIfNoEntry: false })) writeFileSync(history, previous, { flag: 'wx' });
    }
    const temporary = mkdtempSync(path.join(directory, 'integrity-'));
    try {
      const draft = path.join(temporary, 'record.json');
      writeFileSync(draft, JSON.stringify(record, null, 2) + '\n');
      renameSync(draft, where.baseline);
    } finally { rmSync(temporary, { recursive: true, force: true }); }
    return inspectInstallIntegrity(where.root);
  } finally { rmSync(scratch, { recursive: true, force: true }); }
}
