import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#261934',wood='#743e43',gold='#e38d4b',cream='#ffe5aa',sea='#2a5364',pink='#ee8590'
 const room=layer(()=>{
 rect(0,0,W,H,grad(0,H,ink,wood,'#bb7351'))
 n(80,i=>rect(i*18,0,4,630,'#220c2136'))
 const d='M330 563V61H1110V563Z'
 clip(d,()=>{
 rect(330,61,780,502,grad(61,563,'#123451','#cc7784',gold))
 o(864,218,123,cream)
 ridge(368,47,sea)
 ridge(402,45,ink,81)
 rect(330,419,780,144,grad(418,563,gold,sea))
 n(415,i=>rect(R(340,1112),R(418,560),R(43),2,'#fff3b46b'))
 n(19,i=>{const x=R(333,441);line(ink,5,x,582,x+38,95);n(20,j=>o(x+R(-44,69),R(98,527),14,ink,5))})
 })
 for(const s of [-1,1])group(720,0,s,()=>{
 rect(373,29,317,558,ink);rect(391,54,277,507,cream)
 n(7,i=>rect(398+i*43,51,8,511,wood))
 n(13,i=>rect(389,64+41*i,281,7,wood))
 rect(361,0,20,621,wood);rect(303,33,14,525,ink)
 },0,1)
 rect(0,529,W,43,ink)
 rect(0,575,W,235,grad(575,H,'#cd9354','#96533f'))
 n(38,i=>rect(0,589+i*6,W,2,'#60373770'))
 n(7,i=>line(ink,11,341+116*i,575,63+i*228,810))
 rect(0,0,W,44,ink)
 n(23,i=>{const x=63*i;rect(x,33,58,98,sea);o(x+29,85,14,gold,14,cream,3)})
 for(const x of [202,1232]){
 rect(x-6,0,12,254,ink);rect(x-46,156,92,217,ink)
 o(x,264,73,gold,96);o(x,265,52,cream,93)
 n(10,i=>rect(x-62,191+i*16,124,3,wood));glow(x,268,179,gold,.6)
 }
 o(720,696,466,ink,77)
 o(720,671,455,wood,72,gold,4)
 o(480,649,73,ink,19);rect(437,564,86,86,sea);o(480,562,43,cream,11);o(480,562,38,'#745227',8)
 for(const s of [-1,1])group(720,0,s,()=>{
 n(85,i=>{const x=R(510,745),y=R(693,822);o(x,y,R(22,71),ink,R(11,26));o(x-8,y-9,8,pink)})
 },0,1)
 })
 return(t,q,x,y)=>{
 image(room,0,0)
 group(826+(x-.5)*107,1060-q*400,1,()=>{
 o(0,0,166,ink,32,gold,5)
 for(let i=0;i<5;i++)n(5-i,j=>{
 const u=57*j-112+i*28,v=-22-i*43
 o(u,v,32,i%3===0?pink:i%3===1?cream:'#94b16c',31,ink,3);o(u-8,v-11,8,'#fff9cbba',5)
 })
 })
 n(3,i=>p('M'+(461+i*17)+' 552q'+(41*sin(t+i))+' -29 0 -61t-4 -62',null,'#fff1cc59',6))
 dust(t,'#ffcf8c75',42,19,-9,2)
 }
 })
}
