// A glacial basin, in world coordinates. The reflection camera looks out
// from below the lake, so the opposite shore meets its reflection at y=0.
const vertexShader = `
varying vec3 pos;
varying vec3 tint;
attribute vec3 shade;
void main() {
  pos = position;
  tint = shade;
  gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const pre = `
varying vec3 pos;
varying vec3 tint;
uniform float time;
uniform float fx;
uniform sampler2D noiseMap;
float grain(vec2 q) { return texture2D(noiseMap,(q+.5)/256.).r; }
float noiseField(vec2 q){
  mat2 rot = mat2(1.76,-1.06,1.06,1.76);
  float n = grain(q)*.51;
  for(int i=0;i<5;i++) {
    q = rot*q;
    n += grain(q)*(.255*exp2(-float(i)));
  }
  return n;
}
const vec3 sun = vec3(-.367,.198,-.908);
void main() {
  vec3 ray = normalize(pos-cameraPosition);
  float lightGap = length(ray-sun);
  vec3 c;
`;
const end = `
  gl_FragColor = vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const sky = `
  float h = max(.0,ray.y);
  c = mix(vec3(1.84,.76,.31),vec3(.105,.33,.69),smoothstep(-.07,.37,h));
  c = mix(c,vec3(.025,.118,.31),smoothstep(.19,.62,h));
  vec2 clouds = ray.xz/(.026+abs(ray.y))*.88+vec2(time*.011,0.);
  float haze = noiseField(clouds);
  float fleck = noiseField(clouds*2.7+haze*2.);
  float cover = smoothstep(.41,.75,haze*.73+fleck*.51)*smoothstep(.0,.09,h);
  c = mix(c,mix(vec3(2.,1.17,.68),vec3(.4,.46,.65),smoothstep(.36,.85,haze)),cover*.83);
  c += vec3(1.64,.64,.17)*exp(-lightGap*6.);
  c += vec3(5.,2.8,.82)*exp(-lightGap*23.);
  c += vec3(19.,14.,8.)*(1.-smoothstep(.026,.029,lightGap));
`;
const rock = `
  if(pos.y<0.) discard;
  vec3 N = normalize(cross(dFdx(pos),dFdy(pos)));
  if (N.y < 0.) N = -N;
  vec2 uvRock = vec2(pos.x+.45*pos.z,pos.y-.37*pos.x);
  float ledge = noiseField(uvRock*vec2(2.4,1.4));
  float veins = noiseField(uvRock*vec2(6.,19.)+ledge);
  float slope = N.y+ledge*.48+veins*.22;
  float snow = smoothstep(1.06,1.21,slope+.115*(pos.y-5.));
  float sunward = smoothstep(-.32,.47,dot(N,normalize(vec3(-1.,.54,-.17)))+.36*(veins-.5));
  vec3 stone = mix(vec3(.038,.047,.093),vec3(.41,.258,.185),sunward)*(.23+ledge+veins*.57);
  vec3 ice = mix(vec3(.21,.32,.55),vec3(2.09,1.17,.69),sunward)*(.65+.56*veins);
  c = mix(stone,ice,snow);
  float fog = exp(-max(.0,pos.y-1.)*.47);
  c = mix(c,vec3(.44,.441,.514),fog*.81);
  c += vec3(.97,.39,.13)*exp(-lightGap*6.);
`;
const forest = `
  if(pos.y<0.) discard;
  c = tint;
  float d = length(pos-cameraPosition);
  c = mix(c,vec3(.196,.308,.344),smoothstep(7.,39.,d)*.85);
  float bank = noiseField(vec2(pos.x*.44+time*.014,pos.y*1.38+.06*pos.z));
  c += vec3(.24,.30,.327)*smoothstep(.29,.72,bank)*smoothstep(11.,26.,d)*exp(-abs(pos.y)*1.36);
  c += vec3(.68,.285,.087)*exp(-lightGap*6.);
`;

const water = `
uniform sampler2D reflection;
uniform vec2 resolution;
` + pre + `
  vec2 uvWater = gl_FragCoord.xy/resolution;
  uvWater.y = 1.-uvWater.y;
  vec2 waves = vec2(pos.x*2.,pos.z*9.);
  float a = noiseField(waves+vec2(time*.27,time*.65));
  float b = noiseField(waves*1.61+vec2(-time*.31,time*.47)+a);
  float ripple = (a+b-1.)*(.18+fx*.82);
  vec2 reflected = uvWater+vec2(.009,.05)*ripple;
  vec3 image = texture2D(reflection,reflected).rgb;
  vec3 lake = mix(vec3(.009,.234,.23),vec3(.002,.06,.091),smoothstep(.12,.44,-ray.y));
  c = mix(lake,image,clamp(.88+ray.y*1.66,.25,.89));
  float glint = abs(ray.x+.367+ripple*.17);
  c += vec3(1.43,.55,.11)*exp(-glint*10.)*.3;
  c += fx*vec3(5.,2.2,.69)*exp(-glint*22.)*smoothstep(.17,.31,ripple);
  c += vec3(.027,.067,.073)*smoothstep(.06,.42,ripple);
` + end;

const fract = n => n-Math.floor(n);
const hash = (x,z) => fract(Math.sin(83.13*x+47.77*z)*13819.217);
const mix = (a,b,t) => a+(b-a)*t;
function noise(x,z) {
  const u = Math.floor(x), v = Math.floor(z);
  return mix(mix(hash(u,v),hash(u+1,v),x-u),mix(hash(u,v+1),hash(u+1,v+1),x-u),z-v);
}
const peaks = [[2,-21,10.6,1.17],[7,-24,8.8,.89],[-4,-24,8.,1.1],
    [-20,-19,7.28,.83],[-27,-18,11,.81],[18,-22,10,.78],[23,-25,11.1,.7],[-9,-31,7.4,.74]];
function elevation(x,z) {
  let h = -2;
  for (const [cx,cz,top,steep] of peaks) {
    const dx=x-cx, dz=(z-cz)*1.14;
    h = Math.max(h,top-steep*Math.sqrt(dx*dx+dz*dz));

  }
  let rough = 0;
  for (let k=1;k<=64;k*=2) {
    rough += (.43-Math.abs(noise(x*.54*k+z*.17*k,z*.41*k)-.5)*2.)/k**.78;
  }
  return h+rough*1.82;
}

// Build actual relief and pointed conifer branches once, batched by material.
export function alpineTerrain(T, fine) {
  const mountains = new T.PlaneGeometry(80,32,fine?480:215,fine?192:86);
  mountains.rotateX(-Math.PI/2).translate(0,0,-24);
  const points = mountains.attributes.position;
  for(let i=0;i<points.count;i++) points.setY(i,elevation(points.getX(i),points.getZ(i)));
  // Allocate only for the visible bank. Keep one draw call for all needles.
  const size = fine ? 1875000 : 687000;
  let verts = new Float32Array(size), colors = new Float32Array(size), offset = 0;
  let seed = 7301;
  const random = () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const face = (a,b,c,tint) => {
    if (offset+9>verts.length) {
      const grow = arr => { const next=new Float32Array(arr.length*2); next.set(arr); return next; };
      verts=grow(verts); colors=grow(colors);
    }
    verts.set(a,offset); verts.set(b,offset+3); verts.set(c,offset+6);
    colors.set(tint,offset); colors.set(tint,offset+3); colors.set(tint,offset+6);
    offset+=9;
  };
  const shore = (x,z) => {
    const d = Math.abs(x)-6.2+.31*z+1.62*Math.sin(z*.38+x*.1);
    return Math.max(-.6,d*.56+noise(x*.63,z*.54)*.82-.71,(-z-12.2)*.32+noise(x*.81,z*.37)-.47);
  };
  for(let x=-30;x<30;x+=.5) for(let z=-17;z<17;z+=.5) {
    const pt = (i,j) => [i,shore(i,j),j];
    const a=pt(x,z),b=pt(x+.5,z),c=pt(x+.5,z+.5),d=pt(x,z+.5);
    const tint = [.042,.062,.04];
    face(a,b,c,tint);face(a,c,d,tint);
  }
  for(let i=0;i<(fine?9600:3700);i++) {
    const z = random()*27-16, x = (random()-.5)*(39-z);
    const y = shore(x,z);
    if (y<.015 || Math.abs(x)>.86*(15-z)+1.5) continue;
    const h = (.37+random()**2*1.41)*(z<-9 ? .56 : 1);
    const light = (.38+random()*.7)*(.28+noise(x*.57,z*.67))*(.54+.43*Math.cos(x*.75+z*.5));
    const levels = z>0 && fine?9:5;
    for(let j=0;j<levels;j++) {
      const f = j/levels, r = h*(.19-.13*f)*(.82+.31*random());
      const tip = [x,y+h*(.35+f*.76),z];
      for(let a=0;a<5;a++) {
        const angle = (a+f)*Math.PI*.4;
        const branch = t => [x+r*Math.cos(t),y+h*(f*.88+.02+random()*.11),z+r*Math.sin(t)];
        const glow = light*(.5+f)*(.63-.47*Math.cos(angle));
        face(tip,branch(angle),branch(angle+1.36),[.007+glow*.127,.021+glow*.134,.019+glow*.036]);
      }
    }
  }
  const trees = new T.BufferGeometry();
  trees.setAttribute('position',new T.BufferAttribute(verts.subarray(0,offset),3));
  trees.setAttribute('shade',new T.BufferAttribute(colors.subarray(0,offset),3));
  return {mountains,trees};
}

export function createAlpine(canvas,T,{quality='high'}={}) {
  const fine = quality==='high';
  const renderer = new T.WebGLRenderer({canvas,antialias:fine,preserveDrawingBuffer:true});
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(39,1,.05,220);
  const mirror = camera.clone();
  const target = new T.WebGLRenderTarget(1,1);
  const texture = new T.DataTexture(Uint8Array.from({length:65536},(_,i)=>hash(i%256,i>>8)*256),256,256,T.RedFormat);
  texture.minFilter=texture.magFilter=T.LinearFilter;
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.needsUpdate=true;
  const uniforms = { time:{value:0},fx:{value:1},noiseMap:{value:texture},
    reflection:{value:target.texture},resolution:{value:new T.Vector2()} };
  function layer(geometry,fragmentShader) {
    const mesh = new T.Mesh(geometry,new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,side:T.DoubleSide}));
    scene.add(mesh);
    return mesh;
  }
  const {mountains,trees}=alpineTerrain(T,fine);
  layer(mountains,pre+rock+end);
  layer(trees,pre+forest+end);
  layer(new T.SphereGeometry(130,32,16),pre+sky+end);
  const lake = layer(new T.PlaneGeometry(90,66).rotateX(-Math.PI/2),water);
  function render(t,{exposure=1,distance=14,view='wide',effect=true,pointer=[0,0]}={}) {
    const {width,height}=canvas;
    if (uniforms.resolution.value.x!==width || uniforms.resolution.value.y!==height) renderer.setSize(width,height,false);
    renderer.toneMappingExposure=exposure;
    uniforms.time.value=t;
    uniforms.fx.value=effect?1:0;
    uniforms.resolution.value.set(width,height);
    const factor=fine ? .69 : .45;
    target.setSize(Math.max(1,Math.round(width*factor)),Math.max(1,Math.round(height*factor)));
    const high=view==='high', close=view==='close';
    const y=high?5.1:1.44;
    const aim=high?2.:2.65;
    for(const [cam,sign] of [[camera,1],[mirror,-1]]) {
      cam.aspect=width/height;
      cam.fov=(close?32:39)+Math.max(0,1-cam.aspect)*16;
      cam.position.set(.23*Math.sin(t*.11)+pointer[0]*.78,sign*y,distance-(close?3:0));
      cam.lookAt(pointer[0]*.8,sign*(aim-pointer[1]*.8),-13);
      cam.updateProjectionMatrix();
    }
    lake.visible=false;
    renderer.setRenderTarget(target);
    renderer.render(scene,mirror);
    lake.visible=true;
    renderer.setRenderTarget(null);
    renderer.render(scene,camera);
  }
  return { render, dispose() {
    for (const mesh of scene.children) { mesh.geometry.dispose(); mesh.material.dispose(); }
    texture.dispose(); target.dispose(); renderer.dispose();
  } };
}
