import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#201929',ruby='#b72835',gold='#e8a953',green='#135147'
 const hall=layer(()=>{
 rect(0,0,W,H,grad(0,H,ink,green,'#062b36'))
 n(13,i=>{let x=i*117;rect(x,0,56,223,'#491935');rect(x+15,0,9,220,'#72263b')})
 n(7,i=>{let x=58+i*224;line(gold,4,x,0,x,94);o(x,96,16,gold);glow(x,108,96,'#ffac49',.63)})
 rect(0,192,W,13,gold);rect(0,206,W,48,ink)
 for(let s of [-1,1])group(720,0,s,()=>{
 n(3,i=>{let x=488+73*i,y=526+52*i
 n(8+i*5,j=>{o(x,y-j*9,44,j%2?ink:ruby,19,gold,2)})
 o(x,y-(7+i*5)*9,29,null,13,gold,4)})
 },0,1)
 o(720,541,438,ink,268,gold,9)
 })
 const wheel=layer(()=>{
 group(460,460,1,()=>{
 for(let [r,c] of [[439,'#732b24'],[401,ink],[354,'#9e5731'],[263,ink],[184,'#802c25'],[127,ink],[79,gold]])o(0,0,r,c,r,gold,7)
 n(37,(i,a)=>group(0,0,1,()=>{
 rect(-24,-348,48,85,i===0?green:i%2?ruby:ink)
 label(String(i*17%37),-15,-299,27,'#ffe7ae')
 rect(-17,-253,34,53,i%2?ruby:green)
 rect(19,-258,5,71,gold)
 },a))
 n(4,(i,a)=>group(0,0,1,()=>{rect(-8,-132,16,133,gold);o(0,-132,18,gold)},a))
 o(0,0,48,'#fff3ae')
 })
 },920,920)
 let angle=0,last=0
 return(t,q,x,y)=>{
 angle+=(t-last)*q;last=t;image(hall,0,0)
 group(720,436,1,()=>group(0,0,1,()=>image(wheel,-460,-460),angle*1.44),0,.69)
 o(720+375*cos(-angle*4.3),436+259*sin(-angle*4.3),19,'#fff9e1',19,ink,4)
 }
 })
}
