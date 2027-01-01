import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {projectHost} from '../lib/project/index.mjs';
import {duel} from '../lib/project/production/duel.mjs';
const host=projectHost();
const sample=name=>JSON.parse(fs.readFileSync(new URL('../lib/project/production/examples/'+name+'.json',import.meta.url)));
function build(tool,input=sample(tool)){
  const result=host.invoke(tool,'build',input);
  return Object.fromEntries(result.files.map(({name,content})=>[name,name.endsWith('.json')?JSON.parse(content):content]));
}

test('loop evidence, costing and revisions travel together',()=>{
  const input=sample('preflight'),out=build('preflight',input);
  assert.equal(out['cost.json'].total,1875);
  assert.equal(out['cost.json'].version,out['trials.json'].version);
  assert.deepEqual(out['trials.json'].trials.map(t=>t.won),[true,false]);
  input.design.revision++;
  assert.throws(()=>build('preflight',input),/Stale/);
  input.design.revision--;
  input.tests[0].actions.shift();
  assert.throws(()=>build('preflight',input),/Illegal/);
});

test('player replay and compare-before-edit keep placed objects or reject',()=>{
  const input=sample('graybox'),out=build('graybox',input);
  const route=out['routes.json'];
  assert.equal(route.runs[0].visits['1,2'],2);
  input.routes.push({player:'runner',steps:route.shortest.slice(1)});
  input.edits.push({at:[4,1],expected:'#',value:'.'});
  const next=build('graybox',input);
  assert.deepEqual(next['layout.json'].objects,input.objects);
  assert.ok(next['routes.json'].runs[1].finished);
  assert.notEqual(next['routes.json'].layout,route.layout);
  input.edits.push({at:[2,2],expected:'.',value:'#'});
  assert.throws(()=>build('graybox',input),/hand placement/);
  input.edits.pop();
  input.edits.push(input.edits[0]);
  assert.throws(()=>build('graybox',input),/Stale/);
});

test('old gear upgrades once, skill dependencies and socket restrictions hold',()=>{
  const input=sample('loadout'),out=build('loadout',input);
  assert.equal(out['saves.json'][0].worn[0].item,'foil');
  assert.equal(out['fighters.json'][0].attack,24);
  assert.deepEqual(build('loadout',{...input,saves:out['saves.json']}),out);
  input.saves[0].learned.shift();
  assert.throws(()=>build('loadout',input),/Locked/);
  input.saves[0].learned=[];
  input.saves[0].worn[0].mods.push('ember');
  assert.throws(()=>build('loadout',input),/socket/);
});

test('loadout feeds paired trials, replay and non-dominated tradeoffs',()=>{
  const input=sample('loadout');
  const jobs=[{tool:'balance',from:{fighters:'loadout/fighters.json'}},{tool:'loadout',input}];
  const first=host.compose({jobs});
  assert.equal(host.compose(first.recipe).digest,first.digest);
  const report=build('balance',first.recipe.jobs[1].input);
  const {variants,battles}=report['comparison.json'];
  assert.equal(battles,4000);
  assert.ok(variants[0].metrics.worstGap>.45);
  assert.ok(variants[2].metrics.worstGap<.04&&variants[2].metrics.drawRate>.4);
  assert.deepEqual(variants[3].dominatedBy,['boost']);
  for(const r of report['replays.json'])assert.deepEqual(duel(r.left,r.right,r.seed),r.result);
  input.saves[0].worn=[];
  assert.equal(host.compose({jobs}).recipe.jobs[1].input.fighters[0].attack,14);
  jobs[1].from={saves:'balance/replays.json'};
  assert.throws(()=>host.compose({jobs}),/Cycle/);
  delete jobs[1].from;
  jobs[0].from.fighters='loadout/../saves.json';
  assert.throws(()=>host.compose({jobs}),/Invalid bundle link/);
});

import os from 'node:os';
import path from 'node:path';
import {sync} from '../lib/project/production/sync.mjs';
import {verify} from '../lib/project/production/ugc-check.mjs';
import {replay} from '../lib/project/production/spectate.mjs';
import {recall} from '../lib/project/production/evolve.mjs';

