// A model can play before it has written a test or decided what counts as
// success. Replays describe the public game. They never grant a gate receipt.
import {inputEvidence} from './input-evidence.mjs';
import {retest} from './play-signals.mjs';
import {playChord,validChord} from './chords.mjs';
import {move} from './experience.mjs';
export {sessionText} from './experience.mjs';
import path from 'node:path';
import {recall} from './variants.mjs';
import {playCache,snapshot,workspaceBase,openWorkspace,lastPlay,commitPlay} from './workspace.mjs';
import {existsSync,mkdirSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {gameEntryURL,openBrowser,serve} from '../../../core/runtime.mjs';
import {playerClick,validStroke} from '../../../core/input-failure.mjs';
import {playableIdentity} from '../blind.mjs';
import {save} from '../discovery/cache.mjs';
import {lessonWorkspace} from '../flow/context.mjs';
import {creationBudget} from '../flow/budget.mjs';

function action(x) {
  if(typeof x==='string') x={click:x};
  if(typeof x==='number') x={wait:x};
  if(!x || typeof x!=='object' || Array.isArray(x) ||
    ['click','key','keys','wait'].filter(k=>x[k]!==undefined).length!==1 ||
    !validStroke(x)) throw Error('Use a selector, {click,stroke}, {key}, {keys,hold} or a delay in milliseconds');
  if(x.keys!==undefined) {
    if(!validChord(x.keys) || !Number.isInteger(x.hold) || x.hold<1 || x.hold>10000)
      throw Error('Use {keys:[...],hold} with distinct keys and a duration of 1 to 10000 ms');
    return {keys:x.keys,hold:x.hold};
  }
  if(x.hold!==undefined && (!x.key || !Number.isInteger(x.hold) || x.hold<1 || x.hold>10000))
    throw Error('Use {key,hold} with a duration of 1 to 10000 ms');
  if(x.wait!==undefined) {
    if(!Number.isInteger(x.wait)||x.wait<0||x.wait>10000) throw Error('Invalid wait (0 to 10000 ms per step). Split longer waits across steps within the remaining play time.');
    return {wait:x.wait};
  }
  if(typeof (x.click??x.key)!=='string' || !(x.click??x.key).trim() || (x.click??x.key).length>300)
    throw Error('Invalid selector or key');
  return x.key!==undefined?{key:x.key,...(x.hold && {hold:x.hold})}:{click:x.click,...(x.stroke && {stroke:x.stroke})};
}

export function playPlan(value) {
  // Preserve named routes (including a route named "click"). A standalone
  // input or a post-action delay is shorthand for the same validated sequence.
  if(typeof value==='string' || typeof value==='number' || (Array.isArray(value?.keys) && Number.isInteger(value.hold)) ||
    ['click','key','wait'].some(k=>value?.[k]!==undefined && !Array.isArray(value[k]))) value=[value];
  if(Array.isArray(value)) value={play:value};
  if(!value || typeof value!=='object') throw Error('Supply an array of inputs or named arrays');
  const paths=Object.entries(value);
  if(!paths.length || paths.length>6) throw Error('Play 1 to 6 routes at a time');
  return Object.fromEntries(paths.map(([id,list])=>{
    if(!Array.isArray(list) || list.length>32 || id.length>60) throw Error('Each named route needs an array of up to 32 inputs');
    const steps=list.flatMap(input=>{
      if(input?.wait===undefined || (input.click===undefined && input.key===undefined && input.keys===undefined)) return action(input);
      const {wait,...move}=input;
      return [action(move),action({wait})];
    });
    if(steps.length>32) throw Error('At most 32 inputs including waits per route');
    return [id,steps];
  }));
}

// The envelope adds capture options while preserving named routes such as video.
export function playRequest(value) {
  const envelope=value && typeof value==='object' && !Array.isArray(value) &&
    ('routes' in value) && (!Array.isArray(value.routes) ||
      typeof value.video==='boolean' || typeof value.frames==='boolean');
  if(!envelope) return {plan:playPlan(value),capture:{}};
  if(Object.keys(value).some(key=>!['routes','video','frames'].includes(key)) ||
    ['video','frames'].some(key=>value[key]!==undefined && typeof value[key]!=='boolean'))
    throw Error('Use {routes,video?:boolean,frames?:boolean} for capture options');
  return {plan:playPlan(value.routes),capture:{video:value.video===true,frames:value.frames===true}};
}

async function frame(page) {
  return page.evaluate(()=>{
    const controls=[];
    for(const el of document.querySelectorAll('button,canvas,svg,[role=button],input,a,[data-ga-action]')) {
      const r=el.getBoundingClientRect();
      if(!r.width || !r.height || !el.checkVisibility()) continue;
      const x=r.left+r.width/2,y=r.top+r.height/2;
      controls.push([el.id?'#'+el.id:el.localName,(el.getAttribute('aria-label')||el.innerText||'').trim().slice(0,42),
        Math.round(x),Math.round(y),el.disabled?'disabled':!el.contains(document.elementFromPoint(x,y))?'offscreen/covered':''].filter(v=>v!==''));
      if(controls.length>=28) break;
    }
    const lines=document.body.innerText.split(/\n/).map(x=>x.trim().slice(0,150)).filter(Boolean).slice(0,70);
    const motion=document.querySelector('canvas[data-motion]')?.dataset.motion;
    if(motion)lines.push('xyz · '+motion.slice(0,150));
    // Prefer published JSON over the optional in-page state hook. Both are
    // author-supplied observations, independent of the captured image.
    const published=document.querySelector('script[type="application/json"][data-ga-state]');
    let state;
    if(!published){
      try{
        const value=typeof window.__GA__?.state==='function'?window.__GA__.state():window.gameState;
        if(value!==undefined){
          const json=typeof value==='string'?value:JSON.stringify(value);
          state=json.length<=16384?JSON.parse(json):{unavailable:'Published state exceeds 16384 characters'};
        }
      }catch{state={unavailable:'Invalid published state JSON'}}
    }
    if(published) {
      const text=published.textContent;
      if(text.length>16384) state={unavailable:'Published state exceeds 16384 characters'};
      else {try {state=JSON.parse(text)} catch {state={unavailable:'Invalid published state JSON'}}}
    }
    return {lines,controls,...(state!==undefined && {state})};
  });
}

async function run(browser,url,plan,viewport,folder,deadline,capture={}){
  mkdirSync(folder,{recursive:true});
  const context=await browser.newContext({viewport,hasTouch:viewport.width<800,serviceWorkers:'block',
    ...(capture.video && {recordVideo:{dir:folder,size:viewport}})});
  const page=await context.newPage();
  const recording=page.video();
  const errors=[],states=[];
  // Slow rendering must not cancel the player's next input or retry the
  // same expensive failed capture. Formal verification is independent.
  const shoot=async name=>{
    const remaining=deadline-Date.now();
    if(remaining<=0) {errors.push(name+' unavailable: exploration time exhausted');return;}
    try {
      const jpeg=await page.screenshot({type:'jpeg',quality:75,timeout:Math.min(6500,remaining)});
      save(folder,name,jpeg);
    } catch(error) {errors.push(name+' unavailable: '+error.message.slice(0,140));}
  };
  try {
    page.setDefaultTimeout(2300);
    await page.context().routeWebSocket('**/*',socket=>socket.close());
    await page.context().route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort());
    page.on('pageerror',e=>errors.push(e.message.slice(0,200)));
    page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname);});
    const opening=Date.now();
    await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:8500});
    await page.waitForTimeout(320);
    const start=Date.now();
    states.push({...await frame(page),at:0});
    await shoot('opening.jpg');
    // WebGL initialization can take longer than a normal DOM action.
    // Scale only the exploratory wait, never the verification timeout.
    const inputMs=Math.min(8000,Math.max(2000,Date.now()-opening));
    for(const input of plan) {
      if(Date.now()+(input.wait??input.hold??0)>=deadline) {errors.push('Remaining exploration time exhausted');break;}
      if(input.wait!==undefined) await page.waitForTimeout(input.wait);
      else {
        if(input.hold) {
          await playChord(page,input.keys??[input.key],input.hold);
        } else if(input.key) await page.keyboard.press(input.key);
        else await playerClick(page,input.click,{stroke:input.stroke,touch:viewport.width<800,timeout:Math.max(1,Math.min(inputMs,deadline-Date.now()))});
        await page.waitForTimeout(220);
      }
      states.push({...await frame(page),at:Date.now()-start});
      if(capture.frames) {
        const image='step-'+String(states.length-1).padStart(2,'0')+'.jpg';
        await shoot(image);
        if(existsSync(path.join(folder,image))) states.at(-1).image=image;
      }
    }
    await shoot('last.jpg');
  } catch(e) {
    errors.push(e.message.slice(0,240));
    if(states.length) await shoot('last.jpg');
  }
  finally {await context.close();}
  const video=recording && await recording.path();
  return {states,errors:errors.slice(0,6),folder,...(video && {video})};
}

