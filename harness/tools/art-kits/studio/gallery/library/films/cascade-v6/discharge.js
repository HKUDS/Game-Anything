// Each particle is a parcel of liquid. Birth time and position across the lip
// sample a continuous velocity field. Renew the seeds on each transit.
export function discharge(T,w,h,clock,lib,field,depth){
 const layer=new T.Scene();
 const optical=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,depthBuffer:false});
 const geometry=new T.BufferGeometry();
 const count=989200;
 geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(count*3),3));
 const mat=new T.ShaderMaterial({uniforms:{clock,field,depth:{value:depth}},
 transparent:true,blending:T.AdditiveBlending,depthWrite:false,depthTest:false,
 vertexShader:lib+`
 varying vec4 plume;
 varying vec2 axis;
 float hash(uint v){
   v^=v>>16;v*=0x7feb352du;v^=v>>15;v*=0x846ca68bu;v^=v>>16;
   return float(v)*2.32830644e-10;
 }
 void main(){
   uint id=uint(gl_VertexID);
   float phase=clock/2.57+hash(id+8913u);
   float t=fract(phase)*2.57;
   uint seed=id*41u+uint(floor(phase))*1414329u;
   float born=clock-t;
   float u=hash(seed)*2.-1.;
   float z=hash(seed+1u)-.5;
   float scale=hash(seed+2u);
   float loose=pow(hash(seed+3u),4.);
   float j=hash(seed+4u)+hash(seed+5u)+hash(seed+6u)-1.5;
   vec2 a=vec2(1.83*u+z*.92,1.15*born);
   float head=fb(a+8.4);
   float eddy=fb(a*2.5+vec2(2.4,11.81))-.5;
   float shear=fb(vec2(u*8.8+z*2.4,born*12.))-.5;
   float gust=fb(vec2(1.23*born,3.1))-.5;
   float run=fb(vec2(1.19*born+1.82*u,z*.32+5.1));
   float fold=fb(vec2(born*2.7+u*.47,u*3.4+z*.23));
   float cleft=smoothstep(.26,.55,fold+.14*(run-.5));
   float surging=fb(vec2(u*1.42+.84*z,1.62*born+9.));
   float bend=fb(vec2(born*1.32+1.3,2.06*u+1.08*z))-.5;
   float burst=smoothstep(.39,.8,fb(vec2(2.51*born,2.71*u+z*.37)));
   float core=1.-smoothstep(.18,.69,abs(u));
   float vx=.068*u+(.53*eddy+.29*shear+.32*bend+.29*(run-.5)+.135*(fold-.5))*(1.-.46*core)+.178*gust;
   vx+=.46*burst*burst*(.47+u)*(1.-.51*core)+.28*min(0.,u+.53)*surging;
   float vy=.93+head*.39+.21*z+.12*j;
   float drag=loose*.36;
   float drop=vy*t+4.905*t*t*(1.-.28*drag*t);
   float age=smoothstep(.3,1.63,t);
   float bias=-.354+(.368+.225*gust)*u+.097*bend;
   float drift=.027+loose*(.31+scale*.43);
   float spread=.024+.112*age+.193*loose;
   float x=bias+vx*t+t*t*drift+j*spread*t;
   float y=15.-drop;
   float d=-.06+z*(.66+.38*t)+.35*t*eddy+.15*j*t;
   vec2 velocity=vec2(vx+2.*drift*t+j*spread,vy+9.81*t);
   float attenuation=.68+.38*smoothstep(3.7,8.5,y);
   if(y<4.25){
    // Intersect the trajectory with the wet shelf. Keep the incident
    // momentum and the packet's original birth time after deflection.
    float ti=1.39;
    float px=0.,pz=0.,shelf=0.;
    for(int l=0;l<3;l++){
     px=bias+vx*ti+ti*ti*drift+j*(.014+.104*smoothstep(.3,1.63,ti)+.193*loose)*ti;
     pz=-.06+z*(.66+.38*ti)+.35*ti*eddy+.15*j*ti;
     shelf=3.84+.17*px+.13*sin(5.2*px+2.3*pz)+.081*cos(8.2*pz-1.9*px);
     ti+=(15.-shelf-vy*ti-4.905*ti*ti*(1.-.28*drag*ti))/(vy+9.81*ti*(1.-.42*drag*ti));
    }
    float s=t-ti;
    if(s>0.){
     float g=hash(seed+11u),h=hash(seed+12u);
     float scatter=smoothstep(.59,.98,g);
     float route=smoothstep(-.5,.6,px);
     float incoming=vy+9.81*ti*(1.-.42*drag*ti);
     float outX=-incoming*(.173+.116*route+.044*sin(4.1*pz))+.42*vx+scatter*(h-.39)*5.;
     float outY=-1.26+.92*eddy+.52*j+scatter*(1.1+3.06*h);
     float outZ=.51+1.16*route+z*1.14+scatter*cos(25.*h)*2.96;
     x=px+outX*s;
     y=shelf+outY*s-4.905*s*s;
     d=pz+outZ*s;
     velocity=vec2(outX,9.81*s-outY);
     attenuation=(.8+.77*scatter)*(.25+.75*smoothstep(-.29,.4,y))*(1.-smoothstep(.47,1.12,s));
    }
   }
   vec4 mv=viewMatrix*vec4(x,y,d,1.);
   gl_Position=projectionMatrix*mv;
   float lengthM=mix(.046,.141,scale)*(.43+.055*length(velocity));
   gl_PointSize=clamp(2660.*lengthM/-mv.z,1.,35.);
   float mass=smoothstep(.19,.74,head+.45*shear);
   float taper=1.-smoothstep(.68,1.,abs(u));
   float opticalMass=(.012+.091*mass)*(.275+.835*cleft)*(.13+.87*taper)*(.21+1.61*smoothstep(.21,.75,.71*surging+.29*run))*(1.-.73*loose);
   plume=vec4(opticalMass*attenuation,-mv.z,.148+.18*hash(seed+7u),.81+.44*head+.19*z);
   axis=normalize(velocity);
 }`,fragmentShader:`
 uniform sampler2D depth;
 varying vec4 plume;varying vec2 axis;
 void main(){
   vec2 q=gl_PointCoord*2.-1.;
   float a=dot(q,axis),b=dot(q,vec2(-axis.y,axis.x))/plume.z;
   float r=a*a+b*b;if(r>=1.)discard;
   float dist=9./(60.-texture2D(depth,gl_FragCoord.xy/vec2(1920.,1080.)).r*59.85);
   if(plume.y>dist)discard;
   float mass=plume.x*(1.-r)*(1.-r);
   gl_FragColor=vec4(mass,mass*plume.w,0.,1.);
 }`});
 const parcels=new T.Points(geometry,mat);parcels.frustumCulled=false;layer.add(parcels);
 return {texture:optical.texture,draw(renderer,camera){
   renderer.setRenderTarget(optical);renderer.render(layer,camera);
 }};
}
