import { coast, coastRuntime, daylight } from '../../cli/lib/project/production/coast.mjs';
import { plugin, obj, id, vec, list, num, int, check, unique, json, template, digest } from '../../cli/lib/project/production/common.mjs';

const segmentKey = {type:'string',pattern:'^[A-Za-z][A-Za-z0-9_-]{0,63}_[1-9][0-9]{0,2}$'};
const box = obj({ id, center: vec, size: list(num(0.001), 3, 3) });
const v = a => 'Vector3(' + a.join(',') + ')';
const diff = (a,b) => a.map((x,i) => x - b[i]);
function intersects(a, b, obstacle, padding = [0,0,0]) {
  let lo = 0, hi = 1;
  return diff(b,a).every((d,i) => {
    const x = obstacle.center[i] - a[i], r = obstacle.size[i]/2 + padding[i];
    if (!d) return Math.abs(x) <= r;
    const t = (x-r)/d, u = (x+r)/d;
    lo = Math.max(lo, Math.min(t,u));
    hi = Math.min(hi, Math.max(t,u));
    return lo <= hi;
  });
}

function resizeOps(key,size) {
  return [{ op:'set', node:key+'/Mesh', properties:{ mesh:{ new:'BoxMesh', properties:{size} } } },
    { op:'set', node:key+'/Collider', properties:{ shape:{ new:'BoxShape3D', properties:{size} } } }];
}

