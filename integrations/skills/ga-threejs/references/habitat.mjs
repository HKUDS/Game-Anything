import {scenography} from './scenography.mjs';
import {frameShot} from './composition.mjs';
// Ground-relative scenery. The play board owns the central strip.
export function dress({T,kit,plan={},shot}){
  if(shot&&(plan.air||plan.equipment||plan.staging||plan.structure||plan.growth||plan.surface))return scenography({T,kit,plan,shot});
  if(shot)return designedHabitat({T,kit,plan,shot});
  const palettes={
    grove:[0xa6e8ce,0xb8cc65,0x166452,0x66b750,0xff8961],
    reef:[0x67e5df,0xffd296,0x086270,0x10a59e,0xff6850],
    workshop:[0xffdfa3,0xd49362,0x254957,0x437e80,0xe7973d],
    sky:[0x80d9ff,0xcadff8,0x546db0,0x86b9ed,0xff8961],
    dunes:[0xffdda7,0xfac378,0xad5842,0xe08a53,0x26887b],
    harbor:[0x9ce6ed,0xd7a16e,0x225573,0x2ca5af,0xef6744]
  };
  const kind=Object.hasOwn(palettes,plan.setting)?plan.setting:'grove';
  const [sky,sand,dark,mid,warm]=palettes[kind],milk=0xffedc2;
  let seed=plan.seed??17;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const {scene}=kit,root=new T.Group(),floor=scene.getObjectByName('world.ground');
  root.name='habitat';scene.add(root);
  const old=[scene.background,scene.fog,floor?.material];
  const air=new T.Color(sky);
  if(plan.light==='night')air.lerp(new T.Color(0x13294e),.93);
  if(plan.light==='dusk')air.lerp(new T.Color(0xffae96),.32);
  const fog=new T.Fog(air,15.8,27);
  scene.background=air;scene.fog=fog;
  // A distant wash of light sits behind the stage, with no pickable surface.
  const wash=new T.ShaderMaterial({depthWrite:false,uniforms:{tint:{value:air},strength:{value:plan.light==='night'?.08:.35}},
    vertexShader:'varying vec2 p; void main(){p=position.xy;gl_Position=vec4(p,1.,1.);}',
    fragmentShader:`varying vec2 p;uniform vec3 tint;uniform float strength;
      void main(){
        float beam=.5+.5*sin(10.*p.x-3.*p.y+sin(p.x*18.+p.y));
        float glow=exp(-2.*length(p-vec2(-.42,.96)));
        gl_FragColor=vec4(tint*(1.-.2*p.y)+strength*(glow+.17*beam)*smoothstep(.0,1.,p.y),1.);
        #include <colorspace_fragment>
      }`});
  const skyPlane=new T.Mesh(new T.PlaneGeometry(2,2),wash);
  skyPlane.raycast=()=>{};skyPlane.frustumCulled=false;skyPlane.renderOrder=-10;root.add(skyPlane);
  const clock={value:0},ground=new T.MeshStandardMaterial({color:sand,roughness:.92});
  // The locked low orthographic shot sees ground beyond both clipping planes.
  // Subdivide along depth so only the distant strips need depth clamping.
  const originalGeometry=floor?.geometry;
  const deck=new T.BoxGeometry(1,1,1,1,1,96);
  if(floor){floor.material=ground;floor.geometry=deck;}
  const boards=kind==='workshop'||kind==='harbor';
  const pool={value:0};
  ground.onBeforeCompile=s=>{
    s.uniforms.season=clock;
    s.uniforms.lampX=pool;
    s.uniforms.glow=wash.uniforms.strength;
    s.vertexShader='varying vec3 site;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nsite=(modelMatrix*vec4(position,1.)).xyz;').replace('#include <project_vertex>',
      '#include <project_vertex>\ngl_Position.z=clamp(gl_Position.z,-.999,.999);');
    s.fragmentShader='uniform float season,glow,lampX; varying vec3 site;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 q=site.xz;
      q+=.13*vec2(sin(q.y*2.1+sin(q.x)),cos(q.x*2.3-q.y));
      float vein=sin(q.x*4.+sin(q.y*3.+season*.32))+sin(q.y*6.+sin(q.x*2.));
      float rim=smoothstep(2.,6.,length(q*vec2(1.,.7))+.18*vein);
      diffuseColor.rgb*=mix(vec3(1.04,1.,.95),vec3(.52,.76,.85),rim);
      ${boards?`float plank=site.z*1.3;
        diffuseColor.rgb*=.97+.025*sin(q.x*4.+sin(q.y*30.))-.18*(1.-smoothstep(.0,.016,abs(fract(plank)-.5)));`:
        kind==='reef'?'diffuseColor.rgb+=vec3(.23,.19,.12)*(1.-smoothstep(.0,.17,abs(vein)));':
        kind==='dunes'?'diffuseColor.rgb*=.98+.045*sin(q.y*8.+sin(q.x*1.4)+q.x*2.);':
        'diffuseColor.rgb*=1.+.035*vein;'}
      ${kind==='harbor'?'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.052,.42,.52)+.018*vein,smoothstep(2.98,3.,-site.z));':''}
    `).replace('#include <fog_fragment>',`
      #include <fog_fragment>
      ${kind==='workshop'?`
        vec2 beam=(site.xz-vec2(lampX,-3.6))*vec2(1.1,.78);
        gl_FragColor.rgb+=vec3(.22,.15,.065)*exp(-dot(beam,beam));
      `:''}
      float distanceFade=smoothstep(5.,15.,-site.z);
      float shaft=.5+.5*sin(2.8*site.x+.43*site.z+.36*sin(site.x*6.+season*.28));
      gl_FragColor.rgb+=glow*distanceFade*(1.-smoothstep(19.,34.,-site.z))*(.14+.17*shaft)*vec3(.86,1.,1.);
    `);
  };
  ground.customProgramCacheKey=()=>kind;
  const shapes=[new T.SphereGeometry(1,16,10),new T.BoxGeometry(),new T.CylinderGeometry(1,1,1,12),new T.ConeGeometry(1,1,12)];
  const paint=new T.MeshStandardMaterial({roughness:.72}),sets=shapes.map(()=>[]);
  function add(shape,color,x,y,z,w,h,d,angle=0){
    const o=new T.Object3D();o.position.set(x,y-1.64,z);o.rotation.z=angle;
    o.scale.set(w,h,d);o.updateMatrix();sets[shape].push([o.matrix,new T.Color(color)]);
  }
  const oval=(...a)=>add(0,...a),box=(...a)=>add(1,...a),post=(c,x,y,z,r,h)=>add(2,c,x,y,z,r,h,r);
  // Mix nearby seed values before selecting the dominant side and depth.
  for(let i=0;i<4;i++)rand();
  const lead=rand()<.5?-1:1,reach=rand(),rise=rand(),profile=rand();
  if(kind==='workshop'){
    // Continuous plaster above the low window leaves a quiet area for type.
    const plaster=plan.light==='night'?0x344662:0xffcd91;
    box(plaster,0,7,-7.4,36,16,.4);
    const x=lead*(3.4+reach*.4),w=2.2+rise*.8;
    box(dark,x,1.64,-7,w+.22,3.1,.21);
    box(milk,x,1.64,-6.85,w,2.9,.11);
    box(mid,x,1.62,-6.75,w,.08,.13);
    box(mid,x,1.6,-6.75,.08,2.94,.12);
    box(dark,x,.38,-6.6,w+.32,.18,.66);
    for(let j=0;j<4;j++){
      const px=x-lead*(.82-j*.38),l=.28+rand()*.48;
      post(j%2?warm:mid,px,.47+l/2,-6.44,.14,l);
      post(milk,px,.47+l*.54,-6.44,.145,.1);
      post(dark,px,.51+l,-6.44,.09,.08);
    }
    if(profile>.5){
      // A folding shutter narrows the glazed opening.
      const px=x+lead*(w/2-.32);
      box(dark,px,1.8,-6.63,.61,2.78,.12);
      for(let j=0;j<9;j++)box(mid,px,.65+j*.28,-6.55,.54,.17,.09);
    }
    // Counterweighted desk lamp, articulated at the elbow.
    const lamp=-lead*(2.92+rand()*.16),height=1.44+profile*.79;
    pool.value=lamp+lead*.84;
    post(dark,lamp,.1,-4,.5,.2);
    post(mid,lamp,height/2,-4,.08,height);
    oval(warm,lamp,height,-4,.18,.18,.18);
    add(1,dark,lamp+lead*.39,height+.26,-4,.99,.11,.14,lead*.59);
    add(3,mid,lamp+lead*.78,height+.39,-4,.53,.55,.47,-lead*.22);
    oval(milk,lamp+lead*.82,height+.15,-4,.4,.135,.34);
    for(let j=0;j<3;j++){
      const px=lamp-lead*(.48+j*.4),h=.44+rand()*.44;
      box(j===0?warm:dark,px,h/2,-3.5,.34,h,.54);
      box(milk,px,h*.66,-3.21,.26,.08,.02);
    }
  }
  for(let i=-6;i<=6&&kind!=='workshop';i++){
    const x=i*1.9,z=-9-rand()*3,h=.6+rand()*1.3+Math.min(2,Math.abs(x)*.4);
    if(kind==='dunes'){
      oval(i%2?dark:mid,x,-.58,z,4.6,1.35+rand()*1.15,1.9,lead*.11);
    }else if(kind==='sky'){
      if(i%3===0||i*lead<0&&Math.abs(i)<3)continue;
      for(let j=-2;j<=2;j++)oval(0xffffff,x+j*.57,h*(i*lead>0?.86:.47),-7-rand(),.87,.4+rand()*.6,.7);
    }else oval(i%2?dark:mid,x,-.15,z,2.7,h,1.8);
  }
  if(kind==='harbor'){
    for(const side of [-1,1]){
      const x=side*(2.7+reach*.54),z=-6.4;
      if(side===lead){
        for(let i=0;i<4;i++){
          const px=x+side*i*.64,h=.83+rand()*.91;
          box(dark,px,h*.5,z,.63,h,.67);
          add(3,mid,px,h+.21,z,.51,.44,.48);
          for(const dx of [-.15,.15])box(milk,px+dx,h-.34,z+.345,.14,.21,.025);
        }
        continue;
      }
      oval(dark,x,.09,z,1.22,.4,.79);
      for(let k=0;k<5;k++)post(k%2?warm:milk,x,.55+k*.39,z,.49-k*.036,.4);
      post(dark,x,2.41,z,.52,.15);
      post(0xffdf91,x,2.73,z,.34,.54);
      // Store radiance in the instance color to keep the lamp in the post batch.
      sets[2].at(-1)[1].multiplyScalar(5);
      for(const dx of [-.31,.31])post(dark,x+dx,2.73,z,.038,.55);
      add(3,dark,x,3.19,z,.56,.43,.56);
      post(milk,x,3.47,z,.038,.24);
      for(let j=0;j<5;j++)oval(0x438c9d,x+rand()*1.5-.75,.09,z+.58,.36,.24,.33);
    }
    for(let i=0;i<24;i++)oval(0x94e8dd,rand()*10-5,.018,-3.45-rand()*3,.18+rand()*.32,.015,.045);
  }
  for(const side of [-1,1]){
    for(let i=0;i<5;i++){
      if(kind==='workshop'||(kind==='harbor'&&(i%2||i>2)))continue;
      if(kind==='grove'&&(i%2||side!==lead&&i!==2))continue;
      const x=side*(2.85+i*.49+rand()*.24),z=-3.7-rand()*1.8,h=kind==='grove'?2.48+rise+i*.2:1.5+rand()*1.8;
      if(kind==='reef'){
        for(let j=-2;j<=2;j++){
          const a=j*(.19+rand()*.11),l=(side===lead?1.13:.73)*h*(.48+rand()*.49),dx=Math.sin(a)*l,dy=Math.cos(a)*l;
          oval(mid,x+dx/2,dy/2,z,.09,l*.56,.09,-a);
          oval(dark,x+dx*.63,dy*.63,z+.07,.13,.33,.12,-a-.24);
          oval(j%2?dark:mid,x+dx,dy,z,.31,.19,.27,-a);
        }
      }else if(kind==='grove'){
        if(side!==lead){
          // A fallen trunk and a patch of fiddleheads open a view into the grove.
          oval(0x7d4932,x,.28,z,1.43,.35,.39,side*.15);
          for(let j=0;j<12;j++){
            const px=x+rand()*2.55-1.27;
            oval(j%2?mid:dark,px,.27,z+.42,.13,.25+rand()*.46,.11,rand()-.5);
            if(j%3===0)oval(milk,px,.51,z+.59,.095,.09,.1);
          }
          continue;
        }
        oval(dark,x,.17,z,.81,.35,.58);
        post(0x805039,x,h*.42,z,.13,h*.84);
        if(profile>.5&&i!==2){
          for(let layer=0;layer<3;layer++){
            const r=.86-layer*.15;
            add(3,layer===2?mid:dark,x,h*(.49+layer*.2),z,r,h*.55,r*.85);
          }
        }else for(let j=-1;j<=1;j++){
          const a=j*.64,dx=.48*j;
          oval(0x805039,x+dx*.5,h*.67,z,.085,h*.27,.09,-a);
          oval(dark,x+dx,h*.87-.25*Math.abs(j),z,.74,.44,.62,-a*.3);
          oval(mid,x+dx,h*.87+.15-.25*Math.abs(j),z+.11,.59,.32,.5,-a*.3);
          for(let k=0;k<3;k++)oval(k?0x398747:0x87ba48,x+dx+(rand()-.5)*.75,h*.87+.26-.25*Math.abs(j),z+.4,.22,.12,.21,rand()-.5);
        }
        for(let k=0;k<8;k++){
          const px=x+rand()-.5;
          oval(k%2?mid:dark,px,.26,z+.55,.12,.28+rand()*.38,.14,rand()*1.8-.9);
          if(k%3===0)oval(warm,px,.35,z+.72,.085,.085,.085);
        }
      }else if(kind==='dunes'){
        if(side===lead&&i===0){
          // A wind-cut sandstone bridge, its opening framed by two tilted fins.
          const peak=1.96+profile*1.15,center=side*(3.05+reach*.28);
          if(profile>.55){
            for(let j=0;j<4;j++){
              const px=side*(2.77+j*.49),r=.51-j*.04;
              oval(j%2?dark:mid,px,.14,-5.4-j*.31,r,peak*(.45+rand()*.55),.64,-side*.18);
            }
            continue;
          }
          for(const sign of [-1,1]){
            const px=center+sign*.83;
            oval(dark,px,peak*.38,-5.8,.49,peak*.72,.63,sign*.16);
            oval(mid,px-.1,peak*.42,-5.44,.29,peak*.62,.41,sign*.16);
          }
          oval(dark,center,peak*.87,-5.8,1.21,.42,.58,side*.09);
          oval(mid,center,peak*.97,-5.73,1.08,.25,.52,side*.12);
        }else if(side!==lead){
          oval(i%2?mid:dark,x,.03,z-.7,.62,.3+rand()*.42,.58,rand()*.4);
          if(i===1){
            for(let k=-2;k<=2;k++)oval(warm,x+k*.17,.5,z,.11,.68,.14,-k*.28);
          }
        }
      }else if(kind==='harbor'){
        const mast=h*.65;post(dark,x,mast/2,z,.038,mast);
        oval(dark,x,.1,z,.68,.17,.23);
        add(3,i===2?milk:warm,x,mast*.54,z,.42,mast*.76,.045);
      }else oval(0xffffff,x,h*.55,z,1,.48,.67);
    }
    for(let i=0;i<4;i++){
      const x=side*(3.87+rand()*.57),z=-1.8+i*1.14+rand()*.34;
      if(i===1||i===2&&(side!==lead||profile<.54))continue;
      if(kind==='dunes'&&(side===lead||i===0))continue;
      if(kind==='grove'&&side!==lead&&i!==0)continue;
      if(kind==='workshop'&&side!==lead)continue;
      if(kind==='dunes'){
        oval(warm,x,.49,z,.15,.58,.16);
        for(const sign of [-1,1])oval(warm,x+sign*.16,.49+sign*.12,z,.08,.22,.1,-sign*.68);
        oval(milk,x,1.04,z,.12,.08,.1);continue;
      }
      if(kind==='sky'){
        if(side===lead&&i!==0)continue;
        for(let j=-1;j<=1;j++)add(3,j?mid:dark,x+.14*j,.34,z,.14,j?.62:.97,.16,-j*.36);
        oval(0xffffff,x,.09,z,.4,.2,.32);continue;
      }
      if(kind==='grove'){
        for(let j=-1;j<=1;j++){
          const l=.22+rand()*.34;
          post(milk,x+j*.19,l*.5,z,.055,l);
          oval(j?warm:0xffbc45,x+j*.19,l,z,.16,.15,.16);
          oval(milk,x+j*.19,l+.11,z+.08,.036,.035,.036);
        }
        oval(dark,x,.04,z,.41,.13,.32);continue;
      }
      if(boards){
        const h=.48+rand()*.44;
        post(dark,x,h/2,z,.22,h);
        for(const y of [.055,h-.055])post(warm,x,y,z,.27,.11);
        post(mid,x,h*.5,z,.235,h*.5);
        if(kind==='harbor')for(let j=0;j<3;j++)post(milk,x,.15+j*.074,z,.25,.047);
        else for(let j=1;j<6;j++)post(milk,x,h*j/6,z,.237,.012);
      }else{
        oval(dark,x,.045,z,.39,.22,.38);
        for(let j=-1;j<=1;j++){
          const height=.34+rand()*.49,a=j*.39;
          oval(kind==='reef'?warm:mid,x+.13*j,height*.52,z,.09,height*.5,.1,-a);
          oval(i%2?warm:milk,x+.26*j,height,z,.11,.11,.11);
        }
      }
    }
  }
  // Small sediment, leaf litter and shell glints outside the board.
  if(!boards&&kind!=='sky')for(let i=0;i<72;i++){
    const x=rand()*10-5,z=-3.1-rand()*3,r=.025+rand()*.06;
    oval(i%3?mid:milk,x,.01,z,r,.023,r*.65);
  }
  for(const [i,items] of sets.entries())if(items.length){
    const batch=new T.InstancedMesh(shapes[i],paint,items.length);
    items.forEach(([matrix,color],j)=>{batch.setMatrixAt(j,matrix);batch.setColorAt(j,color);});
    batch.castShadow=batch.receiveShadow=true;root.add(batch);
  }
  let done=false;
  return {tick(t){if(Number.isFinite(t))clock.value=t;},dispose(){
    if(done)return;done=true;root.removeFromParent();
    if(floor?.geometry===deck)floor.geometry=originalGeometry;
    deck.dispose();
    if(floor?.material===ground)floor.material=old[2];
    if(scene.background===air)scene.background=old[0];
    if(scene.fog===fog)scene.fog=old[1];
    skyPlane.geometry.dispose();wash.dispose();root.children.forEach(o=>o.dispose?.());shapes.forEach(g=>g.dispose());paint.dispose();ground.dispose();
  }};
}

// The shot supplies the playable space. Terrain is rebuilt only on reflow.
function designedHabitat({T,kit,plan,shot:initial}){
  if(plan.relief!==undefined&&!['auto','open','gorge'].includes(plan.relief))throw Error('relief must be auto, open or gorge');
  const requested=plan.dressing??'auto';
  if(!['auto','botanical','industrial','festive','quiet'].includes(requested))throw Error('Choose dressing auto, botanical, industrial, festive or quiet');
  const storyText=[plan.subject,plan.description,plan.goal,plan.title].filter(Boolean).join(' ');
  const {scene}=kit,root=new T.Group();root.name='habitat';scene.add(root);
  const palettes={
    ridge:[0xafd9e8,0xdfebeb,0x526d7b,0x8299a1,0xb49e82],
    lagoon:[0x5ed6cf,0xe8c890,0x135d6d,0x289b91,0xfa9163],
    canopy:[0x91d8b6,0x87ae69,0x204d43,0x488f54,0xe6b96e],
    interior:[0xe9be7f,0xb68058,0x294952,0x4b7e7c,0xe7ae52],
    clouds:[0x8acfe7,0xd8ecf0,0x537f9c,0xa3c7df,0xe5b17b],
    coast:[0x6e9faf,0xc7ae83,0x244e67,0x3e918f,0xe18a5c],
    dunes:[0xf1c99e,0xd9a16b,0x955e49,0xbb7c51,0x8aa293],
    cosmos:[0x17213e,0x24354f,0x18263d,0x425378,0xd2b979]
  };
  const climateText=[plan.subject,plan.description,plan.goal,plan.title].filter(Boolean).join(' ');
  const climate=plan.climate&&plan.climate!=='auto'?plan.climate:
    /冰|雪|霜|冰川|glacier|snow|frost|arctic/i.test(climateText)?'frost':
    /峡谷|丹霞|红岩|沙漠|旱|荒漠|canyon|desert|arid|sandstone/i.test(climateText)?'dry':
    /苔|林山|青山|绿山|山林|雨林|温带|moss|verdant|temperate|woodland/i.test(climateText)?'temperate':'frost';
  const ridgeColors={frost:palettes.ridge,dry:[0xefca9a,0xdcb78c,0x815447,0xb67a5b,0xd8a568],temperate:[0xabc9bf,0x99aa82,0x3f6259,0x6d8272,0xc5ab78]};
  const ground=scene.getObjectByName('world.ground');
  const saved={background:scene.background,fog:scene.fog,visible:ground?.visible};
  if(ground)ground.visible=false;
  const owned=new Set(),materials=new Map(),batches=[];
  const clock={value:0};let finished=false,lanternPaint,forestPaint;
  const sunset=new T.DirectionalLight(0xffb76d,0);sunset.name='coast.sunset';
  sunset.position.set(-9,4,-12);sunset.target.position.set(0,-1.64,0);const lightRig=new T.Group();lightRig.name='coast.light';lightRig.add(sunset,sunset.target);
  function resource(v){owned.add(v);return v;}
  function material(color,roughness=.8,metalness=0){
    const key=[color,roughness,metalness].join();
    if(!materials.has(key))materials.set(key,resource(new T.MeshStandardMaterial({color,roughness,metalness})));
    return materials.get(key);
  }
  const geo=[resource(new T.SphereGeometry(1,12,8)),resource(new T.BoxGeometry()),
    resource(new T.CylinderGeometry(1,.92,1,9)),resource(new T.ConeGeometry(1,1,7)),resource(new T.SphereGeometry(1,16,12)),resource(new T.CylinderGeometry(.77,1.28,1,14,3))];
  // A single softly eroded stone is shared by all instances. Deformation avoids
  // a row of identical geometric solids without loading any external meshes.
  const stone=geo[4],positions=stone.attributes.position;
  for(let i=0;i<positions.count;i++){
    const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i);
    const r=1+.065*Math.sin(x*5.2+z*3.1)+.035*Math.cos(y*7.1-x*2.3);
    positions.setXYZ(i,x*r,y*r,z*r);
  }
  stone.computeVertexNormals();
  // One continuous cumulus has a broad flat underside and unequal upper lobes.
  const cloudGeo=resource(new T.SphereGeometry(1,28,18)),cp=cloudGeo.attributes.position;
  for(let i=0;i<cp.count;i++){
    const x=cp.getX(i),y=cp.getY(i),z=cp.getZ(i),a=Math.atan2(z,x);
    const r=1+(.11*Math.sin(a*3+.6)+.055*Math.sin(a*5-1.2))*Math.max(0,y+.5);
    cp.setXYZ(i,x*r,Math.max(-.48,y+.11*Math.sin(a*4)*Math.hypot(x,z)*Math.max(0,y)),z*r);
  }
  cloudGeo.computeVertexNormals();geo.push(cloudGeo);
  const duneGeo=resource(new T.SphereGeometry(1,24,12)),dv=duneGeo.attributes.position;
  for(let k=0;k<dv.count;k++){
    const x=dv.getX(k),y=dv.getY(k),z=dv.getZ(k);
    dv.setXYZ(k,x,Math.max(0,y)*(.91+.09*Math.sin(x*2+z*1.2)),z);
  }
  duneGeo.computeVertexNormals();geo.push(duneGeo);


  const detail=['sparse','layered','lush'].includes(plan.detail)?plan.detail:'layered';
  const richness={sparse:.45,layered:1,lush:1.55}[detail];
  let sets;
  function add(g,color,x,y,z,w,h,d,rz=0,ry=0){
    const o=new T.Object3D();o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.set(0,ry,rz);o.updateMatrix();
    sets[g].push([o.matrix,new T.Color(color)]);
  }
  const oval=(...args)=>add(0,...args),box=(...args)=>add(1,...args),rock=(...args)=>add(4,...args),cloud=(...args)=>add(6,...args);
  function branch(color,a,b,r){
    const from=new T.Vector3(...a),to=new T.Vector3(...b),delta=to.clone().sub(from);
    const o=new T.Object3D();o.position.copy(from).addScaledVector(delta,.5);
    o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.clone().normalize());o.scale.set(r,delta.length(),r);o.updateMatrix();
    sets[2].push([o.matrix,new T.Color(color)]);
  }
  function rebuild(shot){
    if(finished)return;
    for(const mesh of batches){mesh.removeFromParent();mesh.dispose?.();if(mesh.userData.transientGeometry)mesh.geometry.dispose();}batches.length=0;
    for(const child of [...root.children]){
      child.removeFromParent();child.geometry?.dispose();
      if(child.material?.userData?.transient){owned.delete(child.material);child.material.dispose();}
    }
    sets=geo.map(()=>[]);
    const scenery=shot.scenery??'canopy';
    const dressing=requested!=='auto'?requested:/节庆|庆典|庆祝|festival|parade|celebration/i.test(storyText)?'festive':
      /花园|植物|温室|botanic|greenhouse|garden/i.test(storyText)?'botanical':
      /工厂|工坊|维修|机械|factory|workshop|repair|machine/i.test(storyText)?'industrial':
      /阅|书房|图书|安静|library|reading|quiet/i.test(storyText)?'quiet':scenery==='interior'?(plan.mode==='queue'&&plan.token==='gear'?'industrial':'quiet'):scenery==='canopy'?'botanical':'quiet';
    const base=scenery==='ridge'?(ridgeColors[climate]??ridgeColors.frost):palettes[scenery]??palettes.canopy;
    const p=scenery==='interior'?({botanical:[0xe2ecd5,0xc6b48b,0x45685a,0x72977d,0xd6a35f],festive:[0xf6d49e,0xc69b74,0x62434c,0xb96b65,0xe1ba6d],quiet:[0xdbd4bc,0xb29978,0x4b6666,0x7d9690,0xd2b077]}[dressing]??base):base;
    const reliefScene=['lagoon','ridge','dunes'].includes(scenery),heights=shot.slots?.map(p=>p[1])??[0];
    const relief=reliefScene?(plan.relief&&plan.relief!=='auto'?plan.relief:Math.max(...heights)-Math.min(...heights)>1.25?'gorge':'open'):'open';
    const nightWater=scenery==='lagoon'&&plan.light==='night',reliefLayers=[];
    const ridgeSnow=scenery==='ridge'&&climate==='frost',ridgeDry=scenery==='ridge'&&climate==='dry';
    const [sky,sand,dark,mid,warm]=p;
    const air=new T.Color(sky);
    if(plan.light==='night'&&scenery!=='cosmos')air.lerp(new T.Color(0x10263e),.72);
    if(plan.light==='dusk')air.lerp(new T.Color(scenery==='canopy'?0x746a91:0xbc8796),.74);
    if(nightWater)air.set(0x102c43);
    scene.background=air;scene.fog=new T.Fog(air,nightWater?13:scenery==='clouds'?13:18,nightWater?34:scenery==='clouds'?33:42);
    let seed=(plan.seed??17)>>>0;
    const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    for(let i=0;i<4;i++)rand();
    const slots=shot.slots??[],limit=Math.max(5,...slots.map(([x,,z])=>Math.max(Math.abs(x),Math.abs(z))))+2;
    const underwater=scenery==='lagoon',watery=['lagoon','coast'].includes(scenery),space=scenery==='cosmos';
    const floorY=-1.72,lamps=[];let canopyBackdrop;
    function lantern(color,x,y,z,r,h){
      if(plan.light==='night'){
       const o=new T.Object3D();o.position.set(x,y,z);o.scale.set(r,h,r);o.updateMatrix();lamps.push(o.matrix);
      }else add(2,color,x,y,z,r,h,r);
    }
    const shoreSupport=scenery==='coast'&&plan.body!=='swimmer';
    const decks=[];let landmarkCount=0;if(scenery==='coast')root.add(lightRig);sunset.intensity=scenery==='coast'?(plan.light==='night'?.15:plan.light==='dusk'||plan.light==='dawn'?1.45:.65):0;
    const floorMaterial=resource(new T.MeshStandardMaterial({color:underwater?(nightWater?0x34536a:0xffd7a0):watery?0x2b9297:sand,roughness:underwater?.75:watery?.24:.92,metalness:underwater?0:watery?.27:.04}));
    floorMaterial.userData.transient=true;
    floorMaterial.customProgramCacheKey=()=>scenery+(nightWater?':night':'');
    floorMaterial.onBeforeCompile=s=>{
      s.uniforms.sceneTime=clock;
      s.vertexShader='varying vec3 terrainPoint;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nterrainPoint=(modelMatrix*vec4(position,1.)).xyz;').replace('#include <project_vertex>','#include <project_vertex>\ngl_Position.z=clamp(gl_Position.z,-.999,.999);');
      s.fragmentShader='uniform float sceneTime;varying vec3 terrainPoint;\n'+s.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 q=terrainPoint.xz;
        float a=sin(q.x*3.2+sin(q.y*4.3+sceneTime*.2));
        float b=sin(q.y*5.7+q.x*1.2+sceneTime*.27);
        ${underwater?'float caustic=1.-smoothstep(.03,.13,abs(a+b));diffuseColor.rgb+=vec3(.32,.24,.11)*caustic;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.11,.63,.65),smoothstep(2.,13.,-q.y)*.86);':watery?'float swell=sin(q.x*.47+q.y*.63+sceneTime*.09);float detailWave=sin(q.x*6.3+q.y*2.7+sin(q.y*2.1)+sceneTime*.16);float glint=pow(max(0.,a*.55+b*.25+detailWave*.2),18.);float streak=exp(-pow((q.x+.62*q.y+3.4)*.48,2.))*smoothstep(-1.,10.,-q.y);diffuseColor.rgb+=vec3(.06,.105,.10)*glint;diffuseColor.rgb+=vec3(.17,.14,.07)*streak*(.16+.14*pow(max(0.,a),6.));diffuseColor.rgb*=.96+.035*swell+.015*detailWave;':
          space?'diffuseColor.rgb*=.72+.08*a*b;':
          scenery==='interior'?'float groove=1.-smoothstep(.0,.018,abs(fract(q.x*.65)-.5));float beam=exp(-pow((q.x+q.y*.47+3.1)*.54,2.))*smoothstep(-9.,-5.,q.y);float slat=smoothstep(.16,.23,abs(fract((q.x+q.y*.47)*.67)-.5));diffuseColor.rgb*=.97-.14*groove+.022*a;diffuseColor.rgb+=vec3(.12,.105,.055)*beam*(.22+.78*slat);':
          scenery==='canopy'?'float leafLight=smoothstep(.38,.84,sin(q.x*1.7+sin(q.y*3.))*.38+cos(q.y*2.1+.4*sin(q.x*3.))*.33+a*b*.58);diffuseColor.rgb*=.96+.13*leafLight;diffuseColor.rgb+=vec3(.055,.034,.006)*leafLight;':
          scenery==='clouds'?'float vapour=sin(q.x*.36+sin(q.y*.27))*sin(q.y*.43);float dawnWash=exp(-length(q-vec2(-6.,-9.))*.12);diffuseColor.rgb=mix(vec3(.55,.69,.75),diffuseColor.rgb,.77+.12*vapour);diffuseColor.rgb+=vec3(.14,.085,.025)*dawnWash;':
          scenery==='dunes'?'float dune=sin(q.y*1.8+.35*sin(q.x*.55));float ripple=pow(max(0.,sin(q.y*12.+sin(q.x*1.4))),8.);diffuseColor.rgb*=.93+.07*dune+.045*ripple;':
          scenery==='ridge'?'float drift=sin(q.x*.9+q.y*.7+.7*sin(q.x*.6));float vein=pow(max(0.,sin(q.x*1.9+q.y*3.2+.7*sin(q.y*.7))),14.);diffuseColor.rgb*=.97+.045*drift-.035*vein;diffuseColor.rgb+=vec3(.025,.035,.04)*pow(max(0.,sin(q.x*7.+q.y*3.2)),12.);':
          'diffuseColor.rgb*=.98+.025*a*b;'}
      `);
    };
    if(nightWater){const compile=floorMaterial.onBeforeCompile;floorMaterial.onBeforeCompile=s=>{compile(s);s.fragmentShader=s.fragmentShader.replace('vec3(.32,.24,.11)*caustic','vec3(.075,.12,.16)*caustic').replace('vec3(.11,.63,.65)','vec3(.035,.15,.23)');};}
    const floor=new T.Mesh(new T.PlaneGeometry(90,90,1,96),floorMaterial);floor.rotation.x=-Math.PI/2;floor.position.y=floorY;floor.receiveShadow=true;root.add(floor);
    floor.name='terrain.floor';
    // Every elevated gameplay location receives a support whose top matches y.
    const supports=!shoreSupport&&(shot.layout==='trail'||shot.layout==='rise'||(!watery&&shot.layout==='bench'));
    if(shoreSupport){
      // Connect the actual work area to shore. All tops equal the authored support height.
      const locations=[...slots];
      if(plan.body!=='none'&&plan.body!=='glider'&&!locations.some(([x,y,z])=>Math.hypot(x-shot.hero[0],y-shot.hero[1],z-shot.hero[2])<.02))locations.push(shot.hero);
      function deck(cx,cz,width,depth,y,shoreY=y){
        const wood=0xa4784d,edge=0x665442;
        const n=Math.max(2,Math.ceil(depth/.26)),step=depth/n;
        for(let j=0;j<n;j++){
          const z=cz-depth/2+step*(j+.5),top=y+(shoreY-y)*(1-(j+.5)/n);
          box(j%4?wood:0xb88e5d,cx,top-.075,z,width,.15,step*.94);
          for(const side of [-1,1])add(2,0x544e42,cx+side*(width*.5-.11),top+.003,z,.018,.009,.018);
        }
        for(const side of [-1,1])box(edge,cx+side*(width/2-.075),y-.17,cz,.15,.14,depth+.12);
        for(const dx of [-1,1])for(const dz of [-1,1]){
          const x=cx+dx*(width/2-.14),z=cz+dz*(depth/2-.14);
          branch(edge,[x,floorY-.65,z],[x,y-.1,z],.075);
        }
        decks.push({center:[cx,y,cz],width,depth});
      }
      if(plan.body!=='none'&&['bench','orbit'].includes(shot.layout)&&locations.every(p=>Math.abs(p[1]-locations[0][1])<.04)){
        const minX=Math.min(...locations.map(v=>v[0]))-.89,maxX=Math.max(...locations.map(v=>v[0]))+.89;
        const minZ=Math.min(...locations.map(v=>v[2]))-1.03,maxZ=Math.max(...locations.map(v=>v[2]))+1.03;
        const y=Math.min(...locations.map(v=>v[1]));
        deck((minX+maxX)/2,(minZ+maxZ)/2,maxX-minX,maxZ-minZ,y);
        const rear=-limit-1.05,neck=minZ-rear;
        if(neck>.5)deck((minX+maxX)/2,rear+neck/2,.94,neck+.28,y-.025,floorY+.34);
      }else{
        for(const [x,y,z]of locations)deck(x,z,(shot.size??1)*1.32,(shot.size??1)*1.32,y);
      }
    }
    if(supports)for(const [i,[x,y,z]] of slots.entries()){
      const radius=(shot.size??1)*.88,h=Math.max(.22,y-floorY);
      const type=scenery==='interior'?1:5;
      add(type,scenery==='interior'?dark:mid,x,y-h/2-.055,z,radius,h+.11,radius);
      add(2,ridgeSnow?0xedf7f5:scenery==='canopy'?0x99b76b:sand,x,y-.07,z,radius*.83,.14,radius*.83);
      if(h>.5&&scenery!=='interior'){
        for(let band=0;band<3;band++){
          const f=(band+1)/4,r=radius*(1.16-.34*f);
          add(5,band%2?dark:mid,x+(rand()-.5)*.09,y-h+h*f,z,r,.09,r,0,band*.28);
        }
        for(let j=0;j<5;j++){
          const a=j*1.26+rand()*.2;
          rock(dark,x+Math.sin(a)*radius*.76,y-h*.53,z+Math.cos(a)*radius*.76,.13+rand()*.12,h*.18,.13,0,a);
        }
      }
      for(let j=0;j<4;j++){
        const a=j*1.5,rr=radius*.57;
        rock(ridgeSnow?0xe3f1ed:dark,x+Math.sin(a)*rr,y+.015,z+Math.cos(a)*rr,.045+rand()*.04,.025,.065);
      }
      if(scenery==='ridge'){
        rock(dark,x-radius*.28,y-h*.38,z,.35,h*.32,.31,.17);
        for(let k=0;k<3;k++)box(0x6a7b80,x+(k-1)*radius*.36,y-.11,z+radius*.83,radius*.23,.04,.045,.05);
      }
      if(i&&shot.layout!=='rise'){
        const before=slots[i-1],gap=Math.hypot(x-before[0],z-before[2]);
        if(gap<3.8&&gap>1.2)for(let k=1;k<3;k++){
          const f=k/3,px=before[0]+(x-before[0])*f,pz=before[2]+(z-before[2])*f;
          if(watery)continue;
          oval(scenery==='canopy'?warm:dark,px,floorY+.027,pz,.17,.024,.11);
        }
      }
    }
    if(underwater){
      const wash=resource(new T.ShaderMaterial({depthWrite:false,depthTest:false,uniforms:{time:clock},
        vertexShader:'varying vec2 uvScene;void main(){uvScene=position.xy;gl_Position=vec4(position.xy,1.,1.);}',
        fragmentShader:'varying vec2 uvScene;uniform float time;void main(){vec2 q=uvScene;float g=exp(-length((q-vec2(-.35,.9))*vec2(1.,.6))*1.7);float s=.5+.5*sin(q.x*14.+q.y*3.+sin(q.x*12.)*.4);vec3 c=mix(vec3(.025,.55,.59),vec3(.16,.78,.75),g);c+=vec3(.28,.24,.12)*g*s*s*.32;gl_FragColor=vec4(c,1.);#include <colorspace_fragment>}',
      }));
      if(nightWater)wash.fragmentShader=wash.fragmentShader.replace('vec3(.025,.55,.59)','vec3(.012,.07,.14)').replace('vec3(.16,.78,.75)','vec3(.055,.24,.32)').replace('*g*s*s*.32','*g*s*s*.12');
      wash.fragmentShader=wash.fragmentShader.replace(';#include',';\n#include').replace('<colorspace_fragment>}', '<colorspace_fragment>\n}');
      wash.userData.transient=true;
      const backdrop=new T.Mesh(new T.PlaneGeometry(2,2),wash);backdrop.name='underwater.light';backdrop.renderOrder=-10;backdrop.frustumCulled=false;backdrop.raycast=()=>{};root.add(backdrop);
      for(const side of [-1,1])for(let k=0;k<5;k++){
        const x=side*(limit*.64+rand()*.7),z=-2.7-k*.8;
        if(!slots.every(([sx,,sz])=>Math.hypot(sx-x,sz-z)>1.25))continue;
        const h=1.4+rand()*1.6;
        for(let j=-2;j<=2;j++){
          const bend=j*.18,tx=x+Math.sin(bend)*h,ty=floorY+Math.cos(bend)*h;
          branch(k>2?0x287d86:dark,[x,floorY,z],[tx,ty,z+.12],.045+rand()*.025);
          oval(k>2?0x2c9092:mid,tx,ty,z+.12,.29,.14,.25,-bend);
          for(let leaf=1;leaf<3;leaf++){
            const f=leaf/3,px=x+(tx-x)*f;
            oval(k>2?0x287d86:dark,px+.13, floorY+h*f,z+.11,.21,.35,.07,-.39);
          }
        }
      }
      for(let i=0;i<85;i++){
        const x=(rand()-.5)*limit*2,z=(rand()-.5)*limit*2;
        if(!slots.every(([sx,,sz])=>Math.hypot(sx-x,sz-z)>.7))continue;
        const r=.025+rand()*.06;
        oval(i%4?0xebcda0:0xffecc1,x,floorY+.014,z,r,.018,r*.6,0,rand()*6.28);
        if(i%17===0){
          for(let petal=0;petal<5;petal++){
            const a=petal*1.2566;
            oval(0xefac7b,x+Math.sin(a)*.1,floorY+.035,z+Math.cos(a)*.1,.045,.022,.14,0,a);
          }
        }
      }
    }
    // Lower banks and quiet sandbars make the water's edge spatially legible.
    if(watery){
      for(let i=0;i<(underwater?7:0);i++){
        const x=(i-3)*2.1,z=-limit+rand()*1.5;
        oval(dark,x,-1.74,z,1.9,.23,1.08,rand()*.1);
        oval(sand,x,-1.65,z,1.65,.11,.86);
      }
      for(let i=0;i<Math.ceil(13*richness);i++){
        const x=(rand()-.5)*limit*2.3,z=(rand()-.5)*limit*2.3;
        if(slots.some(([sx,,sz])=>Math.hypot(sx-x,sz-z)<.85))continue;
        oval(0x84b9b8,x,-1.71,z,.09+rand()*.28,.006,.012+rand()*.015,0,rand()*.32);
      }
    }
    // A distant clump on the ground can sit directly over a nearby target
    // in a shallow shot. Test its projected footprint before placing the group.
    const yaw=shot.yaw,e=shot.elevation,C=Math.cos(yaw),S=Math.sin(yaw);
    const targets=slots.map(([x,y,z])=>[x,y,z,.63*shot.size]);
    targets.push([...shot.hero,1.52*shot.scale]);
    function blocks(x,z,r,height){
      return targets.some(([tx,ty,tz,width])=>{
        const dx=x-tx,dz=z-tz,front=S*dx+C*dz;
        if(front+r<=0||Math.abs(C*dx-S*dz)>r+width)return false;
        return (floorY+height-ty)*Math.cos(e)-(front-r)*Math.sin(e)>-.12;
      });
    }
    if(reliefScene){
      const points=[...slots,shot.hero],us=points.map(([x,,z])=>C*x-S*z),ds=points.map(([x,,z])=>S*x+C*z);
      const midU=(Math.min(...us)+Math.max(...us))/2,backDepth=Math.min(...ds)-(scenery==='dunes'?6.8:scenery==='ridge'?6:4.4);
      const view=frameShot(shot,plan,shot.portrait?390/844:1100/720),span=view.width;
      const tone=(color,fade)=>new T.Color(color).lerp(air,fade).getHex();
      const edge=underwater?(nightWater?0x5898a3:0x79bab5):ridgeSnow?0xc3e1e5:0xd4a37a;
      const layers=relief==='gorge'?3:2;
      for(let layer=layers-1;layer>=0;layer--){
        const n=relief==='gorge'?7:5,depth=backDepth-layer*3.5;
        for(let j=0;j<n;j++){
          if(relief==='gorge'&&layer<2&&Math.abs(j-(n-1)/2)<=(layer===0?1:0))continue;
          const u=midU+(j-(n-1)/2)*span/(n-1)*1.15+(rand()-.5)*.4,x=C*u+S*depth,z=-S*u+C*depth;
          const h=(relief==='gorge'?1.8+rand()*1.1:.42+rand()*.38)*(1+layer*.15),w=span/(n-1)*.7,d=.95+rand()*.3;
          if(scenery==='dunes'){
            // Broad, grounded dune ridges have a quiet crest and a shaded lee.
            add(7,tone(layer?0xbc9489:0xc58d65,.14+layer*.23),x,floorY-.025,z,w*1.65,h*1.25,d*1.8,0,.14*j);
          }else if(scenery==='ridge'){
            // Overlap each eroded ledge with a broad foot. Tall round boulders
            // touching the ground at a single point read as suspended balloons.
            const height=h*1.26,fade=.21+layer*.24;
            add(5,tone(dark,fade),x,floorY+height*.46,z,w*1.18,height,d*1.12,0,j*.41);
            rock(tone(mid,fade),x,floorY+height*.9,z,w*.91,height*.21,d*.91,.04*(j%2?1:-1),j*.41);
            if(relief==='gorge'){
              add(5,tone(edge,fade),x,floorY+height*.61,z,w*1.29,height*.06,d*1.24,0,j*.41);
              if(ridgeSnow)rock(tone(0xe9f7fa,fade),x-.09,floorY+height*1.035,z,w*.75,height*.12,d*.77);
            }
            reliefLayers.push({layer,position:[x,floorY+height*.54,z],radius:[w*1.51,height*.63,d*1.44],depth,kind:'back'});
            continue;
          }else rock(tone(dark,.15+layer*.22),x,floorY+h,z,w,h,d,.04*(j%2?1:-1),.11*j);
          if(relief==='gorge'&&scenery!=='dunes'){
            rock(tone(mid,.1+layer*.2),x-.08,floorY+h*1.88,z+.12,w*.84,h*.12,d*.83);
            for(let seam=0;seam<2;seam++)rock(tone(edge,.15+layer*.2),x,floorY+h*(.65+seam*.69),z+.13,w*.96,.035+layer*.012,d*.91,.015*(j%2?1:-1));
          }
          reliefLayers.push({layer,position:[x,scenery==='dunes'?floorY+h*.625:floorY+h,z],radius:scenery==='dunes'?[w*1.65,h*.625,d*1.8]:[w,h,d],depth,kind:'back'});
        }
      }
      if(relief==='gorge')for(const side of [-1,1]){
        const u=(side>0?Math.max(...us):Math.min(...us))+side*(1.52*shot.scale+1.55),depth=Math.max(...ds)+.9,x=C*u+S*depth,z=-S*u+C*depth,h=.7;
        if(!blocks(x,z,.8,2*h)){
          if(scenery==='ridge'){
            add(5,tone(dark,.09),x,floorY+.43*h,z,.62,h,1.03);
            rock(edge,x,floorY+.96*h,z,.55,.14,.88);
          }else{
            rock(tone(dark,.02),x,floorY+h,z,.78,h,1.15,.06*side);rock(edge,x,floorY+h*1.94,z,.64,.055,.93);
          }
          reliefLayers.push({layer:-1,position:[x,floorY+h,z],radius:[.78,h,1.15],depth,kind:'flank'});
        }
      }
    }
    // Ground the elevated flanks with stems, struts or mooring posts.
    if(shot.layout==='duet')for(const [index,[x,y,z]] of slots.entries()){
      if(y-floorY<.4)continue;
      if(plan.mode==='timing'&&plan.token==='mote'&&index!==Math.floor(slots.length/2))continue;
      branch(dark,[x,floorY,z],[x,y,z],.087);
      add(2,mid,x,floorY+.072,z,.29,.146,.29);
      add(2,warm,x,y-.08,z,.19,.118,.19);
      if(scenery==='canopy')for(const k of [-1,1])
        oval(mid,x+.14*k,floorY+.38,z,.22,.088,.086,k*.48);
    }
    if(scenery==='clouds'&&['bench','arc'].includes(shot.layout)&&plan.mode==='queue'){
      const locations=[...slots,shot.hero],minX=Math.min(...locations.map(p=>p[0]))-.74,maxX=Math.max(...locations.map(p=>p[0]))+.74;
      const minZ=Math.min(...locations.map(p=>p[2]))-.69,maxZ=Math.max(...locations.map(p=>p[2]))+.69;
      const cx=(minX+maxX)/2,cz=(minZ+maxZ)/2,w=maxX-minX,d=maxZ-minZ;
      box(0x748c98,cx,floorY-.055,cz,w,.24,d);
      box(0xc6b28d,cx,floorY+.061,cz,w+.07,.035,d+.07);
      const planks=Math.ceil(w/.35);for(let j=0;j<planks;j++)box(0x9d8e77,minX+(j+.5)*w/planks,floorY+.081,cz,.014,.008,d);
      for(const side of [-1,1]){
       box(0x356673,cx+side*(w*.5-.04),floorY-.07,cz,.14,.24,d);
       for(const z of [minZ+.19,maxZ-.19]){add(2,0xd9c191,cx+side*(w*.5-.17),floorY+.09,z,.035,.025,.035);}
      }
      // Slung engine housings make the floating workstation's support legible.
      for(const x of [minX+.47,maxX-.47]){
       add(2,0x406675,x,floorY-.4,cz,.33,.58,.33);
       add(2,0xdaa465,x,floorY-.69,cz,.37,.045,.37);
       for(let k=0;k<3;k++)box(0x244852,x+(k-1)*.12,floorY-.41,cz+.3,.055,.27,.02);
      }
    }
    // The boundary is derived from the playable footprint, leaving all tap targets open.
    function clear(x,z,r=1.3){return slots.every(([sx,,sz])=>Math.hypot(sx-x,sz-z)>r)&&Math.hypot(x-shot.hero[0],z-shot.hero[2])>2;}
    for(let i=0;i<18;i++){
      const angle=i*Math.PI*2/18+(rand()-.5)*(scenery==='canopy'?.52:.13);
      let radius=limit*(.81+rand()*(scenery==='canopy'?.55:.25));
      const x=Math.cos(angle)*radius,z=Math.sin(angle)*radius;
      if(scenery==='dunes'&&Math.sin(angle)<-.25)continue;
      if(!clear(x,z,2.1))continue;
      const rear=z<0,h=rear?1.1+rand()*1.7:.4+rand()*.6;
      const envelope={canopy:[1.42,rear?4.6:1.95],lagoon:[.7,1.4],ridge:[1.55,h*1.45],dunes:[1.55,Math.max(1,h*1.45)],clouds:[1.66,.9],interior:[.56,1],cosmos:[.47,.85],coast:[.78,3.2]};
      if(blocks(x,z,...envelope[scenery]))continue;
      if(scenery==='ridge'&&rear&&Math.abs(x)<limit*.32)continue;
      if(dressing==='industrial'&&['canopy','ridge','dunes'].includes(scenery)){
       if(i%3||blocks(x,z,1.1,2.06)||S*x+C*z>0)continue;
       box(0x596c70,x,floorY+.12,z,1.4,.24,.74);
       for(const side of [-1,1])branch(0x9e744c,[x+side*.53,floorY+.18,z],[x+side*.53,floorY+1.9,z],.055);
       box(0x82613f,x,floorY+1.86,z,1.28,.12,.18);
       branch(0xd0b888,[x-.49,floorY+.32,z],[x+.49,floorY+1.72,z],.035);
       for(let n=0;n<2;n++){add(2,n?0x6e8982:0x9b7855,x+(n-.5)*.58,floorY+.48,z,.22,.62,.22);add(2,0xd8c095,x+(n-.5)*.58,floorY+.8,z,.23,.035,.23);}
      }else if(scenery==='ridge'||scenery==='dunes'){
        const color=scenery==='ridge'?dark:i%2?warm:mid;
        if(scenery==='dunes'){
          if(i%3)continue;
          rock(color,x,floorY+.04,z,.35+rand()*.23,.12+rand()*.08,.28+rand()*.18,rand()*.08,rand()*3);
        }else rock(color,x,floorY+h*.38,z,.9+rand()*.6,h,.8+rand()*.7,rand()*.16,rand()*3);
        if(ridgeSnow&&rear){
          rock(0xe5f3f5,x-.12,floorY+h*1.08,z,.79,h*.25,.72);
          rock(0xa9cbd6,x+.2,floorY+h*.6,z+.45,.33,h*.24,.19,.22);
        }
        if(scenery==='dunes'&&i%4===0){
          branch(0x55877d,[x,floorY,z],[x,floorY+.9,z],.095);
          branch(0x55877d,[x,floorY+.4,z],[x+.34,floorY+.64,z],.075);
        }
      }else if(scenery==='canopy'){
        if(rear||i%4===0){
          const height=rear?2.7+rand()*1.9:1.2;
          branch(0x6a5440,[x,floorY,z],[x+.12,floorY+height,z],.14);
          for(let n=0;n<3;n++){
            const dx=(n-1)*.48;
            branch(0x6a5440,[x,floorY+height*.6,z],[x+dx,floorY+height*.88,z],.08);
            const top=floorY+height+(n===1?.31:0)+(rand()-.5)*.35;
            const leafTone=new T.Color(n===1?0x72965b:mid).lerp(air,rear?.17:.015).getHex();
            cloud(leafTone,x+dx,top,z,.96,.36,.73,rand()*.23,rand()*.5);
            cloud(new T.Color(n===1?0xabc77d:0x6c9a68).lerp(air,rear?.18:0).getHex(),x+dx-.17,top+.2,z+.13,.62,.17,.49,-.1,rand());
            oval(leafTone,x+dx+.06,top-.21,z+.33,.54,.19,.41);
            if(n!==1&&i%3===0)oval(0xf3803d,x+dx,top-.34,z+.62,.105,.108,.105);
          }
          for(let n=0;n<7;n++)oval(n%2?dark:mid,x+rand()-.5,floorY+.15+rand()*.13,z+rand()-.5,.13,.2,.13,rand()-.5);
        }
      }else if(scenery==='lagoon'){
        for(let n=-2;n<=2;n++){
          const tip=[x+n*.22,floorY+.5+rand()*.75,z+.1];
          branch(n%2?mid:warm,[x,floorY,z],tip,.06);
          oval(n%2?mid:warm,...tip,.13,.11,.13);
        }
        rock(dark,x,floorY+.05,z,.45,.22,.4);
      }else if(scenery==='clouds'){
        // Unequal continuous cumulus masses leave open sky between them.
        if(i%3===1)continue;
        const w=1.15+rand()*.52;
        cloud(i%2?0xf5ede0:0xd3e0e8,x,floorY+.15,z,w,.45+rand()*.2,.76+rand()*.24,rand()*.08,rand()*.6);
        if(rear&&i%2)cloud(0xe5e7e0,x+.75,floorY+.12,z-.38,.74,.31,.54,.05);
        oval(0xc2d3de,x-.1,floorY+.03,z+.1,1.18,.045,.65);
      }else if(scenery==='cosmos'){
        add(2,mid,x,floorY+.08,z,.4,.16,.4);
        add(2,warm,x,floorY+.18,z,.3,.04,.3);
        branch(mid,[x,floorY+.2,z],[x,floorY+.6,z],.055);
        oval(0xe1d8ae,x,floorY+.68,z,.13,.13,.13);
      }else if(scenery==='interior'){
        if(!rear||i%3)continue;
        box(dark,x,floorY+.4,z,.64,.8,.64);
        box(warm,x,floorY+.85,z,.75,.1,.73);
        for(let n=0;n<3;n++)box(mid,x,floorY+.2+n*.2,z+.33,.52,.13,.03);
      }else if(scenery==='coast'){
        continue;
      }
    }
    if(scenery==='coast'){
      const side=(plan.seed??17)%2?1:-1;
      let lighthouse;
      const canvas=kit.renderer?.domElement;
      const aspect=canvas?.clientWidth&&canvas?.clientHeight?canvas.clientWidth/canvas.clientHeight:shot.portrait?390/844:1100/720;
      const frame=frameShot(shot,plan,aspect),halfHeight=frame.width/(2*aspect);
      const centerU=frame.aim[0]*C-frame.aim[2]*S;
      const centerV=frame.aim[1]*Math.cos(e)-(frame.aim[0]*S+frame.aim[2]*C)*Math.sin(e);
      for(const scale of [.7,.6,.5])for(const flank of [side,-side]){
        if(lighthouse)break;
        const u=centerU+flank*frame.width*.34;
        const groundV=centerV+halfHeight*.64-3.6*scale*Math.cos(e);
        const depth=(floorY*Math.cos(e)-groundV)/Math.sin(e);
        const x=C*u+S*depth,z=-S*u+C*depth;
        if(blocks(x,z,1.4*scale,3.7*scale))continue;
        lighthouse=[x,z,scale];
      }
      if(lighthouse){
        landmarkCount=1;
        const [x,z,scale]=lighthouse,starts=sets.map(items=>items.length);
        rock(dark,x,floorY+.16,z,1.35,.68,1.02,.07);
        rock(0x7d9090,x-.4,floorY+.26,z+.34,.9,.5,.62,-.15);
        oval(sand,x,floorY+.41,z,.83,.075,.62);
        for(let n=0;n<5;n++)add(2,n%2?0xe1d7bb:0xc47955,x,floorY+.65+n*.41,z,.34-n*.021,.42,.34-n*.021);
        add(2,dark,x,floorY+2.61,z,.4,.15,.4);
        add(2,0xffd78d,x,floorY+2.91,z,.25,.47,.25);
        for(const dx of [-.25,.25])branch(dark,[x+dx,floorY+2.68,z],[x+dx,floorY+3.13,z],.025);
        add(3,dark,x,floorY+3.39,z,.43,.41,.43);
        const light=sets[2].findLast?.(([,color])=>color.getHex()===0xffd78d);if(light)light[1].multiplyScalar(2.6);
        const shrink=new T.Matrix4().makeTranslation(x,floorY,z).multiply(new T.Matrix4().makeScale(scale,scale,scale)).multiply(new T.Matrix4().makeTranslation(-x,-floorY,-z));
        sets.forEach((items,g)=>{for(const [matrix]of items.slice(starts[g]))matrix.premultiply(shrink);});
      }
      for(let i=0;i<4;i++){
        const x=(i-1.5)*limit*.78,z=-limit*(.8+.18*(i%2));
        if(blocks(x,z,.75,1.6)||lighthouse&&Math.hypot(x-lighthouse[0],z-lighthouse[1])<2.8)continue;
        oval(dark,x,floorY+.16,z,.61,.18,.25);
        oval(warm,x,floorY+.21,z,.54,.075,.23);
        branch(0xd1b88c,[x,floorY+.23,z],[x,floorY+1.51,z],.028);
        add(3,i%2?0xe2d7bb:0xb6c9c0,x+.17,floorY+.91,z,.32,1.02,.045,0,0);
        for(const side of [-1,1])oval(0x837a68,x,floorY+.26,z+side*.19,.52,.035,.028);
        box(0x6e5140,x-.15,floorY+.27,z,.12,.1,.34);
      }
      // One winding shore behind the working pier rather than a row of sandbars.
      for(let i=0;i<6;i++){
        const x=(i-2.5)*2.7,z=-limit-1.05+.37*Math.sin(i*.9);
        if(blocks(x,z,1.9,.55))continue;
        rock(dark,x,floorY+.05,z,2.1,.42,1.32,0,i*.12);
        oval(sand,x,floorY+.29,z,1.85,.08,.95);
        oval(0x4e8e91,x,floorY+.02,z+1.12,1.7,.015,.08);
      }
    }
    // Ground-level fragments add scale without filling the player's paths.
    if(['canopy','ridge','dunes'].includes(scenery))for(let i=0;i<Math.ceil(30*richness);i++){
      const x=(rand()-.5)*limit*2,z=(rand()-.5)*limit*2;
      if(!clear(x,z,.88))continue;
      if(scenery==='canopy'){
        oval(i%3?0x568246:warm,x,floorY+.035,z,.045+rand()*.06,.018,.09,rand()*.2,rand()*6.28);
        if(i%7===0&&!blocks(x,z,.12,.39)){
          for(let n=-1;n<=1;n++)branch(mid,[x,floorY,z],[x+n*.08,floorY+.18+rand()*.2,z+.09],.014);
        }
        if(i%13===0&&!blocks(x,z,.14,.32)){
          branch(0xd9d0a2,[x,floorY,z],[x,floorY+.23,z],.024);
          oval(0xd67f57,x,floorY+.24,z,.14,.065,.13);
        }
      }else if(i%3===0){
        const r=.13+rand()*.13;
        rock(scenery==='ridge'?0x7f969f:mid,x,floorY+.035,z,r,.06,r*.75,0,rand()*6);
        oval(scenery==='ridge'?0xe6f0ed:sand,x-.02,floorY+.083,z,r*.92,.025,r*.7);
      }
    }
    if(scenery==='canopy'){
      // Camera-relative, continuous silhouettes recede in colour and scale.
      // Their top edges leave a quiet gap above the active clearing.
      const view=frameShot(shot,plan,shot.portrait?390/844:1100/720);
      const centerU=view.aim[0]*C-view.aim[2]*S;
      const rearDepth=Math.min(...[...slots,shot.hero].map(([x,,z])=>S*x+C*z))-5.5;
      const positions=[],indices=[],colors=[];
      for(let layer=2;layer>=0;layer--){
        const hue=new T.Color([0x416653,0x617d78,0x879a9a][layer]).lerp(air,.15+layer*.18).getHex();
        const depth=rearDepth-layer*4.7,base=positions.length/3;
        const color=new T.Color(hue);
        for(let j=0;j<=64;j++){
          const u=centerU+(j/64-.5)*view.width*2.4;
          const h=2.1+layer*.5+.61*Math.sin(j*.37+layer*1.7)+.37*Math.cos(j*.87)+rand()*.12;
          const x=C*u+S*depth,z=-S*u+C*depth;
          positions.push(x,floorY-.06,z,x,floorY+h,z);
          colors.push(color.r,color.g,color.b,color.r,color.g,color.b);
          if(j){const k=base+j*2;indices.push(k-2,k,k+1,k+1,k-1,k-2);}
        }
      }
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();
      canopyBackdrop=g;
      // A hollow fallen log with bracket fungi anchors the edge of the clearing.
      const lx=shot.portrait?-limit*.64:limit*.66,lz=-limit*.58;
      if(clear(lx,lz,1.3)&&!blocks(lx,lz,1.1,.82)){
        branch(0x76503a,[lx-.87,floorY+.28,lz],[lx+.9,floorY+.28,lz+.17],.31);
        oval(0xc4935c,lx-.91,floorY+.29,lz,.035,.27,.27);
        oval(0x3d4631,lx-.94,floorY+.3,lz,.038,.19,.19);
        for(let n=0;n<4;n++)oval(n%2?0xc66a45:0xdfb47b,lx-.4+n*.26,floorY+.51,lz+.07,.16,.047,.14);
      }
      for(let i=0;i<3;i++){
        const x=(i-1)*limit*.65,z=-limit*.77;
        if(!clear(x,z,1.4))continue;
        rock(dark,x,floorY+.08,z,.51,.22,.38);
        for(let j=-1;j<=1;j++){
          branch(0xd9c7a2,[x+j*.2,floorY+.15,z],[x+j*.2,floorY+.46+j*.06,z],.026);
          oval(j?0xcf8765:0xf1b764,x+j*.2,floorY+.47+j*.06,z,.16,.07,.14);
        }
      }
    }
    if(detail!=='sparse'&&['canopy','ridge','dunes','clouds'].includes(scenery)){
      const side=(plan.seed??17)%2?1:-1,x=side*limit*.68,z=-limit*.52;
      if(clear(x,z,1.3)&&!blocks(x,z,1.1,.72)){
       if(scenery==='clouds'){
        // A compact mooring reel and loose mail tags mark a maintained sky stop.
        box(0x4f7280,x,floorY+.14,z,.78,.28,.54);
        for(const dx of [-.29,.29])add(2,0xdbb878,x+dx,floorY+.34,z,.18,.09,.18);
        branch(0x6c5644,[x-.28,floorY+.37,z],[x+.28,floorY+.37,z],.085);
        for(let n=0;n<3;n++)box(0xf0d5a6,x-.23+n*.21,floorY+.298,z+.34,.17,.017,.23,0,n*.12);
       }else{
        // Wayfinding bundles and fallen markers establish a trail without a sign panel.
        for(let n=0;n<3;n++){const a=(n-1)*.29;rock(n%2?warm:mid,x+a,floorY+.05+n*.055,z,.21,.09,.16);}
        branch(0x7a6449,[x+.32,floorY+.04,z-.08],[x+.32,floorY+.66,z-.08],.022);
        for(const k of [-1,1])box(scenery==='canopy'?0xdb9d5b:0xd6bf8b,x+.32+k*.11,floorY+.5,z-.08,.22,.085,.018,k*.12);
        for(let n=0;n<4;n++)oval(scenery==='canopy'?0xa78e4d:mid,x-.6+n*.13,floorY+.014,z+.37+n*.04,.045,.012,.075,0,n*.5);
       }
      }
    }
    if(['ridge','dunes','coast'].includes(scenery)&&detail!=='sparse'){
      const clusterCount=Math.ceil(8*richness);
      for(let i=0;i<clusterCount;i++){
        const side=i%2?1:-1,x=side*limit*(.58+rand()*.34),z=-limit*.7+rand()*limit*1.15;
        if(!clear(x,z,1.5)||blocks(x,z,.65,.65))continue;
        if(scenery==='coast'){
          if(i%3!==0)continue;
          const y=floorY+.27;
          rock(dark,x,floorY+.03,z,.74,.24,.5);
          oval(sand,x,floorY+.19,z,.64,.04,.42);
          for(let stem=0;stem<5;stem++){
            const dx=(stem-2)*.075,h=.19+rand()*.21;
            branch(stem%2?0x8b9d68:0xb8b981,[x+dx,y,z],[x+dx+.08,y+h,z+.05],.014);
          }
        }else{
          const snow=ridgeSnow;
          oval(snow?0xeaf2f1:sand,x,floorY+.025,z,.48,.035,.34);
          for(let j=0;j<4;j++){
            const dx=(j-1.5)*.13,h=.19+rand()*.25;
            branch(snow?0x638779:scenery==='ridge'&&climate==='temperate'?0x4d795a:0x8c8960,[x+dx,floorY+.03,z],[x+dx*.7,floorY+h,z-.03],.018);
            if(snow)for(const k of [-1,1])oval(0x769b86,x+dx+k*.055,floorY+h*.62,z,.075,.032,.07,k*.35);
            else if(scenery==='ridge'&&climate==='temperate'){for(const side of [-1,1])oval(0x7eaa6c,x+dx+side*.06,floorY+h*.7,z-.02,.11,.035,.07,side*.4);}
            else oval(0xc49a61,x+dx*.7,floorY+h,z-.03,.035,.055,.035);
          }
          if(snow&&i%3===0){
            rock(0x748a96,x+.35,floorY+.13,z-.15,.34,.2,.24);
            oval(0xeaf2f1,x+.32,floorY+.29,z-.15,.29,.045,.22);
          }
        }
      }
    }
    if(scenery==='ridge'){
      for(let layer=0;layer<3;layer++)for(let j=0;j<8;j++){
        const x=(j-3.5)*4.5+(rand()-.5)*2,z=-limit-4-layer*5,h=1.9+rand()*2.3+layer*.4;
        if(ridgeSnow){
         add(3,layer===2?0xadd8df:layer===1?0x8cbbca:0x6998ad,x,floorY+h*.45,z,2.2+rand(),h,2.1,0,rand());
         add(3,0xe0f0ed,x,floorY+h*.88,z,.7+rand()*.3,h*.22,.67);
        }else if(ridgeDry){
         const w=1.45+rand()*.5;
         add(5,layer===2?0xd8b797:layer===1?0xbb957a:mid,x,floorY+h*.45,z,w,h,w);
         for(let band=0;band<3;band++)add(5,band%2?0xc29271:0xa3745c,x,floorY+h*(.2+band*.21),z,w*(.92-band*.04),h*.025,w*(.92-band*.04));
        }else{
         rock(layer===2?0xb5cfc2:layer===1?0x8aa99c:dark,x,floorY+h*.4,z,2.2+rand(),h*.85,2.1);
         oval(layer===2?0xaac8b4:0x638c6c,x,floorY+h*.67,z,1.4,.45,1.25);
        }
      }
      // A cairn and an old wayfinding stake give the ascent a destination.
      const end=slots.at(-1);
      if(end){
        const [x,y,z]=end,px=x+(shot.portrait?-1.1:1.15);
        for(let j=0;j<3;j++)rock(j%2?dark:warm,px,y-.02+j*.12,z-.32,.22-j*.04,.09,.19-j*.03);
        branch(0x817d66,[px,y,z-.32],[px,y+.77,z-.32],.026);
        box(0xe1c48d,px+.13,y+.63,z-.32,.31,.16,.035,.08);
      }
    }
    if(dressing==='quiet'&&['canopy','ridge','dunes','coast'].includes(scenery)){
     const x=-limit*.65,z=-limit*.5;
     if(clear(x,z,1.3)&&!blocks(x,z,1.1,.75)){
      for(const dx of [-.61,.61])box(0x697c75,x+dx,floorY+.19,z,.23,.38,.5);
      box(0xa1afa0,x,floorY+.42,z,1.62,.13,.57);
      box(0xc9c7a3,x+.42,floorY+.51,z,.39,.025,.28,0,.14);
      branch(0x727e6d,[x-.65,floorY+.45,z-.2],[x-.65,floorY+.72,z-.2],.018);
     }
    }
    if(dressing==='festive'&&scenery!=='interior'){
     for(const side of [-1,1]){
      const x=side*limit*.73,z=-limit*.62;
      if(blocks(x,z,.65,2.1))continue;
      box(0x795d45,x,floorY+.1,z,.52,.2,.48);
      branch(0xab875b,[x,floorY+.2,z],[x,floorY+1.95,z],.045);
      branch(0xab875b,[x-.39,floorY+1.88,z],[x+.39,floorY+1.88,z],.035);
      for(const k of [-1,1]){
       lantern(k<0?0xd7a664:0xb76a67,x+k*.32,floorY+1.57,z,.18,.4);
       add(2,0xf1d39a,x+k*.32,floorY+1.8,z,.19,.045,.19);
       branch(0xd5b776,[x+k*.32,floorY+1.36,z],[x+k*.32,floorY+1.15,z],.008);
      }
     }
    }
    if(scenery==='interior'){
      // Back corner and overhead beams give a bench a room rather than a stage backdrop.
      box(dressing==='botanical'?0xc8d1b5:dressing==='quiet'?0xb8b9a4:dressing==='festive'?0xc9977e:0xb99369,0,2.1,-limit-1,limit*3,7,.16);
      const wallSide=shot.yaw>0?-1:1;
      box(0xc4a17c,wallSide*(limit+1),1.3,-limit*.65,.16,5.4,limit*1.05);
      box(dark,0,floorY+.1,-limit-.88,limit*3,.2,.12);
      box(dark,wallSide*(limit+.88),floorY+.1,-limit*.65,.12,.2,limit*1.05);
      // An off-axis daylight bay balances one tool shelf, with quiet space
      // behind the character and heading instead of a repeated bottle wall.
      const wx=wallSide*limit*.62,wz=-limit-.78,wy=floorY+2.4;
      box(0xb9d4cd,wx,wy,wz,2.75,1.9,.05);
      for(const dx of [-1.45,0,1.45])box(0x725b48,wx+dx,wy,wz+.06,.09,2.12,.11);
      for(const dy of [-1.05,0,1.05])box(0x725b48,wx,wy+dy,wz+.06,2.98,.09,.11);
      box(0xc59f6b,wx,wy-1.11,wz+.21,3.2,.11,.47);
      for(const x of [-limit*.9,limit*.9])box(0x96734f,x,1.2,-limit-.8,.14,4.9,.16);
      const sx=-wx*.85;
      for(const [j,sy]of [floorY+1.5,floorY+2.32].entries()){
       box(0x92704e,sx,sy,-limit-.63,2.05,.1,.5);
       if(j===0){
        box(0x607d7a,sx-.55,sy+.19,-limit-.65,.43,.29,.34);
        box(0xb89c6f,sx+.03,sy+.19,-limit-.65,.46,.29,.34);
        add(2,0xa5bda0,sx+.62,sy+.22,-limit-.65,.13,.35,.13);
       }else{
        for(let n=0;n<3;n++)box(n===1?0xc58c63:0x778b83,sx-.48+n*.19,sy+.24,-limit-.64,.13,.4+n*.05,.3,0,n*.09);
        add(2,0x5e7577,sx+.53,sy+.18,-limit-.63,.22,.24,.22);
       }
      }
      box(warm,wallSide*(limit+.8),3.9,-limit*.65,.2,.2,limit*1.05);
      if(dressing==='industrial'){
      // A real repair bench, tool board and articulated lamp behind the work area.
      const bx=wallSide*limit*.36,bz=Math.min(shot.hero[2],...slots.map(v=>v[2]))-2.4;
      box(dark,bx,floorY+.83,bz,3.8,.18,1.04);
      box(warm,bx,floorY+.96,bz,3.94,.12,1.1);
      for(const dx of [-1.55,1.55])for(const dz of [-.35,.35])box(dark,bx+dx,floorY+.42,bz+dz,.11,.84,.11);
      box(0x5a6d63,bx,floorY+1.83,bz-.52,3.6,1.44,.09);
      for(let j=0;j<7;j++){
        const x=bx-1.45+j*.48;
        branch(j%2?warm:0xd0d7bd,[x,floorY+1.4,bz-.43],[x+(j%2?.13:0),floorY+1.94,bz-.43],.035);
        if(j%2){oval(warm,x+.13,floorY+1.96,bz-.43,.09,.065,.035);}
        else{
          branch(0xd0d7bd,[x,floorY+1.94,bz-.43],[x-.1,floorY+2.08,bz-.43],.033);
          branch(0xd0d7bd,[x,floorY+1.94,bz-.43],[x+.1,floorY+2.08,bz-.43],.033);
        }
      }
      for(let j=0;j<3;j++){
        add(2,j%2?mid:0xb67b45,bx-.5+j*.47,floorY+1.16,bz,.14,.34,.14);
        add(2,0xffebba,bx-.5+j*.47,floorY+1.34,bz,.17,.035,.17);
      }
      const lx=bx-1.28;
      add(2,dark,lx,floorY+1.03,bz,.26,.05,.26);
      branch(mid,[lx,floorY+1.06,bz],[lx+.12,floorY+1.87,bz],.035);
      branch(mid,[lx+.12,floorY+1.87,bz],[lx+.52,floorY+2.1,bz],.035);
      add(3,warm,lx+.56,floorY+2.02,bz,.23,.29,.23,-.3);
      for(let j=0;j<6;j++)box(dark,bx+2.2+j*.08,floorY+.013,bz+.76,.1,.016,.48,0,.12);
      box(0x846b4d,bx+2.4,floorY+.026,bz+1.14,.88,.025,.56,0,.14);
      }else{
       const bx=wallSide*limit*.36,bz=Math.min(shot.hero[2],...slots.map(v=>v[2]))-2.4;
       if(dressing==='botanical'){
        // A propagation bench has soil trays, distinct leaves, trellis and hanging pots.
        box(0x665f48,bx,floorY+.72,bz,3.65,.16,1.02);
        for(const dx of [-1.4,1.4])for(const dz of [-.3,.3])box(0x6e7359,bx+dx,floorY+.34,bz+dz,.11,.68,.11);
        for(let n=0;n<4;n++){
         const x=bx-1.28+n*.85,h=.43+(n%3)*.11;
         add(2,n%2?0xaf7953:0x8d9a72,x,floorY+.94,bz,.27,.29,.27);
         add(2,0x655442,x,floorY+1.095,bz,.24,.025,.24);
         branch(0x466847,[x,floorY+1.08,bz],[x+.07,floorY+1.08+h,bz],.025);
         for(const k of [-1,1])for(let j=0;j<2;j++)oval(j%2?0x6f9d5a:0x9ab76e,x+k*.15,floorY+1.16+j*.16,bz+.04,.22,.045,.11,k*.42);
        }
        for(const dx of [-1.63,1.63])branch(0x748b70,[bx+dx,floorY+.72,bz-.39],[bx+dx,floorY+2.1,bz-.39],.025);
        for(let j=0;j<4;j++)branch(0x748b70,[bx-1.63,floorY+.95+j*.32,bz-.39],[bx+1.63,floorY+.95+j*.32,bz-.39],.018);
       }else if(dressing==='festive'){
        box(0x875a4b,bx,floorY+.67,bz,3.8,.14,.9);
        box(0xb96b65,bx,floorY+.76,bz,3.95,.045,1.0);
        for(const side of [-1,1])box(0xf0c985,bx+side*1.83,floorY+.46,bz,.11,.55,1.0);
        for(let n=0;n<4;n++){const x=bx-1.28+n*.85;add(2,n%2?0xd2b47c:0x8d9a8f,x,floorY+.86,bz,.21,.16,.21);oval(n%2?0xe4aa72:0xc78765,x,floorY+1.01,bz,.17,.08,.17);}
        for(const side of [-1,1]){
         branch(0x8d6b4a,[bx+side*1.7,floorY+.77,bz-.28],[bx+side*1.7,floorY+2.1,bz-.28],.026);
         lantern(side<0?0xcf855f:0xd3b77b,bx+side*1.7,floorY+1.72,bz-.28,.2,.42);
         add(2,0xf1cd83,bx+side*1.7,floorY+1.96,bz-.28,.21,.045,.21);
        }
       }else{
        // A reading alcove uses an angled cushion, loose books and a low lectern.
        box(0x736251,bx,floorY+.32,bz,3.7,.56,.94);
        box(0x8caaa0,bx,floorY+.66,bz,3.5,.15,.87);
        for(const dx of [-1.25,1.25]){box(0xc9b58b,bx+dx,floorY+.87,bz-.23,.62,.43,.15);}
        box(0x917451,bx-1.15,floorY+.83,bz+.13,.6,.05,.41,0,.2);
        for(let j=0;j<4;j++)box(j%2?0x5e8080:0xc7a77d,bx+.52+j*.17,floorY+.85,bz-.03,.12,.36+j*.025,.29,0,(j-2)*.06);
        box(0xe7d3ac,bx-.18,floorY+.78,bz+.2,.58,.035,.39,0,-.15);
       }
      }
      box(warm,0,4.7,-limit-.8,limit*2.6,.2,.2);
    }
    if(space){
      const r=Math.max(3.45,...slots.map(([x,,z])=>Math.hypot(x,z)))+.54;
      add(2,0x314b67,0,floorY-.04,0,r,.12,r);
      function ring(radius,color){
        for(let j=0;j<80;j++){
          const a=j*Math.PI/40;
          box(color,Math.sin(a)*radius,-1.647,Math.cos(a)*radius,.022,.012,radius*.086,0,a);
        }
      }
      ring(r*.96,warm);ring(r*.86,mid);ring(r*.49,mid);
      for(let i=0;i<slots.length;i++){
        const [x,,z]=slots[i];
        branch(0xc2ae72,[x*.28,-1.642,z*.28],[x*.83,-1.642,z*.83],.014);
        for(const sign of [-1,1]){
          const dx=-z*.035*sign,dz=x*.035*sign;
          branch(0x63799b,[x*.46+dx,-1.643,z*.46+dz],[x*.72+dx,-1.643,z*.72+dz],.009);
        }
      }
      for(let i=0;i<90;i++){
        const x=(rand()-.5)*25,z=-6-rand()*10,y=rand()*11-2;
        oval(i%5?0xdbe3da:0xc7a3ea,x,y,z,.012+rand()*.025,.012+rand()*.025,.012+rand()*.025);
      }
      const ca=kit.renderer?.domElement,aspect=ca?.clientWidth&&ca?.clientHeight?ca.clientWidth/ca.clientHeight:shot.portrait?390/844:1100/720;
      const framing=frameShot(shot,plan,aspect),half=framing.width/(2*aspect);
      const fu=framing.aim[0]*C-framing.aim[2]*S,fv=framing.aim[1]*Math.cos(e)-(framing.aim[0]*S+framing.aim[2]*C)*Math.sin(e);
      for(const side of [1,-1]){
       const u=fu+side*framing.width*.38,y=floorY+.94,v=fv+half*.5;
       const depth=(y*Math.cos(e)-v)/Math.sin(e),px=C*u+S*depth,pz=-S*u+C*depth;
       if(blocks(px,pz,1.25,1.88))continue;
       oval(0x59648b,px,y,pz,.78,.78,.78);
       const orbitalRing=new T.Mesh(new T.RingGeometry(.97,1.21,64),material(0xa899b2,.7));
       orbitalRing.material.side=T.DoubleSide;orbitalRing.position.set(px,y-.06,pz);orbitalRing.rotation.set(-1.25,.18,-.24);orbitalRing.name='terrain.orbital-ring';root.add(orbitalRing);
       for(let n=0;n<3;n++)oval(n%2?0xc9b891:0x8e9dba,px-side*(1.03+n*.2),y-.4+n*.17,pz+.2,.045+n*.02,.045+n*.02,.045+n*.02);
       break;
      }
      // Constellation arcs on the floor remain visible to a high camera.
      for(let j=0;j<36;j++){
        const a=j*Math.PI/18,r=limit*.85;
        box(j%3?mid:warm,Math.sin(a)*r,-1.694,Math.cos(a)*r,.035,.02,j%3?.11:.2,0,-a);
      }
    }
    for(const [g,items] of sets.entries())if(items.length||g===6&&canopyBackdrop){
      if(g===6&&canopyBackdrop){
        // The skyline and all canopy crowns share one real draw call.
        const parts=[canopyBackdrop.toNonIndexed()],template=geo[g].toNonIndexed();
        canopyBackdrop.dispose();
        for(const [matrix,color]of items){
          const part=template.clone().applyMatrix4(matrix),colors=new Float32Array(part.attributes.position.count*3);
          for(let i=0;i<colors.length;i+=3){colors[i]=color.r;colors[i+1]=color.g;colors[i+2]=color.b;}
          part.setAttribute('color',new T.BufferAttribute(colors,3));parts.push(part);
        }
        template.dispose();
        const length=parts.reduce((n,p)=>n+p.attributes.position.array.length,0),merged=new T.BufferGeometry();
        for(const attr of ['position','normal','color']){
          const values=new Float32Array(length);let offset=0;
          for(const p of parts){values.set(p.attributes[attr].array,offset);offset+=p.attributes[attr].array.length;}
          merged.setAttribute(attr,new T.BufferAttribute(values,3));
        }
        for(const p of parts)p.dispose();merged.computeBoundingSphere();
        const paint=forestPaint??=resource(new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.84}));
        const mesh=new T.InstancedMesh(merged,paint,1);mesh.setMatrixAt(0,new T.Matrix4());mesh.name='terrain.6';mesh.userData.transientGeometry=true;
        mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);batches.push(mesh);continue;
      }
      const mesh=new T.InstancedMesh(geo[g],material(0xffffff,scenery==='interior'?.55:.84),items.length);
      mesh.name='terrain.'+g;
      items.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)});
      mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);batches.push(mesh);
    }
    if(lamps.length){
      const paint=lanternPaint??=resource(new T.MeshStandardMaterial({color:0xffd89c,emissive:0xffbc6c,emissiveIntensity:1.1,roughness:.47}));
      const glow=new T.InstancedMesh(geo[2],paint,lamps.length);glow.name='dressing-lanterns';lamps.forEach((m,i)=>glow.setMatrixAt(i,m));root.add(glow);batches.push(glow);
    }
    root.userData={scenery,detail,dressing,...(reliefScene?{relief,reliefLayers}:{}),...(scenery==='ridge'?{climate}:{}),layout:shot.layout,supports:supports?slots.map(p=>p.slice()):[],decks,lighthouses:landmarkCount,count:slots.length};
  }
  rebuild(initial);
  return {root,reflow:rebuild,tick(t){if(Number.isFinite(t))clock.value=t;},dispose(){
    if(finished)return;finished=true;root.removeFromParent();
    for(const mesh of batches){mesh.dispose?.();if(mesh.userData.transientGeometry)mesh.geometry.dispose();}
    for(const o of root.children)if(!o.isInstancedMesh)o.geometry?.dispose();
    for(const resource of owned)resource.dispose();
    if(ground)ground.visible=saved.visible;scene.background=saved.background;scene.fog=saved.fog;
  }};
}
