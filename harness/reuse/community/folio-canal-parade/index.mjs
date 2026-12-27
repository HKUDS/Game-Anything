import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#181733',rose='#b84054',gold='#ffbe58',brown='#85494d',water='#273757'
 const canal=layer(()=>{
 rect(0,0,W,H,grad(0,490,'#131d44','#874c7c','#ff9f71'))
 o(673,204,79,'#ffebb6');glow(672,214,208,gold,.35)
 n(336,i=>o(R(W),R(408),R(2),gold))
 n(22,i=>{let x=i*71,y=R(286,417);rect(x,y,91,201,'#663854');n(5,j=>rect(x+23,y+11+j*27,11,14,gold))})
 rect(806,179,53,248,ink);p('M795 184L832 74L866 184Z',ink);o(834,228,17,gold)
 p('M337 488Q722 132 1128 488H1005Q722 236 433 488Z',ink)
 n(43,i=>{let a=i/42,x=337+770*a,y=464-684*a*(1-a)
 rect(x,y-46,6,55,ink);o(x+3,y-48,5,gold)})
 rect(0,487,W,324,grad(487,H,rose,water,ink))
 for(let s of [-1,1])group(720,0,s,()=>{
 n(4,i=>group(304+i*98,471+i*27,.412+i*.253,()=>{
 let h=R(391,514)
 rect(0,-h,273,h,i%2?brown:'#603750')
 n(4,j=>{
 let y=-j*102-73
 rect(-13,y+63,296,9,ink)
 n(4,k=>{let x=k*64+42;o(x,y,24,ink,31);rect(x-24,y,48,51,ink)
 if(R()<.66){rect(x-13,y,26,43,gold);rect(x-2,y,4,45,ink);glow(x,y+16,52,gold,.19)}})
 })
 rect(-21,-h,306,21,ink)
 rect(0,-317,16,351,ink)
 rect(-38,-197,58,86,ink);o(-9,-164,21,gold,34);glow(-13,-161,114,gold,.72)
 }))
 },0,1)
 p('M231 23Q700 394 1244 17',null,ink,4)
 n(25,i=>{let a=i/24,x=231+938*a+75*a*a,y=23+742*a-748*a*a
 o(x,y,9,gold);glow(x,y,37,gold,.53)})
 })
 const boat=layer(()=>{
 p('M26 178Q222 291 511 133L471 222Q201 301 26 178Z',ink,gold,5)
 p('M480 191L509 92L529 85L493 208Z',ink)
 rect(83,151,73,69,rose);o(119,126,33,ink);rect(67,93,102,12,ink);rect(93,69,52,26,gold)
 line(ink,7,71,130,264,283)
 o(302,171,77,rose,42);o(303,111,35,'#ffda9a')
 n(17,i=>group(299,98,1,()=>o(0,-39,11,i%2?gold:rose,48,ink,2),-1.58+i*.198))
 line(ink,12,273,112,335,112)
 },560,303)
 return(t,q,x,y)=>{
 image(canal,0,0)
 n(109,i=>image(canal,0,484-i*3,W,3,13*sin(t*2+i*35)*sin(i*4),487+i*3,W,3))
 rect(0,486,W,331,'#16203c66')
 group(149+512*q+x*58,382+6*sin(t),1,()=>image(boat,0,0),.012*sin(t))
 dust(t,'#ffd973ac',103,-37,47,4)
 }
 })
}
