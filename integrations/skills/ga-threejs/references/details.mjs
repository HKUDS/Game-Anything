// Fit simple solids in local coordinates. Every size is the FULL extent before
// rotation. Keep the pivot on a separate Group and never scale its children twice.
export function workshop(T) {
  const vector=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
  function solid(parent,geometry,material,center,size,rotation=[0,0,0]){
    if(!vector(center)||!vector(size)||!vector(rotation)||!material?.isMaterial)
      throw Error('Use a material and [x,y,z] triples for centre, full size and Euler angles');
    if(!geometry.boundingBox)geometry.computeBoundingBox();
    const bounds=geometry.boundingBox;
    const span=bounds.getSize(new T.Vector3());
    if(![span.x,span.y,span.z,...size].every(n=>Number.isFinite(n)&&n>0))
      throw Error('Use three positive dimensions on a solid with nonzero volume');
    const mesh=new T.Mesh(geometry,material);
    mesh.scale.set(...size).divide(span);
    mesh.rotation.set(...rotation);
    // An extrusion may start at z=0. Account for that offset after rotation.
    const offset=bounds.getCenter(new T.Vector3()).multiply(mesh.scale).applyQuaternion(mesh.quaternion);
    mesh.position.set(...center).sub(offset);
    mesh.castShadow=mesh.receiveShadow=true;
    parent.add(mesh);
    return mesh;
  }

  // Ring of light around a casing. Pass the same geometry to every repeated part.
  function casing(width,height,depth,radius){
    if(![width,height,depth,radius].every(Number.isFinite))throw Error('Missing casing dimension');
    const r=Math.min(radius,width*.45,height*.45,depth*.44);
    if(!(r>0))throw Error('Use positive dimensions and edge radius');
    const bevel=r*.48, x=width/2-bevel, y=height/2-bevel, k=r-bevel;
    const p=new T.Shape();
    p.moveTo(-x+k,-y);
    p.lineTo(x-k,-y);p.quadraticCurveTo(x,-y,x,-y+k);
    p.lineTo(x,y-k);p.quadraticCurveTo(x,y,x-k,y);
    p.lineTo(-x+k,y);p.quadraticCurveTo(-x,y,-x,y-k);
    p.lineTo(-x,-y+k);p.quadraticCurveTo(-x,-y,-x+k,-y);
    return new T.ExtrudeGeometry(p,{depth:depth-2*bevel,bevelSize:bevel,
      bevelThickness:bevel,bevelSegments:3,curveSegments:5}).center();
  }

  // Place the cylinder between socket centres. A zero length link has no axis.
  function link(parent,material,start,end,radius){
    // The link's two sockets determine its length. Only infer thickness when omitted.
    if(radius===undefined&&vector(start)&&vector(end))
      radius=Math.hypot(...start.map((x,i)=>end[i]-x))*.08;
    if(!vector(start)||!vector(end)||!Number.isFinite(radius)||!material?.isMaterial)
      throw Error('Use two [x,y,z] sockets in the same parent and a radius');
    const a=new T.Vector3(...start),b=new T.Vector3(...end);
    const axis=b.clone().sub(a),length=axis.length();
    if(!(length>0&&radius>0))throw Error('Separate sockets and use a positive radius');
    const m=new T.Mesh(new T.CylinderGeometry(radius,radius,length,20),material);
    m.position.lerpVectors(a,b,.5);
    m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize());
    m.castShadow=m.receiveShadow=true;
    parent.add(m);return m;
  }
  const materials=new Map();
  function finish(color,roughness=.56,metalness=0){
    const id=[color,roughness,metalness].join('/');
    if(!materials.has(id))materials.set(id,new T.MeshStandardMaterial({color,roughness,metalness}));
    return materials.get(id);
  }
  function joint(parent,center){
    if(!vector(center))throw Error('Use a local [x,y,z] pivot');
    const pivot=new T.Group();
    pivot.position.set(...center);parent.add(pivot);return pivot;
  }
  // Repeated shells share the same tessellation, even across different finishes.
  const shells=new Map();
  let sphere;
  function oval(parent,material,center,size,angles){
    sphere??=new T.SphereGeometry(1,32,20);
    return solid(parent,sphere,material,center,size,angles);
  }
  function panel(parent,material,center,size,bevel,angles){
    if(!vector(size)||size.some(n=>n<=0))throw Error('Use three positive panel dimensions');
    // Unspecified edge treatment follows the thinnest dimension, even on a thin rail.
    if(bevel===undefined)bevel=Math.min(...size)*.12;
    if(!Number.isFinite(bevel))throw Error('Use a finite panel bevel');
    const key=[...size,bevel].join('/');
    if(!shells.has(key))shells.set(key,casing(...size,bevel));
    return solid(parent,shells.get(key),material,center,size,angles);
  }
  // A curved seam through local control points. Reuse the mesh between frames.
  function seam(parent,material,points,radius){
    if(!Array.isArray(points)||points.length<3||!points.every(vector)||
       !Number.isFinite(radius)||radius<=0||points.every(p=>p.every((x,i)=>x===points[0][i])))
      throw Error('Use three or more local points and a positive tube radius');
    const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    const m=new T.Mesh(new T.TubeGeometry(path,Math.min(80,points.length*5),radius,10),material);
    m.castShadow=m.receiveShadow=true;parent.add(m);return m;
  }
  // Only call on static, noninteractive scenery. A batch shares its draw call
  // and identity. Do not include hinges, hit targets or sight landmarks.
  function batch(parent){
    const sets=new Map();
    parent.updateWorldMatrix(true,true);
    const inverse=parent.matrixWorld.clone().invert();
    parent.traverse(m=>{
      if(!m.isMesh||m.isInstancedMesh||m.isSkinnedMesh||m.morphTargetInfluences||
        m.children.length||!m.material?.isMaterial||m.material.transparent||!m.visible)return;
      for(let p=m.parent;p&&p!==parent;p=p.parent)if(!p.visible)return;
      const key=[m.geometry.uuid,m.material.uuid,m.castShadow,m.receiveShadow,m.renderOrder,m.layers.mask].join('/');
      if(!sets.has(key))sets.set(key,[]);
      sets.get(key).push(m);
    });
    let saved=0;
    for(const list of sets.values()){
      if(list.length<3)continue;
      const transforms=list.map(m=>inverse.clone().multiply(m.matrixWorld));
      if(transforms.some(m=>m.determinant()<=0))continue;
      const a=list[0],group=new T.InstancedMesh(a.geometry,a.material,list.length);
      group.castShadow=a.castShadow;group.receiveShadow=a.receiveShadow;
      group.renderOrder=a.renderOrder;group.layers.mask=a.layers.mask;
      list.forEach((m,i)=>{group.setMatrixAt(i,transforms[i]);m.removeFromParent()});
      parent.add(group);saved+=list.length-1;
    }
    return saved;
  }
  return {solid,casing,link,finish,joint,oval,panel,seam,batch};
}

