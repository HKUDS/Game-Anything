// A local sweep starts inside its parent, so the seam follows the head or torso.
// Non-circular sections use a transported frame, including on nearly vertical curves.
export function sweep(T,points,width,flatness=1,broadAxis){
  const path=new T.CatmullRomCurve3(points),segments=24,sides=16;
  const frames=path.computeFrenetFrames(segments,false),positions=[],indices=[];
  for(let j=0;j<=segments;j++){
    const t=j/segments,center=path.getPointAt(t),r=width(t);
    // Project the anatomical broad axis into the cross section. This keeps a
    // dorsal blade thin across the spine and broad along it, even on a short bend.
    const normal=broadAxis?.clone().addScaledVector(frames.tangents[j],-broadAxis.dot(frames.tangents[j]));
    if(normal&&normal.lengthSq()<1e-8)normal.copy(frames.normals[j]);
    normal?.normalize();
    const binormal=normal?new T.Vector3().crossVectors(frames.tangents[j],normal).normalize():frames.binormals[j];
    for(let i=0;i<sides;i++){
      const a=i*2*Math.PI/sides;
      const p=center.clone().addScaledVector(normal??frames.normals[j],r*Math.cos(a))
        .addScaledVector(binormal,flatness*r*Math.sin(a));
      positions.push(p.x,p.y,p.z);
      if(!j)continue;
      const k=j*sides+i,b=j*sides+(i+1)%sides;
      indices.push(k-sides,b-sides,k,b-sides,b,k);
    }
  }
  for(let i=1;i<sides-1;i++){
    const k=sides*segments;indices.push(0,i+1,i,k,k+i,k+i+1);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setIndex(indices);g.computeVertexNormals();return g;
}

export function decorate({T,plan,face,torso,width,resources}){
  const V=(...p)=>new T.Vector3(...p);
  const mounts={
    crown:[face,0,.61,.02], temple:[face,width*.39,.23,.02],
    cheek:[face,width*.31,-.22,.36],back:[torso,0,1.94,-.45],
    shoulder:[torso,.5,1.29,-.23],hip:[torso,.47,.85,-.28]
  };
  function socket(parent,x,y,z){
    // Fit to the actual deformed body, including narrow and beveled profiles.
    const pos=V(x,y,z),name=parent===face?'face-volume':'body-volume';
    const volumes=parent.children.filter(m=>m.isMesh&&m.name===name);
    if(!volumes.length)return pos;
    parent.updateWorldMatrix(true,true);
    const centre=volumes[0].getWorldPosition(new T.Vector3());
    const outward=parent.localToWorld(pos.clone()).sub(centre).normalize();
    const start=centre.clone().addScaledVector(outward,10);
    const hit=new T.Raycaster(start,outward.negate()).intersectObjects(volumes,false)[0];
    return hit?parent.worldToLocal(hit.point).lerp(volumes[0].position,.075):pos;
  }
  for(const [index,spec] of (plan.parts??[]).entries()){
    const [parent,x,y,z]=mounts[spec.at];
    const {length=.72,spread=.36,bend=.18,radius=.12,kind}=spec;
    const material=(color,metalness=.06)=>new T.MeshStandardMaterial({
      color,metalness,roughness:metalness>.3?.26:.49
    });
    const keratin=kind==='horn'&&plan.body!=='machine';
    const m=material(spec.color??(keratin?0x88542e:plan.accent??0x387877),kind==='rod'?.62:.06);
    const tip=material(plan.trim??0xffe3ac,.24);
    resources.add(m);resources.add(tip);
    const points=spec.path?[V(0,0,0),...spec.path.map(q=>V(...q))]:
      kind==='fin'&&spec.at==='back'?[V(0,0,0),V(0,length*.5,-bend*.3),V(0,length,-bend)]:
      keratin?[V(0,0,0),V(spread*.47,length*.64,bend*.06),V(spread*.84,length*.9,bend*.48),V(spread,length,bend)]:
      [V(0,0,0),V(spread*.58,length*.48,bend*.15),V(spread,length,bend)];
    const flat=kind==='fin'?.16:kind==='plume'?.46:1;
    const section=t=>radius*({horn:1-t*.97,fin:(.86+.34*Math.sin(t*Math.PI))*(1-t)**.72+.006,
      plume:.09+Math.sin(Math.PI*t**1.48)**.74,rod:1-t*.27,tuft:.09+Math.sin(Math.PI*t)**.45}[kind]);
    const finWidth=kind==='fin'?Math.max(radius,Math.abs(spread)*.56):radius;
    const bladeSection=kind==='fin'?t=>section(t)*finWidth/radius:section;
    const g=sweep(T,points,bladeSection,flat,kind==='fin'?V(...(spec.at==='back'?[0,0,1]:[1,0,0])):undefined);
    resources.add(g);
    const pair=spec.side?spec.side==='both':spec.pair??x!==0;
    for(const side of pair?[1,-1]:[spec.side==='left'?-1:1]){
      const pivot=new T.Group();pivot.name='design-'+index+'-'+kind;
      parent.add(pivot);pivot.position.copy(socket(parent,side*x,y,z));pivot.scale.x=side;
      const solid=(geometry,paint)=>{
        resources.add(geometry);
        const o=new T.Mesh(geometry,paint);
        o.castShadow=o.receiveShadow=true;pivot.add(o);return o;
      };
      solid(g,m);
      if(kind==='rod')solid(new T.SphereGeometry(radius*1.45,18,12),tip).position.copy(points.at(-1));
      const line=new T.CatmullRomCurve3(points);
      if((plan.craft??'auto')!=='plain'&&['fin','plume'].includes(kind)){
        const frames=line.computeFrenetFrames(24,false),ridge=[];
        for(let j=2;j<=21;j+=2){
          const t=j/24,tangent=frames.tangents[j],axis=kind==='fin'?V(...(spec.at==='back'?[0,0,1]:[1,0,0])):frames.normals[j].clone();
          axis.addScaledVector(tangent,-axis.dot(tangent));if(axis.lengthSq()<1e-8)axis.copy(frames.normals[j]);axis.normalize();
          const normal=V().crossVectors(tangent,axis).normalize();
          ridge.push(line.getPointAt(t).addScaledVector(normal,bladeSection(t)*flat*1.01));
        }
        const raised=solid(new T.TubeGeometry(new T.CatmullRomCurve3(ridge),20,Math.max(.003,radius*.025),5),tip);raised.name='surface-rib';
      }
      const bands=spec.bands??(keratin&&plan.craft!=='plain'?2:0);
      const frame=bands&&line.computeFrenetFrames(24,false);
      for(let n=0;n<bands;n++){
        const t=.28+.44*(n+1)/(bands+1);
        const band=solid(new T.TorusGeometry(bladeSection(t),radius*.105,7,20),tip);
        band.position.copy(line.getPointAt(t));const k=Math.round(t*24);
        const tangent=frame.tangents[k],normal=kind==='fin'?V(...(spec.at==='back'?[0,0,1]:[1,0,0])):frame.normals[k].clone();
        if(kind==='fin'){normal.addScaledVector(tangent,-normal.dot(tangent));if(normal.lengthSq()<1e-8)normal.copy(frame.normals[k]);normal.normalize();}
        const binormal=kind==='fin'?V().crossVectors(tangent,normal).normalize():frame.binormals[k];
        band.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(normal,binormal,tangent));
        band.scale.y=flat;
      }
    }
  }
}


