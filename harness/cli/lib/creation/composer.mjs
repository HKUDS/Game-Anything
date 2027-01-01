import {installStage} from './stage.mjs';
import {mechanicsSource} from './mechanics.mjs';
import {inspectKit} from '../../../capabilities/creation.mjs';
import {controlSource,spatialScene} from './spatial.mjs';
import {mkdirSync,realpathSync,lstatSync,readFileSync,writeFileSync,renameSync,unlinkSync} from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {understandIntent} from '../discovery/intent.mjs';
import {regularFile} from '../reuse-files.mjs';

// This is an editable first scene. It never substitutes a sample route for
// the author's requirements or completes a quality check.
export function scene(id,zh,forecast,rules='start-'+id+'.mjs',tools=[],style) {
  const source=name=>readFileSync(new URL('./stage/'+name,import.meta.url),'utf8');
  return `<!doctype html>
<html lang="${zh?'zh-CN':'en'}">
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${zh?'第一回合':'First turn'}</title>
<style>
${style?source('turn.css'):`body{margin:0;background:#f6f1e6;color:#263e36;font:17px/1.6 system-ui}
main{max-width:36rem;margin:7vh auto;padding:1.5rem}
h1{font:600 2rem Georgia,serif;margin:0 0 1rem}
section{padding:1rem;border-block:1px solid #b7b7a7;white-space:pre-line}
nav{display:grid;gap:.65rem;margin:1.4rem 0}
button{border:0;border-radius:.65rem;background:#245748;color:white;font:inherit;padding:.85rem;cursor:pointer}
button:hover{background:#38725b}#reset{background:transparent;color:#784728;text-decoration:underline}
output{display:block;color:#944b24;font-weight:600;margin-top:1rem}`}
</style>
<main${style?' data-style="'+style.style+'"':''}>${style?'<canvas></canvas><button id="sound" aria-label="'+(zh?'静音':'Mute')+'" aria-pressed="false">♫</button><script type="application/json" data-ga-state></script>':''}<h1></h1><section></section><output aria-live="polite"><span></span> · <strong></strong></output><nav></nav>
<p id="confirmation" role="status"></p>
<button id="reset">${zh?'重新开始':'Restart'}</button></main>
<script type="module">
import {initial,available,step} from './${rules}';
${style?`import {createStage} from './part-code2anything/index.mjs';
${source('turn.mjs')}
const canvas=document.querySelector('canvas');
function resize(){canvas.width=innerWidth;canvas.height=innerHeight}
resize();addEventListener('resize',resize);
const illustration=turnStage(createStage,canvas,${JSON.stringify(style)});`:''}
const zh=${zh}, forecast=${forecast};
${tools.length?"import * as kit from './ga-tools/index.mjs';":"const kit={};"}
const lines=kit.languages?.catalog({
  en:{move:'Move {n}',reset:'Restart',ready:'Opening restored'},
  'zh-CN':{move:'第 {n} 步',reset:'重新开始',ready:'已恢复初始状态'}
},'en');
const locale=document.documentElement.lang;
const voices=kit.soundscape?.voicePool(4);
let audio;
function feedback(){
  if(!voices||!window.AudioContext||document.querySelector('#sound')?.ariaPressed==='true')return;
  audio??=new AudioContext();
  const source=audio.createOscillator(),gain=audio.createGain();
  source.type='triangle';source.frequency.value=260;
  gain.gain.setValueAtTime(.04,audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(.0001,audio.currentTime+.05);
  source.connect(gain).connect(audio.destination);
  source.start();source.stop(audio.currentTime+.06);voices.track(source,'turn');
}
const labels=zh?{gap:'供需缺口',core:'核心物价',energy:'能源',expect:'预期',cred:'信任',rate:'利率',rr:'历史实际利率',headline:'总物价',month:'月份',ease:'宽松',hold:'维持',tighten:'收紧',unstable:'失衡',stable:'平稳',climb:'趁早爬升',linger:'等到傍晚',early:'12 时',late:'24 时',clearance:'21 时',pressure:'气压',hour:'起飞时刻',lift:'升力',storm:'低压封场',grounded:'升力不足',series:'串联',parallel:'并联',current:'电流',voltage:'单灯电压',burn:'烧毁',lit:'点亮',amount:'各仓存量',backlog:'积压',span:'跨度',load:'负载',compression:'抗压能力',short:'短时放行',long:'长时放行',steel:'钢材',timber:'木材',blocked:'堵塞',supported:'承载成功',buckled:'失稳',solved:'完成',open:'进行中'}:{early:'Hour 12',late:'Hour 24',clearance:'Hour 21'};
const label=k=>labels[k]||k;
const move=a=>/^\\d>\\d$/.test(a)?(zh?'转移 ':'Transfer ')+(Number(a[0])+1)+' → '+(Number(a[2])+1):label(a);
const $=s=>document.querySelector(s);
$('h1').textContent='gap' in initial?(zh?'应对经济波动':'Weather an economic shock'):'pressure' in initial?(zh?'选择起飞时刻，避开低压':'Avoid low pressure at launch'):
  'lift' in initial?(zh?'在热气流消散前起飞':'Launch before the thermal fades'):
  'voltage' in initial?(zh?'点亮两盏 60 V 灯':'Light two 60 V lamps'):
  'amount' in initial?('backlog' in initial?(zh?'分批转运，避免积压':'Move cargo without blocking the queue'):(zh?'把存量均分到三个仓':'Balance the three stores')):'span' in initial?(zh?'选择承重材料':'Choose a load-bearing material'):(zh?'安排放行时长':'Set the service time');
const pretty=v=>Array.isArray(v)?v.map(pretty).join('  ·  '):typeof v==='number'?Number(v.toFixed(2)):v;
let state=initial,turn=0;
function render(){
  $('#confirmation').textContent='';
  ${style?`const outcome=['dim','storm','grounded','unstable','blocked','burn','buckled'].includes(state.outcome)?'lost':
    ['solved','supported','stable','lit'].includes(state.outcome)?'won':state.outcome==='open'?'playing':state.outcome;
  const snapshot={...state,turn,outcome,result:state.outcome};
  document.querySelector('[data-ga-state]').textContent=JSON.stringify(snapshot);
  const hint='gap' in state?(zh?'六个月内，缺口保持在 ±1.5 以内':'Stay within ±1.5 for six months'):
    'pressure' in state?(zh?'低于 1015 就会封场':'Grounded below 1015'):
    'lift' in state?(zh?'起飞需要至少 2 点升力':'Launch needs at least 2 lift'):
    'voltage' in state?(zh?'电源 120 V · 选择接线方式':'120 V supply · Choose the wiring'):
    'amount' in state?(zh?'仓位容量 ':'Capacity ')+pretty(state.capacity??[6,4,2]):
    'span' in state?(zh?'桥梁抗压能力须达到负载':'Compression capacity must cover the load'):
    (zh?'每轮 90 秒 · 别让积压超过 ':'90 s cycle · Keep queue below ')+(state.queueLimit??80);
  $('#confirmation').textContent=hint;
  illustration(snapshot);`:''}
  $('section').textContent=Object.entries(state).filter(([k])=>k!=='outcome').map(([k,v])=>label(k)+'  '+pretty(v)).join(${style?"'   •   '":"'\\n'"});
  $('span').textContent=lines?.line(locale,'move',{n:turn})??(zh?'第 '+turn+' 步':'Move '+turn);
  $('strong').textContent=label(state.outcome);
  $('nav').replaceChildren(...available(state).map((action,i)=>{
    const button=document.createElement('button');
    button.dataset.gaAction=action;
    button.id='choice-'+i;
    button.textContent=move(action);
    if(forecast){
      const result=step(state,action);
      button.textContent+=' · '+(result.nextAvailable.length?(zh?'后续可选 ':'Next choices ')+result.nextAvailable.length:label(result.after.outcome));
    }
    if(kit.mobile){button.style.minHeight='48px';button.style.touchAction='manipulation';}
    button.onclick=()=>{state=step(state,action).after;turn++;render();feedback()};
    return button;
  }));
}
if(lines)$('#reset').textContent=lines.line(locale,'reset');
$('#reset').onclick=()=>{voices?.cancel('turn');state=initial;turn=0;render();$('#confirmation').textContent=lines?.line(locale,'ready')??(zh?'已恢复初始状态':'Opening restored')};
render();
</script></html>`;
}

export function wireScene(project,start,prior,spatial=!start) {
  const root=path.resolve(project);
  const manifest=regularFile(root,'ga.json');
  const bytes=readFileSync(manifest,'utf8'), pkg=JSON.parse(bytes);
  const target=path.join(root,'game/index.html');
  if(pkg.entry || pkg.play || lstatSync(target,{throwIfNoEntry:false})) return {status:'preserved'};
  const flow=JSON.parse(readFileSync(regularFile(root,'production/flow.json')));
  if(flow.version!==9 || flow.engine!=='creation') return {status:'preserved'};
  const zh=flow.lang==='zh-CN';
  const devices=understandIntent(flow.request).devices;
  const platforms=[...new Set(devices.map(d=>/平板|tablet/i.test(d)?'tablet':/电脑|桌面|desktop/i.test(d)?'desktop':'phone'))];
  if(!platforms.length) platforms.push('desktop');
  const rules=path.join(root,'game/rules.mjs');
  const editable=!!start && !lstatSync(rules,{throwIfNoEntry:false});
  const physics=path.join(root,'game/physics.mjs');
  if(spatial && lstatSync(physics,{throwIfNoEntry:false})) return {status:'preserved'};
  const kit=inspectKit(root,flow,{install:true});
  const tools=kit?.state==='installed'?kit.browser:[];
  const style=spatial?null:start.id==='monetary-cycle'?{world:'town',style:'dusk',hero:'owl'}:
    /^(bridge|circuits)-/.test(start.id)?{world:'ruins',style:'night',hero:'spirit'}:
    /^(weather|glider)-/.test(start.id)?{world:'harbor',style:'day',hero:'fox'}:{world:'town',style:'paper',hero:'bear'};
  if(style)installStage(root);
  const html=spatial?spatialScene(zh,tools):scene(start.id,zh,!!prior,editable?'rules.mjs':undefined,tools,style);
  // A short public interface for the designer. The reviewed adapter stays
  // intact, and only a real input can establish that it still contributes.
  const engine=path.join(root,'game/mechanics.mjs');
  const calculation=editable && !lstatSync(engine,{throwIfNoEntry:false}) && mechanicsSource(start.composition);
  const example=calculation && 'sample('+JSON.stringify(calculation.examples[0])+')';
  const wrapper=editable && ((calculation?`// ${example}
import {sample} from './mechanics.mjs';
export {sample};
// ${zh?'直接从玩家输入或场景状态计算。以下回合示例可以独立替换。':'Sample any live inputs. The turn example below is replaceable.'}
`:'')+`// ${zh?'在此扩展玩家的选择和结果，场景从本文件导入。':'Edit decisions here. The scene imports this file.'}
// ${start.trials.map(t=>t.action).join(' / ')}
import {initial,available,step as transition,configure} from './start-${start.id}.mjs';
export {initial,available,configure};
export function step(state,action) {
  const turn=transition(state,action);
  return turn;
}
export function preview(state,action) {
  const {after,nextAvailable}=step(state,action);
  return {outcome:after.outcome,options:nextAvailable.length};
}
`);
  const entry='game/index.html';
  const updated={genre:'simulation',platforms,...pkg,entry,
    play:{mode:'open',steps:spatial?[{click:'#arena'},{click:'#reset',expect:zh?'准备':'Ready'}]:[{click:'#choice-0',expect:zh?'第 1 步':'Move 1'},{click:'#reset',expect:zh?'已恢复初始状态':'Opening restored'}]}};
  const tmp=manifest+'.'+randomUUID();
  writeFileSync(tmp,JSON.stringify(updated,null,2)+'\n',{flag:'wx'});
  try {
    if(spatial) writeFileSync(physics,controlSource(tools),{flag:'wx'});
    if(calculation) writeFileSync(engine,calculation.source,{flag:'wx'});
    if(editable) writeFileSync(rules,wrapper,{flag:'wx'});
    writeFileSync(target,html,{flag:'wx'});
    if(readFileSync(manifest,'utf8')!==bytes) throw Error('Manifest changed while wiring the first scene');
    renameSync(tmp,manifest);
  } catch(error) {
    if(lstatSync(tmp,{throwIfNoEntry:false})) unlinkSync(tmp);
    throw error;
  }
  return {status:'wired',entry,spatial,...(calculation && {calculation:{names:calculation.names,example,observations:start.observations}}),...(editable && {rules:'game/rules.mjs'}),forecast:!spatial && !!prior,priorBuild:prior?.build};
}

// The pre-adoption sheet replays locally measured states only. No game
// code, prompt, remote source or project HTML is embedded in the preview.
export async function previewDecision(root,option,zh) {
  const {reviewedStart}=await import('../discovery/start.mjs');
  const {sha256}=await import('../reuse-files.mjs');
  const start=await reviewedStart(option.id);
  if(!start || JSON.stringify(option.sources)!==JSON.stringify(start.plan.nodes)) return;
  const nodes=JSON.stringify(start.graph.nodes).replaceAll('<','\\u003c');
  const table=`const nodes=${nodes};
const initial=nodes[0].state;
const read=s=>nodes.find(n=>JSON.stringify(n.state)===JSON.stringify(s));
const available=s=>read(s)?.moves.map(m=>m.action)||[];
function step(s,a){
  const {after}=read(s).moves.find(m=>m.action===a);
  return {after,nextAvailable:available(after)};
}`;
  const title=zh?'本地试跑 · 尚未采用':'Local trial · not adopted';
  const html=scene(start.id,zh,!!option.prior)
    .replace(/^import .*$/m,()=>table)
    .replace('<main>','<main><small>'+title+' · '+start.plan.switches.join(' + ')+'</small>')
    .replace("label(state.outcome);","(read(state)?.cut===false?label(state.outcome):"+JSON.stringify(zh?'试跑边界':'Trial limit')+");");
  const dir=path.join(realpathSync(tmpdir()),'ga-trials-'+sha256(realpathSync(root)));
  try {mkdirSync(dir,{mode:0o700});} catch(error) {if(error.code!=='EEXIST') throw error;}
  const stat=lstatSync(dir);
  if(!stat.isDirectory() || (process.getuid && (stat.uid!==process.getuid() || (stat.mode&0o077)))) return;
  const file='trial-'+sha256(html).slice(0,20)+'.html';
  try {writeFileSync(path.join(dir,file),html,{flag:'wx',mode:0o600});}
  catch(error) {
    if(error.code!=='EEXIST' || readFileSync(regularFile(dir,file),'utf8')!==html) throw error;
  }
  return path.join(dir,file);
}

// A host may explicitly freeze the exact, untouched single brief in the same
// command as adoption. A revised, staged or multi-answer contract stays manual.
export function originalBrief(root) {
  try {
    const flow=JSON.parse(readFileSync(regularFile(root,'production/flow.json')));
    if(flow.version!==9 || flow.engine!=='creation' || flow.mode==='polish' || !flow.request?.trim()) return;
    const file=regularFile(root,'requirements.json');
    const bytes=readFileSync(file,'utf8');
    const expected={version:1,frozen:false,userWords:flow.request,requirements:[]};
    if(JSON.stringify(JSON.parse(bytes))!==JSON.stringify(expected)) return;
    return {file,bytes,request:flow.request};
  } catch {return;}
}

export async function freezeOriginal(root,id) {
  const {reviewedStart}=await import('../discovery/start.mjs');
  if(!await reviewedStart(id)) throw Error('Unknown local start');
  return freezeBrief(root);
}

export async function freezeBrief(root) {
  const {lintRequirements}=await import('../../../evaluation/suites.mjs');

  const brief=originalBrief(root);
  if(!brief) throw Error('Only the untouched original creation brief can use --freeze-request. Preserve your edits and freeze requirements.json explicitly.');
  const {file,bytes,request}=brief;
  const frozen={version:1,frozen:true,userWords:request,requirements:[
    {id:'R1',text:request,quote:request,source:'user',check:{kind:'play'}}
  ]};
  const problems=lintRequirements(frozen);
  if(problems.length) throw Error(problems.join(', '));
  const temp=file+'.'+randomUUID();
  writeFileSync(temp,JSON.stringify(frozen,null,2)+'\n',{flag:'wx'});
  try {
    if(readFileSync(file,'utf8')!==bytes) throw Error('Requirements changed while freezing');
    renameSync(temp,file);
  } finally {if(lstatSync(temp,{throwIfNoEntry:false})) unlinkSync(temp);}
}
