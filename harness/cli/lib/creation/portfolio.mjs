import {tmpdir} from 'node:os';
import {authorIndex,saveVersion,projectFolder,materialize} from './workspace.mjs';
// Author-private, immutable playable snapshots. Discovery reads only the small
// metadata files. Adoption rechecks the bytes and uses normal whole-game init.
import path from 'node:path';
import {lstatSync,readFileSync,realpathSync,mkdirSync,mkdtempSync,renameSync,rmSync,readdirSync,writeFileSync} from 'node:fs';
import {regularFile,sha256,moduleFiles,safeRelative} from '../reuse-files.mjs';
import {lessonWorkspace} from '../flow/context.mjs';
import {playableIdentity} from '../blind.mjs';
import {understandIntent} from '../discovery/intent.mjs';
import {requestedMechanism} from '../discovery/relations.mjs';
import {basicQualityProblems} from '../basic-quality.mjs';

const read=(root,name)=>JSON.parse(readFileSync(regularFile(root,name)));
const hash=x=>sha256(JSON.stringify(x));
const keyPattern=/^game-[a-f0-9]{64}$/;
function store(root,env,create=false) {
  if(env.GA_LESSONS_DISABLED==='1') return;
  const author=lessonWorkspace(root,env,{create:false});
  if(!author || !lstatSync(author,{throwIfNoEntry:false})?.isDirectory() || realpathSync(author)===realpathSync(root)) return;
  const dir=authorIndex(author,'portfolio',create);
  if(create && !lstatSync(dir,{throwIfNoEntry:false})) mkdirSync(dir,{mode:0o700});
  const st=lstatSync(dir,{throwIfNoEntry:false});
  if(st?.isDirectory() && !(st.mode&0o077) && (!process.getuid || st.uid===process.getuid())) return dir;
}

// Match the interaction rather than the subject. A shared device, title or
// topic alone cannot recommend inheriting an entire game.
function profile(request) {
  const intent=understandIntent(request);
  if(intent.explicitQuiz) return [];
  const play=intent.gameplay;
  const tags=requestedMechanism(play).frames.map(f=>f.action+'/'+f.transition);
  if(/回合|轮次|轮到|\bturns?\b|\brounds?\b/i.test(play)) tags.push('turns');
  if(/选择|行动|取舍|决策|权衡|策略|\b(?:choices?|decisions?|actions?|strategy)\b/i.test(play)) tags.push('decisions');
  if(/资源|分配|补给|消耗|代价|预算|\b(?:resources?|allocate|costs?|budget)\b/i.test(play)) tags.push('resources');
  if(/拖动|拖拽|\bdrag\b/i.test(play)) tags.push('drag');
  if(/实时|倒计时|\breal.time\b/i.test(play)) tags.push('timed');
  return [...new Set(tags)];
}

export function archivePlayable(project,env=process.env,trial) {
  const root=realpathSync(project);
  const flow=read(root,'production/flow.json');
  if(flow.version!==9 || flow.engine!=='creation' || basicQualityProblems(root).length) return;
  const tags=profile(flow.request);
  const manifest=read(root,'ga.json');
  if(!tags.length || !manifest.entry?.startsWith('game/') || !manifest.license?.file ||
     !manifest.license.code || !manifest.play?.steps?.length) return;
  const dir=store(root,env,true);
  if(!dir) return;
  const fingerprints=new Map();
  const build=playableIdentity(root,manifest,fingerprints).digest;
  const license=manifest.license.file;
  const names=new Set(['ga.json',license,...fingerprints.keys()]);
  const body=[...names].map(name=>{
    const file=regularFile(root,name);
    if(lstatSync(file).nlink!==1) throw Error('Linked source file');
    return [name,readFileSync(file)];
  });
  const licenseBytes=body.find(([name])=>name===license)[1];
  if(!licenseBytes.toString().trim()) return;
  const files=body.map(([name,bytes])=>[name,sha256(bytes)]);
  const id='game-'+hash(files);
  const destination=path.join(dir,id);
  if(lstatSync(destination,{throwIfNoEntry:false})) return;
  const quality=trial?.build===build && trial.status==='sampled' ?
    {wins:trial.wins,losses:trial.losses,repeatedWins:trial.repeatedWins,openings:trial.openings} : undefined;
  const folder=projectFolder(root,path.dirname(path.dirname(dir)));
  const version=saveVersion(root,folder,manifest,build,fingerprints);
  const meta={id,project:sha256(root),workspace:path.basename(folder),version,build,tags,platforms:manifest.platforms,quality,
    source:manifest.id,files,at:Date.now()};
  const tmp=mkdtempSync(path.join(dir,'.new-'));
  try {
    // The index owns provenance only. The workspace owns the playable bytes.
    for(const [name,bytes] of body.slice(0,2)) {
      if(name.startsWith('game/')) continue;
      const target=path.join(tmp,'metadata',name);
      mkdirSync(path.dirname(target),{recursive:true,mode:0o700});
      writeFileSync(target,bytes,{flag:'wx',mode:0o600});
    }
    if(playableIdentity(root,read(root,'ga.json')).digest!==build ||
       files.some(([name,digest])=>sha256(readFileSync(regularFile(root,name)))!==digest) ||
       basicQualityProblems(root).length)
      throw Error('Build changed during local snapshot');
    writeFileSync(path.join(tmp,'meta.json'),JSON.stringify({meta,digest:hash(meta)}),{flag:'wx',mode:0o600});
    renameSync(tmp,destination);
    return id;
  } finally {rmSync(tmp,{recursive:true,force:true});}
}

