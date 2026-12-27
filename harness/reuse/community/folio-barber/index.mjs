import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#171932',red='#bd392f',cream='#fadaaa',teal='#26888b',skin='#ed9a63',shade='#963e37'
 const back=layer(()=>{
 rect(0,0,W,H,teal)
 n(50,i=>line('#135666',5,i*47,0,i*47-344,H))
 o(720,438,367,cream,367,ink,16)
 o(720,438,344,red,344,teal,8)
 for(const s of [-1,1])group(720,0,s,()=>{
 rect(407,162,152,455,ink)
 for(const y of [148,613]){
 o(483,y,119,ink,61);o(483,y-18,111,cream,39);o(483,y-24,71,teal,25)
 }
 },0,1)
 })
 const face=layer(()=>{
 p('M220 830Q283 691 514 654L604 511L833 508L920 649Q1138 681 1223 830Z',ink)
 p('M496 643L593 546L730 703L852 543L934 642L788 840L661 840Z',cream,ink,8)
 n(18,i=>line(teal,5,327+i*47,716,276+i*51,833))
 p('M607 638L730 697L843 635V749L733 707L607 757Z',red,ink,9)
 o(729,698,36,teal,36,ink,9)
 o(499,380,58,skin,85,ink,9);o(938,380,58,skin,85,ink,9)
 p('M508 194Q667 15 935 198L895 475Q890 562 770 632L655 615Q510 548 508 194Z',skin,ink,11)
 p('M729 236L806 391L759 433L799 444L761 491L706 462L684 495L624 460L711 428L691 404L742 406Z',shade)
 p('M456 324Q399 289 441 195Q369 7 709 73C896 -44 1029 112 963 198Q1019 326 910 337L863 193Q594 258 534 182L513 336Z',ink)
 n(12,i=>p('M'+(455+i*4)+' '+(205-i*7)+'Q696 '+(271-i*12)+' 846 '+(132-i*4),null,i%3?teal:cream,3))
 for(const s of [-1,1])group(720,0,s,()=>{
 o(103,341,81,ink,75,cream,8);o(103,341,57,teal,52)
 p('M51 340L117 295L142 309L63 360Z',cream)
 p('M0 461Q60 393 117 446Q190 520 216 413C248 536 147 577 0 497Z',ink)
 n(7,i=>p('M18 470Q'+(104+i*9)+' '+(415+i*18)+' 190 487',null,teal,2))
 },0,1)
 rect(691,328,61,12,ink)
 p('M672 542Q719 562 774 535Q744 587 672 542',cream,ink,6)
 })
 return(t,q,x,y)=>{
 image(back,0,0)
 for(const u of [237,1203])clip('M'+(u-67)+' 189h134v367h-134Z',()=>{
 rect(u-67,183,137,395,cream)
 n(12,i=>line(i%2?red:ink,32,u-91,78+i*68-(t*85%136)*q,u+91,208+i*68-(t*85%136)*q))
 rect(u+18,182,23,402,'#ffffff70')
 })
 image(face,(x-.5)*73,12*sin(t*1.4));glow(731,349,198,cream,q*.28)
 }
 })
}
