// Texture-free surface finishing. Shapes, rules and hit targets remain author owned.
export function finishScene({T,kit,plan={},hero,board}){
 const {scene,renderer}=kit;
 const chosen=plan.finish??'auto',renderStyle=plan.renderStyle??'auto';
 const designs={
  studio:{roughness:.48,key:.78,fill:1.12,environment:.48,exposure:1.01,sheen:0,panels:[0xffedd4,0xc8e3ff,0xffffff]},
  velvet:{roughness:.82,key:.76,fill:1.20,environment:.28,exposure:1.03,sheen:.13,panels:[0xffd9c2,0xa9cce4,0xffead2]},
  ceramic:{roughness:.29,key:.73,fill:1.03,environment:.64,exposure:.98,sheen:0,panels:[0xfff2db,0xbddce9,0xffffff]}
 };
 if(renderStyle!=='auto'&&!Object.hasOwn(designs,renderStyle))throw Error('renderStyle must be auto, studio, velvet or ceramic');
 const design=designs[renderStyle];
 if(!['auto','paint','satin','enamel'].includes(chosen))throw Error('finish must be auto, paint, satin or enamel');
 if(scene.userData.finishScene)return scene.userData.finishScene;
 const night=plan.light==='night',dusk=plan.light==='dusk';
 const renderState=renderer&&{toneMapping:renderer.toneMapping,toneMappingExposure:renderer.toneMappingExposure,outputColorSpace:renderer.outputColorSpace};
 const saved=[],materials=new Set(),lights=[];
 const originalEnvironment=scene.environment,originalEnvironmentIntensity=scene.environmentIntensity;
 let environmentTarget=null;
 // Render a small light-box into a filtered environment. The panels are local
 // geometry, so curved metal and glazed pigment receive broad reflections.
 // Nothing is loaded and the room never enters the playable scene.
 if(design&&renderer?.isWebGLRenderer&&T.PMREMGenerator&&!scene.environment){
  const room=new T.Scene();room.background=new T.Color(0x283440);
  const resources=[],panels=[[-5,3,2,4,7],[5,2,1,3,6],[0,6,-1,7,5],[0,-4,0,8,8]];
  for(const [i,[x,y,z,w,h]]of panels.entries()){
   const geometry=new T.PlaneGeometry(w,h),material=new T.MeshBasicMaterial({color:i===3?0xc3a78d:design.panels[i],side:T.DoubleSide,toneMapped:false});
   const panel=new T.Mesh(geometry,material);panel.position.set(x,y,z);panel.lookAt(0,0,0);room.add(panel);resources.push(geometry,material);
  }
  const generator=new T.PMREMGenerator(renderer);
  try{environmentTarget=generator.fromScene(room,.04,.1,30,{size:128});scene.environment=environmentTarget.texture}
  finally{generator.dispose();for(const item of resources)item.dispose()}
 }
 if(design&&scene.environment)scene.environmentIntensity=design.environment*(night?.55:1);
 const subject=hero?.root??board?.device;
 const featured=new Set();
 subject?.traverse(o=>{
  if(o.isMesh)for(const m of [o.material].flat())featured.add(m);
 });
 scene.traverse(o=>{
  if(o.isLight&&o.intensity>0){
   lights.push([o,o.intensity,o.color.clone(),o.castShadow?{radius:o.shadow.radius,normalBias:o.shadow.normalBias}:null]);
   if(o.isHemisphereLight){o.intensity=night?.7:.95;o.color.set(night?0x879ebf:plan.scenery==='canopy'?0xe3f2df:plan.scenery==='clouds'?0xe0edf5:0xeef5ff);}
   else if(o.isDirectionalLight){
    const rear=o.position.z<0;
    o.intensity=night?(rear?1.05:.8):dusk?(rear?1.3:2.35):(rear?1.4:2.65);
    o.color.set(night?(rear?0x8bc7ed:0xc6d8f4):dusk?(rear?0xffc1aa:0xffdfb2):rear?0xd0e7ff:0xffeccf);
    if(o.castShadow){o.shadow.radius=design?4:3;o.shadow.normalBias=Math.min(o.shadow.normalBias||.01,.012);}
   }
   if(design)o.intensity*=o.isHemisphereLight?design.fill:o.isDirectionalLight?design.key:1;
  }
  if(!o.isMesh)return;
  for(const m of [o.material].flat())if(m?.isMeshStandardMaterial)materials.add(m);
 });
 for(const m of materials){
  if(m.userData.codeFinish)continue;
  const prev={roughness:m.roughness,metalness:m.metalness,envMapIntensity:m.envMapIntensity,onBeforeCompile:m.onBeforeCompile,customProgramCacheKey:m.customProgramCacheKey};
  saved.push([m,prev]);
  const rough=m.roughness,metal=m.metalness,brightness=m.color.getHSL({}).l;
  const stone=rough>=.78&&metal<.2,polished=rough<.25||metal>.48,lit=m.emissiveIntensity>.4&&m.emissive.getHex()!==0;
  // Glancing light separates a dark coat from the scenery without flattening
  // the shadows on the face or lifting the pupil and emissive materials.
  // Vertex-painted subjects often have a white multiplier and a dark face.
  // Measure the actual interpolated colour per fragment, excluding glossy eyes.
  const painted=night&&featured.has(m)&&!!m.vertexColors&&!lit&&rough>.18;
  const rim=featured.has(m)&&!lit&&rough>.18&&brightness<.32?
   (night?.28:dusk?.13:.09)*(1-brightness/.32):0;
  const texture=stone?.075:polished?.012:renderStyle==='ceramic'?.014:renderStyle==='velvet'?.045:.027;
  const sheen=design&&featured.has(m)&&!lit&&rough>.18?design.sheen:0;
  if(design)m.envMapIntensity=featured.has(m)?1.12:.72;
  if(!stone&&!polished&&!lit){
   m.roughness=chosen==='enamel'?.24:chosen==='paint'?.72:chosen==='satin'?.43:design?.roughness??.52;
   m.metalness=Math.min(metal,chosen==='enamel'?.24:.12);
  }
  m.onBeforeCompile=function(shader,...args){
   prev.onBeforeCompile.call(this,shader,...args);
   shader.vertexShader='varying vec3 finishSite; varying vec3 finishNormal;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>\nfinishSite=position;
finishNormal=normalize(inverseTransformDirection(transformedNormal,viewMatrix));
`);
   shader.fragmentShader='varying vec3 finishSite; varying vec3 finishNormal;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    float grain=sin(finishSite.x*49.+sin(finishSite.y*31.))*sin(finishSite.z*43.+finishSite.y*17.);
    float broad=sin(finishSite.x*2.3+finishSite.z*1.2)*sin(finishSite.y*3.7+finishSite.z);
    float underside=smoothstep(-.5,.7,finishNormal.y);
    diffuseColor.rgb*=mix(.91,1.045,underside)+${texture.toFixed(3)}*broad+${(texture*.3).toFixed(3)}*grain;
   `);
   if(rim>0||painted||sheen>0)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    float grazing=pow(1.0-clamp(dot(normal,geometryViewDir),0.,1.),2.5);
    float skyEdge=smoothstep(-.65,.35,finishNormal.y);
    outgoingLight+=vec3(.49,.8,1.)*grazing*skyEdge*${rim.toFixed(3)};
    outgoingLight+=diffuseColor.rgb*grazing*skyEdge*${sheen.toFixed(3)};
    ${painted?`
     float dim=1.-smoothstep(.025,.16,dot(diffuseColor.rgb,vec3(.2126,.7152,.0722)));
     vec3 pigment=diffuseColor.rgb/max(.047,max(max(diffuseColor.r,diffuseColor.g),diffuseColor.b));
     outgoingLight+=dim*(pigment*.113+smoothstep(.24,.74,grazing)*mix(pigment,vec3(.4,1.,.91),.61)*.26);
    `:''}
    #include <opaque_fragment>
   `);
  };
  m.customProgramCacheKey=()=>prev.customProgramCacheKey.call(m)+'|codefinish-v4/'+renderStyle+'/'+texture+'/'+rim.toFixed(3)+'/'+Number(painted);
  m.userData.codeFinish={renderStyle,surface:stone?'stone':polished?'polished':lit?'light':chosen,brightness};
  m.needsUpdate=true;
 }
 // Lighting comes from visible devices. Unshadowed lamps keep the mobile cost bounded.
 const lamps=[];
 if(subject){
  // The fill travels with the subject. It separates the face from the night
  // background while the existing shadowed key retains its volume.
  const fill=new T.PointLight(night?0xffd6ae:plan.scenery==='lagoon'?0xbde9e2:0xffe8ca,night?(design?32:38):dusk?(design?14:4.5):design?(renderStyle==='studio'?18:renderStyle==='velvet'?12:9):1.7,night?16:10,2);
  const scale=subject.scale.x||1;
  fill.position.set(-2/scale,4.5/scale,7/scale);fill.name='surface-subject';subject.add(fill);lamps.push(fill);
 }
 if(night){
  const anchors=[];
  scene.traverseVisible(o=>{if(o.isMesh&&o.material?.emissiveIntensity>.4&&anchors.length<2-lamps.length&&o.material.emissive?.getHex()){o.updateWorldMatrix(true,false);anchors.push(o.getWorldPosition(new T.Vector3()));}});
  for(const position of anchors){const lamp=new T.PointLight(0xffd59c,1.5,3.8,2);lamp.position.copy(position).add(new T.Vector3(0,.25,0));lamp.name='surface-lamp';scene.add(lamp);lamps.push(lamp);}
 }
 if(renderer){renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=design?design.exposure*(night?1.06:1):night?1.1:dusk?1.08:1.06;renderer.outputColorSpace=T.SRGBColorSpace;}
 const api={materials:materials.size,style:chosen,renderStyle,environment:!!environmentTarget,lamps:lamps.length,dispose(){
  if(renderer)Object.assign(renderer,renderState);
  for(const [m,v]of saved){Object.assign(m,v);delete m.userData.codeFinish;m.needsUpdate=true;}
  for(const [o,intensity,color,shadow]of lights){o.intensity=intensity;o.color.copy(color);if(shadow)Object.assign(o.shadow,shadow);}
  if(design){scene.environment=originalEnvironment;scene.environmentIntensity=originalEnvironmentIntensity;environmentTarget?.dispose();}
  for(const o of lamps)o.removeFromParent();delete scene.userData.finishScene;
 }};
 scene.userData.finishScene=api;return api;
}
