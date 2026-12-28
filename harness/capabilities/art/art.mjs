import { plugin, obj, int, num, id, list, check, unique, json, template } from '../../cli/lib/project/production/common.mjs';

// Rig and action names are data only. Blender commonly uses periods, spaces and namespaces.
const label = { type:'string', pattern:'^[^\\x00-\\x1f]{1,128}$' };
const mapping = obj({source:label,target:label});
// Keep the editable master out of Godot's native Blender importer.
function sourceSettings(rules, retarget=false) {
  check(!rules.localizeLibraries || rules.packTextures,'localizeLibraries requires packTextures');
  return retarget || rules.packTextures ? {'editable.blend.import':'[remap]\n\nimporter="skip"\n'} : {};
}

export const art = plugin('art', 'prepare', {
  remap:list(mapping), bones:list(label), contact:label, frames:list(int(0,100000),1,500), triangles:int(4,1e7),
  color:list(num(0,1),3,3), dimensions:list(num(0.01,100),3,3), lodRatio:num(0.05,0.95),
}, rules => {
  unique(rules.bones,'bone');
  unique(rules.remap.map(m => m.source),'source bone');
  unique(rules.remap.map(m => m.target),'target bone');
  for (const m of rules.remap) check(rules.bones.includes(m.target), 'Unknown target bone '+m.target);
  check(rules.contact === 'none' || rules.bones.includes(rules.contact), 'Contact must be a required bone');
  return { assets: { ...sourceSettings(rules), 'rules.json':json(rules), 'preview.gd':template('preview.gd'), 'preview.tscn':template('preview.tscn'), 'asset.gd':template('asset.gd'),
    'asset.tscn':template('asset.tscn'), 'pulse.gdshader':template('pulse.gdshader'),
    'derive.py':template('derive.py') } };
});

