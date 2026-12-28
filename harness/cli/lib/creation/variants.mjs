import {authorIndex} from './workspace.mjs';
import {lessonWorkspace} from '../flow/context.mjs';
import {extractMechanics} from '../discovery/mechanics.mjs';
import path from 'node:path';
import {lstatSync,readFileSync,realpathSync,mkdtempSync,writeFileSync,renameSync,rmSync,existsSync} from 'node:fs';
import {regularFile,sha256} from '../reuse-files.mjs';
import {playableIdentity} from '../blind.mjs';
import {cached,save} from '../discovery/cache.mjs';

import {playFolder,snapshot,lastPlay,selectPlay,materialize,workspaceBase} from './workspace.mjs';
const read=(root,file)=>JSON.parse(readFileSync(regularFile(root,file)));

// Make an independent scratch project. Its first play is a new observation.
// Never clone delivery, test results, private lessons or owner approvals.
export async function forkPlay(project,id,{cache,env=process.env}={}) {
  const root=realpathSync(project),flow=read(root,'production/flow.json');
  if(flow.engine!=='creation'||flow.timeline?.at(-1)?.stage==='delivered') throw Error('Choose an active creation');
  const folder=playFolder(root,flow,cache??workspaceBase(root,env)),target=snapshot(folder,id);
  const pkg={...target.manifest,entry:target.manifest.entry||'game/index.html'};
  if(!pkg.entry.startsWith('game/')) throw Error('Invalid game entry');
  const {newProject}=await import('../flow.mjs');
  const stage=mkdtempSync(path.join(path.dirname(root),'ga-variant-'));
  try {
    const recipe=typeof flow.creationKit==='string'&&/^[a-f0-9]{16}$/.test(flow.creationKit)
      ?read(root,'production/kit-'+flow.creationKit+'/recipe.json'):'none';
    newProject(stage,flow.request,{recipe:recipe.project?'none':recipe,lang:flow.lang,engine:'creation',mode:flow.creationMode,again:true});
    materialize(folder,target,stage,pkg);
    writeFileSync(path.join(stage,'ga.json'),JSON.stringify(target.manifest,null,2)+'\n');
    if(pkg.license?.file==='LICENSE' && existsSync(path.join(root,'LICENSE')))
      writeFileSync(path.join(stage,'LICENSE'),readFileSync(regularFile(root,'LICENSE')),{flag:'wx'});
    if(recipe.project){
      // Derive controllers and hashes from this variant, not the original game.
      const {buildForRequest,stageKit}=await import('../../../capabilities/creation.mjs');
      const local=read(stage,'production/flow.json');
      local.creationKit=stageKit(stage,buildForRequest(flow.request,recipe,stage));
      writeFileSync(path.join(stage,'production/flow.json'),JSON.stringify(local,null,2)+'\n');
    }
    return {dir:stage,build:target.build,plan:target.plan};
  } catch(error) {rmSync(stage,{recursive:true,force:true});throw error;}
}

// Restore only a played game tree, retaining the displaced tree in full.
// Manifest changes, unsampled edits and missing blobs all fail before swapping.
export function goBack(project,id,{cache,env=process.env}={}) {
  const root=realpathSync(project), flow=read(root,'production/flow.json');
  if(flow.engine!=='creation'||flow.timeline?.at(-1)?.stage==='delivered') throw Error('Choose an active creation');
  const folder=playFolder(root,flow,cache??workspaceBase(root,env)), target=snapshot(folder,id);
  const current=lastPlay(folder);
  const manifest=read(root,'ga.json');
  if(!current) throw Error('No current play');
  if([current,target].some(row=>JSON.stringify(row.manifest)!==JSON.stringify(manifest)))
    throw Error('Manifest differs from the played version. Keep the current files.');
  const pkg={...manifest,entry:manifest.entry||'game/index.html'};
  if(!pkg.entry.startsWith('game/') || current.build===target.build) throw Error('Choose a different played build');
  const stage=mkdtempSync(path.join(path.dirname(root),'.ga-switch-'));
  const displaced=path.join(stage,'previous');
  try {
    materialize(folder,target,stage,pkg);
    if(playableIdentity(root,pkg).digest!==current.build) throw Error('Unplayed edits. Play this build before switching.');
    const game=path.join(root,'game');
    renameSync(game,displaced);
    try {renameSync(path.join(stage,'game'),game);}
    catch(error) {renameSync(displaced,game);throw error;}
    selectPlay(folder,target);
    return {build:target.build,undo:path.basename(current.session),backup:displaced};
  } finally {if(!existsSync(displaced)) rmSync(stage,{recursive:true,force:true});}
}

