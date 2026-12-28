// Coordinates are in the camera parent's space. Aim points are in world space.
export function sequence(camera,shots,{lock,caption,pose,cue=()=>{}}){
  const valid=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
  let duration=0;
  if(!shots.length)throw Error('Empty timeline');
  const track=structuredClone(shots).map(s=>{
    if(!Number.isFinite(s.duration)||s.duration<=0 || ![s.from,s.to,s.aim].every(valid)||
      !Number.isFinite(s.fov)||s.fov<5||s.fov>160)throw Error('Invalid shot');
    const start=duration;duration+=s.duration;return {...s,start};
  });
  const revision=JSON.stringify(track);
  let saved,release,elapsed=0,paused=false,last=-1;
  function stop(){
    if(!saved)return;
    camera.position.copy(saved.position);camera.quaternion.copy(saved.quaternion);
    camera.fov=saved.fov;camera.updateProjectionMatrix();
    saved=null;
    try{caption('');pose(null,0);}finally{release();}
  }
  function seek(time,events=false){
    if(!saved||!Number.isFinite(time)||time<0||time>duration)return false;
    if(time===duration){stop();return true;}
    elapsed=time;
    const i=track.findLastIndex(s=>s.start<=time),s=track[i];
    const age=time-s.start,t=age/s.duration,k=t*t*(3-2*t);
    try{
      camera.position.set(...s.from.map((x,j)=>x+(s.to[j]-x)*k));
      camera.lookAt(...s.aim);camera.fov=s.fov;camera.updateProjectionMatrix();
      caption(s.line);pose(s.pose,age);
      if(events && last!==i)cue(s,age);
      last=i;
    }catch(e){stop();throw e;}
    return true;
  }
  return {duration,stop,seek,get active(){return !!saved;},get time(){return elapsed;},
    checkpoint(){return saved?{revision,elapsed,paused}:null;},
    play(checkpoint=null){
      if(saved)return false;
      if(checkpoint!==null && (checkpoint?.revision!==revision||typeof checkpoint.paused!=='boolean'||
        !Number.isFinite(checkpoint.elapsed)||checkpoint.elapsed<0||checkpoint.elapsed>=duration))
        throw Error('Stale timeline checkpoint');
      release=lock();
      if(typeof release!=='function')throw Error('Control lock must return a release callback');
      saved={position:camera.position.clone(),quaternion:camera.quaternion.clone(),fov:camera.fov};
      paused=checkpoint?.paused??false;last=-1;return seek(checkpoint?.elapsed??0,checkpoint===null);
    },
    pause(on=true){paused=on;},
    advance(dt){return !paused&&dt>=0&&Number.isFinite(dt)&&seek(Math.min(duration,elapsed+dt),true);}
  };
}
