// Check material packages through ga init. Use --manifest for a pilot list (template pack per line),
// --pack with --smoke for one CI shard, and --out to retain matched screenshots and a blind board.
import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { discoverTemplates, templateSlug } from '../harness/kits/genre-templates/registry.mjs';
import { AGENT_SCRIPT, loadPackage, openBrowser, openGame, serve } from '../harness/cli/lib/runtime.mjs';
import { templateVerificationRows } from './check-template-verify.mjs';

const ga = fileURLToPath(new URL('../harness/cli/ga.mjs', import.meta.url));
const profiles = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'phone', width: 390, height: 844 },
];
const seed = 1000;
const smokeSuites = ['launch', 'render', 'readability'];
const poses = ['idle', 'work', 'celebrate', 'fail'];
// These are the template's requests, independent of what any individual painter claims to cover.
const sceneRoles = {
  'action-rpg': {
    background: { room: [], ambient: [], vista: [], apron: [], light: [], foreground: [], 'room-light': [] },
    entity: { mechanic: ['playing', 'won', 'lost'], drive: ['open', 'warning', 'impact', 'cleared', 'locked'],
      bench: [], 'room-fixture': [], 'latch-bank': ['active', 'standby', 'warning', 'spent', 'locked'], kit: ['quick', 'long'] },
    tile: { floor: [], 'room-dressing': [] },
    link: { rail: [], 'room-edge': [], 'drive-axis': ['open', 'warning'] },
    surface: { panel: [], plate: [], mast: [] },
    meter: { route: [], latches: ['open', 'warning', 'cleared'], readout: ['normal', 'warning'] },
    hint: { lane: ['contact', 'blocked'], danger: ['warning', 'urgent'], flank: [], footing: [], reach: [],
      control: ['ready', 'primary'], label: ['normal', 'warning'], delta: ['gain', 'cost'] },
    effect: { contact: [], recovery: [], trail: [], presentation: ['released', 'rejected', 'sweep', 'entry', 'won', 'lost'],
      payoff: ['entry', 'exit', 'won', 'lost'] },
  },
  'auto-battler': {
    background: { 'dispatch-hall': [] },
    surface: { 'line-board': [], 'dispatch-ledger': [], mast: [], plate: [], panel: [] },
    tile: { 'station-footing': ['idle', 'active'] },
    link: { conveyor: [] },
    entity: { machine: poses, 'line-worker': poses, dispatcher: [...poses, 'walk', 'react'], shipment: [],
      'handoff-bay': ['clear', 'blocked'], 'dispatch-gate': [], 'worker-portrait': [] },
    meter: { 'heat-seal': ['won', 'lost', 'draw'], readout: ['normal', 'warning'] },
    hint: { 'queue-warning': ['blocked'], label: ['normal'], control: ['ready', 'primary'], delta: ['gain', 'cost'] },
    effect: { 'arrival-light': [], 'dispatch-response': ['animated', 'still'] },
  },
  'city-builder': {
    background: { 'city-terrain': [] },
    link: { 'city-channel': ['bed', 'current'], 'city-road': ['open', 'closed', 'planned'] },
    tile: { 'city-lot': ['active', 'resting'] },
    entity: { 'city-building': ['lit', 'unlit'], 'city-vehicle': ['rolling', 'idle', 'react', 'celebrate', 'fail'],
      'city-worker': ['idle', 'work', 'fail', 'celebrate', 'react'], 'city-crossing': ['clear', 'flooded'] },
    meter: { 'city-households': [], readout: ['normal', 'warning'] },
    surface: { panel: [], plate: [], mast: [] },
    hint: { 'city-active-lot': [], 'city-cutoff': [], control: ['ready', 'primary'], label: ['normal', 'warning'],
      delta: ['gain', 'cost'] },
    effect: { 'city-project-response': ['accepted', 'failed'], 'city-rain': [], 'city-watermark': ['overflow', 'flooded'] },
  },
  'balance-3d': {
    background: { world: [] }, link: { beam: [] }, entity: { cargo: [] },
    hint: { anchor: [] }, surface: { fixture: [] }, effect: { contact: [] },
  },
  'soaring-race': {
    background: { world: [] }, entity: { wing: [] }, tile: { terrain: [] },
    effect: { plume: [] }, hint: { signal: [] },
  },
  'traffic-3d': {
    background: { world: [] }, link: { track: [] }, entity: { vehicle: [], actor: [] },
    hint: { signal: [] }, meter: { dial: [] },
  },
};
const nativeTemplates = new Set(['balance-3d', 'soaring-race', 'traffic-3d']);
const stagedRoles = {
  'branching-story': ['./look-roles.mjs', 'requirements'],
  'courtroom-reaction': [],
  'production-chain': ['./look-roles.mjs', 'requirements'],
  racing: ['./racing-look.mjs', 'canvasRoles'],
  'rts-lite': [],
  'truss-bridge': ['./look-roles.mjs', 'roles'],
};
const roleExports = {
  'conveyor-action': 'requiredRoles',
  'grid-tactics': 'painterStates',
  'policy-turns': 'lookRoles',
  'room-management': 'roomLookRequirements',
  sports: 'sportsLookRoles',
};
const roleFiles = {
  fishing: ['look.mjs', 'roles'],
  'survival-crafting': ['look.mjs', 'requirements'],
};

