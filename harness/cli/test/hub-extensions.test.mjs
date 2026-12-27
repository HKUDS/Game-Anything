import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {engineInventory} from '../lib/doctor-engines.mjs';
import {digest} from '../lib/project/core/index.mjs';
import {library,discover,preview,install,submit,moderate,sync,audit,empty,admit} from '../../../gamehub/extensions.mjs';
import {component} from '../../../gamehub/extension-cli.mjs';

const scratch=t=>{
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'ga-parts-'));
  t.after(()=>fs.rmSync(folder,{force:true,recursive:true}));
  return name=>path.join(folder,name);
};
const identity=({id,version,digest})=>({id,version,digest});
const godot=engineInventory({godotOnly:true}).godot?.bin;
const root=fileURLToPath(new URL('../../../gamehub/library/pier',import.meta.url));
const handle=(db,ref,status)=>moderate(db,ref,status,'Review notes','maintainer');
const publish=(db,pkg)=>{
  const result=submit(db,pkg);
  handle(db,result.ref,'published');
  return result;
};
function recipe(options={}){
  const m=library().entries[0].pkg.manifest;
  delete m.digest;
  return {...m,...options};
}

test('each bundled component installs independently with an editable, pinned demo', t => {
  const db = library();
  const dir = scratch(t);
  const parts = discover(db, {adapter:'godot', engine:'4.7.2', license:'MIT', require:['modify']});
  assert.deepEqual(parts.map(part => part.id).sort(), ['beacon', 'breaker', 'pier']);
  for (const part of parts) {
    assert.equal(part.source, null);
    assert.deepEqual(part.parents, []);
    const target = dir(part.id);
    const lock = install(db, part.ref, target);
    assert.equal(lock.packages.length, 1);
    assert.equal(lock.root, part.ref);
    const read = file => fs.readFileSync(path.join(target, part.id, file), 'utf8');
    assert.match(read('LICENSE'), /MIT License/);
    assert.ok(read('project.godot').includes('res://demo.tscn'));
    assert.ok(read('demo.tscn').includes('res://demo.gd'));
    assert.ok(read('demo.gd').includes('res://' + part.id + '.gd'));
    assert.deepEqual(audit(db, target)[0].changed, []);
    const script = part.id + '.gd';
    fs.appendFileSync(path.join(target, part.id, script), '\n# local edit\n');
    assert.deepEqual(audit(db, target)[0].changed, [script]);
    assert.throws(() => install(db, part.ref, target));
    assert.match(read(script), /# local edit/);
  }
});

test('real Godot remount, rail edit and credited second project', {skip:!godot},t=>{
  const db=library(), dir=scratch(t);
  const [pier]=discover(db,{query:'沿曲线生成不会挡路的桥',engine:'4.7.2',license:'MIT',require:['commercial']});
  assert.equal(pier.id,'pier');
  assert.deepEqual(discover(db,{budget:12}),[]);
  assert.deepEqual(discover(db,{engine:'4.3.1'}),[]);
  assert.throws(()=>install(db,pier.ref,dir('bad'),[],{engine:'4.3.1'}),/Incompatible/);
  const play=(folder,rail)=>{
    const p=path.join(folder,'demo.gd');
    fs.writeFileSync(p,fs.readFileSync(p,'utf8').replace('print("EXAMPLE_OK pier")',
      'print("RAIL ",p.rail," ",p.get_child_count())'));
    const r=spawnSync(godot,['--headless','--path',folder,'--quit-after','5'],{encoding:'utf8',timeout:20000});
    assert.equal(r.status,0,r.stderr);
    assert.doesNotMatch(r.stderr,/ERROR:/);
    assert.match(r.stdout,new RegExp('RAIL '+rail+' [1-9]'));
    t.diagnostic(r.stdout.trim());
    return digest(r.stdout);
  };
  install(db,pier.ref,dir('port'));
  play(dir('port/pier'),false);
  const file=dir('port/pier/pier.gd');
  fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace('rail := false','rail := true'));
  assert.deepEqual(audit(db,dir('port'))[0].changed,['pier.gd','demo.gd']);
  fs.writeFileSync(dir('port/pier/private.txt'),'not listed');
  const variant=preview(dir('port/pier'),recipe({id:'mine',authors:['miner'],source:null,
    parents:[{...identity(pier),authors:pier.authors,changes:'Rails'}]}));
  assert.doesNotMatch(JSON.stringify(variant),/private.txt/);
  const {ref}=submit(db,variant);
  assert.throws(()=>install(db,ref,dir('blocked')));
  assert.throws(()=>moderate(db,ref,'published','ok','miner'));
  handle(db,ref,'published');
  assert.deepEqual(discover(db,{kind:'tool'}).find(p=>p.id==='pier').variants,[ref]);
  install(db,ref,dir('shaft'));
  assert.throws(()=>install(db,ref,dir('shaft')));
  const evidenceRef=play(dir('shaft/mine'),true);
  const record={kind:'retained',sourceVersion:variant.manifest.version,sourceDigest:variant.manifest.digest,
    downstreamRevision:digest('build'),consent:true,evidenceRef,privatePath:'/Users/private'};
  const release={author:'quarry',project:'stone',revision:record.downstreamRevision,public:true,
    proofs:[{ref,kind:'retained',digest:evidenceRef}]};
  assert.equal(db.events.length,0);
  assert.throws(()=>admit(db,record,{...release,public:false}));
  assert.throws(()=>admit(db,{...record,sourceDigest:pier.digest},release));
  assert.equal(admit(db,record,release),admit(db,record,release));
  assert.equal(db.events.length,1);
  assert.doesNotMatch(JSON.stringify(db.events),/private/);
});
test('independent submission, conflicts, withdrawal, sync and local edit preservation',t=>{
  const dir=scratch(t),db=empty();
  const add=options=>publish(db,preview(root,recipe({source:null,...options})));
  const first=add({});
  assert.throws(()=>add({}),/Immutable/);
  const second=add({version:'2.0.0'});
  const pair=add({id:'rails',dependencies:[identity(first)]});
  assert.throws(()=>add({id:'bad',dependencies:[identity(second),identity(pair)]}),/Conflicting/);
  assert.throws(()=>add({id:'unknown',dependencies:[{...identity(first),digest:digest('fake')}]}));
  handle(db,first.ref,'deprecated');
  const local=structuredClone(db);
  const lock=install(local,pair.ref,dir('copy'));
  assert.equal(lock.packages.length,2);
  assert.ok(lock.packages[0].notice);
  handle(db,first.ref,'report');
  handle(db,first.ref,'withdrawn');
  handle(db,first.ref,'appeal');
  assert.equal(sync(local,db).length,1);
  assert.equal(sync(local,db).length,0);
  assert.equal(local.entries[0].pkg.files[0].data,undefined);
  assert.ok(audit(local,dir('copy')).some(p=>p.status==='withdrawn'));
  assert.ok(fs.existsSync(dir('copy/pier/pier.gd')));
  assert.throws(()=>install(local,pair.ref,dir('more')));
  assert.deepEqual(discover(local).map(p=>p.ref),[second.ref]);
});
test('display-only, bad rights, private payload, symlinks and traversal',t=>{
  const dir=scratch(t),db=empty();
  fs.cpSync(root,dir('selection'),{recursive:true});
  const m=recipe();
  for(const k of Object.keys(m.permissions))m.permissions[k]=k==='display';
  m.license='LicenseRef-Display';
  for(const f of m.files)f.license=m.license;
  const row=publish(db,preview(root,m));
  assert.equal(discover(db).length,1);
  assert.equal(discover(db,{require:['reuse']}).length,0);
  assert.throws(()=>install(db,row.ref,dir('display')));
  m.files[0].license='MIT';
  assert.throws(()=>preview(root,m));
  for(const p of ['../private','x/../secret','/etc/config','D:foo','a\\b','A/.env']){
    const bad=recipe();bad.files[0].path=p;
    assert.throws(()=>preview(root,bad),/Unsafe/);
  }
  fs.writeFileSync(dir('selection/pier.gd'),'token=example');
  assert.throws(()=>preview(dir('selection'),recipe()),/Private/);
  fs.unlinkSync(dir('selection/pier.gd'));
  fs.symlinkSync(path.join(root,'pier.gd'),dir('selection/pier.gd'));
  assert.throws(()=>preview(dir('selection'),recipe()),/Unsafe/);
});
test('isolated examples run only on explicit request',{skip:!godot||process.platform!=='darwin'},()=>{
  for(const p of discover(library())){
    assert.match(component({_:['component','try',p.ref]}).test,/EXAMPLE_OK/);
  }
});

