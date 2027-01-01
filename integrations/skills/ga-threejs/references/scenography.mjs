// Stage in camera-relative metres. The horizon belongs to the set, never to
// the game rules. A vertical extent in the image is y*cos(tilt)-z*sin(tilt).
import {frameShot} from './composition.mjs';
import {instruments} from './instruments.mjs';
import {weather} from './weather.mjs';
import {edifice} from './edifice.mjs';
import {biota} from './biota.mjs';
import {vista} from './vista.mjs';

const climates={
  // shadow, body, local trim, practical light, ground
  canopy:[0x10293b,0x287968,0xb0c76e,0xffdd88,0x507649],
  lagoon:[0x112657,0x277b92,0xf48a88,0x66ffe6,0x508999],
  interior:[0x362439,0x975640,0xe8b074,0xffda88,0x995d40],
  cosmos:[0x161932,0x475582,0xcc9662,0x78faff,0x343751],
  ridge:[0x243356,0x638599,0xe0f2ff,0xffc877,0xbcd6df],
  dunes:[0x4f2738,0xb66743,0xffc47b,0x6cfff4,0xe19656],
  clouds:[0x314464,0x6888ad,0xeabb6f,0xfff1b2,0xa8c4d7],
  coast:[0x1c2342,0x356679,0xc8864b,0xffd590,0x26808a]
};
export function artDirection(plan){
  const {scenery:s,dressing:d,mode}=plan;
  const staging=plan.staging??(s==='interior'?'gallery':mode==='route'?'panorama':'enclave');
  const structure=plan.structure??(d==='industrial'?'spire':s==='interior'?'atelier':
    d==='botanical'&&s!=='canopy'?'dome':s==='cosmos'?'dome':['lagoon','dunes'].includes(s)?'vault':'none');
  const growth=plan.growth??(s==='canopy'?'bough':['ridge','dunes','cosmos'].includes(s)?'shard':'frond');
  const surface=plan.surface??({coast:'water',lagoon:'sand',interior:'boards',canopy:'moss',cosmos:'alloy',dunes:'sand'}[s]??'tile');
  const [ink,mid,trim,glow,base]=climates[s==='ridge'?(plan.climate==='dry'?'dunes':plan.climate==='temperate'?'canopy':s):s]??climates.canopy;
  const ground=({water:0x1e637c,boards:0x985839,alloy:0x394961,moss:0x476240})[surface]??base;
  const equipment=plan.equipment??({gear:'mechanics',letter:'dispatch',parcel:'dispatch',bloom:'culture'}[plan.token]
    ??(d==='industrial'?'mechanics':s==='cosmos'?'optics':s==='coast'?'beacon':'none'));
  const air=plan.air??(s==='lagoon'?'shoal':s==='ridge'&&plan.climate==='frost'?'flurry':
    ['interior','cosmos'].includes(s)?'still':plan.light==='night'?'embers':s==='canopy'?'pollen':'kites');
  return {staging,structure,growth,surface,equipment,air,palette:{ink,mid,trim,glow,ground}};
}

