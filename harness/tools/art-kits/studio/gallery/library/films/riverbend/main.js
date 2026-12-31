import * as T from '../../../../../../../../modes/guided/starters/3d/game/assets/three/three.module.js';
const {sin,cos,abs,pow,max,min,floor}=Math;
const lerp=(a,b,t)=>a+(b-a)*t;
function hash(x,y){let h=Math.imul(x,374761393)^Math.imul(y,668265263);h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967296;}
function noise(x,y){const i=floor(x),j=floor(y);let u=x-i,v=y-j;u=u*u*(3-2*u);v=v*v*(3-2*v);return lerp(lerp(hash(i,j),hash(i+1,j),u),lerp(hash(i,j+1),hash(i+1,j+1),u),v)}
function fb(x,y,n=7){let s=0,a=.5;for(let i=0;i<n;i++){s+=a*noise(x,y);x=x*2.04+3;y=y*2.03-7;a*=.51}return s;}
const river=z=>2250*sin(z/3950)+870*sin(z/2140+.36);
function height(x,z){
 const dist=abs(x-river(z)),w=510+145*sin(z/4000+1.5)+60*(noise(z/230,2)-.5);
 if(dist<w)return -24;
 const dx=dist-w;
 const rock=fb(x/1600,z/1700),ridge=1-abs(noise(x/2550,z/2700)*2-1);
 let h=(310+1450*pow(rock,1.35)+540*ridge)*pow(min(1,dx/1770),.82);
 h+=(58*fb(x/190,z/220)+42*fb(x/72,z/85))*min(1,dx/200);
 return h;
}
const shared=`
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float fbm(vec2 p){return ns(p)*.5+ns(p*2.03+5.2)*.26+ns(p*4.17-1.3)*.13+ns(p*8.3+8.6)*.065+ns(p*16.7)*.033;}
vec3 sunDir=normalize(vec3(-.47,.49,-.57));
vec3 atmosphere(vec3 col,vec3 p){float dis=length(cameraPosition-p);float mist=1.-exp(-dis*.000033);vec3 fog=vec3(.63,.72,.78)+vec3(.2,.09,-.03)*pow(max(0.,dot(normalize(p-cameraPosition),sunDir)),8.);return mix(col,fog,mist);}
`;
export function movie(w,h){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(47,w/h,10,80000);
 const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});renderer.setSize(w,h,false);renderer.outputColorSpace=T.SRGBColorSpace;
 const light=new T.HemisphereLight(0xa5c5dc,0x535444,2.2);scene.add(light);
 const geometry=new T.PlaneGeometry(42000,54000,944,1104);geometry.rotateX(-Math.PI/2);geometry.translate(0,0,-11000);
 const pos=geometry.attributes.position;
 for(let i=0;i<pos.count;i++){let x=pos.getX(i),z=pos.getZ(i);pos.setY(i,height(x,z));}
 geometry.computeVertexNormals();
 geometry.setAttribute('shade',new T.Float32BufferAttribute(Array.from({length:pos.count},(_,i)=>{const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);if(y<1)return 1;let v=1;for(const d of [120,300,620,1120,1920]){const h=height(x-.61*d,z-.74*d);v=min(v,max(.15,min(1,.4+(y+d*.53-h)/170)))}return v}),1));
 const terrain=new T.ShaderMaterial({vertexShader:`attribute float shade;varying float sh;varying vec3 wp,nr;void main(){sh=shade;wp=(modelMatrix*vec4(position,1.)).xyz;nr=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:shared+`varying float sh;varying vec3 wp,nr;
 void main(){
 vec3 N=normalize(nr);
 float canopy=fbm(wp.xz*.105)*5.5+ns(wp.xz*.32)*1.8;
 vec3 sx=dFdx(wp),sy=dFdy(wp),r1=cross(sy,N),r2=cross(N,sx);float det=dot(sx,r1);
 vec3 surf=dFdx(canopy)*r1+dFdy(canopy)*r2;
 N=normalize(abs(det)*N-sign(det)*surf*.49);
 float fine=ns(wp.xz*.079),grain=ns(wp.xz*.42),n=fbm(wp.xz*.019),m=fbm(wp.xz*.0024);
 float steep=1.-max(0.,N.y),rock=smoothstep(.18,.52,steep);
 float stratum=.62+.63*fbm(vec2(wp.x*.041+wp.y*.013,wp.y*.027+wp.z*.003));
 vec3 stone=mix(vec3(.2,.2,.18),vec3(.51,.48,.4),n)*stratum;
 stone*=.68+.59*ns(wp.xz*vec2(.1,.014)+vec2(wp.y*.007,0.));
 vec3 trees=mix(vec3(.034,.069,.043),vec3(.13,.19,.075),m)*(.48+.67*n+.39*fine);
 trees+=vec3(.043,.04,.007)*smoothstep(.72,.83,fine)*ns(wp.xz*.014);
 vec3 col=mix(trees,stone,rock);
 float bank=1.-smoothstep(14.,43.,wp.y);
 col=mix(col,vec3(.3,.32,.26)*(.68+.5*fine),bank);
 float diffuse=max(0.,dot(N,sunDir));
 float ambient=.19+.24*N.y;
 col*=vec3(.73,.86,1.02)*ambient+vec3(1.72,1.42,1.03)*diffuse*sh;
 col*=.83+.23*grain;
 float crag=ns(wp.xz*vec2(.04,.004)+wp.y*.001);
 col*=.78+.22*smoothstep(.14,.66,crag);
 col=atmosphere(col,wp);
 gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
 }`});
 scene.add(new T.Mesh(geometry,terrain));
 const time={value:0};
 const mirror=new T.PerspectiveCamera(),reflected=new T.WebGLRenderTarget(960,540),mirrorProjection={value:new T.Matrix4()};
 const bias=new T.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1);
 const water=new T.Mesh(new T.PlaneGeometry(54000,64000).rotateX(-Math.PI/2),new T.ShaderMaterial({uniforms:{time,reflection:{value:reflected.texture},mirrorProjection},vertexShader:`varying vec3 wp;varying vec4 reflectionUV;uniform mat4 mirrorProjection;void main(){wp=(modelMatrix*vec4(position,1.)).xyz;reflectionUV=mirrorProjection*vec4(wp,1.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:shared+`uniform float time;varying vec3 wp;varying vec4 reflectionUV;uniform sampler2D reflection;
 void main(){
 vec2 p=wp.xz;float a=fbm(p*vec2(.021,.055)+vec2(time*.067,-time*.21));
 float b=fbm(p*vec2(.049,.14)-vec2(time*.02,time*.25));
 vec3 n=normalize(vec3((a-.5)*.075,1.,(b-.5)*.1));
 vec3 eye=normalize(cameraPosition-wp);float facing=max(0.,dot(n,eye));
 vec2 uv=reflectionUV.xy/reflectionUV.w;vec3 sky=texture2D(reflection,uv+vec2(a-.5,b-.5)*.0011).rgb;vec3 col=mix(vec3(.018,.11,.108),sky,pow(1.-facing,3.3)*.89+.14);
 float streak=pow(max(0.,1.-abs((a*.67+b*.33)-.51)*39.),3.);
 col+=(.012+.02*(1.-facing))*streak;
 vec3 refl=reflect(-eye,n);float sunshine=pow(max(0.,dot(refl,sunDir)),95.);
 col+=vec3(1.2,.84,.4)*sunshine*(.25+.75*ns(p*.17));
 col=atmosphere(col,wp);gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
 }`}));water.position.set(0,-2,-11000);scene.add(water);
 const sky=new T.Mesh(new T.SphereGeometry(65000,32,20),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,
 vertexShader:`varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:shared+`varying vec3 ray;void main(){vec3 d=normalize(ray);float h=smoothstep(-.04,.78,d.y);vec3 col=mix(vec3(.79,.82,.81),vec3(.24,.45,.65),h);float sun=dot(d,sunDir);col+=vec3(.7,.37,.13)*pow(max(0.,sun),18.);vec2 p=d.xz/(max(.02,d.y)+.11);float cloud=fbm(p*vec2(1.3,4.));col=mix(col,vec3(.88,.9,.89),smoothstep(.57,.73,cloud)*.38);gl_FragColor=vec4(col,1.);#include <colorspace_fragment>}`.replace(';#include',';\n#include')}));scene.add(sky);
 // Tiny river craft gives the landscape a measurable human scale.
 const boat=new T.Group(),material=new T.MeshStandardMaterial({color:0xdbd8c3,roughness:.7});
 const hull=new T.Mesh(new T.BoxGeometry(7,2.6,24),new T.MeshStandardMaterial({color:0x333e42}));boat.add(hull);
 const cab=new T.Mesh(new T.BoxGeometry(5.4,3,11),material);cab.position.set(0,2,-2);boat.add(cab);
 const windows=new T.Mesh(new T.BoxGeometry(5.46,1.2,8.5),new T.MeshStandardMaterial({color:0x234752}));windows.position.set(0,2.3,-1);boat.add(windows);scene.add(boat);
 return {frame(t,i=0,u=t/12){
  const s=u*u*(3-2*u),z=6200-810*u;
  camera.position.set(2810-270*u,2300+64*sin(u*Math.PI),z);
  camera.lookAt(-870-110*s,160,-3510-590*u);camera.fov=47-1.8*s;camera.updateProjectionMatrix();
  time.value=t;const bz=-650-t*7;boat.position.set(river(bz)-80,1.6,bz);boat.rotation.y=Math.atan2((river(bz+1)-river(bz-1))*.5,1);
  sky.position.copy(camera.position);
  mirror.position.copy(camera.position);mirror.position.y=-camera.position.y;
  mirror.up.set(0,-1,0);mirror.lookAt(-870-110*s,-160,-3510-590*u);mirror.projectionMatrix.copy(camera.projectionMatrix);mirror.updateMatrixWorld();
  mirrorProjection.value.copy(bias).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);
  water.visible=false;sky.position.copy(mirror.position);renderer.setRenderTarget(reflected);renderer.render(scene,mirror);
  water.visible=true;sky.position.copy(camera.position);renderer.setRenderTarget(null);renderer.render(scene,camera);return renderer.domElement;
 }};
}