test('moderated remix, rollback, tamper detection and withdrawal',()=>{
  const input=sample('ugc');
  const linked=host.compose({jobs:[{tool:'ugc',from:{layout:'graybox/layout.json'}},{tool:'graybox'}]});
  assert.deepEqual(linked.recipe.jobs[1].input.layout,input.layout);
  const out=build('ugc',input),release=out['release.json'],manifest=out['manifest.json'];
  assert.equal(release.version,2);
  assert.deepEqual(release.credits,['Lee','Sam']);
  assert.equal(verify(manifest,release).tiles[1][4],'.');
  release.credits.pop();
  assert.throws(()=>verify(manifest,release),/mismatch/);
  input.events.push({action:'withdraw',actor:'Kai',version:2,note:'Author request',changes:[]});
  assert.ok(!build('ugc',input)['release.json']);
  input.events[5].actor='Sam';
  assert.throws(()=>build('ugc',input),/Independent/);
  input.events.splice(5,1);
  assert.throws(()=>build('ugc',input),/approval/);
});

test('ranked queue, season resets and spectator stream match tournament replays',()=>{
  const input=sample('league'),out=build('league',input);
  const archive=out['seasons.json'].archive;
  assert.deepEqual(archive.map(s=>s.champion),['Ash','Bea']);
  assert.ok(archive[1].opening[0].rating<archive[0].standings[0].rating);
  for(const [i,game] of out['matches.json'].entries())
    assert.deepEqual(replay(game),out['spectators.json'][i].frames);
  input.seasons[1].games.pop();
  assert.deepEqual(build('league',input)['seasons.json'].pending.pair,['Ash','Bea']);
  input.seasons[0].games[0].events[1].tick=1;
  assert.throws(()=>build('league',input),/score event/);
});

test('incomplete follow-up and nonrandom arms stay descriptive',()=>{
  const input=sample('study'),report=build('study',input)['study.json'];
  assert.equal(report.overall.difference,.5);
  assert.ok(Math.abs(report.inference.twoSidedP-0.0697785187)<1e-9);
  assert.equal(report.segments.length,4);
  input.outcomes[0].days=4;
  assert.equal(build('study',input)['study.json'].inference,null);
  input.outcomes[0].days=7;
  input.outcomes[0].arm='B';
  assert.throws(()=>build('study',input),/drift/);
  input.mode='observational';
  assert.equal(build('study',input)['study.json'].inference,null);
});

test('save and resume reproduce long-term decisions with no duplicate event',()=>{
  const input=sample('society');
  const expected=build('society',input)['snapshot.json'];
  for(const until of [2,5,10]){
    const snapshot=build('society',{...input,until})['snapshot.json'];
    assert.deepEqual(build('society',{...input,snapshot,events:[]})['snapshot.json'],expected);
    assert.throws(()=>build('society',{...input,snapshot,events:[{...input.events[0],tick:11}]}),/duplicate/);
  }
  const memory=recall(expected,'Eddy','Piper');
  assert.equal(memory.trust,55);
  assert.equal(memory.memories[0].kind,'rescue');
  assert.equal(build('society',{...input,events:[]})['snapshot.json'].world.stock,0);
});

test('typed exports, cross-directory update, rollback, and edit conflicts',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ga-tables-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const out=path.join(root,'out'),dirs=['web','unity','godot'].map(id=>path.join(root,id));
  for(const dir of dirs)fs.mkdirSync(dir);
  host.compose({jobs:[{tool:'tables'}]},{out});
  const folder=path.join(out,'tables');
  const files=dirs.map(d=>path.join(d,'ga-config.json'));
  sync(folder,0,1,dirs,true);
  assert.ok(!files.some(f=>fs.existsSync(f)));
  for(const [from,to] of [[0,1],[1,2],[2,1]]){
    sync(folder,from,to,dirs);
    for(const file of files)assert.equal(JSON.parse(fs.readFileSync(file)).tables[1].data[0].attack,to+5);
  }
  fs.writeFileSync(files[2],'hand edit');
  assert.throws(()=>sync(folder,1,2,dirs),/Conflict/);
  assert.equal(JSON.parse(fs.readFileSync(files[0])).revision,1);
  assert.equal(fs.readFileSync(files[2],'utf8'),'hand edit');
  const input=sample('tables');
  input.history[0].sheets[1].rows[0][1]='missing';
  assert.throws(()=>build('tables',input),/Gear!R2C2/);
});

import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {identify,render} from '../lib/project/production/cut.mjs';
import {projectKit} from '../../capabilities/creation.mjs';

test('marketing rollup checks window and capture provenance before encoding',t=>{
  const input=sample('marketing'),result=build('marketing',input);
  assert.deepEqual(result['wishlist.json'].channels[0],{channel:'direct',visits:400,added:32,removed:3,net:29,addsPerVisit:.08});
  input.shots[1].end++;
  assert.throws(()=>build('marketing',input),/outside/);
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ga-cut-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const dir=path.join(root,'game'),frames=path.join(root,'frames'),out=path.join(root,'out');
  fs.mkdirSync(dir);fs.mkdirSync(frames);
  fs.writeFileSync(path.join(dir,'game.js'),'v1');
  fs.writeFileSync(path.join(frames,'000000.png'),Buffer.from('89504e470d0a1a0a','hex'));
  input.shots=[{start:0,end:1,caption:'Demo'}];
  input.capture=identify(dir,frames);
  host.compose({jobs:[{tool:'marketing',input}]},{out});
  fs.appendFileSync(path.join(dir,'game.js'),'changed');
  assert.throws(()=>render(path.join(out,'marketing'),dir,frames,path.join(root,'delivery')),/Mismatch build/);
});

