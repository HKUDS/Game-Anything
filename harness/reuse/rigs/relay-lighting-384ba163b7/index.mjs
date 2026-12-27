// Host implementation. Only constructor parameters come from the source work.
// Nothing from a submission is evaluated or loaded as a script.
export function mount({THREE:T,scene,camera},profile){
 const group=new T.Group(),before={fog:scene.fog,fov:camera.fov,near:camera.near,far:camera.far,position:camera.position.clone(),rotation:camera.quaternion.clone()};
 const fog=profile.fog&&new T.FogExp2(profile.fog.tint,profile.fog.density);
 for(const spec of profile.lights){
  const lamp=spec.kind==='HemisphereLight'?new T.HemisphereLight(...spec.args):new T.DirectionalLight(...spec.args);
  if(spec.position)lamp.position.set(...spec.position);
  group.add(lamp);
 }
 let active=false;
 function light(power=1){
  if(!Number.isFinite(power)||power<0||power>4)throw Error('Expected light power 0..4');
  if(!active){scene.add(group);active=true;if(fog)scene.fog=fog}
  group.children.forEach((o,i)=>o.intensity=power*profile.lights[i].args.at(-1));
 }
 function frame(roots,eye=[0,.32,1],margin=1.2){
  if(!Array.isArray(roots)||!roots.length||!Array.isArray(eye)||eye.length!==3||!eye.every(Number.isFinite)||!Math.hypot(...eye)||!(margin>=1&&margin<=5))throw Error('Expected subject roots, eye direction and padding');
  const box=new T.Box3();
  for(const r of roots){
   if(!r?.isObject3D)throw Error('Expected a Three.js object');
   r.updateWorldMatrix(true,true);box.expandByObject(r);
  }
  const {center,radius}=box.getBoundingSphere(new T.Sphere());
  if(!Number.isFinite(radius)||radius<=0||!center.toArray().every(Number.isFinite))throw Error('Empty subject bounds');
  light();
  camera.fov=profile.camera?.fov??before.fov;
  const half=Math.atan(Math.tan(camera.getEffectiveFOV()*Math.PI/360)*Math.min(1,camera.aspect));
  const distance=radius*margin/Math.sin(half);
  camera.near=Math.min(before.near,(distance-radius)/2);camera.far=Math.max(before.far,distance+radius*2);
  camera.position.set(...eye).setLength(distance).add(center);
  camera.lookAt(center);camera.updateProjectionMatrix();camera.updateMatrixWorld();
  return {center:center.toArray(),radius,distance};
 }
 // Optional display layout, using the reviewed place() ABI. The caller
 // chooses subjects, relative sizes and depth. Return actual gameplay anchors.
 function arrange(items,eye,margin){
  if(!Array.isArray(items)||!items.length||new Set(items.map(x=>x.item.root)).size!==items.length||
     !items.every(({item,size,depth=0,yaw=0})=>typeof item.place==='function'&&item.root?.isObject3D&&
       Number.isFinite(size)&&size>0&&Number.isFinite(depth)&&Number.isFinite(yaw)))throw Error('Use separate placeable instances and positive sizes');
  const gap=Math.max(...items.map(o=>o.size))*.07;
  let x=-(items.reduce((total,o)=>total+o.size,0)+gap*(items.length-1))/2;
  const anchors=items.map(({item,size,depth=0,yaw=0})=>{
   const point=[x+size/2,0,depth];
   item.place(...point,size,yaw);x+=size+gap;
   return point;
  });
  return {...frame(items.map(o=>o.item.root),eye,margin),anchors};
 }
 function dispose(){
  group.removeFromParent();
  if(fog&&scene.fog===fog)scene.fog=before.fog;
  if(active){
   camera.position.copy(before.position);camera.quaternion.copy(before.rotation);
   camera.near=before.near;camera.far=before.far;camera.fov=before.fov;camera.updateProjectionMatrix();camera.updateMatrixWorld();
  }
  active=false;
 }
 return {light,frame,arrange,lightGroup:group,dispose};
}

export function create(ctx){return mount(ctx,{"lights":[{"kind":"HemisphereLight","args":[10075610,2438208,1.21],"lines":[[33,33],[38,38]]},{"kind":"DirectionalLight","args":[14020351,2.8],"position":[7,8,-5],"lines":[[34,34],[38,38],[35,35]]},{"kind":"DirectionalLight","args":[16760187,0.69],"position":[-8,3,5],"lines":[[36,36],[38,38],[37,37]]},{"kind":"DirectionalLight","args":[16763783,1.05],"position":[-5,4,-4],"lines":[[41,41],[42,42],[42,42]]}],"camera":{"fov":58,"lines":[31,31]},"fog":{"owner":"scene","tint":5796737,"density":0.012,"lines":[32,32]}})}
