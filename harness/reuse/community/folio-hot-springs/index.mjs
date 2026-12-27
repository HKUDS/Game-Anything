import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#252338',snow='#ecedee',stone='#60596a',rose='#c85952',lemon='#ffb136'
 const bath=layer(()=>{
 rect(0,0,W,H,grad(0,H,'#7e8fa8','#ecb7ad','#ffefe0'))
 o(885,164,72,'#ffe8c2')
 ridge(242,83,'#eee7e7');ridge(311,69,'#8c91a6')
 n(146,i=>{let x=R(W),h=R(55,255);rect(x,459-h,8,h,stone);n(12,j=>o(x,459-h+j*h*.061,4+j*4,'#5d6378',13))})
 rect(0,422,W,438,grad(422,790,'#9ac5c1','#428894',ink))
 for(let x of [192,1217]){
 rect(x-21,199,42,221,stone);rect(x-54,139,108,122,ink);rect(x-43,151,86,87,lemon);rect(x-4,143,8,109,ink)
 group(x,124,1,()=>{p('M-108 22Q-32 -18 0 -86Q35 -11 108 22Z',stone);o(0,-1,92,snow,21)})
 glow(x,188,157,lemon,.53)
 }
 n(28,i=>{let x=i*55,y=418+R(-19,19);o(x,y,65,stone,44);o(x,y-25,64,snow,27)})
 n(533,i=>rect(R(W),R(439,H),R(87),2,'#cefff059'))
 for(let [x,y,r] of [[448,534,.61],[972,541,.71],[708,669,1]])group(x,y,r,()=>{
 o(0,0,179,null,19,snow,3)
 o(0,-56,131,'#997867',74);o(0,-119,111,'#cdc1ab',103)
 n(123,i=>{let a=i*PI*.016;line('#e5d8c5',7,99*cos(a),-119+99*sin(a),R(107,126)*cos(a),-119+118*sin(a))})
 for(let s of [-1,1]){o(96*s,-118,24,rose,33);o(33*s,-132,47,rose,42)}
 o(0,-94,47,rose,48);for(let s of [-1,1])group(0,0,s,()=>{p('M14 -128Q33 -118 54 -135',null,ink,6);o(9,-98,4,ink)},0,1)
 p('M-15 -80Q0 -69 16 -80',null,ink,4)
 rect(-61,-231,122,31,snow);rect(-51,-245,116,18,snow)
 })
 n(17,i=>{let x=i*94,y=769+66*sin(i*.4-1.32);o(x,y,94,ink,71);o(x,y-37,91,snow,35)})
 })
 return(t,q,x,y)=>{
 image(bath,0,0)
 n(12,i=>{const u=99+i*99+21*sin(i+t),v=600+73*sin(i*16)+5*sin(t*2+i);o(u,v,24*q,lemon,22*q);o(u+6,v-18*q,13*q,'#5e7b35',5*q)})
 n(43,i=>{let a=(i*.173+t*.16)%1;o(i*177%1534+44*sin(a*5+i),698-429*a,167*a,'#fffbf421',94*a)})
 dust(t,'#ffffffad',298,42,72,5)
 }
 })
}
