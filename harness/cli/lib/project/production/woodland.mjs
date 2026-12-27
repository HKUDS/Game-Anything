import { check, unique, list, obj, num, int, id, digest } from './common.mjs';

const point = list(num(-500,500),2,2);
const species = {type:'string',pattern:'^(pine|fir|broadleaf|cypress)$'};
const tint = {type:'string',pattern:'^[0-9a-fA-F]{6}$'};
const canopy = {species,tint};
export const forestFields = {
  stands:list(obj({
    id,polygon:list(point,3,64),perHectare:num(0,2500),spacing:num(1,30),
    elevations:list(num(-60,200),2,2),slope:num(0,70),patchSize:num(1,80),
    mix:list(obj({...canopy,weight:num(0.01,100),scale:list(num(0.25,3),2,2)}),1,12),
  }),1,64),
  pinned:list(obj({id,at:point,...canopy,scale:num(0.25,3),yaw:num(0,360),variation:int()}),0,600),
};

function region(stand) {
  const points=stand.polygon;
  unique(points.map(p=>p.join(',')),'polygon vertex in '+stand.id);
  const edges=points.map((p,i)=>[p,points[(i+1)%points.length]]);
  const cross=([x,z],[u,v],[a,b])=>(u-x)*(b-z)-(v-z)*(a-x);
  const overlap=(a,b,c,d)=>Math.max(a,b)>=Math.min(c,d) && Math.min(a,b)<=Math.max(c,d);
  for (let i=0;i<edges.length;i++) {
    const [a,b]=edges[i];
    for (let j=i+2;j<edges.length;j++) {
      if(i===0 && j===edges.length-1) continue;
      const [c,d]=edges[j];
      const intersect=overlap(a[0],b[0],c[0],d[0]) && overlap(a[1],b[1],c[1],d[1]) &&
        cross(a,b,c)*cross(a,b,d)<=0 && cross(c,d,a)*cross(c,d,b)<=0;
      check(!intersect,'Crossing polygon edges '+i+' and '+j+' in '+stand.id);
    }
  }
  const area=Math.abs(edges.reduce((sum,[a,b])=>sum+cross([0,0],a,b),0))/2;
  check(area>0,'Empty stand '+stand.id);
  const contains=(x,z)=>edges.reduce((inside,[[a,b],[c,d]])=>
    (b>z)!==(d>z) && x<(c-a)*(z-b)/(d-b)+a ? !inside : inside,false);
  const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
  return {area,contains,x0:Math.min(...xs),x1:Math.max(...xs),z0:Math.min(...zs),z1:Math.max(...zs)};
}

function randomStream(seed,id) {
  let value=Number.parseInt(digest([seed,id]).slice(0,8),16);
  return ()=>((value=(Math.imul(1664525,value)+1013904223)>>>0)/2**32);
}

export function populate(input, layers, surface, warnings) {
  const {elevation,onLand,distance}=surface;
  const {pinned,stands}=layers;
  unique(stands.map(s=>s.id.toLowerCase()),'stand');
  unique(pinned.map(p=>p.id.toLowerCase()),'pinned tree');
  const plots=stands.map(stand=>{
    const mask=region(stand);
    check(stand.elevations[0]<=stand.elevations[1],'Reversed elevations in '+stand.id);
    for(const item of stand.mix) check(item.scale[0]<=item.scale[1],'Reversed scale in '+stand.id);
    return {stand,mask,target:Math.round(mask.area*stand.perHectare/10000)};
  });
  const requested=plots.reduce((n,p)=>n+p.target,pinned.length);
  check(requested<=input.trees,'Woodland requests '+requested+' trees above budget '+input.trees);
  const report={requested,stands:[],trees:[]};
  const round=x=>Number(x.toFixed(4));
  const structures=[input.beacon,input.mill,...input.houses.map(h=>h.at),...input.stalls.map(h=>h.at)];
  const blocked=(x,z,spacing)=>{
    if(!onLand([x,z],0.6)) return 'shore';
    if(distance(x,z)<input.width/2+1.1) return 'road';
    if(structures.some(([u,v])=>Math.hypot(x-u,z-v)<4) ||
      input.piers.some(p=>Math.abs(x-p.at[0])<8 && Math.abs(z-p.at[1])<2)) return 'building';
    if(report.trees.some(t=>Math.hypot(x-t.at[0],z-t.at[1])<Math.max(spacing,t.spacing))) return 'spacing';
  };
  for(const pin of pinned) {
    const reason=blocked(...pin.at,1);
    check(!reason,'Pinned tree '+pin.id+' conflicts with '+reason);
    report.trees.push({...pin,key:'Grove_Pinned_'+pin.id,y:round(elevation(...pin.at)),spacing:1,pinned:true});
  }
  for(const {stand,mask,target} of plots) {
    const rng=randomStream(input.seed,stand.id);
    const total=stand.mix.reduce((sum,m)=>sum+m.weight,0);
    const row={id:stand.id,area:mask.area,target,placed:0,rejected:{}};
    report.stands.push(row);
    const reject=key=>row.rejected[key]=(row.rejected[key]??0)+1;
    // Fixed random draw count per candidate keeps surviving IDs and their appearance stable.
    const phase=rng()*Math.PI*2;
    for(let i=0;i<target*48 && row.placed<target;i++) {
      const x=round(mask.x0+(mask.x1-mask.x0)*rng()),z=round(mask.z0+(mask.z1-mask.z0)*rng());
      const density=rng(),pick=rng()*total,size=rng(),yaw=round(360*rng()),variation=Math.floor(rng()*1e8);
      if(!mask.contains(x,z)){ reject('polygon'); continue; }
      if(input.clearings.some(c=>Math.hypot(x-c.at[0],z-c.at[1])<c.radius)){ reject('clearing'); continue; }
      const patch=0.55+0.25*Math.sin(x*3/stand.patchSize+phase)+0.2*Math.cos((z*4+x)/stand.patchSize-phase);
      if(density>patch){ reject('patch'); continue; }
      const reason=blocked(x,z,stand.spacing);
      if(reason){ reject(reason); continue; }
      const y=elevation(x,z);
      if(y<stand.elevations[0] || y>Math.min(input.alpine.treeline,stand.elevations[1])){ reject('elevation'); continue; }
      const slope=Math.atan(Math.hypot(elevation(x+0.5,z)-elevation(x-0.5,z),
        elevation(x,z+0.5)-elevation(x,z-0.5)))*180/Math.PI;
      if(slope>stand.slope){ reject('slope'); continue; }
      let sum=0;
      const chosen=stand.mix.find(m=>(sum+=m.weight)>pick);
      report.trees.push({key:'Grove_Stand_'+stand.id+'_'+i,stand:stand.id,at:[x,z],y:round(y),slope:round(slope),
        species:chosen.species,tint:chosen.tint,scale:round(chosen.scale[0]+size*(chosen.scale[1]-chosen.scale[0])),
        yaw,variation,spacing:stand.spacing,pinned:false});
      row.placed++;
    }
    if(row.placed<target) warnings.push(stand.id+' placed '+row.placed+' of '+target+'. Inspect forest.json rejection counts.');
  }
  return report;
}
