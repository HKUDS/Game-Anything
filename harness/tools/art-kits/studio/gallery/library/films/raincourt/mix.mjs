// Stereo wind, rain on tiles, roof runoff, footsteps, struck metal and a plucked modal string.
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const rate=48000,N=24*rate,tau=Math.PI*2;
const base=process.env.GA_STEMS_DIR||fileURLToPath(new URL('../../media/',import.meta.url));
const ff=(...args)=>execFileSync(process.env.FFMPEG||'ffmpeg',['-y','-loglevel','error',...args],{cwd:base});
let seed=23813;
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
// Wide diffuse shower, with independent drops close to the stone and eaves.
for(const side of [-.83,.81]){
 let low=0,hi=0;
 put(fx,0,24,.2,side,t=>{
  const n=noise();low+=.082*(n-low);hi+=.524*(n-hi);
  return (low*.63+hi*.18+.08*n)*(.54+.061*sin(.75*t+side)+.19*exp(-.071*(t-7)**2));
 });
}
for(let j=0;j<5720;j++){
 const at=24*r(),f=340+1980*r()**2,level=.026+.062*exp(-.17*(at-6.8)**2);
 put(fx,at,.086,level*r()**2,noise()*.94,t=>(.74*noise()+.34*sin(f*tau*t*(1+1.87*t)))*exp(-138*t));
}
for(const at of [1.16,2.48,2.61,4.57,5.16,5.93,6.31,7.99,8.74,10.72,14.35,16.83,18.34,20.65,23.04]){
 const f=480+750*r();
 put(fx,at,.184,.062,noise()*.7,t=>sin(tau*f*t*(1+2.14*t))*exp(-41*t));
}
for(const [at,v] of [[.39,.51],[1.07,.23],[3.69,.33]]){
 for(const [hz,g,d] of [[171,.27,24],[471,.31,12],[913,.21,12],[1643,.121,7],[2861,.036,10]])
  put(fx,at,1,v*g,-.25,t=>sin(hz*tau*t)*exp(-d*t));
}
for(let i=0;i<8;i++){
 const start=10.28+i*.91+.02*noise();
 let a=0;
 put(fx,start,.26,.073,i%2?-.18:.18,t=>(a=.84*a+.16*noise(),a+.55*sin(tau*t*(102-160*t)))*exp(-26*t));
}
for(const [at,key,g] of [[.16,36,.16],[.31,43,.081],[2.1,55,.093],[4.43,48,.14],[4.6,60,.104],[6.27,62,.12],[7.88,64,.088],[8.32,67,.06],[10.02,41,.121],[10.27,48,.06],[12.3,57,.081],[13.86,60,.091],[16.3,55,.083],[17.86,38,.125],[18.14,45,.11],[19.36,57,.067],[21.3,43,.1],[21.41,55,.095]]){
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
 writeFileSync(base+'raincourt.f32',Buffer.from(buf.buffer));
 ff('-f','f32le','-ar','48000','-ac','2','-i','raincourt.f32','-b:a','256k','raincourt-'+name+'.mp3');
}
if(!process.env.GA_STEMS_DIR)writeFileSync(base+'raincourt.concat',[0,1,2,3].map(i=>"file 'raincourt-"+i+".mp4'").join('\n'));
if(!process.env.GA_STEMS_DIR)ff('-f','concat','-safe','0','-i','raincourt.concat','-f','f32le','-ar','48000','-ac','2','-i','raincourt.f32','-c:v','copy','-c:a','aac','-b:a','256k','-movflags','+faststart','raincourt-film.mp4');
