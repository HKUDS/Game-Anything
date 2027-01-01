// Keep decisions, controls and rendering separate. Rules own the only mutable board.
import {createRules} from './rules.mjs';
import {makeChassis} from './chassis.mjs';
import {spawnHero} from './cast.mjs';
import {buildBoard} from './pieces.mjs';
import {decorate} from './sculpt.mjs';
import {finishScene} from './finish.mjs';
import {legend} from './interface.mjs';
import {dress} from './habitat.mjs';

import {composeShot,frameShot,directScene,stageShot} from './composition.mjs';

// Tell the player what their last choice did. Never infer urgency from wall time
// in a turn-based game. A deadline with no slack is still a viable order.
export function decisionPressure(state){
  if(state.outcome!=='playing')return;
  if(state.mode==='queue'){
    const open=state.slots.filter(s=>s.active&&Number.isFinite(s.patience));
    if(open.some(s=>s.patience<=s.value))return 'urgent';
    if(open.length>1)return 'consider';
  }
  if(state.remaining===1)return 'urgent';
  if(state.event?.kind==='miss')return 'consider';
}

// Local grounding, without a texture or a second render pass. Pools project
// onto the habitat plane, never onto the actor, labels or picking surfaces.
export function groundLight({T,kit,hero,plan,board}){
  if(!plan.renderStyle||plan.renderStyle==='auto')return;
  const water=['coast','lagoon'].includes(plan.scenery);
  const fixture=plan.mode==='switch';
  const group=new T.Group();
  group.name='ground-light';
  kit.scene.add(group);
  const plane=new T.PlaneGeometry(2,2);
  function pool(luminous){
    const material=new T.ShaderMaterial({
      transparent:true,depthWrite:false,toneMapped:false,
      blending:luminous?T.AdditiveBlending:T.NormalBlending,
      uniforms:{strength:{value:0},color:{value:new T.Color(luminous?0xffb24c:0x182033)},clock:{value:0}},
      vertexShader:`varying vec2 site;
        void main(){site=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 site;
        uniform float strength,clock;
        uniform vec3 color;
        void main(){
          float f=max(0.,1.-dot(site,site));
          float ripple=${luminous&&water?'0.68+0.32*sin(site.y*62.+sin(site.x*9.)+clock*2.)':'1.'};
          gl_FragColor=vec4(color,strength*f*f*ripple);
          #include <colorspace_fragment>
        }`
    });
    const mesh=new T.Mesh(plane,material);
    mesh.rotation.x=-Math.PI/2;
    mesh.raycast=()=>{};
    group.add(mesh);
    return mesh;
  }
  const contact=hero&&pool(false);
  const lamps=fixture?board.roots.map(()=>pool(true)):[];
  return (shot,state,t,pulse)=>{
    const y=kit.scene.getObjectByName('terrain.floor')?.position.y;
    group.visible=Number.isFinite(y);
    if(!group.visible)return;
    if(contact){
      const p=hero.root.position;
      contact.position.set(p.x,y+.009,p.z);
      contact.scale.set(1.38*shot.scale,1.03*shot.scale,1);
      const air=plan.shape?.support==='air'||plan.body==='glider'||plan.body==='swimmer';
      contact.material.uniforms.strength.value=(air?.18:.38)*(1-pulse*.65);
    }
    lamps.forEach((lamp,i)=>{
      const p=board.roots[i].position;
      lamp.visible=!!state.slots[i]?.active;
      lamp.position.set(p.x,y+.012,p.z+(water?.48:0));
      lamp.scale.set(shot.size*(water?.72:1.13),shot.size*(water?1.88:1.13),1);
      lamp.material.uniforms.strength.value=plan.light==='night'?.62:.34;
      lamp.material.uniforms.clock.value=t;
    });
  };
}

