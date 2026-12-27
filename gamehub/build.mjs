import { discover, library } from './extensions.mjs';
import { publishScenes } from './community-scenes.mjs';
import {publishedAssets} from './published-assets.mjs';
import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync,
  rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { packagePath, readCatalogConfig, readRegistry, registryAdmission, registryShapeProblems } from '../harness/cli/lib/registry.mjs';
import { packageBytes, playableIdentity } from '../harness/cli/lib/blind.mjs';
import { buildCatalog as buildModCatalog, hubCatalog } from '../harness/cli/lib/mod/catalog.mjs';
import { fetchStandalone } from '../.github/verify-games.mjs';
import { GIF_BUDGET } from '../harness/cli/lib/pack-gif.mjs';
import { agxArchive } from './offline/agx.mjs';
import { exportOffline, offlineRouteFile } from './offline/export.mjs';
import { matchesDownloadReceipt } from './strings.mjs';
import { catalogModule, gameHeaders, hubHeaders, launch, localeConfig, safeHeaders } from './policy.mjs';
import { bindLaunchReadiness, catalogCard, catalogData, catalogHistory, catalogSettings, discoverLaunch, launchGameHeaders,
  lobbyCatalogFallback } from './launch-catalog.mjs';
import { buildReuseCatalog } from './reuse-catalog.mjs';
import { admittedReuseFeedback, writeReuseFeedback } from './reuse-feedback.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const [destination, source = root] = process.argv.slice(2);
if (!destination) throw new Error('usage: node gamehub/build.mjs <new-output-directory> [registry-root]');
const output = path.resolve(destination);
const input = realpathSync(source);
if (existsSync(output)) throw new Error('choose an unused output directory');

function publicOrigins() {
  const site = process.env.GA_HUB_ORIGIN;
  const domain = process.env.GA_GAME_DOMAIN;
  if (!site && !domain) return null;
  if (!site || !domain) throw new Error('Set both GA_HUB_ORIGIN and GA_GAME_DOMAIN for playable deployment');
  const url = new URL(site);
  if (url.protocol !== 'https:' || site !== url.origin || url.port ||
    !/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(url.hostname) || !/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(domain)) {
    throw new Error('Set GA_HUB_ORIGIN to an HTTPS origin and GA_GAME_DOMAIN to a distinct DNS domain');
  }
  const [hubTld, hubLabel] = url.hostname.split('.').reverse();
  const [gameTld, gameLabel] = domain.split('.').reverse();
  if (hubTld === gameTld && hubLabel === gameLabel) throw new Error('Use separate sites for the Hub and games');
  return { site, domain };
}