function view(route,prior,steps) {
  const {states,errors,folder}=route;
  const earlier=prior && view(prior);
  const events=states.map(({at,lines,controls,state,image},i)=>{
    const prev=states[i-1];
    const appeared=lines.filter(line=>!prev?.lines.includes(line));
    const disappeared=prev?.lines.filter(line=>!lines.includes(line));
    const now=controls.filter(c=>!prev?.controls.some(p=>JSON.stringify(c)===JSON.stringify(p)));
    return {at,...(state!==undefined && {state}),...(image && {image}),...(prev && steps && {action:move(steps[i-1],prev.controls)}),appeared:appeared.join(' · ').slice(0,i?380:680),
      ...(disappeared?.length?{gone:disappeared.join(' · ').slice(0,170)}:{}),
      ...(i&&now.length?{controls:now.slice(0,10)}:{})};
  });
  const result={frames:folder,...(route.video && {video:route.video}),errors,controls:states[0]?.controls,events};
  if(!earlier) return result;
  // Compare observations only. Clocks and random starting conditions may differ.
  const changed=events.findIndex((event,i)=>event.appeared!==earlier.events[i]?.appeared ||
    event.gone!==earlier.events[i]?.gone);
  return {...result,beforeFrames:earlier.frames,before:earlier.events.at(-1),beforeErrors:earlier.errors,
    ...(changed>=0 && {firstTextChange:{step:changed,was:earlier.events[changed]?.appeared}})};
}

