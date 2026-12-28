import {lens} from '../folio-cinema/lens.mjs'
export const source=`vec2 hall(vec3 p){
 float f=mod(p.z+2.,4.)-2.;
 p.xy=abs(p.xy);
 float arch=abs(length(vec2(p.x,max(0.,p.y-.72)))-1.61)-.12;
 float a=max(arch,abs(f)-.15);
 float bars=sdBox(vec3(p.x-1.59,p.y,f),vec3(.141,.84,.27));
 float pane=1.67-p.x;
 float sill=sdBox(vec3(p.x-1.64,p.y-.81,f),vec3(.26,.12,.41));
 float floorY=2.24-p.y;
 float v=min(min(min(a,bars),sill),floorY);
 return vec2(min(v,pane),pane<v?2.:floorY<=v?1.:0.);
}
vec3 film(vec2 uv){
 vec3 d=normalize(vec3(uv,-1.23));
 d.xy*=spin(k*1.5708+mouse.x*.38);
 d.yz*=spin(mouse.y*.42);
 vec3 p=vec3(.24*sin(t*.55),-.59,-t*1.5);
 vec3 c=vec3(.08,.46,.57);
 float dist=0.,shine=0.;
 for(int i=0;i<99;i++){
 vec2 h=hall(p);
 shine+=.025*exp(-13.*abs(p.x-1.62));
 if(h.x<.003){
 float f=mod(p.z+2.,4.)-2.;
 if(h.y==2.){
 float pattern=abs(fract((p.y+p.z)*1.34)-.5)*abs(fract((p.z-p.y)*1.34)-.5);
 c=mix(vec3(.016,.074,.72),vec3(.87,.027,.085),noise(p.yz*4.));
 c*=pattern<.009?.04:1.67;
 }else{
 vec2 e=vec2(.004,0);
 vec3 n=normalize(vec3(hall(p+e.xyy).x,hall(p+e.yxy).x,hall(p+e.yyx).x)-h.x);
 float g=pow(1.-abs(dot(d,n)),3.);
 c=vec3(.67,.27,.042)*(.031+.27*abs(n.z)+.17*noise(p.xy*114.)+g+2.4*pow(abs(n.z),31.)*pow(sin(atan(p.x,p.y)*9.),4.));
 if(h.y==1.){
 vec2 cell=fract(p.xz*2.);
 c=mix(vec3(.014,.016,.04),vec3(.26,.071,.24),abs(sin(p.x*3.)))*(.6+.7*noise(p.xz*3.));
 c+=vec3(.42,.21,.11)*step(.963,max(cell.x,cell.y));
 }}
 c=mix(c,vec3(.04,.45,.56),1.-exp(-.0035*dist*dist));break;
 }
 p+=d*h.x*.89;dist+=h.x*.89;
 }
 return c+shine*vec3(.074,.16,.24);
}`
export function create(canvas){return lens(canvas,source)}
