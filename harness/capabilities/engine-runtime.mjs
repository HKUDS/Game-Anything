// Generated next to the selected browser tools. Never publish private object references.
import * as kit from './index.mjs';
const report={frames:0,casts:[],gates:[],shots:0,weather:0,restored:0,errors:[]};
const enabled=new Set(config.tools);
const fail=(tool,error)=>{
  enabled.delete(tool);
  report.errors.push({tool,message:String(error.message??error)});
};
const state=new WeakMap(),painted=new WeakSet();
const motion=matchMedia('(prefers-reduced-motion: reduce)');
let start,skip=false;
const restart=()=>{start=performance.now();skip=false;};
addEventListener('pointerdown',()=>{skip=true;},{passive:true});
addEventListener('keydown',e=>{
  if(!e.repeat)skip=true;
});
addEventListener('ga:gameplay',e=>{if(e.detail?.event==='reset')restart();});
Object.defineProperty(document.documentElement,'gaEngine',{configurable:true,get:()=>structuredClone(report)});

function paint(T,actor){
  const root=actor.root??actor;
  if(!root?.isObject3D||painted.has(root))return;
  painted.add(root);
  const identity=kit.atelier.inspectCast(root);
  const colors=new Map(),color=new T.Color();
  function add(c,vertices){
    const chroma=Math.max(c.r,c.g,c.b)-Math.min(c.r,c.g,c.b);
    if(chroma<.15)return;
    const key='#'+c.getHexString();
    if(config.protectedPaint.includes(key))return;
    const entry=colors.get(key)??{from:key,vertices,score:0};
    entry.score+=chroma;
    colors.set(key,entry);
  }
  root.traverse(node=>{
    if(!node.isMesh)return;
    const attr=node.geometry.attributes.color;
    if(attr)for(let i=0;i<attr.count;i++)add(color.fromBufferAttribute(attr,i),true);
    else for(const mat of [].concat(node.material))if(mat.color)add(mat.color,false);
  });
  const source=config.accents.map(key=>colors.get(key)).find(Boolean)??[...colors.values()].sort((a,b)=>b.score-a.score)[0];
  if(!source)throw Error('No distinct actor accent');
  const to=kit.palette.find(p=>p.color.toLowerCase()!==source.from)?.color;
  if(!to)throw Error('Palette has no alternative');
  const {from}=source;
  const look=source.vertices?kit.atelier.applyLook(T,root,identity,[{from,to}]):kit.atelier.paintProps([root],from,to);
  report.casts.push({from,to,meshes:Object.keys(identity).length,changed:look.vertices??look.changed});
}

// The timeline supplies a camera-local dolly over the game's live tracking pose.
// Restore it before the host projects UI markers or runs hit testing.
function direct(T,camera,now){
  if(skip||motion.matches)return;
  start??=now;
  const elapsed=(now-start)/1000;
  let track=state.get(camera);
  if(!track){
    const proxy=camera.clone(false);
    const shots=config.shots.map(({duration,camera:[a,b]})=>({
      duration,from:[0,0,0],to:[Math.tanh((b[0]-a[0])/100),Math.tanh((a[1]-b[1])/100),-1],
      aim:[0,0,-5],fov:50
    }));
    const timeline=kit.director.sequence(proxy,shots,{lock:()=>()=>{},caption(){},pose(){}});
    timeline.play();
    track={proxy,timeline};state.set(camera,track);
  }
  if(elapsed>=track.timeline.duration||!track.timeline.seek(elapsed))return;
  const phase=-track.proxy.position.z;
  const amount=Math.sin(Math.PI*phase);
  if(amount<.001)return;
  const unit=amount*camera.near;
  camera.translateX(track.proxy.position.x*unit*.35);
  camera.translateY(track.proxy.position.y*unit*.35);
  camera.translateZ(-unit*.6);
  camera.fov*=1-.06*amount;
  camera.updateProjectionMatrix();
  report.shots++;report.fov=camera.fov;
}

