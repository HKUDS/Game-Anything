import { inspectActions } from './experience/actions.mjs';
import { installProbe } from './experience/probe.mjs';
import { platformViewport } from './presentation.mjs';
import { existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { checkPlayerText, hasPlayerText, playFailure, playerClick, repeatedChoiceOrder, validCompanions, validStroke } from '../../core/input-failure.mjs';
import { imageStats, BROWSER_READY_MS, gameEntryURL, loadPackage, openBrowser, openGame, serve } from '../../core/runtime.mjs';
import { playableIdentity } from './blind.mjs';
import { runtimeDigest } from './preview-runtime.mjs';
import { driveWitness, validWitnessCase, witnessMatches, witnessObservation } from './live-input.mjs';
import { inspectReuse, shownRecommendations } from './reuse.mjs';
import { componentPath, vendorPath, moduleFiles, regularFile, safeRelative, sha256 } from './reuse-files.mjs';

// Comparison only. Never use this digest to establish report freshness or source identity.
export function comparisonRuntimeDigest({version, ...runtime}) {
  return runtimeDigest(runtime);
}

const REPORT = 'qa/reuse/observation.json';
const json = (value) => JSON.stringify(value, null, 2) + '\n';

function componentProofs(pkg, modules) {
  return modules.map(({ id, revision }) => {
    const prefix = 'game/reuse/' + id + '/';
    const entries = moduleFiles(path.join(pkg.root, prefix));
    if (sha256(JSON.stringify(entries)) !== revision) throw new Error('Component changed during observation: ' + id);
    const files = Object.entries(entries).filter(([file]) => /\.[cm]?js$/i.test(file))
      .map(([file, hash]) => ({ path: prefix + file, sha256: hash,
        bytes: readFileSync(regularFile(pkg.root, prefix + file)).length }));
    return { id, buildDigest: revision, files };
  });
}

// Precise coverage can omit the top-level range after initialization. Apply
// the same script-byte and range checks to both kinds of retained code.
async function measuredModules(coverage, base, pkg, proofs, cdp, sourceCache) {
  return Promise.all(proofs.map(async proof => {
    const { id, revision, loaded, scripts, calls } = await measuredSource(coverage, base, pkg, proof, cdp, sourceCache);
    return { id, revision, loaded, retained: scripts.some(script => script.retained), calls };
  }));
}

function combineCoverage(segments) {
  const scripts = new Map();
  for (const segment of segments) for (const script of segment) {
    let combined = scripts.get(script.scriptId);
    if (!combined) scripts.set(script.scriptId, combined = { ...script, functions: new Map() });
    for (const fn of script.functions) {
      const range = fn.ranges[0];
      if (!range) continue;
      const key = JSON.stringify([fn.functionName, range.startOffset, range.endOffset]);
      const previous = combined.functions.get(key);
      if (previous) previous.ranges[0].count += range.count;
      else combined.functions.set(key, { ...fn, ranges: [{ ...range }] });
    }
  }
  return [...scripts.values()].map((script) => ({ ...script, functions: [...script.functions.values()] }));
}

// Compare the entry and every playable file outside the separately measured component tree.
function starterBodyDigest(entry, fingerprints) {
  return sha256(json([entry, [...fingerprints].filter(([file]) => !componentPath(file))]));
}

// Only the tool's own checkout may supply an offline original. Never resolve
// derivedFrom against the current directory or a path in the submitted game.
export function checkoutStarter(repo, from) {
  if (typeof from?.id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(from.id) ||
      typeof from.version !== 'string' || !from.version || !/^sha256:[a-f0-9]{64}$/.test(from.buildDigest)) return;
  try {
    const file = regularFile(repo, 'games/' + from.id + '/ga.json');
    const manifest = JSON.parse(readFileSync(file, 'utf8'));
    const root = path.dirname(file);
    if (manifest.id === from.id && manifest.version === from.version &&
        playableIdentity(root, manifest).digest === from.buildDigest) return root;
  } catch { /* Missing, unsafe or unreadable sources cannot establish attribution. */ }
}

function originalStarter(pkg, starterSource) {
  if (starterSource === undefined) return null;
  const from = pkg.manifest.derivedFrom;
  if (!from) throw new Error('A starter source needs this game’s derivedFrom identity');
  const source = path.resolve(starterSource);
  const manifest = JSON.parse(readFileSync(regularFile(source, 'ga.json'), 'utf8'));
  const fingerprints = new Map();
  const build = playableIdentity(source, manifest, fingerprints);
  if (manifest.id !== from.id || manifest.version !== from.version || build.digest !== from.buildDigest) {
    throw new Error('Starter source does not match derivedFrom id, version and buildDigest');
  }
  return { version: 1, id: from.id, gameVersion: from.version, buildDigest: build.digest,
    bodyDigest: starterBodyDigest(manifest.entry, fingerprints),
    files: [...fingerprints].filter(([file]) => !componentPath(file) && /\.(?:[cm]?js)$/i.test(file)).map(([file, hash]) => ({
      path: file, sha256: hash, bytes: readFileSync(regularFile(source, file)).length,
    })),
    limitation: 'Only unchanged external JavaScript at the original path is attributed. Components under game/reuse/ are measured separately. Edited files, inline scripts and relocated code remain unverified.' };
}

async function measuredSource(coverage, base, pkg, proof, cdp, sourceCache) {
  if (!proof) return null;
  const calls = [];
  const scripts = [];
  const originals = new Map(proof.files.map((file) => [file.path, file]));
  for (const script of coverage) {
    let file;
    try {
      const url = new URL(script.url);
      if (url.origin !== new URL(base).origin) continue;
      file = decodeURIComponent(url.pathname.slice(1));
    } catch { continue; }
    const original = originals.get(file);
    if (!original) continue;
    let retained = false;
    let scriptSource;
    try {
      const bytes = readFileSync(regularFile(pkg.root, file));
      if (!sourceCache.has(script.scriptId)) sourceCache.set(script.scriptId,
        (await cdp.send('Debugger.getScriptSource', { scriptId: script.scriptId })).scriptSource);
      scriptSource = sourceCache.get(script.scriptId);
      retained = bytes.length === original.bytes && sha256(bytes) === original.sha256 &&
        sha256(Buffer.from(scriptSource, 'utf8')) === original.sha256;
    } catch { /* Missing, edited, transformed or spoofed code gets no source credit. */ }
    scripts.push({ file, retained });
    if (!retained) continue;
    for (const fn of script.functions) {
      const range = fn.ranges[0];
      // Top-level script evaluation is import/initialization, not a retained function call.
      if (!range || range.count <= 0 || range.startOffset === 0 && range.endOffset === scriptSource.length) continue;
      calls.push({ file, sha256: original.sha256, scriptSha256: original.sha256,
        function: fn.functionName || '(anonymous)', start: range.startOffset, end: range.endOffset, count: range.count });
    }
  }
  return { id: proof.id, revision: proof.buildDigest, loaded: scripts.length > 0, scripts, calls };
}

async function driveObservedInput(page, events, take, inputSegments, record) {
  const started = performance.now();
  for (const event of events) {
    if (event.when) await page.waitForFunction(witnessMatches, { check: event.when }, { timeout: BROWSER_READY_MS });
    const remaining = (event.atMs ?? 0) - (performance.now() - started);
    if (remaining > 0) await delay(remaining);
    const inputs = event.kind === 'joint' ? event.inputs : [event];
    const observedAtMs = Math.round(performance.now() - started);
    for (const input of inputs) {
      // Observer state polling, screenshots and event.when checks must not
      // earn source credit for either whole games or components.
      await take();
      await driveWitness(page, [{ ...input, when: undefined, atMs: 0 }]);
      inputSegments.push(await take());
    }
    await record({ ...event, observedAtMs });
  }
}

const nonblank = value => typeof value === 'string' && !!value.trim();

function validStep(step) {
  return nonblank(step?.expect) && (step.key === undefined) !== (step.click === undefined)
    && nonblank(step.key ?? step.click) && validCompanions(step.alsoVisible) && validStroke(step);
}

function validUIRoute(item) {
  return nonblank(item?.id) && Object.keys(item).every(key => ['id', 'steps'].includes(key))
    && Array.isArray(item.steps) && item.steps.length > 0 && item.steps.length <= 32
    && item.steps.every(step => validStep(step) &&
      Object.keys(step).every(key => ['key', 'click', 'expect', 'alsoVisible', 'stroke'].includes(key)));
}

// Replay the manifest's UI route without requiring the optional agent API.
// Only the actual input interval contributes function coverage. Waiting for
// text, including after Retry, cannot add calls.
async function observePlayerRoute(page, route, take, segments, row, captureDetails, touch) {
  const started = performance.now();
  for (const [index, step] of route.steps.entries()) {
    const text = page.getByText(step.expect, { exact: true }).filter({ visible: true }).first();
    if (await hasPlayerText(page, step.expect)) throw new Error('Expected change already visible before input ' + index);
    const observedAtMs = Math.round(performance.now() - started);
    await take();
    let choice;
    if (step.click) choice = await playerClick(page, step.click, { touch, stroke:step.stroke, timeout: BROWSER_READY_MS, observeChoice: true });
    else if (touch) throw new Error("Touch route requires manual keyboard review");
    else await page.keyboard.press(step.key);
    segments.push(await take());
    const dispatchedAtMs = performance.now() - started;
    await text.waitFor({ state: 'visible', timeout: BROWSER_READY_MS });
    await checkPlayerText(page, step, BROWSER_READY_MS);

    row.events.push({ ...step, observedAtMs, ...(row.samples && { dispatchedAtMs, confirmedAtMs: performance.now() - started }), ...(choice && { choice }) });
    if (step.alsoVisible || row.samples) await captureDetails('step-' + index);
  }
  row.after = route.steps.at(-1).expect;
}

/** Run real input witnesses; optional source bytes establish whole-game attribution. */
export async function observeReuse(dir, scenarioFile, { starterSource, evidenceDir, platform, idleMs, automatic } = {}) {
  const pkg = loadPackage(dir, { evidenceDir });
  const sources = inspectReuse(dir);
  if (sources.modules.some((module) => !module.installed)) throw new Error('Restore reviewed component bytes before observing reuse');
  const proofs = componentProofs(pkg, sources.modules);
  const starterProof = originalStarter(pkg, starterSource);
  const scenarioBytes = scenarioFile === '@play' ? Buffer.from(json({ version: 1, route: 'play' })) : readFileSync(scenarioFile);
  const scenario = JSON.parse(scenarioBytes);
  const usePlay = scenario?.version === 1 && scenario.route === 'play' && !Object.hasOwn(scenario, 'cases');
  const uiCases = scenario?.route === 'ui';
  const playerInput = usePlay || uiCases;
  const play = pkg.manifest.play;
  if (usePlay) {
    if (!['finite', 'open'].includes(play?.mode) || !Array.isArray(play.steps) ||
        play.steps.length < (play.mode === 'finite' ? 3 : 2) || play.steps.length > 32 ||
        !play.steps.every(validStep)) {
      throw new Error('Reuse observation needs valid play.steps in ga.json');
    }
  } else if (scenario?.version !== 1 || (!uiCases && scenario.route !== undefined) ||
      !Array.isArray(scenario.cases) || !scenario.cases.length || scenario.cases.length > 20 ||
      !scenario.cases.every(uiCases ? validUIRoute : validWitnessCase) ||
      new Set(scenario.cases.map(row => row.id)).size !== scenario.cases.length) {
    throw new Error(uiCases ? 'UI observation needs version 1 and 1–20 distinct cases with 1–32 UI steps each'
      : 'Reuse observation needs version 1 and 1–20 distinct live input witness cases (events and expect)');
  }
  const touch = platform === 'phone' || platform === 'tablet';
  if (platform && !['desktop','phone','tablet'].includes(platform)) throw new Error('Unsupported platform');
  if (touch && !playerInput) throw new Error('Use a UI route for touch input');
  const files = platform ? new Map() : undefined;
  const before = playableIdentity(pkg.root, pkg.manifest, files);
  const report = { version: 1, kind: 'reuse-observation', game: pkg.manifest.id, buildDigest: before.digest,
    runtimeDigest: runtimeDigest(pkg.manifest), comparisonRuntimeDigest: comparisonRuntimeDigest(pkg.manifest),
    scenarioDigest: sha256(scenarioBytes), scenario,
    ...(usePlay && { play }), ...(files && { fingerprints: Object.fromEntries(files) }),
    observedAt: new Date().toISOString(), browser: null, sources, sourceDigest: sha256(json(sources)),
    starterProof, starterProofDigest: starterProof ? sha256(json(starterProof)) : null, cases: [],
    limitation: 'Measured local input and function execution. This does not prove a useful contribution or independent review.' };
  const { evidenceRoot } = pkg;
  mkdirSync(evidenceRoot, { recursive: true });
  for (const dir of ['qa', 'qa/reuse']) {
    const folder = path.join(evidenceRoot, dir);
    const stat = lstatSync(folder, { throwIfNoEntry: false });
    if (!stat) mkdirSync(folder);
    else if (!stat.isDirectory()) throw new Error('Evidence path must be a real directory: ' + dir);
  }
  function save(relative, data) {
    const file = path.join(evidenceRoot, relative);
    const stat = lstatSync(file, { throwIfNoEntry: false });
    if (stat && (!stat.isFile() || stat.nlink !== 1)) throw new Error('Unsafe evidence file: ' + relative);
    writeFileSync(file, data);
  }
  const server = await serve(pkg.root, { scope: pkg.manifest.entry.split('/')[0] });
  let browser;
  try {
    browser = await openBrowser('chromium', { manifest: pkg.manifest });
    report.browser = browser.version();
    for (const [i, item] of (usePlay ? [{ id: 'play' }] : scenario.cases).entries()) {
      const route = usePlay ? play : item;
      let cdp;
      const inputSegments = [];
      // Imports can finish while waiting for the UI. Retain script identities only,
      // never the calls made during waits, screenshots or observer polling.
      const seenScripts = new Map();
      const sourceCache = new Map();
      const take = async () => {
        const coverage = (await cdp.send('Profiler.takePreciseCoverage')).result;
        if (proofs.length) for (const { scriptId, url } of coverage) {
          seenScripts.set(scriptId, { scriptId, url, functions: [] });
        }
        return coverage;
      };
      const game = await openGame(browser, pkg, server.base, {
        // The basic player gate opens the public entry as-is. A forced seed
        // can change the labels, legal choices and outcome of the same UI route.
        ...(playerInput ? { entryURL: gameEntryURL(server.base, pkg.manifest.entry) } : { seed: item.seed ?? 1 }),
        requireGameAPI: !playerInput, start: false, injectAgent: false, retryTimeout: false, fast: false,
        ...(platform && { viewport: platformViewport(pkg.manifest, platform), hasTouch: touch }),
        ...(automatic && {configureContext:async context=>{
          const origin=new URL(server.base).origin;
          await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
          await context.routeWebSocket('**/*',socket=>socket.close());
        }}),
        configurePage: async (page) => {
          if (platform) {
            await page.addInitScript('window.__gaActions = ('+inspectActions.toString()+');');
            await page.addInitScript(installProbe);
          }
          cdp = await page.context().newCDPSession(page);
          await cdp.send('Debugger.enable');
          await cdp.send('Profiler.enable');
          await cdp.send('Profiler.startPreciseCoverage', { callCount: true, detailed: true });
        } });
      const row = { id: item.id, status: 'FAIL', events: [], errors: game.errors, screenshots: [] };
      if (platform) Object.assign(row, { platform, samples: [], viewport: game.page.viewportSize() });
      let segmentIndex=0;
      const capture = async phase => {
        const name = `qa/reuse/case-${i}-${phase}.png`;
        const bytes = await game.page.screenshot();
        if (platform) row.samples.push({ phase, step: row.events.length - 1,
          ...await game.page.evaluate(() => window.__gaReadExperience?.()).catch(() => null) });
        if (platform && segmentIndex<inputSegments.length) {
          const coverage=combineCoverage(inputSegments.slice(segmentIndex));
          segmentIndex=inputSegments.length;
          const modules=await measuredModules(coverage,server.base,pkg,proofs,cdp,sourceCache);
          const starter=await measuredSource(coverage,server.base,pkg,starterProof,cdp,sourceCache);
          row.samples.at(-1).intervals=[...modules,starter].filter(m=>m?.calls?.length).map(m=>m.id);
        }
        save(name, bytes);
        row.screenshots.push({ path: name, sha256: sha256(bytes) });
      };
      try {
        if (game.readinessError) throw new Error(game.readinessError);
        const initial = await cdp.send('Profiler.takePreciseCoverage');
        row.initialization = await measuredModules(initial.result, server.base, pkg, proofs, cdp, sourceCache);
        row.starterInitialization = await measuredSource(initial.result, server.base, pkg, starterProof, cdp, sourceCache);
        if (!playerInput) row.before = await game.page.evaluate(witnessObservation, item.expect);
        for (const phase of ['before', 'after']) {
          if (phase === 'after' && platform && idleMs !== undefined) {
            if (!Number.isFinite(idleMs) || idleMs < 0) throw new Error('Invalid idle duration');
            row.idle = { durationMs: idleMs };
            await delay(idleMs);
          } else if (phase === 'after' && playerInput) {
            await observePlayerRoute(game.page, route, take, inputSegments, row, capture, touch);
          } else if (phase === 'after') {
            await driveObservedInput(game.page, item.events, take, inputSegments, async event => {
              row.events.push(event);
              if (platform) await capture('step-' + (row.events.length - 1));
            });
            await game.page.waitForFunction(witnessMatches, { check: item.expect, previous: row.before,
              requireChange: item.expect.changes === true }, { timeout: 3000 });
            row.after = await game.page.evaluate(witnessObservation, item.expect);
          }
          if (platform && phase==='after' && row.samples.at(-1)?.state?.busy===true) {
            // Only settle the last input. Never delay a subsequent timed input.
            await game.page.waitForFunction(()=>window.__GA__?.state?.()?.busy===false,
              undefined,{timeout:5000}).catch(()=>{row.settlementUnknown=true;});
          }
          await capture(phase);
        }
        if (game.errors.length) throw new Error(game.errors.join('; '));
        row.status = row.idle ? 'NOT_RUN' : 'PASS';
      } catch (error) {
        if (playerInput && row.screenshots.length && row.events.length < route.steps.length) {
          const i = row.events.length;
          row.failure = `${usePlay ? 'play' : item.id}.steps[${i}] expected exact visible text ${JSON.stringify(route.steps[i].expect).slice(0, 180)}: ${await playFailure(game.page, route.steps[i], error)}`;
        } else row.failure = error.message;
        if (platform) await capture('failure').catch(() => {});
        const name = `qa/reuse/case-${i}-failure.png`;
        const bytes = !platform && await game.page.screenshot().catch(() => null);
        if (bytes) {
          save(name, bytes);
          row.screenshots.push({ path: name, sha256: sha256(bytes) });
        }
      }
      finally {
        if (await take().catch(() => null)) {
          const loaded = await measuredModules([...seenScripts.values()], server.base, pkg, proofs, cdp, sourceCache);
          row.scriptCoverage = loaded.map(({ id, revision, loaded, retained }) => ({ id, revision, loaded, retained }));
        }
        row.inputExecution = await measuredModules(combineCoverage(inputSegments), server.base, pkg, proofs, cdp, sourceCache);
        row.starterInputExecution = await measuredSource(combineCoverage(inputSegments), server.base, pkg, starterProof, cdp, sourceCache);
        await game.context.close();
      }
      // Decode only after closing the game so analysis cannot delay inputs.
      if(platform) for(const shot of row.screenshots) {
        const png=readFileSync(regularFile(evidenceRoot,shot.path));
        const {variance,colors}=await imageStats(browser,png);
        Object.assign(shot,{variance,colors});
      }
      report.cases.push(row);
    }
  } finally { await browser?.close(); await server.close(); }
  const currentManifest = loadPackage(dir).manifest;
  if ((usePlay && json(currentManifest.play) !== json(play)) ||
      playableIdentity(pkg.root, currentManifest).digest !== before.digest || runtimeDigest(currentManifest) !== report.runtimeDigest ||
      sha256(json(inspectReuse(dir))) !== report.sourceDigest) throw new Error('Game or source identity changed while measuring reuse; repeat on one build');
  report.status = report.cases.every((row) => row.status === 'PASS') ? 'PASS' : 'FAIL';
  save(REPORT, json(report));
  return report;
}

// A copyright notice can identify a collective rights holder. It does
// not establish who wrote the module. Never substitute it for the author.
function licenseNotice(root, module) {
  if (!module.installed) return null;
  try {
    const file = regularFile(root, `game/reuse/${module.id}/LICENSE`);
    return readFileSync(file, 'utf8').split(/\r?\n/).find(line => /^Copyright (?:\(c\)|©) .{1,180}$/i.test(line)) ?? null;
  } catch { return null; }
}

// A detached report can outlive a browser session. Recheck its call records
// against the installed module, independently of sibling sources. Discard the
// entire module's attribution on mismatch so a failed route cannot disappear
// while a passing route from that same observation keeps a vote.
function checkedComponentCalls(root, module, cases) {
  const prefix = `game/reuse/${module.id}/`;
  const files = new Map();
  const calls = [];
  try {
    for (const row of cases) {
      const matches = row.inputExecution.filter(item => item?.id === module.id);
      const [sample] = matches;
      if (matches.length !== 1 || sample.revision !== module.revision || !Array.isArray(sample.calls)) return null;
      for (const call of sample.calls) {
        if (sample.loaded !== true || sample.retained === false || !safeRelative(call?.file) ||
            !call.file.startsWith(prefix) || !/\.[cm]?js$/i.test(call.file)) return null;
        if (!files.has(call.file)) {
          const bytes = readFileSync(regularFile(root, call.file));
          files.set(call.file, { hash: sha256(bytes), length: bytes.toString('utf8').length });
        }
        const { hash, length } = files.get(call.file);
        if (call.sha256 !== hash || call.scriptSha256 !== hash ||
            !Number.isSafeInteger(call.count) || call.count <= 0 ||
            !Number.isSafeInteger(call.start) || !Number.isSafeInteger(call.end) ||
            call.start < 0 || call.start >= call.end || call.end > length ||
            (call.start === 0 && call.end === length)) return null;
        calls.push({ ...call, caseId: row.id });
      }
    }
  } catch { return null; }
  return calls;
}

/** Return current local evidence for author feedback, never promote execution to usefulness. */
export function reuseFeedback(dir, { evidenceDir, localRecommendations = false } = {}) {
  const pkg = loadPackage(dir, { evidenceDir });
  const evidenceRoot = pkg.evidenceRoot;
  const sources = inspectReuse(dir);
  let observation;
  let evidenceStatus = 'missing';
  if (existsSync(path.join(evidenceRoot, REPORT))) {
    try {
      observation = JSON.parse(readFileSync(regularFile(evidenceRoot, REPORT), 'utf8'));
      const current = observation.version === 1 && observation.kind === 'reuse-observation' &&
        (observation.scenario?.route !== 'play' || (!!observation.play && json(observation.play) === json(pkg.manifest.play) &&
          // Earlier @play reports copied the manifest without checking companions.
          observation.play.steps.every((step, i) => !step.alsoVisible ||
            (observation.cases[0].status === 'FAIL' && i >= observation.cases[0].events.length) ||
            observation.cases[0].screenshots.some(shot => shot.path === `qa/reuse/case-0-step-${i}.png`)))) &&
        observation.buildDigest === playableIdentity(pkg.root, pkg.manifest).digest &&
        observation.runtimeDigest === runtimeDigest(pkg.manifest) &&
        (!Object.hasOwn(observation,'comparisonRuntimeDigest') ||
          observation.comparisonRuntimeDigest === comparisonRuntimeDigest(pkg.manifest)) &&
        observation.sourceDigest === sha256(json(sources)) &&
        Array.isArray(observation.cases) && observation.cases.length &&
        observation.cases.every((row) => Array.isArray(row.screenshots) && row.screenshots.length &&
          row.screenshots.every((shot) => shot.sha256 === sha256(readFileSync(regularFile(evidenceRoot, shot.path)))));
      evidenceStatus = current ? 'current-local-observation' : 'stale-or-incomplete';
    } catch { evidenceStatus = 'unreadable'; }
  }
  const current = evidenceStatus === 'current-local-observation';
  const proof = current && observation.starterProof;
  let starterCurrent = false;
  try {
    starterCurrent = proof?.version === 1 && proof.id === sources.starter?.id && proof.gameVersion === sources.starter?.version &&
      proof.buildDigest === sources.starter?.buildDigest && sha256(json(proof)) === observation.starterProofDigest &&
      Array.isArray(proof.files) && new Set(proof.files.map((file) => file.path)).size === proof.files.length &&
      proof.files.every((file) => safeRelative(file.path) && /\.(?:[cm]?js)$/i.test(file.path) &&
        /^[a-f0-9]{64}$/.test(file.sha256) && Number.isSafeInteger(file.bytes) && file.bytes >= 0);
  } catch { /* Old observations carry no verified original source bytes. */ }
  const starterCalls = starterCurrent ? observation.cases.flatMap((row) => {
    const execution = row.starterInputExecution;
    if (execution?.id !== proof.id || execution.revision !== proof.buildDigest) return [];
    return (execution.calls ?? []).filter((call) => {
      if (componentPath(call.file)) return false; // Older reports also listed component calls here.
      const file = proof.files.find((item) => item.path === call.file);
      try {
        const bytes = readFileSync(regularFile(pkg.root, call.file));
        return file && call.sha256 === file.sha256 && call.scriptSha256 === file.sha256 && sha256(bytes) === file.sha256 &&
          bytes.length === file.bytes && Number.isSafeInteger(call.count) && call.count > 0 &&
          Number.isSafeInteger(call.start) && Number.isSafeInteger(call.end) && call.start >= 0 &&
          call.end > call.start && call.end <= bytes.toString('utf8').length;
      } catch { return false; }
    }).map(call => ({ ...call, caseId: row.id }));
  }) : [];
  let recommended = [];
  try {
    const record = JSON.parse(readFileSync(regularFile(localRecommendations ? path.resolve(dir) : evidenceRoot, 'qa/reuse/recommendation.json'), 'utf8'));
    recommended = shownRecommendations(record);
  } catch { /* A game can explicitly select a source without a recommendation. */ }
  const execution = new Map(sources.modules.map(module => [module,
    current && module.installed ? checkedComponentCalls(pkg.root, module, observation.cases) : []]));
  const files = new Map();
  const samePlayableFiles = starterCurrent ? playableIdentity(pkg.root, {
    ...pkg.manifest, id: proof.id, version: proof.gameVersion,
  }, files).digest === proof.buildDigest : null;
  const componentOnlyNoInput = starterCurrent && !samePlayableFiles &&
    proof.bodyDigest === starterBodyDigest(pkg.manifest.entry, files) &&
    !sources.modules.some(module => !module.inherited && module.installed && execution.get(module)?.length);
  return { version: 1, game: pkg.manifest.id, title: pkg.manifest.title,
    buildDigest: playableIdentity(pkg.root, pkg.manifest).digest,
    starter: sources.starter ? { ...sources.starter, selected: true, executedDuringInput: starterCalls.length > 0,
      samePlayableFiles, componentOnlyNoInput,
      vendorOnly: starterCalls.length > 0 && starterCalls.every(call => vendorPath(call.file)),
      calls: starterCalls, evidenceStatus: starterCurrent ? evidenceStatus : current && proof ? 'invalid-source-proof' :
        current ? 'source-bytes-unverified' : evidenceStatus, effectiveContribution: 'unverified' } : null, recommended,
    evidenceStatus, observation: current ? { path: REPORT, sha256: sha256(readFileSync(path.join(evidenceRoot, REPORT))),
      route: observation.scenario?.route ?? 'witness',
      result: observation.status, cases: observation.cases.map(({ id, status, failure, events }) => ({
        id, status, failure,
        ...(['play', 'ui'].includes(observation.scenario?.route) && status === 'PASS' &&
          { repeatedChoiceOrder: repeatedChoiceOrder(events) }),
        ...(['play', 'ui'].includes(observation.scenario?.route) && status === 'FAIL' &&
          events?.length !== (observation.play ?? observation.scenario.cases?.find(item => item.id === id))?.steps?.length && { incompletePlayerRoute: true }),
      })) } : null,
    modules: sources.modules.map((module) => ({ id: module.id, revision: module.revision, game: module.game, entry: module.entry,
      author: module.author, license: module.license, licenseNotice: licenseNotice(pkg.root, module), sources: module.sources,
      ...(execution.get(module) === null && { evidenceStatus: 'invalid-component-calls' }),
      idleReason: execution.get(module) === null ? 'unverified'
        : current && module.installed ? idleComponentReason(observation.cases, module) : undefined,
      selected: module.inherited !== true, inherited: module.inherited === true, installed: module.installed,
      executedDuringInput: Boolean(execution.get(module)?.length),
      calls: execution.get(module) ?? [], effectiveContribution: 'unverified' })),
    review: 'Local observations are inspectable evidence, not an independent attestation. Compare the original rules, new decisions, visible consequences and component ablations before crediting useful contribution.' };
}

// A URL alone does not establish that the browser ran the reviewed bytes.
export function idleComponentReason(cases, source) {
  const match = rows => Array.isArray(rows) && rows.find(row => row?.id === source.id && row.revision === source.revision);
  const initial = cases.map(row => match(row.initialization));
  const input = cases.map(row => match(row.inputExecution));
  if (input.some(row => row?.calls?.length)) return;
  if (initial.some(row => row?.calls?.length)) return 'initialization-only';
  const samples = [...initial, ...input, ...cases.map(row => match(row.scriptCoverage))];
  if (samples.some(row => row?.retained === true)) return 'loaded';
  if (cases.length && cases.every(row => row.status === 'PASS') &&
      samples.every(row => row?.loaded === false)) return 'no-script';
  return 'unverified';
}

// Keep this advisory. A route can pass even if a chosen module never runs.
export function reusePlayback(dir,{evidenceDir}={}) {
  const manifest = JSON.parse(readFileSync(regularFile(dir, 'ga.json'), 'utf8'));
  const selected = inspectReuse(dir).modules.filter(row => !row.inherited);
  const damaged = selected.filter(row => !row.installed).map(row => row.id);
  if (damaged.length) return { damaged };
  // A custom observation can exercise choices outside the default play route,
  // including a whole-game adaptation with no separately selected components.
  const feedback = existsSync(path.join(dir, REPORT)) ? reuseFeedback(dir) :
    evidenceDir ? reuseFeedback(dir,{evidenceDir}) : null;
  if (!feedback?.observation && !selected.length) return;
  if (!feedback?.observation && !manifest.play?.steps?.length) {
    const entries = selected.map(({ id, entry }) => {
      if (!safeRelative(entry) || path.posix.dirname(entry) !== 'game/reuse/' + id) {
        throw new Error('Invalid selected component entry for ' + id);
      }
      regularFile(dir, entry);
      return entry;
    });
    return { entries };
  }
  const ids = selected.map(row => row.id);
  if (!feedback?.observation) return { pending: ids };
  const { route, result, cases } = feedback.observation;
  const failures = cases.filter(row => row.status === 'FAIL');
  const called = feedback.modules.filter(row => row.selected && row.executedDuringInput).map(row => row.id);
  const invalid = feedback.modules.filter(row => row.selected && row.evidenceStatus === 'invalid-component-calls').map(row => row.id);
  const idle = feedback.modules.filter(row => row.selected && !row.executedDuringInput && !invalid.includes(row.id)).map(row => {
    const { entry } = selected.find(source => source.id === row.id);
    return { id: row.id, reason: row.idleReason, ...(safeRelative(entry) && path.posix.dirname(entry) === 'game/reuse/' + row.id && { entry }) };
  });
  return { result, ...(route !== 'play' && { route }), ...(failures.length && { failures }),
    called, ...(invalid.length && { invalid }), unobserved: idle.map(row => row.id), idle };
}
