// Modal synthesis. Each tuple describes a partial's ratio, level and decay.
const bronze=[[1,.66,1],[2.01,.32,.64],[2.73,.19,.28],[4.13,.13,.16],[6.25,.06,.07]];
const horn=[[1,.76,1],[1.006,.28,1],[2,.2,.85],[3,.13,.72],[4,.065,.46]];
const scores={
  dock:[[0,587,.44],[.13,880,.72]],
  risk:[[0,233,.21],[.24,220,.28],[.52,196,.58]],
  lost:[[0,147,.91],[.4,110,1.16]],
  select:[[0,523,.16]]
};
export function createHarborBells(context,{output=context.destination,volume=.55}={}){
  const bus=context.createGain(),voices=new Set();
  bus.gain.value=volume;bus.connect(output);
  let muted=false;
  function mute(value){
    muted=!!value;
    bus.gain.setTargetAtTime(muted?0:volume,context.currentTime,.005);
  }
  function play(event,pan=0){
    if(muted||!Object.hasOwn(scores,event))return false;
    const t=context.currentTime+.005;
    if(voices.size>=4){
      const oldest=voices.values().next().value;
      oldest.gain.setTargetAtTime(0,t,.008);
      voices.delete(oldest);
    }
    const voice=context.createGain(),position=context.createStereoPanner();
    position.pan.value=Math.max(-1,Math.min(1,pan));
    voice.connect(position).connect(bus);
    voices.add(voice);
    let live=0;
    for(const [offset,pitch,duration] of scores[event]){
      const metal=event==='dock'||event==='select';
      for(const [ratio,level,tail] of metal?bronze:horn){
        const osc=context.createOscillator(),amp=context.createGain(),start=t+offset;
        const peak=start+(metal?.004:.043),end=peak+duration*tail;
        osc.frequency.setValueAtTime(pitch*ratio*(metal?1:.96),start);
        osc.frequency.linearRampToValueAtTime(pitch*ratio,peak);
        amp.gain.setValueAtTime(0,start);
        amp.gain.linearRampToValueAtTime(.17*level,peak);
        amp.gain.exponentialRampToValueAtTime(.00001,end);
        osc.connect(amp).connect(voice);
        live++;
        osc.onended=()=>{
          osc.disconnect();amp.disconnect();
          if(!--live){voices.delete(voice);voice.disconnect();position.disconnect()}
        };
        osc.start(start);osc.stop(end+.01);
      }
    }
    return true;
  }
  return {play,mute,dispose(){mute(true);bus.disconnect();voices.clear()}};
}
