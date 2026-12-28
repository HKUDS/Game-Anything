import {lens} from '../folio-cinema/lens.mjs'
export const source=`float cube(vec3 p){
 p.yz=spin(.53+mouse.y*3.)*p.yz;
 p.xz=spin(.65+t*.31+mouse.x*2.)*p.xz;
 float l=sdBox(p,vec3(.65));float s=1.;
 for(int i=0;i<4;i++){
 vec3 z=abs(mod(p*s+.65,1.3)-.65);
 float g=min(max(z.x,z.y),min(max(z.y,z.z),max(z.z,z.x)));
 l=max(l,(.218+.127*k-g)/s);s*=3.;
 }
 return l;
}
vec3 film(vec2 uv){
 vec3 ro=vec3(0,0,3.41),rd=normalize(vec3(uv,-1.25)),p=ro;
 float a=0.;
 for(int i=0;i<74;i++){
 float h=cube(p);if(h<.001||p.z< -1.3)break;p+=rd*h;a+=.031;
 }
 if(cube(p)>.003)return vec3(.044,.021,.093)+stars(uv,45.)*.3;
 vec2 e=vec2(.0008,0);
 vec3 n=normalize(vec3(cube(p+e.xyy),cube(p+e.yxy),cube(p+e.yyx))-cube(p));
 vec3 light=normalize(vec3(-.32,.88,.61));
 float f=max(dot(n,light),0.);
 return vec3(.08,.54,.7)*(.13+f)*exp(-a)+vec3(1.,.51,.19)*pow(abs(dot(n,normalize(vec3(.82,-.24,.49)))),5.)*exp(-a)+vec3(.45,.04,.34)*pow(abs(sin(19.*length(p))),2.)*.33;
}`
export function create(canvas){return lens(canvas,source)}