Object.assign(art.operations,plugin('art','retarget',{
  joints:list(mapping,1,512), motionBone:label, translationScale:num(0,100),
  clips:list(mapping,1,64), contacts:list(label,0,32), fps:int(1,120),
  plants:list(obj({clip:label,bone:label,start:int(),end:int(),release:int(1,240),maxShift:num(0.001,100)}),0,256),
  triangles:int(4,10000000), lodRatio:num(0.05,0.95),
}, rules => {
  const tracks=rules.rotationTracks??[];
  unique(tracks.map(t=>JSON.stringify([t.clip,t.bone])),'rotation track');
  for(const t of tracks){
    check(rules.clips.some(c=>c.target===t.clip),'Unknown rotation clip '+t.clip);
    check(rules.joints.some(j=>j.target===t.bone),'Unmapped rotation bone '+t.bone);
    check(('axis' in t)!==('axisFrom' in t),'Choose either axis or axisFrom');
    if(t.axis)check(Math.hypot(...t.axis)>1e-6,'Zero rotation axis');
    else check(t.axisFrom!==t.bone && rules.joints.some(j=>j.target===t.axisFrom),'Expected mapped rotation parent');
  }
  const swivels=rules.swivelTracks??[];
  unique(swivels.flatMap(t=>[t.upper,t.mid,t.tip].map(b=>JSON.stringify([t.clip,b]))),'swivel joint');
  for(const t of swivels){
    check(rules.clips.some(c=>c.target===t.clip),'Unknown swivel clip '+t.clip);
    for(const key of [t.upper,t.mid,t.tip]){
      check(rules.joints.some(j=>j.target===key),'Unmapped swivel joint '+key);
      check(!(rules.supportChains??[]).some(c=>[c.upper,c.mid,c.tip].includes(key)),'Separate swivel and support joints');
    }
  }
  for(const t of [...tracks,...swivels]){
    check(t.keys[0].frame===0,'Start rotation track at frame zero');
    for(let i=1;i<t.keys.length;i++){
      const a=t.keys[i-1],b=t.keys[i];
      check(b.frame>a.frame,'Order rotation keys by increasing frame');
      check(Math.abs(b.degrees-a.degrees)<180*(b.frame-a.frame),'Increase rotation sampling rate');
    }
  }
  unique(rules.joints.map(j=>j.source),'joints source');
  unique(rules.joints.map(j=>j.target),'joints target');
  unique(rules.clips.map(c=>c.target),'clips target');
  // A source action can also supply separately edited variants.
  const edited=new Set([...tracks,...swivels].map(t=>t.clip));
  unique(rules.clips.filter(c=>!edited.has(c.target)).map(c=>c.source),'clips source');
  if (rules.alignment) {
    const anchors = Object.values(rules.alignment);
    unique(anchors,'alignment landmark');
    for (const name of anchors) check(rules.joints.some(j=>j.source===name),'Unmapped alignment landmark '+name);
  }
  const targets=[];
  for(const track of rules.faceTracks??[]){
    check(rules.clips.some(c=>c.target===track.clip),'Unknown face clip '+track.clip);
    for(const key of track.keys)targets.push(JSON.stringify([track.clip,track.targetMesh,key.target]));
  }
  unique(targets,'face control');
  if(rules.expressionStride!==undefined)check(rules.shapePolicy==='bakeRelative',
    'expressionStride requires shapePolicy bakeRelative');
  const chains=rules.restChains??[];
  if(rules.translationFit){
    unique(rules.translationFit.starts,'translation chain');
    for(const key of rules.translationFit.starts)
      check(chains.some(c=>c.bones[0]===key),'Unknown translation chain start '+key);
  }
  unique(chains.flatMap(chain=>chain.bones),'rest chain joint');
  for(const chain of chains) for(const name of chain.bones){
    check(name!==rules.motionBone,'Keep the motion bone outside rest chains');
    check(rules.joints.some(j=>j.source===name),'Unmapped rest chain joint '+name);
  }
  check(rules.joints.some(j => j.source === rules.motionBone),'Motion bone must be mapped');
  for (const name of rules.contacts) check(rules.joints.some(j => j.target === name),'Unknown contact '+name);
  unique(rules.contacts,'tracked contact');
  const islands=rules.islandWeights??[];
  unique(islands.map(i=>JSON.stringify([i.mesh,i.seedGroup,i.seedVertex])),'skin island');
  for(const {weights,bindOffset} of islands){
    if(bindOffset){
      const {end,fullUntil,zeroAt,meters}=bindOffset;
      check(end!==bindOffset.start && fullUntil<zeroAt && Math.hypot(...meters)>0,'Expected a nonzero bind offset with increasing falloff');
    }
    unique(weights.map(w=>w.bone),'island bone');
    check(Math.abs(weights.reduce((sum,w)=>sum+w.weight,0)-1)<1e-6,'Normalize island weights');
  }
  const audits=rules.skinAudit??[];
  unique(audits.map(a=>JSON.stringify([a.mesh,a.clip,a.againstMesh])),'skin audit');
  for(const {mesh,againstMesh} of audits)check(mesh!==againstMesh,'Omit againstMesh for self-crossings');
  for(const {clip} of audits)check(rules.clips.some(c=>c.target===clip),'Unknown skin audit clip '+clip);
  const twists=rules.twistChains??[];
  unique(twists.map(t=>t.start),'twist start');
  unique(twists.flatMap(t=>t.helpers.map(h=>h.bone)),'twist helper');
  const targetsByName=new Set(rules.joints.map(j=>j.target));
  for(const {start,end,helpers,layout,createOnMeshes} of twists){
    if(createOnMeshes){
      check(layout==='parallel','Creating helpers requires parallel layout');
      unique(createOnMeshes,'twist mesh');
    }
    check(start!==end && targetsByName.has(start) && targetsByName.has(end),'Expected two mapped twist endpoints');
    let previous=0;
    for(const {bone,weight} of helpers){
      check(!targetsByName.has(bone),'Twist helper already mapped '+bone);
      check(weight>previous && weight<1,'Expected increasing twist weights inside (0,1)');
      previous=weight;
    }
  }
  const volume=rules.twistVolume??[];
  unique(volume.map(v=>JSON.stringify([v.start,v.mesh])),'twist volume target');
  for(const {start} of volume)check(twists.some(t=>t.start===start),'Unknown volume twist chain '+start);
  const supports=rules.supportChains??[];
  unique(supports.map(c=>c.tip),'support chain tip');
  for(const {upper,mid,tip} of supports){
    unique([upper,mid,tip],'support chain joint');
    for(const key of [upper,mid,tip])check(rules.joints.some(j=>j.target===key),'Unmapped support joint '+key);
    check(rules.plants.some(p=>p.bone===tip),'No support window for '+tip);
  }
  if(rules.soleFit){
    const {feet,grade,maxTiltDegrees}=rules.soleFit;
    if(rules.soleFit.lockLod)check(rules.soleFit.selection==='footWeights','Sole LOD lock requires footWeights');
    if(grade)check(maxTiltDegrees,'Set maxTiltDegrees for a graded floor');
    unique(feet.map(f=>f.bone),'sole bone');
    if(!rules.soleFit.selection)unique(feet.map(f=>f.mesh),'sole mesh');
    for(const f of feet)check(rules.plants.some(p=>p.bone===f.bone),'No support window for '+f.bone);
    for(const p of rules.plants)check(feet.some(f=>f.bone===p.bone),'Missing sole mesh for '+p.bone);
  }
  unique((rules.strideFit??[]).map(f=>f.clip),'stride clip');
  for(const fit of rules.strideFit??[]){
    const feet=new Set(rules.plants.filter(p=>p.clip===fit.clip).map(p=>p.bone));
    check(feet.size>=2,'Stride fit needs two distinct planted feet for '+fit.clip);
    check(rules.contacts.includes(rules.joints.find(j=>j.source===rules.motionBone).target),
      'Track the target motion bone for stride verification');
  }
  const end = new Map();
  for (const plant of rules.plants) {
    check(rules.contacts.includes(plant.bone) && rules.clips.some(c => c.target === plant.clip),'Unknown support '+plant.bone);
    const key = JSON.stringify([plant.clip,plant.bone]);
    check(plant.start < plant.end && plant.start >= (end.get(key) ?? 0),'Invalid or overlapping support '+plant.clip+' '+plant.bone);
    end.set(key,plant.end+plant.release);
  }
  return {assets:{...sourceSettings(rules,true),...importSettings(rules),
    'rules.json':json(rules), 'retarget.py':template('retarget.py'), ...(rules.skinAudit?{'skin_audit.py':template('skin_audit.py')}:{}), 'face_tracks.py':template('face_tracks.py'),'contact_ik.py':template('contact_ik.py'), 'check_motion.gd':template('check_motion.gd'),'check_prop.gd':template('check_prop.gd'),'fit_socket.gd':template('fit_socket.gd'),'compare_motion.gd':template('compare_motion.gd'),'pose_surface.gd':template('pose_surface.gd'),
    'derive.py':template('derive.py'), 'preview.gd':template('preview.gd'), 'preview.tscn':template('preview.tscn'), 'asset.gd':template('asset.gd'), 'asset.tscn':template('asset.tscn'),
    'pulse.gdshader':template('pulse.gdshader') } };
}).operations);

