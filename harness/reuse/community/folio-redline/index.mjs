import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#0c1122',alloy='#435373',teal='#66f3e0',amber='#ff9954',black='#070c18'
 const space=layer(()=>{
 rect(0,0,W,H,grad(0,H,black,'#1c2346'))
 n(1755,i=>o(R(W),R(H),R(.2,1.4),'#fff3d9'))
 o(957,125,49,'#fffce8');glow(957,131,264,'#ff945c',.79)
 let disk='M-211 1168a931 931 0 1 1 1862 0Z'
 o(718,1168,950,'#3c779d',950,teal,3);o(718,1168,936,'#3dbad6')
 clip(disk,()=>{
 rect(0,195,W,634,grad(224,659,'#90e6f1','#2f729e','#172b4d',black))
 n(94,i=>group(R(W),R(223,733),1,()=>{
 n(88,j=>o(R(-126,126),R(-27,27),R(2,23),i%4?'#aaddff19':'#33585838',R(1,9)))
 },R(-.47,.51)))
 n(19,i=>{let x=R(W),y=R(425,662)
 n(101,j=>o(x+R(-72,72),y+R(-16,16)+9*sin(j),R(2),'#ffb55aa3'))})
 })
 glow(908,261,296,'#fdad69',.59)
 })
 const cabin=layer(()=>{
 for(let s of [-1,1])group(720,0,s,()=>{
 p('M0 0H720V810H0V667H306L589 381L512 94H0Z',ink)
 line(alloy,17,0,47,531,47,648,392,302,714)
 line(teal,4,0,85,513,85,605,390,316,678)
 n(15,i=>group(576+i*6,71+i*19,1,()=>rect(-13,-6,47,11,i%4?alloy:amber),-.31))
 n(11,i=>group(411+27*i,671-24*i,1,()=>rect(-17,-9,34,28,black),-.74))
 n(6,i=>rect(83+i*69,22,58,6,i%3?alloy:teal))
 rect(115,604,460,206,ink)
 n(3,i=>{let x=127+i*151
 rect(x,618,138,93,alloy);rect(x+4,622,130,85,black)
 n(20,j=>{let h=R(7,61);rect(x+j*6+8,699-h,3,h,i===2?amber:teal)})
 n(6,j=>{rect(x+j*22,728,16,37,alloy);rect(x+j*22,728,16,5,R()<.44?amber:teal)})})
 },0,1)
 rect(514,0,412,128,ink);rect(536,96,362,4,amber);label('EQUATOR    /    07',570,69,31,teal,'monospace')
 rect(595,568,250,248,ink)
 o(720,686,98,black,98,alloy,8);n(4,i=>o(720,686,21+i*21,null,21+i*21,teal,1))
 })
 return(t,q,x,y)=>{
 image(space,-32*x,-24*y,1504,858)
 for(let s of [-1,1])group(720,0,s,()=>{
 group(499+233*q,0,1,()=>{rect(0,0,301,H,alloy);n(33,i=>rect(0,i*26,293,8,ink));rect(2,0,6,H,amber)})
 },0,1)
 const u=702+(x-.5)*416,v=338+(y-.5)*223
 group(u,v,1,()=>{
 line(teal,2,0,-51,0,-27);line(teal,2,-47,0,47,0);o(0,0,33,null,33,teal,2)
 })
 image(cabin,0,0)
 group(720,686,1,()=>line(teal,3,0,0,0,-89),t*1.84)
 o(720+64*(x-.5),686+81*(y-.5),5,amber);glow(720,686,116,teal,.14)
 }
 })
}
