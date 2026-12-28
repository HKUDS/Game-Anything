import {lens} from '../folio-cinema/lens.mjs'
export const source=`vec3 film(vec2 uv){
 vec2 p=uv-mouse*.127;
 float r=length(p),a=atan(p.y,p.x);
 vec3 c=vec3(.011,.008,.027)+stars(uv,49.)*.64;
 for(int i=0;i<9;i++){
 float j=float(i),q=p.x*3.5+t*.75;
 float h=fb(vec2(q,9.*j+3.*t));
 float g=fb(vec2(-q*2.,j+t*4.));
 float x=abs(p.y+(h-.5)*(.33+.29*k)+(g-.5)*.141);
 vec3 col=mix(vec3(.17,.53,1.),vec3(1.,.14,.31),step(4.,j));
 c+=col*(exp(-x*551.)+.076*exp(-x*39.))*(.31+.69*noise(vec2(j,t*7.)));
 }
 for(float s=-1.;s<=1.;s+=2.){
 vec2 v=p-vec2(s*(.497-.373*k),0.);
 float d=length(v);
 float f=atan(v.y,v.x);
 vec3 col=s<0.?vec3(.08,.47,1.):vec3(1.,.061,.16);
 c+=col*(.004/(d*d+.0003)+exp(-abs(d-.161)*158.)*(1.+.79*sin(21.*f+4.*t)));
 }
 return c+vec3(.44,.29,1.)*k*exp(-r*13.)*(1.+.61*cos(a*31.));
}`
export function create(canvas){return lens(canvas,source)}
