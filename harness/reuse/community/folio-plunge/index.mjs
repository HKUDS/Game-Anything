import {lens} from '../folio-cinema/lens.mjs'
export const source=`vec3 film(vec2 uv){
 vec3 d=normalize(vec3(uv.x,uv.y-.115,.86));
 float m=length(uv-vec2(.33,.28));
 vec3 sky=mix(vec3(.74,.92,1.),vec3(.014,.126,.517),smoothstep(-.08,.39,d.y))+vec3(1.38,.89,.41)*.007/(.0008+m*m);
 vec3 c=vec3(0.);float tau=1.;
 for(int i=0;i<36;i++){
 float f=.36+.086*(float(i)+hash(uv));
 vec3 p=f*d+vec3(mouse.x*.57,.329-k*.25+mouse.y*.27,t*.122+k*1.32);
 vec2 w=p.xz*2.6;
 float h=fb(w+noise(w*3.+p.y)*.12);
 float dens=smoothstep(.408,.585,h-abs(p.y)*1.61);
 float light=clamp(1.39+2.13*p.y-1.45*fb(w+vec2(.13,.11)),.02,1.);
 vec3 l=mix(vec3(.056,.116,.242),vec3(2.,1.56,1.25),light*light);
 c+=l*tau*dens*.62;tau*=1.-dens*.62;
 if(tau<.02)break;
 }
 vec3 land=mix(vec3(.024,.093,.137),vec3(.016,.335,.41),smoothstep(.38,.48,fb(uv*12.+t*.15)));
 return c+mix(land,sky,smoothstep(-.28,.05,d.y))*tau;
}`
export function create(canvas){return lens(canvas,source)}