const origins = publicOrigins();
const base = process.env.GA_HUB_SITE_URL || origins?.site;
const siteUrl = base ? new URL(base) : null;
if (siteUrl && (siteUrl.origin !== origins?.site || siteUrl.username || siteUrl.password || /[?#]/.test(base))) {
  throw new Error('GA_HUB_SITE_URL must be an HTTPS site base URL on GA_HUB_ORIGIN');
}
const hubUrl = siteUrl && new URL('hub/', siteUrl.href.replace(/\/?$/, '/')).href;
const config = readCatalogConfig(input);
const { meta, catalogFallback } = catalogSettings(process.env, config);
const embed = process.env.GA_AGX_ORIGIN;
if (embed) {
  const url = new URL(embed);
  if (url.protocol !== 'https:' || url.origin !== embed) throw new Error('Set GA_AGX_ORIGIN to an HTTPS origin');
}
const declaredRegistry = readRegistry(input);
const effectiveFile = process.env.GA_EFFECTIVE_REGISTRY_FILE;
const registry = effectiveFile ? JSON.parse(readFileSync(path.resolve(effectiveFile), 'utf8')) : declaredRegistry;
const shapeProblems = registryShapeProblems(registry);
if (shapeProblems.length) throw new Error(shapeProblems.join('\n'));
for (const id of config.withdrawn ?? []) {
  if (registry.games.some(entry => entry.id === id) || config.firstParty.includes(id)) {
    throw new Error(`withdrawn game must not remain in registry or firstParty: ${id}`);
  }
}
if (effectiveFile) {
  for (const entry of declaredRegistry.games) {
    if (!isDeepStrictEqual(entry, registry.games.find(candidate => candidate.id === entry.id))) {
      throw new Error(`effective registry must preserve the declared listing: ${entry.id}`);
    }
  }
  for (const entry of registry.games.filter(candidate => !declaredRegistry.games.some(original => original.id === candidate.id))) {
    if (config.firstParty.includes(entry.id) || entry.verification.level !== 'basic' || entry.source.kind !== 'in-repo') {
      throw new Error(`effective registry additions must be new in-repo basic community games: ${entry.id}`);
    }
  }
}
const history = catalogHistory(input, registry.games);
const tmp = path.join(root, '.ga-tmp');
mkdirSync(tmp, { recursive: true });
const standaloneRoot = mkdtempSync(path.join(tmp, 'hub-sources-'));
try {
  for (const entry of registry.games) {
    if (entry.source?.kind === 'standalone') fetchStandalone(entry, standaloneRoot);
  }
  const verified = registryAdmission(input, { standaloneRoot, registry,
    evidenceRoot: process.env.GA_RELEASE_EVIDENCE_ROOT && path.resolve(process.env.GA_RELEASE_EVIDENCE_ROOT) });
  if (!verified.ok) throw new Error(verified.problems.join('\n'));
  await build();
} finally {
  rmSync(standaloneRoot, { recursive: true, force: true });
}

function copy(from, to) {
  mkdirSync(path.dirname(to), { recursive: true });
  copyFileSync(from, to);
}

function writeJson(file, value) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
}

function documentPolicy(html, headers) {
  const csp = headers['Content-Security-Policy'].replace(/; frame-ancestors [^;]+/, '');
  return html.replace('<head>', `<head>\n  <meta http-equiv="Content-Security-Policy" content="${csp}">`);
}

async function writeDownloads(item, hub, card, openBrowser) {
  const { manifest, packageDir, firstParty } = item;
  const evidenceRoot = process.env.GA_RELEASE_EVIDENCE_ROOT || path.join(input, '.ga-tmp', 'release-evidence');
  const evidenceDir = path.resolve(evidenceRoot, manifest.id);
  let route;
  let routeError;
  try { route = offlineRouteFile(packageDir, evidenceDir); }
  catch (error) { routeError = error.message; }
  for (const [format, field] of [['zip', 'download'], ['html', 'downloadHtml']]) {
    const claim = manifest.offline?.[format];
    if (!claim && routeError) {
      if (format === 'zip') console.warn(`${card.id}: download unavailable (${routeError})`);
      continue;
    }
    const name = manifest.id + '.' + format;
    const out = path.join(hub, 'downloads', name);
    try {
      let receipt;
      if (claim) {
        receipt = JSON.parse(await packageBytes(packageDir, claim.receipt));
        if (!matchesDownloadReceipt(receipt, format, card)) throw new Error('offline receipt must match the current build');
        const bytes = await packageBytes(packageDir, claim.artifact);
        if (bytes.length !== receipt.bytes || createHash('sha256').update(bytes).digest('hex') !== receipt.sha256) {
          throw new Error('artifact bytes do not match the offline receipt');
        }
        mkdirSync(path.dirname(out), { recursive: true });
        writeFileSync(out, bytes, { flag: 'wx' });
      } else {
        ({ receipt } = await exportOffline({ root: packageDir, manifest, format, out, route, browser: await openBrowser(),
          firstParty, hubUrl, expectedDigest: card.buildDigest, writeEvidence: false }));
      }
      card[field] = { url: './downloads/' + name, receipt };
      console.log(`${card.id}: offline ${format} check passed (${receipt.bytes} bytes, ${receipt.tested.length} device/locale combinations)`);
    } catch (error) {
      console.warn(`${card.id}: download unavailable (${format}: ${error.message})`);
    }
  }
}

async function build() {
  const site = path.join(output, 'site');
  const hub = path.join(site, 'hub');
  mkdirSync(path.join(output, 'game-origins'), { recursive: true });
  const launcherHeaders = { '/hub/*': hubHeaders(null, null, meta.stats) };
  if (embed) {
    launcherHeaders['/hub/'] = hubHeaders(null, embed, meta.stats);
    launcherHeaders['/hub/index.html'] = launcherHeaders['/hub/'];
  }
  const games = [];
  const reuseGames = [];
  const downloads = new Map();
  let launchCount = 0;
  let originCount = 0;
  const playPage = readFileSync(path.join(root, 'gamehub/play.html'), 'utf8');

  function writeLaunch(entry, table, languages, packageDir, headers, { filter, registration, manifest = entry } = {}) {
    const gameRoot = path.join(output, 'game-origins', entry.id);
    cpSync(path.join(packageDir, 'game'), path.join(gameRoot, 'game'), {
      recursive: true, errorOnExist: true, force: false, filter,
    });
    const origin = `https://${entry.id}.${origins.domain}`;
    const route = `/hub/play/${entry.id}/`;
    const target = path.join(site, route);
    const buildDigest = playableIdentity(gameRoot, manifest).digest;
    if (buildDigest !== playableIdentity(packageDir, manifest).digest) {
      throw new Error(`${entry.id}: playable package changed during staging`);
    }
    const gameFile = path.join(gameRoot, entry.entry);
    const bound = bindLaunchReadiness(readFileSync(gameFile, 'utf8'), headers, {
      id: entry.id, buildDigest, hubOrigin: origins.site, play: manifest.play,
    });
    writeFileSync(gameFile, bound.html);
    writeJson(path.join(target, 'launch.json'), {
      ...launch(entry, table, origin, languages, meta.stats), buildDigest,
      ...(manifest.inputWitness && { inputWitness: manifest.inputWitness }),
    });
    const policy = hubHeaders(origin, null, meta.stats);
    writeFileSync(path.join(target, 'index.html'), documentPolicy(playPage, policy));
    launcherHeaders[route] = policy;
    launcherHeaders[route + 'index.html'] = policy;
    writeJson(path.join(output, 'response-headers', `${entry.id}.json`), { '/game/*': bound.headers });
    downloads.set(entry.id, { manifest, packageDir, firstParty: !registration, buildDigest });
    originCount++;
  }

  for (const entry of registry.games) {
    const packageDir = packagePath(entry, entry.source.kind === 'standalone' ? standaloneRoot : input);
    const catalog = path.join(hub, 'catalog', entry.id);
    const manifest = JSON.parse(readFileSync(path.join(packageDir, 'ga.json'), 'utf8'));
    reuseGames.push({ manifest, packageDir, firstParty: false, registration: entry });
    const languages = localeConfig(manifest);
    const table = {};
    for (const [lang, file] of languages.files) {
      if (existsSync(path.join(packageDir, file))) table[lang] = JSON.parse(readFileSync(path.join(packageDir, file), 'utf8'));
    }
    copy(path.join(packageDir, entry.cover), path.join(catalog, entry.cover));
    if (origins) writeLaunch(entry, table, languages, packageDir, gameHeaders(origins.site), { registration: entry, manifest });
    games.push(catalogCard(manifest, table, languages, {
      entry, registration: entry, repo: meta.repo, updated: history.gameUpdated(entry.id, entry.source), listedAt: history.gameListed(entry.id),
      cover: `./catalog/${entry.id}/${entry.cover}`, playable: Boolean(origins),
    }));
  }

  for (const row of await discoverLaunch(input, { publicRelease: true, repo: meta.repo, history, config,
    excluded: new Set(registry.games.map(({ id }) => id)) })) {
    const { game, directory, card, table, languages, publicFiles, html } = row;
    if (games.some((entry) => entry.id === game.id)) continue;
    reuseGames.push({ manifest: game, packageDir: directory, firstParty: true });
    const catalog = path.join(hub, 'catalog', game.id);
    const optimized = new Map();
    for (const file of publicFiles) {
      if (/^store\/(?:keyart-|cover-).+\.(?:png|jpe?g)$/.test(file)) {
        const outputFile = file.replace(/\.(?:png|jpe?g)$/, '.webp');
        const target = path.join(catalog, outputFile);
        mkdirSync(path.dirname(target), { recursive: true });
        try {
          await sharp(path.join(directory, file)).resize({
            width: file.includes('3x4') ? 480 : 960, withoutEnlargement: true,
          }).webp({ quality: 83 }).toFile(target);
          optimized.set(`./catalog/${game.id}/${file}`, `./catalog/${game.id}/${outputFile}`);
        } catch (error) {
          console.warn(`${game.id}: could not optimize ${file}: ${error.message}`);
          copy(path.join(directory, file), path.join(catalog, file));
        }
      } else {
        const source = path.join(directory, file);
        if (file.startsWith('store/play.') && statSync(source).size > GIF_BUDGET) {
          card.clip = await smallerClip(source, catalog, game.id);
        } else {
          copy(source, path.join(catalog, file));
        }
      }
    }
    for (const covers of Object.values(card.covers)) {
      for (const cover of Object.values(covers)) {
        if (optimized.has(cover?.url)) cover.url = optimized.get(cover.url);
      }
    }
    card.playable = Boolean(origins && html.trim());
    if (card.playable) writeLaunch(game, table, languages, directory, launchGameHeaders(origins.site, html), {
      filter(file) {
        const info = lstatSync(file);
        return info.isDirectory() || info.isFile();
      },
    });
    games.push(card);
    launchCount++;
  }
  for (const file of ['gamehub/hub.css', 'gamehub/hub.mjs', 'gamehub/play.mjs', 'gamehub/strings.mjs',
    'gamehub/README.md', 'gamehub/assets/instrument-serif-latin-400-normal.woff2']) {
    copy(path.join(root, file), path.join(hub, file.slice('gamehub/'.length)));
  }
  const lobby = readFileSync(path.join(root, 'gamehub/index.html'), 'utf8');
  writeFileSync(path.join(hub, 'index.html'), documentPolicy(lobbyCatalogFallback(lobby, catalogFallback), launcherHeaders['/hub/*']));
  for (const { id } of games) {
    for (const file of ['cover.webp', 'preview.mp4']) {
      const asset = path.join('gamehub/assets', id, file);
      if (lstatSync(path.join(root, asset), { throwIfNoEntry: false })?.isFile()) {
        copy(path.join(root, asset), path.join(hub, asset.slice('gamehub/'.length)));
      }
    }
  }
  copy(path.join(root, 'THIRD_PARTY_NOTICES.md'), path.join(site, 'THIRD_PARTY_NOTICES.md'));
  let browser;
  const openBrowser = async () => browser ??= await chromium.launch({ headless: true, timeout: 30000,
    args: ['--use-mock-keychain', '--enable-unsafe-swiftshader'] });
  try {
    if (process.env.GA_AGX_ARCHIVES) await publishScenes(root, hub, openBrowser);
    for (const card of games) {
      const item = downloads.get(card.id);
      if (!item) continue;
      Object.assign(card, { buildDigest: item.buildDigest, version: item.manifest.version });
      const assets=publishedAssets(path.join(output,'game-origins',card.id),card.contributors);
      if(assets.length) card.assets=assets;
      await writeDownloads(item, hub, card, openBrowser);
      if (process.env.GA_AGX_ARCHIVES) {
        card.engine = item.manifest.engine;
        if (card.download) {
          card.download.bytes = card.download.receipt.bytes;
        } else if (!item.manifest.offline?.zip) {
          try {
            card.agxArchive = await agxArchive(item, card, process.env.GA_AGX_ARCHIVES, openBrowser);
            console.log(`${card.id}: AGX desktop ZIP opened offline (${card.agxArchive.bytes} bytes)`);
          } catch (error) {
            console.warn(`::warning::${card.id}: no AGX archive: ${error.message.split('\n')[0]}`);
          }
        }
      }
    }
  } finally {
    await browser?.close();
  }
  const catalog = catalogData(games, meta, history);
  const cards = new Map(games.map(card => [card.id, card]));
  const feedback = admittedReuseFeedback(reuseGames);
  const reuse = await buildReuseCatalog({ repo: root, feedback, out: path.join(hub, 'reuse'),
    games: reuseGames.map(game => ({ ...game, card: cards.get(game.manifest.id) })) });
  // An explicitly requested private inventory stays outside the site tree.
  if (process.env.GA_LOCAL_MECHANICS) {
    const file = path.resolve(process.env.GA_LOCAL_MECHANICS);
    if (realpathSync(path.dirname(file)) !== path.dirname(file) || file.startsWith(output + path.sep)) {
      throw Error('Choose a private inventory outside the public build');
    }
    const { localCandidates } = await import('./capabilities/index.mjs');
    const resources = reuseGames.flatMap(({ manifest, packageDir }) => {
      const capability = reuse.capabilities.find(c => c.kind === 'game' && c.id === manifest.id);
      return capability ? [{ root: packageDir, capability, catalogRevision: reuse.revision }] : [];
    });
    writeFileSync(file, JSON.stringify(await localCandidates(resources)), { flag: 'wx', mode: 0o600 });
  }
  writeReuseFeedback(path.join(hub, 'reuse'), feedback);
  for (const item of reuse.skipped) console.warn(`reuse ${item.kind} ${item.id ?? ''} skipped: ${item.reason}`);
  writeJson(path.join(hub, 'catalog.json'), catalog);
  writeJson(path.join(hub, 'components.json'),discover(library()));
  writeJson(path.join(hub, 'catalog-fallback.json'), catalog);
  // Mods for games players already own, listed only when there is something to download: releases whose in-game
  // run passed, and previews marked as untested.
  const mods = buildModCatalog();
  for (const problem of mods.problems) console.warn(`mod release skipped: ${problem}`);
  writeJson(path.join(hub, 'mods.json'), hubCatalog(mods.catalog));
  for (const { id, dir } of mods.releaseDirs) {
    copy(path.join(dir, 'player.zip'), path.join(hub, 'mod-downloads', id, 'player.zip'));
  }
  writeFileSync(path.join(hub, 'catalog-data.mjs'), catalogModule(games));
  writeJson(path.join(site, 'registry.json'), registry);
  writeJson(path.join(output, 'response-headers', 'hub.json'), { '/*': safeHeaders, ...launcherHeaders });
  if (!origins) console.log('Gallery-only build. Set GA_HUB_ORIGIN and GA_GAME_DOMAIN to export playable packages.');
  console.log(`Built ${games.length} games under ${hub} (${launchCount} launch gallery games, ${originCount} configured play origins)`);
}

async function smallerClip(source, catalog, id) {
  try {
    for (const width of [640, 480, 360]) {
      const bytes = await sharp(source, { animated: true }).resize({ width, withoutEnlargement: true })
        .webp({ quality: 78, effort: 4 }).toBuffer();
      if (bytes.length > GIF_BUDGET) continue;
      const target = path.join(catalog, 'store', 'play.webp');
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, bytes);
      return `./catalog/${id}/store/play.webp`;
    }
  } catch (error) {
    console.warn(`${id}: could not optimize gameplay preview: ${error.message}`);
    return null;
  }
  console.warn(`${id}: gameplay preview exceeds ${GIF_BUDGET} bytes at gallery sizes`);
  return null;
}
