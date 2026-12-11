import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { driveWitness, validWitnessCase, witnessMatches, witnessObservation } from '../harness/cli/lib/live-input.mjs';
import { BROWSER_READY_MS, launchBrowser } from '../harness/cli/lib/runtime.mjs';
import { buildDigestPattern, matchesDownloadReceipt } from './strings.mjs';

const policy = (response, directive) => response.headers.get('content-security-policy')?.split(';')
  .map((part) => part.trim().split(/\s+/)).find(([name]) => name === directive)?.slice(1) ?? [];

const mime = (response) => response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();

async function checkDownload(get, lobby, game, format, download) {
  const label = `${game.id}: ${format} download`;
  if (typeof download?.url !== 'string' || !download.url.trim()) throw new Error(`${label} needs a URL`);
  const { receipt } = download;
  if (!matchesDownloadReceipt(receipt, format, game)) throw new Error(`${label} needs a current verification receipt`);
  const response = await get(new URL(download.url, lobby));
  const expected = format === 'zip' ? ['application/zip', 'application/x-zip-compressed', 'application/octet-stream'] : ['text/html'];
  if (!expected.includes(mime(response))) {
    await response.body?.cancel();
    throw new Error(`${label} returned unexpected Content-Type ${mime(response)}`);
  }
  let bytes = 0;
  let prefix = Buffer.alloc(0);
  const hash = createHash('sha256');
  for await (const chunk of response.body ?? []) {
    if (prefix.length < 1024) prefix = Buffer.concat([prefix, Buffer.from(chunk.subarray(0, 1024 - prefix.length))]);
    bytes += chunk.length;
    if (bytes > receipt.bytes) break;
    hash.update(chunk);
  }
  if (bytes !== receipt.bytes) throw new Error(`${label} byte count differs from receipt`);
  let validBody = prefix.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  if (format === 'html') {
    let header = prefix.toString('utf8').trimStart();
    while (header.startsWith('<!--')) {
      const end = header.indexOf('-->');
      if (end < 0) break;
      header = header.slice(end + 3).trimStart();
    }
    validBody = /^(?:<!doctype\s+html\b|<html[\s>])/i.test(header);
  }
  if (!validBody) throw new Error(`${label} response body is not ${format.toUpperCase()}`);
  if (hash.digest('hex') !== receipt.sha256) throw new Error(`${label} SHA-256 differs from receipt`);
}

export async function playFirstStep(browser, { launcherUrl, entry, config }) {
  const witness = config.inputWitness;
  const item = witness?.cases?.[0];
  const address = new URL(launcherUrl);
  if (witness !== undefined) {
    if (witness?.version !== 2 || !validWitnessCase(item) ||
      (item.seed !== undefined && !Number.isSafeInteger(item.seed))) throw new Error('invalid first input witness');
    address.searchParams.set('seed', item.seed ?? 17);
  }
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  try {
    // The smoke check must not add a play to audience counts.
    if (config.stats) await context.route(new URL('/event', config.stats).href, (route) => route.abort());
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(address.href, { waitUntil: 'domcontentloaded', timeout: 15000 });
    const launcherFrame = page.locator('body.player > iframe');
    await launcherFrame.waitFor({ state: 'attached', timeout: 15000 });
    await page.locator('#status[hidden], .player-retry').waitFor({ state: 'attached', timeout: 16000 });
    if (!await page.locator('#status[hidden]').count()) throw new Error('game did not confirm readiness for this build');
    const handle = await launcherFrame.elementHandle();
    const frame = await handle.contentFrame();
    const actual = new URL(frame.url());
    if (actual.origin !== entry.origin || actual.pathname !== entry.pathname) throw new Error('unexpected game frame URL');

    if (item) {
      if (actual.searchParams.get('seed') !== address.searchParams.get('seed')) {
        throw new Error('game frame did not receive the declared input witness seed');
      }
      const { x, y } = await handle.boundingBox();
      let before;
      await driveWitness({
        locator: frame.locator.bind(frame), waitForFunction: frame.waitForFunction.bind(frame), keyboard: page.keyboard,
        mouse: {
          move: (left, top, options) => page.mouse.move(left + x, top + y, options),
          down: () => page.mouse.down(), up: () => page.mouse.up(),
        },
      }, item.events, {
        arm: async () => { before = await frame.evaluate(witnessObservation, item.expect); },
      });
      await frame.waitForFunction(witnessMatches, { check: item.expect, previous: before, requireChange: true },
        { timeout: BROWSER_READY_MS });
    } else {
      const findControl = (allowStart) => {
        const visible = (el) => el.getClientRects().length && getComputedStyle(el).visibility === 'visible'
          && !el.matches(':disabled') && !el.closest('[inert]');
        if (allowStart && [...document.querySelectorAll('[data-ga-ui="start"]')].some(visible)) return { start: true };
        const actions = window.__GA__?.legalActions?.();
        const controls = new Set([...document.querySelectorAll('[data-ga-action]')].filter(visible)
          .map((el) => el.getAttribute('data-ga-action')));
        const move = actions?.find(({ id, idle }) => !idle && controls.has(id));
        return move && { id: move.id };
      };
      const control = async (allowStart) => {
        const ready = await frame.waitForFunction(findControl, allowStart, { timeout: BROWSER_READY_MS });
        try { return await ready.jsonValue(); }
        finally { await ready.dispose(); }
      };
      let move = await control(true);
      if (move.start) {
        await frame.locator('[data-ga-ui="start"]:visible').first().click({ timeout: BROWSER_READY_MS });
        move = await control(false);
      }
      const before = await frame.evaluate(() => JSON.stringify(window.__GA__.state()));
      if (before === undefined) throw new Error('game state is unavailable');
      await frame.locator(`[data-ga-action=${JSON.stringify(move.id)}]:visible`).first().click({ timeout: BROWSER_READY_MS });
      await frame.waitForFunction((state) => {
        const after = JSON.stringify(window.__GA__.state());
        return after !== undefined && after !== state;
      }, before, { timeout: BROWSER_READY_MS });
    }
    if (errors.length) throw new Error(errors.join('; '));
  } finally {
    await context.close();
  }
}

