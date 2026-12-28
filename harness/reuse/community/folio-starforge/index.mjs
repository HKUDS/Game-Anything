import {lens} from '../folio-cinema/lens.mjs'
export const source=`vec3 film(vec2 uv){
 vec3 d=normalize(vec3(uv,1.2));
 vec3 l=vec3(.0),tr=vec3(1);
 for(int i=0;i<24;i++){
 vec3 p=vec3(mouse*.27,1.31*k)+d*(.25+float(i)*.104);
 p.xy=spin(p.z*.5+t*.041)*p.xy;
 vec2 z=p.xy+vec2(p.z*.4,.13*p.z);
 float f=fb(3.4*z+fb(z*3.+t*.06));
 float r=length(p.xy-vec2(.22,-.07));
 float a=max(.0,f-.36)*exp(-abs(r-.41)*3.8);
 vec3 hue=mix(vec3(.13,.26,.81),vec3(1.,.32,.063),smoothstep(.23,.69,f+.14*sin(p.z*7.)));
 l+=tr*hue*a*a*5./(.14+r*r);
 tr*=exp(-a*vec3(1.3,1.65,1.86));
 }
 vec2 u=uv+mouse*.048;
 float r=length(u-vec2(.095,.013));
 return l+tr*(stars(u,78.)+stars(u,31.)+vec3(1.,.69,.32)*.005/(r*r+.00007))+stars(uv,18.);
}`
export function create(canvas){return lens(canvas,source)}
