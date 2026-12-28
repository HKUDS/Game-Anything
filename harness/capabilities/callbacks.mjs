// Browser module. The generator prepends a data-only config object.
import * as kit from './index.mjs';

const labels=kit.languages?.catalog({
  en:{actions:'Controls',reset:'Restart',step:'Move {n}',won:'Won',lost:'Try again',restore:'Restored',ready:'Ready',Space:'Space',Backspace:'Backspace',Enter:'Enter'},
  'zh-CN':{actions:'操作',reset:'重玩',step:'第 {n} 步',won:'胜利',lost:'再试一次',restore:'已恢复',ready:'准备好了',Space:'空格',Backspace:'退格',Enter:'回车'}
},'en');
const locale=()=>/^zh/i.test(document.documentElement.lang)?'zh-CN':'en';
const label=(key,n)=>labels?.line(locale(),key,{n})??key;
const host=document.createElement('div');
host.dataset.gaControls='';
const view=host.attachShadow({mode:'open'});
view.innerHTML=`<style>
:host{position:fixed;z-index:2147483000;left:max(8px,env(safe-area-inset-left));bottom:max(8px,env(safe-area-inset-bottom));font:15px system-ui;color:white;pointer-events:none}
details,output:not(:empty){background:#1e282ef0;border-radius:12px;padding:6px}
details{pointer-events:auto;width:fit-content;max-width:min(340px,90vw)}
summary{cursor:pointer;padding:8px}
div{display:flex;flex-wrap:wrap;max-height:38vh;overflow:auto;gap:4px}
button{border:0;border-radius:8px;color:inherit;background:#455961;font:inherit;min-width:48px;min-height:48px;padding:6px;touch-action:manipulation}
output{display:block;width:fit-content}
</style><output aria-live="polite"></output><details><summary></summary><div></div></details>`;
const panel=view.querySelector('details'),row=view.querySelector('div'),caption=view.querySelector('output');
panel.hidden=!kit.handheld;
const stats={state:'waiting',actions:0,events:{},voices:0,errors:[]};
const fail=e=>{stats.errors=[...stats.errors.slice(-3),String(e.message||e)];};
Object.defineProperty(host,'report',{get:()=>structuredClone(stats)});
document.body.append(host);

let audio,mix,pool,muted=false;
function unlock(){
  if(!kit.soundscape||!window.AudioContext)return;
  try{
    if(!audio){
      audio=new AudioContext();
      mix=kit.soundscape.mixer(audio,audio.destination,config.groups);
      pool=kit.soundscape.voicePool(4);
    }
    if(audio.state==='suspended')audio.resume().catch(fail);
  }catch(e){fail(e);}
}
for(const event of ['pointerdown','keydown'])addEventListener(event,unlock,{capture:true,once:true});
document.addEventListener('click',e=>{
  if(e.target.closest?.('#mute,#sound,[data-ga-ui="mute"]'))muted=!muted;
},true);
function play(event){
  if(!pool||muted||audio.state!=='running')return;
  const src=audio.createOscillator(),gain=audio.createGain(),now=audio.currentTime;
  src.type='triangle';src.frequency.value=event==='won'?660:event==='step'?330:220;
  gain.gain.setValueAtTime(.045,now);
  gain.gain.exponentialRampToValueAtTime(.0001,now+.08);
  src.connect(gain).connect(mix.input(config.groups.at(-1).name));
  pool.track(src,'feedback');src.start(now);src.stop(now+.09);
  stats.voices++;
}

