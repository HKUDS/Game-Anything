import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { packageBytes, playableIdentity } from '../../harness/cli/lib/blind.mjs';
import { declaredLocaleProblems, localeConfig } from '../../harness/cli/lib/presentation.mjs';
import { offlineRoute, verifyOffline } from './verify.mjs';

const harness = fileURLToPath(new URL('../../', import.meta.url));
const present = (file) => lstatSync(file, { throwIfNoEntry: false });
const htmlText = (value) => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export function offlineRouteFile(root, evidenceDir) {
  const external = evidenceDir && path.join(evidenceDir, 'offline-route.json');
  const file = external && present(external) ? external : path.join(root, 'qa/offline-route.json');
  if (!present(file)?.isFile()) throw new Error('author a play route in qa/offline-route.json or --evidence-dir/offline-route.json');
  return JSON.parse(readFileSync(file, 'utf8'));
}

export async function distributionNotices(root, manifest, firstParty) {
  const license = manifest.license?.file ?? 'LICENSE';
  const notices = Object.create(null);
  if (firstParty && !manifest.license?.file && !present(path.join(root, 'LICENSE'))) {
    notices.LICENSE = readFileSync(path.join(harness, 'LICENSE'), 'utf8');
  } else {
    try {
      notices.LICENSE = (await packageBytes(root, license)).toString('utf8');
    } catch (error) {
      throw new Error(`cannot include the package licence ${license}: ${error.message}`);
    }
  }
  if (!notices.LICENSE.trim()) throw new Error(`package licence ${license} is empty`);
  if (present(path.join(root, 'THIRD_PARTY_NOTICES.md'))) {
    notices['THIRD_PARTY_NOTICES.md'] = (await packageBytes(root, 'THIRD_PARTY_NOTICES.md')).toString('utf8');
  } else if (firstParty) {
    notices['THIRD_PARTY_NOTICES.md'] = readFileSync(path.join(harness, 'THIRD_PARTY_NOTICES.md'), 'utf8');
  }
  return notices;
}

export const playGuide = (hubUrl) => `Offline play · 离线游玩

1. Extract the entire ZIP to a folder.
2. Double-click index.html in the extracted folder to play in a desktop browser.

1. 将整个 ZIP 解压到一个文件夹。
2. 双击解压后文件夹里的 index.html，在桌面浏览器中游玩。

See LICENSE, any THIRD_PARTY_NOTICES.md and the asset credits under game/.
许可证见 LICENSE。随包提供的 THIRD_PARTY_NOTICES.md 和 game/ 目录中有相关素材署名。
${hubUrl ? `\nGameHub · 游戏大厅\n${hubUrl}\n` : ''}`;

export const archiveIndex = ({ id, entry }) => `<!doctype html>
<meta charset="utf-8">
<title>${htmlText(id)}</title>
<script>location.replace(${JSON.stringify(entry.split('/').map(encodeURIComponent).join('/'))} + location.search + location.hash);</script>
`;

function publishReceipt(file, receipt) {
  writeFileSync(file, JSON.stringify(receipt, null, 2) + '\n', { flag: 'wx' });
}

