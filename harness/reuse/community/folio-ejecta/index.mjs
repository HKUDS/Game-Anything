import {lens} from '../folio-cinema/lens.mjs'
export const source=`vec3 film(vec2 uv){
 uv=uv/(1.+k*.26)+mouse*.23;
 float d=length(uv),a=atan(uv.y,uv.x);
 vec2 u=vec2(cos(a),sin(a));
 float f=fb(u*7.+t*.06);
 float n=fb(u*23.+vec2(t*.19,d*20.));
 vec3 color=stars(uv,120.)*.26;
 float e=max(.0,d-.293);
 vec3 ember=vec3(1.5,.21,.008);
 color+=ember*(exp(-e*9.)*.26+exp(-e*36.)*(.32+n));
 color+=vec3(.78,.076,.014)*pow(f+.52*n,4.)*exp(-e*(16.-k*8.));
 for(int i=0;i<6;i++){
 float j=float(i);
 vec2 q=spin(2.41*j+t*.022)*uv;
 float r=.044+.056*hash(vec2(j,2.))+.08*k*max(0.,cos(j*3.));
 vec2 z=(q-vec2(0,.284))*vec2(1.,.65);
 float line=abs(length(z)-r+(.5-n)*.047);
 color+=ember*exp(-line*331.)*n*(.68+k)*smoothstep(.11,.29,q.y);
 }
 if(d<.30){
 float z=sqrt(.09-d*d);
 vec2 p=uv*8.+vec2(.12*t,z*2.);
 float q=fb(p*2.+f*.38);
 float cells=fb(p*21.+q*6.+t*.2);
 float halo=pow(1.-z/.30,4.);
 color=vec3(1.71,.33,.017)*pow(.17+q*.98+cells*.72,3.)+halo*vec3(3.,1.5,.33);
 color*=1.-smoothstep(.63,.79,fb(p*3.+cells*.41))*.87;
 }
 return color;
}`
export function create(canvas){return lens(canvas,source)}
