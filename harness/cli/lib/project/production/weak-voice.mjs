// Mono Opus, 20 ms. One instance per authorized peer and party session.
import {transmitter} from './voice.mjs';
const encodeConfig={codec:'opus',sampleRate:16000,numberOfChannels:1,bitrate:20000,
  opus:{frameDuration:20000}};
const decodeConfig={codec:'opus',sampleRate:48000,numberOfChannels:1};
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));

export async function supported(){
  return !!(globalThis.AudioEncoder&&globalThis.AudioDecoder&&
    (await AudioEncoder.isConfigSupported(encodeConfig)).supported&&
    (await AudioDecoder.isConfigSupported(decodeConfig)).supported);
}
export function compressor(output,error,{redundancy=true}={}){
  let last,index=-1;
  const encoder=new AudioEncoder({error,output(chunk){
    const data=new Uint8Array(chunk.byteLength);
    chunk.copyTo(data);
    const opus=btoa(String.fromCharCode(...data)),seq=Math.round(chunk.timestamp/20000);
    const packet={action:'voice',seq,opus};
    if(redundancy&&last&&index+1===seq)packet.previous=last;
    last=opus;index=seq;
    output(packet);
  }});
  encoder.configure(encodeConfig);
  return {
    push({seq,pcm}){
      if(encoder.encodeQueueSize>8)return false;
      const audio=new AudioData({format:'s16',data:bytes(pcm),sampleRate:16000,
        numberOfChannels:1,numberOfFrames:320,timestamp:seq*20000});
      try{encoder.encode(audio);}finally{audio.close();}
      return true;
    },
    flush:()=>encoder.flush(),
    close(){if(encoder.state!=='closed')encoder.close();}
  };
}

export async function uplink(source,send,onError,options){
  if(!await supported())throw Error('Opus unavailable');
  let encoder,busy=false;
  const queue=[];
  function stop(){
    encoder?.close();encoder=null;queue.length=0;
    mic.talk(false);
  }
  function fail(e){stop();onError(e);}
  async function deliver(packet){
    queue.push(packet);
    if(queue.length>5)queue.shift();
    if(busy)return;
    busy=true;
    try{while(queue.length)await send(queue.shift());}
    catch(e){fail(e);}
    finally{busy=false;}
  }
  const mic=await transmitter(source,frame=>encoder?.push(frame),fail);
  return {talk(active){
    if(active!==true)return stop();
    if(!encoder)encoder=compressor(deliver,fail,options);
    mic.talk(true);
  },close(){stop();mic.close();}};
}

// Timestamp arguments are milliseconds on a local monotonic clock.
// Pull in order just before the playout deadline, never on packet arrival.
export function jitterBuffer({min=60,max=180}={}){
  if(!Number.isFinite(min)||!Number.isFinite(max)||min<40||max>300||max<min)throw Error('Invalid delay');
  const queue=new Map();
  const stats={late:0,duplicates:0,recovered:0,lost:0,played:0,resets:0,jitter:0,delay:min};
  let next,at,last=-1,arrival,started=false,tail=0;
  function push({seq,opus,previous},now){
    if(!Number.isSafeInteger(seq)||seq<0||!Number.isFinite(now)||seq>Number.MAX_SAFE_INTEGER/20000||typeof opus!=='string'||opus.length>344)return false;
    if(next===undefined||seq>last&&(now-arrival>200||seq-last>24||at<now-300)){
      if(next!==undefined){stats.resets++;stats.delay=Math.min(max,min+Math.ceil(stats.jitter*3/20)*20);}
      queue.clear();tail=0;next=seq;at=now+stats.delay;started=false;
      last=seq;arrival=now;
    }
    if(seq<next){
      if(started||next-seq>3||at-20*(next-seq)<=now){stats.late++;return false;}
      at-=20*(next-seq);next=seq;
    }
    if(queue.has(seq)){stats.duplicates++;return false;}
    if(seq-next>32)return false;
    if(seq>last){
      stats.lost+=tail;tail=0;
      const drift=Math.abs(now-arrival-20*(seq-last));
      stats.jitter+=(drift-stats.jitter)/16;
      const target=Math.min(max,min+Math.ceil(stats.jitter*3/20)*20);
      if(target>stats.delay){at+=target-stats.delay;stats.delay=target;}

      last=seq;arrival=now;
    }
    queue.set(seq,{opus,previous});
    return true;
  }
  function pull(now){
    const ready=[];
    while(next<=last+3&&at<=now+25){
      const packet=queue.get(next),backup=queue.get(next+1)?.previous;
      const opus=packet?.opus??backup;
      if(next>last)tail++;
      else if(!opus)stats.lost++;
      else if(!packet)stats.recovered++;
      else stats.played++;
      ready.push({seq:next,at,opus});
      queue.delete(next++);at+=20;started=true;
    }
    return ready;
  }
  return {push,pull,stats:()=>({...stats,queued:queue.size})};
}

export function downlink(destination,onError,{manual=false,...options}={}){
  const ctx=destination.context,queue=jitterBuffer(options),playing=new Set(),schedule=new Map();
  let lastMiss,prior,loss=0,closed=false,timer,missed=0;
  function play(buffer,at,gain){
    if(closed||!buffer)return;
    if(at<ctx.currentTime||playing.size>=32){lastMiss=[at,ctx.currentTime,playing.size];missed++;return;}
    const node=ctx.createBufferSource(),volume=ctx.createGain();
    node.buffer=buffer;volume.gain.value=gain;
    node.connect(volume).connect(destination);
    playing.add(node);
    node.onended=()=>{playing.delete(node);node.disconnect();volume.disconnect();};
    node.start(at);
  }
  const decoder=new AudioDecoder({error:e=>{close();onError(e);},output(audio){
    try{
      const at=schedule.get(audio.timestamp);
      schedule.delete(audio.timestamp);
      if(closed||at===undefined)return;
      // Some decoders trim Opus lookahead on the first frame.
      if(audio.numberOfChannels!==1||audio.numberOfFrames>audio.sampleRate/50){missed++;return;}
      const buf=ctx.createBuffer(1,audio.numberOfFrames,audio.sampleRate);
      audio.copyTo(buf.getChannelData(0),{planeIndex:0,format:'f32-planar'});
      prior=buf;play(buf,at+.02-buf.duration,1);
    }finally{audio.close();}
  }});
  decoder.configure(decodeConfig);
  function pump(now=ctx.currentTime*1000){
    if(closed)return;
    for(const {seq,at,opus} of queue.pull(now)){
      if(!opus){if(++loss<=3)play(prior,at/1000,.55**loss);continue;}
      loss=0;
      if(schedule.size>=16){missed++;continue;}
      const timestamp=seq*20000;
      schedule.set(timestamp,at/1000);
      decoder.decode(new EncodedAudioChunk({type:'key',timestamp,duration:20000,data:bytes(opus)}));
    }
  }
  if(!manual)timer=setInterval(pump,5);
  function close(){
    closed=true;clearInterval(timer);schedule.clear();prior=null;
    if(decoder.state!=='closed')decoder.close();
    for(const node of playing){node.stop();node.disconnect();}
    playing.clear();
  }
  return {push:(packet,now=ctx.currentTime*1000)=>!closed&&queue.push(packet,now),
    pump,flush:()=>decoder.flush(),stats:()=>({...queue.stats(),missed,lastMiss}),close};
}
