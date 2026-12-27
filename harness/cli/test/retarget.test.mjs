import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { deriveAsset, retargetAsset } from '../lib/project/production/blender.mjs';
import { inspectFit } from '../lib/project/production/fit.mjs';
import { projectHost } from '../lib/project/index.mjs';
import { digest, writeBundle } from '../lib/project/production/common.mjs';
import { engineInventory } from '../lib/doctor-engines.mjs';

const local = name => fileURLToPath(new URL(name,import.meta.url));
const source = local('../../../integrations/skills/ga-animation/kit/families/Knight.glb');
const traveler = local('../../../modes/guided/starters/3d/game/vendor/kaykit/Traveler.glb');
const godot = engineInventory({godotOnly:true}).godot?.bin;
const blender = process.env.GA_BLENDER || '/Applications/Blender.app/Contents/MacOS/Blender';

function run(bin,...args) {
  const r = spawnSync(bin,args,{encoding:'utf8',timeout:90000});
  const log = r.stdout+r.stderr;
  assert.equal(r.status,0,log.slice(-1500));
  assert.doesNotMatch(log,/ERROR:|Traceback/);
  return log;
}

test('transfer two authored clips onto a changed hierarchy and measure reloaded motion', {
  skip:!godot || !fs.existsSync(blender),
},t => {
  const base = fs.mkdtempSync(path.join(process.env.GA_TEST_DIR || os.tmpdir(),'ga-retarget-'));
  if (!process.env.GA_TEST_DIR) t.after(() => fs.rmSync(base,{recursive:true,force:true}));
  console.log(base);
  const target = path.join(base,'target.blend');
  run(blender,'-b','--factory-startup','--disable-autoexec','--python-exit-code','5',
    '--python',local('production/alternate_rig.py'),'--',traveler,target);
  const options = {trusted:true,blender,source,target};
  const rules = JSON.parse(fs.readFileSync(local('../lib/project/production/examples/retarget.json')));
  const before = [source,target].map(f => digest(fs.readFileSync(f)));
  assert.throws(()=>retargetAsset(rules,path.join(base,'wrong'),options),/missing bones: hips, upperarm.l, upperarm.r/);
  for (const joint of rules.joints) joint.target = joint.source.replace('hips','Pelvis').replace('upperarm','Bicep');
  rules.translationScale = 1.2;
  rules.plants = [{clip:'Walk',bone:'foot.l',start:1,end:6,release:6,maxShift:0.35}];
  const out = path.join(base,'baked');
  const {report} = retargetAsset({...rules,packTextures:true},out,options);
  assert.ok(report.textures.length && report.textures.every(texture=>texture.editablePacked));
  assert.deepEqual(before,[source,target].map(f => digest(fs.readFileSync(f))));
  const support = report.transfer.clips.Walk.supports[0];
  assert.ok(support.before > 0.18 && support.after < 0.0001);
  assert.equal(report.bones,43);
  assert.equal(report.materials.length,2);
  assert.ok(report.triangles.low < report.triangles.model);
  for (const exportInfo of Object.values(report.exports)) {
    assert.deepEqual(exportInfo.meshes.find(m=>m.name==='Knight_Head').shapes,['CheekLeft','CheekRight']);
  }
  const dual = structuredClone(rules);
  dual.plants.push(...rules.contacts.map(bone=>({clip:'Celebrate',bone,start:0,end:38,release:10,maxShift:0.15})));
  dual.contacts.push('toes.l','toes.r');
  const overlap = structuredClone(dual);
  overlap.plants.push({...dual.plants[1],start:35});
  assert.throws(()=>retargetAsset(overlap,path.join(base,'overlap'),options),/overlapping support/);
  const dependent = structuredClone(dual);
  dependent.plants[2].bone = 'toes.l';
  assert.throws(()=>retargetAsset(dependent,path.join(base,'dependent'),options),/Dependent support chains/);
  const limited = structuredClone(dual);
  limited.plants[1].maxShift = 0.001;
  assert.throws(()=>retargetAsset(limited,path.join(base,'limit'),options),/exceeds maxShift/);
  const nonNeutral = path.join(base,'non-neutral.blend');
  run(blender,'-b','--disable-autoexec',target,'--python-exit-code','5','--python-expr',
    'import bpy,sys; bpy.data.objects["Knight_Head"].data.shape_keys.key_blocks[1].value=0.8; bpy.ops.wm.save_as_mainfile(filepath=sys.argv[-1])','--',nonNeutral);
  const rejected = path.join(base,'reject-shape');
  assert.throws(()=>retargetAsset(dual,rejected,{...options,target:nonNeutral}),/neutral relative shape keys/);
  assert.ok(!fs.existsSync(path.join(rejected,'model.glb')));
  const planted = path.join(base,'planted');
  const baseline = retargetAsset(dual,planted,options).report.transfer;
  const clip = baseline.clips.Celebrate;
  assert.equal(clip.supports.length,2);
  for (const lock of clip.supports) {
    assert.equal(lock.solver,'two-link');
    assert.ok(lock.before>0.002 && lock.after<0.0001);
    const toe = clip.contactTracks[lock.bone.replace('foot','toes')];
    for (const row of toe.slice(0,39)) assert.ok(Math.hypot(...row.map((n,i)=>n-toe[0][i]))<0.0001);
  }
  assert.deepEqual(before,[source,target].map(f => digest(fs.readFileSync(f))));
  const turned = path.join(base,'turned.blend');
  run(blender,'-b','--disable-autoexec',target,'--python-exit-code','5','--python-expr',
    'import bpy,sys,math;from mathutils import Matrix;rig=next(o for o in bpy.context.scene.objects if o.type=="ARMATURE");rig.matrix_world=Matrix.Rotation(math.pi/2,4,"Z")@rig.matrix_world;bpy.context.view_layer.update();bpy.ops.wm.save_as_mainfile(filepath=sys.argv[-1])','--',turned);
  const rotated = {...options,target:turned};
  const original = digest(fs.readFileSync(turned));
  const aligned = {...dual,preserveMeshes:['Knight_Helmet'],alignment:{left:'upperleg.l',right:'upperleg.r',base:'hips',top:'head'},
    morphLod:{ratio:0.8,maxErrorMeters:0.01}};
  assert.throws(()=>retargetAsset({...aligned,alignment:{...aligned.alignment,top:'wings'}},path.join(base,'unmapped'),rotated),/Unmapped alignment/);
  assert.throws(()=>retargetAsset({...aligned,morphLod:{ratio:0}},path.join(base,'invalid'),rotated),/Missing maxErrorMeters/);
  const strict = {...aligned,morphLod:{ratio:0.5,maxErrorMeters:0.001}};
  assert.throws(()=>retargetAsset(strict,path.join(base,'strict'),rotated),/Shape LOD exceeds maxErrorMeters/);
  assert.ok(!fs.existsSync(path.join(base,'strict','low.glb')));
  const corrected = path.join(base,'aligned');
  const result = retargetAsset(aligned,corrected,rotated).report;
  assert.equal(digest(fs.readFileSync(turned)),original);
  assert.deepEqual(result.preserveMeshes,['Knight_Helmet']);
  const helmet = lod=>result.exports[lod].meshes.find(m=>m.name==='Knight_Helmet');
  assert.deepEqual(helmet('model'),helmet('low'));
  const reduction = result.morphLod.Knight_Head;
  assert.ok(reduction.lowTriangles<reduction.highTriangles);
  assert.deepEqual(Object.keys(reduction.errorMeters),['Basis','CheekLeft','CheekRight']);
  assert.ok(Math.max(...Object.values(reduction.errorMeters))<=0.01);
  const fit = JSON.parse(fs.readFileSync(local('../lib/project/production/examples/fit.json')));
  const fitOptions = {trusted:true,godot,model:path.join(corrected,'model.glb'),low:path.join(corrected,'low.glb')};
  const checked = path.join(base,'protected-fit');
  assert.throws(()=>inspectFit(fit,checked,{...fitOptions,trusted:false}),/trusted-package/);
  assert.throws(()=>inspectFit({...fit,views:[{id:'bad',eye:[0,0,0]}]},checked,fitOptions),/Empty view direction/);
  const clean = inspectFit(fit,checked,fitOptions);
  assert.ok(clean.worst.exposedFraction<0.01);
  assert.throws(()=>inspectFit(fit,checked,fitOptions),/already exists/);
  const brokenShell = path.join(base,'unprotected');
  retargetAsset({...aligned,preserveMeshes:[]},brokenShell,rotated);
  const unprotected = path.join(base,'exposed-fit');
  assert.throws(()=>inspectFit(fit,unprotected,{...fitOptions,low:path.join(brokenShell,'low.glb')}),
    e=>e.exit===5 && /Knight_Head under Knight_Helmet at/.test(e.message));
  const reportFit = JSON.parse(fs.readFileSync(path.join(unprotected,'review','fit-report.json')));
  assert.equal(reportFit.checks.length,9);
  assert.ok(reportFit.checks.some(row=>row.through>0 && row.exposedFraction>0.05 && !row.passed));
  assert.throws(()=>inspectFit({...fit,shell:'Missing'},path.join(base,'missing-fit'),fitOptions),/missing mesh Missing/);
  assert.throws(()=>inspectFit({...fit,minCovered:16000},path.join(base,'empty-fit'),fitOptions),/insufficient reference coverage/);
  const tracks = result.transfer.clips;
  for (const [name,entry] of Object.entries(baseline.clips)) {
    for (const [key,points] of Object.entries(entry.contactTracks)) {
      for (const [i,[x,y,z]] of points.entries()) {
        const point = tracks[name].contactTracks[key][i];
        assert.ok(Math.hypot(point[0]-z,point[1]-y,point[2]+x)<0.0001,name+' '+key+' '+i);
      }
    }
  }
  for (const project of ['Dock','Mine']) {
    const root = path.join(base,project);
    fs.mkdirSync(root);
    for (const file of ['model.glb','low.glb','model.glb.import','low.glb.import','budget.json','check_motion.gd','pose_surface.gd','asset.gd','asset.tscn','preview.gd','preview.tscn','pulse.gdshader']) fs.copyFileSync(path.join(out,file),path.join(root,file));
    fs.copyFileSync(source,path.join(root,'source.glb'));
    fs.copyFileSync(local('production/retarget.gd'),path.join(root,'probe.gd'));
    fs.writeFileSync(path.join(root,'project.godot'),'config_version=5\n[application]\nconfig/name="'+project+'"\n');
    run(godot,'--headless','--path',root,'--import');
    const log = run(godot,'--headless','--path',root,'--script','probe.gd','--quit-after','100');
    console.log(log);
    assert.match(log,/RETARGET_OK/);
    const checkArgs = ['--headless','--path',root,'--script','check_motion.gd','--quit-after','100'];
    assert.match(run(godot,...checkArgs), /"failures":\[\]/);
    const invalid = JSON.parse(fs.readFileSync(path.join(root,'budget.json')));
    invalid.transfer.clips.Walk.contactTracks['foot.l'][2][1] += 0.1;
    fs.writeFileSync(path.join(root,'budget.json'),JSON.stringify(invalid));
    const bad = spawnSync(godot,checkArgs,{encoding:'utf8',timeout:30000});
    assert.equal(bad.status,5);
    assert.match(bad.stdout,/check import FPS/);
    for (const file of ['model.glb','low.glb','budget.json']) fs.copyFileSync(path.join(planted,file),path.join(root,file));
    run(godot,'--headless','--path',root,'--import');
    const line = run(godot,...checkArgs).split('GA_MOTION ')[1];
    const {checks,failures} = JSON.parse(line.trim().split('\n')[0]);
    assert.deepEqual(failures,[]);
    assert.equal(checks.length,4);
    for (const check of checks) {
      assert.ok(check.drift_m < 0.002 && check.skin_samples >= 3 && check.skin_bounds_delta_m < 0.005);
    }
    const corrupt = JSON.parse(fs.readFileSync(path.join(root,'budget.json')));
    corrupt.transfer.clips.Celebrate.lowSkinBounds['38'].Knight_LegLeft[0] += 0.05;
    fs.writeFileSync(path.join(root,'budget.json'),JSON.stringify(corrupt));
    const mismatch = spawnSync(godot,checkArgs,{encoding:'utf8',timeout:30000});
    assert.equal(mismatch.status,5);
    assert.match(mismatch.stdout,/low: skin bounds differ/);
    for (const file of ['model.glb','low.glb','budget.json']) fs.copyFileSync(path.join(corrected,file),path.join(root,file));
    run(godot,'--headless','--path',root,'--import');
    assert.match(run(godot,'--headless','--path',root,'--script',local('production/expressions.gd'),'--quit-after','80'),/EXPRESSIONS_OK/);
    const rotatedCheck = JSON.parse(run(godot,...checkArgs).split('GA_MOTION ')[1].trim().split('\n')[0]);
    assert.deepEqual(rotatedCheck.failures,[]);
    assert.equal(rotatedCheck.checks.reduce((n,v)=>n+v.expression_samples,0),4);
    assert.ok(rotatedCheck.checks.every(v=>v.expression_delta_m<0.005 && v.drift_m<0.002));
    const broken = structuredClone(result);
    broken.transfer.clips.Walk.lowExpressions[0].bounds[2] += 0.1;
    fs.writeFileSync(path.join(root,'budget.json'),JSON.stringify(broken));
    const invalidShape = spawnSync(godot,checkArgs,{encoding:'utf8',timeout:30000});
    assert.equal(invalidShape.status,5);
    assert.match(invalidShape.stdout,/low: expression bounds differ/);
    fs.copyFileSync(path.join(corrected,'budget.json'),path.join(root,'budget.json'));
  }
});

