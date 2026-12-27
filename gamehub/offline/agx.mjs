// AGX desktop archives have a launch check, distinct from the full offline-route receipt.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { playableIdentity } from '../../harness/cli/lib/blind.mjs';
import { playerReady } from '../launch-catalog.mjs';
import { gameReady } from '../../harness/core/runtime.mjs';
import { archiveIndex, distributionNotices, playGuide } from './export.mjs';
import { bundleOfflineScripts } from './scripts.mjs';
import { prepareResources } from './resources.mjs';

async function checkLaunch(browser, root, manifest, locale) {
  const context = await browser.newContext({ offline: true, serviceWorkers: 'block', locale });
  const issues = [];
  const base = pathToFileURL(root + path.sep);
  try {
    await context.route(/^https?:/i, route => { issues.push('network dependency'); return route.abort(); });
    const page = await context.newPage();
    page.on('pageerror', error => issues.push(error.message));
    page.on('requestfailed', request => issues.push(request.url().slice(0, 200) + ' ' + request.failure()?.errorText));
    page.on('websocket', () => issues.push('network socket'));
    page.on('request', request => {
      if (request.url().startsWith('file:') && !request.url().startsWith(base.href)) issues.push('non-package file');
    });
    page.setDefaultTimeout(60000);
    await page.goto(new URL('index.html', base).href, { waitUntil: 'commit' });
    await page.waitForURL(pathToFileURL(path.join(root, manifest.entry)).href, { waitUntil: 'domcontentloaded' });
    const first = manifest.play?.steps?.[0];
    const ready = first?.click || first?.key ? page.waitForFunction(playerReady, first.click || null) : page.waitForFunction(gameReady);
    await ready.catch(error => { throw new Error(issues[0] || error.message); });
    if (issues.length) throw new Error(issues[0]);
  } finally { await context.close(); }
}

export async function agxArchive(item, card, destination, openBrowser) {
  const { packageDir, manifest, firstParty } = item;
  const work = realpathSync(mkdtempSync(path.join(tmpdir(), 'agx-zip-')));
  try {
    const stage = path.join(work, 'stage');
    const game = path.join(stage, 'game');
    const entry = path.join(stage, manifest.entry);
    if (manifest.id !== card.id || !entry.startsWith(game + path.sep) || !/\.html?$/i.test(entry))
      throw new Error('invalid playable entry');
    cpSync(path.join(packageDir, 'game'), game, { recursive: true, verbatimSymlinks: true });
    if (playableIdentity(stage, manifest).digest !== card.buildDigest) throw new Error('playable identity changed');
    await bundleOfflineScripts(game, entry);
    prepareResources(game, entry, { single: false, canvasImages: true, inlineFonts: true, declarations: manifest.offlineResources });
    const notices = await distributionNotices(packageDir, manifest, firstParty);
    for (const [name, text] of Object.entries(notices)) writeFileSync(path.join(stage, name), text);
    writeFileSync(path.join(stage, 'index.html'), archiveIndex(manifest));
    writeFileSync(path.join(stage, 'README.txt'), [card.id, card.version, card.buildDigest,
      card.contributors.map(c => c.name).join(', '), playGuide('https://agx.cool/#/gamehub')].join('\n'));
    // Normalise timestamps and ordering so identical builds reuse one edge file.
    const files = readdirSync(stage, { recursive: true, withFileTypes: true }).flatMap(file => {
      if (file.isDirectory()) return [];
      if (!file.isFile() || /[\r\n\\]/.test(file.name)) throw new Error('invalid archive file');
      const full = path.join(file.parentPath, file.name);
      utimesSync(full, 946684800, 946684800);
      return [path.relative(stage, full)];
    }).sort();
    const zip = path.join(work, 'game.zip');
    execFileSync('zip', ['-Xq', zip, '-@'], { cwd: stage, env: { PATH: process.env.PATH, TZ: 'UTC' }, input: files.join('\n') + '\n' });
    const extracted = path.join(work, 'extracted');
    execFileSync('unzip', ['-q', zip, '-d', extracted]);
    await checkLaunch(await openBrowser(), extracted, manifest, card.defaultLocale);
    const data = readFileSync(zip);
    const sha256 = createHash('sha256').update(data).digest('hex');
    mkdirSync(destination, { recursive: true });
    writeFileSync(path.join(destination, sha256 + '.zip'), data, { flag: 'wx' });
    return { buildDigest: card.buildDigest, entry: manifest.entry, sha256, bytes: data.length };
  } finally { rmSync(work, { recursive: true, force: true }); }
}