export function packMaterialRows(registry) {
  return registry.flatMap(({ id, looks = [] }) => {
    if (!Array.isArray(looks) || looks.some((pack) => typeof pack !== 'string' || !templateSlug.test(pack)) ||
      new Set(looks).size !== looks.length) {
      throw new Error(`${id}: looks must be unique pack IDs`);
    }
    return looks.map((pack) => ({ template: id, pack }));
  });
}

export async function requestedRoles(template) {
  if (Object.hasOwn(stagedRoles, template)) return null;
  if (!templateSlug.test(template)) throw new Error('Invalid template ID for material roles');
  const [file, field] = roleFiles[template] ?? ['game/look-roles.mjs', roleExports[template] ?? 'requirements'];
  const declared = sceneRoles[template] ??
    (await import(`../harness/kits/genre-templates/${template}/${file}`))[field];
  if (!declared || !Object.keys(declared).length) throw new Error(`${template}: declare the required material roles and states`);
  if (Array.isArray(declared)) return declared;
  return Object.entries(declared).flatMap(([method, roles]) =>
    Object.entries(roles).map(([role, states]) => ({ method, role, states })));
}

function readRows(file, declared) {
  const available = new Map(declared.map((row) => [`${row.template} ${row.pack}`, row]));
  const keys = file ? readFileSync(file, 'utf8').split(/\r?\n/u).map((row) => row.trim().replace(/\s+/gu, ' '))
    .filter((row) => row && !row.startsWith('#')) : [...available.keys()];
  if (!keys.length || new Set(keys).size !== keys.length || keys.some((key) => !available.has(key))) {
    throw new Error('Manifest must list unique, registered template and pack pairs');
  }
  return keys.map((key) => available.get(key));
}

export function titleProblems(manifest, copy) {
  const slots = [['ga.json:title', manifest.title]];
  if (Object.hasOwn(manifest, 'subtitle')) slots.push(['ga.json:subtitle', manifest.subtitle]);
  for (const [locale, { title, subtitle }] of Object.entries(copy)) {
    slots.push([`game/i18n/${locale}.json:title`, title], [`game/i18n/${locale}.json:subtitle`, subtitle]);
  }
  return slots.filter(([, value]) => value !== 'XXX').map(([field]) => `${field} must be XXX`);
}

function runGa(args, quiet = false) {
  const result = spawnSync(process.execPath, [ga, ...args], { encoding: 'utf8' });
  if (result.error) throw result.error;
  if (!quiet || result.status !== 0) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.status !== 0) throw new Error(`ga ${args[0]} exited ${result.status ?? result.signal}`);
}

