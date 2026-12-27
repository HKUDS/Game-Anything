import {authorIndex} from './workspace.mjs';
import path from 'node:path';
import {lstatSync,readFileSync,readdirSync,realpathSync} from 'node:fs';
import {regularFile,sha256} from '../reuse-files.mjs';
import {runtimeDigest} from '../preview-runtime.mjs';
import {playableIdentity} from '../blind.mjs';
import {save} from '../discovery/cache.mjs';
import {reviewedStart} from '../discovery/start.mjs';
import {lessonWorkspace,replayPlatform} from '../flow/context.mjs';
import {startSupply} from '../../../../gamehub/capabilities/start-supply.mjs';
import {createStart} from '../discovery/start-runtime.mjs';
import {inspectReuse} from '../reuse.mjs';

const protocol=4;
const hash=value=>sha256(JSON.stringify(value));
const identity=nodes=>hash([createStart.toString(),nodes.map(n=>{
  const rule=startSupply.find(s=>s.id===n.id);
  return [n.id,n.source.revision,n.source.fileDigest,rule?.adapter.toString(),rule?.reads,rule?.writes];
})]);
function store(root,env) {
  if(env.GA_LESSONS_DISABLED==='1') return;
  const workspace=lessonWorkspace(root,env,{create:false});
  if(realpathSync(workspace)===root || !lstatSync(workspace).isDirectory()) return;
  const dir=authorIndex(workspace,'decisions');
  const stat=lstatSync(dir,{throwIfNoEntry:false});
  if(stat && !stat.isDirectory()) return;
  return dir;
}
function read(dir,file) {
  try {
    const fp=regularFile(dir,file);
    if(lstatSync(fp).size>131072 || lstatSync(fp).nlink!==1) return;
    const {data,digest}=JSON.parse(readFileSync(fp));
    if(data?.version===1 && hash(data)===digest) return data;
  } catch { /* Missing or stale local advice is optional. */ }
}
function write(dir,name,data) {
  save(dir,name,Buffer.from(JSON.stringify({data,digest:hash(data)})));
}

// Only a reproduced loss of available actions can trigger an advance warning.
// Never transfer HTML, code or arbitrary prose from another game.
export function priorDecision(project,nodes,env=process.env) {
  try {
    const root=realpathSync(project),dir=store(root,env);
    const row=dir && read(dir,identity(nodes)+'.json');
    if(row?.protocol===protocol && row.scope==='opening-input' && row.status==='compared' && row.project!==sha256(root) && row.sources===identity(nodes) &&
       /^sha256:[a-f0-9]{64}$/.test(row.build) && row.results.some(r=>r.next.length>0) && row.results.some(r=>r.next.length===0 &&
         r.effects.some(e=>e.observed && e.choicesChanged && e.without.length))) {
      return {build:row.build,action:'forecast-next-choices',scope:'same-source-revisions'};
    }
  } catch { /* Unavailable author store. */ }
}

export async function compareOpening(project,env=process.env,execute=false) {
  try {
    const root=realpathSync(project),dir=store(root,env);
    if(!dir || !lstatSync(path.join(root,'game'),{throwIfNoEntry:false})?.isDirectory()) return;
    const names=readdirSync(path.join(root,'game')).filter(n=>/^start-[a-z0-9-]+\.mjs$/.test(n));
    const manifest=JSON.parse(readFileSync(regularFile(root,'ga.json')));
    if(!manifest.entry?.startsWith('game/')) return;
    const build=playableIdentity(root,manifest).digest;
    const projectId=sha256(root),file='run-'+projectId+'.json';
    const flow=JSON.parse(readFileSync(regularFile(root,'production/flow.json')));
    const platform=replayPlatform(manifest,flow.request);
    const key=hash([protocol,build,runtimeDigest(manifest),manifest.play,manifest.platforms,platform]);
    const cached=read(dir,file);
    if(cached?.key===key && cached.project===projectId && cached.build===build && cached.protocol===protocol &&
       (cached.status==='compared' || cached.retryAfter>Date.now())) return cached;
    if(!execute) return;
    const modules=inspectReuse(root).modules.filter(m=>m.installed);
    if(!modules.length) return;
    const end=Number(env.GA_DEADLINE_MS||Infinity)-Number(env.GA_RESERVE_MS||0);
    const deadline=Math.min(Date.now()+30000,end);
    if(!Number.isFinite(deadline) || Date.now()>=deadline) return;
    let results,sources,reason;
    let scope='opening-input';
    for(const name of names.slice(0,8)) {
      const start=await reviewedStart(name.slice(6,-4));
      if(!start || readFileSync(regularFile(root,'game/'+name),'utf8')!==start.body ||
        !start.plan.nodes.every(n=>modules.some(m=>m.id===n.id && m.revision===n.source.revision))) continue;
      const {probe}=await import('./probe.mjs');
      try {
        results=await probe(root,manifest,start,build,deadline,platform);
        sources=identity(start.plan.nodes);
        break;
      } catch(error) {reason=error.message;}
    }
    if(!results && manifest.play?.steps?.length) {
      const {routeSources,probeRoute}=await import('./route-probe.mjs');
      const supported=routeSources(root,modules);
      if(supported.length) {
        scope='route-input';
        sources=hash(supported.map(m=>[m.id,m.revision,m.fileDigest]));
        try {results=await probeRoute(root,manifest,supported,deadline,build,platform);}
        catch(error) {reason=error.message;}
      }
    }
    if(!results) {
      if(!reason && !sources) return;
      const failed={version:1,protocol,build,project:projectId,key,status:'unavailable',
        reason:(reason || 'No isolated input comparison for this route').split('\n')[0].slice(0,180),retryAfter:Date.now()+60000};
      write(dir,file,failed);
      return failed;
    }
    const current=JSON.parse(readFileSync(regularFile(root,'ga.json')));
    if(hash([playableIdentity(root,current).digest,runtimeDigest(current),current.play,current.platforms])!==
       hash([build,runtimeDigest(manifest),manifest.play,manifest.platforms])) throw Error('Build changed during comparison');
    const credits=modules.filter(m=>results.some(r=>r.effects.some(e=>e.id===m.id))).map(({id,game,revision,author,license})=>({
      id,game,revision,author,license,actions:results.filter(r=>r.effects.some(e=>e.id===id && e.observed)).map(r=>r.action)}));
    const data={version:1,protocol,project:projectId,game:manifest.id,build,key,sources,credits,
      status:'compared',scope,quality:'unverified',results};
    write(dir,file,data);
    if(scope==='opening-input') write(dir,sources+'.json',data);
    return data;
  } catch(error) {return {status:'unavailable',reason:error.message};}
}
