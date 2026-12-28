import {lens} from '../folio-cinema/lens.mjs'
export const source=`vec3 film(vec2 uv){
 vec2 p=spin(.14*t)*uv;
 float a=atan(p.y,p.x),r=length(p);
 vec2 f=p+.073*sin(9.*p.yx+mouse*5.+t)+vec2(.067,.03)*sin(21.*r-t+a*6.);
 vec2 g=spin(.43+k*1.24)*p+.12*sin(6.*p.xy+2.*p.yx+t*.3);
 float x=sin(f.x*262.),y=sin(g.y*240.);
 vec3 c=.5+.47*cos(vec3(1,3,5)+3.*sin(5.*a+9.*r)+r*13.);
 vec3 top=mix(c,vec3(1.1,.52,.15),smoothstep(-.21,.21,sin(f.x*131.)*sin(g.y*120.)));
 return vec3(.013,.006,.032)+top*pow(.5+.5*max(x,y),5.)*(.55+.34*cos((g.y-f.x)*18.))+vec3(.79,.46,.12)*pow(max(.0,x*y),4.);
}`
export function create(canvas){return lens(canvas,source)}
