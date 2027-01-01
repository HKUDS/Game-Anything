import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';

const source=readFileSync(new URL('../../../integrations/skills/ga-threejs/references/interface.mjs',import.meta.url),'utf8').replace('export function legend','function legend');
const rules=readFileSync(new URL('../../../integrations/skills/ga-threejs/references/rules.mjs',import.meta.url),'utf8').replace(/^export /gm,'');

test('switch preview follows directed published links, clears on movement and confirmation, and leaves play intact',async()=>{
 const browser=await chromium.launch({args:['--use-mock-keychain']});
 try{
  for(const mirror of [false,true]){
   const page=await browser.newPage({viewport:{width:700,height:650},hasTouch:true});
   await page.setContent('<style>body{margin:0}canvas{position:fixed;inset:0;width:100vw;height:100vh}[data-legend]{position:fixed;inset:0;display:flex;flex-direction:column;pointer-events:none}</style><canvas></canvas><div data-legend><strong>星盘试验</strong><output></output></div>');
   await page.addScriptTag({content:rules+'\n'+source});
   await page.evaluate(mirror=>{
    window.r=createRules({mode:'switch',count:5,mirror});window.selection=null;
    window.hud=legend({title:'星盘试验',mode:'switch',count:5,layout:'orbit',light:'night'},()=>{});
    window.draw=()=>{window.s={...r.state,selection};hud.render(s);hud.position(Array.from({length:5},(_,i)=>({x:-.72+i*.36,y:0})),s,90)};
    document.querySelector('canvas').addEventListener('pointerdown',e=>{if(e.pointerType==='touch'){const i=hud.badgeAt(e.clientX,e.clientY);if(i>=0){r.press(i);selection=null;draw()}}});
    window.addEventListener('keydown',e=>{if(e.key==='ArrowRight'){selection=selection===null?0:(selection+1)%5;draw()}else if(e.key==='Enter'){r.press(selection??0);selection=null;draw()}});
    draw();
   },mirror);
   const active=()=>page.locator('.mark[data-preview=yes]').evaluateAll(es=>es.map(e=>Number(e.querySelector('b').textContent)-1));
   const expected=i=>page.evaluate(i=>[...new Set([i,...s.links.filter(([a])=>a===i).map(([,b])=>b)])].sort((a,b)=>a-b),i);
   const original=await page.evaluate(()=>JSON.stringify(r.state));
   await page.mouse.move(98,325);assert.deepEqual(await active(),await expected(0));
   assert.equal(await page.evaluate(()=>JSON.stringify(r.state)),original);
   await page.mouse.move(602,325);assert.deepEqual(await active(),await expected(4));
   assert.equal(await page.locator('.link-preview [data-target="0"]').count(),0);
   await page.mouse.move(698,5);assert.deepEqual(await active(),[]);
   await page.keyboard.press('ArrowRight');assert.deepEqual(await active(),await expected(0));
   await page.keyboard.press('Enter');assert.deepEqual(await active(),[]);assert.equal(await page.evaluate(()=>r.state.moves),1);
   // Use a deliberately asymmetric public graph. Incoming edges must not be predicted.
   await page.evaluate(()=>{s={...s,selection:1,links:[[0,1],[1,3],[4,1]],outcome:'playing'};hud.render(s)});
   await page.keyboard.press('ArrowRight');
   await page.evaluate(()=>{s={...s,selection:1,links:[[0,1],[1,3],[4,1]]};hud.render(s)});
   assert.deepEqual(await active(),[1,3]);
   const beforeTouch=await page.evaluate(()=>r.state.moves);
   const rect=await page.locator('.mark').nth(2).boundingBox();
   await page.touchscreen.tap(rect.x+rect.width/2,rect.y+rect.height/2);
   assert.deepEqual(await active(),[]);assert.equal(await page.evaluate(()=>r.state.moves),beforeTouch+1);
   // Redraw in portrait and verify the new hit geometry is used for hover.
   await page.setViewportSize({width:390,height:844});await page.evaluate(()=>draw());
   await page.mouse.move(54.6,422);assert.deepEqual(await active(),await expected(0));
   await page.mouse.move(-1,422);assert.deepEqual(await active(),[]);
   await page.close();
  }
 }finally{await browser.close()}
});
