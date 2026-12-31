// The game owns audio permissions and transport. Mic capture is never requested here.
const loaded=new WeakMap();
export async function transmitter(source,send,onError){
  const context=source.context;
  if(context.sampleRate<16000||!context.audioWorklet||typeof onError!=='function')throw Error('Expected a 16 kHz+ worklet and error handler');
  if(!loaded.has(context))loaded.set(context,context.audioWorklet.addModule(new URL('./voice-worklet.mjs',import.meta.url)));
  await loaded.get(context);
  const node=new AudioWorkletNode(context,'ga-party-voice',{channelCount:1,channelCountMode:'explicit'});
  source.connect(node);
  node.connect(context.destination);
  let enabled=false,closed=false,seq=0,busy=false;
  const pending=[];
  function talk(active){
    enabled=active===true&&!closed;
    if(!enabled)pending.length=0;
    node.parameters.get('talk').setValueAtTime(enabled?1:0,context.currentTime);
  }
  node.port.onmessage=async({data})=>{
    if(!enabled)return;
    pending.push({action:'voice',seq:seq++,pcm:btoa(String.fromCharCode(...new Uint8Array(data)))});
    if(pending.length>6)pending.shift();
    if(busy)return;
    busy=true;
    try{while(enabled&&pending.length)await send(pending.shift());}
    catch(error){talk(false);onError(error);}
    finally{busy=false;}
  };
  return {talk,close(){
    if(closed)return;
    talk(false);closed=true;source.disconnect(node);node.disconnect();node.port.close();
  }};
}

// Create a receiver for each authorized speaker. A short playout delay lets a
// later poll fill a missing frame. Drop late frames and bound the queued sound.
export function receiver(destination,{delay=.06}={}){
  if(!Number.isFinite(delay)||delay<.02||delay>.2)throw Error('Invalid playout delay');
  const ctx=destination.context,playing=new Set(),seen=new Set();
  let start,base,closed=false,latest=-1;
  function push({pcm,seq}){
    if(closed||!Number.isSafeInteger(seq)||seq<0||seen.has(seq)||typeof pcm!=='string'||pcm.length!==856)return false;
    const raw=atob(pcm);
    if(raw.length!==640)return false;
    const now=ctx.currentTime;
    if(start===undefined||seq>latest&&now>start+(latest-base)*.02+.2){
      start=now+delay;base=seq;
    }
    const at=start+(seq-base)*.02;
    if(at<now||at>now+.4||playing.size>=24)return false;
    latest=Math.max(latest,seq);
    seen.add(seq);
    if(seen.size>128)seen.delete(seen.values().next().value);
    const buf=ctx.createBuffer(1,320,16000),samples=buf.getChannelData(0);
    const bytes=new DataView(Uint8Array.from(raw,c=>c.charCodeAt(0)).buffer);
    for(let i=0;i<320;i++)samples[i]=bytes.getInt16(i*2,true)/32768;
    const source=ctx.createBufferSource();
    source.buffer=buf;source.connect(destination);
    playing.add(source);
    source.onended=()=>{playing.delete(source);source.disconnect();};
    source.start(at);
    return true;
  }
  return {push,close(){
    closed=true;
    for(const node of playing){node.stop();node.disconnect();}
    playing.clear();
  }};
}
