import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#0a0b20',shade='#211c36',amber='#ffa958',gold='#fae2a1',blue='#4265a9'
 function rose(x,y,r,k){
 group(x,y,r/200,()=>{
 o(0,0,209,ink,209,gold,3);o(0,0,197,blue,197,ink,12)
 n(16,(i,a)=>group(0,0,1,()=>{
 p('M0 -188Q-49 -142 0 -63Q49 -142 0 -188',i%2?'#d3385a':'#679ed4',ink,6)
 p('M0 -173Q-27 -131 0 -95Q27 -131 0 -173',i%2?amber:'#a7ebe9',ink,4)
 o(0,-139,9,ink,11,gold,2)
 line(ink,4,0,-61,0,-193)
 o(0,-69,14,'#cc4d85',18,ink,4)
 p('M0 -58L-9 -31L0 -8L9 -31Z',gold,ink,2)
 },a))
 n(64,(i,a)=>o(cos(a)*195,sin(a)*195,3.2,i%2?gold:'#eb659b'))
 o(0,0,32,ink,32,gold,3)
 n(8,(i,a)=>group(0,0,1,()=>p('M0 0L-7 -10L0 -29L7 -10Z',amber),a))
 glow(0,0,207,'#e47469',k)
 })
 }
 const chapel=layer(()=>{
 rect(0,0,W,H,grad(0,680,ink,'#673153',shade))
 n(9,i=>{const u=720+(i-4)*81
 group(u,507,1,()=>{
 p('M-35 0V-128Q-35 -152 0 -189Q35 -152 35 -128V0Z',blue,ink,8)
 n(3,j=>n(6,k=>group(-20+j*20,-14-22*k,1,()=>p('M0 -14L10 0L0 14L-10 0Z',j===1?'#cd6382':'#70c5d4',ink,3))))
 o(0,-143,15,amber,18,ink,4)
 })
 })
 rose(720,219,184,.38)
 rect(0,514,W,296,grad(514,H,'#6d4059','#191831',ink))
 n(48,i=>line('#c3837255',2,720,475,(i-24)*192+720,810))
 n(13,i=>rect(0,514+1.97*i*i,W,2,'#ffbd935e'))
 for(const s of [1,-1])group(720,0,s,()=>{
 for(let j=0;j<5;j++){
 const x=238+j*106,y=539+j*j*9,k=.68+j*.32
 group(x,y,k,()=>{
 p('M-68 0V-410Q-62 -671 -372 -838H35V0Z',ink)
 for(let i=0;i<6;i++)p('M'+(-68+i*12)+' 0V-410Q'+(-62+i*12)+' -671 -372 -838',null,i%2?'#6a4157':shade,9)
 for(const h of [-402,-374,-67,-22]){
 rect(-86,h,132,16,shade);rect(-85,h,131,3,amber);rect(-82,h+8,121,3,ink)
 }
 rose(18,-278,49,.12)
 line(ink,4,-75,-398,-75,-215);o(-75,-199,10,amber,21);glow(-75,-199,86,'#ff6327',.5)
 })
 }
 for(let i=0;i<7;i++){
 const y=536+30*i+i*i*2,x=80+i*23
 p('M'+x+' '+y+'l476 12v56l-469 -10Z',ink,'#885445',3)
 line('#bb7953',5,x,y,568+i*19,y+14)
 }
 },0,1)
 n(5,i=>{rect(597-i*15,501+i*11,246+i*30,15,shade);rect(597-i*15,502+i*11,246+i*30,2,gold)})
 p('M675 557H765L912 810H528Z','#641937')
 for(const s of [-1,1])line(amber,2,720+s*41,557,720+s*186,810)
 })
 return(t,q,x,y)=>{
 image(chapel,0,0)
 for(const s of [1,-1]){
 for(let i=0;i<9;i++){
 const u=720+s*(148+37*i),v=516+26*i
 rect(u-4,v,9,41,amber);o(u,v-8,4+sin(t*5+i),gold,10+3*cos(t*7+i));glow(u,v,54,amber,.42+q*.45)
 }
 p('M'+(680+s*101)+' 177l86 0L'+(809+s*203+(x-.5)*477)+' 676h-237Z','#ffdfb31d')
 }
 glow(720,215,340,amber,.14+q*.44)
 group(720,478-q*123,1+q*.52,()=>{
 for(const s of [-1,1])group(0,0,s,()=>{
 n(10,i=>group(0,0,1,()=>p('M5 0Q56 -42 146 -86Q103 -4 5 6',i%2?amber:gold,ink,1.6),i*.085+.17*sin(t*2)))
 },0,1)
 p('M0 -71L21 -3L0 54L-21 -3Z',gold,ink,4)
 o(0,-12,12,amber,19);glow(0,-6,165,amber,.44+.37*q)
 })
 dust(t,'#ffd980bd',275,22,-38)
 }
 })
}