// Fit a material region to the real model surface, including carved and boxed profiles.
export function surfaceRegion(T,volume,material,{width=.62,height=.62,vertical=-.12,offset=.008}={}){
  volume.updateMatrix();volume.geometry.computeBoundingBox();
  const bounds=volume.geometry.boundingBox.clone().applyMatrix4(volume.matrix),size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
  const proxy=new T.Mesh(volume.geometry,new T.MeshBasicMaterial({side:T.DoubleSide}));proxy.matrixWorld.copy(volume.matrix);
  const points=[],indices=[],rings=10,sides=40;
  for(let r=0;r<=rings;r++)for(let a=0;a<sides;a++){
    const angle=a*2*Math.PI/sides,k=r/rings,x=center.x+Math.cos(angle)*k*size.x*.5*width,y=center.y+size.y*vertical+Math.sin(angle)*k*size.y*.5*height;
    const hit=new T.Raycaster(new T.Vector3(x,y,bounds.max.z+2),new T.Vector3(0,0,-1)).intersectObject(proxy,false)[0];
    points.push(x,y,(hit?.point.z??bounds.max.z)+offset);
    if(r){const i=r*sides+a,j=r*sides+(a+1)%sides;indices.push(i-sides,i,j-sides,j-sides,i,j);}
  }
  proxy.material.dispose();const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));geometry.setIndex(indices);geometry.computeVertexNormals();
  const patch=new T.Mesh(geometry,material);patch.name='surface-region';patch.castShadow=false;patch.receiveShadow=true;return patch;
}

