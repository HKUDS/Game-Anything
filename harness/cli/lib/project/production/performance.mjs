// Local coordinates: metres, +Y up. Quaternions use XYZW, relative to bind.
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {body} from './body.mjs';

export const faceKeys=`browDownLeft browDownRight browInnerUp browOuterUpLeft browOuterUpRight
cheekPuff cheekSquintLeft cheekSquintRight eyeBlinkLeft eyeBlinkRight eyeLookDownLeft eyeLookDownRight
eyeLookInLeft eyeLookInRight eyeLookOutLeft eyeLookOutRight eyeLookUpLeft eyeLookUpRight eyeSquintLeft
eyeSquintRight eyeWideLeft eyeWideRight jawForward jawLeft jawOpen jawRight mouthClose mouthDimpleLeft
mouthDimpleRight mouthFrownLeft mouthFrownRight mouthFunnel mouthLeft mouthLowerDownLeft mouthLowerDownRight
mouthPressLeft mouthPressRight mouthPucker mouthRight mouthRollLower mouthRollUpper mouthShrugLower
mouthShrugUpper mouthSmileLeft mouthSmileRight mouthStretchLeft mouthStretchRight mouthUpperUpLeft
mouthUpperUpRight noseSneerLeft noseSneerRight tongueOut`.split(/\s+/);
export const hands=['Left','Right'].flatMap((s,i)=>{
  const axis=[i?-1:1,0,0],wrist=s+'Hand';
  return [{name:wrist,parent:s+'LowerArm',axis},
    ...['Thumb','Index','Middle','Ring','Little'].flatMap(f=>[1,2,3].map(n=>({
      name:s+f+n,parent:n===1?wrist:s+f+(n-1),axis
    })))];
});
const finite=Number.isFinite;
const lerp=(a,b,k)=>a+(b-a)*k;
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
function unit(v){
  if(!Array.isArray(v)||v.length!==4||!v.every(finite)||Math.hypot(...v)<1e-6)throw Error('Bad quaternion');
  const n=Math.hypot(...v);
  return v.map(x=>x/n);
}
function rotation(a,b,t){
  const q=unit(a),r=unit(b);
  const d=dot(q,r),angle=Math.acos(Math.min(1,Math.abs(d)));
  const factor=w=>angle<1e-5?w:Math.sin(w*angle)/Math.sin(angle);
  return unit(q.map((x,i)=>factor(1-t)*x+factor(t)*r[i]*(d<0?-1:1)));
}
function channel(stream,label,maxGap){
  const {samples,offset=0}=stream;
  if(!finite(offset)||!Array.isArray(samples)||samples.length<2||samples.length>150000)
    throw Error('Bad '+label+' stream');
  let index=0,previous=-Infinity;
  for(const {time} of samples){
    if(!finite(time)||time<=previous)throw Error('Nonmonotonic '+label+' time');
    if(previous!==-Infinity&&time-previous>maxGap+1e-6)throw Error(label+' dropout at '+time);
    previous=time;
  }
  return time=>{
    const t=time-offset;
    while(index+2<samples.length&&samples[index+1].time<t)index++;
    const a=samples[index],b=samples[index+1];
    if(t<a.time-1e-6||t>b.time+1e-6)throw Error('Missing '+label+' coverage at '+time);
    return [a,b,Math.max(0,Math.min(1,(t-a.time)/(b.time-a.time)))];
  };
}
export function performance(input,{face,pose,maxGap=.1,neutral={},gain={},extra=[]}){
  if(!finite(maxGap)||maxGap<=0||maxGap>1)throw Error('Invalid gap');
  const take=body(input),facial=channel(face,'face',maxGap),motion=channel(pose,'pose',maxGap);
  const rig=[...take.rig],extensions=hands.concat(extra),names=new Set(rig.map(b=>b.name));
  if(extensions.length>100)throw Error('Too many bones');
  for(const bone of extensions){
    if(!/^[A-Za-z][A-Za-z0-9_]*$/.test(bone.name)||names.has(bone.name)||!names.has(bone.parent)||
       !Array.isArray(bone.axis)||bone.axis.length!==3||!bone.axis.every(finite)||Math.hypot(...bone.axis)<1e-6)
      throw Error('Invalid extra bone');
    names.add(bone.name);rig.push(bone);
  }
  const required=extensions.map(b=>b.name);
  const channels=Object.keys(pose.samples[0].bones);
  if(required.some(n=>!channels.includes(n))||channels.some(n=>!names.has(n)))throw Error('Check hand mapping');
  for(const sample of pose.samples){
    if(!Array.isArray(sample.root)||sample.root.length!==3||!sample.root.every(finite))throw Error('Missing root');
    for(const key of channels)unit(sample.bones[key]);
  }
  for(const sample of face.samples)for(const key of faceKeys)
    if(!finite(sample.face[key])||!finite(gain[key]??1)||!finite(neutral[key]??0))throw Error('Missing shape '+key);
  let origin,last;
  const qa={clamped:0,peakSpeed:0,peakDegreesPerSecond:0};
  for(const frame of take.frames){
    const [a,b,t]=facial(frame.time),[x,y,u]=motion(frame.time);
    frame.face={};
    for(const key of faceKeys){
      const weight=(lerp(a.face[key],b.face[key],t)-(neutral[key]??0))*(gain[key]??1);
      if(weight<0||weight>1)qa.clamped++;
      frame.face[key]=Math.max(0,Math.min(1,weight));
    }
    const root=x.root.map((v,i)=>lerp(v,y.root[i],u));
    origin??=root;
    frame.root=root.map((v,i)=>v-origin[i]);
    if(last)qa.peakSpeed=Math.max(qa.peakSpeed,Math.hypot(...frame.root.map((v,i)=>v-last.root[i]))*take.fps);
    for(const name of channels){
      let q=rotation(x.bones[name],y.bones[name],u);
      if(last&&dot(q,last.bones[name])<0)q=q.map(v=>-v);
      frame.bones[name]=q;
    }
    if(last)for(const [name,q] of Object.entries(frame.bones)){
      const angle=2*Math.acos(Math.min(1,Math.abs(dot(q,last.bones[name]))));
      qa.peakDegreesPerSecond=Math.max(qa.peakDegreesPerSecond,angle*take.fps*180/Math.PI);
    }
    last=frame;
  }
  return {...take,rig,qa};
}

if(process.argv[1]&&pathToFileURL(fs.realpathSync(process.argv[1])).href===import.meta.url){
  const [, ,input,sync,output]=process.argv;
  const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
  const data=performance(read(input),read(sync));
  fs.writeFileSync(output,JSON.stringify(data),{flag:'wx'});
  console.log({frames:data.frames.length,bones:data.rig.length,shapes:faceKeys.length,qa:data.qa});
}
