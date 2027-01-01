import {mkdtempSync,realpathSync,writeFileSync,renameSync,rmSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {gamePlan} from './game-plan.mjs';
import {readChapterPlan,readSketch,savePlayedCopy} from './play-host.mjs';
import {chapterSteps,chapterReport,firstSteps,describeMove} from './play-check.mjs';

// Keep the initial generated data block and author code separate. Only replace
// a block we can reproduce exactly. Never reformat the rest of the file.
export function argsForPlan(plan){
  const options={...plan};
  if(options.mode==='timing')delete options.count;
  return 'const plan='+JSON.stringify(options,null,2)+';';
}

export const designHeader='// Edit the design here. Test edits with play_game({chapters:true,device:"phone"}) or ./node_modules/.bin/game-anything check-play --chapters.\n';

// Offer small alternatives for this board, without guessing the subject,
// changing anything automatically or inferring quality from a winning replay.
export function artChoices(plan){
  const suggestions=[];
  const offer=(when,change)=>{
    if(Object.entries(change).some(([key,val])=>typeof val==='object'
      ?Object.entries(val).some(([k,v])=>plan[key]?.[k]!==v)
      :plan[key]!==val))suggestions.push({when,change});
  };
  if(plan.loft)offer('弯曲尾部并增加亮斑',{loft:{bend:plan.loft.bend>0?-.65:.65,pattern:'spots'}});
  if(plan.loft)offer('提亮轮廓并保留面部明暗',{loft:{glow:1},accent:'#82f8dd'});
  if(plan.body!=='none')offer('主角太小',{framing:'portrait'});
  if(plan.mode!=='timing')offer('操作点挤在一起',{framing:'tableau'});
  if(plan.mode==='queue')offer('强调手作或运输感',{cargo:plan.cargo==='basket'?'crate':'basket'});
  if(['ridge','lagoon','dunes'].includes(plan.scenery))offer('加深两侧落差',{relief:'gorge'});
  if(plan.mode==='timing')offer('静物改为游动的小生物',{token:'mote'});
  if(!plan.loft&&plan.body!=='none')offer('增加表面细节',{craft:plan.craft==='inlaid'?'carved':'inlaid'});
  offer('增强远近层次',{detail:'lush'});
  offer('改变光照时段',{light:plan.light==='dawn'?'dusk':'dawn'});
  return suggestions;
}

export async function refinePlan(ws,changes){
  if(!changes||Array.isArray(changes)||typeof changes!=='object'||!Object.keys(changes).length)
    throw Error('Provide one or more changed game fields.');
  const root=realpathSync(ws),file=join(root,'game/sketch.mjs');
  const original=await readChapterPlan(root);
  const oldBlock=designHeader+argsForPlan(original);
  const merged={...original,...changes};
  if(changes.shape&&typeof changes.shape==='object'&&!Array.isArray(changes.shape))
    merged.shape={...original.shape,...changes.shape};
  if(changes.loft&&typeof changes.loft==='object'&&!Array.isArray(changes.loft))
    merged.loft={...original.loft,...changes.loft};
  if(merged.mode!==original.mode)throw Error('To change the game mode edit game/sketch.mjs directly.');
  if(changes.layout&&original.mode==='timing'&&!('count' in changes))delete merged.count;
  const {plan,warnings}=gamePlan(merged);
  const next=designHeader+argsForPlan(plan);
  if(next===oldBlock)throw Error('No design changed. Pass a different field value or run check-play --chapters.');
  const read=()=>readSketch(root);
  const source=read();
  if(!source.startsWith(oldBlock+'\n'))throw Error('Preserved a custom design. Edit the plan directly and use check-play --chapters.');
  const temporary=mkdtempSync(join(root,'.ga-refine-'));
  try{
    const path=join(temporary,'sketch.mjs');
    writeFileSync(path,next+source.slice(oldBlock.length),{mode:statSync(file).mode&0o777,flag:'wx'});
    if(read()!==source)throw Error('Sketch changed while refining. Review the current plan.');
    renameSync(path,file);
  }finally{rmSync(temporary,{recursive:true,force:true});}
  return {plan,warnings};
}

export async function refineGame(ws,changes,observer){
  const {plan,warnings}=await refinePlan(ws,changes);
  return reviewGame(ws,{plan,warnings},observer,Object.keys(changes));
}

// Run the same replay on a fresh build and a later art change. An empty
// changes list denotes the initial build, never a fabricated refinement.
export async function reviewGame(ws,{plan,warnings=[]},observer,changed=[]){
  const entry='game/index.html',images=[];
  const summary={entry,changed,warnings:[...warnings],controls:{
    route:'Tap a landing or press its number to jump one or two spaces.',
    timing:'Wait for alignment and tap the target, press its number or use Space.',
    switch:'Tap a lamp or press its number to toggle the linked positions.',
    queue:'Tap a ready job or press its number. Wait one unit with Space or the wait control.'
  }[plan.mode],restart:'After a loss, tap again or use a number to retry the current chapter.'};
  try{
    const steps=firstSteps(plan);
    const desktop=await observer.observe(ws,{entry,device:'desktop',steps,frame:true});
    const {complete,recovery,event,errors,blocked}=describeMove(desktop.observations,steps);
    summary.desktop={complete,recovery,event,errors,blocked};
    const phone=await observer.observe(ws,{entry,device:'phone',steps:chapterSteps(plan),frame:true});
    summary.chapters=chapterReport(phone.observations);
    summary.chapters.errors=phone.observations.errors;
    summary.chapters.blocked=phone.observations.blocked;
    for(const data of [desktop.captures[0]?.image,desktop.image,phone.captures[0]?.image,phone.image])
      if(data)images.push({type:'image',mimeType:'image/jpeg',data});
    const sameBuild=desktop.observations.build&&desktop.observations.build===phone.observations.build;
    summary.verified=!!(complete&&recovery&&summary.chapters.complete&&phone.image&&sameBuild);
    if(!sameBuild)summary.warnings.push('The two checks loaded different code. Repeat on one unchanged game.');
    if(summary.verified){
      try{summary.playedCopy=savePlayedCopy(ws,desktop.observations,phone.observations);}
      catch{summary.warnings.push('No separate local play copy was saved.');}
      summary.next='桌面已实测失败和重试，手机视口已按键连过三关。核对画面和需求后交付 game/index.html、操作和不足。未验证触摸、独立玩家或策略优劣。';
      summary.art={body:plan.loft?'loft':plan.body,framing:plan.framing??'auto',scenery:plan.scenery,
        edit:'只改尚缺的细节。可直接 refine-game 传差量。自定义挂件写在 game/sketch.mjs 的 setup，状态动画写在 animate，手改后重测。'};
    }
  }catch{
    summary.verified=false;
    summary.retry='Game saved. Browser review incomplete. Use play_game or check-play --chapters.';
  }
  if(observer.files)summary.files=observer.files;
  return {content:[{type:'text',text:JSON.stringify(summary)},...images]};
}
