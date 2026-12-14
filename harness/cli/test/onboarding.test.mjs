import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { onboarding } from '../../evaluation/suites.mjs';
import { openingEvidence } from '../lib/ux.mjs';
import { loadPackage, openBrowser, serve } from '../../core/runtime.mjs';

let browser;
before(async () => { browser = await openBrowser(); });
after(async () => browser?.close());

async function run(t, edit = (source) => source, inspect) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'ga-onboarding-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  cpSync(new URL('./fixtures/firstlook-clear/', import.meta.url), root, { recursive: true });
  const entry = path.join(root, 'game', 'index.html');
  writeFileSync(entry, edit(readFileSync(entry, 'utf8')));
  const pkg = loadPackage(root);
  const server = await serve(root);
  try {
    const ctx = { pkg, browser, base: server.base };
    const result = await onboarding(ctx);
    if (inspect) await inspect(await openingEvidence(ctx));
    t.diagnostic(`${result.status} ${result.summary}`);
    return result;
  } finally { await server.close(); }
}

const visualTarget = (source) => source
  .replace('<p data-ga-prompt="raise-gate"></p>', '<p data-ga-prompt="raise-gate" hidden></p>')
  .replace('<button data-ga-action="raise-gate"></button>',
    '<button data-ga-action="raise-gate"><svg data-ga-first-cue="raise-gate" aria-hidden="true" viewBox="0 0 48 48"><path fill="gold" d="M24 4 44 29H32v15H16V29H4Z"/></svg></button>')
  .replace('[hidden] {', '[data-ga-first-cue] { position:static;width:48px;height:48px;display:block }\n  [hidden] {')
  .replace("    ['raise', '[data-ga-action=\"raise-gate\"]'],", '   ')
  .replace('  let beat = 0;', `  query('[data-ga-action="raise-gate"]').setAttribute('aria-label', words.raise);
  let beat = 0;`);

test('localized visual hit target accepts a real phone tap and stays inactive in the control timeline', async (t) => {
  const result = await run(t, visualTarget, ({ locales }) => {
    for (const { profiles } of locales) {
      const phone = profiles.find(({ platform }) => platform === 'phone');
      assert.equal(phone.acted.input, 'tap');
      assert.equal(phone.acted.cueRoute.kind, 'target');
      assert.ok(phone.acted.cueRoute.pixels >= 8);
      assert.equal(phone.acted.confirmed.key, 'raise-gate');
      assert.ok(phone.idle.samples.every(({ confirmations }) => confirmations.length === 0));
    }
  });
  assert.equal(result.status, 'PASS', result.summary);
});

test('a desktop response cannot stand in for a swallowed touch action', async (t) => {
  const result = await run(t, (source) => visualTarget(source).replace("  document.addEventListener('click',",
    "  document.addEventListener('touchstart', (event) => event.preventDefault(), { passive:false });\n  document.addEventListener('click',"));
  assert.equal(result.status, 'FAIL');
  assert.match(result.summary, /tap "raise-gate" must change game state.*\(phone\)/);
});

test('unrelated ambient animation and an untranslated accessible name cannot witness a visual target', async (t) => {
  const ambient = await run(t, (source) => visualTarget(source)
    .replace('fill="gold"', 'fill="transparent"')
    .replace('  let beat = 0;', "  query('#boat').animate([{opacity:1},{opacity:.4}], {duration:320,iterations:Infinity});\n  let beat = 0;"));
  assert.equal(ambient.status, 'FAIL');
  assert.match(ambient.summary, /visible first-action mark/);
  const unnamed = await run(t, (source) => visualTarget(source).replace("setAttribute('aria-label', words.raise)", "setAttribute('aria-label', 'Raise the gate')"));
  assert.equal(unnamed.status, 'FAIL');
  assert.match(unnamed.summary, /^zh-CN: .*named hit target/);
});

test('onboarding measures visible localized goal, anchored prompt, real click and next step', async (t) => {
  const result = await run(t);
  assert.equal(result.status, 'PASS');
  for (const row of result.details.firstMinute) {
    assert.ok(row.goals[0]?.text);
    assert.equal(row.prompts[0]?.nearAction, true);
    assert.equal(row.confirmed?.key, 'raise-gate');
    assert.equal(row.next?.key, 'move-boat');
    assert.ok(row.confirmed.ms <= row.next.ms && row.next.ms <= 60000);
  }
});

test('an English-only goal fails the bilingual onboarding check', async (t) => {
  const result = await run(t, (source) => source.replace('  let beat = 0;',
    "  if (lang === 'zh-CN') query('[data-ga-goal]').style.opacity = '0';\n  let beat = 0;"));
  assert.equal(result.status, 'FAIL');
  assert.match(result.summary, /zh-CN: show an explicit goal line/);
  assert.deepEqual(result.details.problems, [result.summary]);
});

test('a prompt away from its action fails even when the button is clickable', async (t) => {
  const result = await run(t, (source) => source.replace('  [hidden]',
    '  #first p { position: absolute; top: -260px; }\n  [hidden]'));
  assert.equal(result.status, 'FAIL');
  assert.match(result.summary, /one visible prompt/);
});

