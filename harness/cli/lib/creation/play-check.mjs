// Portable CLI over the same scoped observer used by MCP. No project marker required.
import {mkdtempSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createRules} from '../../../../integrations/skills/ga-threejs/references/rules.mjs';
import {createPlayObserver,observe,playReceipt,checkImports,readChapterPlan} from './play-host.mjs';

export async function checkPlay(args) {
  if(args[0]==='--help'){
    console.log('game-anything check-play --chapters [phone|desktop]\ngame-anything check-play [--imports] [JSON_STEPS] [game/index.html] [desktop|phone]\nExample: game-anything check-play \'["#start",{"key":"ArrowUp","hold":500}]\'');
    return;
  }
  if(args[0]==='--chapters'){
    const device=args[1]??'phone',started=Date.now();
    if(args.length>2||!['desktop','phone'].includes(device))throw Error('Use check-play --chapters [phone|desktop]');
    const steps=chapterSteps(await readChapterPlan(process.cwd()));
    const result=await recordPlay({entry:'game/index.html',steps,device,started});
    const chapters=chapterReport(result);
    console.log(JSON.stringify({chapters,dir:result.dir,errors:result.errors,blocked:result.blocked,frame:result.frame}));
    if(!chapters.complete||!result.frame)process.exitCode=1;
    return;
  }
  const importsOnly=args[0]==='--imports';
  if(importsOnly)args=args.slice(1);
  const [raw='[]',entry='game/index.html',device='desktop']=args;
  const steps=JSON.parse(raw);
  if(args.length>3||!Array.isArray(steps))throw Error('Use check-play --help');
  const started=Date.now();
  const diagnoses=await checkImports(process.cwd(),entry);
  if(importsOnly){
    console.log(JSON.stringify({entry,diagnoses,executed:false,elapsedMs:Date.now()-started}));
    if(diagnoses.length)process.exitCode=1;
    return;
  }
  if(diagnoses.length)console.error(JSON.stringify({diagnoses,executed:false}));
  const result=await recordPlay({entry,steps,device,started});
  console.log(JSON.stringify(playReceipt(result)));
  if(result.errors.length||!result.frame||result.states.length!==steps.length+1)process.exitCode=1;
}

async function recordPlay({entry,steps,device,started}){
  return savePlay(await observe(process.cwd(),{entry,steps,device,frame:true}),started);
}

function savePlay({observations:o,image,captures},started){
  const dir=mkdtempSync(resolve('.ga-play-'));
  const save=(name,data)=>writeFileSync(resolve(dir,name),data,{flag:'wx'});
  if(image)save('final.jpg',Buffer.from(image,'base64'));
  for(const c of captures)save('step-'+c.step+'.jpg',Buffer.from(c.image,'base64'));
  const result={...o,dir,elapsedMs:Date.now()-started,frame:image?'final.jpg':null};
  save('trace.json',JSON.stringify(result,null,2));
  return result;
}

// Called only after a new local build. The frame is diagnostic even if the
// first move loses. Never treat it as proof of a solution or a quality gate.
// Derive an actual failed attempt from the installed rules. A queue with
// custom hours can exceed the input budget. Never claim recovery on a partial trace.
export function firstSteps(plan){
  const steps=[{capture:true}];
  if(plan){
    const {state,press}=createRules(plan);
    const bad=state.slots.findIndex(s=>s.kind==='danger');
    const index=plan.mode==='queue'?-1:bad>=0?bad:0;
    while(steps.length<19&&state.outcome==='playing'){
      press(index);
      steps.push({key:index<0?'Space':String(index+1)});
    }
    if(state.outcome==='lost')steps.push({wait:160,capture:true},{key:'1'},{wait:120,capture:true});
    else steps.length=1;
  }
  return [...steps,{key:'2'},280];
}

export function describeMove(r,steps=firstSteps()){
  const read=s=>{try{return JSON.parse(s.state)}catch{return {}}};
  const states=r.states.map(read);
  const i=states.findIndex(s=>s.outcome==='lost');
  const reset=i>=0&&states.slice(i+1).find(s=>s.event?.kind==='reset');
  const recovery=!!reset&&reset.outcome==='playing'&&reset.level===states[i].level;
  const before=r.states[0],after=r.states.at(-1);
  const opening=r.captures.some(c=>c.step===0);
  let event=null;
  try{event=JSON.parse(after.state).event??null;}catch{}
  const complete=Boolean(event&&opening&&r.jpeg&&r.states.length===steps.length+1&&!r.errors.length&&!r.blocked?.length);
  return {complete,recovery,keys:steps.filter(s=>s.key).map(s=>s.key),
    action:'2',event,initial:before?.text,after:after?.text,errors:r.errors,blocked:r.blocked};
}