export const layout = plugin('world', 'layout', {
  routes: list(obj({ id, points: list(vec, 2, 128), width: num(0.1, 100) }), 1, 32),
  radius: num(0.01, 10), height: num(0.1, 20), slope: num(0, 75), jump: num(0, 100),
  previous: list(obj({key:{...id,pattern:'^[A-Za-z][A-Za-z0-9_-]{0,70}$'},position:vec,size:vec,rotation:vec})),
  seed: int(), density: num(0,1), protected: list(box, 0, 500), obstacles: list(box, 0, 500),
  views: list(obj({ id, from: vec, to: vec }), 0, 100), streamDistance: num(1),
}, input => {
  const { routes, radius, height, protected: reserved, obstacles, views } = input;
  check(height>=2*radius,'Capsule height must cover diameter');
  unique(routes.map(r => r.id), 'route');
  unique([...reserved,...obstacles].map(b => b.id), 'object');
  unique(views.map(v => v.id.toLowerCase()), 'view');
  const warnings = [], segments = [], resources = [], nodes = [], ops = [], keys = [];
  unique(input.previous.map(s => s.key), 'previous segment');
  const overrides = input.segmentWidths??[];
  unique(overrides.map(s=>s.key),'segment width');
  const widths = new Map(overrides.map(s=>[s.key,s.width]));
  const previous = new Map(input.previous.map(s => [s.key,s]));
  const eye = p => [p[0], p[1]+height/2, p[2]];
  function add(key, position, size, rotation, decor = false) {
    keys.push(key);
    resources.push('[sub_resource type="BoxMesh" id="m_'+key+'"]','size = '+v(size),
      '[sub_resource type="BoxShape3D" id="s_'+key+'"]','size = '+v(size));
    nodes.push('[node name="'+key+'" type="StaticBody3D" parent="."]',
      'metadata/ga_sector = true', 'position = '+v(position),'rotation = '+v(rotation),
      '[node name="Mesh" type="MeshInstance3D" parent="'+key+'"]',
      'mesh = SubResource("m_'+key+'")','material_override = SubResource("'+(decor?'marker':'deck')+'")',
      '[node name="Collider" type="CollisionShape3D" parent="'+key+'"]','shape = SubResource("s_'+key+'")');
    if (!decor) {
      segments.push({ key, position, size, rotation });
      if (previous.size) {
        const old = previous.get(key);
        check(old && json(old.position) === json(position) && json(old.rotation) === json(rotation) &&
          old.size[1] === size[1] && old.size[2] === size[2], 'Resize cannot move or replace '+key);
        if (old.size[0] === size[0]) return;
      }
      // Resize geometry only. Hand-edited parent transforms and children survive.
      ops.push(...resizeOps(key,size));
    }
  }
  for (const route of routes) {
    let seed = input.seed;
    for (let i=1; i<route.points.length; i++) {
      const a = route.points[i-1], b = route.points[i], key = route.id+'_'+i;
      const width = widths.get(key)??route.width;
      widths.delete(key);
      const [x,y,z] = diff(b,a), span = Math.hypot(x,z), length = Math.hypot(x,y,z);
      check(span >= 0.01, 'Degenerate segment ' + key);
      const pitch = Math.atan2(y,span), yaw = Math.atan2(-x,-z);
      if (Math.abs(pitch)*180/Math.PI > input.slope || width < 2*radius) warnings.push('Unreachable ' + key);
      for (const ob of obstacles) {
        if (intersects(eye(a), eye(b), ob, [radius,height/2,radius])) warnings.push('Blocked '+key+' by '+ob.id);
      }
      const mid = a.map((n,j) => (n+b[j])/2);
      const center = [mid[0], mid[1] - 0.1 / Math.cos(pitch), mid[2]];
      const size = [width,0.2,length+2*radius];
      const margin = width/2 + radius;
      for (const ob of reserved) check(!intersects(a,b,ob,[margin,0.25,margin]), 'Protected '+ob.id+' at '+key);
      add(key,center,size,[pitch,yaw,0]);
      seed = (Math.imul(1664525,seed)+1013904223) >>> 0;
      const edge = width/2 - 0.1;
      const mark = [mid[0]+z/span*edge,mid[1]+0.6,mid[2]-x/span*edge];
      if (edge > radius+0.2 && seed/2**32 < input.density && ![...reserved,...obstacles].some(o => intersects(mark,mark,o,[0.15,0.6,0.15]))) {
        add('Post_'+key,mark,[0.25,1.2,0.25],[0,0,0],true);
      }
    }
  }
  check(!widths.size,'Unknown segment width '+widths.keys().next().value);
  unique(keys, 'segment');
  check(!previous.size || segments.length === previous.size, 'Resize cannot remove segments');
  const cameras = {};
  for (const view of views) {
    const [x,y,z] = diff(view.to,view.from);
    check(Math.hypot(x,y,z) > 0, 'Empty view '+view.id);
    const rotation = [Math.atan2(y, Math.hypot(x,z)),Math.atan2(-x,-z),0];
    cameras['view_'+view.id+'.tscn'] = ['[gd_scene format=3]',
      '[ext_resource type="PackedScene" path="district.tscn" id="1"]',
      '[node name="Preview" type="Node3D"]','[node name="District" parent="." instance=ExtResource("1")]',
      '[node name="Sun" type="DirectionalLight3D" parent="."]','rotation = Vector3(-1,-0.5,0)',
      '[node name="Eye" type="Camera3D" parent="."]','position = '+v(view.from),'rotation = '+v(rotation),''].join('\n');
  }
  for (const view of views) for (const ob of obstacles) {
    if (intersects(view.from, view.to, ob)) warnings.push('Occluded '+view.id+' by '+ob.id);
  }
  const links = [];
  for (const a of routes) for (const b of routes) if (a !== b) {
    const distance = Math.hypot(...diff(a.points.at(-1),b.points[0]));
    links.push({ from:a.id, to:b.id, distance, jumpCandidate: distance <= input.jump });
  }
  return { warnings, assets: {
    ...cameras,
    'layout.json': json({ segments, links, routes, views, warnings, protected:reserved, capsule:{radius,height,slope:input.slope} }),
    'survey.gd': template('survey.gd'),
    ...(previous.size && ops.length ? { 'resize.json': json({ scene:'district.tscn', ops }) } : {}),
    'stream.gd': template('stream.gd'),
    'district.tscn': ['[gd_scene format=3]','[ext_resource type="Script" path="stream.gd" id="1"]',
      '[sub_resource type="StandardMaterial3D" id="deck"]','albedo_color = Color(0.32,0.51,0.53,1)',
      '[sub_resource type="StandardMaterial3D" id="marker"]','albedo_color = Color(1,0.54,0.15,1)',
      ...resources,'[node name="District" type="Node3D"]','script = ExtResource("1")',
      'distance = '+input.streamDistance,...nodes,''].join('\n'),
  } };
});

layout.operations.layout.input.properties.segmentWidths=list(obj({key:segmentKey,width:num(0.1,100)}),0,4064);

