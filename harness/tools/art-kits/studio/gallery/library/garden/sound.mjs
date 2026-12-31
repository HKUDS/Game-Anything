// Stereo waveguide strings, breath oscillator, modal chimes, water and insects.
// All envelopes use seconds. No soundfonts, recordings or network requests.
import {writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const dir=process.env.GA_STEMS_DIR||fileURLToPath(new URL('../media/',import.meta.url));
const ffmpeg=process.env.FFMPEG||'ffmpeg',rate=48000,tau=2*Math.PI;
let seed=418;
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const noise=()=>random()*2-1,sin=Math.sin,exp=Math.exp;
const pitch=n=>440*2**((n-69)/12);
function track(seconds){
  const n=seconds*rate;
  const channels=[new Float32Array(n),new Float32Array(n)];
  function add(at,len,vol,pan,tick){
    const L=vol*Math.sqrt((1-pan)*.5),R=vol*Math.sqrt((1+pan)*.5);
    const start=Math.round(at*rate);
    for(let i=0;i<len*rate&&start+i<n;i++){
      const t=i/rate;
      const v=tick(t,i)*Math.min(1,t*1400,(len-t)*38);
      channels[0][start+i]+=L*v;channels[1][start+i]+=R*v;
    }
  }
  function reverb(amount){
    for(let k=0;k<2;k++){
      const signal=channels[k],dry=signal.slice();
      for(const dt of [.0317,.0433,.0619,.0873,.1011,.1289]){
        const delay=Math.floor((dt+.0047*k)*rate),line=new Float32Array(delay);
        let lp=0;
        for(let i=0;i<n;i++){
          const j=i%delay;
          lp=.56*lp+.44*line[j];
          signal[i]+=lp*amount;line[j]=dry[i]+lp*.67;
        }
      }
    }
  }
  function save(id,peak){
    const data=Buffer.alloc(n*4);
    let max=0;
    for(const channel of channels)for(const v of channel)max=Math.max(max,Math.abs(v));
    for(let i=0;i<n;i++){
      const fade=Math.min(1,i/(rate*.045),(n-i)/(rate*.64));
      for(let k=0;k<2;k++)data.writeInt16LE(Math.round(32767*peak*channels[k][i]*fade/max),4*i+2*k);
    }
    execFileSync(ffmpeg,['-y','-loglevel','error','-f','s16le','-ar','48000','-ac','2','-i','pipe:0','-codec:a','libmp3lame','-b:a','256k',dir+id+'.mp3'],{input:data});
    console.log(id,seconds);
  }
  return {add,channels,reverb,save};
}
const music=track(24),bell=track(8),pond=track(8),night=track(8);
function string(at,key,gain,pan){
  const f=pitch(key),period=rate/f-.5;
  const delay=new Float32Array(Math.ceil(period)+2);
  // A pluck travelling in two directions along the string.
  const m=Math.floor(period);
  for(let i=0;i<m;i++){
    const u=i/m;
    delay[i]=((u<.21?u/.21:(1-u)/.79)-.5)*1.95+noise()*.073;
  }
  let last=0,body=0;
  music.add(at,4.8,gain,pan,(t,i)=>{
    const loc=i%delay.length,read=(loc-period*(1-.003*exp(-t*12))+delay.length)%delay.length;
    const ix=Math.floor(read),frac=read-ix;
    const val=i<m?delay[i]:delay[ix]*(1-frac)+delay[(ix+1)%delay.length]*frac;
    delay[loc]=.5*(last+val)*(.999-1.42/f);last=val;
    body+=.24*(val-body);
    return .62*body+.18*sin(tau*f*t)*exp(-t*2.5)+.07*sin(tau*f*2.007*t)*exp(-t*4.5);
  });
}
function breath(at,key,len,gain){
  let phase=0,hiss=0;
  music.add(at,len,gain,.21,(t)=>{
    const u=t/len;
    phase+=tau*pitch(key)*(1-.023*exp(-20*t)+.0038*sin(31*t)*u)/rate;
    hiss=hiss*.7+.3*noise();
    return (sin(phase)+.13*sin(phase*2)+.052*sin(phase*3)+.038*hiss)*sin(Math.PI*u)**.79;
  });
}
for(const [j,key] of [38,33,36,31,38,41,36,38].entries()){
  const at=.18+j*3;
  string(at,key,.39,-.28);string(at+.095,key+7,.2,-.17);
  music.add(at,4.85,.083,.02,t=>(sin(tau*pitch(key)*t)+.4*sin(tau*pitch(key+7)*t))*sin(Math.PI*t/4.85)**2);
}
for(const [t,key,v] of [[.54,62,1],[1.25,69,.72],[1.57,72,.61],[2.36,74,1],[3.74,69,.8],[4.4,67,.55],[5.28,62,.76],[6.23,60,.83],[7.11,64,.68],[7.38,67,.75],[8.31,69,1],[9.67,62,.7],[10.67,55,.85],[11.14,57,.6],[12.17,62,1],[13.65,69,.75],[14.04,74,.92],[15.28,77,.74],[15.68,74,.52],[16.3,72,.67],[17.14,69,.73],[18.16,67,.76],[19.69,64,.82],[20.56,60,.55],[21.18,62,.97],[21.28,69,.56],[21.39,74,.4]])string(t,key,v*.41,noise()*.26);
for(const [t,k,l] of [[4.9,69,1.44],[6.28,67,1.8],[8.03,64,.75],[8.7,62,2.1],[12.58,69,1.09],[13.6,72,1.65],[15.19,74,1.94],[17.07,72,.89],[17.86,67,1.32],[19.08,64,1.13],[20.18,62,2.68]])breath(t,k,l,.113);
music.reverb(.102);
for(const [t,hz,v] of [[.29,1054,1],[.69,1581,.51],[1.45,1330,.68],[3.57,1054,.61],[3.87,1183,.69],[5.54,1581,.52]]){
  const pan=noise()*.53;
  for(const [r,g,d] of [[1,.57,1.8],[1.003,.21,2.2],[2.73,.117,4.3],[5.13,.034,9]])
    bell.add(t,3.7,v*g,pan,t=>sin(tau*hz*r*t)*exp(-d*t)*Math.min(1,t*270));
}
bell.reverb(.092);
for(const layer of [night,pond])for(const pan of [-.74,.74]){
  let low=0,mid=0;
  layer.add(0,8,1,pan,t=>{
    low=.994*low+.006*noise();mid=.85*mid+.15*noise();
    return (low+.062*mid)*(.43+.1*sin(t*2+pan)+.115*sin(3*t+pan*4));
  });
}
for(let i=0;i<240;i++){
  const at=random()*7.86,f=480+random()**2*1760,amp=random()**4;
  pond.add(at,.15,.043*amp,noise()*.92,t=>sin(tau*f*t*(1+.73*t))*exp(-t*37));
}
for(const [t,f] of [[.71,631],[2.82,775],[3.3,524],[5.92,720]]){
  for(let j=0;j<7;j++){
    const hz=f*(1+j*.26);
    pond.add(t+j*.033,.23,.142/(1+j),-.32,t=>sin(tau*hz*(t+1.7*t*t))*exp(-23*t));
  }
}
for(let j=0;j<3;j++){
  const base=3170+627*j;
  for(let i=0;i<10;i++){
    const at=random()*7.37;
    for(let k=0;k<4;k++)night.add(at+k*.069,.049,.028-j*.005,j*.72-.68,t=>sin(tau*t*(base+1110*t))*sin(t*Math.PI/.049)**2);
  }
}
pond.reverb(.035);night.reverb(.041);
const mix=track(24);
for(const [a,start,level] of [[music,0,1],[pond,0,.36],[pond,7,.55],[pond,14,.26],[night,16,.33],[bell,1,.063],[bell,15.85,.09]]){
  for(let k=0;k<2;k++){
    const buf=a.channels[k];
    for(let i=0;i<buf.length;i++)mix.channels[k][i+start*rate]+=level*buf[i]*Math.min(1,i/(rate*.36),(buf.length-i)/(rate*.79));
  }
}
music.save('garden-strings',.86);bell.save('garden-chime',.72);pond.save('garden-pond',.78);night.save('garden-night',.78);mix.save('garden-mix',.88);
const clips=[0,1,2].map(i=>`file 'garden-${i}.mp4'`).join('\n');
if(!process.env.GA_STEMS_DIR)writeFileSync(dir+'garden.concat',clips);
if(!process.env.GA_STEMS_DIR)execFileSync(ffmpeg,['-loglevel','error','-y','-f','concat','-safe','0','-i',dir+'garden.concat','-i',dir+'garden-mix.mp3','-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','256k','-movflags','+faststart',dir+'garden-film.mp4']);
