import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#221523',clay='#b95b3c',gold='#ffbe6b',jade='#44958b',ivory='#ffe0ae'
 const shop=layer(()=>{
 rect(0,0,W,H,grad(0,H,ink,'#85383a',ink))
 o(719,539,378,clay,482,ink,13)
 clip('M341 539a378 482 0 1 0 756 0a378 482 0 1 0 -756 0',()=>{
 n(16,j=>{let y=42*j+52;n(10,i=>rect(240+i*93+j%2*46,y,88,38,R()<.36?'#964133':'#a85038'))})
 })
 for(let s of [-1,1])group(720,0,s,()=>{
 rect(363,0,370,H,ink)
 n(4,j=>{let y=j*169+151;rect(366,y,399,17,clay);rect(355,y+4,399,4,gold)
 n(3,i=>group(432+123*i,y,1,()=>{
 let c=[ivory,jade,clay][(j+i)%3],r=R(.7,1.21)
 group(0,0,.88,()=>{
 p('M-24 -121Q-13 -82 -47 -78Q-74 -62 -31 0H31Q74 -62 47 -78Q13 -82 24 -121Z',c)
 o(0,-121,31,ink,8,gold,5)
 n(14,k=>o(39*sin(k),-56+19*cos(k),6,ink,7))
 n(3,k=>rect(-37,-29+k*8,74,4,ink))
 },0,r)
 }))
 })
 },0,1)
 rect(0,673,W,137,grad(674,H,'#9a4732',ink))
 o(720,637,291,ink,54)
 p('M481 624V419A239 239 0 0 1 959 419V624Z',ink,gold,13)
 })
 return(t,q,x,y)=>{
 image(shop,0,0)
 clip('M492 624V419A228 228 0 0 1 948 419V624Z',()=>{
 rect(481,169,484,466,grad(184,634,'#952032','#f5511f',gold))
 n(29,i=>o(503+i*16,615,31,i%2?'#ffdb64':'#ffa131',113+62*sin(i*8+t*6)))
 n(8,i=>rect(462,179+59*i-q*449,512,56,ink))
 rect(476,592-q*449,505,13,clay)
 })
 glow(720,591,442,'#ff8525',.17+.62*q)
 n(3,i=>{o(683+i*44,120-(93*t+i*34)%173,63,'#edd5a91e',58)})
 dust(t,'#ffb454b2',56,29,-67)
 }
 })
}
