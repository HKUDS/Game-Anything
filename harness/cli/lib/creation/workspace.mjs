// One private history for a creation. Only the verifier writes QA reports.
import path from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {homedir} from 'node:os';
import {constants,cpSync,existsSync,readFileSync,realpathSync,readdirSync,lstatSync,mkdirSync,mkdtempSync,renameSync,rmSync,writeFileSync,copyFileSync} from 'node:fs';
import {regularFile,sha256} from '../reuse-files.mjs';
import {cached,save} from '../discovery/cache.mjs';
import {playableIdentity} from '../blind.mjs';
import {previewRuntime,runtimeDigest} from '../preview-runtime.mjs';

export const STORE='.ga-workspace';
export const playCache=path.join(homedir(),'.cache/game-anything/workspace');

export function projectKey(root,flow) {
  if(!flow && existsSync(path.join(root,'production/flow.json'))) flow=read(root,'production/flow.json');
  return sha256(JSON.stringify([realpathSync(root),flow?.created]));
}

export function projectPath(root) {
  return STORE+'/'+projectKey(root);
}

// The installed CLI and the trusted observer can live in different packages.
// Resolve the project by its own installation, never by the observer binary.
export function workspaceBase(root,env=process.env) {
  const parent=path.dirname(realpathSync(root));
  const author=env.GA_LESSON_WORKSPACE;
  if(author && realpathSync(author)!==realpathSync(root)) return path.join(realpathSync(author),STORE);
  if(existsSync(path.join(parent,'node_modules/game-anything/package.json'))) return path.join(parent,STORE);
  return playCache;
}

export function playFolder(root,flow,cache=workspaceBase(root)) {
  const folder=path.join(cache,projectKey(root,flow));
  for(const dir of [cache,folder]) {
    const st=lstatSync(dir,{throwIfNoEntry:false});
    if(st && (!st.isDirectory() || (process.getuid && st.uid!==process.getuid()))) throw Error('Invalid workspace directory');
  }
  return folder;
}

export function authorIndex(author,name,create=false) {
  const base=path.join(author,STORE);
  if(!lstatSync(author).isDirectory()) throw Error('Invalid author directory');
  if(create) mkdirSync(base,{recursive:true,mode:0o700});
  const stat=lstatSync(base,{throwIfNoEntry:false});
  if(stat && (!stat.isDirectory() || process.getuid && stat.uid!==process.getuid()))
    throw Object.assign(Error('Invalid workspace directory'),{code:'UNSAFE_PATH'});
  return path.join(base,name);
}