export function refineVolume(T,volume,{form='organic'}={}){
  volume.geometry=volume.geometry.clone();const g=volume.geometry,p=g.attributes.position;g.computeBoundingBox();
  const bounds=g.boundingBox,size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
  for(let i=0;i<p.count;i++){
    let x=p.getX(i),y=p.getY(i),z=p.getZ(i);const u=(y-center.y)/Math.max(.001,size.y*.5),back=(z-center.z)/Math.max(.001,size.z*.5);
    // Broad shoulders and a small waist make a continuous designed torso silhouette.
    const shoulder=1+.045*Math.exp(-(((u-.27)/.35)**2))-.035*Math.exp(-(((u+.22)/.3)**2));
    x=center.x+(x-center.x)*shoulder;
    if(form==='shell')y=center.y+(y-center.y)*(u>0?1.035:1);
    else if(u<-.56)y=center.y+size.y*.5*(-.56+(u+.56)*.79);
    if(back<-.2)z+=.018*size.z*Math.sin(u*Math.PI)*Math.max(0,1-back*back);
    p.setXYZ(i,x,y,z);
  }
  p.needsUpdate=true;g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();return volume;
}


export function surfaceStroke(T,volume,material,coordinates,radius=.004){
  volume.updateMatrix();volume.geometry.computeBoundingBox();const bounds=volume.geometry.boundingBox.clone().applyMatrix4(volume.matrix),size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
  const proxy=new T.Mesh(volume.geometry,new T.MeshBasicMaterial({side:T.DoubleSide}));proxy.matrixWorld.copy(volume.matrix);
  const points=coordinates.map(([u,v])=>{
    const x=center.x+u*size.x,y=center.y+v*size.y;
    const hit=new T.Raycaster(new T.Vector3(x,y,bounds.max.z+2),new T.Vector3(0,0,-1)).intersectObject(proxy,false)[0];
    return new T.Vector3(x,y,(hit?.point.z??bounds.max.z)+.014);
  });proxy.material.dispose();const stroke=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points),12,radius,5),material);stroke.name='craft-stroke';stroke.castShadow=false;return stroke;
}

// A bounded closed membrane has one tip per side, avoiding collapsed triangle rows.
export function membraneSurface(T,{span=.98,chord=.64,lift=.19,sweep=.32,camber=.12,root=.25,thickness=.036}={}){
 const Nu=28,Nv=14,point=(u,v)=>new T.Vector3(span*u,lift*Math.sin(Math.PI*u*.72)+root*.5*(1-u)-(root*(1-u)+chord*Math.sin(Math.PI*u)**.8)*v,-sweep*u*u+camber*Math.sin(Math.PI*u)*Math.sin(Math.PI*v));
 const normal=(u,v)=>{const du=point(Math.min(1,u+.001),v).sub(point(Math.max(0,u-.001),v)),dv=point(u,Math.min(1,v+.001)).sub(point(u,Math.max(0,v-.001)));const n=dv.cross(du);return n.lengthSq()<1e-12?new T.Vector3(0,0,1):n.normalize();};
 const positions=[],uv=[],indices=[],tip=Nu*(Nv+1),count=tip+1;
 for(const side of [1,-1]){
  for(let i=0;i<Nu;i++)for(let j=0;j<=Nv;j++){const u=i/Nu,v=j/Nv,q=point(u,v).addScaledVector(normal(u,v),side*thickness*.5);positions.push(q.x,q.y,q.z);uv.push(u,v);}
  const end=point(1,.5).addScaledVector(normal(1,.5),side*thickness*.5);positions.push(end.x,end.y,end.z);uv.push(1,.5);
 }
 for(let i=0;i<Nu-1;i++)for(let j=0;j<Nv;j++){const a=i*(Nv+1)+j,b=(i+1)*(Nv+1)+j,c=a+1,d=b+1;indices.push(a,c,b,c,d,b,count+a,count+b,count+c,count+c,count+b,count+d);}
 for(let j=0;j<Nv;j++){const a=(Nu-1)*(Nv+1)+j;indices.push(a,a+1,tip,count+a,count+tip,count+a+1);}
 const edge=[];for(let j=0;j<=Nv;j++)edge.push(j);for(let i=1;i<Nu;i++)edge.push(i*(Nv+1)+Nv);edge.push(tip);for(let i=Nu-1;i>0;i--)edge.push(i*(Nv+1));
 for(let i=0;i<edge.length;i++){const a=edge[i],b=edge[(i+1)%edge.length];indices.push(a,b,count+a,b,count+b,count+a);}
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geometry.setIndex(indices);geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();return {geometry,point,normal};
}

