// Numeric handles are short-lived aliases. Project sessions survive reconnection.
import {inputEvidence} from './input-evidence.mjs';
import {retest} from './play-signals.mjs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {save} from '../discovery/cache.mjs';
import {commitPlay,snapshot,recentPlays,hostInputs} from './workspace.mjs';

const identity=r=>JSON.stringify([r.entry,r.reference,r.device]);
function compare(before,after,prefix) {
  const changed=[],missing=[];
  for(let i=0;i<=prefix;i++){
    const a=before.states[i],b=after.states[i];
    if(!a||!b||a.observed===false||b.observed===false){missing.push(i-1);continue;}
    const fields=['text','controls','state','stateSource','stateError','textTruncated','stateTruncated'].filter(k=>JSON.stringify(a[k])!==JSON.stringify(b[k]));
    if(fields.length)changed.push({step:i-1,fields});
  }
  const prior=before.states[prefix];
  const sameInputs=before.steps.length===prefix&&after.steps.length===prefix;
  const complete=row=>row.replayable!==false&&row.errors.length===0&&row.states.length===row.steps.length+1&&
    row.states.at(-1)?.observed!==false;
  const sameViewport=before.viewport?.width===after.viewport?.width&&before.viewport?.height===after.viewport?.height;
  const action=step=>typeof step==='string'||step?.click||step?.selector||step?.key||step?.keys||step?.point||step?.drag;
  const paired=sameInputs&&sameViewport&&before.device===after.device&&complete(before)&&complete(after)&&after.steps.some(action);
  return {against:before.runId,...(paired&&{retest:retest(inputEvidence(before),inputEvidence(after))}),sharedInputs:prefix,beforeBuild:before.build,afterBuild:after.build,
    buildChanged:before.build!==after.build,runtimeChanged:before.runtime!==after.runtime,
    completed:{before:complete(before),after:complete(after)},
    repeated:paired,
    loadedFilesChanged:(before.loadedDigest??before.build)!==(after.loadedDigest??after.build),
    sameInputs,changed,missing,
    priorErrors:before.errors.slice(0,2),priorAtSplit:prior&&{step:prior.step,text:prior.text.slice(-480),
      state:prior.state?.slice(0,480),clipped:prior.textTruncated||prior.text.length>480||!!prior.stateTruncated||prior.state?.length>480},
    finalImageChanged:before.jpeg&&after.jpeg?before.jpeg!==after.jpeg:null};
}

function fromSession(row,entry) {
  if(!row.host) throw Error('Replay a CLI route with ga next --try again --against ID');
  const {states,errors}=row.routes[0];
  const observations=states.map(({lines,...state})=>({...state,text:lines.join('\n')}));
  return {...row.host,entry,viewport:row.viewport,steps:row.plan.play,states:observations,errors,
    build:row.build,runtime:row.runtime,sessionId:path.basename(row.session),runId:path.basename(row.session)};
}

export function saveHostPlay(work,sample,before,image,captures) {
  const {device,viewport,steps,states,errors,jpeg,build:loadedDigest}=sample;
  const session=path.join(work.folder,randomUUID()),folder=path.join(session,'0');
  if(image) save(folder,'last.jpg',Buffer.from(image,'base64'));
  for(const c of captures) save(folder,'step-'+c.step+'.jpg',Buffer.from(c.image,'base64'));
  const frames=states.map(({text,...state})=>({...state,lines:text.split('\n'),
    ...(captures.some(c=>c.step===state.step) && {image:'step-'+state.step+'.jpg'})}));
  const record={session,viewport,plan:{play:steps},host:{device,loadedDigest,jpeg,captures:sample.captures,
      ...Object.fromEntries(['continuous','interCallWaits','replayable','replayReason'].filter(k=>sample[k]!==undefined).map(k=>[k,sample[k]]))},
    routes:[{name:'play',states:frames,errors,folder}]};
  return commitPlay(work,record,before);
}

export function replayBook(limit=16) {
  const runs=new Map();
  let serial=0;
  function lookup(work,id,entry) {
    const alias=runs.get(id);
    if(alias?.project!==work?.folder && alias) throw Error('Project changed');
    if(!work) return alias;
    const key=typeof id==='string'?id:alias?.sessionId;
    if(!key) return;
    return {...fromSession(snapshot(work.folder,key),entry??alias?.entry),runId:id};
  }
  return {
    trace(work,id,entry){return lookup(work,id,entry);},
    entry(args){return args?.entry??runs.get(args?.replay)?.entry;},
    resolve(args,work){
      if(args?.replay===undefined)return args;
      const previous=lookup(work,args.replay,args.entry);
      if(typeof args.replay==='number' && args.entry!==undefined && args.entry!==runs.get(args.replay)?.entry)
        throw Error('Replay requires the original entry.');
      if(!previous)throw Error('Unknown or expired replay. Supply the original entry and steps.');
      if(previous.replayable===false)throw Error(previous.replayReason||'This session exceeds the replay limits. Choose a shorter route.');
      const {entry,reference,device,steps}=previous;
      const source=reference?{reference,device}:{entry,device};
      if(Object.keys(args).some(k=>!['replay','frame','steps','device','reference','entry'].includes(k)))
        throw Error('Unsupported replay option');
      if(['entry','reference','device'].some(k=>args[k]!==undefined&&args[k]!==source[k]))
        throw Error('Replay requires the original entry or reference and device.');
      // An explicit variant is run through the same validation as a fresh route.
      return {...source,steps:args.steps===undefined?steps:args.steps,frame:args.frame===undefined?true:args.frame};
    },
    record(result,replay,work,image,captures){
      const now=hostInputs(result.steps);
      let best,score=-1,shared=0;
      const history=replay!==undefined ? [lookup(work,replay,result.entry)] :
        work ? recentPlays(work.folder,16).reverse().filter(row=>row.host).map(row=>fromSession(row,result.entry))
          : [...runs.values()].filter(row=>!row.project);
      for(const prior of history){
        if(!prior || identity(prior)!==identity(result))continue;
        const old=hostInputs(prior.steps);
        let n=0;
        while(n<now.length&&now[n]===old[n])n++;
        const rank=n===now.length&&n===old.length?Infinity:n;
        if(rank>=score){best=prior;score=rank;shared=n;}
      }
      const runId=++serial;
      if(work) {
        const before=best?.sessionId?snapshot(work.folder,best.sessionId):undefined;
        const saved=saveHostPlay(work,result,before,image,captures);
        result={...result,sessionId:path.basename(saved.session),loadedDigest:result.build,build:work.build,runtime:work.runtime};
      }
      runs.set(runId,work?{entry:result.entry,sessionId:result.sessionId,project:work.folder}:{...result,runId});
      if(runs.size>limit)runs.delete(runs.keys().next().value);
      // Preserve the identifiers and observed endpoint when a client clips long traces.
      const {build,errors,jpeg,states,...rest}=result;
      const last=states.at(-1);
      const endpoint=states.length>2&&{step:last.step,text:last.text.slice(-360),state:last.state?.slice(0,360),
        clipped:!!last.textTruncated||last.text.length>360||!!last.stateTruncated||last.state?.length>360};
      return {runId,sessionId:result.sessionId,build,loadedDigest:result.loadedDigest,errors,jpeg,
        ...(result.replayable!==false&&{replayRequest:{...(result.reference?{reference:result.reference}:{entry:result.entry}),replay:result.sessionId??runId,frame:true}}),
        ...(best&&{comparison:compare(best,result,shared)}),
        ...(endpoint&&{endpoint}),...rest,states};
    }
  };
}
