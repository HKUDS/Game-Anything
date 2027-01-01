// Type and badges follow the actual board projection, including after a resize.
export function legend(plan,toggle){
  document.title=plan.title;
  const header=document.querySelector('[data-legend]');
  header.dataset.layout=plan.layout;
  header.dataset.mode=plan.mode;
  header.dataset.staging=plan.staging??'';
  const style=plan.interface&&plan.interface!=='auto'?plan.interface:({route:'trail',switch:'dial',queue:'ledger',timing:'pulse'}[plan.mode]??'trail');
  if(!['trail','dial','ledger','pulse'].includes(style))throw Error('Unknown interface '+style);
  header.dataset.interface=style;
  header.dataset.scenery=plan.scenery??'';
  const make=(tag,cls)=>{
    const el=document.createElement(tag);
    el.className=cls;header.append(el);return el;
  };
  const caption=make('div','hud-caption');
  for(const el of [header.querySelector('strong'),header.querySelector('output')])if(el)caption.append(el);
  const css=make('style','');
  css.textContent=`
  [data-legend]{--paper:#fff8df;--ink:#20383d;--accent:#166b62;--line:#f7e4af;padding:3.2vh 3vw;gap:.35vh;align-items:flex-start;text-align:left;color:var(--ink);text-shadow:0 1px 4px #fff9}
  [data-legend][data-light=night]{--ink:#fff1ca;--accent:#ebc170;--line:#e1bc75;text-shadow:0 2px 5px #071423}
  [data-legend]:not([data-interface=ledger]) :is(strong,output,.story){
    -webkit-text-stroke: .15em #fff9ebd9;paint-order:stroke fill;text-shadow:0 1px 2px #fff9eb}
  [data-legend][data-light=night]:not([data-interface=ledger]) :is(strong,output,.story){
    -webkit-text-stroke-color:#0b2234df;text-shadow:0 2px 3px #071423}
  [data-legend][data-interface=ledger]{color:#352918;text-shadow:0 1px 2px #fff3ce}
  [data-legend] strong{order:1;max-width:78vw;font:900 clamp(22px,4.4vh,42px)/1.16 'Songti SC','Noto Serif CJK SC',Georgia,serif;letter-spacing:.08em;margin:0}
  [data-legend] output{order:2;max-width:75vw;font-size:clamp(13px,2.05vmin,19px);font-weight:650;margin-top:.6vh}
  [data-legend] small{display:none}
  .story{order:0;font:800 clamp(10px,1.55vmin,14px)/1.5 system-ui;letter-spacing:.12em;max-width:80vw;margin-bottom:.25vh}
  .hud-progress{order:3;display:flex;align-items:center;gap:5px;height:12px;margin-top:.8vh}
  .hud-progress i{width:18px;height:4px;background:#20383d4d;border:1px solid #fff7;transform:skewX(-18deg)}
  .hud-progress i[data-on=yes]{background:var(--accent);box-shadow:0 0 0 1px #fff5}
  .sound,.wait{position:fixed;top:max(16px,2.5dvh);right:2.5vw;pointer-events:auto;border:1px solid #566b69;background:#fff5dce8;color:#244644;padding:9px 12px;min-height:36px;font:750 11px system-ui;letter-spacing:.08em;border-radius:3px;cursor:pointer;box-shadow:0 2px 0 #183a3c44;text-shadow:none}
  .wait{top:auto;bottom:3dvh;right:3vw;border:2px solid #846638;min-height:42px;background:#f6dfad}
  .mark,.needle{position:fixed;line-height:1.1;white-space:nowrap;transform:translate(-50%,0)}
  .mark{display:flex;align-items:center;gap:.34em;box-sizing:border-box;min-width:38px;min-height:30px;justify-content:center;color:#fdf3d8;background:#18363aeb;border:1px solid #d8d7bd;font:800 clamp(13px,2.05vmin,18px)/1.2 system-ui;padding:5px 8px;text-shadow:none;box-shadow:0 3px 5px #0b26263b}
  .mark b{font-size:.72em;color:#edcf90;font-weight:750;border-right:1px solid #fff4;padding-right:.35em}
  .mark::after{content:'';position:absolute;bottom:100%;height:9px;width:1px;background:#fff4d5a6;left:50%}
  .mark[data-kind=danger]{background:#8b3c34;border-color:#ffcc9e}
  .mark[data-kind=locked]{background:#444b54;color:#d9ded8}
  .mark[data-kind=bonus],.mark[data-kind=goal]{background:#155e53;border-color:#f7e7a7}
  .mark[data-focus=yes]{outline:3px solid #fff2bb;outline-offset:3px}
  [data-interface=trail] .mark{border-radius:3px 10px 10px 3px;border:1px solid #d2d6a5;border-left:4px solid #d1b579;background:#244c43ed;color:#fff3d0;padding:5px 9px;box-shadow:0 3px 6px #123a393d}
  [data-interface=trail] .mark b{color:#ebd38e;border-color:#fff5}
  [data-interface=trail] .mark[data-kind=danger]{background:#963e35;color:#fff5dc;border-color:#e5b795}
  [data-interface=trail] .mark[data-legal=yes]{background:#295e4a;color:#fffad9;border-color:#d3e8a2;box-shadow:0 0 0 2px #236b5055}
  [data-interface=trail] .mark[data-legal=yes]::before{content:'◆';font-size:.65em;color:#d8eeab}
  [data-interface=trail] .hud-progress{border-left:2px solid var(--accent);padding-left:8px}
  [data-interface=dial]{align-items:center;text-align:center}
  [data-interface=dial] strong{font-size:clamp(23px,4.5vh,40px);letter-spacing:.17em}
  [data-interface=dial] .story{border-bottom:1px solid currentColor;padding:0 2em 4px;opacity:.87}
  [data-interface=dial] .mark{border-radius:50%;min-width:39px;min-height:39px;padding:6px;border:2px solid #b39b70;background:radial-gradient(circle at 35% 28%,#3c6269,#102d34 78%);box-shadow:0 2px 0 #071e27,inset 0 0 0 3px #091e2c}
  [data-interface=dial] .mark b{font-size:.6em;border:0;padding:0;color:#c0b9a5}
  [data-interface=dial] .mark[data-kind=goal]{border-color:#ffe5a1;background:radial-gradient(circle at 40% 30%,#447f72,#12453f);box-shadow:0 0 9px #edca704d,inset 0 0 0 3px #16413f}
  [data-interface=dial] .hud-progress i{width:8px;height:8px;border-radius:50%;transform:none}
  [data-interface=ledger]{--accent:#8b5537;--ink:#403021;background:linear-gradient(100deg,#f7e5bded 0 210px,transparent 280px);max-height:142px;box-sizing:border-box;padding:2.7vh 3vw;color:#403021;text-shadow:0 1px #fff8}
  [data-interface=ledger] strong{font-family:system-ui;letter-spacing:.025em;font-size:clamp(22px,3.9vh,36px)}
  [data-interface=ledger] .story{border-bottom:2px solid #977340;padding-bottom:4px}
  [data-interface=ledger] .mark{border:1px solid #e2c991;border-left:5px solid #d8b473;border-bottom:2px solid #102e34;background:#24474a;color:#fff2d2;border-radius:3px;box-shadow:2px 3px 0 #55452a44;min-width:44px;padding:6px 8px;font-variant-numeric:tabular-nums}
  [data-interface=ledger] .mark[data-kind=goal]{background:#315947;border-color:#b6cea1}
  [data-interface=ledger] .mark[data-kind=danger]{background:#f5c4a0;border-top-color:#a44a35;color:#713826}
  [data-interface=ledger] .mark b{color:#ebd38e;border-color:#ebd38e66}
  [data-interface=ledger] .hud-progress i{height:7px;width:17px;transform:none;background:#99764b33;border-color:#96744d55}
  [data-interface=pulse]{align-items:center;text-align:center}
  [data-interface=pulse] strong{font-size:clamp(24px,4.8vh,43px);letter-spacing:.15em}
  [data-interface=pulse] .story{font-size:11px;letter-spacing:.2em}
  [data-interface=pulse] .mark{background:#173e44d9;border:1px solid #f6e4ae;border-radius:3px 3px 50% 50%;padding:5px 8px;border-bottom:3px solid #f2cd6a}
  [data-interface=pulse] .mark[data-kind=empty]{background:#173e448c;color:#dde6d5;border-color:#b9c6ad}
  [data-interface=pulse] .mark[data-kind=danger]{background:#883d35;border-color:#f5b68d}
  [data-interface=pulse] .hud-progress i{height:5px;width:27px;border-radius:0 5px 0 5px;transform:none}
  @media(min-aspect-ratio:1/1) and (min-height:481px){
    [data-staging=panorama][data-interface=pulse]{align-items:flex-start;text-align:left}
    [data-staging=panorama][data-interface=pulse] .hud-caption{align-items:flex-start}
    [data-staging=panorama][data-interface=pulse] .hud-progress i{height:3px;width:33px}
    [data-staging=panorama][data-interface=pulse] strong{letter-spacing:.08em}
  }
  .needle{font:900 clamp(19px,4vmin,32px)/1 system-ui;color:#ffe596;-webkit-text-stroke:1.5px #69513d;text-shadow:0 2px 0 #472b24,0 0 5px #fff5}
  .tips{position:fixed;left:50%;transform:translateX(-50%);bottom:max(14px,2dvh);max-width:min(88vw,740px);box-sizing:border-box;background:#123b3de8;color:#fff3d5;font:650 clamp(12px,1.9vmin,18px)/1.4 system-ui;padding:10px 18px;border:0;border-left:3px solid #d9bc76;border-radius:2px;text-shadow:none;text-align:center;box-shadow:0 3px 12px #14262d22}
  .tips:disabled{opacity:1;color:#fff3d5}
  .tips:not(:disabled){pointer-events:auto;cursor:pointer;min-height:44px;border-left-width:6px}
  .tips[data-outcome=lost]{background:#833f35}
  .tips[data-outcome=won]{background:#225d4d}
  [data-interface=ledger] .tips{max-width:68vw;left:3vw;transform:none;text-align:left;bottom:3dvh;background:#f6e6c7ed;color:#463824;border-color:#997246}
  [data-interface=ledger] .tips[data-outcome=lost]{background:#f4d1b1;color:#723e32}
  [data-interface=ledger] .tips[data-outcome=won]{background:#e8e5bd;color:#395a42}
  @media(max-aspect-ratio:3/4){[data-legend]{padding:7dvh 5vw 0;gap:.5vh}[data-legend] strong{font-size:31px;max-width:90vw}[data-legend] output{max-width:90vw;font-size:15px}.story{max-width:90vw;font-size:10px}.tips{bottom:3dvh;max-width:88vw;padding:9px 13px;font-size:13px}.mark{font-size:14px;padding:5px 7px}[data-interface=dial] .mark{min-width:35px;min-height:35px;padding:5px}[data-interface=ledger]{padding:7dvh 5vw 0;max-height:190px;background:linear-gradient(90deg,#f7e5bdde,transparent 96%)}[data-interface=ledger] .tips{max-width:66vw;left:4vw}[data-interface=ledger] .wait{max-width:25vw;right:4vw;font-size:10px}}
  @media(max-height:480px){[data-legend]{padding-top:3vh}[data-legend] strong{font-size:24px}.story{font-size:10px}.tips{font-size:11px;bottom:1vh;padding:5px 9px}.mark{font-size:11px;padding:3px 5px}}
  `;
  // Caption paper follows its content instead of ending at a fixed scene height.
  css.textContent+=`
  [data-legend][data-interface=ledger]{background:none;max-height:none}
  [data-legend] .hud-caption{display:flex;flex-direction:column;align-items:inherit;gap:.35vh;
    box-sizing:border-box;min-width:0;width:max-content;max-width:min(calc(100vw - 116px),860px)}
  [data-legend] .hud-caption :is(strong,output,.story){box-sizing:border-box;min-width:0;max-width:100%;
    white-space:normal;overflow-wrap:anywhere;word-break:normal;hyphens:auto;line-height:1.35}
  [data-legend][data-interface=ledger] .hud-caption{padding:10px 14px;background:#fff1d7f5;
    border-left:3px solid #ad8752;border-bottom:1px solid #bda172;box-shadow:0 3px 10px #44331c17}
  [data-legend] .hud-caption[data-density=long] strong{font-size:clamp(20px,3.6vh,32px);letter-spacing:.025em}
  [data-legend] .hud-caption[data-density=long] output{font-size:clamp(13px,1.9vmin,17px)}
  .mark{width:max-content;max-width:min(38vw,180px);white-space:normal}
  .mark b{flex:none}.mark-label{min-width:0;overflow-wrap:anywhere;word-break:normal;line-height:1.2}
  /* A centered fixed button with auto width wraps at half the viewport before translation. */
  .tips{width:max-content;white-space:normal;overflow-wrap:anywhere;word-break:normal}
  @media(max-aspect-ratio:3/4){
    [data-legend] .hud-caption{max-width:calc(100vw - 80px)}
    [data-legend] .hud-caption[data-density=long] strong{font-size:22px}
    [data-legend] .hud-caption[data-density=long] output{font-size:14px}
    [data-legend][data-interface=ledger] .hud-caption{padding:9px 11px}
  }
  /* Keep room for the board when several long labels wrap on a phone. */
  [data-legend][data-packed] .mark{max-width:46vw;padding:4px 6px;font-size:13px}
  [data-legend][data-packed] .hud-caption strong{font-size:19px;letter-spacing:.02em}
  [data-legend][data-packed] .hud-caption output{font-size:13px}
  [data-legend][data-packed] .tips{font-size:12px;padding:7px 10px}
  @media(max-height:480px){[data-legend] .hud-caption strong{font-size:20px}
    [data-legend] .hud-caption output{font-size:12px}}
  `;
  // Pick up the environment's ink on the controls. Danger, success and
  // legal-action colours keep their original meanings.
  if(plan.staging||plan.surface){
    const ink=({dunes:'#512c2b',ridge:'#27344f',lagoon:'#102e50',canopy:'#112f30',
      interior:'#472933',cosmos:'#101c3b',coast:'#172c47',clouds:'#303550'})[plan.scenery]??'#20383d';
    header.style.setProperty('--local-ink',ink);
    css.textContent+=`
      [data-legend] .sound{border:1px solid #ffe6b88a;border-radius:22px;
        color:#fff2cc;background:var(--local-ink);box-shadow:0 3px 9px #0c1b2224;letter-spacing:.12em}
      [data-legend]:not([data-interface=ledger]) .tips:disabled{
        background:linear-gradient(90deg,transparent,color-mix(in srgb,var(--local-ink) 92%,transparent) 11% 89%,transparent);
        color:#fff4d7;box-shadow:none;border:0;text-shadow:0 1px 2px #15202b;padding-inline:2.5em}
      [data-legend][data-interface=ledger] .hud-caption{
        background:linear-gradient(100deg,#fff7e4f0,#fff7e4b8 81%,transparent);padding-right:1.5em;
        border:0;box-shadow:inset 3px 0 #ac764b;}
      [data-legend][data-interface=ledger] .hud-caption strong{font-family:"Songti SC","Noto Serif CJK SC",serif;letter-spacing:.12em}
      [data-legend][data-interface=ledger] .mark:not([data-kind=danger]):not([data-kind=goal]){
        background:var(--local-ink);border-radius:2px 9px 2px 9px}
      [data-legend][data-interface=trail] .mark:not([data-kind=danger]):not([data-legal=yes]){
        background:var(--local-ink);border-color:#eccd8e}
      [data-legend][data-interface=pulse] .mark:not([data-kind=danger]){
        background:var(--local-ink);border-radius:20px;border-bottom-width:2px}
      @media(max-width:500px){[data-legend]:not([data-interface=ledger]) .tips:disabled{padding-inline:1.65em}}
    `;
  }
  // Preview reads the published directed links. It never dispatches an action.
  const preview=plan.mode==='switch'?document.createElementNS('http://www.w3.org/2000/svg','svg'):null;
  if(preview){
    preview.classList.add('link-preview');preview.setAttribute('aria-hidden','true');
    Object.assign(preview.style,{position:'fixed',inset:'0',width:'100vw',height:'100dvh',pointerEvents:'none',overflow:'visible'});
    header.prepend(preview);
    css.textContent+=`.mark[data-preview=yes]{outline:2px solid #ffe29a;outline-offset:3px}
      .link-preview path{fill:none;stroke:#ffe29a;stroke-width:2.5;stroke-linecap:round;filter:drop-shadow(0 1px 2px #39290a)}
      .link-preview circle{fill:none;stroke:#ffe29a;stroke-width:2.5;filter:drop-shadow(0 1px 2px #39290a)}
      .mark{z-index:1}.tips{z-index:2}`;
  }
  let previewState=null,previewPoints=[],previewReach=30,hoverIndex=null,previewMode='keyboard',previewKey='',lastPreviewEvent=null;
  const canvas=document.querySelector('canvas');
  const clearPreview=()=>{previewMode='none';hoverIndex=null;drawPreview()};
  function drawPreview(){
    if(!preview)return;
    const s=previewState;
    const selected=previewMode==='pointer'?hoverIndex:previewMode==='keyboard'?s?.selection:null;
    const valid=s?.outcome==='playing'&&Number.isInteger(selected)&&selected>=0&&selected<badges.length;
    const affected=new Set(valid?[selected]:[]);
    if(valid)for(const pair of s.links??[])if(Array.isArray(pair)&&pair[0]===selected&&Number.isInteger(pair[1])&&pair[1]>=0&&pair[1]<badges.length)affected.add(pair[1]);
    const key=JSON.stringify([valid?selected:null,[...affected],previewPoints.map(p=>p.map(v=>Math.round(v*4)/4)),innerWidth,innerHeight]);
    if(key===previewKey)return;previewKey=key;
    badges.forEach((b,i)=>{b.dataset.preview=affected.has(i)?'yes':'no'});
    preview.replaceChildren();
    if(!valid||previewPoints.length!==badges.length)return;
    preview.setAttribute('viewBox','0 0 '+innerWidth+' '+innerHeight);
    const [x,y]=previewPoints[selected];
    const element=(tag,attrs)=>{const node=document.createElementNS(preview.namespaceURI,tag);for(const [k,v]of Object.entries(attrs))node.setAttribute(k,v);preview.append(node);return node};
    for(const i of affected){
      const [u,v]=previewPoints[i];
      element('circle',{cx:u,cy:v,r:i===selected?17:12,'data-target':i});
      if(i===selected)continue;
      const dx=u-x,dy=v-y,length=Math.hypot(dx,dy);if(length<1)continue;
      const ux=dx/length,uy=dy/length,a=[x+ux*20,y+uy*20],b=[u-ux*16,v-uy*16];
      element('path',{d:'M '+a.join(' ')+' L '+b.join(' '),'data-from':selected,'data-to':i});
      element('path',{d:'M '+[b[0]-ux*7-uy*4,b[1]-uy*7+ux*4].join(' ')+' L '+b.join(' ')+' L '+[b[0]-ux*7+uy*4,b[1]-uy*7-ux*4].join(' ')});
    }
  }
  if(preview&&canvas){
    canvas.addEventListener('pointermove',e=>{
      if(e.pointerType==='touch'){clearPreview();return;}
      previewMode='pointer';hoverIndex=badgeAt(e.clientX,e.clientY);
      if(hoverIndex<0){let best=previewReach;hoverIndex=null;
        previewPoints.forEach(([x,y],i)=>{const distance=Math.hypot(x-e.clientX,y-e.clientY);if(distance<best){best=distance;hoverIndex=i}});
      }
      drawPreview();
    });
    canvas.addEventListener('pointerleave',clearPreview);
    canvas.addEventListener('pointerdown',clearPreview);
    window.addEventListener('keydown',e=>{
      if(e.key.startsWith('Arrow')){previewMode='keyboard';hoverIndex=null;drawPreview()}
      else if(e.key==='Enter'||e.key===' '||/^[1-7]$/.test(e.key))clearPreview();
    });
  }
  const sound=make('button','sound');
  sound.onclick=()=>{toggle('KeyM');sound.blur()};
  const wait=plan.mode==='queue'?make('button','wait'):null;
  if(wait){
    wait.textContent='等待 1';
    wait.onclick=()=>{toggle('Wait');wait.blur()};
  }
  const story=make('div','story'),goal=header.querySelector('output');
  caption.prepend(story);
  const badges=Array.from({length:plan.count},()=>make('span','mark'));
  const needle=make('span','needle'),tips=make('button','tips');
  tips.type='button';
  tips.onclick=()=>{tips.blur();toggle('Enter')};
  const progress=make('div','hud-progress');
  caption.append(progress);
  progress.setAttribute('aria-hidden','true');
  const segments=Array.from({length:7},()=>{const el=document.createElement('i');progress.append(el);return el;});
  needle.textContent='▼';
  function render(s,landing=false){
    sizes=null;
    sound.textContent=s.muted?'开声':'静音';
    const active=s.outcome==='playing';
    if(wait)wait.hidden=!active;
    tips.disabled=active||landing;
    const max=s.mode==='queue'?s.total:s.mode==='switch'?s.slots.length:s.mode==='route'?s.slots.length-1:s.level===1?1:s.level===2?2:3;
    const done=s.mode==='route'?(s.mirror?s.slots.length-1-s.cursor:s.cursor):s.score;
    segments.forEach((el,i)=>{el.hidden=i>=max;el.dataset.on=i<done?'yes':'no'});
    const unit=s.mode==='queue'?' 工时':s.mode==='timing'?' 次':' 步';
    story.textContent=['第 '+s.level+' / '+(s.chapters??3)+' 关',landing?'':active?'余 '+s.remaining+unit:s.outcome==='lost'?'再试一次':'过关'].filter(Boolean).join('  ·  ');
    const progress=s.mode==='queue'?'已交 '+s.score+' / '+s.total:
      s.mode==='route'&&s.route?(s.route.minSteps===null?'':s.route.canFinish?'至少还需 '+s.route.minSteps+' 步':'步数已不足'):'';
    if(active&&progress)story.textContent+='  ·  '+progress;
    const message=active||landing?s.goal:s.reason;
    const objective=plan.reward?message.replace(/(\d+) 分/g,(_,n)=>n+' 份'+plan.reward):message;
    const intro=active&&!s.moves&&s.level===1&&plan.goal&&Array.from(plan.goal).length<=24;
    goal.textContent=intro?plan.goal+' · '+objective:objective;
    caption.dataset.density=Array.from(header.querySelector('strong')?.textContent??'').length>28||Array.from(goal.textContent).length>64?'long':'normal';
    if(s.mode==='queue')header.dataset.queue='yes';
    tips.dataset.outcome=landing?'playing':s.outcome;
    tips.textContent=landing?'即将落地':(active&&plan.mode==='route'?(s.route?'点 ◆ 落脚  ·  ':'点击目标  ·  '):'')+s.hint;
    for(const [i,b] of badges.entries()){
      const slot=s.slots[i],n=document.createElement('b');
      n.textContent=i+1;
      const label=document.createElement('span');label.className='mark-label';label.textContent=slot.label==='·'?'':slot.label;
      b.replaceChildren(n,label);
      b.dataset.kind=slot.kind;
      b.setAttribute('aria-label','目标 '+(i+1)+'，'+slot.label);
      b.dataset.legal=active&&s.route?.legal.includes(i)?'yes':'no';
      b.dataset.focus=i===s.selection?'yes':'no';
    }
    needle.hidden=s.mode==='route'||s.mode==='queue'||s.cursor===null||!active;
    previewState=s;
    const previewEvent=s.event?.id??null;
    if(previewEvent!==lastPreviewEvent){previewMode='none';hoverIndex=null}
    lastPreviewEvent=previewEvent;drawPreview();
  }
  function place(el,x,y,dy){
    el.style.left=(50+50*x)+'%';el.style.top='calc('+(50-50*y)+'% + '+dy+')';
  }
  let sizes;
  function position(points,s,unit){
    if(!sizes||sizes.width!==innerWidth||sizes.height!==innerHeight){
      const measure=()=>({
        width:innerWidth,height:innerHeight,items:badges.map(el=>[el.offsetWidth,el.offsetHeight]),
        blocks:[caption,tips,sound,wait].filter(el=>el&&!el.hidden).map(el=>el.getBoundingClientRect()).filter(r=>r.width&&r.height)
      });
      header.removeAttribute('data-packed');
      sizes=measure();
      // Reserve a full row for each pair before projecting the individual badges.
      const height=Math.max(...sizes.items.map(([,h])=>h));
      const room=sizes.blocks[1]?.top-sizes.blocks[0]?.bottom;
      if(innerWidth<700&&height>36&&room<Math.ceil(badges.length/2)*(height+7)+6){
        header.setAttribute('data-packed','');
        sizes={...measure(),packed:true};
      }
    }
    const {width:w,height:h}=sizes;
    previewState=s;previewPoints=points.map(p=>[(p.x+1)*w/2,(1-p.y)*h/2]);previewReach=Math.max(25,.62*unit);
    const placed=[];
    const step=Math.max(...sizes.items.map(([,height])=>height))+(sizes.packed?5:7);
    const start=(sizes.blocks[0]?.bottom??0)+(sizes.packed?5:6);
    const dense=w<700&&sizes.items.some(([,height])=>height>36);
    for(const [i,p] of points.entries()){
      const b=badges[i];
      const shift=Math.max(19,Math.min(72,.53*unit));
      const [bw,bh]=sizes.items[i];
      let x=Math.max(bw/2+5,Math.min(w-bw/2-5,(p.x+1)*w/2));
      let y=Math.min(h*.89-bh,(1-p.y)*h/2+shift);
      // A central badge can otherwise consume both columns, blocking the last control.
      if(sizes.packed)x=x<w/2?w/4:3*w/4;
      const obstacles=[...sizes.blocks.map(r=>[r.x+r.width/2,r.y,r.width,r.height]),...placed];
      const overlap=(top,[cx,cy,cw,ch])=>Math.abs(cx-x)<(cw+bw)/2+3&&top<cy+ch+4&&top+bh+4>cy;
      const choices=dense?Array.from({length:Math.ceil(h/step)},(_,j)=>start+j*step):[y,...obstacles.flatMap(([,top,,height])=>[top-bh-5,top+height+5])];
      const free=choices.filter(top=>top>=5&&top+bh<=h-5&&!obstacles.some(r=>overlap(top,r)));
      if(free.length)y=free.sort((a,b)=>Math.abs(a-y)-Math.abs(b-y))[0];
      else{
        const columns=sizes.packed?[w-x]:[...new Set(obstacles.flatMap(([cx,,cw])=>[cx-(cw+bw)/2-5,cx+(cw+bw)/2+5]))];
        let nearest=null;
        for(const nx of columns)if(nx>=bw/2+5&&nx<=w-bw/2-5)for(const ny of choices){
          if(ny<5||ny+bh>h-5||obstacles.some(([cx,cy,cw,ch])=>Math.abs(cx-nx)<(cw+bw)/2+3&&ny<cy+ch+4&&ny+bh+4>cy))continue;
          const distance=Math.hypot((nx-x)*1.4,ny-y);
          if(!nearest||distance<nearest.distance)nearest={x:nx,y:ny,distance};
        }
        if(nearest){x=nearest.x;y=nearest.y}
      }
      placed.push([x,y,bw,bh]);
      place(b,2*x/w-1,1-2*y/h,'0px');
      b.style.borderColor=s.mode!=='queue'&&s.cursor!==null&&Math.abs(i-s.cursor)<.48?'#ffe000':'';
    }
    drawPreview();
    if(!needle.hidden){
      const i=Math.floor(s.cursor),a=points[i],b=points[i+1]??a,u=s.cursor-i;
      place(needle,a.x+(b.x-a.x)*u,a.y+(b.y-a.y)*u,'-1.15em - '+Math.min(62,.52*unit)+'px');
    }
  }
  function badgeAt(x,y){
    return badges.findIndex(b=>{
      const r=b.getBoundingClientRect();
      return r.left<=x&&x<=r.right&&r.top<=y&&y<=r.bottom;
    });
  }
  return {render,position,badgeAt};
}
