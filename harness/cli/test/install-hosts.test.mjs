import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { cp, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { runTool } from '../../../scripts/run-tool.mjs';
import { HOSTS } from '../lib/hosts.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const notes = 'integrations/HOSTS.md';

const read = (dir, file) => readFile(path.join(dir, file), 'utf8');
const readJSON = async (dir, file) => JSON.parse(await read(dir, file));

async function temp(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'ga install '));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

test('source installation guides agree with the verified Node.js minimum', async () => {
  const { engines } = await readJSON(root, 'package.json');
  assert.equal(engines.node, '>=20.10.0');
  for (const file of ['README.md', 'README_zh.md', 'README_tr.md', 'README_pt-BR.md', 'README_ko.md', 'README_ckb.md', 'README_kmr.md', 'CONTRIBUTING.md', notes]) {
    const doc = await read(root, file);
    assert.match(doc, /Node\.js 20\.10\b/, file);
    assert.doesNotMatch(doc, /Node\.js 20\.9\b/, file);
  }
});

function install(workspace, ...args) {
  return execFileSync('bash', ['scripts/install.sh', workspace, ...args], {
    cwd: root, encoding: 'utf8', timeout: 120_000, env: { ...process.env, GA_SKIP_BROWSER: '1' },
  });
}

// Some hosts (nanobot) resolve each SKILL.md and drop it when the real path leaves the skill folder.
async function insideFolder(folder, file) {
  const inside = path.relative(await realpath(folder), await realpath(file));
  return !inside.startsWith('..') && !path.isAbsolute(inside);
}

