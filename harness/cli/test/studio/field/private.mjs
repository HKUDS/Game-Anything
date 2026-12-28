// Real entries only. Observe public state and adapter telemetry, never inject code.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
import {serve} from '../../../../core/runtime.mjs';

const [out,pkg='.',...games]=process.argv.slice(2);
const base=path.resolve(out);
fs.mkdirSync(base);
const ga=(...args)=>execFileSync(process.execPath,[path.resolve(pkg,'harness/cli/ga.mjs'),...args],{encoding:'utf8'});
const browser=await chromium.launchPersistentContext(path.join(base,'profile'),{
  executablePath:process.env.GA_HEADLESS_SHELL,headless:true,viewport:{width:900,height:600},
  args:['--use-mock-keychain',...(process.env.GA_TEST_METAL==='1'?['--enable-gpu','--use-gl=angle','--use-angle=metal']:['--use-angle=swiftshader','--enable-unsafe-swiftshader'])]
});
// Observe browser presentation intervals, never replace the host's render loop.
async function measure(root,entry,bound){
  const server=await serve(root,{scope:'game'}),page=await browser.newPage();
  try{
    await page.goto(server.base+'/'+entry);
    await page.waitForFunction(()=>window.__GA__?.state().mode==='aim');
    const sample=await page.evaluate(async()=>{
      const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
      const times=[];
      for(let i=0;i<30;i++)await frame();
      let last=await frame();
      for(let i=0;i<180;i++){
        const now=await frame();
        times.push(now-last);last=now;
      }
      times.sort((a,b)=>a-b);
      return {count:times.length,median:times[90],p95:times[170],frames:document.documentElement.gaEngine?.frames??0};
    });
    assert.equal(sample.frames>=180,bound);
    return sample;
  }finally{await page.close();await server.close();}
}
try{
  for(const id of games.length?games:['sky','relay','glider','wreck-it']){
    const root=path.join(base,'copy-'+id),src=path.resolve('games',id);
    const wreck=id==='wreck-it';
    const brief=wreck?'3D 物理碰撞和手机触控':(id==='sky'?'3D 弹道碰撞':'角色配色')+' 暴雨天气 镜头调度';
    if(id!=='sky')fs.cpSync(src,root,{recursive:true});
    ga('start',root,brief,'--mode','native','--offline','--again','--json');
    if(id==='sky'){
      const {freezeBrief}=await import(path.resolve(pkg,'harness/cli/lib/creation/composer.mjs'));
      await freezeBrief(root);
      ga('init',root,'--adopt','--from',src,'--id','copy-'+id,'--title','copy-'+id);
    }else{
      const preview=JSON.parse(ga('project','bind',root,'--preview','--json'));
      assert.equal(preview.callbacks.engine.state,'ready');
      ga('project','bind',root,'--json');
    }
    const kit=JSON.parse(ga('next',root,'--offline','--json')).creationKit;
    console.log(id,kit.callbacks.engine);
    assert.equal(kit.callbacks.engine.state,'linked');
    assert.deepEqual(kit.callbacks.pending,[]);
    const server=await serve(root,{scope:'game'}),page=await browser.newPage();
    const errors=[];
    page.on('pageerror',err=>{errors.push(err.message);console.error(err.message);});
    page.on('response',r=>{if(r.status()>=400)console.error(r.status(),r.url());});
    const state=()=>page.evaluate(()=>window.__GA__.state());
    const report=()=>page.evaluate(()=>document.documentElement.gaEngine);
    const snap=name=>page.screenshot({path:path.join(base,id+'-'+name+'.png')});
    try{
      await page.goto(server.base+'/'+kit.callbacks.entry);
      await page.waitForFunction(()=>window.__GA__&&(document.documentElement.gaEngine?.frames>2||document.documentElement.gaEngine?.steps>0));
      const initial=await state();
      await snap('initial');
      if(wreck){
        const panel=page.locator('[data-ga-controls]');
        await panel.locator('summary').click();
        const target=panel.locator('[data-action^="step:remove-"]').first();
        const key=await target.getAttribute('data-action');
        const before=await report();
        await target.click();
        await page.waitForFunction(n=>__GA__.state().out.includes(n),Number(key.split('-').at(-1)));
        const metrics=await report(),end=await state();
        assert.ok(metrics.steps>before.steps);
        await snap('played');
        await panel.locator('[data-action="reset"]').click();
        await page.waitForFunction(n=>document.documentElement.gaEngine.worlds>n,metrics.worlds);
        assert.equal((await state()).out.length,0);
        assert.deepEqual(errors,[]);assert.deepEqual(metrics.errors,[]);
        console.log(id,metrics,key);
        await snap('reset');
        fs.writeFileSync(path.join(base,id+'.json'),JSON.stringify({initial,end,metrics,reset:await report()}));
      }else{
        if(id==='sky'){
          for(let i=0;i<10;i++)await page.keyboard.press('ArrowRight');
          await page.keyboard.press('Space');
          await page.waitForFunction(()=>__GA__.state().mode==='miss');
          await page.click('#restart');
          await page.keyboard.press('ArrowUp');await page.click('#go');
          await page.waitForFunction(()=>__GA__.state().mode==='caught');
          assert.deepEqual((await report()).gates.map(g=>g.accepted),[false,true]);
        }else if(id==='relay'){
          await page.click('#go');
          await page.keyboard.down('ArrowUp');
          await page.waitForFunction(()=>__GA__.state().z<17);
          await page.keyboard.up('ArrowUp');
        }else{
          await page.click('#takeoff');
          await page.waitForFunction(()=>__GA__.state().turn>1);
        }
        await snap('played');
        const end=await state(),metrics=await report();
        console.log(id,metrics);
        assert.deepEqual(errors,[]);assert.deepEqual(metrics.errors,[]);
        assert.ok(metrics.shots>0&&metrics.weather>0);
        assert.notEqual(metrics.fog[0],metrics.fog[1]);
        assert.equal(metrics.restored,metrics.frames);
        if(id!=='sky'){
          assert.ok(metrics.casts[0].changed>0);
          assert.equal(metrics.casts[0].from,id==='relay'?'#ff6924':'#2f8f8a');
        }
        const afterInput=metrics.shots;
        await page.keyboard.press('Escape');
        if(id==='relay'){assert.equal(await page.evaluate(()=>__GA__.status()),'paused');await page.keyboard.press('Escape');}
        const stop=await report();
        await page.waitForFunction(n=>document.documentElement.gaEngine.frames>n+3,stop.frames);
        assert.equal((await report()).shots,stop.shots);
        assert.equal(stop.shots,afterInput);
        fs.writeFileSync(path.join(base,id+'.json'),JSON.stringify({initial,end,metrics}));
      }
    }catch(e){console.error(await report());await snap('failure');throw e;}
    finally{await page.close();await server.close();}
    const metrics=id==='sky'?await measure(root,kit.callbacks.entry,true):null;
    ga('project','bind',root,'--undo','--json');
    if(metrics){
      const original=await measure(root,kit.callbacks.entry,false);
      fs.writeFileSync(path.join(base,'timing.json'),JSON.stringify({bound:metrics,original}));
    }
    for(const f of fs.readdirSync(path.join(src,'game'),{recursive:true})){
      if(!/\.m?js$/.test(f))continue;
      assert.ok(fs.readFileSync(path.join(root,'game',f)).equals(fs.readFileSync(path.join(src,'game',f))),f);
    }
    assert.doesNotMatch(fs.readFileSync(path.join(root,kit.callbacks.entry),'utf8'),/ga-engine-/);
  }
}finally{await browser.close();}
