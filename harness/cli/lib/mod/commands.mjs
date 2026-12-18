import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { cpSync, existsSync, linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { UsageError } from '../../../core/runtime.mjs';
import { buildCatalog, loadTemplate, readHosts, releaseIndex, releaseDirectory, REPO } from './catalog.mjs';
import { compatibility, compatibilityMessage, match, requestProblems } from './match.mjs';
import { HOST_SPEC_FILE, HOST_STEPS, hostCheckStatus, hostCheckTemplate } from './verify.mjs';
import { ADAPTERS } from './adapters/index.mjs';
import { installGuide } from './install.mjs';
import { baseTargetProblem, detect, openBase, readTree, treeDigest } from './remix.mjs';

const FIXED_TIME = new Date('2026-01-01T00:00:00Z');
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const writeJson = (file, value) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, JSON.stringify(value, null, 2) + '\n'); };

const hashPattern = /^[a-f0-9]{64}$/;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function replaceJson(file, value) {
  const temp = `${file}.${randomUUID()}.tmp`;
  try {
    writeJson(temp, value);
    renameSync(temp, file);
  } finally {
    rmSync(temp, { force: true });
  }
}

function readJson(file, label = path.basename(file)) {
  if (!existsSync(file)) throw new UsageError(`${label} not found at ${file}`);
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch (error) { throw new UsageError(`${label} is not valid JSON: ${error.message}`); }
}

/** Checks a value against a template parameter spec. */
export function paramProblems(spec, value, where = 'parameters') {
  const problems = [];
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return [`${where} must be an object`];
  for (const key of Object.keys(value)) if (!Object.hasOwn(spec, key)) problems.push(`${where}.${key} is not a template parameter`);
  for (const [key, rule] of Object.entries(spec)) {
    const at = `${where}.${key}`;
    const v = value[key];
    if (v === undefined) { problems.push(`${at} is required`); continue; }
    if (rule.type === 'integer' && !(Number.isInteger(v) && v >= rule.min && v <= rule.max)) problems.push(`${at} must be an integer from ${rule.min} to ${rule.max}`);
    if (rule.type === 'enum' && !rule.values.includes(v)) problems.push(`${at} must be one of ${rule.values.join(', ')}`);
    if (rule.type === 'string' && !(typeof v === 'string' && new RegExp(rule.pattern).test(v))) problems.push(`${at} must match ${rule.pattern}`);
    if (rule.type === 'array') {
      if (!Array.isArray(v) || v.length < rule.minItems || v.length > rule.maxItems) problems.push(`${at} must list ${rule.minItems} to ${rule.maxItems} items`);
      else v.forEach((item, i) => problems.push(...paramProblems(rule.items, item, `${at}[${i}]`)));
    }
  }
  return problems;
}

function templateParamProblems(loaded, params) {
  const problems = paramProblems(loaded.template.parameters, params);
  return problems.length ? problems : loaded.module.checkParams?.(params) ?? [];
}

function knowledgeProblems(knowledge) {
  const problems = [];
  if (knowledge?.version !== 1) problems.push('design/knowledge.json version must be 1');
  if (!String(knowledge?.goal ?? '').trim()) problems.push('design/knowledge.json needs a goal');
  if (!Array.isArray(knowledge?.rules) || !knowledge.rules.length) return [...problems, 'design/knowledge.json needs rules'];
  for (const rule of knowledge.rules) {
    for (const key of ['id', 'statement', 'kind', 'boundary', 'misconception']) if (!String(rule[key] ?? '').trim()) problems.push(`rule ${rule.id ?? '?'} needs ${key}`);
    if (!rule.source && !(rule.sourceId && rule.section)) problems.push(`rule ${rule.id} needs a source`);
  }
  return problems;
}

const PLAN_KEYS = ['schemaVersion', 'id', 'gameId', 'edition', 'templateId', 'locale', 'title', 'objective', 'firstAction', 'success', 'replay', 'bindings', 'target'];

