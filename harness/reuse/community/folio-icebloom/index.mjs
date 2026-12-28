import {lens} from '../folio-cinema/lens.mjs'
export const source=`float twig(vec2 p,float l){
 p.x-=clamp(p.x,0.,l);return length(p);
}
float field(vec2 p){
 float a=PI/3.,b=floor(atan(p.y,p.x)/a+.5);
 p=spin(-a*b)*p;p.y=abs(p.y);
 float d=twig(p,.384)-.009;
 for(int i=0;i<6;i++){
 float h=float(i),l=.033+.11*pow(sin(h*.6),2.);
 vec2 f=spin(-a)*(p-vec2(.061+h*.052,0));
 d=min(d,twig(f,l)-.006);
 f.y=abs(f.y);
 for(int j=1;j<5;j++)
 d=min(d,twig(spin(-a)*(f-vec2(float(j)*l*.19,0)),.012+l*.19*k)-.0024);
 }
 return min(d,abs(dot(p,vec2(.866,.5))-.077)-.006);
}
vec3 film(vec2 uv){
 vec2 p=spin(t*.08+mouse.x)*(uv-mouse*.16)*(.93+mouse.y*.3);
 float d=field(p);
 vec3 c=vec3(.011,.034,.079)+vec3(.021,.16,.19)*fb(uv*3.+1.);
 vec2 n=vec2(dFdx(d),dFdy(d))*310.;
 float l=dot(n,vec2(cos(t),sin(t)));
 vec3 ice=.36+.33*cos(vec3(2,1,0)+l*3.+length(p)*21.);
 c+=vec3(.08,.35,.57)*exp(-abs(d)*62.);
 c+=(ice+pow(abs(l),6.)*3.)*(1.-smoothstep(-.001,.002,d));
 return c+stars(uv+vec2(0,t*.032),37.);
}`
export function create(canvas){return lens(canvas,source)}
