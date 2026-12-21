import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { appendFileSync, copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PLAYER_CHECKS, REVIEW_GATES, cataloguePeers, checkEntryShape, checkRegistry, packagePath,
  packageInventory, readCatalogConfig, readRegistry, registryShapeProblems,
} from '../harness/cli/lib/registry.mjs';
import { downgradeProblems, nativePlayer } from '../harness/cli/lib/qualifications.mjs';
import { externalEvidenceDirectory, releaseEvidenceDirectory } from '../harness/cli/lib/package-layout.mjs';
import { publicationEntry, publicationRemovalProblems } from '../harness/cli/lib/publication.mjs';
import { sha256 } from '../harness/cli/lib/encoding.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
// Community ids predate the six check ids; the suites and labels come from PLAYER_CHECKS.
const COMMUNITY_ID = { plays: 'plays', clear: 'newcomer', looks: 'style', fair: 'fair', grounded: 'rules', trainable: 'replay' };
const CHECKS = PLAYER_CHECKS.map(({ id, en, zh, suites }) => ({
  id: COMMUNITY_ID[id], label: `${en} / ${zh}`,
  suites: suites.filter((suite) => !REVIEW_GATES.includes(suite)),
  review: suites.find((suite) => suite === 'blind' || suite === 'art'),
}));

export function communityChecks(report, level) {
  return Object.fromEntries(CHECKS.map(({ id, suites, review }) => {
    const results = suites.map((suite) => report?.suites?.[suite]?.status);
    if (id === 'style' && report?.assetsPreflight) results.push(report.assetsPreflight);
    if (id === 'style') results.push(report?.community?.art);
    if (review && level === 'reviewed') results.push(report?.suites?.[review]?.status);
    if (id === 'newcomer' && level === 'reviewed') results.push(report?.suites?.firstlook?.status);
    const status = results.includes('FAIL') ? 'FAIL'
      : !results.every((result) => result === 'PASS') ? 'NOT_RUN'
      : review && level !== 'reviewed' ? 'REVIEW' : 'PASS';
    return [id, status];
  }));
}

export function communitySummary({ status, packages, games }) {
  const verdict = status === 'PASS' ? 'Passed / 通过' : status === 'ENVIRONMENT_ERROR'
    ? 'Environment error / 环境故障' : status === 'FAIL' ? 'Failed / 未通过' : 'Incomplete / 待核查';
  const labels = { ENVIRONMENT_ERROR: 'Environment error / 环境故障', NOT_APPLICABLE: 'Not applicable / 不适用',
    PENDING: 'Awaiting review / 待人工核查', PASS: 'Passed / 通过', FAIL: 'Failed / 未通过', REVIEW: 'Needs play review / 待试玩评审', NOT_RUN: 'Incomplete / 未测全' };
  const lines = ['## Game submissions / 游戏投稿', '', `**${verdict}**`];
  if (!games.length) lines.push('', status === 'PASS'
    ? 'No game packages to check. / 本次无需验收游戏包。'
    : 'Checks could not start. See the job log. / 检查未能开始，请查看运行日志。');
  else {
    lines.push(` · ${packages} package(s) / ${packages} 个游戏包`, '');
    for (const { id, checks, qualifications, level, withdrawn, status: gameStatus } of games) {
      if (withdrawn) lines.push('', 'Explicitly withdrawn; no publication qualification was granted. / 已明确撤回，未授予发布资格。');
      if (level === 'basic') lines.push('', 'Basic quality checks safety and playability; human review and additional capabilities are unverified. / 基础质量检查安全与可玩性；人工评审与额外能力未经验证。');
      lines.push(`### ${id} · ${labels[gameStatus]}`, '', '| Check / 验收 | Result / 结果 |', '| --- | --- |');
      if (qualifications) {
        const { safety, playability, review, capabilities } = qualifications;
        for (const [name, value] of Object.entries({ 'Package / 包安全': safety, 'Playability / 可玩性': playability,
          'Human review / 人工评审': review, ...capabilities })) {
          lines.push('| ' + name + ' | ' + (labels[value] ?? labels.NOT_RUN) + ' |');
        }
      } else for (const check of CHECKS) lines.push(`| ${check.label} | ${labels[checks[check.id]]} |`);
      lines.push('');
    }
    lines.push('Download **game-verification** for detailed results and fresh evidence. / 下载 **game-verification** 查看详细结果和本次证据。');
  }
  return lines.join('\n') + '\n';
}

