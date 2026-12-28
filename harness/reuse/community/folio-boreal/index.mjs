import {lens} from '../folio-cinema/lens.mjs'
export const source=`vec3 firmament(vec2 p){
 vec3 sky=mix(vec3(.1,.19,.32),vec3(.001,.004,.033),smoothstep(-.14,.39,p.y));
 sky+=stars(p,78.)+stars(p,196.)*.54;
 vec2 moon=p-vec2(.36,.21);
 sky+=vec3(.69,.82,1.)*(exp(-length(moon)*19.)*.42+1.4*(1.-smoothstep(.039,.041,length(moon))));
 for(int i=0;i<3;i++){
 float z=float(i),x=p.x+.11*z+t*.038;
 float v=noise(vec2(x*3.,z*7.+t*.23));
 float base=.04+.052*z+.18*v+.044*sin(x*11.+v*7.);
 float h=p.y-base;
 float line=pow(noise(vec2(x*198.,t*.3+z)),2.);
 float f=exp(-max(0.,h)*(10.-k*4.))*smoothstep(-.016,.009,h)*(.32+.68*line);
 sky+=mix(vec3(.01,1.1,.72),vec3(.46,.055,.84),smoothstep(.02,.23,h))*f*(.65+k);
 }
 for(int i=0;i<3;i++){
 float j=float(i),u=p.x*3.6+17.*j;
 float m=fb(vec2(u,.2))*.35-.19-.052*j+abs(p.x)*.119;
 float h=m-p.y;
 float frost=fb(vec2(p.x*13.+h*5.,p.y*7.));
 float snow=smoothstep(.61,.69,frost-h+.22);
 vec3 ice=mix(vec3(.006,.023,.065),vec3(.48,.66,.83),snow*.76);
 sky=mix(sky,ice*(1.-.39*j),smoothstep(-.001,.002,h));
 }
 return sky;
}
vec3 film(vec2 uv){
 uv+=mouse*.24;uv.y+=.05;
 if(uv.y>-.115)return firmament(uv);
 float d=-.115-uv.y;
 vec2 w=vec2(uv.x*19.,45./(.2+d)+t*.95);
 float n=noise(w)+noise(w*3.1)*.38;
 vec2 q=vec2(uv.x+(n-.6)*.052,-.115+d+(n-.7)*(.018+d*.16));
 return firmament(q)*vec3(.36,.63,.74)+vec3(.05,.12,.19)*n*n*d;
}`
export function create(canvas){return lens(canvas,source)}
