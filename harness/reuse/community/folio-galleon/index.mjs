import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#312031',sea='#285563',gold='#d79347',cream='#ffe6b3',red='#a33727'
 const map=layer(()=>{
 rect(0,0,W,H,grad(0,H,'#c18c55',cream,'#dfb074'))
 n(32,i=>{line('#8d583a45',1,45*i,0,45*i,H);line('#8d583a45',1,0,45*i,W,45*i)})
 for(const x of [215,1230])group(x,232,1,()=>{
 n(32,(i,a)=>group(0,0,1,()=>{
 line('#40232345',1,0,0,0,-1460)
 if(i%2===0)p('M0 0L-13 -35L0 -'+(i%8?87:151)+'L13 -35Z',i%4?red:sea,ink,2)
 },a))
 for(const r of [34,109,115,135])o(0,0,r,'#0000',r,ink,1.7)
 n(72,(i,a)=>line(ink,2,cos(a)*118,sin(a)*118,cos(a)*128,sin(a)*128))
 o(0,0,16,gold,16,ink,3)
 })
 n(40000,()=>o(R(W),R(H),R(2.4),'#57261221',R(1.1)))
 })
 function waves(t,y,c){
 n(28,i=>group(64*i-112+42*sin(t),y+9*sin(i*13+t),.94+.21*cos(i*3),()=>{
 p('M-31 30Q-13 -30 43 -26Q11 -16 36 9Q77 43 99 2V134H-31Z',c,ink,4)
 n(5,j=>p('M'+(-31+j*8)+' 31Q2 '+(-21+j*9)+' 29 -21',null,cream,1.4))
 }))
 }
 return(t,q,x,y)=>{
 image(map,0,0);waves(t,576,sea)
 group(710+(x-.5)*181,599+8*cos(t),1,()=>{
 for(const [a,b,w] of [[-196,392,138],[-15,519,187],[181,428,152]]){
 rect(a-7,-b,14,b,ink)
 line(ink,3,a,-b,-341,-66,a,-b,356,-103)
 for(let i=0;i<7;i++)line(ink,1.8,a,-b+42,a-80+i*24,-74)
 group(a,-b,1,()=>{
 p('M0 0Q-66 -19 -112 6L-60 14L-111 36Q-47 15 0 39Z',red,ink,3)
 o(-32,17,9,cream)
 })
 for(let i=0;i<3;i++)group(a,-b+63+i*(b-109)/3,w/192+i*.076,()=>{
 line(ink,8,-96,0,96,0)
 const d='M-88 0Q-115 52 -91 126Q0 97 91 126Q71 79 93 0Z'
 group(0,0,1,()=>{
 p(d,cream,ink,4)
 clip(d,()=>{
 n(18,j=>p('M'+(-90+j*11)+' -3q-36 60 0 139',null,'#9d5f3c',1.4))
 if(i===1){rect(-12,20,24,78,red);rect(-42,41,84,24,red)}
 })
 },0,.44+q*.48)
 })
 }
 p('M-374 -112L-269 -120L-220 -78H174L218 -165H334L321 -62L245 14L-231 27Z',ink,gold,6)
 line(ink,11,-245,-34,-532,-217)
 n(10,i=>line(gold,3,-317+8*i,-81+i*9,291-i*5,-91+i*9))
 n(15,i=>o(-242+i*35,-49,9,ink,9,gold,2))
 n(5,i=>rect(226+i*19,-143,12,32,cream))
 },.035*sin(t))
 waves(t+1,637,ink);waves(t+2,699,sea)
 n(12,i=>{const u=(130*i+28*t)%W,v=133+83*cos(i*37+t*.41);line(ink,3,u,v,u+12,v+6,u+24,v)})
 }
 })
}