// A small local light map shares the exact transform of the final set. Bake
// contact, spill and weathering separately: a lantern can light a surface
// without erasing the shadow at the foot of its post.
function surfaceMap(T,ground,sites,points,lights,key){
  const n=256,data=new Uint8Array(n*n*4);
  const {width,height}=ground.geometry.parameters;
  const left=ground.position.x-width/2,front=ground.position.z+height/2;
  function stamp(x,z,rx,rz,channel,power){
    const a=n*(x-left)/width,b=n*(front-z)/height;
    const w=Math.max(1,n*rx/width),h=Math.max(1,n*rz/height);
    const endX=Math.min(n,Math.ceil(a+w)),endY=Math.min(n,Math.ceil(b+h));
    for(let j=Math.max(0,Math.floor(b-h));j<endY;j++){
      for(let i=Math.max(0,Math.floor(a-w));i<endX;i++){
        const r=((i+.5-a)/w)**2+((j+.5-b)/h)**2;
        if(r>=1)continue;
        const k=4*(j*n+i)+channel;
        data[k]=Math.round(data[k]+(255-data[k])*power*(1-r)**3);
      }
    }
  }
  for(const {x,z,span:r} of sites){
    stamp(x,z,r*.82,r*.51,0,.91);
    stamp(x+r*.18,z-r*.06,r*1.05,r*.61,2,.95);
    // A common distant key gives every prop a ground direction. These are
    // soft set shadows, independent of collision and the playable footprints.
    const length=Math.hypot(x-key.x,z-key.z)||1;
    const dx=(x-key.x)/length,dz=(z-key.z)/length;
    for(let j=1;j<=5;j++)stamp(x+dx*r*j*.18,z+dz*r*j*.18,
      r*(.59-j*.055),r*(.35-j*.025),0,.12*(1-j/7));
    // Wear connects the set to its nearest working area instead of leaving
    // a pristine rectangular floor between two unrelated layers of objects.
    const target=points.reduce((a,b)=>!a||Math.hypot(b[0]-x,b[1]-z)<Math.hypot(a[0]-x,a[1]-z)?b:a,null);
    if(target)for(let j=0;j<=12;j++){
      const t=j/12,bend=Math.sin(t*Math.PI)*r*.12;
      stamp(x+(target[0]-x)*t+bend,z+(target[1]-z)*t,
        .34+r*.12,.32+r*.09,3,.19+.12*t);
    }
  }
  for(const [x,z] of points){
    stamp(x,z,1.17,.98,0,.7);
    stamp(x,z,1.37,1.21,3,.94);
  }
  for(const {p,radius} of lights){
    const y=Math.max(0,p.y-ground.position.y);
    const r=.38+radius*1.9+Math.min(.75,y*.29);
    stamp(p.x,p.z,r,r,1,Math.min(.55,radius)/(1+y*.6));
  }
  const map=new T.DataTexture(data,n,n);
  map.magFilter=map.minFilter=T.LinearFilter;
  map.needsUpdate=true;
  ground.material.addEventListener('dispose',()=>map.dispose());
  return map;
}

