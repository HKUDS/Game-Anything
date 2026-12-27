// Shared plumbing: load a game package, serve it, open it in a headless browser.
import { openPackageFile } from './package-file.mjs';
export { openPackageFile };
import { createServer } from 'node:http';
import { realpath } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { captureViewport, localeConfig, manifestOptionsProblems } from '../cli/lib/presentation.mjs';
import { externalEvidenceDirectory, isPackageBodyPath } from '../cli/lib/package-layout.mjs';

import { nativePlayer } from '../cli/lib/qualifications.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const AGENT_SCRIPT = readFileSync(path.join(HERE, 'agents.browser.js'), 'utf8');
export const BROWSER_READY_MS = 8000;
export const RESULT_PRESENTATION_MS = 12000;

// Native exports publish the rules API before the first frame. Older games publish once.
export const gameReady = () => window.__GA__?.version === 1 && window.__GA_READY__ !== false;

export const DEFAULTS = {
  viewport: captureViewport({}),
  playtest: { episodes: 12, randomEpisodes: 40, idleEpisodes: 6, maxSteps: 600, minWinSteps: 20,
    rollouts: 4, rolloutDepth: 24 },
  thresholds: { informedWin: 0.6, randomWin: 0.05, idleWin: 0, learningGap: 0.3,
    minFontPx1080: 18, minContrast: 4.5 },
};

export class UsageError extends Error {}

// A game may only make its gates stricter, never looser.
const HIGHER_IS_STRICTER = new Set(['informedWin', 'learningGap', 'minFontPx1080', 'minContrast',
  'firstBeatSurvival', 'minEntries', 'minRounds', 'cleanRounds', 'minReferences', 'minWinSteps',
  'minWorldDesktop', 'minWorldPhone', 'minWorldAny', 'minActionsInWorld']);
export function tighten(defaults, overrides = {}) {
  const out = { ...defaults };
  for (const [k, v] of Object.entries(overrides || {})) {
    if (!(k in defaults) || typeof v !== 'number') continue;
    out[k] = HIGHER_IS_STRICTER.has(k) ? Math.max(defaults[k], v) : Math.min(defaults[k], v);
  }
  return out;
}

function checkManifestKeys(source) {
  // JSON.parse has already checked the syntax. Keep just strings and structure so
  // each object can check its keys before the parsed manifest is used.
  const containers = [];
  for (const [token] of source.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\],]/g)) {
    const current = containers.at(-1);
    switch (token) {
      case '{': containers.push({ keys: new Set(), key: null }); break;
      case '[': containers.push({ key: 0 }); break;
      case '}':
      case ']': containers.pop(); break;
      case ',': current.key = current.keys ? null : current.key + 1; break;
      default:
        if (current?.keys && current.key === null) {
          const key = JSON.parse(token);
          current.key = key;
          if (current.keys.has(key)) {
            const location = containers.map(({ key }) => /^[A-Za-z_$][\w$]*$/.test(key)
              ? `.${key}` : `[${JSON.stringify(key)}]`).join('');
            throw new UsageError(`ga.json repeats key at $${location}`);
          }
          current.keys.add(key);
        }
    }
  }
}

