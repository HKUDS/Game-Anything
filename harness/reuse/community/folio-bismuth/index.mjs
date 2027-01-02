import {lens} from '../folio-cinema/lens.mjs'
export const source=`float bismuth(vec3 p){
 p.xz=spin(.57+.19*t+mouse.x)*p.xz;
 float d=3.;
 for(int i=0;i<11;i++){
 float j=float(i);vec3 q=p-vec3(.019*j,-.32+.058*j*(1.+k),-.023*j);
 float w=.66-.053*j;
 float r=max(abs(q.x),abs(q.z));
 d=min(d,max(abs(r-w)-.055,abs(q.y)-.146));
 }
 return d;
}
vec3 film(vec2 uv){
 vec3 p=vec3(uv,2.76),d=normalize(vec3(uv,-1.19));
 p.yz=spin(-.66-mouse.y)*p.yz;d.yz=spin(-.66-mouse.y)*d.yz;
 float l=0.;
 for(int i=0;i<72;i++){float h=bismuth(p);if(h<.001||h>4.)break;p+=d*h;l+=.056;}
 if(bismuth(p)>.005)return vec3(.021,.016,.054);
 vec2 e=vec2(.003,0);
 vec3 n=normalize(vec3(bismuth(p+e.xyy),bismuth(p+e.yxy),bismuth(p+e.yyx))-bismuth(p));
 vec3 r=reflect(d,n);
 vec3 hue=.52+.51*cos(vec3(1,3,5)+9.*p.y+r.x*3.+.73*t);
 return hue*hue*(.6+.57*n.y)*exp(-l*.71)+vec3(.63)*pow(abs(r.y),9.)+vec3(.26)*min(1.,length(fwidth(n)));
}`
export function create(canvas){return lens(canvas,source)}