// The board supplies the same landing plane, motion and target as for a living actor.
export function vehicleHero({T,plan,kit,stage,shot}){
  const vehicle=makeChassis({T,plan});
  const {root}=vehicle;
  root.name='hero';root.userData.shape={...plan.shape};
  const span=new T.Box3().setFromObject(root,true).getSize(new T.Vector3());
  root.scale.setScalar(Math.min(2.35/span.y,3.24/Math.hypot(span.x,span.z)));
  root.position.y=-1.64;
  kit.scene.add(root);
  function dispose(){root.removeFromParent();vehicle.dispose();}
  try{stage.track('hero',root);}catch(error){dispose();throw error;}
  let side=plan.mirror?-1:1;
  function reset(){
    side=plan.mirror?-1:1;
    root.rotation.y=shot.yaw+side*.78;
    vehicle.update(0,0,0,0);
  }
  reset();
  return {root,body:'machine',feature:'none',reset,dispose,
    reflow(next){shot=next;root.rotation.y=shot.yaw+side*.78;},
    act(direction){if(direction)side=Math.sign(direction);},
    tick(t,dt,state,pulse,still){
      const yaw=shot.yaw+side*.78;
      root.rotation.y+=(yaw-root.rotation.y)*(still?1:1-Math.exp(-dt*12));
      const miss=state.event?.kind==='miss'||state.outcome==='lost';
      vehicle.update(still?0:t,miss?0:pulse,miss?pulse:0,Number(state.outcome==='won'));
    }
  };
}

