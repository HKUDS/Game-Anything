import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const ff=process.env.FFMPEG||'ffmpeg',base=process.env.GA_STEMS_DIR||fileURLToPath(new URL('../../media/',import.meta.url));
const sr=48000,n=sr*12,out=Buffer.alloc(n*4),channels=[new Float32Array(n),new Float32Array(n)];
let seed=26581;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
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
for(let j=0;j<22;j++){
 const p=rnd()*16-2,offset=(rnd()-.5)*1.3,hz=43+rnd()*57,speed=10+rnd()*19,dist=164+116*rnd();
 let tire=0,air=0;
 add(0,12,.046+rnd()*.039,offset,t=>{
  const r=Math.hypot(dist,(t-p)*speed),phase=2*Math.PI*hz*(t-r/343);
  const n=rnd()*2-1;
  tire+=.14*(n-tire);air+=.027*(n-air);
  return (.065*Math.sin(phase)+.051*Math.sin(2*phase)+.019*Math.sin(4*phase)+tire*.54+air*.62)*Math.pow(77/r,2.4);
 });
}
// Distant ship horn and the delayed return across the river.
for(const [delay,gain,pan] of [[0,.049,-.26],[.72,.012,.48],[1.31,.005,.12]]){
 add(3.76+delay,3.5,gain,pan,t=>{
  const phase=2*Math.PI*(112.2*t+.28*Math.sin(t*3.6));
  const gate=(1-Math.exp(-6*t))*Math.exp(-3*Math.max(0,t-1.55));
  return gate*(Math.sin(phase)+.38*Math.sin(phase*1.502)+.42*Math.sin(phase*2.004)+.17*Math.sin(phase*3));
 });
}
for(const side of [-.75,.69]){
 let band=0,low=0;
 add(0,12,.22,side,t=>{
  band+=.072*(rnd()*2-1-band);low+=.023*(band-low);
  return (band-low)*(.47+.32*Math.cos(t*2+side)+.17*Math.sin(t*5.48));
 });
}
let peak=0;for(const ch of channels)for(const v of ch)peak=Math.max(peak,Math.abs(v));
for(let i=0;i<n;i++)for(let k=0;k<2;k++){const fade=Math.min(1,i/(sr*.7),(n-i)/(sr*1.1));out.writeInt16LE(Math.round(32767*.79*channels[k][i]*fade/peak),4*i+2*k)}
execFileSync(ff,['-y','-loglevel','error','-f','s16le','-ar','48000','-ac','2','-i','pipe:0','-c:a','libmp3lame','-b:a','256k',base+'lujiazui-mix.mp3'],{input:out});
if(!process.env.GA_STEMS_DIR)execFileSync(ff,['-y','-loglevel','error','-i',base+'lujiazui-0.mp4','-i',base+'lujiazui-mix.mp3','-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','256k','-movflags','+faststart','-shortest',base+'lujiazui-film.mp4']);
