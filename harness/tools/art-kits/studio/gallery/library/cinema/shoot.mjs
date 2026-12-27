import {chromium} from 'playwright';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import {renameSync,writeFileSync,appendFileSync,unlinkSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const id=process.argv[2]||'autumn',check=process.argv.includes('check');
const lengths=id==='autumn'?[6,4,4,4,6]:[12];
const folder=fileURLToPath(new URL('../media/',import.meta.url));
const code=await build({entryPoints:[fileURLToPath(new URL('./'+id+'.js',import.meta.url))],bundle:true,write:false,format:'iife',globalName:'Film'});
const browser=await chromium.launch({args:process.platform==='darwin'?['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']:[]});
const ffmpeg=process.env.FFMPEG||'ffmpeg';
try{
 const page=await browser.newPage();
 page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(-1100));});
 page.on('pageerror',e=>console.log(e.message));
 await page.route('https://render.invalid/',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Render</title>'}));
 await page.goto('https://render.invalid/');
 await page.addScriptTag({content:code.outputFiles[0].text});
 await page.evaluate(([check,d])=>{
  window.lengths=d;window.offsets=d.map((_,i)=>d.slice(0,i).reduce((s,x)=>s+x,0));
  window.movie=Film.movie(check?768:1920,check?432:1080);
 },[check,lengths]);
 for(let i=0;i<lengths.length;i++){
    if(process.argv[4]&&i!==Number(process.argv[4]))continue;
    const file=folder+id+'-'+i;
    if(check){
     for(const u of [0,.32,.58,.95]){
      const pic=await page.evaluate(([i,u])=>movie.frame(offsets[i]+lengths[i]*u,i,u).toDataURL('image/jpeg',.94).split(',')[1],[i,u]);
      writeFileSync(file+'-'+u+'.jpg',Buffer.from(pic,'base64'));
     }
     continue;
    }
    const [poster,codec]=await page.evaluate(async i=>{
      const config={codec:'avc1.640028',width:1920,height:1080,framerate:24,bitrate:27000000,avc:{format:'annexb'},hardwareAcceleration:'prefer-hardware',latencyMode:'realtime'};
      const supported=await VideoEncoder.isConfigSupported(config);
      if(!supported.supported)config.hardwareAcceleration='no-preference';
      window.packets=[];
      window.encoder=new VideoEncoder({output:chunk=>{const bytes=new Uint8Array(chunk.byteLength);chunk.copyTo(bytes);packets.push(bytes);},error:e=>{window.failure=e.message;}});
      encoder.configure(config);
      const cv=movie.frame(offsets[i]+lengths[i]/2,i,.5);
      return [cv.toDataURL('image/jpeg',.94).split(',')[1],config.hardwareAcceleration];
    },i);
    writeFileSync(file+'-poster.jpg',Buffer.from(poster,'base64'));
    const raw=file+'.h264';writeFileSync(raw,'');
    for(let j=0;j<lengths[i]*24;j+=48){
      const frames=await page.evaluate(async([i,j])=>{
        for(let k=j;k<j+48;k++){
          const cv=movie.frame(k/24+offsets[i],i,k/(lengths[i]*24-1));
          const frame=new VideoFrame(cv,{timestamp:Math.round(k*1e6/24)});
          encoder.encode(frame,{keyFrame:k%48===0});frame.close();
          if(encoder.encodeQueueSize>6)await new Promise(resolve=>encoder.addEventListener('dequeue',resolve,{once:true}));
        }
        await encoder.flush();if(window.failure)throw Error(window.failure);
        return packets.splice(0).map(p=>{let b='';for(let a=0;a<p.length;a+=16384)b+=String.fromCharCode(...p.subarray(a,a+16384));return btoa(b);});
      },[i,j]);
      if(frames.length!==48)throw Error('Incomplete video '+file);
      for(const bytes of frames)appendFileSync(raw,Buffer.from(bytes,'base64'));
    }
    await page.evaluate(()=>encoder.close());
    execFileSync(ffmpeg,['-loglevel','error','-y','-r','24','-i',raw,'-c:v','copy','-movflags','+faststart',file+'.part.mp4']);
    renameSync(file+'.part.mp4',file+'.mp4');unlinkSync(raw);console.log(id,i,codec,new Date().toISOString());
  }
 }finally{await browser.close()}
