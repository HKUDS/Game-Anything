// Original geometry only. Work in full sizes, +Y up, +Z towards the player.
// The game owns the rules. Nothing is drawn until the author calls a builder.
export function direct(T,art){
  const {scene,finish,joint,oval,link,seam,panel,solid,batch}=art;
  const {PI,sin,cos,sqrt}=Math;
  const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
  const shapes=new Map(),animations=[];
  let frameWidth=0;
  const flat=color=>new T.MeshBasicMaterial({color});
  const mix=(a,b,t)=>new T.Color(a).lerp(new T.Color(b),t).getHex();
  const sphere=(p,m,at,r)=>oval(p,m,at,[r,r,r]);
  // Taper contracts the top; bend curls the tip forward. The fitted bounds
  // still agree with the sizes used for contact points.
  function bud(p,m,at,size,angles=[0,0,0],taper=.6,bend=.2){
    const key=taper+'/'+bend;
    if(!shapes.has(key)){
      const geo=new T.SphereGeometry(1,20,16),v=geo.attributes.position;
      for(let i=0;i<v.count;i++){
        const y=v.getY(i),s=1-clamp(taper,-.93,.93)*y;
        v.setXYZ(i,v.getX(i)*s,y,v.getZ(i)*s+bend*(1+y)**2);
      }
      geo.computeVertexNormals();
      shapes.set(key,geo);
    }
    return solid(p,shapes.get(key),m,at,size,angles);
  }

  // A continuous floor, far silhouettes, two clusters that frame the action
  // and sparse highlights. Keep the central six units free for the game.
  function land({sky=0x90dbed,ground=0x89bf72,leaf=0x22786e,bloom=0xff8960,
                 growth='canopy',water=false,seed=17}={}){
    if(!['canopy','spire','fan','none'].includes(growth))throw Error('growth: canopy, spire, fan or none');
    api.yaw=.09;
    let n=seed|0;
    const rand=()=>((n=Math.imul(n,1664525)+1013904223|0)>>>0)/4294967296;
    const root=joint(scene,[0,-1.64,0]),bed=joint(root,[0,0,0]);
    const air=new T.Color(sky),haze=mix(sky,0xffe6c2,.3);
    scene.background=air;scene.fog=new T.Fog(haze,16.2,25.4);
    // Orthographic ground reaches the top edge. Wash its distant end into the
    // horizon, with a soft sky gradient and light shafts above the silhouettes.
    const daylight=new T.ShaderMaterial({depthWrite:false,depthTest:true,transparent:true,
      uniforms:{skyTint:{value:air},glow:{value:new T.Color(mix(sky,0xffebad,.55))}},
      vertexShader:'varying vec2 p;void main(){p=uv;gl_Position=vec4(position.xy,.04,1.);}',
      fragmentShader:`varying vec2 p;
        uniform vec3 skyTint;uniform vec3 glow;
        void main(){
          float wave=p.x*29.-p.y*10.;
          float beam=.08*sin(wave)+.04*cos(wave*2.25)+.024*sin(wave*4.7);
          float sun=1.-smoothstep(0.,.46,length((p-vec2(.29,.99))*vec2(1.,.74)));
          vec3 col=mix(glow,skyTint,smoothstep(.69,1.,p.y))+vec3(1.,.85,.56)*sun*(.41+beam);
          gl_FragColor=vec4(col,smoothstep(.575,.95,p.y)*(.83+.17*sun));
          #include <colorspace_fragment>
        }`});
    const airLight=new T.Mesh(new T.PlaneGeometry(2,2),daylight);
    airLight.frustumCulled=false;airLight.renderOrder=100;airLight.raycast=()=>{};
    root.add(airLight);
    const tone=(c,r=.75)=>finish(c,r);
    const dark=tone(leaf),pale=tone(mix(leaf,ground,.5)),mint=tone(mix(leaf,0xfff4b4,.42));
    const flower=tone(bloom),tip=tone(mix(bloom,0xfff6c8,.53)),sun=tone(0xffc145);
    const stone=tone(mix(leaf,0x474268,.25)),bark=tone(mix(leaf,0x582335,.62));
    const clock={value:0};
    // Pigment on the receiving surface, including the sun shadow; no texture.
    const mat=new T.MeshStandardMaterial({color:ground,roughness:water?.32:.91});
    mat.onBeforeCompile=s=>{
      s.uniforms.flow=clock;
      s.uniforms.distant={value:new T.Color(haze)};
      s.vertexShader='varying vec3 landP;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nlandP=(modelMatrix*vec4(position,1.)).xyz;');
      s.fragmentShader='uniform float flow;uniform vec3 distant;varying vec3 landP;\n'+s.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 q=landP.xz*vec2(1.8,3.6);
        q+=.6*sin(q.yx+flow*.5);
        float v=.45*sin(q.x*.8+q.y)+.45*cos(q.y*1.2-flow*.4)+.2*sin(q.y*.7-q.x);
        diffuseColor.rgb*=.96+v*.086;
        ${water?'diffuseColor.rgb+=vec3(.3,.51,.46)*(1.-smoothstep(.0,.09,abs(v-.3)));':''}
        diffuseColor.rgb=mix(diffuseColor.rgb,distant,.89*smoothstep(1.,10.,-landP.z));
      `);
    };
    panel(root,mat,[0,-.12,0],[64,.24,64],.06).castShadow=false;
    for(let i=0;i<19;i++){
      const x=(i-9)*1.41,h=.54+rand()*.84+Math.min(2.3,x*x*.095);
      const z=-6.65-rand()*2.8;
      bud(bed,i%2?dark:stone,[x,.29*h,z],[4,h*1.32,3],[0,0,.08*x],.25,0);

    }
    for(let i=0;i<62;i++){
      const x=rand()*11-5.5,z=rand()*7-3.7;
      if(Math.abs(x)<1.4&&z>-.9)continue;
      const w=rand()*.16+.04;
      oval(bed,i%3?mint:tip,[x,.006,z],[w,.024,w*.52]).castShadow=false;
    }
    for(const side of [-1,1]){
      for(let i=0;i<9;i++){
        const x=side*(3.03+i*.49+rand()*.5),z=-2.45-rand()*3;
        const h=(1.53+rand()*1.37+.18*i)*(growth==='fan'?.78:1);
        const tree=joint(bed,[x,0,z]);tree.rotation.z=side*(rand()*.22-.11);
        if(growth==='canopy'){
          bud(tree,bark,[0,h*.41,0],[.4,h,.36],[0,0,0],.46,.16);
          for(const side of [-1,1]){
            const limb=[side*.48,h*.82,.04];
            link(tree,bark,[0,.42*h,0],limb,.085);
            for(let i=0;i<3;i++)
              bud(tree,i?dark:pale,[side*(.15+i*.16),.11,.12],[.37,.51,.43],[0,0,-side*.45],.18,.08);
          }
          for(let k=0;k<6;k++){
            const a=k*2.4,r=k?.59:0;
            const s=1.22+rand()*.57;
            const y=h*(k?.86:1.1);
            oval(tree,[pale,mint,dark][k%3],[r*cos(a),y,r*sin(a)],[s,.78*s,s]);
            if(sin(a)>.1){
              const twig=joint(tree,[r*cos(a),y-.19,r*sin(a)+s*.45]);
              sphere(twig,k%2?tip:flower,[0,0,0],.24);
              oval(twig,mint,[.074,.122,0],[.19,.109,.081],[0,0,.54]);
            }
          }
        }else if(growth==='spire'){
          for(let k=0;k<4;k++){
            const a=k*2.39,y=h*(k?.34:.54);
            bud(tree,k%2?mint:dark,[.51*cos(a),y,.44*sin(a)],[1.06,2.3*y,.92],[0,a,.21*k],.85,0);
          }
        }else if(growth==='fan'){
          for(let k=-3;k<=3;k++)
            bud(tree,[pale,dark,mint][(k+3)%3],[k*.32,h*.43,.27*cos(k)],[.56,h*(1.2-.1*Math.abs(k)),.19],[.2*sin(k),.15*k,-.26*k],.35,.42);
        }
      }
      for(let i=0;i<12;i++){
        const x=side*(2.63+rand()*3.4),z=-1.4+rand()*4.4;
        const rock=joint(bed,[x,0,z]),s=.46+rand()*.69;
        oval(rock,stone,[0,.01,0],[s*1.15,s*.59,s]);
        oval(rock,pale,[0,.19*s,0],[s,s*.38,s*.88]);
        if(growth==='none')continue;
        if(growth==='spire'){
          for(let k=-1;k<=1;k++)bud(rock,k?pale:tip,[k*.19,.32*s,.07],[.26,(k?.49:.83)*s,.28],[0,0,-.49*k],.64,0);
          continue;
        }
        for(let k=0;k<6;k++){
          const a=k*2.4,twig=joint(rock,[0,.23*s,0]);twig.rotation.y=a;
          bud(twig,k%2?mint:dark,[0,.14,.23],[.22,.76*s,.21],[.9,0,0],.56,.26);
        }
        if(i%2)continue;
        const petals=joint(rock,[0,.54*s,.14]);
        petals.rotation.x=water?-1.04:-.54;petals.rotation.z=rand()*PI;
        if(water)oval(rock,mint,[0,.223*s,.05],[1.28,.088,1.18]);
        for(let k=0;k<5;k++){
          const a=k*PI*.4;
          oval(petals,i%4?tip:flower,[-.15*sin(a),.15*cos(a),0],[.193,.31,.1],[0,0,a]);
        }
        sphere(petals,sun,[0,0,.082],.17);
      }
    }
    batch(bed);
    const dots=flat(mix(bloom,0xfffece,.76));
    const dust=Array.from({length:22},()=>{
      const x=rand()*12-6;
      const dot=sphere(root,dots,[x,0,-1-rand()*3],.03+rand()*.044);
      dot.castShadow=false;
      return {dot,x,y:rand()*5};
    });
    animations.push(t=>{
      if(water)clock.value=t;
      for(const {dot,x,y} of dust){
        dot.position.x=x+.17*sin(t+y);
        dot.position.y=.36+y+.13*sin(1.6*t+x);
        dot.scale.setScalar(.018*(1+.74*sin(2*t+y*12)));
      }
    });
    return root;
  }

  // Push distinct silhouettes from proportions, not scaled copies of a mesh.
  // Anchors for hands, ears and face are functions of the dimensions below.
  function actor({at=[0,-1.64,0],size=1,coat=0xf48440,trim=0xffe7b7,accent=0x136277,
                  head=[2.12,1.72,1.66],ears=[.5,.63,.27],face='snout',
                  crest=0,wings=false,eye=.42,spread=.44,raise=.04,turn=.12}={}){
    if(!Array.isArray(head)||head.length!==3||!head.every(x=>Number.isFinite(x)&&x>0)||
       !(Number.isFinite(size)&&size>0))throw Error('Give head three full sizes and size a positive scale');
    if(!['snout','beak','smile','visor'].includes(face))throw Error('face: snout, beak, smile or visor');
    const [w,h,d]=head,metal=face==='visor',beak=face==='beak';
    const base=joint(scene,at);base.scale.setScalar(size);base.rotation.y=turn;
    // Fit the starting cast, not its subsequent motion. Tracking a running
    // character every frame would make the camera pump during play.
    const reach=Math.max(.56*w,wings?1.91:1.46);
    frameWidth=Math.max(frameWidth,2*(Math.abs(at[0])+size*reach+.16));
    const body=joint(base,[0,0,0]),neck=joint(body,[0,1.97,0]);
    const fur=finish(coat,metal?.3:.56),cream=finish(trim,.48),paint=finish(accent,.37);
    const liner=finish(mix(accent,0x191230,.46),.38),black=finish(0x151225,.21);
    const brass=finish(0xffb029,.28,.42),light=flat(0xfffef4),milk=finish(0xfffbdb);
    const blush=finish(0xff8384),inner=finish(mix(coat,0xff9c99,.53));
    const feet=beak?brass:fur;
    const hands=[],eyes=[],pivots=[],brows=[],fringe=[];
    for(const sign of [-1,1]){
      oval(base,feet,[sign*.36,.197,.18],[.63,.404,.84],[0,sign*.18,0]);
      for(const i of [-1,0,1])oval(base,beak?feet:cream,[sign*.4+i*.108,.2,.551-.023*Math.abs(i)],[.086,.086,.094]);
    }
    if(metal)panel(body,fur,[0,.84,0],[1.48,1.24,1.16],.29);
    else bud(body,fur,[0,.84,0],[1.55,1.43,1.31],[0,0,0],.19,0);
    if(metal){
      panel(body,liner,[0,.833,.55],[1.12,.734,.155],.12);
      for(let i=0;i<3;i++)panel(body,i===2?brass:light,[.249*(i-1),.834,.627],[.183,.36,.064],.024);
      link(body,liner,[0,1.12,0],[0,1.45,0],.391);
      for(const sign of [-1,1]){
        sphere(body,brass,[sign*.449,.58,.631],.088);
      }
    }else{
      oval(body,cream,[0,.79,.296],[1.235,1.07,.83]);
      if(wings){
        for(let i=-2;i<=2;i++)bud(body,i%2?paint:fur,[.24*i,1.04+.057*i*i,.617-.044*i*i],
          [.34,.51,.142],[0,.36*i,-.26*i],-.56,0);
      }else{
        oval(body,liner,[0,1.174,0],[1.628,.276,1.46]);
        oval(body,paint,[0,1.244,0],[1.708,.282,1.55]);
        const knot=joint(body,[-.51,1.16,.54]);
        bud(knot,paint,[-.174,-.236,.051],[.255,.66,.208],[0,0,-.48],-.4,0);
        sphere(knot,liner,[0,0,.05],.36);
        sphere(knot,brass,[0,0,.11],.337);
        sphere(knot,paint,[0,0,.188],.204);
      }
    }
    if(metal)panel(neck,fur,[0,0,0],head,Math.min(w,h,d)*.36);
    else oval(neck,fur,[0,0,0],head);
    const screen=metal?.5*d+.044:0;
    if(metal)panel(neck,black,[0,.015,.426*d],[w*.881,h*.692,d*.232],.16);
    const surface=(x,y)=>metal?screen:.5*d*sqrt(Math.max(.025,1-4*(x*x/(w*w)+y*y/(h*h))));
    // Leave room for brows and cheeks even on a short or narrow head.
    const r=Math.min(clamp(eye,.18,.58),.234*w,.283*h);
    const y=clamp(raise,-.1,metal?.14:.37)*h;
    for(const sign of [-1,1]){
      if(ears){
        const [width,height,angle=.24]=ears===true?[.5,.63,.27]:ears;
        const hinge=joint(neck,[sign*w*.296,h*.331,-.07]);
        hinge.rotation.z=-sign*angle;
        const taper=height>width?.4:.04;
        bud(hinge,fur,[0,height*.24,0],[width,height,.44],[0,0,0],taper,.06);
        bud(hinge,metal?brass:inner,[0,height*.254,.103],[width*.67,height*.705,.3],[0,0,0],taper,.06);
        fringe.push({hinge,angle:hinge.rotation.z});
      }
      const x=sign*w*.5*clamp(spread,.25,.66),z=surface(x,y);
      const lid=joint(neck,[x,y,z-.031]);
      lid.rotation.y=sign*.205;
      if(!metal){
        oval(lid,cream,[0,0,-.066],[r*1.54,r*1.68,r*.964]);
        oval(lid,milk,[0,.017,.018],[r*1.31,r*1.46,r*.88]);
      }
      const pupil=joint(lid,[0,.011,r*.22]);
      const iris=oval(pupil,metal?light:black,[0,0,0],[.96*r,1.104*r,.691*r]);
      if(!metal){
        sphere(pupil,light,[-.14*r,.22*r,.297*r],r*.264).castShadow=false;
        sphere(pupil,light,[.192*r,-.048*r,.316*r],r*.104).castShadow=false;
      }
      eyes.push({lid,pupil,iris});
      const bx=sign*w*.305,by=y-.226*h;
      oval(neck,blush,[bx,by,surface(bx,by)-.01],[.29,.119,.143],[0,sign*.55,0]);
      if(y+.85*r<.45*h){
        const brow=joint(neck,[x,y+.85*r,surface(x,y+.85*r)]);
        brow.rotation.y=sign*.45;
        oval(brow,metal?light:liner,[0,0,0],[.214,.076,.093]);
        brows.push({brow,sign});
      }
      const pivot=joint(body,[sign*.628,1,.04]);
      const end=[sign*.416,-.35,.43];
      if(wings){
        for(let j=0;j<4;j++)bud(pivot,j===3?cream:fur,[sign*(.224+j*.195),-.228+j*.091,.16],[.4,.927-.092*j,.54],
          [.14,0,-sign*(.41+j*.19)],-.41,.08);
      }else{
        link(pivot,fur,[0,0,0],end,.203);
        sphere(pivot,fur,[0,0,0],.44);
        sphere(pivot,paint,[end[0]*.78,end[1]*.78,end[2]*.78],.49);
      }
      const wrist=joint(pivot,wings?[sign*.76,-.117,.19]:end);
      const hand=joint(wrist,[0,0,0]);
      if(!wings){
        sphere(hand,fur,[0,0,0],.482);
        sphere(hand,cream,[0,-.022,.164],.232);
        sphere(hand,fur,[-sign*.168,.084,.085],.189);
      }
      pivots.push({pivot,wrist,sign});hands.push(hand);
    }
    for(let i=0;i<Math.min(9,crest);i++){
      const k=i-(crest-1)*.5;
      bud(neck,i%2?paint:fur,[k*.21,h*.47-.047*k*k,0],[.332,.73-.066*Math.abs(k),.354],
          [-.31,0,-k*.41],.62,-.25);
    }
    const nose=joint(neck,[0,-.127*h,surface(0,-.127*h)]);
    if(face==='snout'){
      oval(nose,cream,[0,-.062,-.046],[w*.43,h*.318,.435]);
      oval(nose,black,[0,.038,.162],[.23,.153,.133]);
    }
    if(beak){
      bud(nose,brass,[0,.023,.072],[.434,.41,.212],[PI/2,0,0],.63,.09);
      oval(nose,inner,[0,-.072,.036],[.325,.12,.333]);
    }
    const smile=joint(nose,[0,face==='snout'?-.104:-.041,face==='snout'?.173:.067]);
    if(!beak)seam(smile,metal?light:black,[[-.139,.03,-.013],[0,-.038,0],[.139,.03,-.013]],.029);
    let age=10,side=1;
    // Expose the actual mutable group transforms, never parallel copies.
    const api={root:base,group:base,position:base.position,rotation:base.rotation,scale:base.scale,body,head:neck,left:hands[0],right:hands[1],eyes:eyes.map(e=>e.iris),
      look:0,mood:0,lift:[0,0],act(x=1){age=0;side=Math.sign(x)}};
    animations.push((t,dt,outcome)=>{
      age+=dt;
      const wind=Math.max(0,1-age*9),hit=sin(PI*clamp((age-.04)*2.74,0,1));
      const mood=clamp(api.mood||(outcome==='won'?1:outcome==='lost'?-1:0),-1,1),gaze=clamp(api.look,-1,1);
      body.position.y=.032*sin(3.7*t)-.089*wind+.096*hit;
      neck.rotation.set(-.096-.083*mood+.096*wind+.021*sin(t*2.1),.31*gaze,.028*sin(t*2.6)-.069*side*hit);
      for(const {lid,pupil} of eyes){
        lid.scale.y=(1-.26*Math.abs(mood))*(1-.91*Math.max(0,1-Math.abs(t%3.68-3.24)*13));
        pupil.position.x=r*.104*gaze;
      }
      for(const {brow,sign} of brows)brow.rotation.z=sign*(.03-.39*mood);
      for(const {hinge,angle} of fringe)hinge.rotation.z=angle*(1+.21*sin(3*t)+.56*hit);
      smile.rotation.z=mood<0?PI:0;
      for(const [i,{pivot,sign,wrist}] of pivots.entries()){
        const raise=api.lift[i]+(!side||sign===side?hit*.92-wind*.2:0);
        pivot.rotation.z=sign*(.08+.053*sin(t*3)+.27*mood+raise);
        wrist.rotation.z=-pivot.rotation.z;
      }
    });
    return api;
  }

  // Turn an ordered [radius, height] profile around Y, e.g. a rim and bowl.
  function lathe(parent,material,at,profile){
    if(!Array.isArray(profile)||profile.length<2||!profile.every(pair=>Array.isArray(pair)&&pair.length===2&&pair.every(Number.isFinite)&&pair[0]>=0))
      throw Error('lathe expects a list of [radius, height] points');
    const geometry=new T.LatheGeometry(profile.map(v=>new T.Vector2(...v)),36);
    const mesh=new T.Mesh(geometry,material);
    mesh.position.set(...at);
    mesh.receiveShadow=mesh.castShadow=true;
    parent.add(mesh);
    return mesh;
  }
  // Reuse the same particles. Sample the real contact point once at impact.
  let sparks;
  function burst(target,color=0xffed89){
    if(!sparks){
      const group=joint(scene,[0,0,0]),material=flat(color);
      const rays=Array.from({length:16},()=>oval(group,material,[0,0,0],[.073,.26,.069]));
      sparks={group,material,age:0};
      animations.push((t,dt)=>{
        if(!group.visible)return;
        const u=Math.min(1,(sparks.age+=dt)*2);
        group.visible=u<1;
        rays.forEach((ray,i)=>{
          const a=PI*i/8,r=(.22+u*(2-u))*(i%2?.7:1);
          ray.position.set(-r*sin(a),r*cos(a)-u*u*.33,.12+.13*sin(a*4));
          ray.rotation.z=a;
          ray.scale.set(.046*(1-u),.143*(1-u),.047);
          ray.castShadow=false;
        });
      });
    }
    const {group,material}=sparks;
    if(Array.isArray(target))group.position.set(...target);
    else if(target?.isVector3)group.position.copy(target);
    else if(target?.isObject3D)target.getWorldPosition(group.position);
    else throw Error('burst needs a mesh, Vector3 or [x,y,z]');
    group.visible=true;sparks.age=0;material.color.set(color);
  }
  // The input contract is right/down. Three's clip space is right/up.
  // Only the supplied roots compete. Include solid foreground blockers too.
  function pick(x,y,targets){
    if(!Number.isFinite(x)||!Number.isFinite(y)||Math.max(Math.abs(x),Math.abs(y))>1)return null;
    const roots=new Set(Array.isArray(targets)?targets:[targets]);
    for(const node of roots)if(!node?.isObject3D)throw Error('Pick a mesh or group. For a character use .root');
    const ray=new T.Raycaster();
    art.camera.updateMatrixWorld();
    ray.layers.mask=art.camera.layers.mask;
    ray.setFromCamera({x,y:-y},art.camera);
    for(const node of roots)node.updateWorldMatrix(true,true);
    for(const hit of ray.intersectObjects([...roots],true)){
      const m=hit.object.material;
      const surface=Array.isArray(m)?m[hit.face?.materialIndex??0]:m;
      if(!surface?.visible||(surface.transparent&&surface.opacity===0))continue;
      const z=hit.point.clone().project(art.camera).z;
      if(z < -1 || z > 1)continue;
      let selected=null;
      for(let node=hit.object;node;node=node.parent){
        if(!node.visible){selected=null;break}
        if(!selected&&roots.has(node))selected=node;
      }
      if(selected)return selected;
    }
    return null;
  }
  const api={pick,land,actor,bud,lathe,burst,stopBurst(){if(sparks)sparks.group.visible=false},get frameWidth(){return frameWidth},tick(t,dt,outcome){for(const run of animations)run(t,dt,outcome)}};
  return api;
}
