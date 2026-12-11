import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { gameReady } from '../../harness/cli/lib/runtime.mjs';

const entryUrlPath = (entry) => entry.split('/').map(encodeURIComponent).join('/');

export function writeOfflineLauncher(staged, entry, title) {
  const text = title.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  writeFileSync(path.join(staged, 'index.html'), `<!doctype html>
<meta charset="utf-8">
<title>${text}</title>
<script>location.replace(${JSON.stringify(entryUrlPath(entry))} + location.search + location.hash);</script>
`);
}

function offlineData(gameDir, entry, { images, previous, insertBeforeScripts }) {
  const html = readFileSync(entry, 'utf8');
  const data = Object.create(null);
  const types = { '.json': 'application/json', '.ogg': 'audio/ogg' };
  const imageTypes = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
    '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.svg': 'image/svg+xml' };
  const base = pathToFileURL(gameDir + path.sep).pathname;
  for (const file of readdirSync(gameDir, { recursive: true }).sort()) {
    const ext = path.extname(file).toLowerCase();
    const relative = file.split(path.sep).join('/');
    const embedImage = images === true || (Array.isArray(images) && images.includes(relative));
    const type = types[ext] || (embedImage && imageTypes[ext]);
    if (!type || !lstatSync(path.join(gameDir, file)).isFile()) continue;
    const url = pathToFileURL(path.join(gameDir, file));
    const name = url.pathname.slice(base.length);
    data[name] = [type, readFileSync(url).toString('base64')];
  }
  if (!Object.keys(data).length) return false;
  const script = path.join(gameDir, 'ga-offline-data.js');
  const src = path.relative(path.dirname(entry), script).split(path.sep).join('/');
  const tag = `<script src="${src}"></script>`;
  const updated = previous ? html : insertBeforeScripts(html, tag);
  if (!previous && (html === updated || existsSync(script))) return false;
  writeFileSync(script, `(() => {
  const data = ${JSON.stringify(data)};
  const base = new URL('.', document.currentScript.src).href;
  const lookup = (url) => {
    url.search = url.hash = '';
    const key = url.href.slice(base.length);
    if (url.href.startsWith(base) && Object.hasOwn(data, key)) return data[key];
  };
  const fetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input, document.baseURI);
    const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
    const match = method.toUpperCase() === 'GET' && lookup(url);
    if (!match) return fetch(input, init);
    const [type, bytes] = match;
    return new Response(Uint8Array.from(atob(bytes), (char) => char.charCodeAt(0)),
      { headers: { 'Content-Type': type } });
  };
  ${images ? `
  // Local file URLs taint a canvas. Use the identical image bytes via data:.
  const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  Object.defineProperty(HTMLImageElement.prototype, 'src', {
    ...src,
    set(value) {
      const match = lookup(new URL(value, document.baseURI));
      src.set.call(this, match?.[0].startsWith('image/') ? 'data:' + match[0] + ';base64,' + match[1] : value);
    },
  });
  ` : ''}
})();\n`);
  if (!previous) writeFileSync(entry, updated);
  return true;
}

