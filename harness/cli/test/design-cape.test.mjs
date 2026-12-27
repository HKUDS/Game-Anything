import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { copySkills } from '../../../scripts/install-skills.mjs';
import { runInNewContext } from 'node:vm';
import { chromium } from 'playwright';

const game = new URL('../../../integrations/skills/ga-game-design/examples/cape/index.html', import.meta.url);
const { race, advance, curve } = runInNewContext(
  readFileSync(new URL('race.js', game), 'utf8') + '\n({ race, advance, curve })'
);

// Sample the same center-line controller at 150 ms intervals with three braking policies.
function drive(s, policy) {
  const bend = curve(s.z + 8) * s.direction;
  const steer = Math.sign(2 * bend - s.x - s.side * .19);
  const brake = policy === 'early' ? Math.abs(curve(s.z + 52)) > .8 && s.v > 43 :
    policy === 'drift' && Math.abs(bend) > .6 && s.v > 43 && bend * steer > 0 && s.charge < .97;
  return { left: steer < 0, right: steer > 0, brake };
}

function run(direction, policy) {
  const s = race(direction);
  for (let i = 0; i < 800 && !s.done; i++) {
    const input = policy === 'idle' ? { left:false, right:false, brake:false } : drive(s, policy);
    for (let tick = 0; tick < 18; tick++) advance(s, input);
  }
  assert.ok(s.done, policy);
  return s;
}

test('both routes remain recoverable on the shoulder and reward controlled slides', () => {
  for (const direction of [1, -1]) {
    const idle = run(direction, 'idle');
    const grip = run(direction, 'grip');
    const early = run(direction, 'early');
    const drift = run(direction, 'drift');
    assert.equal(idle.place, 6);
    assert.ok(idle.hits > grip.hits && grip.hits > early.hits);
    assert.ok(drift.t < grip.t && drift.t < idle.t);
    assert.equal(drift.place, 1);
  }
});

test('installed sprint supports keyboard play, pause, turbo, finish, mirror and restart', async t => {
  const workspace = mkdtempSync(join(tmpdir(), 'ga-cape-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  const skills = join(workspace, '.agents/skills');
  copySkills(fileURLToPath(new URL('../../../', import.meta.url)), skills, () => {});
  const installed = pathToFileURL(join(skills, 'ga-game-design/examples/cape/index.html'));
  const browser = await chromium.launch({ args: ['--use-mock-keychain'] });
  try {
    const page = await browser.newPage({ viewport: { width: 880, height: 550 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.clock.install();
    await page.goto(installed.href);
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 300)));
    await page.keyboard.press('Enter');
    await page.clock.runFor(500);
    await page.keyboard.press('p');
    const time = await page.textContent('#clock');
    await page.clock.runFor(500);
    assert.equal(await page.textContent('#clock'), time);
    await page.keyboard.press('p');
    let boosted = false;
    const held = {};
    for (let i = 0; i < 450; i++) {
      const state = await page.evaluate(() => s);
      if (state.done) break;
      if (state.boost > 0) boosted = true;
      const input = drive(state, 'drift');
      for (const [action, key] of Object.entries({ left:'ArrowLeft', right:'ArrowRight', brake:'Space' })) {
        if (input[action] === !!held[action]) continue;
        held[action] = input[action];
        if (held[action]) await page.keyboard.down(key);
        else await page.keyboard.up(key);
      }
      await page.clock.runFor(150);
    }
    assert.ok(boosted);
    assert.match(await page.textContent('#record'), /最佳 .*碰撞/);
    await page.click('#mirror');
    assert.equal(await page.evaluate(() => s.direction), -1);
    await page.clock.runFor(1800);
    await page.keyboard.press('r');
    assert.equal(await page.evaluate(() => s.z), 0);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