async function checkBrowser(launches) {
  const { browser, message } = await launchBrowser('chromium');
  if (!browser) throw new Error(message);
  try {
    for (const launch of launches) {
      try {
        await playFirstStep(browser, launch);
      } catch (error) {
        throw new Error(`${launch.config.id}: launcher first step failed: ${error.message}`, { cause: error });
      }
    }
  } finally {
    await browser.close();
  }
}

export async function checkLiveHub(url, { fetcher = fetch, gameId, embedOrigin, browserCheck = checkBrowser } = {}) {
  const lobby = new URL(url);
  const get = async (address) => {
    if (address.protocol !== 'https:' || address.username || address.password) {
      throw new Error(`${address.origin}: HTTPS without credentials required`);
    }
    const response = await fetcher(address, { redirect: 'error', signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error(`${address}: HTTP ${response.status}`);
    return response;
  };
  if (!lobby.pathname.endsWith('/hub/')) throw new Error('Use the published lobby URL ending in /hub/');
  const lobbyResponse = await get(lobby);
  if (!lobbyResponse.headers.get('content-type')?.startsWith('text/html')) throw new Error('Lobby must serve HTML');
  if (embedOrigin && !policy(lobbyResponse, 'frame-ancestors').includes(embedOrigin)) {
    throw new Error(`Lobby Content-Security-Policy frame-ancestors must include ${embedOrigin}`);
  }
  await lobbyResponse.body?.cancel();
  const { games } = await (await get(new URL('catalog.json', lobby))).json();
  const candidates = games.filter((game) => !gameId || gameId === game.id);
  const selected = candidates.filter((game) => game.playable);
  if (!selected.length) throw new Error(gameId ? `No playable listing for ${gameId}` : 'No playable listings in the catalogue');
  for (const game of candidates) {
    if (game.download != null) await checkDownload(get, lobby, game, 'zip', game.download);
    if (game.downloadHtml != null) await checkDownload(get, lobby, game, 'html', game.downloadHtml);
  }
  const launches = [];
  for (const { id, buildDigest } of selected) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) throw new Error(`Invalid catalogue ID ${id}`);
    const launcherUrl = new URL(`play/${id}/`, lobby);
    const config = await (await get(new URL('launch.json', launcherUrl))).json();
    const entry = new URL(config.entry);
    if (config.id !== id || entry.origin === lobby.origin || !entry.pathname.startsWith('/game/')) {
      throw new Error(`${id}: launch.json must identify the game on an isolated /game/ origin`);
    }
    const launcher = await get(launcherUrl);
    const frameOrigins = policy(launcher, 'frame-src');
    const html = await launcher.text();
    // Static lobby hosts can serve the launcher policy in HTML.
    if (!(frameOrigins.length ? frameOrigins.includes(entry.origin) :
      html.includes(`frame-src ${entry.origin}`))) {
      throw new Error(`${id}: launcher frame-src must name ${entry.origin}`);
    }
    const game = await get(entry);
    if (!game.headers.get('content-type')?.startsWith('text/html')) throw new Error(`${id}: game entry must serve HTML`);
    for (const [name, value] of [['x-content-type-options', 'nosniff'], ['referrer-policy', 'no-referrer']]) {
      if (game.headers.get(name) !== value) throw new Error(`${id}: game response needs ${name}: ${value}`);
    }
    if (!policy(game, 'frame-ancestors').includes(lobby.origin)) {
      throw new Error(`${id}: game Content-Security-Policy frame-ancestors must include ${lobby.origin}`);
    }
    await game.body?.cancel();
    if (!buildDigestPattern.test(config.buildDigest) || config.buildDigest !== buildDigest) {
      throw new Error(`${id}: launcher must match the current catalogue build digest`);
    }
    launches.push({ launcherUrl, entry, config });
  }
  await browserCheck(launches);
  return selected.map(({ id }) => id);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [url, gameId] = process.argv.slice(2);
  try {
    if (!url) throw new Error('Usage: node gamehub/check-live.mjs <https://host/hub/> [game-id]');
    const ids = await checkLiveHub(url, { gameId, embedOrigin: process.env.GA_AGX_ORIGIN });
    console.log(`Live Hub checked advertised downloads and played the first step of ${ids.length} isolated launch(es): ${ids.join(', ')}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
