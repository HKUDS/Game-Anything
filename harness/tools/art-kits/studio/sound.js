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
