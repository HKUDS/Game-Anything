import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#142436',red='#c04332',cream='#ffe7a9',jade='#4f988b'
 const sky=layer(()=>{
 rect(0,0,W,H,grad(0,H,'#588fa9','#eed3a8'))
 n(13,i=>{let x=R(W),y=R(H);n(5,j=>{o(x+46*j,y,46,cream,29+12*sin(j*3));rect(x-152,y+26+j*6,411,3,cream)})})
 n(71,i=>group(R(W),R(791),R(.31,1.03),()=>n(5,(j,a)=>group(0,0,1,()=>o(0,18,10,'#ee9889',17),a)),R(7)))
 })
 const kite=layer(()=>{
 for(let s of [-1,1])group(631,299,s,()=>{
 let d='M0 -118Q162 -88 543 -246Q376 75 87 75L199 389L0 216Z'
 p(d,ink,cream,9)
 clip(d,()=>{
 n(16,i=>group(39+i*31,-77-i*6,1,()=>{
 p('M0 0Q-9 124 -176 223Q-45 148 29 0Z',i%2?jade:red,cream,3)
 }))
 n(6,j=>group(28+j*27,103,1,()=>o(0,121,13,j%2?red:cream,136),-.43))
 })
 n(6,i=>o(131+i*53,-105-i*14,22,cream,22,red,6))
 },0,1)
 o(631,201,117,ink,106,cream,7)
 o(631,324,87,red,115,cream,5)
 for(let x of [583,679]){o(x,181,38,cream);o(x,181,26,ink);o(x+8,175,8,cream)}
 p('M603 221L659 221L631 264Z',cream)
 n(12,(i,a)=>group(631,331,1,()=>o(0,41,9,cream,24),a))
 },1262,712)
 return(t,q,x,y)=>{
 image(sky,0,0)
 let u=727+112*(x-.5),v=371+41*sin(t)-q*47
 p('M'+u+' '+v+'Q'+(u+352-361*q)+' 628 471 881',null,ink,3)
 group(u,v,.934,()=>image(kite,-631,-299),.18*sin(t*1.54)-.36*q)
 dust(t,'#fffbc7bf',83,118,61)
 }
 })
}