/** Reads and checks a workspace. Throws UsageError for a missing workspace. */
export async function readWorkspace(dir) {
  const root = path.resolve(dir);
  const request = readJson(path.join(root, 'request.json'));
  const plan = readJson(path.join(root, 'plan.json'));
  const params = readJson(path.join(root, 'parameters.json'));
  const knowledge = readJson(path.join(root, 'design', 'knowledge.json'), 'design/knowledge.json');
  const hosts = readHosts();
  const requestIssues = requestProblems(request, { hosts });
  const problems = requestIssues.map((p) => `request.json: ${p}`);
  for (const key of PLAN_KEYS) if (plan[key] === undefined || plan[key] === '') problems.push(`plan.json: ${key} is required`);
  if (plan.id && !slugPattern.test(plan.id)) problems.push('plan.json: id must be a slug');
  if (plan.workspaceId !== undefined && typeof plan.workspaceId !== 'string') problems.push('plan.json: workspaceId must be a string');
  const host = hosts.find((row) => row.gameId === plan.gameId && row.edition === plan.edition);
  if (!host) problems.push(`plan.json: no host ${plan.gameId}/${plan.edition}`);
  else if (!ADAPTERS[host.adapter]) problems.push(`plan.json: ${plan.gameId}/${plan.edition} has no adapter yet`);
  const loaded = plan.templateId && /^[a-z0-9-]+$/.test(plan.templateId) ? await loadTemplate(plan.templateId) : null;
  if (!loaded) problems.push(`plan.json: unknown template "${plan.templateId}"`);
  else {
    if (loaded.template.gameId !== plan.gameId || loaded.template.edition !== plan.edition) problems.push('plan.json: template does not belong to this host');
    for (const step of HOST_STEPS) {
      const expected = loaded.template.hostCheck?.[plan.locale]?.[step];
      if (typeof expected !== 'string' || !expected.trim()) problems.push(`template ${plan.templateId}: missing hostCheck.${plan.locale}.${step}`);
    }
    problems.push(...templateParamProblems(loaded, params).map((p) => `parameters.json: ${p}`));
  }
  if (host?.target && !isDeepStrictEqual(plan.target, host.target)) problems.push(`plan.json: target must match the supported combination ${JSON.stringify(host.target)}`);
  problems.push(...knowledgeProblems(knowledge));
  const ruleIds = new Set((Array.isArray(knowledge?.rules) ? knowledge.rules : []).map((rule) => rule.id));
  if (!Array.isArray(plan.bindings) || !plan.bindings.length) problems.push('plan.json: bindings must not be empty');
  for (const [i, binding] of (Array.isArray(plan.bindings) ? plan.bindings : []).entries()) {
    for (const key of ['ruleId', 'action', 'stateChange', 'feedback', 'counterexample']) if (!String(binding[key] ?? '').trim()) problems.push(`plan.json: bindings[${i}].${key} is required`);
    if (binding.ruleId && !ruleIds.has(binding.ruleId)) problems.push(`plan.json: bindings[${i}] cites unknown rule ${binding.ruleId}`);
  }
  if (request?.locale && plan.locale && request.locale !== plan.locale) problems.push('plan.json: locale differs from request.json');
  let base = null;
  let baseOptions = {};
  if (plan.remix !== undefined) {
    const baseDir = path.join(root, 'base');
    if (!existsSync(baseDir)) problems.push('plan.json: remix needs the base mod in base/');
    else {
      base = readTree(baseDir);
      const found = detect(base, plan.remix?.baseName ?? '');
      if (!found) problems.push('base/: could not identify the host');
      else baseOptions = { baseHost: hosts.find((row) => row.adapter === found.adapter),
        baseProblem: host && baseTargetProblem({ ...found, files: base }, host) };
      if (!plan.remix?.baseName || plan.remix.baseName !== found?.baseName) problems.push('plan.json: remix.baseName does not match base/');
      if (plan.remix?.sha256 !== treeDigest(base)) problems.push('base/ changed since ga mod remix; run it again');
    }
  }
  const fit = host && !requestIssues.length ? compatibility(request, host, { template: loaded?.template, ...baseOptions }) : null;
  if (fit && !fit.compatible) problems.push(compatibilityMessage(fit));
  return { root, request, plan, params, knowledge, host, loaded, base, preflight: fit?.preflight, problems };
}

