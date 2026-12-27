import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#132039',teal='#238983',red='#c83630',gold='#ffb13c',cream='#fff0af'
 const temple=layer(()=>{
 rect(0,0,W,H,grad(0,H,'#206b75',ink))
 n(15,i=>n(8,j=>group(i*101,105*j,1,()=>{
 line('#317780',7,-44,0,0,-44,44,0,0,44,-44,0)
 rect(-11,-11,22,22,ink)})))
 o(720,459,369,ink,369,gold,10)
 })
 const crown=layer(()=>{
 p('M251 810L532 567H904L1196 810Z',ink,gold,8)
 for(let s of [-1,1])group(720,0,s,()=>{
 n(7,i=>line(i%2?red:gold,19,23+i*36,811,245+i*34,647))
 p('M-4 185L213 248L192 562L101 675L0 705Z',teal,ink,9)
 p('M0 278L234 236L164 377L0 424Z',gold,ink,8)
 p('M18 357L191 304L151 412L16 411Z',ink)
 o(96,374,31,cream);o(96,374,14,red)
 n(4,i=>rect(77,445+i*29,116-i*14,14,ink))
 o(222,486,56,gold,56,ink,8);o(222,486,31,red);rect(201,553,41,127,gold)
 },0,1)
 p('M720 308L654 526L720 574L786 526Z',red,ink,9)
 rect(635,594,170,55,ink);n(7,i=>rect(642+23*i,601,18,39,cream))
 o(720,193,123,ink,123,gold,8);n(18,(i,a)=>group(720,193,1,()=>rect(-6,-105,12,46,gold),a));o(720,193,45,red)
 })
 return(t,q,x,y)=>{
 image(temple,0,0)
 n(32,i=>group(720,456,.808+.21*q,()=>{
 p('M0 -178Q-67 -441 0 -555Q71 -394 0 -178',i%3?red:teal,ink,6)
 line(gold,4,0,-232,0,-515);o(0,-469,14,cream,32)
 },-2.07+i*.133+.034*sin(3*t+i)))
 image(crown,0,0);glow(720,193,141,gold,q*.8)
 }
 })
}