// Explicit author judgments stay separate from verification and repair ranking.
// Only carry a judgment to a matching device and input gesture. Do not export
// selectors, game text, the brief or source files to another project's prompt.
function gestures(record) {
  const modes=new Set();
  for(const route of record.routes) {
    const steps=record.plan[route.name];
    if(route.errors.length || route.states.length!==steps.length+1) continue;
    for(const step of steps) {
      if(typeof step==='string'||step.selector) modes.add('click');
      if(step.drag) modes.add('drag');
      if(step.point) modes.add('point');
      if(step.keys) modes.add('hold');
      if(step.key) modes.add(step.hold?'hold':'key');
      if(step.click) modes.add(step.stroke?.length>1?'drag':step.stroke?'point':'click');
    }
  }
  return [...modes].sort();
}

function noteStore(root,env) {
  if(env.GA_LESSONS_DISABLED==='1') return;
  const workspace=realpathSync(lessonWorkspace(root,env,{create:false}));
  if(workspace===root || workspace.startsWith(root+path.sep)) return;
  const dir=authorIndex(workspace,'preferences');
  const st=lstatSync(dir,{throwIfNoEntry:false});
  if(st && (!st.isDirectory() || st.mode&0o077 || process.getuid && st.uid!==process.getuid())) return;
  return dir;
}

// A click alone is too generic. Match an action requested in both briefs or
// a specific shared control. Hash controls locally, never surface their names.
function noteKeys(root,record) {
  const {request}=read(root,'production/flow.json');
  const actions=extractMechanics(request??'').actions.map(a=>a.toLowerCase());
  const keys=new Map();
  for(const mode of gestures(record)) {
    const terms=new Set(actions);
    if(mode==='click' || mode==='key') {
      for(const route of record.routes) {
        if(route.errors.length) continue;
        for(const step of record.plan[route.name]) {
          if(mode==='click' && !step.stroke && step.click && !/^#?(start|go|play|restart|reset|retry|canvas|button)$/i.test(step.click)) terms.add(step.click);
          if(mode==='key' && step.key && !step.hold) terms.add(step.key);
        }
      }
    } else terms.add(mode);
    for(const term of [...terms].slice(0,12)) keys.set(sha256(JSON.stringify([record.viewport,mode,term]))+'.json',mode);
  }
  return keys;
}
const cleanReason=value=>typeof value==='string' && value.trim() && value.length<=360 && !/[\x00-\x1f\x7f]/.test(value);
export function remember(project,prefer,because,{cache,env=process.env}={}) {
  if(!['before','after'].includes(prefer)||!cleanReason(because)) throw Error('Choose before or after and give a one-line reason (1–360 characters)');
  const root=realpathSync(project),flow=read(root,'production/flow.json');
  const dir=noteStore(root,env);
  if(!dir) throw Error('Choose a separate private --lesson-workspace or enable local lessons');
  const folder=playFolder(root,flow,cache??workspaceBase(root,env));
  const after=lastPlay(folder);
  if(!after?.previous) throw Error('Play two distinct versions first. Use --try again --against ID.');
  const before=snapshot(folder,path.basename(after.previous));
  const chosen=prefer==='after'?after:before;
  const keys=noteKeys(root,chosen);
  if(before.build===after.build || JSON.stringify(before.viewport)!==JSON.stringify(after.viewport) ||
     !gestures(before).length || !gestures(after).length) throw Error('Both versions need successful player input on the same viewport');
  const evidence=row=>({build:row.build,session:path.basename(row.session),gestures:gestures(row)});
  const note={author:sha256(root),before:evidence(before),after:evidence(after),prefer,because,viewport:chosen.viewport};
  if(!keys.size) throw Error('Try a more specific interaction before transferring a preference');
  for(const key of keys.keys()) save(dir,key,JSON.stringify(note));
  return note;
}

export function recall(project,record,env=process.env) {
  const notes=new Map();
  try {
    const root=realpathSync(project);
    const dir=noteStore(root,env);
    if(!dir) return [];
    for(const [key,mode] of noteKeys(root,record)) {
      const raw=cached(dir,key,4096);
      if(!raw) continue;
      const row=JSON.parse(raw);
      if(row.author===sha256(root) || !cleanReason(row.because) || !['before','after'].includes(row.prefer) ||
         !row[row.prefer].gestures.includes(mode) || JSON.stringify(row.viewport)!==JSON.stringify(record.viewport)) continue;
      notes.set(row[row.prefer].build,{mode,because:row.because,build:row[row.prefer].build});
    }
  } catch { /* Optional private notes must never block play. */ }
  return [...notes.values()].slice(0,2);
}
