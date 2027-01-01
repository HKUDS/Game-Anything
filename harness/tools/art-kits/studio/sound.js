// Mono, deterministic PCM. No autoplay, remote voices, samples or network dependencies.
export const rate=24000;
const tau=2*Math.PI;
function compose(kind,duration){
  const a=new Float32Array(Math.round(rate*duration));
  let seed=13;
  const noise=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/2147483648-1);
  function add(at,length,fn){
    const start=Math.round(rate*at);
    for(let i=0;i<rate*length && start+i<a.length;i++){
      const t=i/rate;
      a[start+i]+=fn(t,t/length)*Math.min(1,t*300,(length-t)*100);
    }
  }
  function bell(at,hz,vol,len=.85){
    add(at,len,t=>vol*(Math.sin(tau*hz*t)+.27*Math.sin(tau*2.01*hz*t)*Math.exp(-9*t)+.12*Math.sin(tau*3.99*hz*t))*Math.exp(-4.6*t/len));
  }
  if(kind==='shore'){
    let low=0,mid=0;
    add(0,duration,(t,u)=>{
      low=.984*low+.016*noise();mid=.85*mid+.15*noise();
      return (.19*mid+low*1.45)*(.6+.4*Math.cos(t*tau*.5))*Math.sin(Math.PI*u);
    });
    for(const at of [.6,.76,2.2,2.38])add(at,.16,(t,u)=>.047*Math.sin(tau*(1900*t+2700*t*t))*Math.sin(Math.PI*u));
  }else if(kind==='steps'){
    for(let i=0;i<5;i++){
      const at=i*.39;
      add(at,.18,t=>(.48*Math.sin(tau*((119+i%2*15)*t-162*t*t))+.24*noise())*Math.exp(-35*t));
      for(let j=0;j<14;j++)add(at+.045+j*.008,.018,t=>.11*noise()*Math.exp(-125*t));
    }
  }else if(kind==='sound-pickup'){
    [660,990,1320].forEach((f,i)=>bell(i*.075,f,.35,.53));
  }else if(kind==='score'){
    const notes=[64,67,71,74,72,71,67,62,60,64,69,72,71,67,64,62];
    const pitch=n=>440*2**((n-69)/12);
    notes.forEach((n,i)=>{
      bell(i*.32,pitch(n),.21,.91);
      if(i%4===0)for(const k of [0,7,12])bell(i*.32,pitch([40,36,33,31][i/4]+k),.14,1.85);
    });
  }else{
    // A tiny character saying two pitched, vowel-like syllables.
    for(const [at,base,f1,f2] of [[0,228,740,1250],[.21,313,370,2250]]){
      add(at,.24,(t,u)=>{
        let v=0;
        for(let h=1;h<=13;h++){
          const f=h*base;
          const gain=.32/h+Math.exp(-(((f-f1)/160)**2))+.52*Math.exp(-(((f-f2)/220)**2));
          v+=gain*Math.sin(tau*f*(t+.014*Math.sin(12*t)));
        }
        return v*.36*Math.sin(Math.PI*u);
      });
    }
  }
  return a;
}
export function wav(pcm){
  const b=new ArrayBuffer(44+pcm.length*2),v=new DataView(b);
  const word=(i,s)=>[...s].forEach((c,k)=>v.setUint8(i+k,c.charCodeAt(0)));
  word(0,'RIFF');v.setUint32(4,b.byteLength-8,true);word(8,'WAVEfmt ');
  v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
  v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);
  word(36,'data');v.setUint32(40,pcm.length*2,true);
  pcm.forEach((x,i)=>v.setInt16(44+i*2,Math.round(32767*Math.max(-1,Math.min(1,x))),true));
  return new Uint8Array(b);
}
export const items=[
  ['shore','海浪与鸟鸣',4],['steps','碎石脚步',1.92],['sound-pickup','拾取音效',.72],
  ['score','旅行配乐',5.7],['voice','角色招呼声',.5]
].map(([id,name,duration])=>({id,name,duration,group:'audio',samples:()=>compose(id,duration)}));

// Optional dialogue. Never send text to a network voice. Always provide visible subtitles.
export function speakLocal(text,lang='zh-CN',synth=globalThis.speechSynthesis){
  const voices=synth?.getVoices().filter(v=>v.localService)??[];
  const voice=voices.find(v=>v.lang===lang)??voices.find(v=>v.lang.split('-')[0]===lang.split('-')[0]);
  if(!voice||!text.trim())return false;
  const line=new SpeechSynthesisUtterance(text);
  line.voice=voice;line.lang=voice.lang;
  synth.speak(line);
  return true;
}