export function loadPackage(dir, { evidenceDir } = {}) {
  const root = path.resolve(dir);
  const manifestPath = path.join(root, 'ga.json');
  if (!existsSync(manifestPath)) throw new UsageError(`no ga.json in ${root}`);
  const source = readFileSync(manifestPath, 'utf8');
  const manifest = JSON.parse(source);
  checkManifestKeys(source);
  const missing = ['id', 'title', 'genre', 'entry', 'version'].filter(field => !manifest?.[field]);
  if (missing.length) throw new UsageError(`ga.json is missing ${missing.map(field => JSON.stringify(field)).join(', ')}`);
  const options = manifestOptionsProblems(manifest);
  if (options.length) throw new UsageError(options.join('; '));
  const { knowledgeGoal } = manifest;
  if ((knowledgeGoal !== undefined || manifest.claims?.knowledge === true ||
      (!nativePlayer(manifest) && manifest.claims?.knowledge !== false && (manifest.env || manifest.playtest))) &&
      (typeof knowledgeGoal !== 'string' || !knowledgeGoal.trim())) {
    throw new UsageError('ga.json is missing "knowledgeGoal"');
  }
  if (manifest.domain != null && manifest.subject != null && manifest.domain !== manifest.subject) {
    throw new UsageError('ga.json domain conflicts with subject');
  }
  const domain = manifest.domain ?? manifest.subject;
  if (domain != null && (typeof domain !== 'string' || !domain.trim())) {
    throw new UsageError('ga.json domain needs a name');
  }
  const readJson = (rel) => {
    const p = path.join(root, rel);
    return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null;
  };
  let evidenceRoot = root;
  if (evidenceDir) {
    try { evidenceRoot = externalEvidenceDirectory(root, evidenceDir); } catch (error) { throw new UsageError(error.message); }
  }
  const filePath = (...parts) => {
    const relative = parts.join('/');
    const directory = /^(?:game|agents|store)$/.test(relative);
    return path.join(directory || isPackageBodyPath(relative, manifest) ? root : evidenceRoot, ...parts);
  };
  return {
    root,
    evidenceRoot,
    manifest,
    domain,
    playerCapability: knowledgeGoal,
    viewport: captureViewport(manifest),
    languages: localeConfig(root, manifest),
    playtest: { ...DEFAULTS.playtest, ...(manifest.playtest || {}) },
    thresholds: tighten(DEFAULTS.thresholds, manifest.thresholds),
    knowledge: readJson('design/knowledge.json'),
    requirements: readJson('requirements.json'),
    path: filePath,
  };
}

const TYPES = new Map(Object.entries({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.gif': 'image/gif', '.avif': 'image/avif',
  '.webp': 'image/webp', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf',
  '.otf': 'font/otf', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.flac': 'audio/flac',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.wasm': 'application/wasm' }));

function webExportEncodings(accept = '') {
  const qualities = new Map(accept.toLowerCase().split(',').map((entry) => {
    const [name, ...params] = entry.trim().split(';');
    const q = params.map((param) => param.trim()).find((param) => param.startsWith('q='));
    const quality = q === undefined ? 1 : Number(q.slice(2));
    return [name.trim(), quality >= 0 && quality <= 1 ? quality : 0];
  }));
  const qualityOf = (name) => qualities.get(name) ?? qualities.get('*') ?? 0;
  return [['br', 'br'], ['gzip', 'gz']].filter(([name]) => qualityOf(name) > 0)
    .sort(([a], [b]) => qualityOf(b) - qualityOf(a));
}

export async function serve(root, { scope, publicFiles = [], responseHeaders = {}, review, port: requestedPort = 0 } = {}) {
  root = await realpath(root);
  const reviewRoot = review && await realpath(review.root);
  const server = createServer(async (req, res) => {
    if (req.headers.host !== `127.0.0.1:${req.socket.localPort}`) {
      res.writeHead(400).end();
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { allow: 'GET, HEAD' }).end();
      return;
    }
    try {
      const target = req.url.split('?')[0];
      if (!target.startsWith('/') || target.startsWith('//')) throw new Error('Invalid request target');
      const parts = target.split('/').slice(1);
      if (parts.at(-1) === '') parts.pop();
      const decoded = parts.map(decodeURIComponent);
      const reviewRequest = review && decoded[0] === review.segment;
      const fileRoot = reviewRequest ? reviewRoot : root;
      const fileParts = reviewRequest ? decoded.slice(1) : decoded;
      if (!reviewRequest && scope && decoded[0] !== scope && !(decoded.length === 1 && publicFiles.includes(decoded[0]))) {
        if (target === '/favicon.ico') return res.writeHead(204).end();
        throw new Error('Outside preview scope');
      }
      const raw = await openPackageFile(fileRoot, fileParts, { index: true });
      const ext = path.extname(raw.file).toLowerCase();
      const webExport = ext === '.wasm' || ext === '.pck';
      let selected = raw;
      let encoding;
      try {
        if (webExport) {
          for (const [name, extension] of webExportEncodings(req.headers['accept-encoding'])) {
            const parts = [...fileParts.slice(0, -1), `${fileParts.at(-1)}.${extension}`];
            const compressed = await openPackageFile(fileRoot, parts).catch(() => null);
            if (!compressed) continue;
            if (compressed.mtimeMs >= raw.mtimeMs && compressed.size < raw.size) {
              selected = compressed;
              encoding = name;
              break;
            }
            await compressed.handle.close();
          }
        }
        const body = req.method === 'HEAD' ? undefined : await selected.handle.readFile();
        res.writeHead(200, {
          ...(reviewRequest ? review.headers : responseHeaders),
          'content-type': TYPES.get(ext) || 'application/octet-stream',
          'content-length': selected.size,
          'x-content-type-options': 'nosniff',
          ...(webExport && { vary: 'Accept-Encoding' }),
          ...(encoding && { 'content-encoding': encoding }),
        });
        res.end(body);
      } finally {
        if (selected !== raw) await selected.handle.close();
        await raw.handle.close();
      }
    } catch (error) {
      // Chrome requests a site icon even when none is declared.
      if (req.url === '/favicon.ico' && error.code === 'ENOENT') return res.writeHead(204).end();
      if (!res.headersSent) res.writeHead(404).end('not found');
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(requestedPort, '127.0.0.1', resolve);
  });
  const { port } = server.address();
  return { base: `http://127.0.0.1:${port}`, close: () => new Promise((r) => server.close(r)) };
}

