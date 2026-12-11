import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { stripVTControlCharacters } from 'node:util';
import { canonicalLocale, gamePlatforms, platformViewport, tabletViewports } from '../../harness/cli/lib/presentation.mjs';
import { driveWitness, validWitnessCase, witnessMatches, witnessObservation } from '../../harness/cli/lib/live-input.mjs';
import { gameReady } from '../../harness/cli/lib/runtime.mjs';

const TIMEOUT = 10_000;
const phases = ['start', 'finish', 'restart', 'afterRestart', 'restartFirst'];

function viewportMatrix(manifest) {
  return Object.entries({
    ...Object.fromEntries(gamePlatforms(manifest).filter((device) => device !== 'tablet')
      .map((device) => [device, platformViewport(manifest, device)])),
    ...tabletViewports(manifest),
  });
}

export function offlineRoute(route, locale) {
  const selected = { ...route, ...route?.locales?.[locale] };
  const { seed, result, firstState } = selected;
  if (route?.version !== 1 || (seed !== undefined && (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xFFFFFFFF)) ||
      typeof result?.target !== 'string' || !result.target.trim() || typeof result.text !== 'string' || !result.text.trim()) {
    throw new Error(`offline-route.json needs version 1, a visible result target and result text for ${locale}`);
  }
  if (firstState?.source !== 'state' || !validWitnessCase({ id: 'first', events: selected.first, expect: firstState })) {
    throw new Error(`offline-route.json needs first gestures and a firstState witness for ${locale}`);
  }
  for (const phase of phases) {
    if (selected[phase] === undefined && ['start', 'afterRestart', 'restartFirst'].includes(phase)) continue;
    if (selected[phase]?.length === 0 && ['start', 'finish', 'afterRestart'].includes(phase)) continue;
    if (!validWitnessCase({ id: phase, events: selected[phase], expect: { source: 'state', path: ['state'], changes: true } })) {
      throw new Error(`offline-route.json needs valid ${phase} gestures for ${locale}`);
    }
  }
  return selected;
}

async function drive(page, events, touch) {
  if (!touch) return driveWitness(page, events);
  const start = performance.now();
  for (const event of events) {
    const remaining = (event.atMs ?? 0) - (performance.now() - start);
    if (remaining > 0) await delay(remaining);
    // Preserve the shared witness's wait predicates when switching a click to a touch input.
    if (event.kind === 'click') {
      if (event.when) {
        await page.waitForFunction(witnessMatches, { check: event.when }, { timeout: TIMEOUT });
      }
      await page.locator(event.target).first().tap({ timeout: TIMEOUT,
        ...(event.x !== undefined && { position: { x: event.x, y: event.y } }) });
    } else {
      await driveWitness(page, [{ ...event, atMs: 0 }]);
    }
  }
}

async function firstMove(page, plan, touch, events = plan.first) {
  const previous = await page.evaluate(witnessObservation, plan.firstState);
  await drive(page, events, touch);
  await page.waitForFunction(witnessMatches, { check: plan.firstState, previous, requireChange: true },
    { polling: 50, timeout: TIMEOUT });
}

const readState = () => JSON.stringify(window.__GA__.state());
async function stateChanged(page, before) {
  await page.waitForFunction((previous) => {
    const current = JSON.stringify(window.__GA__.state());
    return current !== undefined && current !== previous;
  }, before, { polling: 50, timeout: TIMEOUT });
}

