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
import {sets} from './list.js';
const motifs=[
 [7,12,14,16,14,9,7,4],[0,4,7,11,14,16,11,7],[12,15,19,14,10,7,5,3],[7,10,12,15,17,15,12,5],
 [0,7,12,14,16,19,16,9],[12,9,7,4,7,12,16,14],[4,2,7,9,14,12,7,2],[7,12,16,19,21,19,14,12],
 [12,7,5,0,3,7,10,5],[7,12,14,12,7,5,3,0],[2,7,9,12,9,7,2,4],[15,12,7,5,10,12,5,7],
 [4,7,11,14,12,7,4,2],[7,9,7,4,2,7,12,16],[3,7,10,14,15,12,10,5],[12,11,9,7,4,7,9,2],
 [4,7,9,11,12,16,14,9],[12,9,16,14,12,7,9,4],[7,11,12,19,16,12,11,7],[0,7,4,12,9,14,11,12]
];
for(const [index,cfg] of sets.entries()){
  const {id,key,style}=cfg;
  if(process.argv.length>2&&!process.argv.slice(2).includes(id))continue;
  seed=cfg.seed;
  const music=track(24),env=track(24),mix=track(24);
  const motif=motifs[index],ink=style==='水墨',east=style==='古风'||ink,anime=style==='日漫';
  const major=!motif.some(n=>n===3||n===15);
  const bass=major?[0,7,-3,5,0,5,7,0]:[0,-2,-4,-5,0,3,-2,0];
  function note(at,n,len,volume,pan,kind){
    const f=tau*pitch(n);
    music.add(at,len,volume,pan,t=>{
      const phase=f*t,u=t/len;
      if(kind==='pad')return (sin(phase)+.36*sin(phase*1.5012)+.13*sin(phase*2.003))*sin(Math.PI*u)**1.5;
      if(kind==='flute')return (sin(phase+.28*sin(t*32)*u-.63*exp(-21*t))+.142*sin(2*phase)+.016*noise())*sin(Math.PI*u)**.83;
      const q=kind==='piano'?2.003:kind==='qin'?3.01:2.737;
      return (sin(phase)+.4*sin(phase*2.001)*exp(-4*t)+.24*sin(phase*q)*exp(-6*t)+.072*noise()*exp(-62*t))
        *Math.min(1,t*(kind==='qin'?347:109))*exp(-4.2*u)*(1-u);
    });
  }
  const voice=east?'qin':anime||style==='风景插画'?'piano':'bell';
  const rhythm=[[.06,.87,1.68,2.35],[.09,.57,1.44,2.24],[.1,1.07,1.56,2.16],[.08,.77,1.08,2.12]][index%4];
  for(let bar=0;bar<8;bar++){
    const t=bar*3,b=key+bass[bar],pan=noise()*.38;
    note(t,b-12,4.23,.29,-.14,'pad');
    note(t+.11,b-5,3.82,.14,.28,'pad');
    note(t+.06,b,3.75,.244,-.3,voice);
    if(!ink)for(let j=1;j<6;j++)note(t+j*.5,b+[0,7,12,19,12,7][j],1.9,.093,.46,voice);
    for(let i=0;i<4;i++){
      if(bar===7&&i>0||ink&&i%2===1||!anime&&i===3&&bar%2===1)continue;
      const degree=bar===7?12:motif[(i+bar*3+(bar>3?2:0))%8];
      note(t+rhythm[i],key+degree,ink?3.8:2.1,.31,pan,voice);
    }
    if(east&&bar%2===1)note(t+.29,key+(bar===7?12:motif[(bar*3+1)%8]),2.67,.139,.31,'flute');
    if(anime||id==='rain'||id==='viaduct'){
      for(let i=0;i<4;i++){
        music.add(t+i*.75,.23,.16,0,t=>sin(tau*(87*t-103*t*t))*exp(-22*t));
        music.add(t+i*.75+.37,.12,.028,.22,t=>noise()*exp(-51*t));
      }
    }
  }
  music.reverb(ink?.149:.099);
  const water=['falls','canal','sail','beacon','glass','rain'].includes(id);
  for(const pan of [-.8,.8]){
    let slow=0,mid=0,high=0;
    const cycle=.21+random()*.51;
    env.add(0,24,1,pan,t=>{
      slow=.995*slow+.005*noise();mid=.91*mid+.09*noise();high=.55*high+.45*noise();
      return (.62*slow+(water?.19:.065)*mid+(id==='rain'||id==='falls'?.095:.009)*high)*(.62+.17*sin(t*cycle+pan)+.112*sin(t*1.7-pan));
    });
  }
  function ring(t,f,v,d,pan){
    for(const [mult,level,decay] of [[1,1,2.8],[1.006,.31,3],[2.71,.19,7],[3.98,.08,8]])
      env.add(t,d,v*level,pan,t=>sin(tau*f*mult*t)*exp(-t*decay/d)*Math.min(1,t*220));
  }
  if(water)for(let i=0;i<(id==='rain'?1900:260);i++){
    const f=460+random()*1500;
    env.add(random()*23.9,.142,random()**4*(id==='rain'?.073:.12),noise(),t=>sin(tau*f*(t+1.8*t*t))*exp(-t*43));
  }
  if(['beacon','cranes','glass','bamboo','sail'].includes(id))for(let j=0;j<7;j++){
    const at=.7+random()*21.4,f=(id==='cranes'||id==='beacon'?710:1690)+random()*400,pan=noise()*.76;
    for(let n=0;n<3;n++)env.add(at+n*.21,.19,.062,pan,t=>sin(tau*f*(t+.44*t*t)+4*sin(t*48))*sin(t*Math.PI/.19));
  }
  if(['palace','pagoda','shrine','coast','dome','plum'].includes(id)){
    const f={pagoda:138,palace:942,shrine:1245,coast:836,dome:380,plum:1452}[id];
    for(let j=0;j<5;j++){
      const at=.5+j*4.48+random();
      ring(at,f,.157,3.8,-.3);
      if(id!=='pagoda')ring(at+.43,f*1.5,.09,1.76,.4);
    }
  }
  if(id==='lodge'||id==='plum'||id==='bamboo')for(let j=0;j<200;j++){
    const freq=230+random()*680;
    env.add(random()*24,.075,random()*.15,noise(),t=>(noise()+sin(tau*freq*t))*exp(-137*t));
  }
  if(['tram','viaduct','mill','coast','island','rain','roof'].includes(id)){
    const step=id==='viaduct'?.43:id==='coast'?.61:1.7;
    for(let j=0;j*step<24;j++){
      const at=j*step;
      if(step<1)for(const offset of [0,.113])env.add(at+offset,.14,.18,0,t=>(sin(721*t)+.61*noise())*exp(-35*t));
      else env.add(at,1.66,.044,Math.sin(at*.4),t=>(sin(tau*(48+index)*t)+.47*noise())*sin(t*Math.PI/1.66)**2);
    }
  }
  if(['island','mill','roof'].includes(id))for(let j=0;j<62;j++){
    const at=random()*23,f=2640+random()*2000,p=noise();
    for(let k=0;k<4;k++)env.add(at+k*.09,.07,.029,p,t=>sin(tau*f*t)*sin(Math.PI*t/.07)**2);
  }
  env.reverb(.042);
  for(let k=0;k<2;k++)for(let i=0;i<24*rate;i++)mix.channels[k][i]=music.channels[k][i]+env.channels[k][i]*.61;
  music.save(id+'-score',.81);env.save(id+'-ambient',.77);mix.save(id+'-mix',.86);
  const base=dir+id;
  if(!process.env.GA_STEMS_DIR)writeFileSync(base+'.concat',[0,1,2].map(i=>`file '${id}-${i}.mp4'`).join('\n'));
  if(!process.env.GA_STEMS_DIR)execFileSync(ffmpeg,['-loglevel','error','-y','-f','concat','-safe','0','-i',base+'.concat','-i',base+'-mix.mp3','-c:v','copy','-c:a','aac','-b:a','224k','-movflags','+faststart',base+'-film.mp4']);
}