export function draw(T,renderer,scene,camera,actor){
  if(enabled.has('atelier')&&actor)try{paint(T,actor);}catch(e){fail('atelier',e);}
  const fog=scene.fog,light=kit.light;
  const exposure=renderer.toneMappingExposure,density=fog?.density,far=fog?.far;
  const {x,y,z}=camera.position,fov=camera.fov;
  try{
    if(enabled.has('weather')){
      renderer.toneMappingExposure=light.exposure;
      if(fog?.isFogExp2)fog.density=density*(1+light.rain*.45);
      if(fog?.isFog)fog.far=fog.near+(far-fog.near)/(1+light.rain*.45);
      report.fog??=[density??far,fog?.density??fog?.far];
      report.weather++;
    }
    if(enabled.has('director'))try{direct(T,camera,performance.now());}catch(e){fail('director',e);}
    report.frames++;
    return renderer.render(scene,camera);
  }finally{
    if(fog?.isFogExp2)fog.density=density;
    if(fog?.isFog)fog.far=far;
    renderer.toneMappingExposure=exposure;
    if(camera.fov!==fov||camera.position.x!==x||camera.position.y!==y||camera.position.z!==z){
      camera.fov=fov;camera.position.set(x,y,z);camera.updateProjectionMatrix();camera.updateMatrixWorld();
    }
    report.restored++;
  }
}

export function cross(sample,time,end,center,x,y,width,height,fallback){
  if(!enabled.has('dynamics'))return fallback();
  try{
    if(!(time>0)||center.x!==x||center.y!==y)throw Error('Target moved outside the recognized plane');
    const origin=sample(0),mid=sample(time/2),velocity={},acceleration={};
    if(Math.abs(end.z-center.z)>1e-6||Math.abs(mid.z-(origin.z+end.z)/2)>1e-6)
      throw Error('Unsupported depth curve');
    for(const k of ['x','y','z']){
      acceleration[k]=k==='z'?0:4*(origin[k]+end[k]-2*mid[k])/(time*time);
      velocity[k]=(end[k]-origin[k])/time-acceleration[k]*time/2;
    }
    const gate={center,right:{x:1,y:0,z:0},up:{x:0,y:1,z:0},width,height};
    const hit=kit.dynamics.crossing({origin,velocity,acceleration},gate,0,time+1e-8);
    // Preserve strict gameplay thresholds when fitting the sampled trajectory
    // would turn a boundary miss into a hit through floating-point rounding.
    const edge=Math.min(Math.abs(Math.abs(end.x-x)-width/2),Math.abs(Math.abs(end.y-y)-height/2));
    const accepted=edge<1e-8?fallback():!!hit;
    report.gates.push({accepted,time:hit?.t??null,depth:center.z});
    if(report.gates.length>32)report.gates.shift();
    return accepted;
  }catch(e){fail('dynamics',e);return fallback();}
}


// One tick per fixed host step, even after a level reload or snapshot replacement.
const clocks=new WeakMap();
export function advance(R,world){
  if(!enabled.has('dynamics'))return world.step();
  const cfg=config.physics;
  if(!clocks.has(world)){
    let sim;
    try{sim=kit.dynamics.bindSpace(R,world,cfg);}
    catch(e){fail('dynamics',e);return world.step();}
    clocks.set(world,sim);
    report.worlds=(report.worlds??0)+1;
  }
  const sim=clocks.get(world);
  const {speed,radius}=cfg.impact;
  world.forEachActiveRigidBody(body=>{
    if(!body.isDynamic()||body.isCcdEnabled())return;
    const v=body.linvel(),rate=Math.hypot(v.x,v.y,v.z);
    if(rate>=speed&&rate*cfg.step>=radius){
      body.enableCcd(true);
      report.ccd=(report.ccd??0)+1;
    }
  });
  sim.tick(cfg.step);
  report.steps=(report.steps??0)+1;
}