// The opened URL is either the extracted student-facing index or the delivered standalone HTML.
export async function verifyOffline(browser, { artifact, format, extracted, manifest, languages, route, capture }) {
  let root;
  let start;
  let entry;
  if (format === 'zip') {
    execFileSync('unzip', ['-q', artifact, '-d', extracted], { stdio: ['ignore', 'ignore', 'pipe'] });
    root = pathToFileURL(realpathSync(extracted) + path.sep).href;
    start = new URL('index.html', root);
    entry = new URL(manifest.entry.split('/').map(encodeURIComponent).join('/'), root);
  } else {
    start = entry = pathToFileURL(realpathSync(artifact));
  }
  const tested = [];
  const locales = [languages.default, ...languages.locales.filter((locale) => locale !== languages.default)];
  for (const [platform, { width, height, dpr }] of viewportMatrix(manifest)) {
    const touch = platform !== 'desktop';
    for (const locale of locales) {
      const plan = offlineRoute(route, locale);
      const context = await browser.newContext({ offline: true, serviceWorkers: 'block', locale,
        viewport: { width, height }, deviceScaleFactor: dpr, hasTouch: touch, isMobile: touch });
      const issues = [];
      let phase = 'opening';
      const describe = (url) => root ? url.replaceAll(root, 'file://<archive>/')
        : url.replace(new URL('.', entry).href, 'file://<delivery>/');
      try {
        // Chromium is offline and the route also records any attempted external dependency,
        // even when the game catches the ensuing fetch failure.
        await context.route(/^(?:https?|wss?):/i, (request) => {
          issues.push(`needs network: ${request.request().url()}`);
          return request.abort();
        });
        const page = await context.newPage();
        page.on('console', (message) => { if (message.type() === 'error') issues.push(message.text()); });
        page.on('pageerror', (error) => issues.push(error.message));
        page.on('request', (request) => {
          const url = new URL(request.url());
          if (/^(?:https?|wss?):$/.test(url.protocol)) issues.push(`needs network: ${url.href}`);
          if (url.protocol === 'file:' && !(root ? url.href.startsWith(root) : url.pathname === entry.pathname)) {
            issues.push(`unexpected local dependency: ${url.href}`);
          }
        });
        page.on('websocket', (socket) => issues.push(`needs network: ${socket.url()}`));
        page.on('requestfailed', (request) => issues.push(`failed request ${request.url()}`));
        const check = () => { if (issues.length) throw new Error(issues[0]); };
        const capturePhase = (name) => capture && capture(page, `${format}-${width}x${height}-${locale}-${name}`);
        const initial = new URL(start);
        if (locale !== languages.default) initial.searchParams.set('lang', locale);
        if (plan.seed !== undefined) initial.searchParams.set('seed', plan.seed);
        await page.goto(initial.href, { waitUntil: 'load', timeout: TIMEOUT });
        await page.waitForURL((url) => url.protocol === 'file:' && url.pathname === entry.pathname, { timeout: TIMEOUT });
        await page.waitForFunction(gameReady, null, { timeout: TIMEOUT });
        await page.waitForFunction((expected) => document.documentElement.lang.toLowerCase() === expected, canonicalLocale(locale).toLowerCase(),
          { timeout: TIMEOUT });
        check();
        await capturePhase('opening');
        if (plan.start?.length) await drive(page, plan.start, touch);
        const result = page.locator(plan.result.target).first();
        if (await result.isVisible()) throw new Error('the ending was already visible before play');
        phase = 'first input';
        await firstMove(page, plan, touch);
        check();
        await capturePhase('first-move');

        phase = 'ending';
        await drive(page, plan.finish, touch);
        await result.waitFor({ state: 'visible', timeout: TIMEOUT });
        await page.waitForFunction(({ target, text }) => document.querySelector(target)?.textContent.includes(text),
          plan.result, { timeout: TIMEOUT });
        check();
        await capturePhase('result');

        phase = 'restart';
        const ending = await page.evaluate(readState);
        await drive(page, plan.restart, touch);
        await result.waitFor({ state: 'hidden', timeout: TIMEOUT });
        await stateChanged(page, ending);
        await drive(page, plan.afterRestart ?? plan.start ?? [], touch);
        await firstMove(page, plan, touch, plan.restartFirst ?? plan.first);
        await delay(250);
        check();
        const device = `Chromium ${browser.version()} · ${platform}${touch ? ' emulation' : ' (mouse)'} · ${width}×${height}`;
        tested.push({ device, locale });
      } catch (error) {
        const message = issues.find((issue) => /needs network:|unexpected local dependency:/.test(issue)) ||
          issues.find((issue) => /^failed request /.test(issue)) || issues[0] || error.message.split('\n').filter((line) => line.trim() && !line.includes('Call log:')).slice(0, 2).join(' ');
        const failure = new Error(`${locale} ${platform} ${phase}: ${describe(stripVTControlCharacters(message))}`);
        failure.taintedCanvas = [...issues, error.message].some((issue) => /canvas has been tainted by cross-origin data/i.test(issue));
        throw failure;
      } finally {
        await context.close();
      }
    }
  }
  return tested;
}
