import { createHash } from 'node:crypto';
import { constants, copyFileSync, cpSync, createReadStream, existsSync, linkSync, lstatSync,
  mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { buildOfflineArchive, writeOfflineLauncher, zipDirectory } from '../../../gamehub/offline/archive.mjs';
import { isPrivateAssetSource } from './assets.mjs';
import { addExportControl, exportControlDir, exportControlSource } from './export-control.mjs';
import { isPackageBodyPath } from './package-layout.mjs';
import { openBrowser, UsageError } from './runtime.mjs';
import { shareOnNetlify } from './share-netlify.mjs';

function exportPath(out, root, share) {
  const requested = path.resolve(out);
  if (path.extname(requested).toLowerCase() !== '.zip') throw new UsageError('--out needs a .zip file path');
  const parent = realpathSync(path.dirname(requested));
  const relative = path.relative(root, parent).split(path.sep);
  if (relative[0] === 'game') throw new UsageError('export output must be outside game/');
  const zip = path.join(parent, path.basename(requested));
  const existing = lstatSync(zip, { throwIfNoEntry: false });
  if (existing && !(share && existing.isFile())) throw new UsageError(`export already exists: ${zip}`);
  return zip;
}

async function zipDigest(file) {
  const hash = createHash('sha256');
  const flags = constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK;
  for await (const chunk of createReadStream(file, { flags })) hash.update(chunk);
  return hash.digest('hex');
}

async function saveExport(archive, zip, bytes, share) {
  try {
    linkSync(archive, zip);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    if (!share) throw new UsageError(`export already exists: ${zip}`);
    const existing = lstatSync(zip, { throwIfNoEntry: false });
    if (existing?.isFile() && existing.size === bytes) {
      const previous = await zipDigest(zip).catch(() => null);
      if (previous && previous === await zipDigest(archive)) return;
    }
    throw new UsageError(`existing ZIP differs from this export: ${zip}. Use --out to keep both builds.`);
  }
}

function stageGame(root, staged) {
  const source = path.join(root, 'game');
  if (!lstatSync(source, { throwIfNoEntry: false })?.isDirectory()) {
    throw new UsageError('export needs a real game/ directory');
  }
  mkdirSync(staged);
  cpSync(source, path.join(staged, 'game'), {
    recursive: true,
    filter(file) {
      if (file === source) return true;
      const relative = path.relative(root, file).split(path.sep).join('/');
      if (!isPackageBodyPath(relative)) return false;
      const stat = lstatSync(file);
      if (/[\\:\x00-\x1f]/.test(relative) || !(stat.isFile() || stat.isDirectory())) {
        throw new UsageError(`invalid playable path for export: ${relative}`);
      }
      return true;
    },
  });
  for (const name of readdirSync(root)) {
    if (!/^(?:LICENSE|LICENCE|COPYING|NOTICE|THIRD[-_]PARTY[-_]NOTICES)(?:$|[-_.])/.test(name) ||
        !isPackageBodyPath(name)) continue;
    const file = path.join(root, name);
    if (lstatSync(file).isFile()) copyFileSync(file, path.join(staged, name));
  }
}

function shareGame(pkg, staged, archive) {
  const { id, entry } = pkg.manifest;
  const sources = pkg.requirements?.ruleSources;
  const privateRule = Array.isArray(sources) ? sources.findIndex((source) => source?.scope === 'private') : -1;
  if (privateRule >= 0) throw new Error(`ruleSources[${privateRule}] is private and cannot be shared online`);

  const ledger = path.join(staged, 'game/assets/manifest.json');
  if (existsSync(ledger)) {
    let rows;
    try { rows = JSON.parse(readFileSync(ledger, 'utf8'))?.assets; }
    catch { throw new Error('game/assets/manifest.json must be readable JSON before sharing'); }
    const privateAsset = Array.isArray(rows) && rows.find((row) => isPrivateAssetSource(row?.source));
    if (privateAsset) throw new Error(`game/assets/${privateAsset.path}: private owner-authorized assets cannot be shared online`);
  }

  const assets = path.join(staged, exportControlDir);
  const filename = `${id}.zip`;
  mkdirSync(assets);
  writeFileSync(path.join(assets, 'control.js'), exportControlSource);
  linkSync(archive, path.join(assets, filename));
  const html = path.join(staged, entry);
  writeFileSync(html, addExportControl(readFileSync(html, 'utf8'), {
    download: `/${exportControlDir}/${filename}`, filename,
  }));

  const deployment = path.join(path.dirname(archive), 'site.zip');
  zipDirectory(staged, deployment);
  return shareOnNetlify(deployment);
}

export async function exportGame(pkg, { out, share } = {}) {
  const { id, entry } = pkg.manifest;
  if (typeof id !== 'string' || !/^[a-z0-9-]+$/.test(id)) {
    throw new UsageError('export needs a game ID containing only lowercase letters, numbers and hyphens');
  }
  if (typeof entry !== 'string' || !entry.startsWith('game/') || !entry.endsWith('.html') ||
      !entry.split('/').every((part) => part && !part.startsWith('.') && !/[\\:\x00-\x1f]/.test(part)) ||
      !isPackageBodyPath(entry)) throw new UsageError('export entry must be an HTML file inside game/');
  const root = realpathSync(pkg.root);
  const zip = exportPath(out ?? `${id}.zip`, root, share);
  const work = mkdtempSync(path.join(path.dirname(zip), '.ga-export-'));
  try {
    const staged = path.join(work, 'package');
    const archive = path.join(work, 'game.zip');
    stageGame(root, staged);
    if (!lstatSync(path.join(staged, entry), { throwIfNoEntry: false })?.isFile()) {
      throw new UsageError(`missing playable entry: ${entry}`);
    }
    writeOfflineLauncher(staged, entry, typeof pkg.manifest.title === 'string' ? pkg.manifest.title : id);
    writeFileSync(path.join(staged, 'README.txt'),
      'Extract the entire ZIP and open index.html in desktop Chrome or Chromium.\n' +
      '请完整解压 ZIP，再用桌面版 Chrome 或 Chromium 打开 index.html。\n');

    const browser = await openBrowser('chromium');
    let result;
    try {
      result = await buildOfflineArchive(browser, { staged, archive, entry, reproducible: true,
        languages: { locales: pkg.languages.locales, defaultLocale: pkg.languages.default } });
    } catch (error) {
      if (error.code === 'ENOENT' && ['zip', 'unzip'].includes(error.path)) {
        throw new UsageError(`install the ${error.path} command and retry`);
      }
      throw error;
    } finally {
      await browser.close();
    }
    if (result.failure) {
      const step = result.failure === 'bundling' ? 'Offline bundling' : 'Offline launch check';
      return { error: `${step} failed: ${result.reason}` };
    }
    await saveExport(archive, zip, result.bytes, share);
    const exported = { zip, bytes: result.bytes };
    if (share) {
      try { exported.shareUrl = await shareGame(pkg, staged, archive); }
      catch (error) { exported.shareError = error.message; }
    }
    return exported;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