async function withinGame(browser, pkg, base, profile, lang, action) {
  const game = await openGame({
    newContext: (options) => browser.newContext({ ...options, reducedMotion: 'reduce' }),
  }, pkg, base, {
    seed, lang, fast: false, start: false, injectAgent: false,
    viewport: { width: profile.width, height: profile.height }, hasTouch: profile.name === 'phone',
  });
  try {
    if (!game.apiReady || game.readinessError) throw new Error(game.readinessError ?? 'Game API unavailable');
    const result = await action(game.page);
    if (game.errors.length) throw new Error(game.errors.join('; '));
    return result;
  } finally { await game.context.close(); }
}

// Runs inside the package page so it inspects the assembled adapter and its copied contract.
export async function lookCoverage(requested) {
  const { roles, entry = './art-look.js', roleFile, field } = Array.isArray(requested) ? { roles: requested } : requested;
  const { methods, packForLook, coverage } = await import('./look-packs/_shared/look/index.mjs');
  const art = await import(entry);
  const pack = packForLook(art.look ?? art.newLook());
  if (!pack) throw new Error('No registered look dispatch for the generated scene');
  const declared = roles ?? (roleFile ? (await import(roleFile))[field] : art.requirements ?? art.roles);
  if (!declared || !Object.keys(declared).length) throw new Error('No material roles declared by the template');
  const required = Array.isArray(declared) ? declared :
    Object.entries(declared).flatMap(([method, entries]) =>
      Object.entries(entries).map(([role, states]) => ({ method, role, states })));
  const issues = methods.filter((method) => typeof pack[method]?.fallback !== 'function')
    .map((method) => `missing method ${method}`);
  const { covered, missing } = coverage(pack, required);
  return { covered, issues: issues.concat(missing.map(({ method, role, states = [] }) =>
    `missing ${method}.${role}${states.length ? ' states ' + states.join(', ') : ''}`)) };
}

function snapshot() {
  const api = window.__GA__;
  const legal = api.legalActions();
  const targets = [...document.querySelectorAll('[data-ga-action]')].flatMap((element) => {
    const box = element.getBoundingClientRect();
    if (!box.width || !box.height || element.matches(':disabled') || element.closest('[inert]') ||
      getComputedStyle(element).visibility !== 'visible') return [];
    const id = element.getAttribute('data-ga-action');
    return [{ id, center: [box.x + box.width / 2, box.y + box.height / 2],
      bounds: [box.left, box.top, box.right, box.bottom] }];
  }).sort((a, b) => a.id.localeCompare(b.id));
  return { legal, state: api.state(), status: api.status(), targets, viewport: [innerWidth, innerHeight] };
}

// A look may resize a control, but the same actions must exist and each reference centre
// must still land on the same action, so one tap does the same thing in every pack.
function sharedTargets(reference, candidate) {
  return reference.length === candidate.length && reference.every(({ id, center: [x, y] }, index) => {
    const { id: peer, bounds: [left, top, right, bottom] } = candidate[index];
    return peer === id && x >= left && x <= right && y >= top && y <= bottom;
  });
}

// Templates with a shipped style record the pack under style; the rest under templateStyle.
export function selectedPack(manifest) {
  return manifest.style?.pack ?? manifest.templateStyle?.pack;
}

// Name what moved, so a failure says whether an action vanished or shifted and by how much.
export function targetShift(first, second) {
  const ids = (list) => list.map(({ id }) => id).join(',');
  if (ids(first) !== ids(second)) return `actions ${ids(first)} vs ${ids(second)}`;
  let worst = { id: '', px: 0 };
  first.forEach(({ id, bounds }, index) => {
    const px = Math.max(...bounds.map((value, edge) => Math.abs(value - second[index].bounds[edge])));
    if (px > worst.px) worst = { id, px };
  });
  return `${worst.id} moved up to ${Math.round(worst.px * 10) / 10}px`;
}