export function browserSettings(engine, { manifest, channel } = {}) {
  const fullBrowser = ['3d', 'webgl', 'webgl2', 'godot', 'unity'].includes(manifest?.engine)
    || manifest?.look?.dimension === '3d';
  engine ??= fullBrowser ? 'chromium' : process.env.GA_BROWSER_ENGINE || 'chromium';
  // The Linux arm64 verifier image installs Playwright's full Chromium
  // browser but has no branded Chrome. Never retry a failed explicit channel.
  const desktop = process.platform === 'linux' && process.arch === 'arm64' ? 'chromium' : 'chrome';
  if (engine === 'chromium') channel ??= fullBrowser ? desktop : process.env.GA_CHROMIUM_CHANNEL;
  return { engine, channel };
}

export async function launchBrowser(engine, options) {
  const settings = browserSettings(engine, options);
  ({ engine } = settings);
  const { channel } = settings;
  if (!['chromium', 'firefox', 'webkit'].includes(engine)) {
    return { status: 'unsupported', engine, reason: 'unknown_engine', gateStatus: 'NOT_RUN', message: `Unknown browser engine ${engine}. Set GA_BROWSER_ENGINE to chromium, firefox or webkit.` };
  }
  try {
    const playwright = await import('playwright');
    const browser = await playwright[engine].launch({ headless: true, ...(channel && { channel }) });
    return { status: 'supported', engine, ...(channel && { channel }), browser };
  } catch (error) {
    return browserLaunchFailure(error, engine, channel);
  }
}

