import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
import {serve} from '../../core/runtime.mjs';
import {projectHost} from '../../capabilities/index.mjs';

const root=fileURLToPath(new URL('../../../',import.meta.url));
const host=projectHost();
const cli=(...args)=>JSON.parse(execFileSync(process.execPath,[path.join(root,'harness/cli/ga.mjs'),...args,'--json'],{encoding:'utf8',maxBuffer:8e6}));
function temp(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ga-folio-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}
async function browser(t,dir){
  const instance=await chromium.launch({headless:true,args:['--use-mock-keychain','--enable-unsafe-swiftshader']});
  const server=await serve(dir);
  t.after(async()=>{await instance.close();await server.close();});
  return {instance,base:server.base};
}

test('Folio selection is explicit, editable and closed to unknown assets',()=>{
  const pick=text=>host.compose(text).recipe.jobs.find(j=>j.tool==='effects')?.input;
  assert.equal(pick('赛道，加霓虹隧道特效').id,'folio-ion-run');
  assert.equal(pick('underwater caustics').id,'folio-abyssal');
  assert.equal(pick('weather, no fireworks'),undefined);
  assert.equal(pick('赛车，不要极光特效'),undefined);
  assert.equal(pick('mobile puzzle'),undefined);
  const recipe=host.compose('meteor shower').recipe;
  const config=recipe.jobs[0].input;
  config.opacity=.13;
  assert.equal(host.compose(recipe).recipe.jobs[0].input.opacity,.13);
  assert.throws(()=>host.invoke('effects','build',{...config,fps:300}));
  assert.throws(()=>host.invoke('effects','build',{...config,id:'folio-unknown'}));
});

test('all thirty selected modules compile, draw, respond and release on WebGL2',async t=>{
  const dir=temp(t);
  fs.writeFileSync(path.join(dir,'index.html'),'<body></body>');
  const choices=host.discover().creation.find(r=>r.tool==='effects').choices;
  assert.equal(new Set(choices.map(x=>x.id)).size,30);
  const {instance,base}=await browser(t,dir);
  const page=await instance.newPage();
  await page.goto(base+'/index.html');
  const hashes=new Set();
  for(const {id} of choices){
    const out=path.join(dir,id);
    const plan=host.compose(id,{out});
    assert.equal(plan.recipe.jobs[0].input.id,id);
    const hash=await page.evaluate(async id=>{
      const {create}=await import('./'+id+'/web/effect.mjs');
      const canvas=document.createElement('canvas');
      canvas.width=96;canvas.height=64;
      const fx=create(canvas),gl=canvas.getContext('webgl2');
      const draw=()=>{
        fx.draw(.1);
        const pixels=new Uint8Array(96*64*4);
        gl.readPixels(0,0,96,64,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        if(gl.getError()!==gl.NO_ERROR)throw Error(id);
        const red=pixels.filter((_,i)=>i%4===0);
        if(new Set(red).size<3)throw Error('flat '+id);
        return pixels.reduce((a,b)=>Math.imul(a^b,16777619),2166136261);
      };
      const before=draw();
      fx.walk(.89,.16);fx.action();
      const after=draw();
      if(before===after||!fx.state.active||fx.state.x<=0)throw Error('static '+id);
      fx.dispose();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return before;
    },id);
    hashes.add(hash);
  }
  assert.equal(hashes.size,30);
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.deepEqual(await page.evaluate(async()=>{
    const {mount}=await import('./folio-abyssal/web/effect.mjs');
    const mounted=mount();
    const active=mounted.canvas.isConnected;
    mounted.canvas.dispatchEvent(new Event('webglcontextlost'));
    const removed=!mounted.canvas.isConnected;
    const original=HTMLCanvasElement.prototype.getContext;
    try{
      HTMLCanvasElement.prototype.getContext=()=>null;
      const fallback=mount();
      return [active,removed,fallback.error.message,document.querySelectorAll('canvas').length];
    }finally{HTMLCanvasElement.prototype.getContext=original;}
  }),[true,true,'WebGL2 required',0]);
});

test('new and existing games mount effects without modifying their controls, and undo cleanly',async t=>{
  const dir=temp(t),{instance,base}=await browser(t,dir);
  for(const [game,brief,id] of [['sky','极光特效','folio-boreal'],['garden','fireworks and touch controls','folio-fireworks'],['bridge','meteor shower','folio-cometfall']]){
    const dest=path.join(dir,game),src=path.join(root,'games',game);
    if(game==='sky'){
      cli('start',dest,brief,'--again','--offline');
      for(const file of ['ga.json','game'])fs.cpSync(path.join(src,file),path.join(dest,file),{recursive:true});
    }else fs.cpSync(src,dest,{recursive:true});
    const entry=path.join(dest,'game/index.html'),original=fs.readFileSync(entry);
    if(game==='sky')assert.equal(cli('next',dest,'--offline').creationKit.callbacks.state,'linked');
    else{
      cli('start',dest,brief,'--offline');
      assert.deepEqual(fs.readFileSync(entry),original);
      assert.equal(cli('project','bind',dest).callbacks.state,'linked');
    }
    assert.equal(cli('project','bind',dest).callbacks.state,'linked');
    const page=await instance.newPage({viewport:{width:800,height:450}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(90000);
    await page.goto(base+'/'+game+'/game/index.html');
    await page.waitForFunction(()=>window.__GA__?.state&&document.querySelector('[data-ga-effect]'),null,{polling:100});
    const status=await page.evaluate(()=>{
      const c=document.querySelector('[data-ga-effect]');
      return [c.dataset.gaEffect,c.width,document.elementFromPoint(32,32)!==c,!!window.__GA__.state(),document.querySelectorAll('[data-ga-effect]').length];
    });
    assert.deepEqual(status,[id,720,true,true,1]);
    await page.mouse.click(32,32);
    const input=await page.evaluate(()=>{
      const game=window.__GA__;
      const initial=game.state();
      game.reset();
      return typeof initial===typeof game.state();
    });
    assert.ok(input);
    await page.setViewportSize({width:360,height:640});
    await page.waitForFunction(()=>document.querySelector('[data-ga-effect]').height===640);
    assert.deepEqual(errors,[]);
    await page.close();
    assert.equal(cli('project','bind',dest,'--undo').callbacks.state,'disabled');
    assert.deepEqual(fs.readFileSync(entry),original);
  }
});
