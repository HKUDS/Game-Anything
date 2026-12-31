import {groups,items} from '../library.js';
import {render,turntable} from '../stage.js';
import {wav,speakLocal} from '../sound.js';

const $=s=>document.querySelector(s),canvas=$('#preview'),tiles=$('.tiles');
const dark=a=>['effects','feedback','nature'].includes(a.group);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let active,stage,angle=0,start=0,elapsed=0,paused=reduced.matches,audio,url,pcm,drag;
const buttons=new Map(),cache=new Map();
function waveform(cv,data,p){
  const c=cv.getContext('2d'),w=cv.width;
  c.clearRect(0,0,w,w);
  for(let i=0;i<96;i++){
    let amp=0;
    for(let j=Math.floor(i*data.length/96);j<(i+1)*data.length/96;j++)amp=Math.max(amp,Math.abs(data[j]));
    const h=w*(.014+.64*amp);
    c.fillStyle=i/96<p?'#d37f27':'#195950';
    c.fillRect(.08*w+i*w*.00875,(w-h)/2,w*.0056,h);
  }
}
function paint(cv,a,t,yaw=0){
  if(a.samples)return waveform(cv,a===active?pcm:a.samples(),t/a.duration);
  render(cv,a,t,stage,yaw);
}
function list(data){
  tiles.replaceChildren();
  if(!data.length)tiles.textContent='没有匹配的素材';
  for(const a of data){
    const b=document.createElement('button');
    let cv=cache.get(a);
    if(!cv){
      cv=document.createElement('canvas');cv.width=cv.height=224;
      if(dark(a))cv.className='dark';
      paint(cv,a,a.id==='sun-jewel' ? .2 : .88);cache.set(a,cv);
    }
    b.append(cv,a.name);b.setAttribute('aria-pressed',a===active);b.onclick=()=>choose(a);
    tiles.append(b);
  }
}
function labels(){
  $('#pause').textContent=active.samples?(audio.paused?'试听':'暂停'):(paused?'播放':'暂停');
}
function choose(a){
  $('#dialogue').hidden=a.id!=='voice';
  if(audio){audio.pause();URL.revokeObjectURL(url);audio=null;}
  const change=active?.group!==a.group;
  active=a;angle=0;elapsed=reduced.matches ? .88 : 0;start=performance.now()-elapsed*1000;paused=reduced.matches;
  if(a.samples){
    pcm=a.samples();url=URL.createObjectURL(new Blob([wav(pcm)],{type:'audio/wav'}));
    audio=new Audio(url);audio.loop=!!a.loop;audio.onplay=audio.onpause=audio.onended=labels;
  }
  history.replaceState(null,'','#'+a.id);
  for(const [k,b] of buttons)b.setAttribute('aria-pressed',k===a.group);
  $('#stage').className=dark(a)?'dark':a.build||a.samples?'mint':'';
  $('#type').textContent=a.build?'3D':a.samples?'WAV':a.group==='camera'?'2.5D':'2D';
  $('h1').textContent=a.name;$('#id').textContent=a.id;
  $('#sheet').hidden=!!audio;$('#save').textContent=audio?'导出 WAV':'导出 PNG';
  $('#hint').textContent=audio?'点击试听，声音在本机合成。':a.build?'左右拖动旋转模型，按当前角度导出。':a.group==='camera'?'热气球演示镜头运动。接入游戏可直接使用镜头函数。':'支持透明底导出，序列图为 4 列 × 3 行。';
  canvas.style.cursor=a.build?'grab':'pointer';
  labels();
  if(!$('input[type=search]').value){
    $('h2').textContent=groups[a.group];
    if(change||!tiles.children.length){list(items.filter(x=>x.group===a.group));tiles.scrollTop=0;}
  }
  for(const b of tiles.children)b.setAttribute('aria-pressed',b.firstChild===cache.get(a));
  paint(canvas,a,elapsed);
}
function loop(now){
  if(audio)waveform(canvas,pcm,audio.currentTime/audio.duration);
  else if(!paused&&!drag){
    elapsed=Math.max(0,(now-start)/1000)%(active.period??2.4);
    paint(canvas,active,elapsed,angle);
  }
  requestAnimationFrame(loop);
}
$('#read').onclick=()=>{
  const spoken=speakLocal($('#line').value);
  $('#hint').textContent=spoken?'台词由本机朗读。WAV 导出仅包含角色招呼声。':'检查台词和系统中文语音包，或使用 ga art make 的 voice 命令生成配音。';
};
$('#pause').onclick=()=>{
  if(audio)return audio.paused?audio.play():audio.pause();
  paused=!paused;start=performance.now()-elapsed*1000;labels();
};
$('#again').onclick=()=>{
  if(audio){audio.currentTime=0;return audio.play();}
  paused=false;start=performance.now();labels();
};
canvas.onpointerdown=e=>{
  if(!active.build)return $('#again').click();
  drag={x:e.clientX,angle};canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove=e=>{
  if(drag){angle=drag.angle+(e.clientX-drag.x)*.015;paint(canvas,active,elapsed,angle);}
};
canvas.onlostpointercapture=()=>{drag=null;start=performance.now()-elapsed*1000;};
function download(href,name){
  const a=document.createElement('a');a.download=name;a.href=href;a.click();
}
$('#save').onclick=()=>download(audio?url:canvas.toDataURL(),active.id+(audio?'.wav':'.png'));
$('#sheet').onclick=()=>{
  const sheet=document.createElement('canvas'),frame=document.createElement('canvas');
  frame.width=frame.height=384;sheet.width=1536;sheet.height=1152;
  for(let i=0;i<12;i++){
    paint(frame,active,(i+.5)*(active.period??2.4)/12,angle);
    sheet.getContext('2d').drawImage(frame,i%4*384,Math.floor(i/4)*384);
  }
  download(sheet.toDataURL(),active.id+'-4x3.png');
};
$('#copy').onclick=async()=>{
  const code=active.loop?'<audio controls loop data-ga-studio="'+active.id+'"></audio>':audio?'<button data-ga-studio="'+active.id+'">播放</button>':'<canvas data-ga-studio="'+active.id+'" width="512" height="512"></canvas>';
  try{await navigator.clipboard.writeText(code);$('#hint').textContent='已复制。粘贴到 game/index.html 后执行 ga art assemble <dir>。';}
  catch{$('#hint').textContent=code;}
};
$('input[type=search]').oninput=e=>{
  const q=e.target.value.trim().toLowerCase();
  $('h2').textContent=q?'搜索结果':groups[active.group];
  list(items.filter(a=>q?[a.name,a.id,groups[a.group]].join(' ').includes(q):a.group===active.group));
};
async function init(){
  try{stage=turntable(await import('../../../../../modes/guided/starters/3d/game/assets/three/three.module.js'));}
  catch{items.splice(0,items.length,...items.filter(a=>!a.build));$('header span').textContent='WebGL 不可用 · 轻量模式';}
  for(const [k,label] of Object.entries(groups)){
    const all=items.filter(a=>a.group===k);
    if(!all.length)continue;
    const b=document.createElement('button'),count=document.createElement('small');
    count.textContent=all.length;b.append(label,count);
    b.onclick=()=>{$('input[type=search]').value='';tiles.replaceChildren();choose(all[0]);};
    buttons.set(k,b);$('nav').append(b);
  }
  const fromHash=()=>{
    $('input[type=search]').value='';
    tiles.replaceChildren();
    choose(items.find(a=>a.id===location.hash.slice(1))??items[0]);
    if(innerWidth<=930)buttons.get(active.group).scrollIntoView({inline:'center',block:'nearest'});
  };
  window.addEventListener('hashchange',fromHash);
  fromHash();
  requestAnimationFrame(loop);
}
init().catch(e=>{$('h1').textContent='预览加载失败';$('#hint').textContent=e.message;});
