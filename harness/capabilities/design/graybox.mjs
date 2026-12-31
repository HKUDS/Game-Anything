import {studio,id,int,obj,list,str,check,json,template,unique,digest} from '../../cli/lib/project/production/common.mjs';
import {navigate} from '../../cli/lib/project/production/navigate.mjs';

const point=list(int(0,126),2,2),tile={...str,pattern:'^[.#]$'};
const fields={
  seed:int(),width:int(5,127),height:int(5,127),start:point,exit:point,
  rooms:list(obj({at:point,size:list(int(1,125),2,2)}),0,100),
  edits:list(obj({at:point,expected:tile,value:tile})),
  objects:list(obj({id,kind:id,at:point,yaw:int(0,359)}),0,1000),
  routes:list(obj({player:id,steps:list(point,1,10000)}),0,100)
};
function generate({width:w,height:h,seed,rooms,edits,objects}){
  check(w%2&&h%2,'Expected odd dimensions');
  const grid=Array.from({length:h},()=>Array(w).fill('#'));
  const inside=([x,y])=>x>0&&y>0&&x<w-1&&y<h-1;
  const stack=[[1,1]];
  grid[1][1]='.';
  while(stack.length){
    const [x,y]=stack.at(-1);
    const options=[[x+2,y],[x-2,y],[x,y+2],[x,y-2]].filter(p=>inside(p)&&grid[p[1]][p[0]]==='#');
    if(!options.length){stack.pop();continue;}
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const [u,v]=options[Math.floor(seed/4294967296*options.length)];
    grid[(y+v)/2][(x+u)/2]=grid[v][u]='.';
    stack.push([u,v]);
  }
  for(const {at:[x,y],size:[a,b]} of rooms){
    check(inside([x,y])&&inside([x+a-1,y+b-1]),'Room outside bounds');
    for(let i=y;i<y+b;i++)grid[i].fill('.',x,x+a);
  }
  for(const {at:[x,y],expected,value} of edits){
    check(inside([x,y])&&grid[y][x]===expected,'Stale cell '+[x,y]);
    grid[y][x]=value;
  }
  unique(objects.map(o=>o.id),'placement');
  for(const o of objects)check(grid[o.at[1]]?.[o.at[0]]==='.', 'Conflict with hand placement '+o.id);
  return grid.map(r=>r.join(''));
}

// Static bodies give a playable collision mesh. Manual anchors stay separate from generated walls.
function scene({tiles,objects,start,exit}){
  const lines=['[gd_scene format=3]','[sub_resource type="BoxMesh" id="Box"]',
    '[sub_resource type="BoxShape3D" id="Shape"]','[node name="Layout" type="Node3D"]'];
  function block(name,x,h,z,w,d){
    lines.push('[node name="'+name+'" type="StaticBody3D" parent="."]',
      'position = Vector3('+[x,h/2,z]+')','scale = Vector3('+[w,Math.abs(h),d]+')',
      '[node name="Mesh" type="MeshInstance3D" parent="'+name+'"]','mesh = SubResource("Box")',
      '[node name="Collider" type="CollisionShape3D" parent="'+name+'"]','shape = SubResource("Shape")');
  }
  block('Floor',(tiles[0].length-1)/2,-0.2,(tiles.length-1)/2,tiles[0].length,tiles.length);
  tiles.forEach((row,z)=>{
    for(const {index,0:run} of row.matchAll(/#+/g))block('Wall_'+z+'_'+index,index+(run.length-1)/2,2,z,run.length,1);
  });
  for(const {id,kind,at:[x,z],yaw} of [...objects,{id:'Start',kind:'spawn',at:start,yaw:0},{id:'Exit',kind:'goal',at:exit,yaw:0}])
    lines.push('[node name="Anchor_'+id+'" type="Marker3D" parent="."]','position = Vector3('+[x,0,z]+')',
      'rotation = Vector3(0,'+yaw*Math.PI/180+',0)','metadata/kind = "'+kind+'"');
  return lines.join('\n\n')+'\n';
}

export const graybox=studio('graybox','world','build',fields,input=>{
  const {start,exit,objects,routes}=input;
  unique(['Start','Exit',...objects.map(o=>o.id)],'anchor');
  unique(routes.map(r=>r.player),'player');
  check(String(start)!==String(exit),'Identical endpoints');
  const tiles=generate(input),layout={tiles,start,exit,objects};
  const {shortest,reachable}=navigate(layout);
  const runs=routes.map(({player,steps})=>{
    const {path,visits,finished}=navigate(layout,steps);
    return {player,path,visits,finished,detour:finished?path.length-shortest.length:null};
  });
  return {assets:{'layout.json':json(layout),'editable.json':json(input),
    'routes.json':json({layout:digest(layout),shortest,reachable,runs}),
    'layout.tscn':scene(layout),'navigate.mjs':template('navigate.mjs')+'\nexport const layout='+JSON.stringify(layout)+';\n'},
    warnings:reachable<tiles.join('').split('.').length-1?['Some cells are isolated']:[]};
});
