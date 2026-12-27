import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const iron='#171425',black='#0d0e1a',steel='#454154',hot='#ff5e1d',fire='#ffb331',white='#fff8a1'
 function beam(x,y,w,h){
 rect(x,y,w,h,iron);rect(x+4,y+3,w-8,h-7,steel);rect(x+8,y+6,w-16,h-13,black)
 for(let i=10;i<h;i+=31){o(x+5,y+i,3,hot);o(x+w-6,y+i,3,steel)}
 }
 function rail(x,y,w){
 beam(x,y,w,31);rect(x,y-48,w,5,black);rect(x,y-24,w,3,black)
 n(w/48,i=>rect(x+i*48,y-48,5,48,black))
 }
 const hall=layer(()=>{
 rect(0,0,W,H,grad(0,H,'#1c1325','#872c22',hot,white))
 n(32,i=>{
 const x=i*47,h=R(200,720)
 rect(x,H-h,39,h,'#2e1a288f')
 rect(x+5,H-h-22,18,22,iron)
 n(12,j=>rect(x+4,H-h+22*j,32,5,'#ec653350'))
 })
 n(28,i=>{const x=R(W);p('M'+x+' -10q-86 298 -365 '+R(210,530),null,iron,R(2,9))})
 n(6,i=>{const x=i*274;beam(x,0,60,H);line(black,25,x+30,200,x+300,382,x+30,580)})
 rail(0,175,1440);rail(0,452,1440)
 for(const x of [74,324,1084,1298]){
 beam(x,0,76,810)
 n(8,i=>{rect(x-17,108*i,111,25,steel);rect(x-17,108*i,110,4,hot)})
 }
 for(const s of [-1,1])group(720,0,s,()=>{
 for(let i=0;i<5;i++){
 const a=262+i*34
 p('M'+a+' 0V211Q'+a+' 370 '+(a+125)+' 370H746',null,black,35)
 p('M'+a+' 0V211Q'+a+' 361 '+(a+125)+' 361H746',null,'#763028',18)
 p('M'+(a+8)+' 0V213Q'+a+' 355 '+(a+125)+' 355H746',null,hot,3)
 }
 rail(233,557,504)
 for(let i=0;i<6;i++)line(iron,14,238+i*83,584,300+i*83,691)
 },0,1)
 rect(0,673,W,137,grad(673,810,white,hot,'#691e23'))
 n(1400,()=>rect(R(W),R(673,810),R(83),R(5),R()<.6?'#e3501d99':'#ffdd6677'))
 p('M475 806L539 652L581 619L564 560H876L860 619L914 650L975 806Z',iron,black,15)
 beam(522,547,395,63);beam(452,731,535,93)
 n(9,i=>{rect(569+i*36,636,18,59,hot);rect(569+i*36,636,18,9,white)})
 })
 const wheel=layer(()=>{
 group(202,202,1,()=>{
 n(28,(i,a)=>group(0,0,1,()=>{rect(-11,-196,22,35,iron);rect(-11,-196,22,3,hot)},a))
 o(0,0,158,'#16152366',158,iron,39)
 o(0,0,168,'#00000000',168,'#aa4b36',4)
 n(8,(i,a)=>group(0,0,1,()=>{beam(-15,-146,30,137);o(0,-157,7,steel)},a))
 o(0,0,62,black,62,steel,9);o(0,0,30,iron,30,hot,5)
 })
 },404,404)
 const hammer=layer(()=>{
 beam(92,-2,186,352)
 n(11,i=>{beam(61,14+i*28,248,22);rect(65,33+i*28,240,3,fire)})
 beam(10,325,350,116)
 rect(24,362,323,45,'#b74f20')
 n(8,i=>line(iron,18,33+i*40,403,55+i*40,364))
 rect(51,441,269,19,black);rect(53,460,265,6,fire)
 },370,479)
 let a=0,last=0
 return (t,q,x,y)=>{
 a+=(t-last)*q*3.1;last=t
 image(hall,0,0)
 for(const s of [-1,1]){
 group(720+s*521,490,.88,()=>image(wheel,-202,-202),a*s)
 group(720+s*644,262,.43,()=>image(wheel,-202,-202),-a*s*2)
 }
 const strike=Math.max(0,cos(a*3))**5*q
 image(hammer,535,-131+strike*196)
 rect(564,530,314,17,white);glow(719,532,351,hot,.6+strike)
 n(190,i=>{
 const f=(t*.79+i*.237)%1,b=i*444
 const u=715+cos(b)*f*811,v=704-f*(240+230*sin(b))+(x-.5)*f*182
 line(i%2?white:fire,2,u,v,u+cos(b)*7,v-9)
 })
 if(q>.4)n(106,i=>{
 const f=(a*3/6.283+.04*sin(i)+1)%1,b=i*1482.53
 const u=721+cos(b)*f*906,v=536-f*abs(sin(b))*978+f*f*1246
 line(white,3,u,v,u+cos(b)*21,v-9)
 })
 glow(720,706,173,fire,.42+.14*sin(t*7))
 }
 })
}
