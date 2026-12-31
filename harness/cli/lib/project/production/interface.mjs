// All mutations go through the game's public, legal action set.
export function mount(game, parent=document.body, theme=design){
  const options=game.hudOptions??{};
  const controls={menu:9,back:1,select:0,up:12,down:13,left:14,right:15,...options.buttons};
  const indices=Object.values(controls);
  if(indices.length!==7||new Set(indices).size!==7||!indices.every(n=>Number.isInteger(n)&&n>=0&&n<64))
    throw Error('Map seven distinct gamepad buttons');
  const host=document.createElement('aside');
  host.dataset.gaHud='';
  const root=host.attachShadow({mode:'open'});
  root.innerHTML=`<style>
  :host{position:fixed;right:max(10px,env(safe-area-inset-right));bottom:max(10px,env(safe-area-inset-bottom));z-index:2147483001;font:var(--size) system-ui;color:#35281c}
  article,dialog{color:inherit;background:var(--paper);border:1px solid #a2815b66;border-radius:18px;box-shadow:0 6px 32px #2a1c1229}
  article{display:flex;align-items:center;max-width:82vw;padding:4px;gap:6px}
  output{padding:0 8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}
  dialog{width:min(360px,80vw);max-height:72dvh;padding:18px;overflow:auto}
  dialog::backdrop{background:#21180788}
  button{border:0;min-height:44px;padding:8px 14px;cursor:pointer;border-radius:13px;font:inherit;color:inherit;background:#87684f18;overflow-wrap:anywhere}
  button:focus-visible,button:focus{outline:3px solid var(--ink);outline-offset:2px}
  article button,button[aria-pressed=true]{color:var(--paper);background:var(--ink)}
  button:disabled{opacity:.62;cursor:default;text-align:left}
  *,*::before,*::after{box-sizing:border-box}
  h2,button{overflow-wrap:anywhere;min-width:0}
  article button{flex-shrink:0}
  @media(forced-colors:active){button{border:1px solid ButtonText}button:focus{outline-color:Highlight}}
  header,nav{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap}
  h2{font:600 1.55em Georgia;margin:.3em 0}
  section{display:grid;gap:10px;margin:16px 0}
  small{color:var(--ink)}
  </style><article><output></output><button>☰ Menu</button></article>
  <dialog aria-label="Player menu"><header><h2>Field kit</h2><button>Resume</button></header>
  <nav><button>Inventory</button><button>Skills</button><button>Game</button></nav>
  <section></section><small></small><div role="status"></div></dialog>`;
  host.style.setProperty('--size',16*theme.scale+'px');
  host.style.setProperty('--paper',theme.paper);
  host.style.setProperty('--ink',theme.accent);
  parent.append(host);
  const find=s=>root.querySelector(s), panel=find('dialog'), toggle=find('article button');
  const tabs=[...root.querySelectorAll('nav button')];
  let tab=0,last,previous,frame,prior='',busy=false,language;
  const statLabels=options.statLabels??{};
  const feedback=find('[role=status]');
  const choose=(en,zh)=>language==='zh'?zh:en;
  function translate(){
    const current=/^zh/i.test(options.locale??document.documentElement.lang)?'zh':'en';
    if(current===language)return;
    language=current;
    toggle.textContent=choose('☰ Menu','☰ 菜单');
    panel.setAttribute('aria-label',choose('Player menu','玩家菜单'));
    find('h2').textContent=options.title??choose('Field kit','随身装备');
    find('header button').textContent=choose('Resume','继续游戏');
    tabs.forEach((b,i)=>b.textContent=choose(['Inventory','Skills','Game'],['背包','技能树','游戏'])[i]);
    mode(host.dataset.input??'pointer');
    last=undefined;
  }
  function mode(input){
    host.dataset.input=input;
    find('small').textContent=input==='gamepad'?(options.padHint??(options.buttons?choose('Directional controls · Select · Back','方向键移动 · 确认 · 返回'):choose('D-pad · A select · B back','方向键移动 · A 确认 · B 返回'))):
      choose('↑ ↓ Move   ·   Enter Select   ·   Esc Back','↑ ↓ 移动 · 回车确认 · Esc 返回');
  }
  // Prefer the bottom corner. Move clear of the game's own hit targets.
  let placed=0;
  function place(){
    if(performance.now()<placed)return;
    placed=performance.now()+500;
    const {width,height}=host.getBoundingClientRect();
    const controls=[...document.querySelectorAll('button,a,input,[role=button],.ga-card,[data-ga-meter]')]
      .slice(0,128).map(e=>e.getBoundingClientRect()).filter(r=>r.width&&r.height);
    const base=innerHeight-height-10;
    const x=innerWidth-width-10;
    const y=[base,...controls.map(r=>r.top-height-6).sort((a,b)=>b-a)].find(y=>
      y>=8&&y<=base&&controls.every(r=>r.right<x||r.bottom<y||r.top>y+height));
    host.style.bottom='max('+(10+base-(y??base))+'px,env(safe-area-inset-bottom))';
  }
  function refresh(state=game.state()){
    translate();
    if(typeof options.mapState==='function')state=options.mapState(state);
    const summary=theme.stats.filter(k=>['number','string'].includes(typeof state[k]))
      .map(k=>(statLabels[k]??k)+' '+state[k]).join('   /   ')||String(game.status?.()??'');
    if(find('output').textContent!==summary)find('output').textContent=summary;
    if(!panel.open)return place();
    const actions=(game.legalActions?.()??[]).map(a=>typeof a==='string'?{id:a}:a)
      .filter(a=>typeof a?.id==='string');
    const allowed=new Set(actions.map(a=>a.id));
    const entries=(tab===0?theme.items:tab===1?theme.skills:actions.map(({id,label})=>({label:label??id,action:id})))
      .map(e=>{
        const count=state.inventory?.[e.id]??0;
        const learned=Array.isArray(state.skills)?state.skills:[];
        const locked=e.requires?.some(k=>!learned.includes(k));
        const owned=tab===1&&learned.includes(e.id);
        const requirements=e.requires?.map(k=>theme.skills.find(s=>s.id===k)?.label??k);
        const suffix=tab===0?' × '+count:owned?choose(' · learned',' · 已习得'):
          locked?choose(' · needs ',' · 需要 ')+requirements.join(', '):'';
        return [e.label+suffix,e.action,busy||state.busy===true||owned||locked||typeof game.step!=='function'||
          !allowed.has(e.action)||(tab===0&&!(count>0))];
      });
    const key=JSON.stringify([tab,entries]);
    if(key===last)return;
    last=key;
    const area=find('section'),focus=root.activeElement?.dataset.action;
    area.replaceChildren();
    tabs.forEach((b,i)=>b.setAttribute('aria-pressed',i===tab));
    for(const [label,action,disabled] of entries){
      const b=document.createElement('button');
      b.textContent=label;b.dataset.action=action;b.disabled=disabled;
      b.onclick=async()=>{
        if(busy||b.disabled)return;
        busy=true;
        feedback.textContent=choose('Applying…','执行中…');
        try{
          const result=await game.step(action);
          feedback.textContent=result===false?choose('Action unavailable','目前无法执行'):choose('Done','已完成');
        }catch{feedback.textContent=choose('Action unavailable','目前无法执行');}
        finally{busy=false;refresh();}
      };
      area.append(b);
    }
    if(!entries.length)area.textContent=choose('No entries','暂无可用操作');
    if(focus)([...area.children].find(b=>!b.disabled&&b.dataset.action===focus)??tabs[tab]).focus();
  }
  tabs.forEach((b,i)=>b.onclick=()=>{tab=i;feedback.textContent='';refresh();});
  function signal(open){
    toggle.setAttribute('aria-expanded',String(open));
    host.dispatchEvent(new CustomEvent('ga:hud',{bubbles:true,detail:{open}}));
  }
  function close(){
    if(!panel.open)return;
    panel.close();signal(false);
    (previous?.isConnected&&previous!==document.body?previous:toggle).focus();
  }
  function open(){
    if(panel.open)return;
    previous=root.activeElement??document.activeElement;
    const state=game.state(),mapped=options.mapState?.(state)??state;
    if(!mapped.inventory&&!mapped.skills&&game.legalActions?.().length)tab=2;
    feedback.textContent='';
    panel.showModal();refresh(state);tabs[tab].focus();signal(true);
  }
  toggle.onclick=open;find('header button').onclick=close;
  toggle.setAttribute('aria-haspopup','dialog');
  toggle.setAttribute('aria-expanded','false');
  panel.oncancel=e=>{e.preventDefault();close();};
  function move(delta){
    const choices=[...panel.querySelectorAll('button:enabled')];
    choices[(choices.indexOf(root.activeElement)+delta+choices.length)%choices.length].focus();
  }
  function keyboard(e){
    if(!panel.open&&options.menuKey&&e.code===options.menuKey&&!e.repeat&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&
        !e.target.closest?.('input,textarea,select,[contenteditable]')){
      e.preventDefault();e.stopImmediatePropagation();mode('keyboard');open();return;
    }
    if(!panel.open&&(e.target!==host||!['Enter',' '].includes(e.key)))return;
    mode('keyboard');e.stopImmediatePropagation();
    if(e.key==='Escape'){e.preventDefault();close();}
    else if(panel.open&&(/^(ArrowUp|ArrowDown|ArrowLeft|ArrowRight|Tab)$/).test(e.key)){
      e.preventDefault();move(e.shiftKey||/Up|Left/.test(e.key)?-1:1);
    }
  }
  function pad(buttons){
    const pressed=Object.keys(controls).find(k=>buttons?.[controls[k]]?.pressed);
    if(pressed!==undefined&&pressed!==prior&&(panel.open||pressed==='menu')){
      mode('gamepad');
      if(pressed==='menu')panel.open?close():open();
      else if(pressed==='back')close();
      else if(pressed==='select')root.activeElement?.click();
      else move(['down','right'].includes(pressed)?1:-1);
    }
    prior=pressed;
  }
  function poll(){
    try{pad(Array.from(navigator.getGamepads?.()??[]).find(g=>g?.mapping==='standard'&&
      (options.controller===undefined||g.index===options.controller))?.buttons);}
    catch{return;} // Permissions Policy may disable gamepads in an iframe.
    frame=requestAnimationFrame(poll);
  }
  mode('pointer');host.onpointerdown=()=>mode('pointer');
  window.addEventListener('keydown',keyboard,true);poll();refresh();
  return {host,open,close,refresh,pad,dispose(){
    close();cancelAnimationFrame(frame);window.removeEventListener('keydown',keyboard,true);host.remove();
  }};
}
