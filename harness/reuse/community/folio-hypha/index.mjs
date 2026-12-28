import {lens} from '../folio-cinema/lens.mjs'
export const source=`vec3 film(vec2 uv){
 uv+=mouse*.2;
 vec3 c=vec3(.001,.007,.026);
 for(int j=0;j<5;j++){
 float z=float(j);
 vec2 q=(uv+vec2(sin(uv.y*6.+t*.2),cos(uv.x*7.))*.033)*(1.52+z*.96)+z*4.;
 vec2 id=floor(q),f=fract(q)-.5;
 vec3 tone=mix(vec3(.06,.68,1.),vec3(.86,.04,.52),hash(id+12.));
 float r=hash(id),a=atan(f.y,f.x);
 float radius=.09+r*.32;
 float h=length(f)-radius*(.83+.14*sin((3.+floor(r*6.))*a+t*.45+r*56.)+.03*sin(a*23.-t));
 float lines=pow(abs(cos(23.*a+sin(a*9.)+h*11.+t*.28)),14.);
 float g=exp(-abs(h)*24.)*(.06+lines);
 g+=exp(-abs(h)*146.)*.43;
 g+=.53*exp(-length(f)*14.)*(.5+.4*sin(3.*t+r*11.));
 c+=tone*g*pow(r,3.)*(1.-z*.12)*(1.76+1.21*k);
 }
 for(int i=0;i<3;i++){
 float j=float(i);
 vec2 q=uv*(22.+j*9.)+vec2(.13*t,-t*(.34+j*.14+2.*k));
 float v=hash(floor(q));
 vec2 f=fract(q)-.5;
 float d=abs(length(f)-.07*v);
 c+=vec3(.24,.88,1.)*pow(v,12.)*exp(-d*(31.+sin(j+t)*23.))*(.26+k);
 }
 return c;
}`
export function create(canvas){return lens(canvas,source)}
