import {lens} from '../folio-cinema/lens.mjs'
export const source=`vec2 drops(vec2 p,float s){
 p=p*s+vec2(0,.3*t);
 float j=hash(vec2(floor(p.x),2.));
 p.y+=j*15.+t*j*j*1.9;
 vec2 id=floor(p);float h=hash(id);vec2 a=fract(p)-.5;
 a.x+=.28*sin(h*43.+p.y*.9);
 a.y*=.8;
 float r=.035+.19*h*h;
 return a*(1.-smoothstep(.73,1.,length(a)/r));
}
vec3 road(vec2 v,float blur){
 vec3 c=vec3(.013,.03,.09)+vec3(.03,.14,.23)*exp(-length(v)*5.);
 for(int i=0;i<27;i++){
 float j=float(i),a=fract(j*.32+t*.115),m=hash(vec2(j));
 float x=(m-.5)*1.9,y=.04+.41*hash(vec2(3,j));
 if(i<12){x=(mod(j,2.)*.099+.11)*(a+.33)*sign(m-.5);y=-a*a*.37;}
 vec2 u=v-vec2(x,y);
 float r=.005+.025*m+.061*blur;
 vec3 col=i<12?vec3(2.,.084,.009):mix(vec3(.02,.88,1.),vec3(1.8,.74,.21),step(.51,m));
 c+=col*((1.-smoothstep(.76,1.,length(u)/r))*.8+exp(-length(u)/r*1.5)+.16*exp(-abs(u.x)*36.-abs(u.y)*4.));
 }
 return c;
}
vec3 film(vec2 uv){
 vec2 p=uv+mouse*.13;
 vec2 d=drops(p,6.)+.63*drops(p*vec2(1.,.57),21.)+.4*drops(p,42.);
 float f=length(d);
 return road(uv+mouse*.05-d*1.26,clamp(.62+fb(p*7.)*.6-k*.91-f*6.,0.,1.))*(1.-f*2.)+vec3(.64,.77,1.)*max(0.,-d.y*2.+d.x)*1.45;
}`
export function create(canvas){return lens(canvas,source)}