test('lowered arms recover the physical grip across bind rolls, both LODs and two actions',{
  skip:!godot || !fs.existsSync(blender)
},t=>{
  const base=fs.mkdtempSync(path.resolve(process.env.GA_TEST_DIR||os.tmpdir(),'ga-rest-chain-'));
  if(!process.env.GA_TEST_DIR)t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  console.log(base);
  const reference=path.join(base,'standing.blend'),target=path.join(base,'lowered.blend');
  run(blender,'-b','--factory-startup','--disable-autoexec','--python-exit-code','5',
    '--python',local('production/alternate_rig.py'),'--',traveler,reference);
  run(blender,'-b','--disable-autoexec',reference,'--python-exit-code','5',
    '--python',local('production/lower_arms.py'),'--',target);
  const inputs=()=>[source,reference,target].map(f=>digest(fs.readFileSync(f)));
  const original=inputs();
  const rules=JSON.parse(fs.readFileSync(local('../lib/project/production/examples/retarget.json')));
  for(const j of rules.joints)j.target=j.source.replace('hips','Pelvis').replace('upperarm','Bicep');
  rules.translationScale=1.2;
  rules.plants=rules.contacts.map(bone=>({clip:'Celebrate',bone,start:0,end:38,release:10,maxShift:0.15}));
  const restChains=['l','r'].map(side=>({bones:['upperarm','lowerarm','wrist','hand'].map(j=>j+'.'+side),maxDegrees:60}));
  const options={trusted:true,blender,source,target};
  const reject=(name,chains,error)=>{
    const dest=path.join(base,name);
    assert.throws(()=>retargetAsset({...rules,restChains:chains},dest,options),error);
    assert.ok(!fs.existsSync(path.join(dest,'model.glb')));
  };
  const pair=(...bones)=>[{bones,maxDegrees:60}];
  reject('missing',pair('upperarm.l','Missing'),/Unmapped rest chain joint/);
  reject('repeated',[restChains[0],...restChains],/rest chain joint/);
  reject('root',pair('hips','spine'),/motion bone outside/);
  reject('skip',pair('upperarm.l','hand.l'),/Invalid source rest chain/);
  reject('limit',[{...restChains[0],maxDegrees:25}],/exceeds maxDegrees: upperarm.l/);
  const stretch=path.join(base,'stretch.blend'),denied=path.join(base,'nonrigid');
  run(blender,'-b','--factory-startup','--disable-autoexec','--python-exit-code','5','--python-expr',`
import bpy,sys
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=sys.argv[-2])
rig=next(o for o in bpy.context.scene.objects if o.type=="ARMATURE")
rig.animation_data.action=bpy.data.actions["Walking_A"]
joint=rig.pose.bones["upperarm.l"]
joint.scale=(1.2,1.2,1.2)
joint.keyframe_insert("scale",frame=6)
bpy.ops.wm.save_as_mainfile(filepath=sys.argv[-1])`,'--',source,stretch);
  assert.throws(()=>retargetAsset({...rules,restChains},denied,{...options,source:stretch}),
    /Nonrigid rest chain upperarm.l -> lowerarm.l in Walking_A sample/);
  assert.ok(!fs.existsSync(path.join(denied,'model.glb')));
  const swapped=structuredClone(rules);
  for(const j of swapped.joints)if(j.source.startsWith('wrist.'))j.target=j.source==='wrist.l'?'wrist.r':'wrist.l';
  assert.throws(()=>retargetAsset({...swapped,restChains},path.join(base,'crossed'),options),/Invalid target rest chain/);
  const game=path.join(base,'review');
  fs.mkdirSync(game);
  fs.writeFileSync(path.join(game,'project.godot'),'config_version=5\n');
  for(const name of ['ref','lowarms','calibrated']){
    const recipe=name==='calibrated'?{...rules,restChains}:rules;
    const dir=path.join(game,name);
    const {report}=retargetAsset(recipe,dir,{...options,target:name==='ref'?reference:target});
    if(name==='calibrated'){
      assert.deepEqual(report.transfer.restChains.map(c=>c.tip),['hand.l','hand.r']);
      for(const [i,arm] of report.transfer.restChains.entries()){
        assert.equal(arm.links.length,3);
        assert.ok(Math.abs(arm.links[0].degrees-[40,33][i])<0.01);
      }
      assert.equal(report.transfer.clips.Celebrate.supports.length,2);
      assert.equal(report.transfer.clips.Walk.contactTracks['hand.r'].length,33);
    }
    // Keep Blender sources outside the game project during native import.
    fs.renameSync(path.join(dir,'editable.blend'),path.join(base,name+'.blend'));
  }
  assert.deepEqual(inputs(),original);
  const props=local('../../../games/traffic/game/assets/style-low-poly-diorama');
  fs.mkdirSync(path.join(game,'Textures'));
  for(const f of ['lantern.glb','Textures/colormap.png'])fs.copyFileSync(path.join(props,f),path.join(game,f));
  run(godot,'--headless','--path',game,'--import');
  const probe=run(godot,'--headless','--path',game,'--script',local('production/rest_chains.gd'),'--quit-after','90');
  console.log(probe);
  assert.match(probe,/REST_CHAIN_OK/);
  const args=['--headless','--path',game,'--script','calibrated/check_motion.gd','--quit-after','120'];
  const result=JSON.parse(run(godot,...args).match(/^GA_MOTION (.+)$/m)[1]);
  assert.equal(result.checks.length,4);
  assert.ok(result.checks.every(c=>c.chain_joints===8 && c.chain_error_m<0.001));
  function compare(name,dest,code,...params){
    const r=spawnSync(godot,['--headless','--path',game,'--script',name+'/compare_motion.gd','--quit-after','120',
      '--','res://ref','Celebrate','0.001',path.join(base,dest),...params],{encoding:'utf8',timeout:20000});
    assert.equal(r.status,code,r.stdout+r.stderr);
    assert.doesNotMatch(r.stderr,/ERROR:|leaked/);
    return r.stdout;
  }
  for(const name of ['lowarms','calibrated']){
    const dest=name+'-compare';
    const result=compare(name,dest,name==='calibrated'?0:5,'--frame','16','upperarm.l','wrist.l','hand.l','hand.r');
    const report=JSON.parse(fs.readFileSync(path.join(base,dest,'motion.json')));
    assert.deepEqual(report,JSON.parse(result.match(/^MOTION_COMPARE (.+)$/m)[1]));
    assert.equal(report.passed,name==='calibrated');
    assert.ok(report.checks.every(c=>c.review_frame===16 && c.frames===51 && (report.passed?c.peak_m<0.001:c.peak_m>0.35)));
    assert.match(compare(name,dest,4,'wrist.r'),/fresh output/);
  }
  assert.match(compare('calibrated','invalid-joint',4,'hand.bad'),/Missing mapped joint/);
  assert.match(compare('calibrated','invalid-frame',4,'--frame','51','hand.r'),/outside/);
  function fitSocket(folder,out,code,source,target,meters='0.001',frame='16'){
    const r=spawnSync(godot,['--headless','--path',game,'--script',folder+'/fit_socket.gd','--quit-after','120',
      '--','res://ref',source,target,'Celebrate',frame,meters,'0.1',out],{encoding:'utf8',timeout:20000});
    assert.equal(r.status,code,r.stdout+r.stderr);
    assert.doesNotMatch(r.stderr,/ERROR:|leaked/);
    if(code===4)return r.stdout;
    const report=JSON.parse(fs.readFileSync(path.join(out,'socket.json')));
    assert.deepEqual(report,JSON.parse(r.stdout.match(/^SOCKET_FIT (.+)$/m)[1]));
    assert.equal(report.passed,code===0);
    for(const lod of ['model','low'])assert.equal(fs.existsSync(path.join(out,lod+'.tscn')),report.passed);
    return report.checks;
  }
  for(const [side,key] of [['left','handslot.l'],['right','handslot.r']]){
    const out=path.join(game,side);
    const checks=fitSocket('calibrated',out,0,key,key);
    assert.equal(checks.length,4);
    assert.ok(checks.every(c=>c.passed && c.raw_deg>35 && c.peak_deg<0.001 && c.peak_m<0.00001));
    assert.match(fitSocket('calibrated',out,4,key,key),/fresh output/);
  }
  assert.match(fitSocket('calibrated',path.join(base,'badBone'),4,'handslot.l','nonexistent'),/Missing bone/);
  assert.match(fitSocket('calibrated',path.join(base,'badFrame'),4,'handslot.l','handslot.l','0.001','51'),/valid frame/);
  const wrong=fitSocket('calibrated',path.join(base,'opposite'),5,'handslot.l','handslot.r','10');
  assert.ok(wrong.some(c=>c.peak_deg>60 && c.peak_m<10));
  const drift=fitSocket('lowarms',path.join(base,'drift'),5,'handslot.l','handslot.l');
  assert.ok(drift.some(c=>c.peak_m>0.35 && c.peak_deg<0.1));
  const lamp=run(godot,'--headless','--fixed-fps','60','--path',game,'--script',local('production/socket_prop.gd'),'--quit-after','500');
  assert.match(lamp,/LAMP_OK/);
  assert.equal(lamp.match(/^LAMP /gm).length,8);
  function propCheck(id,offset,angle,status,...params){
    const scene=path.join(game,id+'.tscn');
    fs.writeFileSync(scene,`[gd_scene format=3]
[ext_resource type="PackedScene" path="res://lantern.glb" id="1"]
[node name="Lamp" type="Node3D"]
[node name="Pole" parent="." instance=ExtResource("1")]
position = Vector3(${offset},0,0)
rotation = Vector3(0,${angle},1.5707963)
scale = Vector3(0.55,0.55,0.55)
`);
    return inspectProp(id,id,status,...params);
  }
  function inspectProp(id,scene,status,...params){
    const out=path.join(base,id);
    const r=spawnSync(godot,['--headless','--fixed-fps','60','--path',game,'--script','calibrated/check_prop.gd',
      '--quit-after','1500','--','res://left','res://'+scene+'.tscn',out,...params],{encoding:'utf8',timeout:30000});
    assert.equal(r.status,status,r.stdout+r.stderr);
    assert.doesNotMatch(r.stderr,/ERROR:|leaked/);
    if(status===4)return r.stdout;
    const report=JSON.parse(fs.readFileSync(path.join(out,'contacts.json')));
    assert.deepEqual(report,JSON.parse(r.stdout.match(/^PROP_CONTACT (.+)$/m)[1]));
    assert.equal(report.passed,status===0);
    assert.equal(report.checks.length,4);
    return report.checks;
  }
  const hand=['Knight_ArmLeft','0.15'];
  assert.match(propCheck('missingArm',0.07,0,4,'Typo','0.15'),/Unknown contact mesh/);
  assert.match(propCheck('duplicateArm',0.07,0,4,...hand,...hand),/distinct actor mesh/);
  fs.writeFileSync(path.join(game,'point.tscn'),`[gd_scene format=3]
[sub_resource type="PointMesh" id="point"]
[node name="Dot" type="MeshInstance3D"]
mesh = SubResource("point")
`);
  assert.match(inspectProp('point','point',4),/Expected triangles/);
  assert.ok(!fs.existsSync(path.join(base,'point/contacts.json')));
  const strict=propCheck('strictLamp',0.07,0,5);
  assert.ok(strict.every(c=>c.contacts.Knight_ArmLeft.frames.length===c.frames));
  const forearm=propCheck('longLamp',0.17,0,5,...hand);
  assert.ok(forearm.filter(c=>c.clip==='Celebrate').every(c=>c.contacts.Knight_ArmLeft.witness.distance_m>0.15));
  const tilted=propCheck('tiltedLamp',0.07,-0.55,5,...hand);
  assert.ok(tilted.filter(c=>c.clip==='Celebrate').every(c=>c.contacts.Knight_Helmet.frames.includes(16)));
  const loose=propCheck('looseLamp',-1.8,0,5,'--require-contact',...hand);
  assert.ok(loose.every(c=>c.missing.Knight_ArmLeft.length===c.frames && c.failed_frames===c.frames));
  const fixed=propCheck('fixedLamp',0.07,0,0,'--require-contact',...hand);
  assert.ok(fixed.every(c=>c.allowed_frames===c.frames && !c.failed_frames));
  assert.match(propCheck('invalidSteps',0.07,0,4,'--substeps','0'),/1..64 substeps/);
  assert.match(propCheck('offGrid',0.07,0,4,'--review','Walk','0.25','--substeps','2'),/off the sample grid/);
  const keys=propCheck('keysOnly',0.07,-0.04,0,'--require-contact',...hand);
  assert.ok(keys.every(c=>c.samples===c.frames && c.failed_samples===0));
  const between=propCheck('betweenKeys',0.07,-0.04,5,'--require-contact','--substeps','4',...hand);
  for(const row of between){
    assert.equal(row.samples,(row.frames-1)*4+1);
    assert.equal(row.failed_frames,0);
    if(row.clip==='Celebrate'){
      assert.ok(row.failed_samples>0 && row.contacts.Knight_LegLeft.frames.includes(0.5));
      assert.ok(row.failure_windows.some(w=>w.first_tick<=2 && w.last_tick>=2 && w.end_s>=1/60));
    }
  }
  const stable=propCheck('stable',0.07,0,0,'--substeps','4','--require-contact',...hand);
  assert.ok(stable.every(c=>c.allowed_samples===c.samples && !c.failed_samples));
  run(godot,'--headless','--path',game,'--script',local('production/prop_motion.gd'),'--quit-after','30');
  const motion=['--animate','--require-contact',...hand];
  assert.match(inspectProp('noSync','hinge',4,...hand),/Expected one AnimationPlayer/);
  assert.match(inspectProp('tooShort','shortClip',4,...motion),/Match prop duration/);
  for(const mode of ['hinge','skin']){
    const checks=inspectProp(mode,mode,5,...motion);
    assert.ok(checks.every(c=>c.failed_frames===0 && c.extra_keys===1 && c.samples===c.frames+1));
    for(const row of checks.filter(c=>c.clip==='Celebrate')){
      assert.equal(row.failed_samples,1);
      assert.ok(Math.abs(row.contacts.Knight_Helmet.first-16.5)<0.00001);
    }
  }
  const keyed=inspectProp('alignedKey','skin',5,'--substeps','2',...motion);
  assert.ok(keyed.every(c=>c.extra_keys===0 && c.samples===2*c.frames-1));
  const still=inspectProp('noSwing','steady',0,...motion);
  assert.ok(still.every(c=>c.allowed_samples===c.samples && c.failed_samples===0));
  const file=path.join(game,'calibrated','budget.json');
  const invalid=JSON.parse(fs.readFileSync(file));
  delete invalid.transfer.clips.Walk.contactTracks['hand.r'];
  fs.writeFileSync(file,JSON.stringify(invalid));
  const fail=spawnSync(godot,args,{encoding:'utf8',timeout:20000});
  assert.equal(fail.status,5);
  assert.match(fail.stdout,/missing calibrated joint track hand.r/);
});

test('mixed batch keeps successes, isolates budget failures and replays only failed jobs', {
  skip:!fs.existsSync(blender),
},async t => {
  const {deriveBatch} = await import('../lib/project/production/blender.mjs');
  const root = fs.mkdtempSync(path.join(process.env.GA_TEST_DIR || os.tmpdir(),'ga-batch-'));
  if (!process.env.GA_TEST_DIR) t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  console.log(root);
  const dir = path.join(root,'result');
  fs.copyFileSync(traveler,path.join(root,'hero.glb'));
  const props = local('../../../games/traffic/game/assets/style-low-poly-diorama/');
  fs.copyFileSync(path.join(props,'cart.glb'),path.join(root,'cart.glb'));
  fs.cpSync(path.join(props,'Textures'),path.join(root,'Textures'),{recursive:true});
  const rules = JSON.parse(fs.readFileSync(local('../lib/project/production/examples/art.json')));
  const options = {trusted:true,blender,root};
  const input = {assets:[
    {id:'Cart',source:'cart.glb',rules:{...rules,bones:[],contact:'none',packTextures:true}},
    {id:'Hero',source:'hero.glb',rules:{...rules,bones:['hips','upperarm.l'],contact:'hips',triangles:4}},
  ],transfers:[]};
  const invalid = structuredClone(input);
  invalid.assets[0].source = '../cart.glb';
  assert.throws(()=>deriveBatch(invalid,dir,options),/Invalid asset path/);
  fs.symlinkSync('hero.glb',path.join(root,'alias.glb'));
  invalid.assets[0].source = 'alias.glb';
  assert.throws(()=>deriveBatch(invalid,dir,options),/Linked/);
  assert.ok(!fs.existsSync(dir));
  assert.throws(()=>deriveBatch(input,dir,options),e=>e.exit===6 && e.message.includes('Hero'));
  const results = JSON.parse(fs.readFileSync(path.join(dir,'results.json')));
  assert.equal(results[0].status,'passed');
  assert.equal(results[0].hashes['editable.blend'],digest(fs.readFileSync(path.join(dir,'Cart/editable.blend'))));
  assert.match(results[1].message,/Triangle budget/);
  const retry = JSON.parse(fs.readFileSync(path.join(dir,'retry.json')));
  assert.equal(retry.assets.length,1);
  retry.assets[0].rules.triangles = 10000;
  const fixed = deriveBatch(retry,path.join(root,'second'),options);
  assert.equal(fixed.results[0].status,'passed');
  assert.equal(digest(fs.readFileSync(path.join(dir,'Cart/model.glb'))),results[0].hashes['model.glb']);
});

