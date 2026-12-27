import {facade,frontage,planFrontage,pads,buildingPads} from './frontage.mjs';
import { buildReef, reef, reefTool, stack } from './reef.mjs';
import { coastHeader, shoreField } from './shore.mjs';
import { forestFields, populate } from './woodland.mjs';
import { digest, plugin, obj, id, vec, list, num, int, check, unique, json, template } from './common.mjs';

const xy = list(num(-500,500),2,2);
const hex = {type:'string',pattern:'^[0-9a-fA-F]{6}$'};
export const daylight = obj({
  fogStart:num(0,10000),fogRange:num(1,20000),fogCurve:num(0.1,5),fogColor:hex,
  elevation:num(1,90),yaw:num(-360,360),sunColor:hex,sunEnergy:num(0,10),
  ambientEnergy:num(0,5),shadowDistance:num(0,2000)
});
daylight.properties.shadowMode = {type:"string",pattern:"^(single|split2|split4)$"};
daylight.properties.compatibility = obj({sunEnergy:num(0,10),ambientEnergy:num(0,5)});
const fields = {
  seed:int(),shore:list(vec,3,128), road:list(xy,2,512),width:num(1,16),
  houses:list(obj({id,at:xy,yaw:num(-360,360),floors:int(1,5),color:hex}),0,200),
  mill:xy, stalls:list(obj({id,at:xy,yaw:num(-360,360),color:hex}),0,80), beacon:xy, piers:list(obj({id,at:xy,length:int(3,64)}),0,32), boats:list(vec,0,128),
  trees:int(0,600),view:vec,look:vec,spawn:xy,
};

Object.assign(fields.houses.items.properties,facade);

const runtimeFiles=[
  'coast.gd','landmark.gd','pager.gd','tile_surface.gd','tile_payload.gd','tree_lod.gd',
  'instances.gd','placements.gd','channel.gd','shore.gd','daylight.gd','tree_lod.gdshader','tree_morph.gdshader',
  'meadow.gdshader','trail.gdshader','ground.gdshader','tide.gdshader','sky.gdshader',
];
const districtFiles=[
  'bake_coast.gd','bands.gd','tree_proxy.gd','survey_pair.gd','view_budget.gd','split_view.gd',
  'survey_pads.gd','survey_road.gd','survey_lod.gd','travel_canopy.gd','review_canopy.gd','meadow.gd','far_field.gd','terrain_lod.gd',
];
export const coastRuntime=()=>Object.fromEntries(runtimeFiles.map(name=>[name,template(name)]));

// Keep the mesh and shoreline raster on exactly the same water-level polygon.
function stackBase(seed,{id,at:[x,z],radius}){
  let state=parseInt(digest(seed+'/'+id).slice(0,8),16);
  const rand=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/2**32);
  const phase=rand()*2*Math.PI;
  return Array.from({length:13},(_,i)=>{
    const angle=phase+2*Math.PI*(i+0.44*(rand()-0.5))/13;
    const r=radius*(0.73+0.27*rand());
    return [x+r*Math.cos(angle),z+r*Math.sin(angle)];
  });
}