function importSettings(rules) {
  // Preserve planted-foot samples. Godot's default optimizer removes some small
  // translation keys even when deleting one creates a visible contact error.
  const importer = ['[remap]','importer="scene"','type="PackedScene"','','[params]',
    'animation/fps='+rules.fps,'_subresources={"nodes":{"PATH:AnimationPlayer":{"optimizer/enabled":false}}}',''].join('\n');
  return {'model.glb.import':importer,'low.glb.import':importer};
}

// Existing recipes keep their world-space facing and full-resolution shape keys.
const rotationTrack=obj({
  clip:label,bone:label,
  keys:list(obj({frame:int(0,500000),degrees:num(-3600,3600)}),2,512),
});
art.operations.retarget.input.properties.swivelTracks=list(obj({
  clip:label,upper:label,mid:label,tip:label,keys:rotationTrack.properties.keys,
}),1,64);
rotationTrack.properties.axis=list(num(-1,1),3,3);
rotationTrack.properties.axisFrom=label;
art.operations.retarget.input.properties.rotationTracks=list(rotationTrack,1,128);
const islandWeight=obj({
  mesh:label,seedGroup:label,expectedVertices:int(1,10000000),
  weights:list(obj({bone:label,weight:num(0.000001,1)}),1,4)
});
islandWeight.properties.seedVertex=int(0,9999999);
islandWeight.properties.bindOffset=obj({start:label,end:label,meters:list(num(-100,100),3,3),fullUntil:num(0,1),zeroAt:num(0,1)});
art.operations.retarget.input.properties.islandWeights=list(islandWeight,1,64);
const skinAudit=obj({mesh:label,clip:label,substeps:int(1,8)});
skinAudit.properties.againstMesh=label;
skinAudit.properties.maxTotalPairs=int(0,100000000);
skinAudit.properties.maxNewPairs=int(0,100000000);
skinAudit.properties.maxEdgeDeltaMeters=num(0,100);
art.operations.retarget.input.properties.skinAudit=list(skinAudit,1,64);
const twistChain=obj({
  start:label,end:label,helpers:list(obj({bone:label,weight:num(0,1)}),1,16),
});
twistChain.properties.createOnMeshes=list(label,1,64);
twistChain.properties.layout={type:'string',pattern:'^(serial|parallel)$'};
art.operations.retarget.input.properties.twistChains=list(twistChain,1,32);
art.operations.retarget.input.properties.twistVolume=list(obj({
  start:label,mesh:label,maxKeys:int(1,8),maxErrorMeters:num(0.00001,0.1)
}),1,32);
art.operations.retarget.input.properties.faceTracks=list(obj({
  clip:label,action:label,sourceMesh:label,targetMesh:label,keys:list(mapping,1,128)
}),1,128);
art.operations.retarget.input.properties.expressionStride = int(1,120);
art.operations.retarget.input.properties.soleFit = obj({
  floorY:num(-100,100),maxCorrection:num(0.00001,1),maxError:num(0.00001,0.1),
  feet:list(obj({bone:label,mesh:label}),1,32)
});
art.operations.retarget.input.properties.soleFit.properties.lockLod = {const:true};
art.operations.retarget.input.properties.soleFit.properties.selection = {type:'string',pattern:'^footWeights$'};
art.operations.retarget.input.properties.soleFit.properties.swing = obj({
  maxLift:num(0.00001,1), clearance:num(0,0.1), substeps:int(1,16)
});
art.operations.retarget.input.properties.soleFit.properties.minBendDegrees = num(0,90);
art.operations.retarget.input.properties.soleFit.properties.grade = obj({x:num(-1,1),z:num(-1,1)});
art.operations.retarget.input.properties.soleFit.properties.maxTiltDegrees = num(0.01,89);
art.operations.retarget.input.properties.soleFit.properties.rigidBand = obj({
  height:num(0.00001,1),fade:num(0.00001,1)
});
art.operations.retarget.input.properties.supportChains = list(obj({upper:label,mid:label,tip:label}),0,32);
art.operations.retarget.input.properties.restChains = list(obj({
  bones:list(label,2,128),maxDegrees:num(0.01,179)
}),0,128);
art.operations.retarget.input.properties.strideFit = list(obj({
  clip:label,maxSpeed:num(0.001,100),maxResidual:num(0.00001,10),maxDrift:num(0.00001,0.002),substeps:int(2,16)
}),1,64);
art.operations.retarget.input.properties.translationFit = obj({
  starts:list(label,1,128),maxRelativeError:num(0,1)
});
art.operations.retarget.input.properties.alignment = obj({left:label,right:label,base:label,top:label});
for (const operation of ['prepare','retarget']) {
  art.operations[operation].input.properties.localizeLibraries = {const:true};
  art.operations[operation].input.properties.packTextures = {const:true};
  art.operations[operation].input.properties.constantSurfaces = list(label,1,1024);
  art.operations[operation].input.properties.preserveMeshes = list(label,0,1024);
  art.operations[operation].input.properties.shapePolicy = {type:'string',pattern:'^bakeRelative$'};
  art.operations[operation].input.properties.morphLod = obj({ratio:num(0.05,0.99),maxErrorMeters:num(0.00001,1)});
  art.operations[operation].input.properties.morphLod.properties.lockDeformed = {const:true};
}

