import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#24213b',red='#b12c42',skin='#e59167',gold='#f6c56c',sea='#418980'
 const art=layer(()=>{
 rect(0,0,W,H,grad(0,H,sea,'#194152'))
 o(607,333,307,gold)
 n(21,i=>{let x=R(W),y=R(H);o(x,y,46,red,49,ink,3);line(ink,6,x-17,y-53,x,y-38,x+17,y-54);o(x-14,y-13,11,skin)})
 p('M152 810Q227 531 451 488Q416 400 505 218Q610 50 777 175L823 292L884 345L842 363L835 436L746 467L736 522L1048 810Z',skin,ink,10)
 p('M450 614Q227 603 324 399Q199 215 478 194Q636 12 756 176Q765 289 645 321Q554 344 598 452Z',ink)
 p('M232 235Q339 -3 662 99L936 198Q747 264 232 235Z',red,ink,8)
 n(14,i=>p('M310 '+(268+i*13)+'Q520 '+(165+i*26)+' 501 523',null,sea,4))
 p('M718 301Q781 327 808 300Q778 359 718 301',ink)
 o(609,349,44,skin);o(609,405,27,gold)
 p('M71 810Q163 543 458 447L691 610L799 507L1156 809Z',red,ink,8)
 n(6,i=>line(gold,4,304+i*27,559,209+i*26,812))
 })
 return(t,q,x,y)=>{
 image(art,0,0)
 group(707,703,1,()=>{
 o(0,0,244,'#a35833',181,ink,9);o(0,0,219,gold,158,ink,5)
 rect(174,-51,486,102,ink);n(17,i=>rect(215+i*25,-51,5,102,gold))
 o(27,0,74,ink,74,red,11)
 n(6,i=>line('#fff6be',3,-133,i*11-34,201,i*11-34+q*4*sin(81*t+i),657,i*11-34))
 o(-114,39+q*51*sin(12*t),66,skin,51,ink,6)
 },-.476)
 dust(t,'#ffce6888',123,-61,37)
 }
 })
}
