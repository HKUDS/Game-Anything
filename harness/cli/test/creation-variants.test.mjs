import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,mkdirSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {forkPlay,goBack,remember,recall} from '../lib/creation/variants.mjs';
import {playSession,sessionText} from '../lib/creation/session.mjs';
import {study} from '../lib/creation/study.mjs';

function setup(t) {
  const base=mkdtempSync(path.join(tmpdir(),'ga-variants-'));
  t.after(()=>rmSync(base,{recursive:true,force:true}));
  const root=path.join(base,'road'),options={cache:path.join(base,'cache'),env:{GA_LESSON_WORKSPACE:base}};
  for(const d of ['game','production']) mkdirSync(path.join(root,d),{recursive:true});
  writeFileSync(path.join(root,'production/flow.json'),JSON.stringify({engine:'creation',creationMode:'native',request:'drive a car',created:'v1'}));
  writeFileSync(path.join(root,'ga.json'),JSON.stringify({id:'road',version:'0.1.0'}));
  const file=path.join(root,'game/index.html');
  const edit=name=>writeFileSync(file,'<button id="turn" onclick="this.innerText=\''+name+'\'">Turn</button>');
  edit('left');
  return {root,options,file,edit};
}

test('a played fork is independent, selected baselines survive intervening plays, recovery protects new edits',async t=>{
  const {root,options,file,edit}=setup(t);
  const a=await playSession(root,{...options,input:['#turn']});
  const branch=await forkPlay(root,a.id,options);
  assert.equal(existsSync(path.join(branch.dir,'qa')),false);
  await playSession(root,{...options,input:[10]});
  edit('right');
  const b=await playSession(root,{...options,against:a.id});
  assert.deepEqual(b.plan,a.plan);
  assert.match(sessionText(b,false),/last.jpg/);
  assert.equal(b.routes[0].beforeFrames,a.routes[0].frames);
  assert.equal(b.routes[0].before.appeared,'left');
  assert.equal(b.routes[0].events.at(-1).appeared,'right');
  assert.throws(()=>remember(root,'after','',options));
  remember(root,'after','Sharper turn',options);
  const branchPlay=await playSession(branch.dir,{...options,input:['#turn']});
  assert.equal(branchPlay.reflections[0].because,'Sharper turn');
  const raw=JSON.parse(readFileSync(path.join(branchPlay.session,'play.json')));
  assert.deepEqual(recall(root,raw,options.env),[]);
  assert.deepEqual(recall(branch.dir,{...raw,viewport:{width:10,height:10}},options.env),[]);
  assert.deepEqual(recall(branch.dir,raw,{...options.env,GA_LESSONS_DISABLED:'1'}),[]);
  assert.deepEqual(recall(branch.dir,{...raw,plan:{play:[{key:'w'}]}},options.env),[]);
  assert.throws(()=>goBack(root,'../bad',options));
  assert.throws(()=>goBack(branch.dir,a.id,options));
  edit('pending');
  assert.throws(()=>goBack(root,a.id,options),/Unplayed/);
  assert.match(readFileSync(file,'utf8'),/pending/);
  edit('right');
  const back=goBack(root,a.id,options);
  assert.equal(back.undo,b.id);
  assert.match(readFileSync(file,'utf8'),/left/);
  assert.equal(goBack(root,back.undo,options).build,b.build);
  assert.match(readFileSync(file,'utf8'),/right/);
  const data=JSON.parse(readFileSync(path.join(a.session,'play.json')));
  writeFileSync(path.join(path.dirname(a.session),data.version,'game/index.html'),'tampered');
  assert.throws(()=>goBack(root,a.id,options),/Unavailable/);
  assert.match(readFileSync(file,'utf8'),/right/);
});

test('original gameplay study uses a separate source, routes and cache',async t=>{
  const {root,options,file}=setup(t);
  const bytes=readFileSync(file);
  const result=await study(root,'bridge',options);
  assert.equal(result.study.part.id,'bridge-truss');
  assert.equal(result.routes.length,2);
  assert.deepEqual(result.routes.flatMap(r=>r.errors),[]);
  assert.match(sessionText(result,false),/bridge-truss/);
  assert.notDeepEqual(result.routes[0].events.at(-1).appeared,result.routes[1].events.at(-1).appeared);
  assert.deepEqual(readFileSync(file),bytes);
  assert.equal(existsSync(options.cache),false);
  assert.equal(existsSync(path.join(root,'qa')),false);
  await assert.rejects(study(root,'bridge',{env:{GA_DEADLINE_MS:'1'}}),/exploration/);
});
