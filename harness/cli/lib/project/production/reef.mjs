import {check,digest,id,int,json,list,num,obj,plugin,unique} from './common.mjs';

const point = list(num(-500,500),2,2);
const color = {type:'string',pattern:'^[0-9a-fA-F]{6}$'};
export const stack = obj({id,at:point,radius:num(1,50),height:num(1,100),beds:int(1,12),crown:num(0.1,0.9),color});
stack.properties.fracture=num(0,1);
export const reef = obj({
  groups:list(obj({id,count:int(2,64),spine:list(obj({at:point,radius:num(1,50),height:num(1,100)}),2,64),
    spread:num(0,100),beds:int(1,12),crown:num(0.1,0.9),colors:list(color,1,16)}),1,32),
  channels:list(obj({id,path:list(point,2,64),halfWidth:num(0.1,100)}),0,32),
  pinned:list(stack,0,64),gap:num(0,100),triangleBudget:int(1,1000000)
});

function segments(points,label) {
  let total=0;
  return points.slice(1).map(([x,z],i)=>{
    const [a,b]=points[i], dx=x-a, dz=z-b, length=Math.hypot(dx,dz);
    check(length>0.001,'Repeated point on '+label+' at '+(i+1));
    const start=total;
    total+=length;
    return {a,b,ux:dx/length,uz:dz/length,start,length,end:total,i};
  });
}

// Measure the clearance of the entire bounding disk, including corners and end caps.
function clearance({at:[x,z],radius},lane) {
  let best=Infinity;
  for(const {a,b,ux,uz,length} of lane.segments){
    const t=Math.min(length,Math.max(0,(x-a)*ux+(z-b)*uz));
    best=Math.min(best,Math.hypot(x-a-t*ux,z-b-t*uz));
  }
  return best-radius-lane.halfWidth;
}

export function buildReef({seed,northEdge,reef:spec}) {
  const {groups,pinned,channels,gap,triangleBudget}=spec;
  unique(groups.map(g=>g.id.toLowerCase()),'reef group');
  unique(channels.map(g=>g.id.toLowerCase()),'reef channel');
  unique(pinned.map(s=>s.id.toLowerCase()),'pinned stack');
  const lanes=channels.map(c=>{
    check(c.path.every(([,z])=>z+c.halfWidth<northEdge),'Keep channel beyond the north edge '+c.id);
    return {...c,segments:segments(c.path,c.id)};
  });
  const stacks=[], sources=[], locks=new Set(pinned.map(s=>s.id));
  const sorted=groups.slice().sort((a,b)=>a.id<b.id?-1:1);
  const round=x=>Number(x.toFixed(4));
  function conflict(s){
    const [x,z]=s.at;
    if(Math.abs(x)>500 || Math.abs(z)>500 || z+s.radius>=northEdge)return 'north edge or coordinate limit';
    for(const lane of lanes)if(clearance(s,lane)<=0)return 'channel '+lane.id;
    for(const other of stacks){
      if(Math.hypot(x-other.at[0],z-other.at[1])<=s.radius+other.radius+gap)return 'stack '+other.id;
    }
    return '';
  }
  for(const s of pinned){
    const issue=conflict(s);
    check(!issue,'Pinned stack '+s.id+' conflicts with '+issue);
    stacks.push(s);
    sources.push({id:s.id,pinned:true});
  }
  for(const group of sorted){
    const path=segments(group.spine.map(p=>p.at),group.id);
    const length=path.at(-1).end;
    for(let i=0;i<group.count;i++){
      const key=group.id+'_'+(i+1);
      check(key.length<=64,'Shorten reef group ID '+group.id);
      if(locks.has(key))continue;
      check(stacks.length<64,'Reduce the reef to 64 stacks including pins');
      let state=parseInt(digest(seed+'/reef/'+key).slice(0,8),16);
      const random=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/2**32);
      const station=length*(i/(group.count-1));
      const edge=path.find(e=>e.end>=station);
      const t=(station-edge.start)/edge.length;
      const interpolate=field=>group.spine[edge.i][field]*(1-t)+group.spine[edge.i+1][field]*t;
      const s={id:key,at:[],radius:round(Math.max(1,interpolate('radius')*(0.82+0.18*random()))),
        height:round(Math.max(1,interpolate('height')*(0.72+0.28*random()))),beds:group.beds,
        crown:group.crown,fracture:1,color:group.colors[Math.floor(random()*group.colors.length)]};
      let issue='';
      // Keep the station fixed. Search only inside the authored lateral strip.
      for(let k=0;k<20;k++){
        const offset=group.spread*(k===19?0:k===18?1:k===17?-1:2*random()-1);
        s.at=[round(edge.a+t*edge.length*edge.ux-offset*edge.uz),
          round(edge.b+t*edge.length*edge.uz+offset*edge.ux)];
        issue=conflict(s);
        if(!issue)break;
      }
      check(!issue,'Cannot place '+key+' near '+round(station)+' m, conflict with '+issue+'. Move or widen the spine, reduce count or pin this ID.');
      stacks.push(s);
      sources.push({id:key,group:group.id,station:round(station)});
    }
  }
  unique(stacks.map(s=>s.id.toLowerCase()),'stack');
  // sea_stack emits a 13-sided skirt, two quad strips per bed and a top fan.
  const triangles=stacks.reduce((sum,s)=>sum+13*(3+4*s.beds),0);
  check(triangles<=triangleBudget,'Reef exceeds triangleBudget: '+triangles+' > '+triangleBudget+'. Reduce beds or count.');
  const report={triangles,triangleBudget,sources,channels:lanes.map(lane=>{
    const gaps=stacks.map(s=>clearance(s,lane));
    const margin=Math.min(...gaps);
    return {id:lane.id,marginMeters:margin,nearest:stacks[gaps.indexOf(margin)].id};
  })};
  return {stacks,assets:{'stacks.json':json(stacks),'reef-report.json':json(report)}};
}

export const reefTool=plugin('world','reef',{seed:int(),northEdge:num(-500,500),reef},buildReef);