test('removing a retained contribution updates discovery without losing the review trail',()=>{
  const db=library();
  const part=discover(db)[0];
  const event={sourceVersion:part.version,sourceDigest:part.digest,consent:true,
    downstreamRevision:digest('build'),evidenceRef:digest('observation')};
  const release={public:true,author:'miner',project:'quarry',revision:event.downstreamRevision,
    proofs:['retained','removed'].map(kind=>({ref:part.ref,kind,digest:event.evidenceRef}))};
  const retained=()=>discover(db).find(v=>v.ref===part.ref).retained;
  admit(db,{...event,kind:'retained'},release);
  assert.equal(retained(),1);
  admit(db,{...event,kind:'removed'},release);
  assert.equal(retained(),0);
  admit(db,{...event,kind:'retained'},release);
  assert.equal(retained(),0);
  assert.equal(db.events.length,2);
});

test('trial-only permission cannot be used to install an editable package',()=>{
  const db=library();
  const m=recipe({id:'evaluation'});
  m.permissions.reuse=m.permissions.modify=false;
  const {ref}=publish(db,preview(root,m));
  assert.throws(()=>install(db,ref,'unused'),/denies reuse/);
  assert.equal(discover(db,{require:['modify']}).some(r=>r.ref===ref),false);
  assert.throws(()=>handle(db,ref,undefined),/Invalid review transition/);
});
