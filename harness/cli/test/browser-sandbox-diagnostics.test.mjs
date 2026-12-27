import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { browserLaunchFailure } from '../../core/runtime.mjs';
import { browserProbe } from '../lib/capabilities.mjs';

// Public error strings from T2's workspace/workspace-network doctor logs and
// the earlier real-host trial, turn 01 command output at lines 398 and 1910.
const closed = 'browserType.launch: Target page, context or browser has been closed';
const mach = '[pid=42338][err] [1216/234352.559219:FATAL:base/apple/mach_port_rendezvous_mac.cc:159] Check failed: kr == KERN_SUCCESS. bootstrap_check_in org.chromium.Chromium.MachPortRendezvousServer.42338: Permission denied (1100)';

test('a reported Mach permission denial keeps the gate closed and gives a host recovery', () => {
  const report = browserLaunchFailure(new Error(`${closed}\nBrowser logs:\n${mach}`), 'chromium');
  assert.equal(report.reason, 'launch_failed'); // Existing qualification logic still recognizes it.
  assert.equal(report.gateStatus, 'NOT_RUN');
  assert.equal(report.diagnostic.code, 'mach_permission_denied');
  assert.equal(report.diagnostic.evidence, mach);
  assert.match(report.message, /macOS Mach-port registration was denied/);
  assert.match(report.message, /same ga doctor command in the host terminal/);
  assert.match(report.message, /explicitly authorized local isolated test/);
  assert.doesNotMatch(report.message, /playwright install|--single-process|--no-sandbox/);
});

test('explicit OS and sandbox permission denials are distinct from missing dependencies', () => {
  for (const error of [new Error('sandbox-exec: sandbox_apply: Operation not permitted'),
    new Error('Sandbox: Chromium deny(1) mach-lookup'),
    Object.assign(new Error('browserType.launch: spawn failed'), { code: 'EACCES' })]) {
    const report = browserLaunchFailure(error, 'chromium', 'chrome');
    assert.equal(report.reason, 'launch_failed');
    assert.equal(report.diagnostic.code, 'permission_denied');
    assert.match(report.message, /permission or sandbox denial/);
    assert.doesNotMatch(report.message, /playwright install|disable.*sandbox|--no-sandbox/);
  }
});

test('T2 generic closed-browser errors remain an uncertain cause even with browser sandbox flags', () => {
  const report = browserLaunchFailure(new Error(`${closed}\n<launching> chromium --no-sandbox --headless`), 'chromium');
  assert.equal(report.reason, 'launch_failed');
  assert.equal(report.diagnostic.code, 'possible_host_restriction');
  assert.equal(report.diagnostic.evidence, undefined);
  assert.match(report.message, /crash or host permission restriction is possible/);
  assert.match(report.message, /host terminal to compare/);
  assert.doesNotMatch(report.message, /was denied|reports a permission|playwright install/);
});

test('timeout and absent executables preserve their separate recovery paths', () => {
  const timeout = browserLaunchFailure(Object.assign(new Error('browserType.launch: Timeout 8000ms exceeded'),
    { name: 'TimeoutError' }), 'chromium');
  assert.equal(timeout.reason, 'startup_timeout');
  assert.equal(timeout.diagnostic.code, 'startup_timeout');
  assert.match(timeout.message, /timed out.*checking machine load/);
  assert.doesNotMatch(timeout.message, /playwright install|was denied/);
  for (const channel of [undefined, 'chrome', 'msedge']) {
    const missing = browserLaunchFailure(new Error("browserType.launch: Executable doesn't exist at browser-cache/chrome-headless-shell"), 'chromium', channel);
    assert.equal(missing.reason, 'not_installed');
    assert.equal(missing.diagnostic.code, 'not_installed');
    assert.ok(missing.message.includes(`npx playwright install ${channel ?? 'chromium'}`));
    assert.doesNotMatch(missing.message, /host permission restriction is possible/);
  }
});

test('an unrelated launch error does not prescribe reinstalling or infer a sandbox denial', () => {
  const report = browserLaunchFailure(new Error('browserType.launch: Unsupported chromium channel "example"'), 'chromium', 'example');
  assert.equal(report.reason, 'launch_failed');
  assert.equal(report.diagnostic.code, 'launch_failed');
  assert.match(report.message, /Unsupported chromium channel/);
  assert.match(report.message, /Inspect the browser launch error and configuration/);
  assert.doesNotMatch(report.message, /playwright install|was denied|host permission restriction/);
});

test('capability probing keeps a real dependency failure diagnostic instead of dropping it', { timeout: 20_000 }, (t) => {
  const emptyCache = mkdtempSync(path.join(os.tmpdir(), 'ga-browser-missing-'));
  t.after(() => rmSync(emptyCache, { recursive: true, force: true }));
  const module = new URL('../lib/capabilities.mjs', import.meta.url).href;
  const script = `import { browserProbe } from ${JSON.stringify(module)}; console.log(JSON.stringify(await browserProbe({})));`;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8', timeout: 15_000, env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: emptyCache },
  });
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.available, false);
  assert.equal(report.version, null);
  assert.equal(report.webgl2, false);
  assert.equal(report.reason, 'not_installed');
  assert.equal(report.diagnostic.code, 'not_installed');
  assert.match(report.message, /npx playwright install chromium/);
});

test('a healthy real browser probe remains available without a failure diagnostic', { timeout: 20_000 }, async () => {
  const report = await browserProbe({});
  assert.equal(report.available, true, report.message);
  assert.ok(report.version);
  assert.equal(typeof report.webgl2, 'boolean');
  assert.equal(report.reason, undefined);
  assert.equal(report.diagnostic, undefined);
  assert.equal(report.message, undefined);
});

test('a missing branded Playwright distribution is distinct from a host launch denial', () => {
  const failure = browserLaunchFailure(new Error("browserType.launch: Chromium distribution 'chrome' is not found at /opt/google/chrome/chrome"), 'chromium', 'chrome');
  assert.equal(failure.reason, 'not_installed');
  assert.equal(failure.gateStatus, 'NOT_RUN');
  assert.match(failure.message, /Install Google Chrome/);
});
