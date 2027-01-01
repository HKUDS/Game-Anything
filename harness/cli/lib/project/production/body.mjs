// Y up, right-handed, metres. A bone's local rest direction is expressed in
// the bind pose. Twist about the tracked segment is not observable.
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
export const humanoid=[
  ['Spine','hips','spine','root',[0,1,0]],
  ['Chest','spine','neck','Spine',[0,1,0]],
  ['Neck','neck','head','Chest',[0,1,0]],
  ...['left','right'].flatMap((s,i)=>{
    const n=i?'Right':'Left',arm=[i?-1:1,0,0],leg=[0,-1,0];
    return [
      [n+'UpperArm',s+'Arm',s+'Elbow','Chest',arm],
      [n+'LowerArm',s+'Elbow',s+'Hand',n+'UpperArm',arm],
      [n+'UpperLeg',s+'Hip',s+'Knee','root',leg],
      [n+'LowerLeg',s+'Knee',s+'Foot',n+'UpperLeg',leg]
    ];
  })
].map(([name,from,to,parent,axis])=>({name,from,to,parent,axis}));

const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
const unit=a=>{
  const n=Math.hypot(...a);
  if(!Number.isFinite(n)||n<1e-6)throw Error('Collapsed direction');
  return a.map(x=>x/n);
};
const mul=([x,y,z,w],[a,b,c,d])=>[w*a+x*d+y*c-z*b,w*b+y*d+z*a-x*c,w*c+z*d+x*b-y*a,w*d-x*a-y*b-z*c];
const inverse=([a,b,c,d])=>[-a,-b,-c,d];
const rotate=(q,p)=>mul(mul(q,[...p,0]),inverse(q)).slice(0,3);
const safe=name=>typeof name==='string'&&/^[A-Za-z][A-Za-z0-9_-]*$/.test(name);
function swing(a,b){
  const c=dot(a,b);
  if(c<-.999999)return [...unit(cross(a,Math.abs(a[0])<.8?[1,0,0]:[0,1,0])),0];
  return unit([...cross(a,b),1+c]);
}
export function body({fps,frames},rig=humanoid){
  if(!Number.isFinite(fps)||fps<1||fps>120||!Array.isArray(frames)||frames.length<3||frames.length>18000)
    throw Error('Invalid frame count or rate');
  if(!Array.isArray(rig)||!rig.length||rig.length>128)throw Error('Invalid mapping');
  const names=new Set(['root']),joints=new Set();
  const vec=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
  for(const b of rig){
    if(!safe(b.name)||!safe(b.from)||!safe(b.to)||!names.has(b.parent)||names.has(b.name)||!vec(b.axis))
      throw Error('Invalid mapped bone '+b.name);
    names.add(b.name);joints.add(b.from);joints.add(b.to);
  }
  const shapes=Object.keys(frames[0].face??{});
  if(shapes.length>128||shapes.some(k=>!safe(k)))throw Error('Invalid expression names');
  const previous=new Map();
  const takes=frames.map(({points,face={}},i)=>{
    if(!points||Object.keys(face).length!==shapes.length)throw Error('Missing channels at '+i);
    const neighbors=frames.slice(Math.max(0,i-1),i+2);
    const pose=new Map();
    for(const j of joints){
      if(!vec(points[j]))throw Error('Tracking lost: '+j+' at '+i);
      pose.set(j,neighbors.length===3?points[j].map((x,k)=>{
        const values=neighbors.map(f=>f.points?.[j]?.[k]);
        return values.sort((a,b)=>a-b)[1];
      }):points[j]);
    }
    const bones={},weights={},world=new Map([['root',[0,0,0,1]]]);
    for(const {name,from,to,parent,axis} of rig){
      const target=unit(pose.get(to).map((v,k)=>v-pose.get(from)[k]));
      const base=world.get(parent);
      let q=swing(unit(axis),rotate(inverse(base),target));
      if(previous.has(name)&&dot(q,previous.get(name))<0)q=q.map(v=>-v);
      previous.set(name,q);
      world.set(name,unit(mul(base,q)));
      bones[name]=q;
    }
    for(const key of shapes){
      if(!Number.isFinite(face[key]))throw Error('Missing expression '+key);
      const values=neighbors.map(f=>f.face?.[key]);
      const value=values.length===3?values.sort((a,b)=>a-b)[1]:face[key];
      weights[key]=Math.max(0,Math.min(1,value));
    }
    return {time:i/fps,bones,face:weights};
  });
  return {fps,rig,frames:takes};
}
if(process.argv[1]&&pathToFileURL(fs.realpathSync(process.argv[1])).href===import.meta.url){
  const [src,dest,mapping]=process.argv.slice(2);
  const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
  const data=body(read(src),mapping?read(mapping):humanoid);
  fs.writeFileSync(dest,JSON.stringify(data),{flag:'wx'});
  console.log({frames:data.frames.length,bones:data.rig.length,shapes:Object.keys(data.frames[0].face)});
}
