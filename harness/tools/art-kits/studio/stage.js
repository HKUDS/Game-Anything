// Reuse one WebGL context for thumbnails, turntable, and frame exports.
export function turntable(T,{retain=false}={}){
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(30,1,.01,100);
  const rig=new T.Group();
  scene.add(rig,new T.HemisphereLight(0xfff9e9,0xc6c4de,1.55));
  const key=new T.DirectionalLight(0xfff1d5,2.05);
  key.position.set(3,6,4);
  key.castShadow=true;
  Object.assign(key.shadow.camera,{left:-2,right:2,top:2,bottom:-2,near:.1,far:16});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(1024,1024);key.shadow.normalBias=.009;
  const rim=new T.DirectionalLight(0xc5eaff,1.4);rim.position.set(-3,2,-4);
  const floor=new T.Mesh(new T.PlaneGeometry(10,10),new T.ShadowMaterial({opacity:.16}));
  floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;
  scene.add(key,rim,floor);
  // Studio softboxes for reflections on polished surfaces.
  const w=256,h=128,data=new Float32Array(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const soft=(x>18&&x<48&&y>48&&y<93)||(x>140&&x<165&&y>63&&y<88);
    const k=soft?3.5:(y>70?.49:y<51?.18:.035);
    data.set([k,k*.98,k*.94,1],4*(y*w+x));
  }
  const env=new T.DataTexture(data,w,h,T.RGBAFormat,T.FloatType);
  env.mapping=T.EquirectangularReflectionMapping;env.needsUpdate=true;
  scene.environment=env;scene.environmentIntensity=.53;
  let active,model,resolution;
  const models=new Map();
  function clear(){
    model?.dispose?.();
    const resources=new Set();
    function collect(o){
      if(o.geometry)resources.add(o.geometry);
      for(const m of [].concat(o.material??[])){
        resources.add(m);
        for(const v of Object.values(m))if(v?.isTexture)resources.add(v);
      }
    }
    rig.traverse(collect);
    if(model?.draw)model.root.traverse(collect);
    resources.forEach(r=>r.dispose());rig.clear();
  }
  function draw(item,t,size=512,yaw=0){
    if(active!==item){
      if(retain)rig.clear();
      else clear();
      active=item;
      if(models.has(item)){
        const saved=models.get(item);
        model=saved.model;
        if(saved.normalize)rig.add(saved.normalize);
        if(saved.normalize)floor.position.y=saved.floorY;
      }else{
        model=item.build(T);
        if(model.draw){
          if(retain)models.set(item,{model});
        }else{
          const root=model.root;
          const box=new T.Box3().setFromObject(root,true);
          const center=box.getCenter(new T.Vector3());
          const radius=box.getBoundingSphere(new T.Sphere()).radius;
          const normalize=new T.Group();
          normalize.add(root);
          normalize.scale.setScalar(1/radius);normalize.position.copy(center).multiplyScalar(-1/radius);
          rig.add(normalize);
          floor.position.y=(box.min.y-center.y)/radius-.006;
          if(retain)models.set(item,{model,normalize,floorY:floor.position.y});
        }
      }
      camera.position.set(4,3,7).setLength(item.group==='materials'?3.05:4.5);
      camera.lookAt(0,0,0);
    }
    if(size!==resolution){renderer.setSize(size,size,false);resolution=size;}
    rig.rotation.y=yaw;
    model.update(t,yaw);
    if(model.draw)model.draw(renderer);
    else renderer.render(scene,camera);
    return renderer.domElement;
  }
  function dispose(){
    if(retain){
      rig.clear();
      for(const saved of models.values()){
        model=saved.model;
        if(saved.normalize)rig.add(saved.normalize);
        clear();
      }
      models.clear();
    }else clear();
    key.shadow.dispose();floor.geometry.dispose();floor.material.dispose();env.dispose();renderer.dispose();
  }
  return {draw,dispose};
}

export function render(canvas,item,t,stage,yaw=0){
  const c=canvas.getContext('2d'),n=canvas.width;
  c.clearRect(0,0,n,n);c.save();
  if(item.build)c.drawImage(stage.draw(item,t,n,yaw),0,0);
  else{
    c.scale(n/512,n/512);
    item.draw(c,t);
  }
  c.restore();
}