// Both guest-facing entry points use the same compiler and acceptance path.
export async function exportOffline({ root, manifest, format, out, evidenceDir, route, browser, firstParty = false,
  hubUrl, expectedDigest, writeEvidence = true }) {
  if (!['zip', 'html'].includes(format) || !out || (writeEvidence && !evidenceDir)) {
    throw new Error('ga export <dir> --format zip|html --out <new path> --evidence-dir <dir>');
  }
  root = realpathSync(root);
  const output = path.resolve(out);
  if (present(output)) throw new Error('choose a new output file');
  if (path.extname(output).toLowerCase() !== '.' + format) throw new Error(`--out needs a .${format} suffix`);
  if (typeof manifest.id !== 'string' || !manifest.id || typeof manifest.version !== 'string' || !manifest.version.trim() ||
      !manifest.entry?.startsWith('game/') || !/\.html?$/i.test(manifest.entry)) {
    throw new Error('export needs a game id, game version and HTML entry inside game/');
  }
  const build = playableIdentity(root, manifest);
  if (expectedDigest && expectedDigest !== build.digest) throw new Error('playable build differs from the requested catalogue build');
  const localeProblems = declaredLocaleProblems(manifest.i18n);
  if (localeProblems.length) throw new Error(localeProblems.join(', '));
  const languages = localeConfig(root, manifest);
  if (!languages.locales.length) throw new Error('declare the shipped language in ga.json i18n');
  route ??= offlineRouteFile(root, evidenceDir);
  for (const locale of languages.locales) offlineRoute(route, locale);
  const notices = await distributionNotices(root, manifest, firstParty);

  mkdirSync(path.dirname(output), { recursive: true });
  const parent = realpathSync(path.dirname(output));
  const game = path.join(root, 'game');
  if (parent === game || parent.startsWith(game + path.sep)) throw new Error('export output must be outside game/');
  const target = path.join(parent, path.basename(output));
  let receiptFile;
  if (writeEvidence) {
    mkdirSync(evidenceDir, { recursive: true });
    evidenceDir = realpathSync(evidenceDir);
    if (evidenceDir === game || evidenceDir.startsWith(game + path.sep)) throw new Error('evidence must be outside game/');
    receiptFile = path.join(evidenceDir, path.basename(out) + '.receipt.json');
    if (present(receiptFile)) throw new Error(`choose a new receipt path (already exists: ${receiptFile})`);
  }

  const work = realpathSync(mkdtempSync(path.join(tmpdir(), 'ga-offline-')));
  const delivery = mkdtempSync(path.join(parent, '.ga-offline-'));
  const artifact = path.join(delivery, path.basename(target));
  let ownedBrowser;
  try {
    const [{ bundleOfflineScripts }, { prepareResources }] = await Promise.all([import('./scripts.mjs'), import('./resources.mjs')]);
    const stage = path.join(work, 'package');
    const stagedGame = path.join(stage, 'game');
    const entry = path.join(stage, manifest.entry);
    const resetStage = async () => {
      rmSync(stage, { recursive: true, force: true });
      cpSync(game, stagedGame, { recursive: true, verbatimSymlinks: true });
      if (playableIdentity(stage, manifest).digest !== build.digest) throw new Error('playable build changed during export');
      await bundleOfflineScripts(stagedGame, entry);
    };
    await resetStage();
    const makeCandidate = (canvasImages) => {
      const html = prepareResources(stagedGame, entry, { single: format === 'html', canvasImages,
        declarations: manifest.offlineResources, notices });
      if (format === 'html') {
        writeFileSync(artifact, html, { flag: 'wx' });
        return;
      }
      for (const [name, text] of Object.entries(notices)) writeFileSync(path.join(stage, name), text, { flag: 'wx' });
      writeFileSync(path.join(stage, 'index.html'), archiveIndex(manifest), { flag: 'wx' });
      writeFileSync(path.join(stage, 'README.txt'), playGuide(hubUrl), { flag: 'wx' });
      execFileSync('zip', ['-qr', artifact, 'index.html', 'README.txt', ...Object.keys(notices), 'game'], {
        cwd: stage, stdio: ['ignore', 'ignore', 'pipe'],
      });
    };
    makeCandidate(false);
    if (!browser) browser = ownedBrowser = await chromium.launch({ headless: true, timeout: 30000 });
    const extracted = path.join(work, 'extracted');
    const check = async () => {
      rmSync(extracted, { recursive: true, force: true });
      return verifyOffline(browser, { artifact, format, extracted, manifest, languages, route,
        capture: writeEvidence ? (page, name) => page.screenshot({
          path: path.join(evidenceDir, `${path.basename(out)}-${name}.png`), timeout: 10000,
        }) : undefined });
    };
    let tested;
    try {
      tested = await check();
    } catch (error) {
      if (format !== 'zip' || !error.taintedCanvas) throw error;
      rmSync(artifact);
      await resetStage();
      makeCandidate(true);
      tested = await check();
    }
    if (playableIdentity(root, manifest).digest !== build.digest) throw new Error('playable build changed during acceptance');
    const bytes = readFileSync(artifact);
    const receipt = { version: 1, game: build.game, gameVersion: build.version, format, buildDigest: build.digest,
      sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length, tested };
    linkSync(artifact, target);
    try {
      if (receiptFile) publishReceipt(receiptFile, receipt);
    } catch (error) {
      rmSync(target);
      throw error;
    }
    return { artifact: output, receiptFile, receipt };
  } catch (error) {
    if (format === 'html') throw new Error(`${error.message}. Try --format zip with a new .zip output path.`, { cause: error });
    throw error;
  } finally {
    try { await ownedBrowser?.close(); } finally {
      rmSync(delivery, { recursive: true, force: true });
      rmSync(work, { recursive: true, force: true });
    }
  }
}
