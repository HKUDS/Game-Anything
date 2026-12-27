import {lstatSync, readFileSync, realpathSync} from 'node:fs';
import {cached, save, revisionOf} from './cache.mjs';
import {safeRelative, sha256} from '../reuse-files.mjs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const BUNDLED = fileURLToPath(new URL('../../../reuse/index.json', import.meta.url));
const SITE_CONFIG = fileURLToPath(new URL('../../../../site.json', import.meta.url));
const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
const slug = (value) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value ?? '');
export function catalogShape(index) {
  if (index.version !== 1 || !Array.isArray(index.modules)) throw new Error('Expected a version 1 reuse catalog');
  if (index.schemaVersion !== undefined || index.capabilities !== undefined) {
    if (index.schemaVersion !== 1 || !Array.isArray(index.starters) || !Array.isArray(index.capabilities)) throw Error('Unsupported capability schema version');
    if (revisionOf(index) !== index.revision) throw Error('Catalog revision mismatch');
    const seen = new Set();
    for (const r of index.capabilities) {
      const key = [r.kind,r.id,r.source?.revision].join('/');
      const text = value => typeof value === 'string' && value.trim().length > 0;
      if (!slug(r.source?.game) || !(r.source.author === null || typeof r.source.author === 'string') ||
          !text(r.domain) || !text(r.title) || !text(r.license?.code) || !r.capabilities?.length ||
          !Array.isArray(r.capabilities) || !r.capabilities.every(text) ||
          !Array.isArray(r.lineage) || r.lineage.some(p=>!slug(p.id) || !/^(sha256:)?[a-f0-9]{64}$/.test(p.revision)) ||
          [r.examples,r.previews].some(items=>items !== undefined && (!Array.isArray(items) || !items.every(safeRelative))) ||
          r.schemaVersion !== 1 || !slug(r.id) || seen.has(key) ||
          !['algorithm','generator','system','scene','mechanic','game'].includes(r.kind) ||
          !/^(sha256:)?[a-f0-9]{64}$/.test(r.source?.revision) || !safeRelative(r.source.entry) ||
          !safeRelative(r.license.file) || typeof r.source.editable !== 'boolean') throw Error('Invalid capability ' + r.id);
      seen.add(key);
    }
  }
  const ids = new Set();
  for (const row of index.modules) {
    if (!slug(row.id) || ids.has(row.id) || !safeRelative(row.entry) || !row.entry.includes('/') ||
        !/^[a-f0-9]{64}$/.test(row.revision ?? '') || !row.license || !Array.isArray(row.sources) || !row.sources.length || row.verified !== true) {
      throw new Error(`Invalid reviewed component: ${row.id}`);
    }
    ids.add(row.id);
  }
  for (const row of index.starters ?? []) {
    if (!slug(row.id) || !row.source?.buildDigest || !row.archive) throw new Error('Invalid whole-game starting point');
  }
  return index;
}

function publicCatalogUrl(value, label = 'Reuse catalog') {
  let url;
  try { url = new URL(value); } catch { /* Report the configuration field, not a guessed URL. */ }
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.hash) {
    throw new Error(`${label} must be a public HTTPS URL without credentials or a fragment`);
  }
  return url;
}

function siteCatalog(siteFile) {
  const stat = lstatSync(siteFile, { throwIfNoEntry: false });
  if (!stat) return;
  if (!stat.isFile()) throw new Error('site.json must be a regular JSON file');
  let config;
  try { config = read(siteFile); } catch { throw new Error('site.json must contain valid JSON'); }
  if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('site.json must contain a JSON object');
  const value = config.reuseCatalogUrl;
  if (value === undefined || value === '') return;
  if (typeof value !== 'string') throw new Error('site.json reuseCatalogUrl must be empty or a public HTTPS URL');
  return publicCatalogUrl(value, 'site.json reuseCatalogUrl').href;
}