// Reuse the real author path. The CLI also retains local files for offline review.
export function recordingObserver(){
  const observer=createPlayObserver();
  const files={},shots={};
  return {
    async sheet(){
      // Compose only in-memory browser JPEGs. No author paths or HTML.
      const d=shots.desktop,p=shots.phone;
      if(!d?.image||d.captures.length!==3)return;
      const phone=p?.image&&p.captures[0]?.image;
      const frames=[...d.captures.map(c=>c.image),d.image,...(phone?[phone,p.image]:[])];
      const {default:sharp}=await import('sharp');
      const background='#111820';
      const panels=await Promise.all(frames.map(async(data,i)=>{
        const input=await sharp(Buffer.from(data,'base64')).resize(i<4?616:186,404,{fit:'contain',background}).toBuffer();
        return {input,left:i<4?i%2*620:1240,top:i<4?Math.floor(i/2)*408:(i-4)*408};
      }));
      const bytes=await sharp({create:{width:phone?1426:1236,height:812,channels:3,background}}).composite(panels).jpeg({quality:91}).toBuffer();
      const path=resolve(files.desktop.dir,'review.jpg');
      writeFileSync(path,bytes,{flag:'wx'});
      return {path,order:phone?'左上首屏、右上失误、左下重试、右下操作。竖屏第二关和终局。':'左上首屏、右上失误、左下重试、右下操作。'};
    },
    files,close:()=>observer.close(),
    async observe(workspace,request){
      const started=Date.now();
      const sample=await observer.observe(workspace,request);
      shots[request.device]=sample;
      const r=savePlay(sample,started);
      files[request.device]={dir:r.dir,trace:'trace.json',frame:r.frame,
        opening:r.captures.some(c=>c.step===0)?'step-0.jpg':null,
        moments:r.captures.map(({step})=>{
          let state;
          try{state=JSON.parse(r.states[step+1].state);}catch{}
          return {frame:'step-'+step+'.jpg',level:state?.level,outcome:state?.outcome,event:state?.event?.kind};
        })};
      return sample;
    }
  };
}

// Only for fresh built-in games. The host proposes keys from its own rules, then
// verifies them on the phone page. No workspace script runs inside the host.
export function phoneSteps(plan){
  const key=i=>({key:i===-1?'Space':String(i+1)});
  if(plan.mode==='timing'){
    const index=plan.count===3?2:1;
    const physical=plan.mirror?plan.count-1-index:index;
    return [{waitForCursor:physical},key(physical),240,key(0),180];
  }
  const path=solveLevel(plan,[]);
  return path?[...path.map(key),520,key(0),200]:[key(0),300];
}

function solveLevel(plan,prefix){
  const paths=[[]],seen=new Set();
  for(let n=0;n<paths.length&&n<1024;n++){
    const path=paths[n],r=createRules(plan);
    for(const i of [...prefix,...path])r.press(i);
    const s=r.state;
    if(s.outcome==='won')return path;
    if(s.outcome!=='playing'||path.length>=12)continue;
    const hash=JSON.stringify([s.cursor,s.time,s.slots.map(v=>v.label)]);
    if(seen.has(hash))continue;
    seen.add(hash);
    const choices=s.route?.legal??s.slots.flatMap((slot,i)=>plan.mode!=='queue'||slot.active?[i]:[]);
    if(plan.mode==='queue')choices.push(-1);
    for(const i of choices)paths.push([...path,i]);
  }
}

// Independently replay controls on the actual page after an edit. Never seek
// the clock or install a solver in the game. Stop at the regular route budget.
export function chapterSteps(plan){
  const paths=[],prefix=[];
  if(plan.mode==='timing'){
    const choices=plan.count===3?[[2],[2],[2,0,2]]:[[1],[3],[3,4,1]];
    for(const path of choices)paths.push(path.map(i=>plan.mirror?plan.count-1-i:i));
  }else{
    for(let level=1;level<=3;level++){
      const path=solveLevel(plan,prefix);
      if(!path)break;
      paths.push(path);
      prefix.push(...path,0);
    }
  }
  const steps=[];
  for(const [i,path] of paths.entries()){
    // Timing starts on the transition key. Capture that opening without
    // inserting a fixed pause that can consume the first target window.
    const actions=[];
    if(i){
      if(plan.mode==='timing')actions.push({key:'1',capture:i===1});
      else actions.push({key:'1'},{wait:180,capture:i===1});
    }
    for(const index of path){
      if(plan.mode==='timing')actions.push({waitForCursor:index});
      actions.push({key:index===-1?'Space':String(index+1)});
    }
    actions.push(380);
    if(steps.length+actions.length>32)break;
    steps.push(...actions);
  }
  return steps.length?steps:phoneSteps(plan);
}

export function chapterReport(o){
  const wins=[];
  let opened=false;
  for(const record of o.states){
    let s;
    try{s=JSON.parse(record.state)}catch{continue}
    if(!s||s.level!==wins.length+1||wins.length===3)continue;
    if(s.outcome==='playing')opened=true;
    if(opened&&s.outcome==='won'){
      wins.push({level:s.level,goal:s.goal,rules:s.rules});
      opened=false;
    }
  }
  const complete=wins.length===3&&!o.errors.length&&!o.blocked?.length&&o.states.length===o.steps.length+1;
  return {complete,wins,device:o.device,inputs:o.steps.filter(s=>s.key).map(s=>s.key),
    note:complete?'三关键盘通关已实测。核对画面和需求，符合就交付入口、操作和已知不足。触控和真人体验另验。':
    'Partial route. Inspect after and errors. Use ordinary steps for custom rules or long schedules.'};
}

export function inspectProgress(o){
  const states=o.states.map(s=>{try{return JSON.parse(s.state)}catch{return {}}});
  const win=states.findIndex(s=>s.level===1&&s.outcome==='won');
  const second=win>=0&&states.slice(win+1).find(s=>s.level===2&&s.outcome==='playing');
  return {enteredSecond:!!second&&!o.errors.length&&!o.blocked?.length,first:states[0]?.goal,
    next:second?.goal,change:second?.rules,errors:o.errors,blocked:o.blocked};
}