const model = {type:'string',pattern:'^[^\\\\:\\x00-\\x1f]+\\.([bB][lL][eE][nN][dD]|[gG][lL][bB])$'};
Object.assign(art.operations,plugin('art','batch',{
  assets:list(obj({id,source:model,rules:art.operations.prepare.input}),0,256),
  transfers:list(obj({id,source:model,target:model,rules:art.operations.retarget.input}),0,256),
}, input => {
  const jobs = [...input.assets,...input.transfers];
  check(jobs.length,'Empty asset batch');
  unique(jobs.map(j=>j.id.toLowerCase()),'output folder');
  for (const job of jobs) {
    for (const name of [job.source,job.target].filter(Boolean)) {
      check(name.split('/').every(p=>p && p !== '.' && p !== '..'),'Invalid asset path '+name);
    }
    art.operations[job.target ? 'retarget':'prepare'].handle(job.rules);
  }
  return {assets:{'queue.json':json(input)}};
}).operations);

Object.assign(art.operations,plugin('art','fit',{
  inner:label,shell:label,fps:int(1,240),resolution:int(32,512),minCovered:int(1,262144),
  toleranceMeters:num(0,1),maxExposedFraction:num(0,1),
  samples:list(obj({clip:label,frame:int(0,100000),expressions:list(obj({name:label,weight:num(0,1)}),0,64)}),1,512),
  views:list(obj({id,eye:list(num(-1,1),3,3)}),1,32),
}, rules=>{
  check(rules.inner!==rules.shell,'Choose two different meshes');
  check(rules.minCovered<=rules.resolution**2,'Impossible coverage');
  unique(rules.views.map(v=>v.id),'view');
  for(const v of rules.views) check(Math.hypot(...v.eye)>1e-5,'Empty view direction '+v.id);
  for(const s of rules.samples) unique(s.expressions.map(e=>e.name),'expression');
  return {assets:{...importSettings(rules),'fit.json':json(rules),'fit.gd':template('fit.gd'),'pose_surface.gd':template('pose_surface.gd')}};
}).operations);
