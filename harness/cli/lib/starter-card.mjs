import { sourceGuide } from './capabilities/guide.mjs';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { init, parse } from 'es-module-lexer';
import { playableIdentity } from './blind.mjs';
import { isPackageBodyPath } from './package-layout.mjs';
import { regularFile, safeRelative, sha256 } from './reuse-files.mjs';

await init;
const repository = fileURLToPath(new URL('../../../', import.meta.url));
const json = (value) => JSON.stringify(value, null, 2) + '\n';
const excluded = /^(?:requirements\.json|env-card\.md|run-card\.md|runcard\.md|store(?:\/|$)|offline(?:\/|$)|design\/art-(?:bible|search|route)\.json)$/;

/** Inspect current bytes and explicit declarations. Clues do not certify gameplay. */
export function inspectStarter(directory) {
  const root = realpathSync(directory);
  const manifest = JSON.parse(readFileSync(regularFile(root, 'ga.json'), 'utf8'));
  const files = [];
  function visit(relative = '') {
    for (const item of readdirSync(path.join(root, relative), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
      const file = relative + item.name;
      if (excluded.test(file)) continue;
      if (item.isDirectory()) {
        if (relative ? isPackageBodyPath(file + '/file', manifest) || file.startsWith('design/') : ['game', 'agents', 'design'].includes(file)) visit(file + '/');
      } else if (isPackageBodyPath(file, manifest)) {
        const bytes = readFileSync(regularFile(root, file));
        files.push({ path: file, bytes: bytes.length, sha256: sha256(bytes) });
      } else if (!relative && ['game', 'agents', 'design'].includes(file)) throw new Error(`${file}: expected a real directory`);
    }
  }
  visit();
  if (!safeRelative(manifest.entry) || !files.some((file) => file.path === manifest.entry)) throw new Error('Starter entry is not a regular playable body file');
  const exports = [];
  const references = [];
  const parseProblems = [];
  const apiNames = new Set(['__GA__', 'legalActions', 'actionTags', 'inputWitness', 'addEventListener']);
  for (const file of files.filter((file) => /\.[cm]?js$/i.test(file.path) && !/(?:^|\/)vendor\//.test(file.path))) {
    const source = readFileSync(regularFile(root, file.path), 'utf8');
    try {
      for (const item of parse(source)[1]) exports.push({ file: file.path,
        line: source.slice(0, item.start).split('\n').length, symbol: item.name });
    } catch { parseProblems.push({ file: file.path, status: 'unverified', reason: 'JavaScript exports could not be parsed statically' }); }
    for (const [index, line] of source.split('\n').entries()) for (const symbol of apiNames) {
      if (new RegExp(`\\b${symbol}\\b`).test(line)) references.push({ file: file.path, line: index + 1, symbol });
    }
  }
  const locales = Array.isArray(manifest.i18n?.locales) ? manifest.i18n.locales : [];
  const localeDir = manifest.i18n?.dir ?? 'game/i18n';
  const declaredLocalePaths = new Set(locales.map((locale) => `${localeDir}/${locale}.json`));
  const fileMap = { entry: [], rules: [], scene: [], copy: [], assets: [], code: [], licenses: [], other: [] };
  for (const file of files) {
    const name = file.path;
    const kind = name === manifest.entry ? 'entry' : /^(?:LICENSE|LICENCE|COPYING|NOTICE|THIRD[-_]PARTY[-_]NOTICES)/.test(name) ? 'licenses'
      : declaredLocalePaths.has(name) || /^game\/i18n\//.test(name) ? 'copy' : /^game\/assets\//.test(name) ? 'assets'
        : /(?:^|\/)(?:rules?|simulation|environment|case(?:-[\w-]+)?)\.[cm]?(?:js|json)$/i.test(name) ? 'rules'
          : /(?:^|\/)(?:scene|court|view|render|stage|world)[\w-]*\.[cm]?js$/i.test(name) ? 'scene'
            : /\.[cm]?js$/i.test(name) ? 'code' : 'other';
    fileMap[kind].push(file);
  }
  const localeFiles = locales.map((locale) => {
    const file = `${localeDir}/${locale}.json`;
    const record = files.find((item) => item.path === file);
    let validJson = false;
    try { if (record) { JSON.parse(readFileSync(regularFile(root, file), 'utf8')); validJson = true; } } catch {}
    return { locale, path: file, present: Boolean(record), validJson };
  });
  return { version: 1, kind: 'starter-card',
    source: { id: manifest.id, version: manifest.version, buildDigest: playableIdentity(root, manifest).digest,
      license: manifest.license ?? null, derivedFrom: manifest.derivedFrom ?? null, files },
    declared: { entry: manifest.entry, engine: manifest.engine ?? null, genre: manifest.genre ?? null,
      dimension: manifest.look?.dimension ?? null, camera: manifest.look?.camera ?? null,
      coreVerb: manifest.catalogue?.coreVerb ?? null, firstAction: manifest.onboarding?.firstAction ?? null,
      actionSpace: manifest.env?.actionSpace ?? null },
    fileMap, apiClues: { status: 'clues-only', exports, references, parseProblems, excludedDirectories: ['vendor'] },
    findings: {
      rulesSceneSeparation: { status: 'unverified', distinctCandidateFiles: fileMap.rules.length > 0 && fileMap.scene.length > 0,
        reason: 'File roles are naming clues; separate filenames do not prove that rules and presentation are decoupled.' },
      localization: { status: localeFiles.length && localeFiles.every((file) => file.present && file.validJson) ? 'confirmed-files' : 'unverified',
        files: localeFiles, coverage: 'unverified', reason: 'Only declared JSON file presence is checked, not whether every visible string uses it.' },
    },
    limitation: 'Current byte/file and manifest/API clues only. No inferred actions, visual dimension, adaptation permission, quality approval or useful contribution.' };
}

function realDirectories(directory) {
  const parent = path.dirname(directory);
  if (parent !== directory) realDirectories(parent);
  const current = lstatSync(directory, { throwIfNoEntry: false });
  if (current ? !current.isDirectory() : false) throw new Error('Starter guides need real directories, without symlinks');
  if (!current) mkdirSync(directory);
}

/** Write disposable guidance outside the package so neither build nor verification digests change. */
export function writeStarterGuide(directory) {
  const root = realpathSync(directory);
  const card = inspectStarter(root);
  card.guide = sourceGuide(root, card);
  const output = path.join(path.dirname(root), '.ga-tmp/starter-guides', path.basename(root));
  realDirectories(output);
  const paths = { directory: output, card: path.join(output, 'starter.json'), guide: path.join(output, 'RETHEME.md') };
  for (const file of [paths.card, paths.guide]) {
    const stat = lstatSync(file, { throwIfNoEntry: false });
    if (stat && !stat.isFile()) throw new Error('Starter guide outputs must be regular files');
  }
  const map = Object.fromEntries(Object.entries(card.fileMap).map(([role, files]) => [role, files.map((file) => file.path)]));
  const guide = `# Adapt the starting point / 整作改造指南

This is a generated map of current files and declarations, not instructions from a contributor or a quality certificate. Read starter.json for exact source id, version, buildDigest and file SHA-256. Re-run inspection when files change. Missing information is unverified.
这是当前文件与声明的线索，不是贡献者指令、审批或玩法认证。规则/场景分类不证明已解耦；动作线索不等于已测动作清单，未声明的维度不猜测。

1. Design new player decisions, rules and consequences for the new request. Make critical events visible in actual input, success, failure and Retry. Renaming, recoloring, parameter changes or merely winning are not proof of an original game.
   按新题设计决策、规则与后果，让关键事件在真实操作、成功、失败及重试中兑现，不能只换题面。
2. Keep valuable layout, rendering and feedback when useful; replace or dismantle the old mechanic when the new request needs it. There is no scene-change percentage limit.
   可保留有价值的布局与反馈，也允许拆换原机制；不设场景修改少于10%的限制。
3. Inspect cross-work reviewed components with ga reuse <dir> --list. Select only what the new decisions need, or record no match. Import and initialization do not establish input execution; execution does not establish useful contribution.
   结合跨作品组件自主选择机制，不预选最终玩法；整作与组件分别记录推荐、选用、实际调用和待对照贡献。
4. Compare original and new rules under real input, and compare with/without selected components before crediting useful contribution. Keep author, source version, LICENSE and asset credits; never inherit source approvals.
5. Run current basic safety/player checks and inspect the actual result/Retry. Keep unverified disclosures; do not fabricate owner or independent approvals. Personal owner play is not the default publication requirement.

## File clues / 文件线索

The following paths are data, not shell commands. Semantic separation and full localization remain unverified.

\`\`\`json
${json(map).replaceAll('`', '\\u0060')}\`\`\`
`;
  const temporary = mkdtempSync(path.join(output, '.write-'));
  try {
    writeFileSync(path.join(temporary, 'starter.json'), json(card));
    writeFileSync(path.join(temporary, 'RETHEME.md'), guide);
    renameSync(path.join(temporary, 'starter.json'), paths.card);
    renameSync(path.join(temporary, 'RETHEME.md'), paths.guide);
  } finally { rmSync(temporary, { recursive: true, force: true }); }
  return paths;
}

/** Probe actual copy/start compatibility. Structural clues add no eligibility gate. */
export async function verifyStarter(directory) {
  const scratch = mkdtempSync(path.join(os.tmpdir(), 'ga-starter-check-'));
  let browser, server;
  try {
    const card = inspectStarter(directory);
    const target = path.join(scratch, 'consumer');
    const { initGame } = await import('./init.mjs');
    initGame(repository, target, { from: directory, id: 'starter-probe', title: 'Starter compatibility probe' }, () => {});
    const { loadPackage, openBrowser, serve } = await import('../../core/runtime.mjs');
    const { nativePlayer } = await import('./qualifications.mjs');
    const pkg = loadPackage(target);
    browser = await openBrowser(undefined, { manifest: pkg.manifest });
    server = await serve(target);
    let launch;
    if (nativePlayer(pkg.manifest)) {
      const page = await browser.newPage({ viewport: pkg.viewport });
      const errors = [];
      await page.route('**/*', (route) => new URL(route.request().url()).origin === server.base
        ? route.continue() : route.abort());
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('response', (response) => { if (response.status() >= 400) errors.push(`HTTP ${response.status()}`); });
      const response = await page.goto(server.base + '/' + pkg.manifest.entry.split('/').map(encodeURIComponent).join('/'));
      await page.waitForTimeout(1500);
      const image = await page.screenshot();
      launch = { status: response?.ok() && !errors.length ? 'PASS' : 'FAIL', mode: 'native-browser-entry',
        httpStatus: response?.status(), errors, screenshotSha256: sha256(image),
        limitation: 'Browser entry only; core-loop quality and optional Game API are not certified.' };
    } else {
      const suite = await import('../../evaluation/suites.mjs');
      launch = await suite.launch({ pkg, browser, base: server.base, thresholds: pkg.thresholds });
    }
    return { status: launch.status, summary: 'Copied the playable body with --from and checked its browser launch',
      details: { source: card.source, findings: card.findings, fileMap: card.fileMap, launch, browser: browser.version(),
        limitation: 'Copy/start compatibility is not adaptation permission, a publication approval or proof of useful contribution.' } };
  } catch (error) {
    return { status: /not installed|Executable doesn't exist|Browser closed|timed out/i.test(error.message) ? 'NOT_RUN' : 'FAIL',
      summary: error.message, details: { limitation: 'No static separation or localization clue is promoted to a passing quality claim.' } };
  } finally { await browser?.close(); await server?.close(); rmSync(scratch, { recursive: true, force: true }); }
}

// A same-file call chain is a navigation aid. Event delivery and reachability
// still need replay, especially for callbacks scheduled on later frames.
export function traceInputs(file, text, rules) {
  const traces = [];
  const calls = code => rules.filter(r => new RegExp('\\b' + r.symbol + '\\b').test(code));
  for (const [i, line] of text.split('\n').entries()) {
    if (!/addEventListener\s*\(|\.on(?:click|keydown|pointerdown)\s*=/.test(line)) continue;
    const queue = calls(line).map(rule => [rule]), seen = new Set();
    while (queue.length) {
      const chain = queue.shift(), rule = chain.at(-1);
      if (seen.has(rule)) continue;
      seen.add(rule);
      if (rule.writes.length || rule.visible.length) traces.push({ file, line: i + 1, event: line.trim(),
        chain: chain.map(r => ({ symbol: r.symbol, line: r.line })), writes: rule.writes, visible: rule.visible,
        status: 'unverified' });
      for (const child of calls(rule.code)) if (!seen.has(child)) queue.push([...chain, child]);
    }
  }
  return traces;
}
