import {check,digest,id,int,list,num,obj,unique} from './common.mjs';

const hex={type:'string',pattern:'^[0-9a-fA-F]{6}$'};
export const facade={roof:{type:'string',pattern:'^(gable|hip|terrace)$'},roofColor:hex,shutters:hex};
export const frontage=obj({
  rows:list(obj({id,from:num(0,4096),to:num(0,4096),side:{type:'string',pattern:'^(left|right)$'},
    setback:num(0,25),gap:num(0,25),limit:int(1,200),minimum:int(0,200),maxRelief:num(0,6),
    styles:list(obj({floors:int(1,5),color:hex,...facade}),1,32)}),1,32)
});

frontage.properties.rows.items.properties.padDepth=num(0.01,4);
export const pads=list(obj({id,depth:num(0.01,4)}),0,200);

// The widest overhang is the striped awning (2.16 x 3.515 m from centre).
const envelope=4.2, apron=5.6;
const round=v=>Number(v.toFixed(4));
const dist=([x,z],[a,b])=>Math.hypot(x-a,z-b);

function protection({spawn,beacon,mill,stalls,clearings}) {
  return [[spawn,1.5],[beacon,3],[mill,5],...stalls.map(s=>[s.at,2.5]),...clearings.map(c=>[c.at,c.radius])];
}

function pierConflict([x,z],radius,piers) {
  return piers.some(p=>Math.hypot(Math.max(p.at[0]-x,0,x-p.at[0]-p.length),z-p.at[1])<radius+1.5);
}

function inland(input,onLand){
  const {shore,west}=input;
  const banks=[shore,west].map(knots=>knots.map(([z,x])=>[x,z]));
  function nearBank([x,z],bank,radius) {
    for(let i=1;i<bank.length;i++){
      const [a,b]=bank[i-1],dx=bank[i][0]-a,dz=bank[i][1]-b;
      const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)));
      if(Math.hypot(x-a-dx*t,z-b-dz*t)<=radius)return true;
    }
    return false;
  }
  return (at,r)=>onLand(at,0) && at[1]-r>shore[0][0] && at[1]+r<shore.at(-1)[0] &&
    !banks.some(bank=>nearBank(at,bank,r));
}

// Smooth the graded height grid itself so visuals, LODs and collision share one surface.
export function buildingPads(input,grid){
  const {heights,profile,bank,distance,elevation,onLand}=grid;
  const dry=inland(input,onLand);
  function patch([x,z],depth,yaw){
    const y=elevation(x,z), edits=[];
    const first=input.shore[0][0],last=input.shore.at(-1)[0];
    const start=Math.max(0,Math.floor(z-first-apron));
    let peak=0;
    for(let i=start;i<heights.length && first+i<=z+apron+1;i++){
      const v=Math.min(last,first+i),row=heights[i],edge=profile(v)[0];
      const step=(edge-bank(v))/(row.length-1);
      for(let j=Math.max(1,Math.floor((edge-x-apron)/step));j<row.length-1;j++){
        const u=edge-step*j;
        if(u<x-apron)break;
        const d=Math.hypot(u-x,v-z);
        if(d>=apron || distance(u,v)<=input.width/2+1.45)continue;
        const t=Math.max(0,(d-4.35)/(apron-4.35));
        const h=Number((row[j]+(y-row[j])*(1-t*t*(3-2*t))).toFixed(5));
        peak=Math.max(peak,Math.abs(h-row[j]));
        if(peak>depth)return null;
        edits.push([i,j,h,row[j]]);
      }
    }
    // On strongly skewed coastal cells a corner can be supported by a
    // triangle extending beyond the apron. Check the actual interpolation.
    const angle=yaw*Math.PI/180,s=Math.sin(angle),c=Math.cos(angle);
    const error=(u,v)=>Math.abs(elevation(x+c*u+s*v,z-s*u+c*v)-y);
    let worst=0;
    try {
      for(const [i,j,h] of edits)heights[i][j]=h;
      for(let j=-5;j<=5;j++)for(let k=-5;k<=5;k++)
        worst=Math.max(worst,error(2.59*j/5,2.24*k/5));
      worst=Math.max(worst,error(0,3.05));
    } finally {
      for(const [i,j,,old] of edits)heights[i][j]=old;
    }
    return worst<=0.015?{edits,peak}:null;
  }
  function apply(plots){
    unique(plots.map(p=>p.id.toLowerCase()),'building pad');
    const report=[];
    const protectedAreas=protection(input);
    const reserved=new Set(plots.map(p=>p.id));
    for(const {id,depth} of plots){
      const house=input.houses.find(h=>h.id===id);
      check(house,'Missing pad house '+id);
      const at=house.at;
      check(dry(at,apron) && distance(...at)>=apron+input.width/2,'Move pad away from road or shore '+id);
      check(!protectedAreas.some(([p,r])=>dist(at,p)<apron+r) && !pierConflict(at,apron,input.piers),
        'Pad overlaps a protected area at '+id);
      check(input.houses.every(h=>h===house || dist(h.at,at)>=apron+(reserved.has(h.id)?apron:envelope)),
        'Overlapping house pads at '+id);
      const pad=patch(at,depth,house.yaw);
      check(pad,'Pad exceeds depth or lacks level support for '+id+'. Move the house to gentler ground.');
      for(const [i,j,h] of pad.edits)heights[i][j]=h;
      report.push({id,peak:pad.peak,vertices:pad.edits.length});
    }
    return report;
  }
  return {patch,apply,dry};
}