export async function playSession(dir,{input,env=process.env,cache,against,automatic=false,opening=false}={}) {
  const work=openWorkspace(dir,cache??workspaceBase(dir,env));
  if(!work) return;
  const {root,folder,manifest:pkg,entry,build}=work;
  const budget=creationBudget(root,env);
  if(budget && budget.phase!=='explore') return;
  let previous=against?snapshot(folder,against):lastPlay(folder);
  if(automatic && !previous && (env.GA_LESSONS_DISABLED==='1' || lessonWorkspace(root,env)===root)) return;
  if(automatic && previous?.build===build && previous.runtime===work.runtime) return;
  if(previous?.host) {
    if(input===undefined) {
      // Preserve the exact device, coordinate system, sandbox and input timing.
      const {observe}=await import('./play-host.mjs');
      const {saveHostPlay}=await import('./replay.mjs');
      const {observations,image,captures}=await observe(root,{entry,steps:previous.plan.play,
        device:previous.host.device,frame:true});
      const saved=saveHostPlay(work,observations,previous,image,captures);
      const result=describe(saved,previous);
      return {...result,via:'play_game'};
    }
    if(against) throw Error('Use play_game with entry, replay and replacement steps for a host variation.');
    previous=undefined;
  }
  const authored=(pkg.play?.steps??[]).filter(step=>step?.click||step?.key)
    .map(({click,key,stroke})=>({click,key,stroke}));
  const request=playRequest(input??(automatic && previous?.opening?undefined:previous?.plan)??(automatic?authored.slice(0,3):[]));
  const {plan}=request;
  const capture=input===undefined?(previous?.capture??{}):request.capture;
  const viewport=pkg.platforms?.length===1 && pkg.platforms.includes('desktop')?
    {width:1200,height:800}:{width:390,height:844};
  if(against && JSON.stringify(previous.viewport)!==JSON.stringify(viewport)) throw Error('Replay on the same viewport as the selected session.');
  const session=path.join(folder,randomUUID());
  const {routes}=await playRoutes(root,{...pkg,entry},plan,viewport,budget,{session,build,capture});
  const record={build,viewport,touch:viewport.width<800,plan,capture,routes,session,...(opening && {opening:true})};
  const same=previous &&
    JSON.stringify(previous.viewport)===JSON.stringify(viewport);
  const before=same && (against || previous.build!==build || previous.runtime!==work.runtime) ? previous : undefined;
  commitPlay(work,record,before);
  return {...describe(record,before),reflections:recall(root,record,env)};
}