test('support chains hold a single sole across unmapped leg helpers and expose between-key slip',{
  skip:!godot || !fs.existsSync(blender),
},t=>{
  const base=fs.mkdtempSync(path.join(process.env.GA_TEST_DIR||os.tmpdir(),'ga-sole-'));
  if(!process.env.GA_TEST_DIR)t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  else console.log(base);
  const original=path.join(base,'base.blend'),target=path.join(base,'legs.blend');
  run(blender,'-b','--factory-startup','--disable-autoexec','--python-exit-code','5',
    '--python',local('production/alternate_rig.py'),'--',traveler,original);
  run(blender,'-b','--disable-autoexec',original,'--python-exit-code','5',
    '--python',local('production/leg_helpers.py'),'--',target);
  const options={source,target,trusted:true,blender};
  const rules=JSON.parse(fs.readFileSync(local('../lib/project/production/examples/retarget.json')));
  for(const joint of rules.joints)joint.target=joint.source.replace('hips','Pelvis').replace('upperarm','Bicep');
  rules.translationScale=1.2;
  rules.plants=[{clip:'Walk',bone:'foot.l',start:1,end:6,release:6,maxShift:0.35}];
  const bake=(name,input,settings=options)=>{
    const game=path.join(base,name);
    const baked=path.join(base,name+'-baked');
    const result=retargetAsset(input,baked,settings);
    fs.mkdirSync(game);
    for(const file of ['model.glb','low.glb','model.glb.import','low.glb.import','budget.json','check_motion.gd','pose_surface.gd'])
      fs.copyFileSync(path.join(baked,file),path.join(game,file));
    fs.writeFileSync(path.join(game,'project.godot'),'config_version=5\n');
    run(godot,'--headless','--path',game,'--import');
    return result.report.transfer.clips;
  };
  const check=(name,code,...args)=>{
    const r=spawnSync(godot,['--headless','--path',path.join(base,name),'--script','check_motion.gd',
      '--quit-after','100','--',...args],{encoding:'utf8',timeout:30000});
    assert.equal(r.status,code,r.stdout+r.stderr);
    assert.doesNotMatch(r.stderr,/ERROR:|leaked/);
    if(code!==4)return JSON.parse(r.stdout.split('GA_MOTION ')[1].trim());
  };
  const sole=['--marker','foot.l','toes.l'];
  const strict=['--substeps','8','--max-drift-mm','0.2',...sole];
  bake('root',rules);
  const root=check('root',5,...sole);
  assert.ok(root.failures.every(msg=>msg.includes('marker drift')));
  assert.ok(root.checks.filter(c=>c.clip==='Walk').every(c=>c.marker_drift_m>0.08 && c.drift_m<0.00001));
  const badReport=path.join(base,'root','budget.json');
  const changed=JSON.parse(fs.readFileSync(badReport));
  changed.transfer.clips.Walk.supports[0].solver='two-link';
  fs.writeFileSync(badReport,JSON.stringify(changed));
  const unlocked=check('root',5);
  assert.equal(unlocked.failures.length,2);
  assert.ok(unlocked.failures.every(msg=>msg.includes('support rotation')));
  for(const bone of rules.contacts)rules.plants.push({clip:'Celebrate',bone,start:0,end:38,release:10,maxShift:0.15});
  assert.throws(()=>retargetAsset(rules,path.join(base,'implicit'),options),/Map both links/);
  rules.supportChains=['l','r'].map(side=>({upper:'upperleg.'+side,mid:'lowerleg.'+side,tip:'foot.'+side}));
  const wrong=structuredClone(rules);
  wrong.supportChains[0].mid='lowerleg.r';
  assert.throws(()=>retargetAsset(wrong,path.join(base,'wrong'),options),/cannot skip mapped joint/);
  const clips=bake('named',rules);
  assert.deepEqual(clips.Walk.supports[0].helpers,['Spacer_upperleg.l','Spacer_lowerleg.l']);
  assert.equal(clips.Walk.supports[0].solver,'two-link');
  assert.equal(clips.Celebrate.supports.length,2);
  check('named',4,'--substeps','0');
  assert.match(check('named',5,'--marker','foot.l','toes.r').failures[0],/descendant/);
  assert.deepEqual(check('named',0,...sole).failures,[]);
  const sampled=check('named',5,...strict);
  assert.ok(sampled.checks.filter(c=>c.clip==='Walk').every(c=>c.marker_peak.frame===5.5 && c.marker_drift_m>0.0004));
  rules.fps*=2;
  for(const p of rules.plants)for(const key of ['start','end','release'])p[key]*=2;
  bake('dense',rules);
  const editable=path.join(base,'dense-baked','editable.blend');
  assert.match(run(blender,'-b','--disable-autoexec',editable,'--python-exit-code','5',
    '--python',local('production/reload_sole.py')),/SOLE_RELOAD_OK/);
  const dense=check('dense',0,...strict,'--marker','foot.r','toes.r');
  assert.equal(dense.checks.length,4);
  for(const row of dense.checks){
    assert.equal(row.support_samples,row.clip==='Walk'?81:1218);
    assert.ok(row.support_angle_deg<0.1 && row.marker_drift_m<0.0002 && row.drift_m<0.0002);
  }
  const meshArgs=['--sole','foot.l','Knight_LegLeft','--sole','foot.r','Knight_LegRight'];
  const raw=check('dense',5,'--substeps','4',...meshArgs);
  assert.ok(raw.checks.some(c=>c.soles.some(s=>s.penetration_m>0.025)));
  assert.ok(raw.checks.some(c=>c.soles.some(s=>s.slip_m>0.028)));
  assert.match(check('dense',5,'--sole','foot.l','Knight_LegRight').failures[0],/no weights/);
  const before=digest(fs.readFileSync(target));
  const feet=[{bone:'foot.l',mesh:'Knight_LegLeft'},{bone:'foot.r',mesh:'Knight_LegRight'}];
  rules.soleFit={floorY:0,maxCorrection:0.04,maxError:0.002,feet,rigidBand:{height:0.025,fade:0.035}};
  const reject=(id,overrides,message)=>{
    const failed=path.join(base,id);
    assert.throws(()=>retargetAsset({...rules,soleFit:{...rules.soleFit,...overrides}},failed,options),message);
    assert.ok(!fs.existsSync(path.join(failed,'budget.json')));
  };
  reject('partial',{feet:feet.slice(0,1)},/Missing sole mesh/);
  reject('tooHigh',{rigidBand:{height:0.15,fade:0.1}},/below the ankle/);
  reject('far',{maxCorrection:0.001},/exceeds maxCorrection/);
  const fit=bake('fit',rules);
  assert.ok(fit.Walk.soleFit.shiftY>0.02);
  for(const entry of Object.values(fit)){
    assert.ok(entry.soleFit.lowAfter.every(n=>Math.abs(n)<0.0003));
    assert.ok(Object.values(entry.soleFit.weightEdits).every(e=>e.changedVertices>0));
  }
  const fitted=check('fit',0,...strict,'--max-gap-mm','0.3','--max-slip-mm','0.2');
  const contacts=fitted.checks.flatMap(c=>c.soles);
  assert.equal(contacts.length,6);
  assert.ok(contacts.every(s=>s.vertices>0 && s.gap_m<0.0003 && s.penetration_m<0.0003 && s.slip_m<0.0002));
  assert.ok(check('fit',5,'--max-gap-mm','0.05').failures.some(m=>m.includes('sole height')));
  const stance=[...strict,'--marker','foot.r','toes.r','--min-span-mm','250','--max-gap-mm','0.3','--max-slip-mm','0.2'];
  assert.ok(check('fit',5,...stance).failures.some(m=>m.includes('contact span')));
  reject('tilt',{maxTiltDegrees:10},/exceeds maxTiltDegrees/);
  rules.soleFit.maxTiltDegrees=30;
  const leveled=bake('flat',rules);
  assert.ok(leveled.Walk.supports[0].tiltDegrees>25);
  const floor=check('flat',0,...stance);
  assert.equal(floor.checks.length,4);
  assert.ok(floor.checks.every(c=>c.soles.length && c.soles.every(s=>s.min_span_m>0.39)));
  check('flat',4,'--review-sole','Walk','foot.l','2',path.join(base,'no-screen'));
  assert.ok(!fs.existsSync(path.join(base,'no-screen')));
  const flatGame=path.join(base,'flat');
  fs.writeFileSync(path.join(flatGame,'ground.tscn'),`[gd_scene load_steps=2 format=3]
[sub_resource type="BoxShape3D" id="Ground"]
size = Vector3(10,1,10)
[node name="Deck" type="StaticBody3D"]
[node name="Ground" type="CollisionShape3D" parent="."]
position = Vector3(0,-0.5,0)
shape = SubResource("Ground")
`);
  writeBundle(path.join(flatGame,'map'),projectHost().invoke('world','stream',{
    sectors:[{id:'A',scene:'ground.tscn',origin:[0,0,0],radius:6}],preloadDistance:0,hysteresis:1
  }));
  const terrain=(height,mask='1')=>['--terrain','res://map/open_world.tscn','A','1',height,'2','0.6',mask,'1'];
  const deck=check('flat',0,...stance,...terrain('0'));
  assert.ok(deck.checks.every(c=>c.soles.every(s=>s.terrain_rays>0 && s.terrain_error_m<0.0003 && s.terrain_span_m>0.39)));
  assert.ok(check('flat',5,...terrain('0.01')).failures.some(m=>m.includes('terrain contact')));
  assert.ok(check('flat',5,...terrain('0','2')).failures.some(m=>m.includes('Missing terrain')));
  check('flat',4,...terrain('NaN'));
  const grade={x:0.2,z:-0.15};
  check('flat',4,'--grade','NaN','0');
  const wrongPlane=check('flat',5,...stance,'--grade','0.2','-0.15');
  assert.ok(wrongPlane.checks.some(c=>c.soles.some(s=>s.penetration_m>0.08)));
  reject('gradeLimit',{grade,maxCorrection:0.01,maxTiltDegrees:50},/exceeds maxCorrection/);
  Object.assign(rules.soleFit,{grade,maxCorrection:0.14,maxTiltDegrees:50,minBendDegrees:18});
  rules.preserveMeshes=feet.map(f=>f.mesh);
  const hillside=bake('hillside',rules);
  assert.match(run(godot,'--headless','--path',path.join(base,'hillside'),'--script',
    local('production/translated_skin.gd'),'--quit-after','60'),/SKIN_OFFSET/);
  const [left,right]=hillside.Celebrate.supports;
  assert.ok(left.gradeShiftY>0.06 && right.gradeShiftY< -0.02);
  assert.ok(right.rootShift>0.01 && right.rootShift<0.03 && right.bendDegrees[0]>17.99);
  const inclined=check('hillside',0,...stance);
  assert.equal(inclined.checks.length,4);
  assert.ok(inclined.checks.every(c=>c.soles.every(s=>s.min_span_m>0.39 && s.bend_min_deg>17.99)));
  check('hillside',5,...stance,'--grade','0','0');
  const sweep=['--max-swing-penetration-mm','0.3'];
  check('hillside',4,sweep[0],'0');
  const rawSwing=check('hillside',5,...stance,...sweep);
  assert.ok(rawSwing.checks.some(c=>c.clip==='Walk' && c.swings.some(m=>m.bone==='foot.l' && m.penetration_m>0.08)));
  const swing={substeps:4,clearance:0.002,maxLift:0.15};
  reject('limitSwing',{swing:{...swing,maxLift:0.01}},/exceeds maxLift/);
  const fixed=bake('cleared',{...rules,soleFit:{...rules.soleFit,swing}});
  assert.ok(fixed.Walk.soleFit.poleCorrections['foot.l']>0);
  assert.ok(fixed.Walk.soleFit.swingBefore['foot.l'].penetration>0.08);
  for(const clip of Object.values(fixed)){
    for(const report of [clip.soleFit.swingAfter,clip.soleFit.lowSwing])
      assert.ok(feet.every(f=>report[f.bone].penetration<0.0003));
  }
  const auto=check('cleared',0);
  assert.ok(auto.checks.every(c=>c.swings.every(m=>m.substeps===4)));
  const rampGame=path.join(base,'cleared');
  const tilt=Math.atan(Math.hypot(grade.x,grade.z));
  fs.writeFileSync(path.join(rampGame,'ramp.tscn'),`[gd_scene format=3]
[sub_resource type="BoxShape3D" id="Ramp"]
size = Vector3(10,1,10)
[node name="Slope" type="StaticBody3D"]
[node name="Surface" type="CollisionShape3D" parent="."]
position = Vector3(${Math.sin(tilt)/2},${-Math.cos(tilt)/2},0)
rotation = Vector3(0,0,${tilt})
shape = SubResource("Ramp")
`);
  writeBundle(path.join(rampGame,'map'),projectHost().invoke('world','stream',{
    sectors:[{id:'A',scene:'ramp.tscn',origin:[0,0,0],radius:6}],preloadDistance:0,hysteresis:1
  }));
  const ramp=y=>['--terrain','res://map/open_world.tscn','A','0',y,'0',String(Math.atan2(grade.z,grade.x)),'1','1'];
  const swept=check('cleared',0,...stance,...sweep,...ramp('0'));
  const buried=check('cleared',5,...sweep,...ramp('-0.01'));
  assert.ok(buried.failures.some(m=>m.includes('swing penetration')));
  assert.equal(swept.checks.length,4);
  for(const c of swept.checks){
    assert.deepEqual(c.swings.map(m=>m.samples),c.clip==='Walk'?[432,513]:[192,192]);
    assert.ok(c.swings.every(m=>m.terrain_rays>0 && m.penetration_m<0.0003));
  }
  const joined=path.join(base,'body.blend');
  run(blender,'-b','--disable-autoexec',target,'--python-exit-code','5',
    '--python',local('production/shared_skin.py'),'--',joined);
  const bodyDigest=digest(fs.readFileSync(joined));
  const shared={...rules,soleFit:{...rules.soleFit,swing,feet:feet.map(({bone})=>({bone,mesh:'TravelerSkin'}))}};
  delete shared.preserveMeshes;
  const single={...options,target:joined};
  assert.throws(()=>retargetAsset(shared,path.join(base,'ambiguous'),single),/Duplicate sole mesh/);
  shared.soleFit.selection='footWeights';
  const aggressive={...shared,morphLod:{ratio:0.5,maxErrorMeters:0.01}};
  assert.throws(()=>retargetAsset(aggressive,path.join(base,'lost'),single),/exceeds maxErrorMeters/);
  assert.ok(!fs.existsSync(path.join(base,'lost','budget.json')));
  shared.morphLod={ratio:0.8,maxErrorMeters:0.01};
  const combined=bake('combined',shared,single);
  for(const {bone} of feet){
    const fit=combined.Celebrate.soleFit;
    assert.ok(fit.weightEdits[bone].changedVertices>0);
    assert.ok(fit.selectedVertices[bone]>fit.lowSelectedVertices[bone] && fit.lowSelectedVertices[bone]>50);
  }
  const game=path.join(base,'combined');
  fs.copyFileSync(path.join(rampGame,'ramp.tscn'),path.join(game,'ramp.tscn'));
  fs.cpSync(path.join(rampGame,'map'),path.join(game,'map'),{recursive:true});
  const both=check('combined',0,...stance,...sweep,...ramp('0'));
  assert.equal(both.checks.length,4);
  // Morph probes run on the first action of each exported model.
  for(const lod of ['model','low']){
    const rows=both.checks.filter(c=>c.lod===lod);
    assert.deepEqual(rows.map(c=>c.clip).sort(),['Celebrate','Walk']);
    assert.equal(rows.find(c=>c.clip==='Walk').expression_samples,2);
  }
  for(const c of both.checks){
    assert.ok(c.soles.every(m=>m.selected_vertices>50 && m.min_span_m>0.39 && m.slip_m<0.0002));
    assert.ok(c.swings.every(m=>m.selected_vertices>50 && m.terrain_rays>0 && m.penetration_m<0.0003));
  }
  assert.ok(check('combined',5,...sweep,...ramp('-0.01')).failures.some(m=>m.includes('swing penetration')));
  const budget=path.join(game,'budget.json');
  const report=JSON.parse(fs.readFileSync(budget));
  assert.equal(report.exports.low.meshes.find(m=>m.name==='TravelerSkin').surfaces,2);
  delete report.transfer.clips.Walk.soleFit.selection;
  fs.writeFileSync(budget,JSON.stringify(report));
  assert.ok(check('combined',5).failures.some(m=>m.includes('shared mesh')));
  assert.equal(digest(fs.readFileSync(joined)),bodyDigest);
  const [masked,missing,active]=['masked','missing','active'].map(id=>path.join(base,id+'.blend'));
  run(blender,'-b','--disable-autoexec',joined,'--python-exit-code','5',
    '--python',local('production/masked_keys.py'),'--',masked,missing,active);
  const originalMasked=digest(fs.readFileSync(masked));
  const soft={...single,target:masked};
  const relative={...shared,shapePolicy:'bakeRelative'};
  const locked={...relative,expressionStride:23,preserveMeshes:['Knight_Helmet'],morphLod:{...relative.morphLod,lockDeformed:true}};
  assert.throws(()=>retargetAsset({...shared,expressionStride:1},path.join(base,'no-shape-policy'),soft),/requires shapePolicy/);
  assert.throws(()=>retargetAsset({...locked,expressionStride:0},path.join(base,'zero-stride'),soft),/expressionStride/);
  assert.throws(()=>retargetAsset(shared,path.join(base,'implicit-mask'),soft),/neutral relative shape/);
  assert.throws(()=>retargetAsset(locked,path.join(base,'missing'),{...soft,target:missing}),/Missing shape mask/);
  assert.throws(()=>retargetAsset(locked,path.join(base,'active'),{...soft,target:active}),/neutral relative shape/);
  assert.throws(()=>retargetAsset(relative,path.join(base,'unlocked'),soft),/exceeds maxErrorMeters/);
  const prepared=deriveAsset({...JSON.parse(fs.readFileSync(local('../lib/project/production/examples/art.json'))),
    bones:[],contact:'none',triangles:10000,lodRatio:0.8,shapePolicy:'bakeRelative',morphLod:locked.morphLod},
    path.join(base,'prepared'),{trusted:true,source:masked,blender});
  assert.equal(prepared.report.shapeBake.TravelerSkin.keys.Lift.relativeTo,'CheekLeft');
  bake('masked',locked,soft);
  const maskedReport=path.join(base,'masked','budget.json');
  const result=JSON.parse(fs.readFileSync(maskedReport));
  const conversion=result.shapeBake.TravelerSkin;
  assert.equal(conversion.keys.CheekLeft.mask,'SoftMask');
  assert.equal(conversion.probes,4);
  assert.ok(conversion.maxPoseErrorMeters<0.00001);
  const reduced=result.morphLod.TravelerSkin;
  assert.ok(reduced.lockedVertices>0 && reduced.lowTriangles<reduced.highTriangles);
  assert.ok(Math.max(...Object.values(reduced.errorMeters))<=0.01);
  const helmet=JSON.parse(fs.readFileSync(local('../lib/project/production/examples/fit.json')));
  helmet.inner='TravelerSkin';
  helmet.samples.push({clip:'Celebrate',frame:20,
    expressions:['CheekLeft','CheekRight','Lift'].map(name=>({name,weight:0.5}))});
  const coverage=inspectFit(helmet,path.join(base,'mask-fit'),{trusted:true,godot,
    model:path.join(base,'masked','model.glb'),low:path.join(base,'masked','low.glb')});
  assert.ok(coverage.worst.exposedFraction<helmet.maxExposedFraction);
  const poses=check('masked',0,...stance,...sweep);
  assert.equal(poses.checks.length,4);
  for(const c of poses.checks){
    assert.equal(c.expression_frames,1+Math.ceil((c.frames-1)/23));
    assert.equal(c.expression_samples,4*c.expression_frames);
    assert.ok(c.worst_expression.frame<c.frames);
    assert.ok(c.expression_markers>0 && c.expression_marker_error_m<0.001);
  }
  const probes=result.transfer.clips.Celebrate.lowExpressions;
  assert.equal(probes.at(-1).frame,result.transfer.clips.Celebrate.frames-1);
  const last=probes.pop();
  fs.writeFileSync(maskedReport,JSON.stringify(result));
  assert.ok(check('masked',5).failures.some(m=>m.includes('incomplete expression schedule')));
  probes.push(last);
  probes.find(p=>p.frame===23 && !p.shape).markers[0].posed[0]+=0.12;
  fs.writeFileSync(maskedReport,JSON.stringify(result));
  assert.ok(check('masked',5).failures.some(m=>m.includes('expression vertex')));
  run(blender,'-b','--disable-autoexec',path.join(base,'masked-baked','editable.blend'),
    '--python-exit-code','5','--python-expr',
    'import bpy; k=bpy.data.objects["TravelerSkin"].data.shape_keys.key_blocks; assert k["Lift"].relative_key==k["CheekLeft"] and k["Lift"].vertex_group=="SoftMask"');
  assert.equal(digest(fs.readFileSync(masked)),originalMasked);
  const file=path.join(base,'hillside','budget.json');
  const swapped=JSON.parse(fs.readFileSync(file));
  swapped.transfer.clips.Celebrate.soleFit.minBendDegrees=25;
  fs.writeFileSync(file,JSON.stringify(swapped));
  assert.ok(check('hillside',5,...stance).failures.some(m=>m.includes('minBendDegrees')));
  assert.equal(digest(fs.readFileSync(target)),before);
});

