// One coherent open asset family for a game: a whole open-licence pack (cast, props, ground, UI drawn by
// one hand) instead of single search hits that never match. The curated list lives in
// harness/tools/art-recipes/families.json; every archive is pinned by SHA-256. A pack is downloaded once
// into a local cache, verified, read in memory, and the chosen files go into the package through
// fetchAsset (ledger entry with author, licence, page, archive member and per-file SHA-256), with one
// credit in THIRD_PARTY_NOTICES.md. Nothing else in the package changes.
import { createHash } from 'node:crypto';
import { appendFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { OPEN_ASSET_LICENSE, ledgerPath, loadManifest } from '../../tools/assets.mjs';
import { downloadPinned, fetchAsset } from './assets-fetch.mjs';
import { noticesFile } from './art-search.mjs';

export const FAMILIES_FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../tools/art-recipes/families.json');
const MEMBER_MAX = 16 * 1024 * 1024;
const ARCHIVE_UNPACKED_MAX = 256 * 1024 * 1024;
const FAMILY_KINDS = new Set(['sprite', 'tile', 'background', 'ui', 'icon', 'font']);
const ROLES = new Set(['characters', 'props', 'tiles', 'backgrounds', 'ui', 'effects', 'fonts']);
const slug = (text) => String(text ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'folder';
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

/**
 * Read and check the family registry.
 * Args: file: registry path (tests pass their own).
 * Returns: { version, families: [...] }; throws on the first malformed entry.
 */
export function loadFamilies(file = FAMILIES_FILE) {
  const registry = JSON.parse(readFileSync(file, 'utf8'));
  const ids = new Set();
  for (const f of registry.families ?? []) {
    const where = `families.json ${f.id ?? '(no id)'}`;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(f.id ?? '') || ids.has(f.id)) throw new Error(`${where}: id must be a unique lowercase slug`);
    ids.add(f.id);
    for (const field of ['title', 'author', 'license', 'licenseUrl', 'pageUrl', 'downloadUrl', 'licenseEvidence']) {
      if (typeof f[field] !== 'string' || !f[field].trim()) throw new Error(`${where}: missing ${field}`);
    }
    if (!OPEN_ASSET_LICENSE.test(f.license)) throw new Error(`${where}: licence ${f.license} cannot ship`);
    for (const field of ['licenseUrl', 'pageUrl', 'downloadUrl']) {
      if (!/^https:\/\/\S+$/.test(f[field])) throw new Error(`${where}: ${field} must be an HTTPS URL`);
    }
    if (!/^[a-f0-9]{64}$/.test(f.sha256 ?? '')) throw new Error(`${where}: sha256 needs 64 lowercase hex characters`);
    if (!Number.isSafeInteger(f.bytes) || f.bytes < 1) throw new Error(`${where}: bytes must be the archive size`);
    if (!Array.isArray(f.covers) || !f.covers.length || f.covers.some((c) => !ROLES.has(c))) {
      throw new Error(`${where}: covers must list roles from ${[...ROLES].join(', ')}`);
    }
    if (!Array.isArray(f.look) || !f.look.length) throw new Error(`${where}: look needs keywords`);
    if (!Array.isArray(f.palette) || f.palette.some((c) => !/^#[0-9a-f]{6}$/.test(c))) throw new Error(`${where}: palette needs #rrggbb colours`);
    const groups = new Set();
    for (const g of f.groups ?? []) {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(g.id ?? '') || groups.has(g.id)) throw new Error(`${where}: group ids must be unique slugs`);
      groups.add(g.id);
      if (!FAMILY_KINDS.has(g.kind)) throw new Error(`${where} ${g.id}: kind must be one of ${[...FAMILY_KINDS].join(', ')}`);
      if (!Array.isArray(g.include) || !g.include.length) throw new Error(`${where} ${g.id}: include needs at least one pattern`);
      if (g.folder !== undefined && !(Number.isInteger(g.folder) && g.folder >= 0)) throw new Error(`${where} ${g.id}: folder must be a folder index`);
    }
    if (!groups.size) throw new Error(`${where}: needs at least one group`);
  }
  return registry;
}

/**
 * Read a ZIP archive held in memory (stored and deflated members; no ZIP64, no encryption).
 * Args: bytes: the archive.
 * Returns: Map of member name → { size, read() }; directories are left out.
 */
export function readZip(bytes) {
  const minEnd = Math.max(0, bytes.length - 22 - 0xffff);
  let end = -1;
  for (let i = bytes.length - 22; i >= minEnd; i--) if (bytes.readUInt32LE(i) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error('not a ZIP archive (no end of central directory)');
  const count = bytes.readUInt16LE(end + 10);
  let at = bytes.readUInt32LE(end + 16);
  if (count === 0xffff || at === 0xffffffff) throw new Error('ZIP64 archives are not supported');
  const members = new Map();
  let unpacked = 0;
  for (let n = 0; n < count; n++) {
    if (at + 46 > bytes.length || bytes.readUInt32LE(at) !== 0x02014b50) throw new Error('corrupt ZIP central directory');
    const flags = bytes.readUInt16LE(at + 8);
    const method = bytes.readUInt16LE(at + 10);
    const packed = bytes.readUInt32LE(at + 20);
    const size = bytes.readUInt32LE(at + 24);
    const nameLength = bytes.readUInt16LE(at + 28);
    const skip = nameLength + bytes.readUInt16LE(at + 30) + bytes.readUInt16LE(at + 32);
    const local = bytes.readUInt32LE(at + 42);
    const name = bytes.toString(flags & 0x800 ? 'utf8' : 'latin1', at + 46, at + 46 + nameLength).replace(/\\/g, '/');
    at += 46 + skip;
    if (name.endsWith('/')) continue;
    if (flags & 1) throw new Error(`${name}: encrypted ZIP members are not supported`);
    if (![0, 8].includes(method)) throw new Error(`${name}: unsupported ZIP compression method ${method}`);
    if (size > MEMBER_MAX) throw new Error(`${name}: member is larger than ${MEMBER_MAX} bytes`);
    unpacked += size;
    if (unpacked > ARCHIVE_UNPACKED_MAX) throw new Error(`archive unpacks to more than ${ARCHIVE_UNPACKED_MAX} bytes`);
    members.set(name, {
      size,
      read() {
        if (bytes.readUInt32LE(local) !== 0x04034b50) throw new Error(`${name}: corrupt ZIP local header`);
        const start = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28);
        const data = bytes.subarray(start, start + packed);
        const body = method === 0 ? Buffer.from(data) : inflateRawSync(data, { maxOutputLength: Math.max(size, 1) });
        if (body.length !== size) throw new Error(`${name}: unpacked size does not match the ZIP directory`);
        return body;
      },
    });
  }
  return members;
}

/** Glob to RegExp: `*` stays inside one folder, `**` crosses folders, `?` is one character. */
export function globPattern(glob) {
  const source = glob.split(/(\*\*|\*|\?)/).map((part) => (part === '**' ? '.*' : part === '*' ? '[^/]*' : part === '?' ? '[^/]'
    : part.replace(/[.+^${}()|[\]\\]/g, '\\$&'))).join('');
  return new RegExp(`^${source}$`);
}

/**
 * Which archive members a family import brings in, and where they land.
 * Args: family: registry entry; names: member names in the archive; only: group ids (default: all).
 * Returns: [{ group, kind, member, out }] with out = family/<id>/<group>/[<folder>/]<file name>.
 */
export function planFamily(family, names, { only } = {}) {
  const all = [...names];
  const wanted = only?.length ? only : family.groups.map((g) => g.id);
  const unknown = wanted.filter((id) => !family.groups.some((g) => g.id === id));
  if (unknown.length) throw new Error(`${family.id} has no group ${unknown.join(', ')} (groups: ${family.groups.map((g) => g.id).join(', ')})`);
  const plan = [];
  for (const group of family.groups.filter((g) => wanted.includes(g.id))) {
    const include = group.include.map(globPattern);
    const exclude = (group.exclude ?? []).map(globPattern);
    const members = all.filter((n) => include.some((p) => p.test(n)) && !exclude.some((p) => p.test(n))).sort();
    if (!members.length) throw new Error(`${family.id} ${group.id}: no archive member matches ${group.include.join(', ')}`);
    const seen = new Map();
    for (const member of members) {
      const parts = member.split('/');
      // folder: N keeps the archive's N-th folder (as a slug) so same-named files of different characters stay apart.
      const sub = Number.isInteger(group.folder) ? `${slug(parts[group.folder])}/` : '';
      const rel = `${sub}${parts.at(-1)}`;
      if (seen.has(rel)) throw new Error(`${family.id} ${group.id}: ${member} and ${seen.get(rel)} share a file name`);
      seen.set(rel, member);
      plan.push({ group: group.id, kind: group.kind, member, out: `family/${family.id}/${group.id}/${rel}` });
    }
  }
  return plan;
}

const statOf = (file) => lstatSync(file, { throwIfNoEntry: false });

/**
 * The family archive's verified bytes: from the cache when present, else downloaded and cached.
 * Args: family: registry entry; cache: directory of archives named by SHA-256;
 *   allowLoopback: tests only.
 */
export async function familyArchive(family, { cache, allowLoopback = false } = {}) {
  const cached = cache && path.join(cache, family.sha256);
  if (cached && statOf(cached)?.isFile()) {
    const bytes = readFileSync(cached);
    if (sha(bytes) !== family.sha256) throw new Error(`cached archive ${cached} does not match the pinned sha256; delete it and retry`);
    return { bytes, cached: true };
  }
  const bytes = await downloadPinned(family.downloadUrl, { sha256: family.sha256, allowLoopback });
  if (cached) {
    mkdirSync(cache, { recursive: true });
    const staged = `${cached}.${process.pid}.part`;
    writeFileSync(staged, bytes);
    renameSync(staged, cached);
  }
  return { bytes, cached: false };
}

function recordFamilyNotice(pkg, family, entries) {
  const file = noticesFile(pkg);
  const heading = `## ${family.title} (family:${family.id})`;
  const text = statOf(file) ? readFileSync(file, 'utf8') : '';
  if (text.split(/\r?\n/).includes(heading)) return file;
  const folders = [...new Set(entries.map((e) => path.posix.dirname(ledgerPath(path.dirname(file), pkg.path('game', 'assets', e.path)))))];
  const lines = [heading, '', `${family.author} · ${family.pageUrl} · ${family.license}`, '', `Licence: ${family.licenseUrl}`, '',
    `Archive: ${family.downloadUrl} (sha256 ${family.sha256})`, '', `Files: ${folders.map((f) => `${f}/`).join(', ')}`];
  const lead = !text ? '# Third-party notices\n\n' : text.endsWith('\n\n') ? '' : text.endsWith('\n') ? '\n' : '\n\n';
  appendFileSync(file, `${lead}${lines.join('\n')}\n`);
  return file;
}

/**
 * Bring a family's chosen groups into a package (from loadPackage) as reuse assets. A second run
 * with the same groups changes nothing.
 * Args: family: registry entry; only: group ids; cache: archive cache directory; dryRun: plan only;
 *   allowLoopback: tests only.
 * Returns: { plan, added, kept, notices, cached }.
 */
export async function importFamily(pkg, family, { only, cache, dryRun = false, allowLoopback = false } = {}) {
  const { bytes, cached } = await familyArchive(family, { cache, allowLoopback });
  const members = readZip(bytes);
  const plan = planFamily(family, members.keys(), { only });
  if (dryRun) return { plan, added: [], kept: [], notices: null, cached };
  const pageUrl = new URL(family.pageUrl).href;
  const stage = mkdtempSync(path.join(os.tmpdir(), 'ga-family-'));
  const added = [];
  const kept = [];
  const already = new Map((loadManifest(pkg)?.assets ?? []).filter((a) => a.source?.url === pageUrl && a.source.downloadUrl)
    .map((a) => [a.source.downloadUrl, a]));
  try {
    for (const step of plan) {
      const memberUrl = `${family.downloadUrl}#${encodeURI(step.member)}`;
      const prior = already.get(new URL(memberUrl).href);
      if (prior) { kept.push(prior); continue; }
      const body = members.get(step.member).read();
      const digest = sha(body);
      writeFileSync(path.join(stage, digest), body);
      const { entry } = await fetchAsset(pkg, {
        url: memberUrl, sourceUrl: family.pageUrl, license: family.license, author: family.author,
        out: step.out, kind: step.kind, sha256: digest, pinnedCache: stage, sourceKind: 'reuse',
      });
      added.push(entry);
    }
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
  const notices = added.length || kept.length ? recordFamilyNotice(pkg, family, [...added, ...kept]) : null;
  return { plan, added, kept, notices, cached };
}

/** Where downloaded family archives are kept: GA_ART_FAMILY_CACHE, else .ga-tmp/art-family in the working folder. */
export function familyCache(env = process.env) {
  return env.GA_ART_FAMILY_CACHE?.trim() || path.resolve('.ga-tmp/art-family');
}