async function readCatalog(location, {fetchCatalog, offline, cacheDir}) {
  if (typeof location !== 'string' || !location.trim()) throw new Error('Reuse catalog location must be a non-empty local path or HTTPS URL');
  if (/^https:\/\//i.test(location)) {
    const url = publicCatalogUrl(location);
    if (offline) throw Error('Offline mode forbids HTTPS');
    const response = await fetchCatalog(url, { redirect: 'error', signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error(`Reuse catalog returned HTTP ${response.status}`);
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > 2 * 1024 * 1024) throw new Error('Reuse catalog exceeds 2 MiB');
        chunks.push(value);
      }
    } finally { await reader.cancel().catch(() => {}); }
    return { index: catalogShape(JSON.parse(Buffer.concat(chunks).toString('utf8'))), location: url.href, remote: true, cacheDir };
  }
  if (/^\w+:\/\//.test(location)) throw new Error('Reuse catalogs must be local files or HTTPS URLs');
  const file = path.resolve(location);
  if (!lstatSync(file).isFile()) throw new Error('Reuse catalog must be a regular JSON file');
  return { index: catalogShape(read(file)), location: file, root: path.dirname(file), remote: false };
}

// Only the packaged library can resolve a source tree without a ZIP.
// The mapping is process-local and cannot be supplied by a JSON catalog.
const bundledSources = new WeakMap();
export function bundledSource(capability) {
  return bundledSources.get(capability);
}

async function bundledCatalog(options) {
  const local = await readCatalog(BUNDLED, options);
  const root = path.join(local.root, 'generators/expedition');
  const { expedition } = await import('../../../../gamehub/capabilities/expedition.mjs');
  const capabilities = await expedition(root);
  for (const c of capabilities) bundledSources.set(c, root);
  const { starters, feedback, ...reviewed } = local.index;
  const payload = { ...reviewed, starters: [], capabilities };
  local.index = catalogShape({ ...payload, schemaVersion: 1, revision: revisionOf(payload) });
  return local;
}

/** Explicit and environment choices fail visibly; only the configured site default can fall back. */
export async function loadReuseCatalog(location, { env = process.env, siteFile = SITE_CONFIG, fetch = globalThis.fetch, offline = false, cacheDir = env.GA_REUSE_CACHE } = {}) {
  const fetchCatalog = {fetchCatalog: fetch, offline, cacheDir};
  if (location !== undefined) return readCatalog(location, fetchCatalog);
  if (env.GA_REUSE_CATALOG !== undefined && env.GA_REUSE_CATALOG !== '') {
    try { return await readCatalog(env.GA_REUSE_CATALOG, fetchCatalog); }
    catch (error) { throw new Error(`GA_REUSE_CATALOG: ${error.message}`); }
  }
  // AGX rotates current atomically. Keep this index and its relative archives
  // on the same release even when the next sync finishes during adoption.
  if (env.GAMEHUB_ROOT) {
    try {
      const release = realpathSync(path.resolve(env.GAMEHUB_ROOT, 'current'));
      return await readCatalog(path.join(release, 'site/hub/reuse/index.json'), fetchCatalog);
    } catch (error) { throw new Error(`GAMEHUB_ROOT: ${error.message}`); }
  }
  const configured = siteCatalog(siteFile);
  if (!configured) return { ...await bundledCatalog(fetchCatalog), offlineDefault: true };
  const key = sha256(configured) + '.json';
  try {
    const result = await readCatalog(configured, fetchCatalog);
    const index = result.index;
    try { save(cacheDir, key, JSON.stringify({index, digest:sha256(JSON.stringify(index))})); }
    catch (error) { result.cacheError = error.message; }
    return result;
  }
  catch (error) {
    try {
      const bytes = cached(cacheDir, key, 2 * 1024 * 1024 + 256);
      if (bytes) {
        const {index,digest} = JSON.parse(bytes);
        if (digest !== sha256(JSON.stringify(index))) throw Error('Cache checksum mismatch');
        return {index:catalogShape(index), location:configured, remote:true, cacheDir, offline,
          cached:true, fallbackFrom:configured, unavailable:error.message};
      }
    } catch (cause) { error = new Error(error.message + '; cache: ' + cause.message); }
    const bundled = await bundledCatalog(fetchCatalog);
    return { ...bundled, fallbackFrom: configured, unavailable: error.message };
  }
}