function connect(game){
  let signature,previous,controls='',timer,queued=false;
  const actions=new Map();
  function run(key){
    const fn=actions.get(key);
    if(!fn)return;
    try{unlock();fn();stats.actions++;if(!queued)refresh();}catch(e){fail(e);}
  }
  function keyboard(key){
    const code=key==='Space'?'Space':/^\d$/.test(key)?'Digit'+key:key;
    for(const type of ['keydown','keyup'])
      document.body.dispatchEvent(new KeyboardEvent(type,{key:key==='Space'?' ':key,code,bubbles:true,cancelable:true}));
  }
  function render(){
    if(!kit.handheld)return;
    const legal=game.legalActions?.()??[];
    const ids=legal.map(a=>typeof a==='string'?a:a.id).filter(x=>typeof x==='string');
    const next=JSON.stringify([locale(),ids]);
    if(next===controls)return;
    controls=next;
    view.querySelector('summary').textContent=labels?label('actions'):'Controls';
    actions.clear();row.replaceChildren();
    function add(key,text,fn){
      actions.set(key,fn);
      const b=document.createElement('button');
      b.type='button';b.dataset.action=key;b.textContent=text;
      row.append(b);
    }
    if(typeof game.legalActions==='function'&&typeof game.step==='function'){
      for(const id of ids.slice(0,80)){
        const button=[...document.querySelectorAll('[data-ga-action]')].find(b=>b.dataset.gaAction===id);
        add('step:'+id,button?.ariaLabel||button?.innerText.trim().replace(/\s+/g,' ')||id,()=>{
          if(!game.legalActions().some(a=>(a.id??a)===id))return;
          return game.step(id);
        });
      }
    }else for(const key of config.keys)add('key:'+key,({ArrowRight:'→',ArrowLeft:'←',ArrowUp:'↑',ArrowDown:'↓'})[key]??(labels&&key.length>1?label(key):key),()=>keyboard(key));
    if(typeof game.reset==='function')add('reset',labels?label('reset'):'Restart',()=>game.reset());
  }
  if(kit.handheld){
    // A committed action may replace the touched button. Its subsequent
    // compatibility click can land on the newly exposed summary.
    const summary=view.querySelector('summary');
    let openedHere=false;
    panel.addEventListener('pointerdown',e=>{openedHere=e.target===summary;},true);
    summary.addEventListener('click',e=>{
      if(e.detail&&!openedHere)e.preventDefault();
      openedHere=false;
    });
    const pick=e=>view.elementFromPoint(e.clientX,e.clientY)?.closest('button')?.dataset.action;
    kit.handheld.transfer(row,pick,(a,b)=>{if(a===b)run(a);});
    row.addEventListener('click',e=>{if(e.detail===0)run(e.target.dataset.action);});
  }
  function notify(event,n){
    stats.events[event]=(stats.events[event]??0)+1;
    if(labels){
      caption.textContent=label(event,n);
      clearTimeout(timer);timer=setTimeout(()=>{caption.textContent='';},1500);
    }
    if(event!=='ready')play(event);
    host.dispatchEvent(new CustomEvent('ga:gameplay',{bubbles:true,detail:{event,n}}));
  }
  function refresh(forced){
    try{
      const s=game.state(),status=typeof game.status==='function'?game.status():s.status;
      const count=s.turn??s.pours??s.attempts??s.moves;
      const n=Number.isFinite(count)?count:undefined;
      const next=JSON.stringify([status,n,s.level,s.leg,s.mode,s.win,s.phase,s.aim,locale()]);
      if(next===signature&&!forced)return;
      const event=forced==='reset'||forced==='restore'?forced:
        signature===undefined?'ready':status==='won'||status==='lost'?status:
        n===0&&previous>0?'reset':'step';
      signature=next;previous=n;
      stats.state='active';stats.status=status;
      render();notify(event,n??stats.actions);
    }catch(e){fail(e);}
  }
  // Keep the public API's return values, receiver and exceptions. Defer
  // feedback until synchronous speculative step/restore batches have finished.
  for(const key of ['step','reset','restore']){
    const original=game[key];
    if(typeof original!=='function'||!Object.getOwnPropertyDescriptor(game,key)?.writable)continue;
    game[key]=function(...args){
      const result=Reflect.apply(original,this,args);
      function commit(value){
        if(value===false||queued)return;
        queued=true;
        queueMicrotask(()=>{queued=false;refresh(key);});
      }
      if(result instanceof Promise)result.then(commit,fail);
      else commit(result);
      return result;
    };
  }
  refresh();
  // Some renderers call private handlers rather than the public step method.
  setInterval(()=>{if(!document.hidden)refresh();},150);
}
let attempts=0;
function boot(){
  const game=window[config.api];
  if(typeof game?.state==='function'&&window.__GA_READY__!==false)connect(game);
  else if(++attempts<300)setTimeout(boot,100);
  else stats.state='missing-api';
}
boot();
