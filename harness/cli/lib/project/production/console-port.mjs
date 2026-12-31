function profile(target){
  const spec=config.profiles.find(p=>p.target===target);
  if(!spec)throw Error('Unknown platform');
  return spec;
}

// Storage bridge supplies read(key) -> string|null and atomic write(key,string).
// Do not share a session across user or device changes.
export function session(target,user,storage,{backup=false,migrate,validate=()=>true}={}){
  const spec=profile(target);
  if(typeof user!=='string'||!user)throw Error('Missing local user');
  const key=target+'/'+encodeURIComponent(user)+'/progress';
  let state='active',connected=true,revision=null;
  function connect(owner,online=true){
    if(owner!==user||state==='closed')throw Error('User changed');
    connected=Boolean(online);
  }
  function close(){
    if(state==='loading'||state==='saving')throw Error('Busy');
    state='closed';connected=false;
  }
  function input(button){
    if(!connected||state!=='active')return null;
    return ['accept','cancel','menu'].find(k=>spec[k]===button)??null;
  }
  const size=data=>new TextEncoder().encode(data).length;
  function decode(bytes){
    if(typeof bytes!=='string'||size(bytes)>config.quotaBytes)throw Error('Unreadable save');
    const payload=JSON.parse(bytes);
    if(payload?.user!==user||payload.target!==target||!Number.isSafeInteger(payload.version)||
        payload.version<1||payload.version>config.version||!Object.hasOwn(payload,'snapshot'))
      throw Error('Save mismatch');
    let value=payload.snapshot;
    if(payload.version!==config.version){
      if(!migrate)throw Error('Migration required');
      value=migrate(value,payload.version,config.version);
    }
    if(value===undefined||value instanceof Promise||validate(value)!==true)throw Error('Invalid save');
    return value;
  }
  let recovered=false;
  async function suspend(snapshot){
    if(state!=='active')throw Error('Already suspending or suspended');
    state='saving';
    try{
      const data=JSON.stringify({version:config.version,user,target,snapshot});
      if(!Object.hasOwn(JSON.parse(data),'snapshot'))throw Error('Missing snapshot');
      if(size(data)>config.quotaBytes)throw Error('Save over budget');
      decode(data);
      if(storage.commit){
        // Compare-and-swap adapters commit the backup in the same transaction.
        await storage.commit(key,revision,data,backup&&!recovered);
        revision=data;
      }else{
        if(backup&&!recovered){
          const previous=await storage.read(key);
          if(previous!==null){
            decode(previous);
            await storage.write(key+'.previous',previous);
          }
        }
        await storage.write(key,data);
      }
      recovered=false;
      state='suspended';
    }catch(error){state='active';throw error;}
  }
  async function resume(activeUser,{previousSave=false}={}){
    if(previousSave&&!backup)throw Error('No backup configured');
    if(state==='closed'||state==='saving'||state==='loading'||activeUser!==user)throw Error('Busy or user changed');
    const previous=state;
    state='loading';
    try{
      const latest=await storage.read(key);
      const bytes=previousSave?await storage.read(key+'.previous'):latest;
      if(bytes===null&&previous==='active'&&!previousSave){revision=null;state='active';return null;}
      const result=decode(bytes);
      revision=latest;
      recovered=previousSave;
      state='active';return result;
    }catch(error){state=previous;throw error;}
  }
  return {input,suspend,resume,connect,close,status:()=>state};
}

// Bind one signed-in player. Serialize OS notifications, even when the host
// delivers a resume while the save is pending. Never restore across users.
export function lifecycle(target,storage,{snapshot,restore,pause,...options}){
  let player,user,queue=Promise.resolve(),ready=false,connected=false,loaded=false;
  function gate(){
    ready=false;
    pause(true);
  }
  function dispatch(event){
    const {type,owner}=event;
    gate();
    const task=queue.then(async()=>{
      if(type==='open'){
        if(player)throw Error('Close the previous session');
        player=session(target,owner,storage,options);user=owner;connected=true;
      }
      if(!player||user!==owner)throw Error('User changed');
      if(type==='open'||type==='resume'||type==='recover'){
        // A repeated foreground notification must not discard a live game.
        if(type!=='resume'||!loaded||player.status()!=='active'){
          loaded=false;
          const data=await player.resume(owner,{previousSave:type==='recover'});
          await restore(data);
          loaded=true;
        }
      }else if(type==='suspend'||type==='signout'){
        if(!loaded&&type==='suspend')throw Error('Restore required');
        if(loaded&&player.status()==='active')await player.suspend(await snapshot());
        if(type==='signout'){player.close();player=null;user=null;}
      }else if(type==='disconnect'||type==='reconnect'){
        connected=type==='reconnect';player.connect(owner,connected);
      }else throw Error('Unknown lifecycle event');
      if(queue===settled&&loaded&&connected&&player?.status()==='active'){
        pause(false);ready=true;
      }
    });
    const settled=task.catch(()=>{});
    queue=settled;
    return task;
  }
  return {dispatch,input:(owner,button)=>ready&&owner===user?player.input(button):null};
}
