import {lens} from '../folio-cinema/lens.mjs'
export const source=`vec3 film(vec2 uv){
 vec2 p=uv+mouse*.104;
 float y=p.y+.012;
 if(y<0.)p=vec2(p.x+.073*(noise(p*vec2(31,461)+t)-.5),-p.y*.86);
 vec3 c=vec3(.08,.006,.114)+vec3(.86,.13,.41)*exp(-length(p)*8.);
 float s=t*.76+k*4.;
 for(int i=16;i>=0;i--){
 float z=float(i)+1.8-fract(s);
 float base=.012/z,w=abs(p.x)*z;
 float id=float(i)+floor(s)+step(0.,p.x)*7.;
 float h=hash(vec2(id,4.))*2.8+.6;
 if(w>.82&&p.y>base&&p.y*z<h){
 vec2 a=vec2(w,p.y*z)*vec2(6.,9.);
 float f=hash(floor(a)+id);
 vec3 lamp=p.x<0.?vec3(.031,.65,1.2):vec3(1.5,.026,.31);
 c=vec3(.014,.006,.047)+lamp*step(.58,f)*step(.3,fract(a.x))*step(.62,fract(a.y))*.41;
 float e=abs(w-.89);
 c+=lamp*(exp(-e*23.)+.19*exp(-e*2.))*step(.07,hash(vec2(id,7.)));
 c+=lamp*exp(-abs(p.y*z-.37)*31.);
 c=mix(c,vec3(.37,.055,.31),z*.034);
 }
 }
 if(y<0.)c*=.18+.62*noise(uv*vec2(39,308)+t);
 return c;
}`
export function create(canvas){return lens(canvas,source)}