test('automatic progress is not accepted as a response to the first click', async (t) => {
  const result = await run(t, (source) => source.replace('  render();\n</script>',
    "  render();\n  setTimeout(() => step('raise-gate'), 500);\n</script>"));
  assert.equal(result.status, 'FAIL');
  assert.match(result.summary, /must follow the player action/);
});

// Drop the second prompt; its copy stays in the page, unmarked and hidden.
const noPrompt = (source) => source.replace('<p data-ga-prompt="move-boat"></p>', '<p data-old-prompt="move-boat" hidden></p>')
  .replace(`['movePrompt', '[data-ga-prompt="move-boat"]']`, `['movePrompt', '[data-old-prompt="move-boat"]']`);
// The follow-up cue may name the next goal instead of the one next click.
const goalCue = (source) => noPrompt(source)
  .replace("    if (beat === 1) message.dataset.gaConfirmed = 'raise-gate';",
    "    query('[data-ga-goal]').textContent = beat === 1 ? words.moveGoal : words.goal;\n" +
    "    if (beat === 1) message.dataset.gaConfirmed = 'raise-gate';")
  .replace("const words = await (await fetch(`i18n/${lang}.json`)).json();",
    "const words = await (await fetch(`i18n/${lang}.json`)).json();\n" +
    "  words.moveGoal = lang === 'en' ? 'Now get the boat through the open gate.' : '现在让货船开过打开的水闸。';");

test('a new goal line is accepted as the follow-up cue', async (t) => {
  const result = await run(t, goalCue);
  assert.equal(result.status, 'PASS', result.summary);
  for (const row of result.details.firstMinute) {
    assert.equal(row.next?.cue, 'goal');
    assert.ok(row.confirmed.ms <= row.next.ms);
  }
});

test('no follow-up cue at all fails', async (t) => {
  const result = await run(t, noPrompt);
  assert.equal(result.status, 'FAIL');
  assert.match(result.summary, /replace the first prompt with a next cue/);
});

test('a goal line that changes without the player fails', async (t) => {
  const result = await run(t, (source) => goalCue(source).replace('  render();\n</script>',
    "  render();\n  setTimeout(() => { query('[data-ga-goal]').textContent = words.moveGoal; }, 300);\n</script>"));
  assert.equal(result.status, 'FAIL');
  assert.match(result.summary, /must follow the player action/);
});

test('a prompt may point at an action type instead of one action', async (t) => {
  const result = await run(t, (source) => source
    .replace('<p data-ga-prompt="move-boat"></p>', '<p data-ga-prompt="move"></p>')
    .replace("['movePrompt', '[data-ga-prompt=\"move-boat\"]']", "['movePrompt', '[data-ga-prompt=\"move\"]']")
    .replace("[{ id: beat ? 'move-boat' : 'raise-gate' }]", "[beat ? { id: 'move-boat', type: 'move' } : { id: 'raise-gate' }]"));
  assert.equal(result.status, 'PASS', result.summary);
  for (const row of result.details.firstMinute) assert.equal(row.next?.key, 'move');
});

test('an opening prompt may identify a legal action family, but an unrelated marker fails', async (t) => {
  const family = (source, marker) => source.replaceAll('data-ga-prompt="raise-gate"', `data-ga-prompt="${marker}"`)
    .replace("[{ id: beat ? 'move-boat' : 'raise-gate' }]", "[beat ? { id: 'move-boat' } : { id: 'raise-gate', type: 'lift' }]");
  const good = await run(t, (source) => family(source, 'lift'));
  assert.equal(good.status, 'PASS', good.summary);
  const bad = await run(t, (source) => family(source, 'drain'));
  assert.equal(bad.status, 'FAIL');
  assert.match(bad.summary, /one visible prompt/);
});

// Opening choices count kinds of action, not targets; the idle action is not a kind.
const opening = (extra) => (source) => source.replace("[{ id: beat ? 'move-boat' : 'raise-gate' }]",
  `[{ id: beat ? 'move-boat' : 'raise-gate' }, ...(beat ? [] : [${extra}]), { id: 'wait', idle: true }]`);

test('many targets of one verb are one kind of opening action', async (t) => {
  const probes = Array.from({ length: 6 }, (_, i) => `{ id: 'probe-${i + 1}' }`).join(', ');
  const result = await run(t, opening(probes));
  assert.equal(result.status, 'PASS', result.summary);
  assert.deepEqual(result.details.types, ['raise-gate', 'probe']);
  assert.equal(result.details.n, 8);
});

test('five kinds of opening action fail', async (t) => {
  const result = await run(t, opening("{ id: 'dig' }, { id: 'fill' }, { id: 'drain' }, { id: 'probe-1' }, { id: 'probe-2' }"));
  assert.equal(result.status, 'FAIL');
  assert.match(result.summary, /5 kinds of action at the very start \(≤ 4\): raise-gate, dig, fill, drain, probe/);
});
