import {spawn} from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';

function detect(rgb){
  const points={};
  for(const {id,rgb:[r,g,b]} of config.markers){
    let n=0,x=0,y=0,first=-1;
    const mask=new Uint8Array(rgb.length/3);
    for(let i=0;i<rgb.length;i+=3){
      if((rgb[i]-r)**2+(rgb[i+1]-g)**2+(rgb[i+2]-b)**2>config.tolerance**2)continue;
      first=i/3;mask[first]=1;n++;
    }
    if(n<config.minPixels){points[id]=null;continue;}
    // Connected components reject repeated markers instead of averaging
    // two actors. Ignore isolated speckles below the configured area.
    const w=config.width;
    let found=null;
    for(let start=first;start>=0;start--){
      if(!mask[start])continue;
      const pending=[start];
      mask[start]=0;
      n=0;x=0;y=0;
      while(pending.length){
        const pixel=pending.pop(),column=pixel%w;
        n++;x+=column;y+=Math.floor(pixel/w);
        for(const j of [pixel-w,pixel+w,column?pixel-1:-1,column<w-1?pixel+1:-1]){
          if(mask[j]){mask[j]=0;pending.push(j);}
        }
      }
      if(n<config.minPixels)continue;
      if(found)throw Error('Ambiguous marker '+id);
      found=[x/n,y/n];
    }
    points[id]=found;
  }
  return points;
}

// Also accepts tracked 2D landmarks in pixel coordinates from an external tracker.
export function clean(samples){
  if(!Array.isArray(samples)||samples.length<3||samples.length>18000)throw Error('Need at least three frames');
  const points=structuredClone(samples);
  let repaired=0;
  for(const {id} of config.markers){
    let last=-1;
    for(const [i,p] of points.entries()){
      if(!p[id])continue;
      if(!Array.isArray(p[id])||p[id].length!==2||!p[id].every(Number.isFinite))throw Error('Invalid landmark '+id);
      if(i-last>1){
        if(last<0||i-last-1>config.gap)throw Error('Tracking lost: '+id+' at '+(last+1));
        for(let j=last+1;j<i;j++){
          points[j][id]=p[id].map((v,k)=>((i-j)*points[last][id][k]+(j-last)*v)/(i-last));
          repaired++;
        }
      }
      last=i;
    }
    if(last!==points.length-1)throw Error('Missing final marker '+id);
  }
  const frames=points.map((p,i)=>{
    const filtered=new Map();
    for(const {id} of config.markers){
      const median=p[id].map((v,k)=>[points[i-1]?.[id][k]??v,v,points[i+1]?.[id][k]??v].sort((a,b)=>a-b)[1]);
      filtered.set(id,median);
    }
    const delta=(a,b)=>filtered.get(b).map((v,k)=>v-filtered.get(a)[k]);
    const world=new Map([['root',0]]),bones={},face={};
    for(const b of config.bones){
      const [x,y]=delta(b.from,b.to);
      if(Math.hypot(x,y)<1)throw Error('Collapsed bone '+b.name);
      const angle=Math.atan2(-y,x);
      world.set(b.name,angle);
      const local=angle-world.get(b.parent);
      bones[b.name]=Math.atan2(Math.sin(local),Math.cos(local));
    }
    for(const f of config.face){
      const value=(Math.hypot(...delta(f.a,f.b))-f.closed)/(f.open-f.closed);
      face[f.name]=Math.max(0,Math.min(1,value));
    }
    return {time:i/config.fps,bones,face};
  });
  return {fps:config.fps,rig:config.bones,repaired,frames};
}

export async function extract(file,ffmpeg='ffmpeg'){
  if(!fs.statSync(file).isFile())throw Error('Expected local video');
  const {fps,width,height}=config,size=width*height*3;
  const child=spawn(ffmpeg,['-nostdin','-v','error','-protocol_whitelist','file,pipe','-i',path.resolve(file),
    '-an','-vf','fps='+fps+',scale='+width+':'+height,'-pix_fmt','rgb24','-f','rawvideo','pipe:1'],
    {stdio:['ignore','pipe','inherit']});
  const done=new Promise(resolve=>{
    child.once('error',resolve);
    child.once('close',code=>resolve(code===0?null:Error('Video decode failed')));
  });
  const frames=[],buffer=Buffer.alloc(size);
  let offset=0;
  try{
    for await(const chunk of child.stdout){
      for(let i=0;i<chunk.length;){
        const count=chunk.copy(buffer,offset,i,i+size-offset);
        offset+=count;i+=count;
        if(offset===size){
          if(frames.length>=18000)throw Error('Split clips above 18000 frames');
          frames.push(detect(buffer));offset=0;
        }
      }
    }
    const error=await done;
    if(error)throw error;
    if(offset)throw Error('Partial video frame');
    return clean(frames);
  }finally{if(child.exitCode===null)child.kill();}
}
if(process.argv[1]&&fs.existsSync(process.argv[1])&&pathToFileURL(fs.realpathSync(process.argv[1])).href===import.meta.url){
  const [src,dest,flag]=process.argv.slice(2);
  if(!src||!dest||flag&&flag!=='--landmarks')throw Error('Use capture.mjs INPUT OUTPUT [--landmarks]');
  const result=flag?clean(JSON.parse(fs.readFileSync(src,'utf8'))):await extract(src,process.env.FFMPEG);
  fs.writeFileSync(dest,JSON.stringify(result),{flag:'wx'});
  console.log({frames:result.frames.length,repaired:result.repaired});
}