export function projectFolder(root,author) {
  if(!lstatSync(author).isDirectory()) throw Error('Invalid author directory');
  const folder=playFolder(root,undefined,path.join(author,STORE));
  mkdirSync(folder,{recursive:true,mode:0o700});
  return folder;
}
const read=(root,file)=>JSON.parse(readFileSync(regularFile(root,file)));
export function snapshot(folder,id) {
  if(typeof id!=='string'||!/^([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/.test(id))
    throw Error('Use the session ID printed by --try');
  const data=read(folder,id+'/play.json');
  if(data.session!==path.join(folder,id)) throw Error('Wrong play session');
  const version=loadVersion(folder,data.version);
  if(data.build!==version.build || data.runtime!==version.runtime) throw Error('Invalid play version');
  return {...data,manifest:version.manifest};
}

export function lastPlay(folder) {
  const raw=cached(folder,'last.json',128);
  if(!raw) return;
  return snapshot(folder,JSON.parse(raw).id);
}

export function selectPlay(folder,record) {
  save(folder,'last.json',JSON.stringify({id:path.basename(record.session)}));
}

export function openWorkspace(dir,cache,restricted=false) {
  const root=realpathSync(dir);
  const flow=read(root,'production/flow.json');
  if(flow.engine!=='creation'||flow.timeline?.at(-1)?.stage==='delivered') return;
  const manifest=read(root,'ga.json');
  const entry=manifest.entry||'game/index.html';
  if(typeof entry!=='string'||!entry.startsWith('game/')||!existsSync(path.join(root,entry))) return;
  const files=new Map();
  const build=playableIdentity(root,{...manifest,entry},files,restricted).digest;
  return {root,restricted,folder:playFolder(root,flow,cache),manifest,entry,files,build,runtime:runtimeDigest(manifest)};
}

// A guest may still be testing yesterday's build while the author edits.
// Keep the exact same Workspace/version format. Only pinned sessions may
// record past builds, and they never replace the author's selected route.
const guestVersions=new WeakMap();
export function pinPlayerBuild(work) {
  const {root,folder,manifest,build,files}=work;
  const version=saveVersion(root,folder,manifest,build,files);
  const pinned={...work};
  guestVersions.set(pinned,version);
  return {work:pinned,directory:path.join(folder,version)};
}

export function commitPlay(work,record,before) {
  const {root,folder,manifest,entry,files,build,runtime}=work;
  const pinned=guestVersions.get(work);
  if(pinned) {
    const original=checkVersion(folder,pinned);
    if(original.build!==build || original.runtime!==runtime)throw Error('Guest version changed');
  } else {
    const current=read(root,'ga.json');
    if(runtimeDigest(current)!==runtime || playableIdentity(root,{...current,entry},undefined,work.restricted).digest!==build ||
      playFolder(root,read(root,'production/flow.json'),path.dirname(folder))!==folder)
      throw Error('Build changed during play. Try again.');
  }
  const version=pinned??saveVersion(root,folder,manifest,build,files);
  const replay=before && replaySummary(before,{...record,build,runtime});
  const data={...record,...(pinned && {player:'guest'}),build,runtime,replay,version,previous:before?.session};
  save(record.session,'play.json',JSON.stringify(data));
  if(!pinned) selectPlay(folder,data);
  return data;
}

export const hostInputs=steps=>steps.map(step=>{
  if(typeof step!=='object'||!step)return JSON.stringify(step);
  const {capture,...action}=step;
  return JSON.stringify(Object.entries(action).sort(([a],[b])=>a.localeCompare(b)));
});

// Only claim a repeated route for complete, error-free observations. The same
// inputs do not establish the same starting state or a better game.
function replaySummary(before,after) {
  const complete=row=>row.host?.replayable!==false&&row.routes.every(r=>!r.errors.length &&
    r.states.length===row.plan[r.name].length+1&&r.states.at(-1)?.observed!==false);
  const action=x=>typeof x==='string'||x?.click||x?.selector||x?.point||x?.drag||x?.key||x?.keys;
  const samePlan=before.host && after.host ?
    isDeepStrictEqual(hostInputs(before.plan.play),hostInputs(after.plan.play)) : isDeepStrictEqual(before.plan,after.plan);
  const repeated=before.host?.device===after.host?.device &&
    before.touch===after.touch &&
    isDeepStrictEqual(before.viewport,after.viewport) && samePlan &&
    Object.values(after.plan).some(steps=>steps.some(action)) && complete(before) && complete(after);
  return {beforeBuild:before.build,afterBuild:after.build,buildChanged:before.build!==after.build,
    beforeRuntime:before.runtime,afterRuntime:after.runtime,runtimeChanged:before.runtime!==after.runtime,
    sameInputs:samePlan,completed:{before:complete(before),after:complete(after)},repeated};
}

export function recentPlays(folder,limit=5,accept=()=>true) {
  if(!existsSync(folder)) return [];
  const rows=[];
  for(const item of readdirSync(folder,{withFileTypes:true})) {
    if(!item.isDirectory()||item.name.length!==36) continue;
    try {
      const file=regularFile(folder,item.name+'/play.json');
      rows.push({id:item.name,time:lstatSync(file).mtimeMs});
    } catch { /* In-flight capture. */ }
  }
  const result=[];
  for(const {id} of rows.sort((a,b)=>b.time-a.time)) {
    try {
      const row=snapshot(folder,id);
      if(accept(row))result.push(row);
    } catch { /* In-flight or invalid capture. */ }
    if(result.length>=limit)break;
  }
  return result;
}

// The report is a reference to the verifier's output, never a second verdict.
export async function workspaceView(root,build,cache) {
  root=realpathSync(root);
  const manifest=read(root,'ga.json');
  build??=openWorkspace(root,cache)?.build;
  if(!build) return;
  const runtime=runtimeDigest(manifest);
  const folder=playFolder(root,read(root,'production/flow.json'),cache);
  const current=row=>row.build===build && row.runtime===runtime;
  const describe=row=>({
    id:path.basename(row.session),via:row.host?'play_game':'cli',player:row.player??'author',
    build:row.build,viewport:row.viewport,current:current(row),
    against:row.previous?path.basename(row.previous):undefined,replay:row.replay,
    replayRequest:row.host&&row.host.replayable!==false?{entry:manifest.entry||'game/index.html',replay:path.basename(row.session),frame:true}:undefined,
    ...(row.host?.replayable===false&&{replayable:false,replayReason:row.host.replayReason}),
    routes:row.routes.map(r=>({name:r.name,requested:row.plan[r.name].length,
      observed:r.states.slice(1).filter(s=>s.observed!==false).length,
      completed:Math.max(0,r.states.length-1),errors:r.errors.length}))
  });
  const recent=recentPlays(folder,16);
  const plays=recent.slice(0,5).map(describe);
  // Keep guest inputs discoverable after the author's newer observations.
  // These are optional replay requests, never prerequisites for delivery.
  const staleGuestPlays=recentPlays(folder,5,row=>row.player==='guest'&&!current(row)).map(row=>({
    ...describe(row),replayedBy:recent.filter(later=>current(later)&&later.replay?.repeated&&
      later.previous===row.session).map(later=>path.basename(later.session))
  }));
  const {verificationReports}=await import('../verify.mjs');
  const {verificationDigest}=await import('../registry.mjs');
  const reports=await verificationReports({manifest,evidenceRoot:root,path:(...parts)=>path.join(root,...parts)},
    {buildDigest:build,runtimeDigest:runtime});
  const verification=reports.map(({relative,report,matches})=>{
    const full=relative==='qa/verification.json';
    let current=matches && report.scope===(full?'full':'subset');
    if(current && full) {
      try {current=report.digest===verificationDigest(root);} catch {current=false;}
    }
    return {file:relative,current,scope:full?'full':'subset',status:report.status,at:report.at,
      build:report.buildDigest,suites:Object.keys(report.suites??{})};
  });
  const history=verificationHistory(folder);
  return {build,runtime,plays,staleGuestPlays,replayCwd:root,verification,history};
}

// Only a declared game entry can attach the restricted observer to a project.
// Plain HTML and installed references stay ephemeral.
export function hostWorkspace(ws,entry) {
  if(typeof entry!=='string'||entry.split('/').some(x=>!x||x.startsWith('.')||x==='node_modules'||/[\\:\0]/.test(x))) return;
  const parts=entry.split('/');
  for(let i=parts.length-2;i>=0;i--) {
    if(parts[i]!=='game') continue;
    const root=path.join(ws,...parts.slice(0,i));
    if(realpathSync(root)!==root) return;
    if(!existsSync(path.join(root,'production/flow.json'))||!existsSync(path.join(root,'ga.json'))) continue;
    for(const file of ['ga.json','production/flow.json']) {
      const st=lstatSync(regularFile(root,file));
      if(st.nlink!==1||st.size>4*1024*1024) throw Error('Invalid project metadata');
    }
    if((read(root,'ga.json').entry||'game/index.html')!==parts.slice(i).join('/')) continue;
    const work=openWorkspace(root,undefined,true);
    if(work?.entry===parts.slice(i).join('/')) return work;
  }
}

// Preserve replaced reports for diagnosis only. Never feed archives into a gate.
export function archiveReport(root,relative,env=process.env) {
  root=realpathSync(root);
  const flow=read(root,'production/flow.json');
  if(flow.engine!=='creation') return;
  const raw=readFileSync(regularFile(root,relative));
  const report=JSON.parse(raw);
  if(report.version!==1 || !report.buildDigest || !report.runtimeDigest) return;
  const folder=path.join(playFolder(root,flow,workspaceBase(root,env)),'reports');
  const file=sha256(raw)+'.json';
  if(!existsSync(path.join(folder,file))) save(folder,file,raw);
}

function verificationHistory(folder) {
  const dir=path.join(folder,'reports');
  if(!existsSync(dir)) return [];
  return readdirSync(dir).filter(f=>/^[a-f0-9]{64}\.json$/.test(f)).map(file=>({
    file,time:lstatSync(path.join(dir,file)).mtimeMs
  })).sort((a,b)=>b.time-a.time).slice(0,5).flatMap(({file})=>{
    try {
      const raw=readFileSync(regularFile(dir,file));
      if(sha256(raw)+'.json'!==file) return [];
      const {at,scope,status,buildDigest:build,runtimeDigest:runtime}=JSON.parse(raw);
      return [{at,scope,status,build,runtime,file:path.join(dir,file)}];
    } catch {return [];}
  });
}

// One immutable playable tree per version for trials, forks and recovery.
// Session files contain only its key and their own observations.
function loadVersion(folder,version) {
  if(!/^version-[a-f0-9]{64}$/.test(version)) throw Error('Invalid version key');
  const {manifest,build}=read(folder,version+'/version.json');
  if(version!=='version-'+sha256(JSON.stringify([manifest,build]))) throw Error('Invalid version record');
  return {snapshot:path.join(folder,version),manifest,build,runtime:runtimeDigest(manifest)};
}

function checkVersion(folder,version) {
  const data=loadVersion(folder,version);
  const pkg={...data.manifest,entry:data.manifest.entry||'game/index.html'};
  if(playableIdentity(data.snapshot,pkg).digest!==data.build ||
    !isDeepStrictEqual(read(data.snapshot,'ga.json'),previewRuntime(pkg))) throw Error('Unavailable snapshot files');
  return data;
}

export function saveVersion(root,folder,manifest,build,files) {
  const version='version-'+sha256(JSON.stringify([manifest,build]));
  const dest=path.join(folder,version);
  if(!existsSync(dest)) {
    mkdirSync(folder,{recursive:true,mode:0o700});
    const stage=mkdtempSync(path.join(folder,'.stage-'));
    try {
      const pkg={...manifest,entry:manifest.entry||'game/index.html'};
      for(const name of files.keys()) {
        const file=regularFile(root,name);
        mkdirSync(path.dirname(path.join(stage,name)),{recursive:true});
        copyFileSync(file,path.join(stage,name),constants.COPYFILE_FICLONE);
      }
      if(playableIdentity(stage,pkg).digest!==build) throw Error('Build changed during capture');
      writeFileSync(path.join(stage,'ga.json'),JSON.stringify(previewRuntime(pkg)));
      writeFileSync(path.join(stage,'version.json'),JSON.stringify({manifest,build}));
      try {renameSync(stage,dest);} catch(e) {if(!['ENOTEMPTY','EEXIST'].includes(e.code)) throw e;}
    } finally {rmSync(stage,{force:true,recursive:true});}
  }
  checkVersion(folder,version);
  return version;
}

export function materialize(folder,target,stage,pkg) {
  const source=checkVersion(folder,target.version);
  if(!pkg.entry.startsWith('game/') || source.build!==target.build) throw Error('Invalid game version');
  cpSync(path.join(source.snapshot,'game'),path.join(stage,'game'),{recursive:true,mode:constants.COPYFILE_FICLONE});
  if(playableIdentity(stage,pkg).digest!==target.build) throw Error('Incomplete snapshot');
}

export function lastPlayable(root,env=process.env) {
  if(env.GA_LESSONS_DISABLED==='1') return;
  try {
    const folder=playFolder(root,undefined,workspaceBase(root,env));
    const {version,rank}=read(folder,'recovery.json');
    return {...checkVersion(folder,version),rank,provisional:true};
  } catch {return;}
}

export function retainPlayable(root,folder,manifest,summary,env,files) {
  const rank=summary.agency?.status==='decision-observed'?2:summary.route==='play' && summary.result==='PASS'?1:0;
  if(!rank || summary.result==='FAIL' || summary.agency?.status==='quiz-only' || lastPlayable(root,env)?.rank>rank) return;
  if(runtimeDigest(read(root,'ga.json'))!==summary.runtime) throw Error('Runtime changed');
  const version=saveVersion(root,folder,manifest,summary.build,files);
  save(folder,'recovery.json',JSON.stringify({version,rank}));
}
