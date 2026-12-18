import { createHash } from 'node:crypto';
import { DEFAULTS, openGame } from '../../core/runtime.mjs';
import { gamePlatforms, isCanvasOnly, orient, platformSkipped, tabletViewports, VIEWPORTS } from './presentation.mjs';

// Machado, Oliveira and Fernandes (2009), severity 1.0, linear sRGB.
// https://www.inf.ufrgs.br/~oliveira/pubs_files/CVD_Simulation/CVD_Simulation.html
const visionMatrices = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.011820, 0.042940, 0.968881],
  ],
  tritan: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.303900],
  ],
};
export const VISION_MODES = Object.keys(visionMatrices);
const linearize = (n) => n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
const linearBytes = Array.from({ length: 256 }, (_, n) => linearize(n / 255));
const linearChannel = (n) => linearBytes[n] ?? linearize(n / 255);
const encode = (n) => Math.round(255 * Math.min(1, n < 0.0031308
  ? 12.92 * Math.max(0, n) : 1.055 * n ** (1 / 2.4) - 0.055));

export function simulateRgb([r, g, b], mode) {
  if (mode === 'normal') return [r, g, b];
  const [red, green, blue] = [linearChannel(r), linearChannel(g), linearChannel(b)];
  return visionMatrices[mode].map(([x, y, z]) => encode(x * red + y * green + z * blue));
}