test('one install serves every host from the packed package', async (t) => {
  const workspace = await temp(t);
  const output = install(workspace);
  assert.match(output, /^installed: package, workspace instructions and skill setup/m);
  assert.match(output, /^browser: download skipped.*ga doctor --require-browser/m);
  assert.doesNotMatch(output, /^ready:/m);
  const pkg = path.join(workspace, 'node_modules/game-anything');
  assert.equal((await lstat(pkg)).isSymbolicLink(), false);
  const skills = (await readdir(path.join(pkg,'integrations/skills'))).sort();
  for (const host of HOSTS) {
    const folder = path.join(workspace, host.skills);
    assert.deepEqual((await readdir(folder)).sort(),skills);
    for (const name of skills) {
      assert.equal((await lstat(path.join(folder, name))).isSymbolicLink(), false, `${host.id} ${name}`);
      const file = path.join(folder, name, 'SKILL.md');
      if (await lstat(file).catch(() => null)) {
        assert.ok(await insideFolder(folder, file), `${host.id} ${name}`);
        assert.match(await read(folder, `${name}/SKILL.md`), new RegExp(`^---\\nname: ${name}\\n`), name);
      }
    }
    const instructions = await read(workspace, host.instructions);
    if (host.importLine) assert.equal(instructions, `${host.importLine}\n`, host.id);
    else assert.equal(instructions, await read(pkg, 'integrations/instructions.md'), host.id);
  }
  const prompt = await read(workspace, 'AGENTS.md');
  assert.doesNotMatch(prompt,/ga (start|next|verify)|fresh_player/);
  const start = await read(workspace, '.agents/skills/ga-start/SKILL.md');
  assert.ok(start.includes('../ga-game-design/SKILL.md'));
  assert.match(await read(workspace,'.codex/config.toml'),/mcp_servers.game_anything/);
  assert.equal((await readJSON(workspace,'.mcp.json')).mcpServers.game_anything.args.at(-1),'creation-host');

  const workflow = await read(pkg, 'integrations/skills/game-anything/workflow.md');
  assert.match(workflow, /ga checkpoint <dir> style/);
  assert.match(workflow, /ga checkpoint <dir> greybox/);
  assert.match(await read(pkg, notes), /--host manual/);
  const guided = await read(pkg, 'integrations/skills/ga-start/guided.md');
  const check = guided.match(/## 1\.[\s\S]*?```sh\n([\s\S]*?)\n```/)[1];
  const nested = path.join(workspace, 'nested project');
  await mkdir(nested);
  const run = (cwd, ...args) => spawnSync('bash', args, { cwd, encoding: 'utf8' });
  assert.equal(run(workspace, '-c', check).status, 0);
  const where = runTool('npx', ['--no-install', 'ga', 'where'], { cwd: nested, encoding: 'utf8' });
  assert.equal(await realpath(where.trim()), await realpath(pkg), 'npx can find the parent CLI');
  assert.equal(run(nested, '-c', check).status, 1, 'the same CLI is not local to the nested project');

  const doctor = (cwd) => JSON.parse(runTool('npx', ['--no-install', 'ga', 'doctor', '--json'],
    { cwd, encoding: 'utf8', timeout: 120_000 }));
  const installed = doctor(workspace);
  assert.deepEqual(installed.localPackage, { ok: true, expected: await realpath(pkg), actual: await realpath(pkg) });
  const inherited = doctor(nested);
  assert.equal(inherited.localPackage.ok, false);
  assert.equal(inherited.localPackage.actual, await realpath(pkg));
  assert.equal(inherited.localPackage.expected, path.join(await realpath(nested), 'node_modules/game-anything'));

  const fixture = path.join(workspace, 'review game');
  await cp(path.join(root, 'harness/cli/test/fixtures/env-market'), fixture, { recursive: true });
  const out = runTool('npx', ['--no', 'ga', 'session', 'review', fixture,
    '--host', 'manual', '--builder', 'install-smoke-builder'], { cwd: workspace, encoding: 'utf8' });
  const ticket = out.match(/^ticket:\s+(.+)$/m)?.[1];
  assert.ok(ticket, out);
  assert.equal((await readJSON(path.dirname(ticket), path.basename(ticket))).builder, 'install-smoke-builder');

  const copy = '.claude/skills/ga-start/SKILL.md';
  const fresh = await read(workspace, copy);
  await writeFile(path.join(workspace, copy), 'stale copy\n');
  install(workspace);
  assert.equal(await read(workspace, copy), fresh, 'reinstall refreshes its own copies');

  const shim = path.join(workspace, 'bin');
  await mkdir(shim);
  await writeFile(path.join(shim, 'npx'), '#!/bin/sh\n[ "$*" = "--no-install playwright install chromium" ] || exit 2\nexit "$GA_TEST_BROWSER_EXIT"\n', { mode: 0o755 });
  for (const downloadExit of [0, 9]) {
    const attempt = spawnSync('bash', [path.join(pkg, 'scripts/install.sh'), workspace], {
      cwd: workspace, encoding: 'utf8',
      env: { ...process.env, PATH: shim + path.delimiter + process.env.PATH, GA_SKIP_BROWSER: '', GA_TEST_BROWSER_EXIT: String(downloadExit) },
    });
    assert.equal(attempt.status, 0, attempt.stderr);
    assert.match(attempt.stdout, /^installed: package, workspace instructions and skill setup/m);
    assert.doesNotMatch(attempt.stdout, /^ready:/m);
    if (downloadExit === 0) assert.match(attempt.stdout, /^browser: Chromium installed\./m);
    else {
      assert.doesNotMatch(attempt.stdout, /^browser: Chromium installed\./m);
      assert.match(attempt.stderr, /^browser: Chromium download failed.*\n.*npx --no-install playwright install chromium/m);
    }
  }

  const guides = await Promise.all(['README.md', 'README_zh.md'].map((file) => read(root, file)));
  const samples = guides.map((guide) => guide.match(/npx --no-install ga init first-game \\\n[^`]*?--template [a-z-]+/)[0].replace(/\\\n\s*/g, ''));
  assert.equal(samples[0], samples[1]);
  assert.ok(guides.every((guide) => guide.includes('npx --no-install ga serve first-game')));
  assert.equal(run(workspace, '-c', samples[0]).status, 0);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const launcher = path.join(pkg, 'harness/cli/ga.mjs');
  const preview = async () => {
    const child = spawn(process.execPath, [launcher, 'serve', 'first-game'], { cwd: workspace, stdio: ['ignore', 'pipe', 'pipe'] });
    const exit = once(child, 'exit');
    const stop = async () => { if (child.exitCode === null && child.signalCode === null) child.kill(); await exit; };
    t.after(stop);
    const lines = createInterface({ input: child.stdout });
    const url = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Installed demo did not print its preview URL')), 15000);
      lines.once('line', (line) => { clearTimeout(timer); resolve(line); });
      exit.then(([code]) => { clearTimeout(timer); reject(new Error(`Installed demo exited ${code}`)); });
    });
    return { url, stop };
  };
  const first = await preview();
  for (const [i, locale, label] of [[0, 'en', 'Start'], [1, 'zh-CN', '开始']]) {
    assert.ok(guides[i].includes(`?lang=${locale}`));
    await page.goto(`${first.url}?lang=${locale}`);
    await page.waitForFunction((lang) => document.documentElement.lang === lang && !!document.querySelector('#start')?.textContent, locale);
    assert.equal((await page.locator('#start').textContent()).trim(), label);
  }
  await page.locator('#start').tap();
  await page.waitForFunction(() => document.documentElement.dataset.gaState === 'playing');
  await first.stop();
  const reopened = await preview();
  assert.equal(reopened.url, first.url);
  await page.goto(`${reopened.url}?lang=en`);
  await page.waitForFunction(() => document.documentElement.lang === 'en');
});

test('the installer replaces its own earlier links with copies', async (t) => {
  const workspace = await temp(t);
  const folder = path.join(workspace, '.agents/skills');
  install(workspace);
  const pkgSkill = path.join(workspace, 'node_modules/game-anything/integrations/skills/ga-start');
  await rm(path.join(folder, 'ga-start'), { recursive: true });
  await symlink(path.relative(folder, pkgSkill), path.join(folder, 'ga-start'), 'dir');
  install(workspace);
  assert.equal((await lstat(path.join(folder, 'ga-start'))).isSymbolicLink(), false);
});

test('skill installation rejects mode-specific catalogs', async t => {
  const workspace = await temp(t);
  for (const mode of ['native','guided']) {
    const old = spawnSync('bash',['scripts/install.sh',workspace,'--mode',mode],{cwd:root,encoding:'utf8'});
    assert.equal(old.status,2);
    assert.match(old.stderr,/usage:/);
  }
});

test('the installer takes no host flag', () => {
  const run = spawnSync('bash', ['scripts/install.sh', path.join(os.tmpdir(), 'ga-unused'), '--codex'], { cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 2);
  assert.match(run.stderr, /installs for every supported coding agent/);
});

test('preserves instructions and skill paths owned by the workspace', async (t) => {
  const workspace = await temp(t);
  const instructions = 'Existing workspace instructions\n';
  const localSkill = path.join(workspace, '.claude/skills/ga-start');
  await mkdir(localSkill, { recursive: true });
  await writeFile(path.join(localSkill, 'SKILL.md'), instructions);
  await writeFile(path.join(workspace, 'AGENTS.md'), instructions);
  await writeFile(path.join(workspace, 'CLAUDE.md'), instructions);
  const external = await temp(t);
  await mkdir(path.join(workspace, '.codebuddy'));
  await symlink(external, path.join(workspace, '.codebuddy/skills'));

  const result = install(workspace);
  assert.match(result, /kept existing skill: .*ga-start/);
  assert.match(result, /kept existing skill directory: .*\.codebuddy/);
  assert.equal(await read(workspace, 'AGENTS.md'), instructions);
  assert.equal(await read(workspace, 'CLAUDE.md'), instructions);
  assert.equal(await read(localSkill, 'SKILL.md'), instructions);
  assert.deepEqual(await readdir(external), []);
});