test('face tracks follow two transferred clips and reset unused keys across both LODs',{
  skip:!godot || !fs.existsSync(blender),
},t=>{
  const root=fs.mkdtempSync(path.resolve(process.env.GA_TEST_DIR||os.tmpdir(),'ga-face-'));
  if(!process.env.GA_TEST_DIR)t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const motion=path.join(root,'motion.blend'),target=path.join(root,'target.blend');
  const setup=['-b','--factory-startup','--disable-autoexec','--python-exit-code','5'];
  run(blender,...setup,'--python',local('production/face_source.py'),'--',source,motion);
  run(blender,...setup,'--python',local('production/alternate_rig.py'),'--',traveler,target);
  const options={trusted:true,source:motion,target,blender};
  const rules=JSON.parse(fs.readFileSync(local('../lib/project/production/examples/retarget.json')));
  for(const joint of rules.joints)joint.target=joint.source.replace('hips','Pelvis').replace('upperarm','Bicep');
  rules.translationScale=1.2;
  rules.faceTracks=[['Walk','Grin','CheekRight'],['Celebrate','Laugh','CheekLeft']].map(([clip,action,key])=>
    ({clip,action,sourceMesh:'SourceFace',targetMesh:'Knight_Head',keys:[{source:'Smile',target:key}]}));
  const first=rules.faceTracks[0];
  for(const [name,tracks,reason] of [
    ['duplicate',[first,first],/Duplicate face control/],
    ['unknown',[{...first,clip:'Missing'}],/Unknown face clip/],
    ['absent',[{...first,keys:[{source:'Frown',target:'CheekLeft'}]}],/Missing or muted source/],
    ['mismatch',[{...first,targetMesh:'Ghost'}],/Missing skinned face target/],
  ]){
    const rejected=path.join(root,name);
    assert.throws(()=>retargetAsset({...rules,faceTracks:tracks},rejected,options),reason);
    assert.ok(!fs.existsSync(path.join(rejected,'budget.json')));
  }
  const out=path.join(root,'baked'),game=path.join(root,'game');
  const report=retargetAsset(rules,out,options).report;
  assert.match(run(blender,'-b','--disable-autoexec',path.join(out,'editable.blend'),'--python-exit-code','5',
    '--python',local('production/face_reopen.py')),/FACE_SLOTS_OK/);
  fs.mkdirSync(game);
  for(const file of ['model.glb','low.glb','model.glb.import','low.glb.import','budget.json','check_motion.gd','pose_surface.gd'])
    fs.copyFileSync(path.join(out,file),path.join(game,file));
  fs.writeFileSync(path.join(game,'project.godot'),'config_version=5\n');
  run(godot,'--headless','--path',game,'--import');
  const args=['--headless','--path',game,'--script','check_motion.gd','--quit-after','100'];
  const data=JSON.parse(run(godot,...args).split('GA_MOTION ')[1].trim());
  assert.equal(data.checks.length,4);
  for(const c of data.checks)assert.ok(c.face_samples===2*c.frames && c.face_weight_error<0.0001);
  report.transfer.clips.Walk.faceTracks.Knight_Head.CheekRight[16]=0;
  fs.writeFileSync(path.join(game,'budget.json'),JSON.stringify(report));
  const bad=spawnSync(godot,args,{encoding:'utf8',timeout:30000});
  assert.equal(bad.status,5,bad.stdout+bad.stderr);
  assert.match(bad.stdout,/face weight differs from Blender for Walk/);
});

const rigifyRecipe = ()=>JSON.parse(fs.readFileSync(local('../lib/project/production/examples/rigify.json')));

test('translation fitting requires distinct complete chains in single and batch recipes',()=>{
  const host=projectHost(), rules=rigifyRecipe();
  const generate=()=>host.invoke('art','retarget',rules);
  assert.deepEqual(generate(),generate());
  rules.translationFit.starts=['lowerleg.l'];
  assert.throws(generate,/Unknown translation chain start lowerleg.l/);
  rules.translationFit.starts=['upperleg.r','upperleg.r'];
  assert.throws(()=>host.invoke('art','batch',{assets:[],transfers:[
    {id:'suit',rules,source:'actor.glb',target:'target.blend'}
  ]}),/Duplicate translation chain/);
});

test('Basic Human FK target fits leg displacement and holds both ankles in Godot',{
  skip:!godot || !fs.existsSync(blender),
},t=>{
  const base=fs.mkdtempSync(path.resolve(process.env.GA_TEST_DIR||os.tmpdir(),'ga-rigify-'));
  if(!process.env.GA_TEST_DIR)t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  const target=path.join(base,'suit.blend');
  run(blender,'-b','--factory-startup','--disable-autoexec','--python-exit-code','5',
    '--python',local('production/basic_human.py'),'--',target);
  const original=digest(fs.readFileSync(target));
  const options={trusted:true,source,target,blender};
  const rules=rigifyRecipe();
  const invalid=structuredClone(rules);
  invalid.translationFit.starts.push('upperarm.l');
  assert.throws(()=>retargetAsset(invalid,path.join(base,'mixed'),options),/exceeds maxRelativeError/);
  assert.ok(!fs.existsSync(path.join(base,'mixed','budget.json')));
  const control={...rules,plants:[]};
  delete control.translationFit;
  const baseline=retargetAsset(control,path.join(base,'control'),options).report.transfer;
  const out=path.join(base,'baked'),game=path.join(base,'game');
  const transfer=retargetAsset(rules,out,options).report.transfer;
  assert.equal(digest(fs.readFileSync(target)),original);
  const fit=transfer.translationFit;
  assert.ok(fit.scale>2.6 && fit.scale<2.7 && fit.scale===fit.effective);
  for(const chain of fit.chains)
    assert.ok(Math.abs(chain.sourceMeters*fit.scale-chain.targetMeters)<1e-5);
  const holds=transfer.clips.Celebrate.supports;
  assert.equal(holds.length,2);
  for(const hold of holds){
    const points=baseline.clips.Celebrate.contactTracks[hold.bone];
    const peak=Math.max(...points.slice(0,hold.end+1).map(p=>Math.hypot(...p.map((x,i)=>x-points[0][i]))));
    assert.ok(peak>0.09 && hold.before<peak*0.7 && hold.after<0.00001);
  }
  fs.mkdirSync(game);
  for(const file of ['model.glb','low.glb','model.glb.import','low.glb.import','budget.json','check_motion.gd','pose_surface.gd'])
    fs.copyFileSync(path.join(out,file),path.join(game,file));
  fs.writeFileSync(path.join(game,'project.godot'),'config_version=5\n');
  run(godot,'--headless','--path',game,'--import');
  const log=run(godot,'--headless','--path',game,'--script','check_motion.gd','--','--substeps','8',
    '--marker','foot.L','toe.L','--marker','foot.R','toe.R');
  const {checks}=JSON.parse(log.split('GA_MOTION ')[1]);
  assert.equal(checks.length,4);
  for(const c of checks){
    assert.ok(c.chain_joints===12 && c.chain_error_m<0.00001);
    if(c.clip==='Celebrate')
      assert.ok(c.support_samples===1538 && c.drift_m<0.0002 && c.marker_drift_m<0.0002);
  }
});

const twistChain={start:'forearm.R',end:'hand.R',helpers:[
  {bone:'Roll1.R',weight:1/3},{bone:'Roll2.R',weight:2/3},
]};

test('twist helpers must be distinct unmapped joints with increasing cumulative weights',()=>{
  const host=projectHost();
  const build=patch=>host.invoke('art','batch',{assets:[],transfers:[{
    id:'Sleeve',source:'motion.blend',target:'sleeve.blend',
    rules:{...rigifyRecipe(),twistChains:[{...twistChain,...patch}]},
  }]});
  assert.doesNotThrow(()=>build({}));
  assert.doesNotThrow(()=>build({layout:'parallel'}));
  assert.throws(()=>build({createOnMeshes:['Arm']}),/requires parallel/);
  assert.throws(()=>build({layout:'parallel',createOnMeshes:['Arm','Arm']}),/Duplicate twist mesh/);
  assert.throws(()=>build({layout:'guessed'}),/layout/);
  assert.throws(()=>build({end:'wrist.r'}),/mapped twist endpoints/);
  assert.throws(()=>build({helpers:[...twistChain.helpers].reverse()}),/increasing twist/);
  assert.throws(()=>build({helpers:[{bone:'hand.R',weight:0.2}]}),/already mapped/);
  assert.throws(()=>build({helpers:[{bone:'Roll1.R',weight:1}]}),/increasing twist/);
  assert.throws(()=>build({helpers:[twistChain.helpers[0],twistChain.helpers[0]]}),/Duplicate twist helper/);
});