test('ten-tool creation and takeover retain edits across offline turns',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ga-design-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const brief='GDD、灰盒、捏脸、数值平衡、UGC、排位、玩家研究、Excel、世界演化、预告片';
  const run=(...args)=>JSON.parse(execFileSync(process.execPath,[fileURLToPath(new URL('../ga.mjs',import.meta.url)),...args,'--offline','--json'],{encoding:'utf8',maxBuffer:5e6}));
  const fresh=path.join(root,'new');
  const kit=run('start',fresh,brief,'--again','--mode','guided').creationKit;
  assert.equal(kit.tools.length,10);
  assert.equal(kit.state,'waiting-for-game');
  const game=path.join(root,'bridge');
  fs.cpSync(new URL('../../../games/bridge/',import.meta.url),game,{recursive:true});
  const entry=path.join(game,'game/index.html'),before=fs.readFileSync(entry);
  const takeover=run('start',game,brief,'--mode','native').creationKit;
  assert.equal(takeover.state,'built');
  assert.deepEqual(takeover.tools,kit.tools);
  const folder=path.join(game,takeover.directory);
  const web=await import(path.join(folder,'web/index.mjs'));
  assert.equal(web.graybox.navigate(web.graybox.layout).finished,true);
  const file=path.join(folder,'preflight/GDD.md');
  fs.appendFileSync(file,'Manual decision');
  assert.equal(projectKit(game,{install:true}).state,'edited');
  assert.equal(run('next',game).creationKit.state,'edited');
  assert.match(fs.readFileSync(file,'utf8'),/Manual decision$/);
  assert.deepEqual(fs.readFileSync(entry),before);
});

test('automatic pipeline publishes only live design assets and never falls back to private recipes',()=>{
  const recipe=sample('design');
  assert.equal(host.compose(recipe).recipe.jobs.length,10);
  recipe.jobs.push({tool:'pipeline'});
  const paths=()=>host.compose(recipe).recipe.jobs.at(-1).input.assets.map(a=>a.path).sort();
  const publicFiles=['graybox/layout.json','graybox/layout.tscn','tables/config.json'];
  assert.deepEqual(paths(),[...publicFiles,'ugc/manifest.json','ugc/release.json']);
  const saved=host.compose(recipe).recipe;
  const ugc=sample('ugc');
  ugc.events.push({action:'withdraw',actor:'Kai',version:2,note:'Author request',changes:[]});
  recipe.jobs.find(j=>j.tool==='ugc').input=ugc;
  assert.deepEqual(paths(),publicFiles);
  saved.jobs.find(j=>j.tool==='ugc').input=ugc;
  const revised=host.compose(saved).recipe;
  assert.deepEqual(revised.jobs.at(-1).input.assets.map(a=>a.path).sort(),publicFiles);
  assert.deepEqual(host.compose(revised).recipe,revised);
  saved.jobs.at(-1).input.assets.pop();
  assert.throws(()=>host.compose(saved),/Edited asset list/);
  assert.throws(()=>host.compose({jobs:[{tool:'study'},{tool:'pipeline'}]}),/No distributable/);
  assert.doesNotMatch(build('preflight')['loop.mjs'],/budget|comparisons|tasks/);
});

test('a failed second table installation restores every previous revision',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ga-interrupted-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const out=path.join(root,'out'),dirs=['first','second'].map(name=>path.join(root,name));
  for(const dir of dirs)fs.mkdirSync(dir);
  host.compose({jobs:[{tool:'tables'}]},{out});
  const bundle=path.join(out,'tables');
  sync(bundle,0,1,dirs);
  const link=fs.linkSync;
  t.mock.method(fs,'linkSync',(source,target)=>{
    if(path.dirname(target)===fs.realpathSync(dirs[1]))throw Error('Simulated disk failure');
    return link(source,target);
  });
  assert.throws(()=>sync(bundle,1,2,dirs),/disk failure/);
  t.mock.restoreAll();
  for(const dir of dirs){
    assert.deepEqual(fs.readdirSync(dir),['ga-config.json']);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'ga-config.json'))).revision,1);
  }
  assert.equal(sync(bundle,1,2,dirs).revision,2);
});

