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
function note(a,at,key,gain,pan,duration=3.9){
 const f=pitch(key),phase=random()*tau;
 a.add(at,duration,gain,pan,t=>{
  const envelope=(1-exp(-145*t))*exp(-t*(key<55?.82:1.41));
  return envelope*(.68*sin(tau*f*t)+.26*sin(tau*f*1.0015*t+phase)+.29*sin(tau*f*2.002*t)*exp(-t)+.14*sin(tau*f*3.009*t)*exp(-t*3.6)+.08*sin(tau*f*4.013*t)*exp(-t*6));
 });
}
function room(a,n){
 for(const pan of [-.8,.8]){
  let lo=0,mid=0;
  a.add(0,n,.21,pan,t=>{
   const v=noise();
   lo=lo*.989+.011*v;mid=.72*mid+.28*v;
   return (lo+.05*mid)*(.62+.23*sin(t*1.9+pan)+.12*sin(3*t));
  });
 }
}
for(const id of ['autumn','sunset']){
 if(process.argv[2]&&process.argv[2]!==id)continue;
 const court=id==='autumn',len=court?24:12,fx=track(len),score=track(len),mix=track(len);
 room(fx,len);
 if(court){
  for(const at of [.47,1.08,1.65]){
   for(const [hz,g] of [[108,.35],[266,.24],[549,.18],[1397,.057],[2287,.042]]){
    fx.add(at,1,.8*g,.16,t=>sin(hz*t*tau)*exp(-(hz<500?22:9)*t));
   }
  }
  for(const pan of [-.57,.59]){
   let lp=0;
   fx.add(1.6+.2*pan,3.4,.15,pan,t=>{
    lp=.89*lp+.11*noise();
    return (lp+.39*sin(721*t+9*sin(t*7)+sin(t*41))+.11*sin(1691*t+7*sin(t*14)))*sin(Math.PI*t/3.4)**2*(.73+.22*sin(t*37));
   });
  }
  for(let j=0;j<384;j++){
   const at=3.15+random()*11.6,hz=385+random()**2*1430;
   fx.add(at,.23,.056*random()**3,noise()*.7,t=>sin(tau*t*hz*(1+.93*t))*exp(-24*t));
  }
  for(const at of [6.1,8.41,10.2,12.1,13.2]){
   for(let j=0;j<6;j++)fx.add(at+j*.029,.28,.097/(1+j),-.3,t=>sin(tau*(480+92*j)*t*(1+1.58*t))*exp(-21*t));
  }
  for(let j=0;j<16;j++)for(let k=0;k<4;k++)fx.add(18+j*.38+k*.056,.042,.009,cosine(j),t=>sin(tau*t*(3370+1670*t))*sin(t*Math.PI/.042)**2);
  for(const [j,k] of [38,33,36,31,34,36,38,26].entries()){
   note(score,j*3+.2,k,.23,-.24);note(score,j*3+.32,k+7,.13,.25);
  }
  for(const [at,k] of [[.24,62],[2.16,69],[3,72],[3.36,74],[4.6,69],[6.12,67],[7.62,62],[8.48,60],[9,62],[10.52,55],[11.96,60],[12.45,62],[14.3,69],[15.76,67],[16.52,64],[17.2,62],[18.09,60],[18.45,64],[18.77,67],[20.25,57],[21.05,62],[21.21,69]])note(score,at,k,.157,noise()*.4);
 }else{
  for(let j=0;j<5;j++){
   let low=0;
   const pass=2.7+j;
   fx.add(pass-2,4.5,.55,(j-2)*.13,t=>{
    low=low*.966+noise()*.034;
    return (low+.053*sin(tau*(101*t-1.4*t*t))+.024*sin(tau*(560*t-6*t*t)))*sin(t*Math.PI/4.5)**2;
   });
   for(const dt of [0,.13,.63,.76])for(const [hz,v] of [[89,.23],[188,.09],[842,.039]]){
    fx.add(pass+dt,.29,v,dt-.4,t=>(sin(tau*hz*t)+.46*noise())*exp(-29*t));
   }
  }
  for(const [j,keys] of [[45,52,59,64,71,76],[42,49,57,61,68,73],[38,45,54,61,66,69],[40,47,56,59,64,71],[45,52,59,64,69,76],[40,47,56,64,68,71]].entries()){
   keys.forEach((k,l)=>note(score,j*2+l*.225,k,l<2?.23:.139,l*.14-.4));
  }
 }
 score.reverb(.115);fx.reverb(.063);
 for(let k=0;k<2;k++)for(let j=0;j<len*rate;j++)mix.channels[k][j]=score.channels[k][j]+fx.channels[k][j]*(court?.76:.51);
 mix.save(id+'-mix',.85);fx.save(id+'-effects',.78);score.save(id+'-score',.81);
 const list=Array.from({length:court?5:1},(_,j)=>"file '"+id+"-"+j+".mp4'").join('\n');
 if(!process.env.GA_STEMS_DIR)writeFileSync(dir+id+'.concat',list);
 if(!process.env.GA_STEMS_DIR)execFileSync(ffmpeg,['-loglevel','error','-y','-f','concat','-safe','0','-i',dir+id+'.concat','-i',dir+id+'-mix.mp3','-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','256k','-movflags','+faststart',dir+id+'-film.mp4']);
}
function cosine(j){return Math.cos(j)*.76}
