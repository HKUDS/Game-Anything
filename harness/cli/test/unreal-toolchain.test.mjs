import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { openUnreal, projectHost } from '../lib/project/index.mjs';

const asset = 'Content/New.umap', key = 'EditorStartupMap';
const text = '\ufeff[/Script/EngineSettings.GameMapsSettings]\r\nEditorStartupMap = /Game/Old.Old ; keep\r\n';
function fixture(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ga unreal '));
  t.after(() => fs.rmSync(base, { force: true, recursive: true }));
  const root = path.join(base, 'demo');
  const dataDir = path.join(base, 'journal');
  const write = (name, bytes) => {
    fs.mkdirSync(path.join(root,path.dirname(name)), { recursive: true });
    fs.writeFileSync(path.join(root,name), bytes);
  };
  write('Demo.uproject', '{"FileVersion":3,"EngineAssociation":"5.6","Plugins":[{"Name":"Tools","Enabled":true}]}');
  write('Plugins/Tools/Tools.uplugin','{"VersionName":"2.0"}');
  write('Config/DefaultEngine.ini', text);
  write(asset, Buffer.from([0,255,1]));
  write('Saved/generated', 'ignored');
  const sdk = openUnreal(root, { dataDir });
  return { root, sdk, write, base, dataDir, plan: () => sdk.settings({ input: { asset, key } }) };
}
test('Unreal CLI, SDK, manifest and static descriptor discovery agree', t => {
  const { root, sdk } = fixture(t);
  const r = spawnSync(process.execPath,[fileURLToPath(new URL('../ga.mjs',import.meta.url)), 'unreal','inspect',root,'--json']);
  assert.equal(r.status,0);
  assert.deepEqual(JSON.parse(r.stdout),sdk.inspect());
  assert.equal(projectHost().open(root).inspect().project.adapter,'unreal');
  assert.equal(sdk.inspect().plugins[0].version,'2.0');
  assert.ok(!sdk.inspect().files.includes('Saved/generated'));
  assert.throws(()=>sdk.build(), { exit:3 });
});
test('startup edit preserves bytes, package and subsequent manual edits', t => {
  const { root, sdk, plan, write } = fixture(t);
  const first = plan();
  const read = () => fs.readFileSync(path.join(root,'Config/DefaultEngine.ini'),'utf8');
  assert.equal(read(),text);
  sdk.apply({plan:first});
  assert.equal(read(),text.replace('/Game/Old.Old','/Game/New.New'));
  sdk.verify({change:first.id});
  sdk.revert({change:first.id});
  assert.equal(read(),text);
  const next = plan();
  sdk.apply({plan:next});
  write('Config/DefaultEngine.ini','manual');
  assert.throws(()=>sdk.revert({change:next.id}), { exit:4 });
  assert.equal(read(),'manual');
});
test('read-only, lock, missing map, changed package and ambiguous config fail closed', t => {
  const { root, sdk, plan, write } = fixture(t);
  assert.throws(()=>sdk.settings({input:{key,asset:'../Other.umap'}}), {exit:2});
  const proposal = plan();
  const ini = 'Config/DefaultEngine.ini';
  write(ini+'.lock','');
  assert.throws(()=>sdk.apply({plan:proposal}), {exit:4});
  fs.unlinkSync(path.join(root,ini+'.lock'));
  fs.chmodSync(path.join(root,ini),0o444);
  assert.throws(()=>plan(), {exit:4});
  fs.chmodSync(path.join(root,ini),0o644);
  write(asset, 'changed');
  assert.throws(()=>sdk.apply({plan:proposal}),{exit:4});
  write(ini,text+text);
  assert.throws(()=>plan(),{exit:2});
});
test('no native success without editor or actor lock provider', t => {
  const { root,dataDir }=fixture(t);
  const trusted = openUnreal(root,{trusted:true,dataDir});
  const op = {actor:'/Game/New.New:PersistentLevel.Box',location:[1,2,3]};
  assert.throws(()=>trusted.plan({input:{asset,ops:[op,op]}}),{exit:2});
  if (!process.env.GA_UNREAL_LOCK_CHECK) assert.throws(()=>trusted.plan({input:{asset,ops:[op]}}),{exit:4});
  if (!process.env.GA_UNREAL_ROOT) assert.throws(()=>trusted.tree({asset}),{exit:3});
});
test('named actor copies require unique labels and loaded map scope',async()=>{
  const {prepare}=await import('../lib/project/unreal/request.mjs');
  const actor='/Game/New.New:PersistentLevel.Source';
  const copy={label:'Prop_001',location:[100,0,0]};
  const request=(name,copies)=>prepare('plan',{input:{asset,ops:[{actor:name,copies}]}},[asset]);
  assert.equal(request(actor,[copy]).ops[0].copies.length,1);
  assert.throws(()=>request(actor,[copy,copy]),{exit:2});
  assert.throws(()=>request('/Game/Other.Other:PersistentLevel.Source',[copy]),{exit:2});
});

test('QA cooking preserves an explicit source map and rejects absent packages',async()=>{
  const {prepare}=await import('../lib/project/unreal/request.mjs');
  assert.deepEqual(prepare('build',{scene:'/Game/New'},[asset]),{action:'build',scene:'/Game/New'});
  assert.throws(()=>prepare('build',{scene:'/Game/Missing'},[asset]),{exit:2});
  assert.throws(()=>prepare('build',{scene:'/Game/New+Other'},[asset]),{exit:2});
});
