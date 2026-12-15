import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { skillInventory } from '../lib/doctor.mjs';
import { HOSTS } from '../lib/hosts.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));

for (const host of HOSTS) {
  test(`doctor finds ${host.name}'s skills and instructions file`, (t) => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'ga-doctor-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const cwd = path.join(root, 'workspace');
    const before = skillInventory(cwd).skills[host.id];
    assert.deepEqual(before.instructions, { file: host.instructions, ok: false });
    assert.equal(before.found, 0);

    const dest = path.join(cwd, host.skills);
    mkdirSync(dest, { recursive: true });
    for (const skill of readdirSync(path.join(repo, 'modes/guided/skills'), { withFileTypes: true })) {
      if (skill.isDirectory()) cpSync(path.join(repo, 'modes/guided/skills', skill.name), path.join(dest, skill.name), { recursive: true });
    }
    const withoutInstructions = skillInventory(cwd);
    assert.equal(withoutInstructions.skills[host.id].ok, true);
    assert.equal(withoutInstructions.skills[host.id].workingEntry, false);

    if (host.importLine) {
      writeFileSync(path.join(cwd, host.instructions), host.importLine + '\n');
      assert.equal(skillInventory(cwd).skills[host.id].workingEntry, false, 'the stock stub needs its shared instructions');
      writeFileSync(path.join(cwd, 'AGENTS.md'), 'shared fixture\n');
      assert.equal(skillInventory(cwd).skills[host.id].workingEntry, true);
    }
    writeFileSync(path.join(cwd, host.instructions), 'fixture\n');
    const after = skillInventory(cwd);
    assert.equal(after.skills[host.id].workingEntry, true);
    assert.equal(after.skills[host.id].found, after.source.count);
    assert.deepEqual(after.source, withoutInstructions.source);
  });
}

test('doctor counts nanobot skills only when they are copies inside the skill folder', (t) => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'ga-doctor-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const cwd = path.join(root, 'workspace');
  const dest = path.join(cwd, '.agents/skills');
  mkdirSync(dest, { recursive: true });
  const names = readdirSync(path.join(repo, 'modes/guided/skills'), { withFileTypes: true }).filter((skill) => skill.isDirectory()).map((skill) => skill.name);
  for (const name of names) symlinkSync(path.join(repo, 'modes/guided/skills', name), path.join(dest, name), 'dir');
  const linked = skillInventory(cwd);
  assert.equal(linked.skills.codex.ok, true);
  assert.equal(linked.skills.nanobot.found, 0);
  assert.equal(linked.skills.nanobot.workingEntry, false);

  for (const name of names) {
    rmSync(path.join(dest, name));
    cpSync(path.join(repo, 'modes/guided/skills', name), path.join(dest, name), { recursive: true });
  }
  writeFileSync(path.join(cwd, 'AGENTS.md'), 'fixture\n');
  const copied = skillInventory(cwd);
  assert.equal(copied.skills.nanobot.ok, true);
  assert.equal(copied.skills.nanobot.workingEntry, true);
});

test('doctor keeps desktop entry and browser launch separate from automated reviewer readiness', async (t) => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'ga-doctor-review-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const cwd = path.join(root, 'workspace with spaces');
  const bin = path.join(root, 'bin');
  mkdirSync(bin);
  cpSync(path.join(repo, 'modes/guided/skills'), path.join(cwd, '.codebuddy/skills'), { recursive: true });
  writeFileSync(path.join(cwd, 'AGENTS.md'), 'workspace fixture\n');
  const reviewer = path.join(bin, 'workbuddy');
  const env = { ...process.env, PATH: bin, GA_WORKBUDDY_BIN: reviewer, GA_BROWSER_ENGINE: 'chromium', GA_CHROMIUM_CHANNEL: '' };
  const run = (program, extra = {}, args = []) => {
    const result = spawnSync(process.execPath, [...program, ...args], {
      cwd, env: { ...env, ...extra }, encoding: 'utf8', timeout: 120_000,
    });
    assert.ifError(result.error);
    return result;
  };
  const cli = [path.join(repo, 'harness/cli/ga.mjs'), 'doctor', '--host', 'workbuddy'];
  const strict = [...cli, '--require-cli-reviewer', '--json'];
  const absent = run(cli, {}, ['--json']);
  assert.equal(absent.status, 0, absent.stderr);
  const desktop = JSON.parse(absent.stdout);
  assert.equal(desktop.skills.workbuddy.workingEntry, true);
  assert.equal(desktop.hosts.workbuddy.reviewer.status, 'FAIL');
  assert.equal(desktop.hosts.nanobot.reviewer.status, 'NOT_APPLICABLE');
  assert.match(desktop.hosts.workbuddy.reviewer.fix, /manual review/);
  await t.test('strict doctor fails when the automated reviewer is absent', () => {
    const missingReviewer = run(strict);
    assert.equal(missingReviewer.status, 1, missingReviewer.stderr);
    assert.equal(JSON.parse(missingReviewer.stdout).hosts.workbuddy.reviewer.reason, 'CLI unavailable.');
  });

  writeFileSync(reviewer, '#!/bin/sh\n[ "$1" = "--version" ] || exit 2\nprintf "reviewer 1.2.3\\n"\n', { mode: 0o755 });
  await t.test('strict doctor passes with the installed reviewer and browser', () => {
    const available = run(strict);
    assert.equal(available.status, 0, available.stderr);
    const { browser, hosts } = JSON.parse(available.stdout);
    assert.equal(browser.ok, true);
    assert.equal(hosts.workbuddy.reviewer.status, 'PASS');
    assert.equal(hosts.workbuddy.version, '1.2.3');
  });

  const missingBrowser = run(cli, { PLAYWRIGHT_BROWSERS_PATH: path.join(root, 'empty-browser-cache') }, ['--require-browser']);
  assert.equal(missingBrowser.status, 1, missingBrowser.stderr);
  for (const line of [/Local package: FAIL/, /Skill files: PASS/, /Browser: FAIL/,
    /Desktop entry files: PASS/, /Automated CLI reviewer: PASS/, /npx playwright install chromium/]) {
    assert.match(missingBrowser.stdout, line);
  }
});
