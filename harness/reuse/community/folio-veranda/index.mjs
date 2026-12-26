import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#182f35',dark='#26474a',paper='#dfdac0',red='#b43e37'
 const pond=layer(()=>{
 rect(0,0,W,H,grad(0,H,paper,'#8aaaa0',dark))
 ridge(185,46,'#9eb4a6');ridge(231,43,'#789890',85)
 n(14,i=>group(105*i,374,R(.5,1),()=>{
 rect(-112,-96,224,97,paper);rect(-60,-43,120,45,ink)
 p('M-139 -79Q-72 -97 -76 -131H76Q72 -97 139 -79Z',dark)
 n(15,j=>rect(j*13-98,-92,7,18,ink))
 }))
 p('M31 413Q524 104 1002 410H784Q521 179 278 416Z',dark)
 n(48,i=>{let a=i/48,x=41+a*948,y=405-616*a*(1-a);rect(x,y-43,6,53,dark);o(x+3,y-44,6,dark)})
 p('M31 369Q524 60 1002 366',null,dark,6)
 rect(0,398,W,412,grad(400,795,'#aac4ad',dark))
 n(1300,i=>rect(R(W),R(398,799),R(67),2,'#eeeacc44'))
 })
 const leaf=layer(()=>{
 n(69,i=>{
 let x=R(W),y=R(582,791),r=R(23,91)
 o(x,y,r,i%2?'#35615a':ink,.31*r,'#8db078',2)
 if(i%5===0){line(dark,5,x,y,x+14,y-92)
 n(7,j=>group(x+14,y-92,1,()=>o(0,-25,12,j%2?'#fdcfad':'#c86a65',33),j*.39-1.18))}
 })
 for(let s of [-1,1])group(720,0,s,()=>{
 rect(536,0,56,H,ink)
 n(10,i=>group(697,670,1,()=>{
 p('M0 0Q-103 -179 0 -409Q118 -168 0 0',i%2?'#173c3c':'#427459',ink,3)
 n(23,j=>{let v=j/23,r=sin(v*PI)*54;line('#94ab7561',2,-r,-j*17-30,0,-j*17,r,-j*17-22)})
 line('#89a668',3,0,0,0,-397)
 },-1.43+i*.19))
 },0,1)
 rect(0,743,W,67,ink)
 for(let x of [142,1211]){
 line(ink,6,x,0,x,206);rect(x-42,186,84,202,ink)
 o(x,285,71,red,91);n(9,i=>rect(x-55,214+17*i,110,3,'#702e2d'))
 rect(x-4,388,8,72,red);glow(x,275,101,'#ff8433',.64)
 }
 })
 return(t,q,x,y)=>{
 image(pond,0,0);n(99,i=>{const u=12*sin(t*2+i*.71)*sin(11*i);image(pond,0,394-4*i,W,4,u,398+i*4,W,4)});rect(0,398,W,411,"#447c74a3")
 n(137,i=>{let h=(t*1.57+i*.312)%1;o((i*133.67)%W,402+i*81.12%331,31*h,null,9*h,'#fbfbd98a',2-1.9*h)})
 n(607,i=>{let a=(i*257.6+t*67*x)%W,b=(i*147.13+t*678)%811;line('#d4e9db85',1,a,b,a-5*x,b-31)})
 image(leaf,0,0)
 group(0,-163*q,1,()=>{n(17,i=>rect(0,i*11,W,9,'#554939'));n(12,i=>rect(26+i*127,0,6,188,ink))})
 }
 })
}
