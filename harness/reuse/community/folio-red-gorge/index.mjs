import {lens} from '../folio-cinema/lens.mjs'
export const source=`float wall(vec3 p){
 float h=abs(p.x+.48*sin(.97*p.z));
 float d=fb(p.xz*1.41);
 return (.32+p.y-1.98*smoothstep(.61,1.24,h)*d-.117*noise(p.xz*21.))*.58;
}
vec3 film(vec2 uv){
 vec3 ro=vec3(mouse.x*.43,.166,t*.086),rd=normalize(vec3(uv.x,uv.y+.041+mouse.y*.16,1.24));
 bool lake=rd.y<0.;
 if(lake){ro.y*=-1.;rd.y=-rd.y+.036*(noise(uv*vec2(24.,453.)+t)-.51);}
 vec3 sun=normalize(vec3(.066,.226-.178*k,1.));
 float r=length(sun-rd);
 vec3 c=mix(vec3(1.41,.433,.16),vec3(.117,.159,.347),smoothstep(.0,.34,rd.y));
 c+=vec3(1.,.69,.267)*(.011/(.004+r*r)+3.*(1.-smoothstep(.034,.039,r)));
 float d=.01;
 for(int i=0;i<63;i++){
 vec3 p=ro+rd*d;
 float h=wall(p);
 if(h<.004){
 float shade=clamp(.57+19.*(wall(p+.026*sun)-h),0.,1.);
 vec3 l=(vec3(.022,.013,.033)+vec3(.62,.154,.048)*shade*shade)*(.39+fb(p.xy*8.));
 c=mix(l,c,1.-exp(-.058*d));break;
 }
 d+=h;if(d>19.)break;
 }
 return lake?c*(.34+.46*noise(uv*vec2(37,355)+t))+vec3(.01,.025,.054):c;
}`
export function create(canvas){return lens(canvas,source)}