test('twist transfer shares a 210 degree wrist turn across a soft sleeve without moving the grip',{
  skip:!godot || !fs.existsSync(blender),
},t=>{
  const base=fs.mkdtempSync(path.resolve(process.env.GA_TEST_DIR||os.tmpdir(),'ga-twist-'));
  if(!process.env.GA_TEST_DIR)t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  else console.log(base);
  const bake=(script,...args)=>run(blender,'-b','--factory-startup','--disable-autoexec',
    '--python-exit-code','5','--python',local('production/'+script),'--',...args);
  const suit=path.join(base,'suit.blend');
  bake('basic_human.py',suit);
  bake('twist_rig.py',source,suit,base);
  const motion=path.join(base,'motion.blend'),target=path.join(base,'sleeve.blend');
  const hashes=()=>[motion,target].map(file=>digest(fs.readFileSync(file)));
  const original=hashes();
  const recipe={...rigifyRecipe(),plants:[],clips:[{source:'Turn',target:'Turn'}]};
  const transfer=(name,options)=>retargetAsset({...recipe,...options},path.join(base,name),
    {source:motion,target,trusted:true,blender}).report.transfer;
  const twistChains=[twistChain];
  assert.throws(()=>transfer('skip',{twistChains:[{...twistChain,helpers:twistChain.helpers.slice(1)}]}),/serial twist helper/);
  assert.throws(()=>transfer('singular',{twistChains,clips:[{source:'Reversal',target:'Turn'}]}),/Ambiguous twist/);
  for(const name of ['skip','singular'])assert.ok(!fs.existsSync(path.join(base,name,'budget.json')));
  transfer('control',{});
  const result=transfer('baked',{twistChains});
  const volume={start:'forearm.R',mesh:'Rescue',maxKeys:4,maxErrorMeters:0.00025};
  const morphLod={ratio:0.5,maxErrorMeters:0.02,lockDeformed:true};
  assert.throws(()=>transfer('unknown',{twistVolume:[volume]}),/Unknown volume twist chain/);
  assert.throws(()=>transfer('duplicate',{twistChains,twistVolume:[volume,volume]}),/Duplicate twist volume/);
  assert.throws(()=>transfer('few',{twistChains,twistVolume:[{...volume,maxKeys:1}]}),/increase maxKeys/);
  assert.ok(!fs.existsSync(path.join(base,'few','budget.json')));
  const corrected=transfer('corrected',{twistChains,twistVolume:[volume],morphLod,
    clips:[...recipe.clips,{source:'Walking_A',target:'Walk'}]});
  const [fit]=corrected.twistVolume;
  assert.equal(fit.controls.length,2);
  assert.ok(fit.correctedVertices>50 && fit.estimatedBeforeMeters>0.009);
  assert.ok(fit.estimatedAfterMeters<volume.maxErrorMeters);
  const gameDir=path.join(base,'corrected');
  fs.writeFileSync(path.join(gameDir,'project.godot'),'config_version=5\n');
  run(godot,'--headless','--path',gameDir,'--import');
  fs.copyFileSync(local('../lib/project/production/combat_pose.gd'),path.join(gameDir,'combat_pose.gd'));
  fs.copyFileSync(local('production/combat_volume.gd'),path.join(gameDir,'combat_volume.gd'));
  const poseLog=run(godot,'--headless','--path',gameDir,'--script','combat_volume.gd','--quit-after','300');
  const samples=[...poseLog.matchAll(/^COMBAT_VOLUME (.+)$/gm)].map(m=>JSON.parse(m[1]));
  assert.equal(samples.length,2);
  for(const metric of samples)assert.ok(metric.peak_error_m<volume.maxErrorMeters && metric.frame>0);
  const budgetFile=path.join(gameDir,'budget.json');
  const budget=JSON.parse(fs.readFileSync(budgetFile));
  assert.ok(budget.triangles.low<=budget.triangles.model*0.51);
  for(const tight of [false,true]){
    if(tight){
      budget.transfer.twistVolume[0].maxErrorMeters=0.00005;
      fs.writeFileSync(budgetFile,JSON.stringify(budget));
    }
    const check=spawnSync(godot,['--headless','--path',gameDir,'--script','check_motion.gd','--quit-after','300'],
      {encoding:'utf8',timeout:30000});
    assert.equal(check.status,tight?5:0,check.stdout+check.stderr);
    assert.doesNotMatch(check.stdout+check.stderr,/ERROR:|leaked/);
    const {checks,failures}=JSON.parse(check.stdout.match(/^GA_MOTION (.+)$/m)[1]);
    assert.equal(checks.length,4);
    for(const c of checks){
      const [metric]=c.twist_volume;
      if(c.clip==='Walk'){
        assert.ok(metric.peak_error_m<0.00001);
        continue;
      }
      assert.ok(metric.vertices>=fit.correctedVertices && metric.frame>0);
      assert.ok(Math.abs(metric.peak_error_m-fit.estimatedAfterMeters)<0.00001);
      assert.ok(metric.peak_error_m<volume.maxErrorMeters);
      if(tight)assert.ok(failures.some(f=>f.startsWith(c.lod+': twist radius exceeds limit')));
    }
  }
  assert.deepEqual(original,hashes());
  const degrees=result.clips.Turn.twists[0].degrees;
  assert.equal(degrees.length,121);
  for(const [i,value] of degrees.entries())assert.ok(Math.abs(value-210*i/120)<0.001);
  const out=path.join(base,'baked'),control=path.join(base,'control');
  const log=bake('twist_review.py',path.join(control,'editable.blend'),path.join(out,'editable.blend'));
  const review=JSON.parse(log.match(/^TWIST_REVIEW (.+)$/m)[1]);
  console.log(review);
  assert.ok(review.before_deg>175 && review.after_deg<71);
  assert.ok(review.vertices>50 && review.change_m>0.05);
  assert.ok(review.wrist_m<0.00001 && review.wrist_deg<0.001);
  for(const stale of [false,true]){
    const game=path.join(base,stale?'stale':'verified');
    fs.mkdirSync(game);
    for(const file of ['model.glb','low.glb','model.glb.import','low.glb.import','budget.json','check_motion.gd','pose_surface.gd'])
      fs.copyFileSync(path.join(stale && file==='low.glb'?control:out,file),path.join(game,file));
    fs.writeFileSync(path.join(game,'project.godot'),'config_version=5\n');
    run(godot,'--headless','--path',game,'--import');
    const r=spawnSync(godot,['--headless','--path',game,'--script','check_motion.gd','--quit-after','300'],
      {encoding:'utf8',timeout:30000});
    assert.equal(r.status,stale?5:0,r.stdout+r.stderr);
    assert.doesNotMatch(r.stdout+r.stderr,/ERROR:|leaked/);
    const {checks,failures}=JSON.parse(r.stdout.match(/^GA_MOTION (.+)$/m)[1]);
    assert.equal(checks.length,2);
    for(const c of checks){
      assert.equal(c.twist_samples,484);
      assert.ok(c.max_error_m<0.00001);
      if(stale && c.lod==='low'){
        assert.ok(c.twist_error_deg>130);
        assert.equal(c.worst_twist.bone,'Roll2.R');
        assert.equal(c.worst_twist.frame,120);
      }else assert.ok(c.twist_error_deg<0.001);
    }
    if(stale)assert.match(failures.join(' '),/low: twist rotation differs/);
    if(!stale && process.env.GA_VIEW_BUDGET==='1'){
      const output=path.join(base,'roll-view');
      run(godot,'--path',game,'--resolution','600x340','--script','check_motion.gd','--quit-after','300',
        '--','--review-roll','Turn','forearm.R','hand.R','90',output);
      for(const lod of ['model','low'])assert.ok(fs.statSync(path.join(output,lod+'.png')).size>1000);
      const bad=spawnSync(godot,['--path',game,'--resolution','600x340','--script','check_motion.gd',
        '--quit-after','300','--','--review-roll','Turn','forearm.R','hand.L','90',path.join(base,'wrong-arm')],
        {encoding:'utf8',timeout:30000});
      assert.equal(bad.status,5,bad.stdout+bad.stderr);
      assert.match(bad.stdout,/expected a limb chain/);
      assert.doesNotMatch(bad.stderr,/ERROR:|leaked/);
    }
  }
});

const strideRecipe=()=>JSON.parse(fs.readFileSync(local('../lib/project/production/examples/stride.json')));

test('stride fitting requires independent stances and a tracked motion joint',()=>{
  const host=projectHost(),rules=strideRecipe(),run=()=>host.invoke('art','retarget',rules);
  run();
  rules.contacts.pop();
  assert.throws(run,/Track the target motion bone/);
  rules.contacts.push('spine');
  delete rules.soleFit.selection;
  assert.throws(run,/Sole LOD lock requires footWeights/);
  delete rules.soleFit;
  rules.plants.pop();
  assert.throws(run,/two distinct planted feet/);
});

