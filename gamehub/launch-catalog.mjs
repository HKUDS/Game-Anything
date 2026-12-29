import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstat } from 'node:fs/promises';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { contributorProblems, readCatalogConfig } from '../harness/cli/lib/registry.mjs';
import { playableIdentity } from '../harness/cli/lib/blind.mjs';
import { localeConfig as packageLocales, shippedLocale } from '../harness/cli/lib/presentation.mjs';
import { gameReady, openPackageFile } from '../harness/core/runtime.mjs';
import { ruleSourceProblems } from '../integrations/skills/ga-domain/rule-sources.mjs';
import { applyTitleFallback, entryPattern, gameHeaders, listing, localeConfig, statsOrigin } from './policy.mjs';
import copy from './launch-copy.mjs';
import { buildDigestPattern, matchesDownloadReceipt } from './strings.mjs';

const locales = ['en', 'zh-CN', 'vi'];
const firstText = (...values) => values.find((value) => typeof value === 'string' && value.trim())?.trim();
const digest = (value) => `'sha256-${createHash('sha256').update(value).digest('base64')}'`;
const date = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
const newest = (...dates) => dates.filter(Boolean).sort().at(-1) ?? null;
const defaultCatalogFallback = './catalog-fallback.json';
const placeholder = (value) => typeof value === 'string' && /^xxx$/i.test(value.normalize('NFKC').trim());

function httpsUrl(value, variable) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password && !/[\\\s]/.test(value)) return url;
  } catch {}
  throw new Error(`${variable} must be an HTTPS URL without credentials`);
}

