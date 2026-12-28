import {lens} from '../folio-cinema/lens.mjs'
export const source=`vec3 film(vec2 uv){
 vec2 p=uv-mouse*.146;
 float r=length(p),a=atan(p.y,p.x);
 vec3 c=vec3(.028,.005,.037);
 for(int i=0;i<13;i++){
 float l=float(i),s=l*.379+t*.128;
 float b=cos((a+s)*7.+r*6.),h=.429*pow(.886,l);
 float x=r-h*(.66+.35*b)*(.82+k*.37);
 float f=exp(-abs(x)*298.)+.16*exp(-abs(x)*43.);
 vec3 color=.5+.46*cos(vec3(0.,2.4,4.)+l*.16+b*.82);
 c+=color*f*(.79+.21*cos(x*1351.+b*17.));
 c+=vec3(1.,.69,.36)*pow(max(.0,b),55.)*exp(-abs(x)*98.);
 }
 return c+vec3(1.,.63,.18)*exp(-r*32.)+stars(uv,28.)*.29;
}`
export function create(canvas){return lens(canvas,source)}
