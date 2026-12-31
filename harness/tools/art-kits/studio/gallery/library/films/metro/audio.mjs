import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const ff=process.env.FFMPEG||'ffmpeg',base=process.env.GA_STEMS_DIR||fileURLToPath(new URL('../../media/',import.meta.url));
const sr=48000,n=sr*12,out=Buffer.alloc(n*4),channels=[new Float32Array(n),new Float32Array(n)];
let seed=73572;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
function add(at,len,amp,pan,f){const first=Math.floor(at*sr);for(let j=0;j<len*sr&&first+j<n;j++){const t=j/sr,v=f(t,j)*amp*Math.min(1,t*300,(len-t)*25);channels[0][first+j]+=v*Math.sqrt((1-pan)/2);channels[1][first+j]+=v*Math.sqrt((1+pan)/2)}}
for(const pan of [-.8,.8]){let a=0,b=0;add(0,12,.61,pan,t=>{a=.991*a+.009*(rnd()*2-1);b=.72*b+.28*(rnd()*2-1);return(a+.041*b)*(.7+.13*Math.sin(t*2.13+pan)+.12*Math.sin(t*3.9))})}
for(let k=0;k<70;k++){const at=rnd()*11.93,hz=360+rnd()**2*2190;add(at,.22,.026*rnd()**3,rnd()*1.7-.85,t=>Math.sin(Math.PI*2*hz*t*(1+1.13*t))*Math.exp(-26*t))}
for(let k=0;k<12;k++){let lo=0;add(k*.78,1.9,.15,Math.sin(k)*.7,t=>{lo=.985*lo+.015*(rnd()*2-1);return (lo+.011*Math.sin(622*t-14*t*t))*Math.sin(t*Math.PI/1.9)**2})}
for(const [at,key,vol] of [[.4,45,.11],[2.3,52,.08],[4.2,59,.08],[6.9,52,.085],[8.4,50,.08],[10.1,45,.08]]){let hz=440*2**((key-69)/12);add(at,3.8,vol,-.25,t=>(Math.sin(t*hz*Math.PI*2)+.24*Math.sin(t*hz*2.003*Math.PI*2))*Math.exp(-1.4*t)*(1-Math.exp(-100*t)))}
for(let k=0;k<2;k++){const dry=channels[k].slice();for(const dt of [.029,.047,.087,.137]){const delay=Math.floor(sr*dt);for(let i=delay;i<n;i++)channels[k][i]+=dry[i-delay]*.12}}
let peak=0;for(const ch of channels)for(const v of ch)peak=Math.max(peak,Math.abs(v));
for(let i=0;i<n;i++)for(let k=0;k<2;k++){const fade=Math.min(1,i/(sr*.7),(n-i)/(sr*1.1));out.writeInt16LE(Math.round(32767*.79*channels[k][i]*fade/peak),4*i+2*k)}
execFileSync(ff,['-y','-loglevel','error','-f','s16le','-ar','48000','-ac','2','-i','pipe:0','-c:a','libmp3lame','-b:a','256k',base+'metro-mix.mp3'],{input:out});
if(!process.env.GA_STEMS_DIR)execFileSync(ff,['-y','-loglevel','error','-i',base+'metro-0.mp4','-i',base+'metro-mix.mp3','-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','256k','-movflags','+faststart','-shortest',base+'metro-film.mp4']);
