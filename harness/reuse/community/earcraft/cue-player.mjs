// Adapted from Goldfish in the Machine, MIT. See LICENSE and provenance.json.
  const V = (f, d, type = 'sine', vol = 0.08, slide = 0, delay = 0) => [f, d, type, vol, slide, delay];
// Original two-bar accompaniment. Interleave a bass pulse with a rising motif.
function phrase(root=196,beat=.28){
  return [0,5,9,7].flatMap((step,i)=>{
    const f=root*2**(step/12),t=i*beat*2;
    return [V(f/2,beat*2,'sine',.08,0,t),V(f*2,beat,'triangle',.035,0,t+beat/2),
      V(f*3,beat,'sine',.03,0,t+beat)];
  });
}
export const CUES = {
    tide: phrase(),
    add: [V(520, 0.08, 'triangle', 0.06)],
    remove: [V(360, 0.08, 'triangle', 0.05)],
    send: [V(300, 0.25, 'sine', 0.06, 500)],
    good: [V(660, 0.12, 'sine', 0.07), V(880, 0.18, 'sine', 0.07, 0, 0.09)],
    bad: [V(220, 0.3, 'sawtooth', 0.05, -90)],
    idk: [V(500, 0.12, 'triangle', 0.05, -120), V(380, 0.14, 'triangle', 0.05, 80, 0.12)],
    ask: [V(440, 0.07, 'square', 0.035), V(440, 0.07, 'square', 0.035, 0, 0.11)],
    tool: [V(180, 0.05, 'square', 0.05), V(240, 0.05, 'square', 0.05, 0, 0.06), V(320, 0.09, 'square', 0.05, 0, 0.12)],
    forget: [V(900, 0.5, 'sine', 0.03, -700)],
    hijack: [V(120, 0.5, 'sawtooth', 0.07, -40), V(127, 0.5, 'square', 0.04, -40)],
    summary: [520, 620, 740].map((f, i) => V(f, 0.08, 'triangle', 0.05, 0, i * 0.06)),
    win: [523, 659, 784, 1047].map((f, i) => V(f, 0.18, 'sine', 0.07, 0, i * 0.1)),
    lose: [V(330, 0.16, 'triangle', 0.07), V(247, 0.18, 'triangle', 0.07, 0, 0.12), V(165, 0.32, 'triangle', 0.07, 0, 0.24)],
    start: [V(392, 0.15, 'triangle', 0.07), V(523, 0.18, 'triangle', 0.07, 0, 0.08)],
    retry: [V(330, 0.12, 'triangle', 0.07), V(494, 0.16, 'triangle', 0.07, 0, 0.07)],
    coin: [V(1180, 0.05, 'square', 0.025), V(1570, 0.08, 'square', 0.025, 0, 0.05)],
    combo: [V(784, 0.07, 'triangle', 0.05), V(1046, 0.1, 'triangle', 0.05, 0, 0.05)],
    starLost: [V(620, 0.28, 'sine', 0.05, -320)],
    star1: [V(784, 0.14, 'triangle', 0.07), V(1175, 0.2, 'sine', 0.04, 0, 0.04)],
    star2: [V(880, 0.14, 'triangle', 0.07), V(1319, 0.2, 'sine', 0.04, 0, 0.04)],
    star3: [V(988, 0.16, 'triangle', 0.07), V(1480, 0.26, 'sine', 0.05, 0, 0.04), V(1976, 0.3, 'sine', 0.03, 0, 0.1)],
  };

/** Use an existing AudioContext or OfflineAudioContext. The caller chooses when a cue belongs. */
export function createCuePlayer({context,output=context?.destination,gain=0.9,cues=CUES,onCue=()=>{}}={}) {
  if(!context?.createOscillator || !output)throw TypeError('Provide an AudioContext and output');
  const master=context.createGain();master.gain.value=gain;master.connect(output);
  const voices=new Set(),buses=new Set(),current=new WeakMap();
  let disposed=false,muted=false,occurrence=0,level=gain;
  const finite=(n,label)=>{if(!Number.isFinite(n))throw TypeError(label+' must be finite');return n};
  function setGain(value){level=Math.max(0,finite(value,'gain'));master.gain.setValueAtTime(muted?0:level,context.currentTime)}
  function setMuted(value){muted=!!value;master.gain.setValueAtTime(muted?0:level,context.currentTime)}
  function play(name,{impact,at,pitch=1,timeScale=1,volume=1}={}) {
    if(disposed)throw Error('Cue player is disposed');
    const notes=cues[name];if(!Array.isArray(notes)||!notes.length)throw Error('Unknown cue '+name);
    if(finite(pitch,'pitch')<=0||finite(timeScale,'timeScale')<=0||finite(volume,'volume')<0)throw RangeError('Pitch/timeScale must be positive and volume nonnegative');
    const id=++occurrence,receipt={name,occurrence:id,scheduled:false,cancelled:false};
    if(impact){current.set(impact,id);impact.dataset.earcraftOccurrence=String(id)}
    const fire=()=>{
      if(disposed||impact&&current.get(impact)!==id){receipt.cancelled=true;return}
      const start=Math.max(context.currentTime,at===undefined?context.currentTime:finite(at,'at'));
      const bus=context.createGain();bus.connect(master);buses.add(bus);
      let end=start,remaining=notes.length;
      for(const [frequency,duration,type,amplitude,slide=0,delay=0] of notes){
        const f=Math.max(40,frequency*pitch),d=duration*timeScale,t=start+delay*timeScale;
        const osc=context.createOscillator(),g=context.createGain();
        osc.type=type;osc.frequency.setValueAtTime(f,t);
        if(slide)osc.frequency.exponentialRampToValueAtTime(Math.max(40,(frequency+slide)*pitch),t+d);
        g.gain.setValueAtTime(0.0001,t);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0001,amplitude*volume),t+Math.min(0.015*timeScale,d/2));
        g.gain.exponentialRampToValueAtTime(0.0001,t+d);
        osc.connect(g).connect(bus);voices.add(osc);
        osc.onended=()=>{voices.delete(osc);osc.disconnect();g.disconnect();if(--remaining===0){bus.disconnect();buses.delete(bus)}};
        osc.start(t);osc.stop(t+d+0.02*timeScale);end=Math.max(end,t+d+0.02*timeScale);
      }
      Object.assign(receipt,{scheduled:true,at:start,end,voices:notes.length});
      onCue({...receipt,bus});
    };
    if(impact && typeof requestAnimationFrame==='function')requestAnimationFrame(fire);else fire();
    return receipt;
  }
  function dispose(){
    if(disposed)return;
    disposed=true;
    for(const osc of voices){try{osc.stop()}catch{}osc.disconnect()}
    voices.clear();for(const bus of buses)bus.disconnect();buses.clear();master.disconnect();
  }
  setGain(gain);
  return {play,setGain,setMuted,dispose,output:master,get muted(){return muted},get disposed(){return disposed}};
}
