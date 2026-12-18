// Browser evidence for reviewer sessions. The experience driver only sends ordinary UI inputs.
import { mkdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { packageJSON, playableIdentity } from './blind.mjs';
import { assessPlayExperience, experienceDelta, experienceHash, PLAY_EXPERIENCE_VERSION } from './play-experience.mjs';
import { runtimeDigest } from './preview-runtime.mjs';
import { BROWSER_READY_MS, browserSettings, gameEntryURL, loadPackage, openBrowser, openGame, serve } from '../../core/runtime.mjs';

const SAMPLE_TIMES = [60_000, 300_000];
const terminal = ({ status }) => status !== 'playing' && status !== null;
const active = ({ input }) => !['scroll', 'wait'].includes(input.kind);

// Use the world and HUD annotations used by art/notext. Capture the actual
// compositor, including canvas and SVG, while keeping the layout fixed.
const SCENE_HUD = '[data-ga-hud], [data-ga-meter], meter, progress, body > header, body > footer, [role="banner"], [role="contentinfo"]';
const SCENE_PANELS = '[data-ga-panel], nav, [role="toolbar"], form, [role="listbox"]';
// Summary overlays may have art and still cover the consequence on the board.
const SCENE_OVERLAYS = '[role="dialog"], :is(#end, #result):has([data-ga-ui="restart"], [data-ga-ui="retry"]), :is(section, aside):has(> [data-ga-cause]):has([data-ga-ui="restart"], [data-ga-ui="retry"])';
const SCENE_HIDE = `:is(${SCENE_HUD}, ${SCENE_PANELS}, ${SCENE_OVERLAYS})`;
const SCENE_STYLE = `
  *, *::before, *::after, *::marker, *::placeholder {
    -webkit-text-fill-color: transparent !important;
    -webkit-text-stroke-color: transparent !important;
    text-shadow: none !important;
    text-decoration-color: transparent !important;
  }
  svg text, svg tspan, svg textPath { fill: transparent !important; stroke: transparent !important; }
  ${SCENE_HIDE}, ${SCENE_HIDE} * {
    visibility: hidden !important;
  }
`;

async function sceneLayout(page, input = {}) {
  const locator = input.target ? await page.locator(input.target).elementHandle({ timeout: BROWSER_READY_MS }) : null;
  try {
    return await page.evaluate(({ input, hud, panels, locator }) => {
      const world = '[data-ga-world], [data-ga-world-surface], canvas, svg:not(svg svg)';
      const objects = '[data-ga-world-object], [data-ga-card], .ga-card[data-ga-action]';
      const box = (el) => {
        const r = el.getBoundingClientRect();
        const x = Math.max(0, Math.floor(r.left)), top = Math.max(0, Math.floor(r.top));
        const right = Math.min(innerWidth, Math.ceil(r.right)), bottom = Math.min(innerHeight, Math.ceil(r.bottom));
        if (right <= x || bottom <= top || getComputedStyle(el).visibility !== 'visible') return null;
        return { x, y: top, width: right - x, height: bottom - top };
      };
      const all = (selector) => [...document.querySelectorAll(selector)];
      const boxes = (nodes) => nodes.map(box).filter(Boolean);
      const surfaces = all(world).filter((el) => {
        if (el.closest(hud + ',' + panels)) return false;
        if (el.matches('[data-ga-world], [data-ga-world-surface]')) return true;
        const r = el.getBoundingClientRect();
        return r.width * r.height >= 0.04 * innerWidth * innerHeight;
      });
      const actions = all('[data-ga-action], button, [role="button"]').filter((el) =>
        !el.matches(':disabled, [aria-disabled="true"], [data-ga-ui]') && box(el));
      const banks = new Map();
      for (const el of actions) {
        if (el.hasAttribute('data-ga-next') || el.matches('[data-ga-card], .ga-card') ||
            el.closest('[role="gridcell"][data-ga-world-object]')) continue;
        const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
        if (!el.contains(document.elementFromPoint(x, y))) continue;
        const parent = el.closest(panels) ?? el.parentElement;
        const rows = banks.get(parent) ?? [];
        const row = rows.find(({ top, height }) => Math.abs(top - r.top) <= 4 && Math.abs(height - r.height) <= 4);
        if (row) row.nodes.push(el);
        else rows.push({ top: r.top, height: r.height, nodes: [el] });
        banks.set(parent, rows);
      }
      const rows = [...banks.values()].flat().filter(({ nodes }) => nodes.length >= 2);
      const bankControls = new Set(rows.flatMap(({ nodes }) => nodes));
      const panelDominated = rows.length >= 2 && bankControls.size >= 4 && bankControls.size >= 0.75 * actions.length;
      const textual = actions.length >= 2 && actions.every((el) => {
        const word = el.innerText ?? '';
        return !el.matches(objects) && !el.querySelector('img, svg, canvas, picture, video') &&
          ((word.match(/\p{Script=Han}/gu) ?? []).length >= 4 || word.replace(/[^\p{L}]/gu, '').length >= 8);
      });
      const wordedMenu = textual && ['left', 'top'].some((edge) => {
        const rects = actions.map((el) => el.getBoundingClientRect());
        const vertical = edge === 'left';
        const size = vertical ? 'width' : 'height';
        const start = vertical ? 'top' : 'left', end = vertical ? 'bottom' : 'right';
        return rects.every((r) => Math.abs(r[edge] - rects[0][edge]) <= 4 && Math.abs(r[size] - rects[0][size]) <= 4) &&
          rects.sort((a, b) => a[start] - b[start]).every((r, i) => !i || r[start] - rects[i - 1][end] <= 40);
      });
      const focus = document.activeElement;
      const focusedInput = input.kind === 'key' && (focus?.matches('input, select, textarea, [contenteditable="true"]') ||
        ['Enter', 'Space', ' '].includes(input.key));
      const target = locator ?? (focusedInput ? focus : Number.isFinite(input.x) && Number.isFinite(input.y)
        ? document.elementFromPoint(input.x, input.y) : null);
      const action = target?.closest('[data-ga-action], button, [role="button"], input, select, textarea');
      const object = target?.closest(objects);
      const surface = target && surfaces.find((el) => el.contains(target));
      const hit = target?.closest(hud + ',' + panels) && !action?.hasAttribute('aria-keyshortcuts') ? 'panel'
        : object?.matches('[data-ga-card], .ga-card') ? 'object'
        : (wordedMenu && action) || (panelDominated && bankControls.has(action)) ? 'panel'
        : (object && surface) || action?.hasAttribute('aria-keyshortcuts') || (surface && !action) ? 'object'
        : action ? 'panel' : input.kind === 'key' && surfaces.length ? 'world-key' : 'unknown';
      return { hit, layout: { world: boxes(surfaces), hud: boxes(all(hud)),
        panels: boxes(all(panels)), panelDominated, wordedMenu } };
    }, { input, hud: SCENE_HUD, panels: SCENE_PANELS, locator });
  } finally {
    await locator?.dispose();
  }
}

async function openReviewPage(context, url) {
  const page = await context.newPage();
  const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 });
  if (response?.status() !== 200) throw new Error(`Browser could not reach the review entry (HTTP ${response?.status() ?? 0})`);
  await page.locator('body').waitFor({ state: 'attached', timeout: 10000 });
  if (page.url() !== url) throw new Error(`Browser reached a different URL: ${page.url()}`);
  return page;
}

