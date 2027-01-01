// A single skin swept from tail (0) to nose (1). Dimensions are full local spans.
// Authors can also supply asymmetric sections directly in the editable sketch.
export function designLoft(plan){
 const {width=3.65,height=.91,length=3.5,peak=.54,bend=.56,tail=.33,pattern='spots'}=plan.loft;
 const w=width/2,h=height/2;
 const face=Math.min(.74,w*.74),eyeScale=(plan.shape?.eyes??1);
 const section=(at,radius,depth,x=0,y=0,power=2)=>({at,left:radius,right:radius,height:depth,x,y,power});
 const back=peak*tail;
 const sections=[
  section(0,0,0,bend*.62,.37),
  section(back*.55,.054,.049,bend*.86,.35),
  section(back,.085,.079,bend*.42,.25),
  section(back+(peak-back)*.42,w*.46,h*.54,bend*.11,.065),
  section(peak,w,h*.8,0,.08,2.5),
  section(peak+(.81-peak)*.46,w*.87,h*.97),
  section(.81,face,h),section(.91,face*.89,h*.84,0,-.04),
  section(.968,face*.6,h*.53,0,-.046),section(1,0,0,0,-.05)
 ];
 return validateLoft({sections,length,bodyFlex:true,floating:plan.shape?.support!=='ground',
  eyes:{at:.911,width:Math.min(.17*eyeScale,face*.34),height:Math.min(.175*eyeScale,h*.47),angle:.79},
  pattern:{kind:pattern,color:plan.accent??0x89f0dc,amount:.65}});
}

