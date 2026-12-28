import {lens} from '../folio-cinema/lens.mjs'
export const source=`float prism(vec3 p){
 p.xy=spin(t*.16+mouse.x)*p.xy;
 p.xz=spin(.57+mouse.y*2.)*p.xz;
 p.x=abs(p.x);
 return max(max(dot(p.xy,vec2(.866,.5)),-p.y)-.208,abs(p.z)-.114-k*.094);
}
vec3 room(vec3 p,vec3 d){
 float w=(-1.1-p.z)/min(-.01,d.z);vec2 v=p.xy+w*d.xy;
 float a=abs(v.y+.12*v.x-.047*sin(v.x*3.+t));
 return vec3(.013,.019,.06)+vec3(.2,.16,.06)*exp(-a*8.)+vec3(4.,3.1,2.1)*exp(-a*166.)+vec3(.17,.33,.46)*smoothstep(.96,1.,cos(v.x*21.));
}
vec3 film(vec2 uv){
 vec3 p=vec3(uv,1.2),d=vec3(0,0,-1);
 for(int i=0;i<29;i++){float s=prism(p);if(s<.0001||s>3.)break;p+=s*d;}
 if(prism(p)>.001)return room(vec3(uv,1.2),d);
 vec2 e=vec2(.001,0);
 vec3 n=normalize(vec3(prism(p+e.xyy),prism(p+e.yxy),prism(p+e.yyx))-prism(p));
 vec3 c=vec3(0.);
 for(int i=0;i<3;i++)c[i]=room(p,refract(d,n,.78-.13*float(i)))[i];
 return c+vec3(.026,.054,.08)+vec3(.43,.77,1.)*smoothstep(.061,.23,length(fwidth(n)));
}`
export function create(canvas){return lens(canvas,source)}