export function fitMembranes({T,torso,plan,resources}){
 for(const wing of torso.children.filter(o=>o.name==='wing')){
  wing.clear();const side=Math.sign(wing.position.x)||1;
  const {geometry,point,normal}=membraneSurface(T,{span:plan.body==='glider'?1.17:.98});
  const base=new T.Color(plan.accent??0x5a9fa9),trim=new T.Color(plan.trim??0xe5e0bd),colors=[],uv=geometry.attributes.uv;
  for(let i=0;i<uv.count;i++){const u=uv.getX(i),v=uv.getY(i),c=base.clone().lerp(trim,.2+.16*u+.08*Math.sin(Math.PI*v));colors.push(c.r,c.g,c.b);}
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.69,metalness:.02,emissive:base,emissiveIntensity:.14});resources.add(geometry);resources.add(material);
  const skin=new T.Mesh(geometry,material);skin.name='membrane';skin.scale.x=side;skin.castShadow=skin.receiveShadow=true;wing.add(skin);
  const ribPaint=new T.MeshStandardMaterial({color:trim,roughness:.72});resources.add(ribPaint);
  for(const v of [.22,.58]){const points=[];for(let n=2;n<=24;n+=2){const u=n/28,q=point(u,v).addScaledVector(normal(u,v),.021);q.x*=side;points.push(q);}const g=new T.TubeGeometry(new T.CatmullRomCurve3(points),20,.005,5);resources.add(g);const rib=new T.Mesh(g,ribPaint);rib.name='membrane-rib';wing.add(rib);}
 }
}