export function catalogSettings(env = process.env, config = {}) {
  const stats = statsOrigin(env.GA_HUB_STATS);
  const repoUrl = httpsUrl(env.GA_HUB_REPO || 'https://github.com/HKUDS/Game-Anything', 'GA_HUB_REPO');
  if (/[?#]/.test(repoUrl.href)) throw new Error('GA_HUB_REPO must be a repository URL without a query or fragment');
  const repo = repoUrl.href.replace(/\/$/, '');
  const fallback = env.GA_HUB_CATALOG_FALLBACK || defaultCatalogFallback;
  const catalogFallback = /^(?:\.\/|\/)(?!\/)[a-zA-Z0-9_./-]+\.json$/.test(fallback) &&
    !fallback.split('/').includes('..') ? fallback : httpsUrl(fallback, 'GA_HUB_CATALOG_FALLBACK').href;
  return { catalogFallback, meta: {
      featured: config.featured ?? null, name: 'GameHub', updated: null, repo, submit: `${repo}/blob/main/CONTRIBUTING.md`, stats } };
}

export function lobbyCatalogFallback(html, url) {
  const content = url.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
  const meta = `<meta name="gamehub-catalog-fallback" content="${content}">`;
  const placeholder = /<meta name="gamehub-catalog-fallback" content="[^"]*">/;
  return placeholder.test(html) ? html.replace(placeholder, () => meta) : html.replace('</head>', () => `  ${meta}\n</head>`);
}

export function catalogHistory(root, registry = [], git = (...args) => {
  const result = spawnSync('git', ['-C', root, '--literal-pathspecs', ...args], {
    encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
  });
  return result.status === 0 ? result.stdout.trim() : '';
}) {
  // A package or fixture nested in another repository is not its own catalog checkout.
  const gitRoot = git('rev-parse', '--show-toplevel');
  const inGit = Boolean(gitRoot) && path.resolve(gitRoot) === path.resolve(root);
  const history = inGit ? git('log', '--first-parent', '--format=%cs %H', '--', 'registry.json') : '';
  const rows = history ? history.split('\n') : [];
  const registered = new Map();
  if (registry.length && rows.length) {
    let snapshot = registrySnapshot(rows[0]);
    const pending = new Set(registry.map(({ id }) => id).filter((id) => snapshot.has(id)));
    for (let index = 0; pending.size && index < rows.length; index++) {
      const previous = rows[index + 1] ? registrySnapshot(rows[index + 1]) : new Map();
      for (const id of pending) {
        if (isDeepStrictEqual(snapshot.get(id), previous.get(id))) continue;
        registered.set(id, date(rows[index].split(' ')[0]));
        pending.delete(id);
      }
      snapshot = previous;
    }
  }
  // First publication is membership in the public catalogue, independent of later package edits.
  const listed = new Map();
  if (inGit && git('rev-parse', '--is-shallow-repository') !== 'true') {
    for (const file of ['gamehub/catalog.config.json', 'registry.json']) {
      const commits = git('log', '--first-parent', '--reverse', '--format=%cs %H', '--', file);
      for (const line of commits.split('\n').filter(Boolean)) {
        const [day, sha] = line.split(' ');
        let data;
        try { data = JSON.parse(git('show', `${sha}:${file}`)); } catch { continue; }
        const ids = file === 'registry.json' ? (data.games ?? []).map(entry => entry.id) : data.firstParty ?? [];
        for (const id of ids) if (!listed.has(id) || day < listed.get(id)) listed.set(id, day);
      }
    }
  }
  return {
    gameListed: id => listed.get(id) ?? null,
    registryUpdated: date(rows[0]?.split(' ')[0]),
    gameUpdated(id, source) {
      const packageDate = inGit && source?.kind !== 'standalone' ?
        date(git('log', '-1', '--format=%cs', '--', source?.path ?? `games/${id}`)) : null;
      return newest(packageDate, registered.get(id));
    },
  };

  function registrySnapshot(line) {
    const sha = line.split(' ')[1];
    try {
      return new Map(JSON.parse(git('show', `${sha}:registry.json`)).games.map((entry) => [entry.id, entry]));
    } catch {
      return new Map();
    }
  }
}

export function catalogData(games, meta, history) {
  return { meta: { ...meta, updated: newest(history.registryUpdated, ...games.map(({ updated }) => updated)) }, games };
}

function credits(manifest, registration, repo) {
  if (registration) return registration.contributors;
  if (manifest.contributors === undefined) return [{ name: 'Game-Anything Team', url: repo }];
  const problems = contributorProblems(manifest.contributors);
  if (problems.length) throw new Error(problems.join('; '));
  const github = copy[manifest.id]?.github;
  return manifest.contributors.map(person => github && person.name === github && !person.url
    ? { ...person, url: `https://github.com/${github}` } : person);
}

function gameGenre(manifest, languages) {
  const genre = manifest.genre;
  if (typeof genre === 'string') {
    const locale = languages.locales.includes('en') ? 'en' : languages.defaultLocale;
    return firstText(genre) ? { [locale]: genre.trim() } : null;
  }
  const en = firstText(genre?.en);
  const zh = firstText(genre?.['zh-CN']);
  return en && zh ? { en, 'zh-CN': zh } : null;
}

export function catalogFacets(manifest, listedAt) {
  const modes = Array.isArray(manifest.playerModes) ? manifest.playerModes : [];
  return {
    listedAt: listedAt ?? null,
    playerModes: [...new Set(modes.filter(mode => mode === 'single' || mode === 'multi'))],
    ...(Number.isFinite(manifest.minutes) && manifest.minutes > 0 && { minutes: manifest.minutes }),
  };
}

export function catalogCard(manifest, table, languages, { entry = manifest, registration, repo, updated, listedAt = null,
  cover = null, playable = false } = {}) {
  return {
    ...listing(entry, table, cover, languages),
    ...localCopy(manifest, table, registration),
    covers: Object.fromEntries(locales.map((locale) => [locale, {
      wide: cover ? { url: cover, titled: false } : null, portrait: null,
    }])),
    clip: null,
    documents: [],
    playable,
    download: null,
    contributors: credits(manifest, registration, repo),
    community: Boolean(registration),
    updated,
    genre: gameGenre(manifest, languages),
    ...catalogFacets(manifest, listedAt),
  };
}

async function read(directory, file) {
  const { handle } = await openPackageFile(directory, file.split('/'));
  try {
    return await handle.readFile('utf8');
  } finally {
    await handle.close();
  }
}

async function present(directory, file) {
  try {
    const { handle, size } = await openPackageFile(directory, file.split('/'));
    await handle.close();
    return size > 0;
  } catch {
    return false;
  }
}

async function verifyOfflineClaims(directory, manifest) {
  if (manifest.offline === undefined) return;
  const claims = manifest.offline;
  if (!claims || typeof claims !== 'object' || Array.isArray(claims) || !Object.keys(claims).length) {
    throw new Error('offline claims need an artifact and receipt per format');
  }
  const game = { ...manifest, buildDigest: playableIdentity(directory, manifest).digest };
  const { locales } = packageLocales(directory, manifest);
  for (const [format, claim] of Object.entries(claims)) {
    if (!['zip', 'html'].includes(format) || typeof claim?.artifact !== 'string' || typeof claim?.receipt !== 'string') {
      throw new Error(`invalid offline claim: ${format}`);
    }
    const receipt = await read(directory, claim.receipt).then(JSON.parse).catch((error) => {
      throw new Error(`offline ${format} cannot read receipt ${claim.receipt}: ${error.message}`);
    });
    if (!matchesDownloadReceipt(receipt, format, game)) throw new Error(`offline ${format} receipt must match the current build`);
    const tested = { locales: receipt.tested.map(({ locale }) => locale) };
    const missing = locales.filter((locale) => !shippedLocale(tested, locale));
    if (missing.length) throw new Error(`offline ${format} receipt is missing tested languages: ${missing.join(', ')}`);
    const { handle, size } = await openPackageFile(directory, claim.artifact.split('/'));
    try {
      if (size !== receipt.bytes) throw new Error(`offline ${format} byte count differs from receipt`);
      const hash = createHash('sha256');
      for await (const chunk of handle.createReadStream({ autoClose: false })) hash.update(chunk);
      if (hash.digest('hex') !== receipt.sha256) throw new Error(`offline ${format} hash differs from receipt`);
    } finally {
      await handle.close();
    }
  }
}

async function media(directory, id, discovered) {
  async function pick(names) {
    for (const name of names) {
      const file = `store/${name}`;
      if (!await present(directory, file)) continue;
      discovered.add(file);
      return `./catalog/${id}/${file}`;
    }
    return null;
  }

  // Prefer key art. A localized store cover already includes its title.
  async function cover(locale, ratio) {
    const art = await pick([`keyart-${ratio}.webp`, `keyart-${ratio}.png`, `keyart-${ratio}.jpg`]);
    if (art) return { url: art, titled: false };
    const packed = await pick(['webp', 'png', 'jpg'].map(ext => `cover-${ratio}.${locale}.${ext}`));
    return packed ? { url: packed, titled: true } : null;
  }

  const covers = Object.fromEntries(await Promise.all(locales.map(async (locale) => [locale, {
    wide: await cover(locale, '16x9'),
    portrait: await cover(locale, '3x4'),
  }])));
  return { covers, clip: await pick(['play.webp', 'play.gif']) };
}

function localCopy(manifest, table, registration) {
  const fallback = Object.hasOwn(copy, manifest.id) ? copy[manifest.id] : {};
  const domain = {};
  const pitch = {};
  for (const locale of locales) {
    const strings = table[locale];
    const localized = manifest.i18n?.copy?.[locale];
    const english = locale === 'en';
    domain[locale] = firstText(localized?.domain, manifest.domain?.[locale], strings?.domain,
      locale === 'vi' ? fallback.domainVi : undefined,
      english ? manifest.domain : locale === 'vi' ? undefined : manifest.domainZh,
      english ? manifest.subject : locale === 'vi' ? undefined : fallback.domain,
      locale === (manifest.i18n?.default ?? 'en') ? registration?.domain ?? registration?.subject : undefined) ?? null;
    pitch[locale] = firstText(localized?.pitch, manifest.pitch?.[locale], manifest.tagline?.[locale],
      locale === 'vi' ? fallback.pitch?.vi : undefined,
      english ? manifest.pitch : locale === 'vi' ? undefined : manifest.pitchZh,
      english ? manifest.tagline : locale === 'vi' ? undefined : manifest.taglineZh,
      english ? manifest.subtitle : locale === 'vi' ? undefined : manifest.subtitleZh,
      strings?.pitch, strings?.['brief.pitch'],
      fallback.pitch?.[locale], strings?.subtitle,
      english ? manifest.knowledgeGoal : locale === 'vi' ? undefined : manifest.knowledgeGoalZh) ?? null;
  }
  return { domain, pitch };
}

async function launchPackage(directory, id, { publicRelease, warn, repo, history }) {
  const manifest = JSON.parse(await read(directory, 'ga.json'));
  if (manifest.id !== id || typeof manifest.entry !== 'string' || !entryPattern.test(manifest.entry)) {
    throw new Error('manifest ID or game entry does not match the launch package');
  }
  const html = await read(directory, manifest.entry).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
    return '';
  });
  let contract = null;
  try {
    contract = JSON.parse(await read(directory, 'requirements.json'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const problems = ruleSourceProblems(contract, { publicRelease });
  if (problems.length) throw new Error(problems.join('; '));
  const languages = localeConfig(manifest);
  const table = {};
  for (const [locale, file] of languages.files) {
    const strings = await read(directory, file).then(JSON.parse).catch(() => null);
    if (strings) table[locale] = strings;
  }
  applyTitleFallback(manifest, table);

  if (publicRelease) {
    const titles = listing(manifest, table, null, languages).titles;
    if (Object.hasOwn(manifest, 'material') || [manifest.title, manifest.titleZh, ...Object.values(titles)].some(placeholder)) {
      throw new Error('template materials and placeholder titles cannot be publicly listed');
    }
    await verifyOfflineClaims(directory, manifest);
  }

  const publicFiles = new Set();
  const artwork = await media(directory, id, publicFiles);
  const documents = [];
  for (const [kind, candidates] of [
    ['environment', ['env-card.md']],
    ['run', ['run-card.md', 'runcard.md', 'RUN.md']],
  ]) {
    for (const file of candidates) {
      if (!await present(directory, file)) continue;
      publicFiles.add(file);
      documents.push({ kind, url: `./catalog/${id}/${file}` });
      break;
    }
  }
  if (!artwork.covers.en.wide && !artwork.covers['zh-CN'].wide) warn(`${id}: no landscape cover yet`);
  const card = { ...catalogCard(manifest, table, languages, { repo, updated: history.gameUpdated(id), listedAt: history.gameListed?.(id) }), ...artwork, documents };
  return { game: manifest, directory, card, table, languages, publicFiles, html };
}

export async function discoverLaunch(root, { publicRelease = false, warn = console.warn,
  repo = catalogSettings().meta.repo, history = catalogHistory(root), config = readCatalogConfig(root), excluded = new Set() } = {}) {
  const found = [];
  if (!config.firstParty.length) return found;
  const packageRoot = path.join(root, 'games');
  const packages = await lstat(packageRoot).catch((error) => { if (error.code !== 'ENOENT') throw error; });
  if (!packages?.isDirectory()) {
    warn('Skipping first-party games: games/ must be a real directory');
    return found;
  }
  for (const id of [...config.firstParty].sort()) {
    if (excluded.has(id)) continue;
    const directory = path.join(packageRoot, id);
    const info = await lstat(directory).catch((error) => { if (error.code !== 'ENOENT') throw error; });
    const store = info?.isDirectory() && await lstat(path.join(directory, 'store')).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
    });
    if (!store?.isDirectory()) continue;
    try {
      found.push(await launchPackage(directory, id, { publicRelease, warn, repo, history }));
    } catch (error) {
      warn(`Skipping launch game ${id}: ${error.message}`);
    }
  }
  return found;
}