export function compositionProblems(reference, candidate) {
  return ['before', 'after'].flatMap((phase) => {
    const a = reference[phase], b = candidate[phase];
    const differences = ['state', 'status', 'legal', 'viewport']
      .filter((field) => !isDeepStrictEqual(a[field], b[field]))
      .map((field) => `${phase} ${field} differs`);
    if (!sharedTargets(a.targets, b.targets)) differences.push(`${phase} targets differ (${targetShift(a.targets, b.targets)})`);
    return differences;
  }).concat(reference.action === candidate.action ? [] : ['different action']);
}

// Entrances and feedback animate controls for about a second. Compare resting layouts:
// take the snapshot once two reads 150 ms apart agree, and give up after 5 s.
export async function settledSnapshot(page, { interval = 150, limit = 5000 } = {}) {
  let previous = await page.evaluate(snapshot);
  for (let waited = 0; waited < limit; waited += interval) {
    await page.waitForTimeout(interval);
    const current = await page.evaluate(snapshot);
    if (isDeepStrictEqual(current, previous)) return current;
    previous = current;
  }
  throw new Error('Controls did not come to rest within 5 s');
}

async function captureComposition(page, { name, width, height }, lang, capture, reference) {
  await page.evaluate(() => document.fonts.ready);
  const titles = await page.locator('h1, [data-ga-copy="title"], [data-ga-copy="subtitle"], .subtitle')
    .evaluateAll((slots) => [document.title, ...slots.map((slot) => slot.textContent.trim())]);
  if (titles.length < 3 || titles.some((title) => title !== 'XXX')) {
    throw new Error(`${lang}: displayed title and subtitle slots must be XXX`);
  }
  await capture('ready');
  const start = page.locator('[data-ga-ui="start"]').filter({ visible: true });
  await start[name === 'phone' ? 'tap' : 'click']();
  const before = await settledSnapshot(page);
  if (!isDeepStrictEqual(before.viewport, [width, height])) throw new Error('Capture did not use the requested viewport');
  const action = reference?.action ??
    before.legal.find(({ id, idle }) => !idle && before.targets.some((target) => target.id === id))?.id;
  const point = (reference?.before ?? before).targets.find(({ id }) => id === action);
  if (!point || !before.legal.some(({ id }) => id === action)) throw new Error('No matching legal action after Start');
  const hit = await page.evaluate(({ center: [x, y] }) =>
    document.elementFromPoint(x, y)?.closest('[data-ga-action]')?.getAttribute('data-ga-action'), point);
  if (hit !== action) throw new Error(`Shared input point did not hit ${action} (hit ${hit ?? 'nothing'})`);
  if (name === 'phone') await page.touchscreen.tap(...point.center);
  else await page.mouse.click(...point.center);
  await page.waitForFunction((previous) => JSON.stringify(window.__GA__.state()) !== previous, JSON.stringify(before.state));
  const after = await settledSnapshot(page);
  await capture('action');
  return { before, action, after };
}

