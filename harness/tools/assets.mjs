// Asset manifest checks and media generation. Every file the game ships under game/assets/ is
// accounted for: where it came from, under which licence, at what size, derived from what.
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describeProvider, loadProviders, resolveParams } from '../cli/lib/providers/index.mjs';
import { FILE_LIMIT, MEDIA } from '../cli/lib/providers/media.mjs';

// Source policy. Three art lines reach the same bar (modes/guided/skills/ga-art-direction/references/art-lines.md):
// - code line: drawn by the game's own code (canvas / SVG / WebGL / procedural). Every host.
// - open line: open-licence asset sets and open-source implementations (pack / reuse).
// - gen line: output from an enabled image or video tool, with every asset guided by one hero
//   anchor so the set shares one style. Video: cutscenes, animated backdrops, frames cut into sheets.
// Any line may also use `made` (drawn by the person). Provenance is always recorded.
const SOURCE_KINDS = ['code', 'reuse', 'made', 'pack', 'generated', 'owner-authorized'];
export const ART_LINES = { code: ['code', 'made', 'reuse'], open: ['code', 'made', 'reuse', 'pack', 'owner-authorized'], gen: SOURCE_KINDS };
// Licences that allow shipping in a game. NC (non-commercial), ND (no derivatives) and unknown fail.
const OPEN_LICENSES = /^(CC0|CC-BY(-SA)?(-\d(\.\d)?)?|MIT|Apache-2\.0|BSD(-\d-Clause)?|OFL(-1\.1)?|Unlicense|Zlib|public domain|own)\b/i;
export const OPEN_ASSET_LICENSE = /^(?:CC0(?:-1\.0)?|CC-BY(?:-SA)?(?:-(?:1\.0|2\.[05]|3\.0|4\.0))?|MIT|Apache-2\.0|BSD(?:-[234]-Clause)?|OFL(?:-1\.1)?|Unlicense|Zlib|public domain)$/i;
const pixelAsset = ({ path: file, kind }) => /\.(png|webp)$/i.test(file) && ['sprite', 'icon'].includes(kind);
const CREDIT_LICENSES = /^CC-BY/i;
const KINDS = ['sprite', 'background', 'ui', 'icon', 'tile', 'texture', 'model', 'animation', 'video', 'audio', 'font', 'reference'];
export const ledgerPath = (base, file, paths = path) => paths.relative(base, file).split(paths.sep).join('/');

function walk(dir, base = dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir)) {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) walk(p, base, out);
    else if (f !== 'manifest.json' && !f.startsWith('.')) out.push(ledgerPath(base, p));
  }
  return out;
}

export function pngHasAlpha(png) {
  if ([4, 6].includes(png[25])) return true;
  if (png[25] !== 3) return false;
  let paletteSize = 0;
  for (let offset = 33; offset + 12 <= png.length;) {
    const length = png.readUInt32BE(offset);
    const end = offset + 12 + length;
    if (end > png.length) return false;
    const type = png.toString('ascii', offset + 4, offset + 8);
    if (type === 'PLTE') {
      if (!length || length % 3 || length > 768) return false;
      paletteSize = length / 3;
    }
    if (type === 'tRNS') {
      return length > 0 && length <= paletteSize &&
        png.subarray(offset + 8, offset + 8 + length).some((alpha) => alpha < 255);
    }
    if (type === 'IDAT' || type === 'IEND') return false;
    offset = end;
  }
  return false;
}

// PNG width and height straight from the IHDR chunk.
function pngHeader(file) {
  const b = readFileSync(file);
  if (b.length < 26 || b.toString('ascii', 1, 4) !== 'PNG') return null;
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), alpha: pngHasAlpha(b) };
}

export function manifestPath(pkg) { return pkg.path('game', 'assets', 'manifest.json'); }

export function loadManifest(pkg) {
  const p = manifestPath(pkg);
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null;
}