// A fitted annular muzzle and recessed bowl share a moving lip boundary.
// The outer skin stays on the original face while expression opens the inner contour.
export function facialRelief({T,face,head,coat,trim,resources,expression}){
 head.updateMatrix();head.geometry.computeBoundingBox();const bounds=head.geometry.boundingBox.clone().applyMatrix4(head.matrix),size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
 const cy=center.y-size.y*.23,W=size.x*.235,H=size.y*.15,depth=size.z*.10,mw=size.x*.102,mh=size.y*.025;
 const proxy=new T.Mesh(head.geometry,head.material);proxy.matrixWorld.copy(head.matrix);const cache=new Map();
 const skin=(x,y)=>{const key=x.toFixed(5)+'/'+y.toFixed(5);if(!cache.has(key)){const hit=new T.Raycaster(new T.Vector3(x,y,bounds.max.z+2),new T.Vector3(0,0,-1)).intersectObject(proxy,false)[0];cache.set(key,hit?.point.z??bounds.max.z);}return cache.get(key);};
 const group=new T.Group();group.name=expression?'expression-mouth':'sculpted-mouth';face.add(group);
 const surfacePaint=new T.MeshStandardMaterial({vertexColors:true,roughness:.7}),inside=new T.MeshStandardMaterial({color:0x35282d,roughness:.91});resources.add(surfacePaint);resources.add(inside);
 const lip=(angle,r,factor)=>{
  const mouthY=cy-H*.17,x=Math.cos(angle)*(mw+(W-mw)*r),y=(mouthY+Math.sin(angle)*mh*factor)*(1-r)+(cy+Math.sin(angle)*H)*r;
  // Continuous lateral cheeks meet a quiet upper lip and a fuller lower lip.
  const lateral=.74+.26*Math.cos(angle)**2;
  const ridge=.018*(Math.sin(angle)<0?1.25:.72)*Math.exp(-(((r-.13)/.12)**2));
  return new T.Vector3(x,y,skin(x,y)+depth*lateral*(1-r)**1.6+ridge+.002);
 };
 function geometry(kind,factor){
  const p=[],colors=[],indices=[],N=40,R=kind==='skin'?9:7;
  if(kind==='skin'){
   for(let j=0;j<=R;j++)for(let i=0;i<N;i++){
    const r=j/R,a=i*2*Math.PI/N,q=lip(a,r,factor);p.push(...q.toArray());
    const tint=coat.clone().lerp(trim,(1-r)*.79);colors.push(tint.r,tint.g,tint.b);
    if(j){const u=j*N+i,v=j*N+(i+1)%N;indices.push(u-N,u,v-N,v-N,u,v);}
   }
  }else{
   const mouthY=cy-H*.17; p.push(0,mouthY,skin(0,mouthY)+depth*.17);
   for(let j=1;j<=R;j++)for(let i=0;i<N;i++){
    const r=j/R,a=i*2*Math.PI/N,edge=lip(a,0,factor),x=edge.x*r,y=mouthY+(edge.y-mouthY)*r;
    p.push(x,y,skin(x,y)+depth*.17+(edge.z-skin(edge.x,edge.y)-depth*.17)*r*r);
    const u=1+(j-1)*N+i,v=1+(j-1)*N+(i+1)%N;
    if(j===1)indices.push(0,u,v);else indices.push(u-N,u,v-N,v-N,u,v);
   }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));if(colors.length)g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();return g;
 }
 const meshes=[];
 for(const [kind,paint]of [['skin',surfacePaint],['bowl',inside]]){
  const g=geometry(kind,1),opened=geometry(kind,2.6);g.morphAttributes.position=[opened.attributes.position.clone()];g.morphAttributes.normal=[opened.attributes.normal.clone()];opened.dispose();resources.add(g);
  const mesh=new T.Mesh(g,paint);mesh.name=kind==='skin'?'mouth-volume':'mouth-cavity';mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);meshes.push(mesh);
 }
 for(const name of ['legacy-muzzle','muzzle-pad'])for(const node of face.getObjectsByProperty('name',name))node.removeFromParent();
 const nose=face.getObjectByName('legacy-nose');if(nose)nose.position.z=skin(nose.position.x,nose.position.y)+depth*.55;
 return {group,tick(t,dt,state={}){const desired=state.outcome==='won'?.85:state.outcome==='lost'?.28:state.pressure==='urgent'?.48:expression==='bright'?.35:0;for(const mesh of meshes){const before=mesh.morphTargetInfluences[0]??0;mesh.morphTargetInfluences[0]=dt===0?desired:before+(desired-before)*(1-Math.exp(-Math.max(0,dt)*12));}}};
}

// A single tapered skin crosses elbow, wrist and palm. Controls stay in the
// moving limb's local coordinates; no disconnected ball is needed at the seam.
export function limbSurface(T,points,radii,flatness=.85){
 if(points.length!==radii.length||points.length<3)throw Error('Limb controls require matching radii');
 const fractions=[0];let total=0;
 for(let i=1;i<points.length;i++){total+=new T.Vector3(...points[i]).distanceTo(new T.Vector3(...points[i-1]));fractions.push(total);}
 if(total<1e-5)throw Error('Limb needs nonzero reach');
 const radius=t=>{const x=t*total;let i=1;while(i<fractions.length-1&&x>fractions[i])i++;const u=(x-fractions[i-1])/Math.max(1e-6,fractions[i]-fractions[i-1]),f=u*u*(3-2*u);return Math.max(.002,radii[i-1]+(radii[i]-radii[i-1])*f);};
 return sweep(T,points.map(p=>new T.Vector3(...p)),radius,flatness);
}


