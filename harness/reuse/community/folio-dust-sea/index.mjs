import {lens} from '../folio-cinema/lens.mjs'
export const source=`float land(vec2 p){
 float y=0.;
 for(int i=0;i<4;i++){
 float f=float(i);
 y+=sin(p.x*.89+p.y*.68+1.7*sin(p.y*.29))*pow(.35,f);
 p=spin(.63)*p*2.07;
 }
 return -.85+y*.256;
}
vec3 film(vec2 uv){
 vec2 v=uv+mouse*.17;
 vec3 sky=mix(vec3(1.6,.53,.21),vec3(.041,.041,.14),smoothstep(.02,.51,v.y));
 vec2 sun=vec2(.215,.15);
 float d=length(v-sun);
 sky+=vec3(2.3,.9,.2)*(exp(-d*9.)+.71*(1.-smoothstep(.099,.101,d)));
 sky+=vec3(.81,.67,.49)*(1.-smoothstep(.042,.043,length(v-sun-vec2(.143,.077))));
 float cirrus=fb(v*vec2(5.,27.)+t*.054);
 sky=mix(sky,vec3(1.,.48,.18),smoothstep(.54,.79,cirrus)*.68);
 for(int i=0;i<3;i++){
 float f=float(i);
 float m=fb(vec2(v.x*4.+f*21.,f))*.19-.112-f*.039;
 m+=.047*smoothstep(.46,.5,noise(vec2(17.*v.x+f*7.,4.)));
 sky=mix(sky,vec3(.45,.14,.088)*(1.-.32*f),smoothstep(-.001,.001,m-v.y));
 }
 vec3 p=vec3(0.,0.,3.+t*.24),rd=normalize(vec3(v,-1.1));
 if(rd.y<-.035){
 for(int i=0;i<60;i++){
 float h=p.y-land(p.xz);
 if(h<.003){
 float light=clamp(.38+(p.y-land(p.xz+vec2(.022,-.014)))*34.,0.,1.);
 vec3 sand=mix(vec3(.087,.023,.046),vec3(1.34,.42,.098),light);
 float ripple=sin(p.x*67.+p.z*32.+sin(p.x*9.+p.z*7.)*2.);
 sand*=.85+.07*ripple+.16*noise(p.xz*610.);
 sky=mix(sand,sky,1.-exp(-.004*p.z*p.z));break;
 }
 p+=rd*h*1.13;if(p.z< -23.)break;
 }}
 float storm=fb(vec2(v.x*3.+t*(.26+k),v.y*5.+cirrus));
 return mix(sky,vec3(.94,.28,.064)*(.7+cirrus),smoothstep(.83,.99,storm+.54*k));
}`
export function create(canvas){return lens(canvas,source)}
