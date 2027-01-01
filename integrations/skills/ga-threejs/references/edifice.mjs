// Architectural grammar in local metres. A caller places and scales this root.
// No images, external meshes, global randomness, lights or scene mutation.
export function edifice({T, root, plan = {}, rand = () => .5, palette = {}}) {
  const kind = plan.structure;
  if (!['spire', 'dome', 'vault', 'atelier'].includes(kind)) throw Error('structure must be spire, dome, vault or atelier');
  const p = {ink:0x273c48, mid:0x7c9298, trim:0xcdb98b, glow:0xffd795, ...palette};
  const night = plan.light === 'night' || plan.light === 'dusk';
  const mat = {
    dark:new T.MeshStandardMaterial({color:p.ink, roughness:.72, metalness:.18}),
    wall:new T.MeshStandardMaterial({color:p.mid, roughness:kind === 'vault' ? .98 : .73}),
    edge:new T.MeshStandardMaterial({color:p.trim, roughness:.48, metalness:kind === 'spire' ? .6 : .12}),
    glass:new T.MeshStandardMaterial({color:new T.Color(p.ink).lerp(new T.Color(p.mid),.48), roughness:.26, metalness:.24}),
    light:new T.MeshBasicMaterial({color:night ? p.glow : p.trim}),
    paper:new T.MeshStandardMaterial({color:0xe7d5ad, roughness:.9}),
    pigment:new T.MeshStandardMaterial({color:new T.Color(p.mid).offsetHSL(.12,.08,-.12), roughness:.82}),
  };
  const geos = new Map();
  const unit = (key, create) => { if (!geos.has(key)) geos.set(key, create()); return geos.get(key); };
  function put(geometry, material, pos, scale=[1,1,1], name='') {
    const m = new T.Mesh(geometry, mat[material]); m.position.set(...pos); m.scale.set(...scale);
    m.castShadow = material !== 'light'; m.receiveShadow = true; m.name=name; root.add(m); return m;
  }
  const box=(m,x,y,z,w,h,d,name)=>put(unit('box',()=>new T.BoxGeometry()),m,[x,y,z],[w,h,d],name);
  const cyl=(m,x,y,z,r,h,n=12)=>put(unit('cyl'+n,()=>new T.CylinderGeometry(1,1,1,n)),m,[x,y,z],[r,h,r]);
  const ball=(m,x,y,z,r,s=1)=>put(unit('ball',()=>new T.SphereGeometry(1,12,8)),m,[x,y,z],[r,r*s,r]);
  function beam(m,a,b,r=.009) {
    const d=new T.Vector3(...b).sub(new T.Vector3(...a));
    const o=cyl(m,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,r,d.length(),6);
    o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());return o;
  }
  function ring(m,x,y,z,r,t=.008,rotate=0) {
    const o=put(unit('torus'+r+','+t,()=>new T.TorusGeometry(r,t,5,32)),m,[x,y,z]);
    o.rotation.x=rotate;return o;
  }
  function stoneArc(cx,cy,z,r,depth,start=0,end=Math.PI,n=11) {
    const step=(end-start)/n;
    for(let i=0;i<n;i++) {
      const a=start+i*step+.014,b=start+(i+1)*step-.014;
      const shape=new T.Shape();
      shape.moveTo(Math.cos(a)*(r-.045),Math.sin(a)*(r-.045));
      shape.absarc(0,0,r-.045,a,b,false);
      shape.lineTo(Math.cos(b)*(r+.045),Math.sin(b)*(r+.045));
      shape.absarc(0,0,r+.045,b,a,true);shape.closePath();
      const g=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSize:.002,bevelThickness:.002,bevelSegments:1,curveSegments:2});
      put(g,i%3 ? 'wall':'edge',[cx,cy,z-depth/2]);
    }
  }
  function brick(m,x,y,z,w,h,d,name='weathered-stone') {
    const g=unit('chamfered-stone',()=>{
      const shape=new T.Shape();shape.moveTo(-.47,-.47);shape.lineTo(.47,-.47);shape.lineTo(.47,.47);shape.lineTo(-.47,.47);shape.closePath();
      return new T.ExtrudeGeometry(shape,{depth:.94,bevelEnabled:true,bevelSize:.03,bevelThickness:.03,bevelSegments:1,steps:1}).translate(0,0,-.47);
    });
    return put(g,m,[x,y,z],[w,h,d],name);
  }
  function blocks(x,z,w,d,height) {
    const levels=Math.round(height/.055);
    for(let i=0;i<levels;i++) {
      const shift=(rand()-.5)*.008;
      const block=brick('wall',x+shift,height*(i+.5)/levels,z,w*(.97+rand()*.045),height/levels-.002,d,'masonry-course');
      block.rotation.y=(rand()-.5)*.035;
      if(i%3===1)box('dark',x+w*.17,height*(i+.5)/levels,z+d*.505,w*.24,.0025,.001,'hairline-fracture');
    }
  }
  root.userData.edifice={structure:kind};
  // Each support meets the terrain independently. The set has no enclosing tray.
  if(kind==='dome') {
    cyl('wall',0,.022,0,.43,.044,20);
    for(let i=0;i<5;i++) {
      const z=.325+i*.043;
      brick('wall',Math.sin(i*.9)*.018,.012+(4-i)*.009,z,.27-i*.014,.024+(4-i)*.018,.095,'approach-step');
    }
  } else if(kind==='vault') {
    for(const x of [-.305,.305])for(let i=0;i<2;i++)brick('wall',x,.018+i*.028,-.075,.24-i*.035,.035,.29-i*.025,'buried-footing');
    for(let i=0;i<8;i++) {
      const a=i*2.4;
      const h=.025+rand()*.025;
      const rubble=brick('wall',Math.cos(a)*(.35+rand()*.09),h/2,Math.sin(a)*.26,.075+rand()*.05,h,.08,'eroded-foundation');
      rubble.rotation.y=a;
    }
  } else if(kind==='atelier') {
    for(const x of [-.38,.38])for(const z of [-.21,.2])brick('dark',x,.012,z,.07,.024,.07,'furniture-foot');
    box('pigment',-.06,.006,.17,.58,.008,.22,'woven-workmat');
  }
  if(kind==='spire'&&['optics','beacon'].includes(plan.equipment)){
    // A watch station has a clear sight line and a habitable gallery.
    const deck=.48+rand()*.09;
    for(const x of [-1,1])for(const z of [-1,1]){
      brick('wall',x*.322,.041,z*.23,.166,.082,.15,'isolated-footing');
      beam('dark',[x*.322,.07,z*.23],[x*.24,deck,z*.19],.031);
      beam('edge',[x*.318,.08,z*.23],[-x*.24,deck,z*.19],.014);
    }
    for(let j=-4;j<=4;j++)box('edge',j*.09,deck,0,.087,.036,.651,'watch-deck');
    for(let j=-4;j<=4;j++)for(const side of [-1,1]){
      box('dark',j*.09,deck+.078,side*.29,.012,.148,.012);
    }
    for(const side of [-1,1])box('edge',0,deck+.146,side*.29,.784,.022,.022);
    cyl('wall',0,deck+.073,0,.274,.132,8);
    cyl(night?'light':'glass',0,deck+.237,0,.25,.21,8);
    for(let j=0;j<8;j++){
      const a=j*Math.PI/4;
      cyl('dark',Math.sin(a)*.25,deck+.24,Math.cos(a)*.25,.017,.224,6);
    }
    cyl('dark',0,deck+.348,0,.34,.03,8);
    put(new T.ConeGeometry(.398,.206,8),'pigment',[0,deck+.46,0],[1,1,1],'lookout-roof');
    cyl('edge',0,deck+.59,0,.017,.116,8);
    ball('light',0,deck+.656,0,.032);
    for(const dx of [-.065,.065])beam('dark',[dx,0,.41],[dx,deck,.33],.009);
    for(let i=1;i<9;i++)box('edge',0,deck*i/9,.41-.08*i/9,.137,.015,.024,'rung');
  }else if (kind === 'spire') {
    const height=.9+rand()*.12, width=.31+rand()*.055;
    const corners=[[-1,-1],[1,-1],[1,1],[-1,1]];
    for(const [x,z] of corners) {
      beam('dark',[x*width,.07,z*.21],[x*width*.62,height,z*.12],.019);
      brick('wall',x*width,.023,z*.21,.16,.046,.14,'isolated-footing');
      cyl('edge',x*width,.06,z*.21,.043,.025,8);
      const foot=[x*(width+.055),.03,z*.235],brace=[x*width*.91,.29,z*.19];
      beam('dark',foot,brace,.012);
      for(const dx of [-.036,.036])cyl('edge',x*width+dx,.052,z*.21,.008,.009,6);
    }
    for(let level=0;level<4;level++) {
      const y=.17+level*.185,r=width*(1-(y/height)*.38);
      box('edge',0,y,0,r*2+.08,.028,.46-level*.038,'gantry');
      for(const x of [-1,1]) {
        beam('edge',[x*r,y,.21-level*.018],[-x*r*.91,y+.17,.19-level*.018],.008);
      }
      for(const z of [-1,1])beam('dark',[-r,y,z*(.21-level*.018)],[r*.91,y+.17,z*(.19-level*.018)],.008);
      for(let i=0;i<6;i++)box('dark',-r+i*(2*r/5),y+.022,.23-level*.019,.009,.02,.035,'grating');
    }
    const tankY=.44,tankR=.125;
    cyl('wall',0,tankY,0,tankR,.55,16);ball('wall',0,.72,0,tankR,.4);
    for(const y of [.22,.4,.59,.72])cyl('edge',0,y,0,tankR+.009,.012,16);
    box('light',0,.43,.126,.035,.27,.009,'level-gauge');
    for(const x of [-.19,.19]) {
      beam('edge',[x,.13,.035],[x,.82,.035],.018);
      beam('edge',[x,.82,.035],[x*.3,.86,.035],.018);
      for(const y of [.28,.55])cyl('dark',x,y,.035,.026,.014,10);
    }
    // The feed cable reaches terrain height beside its anchored junction box.
    box('dark',-.35,.083,.07,.12,.14,.11,'junction-box');
    for(let i=0;i<5;i++)box('edge',-.35,.052+i*.014,.128,.075,.003,.003,'vent-slot');
    beam('dark',[-.35,.025,.12],[-.4,.013,.25],.009);
    beam('dark',[-.4,.013,.25],[-.44,.013,.31],.009);
    // A ladder and a service motor show how the structure works.
    for(let i=0;i<12;i++)beam('edge',[.23,.13+i*.055,.205],[.29,.13+i*.055,.205],.0035);
    for(const x of [.23,.29])beam('dark',[x,.1,.205],[x,.8,.205],.006);
    cyl('dark',-.27,.13,.13,.085,.11);ring('edge',-.27,.18,.13,.057,.008,Math.PI/2);
    box('edge',0,height,0,width*1.45,.035,.29,'tower-head');
    box('wall',0,height-.045,0,width*.85,.08,.17,'transmitter-housing');
    for(const x of [-.08,.08])beam('dark',[x,height-.02,0],[0,height+.08,0],.009);
    const head=height+.04;
    beam('edge',[0,height,0],[0,head+.15,0],.009);
    ring('edge',0,head+.075,0,.15,.009,Math.PI/2);
    beam('dark',[-.19,head+.075,0],[.19,head+.075,0],.006);
    ball('light',0,head+.17,0,.018);
    for(const x of [-.135,.135])box('light',x,.43,.105,.008,.42,.008,'tank-status-strip');
    for(const y of [.17,.54]) {
      box('dark',-.21,y,.205,.04,.035,.023,'service-lamp-housing');
      box('light',-.21,y,.22,.024,.016,.004,'service-lamp');
    }
  } else if (kind === 'dome') {
    const radius=.37+rand()*.035,base=.42,top=.82;
    cyl('dark',0,.09,0,radius+.04,.05,20);
    cyl('wall',0,.255,0,radius,.33,20);
    cyl('edge',0,base,0,radius+.025,.035,20);
    const windowCount=10;
    for(let i=0;i<windowCount;i++) {
      const a=(i+.5)*2*Math.PI/windowCount,x=Math.sin(a)*radius,z=Math.cos(a)*radius;
      const g=new T.Group();g.position.set(x,.28,z);g.rotation.y=a;root.add(g);
      const window=box(night?'light':'glass',0,.28,0,.102,.18,.014,'arched-window');root.remove(window);g.add(window);window.position.set(0,0,.006);
      for(const sx of [-1,1]){const post=box('edge',0,0,0,.012,.2,.025);root.remove(post);g.add(post);post.position.set(sx*.058,0,.012);}
      const sill=box('edge',0,0,0,.135,.012,.028);root.remove(sill);g.add(sill);sill.position.set(0,-.1,.012);
      const lintel=box('edge',0,0,0,.135,.012,.028);root.remove(lintel);g.add(lintel);lintel.position.set(0,.1,.012);
      if(night){const mullion=box('light',0,0,0,.005,.15,.02);root.remove(mullion);g.add(mullion);mullion.position.set(0,0,.016);}
    }
    put(new T.SphereGeometry(radius,24,12,0,Math.PI*2,0,Math.PI/2),'glass',[0,base+.01,0]);
    for(let i=0;i<12;i++) {
      const a=i*Math.PI/6,points=[];
      for(let j=0;j<=12;j++){const t=j*Math.PI/24;points.push(new T.Vector3(Math.sin(t)*(radius+.006)*Math.cos(a),base+.01+Math.cos(t)*(radius+.006),Math.sin(t)*(radius+.006)*Math.sin(a)));}
      put(new T.TubeGeometry(new T.CatmullRomCurve3(points),12,.006,5,false),'edge',[0,0,0]);
    }
    for(const angle of [.42,.84,1.27])ring('edge',0,base+.01+Math.cos(angle)*(radius+.007),0,Math.sin(angle)*(radius+.007),.005,Math.PI/2);
    for(let i=0;i<3;i++) {
      const a=.12+i*.12;
      beam('light',[Math.sin(a)*radius,base+.01+Math.cos(a)*radius,.01],[Math.sin(a+.1)*radius,base+.01+Math.cos(a+.1)*radius,.01],.004);
    }
    // The telescope slit breaks the perfect sphere silhouette.
    const telescope=cyl('wall',0,top-.015,.08,.047,.25);telescope.rotation.x=.94;
    const lens=cyl('light',0,top+.06,.18,.049,.013);lens.rotation.x=.94;
    cyl('edge',0,base+radius+.035,0,.065,.023,12);
    for(let i=0;i<3;i++)box('wall',0,.075+i*.025,.34+i*.04,.26,.025,.12,'entry-step');
    box('dark',0,.19,.397,.15,.23,.035,'entry');
    box('edge',0,.31,.418,.2,.025,.065);box('light',0,.26,.423,.012,.07,.008);
    for(const side of [-1,1]){
      box('dark',side*.16,.23,.35,.03,.055,.035,'entry-sconce');
      box('light',side*.16,.23,.37,.02,.035,.008,'entry-light');
    }
    if(plan.dressing==='botanical')for(const side of [-1,1]) {
      cyl('wall',side*.42,.14,.15,.065,.1);for(let j=0;j<4;j++)beam('pigment',[side*.42,.18,.15],[side*(.39+j*.018),.3+j*.025,.14+Math.sin(j)*.035],.01);
    }
  } else if (kind === 'vault') {
    // Reuse individual courses, never a complete facade. A through route
    // needs one unobstructed passage. Waterfront spans share their piers.
    const crossing=plan.mode==='route'||plan.equipment==='dispatch';
    const arcade=!crossing&&['water','sand'].includes(plan.surface);
    const r=.305,pillarHeight=(arcade?.29:crossing?.37:.49)+rand()*.1;
    if(crossing){
      const lintel=pillarHeight+.238;
      for(const side of [-1,1]){
        const x=side*r;
        blocks(x,-.075,.274,.32,lintel);
        for(const y of [.11,pillarHeight,lintel])brick('edge',x,y,-.075,.30,.035,.35,'belt-course');
        for(const y of [.22,pillarHeight+.124]){
          box('dark',x,y,.087,.114,.112,.02,'gate-window');
          for(const dx of [-.03,0,.03])box(night?'light':'edge',x+dx,y,.099,.015,.083,.009);
        }
      }
      stoneArc(0,pillarHeight,-.075,.195,.28,0,Math.PI,10);
      brick('edge',0,lintel,-.075,.94,.042,.40,'gate-walk');
      for(let j=-4;j<=4;j++){
        brick('wall',j*.104,lintel+.062,-.075,.074,.084,.32,'crenel');
        if(j%2===0)brick('edge',j*.104,lintel+.112,-.075,.084,.022,.34);
      }
      const mast=rand()<.5?-.31:.31;
      beam('dark',[mast,lintel,-.07],[mast,lintel+.31,-.07]);
      for(let i=0;i<6;i++)box('pigment',mast+.016+i*.03,lintel+.244+.014*Math.sin(i),-.068,.031,.1-.01*i,.014,'wind-vane');
    }else if(arcade){
      for(const x of [-.38,0,.38]){
        blocks(x,-.075,.13,.21,pillarHeight);
        for(const y of [.065,pillarHeight])brick('edge',x,y,-.075,.164,.043,.25,'pier');
      }
      for(const x of [-.19,.19])stoneArc(x,pillarHeight,-.075,.19,.18,0,Math.PI,9);
      const deck=pillarHeight+.245;
      brick('wall',0,deck,-.075,.96,.045,.267,'causeway');
      for(let i=-2;i<=2;i++){
        const x=i*.19,level=deck+.179;
        blocksAbove(x,deck,level);
        if(i<2)stoneArc(x+.095,level,-.075,.095,.112,0,Math.PI,6);
      }
      function blocksAbove(x,y,top){
        cyl('wall',x,(y+top)/2,-.075,.044,top-y,9);
        cyl('edge',x,top,-.075,.057,.027,9);
        if(night)ball('light',x,y+.09,-.03,.018);
      }
    }else{
      for(const x of [-r,r]) {
        blocks(x,-.075,.145,.21,pillarHeight);
        box('edge',x,.09,-.075,.19,.035,.25);box('edge',x,pillarHeight-.015,-.075,.19,.04,.25,'capital');
        // Fluting, entablature and separate courses keep stone weight legible.
        for(const dx of [-.039,0,.039])box('dark',x+dx,pillarHeight/2,-.075+.109,.008,pillarHeight-.14,.006,'flute');
      }
      stoneArc(0,pillarHeight,-.075,r,.19,0,Math.PI,13);
      box('edge',0,pillarHeight+r+.018,-.075,.09,.09,.23,'keystone');
      const backX=-.11;
      blocks(backX,.165,.15,.16,pillarHeight*.64);
      stoneArc(backX+.21,pillarHeight*.64,.165,.21,.13,Math.PI*.57,Math.PI,6);
    }
    // Irregular rubble and fractured slabs stay at ground height.
    for(let i=0;i<9;i++){
      const x=(rand()-.5)*.82,z=(rand()-.5)*.47;
      const h=.025+rand()*.035;
      const block=brick('wall',x,h/2+.006,z,.045+rand()*.095,h,.045+rand()*.065,'fallen-stone');
      block.rotation.y=rand()*2;block.rotation.z=(rand()-.5)*.06;
    }
    if(!crossing)for(const x of arcade?[-.38,.38]:[-r,r]) {
      for(let i=0;i<3;i++)box('edge',x,pillarHeight*.35+i*.054,.039,.055,.015,.005,'inscription');
      if(night){
        box('dark',x,.25,.058,.048,.065,.035,'recessed-sconce');
        box('light',x,.25,.079,.022,.035,.008,'ruin-lamp');
      }
    }
    for(let i=0;i<4;i++){
      const x=-.36+i*.21;
      const slab=brick('wall',x,.016,.25,.15+rand()*.025,.026,.12,'flagstone');slab.rotation.y=(rand()-.5)*.12;
    }
    if(plan.dressing==='botanical')for(let i=0;i<10;i++) {
      const a=i*.37;ball('pigment',-.3+.03*Math.sin(a),.15+i*.048,.05,.021,.6);
    }
    const s=plan.dressing==='festive'?1:0;
    if(s||night){cyl('edge',.37,.12,.2,.04,.08);ball('light',.37,.19,.2,.023,1.6);}
  } else {
    const shelfHeight=.72+rand()*.12, width=.84;
    box('dark',0,shelfHeight/2+.08,-.21,width,shelfHeight,.065,'cabinet-back');
    for(const x of [-width/2,width/2])box('edge',x,shelfHeight/2+.08,-.17,.035,shelfHeight+.035,.19,'cabinet-upright');
    for(const y of [.11,.31,.51,.71].filter(y=>y<shelfHeight+.06)){
      box('edge',0,y,-.15,width,.023,.22,'shelf');
      if(y>.2)box('light',0,y-.012,-.062,width-.05,.005,.006,'shelf-light');
      for(let i=0;i<6;i++){
        const x=-.33+i*.13,variation=rand();
        if(variation<.55){
          const h=.07+rand()*.09;
          const book=box(i%3===0?'pigment':i%2?'wall':'paper',x,y+h/2+.015,-.14,.038,h,.11,'book');book.rotation.z=(rand()-.5)*.14;
          for(const dy of [.025,h-.02])box('edge',x,y+dy+.015,-.081,.034,.006,.003,'book-band');
        }else{
          cyl(i%2?'paper':'wall',x,y+.048,-.14,.035,.07,10);cyl('edge',x,y+.089,-.14,.025,.014,10);
          box('paper',x,y+.053,-.104,.032,.021,.003,'jar-label');
        }
      }
    }
    box('dark',0,.25,.13,.83,.24,.22,'workbench');
    box('edge',0,.39,.13,.93,.045,.31,'worktop');
    for(const x of [-.27,0,.27]) {
      box('wall',x,.28,.249,.25,.115,.018,'drawer');box('edge',x,.29,.267,.055,.011,.014,'drawer-pull');
      box('paper',x,.32,.263,.055,.021,.003,'drawer-label');
    }
    for(const x of [-.36,.36])for(const z of [.05,.22])box('dark',x,.11,z,.03,.18,.03,'bench-leg');
    box('paper',-.12,.422,.14,.21,.012,.15,'work-in-progress');
    cyl('wall',.25,.45,.1,.045,.07);cyl('edge',.25,.49,.1,.033,.014);
    for(let i=0;i<4;i++)beam('dark',[.25,.48,.1],[.24+(i-1.5)*.018,.61,.1],.0035);
    // Pendant downlight, exposed cable and warm pool fixture.
    beam('dark',[.28,shelfHeight+.13,-.2],[.28,shelfHeight+.13,.17],.006);
    beam('dark',[.28,shelfHeight+.13,.17],[.28,.7,.17],.003);
    put(new T.ConeGeometry(.086,.07,16,1,true),'edge',[.28,.68,.17]);
    cyl('light',.28,.651,.17,.062,.005,16);
    ball('light',.28,.647,.17,.026,.65);
    box('light',0,.369,.286,.76,.007,.006,'workbench-light');
    for(const x of [-.37,.37]){
      box('dark',x,.54,-.049,.046,.085,.018,'wall-lamp-housing');
      box('light',x,.54,-.037,.025,.057,.008,'wall-lamp');
    }
    if(plan.dressing==='botanical')for(let i=0;i<5;i++)beam('pigment',[-.32,.43,.12],[-.32+(rand()-.5)*.09,.58+rand()*.09,.1+(rand()-.5)*.07],.009);
  }
  return root;
}
