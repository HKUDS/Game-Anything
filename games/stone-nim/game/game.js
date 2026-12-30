async function boot(){
const lang = new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'zh-CN';
const en = lang === 'en';
const strings = await fetch('./i18n/'+lang+'.json').then(response=>response.json());
const t = (key,...values) => strings[key].replace(/\{(\d+)\}/g,(_,i)=>values[i]);
document.documentElement.lang=lang;
document.title=t('title');
const $=s=>document.querySelector(s);
const numerals=en?'123456':'一二三四五六';
const panel=$('#panel');
const article=$('article');
const start={heaps:[3,4,5,7],cpu:false};
let heaps,phase,choice,history,last,timer,draft,muted=false,audio;
try {muted=localStorage.getItem('nim-muted')==='true'}catch{}

function knock(pitch){
  if(muted||!window.AudioContext)return;
  try {
    audio??=new AudioContext();
    if(audio.state==='suspended') audio.resume();
    const now=audio.currentTime;
    [1,2.43,4.1].forEach((partial,i)=>{
      const osc=audio.createOscillator(),gain=audio.createGain();
      osc.frequency.setValueAtTime(pitch*partial,now);
      osc.frequency.exponentialRampToValueAtTime(pitch*partial*.86,now+.08);
      gain.gain.setValueAtTime(.001,now);
      gain.gain.exponentialRampToValueAtTime(.13/(1+i),now+.003);
      gain.gain.exponentialRampToValueAtTime(.001,now+.12/(1+i));
      osc.connect(gain).connect(audio.destination);
      osc.start();osc.stop(now+.16);
    });
  }catch{}
}
function soundLabel(){
  $('#sound').innerHTML=icon(muted?'mute':'sound');
  $('#sound').title=muted?t('sound'):t('mute');
  $('#sound').setAttribute('aria-label',$('#sound').title);
}
function reset(){
  clearTimeout(timer);
  heaps=start.heaps.slice(); history=[];last='';choice=null;
  phase=start.cpu?'cpu':'player';
  drawRows();
  render();
  if(start.cpu) computer();
}

function drawRows(){
  document.documentElement.style.setProperty('--rows',heaps.length);
  if(Nim.over(heaps)){
    $('#heaps').innerHTML='<section class="review"></section>';
    return;
  }
  $('#heaps').innerHTML=heaps.map((n,i)=>`
    <div class="row" data-row="${i}">
      <span class="badge">${numerals[i]}</span>
      <div class="stones" style="--n:${n}">${Array.from({length:n},(_,j)=>
       `<button class="stone" id="s${i}-${j}" data-index="${j}" aria-label="${t('pick',numerals[i],n-j)}"><img src="${pebble(i*7+j)}" draggable="false" alt=""></button>`).join('')}</div>
      <span class="amount">${n}</span>
    </div>`).join('');
}
function review(){
  const index=history.findIndex(turn=>Nim.sum(turn.heaps)!==0 &&
    Nim.sum(Nim.take(turn.heaps,turn.move.row,turn.move.count))!==0);
  let detail,action='';
  if(phase==='won'){
    detail=t('victory',history.length);
  }else if(index>=0){
    const {heaps:before,move}=history[index];
    const best=Nim.best(before);
    detail=t('miss',index+1,before.join(en?', ':'、'),numerals[move.row],move.count,numerals[best.row],best.count);
    action='<button id="retry">'+t('retry')+'</button>';
  }else{
    detail=t('forced');
  }
  $('.review').innerHTML='<h2>'+t('review')+'</h2><p>'+detail+'</p>'+action;
  if(action)$('#retry').onclick=()=>{history.length=index+1;undo()};
}
function message(){
  if(phase==='won')return t('endWin');
  if(phase==='lost')return t('endLose');
  if(phase==='cpu')return choice?t('cpuChoice',numerals[choice.row],choice.count):t('cpuWait');
  if(choice)return t('chosen',numerals[choice.row],choice.count);
  return last||t('prompt');
}
function render(){
  const finished=Nim.over(heaps);
  if(finished)review();
  document.body.dataset.phase=phase;
  $('.turn').textContent=t({player:'play',cpu:'thinking',won:'won',lost:'lost'}[phase]);
  $('#notice').innerHTML=(!choice&&!last&&phase==='player'?icon('cursor'):'')+'<span>'+message()+'</span>';
  $('#undo').disabled=!history.length;
  $('#take span').textContent=finished?t('again'):phase==='cpu'?t('wait'):choice?t('takeN',choice.count):t('take');
  $('#take').disabled=!finished&&(!choice||phase!=='player');
  document.querySelectorAll('.row').forEach((el,row)=>{
    const active=choice?.row===row;
    el.classList.toggle('active',active);
    el.classList.toggle('empty',!heaps[row]);
    el.querySelectorAll('.stone').forEach((button,j)=>{
      button.disabled=phase!=='player';
      button.setAttribute('aria-pressed',String(active&&j>=heaps[row]-choice.count));
    });
  });
}
function pick(row,j){
  if(phase!=='player'||j<0||j>=heaps[row])return;
  const count=heaps[row]-j;
  choice=choice?.row===row&&choice?.count===count?null:{row,count};
  knock(choice?650:370);render();
}
function removeStones(){
  const {row,count}=choice;
  const buttons=document.querySelectorAll('.stone[aria-pressed=true]');
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
    buttons.forEach(btn=>{
      const rect=btn.getBoundingClientRect();
      const flying=btn.querySelector('img').cloneNode();
      flying.className='flying';
      Object.assign(flying.style,{left:rect.x+'px',top:rect.y+'px',width:rect.width+'px',height:rect.height+'px'});
      document.body.append(flying);
      flying.animate([{transform:'scale(.94)'},{opacity:0,transform:'translateY('+(phase==='cpu'?'-':'')+'50px) scale(.45)'}],{duration:310,easing:'ease-in'}).onfinish=()=>flying.remove();
    });
  }
  heaps=Nim.take(heaps,row,count);choice=null;
  knock(phase==='cpu'?310:460);
  drawRows();
}
function computer(){
  // Separate planning and preview so players can see which row changed.
  timer=setTimeout(()=>{
    choice=Nim.best(heaps);
    render();
    timer=setTimeout(()=>{
      const {row,count}=choice;
      last=t('cpuTook',numerals[row],count);
      removeStones();
      phase=Nim.over(heaps)?'lost':'player';
      render();
    },850);
  },600);
}
function commit(){
  if(Nim.over(heaps)){reset();return}
  if(!choice||phase!=='player')return;
  history.push({heaps:heaps.slice(),last,move:choice});
  removeStones();
  phase=Nim.over(heaps)?'won':'cpu';
  render();
  if(phase==='cpu')computer();
}
function undo(){
  if(!history.length)return;
  clearTimeout(timer);
  ({heaps,last}=history.pop());
  phase='player';choice=null;
  drawRows();render();knock(390);
}

