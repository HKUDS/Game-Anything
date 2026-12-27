import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#14162c',plum='#793449',red='#bb3e2d',gold='#e1a549',cream='#ffdf99'
 const sky=layer(()=>{
 rect(0,0,W,H,grad(0,H,'#f4dc97','#d97848',plum))
 o(519,349,289,red)
 n(260,i=>rect(R(W),R(H),R(179),2,'#fff2b558'))
 for(let s of [-1,1])group(720,0,s,()=>n(17,i=>group(699,142+i*47,1,()=>{
 p('M0 0Q-123 -113 -214 -53Q-142 32 0 0',plum,ink,4)
 line(gold,3,-207,-51,0,0)
 },R(-.84,.98))),0,1)
 })
 const raven=layer(()=>{
 p('M230 813Q629 723 506 404Q429 176 712 124Q942 88 993 336Q780 480 1037 606L1339 811Z',ink,gold,6)
 p('M890 238Q1162 268 1192 449Q1098 391 992 396L879 328Z','#26233a',ink,10)
 p('M918 258Q1043 316 1165 411Q1007 343 903 337Z',gold)
 p('M591 192Q738 216 891 298Q694 341 591 192Z',plum,gold,6)
 o(772,272,36,gold);o(775,275,21,ink);o(786,264,7,cream)
 n(25,i=>group(485+i*17,329+56*sin(i*.22),1,()=>p('M0 0Q103 172 6 231Q68 137 0 0',i%2?plum:'#373453'),-.32))
 n(4,i=>p('M437 '+(449+i*34)+'Q658 '+(758+i*26)+' 962 '+(481+i*23),null,i%2?gold:red,23))
 o(733,659,92,red,92,ink,8);o(733,659,73,ink,73,gold,4);label('伝',692,689,82,cream)
 })
 return(t,q,x,y)=>{
 image(sky,0,0);image(raven,0,0)
 n(14,i=>group(392,817,1,()=>{
 o(0,-198,39,ink,227,gold,3);line(gold,2,0,-389,0,0);o(0,-344,19,red,37)
 },-1.208+i*(.023+.089*q)+.06*sin(t)))
 dust(t,'#ffdf8aa1',135,-114,61)
 }
 })
}