function createCoast(input, forest, planOnly=false) {
  check(!input.directRuntime || input.sharedRuntime,'directRuntime requires sharedRuntime');
  const zones = input.zones || [];
  const relief = input.relief || [];
  const clearings = input.clearings || [];
  const landforms=input.landforms??[];
  unique([...relief,...clearings,...landforms].map(a=>a.id.toLowerCase()),'landscape feature');
  let {houses}=input;
  const {shore,road,seed,beacon,piers,boats,width,view,look,spawn} = input;
  unique([...houses,...piers,...input.stalls].map(i=>i.id.toLowerCase()),'place');
  for (const [i,[z,x,h]] of shore.entries()) {
    check(Math.abs(z)<=500 && Math.abs(x)<=500 && h>=0.5 && h<=80,'Invalid shore knot '+i);
    if (i) check(z-shore[i-1][0]>=1,'Shore must increase along Z');
  }
  function profile(z){
    let i=1;
    while(i<shore.length-1 && z>shore[i][0]) i++;
    const [az,ax,ah]=shore[i-1], [bz,bx,bh]=shore[i];
    const t=Math.max(0,Math.min(1,(z-az)/(bz-az)));
    return [ax+(bx-ax)*t,ah+(bh-ah)*t];
  }
  const fallbackLeft=Math.floor(Math.min(...shore.map(p=>p[1]),...houses.map(h=>h.at[0]))-28);
  const first=shore[0][0],last=shore.at(-1)[0];
  let field;
  if(input.reef){
    check(!input.stacks,'Choose exactly one of reef and stacks');
    field=buildReef({seed,northEdge:first,reef:input.reef});
    input={...input,stacks:field.stacks};
  }
  if(input.stackCollision)check(input.stacks?.length,'Supply sea stacks for stackCollision');
  if(input.stacks){
    unique(input.stacks.map(s=>s.id),'sea stack');
    for(const {id,at:[x,z],radius} of input.stacks){
      check(z+radius<first,'Keep sea stack beyond the north edge '+id);
      for(const [bx,bz] of boats)check(Math.hypot(x-bx,z-bz)>radius+4,'Boat near sea stack '+id);
    }
  }
  const west=input.west || [[first,fallbackLeft],[last,fallbackLeft]];
  check(west[0][0]===first && west.at(-1)[0]===last,'West shore must span the same Z range');
  for(let i=1;i<west.length;i++) check(west[i][0]-west[i-1][0]>=1,'West shore must increase along Z');
  function bank(z){
    let i=1;
    while(i<west.length-1 && z>west[i][0]) i++;
    const [a,x]=west[i-1],[b,y]=west[i];
    return x+(y-x)*Math.max(0,Math.min(1,(z-a)/(b-a)));
  }
  for(const [z] of [...shore,...west]) check(profile(z)[0]-bank(z)>=2,'Intersecting shorelines at '+z);
  const left=Math.min(...west.map(p=>p[1]));
  for(const [i,zone] of zones.entries()){
    check(zone.from>=first && zone.from<zone.to && zone.to<=last,'Invalid biome bounds '+i);
    check(!i || zone.from>=zones[i-1].to,'Overlapping biomes '+i);
  }
  for (const brush of [...relief,...clearings]) {
    check(brush.at[0]>=bank(brush.at[1]) && brush.at[1]>=first && brush.at[1]<=last && brush.at[0]<profile(brush.at[1])[0],
      'Feature outside land '+brush.id);
  }
  const columns=Math.ceil(Math.max(...shore.map(p=>p[1]))-left);
  check((last-first)*columns < 50000,'Coastal patch too large, split into sectors');
  // Evaluate one signed cross section at the closest point on each spine.
  // A bend or self-intersection therefore never adds a double-height seam.
  const spines=landforms.map(({id,path,section})=>{
    check(section[0][0]===0 && section.at(-1)[1]===0,'Start section at distance 0 and end at lift 0 for '+id);
    check(section.some(([,h])=>h!==0),'Empty section for '+id);
    check(section.every(([,h])=>h<=80),'Landform lift must be at most 80 metres for '+id);
    for(let i=1;i<section.length;i++)
      check(section[i][0]-section[i-1][0]>=1,'Increase section distances by at least 1 metre for '+id);
    const radius=section.at(-1)[0];
    const segments=[];
    for(const [i,p] of path.entries()){
      check(onLand(p,0),'Landform outside land '+id+' point '+i);
      if(!i)continue;
      const [x,z]=path[i-1],dx=p[0]-x,dz=p[1]-z;
      const length2=dx*dx+dz*dz;
      check(length2>0.01,'Duplicate landform point for '+id);
      for(const [k] of [...shore,...west]){
        if(k<=Math.min(z,p[1]) || k>=Math.max(z,p[1]))continue;
        check(onLand([x+dx*(k-z)/dz,k],0),'Landform crosses water '+id+' at '+k);
      }
      segments.push({x,z,dx,dz,length2,left:Math.min(x,p[0])-radius,right:Math.max(x,p[0])+radius,
        north:Math.min(z,p[1])-radius,south:Math.max(z,p[1])+radius});
    }
    return {segments,radius,section};
  });
  function sectionLift({segments,radius,section},x,z){
    let best=radius*radius;
    for(const s of segments){
      if(x<s.left || x>s.right || z<s.north || z>s.south)continue;
      const a=x-s.x,b=z-s.z,t=Math.max(0,Math.min(1,(a*s.dx+b*s.dz)/s.length2));
      best=Math.min(best,(a-t*s.dx)**2+(b-t*s.dz)**2);
    }
    if(best>=radius*radius)return 0;
    const d=Math.sqrt(best);
    let i=1;
    while(i<section.length-1 && d>section[i][0])i++;
    const [a,h]=section[i-1],[b,k]=section[i],t=(d-a)/(b-a);
    return h+(k-h)*t*t*(3-2*t);
  }
  function rawHeight(x,z){
    const [edge,base]=profile(z);
    const inland=Math.max(0,Math.min(edge-7,-8)-x);
    let delta=0;
    for(const spine of spines)delta+=sectionLift(spine,x,z);
    for(const brush of relief){
      const u=(x-brush.at[0])/brush.radii[0],v=(z-brush.at[1])/brush.radii[1];
      delta+=brush.lift*Math.max(0,1-u*u-v*v)**2;
    }
    const height=base+delta*Math.max(0,Math.min(1,(edge-x)/6))+inland*(0.28+0.055*Math.sin(z*0.17)+0.04*Math.cos(x*0.25));
    if(!input.west) return Math.max(0.5,height);
    const t=Math.min(1,Math.max(0,Math.min((x-bank(z))/14,(z-first)/11,(last-z)/11)));
    const noise=0.47*Math.sin(x*0.74+z*0.33)+0.53*Math.sin(z*0.53-x*0.29);
    const crags=noise*Math.max(0,Math.min(1,(height-29)/13))*2.4;
    return Math.max(0.5,2+(height+crags-2)*t*t*(3-2*t));
  }
  function distance(x,z){
    let d=Infinity;
    for(let i=1;i<road.length;i++){
      const [ax,az]=road[i-1], dx=road[i][0]-ax,dz=road[i][1]-az;
      const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));
      d=Math.min(d,Math.hypot(x-ax-t*dx,z-az-t*dz));
    }
    return d;
  }
  function onLand([x,z],margin){
    return x-margin>=bank(z) && z>=first && z<=last && x+margin<=profile(z)[0];
  }
  for(const [i,p] of road.entries()) {
    check(onLand(p,width/2),'Road outside land at '+i);
    if(!i) continue;
    const [x,z]=road[i-1];
    check(Math.hypot(p[0]-x,p[1]-z)>0.1,'Duplicate road point');
    // The edge is piecewise linear. Check every crossed knot, including inlets.
    for(const [k] of [...shore,...west]) {
      if(k<=Math.min(z,p[1]) || k>=Math.max(z,p[1])) continue;
      check(onLand([x+(p[0]-x)*(k-z)/(p[1]-z),k],width/2),'Road crosses water at '+k);
    }
  }
  check(onLand(beacon,2) && onLand(spawn,0.5),'Beacon or spawn outside land');
  check(Math.hypot(view[0]-look[0],view[2]-look[2])>0.01,'Invalid camera heading');
  // A pair of bounded-slope envelopes grades the road in both directions.
  // The midpoint balances cuts and fills and stays continuous at switchbacks.
  if(input.alpine) check(input.alpine.treeline<input.alpine.snowline,'Treeline must be below snowline');
  const heights=[],rawRows=[];
  let maxCut=0,maxFill=0,cutAt=null,fillAt=null;
  function gradeSurface(grade){
    const {shoulder}=input.grading;
    heights.length=0;
    maxCut=maxFill=0;
    cutAt=fillAt=null;
    const stations=[];
    for(let i=1;i<road.length;i++){
      const [x,z]=road[i-1],dx=road[i][0]-x,dz=road[i][1]-z;
      const steps=Math.ceil(Math.hypot(dx,dz));
      check(stations.length+steps<=4096,'Split roads longer than 4096 grading samples');
      for(let k=i===1?0:1;k<=steps;k++){
        const px=x+dx*k/steps,pz=z+dz*k/steps;
        stations.push([px,pz,rawHeight(px,pz)]);
      }
    }
    const half=width/2+1;
    for(let r=0;r<=Math.ceil(last-first);r++){
      const z=Math.min(last,first+r),edge=profile(z)[0], row=[];
      const raw=rawRows[r]??=new Float64Array(columns+1);
      for(let j=0;j<=columns;j++){
        const x=edge+j*(bank(z)-edge)/columns;
        const h=raw[j] || (raw[j]=rawHeight(x,z));
        let graded=h;
        const d=distance(x,z);
        if(d<half+shoulder){
          let low=Infinity,high=-Infinity;
          for(const [sx,sz,y] of stations){
            const dy=grade*Math.sqrt((sx-x)**2+(sz-z)**2);
            low=Math.min(low,y+dy);
            high=Math.max(high,y-dy);
          }
          const t=Math.max(0,(d-half)/shoulder);
          graded+=((low+high)*0.5-h)*(1-t*t*(3-2*t));
          if(h-graded>maxCut){maxCut=h-graded;cutAt=[x,z];}
          if(graded-h>maxFill){maxFill=graded-h;fillAt=[x,z];}
        }
        row.push(Number(graded.toFixed(5)));
      }
      heights.push(row);
    }
  }
  // Match the same two triangles used by the Godot terrain mesh.
  function elevation(x,z){
    if(!heights.length) return rawHeight(x,z);
    const i=Math.min(heights.length-2,Math.max(0,Math.floor(z-first)));
    const a=first+i,b=Math.min(last,a+1),v=Math.max(0,Math.min(1,(z-a)/(b-a)));
    const w0=(profile(a)[0]-bank(a))/columns,w1=(profile(b)[0]-bank(b))/columns;
    const w=w0+(w1-w0)*v,u=Math.max(0,Math.min(columns,columns+(bank(z)-x)/w));
    const j=Math.min(columns-1,Math.floor(u)),dx=(u-j)*w;
    const top=heights[i],bottom=heights[i+1];
    return dx<=w1*v
      ? top[j]*(1-v)+bottom[j]*v+(bottom[j+1]-bottom[j])*dx/w1
      : top[j+1]*(1-v)+bottom[j+1]*v+(top[j]-top[j+1])*(w-dx)/w0;
  }
  // Survey the finished triangles as well as the procedural source. The grade
  // parameter constrains a continuous envelope, not a controller or a navmesh.
  const diagnostics=field?.assets??{}, warnings=[];
  function survey(){
    const segments=[];
    for(let i=1;i<road.length;i++){
      const [x,z]=road[i-1],dx=road[i][0]-x,dz=road[i][1]-z;
      const distanceM=Math.hypot(dx,dz),n=Math.ceil(distanceM/0.5);
      const segment={index:i-1,distanceM,peakGrade:0,rawPeakGrade:0,steepest:[x,z],samples:n};
      let lastY=elevation(x,z),rawY=rawHeight(x,z);
      for(let k=1;k<=n;k++){
        const px=x+k*dx/n,pz=z+k*dz/n;
        const y=elevation(px,pz),raw=rawHeight(px,pz);
        const degrees=dy=>Math.atan(Math.abs(dy)*n/distanceM)*180/Math.PI;
        const slope=degrees(y-lastY);
        if(slope>segment.peakGrade){
          segment.peakGrade=slope;
          segment.steepest=[px,pz];
        }
        segment.rawPeakGrade=Math.max(segment.rawPeakGrade,degrees(raw-rawY));
        lastY=y;
        rawY=raw;
      }
      segments.push(segment);
    }
    return segments;
  }
  if(input.grading){
    const limit=input.grading.slope;
    const target=Math.tan(limit*Math.PI/180);
    let grade=target,segments;
    const attempts=[];
    for(let attempt=0;attempt<4;attempt++){
      gradeSurface(grade);
      segments=survey();
      const peak=Math.max(...segments.map(s=>s.peakGrade));
      attempts.push({envelopeDegrees:Math.atan(grade)*180/Math.PI,peakDegrees:peak});
      if(peak<=limit) break;
      // Correct for overshoot introduced by sampling the height field into triangles.
      grade*=0.99*target/Math.tan(peak*Math.PI/180);
    }
    let padReport;
    if(input.frontage || input.pads?.length){
      const grid={heights,profile,bank,distance,elevation,onLand};
      if(input.frontage){
        const layout=planFrontage(input,input.frontage,grid,buildingPads(input,grid));
        houses=layout.houses;
        input={...input,houses,pads:layout.pads};
        delete input.frontage;
        diagnostics['frontage-report.json']=json(layout.report);
        const resolved={...input};
        if(field)delete resolved.stacks;
        diagnostics['landscape.json']=json(resolved);
      }
      if(input.pads.length){
        padReport=buildingPads(input,grid).apply(input.pads);
        segments=survey();
        maxCut=maxFill=0;
        cutAt=fillAt=null;
        for(const [i,row] of heights.entries()){
          const z=Math.min(last,first+i),edge=profile(z)[0],step=(edge-bank(z))/columns;
          for(let j=0;j<row.length;j++){
            const diff=rawRows[i][j]-row[j];
            if(diff>maxCut){maxCut=diff;cutAt=[edge-j*step,z];}
            if(-diff>maxFill){maxFill=-diff;fillAt=[edge-j*step,z];}
          }
        }
      }
    }
    for(const segment of segments){
      if(segment.peakGrade>limit){
        warnings.push('Road segment '+segment.index+' reaches '+segment.peakGrade.toFixed(2)+' degrees near '+segment.steepest.map(v=>v.toFixed(2)).join(',')+'. Adjust relief or route and re-test.');
      }
    }
    for(const [key,depth,at] of [['maxCut',maxCut,cutAt],['maxFill',maxFill,fillAt]]){
      if(input.grading[key]!==undefined && depth>input.grading[key]){
        check(false,'Road exceeds grading.'+key+' near ['+at.map(v=>v.toFixed(2)).join(', ')+
          '] ('+depth.toFixed(4)+' m vs '+input.grading[key]+' m). Move the road or adjust the terrain.');
      }
    }
    const report={maxCut,maxFill,cutAt,fillAt,attempts,segments};
    if(padReport)report.pads=padReport;
    if(landforms.length)report.landforms=landforms.map(({id,path})=>({
      id,stations:path.map(([x,z])=>({x,z,rawY:rawHeight(x,z),gradedY:elevation(x,z)}))
    }));
    diagnostics['grading.json']=json(report);
  }
  if(planOnly)return {assets:diagnostics};
  let state=seed;
  const rand=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/2**32);
  const round=x=>Number(x.toFixed(4));
  const vector=p=>'Vector3('+p.map(round).join(',')+')';
  const nodes=[];
  function part(name,kind,pos,yaw=0,size=1,tint='ffffff',variation=Math.floor(rand()*1e8)){
    nodes.push('[node name="'+name+'" type="MeshInstance3D" parent="."]',
      'position = '+vector(pos),'rotation = '+vector([0,yaw*Math.PI/180,0]),'script = ExtResource("2")',
      'kind = "'+kind+'"','amount = '+size,'tone = "'+tint+'"','variation = '+variation);
  }
  part('Terrain','terrain',[0,0,0]);
  for(const place of houses){
    check(onLand(place.at,2),'House outside land '+place.id);
    const [x,z]=place.at;
    part('House_'+place.id,'house',[x,elevation(x,z),z],place.yaw,place.floors,place.color);
    if(place.roof)nodes.push('roof_style = "'+place.roof+'"');
    if(place.roofColor)nodes.push('roof_tint = "'+place.roofColor+'"');
    if(place.shutters)nodes.push('shutter_tint = "'+place.shutters+'"');
  }
  const [mx,mz]=input.mill;
  check(onLand(input.mill,2),'Mill outside land');
  part('Mill','mill',[mx,elevation(mx,mz),mz]);
  part('Rotor','rotor',[mx,elevation(mx,mz)+6.35,mz+2.45]);
  for(const stall of input.stalls){
    check(onLand(stall.at,1),'Stall outside land '+stall.id);
    part('Stall_'+stall.id,'market',[stall.at[0],elevation(...stall.at),stall.at[1]],stall.yaw,1,stall.color);
  }
  part('Beacon','tower',[beacon[0],elevation(...beacon),beacon[1]]);
  for(const pier of piers){
    check(onLand(pier.at,0),'Unanchored pier '+pier.id);
    part('Pier_'+pier.id,'pier',[pier.at[0],elevation(...pier.at),pier.at[1]],0,pier.length);
  }
  boats.forEach(([x,z,y],i)=>{
    check(x>profile(z)[0],'Boat on land '+i);
    part('Boat_'+i,'boat',[x,0,z],y,1,i%2?'fff0c5':'e7794a');
  });
  let planted=0;
  const woods=[];
  const detail=forest??input;
  if(detail.morphRoadDistance!==undefined)check(detail.treeProxy==='morph','morphRoadDistance requires treeProxy morph');
  const canopy=detail.canopy??{branches:7,droop:0.35,irregularity:0.7};
  if(forest){
    const report=populate(input,forest,{elevation,onLand,distance},warnings);
    diagnostics['forest.json']=json({...report,canopy});
    for(const tree of report.trees){
      part(tree.key,tree.species,[tree.at[0],tree.y,tree.at[1]],tree.yaw,tree.scale,tree.tint,tree.variation);
      nodes.push('branches = '+canopy.branches,'droop = '+canopy.droop,'irregularity = '+canopy.irregularity);
      if(tree.pinned) nodes.push('metadata/keep_resident = true');
    }
    planted=report.trees.length;
  } else for(let i=0;i<input.trees*16 && planted<input.trees;i++){
    const z=first+rand()*(last-first),edge=profile(z)[0],x=edge-1.5-rand()*Math.min(input.relief?150:48,edge-bank(z)-2);
    if(clearings.some(zone=>Math.hypot(x-zone.at[0],z-zone.at[1])<zone.radius)) continue;
    if(distance(x,z)<width/2+1.1 || Math.hypot(x-beacon[0],z-beacon[1])<4 ||
       [...houses,...input.stalls].some(h=>Math.hypot(x-h.at[0],z-h.at[1])<4) ||
       Math.hypot(x-mx,z-mz)<4 || piers.some(p=>Math.abs(x-p.at[0])<8 && Math.abs(z-p.at[1])<2) || woods.some(p=>Math.hypot(x-p[0],z-p[1])<1.9)) continue;
    if(z>10 && z<view[2]+1 && x>view[0]-4) continue;
    if(input.alpine){
      const y=elevation(x,z);
      const gradient=Math.hypot(elevation(x+0.5,z)-elevation(x-0.5,z),elevation(x,z+0.5)-elevation(x,z-0.5));
      if(y>input.alpine.treeline+2*Math.sin(z*1.27) || gradient>0.82) continue;
    }
    woods.push([x,z]);
    const zone=zones.find(v=>v.from<=z && z<v.to);
    const species=zone ? zone.species : rand()<0.6?'cypress':'pine';
    part('Grove_'+planted++,species,[x,elevation(x,z),z],rand()*360,
      round((0.65+rand()*0.72)*(zone?.scale??1)),zone?.leaves);
    if(input.canopy || input.treeProxy==='branch')nodes.push('branches = '+canopy.branches,'droop = '+canopy.droop,'irregularity = '+canopy.irregularity);
  }
  const config={...input,...(forest?{canopy,treeProxy:forest.treeProxy??'fitted',treeTransition:forest.treeTransition??5,treeBudget:forest.treeBudget??0,...(forest.proxyBudget?{proxyBudget:forest.proxyBudget}:{}),
    ...(forest.morphRoadDistance?{morphRoadDistance:forest.morphRoadDistance}:{})}:{}),west,zones,relief,clearings,heights,maxCut,maxFill,left,columns,planted,start:[spawn[0],elevation(...spawn)+0.3,spawn[1]]};
  if(input.stacks)config.stackBases=input.stacks.map(spec=>stackBase(seed,spec));
  if(input.headlands){
    Object.assign(config,shapeCliffs(config));
    diagnostics['survey_cliffs.gd']=template('survey_cliffs.gd');
  }
  const scene=['[gd_scene format=3]','[ext_resource type="Script" path="coast.gd" id="1"]',
    '[ext_resource type="Script" path="landmark.gd" id="2"]',
    '[ext_resource type="Shader" path="tide.gdshader" id="3"]',
    '[sub_resource type="ShaderMaterial" id="water"]','shader = ExtResource("3")',
    '[sub_resource type="PlaneMesh" id="sea"]','size = Vector2(14000,14000)',
    '[node name="Coast" type="Node3D"]','script = ExtResource("1")',
    ...(config.treeTransition ? ['tree_transition = '+config.treeTransition] : []),
    ...(config.treeProxy==='morph' ? ['morph_tree_proxies = true'] : []),
    ...(detail.morphRoadDistance ? ['morph_road_distance = '+detail.morphRoadDistance] : []),
    ...(detail.proxyBudget ? ['proxy_budget = '+detail.proxyBudget] : []),
    ...(config.treeProxy==='branch' ? ['branch_tree_proxies = true'] : []),
    ...(config.treeProxy==='hull' ? ['hull_tree_proxies = true'] : []),
    ...(config.treeProxy==='fitted' ? ['fit_tree_proxies = true'] : []),
    ...(detail.treeBudget ? ['tree_budget = '+detail.treeBudget] : []),
    ...(input.rock ? ['weathering = '+input.rock.weathering,'bed_height = '+input.rock.bedHeight,'moss = '+input.rock.moss] : []),
    '[node name="Sea" type="MeshInstance3D" parent="."]','mesh = SubResource("sea")','cast_shadow = 0','material_override = SubResource("water")',
    ...nodes,'[node name="View" type="Camera3D" parent="."]','position = '+vector(view),'fov = 54.0',''].join('\n');
  const recipe=json(config);
  const assets={...diagnostics,'coast.tscn':scene,'coast.json':recipe};
  assets['shore.json']=shoreField(config,recipe);
  assets['coast_header.json']=coastHeader(config,recipe);
  const shared=input.sharedRuntime;
  if(!shared) Object.assign(assets,coastRuntime());
  else {
    // Thin subclasses retain local resource paths and per-island script identity.
    if(!input.directRuntime) assets['coast.gd']='extends "'+shared+'/coast.gd"\n';
    assets['landmark.gd']='@tool\nextends "'+shared+'/landmark.gd"\n';
    assets['coast.tscn']=scene.replace('path="tide.gdshader"', 'path="'+shared+'/tide.gdshader"');
  }
  if(input.directRuntime){
    assets['coast.tscn']=assets['coast.tscn'].replace('path="coast.gd"', 'path="'+shared+'/coast.gd"');
    if(assets['survey_cliffs.gd']) assets['survey_cliffs.gd']=assets['survey_cliffs.gd'].replace('preload("coast.gd")','preload("'+shared+'/coast.gd")');
  }
  for(const file of districtFiles) assets[file]=template(file);
  if(shared){
    for(const file of ['bake_coast.gd','bands.gd','meadow.gd','survey_pair.gd']){
      assets[file]=assets[file].replace(/preload\("([^"]+)"\)/g,(call,name)=>
        runtimeFiles.includes(name) && name!=='landmark.gd' ? 'preload("'+shared+'/'+name+'")' : call);
    }
  }
  return {warnings,assets};
}