test('stride fitting rejects subframe drift and protects shared soles on both LODs',{
  skip:!godot || !fs.existsSync(blender),
},t=>{
  const base=fs.mkdtempSync(path.resolve(process.env.GA_TEST_DIR||os.tmpdir(),'ga-stride-'));
  if(!process.env.GA_TEST_DIR)t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  const target=path.join(base,'boots.blend');
  run(blender,'-b','--factory-startup','--disable-autoexec','--python-exit-code','5',
    '--python',local('production/basic_human.py'),'--','--boots',target);
  const original=digest(fs.readFileSync(target)),options={trusted:true,source,target,blender};
  const rules=strideRecipe();
  const slow=structuredClone(rules);
  slow.strideFit[0].maxSpeed=1;
  const sparse=structuredClone(rules);
  sparse.fps/=2;
  for(const plant of sparse.plants)for(const key of ['start','end','release'])plant[key]/=2;
  for(const [name,input,error] of [['speed',slow,/exceeds maxSpeed/],['sparse',sparse,/exceeds maxDrift/]]){
    const folder=path.join(base,name);
    assert.throws(()=>retargetAsset(input,folder,options),error);
    assert.ok(!fs.existsSync(path.join(folder,'budget.json')));
  }
  const out=path.join(base,'baked'),game=path.join(base,'game');
  rules.clips.push({source:'Interact',target:'Reach'},{source:'Hit_A',target:'Hurt'});
  const {report}=retargetAsset(rules,out,options);
  assert.equal(digest(fs.readFileSync(target)),original);
  assert.ok(report.triangles.low<report.triangles.model && report.transfer.lockedFootVertices.Rescue>100);
  const fit=report.transfer.clips.Walk.strideFit;
  assert.ok(fit.before>0.75 && fit.residual<0.17 && fit.horizontalSpeed>2.2 && fit.horizontalSpeed<2.3);
  assert.ok(fit.supportSamples===770 && fit.drift<0.0005);
  fs.mkdirSync(game);
  for(const file of ['model.glb','low.glb','model.glb.import','low.glb.import','budget.json','check_motion.gd','pose_surface.gd'])
    fs.copyFileSync(path.join(out,file),path.join(game,file));
  fs.writeFileSync(path.join(game,'project.godot'),'config_version=5\n');
  run(godot,'--headless','--path',game,'--import');
  const log=run(godot,'--headless','--path',game,'--script','check_motion.gd','--','--substeps','1',
    '--marker','foot.L','toe.L','--marker','foot.R','toe.R','--min-span-mm','200','--max-slip-mm','0.5');
  const {checks}=JSON.parse(log.split('GA_MOTION ')[1]);
  for(const clip of ['Walk','Reach','Hurt']){
    assert.deepEqual(checks.filter(c=>c.clip===clip).map(c=>c.lod).sort(),['low','model']);
  }
  for(const c of checks){
    assert.ok(c.max_error_m<0.00001);
    if(c.clip!=='Walk')continue;
    assert.equal(c.support_samples,770);
    assert.equal(c.limit_m,0.0005);
    assert.ok(c.motion_horizontal_m>2.39 && c.motion_horizontal_m<2.42 && c.drift_m<0.0005);
    assert.equal(c.soles.length,2);
    for(const m of c.soles)assert.ok(m.min_span_m>=0.2 && m.slip_m<0.0005 && m.penetration_m<0.0005);
    assert.ok(c.swings.length===2 && c.swings.every(m=>m.samples===640 && m.penetration_m<0.0005));
  }
  // The editable primitive meshes and the imported actor must go through
  // the same surface checks as imported props. Never accept an empty report.
  fs.copyFileSync(local('../lib/project/production/check_prop.gd'),path.join(game,'check_prop.gd'));
  fs.copyFileSync(local('../lib/project/production/examples/short_blade.tscn'),path.join(game,'short_blade.tscn'));
  fs.mkdirSync(path.join(game,'sockets'));
  for(const lod of ['model','low'])fs.writeFileSync(path.join(game,'sockets',lod+'.tscn'),`[gd_scene format=3]
[node name="Socket" type="BoneAttachment3D"]
bone_name = "hand.R"
[node name="Grip" type="Marker3D" parent="."]
`);
  const contacts=path.join(base,'blade');
  const review=run(godot,'--headless','--path',game,'--script','check_prop.gd',
    '--','res://sockets','res://short_blade.tscn',contacts,'--require-contact','Rescue','0.17');
  const inspection=JSON.parse(fs.readFileSync(path.join(contacts,'contacts.json')));
  assert.deepEqual(inspection,JSON.parse(review.match(/^PROP_CONTACT (.+)$/m)[1]));
  assert.equal(inspection.checks.length,6);
  for(const c of inspection.checks){
    assert.equal(c.samples,report.transfer.clips[c.clip].frames);
    assert.equal(c.allowed_samples,c.samples);
    assert.equal(c.failed_samples,0);
  }
  // Reuse the actual bake in a second project with a physical character
  // and five distinct collision scenes that the pager must request.
  const project=path.join(base,'crossing'),actor=path.join(project,'actor');
  fs.mkdirSync(actor,{recursive:true});
  for(const file of ['asset.tscn','asset.gd','pulse.gdshader','budget.json','model.glb','low.glb','model.glb.import','low.glb.import'])
    fs.copyFileSync(path.join(out,file),path.join(actor,file));
  fs.writeFileSync(path.join(project,'project.godot'),'config_version=5\n[application]\nrun/main_scene="res://controls/crossing.tscn"\n');
  const host=projectHost();
  const settings=JSON.parse(fs.readFileSync(local('../lib/project/production/examples/stride-fighter.json')));
  writeBundle(path.join(project,'controls'),host.invoke('gameplay','stride',settings));
  const sectors=Array.from('ABCDE',(id,i)=>({id,scene:id+'.tscn',origin:[0,0,-4*i],radius:2.84}));
  for(const {scene} of sectors)fs.writeFileSync(path.join(project,scene),`[gd_scene format=3]
[sub_resource type="BoxShape3D" id="road"]
size = Vector3(4,0.2,4)
[node name="Road" type="StaticBody3D"]
[node name="Floor" type="CollisionShape3D" parent="."]
position = Vector3(0,-0.1,0)
shape = SubResource("road")
`);
  writeBundle(path.join(project,'regions'),host.invoke('world','stream',{sectors,preloadDistance:0,hysteresis:0.4}));
  run(godot,'--headless','--path',project,'--import');
  const probe=(rate,...args)=>run(godot,'--headless','--fixed-fps',String(rate),'--path',project,
    '--script',local('production/stride_driver.gd'),'--quit-after','1800','--',String(rate),...args);
  const budget=path.join(actor,'budget.json');
  for(const alter of [
    c=>{c.contactTracks.spine.at(-1)[2]+=0.1;},
    c=>{c.contactTracks.spine[28][0]+=0.1;},
    c=>Object.assign(c.supports[0],{start:66,end:114}),
    c=>{c.supports[0].end-=1;},
    c=>{c.contactTracks['foot.L'][16]=null;},
    c=>{for(const point of c.contactTracks['foot.R'])point[0]+=0.05;},
  ]){
    const stale=structuredClone(report);
    alter(stale.transfer.clips.Walk);
    fs.writeFileSync(budget,JSON.stringify(stale));
    assert.match(probe(60,'reject'),/REJECT_OK/);
  }
  fs.copyFileSync(path.join(out,'budget.json'),budget);
  for(const rate of [30,60,120])assert.match(probe(rate),/STRIDE_OK/);
  fs.renameSync(path.join(project,'B.tscn'),path.join(project,'backup.road'));
  assert.match(probe(60,'repair'),/RETRY_B[\s\S]*STRIDE_OK/);
  const combatPose=JSON.parse(fs.readFileSync(local('../lib/project/production/examples/combat-pose.json')));
  const controls=host.invoke('gameplay','stride',{...settings,combatPose});
  const file=path.join(project,'controls/stride.json');
  const recipe=JSON.parse(controls.files.find(f=>f.name==='stride.json').content);
  for(const edit of [
    pose=>pose.bones.push('spine'),
    pose=>pose.bones.push('foot.L'),
    pose=>pose.bones.push('missing'),
    pose=>{pose.hurt.clip='Absent';},
    pose=>{pose.attacks[0].impactFrame=157;},
  ]){
    const invalid=structuredClone(recipe);
    edit(invalid.combatPose);
    fs.writeFileSync(file,JSON.stringify(invalid));
    assert.match(probe(60,'reject'),/REJECT_OK/);
  }
  fs.writeFileSync(file,JSON.stringify(recipe));
  for(const rate of [30,60,120]){
    const log=run(godot,'--headless','--fixed-fps',String(rate),'--path',project,
      '--script',local('production/stride_combat.gd'),'--quit-after','300','--',String(rate));
    assert.match(log,/POSE_OK/);
    console.log(log.trim().split('\n').at(-1));
  }
  assert.match(probe(60),/STRIDE_OK/);
  const weapon=JSON.parse(fs.readFileSync(local('../lib/project/production/examples/weapon.json')));
  for(const edit of [{bone:'foot.L'},{bone:'Absent'},{tip:weapon.base},{mask:0},{maxSubsteps:0}]){
    fs.writeFileSync(file,JSON.stringify({...recipe,weapon:{...weapon,...edit}}));
    assert.match(probe(60,'reject'),/REJECT_OK/);
  }
  const armed=host.invoke('gameplay','stride',{...settings,combatPose,weapon});
  fs.writeFileSync(file,armed.files.find(f=>f.name==='stride.json').content);
  for(const rate of [30,60,120]){
    const weaponLog=run(godot,'--headless','--fixed-fps',String(rate),'--path',project,
      '--script',local('production/stride_weapon.gd'),'--quit-after','200','--',String(rate));
    assert.match(weaponLog,/WEAPON_OK/);
  }
  const blade={...weapon,base:[0,0.2,0],tip:[0,0.75,0],scene:'res://short_blade.tscn'};
  const scene=fs.readFileSync(path.join(game,'short_blade.tscn'),'utf8');
  const prop=path.join(project,'short_blade.tscn');
  const mounted=host.invoke('gameplay','stride',{...settings,combatPose,weapon:blade});
  fs.writeFileSync(file,mounted.files.find(f=>f.name==='stride.json').content);
  assert.match(probe(60,'reject'),/REJECT_OK/);
  for(const invalid of [
    scene.replace('0.55, 0)','0.56, 0)'),
    scene.replace('name="Base"','name="Moved"'),
    scene+'\n[node name="Body" type="StaticBody3D" parent="."]\n',
  ]){
    fs.writeFileSync(prop,invalid);
    assert.match(probe(60,'reject'),/REJECT_OK/);
  }
  fs.writeFileSync(prop,scene);
  for(const rate of [30,60,120]){
    const bladeLog=run(godot,'--headless','--fixed-fps',String(rate),'--path',project,
      '--script',local('production/stride_blade.gd'),'--quit-after','180','--',String(rate));
    assert.match(bladeLog,/BLADE_OK/);
    console.log(bladeLog.trim().split('\n').at(-1));
    const relative=(...args)=>run(godot,'--headless','--fixed-fps',String(rate),'--path',project,
      '--script',local('production/stride_relative.gd'),'--quit-after','600','--',String(rate),...args);
    const motion=relative();
    assert.match(motion,/DUEL 91 .*Rival/);
    assert.match(motion,/RELATIVE_OK/);
    if(rate===60){
      const baseline=relative('baseline');
      assert.match(baseline,/cross 0 0/);
      assert.match(baseline,/parallel 9 0/);
      assert.match(baseline,/DUEL 100 /);
    }
  }
  // Reuse the same level with an articulated sleeve, unequal helper rolls
  // and a distinct attack reached only through an on-hit cancel.
  run(blender,'-b','--factory-startup','--disable-autoexec','--python-exit-code','5',
    '--python',local('production/twist_rig.py'),'--',source,target,base,'24');
  const layered=path.join(base,'layered');
  const chain={...twistChain,helpers:[{bone:'Roll1.R',weight:0.22},{bone:'Roll2.R',weight:0.63}]};
  const sleeveRules={...rules,clips:[...rules.clips,{source:'Turn',target:'Turn'}],
    twistChains:[chain],twistVolume:[{start:'forearm.R',mesh:'Rescue',maxKeys:4,maxErrorMeters:0.00025}],
    morphLod:{ratio:0.5,maxErrorMeters:0.02,lockDeformed:true}};
  const sleeveOptions={trusted:true,source:path.join(base,'motion.blend'),target:path.join(base,'sleeve.blend'),blender};
  const {report:fitReport}=retargetAsset(sleeveRules,layered,sleeveOptions);
  for(const name of ['budget.json','model.glb','low.glb','model.glb.import','low.glb.import','check_motion.gd','check_prop.gd','pose_surface.gd'])
    fs.copyFileSync(path.join(layered,name),path.join(actor,name));
  combatPose.bones.push('Roll1.R','Roll2.R','hand.R');
  Object.assign(combatPose.attacks.find(a=>a.move==='sweep'),{clip:'Turn',impactFrame:184});
  const replayBundle=host.invoke('gameplay','stride',{...settings,combatPose,weapon:blade});
  for(const name of ['stride.json','check_stride.gd','compare_grip.gd','pose_surface.gd'])
    fs.writeFileSync(path.join(project,'controls',name),replayBundle.files.find(f=>f.name===name).content);
  run(godot,'--headless','--path',project,'--import');
  const replay=JSON.parse(fs.readFileSync(local('../lib/project/production/examples/stride-replay.json')));
  const input=path.join(base,'replay.json');
  const replayStride=(edits={},status=0,output=null)=>{
    const config={...replay,...edits};
    fs.writeFileSync(input,JSON.stringify(config));
    const r=spawnSync(godot,[...(output?['--resolution','640x480']:['--headless']),
      '--fixed-fps',String(config.physicsHz),'--path',project,'--script','controls/check_stride.gd',
      '--quit-after','300','--',input,...(output?[output]:[])],{encoding:'utf8',timeout:30000});
    assert.equal(r.status,status,r.stdout+r.stderr);
    assert.doesNotMatch(r.stdout+r.stderr,/ERROR:|leaked/);
    return JSON.parse(r.stdout.match(/^GA_STRIDE (.+)$/m)[1]);
  };
  for(const physicsHz of [30,60,120]){
    const metrics=replayStride({physicsHz,traceWeapon:true});
    assert.equal(metrics.weapon_trace.length,90);
    assert.equal(metrics.weapon_trace[4].sweep.status,'hit');
    assert.equal(metrics.weapon_trace[4].tip_m.length,3);
    assert.equal(metrics.weapon_trace[7].sweep,undefined);
    assert.equal(metrics.ticks,90);
    assert.equal(metrics.damage,9);
    assert.equal(metrics.lods.length,2);
    assert.ok(metrics.weapon_error_m<0.00001);
    for(const row of metrics.lods){
      assert.ok(row.stance_samples>50 && row.drift_m<0.0005);
      const between=physicsHz===120?90:0;
      assert.deepEqual(row.grip,{samples:90+between,between_ticks:between,failed_samples:0,issues:[]});
      const [volume]=row.twist_volume;
      assert.ok(volume.peak_error_m>0.00005 && volume.peak_error_m<0.00025);
    }
  }
  const tight=replayStride({physicsHz:120,gripContacts:[{mesh:'Rescue',radius:0.001}]},5);
  for(const {grip} of tight.lods){
    assert.ok(grip.failed_samples>0 && grip.issues.length<=16);
    assert.ok(grip.issues.some(i=>i.between_ticks && i.elapsed_s>0 && i.hits[0].witness.distance_m>0.001));
  }
  assert.match(replayStride({gripContacts:[{mesh:'gone',radius:0.1}]},5).failures.join(),/missing grip mesh/);
  assert.match(replayStride({gripContacts:replay.gripContacts.concat(replay.gripContacts)},5).failures.join(),/replay JSON/);
  assert.match(replayStride({viewYaw:181},5).failures.join(),/replay JSON/);
  assert.match(replayStride({gripContact:[]},5).failures.join(),/replay JSON/);
  assert.match(replayStride({damage:12},5).failures.join(),/unexpected target damage/);
  assert.match(replayStride({expect:[{tick:8,event:'cancel'}]},5).failures.join(),/missing cancel/);
  assert.match(replayStride({commands:[{tick:0,buton:'light'}]},5).failures.join(),/replay JSON/);
  if(process.env.GA_VIEW_BUDGET==='1'){
    const {views}=replayStride({ticks:14,minDistance:0.25,commands:replay.commands.slice(0,2),
      expect:replay.expect.slice(0,2)},0,path.join(base,'lods'));
    const side=replayStride({ticks:14,minDistance:0.25,commands:replay.commands.slice(0,2),
      expect:replay.expect.slice(0,2),viewYaw:-120,gripContacts:[{mesh:'Rescue',radius:0.001}]},5,path.join(base,'side'));
    assert.equal(side.view_yaw_deg,-120);
    assert.equal(side.views.length,2);
    assert.ok(side.lods.every(l=>l.grip.failed_samples>0));
    assert.deepEqual(views.map(v=>v.removed),[{Near:fitReport.triangles.model,Far:0},{Near:0,Far:fitReport.triangles.low}]);
  }
  fitReport.transfer.twistVolume[0].maxErrorMeters=0.00005;
  fs.writeFileSync(budget,JSON.stringify(fitReport));
  assert.equal(replayStride({},5).failures.filter(f=>f.includes('radius exceeds')).length,2);
  fs.writeFileSync(budget,fs.readFileSync(path.join(layered,'budget.json')));
  // A late hit lets the 210-degree turn blend all the way back to Walk.
  const late={traceWeapon:true,commands:[...replay.commands.slice(0,2),{tick:35,hurt:12}],
    expect:[...replay.expect.slice(0,2),{tick:35,event:'hurt'}]};
  const reference=replayStride(late);
  const branch=path.join(base,'parallel.blend');
  run(blender,'-b','--factory-startup','--disable-autoexec','--python-exit-code','5',
    '--python',local('production/parallel_rig.py'),'--',sleeveOptions.target,branch);
  const branchOptions={...sleeveOptions,target:branch};
  const parallel={...sleeveRules,twistChains:[{...chain,layout:'parallel'}]};
  const rejected=path.join(base,'wrong-layout');
  assert.throws(()=>retargetAsset(sleeveRules,rejected,branchOptions),/Expected serial twist helper/);
  assert.throws(()=>retargetAsset(parallel,path.join(base,'wrong-serial'),sleeveOptions),/Expected parallel twist helper/);
  assert.ok(!fs.existsSync(path.join(rejected,'budget.json')));
  const sibling=path.join(base,'sibling');
  const before=digest(fs.readFileSync(branch));
  const baked=retargetAsset(parallel,sibling,branchOptions);
  assert.equal(before,digest(fs.readFileSync(branch)));
  assert.equal(baked.report.transfer.clips.Turn.twists[0].layout,'parallel');
  for(const name of ['budget.json','model.glb','low.glb','model.glb.import','low.glb.import'])
    fs.copyFileSync(path.join(sibling,name),path.join(actor,name));
  run(godot,'--headless','--path',project,'--import');
  const verifyBranch=()=>spawnSync(godot,['--headless','--path',project,'--script','actor/check_motion.gd',
    '--quit-after','600','--','--substeps','4'],{encoding:'utf8',timeout:60000});
  const good=verifyBranch();
  assert.equal(good.status,0,good.stdout+good.stderr);
  const motion=JSON.parse(good.stdout.match(/^GA_MOTION (.+)$/m)[1]);
  assert.equal(motion.checks.length,8);
  assert.ok(motion.checks.every(c=>c.twist_error_deg<0.001));
  const replayed=replayStride(late);
  assert.deepEqual(replayed.events,reference.events);
  for(const row of replayed.lods)assert.ok(row.twist_volume[0].peak_error_m<0.00025);
  for(const [i,row] of replayed.weapon_trace.entries()){
    const expected=reference.weapon_trace[i].tip_m;
    assert.ok(Math.hypot(...row.tip_m.map((v,k)=>v-expected[k]))<0.00005,'Blade mismatch at '+i);
  }
  const trace=path.join(base,'reference.log'),candidate=path.join(base,'candidate.log');
  const record=row=>'GA_STRIDE '+JSON.stringify(row)+'\n';
  fs.writeFileSync(trace,record(reference));
  const compare=(row,code,limit='0.05')=>{
    fs.writeFileSync(candidate,typeof row==='string'?row:record(row));
    const r=spawnSync(godot,['--headless','--path',project,'--script','controls/compare_grip.gd',
      '--quit-after','20','--',trace,candidate,limit],{encoding:'utf8',timeout:10000});
    assert.equal(r.status,code,r.stdout+r.stderr);
    assert.doesNotMatch(r.stdout+r.stderr,/ERROR:|leaked/);
    return JSON.parse(r.stdout.match(/^GA_GRIP (.+)$/m)[1]);
  };
  const measured=compare(replayed,0);
  assert.equal(measured.samples,90);
  assert.ok(measured.tip_mm<0.05);
  const drift=structuredClone(replayed);
  drift.weapon_trace[29].tip_m[0]+=0.002;
  assert.equal(compare(drift,5).worst.tick,29);
  const missed=structuredClone(replayed);
  missed.weapon_trace[4].sweep.status='miss';
  assert.equal(compare(missed,5).first_sweep_change.tick,4);
  assert.match(compare({...replayed,damage:99},5).failures.join(),/damage/);
  assert.match(compare({...replayed,replay_digest:'0'.repeat(64)},4).failures.join(),/Incompatible/);
  assert.match(compare(record(replayed).repeat(2),4).failures.join(),/one passing/);
  assert.match(compare({...replayed,weapon_trace:replayed.weapon_trace.slice(1)},4).failures.join(),/complete/);
  assert.match(compare({...replayed,failures:['missing grip']},4).failures.join(),/passing/);
  fs.copyFileSync(path.join(layered,'low.glb'),path.join(actor,'low.glb'));
  run(godot,'--headless','--path',project,'--import');
  const stale=verifyBranch();
  assert.equal(stale.status,5,stale.stdout+stale.stderr);
  assert.match(stale.stdout,/low: missing or invalid twist chain/);
});

test('stride fighter validates resource locations and combat inputs before generation',()=>{
  const host=projectHost();
  const input=JSON.parse(fs.readFileSync(local('../lib/project/production/examples/stride-fighter.json')));
  const build=changes=>host.invoke('gameplay','stride',{...input,...changes});
  assert.equal(build({}).buildDigest,build({}).buildDigest);
  assert.throws(()=>build({world:'res://../world.tscn'}),/world/);
  assert.throws(()=>build({asset:'user://untrusted'}),/asset/);
  assert.throws(()=>build({groundMask:0}),/groundMask/);
  const pose=JSON.parse(fs.readFileSync(local('../lib/project/production/examples/combat-pose.json')));
  const weapon=JSON.parse(fs.readFileSync(local('../lib/project/production/examples/weapon.json')));
  assert.throws(()=>build({weapon:{...weapon,scene:'res://../blade.tscn'},combatPose:pose}),/scene/);
  assert.throws(()=>build({weapon}),/requires combatPose/);
  for(const edit of [{base:weapon.tip},{tip:[]},{radius:0},{mask:0},{maxSubsteps:129}]){
    assert.throws(()=>build({combatPose:pose,weapon:{...weapon,...edit}}),/endpoints|tip|radius|mask|maxSubsteps/);
  }
  const bind=rules=>build({combatPose:{...pose,...rules}});
  assert.throws(()=>bind({attacks:pose.attacks.slice(1)}),/Missing pose moves/);
  assert.throws(()=>bind({bones:['arm','arm']}),/Duplicate pose bone/);
  assert.throws(()=>bind({hurt:{clip:input.clip,impactFrame:2}}),/Separate combat/);
  assert.throws(()=>bind({blendTicks:0}),/blendTicks/);
  const moveset=structuredClone(input.moveset);
  moveset.links.push(moveset.links[0]);
  assert.throws(()=>build({moveset}),/Duplicate transition/);
});

