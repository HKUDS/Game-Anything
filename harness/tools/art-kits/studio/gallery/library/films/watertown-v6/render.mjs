import {chromium} from 'playwright';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import {mkdirSync,writeFileSync,appendFileSync,unlinkSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const prefix='watertown',root=fileURLToPath(new URL('../../',import.meta.url)),dir=root+'media/studies/water6/';
mkdirSync(dir,{recursive:true});
const ff=process.env.FFMPEG||'ffmpeg',check=process.argv.includes('--check');
const bundle=await build({entryPoints:[fileURLToPath(new URL('./main.js',import.meta.url))],bundle:true,write:false,format:'iife',globalName:'Film'});
const browser=await chromium.launch({args:['--use-angle=metal','--enable-gpu']});
try{
 const p=await browser.newPage();
 let failure;
 p.on('console',m=>{if(m.type()==='error')failure=new Error(m.text().slice(-1600))});
 p.on('pageerror',e=>failure=e);
 await p.route('https://render.invalid/',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>山水</title>'}));
 await p.goto('https://render.invalid/');
 await p.addScriptTag({content:bundle.outputFiles[0].text});
 await p.evaluate(()=>window.movie=Film.movie(1920,1080));
 console.log('scene ready');
 for(const t of [0,6,11.9]){
  const pic=await p.evaluate(t=>movie.frame(t,0,t/12).toDataURL('image/jpeg',.97).split(',')[1],t);
  if(failure)throw failure;
  writeFileSync(dir+prefix+'-'+(t===6?'0-poster':t+'-check')+'.jpg',Buffer.from(pic,'base64'));
 }
 if(!check){
  const raw=dir+prefix+'.h264';writeFileSync(raw,'');
  await p.evaluate(async()=>{
   const config={codec:'avc1.640028',width:1920,height:1080,framerate:24,bitrate:38000000,avc:{format:'annexb'},hardwareAcceleration:'prefer-hardware'};
   window.packets=[];window.failure=null;
   window.encoder=new VideoEncoder({output:c=>{let d=new Uint8Array(c.byteLength);c.copyTo(d);packets.push(d)},error:e=>failure=e.message});encoder.configure(config);
  });
  for(let j=0;j<288;j+=24){
   const packets=await p.evaluate(async j=>{
    for(let k=j;k<j+24;k++){
     const cv=movie.frame(k/24,0,k/287),f=new VideoFrame(cv,{timestamp:Math.round(k*1e6/24)});
     encoder.encode(f,{keyFrame:k%48===0});f.close();
     if(encoder.encodeQueueSize>6)await new Promise(r=>encoder.addEventListener('dequeue',r,{once:true}));
    }
    await encoder.flush();if(failure)throw Error(failure);
    return packets.splice(0).map(d=>{let s='';for(let i=0;i<d.length;i+=16384)s+=String.fromCharCode(...d.subarray(i,i+16384));return btoa(s)});
   },j);
   if(failure)throw failure;
   if(packets.length!==24)throw Error('frame count');
   for(const data of packets)appendFileSync(raw,Buffer.from(data,'base64'));
   console.log(j+24);
  }
  await p.evaluate(()=>encoder.close());
  execFileSync(ff,['-loglevel','error','-y','-r','24','-i',raw,'-c:v','copy','-movflags','+faststart',dir+prefix+'-0.mp4']);unlinkSync(raw);
 }
}finally{await browser.close()}
