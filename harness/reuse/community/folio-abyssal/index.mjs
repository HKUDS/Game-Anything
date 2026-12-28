import {lens} from '../folio-cinema/lens.mjs'
export const source=`float cell(vec2 p){
 vec2 id=floor(p),f=fract(p);
 float a=4.,b=4.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
 vec2 h=vec2(i,j);
 vec2 u=h+.5+.41*sin(t*.78+6.28*vec2(hash(id+h),hash(id+h+7.)))-f;
 float d=dot(u,u);
 b=min(b,max(d,a));a=min(d,a);
 }
 return sqrt(b)-sqrt(a);
}
vec3 film(vec2 uv){
 vec2 p=uv+mouse*.17;
 vec2 sun=vec2(.19,.31+k*.51);
 vec2 s=p-sun;
 float r=length(s);
 float ca=atan(s.y,s.x);
 vec3 ocean=mix(vec3(.003,.018,.067),vec3(.026,.42,.61),smoothstep(-.45,.51,p.y));
 float shafts=pow(noise(vec2(ca*16.,.32*t))*.76+noise(vec2(ca*67.,t*.17))*.36,2.);
 ocean+=vec3(.23,.64,.79)*exp(-1.68*r)*shafts;
 ocean+=vec3(1.21,1.17,.96)*exp(-r*10.);
 vec2 q=p*vec2(3.,7.)/(.64-p.y+.51*k)+vec2(t*.16,0);
 float v=cell(q+vec2(fb(q*.53+t*.18)));
 ocean+=vec3(.16,.69,.81)*smoothstep(.011,.35,p.y)*exp(-v*16.);
 for(int i=0;i<4;i++){
 float j=float(i),scale=6.+j*3.;
 vec2 a=p*scale+vec2(.24*sin(t+j),-t*(.49+j*.33));
 vec2 id=floor(a);
 float h=hash(id);
 vec2 f=fract(a)-.5;
 float size=.04+.18*pow(h,9.);
 float b=length(f)/size;
 float rim=exp(-abs(b-1.)*14.);
 float spec=exp(-length(f/size-vec2(-.4,.62))*11.);
 ocean+=vec3(.48,.85,1.)*pow(h,16.)*(rim*(.45+f.y)+spec*4.);
 }
 return ocean*(1.-k*.61);
}`
export function create(canvas){return lens(canvas,source)}
