import {lens} from '../folio-cinema/lens.mjs'
export const source=`float shell(vec3 p){
 p.xz=spin(t*.36+mouse.x*4.)*p.xz;p.xy=spin(mouse.y*3.)*p.xy;
 vec3 z=p*7.;
 float g=abs(dot(sin(z),cos(z.yzx)))*.078-.022;
 return max(g,length(p*vec3(1,.73,1))-.73);
}
vec3 film(vec2 uv){
 vec3 ro=vec3(0,0,3.4),rd=normalize(vec3(uv,-1.28)),p=ro;
 float ao=0.;
 for(int i=0;i<89;i++){
 float d=shell(p);if(d<.001||p.z< -1.)break;p+=rd*d;ao+=.018;
 }
 vec3 c=mix(vec3(.022,.009,.031),vec3(.47,.21,.19),.5-uv.y);
 if(shell(p)<.003){
 vec2 e=vec2(.0006,0);
 vec3 n=normalize(vec3(shell(p+e.xyy),shell(p+e.yxy),shell(p+e.yyx))-shell(p));
 vec3 r=reflect(rd,n);
 float spec=pow(max(0.,dot(r,normalize(vec3(-1.,2.,1.)))),16.)+pow(abs(r.y),80.);
 vec3 hue=mix(vec3(.51,.77,.93),vec3(1.,.41,.075),k);
 c=hue*(.12+.53*max(0.,n.y)+.65*pow(1.-abs(dot(n,rd)),3.))+spec*3.+vec3(1.,.23,.11)*max(0.,-r.x);
 c*=exp(-1.7*ao)*smoothstep(.0,.71,length(p));
 }
 return c;
}`
export function create(canvas){return lens(canvas,source)}
