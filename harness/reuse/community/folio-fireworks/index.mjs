import {lens} from '../folio-cinema/lens.mjs'
export const source=`vec3 show(vec2 u){
 vec3 c=vec3(.016,.023,.074)*(.45+fb(u*5.+t*.09));
 for(int i=0;i<7;i++){
 float a=float(i),s=t*.34+a*.377+.26,j=floor(s)+a*37.;
 float age=fract(s),d=age*.23+.012;
 vec2 v=u-vec2(hash(vec2(j,1.))*1.46-.73,.03+hash(vec2(j,2.))*.34);
 v.y+=age*age*.23;
 float ang=atan(v.y,v.x)/6.283+.5,r=length(v);
 vec3 hue=.55+.45*cos(j*3.7+vec3(0,2,4));hue=hue*hue+.047;
 float f=.0;
 for(int l=0;l<3;l++){
 float b=ang*(52.+22.*float(l))+float(l)*4.,h=hash(vec2(floor(b),j));
 float dr=r-(.51+.7*h)*(1.-exp(-age*4.))*.19;
 float dist=length(vec2(max(dr,-.002)-min(0.,dr+.04*d*6.),(fract(b)-.5)*r*.09));
 f+=exp(-dist*680.)*(.63+.37*cos(t*24.+h*11.))*exp(min(0.,dr)*57.);
 }
 c+=hue*(f*6.+exp(-r/d*2.)*.32+exp(-r*27.-age*16.)*12.)*(1.-age)*(i<4?1.:k);
 }
 return c;
}
vec3 film(vec2 uv){
 uv+=mouse*.12;float h=uv.y+.25;
 if(h<0.){
 float w=noise(uv*vec2(43,410)+vec2(0,t*3.));
 return show(vec2(uv.x+(w-.5)*.09,-.25-h*2.+.24*w))*(.13+w*.47);
 }
 vec2 b=uv*vec2(54,70);float a=hash(vec2(floor(b.x)));
 if(h<.09*a)return vec3(.002,.003,.016)+vec3(1.,.41,.098)*step(.83,hash(floor(b*vec2(4,1))))*step(.56,fract(b.y))*step(.64,fract(b.x*4.));
 return show(uv)+stars(uv,43.)*.25;
}`
export function create(canvas){return lens(canvas,source)}
