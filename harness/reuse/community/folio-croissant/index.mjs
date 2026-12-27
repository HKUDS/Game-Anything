import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#312137',cream='#fff0cf',brown='#a44a28',gold='#ffb23d',gray='#897e8c',pink='#f78582'
 const kitchen=layer(()=>{
 rect(0,0,W,H,cream)
 n(22,i=>{rect(71*i,0,34,H,'#f2463a66');rect(0,71*i,W,34,'#f2463a66')})
 o(720,442,499,ink,339);o(720,431,499,cream,339,ink,7);o(720,431,454,null,301,'#568480',17)
 n(78,(i,a)=>o(720+475*cos(a),431+321*sin(a),6,brown))
 n(129,i=>o(R(320,1100),R(371,617),R(6),gold))
 })
 const bun=layer(()=>{
 for(let i=-4;i<=4;i++)group(314+62*i,100+10*i*i,1,()=>{
 o(0,0,92-9*abs(i),grad(-122,89,brown,gold,brown),137-19*abs(i),brown,6)
 p('M-53 -11Q-14 -88 37 -38',null,'#ffe79a',8)
 },i*.224)
 },660,400)
 return(t,q,x,y)=>{
 image(kitchen,0,0)
 group(925+155*q,357-44*q,1,()=>{
 p('M67 22C477 -142 434 261 317 204S435 46 467 318',null,ink,23)
 p('M67 22C477 -142 434 261 317 204S435 46 467 318',null,pink,12)
 o(24,23,147,gray,117,ink,8)
 for(let s of [-1,1]){o(-82+s*81,-69,76,gray,76,ink,7);o(-82+s*81,-69,52,pink)}
 p('M-281 61Q-148 -129 -52 -33Q38 70 -121 113Z',gray,ink,7)
 o(-251,70,21,ink);o(-143,21,22,ink);o(-151,11,7,cream)
 n(3,i=>line(ink,3,-225,73,-344,43+27*i))
 })
 group(521+223*q,487+23*sin(t)*q,.85,()=>image(bun,-314,-88),-.13+.28*q)
 o(723+200*q,456,33,pink,21,ink,5)
 }
 })
}
