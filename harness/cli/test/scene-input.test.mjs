import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {validStroke,playerClick,LockedViewportError} from '../../core/input-failure.mjs';

test('scene paths support precise taps and real mouse and touch drags without passing through blockers',async t=>{
  const browser=await chromium.launch();
  t.after(()=>browser.close());
  for(const touch of [true,false]) {
    const page=await browser.newPage({viewport:{width:390,height:740},hasTouch:touch});
    await page.setContent(`<canvas id="board" width="300" height="200" style="touch-action:none"></canvas>
      <script>window.points=[]; for(const type of ['pointerdown','pointermove','pointerup'])board.addEventListener(type,e=>{
      if(e.isTrusted)points.push([e.type,e.pointerType,e.offsetX,e.offsetY])})</script>`);
    await playerClick(page,'#board',{touch,stroke:[[.1,.1],[.5,.5],[.9,.4]]});
    const events=await page.evaluate(()=>points);
    assert.ok(events.some(([type,device,x])=>type==='pointerdown' && device===(touch?'touch':'mouse') && Math.abs(x-30)<2));
    assert.ok(events.some(([type,,x])=>type==='pointermove' && x>160));
    assert.ok(events.some(([type,,x])=>type==='pointerup' && Math.abs(x-269)<2));
    await playerClick(page,'#board',{touch,stroke:[[.2,.2]]});
    assert.ok(Math.abs(await page.evaluate(()=>points.at(-1)[2])-60)<2);
    await page.setContent('<canvas id="board"></canvas><div style="position:absolute;inset:0"></div>');
    await assert.rejects(playerClick(page,'#board',{touch,stroke:[[.5,.5]]}),LockedViewportError);
    await page.close();
  }
});
test('reject malformed strokes, out of bounds coordinates and keys',()=>{
  for(const stroke of [null,[],[[2,0]],[[0,NaN]],[[0]],Array(25).fill([0,0])])
    assert.equal(validStroke({stroke,click:'#surface'}),false);
  assert.equal(validStroke({stroke:[[0,0]],key:'A'}),false);
});
