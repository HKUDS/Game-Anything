import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#101932',blue='#2c4f66',jade='#408187',mist='#bfdbc6',rust='#fa8b47'
 function tree(x,y,h,c){
 group(x,y,h/386,()=>{
 line(c,12,0,0,-7,-237,0,-395)
 n(53,i=>{let v=-95-i*5.52,w=(56-i)*R(.726,1.55)
 line(c,4,0,v,w,v+R(6,26));line(c,4,0,v,-w,v+R(6,26))
 n(16,j=>o(R(-w,w),v+R(1,20),R(4,11),c,R(4,16)))})
 })
 }
 const bg=layer(()=>{
 rect(0,0,W,H,grad(0,480,'#19244c','#7575a0','#f8bd91',mist))
 o(782,293,55,'#fff1cd');glow(782,295,268,'#ffbe87',.64)
 ridge(353,65,'#726d8a',166)
 ridge(396,39,'#4d677b',77)
 n(178,i=>tree(i*8,427,R(39,133)*(.84+.45*cos(i*.062)),blue))
 rect(0,334,W,167,grad(334,473,'#b7e8e100','#a6bdbfd6',jade))
 o(353,463,311,blue,26);o(1238,447,288,blue,28)
 n(22,i=>tree(106+i*21,453,R(101,239),blue))
 n(23,i=>tree(1034+i*23,441,R(76,243),blue))
 rect(425,376,127,69,ink);p('M403 389L477 327L576 389Z',ink)
 rect(511,328,14,43,ink)
 n(3,i=>{rect(441+i*34,397,21,29,rust);glow(451+i*34,405,57,rust,.58)})
 n(52,i=>o(R(W),R(390,463),R(76,284),'#e9ffef0c',R(8,24)))
 tree(65,483,424,ink);tree(1320,478,387,ink);tree(1403,488,594,ink)
 rect(0,483,W,327,grad(483,H,jade,ink))
 })
 const pier=layer(()=>{
 n(12,i=>{let y=559+i*21,x=259-i*28
 rect(x,y,302+i*24,18,ink);rect(x,y,302+i*24,3,blue)})
 for(let x of [267,565,101,592]){let y=x===267||x===565?451:566;rect(x-14,y,28,268,ink);o(x,y,14,blue,6);n(5,i=>rect(x-16,y+13+i*5,32,3,'#786960'))}
 p('M411 553Q338 545 371 488Q391 466 412 498Q448 488 445 443H465Q478 487 427 513Q436 545 411 553',mist)
 o(454,444,15,mist,12);p('M462 438L515 446L462 450Z',rust);o(458,441,3,ink)
 line(ink,3,411,540,409,563)
 })
 return(t,q,x,y)=>{
 image(bg,0,0)
 n(105,i=>{let u=(sin(i*.33+t)+sin(i*14+t*2))*(1+.08*i);image(bg,0,480-i*3,W,3,u,483+i*3,W,3)})
 rect(0,483,W,327,'#10234c66')
 n(14,i=>{let a=621+13*i+q*(28*i+69*x)+19*sin(i*4+t),b=685-i*11+39*sin(i*5)+9*sin(i+t)
 group(a,b,.61+i*.017,()=>{p('M-32 -4L0 13L34 -3L0 -11Z',rust);o(0,-13,5,'#ffeb92',11);glow(0,-17,69,rust,.68)})})
 image(pier,0,0)
 n(8,i=>o(519+i*131%341,334-i*13-(t*21)%79,17,'#fffffc21',19))
 dust(t,'#ffe89c99',82,32,-21)
 }
 })
}
