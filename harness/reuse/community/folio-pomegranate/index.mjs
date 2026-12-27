import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#1b2530',jade='#276456',peel='#bd3532',cream='#ffe2ae',ruby='#961e3a',gold='#da9848'
 const paper=layer(()=>{
 rect(0,0,W,H,grad(0,H,'#ead09d',cream))
 for(let s of [-1,1])group(720,0,s,()=>{
 p('M682 818Q234 436 622 29',null,ink,14)
 n(21,i=>group(603-155*sin(i*.157),44+34*i,1,()=>{
 p('M0 0Q-49 -113 34 -217Q106 -72 0 0',jade,ink,4)
 n(13,j=>{let u=sin(j*.241)*31;line(gold,1,14-u,-16*j-28,16,-16*j,16+u,-16*j-22)})
 },i%2?1.29:-.97))
 },0,1)
 o(720,428,358,null,358,gold,4);o(720,428,369,null,369,gold,2)
 })
 const fruit=layer(()=>{
 o(361,418,289,peel,306,ink,7);o(361,418,264,cream,275,ink,4)
 p('M294 124L274 35L338 81L363 20L401 77L453 34L427 128Z',peel,ink,6)
 n(7,(i,a)=>group(361,418,1,()=>{
 clip('M0 -29L-99 -213Q-10 -300 99 -213Z',()=>{
 o(0,-202,94,ruby,168)
 n(6,j=>n(6,k=>{
 let x=-89+36*k+j%2*16,y=-249+j*37
 o(x,y,19,peel,23,ink,2);o(x-4,y-7,8,'#ffadaa',5)
 }))
 })
 },a))
 o(361,418,23,gold)
 },722,800)
 return(t,q,x,y)=>{
 image(paper,0,0)
 n(62,i=>{let a=i*3.88+t*.35;o(720+175*q*cos(a),404+231*sin(a*.79),4*q,ink)})
 for(let i of [0,1])image(fruit,i*361,0,361,800,359+i*361+(i*2-1)*121*q,0,361,800)
 }
 })
}