export function browserLaunchFailure(error, engine, channel) {
  const details = String(error?.message ?? error);
  const message = details.split('\n')[0];
  const timedOut = error?.name === 'TimeoutError';
  const branded = channel && !['chromium', 'firefox', 'webkit'].includes(channel);
  const edge = branded && channel.startsWith('msedge');
  const fix = branded
    ? `Install ${edge ? 'Microsoft Edge' : 'Google Chrome'} (\`npx playwright install ${edge ? 'msedge' : 'chrome'}\`)`
    : `Install with \`npx playwright install ${engine}\``;
  const missing = /Executable doesn't exist|Cannot find package|Cannot find module|Chromium distribution '[^']+' is not found at/.test(details);
  const denied = /\bEPERM\b|\bEACCES\b|operation not permitted|permission denied|access is denied|No usable sandbox|Sandbox:[^\n]*\bdeny\(/i;
  const permission = [...details.split('\n'), error?.code].find(line => line && denied.test(line));
  const mach = permission && /bootstrap_check_in|mach_port|MachPortRendezvousServer/i.test(permission);
  const closed = /Target (?:page, context or browser|browser|page|context) has been closed/i.test(details);
  const label = `${engine}${channel ? `/${channel}` : ''}`;
  const compare = 'Run the same ga doctor command in the host terminal to compare. Use a host execution environment that permits browser launch, or an explicitly authorized local isolated test environment.';
  const reason = timedOut ? 'startup_timeout' : missing ? 'not_installed' : 'launch_failed';
  const diagnostic = timedOut
    ? { code: 'startup_timeout', recovery: 'Retry after checking machine load and the browser startup log.' }
    : missing ? { code: 'not_installed', recovery: `${fix} and rerun the same command.` }
      : permission ? { code: mach ? 'mach_permission_denied' : 'permission_denied',
        evidence: permission.trim(), recovery: compare }
        : closed ? { code: 'possible_host_restriction', recovery: `The browser closed during startup; a crash or host permission restriction is possible. ${compare}` }
          : { code: 'launch_failed', recovery: 'Inspect the browser launch error and configuration, then rerun the same command.' };
  return { status: 'unsupported', engine, ...(channel && { channel }),
    reason,
    gateStatus: 'NOT_RUN',
    diagnostic,
    message: `${timedOut ? 'Browser startup timed out' : 'Browser failed to start'} (${label}). ${
      permission && !timedOut && !missing ? `${mach ? 'macOS Mach-port registration was denied' : 'The launch log reports a permission or sandbox denial'}. ${diagnostic.evidence}. ` : ''
    }${diagnostic.recovery} ${message}` };
}

export async function openBrowser(engine, options) {
  const launch = await launchBrowser(engine, options);
  if (launch.browser) return launch.browser;
  throw Object.assign(new Error(launch.message), launch);
}

export function gameEntryURL(base, entry, { seed, lang, fast } = {}) {
  const query = new URLSearchParams();
  if (seed !== undefined) query.set('seed', String(seed));
  if (fast) query.set('fast', '1');
  if (lang) query.set('lang', lang);
  const pathname = entry.split('/').map(encodeURIComponent).join('/');
  return `${base}/${pathname}${query.size ? `?${query}` : ''}`;
}

// Open the game, wait for the Game API, inject the agents. Collects page errors.
export async function openGame(browser, pkg, base, {
  seed = 1, fast = true, viewport, lang, deviceScaleFactor = 1, hasTouch = false, timeout = BROWSER_READY_MS, injectAgent = true,
  start = true, retryTimeout = true, configureContext, configurePage, reducedMotion, entryURL, priorAttempts = [], requireGameAPI = true,
  browserLocale,
} = {}) {
  const context = await browser.newContext({ viewport: viewport || pkg.viewport, deviceScaleFactor, hasTouch, reducedMotion,
    ...(entryURL && { isMobile: hasTouch, serviceWorkers: 'block', ...(viewport && { screen: viewport }) }),
    ...(browserLocale && { locale: browserLocale }),
    ...(configureContext && { serviceWorkers: 'block' }) });
  const errors = [];
  const url = entryURL ?? gameEntryURL(base, pkg.manifest.entry, { seed, fast, lang });
  const attempts = [...priorAttempts];
  try {
    await configureContext?.(context);
    const page = await context.newPage();
    await configurePage?.(page);
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()} ${m.location().url}`.trim()); });
    if (entryURL) {
      page.on('requestfailed', (request) => errors.push(`${request.url()}: ${request.failure()?.errorText}`));
      page.on('response', (response) => {
        if (response.status() >= 400) errors.push(`${response.url()}: HTTP ${response.status()}`);
      });
    }
    let httpStatus = 0, apiReady = false, agentReady = false, readinessError = null;
    let phase = 'loading the entry';
    try {
      const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout });
      httpStatus = response?.status() ?? 0;
      if (!response?.ok()) throw new Error(`entry returned HTTP ${httpStatus}`);
      phase = 'waiting for window.__GA__ and first paint';
      if (requireGameAPI) await page.waitForFunction(gameReady, null, { polling: 50, timeout });
      else {
        await page.locator('body').waitFor({ state: 'attached', timeout });
        await page.waitForFunction(() => window.__GA_READY__ !== false, null, { polling: 50, timeout });
      }
      apiReady = true;
      // Verification suites measure play, so a game that opens on a ready screen (ux-contract.md,
      // "Start, pause and reset") is started here. The controls suite opts out with start: false.
      if (start) {
        phase = 'activating the Start control';
        const control = page.locator('[data-ga-ui="start"]').filter({ visible: true });
        if (await control.count()) {
          if (hasTouch) await control.first().tap({ timeout });
          else await control.first().click({ timeout });
        }
      }
      if (injectAgent) {
        phase = 'injecting the browser agent';
        // The community verifier imposes the hosted CSP itself. Run its
        // trusted driver through Playwright without relaxing that policy.
        if (process.env.GA_COMMUNITY_GAME_HEADERS === '1') await page.evaluate(AGENT_SCRIPT);
        else await page.addScriptTag({ content: AGENT_SCRIPT });
        agentReady = await page.evaluate(() => typeof window.__GA_AGENTS__?.episode === 'function');
        if (!agentReady) throw new Error('injected agent API is missing');
      }
    } catch (error) {
      const size = viewport || pkg.viewport;
      const label = `${apiReady ? 'after startup' : 'startup'}, ${phase}, ${size ? `${size.width}×${size.height}` : 'default viewport'}, seed ${new URL(url).searchParams.get('seed') ?? 'default'}`;
      const message = error.message.split('\n')[0];
      attempts.push(`attempt ${attempts.length + 1}: ${error.name === 'TimeoutError' ? `Game response timed out after ${timeout} ms ` : ''}(${label}) · ${message}${errors[0] ? ` · ${errors[0]}` : ''}`);
      readinessError = attempts.join('; ');
      if (error.name === 'TimeoutError' && !apiReady && retryTimeout) {
        await context.close();
        return await openGame(browser, pkg, base, { seed, fast, viewport, lang, deviceScaleFactor, hasTouch, timeout, injectAgent,
          start, retryTimeout: false, configureContext, configurePage, reducedMotion, entryURL, priorAttempts: attempts, requireGameAPI, browserLocale });
      }
    }
    if (!readinessError) attempts.push(`attempt ${attempts.length + 1}: ready`);
    return { page, context, errors, apiReady, agentReady, readinessError, httpStatus, url, attempts };
  } catch (error) {
    await context.close().catch(() => {});
    throw error;
  }
}

// Pixel statistics of a PNG, computed in a blank page so no image library is needed.
// Direct page openers (animation, no-text and feel probes) press Start themselves: they measure play,
// and a game that opens on a ready screen keeps its action targets out of the DOM until play begins
// (ux-contract.md, "Start, pause and reset"). The click runs inside the page so a paused probe clock
// cannot stall Playwright's actionability checks. Games without a start control are left alone.
export function pressStart(page) {
  return page.evaluate(() => {
    const control = document.querySelector('[data-ga-ui="start"]');
    if (!control || !control.getClientRects().length) return false;
    control.click();
    return true;
  });
}

export async function imageStats(browser, png) {
  const page = await browser.newPage();
  try {
    return await page.evaluate(async (b64) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const w = 64, h = Math.max(1, Math.round((64 * img.height) / img.width));
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0, w, h);
      const d = g.getImageData(0, 0, w, h).data;
      let sum = 0, sum2 = 0, n = 0, hsh = 2166136261;
      const colors = new Set();
      for (let i = 0; i < d.length; i += 4) {
        const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
        sum += l; sum2 += l * l; n++;
        colors.add((d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | (d[i + 2] >> 4));
        hsh ^= (d[i] >> 3) ^ ((d[i + 1] >> 3) << 5) ^ ((d[i + 2] >> 3) << 10);
        hsh = Math.imul(hsh, 16777619);
      }
      const mean = sum / n;
      return { variance: sum2 / n - mean * mean, colors: colors.size, hash: (hsh >>> 0).toString(16) };
    }, png.toString('base64'));
  } finally {
    await page.close();
  }
}
