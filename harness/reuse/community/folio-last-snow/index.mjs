import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#141938',snow='#e2ebf6',light='#ffb556'
 function fir(x,y,h,w){
 group(x,y,h/300,()=>{
 rect(-12,-165,24,165,ink)
 for(let i=0;i<7;i++){
 let r=108-i*12,j=-i*36-15
 group(0,j,1,()=>{
 p('M0 -86Q21 -30 '+r+' 0Q0 24 '+(-r)+' 0Q-24 -35 0 -86',ink)
 p('M0 -86Q14 -45 '+(.88*r)+' -9Q10 4 0 -15Q-20 3 '+(-r)+' -8Q-12 -48 0 -86',w)
 })
 }
 })
 }
 const town=layer(()=>{
 rect(0,0,W,H,grad(0,438,'#233864','#7d7fb3','#f4a584'))
 o(503,168,84,'#fff6e6')
 glow(503,169,242,'#ffb676',.38)
 ridge(313,87,'#a2abdc');ridge(361,78,'#636ea2')
 n(92,i=>fir(i*16,517,R(75,183),'#8991b5'))
 rect(0,480,W,355,grad(480,H,'#9497be',snow))
 const house=(x,y,s)=>group(x,y,s,()=>{
 rect(-142,-234,284,234,'#6f3741')
 n(20,i=>rect(-142,-225+i*11,284,4,'#492536'))
 rect(57,-359,39,141,ink);rect(46,-371,64,21,snow)
 p('M-184 -193L0 -366L184 -193Z','#462944',ink,12)
 line('#879acf',42,-184,-182,0,-355,184,-182)
 line(snow,35,-189,-203,0,-378,189,-203)
 o(0,-255,27,light,27,ink,8)
 rect(-36,-143,72,143,ink);o(18,-56,6,light)
 for(let s of [-1,1]){
 let x=s*87;rect(x-37,-143,74,93,ink);rect(x-29,-135,58,77,light);rect(x-4,-135,8,77,ink);rect(x-31,-99,62,7,ink)
 rect(x-42,-58,84,13,snow);glow(x,-108,115,light,.33);glow(x,0,111,light,.25)
 }
 })
 n(7,i=>house(i*204+79,501,.5))
 house(219,645,1.07);house(1240,607,.91)
 fir(72,708,456,snow);fir(1335,677,433,snow)
 o(720,683,234,'#9394b3',24)
 fir(720,697,558,'#b9cbe1')
 for(let i of [-1,1])group(720,0,i,()=>{
 n(15,j=>{let x=248+j*36;rect(x,713-j*4,15,140,ink);o(x+7,712-j*4,12,snow,7)})
 line(ink,17,238,755,744,699)
 },0,1)
 })
 return(t,q,x,y)=>{
 image(town,0,0)
 n(6,i=>n(5+i*2,j=>{let a=j/(4+i*2),u=720+(a-.5)*(106+i*53),v=254+i*72+34*sin(a*PI)
 o(u,v,7,j%2?'#ef5041':light);glow(u,v,35,light,q*(.76+.24*sin(j+t*4))) }))
 glow(720,104,132,light,.24+q);group(720,114,1,()=>n(6,(i,a)=>line('#fff9ce',6,0,0,34*cos(a),34*sin(a))),t*.41)
 dust(t,'#ffffffb7',463,66*(x-.5),64,4);dust(t,'#ffffff96',85,117*x,120,8)
 }
 })
}