function showDialog(html){
  article.innerHTML=html;
  if(!panel.open)panel.showModal();
}
function help(){
  showDialog(`<h2>${t('help')}</h2>
    <div class="copy"><h3>${t('how')}</h3>
    <p>${t('howText')}</p>
    <h3>${t('select')}</h3>
    <p>${t('selectText')}</p>
    <h3>${t('strategy')}</h3>
    <p>${t('strategyText')}</p></div>
    <button class="primary" id="ok">${t('ok')}</button>`);
}
function settings(){
  draft={heaps:start.heaps.slice(),cpu:start.cpu};
  showDialog(`<h2>${t('new')}</h2>
    <div class="setup"><div class="line"><b>${t('first')}</b><div class="switch"><button id="firstMe">${t('you')}</button><button id="firstCpu">${t('cpu')}</button></div></div>
    <div class="line"><b>${t('rows')}</b><div id="rowCount"></div></div>
    <div class="line"><b>${t('amounts')}</b><button id="random">${icon('dice')}${t('random')}</button></div>
    <div id="numbers"></div></div>
    <div class="foot"><button class="minor" id="restart">${t('restart')}</button><button class="primary" id="start">${t('start')}</button></div>`);
  updateSettings();
}
function updateSettings(){
  $('#firstCpu').setAttribute('aria-pressed',String(draft.cpu));
  $('#firstMe').setAttribute('aria-pressed',String(!draft.cpu));
  $('#rowCount').innerHTML=[2,3,4,5,6].map(n=>'<button data-rows="'+n+'" aria-pressed="'+(n===draft.heaps.length)+'">'+n+'</button>').join('');
  $('#numbers').innerHTML=draft.heaps.map((n,i)=>`<div class="stepper">
    <label for="n${i}">${t('row',numerals[i])}</label>
    <button data-i="${i}" data-d="-1" aria-label="${t('less',numerals[i])}" ${n===1?'disabled':''}>−</button>
    <output id="n${i}">${n}</output>
    <button data-i="${i}" data-d="1" aria-label="${t('more',numerals[i])}" ${n===9?'disabled':''}>+</button>
    </div>`).join('');
}
article.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.id==='ok'){panel.close();return}
  if(b.id==='start'||b.id==='restart'){
    if(b.id==='start')Object.assign(start,draft);
    panel.close();reset();return;
  }
  if(b.id==='firstMe'||b.id==='firstCpu')draft.cpu=b.id==='firstCpu';
  if(b.dataset.rows){
    const n=Number(b.dataset.rows);
    draft.heaps=Array.from({length:n},(_,i)=>draft.heaps[i]??Math.min(9,i+3));
  }
  if(b.dataset.d)draft.heaps[b.dataset.i]+=Number(b.dataset.d);
  if(b.id==='random')draft.heaps=draft.heaps.map(()=>1+Math.floor(Math.random()*9)).sort((a,b)=>a-b);
  updateSettings();
};
$('#close').onclick=()=>panel.close();
panel.onclick=e=>{if(e.target===panel)panel.close()};
$('#heaps').onclick=e=>{
  const stone=e.target.closest('.stone');
  if(stone)pick(+stone.closest('.row').dataset.row,+stone.dataset.index);
};
$('#undo').innerHTML=icon('undo')+t('undo');
$('#new').innerHTML=icon('new')+t('new');
$('#undo').onclick=undo;$('#take').onclick=commit;
$('#new').onclick=settings;$('#help').onclick=help;
$('#sound').onclick=()=>{
  muted=!muted;soundLabel();knock(540);
  try{localStorage.setItem('nim-muted',muted)}catch{}
};
document.addEventListener('keydown',e=>{
  if(panel.open)return;
  if(e.key==='Escape'&&phase==='player'){choice=null;render()}
  if(e.key==='Enter'&&e.target===document.body)commit();
});
$('.inlay').innerHTML=corner.repeat(4);
$('#player .avatar').innerHTML=portrait(false);
$('#computer .avatar').innerHTML=portrait(true);
$('h1').textContent=t('title');
$('.rules').textContent=t('rules');
$('#player span:last-child').textContent=t('you');
$('#computer span:first-child').textContent=t('cpu');
$('#help').title=t('help');
$('#help').setAttribute('aria-label',t('help'));
$('.board').setAttribute('aria-label',t('board'));
$('#close').setAttribute('aria-label',t('close'));
soundLabel();reset();
}
boot();