function pavement({T,plan,palette,clock,contact}){
  const {surface}=plan;
  const mat=new T.MeshStandardMaterial({color:palette.ground,roughness:surface==='water'?.28:.86,metalness:surface==='alloy'?.32:.04});
  const pattern={
    water:`float w=setNoise(p*vec2(3.,32.)+vec2(t*.4,t*.85)+n*2.);
      float band=pow(abs(sin(p.x*1.32+n*.8+w*.29)),16.);
      float reflection=exp(-abs(tex.x-${(.5+(plan.vistaFocus-.5)/1.15).toFixed(3)}+.06*(w-.5))*14.);
      tint*=.56+w*.71;
      lamp+=shine*(band*.23+reflection*1.21)*smoothstep(.52,.84,w)+vec3(.04,.14,.18)*pow(w,4.);`,
    moss:`float spot=setNoise(p*1.17+vec2(t*.021,0.));
      tint*=vec3(.71,.81,.9)+vec3(.50,.39,.09)*smoothstep(.35,.8,spot)+.24*(setNoise(p*57.)-.5);
      lamp+=vec3(.078,.080,.026)*smoothstep(.56,.76,setNoise(p*.92+vec2(0.,t*.043)))*spot;`,
    sand:`float ripple=sin(p.y*16.+p.x*3.1+5.*n);
      tint*=.73+.35*n+.06*ripple+.12*setNoise(p*53.);
      lamp+=vec3(.085,.16,.18)*smoothstep(.70,.97,1.-abs(sin(p.x*4.+n*7.+t*.48)))*n*${plan.scenery==='lagoon'?'1.0':'0.0'};`,
    boards:`vec2 q=p*vec2(.39,2.25);
      q.x+=floor(q.y)*.37+.004*setNoise(p*7.);
      vec2 f=abs(fract(q)-.5);
      float g=setNoise(vec2(p.x*2.,p.y*75.+n*5.));
      tint*=(.72+.26*setNoise(floor(q))+.22*g)*(1.-.46*smoothstep(.472,.498,max(f.x,f.y)));
      tint+=.05*smoothstep(.49,.50,f.y);
      float worn=cover.a*(.45+.55*setNoise(p*vec2(.9,4.)));
      tint=mix(tint,tint*vec3(1.18,1.10,.94)+vec3(.024,.016,.008),worn*.5);
      tint*=.86+.19*setNoise(p*.27);`,
    tile:`vec2 q=p*vec2(.78,1.16)+.019*setNoise(p*7.)+.01*setNoise(p*25.);
      q.x+=.5*mod(floor(q.y),2.);
      vec2 f=abs(fract(q)-.5);
      float cuts=max(max(f.x,f.y),.58*(f.x+f.y));
      float fracture=setNoise(14.*p)*.033;
      vec3 slab=tint*(.66+.36*setNoise(floor(q))+.12*n)*(1.-.59*smoothstep(.46,.50,cuts+fracture));
      slab+=.081*smoothstep(.46,.49,f.y+fracture)*step(cuts,.485);
      float ruin=smoothstep(.53,.82,n*.36+setNoise(p*.54)*.68+.31*cover.b+.32*cover.a);
      tint=mix(slab,tint*(.71+.21*setNoise(p*44.)),ruin);`,
    alloy:`vec2 q=p*.77;
      vec2 f=abs(fract(q)-.5);
      float bevel=max(max(f.x,f.y),.71*(f.x+f.y)-.085);
      float panel=setNoise(floor(q));
      tint*=(.87+.25*panel)*(1.-.31*smoothstep(.475,.5,bevel));
      tint+=vec3(.014,.022,.033)*smoothstep(.953,.997,2.*bevel);
      float rivet=length(f-.394);
      tint*=.98-.25*(1.-smoothstep(.011,.018,rivet));
      tint*=.81+.23*setNoise(p*.36)+.08*cover.a;
      lamp+=shine*.115*smoothstep(.47,.48,f.x)*step(.38,f.y)*step(.65,panel);`
  }[surface];
  // Weather lies on the chosen substrate. Wear breaks up accumulated frost
  // and exposes the path instead of recolouring the entire material.
  const frost=plan.scenery==='ridge'&&plan.climate==='frost'&&surface!=='water';
  mat.customProgramCacheKey=()=>[surface,plan.scenery,plan.light,plan.vistaFocus,frost,palette.mid].join('/');
  mat.onBeforeCompile=s=>{
    s.uniforms.stageClock=clock;
    s.uniforms.contactPulse=contact;
    s.uniforms.bakedField={value:mat.userData.bakedField};
    s.uniforms.shine={value:new T.Color(palette.glow)};
    s.vertexShader='varying vec2 field;varying vec2 tex;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfield=position.xy;tex=uv;')
      .replace('#include <project_vertex>','#include <project_vertex>\ngl_Position.z=clamp(gl_Position.z,-.999,.999);');
    s.fragmentShader=`varying vec2 field;varying vec2 tex;
      uniform sampler2D bakedField;
      uniform float stageClock;
      uniform vec4 contactPulse;
      uniform vec3 shine;
      float dust(vec2 p){
        vec3 q=fract(vec3(p.xyx)*.1031);
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float setNoise(vec2 p){
        vec2 i=floor(p),v=fract(p);v=v*v*(3.-2.*v);
        return mix(mix(dust(i),dust(i+vec2(1,0)),v.x),mix(dust(i+vec2(0,1)),dust(i+1.),v.x),v.y);
      }
    `+s.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor-texture2D(bakedField,tex).a*${surface==='water'?'0.0':surface==='alloy'?'0.12':'0.16'},.18,1.);
    `).replace('#include <opaque_fragment>',`
      vec2 p=field;
      vec4 cover=texture2D(bakedField,tex);
      float t=stageClock,n=setNoise(p*.84);
      vec3 tint=outgoingLight,lamp=vec3(0.);
      ${pattern}
      ${frost?`
      float drift=setNoise(p*vec2(.47,1.24)+n*.54);
      float dusting=smoothstep(.22,.67,drift+.16*n-.27*cover.a+.13*(setNoise(p*16.)-.5));
      vec3 snow=vec3(.48,.65,.79)*(.77+.23*n)+.092*setNoise(p*64.);
      tint=mix(tint,snow*(.54+.46*smoothstep(.0,.14,dot(tint,vec3(.2,.7,.1)))),dusting*.88);
      lamp*=1.-.76*dusting;`:''}
      float bank=smoothstep(.76,1.,tex.y);
      float sides=smoothstep(.19,.44,abs(tex.x-.5));
      ${plan.scenery==='lagoon'?`
      // Underwater the bottom receives refracted light, not a mirror of
      // the sky. Keep the brighter surface reflections for the coast.
      ${surface==='water'?'lamp*=.095;':''}
      vec2 caustic=p+vec2(sin(1.8*p.y+.6*t),cos(2.3*p.x-.47*t))*.38;
      float ca=sin(caustic.x*4.+t*.49)+cos(caustic.y*3.8+caustic.x*.72-t*.31);
      lamp+=vec3(.048,.14,.16)*pow(max(0.,1.-abs(ca)*.73),5.)*(.4+.6*n);
      tint=mix(tint,tint*vec3(.5,1.,1.12),.45);
      `:''}
      vec3 lightPool=shine*.085*pow(max(0.,sin(p.x*1.43+n*.4)),6.);
      outgoingLight=(tint+lamp+lightPool*bank)*(1.-.40*sides)*(1.-bank*.33);
      outgoingLight+=smoothstep(.945,1.,tex.y)*vec3(.012,.022,.038);
      float weave=.86+.14*setNoise(p*32.);
      outgoingLight*=weave*(1.-.34*cover.b)*(1.-.65*cover.r);
      float rays=.77+.23*sin(t*1.27+12.*n);
      outgoingLight+=shine*cover.g*rays*(1.-cover.r*.81)*${plan.light==='night'?'0.31':'0.12'};
      outgoingLight=mix(outgoingLight,vec3(${new T.Color(palette.mid).toArray().map(n=>n.toFixed(4)).join(',')}),bank*.075);
      float age=t-contactPulse.z;
      if(age>=0.&&age<.76){
        float wave=abs(length(field-contactPulse.xy)-age*2.5-.18);
        vec3 echo=mix(vec3(.93,.085,.025),shine,contactPulse.w);
        outgoingLight+=echo*(1.-smoothstep(.0,.089,wave))*.66*(1.-age/.76);
      }
      #include <opaque_fragment>`);
  };
  return mat;
}

