import {wing} from './touch.js'
import {pathX} from './arles.js'
import {route,span} from './journey.js'
// Brush strokes in space. Each clump shares a root, soil height, grain direction
// and local gust. No alpha cards or pictures are needed, even for the petals.
const crowCenter=route.findIndex(p=>p.id==='crows')*span
const circuit=span*route.length
const tau=2*Math.PI;
const {sin,cos}=Math;
function random(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}

// Paint channels: brightness, ear/gold fraction, petal or flower centre.
// The last value sets the height of the point around which details unfold.
function tuft(T,kind){
  const points=[],paint=[];
  function vertex(x,y,z,value,gold=0,petal=0,hinge=0){
    points.push(x,y,z);
    paint.push(value,gold,petal,hinge);
  }
  function leaf(x,z,a,h,bend,w,light){
    const sx=sin(a)*w,sz=cos(a)*w;
    vertex(x-sx,-.07,z-sz,.24);
    vertex(x+sx,-.07,z+sz,.33);
    vertex(x+bend*cos(a),h,z-bend*sin(a),light);
  }
  if(kind==='bed'){
    // Each distant clump reads as a pair of fine pen strokes and a raised head.
    leaf(-.13,.08,.37,.78,.34,.143,1.15);
    leaf(.14,.07,2.75,.62,.34,.146,.72);
    leaf(-.12,-.16,1.94,.72,.31,.112,.91);
    leaf(.14,-.16,4.94,.63,.32,.127,1.29);
    vertex(-.051,-.08,.016,.4,.43);
    vertex(.049,-.08,-.016,.58,.62);
    vertex(.01,.91,0,1.16,.8);
    vertex(-.062,.72,.004,.57,.74);
    vertex(.094,.92,.028,1.28,1);
    vertex(.028,1.092,.002,1.29,1);
  }else if(kind==='detail'){
    // Folded, split-tip flags cast alternating stripes of lime and blue-green.
    for(let i=0;i<3;i++){
      const a=i*2.38,x=.12*cos(a),z=.12*sin(a),h=.56+i*.061;
      for(const side of [-1,1]){
        const sx=.059*side*sin(a),sz=-.059*side*cos(a);
        vertex(x,-.05,z,.29);
        vertex(1.86*x+sx,.58*h,1.86*z+sz,side===1?.66:.48);
        vertex(3.1*x,h,3.1*z,side===1?1.54:1.05);
      }
    }
    // Kernels overlap like scales. The crease, bright shoulder and long awn
    // appear together as the heads ripen.
    for(let i=0;i<7;i++){
      const a=i*2.4,h=.735+.034*i,x=.13*(h-.74),dx=.074*cos(a),dz=.074*sin(a);
      vertex(x,h,0,.51,1,0,h);
      vertex(x+dx,h+.07,dz,.89,1,0,h);
      vertex(x+.018,h+.127,0,1.42,1,0,h);
      vertex(x+dx*.47,h+.045,dz*.52,1.55,1,0,h);
      vertex(x+dx,h+.074,dz,1.12,1,0,h);
      vertex(x+.031+dx*1.62,h+.222,dz*1.44,1.71,1,0,h);
    }
  }else{
    const h=.95;
    vertex(-.02,-.08,0,.21);vertex(.02,-.08,0,.6);vertex(0,h,0,1.05);
    leaf(0,0,.21,.55,.176,.047,1.25);
    for(let i=0;i<7;i++){
      const a=tau*i/7,v=h+.047+.039*sin(5*i);
      vertex(0,h,0,.68,0,1,h);
      vertex(.141*cos(a-.57),v,.141*sin(a-.57),1.14,0,1,h);
      vertex(.16*cos(a),v+.035,.16*sin(a),1.45,0,1,h);
      vertex(0,h,0,.61,0,1,h);
      vertex(.16*cos(a),v+.035,.16*sin(a),1.41,0,1,h);
      vertex(.139*cos(a+.49),v-.011,.139*sin(a+.49),.94,0,1,h);
      vertex(0,h+.078,0,1.48,0,2,h);
      vertex(.057*cos(a),h+.022,.057*sin(a),.65,0,2,h);
      vertex(.057*cos(a+tau/7),h+.022,.057*sin(a+tau/7),.86,0,2,h);
    }
  }
  return {position:new T.Float32BufferAttribute(points,3),paint:new T.Float32BufferAttribute(paint,4)};
}

