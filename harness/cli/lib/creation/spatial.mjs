// Copied into editable projects. Only the browser imports Three.js.
// Spherical contacts with restitution and normal impulse (mass zero is fixed).
export function resolveContact(a,b) {
  const nx=b.p.x-a.p.x,ny=b.p.y-a.p.y,nz=b.p.z-a.p.z;
  const d=Math.hypot(nx,ny,nz),depth=a.r+b.r-d,inv=a.inv+b.inv;
  if(depth<=0||!inv)return;
  const x=d?nx/d:1,y=d?ny/d:0,z=d?nz/d:0;
  const speed=(a.v.x-b.v.x)*x+(a.v.y-b.v.y)*y+(a.v.z-b.v.z)*z;
  const impulse=Math.max(0,speed)*(1+Math.min(a.bounce,b.bounce));
  for(const body of [a,b]){
    const w=(body===a?-1:1)*body.inv/inv;
    body.p.x+=depth*w*x;body.p.y+=depth*w*y;body.p.z+=depth*w*z;
    body.v.x+=impulse*w*x;body.v.y+=impulse*w*y;body.v.z+=impulse*w*z;
  }
  return Math.max(0,speed);
}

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
    if(e.type==='pointerdown')canvas.setPointerCapture(e.pointerId);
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
    if(now-last<1000/32)return;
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

export const runtimeSource="import {THREE,createScene} from './ga-scene.mjs';\n"+resolveContact.toString()+'\nexport '+spatialControl.toString()+'\n';

export function spatialScene(zh) {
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
const status=document.querySelector('output');
spatialControl(document.querySelector('canvas'),({THREE,scene,camera,ball})=>{
  camera.position.set(0,11,10);
  camera.lookAt(0,0,0);
  scene.add(new THREE.GridHelper(32,32,0x447a8e,0x22405b));
  const ring=new THREE.Mesh(new THREE.RingGeometry(2.1,2.16,72),new THREE.MeshBasicMaterial({color:0xffba57}));
  ring.rotation.x=-Math.PI/2;ring.position.y=.02;scene.add(ring);
  const player=ball(0,.5,3,.5,0x4deed4);
  const target=ball(0,.6,0,.6,0xffae39,1.4);
  function reset(){
    player.p.set(0,.5,3);target.p.set(0,.6,0);
    for(const b of [player,target])b.v.set(0,0,0);
    status.textContent='${zh?'准备':'Ready'}';
  }
  document.querySelector('#reset').onclick=reset;reset();
  return {
    drag:1.5,
    pointer(type,point){
      if(type!=='pointerdown'||!point)return;
      player.v.copy(point).sub(player.p).setY(0).multiplyScalar(4).clampLength(0,18);
      status.textContent='${zh?'滑行':'Sliding'}';
    },
    hit(a,b,speed){status.textContent='${zh?'碰撞':'Contact'} · '+speed.toFixed(1)},
    after(){if(Math.hypot(target.p.x,target.p.z)>2.1)status.textContent='${zh?'出圈':'Out'}'}
  };
});
</script></html>`;
}