export const coast = plugin('world','coast',fields,createCoast);
const corridorFields={
  ...fields,zones:list(obj({from:num(-500,500),to:num(-500,500),ground:hex,leaves:hex,
    species:{type:'string',pattern:'^(pine|cypress|fir|broadleaf)$'},scale:num(0.35,3)}),1,64)
};
Object.assign(coast.operations,plugin('world','corridor',corridorFields,createCoast).operations);
const landscapeFields={
  ...corridorFields,
  west:list(xy,2,128),
  alpine:obj({treeline:num(0,200),snowline:num(1,250)}),
  grading:obj({slope:num(1,40),shoulder:num(2,40)}),
  relief:list(obj({id,at:xy,radii:list(num(2,300),2,2),lift:num(-60,80)}),0,64),
  clearings:list(obj({id,at:xy,radius:num(0.1,100)}),0,128)
};
Object.assign(coast.operations,plugin('world','landscape',landscapeFields,createCoast).operations);
Object.assign(coast.operations,plugin('world','woodland',{
  landscape:obj(landscapeFields),...forestFields,
},input=>createCoast(input.landscape,input)).operations);

coast.operations.woodland.input.properties.treeTransition=num(0,32);
coast.operations.woodland.input.properties.treeProxy={type:'string',pattern:'^(simple|fitted|morph|hull|branch)$'};
coast.operations.woodland.input.properties.morphRoadDistance=num(0.1,1000);
coast.operations.woodland.input.properties.proxyBudget=int(0,10000000);
coast.operations.woodland.input.properties.treeBudget=int(0,1000000);
coast.operations.woodland.input.properties.canopy=obj({
  branches:int(0,10),droop:num(0,1),irregularity:num(0,1)
});

