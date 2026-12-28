import {lens} from '../folio-cinema/lens.mjs'
export const source=`float water(vec2 p){
 float a=0.,h=.123,f=.89;vec2 d=vec2(1.,0.);
 for(int i=0;i<9;i++){
 float u=dot(p,d)*f+t*sqrt(f);
 a+=h*exp(sin(u)-1.);p-=d*cos(u)*h*.61;
 f*=1.89;h*=.53;d=spin(2.38)*d;
 }
 return a*(.7+1.31*k);
}
vec3 sky(vec3 d){
 float r=length(d-normalize(vec3(mouse.x,.16+.2*mouse.y,1.)));
 return mix(vec3(1.51,.52,.22),vec3(.071,.14,.36),sqrt(clamp(d.y*1.83,0.,1.)))+vec3(3.,1.63,.48)*(.009/(r*r+.005)+2.*(1.-smoothstep(.049,.052,r)));
}
vec3 film(vec2 uv){
 vec3 d=normalize(vec3(uv.x,uv.y-.061,1.));if(d.y>=-.006)return sky(d);
 float h=-1.43/d.y;
 for(int i=0;i<5;i++)h=mix(h,(water(d.xz*h)-1.52)/d.y,.58);
 vec2 p=d.xz*h;float a=water(p),e=.002*h;
 vec3 n=normalize(vec3(a-water(p+vec2(e,0)),e,a-water(p+vec2(0,e))));
 vec3 r=reflect(d,n);
 vec3 c=mix(vec3(.003,.043,.099)*(1.+a),sky(r),.08+.91*pow(1.-clamp(dot(-d,n),0.,1.),4.));
 return mix(c,sky(d),smoothstep(33.,216.,h));
}`
export function create(canvas){return lens(canvas,source)}