async function preflight(url, receipt, id) {
  if (!url || !receipt || !id) throw new Error('Usage: session-browser.mjs <entry-url> <receipt-path> <session-id>');
  const browser = await openBrowser();
  try {
    const page = await openReviewPage(browser, url);
    await page.screenshot({ timeout: 10000 });
    await writeFile(receipt, JSON.stringify({ id, url, httpStatus: 200 }), { flag: 'wx' });
  } finally {
    await browser.close();
  }
}

async function observation(page) {
  return page.evaluate(() => {
    if (window.__GA__?.version === 1) {
      const game = window.__GA__;
      return { source: 'game', status: game.status() || null, state: game.state() };
    }
    const controls = [...document.querySelectorAll('input, select, textarea, [aria-pressed], [aria-selected]')]
      .filter((element) => element.getClientRects().length)
      .map((element) => [element.value ?? null, element.checked ?? null, element.getAttribute('aria-pressed'), element.getAttribute('aria-selected')]);
    return { source: 'dom', status: null, state: { visible: document.body.innerText, controls } };
  });
}

const coordinates = (x, y, profile) =>
  Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0 && x < profile.width && y < profile.height;

async function gesture(page, input, profile) {
  const target = input.target ? page.locator(input.target) : null;
  const options = { timeout: BROWSER_READY_MS };
  switch (input.kind) {
    case 'tap':
      if (target) return profile.touch ? target.tap(options) : target.click(options);
      if (!coordinates(input.x, input.y, profile)) throw new Error('tap needs in-viewport coordinates or a unique visible locator');
      return profile.touch ? page.touchscreen.tap(input.x, input.y) : page.mouse.click(input.x, input.y);
    case 'key': {
      if (typeof input.key !== 'string' || !input.key.trim()) throw new Error('key needs a key name');
      const delay = input.holdMs ?? 0;
      if (!Number.isSafeInteger(delay) || delay < 0 || delay > BROWSER_READY_MS) throw new Error('key hold needs 0–8000 milliseconds');
      if (target) return target.press(input.key, { ...options, delay });
      return page.keyboard.press(input.key, { delay });
    }
    case 'type':
      if (typeof input.text !== 'string' || !target) throw new Error('type needs visible text entry and a string');
      await (profile.touch ? target.tap(options) : target.click(options));
      return page.keyboard.type(input.text);
    case 'drag':
      if (!coordinates(input.x, input.y, profile) || !coordinates(input.toX, input.toY, profile)) throw new Error('drag needs in-viewport endpoints');
      if (profile.touch) {
        const cdp = await page.context().newCDPSession(page);
        const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
        try {
          await send('touchStart', [{ x: input.x, y: input.y }]);
          for (const t of [0.25, 0.5, 0.75, 1]) {
            await send('touchMove', [{ x: input.x + t * (input.toX - input.x), y: input.y + t * (input.toY - input.y) }]);
          }
          await send('touchEnd', []);
        } finally { await cdp.detach(); }
        return;
      }
      await page.mouse.move(input.x, input.y);
      await page.mouse.down();
      try { await page.mouse.move(input.toX, input.toY, { steps: 4 }); }
      finally { await page.mouse.up(); }
      return;
    case 'scroll':
      if (!Number.isFinite(input.y)) throw new Error('scroll needs a finite y delta');
      if (profile.touch) {
        // A viewport swipe also records a normal touch sequence.
        const x = profile.width / 2;
        const y = input.y > 0 ? profile.height * 0.8 : profile.height * 0.2;
        const toY = Math.max(1, Math.min(profile.height - 1, y - input.y));
        return gesture(page, { kind: 'drag', x, y, toX: x, toY }, profile);
      }
      return page.mouse.wheel(0, input.y);
    default: throw new Error('use tap, key, type, drag, scroll or wait');
  }
}

