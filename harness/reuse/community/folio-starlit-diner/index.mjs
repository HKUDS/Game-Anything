import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#13142a',steel='#334563',pink='#fc6886',teal='#5be0d8',gold='#ffc260',cream='#fff1c0'
 const room=layer(()=>{
 rect(0,0,W,H,grad(0,H,ink,steel,'#983658',ink))
 rect(0,0,W,138,ink);n(24,i=>rect(63*i,8,35,71,steel))
 rect(0,98,W,14,pink);rect(0,128,W,6,teal)
 rect(311,171,827,387,ink);rect(328,184,791,368,grad(187,551,'#130d2a','#58376c','#fb6483'))
 n(334,i=>o(R(332,1112),R(192,493),R(2),cream))
 group(881,346,1,()=>{
 o(0,0,201,null,38,teal,8);o(0,0,116,grad(-113,116,pink,'#c14868','#282341'))
 p('M-202 0C-202 49 201 49 201 0',null,gold,11)
 },-.39)
 n(42,i=>{let x=i*19+331,y=R(397,529)
 rect(x,y,21,182,ink);n(6,k=>rect(x+4,y+k*18+12,8,6,i%3?pink:teal))})
 for(let x of [373,687,1054])rect(x,163,17,412,ink)
 for(let s of [-1,1])group(720,0,s,()=>{
 rect(427,161,287,429,ink)
 n(4,i=>{let y=239+92*i;rect(433,y,281,6,teal)
 n(8,k=>{let x=443+33*k;rect(x,y-44,22,41,k%3?steel:pink);rect(x+6,y-67,10,29,steel);rect(x,y-26,22,11,gold)})})
 rect(364,70,8,188,ink);o(368,267,63,pink,51);rect(302,269,132,15,ink);o(367,284,57,cream,8);glow(366,293,161,pink,.68)
 },0,1)
 o(672,137,221,ink,81,pink,7);label('ORBIT',531,171,86,teal,'monospace')
 rect(0,537,W,273,grad(537,804,steel,ink))
 n(9,i=>rect(0,548+i*16,W,3,'#eb88bd33'))
 rect(0,678,W,17,teal);rect(0,710,W,6,pink)
 n(4,i=>o(102+i*412,801,151,'#993456',65,pink,9))
 for(let x of [281,1121]){
 o(x,612,81,ink,17);rect(x-44,472,88,125,pink);o(x,472,44,cream,16);rect(x-44,501,88,27,teal)
 line(cream,9,x,478,x+13,412,x+56,394)}
 })
 return(t,q,x,y)=>{
 image(room,0,0)
 group(1841-1112*q,609,1,()=>{
 o(0,0,238,ink,49,teal,6);o(0,-11,217,cream,37)
 o(0,-31,137,gold,36);o(0,-62,149,'#783233',32)
 n(9,i=>o(-122+i*31,-79,33,'#9ccc48',15))
 o(0,-95,144,pink,23);o(0,-127,143,gold,58)
 n(15,i=>o(97*sin(i*6.9),-147+17*cos(i*7.5),7,cream,3))
 })
 glow(660,145,224,teal,.22+.077*sin(t*7));dust(t,'#fb88bb62',74,-76,-12,2)
 }
 })
}
