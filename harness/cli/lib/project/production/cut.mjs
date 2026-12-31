import path from 'node:path';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const sha=b=>createHash('sha256').update(b).digest('hex');
const frame=i=>String(i).padStart(6,'0')+'.png';
const read=(root,name)=>{
  const file=path.join(root,name);
  if(!fs.lstatSync(file).isFile())throw Error('Expected regular file '+name);
  return fs.readFileSync(file);
};
export function buildId(root){
  const files=[];
  function walk(dir){
    for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
      const file=path.join(dir,entry.name);
      if(entry.isDirectory())walk(file);
      else files.push([path.relative(root,file).split(path.sep).join('/'),sha(read(dir,entry.name))]);
    }
  }
  walk(root);
  if(!files.length)throw Error('Empty build');
  return sha(JSON.stringify(files.sort(([a],[b])=>a<b?-1:1)));
}

export function identify(build,frames){
  const filenames=fs.readdirSync(frames).filter(n=>n.endsWith('.png')).sort();
  if(!filenames.length||filenames.length>18000)throw Error('Expected numbered PNGs');
  const hashes=filenames.map((name,i)=>{
    const bytes=read(frames,name);
    if(name!==frame(i)||bytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw Error('Bad frame '+name);
    return sha(bytes);
  });
  return {build:buildId(build),frames:sha(JSON.stringify(hashes)),count:hashes.length};
}

export function render(folder,build,frames,out){
  const plan=JSON.parse(read(folder,'cut.json'));
  const capture=identify(build,frames);
  for(const key of Object.keys(capture))if(capture[key]!==plan.capture[key])throw Error('Mismatch '+key);
  const store=read(folder,'store.md');
  if(sha(store)!==plan.store)throw Error('Store draft changed');
  const stage=fs.mkdtempSync(path.join(path.dirname(out),'.trailer-'));
  try{
    let count=0;
    const subtitles=[];
    for(const {start,end,caption} of plan.shots){
      if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||start>=end||end>capture.count||count+end-start>18000)
        throw Error('Invalid shot');
      const first=count;
      for(let i=start;i<end;i++)fs.writeFileSync(path.join(stage,frame(count++)),read(frames,frame(i)),{flag:'wx'});
      const clock=n=>new Date(n*1000/plan.fps).toISOString().slice(11,23);
      subtitles.push(clock(first)+' --> '+clock(count)+'\n'+caption.replace(/[\r\n<>]/g,' '));
    }
    if(!count||!Number.isInteger(plan.fps)||plan.fps<1||plan.fps>120)throw Error('Invalid timeline');
    if(JSON.stringify(identify(build,frames))!==JSON.stringify(capture))throw Error('Changed while rendering');
    const result=spawnSync(process.env.GA_FFMPEG||'ffmpeg',['-nostdin','-v','error','-xerror','-n',
      '-framerate',String(plan.fps),'-i','%06d.png','-an','-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2',
      '-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart','trailer.mp4'],
      {cwd:stage,timeout:180000,encoding:'utf8'});
    if(result.status!==0)throw Error(result.error?.message||result.stderr||'Encoder failed');
    const trailer=sha(read(stage,'trailer.mp4'));
    const receipt={capture,store:plan.store,trailer,count,fps:plan.fps};
    fs.renameSync(path.join(stage,frame(0)),path.join(stage,'cover.png'));
    for(let i=1;i<count;i++)fs.unlinkSync(path.join(stage,frame(i)));
    fs.writeFileSync(path.join(stage,'store.md'),store);
    fs.writeFileSync(path.join(stage,'trailer.vtt'),'WEBVTT\n\n'+subtitles.join('\n\n')+'\n');
    fs.writeFileSync(path.join(stage,'receipt.json'),JSON.stringify(receipt,null,2));
    if(fs.lstatSync(out,{throwIfNoEntry:false}))throw Error('Choose a fresh output directory');
    fs.renameSync(stage,out);
    return receipt;
  }finally{fs.rmSync(stage,{recursive:true,force:true});}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [build,frames,out]=process.argv.slice(2);
  console.log(JSON.stringify(out?render(path.dirname(process.argv[1]),build,frames,out):identify(build,frames)));
}
