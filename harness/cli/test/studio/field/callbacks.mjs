// No page script injection, source patching or game method calls for input.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
import {serve} from '../../../../core/runtime.mjs';
import {act} from '../../../../../games/traffic/agents/informed.mjs';

const [out,pkg='.',...selected]=process.argv.slice(2);
const base=path.resolve(out);
fs.mkdirSync(base);
const ga=(...args)=>execFileSync(process.execPath,[path.resolve(pkg,'harness/cli/ga.mjs'),...args],{encoding:'utf8'});
const browser=await chromium.launchPersistentContext(path.join(base,'profile'),{
  executablePath:process.env.GA_HEADLESS_SHELL,headless:true,hasTouch:true,deviceScaleFactor:1,viewport:{width:480,height:360},
  args:['--use-mock-keychain',...(process.env.GA_TEST_METAL==='1'?['--enable-gpu','--use-gl=angle','--use-angle=metal']:['--use-angle=swiftshader','--enable-unsafe-swiftshader'])]
});
try{
  for(const id of selected.length?selected:['traffic','garden','sky','orbit']){
    const root=path.join(base,'copy-'+id),src=path.resolve('games',id);
    const brief='手机触控、音效、中英字幕';
    const existing=['garden','orbit'].includes(id);
    if(existing)fs.cpSync(src,root,{recursive:true});
    ga('start',root,brief,'--mode','native','--offline','--again','--json');
    if(existing)ga('project','bind',root,'--json');
    else{
      const {freezeBrief}=await import(path.resolve(pkg,'harness/cli/lib/creation/composer.mjs'));
      await freezeBrief(root);
      ga('init',root,'--adopt','--from',src,'--id','copy-'+id,'--title','copy-'+id);
    }
    const kit=JSON.parse(ga('next',root,'--offline','--json')).creationKit;
    console.log(id,kit.callbacks);
    assert.equal(kit.callbacks.state,'linked');
    const server=await serve(root,{scope:'game'}),page=await browser.newPage();
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.warn(e.message);});
    try{
      await page.goto(server.base+'/'+kit.callbacks.entry,{timeout:120000});
      console.log('WebGL',await page.evaluate(()=>{
        const gl=document.createElement('canvas').getContext('webgl2'),ext=gl?.getExtension('WEBGL_debug_renderer_info');
        return ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'unavailable';
      }));
      const host=page.locator('[data-ga-controls]');
      await page.waitForFunction(()=>document.querySelector('[data-ga-controls]')?.report.state==='active',null,{timeout:120000});
      const state=()=>page.evaluate(()=>window.__GA__.state());
      const tap=key=>host.locator('[data-action="'+key+'"]').tap({timeout:120000});
      await host.locator('summary').tap({timeout:120000});
      await page.waitForFunction(()=>document.querySelector('[data-ga-controls]').shadowRoot.querySelector('details').open,null,{timeout:30000});
      const initial=await state(); console.log(id,'opened');
      if(id==='traffic'){
        for(let i=0;i<100;i++){
          const input=await page.evaluate(()=>({status:__GA__.status(),observation:GAME_RULES.env.observe(__GA__.state()),legal:__GA__.legalActions()}));
          if(input.status!=='playing')break;
          await tap('step:'+act(input)); if(i%5===0)console.log('turn',i);
        }
        assert.equal(await page.evaluate(()=>__GA__.status()),'won');
      }else if(id==='garden'){
        await tap('key:1');await tap('key:2');
        await page.waitForFunction(()=>!__GA__.state().busy&&__GA__.state().pours===1);
        await tap('key:2');await tap('key:3');
        await page.waitForFunction(()=>__GA__.state().win);
        assert.equal((await state()).pours,2);
      }else if(id==='sky'){
        await tap('key:ArrowUp');assert.ok((await state()).aim.y>initial.aim.y);
        await tap('key:Space');
        await page.waitForFunction(()=>__GA__.state().mode==='caught',null,{timeout:120000});
      }else{
        await tap('step:coast');assert.equal((await state()).turn,initial.turn+1);
      }
      const end=await state();
      await page.screenshot({path:path.join(base,id+'.png')});
      if(id==='traffic'){
        assert.equal(end.turn,40);
        assert.equal(await host.locator('button').count(),1);
      }
      await tap('reset');
      const reset=await state();
      for(const k of ['turn','pours','attempts'])if(k in initial)assert.equal(reset[k],initial[k]);
      const report=await host.evaluate(el=>el.report);
      console.log(id,report);
      assert.deepEqual(errors,[]);assert.deepEqual(report.errors,[]);
      assert.equal(report.actions,({traffic:41,garden:5,sky:3,orbit:2})[id]);
      assert.equal(report.events.reset,1);
      assert.ok(report.voices>0);
      if(id==='traffic')assert.equal(report.events.won,1);
      const caption=await host.locator('output').textContent();
      assert.match(caption,/^(重玩|Restart)$/);
      fs.writeFileSync(path.join(base,id+'.json'),JSON.stringify({initial,end,reset,report}));
    }catch(error){
      console.error(error.message,await page.locator('[data-ga-controls]').evaluate(h=>({report:h.report,open:h.shadowRoot.querySelector('details').open,box:h.getBoundingClientRect().toJSON()}),null,{timeout:3000}).catch(()=>null));
      await page.screenshot({path:path.join(base,id+'-failure.png')});
      throw error;
    }finally{await page.close();await server.close();}
  }
}finally{await browser.close();}