// Eight fixed descriptors. Record Canvas paths and geometry while painting the actual sample.
// Fill/stroke colors and gradients are deliberately absent from the command trace.
async function drawSwatch({ pack, recolor }) {
  const { pack: renderer } = await import(`./look-packs/${pack}/look.mjs`);
  const { createLook } = await import('./look-packs/_shared/look/index.mjs');
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 432;
  document.body.replaceChildren(canvas);
  document.body.style.cssText = 'margin: 0; display: block; background: white';
  canvas.style.cssText = 'display: block; width: 768px; height: 432px';
  if (recolor) canvas.style.filter = 'hue-rotate(120deg) saturate(1.4)';
  const look = createLook(renderer);
  const proto = CanvasRenderingContext2D.prototype;
  const calls = ['setTransform', 'transform', 'translate', 'scale', 'rotate', 'moveTo', 'lineTo', 'quadraticCurveTo',
    'bezierCurveTo', 'arc', 'arcTo', 'ellipse', 'rect', 'roundRect', 'fillRect', 'strokeRect', 'setLineDash',
    'fill', 'stroke', 'clip', 'drawImage', 'createLinearGradient', 'createRadialGradient', 'createConicGradient'];
  const attributes = ['lineWidth', 'lineJoin', 'lineCap', 'globalAlpha', 'globalCompositeOperation',
    'shadowBlur', 'shadowOffsetX', 'shadowOffsetY'];
  const descriptors = new Map();
  const originals = new Map();
  const commands = [];
  for (const method of calls) {
    originals.set(method, proto[method]);
    proto[method] = function (...args) {
      commands.push([method, ...args.map((arg) => typeof arg === 'object' && !Array.isArray(arg)
        ? [arg.width, arg.height] : arg)]);
      return originals.get(method).apply(this, args);
    };
  }
  for (const name of attributes) {
    const descriptor = Object.getOwnPropertyDescriptor(proto, name);
    descriptors.set(name, descriptor);
    Object.defineProperty(proto, name, { ...descriptor, set(value) {
      commands.push([name, value]);
      descriptor.set.call(this, value);
    } });
  }
  const box = (x, y, width, height) => ({ x, y, width, height });
  try {
    look.frame(canvas.getContext('2d'), { viewport: { w: 768, h: 432 }, time: 0, reducedMotion: true, locale: 'en' },
      'samples', () => {
        look.background({ role: 'room', bounds: box(0, 0, 768, 432), seed: 7 });
        look.tile({ role: 'floor', footprint: box(75, 248, 510, 113), seed: 3 });
        look.link({ role: 'rail', points: [[110, 322], [315, 290], [540, 319]], width: 12 });
      }, () => {
        look.entity({ role: 'mechanic', at: { x: 305, y: 285 }, pose: 'work', state: 'playing', size: 1.25 });
        look.surface({ role: 'panel', box: box(488, 120, 200, 73) });
        look.meter({ role: 'readout', box: box(505, 143, 166, 24), value: 3, range: [0, 5], state: 'warning' });
        look.hint({ role: 'reach', at: { x: 430, y: 298 }, box: box(396, 279, 68, 38) });
        look.effect({ role: 'contact', at: { x: 428, y: 265 }, strength: .8, age: 80, seed: 8 });
      });
  } finally {
    for (const [method, original] of originals) proto[method] = original;
    for (const [name, descriptor] of descriptors) Object.defineProperty(proto, name, descriptor);
  }
  return JSON.stringify(commands);
}

export function recolorProblems(samples) {
  const seen = new Map();
  const issues = [];
  for (const { pack, geometry } of samples) {
    if (!geometry) issues.push(`${pack}: empty geometry trace`);
    else if (seen.has(geometry)) issues.push(`${pack}: same drawing commands as ${seen.get(geometry)} (recolor only)`);
    else seen.set(geometry, pack);
  }
  return issues;
}

