import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { input } from '../../evaluation/suites.mjs';
import { loadPackage, openBrowser, serve } from '../../core/runtime.mjs';

let browser;
before(async () => { browser = await openBrowser(); });
after(async () => browser?.close());

// The canal fixture gains an idle "wait" action. `idle` is its legalActions() entry and
// `driver` is the game code that takes it without a visible control.
async function run(t, { idle, driver = '', button = false, platforms }) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'ga-input-idle-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  cpSync(new URL('./fixtures/firstlook-clear/', import.meta.url), root, { recursive: true });
  if (platforms) {
    const manifest = path.join(root, 'ga.json');
    writeFileSync(manifest, JSON.stringify({ ...JSON.parse(readFileSync(manifest, 'utf8')), platforms }));
  }
  const entry = path.join(root, 'game', 'index.html');
  const source = readFileSync(entry, 'utf8')
    .replace("const legal = () => beat < 2 ? [{ id: beat ? 'move-boat' : 'raise-gate' }] : [];",
      `let ticks = 0;\n  const legal = () => beat < 2 ? [{ id: beat ? 'move-boat' : 'raise-gate' }, ${idle}] : [];`)
    .replace("if (legal().some(({ id }) => id === (action.id ?? action))) { beat++; render(); }",
      "const id = action.id ?? action;\n    if (id === 'wait') ticks++;\n    else if (legal().some((item) => item.id === id)) { beat++; render(); }")
    .replace('state: () => ({ beat }),', 'state: () => ({ beat, ticks }),')
    .replace('  render();\n</script>', `  render();\n${driver}\n</script>`)
    .replace('<p id="message" hidden></p>', button ? '<p id="message" hidden></p>\n  <button data-ga-action="wait" style="position:absolute;right:20px;bottom:20px">Wait</button>' : '<p id="message" hidden></p>');
  writeFileSync(entry, source);
  const server = await serve(root);
  try {
    const result = await input({ pkg: loadPackage(root), browser, base: server.base });
    t.diagnostic(`${result.status} ${result.summary}`);
    return result;
  } finally { await server.close(); }
}

const spaceWaits = "addEventListener('keydown', (event) => { if (event.key === ' ') window.__GA__.step('wait'); });";

test('a visible wait control still passes without any declaration', async (t) => {
  const result = await run(t, { idle: "{ id: 'wait', idle: true }", button: true });
  assert.equal(result.status, 'PASS', result.summary);
  assert.match(result.summary, /actions clickable/);
});

test('fresh tablet taps change state in both orientations and a keyboard-only opening fails', async (t) => {
  const options = { idle: "{ id: 'wait', idle: true }", button: true, platforms: ['desktop', 'tablet'] };
  const good = await run(t, options);
  assert.equal(good.status, 'PASS', good.summary);
  assert.deepEqual(Object.values(good.details.profiles).map(({ viewport }) => [viewport.width, viewport.height]), [[820, 1180], [1180, 820]]);
  const bad = await run(t, { ...options, driver: `
    if (navigator.maxTouchPoints) addEventListener('click', (event) => {
      if (event.target.closest('[data-ga-action]')) event.stopImmediatePropagation();
    }, true);
  ` });
  assert.equal(bad.status, 'FAIL');
  assert.match(bad.summary, /touch 820×1180: .* did not change the state/);
});

test('an idle action without a control or a declaration fails', async (t) => {
  const result = await run(t, { idle: "{ id: 'wait', idle: true }", driver: spaceWaits });
  assert.equal(result.status, 'FAIL');
  assert.match(result.summary, /actions with no clickable element: wait/);
});

test('a declared key drives the idle action without a visible button', async (t) => {
  const result = await run(t, { idle: "{ id: 'wait', idle: true, input: { kind: 'key', key: 'Space' } }", driver: spaceWaits });
  assert.equal(result.status, 'PASS', result.summary);
  assert.match(result.summary, /idle "wait" by key input/);
  assert.deepEqual(result.details.missing, []);
});

test('a declared key the game ignores fails', async (t) => {
  const result = await run(t, { idle: "{ id: 'wait', idle: true, input: { kind: 'key', key: 'Enter' } }", driver: spaceWaits });
  assert.equal(result.status, 'FAIL');
  assert.match(result.summary, /idle action "wait" declares key input, but it did not change the state/);
});

test('a declared clock drives the idle action, and a stopped clock fails', async (t) => {
  const clock = "setInterval(() => window.__GA__.step('wait'), 400);";
  const ticking = await run(t, { idle: "{ id: 'wait', idle: true, input: { kind: 'time', everyMs: 400 } }", driver: clock });
  assert.equal(ticking.status, 'PASS', ticking.summary);
  const stopped = await run(t, { idle: "{ id: 'wait', idle: true, input: { kind: 'time', everyMs: 400 } }" });
  assert.equal(stopped.status, 'FAIL');
  assert.match(stopped.summary, /declares time input, but it did not change the state/);
});

test('an invalid idle declaration fails', async (t) => {
  for (const declared of ["{ kind: 'time', everyMs: 60000 }", "{ kind: 'swipe' }"]) {
    const result = await run(t, { idle: `{ id: 'wait', idle: true, input: ${declared} }`, driver: spaceWaits });
    assert.equal(result.status, 'FAIL');
    assert.match(result.summary, /invalid input declaration/);
  }
});
