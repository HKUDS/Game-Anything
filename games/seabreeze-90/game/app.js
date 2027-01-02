import {createGame} from './game.js';
const $ = selector => document.querySelector(selector);
const asset = name => `assets/${name}.png`;
const icon = name => `<img src="${asset(name)}" alt="">`;
const svg = (path, box='24 24') => `<svg aria-hidden="true" viewBox="0 0 ${box}"><path d="${path}"/></svg>`;
const arrow = svg('M1 0h3v2h2v2h2v2h2v2H8v2H6v2H4v2H1v-3h2V9h2V7h2V6H5V5H3V3H1Z','11 14');
const spark = svg('M10 8h3v6h3v3h5v3h-5v3h-3v6h-3v-6H7v-3H2v-3h5v-3h3z M25 1h3v5h4v3h-4v5h-3V9h-4V6h4Z','34 32');
const action = (doWhat, text, primary=false) => `<button class="ts-button action ${primary?'primary':''}" data-do="${doWhat}">${text}</button>`;
const lang=new URLSearchParams(location.search).get('lang')==='en'?'en':'zh-CN';
const t=await (await fetch(`i18n/${lang}.json`)).json();
const {days,tiles,routeId,start,has,current,play,advance,snapshot,replay,ending}=createGame(t);
const stats=['heart','bolt','leaf'].map((p,i)=>[p,t.stats[i]]);
const {chapters,paths}=t;
const chapter=i=>t.chapter.replace('{n}',i+1);
const dayLabel=n=>t.day.replace('{n}',n);
document.documentElement.lang=lang;
document.title=t.title;
$('h1 span').textContent=t.brand;
$('.journal span').textContent=t.journal;
for (const [selector,key] of Object.entries({'nav':'tools','.journal':'journal','#sound':'sound','[data-do="menu"]':'menu','.scene':'town','.cat':'pet','#decision':'decision','.journey':'journey'})) {
  const node=$(selector);
  node.setAttribute('aria-label',t[key]);
  if (node.matches('button')) node.title=t[key];
}
const dialog = $('dialog');
const key = 'ga-seabreeze-90-v1.0.1';
let state = start(), sound = true, problem = '', audio;
try {
  const saved = JSON.parse(localStorage.getItem(key));
  if (saved) {
    state = replay(saved);
    sound = saved.sound !== false;
  }
} catch { problem = t.invalid; }
function save() {
  try {
    localStorage.setItem(key,JSON.stringify({...snapshot(state),sound}));
    problem='';
  } catch { problem=t.temporary; }
  savedLabel();
}
function savedLabel() {
  $('#saved').innerHTML = svg('M3 2h15l4 4v16H2V2zm3 2v6h11V4zm1 10v6h10v-6zm6-9h2v4h-2z') + (problem || t.saved);
}
function soundIcon() {
  $('#sound').innerHTML=svg('M2 9h4l6-6v18l-6-6H2Z '+(sound ? 'M14 7h2v2h2v6h-2v2h-2v-3h2v-4h-2zM17 3h2v2h2v3h2v8h-2v3h-2v2h-2v-3h2v-3h2V9h-2V6h-2Z' : 'M15 8h2v2h2V8h3v3h-2v2h2v3h-3v-2h-2v2h-2v-3h2v-2h-2Z'));
  $('#sound').title=sound?t.mute:t.unmute;
  $('#sound').setAttribute('aria-pressed',sound);
}
function chime(notes=[587]) {
  if (!sound || !window.AudioContext) return;
  try {
    audio ??= new AudioContext();
    if (audio.state==='suspended') audio.resume();
    notes.forEach((hz,i) => {
      const wave = audio.createOscillator(), gain=audio.createGain(), t=audio.currentTime+i*.08;
      wave.type='triangle';wave.frequency.value=hz;
      gain.gain.setValueAtTime(.001,t);gain.gain.exponentialRampToValueAtTime(.12,t+.006);gain.gain.exponentialRampToValueAtTime(.001,t+.17);
      wave.connect(gain).connect(audio.destination);wave.start(t);wave.stop(t+.18);
    });
  } catch { sound=false;soundIcon(); }
}
function changeText(cost) {
  return `<div class="result-stat">${cost.map((n,i)=>`<span class="${n<0?'dec':n===0?'zero':''}">${icon(stats[i][0])}${stats[i][1]} ${n>0?'+':''}${n}</span>`).join('')}</div>`;
}
function hud(step) {
  const scene = step.scene || 'bay';
  $('.scene').className = 'scene '+scene;
  $('#backdrop').src=asset(scene);
  const place=['park','sunset'].includes(scene)?t.park:t.porch;
  $('#backdrop').alt=t.view;
  const values = stats.map(([pic,name],i)=>`<span>${icon(pic)}${name} <strong>${state.values[i]}</strong></span>`).join('');
  $('#hud').innerHTML=`<button class="day" data-do="journey" title="${t.journey}">${icon(scene==='night'?'moon':'sun')}${dayLabel(step.day)}</button>
    <button class="meters" data-do="status" title="${t.status}">${values}</button>
    ${step.route?'':`<div class="place">${svg('M8 1h8v2h3v3h2v8h-2v3h-2v2h-2v2h-2v2h-2v-2H9v-2H7v-2H5v-3H3V6h2V3h3Zm1 6v6h6V7Z')}${t.town} · ${place}</div>`}`;
  $('.journey').innerHTML=`${icon('flag')}${t.journey} <span class="progress"><b style="width:${step.day/90*100}%"></b></span><span class="progress-number">${step.day} / 90</span>`;
  $('#route').innerHTML=step.route?routeMap(step):'';
  $('.cat').hidden=!!step.route;
  soundIcon();
}
function routeMap(step) {
  const pair=state.result?state.journal.at(-1).pick:null;
  const id=pair?routeId(pair):-1;
  const blocked=step.day===90, y=id<2?117:54, x=id%2? (blocked && id===1 ? 281:328) : 84;
  const good=id===routeId(step.route);
  const path=`M205 164V${y}H${x}`;
  const motion = pair && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const target=t.places[step.day===32?0:2];
  const label=pair?t.walked+(blocked && id===1?t.barrier:paths[id]):t.map.replace('{place}',target);
  return `<div class="route-map"><svg viewBox="0 0 410 210" aria-label="${label}" role="img">
    <rect x="2" y="2" width="406" height="206" rx="13" fill="#fff9db" stroke="#292935" stroke-width="3"/>
    <rect x="10" y="10" width="390" height="190" rx="9" fill="#dceeb6"/>
    <path d="M16 78h48v35H16zM346 119h48v72h-48z" fill="#abe0e8"/>
    <path d="M20 91h10m6 0h7m-16 8h10m320 34h10m6 0h13m-30 33h12m10 0h10m-16 9h8" stroke="#fffce0" stroke-width="3"/>
    <path d="M84 162h15v16H84zm20 4h12v13h-12zm209-124h22V29h-22zM73 30h17v12H73z" fill="#fefae2" stroke="#c68856" stroke-width="2"/>
    <path d="M81 164l10-10 10 10zm21 4l8-8 9 8zm206-136 15-12 17 12zM70 32l11-10 12 10z" fill="#da6339"/>
    <path fill="#4b9f64" d="M128 180l10-21 10 21zM148 185l8-18 8 18zM25 40l6-16 6 16zM106 37l6-16 9 16zM258 174l8-19 8 19zM271 180l11-23 10 23zM64 178l7-15 7 15z"/>
    <path d="M205 162V54M72 54H334V117H72" stroke="#dfa45b" fill="none" stroke-width="18"/>
    <path d="M205 162V54M72 54H334V117H72" stroke="#fff5c4" fill="none" stroke-width="13"/>
    <g font-size="16" font-weight="700" text-anchor="middle" fill="#2d2d41">
      <text x="50" y="61">${t.places[0]}</text><text x="50" y="124">${t.places[1]}</text><text x="364" y="93">${t.places[2]}</text>
      <text x="205" y="34">${t.places[3]}</text><text x="173" y="94">${t.places[4]}</text><text x="205" y="191">${t.places[5]}</text>
      ${step.day===14 && lang==='zh-CN'?'<text x="245" y="95" font-size="14">café</text><text x="266" y="34" font-size="14">post office</text>':''}
      <text x="295" y="74" font-size="14">${t.places[6]}</text><text x="295" y="141" font-size="14">${t.places[blocked?7:8]}</text>
    </g>
    <path d="M197 153l8-14 8 14Z" fill="#12634e"/>
    <path transform="translate(${step.day===32?'49 29':'366 63'})" d="M0-12l4 8 9 1-7 6 2 9-8-4-8 4 2-9-7-6 9-1z" fill="#ffce32" stroke="#603819" stroke-width="2"/>
    ${pair?`<path class="route-line" pathLength="1" d="${path}" fill="none" stroke="${good?'#168052':'#c44226'}" stroke-width="6"/>`:''}
    ${blocked?'<path d="M283 108l18 18m0-18l-18 18" stroke="#c33327" stroke-width="6"/>':''}
    <circle cx="${motion?0:pair?x:205}" cy="${motion?0:pair?y:164}" r="7" stroke="#282733" stroke-width="2" fill="#ff9234">
      ${motion?`<animateMotion dur="1s" fill="freeze" path="${path}"/>`:''}
    </circle>
  </svg></div>`;
}
function sentence() {
  const draft=state.draft;
  const phrase=draft.length?tiles[draft[0]]+' …':t.choose;
  return `<div class="draft"><span>${phrase}</span><button data-do="clear" ${draft.length?'':'disabled'}>${t.clear}</button></div>
    <div class="words">${tiles.map((word,i)=>`<button class="action ${draft.includes(i)?'selected':''}" aria-pressed="${draft.includes(i)}" data-do="tile" data-id="${i}" ${i>=2 && !draft.length?'disabled':''}>${word}</button>`).join('')}</div>`;
}
function story(step,title,text) {
  return `<div class="story"><div class="chapter">${icon('flag')}${chapter(step.chapter)}<i></i>${chapters[step.chapter]}</div>
    <h2 tabindex="-1">${title}${spark}</h2><p>${text}</p>
    ${step.board && !state.result?`<button class="text-button" data-do="board">${icon('map')}${t.notice}</button>`:''}</div>`;
}
function render(focus=true) {
  const step=current(state), entry=state.journal.at(-1);
  hud(step || {day:90,scene:'sunset'});
  let html;
  if (!step) {
    const [title,end]=ending(state);
    html = `<div class="story"><div class="chapter">${icon('star')}${t.ending}</div><h2 tabindex="-1">${title}${spark}</h2><p>${end}</p></div>
      <div class="actions">${action('review',t.review,true)}${action('journal',t.rewind)}${action('reset',t.new)}</div>`;
  } else if (state.result) {
    const last=state.index===days.length-1 && !entry.rest;
    html = story(step,entry.label,entry.effect)+`<div class="actions result">${changeText(entry.cost)}<p class="insight">${step.idea}</p>
      <div class="row">${action('undo',t.undo)}${action('next',`${last?t.finish:entry.rest?t.resume:t.next} ${arrow}`,true)}</div></div>`;
  } else {
    let text = step.story;
    if (step.day===47 && !step.rest && has(state,'friend')) text=t.friend;
    if (step.day===56 && has(state,'verified') && !step.rest) text=t.verified;
    if (step.day===76 && !has(state,'baseline') && !step.rest) text=t.noTape;
    const options = step.route ? sentence() : step.choices.map((c,i)=>`<button class="ts-button choice" data-do="pick" data-id="${i}">${icon(c.icon)}${c.label}${arrow}</button>`).join('');
    html = story(step,step.title,text)+`<div class="actions">${options}</div>`;
  }
  $('#decision').innerHTML=html;
  if (focus) $('.story h2').focus({preventScroll:true});
}
function modal(title,content) {
  dialog.innerHTML=`<div class="dialog-top"><h2 id="dialogTitle">${title}</h2><button class="tool" data-do="close" aria-label="${t.close}">×</button></div><div class="dialog-body">${content}</div>`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop=0;
  $('dialog .tool').focus({preventScroll:true});
}
function guide() {
  const pages = state.journal.filter(x=>!x.rest && [14,32,56,90].includes(x.day));
  if (!pages.length) return '';
  const stops={14:t.stops[0],32:t.stops[1],56:t.stops[2],90:t.stops[3]};
  return `<details class="guide"><summary>${icon('map')}${t.guide}</summary>
    <p>Start at the inn${has(state,'test')?'’s front door, under the blue awning':''}. Walk straight ahead.</p>
    ${pages.map(page=>{
      const text = page.day===56 ? `Arrive before ${page.label.match(/\d+:\d+/)[0]}.` : page.label;
      return `<div class="stop"><b>${stops[page.day]}</b><span class="${page.mark?'active':'warning'}">${page.mark?t.verifiedTag:t.revise}</span><p lang="en">${text}</p></div>`;
    }).join('')}
    ${has(state,'verified')?`<p>${t.pier}</p>`:''}
    <small>${t.fiction}</small></details>`;
}
function journal() {
  const list=state.journal.map((item,i)=>`<section class="panel">
    <div class="row"><b>${dayLabel(item.day)} · ${item.title}</b><button class="text-button" data-do="rewind" data-id="${i}">${t.back}</button></div>
    <p>${item.label}</p><p>${item.effect}</p>${changeText(item.cost)}</section>`).reverse().join('');
  modal(t.journal,guide()+list || `<p>${t.empty}</p>`);
}
function review() {
  const tags=['baseline','route14','audit','verified','route32','rhythm','test','ticket','sent','review','route90'];
  const next=tags.findIndex(tag=>!has(state,tag));
  modal(t.review,`${guide()}<p>${next===-1?t.complete:t.practice+t.checks[next]}</p>
    <div class="journey-list">${tags.map((tag,i)=>`<span>${t.checks[i]}</span><b class="${has(state,tag)?'active':''}">${has(state,tag)?t.done:t.todo}</b>`).join('')}</div><h3>${t.tomorrow}</h3><p>${t.activity}</p>`);
}
function journey() {
  const day=current(state)?.day || 90;
  modal(t.journey,`<p>${dayLabel(day)} / 90. ${t.schedule}</p>
    <div class="journey-list">${chapters.map((name,i)=>{
      const list=days.filter(d=>d.chapter===i);
      const active=current(state)?.chapter===i;
      return `<b class="${active?'active':''}">${chapter(i)} · ${name}</b><span>${active?t.active:day>list.at(-1).day || !current(state)?t.passed:dayLabel(list[0].day)}</span>`;
    }).join('')}</div><h3>${t.goal}</h3><p>${t.subtitle}</p>`);
}
function rewind(n) {
  state=replay({moves:snapshot(state).moves.slice(0,n)});
  dialog.close();save();render();
}
function commit(pick) {
  if (!play(state,pick)) return;
  chime(state.journal.at(-1).cost[2]>=5?[523,659,784]:[440,520]);
  save();render();
}
function handle(cmd,id) {
  if (cmd!=='sound' && cmd!=='pick' && cmd!=='pet') chime();
  switch(cmd) {
    case 'pick': commit(id); break;
    case 'tile': {
      if (id>=2) {commit([state.draft[0],id]);break;}
      state.draft=[id];save();$('.actions').innerHTML=sentence();
      $(`[data-do="tile"][data-id="${id}"]`).focus({preventScroll:true});break;
    }
    case 'clear': state.draft=[];save();render();break;
    case 'undo': rewind(state.journal.length-1);break;
    case 'next': advance(state);save();render();break;
    case 'sound': sound=!sound;soundIcon();save();chime([440,660]);break;
    case 'close': dialog.close();break;
    case 'menu': modal(t.menu,action('help',t.help,true)+action('journey',t.journey)+action('language',lang==='en'?'简体中文':'English')+action('about',t.about)+action('reset',t.reset));break;
    case 'language': {
      const url=new URL(location.href);
      url.searchParams.set('lang',lang==='en'?'zh-CN':'en');location.assign(url);break;
    }
    case 'help': modal(t.help,`<p>${t.subtitle}</p><p>${t.how}</p><h3>${t.controls}</h3><p>${t.keys}</p>`);break;
    case 'journal': journal();break;
    case 'journey': journey();break;
    case 'review': review();break;
    case 'about': modal(t.about,`<p>${t.credits}</p>`);break;
    case 'board': modal(t.notice,`<p>${current(state).board.replaceAll('\n','<br>')}</p>`);break;
    case 'status': modal(t.status,`<div class="summary">${stats.map(([pic,name],i)=>`<span>${icon(pic)} ${name} ${state.values[i]}</span>`).join('')}</div><p>${t.meters}</p><p>${t.keeper}</p>`);break;
    case 'reset': modal(t.sure,`<p>${t.erase}</p><div class="row">${action('close',t.cancel)}${action('confirm',t.reset,true)}</div>`);break;
    case 'rewind': modal(t.return.replace('{n}',state.journal[id].day),`<p>${t.replace.replace('{name}',state.journal[id].title)}</p><div class="row">${action('journal',t.cancel)}<button class="action primary" data-do="confirm" data-id="${id}">${t.confirm}</button></div>`);break;
    case 'confirm': rewind(id || 0);break;
    case 'pet': {
      chime([784,988]);$('.cat').classList.remove('play');void $('.cat').offsetWidth;$('.cat').classList.add('play');break;
    }
  }
}
document.addEventListener('click',event=>{
  const button=event.target.closest('button[data-do]');
  if (button && !button.disabled) handle(button.dataset.do,Number(button.dataset.id));
  if (event.target===dialog) {
    const rect=dialog.getBoundingClientRect();
    if (event.clientX<rect.left || event.clientX>rect.right || event.clientY<rect.top || event.clientY>rect.bottom) dialog.close();
  }
});
document.addEventListener('keydown',event=>{
  if (dialog.open || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
  if (/^[1-4]$/.test(event.key)) {
    document.querySelectorAll('.choice, .words button')[Number(event.key)-1]?.click();
  }
  if (event.key==='Enter' && !event.target.closest('button')) $('[data-do="next"]')?.click();
});
render(false);
if (problem) savedLabel(); else save();
