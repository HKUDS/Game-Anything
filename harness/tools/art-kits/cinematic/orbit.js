// Hand-authored silhouettes in degrees. A procedural displacement field adds subpixel coastline
// detail, so these are scenic approximations rather than navigational or geographic data.
const continents = [
  [[-17,15],[-9,28],[-5,36],[11,37],[12,33],[20,32],[23,33],[32,31],[35,24],[43,12],[51,12],[48,5],[41,-2],[40,-11],[35,-19],[36,-23],[31,-30],[20,-35],[16,-29],[12,-18],[14,-11],[9,-4],[10,4],[2,6],[-6,5],[-12,8]],
  [[44,-25],[44,-17],[50,-12],[50,-17],[47,-25]],
  [[-9,36],[-9,44],[-1,44],[-5,48],[6,54],[10,55],[12,51],[18,56],[24,60],[24,66],[18,61],[13,55],[5,59],[14,67],[27,71],[41,68],[35,64],[57,69],[68,72],[77,69],[99,76],[113,73],[143,73],[160,69],[179,67],[179,63],[161,58],[158,51],[151,60],[137,56],[140,49],[127,35],[124,40],[120,38],[124,31],[117,23],[109,21],[110,15],[105,10],[100,13],[104,2],[101,3],[96,15],[90,22],[81,16],[77,8],[73,15],[68,23],[59,25],[52,27],[48,30],[51,24],[57,24],[60,22],[57,17],[44,12],[37,22],[34,30],[35,35],[28,37],[24,35],[20,39],[14,45],[18,40],[16,38],[8,44],[3,42],[-1,37]],
  [[-6,50],[-4,56],[-6,58],[-3,59],[1,52]], [[-11,51],[-10,55],[-6,55],[-6,52]],
  [[130,31],[142,42],[145,44],[141,35]],[[95,6],[104,0],[106,-6],[101,-3]],
  [[109,1],[116,7],[119,2],[116,-4],[110,-3]],[[107,-6],[116,-8],[114,-9],[106,-8]],
  [[113,-23],[115,-34],[124,-34],[132,-31],[137,-35],[146,-39],[153,-28],[145,-15],[142,-10],[140,-18],[133,-12],[123,-16]],
  [[-81,8],[-73,12],[-62,10],[-49,1],[-35,-6],[-41,-20],[-53,-33],[-63,-43],[-66,-54],[-74,-52],[-71,-36],[-70,-19],[-81,-5]],
  [[-168,68],[-143,71],[-131,69],[-91,73],[-79,63],[-65,60],[-54,50],[-71,43],[-76,35],[-81,25],[-85,30],[-96,27],[-94,19],[-87,21],[-83,11],[-78,8],[-93,14],[-106,22],[-123,40],[-125,50],[-150,60],[-165,54]],
  [[-73,78],[-62,81],[-19,82],[-22,71],[-46,59],[-55,65]],
];

// Rasterize the coast once, then reuse its red channel as a land mask. GBA hold uncorrelated noise.
export function earthAtlas(THREE) {
  const w = 1024, h = 512, data = new Uint8Array(w*h*4);
  let state = 8723;
  for (let i=0; i<data.length; i+=4) {
    state = (Math.imul(1664525,state)+1013904223) >>> 0;
    data[i+1]=state>>>24; data[i+2]=state>>>16; data[i+3]=state>>>8;
  }
  for (const polygon of continents) for (let y=0; y<h; y++) {
    const latitude = 180*((y+0.5)/h-0.5), hits=[];
    for(let i=0; i<polygon.length; i++) {
      const [a,b]=polygon[i], [c,d]=polygon[(i+1)%polygon.length];
      if ((b>latitude)!==(d>latitude)) hits.push(((a+(c-a)*(latitude-b)/(d-b))/360+0.5)*w);
    }
    hits.sort((a,b)=>a-b);
    for(let i=0; i<hits.length; i+=2) {
      for(let x=Math.ceil(hits[i]); x<hits[i+1]; x++) data[4*(y*w+x)]=255;
    }
  }
  const atlas = new THREE.DataTexture(data,w,h);
  atlas.wrapS=atlas.wrapT=THREE.RepeatWrapping;
  atlas.minFilter=atlas.magFilter=THREE.LinearFilter;
  atlas.needsUpdate=true;
  return atlas;
}

