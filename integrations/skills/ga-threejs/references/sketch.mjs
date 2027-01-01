import * as T from './part-three/three.module.js';
import {studio} from './details.mjs';
import {composer} from './compose.mjs';
import {direct} from './direction.mjs';

const THREE=T;
const canvas=document.querySelector('canvas');
const kit=studio(T,canvas);
const art=direct(T,kit);
const production=composer(T,kit,art,canvas);
// Optional type hierarchy. Text stays outside the canvas and never captures input.
art.compose=options=>{
  const stage=production.compose(options);
  const header=document.querySelector('[data-legend]');
  if(header){
    header.dataset.light=options?.style?.light??'dusk';
    header.dataset.type=options?.lettering==='print'?'print':'plain';
    header.querySelector('strong').textContent=options?.title??'';
    header.querySelector('small').textContent=options?.controls??'';
  }
  return stage;
};
window.__gaInspectArt=production.inspect;
// Both families of drawing operations work as local functions.
const {actor,land,bud,lathe,burst}=art;
const {scene,camera,finish,joint,solid,casing,oval,panel,seam,link,batch,sight,view}=kit;
const state=window.gameState={outcome:'playing'};
// Authors may replace the default narrator when they supply a custom HUD.
let say=text=>{
  // A custom HTML shell can replace the original legend while keeping the sketch.
  let output=document.querySelector('output');
  if(!output){
    output=document.body.appendChild(document.createElement('output'));
    output.setAttribute('aria-live','polite');
    Object.assign(output.style,{position:'fixed',top:'5%',left:'5%',width:'90%',textAlign:'center',pointerEvents:'none'});
  }
  output.textContent=text;
};

// Author sketch
/* INSERT */

if(typeof press!=='function')throw Error('Define press(x,y,key) in game/sketch.mjs');
// Pointer and keyboard share the same action. x and y run from -1 to 1, positive down.
canvas.onpointerdown=e=>{
  const r=canvas.getBoundingClientRect();
  production.press();
  press(2*(e.clientX-r.left)/r.width-1,2*(e.clientY-r.top)/r.height-1,'Pointer');
};
window.onkeydown=e=>{
  if(e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.code.startsWith('Arrow')||e.code==='Space')e.preventDefault();
  production.press();
  press(Number(e.code==='ArrowRight')-Number(e.code==='ArrowLeft'),
        Number(e.code==='ArrowDown')-Number(e.code==='ArrowUp'),e.code);
};
let previous,elapsed=0;
// A slow WebGL frame must not stall the moving target. During a long paint
// let the HUD present input and motion against the last projected board.
function present(now){
  if(!art.betweenViews||now-previous<=100){requestAnimationFrame(draw);return}
  const until=now+120;
  function overlay(at){
    art.betweenViews(at);
    requestAnimationFrame(at<until?overlay:draw);
  }
  overlay(now);
}
function draw(now){
  const dt=Math.max(0,Math.min(.1,(now-(previous??now))/1000));
  previous=now;elapsed+=dt;
  art.beforeView?.(now);
  art.tick(elapsed,dt,state.outcome);
  if(typeof frame==='function')frame(elapsed,dt);
  production.tick(elapsed,dt,state.outcome);
  const shot=production.camera();
  // A tall frame otherwise cuts the floor at the camera's near plane.
  const aspect=canvas.clientHeight/Math.max(1,canvas.clientWidth);
  const wide=Math.max(1,art.frameWidth/6);
  if(art.shot){
    const {yaw,elevation,width,aim}=art.shot;
    view(yaw,elevation,width,true,aim);
  }else if(shot)view(...shot,true);
  else view(art.yaw??.32,Math.max(.22,Math.atan(.21*aspect*wide)),art.frameWidth);
  art.afterView?.();
  // Under sustained GPU backpressure a new WebGL submission every paint
  // can queue behind the last one and block input. Give a slow paint one
  // presentation slot to drain. Keep the simulation clock and full detail.
  if(dt>1/15)requestAnimationFrame(present);
  else requestAnimationFrame(draw);
}
draw(performance.now());