// Optional with the same ranges as the Coast inspector. Keep authored values
// in coast.json so a change invalidates the district recipe digest.
for (const [name,op] of Object.entries(coast.operations)) {
  const recipe = name==='woodland' ? op.input.properties.landscape : op.input;
  recipe.properties.sharedRuntime = {type:'string',pattern:'^res://[A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)*$'};
  recipe.properties.directRuntime = {const:true};
  recipe.properties.daylight = daylight;
  recipe.properties.rock = obj({weathering:num(0,1),bedHeight:num(0.3,4),moss:num(0,1)});
}

// Generate cross sections after road grading. Both the local sea and the
// regional ocean use their exact zero-height rim, including protected gaps.
function shapeCliffs(config){
  const {shore,headlands,heights,piers,boats,seed}=config;
  const first=shore[0][0],last=shore.at(-1)[0];
  const sorted=[...headlands].sort((a,b)=>a.from-b.from);
  unique(sorted.map(s=>s.id.toLowerCase()),'headland');
  let end=first;
  for(const s of sorted){
    check(s.from>=end && s.to<=last && s.to-s.from>=6,'Overlapping, short or outside headland '+s.id);
    end=s.to;
  }
  const smooth=x=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t)};
  const phase=(seed%997)*0.19;
  const waterline=[], ledges=[];
  let i=1;
  for(let row=0;row<heights.length;row++){
    const z=Math.min(last,first+row);
    while(z>shore[i][0] && i<shore.length-1)i++;
    const [za,xa]=shore[i-1],[zb,xb]=shore[i];
    const x=xa+(xb-xa)*(z-za)/(zb-za);
    const h=heights[row][0];
    check(h>0,'Submerged cliff rim at z='+z);
    const s=sorted.find(span=>span.from<=z && z<span.to);
    const t=z+phase;
    const ribs=0.5+0.26*Math.sin(t*0.27)+0.16*Math.sin(t*0.74)+0.08*Math.cos(t*1.78);
    const lip=0.5+0.26*Math.cos(t*0.46)+0.24*Math.sin(t*1.21);
    const taper=s?smooth(Math.min(z-s.from,s.to-z)/Math.min(9,(s.to-s.from)*0.4)):0;
    let width=s?Math.min(s.reach,h*1.15)*taper*(0.25+0.75*ribs):0;
    for(const {at} of piers) width*=smooth((Math.abs(at[1]-z)-3)/4);
    for(const [,bz] of boats) width*=smooth((Math.abs(bz-z)-4)/4);
    const shelf=(s?.terrace??0)*taper;
    const k=0.36+0.21*lip;
    const section=[
      [0.08+0.14*lip,0.84+0.09*ribs],
      [0.28+0.09*lip,k+0.12],
      [0.43+0.26*shelf,k-0.13+0.12*shelf],
      [0.76+0.12*lip,0.11+0.08*ribs]
    ];
    ledges.push(section.map(([dx,y])=>[x+width*dx,h*y]));
    waterline.push([z,x+width]);
  }
  return {waterline,ledges};
}
for(const recipe of [coast.operations.landscape.input,coast.operations.woodland.input.properties.landscape]){
  recipe.properties.grading.properties.maxCut=num(0,500);
  recipe.properties.grading.properties.maxFill=num(0,500);
  recipe.properties.landforms=list(obj({id,path:list(xy,2,128),
    section:list(list(num(-80,160),2,2),2,32)}),0,32);
  recipe.properties.stackCollision=obj({layer:int(1,32),depth:num(0.3,100),freeboard:num(0.55,5)});
  recipe.properties.stacks=list(stack,0,64);
  recipe.properties.reef=reef;
  recipe.properties.pads=pads;
  recipe.properties.headlands=list(obj({id,from:num(-500,500),to:num(-500,500),reach:num(0.5,32),terrace:num(0,1)}),1,64);
}


// Enable the same canopy bake controls on the existing landscape scatter.
// Keep the nested woodland schema separate from its stand-level controls.
const landscape = coast.operations.landscape.input;
landscape.properties = {...landscape.properties};
for(const key of ['treeTransition','treeProxy','morphRoadDistance','proxyBudget','treeBudget','canopy'])
  landscape.properties[key]=coast.operations.woodland.input.properties[key];
Object.assign(coast.operations,reefTool.operations);

Object.assign(coast.operations,plugin('world','frontage',{
  landscape:{...landscape,properties:{...landscape.properties}},frontage
},({landscape,frontage})=>createCoast({...landscape,frontage},null,true)).operations);
landscape.properties.frontage=frontage;
coast.operations.woodland.input.properties.landscape.properties.frontage=frontage;
