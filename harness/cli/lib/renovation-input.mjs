// Read-only gesture adapter for the original café. Use the game's real camera
// controls and action results; never inject an action or a fake DOM target.
import { playableIdentity } from './blind.mjs';

const build = 'sha256:f714a6c586b27fd0b7ed82365cc87db84ee3efda63fb02bd88ccf2f168e3b672';
export function isCafe(pkg, scenario) {
  return pkg.manifest.id === 'wreck-it' && scenario.seed === 8 &&
    playableIdentity(pkg.root, pkg.manifest).digest === build;
}

export async function startCafe(page) {
  await page.evaluate(() => {
    if (document.body.dataset.screen === 'home') {
      document.querySelector('#start').click();
      document.querySelector('#confirmIntro').click();
    }
  });
}

export async function cafePoint(page, id, advance, touch) {
  const part = await page.evaluate(id => {
    const api = window.__GA__;
    if (!api.legalActions().some(a => a.id === id)) throw Error('Unavailable action ' + id);
    if (id === 'finish') return null;
    return window.GAME_RULES.env.observe(api.state()).parts.find(p => 'remove-' + p.id === id);
  }, id);
  const key = JSON.stringify([await page.evaluate(() => window.__GA__.phase()), id]);
  if (part === null) {
    const rect = await page.locator('#finish:enabled').boundingBox();
    if (!rect) throw Error('Submit is not available');
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, actionKey: key, control: '#finish' };
  }
  if (!part) throw Error('Unknown café part ' + id);
  const { width: w, height: h } = page.viewportSize();
  // stage.js uses an orthographic camera. Rotate towards the back corner
  // from clear sky, away from the worker and the building.
  const yaw = part.floor === 2 ? -2.35 : -Math.PI / 2;
  if (advance) {
    let remaining = (.55 - yaw) / .008;
    while (remaining > .01) {
      const dx = Math.min(remaining, w * .35);
      const x = w * .49, y = h * .065;
      if (touch) {
        await touch.start(x, y);
        await touch.move(x + dx, y);
        await touch.end();
      } else {
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + dx, y);
        await page.mouse.up();
      }
      remaining -= dx;
    }
    await advance(64);
  }
  const e = .372, pitch = 2.84, compact = w < 760, mid = h < 580;
  const usable = Math.max(.56 * h, h - (mid ? 100 : compact ? 274 : 179));
  const unit = Math.min(usable / ((2 * pitch + 2.08) * Math.cos(e) + 9.5 * Math.sin(e)),
    w / (compact ? 14.6 : w < 1060 ? 16.2 : 18.5));
  const vertical = (part.floor - 1) * pitch + 1.21 - (pitch + .15 - .48);
  const depth = part.x * Math.sin(yaw) + part.z * Math.cos(yaw);
  const x = w / 2 + unit * (part.x * Math.cos(yaw) - part.z * Math.sin(yaw));
  const y = h / 2 + (mid ? 0 : compact ? 28 : 1) - unit * (vertical * Math.cos(e) - depth * Math.sin(e));
  const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id, [x, y]);
  if (hit !== 'world') throw Error('Projected part ' + id + ' obstructed by ' + hit);
  return { x, y, actionKey: key, control: '#world', partId: part.id };
}

export async function checkCafeHit(page, point) {
  if (point?.partId === undefined) return;
  const removed = await page.evaluate(() => window.__GA__.state().out.at(-1));
  if (removed !== point.partId) throw Error('Expected removal ' + point.partId + ', got ' + removed);
}

// Mobile needs a held touch rather than a tap or a synthetic mouse click.
export async function touchGesture(page) {
  const session = await page.context().newCDPSession(page);
  const send = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
  return {
    start: (x, y) => send('touchStart', [{ x, y }]),
    move: (x, y) => send('touchMove', [{ x, y }]),
    end: () => send('touchEnd', []),
  };
}
