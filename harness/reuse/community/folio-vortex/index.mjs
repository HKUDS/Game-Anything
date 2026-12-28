import {lens} from '../folio-cinema/lens.mjs'
export const source=`vec3 film(vec2 uv){
 vec2 p=uv+mouse*.13;
 float y=p.y+.36;
 float x=p.x-.083*sin(6.*y+t*.81)-.11;
 float r=.018+.4*y*y+.05*k;
 float a=fb(vec2(abs(x)*6.-t*.47,y*14.-t*.92));
 float v=fb(vec2(p.x*4.+t*.33,p.y*9.)+a);
 float b=exp(-abs(p.x+.35)*2.);
 vec3 c=mix(vec3(.052,.041,.101),vec3(1.34,.56,.21),b*(1.-smoothstep(-.37,.18,p.y)));
 c+=vec3(.18,.24,.29)*v;
 c=mix(c,vec3(.06,.054,.091)*(.24+v),smoothstep(.02,.35,p.y+v*.26));
 float edge=abs(x)+.096*(a-.5)-r;
 c=mix(c,vec3(.24,.19,.19)*pow(a,2.)+.007,smoothstep(.0,.13,.07-edge));
 c+=vec3(1.,.48,.21)*exp(-abs(edge)*69.)*a*(1.-smoothstep(-.1,.07,x));
 float bolt=abs(p.x+.33+.14*p.y+.115*(fb(vec2(floor(t*8.),uv.y*8.))-.5));
 c+=vec3(.46,.64,1.)*(exp(-bolt*356.)+exp(-bolt*21.)*.4)*pow(max(0.,cos(t*5.)),10.)*(1.-smoothstep(.08,.32,p.y));
 float h=-.333+noise(vec2(uv.x*8.,.3))*.066+noise(vec2(uv.x*63.,.1))*.015;
 return p.y<h?vec3(.015,.011,.023)*v:c;
}`
export function create(canvas){return lens(canvas,source)}