test('packed Blender material survives relocation, editing and dual-LOD overrides without external files',{
  skip:!godot || !fs.existsSync(blender),
},t=>{
  const base=fs.mkdtempSync(path.join(process.env.GA_TEST_DIR||os.tmpdir(),'ga-textures-'));
  if(!process.env.GA_TEST_DIR)t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  const props=local('../../../games/traffic/game/assets/style-low-poly-diorama/');
  const root=path.join(base,'author'),game=path.join(base,'game');
  const source=path.join(root,'original.blend'),cart=path.join(root,'cart.glb');
  fs.mkdirSync(root);
  fs.cpSync(path.join(props,'Textures'),path.join(root,'Textures'),{recursive:true});
  fs.copyFileSync(path.join(props,'cart.glb'),cart);
  const edit=(from,to)=>run(blender,'-b','--factory-startup','--disable-autoexec','--python-exit-code','5',
    '--python',local('production/texture_handoff.py'),'--',from,to);
  edit(cart,source);
  const rules={...JSON.parse(fs.readFileSync(local('../lib/project/production/examples/art.json'))),
    bones:[],contact:'none',packTextures:true};
  const options={source,blender,trusted:true};
  const hash=file=>digest(fs.readFileSync(file));
  const png=path.join(root,'Textures','colormap.png');
  const before=[hash(source),hash(png)];
  const shot=path.join(base,'cart-shot.blend');
  run(blender,'-b','--factory-startup','--disable-autoexec','--python-exit-code','5',
    '--python',local('production/linked_library.py'),'--',source,shot);
  const linkedOptions={...options,source:shot};
  assert.throws(()=>deriveAsset(rules,path.join(base,'unapproved'),linkedOptions),/Make linked libraries local/);
  const linked=deriveAsset({...rules,localizeLibraries:true},path.join(base,'localized'),linkedOptions);
  assert.equal(linked.report.localizedLibraries.length,2);
  assert.equal(linked.report.textures[0].digest,before[1]);
  assert.equal(linked.report.textures[0].editablePacked,true);
  const first=path.join(base,'first');
  const {report,hashes}=deriveAsset(rules,first,options);
  assert.deepEqual([hash(source),hash(png)],before);
  const texture=report.textures[0];
  assert.equal(texture.packed,false);
  assert.equal(texture.editablePacked,true);
  assert.equal(texture.digest,before[1]);
  fs.renameSync(path.join(root,'Textures'),path.join(base,'offline'));
  const failed=path.join(base,'missing');
  assert.throws(()=>deriveAsset(rules,failed,options),/Missing texture/);
  for(const file of ['editable.blend','budget.json','model.glb'])assert.ok(!fs.existsSync(path.join(failed,file)));
  const master=path.join(base,'moved.blend'),edited=path.join(base,'edited.blend');
  fs.copyFileSync(path.join(first,'editable.blend'),master);
  assert.equal(hash(master),hashes['editable.blend']);
  edit(master,edited);
  const next=deriveAsset(rules,game,{...options,source:edited}).report;
  assert.equal(next.textures[0].packed,true);
  assert.equal(next.textures[0].digest,texture.digest);
  assert.deepEqual(next.materials,['Revised']);
  for(const lod of ['model','low']){
    const images=next.exports[lod].embeddedTextures;
    assert.equal(images.length,1);
    assert.equal(images[0].digest,texture.digest);
    assert.equal(images[0].mime,'image/png');
  }
  fs.writeFileSync(path.join(game,'project.godot'),'config_version=5\n');
  run(godot,'--headless','--path',game,'--import');
  assert.match(run(godot,'--headless','--path',game,'--script',local('production/texture_handoff.gd'),
    '--quit-after','40'),/HANDOFF_OK/);
});

test('only the editable master gets a Blender import sidecar',()=>{
  for(const name of ['../editable.blend.import','scene.blend.import','editable.blend.import/extra']){
    assert.throws(()=>writeBundle(undefined,{files:[{name,content:''}]}),/Unsafe asset path/);
  }
});

test('nested Blender assemblies retain rig controls offline and reject missing or ambiguous libraries',{
  skip:!godot || !fs.existsSync(blender),
},t=>{
  const base=fs.mkdtempSync(path.join(process.env.GA_TEST_DIR||os.tmpdir(),'ga-linked-'));
  if(!process.env.GA_TEST_DIR)t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  const vendor=path.join(base,'vendor'),target=path.join(base,'shot.blend');
  const model=path.join(vendor,'rig.blend'),assembly=path.join(vendor,'assembly.blend');
  fs.mkdirSync(vendor);
  const args=['-b','--factory-startup','--disable-autoexec','--python-exit-code','5'];
  run(blender,...args,'--python',local('production/alternate_rig.py'),'--',traveler,model);
  run(blender,...args,'--python',local('production/linked_library.py'),'--',model,target);
  const input=JSON.parse(fs.readFileSync(local('../lib/project/production/examples/retarget.json')));
  for(const joint of input.joints)joint.target=joint.source.replace('hips','Pelvis').replace('upperarm','Bicep');
  input.translationScale=1.2;
  input.plants=[{clip:'Walk',bone:'foot.l',start:1,end:6,release:6,maxShift:0.35}];
  input.localizeLibraries=true;
  const opts={trusted:true,source,target,blender};
  const output=path.join(base,'game');
  assert.throws(()=>retargetAsset(input,output,opts),/requires packTextures/);
  assert.ok(!fs.existsSync(output));
  input.packTextures=true;
  const hash=file=>digest(fs.readFileSync(file));
  const originals=[model,assembly,target,source].map(hash);
  const ambiguous=path.join(base,'duplicate.blend');
  run(blender,...args,target,'--python-expr',
    'import bpy,sys; m=bpy.data.materials.new("HeadPaint"); m.use_fake_user=True; bpy.ops.wm.save_as_mainfile(filepath=sys.argv[-1])','--',ambiguous);
  assert.throws(()=>retargetAsset(input,path.join(base,'bad'),{...opts,target:ambiguous}),/ambiguous linked data/);
  const {report}=retargetAsset(input,output,opts);
  assert.deepEqual([model,assembly,target,source].map(hash),originals);
  assert.deepEqual(report.localizedLibraries.map(l=>l.digest).sort(),originals.slice(0,2).sort());
  assert.ok(report.localizedLibraries.every(l=>l.role==='target'));
  assert.deepEqual(report.boneWidgets,['Icosphere']);
  assert.equal(report.bones,43);
  for(const lod of Object.values(report.exports))assert.equal(lod.meshes.length,8);
  fs.renameSync(vendor,path.join(base,'offline'));
  const missing=path.join(base,'missing');
  assert.throws(()=>retargetAsset(input,missing,opts),/Missing library data|Expected external Blender library/);
  for(const file of ['editable.blend','model.glb','budget.json'])assert.ok(!fs.existsSync(path.join(missing,file)));
  const master=path.join(output,'editable.blend');
  const check=run(blender,...args,master,'--python-expr',[
    'import bpy','assert not bpy.data.libraries','rig=next(o for o in bpy.context.scene.objects if o.type=="ARMATURE")',
    'assert any(b.custom_shape and b.custom_shape.name=="Icosphere" for b in rig.pose.bones)',
    'assert {"Walk","Celebrate"} <= set(bpy.data.actions.keys())',
    'assert all(i.packed_file for i in bpy.data.images if i.users and i.source=="FILE")',
    'print("LOCAL_OK")'
  ].join(';'));
  assert.match(check,/LOCAL_OK/);
  fs.copyFileSync(source,path.join(output,'source.glb'));
  fs.writeFileSync(path.join(output,'project.godot'),'config_version=5\n');
  run(godot,'--headless','--path',output,'--import');
  const probe=file=>run(godot,'--headless','--path',output,'--script',file,'--quit-after','100');
  assert.match(probe(local('production/retarget.gd')),/RETARGET_OK/);
  assert.match(probe('check_motion.gd'),/"failures":\[\]/);
});

test('rotation variants require mapped joints, explicit clips and resolvable key spacing',()=>{
  const host=projectHost();
  const rules=JSON.parse(fs.readFileSync(local('../lib/project/production/examples/warrior-stride.json')));
  const [track]=rules.rotationTracks;
  const build=edits=>host.invoke('art','retarget',{...rules,rotationTracks:[{...track,...edits}]});
  assert.ok(build({}).buildDigest);
  assert.throws(()=>build({clip:'Missing'}),/Unknown rotation clip/);
  assert.throws(()=>build({bone:'Missing'}),/Unmapped rotation bone/);
  assert.throws(()=>build({axis:[0,0,0]}),/Zero rotation axis/);
  assert.throws(()=>build({keys:track.keys.slice(1)}),/frame zero/);
  assert.throws(()=>build({keys:[track.keys[0],track.keys[0]]}),/increasing frame/);
  assert.throws(()=>build({keys:[track.keys[0],{frame:1,degrees:180}]}),/sampling rate/);
  assert.throws(()=>host.invoke('art','retarget',{...rules,rotationTracks:[track,track]}),/Duplicate rotation/);
  const {rotationTracks,...unedited}=rules;
  assert.throws(()=>host.invoke('art','retarget',unedited),/Duplicate clips source/);
});

test('warrior keeps UV-free emission and checks the rendered surface after decimation',{
  skip:!godot || !fs.existsSync(blender),
},t=>{
  const base=fs.mkdtempSync(path.resolve(process.env.GA_TEST_DIR||os.tmpdir(),'ga-warrior-'));
  if(!process.env.GA_TEST_DIR)t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  const target=path.join(path.dirname(source),'Skeleton_Warrior.glb');
  const original=fs.readFileSync(target);
  const rules=JSON.parse(fs.readFileSync(local('../lib/project/production/examples/warrior-stride.json')));
  const eyes='Skeleton_Warrior_Eyes';
  const art=JSON.parse(fs.readFileSync(local('../lib/project/production/examples/art.json')));
  const prepare=(name,model,constantSurfaces)=>deriveAsset({...art,bones:['hips'],contact:'none',triangles:30000,
    ...(constantSurfaces?{constantSurfaces}:{})},path.join(base,name),{source:model,blender,trusted:true});
  assert.throws(()=>prepare('strict',target),/Missing UV or material/);
  const edit=(data,fn)=>{
    const end=20+data.readUInt32LE(12);
    const doc=JSON.parse(data.subarray(20,end));
    fn(doc);
    const text=Buffer.from(JSON.stringify(doc));
    const chunk=Buffer.concat([text,Buffer.alloc((4-text.length%4)%4,32)]);
    const out=Buffer.concat([data.subarray(0,20),chunk,data.subarray(end)]);
    out.writeUInt32LE(out.length,8);
    out.writeUInt32LE(chunk.length,12);
    return out;
  };
  const broken=path.join(base,'missing-uv.glb');
  fs.writeFileSync(broken,edit(original,d=>{
    const mesh=d.meshes.find(m=>m.name==='Skeleton_Warrior_Body');
    delete mesh.primitives[0].attributes.TEXCOORD_0;
  }));
  assert.throws(()=>prepare('textured',broken,[eyes,'Skeleton_Warrior_Body']),/Principled/);
  for(const name of ['strict','textured'])assert.ok(!fs.existsSync(path.join(base,name,'budget.json')));
  const project=path.join(base,'actor');
  const overflow=path.join(base,'outside');
  const invalid=structuredClone(rules);
  invalid.rotationTracks[0].keys.at(-1).frame=157;
  assert.throws(()=>retargetAsset(invalid,overflow,{source,target,blender,trusted:true}),/Rotation track outside Cut/);
  assert.ok(!fs.existsSync(path.join(overflow,'budget.json')));
  // Exercise loose vertices on the reduced jaw instead of protecting it.
  const {report}=retargetAsset({...rules,preserveMeshes:[]},project,{source,target,blender,trusted:true});
  assert.equal(report.constantSurfaces[eyes].metallic,1);
  assert.ok(report.constantSurfaces[eyes].emission[2]>0.18);
  assert.ok(report.triangles.low<report.triangles.model*0.6);
  assert.deepEqual(fs.readFileSync(target),original);
  fs.writeFileSync(path.join(project,'project.godot'),'config_version=5\n');
  const verify=status=>{
    run(godot,'--headless','--path',project,'--import');
    const r=spawnSync(godot,['--headless','--path',project,'--script','check_motion.gd','--quit-after','600',
      '--','--max-slip-mm','0.5'],{encoding:'utf8',timeout:60000});
    assert.equal(r.status,status,r.stdout+r.stderr);
    assert.doesNotMatch(r.stdout+r.stderr,/ERROR:|leaked/);
    return JSON.parse(r.stdout.match(/^GA_MOTION (.+)$/m)[1]);
  };
  const {checks}=verify(0);
  assert.equal(checks.length,8);
  assert.deepEqual(report.transfer.rotationTracks,rules.rotationTracks);
  const {Cut,Reach}=report.transfer.clips;
  const delta=(bone,i)=>Math.hypot(...Cut.contactTracks[bone][i].map((v,j)=>v-Reach.contactTracks[bone][i][j]));
  assert.ok(delta('handslot.r',0)<1e-5 && delta('handslot.r',126)<1e-5);
  assert.ok(delta('handslot.r',28)>0.4 && delta('handslot.r',64)>0.2);
  assert.ok(delta('foot.r',28)<1e-5 && delta('hips',64)<1e-5);
  for(const c of checks)assert.ok(c.skin_bounds_delta_m<0.00001);
  const low=path.join(project,'low.glb');
  fs.writeFileSync(low,edit(fs.readFileSync(low),d=>{
    const mat=d.materials.find(m=>m.name==='Glow');
    assert.equal(mat.pbrMetallicRoughness.metallicFactor,1);
    mat.pbrMetallicRoughness.metallicFactor=0;
  }));
  const budget=path.join(project,'budget.json');
  report.transfer.clips.Walk.lowSkinBounds[0].Skeleton_Warrior_Jaw[3]+=0.01;
  fs.writeFileSync(budget,JSON.stringify(report));
  const {failures}=verify(5);
  assert.ok(failures.includes('low: constant material differs on '+eyes));
  assert.ok(failures.includes('low: skin bounds differ from Blender for Walk'));
});