// Explicit outlines are independent of animal names. Shared shoulders retain
// flight animation while the surface expresses its own structure and material.
export function fitWings({T,torso,style,coat,trim,resources}){
 const V=(...a)=>new T.Vector3(...a);
 const own=g=>(resources.add(g),g);
 const ribPaint=new T.MeshStandardMaterial({color:coat.color.clone().lerp(trim.color,.42),roughness:.79});resources.add(ribPaint);
 for(const wing of torso.children.filter(o=>o.name==='wing')){
  wing.clear();const side=Math.sign(wing.position.x)||1,root=new T.Group();root.name='wing-'+style;root.scale.x=side;wing.add(root);
  const solid=(g,m,name)=>{const o=new T.Mesh(own(g),m);o.name=name;o.castShadow=o.receiveShadow=true;root.add(o);return o;};
  const stroke=(path,r=.018)=>solid(new T.TubeGeometry(new T.CatmullRomCurve3(path.map(p=>V(...p))),20,r,6),ribPaint,'wing-spar');
  if(style==='membrane'){
   const outline=new T.Shape();outline.moveTo(-.13,-.28);outline.quadraticCurveTo(.22,.12,.63,.63);
   outline.quadraticCurveTo(.94,.83,1.73,.73);
   outline.quadraticCurveTo(1.31,.42,1.45,-.1);outline.quadraticCurveTo(1.1,.15,.97,-.48);
   outline.quadraticCurveTo(.72,-.16,.54,-.7);outline.quadraticCurveTo(.25,-.27,-.13,-.38);outline.closePath();
   const g=new T.ExtrudeGeometry(outline,{depth:.045,steps:1,bevelEnabled:true,bevelSegments:2,bevelSize:.018,bevelThickness:.014,curveSegments:12});
   solid(g,coat,'membrane-skin').position.z=-.23;
   const wrist=[.63,.63,-.17];stroke([[-.1,-.22,-.17],[.2,.05,-.17],wrist,[1.15,.78,-.17],[1.73,.73,-.17]],.035);
   for(const tip of [[1.45,-.1,-.17],[.97,-.48,-.17],[.54,-.7,-.17]])stroke([wrist,[.76,(tip[1]+.63)*.45,-.15],tip],.018);
  }else if(style==='feather'){
   stroke([[-.1,-.18,-.22],[.45,.25,-.23],[.99,.37,-.25]],.065);
   for(let i=0;i<7;i++){
    const rootPoint=[.08+i*.104,-.11+i*.062,-.2],tip=[1.18+i*.072,-.83+i*.214,-.27-i*.012];
    const mid=[rootPoint[0]+(tip[0]-rootPoint[0])*.61,rootPoint[1]+(tip[1]-rootPoint[1])*.48,-.16];
    const g=sweep(T,[V(...rootPoint),V(...mid),V(...tip)],t=>(.034+.117*Math.sin(Math.PI*t)**.72)*(1-t*.88),.24,V(0,1,0));
    solid(g,i%3===0?trim:coat,'primary-feather');
    stroke([rootPoint,mid,tip],.007);
   }
  }else if(style==='petal'){
   for(const [i,path]of [ [[-.1,-.2,-.2],[.69,.62,-.27],[1.61,1.03,-.36]], [[-.1,-.2,-.2],[.74,-.24,-.32],[1.47,-.63,-.39]] ].entries()){
    solid(sweep(T,path.map(p=>V(...p)),t=>.014+(i?.29:.33)*Math.sin(Math.PI*t)**.7,.14,V(0,1,0)),i?trim:coat,'petal-skin');
    stroke(path.map(([x,y,z])=>[x,y,z+.045]),.012);
   }
  }else throw Error('Unknown wing silhouette '+style);
 }
}

export function silhouetteEar({T,parent,style,coat,inner,resources}){
 const height=style==='long'?1.45:style==='point'?.96:.65;
 const width=style==='long'?.24:style==='point'?.31:.35;
 const V=(...p)=>new T.Vector3(...p),path=[V(0,-.12,0),V(.02,height*.45,-.025),V(.055,height,-.07)];
 const profile=t=>width*(style==='point'?(1-t)**.72+.007:.04+Math.sin(Math.PI*(.07+t*.93))**.63);
 for(const inset of [false,true]){
  const g=sweep(T,path,profile,.43,V(1,0,0));resources.add(g);
  const o=new T.Mesh(g,inset?inner:coat);o.name=inset?'ear-inner':'ear-outline';o.castShadow=o.receiveShadow=true;
  if(inset){o.scale.set(.61,.79,.51);o.position.set(.006,height*.06,width*.36);}
  parent.add(o);
 }
}
