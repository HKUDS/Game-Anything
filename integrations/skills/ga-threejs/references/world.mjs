/**
 * Seeded, asset-free staging. Owns only its root, lights and scene atmosphere.
 * space.layers mixes workshop/wild/harbor weights; density is clamped to [0, 2].
 * style.palette supplies named colors; existing direct style colors take priority.
 * space.actionBounds = {min:[x,y,z], max:[x,y,z]} reserves an authored motion envelope.
 * space.setting='custom' + space.props supplies ground-relative primitive clusters.
 * fit/resize reflow owned props; idle ticks preserve layout and author geometry.
 * cameraDistance optionally supplies the studio orbit radius before its first render.
 */
export function world(T, kit, options = {}) {
  const {scene, renderer} = kit;
  const waterTime={value:0};
  const issues = [], resources = new Set(), decorations = [];
  const root = new T.Group(); root.name = 'world'; scene.add(root);
  const groundY = -1.64;
  let state = Number(options.seed ?? 17) >>> 0;
  const random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
  const choose = (value, choices, fallback, path) => {
    if (value === undefined || choices.includes(value)) return value ?? fallback;
    issues.push({code:'invalid-option', path, actual:value, expected:choices, suggestion:`Use ${fallback}`});
    return fallback;
  };
  const style = options.style || {}, space = options.space || {};
  const light = choose(style.light,['dusk','dawn','noon','night'],'dusk','style.light');
  const surface = choose(style.surface,['painted-metal','wood','soft'],'painted-metal','style.surface');
  const setting = choose(space.setting,['workshop','wild','harbor','custom'],'workshop','space.setting');
  // Layers are independent weights, so a waterside workshop or planted quay is
  // a composition rather than another hard-coded preset. Zero really means none.
  const density=Number.isFinite(space.density)?Math.max(0,Math.min(2,space.density)):1;
  const layers=Object.fromEntries(['workshop','wild','harbor'].map(k=>[k,
    space.layers ? Math.max(0,Math.min(2,Number(space.layers[k])||0)) : Number(setting===k)]));
  const count=(n,kind)=>Math.ceil(n*density*layers[kind]);
  const palette=style.palette||{};
  const action=space.actionBounds;
  const validAction=action&&[action.min,action.max].every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite))&&
    action.min.every((v,i)=>v<=action.max[i]);
  if(action&&!validAction)issues.push({code:'invalid-action-bounds',severity:'conflict',path:'space.actionBounds',
    suggestion:'Supply finite world-coordinate min/max triples with min <= max on every axis.'});
  const deep = choose(space.depth,['shallow','deep'],'shallow','space.depth') === 'deep';
  const high = choose(space.horizon,['high','low'],'high','space.horizon') === 'high';
  const palettes = {
    dusk:[0x84969e,0x354f5b,0xc2b29b,0xffd9a5,3.15],
    dawn:[0xb6caca,0x557b80,0xd1c5ad,0xffe5bb,3.25],
    noon:[0xc5dde0,0x487a79,0xc9c7aa,0xfff0cb,3.2],
    night:[0x243b51,0x263e51,0x74878d,0xc5e4ff,3.0]
  };
  const [defaultSky,defaultBack,floor,defaultKey,power] = palettes[light];
  const sky=palette.sky??defaultSky,back=palette.context??defaultBack,keyColor=palette.key??defaultKey;
  const previous = {background:scene.background,fog:scene.fog};
  const haze=style.haze??palette.haze??palette.sky??(setting==='wild'&&light!=='night'?0xbdebd5:sky);
  const background = new T.Color(haze), fog = new T.Fog(haze,setting==='wild'?16:deep?16:12,setting==='wild'?27:deep?38:28);
  scene.background=background; scene.fog=fog;
  // Preserve studio light objects/target: its view closure still uses that target.
  const oldLights = scene.children.filter(o=>o.isLight);
  const oldIntensity = oldLights.map(o=>o.intensity);
  oldLights.forEach(o=>{o.intensity=0;});
  const aim = oldLights.find(o=>o.isDirectionalLight)?.target?.position.clone() || new T.Vector3();
  const key = new T.DirectionalLight(keyColor,power);
  key.position.set(light==='dawn'? -4.5:-5.5,7,7); key.target.position.copy(aim);
  key.castShadow=true; key.shadow.mapSize.set(1024,1024); key.shadow.normalBias=.025;
  Object.assign(key.shadow.camera,{left:-10,right:10,top:10,bottom:-10,near:.1,far:40});
  key.shadow.camera.updateProjectionMatrix();
  const rim = new T.DirectionalLight(palette.rim??(light==='night'?0x86cce0:0xffe9b4),2.4); rim.position.set(4,5,-7);
  root.add(key,key.target,rim,new T.HemisphereLight(palette.fill??(light==='night'?0xa3bddb:0xfff3dc),0x59495c,light==='night'?1.45:1.25));
  const material = (color, extra={}) => {
    const m = new T.MeshStandardMaterial({color,roughness:surface==='soft'?.96:surface==='wood'?.82:.52,
      metalness:surface==='painted-metal'?.23:0,...extra}); resources.add(m); return m;
  };
  const contextColor=palette.context!==undefined?new T.Color(palette.context):setting==='wild'?new T.Color(back).lerp(new T.Color(0x377d60),.45):new T.Color(back);
  const shade=material(contextColor), pale=material(contextColor.clone().lerp(new T.Color(sky),.42));
  const terrain=style.ground??palette.ground??(setting==='wild'?(light==='night'?0x285264:light==='dusk'?0xb0c55a:0x80c480):setting==='harbor'?0xba8d6d:floor);
  const ground=material(terrain,{roughness:.94,metalness:0});
  const lineMaterial=material(new T.Color(terrain).lerp(contextColor,.15),{roughness:.95,metalness:0});
  const trim=material(style.accent ?? palette.accent ?? '#ffb638',{roughness:.5,metalness:.15});
  const wood=material(palette.wood??0x776859,{roughness:.88,metalness:0});
  const forest=material(style.foliage??palette.foliage??0x126c5c,{roughness:.84,metalness:0}),leaves=material(style.tips??palette.tips??0x69b64b,{roughness:.83,metalness:0});
  const distantLeaf=material(palette.distant??new T.Color(style.foliage??palette.foliage??0x157765).lerp(new T.Color(haze),.64));
  const middleLeaf=material(palette.undergrowth??new T.Color(style.foliage??palette.foliage??0x157765).lerp(new T.Color(haze),.40));
  const petal=material(style.bloom??palette.bloom??0xff8653),pollen=material(palette.pollen??0xffdf77);
  if(layers.wild){
    ground.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 wPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nwPos=(modelMatrix*vec4(position,1.)).xyz;');
      shader.fragmentShader='varying vec3 wPos;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 patchPos=wPos.xz*vec2(1.7,4.);
        float field=sin(patchPos.x+.5*sin(patchPos.y))*.4+cos(patchPos.y+sin(patchPos.x))*.6;
        float edge=smoothstep(2.1,5.6,length(wPos.xz*vec2(1.,.75))+.6*field);
        diffuseColor.rgb*=mix(vec3(1.1,1.,.87),vec3(.26,.72,.87),edge)*(.96+.085*field);
      `);
    };
  }
  const geometry = g => {resources.add(g);return g;};
  const cube=geometry(new T.BoxGeometry(1,1,1)), ball=geometry(new T.SphereGeometry(1,16,10));
  const cylinder=geometry(new T.CylinderGeometry(1,1,1,12));
  function mesh(parent,g,m,x,y,z,sx,sy,sz) {
    const o=new T.Mesh(g,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);
    o.castShadow=o.receiveShadow=true;parent.add(o);return o;
  }
  const slab=mesh(root,cube,ground,0,groundY-.18,0,160,.36,160);slab.name='world.ground';slab.castShadow=false;
  const middle=new T.Group();middle.name='world.context';root.add(middle);
  const far=new T.Group();far.name='world.distance';root.add(far);
  const distance=deep?13:8;
  // Coherent clusters at the edges, always grounded; central action corridor is empty.
  for(const kind of ['workshop','wild','harbor']) for(let side of [-1,1]) for(let i=0;i<count(deep?5:3,kind);i++) {
    const cluster=new T.Group();cluster.position.set(side*(4.2+random()*2.3),groundY,-2.8-i*1.9);
    middle.add(cluster);decorations.push(cluster);cluster.userData.layer=kind;cluster.userData.family=kind==='wild'?'canopy':kind==='workshop'?'cabinet':'post';
    const h=.8+random()*2.1, w=.6+random()*.7;
    if(kind==='workshop') {
      mesh(cluster,cube,shade,0,h/2,0,w,h,.8);
      mesh(cluster,cube,pale,0,h+.045,0,w+.12,.09,.94);
      for(let j=0;j<3;j++) {
        mesh(cluster,cube,wood,0,h*(.18+j*.28),.415,w*.86,.045,.025);
        mesh(cluster,cube,trim,w*.27,h*(.3+j*.26),.437,.12,.04,.035);
      }
      mesh(cluster,cylinder,wood,0,h+.22,0,.22,.35,.22);
    } else if(kind==='wild') {
      mesh(cluster,cylinder,wood,0,h*.45,0,.1,h*.9,.1);
      for(let j=0;j<3;j++) {
        const leaf=mesh(cluster,ball,j===2?leaves:forest,(j-1)*.27,h*(.65+j*.16),0,w*(1-j*.14),.4,w*.65);
        leaf.rotation.z=(random()-.5)*.5;
      }
      mesh(cluster,ball,leaves,.3,.15,.3,.48,.22,.35);
      for(let n=0;n<4;n++){
        const a=1.45*n;
        mesh(cluster,ball,n%2?leaves:forest,Math.cos(a)*.9,.12,Math.sin(a)*.64,.66,.42+random()*.2,.6);
      }
    } else {
      mesh(cluster,cylinder,wood,0,h*.4,0,.15,h*.8,.15);
      mesh(cluster,cylinder,pale,0,h*.8,0,.2,.13,.2);
      mesh(cluster,cube,shade,side*.55,.3,-.1,.75,.6,.7);
      for(let j=0;j<2;j++)mesh(cluster,cube,wood,side*.55,.1+j*.4,.26,.78,.045,.035);
    }
  }
  for(let i=0;i<Math.ceil(9*density);i++) {
    const x=(i-4)*3.8, h=(high?3:1.5)+random()*2;
    if(layers.wild) mesh(far,ball,distantLeaf,x,groundY+h*.2,-distance-random()*4,3.8,h,2.3);
    else if(layers.workshop&&!layers.harbor) {
      const z=-distance-random()*4;
      mesh(far,cube,pale,x,groundY+h/2,z,2.5,h,1.8);
      mesh(far,cube,shade,x,groundY+h+.1,z,2.7,.2,2);
    }
  }
  // Repeat a structural bay at a distance implied by the work area. Low windows
  // put a band of diffuse light behind the joints, never in the input plane.
  if(layers.workshop&&density){
    const beam=material(palette.beam??0x56706e),sill=material(palette.sill??0x9d6950),oak=material(palette.oak??0x704735);
    const glow=palette.window??(light==='night'?0x395373:light==='dusk'?0xffd289:0xffeabf);
    const pane=material(glow,{emissive:glow,emissiveIntensity:light==='night'?.24:.59});
    const bottle=material(palette.bottle??0x49897e),clay=material(palette.clay??0xc17645);
    const z=deep?-7:-5.7,bay=3.4;
    mesh(far,cube,beam,0,groundY+4,z,32,8,.18);
    for(let i=-Math.ceil(4*density);i<=Math.ceil(4*density);i++){
      const x=i*bay;
      mesh(far,cube,pane,x,2.52,z+.1,bay-.18,5,.06);
      for(const dy of [.07,2.5,4.94])mesh(far,cube,sill,x,dy,z+.2,bay,.13,.14);
      mesh(far,cube,sill,x,.01,z+.32,bay,.14,.52);
      mesh(far,cube,oak,x+bay/2,1.65,z+.18,.17,6.58,.22);
      mesh(far,cube,beam,x,2.58,z+.18,.065,4.92,.11);
      mesh(far,cube,oak,x,-1.5,z+.15,bay,.23,.17);
      for(const offset of [-1,0,1])mesh(far,cube,shade,x+offset*1.08,-.75,z+.09,1.05,1.24,.055);
      // Workshop supplies sit directly on their ledge.
      if(i%2)for(let j=0;j<4;j++){
        const px=x-.82+j*.43,h=.36+random()*.53,r=.12+random()*.075;
        mesh(far,cylinder,j%2?clay:bottle,px,.08+h/2,z+.34,r,h,r);
        mesh(far,cylinder,wood,px,.13+h,z+.34,r*.74,.1,r*.74);
        mesh(far,cylinder,pale,px,.08+h*.5,z+.34,r*1.01,h*.4,r*1.01);
      }
    }
    // Plank joins and recessed dowels, kept outside the busiest central strip.
    for(const side of [-1,1]){
      for(let j=-2;j<=3;j++){
        const x=side*(3.05+.42*(j%2));
        mesh(root,cylinder,wood,x,groundY+.003,j*1.8+.12,.046,.008,.046);
      }
      const spool=new T.Group();middle.add(spool);decorations.push(spool);spool.userData.layer='workshop';spool.userData.family='spool';spool.userData.foreground=true;
      spool.position.set(side*3.85,groundY,1.12);
      for(let j=0;j<3;j++){
        const x=side*j*.53, h=.6+random()*.7;
        mesh(spool,cylinder,j===0?bottle:clay,x,h/2,-j*.36,.25,h-.035,.25);
        for(const y of [.05,h-.05])mesh(spool,cylinder,wood,x,y,-j*.36,.31,.1,.31);
        for(let k=1;k<5;k++)mesh(spool,cylinder,j===0?pale:oak,x,k*h/5,-j*.36,.254,.013,.254);
      }
    }
  }
  if(layers.wild&&density){
    for(let i=-Math.ceil(6*density*layers.wild);i<=Math.ceil(6*density*layers.wild);i++){
      const x=i*1.55;
      mesh(far,ball,i%2?distantLeaf:middleLeaf,x,groundY,-5.4-random()*2,2,.55+random()*.52+Math.min(1.6,x*x*.13),1.6);
    }
    for(const side of [-1,1])for(let i=0;i<count(7,'wild');i++){
      const sprig=new T.Group();middle.add(sprig);decorations.push(sprig);sprig.userData.layer='wild';sprig.userData.family='sprig';sprig.userData.foreground=true;
      sprig.position.set(side*(2.7+random()*1.76),groundY,-2.8+i*.88);
      const h=.35+random()*.55;
      mesh(sprig,ball,forest,0,.01,0,.54,h*.33,.46);
      for(let n=-2;n<=2;n++){
        const leaf=mesh(sprig,ball,n%2?forest:leaves,.16*n,h*.32,.18,.105,h*.54,.105);
        leaf.rotation.z=-.42*n;
      }
      if(i%3!==1){
        for(let k=0;k<5;k++){
          const a=k*Math.PI*.4;
          mesh(sprig,ball,i%2?pollen:petal,.136*Math.sin(a),h*.84+.136*Math.cos(a),.28,.095,.148,.093).rotation.z=-a;
        }
        mesh(sprig,ball,i%2?petal:pollen,0,h*.84,.37,.105,.105,.088);
      }
    }
    // Fallen wood and its new growth give the woodland a readable life cycle.
    for(const side of [-1,1])for(let i=0;i<count(2,'wild');i++){
      const nursery=new T.Group();middle.add(nursery);decorations.push(nursery);
      nursery.userData.layer='wild';nursery.userData.family='nursery';nursery.userData.foreground=true;
      nursery.position.set(side*(3.5+i),groundY,.9-i*2.3);
      mesh(nursery,cylinder,wood,0,.15,0,.15,.9,.15).rotation.z=Math.PI/2;
      for(const x of [-.46,.46])mesh(nursery,cylinder,pollen,x,.15,0,.115,.014,.115).rotation.z=Math.PI/2;
      for(let j=0;j<3;j++){
        const x=-.22+j*.23,h=.21+j*.06;
        mesh(nursery,cylinder,pale,x,h/2,.25,.025,h,.025);
        mesh(nursery,ball,j%2?petal:pollen,x,h,.25,.12,.055,.11);
      }
    }
    for(let i=0;i<count(39,'wild');i++){
      const x=random()*10-5,z=random()*7-3.5;
      if(Math.abs(x)<1.65&&Math.abs(z)<1)continue;
      mesh(root,ball,i%3?leaves:pollen,x,groundY+.006,z,.045+random()*.05,.009,.04).castShadow=false;
    }
  }
  if(layers.harbor&&density){
    const water=material(palette.water??(light==='night'?0x224e67:0x3d9d9e),{roughness:.36,metalness:.12});
    water.onBeforeCompile=shader=>{
      shader.uniforms.worldTime=waterTime;
      shader.vertexShader='varying vec3 seaPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nseaPos=(modelMatrix*vec4(position,1.)).xyz;');
      shader.fragmentShader='varying vec3 seaPos;uniform float worldTime;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float ripple=sin(seaPos.z*6.+sin(seaPos.x*1.8+worldTime*.3))*.5+.5;
        diffuseColor.rgb*=.90+.12*ripple;
        diffuseColor.rgb+=vec3(.025,.04,.04)*pow(ripple,18.);
      `);
    };
    const foam=material(palette.foam??0xb8ded3,{roughness:.9,metalness:0});
    const sail=material(palette.sail??0xede1c7,{roughness:.95,metalness:0,side:T.DoubleSide});
    // A quay keeps the action grounded; water starts behind the play area.
    const sea=mesh(root,cube,water,0,groundY+.014,-21,100,.02,30);sea.name='world.water';sea.castShadow=false;
    for(let i=-12;i<=12;i++){
      mesh(far,cube,wood,i*1.15,groundY+.1,-6.1,1.12,.2,.65);
      mesh(far,cylinder,shade,i*1.15,groundY-.15,-6.35,.13,.8,.13);
    }
    for(let i=0;i<count(28,'harbor');i++){
      const ripple=mesh(far,cube,foam,random()*28-14,groundY+.03,-7-random()*16,.5+random()*2,.008,.025);
      ripple.castShadow=false;
    }
    const triangle=geometry(new T.BufferGeometry());
    triangle.setAttribute('position',new T.Float32BufferAttribute([0,0,0, 0,1,0, .8,.08,0],3));triangle.computeVertexNormals();
    for(let i=0;i<count(5,'harbor');i++){
      const boat=new T.Group();far.add(boat);boat.position.set((i-2)*3.4+(random()-.5)*.6,groundY+.04,-8.2-random()*2.6);
      const size=.36+random()*.27;boat.scale.setScalar(size);
      mesh(boat,ball,shade,0,.09,0,1.2,.19,.4);
      mesh(boat,cylinder,wood,0,1.2,0,.035,2.3,.035);
      mesh(boat,triangle,sail,.07,.45,0,1.5,1.75,1);
      mesh(boat,triangle,trim,-.07,.5,0,-.9,1.2,1);
    }
    // Coiled ropes, mooring posts and stacked floats explain the working quay.
    const rope=geometry(new T.TorusGeometry(.25,.035,6,18));
    for(const side of [-1,1])for(let i=0;i<count(3,'harbor');i++){
      const gear=new T.Group();middle.add(gear);decorations.push(gear);
      gear.userData.layer='harbor';gear.userData.family='mooring';gear.userData.foreground=true;
      gear.position.set(side*(3.4+i*.7),groundY,1-i*1.4);
      mesh(gear,cylinder,wood,0,.32,0,.13,.64,.13);
      mesh(gear,cylinder,trim,0,.63,0,.18,.1,.18);
      for(let j=0;j<3;j++)mesh(gear,rope,wood,.45,.05+j*.07,.08,1,1,1).rotation.x=Math.PI/2;
      for(let j=0;j<2;j++)mesh(gear,ball,j?foam:trim,-.3,.17+j*.27,.12,.18,.18,.18);
    }
  }
  // Author-defined procedural props use the same reflow instead of requiring a
  // new named setting. Full dimensions, local radians, ground-relative origins.
  const propShapes={box:cube,sphere:ball,cylinder};
  const triple=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
  if(Array.isArray(space.props))for(const [index,spec] of space.props.entries()){
    if(!spec||!Array.isArray(spec.parts)){
      issues.push({code:'invalid-prop',path:`space.props.${index}`,suggestion:'Supply parts with shape, at and size.'});continue;
    }
    const prop=new T.Group();prop.name=spec.name||`world.prop.${index}`;middle.add(prop);decorations.push(prop);
    prop.userData.layer='custom';prop.userData.foreground=spec.foreground!==false;
    prop.position.set(Number.isFinite(spec.x)?spec.x:3.6,groundY,Number.isFinite(spec.z)?spec.z:0);
    for(const [partIndex,part] of spec.parts.entries()){
      if(!part||!propShapes[part.shape]||!triple(part.size)||part.size.some(n=>n<=0)||!triple(part.at)){
        issues.push({code:'invalid-prop-part',path:`space.props.${index}.parts.${partIndex}`,suggestion:'Use box, sphere or cylinder with finite at and positive full size.'});continue;
      }
      const full=part.size,radial=part.shape==='box'?1:.5;
      const item=mesh(prop,propShapes[part.shape],material(part.color??palette.context??back),...part.at,
        full[0]*radial,full[1]*(part.shape==='sphere'?.5:1),full[2]*radial);
      if(triple(part.rotation))item.rotation.set(...part.rotation);
    }
    if(!prop.children.length){prop.removeFromParent();decorations.pop();}
  }
  far.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;}});
  // Physical seams rather than a texture: restrained scale cues under the subject.
  for(let i=-Math.ceil(8*density);i<=Math.ceil(8*density);i++) {
    if(!density)break;
    if(setting==='wild') {
      for(let side of [-1,1])mesh(root,ball,lineMaterial,side*(3.8+random()*5),groundY+.03,i*1.3,.08+random()*.12,.045,.1);
      continue;
    }
    const seam=mesh(root,cube,lineMaterial,i*1.8,groundY+.001,0,.012,.002,32);
    seam.castShadow=false;
    if(setting==='workshop') {
      const cross=mesh(root,cube,lineMaterial,0,groundY+.002,i*1.8,32,.002,.012);cross.castShadow=false;
    }
  }
  const layouts=decorations.map((node,index)=>{
    node.updateMatrixWorld(true);
    const local=new T.Box3().setFromObject(node,true).translate(node.position.clone().negate());
    return {node,index,home:node.position.clone(),local,jitter:[random(),random(),random()]};
  });
  let subjects=[], focuses=[], disposed=false, viewport='', result=[.18,.27,6];
  const baseIssues=issues.slice();
  const bounds=o=>{o.updateWorldMatrix(true,true);return new T.Box3().setFromObject(o,true);};
  const corners=b=>[...Array(8)].map((_,i)=>new T.Vector3(i&1?b.max.x:b.min.x,i&2?b.max.y:b.min.y,i&4?b.max.z:b.min.z));
  const visible=o=>{for(let p=o;p;p=p.parent)if(!p.visible)return false;return true;};
  let solvedDistance=15;
  function viewDistance(){
    if(Number.isFinite(options.cameraDistance)&&options.cameraDistance>0)return options.cameraDistance;
    const camera=kit.camera;
    return camera?.position?.lengthSq()>0?camera.position.distanceTo(aim):15;
  }
  function dimensions(){const c=renderer?.domElement;return [c?.clientWidth||800,c?.clientHeight||500];}
  function solve() {
    if(disposed)return;
    issues.splice(0,issues.length,...baseIssues);
    const [w,h]=dimensions(), aspect=w/h;viewport=`${w}:${h}`;
    const box=new T.Box3();for(const o of [...subjects,...focuses])if(visible(o))box.union(bounds(o));
    if(validAction){
      const envelope=new T.Box3(new T.Vector3(...action.min),new T.Vector3(...action.max));
      if(!envelope.isEmpty())box.union(envelope);
    }
    if(box.isEmpty())box.set(new T.Vector3(-2,groundY,-1),new T.Vector3(2,1.8,1));
    const points=corners(box), focusSamples=focuses.filter(visible).flatMap(o=>{
      const b=bounds(o);return b.isEmpty()?[]:[b.getCenter(new T.Vector3()),...corners(b).map(p=>p.lerp(b.getCenter(new T.Vector3()),.25))].map(p=>({p,owner:o}));
    });
    const focusPoints=focusSamples.map(s=>s.p);
    const baseYaw=Number.isFinite(options.yaw)?options.yaw:.18;
    const lockedElevation=Number.isFinite(options.elevation);
    const baseElevation=lockedElevation?Math.max(.05,Math.min(1.3,options.elevation)):(high?.28:.19);
    solvedDistance=viewDistance();
    const candidates=options.lockCamera?[baseYaw]:[baseYaw,baseYaw-.24,baseYaw+.24,baseYaw-.45,baseYaw+.45];
    if(!options.lockCamera&&aspect<.8&&box.max.x-box.min.x>2*(box.max.y-box.min.y))candidates.push(baseYaw-.72,baseYaw+.72);
    let best;
    scene.updateMatrixWorld(true);
    for(const yaw of candidates){
      let elevation=baseElevation,width,direction,right,up;
      // The bottom orthographic ray must start above the floor. Its height is
      // R*sin(e) - halfHeight*cos(e); solve the inequality using the fitted width.
      for(let pass=0;pass<8;pass++){
        direction=new T.Vector3(Math.sin(yaw)*Math.cos(elevation),Math.sin(elevation),Math.cos(yaw)*Math.cos(elevation));
        right=new T.Vector3(Math.cos(yaw),0,-Math.sin(yaw));up=new T.Vector3().crossVectors(direction,right);
        width=2.8;
        for(const p of points){const v=p.clone().sub(aim);width=Math.max(width,2*Math.abs(v.dot(right))*1.12,2*Math.abs(v.dot(up))*aspect*1.18);}
        if(lockedElevation)break;
        const halfHeight=width/(2*aspect),radius=Math.max(1,solvedDistance-.12);
        const required=Math.atan2(halfHeight,radius)+Math.asin(Math.max(-1,Math.min(1,(groundY-aim.y+.18)/Math.hypot(radius,halfHeight))));
        if(required<=elevation+.0001)break;
        elevation=Math.min(1.3,required+.008);
      }
      let blocked=0;const ray=new T.Raycaster();
      // Billboards derive their facing from the tested view. Raycaster.set
      // alone leaves camera null and Sprite.raycast cannot project a quad.
      const testCamera=new T.OrthographicCamera(-width/2,width/2,width/(2*aspect),-width/(2*aspect),.01,200);
      testCamera.position.copy(aim).addScaledVector(direction,solvedDistance);
      testCamera.lookAt(aim);testCamera.updateMatrixWorld();
      ray.camera=testCamera;
      for(const {p,owner} of focusSamples){
        ray.set(p.clone().addScaledVector(direction,100),direction.clone().negate());
        const hit=ray.intersectObjects(subjects,true).find(hit=>{
          for(let node=hit.object;node;node=node.parent)if(node===owner)return false;
          return visible(hit.object)&&hit.object.material?.transparent!==true&&hit.object.material?.depthWrite!==false;
        });
        if(hit && hit.distance<100-.08)blocked++;
      }
      const score=blocked*10+width*(aspect<.8?.14:.03)+Math.abs(yaw-baseYaw)*.15;
      if(!best||score<best.score)best={yaw,width,blocked,score,direction,elevation};
    }
    result=[best.yaw,best.elevation,best.width];
    arrange(best,points,focusPoints,aspect);
    const bottomHeight=aim.y+(solvedDistance-.12)*Math.sin(best.elevation)-best.width/(2*aspect)*Math.cos(best.elevation);
    if(bottomHeight<groundY)issues.push({code:'ground-clipping',severity:'conflict',expected:groundY,actual:bottomHeight,
      suggestion:'Raise the locked elevation or reduce the frame width; automatic cameras solve this before rendering.'});
    if(best.blocked)issues.push({code:'focus-occlusion',severity:'review',samples:best.blocked,total:focusPoints.length,
      viewport:[w,h],suggestion:'Inspect focus surfaces; move an author-owned blocker or allow a different camera angle.'});
    if(w/best.width<24)issues.push({code:'narrow-frame',severity:'conflict',viewport:[w,h],pixelsPerUnit:w/best.width,
      suggestion:'Reduce the action span or supply a separate portrait layout; author geometry was preserved.'});
    if(Math.max(...points.map(p=>p.distanceTo(aim)))>14)issues.push({code:'studio-range',severity:'conflict',suggestion:'Increase studio span and clipping range for this scene.'});
  }
  function arrange(best,points,focusPoints,aspect) {
    const right=new T.Vector3(Math.cos(best.yaw),0,-Math.sin(best.yaw));
    const up=new T.Vector3().crossVectors(best.direction,right);
    const project=p=>{const v=p.clone().sub(aim);return {x:v.dot(right),y:v.dot(up)};};
    const envelope=[...points,...focusPoints].map(project);
    const reserved={left:Math.min(...envelope.map(p=>p.x))-.18,right:Math.max(...envelope.map(p=>p.x))+.18,
      bottom:Math.min(...envelope.map(p=>p.y))-.16,top:Math.max(...envelope.map(p=>p.y))+.18};
    const halfW=best.width/2,halfH=halfW/aspect;
    const screen={left:-halfW+.09,right:halfW-.09,bottom:-halfH+.12,top:halfH*.70};
    const overlaps=(a,b,gap=.07)=>a.left<b.right+gap&&a.right>b.left-gap&&a.bottom<b.top+gap&&a.top>b.bottom-gap;
    const placed=[];
    const emptyFront={left:-halfW*.32,right:halfW*.32,bottom:screen.bottom,top:reserved.bottom};
    // A side frame has a few dominant masses and subordinate clusters. Never
    // maximize object count by packing a row across the bottom of the viewport.
    const ordered=[...layouts].sort((a,b)=>Number(a.node.userData.foreground)-Number(b.node.userData.foreground)||a.jitter[0]-b.jitter[0]);
    const budget=Math.max(2,Math.ceil(6*density)),sideCounts={1:0,'-1':0};
    let presetCount=0;const families=new Map();
    for(const entry of ordered){
      const {node,home,local,jitter}=entry;node.visible=false;delete node.userData.layout;node.position.copy(home);node.scale.setScalar(1);
      const side=Math.sign(home.x)||1,foreground=!!node.userData.foreground,custom=node.userData.layer==='custom';
      const family=node.userData.family||'custom',familyLimit=family==='nursery'||family==='spool'?1:family==='sprig'?3:2;
      if(!custom&&(presetCount>=budget||(families.get(family)||0)>=familyLimit))continue;
      const rank=sideCounts[side];
      const variation=.86+jitter[1]*.24;
      const scales=(foreground?[1,.78,.58]:[1.15,.88,.66,.48]).map(v=>v*variation);
      const homePoint=project(home),slots=[];
      // Side-local scatter, with a different vertical phase on each side and
      // independent jitter per cluster. Preserve an open wedge in front.
      for(let k=0;k<9;k++){
        const phase=(jitter[0]+k*.38196601125)%1;
        const depthPhase=(jitter[2]+k*.61803398875)%1;
        slots.push({x:side*halfW*(.66+.26*phase),
          y:reserved.bottom+(foreground?-.45-depthPhase*1.35:.2+depthPhase*1.55)-rank*.11});
      }
      if(Math.abs(homePoint.x)>halfW*.45)slots.push(homePoint);
      let accepted;
      for(const scale of scales){
        const offsets=corners(local).map(p=>({x:p.dot(right)*scale,y:p.dot(up)*scale}));
        const ext={left:Math.min(...offsets.map(p=>p.x)),right:Math.max(...offsets.map(p=>p.x)),
          bottom:Math.min(...offsets.map(p=>p.y)),top:Math.max(...offsets.map(p=>p.y))};
        for(const slot of slots){
          const x=Math.max(screen.left-ext.left,Math.min(screen.right-ext.right,slot.x));
          const y=Math.max(screen.bottom-ext.bottom,Math.min(screen.top-ext.top,slot.y));
          const rect={left:x+ext.left,right:x+ext.right,bottom:y+ext.bottom,top:y+ext.top};
          if(rect.left<screen.left||rect.right>screen.right||rect.bottom<screen.bottom||rect.top>screen.top||
            overlaps(rect,reserved)||overlaps(rect,emptyFront,.02)||placed.some(r=>overlaps(rect,r)))continue;
          // Invert the projected anchor on the fixed ground plane: no floating props.
          const depth=((groundY-aim.y)*Math.cos(result[1])-y)/Math.sin(result[1]);
          if(depth>7||depth< -14)continue;
          const position=new T.Vector3(aim.x+Math.cos(best.yaw)*x+Math.sin(best.yaw)*depth,groundY,
            aim.z-Math.sin(best.yaw)*x+Math.cos(best.yaw)*depth);
          // Shore props cannot be relocated onto open water.
          if(layers.harbor&&position.z< -5.4)continue;
          accepted={position,scale,rect};break;
        }
        if(accepted)break;
      }
      if(accepted){node.position.copy(accepted.position);node.scale.setScalar(accepted.scale);node.visible=true;
        node.userData.layout={...accepted.rect,scale:accepted.scale};placed.push(accepted.rect);sideCounts[side]++;if(!custom){presetCount++;families.set(family,(families.get(family)||0)+1);}
      }else delete node.userData.layout;
    }
    root.userData.layout={viewport:dimensions(),reserved,screen,emptyFront,placed:placed.length,total:layouts.length};
    root.updateMatrixWorld(true);
  }
  function fit(objects=[],focus=[]) {
    subjects=(Array.isArray(objects)?objects:[]).filter(o=>o?.isObject3D&&o!==root);
    focuses=(Array.isArray(focus)?focus:[]).filter(o=>o?.isObject3D);
    solve();return result.slice();
  }
  function camera(){if(dimensions().join(':')!==viewport||Math.abs(viewDistance()-solvedDistance)>.01)solve();return result.slice();}
  function tick(t){if(Number.isFinite(t))waterTime.value=t;if(dimensions().join(':')!==viewport||Math.abs(viewDistance()-solvedDistance)>.01)solve();}
  function dispose(){
    if(disposed)return;disposed=true;root.removeFromParent();
    for(const r of resources)r.dispose();key.shadow.dispose();
    oldLights.forEach((o,i)=>{if(o.intensity===0)o.intensity=oldIntensity[i];});
    if(scene.background===background)scene.background=previous.background;
    if(scene.fog===fog)scene.fog=previous.fog;
  }
  fit();return {fit,tick,camera,surface,issues,dispose};
}
