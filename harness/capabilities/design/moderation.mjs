import {hash,open,transaction,requireValue as check} from '../../cli/lib/workshop/store.mjs';

// The reviewed recipe is a fixed seed. Only append operations from local sessions
// can change this copy. Each write replays the same rules as the offline SDK.
export function moderation(host,dir,{reviewVersion,...input}){
  const base=hash(JSON.stringify(input));
  const {map,owner,publisher,editors,reviewers}=input;
  const team=new Set([owner,publisher,...editors,...reviewers]);
  const db=open(dir,'moderation.sqlite');
  const read=()=>db.prepare('SELECT base,source FROM maps WHERE id=?').get(map);
  try{
    db.exec('CREATE TABLE IF NOT EXISTS maps(id TEXT PRIMARY KEY,base TEXT NOT NULL,source TEXT NOT NULL)');
    db.prepare('INSERT OR IGNORE INTO maps VALUES(?,?,?)').run(map,base,JSON.stringify(input));
    const saved=read();
    check(saved.base===base,'Different UGC seed for this map. Use its original recipe or a fresh private directory',409);
    // A valid seed can still have unsigned decisions appended by an older server.
    if(saved.source!==JSON.stringify(input)){
      try{render(JSON.parse(saved.source));}
      catch(error){
        if(error.exit===2||error instanceof SyntaxError)
          check(false,'Stored history failed validation. Export with ugc/recover.mjs before re-review. '+error.message,409);
        throw error;
      }
    }
  }catch(error){db.close();throw error;}

  function render(source){
    const {files}=host.invoke('ugc','build',source);
    const data=name=>JSON.parse(files.find(f=>f.name===name)?.content??'null');
    const {versions,review}=data('history.json');
    return {manifest:data('manifest.json'),release:data('release.json'),versions,review};
  }
  function request(user,body){
    if(body.op==='release'){
      const {manifest,release}=render(JSON.parse(read().source));
      return {manifest,release};
    }
    check(team.has(user),'Map team required',403);
    if(body.op==='review'){
      const source=JSON.parse(read().source);
      check(Number.isSafeInteger(body.version)&&body.version>=1&&body.version<=1+
        source.events.filter(e=>e.action==='edit').length,'Unknown review version');
      const {review}=render({...source,reviewVersion:body.version});
      return {revision:source.events.length,...review};
    }
    if(body.op==='source'){
      const source=JSON.parse(read().source);
      return {revision:source.events.length,source,versions:render(source).versions};
    }
    const event=body.event;
    check(body.op==='append'&&event&&typeof event==='object'&&!Array.isArray(event)&&
      !Object.hasOwn(event,'actor'),'Supply an event without actor');
    return transaction(db,()=>{
      const source=JSON.parse(read().source);
      check(body.revision===source.events.length,'Stale map history. Read source before retrying',409);
      source.events.push({...event,actor:user});
      try{render(source);}
      catch(error){
        if(error.exit===2)check(false,error.message);
        throw error;
      }
      db.prepare('UPDATE maps SET source=? WHERE id=?').run(JSON.stringify(source),map);
      return {revision:source.events.length};
    });
  }
  return {request,close:()=>db.close()};
}
