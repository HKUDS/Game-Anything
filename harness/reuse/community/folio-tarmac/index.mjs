import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const iron='#192538',edge='#4d4750',orange='#e86732',sun='#ffe596'
 const sky=layer(()=>{
 rect(0,0,W,H,grad(0,H,'#356481','#f6b577','#fff6ce'))
 o(986,288,102,'#fff3bb');glow(960,286,403,sun,.4)
 n(8,i=>{let x=R(W),y=R(400,721)
 n(49,j=>o(x+R(-213,223),y+R(79),R(44,185),i%3?'#ffe3ae':'#dba289',R(19,61)))})
 for(let x of [230,1143,1270]){
 rect(x,319,37,340,'#996a5f')
 n(8,i=>rect(x-R(40),323+i*34,75,7,'#80535a'))
 line('#845759',4,x+21,422,x+21,161)
 }
 })
 const ship=layer(()=>{
 p('M109 292L47 128Q177 110 280 254L233 384L83 492Z',orange,iron,7)
 o(436,314,336,grad(168,460,'#fff6b9','#e9a556','#8b4337'),146,iron,7)
 n(6,i=>o(436,315,335,null,22+i*24,'#854737a6',3))
 clip('M100 314a336 146 0 1 0 672 0a336 146 0 1 0 -672 0',()=>{
 n(9,i=>rect(192+i*62,159,i===3?37:5,312,i===3?orange:iron))
 })
 for(let x of [275,442,592])line(iron,6,x,427,425,512)
 rect(313,487,247,54,iron);p('M320 538L374 578H519L558 537Z',orange,iron,5)
 n(8,i=>rect(328+i*29,498,19,19,sun))
 rect(116,287,162,47,iron);n(5,i=>o(142+i*26,311,8,sun))
 },820,638)
 const dock=layer(()=>{
 for(let s of [-1,1])group(720,0,s,()=>{
 rect(554,0,190,H,iron)
 n(5,i=>{rect(493,i*185,227,21,iron);line(iron,29,509,i*185,644,i*185+180)})
 rect(616,0,9,H,edge)
 n(7,i=>{let x=i*87;line(iron,17,x,0,x+84,112,x+170,0);rect(x,0,8,114,iron)})
 rect(0,101,695,17,iron)
 p('M287 0Q320 464 634 200M437 0Q462 394 579 252',null,iron,7)
 rect(207,609,514,51,iron);rect(213,615,492,9,orange)
 n(8,i=>{rect(236+i*66,540,6,73,iron);line(iron,9,231+i*66,540,307+i*66,540)})
 rect(346,657,34,168,iron);line(iron,24,300,820,522,640)
 },0,1)
 rect(0,733,W,77,iron);n(31,i=>line(orange,18,i*49,742,i*49-23,776))
 })
 return(t,q,x,y)=>{
 image(sky,0,0);group(197+391*q+76*x,56+11*sin(t)-83*q,1-.44*q,()=>{
 image(ship,0,0);rect(47,300,67,16,iron);o(43,309,9,'#ffe7bfa3',85*abs(sin(24*t)))
 });image(dock,0,0);dust(t,'#fff2bb9f',113,67,17)
 }
 })
}
