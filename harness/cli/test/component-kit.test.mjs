import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { create, createReservoirs } from '../../reuse/components/storage/index.mjs';

test('object moves preserve unique location, capacity and detached observations', () => {
  const storage = create({ containers: [{ id: 'platform', capacity: 3 }, { id: 'truck', capacity: 1 }],
    items: [{ id: 'a', location: 'platform' }, { id: 'b', location: 'platform' }] });
  const before = storage.snapshot();
  assert.deepEqual(storage.move('a', 'truck'), { changed: true, item: 'a', from: 'platform', to: 'truck' });
  assert.equal(storage.move('b', 'truck').reason, 'full');
  assert.equal(storage.move('missing', 'truck').reason, 'unknown');
  assert.equal(storage.move('a', 'truck').reason, 'same');
  assert.equal(before.items[0].location, 'platform');
  before.items[1].location = 'truck';
  assert.equal(storage.snapshot().items[1].location, 'platform');
  assert.equal(storage.move('a', 'platform').changed, true);
  assert.equal(storage.move('b', 'truck').changed, true);
  assert.equal(storage.snapshot().containers.find(p => p.id === 'truck').used, 1);
  assert.throws(() => create({ containers: [{ id: 'x', capacity: 0 }], items: [{ id: 'a', location: 'x' }] }));
  assert.throws(() => create({ containers: [{ id: 'x', capacity: 1 }], items: [{ id: 'a', location: 'x', size: NaN }] }));
});

test('divisible resource transfers respect bounds and preserve the total', () => {
  const reservoirs = createReservoirs([{ id: 'a', capacity: 8, amount: 8 }, { id: 'b', capacity: 3 }, { id: 'c', capacity: 5 }]);
  assert.equal(reservoirs.transfer('a', 'b').moved, 3);
  assert.equal(reservoirs.transfer('a', 'b').moved, 0);
  assert.equal(reservoirs.transfer('b', 'c', 0.5).moved, 0.5);
  assert.equal(reservoirs.transfer('missing', 'c').moved, 0);
  assert.equal(reservoirs.transfer('a', 'a').moved, 0);
  assert.throws(() => reservoirs.transfer('b', 'c', -1));
  for (let i = 0; i < 100; i++) {
    const ids = ['a', 'b', 'c'];
    reservoirs.transfer(ids[i % 3], ids[(i + 1) % 3], 0.25);
    const snapshot = reservoirs.snapshot();
    assert.equal(snapshot.reduce((sum, p) => sum + p.amount, 0), 8);
    assert.ok(snapshot.every(p => p.amount >= 0 && p.amount <= p.capacity));
  }
});

test('real DOM drag, tap and keyboard actions share storage state and cancellation', async t => {
  const { chromium } = await import('playwright');
  const root = new URL('../../reuse/components/', import.meta.url);
  const html = `<!doctype html><style>button{width:100px;height:100px;margin:20px;touch-action:none}#board{min-height:300px}</style>
    <div id="board"><button data-drag-id="a">parcel</button><button data-drop-id="truck">truck</button><button data-drop-id="platform">platform</button></div>
    <script type="module">
    import {create as storage} from '/storage/index.mjs';
    import {create as drag} from '/pointer-drag/index.mjs';
    window.inventory=storage({containers:[{id:'platform',capacity:2},{id:'truck',capacity:1}],items:[{id:'a',location:'platform'}]});
    window.moves=[];window.cancels=[];
    window.controller=drag({root:document.querySelector('#board'),onDrop:({id,target})=>{moves.push(inventory.move(id,target))},onCancel:({id})=>cancels.push(id)});
    window.ready=true;
    </script>`;
  const server = createServer(async (request, response) => {
    try {
      if (request.url === '/') { response.setHeader('Content-Type', 'text/html'); response.end(html); return; }
      if (!['/storage/index.mjs', '/pointer-drag/index.mjs'].includes(request.url)) { response.writeHead(404).end(); return; }
      response.setHeader('Content-Type', 'text/javascript');
      response.end(await readFile(new URL('.' + request.url, root)));
    } catch (error) { response.writeHead(500).end(error.message); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 800, height: 500 }, hasTouch: true });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.ready);
  const item = page.locator('[data-drag-id]');
  const truck = page.locator('[data-drop-id="truck"]');
  const platform = page.locator('[data-drop-id="platform"]');
  await item.dragTo(truck);
  assert.equal(await page.evaluate(() => inventory.snapshot().items[0].location), 'truck');
  assert.equal(await page.evaluate(() => moves.length), 1);
  await platform.click();
  assert.equal(await page.evaluate(() => moves.length), 1, 'release must not leave a selected ghost');
  await item.tap();
  await platform.tap();
  assert.equal(await page.evaluate(() => inventory.snapshot().items[0].location), 'platform');
  await item.focus();
  await page.keyboard.press('Enter');
  await truck.focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => inventory.snapshot().items[0].location), 'truck');
  const touch = await page.context().newCDPSession(page);
  const start = await item.boundingBox(), finish = await platform.boundingBox();
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: start.x + 40, y: start.y + 40 }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: finish.x + 40, y: finish.y + 40 }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await touch.detach();
  assert.equal(await page.evaluate(() => inventory.snapshot().items[0].location), 'platform');
  const box = await item.boundingBox();
  await page.mouse.move(box.x + 40, box.y + 40);
  await page.mouse.down();
  await page.mouse.move(700, 450, { steps: 5 });
  await page.mouse.up();
  assert.equal(await page.evaluate(() => inventory.snapshot().items[0].location), 'platform');
  assert.equal(await page.evaluate(() => cancels.length), 1);
  await item.click();
  await page.keyboard.press('Escape');
  await platform.click();
  assert.equal(await page.evaluate(() => moves.length), 4);
  await page.evaluate(() => controller.dispose());
  await item.click();
  await platform.click();
  assert.equal(await page.evaluate(() => moves.length), 4);
  assert.deepEqual(errors, []);
});
