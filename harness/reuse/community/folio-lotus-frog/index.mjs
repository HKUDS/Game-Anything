import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#122936',jade='#217069',leaf='#8cba4a',cream='#ffe6a2',red='#eb663c'
 const pool=layer(()=>{
 rect(0,0,W,H,grad(0,H,ink,jade))
 n(75,i=>{let x=R(W),y=R(H),r=R(52,159);o(x,y,r,i%2?'#245451':'#123c43',r*.43,ink,4)
 line(ink,3,x,y,x+r,y)})
 for(let x of [171,1212,1019]){
 let y=x===1019?207:514
 n(13,i=>group(x,y,1,()=>o(0,-78,27,i%2?'#ef9187':'#ffc6a1',91,ink,4),i*.25-1.53))
 o(x,y,54,cream,19)
 }
 o(709,614,471,ink,131);o(709,591,471,jade,128,leaf,6)
 n(21,(i,a)=>line(leaf,3,705,587,706+464*cos(a),586+127*sin(a)))
 o(719,487,216,leaf,143,ink,8)
 for(let s of [-1,1])group(719,0,s,()=>{
 o(193,526,111,leaf,67,ink,8);o(124,571,35,jade,64,ink,5)
 n(3,i=>o(93+i*32,628+15*sin(i),15,leaf,15,ink,3))
 },0,1)
 o(720,392,221,leaf,132,ink,8);o(720,447,187,cream,71)
 })
 return(t,q,x,y)=>{
 image(pool,0,0)
 for(let u of [594,845]){o(u,306,91,leaf,91,ink,7);o(u,305,68,red,68,ink,5);o(u+45*(x-.5),303+47*(y-.5),44,ink,24);o(u-15,291,9,cream)}
 p('M567 413Q709 471 874 407',null,ink,8)
 const u=1023+73*sin(t),v=266+68*cos(t)
 if(q>.03)line('#fa8273',14,716,443,716+q*(u-716),443+q*(v-443))
 o(u,v,12,cream);glow(u,v,91,'#ffbf3b')
 dust(t,'#fbffb396',64,16,-27,4)
 }
 })
}
