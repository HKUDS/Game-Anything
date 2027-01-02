import {lens} from '../folio-cinema/lens.mjs'
export const source=`vec2 field(vec3 p){
 p.x+=.48*sin(.73*p.z);
 bool roof=p.y>1.06;
 if(roof)p.y=2.84-p.y*1.22;
 vec2 id=floor(p.xz+.5);
 vec3 v=p;v.xz-=id;
 float h=hash(id);
 v.y+=1.53+.15*noise(p.xz*3.);
 v.xz-=.24*(vec2(hash(id+12.),hash(id+9.))-.5);
 v.xy*=spin(.44*(h-.5));
 v.yz*=spin(.47*(hash(id+9.)-.5));
 v.xz*=spin(h*6.28);
 float edge=max(abs(v.x),dot(abs(v.xz),vec2(.5,.866)));
 float lengthY=.19+2.7*smoothstep(.29,2.14,abs(id.x))*h+.21*k;
 if(roof)lengthY=.91+1.26*h;
 float quartz=max(edge-.24-h*.13,.56*(v.y-lengthY)+edge*.82);
 float floorY=p.y+1.21+.19*noise(p.xz*3.);
 return vec2(min(quartz,floorY),floorY<quartz?0.:.17+.8*h);
}
vec3 film(vec2 uv){
 vec3 p=vec3(.14,-.29,2.-t*.37),d=normalize(vec3(uv,-.94));
 d.xz*=spin(mouse.x*.94);d.yz*=spin(-.11+mouse.y*.51);
 vec3 c=vec3(.004,.028,.07)+vec3(.18,.78,.69)*exp(-length(uv-vec2(.02,.11))*7.);
 float dist=0.,mist=0.;
 for(int i=0;i<87;i++){
 vec2 h=field(p);
 mist+=exp(-abs(h.x)*22.)*.024*h.y;
 if(h.x<.002){
 vec2 e=vec2(.004,0);
 vec3 n=normalize(vec3(field(p+e.xyy).x,field(p+e.yxy).x,field(p+e.yyx).x)-h.x);
 float r=dot(reflect(d,n),normalize(vec3(.13,.71,-.69)));
 float vein=fb(vec2(p.x*7.+p.z*13.,p.y*4.));
 float f=pow(1.-abs(dot(n,d)),3.);
 vec3 base=mix(vec3(.01,.039,.083),vec3(.03,1.06,.56),h.y);
 float beat=.55+.45*cos(p.z*3.5+t*4.);
 vec3 b=base*(.06+vein*.5+f*1.2+k*beat*1.6)+vec3(.67,1.,.93)*pow(max(r,0.),26.)*2.;
 if(h.y==0.)b+=vec3(.03,.6,.44)*exp(-abs(vein-.59)*46.)*(.6+k*3.);
 c=mix(b,c,1.-exp(-dist*.097));break;
 }
 float stepD=min(.38,h.x*.61);
 p+=d*stepD;dist+=stepD;
 }
 return c+mist*vec3(.02,.62,.46);
}`
export function create(canvas){return lens(canvas,source)}
