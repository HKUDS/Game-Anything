import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
const list = JSON.parse(readFileSync('rows.json'));
const browser = await chromium.launch({ args: ['--use-mock-keychain'] });
try {
  const p = await browser.newPage({ viewport: { width: 1200, height: 856 } });
  const errors = [],
    results = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  await p.goto('http://127.0.0.1:28760/');
  await p.waitForSelector('main a');
  assert.equal(await p.locator('main a').count(), 10);
  await p.evaluate(() => Promise.all(Array.from(document.images, (i) => i.decode())));
  await p.screenshot({ path: 'gallery.jpg', fullPage: true });
  for (const [i, row] of list.entries()) {
    if (process.argv[2] && process.argv[2] !== row.id) continue;
    await p.locator('main a').nth(i).click();
    const f = p.frameLocator('iframe'),
      out = f.locator('output'),
      canvas = f.locator('canvas'),
      button = f.locator('button');
    await out.filter({ hasText: /./ }).waitFor();
    const before = await out.innerText(),
      box = await canvas.boundingBox();
    const move = (x, y) => p.mouse.move(box.x + (x * box.width) / 1200, box.y + (y * box.height) / 720);
    const click = async (x, y, ms = 70) => {
      await move(x, y);
      await p.mouse.down();
      await p.waitForTimeout(ms);
      await p.mouse.up();
    };
    const drag = async (x, y, X, Y) => {
      await move(x, y);
      await p.mouse.down();
      await move(X, Y);
      await p.waitForTimeout(150);
      await p.mouse.up();
    };
    const action = async (n = 1) => {
      for (let k = 0; k < n; k++) await button.click();
    };
    switch (row.id) {
      case 'cloud-scroll':
        await drag(1130, 300, 70, 300);
        break;
      case 'neon-express':
        await out.filter({ hasText: '站台区域' }).waitFor({ timeout: 23000 });
        await click(150, 345, 1350);
        break;
      case 'pulp-strike':
        await click(851, 341, 1250);
        break;
      case 'lantern-dragon':
        await drag(930, 321, 260, 210);
        await action(2);
        break;
      case 'prism-rose':
        await click(600, 510);
        break;
      case 'disk-palace':
        await drag(600, 360, 746, 434);
        await click(900, 360);
        await click(900, 360);
        break;
      case 'wave-orchestra':
        await action();
        await drag(600, 207, 960, 610);
        break;
      case 'clay-maw':
        await action();
        await out.filter({ hasText: '吞下 1' }).waitFor();
        await action();
        break;
      case 'abbey-vault':
        await drag(540, 360, 790, 80);
        await action(4);
        break;
      case 'paper-migration':
        await drag(770, 360, 870, 480);
        break;
    }
    await out.filter({ hasText: '◆' }).waitFor({ timeout: 16000 });
    await p.waitForTimeout(250);
    const after = await out.innerText();
    assert.ok(after.includes('◆') && !before.includes('◆'));
    await p.screenshot({ path: row.id + '.jpg' });
    if (i === 6) await action();
    assert.deepEqual(errors, []);
    results.push({ id: row.id, before, after, errors: [...errors], chromium: browser.version() });
    console.log(row.id, after);
    await p.getByRole('button', { name: '关闭' }).click();
    await p.waitForFunction(
      () => document.querySelector('iframe').contentWindow.location.href === 'about:blank',
    );
    writeFileSync(process.argv[2] ? 'one.json' : 'results.json', JSON.stringify(results, null, 2));
  }
} finally {
  await browser.close();
}
