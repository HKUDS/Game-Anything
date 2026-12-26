import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#191c40',sky='#354776',gold='#efad5c',cream='#fff4cd',ash='#adb6d2'
 const clouds=layer(()=>{
 rect(0,0,W,H,grad(0,H,ink,sky,'#cd8180'))
 o(994,264,166,gold);glow(994,264,291,'#ffa459',.33)
 n(514,i=>o(R(W),R(687),R(2.3),cream))
 n(99,i=>o(R(W),791+R(-141,63),R(45,179),i%2?sky:ink,R(61,119)))
 })
 return(t,q,x,y)=>{
 image(clouds,0,0)
 group(717,428+18*sin(t*2)-56*q,.91,()=>{
 n(11,i=>p('M-244 -22Q-412 '+(-171+i*9)+' -548 '+(69+47*sin(t*2+i*.14))+'T-742 144',null,i%2?gold:cream,14))
 for(let s of [-1,1])group(0,0,1,()=>{
 p('M-273 4L-397 94L-524 124L-581 195L-531 207L-483 154L-292 129L-181 49Z',s===1?ash:cream,ink,5)
 p('M97 44L249 153L392 123L448 219L494 214L426 66L290 81L193 -24Z',s===1?ash:cream,ink,5)
 },s*(.143+q*.14*sin(t*3)))
 p('M-307 -29C-241 -186 -33 -19 91 -118Q171 -251 299 -302L324 -376L350 -305L436 -332L437 -283L594 -167L555 -109L422 -156L336 -152Q293 23 232 59Q124 136 -53 65Q-312 150 -307 -29Z',cream,ink,8)
 n(13,i=>p('M321 -304Q165 '+(-356+i*8)+' '+(12+i*8)+' -103',null,i%2?gold:ash,9))
 o(410,-253,11,ink);line(gold,14,492,-241,443,-147,215,11,-44,8)
 p('M537 -166L561 -148L557 -172Z',ink)
 group(41,-64,1,()=>{
 n(16,i=>group(0,0,1,()=>{let w=303-i*12;o(-w,0,w,i%2?cream:ash,36,ink,3);line(gold,3,-w*1.83,0,0,0)},.13+i*.061))
 o(-103,0,153,gold,66,ink,6)
 },.083+.34*q*sin(t*3))
 })
 dust(t,'#fff3aaaa',119,-124,23)
 }
 })
}
