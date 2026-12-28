import {lens} from '../folio-cinema/lens.mjs'
export const source=`vec3 film(vec2 p){
 p+=mouse*.21;p*=spin(.42);
 float r=length(p);
 vec2 q=p*vec2(1.,4.55);
 float rr=length(q);
 vec3 c=vec3(.005,.009,.029)+stars(p,173.)*.69+stars(p,61.)*.9;
 c+=vec3(.11,.038,.14)*pow(fb(p*4.),3.);
 vec3 l=normalize(vec3(-.77,.27,.31));
 vec3 cloud=vec3(.67,.36,.21);
 if(r<.29){
 vec3 n=vec3(p,sqrt(.29*.29-r*r))/.29;
 float longitude=atan(n.x,n.z)+t*.12+k*3.;
 vec2 a=vec2(longitude,asin(n.y));
 float v=fb(vec2(a.x*1.8,a.y*11.));
 float storm=length((a-vec2(.12,-.17))*vec2(2.,6.));
 float u=a.y+.071*v+.033*sin(storm*8.)*exp(-storm*storm);
 float stripe=noise(vec2(u*42.,.4));
 cloud=mix(vec3(.33,.12,.05),vec3(1.2,.87,.53),stripe);
 cloud*=.6+.77*noise(vec2(u*251.,v));
 float s=smoothstep(-.17,.22,dot(n,l));
 float shadow=smoothstep(.013,.0+0.018,abs(n.y+.23*n.z));
 c=cloud*(.038+max(dot(n,l),0.)*.89)*(.58+.42*shadow);
 c+=vec3(.26,.52,.89)*pow(1.-n.z,3.)*(.17+s);
 }
 if(rr>.345&&rr<.756&&(p.y<0.||r>.29)){
 float density=noise(vec2(rr*183.,0.))*.51+noise(vec2(rr*993.,.4))*.42;
 float gap=1.-smoothstep(.003,.018,abs(rr-.58));
 vec3 point=vec3(p,-q.y);
 float s=length(point+max(0.,-dot(l,point))*l);
 vec3 rock=mix(vec3(.44,.24,.11),vec3(1.32,1.11,.89),density);
 c=mix(c,rock*(.04+smoothstep(.26,.34,s)*.79),density*(1.-gap));
 }
 vec2 moon=p-vec2(.42*cos(t*.22+k*3.),.207+.026*sin(t));
 float d=length(moon);
 if(d<.055)c=vec3(.52,.54,.61)*(.58+noise(moon*102.))*(.05+max(0.,dot(l,vec3(moon,sqrt(.055*.055-d*d))/.055)));
 return c;
}`
export function create(canvas){return lens(canvas,source)}