test('warrior adds editable rollers without disturbing mixed hand weights or the source',{
  skip:!godot || !fs.existsSync(blender),
},t=>{
  const base=fs.mkdtempSync(path.resolve(process.env.GA_TEST_DIR||os.tmpdir(),'ga-bind-'));
  if(!process.env.GA_TEST_DIR)t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  const target=path.join(path.dirname(source),'Skeleton_Warrior.glb');
  const original=fs.readFileSync(target);
  const rules=JSON.parse(fs.readFileSync(local('../lib/project/production/examples/warrior-stride.json')));
  const mesh='Skeleton_Warrior_ArmRight',start='lowerarm.r';
  const chain={start,end:'wrist.r',layout:'parallel',createOnMeshes:[mesh],
    helpers:[{bone:'RollA.r',weight:0.22},{bone:'RollB.r',weight:0.63}]};
  rules.rotationTracks.push({clip:'Cut',bone:chain.end,axis:[0,1,0],
    keys:[0,28,48,64,126].map((frame,i)=>({frame,degrees:[0,60,50,0,0][i]}))});
  const build=(name,patch,extra={})=>retargetAsset({...rules,twistChains:[{...chain,...patch}],...extra},
    path.join(base,name),{source,target,blender,trusted:true});
  assert.throws(()=>build('missing',{createOnMeshes:['Unknown']}),/single-user vertex-skinned/);
  assert.throws(()=>build('wrong',{end:'hand.r'}),/direct parallel endpoint/);
  const locked=path.join(base,'locked.blend'),collision=path.join(base,'collision.blend');
  run(blender,'-b','--factory-startup','--disable-autoexec','--python-exit-code','5','--python-expr',[
    'import bpy,sys','source,locked,collision=sys.argv[-3:]',
    'bpy.ops.wm.read_factory_settings(use_empty=True)','bpy.ops.import_scene.gltf(filepath=source)',
    'groups=bpy.data.objects["Skeleton_Warrior_ArmRight"].vertex_groups',
    'groups["lowerarm.r"].lock_weight=True','bpy.ops.wm.save_as_mainfile(filepath=locked)',
    'groups["lowerarm.r"].lock_weight=False','groups.new(name="RollA.r")',
    'bpy.ops.wm.save_as_mainfile(filepath=collision)',
  ].join('\n'),'--',target,locked,collision);
  for(const [file,name,error] of [[locked,'locked',/locked twist donor/],[collision,'collision',/group already exists/]]){
    assert.throws(()=>retargetAsset({...rules,twistChains:[chain]},path.join(base,name),
      {source,target:file,blender,trusted:true}),error);
  }
  for(const name of ['missing','wrong','locked','collision'])assert.ok(!fs.existsSync(path.join(base,name,'budget.json')));
  const project=path.join(base,'actor');
  const {report}=build('actor',{},{
    twistVolume:[{mesh,start,maxKeys:4,maxErrorMeters:0.00025}],
    morphLod:{ratio:0.8,maxErrorMeters:0.02,lockDeformed:true},
  });
  const [row]=report.transfer.createdTwists;
  assert.ok(row.blendedVertices>0 && row.maxWeightError<1e-6);
  assert.ok(report.transfer.twistVolume[0].excludedMixed>0);
  const log=run(blender,'-b','--factory-startup','--disable-autoexec','--python-exit-code','5',
    '--python',local('production/check_bind.py'),'--',target,path.join(project,'editable.blend'));
  assert.equal(Number(log.match(/GA_BIND \d+ (\d+)/)[1]),row.changedVertices);
  assert.deepEqual(fs.readFileSync(target),original);
  fs.writeFileSync(path.join(project,'project.godot'),'config_version=5\n');
  run(godot,'--headless','--path',project,'--import');
  const check=run(godot,'--headless','--path',project,'--script','check_motion.gd','--quit-after','600','--','--substeps','4');
  const result=JSON.parse(check.match(/^GA_MOTION (.+)$/m)[1]);
  assert.equal(result.checks.length,8);
  assert.ok(result.checks.every(c=>c.twist_error_deg<0.001 && c.twist_volume[0].peak_error_m<=0.00025));
});

test('moving axes, island selection and exported skin audits validate batch recipes',()=>{
  const rules=JSON.parse(fs.readFileSync(local('../lib/project/production/examples/warrior-stride.json')));
  const host=projectHost();
  const build=patch=>host.invoke('art','batch',{assets:[],transfers:[{
    id:'Bracer',source:'knight.glb',target:'warrior.glb',rules:{...rules,...patch},
  }]});
  const mesh='Skeleton_Warrior_ArmRight';
  const spec={mesh,clip:'Cut',substeps:2};
  const part={mesh,seedGroup:'hand.r',expectedVertices:240,weights:[{bone:'wrist.r',weight:1}]};
  const track={clip:'Cut',bone:'wrist.r',axisFrom:'lowerarm.r',keys:[{frame:0,degrees:0},{frame:20,degrees:30}]};
  const bindOffset={start:'lowerarm.r',end:'wrist.r',meters:[0,0.018,0],fullUntil:0.1,zeroAt:0.8};
  assert.ok(build({rotationTracks:[track],skinAudit:[{...spec,maxTotalPairs:132}],islandWeights:[{...part,seedVertex:334,bindOffset}]}).buildDigest);
  for(const invalid of [{start:bindOffset.end},{zeroAt:0.1},{meters:[0,0,0]}])
    assert.throws(()=>build({islandWeights:[{...part,bindOffset:{...bindOffset,...invalid}}]}),/bind offset/);
  assert.throws(()=>build({skinAudit:[{...spec,maxTotalPairs:-1}]}),/maxTotalPairs/);
  assert.throws(()=>build({rotationTracks:[{...track,axis:[0,0,1]}]}),/either axis/);
  assert.throws(()=>build({rotationTracks:[{...track,axisFrom:'wrist.r'}]}),/mapped rotation parent/);
  const swivel={clip:'Cut',upper:'upperarm.r',mid:'lowerarm.r',tip:'wrist.r',keys:track.keys};
  const pair={...spec,againstMesh:'Skeleton_Warrior_Body'};
  assert.ok(build({skinAudit:[spec,pair],swivelTracks:[swivel]}).buildDigest);
  assert.throws(()=>build({skinAudit:[{...spec,againstMesh:mesh}]}),/self-crossings/);
  assert.throws(()=>build({skinAudit:[pair,pair]}),/Duplicate skin audit/);
  assert.throws(()=>build({swivelTracks:[swivel,swivel]}),/Duplicate swivel joint/);
  assert.throws(()=>build({swivelTracks:[{...swivel,mid:'missing'}]}),/Unmapped swivel/);
  assert.throws(()=>build({skinAudit:[spec,spec]}),/Duplicate skin audit/);
  assert.throws(()=>build({skinAudit:[{...spec,clip:'Unknown'}]}),/Unknown skin audit/);
  assert.throws(()=>build({islandWeights:[{...part,weights:[{bone:'wrist.r',weight:0.8}]}]}),/Normalize island/);
});

test('warrior limits hand strain and self-crossings after reimporting both GLBs',{
  skip:!fs.existsSync(blender),
},t=>{
  const base=fs.mkdtempSync(path.resolve(process.env.GA_TEST_DIR||os.tmpdir(),'ga-strain-'));
  if(!process.env.GA_TEST_DIR)t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  const target=path.join(path.dirname(source),'Skeleton_Warrior.glb');
  const original=fs.readFileSync(target);
  const rules=JSON.parse(fs.readFileSync(local('../lib/project/production/examples/warrior-stride.json')));
  const mesh='Skeleton_Warrior_ArmRight',start='lowerarm.r';
  const wrist={clip:'Cut',bone:'wrist.r',axisFrom:start,
    keys:[0,28,48,64,126].map((frame,i)=>({frame,degrees:[0,-60,-50,0,0][i]}))};
  rules.rotationTracks.push(wrist);
  rules.twistChains=[{start,end:wrist.bone,layout:'parallel',createOnMeshes:[mesh],
    helpers:[{bone:'RollA.r',weight:0.22},{bone:'RollB.r',weight:0.63}]}];
  rules.twistVolume=[{mesh,start,maxKeys:4,maxErrorMeters:0.00025}];
  rules.morphLod={ratio:0.8,maxErrorMeters:0.02,lockDeformed:true};
  const limit={mesh,clip:'Cut',substeps:2,maxNewPairs:75,maxEdgeDeltaMeters:0.015};
  rules.skinAudit=[limit];
  const island={mesh,seedGroup:'hand.r',expectedVertices:240,
    weights:[{bone:wrist.bone,weight:0.15},{bone:start,weight:0.85}]};
  const build=(name,patch)=>retargetAsset({...rules,...patch},path.join(base,name),{source,target,blender,trusted:true});
  assert.throws(()=>build('parent',{rotationTracks:[{...wrist,axisFrom:'upperarm.r'}]}),/direct rotation parent/);
  assert.throws(()=>build('count',{islandWeights:[{...island,expectedVertices:239}]}),/Expected one island/);
  assert.throws(()=>build('ambiguous',{islandWeights:[{...island,seedGroup:start}]}),/Expected one island/);
  assert.throws(()=>build('strain',{}),/Skin audit failed/);
  for(const name of ['parent','count','ambiguous','strain'])assert.ok(!fs.existsSync(path.join(base,name,'budget.json')));
  const failed=JSON.parse(fs.readFileSync(path.join(base,'strain/skin-audit.json')));
  assert.ok(failed.failures.some(f=>f.includes('maxNewPairs')));
  assert.ok(failed.failures.some(f=>f.includes('low/') && f.includes('maxEdgeDeltaMeters')));
  const result=build('fixed',{islandWeights:[island],skinAudit:[limit,{mesh,clip:'Walk',substeps:1}]});
  assert.ok(result.changed.includes('skin-audit.json'));
  const {skinAudit,clips,islandWeights}=result.report.transfer;
  assert.equal(islandWeights[0].selectedVertices,240);
  assert.ok(Math.abs(clips.Cut.twists[0].degrees[28]+60)<0.01);
  assert.equal(skinAudit.length,4);
  assert.deepEqual(skinAudit,JSON.parse(fs.readFileSync(path.join(base,'fixed/skin-audit.json'))).checks);
  for(const row of skinAudit){
    assert.equal(row.sha256,result.hashes[row.lod+".glb"]);
    assert.equal(row.samples,(clips[row.clip].frames-1)*row.substeps+1);
    if(row.clip==='Walk')continue;
    const old=failed.checks.find(c=>c.lod===row.lod);
    assert.ok(row.peak.pairs<old.peak.pairs && row.pairSamples<old.pairSamples);
    assert.ok(row.peak.examples.length && row.restPairs>0);
    assert.ok(Math.abs(row.edge.deltaMeters)<0.015 && Math.abs(old.edge.deltaMeters)>0.05);
  }
  const bindOffset={start,end:wrist.bone,meters:[0,0.018,0],fullUntil:0.1,zeroAt:0.8};
  const sleeve={mesh,seedGroup:start,seedVertex:173,expectedVertices:110,weights:[{bone:start,weight:1}],bindOffset};
  for(const [name,patch,reason] of [
    ['badSeed',{seedVertex:0},/seed vertex/],
    ['badSpan',{bindOffset:{...bindOffset,zeroAt:0.11}},/falloff span/],
    ['badJoint',{bindOffset:{...bindOffset,end:'hand.r'}},/direct bind offset/],
  ]){
    assert.throws(()=>build(name,{islandWeights:[island,{...sleeve,...patch}]}),reason);
    assert.ok(!fs.existsSync(path.join(base,name,'budget.json')));
  }
  const fitted={islandWeights:[island,sleeve]};
  assert.throws(()=>build('total',{...fitted,skinAudit:[{...limit,maxTotalPairs:0}]}),/maxTotalPairs/);
  assert.ok(!fs.existsSync(path.join(base,'total/budget.json')));
  const improved=build('sleeve',{...fitted,skinAudit:[{...limit,maxNewPairs:56,maxTotalPairs:132,maxEdgeDeltaMeters:0.01}]});
  const adjusted=improved.report.transfer.islandWeights[1];
  assert.ok(adjusted.offsetVertices>0 && adjusted.offsetVertices<adjusted.selectedVertices);
  for(const row of improved.report.transfer.skinAudit){
    const before=skinAudit.find(c=>c.lod===row.lod && c.clip==='Cut');
    assert.ok(row.totalPeak.pairs<before.totalPeak.pairs && row.totalPairSamples<before.totalPairSamples);
    assert.ok(row.peak.pairs<before.peak.pairs && row.pairSamples<before.pairSamples);
    assert.ok(Math.abs(row.edge.deltaMeters)<Math.abs(before.edge.deltaMeters));
    assert.equal(row.peak.groups.reduce((n,g)=>n+g.pairs,0),row.peak.pairs);
    assert.ok(row.peak.groups.some(g=>g.islands[0]!==g.islands[1]));
  }
  // Failed budgets still supply a reproducible Blender inspection pose.
  const folder=path.join(base,'total'), review=path.join(base,'review');
  const args=['-b','--factory-startup','--disable-autoexec','--python-exit-code','5'];
  const snapshot=[...args,'--python',path.join(folder,'skin_audit.py'),'--','low','Cut',mesh,'totalPeak'];
  assert.match(run(blender,...snapshot,review),/SKIN_REVIEW low Cut/);
  const file=path.join(review,'intersections.blend');
  const first=fs.readFileSync(file);
  const record=JSON.parse(fs.readFileSync(path.join(folder,'skin-audit.json'))).checks.find(c=>c.lod==='low');
  assert.match(record.totalPeak.pairsSha256,/^[a-f0-9]{64}$/);
  run(blender,...args,file,'--python-expr',[
    'import bpy','obj=bpy.context.active_object',
    'assert len(bpy.context.scene.objects)==1',
    'assert obj["pair_count"]=='+record.totalPeak.pairs,
    'assert obj["sample_frame"]=='+record.totalPeak.frame,
    'assert obj["source_sha256"]=="'+record.sha256+'"',
    'assert len(obj.data.polygons)=='+record.triangles,
    'assert any(p.select for p in obj.data.polygons)',
    'assert all(p.select==bool(p.material_index) for p in obj.data.polygons)',
  ].join('\n'));
  assert.equal(spawnSync(blender,[...snapshot,review]).status,5);
  assert.deepEqual(fs.readFileSync(file),first);
  fs.appendFileSync(path.join(folder,'low.glb'),'changed');
  const stale=path.join(base,'stale');
  const rejected=spawnSync(blender,[...snapshot,stale],{encoding:'utf8'});
  assert.equal(rejected.status,5);
  assert.match(rejected.stdout+rejected.stderr,/GLB differs/);
  assert.ok(!fs.existsSync(stale));
  const body='Skeleton_Warrior_Body';
  const swivel={clip:'Cut',upper:'upperarm.r',mid:start,tip:wrist.bone,keys:[{frame:0,degrees:0},{frame:28,degrees:-4},{frame:62,degrees:0}]};
  assert.throws(()=>build('wrongChain',{swivelTracks:[{...swivel,tip:'hand.r'}]}),/direct swivel chain/);
  const layers=build('layers',{...fitted,swivelTracks:[swivel],skinAudit:[
    {mesh,clip:'Cut',againstMesh:body,substeps:1},
    {mesh:body,clip:'Cut',againstMesh:mesh,substeps:1},
    {mesh:'Skeleton_Warrior_Head',clip:'Cut',againstMesh:'Skeleton_Warrior_Helmet',substeps:1,maxNewPairs:0},
  ]}).report.transfer;
  assert.deepEqual(layers.swivelTracks,[swivel]);
  for(const lod of ['model','low']){
    const [arm,torso,helmet]=layers.skinAudit.filter(c=>c.lod===lod);
    assert.ok(arm.peak.pairs>0 && helmet.restPairs>0 && helmet.peak.pairs===0);
    assert.equal(arm.againstTriangles,torso.triangles);
    assert.equal(arm.pairSamples,torso.pairSamples);
    assert.equal(arm.totalPairSamples,torso.totalPairSamples);
  }
  const both=path.join(base,'both');
  run(blender,...args,'--python',path.join(base,'layers/skin_audit.py'),'--','model','Cut',mesh,'peak',both,body);
  run(blender,...args,path.join(both,'intersections.blend'),'--python-expr',[
    'import bpy','parts=bpy.context.scene.objects','assert len(parts)==2',
    'assert all(any(p.select for p in o.data.polygons) for o in parts)',
    'assert len({o["pair_count"] for o in parts})==1',
  ].join('\n'));
  assert.deepEqual(fs.readFileSync(target),original);
});
