import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const black='#121222',ink='#1a2135',copper='#a25b31',gold='#f4bd55',red='#b84331',jade='#269191',cream='#fff4b3'
 const wall=layer(()=>{
 rect(0,0,W,H,black)
 for(const s of [-1,1])group(720,0,s,()=>{
 for(let x=387;x<=702;x+=66){
 rect(x,0,2,H,copper)
 n(11,i=>group(x+31,36+i*78,.8,()=>{
 if((i+x)%5<2){
 o(0,-12,17,black,20,gold,3);line(gold,4,0,7,0,33);line(gold,4,-19,14,19,14)
 }else if(i%2)p('M-24 0L0 -18L24 0L0 16Z',jade,gold,3)
 else{p('M-25 -19L0 -5L25 -19L0 19Z',copper,gold,2);o(0,-20,6,red)}
 }))
 }
 },0,1)
 o(720,419,373,ink,373,gold,7)
 n(112,(i,a)=>group(720,419,1,()=>p('M0 -370L9 -298L-9 -298Z',i%2?copper:gold),a))
 })
 const bust=layer(()=>{
 for(const s of [-1,1])group(720,0,s,()=>{
 p('M0 525L239 398L258 619L592 748V850H0Z',black,gold,5)
 p('M124 346Q91 179 270 39Q315 273 218 367Z',black,gold,6)
 p('M172 292Q154 188 246 108L242 228Z',copper,gold,3)
 n(6,i=>line(gold,3,196+i*9,242-i*12,246,122+i*22))
 p('M0 244L139 226L267 347L215 502L122 558L98 646L0 681Z',ink,gold,4)
 p('M0 269L100 247L51 450L0 579Z',black)
 p('M34 438L207 347Q138 481 34 438Z',gold)
 p('M89 426L171 380L127 436Z',black)
 o(122,410,8,cream)
 n(8,i=>line(copper,4,84+i*6,491+i*8,210-i*8,430+i*11))
 p('M230 351L339 480L382 721L218 628L165 534Z',jade,black,6)
 n(12,i=>line(i%2?gold:black,12,222-i*3,399+i*18,308+i*6,457+i*21))
 o(267,491,53,black,53,gold,7);o(267,491,31,red,31,gold,4)
 n(7,i=>p('M'+(135+i*45)+' '+(628+i*15)+'L'+(32+i*32)+' 831H'+(59+i*34)+'Z',i%2?jade:gold))
 },0,1)
 p('M632 584L720 561L808 584L720 659Z',black,gold,5)
 p('M681 587Q712 573 745 585L719 594Z',copper)
 o(720,281,57,black,57,gold,7)
 p('M720 224L754 283L720 343L684 283Z',red,gold,3)
 o(720,735,62,red,62,gold,6)
 })
 return(t,q,x,y)=>{
 image(wall,0,0)
 group(720,393,1,()=>{
 o(0,0,319,red);o(0,0,284,gold)
 n(39,(i,a)=>group(0,0,1,()=>line(copper,6,0,-284,0,-141),a))
 },t*.08+q*1.6)
 image(bust,(x-.5)*43,0)
 glow(720,277,157,cream,q*.96)
 for(const s of [-1,1])glow(720+(x-.5)*43+s*122,410,77,gold,q*.81)
 dust(t,'#ffe19799',94,0,-46)
 }
 })
}