import {select} from '../../capabilities/compose.mjs';

test('skill menu, tuning and moderated layouts follow a joint brief across edits',async t=>{
  const plan=select('技能树、数值平衡、灰盒、UGC、增强现实，不要内购');
  const selected=Object.fromEntries(plan.jobs.map(j=>[j.tool,j]));
  assert.deepEqual(Object.keys(selected).sort(),['balance','graybox','hud','loadout','spatial','ugc']);
  assert.equal(selected.spatial.input.mode,'ar');
  const first=host.compose(plan).recipe;
  const input=first.jobs.find(j=>j.tool==='loadout').input;
  input.catalog.skills.reverse();
  input.catalog.items[0].attack++;
  input.catalog.skills.find(s=>s.id==='rush').id='sprint';
  input.saves[0].learned[1]='sprint';
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ga-menu-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const out=path.join(root,'result');
  const second=host.compose(first,{out});
  const web=await import(path.join(out,'web/index.mjs'));
  assert.deepEqual(web.hud.design.skills.map(s=>s.id),['lunge','sprint']);
  assert.deepEqual(web.hud.design.skills[1].requires,['lunge']);
  assert.equal(web.hud.design.items[0].action,'foil');
  assert.doesNotMatch(JSON.stringify(web.hud.design),/Piper|Eddy/);
  assert.equal(second.recipe.jobs.find(j=>j.tool==='balance').input.fighters[0].attack,25);
  assert.deepEqual(second.recipe.jobs.find(j=>j.tool==='ugc').input.layout,web.graybox.layout);
  assert.equal(host.compose(second.recipe).digest,second.digest);
  const independent=host.compose({jobs:[{tool:'loadout'},{tool:'hud'}]});
  assert.deepEqual(independent.recipe.jobs[1].input,sample('hud'));
});

import {workerBrowser} from './worker-browser.mjs';
const getBrowser=workerBrowser();

test('twenty-tool bilingual kit binds a live skill menu to a migrated profile',async t=>{
  const zh='GDD、灰盒、捏脸、数值平衡、UGC、排位、玩家研究、Excel、世界演化、预告片、背包、商城、专用服务器、创意工坊、好友、反作弊、热更新、面部表演、头显、主机适配';
  const en='GDD, graybox, loadout, balance lab, UGC, ranked ladder, player research, Excel, world evolution, trailer, HUD, IAP, dedicated server, Steamworks, party invites, fair play, crash reports, mocap, OpenXR, Xbox';
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ga-joint-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const out=path.join(root,'out');
  const kit=host.compose(zh,{out});
  assert.equal(kit.builds.length,20);
  assert.equal(host.compose(en).digest,kit.digest);
  const local=await host.serveLocal(kit.recipe,{dir:path.join(root,'private'),play:true});
  try{
    assert.ok(['ugc','hud','fleet','social','commerce','fairplay'].every(tool=>local.tools.includes(tool)));
    assert.equal((await fetch(local.playUrl)).status,200);
  }finally{await local.close();}
  const context=await (await getBrowser()).newContext({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block'});
  t.after(()=>context.close());
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!=='http://test.local')return route.abort();
    if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="en"><body></body></html>'});
    if(!/^\/[a-z-]+\.mjs$/.test(url.pathname))return route.abort();
    return route.fulfill({path:path.join(out,'web',url.pathname.slice(1)),contentType:'text/javascript'});
  });
  await page.goto('http://test.local/');
  await page.evaluate(async save=>{
    const {hud,loadout}=await import('/index.mjs');
    const {equip,catalog}=loadout;
    save.learned=[];
    let hero=equip(catalog,save);
    const game={
      state:()=>({level:hero.profile.level,skills:hero.profile.learned}),
      legalActions:()=>catalog.skills.filter(s=>s.job===hero.profile.job).map(s=>s.id),
      step(id){hero=equip(catalog,{...hero.profile,learned:[...hero.profile.learned,id]});}
    };
    window.profile=()=>hero;
    hud.mount(game);
  },sample('loadout').saves[0]);
  await page.getByRole('button',{name:/Menu/}).tap();
  await page.getByRole('button',{name:'Skills'}).tap();
  const rush=page.locator('[data-action="rush"]');
  assert.equal(await rush.isDisabled(),true);
  await page.locator('[data-action="lunge"]').tap();
  await rush.tap();
  const {profile,stats,points}=await page.evaluate(()=>window.profile());
  assert.equal(profile.version,2);
  assert.equal(profile.worn[0].item,'foil');
  assert.deepEqual(profile.learned,['lunge','rush']);
  assert.equal(points,0);
  assert.equal(stats.attack,kit.recipe.jobs.find(j=>j.tool==='balance').input.fighters[0].attack);
  assert.deepEqual(errors,[]);
});

