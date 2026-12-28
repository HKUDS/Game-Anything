import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {projectHost} from '../lib/project/index.mjs';

function fixture(t,files){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ga-native-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const root=path.join(dir,'project');
  const write=(name,text)=>{
    const p=path.join(root,name);
    fs.mkdirSync(path.dirname(p),{recursive:true});
    fs.writeFileSync(p,text);
    return p;
  };
  for(const [name,value] of Object.entries(files))write(name,value);
  const host=projectHost({dataDir:path.join(dir,'journal')});
  return {bind:args=>host.bindNative(root,args),write,read:name=>fs.readFileSync(path.join(root,name),'utf8')};
}
const godot={'project.godot':'config_version=5\n'};
const actor='extends CharacterBody3D\r\nvar cruise_speed := 3.0\r\nfunc _physics_process(_dt):\r\n    velocity.x = cruise_speed * 2\r\n';
test('Godot binds an actual velocity field, preserves CRLF and rejects drift',t=>{
  const {bind,read,write}=fixture(t,{...godot,'ship.gd':actor});
  const input=write('tune.json','{"speed":12.5}');
  const args={brief:'physics without camera',input};
  const p=bind({...args,preview:true});
  assert.deepEqual(p.sites,[{tool:'dynamics',ref:'cruise_speed'}]);
  assert.equal(read('ship.gd'),actor);
  write('ship.gd',actor+'# new\r\n');
  assert.throws(()=>bind({...args,expect:p.revision}),/preview changed/);
  write('ship.gd',actor);
  bind({...args,expect:p.revision});
  assert.equal(bind(args).state,'linked');
  assert.match(read('ship.gd'),/self.cruise_speed = 12.5/);
  assert.doesNotMatch(read('ship.gd'),/(?<!\r)\n|ga_lens/);
  bind({undo:true});
  assert.equal(read('ship.gd'),actor);
  bind(args);
  const edited=read('ship.gd')+'# human';
  write('ship.gd',edited);
  assert.throws(()=>bind({undo:true}),/preserving edits/);
  assert.equal(read('ship.gd'),edited);
});
test('Godot ignores commented callbacks, ambiguous scripts and invalid profiles',t=>{
  const {bind,write}=fixture(t,{...godot,'a.gd':actor,'b.gd':actor,'c.gd':'extends Node3D\n# func _ready():\n#    pass'});
  assert.equal(bind({preview:true}).candidates.length,2);
  assert.throws(()=>bind(),/Choose --source/);
  assert.throws(()=>bind({source:'a.gd',input:write('bad.json','{"tint":"bad();"}')}),/Invalid native/);
  assert.throws(()=>bind({source:'../a.gd'}),/No supported/);
});
test('Control uses the private child viewport, never the main camera',t=>{
  const {bind,read}=fixture(t,{...godot,'die.gd':'extends Control\nvar _slot: SubViewport\nfunc _ready():\n\t_slot = SubViewport.new()\n\t_slot.add_child(Camera3D.new())\n'});
  bind({brief:'camera'});
  assert.match(read('die.gd'),/_slot.get_camera_3d/);
  assert.doesNotMatch(read('die.gd'),/get_viewport/);
});
const unity={'ProjectSettings/ProjectVersion.txt':'6000'};
test('Unity follows typed sibling out references and records dependency changes',t=>{
  const {bind,write,read}=fixture(t,{...unity,
    'Assets/Drive.cs':'class Drive : MonoBehaviour { public Rigidbody body; }',
    'Assets/Hull.cs':'class Hull : MonoBehaviour { private Drive motor; void Awake(){ TryGetComponent(out motor.body); } }'});
  bind({brief:'physics'});
  assert.match(read('Assets/Hull.cs'),/this.motor.body/);
  write('Assets/Drive.cs','class Drive {}');
  assert.throws(()=>bind({}),/Source changed/);
  bind({undo:true});
  assert.equal(bind({preview:true}).state,'pending');
});
test('Unity resolves camera on the same serialized object only',t=>{
  const guid='a'.repeat(32);
  const scene='--- !u!114 &2\n  m_GameObject: {fileID: 1}\n  m_Script: {fileID: 11500000, guid: '+guid+', type: 3}\n--- !u!20 &3\n  m_GameObject: {fileID: ';
  const {bind,read,write}=fixture(t,{...unity,'Assets/A.cs.meta':'guid: '+guid,
    'Assets/A.cs':'class A : MonoBehaviour { void LateUpdate(){} }','Assets/A.unity':scene+'2}\n'});
  assert.equal(bind({preview:true}).state,'pending');
  write('Assets/A.unity',scene+'1}\n');
  assert.equal(bind({brief:'camera'}).sites[0].via,'scene');
  assert.match(read('Assets/A.cs'),/GetComponent<UnityEngine.Camera>/);
});
for(const hook of ['BeginPlay','PostInitializeComponents'])test('UE paired header and actor '+hook,t=>{
  const body='#include "Pilot.h"\nvoid APilot::'+hook+'(){ Super::'+hook+'(); /* } */ GetMesh(); }';
  const {bind,read}=fixture(t,{'Pilot.uproject':'{}','Source/Private/Pilot.cpp':body,
    'Source/Public/Pilot.h':'class GAME_API APilot : public ACharacter { TObjectPtr<UCameraComponent> Rig; };'});
  const plan=bind({});
  assert.equal(plan.verification,'source-only');
  assert.deepEqual(plan.sites.map(x=>x.ref),['this->Rig','this->GetMesh()']);
  assert.match(read(plan.source),/SetFieldOfView/);
  bind({undo:true});
  assert.equal(read(plan.source),body);
});
