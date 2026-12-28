// Copied into editable projects. Only the browser imports Three.js.
import {resolveContact} from '../project/production/space.mjs';
export {resolveContact};

export function spatialControl(canvas,build) {
  const ctx=createScene(canvas),{scene,renderer,ray,render}=ctx;
  renderer.setPixelRatio(1);
  scene.background=new THREE.Color(0x10243c);
  scene.add(new THREE.HemisphereLight(0xfff7ec,0x8db8df,1.9));
  const light=new THREE.DirectionalLight(0xffeed4,2.7);
  light.position.set(4,9,3);scene.add(light);
  const bodies=[],keys=new Set(),ground=new THREE.Plane(new THREE.Vector3(0,1,0),0);
  function ball(x,y,z,r,color,mass=1){
    const mesh=new THREE.Mesh(new THREE.SphereGeometry(r,20,14),new THREE.MeshStandardMaterial({color}));
    scene.add(mesh);mesh.position.set(x,y,z);
    const body={mesh,p:mesh.position,v:new THREE.Vector3(),r,inv:mass?1/mass:0,bounce:.62};
    bodies.push(body);
    return body;
  }
  const world=build({...ctx,ball,bodies,keys,THREE});
  const h=1/120;
  function tick(){
    world.step?.(h);
    for(const a of bodies)if(a.inv){
      a.v.y-=(world.gravity??9.81)*h;
      a.v.multiplyScalar(Math.exp(-(world.drag??.35)*h));
      a.p.addScaledVector(a.v,h);
      const floor=world.floor??0;
      if(a.p.y<floor+a.r){
        a.p.y=floor+a.r;
        if(a.v.y<0)a.v.y=a.v.y<-.25?-a.v.y*a.bounce:0;
      }
    }
    for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){
      const a=bodies[i],b=bodies[j],speed=resolveContact(a,b);
      if(speed>0)world.hit?.(a,b,speed);
    }
    world.after?.(h);
  }
  function pointer(e){
    if(e.type==='pointerdown'&&e.isTrusted)canvas.setPointerCapture(e.pointerId);
    if(e.type==='pointermove'&&!canvas.hasPointerCapture(e.pointerId))return;
    const r=ray(e);
    world.pointer?.(e.type,r.ray.intersectPlane(ground,new THREE.Vector3()),r,e);
  }
  for(const t of ['pointerdown','pointermove','pointerup','pointercancel'])canvas.addEventListener(t,pointer);
  window.addEventListener('keydown',e=>{keys.add(e.code);if(!e.repeat)world.key?.(e.code)});
  window.addEventListener('keyup',e=>keys.delete(e.code));
  window.addEventListener('blur',()=>keys.clear());
  let last=performance.now(),balance=0;
  function frame(now){
    requestAnimationFrame(frame);
    if(now-last<1000/(world.fps??32))return;
    balance+=Math.min(.15,(now-last)/1000);last=now;
    while(balance>=h){tick();balance-=h}
    world.draw?.();
    // Bounded observations for exploratory input replay, never a pass signal.
    canvas.dataset.motion=bodies.slice(0,4).map(({p})=>p.toArray().map(n=>n.toFixed(1)).join(',')).join(' | ');
    render();
  }
  requestAnimationFrame(frame);
  return world;
}

export function controlSource(tools=[]){
  const contact=tools.includes('dynamics')?"import {resolveContact} from './ga-tools/space.mjs';":resolveContact.toString();
  return "import {THREE,createScene} from './ga-scene.mjs';\n"+contact+'\nexport '+spatialControl.toString()+'\n';
}
export const runtimeSource=controlSource();

export function spatialScene(zh,tools=[]) {
  return `<!doctype html><html lang="${zh?'zh-CN':'en'}">
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${zh?'试验场':'Playground'}</title>
<style>
body{margin:0;background:#10243c;color:#fff;font:16px system-ui}
canvas{display:block;width:100%;height:100dvh;touch-action:none}
header,footer{position:fixed;left:5%;right:5%;pointer-events:none}
header{top:6%;font-size:22px;font-weight:700}footer{bottom:7%}
button{float:right;pointer-events:auto;background:#cfefde;border:0;padding:13px 22px;border-radius:24px}
</style>
<canvas id="arena"></canvas>
<header><button id="reset">${zh?'重来':'Reset'}</button><output></output></header>
<footer>${zh?'点地面发力，把金球撞出圆环':'Tap the ground to knock the gold ball out of the circle'}</footer>
<script type="module">
import {spatialControl} from './physics.mjs';
${tools.length?"import * as kit from './ga-tools/index.mjs';":"const kit={};"}
const status=document.querySelector('output');
spatialControl(document.querySelector('canvas'),({THREE,scene,camera,ball})=>{
  camera.position.set(0,11,10);
  camera.lookAt(0,0,0);
  scene.add(new THREE.GridHelper(32,32,0x447a8e,0x22405b));
  const ring=new THREE.Mesh(new THREE.RingGeometry(2.1,2.16,72),new THREE.MeshBasicMaterial({color:0xffba57}));
  ring.rotation.x=-Math.PI/2;ring.position.y=.02;scene.add(ring);
  const player=ball(0,.5,3,.5,0x4deed4);
  const target=ball(0,.6,0,.6,0xffae39,1.4);
  const touch=kit.handheld?.steering(document.querySelector('canvas'),(x,y)=>{
    if(x||y)player.v.set(x*12,0,y*12);
  });
  const look=kit.atelier?.paintProps([player.mesh],'#4deed4',kit.palette[0].color);
  if(kit.weather)scene.fog=new THREE.FogExp2(scene.background,.01+.018*kit.light.rain);
  const voices=kit.soundscape?.voicePool(8);
  let audio;
  function impact(speed){
    if(!audio||speed<.2)return;
    const tone=audio.createOscillator(),g=audio.createGain();
    tone.frequency.value=130+Math.min(400,speed*12);
    g.gain.setValueAtTime(.04,audio.currentTime);
    g.gain.exponentialRampToValueAtTime(.0001,audio.currentTime+.08);
    tone.connect(g).connect(audio.destination);tone.start();tone.stop(audio.currentTime+.09);
    voices.track(tone,'impact');
  }
  function reset(){
    touch?.cancel();voices?.cancel('impact');
    player.p.set(0,.5,3);target.p.set(0,.6,0);
    for(const b of [player,target])b.v.set(0,0,0);
    status.textContent='${zh?'准备':'Ready'}';
  }
  document.querySelector('#reset').onclick=reset;reset();
  return {
    drag:1.5,fps:kit.mobile?.fps,
    pointer(type,point){
      if(type!=='pointerdown'||!point)return;
      if(voices&&window.AudioContext){audio??=new AudioContext();audio.resume();}
      player.v.copy(point).sub(player.p).setY(0).multiplyScalar(4).clampLength(0,18);
      status.textContent='${zh?'滑行':'Sliding'}';
    },
    hit(a,b,speed){impact(speed);status.textContent='${zh?'碰撞':'Contact'} · '+speed.toFixed(1)},
    after(){if(Math.hypot(target.p.x,target.p.z)>2.1)status.textContent='${zh?'出圈':'Out'}'}
  };
});
</script></html>`;
}
