import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#2e1c34',fur='#e79536',red='#ae2633',cream='#ffdfa1',blue='#22717e'
 const tent=layer(()=>{
 rect(0,0,W,H,cream)
 n(36,(i,a)=>group(720,421,1,()=>p('M0 0L0 -1000L180 -1000Z',i%2?blue:'#175266'),a))
 o(720,421,357,red,357,cream,11)
 n(48,(i,a)=>o(720+339*cos(a),421+339*sin(a),8,cream))
 n(24,(i,a)=>group(720,414,1,()=>o(0,-211,73,i%2?ink:'#61253a',95),a))
 o(720,414,207,ink)
 for(let s of [-1,1])group(720,414,s,()=>{
 o(158,-132,64,fur,64,ink,9);o(154,-129,34,red)
 },0,1)
 o(720,419,171,fur,163,ink,7)
 for(let x of [658,782]){
 o(x,399,31,cream,52,ink,6);o(x,409,17,ink,31);o(x+4,397,6,cream)
 o(x,482,73,cream,64,ink,4)
 n(6,i=>o(x+23*cos(i),482+19*sin(i),4,ink))
 }
 o(720,452,48,red,34,ink,7)
 rect(633,107,174,165,ink);rect(633,217,174,37,red);o(720,271,154,ink,17)
 p('M478 810L579 627L720 684L864 627L964 810Z',red,ink,9)
 n(7,i=>line(cream,12,586+45*i,680,522+i*66,810))
 })
 return(t,q,x,y)=>{
 image(tent,0,0)
 for(let s of [-1,1]){
 let u=720+s*(396+44*sin(t*3)),v=559-407*abs(sin(t*2+s*.57))*q
 o(u,628,84,fur,63,ink,9)
 group(u,v,1,()=>{o(0,0,66,red,66,ink,7);n(5,(i,a)=>group(0,0,1,()=>p('M-14 1L0 -53L14 1Z',cream),a))},t*s)
 }
 dust(t,'#ffdb8e9f',81,36,94)
 }
 })
}
