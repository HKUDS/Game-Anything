import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#151634',gold='#e8b663',lilac='#9172ad',skin='#f5a17c',blue='#323269'
 const art=layer(()=>{
 rect(0,0,W,H,grad(0,H,'#392754',ink))
 n(420,i=>o(R(W),R(H),R(.3,2.3),gold))
 for(let r of [292,312,375,387,472,481,689])o(720,422,r,null,r,gold,2)
 n(120,(i,a)=>group(720,422,1,()=>rect(-2,389,4,i%5?9:49,gold),a))
 o(720,379,296,lilac)
 group(706,369,1,()=>{
 p('M-492 450Q-365 213 -237 113Q-325 -6 -149 -206Q109 -358 183 -38Q156 244 462 151Q357 329 194 235L271 442Z',ink,gold,5)
 p('M-197 -37Q-96 -72 -19 -134Q38 -23 139 -27L116 83Q80 157 14 179L30 242L-99 250L-82 168Q-164 147 -197 -37',skin)
 p('M-88 -65Q40 -23 83 55Q148 21 159 -34L23 -152Z','#c26463')
 for(let s of [-1,1])group(-27,0,s,()=>{
 p('M35 37Q96 51 140 12Q90 76 35 37',ink,ink,5)
 line(ink,5,109,38,132,39);line(ink,4,99,44,118,55)
 p('M49 9Q80 -23 117 2Z',ink)
 o(147,101,16,gold);line(gold,3,147,116,147,182);o(147,187,11,gold,23)
 },0,1)
 p('M-64 111Q-23 102 7 113Q-28 141 -64 111','#a1324a')
 p('M-192 -125Q-9 -27 154 -117Q-22 -61 -192 -125',gold)
 o(-26,-88,17,gold,29)
 n(13,i=>p('M'+(-169+i*12)+' -177Q132 '+(-297+i*9)+' 148 -50Q197 '+(192+i*5)+' 371 179',null,lilac,2))
 p('M-379 441Q-348 254 -159 196L-28 254L103 187Q296 232 366 441Z',blue,gold,6)
 n(6,i=>p('M-174 '+(207+i*19)+'Q-26 '+(456+i*18)+' 139 '+(205+i*22),null,gold,3))
 })
 })
 return(t,q,x,y)=>{
 image(art,0,0)
 for(let s of [-1,1])group(720,400,s,()=>{
 let a=191,b=304
 n(10,i=>{let u=406+121*sin(i*24+t*.21)+56*(x-.5),v=287-i*66+29*cos(i*8+t)
 line(gold,1+q*3,a,b,u,v);o(u,v,6,gold);glow(u,v,29+62*q,gold,.53);a=u;b=v})
 },0,1)
 glow(680,283,128,gold,q*.61);dust(t,'#ffe799cc',83,12,-26)
 }
 })
}
