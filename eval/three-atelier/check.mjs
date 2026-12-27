import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const entries = JSON.parse(readFileSync(new URL('./rows.json', import.meta.url)));
const browser = await chromium.launch({ args: ['--use-mock-keychain'] });
try {
  const page = await browser.newPage({ viewport: { width: 1300, height: 850 } });
  const faults = [];
  page.on('pageerror', (e) => faults.push(e.message));
  page.on('response', (r) => {
    if (r.status() >= 400) faults.push(r.url());
  });
  await page.goto('http://127.0.0.1:28755/');
  await page.waitForSelector('main a');
  assert.equal(await page.locator('main a').count(), 10);
  await page.evaluate(() => Promise.all(Array.from(document.images, (i) => i.decode())));
  await page.screenshot({ path: 'gallery.jpg', fullPage: true });
  await page.locator('main a').first().click();
  for (const [i, row] of entries.entries()) {
    const panel = page.frameLocator('iframe');
    await panel.getByRole('heading', { name: row.title }).waitFor();
    const canvas = panel.locator('canvas');
    await panel.getByText('转向', { exact: true }).click();
    await panel.getByText('＋', { exact: true }).click();
    const before = await canvas.screenshot();
    await page.mouse.move(610, 420);
    await page.mouse.down();
    await page.mouse.move(774, 463, { steps: 3 });
    await page.mouse.up();
    const after = await canvas.screenshot();
    assert.ok(before.length > 30000 && !before.equals(after));
    await panel.getByText('复位', { exact: true }).click();
    assert.deepEqual(faults, []);
    console.log(row.id, before.length, after.length);
    if (i < entries.length - 1) await page.getByRole('button', { name: '下一件' }).click();
  }
  await page.getByRole('button', { name: '关闭' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  await page.locator('main a').nth(6).click();
  await page.frameLocator('iframe').getByText('巡览', { exact: true }).click();
  await page.screenshot({ path: 'phone.jpg' });
  assert.deepEqual(faults, []);
} finally {
  await browser.close();
}
