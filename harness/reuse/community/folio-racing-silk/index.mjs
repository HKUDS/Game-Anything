import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#091d32',aqua='#27c4bd',red='#f43e28',cream='#ffedb5'
 const helmet=layer(()=>{
 rect(0,0,W,H,aqua)
 n(29,i=>{let y=R(H);rect(0,y,R(W),R(17),ink)})
 n(22,i=>n(3,j=>{if((i+j)%2===0)rect(69*i,j*69,69,69,cream)}))
 group(708,401,1,()=>{
 p('M-289 264Q-547 -253 -82 -321Q201 -384 325 -122L387 217L-16 326Z',red,ink,14)
 p('M-299 234Q-498 -251 -75 -308Q-308 -189 -206 301Z',cream)
 p('M-331 174L361 50L378 135L-296 258Z',ink)
 p('M-138 -87Q109 -124 341 -111L386 62L14 107Z',ink)
 p('M113 -55L309 -82L327 32L137 69Z','#aa5340')
 p('M156 -38L277 -12L208 9Z',ink)
 n(7,i=>line(ink,15,176+24*i,181,181+i*24,237))
 o(-114,-48,94,ink,94,cream,9)
 label('08',-179,-15,108,cream,'sans-serif')
 },-.13)
 })
 return(t,q,x,y)=>{
 image(helmet,0,0)
 group(591,369,1,()=>{
 p('M70 -43L448 -72Q517 -42 511 81L132 105Z','#173a53ed',ink,11)
 n(4,i=>line(aqua,11,158+43*i,-41,105+i*43,74));line(cream,5,119,86,478,63)
 },-.46+.34*q)
 dust(t,'#ffffff75',106,-440,23,3)
 }
 })
}
