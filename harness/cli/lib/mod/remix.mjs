import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { TARGET } from './adapters/minecraft-java.mjs';
import { parseJsonc } from './adapters/stardew-content-patcher.mjs';

const SKIP = new Set(['.git', '.vs', 'bin', 'obj', '__MACOSX', '.DS_Store', 'Thumbs.db']);
const MAX_FILES = 2000;
const MAX_BYTES = 64 * 1024 * 1024;

/** Reads every file under dir into a Map keyed by its posix path relative to dir. */
export function readTree(dir) {
  const files = new Map();
  let total = 0;
  const walk = (at, rel) => {
    for (const entry of readdirSync(at, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (SKIP.has(entry.name)) continue;
      const full = path.join(at, entry.name);
      const name = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isSymbolicLink()) throw new Error(`${name} is a link; copy the real files instead`);
      if (entry.isDirectory()) walk(full, name);
      else {
        total += statSync(full).size;
        if (files.size >= MAX_FILES || total > MAX_BYTES) throw new Error('the mod is larger than 2000 files or 64 MB');
        files.set(name, readFileSync(full));
      }
    }
  };
  walk(dir, '');
  return files;
}

/** Hash of a file tree: stable across machines, recorded in plan.json. */
export function treeDigest(files) {
  const hash = createHash('sha256');
  for (const name of [...files.keys()].sort()) hash.update(`${name}\0${createHash('sha256').update(files.get(name)).digest('hex')}\n`);
  return hash.digest('hex');
}

const identifier = (name) => name.replace(/[^A-Za-z0-9_]/g, '').replace(/^(\d)/, '_$1');

/** Works out which game an existing mod is for. Returns { adapter, baseName } or null. */
export function detect(files, folderName) {
  const names = [...files.keys()];
  const text = (name) => String(files.get(name) ?? '');
  if (names.includes('pack.mcmeta') && names.some((name) => name.startsWith('data/'))) return { adapter: 'minecraft-java', baseName: folderName };
  if (names.includes('manifest.json')) {
    try {
      const manifest = parseJsonc(files.get('manifest.json'));
      const contentPack = manifest.ContentPackFor?.UniqueID?.toLowerCase() === 'pathoschild.contentpatcher' && files.has('content.json');
      const smapiMod = typeof manifest.EntryDll === 'string' && /^[^\\/:*?"<>|]+\.dll$/i.test(manifest.EntryDll) && files.has(manifest.EntryDll);
      if (typeof manifest.UniqueID === 'string' && manifest.UniqueID.trim() && (contentPack || smapiMod)) {
        return { adapter: 'stardew-smapi', baseName: String(manifest.Name ?? folderName).replace(/^\[CP\]\s*/, '').replace(/[\\/:*?"<>|]/g, '').trim() };
      }
    } catch { /* not a SMAPI manifest */ }
  }
  if (names.includes('fxmanifest.lua')) return { adapter: 'fivem', baseName: folderName.replace(/[^A-Za-z0-9_-]/g, '-') };
  if (names.some((name) => !name.includes('/') && name.endsWith('.modinfo'))) return { adapter: 'civilization-vi', baseName: identifier(folderName) };
  if (names.includes('build.txt') && names.some((name) => !name.includes('/') && name.endsWith('.csproj'))) {
    const csproj = names.find((name) => !name.includes('/') && name.endsWith('.csproj'));
    return { adapter: 'tmodloader', baseName: identifier(csproj.slice(0, -'.csproj'.length)), modClass: names.filter((n) => n.endsWith('.cs')).map(text).join('\n').match(/class (\w+)\s*:\s*Mod\b/)?.[1] };
  }
  if (names.some((name) => name.startsWith('Source/') && name.endsWith('.cs') && /:\s*IUserMod\b/.test(text(name)))) return { adapter: 'cities-skylines-i', baseName: identifier(folderName) };
  return null;
}

/** Checks advertised base-version requirements that the adapter can establish offline. */
export function baseTargetProblem(base, host) {
  if (base.adapter !== host.adapter) return null;
  if (base.adapter === 'minecraft-java') {
    let pack;
    try { pack = JSON.parse(String(base.files.get('pack.mcmeta'))).pack; } catch { /* diagnosed below */ }
    const supported = pack?.supported_formats;
    const min = typeof supported === 'number' ? supported : Array.isArray(supported) ? supported[0] : supported?.min_inclusive;
    const max = typeof supported === 'number' ? supported : Array.isArray(supported) ? supported[1] : supported?.max_inclusive;
    if (pack?.pack_format !== TARGET.packFormat && !(min <= TARGET.packFormat && TARGET.packFormat <= max)) {
      return `the base pack does not support data pack format ${TARGET.packFormat}`;
    }
  }
  if (base.adapter === 'stardew-smapi') {
    const manifest = parseJsonc(base.files.get('manifest.json'));
    for (const [key, targetVersion] of [['MinimumGameVersion', host.target.gameVersion], ['MinimumApiVersion', host.target.loaderVersion]]) {
      const required = manifest[key];
      // A published major/minor line leaves the exact patch open.
      const minimumLine = required?.match?.(/^\d+\.\d+/)?.[0];
      if (minimumLine && minimumLine.localeCompare(targetVersion, 'en', { numeric: true }) > 0) {
        return `the base requires ${key} ${required}`;
      }
    }
  }
  return null;
}

/** Opens a mod folder or ZIP. Returns { files, folderName, adapter, baseName } or throws. */
export function openBase(modPath) {
  const full = path.resolve(modPath);
  if (!existsSync(full)) throw new Error(`no mod at ${full}`);
  let dir = full;
  let temp = null;
  let folderName = path.basename(full).replace(/\.zip$/i, '');
  try {
    if (statSync(full).isFile()) {
      if (!/\.zip$/i.test(full)) throw new Error('give the mod folder or a .zip of it');
      temp = mkdtempSync(path.join(tmpdir(), 'ga-mod-base-'));
      const listing = execFileSync('unzip', ['-Z1', full], { encoding: 'utf8' }).split('\n').filter(Boolean);
      if (listing.some((name) => name.includes('..') || name.startsWith('/'))) throw new Error('the ZIP has unsafe paths');
      execFileSync('unzip', ['-q', full, '-d', temp]);
      dir = temp;
    }
    // Players often zip the mod folder itself: step into a lone folder until something looks like a mod.
    let files = readTree(dir);
    let found = detect(files, folderName);
    for (;;) {
      if (found) break;
      const entries = readdirSync(dir).filter((name) => !SKIP.has(name));
      if (entries.length !== 1 || !statSync(path.join(dir, entries[0])).isDirectory()) break;
      dir = path.join(dir, entries[0]);
      folderName = entries[0];
      files = readTree(dir);
      found = detect(files, folderName);
    }
    if (!found) throw new Error('could not tell which game this mod is for (looked for pack.mcmeta, a Stardew Valley manifest, fxmanifest.lua, a .modinfo, build.txt with a .csproj, or Source/*.cs with an IUserMod)');
    if (!found.baseName) throw new Error('the mod folder name has no usable letters');
    return { files, folderName, ...found };
  } finally {
    if (temp) rmSync(temp, { recursive: true, force: true });
  }
}
