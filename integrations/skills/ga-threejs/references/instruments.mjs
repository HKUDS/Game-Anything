// Functional tool assemblies. Coordinates are local metres, ground y=0, front +z.
export function instruments({T,root,plan={},palette={},rand=()=>.5,kind}) {
  if(!['mechanics','optics','culture','dispatch','beacon'].includes(kind))throw Error('Unknown instrument kind');
  const p={ink:0x263947,mid:0x7e938a,trim:0xc7a76b,glow:0xffda85,...palette};
  const night=['night','dusk'].includes(plan.light),organic=plan.dressing==='botanical';
  const paints={
    dark:new T.MeshStandardMaterial({color:p.ink,roughness:.68,metalness:.2}),
    brass:new T.MeshStandardMaterial({color:p.trim,roughness:.3,metalness:.66}),
    body:new T.MeshStandardMaterial({color:p.mid,roughness:.7}),
    ceramic:new T.MeshStandardMaterial({color:0xe7d9b8,roughness:.45}),
    wood:new T.MeshStandardMaterial({color:new T.Color(p.mid).lerp(new T.Color(0x85543b),.62),roughness:.85}),
    leaf:new T.MeshStandardMaterial({color:organic?0x6d9d58:0x508472,roughness:.75}),
    glass:new T.MeshStandardMaterial({color:new T.Color(p.glow).lerp(new T.Color(0x5fa9bc),.65),roughness:.13,metalness:.2}),
    light:new T.MeshBasicMaterial({color:night?p.glow:new T.Color(p.trim).lerp(new T.Color(0xffffff),.25)}),
  };
  const cache=new Map();
  const own=(id,make)=>{if(!cache.has(id))cache.set(id,make());return cache.get(id);};
  function mesh(g,m,x,y,z,s=[1,1,1],name=''){
    const o=new T.Mesh(g,paints[m]);o.position.set(x,y,z);o.scale.set(...s);o.name=name;
    o.castShadow=m!=='light'&&m!=='glass';o.receiveShadow=true;root.add(o);return o;
  }
  const box=(m,x,y,z,w,h,d,name)=>mesh(own('box',()=>new T.BoxGeometry()),m,x,y,z,[w,h,d],name);
  const cyl=(m,x,y,z,r,h,n=16,name)=>mesh(own('cyl'+n,()=>new T.CylinderGeometry(1,1,1,n)),m,x,y,z,[r,h,r],name);
  const sphere=(m,x,y,z,w,h,d,name)=>mesh(own('ball',()=>new T.SphereGeometry(1,12,8)),m,x,y,z,[w,h,d],name);
  function strut(m,a,b,r=.007,name='connector'){
    const delta=new T.Vector3(...b).sub(new T.Vector3(...a)),o=cyl(m,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,r,delta.length(),8,name);
    o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());return o;
  }
  function ring(m,x,y,z,r,t=.006,rotate=0,name='ring'){
    const o=mesh(own('ring'+r+'/'+t,()=>new T.TorusGeometry(r,t,5,28)),m,x,y,z,[1,1,1],name);o.rotation.x=rotate;return o;
  }
  function wire(m,points,r=.004,name='cable'){
    return mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),18,r,5,false),m,0,0,0,[1,1,1],name);
  }
  function dial(x,y,z,r){
    const base=cyl('brass',x,y,z,r,.025,20,'dial-rim');base.rotation.x=Math.PI/2;
    const face=cyl('ceramic',x,y,z+.016,r*.85,.008,20,'dial-face');face.rotation.x=Math.PI/2;
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6-.3,tick=box('dark',x+Math.sin(a)*r*.68,y+Math.cos(a)*r*.68,z+.023,.004,r*.12,.003,'graduation');tick.rotation.z=-a;
    }
    const a=-.65+rand()*1.3;
    strut('dark',[x,y,z+.028],[x+Math.sin(a)*r*.54,y+Math.cos(a)*r*.54,z+.028],.003,'needle');
    sphere('brass',x,y,z+.031,.009,.009,.005,'needle-hub');
  }
  function legs(y,w=.78,d=.42){
    for(const x of [-w/2,w/2])for(const z of [-d/2,d/2]){
      box('dark',x,y/2,z,.026,y,.026,'support-leg');box('brass',x,.012,z,.05,.024,.047,'ground-foot');
    }
  }
  root.userData.instruments={kind};
  if(kind==='mechanics'){
    const top=.36,gearY=.68+rand()*.035;
    legs(top,.8,.42);box('wood',0,top,0,.91,.045,.52,'repair-bench');
    for(const x of [-.29,.29]){strut('dark',[x,top+.02,-.1],[x,.88,-.1],.012,'gear-bearing-frame');box('brass',x,.88,-.1,.055,.04,.07);}
    strut('dark',[-.29,.87,-.1],[.29,.87,-.1],.009);
    function gear(x,y,z,r,teeth){
      const shape=new T.Shape();
      for(let i=0;i<teeth*4;i++){
        const a=i*Math.PI/(2*teeth),radius=[.89,1,1,.89][i%4]*r,px=Math.sin(a)*radius,py=Math.cos(a)*radius;
        if(!i)shape.moveTo(px,py);else shape.lineTo(px,py);
      }
      shape.closePath();const hole=new T.Path();hole.absarc(0,0,r*.61,0,Math.PI*2,true);shape.holes.push(hole);
      mesh(new T.ExtrudeGeometry(shape,{depth:.015,bevelEnabled:true,bevelSize:.0015,bevelThickness:.0015,bevelSegments:1,curveSegments:14}), 'brass',x,y,z,[1,1,1],'meshing-gear');
      for(let i=0;i<3;i++){
        const a=i*2*Math.PI/3;
        strut('brass',[x,y,z+.007],[x+Math.sin(a)*r*.64,y+Math.cos(a)*r*.64,z+.007],.008,'gear-spoke');
      }
      const axle=cyl('dark',x,y,z-.03,.019,.13,10,'gear-axle');axle.rotation.x=Math.PI/2;
      sphere('brass',x,y,z+.022,.026,.026,.012,'bearing');
    }
    gear(-.13,gearY,0,.177,16);gear(.143,gearY-.035,.003,.111,10);
    strut('dark',[.28,.38,.08],[.28,.52,.08],.011,'gauge-stand');dial(.28,.52,.12,.086);
    box('dark',-.29,.445,.15,.18,.1,.13,'precision-vise');box('brass',-.29,.495,.15,.22,.018,.13,'vise-jaws');
    strut('brass',[-.38,.437,.14],[-.2,.437,.14],.007,'vise-screw');
    strut('dark',[-.19,.41,.05],[.11,.41,.05],.004,'caliper');
    for(const x of [-.19,.025])strut('brass',[x,.41,.05],[x,.41,.13],.004,'caliper-jaw');
    wire('dark',[[.27,.4,-.07],[.4,.27,-.1],[.4,.025,.12]],.006);
    box('light',0,.86,-.08,.32,.006,.012,'task-light');
    for(let i=0;i<4;i++)box('brass',-.07+i*.025,.39,-.17,.014,.012,.025,'loose-fastener');
  }else if(kind==='optics'){
    const pivot=.54+rand()*.025;
    for(let i=0;i<3;i++){
      const a=i*2*Math.PI/3,foot=[Math.sin(a)*.43,.014,Math.cos(a)*.24];
      strut('dark',foot,[0,pivot,0],.016,'tripod-leg');cyl('brass',foot[0],.012,foot[2],.031,.024,8,'tripod-foot');
      strut('brass',[foot[0]*.55,.2,foot[2]*.55],[0,.26,0],.004,'tripod-spreader');
    }
    cyl('brass',0,.44,0,.049,.16,12,'azimuth-bearing');
    ring('brass',0,pivot+.04,0,.255,.012,0,'declination-ring');
    for(let i=0;i<20;i++){
      const a=i*Math.PI/10,tick=box('ceramic',Math.sin(a)*.244,pivot+.04+Math.cos(a)*.244,.012,.004,i%5?.014:.027,.005,'graduation');tick.rotation.z=-a;
    }
    const a=[-.17,pivot-.025,-.13],b=[.21,pivot+.22,.16];
    strut('body',a,b,.063,'telescope-tube');
    const direction=new T.Vector3(...b).sub(new T.Vector3(...a)).normalize();
    for(const [point,r]of [[a,.069],[b,.073]]){
      const band=ring('brass',...point,r,.009);band.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),direction);
    }
    const lens=cyl('glass',...b,.058,.008,16,'objective-lens');lens.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),direction);
    strut('dark',a,[-.22,pivot-.058,-.17],.026,'eyepiece');
    strut('brass',[0,.31,0],[.25,.31,.1],.008,'gauge-mount');dial(.25,.31,.14,.067);
    box('wood',-.29,.065,.16,.23,.13,.19,'instrument-case');
    for(const x of [-.35,-.23])box('brass',x,.07,.259,.011,.025,.005,'case-latch');
    box('ceramic',-.29,.138,.15,.16,.008,.13,'folded-chart');
    strut('brass',[0,pivot,0],[.18,pivot,.04],.009,'adjustment-screw');
    sphere('dark',.2,pivot,.043,.023,.023,.018,'adjustment-knob');
    box(night?'light':'ceramic',0,pivot+.292,.01,.017,.009,.011,'night-sight-marker');
  }else if(kind==='culture'){
    legs(.76,.78,.36);
    for(const y of [.12,.47,.77]){
      box('wood',0,y,0,.88,.025,.43,'cultivation-shelf');
      box('light',0,y-.014,-.04,.74,.005,.009,'grow-strip');
      if(y>.7)continue;
      for(let i=0;i<3;i++){
        const x=-.28+i*.28,soilY=y+.074;
        cyl('ceramic',x,y+.04,0,.079,.066,12,'culture-pot');cyl('dark',x,soilY,0,.068,.006,12,'soil');
        const h=.13+rand()*.065;
        strut('leaf',[x,soilY,0],[x+.02,soilY+h,.005],.004,'stem');
        for(let j=0;j<4;j++){
          const side=j%2?1:-1,yy=soilY+.04+j*.027;
          const leaf=sphere('leaf',x+side*.035,yy,.009,.045,.011,.024,'leaf');leaf.rotation.z=side*.4;
        }
        box('ceramic',x,soilY+.03,.055,.023,.034,.004,'plant-label');
      }
    }
    // Open glass ribs retain a clear view through the bell after static batching.
    for(const x of [-.28,.28]){
      ring('brass',x,.49,0,.105,.005,Math.PI/2,'bell-rim');
      for(let i=0;i<3;i++){
        const a=i*Math.PI/3,points=[];
        for(let j=0;j<=10;j++){const t=j*Math.PI/10;points.push([x+Math.cos(t)*.103*Math.cos(a),.49+Math.sin(t)*.225,Math.cos(t)*.103*Math.sin(a)]);}
        wire('glass',points,.0025,'glass-bell-rib');
      }
      sphere('glass',x,.727,0,.011,.015,.011,'bell-handle');
    }
    cyl('body',.37,.046,.2,.047,.09,12,'watering-can');
    strut('brass',[.4,.073,.2],[.46,.15,.24],.007,'watering-spout');
  }else if(kind==='dispatch'){
    legs(.35,.8,.37);box('wood',0,.36,0,.91,.035,.5,'sorting-counter');
    box('dark',-.2,.59,-.13,.41,.42,.16,'mailbox-bank');
    for(let i=0;i<2;i++)for(let j=0;j<3;j++){
      const x=-.33+i*.25,y=.43+j*.13;
      box('wood',x,y,-.032,.22,.111,.018,'mail-drawer');box('brass',x,y+.018,-.018,.047,.008,.007,'drawer-handle');
      box('ceramic',x,y-.024,-.018,.077,.023,.004,'address-label');
    }
    box('dark',.25,.405,.06,.24,.06,.2,'scale-base');
    cyl('brass',.25,.5,.055,.015,.13,10,'scale-pillar');
    cyl('brass',.25,.575,.055,.12,.014,16,'weigh-pan');
    dial(.25,.454,.159,.057);
    for(let i=0;i<2;i++){
      const x=-.27+i*.14,parcel=box('ceramic',x,.4,.14,.11,.055,.095,'small-parcel');parcel.rotation.y=(rand()-.5)*.2;
      box('brass',x,.43,.14,.011,.006,.097,'parcel-binding');box('wood',x,.43,.14,.111,.006,.009,'parcel-binding');
    }
    cyl('dark',.005,.43,.13,.028,.09,12,'postmark-handle');cyl('brass',.005,.385,.13,.044,.014,16,'postmark-stamp');
    box('dark',.105,.387,.16,.065,.015,.072,'ink-pad');
    box('ceramic',.09,.396,-.13,.12,.004,.082,'letter');
    strut('wood',[.03,.401,-.171],[.09,.401,-.13],.002,'envelope-seam');strut('wood',[.15,.401,-.171],[.09,.401,-.13],.002,'envelope-seam');
    box('wood',-.2,.808,-.13,.44,.016,.18,'mailbox-cornice');
    box('light',-.2,.799,-.027,.3,.006,.012,'sorting-light');
  }else{
    // A signal pole, a cleat and a rope ladder share a working quay edge.
    for(const x of [-.33,.33]){
      box('wood',x,.03,0,.13,.06,.37,'dock-footing');
      strut('wood',[x,.03,-.08],[x,.55,-.08],.038,'quay-pile');
      cyl('brass',x,.57,-.08,.055,.025,10,'pile-cap');
    }
    for(const y of [.25,.47])strut('dark',[-.33,y,-.08],[.33,y,-.08],.014,'quay-rail');
    const mastX=.21,height=.83+rand()*.05;
    cyl('dark',mastX,height/2,.08,.023,height,12,'signal-mast');
    cyl('brass',mastX,.035,.08,.067,.07,12,'mast-shoe');
    for(const [i,y]of [[0,height-.16],[1,height-.065]]){
      cyl('dark',mastX,y,.08,.061,.078,12,'lantern-housing');
      cyl(i||night?'light':'glass',mastX,y,.08,.055,.052,12,'signal-light');
      for(const side of [-1,1])strut('brass',[mastX+side*.044,y-.04,.121],[mastX+side*.044,y+.04,.121],.003,'lantern-cage');
    }
    mesh(new T.ConeGeometry(.075,.05,12),'brass',mastX,height+.005,.08,[1,1,1],'signal-cap');
    cyl('dark',-.22,.09,.16,.038,.18,12,'bollard');strut('brass',[-.31,.15,.16],[-.13,.15,.16],.016,'mooring-cleat');
    for(let i=0;i<3;i++)ring('wood',-.22,.045+i*.009,.16,.067-i*.006,.005,Math.PI/2,'coiled-rope');
    for(const x of [-.09,.07])wire('wood',[[x,.5,-.055],[x,.25,.01],[x,.008,.17]],.005,'rope-ladder');
    for(let i=0;i<5;i++){const t=i/4;strut('wood',[-.09,.49-t*.44,-.05+t*.2],[.07,.49-t*.44,-.05+t*.2],.009,'ladder-rung');}
  }
  return root;
}
