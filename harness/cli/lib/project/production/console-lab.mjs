// Standalone offline reference storage and lifecycle qualification for a build handoff.
import {DatabaseSync} from 'node:sqlite';
import {config,lifecycle,session} from './console-port.mjs';
import {preflight} from './console-check.mjs';
import {pathToFileURL} from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

export function disk(file){
  const db=new DatabaseSync(file);
  db.exec('PRAGMA busy_timeout=3000; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS saves(slot TEXT PRIMARY KEY,data TEXT NOT NULL)');
  const read=slot=>db.prepare('SELECT data FROM saves WHERE slot=?').get(slot)?.data??null;
  const write=(slot,value)=>db.prepare('INSERT OR REPLACE INTO saves VALUES(?,?)').run(slot,value);
  function commit(slot,base,data,backup){
    db.exec('BEGIN IMMEDIATE');
    try{
      if(read(slot)!==base)throw Error('Save conflict. Reload before writing.');
      if(base!==null&&backup)write(slot+'.previous',base);
      write(slot,data);
      db.exec('COMMIT');
    }catch(e){db.exec('ROLLBACK');throw e;}
  }
  return {read,commit,close:()=>db.close()};
}

export async function qualify(target,initial={level:1}){
  const spec=config.profiles.find(p=>p.target===target);
  if(!spec)throw Error('Unknown platform');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ga-console-'));
  const file=path.join(dir,'users.sqlite');
  let store=disk(file),paused=true,current;
  try{
    const host=lifecycle(target,store,{backup:true,snapshot:()=>current,
      restore:s=>{current=s??structuredClone(initial);},pause:v=>{paused=v;}});
    const send=(type,owner='one')=>host.dispatch({type,owner});
    await send('open');
    for(const button of ['accept','cancel','menu'])assert.equal(host.input('one',spec[button]),button);
    await send('disconnect');
    assert(paused);assert.equal(host.input('one',spec.accept),null);
    await assert.rejects(send('reconnect','two'),/changed/);
    await send('reconnect');
    assert(!paused);
    const pending=send('suspend');
    assert.equal(host.input('one',spec.accept),null);
    await Promise.all([pending,send('resume')]);
    assert.deepEqual(current,initial);
    const stale=session(target,'one',store);
    await stale.resume('one');
    current={checkpoint:2};
    await send('signout');
    await assert.rejects(stale.suspend({checkpoint:3}),/conflict/);
    assert.equal(host.input('one',spec.menu),null);
    await send('open','two');
    assert.deepEqual(current,initial);
    await send('signout','two');
    store.close();store=null;
    store=disk(file);
    const fresh=session(target,'one',store,{backup:true});
    assert.deepEqual(await fresh.resume('one'),{checkpoint:2});
    assert.deepEqual(await fresh.resume('one',{previousSave:true}),initial);
    return {target,localOnly:true,checks:['input','disconnect','owner','suspend','queued-resume',
      'signout','stale-writer','separate-users','cold-start','backup'],devkitVerified:false,certified:false};
  }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true});}
}
if(process.argv[1]&&pathToFileURL(fs.realpathSync(process.argv[1])).href===import.meta.url){
  const [file,builds]=process.argv.slice(2);
  const initial=file?JSON.parse(fs.readFileSync(file,'utf8')):undefined;
  const results=[];
  for(const {target} of config.profiles){
    const result=await qualify(target,initial);
    if(builds){
      result.build=preflight(path.join(builds,target),target);
      if(result.build.blockers.length)process.exitCode=2;
    }
    results.push(result);
  }
  console.log(JSON.stringify(results,null,2));
}