const vertexShader=`
  #include <fog_pars_vertex>
  attribute vec4 root;
  attribute vec4 trait;
  attribute vec4 paint;
  uniform vec4 wing; uniform float time,night;
  attribute vec2 planting;
  uniform vec3 pigment;
  varying vec3 brush;
  void main(){
    float amount=planting.x,wheat=planting.y;
    float depth=cameraPosition.z-root.z;
    float farFade=1.-smoothstep(63.,89.,depth);
    float nearFade=1.-smoothstep(10.,18.,depth);
    float seed=trait.w;
    float height=root.w*mix(.78,1.52,wheat);
    float gain=smoothstep(0.,.92,amount-.08*seed);
    vec3 p=position;
    #ifdef FLOWER
      farFade*=1.-smoothstep(23.,38.,depth);
      height*=mix(1.12,.81,wheat);
      p.xz*=1.2-.28*wheat;
    #endif
    #ifdef DETAIL
      if(paint.w>0.){
        float scale=wheat*nearFade;
        p=mix(vec3(.13*(paint.w-.74),paint.w,0.),p,scale);
      }else{
        p*=nearFade;
      }
    #endif
    vec2 facing=trait.xy;
    p.xz=mat2(facing.x,facing.y,-facing.y,facing.x)*p.xz;
    float drift=sin(root.x*.54+root.z*.22-time*1.57)+.45*sin(root.x*.94-root.z*.7-time*2.14+seed);
    float sway=.14+.14*drift;
    p.xz+=vec2(sway,.05*drift)*p.y*p.y*height;
    p.y*=height*(1.-sway*sway*.49);
    vec2 away=root.xz-wing.xz;
    float wake=wing.w*wheat*(1.-smoothstep(0.,3.8,length(away*vec2(1.,.53))))*(1.-smoothstep(5.,9.,wing.y));
    p.x+=wake*clamp(away.x,-1.,1.)*p.y*.88;
    p.y*=1.-wake*.45;
    p*=gain*farFade;
    vec3 grass=mix(vec3(.046,.22,.104),vec3(.42,.63,.098),trait.z);
    vec3 straw=mix(vec3(.46,.192,.024),vec3(.99,.633,.106),trait.z);
    vec3 colour=mix(grass,straw,wheat);
    colour=mix(colour,vec3(1.,.77,.216),paint.y*wheat*.79);
    colour=mix(colour,pigment*.79,.13);
    float light=paint.x*(.81+seed*.24+.18*drift);
    if(paint.z>0.){
      vec3 petal=seed<.34?vec3(.97,.075,.024):seed<.57?vec3(.17,.31,1.)
        :seed<.8?vec3(1.,.92,.72):vec3(.99,.63,.04);
      colour=paint.z<1.5?petal:seed<.34?vec3(.088,.034,.061):vec3(.97,.52,.025);
    }
    float shade=.77+.14*sin(.24*root.x+.16*root.z+1.47*sin(root.z*.27))+.09*cos(.45*root.x-.7*root.z);
    colour=mix(colour,mix(colour*vec3(.08,.12,.32),vec3(.017,.046,.14),.62),night);
    brush=colour*light*shade;
    vec4 mvPosition=modelViewMatrix*vec4(root.xyz+p,1.);
    gl_Position=projectionMatrix*mvPosition;
    #include <fog_vertex>
  }
`;
const fragmentShader=`
  #include <fog_pars_fragment>
  varying vec3 brush;
  void main(){
    gl_FragColor=vec4(brush,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

export function grass(T,scene,height){
  const uniforms=T.UniformsUtils.merge([T.UniformsLib.fog,{
    night:{value:0},time:{value:0},pigment:{value:new T.Color(0x8aaa54)}
  }]);
  uniforms.wing=wing;
  const kinds=['bed','detail','flower'];
  const shapes={},materials={};
  for(const kind of kinds){
    shapes[kind]=tuft(T,kind);
    materials[kind]=new T.ShaderMaterial({
      vertexShader,fragmentShader,uniforms,fog:true,side:T.DoubleSide,
      defines:kind==='detail'?{DETAIL:1}:kind==='flower'?{FLOWER:1}:{}
    });
  }
  const span=8,count=15,period=count*span;
  const blocks=[];
  for(let b=0;b<count;b++){
    const patch={front:12-span*b,offset:null,meshes:[]};
    const r=random(19432+871*b);
    function rows(columns,rows,width,side,flowers){
      const n=columns*rows,roots=new Float32Array(n*4),traits=new Float32Array(n*4);
      for(let i=0;i<n;i++){
        const sx=((i%columns+r())/columns-.5)*width;
        const x=side?sx+Math.sign(sx)*18:sx;
        const z=patch.front-(Math.floor(i/columns)+r())/rows*span;
        const a=tau*r();
        const roll=.5+.24*sin(.43*x+.33*z)+.22*cos(.56*z-.17*x);
        roots.set([x,0,z,.67+.43*r()+.29*roll],i*4);
        traits.set([cos(a),sin(a),roll*.69+.31*r(),r()],i*4);
      }
      const planting=new T.InstancedBufferAttribute(new Float32Array(n*2),2);
      const root=new T.InstancedBufferAttribute(roots,4);
      root.setUsage(T.DynamicDrawUsage);
      const trait=new T.InstancedBufferAttribute(traits,4);
      for(const kind of flowers?['flower']:side?['bed']:['bed','detail']){
        const geo=new T.InstancedBufferGeometry();
        geo.setAttribute('position',shapes[kind].position);
        geo.setAttribute('paint',shapes[kind].paint);
        geo.setAttribute('planting',planting);geo.setAttribute('root',root);geo.setAttribute('trait',trait);geo.instanceCount=n;
        const mesh=new T.Mesh(geo,materials[kind]);
        mesh.name='Field · '+kind;
        // Visibility and clipping are handled per row in update and in the vertex shader.
        mesh.frustumCulled=false;mesh.visible=false;
        scene.add(mesh);
        patch.meshes.push({mesh,kind,root,planting,localZ:kind==='detail'?null:roots.filter((_,i)=>i%4===2)});
      }
    }
    rows(62,12,36,false,false);
    rows(46,6,46,true,false);
    rows(11,5,36,false,true);
    blocks.push(patch);
  }
  return function update(t,z,sample,tint,night){
    uniforms.night.value=night;
    uniforms.time.value=t;
    if(tint)uniforms.pigment.value.copy(tint);
    for(const patch of blocks){
      // Place the whole bed in [-24,96) metres ahead of the swallow. Replant
      // past the far fade, after every stem in its old location is behind us.
      const offset=period*Math.floor((z-patch.front+24)/period);
      const d=z-patch.front-offset;
      for(const {mesh,kind,root,planting,localZ} of patch.meshes){
        mesh.visible=d>=-19&&d<(kind==='flower'?34:kind==='detail'?13:85);
        if(localZ&&patch.offset!==offset){
          for(let i=0;i<root.count;i++){
            const worldZ=localZ[i]+offset;
            const d=-worldZ;
            const cover=sample(d,'sunflower')+sample(d,'iris');
            const bank=T.MathUtils.smoothstep(Math.abs(root.getX(i)),11,16);
            const z=crowCenter-d+circuit*Math.round((d-crowCenter)/circuit)
            let density=(1-sample(d,'water')*(1-bank))*(1-.87*Math.min(1,cover))
            density*=1-Math.max(sample(d,'house'),sample(d,'cafe'))
            if(Math.abs(z)<63)for(const side of [-1,0,1]){
              const edge=Math.abs(root.getX(i)-pathX(z,side))
              density*=T.MathUtils.smoothstep(edge,1.25,1.91)
            }
            planting.setXY(i,density,sample(d,'wheat'));
            root.setZ(i,worldZ);
            root.setY(i,height(root.getX(i),root.getZ(i))-.115);
          }
          planting.needsUpdate=true;root.needsUpdate=true;
        }
      }
      patch.offset=offset;
    }
  };
}