function run(command, args, opts = {}) {
  const { capture, allowFailure, ...options } = opts;
  const process = spawnSync(command, args, {
    cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
    stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit', ...options,
  });
  if (process.error) throw process.error;
  if (process.status !== 0 && !allowFailure) throw new Error(`${command} exited ${process.status ?? process.signal}`);
  return process;
}

export function fetchStandalone(entry, checkoutRoot) {
  const check = checkEntryShape(entry);
  if (!check.ok || entry.source.kind !== 'standalone') throw new Error(check.problems.join('\n') || 'expected a standalone entry');
  const { source_url: url, commit } = entry.source;
  const scratch = path.join(checkoutRoot, '.ga-tmp', 'community-sources');
  const dir = path.join(scratch, entry.id);
  mkdirSync(dir, { recursive: true });
  if (existsSync(path.join(dir, '.git'))) throw new Error(`${dir} already contains a checkout; use a fresh staging root`);
  const env = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_TERMINAL_PROMPT: '0' };
  const git = (args, opts) => run('git', [
    '-C', dir, '-c', 'core.hooksPath=/dev/null', '-c', 'credential.helper=',
    '-c', 'protocol.allow=never', '-c', 'protocol.https.allow=always', ...args,
  ], { env, ...opts });
  git(['init', '--quiet']);
  git(['fetch', '--quiet', '--depth=1', '--no-tags', '--no-recurse-submodules', '--', url, commit]);
  if (git(['rev-parse', 'FETCH_HEAD'], { capture: true }).stdout.trim() !== commit) throw new Error('standalone pin mismatch');
  const tree = git(['ls-tree', '-r', '-z', commit], { capture: true }).stdout;
  if (tree.split('\0').some((row) => /^(120000|160000) /.test(row))) throw new Error('standalone packages must contain regular files; symlinks and submodules are unsupported');
  git(['switch', '--detach', '--quiet', commit]);
  writeFileSync(path.join(scratch, `${entry.id}.pin.json`), JSON.stringify(entry.source));
  return dir;
}

export function changedPackages(before, after, changes, exists) {
  // The worker always runs the trusted base. Harness changes in the PR cannot
  // affect that worker. Reuse pinned release evidence for unchanged packages
  // (checkRegistry still validates every listing), unless the peer set changed.
  const recheck = changes.includes('gamehub/catalog.config.json');
  const previous = new Map(before.games.map((entry) => [entry.id, entry]));
  const packages = new Map();
  const entries = new Map(after.games.filter((entry) => entry.source.kind === 'in-repo')
    .map((entry) => [entry.source.path, entry]));
  for (const [dir, entry] of entries) {
    if (recheck || changes.some((file) => file.startsWith(dir + '/')) ||
      JSON.stringify(entry) !== JSON.stringify(previous.get(entry.id))) packages.set(dir, entry);
  }
  for (const file of changes) {
    const dir = /^games\/([^/]+)\//.exec(file)?.[0].slice(0, -1);
    if (dir && exists(`${dir}/ga.json`) && !packages.has(dir)) packages.set(dir, null);
  }
  const standalone = after.games.filter((entry) => entry.source.kind === 'standalone');
  const standaloneChanged = standalone.filter((entry) => JSON.stringify(entry) !== JSON.stringify(previous.get(entry.id)));
  return { packages, standalone: recheck ? standalone : standaloneChanged, standaloneChanged };
}

export { machinePortions } from '../harness/cli/lib/registry.mjs';