export function startGame({T,kit,art,plan,state,canvas,makeRules=createRules,setup,animate,arrangeScene}){
  const {count,layout,scenery}=directScene(plan);
  plan={...plan,count,layout,scenery};
  const rules=makeRules(plan);
  // The host budgets text across every input in a replay. Publish the board
  // labels and results compactly. gameState retains all geometry and job data.
  window.__GA__??={};
  window.__GA__.state=()=>{
    const {slots,links,hint,subject,body,feature,...decision}=state;
    return {...decision,slots:slots.map(s=>s.label)};
  };
  const aspect=()=>canvas.clientWidth/Math.max(1,canvas.clientHeight);
  const direct=ratio=>arrangeScene?stageShot(plan,ratio,arrangeScene):composeShot(plan,ratio);
  let ratio=aspect(),shot=direct(ratio);
  const stage=art.compose({title:plan.title,seed:plan.seed,style:{light:plan.light},
    space:{setting:'custom',density:0},lettering:'print',yaw:shot.yaw,elevation:shot.elevation,lockCamera:true});
  const context={T,kit,art,stage,plan,shot};
  const world=dress(context),hero=plan.body==='machine'&&plan.shape?.drive?vehicleHero(context):spawnHero({...context,decorate});
  // Use the set's resolved material even when the designer left it implicit.
  const surface=world.root?.userData?.surface;
  const board=buildBoard(surface&&!plan.surface?{...context,plan:{...plan,surface}}:context);
  const grounding=groundLight({T,kit,hero,plan,board});
  const root=hero?.root,natural=root?.scale.x,base=(root?.position.y??-1.64)+1.64;
  const route=plan.mode==='route';
  const points=board.roots.map(()=>new T.Vector3()),location=new T.Vector3(),start=new T.Vector3();
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hud=legend(plan,key=>press(0,0,key));
  const travel=.45;
  let selection=null,muted=false,age=1,landing=false;
  Object.assign(context,{hero,board,world,state});
  const reaction=Object.create(state);
  function update(){
    Object.assign(state,rules.state,{selection,muted,subject:plan.subject,body:plan.body,feature:plan.feature,
      layout:shot.layout,scenery:shot.scenery});
    reaction.pressure=still?undefined:decisionPressure(state);
    // Publish rule outcomes immediately, but announce arrival only at touchdown.
    landing=!!root&&route&&!still&&age<travel&&state.outcome==='won';
    hud.render(state,landing);
  }
  function anchor(){
    if(route){
      const node=board.roots[state.cursor];
      location.copy(node.position);
      location.y+=(node.userData.landingHeight??.12)*shot.size;
    }else location.fromArray(shot.hero);
    location.y+=base*shot.scale;
    return location;
  }
  function arrange(first=false){
    if(!first){
      ratio=aspect();shot=context.shot=direct(ratio);
      for(const layer of [world,hero,board])layer?.reflow?.(shot);
    }
    const {width,aim}=frameShot(shot,plan,ratio);
    art.shot={width,aim:new T.Vector3(...aim),yaw:shot.yaw,elevation:shot.elevation};
    board.roots.forEach((r,i)=>{
      r.position.fromArray(shot.slots[i]);r.scale.setScalar(shot.size);
    });
    if(board.device){
      board.device.position.fromArray(shot.device);board.device.scale.setScalar(shot.deviceScale);
    }
    if(root){
      root.scale.setScalar(natural*shot.scale);
      root.position.copy(anchor());
      start.copy(root.position);
    }
    age=1;
    if(first){setup?.(context);finishScene(context)}
    board.tick(0,0,state);
    stage.fit();
  }
  update();arrange(true);

  // Lift a real pickup, preserving its model and transform. Never move the hit
  // surface or the rule cursor to simulate a successful catch.
  const catches=plan.mode==='timing'&&root&&!still&&plan.contact!=='static';
  const pickups=catches?board.roots.map(r=>r.getObjectByName('reward')):[];
  const grip=new T.Vector3(),from=new T.Vector3();
  const arms=root?.getObjectsByProperty('name','arm')??[];
  // Read the posed socket on every frame. The face turns independently of the torso.
  const paws=root?.getObjectsByProperty('name','paw-grip')??[];
  const tip=catches&&root.getObjectByName('grip-tip');
  let held;
  function release(){
    if(held)held.model.removeFromParent();
    held=null;
  }
  function catchTarget(i){
    const source=pickups[i];
    if(!source?.visible)return;
    const model=source.clone();
    model.name='catch-in-flight';
    source.getWorldPosition(from);source.getWorldScale(model.scale);
    source.getWorldQuaternion(model.quaternion);
    kit.scene.add(model);model.position.copy(from);
    const side=Math.sign(from.x-root.position.x)||1;
    held={model,side,paw:paws.find(p=>p.userData.side===side),scale:model.scale.clone(),arm:arms.find(a=>Math.sign(a.position.x)===side)};
  }
  function animateCatch(){
    for(const [i,pickup]of pickups.entries()){
      if(!pickup?.visible)continue;
      const distance=Math.min(1,Math.abs(i-state.cursor));
      pickup.position.y+=distance*distance*(shot.portrait?.45:.92);
    }
    if(!held)return;
    if(age>.58){release();return}
    const {model,side,arm,scale}=held;
    const u=Math.min(1,age/.24),ease=1-(1-u)**2;
    if(held.paw)held.paw.getWorldPosition(grip);
    else if(tip)tip.getWorldPosition(grip);
    else if(arm)arm.localToWorld(grip.set(side*.85,.29,.52));
    else if(hero?.surface)root.localToWorld(grip.copy(hero.surface(.978,Math.PI/2).point));
    else root.localToWorld(grip.set(side*.5,1.16,1.42));
    model.position.lerpVectors(from,grip,ease);
    model.position.y+=Math.sin(u*Math.PI)*.51*shot.scale;
    model.scale.copy(scale).multiplyScalar((1-.29*ease)*Math.min(1,(.58-age)/.18));
  }
  function targetAt(x,y){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const badge=hud.badgeAt((1+x)*w/2,(1+y)*h/2);
    if(badge>=0)return badge;
    const picked=art.pick(x,y,board.roots);
    if(picked)return board.roots.indexOf(picked);
    const reach=Math.max(25,.62*shot.size*w/art.shot.width);
    let distance=reach,found=-1;
    for(const [i,p] of points.entries()){
      const d=Math.hypot((x-p.x)*w/2,(y+p.y)*h/2);
      if(d<distance){distance=d;found=i}
    }
    return found;
  }
  function press(x,y,key){
    if(document.activeElement?.tagName==='BUTTON'){
      if(key==='Enter')return;
      if(key==='Space'){document.activeElement.click();return}
    }
    if(key==='KeyM'){muted=!muted;stage.mute(muted);update();return}
    if(state.outcome==='playing'&&key.startsWith('Arrow')){
      const i=selection??Math.round(state.cursor??0);
      // Prefer the nearest target in the direction pressed, not its array neighbor.
      let best=Infinity,next=(i+(x||y)+count)%count;
      for(const [j,p] of points.entries()){
        const dx=(p.x-points[i].x)*ratio,dy=points[i].y-p.y,dot=dx*x+dy*y;
        const rank=(dx*dx+dy*dy)/dot;
        if(dot>0&&rank<best){best=rank;next=j}
      }
      selection=next;update();return;
    }
    let index;
    if(key==='Pointer'){
      index=state.outcome==='playing'?targetAt(x,y):-1;
      if(index===-1&&state.outcome==='playing'&&plan.mode!=='timing')return;
    }else if(/^(Digit|Numpad)?[1-7]$/.test(key)){
      index=Number(key.at(-1))-1;if(index>=count)return;
    }else if(key==='Wait')index=-1;
    else if(key==='Space'||key==='Enter'||key.startsWith('Arrow'))index=selection??-1;
    else return;
    selection=null;
    rules.press(index);
    const {kind,index:i}=rules.state.event;
    release();
    if(catches&&(kind==='hit'||kind==='won'))catchTarget(i);
    age=0;
    if(root)start.copy(root.position);
    if(kind==='reset'){
      stage.reset();hero?.reset();age=1;
    }else{
      const target=board.roots[i];
      if(target){
        const point=target.localToWorld(location.fromArray(target.userData.contact??[0,.56,0]));
        stage.react(kind,{part:point});
        hero?.act(Math.sign(point.x-start.x));
      }
    }
    update();
    board.tick(0,0,state);
  }
  function advance(dt){
    rules.tick(dt);state.cursor=rules.state.cursor;
  }
  if(plan.mode==='timing'){
    // Drive both the visible needle and hit detection from the same clock.
    let last;
    art.beforeView=at=>{
      advance(Math.max(0,Math.min(.1,(at-(last??at))/1000)));
      last=at;
    };
    art.betweenViews=at=>{
      art.beforeView(at);
      hud.position(points,state,shot.size*canvas.clientWidth/art.shot.width);
    };
  }
  function tick(t,dt){
    if(aspect()!==ratio)arrange();
    if(plan.mode!=='timing')advance(dt);
    age+=dt;
    if(root){
      const f=still?1:Math.min(1,age/travel),pulse=Math.sin(f*Math.PI);
      const target=board.roots[state.event?.index??Math.round(state.cursor??(count-1)/2)];
      const focus=route?board.roots[state.cursor+(plan.mirror?-1:1)]??target:target;
      const end=anchor();
      root.position.lerpVectors(start,end,f*f*(3-2*f));
      if(focus)hero.face?.(focus.position.x-end.x,focus.position.z-end.z);
      if(!route&&target){
        const reach=state.outcome==='lost'?-.08:plan.mode==='timing'?.34:.12;
        root.position.x+=(target.position.x-end.x)*reach*pulse;
        root.position.z+=(target.position.z-end.z)*reach*pulse;
      }
      root.position.y+=pulse*(state.outcome==='lost'?.05:route?.61:.15);
      hero.tick(t,dt,reaction,still?0:pulse,still);
    }
    if(landing&&age>=travel){landing=false;hud.render(state)}
    world.tick(t,dt,state);board.tick(t,dt,state);
    grounding?.(shot,state,still?0:t,still?0:Math.sin(Math.PI*Math.min(1,age/travel)));
    if(catches)animateCatch();
    animate?.(context,t,dt);
  }
  function project(){
    for(const [i,node] of board.roots.entries()){
      const p=points[i].fromArray(node.userData.contact??[0,.51,0]);
      node.localToWorld(p).project(kit.camera);
    }
    hud.position(points,state,shot.size*canvas.clientWidth/art.shot.width);
  }
  return {press,tick,project};
}
