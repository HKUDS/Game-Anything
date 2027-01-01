// Local orchestration only. Game rules belong to the author in sketch.mjs.
import {anatomy} from './anatomy.mjs';
import {rig} from './rig.mjs';
import {world} from './world.mjs';
import {visibility} from './visibility.mjs';

export function composer(T,kit,art,canvas){
  let current,input=0;
  const at=v=>v?.isObject3D?v.getWorldPosition(new T.Vector3()):
    v?.isVector3?v.clone():Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)?new T.Vector3(...v):null;
  function compose(options={}){
    if(current)throw Error('Use one stage per canvas. Add more forms to that stage.');
    const objects=new Map(),marks=new Map(),chains=new Map(),undo=[];
    const layout=world(T,kit,options),motion=rig(T,kit,options);
    const probe=visibility(T,kit,{canvas});
    const names=Array.isArray(options.focus)?options.focus:options.focus?[options.focus]:[];
    let fitted=false,landmarks=[],audio,muted=!!options.muted;
    const events=[],sounds=new Set(),creatures=[];
    const reduced=options.reducedMotion??globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    function check(id){
      if(typeof id!=='string'||!id.trim()||objects.has(id)||marks.has(id)||chains.has(id))
        throw Error('Expected a unique object name, received '+id);
    }
    function track(id,node){
      // Builders register their own nodes. Reaffirming the same identity is safe.
      if(objects.has(id)&&objects.get(id)===node)return node;
      check(id);
      if(!node?.isObject3D)throw Error(id+' needs a Three.js object');
      objects.set(id,node);fitted=false;
      return node;
    }
    function lookup(id){
      return objects.get(id)??marks.get(id)??(typeof id==='string'&&id.endsWith('.top')?objects.get(id.slice(0,-4))?.top:null);
    }
    function get(id){
      const node=lookup(id);
      if(!node)throw Error('Unknown point '+id+'. Define it before fit() or point().');
      return node;
    }
    function mark(id,v){
      check(id);
      const p=v?.isObject3D?v:at(v);
      if(!p)throw Error('Invalid point '+id);
      marks.set(id,p);
      return p;
    }
    function form(id,opts={}){
      check(id);
      const support=typeof opts.support==='string'&&opts.support!=='ground'?get(opts.support):opts.support;
      const node=motion.form(id,{surface:layout.surface,...opts,support});
      return track(id,node);
    }
    function chain(id,opts={}){
      check(id);check(id+'.tip');
      const root=typeof opts.root==='string'?get(opts.root):opts.root;
      const arm=motion.chain(id,{...opts,root});
      chains.set(id,arm);
      track(id+'.tip',arm.tip);
      return arm;
    }
    // Missing focus is an author error. Keep the first automatic preview visible
    // while reporting it. Explicit fit, repair and point requests stay strict.
    const framingIssues=[];
    function fit(){return frameSubjects(false)}
    function frameSubjects(preview){
      fitted=false;
      if(!preview)for(const id of names)get(id);
      framingIssues.length=0;
      const requested=names.filter(id=>{
        if(!preview||lookup(id))return true;
        framingIssues.push({code:'missing-focus',severity:'conflict',object:id,
          path:'focus',suggestion:'Register the visible object with stage.track before fit.'});
        return false;
      });
      landmarks=(requested.length?requested:[...objects.keys()]).map(id=>{
        const point=get(id);
        const tip=typeof id==='string'&&id.endsWith('.tip')&&chains.has(id.slice(0,-4));
        return {id,object:tip?point.parent:point};
      });
      for(const {id,object} of landmarks)if(!object.isObject3D)throw Error('Focus '+id+' must be visible geometry');
      layout.fit([...objects.values(),...[...chains.values()].map(c=>c.group)],landmarks.map(x=>x.object));fitted=true;
      return layout.camera();
    }
    // Only explicitly movable decorations may be adjusted. Never move gameplay nodes.
    const decorations=new Map();
    function decorate(id,node,{locked=false,allowHide=false}={}){
      check(id);
      if(!node?.isObject3D||[...objects.values()].includes(node))throw Error('Use a separate decorative object');
      const existing=node.userData.visibility??{};
      locked=locked||!!existing.locked;
      node.userData.visibility={...existing,decoration:true,locked,allowHide:allowHide&&!locked};
      decorations.set(id,{node,locked});
      marks.set(id,node);
      return node;
    }
    function move(id,position){
      const entry=decorations.get(id),p=at(position);
      if(!entry||entry.locked||!p)throw Error('Cannot move protected or missing decoration '+id);
      const {node}=entry;
      for(const obj of objects.values())for(let n=obj;n;n=n.parent)if(n===node)
        throw Error('Decoration contains gameplay object '+id);
      const before=node.position.clone();
      node.position.copy(node.parent?node.parent.worldToLocal(p):p);
      const change={id,before,after:node.position.clone()};
      undo.push(change);
      return {id,before:before.toArray(),after:change.after.toArray(),space:'local'};
    }
    function revert(){
      const change=undo.at(-1);
      if(!change)return false;
      const {node}=decorations.get(change.id);
      if(!node.position.equals(change.after))throw Error('Preserved a later edit to '+change.id);
      node.position.copy(change.before);undo.pop();return true;
    }
    function repair(phase='play'){
      if(!fitted||framingIssues.length)fit();
      const allow=[];
      for(const {node,locked} of decorations.values()){
        if(locked)continue;
        let containsGameplay=false;
        for(const obj of objects.values())for(let n=obj;n;n=n.parent)if(n===node)containsGameplay=true;
        if(!containsGameplay)allow.push(node);
      }
      return probe.propose(landmarks,{phase,input,seed:options.seed??17},{allow});
    }
    function inspect(phase='play'){
      const sample=probe.inspect(landmarks,{phase,input,seed:options.seed??17});
      return {...sample,issues:[...framingIssues,...motion.issues,...layout.issues,...sample.issues]};
    }
    function emit(type,point){
      events.push({type,input,time:performance.now(),at:point?.toArray()});
      if(events.length>32)events.shift();
    }
    function unlock(){
      if(muted||!globalThis.AudioContext)return;
      try{
        audio??=new AudioContext();
        if(audio.state==='suspended')audio.resume().catch(()=>{});
      }catch{} // Visual feedback is independent of device audio.
    }
    function react(type,{tip,part,color}={}){
      const point=at(tip??part),miss=['lost','miss','fail'].includes(type);
      emit(type,point);
      if(point&&!reduced)art.burst(point,color??(miss?0xff7957:0xffed89));
      if(!muted&&audio?.state==='running'){
        const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;
        o.type=miss?'triangle':'sine';
        o.frequency.setValueAtTime(miss?190:380,t);
        o.frequency.exponentialRampToValueAtTime(miss?70:840,t+.105);
        g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(.08,t+.006);
        g.gain.exponentialRampToValueAtTime(.0001,t+.15);
        o.connect(g).connect(audio.destination);o.onended=()=>sounds.delete(o);
        sounds.add(o);o.start(t);o.stop(t+.16);
      }
    }
    function silence(){for(const o of sounds)o.stop();sounds.clear()}
    function reset(){
      motion.reset();for(const c of creatures)c.reset();silence();art.stopBurst();emit('reset');
    }
    // A variable-radius sweep along a local path. Reuse it for legs, pipes,
    // fins or horns. Bind accessories to ring anchors, never to the world.
    const sweeps=[];
    function sweep(id,{parent=kit.scene,path,radii,color=0xeb793d,accent,flatten=1}={}){
      check(id);
      if(!parent?.isObject3D||!Array.isArray(path)||path.length<2||
        !Array.isArray(radii)||radii.length!==path.length||!Number.isFinite(flatten)||flatten<=0||
        !radii.every(v=>Number.isFinite(v)&&v>0))throw Error(id+' needs local points and matching positive radii');
      const points=path.map(p=>{
        if(!Array.isArray(p)||!at(p))throw Error(id+' requires local XYZ triples');
        return at(p);
      });
      if(points.some((p,i)=>i&&p.distanceToSquared(points[i-1])<1e-10))throw Error('Repeated sweep point '+id);
      const group=kit.joint(parent,points[0].toArray());
      group.name=id;
      const curve=new T.CatmullRomCurve3(points.map(p=>p.clone().sub(points[0])));
      const steps=(points.length-1)*8,sides=16;
      const geom=new T.TubeGeometry(curve,steps,1,sides,false);
      const attr=geom.attributes.position,colors=[],tint=new T.Color(color);
      for(let i=0;i<=steps;i++){
        const center=curve.getPointAt(i/steps),u=curve.getUtoTmapping(i/steps)*(radii.length-1);
        const k=Math.min(Math.floor(u),radii.length-2);
        const radius=T.MathUtils.lerp(radii[k],radii[k+1],u-k);
        const band=accent!=null&&i>0&&i<steps&&i%8===0?new T.Color(accent):tint;
        for(let j=0;j<=sides;j++){
          const theta=j*Math.PI*2/sides;
          const p=center.clone().addScaledVector(geom.normals[i],-Math.cos(theta)*radius)
            .addScaledVector(geom.binormals[i],Math.sin(theta)*radius*flatten);
          attr.setXYZ(i*(sides+1)+j,p.x,p.y,p.z);colors.push(...band.toArray());
        }
      }
      geom.setAttribute('color',new T.Float32BufferAttribute(colors,3));
      geom.computeVertexNormals();
      const mat=kit.finish(0xffffff,.54).clone();mat.vertexColors=true;
      const tube=new T.Mesh(geom,mat);tube.castShadow=tube.receiveShadow=true;group.add(tube);
      const cap=kit.finish(color,.54);
      for(const i of [0,steps]){
        const r=radii[i===0?0:radii.length-1];
        const end=kit.oval(group,cap,curve.getPointAt(i/steps).toArray(),[r*2,r*2*flatten,r*2]);
        end.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(geom.normals[i],geom.binormals[i],geom.tangents[i]));
      }
      group.tip=kit.joint(group,curve.getPoint(1).toArray());
      sweeps.push(geom,mat,{dispose:()=>group.removeFromParent()});
      return track(id,group);
    }
    function actor(id,opts={}){
      check(id);
      const hero=art.actor(opts);
      track(id,hero.root);sweeps.push({dispose:()=>hero.root.removeFromParent()});
      return hero;
    }
    function creature(id,opts={}){
      check(id);
      const animal=anatomy(T,kit,opts);
      const {position,rotation,scale}=animal.root;
      Object.assign(animal,{group:animal.root,position,rotation,scale});
      track(id,animal.root);
      creatures.push(animal);
      return animal;
    }
    const api={T,THREE:T,scene:kit.scene,camera:kit.camera,form,chain,actor,creature,sweep,repair,fit,mark,track,point:id=>at(get(id)),decorate,move,revert,
      inspect,react,reset,events,mute(on=true){muted=!!on;if(muted)silence();else unlock()},
      get issues(){return [...framingIssues,...motion.issues,...layout.issues]},
      dispose(){if(current?.api!==api)return;reset();for(const res of [...sweeps,...creatures])res.dispose();audio?.close();motion.dispose();layout.dispose();current=undefined}};
    current={api,unlock,tick(t,dt,outcome){
      if(!fitted)frameSubjects(true);
      layout.tick(t,dt);
      for(const c of creatures)c.tick(t,dt,outcome);
      motion.tick(t,dt);
    },camera:()=>layout.camera()};
    return api;
  }
  return {compose,press(){input++;current?.unlock()},tick(t,dt,outcome){current?.tick(t,dt,outcome)},
    camera:()=>current?.camera(),inspect:phase=>current?.api.inspect(phase)};
}
