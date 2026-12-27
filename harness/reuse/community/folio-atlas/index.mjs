import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const black='#141327',navy='#1c2942',jade='#2b8b8e',gold='#e5b35d',milk='#f2e7ca',red='#d85437'
 const back=layer(()=>{
 rect(0,0,W,H,black)
 n(19,i=>o(720,405,78+i*38,'#0000',78+i*38,'#9d815741',1))
 n(36,(i,a)=>line('#e7c58830',1,720,405,720+cos(a)*850,405+sin(a)*850))
 n(1360,()=>o(R(W),R(H),R(.3,1.8),gold))
 for(const s of [-1,1])group(720,405,s,()=>{
 n(5,i=>{const x=599,y=-272+i*136;o(x,y,39,milk);o(x+16*(i-2),y,36,black);o(x,y,45,'#0000',45,gold,1)})
 },0,1)
 })
 const wing=layer(()=>{
 const outline='M8 313C63 251 133 57 391 17Q562 -18 485 130Q516 183 430 219C438 303 269 274 126 359Z'
 p(outline,navy,black,13);p(outline,null,gold,4)
 clip(outline,()=>{
 n(11,i=>group(57,321,1,()=>{
 p('M0 0Q192 -129 525 0Q271 64 0 0',i%2?jade:navy,black,7)
 p('M68 0Q319 -38 399 5Q268 30 68 0',i%3?gold:red,black,4)
 },-1.2+i*.124))
 n(720,()=>o(R(556),R(335),R(1.4),milk))
 })
 const eye=(x,y,s)=>group(x,y,s,()=>{
 o(0,0,78,black,78,gold,5)
 n(40,(i,a)=>group(0,0,1,()=>p('M0 -74L5 -50L-4 -45Z',i%2?milk:gold),a))
 o(0,0,46,red);o(0,0,37,navy);o(0,0,29,milk);o(12,-6,25,black)
 o(27,-29,6,milk)
 })
 eye(349,122,.99)
 const hind='M9 309Q385 217 375 349Q449 413 319 458Q360 515 420 662Q283 623 217 529Q31 538 9 309Z'
 p(hind,jade,black,13);p(hind,null,gold,4)
 clip(hind,()=>{
 n(16,i=>p('M23 316Q'+(118+i*18)+' 404 '+(188+i*19)+' 683',null,i%2?navy:gold,i%2?14:3))
 n(6,i=>o(100+i*47,472-i*9,14,red,17,black,4))
 p('M10 308Q278 204 390 341Q202 277 10 308',gold,black,4)
 })
 eye(240,385,.7)
 },543,692)
 return(t,q,x,y)=>{
 image(back,0,0)
 group(720+53*(x-.5),401+43*(y-.5),1,()=>{
 for(const s of [-1,1])group(0,0,s*(.96-.68*q+.034*sin(3*t)),()=>{
 image(wing,0,-313)
 p('M0 -76Q31 -248 105 -275Q162 -311 110 -250',null,gold,4)
 n(15,i=>line(milk,2,16+4*i,-152-8*i,61+i*3,-138-8*i))
 },s*(q*.23+.039*sin(2*t)),1)
 o(0,15,43,black,169,gold,4)
 n(12,i=>o(0,162-i*19,22+11*sin(i*.24),i%2?navy:gold,13,black,3))
 o(0,-51,55,black,72,gold,5);o(0,-51,40,jade,57,black,5)
 p('M0 -93L21 -51L0 -9L-21 -51Z',gold,black,4)
 for(const s of [-1,1])o(22*s,-123,13,red,18,black,5)
 })
 }
 })
}