export async function modInit(requestFile, dir, args, base = null) {
  const request = readJson(path.resolve(requestFile), 'request');
  const hosts = readHosts();
  const problems = requestProblems(request, { hosts });
  if (problems.length) throw new UsageError(`request: ${problems.join('; ')}`);
  const { catalog } = buildCatalog();
  const baseHost = base && hosts.find((row) => row.adapter === base.adapter);
  if (base && !baseHost) throw new UsageError('there is no supported target for the base mod');
  const selected = args.template ?? request.templateId;
  const result = match({ ...request, ...(selected && { templateId: selected }) }, catalog, { baseHost });
  if (result.incompatibility) throw new UsageError(compatibilityMessage(result.incompatibility));
  const templateId = result.candidates.find((row) => row.canGenerate)?.templateId;
  if (!templateId) {
    const optIn = result.optInTemplate ? ` To try the nearest kit, pass --template ${result.optInTemplate}.` : '';
    throw new UsageError(selected ? `No generator for template "${selected}".` : `Design the requested topic first.${optIn}`);
  }
  const loaded = await loadTemplate(templateId);
  if (!loaded) throw new UsageError(`unknown template "${templateId}"`);
  const root = path.resolve(dir);
  const host = hosts.find((row) => row.gameId === loaded.template.gameId && row.edition === loaded.template.edition);
  const fit = compatibility(request, host, { template: loaded.template, baseHost,
    baseProblem: base && baseTargetProblem(base, host) });
  if (!fit.compatible) throw new UsageError(compatibilityMessage(fit));
  if (existsSync(root) && readdirSync(root).length) throw new UsageError(`${root} is not empty`);
  const id = args.id ?? (path.basename(root).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || templateId);
  if (!slugPattern.test(id)) throw new UsageError('mod id must be a slug');
  const card = loaded.template.card[request.locale];
  writeJson(path.join(root, 'request.json'), request);
  writeJson(path.join(root, 'design', 'knowledge.json'), loaded.knowledge);
  writeJson(path.join(root, 'parameters.json'), loaded.template.defaults);
  writeJson(path.join(root, 'plan.json'), {
    schemaVersion: 1, id, workspaceId: randomUUID(),
    gameId: host.gameId, edition: host.edition, templateId, locale: request.locale,
    title: card.title, objective: card.objective, firstAction: card.firstAction, success: card.success, replay: card.replay,
    bindings: loaded.template.bindings, target: host.target,
    ...(base ? { remix: { baseName: base.baseName, sha256: treeDigest(base.files) } } : {}),
  });
  if (base) {
    for (const [name, body] of base.files) {
      mkdirSync(path.dirname(path.join(root, 'base', name)), { recursive: true });
      writeFileSync(path.join(root, 'base', name), body);
    }
  }
  return { root, templateId, preflight: fit.preflight, ...(base ? { base: { game: `${host.gameId}/${host.edition}`, name: base.baseName, files: base.files.size } } : {}) };
}

/** Files the remix copied from the player's mod unchanged: carried over, not judged by our linters. */
function carriedOver(files, base) {
  const same = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
  return new Set([...files.keys()].filter((name) => [...base].some(([rel, body]) => name.endsWith(`/${rel}`) && same(body, files.get(name)))));
}

function zipDeterministic(stage, files, archive) {
  for (const file of files) utimesSync(path.join(stage, file), FIXED_TIME, FIXED_TIME);
  execFileSync('zip', ['-X', '-D', '-9', '-q', archive, ...files], { cwd: stage });
}

const adapterHelpers = {
  'cities-skylines-i': ['csharp', 'minecraft-java'],
  'civilization-vi': ['lua', 'minecraft-java'],
  fivem: ['lua'],
  'stardew-smapi': ['csharp', 'stardew-content-patcher', 'minecraft-java'],
  tmodloader: ['csharp'],
};

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
}

function buildInputs(ws) {
  const adapter = ws.host.adapter;
  const deps = ['adapters/index.mjs', 'catalog.mjs', 'commands.mjs', 'install.mjs', 'remix.mjs', 'verify.mjs',
    ...[adapter, ...(adapterHelpers[adapter] ?? [])].map((name) => `adapters/${name}.mjs`)];
  const hashes = Object.fromEntries(deps.map((name) => [name, sha(readFileSync(new URL(name, import.meta.url)))]));
  const { request, plan, params, knowledge, host, loaded, base } = ws;
  if ([adapter, ...(adapterHelpers[adapter] ?? [])].includes('minecraft-java')) {
    hashes['ore generator'] = sha(readFileSync(new URL('../../../tools/mods/templates/minecraft/java/real-ore-deposits/content.mjs', import.meta.url)));
  }
  return sha(JSON.stringify(canonical({ request, plan, params, knowledge, host,
    base: base && treeDigest(base), generator: treeDigest(readTree(loaded.dir)), deps: hashes })));
}

function checkPackage(ws, files, root, ignore) {
  return [...ADAPTERS[ws.host.adapter].check(files, ws.plan, root, { ignore }),
    ...(ws.loaded.module.checkPackage?.(files, root, { ignore }) ?? [])];
}

const workspaceIdentity = (ws) => sha(String(ws.plan.workspaceId ?? realpathSync(ws.root)));
const declaredSpec = ({ loaded, params, plan }) => loaded.module.hostCheckSpec?.(params, plan.locale)
  ?? { steps: loaded.template.hostCheck[plan.locale] };
const recordTarget = ({ gameId, edition, target }) => ({ gameId, edition, ...target });
const testerReceipt = 'tester-source.json';

