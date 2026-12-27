import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#142849',ice='#89c4c3',snow='#f9f2d2',red='#db3929'
 const poster=layer(()=>{
 rect(0,0,W,H,snow)
 rect(39,39,1362,732,ink);rect(51,51,1338,708,ice)
 o(1043,271,179,red)
 n(16,i=>rect(790,307+i*11,496,3,ice))
 label('NORTH',106,226,158,ink,'sans-serif')
 n(12,i=>{let x=59+i*111,y=R(242,431)
 p('M'+x+' 627l58 -'+(627-y)+' 172 '+(627-y)+'Z',ink)
 p('M'+(x+58)+' '+y+'l-57 377 123 -202Z',snow)})
 rect(53,551,1334,207,snow)
 o(704,695,463,ice,36)
 group(695,439,1,()=>{
 p('M-421 17Q-418 -128 -212 -109Q-51 -123 63 -63L251 -104L314 -71L454 -12L403 61L234 49L171 139L220 237H66L32 109L-174 109L-237 234H-378L-340 98Z',snow,ink,12)
 p('M-238 64L51 89L114 229H74L24 114L-175 114L-213 217Z',ice)
 o(221,-83,38,snow,37,ink,8);o(310,-21,12,ink);o(429,-6,36,ink,22)
 line(red,49,123,-56,203,99)
 p('M144 -52L-56 -114L-258 -153L-190 -85L-246 -63L127 7Z',red)
 n(4,i=>line(ink,5,92+29*i,219,102+29*i,235))
 })
 })
 return(t,q,x,y)=>{
 image(poster,0,0)
 n(527,i=>{let u=55+((i*193.5-t*(46+222*q))%1330+1330)%1330,v=58+(i*631.37+t*111)%689;line('#fffcefbe',1.8,u,v,u+3+44*q,v-6)})
 }
 })
}