import {randomUUID,createHash} from 'node:crypto';
import {client} from '../lib/workshop/client.mjs';

test('UGC binds authors to separate local sessions and preserves reviewed distribution across restart',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ga-moderation-'));
  const input=sample('ugc'),events=input.events.splice(0);
  const recipe={jobs:[{tool:'ugc',input,from:{layout:'graybox/layout.json'}},{tool:'graybox'}]};
  const passwords=new Map(['Lee','Sam','Robin','Kai','Viewer'].map(user=>[user,randomUUID()]));
  let server;
  t.after(async()=>{await server?.close();fs.rmSync(dir,{recursive:true,force:true});});
  const connect=async(user,op='register')=>{
    const session=client(server.url);
    await session.call(op,{user,password:passwords.get(user)});
    return body=>session.call('extension',{tool:'ugc',body});
  };
  server=await host.serveLocal(recipe,{dir});
  assert.deepEqual(server.tools,['ugc']);
  const callers={};
  for(const user of passwords.keys())callers[user]=await connect(user);
  const release={op:'release'},source={op:'source'};
  assert.deepEqual(await callers.Viewer(release),{manifest:null,release:null});
  await assert.rejects(()=>callers.Viewer(source),{status:403});
  const append=(user,revision,event)=>callers[user]({op:'append',revision,event});
  await assert.rejects(()=>append('Sam',0,events[0]),/without actor/);
  const [{actor,...submit}]=events;
  await assert.rejects(()=>append('Sam',0,submit),/draft author/);
  const race=await Promise.allSettled([append(actor,0,submit),append(actor,0,submit)]);
  assert.equal(race.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(race.find(r=>r.status==='rejected').reason.status,409);
  const pending=await callers.Robin(source);
  await assert.rejects(()=>callers.Viewer({op:'review',version:1}),{status:403});
  await assert.rejects(()=>callers.Robin({op:'review',version:99}),{status:400});
  const preview=await callers.Robin({op:'review',version:1});
  assert.equal(preview.state,'pending');
  assert.equal(preview.subject,pending.versions[0].digest);
  assert.deepEqual(preview.payload.layout,pending.source.layout);
  assert.deepEqual(await callers.Viewer(release),{manifest:null,release:null});
  assert.equal(pending.versions[0].digest,events[1].subject);
  const approve={action:'approve',version:1,note:'Check',changes:[]};
  await assert.rejects(()=>append('Robin',1,approve),/digest/);
  await assert.rejects(()=>append('Robin',1,{...approve,subject:'0'.repeat(64)}),/digest/);
  assert.equal((await callers.Robin(source)).revision,1);
  await assert.rejects(()=>append(actor,1,{...approve,subject:pending.versions[0].digest}),/Independent/);
  for(const [i,{actor,...event}] of events.entries()){
    if(i===0)continue;
    assert.deepEqual(await append(actor,i,event),{revision:i+1});
    if(event.action==='submit'&&event.version===2){
      const remix=await callers.Robin({op:'review',version:2});
      assert.equal(remix.subject,events[i+1].subject);
      assert.equal(remix.payload.layout.tiles[1][4],'.');
      assert.deepEqual(remix.payload.credits,['Lee','Sam']);
      assert.equal(remix.payload.parent,preview.subject);
      assert.equal((await callers.Viewer(release)).release.version,1);
    }
    if(event.action==='publish')assert.equal((await callers.Viewer(release)).release.version,event.version);
  }
  const published=await callers.Viewer(release);
  assert.deepEqual(Object.keys(published),['manifest','release']);
  assert.deepEqual(published.release.credits,['Lee','Sam']);
  assert.equal(published.release.version,2);
  assert.ok(verify(published.manifest,published.release));
  await server.close();server=null;
  const edited=structuredClone(recipe);
  edited.jobs[0].input.publisher='Sam2';
  await assert.rejects(()=>host.serveLocal(edited,{dir}),/Different UGC seed/);
  recipe.jobs[0].input.reviewVersion=1;
  server=await host.serveLocal(recipe,{dir});
  callers.Kai=await connect('Kai','login');
  callers.Viewer=await connect('Viewer','login');
  assert.deepEqual(await callers.Viewer(release),published);
  const saved=await callers.Kai(source);
  assert.equal(Object.hasOwn(saved.source,'reviewVersion'),false);
  assert.deepEqual(saved.source.events,events);
  assert.deepEqual(build('ugc',saved.source)['release.json'],published.release);
  await append('Kai',saved.revision,{action:'withdraw',version:2,note:'Removed',changes:[]});
  assert.deepEqual(await callers.Viewer(release),{manifest:null,release:null});
});

