import {createStage} from './index.mjs';
import {validate,opening,step,available} from './rules.mjs';
import {random} from './paint.mjs';

// Keep the view and hit targets on the same anchors, including after rotation.
export function play(config){
  const scene=validate(config);
  const $=s=>document.querySelector(s);
  const canvas=$('canvas'),stage=createStage(canvas,scene);
  const zh=scene.lang?scene.lang==='zh':/[\u3400-\u9fff]/.test(scene.title+scene.goal);
  const msg=(a,b)=>zh?a:b;
  const falling=scene.mode==='catch';
  let state,level,muted=false,last=-1000,selected=-1,missed=false,clock,stream,lane,player,actorX,hover;
  const signed=x=>(x>0?'+':'')+x;
  document.documentElement.lang=zh?'zh-CN':'en';
  document.title=scene.title;
  $('main').dataset.style=stage.theme.style;
  $('#sound').ariaLabel=msg('静音','Mute');
  $('#sound').onclick=()=>{
    muted=!muted;stage.mute(muted);
    $('#sound').ariaPressed=String(muted);
    $('#sound').textContent=muted?'× ♫':'♫';
  };
  function publish(){
    window.gameState={...state,...(falling&&{player,lane,running:clock!==undefined})};
    $('[data-ga-state]').textContent=JSON.stringify(window.gameState);
  }
  function anchor(i){
    const narrow=innerWidth<innerHeight;
    const start=falling||narrow?.035:.34;
    return start+(.97-start)*(i+.5)/level.items.length;
  }
  function nextDrop(){
    const ids=level.items.map((_,i)=>i).filter(i=>available(level.items[i],state,i));
    lane=ids[Math.floor(stream()*ids.length)];
  }
  function reset(n,action){
    level=scene.levels[n-1];state=opening(scene,n);
    last=-1000;selected=-1;missed=false;clock=undefined;hover=undefined;
    player=0;actorX=anchor(0);
    stream=random(String(scene.seed)+scene.title+n);nextDrop();
    if(action){
      state.action=action;
      stage.cue('retry',canvas.width*.5,canvas.height*.55);
    }
    render();
  }
  function advance(i){
    const after=step(scene,state,i);
    if(after===state)return;
    missed=i===-1;selected=missed?lane:i;last=performance.now();
    const miss=after.action==='miss'||after.score<state.score;
    state=after;
    stage.cue(state.outcome==='playing'?miss?'lost':'move':state.outcome,canvas.width*anchor(i<0?lane:i),canvas.height*.59);
    if(falling&&state.outcome==='playing'){nextDrop();clock=last}
    else clock=undefined;
    render();
  }
  function choose(i){
    if(!level.items[i]||state.outcome!=='playing')return;
    if(!falling)return advance(i);
    player=i;state.moves++;state.action='steer';clock??=performance.now();
    stage.cue('move',canvas.width*anchor(i),canvas.height*.7);
    publish();
  }
  function render(){
    publish();
    const {turn,outcome,score,budget,reason}=state;
    const playing=outcome==='playing',win=outcome==='won',more=win&&state.level<scene.levels.length;
    $('h1').textContent=level.goal??scene.goal;
    $('section').textContent=[scene.title+'  '+state.level+'/'+scene.levels.length,
      msg('进度 ','Score ')+score+'/'+level.target,msg('余量 ','Reserve ')+budget,
      msg('剩余 ','Left ')+(level.turns-turn)].join('   ·   ');
    const controls=falling?msg('点下方位置移动接取 · 或用方向键','Tap a lane or steer with ← →'):
      msg('点场景里的物品 · 或按数字键','Tap an object or press its number');
    const hint=scene.mode==='sequence'?level.order.map(i=>level.items[i].label).join(' → '):controls;
    $('output').textContent=playing?hint:({
      overdrawn:msg('余量不足 · 试试别的组合','Over budget · Try another combination'),
      timeout:msg('机会用完了','Out of turns'),locked:msg('没有可用的物品了','No available items'),
      clear:more?msg('过关','Level clear'):msg('完成！','Complete!')
    })[reason];
    $('nav').replaceChildren(...level.items.map((item,i)=>{
      const el=document.createElement('button');
      el.id='choice-'+i;el.style.left=100*anchor(i)+'%';
      el.style.width=Math.min(190,(anchor(1)-anchor(0))*innerWidth*.98)+'px';
      el.disabled=!playing||(!falling&&!available(item,state,i));
      el.onclick=()=>choose(i);
      el.onpointerenter=el.onfocus=()=>hover=i;
      el.onpointerleave=el.onblur=()=>hover=undefined;
      const line=document.createElement('b');
      line.textContent=(i+1)+' '+item.label;
      const cost=document.createElement('small');
      cost.textContent=state.score<(item.needs??0)?msg('需 ','Need ')+item.needs:
        signed(item.gain)+' / '+signed(-item.cost)+(item.limit?' ×'+(item.limit-state.used[i]):'');
      el.append(line,cost);
      return el;
    }));
    $('#confirmation').textContent=playing?(scene.mode==='sequence'?state.chain+'/'+level.order.length+' · ':'')+
      msg('进度 / 余量','Score / reserve'):(win?msg('成功','Won'):msg('失败','Lost'));
    $('#reset').textContent=more?msg('下一关','Next'):win?msg('再玩一次','Play again'):msg('重试','Retry');
    $('#reset').onclick=()=>reset(more?state.level+1:win?1:state.level,more?'next':'retry');
  }
  function resize(){canvas.width=innerWidth;canvas.height=innerHeight;render()}
  function draw(ms){
    const w=canvas.width,h=canvas.height,ground=stage.theme.floor*h;
    const portrait=w<h&&!falling;
    const size=falling?Math.min(h*.245,w*.96/level.items.length):Math.min(h*(portrait?.265:.405),w*(portrait?.47:.285));
    const spacing=w*(anchor(1)-anchor(0)),box=Math.min(h*.245,spacing*.84);
    let phase=clock===undefined?0:Math.max(0,(ms-clock)/(level.speed??1900));
    if(falling&&phase>=1){advance(player===lane?lane:-1);phase=0}
    const t=ms*.001,hit=Math.min(1,Math.max(0,1-(ms-last)/420)),hop=Math.sin(hit*Math.PI);
    const x=falling?anchor(player):portrait?.5:.185;
    actorX=falling?actorX+(x-actorX)*.24:x;
    stage.begin(ms,(actorX-.5)*.33);
    for(const [i,item] of level.items.entries()){
      if(falling){
        // A landing ring marks the column. Duplicating the drop at the feet
        // makes a stationary item look collectible and hides it under the rig.
        const {oval,p}=stage.brush;
        const hot=i===lane&&state.outcome==='playing';
        const width=Math.min(spacing*.38,size*.62);
        oval(anchor(i)*w,ground,width,width*.12,p.ink,hot?p.light:p.far,2);
        if(hot)oval(anchor(i)*w,ground,width*(1-phase),width*.08,p.accent);
        continue;
      }
      const live=available(item,state,i);
      const lift=8+Math.sin(2.6*t+i)*4+(selected===i?hop*box*.23:0);
      if(!live)stage.ctx.globalAlpha=.38;
      stage.sprite(item.prop,anchor(i)*w,ground,box,{lift,focus:hover===i||selected===i&&hit>0,tilt:hop*(selected===i?.24:0)});
      stage.ctx.globalAlpha=1;
    }
    if(falling&&state.outcome==='playing'){
      const drop=Math.min(box*.9,h*.145);
      const start=h*.23+drop;
      const end=ground-size*.9;
      stage.sprite(level.items[lane].prop,anchor(lane)*w,start+(end-start)*phase**1.4,drop,{shadow:false,focus:true});
    }
    const pose=state.outcome==='lost'||missed&&hit?'hurt':state.outcome==='won'||hit?'active':Math.abs(actorX-x)>.01?'run':'idle';
    const feet=portrait?ground-box-23:ground;
    if(portrait){
      const base=w*.5;
      stage.brush.oval(base,feet,w*.28,10,stage.brush.p.near,stage.brush.p.light,2);
    }
    stage.sprite(pose,w*actorX,feet,size,{lift:hop*size*.16,flip:actorX>x+.01,tilt:state.outcome==='lost'?.12:0});
    stage.finish();
    if(hit&&selected>=0){
      const item=level.items[selected];
      stage.ctx.globalAlpha=Math.min(1,hit*3);
      const caption=missed?msg('漏接','Miss'):signed(item.gain)+' / '+signed(-item.cost);
      const offset=falling?size*1.35:box;
      stage.label(caption,anchor(selected)*w,ground-offset-18-(1-hit)*32,Math.min(28,spacing*.18));
      stage.ctx.globalAlpha=1;
    }
    requestAnimationFrame(draw);
  }
  addEventListener('resize',resize);
  addEventListener('keydown',e=>{
    if(e.repeat||e.metaKey||e.altKey||e.ctrlKey)return;
    if(e.key==='r'||e.key==='R')$('#reset').click();
    else if(falling&&['ArrowLeft','ArrowRight'].includes(e.key))choose(Math.max(0,Math.min(level.items.length-1,player+(e.key==='ArrowRight'?1:-1))));
    else if(/^[1-4]$/.test(e.key))choose(Number(e.key)-1);
  });
  reset(1);resize();requestAnimationFrame(draw);
}
