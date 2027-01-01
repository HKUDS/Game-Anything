// Local +z is forward. The support plane is y=0 in every drive configuration.
export function makeChassis({T,plan={}}){
 const shape=plan.shape??{},drive=shape.drive??'wheels';
 if(!['wheels','tracks','hover'].includes(drive))throw Error('Unknown drive '+drive);
 const clamp=(n,a,b)=>Number.isFinite(n)?Math.max(a,Math.min(b,n)):1;
 const w=clamp(shape.width,.7,1.4),h=clamp(shape.height,.7,1.4),profile=shape.profile??'box';
 const root=new T.Group();root.name='chassis-'+drive;
 const hull=new T.Group();hull.name='hull';root.add(hull);
 const resources=new Set(),wheels=[],links=[],thrusters=[],struts=[];
 const own=x=>(resources.add(x),x);
 const paint=(color,roughness=.58,metalness=.14)=>own(new T.MeshStandardMaterial({color,roughness,metalness}));
 const coat=paint(plan.coat??0xd4914e),trim=paint(plan.trim??0xd5e0d9),accent=paint(plan.accent??0x55d2ce,.3,.45);
 const steel=paint(0x52636a,.4,.72),dark=paint(0x202d37,.65,.3),rubber=paint(0x26313b,.95,.02),glass=paint(0x203f4c,.16,.5),seam=paint(0x35434b,.8,.08);
 const lamp=paint(0xffe3a0,.3,.1);lamp.emissive.setHex(0xffc451);lamp.emissiveIntensity=.9;
 const jet=paint(0x7cebe7,.3,.2);jet.emissive.setHex(0x33b5df);jet.emissiveIntensity=1.3;
 function node(name,x=0,y=0,z=0,p=hull){const o=new T.Group();o.name=name;o.position.set(x,y,z);p.add(o);return o;}
 function mesh(g,m,x=0,y=0,z=0,p=hull,name=''){const o=new T.Mesh(own(g),m);o.name=name;o.position.set(x,y,z);p.add(o);o.castShadow=o.receiveShadow=true;return o;}
 function rounded(x,y,z,r){
  r=Math.min(r,x/2,y/2,z/2);const g=new T.BoxGeometry(x,y,z,4,4,4),a=g.attributes.position;
  for(let i=0;i<a.count;i++){
   const p=new T.Vector3(a.getX(i),a.getY(i),a.getZ(i)),q=new T.Vector3(Math.max(-x/2+r,Math.min(x/2-r,p.x)),Math.max(-y/2+r,Math.min(y/2-r,p.y)),Math.max(-z/2+r,Math.min(z/2-r,p.z)));
   p.sub(q).normalize().multiplyScalar(r).add(q);a.setXYZ(i,p.x,p.y,p.z);
  }
  g.computeVertexNormals();return g;
 }
 const box=(m,x,y,z,a,b,c,r=.035,p=hull,name='')=>mesh(rounded(a,b,c,r),m,x,y,z,p,name);
 function cyl(m,x,y,z,r,d,p=hull,axis='y',name=''){
  const o=mesh(new T.CylinderGeometry(r,r,d,16,1),m,x,y,z,p,name);
  if(axis==='x')o.rotation.z=Math.PI/2;if(axis==='z')o.rotation.x=Math.PI/2;return o;
 }
 const floor=drive==='hover'?.42:.51;
 box(dark,0,floor+.03,0,1.58*w,.25,2.15,.1,hull,'underbody');
 const cabin=node('cabin',0,0,profile==='pear'?-.13:0);
 const cabinWidth=1.5*w,cabinHeight=.92*h,cabinY=floor+.37+cabinHeight/2;
 const body=box(coat,0,cabinY,-.17,cabinWidth,cabinHeight,1.52,profile==='box'?.13:.27,cabin,'cab-shell');
 if(profile==='pear'||profile==='taper'){
  const p=body.geometry.attributes.position;
  for(let i=0;i<p.count;i++){let y=p.getY(i)/cabinHeight;p.setX(i,p.getX(i)*(profile==='pear'?1-.28*y:1+.2*y));}body.geometry.computeVertexNormals();
 }
 const windshieldZ=.61;
 box(dark,0,cabinY+.12,windshieldZ,cabinWidth*.86,cabinHeight*.53,.07,.07,cabin,'windshield-gasket');
 box(glass,0,cabinY+.13,windshieldZ+.043,cabinWidth*.76,cabinHeight*.42,.026,.045,cabin,'windshield');
 // An offset wiper and reflections communicate a vehicle windshield without a face.
 const reflection=box(trim,-.35*w,cabinY+.18,windshieldZ+.062,.045,cabinHeight*.26,.009,.004,cabin,'glass-reflection');reflection.rotation.z=-.24;
 const wiper=box(steel,.24*w,cabinY-.012,windshieldZ+.068,.022,.19*h,.014,.005,cabin,'wiper');wiper.rotation.z=-.55;
 for(const side of [-1,1]){
  box(dark,side*(cabinWidth/2+.006),cabinY+.1,-.12,.065,cabinHeight*.52,.84,.055,cabin,'side-window-frame');
  box(glass,side*(cabinWidth/2+.043),cabinY+.1,-.12,.02,cabinHeight*.39,.72,.03,cabin,'side-window');
  box(trim,side*(cabinWidth/2+.064),cabinY-.23,-.13,.03,.045,.21,.012,cabin,'door-handle');
  box(seam,side*(cabinWidth/2+.024),cabinY-.19,-.34,.018,.23,.015,.004,cabin,'door-seam');
  box(trim,side*.6*w,floor+.3,1.01,.29,.23,.17,.05,hull,'headlamp-casing');
  box(lamp,side*.6*w,floor+.3,1.105,.19,.115,.027,.025,hull,'headlamp');
  box(dark,side*.42*w,floor+.32,-1.055,.36,.1,.06,.015,hull,'rear-grille');
  box(accent,side*.42*w,floor+.34,-1.1,.2,.04,.016,.01,hull,'tail-marker');
  for(const z of [-.76,.55])for(const x of [.21,.61])cyl(steel,side*x*w,cabinY+cabinHeight/2+.014,z,.035,.025,cabin,'y','roof-fastener');
  const mirror=node('mirror',side*(cabinWidth/2+.17),cabinY+.04,.4,cabin);box(steel,-side*.06,0,0,.19,.027,.027,.008,mirror);box(dark,0,.065,0,.15,.2,.1,.035,mirror);box(glass,0,.065,.055,.1,.14,.012,.01,mirror);
 }
 box(trim,0,floor+.17,1.04,1.77*w,.13,.17,.04,hull,'front-bumper');box(steel,0,floor+.17,-1.13,1.72*w,.1,.15,.035,hull,'rear-bumper');
 box(coat,0,floor+.39,.77,1.52*w,.24,.52,.09,hull,'hood');
 box(dark,0,floor+.275,1.105,.57*w,.14,.028,.015,hull,'grille');
 for(let j=0;j<6;j++)box(steel,(j-2.5)*.078*w,floor+.275,1.125,.019,.11,.014,.003,hull,'grille-bar');
 // Roof and hood seams have real depth and remain legible under side lighting.
 for(const side of [-1,1])box(seam,side*.59*w,floor+.515,.78,.012,.01,.35,.003,hull,'hood-seam');
 const rackY=cabinY+cabinHeight/2+.1;
 for(const z of [-.65,.15])box(steel,0,rackY,z,1.4*w,.055,.06,.013,cabin,'roof-rack');
 for(const x of [-.58,.58])box(trim,x*w,rackY+.035,-.25,.065,.065,1.16,.016,cabin,'roof-rail');
 if(drive==='wheels'){
  for(const z of [-.72,.72]){
   cyl(steel,0,.362,z,.048,1.86*w,root,'x','axle');
   for(const side of [-1,1]){
    const wheel=node('wheel',side*.86*w,.362,z,root);wheels.push(wheel);
    cyl(rubber,0,0,0,.355,.26,wheel,'x','tire');
    const lip=mesh(new T.TorusGeometry(.31,.035,5,20),rubber,side*.125,0,0,wheel,'sidewall');lip.rotation.y=Math.PI/2;
    cyl(steel,side*.141,0,0,.225,.025,wheel,'x','rim');cyl(trim,side*.16,0,0,.16,.03,wheel,'x','wheel-hub');cyl(accent,side*.184,0,0,.065,.029,wheel,'x','hub-cap');
    for(let j=0;j<6;j++){const a=j*Math.PI/3;cyl(dark,side*.181,Math.sin(a)*.12,Math.cos(a)*.12,.022,.018,wheel,'x','lug');}
    const tread=own(new T.InstancedMesh(own(rounded(.246,.018,.06,.003)),dark,18)),pose=new T.Object3D();tread.name='tread';tread.castShadow=tread.receiveShadow=true;
    for(let j=0;j<18;j++){const a=j*Math.PI/9;pose.position.set(0,Math.cos(a)*.353,Math.sin(a)*.353);pose.rotation.x=a;pose.updateMatrix();tread.setMatrixAt(j,pose.matrix);}wheel.add(tread);
    box(coat,side*.86*w,.74,z,.34,.12,.81,.08,hull,'fender');
   }
  }
 }else if(drive==='tracks'){
  function trackPoint(u){
   u=((u%1)+1)%1;const r=.315,length=2*.65*2+Math.PI*2*r,d=u*length;
   if(d<1.3)return {z:-.65+d,y:.67,a:0};
   if(d<1.3+Math.PI*r){const a=(d-1.3)/r;return {z:.65+r*Math.sin(a),y:.355+r*Math.cos(a),a};}
   if(d<2.6+Math.PI*r)return {z:.65-(d-1.3-Math.PI*r),y:.04,a:Math.PI};
   const a=(d-2.6-Math.PI*r)/r+Math.PI;return {z:-.65+r*Math.sin(a),y:.355+r*Math.cos(a),a};
  }
  for(const side of [-1,1]){
   const p=node('track',side*.88*w,0,0,root);
   for(let j=0;j<5;j++){
    const q=node('road-wheel',0,.345,(j-2)*.32,p);wheels.push(q);cyl(rubber,0,0,0,.24,.24,q,'x','road-tire');cyl(steel,side*.135,0,0,.18,.03,q,'x','road-rim');cyl(accent,side*.16,0,0,.058,.03,q,'x','road-hub');
   }
   const batch=own(new T.InstancedMesh(own(rounded(.34,.065,.148,.012)),rubber,34)),pins=own(new T.InstancedMesh(own(rounded(.02,.033,.061,.005)),steel,34));
   batch.name='track-link';pins.name='track-pin';batch.castShadow=batch.receiveShadow=pins.castShadow=pins.receiveShadow=true;p.add(batch,pins);links.push({batch,pins,side,path:trackPoint});
   box(coat,side*.88*w,.77,0,.4,.12,2.02,.06,hull,'track-guard');
  }
 }else{
  for(const side of [-1,1])for(const z of [-.72,.72]){
   const p=node('thruster',side*.85*w,.43,z,root);thrusters.push(p);box(steel,-side*.12,.08,0,.5,.105,.17,.035,p,'outrigger');
   cyl(dark,0,0,0,.26,.24,p,'y','thruster-cowl');cyl(accent,0,.13,0,.19,.065,p,'y','induction-ring');cyl(jet,0,-.14,0,.17,.035,p,'y','nozzle');
   const plume=mesh(new T.ConeGeometry(.13,.25,12),jet,0,-.26,0,p,'plume');plume.rotation.z=Math.PI;
   struts.push(plume);
  }
 }
 let disposed=false,previousTime,roll=0,treadPhase=0;
 function update(t=0,move=0,hit=0,win=0){
  if(disposed)return;
  t=Number.isFinite(t)?t:0;move=Number.isFinite(move)?Math.max(0,Math.min(1,move)):0;hit=Number.isFinite(hit)?Math.max(0,Math.min(1,hit)):0;win=Number.isFinite(win)?Math.max(0,Math.min(1,win)):0;
  const dt=previousTime===undefined?0:Math.max(0,Math.min(.1,t-previousTime));previousTime=t;roll+=dt*move*5;treadPhase+=dt*move*.55;
  hull.position.y=move*.025*Math.sin(t*35)+(drive==='hover'?.065*Math.sin(t*2.4):0)+win*.055;
  hull.rotation.x=-move*.045+hit*.075*Math.sin(t*23);hull.rotation.z=hit*.035*Math.sin(t*31);
  for(const q of wheels)q.rotation.x=roll;
  const pose=new T.Object3D();
  for(const {batch,pins,side,path}of links){
   for(let i=0;i<34;i++){const a=path(i/34+treadPhase);pose.position.set(0,a.y,a.z);pose.rotation.set(a.a,0,0);pose.updateMatrix();batch.setMatrixAt(i,pose.matrix);pose.position.x=side*.18;pose.updateMatrix();pins.setMatrixAt(i,pose.matrix);}
   batch.instanceMatrix.needsUpdate=pins.instanceMatrix.needsUpdate=true;batch.computeBoundingSphere();pins.computeBoundingSphere();
  }
  for(const [i,q]of thrusters.entries())q.position.y=.43+.03*Math.sin(t*3+i);
  for(const q of struts)q.scale.y=.75+.3*move+.14*Math.sin(t*14);
  lamp.emissiveIntensity=.9+win*.7+hit*.3*Math.sin(t*22);jet.emissiveIntensity=1.3+move*.6;
 }
 update();
 return {root,update,dispose(){if(disposed)return;disposed=true;root.removeFromParent();for(const v of resources)v.dispose();}};
}
