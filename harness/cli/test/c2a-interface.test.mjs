import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';

const source=readFileSync(new URL('../../../integrations/skills/ga-threejs/references/interface.mjs',import.meta.url),'utf8').replace('export function legend','function legend');

test('four authored interfaces preserve projected targets, recovery and readable portrait framing',async()=>{
 const browser=await chromium.launch({args:['--use-mock-keychain']});
 try{
  for(const [mode,style] of [['route','trail'],['switch','dial'],['queue','ledger'],['timing','pulse']]){
   const page=await browser.newPage({viewport:{width:390,height:844}});
   await page.setContent('<style>body{margin:0}[data-legend]{position:fixed;inset:0;display:flex;flex-direction:column;pointer-events:none}</style><div data-legend><strong>林间试炼</strong><output></output></div>');
   await page.addScriptTag({content:source});
   const data=await page.evaluate(({mode,style})=>{
    window.actions=[];
    const plan={title:'林间试炼',mode,count:5,layout:'arc',scenery:'ridge',interface:'auto'};
    window.hud=legend(plan,key=>actions.push(key));
    window.s={mode,count:5,level:1,outcome:'playing',score:0,total:3,remaining:5,cursor:0,slots:Array.from({length:5},(_,i)=>({kind:i===2?'danger':'goal',label:i===2?'险':'+1'})),route:{legal:[1,3],minSteps:2,canFinish:true},goal:'抵达山顶',hint:'选择可到达的位置'};
    hud.render(s);
    hud.position(Array.from({length:5},(_,i)=>({x:-.8+i*.4,y:-.25})),s,60);
    const r=e=>{const q=e.getBoundingClientRect();return{x:q.x,y:q.y,w:q.width,h:q.height}};
    return {style:document.querySelector('[data-legend]').dataset.interface,marks:[...document.querySelectorAll('.mark')].map(r),tips:r(document.querySelector('.tips')),disabled:document.querySelector('.tips').disabled};
   },{mode,style});
   assert.equal(data.style,style);assert.equal(data.disabled,true);
   for(const r of data.marks){assert.ok(r.x>=0&&r.x+r.w<=390);assert.ok(r.y+r.h<data.tips.y);}
   await page.evaluate(()=>{s.outcome='lost';s.reason='触碰危险';s.hint='轻点重试本关';hud.render(s)});
   await page.locator('.tips').click();
   assert.deepEqual(await page.evaluate(()=>actions),['Enter']);
   assert.equal(await page.evaluate(()=>document.querySelectorAll('.mark').length),5);
   await page.close();
  }
 }finally{await browser.close()}
});
