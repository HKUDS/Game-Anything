import {clouds} from './clouds.js'
import {constellations} from './constellations.js'
import {grass} from './grass.js'

const {sin,cos,abs,PI,max,min}=Math
const phase=2*PI/175
export function height(x,z){
 const a=z*phase,edge=min(28,max(0,abs(x)-9))
 return .41*sin(a*3+x*.18)+.29*cos(a*5-x*.27)+.1*sin(a*8+x*.6)
       +edge*(.19+.07*sin(a*2+x*.054))+.11*max(0,edge-18)*cos(a*4)
}

export function landscape(T,scene,renderer){
 const skyClouds=clouds(T,scene),stars=constellations(T,scene),field=grass(T,scene,height)
 const color=hex=>new T.Color(hex)
 const hemi=new T.HemisphereLight(0xfff6e2,0xa6a780,1.95),light=new T.DirectionalLight(0xffe0a8,1.68)
 light.position.set(-24,38,16);scene.add(hemi,light)
 const day=color(0xfff3dc),twilight=color(0xabcaff),gold=color(0xffd499)
 const air=color(0xffe4b4),blue=color(0x425d91)
 scene.fog=new T.FogExp2(air,.016)
 const uniforms={sunset:{value:0},t:{value:0},sun:{value:0},night:{value:0},air:{value:color(0xffffff)},
  zenith:{value:color(0x157cbe)},tint:{value:color(0x42989a)}}
 // Sky and solar corona are evaluated along world-space rays on a hemisphere.
 const sky=new T.Mesh(new T.SphereGeometry(216,52,32),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,uniforms,
  vertexShader:`varying vec3 ray;
    void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 ray;uniform float sun,t,night,sunset;uniform vec3 air,zenith;
   void main(){
    vec3 v=normalize(ray),light=normalize(vec3(-.215+.18*sunset,.249-.079*sunset,-1.));
    float h=smoothstep(.012,.405,v.y);
    vec3 sky=mix(air,zenith,pow(h,.58));
    vec3 offset=v-light;
    float a=atan(offset.y,offset.x),r=length(offset);
    r/=1.+1.06*sunset;
    float corona=.51+.17*sin(14.*a+.06*t)+.16*cos(28.*a)+.13*sin(19.*a-.11*t);
    float band=sin(510.*r+1.3*sin(91.*r+4.*a)+sin(8.*a+t*.32))*exp(-8.*r);
    sky+=vec3(1.,.63,.21)*sun*(.82*exp(-11.*r)+(.17*corona+.024*band)*exp(-4.*r));
    sky=mix(sky,vec3(1.,.96,.69)+.025*band,(1.-smoothstep(.052,.055,r))*sun);
    gl_FragColor=vec4(sky,1.);
   }`
 }))
 sky.renderOrder=-200;scene.add(sky)
 // Two folded mountain ranges occupy different depths beyond the rolling valley.
 const ranges=[]
 for(let k=0;k<2;k++){
  const g=new T.PlaneGeometry(374,1,280,20),p=g.attributes.position
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),h=p.getY(i)+.5,a=x*.057+k*3.2
   const peak=8+10*k+4*sin(a)+3.8*cos(1.85*a)+1.6*sin(4.53*a)+.68*cos(12.7*a)+.47*sin(25*a)
   p.setXYZ(i,x,-7+h*(peak+7-5*Math.exp(-x*x/480)),-70-43*k-30*h+5*sin(a*2+h*6)+2*cos(a*4+h*3))
  }
  g.computeVertexNormals()
  const range=new T.Mesh(g,new T.ShaderMaterial({
    uniforms:{...uniforms,layer:{value:k}},side:T.DoubleSide,
    vertexShader:`varying vec3 pos;varying vec3 n;void main(){
     pos=position;n=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader:`varying vec3 pos;varying vec3 n;uniform vec3 air,tint;uniform float layer,night;
    void main(){
     float ridge=pos.x*.64+pos.y*.72+sin(pos.x*.26+pos.y*.27);
     float streak=.033*sin(6.*ridge+pos.x)+.036*cos(2.*ridge+pos.y*2.);
     float light=.51+.39*dot(normalize(n),normalize(vec3(-.72,.44,.5)))+streak;
     vec3 hue=mix(vec3(.10,.265,.36),vec3(.36,.53,.54),light);
     hue=mix(hue,tint,.13);
     hue=mix(hue,vec3(.035,.10,.244)+light*vec3(.07,.12,.18),night);
     float mist=1.-smoothstep(-4.,14.+layer*8.,pos.y);
     gl_FragColor=vec4(mix(hue,air,.06+.23*layer+.59*mist),1.);
    }`
  }))
  range.renderOrder=-90+k;scene.add(range);ranges.push(range)
 }
 // All ground geometry and planted roots use the same periodic height field.
 const groundMaterial=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
 const terrain=new T.PlaneGeometry(224,175,198,175)
 terrain.rotateX(-PI/2)
 const p=terrain.attributes.position,colors=[]
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),z=p.getZ(i)-87.5
  p.setXYZ(i,x,height(x,z)-.1,z)
  const v=.79+.17*sin(x*.62+sin(z*.25))+.09*cos(z*1.3+x*.4)+.065*sin(i*43)
  colors.push(v,v*.99,v*.86)
 }
 terrain.setAttribute('color',new T.Float32BufferAttribute(colors,3));terrain.computeVertexNormals()
 const valley=[0,1].map(()=>{const m=new T.Mesh(terrain,groundMaterial);scene.add(m);return m})
 // Reflect the live sky and valley settlement. The reduced render target
 // is used only over water. Its contents never come from the gallery.
 const reflection=new T.WebGLRenderTarget(512,320)
 const mirror=new T.PerspectiveCamera()
 uniforms.reflected={value:reflection.texture}
 const river=new T.Mesh(new T.PlaneGeometry(36,142,96,210),new T.ShaderMaterial({
  uniforms,side:T.DoubleSide,
  vertexShader:`varying vec3 wp;varying vec4 clip;uniform float t;
    void main(){
      wp=(modelMatrix*vec4(position,1.)).xyz;
      wp.y+=.038*sin(wp.z*2.2+wp.x*.74+t)+.025*sin(wp.x*2.4-wp.z*3.1+t*1.8);
      clip=projectionMatrix*viewMatrix*vec4(wp,1.);gl_Position=clip;
    }`,
  fragmentShader:`varying vec3 wp;varying vec4 clip;uniform sampler2D reflected;uniform float night,t;uniform vec3 air,tint;
   void main(){
    vec3 ray=wp-cameraPosition;
    float d=length(ray);
    float bend=sin(wp.x*.85+wp.z*.42+t*.38)+.7*cos(wp.z*.91-wp.x*.44);
    float swirl=bend+.36*cos(wp.x*2.6+wp.z*.62+t*.6)+.26*sin(wp.x*4.3-t);
    float ripple=sin(wp.z*5.4+3.1*swirl+t)+.62*cos(wp.z*14.+bend*4.-t);
    vec2 uv=clip.xy/clip.w*vec2(.5,-.5)+.5;
    uv+=vec2(swirl*.008,ripple*.022+.012*bend);
    vec3 reflectedSky=texture2D(reflected,clamp(uv,.003,.997)).rgb;
    float gold=pow(max(0.,cos(wp.x*1.08+.43*bend)),7.);
    vec3 sky=mix(mix(vec3(.14,.56,.58),tint,.35),vec3(.046,.16,.34),night);
    vec3 c=mix(sky,air,.55*pow(1.+normalize(ray).y,4.));
    c=mix(c,reflectedSky,.63);
    // Broken vertical trails under the gas lamps, interrupted by wave crests.
    float bank=abs(ray.x/max(1.,-ray.z));
    float glint=pow(max(0.,cos(38.*bank+.31*bend+.23*ripple)),9.);
    float trail=glint*smoothstep(.04,.145,bank)*smoothstep(4.,14.,d);
    c+=night*vec3(1.,.72,.14)*trail*(.36+.92*smoothstep(-.4,1.22,ripple));
    c+=ripple*.023+smoothstep(.99,1.61,ripple)*(vec3(.055,.09,.11)+vec3(1.,.73,.21)*gold);
    gl_FragColor=vec4(mix(c,air,smoothstep(26.,99.,d)),1.);
   }`
 }))
 river.geometry.rotateX(-PI/2);scene.add(river)
 const riverBed=river.geometry.attributes.position
 let lastRow,hasWater
 const grassGreen=color(0x74914e),wheatGold=color(0xd8a239),dusk=color(0x283e64)
 const ochre=color(0xffba26),storm=color(0x0b3472),lapis=color(0x084485)
 const teal=color(0x49aaa9),azure=color(0x177ec5),indigo=color(0x0d285c)
 return (t,z,camera,s)=>{
  const {night,water,wheat,sun,haze,palette:[upper,shade,bright,accent]}=s
  const glow=sun
  uniforms.sunset.value=s.sunset
  uniforms.t.value=t;uniforms.night.value=night;uniforms.sun.value=glow
  sky.position.copy(camera.position)
  scene.fog.color.copy(air).lerp(bright,.21).lerp(haze,.13).lerp(blue,s.storm*.82).lerp(ochre,s.sunset).lerp(blue,night)
  uniforms.air.value.copy(scene.fog.color).convertLinearToSRGB()
  uniforms.zenith.value.copy(azure).lerp(upper,.25).lerp(teal,s.blossom).lerp(lapis,s.house).lerp(storm,s.storm).lerp(ochre,s.sunset).lerp(indigo,night).convertLinearToSRGB()
  uniforms.tint.value.copy(upper).convertLinearToSRGB()
  hemi.color.copy(day).lerp(bright,.31).lerp(twilight,night);hemi.intensity=1.72-night*.85
  hemi.groundColor.copy(shade)
  light.color.copy(day).lerp(gold,glow).lerp(twilight,night);light.intensity=2.05-.77*night
  ranges.forEach((m,k)=>{
    m.position.set(sin(z*.014+k)*9,-10*s.sunset-6*s.house,z)
  })
  valley.forEach((mesh,k)=>mesh.position.z=-175*(Math.floor((-z-16)/175)+k))
  groundMaterial.color.copy(grassGreen).lerp(accent,.31).lerp(wheatGold,wheat).lerp(ochre,s.house*.56).lerp(dusk,night*.75)
  const row=Math.floor(z*210/142)
  if(lastRow!==row){
   lastRow=row
   river.position.z=row*142/210-56
   hasWater=false
   for(let i=0;i<riverBed.count;i+=97){
    const level=s.sample(-river.position.z-riverBed.getZ(i),'water')
    hasWater||=level>.01
    for(let j=i;j<i+97;j++)riverBed.setY(j,-1.1+2.01*level)
   }
   riverBed.needsUpdate=true
  }
  river.visible=hasWater
  field(t,z,s.sample,accent,night)
  skyClouds(t,z,(1-night)*(.89-.85*s.blossom-.43*s.sunflower-.74*s.sunset-.79*s.house-.56*s.storm))
  stars(t,z,night,s.swirl)
  if(river.visible){
   mirror.copy(camera,false)
   mirror.position.y=1.82-camera.position.y
   mirror.rotation.set(-camera.rotation.x,camera.rotation.y,-camera.rotation.z,'YXZ')
   river.visible=false
   for(const mesh of valley)mesh.visible=false
   renderer.setRenderTarget(reflection)
   renderer.render(scene,mirror)
   renderer.setRenderTarget(null)
   for(const mesh of valley)mesh.visible=true
   river.visible=true
  }
 }
}
