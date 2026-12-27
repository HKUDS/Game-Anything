import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#171627',red='#ae2927',gold='#edac57',cream='#ffe4a3'
 const art=layer(()=>{
 rect(0,0,W,H,grad(0,H,'#cb4d32',red,'#561427'))
 o(720,409,386,gold)
 n(53,i=>{let x=R(W),y=R(H);rect(x-154,y,298,3,'#ffea925a');rect(x-72,y-7,98,5,'#ffea9243')})
 p('M85 810Q137 582 509 565H932Q1348 619 1382 810Z',ink)
 o(720,393,249,ink,262)
 p('M543 364L901 364L857 610L720 700L573 601Z','#b74f34')
 for(let s of [-1,1])group(720,0,s,()=>{
 n(5,i=>group(187,344+i*57,1,()=>{
 p('M-26 0L131 -32L208 38L0 73Z',ink,gold,4)
 n(6,j=>line(red,12,j*28,14-j*4,j*28+15,64-j*5))
 }))
 n(4,i=>group(239+i*26,599+i*62,1,()=>{
 p('M0 0L287 41L343 135L9 94Z',red,ink,10)
 n(9,j=>{o(25+j*31,39+j*4,8,gold);rect(25+j*31,55+j*4,16,37,ink)})
 },-.13))
 p('M2 443L159 383L137 475L62 498Z',ink)
 p('M32 462L129 428L102 462L58 473Z',cream);o(86,452,11,ink)
 p('M17 415L0 344L290 296L322 371L116 365Z',ink,gold,7)
 p('M0 304Q207 271 413 27Q311 293 0 351Z',gold,ink,6)
 n(6,j=>p('M0 313Q'+(91+53*j)+' 324 '+(104+27*j)+' '+(156+j*28),null,red,7))
 },0,1)
 o(720,307,68,red,68,gold,9)
 n(9,(i,a)=>group(720,307,1,()=>o(0,-31,10,gold,21),a))
 p('M719 464L675 536L768 536Z',ink)
 p('M600 574L720 603L833 574L719 627Z',ink)
 })
 return(t,q,x,y)=>{
 image(art,0,0)
 group(720,(q-1)*-406,1,()=>{
 p('M-166 495L0 561L168 495L141 652L0 735L-143 652Z',red,ink,11)
 p('M-131 552Q0 629 131 552L74 659L0 687L-78 659Z',ink)
 for(let s of [-1,1])group(0,0,s,()=>{
 p('M72 642Q147 592 122 513Q96 590 53 607Z',cream)
 n(3,i=>rect(4+i*18,592-i*4,13,31,gold))
 },0,1)
 })
 dust(t,'#ffcd6caa',157,122*x,-55,4)
 }
 })
}
