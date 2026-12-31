// Stereo wind, dry leaves, footsteps, birds, struck metal and a plucked modal string.
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const rate=48000,N=24*rate,tau=Math.PI*2;
const base=process.env.GA_STEMS_DIR||fileURLToPath(new URL('../../media/',import.meta.url));
const ff=(...args)=>execFileSync(process.env.FFMPEG||'ffmpeg',['-y','-loglevel','error',...args],{cwd:base});
let seed=21436;
const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296),noise=()=>r()*2-1;
const {sin,exp,min,sqrt}=Math;
const fx=new Float32Array(2*N),music=new Float32Array(2*N);
function put(buffer,offset,duration,gain,pan,fn){
 const start=Math.floor(offset*rate);
 for(let j=0;j<duration*rate&&j+start<N;j++){
  const t=j/rate,v=fn(t)*gain*min(1,t*3200,(duration-t)*64),i=2*(start+j);
  buffer[i]+=v*sqrt(.5-.5*pan);buffer[i+1]+=v*sqrt(.5+.5*pan);
 }
}
for(const s of [-1,1]){
 let low=0,high=0;
 put(fx,0,24,.39,s*.83,t=>{
  low+=.009*(noise()-low);high+=.34*(noise()-high);
  return (.68+.18*sin(.88*t+s)+.12*sin(2.16*t))*(low*.62+.067*high)
 });
}
for(const [at,v] of [[.55,.6],[1.06,.29],[3.78,.77],[4.01,.36],[15.42,.31],[16.53,.18]]){
 for(const [hz,g,d] of [[162,.22,24],[431,.51,14],[786,.26,12],[1269,.14,7],[3227,.026,10]])
  put(fx,at,1,v*g,-.32,t=>sin(tau*hz*t)*exp(-d*t));
}
for(let i=0;i<14;i++){
 const start=4.84+i*.88+.02*noise();
 let a=0;
 put(fx,start,.26,.13,i%2?-.18:.18,t=>(a=.84*a+.16*noise(),a+.55*sin(tau*t*(102-160*t)))*exp(-23*t));
 for(let j=0;j<71;j++)put(fx,start+r()*.29,.015,.017*r(),noise()*.7,t=>noise()*exp(-332*t));
}
for(const at of [2.42,2.79,7.21,11.34,11.76,17.47,21.29,21.52]){
 const f=2100+noise()*360;
 put(fx,at,.29,.022,noise()*.82,t=>sin(Math.PI*t/.29)**2*sin(tau*(f*t+72*t*sin(t*23)+13*sin(t*26))));
}
for(const [at,key,g] of [[.04,38,.23],[2.06,57,.16],[4.04,45,.24],[4.15,52,.19],[5.86,62,.18],[6.56,64,.1],[8.22,57,.15],[9.61,55,.13],[10.25,36,.23],[11.8,48,.13],[12.52,52,.16],[13.02,57,.14],[14.59,62,.1],[16.06,38,.23],[16.24,45,.21],[18.19,57,.14],[19.14,60,.13],[19.41,62,.14],[21.01,50,.17],[21.26,57,.1]]){
 const f=440*2**((key-69)/12);
 for(let k=1;k<10;k++){
  const hz=f*k*(1+.00019*k*k);
  put(music,at,4.6,g/k**1.39,noise()*.39,t=>sin(tau*hz*t+.06*sin(28*t))*exp(-t*(.91+.43*k))*(1-exp(-136*t)));
 }
}
const master=new Float32Array(2*N);
for(const [a,damp] of [[music,.13],[fx,.067]]){
 for(const ms of [37,56,83,119,187]){
  const offset=ms*96;
  for(let i=offset;i<2*N;i++)a[i]+=a[(i-offset)^1]*damp;
 }
 for(let j=0;j<master.length;j++)master[j]+=a[j];
}
for(const [buf,name] of [[fx,'effects'],[music,'score'],[master,'mix']]){
 let peak=.001;for(const v of buf)peak=Math.max(peak,Math.abs(v));
 for(let j=0;j<buf.length;j++)buf[j]*=.81/peak*min(1,j/(rate*.32),(buf.length-j)/(rate*2.13));
 writeFileSync(base+'vermilion.f32',Buffer.from(buf.buffer));
 ff('-f','f32le','-ar','48000','-ac','2','-i','vermilion.f32','-b:a','256k','vermilion-'+name+'.mp3');
}
if(!process.env.GA_STEMS_DIR)writeFileSync(base+'vermilion.concat',[0,1,2].map(i=>"file 'vermilion-"+i+".mp4'").join('\n'));
if(!process.env.GA_STEMS_DIR)ff('-f','concat','-safe','0','-i','vermilion.concat','-f','f32le','-ar','48000','-ac','2','-i','vermilion.f32','-c:v','copy','-c:a','aac','-b:a','256k','-movflags','+faststart','vermilion-film.mp4');
