import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#35223a',rust='#ba4629',snow='#ffe8c0',moss='#28574e'
 function flower(x,y,r){
 group(x,y,r,()=>{
 n(8,(i,a)=>group(0,0,1,()=>o(0,34,38,i%2?'#c82544':'#e4444d',49,ink,2),a))
 n(11,(i,a)=>o(19*cos(a),19*sin(a),9,'#ffbc5a'));o(0,0,14,'#ff9747')
 })
 }
 const bush=layer(()=>{
 rect(0,0,W,H,grad(0,H,moss,'#639778','#f0c279'))
 n(114,i=>{let x=R(W),y=R(H)
 group(x,y,1,()=>{o(0,0,48,i%2?moss:'#1e4843',119,ink,3);line('#77935f',2,0,-98,0,114)},R(7))
 if(i%6===0)flower(x,y,R(.33,1.32))})
 p('M-27 761Q793 525 1475 718',null,ink,134)
 o(711,607,284,ink,184)
 })
 return(t,q,x,y)=>{
 image(bush,0,0)
 n(25,i=>o(1127-i*11+sin(t+i*.08)*55,138+i*22,76+31*sin(i*.14),i%5<2?rust:'#e57b36'))
 group(710,389+9*sin(t),1,()=>{
 for(let s of [-1,1])group(0,0,s,()=>{
 p('M122 -141Q173 -271 279 -263Q313 -129 215 -71Z',snow,ink,11)
 p('M154 -132Q203 -209 251 -229Q261 -153 208 -101Z',ink)
 },0,1)
 o(0,0,306,rust,217,ink,8)
 for(let s of [-1,1])group(0,0,s,()=>{
 p('M249 -83Q272 53 311 47Q270 131 131 171Q186 96 106 59Q178 63 249 -83',snow)
 p('M73 -37Q106 -128 165 -81Q153 -41 73 -37',snow)
 o(107,36,49,ink,57);o(114+(x-.5)*31,28,11,snow)
 o(42,116,74,snow,58)
 },0,1)
 o(0,91,36,ink,22)
 },(x-.5)*.26)
 group(703,688-q*116,1,()=>{line(moss,21,-161,92,236,-66);flower(0,-13,1.32);for(let s of [-1,1]){o(s*(197-q*92),29,74,ink,61);n(3,i=>o(s*(175-q*92)+i*18,57,6,snow,13))}})
 dust(t,'#ffdfbf88',78,-27,54)
 }
 })
}
