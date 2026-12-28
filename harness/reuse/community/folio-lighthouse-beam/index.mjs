import {lens} from '../folio-cinema/lens.mjs'
export const source=`vec3 film(vec2 uv){
 vec2 p=uv+mouse*.13;float h=p.y+.192;
 if(h<0.)p+=vec2(.095*(noise(uv*vec2(27,311)+t)-.5),-2.*h+.046*noise(uv*vec2(4,273)+t));
 vec3 c=vec3(.013,.037,.088)+vec3(.052,.11,.19)*fb(p*5.+t*.07);
 vec2 a=p-vec2(-.34,.241);float m=length(a);
 c+=vec3(.7,.81,.73)*(.19*exp(-m*7.)+1.-smoothstep(.068,.071,m))+stars(p,43.)*.26;
 vec2 u=p-vec2(.234,.154);
 float r=-.139+.081*noise(vec2(uv.x*9.,2.))-.244*abs(u.x)+.024*noise(uv*77.);
 if(p.y<r)c*=.11;
 if(abs(u.x)<.034-u.y*.09&&u.y<.005&&u.y>-.28)c=mod(floor(u.y*21.),2.)<1.?vec3(.23,.034,.019):vec3(.34,.32,.26);
 if(abs(u.x)<.052&&abs(u.y)<.005||abs(u.x)<.048-abs(u.y-.039)&&u.y>.037)c=vec3(.012);
 u.y-=.022;
 float slope=.15*sin(t*.81);
 vec2 v=spin(slope)*u;
 float beam=exp(-abs(v.y)/(.005+.107*abs(v.x)))*exp(-abs(v.x)*2.)*(.25+.76*pow(abs(sin(t*.733)),3.));
 c+=vec3(1.,.62,.19)*(.002/(dot(u,u)+.00041)+beam*(.6+1.9*k)*(.38+fb(p*13.+t*.18)));
 return h<0.?c*(.24+.5*noise(uv*vec2(14,355)+t)):c;
}`
export function create(canvas){return lens(canvas,source)}