// All shards validate the complete registry with fresh evidence for changed listings.
// Only independent, unlisted packages can be distributed without sharing evidence.
export function gameShard(packages, index, count) {
  if (!Number.isSafeInteger(count) || count < 1 || count > 8 ||
      !Number.isSafeInteger(index) || index < 0 || index >= count) {
    throw new Error('Invalid game verification shard');
  }
  let next = 0;
  return new Map([...packages].filter(([, entry]) => entry !== null || next++ % count === index));
}

export function submissionVerification(entry, previousEntry, history = {}) {
  const listing = entry ?? previousEntry;
  const community = entry === null && !listing && typeof history.basePackageExists === 'boolean' &&
    !history.currentFirstParty && !history.previousFirstParty;
  return { admission: false, level: listing?.verification.level ?? (community ? 'basic' : 'auto'),
    reportFile: 'qa/verification.json' };
}

/** New or updated unlisted submissions need the same explicit public metadata as the post-merge catalog. */
export function submissionPublicationProblems(manifest, inventory, relative) {
  const entry = publicationEntry(manifest, { relative, digest: 'sha256:' + '0'.repeat(64), level: 'basic' });
  const problems = [...checkEntryShape(entry).problems];
  if (Object.hasOwn(manifest, 'material') || [manifest.title, manifest.titleZh].some(title =>
    typeof title === 'string' && /^xxx$/i.test(title.normalize('NFKC').trim()))) {
    problems.push('Template materials and placeholder titles cannot be publicly listed');
  }
  for (const [field, file] of [['entry', entry.entry], ['cover', entry.cover], ['code licence', entry.license?.file]]) {
    if (typeof file === 'string' && !inventory.files.has(file)) problems.push(`Missing public ${field} file: ${file}`);
  }
  const licence = inventory.files.get(entry.license?.file);
  if (licence && !readFileSync(licence, 'utf8').trim()) problems.push('Public code licence file is empty');
  return problems;
}

export function submissionRemovalProblems(before, after, checkout) {
  const config = readCatalogConfig(checkout);
  const conflicts = (config.withdrawn ?? []).filter(id => config.firstParty.includes(id) || after.games.some(entry => entry.id === id));
  return [...conflicts.map(id => `${id}: withdrawn games must be removed from registry and firstParty listings`),
    ...publicationRemovalProblems(before, after, config, relative => {
      try { packagePath({ source: { kind: 'in-repo', path: relative } }, checkout); return true; }
      catch (error) { if (error.code === 'ENOENT') return false; throw error; }
    })];
}

export function withdrawnSubmission(entry, manifest, relative, registry, config) {
  return entry === null && (config.withdrawn ?? []).includes(manifest.id) &&
    !registry.games.some(row => row.id === manifest.id || row.source.kind === 'in-repo' && row.source.path === relative) &&
    !config.firstParty.includes(manifest.id) && !config.firstParty.includes(path.basename(relative));
}

export function submissionHistory(base, checkout, relative, id) {
  if (!/^[a-f0-9]{40}$/.test(base) || !/^games\/[^/\\:\0\r\n]+$/.test(relative)) {
    throw new Error('Expected a trusted base commit and an in-repo game directory');
  }
  const queries = [`${base}^{commit}`, `${base}:${relative}/ga.json`, `${base}:gamehub/catalog.config.json`];
  const git = (args, opts = {}) => run('git', args, { cwd: checkout, capture: true, ...opts }).stdout;
  const rows = git(['cat-file', '--batch-check'], {
    input: queries.join('\n') + '\n', stdio: ['pipe', 'pipe', 'inherit'],
  }).trim().split('\n');
  if (rows.length !== queries.length || !/^[a-f0-9]{40} commit \d+$/.test(rows[0])) {
    throw new Error('Cannot inspect the trusted base commit');
  }
  const present = (index) => {
    if (/^[a-f0-9]{40} (?:blob|tree|commit|tag) \d+$/.test(rows[index])) return true;
    if (rows[index] === `${queries[index]} missing`) return false;
    throw new Error(`Cannot inspect trusted base path: ${queries[index]}`);
  };
  const previousConfig = present(2) ? JSON.parse(git(['show', queries[2]])) : { firstParty: [] };
  if (!Array.isArray(previousConfig.firstParty)) throw new Error('Invalid trusted base firstParty configuration');
  const currentConfig = readCatalogConfig(checkout);
  const identities = [id, path.posix.basename(relative)];
  return { basePackageExists: present(1), currentFirstParty: identities.some(name => currentConfig.firstParty.includes(name)),
    previousFirstParty: identities.some(name => previousConfig.firstParty.includes(name)) };
}