// Regenerate only the proposed baseline. A later native survey must verify
// the saved scene before the author promotes it alongside the edited recipe.
function proposeBaseline({recipe,layoutDigest,segments,radius,protected:reserved},changed){
  const generate=input=>layout.operations.layout.handle(input).files.find(f=>f.name==='layout.json').content;
  const before=generate(recipe);
  check(digest(before)===layoutDigest,'Recipe does not reproduce surveyed layout.json');
  // Godot serializes doubles with a finite number of decimal places.
  const close=(a,b)=>Math.abs(a-b)<=1e-12*Math.max(1,Math.abs(a));
  const equal=(a,b)=>a.every((v,i)=>close(v,b[i]));
  check(close(recipe.radius,radius),'Stale capsule radius');
  check(reserved.length===recipe.protected.length && reserved.every(({id,center,size},i)=>{
    const box=recipe.protected[i];
    return id===box.id && equal(center,box.center) && equal(size,box.size);
  }),'Stale protected areas');
  const edges=new Map();
  for(const {id,points} of recipe.routes)
    for(let i=1;i<points.length;i++)edges.set(id+'_'+i,[points[i-1],points[i]]);
  const prior=JSON.parse(before).segments;
  check(prior.length===segments.length,'Incomplete width survey');
  const edits=new Map(segments.map(s=>[s.key,s]));
  const dirty=new Set(changed);
  const widths=new Map((recipe.segmentWidths??[]).map(s=>[s.key,s.width]));
  for(const {key,size} of prior){
    const row=edits.get(key);
    const [a,b]=edges.get(key);
    check(row && equal(size,row.size) && equal(a,row.from) && equal(b,row.to),'Stale segment '+key);
    if(dirty.has(key)){
      check(row.width>=2*recipe.radius,'Too narrow for capsule '+key);
      widths.set(key,row.width);
    }
  }
  if(!changed.length)return {};
  const next={...recipe,previous:[],segmentWidths:Array.from(widths,([key,width])=>({key,width}))};
  return {'recipe.json':json(next),'layout.json':generate(next)};
}
const scenePath = { type:'string', pattern:'^([A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+\\.tscn$' };
// Edit the width column of the engine survey. Never replace a hand-edited segment.
Object.assign(layout.operations,plugin('world','resize',{
  radius:num(0.01,10),protected:list(box,0,500),
  scene:scenePath,sceneDigest:{type:'string',pattern:'^[0-9a-f]{64}$'},
  segments:list(obj({key:segmentKey,
    from:vec,to:vec,size:list(num(0.001,4e6),3,3),width:num(0.1,100),
    lock:{type:'string',pattern:'^(editable|missing|transform|mesh|collision)$'}}),1,4064),
},request=>{
  const {scene,sceneDigest,segments,radius,protected:reserved,recipe}=request;
  unique(segments.map(s=>s.key),'survey segment');
  const ops=[],changed=[],protectedKeys=[];
  for(const {key,size,width,lock,from,to} of segments){
    if(lock!=='editable') protectedKeys.push(key);
    if(size[0]===width) continue;
    check(lock==='editable','Protected '+key+' ('+lock+')');
    check(width>=2*radius,'Too narrow for capsule '+key);
    const margin=width/2+radius;
    for(const ob of reserved) check(!intersects(from,to,ob,[margin,0.25,margin]),'Protected '+ob.id+' at '+key);
    changed.push(key);
    ops.push(...resizeOps(key,[width,size[1],size[2]]));
  }
  const proposal=recipe?proposeBaseline(request,changed):{};
  return {assets:{'changes.json':json({changed,protectedKeys}),...proposal,
    ...(ops.length?{'resize.json':json({scene,sceneDigest,ops})}:{})}};
}).operations);

layout.operations.resize.input.properties.layoutDigest={type:'string',pattern:'^[0-9a-f]{64}$'};
layout.operations.resize.input.properties.recipe=layout.operations.layout.input;

