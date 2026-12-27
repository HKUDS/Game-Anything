import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#271832',gold='#ffaf47',ruby='#ad283b',jade='#177473'
 const lamps=[]
 function lantern(x,y,s){group(x,y,s,()=>{
 rect(-3,-560,6,476,ink)
 p('M0 -99L37 -57L52 4L33 56L0 88L-35 55L-52 4L-37 -57Z',gold,ink,9)
 for(let i of [-1,1])line(ink,5,18*i,-64,33*i,5,15*i,64)
 rect(-43,-55,86,9,ink);rect(-43,43,86,9,ink)
 });lamps.push([x,y,s])}
 const street=layer(()=>{
 rect(0,0,W,H,grad(0,H,'#421e50','#e86859',gold))
 o(647,278,131,'#ffce80')
 n(19,i=>{let x=i*83,y=R(312,440);rect(x-54,y,121,193,'#72344a');o(x,y,54,'#72344a',62);rect(x-3,y-91,6,54,ink)})
 for(let x of [481,818,935]){
 rect(x-23,206,46,261,ink);rect(x-39,236,78,33,ink);o(x,207,26,ink,49);rect(x-2,123,4,46,ink)
 n(4,i=>rect(x-16+i*10,243,5,16,gold))
 }
 rect(0,461,W,350,grad(461,H,'#b25445',ink))
 n(21,i=>line('#4a2541',3,590+i*13,461,-516+i*121,810))
 n(14,i=>rect(0,467+2*i*i,W,3,'#713345'))
 for(let s of [-1,1])group(720,0,s,()=>{
 n(4,i=>group(155+i*128,505+i*57,.47+i*.301,()=>{
 rect(32,-651,363,657,ink);rect(0,-295,24,302,'#542136')
 n(6,j=>{let x=j*63,c=j%2?ruby:'#e78b46'
 p('M'+x+' -300l61 -148h63l-61 148Z',c,ink,2);o(x+31,-300,31,c,37)})
 n(4,j=>{let x=85+74*j
 o(x,-141,38,j%2?jade:bronze(),62,ink,6)
 rect(x-24,-219,48,33,gold);rect(x-32,-229,64,13,ink)
 n(3,k=>rect(x-33,-154+k*12,66,4,gold))})
 rect(-18,-94,428,114,ink);rect(-24,-101,429,22,'#9f4733')
 function bronze(){return '#ac5746'}
 }))
 },0,1)
 p('M0 30Q699 415 1440 9',null,ink,5)
 n(7,i=>lantern(114+203*i,139+157*sin(.533*i),i===3?.93:.57))
 for(let s of [-1,1])group(720,0,s,()=>{
 n(4,i=>group(334+139*i,751+i*11,1,()=>{
 let c=[gold,ruby,jade,'#ce6545'][i]
 o(0,0,93,'#743743',107,ink,7);o(0,-63,94,ink,36,gold,4)
 p('M-89 -62L-5 -142L89 -62Q0 -14 -89 -62Z',c)
 n(361,j=>{let y=R(89);o(R(-y,y),y-141,2,'#ffdf9080')})
 }))
 },0,1)
 })
 return(t,q,x,y)=>{image(street,0,0);for(let [u,v,s] of lamps){glow(u,v,188*s,gold,.27+.67*q+.044*sin(t*9+u));glow(u,v,51*s,'#ffdd83',q)}dust(t,'#ffdb898c',125,-39,-24)}
 })
}
