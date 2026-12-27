import { stripVTControlCharacters } from 'node:util';

// The first line of a locator timeout says neither which control nor what
// blocked it. Retain the last browser observation, without dumping the DOM.
export function inputFailure(error) {
  const [message, ...log] = stripVTControlCharacters(String(error?.message ?? error)).split('\n');
  if (error?.name !== 'TimeoutError') return message;
  const compact = line => line?.replace(/\s+/g, ' ').trim().slice(0, 200);
  const target = compact(log.find(line => line.includes('waiting for locator(')));
  const reason = compact(log.findLast(line =>
    /intercepts pointer events|element is not (?:visible|stable|enabled)|outside of the viewport|element was detached/.test(line)));
  return [message, target, reason].filter(Boolean).join(' · ');
}

// Diagnostic only, after exact matching has already timed out. Avoid a
// second wait and never suggest hidden content or dump the page body.
export async function playFailure(page, step, error) {
  const message = inputFailure(error);
  if (error?.name !== 'TimeoutError' || !error.message.startsWith('locator.waitFor:')) return message;
  try {
    const matches = page.getByText(step.expect).and(page.locator(':visible'));
    const visible = await matches.evaluateAll(nodes => nodes.slice(0, 5)
      .filter(node => !['HTML', 'BODY'].includes(node.tagName))
      .map(node => node.innerText?.replace(/\s+/g, ' ').trim())
      .find(text => text && text.length <= 180));
    if (visible && visible !== step.expect) return message + ' · Visible partial match: ' + JSON.stringify(visible);
  } catch { /* A closing page must not replace the original failure. */ }
  return message;
}

export class LockedViewportError extends Error {}

// Coordinates are fractions of the actual play surface. One point is a
// directed tap. Multiple points form a continuous, trusted pointer stroke.
export function validStroke(step) {
  return step?.stroke===undefined || (typeof step.click==='string' && !!step.click.trim() &&
    Array.isArray(step.stroke) && step.stroke.length>=1 && step.stroke.length<=24 &&
    step.stroke.every(p=>Array.isArray(p) && p.length===2 &&
      p.every(v=>Number.isFinite(v) && v>=0 && v<=1)));
}

async function playStroke(page,target,stroke,touch,timeout) {
  if(!validStroke({click:'surface',stroke})) throw Error('Invalid play surface coordinates');
  const points=await target.evaluate((el,stroke)=>{
    const r=el.getBoundingClientRect();
    const points=stroke.map(([x,y])=>({x:r.left+x*(r.width-1),y:r.top+y*(r.height-1)}));
    if(r.width<1 || r.height<1 || !el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) ||
       points.some(p=>p.x<0 || p.y<0 || p.x>=innerWidth || p.y>=innerHeight) ||
       !el.contains(document.elementFromPoint(points[0].x,points[0].y))) return null;
    return points;
  },stroke,{timeout});
  if(!points) throw new LockedViewportError('Play surface stroke is obscured or outside the visible viewport');
  const [first,...rest]=points;
  if(!rest.length) {
    if(touch) await page.touchscreen.tap(first.x,first.y);
    else await page.mouse.click(first.x,first.y);
    return;
  }
  if(!touch) {
    await page.mouse.move(first.x,first.y);
    await page.mouse.down();
    try { for(const {x,y} of rest) await page.mouse.move(x,y,{steps:4}); }
    finally { await page.mouse.up(); }
    return;
  }
  const session=await page.context().newCDPSession(page);
  const send=(type,p)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:p?[{...p,id:1}]:[]});
  try {
    await send('touchStart',first);
    let from=first;
    for(const to of rest) {
      for(let i=1;i<=4;i++) await send('touchMove',{x:from.x+(to.x-from.x)*i/4,y:from.y+(to.y-from.y)*i/4});
      from=to;
    }
    await send('touchEnd');
  } finally { await session.detach(); }
}

// Automation can scroll an overflow:hidden document to reach a control that
// the player cannot see. Only flag motion on a locked axis where the entire
// control was outside the viewport. Ordinary scroll containers remain usable.
export async function playerClick(page, selector, { touch = false, timeout, stroke, observeChoice = false } = {}) {
  const target = page.locator(selector);
  const before = await target.evaluate((element, observe) => {
    let choice;
    const parent = element.parentElement;
    if (observe && parent?.id && element.matches('button[id], [role="button"][id]')) {
      const buttons = [...parent.children].filter(node =>
        node.matches('button, [role="button"]') && node.checkVisibility());
      if (buttons.length > 1 && buttons.includes(element) && buttons.every(node => node.id)) {
        choice = { group: parent.id, slot: buttons.indexOf(element) + 1, options: buttons.map(node => node.id) };
      }
    }
    const rect = element.getBoundingClientRect();
    const root = getComputedStyle(document.documentElement);
    const viewport = root.overflowX === 'visible' && root.overflowY === 'visible'
      ? getComputedStyle(document.body) : root;
    const locked = value => value === 'hidden' || value === 'clip';
    return {
      choice,
      x: locked(viewport.overflowX) && (rect.right <= 0 || rect.left >= innerWidth) ? scrollX : null,
      y: locked(viewport.overflowY) && (rect.bottom <= 0 || rect.top >= innerHeight) ? scrollY : null,
    };
  }, observeChoice, { timeout });
  if (stroke!==undefined) await playStroke(page,target,stroke,touch,timeout);
  else if (touch) await target.tap({ timeout });
  else await target.click({ timeout });
  if (before.x === null && before.y === null) return before.choice;
  const moved = await page.evaluate(({ x, y }) =>
    (x !== null && scrollX !== x) || (y !== null && scrollY !== y), before);
  if (moved) throw new LockedViewportError('Control was outside a locked viewport and required automatic scrolling');
  return before.choice;
}