// A standalone package can be the workspace root. A catalogued game uses the nearest
// enclosing workspace's consolidated notices.
function rootNoticeSections(pkg) {
  for (let dir = path.resolve(pkg.root ?? pkg.path()); ; dir = path.dirname(dir)) {
    const file = path.join(dir, 'THIRD_PARTY_NOTICES.md');
    if (lstatSync(file, { throwIfNoEntry: false })?.isFile()) {
      return readFileSync(file, 'utf8').split(/^## /m).slice(1);
    }
    if (path.basename(dir) === '.ga-tmp' || dir === path.dirname(dir)) return [];
  }
}

export function assetAttribution(pkg) {
  let sections;
  return (source) => {
    if (!CREDIT_LICENSES.test(source.license || '')) return null;
    const { author, url, license } = source;
    if (typeof author !== 'string' || !author.trim() || typeof url !== 'string' || !/^https?:\/\/[^\s]+$/.test(url)) {
      return `${license} attribution requires source.author and source.url in game/assets/manifest.json`;
    }
    sections ??= rootNoticeSections(pkg);
    if (!sections.some((section) => section.includes(author) && section.includes(url) && section.includes(license))) {
      return `${license} attribution for "${author}" needs the author, source URL and licence together in THIRD_PARTY_NOTICES.md`;
    }
    return null;
  };
}

function validateReuse(gameDir, entries, problems) {
  if (entries === undefined) return;
  if (!Array.isArray(entries)) { problems.push('manifest reuse must be an array'); return; }
  const names = new Set();
  function declaredFile(value, label) {
    if (typeof value !== 'string' || value.split('/').some((part) =>
      !part || part === '.' || part === '..' || /[\\:\0]/.test(part))) {
      problems.push(`${label}: expected a path relative to game/`);
      return;
    }
    let file = gameDir;
    try {
      if (!lstatSync(file).isDirectory()) throw new Error('game directory is not real');
      const parts = value.split('/');
      for (const [index, part] of parts.entries()) {
        file = path.join(file, part);
        const info = lstatSync(file);
        if (index === parts.length - 1 ? !info.isFile() || !info.size : !info.isDirectory()) {
          throw new Error('expected a nonempty regular file');
        }
      }
    } catch (error) { problems.push(`${label}: ${value} (${error.code === 'ENOENT' ? 'missing on disk' : error.message})`); }
  }
  for (const [index, row] of entries.entries()) {
    const label = `reuse[${index}]`;
    declaredFile(row?.path, `${label}.path`);
    declaredFile(row?.licenseFile, `${label}.licenseFile`);
    if (row?.noticesFile !== undefined) declaredFile(row.noticesFile, `${label}.noticesFile`);
    if (names.has(row?.path)) problems.push(`${label}: duplicate reused file ${row.path}`);
    names.add(row?.path);
    const source = row?.source;
    const nonempty = (value) => typeof value === 'string' && !!value.trim();
    if (!nonempty(row?.version) || source?.kind !== 'reuse' || !nonempty(source.author) ||
      !/^https?:\/\/[^\s]+$/.test(source.url ?? '') || !OPEN_LICENSES.test(source.license || '') ||
      /(?:^|-)N[CD](?:-|$)/i.test(source.license || '')) {
      problems.push(`${label}: record the version, author, source URL and redistributable licence`);
    }
  }
}

// Static checks (no browser): every shipped file is accounted for, provenance is recorded,
// licences allow shipping, generated sets share one anchor, sources match the declared art line.
export function checkManifest(pkg) {
  const problems = [], notes = [];
  const assetsDir = pkg.path('game', 'assets');
  const onDisk = new Set(walk(assetsDir));
  const m = loadManifest(pkg);
  if (!m) {
    if (onDisk.size) problems.push(`game/assets/ holds ${onDisk.size} files but manifest.json is missing`);
    else notes.push('no asset files: all art is drawn by code');
    return { ok: !problems.length, problems, notes, stats: { files: 0, pixelFiles: 0 } };
  }
  validateReuse(pkg.path('game'), m.reuse, problems);
  const listed = new Map((m.assets || []).map((a) => [a.path, a]));
  const attribution = assetAttribution(pkg);
  for (const f of onDisk) if (!listed.has(f)) problems.push(`${f} is shipped but not in the manifest`);
  for (const [f, a] of listed) {
    if (!onDisk.has(f)) { problems.push(`${f} is in the manifest but missing on disk`); continue; }
    if (!KINDS.includes(a.kind)) problems.push(`${f}: kind must be one of ${KINDS.join('/')}`);
    const src = a.source || {};
    if (!SOURCE_KINDS.includes(src.kind)) problems.push(`${f}: source.kind must be one of ${SOURCE_KINDS.join('/')}`);
    if (!src.license) problems.push(`${f}: record the licence (or "own") in source.license`);
    if (src.kind === 'owner-authorized') {
      if (![src.holder, src.evidence].every((value) => typeof value === 'string' && value.trim()) ||
          !['private', 'public'].includes(src.scope)) {
        problems.push(`${f}: owner authorization requires a holder, evidence pointer and scope`);
      }
      if (src.scope === 'private' && src.license !== 'LicenseRef-Owner-Authorized') {
        problems.push(`${f}: private owner authorization requires LicenseRef-Owner-Authorized`);
      }
      if (src.scope === 'public' && !OPEN_ASSET_LICENSE.test(src.license ?? '')) {
        problems.push(`${f}: public owner authorization requires an open licence`);
      }
    }
    if (['reuse', 'pack'].includes(src.kind) && !(src.url && src.author)) problems.push(`${f}: ${src.kind} assets need source.url and source.author`);
    if (src.kind === 'generated' && !(src.provider && src.prompt)) problems.push(`${f}: generated assets need source.provider and source.prompt`);
    if (['reuse', 'pack'].includes(src.kind) && src.license && !OPEN_LICENSES.test(src.license)) problems.push(`${f}: licence "${src.license}" does not allow shipping (use CC0, CC-BY, MIT, Apache-2.0, BSD or OFL; never NC/ND)`);
    if (src.kind === 'generated' && !a.anchor && !a.derivedFrom) problems.push(`${f}: generated assets derive from the hero anchor (derivedFrom) or are the anchor (anchor: true), so the set keeps one style`);
    const lineField = a.kind === 'audio' ? 'audio' : 'art';
    const line = pkg.manifest[lineField]?.line;
    if (line && ART_LINES[line] && !ART_LINES[line].includes(src.kind)) {
      problems.push(`${f}: ${src.kind} asset on the ${line} ${lineField} line (ga.json ${lineField}.line); change the line or the asset`);
    }
    const credit = attribution(src);
    if (credit) problems.push(`${f}: ${credit}`);
    if (/\.png$/i.test(f)) {
      const h = pngHeader(path.join(assetsDir, f));
      if (!h) problems.push(`${f}: not a valid PNG`);
      else if (a.size && (a.size.w !== h.w || a.size.h !== h.h)) problems.push(`${f}: manifest says ${a.size.w}×${a.size.h}, file is ${h.w}×${h.h}`);
      if (h && a.kind === 'sprite' && !h.alpha) problems.push(`${f}: sprite has no alpha channel`);
    }
  }
  const bySource = {};
  for (const a of listed.values()) bySource[a.source?.kind || '?'] = (bySource[a.source?.kind || '?'] || 0) + 1;
  notes.push(`${listed.size} asset files (${Object.entries(bySource).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'})`);
  return { ok: !problems.length, problems, notes, stats: { files: listed.size, pixelFiles: [...listed.values()].filter(pixelAsset).length, bySource } };
}

// Only art used to judge the first decision belongs here. The rest of the inventory keeps its
// normal provenance entries. Code-drawn state cues are inspected in the captured frames.
export function artReviewAssets(pkg, route) {
  const ledger = loadManifest(pkg);
  const review = ledger?.artReview ?? {};
  const assets = ledger?.assets ?? [];
  const rows = review.bindings ?? [];
  const fail = (message) => { throw new Error(`asset ledger artReview: ${message}`); };
  const safeFile = (name) => {
    if (typeof name !== 'string' || name.split('/').some((part) => !part || part === '.' || part === '..' || /[\\:\0]/u.test(part))) {
      fail('use paths relative to game/assets/');
    }
    const folder = pkg.path('game', 'assets');
    const file = path.join(folder, name);
    if (!lstatSync(file, { throwIfNoEntry: false })?.isFile() || realpathSync(file) !== path.join(realpathSync(folder), name)) {
      fail(`${name} must be a regular file within game/assets/`);
    }
    const asset = assets.find((row) => row.path === name);
    if (!asset) fail(`${name} is missing from assets`);
    return { file, asset };
  };
  if (!Array.isArray(assets) || !Array.isArray(rows) || rows.some((row) => !row || typeof row !== 'object')) {
    fail('assets and bindings must be arrays of records');
  }
  if (route && !['gen', 'local', 'open', 'code'].includes(route.route)) fail('design/art-route.json needs a valid route');
  const generated = ['gen', 'local'].includes(route?.route);
  if (generated && !review.anchor) fail('name the generated key-art anchor');
  if (review.anchor !== undefined) {
    const { asset } = safeFile(review.anchor);
    if (generated && (asset.anchor !== true || asset.source?.kind !== 'generated')) fail('the key art must be the generated anchor');
  }
  let familyUrl;
  if (route?.route === 'open') {
    const search = pkg.path('design', 'art-search.json');
    if (existsSync(search)) familyUrl = JSON.parse(readFileSync(search, 'utf8')).results?.find((row) => row.id === route.family)?.pageUrl;
  }
  const phases = ['opening', 'contact'];
  const routePhases = new Set();
  const seen = new Set();
  for (const { role, path: name, at } of rows) {
    if (!['backdrop', 'cast', 'prop', 'ui'].includes(role) || !Array.isArray(at) || !at.length ||
        new Set(at).size !== at.length || !at.every((phase) => phases.includes(phase))) {
      fail('each binding needs a backdrop, cast, prop or ui role and opening/contact phases in at');
    }
    if (seen.has(name) || review.anchor === name) fail(`${name} is duplicated or is the key art; bind actual scene layers`);
    seen.add(name);
    const { asset } = safeFile(name);
    const source = asset.source;
    if (generated && source?.kind === 'generated' && asset.derivedFrom !== review.anchor) fail(`${name} must derive from ${review.anchor}`);
    if (generated && source?.kind === 'generated' || route?.route === 'open' && source?.kind === 'reuse' &&
        (name.startsWith(`family/${route.family}/`) || familyUrl && familyUrl === source.url)) {
      for (const phase of at) routePhases.add(phase);
    }
  }
  if ((generated || route?.route === 'open') && phases.some((phase) => !routePhases.has(phase))) {
    fail('bind visible assets from the selected route in the opening and at contact');
  }
  const { problems } = checkManifest(pkg);
  if (problems.length) fail(problems.join('; '));
  return { anchor: review.anchor, bindings: rows };
}

// Pixel checks need a decoder: use the browser. Flags fake transparency and near-empty images.
export async function checkPixels(pkg, browser) {
  const assets = (loadManifest(pkg)?.assets ?? []).filter(pixelAsset);
  if (!assets.length) return [];
  const page = await browser.newPage();
  const problems = [];
  try {
    for (const a of assets) {
      const b64 = readFileSync(pkg.path('game', 'assets', a.path)).toString('base64');
      const mime = a.path.endsWith('.webp') ? 'image/webp' : 'image/png';
      const r = await page.evaluate(async ([data, mt]) => {
        const img = new Image(); img.src = `data:${mt};base64,${data}`; await img.decode();
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        const g = c.getContext('2d'); g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data;
        let clear = 0, opaque = 0;
        for (let i = 3; i < d.length; i += 4) { if (d[i] < 16) clear++; else if (d[i] > 240) opaque++; }
        const n = d.length / 4;
        // checkerboard "fake transparency": opaque image whose corners alternate grey/white tiles
        const px = (x, y) => { const k = (y * c.width + x) * 4; return [d[k], d[k + 1], d[k + 2]]; };
        const corner = [px(2, 2), px(18, 2), px(2, 18), px(18, 18)];
        const greyish = corner.every(([r, g, b]) => Math.abs(r - g) < 6 && Math.abs(g - b) < 6 && r > 150);
        const alternating = Math.abs(corner[0][0] - corner[1][0]) > 20 && Math.abs(corner[0][0] - corner[3][0]) < 6;
        return { clear: clear / n, opaque: opaque / n, checker: greyish && alternating };
      }, [b64, mime]);
      if ((a.kind === 'sprite' || a.kind === 'icon') && r.clear < 0.02) problems.push(`${a.path}: sprite has no transparent pixels${r.checker ? ' (looks like a baked-in checkerboard)' : ''}`);
      if (r.opaque < 0.02) problems.push(`${a.path}: almost nothing is drawn`);
    }
  } finally { await page.close(); }
  return problems;
}

// ---------- generation ----------
// Providers live in ./providers/ (one file each) and are called with the person's own key.
// Paid calls are refused without --yes. The core here is the same for every provider and media:
// it checks the request, keeps the set on one generated hero, writes the file and its provenance.

// A reference image given relative to game/assets/ or as any local path. A file inside
// game/assets/ is looked up in the manifest by its ledger path.
function referenceImage(pkg, manifest, image) {
  // Compare real paths: a temporary or linked directory has more than one spelling.
  const real = (file) => existsSync(file) ? realpathSync(file) : path.resolve(file);
  const assetsDir = real(pkg.path('game', 'assets'));
  const file = real(existsSync(path.join(assetsDir, image)) ? path.join(assetsDir, image) : image);
  if (!existsSync(file)) throw new Error(`--image ${image} is not a file`);
  const relative = path.relative(assetsDir, file);
  const listedPath = relative && !relative.startsWith('..') && !path.isAbsolute(relative) ? relative.split(path.sep).join('/') : null;
  return { file, label: listedPath ?? path.basename(file),
    entry: listedPath ? manifest.assets.find((a) => a.path === listedPath) : undefined };
}

// The rights of an input a file was made from stay with that file's provenance.
function inputProvenance(reference) {
  const source = reference.entry?.source;
  if (!source) return { path: reference.label, listed: false };
  return { path: reference.label, kind: source.kind, license: source.license,
    ...(source.author ? { author: source.author } : {}), ...(source.url ? { url: source.url } : {}) };
}

export async function generateAsset(pkg, { provider = 'openai', prompt, out, kind, derivedFrom, image, params = [], yes,
  env = process.env, fetchImpl = globalThis.fetch, log = (line) => console.error(line) }) {
  const providers = await loadProviders(env);
  const P = providers.find(({ id }) => id === provider);
  if (!P) throw new Error(`unknown provider ${provider}; known: ${providers.map(({ id }) => id).join(', ')}`);
  const media = MEDIA[P.media];
  kind ??= media.defaultKind;
  if (typeof out !== 'string' || !out.trim()) throw new Error('--out names the file to write under game/assets/');
  if (path.sep === '\\') out = out.replaceAll('\\', '/');
  if (out.includes('\\') || path.isAbsolute(out) || out.split('/').some((part) => !part || part === '..' || part === '.')) {
    throw new Error('--out must stay inside game/assets/');
  }
  if (P.pngOnly && !out.endsWith('.png')) throw new Error('--out must end in .png');
  if (P.mp4Only && !out.endsWith('.mp4')) throw new Error('--out must end in .mp4');
  if (!media.kinds.includes(kind)) throw new Error(`${provider} makes ${P.media}: --kind is one of ${media.kinds.join(', ')}`);
  if (!media.extensions.includes(path.extname(out).toLowerCase())) {
    throw new Error(`${provider} makes ${P.media}: --out ends in ${media.extensions.join(', ')}`);
  }
  if (image && !P.inputs.includes('image')) throw new Error(`${provider} takes no --image; it takes ${P.inputs.join(', ')}`);
  if (!image && !(typeof prompt === 'string' && prompt.trim())) throw new Error('--prompt says what to generate');
  const values = resolveParams(P, [params].flat().filter((pair) => pair !== undefined));
  const key = env[P.env]?.trim();
  if (!key) throw new Error(`${P.env} is not set: generation needs the person's own key`);
  if (!yes) throw new Error(`${P.media} generation is a paid call on the person's key: rerun with --yes`);
  const m = loadManifest(pkg) || { version: 1, assets: [] };
  m.assets ||= [];
  const reference = image ? referenceImage(pkg, m, image) : null;
  // A file made from a generated image keeps that image's hero link.
  if (reference?.entry?.source?.kind === 'generated' && !derivedFrom) {
    derivedFrom = reference.entry.anchor ? reference.entry.path : reference.entry.derivedFrom;
  }
  const anchor = derivedFrom && m.assets.find((a) => a.path === derivedFrom);
  // A generated set has one hero; a new file joins it rather than starting a second one.
  if (derivedFrom && anchor?.source?.kind !== 'generated') {
    throw new Error(`--derived-from ${derivedFrom} must name a generated entry in game/assets/manifest.json`);
  }
  const hero = m.assets.find((a) => a.source?.kind === 'generated' && a.anchor === true && a.path !== out);
  if (!derivedFrom && hero) throw new Error(`this game already has the generated hero ${hero.path}: pass --derived-from ${hero.path}`);
  // The hero's prompt and, when it is an image, its file guide every later file's look.
  const style = anchor ? { path: anchor.path, prompt: anchor.source.prompt,
    image: /\.(png|jpe?g|webp)$/i.test(anchor.path) ? pkg.path('game', 'assets', anchor.path) : undefined } : null;
  const settings = P.settings?.(env);
  const r = await P.generate({ prompt, kind, params: values, reference, style, key, fetch: fetchImpl, log, settings });
  if (!Buffer.isBuffer(r?.body) || !r.body.length) throw new Error(`${provider} returned no file`);
  if (r.body.length > FILE_LIMIT) throw new Error(`${provider} returned ${r.body.length} bytes; a package file stays within 64 MiB`);
  const described = media.describe(r.body);
  const file = pkg.path('game', 'assets', out);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, r.body);
  m.assets = m.assets.filter((a) => a.path !== out);
  m.assets.push({ path: out, kind, bytes: r.body.length, ...described,
    derivedFrom: derivedFrom || undefined, anchor: derivedFrom ? undefined : true,
    source: { kind: 'generated', provider, prompt: r.prompt ?? prompt, license: `${provider} terms`, termsUrl: P.termsUrl,
      at: new Date().toISOString(), ...r.provenance, ...(reference ? { input: inputProvenance(reference) } : {}) } });
  writeFileSync(manifestPath(pkg), JSON.stringify(m, null, 2));
  return { file, media: P.media, bytes: r.body.length, ...described, summary: r.summary };
}