const sha = (data) => createHash('sha256').update(data).digest('hex');
const escape = (text) => text.replace(/[&<>"']/gu, (char) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

function writeBoards(out, trials) {
  const ownerGroups = new Map();
  for (const trial of trials) {
    const key = `${trial.template} / ${trial.profile} / ${trial.lang}`;
    if (!ownerGroups.has(key)) ownerGroups.set(key, []);
    ownerGroups.get(key).push(trial);
  }
  const board = (title, body) => `<!doctype html><html lang="en"><meta charset="utf-8"><title>${title}</title>
<style>body{font:1rem system-ui;margin:1rem}.row{display:flex;flex-wrap:wrap;gap:1rem}
figure{margin:0}img{width:min(390px,95vw);height:auto}</style><h1>${title}</h1>${body}</html>`;
  const figure = ({ file }, label, dir = '') => `<figure><a href="${dir}${file}"><img src="${dir}${file}" alt=""></a><figcaption>${escape(label)}</figcaption></figure>`;
  const choices = [...new Set(trials.map(({ pack }) => pack))].sort().join(', ');
  const blind = `<p>Classify each screenshot by drawing treatment. Choices are ${escape(choices)} and indistinguishable.</p><div class="row">` +
    [...trials].sort((a, b) => a.file.localeCompare(b.file)).map((trial) => figure(trial, trial.file.slice(0, -4))).join('') + '</div>';
  const owner = [...ownerGroups].map(([group, rows]) => `<section><h2>${escape(group)}</h2><div class="row">` +
    rows.map((trial) => figure(trial, `${trial.pack} · ${trial.phase}`, 'blind/')).join('') + '</div></section>').join('');
  writeFileSync(path.join(out, 'blind/index.html'), board('Blind material review', blind));
  writeFileSync(path.join(out, 'comparison.html'), board('Matched material comparison', owner));
}

export async function captureSwatch(browser, base, pack, { file, recolor = false } = {}) {
  const page = await browser.newPage({ viewport: { width: 768, height: 432 } });
  try {
    const url = `${base}/game/pack-swatch.html`;
    await page.route(url, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Material swatch</title>' }));
    await page.goto(url);
    const commands = JSON.parse(await page.evaluate(drawSwatch, { pack, recolor }));
    if (!commands.some(([method]) => method === 'fill' || method === 'fillRect')) {
      throw new Error(`${pack}: sample sheet has no filled drawing`);
    }
    const image = await page.locator('canvas').screenshot({ path: file });
    return { pack, geometry: sha(JSON.stringify(commands)), image: sha(image) };
  } finally { await page.close(); }
}

async function nativeSceneTreatment() {
  const { sceneForLook } = await import('./look-packs/_shared/look/three/index.mjs');
  const scene = sceneForLook(window.__GA_LOOK__);
  if (!scene) throw new Error('The loaded game did not bind a rendered Three scene');
  function attributeSignature(attribute) {
    if (!attribute) return null;
    const data = attribute.array ?? attribute.data.array;
    const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    let checksum = 2166136261;
    for (const byte of bytes) checksum = Math.imul(checksum ^ byte, 16777619);
    return [attribute.itemSize, attribute.count, checksum >>> 0];
  }
  const geometries = new Map();
  const assembly = [], lights = [];
  scene.traverseVisible((object) => {
    if (object.isLight) {
      lights.push(JSON.stringify([object.type, object.intensity, object.castShadow, object.position.toArray()]));
    }
    if (!object.isMesh || !object.geometry || (object.isInstancedMesh && !object.count)) return;
    const geometry = object.geometry;
    if (!geometries.has(geometry)) {
      geometries.set(geometry, [attributeSignature(geometry.getAttribute('position')),
        attributeSignature(geometry.index), attributeSignature(geometry.getAttribute('normal'))]);
    }
    const materials = [object.material].flat().map((material) => [
      material.type, material.flatShading, material.wireframe, material.side, material.opacity,
      material.roughness, material.metalness, material.transparent, material.gradientMap?.image?.width,
    ]);
    assembly.push(JSON.stringify([geometries.get(geometry), object.isInstancedMesh, materials]));
  });
  if (!assembly.length) throw new Error('The loaded scene has no visible mesh treatment');
  return { meshes: [...new Set(assembly)].sort(), lights: lights.sort() };
}

export async function captureNativeSwatch(page, pack, { file, recolor = false } = {}) {
  const canvas = page.locator('canvas:visible').first();
  const filter = recolor && await page.addStyleTag({ content: 'canvas { filter: hue-rotate(120deg) saturate(1.4); }' });
  try {
    const treatment = await page.evaluate(nativeSceneTreatment);
    const image = await canvas.screenshot({ path: file });
    return { pack, geometry: sha(JSON.stringify(treatment)), image: sha(image), treatment };
  } finally {
    if (filter) await filter.evaluate((style) => style.remove());
  }
}

export function scorePackBallot(trials, responses) {
  const names = [...new Set(trials.map(({ pack }) => pack))];
  const choices = [...names, 'indistinguishable'];
  const confusion = Object.fromEntries(names.map((name) =>
    [name, Object.fromEntries(choices.map((choice) => [choice, 0]))]));
  let correct = 0, ambiguous = 0, total = 0;
  const controls = [];
  for (const { file, pack, control } of trials) {
    const id = file.slice(0, -4);
    const answer = responses[id];
    if (!choices.includes(answer)) throw new Error(`Missing or unknown blind response for ${id}`);
    if (control) controls.push({ id, answer, caught: answer === pack || answer === 'indistinguishable' });
    else {
      confusion[pack][answer]++;
      correct += Number(answer === pack);
      ambiguous += Number(answer === 'indistinguishable');
      total++;
    }
  }
  return { correct, total, ambiguous, confusion, controls,
    pass: names.length >= 3 && total > 0 && correct * 10 >= total * 9 &&
      names.every((name) => Object.values(confusion[name]).reduce((sum, count) => sum + count, 0) * names.length === total) &&
      controls.length > 0 && controls.every(({ caught }) => caught) };
}

async function captureResult(page, playtest, capture) {
  await page.addScriptTag({ content: AGENT_SCRIPT });
  const outcome = await page.evaluate(({ seed, playtest }) =>
    window.__GA_AGENTS__.episode('idle', seed, playtest), { seed, playtest });
  if (outcome.error || !['won', 'lost', 'draw'].includes(outcome.status)) {
    throw new Error(outcome.error ?? 'The idle policy did not reach a terminal result');
  }
  await page.locator('#end :is([data-ga-ui="restart"], [data-ga-ui="reset"])')
    .filter({ visible: true }).first().waitFor({ timeout: 8000 });
  await capture('result');
  return page.evaluate(snapshot);
}

async function checkMaterials(rows, { out, smoke = false }) {
  mkdirSync(path.join(out, 'blind'), { recursive: true });
  const scratch = mkdtempSync(path.join(tmpdir(), 'ga-pack-materials-'));
  const browser = await openBrowser().catch((error) => {
    rmSync(scratch, { recursive: true, force: true });
    throw error;
  });
  const samples = new Map(), nativeSamples = new Map(), states = new Map(), trials = [];
  const failures = [];
  try {
    for (const { template, pack } of rows) {
      const label = `${template}/${pack}`;
      const dir = path.join(scratch, `${template}--${pack}`);
      try {
        runGa(['init', dir, '--template', template, '--pack', pack], true);
        const pkg = loadPackage(dir);
        const { locales } = pkg.languages;
        const primaryLocale = locales.includes('en') ? 'en' : pkg.languages.default;
        if (!locales.length) throw new Error('The material has no declared locales');
        const copy = Object.fromEntries(locales.map((locale) =>
          [locale, JSON.parse(readFileSync(pkg.path(pkg.languages.dir ?? 'game/i18n', `${locale}.json`), 'utf8'))]));
        const titles = titleProblems(pkg.manifest, copy);
        if (titles.length) throw new Error(titles.join('; '));
        if (selectedPack(pkg.manifest) !== pack) throw new Error('ga init did not select the requested pack');
        if (smoke) {
          try { runGa(['verify', dir, '--only', smokeSuites.join(',')]); }
          catch (error) { failures.push(`${label}: ${error.message}`); }
        }
        const server = await serve(dir);
        try {
          await withinGame(browser, pkg, server.base, profiles[0], primaryLocale, async (page) => {
            const roles = await requestedRoles(template);
            const entry = template === 'racing' ? './art-look.mjs' : './art-look.js';
            const [roleFile, field] = stagedRoles[template] ?? [];
            const { covered, issues } = await page.evaluate(lookCoverage, { roles, entry, roleFile, field });
            if (issues.length) failures.push(`${label}: ${issues.join('; ')}`);
            console.log(`${label}: XXX and ${covered} roles covered`);
            if (nativeTemplates.has(template)) {
              const sample = await captureNativeSwatch(page, pack, { file: path.join(out, `swatch-${template}-${pack}.png`) });
              if (!nativeSamples.has(template)) {
                const control = await captureNativeSwatch(page, 'recolor control', { recolor: true });
                if (control.image === sample.image || recolorProblems([sample, control]).length !== 1) {
                  failures.push(`${label}: the 3D recolor control did not change only the palette`);
                }
                nativeSamples.set(template, []);
              }
              nativeSamples.get(template).push(sample);
            }
          });
          if (!nativeTemplates.has(template) && !samples.has(pack)) samples.set(pack, await captureSwatch(browser, server.base, pack,
            { file: path.join(out, `swatch-${pack}.png`) }));
          if (smoke) continue;
          for (const profile of profiles) {
            for (const lang of locales) {
              await withinGame(browser, pkg, server.base, profile, lang, async (page) => {
                const capture = async (phase, control) => {
                  const file = `${randomUUID()}.png`;
                  await page.screenshot({ path: path.join(out, 'blind', file) });
                  trials.push({ template, pack, profile: profile.name, lang, phase, file, control });
                };
                const key = [template, profile.name, lang].join('/');
                const reference = states.get(key);
                const state = await captureComposition(page, profile, lang, capture, reference);
                if (profile.name === 'desktop' && lang === primaryLocale) {
                  if (!states.has(key)) {
                    const css = await page.addStyleTag({ content: 'html { filter: hue-rotate(120deg) saturate(1.4); }' });
                    await capture('recolor control', 'recolor');
                    await css.evaluate((element) => element.remove());
                  }
                  state.result = await captureResult(page, pkg.playtest, capture);
                }
                if (reference) {
                  for (const issue of compositionProblems(reference, state)) failures.push(`${label}: ${key} ${issue}`);
                  if (!isDeepStrictEqual(reference.result, state.result)) failures.push(`${label}: ${key} result differs`);
                } else states.set(key, state);
              });
            }
          }
        } finally { await server.close(); }
      } catch (error) { failures.push(`${label}: ${error.message.split('\n')[0]}`); }
    }
  } finally {
    await browser.close();
    rmSync(scratch, { recursive: true, force: true });
  }
  failures.push(...recolorProblems(samples.values()));
  for (const [template, group] of nativeSamples) {
    failures.push(...recolorProblems(group).map((issue) => `${template}: ${issue}`));
  }
  if (!smoke) writeBoards(out, trials);
  const receipt = { rows, trials, samples: [...samples.values()], nativeSamples: Object.fromEntries(nativeSamples), failures };
  writeFileSync(path.join(out, 'receipt.json'), JSON.stringify(receipt, null, 2));
  console.log(`${rows.length} compositions, ${samples.size} swatches, ${trials.length} frames. Evidence at ${out}`);
  for (const issue of failures) console.error(issue);
  return failures.length === 0;
}

async function main() {
  const { values } = parseArgs({ options: {
    matrix: { type: 'boolean' }, pack: { type: 'string' }, manifest: { type: 'string' },
    smoke: { type: 'boolean' }, out: { type: 'string' }, receipt: { type: 'string' }, ballot: { type: 'string' },
  } });
  if (values.ballot || values.receipt) {
    if (!values.ballot || !values.receipt) throw new Error('Use --receipt and --ballot together');
    const receipt = JSON.parse(readFileSync(values.receipt, 'utf8'));
    const ballot = JSON.parse(readFileSync(values.ballot, 'utf8'));
    if (receipt.failures.length || !ballot.reviewer?.trim()) throw new Error('Review requires a healthy capture and a named reviewer');
    const result = scorePackBallot(receipt.trials, ballot.responses ?? {});
    console.log(JSON.stringify(result, null, 2));
    if (!result.pass) process.exitCode = 1;
    return;
  }
  const registry = discoverTemplates();
  const declared = packMaterialRows(registry);
  if (values.matrix) {
    console.log(JSON.stringify({
      checks: templateVerificationRows(registry), packs: [...new Set(declared.map(({ pack }) => pack))].sort(),
    }));
    return;
  }
  const rows = readRows(values.manifest, declared).filter(({ pack }) => !values.pack || pack === values.pack);
  if (!rows.length) throw new Error('No declared look compositions selected');
  if (!await checkMaterials(rows, { smoke: values.smoke, out: values.out ?? mkdtempSync(path.join(tmpdir(), 'ga-pack-evidence-')) })) {
    process.exitCode = 1;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
