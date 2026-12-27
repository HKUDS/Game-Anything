// The installed MCP's game-specific event handlers. No agent or editing loop.
import {inputEvidence} from './input-evidence.mjs';
import {leadingHint,depthReview,sequenceAdvice} from './depth.mjs';
import {designReview} from './design-review.mjs';
import {designCheck} from './design-check.mjs';
import {join,relative,dirname} from 'node:path';
import {lstatSync,readdirSync,readFileSync,writeFileSync,mkdirSync,mkdtempSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {lessonWorkspace} from '../flow/context.mjs';
import {authorIndex,playFolder,playCache} from './workspace.mjs';
import {guestHost,gameVersion} from '../../../../scripts/guest-host.mjs';
import {regularFile} from '../reuse-files.mjs';

const digest=data=>createHash('sha256').update(data).digest('hex');
const confirmed=new Set(['script-extra-directory','class-without-id','duplicate-binding','read-before-initialization','three-fog-uniforms']);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const clean=o=>!!o.jpeg&&!o.errors.length&&!o.blocked?.length&&o.states.length===o.steps.length+1&&o.states.every(s=>s.observed!==false);
const moduleKey=(dir,receipt,item)=>dir.startsWith('agx-')?dir+'@'+receipt.sha256:
  receipt.archiveId?'agx-'+receipt.archiveId+'@'+receipt.sourceSha256:
  receipt.adapterSha256?dir+'@'+item.sha256:dir;
const physical=s=>typeof s==='string'||s?.key||s?.keys||s?.point||s?.drag||s?.selector||s?.click;
const action=o=>o.steps.some(physical);
const privateDir=dir=>{
  // Two fresh hosts can open the same author history concurrently.
  try{mkdirSync(dir,{mode:0o700});}catch(e){if(e.code!=='EEXIST')throw e;}
  const st=lstatSync(dir);
  if(!st.isDirectory()||process.getuid&&process.getuid()!==st.uid)throw Error('Invalid private directory');
  return dir;
};

export function studioContext(ws,env=process.env,player){
  const enabled=env.GA_LESSONS_DISABLED!=='1';
  // Default sessions share only hashed, verified outcomes. Hosts may isolate an author explicitly.
  if(enabled&&!env.GA_LESSON_WORKSPACE)mkdirSync(playCache,{recursive:true,mode:0o700});
  const author=enabled?privateDir(env.GA_LESSON_WORKSPACE?lessonWorkspace(ws,env):playCache):ws;
  const folder=privateDir(playFolder(ws,undefined,privateDir(authorIndex(author,'sessions',true))));
  const learned=enabled?privateDir(authorIndex(author,'observed',true)):null;
  const project=digest(ws);
  const histories=new Map();
  const key=o=>JSON.stringify([o.entry,o.device]);
  function version(entry){
    if(entry==='game/index.html')try{return gameVersion(join(ws,'game'));}catch{}
  }
  // Persist only project-local routes. A new session may repeat the last
  // interaction, never another project's inputs or a numeric handle from it.
  const taken=new Map();
  const recent=readdirSync(folder,{withFileTypes:true}).filter(d=>d.isDirectory()&&/^(use_part|play|replay)-/.test(d.name))
    .map(d=>[d.name,lstatSync(join(folder,d.name)).mtimeMs]).sort((a,b)=>a[1]-b[1]).slice(-64);
  for(const [name] of recent)try{
    const file=regularFile(folder,name+'/record.json');
    if(lstatSync(file).size>1024*1024)continue;
    const o=JSON.parse(readFileSync(file));
    if(name.startsWith('use_part-'))taken.set(o.directory,o);
    else if(o.entry&&o.steps?.length&&o.build)histories.set(key(o),{...o,runId:name});
  }catch{}
  function record(name,data,image){
    const dir=mkdtempSync(join(folder,name+'-'));
    if(name==='use_part')taken.set(data.directory,data);
    writeFileSync(join(dir,'record.json'),JSON.stringify(data,null,2),{flag:'wx'});
    if(image)writeFileSync(join(dir,'frame.jpg'),Buffer.from(image,'base64'),{flag:'wx'});
    return relative(ws,dir);
  }
  // Restore only validated author goals. Old wins, inputs and diagnoses never
  // count as proof for a new connection.
  let saved;
  const designs=readdirSync(folder,{withFileTypes:true}).filter(d=>d.isDirectory()&&d.name.startsWith('design-'))
    .map(d=>[d.name,lstatSync(join(folder,d.name)).mtimeMs]).sort((a,b)=>b[1]-a[1]);
  if(designs.length)try{
    const file=regularFile(folder,designs[0][0]+'/record.json');
    if(lstatSync(file).size<4096)saved=JSON.parse(readFileSync(file));
  }catch{}
  const design=designCheck(saved,goals=>record('design',goals));
  const required=(env.GA_DESIGN_REVIEW||'').split(',').filter(Boolean);
  if(required.some(k=>!['strategy','levels','assets','depth'].includes(k)))throw Error('Invalid GA_DESIGN_REVIEW focus.');
  const review=designReview(design,version,required);
  // Only author inputs survive. An edited build still runs the full matrix
  // and fixed-control probes, and an explicit current test takes precedence.
  function priorContrast(){
    if(!guests?.latest()||!review()?.checks.matrix?.unmeasured)return;
    const names=readdirSync(folder,{withFileTypes:true}).filter(d=>d.isDirectory()&&d.name.startsWith('contrast-'))
      .map(d=>[d.name,lstatSync(join(folder,d.name)).mtimeMs]).sort((a,b)=>b[1]-a[1]);
    for(const [name] of names.slice(0,64))try{
      const file=regularFile(folder,name+'/record.json');
      if(lstatSync(file).size>65536)continue;
      const {args,review:r}=JSON.parse(readFileSync(file));
      if(r?.checks?.matrix?.status!=='observed'||r.status==='rework'||args?.entry!=='game/index.html'||
        !Array.isArray(args.setups)||!Array.isArray(args.routes))continue;
      return {entry:args.entry,setups:args.setups,routes:args.routes,frame:false};
    }catch{}
  }
  function previous(id){
    if(!learned)return;
    try{
      const file=regularFile(learned,digest(id)+'.json');
      if(lstatSync(file).size>512)return;
      const r=JSON.parse(readFileSync(file));
      if(r.project!==project&&r.id===digest(id)&&/^[a-f0-9]{64}$/.test(r.build))return r.build;
    }catch{}
  }
  function remember(id,build){
    if(!learned)return;
    try{writeFileSync(join(learned,digest(id)+'.json'),JSON.stringify({id:digest(id),project,build}),{flag:'wx',mode:0o600});}
    catch(e){if(e.code!=='EEXIST')throw e;}
  }
  const seconds=Number(env.GA_CODEX_PLAYER_SECONDS);
  let guests,availability='off',checked;
  const retest=player?player.retest:env.GA_CODEX_PLAYER_RETEST==='1';
  const invite=options=>guestHost(ws,{...options,brief:'',records:privateDir(join(folder,'guests')),
    limit:retest?2:1,revisionOnly:true,deadline:Number(env.GA_DEADLINE_MS||Infinity)});
  if(player){
    guests=invite({runner:player.runner});
    availability='ready';
  }else if(seconds>=10&&seconds<=120&&Number.isInteger(seconds)){
    const profile=JSON.parse(env.GA_PLAYER_PROFILE||'{}');
    availability='provider unavailable';
    if(profile.env_key&&env[profile.env_key]){
      guests=invite({runner:process.execPath,runnerArgs:[fileURLToPath(new URL('../../../../scripts/codex-player.mjs',import.meta.url))],
        seconds});
      availability='ready';
    }
  }
  function changed(o){
    if(o.version)return o.version!==version(o.entry);
    if(!o?.assets?.length)return false;
    const root=join(ws,dirname(o.entry));
    try{return o.assets.some(([name,hash])=>digest(readFileSync(regularFile(root,name)))!==hash);}
    catch{return true;}
  }
  function learn(prior,o,result){
    if(o.entry.includes('?')||!enabled||!clean(o)||!action(o)||!prior?.errors.length||prior.build===o.build||!same(prior.steps,o.steps))return;
    for(const hint of prior.diagnoses??[]){
      if(!confirmed.has(hint.signature)||o.diagnoses?.some(d=>d.signature===hint.signature))continue;
      if(hint.found&&!o.assets?.some(([name])=>name===hint.found))continue;
      if(hint.id&&!o.states.some(s=>s.controls?.some(c=>c[0]===hint.id)))continue;
      // Removing the entire script also clears a startup exception. Require a
      // visible response on the same route before reusing that observation.
      if(['read-before-initialization','three-fog-uniforms'].includes(hint.signature)&&
         !o.steps.some((step,i)=>physical(step)&&o.states[i+1].text!==o.states[i].text))continue;
      remember(hint.signature,o.build);
      (result.cleared??=[]).push(hint.signature);
    }
  }
  async function played(o,image,replay,probe,probeRoutes){
    const offline=clean(o);
    const prior=histories.get(key(o));
    const sameRoute=prior&&same(o.steps,prior.steps);
    const changedBuild=prior&&(prior.version&&o.version?prior.version!==o.version:prior.build!==o.build);
    const retest=Boolean(offline&&changedBuild&&sameRoute&&prior.errors.length);
    const result={offline,retest,...(o.entry.includes('?')&&{testEntry:o.entry}),kind:sameRoute?(changedBuild?'replay after edit':'repeat'):'exploration'};
    if(o.reference)return result;
    if(o.errors.some(message=>/^Identifier '[^']+' has already been declared/.test(message))){
      (o.diagnoses??=[]).push({signature:'duplicate-binding',
        cause:'Two declarations claim the same binding in one scope. This can prevent the entire script from starting.',
        fix:'Check declarations and imports in the failing scope. Share the intended binding or rename the distinct one and its references. Recheck the original input.'});
    }
    if(o.display?.engines?.includes('three')&&o.errors.some(message=>/Cannot read properties of undefined .*refreshFogUniforms/.test(message))){
      (o.diagnoses??=[]).push({signature:'three-fog-uniforms',
        cause:'Three.js failed while refreshing a material’s fog uniforms.',
        fix:'Check ShaderMaterial with fog enabled. Merge a clone of THREE.UniformsLib.fog into its uniforms, or disable fog if the shader does not use it. Replay the first action.'});
    }
    const early=o.errors.map(message=>/^Cannot access '([^']{1,90})' before initialization/.exec(message)).find(Boolean);
    if(early){
      (o.diagnoses??=[]).push({signature:'read-before-initialization',
        cause:`A startup or event handler read ${early[1]} before its declaration finished initializing.`,
        fix:'Check the first read and any cyclic imports. Start the game after class and value initialization, then repeat the same action and check for a visible response.'});
    }
    for(const hint of o.diagnoses??[]){
      const priorBuild=previous(hint.signature);
      if(priorBuild)hint.previouslyClearedOn=priorBuild;
    }
    if(retest)learn(prior,o,result);
    for(const item of o.components??[]){
      const [dir,...parts]=item.file.split('/');
      const live=dir.startsWith('agx-');
      try{
        const base=join(ws,dirname(o.entry));
        const metadata=JSON.parse(readFileSync(regularFile(base,dir+'/'+(live?'agx-part.json':'part.json'))));
        const hash=(live?metadata.files:metadata.hashes)?.[parts.join('/')];
        const receipt=taken.get(dirname(o.entry)+'/'+dir);
        item.original=!!receipt&&receipt.manifestHash===digest(readFileSync(regularFile(base,dir+'/'+(live?'agx-part.json':'part.json'))))&&hash===item.sha256;
        item.source=metadata.component?.origin?.page??metadata.source;
        item.version=metadata.version;
        item.selectedEntry=live?receipt?.entry==='game/'+item.file:receipt?.imports?.includes('./'+item.file);
        if(o.entry==='game/index.html'&&item.original&&item.selectedEntry&&offline&&item.called>0&&
           dir!=='part-three'&&dir!=='part-scene'){
          // A public listing can retain its ID across archive revisions.
          const selected=moduleKey(dir,receipt,item);
          remember('module/'+selected,o.build);
          if(item.inputWindows?.length){
            remember('input/'+selected,o.build);
            const before=prior?.components?.find(c=>c.file===item.file&&c.sha256===item.sha256);
            if(sameRoute&&changedBuild&&before?.original&&before.selectedEntry&&before.called===0&&clean(prior))
              remember('recovered/'+selected,o.build);
          }
        }
      }catch{item.original=false;}
    }
    // A selected part can be intentionally set aside. Describe only this
    // route, without treating a sibling, import or modified file as reuse.
    if(o.entry==='game/index.html'&&taken.size){
      const assets=new Set(o.assets?.map(([name])=>'game/'+name));
      result.parts=[...taken.values()].map(({id,entry,imports})=>{
        const paths=entry?[entry]:(imports??[]).map(name=>'game/'+name.slice(2));
        const selected=o.components?.find(c=>paths.includes('game/'+c.file));
        const status=!paths.some(name=>assets.has(name))?'not loaded on this route':
          !selected?'loaded, coverage unavailable':!selected.original?(selected.called>0?'called, source unverified':'loaded, source unverified'):
          selected.called>0?'called':'loaded, no call observed';
        // A clean same-input replay can contradict earlier runtime evidence.
        // Keep the observation separate from diagnoses and successful fixes.
        if(status==='not loaded on this route'&&offline&&changedBuild&&sameRoute&&
           action(o)&&clean(prior)&&id!=='three'&&id!=='scene'){
          const before=prior.components?.find(c=>paths.includes('game/'+c.file)&&c.original&&c.selectedEntry&&c.called>0);
          if(before){
            const dir=before.file.split('/')[0];
            const receipt=taken.get('game/'+dir);
            if(receipt)remember('absent/'+moduleKey(dir,receipt,before),o.build);
          }
        }
        return {id,status};
      });
    }
    const currentReview=o.entry==='game/index.html'&&review();
    if(currentReview&&o.device==='desktop'){
      const valid=offline&&action(o);
      const play=valid?{status:'observed'}:{status:'needs-test',next:'Fix errors and run play_game with real controls.'};
      let part;
      if(valid&&currentReview.checks.asset&&probe){
        const id=result.parts?.find(p=>p.status==='called'&&!['three','scene'].includes(p.id))?.id;
        const edited=result.parts?.find(p=>p.status==='called, source unverified'&&!['three','scene'].includes(p.id));
        if(!id&&edited)part={id:edited.id,status:'needs-test',issue:'called, source unverified',
          next:'The module ran but its source or manifest does not match the installed receipt. Registration alone cannot repair provenance. Preserve edits separately, compare with the installed original, keep the selected import intact and move custom behavior to a game adapter. Then replay the interaction. Do not change the receipt.'};
        if(id)try{part=await probe(id)}catch{part={status:'needs-test',next:'The isolated control failed. Check the exposed part and replay a shorter action.'}}
      }
      const repeated=inputEvidence(o).progress?.repeatedSolutions?.length;
      let depth,hint;
      if(currentReview.checks.depth){
        hint=leadingHint(o);
        if(valid&&probeRoutes&&!hint&&inputEvidence(o).outcome==='won'){
          try{depth=await depthReview(o,probeRoutes)}
          catch{depth={status:'needs-test',next:'Could not replay the simpler controls. Check runtime errors and try a shorter route.'}}
        }
      }
      result.review=review({version:o.version,play,part,repeated,hint,depth,sequence:currentReview.checks.depth&&sequenceAdvice(o)});
    }
    // Each replay gets its own isolated browser context. The first player
    // invitation is separate from checks on an existing player's route.
    async function replayAuthor(){
      if(changedBuild&&!sameRoute&&prior.steps.length&&changed(prior)){
        const test=await replay({entry:o.entry,steps:prior.steps,device:o.device,frame:true});
        if(!test.isError){
          const r=JSON.parse(test.content[0].text);
          r.version=o.version;
          result.replayed={against:prior.runId,errors:r.errors,after:r.states?.at(-1)?.text?.slice(-240),comparison:r.comparison};
          const jpg=test.content.find(c=>c.type==='image')?.data;
          if(jpg){
            learn(prior,r,result.replayed);
            result.replayed.evidence=record('replay',r,jpg);
            histories.set(key(o),r);
          }
        }
      }
      if(o.steps.length||o.errors.length||!prior)histories.set(key(o),o);
    }
    async function replayPlayer(){
      if(o.entry!=='game/index.html')return;
      result.player=availability;
      if(!guests)return;
      const gate=review();
      if(!guests.latest()&&gate&&gate.status!=='ready'){
        result.player=gate.status;
        return;
      }
      if(!guests.latest()&&offline){
        const invite=await guests.call('fresh_player',{});
        result.player=JSON.parse(invite.content[0].text).status;
        if(result.player==='invited')await guests.call('player_report',{waitSeconds:20});
      }
      if(!guests.latest())return;
      const info=guests.info(guests.latest());
      result.player=info.status;
      if(!info.authorChanged||!info.replay_guest)return;
      const route=JSON.stringify([o.version??o.build,info.guestBuild,info.replay_guest.attempt]);
      if(checked===route)return;
      const receipt=await guests.call('replay_guest',info.replay_guest,replay);
      if(receipt.isError){
        result.playerReplay={completed:false,errors:[receipt.content[0].text.slice(0,200)]};
        return;
      }
      const proof=JSON.parse(receipt.content[0].text);
      const completed=!!proof.completed&&(!o.version||o.version===proof.currentBuild);
      result.playerReplay={completed,changed:proof.changed,steps:proof.steps,frames:proof.frames,
        previousEndpoint:proof.previousEndpoint,endpoint:proof.endpoint,
        timingMode:proof.timingMode,timingNote:proof.timingNote,progressComparison:proof.progressComparison,
        errors:proof.errors?.map(e=>e.split('\n')[0].slice(0,200)),status:proof.status,currentBuild:proof.currentBuild};
      if(completed)checked=route;
    }
    const authorReplay=replayAuthor();
    if(!guests?.latest())await authorReplay;
    await Promise.all([authorReplay,replayPlayer().catch(()=>{result.player='Player check unavailable. Author play retained.';})]);
    result.version=o.version;
    result.evidence=record('play',{...o,...result},image);
    if(image)result.frame=result.evidence+'/frame.jpg';
    return result;
  }
  const playerStatus=guests?'One authorized independent player joins the first working build automatically. Feedback arrives with play results.'+(retest?' After an edit and replay, call fresh_player once for a new first impression.':''):'Author play only. No independent player is configured for this session.';
  return {design,review,required,priorContrast,guests,playerStatus,version,record,previous,played,selected:dir=>taken.get(dir),feedback:()=>guests?.takeFeedback()};
}
