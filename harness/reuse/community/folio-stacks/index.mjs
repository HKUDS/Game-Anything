import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#191629',bronze='#a66b42',amber='#ffbd54',mint='#92f5cc'
 const wall=layer(()=>{
 rect(0,0,W,H,grad(0,H,'#4eafac','#386075',ink))
 for(let i=0;i<5;i++){
 const w=90+i*81,h=112+i*45
 p('M'+(720-w)+' 810V'+h+'a'+w+' '+w*.7+' 0 0 1 '+2*w+' 0V810',null,'#1517356b',18+i*7)
 }
 n(6,i=>{rect(555,313+i*87,330,16,'#1b2336a6');n(21,j=>rect(555+j*16,281+i*87,3,32,'#28334a'));rect(554,277+i*87,332,5,'#28334a')})
 for(const s of [-1,1])group(720,0,s,()=>{
 n(5,i=>group(160+105*i,0,.56+i*.17,()=>{
 rect(0,0,202,1510,ink)
 n(19,j=>{
 let y=76*j+65
 for(let x=7;x<174;){let w=R(6,17),h=R(33,59)
 rect(x,y-h,w,h,[bronze,'#7d3741','#345659','#b8945d','#634033'][floor(R(5))])
 rect(x+1,y-11,w-2,2,'#ffd5729e');rect(x+1,y-h+6,w-2,2,'#ffd57280');x+=w+2}
 rect(0,y,203,9,'#78462f');rect(0,y,188,2,bronze)
 if(j%4===1){rect(-18,y,224,22,ink);rect(-18,y,224,5,bronze);o(4,y+12,16,amber,25);glow(4,y+12,81,amber,.46)}
 })
 rect(0,0,8,1500,bronze)
 }))
 },0,1)
 p('M0 810L481 670H945L1440 810Z',ink,bronze,7)
 n(9,i=>o(720,798,128+54*i,null,24+11*i,bronze,2))
 p('M505 0H886L1162 810H582Z','#afffd51c')
 })
 return(t,q,x,y)=>{
 image(wall,0,0)
 n(28,i=>{
 const a=i*.41+t*.17+x,h=714-i*21,d=.85+.38*cos(a)
 group(720+sin(a)*218*q,h+(1-q)*sin(i)*65,d*q,()=>{
 rect(-75,-6,150,18,bronze);rect(-76,-9,152,5,mint);rect(-74,7,148,6,ink)
 })})
 group(720,216+sin(t*2)*17,1,()=>{
 glow(0,0,194,mint,.7)
 p('M-104 -21L-4 6L88 -28V43L-4 74L-104 39Z','#753635',amber,8)
 for(let s of [-1,1])group(0,0,s,()=>{n(6,i=>p('M0 59Q34 '+(19-i*4)+' 92 28V'+(-42-i*4)+'Q36 '+(-55-i*3)+' 0 0Z','#ffedb6',bronze,1))},0,1)
 })
 dust(t,mint,184,15,-53,3)
 }
 })
}
