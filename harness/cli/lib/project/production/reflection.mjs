// Reuse the last planar reflection only while the camera, target and view agree.
export function reflectionBudget(renderer,{stride=3,positionTolerance=.08,angleTolerance=.012}={}){
  if(!Number.isInteger(stride)||stride<1||positionTolerance<0||angleTolerance<0)throw Error('Invalid reflection budget');
  const stats={draws:0,reused:0,calls:0};
  let last,age=0,low=false;
  return {stats,
    quality(reduced){low=!!reduced;last=null;},
    invalidate(){last=null;},
    draw(camera,key,render){
      const gl=renderer.getContext();
      const signature=[key,gl.drawingBufferWidth,gl.drawingBufferHeight,...camera.projectionMatrix.elements].join('/');
      if(low && last && age<stride-1 && last.signature===signature &&
         camera.position.distanceTo(last.position)<positionTolerance &&
         camera.quaternion.angleTo(last.q)<angleTolerance){
        age++;stats.reused++;return 0;
      }
      const target=renderer.getRenderTarget();
      let calls;
      try{calls=render();}catch(e){last=null;throw e;}
      finally{renderer.setRenderTarget(target);}
      last={signature,position:camera.position.clone(),q:camera.quaternion.clone()};
      stats.draws++;stats.calls+=calls||0;age=0;
      return calls;
    }
  };
}

// Patch a dedicated Three.js shader before compilation, retaining the original for rollback.
export function atmosphere(T,mesh,{color='#617888',density=.01}={}){
  if(!Number.isFinite(density)||density<0 || !/^#[0-9a-f]{6}$/i.test(color))throw Error('Invalid atmosphere');
  const original=mesh.material,marker='#include <colorspace_fragment>';
  if(!original?.isShaderMaterial || !original.fragmentShader.includes(marker) ||
     !/varying\s+vec3\s+wp\s*;/.test(original.fragmentShader))throw Error('Expected world position wp and output transform');
  // ShaderMaterial.copy clones render-target textures. Keep the live sampler instead.
  const next=new T.ShaderMaterial();
  T.Material.prototype.copy.call(next,original);
  next.vertexShader=original.vertexShader;
  next.defines={...original.defines};
  for(const key of ['glslVersion','lights','fog','clipping','uniformsGroups','extensions','defaultAttributeValues'])
    next[key]=original[key];
  next.uniforms={...original.uniforms,gaFog:{value:new T.Color(color)},gaDensity:{value:density}};
  next.fragmentShader='uniform vec3 gaFog; uniform float gaDensity;\n'+original.fragmentShader.replace(marker,`
    float gaDistance = length(cameraPosition-wp);
    float gaHaze = (1.0-exp(-gaDistance*gaDensity))*exp(-max(wp.y,0.)*.08);
    gl_FragColor.rgb = mix(gl_FragColor.rgb,gaFog,gaHaze);
    ${marker}`);
  mesh.material=next;
  return {density(value){
    if(!(Number.isFinite(value)&&value>=0))throw Error('Invalid density');
    next.uniforms.gaDensity.value=value;
  },restore(){
    if(mesh.material!==next)throw Error('Material replaced externally');
    mesh.material=original;next.dispose();
  }};
}

// Split only explicitly selected, static opaque instance sets. Retain originals
// for ray hits and rollback. Cell bounds include the full transformed geometry.
export function partitionInstances(T,meshes,size=12){
  if(!(Number.isFinite(size)&&size>0)||new Set(meshes).size!==meshes.length)throw Error('Invalid partition');
  const plans=[],lookup=new Map(),matrix=new T.Matrix4(),color=new T.Color();
  for(const m of meshes){
    if(!m.isInstancedMesh||!m.count||!m.parent||!m.visible||m.morphTexture||m.children.length||
       !m.material?.isMaterial||m.material.transparent||m.material.isShaderMaterial||
       Object.values(m.geometry.attributes).some(a=>a.isInstancedBufferAttribute))
      throw Error('Expected static opaque instances');
    const groups=new Map();
    for(let i=0;i<m.count;i++){
      m.getMatrixAt(i,matrix);
      if(!matrix.elements.every(Number.isFinite))throw Error('Nonfinite instance');
      const key=[12,14].map(j=>Math.floor(matrix.elements[j]/size)).join(',');
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(i);
    }
    plans.push({m,groups});
  }
  for(const {m,groups} of plans){
    for(const ids of groups.values()){
      const cell=new T.InstancedMesh(m.geometry,m.material,ids.length);
      cell.layers.mask=m.layers.mask;cell.renderOrder=m.renderOrder;
      cell.castShadow=m.castShadow;cell.receiveShadow=m.receiveShadow;
      ids.forEach((id,i)=>{
        m.getMatrixAt(id,matrix);cell.setMatrixAt(i,matrix);
        if(m.instanceColor){m.getColorAt(id,color);cell.setColorAt(i,color);}
      });
      cell.computeBoundingSphere();
      lookup.set(cell,{m,ids});m.parent.add(cell);
    }
    m.visible=false;
  }
  function sync(){
    for(const [cell,{m}] of lookup){
      if(m.matrixAutoUpdate)m.updateMatrix();
      cell.matrixAutoUpdate=false;cell.matrix.copy(m.matrix);cell.matrixWorldNeedsUpdate=true;
    }
  }
  sync();
  return {sync,cells:[...lookup.keys()],source(object,id){
    const ref=lookup.get(object);
    return ref&&Number.isInteger(id)&&id>=0&&id<ref.ids.length?{object:ref.m,instanceId:ref.ids[id]}:null;
  },restore(){
    for(const [cell,{m}] of lookup){cell.removeFromParent();cell.dispose();m.visible=true;}
    lookup.clear();
  }};
}
