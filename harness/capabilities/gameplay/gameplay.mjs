import { plugin, obj, int, num, id, list, check, unique, json, template } from '../../cli/lib/project/production/common.mjs';

const fields = {
  id, tickRate: int(1, 240), startup: int(0, 600), active: int(1, 600), recovery: int(1, 600),
  cancel: list(int(0, 1800), 2, 2), cost: int(), damage: int(1), hit: id, sound: id, effect: id,
};
function validate(action) {
  const { cancel: [a,b], startup, active, recovery } = action;
  check(a < b && b <= startup + active + recovery, 'Cancel window outside move');
  unique([action.hit, action.sound, action.effect, 'cancel','start','hurt','guard','ready'], 'event');
}
function move(action) {
  validate(action);
  return { 'move.json' : json(action), 'combat.gd': template('combat.gd') };
}
export const gameplay = plugin('gameplay', 'move', fields, action => ({ assets: move(action) }));
function practice() {
  return Object.fromEntries(['combat.gd','fighter.gd','fighter.tscn','practice.tscn','practice.gd'].map(name=>[name,template(name)]));
}
Object.assign(gameplay.operations, plugin('gameplay', 'practice', fields, action => ({
  assets: { ...move(action), ...practice() },
})).operations);

Object.assign(gameplay.operations,plugin('gameplay','moveset',{
  moves:list(obj(fields),1,128), openers:obj({light:id,heavy:id}),
  links:list(obj({from:id,to:id,button:{type:'string',pattern:'^(light|heavy)$'},
    when:{type:'string',pattern:'^(hit|miss|any)$'}}),0,256),
  bufferTicks:int(0,120), energy:int(),
}, rules=>{
  const {moves,openers,links} = rules;
  unique(moves.map(m=>m.id),'move');
  unique(links.map(l=>l.from+'/'+l.button),'transition');
  const byId = new Map(moves.map(m=>[m.id,m]));
  for (const m of moves) {
    validate(m);
    check(m.tickRate===moves[0].tickRate,'Mixed tick rates at '+m.id);
    check(m.id!=='player','Reserved ledger endpoint player');
  }
  const reached = new Set(Object.values(openers));
  for (const name of reached) check(byId.has(name),'Unknown opener '+name);
  for (const link of links) {
    const m = byId.get(link.from);
    check(m && byId.has(link.to),'Unknown transition '+link.from+' -> '+link.to);
    // Contact is resolved after input. Hit confirmation is visible on the next tick.
    const first = link.when==='hit' ? m.startup+1 : link.when==='miss' ? m.startup+m.active : 0;
    check(first<m.cancel[1],'Impossible '+link.when+' window at '+m.id);
  }
  for (const name of reached) for (const l of links) if (l.from===name) reached.add(l.to);
  for (const m of moves) check(reached.has(m.id),'Unreachable move '+m.id);
  const clips = ['Thrust','Cut','Hammer'];
  const bindings = Object.fromEntries(moves.map((m,i)=>[m.id,clips[i%clips.length]]));
  const stage = `[gd_scene format=3]
[ext_resource type="PackedScene" path="practice.tscn" id="practice"]
[ext_resource type="PackedScene" path="performer.tscn" id="actor"]
[node name="Performance" instance=ExtResource("practice")]
[node name="Performer" parent="Fighter" instance=ExtResource("actor")]
clips = ${JSON.stringify(bindings)}
[editable path="Fighter"]
`;
  return {assets:{...practice(),'performance.tscn':stage,'performer.tscn':template('performer.tscn'),
    'cues.gd':template('cues.gd'),'timeline.gd':template('timeline.gd'),'compare.gd':template('compare.gd'),'move.json':json(rules)}};
}).operations);

// The rig and streamed world remain in their own authoring directories.
const resource = {type:'string',pattern:'^res://[A-Za-z0-9_-]+(?:/[A-Za-z0-9_-]+)*$'};
Object.assign(gameplay.operations,plugin('gameplay','stride',{
  moveset:gameplay.operations.moveset.input,asset:resource,clip:id,
  world:{type:'string',pattern:'^res://(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+[.]tscn$'},
  start:id,groundMask:int(1,4294967295),lookahead:num(0,50),
},input=>{
  const {moveset,world,start,...settings}=input;
  const {files}=gameplay.operations.moveset.handle(moveset);
  const pose=settings.combatPose;
  if(settings.weapon){
    const {base,tip}=settings.weapon;
    check(pose,'Weapon requires combatPose');
    check(Math.hypot(...tip.map((v,i)=>v-base[i]))>=0.001,'Weapon endpoints must be at least 1 mm apart');
  }
  if(pose){
    unique(pose.bones,'pose bone');
    unique(pose.attacks.map(a=>a.move),'pose move');
    const ids=new Set(moveset.moves.map(m=>m.id));
    for(const a of pose.attacks)check(ids.delete(a.move),'Unknown pose move '+a.move);
    check(!ids.size,'Missing pose moves '+[...ids].join(', '));
    for(const a of [...pose.attacks,pose.hurt])check(a.clip!==settings.clip,'Separate combat and walk clips');
  }
  const assets=Object.fromEntries(files.map(({name,content})=>[name,content]));
  assets['stride.json']=json(settings);
  if(pose){
    assets['check_stride.gd']=template('check_stride.gd');
    assets['compare_grip.gd']=template('compare_grip.gd');
    assets['pose_surface.gd']=template('pose_surface.gd');
  }
  assets['stride_fighter.gd']=template('stride_fighter.gd');
  assets['moving_contacts.gd']=template('moving_contacts.gd');
  assets['weapon_sweep.gd']=template('weapon_sweep.gd');
  assets['combat_pose.gd']=template('combat_pose.gd');
  assets['stride_fighter.tscn']=`[gd_scene format=3]
[ext_resource type="PackedScene" path="fighter.tscn" id="base"]
[ext_resource type="Script" path="stride_fighter.gd" id="driver"]
[node name="Fighter" instance=ExtResource("base")]
script = ExtResource("driver")
`;
  assets['crossing.tscn']=`[gd_scene format=3]
[ext_resource type="PackedScene" path="${world}" id="map"]
[ext_resource type="PackedScene" path="stride_fighter.tscn" id="actor"]
[node name="Crossing" type="Node3D"]
[node name="World" parent="." instance=ExtResource("map")]
startup_sector = "${start}"
[node name="Fighter" parent="." node_paths=PackedStringArray("terrain") instance=ExtResource("actor")]
terrain = NodePath("../World")
`;
  return {assets};
}).operations);

const poseClip={clip:id,impactFrame:int(0,100000)};
gameplay.operations.stride.input.properties.combatPose=obj({
  bones:list({type:'string',pattern:'^[^/:]+$'},1,128),blendTicks:int(1,120),
  attacks:list(obj({move:id,...poseClip}),1,128),hurt:obj(poseClip),
});
const endpoint=list(num(-10,10),3,3);
gameplay.operations.stride.input.properties.weapon=obj({
  bone:{type:'string',pattern:'^[^/:]+$'},base:endpoint,tip:endpoint,
  radius:num(0.001,1),mask:int(1,4294967295),maxSubsteps:int(1,128),
});
gameplay.operations.stride.input.properties.weapon.properties.scene=gameplay.operations.stride.input.properties.world;
