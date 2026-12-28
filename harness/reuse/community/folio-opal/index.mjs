import {lens} from '../folio-cinema/lens.mjs'
export const source=`vec3 environment(vec3 v){
 float a=fb(v.xy*2.4+v.z*.65);
 vec3 col=mix(vec3(.023,.011,.067),vec3(.17,.58,.73),a*a);
 float strip=smoothstep(.07,.095,abs(v.y-.62));
 return col+vec3(1.,.74,.58)*(1.-strip)*2.+vec3(1.7,2.3,2.5)*pow(max(0.,dot(v,normalize(vec3(-.67,.82,.19)))),25.);
}
vec3 film(vec2 uv){
 vec3 c=vec3(.02,.011,.066)+vec3(.46,.13,.49)*pow(fb(uv*2.+.11*t),3.);
 for(int i=0;i<9;i++){
 float f=float(i);
 float r=.065+.032*hash(vec2(f,4.))+.19*step(7.5,f);
 vec2 center=vec2(.59*cos(f*2.4+.08*t),.378*sin(f*4.13+.19*t));
 if(i==8)center=mouse*.5;
 vec2 p=(uv-center)/r;
 float d=dot(p,p);
 if(d>1.)continue;
 vec3 n=vec3(p,sqrt(1.-d)),rd=vec3(0,0,-1);
 vec3 ref=reflect(rd,n),trans=refract(rd,n,.73);
 float h=fb(ref.xy*2.+ref.z+t*.094);
 float thickness=h*13.+7.*n.y+k*h*23.;
 vec3 spectral=.56+.44*cos(thickness*vec3(1.,1.24,1.53)+vec3(0,2,4));
 float edge=pow(1.-n.z,2.);
 vec3 light=environment(ref);
 c=mix(c,environment(trans)*spectral,.58)+light*spectral*(.17+edge)+.21*edge;
 }
 return c;
}`
export function create(canvas){return lens(canvas,source)}
