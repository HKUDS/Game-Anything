import {writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const id=process.argv[2]||'glacierlake';
const ffmpeg=process.env.FFMPEG||'ffmpeg';
const dir=process.env.GA_STEMS_DIR||fileURLToPath(new URL('../../media/',import.meta.url));
const rate=48000,n=12*rate,channel=[new Float32Array(n),new Float32Array(n)];
const tau=Math.PI*2;let seed=8427;
const R=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
function add(at,len,gain,pan,f){const s=Math.floor(at*rate),l=Math.sqrt((1-pan)*.5),r=Math.sqrt((1+pan)*.5);for(let j=0;j<len*rate&&s+j<n;j++){const t=j/rate,fade=Math.min(1,t*18,(len-t)*4),v=f(t,j)*gain*fade;channel[0][s+j]+=v*l;channel[1][s+j]+=v*r;}}
function tone(at,note,len,gain,pan){const hz=440*2**((note-69)/12);const phase=R()*tau;add(at,len,gain,pan,t=>{const env=(1-Math.exp(-t*1.3))*Math.exp(-t*.32);return env*(Math.sin(t*hz*tau)+.16*Math.sin(t*hz*2.003*tau)+.07*Math.sin(t*hz*3.009*tau))*.65+Math.sin(t*hz*1.002*tau+phase)*env*.35})}
const lake=id==='glacierlake';
for(const [j,notes] of (lake?[[45,52,59,64],[42,49,57,61],[38,45,54,61]]:[[38,45,50,57],[34,41,53,57],[36,43,50,55]]).entries())notes.forEach((note,k)=>tone(j*3.9+.07*k,note,5,.078,k*.35-.5));
for(const [j,note] of (lake?[76,71,73,69,66,64]:[74,69,67,62,64,57]).entries()){const hz=440*2**((note-69)/12);add(.8+j*1.7,3.5,.037,Math.sin(j)*.5,t=>(Math.sin(t*hz*tau)+.21*Math.sin(t*hz*2.71*tau))*Math.exp(-2.4*t));}
// Broad-band wind passes through two low pass stages, so the sound has no hiss.
for(const pan of [-.8,.8]){let low=0,mid=0,slow=0;add(0,12,lake?.13:.43,pan,t=>{const v=R()*2-1;low=.993*low+.007*v;mid=.83*mid+.17*v;slow=.9999*slow+.0001*v;return (low+.046*mid+slow*.7)*(.65+.28*Math.sin(t*.58+pan)+.1*Math.sin(t*2.4+pan))});}
if(lake){
 for(let j=0;j<235;j++){const at=R()*11.8,hz=340+R()**2*1750;add(at,.21,.021*R()**2,R()*1.5-.75,t=>Math.sin(tau*hz*t*(1+1.7*t))*Math.exp(-t*26));}
 for(const at of [1.5,4.6,7.8,8.5])for(let k=0;k<3;k++)add(at+k*.13,.11,.016,-.4,t=>Math.sin(tau*t*(1780+5100*t))*Math.sin(t*Math.PI/.11)**2);
}
for(let c=0;c<2;c++){const dry=channel[c].slice();for(const delay of [.071,.113,.173,.263]){const shift=Math.round((delay+c*.009)*rate);let low=0;for(let j=shift;j<n;j++){low=.62*low+.38*dry[j-shift];channel[c][j]+=low*.19}}}
let peak=0;for(const c of channel)for(const a of c)peak=Math.max(peak,Math.abs(a));
const pcm=Buffer.alloc(n*4);
for(let j=0;j<n;j++){const fade=Math.min(1,j/(rate*.8),(n-j)/(rate*1.4));for(let c=0;c<2;c++)pcm.writeInt16LE(Math.round(32767*.77*channel[c][j]/peak*fade),j*4+c*2);}
execFileSync(ffmpeg,['-y','-loglevel','error','-f','s16le','-ar','48000','-ac','2','-i','pipe:0','-codec:a','libmp3lame','-b:a','256k',dir+id+'-mix.mp3'],{input:pcm});
if(!process.env.GA_STEMS_DIR)execFileSync(ffmpeg,['-y','-loglevel','error','-i',dir+id+'-0.mp4','-i',dir+id+'-mix.mp3','-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','256k','-t','12','-movflags','+faststart',dir+id+'-film.mp4']);
console.log(id,'scored and muxed');
