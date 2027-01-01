// Cargo is a visual choice independent of the scheduling rule and the actor body.
export function chooseCargo(plan={},shot={}){
 const choice=plan.cargo??'auto';
 if(!['auto','machine','basket','crate'].includes(choice))throw Error('cargo must be auto, machine, basket or crate');
 if(choice!=='auto')return choice;
 if(plan.token==='gear')return 'machine';
 if(['fruit','leaf','pearl','mote','bloom'].includes(plan.token))return 'basket';
 if(['crystal','star','flame'].includes(plan.token))return 'crate';
 if(['canopy','ridge','dunes'].includes(shot.scenery))return 'basket';
 if(['coast','lagoon','clouds','cosmos'].includes(shot.scenery))return 'crate';
 return 'machine';
}

// Tiny articulated lifeforms are rewards, not a second rule engine.
function organicMote({T,parent,plan={},scenery,resources,phase=0}){
 const root=new T.Group();root.name='organic-mote';parent.add(root);
 const water=['lagoon','coast'].includes(scenery),night=plan.light==='night';
 const tint=new T.Color(plan.accent??(water?0x76ddd2:0xcce49a)).lerp(new T.Color(0xf8f5c9),.27);
 const paint=(color,emission=0)=>{const m=new T.MeshStandardMaterial({color,roughness:.38,metalness:.02,emissive:color,emissiveIntensity:emission});resources.add(m);return m;};
 const skin=paint(tint,.2),light=paint(tint,night?1.2:.65),ink=paint(0x203341);
 const mesh=(g,m,parent=root)=>{resources.add(g);const o=new T.Mesh(g,m);o.castShadow=o.receiveShadow=false;parent.add(o);return o;};
 const body=mesh(new T.SphereGeometry(1,20,14),skin);body.name='mote-body';body.scale.set(.19,water?.16:.21,.15);
 const core=mesh(new T.SphereGeometry(.105,16,10),light);core.name='mote-light';core.position.set(0,-.015,.035);
 if(water){const crown=mesh(new T.SphereGeometry(1,20,12,0,Math.PI*2,0,Math.PI*.57),skin);crown.scale.set(.235,.17,.19);crown.position.y=.035;}
 for(const x of [-.067,.067]){
  const eye=mesh(new T.SphereGeometry(.023,10,8),ink);eye.position.set(x,.015,.151);
  const glint=mesh(new T.SphereGeometry(.007,7,5),paint(0xfffae2,.35));glint.position.set(x-.004,.022,.171);
 }
 const movers=[];
 if(water){
  for(let i=0;i<6;i++){
   const a=i*Math.PI/3,pivot=new T.Group();pivot.name='mote-tendril';pivot.position.set(Math.sin(a)*.12,-.09,Math.cos(a)*.085);root.add(pivot);
   const curve=new T.CatmullRomCurve3([new T.Vector3(),new T.Vector3(Math.sin(a)*.04,-.14,.025),new T.Vector3(Math.sin(a)*.025,-.29-(i%2)*.055,.07)]);
   mesh(new T.TubeGeometry(curve,10,.009,5,false),light,pivot);movers.push([pivot,a]);
  }
 }else{
  for(const side of [-1,1]){
   const hinge=new T.Group();hinge.name='mote-wing';hinge.position.set(side*.14,.035,-.025);root.add(hinge);
   const wing=mesh(new T.SphereGeometry(1,14,8),paint(tint.clone().lerp(new T.Color(0xffffff),.45),.15),hinge);wing.position.x=side*.11;wing.scale.set(.16,.065,.024);wing.rotation.z=side*.35;movers.push([hinge,side]);
   const curve=new T.CatmullRomCurve3([new T.Vector3(side*.06,.16,0),new T.Vector3(side*.1,.25,0),new T.Vector3(side*.14,.27,.01)]);
   mesh(new T.TubeGeometry(curve,8,.007,4,false),skin);
   const tip=mesh(new T.SphereGeometry(.016,8,6),light);tip.position.set(side*.14,.27,.01);
  }
 }
 const haloMaterial=new T.ShaderMaterial({uniforms:{tint:{value:tint},strength:{value:night?.3:.12}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
  vertexShader:'varying vec2 haloUv;void main(){haloUv=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'varying vec2 haloUv;uniform vec3 tint;uniform float strength;void main(){float glow=exp(-dot(haloUv,haloUv)*22.);gl_FragColor=vec4(tint,glow*strength);}'
 });resources.add(haloMaterial);
 const halo=mesh(new T.PlaneGeometry(.95,.95),haloMaterial);halo.name='mote-aura';halo.raycast=()=>{};
 const api={root,water,tick(t,dt,camera){
  const pulse=.97+.045*Math.sin(t*2.6+phase);body.scale.set(.19*pulse,(water?.16:.21)*pulse,.15*pulse);core.scale.setScalar(1+.08*Math.sin(t*3.1+phase));
  movers.forEach(([pivot,n])=>{if(water){pivot.rotation.x=.18*Math.sin(t*2.1+n+phase);pivot.rotation.z=.14*Math.cos(t*1.7+n+phase);}else pivot.rotation.z=n*(.3+.43*Math.sin(t*6.8+phase));});
  if(camera)halo.lookAt(camera.getWorldPosition(new T.Vector3()));
 }};
 Object.defineProperty(root.userData,'mote',{value:api,configurable:true});return api;
}

/** Five editable mechanical pedestals. Reads rule state; never settles input. */
export function buildBoard({T,kit,stage,plan={},shot}){
 if(shot)return spatialBoard({T,kit,stage,plan,shot});
 const resources=new Set(),roots=[],parts=[];let disposed=false,lastEvent=null;
 const mat=(color,metalness=.25,roughness=.4)=>{const m=new T.MeshStandardMaterial({color,metalness,roughness});resources.add(m);return m;};
 const bronze=mat(plan.trim??0xb88952,.65),dark=mat(0x263f49),ivory=mat(0xe6d8b4),danger=mat(0xb84032),glow=mat(plan.accent??0x62cfb5);
 const add=(parent,g,m,x=0,y=0,z=0)=>{resources.add(g);const o=new T.Mesh(g,m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;};
 function token(parent){
  if(plan.token==='mote'){const gem=new T.Group();parent.add(gem);gem.position.y=.61;Object.defineProperty(gem.userData,'mote',{value:organicMote({T,parent:gem,plan,scenery:{reef:'lagoon',harbor:'coast'}[plan.setting],resources})});return gem;}
  const color=mat(plan.token==='fruit'?0xe99637:(plan.accent??0x70cdb3),.25,.32);let shape;
  switch(plan.token){
   case 'leaf':shape=new T.SphereGeometry(.26,16,10);shape.scale(.65,1,.25);break;
   case 'gear':shape=new T.TorusGeometry(.17,.07,8,16);break;
   case 'star':{const s=new T.Shape();for(let j=0;j<10;j++){const a=j*Math.PI/5+Math.PI/2,r=j%2?.12:.27;const x=Math.cos(a)*r,y=Math.sin(a)*r;j?s.lineTo(x,y):s.moveTo(x,y);}s.closePath();shape=new T.ExtrudeGeometry(s,{depth:.09,bevelEnabled:true,bevelSize:.025,bevelThickness:.025,bevelSegments:2,steps:1});break;}
   case 'crystal':shape=new T.OctahedronGeometry(.26);break;
   case 'flame':shape=new T.ConeGeometry(.19,.48,7);break;
   default:shape=new T.SphereGeometry(.23,20,12);
  }
  const gem=add(parent,shape,color,0,.61,0);
  if(plan.token==='gear')for(let j=0;j<8;j++){const a=j*Math.PI/4;const tooth=add(gem,new T.BoxGeometry(.1,.12,.1),color,Math.sin(a)*.24,Math.cos(a)*.24);tooth.rotation.z=-a;}
  if(plan.token==='fruit'){
   gem.scale.set(1.08,.86,1.04);
   const leaf=add(gem,new T.SphereGeometry(1,12,8),mat(0x427d39,.05,.65),.12,.25,0);leaf.scale.set(.16,.065,.075);leaf.rotation.z=.45;
   for(const x of [-.1,.1]){const lobe=add(gem,new T.SphereGeometry(.17,16,10),color,x,.015,0);lobe.scale.y=1.12;}
  }
  if(plan.token==='fruit'||plan.token==='leaf')add(gem,new T.CylinderGeometry(.025,.035,.12,6),bronze,0,.25);
  return gem;
 }
 for(let i=0;i<5;i++){
  const root=new T.Group();root.name='slot'+i;root.position.set(-2.6+i*1.3,-1.64,2.05);kit.scene.add(root);stage.track(root.name,root);roots.push(root);
  const base=new T.Group();base.name='base-'+(plan.mode??'timing');root.add(base);
  if(plan.mode==='queue'){
   const natural=['grove','reef','dunes'].includes(plan.setting);
   const tray=mat(natural?0x957047:0x477587,natural?.05:.55,.55);
   if(natural){
    add(base,new T.CylinderGeometry(.43,.36,.22,12),tray,0,.11);
    for(let j=0;j<12;j++){const a=j*Math.PI/6;add(base,new T.CylinderGeometry(.018,.018,.3,5),bronze,Math.sin(a)*.42,.2,Math.cos(a)*.42);}
   }else{
    add(base,new T.BoxGeometry(.94,.14,.74),dark,0,.07);
    for(const x of [-.42,.42])add(base,new T.BoxGeometry(.07,.22,.8),tray,x,.18);
    for(let j=0;j<4;j++){const roller=add(base,new T.CylinderGeometry(.05,.05,.72,10),bronze,0,.18,(j-1.5)*.18);roller.rotation.z=Math.PI/2;}
   }
  }else if(plan.mode==='route'){
   const stone=mat(['reef','harbor'].includes(plan.setting)?0x597f8a:0x9caa7c,.05,.85);
   add(base,new T.CylinderGeometry(.46,.5,.22,7),stone,0,.11);
   for(let j=0;j<3;j++){const seam=add(base,new T.BoxGeometry(.25,.015,.025),dark,(j-1)*.22,.23,.05*(j%2));seam.rotation.y=j*.7;}
   for(const x of [-.35,.32]){const moss=add(base,new T.SphereGeometry(.1,10,6),mat(0x587c44,.02,.9),x,.21,-.17);moss.scale.y=.35;}
  }else if(plan.mode==='switch'){
   add(base,new T.BoxGeometry(.92,.2,.72),dark,0,.1);
   for(const x of [-.34,.34])add(base,new T.BoxGeometry(.08,.26,.8),bronze,x,.13);
   for(let j=0;j<3;j++)add(base,new T.BoxGeometry(.2,.025,.025),ivory,0,.07+j*.05,.365);
  }else{
   add(base,new T.CylinderGeometry(.46,.5,.12,24),dark,0,.06);
   for(let j=0;j<12;j++){const a=j*Math.PI/6;const mark=add(base,new T.BoxGeometry(.025,.04,.075),ivory,Math.sin(a)*.44,.16,Math.cos(a)*.44);mark.rotation.y=a;}
  }
  if(!['route','queue'].includes(plan.mode))add(root,new T.CylinderGeometry(.39,.43,.13,24),bronze,0,.18);
  if(!['route','queue'].includes(plan.mode))add(root,new T.CylinderGeometry(.35,.35,.08,24),ivory,0,.28);
  for(const x of [-.29,.29])for(const z of [-.22,.22])add(root,new T.SphereGeometry(.035,8,6),bronze,x,.33,z);
  const ring=add(root,new T.TorusGeometry(.32,.025,6,32),glow,0,.34);ring.rotation.x=Math.PI/2;
  const gem=token(root);
  const hazard=new T.Group();root.add(hazard);
  add(hazard,new T.CylinderGeometry(.36,.4,.09,8),danger,0,.34);
  for(let j=0;j<5;j++){const a=j*Math.PI*2/5;const spike=add(hazard,new T.ConeGeometry(.12,.48,5),j%2?dark:danger,Math.sin(a)*.22,.61,Math.cos(a)*.22);spike.rotation.z=-Math.sin(a)*.16;}
  add(hazard,new T.ConeGeometry(.13,.56,5),danger,0,.65);
  const lock=new T.Group();root.add(lock);add(lock,new T.BoxGeometry(.32,.24,.14),bronze,0,.53,.13);
  add(lock,new T.TorusGeometry(.11,.035,8,16,Math.PI),ivory,0,.65,.13);
  add(lock,new T.BoxGeometry(.035,.08,.02),dark,0,.53,.21);
  const lever=new T.Group();lever.position.y=.34;root.add(lever);add(lever,new T.CylinderGeometry(.035,.035,.32,8),bronze,0,.16);add(lever,new T.SphereGeometry(.1,12,8),glow,0,.34);
  const bonus=add(root,new T.TorusGeometry(.29,.025,8,24),bronze,0,.61);
  let queue=null;
  if(plan.mode==='queue'){
   queue=new T.Group();queue.name='queue-status';root.add(queue);
   add(queue,new T.BoxGeometry(.66,.14,.08),dark,0,.4,.4);
   const bars=[];for(let j=0;j<5;j++){const bar=add(queue,new T.BoxGeometry(.1,.08,.025),glow,(j-2)*.12,.4,.455);bars.push(bar);}
   const done=new T.Group();done.name='completed';queue.add(done);
   const a=add(done,new T.BoxGeometry(.08,.22,.05),glow,-.07,.68,.35);a.rotation.z=.6;
   const b=add(done,new T.BoxGeometry(.08,.38,.05),glow,.08,.74,.35);b.rotation.z=-.6;
   queue.userData.bars=bars;queue.userData.done=done;
  }
  parts.push({gem,hazard,lock,lever,bonus,ring,queue,kick:0});
 }
 let device=null,shutters=[],indicators=[],core=null,opening=0;
 if(plan.body==='none'){
  device=new T.Group();device.name='device';device.position.set(0,-1.64,-.35);kit.scene.add(device);stage.track('device',device);
  const natural=['grove','reef','dunes'].includes(plan.setting);
  const casing=mat(plan.coat??(natural?0x598c7c:0x52667e),natural?.1:.55,.42);
  add(device,new T.BoxGeometry(3.4,.22,1.25),dark,0,.11);
  add(device,new T.BoxGeometry(3.15,.12,1.1),bronze,0,.28);
  for(const x of [-1.35,1.35]){
   add(device,new T.CylinderGeometry(.13,.19,1.5,12),bronze,x,1.05);
   add(device,new T.SphereGeometry(.18,12,8),casing,x,1.8);
  }
  add(device,new T.TorusGeometry(.99,.09,10,48),bronze,0,1.45,-.12);
  add(device,new T.CylinderGeometry(.28,.4,.25,16),bronze,0,.45);
  core=token(device);core.position.set(0,1.43,.1);core.scale.setScalar(2.1);
  for(let j=0;j<6;j++){
   const a=j*Math.PI/3,pivot=new T.Group();pivot.position.set(Math.sin(a)*.82,1.45+Math.cos(a)*.82,0);pivot.rotation.z=-a;device.add(pivot);
   const g=natural?new T.SphereGeometry(1,16,10):new T.BoxGeometry(.52,.76,.12);
   if(natural)g.scale(.27,.4,.09);
   add(pivot,g,casing,0,-.18,.16);
   add(pivot,new T.SphereGeometry(.065,8,6),bronze,0,0,.27);
   shutters.push(pivot);
  }
  for(let j=0;j<5;j++)indicators.push(add(device,new T.SphereGeometry(.065,10,8),glow,(j-2)*.26,.31,.57));
 }
 function tick(t,dt,state){
  if(disposed)return;
  if(device){
   const lit=(state?.slots??[]).slice(0,5).filter(s=>plan.mode==='queue'?s.done:s.active).length;
   const target=state?.outcome==='won'?1:lit/5;
   opening+=(target-opening)*(1-Math.exp(-Math.max(0,dt||0)*7));
   shutters.forEach(p=>{p.rotation.x=opening*1.15;});
   indicators.forEach((p,i)=>{p.visible=i<lit;});
   core.rotation.y=t*.3;core.position.y=1.43+.04*Math.sin(t*2)*opening;
   device.userData.opening=opening;
  }
  const event=state?.event;
  if(event&&event.id!==lastEvent){lastEvent=event.id;if(parts[event.index])parts[event.index].kick=event.kind==='miss'||event.kind==='lost'?-.1:.1;}
  parts.forEach((p,i)=>{
   const slot=state?.slots?.[i]??{kind:'empty',active:false};
   p.gem.visible=slot.kind==='goal'||slot.kind==='bonus';p.hazard.visible=slot.kind==='danger';p.lock.visible=slot.kind==='locked';p.lever.visible=slot.kind==='switch';p.bonus.visible=slot.kind==='bonus';
   p.ring.visible=!!slot.active;
   p.kick*=Math.exp(-Math.max(0,dt||0)*12);
   p.gem.position.y=.61+p.kick+(slot.active?.025*Math.sin(t*3+i):0);
   p.gem.userData.mote?.tick(t,dt,kit.camera);
   p.gem.rotation.y=plan.token==='mote'?.12*Math.sin(t+i):t*.4+i;p.lever.rotation.z=slot.active?-.35:.35;
   p.hazard.rotation.z=p.kick;p.bonus.rotation.y=t*.7;
   if(p.queue){
    const exists=Number.isFinite(slot.duration),done=slot.done===true;
    p.queue.visible=exists;p.queue.userData.done.visible=done;
    p.gem.visible=exists&&!done;p.hazard.visible=false;p.lever.visible=false;p.bonus.visible=false;
    p.gem.scale.setScalar(slot.kind==='locked'?.65:1);
    const span=Math.max(1,(slot.deadline??0)-(slot.release??0));
    const fraction=Math.max(0,Math.min(1,(slot.patience??0)/span));
    p.queue.userData.bars.forEach((bar,j)=>{bar.visible=!done&&j<Math.ceil(fraction*5);bar.material=slot.kind==='danger'?danger:glow;});
    roots[i].userData.request={duration:slot.duration??null,patience:slot.patience??null,done};
    p.gem.position.y=.61+(slot.kind==='danger'?.04*Math.sin(t*5):0);
   }
  });
 }
 tick(0,0,null);
 return {roots,tick,dispose(){if(disposed)return;disposed=true;roots.forEach(r=>r.removeFromParent());device?.removeFromParent();resources.forEach(r=>r.dispose());resources.clear();}};
}

// Each target is an object in the world. Layout owns its transform, rules own
// its meaning, and these small assemblies only express the published state.
function spatialBoard({T,kit,stage,plan,shot}){
 const count=shot.slots?.length??plan.count??5;
 if(!Number.isInteger(count)||count<3||count>7)throw Error('Spatial board needs 3 to 7 slots');
 const resources=new Set(),paints=new Map(),roots=[],parts=[];
 const water=['lagoon','coast'].includes(shot.scenery),nature=['canopy','ridge','dunes'].includes(shot.scenery);
 const orbital=shot.layout==='orbit',work=plan.mode==='queue'||(!plan.mode&&shot.layout==='bench');
 const cargo=chooseCargo(plan,shot);
 const exitIndex=plan.mirror?0:count-1;
 let disposed=false,lastEvent=0,observed=false;
 const flights=[];
 const reduced=()=>globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches===true;
 const clearDispatch=()=>{for(const f of flights)f.root.removeFromParent();flights.length=0;};
 function dispatch(index){
  const p=parts[index],source=p?.gem.userData.payload;
  if(reduced()||!source?.visible||p.wasDone)return;
  source.updateWorldMatrix(true,true);
  const copy=source.clone(true);copy.name='cargo-dispatch';copy.visible=true;
  source.matrixWorld.decompose(copy.position,copy.quaternion,copy.scale);
  copy.traverse(o=>{o.raycast=()=>{};});kit.scene.add(copy);
  const start=copy.position.clone(),side=index%2?-1:1;
  flights.push({root:copy,start,end:start.clone().add(new T.Vector3(side*1.25,.68,-.7)),scale:copy.scale.clone(),age:0,side});
 }
 function animateDispatch(dt){
  if(reduced()){clearDispatch();return;}
  for(let i=flights.length-1;i>=0;i--){
   const f=flights[i];f.age+=Math.max(0,Number.isFinite(dt)?dt:0);
   const u=Math.min(1,f.age/.62),ease=u*u*(3-2*u);
   if(u>=1){f.root.removeFromParent();flights.splice(i,1);continue;}
   f.root.position.lerpVectors(f.start,f.end,ease);f.root.position.y+=Math.sin(u*Math.PI)*.5;
   f.root.scale.copy(f.scale).multiplyScalar(1-.92*u*u);
  }
 }

 const connections=new T.Group();connections.name='rule-links';kit.scene.add(connections);
 const wires=new Map(),wireShape=new T.CylinderGeometry(1,1,1,6),arrowShape=new T.ConeGeometry(1,1,6);resources.add(wireShape);resources.add(arrowShape);
 const wireA=new T.Vector3(),wireB=new T.Vector3(),wireDelta=new T.Vector3(),up=new T.Vector3(0,1,0);
 const mat=(hex,metal=.15,rough=.5,emission=0)=>{
  const key=[hex,metal,rough,emission].join('/');
  if(!paints.has(key)){
   const m=new T.MeshStandardMaterial({color:hex,metalness:metal,roughness:rough,emissive:hex,emissiveIntensity:emission});
   paints.set(key,m);resources.add(m);
  }
  return paints.get(key);
 };
 const metal=mat(plan.trim??0xbd9360,.7,.3),ink=mat(0x17394b,.3,.48),cream=mat(0xf4e5bc,.1,.48);
 const green=mat(plan.accent??0x73dfbd,.25,.3,.18),red=mat(0xd64232,.25,.35,.13),rock=mat(0x88958b,.05,.85);
 const glass=mat(0x68dbd0,.5,.16,.24),wood=mat(0x77523a,.04,.86);
 const wireOff=mat(0x496671,.25,.65),wireOn=mat(0x84eadc,.3,.3,.3),wireHalf=mat(0xcbb875,.4,.5,.07);
 const group=(parent,name='')=>{const g=new T.Group();g.name=name;parent.add(g);return g;};
 const mesh=(parent,geometry,paint,p=[0,0,0],s)=>{
  resources.add(geometry);const m=new T.Mesh(geometry,paint);m.position.set(...p);if(s)m.scale.set(...s);
  m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
 };
 const ball=(p,m,pos,size)=>mesh(p,new T.SphereGeometry(1,16,10),m,pos,size);
 const box=(p,m,pos,size)=>mesh(p,new T.BoxGeometry(...size),m,pos);
 const rod=(p,m,a,b,r=.035)=>{
  const delta=new T.Vector3(...b).sub(new T.Vector3(...a));
  const o=mesh(p,new T.CylinderGeometry(r,r,delta.length(),8),m);
  o.position.copy(new T.Vector3(...a).add(new T.Vector3(...b)).multiplyScalar(.5));
  o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());return o;
 };
 const ring=(p,m,r,t,pos,flat=true)=>{const o=mesh(p,new T.TorusGeometry(r,t,7,40),m,pos);if(flat)o.rotation.x=Math.PI/2;return o;};
 function star(parent,color,r=.28){
  const shape=new T.Shape();
  for(let j=0;j<10;j++){const a=j*Math.PI/5+Math.PI/2,k=j%2?r*.47:r;const x=Math.cos(a)*k,y=Math.sin(a)*k;j?shape.lineTo(x,y):shape.moveTo(x,y);}
  shape.closePath();return mesh(parent,new T.ExtrudeGeometry(shape,{depth:.1,bevelEnabled:true,bevelSize:.025,bevelThickness:.025,bevelSegments:2,steps:1}),color);
 }
 // A light is a persistent object. Preserve its unlit lens and socket;
 // use a raised luminous crown as a second cue independent of color.
 const lighting=plan.mode==='switch'&&plan.token==='flame';
 function fixture(root){
  const shell=group(root,'signal-lamp');
  const lathe=(paint,profile)=>mesh(shell,new T.LatheGeometry(profile.map(v=>new T.Vector2(...v)),28),paint);
  lathe(ink,[[0,.07],[.31,.07],[.31,.14],[.28,.18],[.22,.21],[0,.21]]);
  ring(shell,metal,.288,.019,[0,.153,0]);
  const lit=mat(0xffcf6a,.05,.22,.92);
  const lens=lathe(glass,[[.207,.19],[.227,.23],[.227,.37],[.204,.42],[.13,.47],[0,.48]]);
  lens.name='lens';
  for(let j=0;j<4;j++){
   const a=(j+.5)*Math.PI/2,x=.233*Math.cos(a),z=.233*Math.sin(a);
   rod(shell,metal,[x,.16,z],[x,.435,z],.018);
   ball(shell,cream,[x,.178,z],[.024,.024,.024]);
  }
  const crown=ring(shell,metal,.222,.024,[0,.43,0]);
  const rays=group(shell,'lamp-rays');
  for(let j=0;j<8;j++){
   const a=j*Math.PI/4,x=Math.cos(a),z=Math.sin(a);
   rod(rays,lit,[x*.28,.48,z*.28],[x*.368,.56,z*.368],.016);
  }
  return (on,kick)=>{
   lens.material=on?lit:ink;rays.visible=on;
   crown.position.y=(on?.461:.415)+kick*.08;
   rays.position.y=kick*.5;
  };
 }
 // Use one corolla in both the hand-held pickup and the cargo payload.
 // Common local origin allows an actual transferred object to keep its form.
 function bloom(parent,index,scale){
  const flower=group(parent,'corolla');
  flower.scale.setScalar(scale);
  const n=5+index%3;
  const petal=mat([plan.accent??0xf07981,0xff9c85,0xe3a7ec,0xf6ebe1][index%4],.04,.48);
  for(let j=0;j<n;j++){
   const a=j*2*Math.PI/n;
   ball(flower,petal,[Math.sin(a)*.17,Math.cos(a)*.17,0],[.115,.176,.068]).rotation.z=-a;
  }
  ball(flower,mat(0xefa531,.13,.44,.08),[0,0,.04],[.134,.134,.081]);
  for(let j=0;j<3;j++)ball(flower,cream,[.067*Math.cos(2.1*j),.067*Math.sin(2.1*j),.11],[.023,.023,.023]);
  return flower;
 }
 // A payload keeps the same folds or binding in flight and in a container.
 function packet(parent,token,scale){
  const item=group(parent,'paper-'+token);item.scale.setScalar(scale);
  const paper=mat(0xffe9ba,.02,.78),ribbon=mat(0xc94f36,.08,.43),fold=mat(0x965633,.04,.6);
  if(token==='letter'){
   box(item,paper,[0,0,0],[.66,.45,.083]);
   for(const side of [-1,1]){
    rod(item,fold,[side*.32,.21,.047],[0,-.044,.047],.013);
    rod(item,fold,[side*.32,-.208,.047],[side*.071,-.001,.047],.009);
   }
   ball(item,ribbon,[0,-.04,.055],[.067,.067,.022]);
  }else{
   box(item,mat(0xc5864e,.02,.77),[0,0,0],[.56,.41,.4]);
   box(item,paper,[0,.17,0],[.59,.12,.43]);
   box(item,ribbon,[0,0,0],[.071,.47,.45]);
   box(item,ribbon,[0,.03,0],[.61,.06,.46]);
   for(const side of [-1,1])ball(item,ribbon,[side*.073,.276,0],[.094,.045,.046]).rotation.z=side*.34;
  }
  return item;
 }
 function reward(parent,i){
  if(lighting)return group(parent,'reward');
  const gem=group(parent,'reward'),h=orbital?.45:water?.54:.57;
  gem.position.y=h;
  if(plan.token==='mote'){Object.defineProperty(gem.userData,'mote',{value:organicMote({T,parent:gem,plan,scenery:shot.scenery,resources,phase:i*.8})});gem.userData.rest=h;return gem;}
  if(plan.token==='letter'||plan.token==='parcel')packet(gem,plan.token,1);
  else if(plan.token==='bloom')bloom(gem,i,1);
  else if(plan.token==='crystal'){
   for(let j=0;j<3;j++){
    const c=mesh(gem,new T.OctahedronGeometry(j? .21:.33),mat(j===1?0x93ecdc:plan.accent??0x56aece,.48,.2,.07),[(j-1)*.17,j===1?.03:-.1,j*.015]);
    c.scale.y=j===1?1.45:1.8;c.rotation.z=(j-1)*-.26;
   }
  }else if(plan.token==='leaf'){
   const leaf=ball(gem,mat(0x75b947,.06,.6),[0,0,0],[.2,.38,.075]);leaf.rotation.z=-.3;
   rod(gem,cream,[-.09,-.28,.08],[.05,.27,.08],.013);
   for(const s of [-1,1])for(let j=0;j<3;j++)rod(gem,cream,[0,-.1+j*.1,.08],[s*.12,j*.09,.08],.007);
  }else if(plan.token==='gear'){
   ring(gem,metal,.24,.07,[0,0,0],false);
   for(let j=0;j<10;j++){const a=j*Math.PI/5,o=box(gem,metal,[Math.sin(a)*.29,Math.cos(a)*.29,0],[.12,.13,.14]);o.rotation.z=-a;}
   ball(gem,glass,[0,0,.01],[.1,.1,.1]);
  }else if(plan.token==='star'){
   // Retain the author's accent as a rim around a light face, even over dark water.
   star(gem,mat(plan.accent??0xf4d26e,.32,.23,.2),.34);
   const core=star(gem,mat(0xffdf79,.16,.36,.52),.255);
   core.name='star-core';core.position.z=.04;
  }
  else if(plan.token==='fruit'){
   ball(gem,mat(0xe6a552,.08,.4),[0,0,0],[.28,.25,.27]);
   const cap=mesh(gem,new T.SphereGeometry(1,16,8),wood,[0,.16,0],[.29,.13,.28]);
   rod(gem,wood,[0,.21,0],[.04,.37,0],.035);
   const leaf=ball(gem,mat(0x78a94c,.05,.7),[.13,.28,0],[.17,.045,.09]);leaf.rotation.z=.3;
   cap.name='acorn-cap';
  }else if(plan.token==='flame'){
   // Pull the upper rings of an ellipsoid sideways as they taper.
   const tongue=(color,x,y,z,r,h,bend)=>{
    const shape=new T.SphereGeometry(1,14,12),v=shape.attributes.position;
    for(let j=0;j<v.count;j++){
     const t=(v.getY(j)+1)*.5,k=1.13-.97*t*t;
     v.setXYZ(j,v.getX(j)*k+bend*t**3,v.getY(j),v.getZ(j)*k);
    }
    shape.computeVertexNormals();
    mesh(gem,shape,mat(color,.03,.58,.52),[x,y,z],[r,h,r]).name='fire-tongue';
   };
   tongue(0xff7621,0,0,0,.19,.33,.61);
   tongue(0xffbb32,-.09,-.085,.07,.107,.208,-.8);
   tongue(0xffeb8a,.02,-.137,.11,.124,.157,.25);
  }else{
   ball(gem,mat(0xf1e4ce,.32,.17,.08),[0,0,0],[.27,.27,.27]);
   for(let j=0;j<7;j++){const a=j*Math.PI/6;const petal=ball(gem,mat(j%2?0xbca7bb:0xdac3c5,.2,.48),[Math.cos(a)*.25,-.16,Math.sin(a)*.19],[.17,.055,.27]);petal.rotation.y=-a;}
  }
  gem.userData.rest=h;
  gem.scale.setScalar(1.2);
  const twinkle=group(gem,'reward-glint');twinkle.position.set(.28,.24,.12);
  const gleam=mat(0xfff5c6,.15,.25,.65);
  rod(twinkle,gleam,[-.07,0,0],[.07,0,0],.012);
  rod(twinkle,gleam,[0,-.12,0],[0,.12,0],.013);
  rod(twinkle,gleam,[0,0,-.07],[0,0,.07],.012);
  return gem;
 }
 function machine(parent,i){
  const rig=group(parent,'workpiece'),turn=group(rig,'moving-joint');
  const color=mat([0x4b8e94,0xd4aa63,0x6d9d83,0x8a7690,0xb77f59,0x6989a8,0xc78973][i],.45,.4);
  if(i%4===0){
   const body=mesh(rig,new T.CylinderGeometry(.27,.33,.48,16),color,[0,.34,0]);
   box(rig,ink,[0,.08,0],[.66,.16,.52]);ring(rig,metal,.27,.04,[0,.52,0]);
   const face=ring(turn,metal,.21,.03,[0,.36,.29],false);face.rotation.x=.1;
   const hand=rod(turn,ink,[0,.36,.31],[.08,.49,.31],.018);hand.name='gauge-hand';
   for(const x of [-.3,.3])rod(rig,metal,[x,.1,0],[x,.6,0],.035);
   rod(rig,metal,[-.3,.6,0],[.3,.6,0],.035);
   body.name='pump';
  }else if(i%4===1){
   box(rig,color,[0,.31,0],[.54,.55,.4]);box(rig,cream,[0,.35,.215],[.42,.3,.035]);
   ring(turn,metal,.12,.03,[0,.35,.25],false);rod(turn,ink,[0,.35,.29],[.06,.43,.29],.015);
   for(const x of [-.14,.14])ball(rig,metal,[x,.05,0],[.09,.07,.11]);
   const bell=mesh(rig,new T.SphereGeometry(.18,12,8,0,Math.PI*2,0,Math.PI/2),metal,[0,.62,0]);bell.name='clock-bell';
  }else if(i%4===2){
   box(rig,wood,[0,.05,0],[.58,.1,.47]);rod(rig,ink,[0,.1,0],[0,.48,0],.065);
   turn.position.y=.48;ring(turn,metal,.3,.035,[0,0,0],false);
   for(let j=0;j<5;j++){const a=j*Math.PI*2/5;const blade=ball(turn,color,[Math.sin(a)*.16,Math.cos(a)*.16,0],[.11,.23,.045]);blade.rotation.z=-a+.5;}
   ball(turn,metal,[0,0,.06],[.08,.08,.08]);
  }else{
   for(const x of [-.23,.23])rod(rig,ink,[x,.08,0],[x,.56,0],.045);
   rod(rig,metal,[-.23,.56,0],[.23,.56,0],.04);
   turn.position.y=.42;
   const bell=mesh(turn,new T.CylinderGeometry(.12,.28,.3,16,1,true),color,[0,-.12,0]);
   ring(turn,metal,.28,.028,[0,-.27,0]);ball(turn,metal,[0,-.24,0],[.06,.08,.06]);bell.name='signal-bell';
  }
  rig.userData.turn=turn;return rig;
 }
 function cargoContainer(parent,index,empty=false){
  const rig=group(parent,'cargo-'+cargo),payload=group(rig,'cargo-contents');
  rig.userData.cargo=cargo;rig.userData.payload=payload;
  const oak=mat(0xac7b43,.02,.8),edge=mat(0x795637,.02,.85),straw=mat(0xd6ad6c,.01,.88);
  const batch=(geometry,paint,transforms)=>{
   resources.add(geometry);const inst=new T.InstancedMesh(geometry,paint,transforms.length);resources.add(inst);
   for(const [i,{position,scale=[1,1,1],yaw=0}]of transforms.entries()){
    const o=new T.Object3D();o.position.set(...position);o.scale.set(...scale);o.rotation.y=yaw;o.updateMatrix();inst.setMatrixAt(i,o.matrix);
   }
   inst.castShadow=inst.receiveShadow=true;rig.add(inst);return inst;
  };
  if(cargo==='crate'){
   box(rig,edge,[0,.17,0],[.72,.07,.59]);
   const slats=[];
   for(const side of [-1,1])for(let j=0;j<3;j++){
    slats.push({position:[0,.23+j*.087,side*.28],scale:[.72,.065,.035]});
    slats.push({position:[side*.345,.23+j*.087,0],scale:[.035,.065,.56]});
   }
   batch(new T.BoxGeometry(1,1,1),oak,slats);
   batch(new T.BoxGeometry(.055,.34,.055),edge,[-1,1].flatMap(x=>[-1,1].map(z=>({position:[x*.32,.31,z*.26]}))));
   for(const side of [-1,1]){const label=box(rig,cream,[side*.363,.33,0],[.012,.13,.22]);label.name='cargo-label';}
  }else{
   const shell=mesh(rig,new T.CylinderGeometry(.37,.28,.29,20,1,true),oak,[0,.31,0],[1,.95,.84]);shell.name='basket-shell';
   mesh(rig,new T.CircleGeometry(.28,20),edge,[0,.17,0],[1,.84,1]).rotation.x=-Math.PI/2;
   const hoops=Array.from({length:6},(_,j)=>{const r=.288+j*.015;return {position:[0,.18+j*.05,0],scale:[r,r,r*.84]};});
   const hoopGeo=new T.TorusGeometry(1,.018,5,28);hoopGeo.rotateX(Math.PI/2);batch(hoopGeo,straw,hoops);
   const ribGeo=new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(.28,.17,0),new T.Vector3(.33,.32,0),new T.Vector3(.37,.46,0)]),7,.009,4,false);
   batch(ribGeo,edge,Array.from({length:14},(_,j)=>({position:[0,0,0],scale:[1,1,.84],yaw:j*Math.PI/7})));
   const handle=mesh(rig,new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(-.32,.43,-.2),new T.Vector3(-.3,.66,-.2),new T.Vector3(0,.78,-.2),new T.Vector3(.3,.66,-.2),new T.Vector3(.32,.43,-.2)]),20,.023,6,false),straw);handle.name='basket-handle';
  }
  const positions=[[-.17,.49,.07],[.15,.49,.08],[0,.5,-.12],[0,.66,.06]];
  for(const [j,p]of positions.entries()){
   const item=group(payload,'cargo-item-'+j);item.position.set(...p);
   const token=plan.token??'fruit';
   if(token==='letter'||token==='parcel')packet(item,token,.42).rotation.set(-.52,(j-1)*.21,.2*j);
   else if(token==='bloom'){
    const blossom=bloom(item,index+j,.46);
    blossom.rotation.set(-.64,(j-1.5)*.32,j*.4);
    const foliage=mat(0x478b58,.02,.68);
    rod(item,foliage,[0,-.18,-.04],[0,0,0],.016);
    ball(item,foliage,[.08,-.05,-.01],[.063,.16,.034]).rotation.z=-.95;
   }else if(token==='mote'){const organism=organicMote({T,parent:item,plan,scenery:shot.scenery,resources,phase:index+j});organism.root.scale.setScalar(.46);Object.defineProperty(item.userData,'mote',{value:organism});}else if(token==='crystal'){
    const crystal=mesh(item,new T.OctahedronGeometry(.12),mat(j%2?0x8bd8da:0x5caeba,.3,.3,.08));crystal.scale.y=1.65;crystal.rotation.z=(j-1.5)*.13;
   }else if(token==='star')star(item,mat(0xf0cc76,.28,.3,.12),.13).rotation.set(-.15,j*.4,0);
   else if(token==='pearl')ball(item,mat(j%2?0xe8d6df:0xf9e9c8,.25,.17,.04),[0,0,0],[.12,.12,.12]);
   else if(token==='leaf'){
    const leaf=ball(item,mat(j%2?0x6d9d49:0x437856,.02,.72),[0,0,0],[.1,.16,.035]);leaf.rotation.set(.25,(j-1)*.35,-.3);
    rod(item,straw,[-.03,-.11,.04],[.025,.12,.04],.006);
   }else if(token==='flame'){
    ball(item,mat(0xeaa34d,.1,.4,.3),[0,0,0],[.09,.16,.075]);ball(item,mat(0xffe1a0,.1,.35,.3),[0,-.035,.055],[.046,.1,.035]);
   }else if(token==='gear'){
    const gear=ring(item,metal,.09,.027,[0,0,0],false);gear.rotation.y=j*.43;
   }else{
    ball(item,mat([0xdf8449,0xe8aa53,0xc96547,0xc2ae58][(j+index)%4],.04,.5),[0,0,0],[.115,.11,.105]);
    rod(item,wood,[0,.08,0],[.01,.15,0],.012);
    const leaf=ball(item,mat(0x60864b,.02,.78),[.04,.13,0],[.055,.016,.027]);leaf.rotation.z=.3;
   }
  }
  payload.visible=!empty;
  return rig;
 }
 // Explicit set surfaces select a functional landing language. Legacy plans
 // keep their existing assemblies and every walkable top remains at y=.07.
 const frozen=shot.scenery==='ridge'&&plan.climate==='frost';
 const nodeSurface=['tile','boards','moss','sand','water','alloy'].includes(plan.surface)?plan.surface:null;
 function situatedLanding(touch,index){
  touch.userData.surface=nodeSurface;
  const trim=mat(plan.trim??0xb88c55,.45,.38),warm=mat(0xffda89,.08,.28,.6);
  if(nodeSurface==='boards'){
   touch.name='contact-surface';
   for(let j=0;j<4;j++)box(touch,mat(j%2?0x9b7048:0xba8c58,.02,.83),[(j-1.5)*.195,.034,0],[.184,.068,.73]);
   for(const x of [-.28,.28])for(const z of [-.27,.27])ball(touch,trim,[x,.071,z],[.018,.009,.018]);
   for(const z of [-.27,.27])box(touch,wood,[0,-.005,z],[.8,.03,.06]);
  }else if(nodeSurface==='tile'){
   const slab=mesh(touch,new T.CylinderGeometry(.405,.43,.067,6),mat(shot.scenery==='ridge'?0x859eaf:0xb9a89b,.06,.74),[0,.033,0]);slab.name='inlaid-plinth';
   ring(touch,trim,.285,.008,[0,.069,0]);
   for(let j=0;j<4;j++){const a=j*Math.PI/2;rod(touch,trim,[Math.sin(a)*.12,.071,Math.cos(a)*.12],[Math.sin(a)*.24,.071,Math.cos(a)*.24],.007);}
   for(const x of [-.3,.3])ball(touch,warm,[x,.087,-.16],[.024,.02,.024]);
  }else if(nodeSurface==='moss'){
   const leafPaint=mat(frozen?0x46727a:0x42775a,.02,.76),edgePaint=mat(frozen?0xc9e9ef:0x96b56c,.02,.77);
   for(let j=0;j<5;j++){const a=j*Math.PI*2/5,leaf=ball(touch,j%2?leafPaint:edgePaint,[Math.sin(a)*.11,.024,Math.cos(a)*.11],[.18,.043,.3]);leaf.rotation.y=a;}
   ring(touch,mat(0xb7cf7b,.02,.7,.08),.17,.009,[0,.066,0]);
   for(const side of [-1,1]){const bud=ball(touch,mat(0xdecba1,.02,.58,.14),[side*.29,.077,-.21],[.032,.055,.032]);bud.name='living-bud';}
  }else if(nodeSurface==='sand'){
   const rim=mat(0xb37753,.01,.84),earth=mat(0xd4b180,.02,.9);
   const bowl=mesh(touch,new T.CylinderGeometry(.36,.43,.068,9),rim,[0,.034,0]);bowl.name='buried-receptacle';
   mesh(touch,new T.CylinderGeometry(.325,.325,.012,9),earth,[0,.064,0]);
   for(let j=0;j<5;j++){const a=j*2.39996;box(touch,rim,[Math.sin(a)*.35,.058,Math.cos(a)*.35],[.06,.016,.11]).rotation.y=a;}
   ring(touch,trim,.21,.009,[0,.073,0]);
  }else if(nodeSurface==='water'){
   const shell=mat(0xc8b5b9,.16,.34),rim=mat(0xf3dfc0,.1,.28,.1);
   for(let j=0;j<6;j++){const a=j*Math.PI/3,petal=ball(touch,j%2?shell:rim,[Math.sin(a)*.12,.024,Math.cos(a)*.12],[.14,.045,.27]);petal.rotation.y=a;}
   ball(touch,glass,[0,.03,0],[.21,.035,.21]);ring(touch,rim,.23,.009,[0,.068,0]);
   for(const side of [-1,1])ball(touch,mat(0x92e5db,.08,.25,.4),[side*.29,.055,-.1],[.025,.025,.025]);
  }else{
   const bed=mesh(touch,new T.CylinderGeometry(.405,.43,.06,8),ink,[0,.03,0]);bed.name='powered-socket';
   mesh(touch,new T.CylinderGeometry(.337,.337,.012,8),mat(0x5d7986,.64,.32),[0,.066,0]);
   for(let j=0;j<4;j++){
    const a=j*Math.PI/2;box(touch,trim,[Math.sin(a)*.36,.068,Math.cos(a)*.36],[.064,.025,.10]).rotation.y=a;
    const strip=box(touch,glass,[Math.sin(a)*.245,.075,Math.cos(a)*.245],[.085,.009,.018]);strip.rotation.y=-a;
   }
  }
  // The detail shares its paint, so a complete platform costs at most four
  // opaque draws, matching the older slab plus three moss patches.
  const batches=new Map();
  for(const child of [...touch.children]){
   if(!child.isMesh)continue;
   if(!batches.has(child.material))batches.set(child.material,[]);
   batches.get(child.material).push(child);
  }
  for(const [paint,nodes]of batches){
   const positions=[],normals=[];
   for(const child of nodes){
    child.updateMatrix();const transformed=child.geometry.clone().applyMatrix4(child.matrix),flat=transformed.index?transformed.toNonIndexed():transformed;
    positions.push(...flat.attributes.position.array);normals.push(...flat.attributes.normal.array);
    if(flat!==transformed)flat.dispose();transformed.dispose();resources.delete(child.geometry);child.geometry.dispose();child.removeFromParent();
   }
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
   const joined=mesh(touch,g,paint);joined.name=nodes[0].name||'surface-'+nodeSurface;
  }
 }
 function situatedDanger(hazard){
  hazard.userData.surface=nodeSurface;
  // A sandy seabed supports marine life, while dry sand gets a burrow.
  const marine=shot.scenery==='lagoon'&&nodeSurface==='sand';
  const hot=mat(0xff7850,.05,.36,.6);
  ring(hazard,red,.42,.026,[0,.09,0]);
  if(nodeSurface==='alloy'){
   box(hazard,ink,[0,.17,0],[.43,.30,.43]);
   for(let j=0;j<4;j++)box(hazard,red,[0,.085+j*.065,.23],[.35,.025,.018]);
   const cap=mesh(hazard,new T.CylinderGeometry(.22,.22,.08,8),red,[0,.36,0]);cap.name='overload-cap';
   ball(hazard,hot,[0,.43,0],[.11,.055,.11]);
   for(const side of [-1,1])rod(hazard,metal,[side*.28,.07,0],[side*.28,.38,0],.025);
  }else if(nodeSurface==='boards'){
   for(const side of [-1,1]){
    const broken=box(hazard,wood,[side*.19,.21,0],[.18,.40,.17]);broken.rotation.z=side*.32;
    const stripe=box(hazard,red,[side*.18,.22,.095],[.19,.10,.025]);stripe.rotation.z=side*.32;
    rod(hazard,ink,[side*.19,.31,.02],[side*.15,.49,.02],.018);
   }
   const cross=box(hazard,red,[0,.11,.18],[.52,.07,.04]);cross.rotation.z=.14;
  }else if(nodeSurface==='moss'){
   for(let j=0;j<3;j++){
    const a=j*2.1,x=Math.sin(a)*.15,z=Math.cos(a)*.15;
    const pod=ball(hazard,red,[x,.26,z],[.145,.22,.145]);pod.rotation.z=Math.sin(a)*.3;
    for(let k=0;k<3;k++){const b=k*2.1;mesh(pod,new T.ConeGeometry(.11,.24,5),ink,[Math.sin(b)*.7,.35,Math.cos(b)*.7]);}
    ball(hazard,hot,[x,.39,z+.07],[.042,.025,.035]);
   }
  }else if(nodeSurface==='water'||marine){
   ball(hazard,red,[0,.25,0],[.21,.20,.21]);
   for(let j=0;j<9;j++){const a=j*2.4;rod(hazard,j%2?red:ink,[Math.sin(a)*.17,.22,Math.cos(a)*.17],[Math.sin(a)*.36,.31+Math.sin(a)*.1,Math.cos(a)*.36],.018);}
   ball(hazard,hot,[0,.44,0],[.06,.045,.06]);
  }else if(nodeSurface==='sand'){
   ball(hazard,red,[0,.17,0],[.21,.12,.16]);
   for(const side of [-1,1]){
    rod(hazard,red,[side*.12,.15,.02],[side*.31,.19,.17],.036);
    ring(hazard,red,.065,.022,[side*.32,.21,.21],false);
   }
   const curve=new T.CatmullRomCurve3([new T.Vector3(0,.16,-.1),new T.Vector3(0,.40,-.21),new T.Vector3(0,.51,-.03),new T.Vector3(0,.39,.07)]);
   mesh(hazard,new T.TubeGeometry(curve,10,.024,5,false),red);ball(hazard,hot,[0,.39,.07],[.045,.045,.045]);
  }else{
   for(let j=0;j<4;j++){
    const a=j*2.4,r=j?.19:0,crystal=mesh(hazard,new T.OctahedronGeometry(j?.16:.22),j%2?hot:red,[Math.sin(a)*r,.25,Math.cos(a)*r]);crystal.scale.y=j?1.3:1.8;crystal.rotation.z=Math.sin(a)*.3;
   }
   for(const side of [-1,1])rod(hazard,ink,[side*.27,.08,-.1],[side*.13,.09,.22],.014);
  }
 }
 for(let i=0;i<count;i++){
  const root=group(kit.scene,'slot'+i);stage.track(root.name,root);roots.push(root);
  root.userData.labelHeight=orbital?.5:work?.8:.57;
  root.userData.landingHeight=.07;
  root.userData.contact=[0,plan.token==='mote'&&!work?.63:orbital?.36:work?.45:.28,0];
  const touch=group(root,'contact-surface');
  if(nodeSurface&&!work){
   situatedLanding(touch,i);
  }else if(work){
   root.userData.cargo=cargo;
   if(water){
    for(const x of [-.28,.28]){
     const pontoon=mesh(touch,new T.CylinderGeometry(.13,.13,.86,10),mat(0x9f6d41,.05,.75),[x,-.03,0]);pontoon.rotation.x=Math.PI/2;
     for(const z of [-.27,.27])ring(touch,metal,.135,.016,[x,-.03,z],false);
    }
   }
   if(cargo!=='machine'){
    box(touch,wood,[0,.08,0],[.83,.16,.72]);
   }else if(nature){
    mesh(touch,new T.CylinderGeometry(.43,.46,.12,8),wood,[0,.06,0]);
    for(let j=0;j<8;j++){const a=j*Math.PI/4;rod(touch,cream,[Math.sin(a)*.4,.12,Math.cos(a)*.4],[Math.sin(a)*.4,.27,Math.cos(a)*.4],.018);}
   }else{
    const slab=box(touch,ink,[0,.07,0],[.83,.14,.7]);slab.name='workbench';
    for(const x of [-.35,.35])for(const z of [-.26,.26])ball(touch,metal,[x,.15,z],[.035,.035,.035]);
   }
  }else if(orbital){
   if(nature){
    for(let j=0;j<3;j++){const a=j*Math.PI*2/3;const leaf=ball(touch,mat(0x4c9f83,.08,.53),[Math.sin(a)*.17,.06,Math.cos(a)*.17],[.17,.045,.4]);leaf.rotation.y=a;}
   }else{
    const disc=mesh(touch,new T.CylinderGeometry(.42,.46,.07,6),ink,[0,.035,0]);disc.name='constellation-node';
    for(let j=0;j<6;j++){const a=j*Math.PI/3;rod(touch,metal,[Math.sin(a)*.19,.08,Math.cos(a)*.19],[Math.sin(a)*.37,.08,Math.cos(a)*.37],.012);}
   }
  }else if(water){
   for(let j=0;j<2;j++){const ripple=ring(touch,mat(0x8be1d6,.25,.28),.31+j*.14,.012,[0,.035+j*.006,0]);ripple.name='water-ripple';}
   const float=mesh(touch,new T.SphereGeometry(1,16,8),cream,[0,.04,0],[.29,.065,.29]);float.name='float';
  }else{
   // A shallow surface keeps empty landings tappable while the environment supplies terrain.
   const step=mesh(touch,new T.CylinderGeometry(.4,.46,.07,7),rock,[0,.035,0]);step.name='landing';
   for(let j=0;j<3;j++){const a=j*2.1;const moss=ball(touch,mat(0x5c854e,.02,.9),[Math.sin(a)*.34,.06,Math.cos(a)*.34],[.1,.025,.08]);moss.name='moss';}
  }
  let trace;
  if(plan.token==='mote'&&!work&&plan.mode!=='route'){
   // Flying rewards have no stand. Keep a fine, contrasting landing trace
   // in a directed set so the unoccupied stops remain visible.
   touch.visible=false;
   if(nodeSurface){
    const mark=ring(root,mat(frozen?0x335377:0xeacb85,.12,.65,.23),.29,.014,[0,.048,0]);
    mark.name='sweep-trace';trace=mark;
   }
  }
  const gem=work?(cargo==='machine'?machine(root,i):cargoContainer(root,i)):reward(root,i);
  const halo=ring(root,green,orbital?.38:.33,.024,[0,.11,0]);halo.name='active-ring';
  const hazard=group(root,'danger');
  if(nodeSurface){
   situatedDanger(hazard);
  }else if(water){
   ball(hazard,ink,[0,.3,0],[.25,.25,.25]);
   for(let j=0;j<8;j++){const a=j*Math.PI/4;rod(hazard,metal,[0,.3,0],[Math.sin(a)*.39,.3,Math.cos(a)*.39],.035);}
   ball(hazard,red,[0,.54,0],[.11,.1,.11]);
   for(let j=0;j<6;j++){const a=j*Math.PI/3;
    const band=box(hazard,cream,[Math.sin(a)*.22,.38,Math.cos(a)*.22],[.07,.045,.035]);band.rotation.y=a;
   }
   ring(hazard,red,.4,.026,[0,.055,0]);
  }else{
   const soil=mesh(hazard,new T.CylinderGeometry(.39,.47,.06,9),ink,[0,.055,0]);soil.name='danger-bed';
   for(let j=0;j<7;j++){
    const a=j*2.4,r=j?.27:0;
    const stem=mesh(hazard,new T.ConeGeometry(.085,.5+(j%2)*.13,5),j%2?red:mat(0x5a302a,.05,.8),[Math.sin(a)*r,.31,Math.cos(a)*r]);stem.rotation.z=Math.sin(a)*.27;
    if(j%2)mesh(stem,new T.ConeGeometry(.087,.1,5),cream,[0,.16,0]);
   }
   ring(hazard,red,.45,.031,[0,.085,0]);
   for(let j=0;j<8;j++){
    const a=j*Math.PI/4,bar=box(hazard,j%2?cream:red,[Math.sin(a)*.42,.09,Math.cos(a)*.42],[.055,.012,.13]);bar.rotation.y=a;
   }
  }
  const lock=group(root,'gate');
  if(plan.mode==='route'&&i===exitIndex){
   // The destination reads as architecture even while its gate is open.
   const arch=new T.CatmullRomCurve3([new T.Vector3(-.42,0,0),new T.Vector3(-.39,.74,0),new T.Vector3(0,1.04,0),new T.Vector3(.39,.74,0),new T.Vector3(.42,0,0)]);
   const frame=mesh(lock,new T.TubeGeometry(arch,24,.065,8,false),nature?wood:metal);frame.name='destination-frame';
   for(const x of [-.42,.42]){
    box(lock,nature?rock:ink,[x,.11,0],[.19,.22,.3]);
    box(lock,metal,[x,.24,0],[.2,.045,.31]);
   }
   const roof=group(lock,'destination-canopy');
   const pitch=nature?.32:.18;
   for(const side of [-1,1]){
    const slab=box(roof,nature?mat(0x547d65,.08,.67):ink,[side*.23,.95,0],[.55,.07,.47]);slab.rotation.z=-side*pitch;
    for(let j=0;j<3;j++){box(slab,metal,[0,.043,(j-1)*.14],[.52,.012,.018]);}
   }
   for(const side of [-1,1]){
    rod(lock,metal,[side*.55,.49,0],[side*.55,1.13,0],.02);
    const flag=box(lock,mat(side<0?0xddae55:0xc67543,.06,.6),[side*.47,1.02,.015],[.17,.18,.018]);flag.name='destination-banner';
   }
   const welcome=group(lock,'destination-light');
   ring(welcome,green,.25,.018,[0,.42,0],false);
   const emblem=star(welcome,cream,.09);emblem.position.set(0,.73,.1);
   const bars=group(lock,'gate-bars');
   for(const x of [-.22,0,.22])rod(bars,ink,[x,.05,0],[x,.78,0],.025);
   rod(bars,metal,[-.3,.32,0],[.3,.32,0],.02);
  }else{
   mesh(lock,new T.TorusGeometry(.13,.035,8,20,Math.PI),metal,[0,.46,.04]);
   box(lock,metal,[0,.33,.04],[.35,.25,.2]);ball(lock,ink,[0,.34,.15],[.032,.055,.014]);
  }
  const switcher=group(root,'switch');
  const lamp=lighting?fixture(root):null;
  if(!lamp&&orbital){
   const petal=star(switcher,cream,.24);petal.rotation.x=-Math.PI/2;petal.position.y=.18;
   ball(switcher,glass,[0,.21,0],[.07,.06,.07]);
  }else if(!lamp){
   ring(switcher,metal,.13,.025,[0,.3,0],false);rod(switcher,metal,[0,.2,0],[0,.05,0],.025);
   box(switcher,metal,[.07,.09,0],[.14,.04,.045]);
  }
  const check=group(root,'completed');
  if(work&&cargo!=='machine')check.position.set(0,.42,.28);
  rod(check,green,[-.17,.35,.1],[-.03,.22,.1],.035);rod(check,green,[-.03,.22,.1],[.22,.58,.1],.035);
  const vacant=group(root,'vacant-station'),guard=group(root,'waiting-guard'),signal=group(root,'station-signal');
  if(work&&cargo==='machine'){
   box(vacant,mat(0x50717a,.25,.62),[0,.2,0],[.55,.12,.44]);
   for(const x of [-.19,.19]){
    rod(vacant,metal,[x,.27,-.12],[x,.42,-.12],.022);
    ring(vacant,metal,.065,.016,[x,.43,-.12],false);
   }
   for(const z of [-.13,.13])box(vacant,cream,[0,.265,z],[.26,.012,.018]);
   for(const x of [-.3,.3])rod(guard,metal,[x,.17,-.16],[x,.78,-.16],.022);
   for(let j=0;j<4;j++)rod(guard,metal,[-.3,.24+j*.13,-.16],[.3,.24+j*.13,-.16],.015);
   const bulb=ball(signal,green,[.31,.21,.26],[.05,.065,.05]);bulb.name='status-bulb';
   ring(signal,metal,.055,.014,[.31,.2,.26]);
  }
  if(work&&cargo!=='machine'){
   cargoContainer(vacant,i,true);
   box(guard,mat(0xe4d4ad,.01,.9),[0,.48,0],[.65,.07,.49]);
   for(const z of [-.12,.12])box(guard,wood,[0,.522,z],[.69,.016,.025]);
   const bulb=ball(signal,green,[.33,.31,.27],[.05,.065,.05]);bulb.name='status-bulb';
  }
  const status=group(root,'queue-status'),bars=[];
  for(let j=0;j<5;j++)bars.push(box(status,green,[(j-2)*.12,.18,.38],[.09,.045,.045]));
  parts.push({trace,lamp,gem,halo,hazard,lock,switcher,check,status,bars,vacant,guard,signal,kick:0,phase:i,baseY:gem.position.y});
 }
 const dial=[],signal=mat(0xffda8c,.25,.26,.68);
 let device=null,petals=[],spindles=[],core=null,vessel=null,opening=0;
 if(plan.body==='none'){
  device=group(kit.scene,'device');stage.track('device',device);
  device.userData.labelHeight=.65;
  // A radial inlay on the non-interactive hub mirrors the lamps, including
  // non-contiguous and mirrored states. Keep its strokes below the mechanism.
  if(orbital&&plan.mode==='switch'){
   const dialRoot=group(device,'status-inlay');
   const inset=shot.scenery==='coast'?.05:.217;
   const radius=shot.scenery==='coast'?1.26:1.125;
   ring(dialRoot,metal,radius+.09,.018,[0,inset,0]);
   for(let i=0;i<count;i++){
    const arc=2*Math.PI/count;
    const [x,,z]=shot.slots[0],a=Math.atan2(-z,x)-arc*i;
    const sector=mesh(dialRoot,new T.RingGeometry(radius-.048,radius+.048,24,1,a-arc*.41,arc*.82),wireOff,[0,inset,0]);
    sector.rotation.x=-Math.PI/2;
    sector.castShadow=false;
    dial.push(sector);
   }
  }
  if(shot.scenery==='coast'){
   // Hull, deck, cabin and running gear are one connected model.
   vessel=group(device,'harbor-vessel');device.userData.structure='vessel';
   const hull=new T.Shape();
   [[-.54,-.7],[.54,-.7],[.64,.25],[.36,.78],[0,1.02],[-.36,.78],[-.64,.25]].forEach(([x,y],i)=>i?hull.lineTo(x,y):hull.moveTo(x,y));hull.closePath();
   const shell=mesh(vessel,new T.ExtrudeGeometry(hull,{depth:.38,bevelEnabled:true,bevelSegments:3,bevelSize:.09,bevelThickness:.07,steps:1}),mat(0x214d67,.35,.36));
   shell.rotation.x=Math.PI/2;shell.position.y=.48;shell.name='ship-hull';
   const deck=mesh(vessel,new T.ExtrudeGeometry(hull,{depth:.045,bevelEnabled:true,bevelSegments:2,bevelSize:.035,bevelThickness:.025,steps:1}),mat(0xc39a61,.04,.74));deck.rotation.x=Math.PI/2;deck.position.y=.5;
   for(let j=0;j<8;j++)box(vessel,wood,[0,.527,-.57+j*.17],[.91,.009,.015]);
   box(vessel,cream,[0,.76,-.27],[.82,.47,.69]);
   box(vessel,mat(plan.coat??0xd65b3d,.12,.47,.14),[0,1.03,-.27],[1.02,.1,.82]);
   const buoy=ring(vessel,cream,.15,.043,[-.19,1.104,-.26]);
   for(let j=0;j<4;j++){
    const a=j*Math.PI/2;
    box(buoy,red,[.15*Math.sin(a),.15*Math.cos(a),0],[.085,.095,.09]).rotation.z=-a;
   }
   for(const x of [-.27,.27])box(vessel,signal,[x,.8,.09],[.2,.21,.025]);
   for(const x of [-.425,.425])for(const z of [-.43,-.15])box(vessel,signal,[x,.8,z],[.018,.2,.19]);
   box(vessel,ink,[.17,1.19,-.37],[.19,.29,.19]);ring(vessel,metal,.13,.022,[.17,1.33,-.37]);
   for(const side of [-1,1]){
    for(const z of [-.62,-.12,.35]){const fender=ring(vessel,ink,.12,.043,[side*.59,.35,z],false);fender.rotation.y=Math.PI/2;}
    for(const z of [-.53,.32])rod(vessel,metal,[side*.54,.54,z],[side*.54,.77,z],.014);
    rod(vessel,metal,[side*.54,.77,-.53],[side*.54,.77,.32],.014);
   }
   rod(vessel,metal,[0,.56,.48],[0,.85,.48],.025);
   core=ball(vessel,green,[0,.87,.48],[.06,.07,.06]);
   for(const side of [-1,1]){const wake=ring(device,mat(0xb5e8dc,.1,.5),.63,.016,[side*.22,.02,-.6]);wake.scale.z=.45;}
  }else if(orbital){
   device.userData.structure='instrument';
   // A horizontal instrument gives the camera radial structure and a real centre.
   mesh(device,new T.CylinderGeometry(.94,1.05,.18,12),ink,[0,.09,0]);
   for(const [r,h]of [[1.02,.22],[.79,.26],[.57,.29],[.32,.34]])ring(device,metal,r,.035,[0,h,0]);
   for(let j=0;j<36;j++){const a=j*Math.PI/18;rod(device,cream,[Math.sin(a)*(j%3?.91:.84),.25,Math.cos(a)*(j%3?.91:.84)],[Math.sin(a)*.98,.25,Math.cos(a)*.98],j%3?.007:.015);}
   const gyro=group(device,'orrery');gyro.position.y=.55;spindles.push(gyro);
   for(let j=0;j<3;j++){const r=ring(gyro,j===1?green:metal,.46+j*.1,.025,[0,0,0],false);r.rotation.set(j*.73,.35+j*.6,j*.32);spindles.push(r);}
   core=ball(gyro,glass,[0,0,0],[.18,.18,.18]);
   if(!nature){
    const turret=group(device,'telescope-turret');turret.position.y=.66;turret.rotation.y=-.42;
    const scope=group(turret,'telescope');scope.rotation.x=-.52;spindles.push(turret);
    const barrel=mesh(scope,new T.CylinderGeometry(.15,.21,.88,16),mat(plan.coat??0x3c778d,.5,.3),[0,.22,0]);
    ring(scope,metal,.2,.035,[0,.66,0]);
    mesh(scope,new T.CircleGeometry(.17,20),glass,[0,.665,0]).rotation.x=-Math.PI/2;
    mesh(scope,new T.CylinderGeometry(.07,.1,.28,12),ink,[0,-.35,0]);
    for(const h of [-.14,.53])ring(scope,metal,h<0?.2:.16,.022,[0,h,0]);
    for(const x of [-.3,.3])rod(device,metal,[x,.24,0],[x,.72,0],.035);
    rod(device,metal,[-.3,.72,0],[.3,.72,0],.035);
    barrel.name='optical-barrel';
   }
   for(let j=0;j<6;j++){const a=j*Math.PI/3,pivot=group(device,'iris');pivot.position.set(Math.sin(a)*.46,.28,Math.cos(a)*.46);pivot.rotation.y=a;
    const leaf=nature?ball(pivot,green,[0,.035,.2],[.23,.05,.43]):box(pivot,metal,[0,.035,.16],[.28,.065,.46]);
    petals.push(pivot);leaf.name='iris-blade';}
  }else if(water){
   device.userData.structure='shell-vault';
   const shellPaint=mat(0xc9a9b6,.08,.46),pearlPaint=mat(0xffe9c8,.18,.23,.2);
   const shell=new T.SphereGeometry(1,24,12,0,Math.PI*2,0,Math.PI/2);
   const lower=mesh(device,shell,shellPaint,[0,.23,0],[.95,.23,.73]);lower.rotation.x=Math.PI;lower.name='clam-bottom';
   const hinge=group(device,'clam-hinge');hinge.position.set(0,.23,-.68);
   const upper=mesh(hinge,shell,shellPaint,[0,.015,.68],[.95,.32,.73]);upper.name='clam-lid';petals.push(hinge);
   for(let j=0;j<9;j++){
    const a=(j-4)*.31,points=[];
    for(let k=0;k<=8;k++){const u=k/8*Math.PI/2;points.push(new T.Vector3(Math.sin(a)*.96*Math.sin(u),.015+.33*Math.cos(u),.68+Math.cos(a)*.72*Math.sin(u)));}
    const rib=mesh(hinge,new T.TubeGeometry(new T.CatmullRomCurve3(points),16,.012,6,false),cream);rib.name='shell-rib';
   }
   core=ball(device,pearlPaint,[0,.33,.08],[.25,.25,.25]);
   for(let j=0;j<4;j++){const a=j*Math.PI/2;ball(device,mat(0x83b4a3,.03,.74),[Math.sin(a)*.7,.06,Math.cos(a)*.5],[.19,.06,.23]);}
  }else if(nature){
   device.userData.structure='seed-pod';
   mesh(device,new T.CylinderGeometry(.65,.8,.18,9),nature?rock:mat(0xb9aaa0,.05,.72),[0,.09,0]);
   core=reward(device,0);core.scale.setScalar(1.55);core.position.y=.6;
   for(let j=0;j<6;j++){const a=j*Math.PI/3,pivot=group(device,'petal-hinge');pivot.position.set(Math.sin(a)*.3,.2,Math.cos(a)*.3);pivot.rotation.y=a;
    ball(pivot,nature?green:mat(0xc1a6bc,.15,.43),[0,.3,.25],[.25,.55,.13]);petals.push(pivot);}
  }else{
   device.userData.structure='wheel-engine';
   box(device,ink,[0,.12,0],[1.5,.24,.9]);
   for(const x of [-.57,.57])rod(device,metal,[x,.15,0],[x,1.18,0],.065);
   rod(device,metal,[-.57,1.18,0],[.57,1.18,0],.065);
   const wheel=ring(device,metal,.43,.06,[0,.73,0],false);spindles.push(wheel);
   for(let j=0;j<6;j++){const a=j*Math.PI/3;rod(wheel,metal,[0,0,0],[Math.sin(a)*.38,Math.cos(a)*.38,0],.035);}
   core=ball(device,glass,[0,.73,.08],[.14,.14,.14]);
  }
 }
 function tick(t,dt,state){
  if(disposed)return;
  const slots=state?.slots??[];
  const event=state?.event;
  if(event&&event.id!==lastEvent){
   lastEvent=event.id;
   if(event.kind==='reset'||event.kind==='lost')clearDispatch();
   else if(observed&&work&&cargo!=='machine'&&['hit','won'].includes(event.kind)&&slots[event.index]?.done===true)dispatch(event.index);
   if(parts[event.index])parts[event.index].kick=['miss','lost'].includes(event.kind)?-.16:.2;
  }
  animateDispatch(dt);
  for(const [i,p]of parts.entries()){
   const s=slots[i]??{kind:'empty'},complete=s.done===true||work&&s.kind==='bonus';
   const goal=['goal','bonus'].includes(s.kind),active=!!s.active;
   p.gem.visible=work?Number.isFinite(s.value??s.duration)&&s.kind!=='empty'&&(cargo!=='machine'||!complete):goal;
   if(work&&cargo!=='machine')p.gem.userData.payload.visible=!complete&&s.kind!=='locked'&&s.kind!=='empty';
   if(p.trace)p.trace.visible=s.kind==='empty';
   p.hazard.visible=s.kind==='danger'&&!work;
   const exit=plan.mode==='route'&&i===exitIndex;
   p.lock.visible=exit||s.kind==='locked';
   if(exit){
    p.gem.visible=false;p.lock.getObjectByName('gate-bars').visible=s.kind==='locked';
    p.lock.getObjectByName('destination-light').visible=s.kind!=='locked';
   }
   p.switcher.visible=s.kind==='switch';
   p.lamp?.(active,p.kick);
   p.halo.visible=active&&!complete;p.halo.material=s.kind==='danger'?red:green;p.check.visible=complete;
   p.vacant.visible=work&&s.kind==='empty';p.guard.visible=work&&s.kind==='locked';p.signal.visible=work&&s.kind!=='empty';
   p.kick*=Math.exp(-Math.max(0,dt||0)*11);
   if(work){
    const bulb=p.signal.getObjectByName('status-bulb');
    if(bulb){bulb.material=complete?glass:s.kind==='locked'?mat(0xe6ae47,.2,.35,.35):s.kind==='danger'?red:green;const pulse=s.kind==='danger'?1+.2*Math.sin(t*5):1;bulb.scale.set(.05*pulse,.065*pulse,.05*pulse);}
    p.gem.rotation.y=Math.sin(t*.4+i)*.03;
    if(plan.token==='mote'&&cargo!=='machine')for(const item of p.gem.userData.payload.children)item.userData.mote?.tick(t,dt,kit.camera);
    const turn=p.gem.userData.turn;if(turn){turn.rotation.z=t*(s.kind==='danger'?1.6:.3)+p.kick*2;turn.rotation.x=p.kick;}
    p.gem.position.y=p.baseY+Math.abs(p.kick)*.3;
    p.status.visible=s.kind!=='empty'&&!complete;
    const fraction=Math.max(0,Math.min(1,(s.patience??s.deadline??1)/Math.max(1,(s.deadline??1)-(s.release??0))));
    p.bars.forEach((b,j)=>{b.visible=j<Math.ceil(fraction*5);b.material=s.kind==='danger'?red:green;});
   }else{
    p.status.visible=false;p.gem.position.y=p.baseY+p.kick+(active?.035*Math.sin(t*2+i):0);
    if(p.custom){if(kit.camera)p.gem.quaternion.copy(kit.camera.quaternion);else p.gem.rotation.set(-(shot.elevation??0),shot.yaw??0,0,'YXZ');p.gem.rotateY(.08*Math.sin(t*.9+i));}
    else if(plan.token==='mote'){p.gem.userData.mote.tick(t,dt,kit.camera);p.gem.position.x=.055*Math.sin(t*.9+i);p.gem.position.z=.035*Math.cos(t*.7+i);p.gem.position.y+=.055*Math.sin(t*1.6+i);p.gem.rotation.y=.16*Math.sin(t*.8+i);}
    else if(['star','leaf','gear','bloom','letter'].includes(plan.token)){
     // A spinning edge hides the signal. Keep the face readable after a camera reflow.
     if(kit.camera?.quaternion)p.gem.quaternion.copy(kit.camera.quaternion);
     else p.gem.rotation.set(-(shot.elevation??0),shot.yaw??0,0,'YXZ');
     p.gem.rotateY(.19*Math.sin(t*1.4+i));
     p.gem.rotateZ(plan.token==='gear'?t*.35:.12*Math.sin(t*1.8+i));
    }else p.gem.rotation.y=t*.28+i;
    const glint=p.gem.getObjectByName('reward-glint');if(glint){glint.rotation.z=-t*.5;glint.scale.setScalar(.78+.22*Math.sin(t*3+i));}
    p.switcher.rotation.y=t*.15;p.hazard.rotation.z=p.kick*.5;
   }
   p.halo.scale.setScalar(1+(active?.035*Math.sin(t*3+i):0));
   roots[i].userData.request={duration:s.duration??s.value??null,patience:s.patience??null,done:complete};
   p.wasDone=complete;
  }
  if(state&&slots.length)observed=true;
  if(plan.mode==='switch'){
   const pairs=(state?.links??[]).filter(pair=>Array.isArray(pair)&&pair.length===2&&pair.every(i=>Number.isInteger(i)&&roots[i])&&pair[0]!==pair[1]);
   const directed=new Set(pairs.map(([a,b])=>a+'/'+b)),live=new Set();
   for(const pair of pairs){
    const a=Math.min(...pair),b=Math.max(...pair),key=a+'/'+b;
    if(live.has(key))continue;live.add(key);
    let wire=wires.get(key);
    if(!wire){
     wire=new T.Mesh(wireShape,wireOff);wire.name='connection-'+key;connections.add(wire);wires.set(key,wire);
     const forward=new T.Mesh(arrowShape,cream),backward=new T.Mesh(arrowShape,cream);
     forward.name='forward';backward.name='backward';backward.rotation.z=Math.PI;
     wire.add(forward,backward);wire.userData.arrows=[forward,backward];
    }
    roots[a].getWorldPosition(wireA);roots[b].getWorldPosition(wireB);
    const lift=orbital?.1:.21;
    wireA.y+=lift*roots[a].scale.y;wireB.y+=lift*roots[b].scale.y;
    wireDelta.subVectors(wireB,wireA);
    if(wireDelta.lengthSq()<1e-10){wire.visible=false;continue;}
    const length=wireDelta.length();
    wire.visible=true;wire.position.copy(wireA).add(wireB).multiplyScalar(.5);
    wire.quaternion.setFromUnitVectors(up,wireDelta.clone().normalize());
    const width=orbital?.022:.032;
    wire.scale.set(width,length,width);
    wire.material=slots[a]?.active&&slots[b]?.active?wireOn:slots[a]?.active||slots[b]?.active?wireHalf:wireOff;
    wire.userData.arrows.forEach((arrow,i)=>{
     arrow.visible=directed.has(i?b+'/'+a:a+'/'+b);
     arrow.position.y=i?-.24:.24;arrow.scale.set(3.2,.19/length,3.2);
    });
   }
   for(const [key,wire]of wires)if(!live.has(key))wire.visible=false;
  }
  if(device){
   const progress=slots.length?slots.filter(s=>work?s.done||s.kind==='bonus':s.active).length/slots.length:0;
   const target=state?.outcome==='won'?1:progress;
   opening+=(target-opening)*(1-Math.exp(-Math.max(0,dt||0)*6));
   device.userData.opening=opening;
   dial.forEach((sector,i)=>{sector.material=slots[i]?.active?signal:wireOff;});
   petals.forEach((p,i)=>{p.rotation.x=opening*(orbital?.72:-.96);});
   spindles.forEach((p,i)=>{p.rotation.y+=Math.max(0,dt||0)*(.15+i*.07)*(1+opening);});
   if(core)core.rotation.y=t*.17;
   if(vessel){vessel.position.z=-.5+.65*opening;vessel.position.y=.018*Math.sin(t*1.3)*(1-opening);vessel.rotation.z=.012*Math.sin(t*.9)*(1-opening);vessel.userData.docked=opening>.98;}
  }
 }
 const modelResources=new Set();
 function clearModels(){for(const r of modelResources)r.dispose();modelResources.clear();}
 function model(draw){
  if(!['timing','route'].includes(plan.mode))throw Error('board.model is for timing or route rewards');
  if(typeof draw!=='function')throw Error('Pass a synchronous draw(group,index) function to board.model');
  const owned=new Set(),geometryCopies=new Map(),materialCopies=new Map(),next=[];
  try{
   for(let i=0;i<parts.length;i++){
    const source=new T.Group();source.name='authored-reward';
    const result=draw(source,i);
    if(result?.then)throw Error('board.model draw must be synchronous');
    source.updateMatrixWorld(true);
    const bounds=new T.Box3().setFromObject(source,true),size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
    let meshes=0;source.traverse(o=>{if(o.isMesh)meshes++;});
    if(!meshes||bounds.isEmpty()||![...size,...center].every(Number.isFinite)||size.length()<1e-6)
     throw Error('Draw finite visible mesh geometry in the supplied group');
    // Verify pickup compatibility before replacing anything. Keep independent,
    // owned copies so replacing a target never disposes a material used by the hero.
    const copy=source.clone(true);
    copy.traverse(o=>{
     if(!o.isMesh)return;
     if(!geometryCopies.has(o.geometry)){const g=o.geometry.clone();geometryCopies.set(o.geometry,g);owned.add(g);}
     o.geometry=geometryCopies.get(o.geometry);
     const cloneMaterial=m=>{
      if(!materialCopies.has(m)){const c=m.clone();c.onBeforeCompile=m.onBeforeCompile;c.customProgramCacheKey=m.customProgramCacheKey;materialCopies.set(m,c);owned.add(c);}
      return materialCopies.get(m);
     };
     o.material=Array.isArray(o.material)?o.material.map(cloneMaterial):cloneMaterial(o.material);
    });
    const fit=Math.min(.66/Math.max(size.x,1e-6),.7/Math.max(size.y,1e-6),.6/Math.max(size.z,1e-6));
    const wrapper=new T.Group();wrapper.name='user-reward';wrapper.scale.setScalar(fit);wrapper.position.copy(center).multiplyScalar(-fit);wrapper.add(copy);next.push(wrapper);
   }
  }catch(error){for(const r of owned)r.dispose();throw error;}
  // Commit all targets together. A failing draw leaves the current game visible.
  clearModels();for(const r of owned)modelResources.add(r);
  parts.forEach((p,i)=>{p.gem.clear();p.gem.add(next[i]);p.custom=true;p.gem.scale.setScalar(1);p.gem.position.set(0,p.baseY,0);p.gem.userData.customModel=true;});
  return {count:parts.length,span:[.66,.7,.6],forward:'+z'};
 }
 function reflow(next){
  if(next.slots?.length!==roots.length)throw Error('Keep slot count fixed during reflow');
  if(dial.length){
   const bearing=([x,,z])=>Math.atan2(-z,x);
   const rotation=bearing(next.slots[0])-bearing(shot.slots[0]);
   dial.forEach(s=>{s.rotation.z=rotation;});
  }
  parts.forEach(p=>{if(orbital)p.switcher.rotation.x=0;});
 }
 tick(0,0,null);
 return {roots,device,tick,reflow,model,dispose(){
  if(disposed)return;disposed=true;clearModels();clearDispatch();roots.forEach(r=>r.removeFromParent());device?.removeFromParent();connections.removeFromParent();
  for(const r of resources)r.dispose();resources.clear();
 }};
}