// Flatten static local parts to lit, matte and polished surfaces. Keep the builders
// editable without paying for hundreds of draw calls on each animation frame.
function bake(T,source,root,styled,shot){
  const lights=[];
  const pools=[[],[],[]],geos=new Set(),paints=new Set();
  source.updateMatrixWorld(true);
  source.traverse(o=>{
    if(!o.isMesh)return;
    const m=o.material,g=o.geometry;
    geos.add(g);paints.add(m);
    pools[m.isMeshBasicMaterial||m.emissive?.getHex()?1:m.metalness>.2||m.roughness<.5?2:0].push(o);
  });
  pools.forEach((parts,channel)=>{
    const lit=channel===1;
    if(!parts.length)return;
    const count=parts.reduce((n,o)=>n+o.geometry.attributes.position.count,0);
    const positions=new Float32Array(count*3),normals=new Float32Array(count*3),colors=new Float32Array(count*3),indices=[];
    const vec=new T.Vector3(),normal=new T.Matrix3(),tone=new T.Color();
    let offset=0;
    for(const o of parts){
      const {geometry:g,material:m}=o,a=g.attributes;
      if(lit){
        g.computeBoundingSphere();
        const sphere=g.boundingSphere.clone().applyMatrix4(o.matrixWorld);
        lights.push({p:sphere.center,radius:Math.min(.74,.16+sphere.radius*1.4),color:m.color});
      }
      normal.getNormalMatrix(o.matrixWorld);
      for(let i=0;i<a.position.count;i++){
        const j=3*(offset+i);
        vec.fromBufferAttribute(a.position,i).applyMatrix4(o.matrixWorld).toArray(positions,j);
        if(a.normal)vec.fromBufferAttribute(a.normal,i).applyNormalMatrix(normal).toArray(normals,j);
        tone.copy(m.color);
        if(m.vertexColors&&a.color)tone.multiply(new T.Color().fromBufferAttribute(a.color,i));
        if(m.emissive)tone.add(m.emissive.clone().multiplyScalar(m.emissiveIntensity));
        tone.toArray(colors,j);
      }
      const n=g.index?.count??a.position.count;
      for(let i=0;i<n;i++)indices.push(offset+(g.index?g.index.getX(i):i));
      offset+=a.position.count;
    }
    const g=new T.BufferGeometry();
    for(const [k,v] of Object.entries({position:positions,normal:normals,color:colors}))g.setAttribute(k,new T.BufferAttribute(v,3));
    g.setIndex(indices);
    const m=lit?new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,fog:false,side:T.DoubleSide}):
      new T.MeshStandardMaterial({vertexColors:true,roughness:channel===2?.31:.82,metalness:channel===2?.38:0,side:T.DoubleSide});
    const mesh=new T.Mesh(g,m);mesh.name=lit?'set.practicals':channel===2?'set.trim':'set.silhouette';
    mesh.castShadow=mesh.receiveShadow=!lit;root.add(mesh);
  });
  // Glow in camera space, with depth testing against silhouettes. Group
  // the quads into one draw. A small offset keeps the core inside its lamp.
  if(lights.length){
    const positions=[],colors=[],uvs=[],indices=[];
    for(const {p,radius,color} of lights){
      const i=positions.length/3;
      for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
        positions.push(p.x+x*radius,p.y+y*radius*Math.cos(shot.elevation)+.045,p.z-y*radius*Math.sin(shot.elevation)+radius*.36);
        colors.push(color.r,color.g,color.b);uvs.push(x,y);
      }
      indices.push(i,i+1,i+2,i,i+2,i+3);
    }
    const g=new T.BufferGeometry();
    for(const [key,array] of Object.entries({position:positions,color:colors,uv:uvs}))
      g.setAttribute(key,new T.Float32BufferAttribute(array,key==='uv'?2:3));
    g.setIndex(indices);
    const halo=new T.Mesh(g,new T.ShaderMaterial({
      vertexColors:true,blending:T.AdditiveBlending,transparent:true,depthWrite:false,
      vertexShader:`varying vec2 q;varying vec3 hue;
        void main(){q=uv;hue=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 q;varying vec3 hue;
        void main(){float r=length(q);gl_FragColor=vec4(hue,pow(max(0.,1.-r),2.7)*${styled.light==='night'?'0.31':'0.12'});}`
    }));
    halo.name='set.halos';root.add(halo);
  }
  for(const g of geos)g.dispose();
  for(const m of paints)m.dispose();
  return lights;
}