export function contrastRatio(foreground, background) {
  const luminance = (rgb) => [0.2126, 0.7152, 0.0722]
    .reduce((sum, weight, i) => sum + weight * linearize(rgb[i] / 255), 0);
  const [a, b] = [luminance(foreground), luminance(background)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export function contrastByVision(foreground, background) {
  return Object.fromEntries(['normal', ...VISION_MODES].map((mode) => [mode,
    contrastRatio(simulateRgb(foreground, mode), simulateRgb(background, mode))]));
}

// Pixel floors in CSS pixels. 1080p uses the existing readability threshold.
export const A11Y_VIEWPORTS = {
  desktop: VIEWPORTS.desktop,
  fullHD: VIEWPORTS.reference,
  phone: VIEWPORTS.phone,
  landscape: orient(VIEWPORTS.phone, 'landscape'),
};
const A11Y_MIN_TEXT = 16;
const A11Y_TOUCH_TARGET = 44;
const MAX_TAB_STOPS = 48;
const MAX_CHOICES = 12;

function manualReview({ canvasEquivalent, keyboardRoute, resultRetry } = {}) {
  return { status: 'PENDING', checks: [
    { id: 'assistive-technology', instruction: 'Play with actual assistive technology and check names, order, state and announcements.' },
    { id: '200-percent-enlargement', instruction: 'Replay at 200% browser zoom and with enlarged text. Check routes, controls and results.' },
    { id: 'composited-contrast', instruction: 'Measure essential text, controls and focus against their rendered backgrounds, including artwork and effects.' },
    { id: 'captions', instruction: 'Play with sound off and check equivalents for consequential sounds and dialogue.' },
    { id: 'canvas-equivalents', status: canvasEquivalent ? 'PENDING' : 'NOT_APPLICABLE',
      instruction: canvasEquivalent ? 'Check equivalent names, actions, cues and feedback for player-facing Canvas content.' :
        'No Canvas surface was observed in the sampled play.' },
    ...(keyboardRoute ? [{ id: 'keyboard-route', instruction: 'Verify the pending keyboard route by hand using the reported profile and phase.' }] : []),
    ...(resultRetry ? [{ id: 'result-keyboard-retry', instruction: 'Reach the result by keyboard and verify Replay returns useful focus to the next run.' }] : []),
  ].map((check) => ({ status: 'PENDING', ...check })) };
}

export const canvasA11yResult = () => ({
  status: 'NOT_APPLICABLE',
  summary: 'Canvas-only presentation: DOM measurements and the DOM keyboard route do not apply; manual accessibility review is pending',
  details: { rows: [], findings: [], unavailable: [], keyboard: [],
    manual: manualReview({ canvasEquivalent: true, keyboardRoute: true, resultRetry: true }) },
});

const settle = (page) => page.evaluate(async () => {
  await document.fonts.ready;
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
});

// Install before page scripts so a game's own key handlers cannot hide the trusted input.
function installKeyboardProbe() {
  const ids = new WeakMap();
  const styles = new WeakMap();
  let nextId = 1;
  let trustedKey;
  window.addEventListener('keydown', (event) => {
    if (event.isTrusted) trustedKey = event.shiftKey ? `Shift+${event.key}` : event.key;
  }, true);
  const id = (el) => {
    if (!ids.has(el)) ids.set(el, nextId++);
    return ids.get(el);
  };
  const visible = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const available = (el) => visible(el) && !el.matches(':disabled, [aria-disabled="true"]') && !el.closest('[inert]');
  const ui = (el) => el.dataset.gaUi || (['start', 'pause', 'resume', 'reset', 'restart', 'retry'].includes(el.id) ? el.id : null);
  function styleMark(css) {
    const outline = !['none', 'hidden'].includes(css.outlineStyle) && parseFloat(css.outlineWidth) > 0 &&
      !/^(transparent|rgba\([^)]*,\s*0\))$/.test(css.outlineColor) ? css.outline : '';
    return { outline, other: [css.backgroundColor, css.borderColor, css.textDecorationLine, css.boxShadow].join('|') };
  }
  window.__GA_A11Y_READ__ = () => {
    const api = window.__GA__;
    const active = document.activeElement;
    const controls = [...document.querySelectorAll('button, a[href], input, select, textarea, summary, [tabindex], [data-ga-action], [data-ga-ui]')];
    for (const el of controls) {
      if (el !== active && available(el)) styles.set(el, styleMark(getComputedStyle(el)));
    }
    const find = (name) => controls.find((el) => ui(el) === name && available(el));
    const modal = find('resume')?.closest('dialog[open], [role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"]');
    const status = api.status();
    const state = api.state();
    const actions = status === 'playing' ? api.legalActions() : [];
    const legal = new Set(actions.filter((a) => !a.idle).map((a) => a.id));
    const phase = document.documentElement.dataset.gaState ||
      (find('resume') ? 'paused' : find('start') ? 'ready' : status === 'playing' ? 'playing' : 'ended');
    let focus = null;
    if (active && active !== document.body && active !== document.documentElement) {
      const rect = active.getBoundingClientRect();
      const hits = [0.2, 0.5, 0.8].some((fraction) => active.contains(document.elementFromPoint(
        rect.left + rect.width * fraction, rect.top + rect.height * fraction)));
      const { outline, other } = styleMark(getComputedStyle(active));
      const previous = styles.get(active);
      const indicator = (outline && outline !== previous?.outline) || (previous && other !== previous.other);
      focus = { target: id(active), id: active.id || null, action: active.dataset.gaAction || null, ui: ui(active),
        label: (active.getAttribute('aria-label') || active.innerText || active.id || active.tagName).trim().slice(0, 80),
        visible: available(active) && rect.width > 0 && rect.height > 0 && hits &&
          active.matches(':focus-visible') && Boolean(indicator),
        legalChoice: legal.has(active.dataset.gaAction), inPause: Boolean(modal?.contains(active)) };
    }
    const observation = {
      status, phase, state: JSON.stringify(state), focus, trustedKey,
      controls: [...new Set(controls.filter(available).map(ui).filter(Boolean))],
      legalChoices: [...legal],
      forcedAction: actions.length === 1 && actions[0].idle ? actions[0].id : null,
      hasMarkedActions: controls.some((el) => el.hasAttribute('data-ga-action')),
      pauseDialog: Boolean(modal), canvas: [...document.querySelectorAll('canvas')].some(visible),
    };
    trustedKey = undefined;
    return observation;
  };
}

function stateEvidence({ status, phase, state }) {
  return { status, phase, stateHash: createHash('sha256').update(state).digest('hex') };
}

async function keyboardWitness(page, scope) {
  const events = [];
  const steps = {};
  let phase = 'entry';
  await settle(page);
  const read = () => page.evaluate(() => window.__GA_A11Y_READ__());
  let current = await read();
  let canvas = current.canvas;
  const entry = { focus: current.focus, state: stateEvidence(current) };
  const result = (status, summary) => ({ ...scope, seed: 1, fast: false, status, phase, summary,
    entry, events, steps, canvas });
  const require = (condition, reason) => { if (!condition) throw new Error(reason); };
  async function key(keyName) {
    const before = current;
    await page.keyboard.press(keyName);
    await settle(page);
    current = await read();
    canvas ||= current.canvas;
    const observedKey = keyName === 'Space' ? ' ' : keyName;
    events.push({ phase, key: keyName, trusted: current.trustedKey === observedKey,
      from: before.focus, to: current.focus, before: stateEvidence(before), after: stateEvidence(current),
      stateChanged: current.state !== before.state });
    require(current.trustedKey === observedKey, `No trusted ${keyName} event reached the page`);
    if (current.focus) require(current.focus.visible, `Focus on "${current.focus.label}" has no visible keyboard indicator`);
  }

  async function seek(matches, label) {
    const seen = new Set();
    while (!matches(current.focus) && seen.size < MAX_TAB_STOPS) {
      const target = current.focus?.target ?? null;
      if (seen.has(target)) break;
      seen.add(target);
      await key('Tab');
    }
    require(matches(current.focus), `Tab could not reach ${label}`);
    require(current.focus?.visible, `Focus on ${label} has no visible keyboard indicator`);
  }

  async function activate(matches, label, changed) {
    await seek(matches, label);
    const before = current;
    await key('Enter');
    if (!changed(before) && current.focus?.target === before.focus.target) await key('Space');
    require(changed(before), `${label} did not produce the expected change from the keyboard`);
    return before;
  }

  const at = (name) => (focus) => focus?.ui === name;
  const choice = (focus) => focus?.legalChoice;
  const play = () => activate(at('start'), 'Start', () => current.phase === 'playing');
  async function makeChoice(matches = choice, label = 'a legal non-idle game action') {
    await seek(matches, label);
    await settle(page);
    const idle = await read();
    if (idle.state !== current.state) return false;
    current = idle;
    const before = current;
    const target = before.focus.action;
    await key('Enter');
    if (current.state === before.state && current.controls.includes('confirm')) {
      await activate(at('confirm'), 'Confirm', () => current.state !== before.state);
    } else if (current.state === before.state && current.focus?.target === before.focus.target) {
      await key('Space');
    }
    require(current.state !== before.state, `"${target}" did not change game state from the keyboard`);
    require(current.focus?.visible, `"${target}" left the player without visible keyboard focus`);
    return { action: target, before: stateEvidence(before), after: stateEvidence(current) };
  }

  async function pauseAndResume() {
    phase = 'pause';
    const before = await activate(at('pause'), 'Pause', () => current.phase === 'paused');
    require(current.pauseDialog && current.focus?.inPause, 'Pause did not place focus inside its modal');
    const paused = current;
    for (const tab of ['Tab', 'Shift+Tab']) {
      const first = current.focus.target;
      for (let i = 0; i < MAX_TAB_STOPS; i++) {
        await key(tab);
        require(current.focus?.inPause, `${tab} moved focus outside the Pause modal`);
        if (current.focus.target === first) break;
        require(i < MAX_TAB_STOPS - 1, `${tab} did not cycle through the Pause modal`);
      }
    }
    require(current.state === paused.state, 'Game state advanced while the Pause modal was open');
    phase = 'resume';
    await activate(at('resume'), 'Resume', () => current.phase === 'playing' && !current.pauseDialog);
    require(current.focus?.target === before.focus.target, 'Resume did not return focus to the Pause opener');
    steps.pause = { opener: before.focus, modalFocus: paused.focus, returnedTo: current.focus,
      before: stateEvidence(before), paused: stateEvidence(paused), resumed: stateEvidence(current) };
  }

  async function retry(route) {
    phase = 'retry';
    const before = await activate((focus) => route.includes(focus?.ui), 'Retry or Reset',
      (old) => ['ready', 'playing'].includes(current.phase) && current.state !== old.state);
    if (current.phase === 'ready') await play();
    await seek(choice, 'a playable action in the new run');
    steps.retry = { route: before.phase === 'ended' ? 'result' : 'pause-menu',
      control: before.focus, before: stateEvidence(before), after: stateEvidence(current) };
  }

  try {
    if (current.phase === 'ready') {
      phase = 'start';
      const before = await play();
      steps.start = { before: stateEvidence(before), after: stateEvidence(current) };
    }
    phase = 'choice';
    if (!current.hasMarkedActions) return result('PENDING', 'No DOM actions marked for this keyboard route');
    const initialLegal = new Set(current.legalChoices);
    const first = await makeChoice();
    if (!first) return result('PENDING', 'Game state advances without input; the generic DOM route cannot isolate a choice');
    steps.choice = first;
    let choices = 1;
    const isNewChoice = (id) => !initialLegal.has(id);
    if (current.phase === 'playing' && current.legalChoices.some(isNewChoice)) {
      phase = 'follow-up';
      const next = await makeChoice((focus) => focus?.legalChoice && isNewChoice(focus.action), 'a newly available game action');
      if (!next) return result('PENDING', 'Game state advances without input after the first choice');
      steps.followUp = next;
      choices++;
    }
    if (current.phase === 'playing') await pauseAndResume();
    phase = 'result';
    for (let n = choices; n < MAX_CHOICES && current.phase === 'playing'; n++) {
      // After proving a non-idle choice, play through mandatory transitions
      // (such as revealing the next hand) using the same trusted keyboard checks.
      const forced = current.forcedAction;
      const change = forced ? await makeChoice(focus => focus?.action === forced, 'mandatory action ' + forced)
        : await makeChoice();
      if (!change) break;
    }
    if (current.phase === 'ended') {
      await retry(['restart', 'retry', 'reset']);
      if (!steps.pause) await pauseAndResume();
      return result('PASS', 'Trusted keys changed play state, contained Pause focus, resumed and retried from the result');
    }
    phase = 'retry';
    await activate(at('pause'), 'Pause', () => current.phase === 'paused');
    if (!current.controls.includes('reset')) return result('PENDING',
      `No result reached within the ${MAX_CHOICES}-choice probe and Pause has no Reset control`);
    await retry(['reset']);
    return result('PASS', 'Trusted keys changed play state, contained Pause focus, resumed and restarted from Pause; result-screen retry is pending');
  } catch (error) {
    return result('FAIL', error.message.split('\n')[0]);
  }
}

async function inspectScreen(page, {
  minTextPx = A11Y_MIN_TEXT, minContrast = DEFAULTS.thresholds.minContrast, touch = false,
} = {}) {
  const screen = await page.evaluate(() => {
    const visible = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const inViewport = (r) => r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 &&
      r.top < innerHeight && r.left < innerWidth;
    const overlap = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    const styles = new Map();
    const css = (el) => {
      if (!styles.has(el)) styles.set(el, getComputedStyle(el));
      return styles.get(el);
    };
    const parse = (color) => /^rgba?\(([\d.,\s]+)\)$/.exec(color)?.[1].split(',').map(Number);
    const media = [...document.querySelectorAll('canvas, img, video, svg, iframe')]
      .filter(visible).map((el) => el.getBoundingClientRect()).filter(inViewport);
    function solidBackground(el, rects) {
      const overMedia = () => media.some((area) => rects.some((rect) => overlap(area, rect)));
      let solid;
      for (let node = el; node; node = node.parentElement) {
        const style = css(node);
        if (+style.opacity !== 1 || style.filter !== 'none' || style.mixBlendMode !== 'normal' ||
            style.backdropFilter !== 'none') return null;
        if (solid) continue;
        if (style.backgroundImage !== 'none') return null;
        const paint = parse(style.backgroundColor);
        if (!paint || (paint.length === 4 && paint[3] > 0 && paint[3] < 1)) return null;
        if (paint.length === 3 || paint[3] === 1) {
          if ((node === document.body || node === document.documentElement) &&
              overMedia()) return null;
          solid = paint.slice(0, 3);
        }
      }
      return solid ?? (overMedia() ? null : [255, 255, 255]);
    }

    const text = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const label = node.textContent.trim();
      const el = node.parentElement;
      if (!label || el.closest('script, style, noscript, template, [inert]') || !visible(el)) continue;
      range.selectNodeContents(node);
      const rects = [...range.getClientRects()].filter(inViewport);
      if (!rects.length) continue;
      const style = css(el);
      const foreground = parse(style.color);
      text.push({
        label: label.slice(0, 80),
        px: parseFloat(style.fontSize),
        foreground: foreground && (foreground.length === 3 || foreground[3] === 1) ? foreground.slice(0, 3) : null,
        background: solidBackground(el, rects),
      });
    }
    const controls = [...document.querySelectorAll(
      'button, a[href], input:not([type="hidden"]), select, textarea, summary, [role="button"], [data-ga-action]',
    )].filter((el) => !el.matches(':disabled, [aria-disabled="true"]') && !el.closest('[inert]') &&
      visible(el) && inViewport(el.getBoundingClientRect())).map((el) => {
      const { width, height } = el.getBoundingClientRect();
      return { label: (el.getAttribute('aria-label') || el.textContent.trim() || el.id || el.tagName).slice(0, 80), width, height };
    });
    return { text, controls, canvas: [...document.querySelectorAll('canvas')].some(visible) };
  });
  const findings = [];
  const manualContrast = [];
  for (const { label, px, foreground, background } of screen.text) {
    if (px < minTextPx) findings.push({ kind: 'text-size', label, px, minTextPx });
    if (!foreground || !background) {
      manualContrast.push(label);
      continue;
    }
    const ratios = contrastByVision(foreground, background);
    const failing = Object.keys(ratios).filter((mode) => ratios[mode] < minContrast);
    if (failing.length) findings.push({ kind: 'contrast', label, ratios, failing, minContrast });
  }
  if (touch) {
    for (const { label, width, height } of screen.controls) {
      if (Math.min(width, height) < A11Y_TOUCH_TARGET) {
        findings.push({ kind: 'touch-target', label, width, height, minPx: A11Y_TOUCH_TARGET });
      }
    }
  }
  return { findings, manualContrast, textRuns: screen.text.length, controls: screen.controls.length, canvas: screen.canvas };
}

