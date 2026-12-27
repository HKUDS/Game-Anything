import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#172838',ice='#c4d3cc',snow='#f5ead0',gold='#efa847',blue='#58728b'
 const scene=layer(()=>{
 rect(0,0,W,H,grad(0,H,ink,blue,ice))
 o(716,314,302,snow);glow(714,314,443,'#c3fff2',.38)
 n(38,i=>{let x=R(W),y=R(274,762);p('M'+x+' '+y+'l-73 354h146Z',blue)})
 n(3,i=>line(ink,33,-30,602+i*62,441,711,824,747,1440,483+i*74))
 o(720,593,253,ice,268,ink,6)
 n(7,i=>n(9,j=>group(527+48*j,524+i*41,1,()=>p('M-21 0Q0 16 19 0L0 23Z',i%2?blue:snow))))
 for(let s of [-1,1])group(720,0,s,()=>{
 n(9,i=>group(156+i*14,488+i*21,1,()=>o(1,48,29,snow,151,ink,3),-.244-i*.038))
 o(95,325,169,snow,174,ink,6)
 n(36,i=>group(95,325,1,()=>p('M0 -116L-5 -163L7 -156Z',blue),i*.1745))
 o(95,325,119,snow)
 },0,1)
 p('M668 364L720 335L772 364L720 451Z',ink)
 })
 return(t,q,x,y)=>{
 image(scene,0,0)
 for(let s of [-1,1])group(720+s*101,331,1,()=>{
 o(0,0,68,gold,60,ink,9);o(24*(x-.5),24*(y-.5),38,ink,55)
 o(16, -24,11,snow)
 },0,.13+.87*q)
 dust(t,'#ffffeaaf',231,36,79,5)
 }
 })
}