// Which art lines this machine can run. The host's own image tool cannot be detected from here:
// The agent adds it when its host has a suitable media tool.
export async function artLines() {
  const lines = { code: { ok: true, why: 'always available' } };
  let net = false;
  // The same hosts ga art tier and ga art search use, so ga doctor and ga art tier agree.
  for (const url of ['https://api.openverse.org/', 'https://opengameart.org/']) {
    try { const r = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(5000) }); net = r.status < 500; } catch { net = false; }
    if (net) break;
  }
  lines.open = { ok: net, why: net ? 'network reachable: open-licence asset sets can be downloaded' : 'no network: open line unavailable' };
  lines.gen = await generationReadiness(process.env);
  return lines;
}

export async function generationReadiness(env) {
  const providers = (await loadProviders(env)).map((p) => {
    const { provider, media, key, configured } = describeProvider(p, env);
    return { provider, media, key, configured };
  });
  const configured = providers.filter((provider) => provider.configured);
  return {
    cli: { ok: !!configured.length, providers,
      why: configured.length ? `provider credentials configured (${configured.map(({ provider, media }) => `${provider} ${media}`).join(', ')})`
        : 'no supported provider credentials configured' },
    host: { status: 'unknown', why: 'the active host has supplied no media generation tool capability result' },
  };
}