function readSourceHandoff(root, compiledPath, inputSha256) {
  const expected = readJson(path.join(root, 'builds', testerReceipt));
  const returned = readJson(`${compiledPath}.source.json`, 'returned tester source receipt');
  if (!isDeepStrictEqual(expected, returned) || expected.inputSha256 !== inputSha256 || !hashPattern.test(expected.sha256)) {
    throw new Error('tester receipt does not match the current source build; rebuild the source and request a new DLL');
  }
  const source = path.join(root, 'builds', expected.sha256, 'player.zip');
  if (sha(readFileSync(source)) !== expected.sha256) throw new Error('tester source ZIP differs from its receipt');
  return expected;
}

export async function modBuild(dir, compiledPath) {
  const ws = await readWorkspace(dir);
  if (ws.problems.length) return { status: 'fail', problems: ws.problems };
  const { plan, params, loaded, host } = ws;
  const adapter = ADAPTERS[host.adapter];
  const inputSha256 = buildInputs(ws);
  const spec = declaredSpec(ws);
  if (compiledPath && !adapter.addCompiledDll) return { status: 'fail', problems: ['this adapter does not accept --compiled-dll'] };
  const content = loaded.module.content(params, plan.locale, ws.base ? { baseName: plan.remix.baseName } : {});
  let { files, root: folder } = adapter.files({ plan, params, content, title: plan.title });
  let ignore = new Set();
  let checkRoot = folder;
  if (ws.base) {
    let merged;
    try { merged = adapter.merge({ base: ws.base, ours: { files, root: folder }, plan, baseName: plan.remix.baseName }); } catch (error) { return { status: 'fail', problems: [`remix: ${error.message}`] }; }
    ({ files, root: folder } = merged);
    checkRoot = merged.checkRoot ?? folder;
    ignore = carriedOver(files, ws.base);
  }
  let compiledDll;
  if (compiledPath) {
    let bytes;
    try { bytes = readFileSync(compiledPath); } catch (error) { return { status: 'fail', problems: [`could not read --compiled-dll: ${error.message}`] }; }
    adapter.addCompiledDll(files, checkRoot, bytes);
    compiledDll = { path: adapter.compiledDllPath(checkRoot), sha256: sha(bytes) };
  }
  const testerSource = Boolean(adapter.compiledDllPath && !compiledDll);
  const lint = checkPackage(ws, files, checkRoot, ignore);
  if (lint.length) return { status: 'fail', problems: lint };
  let sourceBuild;
  if (compiledDll) {
    try { sourceBuild = readSourceHandoff(ws.root, compiledPath, inputSha256); }
    catch (error) { return { status: 'fail', problems: [`compiled DLL handoff: ${error.message}`] }; }
    files.set(testerReceipt, JSON.stringify(sourceBuild, null, 2) + '\n');
  }
  files.set(HOST_SPEC_FILE, JSON.stringify(spec, null, 2) + '\n');
  const steps = adapter.installSteps(plan, folder, { compiled: Boolean(compiledDll) });
  files.set('INSTALL.md', installGuide({ plan, host, card: loaded.template.card[plan.locale], steps, base: plan.remix?.baseName,
    testerSource, newTerrain: loaded.template.newTerrain, testerNote: spec.testerNote }));
  const stage = mkdtempSync(path.join(tmpdir(), 'ga-mod-'));
  try {
    const payload = path.join(stage, 'files');
    const names = [...files.keys()].sort();
    for (const name of names) {
      mkdirSync(path.dirname(path.join(payload, name)), { recursive: true });
      writeFileSync(path.join(payload, name), files.get(name));
    }
    const archive = path.join(stage, 'player.zip');
    zipDeterministic(payload, names, archive);
    const bytes = readFileSync(archive);
    const digest = sha(bytes);
    const out = path.join(ws.root, 'builds', digest);
    mkdirSync(path.dirname(out), { recursive: true });
    if (!existsSync(path.join(out, 'player.zip'))) {
      const temp = mkdtempSync(path.join(path.dirname(out), '.build-'));
      try {
        cpSync(archive, path.join(temp, 'player.zip'));
        writeJson(path.join(temp, 'files.json'), names.map((name) => ({ path: name, bytes: Buffer.byteLength(files.get(name)), sha256: sha(Buffer.from(files.get(name))) })));
        const workspaceId = workspaceIdentity(ws);
        writeJson(path.join(temp, 'release.json'), {
          id: `${plan.id}-${workspaceId.slice(0, 16)}-${digest.slice(0, 16)}`, workspaceId,
          templateId: plan.templateId, gameId: plan.gameId, edition: plan.edition, target: plan.target,
          locales: [plan.locale], title: plan.title, firstAction: plan.firstAction, installRole: plan.target.installRole,
          root: folder, checkRoot, ...(plan.remix && { remixOf: plan.remix }), bytes: bytes.length, sha256: digest,
          ...(compiledDll && { compiledDll, sourceBuild }),
        });
        try { renameSync(temp, out); }
        catch (error) { if (!['EEXIST', 'ENOTEMPTY'].includes(error.code) || !existsSync(path.join(out, 'player.zip'))) throw error; }
      } finally {
        rmSync(temp, { recursive: true, force: true });
      }
    }
    const check = path.join(ws.root, 'qa', digest, 'host-check.json');
    if (!existsSync(check)) {
      const pending = `${check}.${randomUUID()}.tmp`;
      try {
        writeJson(pending, hostCheckTemplate(digest, recordTarget(host), spec, { compiledDll, sourceBuild }));
        linkSync(pending, check);
      } catch (error) {
        if (error.code !== 'EEXIST') throw error;
      } finally {
        rmSync(pending, { force: true });
      }
    }
    const sourceReceipt = path.join(ws.root, 'builds', testerReceipt);
    if (testerSource) replaceJson(sourceReceipt, { sha256: digest, inputSha256 });
    replaceJson(path.join(ws.root, 'builds', 'latest.json'), { sha256: digest, inputSha256 });
    return { status: 'pass', problems: [], zip: path.join(out, 'player.zip'), sha256: digest, inputSha256, bytes: bytes.length,
      hostCheck: check, ...(testerSource && { testerSource, sourceReceipt }) };
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

/** Content checks on the built ZIP, then the in-game record for those exact bytes. */
async function inspectBuild(dir) {
  const ws = await readWorkspace(dir);
  const checks = [];
  const add = (id, problems, extra = {}) => checks.push({ id, status: problems.length ? 'fail' : 'pass', problems, ...extra });
  add('workspace', ws.problems);
  const latest = path.join(ws.root, 'builds', 'latest.json');
  if (!existsSync(latest)) {
    add('package', ['no build yet: run ga mod build']);
    return { status: 'fail', checks, ws };
  }
  const { sha256, inputSha256 } = readJson(latest);
  if (!hashPattern.test(sha256)) {
    add('package', ['invalid build pointer; run ga mod build']);
    return { status: 'fail', checks, ws };
  }
  const out = path.join(ws.root, 'builds', sha256);
  const zip = path.join(out, 'player.zip');
  const pkg = [];
  if (!ws.problems.length && inputSha256 !== buildInputs(ws)) pkg.push('build inputs changed; rebuild with ga mod build');
  const release = existsSync(path.join(out, 'release.json')) ? readJson(path.join(out, 'release.json')) : null;
  const listed = existsSync(path.join(out, 'files.json')) ? readJson(path.join(out, 'files.json')) : [];
  const adapter = ADAPTERS[ws.host?.adapter];
  const checkRoot = release?.checkRoot ?? release?.root;
  let compiledDll;
  let sourceBuild;
  let spec;
  if (!existsSync(zip)) pkg.push('player.zip is missing');
  else {
    const bytes = readFileSync(zip);
    if (sha(bytes) !== sha256) pkg.push('player.zip does not match its build digest');
    if (release?.sha256 !== sha256 || release?.bytes !== bytes.length || release.workspaceId !== workspaceIdentity(ws)
      || release.gameId !== ws.plan.gameId || release.edition !== ws.plan.edition || release.templateId !== ws.plan.templateId
      || !isDeepStrictEqual(release.target, ws.plan.target) || !isDeepStrictEqual(release.locales, [ws.plan.locale])) {
      pkg.push('release.json does not describe this ZIP and workspace; rebuild with ga mod build');
    }
  }
  if (!pkg.length && !ws.problems.length) {
    const stage = mkdtempSync(path.join(tmpdir(), 'ga-mod-verify-'));
    try {
      const names = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).trim().split('\n').sort();
      const safe = names.every((name) => !/[\\\r]/.test(name) && !name.split('/').some((part) => !part || part === '..' || part === '.'));
      if (!safe || new Set(names).size !== names.length) pkg.push('ZIP lists unsafe or duplicate paths');
      if (!isDeepStrictEqual(names, listed.map((row) => row.path).sort())) pkg.push('ZIP contents differ from files.json');
      if (!names.includes('INSTALL.md')) pkg.push('missing INSTALL.md');
      if (!pkg.length) {
        execFileSync('unzip', ['-q', zip, '-d', stage]);
        const files = readTree(stage);
        for (const row of listed) {
          const bytes = files.get(row.path);
          if (!bytes || sha(bytes) !== row.sha256 || bytes.length !== row.bytes) pkg.push(`${row.path} differs from files.json`);
        }
        if (!pkg.length) {
          spec = JSON.parse(String(files.get(HOST_SPEC_FILE)));
          if (!isDeepStrictEqual(spec, declaredSpec(ws))) pkg.push('ZIP host check differs from the current template');
          pkg.push(...checkPackage(ws, files, checkRoot, ws.base ? carriedOver(files, ws.base) : new Set()));
          if (adapter.compiledDllPath) {
            const dllPath = adapter.compiledDllPath(checkRoot);
            if (files.has(dllPath)) {
              compiledDll = { path: dllPath, sha256: sha(files.get(dllPath)) };
              sourceBuild = JSON.parse(String(files.get(testerReceipt)));
              if (!hashPattern.test(sourceBuild.sha256) || sourceBuild.inputSha256 !== inputSha256
                || !isDeepStrictEqual(sourceBuild, release.sourceBuild)) pkg.push('tester source receipt differs from this build');
            }
            if (!isDeepStrictEqual(compiledDll, release?.compiledDll)) pkg.push('release.json does not describe the compiled DLL');
          }
        }
      }
    } catch (error) {
      pkg.push(`player.zip could not be verified: ${error.message}`);
    } finally {
      rmSync(stage, { recursive: true, force: true });
    }
  }
  add('package', pkg, { sha256 });
  const checkFile = path.join(ws.root, 'qa', sha256, 'host-check.json');
  if (pkg.length || ws.problems.length) {
    checks.push({ id: 'in-game', status: 'not_run', problems: ['a current, valid package is required'], missing: HOST_STEPS, record: checkFile });
    return { status: 'fail', checks, sha256, ws };
  }
  let record;
  let review;
  try {
    record = existsSync(checkFile) ? readJson(checkFile) : null;
    review = hostCheckStatus(record, sha256, { target: recordTarget(ws.host), spec, compiledDll, sourceBuild, evidenceRoot: path.dirname(checkFile) });
  } catch (error) {
    review = { status: 'fail', problems: [error.message], missing: HOST_STEPS, evidence: [] };
  }
  if (adapter.compiledDllPath && !compiledDll && review.status !== 'fail') {
    review.status = 'not_run';
    review.problems = ['build the player ZIP with --compiled-dll before recording host evidence'];
    review.missing = HOST_STEPS;
  }
  checks.push({ id: 'in-game', status: review.status, problems: review.problems, missing: review.missing, record: checkFile });
  return { status: review.status, checks, sha256, ws, release, zip, record, review, inputSha256 };
}

export async function modVerify(dir) {
  const { status, checks, sha256 } = await inspectBuild(dir);
  return { status, checks, sha256 };
}

function negativeListings(root, index, ws) {
  const identity = workspaceIdentity(ws);
  const hosts = readHosts();
  const listings = [];
  for (const id of index.releases) {
    try {
      const dir = releaseDirectory(root, index, id);
      const release = readJson(path.join(dir, 'release.json'));
      if (release.id !== id || !hashPattern.test(release.sha256)) continue;
      const { sha256 } = release;
      if (release.workspaceId !== identity) {
        if (release.workspaceId) continue;
        const legacy = readJson(path.join(ws.root, 'builds', sha256, 'release.json'));
        if (!isDeepStrictEqual({ ...legacy, channel: release.channel }, release)) continue;
      }
      const recordFile = path.join(ws.root, 'qa', sha256, 'host-check.json');
      if (!existsSync(recordFile)) continue;
      const zip = path.join(dir, 'player.zip');
      if (sha(readFileSync(zip)) !== sha256) continue;
      const host = hosts.find((candidate) => candidate.gameId === release.gameId && candidate.edition === release.edition
        && isDeepStrictEqual(candidate.target, release.target));
      if (!host) continue;
      const record = readJson(recordFile);
      const spec = record.schemaVersion === 2
        ? JSON.parse(execFileSync('unzip', ['-p', zip, HOST_SPEC_FILE], { encoding: 'utf8' }))
        : undefined;
      const review = hostCheckStatus(record, sha256, { target: recordTarget(host), spec,
        compiledDll: release.compiledDll, sourceBuild: release.sourceBuild, evidenceRoot: path.dirname(recordFile) });
      if (review.negative) listings.push({ id, dir, sha256 });
    } catch { /* Invalid or unrelated listings cannot authorize retirement. */ }
  }
  return listings;
}

function stageListing(root, build) {
  const stage = mkdtempSync(path.join(root, '.release-'));
  try {
    cpSync(build.zip, path.join(stage, 'player.zip'));
    writeFileSync(path.join(stage, 'INSTALL.md'), execFileSync('unzip', ['-p', build.zip, 'INSTALL.md']));
    writeJson(path.join(stage, 'host-check.json'), build.record ?? hostCheckTemplate(build.sha256,
      recordTarget(build.ws.host), declaredSpec(build.ws), build.release));
    for (const file of build.review.evidence) {
      const dest = path.join(stage, 'qa', file.path);
      mkdirSync(path.dirname(dest), { recursive: true });
      writeFileSync(dest, file.bytes);
    }
    writeFileSync(path.join(stage, '.gitignore'), '/qa/evidence/\n');
    writeJson(path.join(stage, 'release.json'), { ...build.release, inputSha256: build.inputSha256,
      ...(build.status === 'pass' ? {} : { channel: 'preview' }) });
    return stage;
  } catch (error) {
    rmSync(stage, { recursive: true, force: true });
    throw error;
  }
}

/** Atomically publishes a staged release or removes an exact build with a negative review. */
export async function modRelease(dir, { preview = false, into = path.join(REPO, 'mod-releases') } = {}) {
  const build = await inspectBuild(dir);
  const root = path.resolve(into);
  const { ws } = build;
  const problems = build.status === 'fail' ? build.checks.flatMap((row) => row.problems) : [];
  if (build.status !== 'fail' && ADAPTERS[ws.host.adapter].compiledDllPath && !build.release.compiledDll) {
    problems.push('this package holds source for the tester; build it with --compiled-dll first');
  } else if (build.status === 'not_run' && !preview) {
    problems.push('the in-game run has not passed; record it, or pass --preview to list the build as untested');
  }
  if (problems.length && !existsSync(path.join(root, 'index.json'))) return { status: 'fail', problems };
  mkdirSync(root, { recursive: true });
  let stage;
  let committed = false;
  try {
    if (!problems.length) stage = stageListing(root, build);
    const lock = path.join(root, '.release-lock');
    try { mkdirSync(lock); }
    catch (error) {
      if (error.code === 'EEXIST') return { status: 'fail', problems: ['catalogue update already in progress; retry ga mod release'] };
      throw error;
    }
    try {
      const index = releaseIndex(root);
      const withdrawn = { ...(index.withdrawn ?? {}) };
      const storage = { ...(index.storage ?? {}) };
      const retired = negativeListings(root, index, ws);
      const ids = new Set(index.releases);
      for (const listing of retired) {
        ids.delete(listing.id);
        delete storage[listing.id];
        withdrawn[listing.id] = listing.sha256;
      }
      const id = build.release?.id;
      const replaced = [];
      if (stage) {
        const recordFile = path.join(ws.root, 'qa', build.sha256, 'host-check.json');
        const current = existsSync(recordFile) ? readJson(recordFile) : null;
        if (!isDeepStrictEqual(current, build.record)
          || !isDeepStrictEqual(readJson(path.join(ws.root, 'builds', 'latest.json')),
            { sha256: build.sha256, inputSha256: build.inputSha256 })) {
          problems.push('build or host record changed during release; retry ga mod release');
        }
      }
      if (stage && build.status !== 'pass' && Object.hasOwn(withdrawn, id)) problems.push('this ZIP was withdrawn; a passing host run is required');
      if (stage && !problems.length && ids.has(id)) {
        const prior = releaseDirectory(root, index, id);
        const existing = readJson(path.join(prior, 'release.json'));
        if (existing.sha256 !== build.sha256 || existing.workspaceId !== workspaceIdentity(ws)) {
          problems.push('release ID already belongs to a different build or workspace');
        } else if (build.status !== 'pass' && existing.channel !== 'preview') {
          problems.push('this ZIP already has a tested release');
        } else replaced.push({ id, dir: prior });
      }
      if (stage && !problems.length) {
        ids.add(id);
        storage[id] = path.basename(stage);
        delete withdrawn[id];
      }
      if (!problems.length || retired.length) {
        replaceJson(path.join(root, 'index.json'), { releases: [...ids].sort(), storage, withdrawn });
        committed = !problems.length;
        for (const listing of [...retired, ...replaced]) rmSync(listing.dir, { recursive: true, force: true });
      }
      if (problems.length) return { status: 'fail', problems, withdrawn: retired.map((listing) => listing.id) };
      return { status: 'pass', id, channel: build.status === 'pass' ? 'verified' : 'preview', dir: stage,
        replaced: replaced.map((listing) => listing.id), withdrawn: retired.map((listing) => listing.id) };
    } finally {
      rmSync(lock, { recursive: true, force: true });
    }
  } finally {
    if (stage && !committed) rmSync(stage, { recursive: true, force: true });
  }
}

export async function modMatch(requestFile) {
  const request = readJson(path.resolve(requestFile), 'request');
  const { catalog } = buildCatalog();
  const problems = requestProblems(request, catalog);
  if (problems.length) throw new UsageError(`request: ${problems.join('; ')}`);
  return match(request, catalog);
}

function print(result, args, lines) {
  if (args.json) console.log(JSON.stringify(result, null, 2));
  else console.log(lines.filter(Boolean).join('\n'));
}

function preflightText(choice) {
  if (!choice) return null;
  const { target, confirm, newTerrain } = choice;
  const deps = target.requiredContent.map(({ name }) => name).join(', ');
  return `Preflight · ${target.gameId}/${target.edition} · ${target.platform} ${target.gameVersion}`
    + (target.loader ? ` · loader ${target.loader} ${target.loaderVersion}` : '')
    + (deps ? ` · required content ${deps}` : '')
    + (target.installRole === 'server-host' ? ' · server host installs' : ' · install on the player’s computer')
    + ` · use a copied save${newTerrain ? ' · the first effect needs new terrain' : ''}`
    + `\nConfirm ${confirm.join(', ')}.`;
}

/** Dispatches `ga mod <action>`. Exit 0 pass, 1 check failed or in-game run pending, 2 usage. */
export async function modCommand(action, positionals, args) {
  if (action === 'match') {
    const result = await modMatch(positionals[0]);
    print(result, args, [
      ...result.candidates.map((row, i) => `${i + 1}. ${row.title}  [${row.gameId}/${row.edition} · ${row.templateId}]  ${row.delivery}`),
      result.incompatibility && compatibilityMessage(result.incompatibility),
      result.reason && !result.incompatibility && `reason: ${result.reason}`,
      result.optInTemplate && `Optional kit: --template ${result.optInTemplate}`,
      preflightText(result.preflight), `next: ${result.nextAction}`]);
    return result.incompatibility ? 1 : 0;
  }
  if (action === 'init') {
    const result = await modInit(positionals[0], positionals[1], args);
    print(result, args, [`Created ${result.root} from template ${result.templateId}.`, preflightText(result.preflight), `Next: edit parameters.json, then ga mod plan ${positionals[1]}`]);
    return 0;
  }
  if (action === 'remix') {
    if (positionals.length < 3) throw new UsageError('usage: ga mod remix <request.json> <mod-folder-or-zip> <dir>');
    let base;
    try { base = openBase(positionals[1]); } catch (error) { throw new UsageError(error.message); }
    const result = await modInit(positionals[0], positionals[2], args, base);
    print(result, args, [`Created ${result.root} on top of ${result.base.name} (${result.base.game}, ${result.base.files} files) with template ${result.templateId}.`, preflightText(result.preflight), `Next: edit parameters.json, then ga mod plan ${positionals[2]}`]);
    return 0;
  }
  if (action === 'plan') {
    const ws = await readWorkspace(positionals[0]);
    const result = { status: ws.problems.length ? 'fail' : 'pass', problems: ws.problems, preflight: ws.preflight };
    print(result, args, [preflightText(ws.preflight), ws.problems.length ? 'FAIL plan' : 'PASS plan', ...ws.problems.map((p) => '  ' + p)]);
    return ws.problems.length ? 1 : 0;
  }
  if (action === 'build') {
    try { execFileSync('zip', ['-v'], { stdio: 'ignore' }); } catch { throw new UsageError('ga mod build needs the zip command'); }
    const result = await modBuild(positionals[0], args['compiled-dll']);
    print(result, args, result.status === 'pass'
      ? [`Built ${result.zip}`, `sha256 ${result.sha256} (${result.bytes} bytes)`, result.testerSource
        ? `Source for the tester. Send the ZIP and receipt ${result.sourceReceipt}. See INSTALL.md for the DLL handoff.` : `Player ZIP awaiting a host run. Play it from a copied save, then record the run in ${result.hostCheck}`]
      : ['FAIL build', ...result.problems.map((p) => '  ' + p)]);
    return result.status === 'pass' ? 0 : 1;
  }
  if (action === 'verify') {
    const result = await modVerify(positionals[0]);
    print(result, args, [
      ...result.checks.map((row) => `${row.status.toUpperCase().padEnd(7)} ${row.id}${row.problems.length ? '\n' + row.problems.map((p) => '  ' + p).join('\n') : ''}`),
      result.status === 'not_run' && 'Content checks passed. Play the build in the game and fill in the host check to mark it verified.',
    ]);
    return result.status === 'pass' ? 0 : 1;
  }
  if (action === 'release') {
    const result = await modRelease(positionals[0], { preview: Boolean(args.preview), ...(args.into ? { into: args.into } : {}) });
    print(result, args, result.status === 'pass'
      ? [`Released ${result.id} (${result.channel}) in ${result.dir}`, ...result.replaced.map((id) => `  replaced ${id}`)]
      : ['FAIL release', ...result.problems.map((p) => '  ' + p), ...(result.withdrawn ?? []).map((id) => `  withdrew ${id}`)]);
    return result.status === 'pass' ? 0 : 1;
  }
  throw new UsageError(`unknown mod operation "${action}"`);
}
