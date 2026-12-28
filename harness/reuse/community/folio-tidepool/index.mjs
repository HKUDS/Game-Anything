import {lens} from '../folio-cinema/lens.mjs'
export const source=`float caustic(vec2 u){
 float l=3.;
 for(int i=0;i<5;i++){
 u=spin(.91)*u;
 u+=.64*cos(u.yx*2.+t*.8+float(i)*2.);
 l=min(l,abs(sin(u.x)+sin(u.y+t)));
 }
 return exp(-l*24.);
}
vec3 film(vec2 uv){
 vec2 z=uv-mouse*.58;
 vec2 u=spin(k*exp(-length(z)*2.)*5.)*z+mouse*.58;
 vec2 p=u*6.;
 float h=fb(p+t*.2);
 vec2 v=p+.073*sin(7.*p.yx+t)+h*.69;
 float r=sin(16.*v.y+3.*sin(v.x*2.)+fb(v*5.)*4.);
 vec3 sand=mix(vec3(.05,.21,.25),vec3(1.1,.67,.24),smoothstep(.2,.8,fb(v*.38)+uv.x*.34));
 sand*=.61+.33*r+.16*hash(floor(v*63.));
 vec3 c=sand+vec3(.32,.82,.86)*(.22*caustic(p+t*.11)+caustic(p*.74)*.54);
 return c+vec3(3.,1.67,.42)*pow(hash(floor(v*24.)),83.)*h;
}`
export function create(canvas){return lens(canvas,source)}
