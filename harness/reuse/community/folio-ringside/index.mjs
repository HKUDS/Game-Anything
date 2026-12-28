import {lens} from '../folio-cinema/lens.mjs'
export const source=`vec3 film(vec2 uv){
 vec2 a=uv+vec2(.1*mouse.x,1.44+.14*mouse.y-.17*k);
 float r=length(a)-1.42;
 vec2 sun=uv-vec2(.261,-.023+.17*k);
 vec3 c=stars(uv,66.)*.52+stars(uv,29.)*.25+vec3(.002,.007,.026);
 if(r<0.){
 float z=sqrt(max(.0,1.42*1.42-dot(a,a)));
 vec2 v=vec2(atan(a.x,z),asin(a.y/1.42))*3.+vec2(t*.056,0);
 float l=fb(v*5.+.51*fb(v*13.));
 vec3 ground=mix(vec3(.002,.019,.068),vec3(.024,.081,.056),smoothstep(.46,.514,l));
 float cloud=smoothstep(.54,.73,fb(v*8.+fb(v*3.)));
 c=mix(ground,vec3(.8,.84,.9),cloud)*smoothstep(-.36,.46,a.x-.1-z*.57);
 c+=vec3(1.,.42,.09)*pow(hash(floor(v*73.)),13.)*smoothstep(.48,.62,l)*(1.-cloud);
 }
 c+=vec3(.054,.37,.97)*(exp(-abs(r)*51.)+.29*exp(-abs(r)*12.));
 float d=length(sun);
 return c+vec3(1.4,.71,.29)*(.0035/(d*d+.0001)+exp(-abs(sun.y)*316.-abs(sun.x)*4.))*smoothstep(-.14,.01,r);
}`
export function create(canvas){return lens(canvas,source)}
