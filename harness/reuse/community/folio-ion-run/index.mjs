import {lens} from '../folio-cinema/lens.mjs'
export const source=`vec3 film(vec2 uv){
 vec2 a=uv-mouse*.45;
 float r=max(.002,length(a)),angle=atan(a.y,a.x);
 float depth=.56/r;
 float speed=t*(.57+1.3*k)+k*4.;
 float u=angle/6.2831853+.5+.034*sin(depth*2.1+t*.43);
 vec3 c=vec3(.003,.009,.027);
 for(int i=0;i<3;i++){
 float layer=float(i);
 vec2 q=vec2(u*(32.+layer*8.),depth*(1.5+layer*.5)-speed-layer);
 vec2 f=fract(q)-.5,id=floor(q);
 float seed=hash(id),thin=abs(f.x)-.42;
 vec3 neon=mix(vec3(.02,.43,1.1),vec3(1.6,.13,.03),step(.81,seed));
 float lip=abs(f.y)-.46;
 float core=exp(-max(0.,max(thin,lip))*88.);
 float beam=exp(-abs(f.x)*32.)*smoothstep(.04,.42,abs(f.y));
 c+=core*(neon*.09*(seed+.1)+pow(seed,7.)*beam*neon*6.)*exp(-depth*.11);
 c+=neon*exp(-abs(lip)*64.)*smoothstep(.56,.98,seed)*.35;
 }
 float streak=pow(noise(vec2(374.*u,depth*.16-t)),8.);
 c+=vec3(.46,.67,1.)*streak*(.4+2.*k);
 c+=vec3(.43,.64,1.)*exp(-r*16.)*(2.+k*5.);
 return c;
}`
export function create(canvas){return lens(canvas,source)}