export function planFrontage(input,spec,{elevation,distance},{patch,dry}) {
  const {road,width,seed,houses,piers,stalls}=input;
  unique(spec.rows.map(r=>r.id.toLowerCase()),'frontage row');
  const places=[...houses,...piers,...stalls];
  const ids=new Set(places.map(p=>p.id.toLowerCase()));
  const pads=[...(input.pads??[])];
  const obstacles=protection(input);
  for(const house of houses)obstacles.push([house.at,pads.some(p=>p.id===house.id)?apron:envelope]);
  let length=0;
  const path=road.slice(1).map(([x,z],i)=>{
    const [a,b]=road[i],dx=x-a,dz=z-b,d=Math.hypot(dx,dz),start=length;
    length+=d;
    return {a,b,start,end:length,ux:dx/d,uz:dz/d};
  });
  const report={roadLength:length,rows:[],lots:[]};
  const additions=[];
  for(const row of spec.rows.slice().sort((a,b)=>a.id<b.id?-1:1)){
    check(row.id.length<=57 && row.from<row.to && row.to<=length,
      'Use a row ID up to 57 characters and stations within 0..'+length+' m for '+row.id);
    check(row.minimum<=row.limit,'Minimum exceeds limit for '+row.id);
    const radius=row.padDepth?apron:envelope;
    const result={id:row.id,placed:0,rejected:{}};
    report.rows.push(result);
    function skip(reason){result.rejected[reason]=(result.rejected[reason]??0)+1;}
    // Fixed metre stations keep keys and styles stable when another parcel is edited.
    for(let i=0;row.from+i<=row.to && result.placed<row.limit;i++){
      const station=row.from+i;
      const key=row.id+'_'+i;
      const edge=path.find(e=>e.end>=station);
      const side=row.side==='right'?1:-1;
      // XZ is viewed from above. Facing +Z, the right side points toward -X.
      const nx=-side*edge.uz,nz=side*edge.ux;
      const offset=width/2+radius+row.setback+0.001;
      const at=[round(edge.a+edge.ux*(station-edge.start)+nx*offset),
        round(edge.b+edge.uz*(station-edge.start)+nz*offset)];
      const [x,z]=at;
      if(ids.has(key.toLowerCase())){skip('reservedId');continue;}
      if(!dry(at,radius)){skip('shore');continue;}
      if(obstacles.some(([p,r,gap=0])=>dist(at,p)<radius+r+Math.max(row.gap,gap)) ||
        pierConflict(at,radius,piers)){
        skip('occupied');continue;
      }
      const roadGap=distance(x,z)-width/2-envelope;
      if(roadGap<row.setback+radius-envelope){skip('road');continue;}
      const yaw=round(Math.atan2(-nx,-nz)*180/Math.PI);
      const angle=yaw*Math.PI/180,s=Math.sin(angle),c=Math.cos(angle);
      const height=(u,v)=>elevation(x+c*u+s*v,z-s*u+c*v);
      const y=height(0,0);
      let low=y,high=y;
      for(let j=-5;j<=5;j++)for(let k=-5;k<=5;k++){
        const h=height(2.6*j/5,2.25*k/5);
        low=Math.min(low,h);
        high=Math.max(high,h);
      }
      if(high-low>row.maxRelief || (!row.padDepth && (high-y>0.85 || y-low>1.85))){skip('relief');continue;}
      const step=height(0,3.05)-y;
      if(row.padDepth){
        if(!patch(at,row.padDepth,yaw)){skip('earthwork');continue;}
        pads.push({id:key,depth:row.padDepth});
      }else if(step < -0.45 || step>0.18){skip('entrance');continue;}
      check(houses.length+additions.length<200,'Reduce frontage limits to keep at most 200 houses');
      const style=parseInt(digest(seed+'/frontage/'+key).slice(0,8),16)%row.styles.length;
      additions.push({id:key,at,yaw,...row.styles[style]});
      report.lots.push({id:key,row:row.id,station,roadGap,originalStep:step,low,high,y});
      obstacles.push([at,radius,row.gap]);
      ids.add(key.toLowerCase());
      result.placed++;
    }
    check(result.placed>=row.minimum,'Frontage '+row.id+' placed '+result.placed+' of minimum '+row.minimum+
      '. Rejections '+JSON.stringify(result.rejected)+'. Extend the row or move it to gentler ground.');
  }
  return {houses:[...houses,...additions],pads,report};
}
