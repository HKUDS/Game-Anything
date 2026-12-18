// Search open-licence asset libraries before making new art, then bring a chosen result into a
// package through fetchAsset so its download safety, licence check and ledger rules apply.
// Every use also writes the credit into the THIRD_PARTY_NOTICES.md that the asset gate reads.
import { appendFileSync, closeSync, lstatSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { OPEN_ASSET_LICENSE, ledgerPath, loadManifest, manifestPath } from '../../tools/assets.mjs';
import { fetchAsset } from './assets-fetch.mjs';

const USER_AGENT = 'game-anything-asset-search';
const CC0_URL = 'https://creativecommons.org/publicdomain/zero/1.0/';
const FREESOUND_NOTE = 'Freesound HQ preview, not the original upload (originals need OAuth2)';
export const SEARCH_KINDS = ['image', 'sprite', 'texture', 'hdri', 'model', 'sound', 'music'];
const AUDIO = ['ogg', 'mp3', 'wav', 'flac', 'opus', 'm4a'];
const KIND_FORMATS = {
  image: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'],
  sprite: ['png', 'webp', 'gif', 'svg'],
  texture: ['png', 'jpg', 'jpeg', 'webp', 'zip'],
  hdri: ['hdr', 'exr', 'zip'],
  model: ['glb', 'gltf', 'zip'],
  sound: AUDIO,
  music: AUDIO,
};
// Search kind -> manifest kind. Images are left to fetchAsset, which infers it from the extension.
const MANIFEST_KINDS = { sprite: 'sprite', texture: 'texture', hdri: 'texture', model: 'model', sound: 'audio', music: 'audio' };
const FORMAT_ALIASES = { mp32: 'mp3', oga: 'ogg' };

async function getJson(fetchImpl, url, headers = {}) {
  const response = await fetchImpl(url, {
    headers: { 'user-agent': USER_AGENT, accept: 'application/json', ...headers },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`${new URL(url).hostname} returned HTTP ${response.status}`);
  return response.json();
}

/**
 * Creative Commons licence code and version to an SPDX-style id the asset gate accepts.
 * Args: code: cc0, pdm, by, by-sa, by-nc... ; version: '4.0' etc.
 * Returns: the id, or null for NC, ND, sampling, unknown or unshippable versions.
 */
export function spdxLicense(code, version) {
  const c = String(code ?? '').trim().toLowerCase();
  if (c === 'cc0') return 'CC0-1.0';
  if (c === 'pdm') return 'public domain';
  if (c !== 'by' && c !== 'by-sa') return null;
  const id = `CC-${c.toUpperCase()}${version ? `-${version}` : ''}`;
  return OPEN_ASSET_LICENSE.test(id) ? id : null;
}

/** creativecommons.org licence or deed URL to an SPDX-style id, or null (see spdxLicense). */
export function licenseFromUrl(url) {
  const match = /^https?:\/\/(?:www\.)?creativecommons\.org\/(?:licenses\/([a-z+-]+)\/(\d\.\d)|publicdomain\/(zero|mark)\/1\.0)\/?/i
    .exec(String(url ?? ''));
  if (!match) return null;
  if (match[3]) return match[3].toLowerCase() === 'zero' ? 'CC0-1.0' : 'public domain';
  return spdxLicense(match[1], match[2]);
}

function formatOf(filetype, url) {
  let ext = filetype;
  if (!ext) {
    try { ext = path.posix.extname(new URL(url).pathname).slice(1); } catch { ext = ''; }
  }
  const format = String(ext ?? '').toLowerCase();
  return FORMAT_ALIASES[format] ?? (format || null);
}

const tokens = (text) => [...new Set(String(text).toLowerCase().split(/[^a-z0-9]+/)
  .filter((word) => word.length > 1).map((word) => (word.length > 3 ? word.replace(/s$/, '') : word)))];

// Relevance for sources that hand back a whole catalogue (Poly Haven): name > tag > category > text.
function score(terms, { name, tags = [], categories = [], description = '' }) {
  const fields = [[tokens(name), 3], [tokens(tags.join(' ')), 2], [tokens(categories.join(' ')), 1.5], [tokens(description), 0.5]];
  return terms.reduce((total, term) => total + Math.max(0, ...fields.map(([words, weight]) =>
    (words.some((word) => word === term || word.startsWith(term)) ? weight : 0))), 0);
}

const sized = (size) => (Number.isFinite(size) && size > 0 ? { size } : {});

// Openverse: https://api.openverse.org/v1/ (OpenAPI schema at https://api.openverse.org/v1/schema/).
// Anonymous use works; page_size is capped at 20 for anonymous requests.
async function searchOpenverse(query, kind, count, { fetch }) {
  const audio = kind === 'sound' || kind === 'music';
  const url = new URL(`https://api.openverse.org/v1/${audio ? 'audio' : 'images'}/`);
  url.searchParams.set('q', query.slice(0, 200));
  url.searchParams.set('page_size', String(Math.min(count, 20)));
  url.searchParams.set('license', 'cc0,pdm,by,by-sa');
  url.searchParams.set('mature', 'false');
  if (kind === 'sprite') url.searchParams.set('extension', 'png');
  if (kind === 'music') url.searchParams.set('category', 'music');
  const data = await getJson(fetch, url.href);
  return (data.results ?? [])
    .filter((row) => kind !== 'sound' || !['music', 'podcast', 'audiobook', 'news'].includes(row.category))
    .map((row) => ({
      id: `openverse:${row.id}`, source: 'openverse', kind, title: row.title || 'Untitled', author: row.creator,
      license: spdxLicense(row.license, row.license_version), licenseUrl: row.license_url,
      pageUrl: row.foreign_landing_url, downloadUrl: row.url, preview: row.thumbnail ?? null,
      format: formatOf(row.filetype, row.url), ...sized(row.filesize),
      ...(row.provider === 'freesound' && /-hq\.(?:mp3|ogg)$/.test(row.url ?? '') ? { note: FREESOUND_NOTE } : {}),
    }));
}

// Poly Haven: https://api.polyhaven.com/api-docs/swagger.json (all assets CC0: https://polyhaven.com/license).
// /assets returns the whole catalogue for a type, so relevance is scored here; /files/{id} is
// only called for results that make the final list.
const POLY_TYPES = { texture: 'textures', hdri: 'hdris', model: 'models' };
const RESOLUTIONS = ['1k', '2k'];

function pickFile(tree, formats) {
  for (const resolution of RESOLUTIONS) {
    for (const format of formats) {
      const file = tree?.[resolution]?.[format];
      if (file?.url) return { ...file, resolution, format };
    }
  }
  return null;
}

const fileName = (url) => decodeURIComponent(new URL(url).pathname.split('/').at(-1));

function polyhavenFiles(result, files) {
  let main, includes = [];
  if (result.kind === 'model') {
    main = pickFile(files.gltf, ['gltf']);
    includes = Object.entries(main?.include ?? {}).map(([file, entry]) => ({ path: file, url: entry.url, ...sized(entry.size) }));
  } else if (result.kind === 'hdri') {
    main = pickFile(files.hdri, ['hdr']);
  } else {
    main = pickFile(files.Diffuse, ['jpg', 'png']);
    // Normal (OpenGL) and AO/roughness/metal maps at the same resolution make the set usable for PBR.
    includes = ['nor_gl', 'arm'].map((map) => files[map]?.[main?.resolution]?.[main.format]).filter((file) => file?.url)
      .map((file) => ({ path: fileName(file.url), url: file.url, ...sized(file.size) }));
  }
  if (!main) throw new Error(`polyhaven: no 1k/2k download for ${result.id}`);
  const total = [main, ...includes].reduce((sum, file) => sum + (file.size ?? 0), 0);
  return { ...result, downloadUrl: main.url, format: main.format, ...sized(total), ...(includes.length ? { includes } : {}) };
}

async function searchPolyhaven(query, kind, count, { fetch }) {
  const catalogue = await getJson(fetch, `https://api.polyhaven.com/assets?type=${POLY_TYPES[kind]}`);
  const terms = tokens(query);
  return Object.entries(catalogue)
    .map(([id, asset]) => ({ id, asset, score: score(terms, { ...asset, name: `${asset.name ?? ''} ${id}` }) }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || (b.asset.download_count ?? 0) - (a.asset.download_count ?? 0))
    .slice(0, count)
    .map(({ id, asset }) => {
      const result = {
        id: `polyhaven:${id}`, source: 'polyhaven', kind, title: asset.name || id,
        author: Object.keys(asset.authors ?? {}).join(', '), license: 'CC0-1.0', licenseUrl: CC0_URL,
        pageUrl: `https://polyhaven.com/a/${encodeURIComponent(id)}`, downloadUrl: null,
        preview: asset.thumbnail_url ?? null, format: { model: 'gltf', hdri: 'hdr', texture: 'jpg' }[kind],
      };
      return Object.defineProperty(result, 'resolve', {
        value: async () => polyhavenFiles(result,
          await getJson(fetch, `https://api.polyhaven.com/files/${encodeURIComponent(id)}`)),
      });
    });
}

// ambientCG: https://docs.ambientcg.com/api/v2/full_json/ (all assets CC0: https://docs.ambientcg.com/license/).
// Downloads are zip archives only, so useAsset refuses them and says how to import the maps.
const AMBIENT_TYPES = { texture: 'Material', hdri: 'HDRI' };
const AMBIENT_PICKS = ['1K-JPG', '1K', '2K-JPG', '2K', '1K-PNG', '2K-PNG'];

async function searchAmbientcg(query, kind, count, { fetch }) {
  const url = new URL('https://ambientcg.com/api/v2/full_json');
  url.searchParams.set('q', query);
  url.searchParams.set('type', AMBIENT_TYPES[kind]);
  url.searchParams.set('limit', String(Math.min(count, 250)));
  url.searchParams.set('sort', 'Popular');
  url.searchParams.set('include', 'displayData,tagData,previewData,downloadData');
  const data = await getJson(fetch, url.href);
  return (data.foundAssets ?? []).map((asset) => {
    const downloads = Object.values(asset.downloadFolders ?? {})
      .flatMap((folder) => Object.values(folder.downloadFiletypeCategories ?? {}))
      .flatMap((category) => category.downloads ?? []);
    const pick = AMBIENT_PICKS.map((attribute) => downloads.find((file) => file.attribute === attribute)).find(Boolean);
    return {
      id: `ambientcg:${asset.assetId}`, source: 'ambientcg', kind, title: asset.displayName || asset.assetId,
      author: 'ambientCG', license: 'CC0-1.0', licenseUrl: CC0_URL,
      pageUrl: asset.shortLink || `https://ambientcg.com/view?id=${encodeURIComponent(asset.assetId)}`,
      downloadUrl: pick?.fullDownloadPath ?? pick?.downloadLink ?? null,
      preview: asset.previewImage?.['256-PNG'] ?? asset.previewImage?.['512-PNG'] ?? null,
      format: pick ? formatOf(pick.filetype, pick.fileName) : null, ...sized(pick?.size),
    };
  });
}

// Freesound API v2: https://freesound.org/docs/api/resources_apiv2.html (search) and
// https://freesound.org/docs/api/authentication.html (token auth). The key goes in the
// Authorization header, never the URL. Original files need OAuth2, so results use the HQ preview.
// Licence is documented only as "the Creative Commons license"; accept its deed URL or plain name.
const freesoundLicense = (value) => licenseFromUrl(value) ??
  ({ 'creative commons 0': 'CC0-1.0', attribution: 'CC-BY' })[String(value ?? '').trim().toLowerCase()] ?? null;

async function searchFreesound(query, kind, count, { fetch, env }) {
  const url = new URL('https://freesound.org/apiv2/search/');
  url.searchParams.set('query', query);
  url.searchParams.set('page_size', String(Math.min(count, 150)));
  url.searchParams.set('fields', 'id,name,username,license,url,previews,images,duration');
  if (kind === 'music') url.searchParams.set('filter', 'tag:music');
  const data = await getJson(fetch, url.href, { authorization: `Token ${env.FREESOUND_API_KEY.trim()}` });
  return (data.results ?? []).map((row) => {
    const download = row.previews?.['preview-hq-ogg'] ?? row.previews?.['preview-hq-mp3'] ?? null;
    return {
      id: `freesound:${row.id}`, source: 'freesound', kind, title: row.name || `Sound ${row.id}`, author: row.username,
      license: freesoundLicense(row.license), licenseUrl: /^https?:/.test(row.license ?? '') ? row.license : null, pageUrl: row.url, downloadUrl: download,
      preview: row.images?.waveform_m ?? null, format: formatOf(null, download), note: FREESOUND_NOTE,
    };
  });
}

const SOURCES = {
  freesound: { kinds: ['sound', 'music'], key: 'FREESOUND_API_KEY', search: searchFreesound,
    ready: 'FREESOUND_API_KEY is set; downloads use the HQ preview' },
  openverse: { kinds: ['image', 'sprite', 'sound', 'music'], search: searchOpenverse,
    ready: 'no key needed (anonymous rate limit, 20 results per request)' },
  polyhaven: { kinds: ['model', 'texture', 'hdri'], search: searchPolyhaven, ready: 'no key needed (CC0)' },
  ambientcg: { kinds: ['texture', 'hdri'], search: searchAmbientcg,
    ready: 'no key needed (CC0); downloads are zip archives to unpack by hand' },
};

/**
 * Which sources can be searched now and why.
 * Returns: [{ source, ok, kinds, why }].
 */
export function searchSources(env = process.env) {
  return Object.entries(SOURCES).map(([source, { kinds, key, ready }]) => {
    const ok = !key || Boolean(env[key]?.trim());
    return { source, ok, kinds, why: ok ? ready : `set ${key} (free key after login: https://freesound.org/apiv2/apply/)` };
  });
}

function acceptable(result, kind, resolved) {
  return typeof result.license === 'string' && OPEN_ASSET_LICENSE.test(result.license) &&
    typeof result.author === 'string' && result.author.trim() !== '' &&
    /^https?:\/\/\S+$/.test(result.pageUrl ?? '') && KIND_FORMATS[kind].includes(result.format) &&
    (!resolved || /^https?:\/\/\S+$/.test(result.downloadUrl ?? ''));
}

const sameKey = (url) => String(url ?? '').toLowerCase().replace(/^https?:\/\/(?:www\.)?/, '').replace(/\/+$/, '');

/**
 * Search the usable sources for open-licence assets.
 * Args: query: words to search; kind: one of SEARCH_KINDS; limit: most results to return;
 *   fetch: fetch implementation for the search requests; env: where keys are read.
 * Returns: results ranked by each source's relevance and interleaved across sources. Results with
 *   NC, ND, unknown or unshippable licences are dropped. Per-source failures are listed on the
 *   array's non-enumerable `errors` property; the other sources still return.
 */
export async function searchAssets(query, { kind, limit = 12, fetch = globalThis.fetch, env = process.env } = {}) {
  if (typeof query !== 'string' || !query.trim()) throw new Error('search needs a query');
  if (!SEARCH_KINDS.includes(kind)) throw new Error(`kind must be one of ${SEARCH_KINDS.join(', ')}`);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50) throw new Error('limit must be an integer from 1 to 50');
  const usable = searchSources(env).filter((source) => source.ok && source.kinds.includes(kind));
  const settled = await Promise.allSettled(usable.map(({ source }) =>
    SOURCES[source].search(query.trim(), kind, limit, { fetch, env })));
  const errors = [];
  const lists = settled.map((outcome, index) => {
    if (outcome.status === 'fulfilled') return outcome.value.filter((result) => acceptable(result, kind, false));
    errors.push({ source: usable[index].source, error: outcome.reason?.message ?? String(outcome.reason) });
    return [];
  });
  const seen = new Set();
  const merged = [];
  for (let rank = 0; lists.some((list) => rank < list.length); rank++) {
    for (const list of lists) {
      const result = list[rank];
      if (!result) continue;
      const keys = [sameKey(result.pageUrl), ...(result.downloadUrl ? [sameKey(result.downloadUrl)] : [])];
      if (keys.some((key) => seen.has(key))) continue;
      keys.forEach((key) => seen.add(key));
      merged.push(result);
    }
  }
  const results = [];
  for (let cursor = 0; results.length < limit && cursor < merged.length;) {
    const batch = merged.slice(cursor, cursor + limit - results.length);
    cursor += batch.length;
    const done = await Promise.allSettled(batch.map((result) => (result.resolve ? result.resolve() : result)));
    for (const [index, outcome] of done.entries()) {
      if (outcome.status === 'rejected') {
        errors.push({ source: batch[index].source, error: outcome.reason?.message ?? String(outcome.reason) });
      } else if (acceptable(outcome.value, kind, true)) results.push({ ...outcome.value });
    }
  }
  return Object.defineProperty(results, 'errors', { value: errors });
}

const slug = (text) => String(text).normalize('NFKD').replace(/[^A-Za-z0-9\s_-]/g, '').trim().toLowerCase()
  .replace(/[\s_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'asset';

function defaultOut(result) {
  const raw = result.id.slice(result.id.indexOf(':') + 1);
  const sourceId = /^[a-z0-9_-][a-z0-9._-]{0,63}$/i.test(raw) ? raw : slug(raw);
  if (result.includes?.length) {
    const name = fileName(result.downloadUrl);
    const safe = /^[a-z0-9_-][a-z0-9._-]*$/i.test(name) && name.toLowerCase().endsWith(`.${result.format}`);
    return `${result.source}/${sourceId}/${safe ? name : `${sourceId}.${result.format}`}`;
  }
  return `${result.source}/${slug(result.title)}-${sourceId.slice(0, 12)}.${result.format}`;
}

function withLedgerLock(pkg, work) {
  const lock = pkg.path('game', 'assets', '.fetch-lock');
  let fd;
  try { fd = openSync(lock, 'wx'); } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    throw new Error('asset manifest update already in progress; retry after the other fetch finishes');
  }
  try { return work(); } finally {
    closeSync(fd);
    unlinkSync(lock);
  }
}

// Add a provenance note (for example "HQ preview, not the original") to freshly published entries.
function annotate(pkg, paths, note) {
  return withLedgerLock(pkg, () => {
    const file = manifestPath(pkg);
    const manifest = JSON.parse(readFileSync(file, 'utf8'));
    for (const asset of manifest.assets) {
      if (paths.includes(asset.path)) asset.source = { ...asset.source, note };
    }
    const staged = pkg.path('game', 'assets', `.annotate-${process.pid}-${Date.now()}`);
    writeFileSync(staged, `${JSON.stringify(manifest, null, 2)}\n`);
    renameSync(staged, file);
    return manifest.assets.filter((asset) => paths.includes(asset.path));
  });
}

const statOf = (file) => lstatSync(file, { throwIfNoEntry: false });

// The notices file assetAttribution reads: the nearest enclosing THIRD_PARTY_NOTICES.md, else a new
// one at the package root.
export function noticesFile(pkg) {
  const root = path.resolve(pkg.root ?? pkg.path());
  for (let dir = root; ; dir = path.dirname(dir)) {
    const file = path.join(dir, 'THIRD_PARTY_NOTICES.md');
    if (statOf(file)?.isFile()) return file;
    if (path.basename(dir) === '.ga-tmp' || dir === path.dirname(dir)) break;
  }
  const file = path.join(root, 'THIRD_PARTY_NOTICES.md');
  if (statOf(file)) throw new Error(`${file} must be a regular file`);
  return file;
}

function recordNotice(pkg, result, entries) {
  const file = noticesFile(pkg);
  const heading = `## ${result.title.replace(/[\r\n]+/g, ' ').trim()} (${result.id})`;
  const text = statOf(file) ? readFileSync(file, 'utf8') : '';
  if (text.split(/\r?\n/).includes(heading)) return file;
  const { author, url, license } = entries[0].source;
  const files = entries.map((entry) => ledgerPath(path.dirname(file), pkg.path('game', 'assets', entry.path)));
  const lines = [heading, '', `${author} · ${url} · ${license}`, '',
    ...(result.licenseUrl ? [`Licence: ${result.licenseUrl}`, ''] : []),
    `Files: ${files.join(', ')}`, ...(result.note ? ['', `${result.note}.`] : [])];
  const lead = !text ? '# Third-party notices\n\n' : text.endsWith('\n\n') ? '' : text.endsWith('\n') ? '\n' : '\n\n';
  appendFileSync(file, `${lead}${lines.join('\n')}\n`);
  return file;
}

/**
 * Bring a search result into a package (from loadPackage) through fetchAsset, as a reuse asset,
 * and credit it in THIRD_PARTY_NOTICES.md. A second use of the same result changes nothing.
 * Args: result: one searchAssets result; out: path under game/assets/ (default
 *   <source>/<name>.<format>); kind: manifest kind override; allowLoopback: tests only.
 * Returns: { file, entry } for the main file, plus files (every file, extras included) and notices.
 */
export async function useAsset(pkg, result, { out, kind, allowLoopback = false } = {}) {
  for (const field of ['id', 'source', 'title', 'author', 'license', 'pageUrl', 'downloadUrl', 'format']) {
    if (typeof result?.[field] !== 'string' || !result[field].trim()) throw new Error(`search result is missing ${field}`);
  }
  if (result.format === 'zip') {
    throw new Error(`${result.id} is a zip archive (${result.downloadUrl}); unpack it and bring the maps in with ga assets import`);
  }
  const main = out ?? defaultOut(result);
  const dir = path.posix.dirname(main);
  const plan = [{ out: main, url: result.downloadUrl, kind: kind ?? MANIFEST_KINDS[result.kind] },
    ...(result.includes ?? []).map((extra) => ({ out: dir === '.' ? extra.path : `${dir}/${extra.path}`, url: extra.url }))];
  const pageUrl = new URL(result.pageUrl).href;
  const published = [];
  const done = [];
  for (const step of plan) {
    const downloadUrl = new URL(step.url).href;
    const prior = (loadManifest(pkg)?.assets ?? []).find((asset) =>
      asset.source?.url === pageUrl && (asset.source.downloadUrl ?? asset.source.url) === downloadUrl);
    if (prior) {
      done.push({ file: pkg.path('game', 'assets', prior.path), entry: prior });
      continue;
    }
    const fetched = await fetchAsset(pkg, {
      url: step.url, sourceUrl: result.pageUrl, license: result.license, author: result.author,
      out: step.out, kind: step.kind, sourceKind: 'reuse', allowLoopback,
    });
    published.push(fetched.entry.path);
    done.push(fetched);
  }
  if (result.note && published.length) {
    const annotated = new Map(annotate(pkg, published, result.note).map((entry) => [entry.path, entry]));
    for (const item of done) if (annotated.has(item.entry.path)) item.entry = annotated.get(item.entry.path);
  }
  const notices = recordNotice(pkg, result, done.map((item) => item.entry));
  return { file: done[0].file, entry: done[0].entry, files: done, notices };
}