// A review covers the entry and every input captured by ga trust. Use a stable
// byte order across development machines and the Linux verifier.
export function policyDigest({ file, hashes }) {
  const inputs = Object.keys(hashes).sort().map(key => [key, hashes[key]]);
  return sha256(JSON.stringify([file, inputs]));
}

export async function reviewedPolicy(dir) {
  const manifest = json(path.join(dir, 'ga.json'));
  const pins = json(path.join(root, '.github/reviewed-policies.json'));
  if (!Object.hasOwn(pins, manifest.id) || !manifest.baselines?.informed) return;
  const pin = pins[manifest.id];
  if (pin.file !== manifest.baselines.informed) return;
  const { inspectPolicy } = await import('../harness/cli/lib/policy-trust.mjs');
  const rootDir = realpathSync(dir);
  const { identity, problem } = await inspectPolicy(rootDir, manifest, 'informed');
  if (problem || !pin.digests.includes(policyDigest(identity))) return;
  return { version: 1, packages: { [rootDir]: { informed: identity } } };
}

async function verify(dir, level = 'auto', record = false, evidenceDir) {
  if (!['basic', 'auto', 'reviewed'].includes(level)) throw new Error(`Unknown admission level: ${level}`);
  if (level === 'basic') {
    const inventory = packageInventory(dir), manifest = json(inventory.files.get('ga.json'));
    const problems = submissionPublicationProblems(manifest, inventory, `games/${manifest.id}`);
    if (problems.length) throw new Error('Public submission metadata: ' + problems.join('; '));
  }
  const reportFile = path.join(evidenceDir ?? dir, 'qa', 'verification.json');
  const evidence = evidenceDir ? ['--evidence-dir', evidenceDir] : [];
  const tmp = mkdtempSync(path.join(tmpdir(), 'ga-review-'));
  try {
    const store = path.join(tmp, 'policies.json');
    const review = level === 'basic' ? undefined : await reviewedPolicy(dir);
    if (review) writeFileSync(store, JSON.stringify(review), { mode: 0o600, flag: 'wx' });
    const ga = (args) => run(process.execPath, ['harness/cli/ga.mjs', ...args], {
      allowFailure: true, env: { ...process.env, GA_TRUST_STORE: store, ...(level === 'basic' && { GA_COMMUNITY_GAME_HEADERS: '1' }), GA_DISABLE_POLICY_TRUST: review ? '0' : '1' },
    });
    const result = ga(['verify', dir, '--profile', 'portfolio', '--level', level, '--details', ...evidence]);
    if (result.status !== 0) throw new Error(`Portfolio verification exited ${result.status ?? result.signal}; report: ${reportFile}`);
    if (record && level !== 'basic' && !nativePlayer(json(path.join(dir, 'ga.json'))) && ga(['record', dir, ...evidence]).status !== 0) console.log('Optional ga record clip could not be generated.');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

export function evidenceFiles(dir) {
  return [...packageInventory(dir).files].filter(([relative]) =>
    /^qa\/(?:(?:verification|admission)\.json$|(?:shots|art|subsets\/[^/]+\/shots)\/.*\.(?:png|jpg|jpeg|webp)$|video\/.*\.(?:mp4|webm)$)/i.test(relative));
}

function evidenceTime(file) {
  return lstatSync(file, { bigint: true }).ctimeNs;
}

export function copyEvidence(dir, output, submitted) {
  for (const [relative, source] of evidenceFiles(dir)) {
    if (submitted.get(relative) === evidenceTime(source)) continue;
    const dest = path.join(output, relative);
    mkdirSync(path.dirname(dest), { recursive: true });
    copyFileSync(source, dest);
  }
}

function scan(mode, args, cwd = root) {
  // Use the repository's fixed config so a submission cannot suppress rules or findings.
  run('gitleaks', [mode, '--redact=100', '--no-banner',
    '--config', path.join(root, '.github', 'gitleaks-games.toml'), '--gitleaks-ignore-path', path.join(root, '.github'),
    '--ignore-gitleaks-allow', ...args], { cwd });
}

// Stage manifest data only. The isolated worker compares against the same peer
// catalogue the workspace validator used, without mounting sibling game code.
export function stageSiblings(peers, candidateId, output) {
  const games = path.join(output, 'games');
  mkdirSync(path.join(games, '.candidate'), { recursive: true });
  const ids = [];
  for (const { name, manifest } of peers) {
    if (name === candidateId) continue;
    // Use the manifest's real ID so the portfolio comparison can name the peer.
    const target = path.join(games, name);
    mkdirSync(target, { recursive: true });
    writeFileSync(path.join(target, 'ga.json'), JSON.stringify(manifest));
    ids.push(name);
  }
  const catalogue = path.join(output, 'gamehub');
  mkdirSync(catalogue);
  writeFileSync(path.join(catalogue, 'catalog.config.json'), JSON.stringify({ firstParty: ids }));
}

// This summary never replaces either original report.
export function compareReports(before, after) {
  if (!before.suites || !after.suites || before.game !== after.game) throw new Error('Incompatible reports');
  const changes = {};
  for (const key of new Set([...Object.keys(before.suites), ...Object.keys(after.suites)])) {
    const a = before.suites[key], b = after.suites[key];
    if (a?.status !== 'PASS' || b?.status !== 'PASS') {
      changes[key] = [a, b].map(row => row ? { status: row.status, summary: row.summary } : null);
    }
  }
  return changes;
}

function ci(base, scratch, artifacts, checkout, games) {
  if (!/^[a-f0-9]{40}$/.test(base)) throw new Error('expected the PR base commit');
  const git = (args) => run('git', args, { cwd: checkout, capture: true }).stdout;
  const existing = git(['ls-tree', '--name-only', base, '--', 'registry.json']).trim();
  if (existing && !existsSync(path.join(checkout, 'registry.json'))) throw new Error('retain registry.json when removing its games');
  const before = existing ? JSON.parse(git(['show', `${base}:registry.json`])) : { version: 1, games: [] };
  const after = readRegistry(checkout);
  const shapeProblems = registryShapeProblems(after);
  if (shapeProblems.length) throw new Error(shapeProblems.join('\n'));
  const removalProblems = submissionRemovalProblems(before, after, checkout);
  if (removalProblems.length) throw new Error(removalProblems.join('\n'));
  for (const entry of after.games) {
    const check = checkEntryShape(entry);
    if (!check.ok) throw new Error(check.problems.join('\n'));
  }
  const prior = new Map(before.games.map(entry => [entry.id, entry]));
  for (const entry of after.games) {
    const problems = downgradeProblems(prior.get(entry.id), entry);
    if (problems.length) throw new Error(entry.id + ': ' + problems.join('; '));
  }
  const changes = git(['diff', '--name-only', '--no-renames', '-z', base, 'HEAD']).split('\0').filter(Boolean);
  const targets = changedPackages(before, after, changes, (file) => existsSync(path.join(checkout, file)));
  if (targets.standaloneChanged.length && changes.some((name) => name !== 'registry.json')) {
    throw new Error('adding or updating a standalone listing requires a registry-only PR');
  }
  scan('git', ['--log-opts', `${base}..HEAD`, '.'], checkout);
  for (const entry of after.games) {
    if (entry.source.kind !== 'standalone') continue;
    const dir = fetchStandalone(entry, scratch);
    packageInventory(dir);
    scan('dir', [dir]);
  }
  for (const entry of targets.standalone) targets.packages.set(packagePath(entry, scratch), entry);
  targets.packages = gameShard(targets.packages,
    Number(process.env.GA_GAME_SHARD ?? 0), Number(process.env.GA_GAME_SHARDS ?? 1));

  const failures = [];
  const inputEvidence = path.resolve(process.env.GA_RELEASE_EVIDENCE_ROOT || path.join(scratch, 'submitted-release-evidence'));
  const stagedEvidence = path.join(scratch, 'release-evidence');
  function stageEvidence(dir, evidenceId, fresh, dest = releaseEvidenceDirectory(stagedEvidence, evidenceId)) {
    const source = externalEvidenceDirectory(dir, releaseEvidenceDirectory(inputEvidence, evidenceId));
    mkdirSync(dest, { recursive: true });
    if (existsSync(source)) {
      packageInventory(source);
      scan('dir', [source]);
      cpSync(source, dest, {
        recursive: true,
        filter: (file) => !fresh || !/^qa\/(?:verification|admission)\.json$/.test(path.relative(source, file).split(path.sep).join('/')),
      });
    }
    return dest;
  }
  const changedIds = new Set([...targets.packages.values()].filter(Boolean).map(({ id }) => id));
  for (const entry of after.games) {
    if (!changedIds.has(entry.id)) {
      stageEvidence(packagePath(entry, entry.source.kind === 'standalone' ? scratch : checkout), entry.id, false);
    }
  }
  const peers = cataloguePeers(after.games, checkout, scratch);
  let number = 0;
  mkdirSync(artifacts, { recursive: true });
  for (const [relative, entry] of targets.packages) {
    const dir = entry?.source.kind === 'standalone' ? relative : path.join(checkout, relative);
    const stage = path.join(scratch, `game-${++number}`);
    let verification = submissionVerification(entry);
    let level = verification.level;
    const name = entry?.id ?? path.basename(relative);
    const id = /^[a-z\d]+(?:-[a-z\d]+)*$/.test(name) ? name : `game-${number}`;
    const game = { id, status: 'FAIL', checks: communityChecks(null, level) };
    games.push(game);
    try {
      if (entry) packagePath(entry, entry.source.kind === 'standalone' ? scratch : checkout);
      else packagePath({ source: { kind: 'in-repo', path: relative } }, checkout);
      const inventory = packageInventory(dir);
      const manifest = json(inventory.files.get('ga.json'));
      if (withdrawnSubmission(entry, manifest, relative, after, readCatalogConfig(checkout))) {
        game.withdrawn = true;
        game.status = 'NOT_APPLICABLE';
        game.qualifications = { safety: 'NOT_RUN', playability: 'NOT_RUN', review: 'NOT_RUN', capabilities: {} };
        delete game.checks;
        console.log(`${relative}: explicitly withdrawn; publication verification not requested.`);
        continue;
      }
      const previous = prior.get(manifest.id) ?? before.games.find(row =>
        row.source.kind === 'in-repo' && row.source.path === relative);
      verification = submissionVerification(entry, previous,
        entry === null ? submissionHistory(base, checkout, relative, manifest.id) : undefined);
      level = verification.level;
      game.level = level;
      if (entry === null && !previous && level === 'basic') {
        const metadata = submissionPublicationProblems(manifest, inventory, relative);
        if (metadata.length) throw new Error('Public submission metadata: ' + metadata.join('; '));
      }
      if (!/^game\/[a-zA-Z0-9._/-]+\.html$/.test(manifest.entry) ||
        !inventory.files.has(manifest.entry)) throw new Error('ga.json entry must point to a playable HTML file inside game/');
      scan('dir', [dir]);
      cpSync(dir, stage, {
        recursive: true,
        filter: (file) => !/^(?:\.git$|qa\/admission\.json$|qa\/(?:subsets\/[^/]+\/)?verification\.json$)/.test(path.relative(dir, file).split(path.sep).join('/')),
      });
      const evidenceDir = stageEvidence(dir, id, true,
        entry ? undefined : path.join(scratch, `unlisted-evidence-${number}`));
      const submitted = new Map(evidenceFiles(evidenceDir).map(([relative, file]) => [relative, evidenceTime(file)]));
      const siblings = path.join(scratch, `siblings-${number}`);
      stageSiblings(peers, manifest.id, siblings);
      console.log(`Verifying ${relative} (${inventory.bytes} bytes, ${inventory.playableBytes} playable).`);
      const stamp = (stage, evidenceDir) => run('docker', ['run', '--rm', '--network', 'none', '--read-only', '--cap-drop', 'ALL',
          '--security-opt', 'no-new-privileges', '--pids-limit', '768', '--shm-size', '1g',
          '--tmpfs', '/tmp:exec,size=2g', '--user', `${process.getuid()}:${process.getgid()}`,
          '--mount', `type=bind,source=${siblings},target=/catalog,readonly`,
          '--mount', `type=bind,source=${stage},target=/catalog/games/.candidate,readonly`,
          '--mount', `type=bind,source=${evidenceDir},target=/evidence`,
          process.env.GA_COMMUNITY_VERIFIER_IMAGE ?? 'ga-game-verifier',
          'node', '.github/verify-games.mjs', 'stamp', '/catalog/games/.candidate', level, '--evidence-dir', '/evidence',
          '--record'], { allowFailure: true });

      const output = path.join(artifacts, `game-${number}`);
      const history = !entry && !previous && level === 'auto' && relative === 'games/' + manifest.id &&
        /^[a-z0-9-]+$/.test(manifest.id) && submissionHistory(base, checkout, relative, manifest.id);
      let baseline;
      if (history?.basePackageExists && history.previousFirstParty && history.currentFirstParty) {
        const archive = path.join(scratch, `base-${number}.tar`);
        const original = path.join(scratch, `base-${number}`);
        mkdirSync(original);
        git(['archive', '--format=tar', '--output=' + archive, base + ':' + relative]);
        run('tar', ['-xf', archive, '-C', original]);
        const old = json(packageInventory(original).files.get('ga.json'));
        if (old.id !== manifest.id) throw new Error('First-party identity changed');
        const oldEvidence = stageEvidence(original, id, true, path.join(scratch, `base-evidence-${number}`));
        const oldSubmitted = new Map(evidenceFiles(oldEvidence).map(([key, file]) => [key, evidenceTime(file)]));
        console.log(`Verifying trusted baseline ${base} for ${id}`);
        const result = stamp(original, oldEvidence);
        copyEvidence(oldEvidence, path.join(output, 'base'), oldSubmitted);
        baseline = { old, result, tree: git(['rev-parse', base + ':' + relative]).trim() };
      }
      let result;
      try {
        result = stamp(stage, evidenceDir);
      } finally {
        copyEvidence(evidenceDir, output, submitted);
        const reportFile = path.join(output, verification.reportFile);
        if (existsSync(reportFile)) {
          const report = json(reportFile);
          if (level === 'basic' || report.suites?.player) delete game.checks;
          else game.checks = communityChecks(report, level);
          game.qualifications = report.qualifications;
          if (['ENVIRONMENT_ERROR', 'PENDING', 'NOT_RUN'].includes(report.status)) game.status = report.status;
        } else game.status = 'NOT_RUN';
      }
      if (!game.qualifications) throw new Error('Verifier did not produce a current report');
      if (baseline) {
        const original = json(path.join(output, 'base', verification.reportFile));
        const candidate = json(path.join(output, verification.reportFile));
        const changes = compareReports(original, candidate);
        const pair = { base, id, before: baseline.tree, after: git(['rev-parse', 'HEAD:' + relative]).trim(), changes };
        writeFileSync(path.join(output, 'comparison.json'), JSON.stringify(pair, null, 2) + '\n');
        console.log('First-party comparison', JSON.stringify(pair));
        if (![0, 1].includes(baseline.result.status)) throw new Error('Baseline verification did not finish');
      }
      if (result.status !== 0) throw new Error(`Verification exited ${result.status ?? result.signal}`);
      game.status = 'PASS';
    } catch (error) {
      failures.push(`${relative}: ${error.message}`);
    }
  }
  const checked = checkRegistry(checkout, { standaloneRoot: scratch, evidenceRoot: stagedEvidence });
  for (const game of games) {
    const entry = after.games.find(row => row.id === game.id);
    if (!entry || !game.qualifications) continue;
    const problems = checked.problems.filter(message => message.startsWith(game.id + ':'));
    if (problems.length && game.status === 'PASS') {
      game.status = problems.every(message => /missing |pending|needs a named/.test(message)) ? 'NOT_RUN' : 'FAIL';
    }
    if (checked.ok && game.status === 'PASS' && entry.verification.level === 'reviewed') game.qualifications.review = 'PASS';
  }
  if (checked.ok) console.log(`Registry passed (${checked.count} listings).`);
  else failures.push(...checked.problems);
  if (failures.length) throw new Error(failures.join('\n'));
  const withdrawn = games.filter(game => game.withdrawn).length;
  console.log(`Verified ${targets.packages.size - withdrawn} changed packages.${withdrawn ? ` ${withdrawn} explicitly withdrawn.` : ''}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, ...args] = process.argv.slice(2);
  try {
    if (command === 'stamp') {
      const option = args.indexOf('--evidence-dir');
      const dir = path.resolve(args[0]);
      const level = args[1] && !args[1].startsWith('--') ? args[1] : 'auto';
      const evidenceDir = option >= 0 ? path.resolve(args[option + 1]) :
        releaseEvidenceDirectory(path.join(process.cwd(), '.ga-tmp', 'release-evidence'), json(path.join(dir, 'ga.json')).id);
      if (args.includes('--admission')) throw new Error('Use stamp <package> basic for a full basic quality report');
      await verify(dir, level, args.includes('--record'), evidenceDir);
    }
    else if (command === 'fetch' && args.length === 2) {
      const [registryRoot, destination] = args.map((name) => path.resolve(name));
      const registry = readRegistry(registryRoot);
      const problems = registryShapeProblems(registry);
      if (problems.length) throw new Error(problems.join('\n'));
      for (const entry of registry.games.filter(({ source }) => source.kind === 'standalone')) {
        console.log(fetchStandalone(entry, destination));
      }
    } else if (command === 'ci') {
      const [base, scratch, artifacts, checkout = root] = args;
      const games = [];
      mkdirSync(artifacts, { recursive: true });
      const save = ({ status, error }) => {
        const report = { status, packages: games.length, games, ...(error ? { error } : {}) };
        writeFileSync(path.join(artifacts, 'ci-result.json'), JSON.stringify(report, null, 2) + '\n');
        const summary = communitySummary(report);
        writeFileSync(path.join(artifacts, 'summary.md'), summary);
        if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
      };
      const token = process.env.GITHUB_ACTIONS === 'true' ? randomUUID() : null;
      if (token) console.log(`::stop-commands::${token}`);
      try {
        ci(base, path.resolve(scratch), path.resolve(artifacts), path.resolve(checkout), games);
        save({ status: 'PASS' });
      } catch (error) {
        const statuses = games.map(game => game.status);
        const status = statuses.includes('FAIL') ? 'FAIL' : statuses.includes('ENVIRONMENT_ERROR') ? 'ENVIRONMENT_ERROR'
          : statuses.some(s => ['PENDING', 'NOT_RUN'].includes(s)) ? 'NOT_RUN' : 'FAIL';
        save({ status, error: error.message });
        throw error;
      } finally {
        if (token) console.log(`::${token}::`);
      }
    }
    else throw new Error('usage: verify-games.mjs stamp <package> [basic|auto|reviewed] [--evidence-dir <dir>] [--record] or fetch <registry-root> <fresh-staging-root> or ci <base> <scratch> <artifacts> [checkout]');
  } catch (error) {
    console.error(String(error.message).split(/\r\n|\r|\n/).map((line) => `Verification: ${line}`).join('\n'));
    process.exitCode = 1;
  }
}