export function validateLoft(input){
 if(!input||!Array.isArray(input.sections)||input.sections.length<4||input.sections.length>12)throw Error('loft.sections needs 4–12 sections');
 const length=input.length??3.4;if(!Number.isFinite(length)||length<1.5||length>5)throw Error('length 1.5–5');
 const sections=input.sections.map((q,i)=>{
  const section={x:0,y:0,power:2,roll:0,...q};
  for(const key of ['at','left','right','height','x','y','power','roll'])if(!Number.isFinite(section[key]))throw Error('Finite '+key+' required');
  if(section.at<0||section.at>1||i&&section.at<=input.sections[i-1].at)throw Error('Strict section order 0–1');
  if(section.left<0||section.left>2||section.right<0||section.right>2||section.height<0||section.height>2||Math.abs(section.x)>.9||Math.abs(section.y)>1.2||section.power<1.2||section.power>4||Math.abs(section.roll)>1)throw Error('Section outside range');
  if(i&&i<input.sections.length-1&&Math.min(section.left,section.right,section.height)<.025)throw Error('Interior cross sections need thickness');return section;
 });
 if(sections[0].at!==0||sections.at(-1).at!==1)throw Error('Sections must start 0 and end 1');
 if([sections[0],sections.at(-1)].some(q=>q.left||q.right||q.height))throw Error('End caps need zero radii');
 if(input.eyes){for(const [key,min,max]of [['at',.7,.94],['angle',.3,1.2],['width',.035,.25],['height',.035,.25]])if(input.eyes[key]!==undefined&&(!Number.isFinite(input.eyes[key])||input.eyes[key]<min||input.eyes[key]>max))throw Error('eyes.'+key+' outside range');}
 return {...input,length,sections};
}
export function loftGeometry(T,input){
 const config=validateLoft(input),sections=config.sections;
 function sample(t,key){
  let i=sections.findIndex((q,j)=>j<sections.length-1&&t<=sections[j+1].at);if(i<0)i=sections.length-2;
  const a=sections[i],b=sections[i+1],delta=b[key]-a[key],dt=b.at-a.at,u=(t-a.at)/dt;
  let m0=i?(b[key]-sections[i-1][key])/(b.at-sections[i-1].at):delta/dt;
  let m1=i+2<sections.length?(sections[i+2][key]-a[key])/(sections[i+2].at-a.at):delta/dt;
  if(['left','right','height','power'].includes(key)){
    if(delta===0)m0=m1=0;
    else{if(m0*delta<0)m0=0;if(m1*delta<0)m1=0;const limit=3*Math.abs(delta/dt);m0=Math.sign(m0)*Math.min(Math.abs(m0),limit);m1=Math.sign(m1)*Math.min(Math.abs(m1),limit);}
  }
  return (2*u**3-3*u*u+1)*a[key]+(u**3-2*u*u+u)*dt*m0+(-2*u**3+3*u*u)*b[key]+(u**3-u*u)*dt*m1;
 }
 const center=t=>new T.Vector3(sample(t,'x'),sample(t,'y'),(t-.5)*config.length);
 function frame(t){
  // Parallel longitudinal planes remain ordered even on a broad curved body.
  // Rolling may rotate the section, while the centre path still forms an arc.
  const across=new T.Vector3(1,0,0),up=new T.Vector3(0,1,0),angle=sample(t,'roll');
  return {across:across.clone().multiplyScalar(Math.cos(angle)).addScaledVector(up,Math.sin(angle)),up:up.clone().multiplyScalar(Math.cos(angle)).addScaledVector(across,-Math.sin(angle))};
 }
 function point(t,angle){
  const c=center(t),basis=frame(t),cos=Math.cos(angle),sin=Math.sin(angle),power=sample(t,'power');
  const x=Math.sign(cos)*Math.abs(cos)**(2/power)*sample(t,cos<0?'left':'right'),y=Math.sign(sin)*Math.abs(sin)**(2/power)*sample(t,'height');
  const curled=config.bodyFlex?Math.max(0,Math.abs(x)-.6)**2*.33:0;
  return c.addScaledVector(basis.across,x).addScaledVector(basis.up,y+curled);
 }
 const Nu=64,Nv=48,positions=[],uv=[],indices=[];
 positions.push(...center(0).toArray());uv.push(0,0);
 for(let i=1;i<Nu;i++)for(let j=0;j<Nv;j++){positions.push(...point(i/Nu,j*Math.PI*2/Nv).toArray());uv.push(i/Nu,j/Nv);}
 const tip=positions.length/3;positions.push(...center(1).toArray());uv.push(1,0);
 for(let j=0;j<Nv;j++)indices.push(0,1+(j+1)%Nv,1+j);
 for(let i=0;i<Nu-2;i++)for(let j=0;j<Nv;j++){
  const a=1+i*Nv+j,b=1+(i+1)*Nv+j,c=1+i*Nv+(j+1)%Nv,d=1+(i+1)*Nv+(j+1)%Nv;indices.push(a,c,b,c,d,b);
 }
 const last=1+(Nu-2)*Nv;for(let j=0;j<Nv;j++)indices.push(last+j,last+(j+1)%Nv,tip);
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geometry.setIndex(indices);geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();
 return {geometry,point,center,config};
}
export function spawnLoft({T,kit,stage,plan={},shot}){
 const config=plan.loft.sections?validateLoft(plan.loft):designLoft(plan),root=new T.Group(),resources=new Set(),{geometry,point}=loftGeometry(T,config);
 const base=new T.Color(config.color??plan.coat??0x438d9a),belly=new T.Color(config.belly??plan.trim??0xe0d6a6),tipColor=new T.Color(config.tip??plan.accent??0x31545f),colors=[],uv=geometry.attributes.uv;
 for(let i=0;i<uv.count;i++){
  const t=uv.getX(i),angle=uv.getY(i)*Math.PI*2,b=Math.max(0,-Math.sin(angle));
  const c=base.clone().lerp(belly,Math.min(.72,b**2*.72)).lerp(tipColor,Math.max(0,.26-t)*1.8);
  const pattern=config.pattern;
  if(pattern){
   const v=Math.sin(angle);
   const edge=Math.exp(-v*v/(pattern.kind==='edge'?.15:.066))*Math.sin(Math.PI*t);
   const motif=pattern.kind==='bands'?Math.max(0,Math.sin(t*Math.PI*2*(pattern.frequency??4)+v*.7))**12:
    pattern.kind==='dorsal'?Math.max(0,v)**16:0;
   const strength=pattern.kind==='plain'?0:Math.min(1,edge*.86+motif);
   c.lerp(new T.Color(pattern.color??0xd6c39b),strength*(pattern.amount??.25));
  }
  colors.push(c.r,c.g,c.b);
 }
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:config.roughness??.57,metalness:config.metalness??.06});resources.add(geometry);resources.add(material);
 // Use the real local surface position, so a marking spans both sides of a UV seam.
 const glowStrength=plan.loft.glow??(plan.light==='night'&&config.pattern?.kind!=='plain'?1:0);
 if(glowStrength>0&&config.bodyFlex){
  const glow=tipColor.clone().lerp(belly,.3).multiplyScalar(glowStrength);
  material.onBeforeCompile=shader=>{
   shader.uniforms.edgeTint={value:glow};
   shader.vertexShader='varying vec2 edgeCoord;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    edgeCoord=vec2(uv.x,sin(uv.y*6.2831853));
   `);
   shader.fragmentShader='varying vec2 edgeCoord; uniform vec3 edgeTint;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
    float flank=smoothstep(.04,.26,edgeCoord.x)*(1.-smoothstep(.71,.87,edgeCoord.x));
    float ridge=exp(-pow(abs(edgeCoord.y-.52)*12.,2.))*.68+exp(-pow(abs(edgeCoord.y-.52)*3.,2.))*.13;
    totalEmissiveRadiance+=edgeTint*flank*ridge;
   `);
  };
 }
 if(config.pattern?.kind==='spots'){
  const edge=material.onBeforeCompile;
  material.onBeforeCompile=shader=>{
   edge.call(material,shader);
   shader.uniforms.spotTint={value:tipColor};
   shader.vertexShader='varying vec3 loftMark;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    loftMark=vec3(position.x, sin(uv.y*6.2831853), uv.x);
   `);
   shader.fragmentShader='varying vec3 loftMark; uniform vec3 spotTint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    vec2 tile=vec2(abs(loftMark.x)*3.1, loftMark.z*10.);
    tile.y+=.24*sin(tile.x*1.33)+.35;
    vec2 d=fract(tile)-.5;
    float a=.095+.06*(.5+.5*sin(floor(tile.x)*3.8+floor(tile.y)*13.1));
    float dotField=(1.-smoothstep(a-.018,a+.018,length(d)))*smoothstep(.28,.53,loftMark.y)
     *smoothstep(.25,.42,loftMark.z)*(1.-smoothstep(.69,.81,loftMark.z));
    diffuseColor.rgb=mix(diffuseColor.rgb,spotTint,dotField*.89);
   `);
  };
 }
 // Include the chained surface programs, even when the last hook is shared.
 material.customProgramCacheKey=()=>['loft',config.pattern?.kind,glowStrength>0&&!!config.bodyFlex].join('/');
 const body=new T.Mesh(geometry,material);body.name='loft-body';body.castShadow=body.receiveShadow=true;root.add(body);
 const eyeSpec=config.eyes??{},eyeT=eyeSpec.at??.83,eyeW=eyeSpec.width??.12,eyeH=eyeSpec.height??.15,eyes=[];
 const ink=new T.MeshStandardMaterial({color:eyeSpec.ink??0x101428,roughness:.13}),white=new T.MeshStandardMaterial({color:0xfff1d2,roughness:.62}),spark=new T.MeshBasicMaterial({color:0xffffff});[ink,white,spark].forEach(m=>resources.add(m));
 const proxy=new T.Mesh(geometry,material);proxy.updateMatrixWorld(true);
 for(const angle of [eyeSpec.angle??.68,Math.PI-(eyeSpec.angle??.68)]){
  const at=point(eyeT,angle),du=point(eyeT+.001,angle).sub(point(eyeT-.001,angle)),da=point(eyeT,angle+.001).sub(point(eyeT,angle-.001));
  const normal=da.cross(du).normalize(),right=new T.Vector3(0,1,0).cross(normal).normalize(),up=normal.clone().cross(right).normalize();
  const holder=new T.Group();holder.name='loft-eye';holder.position.copy(at);holder.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(right,up,normal));root.add(holder);eyes.push(holder);
  const inverse=new T.Matrix4().makeBasis(right,up,normal).invert();
  function patch(paint,w,h,layer,dx=0,dy=0,dome=0){
   const p=[],ix=[],rings=5,N=24;
   for(let r=0;r<=rings;r++)for(let j=0;j<N;j++){
    const a=j*Math.PI*2/N,k=r/rings,x=dx+Math.cos(a)*k*w,y=dy+Math.sin(a)*k*h;
    const probe=at.clone().addScaledVector(right,x).addScaledVector(up,y).addScaledVector(normal,2);
    const hit=new T.Raycaster(probe,normal.clone().negate()).intersectObject(proxy,false)[0];
    const pos=(hit?.point??probe.addScaledVector(normal,-2)).clone().addScaledVector(normal,layer+dome*(1-k*k)).sub(at).applyMatrix4(inverse);p.push(...pos.toArray());
    if(r){const a=r*N+j,b=r*N+(j+1)%N;ix.push(a-N,a,b-N,b-N,a,b);}
   }
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();resources.add(g);const m=new T.Mesh(g,paint);m.name='surface-eye-patch';holder.add(m);
  }
  if(eyeSpec.style!=='dot')patch(white,eyeW,eyeH,.007,0,0,.025);
  patch(ink,eyeW*(eyeSpec.style==='dot'?1:.81),eyeH*(eyeSpec.style==='dot'?1:.83),.023,0,0,.036);
  patch(spark,eyeW*.19,eyeH*.19,.06,-eyeW*.22,eyeH*.26);
  patch(spark,eyeW*.08,eyeH*.08,.059,eyeW*.3,-eyeH*.15);
 }
 if(config.bodyFlex){
  // The smile follows the front of the same surface at constant latitude.
  const points=Array.from({length:13},(_,i)=>{
   const u=i/6-1;
   const p=point(.984-.012*u*u,Math.PI/2-u*.86);
   p.z+=.014;p.y+=.046*u*u;return p;
  });
  const shape=new T.TubeGeometry(new T.CatmullRomCurve3(points),16,.016,6);
  const mouth=new T.Mesh(shape,ink);mouth.name='smile';root.add(mouth);resources.add(shape);
 }
 // Appendages share the swept surface stations and the body's deformation field.
 // Their silhouette follows the measured proportions, independent of the subject name.
 const breadth=Math.max(...config.sections.map(q=>q.left+q.right)),depth=Math.max(...config.sections.map(q=>q.height*2));
 const broad=breadth/config.length>.72&&depth/breadth<.65,deep=depth/breadth>.75;
 const patternKind=config.pattern?.kind??'plain',detailMeshes=[];
 const finPaint=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.62,metalness:.04});resources.add(finPaint);
 function detail(name,rows,columns,fn,tint=tipColor){
  const p=[],v=[],c=[],ix=[];
  for(let i=0;i<=rows;i++)for(let j=0;j<=columns;j++){
   const u=i/rows,f=j/columns,{p:at,t}=fn(u,f);
   p.push(...at.toArray());v.push(t,f);
   const rib=Math.pow(Math.max(0,Math.cos(u*Math.PI*12)),14)*.25;
   const paint=base.clone().lerp(tint,Math.min(.85,f*.63+rib)).lerp(belly,f*f*.16);
   c.push(paint.r,paint.g,paint.b);
   if(i&&j){const a=i*(columns+1)+j,b=a-columns-1;ix.push(a,b,a-1,a-1,b,b-1);}
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(v,2));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setIndex(ix);g.computeVertexNormals();resources.add(g);
  const mesh=new T.Mesh(g,finPaint);mesh.name=name;mesh.castShadow=mesh.receiveShadow=true;mesh.userData.surfaceDetail=true;root.add(mesh);detailMeshes.push(mesh);return mesh;
 }
 for(const side of [-1,1]){
  const angle=side>0?.12:Math.PI-.12;
  // Pectoral lobes emerge continuously from the flanks, with colored fin rays.
  detail('loft-pectoral-'+side,20,4,(u,v)=>{
   const t=.40+u*.34,p=point(t,angle),span=(broad?.15:.29)*breadth*Math.sin(Math.PI*u)**.68;
   p.x+=side*span*v;p.y+=Math.sin(Math.PI*u)*v*(broad?-.055:.09);p.z-=v*.13*Math.sin(Math.PI*u);return {p,t};
  });
  // A thin lateral line is anchored on the actual rolled skin, never floating.
  if(patternKind!=='plain')detail('loft-flank-'+side,26,2,(u,v)=>{
   const t=.27+u*.53,a=(side>0?.43:Math.PI-.43)+(v-.5)*.055,p=point(t,a);p.y+=.008;return {p,t};
  },belly.clone().lerp(tipColor,.4));
  if(broad){
   // Cephalic folds create paired ear-like curls ahead of the broad shoulders.
   detail('loft-cephalic-'+side,16,4,(u,v)=>{
    const t=.79+u*.10,p=point(t,side>0?.16:Math.PI-.16),shape=Math.sin(Math.PI*u);
    p.x+=side*.16*shape*v;p.y+=.12*shape*v;p.z+=.12*shape*v;return {p,t};
   },belly.clone().lerp(base,.48));
  }
 }
 if(!broad||patternKind==='dorsal'){
  detail('loft-dorsal',22,4,(u,v)=>{
   const t=.30+u*.40,p=point(t,Math.PI/2),height=Math.sin(Math.PI*u)**1.5*(deep?.24:.34)*Math.min(1.6,breadth)*(patternKind==='dorsal'?.63+.37*Math.abs(Math.sin(u*Math.PI*6)):1);
   p.y+=v*height;p.z-=v*.10*Math.sin(Math.PI*u);p.x+=v*.015*Math.sin(u*Math.PI);return {p,t};
  });
 }
 // The fork has two unequal swept lobes, attached to the narrowing tail stations.
 for(const side of [-1,1])detail('loft-tail-'+side,16,4,(u,v)=>{
  const t=.012+u*.17,p=point(t,side>0?.05:Math.PI-.05),spread=Math.sin(Math.PI*u)**.7*Math.min(.40,breadth*(broad?.065:.30));
  p.x+=side*spread*v;p.z-=spread*v*.40;p.y+=v*spread*(side>0?.16:-.10);return {p,t};
 });
 root.userData.loftDetails={form:broad?'broad':deep?'deep':'streamlined',pattern:patternKind,count:detailMeshes.length};
 const bounds=new T.Box3().setFromObject(root,true),size=bounds.getSize(new T.Vector3()),scale=Math.min((config.bodyFlex?2.05:2.84)/size.y,4.07/size.x,4/size.z);
 root.scale.setScalar(scale);root.position.y=-1.64-bounds.min.y*scale+(config.floating===false?0:config.bodyFlex?Math.min(.85,.42+Math.max(0,1.5-size.y*scale)*.65):.28);root.name='hero';root.userData.loft=config;kit.scene.add(root);stage.track('hero',root);
 const original=geometry.attributes.position.array.slice(),deforming=[{geometry,original,uv},...detailMeshes.map(mesh=>({geometry:mesh.geometry,original:mesh.geometry.attributes.position.array.slice(),uv:mesh.geometry.attributes.uv}))];let age=1,side=0,turn=0,disposed=false;
 function tick(time,dt,state={}){
  if(disposed)return;age+=dt;const pulse=age<.6?Math.sin(age*Math.PI/.6):0,mood=state.outcome==='lost'?-1:state.outcome==='won'?1:0;
  for(const {geometry,original,uv}of deforming){
  const p=geometry.attributes.position;
  for(let i=0;i<p.count;i++){
   const t=uv.getX(i),flow=Math.max(0,1-t/.8)**2,x=original[i*3];
   const lift=config.bodyFlex?Math.max(0,Math.abs(x)-.58)**2*(.17*Math.sin(3*time+t*6)+pulse*.23):0;
   p.setXYZ(i,x+flow*(.09*Math.sin(time*3-t*8)+side*pulse*.11),
    original[i*3+1]+flow*.05*Math.sin(time*2-t*4)+lift,original[i*3+2]);
  }
  p.needsUpdate=true;geometry.computeVertexNormals();}
  for(const eye of eyes)eye.scale.y=(1-.9*Math.max(0,1-Math.abs(time%4.1-3.8)*13))*(mood<0?.62:1);
  root.rotation.y+=( (shot?.yaw??0)+turn-root.rotation.y)*(1-Math.exp(-dt*9));root.rotation.z=side*pulse*.035;
  if(config.bodyFlex)root.rotation.x=.24+.045*Math.sin(time*2)-pulse*.16-mood*.06;
  material.color.set(mood<0?0xd6bcb4:0xffffff);
 }
 function reset(){age=1;side=turn=0;for(const part of deforming){part.geometry.attributes.position.array.set(part.original);part.geometry.attributes.position.needsUpdate=true;part.geometry.computeVertexNormals();}root.rotation.set(0,shot?.yaw??0,0);material.color.set(0xffffff);eyes.forEach(e=>e.scale.set(1,1,1));}
 return {root,body:'loft',feature:'surface',warnings:[],surface(t,angle){return {point:point(t,angle),normal:point(t,angle+.001).sub(point(t,angle-.001)).cross(point(Math.min(1,t+.001),angle).sub(point(Math.max(0,t-.001),angle))).normalize()}},tick,reset,act(value=1){side=Math.sign(value);age=0;return !disposed},face(dx,dz){turn=.32*Math.tanh(dx/(.4+Math.abs(dz)))},reflow(next){shot=next},dispose(){if(disposed)return;disposed=true;root.removeFromParent();for(const item of resources)item.dispose()}};
}
