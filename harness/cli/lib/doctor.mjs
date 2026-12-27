import { spawnSync } from 'node:child_process';
import { accessSync, constants, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { artLines } from '../../tools/assets.mjs';
import { engineInventory, reportEngines } from './doctor-engines.mjs';
import { describeImageHost, isModelHost } from './review-host.mjs';
import { loadPackage, UsageError } from '../../core/runtime.mjs';
import { HOSTS, hostCommands } from './hosts.mjs';
import { hostLogin } from './session.mjs';
import { inspectInstallIntegrity } from './install-integrity.mjs';

const REPO = fileURLToPath(new URL('../../../', import.meta.url));

function readableFile(file) {
  try {
    accessSync(file, constants.R_OK);
    return statSync(file).isFile();
  } catch {
    return false;
  }
}

// Hosts that need copied skills drop a skill whose real path leaves its skill folder, so links do not count.
function insideRoot(root, file) {
  try {
    const inside = path.relative(realpathSync(root), realpathSync(file));
    return !inside.startsWith('..') && !path.isAbsolute(inside);
  } catch {
    return false;
  }
}

function checkSkills(names, root, { contained = false } = {}) {
  const usable = (name) => {
    const file = path.join(root, name, 'SKILL.md');
    return readableFile(file) && (!contained || insideRoot(root, file));
  };
  const missing = names.filter((name) => !usable(name));
  return { ok: names.length > 0 && !missing.length, found: names.length - missing.length, missing, root, contained,
    hasStart: usable('ga-start') };
}

function probe(bin, args, cwd, env) {
  return spawnSync(bin, args, {
    cwd,
    env: { ...process.env, ...env },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 10000,
  });
}

function checkHost(bin, cwd, env) {
  const result = probe(bin, ['--version'], cwd, env);
  const output = [result.stdout, result.stderr].filter(Boolean).join('\n');
  const version = output.match(/(?:^|[^\d.])(\d+\.\d+\.\d+(?:[-+][\w.-]+)?)\b/)?.[1] ?? null;
  const responds = result.status === 0;
  return { installed: result.error?.code !== 'ENOENT', responds, version: responds ? version : null, login: 'unknown' };
}

function checkLocalPackage(cwd) {
  const expected = path.join(realpathSync(cwd), 'node_modules', 'game-anything');
  const actual = realpathSync(REPO);
  return { ok: actual === expected, expected, actual };
}

function checkReviewer(entry, cli) {
  const result = (status, reason, fix) => ({ ok: status === 'PASS', status, reason, ...(fix && { fix }) });
  if (!entry.review) return result('NOT_APPLICABLE', 'This host uses manual review.');
  if (!cli.responds) {
    const install = entry.installHint ?? `the ${entry.cli[0]} CLI on PATH`;
    return result('FAIL', cli.installed ? 'CLI version probe failed.' : 'CLI unavailable.',
      `Check or install ${install}, or use a fresh manual review session.`);
  }
  if (entry.login && cli.login !== 'logged-in') {
    return result('FAIL', `CLI login: ${cli.login}.`, `Check sign-in with \`${entry.login}\` and rerun doctor.`);
  }
  return result('PASS', entry.loginNote ?? 'CLI responds and login is confirmed.');
}

async function checkBrowser(manifest) {
  const { launchBrowser } = await import('../../core/runtime.mjs');
  const { browser, ...launch } = await launchBrowser(undefined, { manifest });
  if (!browser) return { ok: false, ...launch, error: launch.message };
  try {
    return { ok: true, ...launch, version: browser.version() };
  } finally {
    await browser.close();
  }
}

/** Inspect, for each host, the skills it can load and its instructions file in a workspace. */
export function skillInventory(cwd) {
  const source = path.join(REPO, 'integrations/skills');
  const names = readdirSync(source).filter((name) => readableFile(path.join(source, name, 'SKILL.md'))).sort();
  const skills = {};
  for (const entry of HOSTS) {
    const root = path.join(cwd, entry.skills);
    const skill = skills[entry.id] = checkSkills(names, root, { contained: Boolean(entry.ignoresLinks) });
    const instructions = path.join(cwd, entry.instructions);
    const readable = readableFile(instructions);
    const importsShared = readable && entry.importLine && readFileSync(instructions, 'utf8').trim() === entry.importLine;
    skill.instructions = { file: entry.instructions, ok: readable && (!importsShared || readableFile(path.join(cwd, 'AGENTS.md'))) };
    skill.workingEntry = skill.hasStart && skill.instructions.ok;
  }
  return { source: { path: source, count: names.length }, skills };
}

export async function doctor({ cwd = process.cwd(), pkg, host, requireBrowser = false, requireCliReviewer = false, log = console.log } = {}) {
  const version = process.versions.node;
  const [major, minor] = version.split('.').map(Number);
  const node = { ok: major > 20 || (major === 20 && minor >= 10), version };
  const { source, skills } = skillInventory(cwd);
  if (host && !Object.hasOwn(skills, host)) throw new UsageError(`Unknown --host ${host}`);
  if (requireCliReviewer && !host) throw new UsageError('--require-cli-reviewer needs --host');
  const localPackage = checkLocalPackage(cwd);
  const installIntegrity = inspectInstallIntegrity(REPO);
  let manifest = null;
  if (pkg) {
    try {
      manifest = loadPackage(pkg).manifest;
    } catch (error) {
      if (!(error instanceof UsageError || error instanceof SyntaxError)) throw error;
      throw new UsageError(`${error.message}\nPackage browser probe: NOT RUN. Fix ga.json and retry. ` +
        'To check only the host browser first, run `ga doctor --require-browser` from the workspace outside the game directory.');
    }
  }
  const setupChecks = Promise.all([checkBrowser(manifest), artLines()]);
  const hosts = {};
  for (const entry of HOSTS) {
    for (const bin of hostCommands(entry)) {
      hosts[entry.id] = checkHost(bin, cwd, entry.cliEnv);
      if (hosts[entry.id].installed) break;
    }
    if (entry.login && hosts[entry.id].responds) hosts[entry.id].login = hostLogin(entry.id, cwd);
    hosts[entry.id].reviewer = checkReviewer(entry, hosts[entry.id]);
  }
  const [browser, art] = await setupChecks;

  log(`Node.js: ${version}${node.ok ? '' : ' (upgrade to Node.js 20.10 or newer)'}`);
  const { channel } = browser;
  const browserName = { chromium: 'Chromium', firefox: 'Firefox', webkit: 'WebKit' }[browser.engine] ?? browser.engine;
  log(`Headless runtime: ${node.ok ? 'PASS' : 'FAIL'}`);
  log(`Local package: ${localPackage.ok ? 'PASS' : 'FAIL'} (running ${localPackage.actual}; expected ${localPackage.expected})`);
  if (!localPackage.ok) log('  For a workspace install, run the installer in this workspace and recheck npx --no-install ga where.');
  log(`Installation integrity: ${installIntegrity.status.toUpperCase()} (${installIntegrity.summary})`);
  for (const { path: file, kind } of installIntegrity.changed) log(`  ${kind}: ${file}`);
  if (manifest) log(`Package browser probe: ${manifest.id} (${manifest.engine ?? 'plain'})`);
  log(`Browser: ${browser.ok ? 'PASS' : 'FAIL'} (Playwright ${browserName}${channel ? ` (${channel})` : ''})`);
  log(`  ${browser.ok ? browser.version : browser.error}`);
  log(`Repository skills: ${source.count} (${source.path})`);
  const modelHosts = Object.fromEntries(Object.entries(hosts).filter(([host]) => isModelHost(host))
    .map(([host, status]) => [host, { configured: status.installed, available: status.installed && status.login !== 'logged-out' }]));
  const command = describeImageHost('command');
  modelHosts.command = { configured: command.ok, available: null, ...(command.why && { why: command.why }) };
  log('Model hosts: ' + Object.entries(modelHosts).map(([host, status]) =>
    `${host} (${status.configured ? 'configured' : 'not configured'})`).join(', '));
  log('Model host override: command:<argv> reads the prompt on stdin and emits JSON on stdout.');
  for (const entry of host ? HOSTS.filter((entry) => entry.id === host) : HOSTS) {
    const host = entry.id;
    const status = hosts[host];
    const login = entry.loginNote && status.installed ? 'unknown (no read-only CLI login status)' : status.login;
    log(`${host}: ${status.version ?? (status.responds ? 'CLI responds' : status.installed ? 'version check failed' : 'not installed')}; login ${login}`);
    const [first, ...others] = entry.cli.filter((bin) => !/[$/]/.test(bin));
    const commands = others.length ? `${first} (or ${others.join(' or ')})` : first;
    if (!status.installed) log(`  Fix: install ${entry.installHint ?? `the ${commands} CLI on PATH`} if you use this host.`);
    if (status.login === 'logged-out') log(`  Fix: run ${entry.login} if you use this host.`);
    if (entry.loginNote && status.version) log(`  ${entry.loginNote}`);
    const discovery = skills[host];
    log(`  Skill files: ${discovery.ok ? 'PASS' : 'FAIL'} (${discovery.found}/${source.count}, ${discovery.root})`);
    if (!discovery.ok) {
      log(`  Missing: ${discovery.missing.join(', ') || 'source skills'}`);
      if (discovery.contained) log(`  ${entry.name} ignores linked skills; it needs copies inside the skill folder.`);
    }
    log(`  Desktop entry files: ${discovery.workingEntry ? 'PASS' : 'FAIL'} (ga-start ${discovery.hasStart ? 'readable' : 'missing'}, ${discovery.instructions.file} ${discovery.instructions.ok ? 'readable' : 'missing or incomplete'})`);
    if (!discovery.ok || !discovery.instructions.ok) {
      log(localPackage.ok ? '  Fix: run bash node_modules/game-anything/scripts/install.sh .'
        : '  Fix: run the workspace installer from a source checkout.');
    }
    const { reviewer } = status;
    log(`  Automated CLI reviewer: ${reviewer.status} (${reviewer.reason})`);
    if (reviewer.fix) log(`  Fix: ${reviewer.fix}`);
  }

  for (const line of ['code', 'open']) {
    const status = art[line];
    log(`Art ${line}: ${status.ok ? 'available' : 'unavailable'} (${status.why})`);
  }
  log(`Art gen CLI: ${art.gen.cli.why}`);
  log(`Art gen host tools: ${art.gen.host.status} (${art.gen.host.why})`);
  if (!art.open.ok) log('  Fix for open art: check access to the configured open-asset catalogue, or use another art line.');

  const engines = engineInventory({ cwd });
  reportEngines(engines, log);
  const ok = node.ok && installIntegrity.status !== 'modified' && (!requireBrowser || browser.ok) && (!host || skills[host].workingEntry) &&
    (!requireCliReviewer || hosts[host].reviewer.ok);
  return { ok, headless: { ok: node.ok }, localPackage, installIntegrity, browser, node,
    ...(browser.engine === 'chromium' && { chromium: browser }), source, skills, hosts, modelHosts, art, engines };
}