export async function startExperienceBrowser(ticketFile, { headed = false } = {}) {
  const root = path.dirname(path.resolve(ticketFile));
  const ticket = await packageJSON(root, path.basename(ticketFile));
  // Both the exported game and effective public manifest are pinned in the organizer ticket.
  const frozen = path.join(root, 'frozen');
  const checkFrozen = async () => {
    const manifest = await packageJSON(frozen, 'ga.json');
    if (playableIdentity(frozen, manifest).digest !== ticket.buildDigest || runtimeDigest(manifest) !== ticket.runtimeDigest) {
      throw new Error('the frozen playable build or runtime changed');
    }
    return manifest;
  };
  const manifest = await checkFrozen();
  const { profile } = ticket;
  const settings = browserSettings(profile.touch ? 'chromium' : undefined, { manifest });
  const browser = headed
    ? await (await import('playwright'))[settings.engine].launch({ headless: false, ...(settings.channel && { channel: settings.channel }) })
    : await openBrowser(settings.engine, { manifest, channel: settings.channel });
  let server, timer;
  try {
    server = await serve(frozen, { scope: manifest.entry.split('/')[0], publicFiles: ['ga.json'] });
    const entryURL = gameEntryURL(server.base, manifest.entry, { seed: ticket.seed, lang: profile.locale });
    await mkdir(path.join(root, 'frames'));
    const savePath = path.join(root, 'play-experience.json');
    const data = { version: PLAY_EXPERIENCE_VERSION, sessionId: ticket.sessionId, buildDigest: ticket.buildDigest,
      runtimeDigest: ticket.runtimeDigest, profile, entryURL, routes: {}, samples: [] };
    const pages = {};
    let screenshotNumber = 0;
    let started = performance.now();
    let closed = false;
    let queue = Promise.resolve();
    let diskQueue = Promise.resolve();
    let sampling = false;
    const elapsed = () => Math.round(performance.now() - started);
    const sequential = (task) => {
      const next = queue.then(task);
      queue = next.catch(() => {});
      return next;
    };
    function save() {
      const next = diskQueue.then(async () => {
        const temp = savePath + '.tmp';
        for (const sample of data.samples) {
          sample.inputCount = data.routes.a.inputs.filter(active).filter(({ atMs }) => atMs <= sample.atMs).length;
        }
        await writeFile(temp, JSON.stringify(data, null, 2) + '\n');
        await rename(temp, savePath);
      });
      diskQueue = next.catch(() => {});
      return next;
    }
    async function image(route, options) {
      const atMs = elapsed();
      const file = `frames/${++screenshotNumber}-${route}.png`;
      const bytes = await pages[route].screenshot({ path: path.join(root, file), scale: 'css', timeout: 10000, ...options });
      return { file, sha256: experienceHash(bytes), atMs };
    }
    async function frame(route) {
      const view = await observation(pages[route]);
      return { ...await image(route), view };
    }
    async function openRoute(id) {
      const { width, height, touch, locale, dpr } = profile;
      // A frozen review is reproducible only with the package's owned browser dependencies.
      const opened = await openGame(browser, { manifest }, server.base, {
        entryURL, viewport: { width, height }, browserLocale: locale, deviceScaleFactor: dpr, hasTouch: touch,
        start: false, injectAgent: false, requireGameAPI: false,
        configureContext: (context) => context.route('**/*', (route) => new URL(route.request().url()).origin === server.base
          ? route.continue() : route.abort()),
      });
      const { page } = opened;
      if (opened.readinessError || opened.errors.length || page.url() !== entryURL) {
        throw new Error(opened.readinessError ?? opened.errors[0] ?? 'browser redirected away from the frozen review entry');
      }
      const response = await page.request.get(new URL('/ga.json', entryURL).href, { maxRedirects: 0, timeout: BROWSER_READY_MS });
      if (!response.ok() || runtimeDigest(await response.json()) !== ticket.runtimeDigest) {
        throw new Error(`browser received a different frozen runtime declaration (HTTP ${response.status()})`);
      }
      if (id === 'a') {
        started = performance.now();
        data.startedAt = new Date().toISOString();
      }
      pages[id] = page;
      data.routes[id] = { inputs: [], start: await frame(id) };
    }
    function timing(reading, atMs) {
      const a = data.routes.a;
      if (terminal(reading)) a.firstEndingAtMs ??= atMs;
      for (const targetMs of SAMPLE_TIMES) {
        if (data.samples.some((sample) => sample.targetMs === targetMs) ||
            (targetMs > atMs && a.firstEndingAtMs === undefined)) continue;
        data.samples.push({ targetMs, atMs, ending: a.firstEndingAtMs <= targetMs,
          inputCount: a.inputs.filter(active).filter((event) => event.atMs <= atMs).length,
          state: reading });
      }
    }
    async function input(id, move, retry = false) {
      const page = pages[id];
      const route = data.routes[id];
      if (!page || Boolean(route.end) !== retry || (retry && route.retry)) throw new Error(
        retry ? 'retry needs a captured ending and an unused retry' : 'choose an open route without a captured ending');
      const settleMs = move.settleMs ?? 0;
      if (!Number.isFinite(settleMs) || settleMs < 0 || settleMs > 10000) throw new Error('settleMs needs 0–10000 milliseconds');
      const { kind, target, x, y, toX, toY, key, text, ms, holdMs } = move;
      const event = { kind, target, x, y, toX, toY, key, text, ms, holdMs, settleMs };
      const targetElement = target && page.locator(target);
      if (targetElement && ['tap', 'type'].includes(kind)) {
        await targetElement.scrollIntoViewIfNeeded({ timeout: BROWSER_READY_MS });
      }
      // Alternate replays need the original timing. Only fresh choices
      // can be cited as observations on that route.
      const instrument = !retry && kind !== 'scroll' &&
        (id === 'a' || (route.fork && route.inputs.length >= data.fork.prefix));
      const start = instrument && await sceneLayout(page, event);
      const scene = start && { hit: start.hit, layoutBefore: start.layout, before: await image(id),
        beforeHidden: await image(id, { style: SCENE_STYLE }) };
      const before = await observation(page);
      if (!retry && terminal(before)) throw new Error('capture this ending before sending a retry input');
      const control = event.target
        ? await page.locator(event.target).evaluate((element) => element.closest('[data-ga-ui]')?.getAttribute('data-ga-ui') ?? null,
          undefined, { timeout: BROWSER_READY_MS })
        : ['tap', 'key'].includes(event.kind) && await page.evaluate(({ kind, x, y }) => {
          const element = kind === 'tap' ? document.elementFromPoint(x, y) : document.activeElement;
          return element?.closest('[data-ga-ui]')?.getAttribute('data-ga-ui') ?? null;
        }, event);
      const atMs = elapsed();
      async function waitWhilePlaying(ms) {
        const until = elapsed() + ms;
        while (elapsed() < until) {
          await wait(Math.min(1000, until - elapsed()));
          if (id === 'a') timing(await observation(page), elapsed());
        }
      }
      if (kind === 'wait') {
        if (!Number.isFinite(ms) || ms < 0 || ms > 300_000) throw new Error('wait needs 0–300000 milliseconds');
        await waitWhilePlaying(ms);
      } else await gesture(page, event, profile);
      if (settleMs) await waitWhilePlaying(settleMs);
      const after = await observation(page);
      const completedAtMs = elapsed();
      const row = { input: event, ...(control && { control }), atMs, completedAtMs, before, after,
        delta: experienceDelta(before.state, after.state) };
      if (retry) {
        route.retry = { event: row, frame: await frame(id) };
        return { file: path.join(root, route.retry.frame.file), atMs, completedAtMs };
      }
      let sceneUnavailable;
      if (scene) {
        try {
          scene.after = await image(id);
          scene.layoutAfter = (await sceneLayout(page)).layout;
          scene.afterHidden = await image(id, { style: SCENE_STYLE });
          row.scene = scene;
        } catch (error) {
          sceneUnavailable = error.message;
        }
      }
      route.inputs.push(row);
      if (id === 'a') timing(after, completedAtMs);
      return { atMs, completedAtMs, index: route.inputs.length - 1,
        ...(row.scene && { file: path.join(root, row.scene.after.file) }), ...(sceneUnavailable && { sceneUnavailable }) };
    }
    async function shareFrame(id, label) {
      const shot = await frame(id);
      return { file: path.join(root, shot.file), atMs: shot.atMs, label };
    }
    async function command({ op, route: id = 'a', ...options }) {
      if (closed) throw new Error('this capture is closed');
      let response = {};
      switch (op) {
        case 'look':
          return shareFrame(id, 'look');
        case 'scene': {
          const route = data.routes[id];
          const scene = route?.inputs[options.step]?.scene;
          if (!scene) throw new Error('cite a captured input step and route');
          const frames = Object.fromEntries(
            ['before', 'after', 'beforeHidden', 'afterHidden'].map((key) => [key, path.join(root, scene[key].file)]));
          if (options.step === route.end?.inputs - 1 && route.end.sceneHidden)
            frames.resultHidden = path.join(root, route.end.sceneHidden.file);
          return { step: options.step, route: id, frames };
        }
        case 'opening':
          if (data.opening || data.routes.a.inputs.length) throw new Error('describe the opening before giving an input');
          data.opening = { actionable: options.actionable, intent: options.intent, frame: await frame('a'), atMs: elapsed() };
          break;
        case 'input':
          response = await input(id, options.input);
          break;
        case 'retry':
          response = await input(id, options.input, true);
          break;
        case 'fork':
          if (data.fork || !data.routes.a.inputs.length) throw new Error('record one fork after reaching mid-play');
          data.fork = { prefix: data.routes.a.inputs.length, options: options.options, frame: await frame('a'), atMs: elapsed() };
          response.file = path.join(root, data.fork.frame.file);
          break;
        case 'alternate': {
          if (!data.fork || pages.b) throw new Error('an existing fork can be replayed once');
          const prefix = data.routes.a.inputs.slice(0, data.fork.prefix);
          await openRoute('b');
          const offset = elapsed() - data.routes.a.start.atMs;
          for (const event of prefix) {
            const delay = offset + event.atMs - elapsed();
            if (delay > 0) await wait(delay);
            await input('b', event.input);
          }
          data.routes.b.fork = await frame('b');
          response.file = path.join(root, data.routes.b.fork.file);
          break;
        }
        case 'effect':
        case 'end': {
          const route = data.routes[id];
          if (!route || route[op]) throw new Error('each effect or ending is captured once per route');
          const shot = { ...await frame(id), inputs: route.inputs.length };
          if (op === 'end' && shot.view.status === 'playing') {
            return { file: path.join(root, shot.file), pending: 'the game is still playing' };
          }
          if (op === 'end') shot.sceneHidden = await image(id, { style: SCENE_STYLE });
          route[op] = shot;
          if (id === 'a' && op === 'end') {
            // DOM-only games have a reviewer-identified result. API games must report it themselves.
            if (shot.view.status === null) route.firstEndingAtMs ??= shot.atMs;
            timing(shot.view, shot.atMs);
          }
          response.file = path.join(root, shot.file);
          if (op === 'effect' && data.routes.a.effect && data.routes.b?.effect) {
            response.changedPaths = experienceDelta(data.routes.a.effect.view.state, data.routes.b.effect.view.state)
              .map(({ path: pointer }) => pointer);
          }
          break;
        }
        case 'finish': {
          await checkFrozen();
          data.review = options.review;
          const result = await assessPlayExperience(data, root, ticket);
          data.verdicts = result.details.verdicts;
          data.sceneVerdicts = result.details.sceneVerdicts;
          response = { status: result.status, sceneStatus: result.details.sceneStatus, summary: result.summary };
          closed = true;
          break;
        }
        default: throw new Error('use look, scene, opening, input, fork, alternate, effect, end, retry or finish');
      }
      await save();
      return response;
    }
    await openRoute('a');
    await save();
    timer = setInterval(async () => {
      if (closed || sampling || data.samples.length === SAMPLE_TIMES.length) return;
      sampling = true;
      try {
        // The primary play clock also runs while a long alternate prefix replays.
        const reading = await observation(pages.a);
        if (closed) return;
        const count = data.samples.length;
        timing(reading, elapsed());
        if (count !== data.samples.length) await save();
      } catch { /* A closed or lost browser leaves timing pending in the receipt. */ }
      finally { sampling = false; }
    }, 1000);
    return {
      start: { file: path.join(root, data.routes.a.start.file), entryURL, receipt: savePath },
      run: (message) => sequential(() => command(message)),
      close: async () => {
        closed = true;
        clearInterval(timer);
        await queue;
        await diskQueue;
        await browser.close();
        await server.close();
      },
    };
  } catch (error) {
    clearInterval(timer);
    await browser.close();
    await server?.close();
    throw error;
  }
}