// Eight bars per cue. Write tails and two early reflections around the ring
// so the last chord continues through the first downbeat.
function soundtrack({bpm,bass,melody,voice,duration}){
  const beat=60/bpm,pcm=new Float32Array(Math.round(duration*rate));
  function note(start,key,beats,volume,kind){
    const length=beat*beats,f=440*2**((key-69)/12),at=Math.round(start*beat*rate);
    for(let i=0;i<length*rate;i++){
      const t=i/rate,u=t/length,p=t*tau*f;
      let v;
      if(kind==='pad'){
        v=(Math.sin(p)+.32*Math.sin(p*1.501)+.23*Math.sin(p*2.003))*Math.sin(Math.PI*u)**2;
      }else if(kind==='flute'){
        const q=p+.24*Math.sin(t*31)*u+.14*Math.exp(-28*t);
        v=(Math.sin(q)+.19*Math.sin(2*q))*Math.sin(Math.PI*u)**.7;
      }else{
        const pluck=kind==='silk';
        v=(Math.sin(p)+.43*Math.sin(2.002*p)*Math.exp(-4*t)+.21*Math.sin((pluck?3.01:4.02)*p)*Math.exp(-7*t))
          *Math.min(1,t*(pluck?360:83))*Math.exp(-5*u)*(1-u);
      }
      v*=volume;
      const pos=(at+i)%pcm.length;
      pcm[pos]+=v;pcm[(pos+6360)%pcm.length]+=.19*v;pcm[(pos+10632)%pcm.length]+=.09*v;
    }
  }
  bass.forEach((key,bar)=>{
    const at=bar*4;
    note(at-1+32,key,6,.36,'pad');
    note(at+32,key+7,5,.21,'pad');
    if(voice!=='flute'){
      [12,19,24,19].forEach((k,j)=>note(at+j*.75,key+k,2,.15,voice));
    }else note(at+.25,key+12,4,.29,'silk');
    melody[bar].forEach(([offset,n,len])=>note(at+offset,n,len,.41,voice));
  });
  let peak=0;
  for(const v of pcm)peak=Math.max(peak,Math.abs(v));
  return pcm.map(v=>v*.72/peak);
}
for(const score of [
  {id:'lantern-song',name:'灯市小调',pair:'lantern-lake',tags:'国风 古风 中国风 民乐 弹拨 轻快',bpm:96,voice:'silk',
   bass:[38,43,40,45,38,43,45,38],melody:[
    [[0,69,2],[.75,71,1],[1,74,2],[2.5,76,1],[3,74,2]],[[.5,71,2],[1.5,69,1],[2,67,3]],
    [[0,64,2],[1,67,2],[1.75,69,1],[2.5,71,2]],[[0,69,3],[3,64,1],[3.5,67,1]],
    [[0,69,1],[.5,74,2],[1.5,76,1],[2,78,2],[3,76,1]],[[0,74,2],[1,71,2],[2.5,67,2]],
    [[0,64,1],[.5,67,1],[1,69,2],[2,71,2],[3,69,2]],[[0,62,4],[2.75,64,1],[3.5,66,1]]]},
  {id:'ink-song',name:'远岫回声',pair:'ink-river',tags:'水墨 古风 国画 山水 笛 箫 冥想 安静',bpm:60,voice:'flute',
   bass:[38,38,36,33,34,36,33,38],melody:[
    [[.5,69,1.6],[2,72,2.4]],[[.6,69,.65],[1.2,67,2]],[[0,64,2.6],[3,67,.75]],[[0,62,3]],
    [[1,65,1],[2,69,2]],[[.25,72,1.4],[1.5,74,2.2]],[[0,72,1],[1,69,1.5],[2.5,67,1]],[[0,62,3.3]]]},
  {id:'alpine-song',name:'冰川晨光',pair:'alpine-lake',tags:'写实 自然 风景 雪山 环境 电影 钢琴 治愈 ambient',bpm:80,voice:'felt',
   bass:[41,36,45,43,41,40,38,43],melody:[
    [[0,72,3],[2,76,3]],[[1,79,3],[3,76,2]],[[0,71,3],[2,72,2]],[[0,67,4]],
    [[.5,69,2],[1.5,72,2],[2.5,79,2]],[[0,83,3],[2,79,2]],[[0,77,2],[1,76,2],[2,74,3]],[[0,71,3],[3,67,2]]]}
]){
  score.duration=32*60/score.bpm;
  items.push({...score,loop:true,group:'audio',samples:()=>soundtrack(score)});
}
