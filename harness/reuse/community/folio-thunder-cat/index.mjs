import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#101e31',fur='#db6d25',white='#ffedc0',red='#b52831',gold='#ffc54c'
 const head=layer(()=>{
 rect(0,0,W,H,ink)
 n(48,(i,a)=>group(720,381,1,()=>p('M0 0L-41 912L34 918Z',i%2?'#20324d':red),a))
 o(720,403,361,gold,361,ink,14)
 for(let s of [-1,1])group(720,0,s,()=>{
 o(242,153,113,fur,112,ink,16);o(244,154,71,ink)
 p('M-3 61Q263 33 328 301L381 361L330 369L377 454L321 448L361 529L144 682L0 694Z',fur,ink,9)
 n(4,i=>group(33,104+i*40,1,()=>p('M-36 0L145 -9L-32 34Z',ink),i*.063))
 n(4,i=>group(325,259+66*i,1,()=>p('M0 0L-156 73L-4 43Z',ink),-.129*i))
 p('M44 314L242 254L167 353L65 382Z',white,ink,14)
 o(134,315,32,gold);o(132,317,13,ink,29)
 p('M16 430L101 493L194 388Q310 449 141 612L0 619Z',white,ink,9)
 n(4,i=>line(white,5,136,482+28*i,473,411+72*i))
 n(12,i=>o(109+39*cos(i*8),513+38*sin(i*8),6,ink))
 },0,1)
 p('M592 417Q720 372 848 417L720 517Z',ink)
 })
 return(t,q,x,y)=>{
 image(head,0,0)
 group(720,547,1,()=>{
 o(0,61,129,ink,44+83*q);o(0,69+49*q,74,red,31*q)
 for(let s of [-1,1])group(0,0,s,()=>p('M58 22L116 13L86 '+(66+68*q)+'Z',white),0,1)
 })
 for(let s of [-1,1])glow(720+s*134,314,106,gold,.08+.75*q)
 dust(t,'#fff5a8a1',87,58,-129)
 }
 })
}