function metadata(dir,id) {
  if(!keyPattern.test(id)) throw Error('Invalid local game identity');
  const file=regularFile(dir,id+'/meta.json');
  const st=lstatSync(file);
  if(st.nlink!==1 || st.size>1024*1024) throw Error('Invalid local game metadata');
  const {meta,digest}=JSON.parse(readFileSync(file));
  if(meta.id!==id || hash(meta)!==digest || 'game-'+hash(meta.files)!==id) throw Error('Local game metadata changed');
  return meta;
}

// Keep only the repetition/order of an accepted route. Never forward old
// labels, selectors, expected strings, code or an assumed action mapping.
export function routePattern(steps) {
  const seen=new Map(), pattern=[];
  for(const step of (steps ?? []).slice(0,10)) {
    if(step.stroke || !/^#[a-zA-Z][a-zA-Z0-9_-]*$/.test(step.click)) return;
    if(!seen.has(step.click)) seen.set(step.click,seen.size);
    pattern.push(seen.get(step.click));
    if(/^(胜利|成功|获胜|victory|you win|won)[!！。]?$/i.test(step.expect))
      return seen.size>=2 && seen.size<=5 ? pattern : undefined;
  }
}

export function playableStarts(project,request,env=process.env) {
  return matches(project,request,env,false);
}

export function previousRoute(project,request,env=process.env) {
  return matches(project,request,env,true).find(row=>row.pattern);
}

function matches(project,request,env,playing) {
  try {
    const root=realpathSync(project),dir=store(root,env);
    if(!dir) return [];
    const tags=profile(request), current=read(root,'ga.json');
    if(!tags.length || (!playing && current.entry)) return [];
    const device=/手机|\bphone\b|mobile/i.test(request)?'phone':/平板|tablet/i.test(request)?'tablet':null;
    const candidates=[];
    for(const id of readdirSync(dir).filter(n=>keyPattern.test(n))) {
      try {
        const m=metadata(dir,id);
        if(m.project===sha256(root) || m.source===current.id ||
           (device && !m.platforms?.includes(device)) || m.tags.includes('timed')!==tags.includes('timed')) continue;
        const shared=tags.filter(k=>m.tags.includes(k));
        if(!shared.some(k=>k.includes('/')) && !(shared.includes('turns') && shared.includes('decisions'))) continue;
        const q=m.quality;
        const evidence=q?.wins && q.losses && !q.repeatedWins ? 2 : q?.repeatedWins ? -1 : 0;
        candidates.push({id,shared,build:m.build,quality:q,at:m.at,score:shared.length+evidence});
      } catch { /* Skip invalid entries independently. */ }
    }
    return candidates.sort((a,b)=>b.score-a.score || b.at-a.at).slice(0,2)
      .map(({id,shared,build,quality})=>{
        const row={id,shared,build,quality,scope:'local-basic'};
        if(shared.includes('turns')) {
          try {
            const staged=resolvePlayable(root,id,env);
            try {row.pattern=routePattern(read(staged.source,'ga.json').play?.steps);}
            finally {staged.close();}
          } catch { /* A damaged snapshot supplies no replay. */ }
        }
        return row;
      });
  } catch {return [];}
}

export function resolvePlayable(project,id,env=process.env) {
  const root=realpathSync(project),dir=store(root,env);
  if(!dir || !keyPattern.test(id)) throw Error('Unknown local game');
  const meta=metadata(dir,id);
  if(!/^[a-f0-9]{64}$/.test(meta.workspace)) throw Error('Invalid game workspace');
  const folder=path.join(path.dirname(dir),meta.workspace);
  const manifest=read(dir,id+'/metadata/ga.json');
  if(manifest.id===read(root,'ga.json').id || meta.project===sha256(root)) throw Error('Choose a distinct game');
  const source=mkdtempSync(path.join(tmpdir(),'ga-source-'));
  const close=()=>rmSync(source,{recursive:true,force:true});
  try {
    materialize(folder,meta,source,manifest);
    for(const name of ['ga.json',manifest.license.file]) {
      if(!safeRelative(name)) throw Error('Invalid metadata path');
      if(name.startsWith('game/')) continue;
      const target=path.join(source,name);
      mkdirSync(path.dirname(target),{recursive:true,mode:0o700});
      writeFileSync(target,readFileSync(regularFile(dir,id+'/metadata/'+name)),{flag:'wx',mode:0o600});
    }
    const files=moduleFiles(source);
    if(Object.keys(files).length!==meta.files.length || meta.files.some(([name,digest])=>files[name]!==digest))
      throw Error('Local game file changed');
    return {source,build:meta.build,origin:manifest.id,close};
  } catch(error) {close();throw Error('Local game changed: '+error.message);}
}