const fragment = `
uniform sampler2D atlas;
uniform vec2 resolution,mouse;
uniform float time, exposure, radius, tilt, fx;
const float PI = 3.14159265;

vec3 noise3(vec2 p){
  vec2 f=fract(p); f=f*f*(3.-2.*f);
  return texture2D(atlas,(floor(p)+f+.5)/vec2(1024.,512.)).gba;
}
float field(vec2 p){
  float f=0., a=.51;
  for(int i=0;i<OCTAVES;i++){
    f+=a*noise3(p).x;
    p=mat2(1.64,-1.22,1.22,1.64)*p+31.53;
    a*=.51;
  }
  return f;
}
mat2 rotate(float a) {
  return mat2(cos(a),sin(a),-sin(a),cos(a));
}
vec3 stars(vec2 p,float scale) {
  p*=scale;
  vec3 rnd=noise3(floor(p));
  vec2 q=fract(p)-.15-.7*rnd.xy;
  return mix(vec3(.45,.66,1.),vec3(1.,.79,.56),rnd.y)*smoothstep(.936,1.,rnd.z)*exp(-dot(q,q)*190.);
}
void main(){
  vec2 uv=(gl_FragCoord.xy-.5*resolution)/resolution.y;
  vec2 center=vec2(-.19+.1*mouse.x,.166-radius-.1*mouse.y);
  vec2 p=(uv-center)/radius;
  float r=length(p), altitude=(r-1.)*radius;
  vec2 sunDir=normalize(vec2(.248+.034*sin(time*.12),1.));
  vec2 delta=uv-center-radius*sunDir;
  float sunDist=length(delta), sunrise=exp(-3.*sunDist);
  float aa=1./resolution.y;
  vec3 sky=vec3(.004,.009,.024)+stars(uv,76.)*.52+stars(uv,184.)*.17;
  sky+=vec3(.055,.103,.21)*pow(field(uv*4.5),3.)*fx;
  vec3 ice=vec3(.52,.71,.93);
  vec3 color=sky;
  if(altitude<aa){
    vec3 n=vec3(p,sqrt(max(0.,1.-r*r)));
    vec3 light=normalize(vec3(sunDir,-.78));
    float day=dot(n,light);
    vec3 globe=n;
    globe.xy=rotate(-.29)*globe.xy;
    globe.yz=rotate(.18+tilt)*globe.yz;
    vec2 ll=vec2(atan(globe.x,globe.z)/(2.*PI)+.56+time*.0012,asin(clamp(globe.y,-1.,1.))/PI+.5);
    vec2 q=ll*vec2(2.,1.);
    vec2 displacement=(noise3(q*38.).xy-.5)*.012+(noise3(q*145.).xy-.5)*.005;
    float land=texture2D(atlas,ll+displacement).r;
    float detail=field(q*130.);
    float arid=smoothstep(.08,.145,abs(ll.y-.5)+.08*(detail-.5))*(1.-smoothstep(.16,.235,abs(ll.y-.5)));
    vec3 rock=mix(vec3(.042,.113,.075),vec3(.66,.38,.17),arid)*(.51+detail);
    vec3 ocean=mix(vec3(.002,.022,.068),vec3(.018,.124,.23),detail*detail);
    vec3 ground=mix(ocean,rock,land);
    ground=mix(ground,ice,smoothstep(.392,.435,abs(ll.y-.5)+.049*(detail-.5)));
    vec2 weather=q*19.+vec2(time*.032,0.);
    vec2 vortex=weather-vec2(26.1,13.1);
    weather+=rotate(3.7*exp(-dot(vortex,vortex)*1.65))*vortex-vortex;
    weather.y+=sin(weather.x*.9+.51)*.32;
    weather+=(noise3(weather).yz-.5)*.52;
    float vapor=field(weather*vec2(1.,2.2));
    float cloud=smoothstep(.43,.735,vapor+.14*(detail-.5));
    float shadow=smoothstep(.45,.69,vapor);
    vec3 daylight=mix(ground*(1.-.37*shadow),vec3(.99,.975,.95)*(.63+.52*detail),cloud);
    vec3 glow=mix(vec3(1.,.37,.13),vec3(1.,.93,.83),smoothstep(-.03,.33,day));
    color=daylight*(.019+max(0.,day)*1.42)*glow;
    float night=1.-smoothstep(-.22,.08,day);
    float population=smoothstep(.46,.71,field(q*50.))*(1.-smoothstep(.26,.37,abs(ll.y-.5)));
    float lights=pow(noise3(q*720.).y,11.)+pow(noise3(q*2860.).z,9.);
    color+=night*land*population*(1.-.92*cloud)*vec3(1.,.45,.126)*(lights*3.1+.046);
    float spec=pow(max(0.,dot(reflect(-light,n),vec3(0.,0.,1.))),130.);
    color+=spec*(1.-cloud)*(1.-land)*vec3(1.,.67,.26)*2.;
    float limb=pow(1.-n.z,3.);
    color+=vec3(.034,.21,.57)*limb*(.37+max(day,0.));
    color=mix(color,sky,smoothstep(-aa,aa,altitude));
  }
  float rim=exp(-abs(altitude)*88.)+.22*exp(-abs(altitude)*26.);
  color+=rim*mix(vec3(.07,.38,1.),vec3(1.,.49,.13),sunrise)*(.63+sunrise);
  float disc=(1.-smoothstep(.019,.022,sunDist))*smoothstep(-.002,.002,altitude);
  float flare=.37*exp(-sunDist*9.)+.13*exp(-sunDist*3.)+.0017/(sunDist*sunDist+.00035);
  flare+=.33*exp(-abs(dot(delta,sunDir))*284.-abs(delta.x)*4.);
  color+=vec3(1.,.49,.17)*(disc*12.+fx*flare);
  color=vec3(1.)-exp(-color*exposure);
  gl_FragColor=vec4(pow(color,vec3(.454545)),1.);
}`;

