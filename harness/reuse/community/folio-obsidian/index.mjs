import {lens} from '../folio-cinema/lens.mjs'
export const source=`float crust(vec2 p){
 p+=.65*vec2(fb(p+t*.12),fb(p*2.3-t*.15));
 vec2 a=floor(p),f=fract(p);float m=4.,s=4.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
 vec2 d=vec2(i,j),v=d-f+.5+.4*sin(6.28*vec2(hash(a+d),hash(a+d+.5))+t*.3);
 float l=dot(v,v);s=min(s,max(m,l));m=min(m,l);
 }
 return sqrt(s)-sqrt(m);
}
vec3 film(vec2 uv){
 vec2 p=spin(.5)*(uv+mouse*.23)*5.+vec2(0,t*.29);
 float f=crust(p),g=fb(p*7.),d=f*.82+g*.13-.055-k*.074;
 float r=fb(p*26.+g);
 vec3 n=normalize(vec3(dFdx(r),dFdy(r),.075));
 vec3 c=vec3(.11,.09,.13)*r*max(0.,dot(n,normalize(vec3(.3,-1.,.4))));
 float e=exp(-max(0.,d)*24.);
 c+=vec3(4.,.51,.015)*e*e*(.4+g*2.)+vec3(.38,.012,.002)*sqrt(e);
 c+=vec3(1.,1.,.19)*smoothstep(.0,.115,.05-d)*r*3.;
 vec2 a=uv*28.-vec2(t*.7,t*5.);float h=hash(floor(a));
 return c+vec3(2.,.63,.09)*pow(h,9.)*exp(-length((fract(a)-.5)*vec2(11.,4.))*1.8);
}`
export function create(canvas){return lens(canvas,source)}