import {compile,discover} from '../lib/project/production/compile.mjs';
import {packageWeb} from '../lib/project/production/web-build.mjs';

function workspace(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ga-design-regression-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return file=>path.join(dir,file);
}

test('saved packaging jobs cannot carry private inputs into either runtime, including legacy fallback lists',async t=>{
  const p=workspace(t);
  const fresh=host.compose('HUD, packaging').recipe;
  const legacy=structuredClone(fresh);
  const pipeline=legacy.jobs.find(j=>j.tool==='pipeline');
  delete pipeline.derivedAssets;
  pipeline.input.assets=[{name:'recipe',path:'recipe.json',deps:[]}];
  for(const [i,recipe] of [legacy,fresh].entries()){
    const study=sample('study');
    study.population[0].id='ReviewCanary';
    study.outcomes=[];
    recipe.jobs.push({tool:'study',input:study});
    assert.throws(()=>host.compose(recipe),/No distributable|Private asset/);
    recipe.jobs.push({tool:'graybox'});
    const dir=p('kit'+i),out=p('out'+i);
    const result=host.compose(recipe,{out:dir});
    assert.deepEqual(host.compose(result.recipe).recipe,result.recipe);
    const manifest=JSON.parse(fs.readFileSync(dir+'/pipeline/manifest.json'));
    assert.deepEqual(manifest.assets.map(a=>a.path).sort(),['graybox/layout.json','graybox/layout.tscn']);
    compile(manifest,dir,out);
    const web=await import(out+'/assets.mjs');
    assert.deepEqual(web.default,JSON.parse(fs.readFileSync(out+'/assets.json')));
    for(const f of fs.readdirSync(out))assert.ok(!fs.readFileSync(out+'/'+f).includes('ReviewCanary'),f);
    assert.match(fs.readFileSync(dir+'/recipe.json','utf8'),/ReviewCanary/);
    const edited=result.recipe.jobs.find(j=>j.tool==='pipeline');
    edited.input.assets.pop();
    assert.throws(()=>host.compose(result.recipe),/Edited asset list/);
  }
});

test('manual, transitive and web inputs reject private kit files before emitting anything',async t=>{
  const p=workspace(t);
  const manifest=file=>({version:2,targets:['web'],assets:[{name:'x',path:file,deps:[]}]});
  fs.writeFileSync(p('recipe.json'),'{"private":true}');
  fs.writeFileSync(p('view.gd'),'var info=load("res://recipe.json")');
  for(const file of ['recipe.json','RECIPE.JSON','ugc/history.json','ugc/source.json','study/allocation.json','study/study.json','loadout/saves.json','marketing/wishlist.json']){
    const {version,...input}=manifest(file);
    assert.throws(()=>host.invoke('pipeline','build',input),/Private asset/);
  }
  assert.throws(()=>compile(manifest('recipe.json'),p('.'),p('build')),/Private asset/);
  assert.throws(()=>discover(manifest('view.gd'),p('.')),/Private asset/);
  fs.writeFileSync(p('index.html'),'<script type="module" src="start.js"></script>');
  fs.writeFileSync(p('start.js'),'import data from "./recipe.json";console.log(data)');
  await assert.rejects(packageWeb(p('.'),'index.html',p('web')),/Private asset/);
  fs.writeFileSync(p('start.js'),'console.log(1)');
  await assert.rejects(packageWeb(p('.'),'index.html',p('web'),{publicFiles:['recipe.json']}),/Private asset/);
  assert.ok(!fs.existsSync(p('web'))&&!fs.existsSync(p('build')));
});

test('UGC review and publication bind the exact version, license, parent and hand placements',t=>{
  const p=workspace(t);
  const recipe=host.compose('graybox, UGC, packaging').recipe;
  const changed=structuredClone(recipe);
  changed.jobs.find(j=>j.tool==='graybox').input.objects[0].yaw+=90;
  assert.throws(()=>host.compose(changed,{out:p('stale')}),/digest/);
  assert.ok(!fs.existsSync(p('stale')));
  for(const change of [u=>u.license='New',u=>u.map='Another',u=>u.events[3].changes[0].at=[4,3],
    u=>delete u.events[1].subject,u=>delete u.events[2].subject,u=>delete u.events.at(-1).subject]){
    const input=sample('ugc');
    change(input);
    assert.throws(()=>build('ugc',input),/digest/);
  }
  const input=sample('ugc');
  input.layout.objects[0].yaw+=90;
  input.events.length=1;
  const subject=build('ugc',input)['history.json'].versions[0].digest;
  input.events.push({...sample('ugc').events[1],subject});
  assert.ok(!build('ugc',input)['release.json']);
  input.events.push({...sample('ugc').events[2],subject});
  const release=build('ugc',input);
  assert.equal(release['manifest.json'].digest,subject);
  assert.equal(verify(release['manifest.json'],release['release.json']).objects[0].yaw,135);
});

