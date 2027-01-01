import {writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const dir=process.env.GA_STEMS_DIR||fileURLToPath(new URL('../../media/studies/water4/',import.meta.url)),rate=48000,n=12*rate,tau=2*Math.PI;
const tracks=[new Float32Array(n),new Float32Array(n)];let seed=1913;
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const noise=()=>random()*2-1;
function add(at,len,vol,pan,fn){const start=Math.round(at*rate);for(let i=0;i<len*rate&&start+i<n;i++){const t=i/rate,v=fn(t)*Math.min(1,t*300,(len-t)*9)*vol;tracks[0][start+i]+=v*Math.sqrt((1-pan)*.5);tracks[1][start+i]+=v*Math.sqrt((1+pan)*.5)}}
for(const pan of [-.73,.71]){let low=0,mid=0;add(0,12,.54,pan,t=>{low=low*.988+noise()*.012;mid=mid*.72+noise()*.28;return (low+.27*mid)*(.8+.15*Math.sin(t*.6+pan))})}
for(const [j,key] of [50,57,62,64,69,66,62,57].entries()){
 const f=440*2**((key-69)/12);
 add(.3+j*1.32,3.7,.065,j%2?.17:-.26,t=>Math.exp(-t*2)*(Math.sin(tau*f*t)+.28*Math.sin(tau*f*2.002*t)*Math.exp(-t*2)+.12*Math.sin(tau*f*3.009*t)*Math.exp(-t*4)));
}
for(const [at,key,len] of [[1.2,74,1.9],[3.5,69,1.8],[5.85,67,1.7],[7.75,69,1.3],[9.4,62,2.2]]){
 const f=440*2**((key-69)/12);
 let lp=0;
 add(at,len,.018,-.12,t=>{lp=.88*lp+noise()*.12;return Math.sin(Math.PI*t/len)**1.7*(Math.sin(tau*f*t+Math.sin(t*34)*.004)+.16*Math.sin(tau*f*2*t)+lp*.2)})
}
for(const channel of tracks){const dry=channel.slice();for(const delay of [.091,.139,.183,.239,.307]){const d=Math.floor(delay*rate);for(let i=d;i<n;i++)channel[i]+=.105*dry[i-d]*Math.exp(-delay*2.8)}}
let peak=0;for(const channel of tracks)for(const v of channel)peak=Math.max(peak,Math.abs(v));
const data=Buffer.alloc(n*4);
for(let i=0;i<n;i++){const t=i/rate,fade=Math.min(1,t/.6,(12-t)/1.3);for(let k=0;k<2;k++)data.writeInt16LE(Math.round(tracks[k][i]/peak*.79*32767*fade),i*4+k*2)}
const ff=process.env.FFMPEG||'ffmpeg';
execFileSync(ff,['-loglevel','error','-y','-f','s16le','-ar','48000','-ac','2','-i','pipe:0','-c:a','libmp3lame','-b:a','256k',dir+'cascade-mix.mp3'],{input:data});
if(!process.env.GA_STEMS_DIR)execFileSync(ff,['-loglevel','error','-y','-i',dir+'cascade-0.mp4','-i',dir+'cascade-mix.mp3','-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','256k','-t','12','-movflags','+faststart',dir+'cascade-film.mp4']);
