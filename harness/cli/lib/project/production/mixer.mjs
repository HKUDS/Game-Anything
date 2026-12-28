// Insert between existing Web Audio sources and the game's own master gain.
export function mixer(context,destination,groups){
  const buses=new Map(),emitters=new Set();
  const amp=db=>10**(db/20);
  if(new Set(groups.map(g=>g.name)).size!==groups.length || groups.some(g=>!Number.isFinite(g.db)||g.db>0||g.db< -80))
    throw Error('Invalid mix groups');
  for(const {name,db} of groups){
    const input=context.createGain(),meter=context.createAnalyser();
    input.gain.value=amp(db);meter.fftSize=1024;
    input.connect(meter).connect(destination);
    buses.set(name,{input,meter,db,tokens:new Map()});
  }
  function bus(name){
    if(!buses.has(name))throw Error('Unknown mix bus '+name);
    return buses.get(name);
  }
  function move(node,p){
    if(![p.x,p.y,p.z].every(Number.isFinite))throw Error('Invalid location');
    for(const k of ['X','Y','Z'])node['position'+k].setValueAtTime(p[k.toLowerCase()],context.currentTime);
  }
  return {
    input:name=>bus(name).input,
    duck(name,token,db){
      if(!Number.isFinite(db)||db>0||db< -80)throw Error('Invalid attenuation');
      const b=bus(name);
      if(db===0)b.tokens.delete(token);else b.tokens.set(token,db);
      const gain=amp(b.db+Math.min(0,...b.tokens.values()));
      b.input.gain.setTargetAtTime(gain,context.currentTime,.012);
      return gain;
    },
    spatial(name,radius){
      const dest=bus(name).input;
      if(!(Number.isFinite(radius)&&radius>1))throw Error('Invalid radius');
      const node=context.createPanner();
      node.panningModel='equalpower';node.distanceModel='linear';node.maxDistance=radius;
      const split=context.createChannelSplitter(2),meters=[context.createAnalyser(),context.createAnalyser()];
      node.connect(split);
      meters.forEach((m,i)=>split.connect(m,i));
      node.connect(dest);emitters.add(node);
      return {input:node,move:p=>move(node,p),levels(){
        return meters.map(m=>{
          const samples=new Float32Array(m.fftSize);m.getFloatTimeDomainData(samples);
          return Math.sqrt(samples.reduce((s,x)=>s+x*x,0)/samples.length);
        });
      },dispose(){node.disconnect();split.disconnect();emitters.delete(node);}};
    },
    listen(position,forward,up){
      const l=context.listener;move(l,position);
      if(forward&&up)for(const k of ['X','Y','Z']){
        l['forward'+k].value=forward[k.toLowerCase()];l['up'+k].value=up[k.toLowerCase()];
      }
    },
    rms(name){
      const {meter}=bus(name),data=new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(data);
      return Math.sqrt(data.reduce((s,x)=>s+x*x,0)/data.length);
    },
    dispose(){
      for(const node of emitters)node.disconnect();
      for(const {input,meter} of buses.values()){input.disconnect();meter.disconnect();}
      emitters.clear();buses.clear();
    }
  };
}

// Own scheduled Web Audio sources by action. Undo must silence delayed starts too.
export function voicePool(limit=32){
  if(!Number.isInteger(limit)||limit<1)throw Error('Invalid voice limit');
  const active=new Map();
  function stop(source){
    if(!active.delete(source))return;
    try{source.stop();}finally{source.disconnect();}
  }
  function cancel(key){
    for(const [source,tag] of active)if(tag===key)stop(source);
  }
  return {cancel,get count(){return active.size;},track(source,key){
    if(active.has(source))throw Error('Duplicate voice');
    if(active.size>=limit)stop(active.keys().next().value);
    active.set(source,key);
    source.addEventListener('ended',()=>{active.delete(source);source.disconnect();},{once:true});
  },dispose(){for(const source of active.keys())stop(source);}};
}