// First-party entry pages currently use import maps and a few literal style attributes.
export function launchGameHeaders(hubOrigin, html) {
  const headers = gameHeaders(hubOrigin);
  const maps = [...new Set([...html.matchAll(/<script\s+type=["']importmap["']\s*>([\s\S]*?)<\/script>/gi)]
    .map((match) => digest(match[1].replace(/\r\n?/g, '\n'))))];
  const styles = [...new Set([...html.matchAll(/\sstyle=(["'])([^<>&]*?)\1/g)].map((match) => digest(match[2])))];
  const csp = headers['Content-Security-Policy'];
  headers['Content-Security-Policy'] = csp.replace("script-src 'self';", `script-src 'self'${maps.length ? ' ' + maps.join(' ') : ''};`) +
    (styles.length ? `; style-src-attr 'unsafe-hashes' ${styles.join(' ')}` : '');
  return headers;
}

// Serialized into the isolated game frame. A UI-only game may have no
// replay API. Wait for its advertised first control, respecting async startup.
export function playerReady(selector) {
  if (document.readyState !== 'complete' || window.__GA_READY__ === false) return false;
  if (window.__GA__ != null) return window.__GA__.version === 1;
  if (selector === null) return document.body?.getClientRects().length > 0;
  try {
    const targets = document.querySelectorAll(selector);
    if (targets.length !== 1) return false;
    const target = targets[0];
    return target.getClientRects().length > 0 && getComputedStyle(target).visibility === 'visible' &&
      !target.matches(':disabled') && !target.closest('[inert], [aria-disabled="true"]');
  } catch { return false; }
}

// The builder and local server inject this into the game entry they serve.
// Its identity is computed from the original package before the injection.
export function bindLaunchReadiness(html, headers, { id, buildDigest, hubOrigin, play }) {
  if (!buildDigestPattern.test(buildDigest)) throw new Error(`${id}: invalid launcher build digest`);
  const payload = JSON.stringify({ type: 'gamehub:ready', id, buildDigest }).replaceAll('<', '\\u003c');
  const target = JSON.stringify(new URL(hubOrigin).origin);
  const first = play?.steps?.[0];
  const selector = typeof first?.click === 'string' && first.click.trim() ? first.click
    : typeof first?.key === 'string' && first.key.trim() ? null : undefined;
  const ready = selector === undefined ? gameReady.toString()
    : `() => (${playerReady.toString()})(${JSON.stringify(selector).replaceAll('<', '\\u003c')})`;
  const script = `(() => {
  if (window.parent === window) return;
  const ready = ${ready};
  const deadline = performance.now() + 15000;
  function poll() {
    if (ready()) window.parent.postMessage(${payload}, ${target});
    else if (performance.now() < deadline) setTimeout(poll, 50);
  }
  poll();
})();`;
  const tag = `<script>${script}</script>`;
  // Rapier compiles its bundled WebAssembly on this isolated game origin.
  // Re-review the playable bytes before allowing a new version to compile Wasm.
  // The author's launch document includes one inline ES module. Pin its
  // exact bytes too, so no other inline script can execute in this origin.
  const moduleHash = "'sha256-GxEQ7+8TMOXr6gG1N2c4gY8Grm9GhQ2RCc7m5ekiERY='";
  const rapier = id === 'wreck-it' && buildDigest === 'sha256:f714a6c586b27fd0b7ed82365cc87db84ee3efda63fb02bd88ccf2f168e3b672';
  let policy = headers['Content-Security-Policy'];
  if (rapier && policy.includes('style-src-attr ')) {
    // Only the literal SVG position and the finite grid/atlas choices emitted
    // by the reviewed menu. Hashing template source does not authorize its output.
    const menu = ['position:absolute', 'width:0', '--columns:3', '--columns:4', '--columns:5'];
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 5; col++) menu.push(`background-position:${col * 25}% ${row * 100 / 3}%`);
    }
    policy = policy.replace(/style-src-attr [^;]+/, directive => directive + ' ' + menu.map(digest).join(' '));
  }
  const csp = policy.replace(/(script-src [^;]+)/,
    `$1 ${digest(script)}${rapier ? " 'wasm-unsafe-eval' " + moduleHash : ''}`);
  const bodyEnd = html.lastIndexOf('</body>');
  return {
    html: bodyEnd === -1 ? html + tag : html.slice(0, bodyEnd) + tag + html.slice(bodyEnd),
    headers: { ...headers, 'Content-Security-Policy': csp },
  };
}