test('published UGC must remain paired and unmodified through incremental compilation',t=>{
  const p=workspace(t);
  host.compose('UGC, packaging',{out:p('kit')});
  const file=p('kit/ugc/release.json');
  const manifest=JSON.parse(fs.readFileSync(p('kit/pipeline/manifest.json')));
  compile(manifest,p('kit'),p('initial'));
  assert.throws(()=>compile({...manifest,assets:manifest.assets.slice(0,1)},p('kit'),p('partial')),/pair/);
  const release=JSON.parse(fs.readFileSync(file));
  release.layout.objects[0].yaw++;
  fs.writeFileSync(file,JSON.stringify(release));
  assert.throws(()=>compile(manifest,p('kit'),p('edited'),p('initial')),/mismatch/);
  const pair=p('kit/ugc/manifest.json');
  const rewritten=JSON.parse(fs.readFileSync(pair));
  rewritten.digest=createHash('sha256').update(JSON.stringify(release)).digest('hex');
  fs.writeFileSync(pair,JSON.stringify(rewritten));
  assert.throws(()=>compile(manifest,p('kit'),p('edited')),/mismatch/);
  assert.ok(!fs.existsSync(p('edited')));
});

test('private saves and per-player paths stay out of the automatic graph even through workshop links',t=>{
  const p=workspace(t);
  const study=sample('study');
  study.population[0].id='StudyCanary';
  study.outcomes=[];
  const input=sample('loadout');
  input.saves[0].id='PortraitCanary';
  host.compose({jobs:[{tool:'study',input:study},{tool:'backend',input:{starter:{coin:1}},from:{save:'study/allocation.json'}},
    {tool:'loadout',input},{tool:'collab'},{tool:'tables'},{tool:'pipeline'}]},{out:p('kit')});
  const read=key=>fs.readFileSync(p('kit/'+key+'.json'),'utf8');
  assert.match(read('backend/checkpoint'),/StudyCanary/);
  assert.match(read('collab/manifest'),/PortraitCanary/);
  const manifest=JSON.parse(read('pipeline/manifest'));
  assert.deepEqual(manifest.assets.map(a=>a.path),['tables/config.json']);
  compile(manifest,p('kit'),p('packed'));
  for(const f of fs.readdirSync(p('packed')))assert.doesNotMatch(fs.readFileSync(p('packed/'+f),'utf8'),/Canary/);
});

test('retention inference requires a matching frozen design even if arm assignments still match',()=>{
  const input=sample('study');
  delete input.frozenDesign;
  assert.equal(build('study',input)['study.json'].inference,null);
  const allocation=build('study',{...input,outcomes:[]})['allocation.json'];
  input.frozenDesign=allocation.design;
  assert.equal(build('study',input)['study.json'].inference.estimand,'Assigned B minus A retention');
  input.population[0].priorFailures++;
  assert.equal(build('study',input)['study.json'].inference,null);
  input.population[0].priorFailures--;
  input.threshold++;
  assert.equal(build('study',input)['study.json'].inference,null);
});

test('social snapshots reject changed rules, duplicate memory and non-resumable balances',async t=>{
  const p=workspace(t),input=sample('society');
  host.compose({jobs:[{tool:'society',input}]},{out:p('soc')});
  const runtime=await import(p('soc/web/evolve.mjs'));
  const snapshot=build('society',{...input,until:2})['snapshot.json'];
  const changed=structuredClone(input.rules);
  changed.upkeep++;
  assert.throws(()=>runtime.evolve(changed,snapshot,[],3),/rules/);
  assert.throws(()=>build('society',{...input,rules:changed,snapshot,events:[]}),/rules/);
  const resumed=runtime.evolve(runtime.rules,snapshot,[],input.until).state;
  assert.deepEqual(resumed,build('society',input)['snapshot.json']);
  snapshot.memories.push(snapshot.memories[0]);
  assert.throws(()=>build('society',{...input,snapshot,events:[]}),/memory/);
  input.snapshot.world.stock=1e12;
  input.events[0].kind='share';
  assert.throws(()=>build('society',input),/stock/);
});