// Identify the last observation before the routes diverge. Equal inputs
// alone cannot establish that the simulation reached the same state.
function comparison(plan,routes) {
  if(routes.length<2) return;
  const paths=routes.map(r=>plan[r.name]);
  let prefix=0;
  while(paths.every(p=>prefix<p.length && JSON.stringify(p[prefix])===JSON.stringify(paths[0][prefix]))) prefix++;
  const observations=routes.map(r=>r.states[prefix]);
  const compare=read=>{
    if(observations.some(o=>!o)) return 'incomplete';
    const values=observations.map(read);
    if(values.some(v=>v===undefined)) return 'unknown';
    return new Set(values.map(v=>JSON.stringify(v))).size===1?'same':'different';
  };
  return {prefix,text:compare(o=>o.lines),published:compare(o=>o.state?.unavailable?undefined:o.state)};
}

function describe({build,viewport,plan,session,routes},before) {
  // Match inputs, not route names or their order. A redesign can change
  // every input. Keep its predecessor visible without claiming a paired run.
  const prior=before && {build:before.build,routes:before.routes.map(r=>({
    name:r.name,frames:r.folder,end:r.states.at(-1)?.lines.join(' · ').slice(-320)??'',error:r.errors[0]
  }))};

  return {build,viewport,plan,session,id:path.basename(session),previous:before?.session,prior,comparison:comparison(plan,routes),
    routes:routes.map(r=>{
      const steps=plan[r.name];
      const matched=before?.routes.find(old=>JSON.stringify(before.plan[old.name])===JSON.stringify(steps));
      const report=view(r,matched,steps);
      const evidence=route=>inputEvidence({steps,errors:route.errors,states:route.states.map(s=>({
        ...s,text:s.lines.join('\n'),stateError:s.stateError||s.state?.unavailable,
        state:typeof s.state==='string'?s.state:JSON.stringify(s.state)
      }))});
      report.inputEvidence=evidence(r);
      if(matched)report.retest=retest(evidence(matched),report.inputEvidence);
      if(matched) {
        const old=view(matched);
        report.events.forEach((e,i)=>{
          const priorEvent=old.events[i];
          if(priorEvent && JSON.stringify(priorEvent.state)!==JSON.stringify(e.state))
            e.previousState=priorEvent.state;
          const was=priorEvent?.appeared;
          if(was!==undefined && was!==e.appeared) e.was=was;
        });
      }
      return {name:r.name,...report};
    })};
}

export async function playRoutes(root,pkg,plan,viewport,budget,options={}) {
  const {session=path.join(playCache,'studies',randomUUID()),build=playableIdentity(root,pkg).digest}=options;
  const {entry}=pkg;
  const deadline=Date.now()+Math.min(60000,budget?.explorationMs??60000);
  const server=await serve(root,{scope:'game',responseHeaders:{'Content-Security-Policy':
    "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; form-action 'none'; base-uri 'none'"}});
  let browser;
  const routes=[];
  let timer;
  try {
    browser=await openBrowser('chromium',{manifest:pkg});
    timer=setTimeout(()=>browser.close().catch(()=>{}),Math.max(1,deadline-Date.now()));
    const url=new URL(gameEntryURL(server.base,entry,options));
    for(const [name,steps] of Object.entries(plan)) {
      if(Date.now()>=deadline) {
        routes.push({name,states:[],errors:['Exploration budget exhausted before route'],folder:path.join(session,String(routes.length))});
        continue;
      }
      const result=await run(browser,url,steps,viewport,path.join(session,String(routes.length)),deadline,options.capture);
      routes.push({name,...result});
    }
  } finally {clearTimeout(timer);await browser?.close();await server.close();}
  if(!options.session && playableIdentity(root,{...pkg,entry}).digest!==build) throw Error('Build changed during play. Try again.');
  const record={build,viewport,plan,session,routes};
  return options.session?record:describe(record);
}
