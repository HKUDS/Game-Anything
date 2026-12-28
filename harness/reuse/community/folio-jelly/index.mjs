import {lens} from '../folio-cinema/lens.mjs'
export const source=`vec3 medusa(vec2 u,float b){
 u.y+=sin(t*1.8+b)*.034;u.x-=.018*sin(t+u.y*6.+b);
 float s=.22+.025*sin(t*1.8+b);
 vec2 v=vec2(u.x/s,(u.y-.032)/.19);
 float r=length(v),a=atan(v.y,v.x);
 float l=exp(-abs(r-1.)*38.)+.39*exp(-abs(r-.88)*9.);
 l+=(1.-smoothstep(.3,1.,r))*(.75+.46*cos(21.*a))*exp(-abs(r-.57)*4.);
 float h=u.y-.024*cos(v.x*8.);
 l*=smoothstep(-.06,.016,h);l+=exp(-abs(h)*115.)*step(abs(v.x),1.);
 for(int i=0;i<23;i++){
 float j=float(i),w=hash(vec2(j,b));
 float x=(w-.5)*s*1.66+.051*sin(18.*u.y+w*32.+t*2.)*u.y*3.+.061*sin(7.*u.y+t+w*7.);
 l+=exp(-abs(u.x-x)*(188.+w*397.))*smoothstep(-.5*w-.17,.0,u.y)*(1.-smoothstep(-.02,.04,u.y))*(.56+.42*sin(42.*u.y+t*6.+j));
 }
 return (.4+k)*mix(vec3(.92,.15,.54),vec3(.09,.78,1.),smoothstep(-.25,.16,u.y))*l;
}
vec3 film(vec2 uv){
 vec2 p=uv-mouse*.22;vec3 c=vec3(.002,.014,.046)+vec3(.006,.07,.13)*fb(p*4.+t*.06);
 c+=medusa(p-vec2(.086,.13),1.)+.35*medusa((p+vec2(.41,.04))*1.8,2.)+.22*medusa((p-vec2(.53,-.2))*2.2,3.);
 return c+stars(uv-vec2(0,t*.04),23.)*.48;
}`
export function create(canvas){return lens(canvas,source)}
