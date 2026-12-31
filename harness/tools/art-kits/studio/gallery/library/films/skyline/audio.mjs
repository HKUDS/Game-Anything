import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const ff=process.env.FFMPEG||'ffmpeg',base=process.env.GA_STEMS_DIR||fileURLToPath(new URL('../../media/',import.meta.url));
const sr=48000,n=sr*12,out=Buffer.alloc(n*4),channels=[new Float32Array(n),new Float32Array(n)];
let seed=73572;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
function add(at,len,amp,pan,f){const first=Math.floor(at*sr);for(let j=0;j<len*sr&&first+j<n;j++){const t=j/sr,v=f(t,j)*amp*Math.min(1,t*300,(len-t)*25);channels[0][first+j]+=v*Math.sqrt((1-pan)/2);channels[1][first+j]+=v*Math.sqrt((1+pan)/2)}}
// Broad stereo bed of distant tyre noise and a lower wind layer.
for(const pan of [-.82,.82]){
 let low=0,mid=0,rumble=0,wind=0;
 add(0,12,.82,pan,t=>{
  const white=rnd()*2-1;
  low+=.025*(white-low);mid+=.108*(white-mid);rumble+=.005*(white-rumble);
  wind+=.002*(rnd()*2-1-wind);
  const gust=.76+.17*Math.sin(1.08*t+pan)+.11*Math.cos(2.21*t);
  return (.63*low+.24*(mid-low)+rumble+.015*white)*gust+wind*(.55+.24*Math.sin(2.4*t));
 });
}
// Engines move relative to the camera. A changing propagation delay shifts the pitch.
for(let j=0;j<39;j++){
 const p=rnd()*16-2,offset=(rnd()-.5)*1.3,hz=43+rnd()*57,speed=10+rnd()*19,dist=76+94*rnd();
 let tire=0,air=0;
 add(0,12,.046+rnd()*.039,offset,t=>{
  const r=Math.hypot(dist,(t-p)*speed),phase=2*Math.PI*hz*(t-r/343);
  const n=rnd()*2-1;
  tire+=.14*(n-tire);air+=.027*(n-air);
  return (.065*Math.sin(phase)+.051*Math.sin(2*phase)+.019*Math.sin(4*phase)+tire*.54+air*.62)*Math.pow(77/r,2.4);
 });
}
let peak=0;for(const ch of channels)for(const v of ch)peak=Math.max(peak,Math.abs(v));
for(let i=0;i<n;i++)for(let k=0;k<2;k++){const fade=Math.min(1,i/(sr*.7),(n-i)/(sr*1.1));out.writeInt16LE(Math.round(32767*.79*channels[k][i]*fade/peak),4*i+2*k)}
execFileSync(ff,['-y','-loglevel','error','-f','s16le','-ar','48000','-ac','2','-i','pipe:0','-c:a','libmp3lame','-b:a','256k',base+'skyline-mix.mp3'],{input:out});
if(!process.env.GA_STEMS_DIR)execFileSync(ff,['-y','-loglevel','error','-i',base+'skyline-0.mp4','-i',base+'skyline-mix.mp3','-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','256k','-movflags','+faststart','-shortest',base+'skyline-film.mp4']);