export async function a11ySuite({ browser, pkg, base }) {
  if (isCanvasOnly(pkg.manifest)) return canvasA11yResult();
  const { phone, landscape } = pkg.languages.viewports ?? {};
  const { orientation } = pkg.manifest;
  const platforms = gamePlatforms(pkg.manifest);
  const views = {};
  if (platforms.includes('desktop')) {
    views.desktop = orient(A11Y_VIEWPORTS.desktop, orientation);
    views.fullHD = orient(A11Y_VIEWPORTS.fullHD, orientation);
  }
  if (platforms.includes('phone')) {
    views.phone = orient(phone || A11Y_VIEWPORTS.phone, orientation);
    if (landscape && orientation !== 'portrait') views.landscape = landscape === true ? A11Y_VIEWPORTS.landscape : landscape;
  }
  const locales = pkg.languages.locales.length ? pkg.languages.locales : [undefined];
  const rows = [], unavailable = [], keyboard = [];
  const profiles = Object.entries({ ...views, ...tabletViewports(pkg.manifest) });
  for (const [view, { width, height, dpr = 1 }] of profiles) {
    const touch = view === 'phone' || view === 'landscape' || view.startsWith('tablet');
    const device = { newContext: (options) => browser.newContext({ ...options, isMobile: touch, hasTouch: touch }) };
    const viewport = { width, height, dpr };
    for (const lang of locales) {
      const options = { viewport: { width, height }, deviceScaleFactor: dpr, lang, fast: false, injectAgent: false };
      const game = await openGame(device, pkg, base, options);
      const scope = `${view} ${lang ?? 'default'}`;
      try {
        if (!game.apiReady) {
          unavailable.push(`${scope}: ${game.readinessError || 'Game API unavailable'}`);
          continue;
        }
        const measurement = {
          touch,
          minTextPx: view === 'fullHD' ? pkg.thresholds.minFontPx1080 : A11Y_MIN_TEXT,
          minContrast: pkg.thresholds.minContrast,
        };
        const scan = async (phase) => {
          await settle(game.page);
          const screen = await inspectScreen(game.page, measurement);
          rows.push({ view, lang, phase, viewport, ...screen });
          if (screen.textRuns <= screen.manualContrast.length) {
            unavailable.push(`${scope} ${phase}: no text contrast measured in DOM; review the rendered frame`);
          }
          if (touch && !screen.controls) {
            unavailable.push(`${scope} ${phase}: no DOM touch targets measured; review the rendered controls`);
          }
        };
        await scan('opening');

        // Preserve the separate layout sample after a rules action.
        const acted = await game.page.evaluate(() => {
          const api = window.__GA__;
          const action = api.status() === 'playing' && api.legalActions().find(({ idle }) => !idle);
          if (!action) return false;
          api.step(action);
          return true;
        });
        if (acted) await scan('after-action');
        if (game.errors.length) unavailable.push(`${scope}: ${game.errors[0]}`);
      } finally {
        await game.context.close();
      }
      if (view !== profiles[0][0]) continue;
      const fresh = await openGame(device, pkg, base, { ...options, start: false,
        configureContext: (context) => context.addInitScript(installKeyboardProbe) });
      try {
        if (fresh.apiReady) keyboard.push(await keyboardWitness(fresh.page, { view, lang, viewport }));
        else unavailable.push(`${scope} keyboard entry: ${fresh.readinessError || 'Game API unavailable'}`);
        if (fresh.errors.length) unavailable.push(`${scope} keyboard: ${fresh.errors[0]}`);
      } finally {
        await fresh.context.close();
      }
    }
  }

  const findings = rows.flatMap(({ view, lang, phase, findings }) =>
    findings.map((finding) => ({ view, lang, phase, ...finding })));
  for (const { status, view, lang, phase, summary } of keyboard) {
    if (status === 'FAIL') findings.push({ view, lang, phase, kind: 'keyboard', label: summary });
  }
  const measured = keyboard.filter((record) => record.status === 'PASS').length;
  const pending = keyboard.filter((record) => record.status === 'PENDING').length;
  const manual = manualReview({
    canvasEquivalent: [...rows, ...keyboard].some(({ canvas }) => canvas),
    keyboardRoute: keyboard.length < locales.length || pending > 0,
    resultRetry: keyboard.length < locales.length || keyboard.some((record) => record.steps.retry?.route !== 'result'),
  });
  const status = findings.length ? 'FAIL' : unavailable.length ? 'NOT_RUN' : 'PASS';
  const first = findings[0];
  const summary = first
    ? `${findings.length} accessibility findings · ${first.view} ${first.lang ?? 'default'} ${first.phase}: ${first.kind} on "${first.label}"`
    : unavailable[0] || `text and touch measurements passed on ${rows.length} screens · keyboard ${measured} passed, ${pending} pending · manual review pending`;
  return { status, summary, details: { rows, findings, unavailable, keyboard, manual,
    skipped: ['desktop', 'phone'].filter((platform) => !platforms.includes(platform)).map(platformSkipped) } };
}