Object.assign(layout.operations,plugin('world','stream',{
  sectors:list(obj({id,scene:scenePath,origin:vec,radius:num(0.01)}),1,4096),
  preloadDistance:num(0),hysteresis:num(0.1),
}, input => {
  unique(input.sectors.map(s => s.id.toLowerCase()),'sector');
  const {survey,...catalog}=input;
  if(survey){
    const spawn = input.sectors.find(s=>s.id===survey.start);
    check(spawn,'Unknown starting sector '+survey.start);
    const actions=survey.actions??[];
    unique(actions.map(a=>a.segment),'crossing segment');
    for(const a of actions){
      const end=survey.points[a.segment+1];
      check(end,'Missing landing point at segment '+a.segment);
      const start=survey.points[a.segment];
      check(Math.hypot(end[0]-start[0],end[2]-start[2])>a.tolerance,'Landing tolerance covers takeoff at segment '+a.segment);
      const tile=input.sectors.find(s=>s.id===a.landing);
      check(tile,'Unknown landing sector '+a.landing);
      check(Math.hypot(...diff(tile.origin,end))<=tile.radius,'Landing outside '+a.landing);
    }
    check(Math.hypot(...diff(spawn.origin,survey.points[0]))<=spawn.radius,'Start outside '+survey.start);
    for(let i=1;i<survey.points.length;i++) check(Math.hypot(...diff(survey.points[i],survey.points[i-1]))>0,'Repeated route point '+i);
  }
  return {assets:{
    'sectors.json':json(catalog),
    ...(survey?{'route.json':json(survey),'survey_stream.gd':template('survey_stream.gd'),'walk_stream.gd':template('walk_stream.gd')}:{}),
    'pager.gd':template('pager.gd'),
    'open_world.tscn':['[gd_scene format=3]','[ext_resource type="Script" path="pager.gd" id="1"]',
      '[node name="World" type="Node3D"]','script = ExtResource("1")',''].join('\n'),
  }};
}).operations);

layout.operations.stream.input.properties.survey=obj({
  start:id,points:list(vec,2,4096),speed:num(0.01,10000),leadTicks:int(0,8),
  rise:num(0.01,1000),drop:num(0.01,1000),mask:int(1,4294967295),
});

layout.operations.stream.input.properties.survey.properties.actions=list(obj({
  segment:int(0,4094),kind:{type:'string',pattern:'^(jump|vault)$'},landing:id,tolerance:num(0.01,10),
}),0,4095);

Object.assign(layout.operations,plugin('world','archipelago',{
  regions:list(obj({id,scene:{type:'string',pattern:'^([A-Za-z0-9_-]+/)+(batched_coast|grid_coast|grid_base_coast)/district\\.scn$'},
    origin:list(num(-20000,20000),2,2)}),2,32),
  preloadDistance:num(20,3000),hysteresis:num(1,1000),speed:num(1,300),
}, input=>{
  unique(input.regions.map(r=>r.id.toLowerCase()),'region');
  unique(input.regions.map(r=>r.origin.join(',')),'region origin');
  const stops = input.flightPlan ?? [];
  for (const [i,stop] of stops.entries()) {
    check(input.regions.some(r=>r.id===stop),'Unknown flight stop '+stop);
    check(stops[i-1]!==stop,'Repeated adjacent flight stop '+stop);
  }
  return {assets:{
    ...coastRuntime(),'regions.json':json(input),'survey_ports.gd':template('survey_ports.gd'),'survey_flight.gd':template('survey_flight.gd'),'survey_islands.gd':template('survey_islands.gd'),'survey_water.gd':template('survey_water.gd'),'survey_channel.gd':template('survey_channel.gd'),'archipelago.gd':template('archipelago.gd'),
    'archipelago.tscn':['[gd_scene format=3]','[ext_resource type="Script" path="archipelago.gd" id="1"]',
      '[node name="Archipelago" type="Node3D"]','script = ExtResource("1")',
      ...(stops.length ? ['flight_plan = PackedStringArray('+stops.map(name=>JSON.stringify(name)).join(', ')+')'] : []),''].join('\n'),
  }};
}).operations);

layout.operations.archipelago.input.properties.backgroundCutManifest = {const:true};
layout.operations.archipelago.input.properties.daylight = daylight;
layout.operations.archipelago.input.properties.districtReleaseUs = int(0,8000);
layout.operations.archipelago.input.properties.flightLeadSeconds = num(0,2);
layout.operations.archipelago.input.properties.flightPlan = list(id,1,4096);

// Selection is explicit. The engine validates actual scene contents before baking.
const propName = {type:'string',pattern:'^[^.:@/\\\\%\\x00-\\x1f]+$'};
Object.assign(layout.operations,plugin('world','cluster',{
  scenes:list(obj({id,scene:scenePath,props:list(propName,1,4096)}),1,128),
  cellSize:num(1,1000),
}, input => {
  unique(input.scenes.map(item=>item.id.toLowerCase()),'cluster output');
  for (const item of input.scenes) unique(item.props,item.id+' prop');
  return {assets:{'clusters.json':json(input),'cluster.gd':template('cluster.gd'),'instances.gd':template('instances.gd'),'placements.gd':template('placements.gd')}};
}).operations);
Object.assign(layout.operations,coast.operations);
