import {lens} from '../folio-cinema/lens.mjs'
export const source=`vec3 film(vec2 uv){
 vec3 c=vec3(.007,.004,.026);
 float x=uv.x+mouse.x*.29;
 for(int i=0;i<63;i++){
 float j=float(i)/63.,a=j*6.28;
 float y=.21*sin(4.*x+a+t*.56)*cos(3.*x-.71*t)+(.067+k*.13)*cos(8.*x+t+a*3.)+.14*sin(6.*x+.38*t+j*2.);
 float d=abs(y-uv.y+mouse.y*.17);
 vec3 col=.52+.48*cos(vec3(.2,2.4,4.2)+a+1.4*x+t*.4);
 c+=pow(col,vec3(2.))*(.33*exp(-d*524.)+.011*exp(-d*33.));
 }
 return c+stars(uv-vec2(t*.037,0),42.)*.16;
}`
export function create(canvas){return lens(canvas,source)}