export function createOrbit(canvas, THREE, { quality='high' }={}) {
  const renderer = new THREE.WebGLRenderer({canvas, preserveDrawingBuffer:true});
  const scene = new THREE.Scene(), camera = new THREE.Camera();
  const atlas = earthAtlas(THREE);
  const uniforms={
    atlas:{value:atlas}, resolution:{value:new THREE.Vector2()}, mouse:{value:new THREE.Vector2()},
    time:{value:0}, exposure:{value:1}, radius:{value:1}, tilt:{value:0}, fx:{value:1},
  };
  const geometry = new THREE.PlaneGeometry(2,2);
  const material = new THREE.ShaderMaterial({
    uniforms, defines:{OCTAVES:quality==='high'?7:4},
    vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:fragment, depthWrite:false, depthTest:false,
  });
  const quad=new THREE.Mesh(geometry,material);
  quad.frustumCulled=false;
  scene.add(quad);
  return {
    render(t,{exposure=1,distance=14,view='wide',effect=true,pointer=[0,0]}={}) {
      renderer.setViewport(0,0,canvas.width,canvas.height);
      uniforms.resolution.value.set(canvas.width,canvas.height);
      uniforms.mouse.value.set(...pointer);
      uniforms.time.value=t;
      uniforms.exposure.value=exposure;
      uniforms.radius.value=(view==='close'?2.2:view==='high'?.76:1.23)*14/distance;
      uniforms.tilt.value=view==='high'?.48:0;
      uniforms.fx.value=effect?1:0;
      renderer.render(scene,camera);
      return null;
    },
    dispose() { atlas.dispose(); geometry.dispose(); material.dispose(); renderer.dispose(); },
  };
}