async function main([operation, ...args]) {
  if (operation === '--prepare-experience' || operation === '--import-experience') {
    const { values, positionals: [dir, evidence, extra] } = parseArgs({ args, allowPositionals: true,
      options: { device: { type: 'string' }, locale: { type: 'string' }, seed: { type: 'string' },
        builder: { type: 'string' }, 'evidence-dir': { type: 'string' } },
    });
    if (!dir || !evidence || extra) throw new Error(`Usage: session-browser.mjs ${operation} <game> <review-dir>`);
    const { finishExperienceSession, prepareExperienceSession } = await import('./session.mjs');
    const pkg = loadPackage(dir, { evidenceDir: values['evidence-dir'] });
    if (operation === '--prepare-experience') {
      const ticket = prepareExperienceSession(pkg, fileURLToPath(new URL('../../../', import.meta.url)),
        evidence, { ...values, seed: values.seed === undefined ? undefined : Number(values.seed) });
      console.log(ticket);
    } else {
      const verdict = await finishExperienceSession(pkg, evidence);
      console.log(JSON.stringify(verdict));
      process.exitCode = verdict.status === 'PASS' ? 0 : verdict.status === 'FAIL' ? 1 : 2;
    }
    return;
  }
  if (operation !== '--experience') return preflight(operation, ...args);
  const { values, positionals: [ticket, extra] } = parseArgs({ args, allowPositionals: true,
    options: { headed: { type: 'boolean' } },
  });
  if (!ticket || extra) throw new Error('Usage: session-browser.mjs --experience <experience-ticket.json> [--headed]');
  const capture = await startExperienceBrowser(ticket, values);
  try {
    console.log(JSON.stringify(capture.start));
    for await (const line of createInterface({ input: process.stdin })) {
      try {
        const message = JSON.parse(line);
        console.log(JSON.stringify(await capture.run(message)));
        if (message.op === 'finish') break;
      } catch (error) {
        console.log(JSON.stringify({ error: error.message }));
      }
    }
  } finally {
    await capture.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main(process.argv.slice(2));
}
