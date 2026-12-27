import {seek} from '../folio-paint/seek.mjs'
export const targets=[[271,529],[572,681],[969,582],[1161,375],[1323,619],[447,344]]
export function create(canvas){
return seek(canvas,targets,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#102a46',foam='#87edcd',pink='#e86e81',gold='#fcd477',sea='#19687c'
 const cave=layer(()=>{
 rect(0,0,W,H,grad(0,H,foam,'#16859a',ink))
 n(16,i=>{let x=R(W);p('M'+x+' 0l-394 709 223 -53 208 -656Z','#cbffdb16')})
 ridge(528,119,'#205973');ridge(626,52,sea)
 n(49,i=>{let x=R(W),y=R(138,514)
 group(x,y,R(.25,.53),()=>{
 o(0,0,51,sea,25);p('M-39 0L-83 -26V26Z',sea);o(27,-4,6,foam)})})
 o(721,804,1054,'#dca979',201)
 for(let x of [104,339,1052,1326]){
 n(16,i=>group(x,702,R(.5,1.28),()=>{
 const c=i%3?'#228f87':pink
 p('M0 0Q49 -85 -17 -189T9 -363M3 -144Q-87 -189 -87 -255M-7 -248Q81 -269 66 -316',null,c,19)
 n(4,j=>o(-21+19*j,-303+15*j,6,gold))
 },R(-.79,.74)))}
 group(704,573,1,()=>{
 p('M-171 -36V-155Q0 -256 171 -155V-36Z','#8f4631',gold,12)
 rect(-151,-143,301,129,ink)
 n(133,i=>{let x=R(-155,155);o(x,R(-81,-11)-51*cos(.01*x),17,gold,11,'#bf622b',3)})
 rect(-191,-29,382,143,'#944e32');rect(-191,-48,382,28,gold)
 for(let x of [-154,0,154])rect(x-14,-44,28,161,gold)
 o(0,22,39,gold);o(0,22,17,ink)
 n(27,i=>o(-114+i*13,2+84*sin(.142*i),11,'#ffebd2',11,sea,2))
 })
 n(102,i=>o(R(W),R(682,808),R(4,22),i%2?'#90665d':sea,7))
 })
 return {view(t,x,y,done){image(cave,0,0);n(63,i=>o(1440*(i*.631%1)+12*sin(t+i),842-(i*189+t*55)%875,6+i%9,null,6+i%9,'#aeffff82',2));glow(738,445,done?399:167,gold,.41)},object(i){n(5,(j,a)=>group(0,0,1,()=>p('M-11 0L0 -34L11 0','#f95934',ink,2),a+i));o(0,0,9,gold)}}
})
}