async function verifyDownload(browser, archive, extracted, entry, languages) {
  rmSync(extracted, { recursive: true, force: true });
  execFileSync('unzip', ['-q', archive, '-d', extracted]);
  const archiveBase = pathToFileURL(realpathSync(extracted) + path.sep).href;
  const index = new URL('index.html', archiveBase);
  const entryUrl = new URL(entry, archiveBase);
  const locales = [null, ...languages.locales.filter((locale) => locale !== languages.defaultLocale)];
  for (const locale of locales) {
    const context = await browser.newContext({ offline: true, serviceWorkers: 'block', locale: locale ?? languages.defaultLocale });
    const errors = [];
    const failedRequests = [];
    let page;
    try {
      page = await context.newPage();
      page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('request', (request) => {
        const url = new URL(request.url());
        if (url.protocol === 'file:' && !url.href.startsWith(archiveBase)) {
          errors.push('requested a local file outside the archive');
        }
      });
      page.on('requestfailed', (request) => failedRequests.push(request.url()));
      index.search = locale ? new URLSearchParams({ lang: locale }).toString() : '';
      await page.goto(index.href, { waitUntil: 'commit', timeout: 10000 });
      await page.waitForURL((url) => url.protocol === 'file:' && url.pathname === entryUrl.pathname,
        { timeout: 10000 });
      if (!errors.length && !failedRequests.length) {
        await page.waitForFunction(gameReady, null, { timeout: 10000 });
        await delay(250);
      }
    } catch (error) {
      errors.push(error.message.split('\n')[0]);
    } finally {
      page?.removeAllListeners();
      await context.close();
    }
    if (errors.length || failedRequests.length) {
      return {
        reason: `${locale ?? languages.defaultLocale ?? 'default locale'}: ${(errors[0] ?? `failed request ${failedRequests[0]}`)
          .replaceAll(archiveBase, 'file://<archive>/').replace(/\s+/g, ' ')}`,
        localData: failedRequests.some((request) => {
          const url = new URL(request);
          return url.protocol === 'file:' && /\.(?:json|ogg)$/i.test(url.pathname);
        }) || errors.some((message) => /^Fetch API cannot load file:\/\/\S+\.(?:json|ogg)\b/i.test(message)),
        taintedCanvas: errors.some((message) => /canvas has been tainted by cross-origin data/i.test(message)),
      };
    }
  }
  return null;
}

export function zipDirectory(staged, archive, { reproducible = false } = {}) {
  rmSync(archive, { force: true });
  if (reproducible) {
    // Use a fixed local DOS timestamp and omit extra attributes so retries can compare ZIP bytes.
    const timestamp = new Date(2000, 0, 1);
    const entries = readdirSync(staged, { recursive: true }).sort();
    for (const entry of entries) utimesSync(path.join(staged, entry), timestamp, timestamp);
    execFileSync('zip', ['-qX', archive, '-@'], { cwd: staged, input: entries.join('\n') + '\n' });
  } else {
    execFileSync('zip', ['-qr', archive, ...readdirSync(staged)], { cwd: staged });
  }
}

// Work on a staged copy. Test the extracted archive with network access disabled.
export async function buildOfflineArchive(browser, { staged, archive, entry, languages, canvasImages, reproducible }) {
  const game = path.join(staged, 'game');
  const stagedEntry = path.join(staged, entry);
  const extracted = path.join(path.dirname(archive), 'extracted');
  const { bundleOfflineScripts, insertBeforeScripts } = await import('./scripts.mjs');
  let bundled;
  try {
    bundled = await bundleOfflineScripts(game, stagedEntry);
  } catch (error) {
    return { failure: 'bundling', reason: error.message };
  }
  const check = () => {
    zipDirectory(staged, archive, { reproducible });
    return verifyDownload(browser, archive, extracted, entryUrlPath(entry), languages);
  };
  let failure = await check();
  let usesOfflineData = false;
  let usesOfflineImages = false;
  if (failure?.localData || failure?.taintedCanvas) {
    const images = canvasImages || failure.taintedCanvas;
    usesOfflineData = offlineData(game, stagedEntry, { images, insertBeforeScripts });
    usesOfflineImages = usesOfflineData && Boolean(images);
    if (usesOfflineData) failure = await check();
  }
  if (failure?.taintedCanvas && !usesOfflineImages) {
    usesOfflineImages = offlineData(game, stagedEntry, { images: true, previous: usesOfflineData, insertBeforeScripts });
    if (usesOfflineImages) {
      usesOfflineData = true;
      failure = await check();
    }
  }
  const bytes = statSync(archive).size;
  if (failure) return { failure: 'check', reason: failure.reason, bytes };
  const changes = [bundled && 'bundled modules', usesOfflineData && 'bundled local data',
    usesOfflineImages && 'embedded canvas images'].filter(Boolean);
  return { bytes, changes };
}