export class CompanionTextError extends Error {}

export function validCompanions(values) {
  return values === undefined || (Array.isArray(values) && values.length > 0 && values.length <= 8 &&
    values.every(value => typeof value === 'string' && value.trim()));
}

// Playwright's visible selector also accepts nonempty boxes entirely outside
// an overflow clip. Keep intentional scrolling available on each axis.
async function reachableText(nodes) {
  // Compare actual lines, not a full-width panel or the tiny box of an
  // ellipsized label. Use the same 2px font/layout tolerance as i18n.
  const outside = (rect, box, x, y) =>
    (x && (rect.right <= box.left || rect.left >= box.right || rect.left < box.left - 2 || rect.right > box.right + 2)) ||
    (y && (rect.bottom <= box.top || rect.top >= box.bottom || rect.top < box.top - 2 || rect.bottom > box.bottom + 2));
  const fits = (node, lines) => {
    if (!node.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    let scrollX = false, scrollY = false;
    const locked = value => value === 'hidden' || value === 'clip';
    for (let parent = node; parent; parent = parent.parentElement) {
      const style = getComputedStyle(parent);
      const viewport = parent === document.documentElement || (parent === document.body &&
        getComputedStyle(document.documentElement).overflow === 'visible');
      const box = viewport ? { left: 0, top: 0, right: innerWidth, bottom: innerHeight } : parent.getBoundingClientRect();
      const x = !scrollX && locked(style.overflowX), y = !scrollY && locked(style.overflowY);
      if ((x || y) && lines.some(rect => outside(rect, box, x, y))) {
        if (viewport || parent === node) return false;
        // A positioned child can escape an ancestor's clip.
        return new Promise(resolve => {
          const observer = new IntersectionObserver(([{ intersectionRect: rect }]) => {
            clearTimeout(timer);
            observer.disconnect();
            resolve(rect.width > 0 && rect.height > 0 && lines.every(line => !outside(line, rect, x, y)));
          });
          const timer = setTimeout(() => { observer.disconnect(); resolve(false); }, 150);
          observer.observe(node);
        });
      }
      if (['auto', 'scroll'].includes(style.overflowX) && parent.scrollWidth > parent.clientWidth) scrollX = true;
      if (['auto', 'scroll'].includes(style.overflowY) && parent.scrollHeight > parent.clientHeight) scrollY = true;
    }
    return true;
  };
  // Exact text can combine a score and caption in separate elements. All
  // parts must be readable in one copy, including inside nested clips.
  const range = document.createRange();
  for (const node of nodes) {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const parts = [];
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      if (!text.data.trim() || text.parentElement.closest('script,style,noscript')) continue;
      range.selectNodeContents(text);
      const lines = [...range.getClientRects()].filter(rect => rect.width && rect.height);
      let owner = text.parentElement;
      while (owner && getComputedStyle(owner).display === 'contents') owner = owner.parentElement;
      parts.push(lines.length > 0 && owner && fits(owner, lines));
    }
    if (!parts.length) parts.push(fits(node, [node.getBoundingClientRect()]));
    if ((await Promise.all(parts)).every(Boolean)) return true;
  }
  return false;
}

export function hasPlayerText(page, value) {
  return page.getByText(value, { exact: true }).filter({ visible: true }).evaluateAll(reachableText);
}

// A log can echo a verdict before the summary is painted. Recheck all
// matches together, allowing an entrance animation or a later visible copy.
export async function checkPlayerText(page, step, timeout) {
  const values = [step.expect, ...(step.alsoVisible ?? [])];
  const deadline = Date.now() + timeout;
  for (;;) {
    const visible = await Promise.all(values.map(value => hasPlayerText(page, value)));
    const missing = visible.indexOf(false);
    if (missing < 0) return;
    if (Date.now() >= deadline) {
      const label = missing ? 'Missing accompanying visible text ' : 'Missing visible result ';
      throw new CompanionTextError(label + JSON.stringify(values[missing]).slice(0, 180) +
        ' (check visibility and overflow clipping)');
    }
    await page.waitForTimeout(50);
  }
}

// A recurring DOM order is a prompt for a counterexample, not a verdict on the game.
export function repeatedChoiceOrder(events) {
  const groups = new Map();
  for (const { choice } of events ?? []) {
    if (!choice) continue;
    const { group, slot, options } = choice;
    if (!Array.isArray(options) || !Number.isInteger(slot) || !options[slot - 1]) continue;
    if (!groups.has(group)) groups.set(group, []);
    const rounds = groups.get(group);
    const key = JSON.stringify(options);
    if (rounds.at(-1)?.key !== key) rounds.push({ key, slots: [] });
    rounds.at(-1).slots.push(slot);
  }
  return [...groups.values()].filter(rounds =>
    new Set(rounds.map(r => r.key)).size >= 3 &&
    rounds.every(r => r.slots.join() === rounds[0].slots.join()))
    .map(rounds => ({ rounds: rounds.length, slots: rounds[0].slots }));
}