export function scenography({T,kit,plan,shot}){
  const {scene}=kit,ground=scene.getObjectByName('world.ground');
  const prior={background:scene.background,fog:scene.fog,visible:ground?.visible};
  const root=new T.Group();root.name='habitat';scene.add(root);
  if(ground)ground.visible=false;
  const direction=artDirection(plan),{palette,structure,growth,staging}=direction;
  const clock={value:0},contact={value:new T.Vector4(0,0,-1,0)};
  const still=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let anchors=[],lastEvent;
  let sky,mist,disposed=false;
  function clear(){
    root.traverse(o=>{if(o.isInstancedMesh)o.dispose();o.geometry?.dispose();o.material?.dispose();});
    root.clear();sky?.dispose();
  }
  function rebuild(shot){
    if(disposed)return;
    clear();
    const canvas=kit.renderer?.domElement;
    const ratio=canvas?.clientWidth/Math.max(1,canvas?.clientHeight)||(shot.portrait?.46:1.528);
    const {width:w,aim}=frameShot(shot,plan,ratio),h=w/ratio;
    const c=Math.cos(shot.yaw),s=Math.sin(shot.yaw),v=Math.sin(shot.elevation),u=Math.cos(shot.elevation);
    const mid=aim[0]*c-aim[2]*s,up=aim[1]*u-(aim[0]*s+aim[2]*c)*v;
    const floor=-1.72;
    const xAt=f=>mid+(f-.5)*w;
    const zAt=f=>(floor*u-up+(f-.5)*h)/v;
    const points=[...shot.slots,shot.hero].map(([x,,z])=>[c*x-s*z,s*x+c*z]);
    const back=Math.min(...points.map(p=>p[1]))-1;
    const edge=Math.min(back,zAt(staging==='gallery'?.49:staging==='enclave'?.46:.51));
    const stream=salt=>{
      let n=((plan.seed??17)^salt)>>>0;
      return ()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
    };
    const rand=stream(7813),portrait=shot.portrait;
    const side=plan.mode==='route'?(plan.mirror?-1:1):points.at(-1)[0]>mid? -1:1;
    // Ledger and trail text occupy the left side. The two centred
    // readouts need lateral negative space for the same celestial body.
    const leftCaption=plan.mode==='queue'||plan.mode==='route'||(plan.mode==='timing'&&staging==='panorama'&&ratio>=1);
    const focus=leftCaption?(portrait?.79:.54):side>0?(portrait?.16:.27):(portrait?.84:.73);
    const styled={...plan,...direction,vistaFocus:focus,horizon:.5+(up-floor*u+edge*v)/h};
    sky=vista({T,plan:styled,rand:stream(643),palette,aspect:ratio});
    scene.background=sky??new T.Color(palette.mid);
    scene.fog=new T.Fog(palette.mid,17.5,34);
    root.rotation.y=shot.yaw;
    // A finite back edge lets both a shallow path and a steep puzzle board
    // retain the distant horizon. Extra depth covers the lower portrait edge.
    const front=Math.max(6,zAt(1.12)),depth=front-edge;
    const groundPlane=new T.Mesh(new T.PlaneGeometry(w*1.15,depth),
      pavement({T,plan:styled,palette,clock,contact}));
    groundPlane.rotation.x=-Math.PI/2;groundPlane.position.set(mid,floor,edge+depth*.5);
    anchors=points.slice(0,-1).map(([x,z])=>[x-groundPlane.position.x,groundPlane.position.z-z]);
    contact.value.z=-1;
    groundPlane.name='terrain.floor';groundPlane.receiveShadow=true;root.add(groundPlane);
    const set=new T.Group(),sites=[];
    function site(kind,f,z,span,yaw=0,far=false){
      if(kind==='none')return;
      const group=new T.Group();set.add(group);
      const x=xAt(f);
      group.position.set(x,floor,z);group.rotation.y=yaw;
      group.scale.set(span,span,span*(far?.63:.87));
      const opts={T,root:group,plan:styled,palette,rand,kind};
      if(kind===structure){
        edifice(opts);
        // Fit the actual roof and rear corners below the upper frame. This
        // is measured in camera space before the set is rotated into place.
        const ext=new T.Box3().setFromObject(group);
        const rise=(ext.max.y-floor)*u+(z-ext.min.z)*v;
        const inset=portrait?.18:leftCaption&&f<.4?.175:.04;
        const room=(.5-inset)*h+up-floor*u+z*v;
        if(room>0&&rise>room){
          const fit=room/rise;
          group.scale.multiplyScalar(fit);span*=fit;
        }
      }
      else if(kind===direction.equipment)instruments(opts);
      else biota(opts);
      sites.push({kind,x,z,span});
    }
    const landmark=f=>side>0?f:1-f;
    const skyRoom=h*Math.max(.17,styled.horizon);
    const span=Math.min(w*(portrait?.58:.35),skyRoom*.94/Math.max(.64,u));
    const close=staging==='gallery',ring=staging==='enclave';
    // Ground either side of a hard horizon. Follow the material language:
    // wooden balusters, vented metal sills, masonry or eroded banks.
    const strip=new T.BoxGeometry(),pebble=new T.DodecahedronGeometry(1);
    const surface=direction.surface;
    const surfacePaint=(color,metal=0)=>new T.MeshStandardMaterial({color,roughness:metal?.35:.88,metalness:metal});
    const paints=[surfacePaint(palette.ink),surfacePaint(palette.mid),surfacePaint(palette.trim,.36)];
    const bar=(x,y,z,a,b,d,paint,geo=strip)=>{
      const mesh=new T.Mesh(geo,paints[paint]);mesh.position.set(x,floor+y,z);mesh.scale.set(a,b,d);set.add(mesh);return mesh;
    };
    const trimRand=stream(128);
    const works=surface==='alloy'||surface==='boards';
    if(works){
      const n=Math.ceil(w/1.36),step=w/n;
      bar(mid,.04,edge,w*1.02,.18,.29,0);
      for(let i=0;i<=n;i++){
        const x=xAt(i/n);
        if(surface==='boards'){
          bar(x,.25,edge,.095,.5,.10,0);
          bar(x,.48,edge,.14,.07,.15,2);
          if(i<n)for(const y of [.14,.38])bar(x+step/2,y,edge,step,.061,.055,1);
        }else{
          bar(x,.086,edge,.28,.25,.31,2);
          if(i<n)for(let j=0;j<6;j++)bar(x+step*(.21+.115*j),.15,edge,.043,.053,.16,1).rotation.y=-.26;
        }
      }
    }else if(surface!=='water'){
      for(let i=0;i<56;i++){
        const f=trimRand(),size=(.13+.47*trimRand())*(.26+Math.abs(f-focus)*1.72);
        const stone=bar(xAt(f),.02,edge+trimRand()*.24,size,size*(.2+.53*trimRand()),size*.75,i%3===1?0:1,pebble);
        stone.rotation.y=trimRand()*3.14;
      }
    }
    // Leave the playable footprints clear. Concentrate broken pieces near
    // the rim, reducing their size towards the action.
    if(!works&&surface!=='water'){
      for(let i=0;i<90;i++){
        const f=trimRand(),x=xAt(f),z=edge+trimRand()*Math.min(depth,12);
        if(points.some(([u,v])=>Math.hypot(x-u,z-v)<1.2))continue;
        const r=(.018+.12*trimRand())*(.22+Math.abs(f-.5)*2.65);
        bar(x,.01,z,r,r*(.16+.42*trimRand()),r*.77,i%3,pebble).rotation.y=trimRand()*4;
      }
    }
    const large=structure==='none'?growth:structure;
    const small=growth==='bough'?'frond':growth;
    if(close){
      site(large,landmark(portrait?.86:side<0?.62:.74),edge+.18*span,span*.91,-side*.38,true);
      site(growth,landmark(.13),edge+.16*span,span*.74,side*.68,true);
    }else if(ring){
      site(large,landmark(.83),edge+.21*span,span,-side*.52,true);
      site(growth,landmark(.09),edge+.3*span,span*.88,side*.4,true);
      site(small,landmark(.26),edge+.11*span,span*.38,.3,true);
    }else{
      site(large,landmark(.8),edge+.13*span,span*.94,-side*.29,true);
      site(growth,landmark(.03),edge+.18*span,span*.76,side*.1,true);
    }
    // Stage tools between a landmark and the action. Score the projected
    // area before adding geometry so a resize can move the workbench rather
    // than crowding a subject on the narrow axis.
    if(direction.equipment!=='none'){
      const r=Math.min(w*(portrait?.31:.205),h*(close?.32:.26)/u);
      let best;
      for(const f of [.09,.91,.31,.69,.5,.17,.83]){
        const x=xAt(f),z=edge+.45*r;
        const score=Math.min(
          // Reserve the silhouette at head height as well as the footprint.
          Math.abs(x-points.at(-1)[0])-.44*r-.98*shot.scale,
          ...points.map(([px,pz])=>Math.hypot(x-px,(pz-z)*v)-r*.45),
          ...sites.map(a=>Math.hypot(x-a.x,(z-a.z)*v)-(r+a.span)*.34)
        );
        if(!best||score>best.score)best={score,f,z};
      }
      site(direction.equipment,best.f,best.z,r,best.f<.5?.34:-.34);
    }
    // Broken silhouettes hide the back cut. Keep a gap along the light axis.
    for(let i=0;i<13;i++){
      const f=(i+rand()*.7)/12;
      if(Math.abs(f-focus)<.11||rand()<.25)continue;
      const r=span*(.11+.21*rand());
      if(sites.some(a=>Math.abs(xAt(f)-a.x)<.32*(a.span+r)))continue;
      site(small,f,edge+r*.24,r,rand()*3,true);
    }
    // Raised landings have their own physical support. Rotate into the set's
    // basis so a turn of the camera never detaches a column from its target.
    const mat=new T.MeshStandardMaterial({color:palette.mid,roughness:.91});
    const rim=new T.MeshStandardMaterial({color:palette.trim,roughness:.62});
    const cylinder=new T.CylinderGeometry(.54,.67,1,9);
    const supports=[];
    shot.slots.forEach(([,y],i)=>{
      const [x,z]=points[i],height=y-floor;
      if(height<.12)return;
      for(const [level,length,r,paint] of [[height*.5,height,1,mat],[height-.076,.095,1.16,rim],[.06,.12,1.14,mat]]){
        const o=new T.Mesh(cylinder,paint);o.position.set(x,floor+level,z);
        o.scale.set(r*shot.size,length,r*shot.size);set.add(o);
      }
      supports.push(shot.slots[i].slice());
      if(height>.6)site(small,(x-mid)/w+.5,z+.35,.39+rand()*.31,rand());
    });
    if(!supports.length){mat.dispose();rim.dispose();cylinder.dispose();}
    // Only silhouette the margins; never grow over an input target.
    for(const sign of [-1,1]){
      const span=Math.min(w*.24,h*.29);
      const f=sign===-1?.012:.988;
      const z=Math.min(11,zAt(.958));
      const gap=Math.min(...points.map(([x,b])=>Math.hypot(x-xAt(f),b-z)));
      if(gap>1.15)site(small,f,z,Math.min(span,gap-.67),sign*.48);
      if(!portrait&&gap>1.5)site(small,f-sign*.106,Math.min(10,zAt(1.015)),span*.59,rand()*2);
    }
    const lights=bake(T,set,root,styled,shot);
    groundPlane.material.userData.bakedField=surfaceMap(T,groundPlane,sites,points.slice(0,-1),lights,
      {x:xAt(focus),z:edge-3});
    if(!works)strip.dispose();
    if(works||surface==='water')pebble.dispose();
    if(surface==='water')for(const p of paints)p.dispose();
    const drift=new T.Group();drift.name='set.air';root.add(drift);
    mist=weather({T,root:drift,plan:styled,palette,rand:stream(523),width:w,height:h,
      edge,mid,floor,elevation:shot.elevation,up});
    mist.tick(0);
    root.userData={...direction,scenery:shot.scenery,layout:shot.layout,sites,supports,edge,focus};
  }
  rebuild(shot);
  return {root,reflow:rebuild,tick(t,dt,state){
    if(disposed||still||!Number.isFinite(t))return;
    const event=state?.event;
    if(event&&event!==lastEvent){
      lastEvent=event;
      const p=anchors[event.index];
      if(p&&event.kind!=='reset')contact.value.set(...p,t,state.outcome==='lost'||event.kind==='miss'?0:1);
      else contact.value.z=-1;
    }
    clock.value=t;mist.tick(t);
  },dispose(){
    if(disposed)return;
    clear();disposed=true;root.removeFromParent();
    if(ground)ground.visible=prior.visible;scene.background=prior.background;scene.fog=prior.fog;
  }};
}
