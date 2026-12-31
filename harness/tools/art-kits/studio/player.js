import {render,turntable} from './stage.js';
import {items} from './selected.js';

const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const capture=new URLSearchParams(location.search).has('ga-frame');
const players=[];
let stage;
for(const el of document.querySelectorAll('[data-ga-studio]')){
  const item=items.find(i=>i.id===el.dataset.gaStudio);
  if(!item)continue;
  if(item.samples){
    const {wav}=await import('./sound.js');
    const url=URL.createObjectURL(new Blob([wav(item.samples())],{type:'audio/wav'}));
    const audio=el.tagName==='AUDIO'?el:new Audio();
    audio.src=url;
    if(audio!==el)el.addEventListener('click',()=>{audio.currentTime=0;audio.play();});
    window.addEventListener('pagehide',e=>{if(!e.persisted)URL.revokeObjectURL(url);});
  }else{
    if(item.build&&!stage)stage=turntable(await import('../assets/three/three.module.js'),{retain:true});
    el.width=el.height=512;
    const p={el,item,start:performance.now(),once:el.hasAttribute('data-ga-once')};
    el.addEventListener('ga-play',()=>{p.start=performance.now();p.finished=false;});
    players.push(p);
    if(p.once&&!capture)p.finished=true;
    else render(el,item,.92,stage);
  }
  el.dataset.ready='true';
}
function loop(now){
  for(const p of players){
    if(p.finished||!p.el.isConnected||!p.el.getClientRects().length)continue;
    const t=(now-p.start)/1000;
    if(p.once&&t>=2.4){
      p.el.getContext('2d').clearRect(0,0,512,512);p.finished=true;
    }else if(!reduced.matches||p.once)render(p.el,p.item,reduced.matches ? .92 : t%(p.item.period??2.4),stage);
  }
  requestAnimationFrame(loop);
}
if(players.length&&!capture)requestAnimationFrame(loop);
window.addEventListener('pagehide',e=>{if(!e.persisted)stage?.dispose();});