test('typed worksheets distinguish Unity Int32 from portable long values',()=>{
  const input=sample('tables'),sheet=input.history[0].sheets[1];
  for(const value of ['2147483647','-2147483648']){
    sheet.rows[0][2]=value;
    assert.equal(build('tables',input)['config-1.json'].tables[1].data[0].attack,Number(value));
  }
  for(const value of ['2147483648','-2147483649']){
    sheet.rows[0][2]=value;
    assert.throws(()=>build('tables',input),/Gear!R2C3/);
  }
  sheet.columns[2]='attack:long';
  assert.equal(build('tables',input)['config-1.json'].tables[1].data[0].attack,-2147483649);
  sheet.rows[0][2]='9007199254740992';
  assert.throws(()=>build('tables',input),/Gear!R2C3/);
});

test('a private version preview reproduces the reviewed map without publishing a pending edit',()=>{
  const input=sample('ugc');
  input.events.length=9;
  const out=build('ugc',{...input,reviewVersion:2});
  const {review}=out['history.json'];
  assert.deepEqual(review.payload,out['release.json']);
  assert.equal(review.subject,out['manifest.json'].digest);
  assert.deepEqual(out['source.json'],input);
  const pending=build('ugc',{...input,reviewVersion:3})['history.json'].review;
  assert.equal(pending.state,'pending');
  assert.notEqual(pending.subject,review.subject);
  assert.equal(pending.subject,createHash('sha256').update(JSON.stringify(pending.payload)).digest('hex'));
  assert.throws(()=>build('ugc',{...input,reviewVersion:4}),/Unknown review/);
});

test('recover a legacy private sandbox with unsigned events without replay or overwrite',async t=>{
  const p=workspace(t),input=sample('ugc');
  for(const event of input.events)delete event.subject;
  assert.throws(()=>build('ugc',input),/digest/);
  const {DatabaseSync}=await import('node:sqlite');
  const data=p('private/ga-sandbox');
  fs.mkdirSync(data,{recursive:true,mode:0o700});
  const seed={...input,events:[]};
  const file=data+'/moderation.sqlite',db=new DatabaseSync(file);
  try{
    db.exec('CREATE TABLE maps(id TEXT PRIMARY KEY,base TEXT NOT NULL,source TEXT NOT NULL)');
    db.prepare('INSERT INTO maps VALUES(?,?,?)').run(input.map,createHash('sha256').update(JSON.stringify(seed)).digest('hex'),JSON.stringify(input));
  }finally{db.close();}
  const before=fs.readFileSync(file);
  await assert.rejects(async()=>{
    const stale=await host.serveLocal({jobs:[{tool:'ugc',input:seed}]},{dir:p('private')});
    await stale.close();
  },/recover.mjs/);
  host.compose('UGC',{out:p('kit')});
  const recover=map=>execFileSync(process.execPath,[p('kit/ugc/recover.mjs'),p('private'),map,p('out')],{stdio:'pipe',encoding:'utf8'});
  assert.throws(()=>recover('Missing'),/Unknown map/);
  assert.ok(!fs.existsSync(p('out')));
  assert.match(recover(input.map),/event 2/);
  const source=p('out/ugc/source.json');
  assert.deepEqual(JSON.parse(fs.readFileSync(source)),input);
  if(process.platform!=='win32')assert.equal(fs.statSync(source).mode&0o077,0);
  fs.writeFileSync(source,'manual edits');
  assert.throws(()=>recover(input.map),/EEXIST/);
  assert.equal(fs.readFileSync(source,'utf8'),'manual edits');
  assert.deepEqual(fs.readFileSync(file),before);
});

test('incremental builds check the contents of pinned shards even with a matching cache receipt',t=>{
  const p=workspace(t);
  host.compose('UGC, packaging',{out:p('kit')});
  const manifest=JSON.parse(fs.readFileSync(p('kit/pipeline/manifest.json')));
  compile(manifest,p('kit'),p('original'));
  const cached=compile(manifest,p('kit'),p('copy'),p('original'));
  assert.equal(cached.reused.length,2);
  const {name}=manifest.assets.find(a=>a.path==='ugc/release.json');
  const part=p('original/'+name+'.part'),receipt=p('original/cache.json');
  const row=JSON.parse(fs.readFileSync(part)),cache=JSON.parse(fs.readFileSync(receipt));
  row.data.layout.objects[0].yaw++;
  fs.writeFileSync(part,JSON.stringify(row));
  cache[name].digest=createHash('sha256').update(fs.readFileSync(part)).digest('hex');
  fs.writeFileSync(receipt,JSON.stringify(cache));
  assert.throws(()=>compile(manifest,p('kit'),p('stale'),p('original')),/Damaged cache/);
  assert.ok(!fs.existsSync(p('stale')));
});
