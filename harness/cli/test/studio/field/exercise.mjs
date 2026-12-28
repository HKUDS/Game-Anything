// Acceptance driver for an isolated build of the existing Relay 09 game.
const {strings,sequence,pointer,draw,advance,steer,show,getHeld,ping}=window.field;
const {T,cam,crew,r,budget,identity,look,inspectCast,applyLook}=window.stage;
const app=window.__GA__,canvas=document.querySelector('canvas');
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const fire=(type,id,x)=>canvas.dispatchEvent(new PointerEvent(type,{pointerId:id,pointerType:'touch',clientX:x,clientY:200,bubbles:true}));
const result={viewport:[innerWidth,innerHeight],events:[],vertices:look.vertices};
const english=innerWidth>500;
if(english)document.querySelector('#lang').click();
check(document.title===(english?'Relay 09 · Watch':'09 号中继站'),'locale rebundle');
check(look.vertices>0,'no paint');
const changed=JSON.stringify(inspectCast(crew.root));
let blocked=false;
try{applyLook(T,crew.root,identity,[]);}catch(e){blocked=e.message.includes('Changed actor');}
check(blocked,'paint conflict');
const ui=()=>strings.audit(document.querySelectorAll('h1,main p,button:not([hidden]),#task,#hint'));
result.menu=await ui();
app.reset(english?1:2);
const {audio,beacon,context}=window.soundField;
await context.resume();
const text=document.querySelector('#task').textContent;
const caption=document.createElement('div');
caption.style.cssText='position:fixed;bottom:8%;width:100%;text-align:center;color:white;background:#081221cc;padding:8px 0';
document.body.append(caption);
const state=show();
draw(state,0,false,.016);
const camera=cam.position.clone(),root=crew.root.position.clone();
const movie=sequence(cam,[
  {from:[-1,1.3,16],to:[1,1.6,16],aim:[0,1,18.4],fov:48,duration:1,line:document.title,pose:'work'},
  {from:[1,1.6,16],to:[1,2,15],aim:[0,1,18.4],fov:55,duration:1,line:text,pose:'react'}
],{
  lock(){document.querySelector('#pause').click();document.querySelector('main').hidden=true;
    return ()=>document.querySelector('#go').click();},
  caption:line=>{caption.textContent=line;caption.hidden=!line;},
  pose:(pose,age)=>crew.draw({x:root.x,y:0,z:root.z,heading:0},{state:pose||'idle',age:age*1000},{time:age,dt:.016,snap:true})
});
movie.play();
movie.advance(.5);
check(app.status()==='paused'&&cam.position.x===0,'camera/input lock');
r.render(window.stage.scene,cam);
await window.capture('performance',canvas);
movie.pause();movie.advance(1);
check(movie.time===.5,'paused drift');
movie.seek(1);check(caption.textContent===text&&caption.offsetHeight>0,'cut subtitle');
movie.stop();
check(cam.position.equals(camera)&&app.status()==='playing','skip release');
movie.play();movie.advance(2);
check(!movie.active&&app.status()==='playing','natural release');
const gl=r.getContext();
const perf=[];
for(const reduced of [false,true,true,false]){
  budget.quality(reduced);
  draw(state,0,false,.016);
  gl.readPixels(1,1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
  const calls=budget.stats.calls,start=performance.now();
  for(let i=0;i<6;i++)draw(state,i*.016,false,.016);
  gl.readPixels(1,1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
  perf.push({reduced,ms:(performance.now()-start)/6,reflectionCalls:budget.stats.calls-calls});
}
result.perf=perf;
check(perf[1].reflectionCalls<perf[0].reflectionCalls,'reflection budget');
check(gl.getError()===gl.NO_ERROR && r.info.programs.every(p=>p.diagnostics?.runnable!==false),'GL failure');
await window.capture('walk',canvas);
budget.quality(true);
const step=a=>app.step(a);
const docks=[[2.7,13],[-2.6,5],[2.6,-3.8]];
const codes=['••','━•','•━','•••','━••','•━•'];
const issues=[];
for(let leg=0;leg<3;leg++){
  const [x,z]=docks[leg];
  for(let i=0;i<100 && state.mode==='walk';i++){
    const dx=x-state.x,dz=z-state.z;
    step(Math.abs(dx)>Math.abs(dz)?dx<0?'left':'right':dz<0?'up':'down');
  }
  check(state.mode==='listen','missed dock');
  result.events.push('listen');
  if(!leg){step('send');check(state.miss===1,'invalid signal accepted');}
  const route=state.route[leg],lamp=route.lights.find(l=>l.code===route.signal);
  for(let i=0;i<30&&Math.abs(state.angle-lamp.angle)>2;i++)step(state.angle<lamp.angle?'right':'left');
  draw(state,state.time,false,.016);
  issues.push(...(await ui()).errors);
  if(!leg){
    const right=cam.getWorldDirection(new T.Vector3()).cross(cam.up).normalize();
    const move=sign=>beacon.move(cam.position.clone().addScaledVector(right,sign*6));
    move(-1);
    audio.listen(cam.position,cam.getWorldDirection(new T.Vector3()),cam.up);
    ping(true);
    await wait(120);
    const left=beacon.levels();move(1);ping(true);await wait(130);
    const rightLevels=beacon.levels();
    result.stereo=[left,rightLevels];
    check(left[0]>left[1] && rightLevels[1]>rightLevels[0],'spatial channels '+JSON.stringify(result.stereo));
    result.audio=[audio.rms('air'),audio.rms('signals')];
    audio.duck('air','voice',-18);await wait(140);
    result.duck=audio.rms('air');audio.duck('air','voice',0);
    check(result.duck<result.audio[0],'ambient duck');
  }
  step('send');check(state.mode==='reply','receive');
  for(const v of codes[route.signal])step(v==='•'?'short':'long');
  check(state.mode==='guide','reply failed');
  result.events.push('reply','guide');
  const center=innerWidth/2;
  fire('pointerdown',7,center);fire('pointermove',7,center+120);
  fire('pointerdown',9,center);fire('pointermove',9,center-120);
  check(pointer.owner===7&&getHeld()===1,'multi-contact takeover');
  fire('pointercancel',7,center);check(getHeld()===0,'stranded rudder');
  fire('pointerdown',8,center);
  for(let i=0;i<140 && state.mode==='guide';i++){
    const correction=-(state.drift+state.steer*3)/3.9;
    fire('pointermove',8,center+correction*Math.max(44,innerWidth*.1)+Math.sign(correction)*4);
    advance(.1,...steer());
    if(i===25){
      draw(state,state.time,false,.016);
      await window.capture('guide'+leg,canvas);
      issues.push(...(await ui()).errors);
    }
  }
  check(state.leg===leg+1,'navigation timeout');
}
draw(state,state.time,false,.016);
check(JSON.stringify(inspectCast(crew.root))===changed,'actor paint drift');
const sculpt=look.changed[0].split("/").slice(1).reduce((node,i)=>node.children[i],crew.root).geometry.attributes.position;
const oldX=sculpt.getX(0);sculpt.setX(0,oldX+.001);
let protectedSculpt=false;
try{look.restore();}catch(e){protectedSculpt=/Artist changes/.test(e.message);}
check(protectedSculpt&&sculpt.getX(0)!==oldX,"manual sculpt lost");
sculpt.setX(0,oldX);
look.restore();check(JSON.stringify(inspectCast(crew.root))===JSON.stringify(identity),'look rollback');
window.mist.restore();
result.locale=await ui();
result.locale.errors.push(...result.menu.errors,...issues);
Object.assign(result,{leg:state.leg,status:app.status(),miss:state.miss,quality:budget.stats,actorMeshes:Object.keys(identity).length});
await window.report(result);
