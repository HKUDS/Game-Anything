import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { loadPackage, openBrowser, serve } from '../../core/runtime.mjs';
import { input } from '../../evaluation/suites.mjs';

test('cold input exercises the real Start, world, pause and retry on declared touch views', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ga-cold-input-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const browser = await openBrowser();
  t.after(() => browser.close());
  const server = await serve(root);
  t.after(server.close);

  async function check(mode) {
    const resultOnly = mode.startsWith('result-only');
    const direct = mode === 'direct' || resultOnly;
    const clocked = mode.startsWith('clocked');
    const terminalTurn = clocked ? 9 : 3;
    await writeFile(path.join(root, 'ga.json'), JSON.stringify({
      id: 'cold-input', title: 'XXX', version: '1', genre: 'fixture',
      knowledgeGoal: 'Use a visible tool.', entry: 'index.html', platforms: ['desktop', 'phone', 'tablet'],
      i18n: { default: 'en', locales: ['en'], viewports: { phone: { width: 400, height: 860, dpr: 2 } } },
      onboarding: { firstAction: 'lift' }, playtest: { maxSteps: terminalTurn + 2 },
      ...(clocked && { template: 'soaring-race' }),
    }));
    await writeFile(path.join(root, 'index.html'), `<!doctype html>
      <html lang="en"${direct ? '' : ' data-ga-state="ready"'}>
      <style>
        button { width: 100px; height: 60px; }
        #ready { position: fixed; inset: 0; z-index: 1; background: white; }
        #resume { position: fixed; top: 70px; left: 10px; }
      </style>
      <button data-ga-action="wait">Wait</button><button data-ga-action="place">Place</button>
      <button data-ga-action="lift">Lift</button><p data-ga-feedback role="status">Go</p>
      ${resultOnly ? '' : `
        <button id="pause"${direct ? '' : ' data-ga-ui="pause"'}>Pause</button>
        <button id="resume"${direct ? '' : ' data-ga-ui="resume"'} hidden>Resume</button>
        <button data-ga-ui="restart" hidden>Retry</button>
      `}
      ${direct ? '' : '<div id="ready"><button data-ga-ui="start">Start</button></div>'}
      <script>
        let turn = 0, flow = ${JSON.stringify(direct ? 'playing' : 'ready')};
        const mode = ${JSON.stringify(mode)};
        const control = (name) => document.querySelector('[data-ga-ui="' + name + '"]') ?? document.getElementById(name);
        const feedback = document.querySelector('[data-ga-feedback]');
        const ready = document.getElementById('ready');
        const touch = navigator.maxTouchPoints > 0;
        function setFlow(value) {
          flow = value;
          if (ready) document.documentElement.dataset.gaState = value;
          if (ready) ready.hidden = value !== 'ready';
          if (${resultOnly}) {
            if (value === 'ended') document.body.insertAdjacentHTML('beforeend', '<button data-ga-ui="restart">Retry</button>');
            else control('restart')?.remove();
          } else {
            control('pause').hidden = value !== 'playing';
            control('resume').hidden = value !== 'paused';
            control('restart').hidden = value !== 'ended';
          }
        }
        const realClock = ${clocked} && !new URL(location.href).searchParams.has('fast');
        let nextTick;
        function step(action) {
          nextTick = performance.now() + 240;
          turn += 1;
          feedback.textContent = action.id + ' ' + turn;
          if (turn >= ${terminalTurn}) setFlow('ended');
        }
        const legalActions = () => ['place', 'lift', 'wait'].map((id) => ({ id, idle: id === 'wait' }));
        window.__GA__ = { version: 1, legalActions, step,
          state: () => ({ turn }), status: () => turn < ${terminalTurn} ? 'playing' : 'won',
          snapshot: () => turn, restore: (saved) => { turn = saved; setFlow('playing'); },
        };
        setFlow(flow);
        if (mode === 'covered-start') {
          const cover = document.createElement('div');
          cover.id = 'modal-cover';
          cover.style.cssText = 'position:fixed;inset:0;z-index:99999';
          document.body.append(cover);
        }
        if (mode === 'keyboard-only' && touch) control('start').hidden = true;
        addEventListener('keydown', (event) => { if (event.key === 'Enter' && flow === 'ready') setFlow('playing'); });
        addEventListener('click', (event) => {
          if (!event.isTrusted || (touch && event.pointerType !== 'touch')) return;
          const { gaUi = event.target.id, gaAction } = event.target.dataset;
          if (gaUi === 'start' || gaUi === 'resume') { setFlow('playing'); nextTick = performance.now() + 240; }
          if (gaUi === 'pause') setFlow('paused');
          if (gaUi === 'restart' && !(touch && ['broken-retry', 'result-only-broken'].includes(mode))) { turn = 0; setFlow('playing'); }
          if (gaAction && (flow === 'playing' || (flow === 'paused' && touch && mode === 'leaky-pause'))) {
            step({ id: gaAction });
            if (touch && gaAction === 'wait' && mode === 'clocked-leap') step({ id: gaAction });
          }
        });
        if (realClock) requestAnimationFrame(function tick(now) {
          if (flow === 'playing' && now >= nextTick) step({ id: 'wait' });
          requestAnimationFrame(tick);
        });
      </script>`);
    const verdict = await input({ pkg: loadPackage(root), browser, base: server.base });
    t.diagnostic(`${mode}: ${verdict.status} ${verdict.summary}`);
    return verdict;
  }

  for (const mode of ['marked', 'direct']) {
    const verdict = await check(mode);
    assert.equal(verdict.status, 'PASS', verdict.summary);
    assert.deepEqual(Object.keys(verdict.details.profiles), ['phone', 'tablet', 'tablet-landscape']);
    for (const { details: { cold } } of Object.values(verdict.details.profiles)) {
      assert.equal(cold.mode, mode === 'direct' ? 'direct' : 'start');
      assert.equal(cold.method, 'touch');
      assert.equal(cold.locale, 'en');
      assert.equal(cold.move.action, 'lift');
      assert.equal(cold.move.before.state.turn, 0);
      assert.equal(cold.move.after.state.turn, 1);
      assert.deepEqual(cold.move.after.feedback, ['lift 1']);
      assert.ok(cold.pause.attempt);
      assert.deepEqual(cold.pause.paused.state, cold.pause.held.state);
      assert.equal(cold.pause.resumed.status, 'playing');
    }
    const { cold } = verdict.details.profiles.phone.details;
    assert.deepEqual(cold.viewport, { width: 400, height: 860, dpr: 2 });
    assert.equal(cold.result.beforeRetry.status, 'won');
    assert.deepEqual(cold.result.actions, ['wait', 'wait']);
    assert.deepEqual(cold.result.afterRetry.state, { turn: 0 });
    assert.equal(verdict.details.profiles.tablet.details.cold.result, undefined);
  }

  const keyboardOnly = await check('keyboard-only');
  assert.equal(keyboardOnly.status, 'FAIL');
  assert.match(keyboardOnly.summary, /touch 400×860: .*no visible Start/);
  assert.equal(keyboardOnly.details.desktop.status, 'PASS');
  const blocked = await check('covered-start');
  assert.equal(blocked.status, 'FAIL');
  assert.match(blocked.summary, /data-ga-ui.*start.*modal-cover.*intercepts pointer events/);
  const leaky = await check('leaky-pause');
  assert.equal(leaky.status, 'FAIL');
  assert.match(leaky.summary, /state advanced while paused/);
  assert.equal(leaky.details.cold.pause.afterAttempt.state.turn, 2);
  const brokenRetry = await check('broken-retry');
  assert.equal(brokenRetry.status, 'FAIL');
  assert.match(brokenRetry.summary, /Retry did not begin a new round/);
  assert.equal(brokenRetry.details.cold.result.beforeRetry.status, 'won');
  const dynamic = await check('result-only');
  assert.equal(dynamic.status, 'PASS', dynamic.summary);
  assert.equal(dynamic.details.profiles.phone.details.cold.result.afterRetry.status, 'playing');
  const blockedDynamic = await check('result-only-broken');
  assert.equal(blockedDynamic.status, 'FAIL');
  assert.match(blockedDynamic.summary, /Retry did not begin a new round/);

  await t.test('a timed phone game reaches its planned result through touch', async () => {
    const timed = await check('clocked');
    assert.equal(timed.status, 'PASS', timed.summary);
    const timedPhone = timed.details.profiles.phone.details.cold;
    assert.ok(timedPhone.move.after.state.turn > 1, 'the unpaused clock ran during the first-input check');
    assert.ok(timedPhone.result.actions.length > 0);
    assert.equal(timedPhone.result.beforeRetry.status, 'won');
  });
  await t.test('an extra idle tick during a touch move fails the planned replay', async () => {
    const leap = await check('clocked-leap');
    assert.equal(leap.status, 'FAIL', leap.summary);
    assert.match(leap.summary, /touch route diverged from the planned state after "wait" at move 1/);
  });
});
