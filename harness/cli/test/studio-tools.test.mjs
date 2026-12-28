import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {projectHost} from '../lib/project/index.mjs';
import {writeBundle} from '../lib/project/production/common.mjs';
import {compile,order,migrate,rollback} from '../lib/project/production/compile.mjs';

const project=fileURLToPath(new URL('../lib/project/',import.meta.url));
const host=projectHost();
const sample=name=>JSON.parse(fs.readFileSync(path.join(project,'production/examples',name+'.json')));
const negative={
  atelier:x=>x.scenes[0].cast[0].actor='Missing',
  dynamics:x=>Object.assign(x,{columns:48,rows:48,iterations:16}),
  director:x=>x.shots[0].lips[1].at=1.6,
  soundscape:x=>x.groups.pop(),
  handheld:x=>x.eco=61,
  weather:x=>x.samples=0,
  languages:x=>x.locales[1].lines[0].text='Hi {actor}',
  pipeline:x=>x.assets[0].deps=['harbor']
};
function workspace(t) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ga-studio-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  return root;
}

for(const [name,mutate] of Object.entries(negative)) test(name+' isolated installation, safe output and bad input', async t=>{
  const root=workspace(t), sdk=path.join(root,'sdk'), out=path.join(root,'out');
  const run=(cmd,args)=>execFileSync(cmd,args,{cwd:root,encoding:'utf8'}).trim();
  run(process.execPath,[path.join(project,'pack-sdk.mjs'),name,sdk]);
  const tar=run('npm',['pack','./sdk','--silent','--offline','--ignore-scripts']);
  run('npm',['install','--offline','--ignore-scripts','--no-fund','--no-audit','./'+tar]);
  fs.rmSync(sdk,{recursive:true});
  const installed=path.join(root,'node_modules/@game-anything',name);
  const mod=await import(path.join(installed,'index.mjs'));
  const input=JSON.parse(fs.readFileSync(path.join(installed,'example.json')));
  const bundle=mod.invoke('build',input);
  assert.deepEqual(bundle,host.invoke(name,'build',sample(name)));
  mod.writeBundle(out,bundle);
  const first=path.join(out,bundle.files[0].name);
  fs.appendFileSync(first,'manual');
  assert.throws(()=>writeBundle(out,bundle),/already exists/);
  assert.ok(fs.readFileSync(first,'utf8').endsWith('manual'));
  mutate(input);
  assert.throws(()=>mod.invoke('build',input));
});

test('asset migration, rollback and modified migration refusal',t=>{
  const root=workspace(t), old=path.join(root,'old'), next=old+'2', restored=old+'3';
  fs.writeFileSync(old,' {"version":1,"files":[{"id":"art","file":"art.svg","requires":[]}]}\n');
  migrate(old,next);
  assert.equal(JSON.parse(fs.readFileSync(next)).version,2);
  rollback(next,restored);
  assert.deepEqual(fs.readFileSync(old),fs.readFileSync(restored));
  fs.appendFileSync(next,' ');
  assert.throws(()=>rollback(next,old+'4'),/edited/);
  assert.throws(()=>order([{name:'a',path:'a',deps:['b']}]),/Missing/);
  assert.throws(()=>order([{name:'a',path:'../source',deps:[]}]),/Unsafe/);
});

test('incremental matches clean for both consumers, rejects corrupt shards',t=>{
  const root=workspace(t);
  const assets=Array.from({length:Number(process.env.GA_STUDIO_COUNT||100)},(_,i)=>{
    fs.writeFileSync(path.join(root,i+'.json'),JSON.stringify({i}));
    return {name:'a'+i,path:i+'.json',deps:i%10?['a'+(i-1)]:[]};
  });
  const config={version:2,targets:['web','godot'],assets};
  const [first,second,clean,bad]=['first','second','clean','bad'].map(file=>path.join(root,file));
  compile(config,root,first);
  fs.writeFileSync(path.join(root,'6.json'),'{"i":-1}');
  const result=compile(config,root,second,first);
  assert.deepEqual(result.changed,['a6','a7','a8','a9']);
  assert.equal(result.reused.length,assets.length-4);
  assert.equal(compile(config,root,clean).digest,result.digest);
  for(const file of ['assets.json','assets.gd','assets.mjs']) {
    assert.ok(fs.readFileSync(path.join(second,file)).equals(fs.readFileSync(path.join(clean,file))));
  }
  t.diagnostic(JSON.stringify({assets:assets.length,changed:result.changed,reused:result.reused.length,digest:result.digest}));
  fs.appendFileSync(path.join(second,'a0.part'),'x');
  assert.throws(()=>compile(config,root,bad,second),/Damaged/);
});

test('importing the host from stdin does not start a compiler',()=>{
  const result=execFileSync(process.execPath,['--input-type=module','-'],{
    cwd:project,encoding:'utf8',
    input:"import {projectHost} from './index.mjs'; console.log(projectHost().discover().modules.length);"
  });
  assert.equal(result.trim(),'16');
});