// Centre a working volume in the frame. span is its minimum visible width and
// height. Controls and time are the game's, so a test angle cannot advance it.
export function studio(T,canvas,{span=6,aim=[0,0,0],sky=0xa3d8e4,shadow=0x916484}={}){
  const scene=new T.Scene(), camera=new T.OrthographicCamera();
  const renderer=new T.WebGLRenderer({canvas,antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  scene.background=new T.Color(sky);
  scene.fog=new T.Fog(sky,span*2.65,span*4.6);
  const key=new T.DirectionalLight(0xffeccf,2.42);
  key.position.set(-.65,1.6,.96).multiplyScalar(span);
  key.target.position.set(...aim);key.position.add(key.target.position);
  key.castShadow=true;key.shadow.normalBias=span*.0016;
  const h=span*.88;
  Object.assign(key.shadow.camera,{left:-h,right:h,bottom:-h,top:h,near:span*.1,far:span*4});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(1024,1024);
  const rim=new T.DirectionalLight(0xffefba,2.55);
  rim.position.set(3,3,-5);
  scene.add(key,key.target,rim,new T.HemisphereLight(0xfffaff,shadow,1.52));
  // Optional author-only test URLs use the same assets and simulation.
  const testAngle=new URLSearchParams(location.search).get('sculpt');
  let width,height,extent;
  function view(yaw=.32,elevation=.22,minWidth=0,exact=false,centre){
    const w=canvas.clientWidth||800,h=canvas.clientHeight||500;
    // A composed shot already encloses every declared target and its motion.
    // Legacy standalone views still use the studio span as a minimum.
    const x=.5*(exact&&minWidth>0?minWidth:Math.max(span*Math.max(1,w/h),minWidth));
    if(w!==width||h!==height||x!==extent){
      if(w!==width||h!==height)renderer.setSize(w,h,false);
      width=w;height=h;extent=x;
      const y=x*h/w;
      Object.assign(camera,{left:-x,right:x,top:y,bottom:-y,near:.01*span,far:span*7});
      camera.updateProjectionMatrix();
    }
    if(testAngle==='left')yaw-=1.15;
    if(testAngle==='right')yaw+=1.15;
    if(testAngle==='above')elevation=1.24;
    const target=centre??key.target.position;
    camera.position.setFromSphericalCoords(span*2.5,Math.PI*.5-elevation,yaw).add(target);
    camera.lookAt(target);
    renderer.render(scene,camera);
  }
  // Sample the projected centre of a landmark, e.g. an eye or a socket.
  // A hit is a prompt for visual inspection: glass or a small trim can be OK.
  function sight(mesh){
    const p=new T.Box3().setFromObject(mesh,true).getCenter(new T.Vector3()).project(camera);
    if(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))>1)return 'outside frame';
    const ray=new T.Raycaster();
    ray.setFromCamera(p,camera);
    const hits=ray.intersectObjects(scene.children,true).filter(({object:o})=>{
      for(let node=o;node;node=node.parent)if(!node.visible)return false;
      return o.isMesh&&o.material?.visible!==false;
    });
    const hit=hits[0]?.object;
    return hit===mesh?'clear':hit?'check '+(hit.name||hit.geometry.type):'no centre surface';
  }
  function dispose(){
    const resources=new Set();
    scene.traverse(o=>{
      if(o.isInstancedMesh)resources.add(o);
      if(o.geometry)resources.add(o.geometry);
      for(const mat of [o.material].flat())if(mat)resources.add(mat);
    });
    for(const r of resources)r.dispose();
    key.shadow.dispose();renderer.dispose();
  }
  return {scene,renderer,camera,view,sight,dispose,...workshop(T)};
}
