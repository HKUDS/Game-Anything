import { copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync,
  rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { packagePath, readCatalogConfig, readRegistry, registryAdmission, registryShapeProblems } from '../harness/cli/lib/registry.mjs';
import { buildOfflineArchive, writeOfflineLauncher } from './offline/archive.mjs';
import { buildCatalog as buildModCatalog, hubCatalog } from '../harness/cli/lib/mod/catalog.mjs';
import { fetchStandalone } from '../.github/verify-games.mjs';
import { GIF_BUDGET } from '../harness/cli/lib/pack-gif.mjs';
import { catalogModule, gameHeaders, hubHeaders, launch, localeConfig, safeHeaders } from './policy.mjs';
import { catalogCard, catalogData, catalogHistory, catalogSettings, discoverLaunch, launchGameHeaders,
  lobbyCatalogFallback } from './launch-catalog.mjs';

// Weather reads the landscape pixels to crop its painted rows. Keeping the
// other art as ordinary files avoids an unnecessary second copy in the ZIP.
const canvasReadbackImages = new Map([['weather', ['assets/art/landscape.png']]]);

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
const registry = readRegistry(input);
const shapeProblems = registryShapeProblems(registry);
if (shapeProblems.length) throw new Error(shapeProblems.join('\n'));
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

async function writeDownload(browser, { entry, packageDir, gameRoot, languages, registration }, hub) {
  const folder = mkdtempSync(path.join(tmpdir(), 'ga-hub-download-'));
  try {
    const staged = path.join(folder, 'package');
    const game = path.join(staged, 'game');
    cpSync(path.join(gameRoot, 'game'), game, { recursive: true });
    const packageLicense = path.join(packageDir, registration?.license.file ?? 'LICENSE');
    const license = registration || lstatSync(packageLicense, { throwIfNoEntry: false })?.isFile() ?
      packageLicense : path.join(root, 'LICENSE');
    copy(license, path.join(staged, 'LICENSE'));
    const packageNotices = path.join(packageDir, 'THIRD_PARTY_NOTICES.md');
    const notices = lstatSync(packageNotices, { throwIfNoEntry: false })?.isFile() ? packageNotices :
      registration ? null : path.join(root, 'THIRD_PARTY_NOTICES.md');
    if (notices) copy(notices, path.join(staged, 'THIRD_PARTY_NOTICES.md'));
    const noticeFiles = [notices && 'THIRD_PARTY_NOTICES.md', 'game/assets/manifest.json', 'game/']
      .filter((name) => name && existsSync(path.join(staged, name))).join(', ');
    writeFileSync(path.join(staged, 'README.txt'), `GameHub · ${entry.id}

Extract the entire ZIP. Double-click index.html to play in a desktop browser that supports the offline package.
See LICENSE and check ${noticeFiles} for asset credits and third-party notices.
Back to GameHub: ${hubUrl}

请完整解压 ZIP，再双击 index.html，用支持本地文件的桌面浏览器离线游玩。
许可证见 LICENSE。素材署名和第三方声明请查阅 ${noticeFiles}。
返回游戏大厅：${hubUrl}
`);
    writeOfflineLauncher(staged, entry.entry, `${entry.id} · GameHub`);

    const archive = path.join(folder, 'game.zip');
    const result = await buildOfflineArchive(browser, { staged, archive, entry: entry.entry, languages,
      canvasImages: canvasReadbackImages.get(entry.id) });
    if (result.failure) {
      const stage = result.failure === 'bundling' ? 'offline bundling failed' :
        `offline check failed, ${result.bytes} candidate bytes`;
      console.warn(`${entry.id}: download unavailable (${stage}) ${result.reason}`);
      return null;
    }
    const { bytes, changes } = result;
    const downloads = path.join(hub, 'downloads');
    mkdirSync(downloads, { recursive: true });
    copyFileSync(archive, path.join(downloads, `${entry.id}.zip`));
    console.log(`${entry.id}: offline check passed (${[bytes + ' bytes', ...changes].join(', ')})`);
    return { url: `./downloads/${entry.id}.zip`, bytes };
  } finally {
    rmSync(folder, { recursive: true, force: true });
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
  const downloads = new Map();
  let launchCount = 0;
  let originCount = 0;
  const playPage = readFileSync(path.join(root, 'gamehub/play.html'), 'utf8');

  function writeLaunch(entry, table, languages, packageDir, headers, { filter, registration } = {}) {
    const gameRoot = path.join(output, 'game-origins', entry.id);
    cpSync(path.join(packageDir, 'game'), path.join(gameRoot, 'game'), {
      recursive: true, errorOnExist: true, force: false, filter,
    });
    const origin = `https://${entry.id}.${origins.domain}`;
    const route = `/hub/play/${entry.id}/`;
    const target = path.join(site, route);
    writeJson(path.join(target, 'launch.json'), launch(entry, table, origin, languages, meta.stats));
    const policy = hubHeaders(origin, null, meta.stats);
    writeFileSync(path.join(target, 'index.html'), documentPolicy(playPage, policy));
    launcherHeaders[route] = policy;
    launcherHeaders[route + 'index.html'] = policy;
    writeJson(path.join(output, 'response-headers', `${entry.id}.json`), { '/game/*': headers });
    downloads.set(entry.id, { entry, packageDir, gameRoot, languages, registration });
    originCount++;
  }

  for (const entry of registry.games) {
    const packageDir = packagePath(entry, entry.source.kind === 'standalone' ? standaloneRoot : input);
    const catalog = path.join(hub, 'catalog', entry.id);
    const manifest = JSON.parse(readFileSync(path.join(packageDir, 'ga.json'), 'utf8'));
    const languages = localeConfig(manifest);
    const table = {};
    for (const [lang, file] of languages.files) {
      if (existsSync(path.join(packageDir, file))) table[lang] = JSON.parse(readFileSync(path.join(packageDir, file), 'utf8'));
    }
    copy(path.join(packageDir, entry.cover), path.join(catalog, entry.cover));
    if (origins) writeLaunch(entry, table, languages, packageDir, gameHeaders(origins.site), { registration: entry });
    games.push(catalogCard(manifest, table, languages, {
      entry, registration: entry, repo: meta.repo, updated: history.gameUpdated(entry.id, entry.source),
      cover: `./catalog/${entry.id}/${entry.cover}`, playable: Boolean(origins),
    }));
  }

  for (const row of await discoverLaunch(input, { publicRelease: true, repo: meta.repo, history, config,
    excluded: new Set(registry.games.map(({ id }) => id)) })) {
    const { game, directory, card, table, languages, publicFiles, html } = row;
    if (games.some((entry) => entry.id === game.id)) continue;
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
  if (downloads.size) {
    const browser = await chromium.launch({ headless: true, timeout: 30000 });
    try {
      for (const card of games) {
        if (downloads.has(card.id)) card.download = await writeDownload(browser, downloads.get(card.id), hub);
      }
    } finally {
      await browser.close();
    }
  }
  const catalog = catalogData(games, meta, history);
  writeJson(path.join(hub, 'catalog.json'), catalog);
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
