import {lens} from '../folio-cinema/lens.mjs'
export const source=`vec3 film(vec2 uv){
 vec2 p=uv+mouse*.094;
 vec3 c=mix(vec3(.43,.142,.182),vec3(.014,.016,.093),smoothstep(-.26,.26,p.y));
 c+=stars(p,55.)*.68+stars(p,113.)*.72;
 vec2 v=spin(-.77)*p;
 c+=vec3(.138,.076,.21)*pow(fb(v*4.),2.)*exp(-abs(v.y-.12)*7.)*4.;
 for(int i=0;i<23;i++){
 float j=float(i),a=t*.43+j*.384,b=fract(a);
 vec2 h=vec2(hash(vec2(j,floor(a))),hash(vec2(floor(a),j)));
 vec2 u=spin(-.582)*(p-vec2(h.x*1.91-.82,h.y*.63)-vec2(-.914,-.61)*b);
 float f=sin(b*PI)*(i>5?k:1.);
 c+=vec3(.36,.68,1.)*f*(3.*exp(-length(u)*259.)+exp(-abs(u.y)*441.-abs(u.x)*7.)*step(0.,u.x));
 }
 for(int i=0;i<4;i++){
 float a=float(i);
 float y=-.14-.096*a+.116*fb(p.xx*3.1+3.*a)+.08*sin(p.x*6.+a);
 if(p.y<y)c=vec3(.093,.047,.109)*exp(-a*.87);
 }
 return c;
}`
export function create(canvas){return lens(canvas,source)}
