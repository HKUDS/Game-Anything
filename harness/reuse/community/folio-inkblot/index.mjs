import {lens} from '../folio-cinema/lens.mjs'
export const source=`vec3 film(vec2 uv){
 vec2 p=uv*2.3+mouse*.28;
 vec2 v=vec2(fb(p*2.+t*.18),fb(p*2.-t*.19+3.));
 vec2 q=vec2(fb(p*2.7+3.*v-vec2(.36,.07)*t),fb(p*2.4-v*2.+t*.126));
 float a=fb(p*2.+q*2.1+v*.87);
 float r=length(p+v*.48-.25)-a*1.63;
 float m=smoothstep(.16,.62,a-r*.4);
 vec3 base=mix(vec3(1.82,1.46,1.06),vec3(.051,.28,.43),m);
 base=mix(base,vec3(.006,.021,.084),smoothstep(.26,.76,q.x)*m);
 base=mix(base,vec3(.78,.037,.016),k*smoothstep(.18,.64,v.x*q.y+.29*a));
 float vein=exp(-abs(r)*54.)+.51*exp(-abs(q.y-.5)*88.);
 return base*(.69+.44*a)+vec3(.92,.48,.109)*vein;
}`
export function create(canvas){return lens(canvas,source)}
